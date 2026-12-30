/* Kitty Chase: the two heroes, Laith and Faris, modelled and animated entirely in code (no model files).
   Plain script. Needs THREE (r187). Exposes KC.Kids and KC.CharKit (the small character toolkit cat.js reuses).

     const kid = KC.Kids.build('laith' | 'faris', {quality: 'high' | 'low'})
     scene.add(kid.root)            feet at y = 0, faces -Z, kid.height in metres
     kid.play('run', {fade: 0.15})  cross-fades; see STATES below for the list
     kid.setLean(-1..1)  kid.setSpeed(k)  kid.setGrounded(bool)  kid.update(dt)  kid.dispose()
     kid.equip(['cap-blue', 'cape', 'kit-green', 'shoes-red', 'shades-red', 'pack-purple'])   wardrobe; [] = plain outfit.
                                    Ids are 'type' or 'type-colour', see KC.Kids.wardrobe. Cape and kit put the backpack away.
     await KC.Kids.ready            the face photographs (img/faces/<id>-tex.jpg) are in their textures

   The face is the boy's own photograph projected onto a head built to his proportions; bake it again from new
   photos with tools/kids-preview.html?bake=1.

   Model space (inside root) faces +Z with +X = the kid's LEFT; a wrapper turns it to face -Z.
   A pose is 15 joint quaternions + a few dozen scalars (hips offset, face, hands); states are functions that
   write a pose from time, play() cross-fades poses, and springs add hair / backpack / cheek follow-through. */
(function () {
	'use strict';
	const T = window.THREE;
	const KC = (window.KC = window.KC || {});
	const PI = Math.PI;
	const TAU = PI * 2;
	const DEG = PI / 180;
	const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
	const lerp = (a, b, t) => a + (b - a) * t;
	const sat = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
	const smooth = (a, b, v) => {
		const t = sat((v - a) / (b - a));

		return t * t * (3 - 2 * t);
	};
	const gauss = (d2, r) => Math.exp(-d2 / (r * r));
	const V = (x, y, z) => new T.Vector3(x, y, z);
	// a tiny seeded rng so every build of a kid has the same hair
	const rng = (seed) => () => {
		seed = (seed + 0x6d2b79f5) | 0;
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;

		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
	const xf = (px = 0, py = 0, pz = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) =>
		new T.Matrix4().compose(V(px, py, pz), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), V(sx, sy, sz));

	/* ---------- Rig + Mesher: every part is welded into a handful of skinned meshes (one draw call each) ---------- */
	// Bones all have identity rotation at rest, so a part authored in its bone's local space lands in model space
	// with a plain translation, and the inverse bind matrices are plain translations too.
	class Rig {
		constructor(root) {
			this.root = root;
			this.bones = [];
			this.b = {};
			this.rest = {};
		}

		bone(name, parent, x = 0, y = 0, z = 0) {
			const b = new T.Bone();
			b.name = name;
			b.position.set(x, y, z);
			b.userData.i = this.bones.length;
			b.userData.rest = b.position.clone();
			(parent ? this.b[parent] : this.root).add(b);
			this.rest[name] = (parent ? this.rest[parent].clone() : V()).add(b.position);
			this.bones.push(b);
			this.b[name] = b;

			return b;
		}

		finish() {
			this.skeleton = new T.Skeleton(this.bones, this.bones.map((b) => new T.Matrix4().makeTranslation(this.rest[b.name].clone().negate())));

			return this;
		}
	}

	class Mesher {
		constructor(rig) {
			this.rig = rig;
			this.p = [];
			this.n = [];
			this.u = [];
			this.c = [];
			this.i = [];
			this.s = [];
			this.uv0 = 0.03; // u of the plain texel a non-cloth part maps to; SKIN_U for skin
			this.tag = null; // while set, add() files the part's vertices under this name, for equip() to repaint
			this.tags = {};
		}

		// bone: which bone carries the part; color: hex / css / T.Color, or fn(outColor, x, y, z, vertexIndex) in the
		// authoring space; m: Matrix4 placing the part; uv: keep the part's uvs (cloth weave); space: the bone whose
		// local space the part is authored in (default: its own bone)
		add(geo, color, bone, m, uv = false, space) {
			if (m) geo.applyMatrix4(m);
			const pos = geo.attributes.position;
			const nor = geo.attributes.normal;
			const guv = uv ? geo.attributes.uv : null;
			const base = this.p.length / 3;
			if (this.tag) (this.tags[this.tag] = this.tags[this.tag] || []).push([base, pos.count]);
			const tmp = new T.Color();
			const fn = typeof color === 'function' ? color : null;
			if (!fn) tmp.set(color);
			const r = this.rig.rest[space || bone];
			const bi = this.rig.b[bone].userData.i;
			for (let k = 0; k < pos.count; k++) {
				const x = pos.getX(k);
				const y = pos.getY(k);
				const z = pos.getZ(k);
				this.p.push(x + r.x, y + r.y, z + r.z);
				this.n.push(nor.getX(k), nor.getY(k), nor.getZ(k));
				this.u.push(guv ? guv.getX(k) : this.uv0, guv ? guv.getY(k) : 0.03);
				if (fn) fn(tmp, x, y, z, k);
				this.c.push(tmp.r, tmp.g, tmp.b);
				this.s.push(bi);
			}
			if (geo.index) for (let k = 0; k < geo.index.count; k++) this.i.push(base + geo.index.getX(k));
			else for (let k = 0; k < pos.count; k++) this.i.push(base + k);
			geo.dispose();

			return this;
		}

		build() {
			const g = new T.BufferGeometry();
			const n = this.s.length;
			const si = new Uint16Array(n * 4);
			const sw = new Float32Array(n * 4);
			for (let k = 0; k < n; k++) {
				si[k * 4] = this.s[k];
				sw[k * 4] = 1;
			}
			g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
			g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
			g.setAttribute('uv', new T.Float32BufferAttribute(this.u, 2));
			g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3));
			g.setAttribute('skinIndex', new T.BufferAttribute(si, 4));
			g.setAttribute('skinWeight', new T.BufferAttribute(sw, 4));
			g.setIndex(this.i);
			g.userData.tags = this.tags;

			return g;
		}

		mesh(material, shadow = true, geo) {
			const m = new T.SkinnedMesh(geo || this.build(), material);
			m.castShadow = shadow;
			m.frustumCulled = false; // the hero is always on screen; skips the per-frame skinned bounds test
			this.rig.root.add(m);
			m.bind(this.rig.skeleton, new T.Matrix4());

			return m;
		}
	}

	/* ---------- primitives ---------- */
	// A grid surface from a point function f(u, v, out) with u wrapping (closed around) and v open; smooth normals,
	// the wrap seam welded. uv are (u * uRep, v * vRep).
	function grid(nu, nv, f, uRep = 1, vRep = 1, wrap = true) {
		const pos = new Float32Array((nu + 1) * (nv + 1) * 3);
		const uv = new Float32Array((nu + 1) * (nv + 1) * 2);
		const idx = [];
		const o = V();
		for (let j = 0; j <= nv; j++) {
			for (let i = 0; i <= nu; i++) {
				const k = j * (nu + 1) + i;
				f(i / nu, j / nv, o);
				pos[k * 3] = o.x;
				pos[k * 3 + 1] = o.y;
				pos[k * 3 + 2] = o.z;
				uv[k * 2] = (i / nu) * uRep;
				uv[k * 2 + 1] = (j / nv) * vRep;
				if (i < nu && j < nv) idx.push(k, k + 1, k + nu + 1, k + 1, k + nu + 2, k + nu + 1);
			}
		}
		const g = new T.BufferGeometry();
		g.setAttribute('position', new T.BufferAttribute(pos, 3));
		g.setAttribute('uv', new T.BufferAttribute(uv, 2));
		g.setIndex(idx);
		g.computeVertexNormals();
		if (wrap) weld(g, nu, nv);

		return g;
	}

	// average the normals of the first and last column (the seam) and of collapsed rows (poles)
	function weld(g, nu, nv) {
		const n = g.attributes.normal;
		const p = g.attributes.position;
		const a = V();
		const b = V();
		for (let j = 0; j <= nv; j++) {
			const k0 = j * (nu + 1);
			const k1 = k0 + nu;
			a.fromBufferAttribute(n, k0).add(b.fromBufferAttribute(n, k1)).normalize();
			n.setXYZ(k0, a.x, a.y, a.z);
			n.setXYZ(k1, a.x, a.y, a.z);
		}
		for (const j of [0, nv]) {
			const k0 = j * (nu + 1);
			a.fromBufferAttribute(p, k0);
			if (a.distanceToSquared(b.fromBufferAttribute(p, k0 + (nu >> 1))) > 1e-10) continue;
			a.set(0, 0, 0);
			for (let i = 0; i <= nu; i++) a.add(b.fromBufferAttribute(n, k0 + i));
			a.normalize();
			for (let i = 0; i <= nu; i++) n.setXYZ(k0 + i, a.x, a.y, a.z);
		}
	}

	// Loft along +Y through rings [{y, rx, rz = rx, cx = 0, cz = 0, n = 2}] (superellipse sections), smooth between
	// rings (Catmull-Rom) and closed at both ends. tile: metres per texture repeat.
	function loft(rings, nu = 16, sub = 3, tile = 0.05) {
		const R = rings.map((r) => ({y: r.y, rx: r.rx, rz: r.rz === undefined ? r.rx : r.rz, cx: r.cx || 0, cz: r.cz || 0, n: r.n || 2}));
		const last = R.length - 1;
		const nv = last * sub;
		const cr = (k, a, b, c, d, t) => {
			const t2 = t * t;
			const t3 = t2 * t;

			return 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t3);
		};
		let per = 0;
		let len = 0;
		R.forEach((r, i) => {
			per = Math.max(per, PI * (r.rx + r.rz));
			if (i) len += Math.hypot(r.y - R[i - 1].y, r.rx - R[i - 1].rx);
		});

		return grid(nu, nv, (u, v, o) => {
			const f = Math.min(v * last, last - 1e-6);
			const i = Math.floor(f);
			const t = f - i;
			const a = R[Math.max(0, i - 1)];
			const b = R[i];
			const c = R[i + 1];
			const d = R[Math.min(last, i + 2)];
			const e = 2 / Math.max(1, cr('n', a, b, c, d, t));
			const ang = u * TAU;
			const cs = Math.cos(ang);
			const sn = Math.sin(ang);
			o.set(
				cr('cx', a, b, c, d, t) + Math.max(0, cr('rx', a, b, c, d, t)) * Math.sign(sn) * Math.pow(Math.abs(sn), e),
				cr('y', a, b, c, d, t),
				cr('cz', a, b, c, d, t) + Math.max(0, cr('rz', a, b, c, d, t)) * Math.sign(cs) * Math.pow(Math.abs(cs), e)
			);
		}, Math.max(1, Math.round(per / tile)), Math.max(1, len / tile));
	}

	// a rounded, tapered limb hanging from the origin down -Y: radius r1 at the top joint, r2 at the bottom joint,
	// optional mid bulge (calf / forearm muscle) pushed back by bz
	function limb(r1, r2, len, nu = 10, bulge = 0, bz = 0, cap = 3) {
		const rings = [];
		for (let i = 0; i <= cap; i++) {
			const a = (i / cap) * (PI / 2);
			rings.push({y: -len - r2 * Math.cos(a), rx: Math.max(0.0004, r2 * Math.sin(a))});
		}
		rings.push({y: -len * 0.62, rx: lerp(r1, r2, 0.62) + bulge * 0.6, cz: bz * 0.6});
		rings.push({y: -len * 0.3, rx: lerp(r1, r2, 0.3) + bulge, cz: bz});
		for (let i = cap; i >= 0; i--) {
			const a = (i / cap) * (PI / 2);
			rings.push({y: r1 * Math.cos(a), rx: Math.max(0.0004, r1 * Math.sin(a))});
		}

		return loft(rings, nu, 1);
	}

	const ball = (rx, ry = rx, rz = rx, nu = 14, nv = 10) => new T.SphereGeometry(1, nu, nv).applyMatrix4(new T.Matrix4().makeScale(rx, ry, rz));

	// Sweep an ellipse along a path: pts [Vector3], nrm [Vector3] (surface normal at each point), w(s) half-width
	// across, t(s) half-thickness along the normal. Ends taper to a point. Hair clumps, straps, brows.
	function sweep(pts, nrm, w, t, ring = 6, vRep = 1) {
		const n = pts.length - 1;
		const tan = V();
		const bin = V();
		const nor = V();

		return grid(ring, n, (u, v, o) => {
			const i = Math.round(v * n);
			tan.copy(pts[Math.min(n, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize();
			nor.copy(nrm[i]).addScaledVector(tan, -nrm[i].dot(tan)).normalize();
			bin.crossVectors(tan, nor);
			const a = -u * TAU;
			o.copy(pts[i]).addScaledVector(bin, Math.cos(a) * w(v)).addScaledVector(nor, Math.sin(a) * t(v));
		}, 1, vRep);
	}

	/* ---------- canvas textures ---------- */
	function canvasTex(size, draw, repeat) {
		const c = document.createElement('canvas');
		c.width = c.height = size;
		draw(c.getContext('2d'), size);
		const tex = new T.CanvasTexture(c);
		tex.colorSpace = T.SRGBColorSpace;
		if (repeat) tex.wrapS = tex.wrapT = T.RepeatWrapping;
		tex.anisotropy = 4;

		return tex;
	}

	// knitted pique, very quiet: light grey so it can multiply the vertex colour and double as the bump map
	const SKIN_U = 0.97;
	// skin never goes grey in the shade: a faint warm glow on skin's texel only
	const skinGlowTex = () => canvasTex(64, (g, s) => {
		g.fillStyle = '#000';
		g.fillRect(0, 0, s, s);
		g.fillStyle = '#4a1b0e';
		g.fillRect(s - 5, s - 5, 5, 5);
	});
	const weaveTex = () => canvasTex(64, (g, s) => {
		g.fillStyle = '#f4f4f4';
		g.fillRect(0, 0, s, s);
		for (let y = 0; y < 8; y++) {
			for (let x = 0; x < 8; x++) {
				const ox = x * 8 + (y % 2 ? 4 : 0);
				const gr = g.createRadialGradient((ox + 4) % s, y * 8 + 4, 0.5, (ox + 4) % s, y * 8 + 4, 4.2);
				gr.addColorStop(0, 'rgba(255,255,255,0.9)');
				gr.addColorStop(1, 'rgba(214,214,214,0.9)');
				g.fillStyle = gr;
				g.fillRect(ox % s, y * 8, 8, 8);
			}
		}
		g.fillStyle = '#f4f4f4';
		g.fillRect(0, s - 5, 5, 5); // the plain texel everything that is not cloth uses
		g.fillRect(s - 5, s - 5, 5, 5); // and skin's own (SKIN_U)
	}, true);

	// long soft streaks: hair strands (v runs along the lock)
	const strandTex = (seed) => canvasTex(128, (g, s) => {
		const r = rng(seed);
		g.fillStyle = '#b0b0b0';
		g.fillRect(0, 0, s, s);
		for (let i = 0; i < 90; i++) {
			const x = r() * s;
			const l = r();
			g.strokeStyle = l > 0.5 ? 'rgba(255,255,255,' + (0.25 + r() * 0.5) + ')' : 'rgba(40,40,40,' + (0.2 + r() * 0.4) + ')';
			g.lineWidth = 0.6 + r() * 2.2;
			g.beginPath();
			g.moveTo(x, 0);
			g.bezierCurveTo(x + (r() - 0.5) * 6, s * 0.33, x + (r() - 0.5) * 6, s * 0.66, x, s);
			g.stroke();
		}
	}, true);

	// the eyeball: sclera, iris with fibres and a limbal ring, pupil, the soft glow low in the iris. e = {iris, dark, glow, size, pupil, slit}
	const eyeTex = (e) => canvasTex(256, (g, s) => {
		const c = s / 2;
		const R = s * 0.4 * e.size;
		const sc = g.createRadialGradient(c, c, R * 0.9, c, c, s * 0.42);
		sc.addColorStop(0, '#ffffff');
		sc.addColorStop(1, e.sclera || '#e9e4e6');
		g.fillStyle = sc;
		g.fillRect(0, 0, s, s);
		const ir = g.createRadialGradient(c, c + R * 0.25, R * 0.1, c, c, R);
		ir.addColorStop(0, e.glow);
		ir.addColorStop(0.55, e.iris);
		ir.addColorStop(0.86, e.dark);
		ir.addColorStop(1, e.rim || '#120805');
		g.fillStyle = ir;
		g.beginPath();
		g.arc(c, c, R, 0, TAU);
		g.fill();
		g.save();
		g.beginPath();
		g.arc(c, c, R * 0.97, 0, TAU);
		g.clip();
		const r = rng(7);
		for (let i = 0; i < 70; i++) {
			const a = r() * TAU;
			g.strokeStyle = r() > 0.5 ? 'rgba(255,225,180,0.16)' : 'rgba(20,8,0,0.2)';
			g.lineWidth = 1 + r() * 2;
			g.beginPath();
			g.moveTo(c + Math.cos(a) * R * 0.3, c + Math.sin(a) * R * 0.3);
			g.lineTo(c + Math.cos(a) * R * 0.95, c + Math.sin(a) * R * 0.95);
			g.stroke();
		}
		// the lit crescent at the bottom of the iris (light passing through the cornea)
		const gl = g.createRadialGradient(c, c + R * 0.62, 0, c, c + R * 0.5, R * 0.62);
		gl.addColorStop(0, e.glow2 || 'rgba(255,200,130,0.75)');
		gl.addColorStop(1, 'rgba(255,200,130,0)');
		g.fillStyle = gl;
		g.fillRect(0, 0, s, s);
		// shade from the upper lid
		const sh = g.createLinearGradient(0, c - R, 0, c + R * 0.2);
		sh.addColorStop(0, 'rgba(0,0,0,0.55)');
		sh.addColorStop(1, 'rgba(0,0,0,0)');
		g.fillStyle = sh;
		g.fillRect(0, 0, s, s);
		g.restore();
		g.fillStyle = '#050304';
		g.beginPath();
		if (e.slit) g.ellipse(c, c, R * e.pupil * e.slit, R * e.pupil, 0, 0, TAU);
		else g.arc(c, c, R * e.pupil, 0, TAU);
		g.fill();
		g.fillStyle = '#fff';
		g.fillRect(0, s - 20, 20, 20);
	});

	/* ---------- eyes: a real ball set into the head, lids that are shells turning about the eye, fixed glints ---------- */
	// o: {R, hi, eyes: Mesher, skin: Mesher, ball, up, low: bone names (all at the eye centre), glintBone, at: Vector3 of
	// the eye centre in glintBone's space, lidColor, lidShade, lashColor}. +Z is the gaze at rest.
	function makeEye(o) {
		const R = o.R;
		const nu = o.hi ? 22 : 14;
		const nv = o.hi ? 14 : 9;
		// eyeball with an azimuthal uv so the iris sits on +Z (uv kept inside 0.1..0.9: the corner is the glint texel)
		const g = new T.SphereGeometry(R, nu, nv);
		g.rotateX(PI / 2);
		const p = g.attributes.position;
		const uv = g.attributes.uv;
		for (let k = 0; k < p.count; k++) {
			const z = p.getZ(k) / R;
			const f = z > 0 ? 0.4 : 0.4 * (1 + -z * 3);
			uv.setXY(k, clamp(0.5 + (p.getX(k) / R) * f, 0.1, 0.9), clamp(0.5 + (p.getY(k) / R) * f, 0.1, 0.9));
		}
		o.eyes.add(g, 0xffffff, o.ball, null, true);
		// lids: sphere patches with X as the pole axis; local angle 0 = the lash edge
		const LU = o.hi ? 14 : 8;
		const LV = o.hi ? 7 : 4;
		const cLid = new T.Color(o.lidColor);
		const cLash = new T.Color(o.lashColor);
		const cShade = new T.Color(o.lidShade);
		const lid = (bone, r, a1, lash) => {
			const span = 84 * DEG;
			const gg = grid(LU, LV, (u, v, out) => {
				const lam = (u * 2 - 1) * span;
				const phi = a1 * v;
				const rr = r * (1 + (lash ? 0.03 * (1 - smooth(0, 0.16, v)) : 0));
				out.set(Math.sin(lam) * rr, Math.cos(lam) * Math.sin(phi) * rr, Math.cos(lam) * Math.cos(phi) * rr);
			}, 1, 1, false);
			if (a1 < 0) {
				gg.index.array.reverse();
				gg.computeVertexNormals();
			}
			const nn = gg.attributes.normal;
			for (let k = 0; k < nn.count; k++) {
				const nx = nn.getX(k) * 0.4;
				const ny = nn.getY(k) * 0.4;
				const nz = nn.getZ(k) * 0.4 + 0.6;
				const l = Math.hypot(nx, ny, nz);
				nn.setXYZ(k, nx / l, ny / l, nz / l);
			}
			o.skin.add(gg, (c, x, y, z, k) => {
				const v = Math.floor(k / (LU + 1)) / LV;
				c.copy(cLid);
				if (lash) c.lerp(cLash, 1 - smooth(0.1, 0.24, v));
				else c.lerp(cShade, 0.25 * (1 - smooth(0, 0.2, v))).lerp(cLash, 0.85 * (1 - smooth(0, 0.11, v)));
			}, bone);
		};
		lid(o.up, R * 1.05, 118 * DEG, true);
		lid(o.low, R * 1.03, -112 * DEG, false);
		// the two glints stay put while the eye turns under them
		[[-20, 24, 0.2], [17, -15, 0.1]].forEach(([yaw, pit, s]) => {
			const d = V(Math.sin(yaw * DEG) * Math.cos(pit * DEG), Math.sin(pit * DEG), Math.cos(yaw * DEG) * Math.cos(pit * DEG));
			const q = new T.Quaternion().setFromUnitVectors(V(0, 0, 1), d);
			const gl = new T.SphereGeometry(1, o.hi ? 8 : 6, o.hi ? 5 : 4);
			gl.applyMatrix4(new T.Matrix4().compose(o.at.clone().addScaledVector(d, R * 1.03), q, V(R * s, R * s * 1.15, R * 0.03)));
			o.eyes.add(gl, 0xffffff, o.glintBone, null, false, o.glintSpace);
		});
	}

	// eye material: the iris texture, plus an emissive map that is black except the corner texel the glints use
	function eyeMaterial(e) {
		const map = eyeTex(e);
		const glow = canvasTex(32, (g, s) => {
			g.fillStyle = '#000';
			g.fillRect(0, 0, s, s);
			g.fillStyle = '#fff';
			g.fillRect(0, s - 2, 2, 2);
		});
		glow.magFilter = glow.minFilter = T.NearestFilter;
		glow.generateMipmaps = false;

		return new T.MeshStandardMaterial({map, emissive: 0xffffff, emissiveMap: glow, emissiveIntensity: 1.6, roughness: 0.14});
	}

	/* ---------- springs: damped follow-through driven by how the anchor really moved ---------- */
	class Spring {
		constructor(k, c) {
			this.k = k;
			this.c = c;
			this.x = 0;
			this.v = 0;
		}

		// drive: an acceleration-like push; integrates in small fixed steps so it is frame-rate independent
		step(dt, drive, limit = 1) {
			let left = Math.min(dt, 0.1);
			while (left > 1e-5) {
				const h = Math.min(left, 1 / 120);
				this.v += (-this.k * this.x - this.c * this.v + drive) * h;
				this.x = clamp(this.x + this.v * h, -limit, limit);
				left -= h;
			}

			return this.x;
		}
	}

	// tracks a point's world acceleration (smoothed), ignoring teleports; no allocations per frame
	const _w = V();
	class Tracker {
		constructor(obj) {
			this.obj = obj;
			this.p = V();
			this.v = V();
			this.a = V();
			this.ok = false;
		}

		update(dt) {
			const e = this.obj.matrixWorld.elements;
			_w.set(e[12], e[13], e[14]);
			if (!this.ok || dt <= 1e-5 || _w.distanceToSquared(this.p) > 2.25) {
				this.p.copy(_w);
				this.v.set(0, 0, 0);
				this.a.set(0, 0, 0);
				this.ok = true;

				return this.a;
			}
			const k = 1 - Math.exp(-dt * 30);
			const vx = (_w.x - this.p.x) / dt;
			const vy = (_w.y - this.p.y) / dt;
			const vz = (_w.z - this.p.z) / dt;
			this.a.x += (clamp((vx - this.v.x) / dt, -60, 60) - this.a.x) * k;
			this.a.y += (clamp((vy - this.v.y) / dt, -60, 60) - this.a.y) * k;
			this.a.z += (clamp((vz - this.v.z) / dt, -60, 60) - this.a.z) * k;
			this.v.set(vx, vy, vz);
			this.p.copy(_w);

			return this.a;
		}
	}

	/* ---------- two-bone IK ---------- */
	// Upper bone hangs along -Y, the hinge is the local X axis. target: vector from the upper joint to the wrist /
	// ankle in the parent's space; pole: where the elbow / knee should point. arm: elbows flex with a negative hinge
	// angle (hand comes forward), knees with a positive one. Writes qUp and returns the hinge angle.
	const _t = V();
	const _p = V();
	const _u = V();
	const _x = V();
	const _y = V();
	const _z = V();
	const _m = new T.Matrix4();
	function ik2(l1, l2, target, pole, arm, qUp) {
		const len = target.length();
		const d = clamp(len, Math.abs(l1 - l2) + 0.002, l1 + l2 - 0.0005);
		_t.copy(target).divideScalar(len || 1);
		_p.copy(pole).addScaledVector(_t, -pole.dot(_t));
		if (_p.lengthSq() < 1e-8) _p.set(0.01, 0, arm ? -1 : 1).addScaledVector(_t, -_p.dot(_t));
		_p.normalize();
		const cosA = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
		const A = Math.acos(cosA);
		_u.copy(_t).multiplyScalar(cosA).addScaledVector(_p, Math.sin(A));
		if (arm) _x.crossVectors(_t, _p);
		else _x.crossVectors(_p, _t);
		_x.normalize();
		_y.copy(_u).negate();
		_z.crossVectors(_x, _y);
		qUp.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
		const bend = PI - Math.acos(clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1));

		return arm ? -bend : bend;
	}

	// periodic key curve: keys [[phase, value], ...] sorted in 0..1, smooth (Catmull-Rom) and wrapping
	function cyc(keys, ph) {
		const n = keys.length;
		ph -= Math.floor(ph);
		let i = n - 1;
		for (let k = 0; k < n; k++) {
			if (keys[k][0] > ph) {
				i = k - 1;
				break;
			}
		}
		const K = (j) => keys[((j % n) + n) % n];
		const P = (j) => K(j)[0] + Math.floor(j / n);
		const t0 = P(i);
		const t1 = P(i + 1);
		const t = (ph - t0) / (t1 - t0);
		const a = K(i - 1)[1];
		const b = K(i)[1];
		const c = K(i + 1)[1];
		const d = K(i + 2)[1];
		const m1 = ((c - a) / (P(i + 1) - P(i - 1))) * (t1 - t0);
		const m2 = ((d - b) / (P(i + 2) - P(i))) * (t1 - t0);
		const t2 = t * t;
		const t3 = t2 * t;

		return (2 * t3 - 3 * t2 + 1) * b + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * c + (t3 - t2) * m2;
	}

	/* ---------- who they are: every number that makes Laith Laith and Faris Faris ---------- */
	// head: authored with the eyes 0.1 apart; every other number is that boy's own proportion, measured on his
	// photograph (see tools/kids-preview.html?bake=1), then the whole head is scaled (scale) onto the body.
	const SPEC = {
		laith: {
			height: 1.25,
			hipY: 0.6, hipX: 0.05, thigh: 0.275, shin: 0.275, ankle: 0.05, thighR: [0.058, 0.048], shinR: [0.048, 0.036],
			waist: 0.06, neckY: 0.33, shY: 0.283, shX: 0.094, upper: 0.172, fore: 0.162, armR: [0.036, 0.033, 0.028], hand: 1.1,
			chest: {w: 0.098, d: 0.074, belly: 0.004, hem: -0.052},
			shortsLen: 0.2, foot: 1.2,
			skin: '#f0c3a6', skinLo: '#cf9676', blush: '#e8806c', blushAmt: 0.3,
			shirt: '#8c1b34', shirtLo: '#6e1228', trim: '#f6f1e6', shorts: '#2a3350', shortsLo: '#1c2338', sock: '#f7f4ee',
			shoe: '#f6f3ec', shoeAccent: '#2e9b57', sole: '#19b3a6', lace: '#ffc233',
			pack: '#2e9b57', packLo: '#1f7a43', packTrim: '#ffc233',
			head: {
				scale: 0.7, cy: 0.127, cz: 0.008, rx: 0.1, ryT: 0.15, ryB: 0.168, rz: 0.128, flat: 0.5, shallow: 0.1, occ: 0.1,
				jawY: -0.5, jaw: 0.06, jawZ: 0.08, chk: [0.07, -0.07, 0.06, 0.06, 0.004], puff: 0.004,
				chin: [-0.15, 0.035, 0.008], noseB: 0.016, jawDrop: 0.01, socket: 0.006,
				eyeX: 0.05, eyeY: -0.02, eyeR: 0.026, eyeW: 0.026,
				noseY: -0.077, nose: [0.016, 0.018, 0.026], mouthY: -0.107,
				earY: -0.055, earZ: -0.004, ear: 1.1, earFlare: 50
			},
			hair: {
				color: '#17100e', hi: '#4a372b', sweep: -1, rows: 7, cols: 5, side: 1.5, reach: 0.5, wave: 0.11, curl: 1, vol: 0.034, w: 0.029, thick: 0.62, fringe: 0.35,
				bang: {n: 5, az: [38, -48], y: [0.33, 0.22], root: [0.1, 0.55], w: 0.03, vol: 0.012},
				lift: 0.006, topLift: 0.02, fade: 0.07,
				line: [[0, 0.36], [35, 0.38], [58, 0.34], [72, 0.1], [84, 0.06], [98, 0.16], [125, -0.05], [150, -0.4], [180, -0.48]]
			},
			glasses: true,
			number: 10, portrait: 'img/faces/laith.jpg', color: '#c2334d'
		},
		faris: {
			height: 1.09,
			hipY: 0.52, hipX: 0.05, thigh: 0.24, shin: 0.235, ankle: 0.045, thighR: [0.061, 0.052], shinR: [0.052, 0.039],
			waist: 0.055, neckY: 0.285, shY: 0.245, shX: 0.092, upper: 0.145, fore: 0.135, armR: [0.038, 0.036, 0.03], hand: 1.02,
			chest: {w: 0.1, d: 0.08, belly: 0.014, hem: -0.046},
			shortsLen: 0.16, foot: 1.12,
			skin: '#f2c8b4', skinLo: '#d59c84', blush: '#ee8472', blushAmt: 0.4,
			shirt: '#e3282c', shirtLo: '#b8141f', trim: '#c9161f', shorts: '#2c4284', shortsLo: '#1e2e62', sock: '#ffffff',
			shoe: '#ffc531', shoeAccent: '#ffffff', sole: '#fbfaf5', lace: '#ffffff',
			head: {
				scale: 0.72, cy: 0.125, cz: 0.008, rx: 0.103, ryT: 0.15, ryB: 0.166, rz: 0.13, flat: 0.5, shallow: 0.1, occ: 0.08,
				jawY: -0.5, jaw: 0, jawZ: 0.07, chk: [0.074, -0.075, 0.06, 0.065, 0.008], puff: 0.005,
				chin: [-0.148, 0.04, 0.006], noseB: 0.009, jawDrop: 0.01, socket: 0.005,
				eyeX: 0.05, eyeY: -0.02, eyeR: 0.026, eyeW: 0.026,
				noseY: -0.076, nose: [0.014, 0.015, 0.02], mouthY: -0.109,
				earY: -0.043, earZ: -0.004, ear: 1.12, earFlare: 50
			},
			hair: {
				color: '#2a1c15', hi: '#6a4b38', sweep: -1, rows: 6, cols: 5, side: 1.05, reach: 0.95, wave: 0.02, curl: 0, vol: 0.01, w: 0.034, thick: 0.3, fringe: 0.3,
				bang: {n: 6, az: [34, -62], y: [0.35, 0.2], root: [0.32, 0.5], w: 0.038, vol: 0.006},
				lift: 0.006, topLift: 0.016, fade: 0.07,
				line: [[0, 0.44], [35, 0.44], [58, 0.36], [72, 0.1], [84, 0.06], [98, 0.16], [125, -0.05], [150, -0.38], [180, -0.46]]
			},
			glasses: false,
			number: 7, portrait: 'img/faces/faris.jpg', color: '#ff5a3c'
		}
	};

	/* ---------- the head: one sculpted surface, described as a function of direction ---------- */
	function headKit(h, line) {
		const S = (dx, dy, dz, o, jaw = 0, puff = 0) => {
			const low = smooth(h.jawY, -1, dy);
			let x = dx * h.rx * (1 - h.jaw * low);
			let y = dy * (dy > 0 ? h.ryT : h.ryB);
			let z = dz > 0
				? h.rz * (dz + h.flat * (dz * dz - dz * dz * dz) - h.shallow * dz * dz) * (1 - h.jawZ * low)
				: h.rz * (dz - h.occ * dz * dz * smooth(-0.6, 0.5, dy));
			const front = smooth(-0.1, 0.3, dz);
			for (let s = -1; s <= 1; s += 2) {
				const g = gauss((x - s * h.chk[0]) ** 2 + (y - h.chk[1]) ** 2 + (z - h.chk[2]) ** 2, h.chk[3]);
				const a = (h.chk[4] + puff * h.puff) * g;
				x += s * a * 0.75;
				z += a * 0.65;
				y += puff * g * 0.007;
				z -= h.socket * gauss((x - s * h.eyeX) ** 2 + (y - h.eyeY) ** 2, h.eyeR * 1.5) * front;
			}
			z += h.chin[2] * gauss(x * x + (y - h.chin[0]) ** 2, h.chin[1]) * front;
			z += h.noseB * gauss(x * x * 2.4 + (y - h.noseY - 0.014) ** 2, 0.03) * front;
			// lips and brow ridge: a profile, not a flat mask
			z += (0.004 * gauss(x * x * 0.8 + (y - h.mouthY) ** 2, 0.02) + 0.003 * gauss((Math.abs(x) - h.eyeX) ** 2 * 0.5 + (y - h.eyeY - 0.03) ** 2, 0.02)) * front;
			if (jaw) y -= jaw * h.jawDrop * smooth(h.mouthY + 0.012, h.mouthY - 0.035, y) * front;
			o.set(x, y, z);

			return o;
		};
		// the point of the face's front surface above (x, y)
		const surf = (x, y, o = V(), jaw = 0, puff = 0) => {
			let dx = x / h.rx;
			let dy = y / (y > 0 ? h.ryT : h.ryB);
			for (let k = 0; k < 9; k++) {
				const dz = Math.sqrt(Math.max(0.03, 1 - dx * dx - dy * dy));
				const l = Math.hypot(dx, dy, dz);
				S(dx / l, dy / l, dz / l, o, jaw, puff);
				dx += ((x - o.x) / h.rx) * 0.9;
				dy += ((y - o.y) / h.ryT) * 0.9;
			}

			return o;
		};
		const normal = (x, y, o = V()) => {
			const e = 0.004;
			const zx = surf(x + e, y).z - surf(x - e, y).z;
			const zy = surf(x, y + e).z - surf(x, y - e).z;

			return o.set(-zx / (2 * e), -zy / (2 * e), 1).normalize();
		};
		// hairline: for an azimuth (0 = front, radians) the dy above which hair grows
		const keys = [];
		line.forEach(([a, v]) => {
			keys.push([a / 360, v]);
			if (a > 0 && a < 180) keys.push([1 - a / 360, v]);
		});
		keys.sort((a, b) => a[0] - b[0]);
		const hairline = (az) => cyc(keys, az / TAU);

		return {S, surf, normal, hairline};
	}

	// hair: a cap that hugs the skull (its edge dives under the skin, so the hairline is a clean curve) + sculpted
	// locks, each lock group on its own bone so it can bounce. Authored in the head-centre ('hc') space.
	function makeHair(sp, K, rig, M, hi) {
		const h = sp.head;
		const hr = sp.hair;
		const r = rng(Math.round(sp.height * 1000));
		const cHair = new T.Color(hr.color);
		const cHi = new T.Color(hr.hi);
		const cSkin = new T.Color(sp.skin);
		const o = V();
		const dir = (az, dy) => {
			const c = Math.sqrt(Math.max(0, 1 - dy * dy));

			return V(Math.sin(az) * c, dy, Math.cos(az) * c);
		};
		const nu = hi ? 48 : 30;
		const nv = hi ? 22 : 13;
		M.add(grid(nu, nv, (u, v, out) => {
			const az = u * TAU + PI;
			const dy = Math.cos((1 - v) * PI * 0.8);
			const d = dir(az, dy);
			const m = dy - K.hairline(az) - (hr.capRise || 0) * smooth(1.2, 0.5, Math.abs(az > PI ? az - TAU : az));
			K.S(d.x, d.y, d.z, out);
			out.addScaledVector(d, lerp(-0.007, lerp(hr.lift, hr.topLift, smooth(0.45, 0.8, dy)), smooth(-0.03, 0.1, m)));
		}, 6, 2), (c, x, y, z) => {
			const d = o.set(x / h.rx, y / h.ryT, z / h.rz).normalize();
			const m = d.y - K.hairline(Math.atan2(d.x, d.z));
			c.copy(cHair);
			// a fade: the lower down the sides and back, the more skin shows through the short hair
			if (hr.fade) c.lerp(cSkin, (0.5 * (1 - smooth(0, hr.fade, m)) + 0.45 * smooth(0.5, -0.25, d.y)) * smooth(0.55, -0.1, d.z));
		}, 'hc', null, true);
		const names = ['front', 'top'];
		names.forEach((n) => rig.bone('hair_' + n, 'hc', 0, h.ryT * 0.5, 0));
		const lock = (group, dR, dT, opt) => {
			const n = hi ? opt.n : Math.max(4, opt.n >> 1);
			const ring = hi ? 6 : 5;
			const pts = [];
			const nrm = [];
			const ang = dR.angleTo(dT);
			const side = V().crossVectors(dR, dT).normalize();
			for (let i = 0; i <= n; i++) {
				const s = i / n;
				const d = dR.clone().applyAxisAngle(side, ang * s);
				if (opt.wave) d.addScaledVector(side, Math.sin(s * PI * opt.waveF + opt.phase) * opt.wave).normalize();
				const p = K.S(d.x, d.y, d.z, V()).addScaledVector(d, opt.lift(s));
				pts.push(p);
				nrm.push(d);
			}
			const shade = 0.85 + r() * 0.3;
			M.add(sweep(pts, nrm, opt.w, opt.t, ring, 1), (c, x, y, z, k) => {
				const s = Math.floor(k / (ring + 1)) / n;
				// bowl: one sheen band round the dome; waves: the crest of each lock catches the light
				const lit = hr.band ? gauss((y / h.ryT - hr.band) ** 2, 0.17) : 0.75 * Math.sin(PI * clamp(s * 1.15, 0, 1)) ** 2;
				c.copy(cHair).lerp(cHi, 0.62 * shade * lit);
			}, group ? 'hair_' + group : 'hc', null, true, 'hc');
		};
		// a lock keeps its width, then closes like a fingertip: soft rounded ends, no spikes
		const prof = (W, tipAt = 0.72) => (s) => W * smooth(-0.05, 0.22, s) * (s < tipAt ? 1 : Math.sqrt(Math.max(0.03, 1 - ((s - tipAt) / (1 - tipAt)) ** 2)));
		// rows of locks across the top, all combed the same way (sweep: -1 = towards his right) and lifted (vol).
		// curl makes each lock its own curl; fringe lets the front rows fall onto the forehead.
		const rows = hi ? hr.rows : Math.max(4, hr.rows - 2);
		const cols = hi ? hr.cols : Math.max(3, hr.cols - 1);
		for (let j = 0; j < rows; j++) {
			const b = lerp(-1.35, 1.15, j / (rows - 1)) + (r() - 0.5) * 0.1 * hr.curl;
			const fr = smooth(0.1, 1.1, b);
			for (let i = 0; i < cols; i++) {
				const a = lerp(0.95, -0.95 + hr.reach, (i + (j % 2 ? 0.5 : 0)) / cols) + (r() - 0.5) * 0.08;
				const dR = V(-hr.sweep * a * hr.side, 1, b * 0.8).normalize();
				const dT = V(-hr.sweep * Math.max(a - hr.reach - 0.15 * fr, -1.15) * hr.side, 1, b * 0.8 + 0.1 + (0.3 + 2.2 * hr.fringe) * fr).normalize();
				const L = hr.vol * (0.6 + 0.6 * fr + r() * (0.2 + 0.5 * hr.curl)); // curls: an uneven, bumpy top
				lock(b > 0.2 ? 'front' : 'top', dR, dT, {
					n: 8, wave: hr.wave, waveF: hr.curl ? 2.4 : 1.2, phase: hr.curl ? r() * TAU : b * 1.7 + a * 0.6,
					lift: (s) => 0.008 + L * Math.sin(PI * clamp(s * 0.8 + 0.1, 0, 1)),
					w: prof(hr.w, 0.7),
					t: prof(hr.w * hr.thick, 0.7)
				});
			}
		}

		// bangs: locks that fall from the parting onto the forehead (az: his left to his right, y: how low each end hangs)
		const bg = hr.bang;
		for (let i = 0; i < bg.n; i++) {
			const u = i / (bg.n - 1);
			const az = lerp(bg.az[0], bg.az[1], u) * DEG;
			lock('front', V(bg.root[0] + 0.5 * Math.sin(az), 1, bg.root[1]).normalize(), dir(az, lerp(bg.y[0], bg.y[1], u) + (r() - 0.5) * 0.04), {
				n: 8, wave: hr.wave, waveF: hr.curl ? 1.7 : 1.2, phase: hr.curl ? r() * TAU : i * 0.9,
				lift: (s) => 0.006 + bg.vol * Math.sin(PI * clamp(s * 0.85 + 0.1, 0, 1)),
				w: prof(bg.w, 0.75),
				t: prof(bg.w * hr.thick, 0.75)
			});
		}

		return names.map((n) => ({name: n, bone: rig.b['hair_' + n]}));
	}

	function makeGlasses(h, K, rig, M, hi) {
		rig.bone('glasses', 'hc', 0, h.earY + 0.03, h.earZ);
		const z = K.surf(h.eyeX, h.eyeY).z + 0.016;
		const slab = (w, hh, t, n) => loft([{y: -t, rx: 0.0005, rz: 0.0005, n}, {y: -t, rx: w, rz: hh, n}, {y: t, rx: w, rz: hh, n}, {y: t, rx: 0.0005, rz: 0.0005, n}], hi ? 18 : 12, 1).rotateX(PI / 2);
		const cA = new T.Color(0x14121a);
		const cB = new T.Color(0x3f548c);
		for (let s = -1; s <= 1; s += 2) {
			const at = xf(s * h.eyeX * 1.02, h.eyeY + 0.002, z, 0, s * 0.16, s * -0.05);
			M.tag = 'shades'; // the frame takes a colour, the lenses stay dark
			M.add(slab(0.036, 0.027, 0.004, 3.4), 0x0b0b0e, 'glasses', at, false, 'hc');
			M.tag = null;
			M.add(slab(0.031, 0.0225, 0.0052, 3.4), (c, x, y) => c.copy(cA).lerp(cB, smooth(h.eyeY - 0.02, h.eyeY + 0.03, y) * 0.5), 'glasses', at, false, 'hc');
			M.tag = 'shades';
			M.add(limb(0.0036, 0.003, 0.118, 6, 0, 0, 2), 0x0b0b0e, 'glasses', xf(s * (h.eyeX + 0.038), h.eyeY + 0.012, z - 0.006, PI / 2 + 0.05, s * 0.1, 0), false, 'hc');
		}
		M.add(limb(0.0045, 0.0045, 0.03, 6, 0, 0, 2), 0x0b0b0e, 'glasses', xf(-0.015, h.eyeY + 0.012, z + 0.002, 0, 0, PI / 2), false, 'hc');
		M.tag = null;

		return rig.b.glasses;
	}

	// Builds everything above the neck. The face is the boy's own photograph, projected from the front (uv = head-space
	// x, y), so eyes, brows and mouth are that texture. Geometry adds what a photo cannot: his head's proportions,
	// lids that blink, a glossy cornea, a 3D nose and ears, hair. M: {eyes, hair, gloss} meshers.
	function makeHead(sp, rig, M, hi) {
		const h = sp.head;
		const K = headKit(h, sp.hair.line);
		rig.bone('hc', 'head', 0, h.cy, h.cz).scale.setScalar(h.scale);
		const span = FACE_W * 2 * h.eyeX;
		const U = (x) => 0.5 + x / span;
		const W = (y) => 1 - FACE_EYE + (y - h.eyeY) / span;
		const cAO = new T.Color(0.84, 0.72, 0.66);
		const cEar = new T.Color(1, 0.88, 0.84);
		const cEarIn = new T.Color(0.8, 0.6, 0.54);
		const cLash = new T.Color(0.3, 0.22, 0.2);
		const tint = (c, x, y, z) => c.setRGB(1, 1, 1).lerp(cAO, 0.5 * smooth(-0.7 * h.ryB, -1.05 * h.ryB, y) + 0.2 * smooth(0.02, -0.1, z));
		const lidTop = h.eyeY + 0.011;
		const lids = [];
		for (let s = -1; s <= 1; s += 2) lids.push(rig.bone('lid' + (s > 0 ? 'L' : 'R'), 'hc', s * h.eyeX, lidTop, K.surf(s * h.eyeX, lidTop).z));
		const NU = hi ? 58 : 34;
		const NV = hi ? 40 : 24;
		const LN = hi ? 10 : 6;
		const build = (jaw, puff) => {
			const m = new Mesher(rig);
			// a part in head space: seen from the front it takes the photo, past the ears plain skin (the texture's corner)
			const put = (geo, color, mtx) => {
				if (mtx) geo.applyMatrix4(mtx);
				const pos = geo.attributes.position;
				const uv = geo.attributes.uv;
				for (let k = 0; k < pos.count; k++) {
					const x = pos.getX(k);
					if (pos.getZ(k) < -0.005 || Math.abs(x) > h.rx * 0.985) uv.setXY(k, x < 0 ? 0.02 : 0.98, 0.02); // its own side's corner: no smear across the face
					else uv.setXY(k, U(x), W(pos.getY(k)));
				}
				m.add(geo, color, 'hc', null, true);
			};
			put(grid(NU, NV, (u, v, o) => {
				const az = u * TAU + PI;
				const el = v * PI;
				K.S(Math.sin(az) * Math.sin(el), -Math.cos(el), Math.cos(az) * Math.sin(el), o, jaw, puff);
			}), tint);
			put(ball(h.nose[0], h.nose[1], h.nose[2], hi ? 14 : 8, hi ? 10 : 6), tint, xf(0, h.noseY, K.surf(0, h.noseY).z - h.nose[2] * 0.3, -0.3));
			for (let s = -1; s <= 1; s += 2) {
				// ears that stand out from the head, like theirs
				const p = K.S(s * Math.sqrt(1 - (h.earZ / h.rz) ** 2), 0, h.earZ / h.rz, V());
				const fl = -s * h.earFlare * DEG;
				const k = h.ear;
				put(ball(0.008 * k, 0.034 * k, 0.021 * k, hi ? 12 : 8, hi ? 10 : 6), cEar, xf(p.x + s * 0.011 * k, h.earY, p.z - 0.004, 0.12, fl, -s * 0.12));
				put(ball(0.0045 * k, 0.022 * k, 0.012 * k, 8, 6), cEarIn, xf(p.x + s * 0.0165 * k, h.earY - 0.002, p.z + 0.001, 0.12, fl, -s * 0.12));
				// lid: a lens of the skin just above the eye, squashed flat until he blinks
				const gl = grid(LN, 3, (u, v, o) => {
					const e = Math.sqrt(Math.sin(PI * clamp(u, 0.02, 0.98)));
					K.surf(s * h.eyeX + (u * 2 - 1) * h.eyeW, h.eyeY + lerp(0.011, -0.008, v) * e, o);
					o.z += 0.002;
				}, 1, 1, false);
				gl.index.array.reverse();
				gl.computeVertexNormals();
				for (let k = 0; k < gl.attributes.position.count; k++) gl.attributes.uv.setXY(k, U(gl.attributes.position.getX(k)), W(lidTop + 0.008));
				m.add(gl, (c, x, y, z, k) => (k >= (LN + 1) * 3 ? c.copy(cLash) : c.setRGB(1, 1, 1)), 'lid' + (s > 0 ? 'L' : 'R'), null, true, 'hc');
			}

			return m.build();
		};
		const geo = build(0, 0);
		geo.morphAttributes.position = [[1, 0], [0, 1]].map(([j, p]) => {
			const g2 = build(j, p);
			const d = g2.attributes.position.array.slice();
			for (let k = 0; k < d.length; k++) d[k] -= geo.attributes.position.array[k];
			g2.dispose();

			return new T.BufferAttribute(d, 3);
		});
		geo.morphTargetsRelative = true;
		// cornea: a clear dome over each photographed iris that only adds a live highlight
		for (let s = -1; s <= 1; s += 2) M.eyes.add(ball(0.0125, 0.0125, 0.004, hi ? 12 : 8, hi ? 8 : 5), 0x000000, 'hc', xf(s * h.eyeX, h.eyeY, K.surf(s * h.eyeX, h.eyeY).z + 0.0006));
		const hair = makeHair(sp, K, rig, M.hair, hi);
		const glasses = makeGlasses(h, K, rig, M.gloss, hi);

		return {K, geo, lids, hair, glasses};
	}

	/* ---------- the body, the clothes, the shoes ---------- */
	const FING_Z = [0.0225, 0.0078, -0.0068, -0.021];
	const FING_Y = [0.002, 0, 0.002, 0.008];
	const FING_A = [0.019, 0.021, 0.02, 0.0165];
	const FING_B = [0.0165, 0.018, 0.0165, 0.014];

	function makeBones(sp, rig) {
		rig.bone('hips', null, 0, sp.hipY, 0);
		rig.bone('spine', 'hips', 0, sp.waist, 0);
		rig.bone('head', 'spine', 0, sp.neckY, 0);
		const k = sp.hand;
		for (let s = 1; s >= -1; s -= 2) {
			const n = s > 0 ? 'L' : 'R';
			rig.bone('arm' + n, 'spine', s * sp.shX, sp.shY, 0);
			rig.bone('elbow' + n, 'arm' + n, 0, -sp.upper, 0);
			rig.bone('hand' + n, 'elbow' + n, 0, -sp.fore, 0);
			for (let f = 0; f < 4; f++) {
				rig.bone('f' + f + 'a' + n, 'hand' + n, -s * 0.001, (-0.058 + FING_Y[f]) * k, FING_Z[f] * k);
				rig.bone('f' + f + 'b' + n, 'f' + f + 'a' + n, 0, -FING_A[f] * k, 0);
			}
			rig.bone('tha' + n, 'hand' + n, -s * 0.004 * k, -0.02 * k, 0.021 * k);
			rig.bone('thb' + n, 'tha' + n, 0, -0.024 * k, 0);
			rig.bone('leg' + n, 'hips', s * sp.hipX, 0, 0);
			rig.bone('knee' + n, 'leg' + n, 0, -sp.thigh, 0);
			rig.bone('foot' + n, 'knee' + n, 0, -sp.shin, 0);
		}
		if (sp.pack) rig.bone('pack', 'spine', 0, sp.shY + 0.005, -sp.chest.d * 0.82);
	}

	function makeBody(sp, rig, M, hi) {
		const c = sp.chest;
		const C = (hex) => new T.Color(hex);
		const cSkin = C(sp.skin);
		const cLo = C(sp.skinLo);
		const cBlush = C(sp.blush);
		const cShirt = C(sp.shirt);
		const cShirtLo = C(sp.shirtLo);
		const cTrim = C(sp.trim);
		const cShorts = C(sp.shorts);
		const cShortsLo = C(sp.shortsLo);
		const nu = hi ? 12 : 8;
		const B = M.body;
		const skinAdd = (...a) => {
			const t = B.tag;
			B.tag = null;
			B.uv0 = SKIN_U;
			B.add(...a);
			B.uv0 = 0.03;
			B.tag = t;
		};
		// skin with a little colour where the blood is near the surface (joints, fingertips)
		const skin = (pinkAt, r = 0.05, amt = 0.22) => (col, x, y, z) => col.copy(cSkin).lerp(cLo, 0.18 * smooth(0.01, -0.03, z)).lerp(cBlush, amt * gauss((y - pinkAt) ** 2, r));

		// torso: the shirt
		const TR = [
			{y: c.hem + 0.003, rx: c.w * 1.02, rz: c.d * 0.98 + c.belly * 0.5, n: 2.3},
			{y: c.hem, rx: c.w * 1.17, rz: c.d * 1.14 + c.belly * 0.6, n: 2.6},
			{y: c.hem * 0.35, rx: c.w * 1.03, rz: c.d + c.belly, cz: c.belly * 0.5, n: 2.3},
			{y: sp.shY * 0.42, rx: c.w * 0.97, rz: c.d + c.belly * 0.5, cz: c.belly * 0.25, n: 2.4},
			{y: sp.shY - 0.045, rx: c.w * 1.03, rz: c.d * 0.98, n: 2.5},
			{y: sp.shY + 0.012, rx: c.w * 0.9, rz: c.d * 0.86, n: 2.3},
			{y: sp.neckY - 0.022, rx: 0.048, rz: 0.046, n: 2},
			{y: sp.neckY - 0.012, rx: 0.0005, rz: 0.0005}
		];
		// front (+1) or back (-1) surface z of the torso at (x, y)
		const torsoZ = (x, y, side = 1) => {
			let i = 1;
			while (i < 5 && TR[i + 1].y < y) i++;
			const t = sat((y - TR[i].y) / (TR[i + 1].y - TR[i].y));
			const rx = lerp(TR[i].rx, TR[i + 1].rx, t);
			const rz = lerp(TR[i].rz, TR[i + 1].rz, t);
			const n = 2.4;

			return lerp(TR[i].cz || 0, TR[i + 1].cz || 0, t) + side * rz * Math.pow(Math.max(0, 1 - Math.pow(Math.min(1, Math.abs(x) / rx), n)), 1 / n);
		};
		B.tag = 'shirt';
		B.add(loft(TR, hi ? 20 : 12, hi ? 3 : 2), (col, x, y) => col.copy(cShirt).lerp(cShirtLo, 0.45 * smooth(0.04, c.hem, y) + 0.5 * smooth(c.hem + 0.012, c.hem + 0.003, y)), 'spine', null, true);
		skinAdd(limb(0.039, 0.043, 0.075, nu, 0, 0, 2), (col, x, y) => col.copy(cSkin).lerp(cLo, 0.5 * smooth(sp.neckY + 0.05, sp.neckY + 0.01, y)), 'spine', xf(0, sp.neckY + 0.05, 0.004));
		if (sp.pack) {
			// polo: folded collar with white piping, placket with two buttons, crest on the left chest
			const pts = [];
			const nrm = [];
			const n = hi ? 22 : 12;
			for (let i = 0; i <= n; i++) {
				const a = lerp(0.2, TAU - 0.2, i / n);
				const fr = smooth(1.2, 0.2, Math.min(a, TAU - a));
				pts.push(V(Math.sin(a) * 0.054, sp.neckY - 0.014 - 0.012 * fr, Math.cos(a) * 0.05 + 0.004 + 0.004 * fr));
				nrm.push(V(Math.sin(a) * 0.55, 0.83, Math.cos(a) * 0.55));
			}
			B.add(sweep(pts, nrm, (v) => (0.016 + 0.008 * smooth(0.25, 0, Math.min(v, 1 - v))) * smooth(-0.01, 0.05, Math.min(v, 1 - v)), () => 0.0045, 8), (col, x, y, z, k) => {
				const r = k % 9;
				col.copy(r === 0 || r === 8 ? cTrim : cShirt);
			}, 'spine');
			const py = sp.neckY - 0.062;
			B.add(ball(0.0105, 0.034, 0.004, 8, 6), cShirtLo, 'spine', xf(0, py, torsoZ(0, py) + 0.0005, 0.12));
			[0.014, -0.012].forEach((dy) => B.add(ball(0.0042, 0.0042, 0.0022, 6, 4), cTrim, 'spine', xf(0, py + dy, torsoZ(0, py + dy) + 0.004, 0.12)));
			const cy = sp.shY - 0.04;
			B.add(ball(0.015, 0.018, 0.0035, 8, 6), sp.packTrim, 'spine', xf(0.05, cy, torsoZ(0.05, cy) + 0.001, 0, 0.35));
			B.add(ball(0.008, 0.0105, 0.0042, 8, 6), '#1d6a8c', 'spine', xf(0.05, cy + 0.001, torsoZ(0.05, cy) + 0.0012, 0, 0.35));
		} else {
			// tee: ribbed neck
			B.add(new T.TorusGeometry(0.045, 0.007, 6, hi ? 20 : 12).rotateX(PI / 2), cShirtLo, 'spine', xf(0, sp.neckY - 0.021, 0.002, 0.12, 0, 0, 1.05, 1, 0.98));
		}

		// arms
		const sl = sp.upper * 0.5;
		const r0 = sp.armR[0];
		for (let s = 1; s >= -1; s -= 2) {
			const n = s > 0 ? 'L' : 'R';
			const SL = [{y: -sl + 0.01, rx: r0 * 1.04}, {y: -sl, rx: r0 * 1.33}, {y: -sl + 0.007, rx: r0 * 1.345}, {y: -sl + 0.015, rx: r0 * 1.35}, {y: -sl * 0.4, rx: r0 * 1.3}, {y: 0.004, rx: r0 * 1.26}, {y: r0 * 0.8, rx: r0 * 1.02}, {y: r0 * 1.2, rx: 0.0005}];
			B.add(loft(SL, nu, 1), (col, x, y) => (y < -sl + 0.011 && y > -sl + 0.003 ? col.copy(cTrim) : col.copy(cShirt).lerp(cShirtLo, 0.3 * smooth(-sl + 0.03, -sl, y))), 'arm' + n, null, true);
			skinAdd(limb(r0, sp.armR[1], sp.upper, nu, 0.003), skin(-sp.upper, 0.03), 'arm' + n);
			skinAdd(limb(sp.armR[1], sp.armR[2], sp.fore, nu, 0.004), skin(0, 0.03), 'elbow' + n);
			const k = sp.hand;
			skinAdd(ball(0.0175 * k, 0.03 * k, 0.031 * k, hi ? 10 : 8, hi ? 8 : 6), skin(-0.06 * k, 0.03, 0.16), 'hand' + n, xf(-s * 0.001, -0.031 * k, 0.001));
			const fr = 0.0118 * k;
			for (let f = 0; f < 4; f++) {
				skinAdd(limb(fr, fr * 0.93, FING_A[f] * k, 6, 0, 0, 2), cSkin, 'f' + f + 'a' + n);
				skinAdd(limb(fr * 0.93, fr * 0.82, FING_B[f] * k, 6, 0, 0, 2), skin(-FING_B[f] * k, 0.012, 0.3), 'f' + f + 'b' + n);
			}
			skinAdd(limb(fr * 1.12, fr * 1.05, 0.024 * k, 6, 0, 0, 2), cSkin, 'tha' + n);
			skinAdd(limb(fr * 1.05, fr * 0.9, 0.02 * k, 6, 0, 0, 2), skin(-0.02 * k, 0.012, 0.3), 'thb' + n);
		}

		B.tag = null;
		// hips: the shorts
		const w = c.w * 0.93;
		const d = c.d * 0.98 + c.belly * 0.3;
		const shortsCol = (lo, hi2) => (col, x, y) => col.copy(cShorts).lerp(cShortsLo, 0.5 * smooth(hi2, lo, y));
		B.add(loft([{y: -0.09, rx: 0.02, rz: 0.02}, {y: -0.07, rx: w * 0.92, rz: d * 0.85, n: 2.3}, {y: -0.025, rx: w * 1.16, rz: d * 1.02, n: 2.5}, {y: 0.02, rx: w * 1.12, rz: d * 0.98, n: 2.5}, {y: 0.07, rx: w * 0.8, rz: d * 0.74}, {y: 0.085, rx: 0.0005, rz: 0.0005}], hi ? 16 : 10, 2), shortsCol(-0.09, 0.05), 'hips', null, true);
		const rt = sp.thighR[0];
		const L = sp.shortsLen;
		for (let s = 1; s >= -1; s -= 2) {
			const n = s > 0 ? 'L' : 'R';
			const SH = [{y: -L + 0.01, rx: rt * 1.0}, {y: -L, rx: rt * 1.25}, {y: -L + 0.009, rx: rt * 1.26}, {y: -L * 0.5, rx: rt * 1.18}, {y: 0, rx: rt * 1.1}, {y: rt * 0.7, rx: rt * 0.85}, {y: rt * 1.15, rx: 0.0005}];
			B.add(loft(SH, nu, 1), (col, x, y) => col.copy(cShorts).lerp(cShortsLo, y < -L + 0.008 ? 0.9 : 0.4 * smooth(-L * 0.3, -L, y)), 'leg' + n, null, true);
			skinAdd(limb(rt, sp.thighR[1], sp.thigh, nu, 0.004), skin(-sp.thigh, 0.04), 'leg' + n);
			skinAdd(limb(sp.thighR[1], sp.shinR[1], sp.shin, nu, 0.007, -0.007), skin(0, 0.04), 'knee' + n);
			makeShoe(sp, M, 'foot' + n, s, hi);
		}

		if (sp.pack) {
			const cPack = C(sp.pack);
			const cPackLo = C(sp.packLo);
			B.tag = 'pack';
			rig.bone('straps', 'spine', 0, 0, 0); // their own bone, so the straps can be put away with the pack
			const RB = T.RoundedBoxGeometry;
			const box = (ww, hh, dd, r) => (RB ? new RB(ww, hh, dd, hi ? 3 : 2, r) : new T.BoxGeometry(ww, hh, dd));
			B.add(box(0.2, 0.235, 0.105, 0.04), (col, x, y) => col.copy(cPack).lerp(cPackLo, 0.5 * smooth(-0.05, -0.23, y)), 'pack', xf(0, -0.11, -0.04));
			B.add(box(0.145, 0.1, 0.034, 0.015), cPackLo, 'pack', xf(0, -0.16, -0.096));
			B.add(box(0.14, 0.009, 0.012, 0.004), sp.packTrim, 'pack', xf(0, -0.055, -0.09));
			B.add(box(0.1, 0.008, 0.01, 0.0035), sp.packTrim, 'pack', xf(0, -0.118, -0.112));
			B.add(new T.TorusGeometry(0.02, 0.005, 5, hi ? 10 : 6, PI), sp.packTrim, 'pack', xf(0, 0.004, -0.04));
			// straps: over the shoulders, down the chest, back under the arms
			for (let s = 1; s >= -1; s -= 2) {
				const x = s * 0.06;
				const top = sp.shY + 0.02;
				const cp = [
					V(x, sp.shY - 0.07, torsoZ(x, sp.shY - 0.07, -1) - 0.006), V(x, top - 0.015, -c.d * 0.62), V(x, top + 0.016, -0.004), V(x * 1.02, top - 0.012, c.d * 0.6),
					V(x * 1.08, sp.shY - 0.07, torsoZ(x * 1.08, sp.shY - 0.07) + 0.004), V(x * 1.2, sp.shY * 0.4, torsoZ(x * 1.2, sp.shY * 0.4) + 0.004), V(s * c.w * 0.93, 0.045, c.d * 0.5),
					V(s * c.w * 1.0, 0.02, -0.01), V(s * c.w * 0.75, 0.01, -c.d * 0.9)
				];
				const pts = new T.CatmullRomCurve3(cp).getPoints(hi ? 22 : 12);
				const nrm = pts.map((p) => V(p.x * 0.6, (p.y - sp.shY * 0.75) * (p.y > sp.shY - 0.04 ? 3 : 0.2), p.z).normalize());
				B.add(sweep(pts, nrm, () => 0.0125, () => 0.0042, 6), (col, xx, yy, zz, k) => col.set(k % 7 === 0 || k % 7 === 3 || k % 7 === 6 ? sp.packTrim : sp.pack), 'straps', null, false, 'spine');
			}
		}
		// wardrobe: built once and folded away inside the body (bone scale 0.001) until equip() asks for it
		const h = sp.head;
		const cWear = C(WEAR.red);
		const cWearLo = cWear.clone().multiplyScalar(0.72);
		B.tag = 'cap';
		rig.bone('gCap', 'hc', 0, 0.06, 0);
		B.add(new T.SphereGeometry(1, hi ? 20 : 12, hi ? 8 : 5, 0, TAU, 0, PI / 2), (col, x, y) => col.copy(cWear).lerp(cWearLo, 0.6 * smooth(0.12, 0.06, y)), 'gCap', xf(0, 0.058, -0.004, -0.1, 0, 0, h.rx + 0.016, h.ryT - 0.022, h.rz + 0.02), false, 'hc');
		B.add(ball(0.072, 0.006, 0.062, hi ? 14 : 8, 6), cWearLo, 'gCap', xf(0, 0.076, h.rz + 0.03, 0.1), false, 'hc');
		B.add(ball(0.012, 0.007, 0.012, 8, 4), cWearLo, 'gCap', xf(0, h.ryT + 0.036, -0.02), false, 'hc');
		// cape: four panels down the back, each on its own bone, so it can stream and ripple
		B.tag = 'cape';
		const cl = (sp.shY + sp.waist + sp.thigh * 0.7) / 4;
		const cz = -c.d * 0.97;
		const top = sp.shY + 0.012;
		for (let i = 0; i < 4; i++) {
			rig.bone('gCape' + i, i ? 'gCape' + (i - 1) : 'spine', 0, i ? -cl : top, i ? 0 : cz);
			const pts = [0, 1, 2].map((j) => V(0, top - (i + j * 0.54) * cl, cz));
			B.add(sweep(pts, pts.map(() => V(0, 0, -1)), (v) => lerp(0.08, 0.15, (i + v) / 4), () => 0.004, 8), (col, x, y) => col.copy(cWear).lerp(cWearLo, 0.7 * smooth(top, top - 4 * cl, y)), 'gCape' + i, null, false, 'spine');
		}
		rig.bone('gTie', 'spine', 0, sp.neckY - 0.03, 0);
		B.add(new T.TorusGeometry(0.058, 0.007, 6, hi ? 16 : 10).rotateX(PI / 2), cWear, 'gTie', xf(0, sp.neckY - 0.03, 0.002, 0.25), false, 'spine');
		B.add(ball(0.013, 0.011, 0.008, 8, 5), cWearLo, 'gTie', xf(0, sp.neckY - 0.045, 0.058), false, 'spine');
		// football shirt: his number on the back, in block strokes
		B.tag = 'num';
		rig.bone('gNum', 'spine', 0, sp.shY * 0.5, 0);
		const SEG = {a: [0, 1, 1], b: [1, 0.5, 0], c: [1, -0.5, 0], d: [0, -1, 1], e: [-1, -0.5, 0], f: [-1, 0.5, 0], g: [0, 0, 1]}; // x, y, lying flat?
		const DIG = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg'];
		const digits = String(sp.number);
		for (let i = 0; i < digits.length; i++) {
			for (const sg of DIG[+digits[i]]) {
				// read from behind, so the reader's right is his right (-x)
				const x = -((i - (digits.length - 1) / 2) * 0.054 + SEG[sg][0] * 0.016);
				const y = sp.shY * 0.56 + SEG[sg][1] * 0.032;
				B.add(new T.BoxGeometry(SEG[sg][2] ? 0.043 : 0.011, SEG[sg][2] ? 0.011 : 0.043, 0.005), NUM, 'gNum', xf(x, y, torsoZ(x, y, -1) - 0.0015), false, 'spine');
			}
		}
		B.tag = null;
	}

	// sneaker: rounded upper, chunky sole with a bright tread, toe cap, laces, sock. Foot bone = ankle.
	function makeShoe(sp, M, bone, s, hi) {
		const k = sp.foot;
		const G = M.gloss;
		const a = sp.ankle;
		const C = (hex) => new T.Color(hex);
		const cShoe = C(sp.shoe);
		const cAcc = C(sp.shoeAccent);
		const st = [[-0.05, 0.0005, 0.0005, 0.03], [-0.046, 0.026, 0.027, 0.03], [-0.02, 0.034, 0.037, 0.036], [0.022, 0.039, 0.031, 0.031], [0.062, 0.042, 0.024, 0.025], [0.092, 0.036, 0.019, 0.02], [0.108, 0.0005, 0.0005, 0.018]];
		const up = st.map(([z, ww, hh, cy]) => ({y: z * k, rx: ww * k, rz: hh * k, cz: -(-a + cy * k + 0.004), n: 2.5}));
		G.tag = 'shoe';
		G.add(loft(up, hi ? 14 : 10, hi ? 2 : 1).rotateX(PI / 2), (col, x, y, z) => col.copy(cShoe).lerp(cAcc, smooth(-0.03 * k, -0.045 * k, z) * 0.9 + (Math.abs(z - 0.03 * k) < 0.012 * k && y < -a + 0.04 * k && Math.abs(x) > 0.02 * k ? 0.9 : 0)), bone);
		G.tag = null;
		const so = st.map(([z, ww, hh], i) => ({y: z * k * 1.02, rx: (i === 0 || i === 6 ? 0.0005 : ww * 1.09) * k, rz: i === 0 || i === 6 ? 0.0005 : 0.011 * k, cz: a - 0.011 * k, n: 4}));
		G.add(loft(so, hi ? 14 : 10, 1).rotateX(PI / 2), (col, x, y) => col.set(y < -a + 0.007 * k ? sp.sole : '#fbfaf5'), bone);
		G.add(ball(0.034 * k, 0.017 * k, 0.024 * k, 10, 6), '#fbfaf5', bone, xf(0, -a + 0.027 * k, 0.086 * k));
		for (let i = 0; i < 3; i++) G.add(limb(0.0032, 0.0032, 0.036 * k, 5, 0, 0, 1), sp.lace, bone, xf(-0.018 * k, -a + (0.068 - i * 0.0045) * k, (0.018 + i * 0.016) * k, -0.25, 0, PI / 2));
		G.add(limb(0.033 * k, 0.031 * k, 0.03, hi ? 10 : 8, 0, 0, 2), sp.sock, bone, xf(0, 0.034, -0.002));
	}

	/* ---------- poses ---------- */
	const JN = ['hips', 'spine', 'head', 'armL', 'elbowL', 'handL', 'armR', 'elbowR', 'handR', 'legL', 'kneeL', 'footL', 'legR', 'kneeR', 'footR'];
	const [HIPS, SPINE, HEAD, ARML, , , ARMR, , , LEGL, , , LEGR] = JN.map((n, i) => i);
	const SN = ['hx', 'hy', 'hz', 'sq', 'lidU', 'lidD', 'happy', 'browY', 'browR', 'open', 'smile', 'round', 'lookX', 'lookY', 'glasses', 'wind',
		'L0', 'L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'R0', 'R1', 'R2', 'R3', 'R4', 'R5', 'R6'];
	const [HX, HY, HZ, SQ, LIDU, LIDD, HAPPY, BROWY, BROWR, OPEN, SMILE, ROUND, LOOKX, LOOKY, GLASSES, WIND, HANDL] = SN.map((n, i) => i);
	const HANDR = HANDL + 7;
	// hand shapes: curl of index, middle, ring, pinky, thumb curl, thumb out, spread
	const RELAX = [0.3, 0.36, 0.42, 0.48, 0.15, 0, 0.3];
	const FIST = [1, 1, 1, 1, 1, 0, 0];
	const OPEN_HAND = [0.03, 0, 0.02, 0.05, 0, 0.6, 1];
	const ROCK = [0, 1, 1, 0, 0.95, 0, 0.9];
	const THUMB = [1, 1, 1, 1, 0, 1, 0];
	const XAXIS = V(1, 0, 0);

	class Pose {
		constructor() {
			this.q = JN.map(() => new T.Quaternion());
			this.s = new Float32Array(SN.length);
		}

		reset() {
			for (let i = 0; i < this.q.length; i++) this.q[i].identity();
			this.s.fill(0);
			for (let i = 0; i < 7; i++) this.s[HANDL + i] = this.s[HANDR + i] = RELAX[i];

			return this;
		}

		copy(o) {
			for (let i = 0; i < this.q.length; i++) this.q[i].copy(o.q[i]);
			this.s.set(o.s);

			return this;
		}

		mix(a, b, w) {
			for (let i = 0; i < this.q.length; i++) this.q[i].slerpQuaternions(a.q[i], b.q[i], w);
			for (let i = 0; i < this.s.length; i++) this.s[i] = a.s[i] + (b.s[i] - a.s[i]) * w;

			return this;
		}
	}

	const _e = new T.Euler();
	const _q = new T.Quaternion();
	const _q2 = new T.Quaternion();
	const _a = V();
	const _b = V();
	const _c = V();
	const _f = V();
	const _n = V();

	// state table: loop states run until replaced; one-shots have a duration and a state they hand over to
	const DEF = {
		idle: {fade: 0.3}, run: {fade: 0.18}, jump: {fade: 0.08, restart: true}, fall: {fade: 0.22}, land: {fade: 0.07, dur: 0.3, next: 'run', out: 0.16, restart: true},
		slide: {fade: 0.11, dur: 0.75, next: 'run', out: 0.2, restart: true}, stumble: {fade: 0.09, dur: 0.95, next: 'run', out: 0.25, restart: true},
		celebrate: {fade: 0.3}, sad: {fade: 0.3}, select: {fade: 0.35}, cool: {fade: 0.3}, fly: {fade: 0.35}, cuddle: {fade: 0.35}
	};
	const ADD = {laneLeft: 0.34, laneRight: 0.34, collect: 0.45};

	const mats = {};
	/* ---------- wardrobe ---------- */
	const WEAR = {red: '#e5343a', blue: '#2f7fe6', yellow: '#ffc531', green: '#2fa85a', black: '#23262f', white: '#f4f2ec', purple: '#7c4ddb', pink: '#f06aa8', orange: '#ff8a1f'};
	const WEARS = {cap: 'red', shades: 'black', cape: 'red', kit: 'blue', shoes: 'red', pack: 'blue'}; // type -> its colour when the id names none
	const NUM = '#f6f1e6';
	// repaint the vertices of a tagged part that sit on the colour ramp a..b with the ramp A..B; trims and badges keep theirs
	function repaint(mesh, tag, a, b, A, B) {
		const g = mesh.geometry;
		const col = g.attributes.color;
		const o = g.userData.color0 || (g.userData.color0 = col.array.slice());
		const dr = b.r - a.r;
		const dg = b.g - a.g;
		const db = b.b - a.b;
		const len = dr * dr + dg * dg + db * db || 1;
		(g.userData.tags[tag] || []).forEach(([from, n]) => {
			for (let k = from * 3; k < (from + n) * 3; k += 3) {
				const r = o[k] - a.r;
				const gg = o[k + 1] - a.g;
				const bl = o[k + 2] - a.b;
				const t = clamp((r * dr + gg * dg + bl * db) / len, 0, 1);
				if ((r - dr * t) ** 2 + (gg - dg * t) ** 2 + (bl - db * t) ** 2 > 0.004) continue;
				col.array[k] = lerp(A.r, B.r, t);
				col.array[k + 1] = lerp(A.g, B.g, t);
				col.array[k + 2] = lerp(A.b, B.b, t);
			}
		});
		col.needsUpdate = true;
	}

	const FACE_W = 3.2; // the face texture spans 3.2 eye distances, the eye line FACE_EYE from its top (tools/kids-preview.html?bake=1)
	const FACE_EYE = 0.344;
	const FACE_DIR = new URL('../img/faces/', document.currentScript.src).href;
	// light wraps past the terminator, red furthest: skin never shades to grey (a cheap stand-in for subsurface scattering)
	const WRAP = /float dotNL = saturate\(\s*dot\(\s*geometryNormal,\s*directLight\.direction\s*\)\s*\);\s*vec3 irradiance = dotNL \* directLight\.color;/;
	function skinShade(m) {
		m.onBeforeCompile = (sh) => {
			sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', T.ShaderChunk.lights_physical_pars_fragment.replace(WRAP, 'float dotRaw = dot( geometryNormal, directLight.direction );\n\tfloat dotNL = saturate( dotRaw );\n\tvec3 irradiance = saturate( ( dotRaw + vec3( 0.4, 0.17, 0.1 ) ) / ( 1.0 + vec3( 0.4, 0.17, 0.1 ) ) ) * directLight.color;'));
		};
		m.customProgramCacheKey = () => 'kc-skin';

		return m;
	}
	// the photographed face: one texture per boy, shared by every build of him; plain skin until the image arrives
	const faceMaps = {};
	function faceMap(id, skin) {
		if (faceMaps[id]) return faceMaps[id];
		const c = document.createElement('canvas');
		c.width = c.height = 512;
		const g = c.getContext('2d');
		g.fillStyle = skin;
		g.fillRect(0, 0, 512, 512);
		const map = new T.CanvasTexture(c);
		map.colorSpace = T.SRGBColorSpace;
		map.anisotropy = 4;
		map.userData.loaded = new Promise((done) => {
			// img/faces/faces.js carries the faces as data URLs: a file:// page may not hand WebGL a local image file
			const data = KC.FACE_DATA && KC.FACE_DATA[id];
			if (!data && location.protocol === 'file:') return done();
			const img = new Image();
			img.onload = () => {
				g.drawImage(img, 0, 0, 512, 512);
				map.needsUpdate = true;
				done();
			};
			img.onerror = done;
			img.src = data || FACE_DIR + id + '-tex.jpg';
		});

		return (faceMaps[id] = map);
	}
	const faceMats = {};
	let zone = null;
	function faceMaterial(id, sp, hi) {
		const key = id + (hi ? 1 : 0);
		if (faceMats[key]) return faceMats[key];
		const map = faceMap(id, sp.skin);
		// oilier down the middle (forehead, nose, chin), softer on the cheeks
		zone = zone || canvasTex(64, (g, s) => {
			g.fillStyle = '#fff';
			g.fillRect(0, 0, s, s);
			[[0.5, 0.16, 0.3], [0.5, 0.5, 0.13], [0.5, 0.8, 0.12]].forEach(([x, y, rr]) => {
				const gr = g.createRadialGradient(x * s, y * s, 0, x * s, y * s, rr * s);
				gr.addColorStop(0, 'rgba(165,165,165,1)');
				gr.addColorStop(1, 'rgba(165,165,165,0)');
				g.fillStyle = gr;
				g.fillRect(0, 0, s, s);
			});
		});
		// the photograph is already lit, so the face shows it half by its own light: he looks like himself in any scene light
		const o = {map, color: 0xb4b4b4, vertexColors: true, roughness: 0.78, roughnessMap: zone, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.4};

		return (faceMats[key] = skinShade(hi ? new T.MeshPhysicalMaterial(Object.assign(o, {sheen: 0.2, sheenRoughness: 0.55, sheenColor: new T.Color(0xffc4ae)})) : new T.MeshStandardMaterial(o)));
	}

	function materials(hi) {
		const key = hi ? 'high' : 'low';
		if (mats[key]) return mats[key];
		const weave = weaveTex();
		weave.repeat.set(1, 1);
		const m = {
			body: new T.MeshStandardMaterial({vertexColors: true, roughness: 0.62, map: weave, emissive: 0xffffff, emissiveMap: skinGlowTex()}),
			hair: new T.MeshStandardMaterial({vertexColors: true, roughness: 0.4}),
			gloss: hi ? new T.MeshPhysicalMaterial({vertexColors: true, roughness: 0.34, clearcoat: 0.6, clearcoatRoughness: 0.25}) : new T.MeshStandardMaterial({vertexColors: true, roughness: 0.3})
		};
		skinShade(m.body);
		m.cornea = new T.MeshStandardMaterial({color: 0x000000, roughness: 0.08, transparent: true, blending: T.AdditiveBlending, depthWrite: false});
		if (hi) {
			m.body.bumpMap = weave;
			m.body.bumpScale = 0.35;
			m.hair.bumpMap = strandTex(11);
			m.hair.bumpScale = 0.6;
		}

		return (mats[key] = m);
	}

	function build(id, opts = {}) {
		const sp = SPEC[id];
		if (!sp) throw new Error('KC.Kids: unknown kid ' + id);
		const hi = opts.quality !== 'low';
		const isF = id === 'faris';
		const mt = materials(hi);
		const root = new T.Group();
		root.name = 'kid:' + id;
		const bank = new T.Group();
		const model = new T.Group();
		model.rotation.y = PI;
		root.add(bank);
		bank.add(model);

		const rig = new Rig(model);
		makeBones(sp, rig);
		const M = {body: new Mesher(rig), gloss: new Mesher(rig), hair: new Mesher(rig), eyes: new Mesher(rig)};
		const head = makeHead(sp, rig, M, hi);
		makeBody(sp, rig, M, hi);
		rig.finish();
		const meshes = {
			body: M.body.mesh(mt.body),
			face: M.body.mesh(faceMaterial(id, sp, hi), true, head.geo),
			hair: M.hair.mesh(mt.hair),
			gloss: M.gloss.mesh(mt.gloss, hi),
			eyes: M.eyes.mesh(mt.cornea, false)
		};
		const bones = JN.map((n) => rig.b[n]);
		const fingers = [1, -1].map((s) => {
			const n = s > 0 ? 'L' : 'R';

			return {s, a: [0, 1, 2, 3].map((f) => rig.b['f' + f + 'a' + n]), b: [0, 1, 2, 3].map((f) => rig.b['f' + f + 'b' + n]), ta: rig.b['tha' + n], tb: rig.b['thb' + n]};
		});
		const cuddle = new T.Object3D();
		cuddle.position.set(0, -0.055, sp.chest.d + 0.115);
		cuddle.rotation.y = PI; // so a model built facing -Z (the cat) looks the way the kid looks
		rig.b.spine.add(cuddle);
		let tris = 0;
		Object.values(meshes).forEach((m) => (tris += m.geometry.index.count / 3));

		/* ----- pose helpers (all write into p; no allocations) ----- */
		const L = sp.thigh + sp.shin;
		const ls = L / 0.445;
		const A = sp.ankle;
		const HIPX = sp.hipX;
		const Y0 = sp.hipY + sp.waist + sp.shY; // shoulder height when standing
		const h = sp.head;
		const hipsP = V();
		const chestP = V();
		const chestQ = new T.Quaternion();
		const body = (p, hx, hy, hz, hipYaw, hipPitch, hipRoll, spYaw, spPitch, spRoll) => {
			p.s[HX] = hx;
			p.s[HY] = hy;
			p.s[HZ] = hz;
			p.q[HIPS].setFromEuler(_e.set(hipPitch, hipYaw, hipRoll, 'YXZ'));
			p.q[SPINE].setFromEuler(_e.set(spPitch, spYaw, spRoll, 'YXZ'));
			hipsP.set(hx, sp.hipY + hy, hz);
			chestQ.copy(p.q[HIPS]).multiply(p.q[SPINE]);
			chestP.set(0, sp.waist, 0).applyQuaternion(p.q[HIPS]).add(hipsP);
		};
		// wrist target + elbow pole; local = in the chest's space (origin at the spine bone) instead of model space
		const arm = (p, s, tx, ty, tz, px, py, pz, local) => {
			const a = s > 0 ? ARML : ARMR;
			_b.set(tx, ty, tz);
			_c.set(px, py, pz);
			if (local) _b.x -= s * sp.shX, _b.y -= sp.shY;
			else {
				_a.set(s * sp.shX, sp.shY, 0).applyQuaternion(chestQ).add(chestP);
				_q.copy(chestQ).invert();
				_b.sub(_a).applyQuaternion(_q);
				_c.applyQuaternion(_q);
			}
			p.q[a + 1].setFromAxisAngle(XAXIS, ik2(sp.upper, sp.fore, _b, _c, true, p.q[a]));
			p.q[a + 2].identity();
		};
		const armFK = (p, s, swing, out, twist, bend) => {
			const a = s > 0 ? ARML : ARMR;
			p.q[a].setFromEuler(_e.set(-swing, -s * twist, s * out, 'XZY'));
			p.q[a + 1].setFromAxisAngle(XAXIS, -bend);
			p.q[a + 2].identity();
		};
		// point the fingers along f with the palm facing n (model space)
		const handAim = (p, s, fx, fy, fz, nx, ny, nz) => {
			const a = s > 0 ? ARML : ARMR;
			_f.set(-fx, -fy, -fz).normalize();
			_n.set(nx, ny, nz).addScaledVector(_f, -(nx * _f.x + ny * _f.y + nz * _f.z)).normalize();
			if (s > 0) _n.negate();
			_c.crossVectors(_n, _f);
			_q.setFromRotationMatrix(_m.makeBasis(_n, _f, _c));
			_q2.copy(chestQ).multiply(p.q[a]).multiply(p.q[a + 1]).invert();
			p.q[a + 2].copy(_q).premultiply(_q2);
		};
		const hand = (p, s, shape, w = 1) => {
			const o = s > 0 ? HANDL : HANDR;
			for (let i = 0; i < 7; i++) p.s[o + i] += (shape[i] - p.s[o + i]) * w;
		};
		// ankle target + knee pole in model space; the foot keeps a model-space pitch (toe down +) and yaw
		const leg = (p, s, tx, ty, tz, px, py, pz, pitch = 0, yaw = 0) => {
			const l = s > 0 ? LEGL : LEGR;
			_a.set(s * HIPX, 0, 0).applyQuaternion(p.q[HIPS]).add(hipsP);
			_q.copy(p.q[HIPS]).invert();
			_b.set(tx, ty, tz).sub(_a).applyQuaternion(_q);
			_c.set(px, py, pz).applyQuaternion(_q);
			p.q[l + 1].setFromAxisAngle(XAXIS, ik2(sp.thigh, sp.shin, _b, _c, false, p.q[l]));
			_q2.copy(p.q[HIPS]).multiply(p.q[l]).multiply(p.q[l + 1]).invert();
			p.q[l + 2].setFromEuler(_e.set(pitch, yaw, 0, 'YXZ')).premultiply(_q2);
		};
		const legFK = (p, s, flex, out, twist, bend, pitch = 0) => {
			const l = s > 0 ? LEGL : LEGR;
			p.q[l].setFromEuler(_e.set(-flex, s * twist, s * out, 'XZY'));
			p.q[l + 1].setFromAxisAngle(XAXIS, bend);
			p.q[l + 2].setFromAxisAngle(XAXIS, pitch);
		};
		const stand = (p, wide, toe, zL = 0, zR = 0) => {
			leg(p, 1, HIPX * wide, A, zL, 0.2, 0, 1, 0, toe);
			leg(p, -1, -HIPX * wide, A, zR, -0.2, 0, 1, 0, -toe);
		};
		// stab 1 = the head keeps a model-space direction (stabilised), 0 = it rides the chest
		const headLook = (p, yaw, pitch, roll, stab) => {
			_q.setFromEuler(_e.set(pitch, yaw, roll, 'YXZ'));
			_q2.copy(chestQ).invert().multiply(_q);
			p.q[HEAD].copy(_q).slerp(_q2, stab);
		};
		// a point given in head-centre space -> model space (after body + headLook)
		const headPt = (p, x, y, z, out) => {
			_q.copy(chestQ).multiply(p.q[HEAD]);
			out.set(x * h.scale, y * h.scale + h.cy, z * h.scale + h.cz).applyQuaternion(_q);
			_a.set(0, sp.neckY, 0).applyQuaternion(chestQ);

			return out.add(_a).add(chestP);
		};
		const face = (p, open, smile, round, lidU, lidD, happy, browY, browR) => {
			p.s[OPEN] = open;
			p.s[SMILE] = smile;
			p.s[ROUND] = round;
			p.s[LIDU] = lidU;
			p.s[LIDD] = lidD;
			p.s[HAPPY] = happy;
			p.s[BROWY] = browY;
			p.s[BROWR] = browR;
		};

		/* ----- the run cycle: feet follow ground-true paths (IK), everything else is layered on the same phase ----- */
		const ZK = [[0, 0.17], [0.09, 0.08], [0.18, -0.01], [0.27, -0.1], [0.36, -0.19], [0.46, -0.27], [0.58, -0.2], [0.72, 0.02], [0.86, 0.22], [0.95, 0.24]];
		const YK = [[0, 0.004], [0.09, 0], [0.18, 0], [0.27, 0.006], [0.36, 0.04], [0.46, 0.14], [0.58, 0.25], [0.72, 0.21], [0.86, 0.11], [0.95, 0.045]];
		const PK = [[0, -0.28], [0.08, 0], [0.2, 0.02], [0.3, 0.4], [0.38, 0.95], [0.5, 1.2], [0.62, 0.85], [0.76, 0.2], [0.9, -0.32]];
		const runPose = (p, ph, k, trip) => {
			const S = (0.92 + 0.2 * (k - 1)) * (isF ? 0.9 : 1) * (1 - 0.35 * trip);
			const bob = -(isF ? 0.03 : 0.022) * ls * Math.cos(2 * TAU * (ph - 0.17));
			const lean = (isF ? 0.2 : 0.26) + 0.07 * (k - 1) + 0.75 * trip;
			const c1 = Math.cos(TAU * ph);
			const hipYaw = -0.15 * c1 * S;
			const hipRoll = 0.07 * Math.cos(TAU * (ph - 0.18));
			body(p, 0.01 * Math.cos(TAU * (ph - 0.18)), (-0.04 * S - 0.05 * trip) * ls + bob, 0.01, hipYaw, lean * 0.45, hipRoll,
				-hipYaw * 1.9, lean * 0.55, -hipRoll * 1.3 + (isF ? 0.05 * Math.sin(TAU * ph) : 0));
			for (let s = 1; s >= -1; s -= 2) {
				const u = ph + (s > 0 ? 0 : 0.5);
				leg(p, s, s * HIPX * 0.6, A + cyc(YK, u) * ls * (0.8 + 0.25 * S), cyc(ZK, u) * ls * S + 0.02, s * 0.12, 0, 1, cyc(PK, u), 0);
				if (trip > 0.5) continue;
				const sw = Math.cos(TAU * (u - 0.03));
				armFK(p, s, 0.12 - (isF ? 0.6 : 0.74) * sw * S, (isF ? 0.36 : 0.16) + 0.05 * (1 + sw), 0.28 - 0.18 * sw, 1.45 - 0.28 * Math.cos(TAU * (u - 0.1)));
				hand(p, s, isF ? RELAX : FIST, isF ? 1 : 0.8);
			}
			headLook(p, hipYaw * 0.15, -0.02 - 0.3 * trip + (isF ? 0.03 * Math.sin(2 * TAU * ph) : 0), (isF ? 0.07 : 0.02) * Math.sin(TAU * ph), 0.85);
			if (isF) face(p, 0.6, 1, 0, 3, 5, 0, 0.004, 0.05);
			else face(p, 0.12, 0.75, 0, 1, 3, 0, 0.001, -0.12);
			p.s[WIND] = 0.5 + 0.3 * (k - 1);
		};
		const sit = (p, amt, extra) => {
			for (let s = 1; s >= -1; s -= 2) leg(p, s, s * HIPX * (1 + 0.8 * amt), A, (0.02 + (0.2 + (s > 0 ? 0.03 : 0)) * amt) * ls, s * 0.7, 1, 0.4, -0.3 * amt + (extra || 0), s * (0.15 + 0.2 * amt));
		};

		let phase = 0;
		let speed = 1;
		const ST = {
			idle(p, t) {
				const br = Math.sin(t * 2.1);
				if (isF) {
					const r = Math.sin(t * 1.55);
					const b = Math.sin(t * 3.1);
					body(p, 0.014 * r, -0.008 - 0.007 * b * b, 0, 0.06 * Math.sin(t * 0.775), 0.02, 0.035 * r, -0.04 * Math.sin(t * 0.775), 0.03 + 0.012 * br, -0.05 * r);
					stand(p, 1.25, 0.16);
					armFK(p, 1, 0.1 + 0.12 * r, 0.24 + 0.03 * br, 0.2, 0.3);
					armFK(p, -1, 0.1 - 0.12 * r, 0.24 + 0.03 * br, 0.2, 0.3);
					headLook(p, 0.18 * Math.sin(t * 0.6), -0.05 + 0.03 * b, 0.09 * Math.sin(t * 0.775 + 1), 0.5);
					face(p, 0.12 + 0.1 * Math.max(0, Math.sin(t * 0.9)), 0.85, 0, 2, 4, 0, 0.002, 0.05);
				} else {
					const sw = Math.sin(t * 0.8);
					body(p, 0.016 + 0.004 * sw, -0.006, 0, 0.1, 0, 0.045 + 0.008 * sw, -0.14, -0.02 + 0.012 * br, -0.06 - 0.008 * sw);
					stand(p, 1.3, 0.2);
					armFK(p, 1, -0.05, 0.17 + 0.02 * br, 0.3, 0.28);
					armFK(p, -1, 0.02, 0.15 + 0.02 * br, 0.3, 0.2);
					headLook(p, 0.12 * Math.sin(t * 0.45), -0.06, -0.04, 0.6);
					face(p, 0, 0.6, 0, 0, 2, 0, 0, -0.05);
				}
			},
			run(p) {
				runPose(p, phase, speed, 0);
			},
			jump(p, t) {
				const u = smooth(0, 0.22, t);
				if (isF) {
					body(p, 0, 0, 0, 0, -0.06 * u, 0, 0, -0.08, 0);
					legFK(p, 1, lerp(-0.1, 1.15, u), 0.24, 0, lerp(0.15, 1.9, u), lerp(0.7, 0.1, u));
					legFK(p, -1, lerp(-0.15, 1.0, u), 0.26, 0, lerp(0.2, 1.75, u), lerp(0.7, 0.1, u));
					for (let s = 1; s >= -1; s -= 2) {
						armFK(p, s, 0.5 + 2.45 * u, 0.3 + 0.5 * u, 0, 0.25);
						hand(p, s, OPEN_HAND);
					}
					headLook(p, 0, -0.18, 0, 0.6);
					face(p, 0.8, 0.9, 0.15, 6, 2, 0, 0.007, 0.1);
				} else {
					body(p, 0, 0, 0, 0.12 * u, -0.04, 0, -0.2 * u, -0.05, 0);
					legFK(p, 1, lerp(-0.1, 1.3, u), 0.05, 0, lerp(0.2, 1.7, u), 0.25);
					legFK(p, -1, lerp(-0.3, -0.35, u), 0.05, 0, lerp(0.3, 1.5, u), 0.9);
					armFK(p, -1, 0.3 + 2.65 * u, 0.25 + 0.4 * u, 0, 0.2);
					armFK(p, 1, -0.75 * u, 0.35, 0, 0.5);
					hand(p, -1, FIST);
					hand(p, 1, OPEN_HAND, 0.6);
					headLook(p, 0, -0.14, 0, 0.7);
					face(p, 0.45, 1, 0, 4, 2, 0, 0.005, -0.05);
				}
				p.s[SQ] = 0.05 * (1 - u);
				p.s[WIND] = 0.6;
			},
			fall(p, t) {
				// arms out for balance and circling a little, legs reaching for the ground
				const w = Math.sin(t * 9);
				const w2 = Math.cos(t * 9);
				body(p, 0, 0, 0, 0.1 * w, 0.08, 0.04 * w, -0.16 * w, 0.1, 0.05 * w);
				legFK(p, 1, 0.55 + 0.1 * w, 0.14, 0, 0.6 - 0.15 * w, 0.2);
				legFK(p, -1, 0.1 - 0.1 * w, 0.16, 0, 0.85 + 0.15 * w, 0.55);
				armFK(p, 1, 0.5 + 0.25 * w2, 1.05 + 0.2 * w, 0.4, 0.7 - 0.2 * w);
				armFK(p, -1, 0.3 - 0.25 * w2, 1.15 - 0.2 * w, 0.4, 0.55 + 0.2 * w);
				hand(p, 1, OPEN_HAND);
				hand(p, -1, OPEN_HAND);
				headLook(p, 0, 0.18, 0.04 * w, 0.7);
				face(p, 0.55, 0.7, 0.35, 7, 0, 0, 0.006, 0.12);
				p.s[WIND] = 0.4;
			},
			land(p, t) {
				const e = t / 0.3;
				const c = e < 0.22 ? 1 - (1 - e / 0.22) ** 2 : 1 - smooth(0.22, 1, e);
				body(p, 0, (-0.03 - 0.085 * c) * ls, 0, 0, 0.1 + 0.12 * c, 0, 0, 0.1 + 0.16 * c, 0);
				leg(p, 1, HIPX * 1.15, A, 0.1 * ls, 0.25, 0, 1, 0, 0.1);
				leg(p, -1, -HIPX * 1.15, A + 0.01, -0.05 * ls, -0.25, 0, 1, 0.25, -0.1);
				for (let s = 1; s >= -1; s -= 2) armFK(p, s, 0.2 - 0.6 * c, 0.35 + 0.3 * c, 0, 0.6);
				headLook(p, 0, 0.04, 0, 0.9);
				face(p, 0.3, 0.9, 0, 0, 5, 0, 0.002, 0);
				p.s[SQ] = -0.07 * c;
				p.s[WIND] = 0.3;
			},
			slide(p, t) {
				const w = Math.sin(t * 15) * 0.006;
				body(p, 0, 0.112 - sp.hipY + w, 0, 0.14, -1.2, 0.07, -0.12, 0.14, 0);
				leg(p, -1, -HIPX * 0.9, A + 0.02, 0.43 * ls, -0.2, 1, 0.3, -0.55, -0.12);
				leg(p, 1, HIPX * 1.5, A, 0.21 * ls, 0.5, 1, 0.3, 0, 0.25);
				arm(p, 1, 0.2, 0.035, -0.26 * ls, 0.5, 0.3, -1);
				handAim(p, 1, 0.3, -0.25, -1, 0, -1, -0.2);
				hand(p, 1, OPEN_HAND);
				armFK(p, -1, 0.9 + 0.1 * Math.sin(t * 7), 0.95, 0, 0.6);
				hand(p, -1, OPEN_HAND, 0.7);
				headLook(p, 0, -0.34, 0, 1);
				face(p, isF ? 0.75 : 0.3, 1, 0, 2, 6, 0, 0.004, -0.1);
				p.s[WIND] = 1;
			},
			stumble(p, t) {
				const e = t / 0.95;
				const trip = smooth(0, 0.16, e) * (1 - smooth(0.55, 1, e));
				runPose(p, phase, speed * 0.8, trip);
				const a = t * 14;
				armFK(p, 1, a, 0.55, 0, 0.3);
				armFK(p, -1, a + 2.4, 0.55, 0, 0.3);
				hand(p, 1, OPEN_HAND);
				hand(p, -1, OPEN_HAND);
				face(p, 0.7, lerp(-0.1, 0.8, smooth(0.7, 1, e)), 0.8 * (1 - smooth(0.7, 1, e)), 8, 0, 0, 0.008, 0.5);
			},
			celebrate(p, t) {
				if (isF) {
					const T0 = 0.62;
					const u = (t % T0) / T0;
					const air = u > 0.25 ? Math.sin((PI * (u - 0.25)) / 0.75) : 0;
					const cr = u < 0.25 ? Math.sin((PI * u) / 0.25) : 0;
					const tilt = Math.sin((TAU * t) / (2 * T0));
					body(p, 0, 0.1 * air - 0.05 * cr - 0.01, 0, 0.1 * tilt, 0.03, 0, 0, -0.08, 0.07 * tilt);
					for (let s = 1; s >= -1; s -= 2) {
						leg(p, s, s * HIPX * (1.4 + 0.3 * air), A + 0.085 * air, 0, s * 0.3, 0, 1, 0.7 * air, s * 0.2);
						arm(p, s, s * 0.235, sp.shY + 0.13 + 0.02 * air, 0.04, s, -0.5, -0.4, true); // fists beside the (big) head, clear of the hair
						handAim(p, s, s * 0.15, 1, 0, 0, 0, 1);
						hand(p, s, FIST);
					}
					headLook(p, 0, -0.14, 0.13 * tilt, 0.3);
					face(p, 0.95, 1, 0, 0, 0, 1, 0.006, 0.1);
				} else {
					const c = t % 3.4;
					const pump = c < 0.9 ? Math.sin((PI * c) / 0.9) : 0;
					const th = smooth(0.8, 1.25, c) * (1 - smooth(3.1, 3.4, c));
					const sw = Math.sin(t * 1.1);
					body(p, 0.014, 0.05 * pump * pump - 0.008, 0, 0.12, 0, 0.04, -0.22 + 0.04 * sw, -0.05, -0.05);
					stand(p, 1.35, 0.22);
					arm(p, -1, lerp(-0.17, -0.13, th), lerp(sp.shY + 0.2 * pump - 0.06, sp.shY - 0.075, th), lerp(0.08, 0.2, th), -1, -0.6, -0.4, true);
					handAim(p, -1, lerp(0, 1, th), lerp(1, 0.05, th), 0.2 * th, lerp(1, 0, th), 0, lerp(0, -1, th));
					hand(p, -1, FIST);
					hand(p, -1, THUMB, th);
					arm(p, 1, HIPX + 0.09, -0.02, 0.01, 1, 0.1, -0.7, true);
					hand(p, 1, FIST, 0.7);
					headLook(p, 0.12 * th, -0.08 + 0.05 * Math.sin(t * 5) * th, -0.07, 0.4);
					face(p, 0.3 * pump, 0.95, 0, 0, 4, 0, 0.003, -0.12);
					p.s[GLASSES] = smooth(0.15, 0.6, t);
				}
			},
			cool(p, t) {
				if (isF) {
					// hugs himself and wriggles, laughing
					const tw = Math.sin(t * 2.4);
					body(p, 0, -0.012 - 0.012 * Math.abs(Math.sin(t * 4.8)), 0, 0.1 * tw, 0, 0, 0.28 * tw, -0.04, 0.07 * tw);
					stand(p, 1.2, 0.15);
					arm(p, 1, -0.055, sp.shY - 0.04, sp.chest.d + 0.035, 0.4, -1, 0.3, true);
					arm(p, -1, 0.055, sp.shY - 0.085, sp.chest.d + 0.045, -0.4, -1, 0.3, true);
					hand(p, 1, OPEN_HAND, 0.5);
					hand(p, -1, OPEN_HAND, 0.5);
					headLook(p, 0, 0.04, 0.2 * tw, 0.2);
					face(p, 0.9, 1, 0, 0, 0, 1, 0.006, 0.1);
				} else {
					// sunglasses down, both hands throw the rock-on sign, nodding to a beat
					const beat = Math.sin(t * 5.2);
					const b2 = Math.sin(t * 2.6);
					body(p, 0.012 * b2, -0.012 - 0.01 * Math.abs(beat), 0, 0.08 * b2, -0.05, 0.04 * b2, -0.05 * b2, -0.08, -0.06 * b2);
					stand(p, 1.5, 0.25);
					for (let s = 1; s >= -1; s -= 2) {
						arm(p, s, s * (0.2 + 0.012 * beat), sp.shY + 0.05 + 0.015 * beat * s, 0.1, s * 0.7, -1, -0.25, true);
						handAim(p, s, s * 0.18, 1, 0.1, 0, 0, 1);
						hand(p, s, ROCK);
					}
					headLook(p, 0.1 * b2, -0.1 + 0.04 * beat, 0.1 * b2, 0.3);
					face(p, 0.35, 1, 0, 0, 3, 0, 0.004, -0.1);
					p.s[GLASSES] = smooth(0, 0.35, t);
				}
			},
			select(p, t) {
				const br = Math.sin(t * 2.1);
				if (isF) {
					// bounces on his toes and waves with both hands
					const b = Math.abs(Math.sin(t * 3.4));
					body(p, 0, 0.022 * b - 0.004, 0, 0, 0.02, 0.04 * Math.sin(t * 1.7), 0, -0.05, 0);
					leg(p, 1, HIPX * 1.3, A + 0.022 * b, 0, 0.2, 0, 1, 0.4 * b, 0.18);
					leg(p, -1, -HIPX * 1.3, A + 0.022 * b, 0, -0.2, 0, 1, 0.4 * b, -0.18);
					for (let s = 1; s >= -1; s -= 2) {
						const wv = Math.sin(t * 9 + s);
						arm(p, s, s * (0.19 + 0.05 * wv), sp.shY + 0.15, 0.06, s, -0.8, -0.2, true);
						handAim(p, s, s * 0.35 * wv, 1, 0, 0, 0, 1);
						hand(p, s, OPEN_HAND);
					}
					headLook(p, 0, -0.1, 0.1 * Math.sin(t * 1.7), 0.4);
					face(p, 0.75, 1, 0, 2, 2, smooth(0.5, 0.9, Math.sin(t * 1.3)), 0.006, 0.08);
				} else {
					// weight on one leg, a hand on his hip, the thumbs-up from the photo
					const c = t % 4.2;
					const th = smooth(0.25, 0.75, c) * (1 - smooth(3.5, 4.1, c));
					const sw = Math.sin(t * 0.8);
					body(p, 0.016 + 0.004 * sw, -0.006, 0, 0.1, 0, 0.045, -0.2, -0.03 + 0.012 * br, -0.06);
					stand(p, 1.3, 0.2);
					arm(p, -1, lerp(-0.13, -0.13, th), lerp(-0.12, sp.shY - 0.07, th), lerp(0.03, 0.2, th), -1, -0.4, -0.6, true);
					handAim(p, -1, th, lerp(-1, 0.05, th), 0.2, lerp(1, 0, th), 0, -th);
					hand(p, -1, THUMB, th);
					arm(p, 1, HIPX + 0.09, -0.02, 0.01, 1, 0.1, -0.7, true);
					hand(p, 1, FIST, 0.7);
					headLook(p, 0.1 * th, -0.07 + 0.03 * Math.sin(t * 4.5) * th, -0.08 * th, 0.5);
					face(p, 0, 0.6 + 0.35 * th, 0, 0, 2 + 2 * th, 0, 0.002 * th, -0.08);
				}
			},
			sad(p, t) {
				// plops down, rubs his head, then looks up and smiles: never hurt
				const st = smooth(0, 0.5, t);
				const tb = Math.max(0, t - 0.42);
				const plop = Math.exp(-tb * 9) * Math.sin(tb * 24) * 0.014 * (t > 0.42 ? 1 : 0);
				const rub = smooth(0.5, 0.95, t) * (1 - smooth(2.3, 2.8, t));
				const ok = smooth(2.4, 3.1, t);
				const sw = Math.sin(t * 1.3) * ok;
				body(p, 0, lerp(-0.01, 0.094 - sp.hipY, st) + plop, -0.08 * st, 0, lerp(0.1, -0.2, st), 0, 0, lerp(0.05, 0.4 - 0.14 * ok, st), 0.04 * sw);
				sit(p, st);
				headLook(p, 0.1 * sw, lerp(0.05, 0.32, st) * (1 - ok) - 0.14 * ok, 0.12 * rub + 0.05 * sw, 0.8);
				arm(p, 1, 0.19, lerp(Y0 - 0.36, 0.04, st), -0.06 - 0.06 * st, 0.6, 0.2, -1);
				hand(p, 1, OPEN_HAND, st);
				headPt(p, -h.rx * 0.84, 0.035 + 0.014 * Math.sin(t * 11), 0.085 + 0.014 * Math.cos(t * 11), _f);
				const rx = lerp(-HIPX * 1.9, _f.x, rub);
				const ry = lerp(lerp(Y0 - 0.36, 0.27, st), _f.y, rub);
				const rz = lerp(0.16 * st, _f.z, rub);
				arm(p, -1, rx, ry, rz, -1, -0.2 - 0.6 * rub, -0.3);
				hand(p, -1, OPEN_HAND, 0.4 + 0.3 * rub);
				face(p, 0.12 * ok, lerp(-0.7, 0.85, ok), 0.25 * (1 - ok), lerp(-7, 0, ok), 3 * ok, 0, -0.002 * (1 - ok), lerp(0.7, 0, ok));
			},
			fly(p, t) {
				// hangs from the balloon string in his right hand, legs pedalling the air
				const s1 = Math.sin(t * 1.4);
				const k1 = Math.sin(t * 3.2);
				body(p, 0, 0, 0, 0.1 * s1, 0.05, 0.06 * s1, 0.08, -0.08, -0.05 * s1);
				legFK(p, 1, 0.3 + 0.28 * k1, 0.06, 0, 0.55 - 0.25 * k1, 0.5);
				legFK(p, -1, 0.3 - 0.28 * k1, 0.06, 0, 0.55 + 0.25 * k1, 0.5);
				armFK(p, -1, 2.95, 0.4, 0, 0.12);
				hand(p, -1, FIST);
				armFK(p, 1, 0.1, 1 + 0.15 * s1, 0, 0.3);
				hand(p, 1, OPEN_HAND);
				headLook(p, 0.25 * Math.sin(t * 0.7), -0.16, 0, 0.5);
				face(p, 0.5, 0.95, 0.1, 5, 0, 0, 0.006, 0.1);
				p.s[WIND] = 0.3;
			},
			cuddle(p, t) {
				// sits and hugs the cat to his chest, cheek down, rocking
				const st = smooth(0, 0.45, t);
				const rock = Math.sin(t * 2.2) * st;
				body(p, 0.01 * rock, lerp(-0.01, 0.094 - sp.hipY, st), -0.06 * st, 0, lerp(0, -0.16, st), 0.03 * rock, 0, lerp(0.05, 0.3, st), 0.05 * rock);
				sit(p, st);
				for (let s = 1; s >= -1; s -= 2) {
					arm(p, s, s * 0.1, 0.035 + (s > 0 ? 0.035 : 0), sp.chest.d + 0.15, s * 0.8, -0.7, 0.2, true);
					handAim(p, s, -s * 0.6, 0.1, 0.8, -s, 0, -0.2);
					hand(p, s, OPEN_HAND, 0.5);
				}
				headLook(p, 0, 0.3, 0.2 + 0.04 * rock, 0.2);
				face(p, 0.25, 1, 0, 0, 0, st, 0.004, 0.25);
			}
		};

		// short flourishes layered on whatever is playing; e rises 0 -> 1 -> 0
		const additive = (p, name, e) => {
			if (name === 'collect') {
				p.q[ARMR].slerp(_q.setFromEuler(_e.set(-2.75, 0, -0.2, 'XZY')), e);
				p.q[ARMR + 1].slerp(_q.setFromAxisAngle(XAXIS, -0.5), e);
				hand(p, -1, FIST, e);
				p.s[HY] += 0.02 * e;
				p.s[SMILE] = lerp(p.s[SMILE], 1, e);
				p.s[OPEN] = Math.max(p.s[OPEN], 0.5 * e);

				return;
			}
			const d = name === 'laneLeft' ? 1 : -1; // model +X is his left
			p.q[SPINE].multiply(_q.setFromEuler(_e.set(0, d * 0.2 * e, -d * 0.14 * e, 'YXZ')));
			p.q[HEAD].multiply(_q.setFromEuler(_e.set(0, d * 0.28 * e, -d * 0.08 * e, 'YXZ')));
			p.q[d > 0 ? ARMR : ARML].premultiply(_q.setFromAxisAngle(_a.set(0, 0, 1), -d * 0.55 * e));
			p.s[HX] += d * 0.02 * e;
			p.s[HY] += 0.018 * e;
			p.s[LOOKX] += d * 0.3 * e;
		};

		/* ----- runtime: cross-fade, apply to the bones, then the things nobody keyframes ----- */
		const cur = new Pose().reset();
		const from = new Pose().reset();
		const tgt = new Pose().reset();
		let state = 'idle';
		let stT = 0;
		let fadeT = 1;
		let fadeD = 0.2;
		let durOver = 0;
		let nextOver = null;
		let addName = null;
		let addT = 0;
		let lean = 0;
		let leanTo = 0;
		const rnd = rng(isF ? 41 : 17);
		let blinkIn = 1.2;
		let blinkT = -1;
		let dartIn = 2.6;
		let dartX = 0;
		let dartY = 0;
		let lookX = 0;
		let lookY = 0;
		const SPREAD = [0.3, 0.09, -0.1, -0.32];
		const HAIR = {fringe: [-1, 0, -0.05, 0], back: [1, 0, 0.1, 0], sideL: [0, 1, 0, 0.04], sideR: [0, -1, 0, -0.04], front: [-0.7, 0, -0.04, 0], top: [0.3, 0, 0.03, 0]};
		const hairS = head.hair.map((g, i) => ({bone: g.bone, k: HAIR[g.name], flare: new Spring(150 + i * 14, 9 + i), sx: new Spring(130 + i * 11, 9), sz: new Spring(140 + i * 9, 9)}));
		const packS = new Spring(170, 10);
		const cheekS = new Spring(320, 13);
		const tracker = new Tracker(rig.b.hc);
		const glassRest = head.glasses ? head.glasses.position.clone() : null;
		const packRest = rig.b.pack ? rig.b.pack.position.y : 0;
		const on = {}; // what he wears now: type -> colour
		const capeB = [0, 1, 2, 3].map((i) => rig.b['gCape' + i]);
		const capeS = new Spring(40, 5);
		let stream = 0;
		let capeT = 0;

		const api = {
			id, root, height: sp.height,
			anchors: {handL: rig.b.handL, handR: rig.b.handR, head: rig.b.hc, chest: rig.b.spine, cuddle},
			info: {triangles: tris, meshes: 5, bones: rig.bones.length},
			get state() {
				return state;
			},
			play(name, o) {
				if (ADD[name]) {
					addName = name;
					addT = 0;

					return api;
				}
				const d = DEF[name];
				if (!d || (name === state && !d.restart)) return api;
				if (state === 'land' && name === 'run') phase = 0.06;
				from.copy(cur);
				fadeD = o && o.fade !== undefined ? o.fade : d.fade;
				fadeT = fadeD > 0 ? 0 : 1;
				durOver = (o && o.duration) || 0;
				nextOver = (o && o.then) || null;
				state = name;
				stT = 0;

				return api;
			},
			setLean(v) {
				leanTo = clamp(v || 0, -1, 1);
			},
			setSpeed(k) {
				speed = clamp(k || 0, 0.3, 2.2);
			},
			setGrounded(g) {
				if (g && (state === 'jump' || state === 'fall')) api.play('land');
			},
			update(dt) {
				dt = clamp(dt || 0, 0, 0.1);
				stT += dt;
				phase = (phase + dt * (isF ? 1.8 : 1.52) * (0.62 + 0.38 * speed) * (state === 'stumble' ? 1.5 : 1)) % 1;
				const d = DEF[state];
				ST[state](tgt.reset(), stT);
				if (fadeT < 1) {
					fadeT = Math.min(1, fadeT + dt / fadeD);
					cur.mix(from, tgt, fadeT * fadeT * (3 - 2 * fadeT));
				} else cur.copy(tgt);
				if (addName) {
					addT += dt;
					if (addT >= ADD[addName]) addName = null;
					else additive(cur, addName, Math.sin((PI * addT) / ADD[addName]));
				}
				apply(dt);
				const dur = durOver || d.dur;
				if (dur && stT >= dur) api.play(nextOver || d.next, {fade: d.out});
			},
			// wardrobe: ids are 'type' or 'type-colour' (KC.Kids.wardrobe); one per type, an empty list is the plain outfit
			equip(items) {
				for (const k in on) delete on[k];
				(items || []).forEach((it) => {
					const [type, col] = String(it).split('-');
					if (WEARS[type] && WEAR[col || WEARS[type]]) on[type] = WEAR[col || WEARS[type]];
				});
				[meshes.body, meshes.gloss].forEach((m) => {
					const c0 = m.geometry.userData.color0;
					if (!c0) return;
					m.geometry.attributes.color.array.set(c0);
					m.geometry.attributes.color.needsUpdate = true;
				});
				const C = (v) => new T.Color(v);
				const lo = (c) => c.clone().multiplyScalar(0.72);
				const red = C(WEAR.red);
				if (on.cap) repaint(meshes.body, 'cap', red, lo(red), C(on.cap), lo(C(on.cap)));
				if (on.cape) repaint(meshes.body, 'cape', red, lo(red), C(on.cape), lo(C(on.cape)));
				if (on.pack) repaint(meshes.body, 'pack', C(sp.pack || 0), C(sp.packLo || 0), C(on.pack), lo(C(on.pack)));
				if (on.shoes) repaint(meshes.gloss, 'shoe', C(sp.shoe), C(sp.shoeAccent), C(on.shoes), C(sp.shoeAccent));
				if (on.shades) repaint(meshes.gloss, 'shades', C(0x0b0b0e), C(0x0b0b0e), C(on.shades), C(on.shades));
				if (on.kit) {
					const k = C(on.kit);
					repaint(meshes.body, 'shirt', C(sp.shirt), C(sp.shirtLo), k, lo(k));
					const n = C(k.r * 0.3 + k.g * 0.6 + k.b * 0.1 > 0.35 ? '#1c2338' : NUM); // the number stays readable on a light shirt
					repaint(meshes.body, 'num', C(NUM), C(NUM), n, n);
				}
				const show = (name, v) => rig.b[name] && rig.b[name].scale.setScalar(v ? 1 : 0.001);
				show('gCap', on.cap);
				show('gCape0', on.cape);
				show('gTie', on.cape);
				show('gNum', on.kit);
				// a cape or a numbered shirt takes the backpack's place
				show('pack', !on.cape && !on.kit);
				show('straps', !on.cape && !on.kit);
				head.hair.forEach((g) => g.bone.scale.setScalar(on.cap ? 0.001 : 1)); // the cap sits on the short hair, the locks go under it
				api.gear = Object.keys(on);

				return api;
			},
			dispose() {
				if (root.parent) root.parent.remove(root);
				Object.values(meshes).forEach((m) => m.geometry.dispose());
				rig.skeleton.dispose();
			}
		};

		function apply(dt) {
			const s = cur.s;
			for (let i = 0; i < bones.length; i++) bones[i].quaternion.copy(cur.q[i]);
			rig.b.hips.position.set(s[HX], sp.hipY + s[HY], s[HZ]);
			lean += (leanTo - lean) * (1 - Math.exp(-dt * 12));
			bank.rotation.z = -lean * 0.22;
			bank.rotation.y = -lean * 0.2;

			// what the body did to the head this frame (model space), for everything that lags behind
			const acc = tracker.update(dt);
			const e = model.matrixWorld.elements;
			const ax = acc.x * e[0] + acc.y * e[1] + acc.z * e[2];
			const ay = acc.x * e[4] + acc.y * e[5] + acc.z * e[6];
			const az = acc.x * e[8] + acc.y * e[9] + acc.z * e[10];
			const wind = s[WIND];
			for (let i = 0; i < hairS.length; i++) {
				const g = hairS[i];
				const fl = g.flare.step(dt, -ay * 1.2, 0.3);
				const sx = g.sx.step(dt, -ax * 0.9, 0.25);
				const sz = g.sz.step(dt, az * 0.9, 0.25);
				g.bone.rotation.x = sz * 0.7 + fl * g.k[0] + wind * g.k[2];
				g.bone.rotation.z = sx * 0.7 + fl * g.k[1] + wind * g.k[3];
			}
			const ch = cheekS.step(dt, -ay * 1.1, 0.25);
			const sq = 1 + s[SQ] - ch * 0.05;
			const inv = 1 / Math.sqrt(sq);
			bank.scale.set(inv, sq, inv);
			if (rig.b.pack) {
				const pk = packS.step(dt, -ay * 1.1 + az * 0.5, 0.4);
				rig.b.pack.rotation.x = Math.max(-0.02, pk * 0.9);
				rig.b.pack.position.y = packRest + clamp(-pk * 0.04, -0.012, 0.012);
			}
			if (on.cape) {
				// cape: streams out behind when he moves, hangs and sways when he stands; each panel lags the one above
				const moving = state === 'run' || state === 'jump' || state === 'fall' || state === 'fly' || state === 'stumble';
				stream += ((moving ? 0.45 + 0.25 * speed : 0.1) - stream) * (1 - Math.exp(-dt * 5));
				capeT += dt * (4 + 6 * stream);
				const cs = clamp(capeS.step(dt, -ay * 1.1 + az * 0.6, 0.6) * 1.2, -0.08, 0.6);
				for (let i = 0; i < 4; i++) {
					capeB[i].rotation.x = (i ? -0.13 : 1) * stream + (i ? 0.5 : 1) * cs + Math.sin(capeT - i * 1.1) * 0.15 * stream * (0.5 + 0.5 * i);
					capeB[i].rotation.z = (i ? 0.3 : 1) * lean * 0.2 + Math.sin(capeT * 0.63 - i * 0.9) * 0.05 * stream;
				}
			}

			// hands
			for (let i = 0; i < 2; i++) {
				const F = fingers[i];
				const o = F.s > 0 ? HANDL : HANDR;
				for (let f = 0; f < 4; f++) {
					F.a[f].rotation.set(-SPREAD[f] * s[o + 6], 0, -F.s * s[o + f] * 1.45);
					F.b[f].rotation.z = -F.s * s[o + f] * 1.6;
				}
				const th = s[o + 4];
				const to = s[o + 5];
				F.ta.rotation.set(-(0.9 + 0.6 * to - 0.15 * th), 0, -F.s * (0.35 + 0.8 * th - 0.35 * to));
				F.tb.rotation.z = -F.s * (0.25 + 0.75 * th - 0.25 * to);
			}

			// face: blinks and little eye darts happen by themselves
			blinkIn -= dt;
			if (blinkIn <= 0 && blinkT < 0) {
				blinkT = 0;
				blinkIn = 1.6 + rnd() * 3.4;
			}
			let blink = 0;
			if (blinkT >= 0) {
				blinkT += dt;
				if (blinkT >= 0.17) blinkT = -1;
				else blink = Math.sin((PI * blinkT) / 0.17);
			}
			dartIn -= dt;
			if (dartIn <= 0) {
				dartIn = 0.6 + rnd() * 2.2;
				dartX = (rnd() - 0.5) * 0.16;
				dartY = (rnd() - 0.5) * 0.05;
			}
			const kk = 1 - Math.exp(-dt * 26);
			lookX += (dartX + s[LOOKX] - lookX) * kk;
			lookY += (dartY + s[LOOKY] - lookY) * kk;
			const open = s[OPEN];
			const smile = s[SMILE];
			const happy = s[HAPPY];
			// the eyes and mouth are the photograph: only the lids move (a blink, a soft squint when he laughs), and the
			// cheeks and jaw give a hint of expression. More would pull his real face out of shape.
			const shut = Math.max(0.001, blink, 0.3 * happy);
			head.lids[0].scale.y = head.lids[1].scale.y = shut;
			const mi = meshes.face.morphTargetInfluences;
			mi[0] = 0.22 * open * (1 - 0.4 * s[ROUND]);
			mi[1] = clamp(0.45 * Math.max(0, smile) * (0.5 + 0.5 * open) + 0.3 * happy + ch * 1.6, -0.4, 1);
			if (head.glasses) {
				const worn = on.shades ? 1 : sp.glasses ? s[GLASSES] : 0;
				const g = 1 - worn;
				head.glasses.rotation.x = -g * 0.95;
				head.glasses.scale.setScalar(Math.max(0.001, smooth(0, 0.2, worn))); // put away unless he wears them: his curls show
				head.glasses.position.set(glassRest.x, glassRest.y + g * 0.066, glassRest.z + g * 0.05);
			}
		}

		api.equip(opts.wear);
		api.update(0);

		return api;
	}

	KC.Kids = {
		// resolves when both face photographs are in their textures (start them loading now, not at the first build)
		ready: Promise.all(Object.keys(SPEC).map((id) => faceMap(id, SPEC[id].skin).userData.loaded)),
		list: Object.keys(SPEC).map((id) => ({id, color: SPEC[id].color, portrait: SPEC[id].portrait})),
		states: Object.keys(DEF).concat(Object.keys(ADD)),
		// what kid.equip() understands: 'type' or 'type-colour'; types maps each type to its default colour
		wardrobe: {types: WEARS, colors: WEAR},
		build
	};
	// the toolkit cat.js builds on
	KC.CharKit = {Rig, Mesher, Pose: null, Spring, Tracker, grid, loft, limb, ball, sweep, canvasTex, eyeTex, makeEye, eyeMaterial, ik2, cyc, rng, xf, clamp, lerp, sat, smooth, gauss, V, PI, TAU, DEG};
})();
