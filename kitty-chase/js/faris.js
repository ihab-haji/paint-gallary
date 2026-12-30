/* Kitty Chase: Faris. Sculpted, rigged model (assets3d/faris.js, made by tools/blender/build_faris.py) and his animation.
   KC.Faris.build({quality, wear}) returns the same object as KC.Kids.build(); kids.js hands him over like Laith (orbit.js).

   The GLB holds two sizes of him: skin + cloth + hair + eyes for 'high', skin_lod1 + cloth_lod1 (hair inside) + eyes_lod1 for the rest.
   Model space (inside root) faces +Z with +X = his LEFT; no bone is rotated at rest, his arms rest 35 degrees out.
   cloth: vertex colour = baked shade, uv1.x = colour slot (a 32-texel palette, so clothes are recoloured by writing texels),
   1 - uv1.y = wardrobe part (equip() puts the worn parts' triangles in the index: nothing hidden is drawn).
   A pose is 21 joint quaternions + a few scalars; states write one from time, play() cross-fades, springs add the follow-through. */
(function () {
	'use strict';
	const T = window.THREE;
	const KC = (window.KC = window.KC || {});
	const PI = Math.PI, TAU = PI * 2;
	const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
	const lerp = (a, b, t) => a + (b - a) * t;
	const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
	const V = (x, y, z) => new T.Vector3(x, y, z);
	const HEIGHT = 1.09;

	/* ---------- colours ---------- */
	const SLOTS = ['shirt', 'trim', 'shorts', 'shortsTrim', 'sock', 'shoe', 'accent', 'sole', 'lace', 'pack', 'packTrim', 'cap', 'cape', 'num', 'shades', 'hair', 'patch', 'patch2', 'lens'];
	const PLAIN = {shirt: '#dd2027', trim: '#a9101a', shorts: '#2b4a96', shortsTrim: '#ffffff', sock: '#f8f6f0', shoe: '#ffbe1c', accent: '#fbf8f0', sole: '#fbf8f0', lace: '#ffffff',
		pack: '#16b3a8', packTrim: '#0d7f86', cap: '#ff5a4e', cape: '#e5343a', num: '#ffffff', shades: '#17161c', hair: '#3a231a', patch: '#ffc928', patch2: '#ff5a4e', lens: '#0e0f18'};
	const ROUGH = {shirt: 0.86, trim: 0.86, shorts: 0.82, sock: 0.92, shoe: 0.5, accent: 0.42, sole: 0.5, lace: 0.8, pack: 0.66, packTrim: 0.66, cap: 0.78, cape: 0.6, num: 0.6, shades: 0.22, hair: 0.42, patch: 0.45, patch2: 0.45, lens: 0.06};
	const PARTS = ['base', 'cap', 'cape', 'pack', 'num', 'rocket', 'dino', 'shades', 'hairTop'];
	const WEAR = {red: '#ff4a42', blue: '#2f7fe6', yellow: '#ffc531', green: '#2fa85a', black: '#23262f', white: '#f4f2ec', purple: '#8b6cff', pink: '#ff8fb1', orange: '#ff8a1f', teal: '#16b3a8', gold: '#ffc928', lime: '#9ddb3a'};
	// 'type' or 'type-colour' (KC.Kids.wardrobe) and the shop's 'slot_name' ids; the value is the colour when the id names none
	const TYPES = {cap: 'red', shades: 'black', cape: 'red', kit: 'blue', shoes: 'red', pack: 'blue', bag: 'teal'};
	const KIT = {home: ['#ff5a4e', '#ffffff', '#ffffff'], away: ['#3fb6ff', '#ffc928', '#ffffff']};
	const BAG = {rocket: ['#16b3a8', '#6fdccf'], dino: ['#4cc35f', '#a3e88a']};

	/* ---------- the model ---------- */
	let asset = null, skinMat = [], hairMat = null, roughTex = null, weave = null, irisTex = null, glintTex = null;
	const ready = new Promise((res, rej) => {
		const loader = new T.GLTFLoader().setMeshoptDecoder(T.MeshoptDecoder);
		T.MeshoptDecoder.ready.then(() => loader.parse(KC.Assets.bytes('faris').buffer, '', res, rej)).catch(rej);
	}).then((gltf) => {
		const mesh = {};
		gltf.scene.traverse((o) => { if (o.isMesh) mesh[o.name] = o; });
		for (const n of ['skin', 'cloth', 'hair', 'eyes', 'skin_lod1', 'cloth_lod1', 'eyes_lod1']) if (!mesh[n]) throw new Error('faris: no mesh ' + n);
		const parts = {};
		for (const n of ['cloth', 'cloth_lod1', 'hair']) parts[n] = split(mesh[n].geometry);
		for (const n of ['eyes', 'eyes_lod1']) lidShade(mesh[n].geometry);
		asset = {scene: gltf.scene, mesh, parts};
	});
	ready.catch(() => {}); // whoever awaits it hears about it; no second, unhandled report

	// the triangles of each wardrobe part
	function split(g) {
		const ix = g.index.array, uv = g.attributes.uv1, out = PARTS.map(() => []);
		const part = (i) => Math.floor((1 - uv.getY(i)) * 16);
		for (let i = 0; i < ix.length; i += 3) {
			const p = Math.max(part(ix[i]), part(ix[i + 1]), part(ix[i + 2])); // hair half under a cap goes with the covered half
			out[p].push(ix[i], ix[i + 1], ix[i + 2]);
		}

		return out.map((a) => new (g.attributes.position.count > 65535 ? Uint32Array : Uint16Array)(a));
	}
	// the upper lid's shadow on the eyeball stays where the lid is while the iris moves under it
	function lidShade(g) {
		const uv = g.attributes.uv, n = uv.count, c = new Float32Array(n * 3);
		for (let i = 0; i < n; i++) {
			const k = lerp(1, 0.5, smooth(0.53, 0.63, 1 - uv.getY(i))) * lerp(1, 0.8, smooth(0.13, 0.2, Math.abs(uv.getX(i) - 0.5)));
			c[i * 3] = k;
			c[i * 3 + 1] = k * lerp(0.93, 1, k);
			c[i * 3 + 2] = k * lerp(0.9, 1, k);
		}
		g.setAttribute('color', new T.BufferAttribute(c, 3));
	}

	/* ---------- textures and materials ---------- */
	function canvas(size, draw, srgb, repeat) {
		const c = document.createElement('canvas');
		c.width = c.height = size;
		draw(c.getContext('2d'), size);
		const t = new T.CanvasTexture(c);
		if (srgb) t.colorSpace = T.SRGBColorSpace;
		if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping;
		t.anisotropy = 4;
		t.flipY = false; // glTF: v runs down

		return t;
	}
	// big warm-brown iris: dark limbal ring, soft fibres, light gathered low, deep pupil. 1 radian of eyeball = 0.256 of the texture
	const UVR = 0.5 / (112 * PI / 180);
	function iris(g, s) {
		const c = s / 2, R = 0.565 * UVR * s;
		g.fillStyle = '#f6f1ee';
		g.fillRect(0, 0, s, s);
		let gr = g.createRadialGradient(c, c, R, c, c, s * 0.36);
		gr.addColorStop(0, 'rgba(255,255,255,0)');
		gr.addColorStop(1, 'rgba(226,190,184,0.75)');
		g.fillStyle = gr;
		g.fillRect(0, 0, s, s);
		gr = g.createRadialGradient(c, c + R * 0.3, R * 0.1, c, c, R);
		gr.addColorStop(0, '#83481f');
		gr.addColorStop(0.55, '#532a13');
		gr.addColorStop(0.85, '#2c1509');
		gr.addColorStop(1, '#160a05');
		g.fillStyle = gr;
		g.shadowColor = 'rgba(40,18,8,0.8)';
		g.shadowBlur = R * 0.09;
		g.beginPath();
		g.arc(c, c, R * 0.97, 0, TAU);
		g.fill();
		g.shadowBlur = 0;
		g.save();
		g.beginPath();
		g.arc(c, c, R * 0.95, 0, TAU);
		g.clip();
		for (let i = 0; i < 84; i++) {
			const a = (i / 84) * TAU + Math.sin(i * 7.3) * 0.05, l = 0.6 + 0.35 * Math.abs(Math.sin(i * 3.1));
			g.strokeStyle = i % 3 ? 'rgba(240,170,100,0.16)' : 'rgba(18,7,2,0.28)';
			g.lineWidth = s / 260;
			g.beginPath();
			g.moveTo(c + Math.cos(a) * R * 0.4, c + Math.sin(a) * R * 0.4);
			g.lineTo(c + Math.cos(a) * R * l, c + Math.sin(a) * R * l);
			g.stroke();
		}
		gr = g.createRadialGradient(c, c + R * 0.62, 0, c, c + R * 0.55, R * 0.66);
		gr.addColorStop(0, 'rgba(236,150,78,0.6)');
		gr.addColorStop(1, 'rgba(255,186,104,0)');
		g.fillStyle = gr;
		g.fillRect(0, 0, s, s);
		gr = g.createLinearGradient(0, c - R, 0, c + R * 0.1);
		gr.addColorStop(0, 'rgba(8,3,1,0.72)');
		gr.addColorStop(1, 'rgba(8,3,1,0)');
		g.fillStyle = gr;
		g.fillRect(0, 0, s, s);
		g.restore();
		g.fillStyle = '#070303';
		g.beginPath();
		g.arc(c, c, R * 0.47, 0, TAU);
		g.fill();
	}
	// the catchlights: they stay put while the eye turns
	function glints(g, s) {
		const c = s / 2, R = 0.565 * UVR * s;
		g.fillStyle = '#000';
		g.fillRect(0, 0, s, s);
		const dot = (x, y, r, a) => {
			const gr = g.createRadialGradient(c + x * R, c + y * R, r * R * 0.72, c + x * R, c + y * R, r * R);
			gr.addColorStop(0, 'rgba(255,255,255,' + a + ')');
			gr.addColorStop(1, 'rgba(255,255,255,0)');
			g.fillStyle = gr;
			g.fillRect(0, 0, s, s);
		};
		dot(-0.34, -0.36, 0.27, 1);
		dot(0.36, 0.34, 0.12, 0.5);
	}
	const knit = (g, s) => {
		g.fillStyle = '#808080';
		g.fillRect(0, 0, s, s);
		for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
			const ox = x * 8 + (y % 2 ? 4 : 0), gr = g.createRadialGradient(ox + 4, y * 8 + 4, 0.5, ox + 4, y * 8 + 4, 4.4);
			gr.addColorStop(0, '#ffffff');
			gr.addColorStop(1, '#4a4a4a');
			g.fillStyle = gr;
			g.fillRect(ox, y * 8, 8, 8);
		}
	};
	const strands = (g, s) => {
		let r = 9;
		const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
		g.fillStyle = '#d8d8d8';
		g.fillRect(0, 0, s, s);
		g.filter = 'blur(1px)';
		for (let i = 0; i < 46; i++) {
			const x = rnd() * s;
			g.strokeStyle = rnd() > 0.5 ? 'rgba(255,255,255,' + (0.15 + rnd() * 0.35) + ')' : 'rgba(40,26,20,' + (0.12 + rnd() * 0.28) + ')';
			g.lineWidth = 2 + rnd() * 6;
			for (const o of [-s, 0, s]) {
				g.beginPath();
				g.moveTo(x + o, 0);
				g.bezierCurveTo(x + o + 5, s * 0.33, x + o - 5, s * 0.66, x + o, s);
				g.stroke();
			}
		}
	};
	// light wraps past the terminator, red furthest: his skin never shades to grey (a cheap stand-in for subsurface scattering)
	const WRAP = 'vec3 halfDir = normalize( directLight.direction + geometryViewDir );'; // the diffuse part starts here (three r187)
	function skinShade(m) {
		m.onBeforeCompile = (sh) => {
			sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', T.ShaderChunk.lights_physical_pars_fragment.replace(WRAP,
				WRAP + '\n\tvec3 wrapK = vec3( 0.34, 0.14, 0.08 );\n\tirradiance = saturate( ( dot( geometryNormal, directLight.direction ) + wrapK ) / ( 1.0 + wrapK ) ) * directLight.color;'))
				.replace('#include <color_fragment>', '#include <color_fragment>\n\tif ( ! gl_FrontFacing ) diffuseColor.rgb = vec3( 0.075, 0.012, 0.012 );'); // the inside of the mouth
		};
		m.customProgramCacheKey = () => 'faris-skin';

		return m;
	}
	function data32(fill, srgb) {
		const t = new T.DataTexture(new Uint8Array(32 * 4), 32, 1);
		if (srgb) t.colorSpace = T.SRGBColorSpace;
		t.channel = 1;
		SLOTS.forEach((s, i) => fill(t.image.data, i * 4, s));
		t.needsUpdate = true;

		return t;
	}
	const texel = (d, k, css) => { const n = parseInt(css.slice(1), 16); d[k] = n >> 16; d[k + 1] = (n >> 8) & 255; d[k + 2] = n & 255; d[k + 3] = 255; };
	function materials(hi) {
		if (!irisTex) {
			irisTex = canvas(512, iris, true);
			glintTex = canvas(256, glints, true);
			roughTex = data32((d, k, s) => { d[k] = 255; d[k + 1] = Math.round(255 * (ROUGH[s] || 0.8)); d[k + 2] = 0; d[k + 3] = 255; });
			weave = canvas(64, knit, false, true);
			weave.repeat.set(1 / 0.018, 1 / 0.018);
		}
		const q = hi ? 1 : 0;
		if (!skinMat[q]) skinMat[q] = skinShade(new T.MeshStandardMaterial({name: 'faris-skin', vertexColors: true, side: T.DoubleSide, roughness: 0.56, emissive: 0x2a0d07, emissiveIntensity: 0.35}));
		if (hi && !hairMat) hairMat = new T.MeshStandardMaterial({name: 'faris-hair', vertexColors: true, color: PLAIN.hair, roughness: 0.4, map: canvas(256, strands, true, true), side: T.DoubleSide});
		const map = irisTex.clone();     // his own copy: the gaze is its offset
		const pal = data32((d, k, s) => texel(d, k, PLAIN[s]), true);

		return {
			skin: skinMat[q], hair: hairMat, pal,
			eyes: new T.MeshStandardMaterial({name: 'faris-eyes', vertexColors: true, map, roughness: 0.12, emissive: 0xffffff, emissiveMap: glintTex, emissiveIntensity: 1.1}),
			cloth: new T.MeshStandardMaterial(Object.assign({name: 'faris-cloth', vertexColors: true, map: pal, roughness: 1, roughnessMap: roughTex, side: T.DoubleSide}, hi ? {bumpMap: weave, bumpScale: 0.35} : {}))
		};
	}

	/* ---------- poses ---------- */
	const JN = ['hips', 'spine', 'chest', 'neck', 'head', 'clavL', 'clavR', 'armL', 'elbowL', 'handL', 'armR', 'elbowR', 'handR', 'legL', 'kneeL', 'footL', 'toeL', 'legR', 'kneeR', 'footR', 'toeR'];
	const [HIPS, SPINE, CHEST, NECK, HEAD, CLAVL, CLAVR, ARML, , , ARMR, , , LEGL, , , , LEGR] = JN.map((n, i) => i);
	const FACE = ['smile', 'open', 'round', 'happy', 'sad', 'browUp', 'browIn'];
	const SN = ['hx', 'hy', 'hz', 'sq', 'lookX', 'lookY', 'wind'].concat(FACE, ['L0', 'L1', 'L2', 'L3', 'L4', 'R0', 'R1', 'R2', 'R3', 'R4']);
	const [HX, HY, HZ, SQ, LOOKX, LOOKY, WIND, SMILE] = SN.map((n, i) => i);
	const HANDL = SN.indexOf('L0'), HANDR = SN.indexOf('R0');
	// hand shapes: curl of index, middle + ring, little finger, thumb across the palm, spread
	const RELAX = [0.22, 0.30, 0.38, 0.15, 0.2], FIST = [1, 1, 1, 0.95, 0], OPEN_HAND = [0, 0, 0.04, -0.25, 1], SOFT = [0.45, 0.5, 0.55, 0.35, 0.1];

	class Pose {
		constructor() {
			this.q = JN.map(() => new T.Quaternion());
			this.s = new Float32Array(SN.length);
		}

		reset() {
			for (let i = 0; i < this.q.length; i++) this.q[i].identity();
			this.s.fill(0);
			for (let i = 0; i < 5; i++) this.s[HANDL + i] = this.s[HANDR + i] = RELAX[i];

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
	const _e = new T.Euler(), _q = new T.Quaternion(), _q2 = new T.Quaternion(), _q3 = new T.Quaternion(), _m = new T.Matrix4();
	const _a = V(), _b = V(), _c = V(), _f = V(), _n = V(), _w = V();
	const X = V(1, 0, 0), Z = V(0, 0, 1), ONE = new T.Quaternion();

	// state table, as in kids.js: loops run until replaced; one-shots have a duration and a state they hand over to
	const DEF = {
		idle: {fade: 0.3}, run: {fade: 0.18}, jump: {fade: 0.07, restart: true}, fall: {fade: 0.22}, land: {fade: 0.06, dur: 0.3, next: 'run', out: 0.16, restart: true},
		slide: {fade: 0.1, dur: 0.75, next: 'run', out: 0.2, restart: true}, stumble: {fade: 0.09, dur: 0.95, next: 'run', out: 0.25, restart: true},
		celebrate: {fade: 0.3}, sad: {fade: 0.3}, select: {fade: 0.35}, cool: {fade: 0.3}, fly: {fade: 0.35}, cuddle: {fade: 0.35}
	};
	const ADD = {laneLeft: 0.34, laneRight: 0.34, collect: 0.45};

	function build(opts = {}) {
		if (!asset) throw new Error('KC.Faris: assets3d/faris.js did not load');
		const {Spring, Tracker, ik2, cyc, rng} = KC.CharKit;
		const hi = !opts.quality || opts.quality === 'high' || opts.quality === 'auto';
		const mt = materials(hi);
		const root = new T.Group(), bank = new T.Group(), model = T.SkeletonUtils.clone(asset.scene);
		root.name = 'kid:faris';
		model.rotation.y = PI;
		root.add(bank);
		bank.add(model);
		const b = {}, meshes = {}, drop = [];
		model.traverse((o) => {
			if (o.isBone) b[o.name] = o;
			else if (o.isMesh) (/_lod1$/.test(o.name) !== hi ? (meshes[o.name.replace('_lod1', '')] = o) : drop.push(o));
			else if (o.name) b[o.name] = b[o.name] || o;
		});
		drop.forEach((o) => o.removeFromParent());
		const lod = hi ? '' : '_lod1';
		// what he wears decides which triangles are drawn: his own index over the shared vertices
		const wearing = [];
		for (const n of hi ? ['cloth', 'hair'] : ['cloth']) {
			const src = asset.mesh[n + lod].geometry, g = new T.BufferGeometry(), parts = asset.parts[n + lod];
			for (const k in src.attributes) g.setAttribute(k, src.attributes[k]);
			g.setIndex(new T.BufferAttribute(new parts[0].constructor(parts.reduce((a, p) => a + p.length, 0)), 1));
			g.boundingSphere = src.boundingSphere;
			meshes[n].geometry = g;
			wearing.push({g, parts});
		}
		for (const n in meshes) {
			const m = meshes[n];
			m.material = mt[n];
			m.castShadow = n !== 'eyes';
			m.receiveShadow = hi && n !== 'eyes';
			m.frustumCulled = false; // the hero is always on screen; skips the per-frame skinned bounds test
		}
		const skeleton = meshes.skin.skeleton;
		b.head.attach(meshes.eyes);
		const morph = FACE.map((n) => meshes.skin.morphTargetDictionary[n]), mBlink = meshes.skin.morphTargetDictionary.blink, mHalf = meshes.skin.morphTargetDictionary.blinkHalf;

		// anchors: plain objects on the bones, like the old rig's
		const at = (bone, x, y, z) => { const o = new T.Object3D(); o.position.set(x, y, z); b[bone].add(o); return o; };
		const cuddle = at('chest', 0.06, -0.035, 0.195);
		cuddle.rotation.set(0, PI, 0.6); // so a model built facing -Z (the cat) looks the way he looks; cradled aslant, clear of his face
		const headC = at('head', 0, 0.16, 0.0);

		/* ----- his proportions, read from the skeleton ----- */
		const P0 = {};
		for (const n of ['hips', 'spine', 'chest', 'neck', 'head', 'clavL', 'armL', 'elbowL', 'handL', 'legL', 'kneeL', 'footL']) P0[n] = b[n].position.clone();
		const UPPER = P0.elbowL.length(), FORE = P0.handL.length(), THIGH = P0.kneeL.length(), SHIN = P0.footL.length(), HIPX = P0.legL.x;
		const HIPY = P0.hips.y, A = HIPY + P0.legL.y - THIGH - SHIN, ls = (THIGH + SHIN) / 0.445;
		const SHX = P0.clavL.x + P0.armL.x, SHY = P0.clavL.y + P0.armL.y;              // the shoulder in the chest's space
		const R0 = new T.Quaternion().setFromUnitVectors(_a.copy(P0.elbowL).normalize(), _b.set(0, -1, 0)); // rest arm -> hanging, his left
		const REST = {L: R0, R: R0.clone().invert()}, INV = {L: REST.R, R: REST.L};
		const CH_D = 0.078;                                                            // his chest's half depth

		/* ----- pose helpers (all write into p; no allocations) ----- */
		const hipsP = V(), chestP = V(), chestQ = new T.Quaternion();
		// hips offset; hips yaw, pitch, roll; then the same for the back, shared between the waist and the chest
		const body = (p, hx, hy, hz, hY, hP, hR, sY, sP, sR) => {
			p.s[HX] = hx;
			p.s[HY] = hy;
			p.s[HZ] = hz;
			p.q[HIPS].setFromEuler(_e.set(hP, hY, hR, 'YXZ'));
			p.q[SPINE].setFromEuler(_e.set(sP * 0.45, sY * 0.4, sR * 0.45, 'YXZ'));
			p.q[CHEST].setFromEuler(_e.set(sP * 0.55, sY * 0.6, sR * 0.55, 'YXZ'));
			hipsP.set(hx, HIPY + hy, hz);
			_q.copy(p.q[HIPS]).multiply(p.q[SPINE]);
			chestP.copy(P0.spine).applyQuaternion(p.q[HIPS]).add(hipsP).add(_a.copy(P0.chest).applyQuaternion(_q));
			chestQ.copy(_q).multiply(p.q[CHEST]);
		};
		// shoulders: up (shrug) and forward
		const shrug = (p, s, up, fw) => p.q[s > 0 ? CLAVL : CLAVR].setFromEuler(_e.set(0, -s * fw, s * up, 'YXZ'));
		const shoulder = (p, s, out) => out.set(s * P0.armL.x, P0.armL.y, P0.armL.z).applyQuaternion(p.q[s > 0 ? CLAVL : CLAVR]).add(_w.set(s * P0.clavL.x, P0.clavL.y, P0.clavL.z));
		// wrist target + elbow pole; local = in the chest's space instead of model space
		const arm = (p, s, tx, ty, tz, px, py, pz, local) => {
			const a = s > 0 ? ARML : ARMR;
			_b.set(tx, ty, tz);
			_c.set(px, py, pz);
			if (!local) {
				_q.copy(chestQ).invert();
				_b.sub(chestP).applyQuaternion(_q);
				_c.applyQuaternion(_q);
			}
			_b.sub(shoulder(p, s, _a));
			_q2.copy(p.q[s > 0 ? CLAVL : CLAVR]).invert();
			_b.applyQuaternion(_q2);
			_c.applyQuaternion(_q2);
			p.q[a + 1].setFromAxisAngle(X, ik2(UPPER, FORE, _b, _c, true, p.q[a]));
			p.q[a + 2].identity();
		};
		const armFK = (p, s, swing, out, twist, bend) => {
			const a = s > 0 ? ARML : ARMR;
			p.q[a].setFromEuler(_e.set(-swing, -s * twist, s * out, 'XZY'));
			p.q[a + 1].setFromAxisAngle(X, -bend);
			p.q[a + 2].identity();
		};
		const keep = [new T.Quaternion(), new T.Quaternion(), new T.Quaternion()];
		// blends from the arm's pose so far to a hand raised clear of his head; w 0..1
		const raise = (p, s, x, y, z, w) => {
			const a = s > 0 ? ARML : ARMR;
			for (let i = 0; i < 3; i++) keep[i].copy(p.q[a + i]);
			arm(p, s, s * x, SHY + y, z, s, -0.5, -0.3, true);
			handAim(p, s, s * 0.12, 1, 0, 0, 0, 1);
			for (let i = 0; i < 3; i++) p.q[a + i].copy(_q3.slerpQuaternions(keep[i], p.q[a + i], w));
		};
		// point the fingers along f with the palm facing n (model space)
		const handAim = (p, s, fx, fy, fz, nx, ny, nz, w = 1) => {
			const a = s > 0 ? ARML : ARMR;
			_f.set(-fx, -fy, -fz).normalize();
			_n.set(nx, ny, nz).addScaledVector(_f, -(nx * _f.x + ny * _f.y + nz * _f.z)).normalize();
			if (s > 0) _n.negate();
			_c.crossVectors(_n, _f);
			_q.setFromRotationMatrix(_m.makeBasis(_n, _f, _c));
			_q2.copy(chestQ).multiply(p.q[s > 0 ? CLAVL : CLAVR]).multiply(p.q[a]).multiply(p.q[a + 1]).invert();
			p.q[a + 2].slerp(_q.premultiply(_q2), w);
		};
		const hand = (p, s, shape, w = 1) => {
			const o = s > 0 ? HANDL : HANDR;
			for (let i = 0; i < 5; i++) p.s[o + i] += (shape[i] - p.s[o + i]) * w;
		};
		// ankle target + knee pole in model space; the foot keeps a model-space pitch (toe down +) and yaw; bend: how far the toes give
		const leg = (p, s, tx, ty, tz, px, py, pz, pitch = 0, yaw = 0, bend = 0) => {
			const l = s > 0 ? LEGL : LEGR;
			_a.set(s * HIPX, 0, 0).applyQuaternion(p.q[HIPS]).add(hipsP);
			_q.copy(p.q[HIPS]).invert();
			_b.set(tx, ty, tz).sub(_a).applyQuaternion(_q);
			_c.set(px, py, pz).applyQuaternion(_q);
			p.q[l + 1].setFromAxisAngle(X, ik2(THIGH, SHIN, _b, _c, false, p.q[l]));
			_q2.copy(p.q[HIPS]).multiply(p.q[l]).multiply(p.q[l + 1]).invert();
			p.q[l + 2].setFromEuler(_e.set(pitch, yaw, 0, 'YXZ')).premultiply(_q2);
			p.q[l + 3].setFromAxisAngle(X, -bend);
		};
		const legFK = (p, s, flex, out, twist, bend, pitch = 0) => {
			const l = s > 0 ? LEGL : LEGR;
			p.q[l].setFromEuler(_e.set(-flex, s * twist, s * out, 'XZY'));
			p.q[l + 1].setFromAxisAngle(X, bend);
			p.q[l + 2].setFromAxisAngle(X, pitch);
		};
		const stand = (p, wide, toe) => {
			leg(p, 1, HIPX * wide, A, 0.004, 0.2, 0, 1, 0, toe);
			leg(p, -1, -HIPX * wide, A, 0.004, -0.2, 0, 1, 0, -toe);
		};
		// stab 1 = the head keeps a model-space direction, 0 = it rides the chest; the neck takes a third
		const headLook = (p, yaw, pitch, roll, stab) => {
			_q.setFromEuler(_e.set(pitch, yaw, roll, 'YXZ'));
			_q2.copy(chestQ).invert().multiply(_q);
			_q.slerp(_q2, stab);
			p.q[NECK].copy(ONE).slerp(_q, 0.35);
			p.q[HEAD].copy(p.q[NECK]).invert().multiply(_q);
		};
		const face = (p, smile, open = 0, happy = 0, round = 0, browUp = 0, browIn = 0, sad = 0) => {
			const s = p.s;
			s[SMILE] = smile; s[SMILE + 1] = open; s[SMILE + 2] = round; s[SMILE + 3] = happy; s[SMILE + 4] = sad; s[SMILE + 5] = browUp; s[SMILE + 6] = browIn;
		};

		/* ----- the run: the planted foot travels back at the ground's speed, the rest of the cycle is flight and recovery ----- */
		// recovery keys over q = 0 (toe-off) .. 1 (next contact): ankle forward, ankle height, foot pitch
		const RZ = [[0, -0.21], [0.09, -0.32], [0.22, -0.34], [0.36, -0.20], [0.52, 0.06], [0.68, 0.25], [0.83, 0.31], [0.93, 0.27], [1, 0.19]];
		const RY = [[0, 0.075], [0.09, 0.15], [0.22, 0.27], [0.36, 0.33], [0.52, 0.29], [0.68, 0.19], [0.83, 0.085], [0.93, 0.03], [1, 0]];
		const RP = [[0, 0.85], [0.09, 1.15], [0.22, 1.35], [0.36, 1.1], [0.52, 0.5], [0.68, -0.05], [0.83, -0.3], [0.93, -0.24], [1, -0.12]];
		const key = (K, x) => { // open curve with straight-line ends
			let i = 1;
			while (i < K.length - 1 && K[i][0] < x) i++;
			const a = K[Math.max(0, i - 2)], p1 = K[i - 1], p2 = K[i], d = K[Math.min(K.length - 1, i + 1)], h = p2[0] - p1[0], t = (x - p1[0]) / h;
			const m1 = ((p2[1] - a[1]) / (p2[0] - a[0])) * h, m2 = ((d[1] - p1[1]) / (d[0] - p1[0])) * h, t2 = t * t, t3 = t2 * t;

			return (2 * t3 - 3 * t2 + 1) * p1[1] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[1] + (t3 - t2) * m2;
		};
		const STANCE = 0.40; // from contact to toe-off, in the same units as RZ
		const cadence = (k) => 2.35 * (0.66 + 0.34 * k); // strides per second
		const duty = (k) => clamp((STANCE * ls) / ((9 + ((k - 1) / 0.8) * 11) * (1 / cadence(k))) , 0.115, 0.3);
		const runPose = (p, ph, k, trip) => {
			const df = duty(k), S = 1 + 0.06 * (k - 1);
			// lowest just after a foot lands, highest in mid flight
			const bob = -0.026 * Math.cos(2 * TAU * (ph - df * 0.62)) - 0.008 * Math.cos(4 * TAU * (ph - df * 0.62));
			const c1 = Math.cos(TAU * (ph - 0.02)); // +1: his left foot in front
			const lean = 0.2 + 0.06 * (k - 1) + 0.5 * trip;
			const hipYaw = -0.2 * c1, side = Math.cos(TAU * (ph - df * 0.6));
			const hipRoll = 0.085 * side;
			body(p, 0.012 * side, (-0.050 - 0.05 * trip) + bob, 0.012, hipYaw, lean * 0.5, hipRoll, -hipYaw * 2.15, lean * 0.6 + 0.03 * Math.cos(2 * TAU * (ph - df)), -hipRoll * 1.5);
			for (let s = 1; s >= -1; s -= 2) {
				let u = ph + (s > 0 ? 0 : 0.5);
				u -= Math.floor(u);
				let z, y, pit, bend = 0;
				if (u < df) {
					const t = u / df;
					z = 0.19 - STANCE * t;
					pit = -0.12 * (1 - smooth(0, 0.35, t)) + 0.85 * smooth(0.45, 1, t);
					y = 0.075 * smooth(0.45, 1, t);
					bend = Math.max(0, pit) * 0.9;
				} else {
					const q = (u - df) / (1 - df);
					z = key(RZ, q);
					y = key(RY, q);
					pit = key(RP, q);
					bend = 0.75 * (1 - smooth(0, 0.12, q));
				}
				leg(p, s, s * HIPX * 0.62, A + y * ls * (0.92 + 0.12 * k) * (1 - 0.5 * trip), z * ls * S + 0.004, s * 0.10, 0, 1, pit, s * 0.04, bend);
				if (trip > 0.5) continue;
				const sw = Math.cos(TAU * (u - 0.03)); // +1 with this side's foot in front: the arm is back
				shrug(p, s, 0.05 - 0.05 * sw, -0.16 * sw);
				armFK(p, s, 0.22 - 0.86 * sw, 0.24 + 0.10 * (0.5 + 0.5 * sw), 0.34 - 0.22 * sw, 1.62 - 0.34 * Math.cos(TAU * (u - 0.12)));
				hand(p, s, SOFT);
				hand(p, s, FIST, 0.72);
			}
			headLook(p, hipYaw * 0.12, 0.02 - 0.22 * trip + 0.035 * Math.cos(2 * TAU * (ph - df * 0.2)), 0.05 * Math.sin(TAU * ph), 0.86);
			face(p, 0.75, 0.22 + 0.1 * (k - 1), 0.12, 0, 0.15);
			p.s[WIND] = 0.55 + 0.35 * (k - 1);
		};
		const sit = (p, amt) => {
			for (let s = 1; s >= -1; s -= 2) leg(p, s, s * HIPX * (1 + 0.9 * amt), A + 0.004 * amt, (0.01 + (0.27 + (s > 0 ? 0.03 : 0)) * amt) * ls, s * 0.7, 1, 0.4, -0.35 * amt, s * (0.15 + 0.2 * amt));
		};
		const SITY = 0.088 - HIPY; // seat on the ground

		let phase = 0, speed = 1;
		const ST = {
			idle(p, t) {
				// weight from foot to foot, a breath, a look around, now and then up on his toes
				const br = Math.sin(t * 2.1), r = Math.sin(t * 1.05), r2 = smooth(-0.6, 0.6, r) * 2 - 1;
				const tip = smooth(0.965, 1, Math.sin(t * 0.7 - 1.2));
				body(p, 0.017 * r2, -0.007 - 0.003 * br + 0.02 * tip, 0, 0.05 * r2, 0.015, 0.05 * r2, -0.04 * r2, -0.015 + 0.014 * br, -0.075 * r2);
				for (let s = 1; s >= -1; s -= 2) leg(p, s, s * HIPX * 1.22, A + 0.02 * tip, 0.004 + 0.012 * (s * r2 < 0 ? -s * r2 : 0), s * 0.2, 0, 1, 0.4 * tip, s * (0.17 + 0.05 * Math.max(0, -s * r2)), 0.4 * tip);
				for (let s = 1; s >= -1; s -= 2) {
					shrug(p, s, 0.03 * br + 0.10 * tip, 0);
					armFK(p, s, 0.06 + 0.08 * s * r + 0.5 * tip, 0.20 + 0.02 * br + 0.35 * tip, 0.25, 0.32 + 0.06 * br);
				}
				const lk = Math.sin(t * 0.43) + 0.5 * Math.sin(t * 1.13);
				headLook(p, 0.24 * smooth(-0.9, 0.9, lk) * 2 - 0.24, -0.045 + 0.02 * br, 0.05 * Math.sin(t * 0.6 + 1) - 0.03 * r2, 0.75);
				p.s[LOOKX] = 0.10 * lk;
				face(p, 0.32 + 0.12 * Math.sin(t * 0.5), 0, 0.05, 0, 0.12 + 0.2 * tip);
			},
			run(p) {
				runPose(p, phase, speed, 0);
			},
			jump(p, t) {
				// push off long and stretched, then tuck with both fists up
				const u = smooth(0.02, 0.24, t), k = 1 - smooth(0, 0.12, t);
				body(p, 0, 0.01 * k, 0, 0.10 * u, 0.10 * k - 0.05 * u, 0, -0.16 * u, -0.14 * k + 0.06 * u, 0);
				legFK(p, 1, lerp(-0.25, 1.32, u), 0.12, 0, lerp(0.10, 1.75, u), lerp(0.85, 0.25, u));
				legFK(p, -1, lerp(-0.35, 0.62, u), 0.12, 0, lerp(0.10, 1.95, u), lerp(0.85, 0.65, u));
				for (let s = 1; s >= -1; s -= 2) {
					shrug(p, s, 0.4 * u, 0);
					armFK(p, s, -0.5, 0.35, 0, 0.75);
					raise(p, s, 0.232, s > 0 ? 0.135 : 0.175, 0.06, u);
					hand(p, s, s > 0 ? OPEN_HAND : FIST);
				}
				headLook(p, 0, -0.16, 0, 0.7);
				face(p, 0.9, 0.75, 0, 0, 0.55);
				p.s[SQ] = 0.07 * (1 - u);
				p.s[WIND] = 0.5;
			},
			fall(p, t) {
				// arms out like wings, legs reaching for the ground
				const w = Math.sin(t * 9), w2 = Math.cos(t * 9);
				body(p, 0, 0, 0, 0.08 * w, 0.06, 0.04 * w, -0.14 * w, 0.08, 0.05 * w);
				legFK(p, 1, 0.62 + 0.08 * w, 0.14, 0, 0.7 - 0.12 * w, 0.1);
				legFK(p, -1, 0.18 - 0.08 * w, 0.16, 0, 0.95 + 0.12 * w, 0.5);
				for (let s = 1; s >= -1; s -= 2) {
					shrug(p, s, 0.22, 0);
					armFK(p, s, 0.4 + s * 0.22 * w2, 1.35 + s * 0.16 * w, 0.4, 0.45 - s * 0.12 * w);
					hand(p, s, OPEN_HAND);
				}
				headLook(p, 0, 0.2, 0.04 * w, 0.7);
				p.s[LOOKY] = -0.14;
				face(p, 0.5, 0.5, 0, 0.35, 0.6);
				p.s[WIND] = 0.45;
			},
			land(p, t) {
				const e = t / 0.3, c = e < 0.2 ? 1 - (1 - e / 0.2) ** 2 : 1 - smooth(0.2, 1, e);
				body(p, 0, (-0.03 - 0.125 * c) * ls, 0, 0, 0.12 + 0.18 * c, 0, 0, 0.08 + 0.24 * c, 0);
				leg(p, 1, HIPX * 1.25, A, 0.09 * ls, 0.3, 0, 1, 0, 0.12);
				leg(p, -1, -HIPX * 1.25, A + 0.014, -0.07 * ls, -0.3, 0, 1, 0.3, -0.12, 0.3);
				for (let s = 1; s >= -1; s -= 2) {
					shrug(p, s, 0.12 * c, 0.1 * c);
					armFK(p, s, 0.35 - 0.75 * c, 0.4 + 0.45 * c, 0, 0.75);
					hand(p, s, OPEN_HAND, c);
				}
				headLook(p, 0, 0.06 + 0.1 * c, 0, 0.85);
				face(p, 0.8, 0.2, 0.35 * c, 0, 0);
				p.s[SQ] = -0.085 * c;
				p.s[WIND] = 0.3;
			},
			slide(p, t) {
				// feet first on one hip, a hand trailing behind, the other up for balance
				const w = Math.sin(t * 17) * 0.004, inn = smooth(0, 0.12, t);
				body(p, 0, lerp(-0.12, 0.098 - HIPY, inn) + w, -0.05 * inn, 0.16, -1.25 * inn, 0.10, -0.16, 0.29 * inn, 0);
				leg(p, -1, -HIPX * 0.9, A + 0.022, 0.42 * ls, -0.2, 1, 0.3, -0.6, -0.12);
				leg(p, 1, HIPX * 1.7, A - 0.012, 0.13 * ls, 0.75, 1, 0.3, 0.05, 0.4);
				shrug(p, 1, 0.15, -0.2);
				arm(p, 1, 0.205, 0.045, -0.27, 0.6, 0.35, -1);
				handAim(p, 1, 0.35, -0.2, -1, 0, -1, -0.2);
				hand(p, 1, OPEN_HAND);
				shrug(p, -1, 0.15, 0.1);
				armFK(p, -1, 1.25 + 0.12 * Math.sin(t * 8), 0.75, 0, 0.45);
				hand(p, -1, OPEN_HAND, 0.8);
				headLook(p, 0, -0.08, 0.05, 1);
				face(p, 1, 0.7, 0.3, 0, 0.25);
				p.s[WIND] = 1;
			},
			stumble(p, t) {
				const e = t / 0.95, trip = smooth(0, 0.16, e) * (1 - smooth(0.5, 1, e));
				runPose(p, phase, speed * 0.8, trip);
				const a = t * 14;
				for (let s = 1; s >= -1; s -= 2) {
					const w = Math.sin(a + (s > 0 ? 0 : 2.4)); // windmills
					shrug(p, s, 0.2 * trip, 0);
					armFK(p, s, 0.7 + 1.1 * w, 0.95, 0, 0.35);
					hand(p, s, OPEN_HAND);
				}
				const ok = smooth(0.65, 1, e);
				face(p, 0.8 * ok, 0.4, 0, 0.9 * (1 - ok), 0.9 * (1 - ok), 0.3 * (1 - ok));
			},
			celebrate(p, t) {
				// jumps for joy: crouch, up, fists in the air
				const T0 = 0.64, u = (t % T0) / T0, tilt = Math.sin((TAU * t) / (2 * T0));
				const air = u > 0.28 ? Math.sin((PI * (u - 0.28)) / 0.72) : 0, cr = u < 0.28 ? Math.sin((PI * u) / 0.28) : 0;
				body(p, 0, 0.11 * air - 0.055 * cr - 0.01, 0, 0.14 * tilt, 0.03 + 0.16 * cr, 0, 0, -0.10 + 0.14 * cr, 0.08 * tilt);
				for (let s = 1; s >= -1; s -= 2) {
					leg(p, s, s * HIPX * (1.35 + 0.35 * air), A + 0.10 * air, -0.05 * air, s * 0.35, 0, 1, 0.75 * air, s * 0.2);
					shrug(p, s, 0.42 - 0.2 * cr, 0);
					arm(p, s, s * (0.215 - 0.02 * air), SHY + 0.135 + 0.045 * air - 0.05 * cr, 0.045, s, -0.5, -0.3, true);
					handAim(p, s, s * 0.12, 1, 0, 0, 0, 1);
					hand(p, s, FIST);
				}
				headLook(p, 0, -0.15 + 0.1 * cr, 0.12 * tilt, 0.35);
				face(p, 1, 0.95, 0.55, 0, 0.35);
				p.s[SQ] = 0.035 * air - 0.05 * cr;
			},
			cool(p, t) {
				// arms folded, a nod to the beat, one foot tapping
				const inn = smooth(0, 0.35, t), beat = Math.sin(t * 5.4), b2 = Math.sin(t * 2.7);
				body(p, 0.014 * inn, -0.008 - 0.007 * Math.abs(beat), 0, 0.12, -0.04, 0.045, -0.16 + 0.05 * b2, -0.06, -0.06);
				leg(p, 1, HIPX * 1.2, A, -0.01, 0.2, 0, 1, 0, 0.2);
				leg(p, -1, -HIPX * 1.55, A, 0.05, -0.3, 0, 1, -0.28 * Math.max(0, beat), -0.4);
				shrug(p, 1, 0.08, 0.12);
				shrug(p, -1, 0.08, 0.12);
				arm(p, 1, lerp(0.14, -0.045, inn), 0.028, CH_D + 0.052, 0.8, -0.65, 0.1, true);
				arm(p, -1, lerp(-0.14, 0.050, inn), 0.052, CH_D + 0.030, -0.8, -0.65, 0.1, true);
				handAim(p, 1, -1, 0.12, -0.12, 0, 0, -1);
				handAim(p, -1, 1, 0.25, -0.25, 0, 0, -1);
				hand(p, 1, SOFT, 0.7);
				hand(p, -1, SOFT, 0.7);
				headLook(p, 0.12 * b2, -0.06 + 0.055 * beat, 0.09 * b2, 0.6);
				p.s[LOOKX] = 0.12 * b2;
				face(p, 0.8, 0, 0.15, 0, 0.45 * smooth(0.2, 0.9, b2));
			},
			select(p, t) {
				// bounces on his toes and waves
				const bo = Math.abs(Math.sin(t * 3.2)), w = Math.sin(t * 8.5), sw = Math.sin(t * 1.6);
				body(p, 0.010 * sw, 0.020 * bo - 0.008, 0, 0.05 * sw, 0.02, 0.03 * sw, -0.06 * sw, -0.05, -0.05 * sw);
				for (let s = 1; s >= -1; s -= 2) leg(p, s, s * HIPX * 1.28, A + 0.020 * bo, 0, s * 0.2, 0, 1, 0.42 * bo, s * 0.18, 0.42 * bo);
				shrug(p, -1, 0.34, 0);
				arm(p, -1, -0.215 - 0.03 * w, SHY + 0.115, 0.055, -1, -0.7, -0.1, true);
				handAim(p, -1, -0.12 - 0.38 * w, 1, 0.06, 0, 0, 1);
				hand(p, -1, OPEN_HAND);
				shrug(p, 1, 0.04 * bo, 0);
				armFK(p, 1, 0.1 + 0.15 * bo, 0.30 + 0.12 * bo, 0.2, 0.45);
				headLook(p, 0.05 * sw, -0.07, -0.07 + 0.05 * sw, 0.7);
				face(p, 0.95, 0.35 + 0.35 * smooth(0, 1, Math.sin(t * 1.3)), 0.35 * smooth(0.4, 0.9, Math.sin(t * 1.3)), 0, 0.3);
			},
			sad(p, t) {
				// plops down, rubs his head, then looks up and smiles: never hurt
				const st = smooth(0, 0.5, t), tb = Math.max(0, t - 0.42), plop = Math.exp(-tb * 9) * Math.sin(tb * 24) * 0.014 * (t > 0.42 ? 1 : 0);
				const rub = smooth(0.5, 0.95, t) * (1 - smooth(2.3, 2.8, t)), ok = smooth(2.4, 3.1, t), sw = Math.sin(t * 1.3) * ok;
				body(p, 0, lerp(-0.01, SITY, st) + plop, -0.06 * st, 0, lerp(0.1, -0.14, st), 0, 0, lerp(0.05, 0.42 - 0.2 * ok, st), 0.04 * sw);
				sit(p, st);
				headLook(p, 0.1 * sw, lerp(0.05, 0.26, st) * (1 - ok) - 0.10 * ok, 0.10 * rub + 0.05 * sw, 0.85);
				shrug(p, 1, 0.05, 0);
				arm(p, 1, 0.155, lerp(0.40, 0.045, st), -0.02 - 0.08 * st, 0.6, 0.2, -1);
				handAim(p, 1, 0.5, -0.4 * (1 - st), -0.6, 0, -1, 0, st);
				hand(p, 1, OPEN_HAND, st);
				shrug(p, -1, 0.35 * rub, 0);
				// beside his head, on the hair above the ear
				arm(p, -1, lerp(-0.155, -0.150, rub), lerp(-0.13, SHY + 0.215 + 0.010 * Math.sin(t * 11), rub), lerp(0.10, 0.005 + 0.010 * Math.cos(t * 11), rub), -1, -0.2, -0.2, true);
				handAim(p, -1, 0.5, 1, 0, 1, -0.4, 0, rub);
				hand(p, -1, OPEN_HAND, 0.4 + 0.3 * rub);
				p.s[LOOKY] = -0.12 * (1 - ok);
				face(p, 0.95 * ok, 0.1 * ok, 0.1 * ok, 0, 0, 0.9 * (1 - ok), 0.7 * (1 - ok) * st);
			},
			fly(p, t) {
				// hangs from the balloon string in his right hand, legs pedalling the air
				const s1 = Math.sin(t * 1.4), k1 = Math.sin(t * 3.2);
				body(p, 0, 0, 0, 0.10 * s1, 0.05, 0.06 * s1 - 0.03, 0.08, -0.08, -0.05 * s1 + 0.06);
				legFK(p, 1, 0.4 + 0.34 * k1, 0.07, 0, 0.7 - 0.3 * k1, 0.45);
				legFK(p, -1, 0.4 - 0.34 * k1, 0.07, 0, 0.7 + 0.3 * k1, 0.45);
				shrug(p, -1, 0.45, 0);
				raise(p, -1, 0.225, 0.205, 0.03, 1);
				hand(p, -1, FIST);
				shrug(p, 1, 0.1, 0);
				armFK(p, 1, 0.15, 1.1 + 0.16 * s1, 0, 0.35);
				hand(p, 1, OPEN_HAND);
				headLook(p, 0.25 * Math.sin(t * 0.7), -0.1, 0, 0.6);
				face(p, 0.95, 0.55, 0.1, 0, 0.45);
				p.s[WIND] = 0.35;
			},
			cuddle(p, t) {
				// sits and hugs the cat to his chest, cheek down, rocking
				const st = smooth(0, 0.45, t), rock = Math.sin(t * 2.2) * st;
				body(p, 0.01 * rock, lerp(-0.01, SITY, st), -0.05 * st, 0, lerp(0, -0.12, st), 0.03 * rock, 0, lerp(0.05, 0.24, st), 0.05 * rock);
				sit(p, st);
				for (let s = 1; s >= -1; s -= 2) {
					shrug(p, s, 0.08, 0.3);
					arm(p, s, s * 0.082, 0.012 + (s > 0 ? 0.035 : -0.02), CH_D + 0.150, s, -0.75, 0.1, true);
					handAim(p, s, -s * 0.8, 0.15, 0.35, 0, 0, -1);
					hand(p, s, SOFT, 0.6);
				}
				headLook(p, 0, 0.10, 0.17 + 0.04 * rock, 0.3);
				face(p, 0.9, 0, 0.95 * st, 0, 0, 0.25);
			}
		};

		// short flourishes layered on whatever is playing; e rises 0 -> 1 -> 0
		const additive = (p, name, e) => {
			if (name === 'collect') {
				p.q[CLAVR].slerp(_q.setFromAxisAngle(Z, -0.4), e);
				raise(p, -1, 0.228, 0.19, 0.05, e);
				hand(p, -1, FIST, e);
				p.s[HY] += 0.02 * e;
				p.s[SMILE] = lerp(p.s[SMILE], 1, e);
				p.s[SMILE + 1] = Math.max(p.s[SMILE + 1], 0.6 * e);

				return;
			}
			const d = name === 'laneLeft' ? 1 : -1; // model +X is his left
			p.q[SPINE].multiply(_q.setFromEuler(_e.set(0, d * 0.10 * e, -d * 0.08 * e, 'YXZ')));
			p.q[CHEST].multiply(_q);
			p.q[HEAD].multiply(_q.setFromEuler(_e.set(0, d * 0.26 * e, -d * 0.08 * e, 'YXZ')));
			p.q[d > 0 ? ARMR : ARML].premultiply(_q.setFromAxisAngle(Z, -d * 0.6 * e));
			p.s[HX] += d * 0.022 * e;
			p.s[HY] += 0.018 * e;
			p.s[LOOKX] += d * 0.3 * e;
		};

		/* ----- runtime ----- */
		const cur = new Pose().reset(), from = new Pose().reset(), tgt = new Pose().reset();
		let state = 'idle', stT = 0, fadeT = 1, fadeD = 0.2, durOver = 0, nextOver = null, addName = null, addT = 0, lean = 0, leanTo = 0;
		const rnd = rng(41);
		let blinkIn = 1.2, blinkT = -1, dartIn = 2.6, dartX = 0, dartY = 0, lookX = 0, lookY = 0;
		const bones = JN.map((n) => b[n]);
		const fing = ['L', 'R'].map((n) => ({s: n === 'L' ? 1 : -1, i0: b['f0a' + n], i1: b['f0b' + n], m0: b['f1a' + n], m1: b['f1b' + n], p0: b['f2a' + n], t0: b['tha' + n], t1: b['thb' + n]}));
		const twist = [b.twistL, b.twistR], AXIS = {L: P0.handL.clone().normalize(), R: V(-P0.handL.x, P0.handL.y, P0.handL.z).normalize()};
		const tracker = new Tracker(headC), hairX = new Spring(150, 9), hairZ = new Spring(140, 9), packS = new Spring(170, 10), capeS = new Spring(45, 5.5), cheek = new Spring(320, 13);
		const on = {};
		let caped = false, stream = 0, capeT = 0;

		function apply(dt) {
			const s = cur.s;
			for (let i = 0; i < bones.length; i++) bones[i].quaternion.copy(cur.q[i]);
			// the arms' poses are written for arms that hang; the model rests with them 35 degrees out
			for (let i = 0; i < 2; i++) {
				const n = i ? 'R' : 'L', a = i ? ARMR : ARML, r = REST[n], v = INV[n];
				bones[a].quaternion.multiply(r);
				bones[a + 1].quaternion.premultiply(v).multiply(r);
				const h = bones[a + 2].quaternion.premultiply(v).multiply(r);
				// part of the hand's roll is taken by the forearm, so the wrist never wrings
				const ax = AXIS[n], d = h.x * ax.x + h.y * ax.y + h.z * ax.z, l = Math.hypot(d, h.w) || 1;
				_q3.set((ax.x * d) / l, (ax.y * d) / l, (ax.z * d) / l, h.w / l);
				if (_q3.w < 0) _q3.set(-_q3.x, -_q3.y, -_q3.z, -_q3.w);
				twist[i].quaternion.copy(ONE).slerp(_q3, 0.55);
			}
			b.hips.position.set(s[HX], HIPY + s[HY], s[HZ]);
			lean += (leanTo - lean) * (1 - Math.exp(-dt * 12));
			bank.rotation.z = -lean * 0.22;
			bank.rotation.y = -lean * 0.2;

			// what the body did to the head this frame (model space), for everything that lags behind
			const acc = tracker.update(dt), e = model.matrixWorld.elements;
			const ax = acc.x * e[0] + acc.y * e[1] + acc.z * e[2], ay = acc.x * e[4] + acc.y * e[5] + acc.z * e[6], az = acc.x * e[8] + acc.y * e[9] + acc.z * e[10];
			const wind = s[WIND];
			b.locks.rotation.x = hairZ.step(dt, az * 0.9 - ay * 0.9, 0.24) * 0.8 - wind * 0.07 + Math.sin(stT * 13) * 0.018 * wind;
			b.locks.rotation.z = hairX.step(dt, -ax * 0.9, 0.24) * 0.7 + Math.sin(stT * 9.1) * 0.014 * wind;
			const ch = cheek.step(dt, -ay * 1.1, 0.25), sq = 1 + s[SQ] - ch * 0.05, inv = 1 / Math.sqrt(sq);
			bank.scale.set(inv, sq, inv);
			if (caped) {
				// streams out when he moves, hangs and sways when he stands; the lower half lags the upper
				const moving = state === 'run' || state === 'jump' || state === 'fall' || state === 'fly' || state === 'stumble';
				stream += ((moving ? 0.62 + 0.28 * speed : 0.03) - stream) * (1 - Math.exp(-dt * 5));
				capeT += dt * (4 + 7 * stream);
				const cs = clamp(capeS.step(dt, -ay * 1.1 + az * 0.6, 0.6) * 1.1, -0.06, 0.6), sitting = state === 'sad' || state === 'cuddle' || state === 'slide';
				b.back0.rotation.x = stream + cs + Math.sin(capeT) * 0.10 * stream + (sitting ? 0.5 : 0);
				b.back1.rotation.x = -0.28 * stream + 0.6 * cs + Math.sin(capeT - 1.5) * 0.30 * stream + (sitting ? 0.4 : 0);
				b.back0.rotation.z = lean * 0.2 + Math.sin(capeT * 0.63) * 0.05 * stream;
				b.back1.rotation.z = Math.sin(capeT * 0.63 - 1.2) * 0.09 * stream;
			} else {
				b.back0.rotation.x = Math.max(-0.02, packS.step(dt, -ay * 1.1 + az * 0.5, 0.4) * 0.6);
				b.back0.rotation.z = b.back1.rotation.x = b.back1.rotation.z = 0;
			}

			// hands
			for (let i = 0; i < 2; i++) {
				const F = fing[i], o = i ? HANDR : HANDL, k = -F.s, sp = s[o + 4];
				F.i0.rotation.set(-0.20 * sp, 0, k * s[o] * 1.5);
				F.i1.rotation.z = k * s[o] * 1.75;
				F.m0.rotation.set(0.05 * sp, 0, k * s[o + 1] * 1.55);
				F.m1.rotation.z = k * s[o + 1] * 1.75;
				F.p0.rotation.set(0.24 * sp + 0.3 * s[o + 2], 0, k * s[o + 2] * 2.45); // one bone: it folds all the way at the knuckle
				// the thumb swings about the hand's length: out, or across the palm
				F.t0.quaternion.setFromAxisAngle(AXIS[i ? 'R' : 'L'], F.s * s[o + 3] * 0.75);
				F.t1.quaternion.setFromAxisAngle(AXIS[i ? 'R' : 'L'], F.s * Math.max(0, s[o + 3]) * 1.6);
			}

			// face: blinks and little eye darts happen by themselves
			blinkIn -= dt;
			if (blinkIn <= 0 && blinkT < 0) {
				blinkT = 0;
				blinkIn = rnd() < 0.18 ? 0.22 : 1.8 + rnd() * 3.4;
			}
			let bl = 0;
			if (blinkT >= 0) {
				blinkT += dt;
				if (blinkT >= 0.19) blinkT = -1;
				else bl = Math.min(1, 1.25 * Math.sin((PI * blinkT) / 0.19));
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
			mt.eyes.map.offset.set(-clamp(lookX, -0.34, 0.34) * UVR, clamp(lookY, -0.2, 0.2) * UVR);
			const mi = meshes.skin.morphTargetInfluences;
			for (let i = 0; i < FACE.length; i++) mi[morph[i]] = s[SMILE + i];
			mi[morph[0]] = clamp(s[SMILE] + ch * 0.8, 0, 1.05);
			// the lids close through a half-way shape, so they roll over the eyeball instead of cutting through it
			bl = Math.min(1, bl + 0.0 * s[SMILE + 3]);
			mi[mHalf] = bl < 0.5 ? bl * 2 : 2 - bl * 2;
			mi[mBlink] = bl < 0.5 ? 0 : bl * 2 - 1;
			mi[morph[3]] *= 1 - bl;
		}

		const list = Object.values(mt).filter((m) => m && m.isMaterial && (hi || m !== mt.hair));
		const api = {
			id: 'faris', root, height: HEIGHT,
			anchors: {handL: b.handL, handR: b.handR, head: headC, chest: b.chest, cuddle},
			materials: list, // for the engine's sky light (envMap)
			info: {triangles: 0, meshes: Object.keys(meshes).length, bones: skeleton.bones.length},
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
				if (state === 'land' && name === 'run') phase = 0.02;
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
				phase = (phase + dt * cadence(speed) * (state === 'stumble' ? 1.25 : 1)) % 1;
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
				if (dur && stT >= dur) api.play(nextOver || d.next || 'idle', {fade: d.out === undefined ? 0.3 : d.out});
			},
			// wardrobe: 'type', 'type-colour' or a shop id ('cap_teal', 'bag_dino', 'kit_home'); one per type, an empty list is the plain outfit
			equip(items) {
				for (const k in on) delete on[k];
				(items || []).forEach((it) => {
					const [type, name] = String(it).split(/[-_]/);
					if (TYPES[type]) on[type === 'bag' ? 'pack' : type] = name || TYPES[type];
				});
				const px = mt.pal.image.data, set = (slot, css) => texel(px, SLOTS.indexOf(slot) * 4, css), col = (n, d) => WEAR[n] || WEAR[d];
				SLOTS.forEach((n) => set(n, PLAIN[n]));
				const dark = (css) => '#' + new T.Color(css).multiplyScalar(0.6).getHexString();
				if (on.cap) set('cap', col(on.cap, 'red'));
				if (on.cape) set('cape', col(on.cape, 'red'));
				if (on.shades) set('shades', col(on.shades, 'black'));
				if (on.shoes) set('shoe', col(on.shoes, 'red'));
				if (on.pack) {
					const bag = BAG[on.pack] || [col(on.pack, 'blue'), dark(col(on.pack, 'blue'))];
					set('pack', bag[0]);
					set('packTrim', bag[1]);
				}
				if (on.kit) {
					const k = KIT[on.kit] || [col(on.kit, 'blue'), dark(col(on.kit, 'blue')), WEAR.white], c = new T.Color(k[0]);
					set('shirt', k[0]);
					set('trim', k[1]);
					set('num', c.r * 0.3 + c.g * 0.6 + c.b * 0.1 > 0.55 ? '#1c2338' : k[2]); // stays readable on a light shirt
				}
				mt.pal.needsUpdate = true;
				caped = !!on.cape;
				// the cape hangs where a bag would; a bag covers the number
				const show = {base: 1, hairTop: !on.cap, cap: on.cap, cape: on.cape, pack: on.pack && !on.cape, num: on.kit && !on.cape && !on.pack, rocket: on.pack === 'rocket' && !on.cape, dino: on.pack === 'dino' && !on.cape, shades: on.shades};
				let tris = meshes.skin.geometry.index.count + meshes.eyes.geometry.index.count;
				wearing.forEach(({g, parts}) => {
					let n = 0;
					PARTS.forEach((k, i) => {
						if (!show[k]) return;
						g.index.array.set(parts[i], n);
						n += parts[i].length;
					});
					g.index.needsUpdate = true;
					g.setDrawRange(0, n);
					tris += n;
				});
				api.info.triangles = tris / 3;
				api.gear = Object.keys(on);

				return api;
			},
			dispose() {
				root.removeFromParent();
				// vertices, skin, hair and shared textures stay for the next build; his own index, palette and materials go
				wearing.forEach(({g}) => { g.attributes = {}; g.dispose(); });
				mt.pal.dispose();
				mt.eyes.map.dispose();
				mt.eyes.dispose();
				mt.cloth.dispose();
				skeleton.dispose();
			}
		};
		api.equip(opts.wear);
		api.update(0);

		return api;
	}

	KC.Faris = {ready, build, states: Object.keys(DEF).concat(Object.keys(ADD))};
})();
