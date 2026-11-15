/* Hero Brawl: the modelling kit the fighters are built with.
     HB.Forge.mat.skin(color) / cloth(color, map) / hair(color) / gloss(color)   physical materials (shared by key)
     HB.Forge.tex.denim(base, wash) / knit(base) / iris(color) / print(fn)       canvas textures
     HB.Forge.taper(rTop, rBot, len)       a limb: a capsule that narrows, hanging down from its joint (y 0 .. -len)
     HB.Forge.lathe(profile)               a body shell from [[radius, y], ...] (bottom to top)
     HB.Forge.head({jaw, cheek, chin, brow, back})   a sculpted head (unit size; scale it)
     HB.Forge.part(parent, geo, mat, {pos, scale, rot})   add a mesh (casts shadows)
     new HB.Rig()   a skeleton of joint groups that eases toward poses ({joint: [x, y, z]}, lift, shift)
     new HB.Face(...)  eyes that look and blink, brows and mouths for each mood
   Everything is plain Three.js meshes: no model files, works offline. */
(function () {
	'use strict';
	const HB = (window.HB = window.HB || {});
	const K = window.Kit3D;
	const T = K.THREE;
	const TAU = Math.PI * 2;

	/* ---------- materials ---------- */
	const CACHE = new Map();
	const keep = (key, make) => {
		if (!CACHE.has(key)) {
			const m = make();
			m.userData.shared = true;
			CACHE.set(key, m);
		}

		return CACHE.get(key);
	};
	const mat = {
		// skin: soft, with a warm sheen at grazing angles (reads as light passing through skin)
		skin: (color, {sheen = '#ff9c80', rough = 0.52, coat = 0.08} = {}) => keep(`skin${color}${sheen}${rough}${coat}`, () => new T.MeshPhysicalMaterial({
			color, roughness: rough, metalness: 0, sheen: 0.55, sheenColor: new T.Color(sheen), sheenRoughness: 0.45, clearcoat: coat, clearcoatRoughness: 0.5
		})),
		// fabric: matte with a velvety edge
		cloth: (color, map = null, {rough = 0.86, sheen = 0.35, tint = null, bump = null, bumpScale = 1.2} = {}) => keep(`cloth${color}${map ? map.uuid : ''}${rough}${sheen}`, () => {
			const base = new T.Color(tint || color);
			const m = new T.MeshPhysicalMaterial({color, map, roughness: rough, metalness: 0, sheen, sheenColor: base.clone().lerp(new T.Color('#ffffff'), 0.3), sheenRoughness: 0.8});
			if (bump) {
				m.bumpMap = bump;
				m.bumpScale = bumpScale;
			}

			return m;
		}),
		// hair: dark strands (a streaked texture in colour and bump) with a soft shine
		hair: (color, {rough = 0.6} = {}) => keep(`hair${color}${rough}`, () => {
			const st = tex.strands(color);
			const m = new T.MeshPhysicalMaterial({
				color: '#ffffff', map: st, bumpMap: st, bumpScale: 1.4, roughness: rough, metalness: 0,
				sheen: 0.35, sheenColor: new T.Color('#5a4e46'), sheenRoughness: 0.5, clearcoat: 0.06, clearcoatRoughness: 0.5
			});

			return m;
		}),
		// glossy: eyes, rubber soles, the belt buckle
		gloss: (color, {rough = 0.18, coat = 1, metal = 0} = {}) => keep(`gloss${color}${rough}${coat}${metal}`, () => new T.MeshPhysicalMaterial({
			color, roughness: rough, metalness: metal, clearcoat: coat, clearcoatRoughness: 0.08
		})),
		flat: (color, opacity = 1) => keep(`flat${color}${opacity}`, () => new T.MeshBasicMaterial({color, transparent: opacity < 1, opacity, toneMapped: false}))
	};

	/* ---------- canvas textures ---------- */
	function canvas(w, h, draw) {
		const cv = document.createElement('canvas');
		cv.width = w;
		cv.height = h;
		draw(cv.getContext('2d'), w, h);
		const tx = new T.CanvasTexture(cv);
		tx.colorSpace = T.SRGBColorSpace;
		tx.anisotropy = 8;
		tx.userData.shared = true;

		return tx;
	}

	const rnd = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

	const tex = {
		// denim: diagonal twill, slubby noise, a lighter wash down the middle of each leg
		denim(base, wash = 0.35, seed = 7) {
			return keep(`denim${base}${wash}`, () => {
				const r = rnd(seed);
				const t = canvas(256, 256, (c, w, h) => {
					c.fillStyle = base;
					c.fillRect(0, 0, w, h);
					// the wash: a soft light band
					const g = c.createLinearGradient(0, 0, w, 0);
					g.addColorStop(0, 'rgba(255,255,255,0)');
					g.addColorStop(0.5, `rgba(235,242,255,${wash})`);
					g.addColorStop(1, 'rgba(255,255,255,0)');
					c.fillStyle = g;
					c.fillRect(0, 0, w, h);
					// twill
					c.lineWidth = 1.2;
					for (let i = -h; i < w; i += 3) {
						c.strokeStyle = `rgba(${r() < 0.5 ? '255,255,255' : '10,20,50'},${0.05 + r() * 0.08})`;
						c.beginPath();
						c.moveTo(i, h);
						c.lineTo(i + h, 0);
						c.stroke();
					}
					// slubs
					for (let i = 0; i < 900; i++) {
						c.fillStyle = `rgba(255,255,255,${r() * 0.12})`;
						c.fillRect(r() * w, r() * h, 1 + r() * 5, 1);
					}
				});
				t.wrapS = t.wrapT = T.RepeatWrapping;
				t.repeat.set(2, 2);

				return t;
			});
		},
		// cotton knit: a fine grain so a T-shirt isn't plastic
		knit(base, seed = 3) {
			return keep(`knit${base}`, () => {
				const r = rnd(seed);
				const t = canvas(128, 128, (c, w, h) => {
					c.fillStyle = base;
					c.fillRect(0, 0, w, h);
					for (let y = 0; y < h; y += 2) {
						for (let x = 0; x < w; x += 2) {
							const v = r();
							c.fillStyle = v < 0.5 ? `rgba(0,0,0,${v * 0.1})` : `rgba(255,255,255,${(v - 0.5) * 0.08})`;
							c.fillRect(x, y, 2, 2);
						}
					}
				});
				t.wrapS = t.wrapT = T.RepeatWrapping;
				t.repeat.set(3, 3);

				return t;
			});
		},
		// an iris: dark limbal ring, radial fibres, a deep pupil and two catch-lights
		iris(color, {pupil = 0.36} = {}) {
			return keep(`iris${color}${pupil}`, () => canvas(256, 256, (c, w) => {
				const R = w / 2;
				c.translate(R, R);
				const g = c.createRadialGradient(0, 0, R * 0.1, 0, 0, R);
				const col = new T.Color(color);
				const lite = col.clone().lerp(new T.Color('#ffd9a0'), 0.35).getStyle();
				g.addColorStop(0, lite);
				g.addColorStop(0.55, color);
				g.addColorStop(0.86, col.clone().multiplyScalar(0.45).getStyle());
				g.addColorStop(0.97, '#0b0604');
				g.addColorStop(1, 'rgba(11,6,4,0)');
				c.fillStyle = g;
				c.beginPath();
				c.arc(0, 0, R, 0, TAU);
				c.fill();
				const r = rnd(11);
				for (let i = 0; i < 140; i++) {
					const a = r() * TAU;
					c.strokeStyle = `rgba(${r() < 0.5 ? '255,220,170' : '20,10,4'},${0.1 + r() * 0.2})`;
					c.lineWidth = 1 + r() * 2;
					c.beginPath();
					c.moveTo(Math.cos(a) * R * pupil, Math.sin(a) * R * pupil);
					c.lineTo(Math.cos(a) * R * (0.6 + r() * 0.3), Math.sin(a) * R * (0.6 + r() * 0.3));
					c.stroke();
				}
				c.fillStyle = '#050302';
				c.beginPath();
				c.arc(0, 0, R * pupil, 0, TAU);
				c.fill();
				c.fillStyle = 'rgba(255,255,255,0.95)';
				c.beginPath();
				c.ellipse(-R * 0.3, -R * 0.32, R * 0.17, R * 0.14, -0.5, 0, TAU);
				c.fill();
				c.fillStyle = 'rgba(255,255,255,0.6)';
				c.beginPath();
				c.arc(R * 0.3, R * 0.3, R * 0.07, 0, TAU);
				c.fill();
			}));
		},
		// hair strands: fine streaks running along v (from the crown down a shell, along each lock)
		strands(base, seed = 13) {
			return keep(`strands${base}`, () => {
				const r = rnd(seed);
				const t = canvas(256, 256, (c, w, h) => {
					c.fillStyle = base;
					c.fillRect(0, 0, w, h);
					for (let i = 0; i < 520; i++) {
						const x = r() * w;
						const v = r();
						c.strokeStyle = v < 0.55 ? `rgba(0,0,0,${0.18 + r() * 0.3})` : `rgba(120,100,88,${0.04 + r() * 0.09})`;
						c.lineWidth = 0.6 + r() * 1.6;
						c.beginPath();
						c.moveTo(x, 0);
						c.bezierCurveTo(x + (r() - 0.5) * 8, h * 0.33, x + (r() - 0.5) * 8, h * 0.66, x + (r() - 0.5) * 6, h);
						c.stroke();
					}
				});
				t.wrapS = t.wrapT = T.RepeatWrapping;
				t.repeat.set(4, 1);

				return t;
			});
		},
		// a printed graphic (on a transparent sheet)
		print(key, w, h, draw) {
			return keep(`print${key}`, () => canvas(w, h, draw));
		}
	};

	/* ---------- shapes ---------- */
	const GEO = new Map();
	const geo = (key, make) => {
		if (!GEO.has(key)) {
			const g = make();
			g.userData.shared = true;
			GEO.set(key, g);
		}

		return GEO.get(key);
	};

	// a limb hanging from its joint: rounded top of radius rt at y=0, rounded bottom of radius rb at y=-len
	function taper(rt, rb, len, seg = 28) {
		return geo(`taper${rt}|${rb}|${len}`, () => {
			const pts = [];
			const n = 10;
			for (let i = 0; i <= n; i++) {
				const a = Math.PI - (i / n) * (Math.PI / 2); // bottom pole -> equator
				pts.push(new T.Vector2(Math.max(1e-4, rb * Math.sin(a)), -len + rb * Math.cos(a)));
			}
			for (let i = 1; i <= n; i++) {
				const a = Math.PI / 2 - (i / n) * (Math.PI / 2); // equator -> top pole
				pts.push(new T.Vector2(Math.max(1e-4, rt * Math.sin(a)), rt * Math.cos(a)));
			}

			return new T.LatheGeometry(pts, seg);
		});
	}

	// a body shell: profile [[radius, y], ...] from bottom to top, closed at both ends if the radius is 0
	function lathe(key, profile, seg = 40) {
		return geo(`lathe${key}`, () => {
			// smooth the profile with a Catmull-Rom curve so the silhouette has no kinks
			const curve = new T.SplineCurve(profile.map(([r, y]) => new T.Vector2(r, y)));
			const pts = curve.getPoints(profile.length * 8).map((p) => new T.Vector2(Math.max(1e-4, p.x), p.y));

			return new T.LatheGeometry(pts, seg);
		});
	}

	// a sculpted head, unit radius: narrower jaw, round cheeks, a chin, an optional heavy brow; seamless normals
	function head(key, {jaw = 0.82, cheek = 0.1, chin = 0.06, brow = 0, back = 0.96, square = 0, crown = 1} = {}) {
		return geo(`head${key}`, () => {
			let g = new T.SphereGeometry(1, 72, 54);
			g.deleteAttribute('uv');
			g.deleteAttribute('normal');
			g = T.mergeVertices(g);
			const p = g.attributes.position;
			for (let i = 0; i < p.count; i++) {
				let x = p.getX(i);
				let y = p.getY(i);
				let z = p.getZ(i);
				if (y < -0.15) x *= 1 + square * 0.14 * Math.min(1, (-y - 0.15) * 3);
				if (y < 0) {
					const t = -y;
					const nar = 1 - (1 - jaw) * t * t * (1 - square * 0.6);
					x *= nar;
					z *= 1 - (1 - jaw) * 0.45 * t * t;
				} else {
					y *= crown;
				}
				// cheeks: soft puffs low on the face
				const ck = Math.exp(-((y + 0.32) ** 2) / 0.05) * Math.max(0, z) * Math.min(1, Math.abs(x) * 2.2);
				x *= 1 + cheek * ck * 0.7;
				z += cheek * ck * 0.18;
				// chin
				if (y < -0.55 && z > 0) z += chin * (-(y + 0.55)) * z * 2;
				// a heavy brow ridge (the giant)
				if (brow) {
					const b = Math.exp(-((y - 0.2) ** 2) / 0.012) * Math.max(0, z) ** 4;
					z += brow * b;
				}
				// the face is a little flatter, the back a little rounder
				if (z > 0) z *= 0.97;
				else z *= back;
				p.setXYZ(i, x, y, z);
			}
			g.computeVertexNormals();

			return g;
		});
	}

	const SPHERE = () => geo('sphere', () => new T.SphereGeometry(1, 40, 30));

	function part(parent, g, m, {pos = null, scale = null, rot = null, cast = true, receive = false, order = null} = {}) {
		const o = new T.Mesh(g, m);
		if (pos) o.position.set(pos[0], pos[1], pos[2]);
		if (scale) (typeof scale === 'number' ? o.scale.setScalar(scale) : o.scale.set(scale[0], scale[1], scale[2]));
		if (rot) o.rotation.set(rot[0], rot[1], rot[2]);
		o.castShadow = cast;
		o.receiveShadow = receive;
		if (order !== null) o.renderOrder = order;
		parent.add(o);

		return o;
	}

	// an ellipsoid
	const ell = (parent, m, pos, scale, rot = null, o = {}) => part(parent, SPHERE(), m, {pos, scale, rot, ...o});

	// orient a mesh so its local +Y runs along dir
	const UP = new T.Vector3(0, 1, 0);
	function alongY(o, dir) {
		o.quaternion.setFromUnitVectors(UP, dir.clone().normalize());

		return o;
	}

	/* ---------- the rig: joint groups that ease toward a pose ---------- */
	const JOINTS = ['hips', 'spine', 'chest', 'neck', 'head', 'shL', 'elL', 'haL', 'shR', 'elR', 'haR', 'thL', 'knL', 'ftL', 'thR', 'knR', 'ftR'];
	const ZERO = [0, 0, 0];

	class Rig {
		constructor() {
			this.root = new T.Group(); // placed and turned by the fighter
			this.body = new T.Group(); // squash, lean and lift live here
			this.root.add(this.body);
			this.j = {};
			this.hipY = 0;
			this.lift = 0;
			this.shift = 0;
			this.tilt = 0;
			this.bodyY = 0;
		}

		joint(name, parent, x, y, z) {
			const g = new T.Group();
			g.name = name;
			g.position.set(x, y, z);
			(parent ? this.j[parent] : this.body).add(g);
			this.j[name] = g;
			if (name === 'hips') this.hipY = y;

			return g;
		}

		// ease every joint toward the pose; speed ~ 1/seconds to settle (high = snappy)
		apply(pose, dt, speed = 14) {
			const k = 1 - Math.exp(-speed * dt);
			for (const name of JOINTS) {
				const g = this.j[name];
				if (!g) continue;
				const v = pose[name] || ZERO;
				g.rotation.x += (v[0] - g.rotation.x) * k;
				g.rotation.y += (v[1] - g.rotation.y) * k;
				g.rotation.z += (v[2] - g.rotation.z) * k;
			}
			this.lift += ((pose.lift || 0) - this.lift) * k;
			this.shift += ((pose.shift || 0) - this.shift) * k;
			this.tilt += ((pose.tilt || 0) - this.tilt) * k;
			this.bodyY += ((pose.bodyY || 0) - this.bodyY) * k;
			this.j.hips.position.y = this.hipY + this.lift;
			this.j.hips.position.z = this.shift;
			this.body.rotation.x = this.tilt;
			this.body.position.y = this.bodyY;
		}

		// snap straight to a pose (first frame, scene changes)
		set(pose) {
			this.apply(pose, 10, 1000);
		}

		// world position of a joint (for hit sparks and portraits)
		at(name, out = new T.Vector3()) {
			return this.j[name].getWorldPosition(out);
		}
	}

	/* ---------- a face: eyes that look and blink, brows and mouths for each mood ---------- */
	// moods: 'fight' (determined), 'happy', 'hurt', 'yell', 'dizzy', 'angry' (the giant), 'calm'
	class Face {
		// o: {R (head radius), skin, irisColor, eyeX, eyeY, eyeZ, eyeR, browColor, browW, browT, lip, mouthY, giant}
		constructor(headGroup, o) {
			this.o = o;
			const R = o.R;
			const g = (this.g = new T.Group());
			headGroup.add(g);
			this.eyes = [];
			this.lids = [];
			this.brows = [];
			const white = mat.gloss('#fbf7f2', {rough: 0.25, coat: 1});
			const irisM = new T.MeshPhysicalMaterial({map: tex.iris(o.irisColor), roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.03, transparent: true});
			irisM.userData.shared = true;
			const irisGeo = geo('irisCap', () => {
				// a shallow spherical cap facing +z with planar uvs: the iris painted onto the eyeball's front
				const cg = new T.SphereGeometry(1.012, 40, 12, 0, TAU, 0, 0.7);
				cg.rotateX(Math.PI / 2);
				const p = cg.attributes.position;
				const uv = cg.attributes.uv;
				const s = Math.sin(0.7);
				for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / s / 2 + 0.5, p.getY(i) / s / 2 + 0.5);

				return cg;
			});
			const lidM = mat.skin(o.skin, {sheen: o.lidSheen || '#ff9c80'});
			const lash = mat.flat(o.lashColor || '#1a100c');
			[-1, 1].forEach((s) => {
				const socket = new T.Group();
				socket.position.set(s * o.eyeX * R, o.eyeY * R, o.eyeZ * R);
				socket.rotation.y = s * 0.12;
				g.add(socket);
				const ball = new T.Group();
				socket.add(ball);
				part(ball, SPHERE(), white, {scale: o.eyeR * R, cast: false});
				part(ball, irisGeo, irisM, {scale: o.eyeR * R, cast: false});
				this.eyes.push(ball);
				// the eyelid: a skin shell over the top of the eye that closes downward
				const lidPivot = new T.Group();
				socket.add(lidPivot);
				const lid = new T.Mesh(geo('lid', () => new T.SphereGeometry(1, 32, 16, 0, TAU, 0, Math.PI * 0.5)), lidM);
				lid.scale.setScalar(o.eyeR * R * 1.1);
				lidPivot.add(lid);
				// a lash line along the lid's front edge
				part(lid, geo('lash', () => new T.TorusGeometry(1, 0.07, 6, 24, Math.PI)), lash, {rot: [Math.PI / 2, 0, 0], cast: false});
				this.lids.push(lidPivot);
				// the brow
				const brow = new T.Group();
				const bx = o.eyeX * 1.02;
				const by = o.eyeY + o.browY;
				brow.position.set(s * bx * R, by * R, (Math.sqrt(Math.max(0, 1 - bx * bx - by * by)) * 0.97 + (o.browOut || 0.025)) * R);
				g.add(brow);
				const bm = part(brow, geo(`brow${o.browW}${o.browT}`, () => {
					const bg = new T.CapsuleGeometry(o.browT, o.browW, 4, 10);
					bg.rotateZ(Math.PI / 2);

					return bg;
				}), mat.hair(o.browColor || '#1b120e'), {cast: false, scale: [R, R * 0.75, R * 0.4]});
				bm.rotation.y = s * 0.3;
				brow.userData.s = s;
				this.brows.push(brow);
			});
			// mouths: one per shape, shown by mood
			const lip = o.lip || '#b4545a';
			const mouthDark = mat.gloss('#3b0d12', {rough: 0.5, coat: 0.3});
			const teeth = mat.gloss('#fffaf0', {rough: 0.3});
			const m = (this.mouths = {});
			const my = o.mouthY * R;
			const mz = o.mouthZ * R;
			const smileGeo = geo('smile', () => new T.TorusGeometry(1, 0.2, 10, 28, Math.PI * 0.8));
			// a soft closed smile
			m.smile = new T.Group();
			m.smile.position.set(0, my, mz);
			const sm = part(m.smile, smileGeo, mat.skin(lip, {rough: 0.4, coat: 0.3}), {scale: [0.2 * R, 0.16 * R, 0.1 * R], rot: [0, 0, Math.PI + Math.PI * 0.1], cast: false});
			sm.position.y = 0.05 * R;
			// a tight determined line
			m.line = new T.Group();
			m.line.position.set(0, my, mz);
			part(m.line, SPHERE(), mat.skin(lip, {rough: 0.4, coat: 0.3}), {scale: [0.17 * R, 0.03 * R, 0.04 * R], cast: false});
			// open: shouting / grinning with teeth
			m.open = new T.Group();
			m.open.position.set(0, my - 0.03 * R, mz - 0.01 * R);
			part(m.open, SPHERE(), mouthDark, {scale: [0.2 * R, 0.13 * R, 0.07 * R], cast: false});
			part(m.open, SPHERE(), teeth, {pos: [0, 0.075 * R, 0.035 * R], scale: [0.16 * R, 0.04 * R, 0.035 * R], cast: false});
			part(m.open, smileGeo, mat.skin(lip, {rough: 0.4, coat: 0.3}), {scale: [0.205 * R, 0.14 * R, 0.08 * R], rot: [0, 0, Math.PI], cast: false});
			// a little "o" (hurt / dizzy)
			m.oh = new T.Group();
			m.oh.position.set(0, my - 0.02 * R, mz);
			part(m.oh, SPHERE(), mouthDark, {scale: [0.07 * R, 0.09 * R, 0.05 * R], cast: false});
			part(m.oh, geo('ohRing', () => new T.TorusGeometry(1, 0.28, 10, 24)), mat.skin(lip, {rough: 0.4}), {scale: [0.075 * R, 0.095 * R, 0.06 * R], cast: false});
			// a clenched grimace: teeth showing (the giant's angry face)
			m.grit = new T.Group();
			m.grit.position.set(0, my, mz);
			// a wide snarl: dark mouth, two rows of square teeth, thick lips pulled back
			const box = geo('mouthBox', () => new T.RoundedBoxGeometry(1, 1, 1, 3, 0.2));
			part(m.grit, box, mouthDark, {scale: [0.56 * R, 0.2 * R, 0.1 * R], cast: false});
			for (let i = 0; i < 6; i++) {
				const x = (-0.2 + i * 0.08) * R;
				const curve = Math.abs(x / R) * 0.12 * R;
				part(m.grit, box, teeth, {pos: [x, 0.045 * R + curve, 0.045 * R], scale: [0.072 * R, 0.07 * R, 0.04 * R], cast: false});
				part(m.grit, box, teeth, {pos: [x, -0.045 * R + curve * 0.6, 0.042 * R], scale: [0.072 * R, 0.06 * R, 0.04 * R], cast: false});
			}
			part(m.grit, box, mat.skin(lip, {rough: 0.45}), {pos: [0, 0.12 * R, 0.02 * R], scale: [0.6 * R, 0.07 * R, 0.1 * R], rot: [0, 0, 0], cast: false});
			part(m.grit, box, mat.skin(lip, {rough: 0.45}), {pos: [0, -0.12 * R, 0.02 * R], scale: [0.5 * R, 0.07 * R, 0.1 * R], cast: false});
			Object.values(m).forEach((x) => g.add(x));
			this.look = new T.Vector2();
			this.lookTo = new T.Vector2();
			this.blinkT = 1 + Math.random() * 2;
			this.blink = 0;
			this.lidBase = 0.15;
			this.mood('fight');
		}

		mood(name) {
			if (this.moodName === name) return;
			this.moodName = name;
			const show = {fight: 'line', calm: 'smile', happy: 'open', hurt: 'oh', yell: 'open', dizzy: 'oh', angry: 'grit', grin: 'smile'}[name] || 'smile';
			Object.entries(this.mouths).forEach(([k, v]) => (v.visible = k === show));
			// brows: [tilt (inner end down = angry), raise]
			const b = {fight: [0.32, -0.02], calm: [0, 0.02], happy: [-0.15, 0.06], hurt: [-0.45, 0.04], yell: [0.4, -0.03], dizzy: [-0.3, 0.05], angry: [0.55, -0.05], grin: [0.1, 0]}[name] || [0, 0];
			this.browTilt = b[0];
			this.browRaise = b[1];
			this.lidBase = {fight: 0.22, angry: 0.18, happy: 0.12, dizzy: 0.5, hurt: 0.38, yell: 0.08, calm: 0.12, grin: 0.15}[name] || 0.12;
			if (name === 'happy' && this.mouths.open) this.mouths.open.scale.set(1, 0.9, 1);
		}

		// where to look: (x, y) in -1..1 (right/up)
		gaze(x, y) {
			this.lookTo.set(x, y);
		}

		update(dt, t) {
			const R = this.o.R;
			this.look.lerp(this.lookTo, 1 - Math.exp(-10 * dt));
			const dizzy = this.moodName === 'dizzy';
			this.eyes.forEach((e, i) => {
				if (dizzy) {
					e.rotation.y = Math.sin(t * 7 + i * 1.3) * 0.35;
					e.rotation.x = Math.cos(t * 7 + i * 1.3) * 0.3;
				} else {
					e.rotation.y = this.look.x * 0.4;
					e.rotation.x = -this.look.y * 0.3;
				}
			});
			this.blinkT -= dt;
			if (this.blinkT <= 0) {
				this.blink = 1;
				this.blinkT = 2 + Math.random() * 3;
			}
			this.blink = Math.max(0, this.blink - dt * 7);
			const close = Math.min(1, this.lidBase + Math.sin(this.blink * Math.PI) * 1.1);
			// rotating the lid shell forward over the eye: 0 = open (up and back), 1 = shut
			this.lids.forEach((l) => (l.rotation.x = -1.2 + close * 2.75));
			this.brows.forEach((b) => {
				const s = b.userData.s;
				b.rotation.z += (-s * this.browTilt - b.rotation.z) * Math.min(1, dt * 12);
				const y = (this.o.eyeY + this.o.browY + this.browRaise) * R;
				b.position.y += (y - b.position.y) * Math.min(1, dt * 12);
			});
		}
	}

	HB.Forge = {mat, tex, taper, lathe, head, part, ell, alongY, geo, SPHERE, canvas, rnd};
	HB.Rig = Rig;
	HB.Face = Face;
	HB.JOINTS = JOINTS;
})();
