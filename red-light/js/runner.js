/* Freeze Dash: a runner. A chibi kid in a tracksuit (the player's colour), with the hair and gear of their Hero Squad hero
   (comet, luna, splash, blaze, sprout, bolt), drawn from shared toy materials so eight of them stay cheap.
     const r = new RL.Runner({color, hero, name, lang, human})   r.group goes in the world
     r.update(dt, look)   look = {v, vmax, mode, air, airDur, outT, bench, red, cheer, face}   (all plain numbers / flags)
   Animations: idle bounce · run (speed-matched gait, forward lean) · the freeze wobble (a spring, so a hard stop rocks)
               · a bounce-pad jump · caught = out (frozen, a dizzy spin, flat on the back, orbiting stars) · cheering (turns round, jumps, arms up) */
(function () {
	'use strict';
	const RL = (window.RL = window.RL || {});
	const K = window.Kit3D;
	const T = K.THREE;
	const {mat, mesh, sphere, capsule, cylinder, cone, torus, rbox} = K;
	const TAU = Math.PI * 2;
	const INK = '#3d2b45';
	const SUN = '#ffd23f';
	const CREAM = '#fff3d9';

	const mix = (a, b, t) => '#' + new T.Color(a).lerp(new T.Color(b), t).getHexString();
	const dark = (c, t = 0.3) => mix(c, '#2a1740', t);
	const light = (c, t = 0.45) => mix(c, '#ffffff', t);
	const SKIN = {comet: '#ffd9b8', luna: '#f3c6a5', splash: '#b9794f', blaze: '#ffe0c2', sprout: '#d99a6c', bolt: '#e9eef5'};

	// a five-point star (the dizzy stars and the winner's sparkle), shared by everyone
	const starGeo = () => K.geo('rl-star', () => {
		const s = new T.Shape();
		for (let i = 0; i < 10; i++) {
			const a = -Math.PI / 2 + (i * Math.PI) / 5;
			const r = i % 2 ? 0.45 : 1;
			s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
		}
		const g = new T.ExtrudeGeometry(s, {depth: 0.3, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.12, bevelSegments: 2});
		g.center();

		return g;
	});
	const ringGeo = () => K.geo('rl-ring', () => new T.RingGeometry(0.42, 0.58, 40));

	function add(parent, geo, material, o = {}) {
		const m = mesh(geo, material, {cast: false, ...o});
		parent.add(m);

		return m;
	}

	/* ---------- the six heroes' hair and gear, built on the head (origin = head centre, radius 0.4, facing +z) ---------- */
	const GEAR = {
		comet(h, c) {
			const hair = mat.toy(SUN, {rough: 0.5});
			add(h, sphere(24), hair, {pos: [0, 0.06, -0.02], scale: [0.43, 0.4, 0.43], ink: 0.012});
			// swept-back comet spikes
			[[-0.2, 0.3, -0.2, -0.5], [0, 0.4, -0.22, 0], [0.2, 0.3, -0.2, 0.5], [0, 0.18, -0.36, 0]].forEach(([x, y, z, tilt]) => {
				add(h, cone(0.13, 0.46, 12), hair, {pos: [x, y, z], rot: [-0.85, 0, tilt]});
			});
			// racing goggles on the forehead
			add(h, torus(0.415, 0.035, 32), mat.toy(dark(c, 0.15)), {pos: [0, 0.14, 0], rot: [Math.PI / 2 - 0.25, 0, 0]});
			[-0.13, 0.13].forEach((x) => add(h, sphere(16), mat.toy('#bdf0ff', {rough: 0.1, coat: 1}), {pos: [x, 0.25, 0.32], scale: [0.09, 0.08, 0.05]}));
			// a flying scarf
			const scarf = add(h, capsule(0.05, 0.3, 8), mat.toy(CREAM), {pos: [0.12, -0.42, -0.3], rot: [1.1, 0.4, 0.2]});
			scarf.userData.flap = true;
		},
		luna(h, c) {
			const hair = mat.toy('#3b2f6b', {rough: 0.45});
			add(h, sphere(24), hair, {pos: [0, 0.05, -0.03], scale: [0.44, 0.42, 0.44], ink: 0.012});
			// long hair down the back
			add(h, capsule(0.3, 0.32, 16), hair, {pos: [0, -0.3, -0.2], scale: [1, 1, 0.55]});
			// the moon tiara
			add(h, torus(0.1, 0.03, 16, Math.PI * 1.3), mat.toy(SUN, {emissive: SUN}), {pos: [0, 0.44, 0.08], rot: [0, 0, 1.2]});
			add(h, torus(0.41, 0.022, 32, Math.PI), mat.toy(c), {pos: [0, 0.2, 0.02], rot: [-0.35, 0, 0]});
		},
		splash(h, c) {
			add(h, sphere(24), mat.toy('#2b2233', {rough: 0.5}), {pos: [0, 0.08, -0.03], scale: [0.43, 0.39, 0.43]});
			// a bubble helmet with a fin on top
			add(h, sphere(28), mat.toy('#e9f9ff', {rough: 0.05, coat: 1, opacity: 0.28}), {scale: 0.56});
			add(h, cone(0.16, 0.3, 3), mat.toy(c), {pos: [0, 0.6, -0.05], scale: [0.35, 1, 1.5], rot: [-0.4, 0, 0]});
			add(h, torus(0.38, 0.06, 24), mat.toy(c), {pos: [0, -0.36, 0], rot: [Math.PI / 2, 0, 0]});
		},
		blaze(h, c) {
			// a fox-eared hood and a flame of hair
			add(h, sphere(24), mat.toy(c), {pos: [0, 0.02, -0.06], scale: [0.46, 0.45, 0.44], ink: 0.012});
			[-1, 1].forEach((s) => {
				add(h, cone(0.13, 0.3, 12), mat.toy(c), {pos: [s * 0.24, 0.42, -0.04], rot: [0, 0, -s * 0.35]});
				add(h, cone(0.07, 0.16, 10), mat.toy(CREAM), {pos: [s * 0.23, 0.42, 0.02], rot: [0, 0, -s * 0.35]});
			});
			add(h, cone(0.1, 0.22, 10), mat.toy(SUN), {pos: [0, 0.36, 0.26], rot: [0.5, 0, 0]});
		},
		sprout(h, c) {
			const hair = mat.toy('#5a3423', {rough: 0.6});
			[-1, 1].forEach((s) => add(h, sphere(14), hair, {pos: [s * 0.36, -0.06, -0.06], scale: 0.13}));
			// a cap with two leaves growing out of it
			add(h, sphere(24), mat.toy(c), {pos: [0, 0.1, -0.02], scale: [0.43, 0.36, 0.43], ink: 0.012});
			add(h, cylinder(0.24, 0.24, 0.03, 24), mat.toy(c), {pos: [0, 0.16, 0.3], scale: [1, 1, 0.8], rot: [0.25, 0, 0]});
			const leaf = mat.toy('#58c66b');
			add(h, cylinder(0.015, 0.015, 0.14, 6), mat.toy('#2f8f45'), {pos: [0, 0.5, 0]});
			[-1, 1].forEach((s) => add(h, sphere(12), leaf, {pos: [s * 0.1, 0.58, 0], scale: [0.12, 0.03, 0.07], rot: [0, 0, s * 0.4]}));
		},
		bolt(h, c) {
			// a friendly robot: a rounded box head with a screen face and an antenna
			add(h, rbox(0.84, 0.74, 0.74, 0.22), mat.toy('#e9eef5', {coat: 0.8}), {pos: [0, 0.02, 0], ink: 0.012});
			add(h, rbox(0.62, 0.42, 0.04, 0.1), mat.toy('#22304a', {rough: 0.2, coat: 1}), {pos: [0, 0, 0.36]});
			[-1, 1].forEach((s) => add(h, rbox(0.1, 0.24, 0.2, 0.04), mat.toy(c), {pos: [s * 0.45, 0, 0]}));
			add(h, cylinder(0.02, 0.02, 0.2, 6), mat.matte('#b9c4d4'), {pos: [0, 0.48, 0]});
			add(h, sphere(12), mat.basic(SUN), {pos: [0, 0.6, 0], scale: 0.07});
		}
	};

	// a face: big shiny eyes, rosy cheeks and a little smile (robots get glowing screen eyes)
	function face(h, hero) {
		const g = new T.Group();
		if (hero === 'bolt') {
			[-0.13, 0.13].forEach((x) => add(g, sphere(12), mat.basic('#7ef0ff'), {pos: [x, 0.03, 0.385], scale: [0.065, 0.09, 0.02]}));
			add(g, torus(0.06, 0.014, 12, Math.PI), mat.basic('#7ef0ff'), {pos: [0, -0.09, 0.385], rot: [0, 0, Math.PI]});
		} else {
			const eye = mat.toy('#2a1a22', {rough: 0.15, coat: 1});
			const shine = mat.basic('#ffffff');
			[-0.145, 0.145].forEach((x) => {
				add(g, sphere(16), eye, {pos: [x, -0.02, 0.36], scale: [0.07, 0.095, 0.05]});
				add(g, sphere(8), shine, {pos: [x - 0.02, 0.02, 0.405], scale: 0.022});
			});
			[-0.24, 0.24].forEach((x) => add(g, sphere(10), mat.basic('#ff9fb0', {opacity: 0.6}), {pos: [x, -0.11, 0.32], scale: [0.065, 0.035, 0.02]}));
			add(g, torus(0.045, 0.013, 12, Math.PI), mat.basic('#7a2f3d'), {pos: [0, -0.13, 0.385], rot: [0, 0, Math.PI]});
		}
		h.add(g);

		return g;
	}

	class Runner {
		constructor({color = '#ff5d73', hero = 'comet', name = '', lang = 'en', human = false} = {}) {
			this.color = color;
			this.hero = hero;
			this.human = human;
			const root = (this.group = new T.Group());
			const rig = (this.rig = new T.Group()); // turns to face where the runner looks
			rig.rotation.y = Math.PI;
			root.add(rig);
			const body = (this.body = new T.Group()); // bobs, leans and squashes
			rig.add(body);

			const suit = mat.toy(color, {rough: 0.5, coat: 0.25});
			const pants = mat.toy(dark(color, 0.35), {rough: 0.6, coat: 0.15});
			const skin = mat.toy(SKIN[hero] || SKIN.comet, {rough: 0.55, coat: 0.2});
			const white = mat.toy('#ffffff', {rough: 0.5});

			// legs: hips swing from y 0.4
			const leg = (s) => {
				const hip = new T.Group();
				hip.position.set(s * 0.11, 0.4, 0);
				add(hip, capsule(0.085, 0.16, 10), pants, {pos: [0, -0.15, 0]});
				add(hip, rbox(0.15, 0.1, 0.24, 0.045), white, {pos: [0, -0.33, 0.04], ink: 0.01});
				add(hip, rbox(0.15, 0.03, 0.24, 0.015), mat.toy(dark(color, 0.1)), {pos: [0, -0.37, 0.04]});
				body.add(hip);

				return hip;
			};
			this.legL = leg(-1);
			this.legR = leg(1);

			// the tracksuit top, with a white zip and collar
			const torso = add(body, capsule(0.2, 0.18, 16), suit, {pos: [0, 0.6, 0], scale: [1.08, 1, 0.92], ink: 0.014});
			torso.castShadow = true;
			add(body, rbox(0.035, 0.28, 0.02, 0.01), white, {pos: [0, 0.6, 0.19]});
			add(body, torus(0.15, 0.035, 8, TAU), white, {pos: [0, 0.8, 0], rot: [Math.PI / 2, 0, 0]});
			// a round badge on the back: the player's colour on white, easy to spot from behind
			add(body, cylinder(0.11, 0.11, 0.03, 20), white, {pos: [0, 0.64, -0.2], rot: [Math.PI / 2, 0, 0]});
			add(body, cylinder(0.065, 0.065, 0.035, 20), mat.toy(human ? color : dark(color, 0.2)), {pos: [0, 0.64, -0.21], rot: [Math.PI / 2, 0, 0]});

			// arms swing from the shoulders
			const arm = (s) => {
				const sh = new T.Group();
				sh.position.set(s * 0.25, 0.74, 0);
				add(sh, capsule(0.07, 0.17, 10), suit, {pos: [0, -0.13, 0]});
				add(sh, torus(0.07, 0.02, 6, TAU), white, {pos: [0, -0.24, 0], rot: [Math.PI / 2, 0, 0]});
				add(sh, sphere(12), hero === 'bolt' ? mat.toy(color) : skin, {pos: [0, -0.3, 0], scale: 0.075});
				sh.rotation.z = s * 0.18;
				body.add(sh);

				return sh;
			};
			this.armL = arm(-1);
			this.armR = arm(1);

			// the big head
			const head = (this.head = new T.Group());
			head.position.set(0, 1.13, 0);
			body.add(head);
			if (hero !== 'bolt') {
				const skull = add(head, sphere(32), skin, {scale: [0.4, 0.38, 0.38], ink: 0.012});
				skull.castShadow = true;
				[-1, 1].forEach((s) => add(head, sphere(10), skin, {pos: [s * 0.39, -0.04, 0], scale: [0.06, 0.08, 0.06]}));
			}
			(GEAR[hero] || GEAR.comet)(head, color);
			this.face = face(head, hero);
			this.flaps = [];
			head.traverse((o) => o.userData.flap && this.flaps.push(o));
			// the tail (blaze only)
			if (hero === 'blaze') {
				this.tail = new T.Group();
				this.tail.position.set(0, 0.45, -0.18);
				add(this.tail, capsule(0.1, 0.28, 10), mat.toy(color), {pos: [0, 0.05, -0.18], rot: [-1, 0, 0]});
				add(this.tail, sphere(10), mat.toy(CREAM), {pos: [0, 0.18, -0.34], scale: 0.1});
				body.add(this.tail);
			}

			// dizzy stars, shown when caught
			this.stars = new T.Group();
			this.stars.position.set(0, 1.62, 0);
			for (let i = 0; i < 3; i++) add(this.stars, starGeo(), mat.toy(SUN, {emissive: SUN, rough: 0.3}), {scale: 0.09});
			this.stars.visible = false;
			rig.add(this.stars);

			// a soft shadow always, and for players a glowing ring in their colour and their name above their head
			const shadow = (this.shadow = K.blobShadow(1.1, 0.36));
			shadow.position.y = 0.012;
			root.add(shadow);
			if (human) {
				this.ring = new T.Mesh(ringGeo(), mat.basic(color, {opacity: 0.85, depthWrite: false}));
				this.ring.rotation.x = -Math.PI / 2;
				this.ring.position.y = 0.02;
				root.add(this.ring);
				this.tag = K.label(name, {size: 0.3, bg: color, color: '#ffffff', strokeW: 0, stroke: '#ffffff', lang});
				this.tag.position.set(0, 1.95, 0);
				root.add(this.tag);
			}

			this.ph = Math.random() * TAU; // the gait
			this.runK = 0;
			this.lean = 0;
			this.leanV = 0;
			this.freezeK = 0;
			this.spin = 0;
			this.yaw = Math.PI;
			this.t = Math.random() * 10;
			this.onStep = null;
		}

		setName(name, lang) {
			if (!this.tag) return;
			this.tag.userData.opts.lang = lang;
			this.tag.userData.text = null;
			this.tag.setText(name);
		}

		update(dt, o) {
			this.t += dt;
			const t = this.t;
			const vmax = o.vmax || 2.4;
			const run = Math.min(1.3, (o.v || 0) / vmax);
			const ease = 1 - Math.exp(-dt * 14);
			this.runK += (run - this.runK) * ease;
			const k = this.runK;

			// the gait: faster steps the faster you go; a footstep every half cycle
			if (k > 0.05 && o.mode !== 'out') {
				const before = Math.floor(this.ph / Math.PI);
				this.ph += dt * (5 + 9 * k);
				if (Math.floor(this.ph / Math.PI) !== before && this.onStep && !o.air) this.onStep(this, k);
			}
			const sw = Math.sin(this.ph);
			const swing = Math.min(1, k * 1.2);
			let legL = sw * 0.95 * swing;
			let legR = -sw * 0.95 * swing;
			let armL = -sw * 1.1 * swing;
			let armR = sw * 1.1 * swing;
			let armOut = 0.18;
			let bob = Math.abs(Math.sin(this.ph)) * 0.08 * swing;
			let squash = 1;

			// lean: a springy forward tilt, so a sudden stop rocks back and forth (the freeze wobble)
			const leanTo = 0.32 * Math.min(1, k);
			// small steps keep the spring steady even when a frame takes long (a slow tablet, a hidden tab)
			for (let left = dt; left > 0; left -= 1 / 120) {
				const h = Math.min(left, 1 / 120);
				this.leanV += ((leanTo - this.lean) * 160 - this.leanV * 11) * h;
				this.lean += this.leanV * h;
			}
			if (!Number.isFinite(this.lean)) this.lean = this.leanV = 0;

			// frozen on red: hold your breath, arms out, a tiny tremble
			const freeze = o.red && k < 0.15 && o.mode === 'run' ? 1 : 0;
			this.freezeK += (freeze - this.freezeK) * (1 - Math.exp(-dt * 10));
			const fz = this.freezeK;
			armOut += fz * 0.55;
			armL += fz * -0.5;
			armR += fz * -0.5;

			// idle (waiting at the start, or finished and not cheering): breathe and bounce on the spot
			if (k < 0.05 && !o.red && o.mode !== 'out') bob += Math.max(0, Math.sin(t * 5)) * 0.03;

			// in the air off a bounce pad
			let y = 0;
			if (o.air > 0 && o.airDur) {
				const u = 1 - o.air / o.airDur;
				y = Math.sin(Math.PI * u) * 1.05;
				legL = -0.9;
				legR = -0.5;
				armL = -2.6;
				armR = -2.6;
			}

			// caught = out: frozen mid-step for a beat, a dizzy spin, then flat on the back with stars round the head
			// (after that the race sends them to the side, where they cheer as a spectator: o.bench)
			let yawExtra = 0;
			let flop = 0;
			if (o.mode === 'out' && !o.bench) {
				const age = o.outT || 0;
				const spinU = Math.max(0, Math.min(1, (age - 0.25) / 0.6));
				yawExtra = TAU * 2 * K.ease.quadOut(spinU);
				flop = K.ease.bounceOut(Math.max(0, Math.min(1, (age - 0.85) / 0.45)));
				squash = 1;
				armOut = 1.2;
				armL = age < 0.25 ? armL : Math.sin(t * 9) * 0.6 - 0.3;
				armR = age < 0.25 ? armR : -Math.sin(t * 9) * 0.6 - 0.3;
				if (age >= 0.25) {
					legL = flop * -0.3;
					legR = flop * 0.2;
				}
				this.head.rotation.z = Math.sin(t * 7) * 0.25;
				this.stars.visible = age > 0.25;
				this.stars.children.forEach((s, i) => {
					const a = t * 5 + (i * TAU) / 3;
					s.position.set(Math.cos(a) * 0.38, Math.sin(a * 2) * 0.05, Math.sin(a) * 0.38);
					s.rotation.set(0, -a, 0.3);
				});
			} else {
				this.stars.visible = false;
				this.head.rotation.z *= 1 - ease;
			}

			// cheering: turn to the camera, jump, arms up
			if (o.cheer) {
				const j = Math.max(0, Math.sin(t * 7.5));
				y += j * 0.35;
				armL = -2.7 + Math.sin(t * 15) * 0.25;
				armR = -2.7 - Math.sin(t * 15) * 0.25;
				armOut = 0.45;
				legL = -j * 0.4;
				legR = -j * 0.4;
				squash = 1 + (j < 0.1 ? -0.06 : 0.03);
			}

			const yawTo = o.face ? 0 : Math.PI;
			this.yaw += (yawTo - this.yaw) * (1 - Math.exp(-dt * 6));
			this.rig.rotation.y = this.yaw + yawExtra;
			this.body.position.y = bob + y + flop * 0.12;
			// flat on the back (pivoting at the feet) when knocked out
			this.body.rotation.x = this.lean * (1 - flop) - flop * 1.45 + fz * Math.sin(t * 40) * 0.012;
			this.body.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));
			this.legL.rotation.x = legL;
			this.legR.rotation.x = legR;
			this.armL.rotation.x = armL;
			this.armR.rotation.x = armR;
			this.armL.rotation.z = -armOut;
			this.armR.rotation.z = armOut;
			this.head.rotation.x = -this.lean * 0.6;
			if (this.tail) this.tail.rotation.y = Math.sin(t * (4 + k * 8)) * (0.35 + k * 0.3);
			this.flaps.forEach((f) => (f.rotation.y = 0.4 + Math.sin(t * 10) * 0.25 * (0.3 + k)));
			// the shadow shrinks as you leave the ground
			this.shadow.scale.setScalar(1 - Math.min(0.5, y * 0.35));
			if (this.ring) this.ring.material.opacity = 0.6 + Math.sin(t * 4) * 0.25;
			if (this.tag) this.tag.position.y = 1.95 + y + bob;
		}
	}

	RL.Runner = Runner;
	RL.starGeo = starGeo;
	RL.tint = {mix, dark, light};
})();
