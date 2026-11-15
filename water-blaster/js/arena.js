/* Water Blaster Arena: the 3D arena (a toy pool-deck diorama, or a beach with a lagoon).
     const A = WB.Arena.build(stage, L, theme)   builds everything in stage.world, returns the parts the game moves:
       A.decks[slot]   {joy, knob, btn, cap, tank (arc ring material), mark, ready}   the controls on each player's deck
       A.umbrellas     [{...u, canopy}]   canopies fade when someone stands under them
       A.taps          [{...t, spot, stream, body}]
       A.pads          [{...p, column}]   splash pads with a fountain
       A.update(dt, t)                    water ripples, bobbing toys and boats
   Ground units (layout.js) map to the world as X = (x - W/2) / 100, Z = (y - H/2) / 100, Y = height / 100. */
(function () {
	'use strict';
	const WB = (window.WB = window.WB || {});
	const K = window.Kit3D;
	const T = window.THREE;
	const M = K.mat;
	const INK = '#163552';
	const U = 100;

	// ground units -> world
	WB.wx = (x) => (x - WB.W0) / U;
	WB.wz = (y) => (y - WB.H0) / U;
	WB.gx = (X) => X * U + WB.W0;
	WB.gz = (Z) => Z * U + WB.H0;

	function mk(geo, m, o = {}) {
		if (o.ink && o.scale) {
			const s = typeof o.scale === 'number' ? o.scale : (o.scale[0] + o.scale[1] + o.scale[2]) / 3;
			o = {...o, ink: o.ink / s};
		}

		return K.mesh(geo, m, o);
	}

	/* ---------- a ring that fills like a clock (the water left in a blaster) ---------- */
	function arcMat(color = '#3ec5ff') {
		return new T.ShaderMaterial({
			uniforms: {frac: {value: 1}, col: {value: new T.Color(color)}, rot: {value: 0}, alpha: {value: 1}},
			vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
			fragmentShader: `uniform float frac, rot, alpha; uniform vec3 col; varying vec2 vUv;
				void main(){
					vec2 p = vUv * 2.0 - 1.0;
					float r = length(p);
					if (r > 1.0 || r < 0.74) discard;
					float a = mod(atan(p.x, p.y) + rot + 6.2831853, 6.2831853) / 6.2831853;
					float ink = smoothstep(0.74, 0.79, r) * (1.0 - smoothstep(0.95, 1.0, r));
					vec3 c = a < frac ? col : vec3(0.84, 0.93, 0.97);
					c = mix(vec3(0.086, 0.208, 0.322), c, ink);
					gl_FragColor = vec4(c, alpha);
				}`,
			transparent: true, depthWrite: false, toneMapped: false
		});
	}
	WB.arcMat = arcMat;

	/* ---------- the pool water: soft caustics, a darker deep middle, a foamy edge ---------- */
	function waterMat(beach, rx, ry) {
		return new T.ShaderMaterial({
			uniforms: {
				time: {value: 0}, size: {value: new T.Vector2(rx, ry)},
				shallow: {value: new T.Color(beach ? '#7fe6ff' : '#6fe0ff')}, deep: {value: new T.Color(beach ? '#1594d8' : '#1488d0')}
			},
			vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
			fragmentShader: `uniform float time; uniform vec2 size; uniform vec3 shallow, deep; varying vec2 vUv;
				float caus(vec2 p) {
					vec2 i = p; float c = 1.0; float inten = 0.005;
					for (int n = 0; n < 4; n++) {
						float t = time * 0.55 * (1.0 - (3.5 / float(n + 1)));
						i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x));
						c += 1.0 / length(vec2(p.x / (sin(i.x + t) / inten), p.y / (cos(i.y + t) / inten)));
					}
					c /= 4.0; c = 1.17 - pow(c, 1.4);
					return clamp(pow(abs(c), 8.0), 0.0, 1.0);
				}
				void main(){
					vec2 q = vUv - 0.5;
					float d = length(q * 2.0);
					vec2 p = q * size * 2.2;
					float c = caus(p * 1.3 + 20.0);
					vec3 col = mix(shallow, deep, smoothstep(0.1, 1.0, d) * 0.75 + 0.15);
					col += vec3(0.85, 0.97, 1.0) * c * 0.55;
					float glint = pow(max(0.0, sin(p.x * 6.0 + time * 1.7) * sin(p.y * 7.0 - time * 1.3)), 24.0);
					col += glint * 0.8;
					float foam = smoothstep(0.9, 0.99, d);
					col = mix(col, vec3(0.95, 1.0, 1.0), foam * 0.85);
					gl_FragColor = vec4(col, 0.72 + foam * 0.25 + c * 0.1);
				}`,
			transparent: true, depthWrite: false
		});
	}

	/* ---------- textures ---------- */
	let PLANKS = null;
	function plankTex() {
		if (PLANKS) return PLANKS;
		return (PLANKS = K.canvasTex(256, 256, (c) => {
			c.fillStyle = '#d9a066';
			c.fillRect(0, 0, 256, 256);
			for (let i = 0; i < 8; i++) {
				c.fillStyle = i % 2 ? '#d29a5f' : '#dda76e';
				c.fillRect(0, i * 32 + 2, 256, 28);
				c.fillStyle = 'rgba(138,90,51,.55)';
				c.fillRect(0, i * 32, 256, 3);
				for (let k = 0; k < 3; k++) {
					c.beginPath();
					c.arc(((i * 53 + k * 97) % 240) + 8, i * 32 + 16, 2.2, 0, Math.PI * 2);
					c.fill();
				}
			}
		}));
	}

	function towelTex(color) {
		return K.canvasTex(256, 256, (c) => {
			c.fillStyle = '#ffffff';
			c.fillRect(0, 0, 256, 256);
			c.fillStyle = color;
			for (let x = 0; x < 256; x += 64) c.fillRect(x, 0, 32, 256);
			c.fillStyle = 'rgba(255,255,255,.18)';
			c.fillRect(0, 0, 256, 256);
		}, {shared: false});
	}

	// a quarter disc on a corner (thetas chosen so it points into the arena)
	function quarterStart(c) {
		if (c.sx > 0 && c.sy > 0) return 0;
		if (c.sx > 0) return Math.PI / 2;
		if (c.sy < 0) return Math.PI;

		return Math.PI * 1.5;
	}

	function arcTube(r, th0, h, radius, color) {
		const pts = [];
		for (let i = 0; i <= 12; i++) {
			const a = th0 + (i / 12) * (Math.PI / 2);
			pts.push(new T.Vector3(Math.sin(a) * r, h, Math.cos(a) * r));
		}

		return K.mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 32, radius, 10), M.toy(color, {rough: 0.35, coat: 0.7}));
	}

	// a striped geometry (umbrellas, beach balls): every other face in a second colour
	function stripes(geo, a, b, n = 8, axis = 'xz') {
		const g = geo.index ? geo.toNonIndexed() : geo;
		const pos = g.attributes.position;
		const cols = new Float32Array(pos.count * 3);
		const A = new T.Color(a);
		const B = new T.Color(b);
		for (let i = 0; i < pos.count; i += 3) {
			let x = 0;
			let z = 0;
			for (let k = 0; k < 3; k++) {
				x += pos.getX(i + k);
				z += axis === 'xz' ? pos.getZ(i + k) : pos.getY(i + k);
			}
			const s = Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * n) % 2 ? A : B;
			for (let k = 0; k < 3; k++) cols.set([s.r, s.g, s.b], (i + k) * 3);
		}
		g.setAttribute('color', new T.BufferAttribute(cols, 3));

		return g;
	}

	function vcMat(opts = {}) {
		const m = new T.MeshPhysicalMaterial({vertexColors: true, roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.3, ...opts});

		return m;
	}

	/* ---------- the build ---------- */
	function build(stage, L, theme) {
		const beach = theme === 'beach';
		WB.W0 = L.W / 2;
		WB.H0 = L.H / 2;
		const W = L.W / U;
		const H = L.H / U;
		const root = new T.Group();
		stage.world.add(root);
		const A0 = {decks: [], umbrellas: [], taps: [], pads: [], bobbers: [], palms: [], boats: []};
		const put = (o, x, y, h = 0) => {
			o.position.set(WB.wx(x), h, WB.wz(y));
			root.add(o);

			return o;
		};
		stage.scene.background = new T.Color(beach ? '#bfeeff' : '#bfe6f5');
		stage.hemi.color.set(beach ? '#e8f8ff' : '#e3f6ff');
		stage.hemi.groundColor.set(beach ? '#c9a46a' : '#8fb8c8');

		/* the floor: the painted arena, and the world around it */
		const floorTex = new T.CanvasTexture(WB.Art.groundCanvas(L, theme, Math.min(1.6, 3600 / L.W)));
		floorTex.colorSpace = T.SRGBColorSpace;
		floorTex.anisotropy = 8;
		const floor = new T.Mesh(new T.PlaneGeometry(W, H), new T.MeshStandardMaterial({map: floorTex, roughness: beach ? 0.95 : 0.6, metalness: 0}));
		floor.rotation.x = -Math.PI / 2;
		floor.receiveShadow = true;
		root.add(floor);
		const outsideTex = K.canvasTex(256, 256, (c) => {
			if (beach) {
				c.fillStyle = '#f3d08f';
				c.fillRect(0, 0, 256, 256);
				for (let i = 0; i < 60; i++) {
					c.fillStyle = i % 2 ? 'rgba(255,248,220,.5)' : 'rgba(200,150,80,.35)';
					c.beginPath();
					c.arc((i * 73) % 256, (i * 131) % 256, 1.5 + (i % 3), 0, Math.PI * 2);
					c.fill();
				}
			} else {
				for (let y = 0; y < 4; y++) {
					for (let x = 0; x < 4; x++) {
						c.fillStyle = (x + y) % 2 ? '#c4e3ee' : '#d3ecf4';
						c.fillRect(x * 64, y * 64, 64, 64);
					}
				}
				c.strokeStyle = 'rgba(110,160,185,.4)';
				c.lineWidth = 2;
				for (let k = 0; k <= 256; k += 64) {
					c.beginPath();
					c.moveTo(k, 0);
					c.lineTo(k, 256);
					c.moveTo(0, k);
					c.lineTo(256, k);
					c.stroke();
				}
			}
		}, {shared: false});
		outsideTex.wrapS = outsideTex.wrapT = T.RepeatWrapping;
		outsideTex.repeat.set(60 / 2.56, 60 / 2.56);
		const outside = new T.Mesh(new T.PlaneGeometry(60, 60), new T.MeshStandardMaterial({map: outsideTex, roughness: 0.9}));
		outside.rotation.x = -Math.PI / 2;
		outside.position.y = -0.02;
		outside.receiveShadow = true;
		root.add(outside);
		// the edge of the arena: a low rounded curb (pool) or driftwood (beach)
		const curb = M.toy(beach ? '#e2b56c' : '#f4fbff', {rough: 0.6, coat: 0.2});
		[[0, -H / 2 - 0.12, W + 0.5, 0.24], [0, H / 2 + 0.12, W + 0.5, 0.24], [-W / 2 - 0.12, 0, 0.24, H], [W / 2 + 0.12, 0, 0.24, H]].forEach(([x, z, w, d]) => {
			root.add(K.mesh(K.rbox(w, 0.16, d, 0.07), curb, {pos: [x, 0.06, z], receive: true, ink: 0.012, inkColor: INK}));
		});

		/* around the arena: a hedge with flowers (pool), or the sea and its foam (beach) */
		if (beach) {
			const sea = new T.Mesh(new T.PlaneGeometry(80, 24), waterMat(true, 30, 10));
			sea.material.uniforms.shallow.value.set('#56d4f5');
			sea.material.uniforms.deep.value.set('#1478c8');
			sea.rotation.x = -Math.PI / 2;
			sea.position.set(0, -0.01, -H / 2 - 1.4 - 12);
			root.add(sea);
			A0.sea = sea;
			const foam = K.mesh(K.capsule(0.12, 60, 8), M.toy('#ffffff', {rough: 0.7}), {pos: [0, 0.0, -H / 2 - 1.35], rot: [0, 0, Math.PI / 2], cast: false});
			root.add(foam);
			for (let i = 0; i < 7; i++) {
				const pz = -H / 2 - 4 - (i % 3) * 3;
				const boat = new T.Group();
				if (i % 3 === 0) {
					boat.add(K.mesh(K.rbox(0.9, 0.2, 0.36, 0.1), M.toy(['#ff5d73', '#ffd23f', '#1fa8ff'][i % 3])));
					boat.add(K.mesh(new T.ConeGeometry(0.34, 0.9, 3), M.toy('#ffffff'), {pos: [0, 0.55, 0]}));
					boat.position.set(-W / 2 + (i / 6) * W, 0.05, pz);
					root.add(boat);
					A0.boats.push({o: boat, ph: i});
				}
			}
		} else {
			const hedge = M.toy('#4cc062', {rough: 0.75, coat: 0.05});
			const flowers = ['#ff9ec7', '#ffe14d', '#ffffff', '#ff5d73'];
			const rows = [[-W / 2 - 0.4, W / 2 + 0.4, -H / 2 - 0.85, true], [-W / 2 - 0.4, W / 2 + 0.4, H / 2 + 0.85, true]];
			rows.forEach(([x0, x1, z]) => {
				const len = x1 - x0;
				root.add(K.mesh(K.rbox(len, 0.7, 0.9, 0.3), hedge, {pos: [(x0 + x1) / 2, 0.35, z], ink: 0.014, inkColor: INK}));
				for (let i = 0; i < len * 2.2; i++) root.add(mk(K.sphere(10), M.toy(flowers[i % 4], {rough: 0.5}), {pos: [x0 + 0.2 + (i / 2.2) + Math.sin(i * 7) * 0.1, 0.7 + Math.sin(i * 3) * 0.03, z + Math.cos(i * 5) * 0.3], scale: 0.07, cast: false}));
			});
			[[-W / 2 - 0.85, 1], [W / 2 + 0.85, -1]].forEach(([x]) => root.add(K.mesh(K.rbox(0.9, 0.7, H + 2.6, 0.3), hedge, {pos: [x, 0.35, 0], ink: 0.014, inkColor: INK})));
			// sun loungers and a lifeguard chair behind the hedge
			for (let i = 0; i < 6; i++) {
				const g = new T.Group();
				g.add(K.mesh(K.rbox(0.6, 0.08, 1.3, 0.04), M.toy(['#ffffff', '#1fa8ff'][i % 2]), {pos: [0, 0.3, 0], ink: 0.01, inkColor: INK}));
				g.add(K.mesh(K.rbox(0.6, 0.08, 0.6, 0.04), M.toy(['#ffffff', '#1fa8ff'][i % 2]), {pos: [0, 0.5, -0.75], rot: [0.7, 0, 0], ink: 0.01, inkColor: INK}));
				g.add(K.mesh(K.rbox(0.62, 0.05, 0.3, 0.02), M.toy('#ffd23f'), {pos: [0, 0.37, 0.2]}));
				g.position.set(-W / 2 + 1 + i * ((W - 2) / 5), 0, -H / 2 - 2.4);
				root.add(g);
			}
		}

		/* the pool (or lagoon): a raised rim round animated water over the painted floor */
		const P = L.pool;
		const rx = P.rx / U;
		const ry = P.ry / U;
		const water = new T.Mesh(new T.CircleGeometry(1, 72), waterMat(beach, rx, ry));
		water.rotation.x = -Math.PI / 2;
		water.scale.set(rx, ry, 1);
		water.renderOrder = 1;
		put(water, P.x, P.y, 0.03);
		const shape = new T.Shape();
		const pad = beach ? 0.22 : 0.26;
		shape.absellipse(0, 0, rx + pad, ry + pad, 0, Math.PI * 2, false, 0);
		const hole = new T.Path();
		hole.absellipse(0, 0, rx + 0.02, ry + 0.02, 0, Math.PI * 2, true, 0);
		shape.holes.push(hole);
		const rimGeo = new T.ExtrudeGeometry(shape, {depth: 0.06, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 3, curveSegments: 64});
		const rim = K.mesh(rimGeo, M.toy(beach ? '#fff1c8' : '#ffffff', {rough: beach ? 0.85 : 0.35, coat: beach ? 0 : 0.5}), {receive: true, ink: 0.012, inkColor: INK});
		rim.rotation.x = -Math.PI / 2;
		put(rim, P.x, P.y, 0);
		const A = {...A0, water};

		/* a slide into the pool, and a beach ball floating in it */
		const slide = new T.Group();
		const yellow = M.toy('#ffd23f', {rough: 0.3, coat: 0.8});
		const blue = M.toy('#1fa8ff', {rough: 0.35, coat: 0.7});
		[[-0.18, 0], [0.18, 0]].forEach(([z]) => slide.add(K.mesh(K.cylinder(0.04, 0.04, 1.3, 10), blue, {pos: [-0.35, 0.65, z]})));
		for (let i = 1; i < 5; i++) slide.add(K.mesh(K.cylinder(0.025, 0.025, 0.36, 8), M.toy('#ffffff'), {pos: [-0.35, i * 0.26, 0], rot: [Math.PI / 2, 0, 0]}));
		slide.add(K.mesh(K.rbox(0.42, 0.06, 0.46, 0.03), blue, {pos: [-0.25, 1.3, 0], ink: 0.01, inkColor: INK}));
		const chute = new T.CatmullRomCurve3([new T.Vector3(-0.15, 1.32, 0), new T.Vector3(0.25, 1.05, 0.05), new T.Vector3(0.6, 0.5, 0.05), new T.Vector3(0.95, 0.14, 0)]);
		slide.add(K.mesh(new T.TubeGeometry(chute, 40, 0.13, 12), yellow, {ink: 0.012, inkColor: INK}));
		slide.position.set(WB.wx(P.x - P.rx - 6), 0, WB.wz(P.y + 34));
		root.add(slide);
		const ball = new T.Mesh(stripes(new T.SphereGeometry(0.16, 24, 16), '#ff5d73', '#ffffff', 6), vcMat());
		ball.castShadow = true;
		K.outline(ball, 0.012, INK);
		put(ball, P.x + P.rx * 0.45, P.y + P.ry * 0.25, 0.1);
		A.bobbers.push({o: ball, y: 0.1, ph: 0, spin: true});

		/* the corners: a deck with a joystick and a big water button for each player, a garden where nobody sits */
		const planks = plankTex();
		L.corners.forEach((c) => {
			const th0 = quarterStart(c);
			const R = c.r / U;
			const g = new T.Group();
			g.position.set(WB.wx(c.cx), 0, WB.wz(c.cy));
			root.add(g);
			if (!c.player) {
				g.add(K.mesh(new T.CylinderGeometry(R, R, 0.1, 40, 1, false, th0, Math.PI / 2), M.toy('#7fd35c', {rough: 0.8, coat: 0}), {pos: [0, 0.05, 0], receive: true}));
				g.add(arcTube(R, th0, 0.1, 0.05, '#4fae3e'));
				const mid = th0 + Math.PI / 4;
				[[0.55, 0, 0.32], [0.38, -0.32, 0.24], [0.4, 0.33, 0.22]].forEach(([d, da, s]) => {
					g.add(mk(K.sphere(20), M.toy('#4cc062', {rough: 0.7, coat: 0.1}), {pos: [Math.sin(mid + da) * R * d, 0.1 + s * 0.7, Math.cos(mid + da) * R * d], scale: s, ink: 0.012, inkColor: INK}));
				});
				for (let i = 0; i < 9; i++) {
					const a = th0 + 0.15 + (i / 8) * (Math.PI / 2 - 0.3);
					const d = R * (0.75 + (i % 2) * 0.12);
					g.add(mk(K.sphere(10), M.toy(['#ffffff', '#ffe14d', '#ff9ec7'][i % 3], {rough: 0.5}), {pos: [Math.sin(a) * d, 0.14, Math.cos(a) * d], scale: 0.05}));
				}

				return;
			}
			const col = c.player.color;
			const top = beach ? M.matte('#ffffff') : null;
			const deckTop = beach ? new T.MeshStandardMaterial({map: towelTex(col), roughness: 0.95}) : new T.MeshStandardMaterial({map: planks, roughness: 0.75});
			const side = M.toy(beach ? '#ffffff' : '#b97d45', {rough: 0.7, coat: 0.1});
			const deck = new T.Mesh(new T.CylinderGeometry(R, R, 0.12, 48, 1, false, th0, Math.PI / 2), [side, deckTop, top || side]);
			deck.position.y = 0.06;
			deck.receiveShadow = true;
			deck.castShadow = true;
			g.add(deck);
			g.add(arcTube(R - 0.04, th0, 0.12, 0.07, col));
			const D = {slot: c.slot, corner: c};
			const at = (p, h = 0.12) => new T.Vector3(WB.wx(p.x), h, WB.wz(p.y));
			const flip = c.top ? Math.PI : 0;
			// the joystick: a white base with a ring in the player's colour, and a chunky glossy knob
			D.joy = new T.Group();
			D.joy.position.copy(at(c.joy));
			D.joy.add(K.mesh(K.cylinder(0.78, 0.82, 0.06, 40), M.toy('#f2fbff', {rough: 0.4}), {pos: [0, 0.03, 0], receive: true, ink: 0.012, inkColor: INK}));
			D.joy.add(K.mesh(K.torus(0.72, 0.045, 48), M.toy(col), {pos: [0, 0.06, 0], rot: [Math.PI / 2, 0, 0]}));
			D.joy.add(K.mesh(K.cylinder(0.3, 0.3, 0.02, 32), M.matte('#d6eef7'), {pos: [0, 0.065, 0]}));
			root.add(D.joy);
			D.knob = new T.Group();
			D.knob.add(K.mesh(K.cylinder(0.09, 0.12, 0.2, 16), M.toy('#163552'), {pos: [0, 0.1, 0]}));
			D.knob.add(mk(K.sphere(32), M.toy(col, {rough: 0.25, coat: 1}), {pos: [0, 0.26, 0], scale: [0.34, 0.2, 0.34], ink: 0.014, inkColor: INK}));
			D.knob.add(mk(K.sphere(16), M.basic('#ffffff', {opacity: 0.7}), {pos: [-0.1, 0.38, -0.1], scale: [0.08, 0.03, 0.06], cast: false}));
			D.knob.position.set(0, 0.06, 0);
			D.joy.add(D.knob);
			// the water button: a big push button that really goes down
			D.btn = new T.Group();
			D.btn.position.copy(at(c.button));
			D.btn.add(K.mesh(K.cylinder(0.66, 0.7, 0.1, 40), M.toy('#163552', {rough: 0.5}), {pos: [0, 0.05, 0]}));
			D.cap = new T.Group();
			D.cap.add(K.mesh(K.cylinder(0.56, 0.58, 0.18, 40), M.toy(col, {rough: 0.22, coat: 1}), {pos: [0, 0.09, 0], ink: 0.014, inkColor: INK}));
			const iconTex = new T.CanvasTexture(WB.Art.iconCanvas('icon-drop', 6));
			iconTex.colorSpace = T.SRGBColorSpace;
			const icon = new T.Mesh(new T.PlaneGeometry(0.62, 0.62), new T.MeshBasicMaterial({map: iconTex, transparent: true, toneMapped: false}));
			icon.rotation.set(-Math.PI / 2, 0, flip);
			icon.position.y = 0.185;
			D.cap.add(icon);
			D.icon = icon;
			D.cap.position.y = 0.1;
			D.btn.add(D.cap);
			D.tank = arcMat('#3ec5ff');
			D.tank.uniforms.rot.value = flip;
			const ring = new T.Mesh(new T.PlaneGeometry(1.7, 1.7), D.tank);
			ring.rotation.x = -Math.PI / 2;
			ring.position.y = 0.015;
			ring.renderOrder = 3;
			D.btn.add(ring);
			D.ready = mk(K.torus(0.8, 0.05, 48), M.basic(col, {opacity: 0.9}), {rot: [Math.PI / 2, 0, 0], cast: false});
			D.ready.material = D.ready.material.clone();
			D.ready.position.y = 0.16;
			D.ready.visible = false;
			D.btn.add(D.ready);
			root.add(D.btn);
			// where a finger is leading the splasher
			D.mark = new T.Mesh(K.geo('markring', () => new T.RingGeometry(0.26, 0.36, 40)), M.basic(col, {opacity: 0.85, side: T.DoubleSide}));
			D.mark.rotation.x = -Math.PI / 2;
			D.mark.visible = false;
			root.add(D.mark);
			A.decks[c.slot] = D;
		});

		/* cover: sand walls, barrels, inflatables, palms */
		const sandy = M.toy(beach ? '#f0cf8a' : '#ffffff', {rough: beach ? 0.95 : 0.4, coat: beach ? 0 : 0.4});
		L.solids.forEach((o) => {
			let s = null;
			if (o.kind === 'wall') {
				s = new T.Group();
				s.add(K.mesh(K.rbox(1.9, 0.5, 0.62, 0.14), sandy, {pos: [0, 0.25, 0], receive: true, ink: 0.014, inkColor: INK}));
				if (beach) {
					for (let i = 0; i < 4; i++) s.add(K.mesh(K.rbox(0.3, 0.2, 0.3, 0.06), sandy, {pos: [-0.75 + i * 0.5, 0.58, 0], ink: 0.01, inkColor: INK}));
					s.add(K.mesh(K.cylinder(0.015, 0.015, 0.5, 6), M.matte('#8a5a33'), {pos: [0, 0.9, 0]}));
					s.add(K.mesh(new T.ConeGeometry(0.14, 0.26, 3), M.toy('#ff5d73'), {pos: [0.1, 1.05, 0], rot: [0, 0, -Math.PI / 2]}));
				} else {
					s.add(K.mesh(K.rbox(1.94, 0.08, 0.66, 0.04), M.toy('#3ec5ff', {rough: 0.3, coat: 0.8}), {pos: [0, 0.52, 0]}));
					[-0.6, 0, 0.6].forEach((x, i) => s.add(mk(K.sphere(14), M.toy(['#ff9ec7', '#ffe14d', '#ffffff'][i]), {pos: [x, 0.6, 0], scale: 0.08})));
				}
			} else if (o.kind === 'barrel') {
				s = new T.Group();
				s.add(K.mesh(K.cylinder(0.3, 0.3, 0.64, 28), M.toy('#1f86d6', {rough: 0.3, coat: 0.9}), {pos: [0, 0.32, 0], ink: 0.014, inkColor: INK}));
				[0.12, 0.52].forEach((y) => s.add(K.mesh(K.torus(0.305, 0.03, 28), M.toy('#ffffff'), {pos: [0, y, 0], rot: [Math.PI / 2, 0, 0]})));
				s.add(K.mesh(K.cylinder(0.27, 0.27, 0.04, 28), M.toy('#ffd23f'), {pos: [0, 0.66, 0]}));
				s.add(mk(K.sphere(16), M.toy('#3ec5ff', {rough: 0.1, coat: 1}), {pos: [0, 0.32, 0.29], scale: [0.1, 0.13, 0.03]}));
			} else if (o.kind === 'duck') {
				s = new T.Group();
				const y = M.toy('#ffd23f', {rough: 0.25, coat: 1});
				s.add(mk(K.sphere(32), y, {pos: [0, 0.3, 0], scale: [0.5, 0.32, 0.42], ink: 0.014, inkColor: INK}));
				s.add(mk(K.sphere(28), y, {pos: [0.28, 0.66, 0], scale: 0.24, ink: 0.014, inkColor: INK}));
				s.add(mk(K.sphere(18), M.toy('#ff9a2e'), {pos: [0.52, 0.62, 0], scale: [0.14, 0.06, 0.11], ink: 0.01, inkColor: INK}));
				[-1, 1].forEach((sd) => s.add(mk(K.sphere(10), M.toy('#163552'), {pos: [0.42, 0.74, sd * 0.11], scale: 0.035})));
				s.add(K.mesh(K.cone(0.14, 0.26, 12), y, {pos: [-0.48, 0.44, 0], rot: [0, 0, 1.0]}));
				A.bobbers.push({o: s, y: 0, ph: 1.3, squash: true});
			} else if (o.kind === 'donut') {
				s = new T.Group();
				const ring = WB.Models.swimRing('#ff7eb6');
				ring.scale.setScalar(1.25);
				ring.position.y = 0.17;
				s.add(ring);
				A.bobbers.push({o: s, y: 0, ph: 2.1, squash: true});
			} else if (o.kind === 'palm') {
				s = new T.Group();
				const trunk = new T.Group();
				const bark = M.toy('#b07a45', {rough: 0.8, coat: 0});
				for (let i = 0; i < 6; i++) trunk.add(K.mesh(K.cylinder(0.11 - i * 0.008, 0.13 - i * 0.008, 0.36, 12), bark, {pos: [i * i * 0.012, 0.18 + i * 0.33, 0], rot: [0, 0, -i * 0.05], ink: 0.01, inkColor: INK}));
				const crown = new T.Group();
				crown.position.set(0.32, 2.05, 0);
				const leaf = M.toy('#3fbf4f', {rough: 0.6, coat: 0.2});
				for (let i = 0; i < 7; i++) {
					const a = (i / 7) * Math.PI * 2;
					const l = new T.Group();
					l.rotation.y = a;
					l.add(mk(K.sphere(16), leaf, {pos: [0.5, -0.12, 0], scale: [0.55, 0.05, 0.16], rot: [0, 0, -0.35], ink: 0.012, inkColor: INK}));
					crown.add(l);
				}
				[[0.1, 0], [-0.06, 0.08], [-0.04, -0.09]].forEach(([x, z]) => crown.add(mk(K.sphere(14), M.toy('#7a4a26'), {pos: [x, -0.14, z], scale: 0.09})));
				trunk.add(crown);
				s.add(trunk);
				A.palms.push({o: trunk, ph: Math.random() * 6});
			} else if (o.kind === 'pole' || o.kind === 'tap' || o.kind === 'wall-part') {
				return;
			}
			if (s) {
				put(s, o.x, o.y, 0);
				s.traverse((m) => m.isMesh && !m.userData.ink && (m.castShadow = true));
				o.sprite = s;
			}
		});
		L.solids.filter((o) => o.kind === 'wall-part').forEach((o) => (o.sprite = L.solids.find((m) => m.kind === 'wall' && m.wall === o.wall).sprite));

		/* umbrellas: a pole, and a striped canopy that turns see-through over a splasher */
		const ucol = beach ? [['#ff9417', '#ffffff'], ['#35b84a', '#ffd23f']] : [['#ff5d73', '#ffffff'], ['#1fa8ff', '#ffd23f']];
		L.umbrellas.forEach((u) => {
			const g = new T.Group();
			g.add(K.mesh(K.cylinder(0.03, 0.03, 1.9, 8), M.toy('#f2fbff'), {pos: [0, 0.95, 0]}));
			const cm = vcMat({side: T.DoubleSide, transparent: true});
			const canopy = new T.Mesh(stripes(new T.ConeGeometry(0.8, 0.3, 10, 1, true), ucol[u.v][0], ucol[u.v][1], 10), cm);
			canopy.position.y = 1.95;
			canopy.castShadow = true;
			g.add(canopy);
			g.add(mk(K.sphere(10), M.toy('#ffd23f'), {pos: [0, 2.15, 0], scale: 0.06}));
			put(g, u.x, u.y, 0);
			A.umbrellas.push({...u, canopy, mat: cm, a: 1});
		});

		/* refill taps: a post with a spout pointing into the arena, and a stream when someone fills up */
		L.taps.forEach((t) => {
			const g = new T.Group();
			const dir = t.top ? 1 : -1; // +Z points down the screen
			g.add(K.mesh(K.rbox(0.42, 0.7, 0.34, 0.1), M.toy('#3ec5ff', {rough: 0.35, coat: 0.7}), {pos: [0, 0.35, -dir * 0.12], ink: 0.014, inkColor: INK}));
			g.add(K.mesh(K.cylinder(0.07, 0.07, 0.42, 14), M.toy('#d6e2ea', {rough: 0.2, coat: 1}), {pos: [0, 0.62, dir * 0.12], rot: [Math.PI / 2, 0, 0], ink: 0.01, inkColor: INK}));
			g.add(K.mesh(K.cylinder(0.07, 0.06, 0.16, 14), M.toy('#d6e2ea', {rough: 0.2, coat: 1}), {pos: [0, 0.55, dir * 0.32]}));
			g.add(K.mesh(K.torus(0.11, 0.03, 16), M.toy('#ff5d73'), {pos: [0, 0.82, -dir * 0.05], rot: [Math.PI / 2, 0, 0]}));
			const stream = K.mesh(K.cylinder(0.04, 0.06, 1, 10), M.toy('#9fe6ff', {rough: 0.05, coat: 1, opacity: 0.75}), {cast: false});
			stream.position.set(0, 0.24, dir * 0.32);
			stream.scale.set(1, 0.001, 1);
			g.add(stream);
			put(g, t.x, t.y - (t.top ? 0 : 0), 0);
			// beach toys by the tap
			const bucket = new T.Group();
			bucket.add(K.mesh(K.cylinder(0.15, 0.11, 0.24, 18), M.toy('#ff5d73'), {pos: [0, 0.12, 0], ink: 0.01, inkColor: INK}));
			bucket.add(K.mesh(K.torus(0.12, 0.012, 16, Math.PI), M.toy('#ffd23f'), {pos: [0, 0.24, 0]}));
			put(bucket, t.x - 120, t.y + (t.top ? 18 : -18), 0);
			const star = new T.Shape();
			for (let i = 0; i < 10; i++) {
				const a = (i / 10) * Math.PI * 2;
				const r = i % 2 ? 0.07 : 0.17;
				star[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
			}
			const sf = K.mesh(new T.ExtrudeGeometry(star, {depth: 0.03, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2}), M.toy('#ff8a65', {rough: 0.6}), {rot: [-Math.PI / 2, 0, 0.3], ink: 0.01, inkColor: INK});
			put(sf, t.x + 120, t.y + (t.top ? 18 : -18), 0.02);
			A.taps.push({...t, spot: {x: t.x, y: t.y + (t.top ? 66 : -66)}, busyT: 0, body: g, stream});
		});

		/* splash pads: a nozzle that sometimes shoots a fountain */
		L.pads.forEach((p) => {
			const g = new T.Group();
			g.add(K.mesh(K.cylinder(0.08, 0.1, 0.06, 16), M.toy('#ffe14d'), {pos: [0, 0.03, 0]}));
			const column = K.mesh(K.cylinder(0.05, 0.16, 1, 14, true), M.toy('#bff0ff', {rough: 0.05, coat: 1, opacity: 0.6}), {cast: false});
			column.scale.set(1, 0.001, 1);
			column.position.y = 0;
			g.add(column);
			put(g, p.x, p.y, 0);
			A.pads.push({...p, column, t: 3 + A.pads.length * 1.7, on: 0, h: 0});
		});

		/* everything casts a soft shadow, except the floors */
		root.traverse((m) => {
			if (m.isMesh && m !== floor && m !== outside && m !== water && m !== A.sea && !m.userData.ink) m.castShadow = m.castShadow !== false;
		});

		WB.Models.bigCasters(root, 0.2);
		/* one mesh per material for everything that never moves: keeps the arena a few dozen draw calls */
		const dyn = (o) => o && (o.userData.dynamic = true);
		A.decks.forEach((D) => {
			if (!D) return;
			[D.knob, D.cap, D.ready, D.mark].forEach(dyn);
			WB.Models.batch(D.knob);
			WB.Models.batch(D.cap);
		});
		A.umbrellas.forEach((u) => (u.canopy.userData.noBatch = true));
		A.taps.forEach((t) => dyn(t.stream));
		A.pads.forEach((p) => dyn(p.column));
		A.bobbers.forEach((b) => {
			dyn(b.o);
			WB.Models.batch(b.o);
		});
		A.palms = []; // they stand still, so they can join the big batch
		A.boats.forEach((b) => {
			dyn(b.o);
			WB.Models.batch(b.o);
		});
		// cover that floats (the duck, the donut) still squashes when hit; the rest joins the big batch
		L.solids.forEach((o) => {
			if (o.sprite && !o.sprite.userData.dynamic) o.sprite = null;
		});
		WB.Models.batch(root);

		A.update = (dt, t) => {
			water.material.uniforms.time.value = t;
			if (A.sea) A.sea.material.uniforms.time.value = t * 0.7;
			A.boats.forEach((b) => {
				b.o.rotation.z = Math.sin(t * 1.2 + b.ph) * 0.06;
				b.o.position.y = 0.05 + Math.sin(t * 1.5 + b.ph) * 0.04;
			});
			A.bobbers.forEach((b) => {
				b.o.position.y = b.y + Math.sin(t * 2.2 + b.ph) * 0.03;
				if (b.spin) b.o.rotation.y = t * 0.6;
				if (b.squash && !b.hit) b.o.scale.set(1 + Math.sin(t * 2.6 + b.ph) * 0.02, 1 - Math.sin(t * 2.6 + b.ph) * 0.03, 1);
			});
			A.palms.forEach((p) => {
				p.o.rotation.z = Math.sin(t * 0.8 + p.ph) * 0.03;
				p.o.rotation.x = Math.sin(t * 0.6 + p.ph) * 0.02;
			});
			A.umbrellas.forEach((u) => {
				u.mat.opacity = u.a;
				u.mat.depthWrite = u.a > 0.95;
			});
		};

		return A;
	}

	WB.Arena = {build};
})();
