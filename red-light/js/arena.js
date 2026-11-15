/* Freeze Dash: the field. A sandy playground with chalk lanes, candy-striped barriers in the six player colours,
   a checkered finish line under bunting, two giant traffic lights, mountains and drifting clouds.
   Three looks, one per round (sunny sands, sunset beach, flower park), each with its own lane layout:
   bounce pads (a big jump forward, but you cannot stop in the air) and mud (slow going).
     const a = RL.Arena.build(stage, {theme, lanes, layout})   a.group, a.setLight('green'|'red'|'off'), a.update(dt), a.laneX(i)
   Repeated things (barriers, flags, clouds, mountains, flowers) are instanced: one draw call each. */
(function () {
	'use strict';
	const RL = (window.RL = window.RL || {});
	const K = window.Kit3D;
	const T = K.THREE;
	const {mat, mesh, sphere, cylinder, cone, rbox} = K;
	const L = RL.Referee.TRACK;
	const LANE = 1.5;
	const COLORS = ['#ff5d73', '#9b6bff', '#1fa8ff', '#ff9417', '#35b84a', '#e84ad1'];

	const THEMES = {
		sand: {sky: {top: '#3fb2ff', mid: '#9fdcff', bottom: '#e9f8ff', sunColor: '#fff3cf'}, ground: '#f3d39c', grain: '#e2b978', track: '#f8e2b6',
			hill: ['#a99bdf', '#c4b8ee'], cap: '#ffffff', fog: '#cdeaff', hemi: ['#dff4ff', '#c9a26a'], sun: '#fff1d6', props: 'palms'},
		sunset: {sky: {top: '#7a6cf0', mid: '#ff9fb2', bottom: '#ffd7a0', sunColor: '#ffe0a8', sunDir: new T.Vector3(0.6, 0.15, -0.8)}, ground: '#f4c08a', grain: '#de9a62',
			track: '#f9d6ad', hill: ['#8f6ab8', '#b88fd0'], cap: '#ffe6f0', fog: '#ffc6b8', hemi: ['#ffe2d6', '#b5784e'], sun: '#ffd9b0', props: 'palms'},
		park: {sky: {top: '#46b8ff', mid: '#aee6ff', bottom: '#f0fff4', sunColor: '#fffbe0'}, ground: '#8fd36a', grain: '#74bd52', track: '#f3dcae',
			hill: ['#6fbf8a', '#9ad6a6'], cap: '#ffffff', fog: '#d2f2ff', hemi: ['#e6f9ff', '#6f9a4e'], sun: '#fff6e0', props: 'flowers'}
	};

	// the layouts the rounds use (same items in every lane, so every lane is fair)
	const LAYOUTS = [
		[],
		[{kind: 'pad', at: 9, len: 0.8}, {kind: 'mud', at: 17, len: 3}, {kind: 'pad', at: 23.5, len: 0.8}],
		[{kind: 'mud', at: 7, len: 2.5}, {kind: 'pad', at: 13, len: 0.8}, {kind: 'mud', at: 19, len: 2.5}, {kind: 'pad', at: 25, len: 0.8}]
	];

	const tex = new Map();

	function sandTex(base, grain) {
		const key = base + grain;
		if (tex.has(key)) return tex.get(key);
		const t = K.canvasTex(256, 256, (c, w, h) => {
			c.fillStyle = base;
			c.fillRect(0, 0, w, h);
			for (let i = 0; i < 2600; i++) {
				c.globalAlpha = 0.08 + Math.random() * 0.22;
				c.fillStyle = Math.random() < 0.6 ? grain : '#ffffff';
				const r = Math.random() * 1.6 + 0.4;
				c.beginPath();
				c.arc(Math.random() * w, Math.random() * h, r, 0, Math.PI * 2);
				c.fill();
			}
			c.globalAlpha = 1;
		});
		t.wrapS = t.wrapT = T.RepeatWrapping;
		tex.set(key, t);

		return t;
	}

	function checkerTex() {
		if (tex.has('checker')) return tex.get('checker');
		const t = K.canvasTex(256, 64, (c, w, h) => {
			const s = h / 2;
			for (let x = 0; x < w / s; x++) {
				for (let y = 0; y < 2; y++) {
					c.fillStyle = (x + y) % 2 ? '#2b1f45' : '#ffffff';
					c.fillRect(x * s, y * s, s, s);
				}
			}
		});
		t.wrapS = T.RepeatWrapping;
		tex.set('checker', t);

		return t;
	}

	function mudTex() {
		if (tex.has('mud')) return tex.get('mud');
		const t = K.canvasTex(128, 128, (c) => {
			c.fillStyle = 'rgba(0,0,0,0)';
			c.clearRect(0, 0, 128, 128);
			c.fillStyle = '#8a5a3c';
			c.beginPath();
			for (let i = 0; i <= 24; i++) {
				const a = (i / 24) * Math.PI * 2;
				const r = 52 + Math.sin(a * 3) * 6 + Math.sin(a * 5 + 1) * 4;
				c.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r);
			}
			c.fill();
			c.fillStyle = '#a8724d';
			[[48, 50, 12], [80, 70, 9], [60, 82, 7]].forEach(([x, y, r]) => {
				c.beginPath();
				c.arc(x, y, r, 0, Math.PI * 2);
				c.fill();
			});
		});
		tex.set('mud', t);

		return t;
	}

	// an instanced mesh from a list of {pos, scale, rot, color}
	function instanced(geo, material, list, {cast = false, receive = false} = {}) {
		const m = new T.InstancedMesh(geo, material, list.length);
		const o = new T.Object3D();
		const c = new T.Color();
		list.forEach((it, i) => {
			o.position.set(...it.pos);
			if (it.scale) (typeof it.scale === 'number' ? o.scale.setScalar(it.scale) : o.scale.set(...it.scale));
			else o.scale.setScalar(1);
			o.rotation.set(...(it.rot || [0, 0, 0]));
			o.updateMatrix();
			m.setMatrixAt(i, o.matrix);
			if (it.color) m.setColorAt(i, c.set(it.color));
		});
		m.castShadow = cast;
		m.receiveShadow = receive;
		m.instanceMatrix.needsUpdate = true;

		return m;
	}

	class TrafficLight {
		constructor(x, z) {
			const g = (this.group = new T.Group());
			g.position.set(x, 0, z);
			g.add(mesh(cylinder(0.22, 0.28, 6.4, 16), mat.toy('#3d3358'), {pos: [0, 3.2, 0]}));
			g.add(mesh(cylinder(0.7, 0.8, 0.3, 24), mat.toy('#3d3358'), {pos: [0, 0.15, 0]}));
			g.add(mesh(rbox(1.7, 3.4, 1.1, 0.4), mat.toy('#2e2645', {coat: 0.8}), {pos: [0, 7.4, 0], ink: 0.04}));
			// hoods over the lamps, the lamps, and a soft glow sprite in front of each
			this.lamps = {};
			[['red', 8.25], ['green', 6.55]].forEach(([name, y]) => {
				g.add(mesh(cylinder(0.72, 0.72, 0.5, 24, Math.PI), mat.toy('#2e2645'), {pos: [0, y + 0.18, 0.62], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.5], cast: false}));
				const on = new T.MeshBasicMaterial({color: name === 'red' ? '#ff3b55' : '#3df07a', toneMapped: false});
				const lamp = mesh(sphere(24), on, {pos: [0, y, 0.52], scale: [0.62, 0.62, 0.3], cast: false});
				g.add(lamp);
				const glow = new T.Sprite(new T.SpriteMaterial({map: glowTex(), color: name === 'red' ? '#ff5470' : '#5bff95', transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false}));
				glow.position.set(0, y, 1);
				glow.scale.setScalar(3.6);
				glow.renderOrder = 8;
				g.add(glow);
				this.lamps[name] = {lamp, glow, mat: on, color: new T.Color(on.color), dim: new T.Color(name === 'red' ? '#5a2433' : '#1f4a35'), k: 0, to: 0};
			});
			this.t = 0;
		}

		set(light) {
			Object.entries(this.lamps).forEach(([name, l]) => (l.to = name === light ? 1 : 0));
		}

		update(dt) {
			this.t += dt;
			Object.values(this.lamps).forEach((l) => {
				l.k += (l.to - l.k) * Math.min(1, dt * 14);
				l.mat.color.copy(l.dim).lerp(l.color, l.k);
				l.glow.material.opacity = l.k * (0.85 + Math.sin(this.t * 6) * 0.08);
				l.glow.scale.setScalar(3 + l.k * 1.2);
			});
		}
	}

	let GLOW = null;

	function glowTex() {
		if (!GLOW) {
			GLOW = K.canvasTex(128, 128, (c) => {
				const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
				g.addColorStop(0, 'rgba(255,255,255,1)');
				g.addColorStop(0.3, 'rgba(255,255,255,.5)');
				g.addColorStop(1, 'rgba(255,255,255,0)');
				c.fillStyle = g;
				c.fillRect(0, 0, 128, 128);
			});
		}

		return GLOW;
	}

	function build(stage, {theme = 'sand', lanes = 8, layout = []} = {}) {
		const th = THEMES[theme] || THEMES.sand;
		const g = new T.Group();
		const half = (lanes * LANE) / 2;
		const laneX = (i) => -half + LANE / 2 + i * LANE;

		// sky, fog and light tuned to the theme
		g.add(K.sky({radius: 170, ...th.sky}));
		stage.scene.fog = new T.Fog(th.fog, 60, 165);
		stage.hemi.color.set(th.hemi[0]);
		stage.hemi.groundColor.set(th.hemi[1]);
		stage.sun.color.set(th.sun);

		// the ground: a wide sandy (or grassy) plain, and the packed sand of the track
		const groundTex = sandTex(th.ground, th.grain).clone();
		groundTex.repeat.set(40, 40);
		groundTex.needsUpdate = true;
		const ground = mesh(new T.PlaneGeometry(340, 340), new T.MeshStandardMaterial({color: '#ffffff', map: groundTex, roughness: 1}), {rot: [-Math.PI / 2, 0, 0], receive: true, cast: false});
		ground.position.z = -L / 2;
		g.add(ground);
		const trackTex = sandTex(th.track, th.grain).clone();
		trackTex.repeat.set(lanes * 0.6, (L + 14) * 0.3);
		trackTex.needsUpdate = true;
		const track = mesh(new T.PlaneGeometry(half * 2 + 0.6, L + 14), new T.MeshStandardMaterial({color: '#ffffff', map: trackTex, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2}), {rot: [-Math.PI / 2, 0, 0], receive: true, cast: false});
		track.position.set(0, 0.004, -L / 2 + 1);
		g.add(track);

		// chalk lane lines, the start line, and the checkered finish
		const chalk = new T.MeshBasicMaterial({color: '#ffffff', transparent: true, opacity: 0.85, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4});
		const lines = [];
		for (let i = 0; i <= lanes; i++) lines.push({pos: [-half + i * LANE, 0.01, -L / 2 + 1], scale: [0.06, 1, L + 12]});
		g.add(instanced(new T.BoxGeometry(1, 0.004, 1), chalk, lines));
		g.add(mesh(new T.BoxGeometry(half * 2, 0.01, 0.22), chalk, {pos: [0, 0.012, 0.15], cast: false}));
		const ct = checkerTex().clone();
		ct.repeat.set(lanes * 1.5, 1);
		ct.needsUpdate = true;
		g.add(mesh(new T.PlaneGeometry(half * 2 + 0.6, 1.1), new T.MeshBasicMaterial({map: ct, toneMapped: false}), {rot: [-Math.PI / 2, 0, 0], pos: [0, 0.014, -L - 0.55], cast: false}));

		// candy-striped barriers down both sides, in the six player colours
		const bars = [];
		for (let z = 5; z > -L - 6; z -= 1.6) {
			[-1, 1].forEach((s) => bars.push({pos: [s * (half + 0.9), 0.38, z], color: COLORS[Math.abs(Math.round(z / 1.6) + (s > 0 ? 3 : 0)) % COLORS.length]}));
		}
		g.add(instanced(rbox(0.5, 0.76, 1.42, 0.2), mat.toy('#ffffff', {coat: 0.6}), bars, {cast: true, receive: true}));

		// the finish arch of bunting between the two traffic lights
		const lights = [new TrafficLight(-half - 2.3, -L - 1.2), new TrafficLight(half + 2.3, -L - 1.2)];
		lights.forEach((l) => g.add(l.group));
		const rope = new K.Rope(24, 0.035, mat.matte('#fff4e0', {rough: 0.6}));
		const pts = [];
		for (let i = 0; i <= 6; i++) {
			const u = i / 6;
			pts.push(new T.Vector3(-half - 2.3 + u * (half * 2 + 4.6), 9.4 - Math.sin(u * Math.PI) * 1.4, -L - 1.2));
		}
		rope.set(pts);
		g.add(rope.mesh);
		const flagGeo = K.geo('rl-flag', () => {
			const s = new T.Shape();
			s.moveTo(-0.3, 0);
			s.lineTo(0.3, 0);
			s.lineTo(0, -0.62);
			s.closePath();

			return new T.ShapeGeometry(s);
		});
		const flags = [];
		for (let i = 1; i < 22; i++) {
			const u = i / 22;
			flags.push({pos: [-half - 2.3 + u * (half * 2 + 4.6), 9.4 - Math.sin(u * Math.PI) * 1.4, -L - 1.2], color: COLORS[i % COLORS.length]});
		}
		g.add(instanced(flagGeo, new T.MeshBasicMaterial({side: T.DoubleSide, toneMapped: false}), flags));

		// lane items: bounce pads and mud, the same in every lane
		layout.forEach((it) => {
			for (let i = 0; i < lanes; i++) {
				const x = laneX(i);
				if (it.kind === 'pad') {
					g.add(mesh(cylinder(0.55, 0.62, 0.14, 24), mat.toy('#ffd23f', {coat: 1}), {pos: [x, 0.07, -it.at], ink: 0.02, cast: false}));
					g.add(mesh(K.torus(0.36, 0.06, 20), mat.toy('#ff5d9e'), {pos: [x, 0.16, -it.at], rot: [Math.PI / 2, 0, 0], cast: false}));
				} else if (it.kind === 'mud') {
					g.add(mesh(new T.PlaneGeometry(LANE * 1.1, it.len + 0.6), new T.MeshStandardMaterial({map: mudTex(), transparent: true, roughness: 0.35, depthWrite: false}),
						{rot: [-Math.PI / 2, 0, 0], pos: [x, 0.016, -it.at - it.len / 2], cast: false}));
				}
			}
		});

		// mountains, near and far, with snowy caps
		const hills = [];
		const caps = [];
		for (let i = 0; i < 26; i++) {
			const a = -Math.PI * 0.95 + (i / 25) * Math.PI * 0.9;
			const far = i % 2;
			const r = far ? 120 : 92;
			const h = (far ? 26 : 16) + Math.random() * 10;
			const w = h * (0.9 + Math.random() * 0.5);
			const pos = [Math.cos(a) * r, 0, Math.sin(a) * r - L / 2];
			hills.push({pos: [pos[0], h / 2 - 1, pos[2]], scale: [w, h, w], color: th.hill[far], rot: [0, Math.random() * 3, 0]});
			caps.push({pos: [pos[0], h - 1 - h * 0.14, pos[2]], scale: [w * 0.3, h * 0.29, w * 0.3], color: th.cap, rot: [0, Math.random() * 3, 0]});
		}
		g.add(instanced(K.geo('rl-hill', () => new T.ConeGeometry(0.5, 1, 7)), mat.matte('#ffffff', {flat: true}), hills));
		g.add(instanced(K.geo('rl-cap', () => new T.ConeGeometry(0.5, 1, 7)), mat.matte('#ffffff', {flat: true}), caps));

		// puffy clouds, slowly drifting
		const clouds = new T.Group();
		const puffs = [];
		for (let c = 0; c < 9; c++) {
			const cx = -70 + Math.random() * 140;
			const cy = 26 + Math.random() * 16;
			const cz = -40 - Math.random() * 70;
			const s = 3 + Math.random() * 3;
			[[0, 0, 0, 1], [-1.1, -0.25, 0.2, 0.75], [1.15, -0.3, 0, 0.7], [0.4, 0.45, -0.2, 0.7], [-0.5, 0.35, 0.1, 0.6]].forEach(([x, y, z, k]) =>
				puffs.push({pos: [cx + x * s, cy + y * s, cz + z * s], scale: s * k}));
		}
		const cloudMesh = instanced(sphere(16), mat.matte('#ffffff', {rough: 1}), puffs);
		clouds.add(cloudMesh);
		g.add(clouds);

		// the theme's props: palms by the sea, or bushes and flowers in the park
		const trunks = [];
		const leaves = [];
		const blooms = [];
		const side = (s, z) => [s * (half + 4 + Math.random() * 10), z];
		for (let i = 0; i < 18; i++) {
			const s = i % 2 ? 1 : -1;
			const [x, z] = side(s, 6 - Math.random() * (L + 18));
			if (th.props === 'palms') {
				const h = 3.5 + Math.random() * 2;
				trunks.push({pos: [x, h / 2, z], scale: [0.3, h, 0.3], rot: [0, 0, s * 0.1], color: '#b5814f'});
				for (let k = 0; k < 6; k++) {
					const a = (k / 6) * Math.PI * 2;
					leaves.push({pos: [x + Math.cos(a) * 0.9 + s * h * 0.1, h + 0.1, z + Math.sin(a) * 0.9], scale: [1.6, 0.12, 0.5], rot: [0, -a, -0.35], color: k % 2 ? '#3fb36a' : '#2f9a58'});
				}
			} else {
				leaves.push({pos: [x, 0.6, z], scale: [1.4 + Math.random(), 1.1, 1.4 + Math.random()], color: i % 3 ? '#4fae5c' : '#3e9a4f'});
				for (let k = 0; k < 4; k++) blooms.push({pos: [x + (Math.random() - 0.5) * 1.8, 1.15 + Math.random() * 0.4, z + (Math.random() - 0.5) * 1.6], scale: 0.2, color: COLORS[(i + k) % COLORS.length]});
			}
		}
		if (trunks.length) g.add(instanced(cylinder(1, 1, 1, 8), mat.matte('#ffffff'), trunks, {cast: true}));
		if (leaves.length) g.add(instanced(th.props === 'palms' ? sphere(10) : sphere(14), mat.toy('#ffffff', {rough: 0.6, coat: 0}), leaves, {cast: true}));
		if (blooms.length) g.add(instanced(sphere(10), mat.toy('#ffffff', {coat: 0.6}), blooms));

		let drift = Math.random() * 300;

		// Tilly's stage is behind the line; she is added by the game
		const tillyZ = -L - 6;

		return {
			group: g, lights, half, lanes, laneX, tillyZ,
			setLight(light) {
				lights.forEach((l) => l.set(light));
			},
			update(dt) {
				lights.forEach((l) => l.update(dt));
				drift += dt;
				cloudMesh.position.x = Math.sin(drift * 0.02) * 24;
			}
		};
	}

	RL.Arena = {build, THEMES, LAYOUTS, LANE, COLORS, THEME_ORDER: ['sand', 'sunset', 'park']};
})();
