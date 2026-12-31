/* Kitty Chase — KC.Game: owns the renderer, the frame loop and the flow menu -> showroom -> run -> game over.
   The sim runs in fixed 1/120 s steps and drawing interpolates between the last two, so play feels the same at any frame rate.
   Quality: 'high' | 'low' tiers (shadows, sea detail, draw distance, particles) plus an adaptive pixel ratio driven by measured frame time. */
(function () {
	'use strict';
	var KC = window.KC, THREE = window.THREE, L = KC.Look, W = KC.World, T = KC.Track, O = KC.Obstacles, Pk = KC.Pickups, PL = KC.Player, C = KC.Cam, FX = KC.FX, In = KC.Input, Ad = KC.Adventure;
	var TIER_KEY = 'kitty-chase-tier', H = 1 / 120, MILE = 800, STAGE_Y = 0.265, HOME = -6, STEPS = ['left', 'right', 'jump', 'slide'], NEED = 'LRJS';
	var G = KC.Game = {paused: false, stats: {score: 0, coins: 0, mult: 1, distance: 0, speed: 0, best: 0, powerups: PL.list, shieldState: 0, lives: 2, alive: false}};
	var g = {built: false, ready: null, phase: 'boot', mode: 'menu', want: 'auto', quality: 'high', opt: {}, kids: {}, kidId: null, cat: null, catS: {m: 'menu', t: 0}, run: null, bot: null,
		t: 0, acc: 0, last: 0, raf: 0, ft: 16, ptimer: 0, due: 0, dpr: 1, dprMax: 2, lockDpr: 0, lost: false, dirty: false, stageK: 0, turn: Math.PI, emoteT: 5,
		score: 0, nextMile: MILE, best: {}, beaten: false, lvl: null, act: 0, golds: 0, tricks: 0, falls: 0, tut: null, resumeK: 1, coinT: 0, botAcc: 0, botTut: 0, overT: 0, audT: 0, listeners: []};
	var focus = {x: 0, y: 0, z: 0, floor: 0, k: 0, boost: false, fly: false}, fxs = {x: 0, y: 0, z: 0, shield: 0, aura: 0, blink: false, fly: false, lines: 0};
	var TIER = L.TIERS, HEARTS = 3;
	var sunV = new THREE.Vector3(), camV = new THREE.Vector3(), sunUv = new THREE.Vector2();
	var STICKERS = ['icecream', 'seagull', 'lighthouse', 'sunflower', 'boat', 'kitty', 'shell', 'crab', 'starfish', 'kite', 'anchor', 'beachball'], GEMS = ['ruby', 'sapphire', 'emerald'];
	var FIRE = [0xff5a4d, 0xffc531, 0x58b7e8, 0x7fd6a8, 0xff8fb0, 0xc9a9f2];
	G.debug = g;
	// test hook: brightness of the frame as it is shown (sRGB): mean luminance, the share of clipped-white and near-black pixels, and the 99th percentile
	G.histogram = function () {
		var gl = g.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4), bins = new Uint32Array(256), i, n = 0, sum = 0, clip = 0, l, acc = 0, p99 = 255;
		render(); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
		for (i = 0; i < px.length; i += 16) { l = 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]; sum += l; n++; bins[l | 0]++; if (px[i] > 250 && px[i + 1] > 250 && px[i + 2] > 250) clip++; }
		for (i = 0; i < 256; i++) { acc += bins[i]; if (acc >= n * 0.99) { p99 = i; break; } }
		return {mean: +(sum / n / 255).toFixed(3), clipped: +(clip / n).toFixed(4), dark: +((bins[0] + bins[1] + bins[2] + bins[3] + bins[4] + bins[5] + bins[6] + bins[7] + bins[8] + bins[9] + bins[10] + bins[11] + bins[12] + bins[13] + bins[14] + bins[15] + bins[16] + bins[17] + bins[18] + bins[19]) / n).toFixed(4), p99: +(p99 / 255).toFixed(3)};
	};

	function emit(n, d) { KC.bus.emit(n, d); }
	function sfx(n, o) { PL.sfx(n, o); }
	function kid() { return g.kids[g.kidId]; }
	function ids() { return KC.Kids && KC.Kids.list ? KC.Kids.list.map(function (k) { return k.id; }) : ['laith', 'faris']; }
	function bestOf(id) { var S = KC.Store; return Math.max(g.best[id] || 0, S && S.bestFor ? S.bestFor(id) || 0 : 0); }
	function on(el, ev, fn, o) { el.addEventListener(ev, fn, o); g.listeners.push([el, ev, fn, o]); }

	// stand-in with the same shape as a kid or the cat, used when their scripts are not loaded (tools/engine-test.html?stub=1)
	function stub(color, h) {
		var root = new THREE.Group(), body = new THREE.Mesh(new THREE.CapsuleGeometry(h * 0.21, h * 0.58, 4, 12), new THREE.MeshStandardMaterial({color: color, roughness: 0.55})), state = 'idle', t = 0;
		body.position.y = h * 0.5; body.castShadow = true; root.add(body);
		return {root: root, height: h, anchors: {}, stub: true,
			play: function (s) { state = s; t = 0; return this; }, setLean: function (v) { body.rotation.z = -(v || 0) * 0.25; }, setSpeed: function () {}, setGrounded: function () {},
			update: function (dt) { t += dt; var low = state === 'slide' || state === 'sad' || state === 'sit'; body.scale.y = low ? 0.5 : 1; body.position.y = h * (low ? 0.25 : 0.5) + (state === 'run' ? Math.abs(Math.sin(t * 11)) * 0.07 : 0); },
			dispose: function () { body.geometry.dispose(); body.material.dispose(); }};
	}
	function buildKid(id, i) {
		var k = KC.Kids && KC.Kids.build && !g.opt.stub ? KC.Kids.build(id, {quality: g.quality}) : stub(i ? 0xff5a3c : 0xc2334d, i ? 1.08 : 1.25);
		k.root.visible = false; k.root.rotation.y = Math.PI; k.sc = 0; g.scene.add(k.root); g.kids[id] = k; skyOn(k); heroShadow();
	}
	// on the lighter tiers the hero is left out of the shadow map (he would be drawn twice) and gets the soft blob instead
	function heroShadow() { for (var id in g.kids) g.kids[id].root.traverse(function (o) { if (o.isMesh) o.castShadow = TIER[g.quality].heroShadow !== false && TIER[g.quality].shadow; }); }
	function buildCat() {
		var c = KC.Cat && KC.Cat.build && !g.opt.stub ? KC.Cat.build({quality: g.quality}) : stub(0xfffaf0, 0.5);
		g.scene.add(c.root); g.cat = c; skyOn(c);
	}

	/* ---------- quality ---------- */
	function setDpr(d) { g.dpr = d; sharp(true); }
	// his face in close-up gets every pixel the screen has (up to 2) on every tier; the menus, at 30 pictures a second, get the tier's full
	// sharpness (touch: 1.5, no more pixels a second than a run) unless this device was too slow in a run; a run keeps the ratio that perf() found
	function sharp(force) {
		var idle = g.phase === 'menu' || g.phase === 'showroom', d = g.lockDpr || (g.face ? Math.min(window.devicePixelRatio || 1, 2) : idle && !g.slow ? (touch() ? Math.min(window.devicePixelRatio || 1, 1.5) : g.dprMax) : g.dpr);
		if (force || d !== g.renderer.getPixelRatio()) { g.renderer.setPixelRatio(d); size(); }
	}
	function applyQuality(q) {
		var f = W.fog(q), sys = window.devicePixelRatio || 1, t = TIER[q];
		g.quality = q;
		g.lights.shadows(t.shadow, t.shadowSize); g.blob.visible = false;
		g.scene.fog.near = f[0]; g.scene.fog.far = f[1];
		L.setTier(g.mats, q); L.refl.on.value = t.refl ? 1 : 0;
		W.setQuality(q); FX.setQuality(q === 'low' ? 'low' : 'high'); W.setTime(g.tod || 0, g.lights, t.post); Ad.setQuality(q); heroShadow();
		if (t.post && !g.post) g.post = L.makePost(g.renderer);
		if (t.refl && !g.refl) g.refl = L.makeReflector(g.renderer);
		g.dprMax = g.lockDpr || Math.min(sys, t.dpr);
		setDpr(Math.min(g.dprMax, g.lockDpr || g.dpr || sys));
		// materials are compiled with or without shadows
		g.scene.traverse(function (o) { if (o.material && o.material.isMaterial) o.material.needsUpdate = true; });
	}
	// a tier this device was too slow for stays off on the next visit too; picking 'auto' again in the settings forgets it
	function dropTier(q) { applyQuality(q); try { localStorage.setItem(TIER_KEY, q); } catch (e) {} }
	function savedTier() { try { return localStorage.getItem(TIER_KEY); } catch (e) { return null; } }
	// tablets and phones play on low: anything heavier runs, but makes them hot
	function touch() { return matchMedia('(pointer: coarse)').matches; }
	function autoTier() { var saved = savedTier(), mem = navigator.deviceMemory || 8; return touch() || mem <= 2 ? 'low' : TIER[saved] ? saved : mem <= 4 ? 'medium' : 'high'; }
	// measured frame time lowers the pixel ratio, never raises it (spare time keeps the device cool); on 'auto' it also drops the tier
	function perf(dt) {
		g.ft += (Math.min(dt, 0.036) * 1000 - g.ft) * 0.06; g.ptimer += dt;   // capped, so one hiccup alone never counts as slow
		if (g.ptimer < 1.5 || g.t < 3) return;
		g.ptimer = 0;
		if (g.lockDpr) return;
		if (g.ft > 18) {
			g.slow = true;
			// too slow: first fewer pixels, then (on auto) a lighter tier: high -> medium -> low
			if (g.want === 'auto' && g.quality === 'high') dropTier('medium');
			else if (g.dpr > 1.25) setDpr(1.25);
			else if (g.want === 'auto' && g.quality === 'medium') dropTier('low');
			else if (g.dpr > 1.01) setDpr(1);
			else if (g.quality === 'low' && g.dpr > 0.76) setDpr(0.75);
		}
	}
	G.settings = function (o) {
		o = o || {};
		if (o.shake !== undefined) C.shakeOn = !!o.shake;
		if (o.reducedMotion !== undefined) C.calm = !!o.reducedMotion;
		if (o.dpr !== undefined) { g.lockDpr = +o.dpr || 0; if (g.built) applyQuality(g.quality); }
		if (o.quality && o.quality !== g.want && (o.quality === 'auto' || TIER[o.quality])) {
			g.want = o.quality;
			if (g.built && o.quality === 'auto') try { localStorage.removeItem(TIER_KEY); } catch (e) {}
			var q = o.quality === 'auto' ? autoTier() : o.quality;
			if (g.built && q !== g.quality) applyQuality(q);
		}
	};

	/* ---------- setup ---------- */
	function size() {
		var w = g.host.clientWidth || window.innerWidth, h = g.host.clientHeight || window.innerHeight;
		var t = TIER[g.quality], cv = g.renderer.domElement;
		g.renderer.setSize(w, h, false); C.aspect = w / Math.max(1, h); g.dirty = true;
		if (t.post && g.post) g.post.setSize(cv.width, cv.height, t); else if (g.post) g.post.free();
		if (t.refl && g.refl) g.refl.setSize(cv.width * t.reflScale, cv.height * t.reflScale); else if (g.refl) g.refl.dispose();
	}
	function setup(host, opt) {
		var r, cv, k;
		for (k in opt) g.opt[k] = opt[k];
		g.host = host;
		g.quality = TIER[g.want] ? g.want : autoTier();
		if (!touch()) g.dpr = 1.25;
		r = g.renderer = new THREE.WebGLRenderer({antialias: true, alpha: false, stencil: false, powerPreference: 'high-performance'});
		L.setupRenderer(r); r.info.autoReset = false;   // one frame is several passes; the counters are reset once a frame
		cv = r.domElement; cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;outline:none'; cv.setAttribute('aria-hidden', 'true');
		if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
		host.appendChild(cv);
		g.scene = new THREE.Scene(); g.scene.fog = new THREE.Fog(L.FOG, 70, 330);
		g.camera = new THREE.PerspectiveCamera(50, 1, 0.3, 1500); g.scene.add(g.camera);
		g.lights = L.lights(g.scene); g.lights.hemi.layers.enable(1); g.lights.sun.layers.enable(1); g.mats = L.makeMaterials(g.quality);
		envMaps();
		g.blob = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3).rotateX(-Math.PI / 2), g.mats.blob); g.blob.renderOrder = 2; g.scene.add(g.blob);
		// the harbour has a group of its own, so another world can take its place
		g.harbour = new THREE.Group(); g.harbour.name = 'harbour'; g.harbour.fog = g.scene.fog; g.scene.add(g.harbour);
		W.init(g.harbour, g.mats, g.quality); Ad.init(g.scene, g.harbour, g.mats, g.lights); FX.init(g.scene, g.camera, g.mats, g.quality); C.init(g.camera);
		Pk.onCoin = onCoin; Pk.onPower = function (p) { PL.give(p.id); }; Pk.onItem = onItem; Ad.onQuest = onQuest; Ad.onMark = onMark; PL.onSwitch = onSwitch; PL.onHit = function () { g.hurt = true; if (g.dir) g.dir.note('hit', g.ch && g.ch.mech); };
		// the flag that marks the best distance so far: a mast with a pennant and a chequered line across the lanes
		var fb = new L.Builder(), fi;
		fb.cyl(0.05, 0.07, 3.3, -3.95, 0, 0, 0xfffaf0, {seg: 6}); fb.color(0xffe27a, 1.8).sphere(0.12, -3.95, 3.36, 0, null, {seg: 6, rings: 4});
		for (fi = -1; fi <= 1; fi += 2) { fb.color(0x1aa39a, 1.25); fb.tri2(fb.vert(-3.95, 3.25, 0, 0, 0, fi), fb.vert(-3.95, 2.45, 0, 0, 0, fi), fb.vert(-2.5, 2.85, 0, 0, 0, fi)); }
		for (fi = 0; fi < 24; fi++) fb.plane(-3.45 + (fi >> 1) * 0.6 + (fi & 1 ? 0.3 : 0), 0.03, fi & 1 ? -0.15 : 0.15, 0.15, 0, 0, 0, 0, -0.15, null, fi & 1 ? 0x1aa39a : 0xfffaf0);
		g.flag = new THREE.Mesh(fb.build('aTint'), g.mats.prop); g.flag.visible = false; g.flag.name = 'bestFlag'; g.scene.add(g.flag); g.bestDist = {};
		g.tod = +g.opt.tod || 0;
		applyQuality(g.quality);
		on(window, 'resize', size); on(window, 'orientationchange', size);
		if (window.ResizeObserver) { g.ro = new ResizeObserver(size); g.ro.observe(host); }
		on(document, 'visibilitychange', function () { if (document.hidden) autoPause(); else g.last = performance.now(); });
		on(window, 'blur', autoPause);
		on(cv, 'webglcontextlost', function (e) { e.preventDefault(); g.lost = true; autoPause(); });
		on(cv, 'webglcontextrestored', function () { g.lost = false; envMaps(); g.last = performance.now(); g.dirty = true; });
		In.attach(host, onInput);
		// the wardrobe screen says what each hero (and the kitty) wears
		g.wear = {};
		KC.bus.on('wardrobe', function (d) { if (!d || !d.kid) return; g.wear[d.kid] = d.items || []; dress(d.kid); });
	}
	// a small sky for the glossy paint and the coins to reflect (the PMREM target has to be rebuilt after a lost context)
	function envMaps() {
		if (g.env) g.env.dispose();
		g.env = L.makeEnv(g.renderer);
		L.setEnv(g.mats, g.env.texture);
		for (var id in g.kids) skyOn(g.kids[id]);
		if (g.cat) skyOn(g.cat);
	}
	// the sky lights a kid or the cat too (nothing else about their materials changes)
	function skyOn(k) { if (!k.ownLight) (Array.isArray(k.materials) ? k.materials : []).forEach(function (m) { m.envMap = g.env.texture; m.envMapIntensity = 0.5; m.needsUpdate = true; }); }
	function dress(id) {
		var k = g.kids[id], it = g.wear[id];
		if (!it) return;
		try { if (k && k.equip) k.equip(it); if (id === g.kidId && g.cat && g.cat.equip) g.cat.equip(it.filter(function (x) { return /^(cat_)?(bow|bell)/.test(x); })); } catch (e) { console.warn('KC.Game: wardrobe', e); }
	}
	function autoPause() { if ((g.phase === 'run' || g.phase === 'intro') && !G.paused && !g.opt.noAutoPause) G.pause(); }
	function later(fn) { return new Promise(function (res, rej) { setTimeout(function () { try { res(fn()); } catch (e) { rej(e); } }, 0); }); }

	G.init = function (host, opt) {
		if (g.ready) return g.ready;
		g.ready = new Promise(function (resolve, reject) {
			var list = ids();
			try { setup(host, opt || {}); } catch (e) { reject(e); return; }
			emit('load:progress', {p: 0.05});
			W.build(function (p) { emit('load:progress', {p: 0.05 + p * 0.55}); })
				.then(function () {
					// obstacles, coins and power-ups are drawn in every world
					for (var b in KC.Town.batches) if (/^street:/.test(b)) g.scene.add(KC.Town.batches[b]);
					O.init(g.scene, g.mats); Pk.init(g.scene, g.mats, g.quality);
					return Ad.load();
				})
				.then(function () { applyQuality(g.quality); emit('load:progress', {p: 0.72}); })
				.then(function () { return KC.Kids && KC.Kids.ready && KC.Kids.ready.then ? KC.Kids.ready.then(null, function () {}) : null; })   // the face textures
				.then(function () { return later(function () { buildKid(list[0], 0); emit('load:progress', {p: 0.8}); }); })
				.then(function () { return later(function () { buildKid(list[1], 1); emit('load:progress', {p: 0.9}); }); })
				.then(function () { return KC.Cat && KC.Cat.ready ? KC.Cat.ready.then(null, function (e) { console.warn('KC.Game: cat', e); }) : null; })
				.then(function () { return later(function () { buildCat(); emit('load:progress', {p: 0.95}); }); })
				.then(function () {
					return later(function () {
						var want = g.mode;
						g.built = true;
						if (!g.kids[g.kidId]) g.kidId = list[0];
						W.reset(+g.opt.seed || 1);
						enterIdle(want === 'showroom' ? 'showroom' : 'menu', true);
						g.mode = want;
						g.last = performance.now();
						// compile every shader and upload every texture now, behind the loading screen, not on the first jump
						update(0.016);
						Ad.warm(true); warm(); Ad.warm(false);
						g.raf = requestAnimationFrame(frame);
						emit('load:progress', {p: 1}); emit('load:done');
						if (g.mode === 'run') G.start();
					});
				}).then(resolve, reject);
		});
		return g.ready;
	};

	/* ---------- menu and showroom ---------- */
	function catHome() {
		var c = g.cat;
		if (c.root.parent !== g.scene) g.scene.add(c.root);
		c.root.visible = true; c.root.scale.setScalar(1); c.root.rotation.set(0, Math.PI - 0.5, 0); c.play('sit');
		g.catS.m = 'menu';
	}
	function enterIdle(mode, snap) {
		var id, k;
		g.phase = g.mode = mode; G.paused = false; G.stats.alive = false;
		for (id in g.kids) {
			k = g.kids[id]; k.root.rotation.set(0, Math.PI, 0); k.setLean(0); k.setSpeed(1);
			if (snap) { k.sc = id === g.kidId || mode === 'showroom' ? 1 : 0; k.root.position.set(0, 0, HOME); }
			k.play(mode === 'showroom' && id === g.kidId ? 'select' : 'idle');
		}
		g.turn = Math.PI; g.emoteT = 4;
		if (snap) { catHome(); g.cat.root.position.set(0.85, 0, HOME + 0.35); g.stageK = mode === 'showroom' ? 1 : 0; W.setStageZ(HOME); }
		C.setMode(mode, snap ? 0.001 : 1.1);
		faceOff();
	}
	// a tap on the hero: the camera comes close, he answers with his face, then the whole boy is back. Only for a hero with a face for it (orbit.js)
	function tap(x, y) {
		var k = kid(), r = g.renderer.domElement.getBoundingClientRect(), a, b;
		if ((g.phase !== 'menu' && g.phase !== 'showroom') || !k.face || C.aside || (KC.UI && KC.UI.screen !== 'menu' && KC.UI.screen !== 'heroes')) return false;
		if (!g.face) {
			a = camV.copy(k.root.position).project(g.camera).y; camV.copy(k.root.position).y += k.height; b = camV.project(g.camera);
			x = (x - r.left) / r.width * 2 - 1; y = 1 - (y - r.top) / r.height * 2;
			if (y < a || y > b.y || Math.abs(x - b.x) > (b.y - a) * 0.25 / C.aspect) return false;
			g.face = {t: 0}; sharp(); C.setMode('face', C.calm ? 0.001 : 0.9, 0, k); emit('face', {on: true});
		}
		if (k.state === 'idle' || g.face.t <= 0) { g.reactN = (g.reactN || 0) + 1; k.play(k.react[(g.reactN - 1) % k.react.length]); }
		g.face.t = 4.5;
		return true;
	}
	function faceOff() {
		var was = g.face;
		g.face = null; sharp();
		if (was) emit('face', {on: false});
	}
	G.setMode = function (m) {
		if (m !== 'menu' && m !== 'showroom' && m !== 'run') return;
		if (!g.built) { g.mode = m; return; }
		if (m === 'run') { G.start(); return; }
		if (g.phase === 'run' || g.phase === 'intro' || g.phase === 'over') { g.mode = m; G.quit(); return; }
		if (g.phase !== m) enterIdle(m, false);
	};
	G.setKid = function (id) {
		var k;
		if (!g.built) { g.kidId = id; return; }
		if (!g.kids[id] || id === g.kidId || g.phase === 'run' || g.phase === 'intro' || g.phase === 'over') return;
		if (g.face) { faceOff(); C.setMode(g.phase, 0.9); }
		k = kid(); if (k) k.play('idle');
		g.kidId = id; k = kid();
		if (g.phase === 'showroom') k.play('select'); else k.play('celebrate', {duration: 1.7, then: 'idle'});
		g.emoteT = 7;
	};
	function idle(dt) {
		var show = g.phase === 'showroom', id, k, sel, tx, tz, c = g.cat, y;
		g.stageK = KC.damp(g.stageK, show ? 1 : 0, 8, dt); W.showStage(g.stageK); y = STAGE_Y * g.stageK;
		for (id in g.kids) {
			k = g.kids[id]; sel = id === g.kidId;
			tx = show ? (sel ? -0.4 : 0.85) : 0; tz = HOME + (show ? (sel ? 0.55 : -0.5) : 0);
			k.sc = KC.damp(k.sc, sel || show ? 1 : 0, 12, dt);
			k.root.visible = k.sc > 0.03; k.root.scale.setScalar(Math.max(0.03, k.sc));
			k.root.position.set(KC.damp(k.root.position.x, tx, 7, dt), y, KC.damp(k.root.position.z, tz, 7, dt));
			k.root.rotation.y = KC.damp(k.root.rotation.y, Math.PI + (show && !sel ? -0.3 : 0), 7, dt);
		}
		// now and then the hero shows off
		if (g.face && (g.face.t -= dt) < 0) { faceOff(); C.setMode(g.phase, C.calm ? 0.001 : 0.9); g.emoteT = 5; }
		if (!g.face) g.emoteT -= dt;
		if (g.emoteT < 0 && !show) { g.emoteT = 9; kid().play('cool', {duration: 3.2, then: 'idle'}); }
		if (g.catS.m === 'menu') c.root.position.set(KC.damp(c.root.position.x, show ? -1.2 : 0.85, 6, dt), y, KC.damp(c.root.position.z, HOME + (show ? 0.8 : 0.35), 6, dt));
		k = kid();
		FX.spot(show && g.stageK > 0.6, k.root.position.x, y, k.root.position.z);
		focus.x = show ? 0.15 : 0; focus.y = y; focus.z = HOME; focus.floor = y; focus.k = 0; focus.boost = focus.fly = focus.air = false; focus.size = 1;
	}

	/* ---------- the run ---------- */
	G.start = function () {
		var id, k, tpl = null, i, d0 = (+g.opt.dist || 0) - HOME, tut;
		if (!g.built) { g.mode = 'run'; return; }
		if (g.phase === 'intro' || g.phase === 'run') return;
		if (g.phase === 'over') G.quit();
		k = kid();
		for (id in g.kids) { g.kids[id].sc = id === g.kidId ? 1 : 0; g.kids[id].root.visible = id === g.kidId; g.kids[id].root.scale.setScalar(1); }
		faceOff();
		g.stageK = 0; W.showStage(0); FX.spot(false);
		g.lvl = g.levelId && !g.opt.only && KC.Levels ? KC.Levels.byId[g.levelId] : null; Ad.level = !!g.lvl; g.act = g.golds = g.tricks = g.falls = 0;
		if (g.lvl || W.home) { W.home = g.lvl ? ['square', 'market', 'market', 'old', 'market', 'gate'] : null; W.reset(((Math.random() * 1e6) | 0) + 2); W.setStageZ(HOME); }
		k.root.position.set(0, 0, -d0); g.turn = Math.PI;
		if (g.opt.only) for (i = 0; i < T.TEMPLATES.length; i++) if (T.TEMPLATES[i].id === g.opt.only) tpl = T.TEMPLATES[i];
		tut = g.opt.tutorial !== undefined ? !!g.opt.tutorial : !!(KC.Store && KC.Store.tutorialDone === false);
		g.seed = +g.opt.seed || ((Math.random() * 1e9) | 0) + 1;
		// the letters to collect spell the hero's name (from words.js; Latin letters)
		g.word = g.lvl ? '' : String((KC.WORDS && KC.WORDS.t && KC.WORDS.t('kid_' + g.kidId, 'en')) || g.kidId || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 8);
		g.got = [];
		Pk.setWord(g.word);
		g.run = new T.Run({seed: g.seed, z0: -d0 - 8, tutorial: tut, forcePower: g.opt.power || null, only: tpl, power: !g.lvl, surprises: !g.lvl, word: g.word.length, onSpawn: onSpawn, onDespawn: function (ch) { O.despawn(ch); Ad.despawn(ch); }, director: direct(tpl)});
		if (g.opt.power) g.run.nextPower = d0 + 30;
		if (g.opt.surprise) g.run.next[g.opt.surprise] = d0 + 20;
		g.zone = -1; g.speedTier = Math.floor((T.speedAt(d0) - 9) / 2.2); g.nextEvent = d0 + (+g.opt.event || 330 + Math.random() * 80); g.eventN = 0; g.nextFire = 1000; g.nextChase = d0 + (+g.opt.chase || 700);
		g.fishT = g.jetT = g.fireT = g.fastT = 0;
		var bd = Math.max((KC.Store && KC.Store.stats && KC.Store.stats.farthest) || 0, g.bestDist[g.kidId] || 0, +g.opt.best || 0);
		g.flagZ = bd > 80 ? -(bd + d0) : 0; g.flag.visible = !!g.flagZ; g.flag.position.z = g.flagZ;
		g.bot = g.opt.autoplay ? new T.Bot(g.run) : null; g.botAcc = 0; g.botTut = 0;
		g.tut = tut ? {ch: null, i: 0, shown: false, got: false} : null;
		PL.reset(k, 1, -d0); PL.max = PL.hearts = assist() ? 5 : g.lvl ? g.dir.prof.hearts : HEARTS; if (g.lvl) g.run.near = 24; g.ch = null; g.hurt = false; g.pace = 0; g.bells = 0; g.gate = false; Ad.reset(); if (g.lvl) { KC.Comedy.reset(); if (!tut) KC.Comedy.play('hatThief'); } else if (g.dir) { if (g.dir.realm !== 'harbor') world(g.dir.realm, true); Ad.helper(adv().buddy); }
		 PL.base = Math.max(1, (KC.Store && KC.Store.mult && KC.Store.mult()) || 1); PL.slow = 0.25;
		if (d0 + HOME) C.rebase(-d0 - HOME);
		g.d0 = d0; g.score = 0; g.nextMile = (Math.floor(d0 / MILE) + 1) * MILE; g.beaten = false; g.acc = 0; g.introT = 0; g.resumeK = 1;
		var st = G.stats; st.score = 0; st.coins = 0; st.mult = PL.mult(); st.distance = 0; st.speed = 0; st.best = bestOf(g.kidId); st.shieldState = 0; st.lives = 2; st.alive = true; st.zone = ''; st.letters = {word: g.word, got: g.got}; st.progress = 0;
		g.phase = 'intro'; g.mode = 'run'; G.paused = false;
		C.setMode('run', 1.5, C.calm ? 0 : 1, {x: 0, floor: 0}); sharp();
		// the cat bolts down the street
		g.cat.play('run'); g.catS.m = 'dash'; g.catS.t = 0; g.cat.root.rotation.set(0, 0, 0); g.cat.root.position.z -= d0 + HOME; sfx('cat');
		emit('run:start', {level: g.lvl ? g.lvl.id : ''}); if (g.lvl) { g.flagZ = 0; g.flag.visible = false; level('start'); } else if (g.dir) emit('quest', {kind: g.dir.quest.kind, got: 0, need: g.dir.quest.need});
	};
	function act(a) { return PL.input(a); }

	/* ---------- the adventure: what the director proposes, and what it learns about this child ---------- */
	function assist() { return !!(KC.Store && KC.Store.settings && KC.Store.settings.assist); }
	// what is remembered per child: {skill, mech, seen, runs, worlds, bosses, buddies, buddy, start}
	function adv() {
		var all = (KC.Store && KC.Store.adv) || (g.advAll = g.advAll || {}), id = g.kidId;
		return all[id] || (all[id] = {skill: 0.25, mech: {}, seen: {}, runs: 0, worlds: {harbor: 1}, bosses: {}, buddies: [], buddy: null, start: 'harbor'});
	}
	G.adventure = adv;
	function direct(only) {
		var a = adv(), o = g.opt, first = o.realm || (a.worlds[a.start] ? a.start : 'harbor');
		g.dir = null;
		if (only || o.classic || !KC.Director) return null;
		a.runs++;
		if (g.lvl) return (g.dir = new KC.Levels.Director({level: g.lvl.id, profile: G.profile(), seed: g.seed, mech: a.mech, seen: a.seen, runNo: a.runs}), o.ch && (g.dir.queue = ['gate0'].concat(o.ch.split(','), 'finish')), g.dir);
		g.dir = new KC.Director.Director({seed: g.seed, skill: o.skill !== undefined ? +o.skill : a.skill, max: assist() ? 0.12 : 1, mech: a.mech, seen: a.seen, runNo: a.runs, first: first});
		if (o.ch) { g.dir.plan = function () { this.queue = []; for (var i = 0; i < 40; i++) this.queue.push(o.ch.split(',')[i % o.ch.split(',').length]); }; g.dir.plan(); }   // test hook: these challenges only
		return g.dir;
	}
	function remember() { if (g.dir) adv().skill = g.dir.skill; if (KC.Store && KC.Store.save) KC.Store.save(); }
	// through a gate: the light, the ground and the rules change; it is also the checkpoint where the hearts fill up again
	function world(id, quiet) {
		var a = adv(), isNew = !a.worlds[id], f;
		Ad.setRealm(id);
		if (!Ad.away) { f = W.fog(g.quality); g.scene.fog.near = f[0]; g.scene.fog.far = f[1]; W.setTime(g.tod || 0, g.lights, TIER[g.quality].post); }
		g.cat.root.visible = false; g.catS.m = 'hidden'; g.fishT = g.jetT = 0; g.nextChase = -PL.s.z + 500; g.zone = -1;
		if (KC.Audio && KC.Audio.world) KC.Audio.world(id);
		if (quiet) return;
		PL.hearts = PL.max; a.worlds[id] = 1; a.start = id; remember();
		FX.confetti(PL.s.x, PL.s.y, PL.s.z - 14); sfx('milestone');
		emit('realm', {id: id, isNew: isNew}); emit('quest', {kind: g.dir.quest.kind, got: 0, need: g.dir.quest.need});
	}
	function onQuest(q) {
		var d = g.dir, a = adv(), w = d.quest, id;
		FX.power(q.x, q.y, q.z, 0xffd23a, -PL.v);
		if (q.kind === 'bell') { g.bells++; coins(5); sfx('bell'); emit('bell', {n: g.bells}); return; }
		if (q.kind === 'gold') { g.golds++; coins(10); sfx('reward'); level('gold'); return; }
		sfx('quest'); if (q.kind !== w.kind) return;
		w.got++; emit('quest', {kind: w.kind, got: w.got, need: w.need});
		if (w.got !== w.need) return;
		// all five: the egg hatches, the robot wakes up, or the kitty comes for her fish
		coins(20); PL.points += 500; sfx('achievement'); FX.confetti(PL.s.x, PL.s.y, PL.s.z - 12);
		id = {egg: 'dino', gear: 'robot'}[w.kind];
		if (id) { Ad.helper(id); a.buddy = id; if (a.buddies.indexOf(id) < 0) a.buddies.push(id); } else g.fishT = 14;
		remember(); emit('questDone', {kind: w.kind, buddy: id || 'cat'});
	}
	/* ---------- a level: acts with a gate each, no game over, an end ---------- */
	G.setLevel = function (id) { g.levelId = id && KC.Levels && KC.Levels.byId[id] ? id : null; };
	// 0..3 (KC.Levels.PROFILES); the helping hand in the settings always means the gentlest
	G.profile = function () { var p = g.opt.profile !== undefined ? +g.opt.profile : adv().profile; return assist() ? 0 : KC.clamp(p === undefined ? 1 : p, 0, 3); };
	// 'level' {state: start | act | gold | trick | rescue | done, act, acts, golds, tricks, need}
	function level(state, d) { emit('level', Object.assign({state: state, id: g.lvl.id, act: g.act, acts: g.lvl.acts.length, golds: g.golds, tricks: g.tricks, need: g.lvl.tricks}, d)); }
	function onSwitch(o) {
		if (o.kind === 'look') { sfx('robot'); return; }
		g.tricks++; PL.points += 100; sfx(o.kind === 'gong' ? 'gong' : 'click'); sfx('quest'); C.kick(o.kind === 'gong' ? 0.1 : 0.04); FX.power(o.x, 0.4, o.z, 0xffd23a, -PL.v); if (g.lvl) level('trick');
	}
	// out of hearts: a bubble lifts him over an empty stretch and the act starts again at its gate
	function rescue() {
		var s = PL.s;
		g.falls++; PL.alive = true; PL.hearts = PL.max; PL.hitCol = null; g.dir.retry(g.act); g.run.clear(s.z - PL.v * 3.4); Ad.flush(); KC.Comedy.cut();
		s.vy = 13; s.ground = false; s.slide = 0; s.sw = 0; PL.rescue = 2.4; PL.ghost = 2.8; PL.slow = 0.7; g.ch = null; sfx('rescue'); FX.power(s.x, s.y + 0.6, s.z, 0x58d8ff, -PL.v); level('rescue');
	}
	function finish() {
		var st = G.stats, s = PL.s, k = kid(), a = adv(), r = a.levels || (a.levels = {}), old = r[g.lvl.id] || {}, stars = [true, g.golds >= 3, g.tricks >= g.lvl.tricks], n = stars.filter(Boolean).length, best;
		g.phase = 'over'; g.overT = 0; g.win = true; st.alive = false; Ad.gearOff(); k.root.scale.setScalar(1); PL.list.length = 0; FX.reset(); KC.Comedy.cut();
		g.over = {x: 0, y: 0, z: s.z}; k.root.visible = true; k.setLean(0); k.setSpeed(1); k.play('celebrate'); g.turn = 0; g.catS.m = 'hidden'; g.cat.root.visible = false;
		coins(50); best = Math.max(old.best || 0, Math.floor(g.score));
		r[g.lvl.id] = {stars: [0, 1, 2].map(function (i) { return stars[i] || !!(old.stars && old.stars[i]); }), best: best, times: (old.times || 0) + 1}; remember();
		C.setMode('over', 1.5, 0, g.over); C.kick(0.15); sfx('crash'); sfx('record'); for (var i = 0; i < 5; i++) FX.smash((i - 2) * 1.3, 0.8, s.z - 3, [0xff9a1f, 0xe2402f, 0x7fb53c, 0xffc531, 0x8f3f8f][i]); FX.confetti(0, 0, s.z); g.fireT = 4;
		KC.Comedy.play('hatBack'); level('done', {stars: stars, n: n, coins: st.coins, score: Math.floor(g.score), newBest: best > (old.best || 0), falls: g.falls, first: !old.times, kid: g.kidId});
	}
	function onMark(m) {
		var a = adv();
		if (m.id === 'gag') { KC.Comedy.play(m.gag, m); return; }
		if (m.id === 'gate') { g.act = g.dir.actI = m.act; PL.hearts = PL.max; sfx('milestone'); FX.confetti(PL.s.x, PL.s.y, PL.s.z - 10); level('act'); return; }
		if (m.id === 'finish') { g.finish = true; return; }
		if (m.id === 'fork') emit('fork', {opts: m.opts});
		else if (m.id === 'wave') sfx('wave');
		else if (m.id === 'behind') { sfx('rumble'); emit('hint', {id: 'behind'}); }
		else if (m.id === 'monkey' && m.on) sfx('monkey');
		else if (m.id === 'octo' || m.id === 'robot' || m.id === 'dino') {
			if (m.on) { if (m.on === 1) g.bells = 0; sfx(m.id === 'robot' ? 'robot' : 'roar'); emit('boss', {id: m.id, phase: m.on}); }
			else if (m.id !== 'dino') { if (g.bells >= 2) { a.bosses[m.id] = (a.bosses[m.id] || 0) + 1; coins(30); PL.points += 1000; PL.hearts = PL.max; FX.confetti(PL.s.x, PL.s.y, PL.s.z - 12); sfx('achievement'); remember(); emit('boss', {id: m.id, phase: 0, win: true}); } else emit('boss', {id: m.id, phase: 0, win: false}); }
			else emit('boss', {id: m.id, phase: 0, win: true});
		}
	}
	// once a sim step: which stretch he is on (for its speed, its first-time hint and what the director learns), and the gates
	function adventure(s) {
		var ch = g.run.chunkAt(s.z), d = g.dir;
		if (ch && ch !== g.ch) {
			if (g.ch && !g.hurt) d.note('clean', g.ch.mech);
			g.ch = ch; g.hurt = false; if (ch.mech && ch.fresh) emit('hint', {id: ch.id, mech: ch.mech});
			if (g.lvl) { G.stats.progress = KC.clamp((ch.step || 0) / d.total, 0, 1); if (ch.id === 'breath') KC.Comedy.surprise(); }
		}
		Ad.step(s, PL.left.magnet > 0);
		if (!d.fork) return;
		if (!g.gate && s.z < d.fork.z + PL.v * 0.22) { g.gate = true; emit('gate', {}); sfx('portal'); }
		if (s.z <= d.fork.z) { g.gate = false; world(d.take(s.lane === 2 ? 1 : 0, g.run)); }
	}
	function onInput(a, x, y) {
		var tu = g.tut;
		if (a === 'tap') return g.built && tap(x, y);
		if (a === 'pause' || a === 'esc') {
			if (a === 'esc' && KC.UI) return false;   // the screens handle Esc themselves
			if (g.phase !== 'run' && g.phase !== 'intro') return false;
			if (G.paused) G.resume(); else G.pause();
			return true;
		}
		if (g.phase !== 'run' || G.paused || g.bot) return false;
		// while the tutorial teaches a move, only that move counts
		if (tu && tu.i < 4) { if (tu.shown && a === NEED.charAt(tu.i)) tu.got = true; return true; }
		act(a);
		return true;
	}
	// first run: time slows to a stop in front of each of four obstacles until the right swipe comes. Returns the time scale.
	function tutorial(dt) {
		var tu = g.tut, s = PL.s, v = PL.v || 9, i, d, need, win, stop;
		if (!tu.ch) { for (i = 0; i < g.run.chunks.length; i++) if (g.run.chunks[i].tut) tu.ch = g.run.chunks[i]; if (!tu.ch) return 1; }
		if (tu.i >= 4) return 1;
		d = s.z - tu.ch.tut[tu.i]; need = NEED.charAt(tu.i);
		if (!tu.shown) { if (d > v * 1.3) return 1; tu.shown = true; g.botTut = 0; emit('tutorial', {step: STEPS[tu.i]}); }
		// win: from here on the move is sure to clear it; stop: where time stands still
		win = need === 'J' ? 0.52 * v - 0.6 : need === 'S' ? 0.6 * v - 0.5 : 1.3 * v; stop = need === 'J' || need === 'S' ? 0.3 * v : 0.45 * v;
		if (g.bot && (g.botTut += dt) > 0.7) tu.got = true;
		if (tu.got) {
			if (d > win) return 1;
			act(need); tu.got = false; tu.shown = false; tu.i++;
			if (tu.i >= 4) emit('tutorial', {step: 'done'});
			return 1;
		}
		return KC.clamp((d - stop) / (v * 0.5), 0, 1);
	}
	function onCoin(c) {
		var st = G.stats;
		st.coins++; emit('coin', {total: st.coins});
		if (g.t - g.coinT > 0.045) { g.coinT = g.t; sfx('coin'); }
		FX.coin(c.x, c.y, c.z, -PL.v);
	}
	/* ---------- surprises ---------- */
	function onSpawn(ch) { O.spawn(ch); Ad.spawn(ch); if (ch.intro) emit('mechanic', {id: ch.obs.length ? ch.obs[0].kind : ch.intro}); }
	function coins(n) { var st = G.stats; st.coins += n; emit('coin', {total: st.coins}); }
	// 'surprise' {kind, id, value, letters: {word, got: [indices collected]}}
	function surprise(kind, id, value) { emit('surprise', {kind: kind, id: id, value: value, letters: {word: g.word, got: g.got.slice()}}); }
	function stickerId() { return STICKERS[(Math.random() * STICKERS.length) | 0]; }
	function onItem(it) {
		var s = PL.s, x = it.x, y = it.y, z = it.z, r, id;
		if (it.kind === 'gem') { coins(10); FX.power(x, y, z, Pk.GEMS[it.id], -PL.v); sfx('reward'); surprise('gem', GEMS[it.id], 10); }
		else if (it.kind === 'letter') {
			g.got.push(it.id); g.run.letterI = it.id + 1; FX.power(x, y, z, 0x1aa39a, -PL.v); sfx('reward');
			// the whole name: a big bonus (30 coins, 500 points) and a party
			r = g.run.letterI >= g.word.length;
			if (r) { coins(30); PL.points += 500; FX.confetti(s.x, s.y, s.z - 12); sfx('achievement'); }
			surprise('letter', g.word.charAt(it.id), r ? 30 : 0);
		} else if (it.kind === 'fish') { g.fishT = 10; FX.power(x, y, z, 0x58b7e8, -PL.v); sfx('cat'); surprise('fish', 'fish', 10); }
		else if (it.kind === 'sticker') { FX.power(x, y, z, 0xffc531, -PL.v); sfx('achievement'); surprise('sticker', stickerId(), 1); }
		else if (it.kind === 'gift') {
			// the box pops open: a shower of coins, a power-up, or a sticker
			FX.confetti(s.x, s.y - 1.5, s.z - 9); sfx('reward'); r = g.opt.gift ? +g.opt.gift : Math.random();
			if (r < 0.45) { coins(15); g.run.shower(s.z); surprise('gift', 'coins', 15); }
			else if (r < 0.85) { id = T.POWERS[(Math.random() * T.POWERS.length) | 0]; if (id === 'flight' && -s.z < 300) id = 'magnet'; PL.give(id); surprise('gift', id, 1); }
			else surprise('gift', stickerId(), 1);
		}
	}
	// the cat on the street: she hops whatever stands in her lane
	function catY(x, z) {
		var cols = g.run.cols, i, c, y = 0;
		for (i = 0; i < cols.length; i++) { c = cols[i]; if (c.dead || c.y0 > 0 || x < c.x0 - 0.2 || x > c.x1 + 0.2) continue; if (z - 2.6 < c.z1 + c.off && z + 0.7 > c.z0 + c.off && c.y1 + 0.15 > y) y = c.y1 + 0.15; }
		return y;
	}
	function catOut(z) {
		var c = g.cat;
		if (c.root.parent !== g.scene) g.scene.add(c.root);
		c.root.visible = true; c.root.scale.setScalar(1); c.root.rotation.set(0, 0, 0); c.root.position.set(0, 0, z); c.play('run'); g.catS.seen = false;
	}
	function placeCat() {
		var sp = Ad.away ? null : W.roofSpot(PL.s.z - 75), c = g.cat;
		if (g.catS.m === 'help' || g.catS.m === 'chase') return;
		if (!sp || sp.z > PL.s.z - 30) return;
		if (c.root.parent !== g.scene) g.scene.add(c.root);
		c.root.position.set(sp.x, sp.y, sp.z); c.root.rotation.set(0, 2.1, 0); c.root.scale.setScalar(1.6); c.root.visible = true; c.play('peek');
		g.catS.m = 'peek';
	}
	function simStep() {
		var s = PL.s, st = G.stats, z0 = s.z, want = g.ch && g.dir ? g.ch.v : g.lvl ? g.dir.speed() : T.speedAt(-s.z), v, a, i, o, m;
		// the pace is the present stretch's own (the one its way through was checked at)
		g.pace = g.pace ? KC.damp(g.pace, want, 6, H) : want; v = g.pace * PL.slow * (PL.left.boost > 0 ? 1.7 : 1);
		if (g.opt.speed) v = +g.opt.speed;
		if (g.bot && !(g.tut && g.tut.i < 4)) {
			g.botAcc += H;
			if (g.botAcc >= T.LD) { g.botAcc -= T.LD; if (!PL.fly && !(PL.left.boost > 0)) { a = g.bot.decide(s, v, 1.7); if (a) act(a); } }
		}
		g.run.update(s.z, H, 1);
		PL.step(H, v, g.run);
		Pk.step(g.run, s, PL.left.magnet > 0, PL.fly, H);
		if (g.dir) adventure(s);
		m = PL.mult();
		g.score += (z0 - s.z) * m + PL.points * m; PL.points = 0;
		st.score = g.score; st.distance = -s.z - g.d0; st.speed = v; st.mult = m; st.shieldState = PL.left.shield > 0 ? 1 : 0; st.lives = st.hearts = PL.hearts; st.maxHearts = PL.max;
		for (i = 0; i < g.run.movers.length; i++) { o = g.run.movers[i]; if (o.act && !o.passed && o.z + o.off - o.len > s.z) { o.passed = true; sfx('vehicle'); } }
		if (g.lvl) { if (g.finish) { g.finish = false; finish(); } else if (!PL.alive) rescue(); return; }   // a level brings its own surprises
		// zones, speed tiers, and the things that just happen
		var d = -s.z, cs = g.catS;
		i = T.zoneAt(d).index;
		if (i !== g.zone && !Ad.away) { g.zone = i; st.zone = T.ZONES[i % T.ZONES.length]; emit('zone', {id: st.zone, index: i % T.ZONES.length, lap: Math.floor(i / T.ZONES.length)}); }
		i = Math.floor((T.speedAt(d) - 9) / 2.2);
		if (i > g.speedTier) { g.speedTier = i; g.fastT = 1.4; emit('faster', {tier: i, speed: T.speedAt(d)}); sfx('whoosh'); }
		if (d >= g.nextEvent && !Ad.away) {
			g.nextEvent = d + 430 + Math.random() * 140;
			if (g.run.shower(s.z)) {   // coins all along the safe path ahead: dropped by a flock of gulls, or tossed up by the fountains
				if (g.eventN++ % 2) { g.jetT = 4; g.jetZ = s.z - 18; surprise('event', 'fountain', 0); } else { W.flock(); surprise('event', 'gulls', 0); }
				sfx('reward');
			}
		}
		if (st.distance >= g.nextFire) { surprise('event', 'fireworks', g.nextFire); g.nextFire += 1000; g.fireT = 2.6; sfx('achievement'); }
		if (g.flagZ && s.z < g.flagZ) { g.flagZ = 0; FX.confetti(s.x, s.y, s.z - 12); sfx('achievement'); emit('bestPassed', {distance: Math.round(st.distance)}); }
		// the fish treat brings the kitty to run alongside; every so often she dares the hero to catch her
		if (Ad.away && !(g.fishT > 0)) { /* she waits at the harbour */ }
		else if (g.fishT > 0 && (cs.m === 'hidden' || cs.m === 'peek')) { catOut(s.z + 7); cs.m = 'help'; cs.in = 0; cs.lane = s.lane === 1 ? 2 : 1; }
		else if (d >= g.nextChase && cs.m === 'hidden' && PL.sinceHit > 2 && !PL.fly && !(g.tut && g.tut.i < 4)) {
			g.nextChase = d + 1500; catOut(s.z - 31); cs.m = 'chase'; cs.t = -1.5; sfx('cat'); emit('challenge', {id: 'catchKitty', state: 'start', dur: 20});
		}
		if (-s.z >= g.nextMile) { g.nextMile += MILE; g.run.bonus = true; emit('milestone', {distance: Math.round(-s.z)}); sfx('milestone'); placeCat(); }
		if (!g.beaten && st.best > 0 && g.score > st.best) { g.beaten = true; FX.confetti(s.x, s.y, s.z - 14); }
		if (!PL.alive) gameOver();
	}
	function gameOver() {
		var st = G.stats, s = PL.s, k = kid(), hc = PL.hitCol, nb = Math.floor(g.score) > st.best && g.score > 0, i, j, o, c, under, zb;
		g.phase = 'over'; g.overT = 0; st.alive = false; Ad.gearOff(); k.root.scale.setScalar(1); remember();
		PL.list.length = 0; FX.reset();
		// step back from what he ran into, and clear the space behind him where the camera will swing
		zb = hc ? Math.min(s.z + 1.1, hc.z1 + hc.off + 0.75) : s.z; if (zb < s.z) zb = s.z;
		for (i = 0; i < g.run.chunks.length; i++) for (j = 0; j < g.run.chunks[i].obs.length; j++) {
			o = g.run.chunks[i].obs[j]; c = o.cols[0];
			if (o.own) { if (Math.abs(o.z + o.off - zb) < 14 && !/^(pit|plat|raft|mark|gate|arch)$/.test(o.kind)) o.hid = true; continue; }   // tentacles, feet and rocks make room for the cuddle
			under = s.floor > 0 && Math.abs(o.x - s.x) < 1.3 && c.y1 <= s.floor + 0.05 && !c.ramp;
			if (!under && o.z + o.off > zb + 0.4 && o.z + o.off - o.len < zb + 10) O.smash(o);
		}
		g.over = {x: s.x, y: s.floor > 0 && s.y >= s.floor - 0.5 ? s.floor : 0, z: zb};
		k.root.visible = true; k.setLean(0); k.setSpeed(1); k.play('sad');
		g.turn = 0; g.catS.m = 'hidden'; g.cat.root.visible = false;
		g.best[g.kidId] = Math.max(g.best[g.kidId] || 0, Math.floor(g.score)); g.bestDist[g.kidId] = Math.max(g.bestDist[g.kidId] || 0, st.distance); g.fishT = g.jetT = g.fireT = 0;
		C.setMode('over', 1.5, 0, g.over);
		if (nb) FX.confetti(g.over.x, g.over.y, g.over.z + 2);
		emit('gameover', {score: Math.floor(g.score), coins: st.coins, distance: Math.floor(st.distance), kid: g.kidId, newBest: nb});
	}
	function over(dt) {
		var k = kid(), c = g.cat, ov = g.over, cs = g.catS, a, sx;
		g.overT += dt;
		k.root.position.set(KC.damp(k.root.position.x, ov.x, 8, dt), KC.damp(k.root.position.y, ov.y, 10, dt), KC.damp(k.root.position.z, ov.z, 8, dt));
		g.turn = KC.damp(g.turn, Math.PI, 5, dt); k.root.rotation.y = g.turn;
		if (g.win) { g.cheer = (g.cheer || 0) - dt; if (g.cheer < 0) { g.cheer = 3.2; if (k.state === 'idle' || g.overT < 0.1) k.play('celebrate'); } }
		if (g.fireT > 0) { g.fireT -= dt; g.fireN = (g.fireN || 0) + dt; if (g.fireN > 0.4) { g.fireN = 0; FX.fireworks((Math.random() - 0.5) * 12, 6.5 + Math.random() * 3, ov.z - 12 - Math.random() * 8, FIRE[(Math.random() * FIRE.length) | 0]); sfx('nearmiss'); } }
		// she comes back, and the day ends with a cuddle
		if (cs.m === 'hidden' && g.overT > 0.45) {
			cs.m = 'return'; cs.t = 0; sx = ov.x > 0 ? -1 : 1; g.catX = g.win ? 1.05 : 0;
			if (c.root.parent !== g.scene) g.scene.add(c.root);
			c.root.visible = true; c.root.scale.setScalar(1); c.root.position.set(ov.x + sx * 5, ov.y, ov.z + 2.2); c.root.rotation.set(0, sx > 0 ? Math.PI / 2 : -Math.PI / 2, 0); c.play('run'); sfx('cat');
		} else if (cs.m === 'return') {
			cs.t += dt; a = KC.smooth(Math.min(1, cs.t / 0.85)); sx = ov.x > 0 ? -1 : 1;
			c.root.position.set(ov.x + sx * (5 - (4.45 - g.catX) * a), ov.y, ov.z + 2.2 - 1.75 * a);
			if (cs.t >= 0.85) {
				cs.m = 'cuddle'; if (g.win) { c.root.rotation.y = 0.3 - Math.PI / 2 * sx; c.root.rotation.y = Math.PI; c.play('happy'); return; } k.play('cuddle');
				if (k.anchors && k.anchors.cuddle) { k.anchors.cuddle.add(c.root); c.root.position.set(0, 0, 0); c.root.rotation.set(0, 0, 0); c.play('cuddle'); }
				else { c.root.rotation.y = Math.PI; c.play('happy'); }
			}
		}
		focus.x = ov.x; focus.y = ov.y; focus.z = ov.z; focus.floor = ov.y; focus.k = 0; focus.boost = focus.fly = focus.air = false; focus.size = 1;
	}
	// the cat while a run is on: the dash at the start, then now and then a face on a rooftop
	function catRun(dt) {
		var c = g.cat, cs = g.catS, p = c.root.position, sp, k, i, j, q;
		if (cs.m === 'dash') {
			cs.t += dt; p.z -= (5 + cs.t * 17) * dt; p.x = KC.damp(p.x, 2.4, 2.5, dt); p.y = 0;
			if (cs.t > 1.25) {
				sp = W.roofSpot(p.z - 13);
				if (sp && Math.abs(sp.z - (p.z - 13)) < 22) { cs.m = 'leap'; cs.t = 0; cs.x0 = p.x; cs.z0 = p.z; cs.x1 = sp.x; cs.y1 = sp.y; cs.z1 = sp.z; c.play('jump'); }
				else if (cs.t > 3) { cs.m = 'hidden'; c.root.visible = false; }
			}
		} else if (cs.m === 'leap') {
			cs.t += dt; k = Math.min(1, cs.t / 0.8);
			p.set(cs.x0 + (cs.x1 - cs.x0) * k, cs.y1 * k + Math.sin(Math.PI * k) * 2.2, cs.z0 + (cs.z1 - cs.z0) * k);
			c.root.rotation.y = -0.5 * k;
			if (k >= 1) { cs.m = 'hidden'; c.root.visible = false; }
		} else if (cs.m === 'help') {
			// ten seconds at the hero's side, in the next lane, scooping up every coin in it
			g.fishT -= dt; cs.in = Math.min(1, cs.in + dt * 2);
			if (PL.s.lane === cs.lane) cs.lane = PL.s.lane === 1 ? 2 : 1; else if (PL.s.lane !== 1 && cs.lane !== 1) cs.lane = 1;
			p.x = KC.damp(p.x, T.laneX(cs.lane), 9, dt); p.z = PL.rz - 1.3 + (1 - KC.smooth(cs.in)) * 8; k = catY(p.x, p.z); p.y = KC.damp(p.y, k, k > p.y ? 16 : 9, dt);
			for (i = 0; i < g.run.chunks.length; i++) { q = g.run.chunks[i].coins; for (j = 0; j < q.length; j++) if (q[j].alive && Math.abs(q[j].z - p.z) < 1.4 && Math.abs(q[j].x - p.x) < 0.9 && q[j].y < p.y + 1.7) { q[j].alive = false; onCoin(q[j]); } }
			if (g.fishT <= 0) { cs.m = 'dash'; cs.t = 1.25; }
		} else if (cs.m === 'chase') {
			// "catch the kitty": she keeps ahead and the gap closes over 20 clean seconds; a stumble and she is gone
			cs.t += dt; k = cs.t < 0 ? 17 - cs.t * 9 : 17 - 15.6 * cs.t / 20;
			p.x = KC.damp(p.x, T.laneX(1 + Math.round(Math.sin(cs.t * 0.8))), 5, dt); p.z = PL.rz - k; k = catY(p.x, p.z); p.y = KC.damp(p.y, k, k > p.y ? 16 : 9, dt);
			if (cs.t > 0 && PL.sinceHit < cs.t) { cs.m = 'dash'; cs.t = 1.25; emit('challenge', {id: 'catchKitty', state: 'fail'}); }
			else if (cs.t >= 20) {
				coins(40); PL.points += 1000; FX.confetti(PL.rx, PL.ry, PL.rz - 12); sfx('achievement'); c.play('happy', {duration: 1.2, then: 'run'});
				emit('challenge', {id: 'catchKitty', state: 'win'}); emit('catCaught', {coins: 40});
				g.fishT = 6; cs.m = 'help'; cs.in = 1; cs.lane = PL.s.lane === 1 ? 2 : 1;
			}
		} else if (cs.m === 'peek') {
			if (!cs.seen && p.z > PL.rz - 26) { cs.seen = true; emit('catspot'); surprise('event', 'kitty', 0); sfx('cat'); c.play('happy'); }
			if (p.z > PL.rz + 6) { cs.m = 'hidden'; cs.seen = false; c.root.visible = false; }
		}
	}

	G.pause = function () { if ((g.phase !== 'run' && g.phase !== 'intro') || G.paused) return; G.paused = true; emit('pause'); };
	G.resume = function () { if (!G.paused) return; G.paused = false; g.last = performance.now(); g.resumeK = 0.3; emit('resume'); };
	// back to the menu, in a freshly shuffled town
	G.quit = function () {
		var m = g.mode === 'showroom' ? 'showroom' : 'menu';
		if (!g.built || (g.phase !== 'run' && g.phase !== 'intro' && g.phase !== 'over')) return;
		g.run = null; g.bot = null; g.tut = null; g.dir = null; g.win = g.finish = false; g.lvl = null; Ad.level = false; W.home = null; KC.Comedy.reset(); O.reset(); Pk.reset(); FX.reset(); Ad.reset(); Ad.gearOff(); world('harbor', true); PL.alive = false; PL.list.length = 0; g.flag.visible = false;
		G.stats.alive = false;
		W.reset(((Math.random() * 1e6) | 0) + 2);
		enterIdle(m, true);
	};

	/* ---------- frame ---------- */
	function update(dt) {
		var ts = 1, n = 0, k = kid(), s = PL.s, id, a = 1, p, v, running = g.phase === 'run' || g.phase === 'intro';
		g.t += dt; L.uTime.value = g.t;
		// the day moves on with the run: morning, golden afternoon from about 600 m, sunset glow from about 2600 m
		var td = g.opt.tod !== undefined ? +g.opt.tod : running || g.phase === 'over' ? KC.clamp((-s.z - 500) / 1500, 0, 1) + KC.clamp((-s.z - 2600) / 1600, 0, 1) : 0;
		if (Math.abs(td - g.tod) > 0.002 && !Ad.away) { g.tod = td; W.setTime(td, g.lights, TIER[g.quality].post); }
		if (g.phase === 'intro') {
			g.introT += dt; g.run.update(PL.s.z, 0, 5);
			if (g.introT > 0.3) { g.phase = 'run'; k.play('run'); PL.anim = 'run'; }
		}
		if (g.phase === 'run') {
			if (g.tut && g.tut.i < 4) ts = tutorial(dt);
			g.resumeK = Math.min(1, g.resumeK + dt * 1.4); ts *= g.resumeK;
			g.acc += dt * ts;
			while (g.acc >= H && n < 12 && g.phase === 'run') { simStep(); g.acc -= H; n++; }
			if (n >= 12) g.acc = 0;
			a = g.acc / H;
		}
		if (g.phase === 'over') over(dt);
		else if (running) {
			PL.render(g.phase === 'run' ? a : 1, dt * ts, g.t);
			g.turn = KC.damp(g.turn, 0, 9, dt); k.root.rotation.y = g.turn;
			catRun(dt);
			Ad.gear(dt * ts, g.t, s, k.root, PL.rx, PL.ry, PL.rz); Ad.helperStep(dt * ts, g.t, s, PL.rz, g.run, onCoin);
			v = PL.v; p = PL.list.length ? PL.list[PL.list.length - 1] : null;
			focus.x = PL.rx; focus.y = PL.ry; focus.z = PL.rz; focus.floor = s.ground ? PL.ry : s.floor; focus.k = KC.clamp((v - 9) / 11, 0, 1); focus.boost = PL.left.boost > 0; focus.fly = PL.fly; focus.size = Ad.size; focus.air = s.mod === 'air';
			fxs.shield = PL.left.shield > 0 ? (PL.left.shield < 2 ? 2 : 1) : PL.rescue > 0 || (g.lvl && s.mod === 'air') ? 1 : 0; fxs.fly = PL.fly;
			fxs.aura = p && p.id !== 'shield' && p.id !== 'flight' ? Pk.COLORS[p.id] : 0; fxs.blink = !!p && p.left < 2;
			g.fastT = Math.max(0, g.fastT - dt);
			fxs.lines = g.phase === 'run' ? KC.clamp((v - 13.5) / 7, 0, 1) * 0.45 + (focus.boost ? 0.5 : 0) + g.fastT * 0.4 : 0;
			// the fountains: jets of water along both sides of the street; the fireworks: a rocket every third of a second
			if (g.jetT > 0) { g.jetT -= dt; for (n = g.frame & 1; n < 6; n += 2) { p = g.jetZ - n * 9; if (p < focus.z + 5 && p > focus.z - 60) FX.jet((g.frame & 2) ? 4.3 : -4.3, p); } }
			if (g.fireT > 0) { g.fireT -= dt; g.fireN = (g.fireN || 0) + dt; if (g.fireN > 0.32) { g.fireN = 0; FX.fireworks(focus.x + (Math.random() - 0.5) * 14, 7 + Math.random() * 4, focus.z - 26 - Math.random() * 16, FIRE[(Math.random() * FIRE.length) | 0]); } }
			if (g.t - g.audT > 0.5 && KC.Audio && KC.Audio.setIntensity) { g.audT = g.t; KC.Audio.setIntensity(focus.k); }
		} else { idle(dt); fxs.shield = 0; fxs.aura = 0; fxs.fly = false; fxs.lines = 0; }
		for (id in g.kids) if (g.kids[id].root.visible || id === g.kidId) g.kids[id].update(dt * (running ? ts : 1));
		if (g.lvl) KC.Comedy.step(dt * (running ? ts : 1), g.t, PL.rz, PL.v); else KC.Comedy.wear((g.wear[g.kidId] || []).indexOf('hat_straw') >= 0 && k, dt, g.t);
		if (g.cat.root.visible) g.cat.update(dt);
		fxs.x = focus.x; fxs.y = focus.y; fxs.z = focus.z;
		g.lights.follow(focus.z);
		C.update(dt, g.t, focus);
		W.update(dt, g.t, focus.z, g.camera);
		O.update(focus.z); Ad.update(dt * ts, g.t, focus.z, g.camera, PL.v);
		Pk.render(g.t, g.run, focus.z);
		FX.update(dt, g.t, g.camera, g.renderer.domElement.height, fxs);
		g.blob.visible = !(TIER[g.quality].shadow && TIER[g.quality].heroShadow !== false) && !!k && k.root.visible;
		if (g.blob.visible) { g.blob.position.set(k.root.position.x, (running ? focus.floor : k.root.position.y) + 0.03, k.root.position.z); g.blob.scale.setScalar(KC.clamp(1 - (k.root.position.y - g.blob.position.y) * 0.12, 0.4, 1)); }
		render();
	}
	// draws everything once, also what is hidden for now: a shader's first use stalls the picture
	function warm() {
		var hid = [], post = TIER[g.quality].post && g.post.scene;
		g.scene.traverse(function (o) { if (!o.visible) { hid.push([o, o.frustumCulled]); o.visible = true; o.frustumCulled = false; } });
		try {
			if (post) g.renderer.setRenderTarget(post);   // shaders are keyed by where they draw
			g.renderer.compile(g.scene, g.camera); render();
			if (post) g.post.render(g.scene, g.camera, sunUv, 1);   // the sun's rays, first seen late in a run
		} catch (e) { console.warn('KC.Game: warm-up', e); }
		hid.forEach(function (h) { h[0].visible = false; h[0].frustumCulled = h[1]; });
	}
	// one frame: the water's mirror image, then the scene (through the post chain on high and medium)
	function render() {
		var t = TIER[g.quality], r = g.renderer;
		r.info.reset(); g.frame = (g.frame || 0) + 1;
		if (t.refl && !Ad.away && g.refl.rt && (t.refl === 1 || (g.frame & 1))) { W.mirror(true); g.refl.render(g.scene, g.camera); W.mirror(false); }
		if (t.post && g.post.scene) {
			// god-rays only when the camera looks toward the sun: its place on screen, and how squarely we face it
			var face = g.camera.getWorldDirection(camV).dot(L.SUN);
			if (face > 0.05) { sunV.copy(g.camera.position).addScaledVector(L.SUN, 400).project(g.camera); sunUv.set(sunV.x * 0.5 + 0.5, sunV.y * 0.5 + 0.5); }
			g.post.render(g.scene, g.camera, sunUv, KC.clamp((face - 0.05) / 0.4, 0, 1));
		} else { r.setRenderTarget(null); r.render(g.scene, g.camera); }
	}
	function frame(now) {
		var dt = (now - g.last) / 1000, live = g.phase === 'run' || g.phase === 'intro', step = 1000 / (live ? 60 : 30);
		g.raf = requestAnimationFrame(frame);
		// at most 60 pictures a second in a run and 30 on the menus, whatever the screen can do: every extra one is only heat
		if (now < g.due - 2) return;
		g.due = KC.clamp(g.due, now - step, now) + step;
		g.last = now;
		if (g.lost || dt <= 0) return;
		if (G.paused) { if (g.dirty) { g.dirty = false; C.update(0, g.t, focus); render(); } return; }
		if (live) perf(dt);
		dt = Math.min(dt, 0.1);
		g.dirty = false;
		update(dt);
	}
	// numbers for tools/engine-test.html
	G.info = function () {
		var i = g.renderer.info, m = performance.memory;
		return {calls: i.render.calls, tris: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs ? i.programs.length : 0,
			passes: (TIER[g.quality].post && g.post ? g.post.passes + 1 : 1) + (TIER[g.quality].shadow ? 1 : 0) + (TIER[g.quality].refl ? 1 : 0), quality: g.quality, dpr: g.dpr, frameMs: g.ft, heapMB: m ? m.usedJSHeapSize / 1048576 : 0, phase: g.phase, seed: g.seed, chunks: g.run ? g.run.chunks.length : 0};
	};
	G.dispose = function () {
		var id, k;
		if (!g.ready) return;
		cancelAnimationFrame(g.raf); In.detach();
		g.listeners.forEach(function (l) { l[0].removeEventListener(l[1], l[2], l[3]); }); g.listeners.length = 0;
		if (g.ro) g.ro.disconnect();
		if (g.cat) { if (g.cat.root.parent) g.cat.root.parent.remove(g.cat.root); g.cat.dispose(); }
		for (id in g.kids) { g.scene.remove(g.kids[id].root); g.kids[id].dispose(); }
		Ad.dispose(); O.dispose(); Pk.dispose(); W.dispose(); FX.dispose();
		if (g.mats) L.disposeMaterials(g.mats);
		if (g.post) g.post.dispose();
		if (g.refl) g.refl.dispose();
		g.post = g.refl = null;
		if (g.blob) g.blob.geometry.dispose();
		if (g.env) g.env.dispose();
		if (g.lights) g.lights.sun.shadow.dispose();
		if (g.renderer) { g.renderer.dispose(); if (g.renderer.domElement.parentNode) g.renderer.domElement.parentNode.removeChild(g.renderer.domElement); }
		g.built = false; g.ready = null; g.kids = {}; g.cat = null; g.run = null; g.phase = 'boot'; g.env = null;
	};
})();
