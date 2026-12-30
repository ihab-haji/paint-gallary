/* Kitty Chase: the family cat, a fluffy cream Himalayan with grey-brown points and big blue eyes: a sculpted, rigged model
   (assets3d/cat.js, made by tools/blender/build_cat.py) and her animation. Load after kids.js (KC.CharKit), engine/assets.js and the model.

     await KC.Cat.ready         the model is parsed
     const cat = KC.Cat.build({quality: 'high' | 'low'})
     scene.add(cat.root)        paws at y = 0, faces -Z, cat.height in metres
     cat.play('run', {fade, duration, then})    after duration seconds she goes on with then (idle); idle, run, jump, sit, happy, cuddle, peek
     cat.setSpeed(k)  cat.setLean(v)  cat.setGrounded(b)  cat.update(dt)  cat.dispose()
     cat.equip(['bow', 'bell'])  wardrobe (also the shop's 'cat_bow', 'cat_bell'); [] takes them off
     cat.materials              for the engine's sky light

   cuddle: the torso is centred on root's origin, upright, so parent root to kid.anchors.cuddle.
   peek:   root's origin is the top of the ledge she peeks over; only head and front paws rise above y = 0. */
(function () {
	'use strict';
	const T = window.THREE;
	const KC = (window.KC = window.KC || {});
	const PI = Math.PI, TAU = PI * 2, DEG = PI / 180;
	const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
	const lerp = (a, b, t) => a + (b - a) * t;
	const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

	// pose = one flat array; states write it, play() cross-fades it
	const N = ['x', 'y', 'z', 'rx', 'ry', 'rz', 'len', 'cx', 'cy', 'cz', 'hx', 'hy', 'hz', 'fl0', 'fl1', 'fl2', 'fr0', 'fr1', 'fr2', 'hl0', 'hl1', 'hl2', 'hr0', 'hr1', 'hr2',
		't0', 't1', 't2', 't3', 't4', 'tz', 'tw', 'ear', 'earTw', 'lid', 'happy', 'mouth', 'sq', 'reach'];
	const I = {};
	N.forEach((n, i) => (I[n] = i));
	const DEF = {idle: {fade: 0.3}, run: {fade: 0.18}, jump: {fade: 0.1, restart: true}, sit: {fade: 0.4}, happy: {fade: 0.3}, cuddle: {fade: 0.35}, peek: {fade: 0.2, restart: true}};

	/* ---------- the model ---------- */
	if (!KC.Assets || !KC.Assets.has('cat')) return console.warn('KC.Cat: load js/engine/assets.js and assets3d/cat.js before js/cat.js'); // the engine shows its stand-in
	let scene = null, shared = null;
	const ready = new Promise((res, rej) => {
		const loader = new T.GLTFLoader().setMeshoptDecoder(T.MeshoptDecoder);
		T.MeshoptDecoder.ready.then(() => loader.parse(KC.Assets.bytes('cat').buffer, '', res, rej)).catch(rej);
	}).then((gltf) => { scene = gltf.scene; });
	ready.catch(() => {}); // whoever awaits it hears about it; no second, unhandled report

	function canvas(size, draw) {
		const c = document.createElement('canvas');
		c.width = c.height = size;
		draw(c.getContext('2d'), size);
		const t = new T.CanvasTexture(c);
		t.colorSpace = T.SRGBColorSpace;
		t.flipY = false; // glTF: v runs down
		t.anisotropy = 4;

		return t;
	}
	const UVR = 0.5 / (112 * DEG), IR = 0.94; // texture units per radian of eyeball; the iris, in radians
	// sky-blue iris, bright low rim, dark ring, tall oval pupil
	function iris(g, s) {
		const c = s / 2, R = IR * UVR * s;
		g.fillStyle = '#eef3f6';
		g.fillRect(0, 0, s, s);
		let gr = g.createRadialGradient(c, c + R * 0.35, R * 0.1, c, c, R);
		gr.addColorStop(0, '#a9e2ff');
		gr.addColorStop(0.5, '#4fb0ee');
		gr.addColorStop(0.84, '#2273c0');
		gr.addColorStop(1, '#0d2f5c');
		g.fillStyle = gr;
		g.shadowColor = 'rgba(16,40,72,0.8)';
		g.shadowBlur = R * 0.08;
		g.beginPath();
		g.arc(c, c, R * 0.98, 0, TAU);
		g.fill();
		g.shadowBlur = 0;
		g.save();
		g.clip();
		for (let i = 0; i < 90; i++) {
			const a = (i / 90) * TAU + Math.sin(i * 7.3) * 0.05, l = 0.62 + 0.34 * Math.abs(Math.sin(i * 3.1));
			g.strokeStyle = i % 3 ? 'rgba(214,244,255,0.22)' : 'rgba(8,46,98,0.24)';
			g.lineWidth = s / 240;
			g.beginPath();
			g.moveTo(c + Math.cos(a) * R * 0.36, c + Math.sin(a) * R * 0.42);
			g.lineTo(c + Math.cos(a) * R * l, c + Math.sin(a) * R * l);
			g.stroke();
		}
		gr = g.createLinearGradient(0, c - R, 0, c + R * 0.1);
		gr.addColorStop(0, 'rgba(6,20,46,0.6)');
		gr.addColorStop(1, 'rgba(6,20,46,0)');
		g.fillStyle = gr;
		g.fillRect(0, 0, s, s);
		g.restore();
		g.fillStyle = '#05070f';
		g.beginPath();
		g.ellipse(c, c, R * 0.42, R * 0.56, 0, 0, TAU);
		g.fill();
	}
	// the catchlights: they stay put while the eye turns
	function glints(g, s) {
		const c = s / 2, R = IR * UVR * s;
		g.fillStyle = '#000';
		g.fillRect(0, 0, s, s);
		for (const [x, y, r, a] of [[-0.32, -0.34, 0.24, 1], [0.34, 0.36, 0.11, 0.55]]) {
			const gr = g.createRadialGradient(c + x * R, c + y * R, r * R * 0.7, c + x * R, c + y * R, r * R);
			gr.addColorStop(0, 'rgba(255,255,255,' + a + ')');
			gr.addColorStop(1, 'rgba(255,255,255,0)');
			g.fillStyle = gr;
			g.fillRect(0, 0, s, s);
		}
	}
	// fine strands along every lock (v runs from root to tip); the bare skin samples the corner
	function strands(g, s) {
		let r = 5;
		const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
		g.fillStyle = '#f4f4f4';
		g.fillRect(0, 0, s, s);
		g.filter = 'blur(1px)';
		for (let i = 0; i < 40; i++) {
			const x = (0.04 + 0.94 * rnd()) * s;
			g.strokeStyle = rnd() > 0.5 ? 'rgba(255,255,255,' + (0.2 + rnd() * 0.4) + ')' : 'rgba(176,146,118,' + (0.05 + rnd() * 0.12) + ')';
			g.lineWidth = 1 + rnd() * 5;
			g.beginPath();
			g.moveTo(x, s * 0.04);
			g.quadraticCurveTo(x + (rnd() - 0.5) * 16, s * 0.5, lerp(x, s / 2, 0.3), s);
			g.stroke();
		}
		g.filter = 'none';
		g.fillStyle = '#f4f4f4';
		g.fillRect(0, 0, s, 3);
	}
	// fur: light wraps round it and the outline glows a little, like down against the sky
	const DIFFUSE = 'vec3 halfDir = normalize( directLight.direction + geometryViewDir );'; // the diffuse part starts here (three r187)
	function furShade(m) {
		m.onBeforeCompile = (sh) => {
			sh.fragmentShader = sh.fragmentShader
				.replace('#include <lights_physical_pars_fragment>', T.ShaderChunk.lights_physical_pars_fragment.replace(DIFFUSE,
					DIFFUSE + '\n\tirradiance = saturate( ( dot( geometryNormal, directLight.direction ) + 0.3 ) / 1.3 ) * directLight.color;'))
				.replace('#include <opaque_fragment>', 'outgoingLight += totalDiffuse * 0.55 * pow( 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) ), 3.0 );\n\t#include <opaque_fragment>');
		};
		m.customProgramCacheKey = () => 'cat-fur';

		return m;
	}

	function build(opts = {}) {
		if (!scene) throw new Error('KC.Cat: wait for KC.Cat.ready (assets3d/cat.js)');
		const {Spring, Tracker, rng} = KC.CharKit;
		const hi = !opts.quality || opts.quality === 'high' || opts.quality === 'auto';
		shared = shared || {
			fur: furShade(new T.MeshStandardMaterial({name: 'cat-fur', vertexColors: true, map: canvas(128, strands), roughness: 0.92, side: T.DoubleSide})),
			bow: new T.MeshStandardMaterial({name: 'cat-bow', vertexColors: true, roughness: 0.55}),
			bell: new T.MeshStandardMaterial({name: 'cat-bell', vertexColors: true, roughness: 0.28, metalness: 0.55}),
			iris: canvas(512, iris), glint: canvas(256, glints)
		};
		const eyeMat = new T.MeshStandardMaterial({name: 'cat-eyes', map: shared.iris.clone(), roughness: 0.1, emissive: 0xffffff, emissiveMap: shared.glint, emissiveIntensity: 1.1});
		const root = new T.Group(), bank = new T.Group(), model = T.SkeletonUtils.clone(scene);
		root.name = 'cat';
		model.rotation.y = PI;
		root.add(bank);
		bank.add(model);
		const b = {}, m = {}, drop = [];
		model.traverse((o) => {
			if (o.isBone) b[o.name] = o;
			else if (o.isMesh) (/^(bow|bell)$/.test(o.name) || /_lod1$/.test(o.name) !== hi ? (m[o.name.replace('_lod1', '')] = o) : drop.push(o));
		});
		drop.forEach((o) => o.removeFromParent());
		m.fur.material = shared.fur;
		m.eyes.material = eyeMat;
		m.bow.material = shared.bow;
		m.bell.material = shared.bell;
		for (const n in m) {
			m[n].castShadow = n === 'fur';
			m[n].receiveShadow = hi && n !== 'eyes';
		}
		m.fur.frustumCulled = false; // hidden by the engine when she is away; skips the per-frame skinned bounds test
		b.hc.attach(m.eyes);
		b.hc.attach(m.bow);
		b.hc.attach(m.bell);
		const skeleton = m.fur.skeleton, restLen = b.chest.position.z, HIP = b.hips.position.clone(), SHOULDER = b.fL.position.y;

		/* ----- states ----- */
		const P = (p, k, v) => (p[I[k]] = v);
		const tail = (p, a, b0, c, d, e, sway, t, tw = 0) => {
			p[I.t0] = a;
			p[I.t1] = b0;
			p[I.t2] = c;
			p[I.t3] = d;
			p[I.t4] = e;
			p[I.tz] = sway * Math.sin(t * 1.7);
			p[I.tw] = tw;
		};
		const sitBase = (p, t, th) => {
			P(p, 'y', -0.055);
			P(p, 'z', 0.03);
			P(p, 'rx', -th);
			P(p, 'len', -0.04);
			P(p, 'reach', 0.026);
			P(p, 'cx', -0.12);
			P(p, 'hx', th + 0.02 + 0.03 * Math.sin(t * 1.9));
			for (const l of ['fl', 'fr']) {
				p[I[l + '0']] = th + 0.12;
				p[I[l + '2']] = l === 'fl' ? -0.08 : 0.08;
			}
			for (const l of ['hl', 'hr']) {
				p[I[l + '0']] = -1.2 + th;
				p[I[l + '1']] = 1.2;
				p[I[l + '2']] = l === 'hl' ? 0.3 : -0.3;
			}
			tail(p, th - 1.75, 0.15, 0.2, 0.25, 0.25, 0.1, t);
			P(p, 'tz', 0.55 + 0.06 * Math.sin(t * 1.3));
		};
		let phase = 0;
		let speed = 1;
		const ST = {
			idle(p, t) {
				P(p, 'y', -0.004 + 0.003 * Math.sin(t * 2.2));
				P(p, 'hy', 0.25 * Math.sin(t * 0.55));
				P(p, 'hx', -0.06 + 0.04 * Math.sin(t * 0.8));
				P(p, 'hz', 0.08 * Math.sin(t * 0.4 + 1));
				tail(p, -0.55, -0.25, 0.25, 0.45, 0.5, 0.22, t);
				P(p, 'earTw', Math.max(0, Math.sin(t * 1.3) - 0.93) * 6);
			},
			run(p) {
				const a = TAU * phase;
				const s1 = Math.sin(a);
				P(p, 'y', 0.035 * Math.sin(a + 2.2) + 0.012);
				P(p, 'rx', 0.14 * Math.sin(a + 1.2));
				P(p, 'cx', -0.24 * Math.sin(a + 1.5));
				P(p, 'len', 0.03 * s1);
				P(p, 'hx', -0.1 + 0.1 * Math.sin(a + 1.5));
				p[I.fl0] = -0.25 - 0.85 * s1;
				p[I.fr0] = -0.25 - 0.85 * Math.sin(a - 0.5);
				p[I.fl1] = 0.75 + 0.7 * Math.sin(a - 1.9);
				p[I.fr1] = 0.75 + 0.7 * Math.sin(a - 2.4);
				p[I.hl0] = -0.1 + 0.85 * Math.sin(a - 0.4);
				p[I.hr0] = -0.1 + 0.85 * Math.sin(a - 0.9);
				p[I.hl1] = 0.75 + 0.65 * Math.sin(a + 1.0);
				p[I.hr1] = 0.75 + 0.65 * Math.sin(a + 0.5);
				tail(p, -1.6 + 0.12 * Math.sin(a + 0.6), -0.06, 0.05 + 0.1 * Math.sin(a - 0.5), 0.1, 0.12 + 0.15 * Math.sin(a - 1.4), 0.1, a / 1.7);
				P(p, 'ear', -0.45);
				P(p, 'lid', 3);
			},
			jump(p, t) {
				const u = smooth(0, 0.16, t);
				P(p, 'rx', -0.42 * u);
				P(p, 'cx', -0.1);
				P(p, 'len', 0.035 * u);
				P(p, 'hx', 0.3 * u);
				p[I.fl0] = p[I.fr0] = -1.25 * u;
				p[I.fl1] = p[I.fr1] = 0.35;
				p[I.hl0] = p[I.hr0] = 1.0 * u;
				p[I.hl1] = p[I.hr1] = 0.25;
				tail(p, -1.3, -0.1, 0.05, 0.1, 0.1, 0.05, t);
				P(p, 'ear', -0.5);
				P(p, 'lid', 6);
				P(p, 'sq', 0.05 * (1 - u));
			},
			sit(p, t) {
				sitBase(p, t, 0.42);
				P(p, 'hy', 0.2 * Math.sin(t * 0.6));
				P(p, 'hz', 0.1 * Math.sin(t * 0.45));
				P(p, 'earTw', Math.max(0, Math.sin(t * 1.1 + 1) - 0.94) * 7);
			},
			happy(p, t) {
				sitBase(p, t, 0.42);
				const bnc = Math.abs(Math.sin(t * 6));
				p[I.y] += 0.012 * bnc;
				P(p, 'hz', 0.16 * Math.sin(t * 3));
				p[I.hx] -= 0.12;
				P(p, 'happy', 1);
				P(p, 'mouth', 0.6 + 0.4 * Math.sin(t * 6));
				P(p, 'tw', 0.5);
				p[I.fl0] += -0.5 * Math.max(0, Math.sin(t * 6));
				p[I.fl1] = 0.6 * Math.max(0, Math.sin(t * 6));
			},
			cuddle(p, t) {
				const purr = Math.sin(t * 38) * 0.0015;
				const rock = Math.sin(t * 2.2);
				P(p, 'y', -0.2 - 0.1 + purr);
				P(p, 'z', 0.13 + 0.02);
				P(p, 'rx', -1.42);
				P(p, 'len', -0.05);
				P(p, 'rz', 0.05 * rock);
				P(p, 'hx', 1.05);
				P(p, 'hz', 0.16 + 0.05 * rock);
				p[I.fl0] = p[I.fr0] = -0.25;
				p[I.fl1] = p[I.fr1] = 0.5;
				p[I.hl0] = p[I.hr0] = -1.0;
				p[I.hl1] = p[I.hr1] = 1.3;
				tail(p, -1.65, 0.1, 0.1, 0.15, 0.2, 0.3, t);
				P(p, 'happy', 1);
				P(p, 'mouth', 0.15);
			},
			peek(p, t) {
				// pops up from behind a ledge: overshoot, then looks about
				const up = 1 - Math.exp(-t * 9) * Math.cos(t * 13);
				P(p, 'y', -0.72 + 0.27 * up);
				P(p, 'z', 0.08);
				P(p, 'rx', -1.2);
				P(p, 'hx', 0.95);
				P(p, 'hy', 0.3 * Math.sin(t * 1.4));
				P(p, 'hz', 0.14 * Math.sin(t * 0.9));
				p[I.fl0] = p[I.fr0] = -1.5;
				p[I.fl1] = p[I.fr1] = 0.55;
				p[I.fl2] = -0.1;
				p[I.fr2] = 0.1;
				tail(p, -1.7, 0, 0, 0, 0, 0.1, t);
				P(p, 'lid', 6);
				P(p, 'earTw', Math.max(0, Math.sin(t * 2.3) - 0.9) * 5);
			}
		};

		const cur = new Float32Array(N.length), from = new Float32Array(N.length), tgt = new Float32Array(N.length);
		let state = 'idle', stT = 0, endT = 0, next = '', fadeT = 1, fadeD = 0.2, lean = 0, leanTo = 0;
		const rnd = rng(5);
		let blinkIn = 2, blinkT = -1, dartIn = 1.5, dartX = 0, dartY = 0, lookX = 0, lookY = 0;
		const tracker = new Tracker(b.hips);
		const tailS = [0, 1, 2, 3, 4].map((i) => ({x: new Spring(120 - i * 14, 8), z: new Spring(110 - i * 13, 7)}));
		const earS = new Spring(260, 12);
		// [upper bone, lower bone, side, pose slots] so apply() builds no strings
		const legs = [[b.fL, b.fL1, 1, I.fl0, I.fl1, I.fl2], [b.fR, b.fR1, -1, I.fr0, I.fr1, I.fr2], [b.hL, b.hL1, 1, I.hl0, I.hl1, I.hl2], [b.hR, b.hR1, -1, I.hr0, I.hr1, I.hr2]];
		const TI = [I.t0, I.t1, I.t2, I.t3, I.t4];
		const tails = [b.t0, b.t1, b.t2, b.t3, b.t4];

		function apply(dt) {
			const p = cur;
			b.hips.position.set(p[I.x], HIP.y + p[I.y], HIP.z + p[I.z]);
			b.hips.rotation.set(p[I.rx], p[I.ry], p[I.rz]);
			b.chest.position.z = restLen + p[I.len];
			b.chest.rotation.set(p[I.cx], p[I.cy], p[I.cz]);
			b.hc.rotation.set(p[I.hx], p[I.hy], p[I.hz]);
			b.fL.position.y = b.fR.position.y = SHOULDER - p[I.reach]; // sitting: the front legs stretch to the ground
			for (let i = 0; i < 4; i++) {
				const g = legs[i];
				g[0].rotation.set(p[g[3]], 0, g[2] * p[g[5]]);
				g[1].rotation.x = p[g[4]];
			}
			lean += (leanTo - lean) * (1 - Math.exp(-dt * 12));
			bank.rotation.z = -lean * 0.2;
			bank.rotation.y = -lean * 0.22;
			const sq = 1 + p[I.sq];
			bank.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
			// tail and ears trail behind what the body does
			const acc = tracker.update(dt);
			const e = model.matrixWorld.elements;
			const ax = acc.x * e[0] + acc.y * e[1] + acc.z * e[2];
			const ay = acc.x * e[4] + acc.y * e[5] + acc.z * e[6];
			const wag = Math.sin(stT * 11) * p[I.tw];
			for (let i = 0; i < 5; i++) {
				const sx = tailS[i].x.step(dt, -ay * 0.8, 0.5);
				const sz = tailS[i].z.step(dt, -ax * 0.8, 0.5);
				tails[i].rotation.set(p[TI[i]] + sx * (0.3 + i * 0.15), 0, p[I.tz] * (0.4 + i * 0.25) + sz * (0.3 + i * 0.15) + wag * i * 0.2);
			}
			const es = earS.step(dt, -ay * 1.2, 0.5);
			b.earL.rotation.set(p[I.ear] + es * 0.6, 0, p[I.earTw] * 0.25 + es * 0.3);
			b.earR.rotation.set(p[I.ear] + es * 0.6, 0, -es * 0.3);
			// face: blinks, little eye darts, eyes that lead the head
			blinkIn -= dt;
			if (blinkIn <= 0 && blinkT < 0) {
				blinkT = 0;
				blinkIn = 2 + rnd() * 4;
			}
			let blink = 0;
			if (blinkT >= 0) {
				blinkT += dt;
				if (blinkT >= 0.2) blinkT = -1;
				else blink = Math.sin((PI * blinkT) / 0.2);
			}
			dartIn -= dt;
			if (dartIn <= 0) {
				dartIn = 0.8 + rnd() * 2.6;
				dartX = (rnd() - 0.5) * 0.22;
				dartY = (rnd() - 0.5) * 0.08;
			}
			const k = 1 - Math.exp(-dt * 24);
			lookX += (dartX + p[I.hy] * 0.5 - lookX) * k;
			lookY += (dartY - lookY) * k;
			eyeMat.map.offset.set(-lookX * UVR, lookY * UVR);
			// happy: the lower lids push up until the eyes are two smiling arcs
			const happy = smooth(0, 1, p[I.happy]);
			const upA = lerp(lerp(40 + p[I.lid], 13, happy), -14, blink * (1 - happy));
			const lowA = lerp(lerp(-43, 16, happy), -11, blink * (1 - happy));
			b.lidUL.rotation.x = b.lidUR.rotation.x = -upA * DEG;
			b.lidDL.rotation.x = b.lidDR.rotation.x = -lowA * DEG;
			b.jaw.scale.set(1, Math.max(0.02, p[I.mouth]), 1);
			b.jaw.position.z = JAWZ - 0.012 * (1 - smooth(0, 0.12, p[I.mouth])); // shut: gone behind the lips
		}
		const JAWZ = b.jaw.position.z;

		const base = (m.fur.geometry.index.count + m.eyes.geometry.index.count) / 3;
		const api = {
			id: 'cat', root, height: 0.56,
			anchors: {head: b.hc, chest: b.chest},
			materials: [shared.fur, eyeMat, shared.bow, shared.bell],
			info: {triangles: base, meshes: 2, bones: skeleton.bones.length},
			get state() {
				return state;
			},
			play(name, o) {
				const d = DEF[name];
				if (!d || (name === state && !d.restart)) return api;
				from.set(cur);
				fadeD = o && o.fade !== undefined ? o.fade : d.fade;
				fadeT = fadeD > 0 ? 0 : 1;
				state = name;
				stT = 0;
				endT = (o && o.duration) || 0;
				next = (o && o.then) || 'idle';

				return api;
			},
			setLean(v) {
				leanTo = clamp(v || 0, -1, 1);
			},
			setSpeed(k) {
				speed = clamp(k || 0, 0.3, 2.4);
			},
			setGrounded() {},
			update(dt) {
				dt = clamp(dt || 0, 0, 0.1);
				stT += dt;
				if (endT && stT >= endT) api.play(next);
				phase = (phase + dt * 2.7 * (0.6 + 0.4 * speed)) % 1;
				tgt.fill(0);
				ST[state](tgt, stT);
				if (fadeT < 1) {
					fadeT = Math.min(1, fadeT + dt / fadeD);
					const w = fadeT * fadeT * (3 - 2 * fadeT);
					for (let i = 0; i < cur.length; i++) cur[i] = from[i] + (tgt[i] - from[i]) * w;
				} else cur.set(tgt);
				apply(dt);
			},
			equip(items) {
				const has = (n) => !!items && items.some((it) => String(it).split(/[-_]/).indexOf(n) >= 0);
				api.gear = ['bow', 'bell'].filter(has);
				m.bow.visible = has('bow');
				m.bell.visible = has('bell');
				api.info.triangles = base + api.gear.reduce((a, n) => a + m[n].geometry.index.count / 3, 0);
				api.info.meshes = 2 + api.gear.length;

				return api;
			},
			dispose() {
				root.removeFromParent();
				eyeMat.map.dispose();
				eyeMat.dispose();
				skeleton.dispose(); // vertices, fur and shared textures stay for the next build
			}
		};
		api.equip(opts.wear);
		api.update(0);

		return api;
	}

	KC.Cat = {states: Object.keys(DEF), wardrobe: ['bow', 'bell'], ready, build};
})();
