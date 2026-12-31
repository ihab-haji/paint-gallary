/* The sunny kitchen: scene, light, camera, reflections, sun shafts, glow and little flying things.
   Everything here is original geometry. Tiers say what each device draws; see README.md for the substitutions. */
(function () {
	'use strict';
	const YF = window.YF = window.YF || {}, T = window.THREE, Kit = YF.Kit;
	const TAU = Math.PI * 2, {sin, cos, abs, max, min} = Math, rnd = (a, b) => a + Math.random() * (b - a);
	const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
	const TIERS = {
		high: {dpr: 1.75, shadow: 1024, reflect: 384, every: 2, shafts: 2, glow: true},
		mid: {dpr: 1.5, shadow: 512, reflect: 0, shafts: 1, glow: false},
		low: {dpr: 1.1, shadow: 0, reflect: 0, shafts: 0, glow: false}
	};
	const WALL = -1.15, FOV = 20, TAN = Math.tan(FOV * Math.PI / 360);
	const v1 = new T.Vector3(), v2 = new T.Vector3(), m4 = new T.Matrix4(), q1 = new T.Quaternion(), c1 = new T.Color();

	class Room {
		constructor(canvas, tier) {
			this.canvas = canvas;
			const r = this.r = new T.WebGLRenderer({canvas, antialias: true, powerPreference: 'high-performance'});
			r.toneMapping = T.NeutralToneMapping; r.shadowMap.type = T.PCFShadowMap; r.setClearColor('#fbeccd');
			this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(FOV, 1, 0.3, 14);
			this.safe = {top: 70, bottom: 200, left: 0, right: 0}; this.w = this.h = 1;
			this.view = {H: 1.3, y: 0.56, tilt: 0.075}; this.want = {close: 0, hat: 0, jump: 0}; this.now = {close: 0, hat: 0};
			this.t = 0; this.frame = 0; this.scale = 1; this.bits = {}; this.glows = new Set(); this.sets = {}; this.set = 'kitchen'; this.setK = {dress: 0, show: 0};
			this.light(); this.scene.environmentIntensity = 0.17;
			this.lights(); this.build(); this.tier(tier || 'high');
		}
		light() { // the soft light all around, painted once; painted again if the graphics card was lost
			if (this.env) this.env.dispose(); const pm = new T.PMREMGenerator(this.r); this.env = this.scene.environment = pm.fromScene(new T.RoomEnvironment(), 0.04).texture; pm.dispose(); if (this.shot) this.shot.s.environment = this.env;
		}
		lights() {
			const s = this.scene;
			this.hemi = new T.HemisphereLight('#fffdf4', '#f3cfa0', 1.05); s.add(this.hemi);
			const k = this.key = new T.DirectionalLight('#fff0d6', 2.15); k.position.set(-1.7, 2.7, 2.5); k.target.position.set(0, 0.4, -0.2); s.add(k, k.target);
			const c = k.shadow.camera; c.left = -1.5; c.right = 1.5; c.top = 1.4; c.bottom = -1.1; c.near = 0.5; c.far = 6; k.shadow.bias = -0.0006; k.shadow.normalBias = 0.012; k.shadow.radius = 5; k.shadow.intensity = 0.62;
			const b = new T.DirectionalLight('#ffe9b8', 1.5); b.position.set(0.6, 1.9, -2.6); s.add(b); // the sun through the window: a rim on hair and shoulders
		}
		tier(name) {
			const t = this.q = TIERS[name]; this.tierName = name;
			this.r.shadowMap.enabled = t.shadow > 0; this.key.castShadow = t.shadow > 0;
			if (this.key.shadow.map) { this.key.shadow.map.dispose(); this.key.shadow.map = null; }
			if (t.shadow) this.key.shadow.mapSize.set(t.shadow, t.shadow);
			this.shafts.visible = t.shafts > 0; this.shafts.material.uniforms.uMove.value = t.shafts > 1 ? 1 : 0;
			if (this.mirror) { this.mirror.rt.dispose(); this.mirror = null; }
			if (t.reflect) this.mirror = {rt: new T.WebGLRenderTarget(t.reflect, t.reflect, {samples: 2, type: T.HalfFloatType}), cam: new T.PerspectiveCamera(), m: new T.Matrix4()};
			this.trayU.uOn.value = t.reflect ? 1 : 0; if (this.mirror) { this.trayU.uTex.value = this.mirror.rt.texture; this.trayU.uMat.value = this.mirror.m; }
			this.scene.traverse((o) => { if (o.material && o.material.isMeshStandardMaterial) o.material.needsUpdate = true; });
			this.resize();
		}
		resize(w, h) {
			if (w) { this.w = w; this.h = h; }
			this.r.setPixelRatio(min(window.devicePixelRatio || 1, this.q.dpr) * this.scale); this.r.setSize(this.w, this.h, false); this.snap = true;
		}

		/* ---------- things ---------- */
		add(kit, o) { const m = kit.mesh(o || {}); m.receiveShadow = true; m.castShadow = !!(o && o.cast); this.scene.add(m); return m; }
		tiles(geo, mat, list) { // one draw call for many copies: [x, y, z, colour, spin, scale]
			const m = new T.InstancedMesh(geo, mat, list.length);
			list.forEach(([x, y, z, c, a, s], i) => { m.setMatrixAt(i, m4.compose(v1.set(x, y, z), q1.setFromEuler(new T.Euler(...(Array.isArray(a) ? a : [0, a || 0, 0]))), v2.setScalar(s || 1))); m.setColorAt(i, c1.set(c)); });
			m.receiveShadow = true; this.scene.add(m); return m;
		}
		build() {
			const pick = (l) => l[Math.floor(Math.random() * l.length)];
			// honey floor
			let k = new Kit({r: 0.42, k: 'skin'}); k.slab('#ffffff', [0, 0, 0], [0.292, 0.03, 0.292], 0.01, {seg: 1});
			const floor = []; for (let i = -9; i <= 9; i++) for (let j = 0; j < 9; j++) floor.push([i * 0.3, -0.017, WALL + 0.17 + j * 0.3, pick(['#dfb27a', '#d9aa6f', '#e4bb87', '#dcae74', '#d6a568'])]);
			this.tiles(k.geometry(), YF.stuff({scale: 3}), floor);
			k = new Kit(); k.slab('#c78a45', [0, -0.05, 0], [6.4, 0.05, 4], 0.01, {r: 0.9}); this.add(k);
			// the wall with its arched window
			const W = 0.43, SILL = 0.72, TOP = 1.06, wall = new T.Shape(); wall.moveTo(-3.2, 0); wall.lineTo(3.2, 0); wall.lineTo(3.2, 2.7); wall.lineTo(-3.2, 2.7); wall.lineTo(-3.2, 0);
			const hole = new T.Path(); hole.moveTo(-W, SILL); hole.lineTo(-W, TOP); hole.absarc(0, TOP, W, Math.PI, 0, true); hole.lineTo(W, SILL); hole.lineTo(-W, SILL); wall.holes.push(hole);
			k = new Kit({r: 0.95}); k.plate('#fbe7c6', [0, 0, WALL - 0.08], wall, 0.16, {bevel: 0.02}); this.add(k, {scale: 2});
			k = new Kit({r: 0.4}); const arch = (r, z, w, c) => k.tube(c, [[-r, SILL, z], [-r, 0.9, z], [-r, TOP, z], ...[1, 2, 3, 4, 5, 6, 7].map((i) => [-r * cos(i * Math.PI / 8), TOP + r * sin(i * Math.PI / 8), z]), [r, TOP, z], [r, 0.9, z], [r, SILL, z]], w, {n: 60, seg: 8});
			arch(W, WALL + 0.01, 0.026, '#fffaf0'); arch(W * 0.985, WALL - 0.1, 0.014, '#fffaf0');
			k.slab('#fffaf0', [0, SILL - 0.012, WALL + 0.02], [W * 2 + 0.14, 0.035, 0.2], 0.014); k.slab('#fffaf0', [0, 1.1, WALL - 0.1], [0.018, 0.8, 0.018], 0.006); k.slab('#fffaf0', [0, TOP, WALL - 0.1], [W * 2, 0.018, 0.018], 0.006);
			this.add(k);
			// outside: morning sky, soft hills and an olive tree
			const sky = new T.PlaneGeometry(3.4, 2.2, 1, 12), sc = [], top = new T.Color('#9fd6ea'), mid = new T.Color('#fff3cf'); for (let i = 0; i < sky.attributes.position.count; i++) { const y = sky.attributes.position.getY(i) / 2.2 + 0.5; c1.copy(mid).lerp(top, T.MathUtils.smoothstep(y, 0.3, 0.95)); sc.push(c1.r, c1.g, c1.b); }
			sky.setAttribute('color', new T.Float32BufferAttribute(sc, 3)); const skyM = this.sky = new T.Mesh(sky, new T.MeshBasicMaterial({vertexColors: true})); skyM.position.set(0, 1.2, -2.7); this.scene.add(skyM);
			k = new Kit({r: 1}); k.ball('#b9d3a0', [-0.7, 0.3, -2.45], [0.95, 0.5, 0.2]); k.ball('#a5c78b', [0.75, 0.24, -2.4], [1, 0.52, 0.2]); k.ball('#92b978', [0, 0.12, -2.3], [1.1, 0.48, 0.2]);
			k.tube('#7d6244', [[0.62, 0.35, -1.95], [0.52, 0.85, -1.9], [0.36, 1.15, -1.85], [0.1, 1.33, -1.8]], 0.03, {n: 16, seg: 7, k: 'wood'}); k.tube('#7d6244', [[0.5, 0.9, -1.9], [0.24, 0.98, -1.85], [0.02, 0.98, -1.8]], 0.016, {n: 12, seg: 6}); k.tube('#7d6244', [[-0.62, 1.55, -1.75], [-0.35, 1.38, -1.72], [-0.14, 1.32, -1.7]], 0.014, {n: 12, seg: 6}); this.add(k);
			k = new Kit(); k.add(new T.SphereGeometry(1, 7, 6), {c: '#ffffff', p: [0, 0.04, 0], s: [0.012, 0.045, 0.004], k: 'plain', r: 0.6});
			const leaves = [], along = (a, b, n) => { for (let i = 0; i < n; i++) { const t = i / n, s = i % 2 ? 1 : -1; leaves.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t + rnd(-0.04, 0.04), pick(['#7f9d5a', '#94ae6b', '#6a8a4a', '#a8bd84']), [rnd(-0.4, 0.4), rnd(-0.6, 0.6), s * rnd(0.6, 1.5) + 0.3], rnd(0.8, 1.35)]); } };
			along([0.5, 0.95, -1.88], [0.08, 1.34, -1.8], 46); along([0.5, 0.9, -1.88], [0, 0.98, -1.8], 40); along([-0.62, 1.55, -1.74], [-0.12, 1.3, -1.7], 40); along([0.58, 1.4, -1.8], [0.3, 1.5, -1.75], 22);
			this.leaves = this.tiles(k.geometry(), YF.stuff({double: true}), leaves);
			// ivory zellige behind the worktop
			k = new Kit({r: 0.16, k: 'glaze'}); k.slab('#ffffff', [0, 0, 0], [0.096, 0.096, 0.014], 0.006, {seg: 1});
			const z = []; for (let j = 0; j < 4; j++) for (let i = -27; i <= 27; i++) { const x = i * 0.1, y = 0.7 + j * 0.1; if (abs(x) > W + 0.05 || y < SILL - 0.06) z.push([x, y, WALL + 0.006, pick(['#fff8e8', '#fdf1da', '#f8ead0', '#fffaf0', '#f5e6c8']), [rnd(-0.03, 0.03), rnd(-0.03, 0.03), 0]]); }
			this.tiles(k.geometry(), YF.stuff({scale: 6}), z);
			// mint enamel cupboards
			k = new Kit({r: 0.24}); const mint = '#93ab9d', mint2 = '#83998c', Z = WALL + 0.22;
			for (let i = -5; i <= 5; i++) {
				const x = i * 0.5; if (i === 3) continue;
				k.slab(mint, [x, 0.34, Z], [0.49, 0.54, 0.4], 0.02); k.slab(mint2, [x, 0.34, Z + 0.203], [0.41, 0.46, 0.012], 0.006); k.slab(mint, [x, 0.34, Z + 0.208], [0.35, 0.4, 0.014], 0.012);
				k.ball('#d9a441', [x + (i % 2 ? 0.14 : -0.14), 0.47, Z + 0.232], 0.014, {r: 0.25, m: 0.7});
			}
			// the oven
			k.slab('#fff3da', [1.5, 0.34, Z], [0.49, 0.54, 0.42], 0.03); k.slab('#5b3a26', [1.5, 0.29, Z + 0.212], [0.34, 0.24, 0.012], 0.04, {r: 0.12}); k.slab('#f7a94a', [1.5, 0.27, Z + 0.216], [0.26, 0.12, 0.008], 0.03, {r: 0.5}); k.tube('#d9a441', [[1.34, 0.46, Z + 0.22], [1.36, 0.46, Z + 0.25], [1.5, 0.46, Z + 0.255], [1.64, 0.46, Z + 0.25], [1.66, 0.46, Z + 0.22]], 0.009, {m: 0.7, r: 0.25}); for (let i = 0; i < 4; i++) k.cyl('#e2703a', [1.35 + i * 0.1, 0.55, Z + 0.215], 0.018, 0.016, 0.02, {a: [1.57, 0, 0]});
			k.slab('#758b7f', [0, 0.04, Z - 0.02], [5.5, 0.08, 0.34], 0.01);
			k.slab('#fff6e4', [0, 0.638, Z + 0.012], [5.6, 0.05, 0.47], 0.02, {k: 'speck', r: 0.22}); this.add(k, {cast: false, scale: 4});
			// shelves and warm ceramics
			k = new Kit({r: 0.3}); const wood = {k: 'wood', r: 0.6};
			for (const s of [-1, 1]) { for (const y of [1.18, 1.46]) { k.slab('#d3965a', [s * 1.08, y, WALL + 0.12], [0.94, 0.03, 0.2], 0.01, wood); for (const e of [-0.36, 0.36]) k.slab('#c4864a', [s * 1.08 + e, y - 0.05, WALL + 0.07], [0.02, 0.08, 0.1], 0.006, wood); } }
			const jar = (x, y, c, h, l) => { k.cyl(c, [x, y + h / 2, WALL + 0.12], 0.052, 0.05, h, {k: 'speck', r: 0.25}); k.cyl(l || '#d3965a', [x, y + h + 0.012, WALL + 0.12], 0.045, 0.043, 0.026, wood); };
			const bowl = (x, y, c, n) => { for (let i = 0; i < n; i++) k.lathe(c, [x, y + i * 0.026, WALL + 0.12], [[0, 0], [0.04, 0], [0.075, 0.035], [0.085, 0.055], [0.078, 0.055], [0.06, 0.025], [0, 0.012]], {k: 'speck', r: 0.22}); };
			const plate = (x, y, c) => k.lathe(c, [x, y + 0.1, WALL + 0.05], [[0, 0], [0.06, 0], [0.1, 0.012], [0.1, 0.018], [0.055, 0.008], [0, 0.006]], {a: [1.4, 0, 0], k: 'speck', r: 0.2});
			jar(-1.42, 1.195, '#f6e4c6', 0.13); jar(-1.28, 1.195, '#e8a062', 0.1); bowl(-1.08, 1.195, '#fff6e6', 3); plate(-0.84, 1.195, '#f3c67a'); jar(-0.7, 1.195, '#9ed3c4', 0.12);
			bowl(-1.36, 1.475, '#e9b17a', 2); plate(-1.12, 1.475, '#fff6e6'); jar(-0.9, 1.475, '#fff1d8', 0.14, '#e2703a'); jar(-0.76, 1.475, '#f4d9a4', 0.09);
			jar(0.72, 1.195, '#fff1d8', 0.13, '#e2703a'); plate(0.92, 1.195, '#9ed3c4'); bowl(1.14, 1.195, '#f0b57c', 3); jar(1.32, 1.195, '#f6e4c6', 0.1); jar(1.46, 1.195, '#e8a062', 0.13);
			jar(0.78, 1.475, '#9ed3c4', 0.1); bowl(1.0, 1.475, '#fff6e6', 2); jar(1.2, 1.475, '#f4d9a4', 0.14); plate(1.4, 1.475, '#f0b57c');
			// on the worktop: a fruit bowl, wooden spoons, a kettle, herbs
			k.lathe('#fff3dc', [-0.86, 0.664, Z + 0.02], [[0, 0], [0.07, 0], [0.13, 0.05], [0.16, 0.09], [0.15, 0.09], [0.11, 0.045], [0, 0.02]], {k: 'speck', r: 0.2}); [['#f28b24', -0.05, 0.03], ['#d9322c', 0.05, 0.05], ['#f4c62a', 0, -0.05], ['#a9c443', 0.02, 0.0]].forEach(([c, x, d], i) => k.ball(c, [-0.86 + x, 0.755 + (i === 3 ? 0.06 : 0), Z + 0.02 + d], 0.055, {k: 'citrus', r: 0.4}));
			k.cyl('#e2703a', [-1.3, 0.735, Z], 0.065, 0.07, 0.15, {k: 'speck', r: 0.3}); for (let i = 0; i < 4; i++) { const a = -0.3 + i * 0.2; k.tube('#c98f55', [[-1.3 + a * 0.05, 0.75, Z], [-1.3 + a * 0.3, 0.95, Z + 0.01 * i]], 0.008, {n: 4, seg: 6, ...wood}); k.ball('#c98f55', [-1.3 + a * 0.33, 0.97, Z + 0.01 * i], [0.024, 0.036, 0.01], {a: [0, 0, -a], ...wood}); }
			k.lathe('#f3c14f', [0.92, 0.664, Z], [[0, 0], [0.1, 0], [0.11, 0.03], [0.095, 0.11], [0.05, 0.15], [0, 0.155]], {r: 0.18}); k.ball('#8a5a34', [0.92, 0.832, Z], 0.016); k.tube('#f3c14f', [[0.99, 0.72, Z + 0.02], [1.05, 0.76, Z + 0.03], [1.07, 0.81, Z + 0.03]], 0.014, {n: 8, r: 0.18}); k.tube('#8a5a34', [[0.84, 0.78, Z], [0.86, 0.88, Z], [0.98, 0.88, Z], [1.0, 0.78, Z]], 0.01, {n: 16, seg: 6, ...wood});
			for (const s of [-1, 1]) { k.cyl('#e08a52', [s * 0.33, SILL + 0.04, WALL + 0.05], 0.03, 0.042, 0.075, {r: 0.8}); k.many(12, (q, i, a, r) => q.ball(i % 2 ? '#7fae45' : '#5d8f34', [s * 0.33 + cos(a) * r * 0.045, SILL + 0.1 + 0.03 * (1 - r), WALL + 0.05 + sin(a) * r * 0.035], [0.02, 0.012, 0.015], {a: [a, a, 0.4], k: 'leaf'})); }
			this.add(k, {cast: false, scale: 5});
			// pendant lamps
			k = new Kit({r: 0.3}); for (const x of [-0.74, 0.74]) { k.lathe('#e2703a', [x, 1.68, -0.62], [[0.02, 0.13], [0.03, 0.12], [0.08, 0.07], [0.14, 0], [0.135, 0], [0.075, 0.06], [0.0, 0.1]], {r: 0.25}); k.tube('#8a5a34', [[x, 1.8, -0.62], [x, 2.6, -0.62]], 0.005, {n: 2, seg: 5}); } this.lamps = this.add(k, {double: true});
			k = new Kit(); for (const x of [-0.74, 0.74]) k.ball('#fff2c4', [x, 1.69, -0.62], 0.04); this.bulbs = this.add(k, {glow: '#ffd98a', glowBy: 1.3});
			// the orange rug
			k = new Kit({k: 'weave', r: 0.96}); const ring = (r0, r1, y, c) => k.lathe(c, [0, 0, 0], [[r1, 0], [r1, y - 0.004], [r1 - 0.006, y], [r0, y]], {seg: 56});
			ring(0, 0.24, 0.0135, '#f3a24b'); ring(0.24, 0.3, 0.013, '#fff0d2'); ring(0.3, 0.44, 0.0125, '#ec8636'); ring(0.44, 0.49, 0.012, '#fbd58c'); ring(0.49, 0.6, 0.0115, '#e8772e'); this.rug = this.add(k, {scale: 1, bump: 0.0008}); this.rug.position.z = 0.03;
			k = new Kit({k: 'weave', r: 1}); k.add(new T.BoxGeometry(0.012, 0.008, 0.05), {c: '#ffffff'}); this.tiles(k.geometry(), YF.stuff({}), Array.from({length: 84}, (_, i) => { const a = i * TAU / 84; return [cos(a) * 0.62, 0.004, 0.03 + sin(a) * 0.62, '#fbe3b4', Math.PI / 2 - a + rnd(-0.14, 0.14)]; }));
			// soft dark under his shoes and under the cupboards: painted, so every device has it
			const sp = document.createElement('canvas'); sp.width = sp.height = 64; const g = sp.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 32); gr.addColorStop(0, 'rgba(96,44,14,.62)'); gr.addColorStop(0.5, 'rgba(96,44,14,.26)'); gr.addColorStop(1, 'rgba(96,44,14,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
			this.softTex = new T.CanvasTexture(sp); this.softTex.colorSpace = T.SRGBColorSpace;
			this.soft = (x, y, z, w, d, o) => { const m = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({map: this.softTex, transparent: true, depthWrite: false, opacity: o || 1, toneMapped: false})); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.scale.set(w, d, 1); m.renderOrder = 1; this.scene.add(m); return m; };
			this.feet = [this.soft(-0.066, 0.0155, 0.05, 0.17, 0.26, 1), this.soft(0.066, 0.0155, 0.05, 0.17, 0.26, 1)]; this.feet.push(this.soft(0, 0.015, 0.02, 0.52, 0.42, 0.55)); this.soft(0, 0.002, Z + 0.24, 6.4, 0.34, 0.7);
			this.trayTable(); this.sunShafts();
		}
		trayTable() { // a round stool with a polished tray: the small surface that really mirrors the room
			const g = this.table = new T.Group(), k = new Kit({r: 0.5});
			k.cyl('#d3965a', [0, 0.4, 0], 0.15, 0.155, 0.035, {k: 'wood', seg: 40}); for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + 0.5; k.tube('#c4864a', [[cos(a) * 0.09, 0.39, sin(a) * 0.09], [cos(a) * 0.13, 0.01, sin(a) * 0.13]], 0.016, {n: 4, k: 'wood'}); }
			k.lathe('#e9c07a', [0, 0.42, 0], [[0.128, 0.004], [0.136, 0.003], [0.15, 0.02], [0.153, 0.021], [0.142, 0], [0, 0]], {m: 0.75, r: 0.2, seg: 48}); const m = k.mesh({}); m.receiveShadow = true; g.add(m);
			this.trayU = {uTex: {value: null}, uMat: {value: new T.Matrix4()}, uOn: {value: 0}};
			const mat = new T.MeshStandardMaterial({color: '#f1d6a4', metalness: 0.9, roughness: 0.16});
			mat.onBeforeCompile = (s) => {
				Object.assign(s.uniforms, this.trayU);
				s.vertexShader = 'uniform mat4 uMat; varying vec4 vR;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvR=uMat*modelMatrix*vec4(position,1.);');
				s.fragmentShader = 'uniform sampler2D uTex; uniform float uOn; varying vec4 vR;\n' + s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\nif(uOn>.5&&vR.w>0.){vec3 r=texture2D(uTex,vR.xy/vR.w).rgb;gl_FragColor.rgb=mix(gl_FragColor.rgb,r*vec3(1.,.93,.78),.72);}');
			};
			this.tray = new T.Mesh(new T.CircleGeometry(0.132, 48).rotateX(-Math.PI / 2), mat); this.tray.position.y = 0.4245; this.tray.receiveShadow = true; g.add(this.tray);
			g.position.set(0.52, 0, 0.02); this.scene.add(g); this.tableShade = this.soft(0.52, 0.016, 0.02, 0.42, 0.4, 0.8);
			this.trayTop = new T.Vector3();
		}
		sunShafts() { // light through the arch: thin slices of a slanted volume, drawn softly on top of each other
			const pos = [], uv = [], idx = [], n = 7;
			for (let i = 0; i < n; i++) { const x = -0.36 + i * 0.12, h = 1.06 + Math.sqrt(max(0, 0.18 - x * x)), b = pos.length / 3; pos.push(x - 0.07, h, WALL + 0.02, x + 0.07, h, WALL + 0.02, x + 0.62, 0.02, -0.12 + i * 0.03, x + 0.34, 0.02, -0.12 + i * 0.03); uv.push(0, 1, 1, 1, 1, 0, 0, 0); idx.push(b, b + 2, b + 1, b, b + 3, b + 2); }
			const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
			this.shafts = new T.Mesh(g, new T.ShaderMaterial({transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, toneMapped: false, uniforms: {uT: {value: 0}, uMove: {value: 1}},
				vertexShader: 'varying vec2 u;varying vec3 w;void main(){u=uv;w=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
				fragmentShader: 'uniform float uT,uMove;varying vec2 u;varying vec3 w;float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}void main(){float e=sin(u.x*3.1416);e*=e;float d=.62+.38*uMove*n(w.xy*vec2(5.,3.)+uT*vec2(.05,-.12));vec2 g=w.xy*60.+vec2(uT*.3,-uT*.6);float m=step(.984,h(floor(g)))*smoothstep(.3,.08,length(fract(g)-.5))*uMove;float a=e*(.115*d+m*.12)*smoothstep(0.,.35,u.y)*mix(.55,1.,u.y);gl_FragColor=vec4(vec3(1.,.86,.56)*a,1.);}'}));
			this.shafts.renderOrder = 2; this.scene.add(this.shafts);
		}

		/* ---------- dressing room and little theatre slide in around him ---------- */
		curtain(c, c2) {
			const g = new T.PlaneGeometry(1.5, 2.5, 90, 1), P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, 0.05 * sin(P.getX(i) * 34) + 0.018 * sin(P.getX(i) * 81)); g.computeVertexNormals();
			const k = new Kit({r: 0.92, k: 'weave'}); k.add(g, {c, f: c2}); k.slab(c2, [0, -1.2, 0.02], [1.5, 0.05, 0.13], 0.02); return k.mesh({double: true, scale: 0.4});
		}
		makeSet(name) {
			const g = new T.Group(); g.userData.sides = [];
			const [c, c2] = name === 'dress' ? ['#f2b36a', '#fff1d6'] : ['#d94f33', '#f6c667'];
			for (const s of [-1, 1]) { const m = this.curtain(c, c2); m.position.set(s * 1.28, 1.25, -0.6); m.receiveShadow = true; m.castShadow = false; g.add(m); g.userData.sides.push([m, s, s * 1.28]); }
			const k = new Kit({r: 0.4});
			if (name === 'dress') { // a rail with little clothes
				for (const s of [-1, 1]) { k.tube('#d9a441', [[s * 0.74, 0.02, -0.5], [s * 0.74, 1.0, -0.5]], 0.012, {m: 0.6, r: 0.3, n: 2}); k.tube('#d9a441', [[s * 1.3, 0.02, -0.5], [s * 1.3, 1.0, -0.5]], 0.012, {m: 0.6, r: 0.3, n: 2}); k.tube('#d9a441', [[s * 0.72, 1.0, -0.5], [s * 1.32, 1.0, -0.5]], 0.012, {m: 0.6, r: 0.3, n: 2}); [['#8fc9df', 0.84], ['#f3a24b', 0.97], ['#fff3dc', 1.1], ['#79b79f', 1.22]].forEach(([col, x], i) => { const h = 0.34 + 0.05 * (i % 2); k.slab(col, [s * x, 0.94 - h / 2, -0.5], [0.06, h, 0.2], 0.028, {k: 'weave', r: 0.9}); k.ring('#d9a441', [s * x, 0.975, -0.5], 0.022, 0.004, {seg: 6, m: 0.6}); }); }
			} else { // bunting and a low stage edge with footlights
				const cols = ['#f3a24b', '#93d1bc', '#fff1d6', '#e2703a']; for (let i = 0; i <= 18; i++) { const x = -1.35 + i * 0.15, y = 1.62 - 0.16 * (1 - (x / 1.35) ** 2); k.plate(cols[i % 4], [x, y, -0.66], [[-0.055, 0], [0.055, 0], [0, -0.12]], 0.008, {k: 'weave', r: 0.9}); } k.tube('#fff1d6', Array.from({length: 10}, (_, i) => { const x = -1.4 + i * 0.311; return [x, 1.625 - 0.16 * (1 - (x / 1.4) ** 2), -0.665]; }), 0.006, {n: 30, seg: 5});
			}
			const m = k.mesh({}); m.receiveShadow = true; g.add(m); g.userData.prop = m; g.visible = false; this.scene.add(g); return (this.sets[name] = g);
		}
		stage(name) { this.set = name; if (name !== 'kitchen' && !this.sets[name]) this.makeSet(name); }

		/* ---------- little flying things, pooled per shape ---------- */
		shape(name) {
			const k = new Kit({r: 0.5}), s = new T.Shape();
			if (name === 'heart') { s.moveTo(0, -0.9); s.bezierCurveTo(-1.5, 0.1, -0.9, 1.1, 0, 0.45); s.bezierCurveTo(0.9, 1.1, 1.5, 0.1, 0, -0.9); k.plate('#ffffff', [0, 0, 0], s, 0.5, {bevel: 0.18, r: 0.25}); }
			else if (name === 'star') { k.plate('#ffffff', [0, 0, 0], Array.from({length: 10}, (_, i) => { const a = i * TAU / 10 + TAU / 4, r = i % 2 ? 0.45 : 1; return [cos(a) * r, sin(a) * r]; }), 0.4, {bevel: 0.13, r: 0.25}); }
			else if (name === 'note') { k.ball('#ffffff', [-0.3, -0.7, 0], [0.38, 0.28, 0.2], {a: [0, 0, 0.3]}); k.slab('#ffffff', [0.02, 0.05, 0], [0.12, 1.5, 0.12], 0.05); k.ball('#ffffff', [0.28, 0.62, 0], [0.34, 0.14, 0.1], {a: [0, 0, -0.6]}); }
			else if (name === 'leaf') k.ball('#ffffff', [0, 0, 0], [1, 0.14, 0.5], {k: 'leaf'});
			else if (name === 'drop') k.lathe('#ffffff', [0, 0, 0], [[0, -0.7], [0.4, -0.55], [0.5, -0.2], [0.25, 0.4], [0, 1]], {r: 0.08});
			else if (name === 'zed') k.plate('#ffffff', [0, 0, 0], [[-0.6, 0.8], [0.6, 0.8], [0.6, 0.5], [-0.15, -0.5], [0.6, -0.5], [0.6, -0.8], [-0.6, -0.8], [-0.6, -0.5], [0.15, 0.5], [-0.6, 0.5]], 0.35, {});
			else if (name === 'bubble') k.ball('#ffffff', [0, 0, 0], 1, {r: 0.05});
			else k.box('#ffffff', [0, 0, 0], [0.8, 0.6, 0.5], {round: 0.35, k: 'crumb', r: 0.85});
			return k.geometry();
		}
		pool(name) {
			let b = this.bits[name];
			if (!b) {
				const mat = YF.stuff(name === 'bubble' ? {clear: 0.42} : {}), m = new T.InstancedMesh(this.shape(name), mat, 48); m.frustumCulled = false; m.count = 0; m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.setColorAt(0, c1.set('#fff')); this.scene.add(m); b = this.bits[name] = {m, list: []};
			}
			return b;
		}
		// o: {n, at, spread, vel [x, y, z], push, g gravity, size, life, colors}
		burst(name, o) {
			const b = this.pool(name), n = this.calm ? Math.ceil(o.n / 3) : o.n;
			for (let i = 0; i < n && b.list.length < 48; i++) { const s = o.spread || 0.02, p = o.push || 0.2; b.list.push({x: o.at.x + rnd(-s, s), y: o.at.y + rnd(-s, s), z: o.at.z + rnd(-s, s) * 0.6, vx: o.vel[0] + rnd(-p, p), vy: o.vel[1] + rnd(-p, p) * 0.6, vz: o.vel[2] + rnd(-p, p) * 0.4, g: o.g === undefined ? -2.4 : o.g, s: o.size * rnd(0.7, 1.25), t: 0, life: o.life * rnd(0.8, 1.2), a: rnd(0, 6), va: rnd(-4, 4), face: ['heart', 'star', 'note', 'zed'].includes(name), c: (o.colors || ['#ffffff'])[i % (o.colors || [1]).length], floor: o.floor !== false}); }
		}
		fly(dt) {
			for (const k in this.bits) {
				const {m, list} = this.bits[k]; if (!list.length) { if (m.count) { m.count = 0; } continue; }
				for (let i = list.length - 1; i >= 0; i--) { const p = list[i]; p.t += dt; if (p.t > p.life) { list[i] = list[list.length - 1]; list.pop(); continue; } p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.floor && p.y < 0.02 && p.vy < 0) { p.y = 0.02; p.vy *= -0.25; p.vx *= 0.5; p.vz *= 0.5; p.va *= 0.4; } p.a += p.va * dt; }
				list.forEach((p, i) => { const s = p.s * min(1, p.t * 9) * min(1, (p.life - p.t) * 5); q1.setFromEuler(p.face ? new T.Euler(0, 0.5 * sin(p.a), 0.25 * sin(p.a * 0.7)) : new T.Euler(p.a, p.a * 0.7, p.a * 0.4)); m.setMatrixAt(i, m4.compose(v1.set(p.x, p.y, p.z), q1, v2.setScalar(max(s, 1e-5)))); m.setColorAt(i, c1.set(p.c)); });
				m.count = list.length; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true;
			}
		}

		/* ---------- glow for magic things only. Drawn on a sheet that stands BEHIND him, so it can never touch his skin ---------- */
		glow(o, color, size) { // the object keeps its own look; on lighter tiers it carries a tinted halo instead
			const h = new T.Sprite(new T.SpriteMaterial({map: this.haloTex || (this.haloTex = this.halo()), color, blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.8, toneMapped: false})); h.scale.setScalar(size); o.add(h);
			o.userData.halo = h; o.traverse((m) => m.isMesh && m.layers.enable(1)); this.glows.add(o); return o;
		}
		unglow(o) { this.glows.delete(o); if (o.userData.halo) { o.userData.halo.removeFromParent(); o.userData.halo.material.dispose(); o.userData.halo = null; } }
		halo() { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,.75)'); g.addColorStop(0.35, 'rgba(255,255,255,.22)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); }
		bloom() {
			const on = this.q.glow && this.glows.size > 0;
			for (const o of this.glows) if (o.userData.halo) o.userData.halo.visible = !on;
			if (this.sheet) this.sheet.visible = false;
			if (!on) return;
			if (!this.sheet) {
				const rt = () => new T.WebGLRenderTarget(256, 256, {type: T.HalfFloatType}); this.rtA = rt(); this.rtB = rt();
				const vs = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
				this.blurM = new T.ShaderMaterial({uniforms: {t: {value: null}, d: {value: new T.Vector2()}}, vertexShader: vs, fragmentShader: 'uniform sampler2D t;uniform vec2 d;varying vec2 u;void main(){vec3 c=vec3(0.);float s=0.;for(int i=-6;i<=6;i++){float w=exp(-float(i*i)/14.);c+=texture2D(t,u+d*float(i)).rgb*w;s+=w;}gl_FragColor=vec4(c/s,1.);}', depthTest: false});
				this.quad = new T.Mesh(new T.PlaneGeometry(2, 2), this.blurM); this.quad.frustumCulled = false; this.qs = new T.Scene(); this.qs.add(this.quad); this.qc = new T.Camera();
				this.sheet = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({uniforms: {t: {value: this.rtA.texture}}, vertexShader: 'varying vec4 c;void main(){gl_Position=c=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform sampler2D t;varying vec4 c;void main(){gl_FragColor=vec4(texture2D(t,c.xy/c.w*.5+.5).rgb*1.5,1.);}', transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false})); this.sheet.scale.set(9, 6, 1); this.sheet.position.set(0, 0.8, -0.16); this.sheet.renderOrder = 4; this.scene.add(this.sheet);
			}
			const r = this.r, c = this.cam, bg = r.getClearColor(c1).getHex(), shadow = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; this.sheet.visible = false;
			c.layers.set(1); r.setClearColor(0, 1); r.setRenderTarget(this.rtA); r.clear(); const env = this.scene.background; r.render(this.scene, c); c.layers.set(0); this.scene.background = env;
			for (const [a, b, x, y] of [[this.rtA, this.rtB, 1 / 200, 0], [this.rtB, this.rtA, 0, 1 / 200]]) { this.blurM.uniforms.t.value = a.texture; this.blurM.uniforms.d.value.set(x, y); r.setRenderTarget(b); r.render(this.qs, this.qc); }
			r.setRenderTarget(null); r.setClearColor(bg, 1); r.shadowMap.autoUpdate = shadow; this.sheet.visible = true;
		}
		reflect() { // the tray: the room seen from below its own surface, cut off at the surface, small and every other frame
			const M = this.mirror, y = this.trayTop.y, c = this.cam, k = M.cam;
			k.fov = c.fov; k.aspect = c.aspect; k.near = c.near; k.far = c.far; k.position.set(c.position.x, 2 * y - c.position.y, c.position.z); k.up.set(0, 1, 0);
			c.getWorldDirection(v1); k.lookAt(k.position.x + v1.x, k.position.y - v1.y, k.position.z + v1.z); k.updateMatrixWorld(); k.projectionMatrix.copy(c.projectionMatrix);
			// the main camera is shifted for the buttons; the mirror needs that shift the other way up
			k.projectionMatrix.elements[9] = -c.projectionMatrix.elements[9]; k.projectionMatrixInverse.copy(k.projectionMatrix).invert();
			M.m.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(k.projectionMatrix).multiply(k.matrixWorldInverse);
			const p = this.plane || (this.plane = [new T.Plane(new T.Vector3(0, 1, 0), 0)]); p[0].constant = -y - 0.001;
			const r = this.r, au = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.clippingPlanes = p; this.tray.visible = false; if (this.sheet) this.sheet.visible = false; this.shafts.visible = false;
			r.setRenderTarget(M.rt); r.clear(); r.render(this.scene, k); r.setRenderTarget(null); r.clippingPlanes = []; this.tray.visible = true; this.shafts.visible = this.q.shafts > 0; r.shadowMap.autoUpdate = au;
		}

		/* ---------- camera: always in front of him, he is always in the middle ---------- */
		frameUp(dt) {
			const n = this.now, w = this.want, k = this.snap ? 1e3 : this.calm ? 9 : 3.4; this.snap = false;
			n.close = damp(n.close, w.close, k, dt); n.hat = damp(n.hat, w.hat, k, dt); n.jump = damp(n.jump || 0, w.jump, k, dt);
			const s = this.safe, sh = max(120, this.h - s.top - s.bottom), sw = max(120, this.w - 2 * max(s.left, s.right));
			const full = max(1.17 + n.hat + n.jump * 0.16, 0.8 * sh / sw), face = max(0.42 + n.hat * 0.8, 0.3 * sh / sw), e = n.close * n.close * (3 - 2 * n.close);
			n.work = damp(n.work || 0, w.work || 0, k, dt); const o = n.work * n.work * (3 - 2 * n.work) * (1 - e), top = 1.13 + n.hat, desk = max(top - 0.44, 0.56 * sh / sw); // at the worktop: from his hands to his hair
			const H = Math.exp((Math.log(full) * (1 - e) + Math.log(face) * e) * (1 - o) + Math.log(desk) * o), y = ((-0.055 + full / 2) * (1 - e) + (0.875 + n.hat * 0.36 - (face - 0.42) * 0.1) * e) * (1 - o) + (top + 0.44) / 2 * o;
			const view = H * this.h / sh, d = view / 2 / TAN, tilt = 0.1 * (1 - e) + 0.012 * e, c = this.cam;
			c.aspect = this.w / this.h; c.position.set(0, y + d * tilt, d); v2.set(0, y, 0); let mid = 0.5;
			// at the worktop the camera stands level with his eyes, so his face is never seen from above; the lens is shifted to show the worktop below him
			n.down = damp(n.down || 0, w.desk ? 1 : 0, k, dt); if (n.down > 0.002) { const q = w.desk || this.lastDesk, D = n.desk || (n.desk = {...q}); this.lastDesk = q; for (const i in q) D[i] = n.down < 0.02 ? q[i] : damp(D[i], q[i], k, dt); const E = n.down * n.down * (3 - 2 * n.down), V2 = max(D.high + n.hat, D.wide * sh / sw) * this.h / sh, d2 = V2 / 2 / TAN; c.position.lerp(v1.set(0, D.y + d2 * D.tilt, d2), E); v2.lerp(v1.set(0, D.y, 0), E); mid += (D.eye + n.hat * 0.6 - 0.5) * E; }
			c.lookAt(v2); c.setViewOffset(this.w, this.h, 0, this.h / 2 - (s.top + sh * mid), this.w, this.h); c.updateMatrixWorld();
			this.visW = view * c.aspect; // metres across at his depth
			const tx = Math.min(0.62, Math.max(0.36, view / this.h * sw / 2 - 0.13)); this.table.position.x = tx; this.table.visible = e < 0.6 && o < 0.3 && n.down < 0.3; this.tableShade.position.x = tx; this.tableShade.visible = this.table.visible; this.trayTop.set(tx, 0.4245, 0.02);
		}
		update(dt, fares) {
			this.t += dt; this.frame++; this.frameUp(dt); this.fly(dt);
			this.shafts.material.uniforms.uT.value = this.t; if (!this.calm) this.leaves.rotation.z = 0.012 * sin(this.t * 0.8);
			for (const n of ['dress', 'show']) { const on = this.set === n; this.setK[n] = damp(this.setK[n], on ? 1 : 0, 5, dt); const g = this.sets[n]; if (!g) continue; const k = this.setK[n]; g.visible = k > 0.01; for (const [m, s, x] of g.userData.sides) m.position.x = x + s * (1 - k) * 1.9; g.userData.prop.position.y = (1 - k) * (n === 'show' ? 1.3 : -1.4); }
			if (fares) { const lift = fares.node('Hips').position.y - 0.465; for (const f of this.feet) f.material.opacity = (f === this.feet[2] ? 0.55 : 1) * T.MathUtils.clamp(1 - max(0, lift) * 9, 0.15, 1); }
		}
		render() {
			if (this.lost) return;
			if (this.mirror && this.table.visible && this.frame % this.q.every === 0) this.reflect();
			this.bloom(); this.r.render(this.scene, this.cam);
		}
		// a 3D picture of a thing, for buttons and the album
		shoot(obj, size, o) {
			o = o || {}; const S = this.shot || (this.shot = (() => { const s = new T.Scene(), l = new T.DirectionalLight('#fff4e4', 2.4), c = new T.PerspectiveCamera(16, 1, 0.1, 60); l.position.set(-3, 4, 4); s.add(l, new T.HemisphereLight('#ffffff', '#ffdcb8', 1.5)); s.environment = this.env; s.environmentIntensity = 0.5; return {s, c}; })());
			if (!S.rt || S.rt.width !== size) { if (S.rt) S.rt.dispose(); S.rt = new T.WebGLRenderTarget(size, size, {samples: 4, colorSpace: T.NoColorSpace}); }
			const keep = obj.parent, vis = obj.visible; obj.visible = true; S.s.add(obj); obj.updateMatrixWorld(true);
			const b = new T.Box3().setFromObject(obj, true), cen = b.getCenter(new T.Vector3()), dim = b.getSize(new T.Vector3()), R = max(dim.x, dim.y, dim.z * 0.8) / 2 * (o.zoom || 1.12), d = R / Math.tan(8 * Math.PI / 180) + dim.z / 2, up = o.up === undefined ? 0.22 : o.up;
			S.c.position.set(cen.x + d * (o.side || 0), cen.y + d * up, cen.z + d); S.c.lookAt(cen); S.c.near = d * 0.2; S.c.far = d * 3; S.c.updateProjectionMatrix();
			const r = this.r, bg = r.getClearColor(c1).getHex(); r.setClearColor(0, 0); r.setRenderTarget(S.rt); r.clear(); r.render(S.s, S.c); const px = new Uint8Array(size * size * 4); r.readRenderTargetPixels(S.rt, 0, 0, size, size, px); r.setRenderTarget(null); r.setClearColor(bg, 1);
			S.s.remove(obj); if (keep) keep.add(obj); obj.visible = vis;
			const cv = document.createElement('canvas'); cv.width = cv.height = size; const x = cv.getContext('2d'), im = x.createImageData(size, size), lut = Room.lut || (Room.lut = Uint8ClampedArray.from({length: 256}, (_, i) => { const v = i / 255; return 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055); }));
			for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) { const a = ((size - 1 - j) * size + i) * 4, e = (j * size + i) * 4, al = px[a + 3] / 255 || 1; for (let q = 0; q < 3; q++) im.data[e + q] = lut[min(255, Math.round(px[a + q] / al))]; im.data[e + 3] = px[a + 3]; }
			x.putImageData(im, 0, 0); return cv.toDataURL();
		}
		project(p, out) { out.copy(p).project(this.cam); return out.set((out.x * 0.5 + 0.5) * this.w, (0.5 - out.y * 0.5) * this.h, out.z); }
		// where a screen point is in the room, on the upright plane at depth z
		unproject(x, y, z, out) { out.set(x / this.w * 2 - 1, 1 - y / this.h * 2, 0.5).unproject(this.cam).sub(this.cam.position); return out.multiplyScalar((z - this.cam.position.z) / out.z).add(this.cam.position); }
		dispose() { const seen = new Set(); this.scene.traverse((o) => { for (const x of [o.geometry, o.material]) if (x && !seen.has(x)) { seen.add(x); x.dispose(); } if (o.isInstancedMesh) o.dispose(); }); for (const t of [this.rtA, this.rtB, this.mirror && this.mirror.rt, this.shot && this.shot.rt, this.env, this.softTex, this.haloTex, this.key.shadow.map]) if (t) t.dispose(); this.r.dispose(); }
	}
	YF.Room = Room; YF.TIERS = TIERS;
})();
