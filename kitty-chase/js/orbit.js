/* Kitty Chase: Laith, played by the supplied model OrbitKit/OrbitBoy.glb (version 2, packed byte for byte in models/OrbitBoy.v2.js).
   Adapted from OrbitKit/OrbitPlayer.js. KC.Orbit.build() returns the same object as KC.Kids.build(), so the engine does not
   know the difference. The mesh, skeleton, materials and clips are used as they are: every state below plays one of the five
   embedded clips, and slides, stumbles and flights only tilt the group around him. */
(function () {
	'use strict';
	const T = window.THREE;
	const KC = (window.KC = window.KC || {});
	const HEIGHT = 1.25; // Laith's height in the game, in metres; the model is 1.15 tall
	const CLIPS = ['Idle', 'Walk', 'Run', 'Jump', 'Wave'];
	const ONCE = {Jump: 1, Wave: 1};
	// state -> clip. 'run' and 'stumble' pick Walk or Run from the real speed
	const STATE = {idle: 'Idle', sad: 'Idle', cuddle: 'Wave', select: 'Wave', celebrate: 'Wave', cool: 'Wave', run: 'Run', stumble: 'Run', jump: 'Jump', fall: 'Jump', land: 'Jump', slide: 'Jump', fly: 'Jump'};
	const WALK_BELOW = 0.75; // setSpeed() value: about 5.6 m/s
	// the Jump clip in seconds: deepest crouch, just before the feet leave the ground, highest point, feet down again
	const CROUCH = 0.13, OFF = 0.21, APEX = 0.48, DOWN = 0.69;
	const HOLD = {jump: APEX, fall: DOWN, slide: CROUCH, fly: APEX}; // these states stop the clip here until the next state
	// A soft light that falls on him alone, so the sun and the warm colour grade never turn his skin dark or orange. Linear RGB, measured
	// against the neutral light of OrbitKit/OrbitViewer.html at morning, afternoon and sunset: the blue in the skin's light only cancels the
	// yellow of the grade, the warmth in the hair's light its blue shadows. The world's light and his supplied materials are not touched.
	const FILL = {Face: [0.6, 0.82, 1.12], Hair: [0.75, 0.7, 0.55], other: [0.7, 0.7, 0.7]};
	const TILT = {slide: 1.4, fly: -0.45}; // + leans back, - leans forward

	function fillMap(rgb) {
		const w = 64, h = 32, d = new Float32Array(w * h * 4);
		for (let i = 0; i < w * h; i++) {
			const u = 0.86 + (0.14 * Math.floor(i / w)) / (h - 1); // a little less from below: row 0 is straight down
			for (let c = 0; c < 3; c++) d[i * 4 + c] = rgb[c] * u;
			d[i * 4 + 3] = 1;
		}
		const t = new T.DataTexture(d, w, h, T.RGBAFormat, T.FloatType);
		t.mapping = T.EquirectangularReflectionMapping;
		t.needsUpdate = true;

		return t;
	}

	let asset = null;
	const ready = new Promise((res, rej) => {
		if (!KC.ORBIT_GLB) throw new Error('models/OrbitBoy.v2.js is not loaded');
		const s = atob(KC.ORBIT_GLB);
		const bytes = new Uint8Array(s.length);
		for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
		KC.ORBIT_GLB = null; // the text is not needed twice
		new T.GLTFLoader().parse(bytes.buffer, '', res, rej);
	}).then((gltf) => {
		const clips = {};
		gltf.animations.forEach((c) => (clips[c.name] = c));
		const missing = CLIPS.filter((n) => !clips[n]);
		if (missing.length) throw new Error('OrbitBoy.glb has no clip ' + missing.join(', '));
		// the game moves him up and down, so the clip's own flight arc comes out (the kit's physicsJump); the knees stay
		const jump = (clips.Jump = clips.Jump.clone());
		const hips = jump.tracks.find((t) => t.name === 'Hips.position');
		for (let i = 0; i < hips.times.length; i++) {
			const u = Math.min(1, Math.max(0, (hips.times[i] / jump.duration - 0.272) / 0.441));
			hips.values[i * 3 + 1] -= 0.17632 * 4 * u * (1 - u);
		}
		const fill = {};
		for (const n in FILL) fill[n] = fillMap(FILL[n]);
		gltf.scene.traverse((o) => {
			if (o.isMesh) o.material.envMap = fill[o.material.name] || fill.other;
		});
		asset = {scene: gltf.scene, clips};
	});

	function build() {
		if (!asset) throw new Error('KC.Orbit: OrbitBoy.glb did not load');
		const root = new T.Group();
		root.name = 'kid:laith';
		const bank = new T.Group();
		const model = T.SkeletonUtils.clone(asset.scene);
		model.rotation.y = Math.PI; // the model faces +Z, the game runs toward -Z
		model.scale.setScalar(HEIGHT / 1.15);
		bank.rotation.order = 'YXZ';
		root.add(bank);
		bank.add(model);
		const info = {triangles: 0, meshes: 0, bones: 0, clips: CLIPS};
		const materials = [];
		model.traverse((o) => {
			if (o.isBone) info.bones++;
			if (!o.isSkinnedMesh) return;
			info.meshes++;
			info.triangles += o.geometry.index.count / 3;
			o.castShadow = true;
			materials.push(o.material);
			o.frustumCulled = false; // the clips reach outside the bind-pose box
		});

		const mixer = new T.AnimationMixer(model);
		const acts = {};
		CLIPS.forEach((n) => {
			const a = (acts[n] = mixer.clipAction(asset.clips[n]));
			if (!ONCE[n]) return;
			a.setLoop(T.LoopOnce, 1);
			a.clampWhenFinished = true;
		});
		let state = '', clip = '', speed = 1, lean = 0, leanTo = 0, tilt = 0, trip = 0;

		function fadeTo(name, fade, from) {
			if (name === clip) return;
			const next = acts[name], last = acts[clip];
			next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1);
			next.time = from || 0;
			next.play();
			if (last) next.crossFadeFrom(last, fade, false);
			clip = name;
		}
		const gait = () => (speed < WALK_BELOW ? 'Walk' : 'Run');

		const api = {
			id: 'laith', root, height: HEIGHT, anchors: {}, info,
			materials,
			ownLight: true, // he brings his own fill: the engine's sky light (envMap) is not for him
			get state() {
				return state;
			},
			get clip() {
				return clip;
			},
			play(name) {
				if (!STATE[name] || name === state) return api; // lane changes and pick-ups have no clip: the lean shows them
				state = name;
				if (name === 'stumble') trip = 1;
				const moving = name === 'run' || name === 'stumble';
				const from = {jump: OFF, fall: APEX, land: DOWN, slide: 0.04, fly: OFF}[name];
				// going from one part of the jump to another there is nothing to fade: move along the clip
				if (clip === 'Jump' && (name === 'jump' || name === 'slide')) acts.Jump.time = from;
				if (clip === 'Jump' && name === 'land') acts.Jump.time = Math.max(acts.Jump.time, DOWN);
				fadeTo(moving ? gait() : STATE[name], name === 'jump' || name === 'slide' ? 0.08 : 0.15, from);
				if (clip === 'Jump') acts.Jump.paused = false;

				return api;
			},
			setLean(v) {
				leanTo = Math.max(-1, Math.min(1, v || 0));
			},
			setSpeed(k) {
				speed = Math.max(0.3, Math.min(2.2, k || 0));
			},
			setGrounded(g) {
				if (g && (state === 'jump' || state === 'fall')) api.play('land');
			},
			update(dt) {
				if (!(dt > 0)) return;
				if (state === 'run' || state === 'stumble') {
					fadeTo(gait(), 0.15);
					acts.Run.timeScale = 0.62 + 0.38 * speed;
					acts.Walk.timeScale = 1.6;
				}
				if (clip === 'Jump') {
					const a = acts.Jump, end = HOLD[state], rate = state === 'land' ? 1.4 : 0.85; // 0.85: his 0.6 s jump
					if (end !== undefined && a.time + dt * rate >= end) {
						a.time = Math.min(end, a.time + dt * rate);
						a.timeScale = 0;
					} else a.timeScale = rate;
				}
				mixer.update(dt);
				const k = 1 - Math.exp(-dt * 14);
				lean += (leanTo - lean) * k;
				tilt += ((TILT[state] || 0) - tilt) * k;
				trip = Math.max(0, trip - dt / 0.6);
				bank.rotation.set(tilt - 0.4 * Math.sin(Math.PI * trip), -lean * 0.2, -lean * 0.22);
				// lying back he turns about his heels: keep the back off the ground and the body over his spot
				const s = Math.max(0, Math.sin(tilt));
				bank.position.set(0, 0.18 * s, -0.4 * s);
			},
			dispose() {
				mixer.removeEventListener('finished', onEnd);
				mixer.stopAllAction();
				mixer.uncacheRoot(model);
				root.removeFromParent();
				model.traverse((o) => {
					if (!o.isSkinnedMesh) return;
					o.geometry.dispose();
					[o.material.map, o.material.emissiveMap, o.material].forEach((x) => x && x.dispose());
					o.skeleton.dispose();
				});
			}
		};
		// a wave plays once, then he stands easy again
		function onEnd(e) {
			if (e.action === acts.Wave && clip === 'Wave') api.play('idle');
		}
		mixer.addEventListener('finished', onEnd);
		api.play('idle');

		return api;
	}

	KC.Orbit = {ready, build};
})();
