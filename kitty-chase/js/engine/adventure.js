/* Kitty Chase — KC.Adventure: draws and runs what the director adds on top of the street: the other worlds (jungle, crystal cave), holes, rafts,
   springs, portals, the gates between worlds, the giant creatures, quest things and the little helper that runs along.
     A.init(scene, harbour, mats, lights)    A.load() -> Promise    A.spawn/despawn(chunk)    A.step(run, s)  one sim step
     A.update(dt, t, pz, cam, v)             A.setRealm(id)         A.look(quality)           A.reset()       A.dispose()
   Models come from the packs (KC.Town.nodes); a kind without a model yet is sculpted here with the same materials.
   A new obstacle = an entry in MODEL (from a pack) or SCULPT (made here); a new world = an entry in REALM plus its scenery list. */
(function () {
	'use strict';
	const KC = window.KC, T3 = window.THREE, L = KC.Look, Town = KC.Town, T = KC.Track, A = (KC.Adventure = {});
	const V = (x, y, z) => new T3.Vector3(x, y, z), M4 = T3.Matrix4, m4 = new M4(), q4 = new T3.Quaternion(), e4 = new T3.Euler(), v3 = V(0, 0, 0), s3 = V(1, 1, 1), tc = new T3.Color();
	const [STONE, WOOD, METAL, CANVAS, TRIM, ROCK, BARK, CLAY, HEDGE] = [1, 3, 5, 6, 7, 8, 9, 10, 12], TILE = [2.6, 2.4, 2.0, 1.6, 1.2, 1.0, 0.8, 2.0, 3.0, 1.0, 1.0, 0.5, 1.0, 0.8, 1.5, 1.0], GTILE = [2.4, 3.2, 2.4, 3.0, 2.4, 3.2, 1.0];
	const st = {scene: null, harbour: null, root: null, mats: null, lights: null, obs: [], pools: {}, packs: {}, beasts: {}, ready: false, tier: 'high', t: 0};
	A.realm = 'harbor'; A.away = false;
	const mat = (x, y, z, ry, sx, sy, sz, rx, rz) => m4.compose(v3.set(x, y, z), q4.setFromEuler(e4.set(rx || 0, ry || 0, rz || 0, 'YXZ')), s3.set(sx === undefined ? 1 : sx, sy === undefined ? (sx === undefined ? 1 : sx) : sy, sz === undefined ? (sx === undefined ? 1 : sx) : sz));
	const sfx = (n, o) => KC.Player.sfx(n, o), smooth = KC.smooth, clamp = KC.clamp;

	/* ---------- sculpting: three.js shapes, displaced, painted and given what the town's materials read (kit.py writes the same attributes) ---------- */
	const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
	function noise(x, y, z) {
		const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), f = (a) => a * a * (3 - 2 * a), u = f(x - X), v = f(y - Y), w = f(z - Z), l = (a, b, k) => a + (b - a) * k;
		return l(l(l(hash(X, Y, Z), hash(X + 1, Y, Z), u), l(hash(X, Y + 1, Z), hash(X + 1, Y + 1, Z), u), v), l(l(hash(X, Y, Z + 1), hash(X + 1, Y, Z + 1), u), l(hash(X, Y + 1, Z + 1), hash(X + 1, Y + 1, Z + 1), u), v), w) * 2 - 1;
	}
	class Clay {
		constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.m = []; }
		// o: {at, rot, s, col, layer, glow 0..1, sway 0..1, rough: [size, amount], flat, ground: AO darkens toward y = 0, tone(x, y, z) -> brightness}
		add(g, o) {
			if (o.rough) {   // push the surface in and out along its normals; same place = same push, so seams stay closed
				const p = g.attributes.position, n = g.attributes.normal, [sz, am] = o.rough;
				for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = am * (noise(x / sz + 7, y / sz, z / sz) + 0.5 * noise(x / sz * 2.1, y / sz * 2.1 + 3, z / sz * 2.1)), l = Math.hypot(x, y, z) || 1; if (o.ball) p.setXYZ(i, x + x / l * k, y + y / l * k, z + z / l * k); else p.setXYZ(i, x + n.getX(i) * k, y + n.getY(i) * k, z + n.getZ(i) * k); }
				g.computeVertexNormals();
			}
			if (o.flat && g.index) { g = g.toNonIndexed(); g.computeVertexNormals(); }
			g.applyMatrix4(mat(...(o.at || [0, 0, 0]), o.rot ? o.rot[1] : 0, ...(o.s ? (o.s.length ? o.s : [o.s, o.s, o.s]) : [1, 1, 1]), o.rot ? o.rot[0] : 0, o.rot ? o.rot[2] : 0));
			if (g.index) g = g.toNonIndexed();
			const p = g.attributes.position, n = g.attributes.normal, c = new T3.Color(o.col === undefined ? 0xffffff : o.col), k = 1 / (TILE[o.layer] * 32), a = V(0, 0, 0);
			for (let i = 0; i < p.count; i += 3) {
				a.set(0, 0, 0); for (let j = 0; j < 3; j++) a.x += n.getX(i + j), a.y += n.getY(i + j), a.z += n.getZ(i + j);
				const ax = Math.abs(a.x), ay = Math.abs(a.y), az = Math.abs(a.z);
				for (let j = i; j < i + 3; j++) {
					const x = p.getX(j), y = p.getY(j), z = p.getZ(j), b = o.tone ? o.tone(x, y, z) : 1, ao = clamp((o.ground === false ? 1 : 0.45 + 0.55 * smooth(clamp(y / 0.7, 0, 1))) * (0.82 + 0.18 * n.getY(j)), 0.2, 1);
					this.p.push(x, y, z); this.n.push(n.getX(j), n.getY(j), n.getZ(j));
					if (ay > ax && ay > az) this.uv.push(x * k, z * k); else if (ax > az) this.uv.push(z * k, y * k); else this.uv.push(x * k, y * k);
					this.c.push(Math.sqrt(clamp(c.r * b, 0, 1)) * 255, Math.sqrt(clamp(c.g * b, 0, 1)) * 255, Math.sqrt(clamp(c.b * b, 0, 1)) * 255, ao * 255); this.m.push(o.layer, 0, (o.sway || 0) * 255, (o.glow || 0) * 255);
				}
			}
			return this;
		}
		done() {
			const g = new T3.BufferGeometry(), f = (a, n) => new T3.BufferAttribute(new Float32Array(a), n);
			g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('uv', f(this.uv, 2));
			g.setAttribute('aCol', new T3.BufferAttribute(new Uint8Array(this.c.map(Math.round)), 4, true)); g.setAttribute('aMat', new T3.BufferAttribute(new Uint8Array(this.m.map(Math.round)), 4, false));
			return T3.mergeVertices ? T3.mergeVertices(g) : g;
		}
	}
	const ball = (r, d) => new T3.IcosahedronGeometry(r, d === undefined ? 4 : d), tube = (a, b, h, s, hs) => new T3.CylinderGeometry(a, b, h, s || 14, hs || 4), lathe = (pts, s) => new T3.LatheGeometry(pts.map((p) => new T3.Vector2(p[0], p[1])), s || 24);
	const block = (w, h, d, r) => new T3.ExtrudeGeometry(rounded(w, h, r || 0.08), {depth: d - 2 * (r || 0.08) * 0.8, bevelEnabled: true, bevelSize: (r || 0.08) * 0.8, bevelThickness: (r || 0.08) * 0.8, bevelSegments: 3, curveSegments: 4});
	function rounded(w, h, r) { const s = new T3.Shape(), b = r * 0.8, x = w / 2 - b, y = h - b; s.moveTo(-x + r, b); s.lineTo(x - r, b); s.quadraticCurveTo(x, b, x, b + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, b + r); s.quadraticCurveTo(-x, b, -x + r, b); return s; }
	// one crystal: six sides, a bevelled girdle and an off-centre point
	function prism(c, x, z, r, h, lean, turn, col, y0, glow) {
		const g = lathe([[r * 0.72, 0], [r, h * 0.16], [r * 0.94, h * 0.72], [r * 0.5, h * 0.9], [0.001, h]], 6);
		c.add(g, {flat: true, at: [x, y0 || 0, z], rot: [Math.sin(turn) * lean, turn, Math.cos(turn) * lean], col, layer: METAL, glow: glow === undefined ? 0.16 : glow, tone: (X, Y) => 0.55 + 0.75 * clamp((Y - (y0 || 0)) / h, 0, 1)});
	}
	const CRY = [0x46c8ff, 0x9a6bff, 0xff6fc8, 0x3fe0b8];
	const SCULPT = {
		crystal(c, v) { const col = CRY[v % 4]; [[0, -0.75, 0.46, 2.2, 0.03, 0.4], [-0.55, -0.6, 0.3, 1.45, 0.3, 2.4], [0.55, -0.7, 0.33, 1.65, 0.28, -0.6], [-0.25, -0.3, 0.24, 0.95, 0.4, 1.4], [0.35, -0.28, 0.2, 0.8, 0.45, 0.2], [0.05, -1.2, 0.3, 1.5, 0.3, 4]].forEach((a, i) => prism(c, a[0], a[1], a[2], a[3], a[4], a[5], i % 3 === 1 ? CRY[(v + 1) % 4] : col)); c.add(ball(0.9), {at: [0, 0, -0.75], s: [1, 0.24, 0.8], rough: [0.5, 0.12], ball: true, col: 0x6b6488, layer: ROCK}); },
		crystalLow(c, v) { for (let i = 0; i < 7; i++) prism(c, -0.95 + i * 0.315, -0.3 + (i % 2) * 0.14, 0.15, 0.42 + ((i * 7) % 3) * 0.08, 0.25, i * 2.3, CRY[(v + (i % 3 === 0 ? 1 : 0)) % 4]); c.add(ball(0.5), {at: [0, 0, -0.3], s: [2.2, 0.34, 0.6], rough: [0.4, 0.08], ball: true, col: 0x6b6488, layer: ROCK}); },
		stalac(c) { [[0, 4.6, 0.5, 3.5], [-0.7, 4.6, 0.38, 3.1], [0.72, 4.6, 0.4, 3.3], [-0.36, 4.6, 0.25, 2.5], [0.38, 4.6, 0.26, 2.7]].forEach((a, i) => { c.add(lathe([[0.02, 0], [a[2] * 0.3, a[3] * 0.24], [a[2] * 0.62, a[3] * 0.6], [a[2], a[3]]].map((p) => [p[0], p[1]]), 12), {at: [a[0], a[1] - a[3], -0.3], rough: [0.35, 0.05], col: 0x8a7fae, layer: ROCK, ground: false, tone: (x, y) => 0.7 + 0.5 * clamp((3 - y) / 2, 0, 1)}); prism(c, a[0], -0.3, a[2] * 0.2, 0.34, 0, i, CRY[i % 2], a[1] - a[3] - 0.02, 0.35); }); },
		wall(c) { const r = [0xb9a67f, 0xa8956f, 0xc4b28c]; for (let y = 0; y < 3; y++) for (let x = 0; x < 2; x++) { const w = x ? 1.1 : 1.24, X = y % 2 ? (x ? -0.62 : 0.55) : (x ? 0.62 : -0.55); c.add(block(w, 0.8, 1, 0.09), {at: [X, y * 0.82, -0.94], rough: [0.6, 0.02], col: r[(x + y) % 3], layer: STONE}); } c.add(ball(0.5), {at: [-0.5, 2.4, -0.5], s: [1.5, 0.2, 0.9], rough: [0.25, 0.07], ball: true, col: 0x5f9a3a, layer: HEDGE, ground: false}); c.add(ball(0.4), {at: [0.75, 1.62, -0.08], s: [0.8, 0.5, 0.25], rough: [0.2, 0.06], ball: true, col: 0x4f8a34, layer: HEDGE, ground: false}); },
		wallC(c) { c.add(ball(1.3, 5), {at: [0, 1.1, -0.55], s: [0.92, 1.08, 0.42], rough: [0.7, 0.22], ball: true, col: 0xa79ae0, layer: ROCK}); prism(c, -0.6, -0.1, 0.16, 1.0, 0.3, 1.2, CRY[0]); prism(c, 0.65, -0.15, 0.2, 1.3, 0.25, -0.5, CRY[1]); prism(c, 0.1, -0.05, 0.13, 0.7, 0.2, 0.3, CRY[2]); },
		tunnel(c) {   // a slab of temple stone with a mouse-sized archway at its foot
			const s = new T3.Shape(), y = 0.12; s.moveTo(-1.15, 0); s.lineTo(-0.62, 0); s.lineTo(-0.62, y); s.absarc(0, y, 0.62, Math.PI, 0, true); s.lineTo(0.62, 0); s.lineTo(1.15, 0); s.lineTo(1.15, 2.7); s.quadraticCurveTo(0, 3.3, -1.15, 2.7); s.closePath();
			c.add(new T3.ExtrudeGeometry(s, {depth: 1.04, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.08, bevelSegments: 2, curveSegments: 14}), {at: [0, 0, -1.12], rough: [0.8, 0.02], col: 0xb7a37c, layer: STONE});
			c.add(new T3.TorusGeometry(0.72, 0.09, 8, 20, Math.PI), {at: [0, 0.12, 0.0], col: 0xffc85a, layer: METAL, glow: 0.12}); [0, 1, 2, 3, 4].forEach((k) => c.add(ball(0.13, 3), {at: [Math.sin(k * 1.257) * 0.19, 1.6 + Math.cos(k * 1.257) * 0.19, 0.02], s: [1, 1, 0.45], col: 0xff8fb0, layer: METAL, glow: 0.12, ground: false})); c.add(ball(0.12, 3), {at: [0, 1.6, 0.06], s: [1, 1, 0.5], col: 0xffd65a, layer: METAL, glow: 0.14, ground: false});   // a little flower
			c.add(ball(0.55), {at: [0.1, 2.95, -0.6], s: [1.9, 0.25, 0.9], rough: [0.25, 0.07], ball: true, col: 0x5f9a3a, layer: HEDGE, ground: false});
		},
		mush(c) { [[-0.65, 0.42, 0.34], [0, 0.5, 0.42], [0.62, 0.38, 0.32]].forEach((a, i) => { c.add(lathe([[0.13, 0], [0.09, a[1] * 0.4], [0.1, a[1] * 0.7]], 12), {at: [a[0], 0, -0.3], col: 0xf4e6cc, layer: CANVAS}); c.add(lathe([[0.02, a[1] * 0.55], [a[2], a[1] * 0.52], [a[2] * 0.95, a[1] * 0.72], [a[2] * 0.6, a[1] * 0.95], [0.001, a[1] + 0.04]], 18), {at: [a[0], 0, -0.3], col: i === 1 ? 0xe8503c : 0xf09a3a, layer: CLAY}); for (let k = 0; k < 5; k++) c.add(ball(0.045, 1), {at: [a[0] + Math.cos(k * 1.26) * a[2] * 0.6, a[1] * 0.9, -0.3 + Math.sin(k * 1.26) * a[2] * 0.6], col: 0xfff4dc, layer: CANVAS, ground: false}); }); },
		spring(c) { c.add(lathe([[0.3, 0], [0.22, 0.12], [0.24, 0.2]], 20), {col: 0xf6ead0, layer: CANVAS}); c.add(lathe([[0.05, 0.14], [0.86, 0.16], [0.92, 0.22], [0.78, 0.33], [0.4, 0.4], [0.001, 0.42]], 32), {col: 0xff5a86, layer: CLAY, glow: 0.05}); for (let k = 0; k < 7; k++) c.add(ball(k ? 0.12 : 0.18, 2), {at: [k ? Math.cos(k * 1.047) * 0.56 : 0, k ? 0.33 : 0.4, k ? Math.sin(k * 1.047) * 0.56 : 0], s: [1, 0.4, 1], col: 0xfff6e2, layer: CANVAS, glow: 0.05, ground: false}); },
		bot(c) { c.add(new T3.CapsuleGeometry(0.13, 1.5, 6, 14), {at: [0, 0.4, -0.3], rot: [0, 0, Math.PI / 2], col: 0xff5a3c, layer: METAL, glow: 0.5, ground: false}); [-1, 1].forEach((k) => { c.add(lathe([[0.24, 0], [0.24, 0.16], [0.16, 0.24], [0.17, 0.5], [0.12, 0.6], [0.001, 0.62]], 18), {at: [k * 0.92, 0, -0.3], col: 0xe9eef4, layer: METAL}); c.add(new T3.TorusGeometry(0.19, 0.035, 8, 18), {at: [k * 0.92, 0.36, -0.3], rot: [Math.PI / 2, 0, 0], col: 0x38d6ff, layer: METAL, glow: 0.5, ground: false}); }); },
		botHigh(c) { [1.2, 1.62, 2.04].forEach((y) => c.add(new T3.CapsuleGeometry(0.1, 1.7, 6, 14), {at: [0, y, -0.3], rot: [0, 0, Math.PI / 2], col: 0xb06bff, layer: METAL, glow: 0.5, ground: false})); [-1, 1].forEach((k) => c.add(lathe([[0.2, 0], [0.2, 0.12], [0.08, 0.24], [0.08, 0.95], [0.15, 1.05], [0.15, 2.2], [0.001, 2.3]], 16), {at: [k * 1.02, 0, -0.3], col: 0xe9eef4, layer: METAL})); },
		beam(c, v) { c.add(ball(0.75, 4), {at: [0, 0.7, -0.4], s: [1.42, 0.74, 0.5], rough: [0.5, 0.14], ball: true, col: 0xa79ae0, layer: ROCK, ground: false}); [[-0.8, 0.5, 0.17, 0.7, 0.5], [0.05, 0.8, 0.2, 0.62, 0.1], [0.75, 0.6, 0.16, 0.66, -0.5]].forEach((a, i) => prism(c, a[0], -0.12, a[2], a[3], a[4], 1.57, CRY[(v + i) % 4], a[1], 0.4)); },
		haunch(c) { c.add(ball(0.62, 4), {s: [0.8, 1, 1.1], rough: [0.6, 0.03], ball: true, col: 0x35b096, layer: CLAY, ground: false}); },
		foot(c) { c.add(lathe([[0.95, 0], [1.02, 0.3], [0.8, 0.8], [0.72, 2], [0.95, 4], [1.2, 7]], 24), {at: [0, 0, -1.1], rough: [0.9, 0.05], col: 0x5fae4a, layer: CLAY}); [-0.55, 0, 0.55].forEach((x) => c.add(ball(0.3, 3), {at: [x, 0.2, -0.1], s: [0.9, 0.8, 1.1], col: 0xfff0cf, layer: CLAY})); },
		tail(c) {   // her tail, laid across the road: thick at her side, thin at the far end
			const pts = []; for (let i = 0; i <= 12; i++) pts.push(V(6 - i * 0.85, 0, Math.sin(i * 0.5) * 0.16)); const cu = new T3.CatmullRomCurve3(pts), g = new T3.TubeGeometry(cu, 48, 1, 16, false), p = g.attributes.position, w = V(0, 0, 0);
			for (let i = 0; i < p.count; i++) { const f = Math.floor(i / 17) / 48; cu.getPointAt(f, w); const r = 0.36 * (1 - f * 0.6); p.setXYZ(i, w.x + (p.getX(i) - w.x) * r, w.y + (p.getY(i) - w.y) * r, w.z + (p.getZ(i) - w.z) * r); } g.computeVertexNormals();
			c.add(g, {col: 0x35b096, layer: CLAY, ground: false, tone: (x, y, z) => (y < -0.14 ? 1.5 : y > 0.05 && (x * 1.25 % 1 + 1) % 1 < 0.3 ? 0.42 : 1)}); for (let i = 1; i < 11; i++) { const f = i / 11; cu.getPointAt(f, w); c.add(new T3.ConeGeometry(0.13 * (1.2 - f * 0.6), 0.3 * (1.2 - f * 0.6), 10), {at: [w.x, w.y + 0.36 * (1 - f * 0.6) + 0.05, w.z], col: 0xffb877, layer: CLAY, ground: false}); }
		},
		ball(c, v) { const pal = [[0xff5a4d, 0xfff6e2], [0x2f9fe0, 0xffd34d], [0x35b58a, 0xfff6e2], [0xff8a3a, 0x3f6fd0]][v % 4]; for (let i = 0; i < 8; i++) c.add(new T3.SphereGeometry(0.85, 6, 24, i * Math.PI / 4, Math.PI / 4), {rot: [0, 0, Math.PI / 2], col: pal[i % 2], layer: METAL, ground: false}); [-1, 1].forEach((k) => c.add(ball(0.17, 2), {at: [k * 0.8, 0, 0], s: [0.5, 1, 1], col: 0xffffff, layer: METAL, ground: false})); },
		potion(c, v) { const col = v ? 0xff9a2e : 0x4fd8ff; c.add(lathe([[0.001, 0], [0.34, 0.04], [0.42, 0.26], [0.34, 0.5], [0.13, 0.66], [0.12, 0.84], [0.17, 0.88], [0.17, 0.94], [0.001, 0.94]], 26), {col, layer: METAL, glow: 0.3, ground: false}); c.add(tube(0.1, 0.12, 0.2, 14), {at: [0, 1.0, 0], col: 0xb98a54, layer: WOOD, ground: false}); c.add(new T3.TorusGeometry(0.15, 0.035, 8, 20), {at: [0, 0.68, 0], rot: [Math.PI / 2, 0, 0], col: 0xffd65a, layer: METAL, glow: 0.1, ground: false}); },
		bell(c) { c.add(lathe([[0.001, 0.62], [0.16, 0.6], [0.23, 0.42], [0.27, 0.2], [0.4, 0.04], [0.4, 0], [0.34, 0.02], [0.001, 0.1]], 28), {at: [0, -0.3, 0], col: 0xffc21e, layer: METAL, glow: 0.22, ground: false}); c.add(ball(0.09, 3), {at: [0, -0.32, 0], col: 0xff8a2a, layer: METAL, glow: 0.1, ground: false}); c.add(new T3.TorusGeometry(0.09, 0.03, 8, 16), {at: [0, 0.38, 0], col: 0xffc21e, layer: METAL, glow: 0.2, ground: false}); },
		gear(c) { const s = new T3.Shape(), n = 9; for (let i = 0; i <= n * 4; i++) { const a = i / (n * 4) * Math.PI * 2, r = i % 4 < 2 ? 0.44 : 0.33; if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(r, 0); } const h = new T3.Path(); h.absarc(0, 0, 0.14, 0, Math.PI * 2, true); s.holes.push(h); c.add(new T3.ExtrudeGeometry(s, {depth: 0.1, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2}), {at: [0, 0, -0.05], col: 0x4fe0ff, layer: METAL, glow: 0.3, ground: false}); },
		jetpack(c) { [-1, 1].forEach((k) => { c.add(lathe([[0.001, 0], [0.11, 0.02], [0.13, 0.12], [0.13, 0.42], [0.08, 0.53], [0.001, 0.58]], 18), {at: [k * 0.15, 0, 0], col: 0xff5a3c, layer: METAL, ground: false}); c.add(lathe([[0.05, 0.06], [0.1, -0.08]], 14), {at: [k * 0.15, 0, 0], col: 0x555d6b, layer: METAL, ground: false}); }); c.add(block(0.2, 0.3, 0.14, 0.04), {at: [0, 0.12, -0.07], col: 0xf4f6fa, layer: METAL, ground: false}); },
		cart(c) { const w = [[-0.62, 0.32], [0.62, 0.32], [0.78, 0.98], [-0.78, 0.98]], s = new T3.Shape(); w.forEach((p, i) => (i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1]))); s.closePath(); const h = new T3.Path(); [[-0.5, 0.44], [-0.68, 1.1], [0.68, 1.1], [0.5, 0.44]].forEach((p, i) => (i ? h.lineTo(p[0], p[1]) : h.moveTo(p[0], p[1]))); c.add(new T3.ExtrudeGeometry(s, {depth: 0.06, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2}), {at: [0, 0, 0.74], col: 0xd9793a, layer: METAL}); c.add(new T3.ExtrudeGeometry(s, {depth: 0.06, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2}), {at: [0, 0, -0.8], col: 0xd9793a, layer: METAL}); [-1, 1].forEach((k) => { c.add(block(1.54, 0.7, 0.08, 0.03), {at: [k * 0.68, 0.3, 0], rot: [0, Math.PI / 2, 0], col: 0xc96a30, layer: METAL}); [-0.45, 0.45].forEach((z) => c.add(tube(0.2, 0.2, 0.09, 20, 1), {at: [k * 0.62, 0.2, z], rot: [0, 0, Math.PI / 2], col: 0x4a5060, layer: METAL})); }); c.add(block(1.3, 0.08, 1.5, 0.03), {at: [0, 0.3, -0.75], col: 0x7a5a3a, layer: WOOD}); c.add(ball(0.12, 3), {at: [0, 0.8, -0.84], col: 0xfff0b0, layer: METAL, glow: 0.8, ground: false}); },
		rail(c) { [-0.62, 0.62].forEach((x) => c.add(block(0.09, 0.13, 4, 0.03), {at: [x, 0, -3.97], col: 0xb8c2d0, layer: METAL, ground: false})); for (let i = 0; i < 5; i++) c.add(block(1.7, 0.08, 0.24, 0.03), {at: [0, -0.02, -0.5 - i * 0.8], col: 0x8a6440, layer: WOOD, ground: false}); },
		hang(c) { c.add(tube(1.7, 1.12, 7, 20, 10), {at: [0, 6.9, -0.45], s: [1, 1, 0.75], rough: [0.8, 0.16], col: 0x8a7fc0, layer: ROCK, ground: false}); },
		pillar(c) { c.add(block(1.7, 0.4, 0.8, 0.08), {at: [0, 0, -0.75], col: 0xcdbb95, layer: STONE}); c.add(tube(0.55, 0.62, 3.4, 20, 8), {at: [0, 2.1, -0.4], s: [1, 1, 0.62], rough: [0.8, 0.02], col: 0xd8c8a4, layer: STONE}); c.add(block(1.6, 0.4, 0.8, 0.08), {at: [0, 3.8, -0.75], col: 0xcdbb95, layer: STONE, ground: false}); c.add(ball(0.42), {at: [0, 4.5, -0.4], col: 0xffc85a, layer: METAL, glow: 0.2, ground: false}); },
		arch(c) { [-1, 1].forEach((k) => { for (let i = 0; i < 4; i++) c.add(block(0.42, 0.62, 0.7, 0.07), {at: [k * 1.02, i * 0.62, -0.62], rough: [0.5, 0.015], col: i % 2 ? 0xcdbb95 : 0xbba67e, layer: STONE}); }); for (let i = 0; i < 9; i++) { const a = (i + 0.5) / 9 * Math.PI; c.add(block(0.4, 0.44, 0.7, 0.07), {at: [Math.cos(a) * 1.02 + Math.sin(a) * 0, 2.44 + Math.sin(a) * 1.0 - 0.0, -0.62], rot: [0, 0, a - Math.PI / 2], col: i === 4 ? 0xffc85a : i % 2 ? 0xcdbb95 : 0xbba67e, layer: i === 4 ? METAL : STONE, ground: false}); } }
	};
	// kind -> [pack, model, how to fit it: (o) => matrix]. Everything stands with its near edge at z = 0
	const fit = (sx, sy, sz, y, z, ry) => (o) => mat(o.x, y || 0, o.z + (z || 0), ry || 0, sx, sy, sz);
	const MODEL = {
		log: ['realms', 'log'], vine: ['realms', 'vine', fit(0.88, 1, 1)], rock: ['realms', 'rock', fit(0.86, 0.92, 0.95)], banana: ['realms', 'banana', fit(1.5, 1.3, 1.1)], totem: ['realms', 'totem'], egg: ['realms', 'egg'], raft: ['realms', 'raft'], tentacle: ['realms', 'tentacle'],
		crystal: ['realms', 'crystal'], crystalLow: ['realms', 'crystalLow'], stalac: ['realms', 'stalac'], bot: ['realms', 'barrierBot'], spring: ['realms', 'spring'],
		crate: ['street', 'pile_a', fit(1, 1.14, 0.95, 0, -0.85)], bus: ['street', 'bus'], fish: ['street', 'fish']
	};
	const ALIAS = {crystalDrop: 'crystal', plank: 'raft', long: 'bus', roof: 'bus', post: 'pillar'}, CAPS = {totem: 40, wall: 24, beam: 60, raft: 14, rail: 50}, VAR = {crystal: 4, crystalLow: 4, beam: 4, ball: 4, potion: 2, bus: 3};

	/* ---------- pools: one InstancedMesh per piece of a model, near and far versions; filled afresh every frame (or once per stretch of scenery) ---------- */
	const im = new M4();
	class Pool {
		constructor(near, far, cap, parent, name) {
			this.sets = [near, far].map((node) => {
				if (!node) return null;
				const out = []; node.updateMatrixWorld(true);
				node.traverse((o) => { if (!o.isMesh) return; const m = new T3.InstancedMesh(o.geometry, o.material, cap); m.count = 0; m.frustumCulled = false; m.castShadow = node.userData.shadow !== false; m.receiveShadow = true; m.name = name; if (o.customDepthMaterial) m.customDepthMaterial = o.customDepthMaterial; m.userData.l = o.matrixWorld.clone();   // (a packed mesh keeps its size in its node)
					 m.userData.id = m.userData.l.equals(new M4()); parent.add(m); out.push(m); });
				return out;
			});
			this.cap = cap; this.n = [0, 0];
		}
		clear() { this.n[0] = this.n[1] = 0; }
		add(m, far) { const s = far && this.sets[1] ? 1 : 0, set = this.sets[s], i = this.n[s]; if (i >= this.cap) return; this.n[s]++; for (const x of set) x.setMatrixAt(i, x.userData.id ? m : im.multiplyMatrices(m, x.userData.l)); }
		flush() { this.sets.forEach((set, s) => { if (set) for (const x of set) { x.count = this.n[s]; x.visible = x.count > 0; if (x.count) x.instanceMatrix.needsUpdate = true; } }); }
		dispose() { this.sets.forEach((set) => set && set.forEach((x) => { x.parent && x.parent.remove(x); x.dispose(); })); }
	}
	function sculpt(kind, v) { const c = new Clay(); if (!SCULPT[kind]) console.warn('KC.Adventure: no model for ' + kind); (SCULPT[kind] || SCULPT.crystal)(c, v || 0); const m = new T3.Mesh(c.done(), Town.mats.town); m.castShadow = m.receiveShadow = true; m.name = kind; st.made.push(m.geometry); return m; }
	// a model with paint slots, in fixed colours (the batches paint per row; instances cannot)
	function painted(n, a, b) {
		const r = n.clone(true), A1 = new T3.Color(a), B1 = new T3.Color(b);
		r.traverse((o) => { if (!o.isMesh) return; const g = (o.geometry = o.geometry.clone()), c = g.attributes.aCol, m = g.attributes.aMat; st.made.push(g); for (let i = 0; i < c.count; i++) { const s = m.getY(i), p = s === 1 ? A1 : s === 2 ? B1 : null; if (p) c.setXYZ(i, c.getX(i) * Math.sqrt(p.r), c.getY(i) * Math.sqrt(p.g), c.getZ(i) * Math.sqrt(p.b)); } });
		return r;
	}
	const PAINT = {bus: [[0xe8604a, 0xfff3d8], [0x2f9c98, 0xfff3d8], [0xf2b23a, 0xfff3d8]]};
	function node(pack, name) { const p = st.packs[pack]; return p && p[name]; }
	function pool(kind, v) {
		const key = kind + (VAR[kind] ? (v || 0) % VAR[kind] : ''); let p = st.pools[key];
		if (p) return p;
		const md = MODEL[kind], pc = PAINT[kind] && PAINT[kind][(v || 0) % 3], dye = (x) => (x && pc ? painted(x, pc[0], pc[1]) : x), n = md && dye(node(md[0], md[1]));
		p = st.pools[key] = n ? new Pool(n, dye(node(md[0], md[1] + '@1')), CAPS[kind] || 16, st.scene, key) : new Pool(sculpt(kind, VAR[kind] ? (v || 0) % VAR[kind] : 0), null, CAPS[kind] || 16, st.scene, key);
		p.fit = n && md[2]; p.model = !!n;
		return p;
	}

	/* ---------- holes: a flat quad whose shader looks down into a box (walls, floor, water), so the road under it needs no cutting ---------- */
	const PITS = {crack: 0, water: 1, river: 2, jungle: 3, glow: 4};
	function pitMesh() {
		const g = new T3.PlaneGeometry(1, 1, 6, 6).rotateX(-Math.PI / 2).translate(0, 0, -0.5), N = 24;
		g.setAttribute('aP', new T3.InstancedBufferAttribute(new Float32Array(N * 4), 4));
		const m = new T3.InstancedMesh(g, new T3.ShaderMaterial({fog: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: Object.assign({uTime: L.uTime, uSun: {value: 1}}, T3.UniformsUtils.clone(T3.UniformsLib.fog)),
			vertexShader: 'attribute vec4 aP; uniform float uTime; varying vec3 vL; varying vec3 vD; varying vec4 vP;\n#include <fog_pars_vertex>\nvoid main() {\n\tvP = aP; vL = vec3( position.x * aP.x, 0.0, position.z * aP.y );\n\tvec4 wp = instanceMatrix * vec4( position, 1.0 ); vD = wp.xyz - cameraPosition;\n\tvec4 mvPosition = viewMatrix * wp; ' + (L.BEND ? L.BEND('mvPosition') : '') + '\n\tgl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}',
			fragmentShader: ['uniform float uTime; uniform float uSun; varying vec3 vL; varying vec3 vD; varying vec4 vP;', '#include <fog_pars_fragment>',
				'float h2( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }',
				'float n2( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h2( i ), h2( i + vec2( 1, 0 ) ), f.x ), mix( h2( i + vec2( 0, 1 ) ), h2( i + vec2( 1, 1 ) ), f.x ), f.y ); }',
				'void main() {',
				'	float W = vP.x * 0.5, Z = vP.y, st = vP.z; vec2 e = vec2( W - abs( vL.x ), min( - vL.z, Z + vL.z ) );',
				// a broken edge: bites of road are left standing around the rim
				'	float bite = ( n2( vL.xz * 2.3 + vP.w ) * 0.6 + n2( vL.xz * 6.0 ) * 0.4 ) * 0.34; float side = W > 3.0 ? 9.0 : e.x; float ed = min( side, e.y ) - bite;',
				'	if ( ed < 0.0 ) discard;',
				'	vec3 d = normalize( vD ); float wet = st > 0.5 && st < 2.5 ? 1.0 : 0.0, dep = wet > 0.5 ? 0.22 : 5.0;',
				'	float tf = dep / max( 0.02, - d.y ), tx = ( ( d.x > 0.0 ? W : - W ) - vL.x ) / ( abs( d.x ) < 1e-4 ? 1e-4 : d.x ), tz = ( ( d.z > 0.0 ? 0.0 : - Z ) - vL.z ) / ( abs( d.z ) < 1e-4 ? 1e-4 : d.z );',
				'	float t = min( tf, min( tx, tz ) ); vec3 h = vL + d * t; vec3 c; float down = clamp( - h.y / dep, 0.0, 1.0 );',
				'	if ( wet > 0.5 ) {',
				'		vec2 q = ( vL + d * min( tf, 3.0 ) ).xz + vec2( vP.w ); float a = n2( q * 1.1 + vec2( uTime * 0.7, uTime * 0.35 ) ), b = n2( q * 2.6 - vec2( uTime * 0.9, - uTime * 0.6 ) );',
				'		vec3 deep = st < 1.5 ? vec3( 0.012, 0.15, 0.24 ) : vec3( 0.03, 0.17, 0.12 ), lite = st < 1.5 ? vec3( 0.05, 0.46, 0.56 ) : vec3( 0.12, 0.44, 0.3 );',
				'		c = mix( deep, lite, a * 0.7 + b * 0.3 ); c += vec3( 0.75 ) * smoothstep( 0.72, 0.86, a * 0.55 + b * 0.55 );',   // foam caps
				'		c = mix( c, vec3( 0.86, 0.95, 0.95 ), smoothstep( 0.32, 0.1, ed + 0.1 * sin( uTime * 2.0 + vL.z * 3.0 ) ) * 0.85 );',
				'	} else {',
				'		vec3 rock = st < 0.5 ? vec3( 0.34, 0.25, 0.17 ) : st < 3.5 ? vec3( 0.24, 0.18, 0.1 ) : vec3( 0.16, 0.13, 0.3 );',
				'		float band = n2( vec2( h.x + h.z, h.y * 3.0 ) * 1.4 ) * 0.5 + n2( vec2( ( h.x + h.z ) * 3.0, h.y * 9.0 ) ) * 0.5; c = rock * ( 0.55 + 0.9 * band ) * mix( 0.85, 0.03, smoothstep( 0.02, 0.42, down ) );',
				'		if ( st > 3.5 ) c += vec3( 0.05, 0.5, 0.62 ) * pow( down, 2.0 ) * ( 0.8 + 0.4 * n2( h.xz * 1.5 + uTime * 0.4 ) );',   // a pool of light far below
				'		c = mix( c, rock * 2.2, smoothstep( 0.07, 0.0, ed ) );',
				'	}',
				'	gl_FragColor = vec4( c * uSun, 1.0 );',
				'	#include <tonemapping_fragment>', '	#include <colorspace_fragment>', '	#include <fog_fragment>', '}'].join('\n')}), N);
		m.count = 0; m.frustumCulled = false; m.renderOrder = 1; m.name = 'pits';
		return m;
	}

	/* ---------- swirls: what fills a gate or a portal. aI: which picture (0 none, 1 harbour, 2 jungle, 3 cave) ---------- */
	const RID = {harbor: 1, jungle: 2, cave: 3}, SWC = [[0x7a5cff, 0x38e0ff], [0x1c86d8, 0x9fe6ff], [0x2f8a34, 0xc8f07a], [0x5a2fb0, 0xff8ae0]];
	function emblems() {   // three simple pictures, readable from afar without reading: anchor, dinosaur, crystals
		const cv = document.createElement('canvas'), c = cv.getContext('2d'); cv.width = 1024; cv.height = 256; c.lineCap = c.lineJoin = 'round'; c.fillStyle = c.strokeStyle = '#fff';
		c.translate(384, 128); c.lineWidth = 20; c.beginPath(); c.arc(0, -74, 20, 0, 7); c.moveTo(0, -54); c.lineTo(0, 84); c.moveTo(-42, -24); c.lineTo(42, -24); c.moveTo(-80, 26); c.quadraticCurveTo(-66, 84, 0, 88); c.quadraticCurveTo(66, 84, 80, 26); c.stroke();
		c.translate(256, 0); c.beginPath(); c.moveTo(-96, 60); c.quadraticCurveTo(-60, 62, -44, 20); c.quadraticCurveTo(-26, -20, 12, -26); c.lineTo(14, -62); c.quadraticCurveTo(18, -96, 58, -94); c.quadraticCurveTo(98, -90, 94, -58); c.quadraticCurveTo(90, -40, 58, -40); c.quadraticCurveTo(56, 10, 44, 30); c.lineTo(48, 88); c.lineTo(20, 88); c.lineTo(14, 52); c.lineTo(-10, 52); c.lineTo(-12, 88); c.lineTo(-40, 88); c.lineTo(-44, 62); c.quadraticCurveTo(-70, 84, -96, 60); c.fill(); c.fillStyle = '#000'; c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.arc(58, -72, 8, 0, 7); c.fill(); c.globalCompositeOperation = 'source-over'; c.fillStyle = '#fff';
		c.translate(256, 0); [[0, -96, 34, 180], [-56, -34, 26, 118], [58, -20, 26, 104]].forEach(([x, y, w, h]) => { c.beginPath(); c.moveTo(x, y); c.lineTo(x + w, y + 38); c.lineTo(x + w * 0.8, y + h); c.lineTo(x - w * 0.8, y + h); c.lineTo(x - w, y + 38); c.closePath(); c.fill(); });
		const t = new T3.CanvasTexture(cv); t.colorSpace = T3.NoColorSpace; t.anisotropy = 4; return t;
	}
	function swirlMesh() {
		const s = new T3.Shape(); s.moveTo(-0.86, 0); s.lineTo(0.86, 0); s.lineTo(0.86, 2.44); s.absarc(0, 2.44, 0.86, 0, Math.PI, false); s.closePath();
		const g = new T3.ShapeGeometry(s, 16), N = 8; g.setAttribute('aI', new T3.InstancedBufferAttribute(new Float32Array(N), 1));
		const cols = SWC.map((c) => c.map((h) => new T3.Color(h)));
		const m = new T3.InstancedMesh(g, new T3.ShaderMaterial({side: T3.DoubleSide, uniforms: {uTime: L.uTime, uPic: {value: emblems()}, uA: {value: cols.map((c) => c[0])}, uB: {value: cols.map((c) => c[1])}},
			vertexShader: 'attribute float aI; varying vec2 vQ; flat varying int vI;\nvoid main() { vQ = position.xy; vI = int( aI + 0.5 ); vec4 mv = modelViewMatrix * instanceMatrix * vec4( position, 1.0 ); ' + (L.BEND ? L.BEND('mv') : '') + ' gl_Position = projectionMatrix * mv; }',
			fragmentShader: 'uniform float uTime; uniform sampler2D uPic; uniform vec3 uA[ 4 ]; uniform vec3 uB[ 4 ]; varying vec2 vQ; flat varying int vI;\nvoid main() {\n\tvec2 p = vQ - vec2( 0.0, 1.65 ); float r = length( p ), a = atan( p.y, p.x );\n\tfloat s = 0.5 + 0.5 * sin( a * 3.0 + r * 5.0 - uTime * 2.6 ), k = 0.5 + 0.5 * sin( a * 5.0 - r * 7.0 + uTime * 1.7 );\n\tvec3 c = mix( uA[ vI ], uB[ vI ], s * 0.55 + k * 0.2 ); c += uB[ vI ] * smoothstep( 0.55, 0.0, r ) * 0.4;\n\tif ( vI > 0 ) { vec2 u = p / 1.5 + 0.5; if ( u.x > 0.0 && u.x < 1.0 && u.y > 0.0 && u.y < 1.0 ) { float e = texture2D( uPic, vec2( ( float( vI ) + u.x ) * 0.25, u.y ) ).a; c = mix( c, vec3( 1.15, 1.12, 1.0 ), e ); } }\n\tgl_FragColor = vec4( c * 1.1, 1.0 );\n\t#include <tonemapping_fragment>\n\t#include <colorspace_fragment>\n}'}), N);
		m.count = 0; m.frustumCulled = false; m.name = 'swirls'; return m;
	}
	// arrows painted on the road where the wind blows sideways
	function arrowMesh() {
		const s = new T3.Shape(); s.moveTo(-0.7, -0.28); s.lineTo(0.1, -0.28); s.lineTo(0.1, -0.62); s.lineTo(0.85, 0); s.lineTo(0.1, 0.62); s.lineTo(0.1, 0.28); s.lineTo(-0.7, 0.28); s.closePath();
		const m = new T3.InstancedMesh(new T3.ShapeGeometry(s).rotateX(-Math.PI / 2), new T3.MeshBasicMaterial({color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3}), 24); m.count = 0; m.frustumCulled = false; m.renderOrder = 2; m.name = 'arrows'; return m;
	}

	/* ---------- the worlds ---------- */
	const REALM = {
		jungle: {near: 34, far: 128, fog: 0xc3dda2, sky: [0x3f9fd0, 0xa9dcc0, 0xe6f0b8], sun: 0xffe6a8, si: 3.0, hs: 0xd8f4c8, hg: 0x6f8a3c, hi: 0.7, env: 0.62, pit: 1, ground: {road: 5, roadCol: 0xd9cfae, side: 4, sideCol: 0xa9c878}, dir: [-0.5, 0.72, 0.4]},
		cave: {near: 16, far: 105, fog: 0x5a48b0, sky: [0x2a1f66, 0x40328a, 0x5a48b0], sun: 0xd9ccff, si: 2.0, hs: 0xa8c4ff, hg: 0x9a5fd0, hi: 2.3, env: 0.5, pit: 0.85, ground: {road: 5, roadCol: 0x8d86b8, side: 5, sideCol: 0x57508a}, dir: [-0.3, 0.85, 0.3]}
	};
	const SEG = 40;
	// scenery of one 40 m stretch: put(name, x, z, scale, ry, y, sy, rx)
	const SCENERY = {
		jungle(put, r, i) {
			for (let s = -1; s <= 1; s += 2) {
				for (let k = 0; k < 5; k++) { const z = -k * 8 - r() * 5; put(['palm_a', 'palmBig', 'palm_c'][(r() * 3) | 0], s * (7.6 + r() * 3), z, 0.8 + r() * 0.35, r() * 6.3); if (r() < 0.5) put('bush_b', s * (6 + r()), z - 3, 0.8 + r() * 0.5, r() * 6.3); else put('fern', s * (6.7 + r()), z - 3, 0.7 + r() * 0.3, r() * 6.3); }
				for (let k = 0; k < 4; k++) { const z = -k * 10 - r() * 6; put('bush_b', s * (12 + r() * 3), z, 2.4 + r(), r() * 6.3); if (k % 2) put('tree', s * (16 + r() * 4), z - 4, 1 + r() * 0.5, r() * 6.3); }
				put('tree', s * 10.9, -8 - r() * 20, 0.85 + r() * 0.2, r() * 6.3); put('flower', s * (6.6 + r() * 0.6), -r() * SEG, 0.75 + r() * 0.35, r() * 6.3);
				for (let k = 0; k < 7; k++) put(r() < 0.5 ? 'grass' : 'meadow', s * (4.6 + r() * 1.6), -r() * SEG, 1 + r() * 0.5, r() * 6.3);
				if (r() < 0.6) put('rock_a', s * (6.4 + r() * 2), -r() * SEG, 0.8 + r() * 0.8, r() * 6.3);
				if ((i + (s > 0 ? 1 : 0)) % 3 === 0) { put('totem', s * 5.9, -12, 1.25, s * -0.25); put('totem', s * 5.9, -27, 1.25, s * -0.25); } else if ((i + (s > 0 ? 1 : 0)) % 3 === 1) put('templeRuin', s * 9.4, -20, 1.05, s * -0.35);
				put('cliff', s * 24, -20, 3.4, s > 0 ? 0 : Math.PI, -1, 4.2);
			}
		},
		cave(put, r, i) {
			put('shell', 0, 0, 1, 0);
			for (let s = -1; s <= 1; s += 2) {
				for (let k = 0; k < 3; k++) { const z = -k * 13 - r() * 7; put('crystalBig', s * (7.7 + r() * 0.8), z, 0.65 + r() * 0.3, r() * 6.3); put('mushroomGlow', s * (6.7 + r() * 0.7), z - 5, 0.6 + r() * 0.3, r() * 6.3); put('stalagmite', s * (7.8 + r() * 0.6), z - 9, 0.7 + r() * 0.4, r() * 6.3); }
				for (let k = 0; k < 4; k++) put('stalagmite', s * (1.8 + r() * 5), -r() * SEG, 0.6 + r() * 0.5, r() * 6.3, 9.6 - r() * 0.4, 1, Math.PI);
			}
			if (i % 2) put('crystalBig', (r() - 0.5) * 5, -20, 0.6, r() * 6, 10.2, 0.8, Math.PI);
		}
	};
	const FLORA = {jungle: {nature: ['palm_a', 'palm_c', 'bush_b', 'grass', 'meadow', 'rock_a', 'cliff'], realms: ['palmBig', 'tree', 'fern', 'flower', 'templeRuin', 'totem']}, cave: {realms: ['crystalBig', 'mushroomGlow', 'stalagmite']}}, SCAP = {shell: 6, bush_b: 100};
	const CLOSE = /totem|templeRuin|crystalBig/;   // simple forms show on these even on Low, when they stand next to the runner
	function shell() {   // the cave: a rough tunnel, forty metres that repeat without a seam
		const nz = 40, na = 30, g = new T3.PlaneGeometry(1, 1, na, nz), p = g.attributes.position;
		for (let j = 0; j <= nz; j++) for (let i = 0; i <= na; i++) {
			const a = (i / na) * Math.PI, z = (j / nz) * Math.PI * 2, n = noise(Math.cos(a) * 3 + 9, Math.sin(a) * 3 + Math.cos(z) * 3, Math.sin(z) * 3) * 1.1 + noise(Math.cos(a) * 8, Math.sin(a) * 8 + Math.cos(z) * 8, Math.sin(z) * 8) * 0.5, R = 9.6 + n;
			p.setXYZ(j * (na + 1) + i, -Math.cos(a) * R, Math.sin(a) * R * 1.08 - 0.6, -(j / nz) * SEG);
		}
		g.computeVertexNormals();
		const c = new Clay(); c.add(g, {col: 0x9d8fd6, layer: ROCK, ground: false, tone: (x, y) => 0.55 + 0.5 * clamp(1 - y / 9, 0, 1)});
		const m = new T3.Mesh(c.done(), Town.mats.town); m.userData.shadow = false; st.made.push(m.geometry); return m;
	}
	function ribbon(layer, w, col, x, y, side) {   // a strip of ground that travels with the runner in whole texture tiles
		const LEN = 200, g = new T3.PlaneGeometry(w, LEN, Math.max(2, Math.round(w / 3)), 60).rotateX(-Math.PI / 2).translate(x, y, -LEN / 2 + 30), p = g.attributes.position, uv = g.attributes.uv, n = p.count, k = 1 / (GTILE[layer] * 32), c = new T3.Color(col), aC = new Uint8Array(n * 4), aM = new Uint8Array(n * 4);
		for (let i = 0; i < n; i++) {
			if (side) { const X = Math.abs(p.getX(i)); p.setY(i, y + Math.max(0, X - 6) * 0.1 + (X > 8 ? 0.2 * noise(X, Math.sin(p.getZ(i) / LEN * 131.9) * 3, 0) : 0)); }
			// packed uv tops out at 32 tiles per unit, wrapped here so half floats stay exact
			if (layer === 6) uv.setXY(i, ((p.getX(i) - x) / w + 0.5) / 32, p.getZ(i) / 1.36 / 32); else uv.setXY(i, p.getX(i) * k, p.getZ(i) * k); aC[i * 4] = Math.sqrt(c.r) * 255; aC[i * 4 + 1] = Math.sqrt(c.g) * 255; aC[i * 4 + 2] = Math.sqrt(c.b) * 255; aC[i * 4 + 3] = 255; aM[i * 4] = layer;
		}
		if (side) g.computeVertexNormals();
		g.setAttribute('aCol', new T3.BufferAttribute(aC, 4, true)); g.setAttribute('aMat', new T3.BufferAttribute(aM, 4, false));
		const m = new T3.Mesh(g, Town.mats.ground); m.receiveShadow = true; m.frustumCulled = false; st.made.push(g); return m;
	}
	function buildRealm(id) {
		if (st.realms[id]) return st.realms[id];
		const D = REALM[id], g = new T3.Group(), R = (st.realms[id] = {group: g, pools: {}, i0: null, rib: []}); g.name = id; g.visible = false; st.scene.add(g);
		const G = D.ground; R.rib.push([ribbon(G.road, 7.6, G.roadCol, 0, 0), GTILE[G.road]], [ribbon(G.side, 60, G.sideCol, 0, -0.03, true), GTILE[G.side]]);
		[-3.6, -1.2, 1.2, 3.6].forEach((x) => { const m = ribbon(6, 0.34, id === 'cave' ? 0x9fd8ff : 0xfff2cf, x, 0.012); R.rib.push([m, 1.36]); });
		R.rib.forEach((r) => g.add(r[0]));
		const add = (name, near, far) => { R.pools[name] = new Pool(near, far, SCAP[name] || 60, g, id + ':' + name); };
		if (id === 'cave') add('shell', shell());
		for (const p in FLORA[id]) for (const n of FLORA[id][p]) if (node(p, n)) add(n, node(p, n), node(p, n + '@1'));
		return R;
	}
	function skyDome() {
		const m = new T3.Mesh(new T3.SphereGeometry(600, 24, 16), new T3.ShaderMaterial({side: T3.BackSide, depthWrite: false, fog: false, uniforms: {uT: {value: tc.clone()}, uM: {value: tc.clone()}, uH: {value: tc.clone()}, uA: {value: 0}}, vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
			fragmentShader: 'uniform vec3 uT, uM, uH; uniform float uA; varying vec3 vD; void main() { float h = max( 0.0, normalize( vD ).y ); vec3 c = mix( uH, uM, smoothstep( 0.02, 0.25, h ) ); c = mix( c, uT, smoothstep( 0.2, 0.75, h ) ); gl_FragColor = vec4( c, uA );\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'}));
		m.renderOrder = -5; m.frustumCulled = false; m.visible = false; m.name = 'realmSky'; return m;
	}

	/* ---------- creatures: node trees moved by hand ---------- */
	function beast(name, scale) {
		if (st.beasts[name]) return st.beasts[name];
		const src = node('realms', name) || node('market', name); if (!src) return null;
		const root = new T3.Group(), g = src.clone(true), p = {}; root.add(g); root.visible = false; root.scale.setScalar(scale || 1); root.name = 'beast:' + name;
		g.traverse((o) => { const k = o.name.replace(/_\d+$/, ''); if (k && k !== name && !/^mesh/.test(k) && !p[k]) { p[k] = o; o.userData.r = o.rotation.clone(); o.userData.y = o.position.y; } o.frustumCulled = false; });
		st.scene.add(root);
		return (st.beasts[name] = {root, g, p, on: 0, k: 0, x: 0, z: 0});
	}
	const turn = (n, x, y, z) => { if (n) n.rotation.set(n.userData.r.x + (x || 0), n.userData.r.y + (y || 0), n.userData.r.z + (z || 0)); };
	// the next thing of these kinds still ahead of the runner
	function ahead(kinds, pz) { let b = null; for (const o of st.obs) if (kinds.includes(o.kind) && !o.hid && o.z < pz - 1 && (!b || o.z > b.z)) b = o; return b; }

	/* ---------- lifecycle ---------- */
	A.init = (scene, harbour, mats, lights) => {
		Object.assign(st, {scene, harbour, mats, lights, obs: [], quest: [], marks: [], pools: {}, packs: {}, beasts: {}, realms: {}, made: [], ready: false});
		st.sky = skyDome(); scene.add(st.sky);
	};
	A.load = () => Promise.all(['realms', 'nature', 'street', 'market'].map((p) => Town.nodes(p).then((n) => { st.packs[p] = n; }, (e) => { console.warn('KC.Adventure: pack ' + p, e); }))).then(() => {
		st.pits = pitMesh(); st.swirl = swirlMesh(); st.arrows = arrowMesh(); st.scene.add(st.pits, st.swirl, st.arrows);
		st.jet = sculpt('jetpack'); st.cart = sculpt('cart'); st.jet.visible = st.cart.visible = false; st.scene.add(st.jet, st.cart);
		['jungle', 'cave'].forEach(buildRealm); ['dino', 'octo', 'robot', 'monkey', 'chicken', 'chef', 'juicer', 'oven', 'hat', 'dcart'].forEach((n) => beast(n));
		// where her own legs meet the body: covered while the giant ones stand on the road
		const dn = st.beasts.dino; if (dn && dn.p.legL) { dn.hips = []; ['legL', 'legR'].forEach((k) => { const h = sculpt('haunch'), bx = new T3.Box3(); dn.root.visible = true; dn.root.updateMatrixWorld(true); bx.setFromObject(dn.p[k]); h.position.set((bx.min.x + bx.max.x) / 2 * 0.8, bx.max.y - 0.35, (bx.min.z + bx.max.z) / 2); dn.root.visible = false; dn.root.add(h); dn.hips.push(h); }); }
		// the little helpers: small copies of the giants
		st.buddies = {}; [['dino', 0.17], ['robot', 0.15]].forEach(([n, s]) => { const src = node('realms', n); if (!src) return; const r = new T3.Group(), c = src.clone(true), p = {}; c.traverse((o) => { const k = o.name.replace(/_\d+$/, ''); if (k && !p[k]) { p[k] = o; o.userData = {r: o.rotation.clone()}; } }); c.position.z = n === 'dino' ? 3 : 1.1; r.add(c); r.scale.setScalar(s); r.rotation.y = Math.PI; r.visible = false; st.scene.add(r); st.buddies[n] = {root: r, p}; });
		st.ready = true; A.look(st.tier);
	});
	// everything a first use would upload or compile, shown once behind the loading screen
	A.warm = (on) => { for (const k in st.realms) st.realms[k].group.visible = on; st.sky.visible = on; for (const k in st.beasts) st.beasts[k].root.visible = on; st.jet.visible = st.cart.visible = on; if (on) { Object.keys(SCULPT).concat(Object.keys(MODEL)).forEach((k) => { if (!/^(jetpack|cart|foot)$/.test(k)) for (let v = 0; v < (VAR[k] || 1); v++) { const p = pool(k, v); p.clear(); p.add(mat(0, -60, 0)); p.flush(); } }); st.pits.count = st.swirl.count = st.arrows.count = 1; ['jungle', 'cave'].forEach((r) => scenery(st.realms[r], r, 0)); } else { for (const k in st.pools) { st.pools[k].clear(); st.pools[k].flush(); } st.pits.count = st.swirl.count = st.arrows.count = 0; } };
	A.reset = () => { st.obs.length = 0; st.quest.length = 0; st.marks.length = 0; st.shake = false; for (const k in st.beasts) { st.beasts[k].on = 0; st.beasts[k].k = 0; st.beasts[k].root.visible = false; } A.helper(null); if (st.ready) { st.jet.visible = st.cart.visible = false; for (const k in st.pools) { st.pools[k].clear(); st.pools[k].flush(); } st.pits.count = st.swirl.count = st.arrows.count = 0; } A.setRealm('harbor'); };
	A.spawn = (ch) => { for (const o of ch.obs) if (o.own) st.obs.push(o); if (ch.quest) for (const q of ch.quest) st.quest.push(q); if (ch.marks) for (const m of ch.marks) st.marks.push(m); };
	A.despawn = (ch) => { st.obs = st.obs.filter((o) => o.ch !== ch); st.quest = st.quest.filter((o) => o.ch !== ch); };
	A.setRealm = (id) => {
		const was = A.realm; A.realm = id; A.away = id !== 'harbor';
		st.harbour.visible = !A.away; st.sky.visible = A.away;
		for (const k in st.realms) st.realms[k].group.visible = k === id;
		if (A.away || was !== id) A.look(st.tier);
	};
	// light, fog and sky of the present world (after a change of world or of quality). The harbour's own are set by World.setTime
	A.look = (q) => {
		const D = REALM[A.realm], t = L.TIERS[q], k = D ? D.env : L.ENV_K, u = st.sky.material.uniforms; st.tier = q;
		for (const n in Town.mats) Town.mats[n].envMapIntensity = k;
		if (st.pits) st.pits.material.uniforms.uSun.value = D ? D.pit : 1;
		if (!D) return;
		L.SUN.set(...D.dir).normalize(); st.lights.sun.color.set(D.sun); st.lights.sun.intensity = D.si; st.lights.hemi.color.set(D.hs); st.lights.hemi.groundColor.set(D.hg); st.lights.hemi.intensity = D.hi;
		st.scene.fog.near = D.near; st.scene.fog.far = D.far * (q === 'low' ? 0.75 : 1); L.setFog(st.mats, st.scene, t.post, tc.set(D.fog));
		u.uT.value.set(D.sky[0]); u.uM.value.set(D.sky[1]); u.uH.value.set(D.sky[2]); u.uA.value = t.post ? 0 : 1;
	};
	A.setQuality = (q) => { st.tier = q; for (const k in st.realms) st.realms[k].i0 = null; A.look(q); };

	/* ---------- one sim step: quest things picked up, notes passed ---------- */
	A.onQuest = null; A.onMark = null;
	A.step = (s, magnet) => {
		for (const q of st.quest) if (q.alive && Math.abs(q.z - s.z) < (magnet ? 3 : 1) && Math.abs(q.x - s.x) < (magnet ? 3.2 : 1.05) && Math.abs(q.y - s.y - 0.7) < 1.6) { q.alive = false; A.onQuest(q); }
		while (st.marks.length && s.z <= st.marks[0].z) { const m = st.marks.shift(); mark(m); A.onMark(m); }
	};
	function mark(m) {
		if (m.id === 'shakeOn') st.shake = true; else if (m.id === 'shakeOff') st.shake = false;
		const B = {dino: 'dino', octo: 'octo', robot: 'robot', monkey: 'monkey'}[m.id], b = B && st.beasts[B];
		if (b) { b.on = m.on; if (m.on && !b.k) b.fresh = true; }
	}

	/* ---------- drawing ---------- */
	const put = (kind, v, m, far) => pool(kind, v).add(m, far);
	A.DRAW = {}; A.kit = {st, put, mat, beast, turn, sfx, ahead, MODEL, CAPS, VAR};
	function drawObs(o, pz, v, t) {
		const d = pz - o.z, kind = ALIAS[o.kind] || o.kind, far = d > (st.tier === 'low' ? 12 : 30); let x = o.x, y = 0, k, n;
		if (o.hid || (!o.vz && d + o.len < -10) || d > 125) return;
		if (o.kind === 'pit') { const i = st.pn; if (i >= 24) return; st.pn++; st.pits.setMatrixAt(i, mat(x, 0.035, o.z, 0, o.lane < 0 ? 7.6 : 2.4, 1, o.len)); st.pits.geometry.attributes.aP.setXYZW(i, o.lane < 0 ? 7.6 : 2.4, o.len, PITS[o.style] || 0, o.variant * 3.1 + o.tint); return; }
		if (o.kind === 'zone') { if (o.mod === 'cart') for (let l = 0; l < 3; l++) for (let z = 0; z < o.len; z += 4) { const wz = o.z - z; if (wz > pz + 8 || wz < pz - 70) continue; if (!st.obs.some((q) => q.kind === 'pit' && (q.lane < 0 || q.lane === l) && q.z > wz - 4 && q.z - q.len < wz)) put('rail', 0, mat(T.laneX(l), 0, wz)); } return; }
		if (o.kind === 'push' && !o.low) { for (let l = 0; l < 3 && st.an < 24; l++) st.arrows.setMatrixAt(st.an++, mat(T.laneX(l) + o.dir * (((t * 1.6) % 1) - 0.5) * 0.7, 0.05, o.z - 0.3, o.dir > 0 ? 0 : Math.PI, 1)); if (d > 0 && d < 26 && Math.random() < 0.5) KC.FX.wind && KC.FX.wind(o); return; }
		if (o.kind === 'arch' || o.kind === 'portal') { const s = o.kind === 'portal' ? 0.98 : 1.12; put('arch', 0, mat(x, 0, o.z + 0.35, 0, s)); if (st.sn < 8) { st.swirl.geometry.attributes.aI.setX(st.sn, o.realm ? RID[o.realm] : 0); st.swirl.setMatrixAt(st.sn++, mat(x, 0, o.z + 0.05, 0, s)); } if (o.kind === 'portal' && st.sn < 8) { const q = T.laneX(o.to); st.swirl.geometry.attributes.aI.setX(st.sn, 0); st.swirl.setMatrixAt(st.sn++, mat(q, 0, o.z - 1.2, 0, s)); put('arch', 0, mat(q, 0, o.z - 1.0, 0, s)); } return; }
		if (o.kind === 'potion') { put('potion', o.k === 2 ? 1 : 0, mat(0, 0.6 + Math.sin(t * 3) * 0.12, o.z, t * 1.6, 1.25)); return; }
		if (o.kind === 'ball' || o.kind === 'egg' || o.kind === 'melon') { if (!o.act) return; const off = o.vz * (o.zAct - pz) / o.ch.v, z = o.z + off - 0.85, r = off / 0.85, hop = Math.abs(Math.sin(off * 0.32)) * (o.kind === 'ball' ? 0.35 : 0.08); if (z > pz + 12) return; put(kind, o.variant, mat(x, 0.85 + hop, z, 0, 1, 1, 1, r)); return; }
		if (o.drop) {   // it lands a good second before he gets there; its shadow grows first
			k = clamp((d - v * 1.05) / (v * 0.75), 0, 1); y = k * k * 13;
			if (k > 0 && k < 1 && Math.random() < 0.25) KC.FX.sparkle(x, 0.1, o.z - o.len / 2, 0xffe27a);
			if (k === 0 && !o.fell && d > 0) { o.fell = true; KC.FX.dust(x, 0, o.z - o.len / 2, 10); if (o.kind === 'foot' || o.kind === 'slam') { sfx('thud'); KC.Cam.kick(0.07); } else sfx('land'); }
			if (k >= 1) return;
		}
		if (A.DRAW[o.kind]) { A.DRAW[o.kind](o, pz, v, t, far, y, k); return; }   // a level's own things (market.js)
		if (o.kind === 'slam') { put('tentacle', 0, mat(x, 0, o.z - o.len, Math.PI, 1.25, 1, o.len / 6.6, -1.35 * Math.sqrt(k)), far); return; }
		if (o.kind === 'banana') { const mk = st.beasts.monkey; k = mk && mk.on ? k : k; pool('banana').model ? put('banana', 0, mat(x + (mk ? (mk.x - x) * k : 0), y * 0.45 * (k > 0 ? 1 : 0) + Math.sin(Math.PI * k) * 2, o.z, t * 7 * k, 1.5, 1.3, 1.1), false) : 0; return; }
		if (o.kind === 'tailLow' || o.kind === 'tailHigh') { if (o.lane !== 1) return; k = clamp((d - v * 1.0) / (v * 0.7), 0, 1); k *= k; y = o.kind === 'tailLow' ? 0.3 : 1.62; if (o.k) put('tentacle', 0, mat(-4.6 - k * 9, y - 0.25, o.z - 0.4, -Math.PI / 2, 1.05, o.kind === 'tailLow' ? 0.55 : 1, 1.32), false); else put('tail', 0, mat(k * 10, y, o.z - 0.4, k * 0.8, 1, o.kind === 'tailLow' ? 0.85 : 1.7, 1)); return; }
		if (kind === 'bus') { n = Math.max(1, Math.round(o.len / 11)); for (let i = 0; i < n; i++) put('bus', o.tint, mat(x, 0, o.z - (i + 0.5) * o.len / n, 0, 1, o.h / 3.02, o.len / n / 11.05), far); return; }
		if (o.kind === 'wall' && A.realm === 'cave') { put('wallC', 0, mat(x, 0, o.z, 0, 1, o.h / 2.5, 1)); return; }
		if (o.kind === 'wall') { put('wall', 0, mat(x, 0, o.z, 0, 1, o.h / 2.5, 1)); return; }
		if (kind === 'totem') { n = Math.max(1, Math.round(o.len / 1.4)); for (let i = 0; i < n; i++) put('totem', 0, mat(x, i % 2 ? -0.5 : 0, o.z - i * o.len / n, 0, 0.92, 1, 1), far || i > 0); return; }
		if (kind === 'raft') { put('raft', 0, mat(x, Math.sin(t * 1.5 + o.z) * 0.02 - 0.02, o.z, 0, 1.18, 1, o.len / 4), far); return; }
		if (kind === 'beam') { put('beam', o.variant, mat(x, [0.0, 1.6, 3.25][o.k] + Math.sin(t * 1.3 + o.z + o.lane) * 0.04, o.z, 0, 1, 1.02, 1)); return; }
		if (kind === 'stalac') put('hang', 0, mat(x, 0, o.z));   // what it hangs from
		if (kind === 'foot') { leg(o, y); return; }
		if (kind === 'spring') { k = o.hop ? Math.max(0, 1 - (t - o.hop) * 3) : 0; put('spring', 0, mat(x, 0, o.z, 0, 1 + Math.sin(k * 9) * k * 0.25, 1 - Math.sin(k * 9) * k * 0.4, 1)); return; }
		const p = pool(kind, o.variant); p.add(p.fit ? p.fit({x, z: o.z}).setPosition(x, y + (kind === 'crystalDrop' ? 0 : 0), o.z + (kind === 'crate' ? -0.85 : 0)) : mat(x, y, o.z), far);
	}
	// one of her giant legs, planted in a lane (the dinosaur's own leg, three times as big)
	function leg(o, y) {
		const b = st.beasts.dino; let p = st.pools.leg;
		if (!p) { if (b && b.p.legL) { const h = new T3.Group(), c = b.p.legL.clone(true), bx = new T3.Box3(); c.rotation.copy(b.p.legL.userData.r); h.add(c); h.updateMatrixWorld(true); bx.setFromObject(h); c.position.x -= (bx.min.x + bx.max.x) / 2; c.position.y -= bx.min.y; c.position.z -= (bx.min.z + bx.max.z) / 2; const w = bx.max.x - bx.min.x; p = new Pool(h, null, 10, st.scene, 'leg'); p.k = 2.0 / w; p.h = bx.max.y - bx.min.y; } else { p = new Pool(sculpt('foot'), null, 10, st.scene, 'leg'); p.k = 1; } st.pools.leg = p; }
		p.add(mat(o.x, y, o.z - 1.1, p.h ? Math.PI : 0, p.k, p.k * (p.h ? Math.max(1, 8.4 / (p.h * p.k)) : 1), p.k));
	}
	function beasts(dt, t, pz, v) {
		const B = st.beasts; let b, o, k;
		for (const n in B) { b = B[n]; if (b.own) continue; b.k = KC.damp(b.k, b.on ? 1 : 0, b.on ? 3 : 2.2, dt); b.root.visible = b.k > 0.02; }
		b = B.dino;
		if (b && !b.own && b.root.visible) {
			const walk = b.on === 1 && !ahead(['tailLow', 'tailHigh'], pz) || (b.on && !ahead(['tailLow', 'tailHigh'], pz) && ahead(['foot'], pz));
			o = ahead(['tailLow', 'tailHigh'], pz); if (!o || !b.on) o = null; else if (o.z < pz - 60) o = null;
			if (b.p.legL) { b.p.legL.visible = b.p.legR.visible = !walk; b.hips.forEach((h) => { h.visible = walk; }); }
			if (walk) { b.root.scale.setScalar(2.6); b.root.rotation.y = Math.PI; b.x = 0; b.z = 19; b.root.position.set(Math.sin(t * 2.4) * 0.4, Math.abs(Math.sin(t * 2.4)) * 0.35 + (1 - b.k) * 14, pz - 19); }
			else { const s = 1.55; b.root.scale.setScalar(s); b.root.rotation.y = Math.PI / 2 + 0.5; b.z = KC.damp(b.z, o ? pz - o.z + 2 : 24, 4, dt); b.root.position.set(8.2 + (1 - b.k) * 12, Math.abs(Math.sin(t * 5)) * 0.15, pz - b.z); }
			k = Math.sin(t * 2.4); turn(b.p.head, Math.sin(t * 1.3) * 0.08, Math.sin(t * 0.9) * 0.3); turn(b.p.jaw, Math.max(0, Math.sin(t * 1.7)) * 0.25); turn(b.p.armL, k * 0.4); turn(b.p.armR, -k * 0.4); turn(b.p.legL, k * 0.3); turn(b.p.legR, -k * 0.3); turn(b.p.tail1, 0, k * 0.35); turn(b.p.tail2, 0, Math.sin(t * 2.4 - 0.8) * 0.4);
		}
		b = B.octo;
		if (b && !b.own && b.root.visible) {
			o = ahead(['slam', 'tailLow', 'tailHigh'], pz); b.z = KC.damp(b.z || 26, o ? clamp(pz - o.z + 3, 12, 32) : 24, 3, dt);
			b.root.scale.setScalar(1.35); b.root.rotation.y = 0.55; b.root.position.set(-8.6, -5.5 + b.k * 4.6 + Math.sin(t * 1.6) * 0.25, pz - b.z);
			const blink = Math.sin(t * 1.1) > 0.97 ? 1 : 0, mad = o && pz - o.z < v * 1.8 ? 0.35 : 0; turn(b.p.lidL, blink * 1.2 + mad); turn(b.p.lidR, blink * 1.2 + mad); turn(b.p.head, Math.sin(t * 1.6) * 0.05, Math.sin(t * 0.8) * 0.1, Math.sin(t * 1.2) * 0.06);
		}
		b = B.robot;
		if (b && !b.own && b.root.visible) {
			o = ahead(['bot', 'botHigh', 'crystalDrop', 'portal', 'beam'], pz); k = o ? clamp(1 - (pz - o.z - v) / (v * 1.5), 0, 1) : 0;
			b.root.scale.setScalar(1.05); b.root.rotation.y = Math.sin(t * 0.7) * 0.15 + (b.on ? 0 : t * 9); b.root.position.set(Math.sin(t * 0.9) * 1.2, 2.6 + Math.sin(t * 2) * 0.3 + (1 - b.k) * 10, pz - 27);
			turn(b.p.armL, -k * 2.2 + Math.sin(t * 3) * 0.12); turn(b.p.armR, -k * 2.2 - Math.sin(t * 3) * 0.12); turn(b.p.head, 0, Math.sin(t * 1.1) * 0.25); turn(b.p.antenna, Math.sin(t * 9) * 0.12);
		}
		b = B.monkey;
		if (b && !b.own && b.root.visible) {
			b.x = Math.sin(t * 0.7) > 0 ? 5.2 : -5.2; const hop = Math.abs(Math.sin(t * 5)); b.root.scale.setScalar(1.9);
			b.root.position.set(KC.damp(b.root.position.x, b.x, 4, dt), hop * 0.9 + (1 - b.k) * 8, pz - 19); b.root.rotation.y = b.x > 0 ? -0.35 : 0.35; k = Math.sin(t * 5); turn(b.p.armL, -1.4 - k); turn(b.p.armR, -1.4 + k); turn(b.p.tail, 0, k * 0.4); turn(b.p.head, k * 0.1, Math.sin(t * 2) * 0.2);
		}
	}
	// the hero's gear and size while a zone holds him; kid = the model's root, already placed
	let size = 1;
	A.gear = (dt, t, s, kid, x, y, z) => {
		if (!st.ready) return;
		size = KC.damp(size, s.mod === 'tiny' ? 0.42 : s.mod === 'giant' ? 2.1 : 1, 7, dt); kid.scale.setScalar(size); A.size = size;
		const dc = st.beasts.dcart; if (dc) { dc.own = true; dc.root.visible = s.mod === 'dcart'; if (dc.root.visible) { dc.root.position.set(x, y, z); dc.root.rotation.set(s.ground ? Math.sin(t * 31) * 0.014 : -0.14, (x - T.laneX(s.lane)) * 0.12, (x - T.laneX(s.lane)) * 0.05 + (s.ground ? Math.sin(t * 27) * 0.012 : 0)); if (s.ground && Math.random() < 0.35) KC.FX.dust(x + (Math.random() < 0.5 ? 0.8 : -0.8), y, z + 0.9, 1); } }
		st.jet.visible = s.mod === 'air' && !A.level; if (st.jet.visible) { st.jet.position.set(x, y + 0.42, z + 0.24); st.jet.rotation.z = kid.rotation.z; if (Math.random() < 0.8) { KC.FX.flame(x - 0.15, y + 0.2, z + 0.25); KC.FX.flame(x + 0.15, y + 0.2, z + 0.25); } }
		st.cart.visible = s.mod === 'cart'; if (st.cart.visible) { st.cart.position.set(x, y, z); st.cart.rotation.set(s.ground ? Math.sin(t * 23) * 0.012 : -0.12, 0, (x - s.x) * 0.1); if (s.ground && Math.random() < 0.4) KC.FX.sparkle(x + (Math.random() < 0.5 ? 0.6 : -0.6), -0.4, z + 0.6, 0xffc531); }
	};
	A.size = 1;
	A.gearOff = () => { size = A.size = 1; if (st.ready) { st.jet.visible = st.cart.visible = false; if (st.beasts.dcart) st.beasts.dcart.root.visible = false; } };
	/* ---------- the little helper: runs beside him and scoops up the coins of its lane ---------- */
	let help = null;
	A.helper = (id) => { if (st.buddies) for (const k in st.buddies) st.buddies[k].root.visible = false; help = id && st.buddies && st.buddies[id] ? Object.assign(st.buddies[id], {id, lane: 0, x: -3}) : null; if (help) help.root.visible = true; return !!help; };
	A.helperStep = (dt, t, s, z, run, onCoin) => {
		if (!help) return; let y = 0;
		if (s.lane === help.lane) help.lane = s.lane === 1 ? 2 : 1; else if (s.lane !== 1 && help.lane !== 1) help.lane = 1;
		help.x = KC.damp(help.x, T.laneX(help.lane), 8, dt); const hz = z + 1.1;
		for (const c of run.cols) if (!c.dead && !c.fx && !c.pit && !(c.y0 > 0) && help.x > c.x0 - 0.2 && help.x < c.x1 + 0.2 && hz - 2 < c.z1 + c.off && hz + 0.6 > c.z0 + c.off) y = Math.max(y, c.y1 + 0.1);
		if (s.mod === 'air') y = s.y; if (run.cols.some((c) => c.pit && hz < c.z1 + 0.5 && hz > c.z0 - 0.5)) y = Math.max(y, 0.7);
		help.y = KC.damp(help.y || 0, y, y > (help.y || 0) ? 14 : 8, dt); const k = Math.sin(t * 16); help.root.position.set(help.x, help.y + Math.abs(k) * 0.1 + (help.id === 'robot' ? 0.45 : 0), hz);
		turn(help.p.legL, k * 0.8); turn(help.p.legR, -k * 0.8); turn(help.p.tail1, 0, k * 0.3); turn(help.p.armL, k * 0.4); turn(help.p.armR, -k * 0.4);
		for (const ch of run.chunks) for (const c of ch.coins) if (c.alive && Math.abs(c.z - hz) < 1 && Math.abs(c.x - help.x) < 0.9 && Math.abs(c.y - help.y - 0.6) < 1.5) { c.alive = false; onCoin(c); }
	};

	function scenery(R, id, i0) {
		R.i0 = i0; for (const k in R.pools) R.pools[k].clear();
		const reach = st.tier === 'low' ? 3 : 4;
		for (let i = i0; i < i0 + reach; i++) {
			const r = KC.rand(i * 911 + (id === 'cave' ? 5 : 77)), low = st.tier === 'low';
			SCENERY[id]((name, x, z, s, ry, y, sy, rx) => { const p = R.pools[name]; if (!p || (low && /grass|meadow/.test(name))) return; p.add(mat(x, (y || 0) + (id === 'jungle' && Math.abs(x) > 6 ? (Math.abs(x) - 6) * 0.1 - 0.1 : 0), z - i * SEG, ry, s, s * (sy || 1), s, rx), i !== i0 + 1 || (low && !CLOSE.test(name)) || Math.abs(x) > 11); }, r, i);
		}
		for (const k in R.pools) R.pools[k].flush();
	}
	A.update = (dt, t, pz, cam, v) => {
		if (!st.ready) return;
		st.t = t; st.pn = st.sn = st.an = 0;
		if (A.away) {
			const R = st.realms[A.realm], i0 = Math.floor(-pz / SEG) - 1; if (R.i0 !== i0) scenery(R, A.realm, i0);
			for (const [m, tile] of R.rib) { const k = tile * 8; m.position.z = Math.floor(pz / k) * k; }
			st.sky.position.copy(cam.position);
			if (Math.random() < 0.3) KC.FX.sparkle((Math.random() - 0.5) * 12, 0.5 + Math.random() * 3, pz - 6 - Math.random() * 14, A.realm === 'cave' ? 0x8fe8ff : 0xfff0a0);   // fireflies, crystal dust
		}
		for (const k in st.pools) st.pools[k].clear();
		for (const o of st.obs) drawObs(o, pz, v, t);
		for (const q of st.quest) if (q.alive && q.z < pz + 8 && q.z > pz - 90) {
			const y = q.y + Math.sin(t * 3 + q.z) * 0.1, s = 1.25; if (q.kind === 'egg') put('egg', 0, mat(q.x, y - 0.05, q.z, t * 1.8, 0.42)); else if (q.kind === 'gold') { put('gold', 0, mat(q.x, y + 0.1, q.z, t * 1.8, 1.1)); if (Math.random() < 0.3) KC.FX.sparkle(q.x, y - 0.3, q.z, 0xffd23a); } else if (q.kind === 'fish') put('fish', 0, mat(q.x, y, q.z, t * 1.8, 0.85)); else put(q.kind, 0, mat(q.x, y, q.z, t * 2, s));
			if (Math.random() < 0.12) KC.FX.sparkle(q.x, y - 0.6, q.z, 0xfff0a0);
		}
		for (const k in st.pools) st.pools[k].flush();
		st.pits.count = st.pn; st.swirl.count = st.sn; st.arrows.count = st.an;
		if (st.pn) st.pits.instanceMatrix.needsUpdate = st.pits.geometry.attributes.aP.needsUpdate = true; if (st.sn) st.swirl.instanceMatrix.needsUpdate = st.swirl.geometry.attributes.aI.needsUpdate = true; if (st.an) st.arrows.instanceMatrix.needsUpdate = true;
		beasts(dt, t, pz, v || 9);
		if (st.shake && Math.random() < 0.2) { KC.Cam.kick(0.025); KC.FX.dust((Math.random() - 0.5) * 6, 5, pz - 8 - Math.random() * 10, 2); }
	};
	A.sprung = (z) => { for (const o of st.obs) if (/^(spring|awning|bigDuck)$/.test(o.kind) && z < o.z + 1.5 && z > o.z - o.len - 0.5) o.hop = st.t; };
	// he ran over a switch: what it takes away goes, what it brings comes (their drawing reads o.going / o.coming)
	A.switched = (c) => { c.o.hop = st.t; for (const o of st.obs) { if (o.unless === c.id) o.going = st.t; if (o.when === c.id) o.coming = st.t; } };
	A.flush = () => { st.marks.length = 0; };
	A.state = st;
	A.dispose = () => { for (const k in st.pools) st.pools[k].dispose(); for (const r in st.realms) { for (const k in st.realms[r].pools) st.realms[r].pools[k].dispose(); st.scene.remove(st.realms[r].group); } (st.made || []).forEach((g) => g.dispose()); [st.pits, st.swirl, st.arrows, st.sky].forEach((m) => { if (m) { st.scene.remove(m); m.geometry.dispose(); m.material.dispose(); } }); for (const k in st.beasts) st.scene.remove(st.beasts[k].root); st.pools = {}; st.realms = {}; st.beasts = {}; st.ready = false; };
})();
