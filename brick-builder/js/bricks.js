/* Brick Builder: the bricks themselves. Real toy-brick proportions and details, built once per shape and shared:
     one stud = 1 unit, a brick = 1.2 tall, a plate = 0.4, studs 0.6 wide with a softly bevelled top,
     hollow undersides with walls, tubes (2-wide) or pins (1-wide), and glossy ABS plastic.

     BB.brick({k, w, d, h, c, rot})  -> a THREE.Group (centred on its footprint, bottom at y = 0)
       k: 'b' brick/plate (h in plates: 3 = brick, 1 = plate), 's' 45° slope (2 deep), 'r' round 1x1, 'cone' 2x2 cone, 'wheel'
     BB.foot(part) -> {w, d} footprint in studs after rotation
     BB.COLORS: the palette (real brick colours, vivid like a box of new bricks) */
(function () {
	'use strict';
	const BB = (window.BB = window.BB || {});
	const T = window.THREE;
	const PLATE = 0.4;
	const GAP = 0.018; // the hairline between neighbouring bricks
	const WALL = 0.15;
	const TOP = 0.12;
	const STUD_R = 0.3;
	const STUD_H = 0.18;

	BB.PLATE = PLATE;

	BB.COLORS = {
		red: '#d4161c',
		orange: '#ff7f0e',
		yellow: '#ffc812',
		lime: '#9ccf1f',
		green: '#1f9a3a',
		baby: '#9dcdf0', // the building plate: a calm light blue that every brick colour stands out on
		teal: '#0fa6a0',
		azure: '#1aa7e8',
		blue: '#1554c9',
		purple: '#6a3fc9',
		magenta: '#d42d8f',
		pink: '#ff86c4',
		brown: '#6e3a1c',
		tan: '#e4c993',
		white: '#f7f6f1',
		grey: '#a7adb2',
		dark: '#5d6266',
		black: '#1d2329',
		glass: '#9fe3ff'
	};
	// the colours free-build hands out (the photo's pile: no dull greys)
	BB.FUN = ['red', 'orange', 'yellow', 'lime', 'green', 'teal', 'azure', 'blue', 'purple', 'magenta', 'pink', 'white', 'brown'];

	/* ---------- plastic ---------- */
	const MATS = new Map();

	BB.plastic = function (name, {glow = false} = {}) {
		const key = `${name}|${glow}`;
		if (MATS.has(key)) return MATS.get(key);
		const hex = BB.COLORS[name] || name;
		const clear = name === 'glass';
		const m = new T.MeshPhysicalMaterial({
			color: hex,
			roughness: clear ? 0.05 : 0.2,
			metalness: 0,
			clearcoat: 0.55,
			clearcoatRoughness: 0.12,
			specularIntensity: 0.6,
			transparent: clear,
			opacity: clear ? 0.62 : 1
		});
		if (glow) {
			m.emissive = new T.Color(hex);
			m.emissiveIntensity = 0;
		}
		m.userData.shared = !glow;
		if (BB.Look) BB.Look.plastic(m);
		MATS.set(key, m);

		return m;
	};

	/* ---------- geometry helpers ---------- */
	const GEO = new Map();
	const shared = (key, make) => {
		if (!GEO.has(key)) {
			const g = make();
			g.userData.shared = true;
			g.userData.brick = true; // look.js draws all bricks of one shape and colour together
			g.computeBoundingSphere();
			GEO.set(key, g);
		}

		return GEO.get(key);
	};
	const flat = (g) => {
		const n = g.index ? g.toNonIndexed() : g;
		['uv1', 'uv2'].forEach((a) => n.deleteAttribute && n.getAttribute(a) && n.deleteAttribute(a));
		if (!n.getAttribute('uv')) {
			n.setAttribute('uv', new T.BufferAttribute(new Float32Array((n.getAttribute('position').count) * 2), 2));
		}

		return n;
	};
	// turn a mesh inside out (for the inside of the hollow underside)
	function flip(g) {
		const p = g.getAttribute('position');
		const nr = g.getAttribute('normal');
		const uv = g.getAttribute('uv');
		for (let i = 0; i < p.count; i += 3) {
			[p, nr, uv].forEach((a) => {
				const s = a.itemSize;
				for (let k = 0; k < s; k++) {
					const t = a.array[(i + 1) * s + k];
					a.array[(i + 1) * s + k] = a.array[(i + 2) * s + k];
					a.array[(i + 2) * s + k] = t;
				}
			});
		}
		for (let i = 0; i < nr.array.length; i++) nr.array[i] = -nr.array[i];

		return g;
	}
	// keep only the triangles where keep(a, b, c) (each {x,y,z}) says yes
	function filterTris(g, keep) {
		const src = g.getAttribute('position');
		const names = Object.keys(g.attributes);
		const out = Object.fromEntries(names.map((n) => [n, []]));
		const v = (i) => ({x: src.getX(i), y: src.getY(i), z: src.getZ(i)});
		const dropped = [];
		for (let i = 0; i < src.count; i += 3) {
			const a = v(i);
			const b = v(i + 1);
			const c = v(i + 2);
			if (!keep(a, b, c)) {
				dropped.push(a, b, c);
				continue;
			}
			names.forEach((n) => {
				const at = g.getAttribute(n);
				for (let k = 0; k < 3; k++) for (let s = 0; s < at.itemSize; s++) out[n].push(at.array[(i + k) * at.itemSize + s]);
			});
		}
		const r = new T.BufferGeometry();
		names.forEach((n) => r.setAttribute(n, new T.Float32BufferAttribute(out[n], g.getAttribute(n).itemSize)));
		r.userData.dropped = dropped;

		return r;
	}

	// one stud: a short cylinder whose top edge is softly rounded (that's what catches the light)
	function studGeo() {
		return shared('stud', () => {
			const pts = [
				new T.Vector2(0, STUD_H),
				new T.Vector2(STUD_R - 0.045, STUD_H),
				new T.Vector2(STUD_R - 0.016, STUD_H - 0.008),
				new T.Vector2(STUD_R - 0.003, STUD_H - 0.03),
				new T.Vector2(STUD_R, STUD_H - 0.05),
				new T.Vector2(STUD_R, -0.02)
			].reverse(); // bottom to top: the faces point outward

			return flat(new T.LatheGeometry(pts, 22));
		});
	}

	function studsAt(list, y) {
		return list.map(([x, z]) => studGeo().clone().translate(x, y, z));
	}

	// the hollow underside: walls' inner faces, the ceiling, the bottom rim, and tubes / pins
	function underside(W, H, D, w, d, rimX, rimZ) {
		const parts = [];
		const iw = W - WALL * 2;
		const id = D - WALL * 2;
		const ih = H - TOP;
		// the bottom rim (the wall ends you see when a brick lies upside down)
		const s = new T.Shape();
		s.moveTo(-rimX, -rimZ);
		s.lineTo(rimX, -rimZ);
		s.lineTo(rimX, rimZ);
		s.lineTo(-rimX, rimZ);
		s.closePath();
		const hole = new T.Path();
		hole.moveTo(-iw / 2, -id / 2);
		hole.lineTo(-iw / 2, id / 2);
		hole.lineTo(iw / 2, id / 2);
		hole.lineTo(iw / 2, -id / 2);
		hole.closePath();
		s.holes.push(hole);
		parts.push(flat(new T.ShapeGeometry(s)).rotateX(Math.PI / 2).translate(0, -H / 2, 0));
		// the inside of the box (walls and ceiling), seen from below
		const box = flat(new T.BoxGeometry(iw, ih, id));
		const noFloor = filterTris(box, (a, b, c) => !(a.y < -ih / 2 + 1e-5 && b.y < -ih / 2 + 1e-5 && c.y < -ih / 2 + 1e-5));
		parts.push(flip(noFloor).translate(0, -H / 2 + ih / 2, 0));
		// tubes between the studs (2-wide and up), little pins in 1-wide bricks
		const tubeH = ih - 0.01;
		if (w >= 2 && d >= 2) {
			for (let i = 1; i < w; i++) {
				for (let j = 1; j < d; j++) {
					const x = -w / 2 + i;
					const z = -d / 2 + j;
					parts.push(flat(new T.CylinderGeometry(0.4, 0.4, tubeH, 18, 1, true)).translate(x, -H / 2 + tubeH / 2, z));
					parts.push(flip(flat(new T.CylinderGeometry(0.3, 0.3, tubeH, 18, 1, true))).translate(x, -H / 2 + tubeH / 2, z));
					parts.push(flat(new T.RingGeometry(0.3, 0.4, 18)).rotateX(Math.PI / 2).translate(x, -H / 2 + 0.002, z));
				}
			}
		} else if (w * d > 1) {
			const n = Math.max(w, d);
			for (let i = 1; i < n; i++) {
				const x = w > 1 ? -w / 2 + i : 0;
				const z = d > 1 ? -d / 2 + i : 0;
				parts.push(flat(new T.CylinderGeometry(0.16, 0.16, tubeH, 14)).translate(x, -H / 2 + tubeH / 2, z));
			}
		}

		return parts;
	}

	/* ---------- the shapes ---------- */
	// a rectangular brick or plate, w x d studs, h plates tall
	function boxGeo(w, d, h, {under = true, studs = true} = {}) {
		return shared(`b${w}x${d}x${h}${under ? 'u' : ''}${studs ? 's' : ''}`, () => {
			const W = w - GAP;
			const D = d - GAP;
			const H = h * PLATE;
			const r = Math.min(0.045, H * 0.2);
			let body = flat(new T.RoundedBoxGeometry(W, H, D, 2, r));
			const parts = [];
			if (under) {
				body = filterTris(body, (a, b, c) => !(a.y < -H / 2 + 1e-5 && b.y < -H / 2 + 1e-5 && c.y < -H / 2 + 1e-5));
				const dr = body.userData.dropped;
				const rimX = Math.max(...dr.map((p) => Math.abs(p.x)));
				const rimZ = Math.max(...dr.map((p) => Math.abs(p.z)));
				parts.push(...underside(W, H, D, w, d, rimX, rimZ));
			}
			parts.unshift(body);
			if (studs) {
				const at = [];
				for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) at.push([-w / 2 + 0.5 + i, -d / 2 + 0.5 + j]);
				parts.push(...studsAt(at, H / 2));
			}
			const g = T.mergeGeometries(parts.map(flat));

			return g.translate(0, H / 2, 0);
		});
	}

	// a 45° roof slope, w wide (x) and 2 deep (z): the back row is flat with studs, the front falls toward +z
	function slopeGeo(w) {
		return shared(`s${w}`, () => {
			const H = 3 * PLATE;
			const b = 0.02;
			const W = w - GAP - b * 2;
			const s = new T.Shape();
			// profile in (z, y); after the turn below, shape x becomes -z
			s.moveTo(-1 + GAP / 2 + b, -H / 2 + b);
			s.lineTo(1 - GAP / 2 - b, -H / 2 + b);
			s.lineTo(1 - GAP / 2 - b, H / 2 - b);
			s.lineTo(0 + b, H / 2 - b);
			s.lineTo(-1 + GAP / 2 + b, -H / 2 + 0.3);
			s.closePath();
			const g = flat(new T.ExtrudeGeometry(s, {depth: W, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 1}));
			g.rotateY(Math.PI / 2).translate(-W / 2, 0, 0);
			const at = [];
			for (let i = 0; i < w; i++) at.push([-w / 2 + 0.5 + i, -0.5]);
			const parts = [g, ...studsAt(at, H / 2)];
			const out = T.mergeGeometries(parts.map(flat));
			out.computeVertexNormals();

			return out.translate(0, H / 2, 0);
		});
	}

	// a round brick, 1x1 (eyes, lights, flower heads) or 2x2 (boilers, rocket bodies, tree trunks)
	function roundGeo(h, w = 1) {
		return shared(`r${h}x${w}`, () => {
			const H = h * PLATE;
			const R = w - 0.52;
			const pts = [new T.Vector2(0, 0), new T.Vector2(R - 0.04, 0), new T.Vector2(R, 0.03), new T.Vector2(R, H - 0.03), new T.Vector2(R - 0.035, H), new T.Vector2(0, H)];
			const body = flat(new T.LatheGeometry(pts, w > 1 ? 40 : 28));
			const at = w > 1 ? [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]] : [[0, 0]];

			return T.mergeGeometries([body, ...studsAt(at, H)].map(flat));
		});
	}

	// a 2x2 cone (rocket noses, tree tops)
	function coneGeo() {
		return shared('cone', () => {
			const H = 3 * PLATE * 1.6;
			const pts = [new T.Vector2(0, 0), new T.Vector2(0.97, 0), new T.Vector2(0.99, 0.04), new T.Vector2(0.99, 0.2), new T.Vector2(0.5, H - 0.1), new T.Vector2(0.42, H), new T.Vector2(0, H)];
			const body = flat(new T.LatheGeometry(pts, 32));
			const tip = studGeo().clone().scale(0.8, 1, 0.8).translate(0, H, 0);

			return T.mergeGeometries([body, flat(tip)]);
		});
	}

	// a chunky wheel (tyre + hub), its axle along x
	function wheelParts() {
		const tyre = shared('tyre', () => {
			const pts = [];
			const R = 0.82;
			const r = 0.5;
			const half = 0.32;
			for (let i = 0; i <= 12; i++) {
				const a = -Math.PI / 2 + (i / 12) * Math.PI;
				pts.push(new T.Vector2(R - 0.18 + Math.cos(a) * 0.18, Math.sin(a) * half));
			}
			pts.unshift(new T.Vector2(r, -half));
			pts.push(new T.Vector2(r, half));
			const g = flat(new T.LatheGeometry(pts.reverse(), 36));
			g.computeVertexNormals();

			return g.rotateZ(Math.PI / 2);
		});
		const hub = shared('hub', () => {
			const pts = [new T.Vector2(0, -0.26), new T.Vector2(0.52, -0.26), new T.Vector2(0.5, 0.26), new T.Vector2(0.38, 0.3), new T.Vector2(0, 0.3)];
			const g = flat(new T.LatheGeometry(pts, 28));
			const cap = flat(new T.CylinderGeometry(0.14, 0.14, 0.1, 16)).translate(0, 0.33, 0);

			return T.mergeGeometries([g, cap]).rotateZ(-Math.PI / 2);
		});

		return {tyre, hub};
	}

	/* ---------- a part -> a group ---------- */
	BB.foot = function (p) {
		if (p.k === 'r') return {w: p.w || 1, d: p.w || 1};
		if (p.k === 'cone') return {w: 2, d: 2};
		if (p.k === 'wheel') return {w: 1, d: 2};
		const w = p.w || 1;
		const d = p.k === 's' ? 2 : p.d || 1;

		return (p.rot || 0) % 2 ? {w: d, d: w} : {w, d};
	};

	BB.height = function (p) {
		if (p.k === 'cone') return 3 * PLATE * 1.6 + STUD_H;
		if (p.k === 'wheel') return 1.84;
		if (p.k === 's') return 3 * PLATE;

		return (p.h || 3) * PLATE;
	};

	BB.brick = function (p, {glow = false} = {}) {
		const g = new T.Group();
		const m = BB.plastic(p.c, {glow});
		let mesh;
		if (p.k === 'wheel') {
			const {tyre, hub} = wheelParts();
			const t = new T.Mesh(tyre, BB.plastic('black'));
			const h = new T.Mesh(hub, BB.plastic(p.c || 'grey', {glow}));
			const spin = new T.Group();
			spin.add(t, h);
			spin.position.y = 1.02; // clear of the studs below
			spin.rotation.y = (p.side || 1) > 0 ? -Math.PI / 2 : Math.PI / 2; // the axle runs along z, the hub faces out
			g.add(spin);
			g.userData.spin = spin;
			[t, h].forEach((x) => (x.castShadow = x.receiveShadow = true));
			g.userData.part = p;

			return g;
		}
		if (p.k === 's') mesh = new T.Mesh(slopeGeo(p.w || 2), m);
		else if (p.k === 'r') mesh = new T.Mesh(roundGeo(p.h || 3, p.w || 1), m);
		else if (p.k === 'cone') mesh = new T.Mesh(coneGeo(), m);
		else mesh = new T.Mesh(boxGeo(p.w || 1, p.d || 1, p.h || 3, {under: p.under !== false, studs: p.studs !== false}), m);
		mesh.castShadow = true;
		mesh.receiveShadow = true;
		mesh.rotation.y = -(p.rot || 0) * (Math.PI / 2);
		g.add(mesh);
		g.userData.part = p;
		g.userData.mesh = mesh;

		return g;
	};

	// a big studded baseplate (no underside: it lies on the table)
	BB.baseplate = function (w, d, color = 'baby') {
		const g = new T.Group();
		const mesh = new T.Mesh(boxGeo(w, d, 0.5, {under: false}), BB.plastic(color));
		mesh.receiveShadow = true;
		mesh.castShadow = true;
		g.add(mesh);

		return g;
	};
	BB.BASE_H = 0.5 * PLATE;
})();
