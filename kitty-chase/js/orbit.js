/* Kitty Chase: the two heroes who are supplied models.
   KC.Orbit = Laith: OrbitKit/OrbitBoy.glb (version 2, packed byte for byte in models/OrbitBoy.v2.js).
   KC.Fares = Faris: FaresWeb/Fares.glb (packed by yalla-fares/tools/pack-avatar.cjs). It is private and never in the public repo:
   where the file is missing KC.Fares is not set, and kids.js uses the modelled Faris (faris.js) instead.
   Adapted from OrbitKit/OrbitPlayer.js. build() returns the same object as KC.Kids.build(), so the engine does not
   know the difference. Mesh, skeleton and clips are used as they are: every state below plays one of the
   embedded clips, and slides, stumbles and flights only tilt the group around him. */
(function () {
	'use strict';
	const T = window.THREE;
	const KC = (window.KC = window.KC || {});
	const ONCE = {Jump: 1, Wave: 1, Dance: 1, Laugh: 1, Wink: 1, Surprise: 1, Yum: 1};
	// state -> clip. 'run' and 'stumble' pick Walk or Run from the real speed
	const STATE = {idle: 'Idle', sad: 'Idle', cuddle: 'Wave', select: 'Wave', celebrate: 'Wave', cool: 'Wave', run: 'Run', stumble: 'Run', jump: 'Jump', fall: 'Jump', land: 'Jump', slide: 'Jump', fly: 'Jump'};
	const WALK_BELOW = 0.75; // setSpeed() value: about 5.6 m/s
	// A soft light that falls on him alone, so the sun and the warm colour grade never turn his skin dark or orange. Linear RGB, measured
	// against the neutral light of OrbitKit/OrbitViewer.html at morning, afternoon and sunset: the blue in the skin's light only cancels the
	// yellow of the grade, the warmth in the hair's light its blue shadows. The world's light and his supplied materials are not touched.
	const LAITH_FILL = {Face: [0.6, 0.82, 1.12], Hair: [0.75, 0.7, 0.55], other: [0.7, 0.7, 0.7]};
	// Faris's face is a finished picture: tone curve and grade moved its colours by dE 12, so nothing in the game may touch them.
	// Alpha 64 tells the last pass (look.js) to leave these pixels alone; without that pass toneMapped does the same.
	// His neck, hands and clothes get the lights his face was made for (FaresMatch/FaresPortrait.js), fixed to the camera, in place of the world's.
	const rgb = (hex, k) => 'vec3(' + new T.Color(hex).multiplyScalar(k).toArray().map((n) => n.toFixed(5)).join() + ')';
	const FARIS_LIGHT = `
		vec3 geometryPosition = - vViewPosition, geometryNormal = normal, geometryClearcoatNormal = vec3( 0.0 );
		vec3 geometryViewDir = isOrthographic ? vec3( 0.0, 0.0, 1.0 ) : normalize( vViewPosition );
		material.dfg = texture2D( dfgLUT, vec2( material.roughness, saturate( dot( geometryNormal, geometryViewDir ) ) ) ).rg;
		material.multiScatteringCompensation = 1.0 + material.specularColorBlended * ( 1.0 / ( material.dfg.x + material.dfg.y ) - 1.0 );
		IncidentLight directLight; directLight.visible = true;
		directLight.color = ${rgb(0xfff4e9, 1.94)}; directLight.direction = normalize( vec3( -3.0, 4.0, 4.0 ) );
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
		directLight.color = ${rgb(0xffedb2, 1.7)}; directLight.direction = normalize( vec3( 3.0, 4.0, -4.0 ) );
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
		vec3 irradiance = mix( ${rgb(0xffede5, 1.68)}, ${rgb(0xfffffc, 1.68)}, 0.5 * geometryNormal.y + 0.5 );
		vec3 iblIrradiance = vec3( 0.0 ), radiance = vec3( 0.0 ), clearcoatRadiance = vec3( 0.0 );`;
	function finished(m) {
		m.toneMapped = m.fog = false;
		m.onBeforeCompile = (sh) => {
			sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_begin>', FARIS_LIGHT).replace('#include <lights_fragment_maps>', '')
				.replace('#include <dithering_fragment>', 'gl_FragColor.a = 64.0;');
		};
		m.customProgramCacheKey = () => 'faris-finished';
	}
	// what keeps his face alive between and during the clips: blinks, a wandering look, brows (from FaresMatch/FaresController.js).
	// before() takes it all back so that the mixer finds its own values.
	function alive(model) {
		const head = model.getObjectByName('Head'), rest = new T.Quaternion(), faces = [], clamp = T.MathUtils.clamp;
		model.traverse((o) => { if (o.morphTargetDictionary && 'BlinkL' in o.morphTargetDictionary) faces.push({at: o.morphTargetDictionary, w: o.morphTargetInfluences, old: null}); });
		let t = 0, blinkAt = 2.3, lookAt = 1.5, x = 0, y = 0, toX = 0, toY = 0;

		return {
			before() {
				if (!faces[0].old) return;
				head.quaternion.copy(rest);
				faces.forEach((f) => f.old.forEach((v, i) => (f.w[i] = v)));
			},
			after(dt, idle) {
				t += dt;
				if (t > lookAt) {
					lookAt = t + 1.4 + Math.random() * 2.6;
					const away = Math.random() < 0.5; // half of the time he looks at the player
					toX = away ? Math.random() * 1.2 - 0.6 : 0;
					toY = away ? Math.random() * 0.6 - 0.3 : 0;
				}
				const k = 1 - Math.exp(-8 * dt), d = t - blinkAt, blink = d > 0 && d < 0.18 ? Math.sin((Math.PI * d) / 0.18) : 0;
				x += ((idle ? toX : 0) - x) * k;
				y += ((idle ? toY : 0) - y) * k;
				if (d >= 0.18) blinkAt = t + 2 + Math.random() * 2.8;
				rest.copy(head.quaternion);
				head.rotateY(x * 0.105).rotateX(y * 0.055); // at most 4 degrees
				faces.forEach(({at, w}, i) => {
					faces[i].old = w.slice();
					const open = 0.988 - w[at.Squint] * 0.62 - w[at.Smile] * 0.18; // a lid that is half shut by a smile has less way to go
					for (const n of ['BlinkL', 'BlinkR']) w[at[n]] = clamp(Math.max(blink, w[at[n]]), 0, Math.max(0, open));
					w[at.Wide] *= 1 - blink;
					w[at.LookX] += x * 0.71 * (1 - blink);
					w[at.LookY] += y * 0.68 * (1 - blink);
					if (idle) w[at.BrowUp] += 0.09 * Math.max(0, Math.sin(t * 0.7));
				});
			}
		};
	}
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

	// id, glb (base64, or a promise of an ArrayBuffer), height in the game and tall (the model's own) in metres, state -> clip changes, fill, prep(clips, scene), equip(model, items)
	// jump: the Jump clip in seconds: where a slide starts, deepest crouch, just before the feet leave the ground, highest point, feet down again
	// face: {y, h, w}: middle, height and least width of his close-up picture, react: the states that answer a tap on him (game.js)
	// lift: how far a slide raises him so that his back or hands just touch the ground, in metres
	function supplied({id, glb, height, tall, state: own, jump: J, lift, fill: light, prep, equip, face, react}) {
		const STATES = Object.assign({}, STATE, own);
		const CLIPS = [...new Set(Object.values(STATES).concat('Walk'))];
		const HOLD = {jump: J.apex, fall: J.down, slide: J.crouch, fly: J.apex}; // these states stop the clip here until the next state
		let asset = null;
		const ready = Promise.resolve(glb).then((data) => {
			if (!data) throw new Error('kid:' + id + ': the packed model is not loaded');
			glb = null; // the text is not needed twice
			if (typeof data === 'string') {
				const s = atob(data), bytes = new Uint8Array(s.length);
				for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
				data = bytes.buffer;
			}
			return new Promise((res, rej) => new T.GLTFLoader().parse(data, '', res, rej));
		}).then((gltf) => {
			const clips = {};
			gltf.animations.forEach((c) => (clips[c.name] = c));
			const missing = CLIPS.filter((n) => !clips[n]);
			if (missing.length) throw new Error('kid:' + id + ' has no clip ' + missing.join(', '));
			clips.Jump = clips.Jump.clone();
			prep(clips, gltf.scene);
			if (light) {
				const fill = {};
				for (const n in light) fill[n] = fillMap(light[n]);
				gltf.scene.traverse((o) => {
					if (o.isMesh) o.material.envMap = fill[o.material.name] || fill.other;
				});
			}
			asset = {scene: gltf.scene, clips};
		});

		function build() {
			if (!asset) throw new Error('kid:' + id + ': the model did not load');
			const root = new T.Group();
			root.name = 'kid:' + id;
			const bank = new T.Group();
			const model = T.SkeletonUtils.clone(asset.scene);
			model.rotation.y = Math.PI; // the model faces +Z, the game runs toward -Z
			model.scale.setScalar(height / tall);
			bank.rotation.order = 'YXZ';
			root.add(bank);
			bank.add(model);
			const info = {triangles: 0, meshes: 0, bones: 0, clips: CLIPS};
			const materials = [];
			model.traverse((o) => {
				if (o.isBone) info.bones++;
				if (!o.isMesh) return;
				info.meshes++;
				info.triangles += o.geometry.index.count / 3;
				o.castShadow = true;
				materials.push(o.material);
				o.frustumCulled = false; // the clips reach outside the bind-pose box
			});

			const mixer = new T.AnimationMixer(model);
			const life = face && alive(model);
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
				id, root, height, react, face: face && {y: (face.y * height) / tall, h: (face.h * height) / tall, w: (face.w * height) / tall}, anchors: {}, info,
				materials,
				ownLight: true, // he brings his own fill: the engine's sky light (envMap) is not for him
				get state() {
					return state;
				},
				get clip() {
					return clip;
				},
				play(name) {
					if (!STATES[name] || name === state) return api; // lane changes and pick-ups have no clip: the lean shows them
					state = name;
					if (name === 'stumble') trip = 1;
					const moving = name === 'run' || name === 'stumble';
					const from = {jump: J.off, fall: J.apex, land: J.down, slide: J.dip, fly: J.off}[name];
					// going from one part of the jump to another there is nothing to fade: move along the clip
					if (clip === 'Jump' && (name === 'jump' || name === 'slide')) acts.Jump.time = from;
					if (clip === 'Jump' && name === 'land') acts.Jump.time = Math.max(acts.Jump.time, J.down);
					fadeTo(moving ? gait() : STATES[name], name === 'jump' || name === 'slide' ? 0.08 : 0.15, from);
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
					if (life) life.before();
					mixer.update(dt);
					if (life) life.after(dt, clip === 'Idle');
					const k = 1 - Math.exp(-dt * 14);
					lean += (leanTo - lean) * k;
					tilt += ((TILT[state] || 0) - tilt) * k;
					trip = Math.max(0, trip - dt / 0.6);
					bank.rotation.set(tilt - 0.4 * Math.sin(Math.PI * trip), -lean * 0.2, -lean * 0.22);
					// lying back he turns about his heels: keep the back off the ground and the body over his spot
					const s = Math.max(0, Math.sin(tilt));
					bank.position.set(0, lift * s, -0.4 * s);
				},
				dispose() {
					mixer.removeEventListener('finished', onEnd);
					mixer.stopAllAction();
					mixer.uncacheRoot(model);
					root.removeFromParent();
					model.traverse((o) => {
						if (!o.isMesh) return;
						o.geometry.dispose();
						[o.material.map, o.material.emissiveMap, o.material].forEach((x) => x && x.dispose());
						if (o.skeleton) o.skeleton.dispose();
					});
				}
			};
			// a wave or a laugh plays once, then he stands easy again
			function onEnd(e) {
				if (e.action === acts[clip] && clip !== 'Jump') api.play('idle');
			}
			mixer.addEventListener('finished', onEnd);
			if (equip) {
				api.equip = (items) => equip(model, items || []);
				api.equip([]);
			}
			api.play('idle');

			return api;
		}

		return {ready, build};
	}

	KC.Orbit = supplied({
		id: 'laith', glb: KC.ORBIT_GLB, height: 1.25, tall: 1.15, lift: 0.18, fill: LAITH_FILL,
		jump: {dip: 0.04, crouch: 0.13, off: 0.21, apex: 0.48, down: 0.69},
		// the game moves him up and down, so the clip's own flight arc comes out (the kit's physicsJump); the knees stay
		prep({Jump}) {
			const hips = Jump.tracks.find((t) => t.name === 'Hips.position');
			for (let i = 0; i < hips.times.length; i++) {
				const u = Math.min(1, Math.max(0, (hips.times[i] / Jump.duration - 0.272) / 0.441));
				hips.values[i * 3 + 1] -= 0.17632 * 4 * u * (1 - u);
			}
		}
	});
	KC.ORBIT_GLB = null;

	const YF = window.YF;
	// on the website his model is locked (yalla-fares/js/lock.js): only a device that was unlocked there has him here
	const locked = !!(YF && !YF.GLB && YF.Lock && YF.Lock.ready && window.isSecureContext && location.protocol !== 'file:');
	if (!YF || !(YF.GLB || locked)) return;
	const TINT = {red: '#d8322c', teal: '#16b3a8', gold: '#ffc928', pink: '#ff8fb1', orange: '#ff8a1f', lime: '#9ddb3a', home: '#ff5a4e', away: '#3fb6ff'};
	const WORN = {cap: 'Cap', shades: 'Onyx', kit: 'Knit', shoes: 'Suede'}; // shop item -> the material it colours
	KC.Fares = supplied({
		id: 'faris', glb: YF.GLB || YF.Lock.open().then((o) => { KC.Kids.list.find((k) => k.id === 'faris').portrait = URL.createObjectURL(o.face); return o.glb; }), height: 1.09, tall: 1.03, lift: 0.02, state: {celebrate: 'Dance', laugh: 'Laugh', wink: 'Wink', surprise: 'Surprise', yum: 'Yum'},
		face: {y: 0.881, h: 0.348, w: 0.225}, react: ['laugh', 'wink', 'surprise', 'yum'], // the approved portrait (FaresPortrait.js): metres in the model's own size
		jump: {dip: 0.25, crouch: 0.515, off: 0.25, apex: 0.515, down: 0.8}, // no crouch in his clip: he slides with his knees drawn up
		prep(clips, scene) {
			clips.Jump.tracks = clips.Jump.tracks.filter((t) => t.name !== 'Hips.position'); // all of it is the flight arc
			['Cap', 'Chef', 'Bunny', 'Bow', 'Abaya', 'Glasses'].forEach((n) => { // the kit ships its accessories shrunk to nothing
				const o = scene.getObjectByName(n);
				o.scale.setScalar(1);
				o.visible = false;
			});
			scene.traverse((o) => { if (o.isMesh) { o.material.userData.plain = o.material.color.getHex(); finished(o.material); } });
		},
		// shop ids ('cap_teal', 'kit_home'); shortcut: the model has no cape and no bag, add meshes for them if he should wear those
		equip(model, items) {
			const on = {};
			items.forEach((it) => { const [type, name] = it.split('_'); if (WORN[type]) on[WORN[type]] = TINT[name]; });
			model.getObjectByName('Cap').visible = !!on.Cap;
			model.getObjectByName('Glasses').visible = !!on.Onyx;
			model.traverse((o) => { if (o.isMesh) o.material.color.set(on[o.material.name] || o.material.userData.plain); });
		}
	});
	YF.GLB = null;
	KC.Fares.locked = locked;
	KC.Fares.ready.catch(() => { KC.Fares = null; }); // no internet: the modelled Faris plays
})();
