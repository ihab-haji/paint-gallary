/* Freeze Dash: Tilly the Watchbot, the giant robot girl at the finish line (original character).
   Facing away she sways to her music-box song while the wind-up key in her back turns;
   when the song ends she spins round, her eyes and the heart on her antenna glow, and a soft searchlight sweeps the field.
     tilly.turn('look' | 'away', seconds)   tilly.twitch()   tilly.warn()   tilly.setLight('green' | 'red' | 'off')
     tilly.scan(on)   tilly.spot(worldPos)  (a quick spotlight on a caught runner)   tilly.mood('watch' | 'happy' | 'sing')
     tilly.update(dt) */
(function () {
	'use strict';
	const RL = (window.RL = window.RL || {});
	const K = window.Kit3D;
	const T = K.THREE;
	const {mat, mesh, sphere, capsule, cylinder, cone, torus, rbox} = K;
	const TAU = Math.PI * 2;

	const MINT = '#7fe0c4';
	const MINT_DARK = '#3fb79a';
	const CREAM = '#fff4e6';
	const PINK = '#ff8fc0';
	const ROSE = '#ff5d9e';
	const GOLD = '#ffd23f';
	const EYE = {green: '#59f08a', red: '#ff4d6d', off: '#ffd23f'};

	function add(parent, geo, material, o = {}) {
		const m = mesh(geo, material, {cast: true, ...o});
		parent.add(m);

		return m;
	}

	class Tilly {
		constructor() {
			const root = (this.group = new T.Group());
			const spinner = (this.spinner = new T.Group()); // the whole body turns
			root.add(spinner);

			// a round stage to stand on
			add(root, cylinder(3.2, 3.4, 0.5, 48), mat.toy('#ffffff', {rough: 0.6}), {pos: [0, 0.25, 0], receive: true, cast: false});
			add(root, torus(3.3, 0.12, 48), mat.toy(PINK), {pos: [0, 0.42, 0], rot: [Math.PI / 2, 0, 0], cast: false});

			// legs and big round shoes
			[-1, 1].forEach((s) => {
				add(spinner, capsule(0.42, 0.7, 12), mat.toy(CREAM), {pos: [s * 0.62, 1.15, 0]});
				add(spinner, sphere(20), mat.toy(ROSE), {pos: [s * 0.66, 0.66, 0.18], scale: [0.6, 0.38, 0.85], ink: 0.03});
			});

			// the dress: a bell of mint toy plastic with a cream hem and collar, three gold buttons
			const dress = new T.Group();
			dress.position.y = 1.5;
			spinner.add(dress);
			add(dress, cylinder(1.12, 2.15, 2.9, 40), mat.toy(MINT, {coat: 0.7}), {pos: [0, 1.45, 0], ink: 0.035});
			add(dress, torus(2.12, 0.16, 40), mat.toy(CREAM), {pos: [0, 0.06, 0], rot: [Math.PI / 2, 0, 0]});
			add(dress, torus(1.12, 0.2, 32), mat.toy(CREAM), {pos: [0, 2.9, 0], rot: [Math.PI / 2, 0, 0]});
			[2.2, 1.55, 0.9].forEach((y, i) => add(dress, sphere(14), mat.toy(GOLD, {coat: 1}), {pos: [0, y, 1.32 + i * 0.27], scale: 0.17}));
			// side panels with little bolts: she is a robot after all
			[-1, 1].forEach((s) => add(dress, sphere(10), mat.toy('#d9e4ee', {coat: 1}), {pos: [s * 1.42, 1.6, 0.3], scale: 0.12}));

			// the wind-up key in her back: turns while she sings
			const key = (this.key = new T.Group());
			key.position.set(0, 1.8, -1.7);
			dress.add(key);
			add(key, cylinder(0.12, 0.12, 0.7, 12), mat.toy(GOLD, {coat: 1}), {rot: [Math.PI / 2, 0, 0], pos: [0, 0, -0.2]});
			[-1, 1].forEach((s) => add(key, torus(0.36, 0.12, 24), mat.toy(GOLD, {coat: 1}), {pos: [s * 0.42, 0, -0.62], ink: 0.02}));

			// arms
			const arm = (s) => {
				const sh = new T.Group();
				sh.position.set(s * 1.28, 4.15, 0);
				add(sh, capsule(0.3, 1.25, 12), mat.toy(MINT, {coat: 0.7}), {pos: [0, -0.85, 0]});
				add(sh, torus(0.3, 0.1, 16), mat.toy(CREAM), {pos: [0, -1.45, 0], rot: [Math.PI / 2, 0, 0], cast: false});
				add(sh, sphere(20), mat.toy(CREAM), {pos: [0, -1.85, 0], scale: 0.4, ink: 0.025});
				spinner.add(sh);

				return sh;
			};
			this.armL = arm(-1);
			this.armR = arm(1);

			// the head turns a little ahead of the body
			const head = (this.head = new T.Group());
			head.position.set(0, 4.55, 0);
			spinner.add(head);
			add(head, cylinder(0.4, 0.5, 0.5, 20), mat.toy('#d9e4ee'), {pos: [0, 0.15, 0], cast: false});
			const skull = new T.Group();
			skull.position.y = 1.6;
			head.add(skull);
			this.skull = skull;
			add(skull, sphere(48), mat.toy(CREAM, {coat: 0.8, rough: 0.35}), {scale: [1.78, 1.65, 1.68], ink: 0.04});
			// a pink bob: a cap with bangs over the top, a shell round the back, two pigtail buns with bolts
			const hair = mat.toy(PINK, {rough: 0.4, coat: 0.6});
			const cap = new T.Mesh(new T.SphereGeometry(1, 40, 20, 0, TAU, 0, Math.PI * 0.36), hair);
			cap.scale.set(1.86, 1.74, 1.78);
			cap.position.y = 0.06;
			cap.rotation.x = -0.12;
			cap.castShadow = true;
			skull.add(cap);
			const shell = new T.Mesh(new T.SphereGeometry(1, 40, 24, Math.PI, Math.PI, 0, Math.PI * 0.74), hair);
			shell.scale.set(1.85, 1.73, 1.77);
			shell.castShadow = true;
			skull.add(shell);
			[-1, 1].forEach((s) => {
				add(skull, cylinder(0.16, 0.16, 0.5, 12), mat.toy(GOLD, {coat: 1}), {pos: [s * 1.55, 0.95, -0.2], rot: [0, 0, s * 0.9]});
				add(skull, sphere(28), hair, {pos: [s * 1.85, 1.2, -0.25], scale: 0.72, ink: 0.03});
			});
			// a big bow at the back
			const bow = new T.Group();
			bow.position.set(0, 0.55, -1.72);
			skull.add(bow);
			[-1, 1].forEach((s) => add(bow, cone(0.45, 0.9, 4), mat.toy(ROSE), {pos: [s * 0.45, 0, 0], rot: [0, 0, s * Math.PI / 2], scale: [1, 1, 0.45]}));
			add(bow, sphere(14), mat.toy(ROSE), {scale: 0.26});
			// an antenna with a heart bulb: it glows the colour of the light
			add(skull, cylinder(0.06, 0.06, 0.7, 8), mat.toy('#d9e4ee'), {pos: [0, 1.95, 0]});
			this.heartMat = new T.MeshBasicMaterial({color: GOLD, toneMapped: false});
			const heart = (this.heart = add(skull, sphere(16), this.heartMat, {pos: [0, 2.42, 0], scale: 0.26, cast: false}));
			heart.userData.base = 0.26;

			// the face: big glossy eyes with glowing irises, eyelids that blink, rosy cheeks, a small mouth
			const face = new T.Group();
			skull.add(face);
			this.irisMat = new T.MeshBasicMaterial({color: EYE.red, toneMapped: false});
			this.lids = [];
			[-1, 1].forEach((s) => {
				add(face, sphere(32), mat.toy('#1f1530', {rough: 0.1, coat: 1}), {pos: [s * 0.62, 0.05, 1.42], scale: [0.42, 0.54, 0.3], cast: false});
				add(face, sphere(24), this.irisMat, {pos: [s * 0.62, 0.0, 1.66], scale: [0.25, 0.32, 0.08], cast: false});
				add(face, sphere(12), mat.basic('#ffffff'), {pos: [s * 0.62 - 0.12, 0.2, 1.73], scale: 0.08, cast: false});
				const lid = add(face, sphere(24), mat.toy(CREAM, {coat: 0.8}), {pos: [s * 0.62, 0.05, 1.45], scale: [0.46, 0.58, 0.33], cast: false});
				lid.scale.y = 0.001;
				lid.userData.sy = 0.58;
				this.lids.push(lid);
				add(face, sphere(14), mat.basic('#ff9fc4', {opacity: 0.7}), {pos: [s * 1.05, -0.5, 1.28], scale: [0.28, 0.14, 0.08], cast: false});
			});
			this.smile = add(face, torus(0.2, 0.05, 12, Math.PI), mat.basic('#7a2f4d'), {pos: [0, -0.62, 1.6], rot: [0, 0, Math.PI], cast: false});
			this.oh = add(face, torus(0.12, 0.05, 12), mat.basic('#7a2f4d'), {pos: [0, -0.62, 1.6], cast: false});
			this.oh.visible = false;

			// the searchlight: a soft cone from her eyes, sweeping the field
			const beamPivot = (this.beam = new T.Group());
			beamPivot.position.set(0, 0, 1.6);
			skull.add(beamPivot);
			this.beamMat = new T.ShaderMaterial({
				uniforms: {color: {value: new T.Color('#ff7aa8')}, opacity: {value: 0}},
				vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
				// uv.y runs from the far, wide end (0) to her eyes (1): invisible at the eyes, strongest on the field
				fragmentShader: 'uniform vec3 color; uniform float opacity; varying vec2 vUv; void main(){ float a = smoothstep(0.8, 0.4, vUv.y) * smoothstep(0.0, 0.25, vUv.y); gl_FragColor = vec4(color * a * opacity, 1.0); }',
				transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false
			});
			const beam = new T.Mesh(new T.ConeGeometry(5, 34, 40, 1, true), this.beamMat);
			beam.rotation.x = -Math.PI / 2;
			beam.position.z = 17;
			beam.renderOrder = 5;
			beamPivot.add(beam);
			beamPivot.rotation.x = 0.21;

			// a quick spotlight on whoever she caught
			this.spotMat = new T.MeshBasicMaterial({color: '#ffb0cf', transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false});
			const spotGeo = new T.CylinderGeometry(0.05, 0.9, 1, 24, 1, true);
			spotGeo.translate(0, -0.5, 0);
			spotGeo.rotateX(-Math.PI / 2); // points down -z... aimed with lookAt below
			this.spotBeam = new T.Mesh(spotGeo, this.spotMat);
			this.spotBeam.renderOrder = 6;
			this.spotBeam.visible = false;
			root.add(this.spotBeam);

			// motion state
			this.yaw = Math.PI; // 0 = looking at the runners
			this.headYaw = 0; // relative to the body
			this.turnAnim = null;
			this.twitchT = -1;
			this.keySpeed = 0;
			this.beamOn = 0;
			this.beamTo = 0;
			this.spotT = 0;
			this.blinkT = 2;
			this.moodName = 'watch';
			this.t = 0;
			this.light = 'red';
			this.warnT = 0;
			this.spinner.rotation.y = this.yaw;
		}

		// turn round: 'look' faces the runners, 'away' turns her back. The head leads, the body follows.
		turn(to, seconds = 0.45) {
			const target = to === 'look' ? 0 : Math.PI;
			this.turnAnim = {from: this.yaw, to: target, t: 0, dur: seconds};
			this.facing = to;
			this.twitchT = -1;
		}

		snap(to) {
			this.yaw = to === 'look' ? 0 : Math.PI;
			this.facing = to;
			this.turnAnim = null;
			this.headYaw = 0;
		}

		// a fake-out: a sharp glance over the shoulder, then back to singing
		twitch() {
			this.twitchT = 0;
		}

		// the song is about to end: the key slows, the heart flickers
		warn() {
			this.warnT = 0.75;
		}

		setLight(light) {
			this.light = light;
			this.irisMat.color.set(EYE[light] || EYE.off);
			this.heartMat.color.set(EYE[light] || EYE.off);
			this.heart.scale.setScalar(0.4);
		}

		scan(on) {
			this.beamTo = on ? 1 : 0;
		}

		spot(pos) {
			this.spotT = 0.9;
			this.spotTarget = pos.clone();
			this.oh.visible = true;
			this.smile.visible = false;
		}

		mood(name) {
			this.moodName = name;
		}

		update(dt) {
			this.t += dt;
			const t = this.t;

			// turning
			if (this.turnAnim) {
				const a = this.turnAnim;
				a.t += dt;
				const u = Math.min(1, a.t / a.dur);
				this.yaw = a.from + (a.to - a.from) * K.ease.backOut(u);
				// the head arrives first: a little extra twist that the body catches up to
				this.headYaw = Math.sin(u * Math.PI) * 0.35 * Math.sign(a.to - a.from);
				if (u >= 1) {
					this.turnAnim = null;
					this.yaw = a.to;
				}
			} else {
				this.headYaw *= 1 - Math.min(1, dt * 8);
			}
			// the fake-out glance
			let glance = 0;
			if (this.twitchT >= 0) {
				this.twitchT += dt;
				const u = this.twitchT / 0.9;
				glance = u < 1 ? Math.sin(Math.min(1, u * 2.2) * Math.PI * 0.5) * (1 - Math.max(0, (u - 0.55) / 0.45)) * 0.75 : 0;
				if (u >= 1) this.twitchT = -1;
			}
			this.spinner.rotation.y = this.yaw;
			const singing = this.facing === 'away' && !this.turnAnim && this.moodName === 'sing';
			this.head.rotation.y = this.headYaw - glance;
			this.head.rotation.z = singing ? Math.sin(t * 3.2) * 0.12 : this.moodName === 'watch' ? Math.sin(t * 1.3) * 0.06 : Math.sin(t * 6) * 0.1;
			this.spinner.rotation.z = singing ? Math.sin(t * 3.2 + 0.6) * 0.025 : 0;

			// the key turns while she sings, slows when the song is ending
			this.warnT = Math.max(0, this.warnT - dt);
			const keyTo = singing ? (this.warnT > 0 ? 1.2 : 4) : 0;
			this.keySpeed += (keyTo - this.keySpeed) * Math.min(1, dt * 4);
			this.key.rotation.z += this.keySpeed * dt;

			// arms: swaying while she sings, hands on hips while watching, clapping when happy
			let aL = 0;
			let aR = 0;
			let zL = -0.2;
			let zR = 0.2;
			if (singing) {
				aL = Math.sin(t * 3.2) * 0.35;
				aR = -Math.sin(t * 3.2) * 0.35;
			} else if (this.moodName === 'happy') {
				const c = Math.abs(Math.sin(t * 7));
				aL = -1.3;
				aR = -1.3;
				zL = -0.2 + c * 0.45;
				zR = 0.2 - c * 0.45;
			} else {
				zL = -0.55;
				zR = 0.55;
				aL = Math.sin(t * 1.5) * 0.05;
			}
			if (this.spotT > 0) aR = -1.5; // pointing at who she caught
			const ease = 1 - Math.exp(-dt * 10);
			this.armL.rotation.x += (aL - this.armL.rotation.x) * ease;
			this.armR.rotation.x += (aR - this.armR.rotation.x) * ease;
			this.armL.rotation.z += (zL - this.armL.rotation.z) * ease;
			this.armR.rotation.z += (zR - this.armR.rotation.z) * ease;

			// blinking (and happy squints)
			this.blinkT -= dt;
			let lid = 0;
			if (this.blinkT < 0.14) lid = Math.sin((Math.max(0, this.blinkT) / 0.14) * Math.PI);
			if (this.blinkT <= 0) this.blinkT = 2 + Math.random() * 3;
			if (this.moodName === 'happy') lid = Math.max(lid, 0.5);
			this.lids.forEach((l) => (l.scale.y = Math.max(0.001, lid * l.userData.sy)));

			// the heart bulb: settles after a change, flickers in the warning
			const hb = this.heart.userData.base;
			const s = this.heart.scale.x;
			this.heart.scale.setScalar(s + (hb - s) * Math.min(1, dt * 6));
			if (this.warnT > 0) this.heartMat.color.set(Math.sin(t * 30) > 0 ? EYE.off : EYE.green);
			else if (this.light === 'green' && this.heartMat.color.getHex() !== new T.Color(EYE.green).getHex()) this.heartMat.color.set(EYE.green);

			// the searchlight
			this.beamOn += (this.beamTo - this.beamOn) * Math.min(1, dt * 6);
			this.beamMat.uniforms.opacity.value = this.beamOn * (0.34 + Math.sin(t * 9) * 0.05);
			this.beam.visible = this.beamOn > 0.01;
			this.beam.rotation.y = Math.sin(t * 1.7) * 0.32;

			// the spotlight on a caught runner
			if (this.spotT > 0) {
				this.spotT -= dt;
				const from = new T.Vector3();
				this.beam.getWorldPosition(from);
				this.group.worldToLocal(from);
				const to = this.group.worldToLocal(this.spotTarget.clone());
				this.spotBeam.visible = true;
				this.spotBeam.position.copy(from);
				this.spotBeam.lookAt(to);
				this.spotBeam.scale.set(1, 1, from.distanceTo(to));
				this.spotMat.opacity = Math.min(1, this.spotT * 3) * 0.55;
				if (this.spotT <= 0) {
					this.spotBeam.visible = false;
					this.oh.visible = false;
					this.smile.visible = true;
				}
			}
		}
	}

	RL.Tilly = Tilly;
	RL.Tilly.EYE = EYE;
})();
