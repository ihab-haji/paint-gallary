/* Kit3D: the small 3D engine the party games share (Balloon Panic, Water Blaster Arena), on Three.js.
   Plain script, no modules: works offline and from a double-clicked file.

     const stage = new Kit3D.Stage(document.getElementById('stage'), {background: '#9fe0ff'})
     stage.onFrame = (dt, t) => {...}          every frame (dt already slowed by stage.timeScale, 0 while paused)
     stage.pointer = {down(p), move(p), up(p)} multi-touch: p = {id, x, y (CSS px), t}
     stage.tweens.to(obj, {x: 1}, {duration: .3, ease: 'backOut'})   stage.later(sec, fn)   stage.every(sec, fn, n)
     stage.fit(points, {dir, fov, margin})     aims the camera so every point is on screen
     stage.project(v3) -> {x, y}               stage.ground(x, y, h) -> the point on the plane at height h
     stage.reset()                             forgets every tween, timer and particle (a new round or scene)

   Also: Kit3D.mat (shared glossy toy materials), Kit3D.outline (ink edges), Kit3D.Particles, Kit3D.Confetti,
   Kit3D.Rope (a bendy tube), Kit3D.label (text sprites), Kit3D.Emitter, Kit3D.ease, Kit3D.dispose. */
(function () {
	'use strict';
	const T = window.THREE;
	const TAU = Math.PI * 2;
	const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
	const rand = (a, b) => a + Math.random() * (b - a);
	const pick = (v) => (Array.isArray(v) ? rand(v[0], v[1]) : v);

	/* ---------- easing ---------- */
	const ease = {
		linear: (t) => t,
		quadIn: (t) => t * t,
		quadOut: (t) => t * (2 - t),
		quadInOut: (t) => (t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t),
		cubicOut: (t) => 1 - Math.pow(1 - t, 3),
		expoOut: (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
		sineInOut: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
		backOut: (t) => {
			const c = 1.9;

			return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
		},
		backIn: (t) => {
			const c = 1.7;

			return (c + 1) * t * t * t - c * t * t;
		},
		elasticOut: (t) => (t === 0 || t === 1 ? t : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (TAU / 3)) + 1),
		bounceOut: (t) => {
			const n = 7.5625;
			const d = 2.75;
			if (t < 1 / d) return n * t * t;
			if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
			if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;

			return n * (t -= 2.625 / d) * t + 0.984375;
		}
	};

	/* ---------- a tiny event emitter ---------- */
	class Emitter {
		constructor() {
			this.map = new Map();
		}

		on(name, fn) {
			if (!this.map.has(name)) this.map.set(name, new Set());
			this.map.get(name).add(fn);

			return this;
		}

		off(name, fn) {
			const s = this.map.get(name);
			if (s) s.delete(fn);

			return this;
		}

		emit(name, ...args) {
			const s = this.map.get(name);
			if (s) [...s].forEach((fn) => fn(...args));

			return this;
		}
	}

	/* ---------- tweens: numbers on any object, run by the stage clock (so pause and slow motion just work) ---------- */
	class Tweens {
		constructor() {
			this.list = [];
		}

		// props: {key: to} or {key: {from, to}}. opts: duration (s), delay, ease, yoyo, repeat (-1 = forever), onUpdate, onComplete
		to(target, props, opts = {}) {
			const tw = {
				target, props, keys: Object.keys(props), from: {}, to: {},
				dur: Math.max(0.0001, opts.duration === undefined ? 0.3 : opts.duration), delay: opts.delay || 0,
				ease: typeof opts.ease === 'function' ? opts.ease : ease[opts.ease || 'quadOut'] || ease.quadOut,
				yoyo: !!opts.yoyo, repeat: opts.repeat || 0, onUpdate: opts.onUpdate, onComplete: opts.onComplete,
				t: 0, started: false, dead: false, back: false
			};
			this.list.push(tw);

			return tw;
		}

		start(tw) {
			tw.started = true;
			tw.keys.forEach((k) => {
				const v = tw.props[k];
				const obj = v !== null && typeof v === 'object';
				tw.from[k] = obj && v.from !== undefined ? v.from : tw.target[k];
				tw.to[k] = obj ? v.to : v;
				if (obj && v.from !== undefined) tw.target[k] = v.from;
			});
		}

		kill(target) {
			const list = Array.isArray(target) ? target : [target];
			this.list.forEach((tw) => list.includes(tw.target) && (tw.dead = true));
		}

		isTweening(target) {
			return this.list.some((tw) => !tw.dead && tw.target === target);
		}

		clear() {
			this.list.forEach((tw) => (tw.dead = true));
			this.list = [];
		}

		update(dt) {
			const list = this.list;
			for (let i = 0; i < list.length; i++) {
				const tw = list[i];
				if (tw.dead) continue;
				if (tw.delay > 0) {
					tw.delay -= dt;
					if (tw.delay > 0) continue;
				}
				if (!tw.started) this.start(tw);
				tw.t += dt;
				const p = Math.min(1, tw.t / tw.dur);
				const e = tw.ease(tw.back ? 1 - p : p);
				for (const k of tw.keys) tw.target[k] = tw.from[k] + (tw.to[k] - tw.from[k]) * e;
				if (tw.onUpdate) tw.onUpdate(tw, e);
				if (p >= 1) {
					if (tw.yoyo && !tw.back) {
						tw.back = true;
						tw.t = 0;
					} else if (tw.repeat !== 0) {
						if (tw.repeat > 0) tw.repeat--;
						tw.back = false;
						tw.t = 0;
					} else {
						tw.dead = true;
						if (tw.onComplete) tw.onComplete(tw);
					}
				}
			}
			if (list.length > 64 && list.some((tw) => tw.dead)) this.list = list.filter((tw) => !tw.dead);
			else if (list.length && list[0].dead) this.list = list.filter((tw) => !tw.dead);
		}
	}

	/* ---------- materials: soft, glossy vinyl-toy plastics, shared by colour ---------- */
	const MATS = new Map();
	const mat = {
		// a glossy toy surface (characters, balloons, props)
		toy(color, {rough = 0.42, coat = 0.5, sheen = 0, emissive = null, opacity = 1, side = T.FrontSide, flat = false} = {}) {
			const key = `toy|${color}|${rough}|${coat}|${sheen}|${emissive}|${opacity}|${side}|${flat}`;
			if (MATS.has(key)) return MATS.get(key);
			const m = new T.MeshPhysicalMaterial({
				color, roughness: rough, metalness: 0, clearcoat: coat, clearcoatRoughness: 0.28, sheen, sheenRoughness: 0.6,
				sheenColor: new T.Color(0xffffff), transparent: opacity < 1, depthWrite: opacity >= 1, opacity, side, flatShading: flat
			});
			if (emissive) {
				m.emissive = new T.Color(emissive);
				m.emissiveIntensity = 0.35;
			}
			m.userData.shared = true;
			MATS.set(key, m);

			return m;
		},
		// a matte surface (ground, wood, cloth)
		matte(color, {rough = 0.9, opacity = 1, side = T.FrontSide, flat = false} = {}) {
			const key = `matte|${color}|${rough}|${opacity}|${side}|${flat}`;
			if (MATS.has(key)) return MATS.get(key);
			const m = new T.MeshStandardMaterial({color, roughness: rough, metalness: 0, transparent: opacity < 1, opacity, side, flatShading: flat});
			m.userData.shared = true;
			MATS.set(key, m);

			return m;
		},
		// unlit (glows, eyes' shine, ink)
		basic(color, {opacity = 1, side = T.FrontSide, additive = false, depthWrite = true} = {}) {
			const key = `basic|${color}|${opacity}|${side}|${additive}|${depthWrite}`;
			if (MATS.has(key)) return MATS.get(key);
			const m = new T.MeshBasicMaterial({color, transparent: opacity < 1 || additive, opacity, side, depthWrite, blending: additive ? T.AdditiveBlending : T.NormalBlending, toneMapped: false});
			m.userData.shared = true;
			MATS.set(key, m);

			return m;
		}
	};

	/* ---------- ink outlines (an inverted hull pushed out along the normals): the app's drawn-with-a-marker edge ---------- */
	const INK_MATS = new Map();

	function inkMat(color = '#24124d', width = 0.018) {
		const key = `${color}|${width}`;
		if (INK_MATS.has(key)) return INK_MATS.get(key);
		const m = new T.MeshBasicMaterial({color, side: T.BackSide, toneMapped: false});
		m.onBeforeCompile = (sh) => {
			sh.uniforms.inkW = {value: width};
			sh.vertexShader = sh.vertexShader
				.replace('#include <common>', '#include <common>\nuniform float inkW;')
				.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += normalize(normal) * inkW;');
		};
		m.customProgramCacheKey = () => `ink${width}`;
		m.userData.shared = true;
		INK_MATS.set(key, m);

		return m;
	}

	// add an ink edge to a mesh (it follows the mesh: same parent transform); returns the mesh
	function outline(mesh, width = 0.018, color = '#24124d') {
		const o = new T.Mesh(mesh.geometry, inkMat(color, width));
		o.name = 'ink';
		o.userData.ink = true;
		o.castShadow = false;
		o.raycast = () => {};
		mesh.add(o);

		return mesh;
	}

	/* ---------- keep laptops cool ----------
	   These are kids' toy games on family laptops and tablets: a cool, quiet machine matters more than a
	   razor-sharp, 120 fps picture. The budget below holds for every game built on the Stage:
	   - at most 30 pictures a second while playing (a 120 Hz screen would otherwise draw 4x as many)
	   - 8 a second while paused, when the window is in the background, or after a quiet spell with no touches/keys
	   - nothing at all while the tab is hidden (the browser stops the loop)
	   - one canvas pixel per screen point (no 2x Retina rendering: about 4x fewer pixels to paint)
	   - the battery-saving graphics chip, not the separate, hotter one
	   - 1024 px sun shadows instead of 2048 (4x less shadow work)
	   - the page's looping CSS animations (a breathing play button, hopping characters) step with the same clock:
	     left alone the browser repaints them at the screen's 120 Hz, which cost more than the whole 3D scene */
	const COOL = {fps: 30, restFps: 8, idleAfter: 45, ratio: 1, minRatio: 0.75, shadowSize: 1024};

	const stepped = (a) => {
		try {
			return /steps|step-/.test(a.effect.getTiming().easing) || a.effect.getKeyframes().some((k) => /steps|step-/.test(k.easing || ''));
		} catch (e) {
			return false;
		}
	};

	/* ---------- the stage: renderer, scene, camera, light, loop, pointers ---------- */
	class Stage {
		// smooth: true = a game that is dragged with a finger (Brick Builder): 60 pictures a second at the screen's own sharpness,
		// stepping down by itself on a device that can't keep up. Everything else keeps the cool defaults above.
		constructor(parent, {background = '#9fe0ff', fov = 34, shadows = true, maxRatio = 2, smooth = false} = {}) {
			this.parent = parent;
			this.fps = smooth ? 60 : COOL.fps;
			const r = (this.renderer = new T.WebGLRenderer({antialias: true, powerPreference: smooth ? 'high-performance' : 'low-power', stencil: false}));
			this.maxRatio = Math.min(maxRatio, window.devicePixelRatio || 1, smooth ? maxRatio : COOL.ratio);
			this.ratio = this.maxRatio;
			r.setPixelRatio(this.ratio);
			r.outputColorSpace = T.SRGBColorSpace;
			r.toneMapping = T.NeutralToneMapping;
			r.toneMappingExposure = 1.05;
			r.shadowMap.enabled = shadows;
			r.shadowMap.type = T.PCFShadowMap;
			r.domElement.style.touchAction = 'none';
			r.domElement.setAttribute('aria-hidden', 'true');
			parent.appendChild(r.domElement);

			const scene = (this.scene = new T.Scene());
			scene.background = new T.Color(background);
			// soft studio reflections: what makes the plastic look like plastic
			const pm = new T.PMREMGenerator(r);
			scene.environment = pm.fromScene(new T.RoomEnvironment(), 0.04).texture;
			scene.environmentIntensity = 0.55;
			pm.dispose();

			this.camera = new T.PerspectiveCamera(fov, 1, 0.1, 400);
			this.camBase = new T.Vector3(0, 10, 10);
			this.camLook = new T.Vector3();
			this.zoom = 1; // >1 leans in toward the look point
			this.shakeT = 0;
			this.shakeP = 0;

			// one warm sun with soft shadows, a sky/ground fill, and a little rim
			this.hemi = new T.HemisphereLight('#dff4ff', '#7a8a55', 1.15);
			scene.add(this.hemi);
			const sun = (this.sun = new T.DirectionalLight('#fff3dc', 2.4));
			sun.position.set(-6, 14, 8);
			sun.castShadow = shadows;
			sun.shadow.mapSize.set(COOL.shadowSize, COOL.shadowSize);
			sun.shadow.bias = -0.0004;
			sun.shadow.normalBias = 0.02;
			sun.shadow.radius = 4;
			scene.add(sun, sun.target);
			this.setShadowBox(12);

			this.world = new T.Group(); // everything a game builds goes in here; reset() empties it
			scene.add(this.world);

			this.tweens = new Tweens();
			this.timers = [];
			this.timeScale = 1;
			this.paused = false;
			this.time = 0; // scaled seconds since the page opened
			this.onFrame = null;
			this.particles = [];
			this.ticking = new Set(); // things with an update(dt, t) run every frame (particles, confetti)

			this.pointer = null;
			this.ptrs = new Map();
			this.bindPointers();

			this.resize();
			this.ro = new ResizeObserver(() => this.resize());
			this.ro.observe(parent);
			addEventListener('resize', () => this.resize());

			// adaptive sharpness: if the device struggles, draw a little softer rather than stutter
			this.perf = {acc: 0, n: 0, slow: 0, fast: 0};
			this.last = performance.now();
			this.lastDraw = 0;
			this.cssLoops = new Set();
			this.cssScan = 0;
			this.watchActivity();
			r.setAnimationLoop((now) => this.tick(now));
		}

		// remember when someone last touched, clicked or pressed a key, and which keys are held down
		watchActivity() {
			this.active = performance.now();
			this.keysDown = new Set();
			const poke = () => (this.active = performance.now());
			['pointerdown', 'pointermove', 'wheel', 'touchstart'].forEach((ev) => addEventListener(ev, poke, {passive: true, capture: true}));
			addEventListener('keydown', (e) => (poke(), this.keysDown.add(e.code)), true);
			addEventListener('keyup', (e) => (poke(), this.keysDown.delete(e.code)), true);
			addEventListener('blur', () => this.keysDown.clear());
			addEventListener('focus', poke);
		}

		// how many pictures a second right now: the full (already modest) rate while someone is playing, a trickle otherwise
		get fpsNow() {
			if (this.paused || !document.hasFocus()) return COOL.restFps;
			const busy = this.ptrs.size > 0 || this.keysDown.size > 0;
			if (!busy && performance.now() - this.active > COOL.idleAfter * 1000) return COOL.restFps;

			return this.fps;
		}

		// the browser calls this at the screen's refresh rate (60-120 Hz); only draw when the budget allows
		tick(now) {
			if (now - this.lastDraw < 1000 / this.fpsNow - 2) return;
			const gap = this.lastDraw ? now - this.lastDraw : 0;
			this.lastDraw = now;
			this.paceCss(now, gap);
			this.frame(now);
		}

		// take the page's endless CSS animations off the browser's own (screen-rate) clock and advance them here instead
		paceCss(now, gap) {
			if (now - this.cssScan > 400) {
				this.cssScan = now;
				for (const a of document.getAnimations()) {
					if (a.playState !== 'running' || this.cssLoops.has(a) || !a.effect) continue;
					if (a.effect.getComputedTiming().iterations !== Infinity) continue; // short one-off moves play normally
					if (stepped(a)) continue; // a blink that changes twice a cycle is already cheap; stepping it every frame would repaint it every frame
					a.pause();
					this.cssLoops.add(a);
					// a size/position move stepped from here would make the browser re-draw the element at every new size; keep its picture and just move it
					const el = a.effect.target;
					if (el && el.style && !el.style.willChange && a.effect.getKeyframes().some((k) => k.transform || k.scale || k.translate || k.rotate)) el.style.willChange = 'transform';
				}
			}
			const step = Math.min(gap, 250);
			for (const a of this.cssLoops) {
				const el = a.effect && a.effect.target;
				if (a.playState !== 'paused' || !el || !el.isConnected) {
					this.cssLoops.delete(a);
					continue;
				}
				a.currentTime = (a.currentTime || 0) + step * a.playbackRate;
			}
		}

		setShadowBox(size, at = new T.Vector3()) {
			const c = this.sun.shadow.camera;
			c.left = -size;
			c.right = size;
			c.top = size;
			c.bottom = -size;
			c.near = 0.5;
			c.far = 60;
			c.updateProjectionMatrix();
			this.sun.target.position.copy(at);
			this.sun.position.copy(at).add(new T.Vector3(-6, 14, 8));
		}

		get w() {
			return this.parent.clientWidth || innerWidth;
		}

		get h() {
			return this.parent.clientHeight || innerHeight;
		}

		resize() {
			const w = this.w;
			const h = this.h;
			if (!w || !h) return;
			this.renderer.setSize(w, h, false);
			this.renderer.domElement.style.width = `${w}px`;
			this.renderer.domElement.style.height = `${h}px`;
			this.camera.aspect = w / h;
			this.camera.updateProjectionMatrix();
			this.particles.forEach((p) => p.resize && p.resize());
			if (this.onResize) this.onResize(w, h);
		}

		/* ----- camera ----- */
		// put the camera on the line from `look` along `dir`, far enough back that every point fits (with a margin, in screen fractions).
		// center: true also slides the view so the points sit in the middle of the screen (no empty band on one side)
		fit(points, {dir = new T.Vector3(0, 1, 1), look = null, margin = 0.06, fov = null, center = false} = {}) {
			if (center) {
				let c = look ? look.clone() : points.reduce((s, p) => s.add(p), new T.Vector3()).multiplyScalar(1 / points.length);
				for (let k = 0; k < 4; k++) {
					const dist = this.fit(points, {dir, look: c, margin, fov});
					const cam = this.camera;
					let x0 = Infinity;
					let x1 = -Infinity;
					let y0 = Infinity;
					let y1 = -Infinity;
					const v = new T.Vector3();
					for (const p of points) {
						v.copy(p).project(cam);
						x0 = Math.min(x0, v.x);
						x1 = Math.max(x1, v.x);
						y0 = Math.min(y0, v.y);
						y1 = Math.max(y1, v.y);
					}
					const halfH = dist * Math.tan((cam.fov * Math.PI) / 360);
					const right = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
					const up = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
					c = c.clone().addScaledVector(right, ((x0 + x1) / 2) * halfH * cam.aspect).addScaledVector(up, ((y0 + y1) / 2) * halfH);
				}

				return this.fit(points, {dir, look: c, margin, fov});
			}
			const cam = this.camera;
			if (fov) cam.fov = fov;
			cam.updateProjectionMatrix();
			const d = dir.clone().normalize();
			const c = look ? look.clone() : points.reduce((s, p) => s.add(p), new T.Vector3()).multiplyScalar(1 / points.length);
			let lo = 0.5;
			let hi = 400;
			const ok = (dist) => {
				cam.position.copy(c).addScaledVector(d, dist);
				cam.lookAt(c);
				cam.updateMatrixWorld(true);
				const v = new T.Vector3();
				for (const p of points) {
					v.copy(p).project(cam);
					if (v.z > 1 || Math.abs(v.x) > 1 - margin * 2 || Math.abs(v.y) > 1 - margin * 2) return false;
				}

				return true;
			};
			for (let i = 0; i < 40; i++) {
				const m = (lo + hi) / 2;
				if (ok(m)) hi = m;
				else lo = m;
			}
			ok(hi);
			this.camBase.copy(cam.position);
			this.camLook.copy(c);

			return hi;
		}

		shake(power = 0.15, seconds = 0.3) {
			if (Kit3D.reducedMotion) power *= 0.3;
			this.shakeP = Math.max(this.shakeP, power);
			this.shakeT = Math.max(this.shakeT, seconds);
			this.shakeDur = Math.max(this.shakeT, 0.01);
		}

		placeCamera(dt) {
			const cam = this.camera;
			cam.position.copy(this.camLook).lerp(this.camBase, 1 / this.zoom);
			if (this.shakeT > 0) {
				this.shakeT -= dt;
				const k = this.shakeP * Math.max(0, this.shakeT / this.shakeDur);
				cam.position.x += (Math.random() - 0.5) * k;
				cam.position.y += (Math.random() - 0.5) * k;
				cam.position.z += (Math.random() - 0.5) * k * 0.5;
			}
			cam.lookAt(this.camLook);
		}

		// world point -> CSS pixels on the page
		project(v) {
			const p = (this._pv || (this._pv = new T.Vector3())).copy(v).project(this.camera);

			return {x: (p.x * 0.5 + 0.5) * this.w, y: (-p.y * 0.5 + 0.5) * this.h, behind: p.z > 1};
		}

		// CSS pixels -> the point on the horizontal plane at height h (null if the ray misses it)
		ground(x, y, h = 0) {
			const rc = this._rc || (this._rc = new T.Raycaster());
			rc.setFromCamera(new T.Vector2((x / this.w) * 2 - 1, -(y / this.h) * 2 + 1), this.camera);
			const plane = new T.Plane(new T.Vector3(0, 1, 0), -h);
			const out = new T.Vector3();

			return rc.ray.intersectPlane(plane, out) ? out : null;
		}

		// how many CSS pixels one world unit is at this point (for finger-sized hit areas)
		pxPerUnit(v) {
			const a = this.project(v);
			const b = this.project(new T.Vector3(v.x + 1, v.y, v.z));

			return Math.hypot(b.x - a.x, b.y - a.y) || 1;
		}

		/* ----- timers (stage time: slowed and paused with the game) ----- */
		later(seconds, fn) {
			const tm = {at: this.time + seconds, fn, dead: false};
			this.timers.push(tm);

			return tm;
		}

		every(seconds, fn, count = Infinity) {
			const tm = {at: this.time + seconds, fn, every: seconds, left: count, dead: false};
			this.timers.push(tm);

			return tm;
		}

		runTimers() {
			const due = this.timers.filter((tm) => !tm.dead && tm.at <= this.time);
			for (const tm of due) {
				if (tm.dead) continue;
				if (tm.every) {
					tm.left--;
					tm.at += tm.every;
					if (tm.left <= 0) tm.dead = true;
				} else {
					tm.dead = true;
				}
				tm.fn();
			}
			if (due.length) this.timers = this.timers.filter((tm) => !tm.dead);
		}

		/* ----- pointers: every finger is tracked from down to up; lost fingers are always released ----- */
		bindPointers() {
			const el = this.renderer.domElement;
			const xy = (e) => {
				const r = el.getBoundingClientRect();

				return {x: e.clientX - r.left, y: e.clientY - r.top};
			};
			el.addEventListener('pointerdown', (e) => {
				e.preventDefault();
				try {
					el.setPointerCapture(e.pointerId);
				} catch (err) {
					/* synthetic events */
				}
				const p = {id: e.pointerId, ...xy(e), t: performance.now(), x0: 0, y0: 0, down: true};
				p.x0 = p.x;
				p.y0 = p.y;
				this.ptrs.set(e.pointerId, p);
				if (this.pointer && this.pointer.down && !this.paused) this.pointer.down(p);
			});
			el.addEventListener('pointermove', (e) => {
				const p = this.ptrs.get(e.pointerId);
				if (!p) return;
				Object.assign(p, xy(e), {t: performance.now()});
				if (this.pointer && this.pointer.move && !this.paused) this.pointer.move(p);
			});
			const up = (e) => {
				const p = this.ptrs.get(e.pointerId);
				if (!p) return;
				Object.assign(p, xy(e), {t: performance.now(), down: false});
				this.ptrs.delete(e.pointerId);
				if (this.pointer && this.pointer.up) this.pointer.up(p);
			};
			el.addEventListener('pointerup', up);
			el.addEventListener('pointercancel', up);
			el.addEventListener('lostpointercapture', up);
			el.addEventListener('contextmenu', (e) => e.preventDefault());
			addEventListener('blur', () => this.releaseAll());
		}

		releaseAll() {
			const list = [...this.ptrs.values()];
			this.ptrs.clear();
			list.forEach((p) => {
				p.down = false;
				if (this.pointer && this.pointer.up) this.pointer.up(p);
			});
		}

		/* ----- the loop ----- */
		frame(now) {
			const real = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
			this.last = now;
			this.tunePerf(real);
			const dt = this.paused ? 0 : real * this.timeScale;
			this.time += dt;
			if (!this.paused) {
				this.runTimers();
				this.tweens.update(dt);
				this.ticking.forEach((o) => o.update(dt, this.time));
			}
			if (this.onFrame) this.onFrame(dt, this.time, real);
			this.placeCamera(this.paused ? 0 : real);
			if (this.draw) this.draw(); // a game with its own picture pipeline (Brick Builder's look.js)
			else this.renderer.render(this.scene, this.camera);
		}

		tunePerf(real) {
			const P = this.perf;
			if (document.hidden || real <= 0) return;
			P.acc += real;
			P.n++;
			if (P.acc < 1.5) return;
			const avg = P.acc / P.n;
			P.acc = 0;
			P.n = 0;
			if (this.fpsNow < this.fps) return; // resting on purpose, not struggling
			if (avg > 1.25 / this.fps && this.ratio <= COOL.minRatio && this.fps > COOL.fps) {
				// already as soft as it gets and still behind: a steady 30 beats a stuttering 60
				if (++P.slow >= 2) {
					this.fps = COOL.fps;
					P.slow = 0;
				}
			} else if (avg > 1.25 / this.fps && this.ratio > COOL.minRatio) {
				P.slow++;
				if (P.slow >= 2) {
					this.ratio = Math.max(COOL.minRatio, this.ratio - 0.125);
					this.renderer.setPixelRatio(this.ratio);
					this.resize();
					P.slow = 0;
				}
			} else {
				P.slow = 0;
			}
		}

		// a new scene: forget every tween, timer, particle and everything in the world
		reset() {
			this.tweens.clear();
			this.timers.forEach((tm) => (tm.dead = true));
			this.timers = [];
			this.ticking.forEach((o) => o.clear && o.clear());
			dispose(this.world);
			this.world.clear();
			this.timeScale = 1;
			this.zoom = 1;
			this.shakeT = 0;
		}
	}

	// free the GPU memory of everything under obj (shared materials and textures stay)
	function dispose(obj) {
		obj.traverse((o) => {
			if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
			const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
			ms.forEach((m) => {
				if (m.userData.shared) return;
				if (m.map && !m.map.userData.shared) m.map.dispose();
				m.dispose();
			});
		});
	}

	/* ---------- textures drawn in code ---------- */
	function canvasTex(w, h, draw, {shared = true} = {}) {
		const cv = document.createElement('canvas');
		cv.width = w;
		cv.height = h;
		const c = cv.getContext('2d');
		draw(c, w, h);
		const tex = new T.CanvasTexture(cv);
		tex.colorSpace = T.SRGBColorSpace;
		tex.anisotropy = 4;
		tex.userData.shared = shared;

		return tex;
	}

	// a soft round shadow to put under things (cheap, and always soft)
	let BLOB = null;

	function blobShadow(size = 1, opacity = 0.32) {
		if (!BLOB) {
			BLOB = canvasTex(128, 128, (c) => {
				const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
				g.addColorStop(0, 'rgba(20,10,40,1)');
				g.addColorStop(0.5, 'rgba(20,10,40,.55)');
				g.addColorStop(1, 'rgba(20,10,40,0)');
				c.fillStyle = g;
				c.fillRect(0, 0, 128, 128);
			});
			BLOB.colorSpace = T.NoColorSpace;
		}
		const m = new T.Mesh(new T.PlaneGeometry(size, size), new T.MeshBasicMaterial({map: BLOB, transparent: true, opacity, depthWrite: false, toneMapped: false}));
		m.rotation.x = -Math.PI / 2;
		m.renderOrder = -1;

		return m;
	}

	/* ---------- the particle atlas: 8 soft white shapes, tinted per particle ---------- */
	const SHAPES = {glow: 0, star: 1, drop: 2, sparkle: 3, puff: 4, ring: 5, heart: 6, dot: 7};
	let ATLAS = null;

	function atlas() {
		if (ATLAS) return ATLAS;
		ATLAS = canvasTex(1024, 512, (c) => {
			const cell = (i, fn) => {
				c.save();
				c.translate((i % 4) * 256 + 128, Math.floor(i / 4) * 256 + 128);
				fn();
				c.restore();
			};
			// 0 glow
			cell(0, () => {
				const g = c.createRadialGradient(0, 0, 0, 0, 0, 120);
				g.addColorStop(0, 'rgba(255,255,255,1)');
				g.addColorStop(0.35, 'rgba(255,255,255,.55)');
				g.addColorStop(1, 'rgba(255,255,255,0)');
				c.fillStyle = g;
				c.fillRect(-128, -128, 256, 256);
			});
			// 1 star, chunky and rounded
			cell(1, () => {
				c.beginPath();
				for (let i = 0; i < 10; i++) {
					const a = -Math.PI / 2 + (i * Math.PI) / 5;
					const r = i % 2 ? 46 : 104;
					c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
				}
				c.closePath();
				c.lineJoin = 'round';
				c.lineWidth = 22;
				c.strokeStyle = '#fff';
				c.stroke();
				c.fillStyle = '#fff';
				c.fill();
				c.fillStyle = 'rgba(0,0,0,.12)';
				c.beginPath();
				c.arc(20, 30, 40, 0, TAU);
				c.fill();
			});
			// 2 drop (water), glossy
			cell(2, () => {
				c.beginPath();
				c.moveTo(0, -110);
				c.bezierCurveTo(30, -60, 76, -10, 76, 34);
				c.arc(0, 34, 76, 0, Math.PI);
				c.bezierCurveTo(-76, -10, -30, -60, 0, -110);
				c.fillStyle = '#fff';
				c.fill();
				c.fillStyle = 'rgba(0,40,80,.18)';
				c.beginPath();
				c.arc(14, 50, 52, 0, TAU);
				c.fill();
				c.fillStyle = 'rgba(255,255,255,1)';
				c.beginPath();
				c.ellipse(-28, 20, 14, 26, 0.3, 0, TAU);
				c.fill();
			});
			// 3 sparkle: a four-point twinkle
			cell(3, () => {
				const g = c.createRadialGradient(0, 0, 0, 0, 0, 120);
				g.addColorStop(0, 'rgba(255,255,255,1)');
				g.addColorStop(1, 'rgba(255,255,255,0)');
				c.fillStyle = g;
				c.beginPath();
				c.moveTo(0, -120);
				c.quadraticCurveTo(10, -10, 120, 0);
				c.quadraticCurveTo(10, 10, 0, 120);
				c.quadraticCurveTo(-10, 10, -120, 0);
				c.quadraticCurveTo(-10, -10, 0, -120);
				c.fill();
			});
			// 4 puff: a soft cloud
			cell(4, () => {
				[[0, 10, 74], [-50, 20, 50], [50, 24, 54], [-20, -30, 52], [30, -26, 48]].forEach(([x, y, r]) => {
					const g = c.createRadialGradient(x, y, r * 0.2, x, y, r);
					g.addColorStop(0, 'rgba(255,255,255,.95)');
					g.addColorStop(1, 'rgba(255,255,255,0)');
					c.fillStyle = g;
					c.beginPath();
					c.arc(x, y, r, 0, TAU);
					c.fill();
				});
			});
			// 5 ring
			cell(5, () => {
				c.lineWidth = 16;
				c.strokeStyle = '#fff';
				c.beginPath();
				c.arc(0, 0, 100, 0, TAU);
				c.stroke();
			});
			// 6 heart
			cell(6, () => {
				c.beginPath();
				c.moveTo(0, 90);
				c.bezierCurveTo(-120, 10, -90, -100, 0, -40);
				c.bezierCurveTo(90, -100, 120, 10, 0, 90);
				c.fillStyle = '#fff';
				c.fill();
			});
			// 7 dot, solid with a soft rim
			cell(7, () => {
				const g = c.createRadialGradient(0, 0, 60, 0, 0, 100);
				g.addColorStop(0, 'rgba(255,255,255,1)');
				g.addColorStop(1, 'rgba(255,255,255,0)');
				c.fillStyle = g;
				c.beginPath();
				c.arc(0, 0, 100, 0, TAU);
				c.fill();
			});
		});
		ATLAS.colorSpace = T.NoColorSpace;

		return ATLAS;
	}

	/* ---------- particles: a pool of billboards, simulated on the CPU, drawn in one call ---------- */
	class Particles {
		// opts: max, additive, depthTest
		constructor(stage, {max = 1200, additive = false, depthTest = true} = {}) {
			this.stage = stage;
			this.max = max;
			this.n = 0;
			this.p = []; // live particles
			const g = (this.geo = new T.BufferGeometry());
			this.pos = new Float32Array(max * 3);
			this.col = new Float32Array(max * 4);
			this.size = new Float32Array(max);
			this.rot = new Float32Array(max);
			this.frame = new Float32Array(max);
			g.setAttribute('position', new T.BufferAttribute(this.pos, 3).setUsage(T.DynamicDrawUsage));
			g.setAttribute('pcol', new T.BufferAttribute(this.col, 4).setUsage(T.DynamicDrawUsage));
			g.setAttribute('psize', new T.BufferAttribute(this.size, 1).setUsage(T.DynamicDrawUsage));
			g.setAttribute('prot', new T.BufferAttribute(this.rot, 1).setUsage(T.DynamicDrawUsage));
			g.setAttribute('pframe', new T.BufferAttribute(this.frame, 1).setUsage(T.DynamicDrawUsage));
			g.setDrawRange(0, 0);
			g.boundingSphere = new T.Sphere(new T.Vector3(), 1e5);
			this.mat = new T.ShaderMaterial({
				uniforms: {map: {value: atlas()}, scale: {value: 1}},
				vertexShader: `
					attribute vec4 pcol; attribute float psize; attribute float prot; attribute float pframe;
					uniform float scale;
					varying vec4 vCol; varying float vRot; varying float vFrame;
					void main() {
						vCol = pcol; vRot = prot; vFrame = pframe;
						vec4 mv = modelViewMatrix * vec4(position, 1.0);
						gl_PointSize = psize * scale / max(0.1, -mv.z);
						gl_Position = projectionMatrix * mv;
					}`,
				fragmentShader: `
					uniform sampler2D map;
					varying vec4 vCol; varying float vRot; varying float vFrame;
					void main() {
						vec2 p = gl_PointCoord - 0.5;
						float c = cos(vRot), s = sin(vRot);
						p = vec2(c * p.x - s * p.y, s * p.x + c * p.y) + 0.5;
						if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) discard;
						float col = mod(vFrame, 4.0), row = floor(vFrame / 4.0);
						vec4 t = texture2D(map, vec2((col + p.x) / 4.0, 1.0 - (row + p.y) / 2.0));
						vec4 o = vec4(vCol.rgb * t.rgb, vCol.a * t.a);
						if (o.a < 0.01) discard;
						gl_FragColor = o;
					}`,
				transparent: true, depthWrite: false, depthTest,
				blending: additive ? T.AdditiveBlending : T.NormalBlending
			});
			this.points = new T.Points(g, this.mat);
			this.points.frustumCulled = false;
			this.points.renderOrder = additive ? 20 : 10;
			stage.scene.add(this.points);
			stage.particles.push(this);
			stage.ticking.add(this);
			this.resize();
		}

		resize() {
			const st = this.stage;
			// a size of 1 = one world unit across
			this.mat.uniforms.scale.value = (st.renderer.getPixelRatio() * st.h) / (2 * Math.tan((st.camera.fov * Math.PI) / 360));
		}

		/* emit n particles at (x, y, z). o: shape, color (or [colors]), speed [a,b], dir (Vector3 or null = all around),
		   spread (0..1, how far from dir), up (extra upward speed), gravity, drag, life [a,b], size [start, end] (or [[a,b],[c,d]]),
		   alpha [start, end], spin, box (random offset radius) */
		emit(x, y, z, n, o = {}) {
			const colors = Array.isArray(o.color) ? o.color : [o.color || '#ffffff'];
			const frame = SHAPES[o.shape || 'glow'] || 0;
			for (let i = 0; i < n; i++) {
				if (this.p.length >= this.max) this.p.shift();
				let vx;
				let vy;
				let vz;
				if (o.dir) {
					const s = o.spread === undefined ? 0.4 : o.spread;
					vx = o.dir.x + (Math.random() - 0.5) * 2 * s;
					vy = o.dir.y + (Math.random() - 0.5) * 2 * s;
					vz = o.dir.z + (Math.random() - 0.5) * 2 * s;
				} else {
					const u = Math.random() * 2 - 1;
					const a = Math.random() * TAU;
					const r = Math.sqrt(1 - u * u);
					vx = r * Math.cos(a);
					vy = u;
					vz = r * Math.sin(a);
				}
				const len = Math.hypot(vx, vy, vz) || 1;
				const sp = pick(o.speed === undefined ? [1, 3] : o.speed);
				const box = o.box || 0;
				const col = new T.Color(colors[Math.floor(Math.random() * colors.length)]);
				const sz = o.size || [0.2, 0];
				const s0 = pick(sz[0]);
				const s1 = sz[1] === undefined ? s0 : pick(sz[1]);
				this.p.push({
					x: x + (Math.random() - 0.5) * 2 * box, y: y + (Math.random() - 0.5) * box, z: z + (Math.random() - 0.5) * 2 * box,
					vx: (vx / len) * sp, vy: (vy / len) * sp + (o.up || 0), vz: (vz / len) * sp,
					g: o.gravity === undefined ? 6 : o.gravity, drag: o.drag || 0, life: pick(o.life || [0.5, 1]), age: 0,
					s0, s1, a0: o.alpha ? o.alpha[0] : 1, a1: o.alpha ? o.alpha[1] : 0,
					r: col.r, gg: col.g, b: col.b, rot: Math.random() * TAU, spin: o.spin === undefined ? rand(-4, 4) : pick(o.spin) * (Math.random() < 0.5 ? -1 : 1), frame,
					floor: o.floor === undefined ? -999 : o.floor
				});
			}
		}

		clear() {
			this.p = [];
			this.geo.setDrawRange(0, 0);
		}

		update(dt) {
			const P = this.p;
			let w = 0;
			for (let i = 0; i < P.length; i++) {
				const q = P[i];
				q.age += dt;
				if (q.age >= q.life) continue;
				const k = Math.exp(-q.drag * dt);
				q.vx *= k;
				q.vz *= k;
				q.vy = q.vy * k - q.g * dt;
				q.x += q.vx * dt;
				q.y += q.vy * dt;
				q.z += q.vz * dt;
				if (q.y < q.floor) {
					q.y = q.floor;
					q.vy *= -0.3;
					q.vx *= 0.6;
					q.vz *= 0.6;
				}
				q.rot += q.spin * dt;
				P[w++] = q;
			}
			P.length = w;
			const n = Math.min(w, this.max);
			for (let i = 0; i < n; i++) {
				const q = P[i];
				const u = q.age / q.life;
				this.pos[i * 3] = q.x;
				this.pos[i * 3 + 1] = q.y;
				this.pos[i * 3 + 2] = q.z;
				this.col[i * 4] = q.r;
				this.col[i * 4 + 1] = q.gg;
				this.col[i * 4 + 2] = q.b;
				// fade in for the first moment, then toward the end alpha
				this.col[i * 4 + 3] = Math.min(1, q.age * 30) * (q.a0 + (q.a1 - q.a0) * u * u);
				this.size[i] = q.s0 + (q.s1 - q.s0) * u;
				this.rot[i] = q.rot;
				this.frame[i] = q.frame;
			}
			const g = this.geo;
			g.setDrawRange(0, n);
			['position', 'pcol', 'psize', 'prot', 'pframe'].forEach((a) => (g.attributes[a].needsUpdate = true));
		}
	}

	/* ---------- confetti: real little paper squares that tumble and flutter down ---------- */
	class Confetti {
		constructor(stage, {max = 500, floor = 0} = {}) {
			this.stage = stage;
			this.max = max;
			this.floor = floor;
			const geo = new T.PlaneGeometry(0.07, 0.11);
			this.mesh = new T.InstancedMesh(geo, new T.MeshStandardMaterial({side: T.DoubleSide, roughness: 0.55, metalness: 0.1}), max);
			this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
			this.mesh.count = 0;
			this.mesh.frustumCulled = false;
			this.mesh.castShadow = false;
			stage.scene.add(this.mesh);
			stage.ticking.add(this);
			this.p = [];
			this.m = new T.Matrix4();
			this.q = new T.Quaternion();
			this.e = new T.Euler();
			this.v = new T.Vector3();
			this.s = new T.Vector3();
			this.c = new T.Color();
		}

		// a burst from (x, y, z): speed [a, b], up (extra), colors, scale
		burst(x, y, z, n, {speed = [2, 5], up = 3, colors = ['#ff5d73', '#ffd23f', '#34e0b0', '#1fa8ff', '#9b6bff', '#ff9417', '#ff5fd2'], scale = 1, life = [2.2, 3.4]} = {}) {
			for (let i = 0; i < n; i++) {
				if (this.p.length >= this.max) this.p.shift();
				const a = Math.random() * TAU;
				const u = Math.random();
				const sp = pick(speed);
				this.p.push({
					x, y, z, vx: Math.cos(a) * sp * (0.4 + u * 0.6), vz: Math.sin(a) * sp * (0.4 + u * 0.6), vy: up + Math.random() * sp * 0.8,
					rx: Math.random() * TAU, ry: Math.random() * TAU, rz: Math.random() * TAU,
					sx: rand(-9, 9), sy: rand(-7, 7), sz: rand(-9, 9), ph: Math.random() * TAU,
					life: pick(life), age: 0, col: colors[Math.floor(Math.random() * colors.length)], scale: scale * rand(0.8, 1.25)
				});
			}
		}

		// falling from above over an area (a shower)
		rain(x, y, z, n, width = 1, opts = {}) {
			for (let i = 0; i < n; i++) this.burst(x + (Math.random() - 0.5) * width, y, z + (Math.random() - 0.5) * width, 1, {speed: [0.1, 0.6], up: -0.5, ...opts});
		}

		clear() {
			this.p = [];
			this.mesh.count = 0;
		}

		update(dt, t) {
			const P = this.p;
			let w = 0;
			for (const q of P) {
				q.age += dt;
				if (q.age >= q.life) continue;
				// paper: falls slowly once it has lost its throw, swaying side to side
				q.vx *= Math.exp(-1.6 * dt);
				q.vz *= Math.exp(-1.6 * dt);
				q.vy = Math.max(q.vy - 9 * dt, -1.1);
				q.x += (q.vx + Math.sin(t * 3 + q.ph) * 0.35) * dt;
				q.y += q.vy * dt;
				q.z += (q.vz + Math.cos(t * 2.6 + q.ph) * 0.3) * dt;
				if (q.y <= this.floor + 0.005) {
					q.y = this.floor + 0.005;
					q.vx = q.vz = 0;
					q.rx = -Math.PI / 2;
					q.sx = q.sz = q.sy = 0;
				}
				q.rx += q.sx * dt;
				q.ry += q.sy * dt;
				q.rz += q.sz * dt;
				P[w++] = q;
			}
			P.length = w;
			const n = Math.min(w, this.max);
			for (let i = 0; i < n; i++) {
				const q = P[i];
				const fade = Math.min(1, (q.life - q.age) / 0.4);
				this.q.setFromEuler(this.e.set(q.rx, q.ry, q.rz));
				this.s.setScalar(q.scale * fade);
				this.m.compose(this.v.set(q.x, q.y, q.z), this.q, this.s);
				this.mesh.setMatrixAt(i, this.m);
				this.mesh.setColorAt(i, this.c.set(q.col));
			}
			this.mesh.count = n;
			this.mesh.instanceMatrix.needsUpdate = true;
			if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
		}
	}

	/* ---------- a bendy tube (a balloon string, a fuse, a water stream) updated in place every frame ---------- */
	class Rope {
		constructor(segments = 16, radius = 0.012, material = null, radial = 6) {
			this.segs = segments;
			this.radial = radial;
			this.radius = radius;
			const g = (this.geo = new T.BufferGeometry());
			const nv = (segments + 1) * radial;
			this.pos = new Float32Array(nv * 3);
			this.nor = new Float32Array(nv * 3);
			const idx = [];
			for (let i = 0; i < segments; i++) {
				for (let j = 0; j < radial; j++) {
					const a = i * radial + j;
					const b = i * radial + ((j + 1) % radial);
					const c = (i + 1) * radial + j;
					const d = (i + 1) * radial + ((j + 1) % radial);
					idx.push(a, c, b, b, c, d);
				}
			}
			g.setIndex(idx);
			g.setAttribute('position', new T.BufferAttribute(this.pos, 3).setUsage(T.DynamicDrawUsage));
			g.setAttribute('normal', new T.BufferAttribute(this.nor, 3).setUsage(T.DynamicDrawUsage));
			g.boundingSphere = new T.Sphere(new T.Vector3(), 1e4);
			this.mesh = new T.Mesh(g, material || mat.matte('#ffffff', {rough: 0.6}));
			this.mesh.frustumCulled = false;
			this.mesh.castShadow = true;
			this.tmp = {t: new T.Vector3(), n: new T.Vector3(), b: new T.Vector3(), up: new T.Vector3(0, 1, 0), p: new T.Vector3()};
		}

		// pts: Vector3[] (any number >= 2: resampled along a smooth curve); radius may taper: r(u)
		set(pts, r = null) {
			const curve = this.curve || (this.curve = new T.CatmullRomCurve3(pts.map((p) => p.clone())));
			if (curve.points.length !== pts.length) curve.points = pts.map((p) => p.clone());
			else pts.forEach((p, i) => curve.points[i].copy(p));
			const {t, n, b, up, p} = this.tmp;
			const R = this.radial;
			for (let i = 0; i <= this.segs; i++) {
				const u = i / this.segs;
				curve.getPointAt(u, p);
				curve.getTangentAt(u, t);
				n.crossVectors(t, Math.abs(t.y) > 0.95 ? b.set(1, 0, 0) : up).normalize();
				b.crossVectors(t, n).normalize();
				const rad = r ? r(u) : this.radius;
				for (let j = 0; j < R; j++) {
					const a = (j / R) * TAU;
					const cx = Math.cos(a);
					const sy = Math.sin(a);
					const k = (i * R + j) * 3;
					const nx = n.x * cx + b.x * sy;
					const ny = n.y * cx + b.y * sy;
					const nz = n.z * cx + b.z * sy;
					this.nor[k] = nx;
					this.nor[k + 1] = ny;
					this.nor[k + 2] = nz;
					this.pos[k] = p.x + nx * rad;
					this.pos[k + 1] = p.y + ny * rad;
					this.pos[k + 2] = p.z + nz * rad;
				}
			}
			this.geo.attributes.position.needsUpdate = true;
			this.geo.attributes.normal.needsUpdate = true;
		}
	}

	/* ---------- text as a sprite (names, numbers, floating words) ---------- */
	function fontFor(lang) {
		return lang === 'ar' ? '"Baloo Bhaijaan 2", Fredoka, sans-serif' : 'Fredoka, "Baloo Bhaijaan 2", sans-serif';
	}

	// o: size (world units tall), color, stroke, strokeW, weight, lang, bg (pill colour), pad
	function label(text, o = {}) {
		const cv = document.createElement('canvas');
		const c = cv.getContext('2d');
		const tex = new T.CanvasTexture(cv);
		tex.colorSpace = T.SRGBColorSpace;
		tex.anisotropy = 4;
		const sm = new T.SpriteMaterial({map: tex, transparent: true, depthWrite: false, toneMapped: false});
		const sp = new T.Sprite(sm);
		sp.renderOrder = 30;
		sp.userData.opts = {size: 0.3, color: '#ffffff', stroke: '#24124d', strokeW: 0.22, weight: 800, lang: 'en', bg: null, pad: 0.35, ...o};
		sp.setText = (s) => {
			if (sp.userData.text === s) return sp;
			sp.userData.text = s;
			const q = sp.userData.opts;
			const px = 96;
			const font = `${q.weight} ${px}px ${fontFor(q.lang)}`;
			c.font = font;
			const w = Math.ceil(c.measureText(s).width);
			const pad = Math.round(px * q.pad);
			cv.width = Math.max(4, w + pad * 2);
			cv.height = Math.round(px * 1.6);
			c.font = font;
			c.textAlign = 'center';
			c.textBaseline = 'middle';
			c.direction = q.lang === 'ar' ? 'rtl' : 'ltr';
			if (q.bg) {
				const h = cv.height - 8;
				c.fillStyle = q.bg;
				c.beginPath();
				c.roundRect(4, 4, cv.width - 8, h, h / 2);
				c.fill();
				c.lineWidth = 8;
				c.strokeStyle = q.stroke;
				c.stroke();
			}
			if (q.strokeW > 0) {
				c.lineJoin = 'round';
				c.lineWidth = px * q.strokeW;
				c.strokeStyle = q.stroke;
				c.strokeText(s, cv.width / 2, cv.height / 2 + px * 0.04);
			}
			c.fillStyle = q.color;
			c.fillText(s, cv.width / 2, cv.height / 2 + px * 0.04);
			tex.image = cv;
			tex.needsUpdate = true;
			sp.scale.set((q.size * cv.width) / cv.height, q.size, 1);

			return sp;
		};
		sp.setText(String(text));

		return sp;
	}

	/* ---------- shapes ---------- */
	const GEO = new Map();

	// shared geometries by key (never disposed)
	function geo(key, make) {
		if (!GEO.has(key)) {
			const g = make();
			g.userData.shared = true;
			GEO.set(key, g);
		}

		return GEO.get(key);
	}

	const sphere = (seg = 32) => geo(`sphere${seg}`, () => new T.SphereGeometry(1, seg, Math.round(seg * 0.75)));
	const capsule = (r = 0.5, len = 1, seg = 16) => geo(`cap${r}|${len}|${seg}`, () => new T.CapsuleGeometry(r, len, 6, seg));
	const cylinder = (rt = 1, rb = 1, h = 1, seg = 32) => geo(`cyl${rt}|${rb}|${h}|${seg}`, () => new T.CylinderGeometry(rt, rb, h, seg));
	const cone = (r = 1, h = 1, seg = 24) => geo(`cone${r}|${h}|${seg}`, () => new T.ConeGeometry(r, h, seg));
	const torus = (R = 1, r = 0.2, seg = 32, arc = TAU) => geo(`tor${R}|${r}|${seg}|${arc}`, () => new T.TorusGeometry(R, r, 12, seg, arc));
	const rbox = (w = 1, h = 1, d = 1, r = 0.1) => geo(`rbox${w}|${h}|${d}|${r}`, () => new T.RoundedBoxGeometry(w, h, d, 4, r));

	// a mesh with shadows on, optionally scaled and placed
	function mesh(geometry, material, {pos = null, scale = null, rot = null, cast = true, receive = false, ink = 0, inkColor} = {}) {
		const m = new T.Mesh(geometry, material);
		if (pos) m.position.set(pos[0], pos[1], pos[2]);
		if (scale) (typeof scale === 'number' ? m.scale.setScalar(scale) : m.scale.set(scale[0], scale[1], scale[2]));
		if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
		m.castShadow = cast;
		m.receiveShadow = receive;
		if (ink) outline(m, ink, inkColor);

		return m;
	}

	/* ---------- a sky dome: a soft vertical gradient with a sun glow ---------- */
	function sky({top = '#5ec6ff', mid = '#9fe0ff', bottom = '#e6f8ff', sunDir = new T.Vector3(-0.4, 0.6, -0.7), sunColor = '#fff6d5', radius = 160} = {}) {
		const m = new T.ShaderMaterial({
			uniforms: {
				top: {value: new T.Color(top)}, mid: {value: new T.Color(mid)}, bottom: {value: new T.Color(bottom)},
				sunDir: {value: sunDir.clone().normalize()}, sunColor: {value: new T.Color(sunColor)}
			},
			vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
			fragmentShader: `uniform vec3 top, mid, bottom, sunColor; uniform vec3 sunDir; varying vec3 vDir;
				void main(){
					float h = vDir.y;
					vec3 c = h > 0.0 ? mix(mid, top, smoothstep(0.0, 0.55, h)) : mix(mid, bottom, smoothstep(0.0, -0.3, h));
					float s = max(0.0, dot(normalize(vDir), sunDir));
					c += sunColor * (pow(s, 64.0) * 0.9 + pow(s, 6.0) * 0.18);
					gl_FragColor = vec4(c, 1.0);
				}`,
			side: T.BackSide, depthWrite: false, toneMapped: false, fog: false
		});
		const d = new T.Mesh(new T.SphereGeometry(radius, 32, 16), m);
		d.renderOrder = -10;
		d.frustumCulled = false;

		return d;
	}

	window.Kit3D = {
		THREE: T, Stage, Tweens, Emitter, Particles, Confetti, Rope, ease, mat, outline, inkMat, dispose, canvasTex, blobShadow, label, fontFor,
		geo, sphere, capsule, cylinder, cone, torus, rbox, mesh, sky, SHAPES, clamp, rand, pick,
		reducedMotion: !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)
	};
})();
