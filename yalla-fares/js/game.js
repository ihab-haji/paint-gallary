/* The game itself: one Fares, one frame loop, one thing at a time.
   Every activity is a Flow (logic.js): timed steps driven by update(dt), cancellable at any moment, so no timer can fire late. */
(function () {
	'use strict';
	const YF = window.YF = window.YF || {}, T = window.THREE, A = YF.Audio, I = YF.CH_I;
	const {Flow, Tummy, Recent, Outfit} = YF, KEY = 'yalla-fares';
	const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = (k) => k * k * (3 - 2 * k), out3 = (k) => 1 - (1 - k) ** 3, rnd = (a, b) => a + Math.random() * (b - a);
	const V = (x, y, z) => new T.Vector3(x, y, z), v1 = V(), v2 = V(), v3 = V(), M = V(), q1 = new T.Quaternion();
	const HOLD = V(-0.075, 0.665, 0.235), BOWL = V(0.05, 0.63, 0.21), LAND = 0.514; // LAND: the middle of the lips in face UV
	const FX = { // small pictures in the air; never on the face
		steam: ['bubble', ['#ffffff'], [0, 0.35, 0], -0.05, 0.014], notes: ['note', ['#e8662e', '#1f8a78', '#f5b52e'], [0, 0.5, 0], -0.2, 0.02], snow: ['star', ['#dff3ff', '#ffffff'], [0, 0.35, 0], -0.5, 0.013], sun: ['star', ['#ffc93c', '#ffe08a'], [0, 0.6, 0], -0.5, 0.02], star: ['star', ['#ffd75a'], [0, 0.6, 0], -0.6, 0.02], bubbles: ['bubble', ['#ffd9e6', '#d9f1ff', '#ffffff'], [0, 0.45, 0], 0.05, 0.02], hop: ['chunk', ['#ef7b22', '#7fae45'], [0, 1.1, 0], -2.6, 0.012], seeds: ['chunk', ['#2a1512', '#ee4a4e'], [0, 1.2, 0], -2.6, 0.009], hearts: ['heart', ['#e5484d', '#ff8b94'], [0, 0.5, 0], -0.15, 0.018], leaves: ['leaf', ['#7fae45', '#5d8f34', '#a8bd84'], [0, 0.6, 0], -0.7, 0.024], drops: ['drop', ['#7cc4e8', '#a9dcf3'], [0, 0.7, 0], -2.0, 0.012], clouds: ['bubble', ['#ffffff'], [0, 0.4, 0], -0.05, 0.03], zzz: ['zed', ['#6fa9cf', '#8fbfe0'], [0.06, 0.28, 0], -0.02, 0.02], confetti: ['chunk', ['#e8662e', '#f5b52e', '#9cc4b3', '#5fa9cf', '#e5484d'], [0, 1.5, 0], -2.2, 0.013]
	};

	class Game {
		constructor(canvas, ui) {
			this.canvas = canvas; this.ui = ui; this.off = [];
			let raw = null; try { raw = localStorage.getItem(KEY); } catch (e) { /* private window: nothing is remembered */ }
			this.save = YF.migrate(raw);
			this.flow = new Flow(); this.full = 0; this.last = null; this.queue = null; this.food = null; this.drag = null; this.cloth = null; this.recent = {}; this.mode = 'feed';
			this.t = 0; this.idleFor = 0; this.idleNext = 7; this.close = 0; this.hatFlow = 0; this.running = false; this.busyFor = 1; this.stats = {bites: 0, done: 0, frames: 0};
		}
		async load() {
			const touch = matchMedia('(pointer: coarse)').matches;
			this.room = new YF.Room(this.canvas, this.tierName(touch)); this.touch = touch; this.room.calm = this.save.calm || matchMedia('(prefers-reduced-motion: reduce)').matches;
			this.f = await YF.loadFares(); this.room.scene.add(this.f.root); this.f.still = this.room.calm;
			this.f.onCue = (c) => this.cue(c);
			this.tailor = new YF.Tailor(this.f); this.outfit = new Outfit(YF.ITEMS); this.outfit.load(this.save.outfit); this.dressUp(true);
			A.volume({music: this.save.music, sfx: this.save.sfx, muted: this.save.muted});
			this.faceV = this.lowerFace();
			const on = (t, e, fn, o) => { t.addEventListener(e, fn, o); this.off.push(() => t.removeEventListener(e, fn, o)); };
			on(document, 'visibilitychange', () => (document.hidden ? this.pause() : this.resume())); on(window, 'pagehide', () => this.pause()); on(window, 'pageshow', () => this.resume());
			on(this.canvas, 'webglcontextlost', (e) => { e.preventDefault(); this.room.lost = true; this.stopHands(); }); on(this.canvas, 'webglcontextrestored', () => { this.room.lost = false; this.room.light(); this.room.tier(this.room.tierName); });
			const c = this.canvas; on(c, 'pointerdown', (e) => this.down(e)); on(c, 'pointermove', (e) => this.moved(e)); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) on(c, n, (e) => this.up(e, n !== 'pointerup'));
			this.running = true; this.prev = 0; this.raf = requestAnimationFrame((t) => this.tick(t));
		}
		tierName(touch) { const g = this.save.gfx; return g === 'auto' ? (touch ? 'mid' : 'high') : g; }
		store() { try { localStorage.setItem(KEY, JSON.stringify(this.save)); } catch (e) { /* nothing to do */ } }
		learn(kind, id) { const first = !this.save[kind][id]; this.save[kind][id] = Math.min(999, (this.save[kind][id] || 0) + 1); this.store(); if (kind === 'album') this.ui.found(id, first); return first; }
		react(id, list) { return (this.recent[id] || (this.recent[id] = new Recent(2))).pick(list); }

		/* ---------- the one frame loop. 60 pictures a second while something happens, 30 when he only breathes ---------- */
		tick(now) {
			if (!this.running) return;
			this.raf = requestAnimationFrame((t) => this.tick(t));
			const active = this.busyFor > 0 || this.flow.busy || this.f.act || this.drag || this.cloth, step = active ? 1000 / 61 : 1000 / 31;
			if (now - this.prev < step - 2) return;
			const raw = now - this.prev; this.prev = now; const dt = Math.min(0.05, raw / 1000);
			this.step(dt); this.room.render(); this.stats.frames++; this.pace(raw, step); this.ui.frame(dt, active);
		}
		pace(raw, step) { // sharpness follows the device: down quickly, up slowly, so it never flickers between two values
			if (raw > 250) return; const s = this.slow || (this.slow = {bad: 0, good: 0});
			if (raw > step * 1.45) { s.bad++; s.good = 0; } else { s.good++; if (s.good % 20 === 0) s.bad = Math.max(0, s.bad - 1); }
			if (s.bad > 24 && this.room.scale > 0.65) { this.room.scale -= 0.12; s.bad = 0; this.room.resize(); } else if (s.good > 1500 && this.room.scale < 1) { this.room.scale = Math.min(1, this.room.scale + 0.06); s.good = 0; this.room.resize(); }
		}
		step(dt) {
			this.t += dt; this.busyFor = Math.max(0, this.busyFor - dt);
			const f = this.f; f.mouth(M);
			this.flow.update(dt);
			const dancing = f.doing === 'Dance'; this.full = Tummy.rest(this.full, dt, dancing); f.wantFull = this.full;
			if (this.drag) this.dragged(dt); if (this.cloth) this.wiping(dt);
			this.idle(dt);
			const w = this.room.want; w.close = this.drag ? Math.max(this.close, 0.0) : this.close; w.hat = Math.max(this.tailor.tall || 0, (this.surprise && this.surprise.tall) || 0); w.jump = f.doing === 'Jump' ? 1 : 0; w.work = this.surprise && this.surprise.work ? 1 : 0;
			f.update(dt); if (this.surprise && this.surprise.tick) this.surprise.tick(dt);
			if (this.held) this.carry(); this.room.update(dt, f);
		}
		pause() { if (!this.running) return; if (this.surprise && this.surprise.sleep) this.surprise.sleep(); this.running = false; cancelAnimationFrame(this.raf); this.stopHands(); A.pause(); }
		resume() { if (this.running || !this.f || document.hidden) return; this.running = true; this.prev = performance.now(); A.resume(); this.raf = requestAnimationFrame((t) => this.tick(t)); }
		stopHands() { if (this.drag) this.dragEnd(true); if (this.cloth) this.clothUp(); }
		dispose() { this.running = false; cancelAnimationFrame(this.raf); this.flow.cancel(); this.off.forEach((fn) => fn()); this.off = []; A.dispose(); this.f.dispose(); this.room.dispose(); }
		wake() { this.idleFor = 0; this.busyFor = 1.2; }

		/* ---------- acting ---------- */
		cue(c) {
			const f = this.f, room = this.room, live = this.tailor;
			if (c === 'crunch') A.sfx('chew', {texture: 'crunchy', side: Math.random() < 0.5});
			else if (c === 'fizz') { A.sfx('blow'); room.burst('bubble', {n: 8, at: v1.copy(M).setZ(M.z + 0.05), vel: [0, 0.35, 0.1], g: 0.02, size: 0.007, life: 1.1, colors: ['#ffffff', '#d9d4ff'], spread: 0.03}); }
			else if (c === 'sticky') A.sfx('bite', {texture: 'sticky'}); else if (c === 'babble') A.sfx('chew', {texture: 'soft'}); else if (c === 'sniff') A.sfx('blow');
			else if (c === 'spot') { A.sfx('wow'); if (this.onSpot) this.onSpot(); }
			else if (c === 'hatslip') { this.slip('hat', 1); A.sfx('whoosh'); } else if (c === 'hatset') { this.slip('hat', 0); A.sfx('tap'); live.kick = 0.5; }
			else if (c === 'glassup') { this.slip('face', 0); A.sfx('tap'); }
			else if (c === 'blow') { A.sfx('blow'); live.kick = Math.max(live.kick, this.outfit.on.hand === 'pinwheel' ? 1 : 0); }
			else if (c === 'squeak') A.sfx('squeak', {side: 1}); else if (A.SFX[c]) A.sfx(c);
		}
		slip(slot, v) { const id = this.outfit.on[slot]; if (!id) return; for (const p of this.tailor.get(id).parts) this.slipTo = {...this.slipTo, [slot]: [p, v]}; }
		slips(dt) { for (const k in this.slipTo || {}) { const [p, v] = this.slipTo[k], u = p.userData; u.slip = (u.slip || 0) + (v - (u.slip || 0)) * (1 - Math.exp(-(v ? 9 : 16) * dt)); } }
		perform(name, o) { // any act or clip, as something he does on its own
			o = o || {}; this.wake(); if (this.food) return false;
			if (YF.ACTS[name] === undefined && !this.f.clips[name]) throw Error('Unknown act ' + name);
			let done = false; const f = this.f;
			this.close = o.close || 0;
			this.flow.run([{s: 'perform', d: 0, on: () => f.do(name, {speed: o.speed, done: () => { done = true; }}), until: () => done}, {s: 'recover', d: 0.12, on: () => { this.close = 0; if (o.after) o.after(); }}], () => { f.stop(); this.close = 0; });
			if (name === 'Jump') { A.sfx('boing'); this.tailor.kick = 0.6; } if (name === 'Laugh') A.sfx('giggle'); if (name === 'Sneeze') { A.sfx('sneeze'); this.sneeze(); } if (name === 'Shiver') A.sfx('shiver'); if (name === 'Surprise') A.sfx('wow'); if (name === 'Walk' || name === 'Run') this.steps(name);
			return true;
		}
		sneeze() { const b = this.outfit.on.neck; if (b === 'bow' || b === 'checkbow') this.later(0.5, () => { for (const p of this.tailor.get(b).parts) p.userData.spin = 1; A.sfx('whoosh'); }); this.later(0.5, () => { this.tailor.kick = 0.7; if (this.outfit.on.face) this.slip('face', 1); }); if (this.outfit.on.face) this.after = 'push'; }
		steps(name) { const duck = this.outfit.on.shoes === 'ducks', d = this.f.clips[name].dur / 2; for (let i = 0; i < 2; i++) this.later(d * (i + 0.5), () => A.sfx(duck && i % 2 === 0 ? 'squeak' : 'step', {side: i % 2})); }
		later(sec, fn) { (this.soon || (this.soon = [])).push({t: this.t + sec, fn, id: this.flow.id}); } // only fires while the same activity is still going on
		idle(dt) {
			this.slips(dt);
			if (this.soon) for (let i = this.soon.length - 1; i >= 0; i--) { const s = this.soon[i]; if (s.id !== this.flow.id) this.soon.splice(i, 1); else if (this.t >= s.t) { this.soon.splice(i, 1); s.fn(); } }
			const free = !this.flow.busy && !this.drag && !this.cloth && !this.surprise;
			if (!free) { this.idleFor = 0; return; }
			if (this.after) { const a = this.after; this.after = null; this.perform(a); return; }
			if (this.queue) { const q = this.queue; this.queue = null; this.serve(q.id, q.from); return; }
			this.idleFor += dt;
			if (!this.pointer) this.f.look(Math.sin(this.t * 0.6) * Math.sin(this.t * 0.23) * 0.35, Math.sin(this.t * 0.37) * 0.12, 3);
			if (this.idleFor > this.idleNext && !this.room.calm && this.mode !== 'clean') { this.idleFor = 0; this.idleNext = rnd(9, 15); const o = this.outfit.on, list = ['tiptoe', 'think', 'nod', 'Yum']; if (o.hat) list.push('hat', 'slip'); if (o.face) list.push('push'); if (this.full > 0.45) list.push('pat'); if (o.face && Math.random() < 0.5) this.slip('face', 1); this.perform(this.react('idle', list)); this.busyFor = 0; }
			if (this.mode === 'clean' && !this.f.stains.total) this.ui.cleanDone();
		}
		fx(name, at, n) { const [shape, colors, vel, g, size] = FX[name]; this.room.burst(shape, {n: n || 14, at: at || v1.set(0, 1.0, -0.02), vel, g, size, life: 1.9, colors, spread: 0.16, push: 0.32}); }

		/* ---------- food in his hands ---------- */
		take(id, from) { // makes the food and puts it in the air at "from"
			this.dropFood(); const g = this.food = YF.makeFood(id); g.position.copy(from || v1.set(0.5, 0.5, 0.2)); g.userData.grow = 0; this.room.scene.add(g); return g;
		}
		dropFood() { if (this.food) { YF.freeFood(this.food); this.food = null; } if (this.spoon) { YF.freeFood(this.spoon); this.spoon = null; } this.f.reach('L', null); this.f.reach('R', null); this.held = null; }
		carry() { // hands follow what they hold, not the other way round, so food can meet the mouth exactly
			const {g, side} = this.held, s = g.scale.x, u = g.userData;
			v1.copy(g.position); if (u.fill) v1.add(v2.set(0.028, -0.036, -0.012)); else if (u.cup) v1.add(v2.set(-0.034, -0.012, -0.006)); else v1.add(v2.set(-0.012, -s * 0.72, -0.016));
			this.f.reach(side, v1, 0, 22);
		}
		serve(id, from) {
			this.wake(); const food = YF.FOOD[id]; if (!food) throw Error('Unknown food ' + id);
			if (this.surprise && !this.surprise.feeds) return false;
			if (this.flow.busy && this.food) { this.queue = {id, from: from && from.clone()}; this.hurry = true; return false; } // he finishes his mouthful first
			this.flow.cancel(); this.f.stop();
			if (Tummy.full(this.full)) { this.later0 = id; return this.refuse(id, from); }
			const g = this.take(id, from), start = g.position.clone();
			this.flow.run([{s: 'reach', d: 0.36, on: () => { this.held = {g, side: g.userData.fill ? 'L' : 'R'}; A.sfx('pick'); }, tick: (k) => { const e = out3(k); g.position.lerpVectors(start, g.userData.fill ? BOWL : HOLD, e); g.position.y += Math.sin(k * Math.PI) * 0.08; this.grow(g, k); this.lookAt(g.position, 14); }}, ...this.meal(g)], () => this.clear());
			return true;
		}
		grow(g, k) { g.scale.setScalar(g.userData.food.size * (0.35 + 0.65 * out3(Math.min(1, k * 1.6)))); }
		clear() { const f = this.f; this.dropFood(); f.ext.fill(0); f.eatLock = 0; f.leanWant.set(0, 0, 0); f.stop(); this.close = 0; this.hurry = false; }
		meal(g) { const u = g.userData; return [...(u.liquid ? this.sips(g) : u.fill ? this.spoons(g) : this.bites(g)), ...this.finish(g)]; }
		lookAt(p, speed) { const h = this.f.node('Head').getWorldPosition(v3); this.f.look((p.x - h.x) * 3.4, (h.y + 0.01 - p.y) * 3.2, speed); }
		chew(food, i, n) { // 2 to 5 alternating chews, lips closed
			const f = this.f, x = f.ext; let was = -1;
			return {s: 'chew', d: () => n * food.chewTime * 2 * (this.hurry ? 0.45 : 1), tick: (k) => {
				const p = k * n, side = Math.floor(p * 2) % 2, w = Math.sin(p * TAU2) * Math.min(1, (1 - k) * 5); x[I.Chew] = w * 0.72; x[I.JawOpen] = 0.05 * Math.abs(Math.cos(p * TAU2)) * (1 - k); x[I.CheekPuff] = 0.42 * (1 - k * 0.7); x[I.Pucker] = 0.12; x[I.Smile] = 0.25; x[I.BrowUp] = 0.12 + 0.12 * Math.abs(w); f.leanWant.set(0, 0, w * 0.018);
				const q = Math.floor(p * 2); if (q !== was && k < 0.98) { was = q; A.sfx('chew', {texture: food.texture, side}); }
			}, off: () => { x[I.Chew] = x[I.JawOpen] = x[I.CheekPuff] = x[I.Pucker] = 0; f.leanWant.set(0, 0, 0); }};
		}
		bites(g) {
			const f = this.f, u = g.userData, food = u.food, x = f.ext, from = V(), to = V(), out = [], wide = clamp(0.5 + food.size * 7, 0.6, 0.9);
			const contact = (i) => { const s = u.spots[i]; return to.copy(M).add(v2.set(0, 0, 0.022)).sub(v1.set(s.x, s.y, s.z * 0.4).applyEuler(u.main.rotation).multiplyScalar(food.size)); };
			for (let i = 0; i < food.bites; i++) {
				out.push({s: 'anticipate', d: () => (i ? 0.2 : 0.27), on: () => { from.copy(g.position); this.close = 1; f.eatLock = 1; }, tick: (k) => { const e = ease(k); contact(i); to.z += 0.035 * (1 - e); g.position.lerpVectors(from, to, e); this.grow(g, 1); x[I.JawOpen] = wide * out3(k); x[I.Smile] = 0; x[I.BrowUp] = 0.4 * e; f.leanWant.set(0.05 * e, 0, 0); f.look(0, 0.7, 16); }});
				out.push({s: 'bite', d: 0.09, tick: (k) => { g.position.copy(contact(i)); x[I.JawOpen] = wide * (1 - 0.5 * k); }, off: () => this.contact(g, i)});
				out.push({s: 'bite', d: 0.12, on: () => from.copy(g.position), tick: (k) => { x[I.JawOpen] = wide * 0.5 * (1 - k); if (this.food === g) g.position.lerpVectors(from, v1.set(-0.06, M.y - (u.low || 0.135), 0.225), ease(k)); if (u.gone) g.scale.setScalar(Math.max(1e-4, food.size * (1 - k))); f.look(0, 0.35, 8); }});
				if (food.chews) out.push(this.chew(food, i, i < food.bites - 1 ? Math.min(2, food.chews) : food.chews));
			}
			return out;
		}
		contact(g, i) { // everything a mouthful causes, exactly once
			const u = g.userData, food = u.food; YF.bite(g); this.stats.bites++;
			A.sfx('bite', {texture: food.texture}); if (food.crumb) this.crumbs(food, u.left ? 7 : 4);
			if (food.temp === 'warm' && !i) this.room.burst('bubble', {n: 4, at: v1.copy(M).add(v2.set(-0.05, -0.02, 0.06)), vel: [0, 0.16, 0], g: 0.02, size: 0.009, life: 1, spread: 0.02});
			if (food.texture === 'juicy') this.room.burst('drop', {n: 4, at: v1.copy(M).setZ(M.z + 0.03), vel: [0, 0.4, 0.3], size: 0.005, life: 0.7, colors: [(YF.STAINS[food.stain] || ['#ffe9a0'])[0]], push: 0.35});
			if (i < 2 || !u.left) this.mess(food, i); this.full = Tummy.eat(this.full, 1);
			if (!u.left && u.main) u.gone = true; if (this.onBite) this.onBite(food, u.left);
		}
		crumbs(food, n) { this.room.burst('chunk', {n, at: v1.copy(M).add(v2.set(0, -0.015, 0.03)), vel: [0, 0.35, 0.22], push: 0.3, size: 0.0045, life: 1.6, colors: [YF.CRUMBS[food.crumb], YF.CRUMBS[food.crumb]]}); }
		sips(g) {
			const f = this.f, u = g.userData, food = u.food, x = f.ext, from = V(), out = [], rim = V(), up = V(), lv = u.liquid.material.userData.u.uLevel.value;
			const tilt = (a) => { g.rotation.set(-a, 0, 0); up.set(0, 1, 0).applyQuaternion(q1.copy(g.quaternion).invert()); lv.set(up.x, up.y, up.z, u.level * up.y); };
			const at = (a) => { tilt(a); return rim.set(0, 0.78, -0.57).multiplyScalar(food.size).applyQuaternion(g.quaternion).negate().add(M).add(v2.set(0, 0.002, 0.006)); };
			const top = u.level, end = -0.76;
			for (let i = 0; i < food.bites; i++) {
				const a0 = 0.5 + 0.32 * i, l0 = top + (end - top) * i / food.bites, l1 = top + (end - top) * (i + 1) / food.bites; let gulp = 0;
				out.push({s: 'anticipate', d: i ? 0.22 : 0.32, on: () => { from.copy(g.position); this.close = 1; f.eatLock = 1; }, tick: (k) => { const e = ease(k); v3.copy(at(a0 * 0.4 * e)); g.position.lerpVectors(from, v3, e); this.grow(g, 1); x[I.JawOpen] = 0.18 * e; x[I.Pucker] = 0.55 * e; f.look(0, 0.75, 14); }});
				out.push({s: 'sip', d: 0.62, on: () => { gulp = 0; A.sfx('slurp'); }, tick: (k) => { u.level = l0 + (l1 - l0) * ease(k); g.position.copy(at(a0 * (0.4 + 0.6 * Math.sin(Math.min(1, k * 1.5) * 1.57)))); x[I.JawOpen] = 0.14; x[I.Pucker] = 0.62; x[I.CheekPuff] = 0.16 * Math.abs(Math.sin(k * 9)); f.leanWant.set(-0.05 * k, 0, 0); if (!gulp && k > 0.35) { gulp = 1; this.stats.bites++; u.left--; this.mess(food, i); this.full = Tummy.eat(this.full, 0.7); if (this.onBite) this.onBite(food, u.left); } }});
				out.push({s: 'swallow', d: 0.26, on: () => { from.copy(g.position); A.sfx('swallow'); }, tick: (k) => { const e = ease(k); tilt(a0 * (1 - e)); g.position.lerpVectors(from, v1.set(-0.055, M.y - 0.15, 0.22), e); x[I.JawOpen] = 0; x[I.Pucker] = 0.5 * (1 - k); x[I.CheekPuff] = 0.2 * (1 - k); f.leanWant.set(0.02 * Math.sin(k * 3.1), 0, 0); }});
			}
			return out;
		}
		spoons(g) {
			const f = this.f, u = g.userData, food = u.food, x = f.ext, from = V(), out = []; const aim = q1.clone().setFromUnitVectors(V(0, 0, 1), V(-0.8, -0.32, 0.5).normalize());
			const warm = food.temp === 'warm';
			out.push({s: 'reach', d: 0.24, on: () => { const s = this.spoon = u.spoon; u.portion.visible = false; s.getWorldPosition(from); this.room.scene.add(s); s.scale.setScalar(food.size); s.position.copy(from); }, tick: (k) => { this.spoon.quaternion.slerp(aim, 0.3); this.hold2(); }});
			for (let i = 0; i < food.bites; i++) {
				out.push({s: 'reach', d: 0.3, on: () => { from.copy(this.spoon.position); this.close = 1; f.eatLock = 1; }, tick: (k) => { this.spoon.position.lerpVectors(from, v1.copy(g.position).add(v2.set(0, 0.022, 0.006)), ease(k)); this.spoon.quaternion.slerp(aim, 0.3); this.hold2(); f.look(0.2, 0.9, 12); }, off: () => { u.portion.visible = true; A.sfx('cup'); YF.bite(g); }});
				if (warm && !i) out.push({s: 'anticipate', d: 0.75, on: () => { from.copy(this.spoon.position); A.sfx('blow'); this.room.burst('bubble', {n: 6, at: v1.copy(M).add(v2.set(0, 0, 0.1)), vel: [0, 0.2, 0.25], g: 0.03, size: 0.009, life: 1.1, spread: 0.02}); }, tick: (k) => { this.spoon.position.lerpVectors(from, v1.copy(M).add(v2.set(0, -0.035, 0.075)), ease(Math.min(1, k * 2.4))); this.hold2(); x[I.Pucker] = 0.9 * Math.sin(Math.min(1, k * 1.2) * 3.1); x[I.CheekPuff] = 0.7 * (1 - k); }, off: () => { x[I.Pucker] = x[I.CheekPuff] = 0; }});
				out.push({s: 'anticipate', d: 0.3, on: () => from.copy(this.spoon.position), tick: (k) => { this.spoon.position.lerpVectors(from, v1.copy(M).add(v2.set(0, -0.004, 0.012)), ease(k)); this.hold2(); x[I.JawOpen] = 0.6 * out3(k); x[I.BrowUp] = 0.3 * k; f.look(0, 0.6, 14); }, off: () => { u.portion.visible = false; this.stats.bites++; A.sfx(food.texture === 'liquid' ? 'slurp' : 'bite', {texture: food.texture}); this.mess(food, i); if (food.crumb) this.crumbs(food, 3); this.full = Tummy.eat(this.full, 1); if (this.onBite) this.onBite(food, u.left); }});
				out.push({s: 'bite', d: 0.16, on: () => from.copy(this.spoon.position), tick: (k) => { this.spoon.position.lerpVectors(from, v1.copy(M).add(v2.set(-0.035, -0.1, 0.1)), ease(k)); this.hold2(); x[I.JawOpen] = 0.6 * (1 - k); }});
				if (food.chews) out.push(this.chew(food, i, i < food.bites - 1 ? Math.min(2, food.chews) : food.chews));
				else out.push({s: 'swallow', d: 0.25, on: () => A.sfx('swallow'), tick: (k) => { x[I.Pucker] = 0.35 * (1 - k); this.hold2(); }});
			}
			out.push({s: 'swallow', d: 0.2, tick: (k) => { g.scale.setScalar(food.size * (1 - 0.98 * k)); this.spoon.scale.setScalar(food.size * (1 - 0.98 * k)); }});
			return out;
		}
		hold2() { const s = this.spoon; v1.set(0, 0.16, 1.15).multiplyScalar(s.scale.x).applyQuaternion(s.quaternion).add(s.position); this.f.reach('R', v1, 0, 22); }
		finish(g) {
			const f = this.f, food = g.userData.food, x = f.ext, act = this.react(food.id, food.react); let done = false;
			return [{s: 'swallow', d: 0.3, on: () => { if (food.texture !== 'liquid') A.sfx('swallow'); }, tick: (k) => { x[I.Pucker] = 0.3 * Math.sin(k * 3.1); f.leanWant.set(0.035 * Math.sin(k * 3.1), 0, 0); if (g.userData.liquid) g.scale.setScalar(food.size * (1 - 0.98 * k)); }, off: () => { this.dropFood(); f.ext.fill(0); f.eatLock = 0; f.leanWant.set(0, 0, 0); f.look(0, 0); }},
				{s: 'react', d: 0.16},
				{s: 'react', d: 0, on: () => { this.hurry = false; const body = ['Dance', 'love', 'cold', 'sour'].includes(act); this.close = body ? (act === 'Dance' ? 0 : 0.55) : 0.85; f.do(act, {done: () => { done = true; }}); if (act === 'Laugh') A.sfx('giggle'); if (act === 'Yum') A.sfx('yum'); if (act === 'Dance') A.mood('dance'); }, until: () => done || (this.queue && f.act && f.act.t > 0.7)},
				{s: 'recover', d: 0.1, on: () => { f.stop(); this.close = 0; if (act === 'Dance') A.mood(this.music()); this.ate(food); }}];
		}
		ate(food) {
			this.stats.done++; this.learn('foods', food.id); this.ui.ate(food);
			const c = YF.combo(YF.COMBOS, this.last, food.id, Object.values(this.outfit.on)); this.last = food.id;
			if (this.onAte) { this.onAte(food); return; }
			if (this.queue) return;
			if (!this.after0 && YF.foodSurprise) this.after0 = YF.foodSurprise(this, food);
			if (c && c.act === 'shared') this.after0 = 'moustache'; else if (c) { this.combo(c); return; }
			if (this.after0) { const s = this.after0; this.after0 = null; if (YF.startSurprise) { YF.startSurprise(this, s); return; } }
			if (Tummy.full(this.full)) this.perform('pat', {after: () => this.ui.say('full')}); else if (this.full > 0.6 && Math.random() < 0.4) this.perform('pat');
		}
		combo(c) { let done = false; const f = this.f; A.sfx('surprise'); this.flow.run([{s: 'perform', d: 0, on: () => { this.fx(c.fx, null, 20); this.tailor.kick = 0.8; f.do(c.act, {done: () => { done = true; }}); }, until: () => done}, {s: 'recover', d: 0.1, on: () => this.learn('album', c.id)}], () => f.stop()); }
		refuse(id, from) { // full: a cheerful "keep it for later", the food goes on the tray
			const g = this.take(id, from), start = g.position.clone(), mid = V(-0.1, 0.62, 0.24), top = V(); this.held = null;
			this.flow.run([{s: 'reach', d: 0.4, tick: (k) => { g.position.lerpVectors(start, mid, out3(k)); this.grow(g, k); this.lookAt(g.position, 12); }}, {s: 'perform', d: 1.2, on: () => { this.f.do('nope'); this.ui.say('later'); A.sfx('again'); }}, {s: 'perform', d: 0.6, on: () => { this.held = {g, side: 'L'}; }, tick: (k) => { top.copy(this.room.trayTop); top.y += this.sit(g); g.position.lerpVectors(mid, top, ease(k)); g.position.y += Math.sin(k * 3.14) * 0.1; this.lookAt(g.position, 10); if (k > 0.6) { this.held = null; this.f.reach('L', null); } }, off: () => A.sfx('cup')}, {s: 'perform', d: 1.5, on: () => this.f.do('pat')}, {s: 'recover', d: 0.35, tick: (k) => g.scale.setScalar(Math.max(1e-4, g.userData.food.size * (1 - k))), off: () => this.dropFood()}], () => this.clear());
			return false;
		}
		sit(g) { if (g.userData.h === undefined) { const b = new T.Box3().setFromObject(g); g.userData.h = g.position.y - b.min.y; } return g.userData.h; }

		/* ---------- mess ---------- */
		mess(food, i) {
			const s = this.f.stains; if (food.crumb) for (let n = 0; n < 6; n++) s.blob(LAND + rnd(-0.11, 0.11), rnd(0.835, 0.9), rnd(0.005, 0.0095), YF.CRUMBS[food.crumb], 'crumb', 1);
			const st = YF.STAINS[food.stain]; if (!st || s.total > 420) return;
			const [color, sort, how, alpha] = st, d = this.side = i % 2 ? -(this.side || 1) : Math.random() < 0.5 ? -1 : 1;
			if (how === 'tongue') { this.f.skinU.uTongue.value.set(color); this.f.skinU.uTongueBy.value = 0.8; return; }
			if (how === 'lip') { const wob = Math.random() * 6; for (let n = 0; n <= 26; n++) { const t = n / 26 * 2 - 1; if (this.halfOnly && t * this.halfOnly < 0) continue; const a = Math.abs(t), lobe = 0.0205 * (1 - a * a * 0.72) * (0.86 + 0.14 * Math.cos(t * 9)) - 0.005 * Math.exp(-t * t * 90); s.blob(LAND + t * 0.098, 0.777 + 0.019 * a * a - 0.007 * Math.exp(-((a - 0.35) ** 2) * 14) + 0.001 * Math.sin(n * 1.7 + wob), lobe, color, sort, alpha); } return; }
			if (how === 'trail') { for (let n = 0; n < 11; n++) { const t = n / 10; s.blob(LAND + d * (0.112 + 0.016 * Math.sin(t * 4) + rnd(-0.004, 0.004)), 0.8 + 0.085 * t, 0.0165 - 0.006 * t + rnd(-0.003, 0.004), color, sort, alpha); } for (let n = 0; n < 9; n++) { const t = n / 8; s.blob(LAND + d * (0.165 + 0.06 * t), 0.765 - 0.026 * Math.sin(t * 2.4) + rnd(-0.004, 0.004), 0.013 * Math.sin(0.5 + t * 2.4) + 0.003, color, sort, alpha); } for (let n = 0; n < 4; n++) s.blob(LAND + d * rnd(0.09, 0.2), rnd(0.8, 0.88), rnd(0.004, 0.008), color, sort, alpha); return; }
			if (how === 'smear') { for (let n = 0; n < 12; n++) { const t = n / 11; s.blob(LAND + d * (0.07 + 0.085 * t), 0.843 - 0.034 * t + 0.008 * Math.sin(t * 6), 0.019 * (1 - 0.55 * t) + rnd(0, 0.004), color, sort, alpha); } return; }
			for (let n = 0; n < 7; n++) s.blob(LAND + rnd(-0.1, 0.1), rnd(0.84, 0.9), how === 'dots' ? rnd(0.005, 0.009) : rnd(0.008, 0.013), color, sort, alpha); // drops and dots
		}
		lowerFace() { // the points of the posed face a finger can touch while wiping
			const out = []; for (const m of this.f.node('Expression').children) { const u = m.geometry.attributes.uv; for (let i = 0; i < u.count; i += 2) if (u.getY(i) > 0.52) out.push([m, i, u.getX(i), u.getY(i)]); }
			return {list: out, pos: new Float32Array(out.length * 3), at: -1};
		}
		faceUV(x, y) { // screen point -> where on his (moving, smiling, chewing) face
			const F = this.faceV, c = this.f.cur, head = this.f.node('Head');
			if (F.at !== this.t) { F.at = this.t; const on = []; for (let k = 0; k < 15; k++) if (Math.abs(c[k]) > 0.01) on.push(k); F.list.forEach(([m, i], n) => { const P = m.geometry.attributes.position, D = m.geometry.morphAttributes.position; let a = P.getX(i), b = P.getY(i), z = P.getZ(i); for (const k of on) { a += D[k].getX(i) * c[k]; b += D[k].getY(i) * c[k]; z += D[k].getZ(i) * c[k]; } F.pos[n * 3] = a; F.pos[n * 3 + 1] = b; F.pos[n * 3 + 2] = z; }); }
			const o = v1.copy(this.room.cam.position), d = this.room.unproject(x, y, 0.13, v2).sub(o).normalize(); head.worldToLocal(o); d.transformDirection(q0.copy(head.matrixWorld).invert());
			let best = 9, n = -1; for (let i = 0; i < F.list.length; i++) { const a = F.pos[i * 3] - o.x, b = F.pos[i * 3 + 1] - o.y, z = F.pos[i * 3 + 2] - o.z, t = a * d.x + b * d.y + z * d.z, r = a * a + b * b + z * z - t * t; if (r < best) { best = r; n = i; } }
			return best < 0.012 * 0.012 ? {u: F.list[n][2], v: F.list[n][3], p: head.localToWorld(v3.set(F.pos[n * 3], F.pos[n * 3 + 1], F.pos[n * 3 + 2]))} : null;
		}
		/* tools: a napkin for crumbs, a wet sponge for sauce (it leaves drops), a towel for drops. A sponge also takes crumbs: nobody gets stuck */
		tool(id) { this.toolId = id; if (this.clothMesh) { YF.freeFood(this.clothMesh); this.clothMesh = null; } if (!id) return; const k = new YF.Kit(), g = new T.Group();
			if (id === 'sponge') { k.slab('#ffcf4d', [0, 0, 0.026], [0.062, 0.042, 0.022], 0.009, {k: 'crumb', r: 0.95, seg: 3}); k.slab('#5fb29d', [0, 0, 0.012], [0.064, 0.044, 0.009], 0.004, {k: 'crumb', r: 1}); }
			else { const c = id === 'towel' ? ['#8fc3de', '#ffffff', 'stripes'] : ['#fffaf0', '#f2d9b0', 'dots']; const p = new T.PlaneGeometry(0.078, 0.072, 16, 16); k.add(p, {c: c[0], f: c[1], k: c[2], r: 0.98, warp: (v) => { v.z = 0.02 + 0.011 * Math.sin(v.x * 95 + v.y * 40) + 0.006 * Math.sin(v.y * 130) - 6 * (v.x * v.x + v.y * v.y); }}); }
			g.add(k.mesh({double: true, scale: 8})); g.visible = false; this.room.scene.add(g); this.clothMesh = g; }
		clothDown(e) { this.cloth = {id: e.pointerId, x: e.clientX, y: e.clientY, px: e.clientX, py: e.clientY, d: 0}; this.wake(); if (!this.toolId) this.tool(this.best()); this.wipeAt(e.clientX, e.clientY); }
		best() { const s = this.f.stains.sum; return s[0] > 1 ? 'sponge' : s[1] > 1 ? 'napkin' : 'towel'; }
		wiping() { const c = this.cloth; this.busyFor = 0.6; if (c.auto) this.autoStep(); else if (c.x !== c.px || c.y !== c.py) { const d = Math.hypot(c.x - c.px, c.y - c.py), n = Math.min(24, Math.ceil(d / 7)); for (let i = 1; i <= n && this.cloth; i++) this.wipeAt(c.px + (c.x - c.px) * i / n, c.py + (c.y - c.py) * i / n); c.d += d; if (c.d > 60) { c.d = 0; A.sfx('wipe'); } c.px = c.x; c.py = c.y; } }
		wipeAt(x, y) {
			const h = this.faceUV(x, y), m = this.clothMesh, f = this.f, e = f.ext;
			if (m) { m.visible = true; if (h) m.position.copy(h.p); else this.room.unproject(x, y, 0.17, m.position); m.rotation.z = Math.sin((x + y) * 0.03) * 0.3; }
			if (!h) { e[I.BlinkL] = e[I.BlinkR] = 0; return 0; }
			f.look((h.u - LAND) * 2.6, (h.v - 0.62) * 1.6, 9); const near = h.v < 0.7; e[I.BlinkL] = near && h.u > 0.54 ? 0.95 : 0; e[I.BlinkR] = near && h.u < 0.49 ? 0.95 : 0; e[I.Pucker] = 0.22; e[I.Squint] = near ? 0.2 : 0.1;
			const s = f.stains, had = s.total; if (!had) return 0;
			const t = this.toolId, wet = t === 'sponge' && s.sum[0] > 0.5, gone = s.wipe(h.u, h.v, t === 'sponge' ? 0.046 : 0.04, t === 'sponge' ? [0, 1] : t === 'napkin' ? [1, 2] : [2, 1]);
			if (wet && gone > 0.6 && Math.random() < 0.3 && !this.cloth.auto) s.blob(h.u + rnd(-0.02, 0.02), Math.max(0.72, h.v + rnd(-0.01, 0.02)), 0.0075, '#e9f6fb', 'drop', 0.62);
			if (this.surprise && this.surprise.wiped) this.surprise.wiped(h, gone);
			if (had && !s.total) this.cleaned(); else if (gone > 0 && s.sum[0] < 1 && s.sum[2] > 1 && t === 'sponge') this.ui.hintTool('towel');
			return gone;
		}
		cleaned() { A.sfx('clean'); this.clothUp(); if (this.surprise) { if (this.surprise.clean) this.surprise.clean(); return; } if (this.toolId === 'napkin' && this.outfit.on.outer === 'abaya' && YF.once('pocket')) this.after0 = 'pocket'; this.room.burst('star', {n: 9, at: v1.set(0, 0.9, -0.02), vel: [0, 0.3, 0], g: -0.3, size: 0.013, life: 1.3, colors: ['#ffffff', '#bfeee2', '#ffe08a'], spread: 0.15}); this.close = 0.8; let done = false; this.flow.run([{s: 'react', d: 0, on: () => { this.close = 0.8; this.f.do('sweet', {done: () => { done = true; }}); }, until: () => done}, {s: 'recover', d: 0.1, on: () => { this.close = this.mode === 'clean' ? 0.9 : 0; const s = this.after0; this.after0 = null; if (s) YF.startSurprise(this, s); }}], () => this.f.stop()); }
		clothUp() { this.cloth = null; const e = this.f.ext; e[I.BlinkL] = e[I.BlinkR] = e[I.Pucker] = e[I.Squint] = 0; if (this.clothMesh) this.clothMesh.visible = false; this.f.look(0, 0); }
		autoClean() { // one tap: the cloth finds the spots by itself
			if (!this.f.stains.total || (this.flow.busy && this.food)) { if (!this.f.stains.total) this.perform('Clean', {close: 0.8}); return; }
			this.wake(); this.flow.cancel(); this.tool('sponge'); this.close = 1; this.cloth = {auto: true, k: 0, id: -1, d: 0};
		}
		autoStep() {
			const c = this.cloth, s = this.f.stains; c.k += 1; if (this.room.now.close < 0.75 && c.k < 60) return;
			let bu = 0, bv = 0, b = 0; for (const G of s.grid) for (let i = 0; i < G.length; i++) if (G[i] > 0.05) { const u = 0.2 + (i % 62 + 0.5) / 62 * 0.62, v = 0.54 + (Math.floor(i / 62) + 0.5) / 44 * 0.44, d = G[i] / (0.02 + Math.hypot(u - (c.u || 0.4), v - (c.v || 0.8))); if (d > b) { b = d; bu = u; bv = v; } }
			if (!b || c.k > 420) { s.clear(); this.cleaned(); return; }
			c.u = (c.u || 0.4) + (bu - (c.u || 0.4)) * 0.4; c.v = (c.v || 0.8) + (bv - (c.v || 0.8)) * 0.4;
			let best = 9, n = 0; const L = this.faceV.list; for (let i = 0; i < L.length; i++) { const d = (L[i][2] - c.u) ** 2 + (L[i][3] - c.v) ** 2; if (d < best) { best = d; n = i; } }
			this.faceUV(0, 0); const F = this.faceV.pos; this.room.project(this.f.node('Head').localToWorld(v1.set(F[n * 3], F[n * 3 + 1], F[n * 3 + 2])), v2); this.wipeAt(v2.x, v2.y); s.wipe(c.u, c.v, 0.045); if (c.k % 9 === 0) A.sfx('wipe'); if (this.cloth && !s.total) this.cleaned();
		}

		/* ---------- clothes ---------- */
		dressUp(quiet) { this.tailor.show(this.outfit.on, this.save.tint); this.save.outfit = {...this.outfit.on}; if (!quiet) this.store(); }
		wear(id) {
			this.wake(); if (this.food) this.flow.cancel(); const r = this.outfit.wear(id); this.dressUp(); A.sfx('cloth'); A.sfx(!r.on ? 'drop' : YF.ITEMS[id].slot === 'suit' ? 'surprise' : 'pop'); this.tailor.kick = 0.7;
			if (r.on) { const it = YF.ITEMS[id], big = ['suit', 'top', 'outer', 'bottom', 'shoes', 'back', 'hand'].includes(it.slot); this.fx('star', v1.set(0, it.slot === 'shoes' || it.slot === 'bottom' ? 0.35 : big ? 0.65 : 1, -0.1), 8); this.perform(it.gag, {close: big ? 0 : 0.35}); if (it.slot === 'hand') this.after = null; }
			this.checkWorn(); return r;
		}
		checkWorn() { const on = Object.values(this.outfit.on); if (YF.wornSurprise) YF.wornSurprise(this, on); }
		undoWear() { if (this.outfit.undo()) { this.dressUp(); A.sfx('cloth'); this.wake(); this.perform('nod'); return true; } return false; }
		baseWear() { if (this.outfit.base()) { this.dressUp(); A.sfx('cloth'); this.wake(); this.perform('spin'); return true; } return false; }
		tint(hex) { this.save.tint = hex; this.outfit.on.top && (this.outfit.past.push({...this.outfit.on}), delete this.outfit.on.top); this.dressUp(); A.sfx('cloth'); this.perform('Wink', {close: 0.3}); }

		/* ---------- modes, music, reset ---------- */
		music() { return this.surprise && this.surprise.mood ? this.surprise.mood : 'play'; }
		setMode(m) {
			if (m !== 'surprise' && this.surprise) this.stopSurprise(); this.mode = m; if (this.drag) this.dragEnd(true); this.clothUp(); this.wake();
			this.room.stage(m === 'dress' ? 'dress' : 'kitchen'); this.tool(m === 'clean' ? this.best() : null); this.close = m === 'clean' ? 0.95 : 0; if (m === 'clean' && this.food) this.flow.cancel(), (this.close = 0.95); A.mood(this.music());
		}
		stopSurprise() { const s = this.surprise; this.surprise = null; this.flow.cancel(); this.dropFood(); if (s) s.stop(); this.onAte = this.onBite = this.onSpot = null; if (this.mode === 'surprise') this.mode = 'feed'; this.f.eatLock = 0; this.room.stage(this.mode === 'dress' ? 'dress' : 'kitchen'); A.mood('play'); this.ui.surpriseOver(); }
		dance() {
			if (this.outfit.on.outer === 'apron' && !this.surprise) { YF.startSurprise(this, 'apron'); return; }
			this.wake(); if (this.f.doing === 'Dance') { this.flow.cancel(); return; } this.flow.cancel(); this.room.stage('show'); A.mood('dance'); const f = this.f; let n = null, next = 0;
			const stop = () => { f.stop(); A.mood(this.music()); if (this.room.set === 'show' && !this.surprise) this.room.stage(this.mode === 'dress' ? 'dress' : 'kitchen'); };
			this.flow.run([{s: 'perform', d: A.BAR * 6, on: () => { n = f.do('Dance', {loop: true, speed: f.clips.Dance.dur / A.BAR}); }, tick: (k) => { this.busyFor = 1; const b = A.beat(); if (b && f.act === n) { let d = b.pos - (n.t / n.dur) % 1; d -= Math.round(d); n.speed = f.clips.Dance.dur / A.BAR * (1 + clamp(d, -0.25, 0.25)); n.play.setEffectiveTimeScale(n.speed); } if (this.t > next) { next = this.t + A.BAR / 2; this.fx('notes', v1.set(rnd(-0.4, 0.4), 0.9, -0.15), 2); } }}, {s: 'recover', d: 0.1, on: stop}], stop);
		}
		reset() { this.surprise && this.stopSurprise(); this.queue = null; this.after = this.after0 = null; if (this.drag) this.dragEnd(true); this.clothUp(); this.flow.cancel(); this.dropFood(); this.f.reset(); this.full = 0; this.last = null; this.close = 0; this.slipTo = null; this.outfit.base(); this.dressUp(); this.setMode('feed'); A.sfx('poof'); this.fx('star', null, 8); }

		/* ---------- fingers ---------- */
		dragStart(id, e) { // a food picked up from the shelf (or from the table)
			if (this.drag || (this.surprise && !this.surprise.feeds)) return false; this.wake(); if (this.food || this.flow.busy) { this.flow.cancel(); this.dropFood(); }
			this.f.stop(); this.room.unproject(e.clientX, e.clientY, 0.27, v1); const g = this.take(id, v1.clone()); this.drag = {g, id: e.pointerId, x: e.clientX, y: e.clientY, t: 0, near: 0, ear: 0, eye: 0, turn: 0, a: null, cx: e.clientX, cy: e.clientY, was: 0}; A.sfx('pick'); return true;
		}
		dragMove(e) { const d = this.drag; if (d && e.pointerId === d.id) { d.x = e.clientX; d.y = e.clientY; } }
		dragged(dt) {
			const d = this.drag, f = this.f, x = f.ext, p = this.room.unproject(d.x, d.y, 0.27, v1), food = d.g.userData.food; d.t += dt; this.busyFor = 1;
			d.g.position.lerp(p, 1 - Math.exp(-26 * dt)); this.grow(d.g, d.t * 4); d.g.rotation.z = clamp((p.x - d.g.position.x) * -6, -0.4, 0.4); this.lookAt(d.g.position, 18);
			const gx = d.g.position.x - M.x, gy = d.g.position.y - M.y, dist = Math.hypot(gx, gy + food.size * 0.4), full = Tummy.full(this.full);
			// lips part as it comes nearer; if it leaves again he is puzzled
			const near = clamp(1 - (dist - 0.05) / 0.16, 0, 1); this.close = near > 0.05 ? Math.max(this.close, 0.35 * near) : this.close * 0.97;
			x[I.JawOpen] = full ? 0 : 0.62 * near * near; x[I.BrowUp] = 0.45 * near; x[I.Smile] = full ? 0.5 : 0.3 * (1 - near); f.leanWant.set(0.05 * near, 0, clamp(gx * 0.18, -0.06, 0.06));
			if (d.was > 0.55 && near < 0.2) { d.puzzle = 0.9; d.was = 0; A.sfx('wow'); } d.was = Math.max(d.was * 0.985, near); if (d.puzzle > 0) { d.puzzle -= dt; x[I.BrowKnit] = 0.55; x[I.BrowUp] = 0.5; x[I.Pucker] = 0.35; f.leanWant.z = 0.1; } else { x[I.BrowKnit] = 0; x[I.Pucker] = 0; }
			// by his ear: hello? by his eye: a telescope. A slow circle makes him dizzy
			const ear = Math.abs(Math.abs(gx) - 0.115) < 0.045 && gy > 0.02 && gy < 0.12, eye = Math.abs(Math.abs(gx) - 0.045) < 0.03 && Math.abs(gy - 0.075) < 0.035;
			d.ear = ear ? d.ear + dt : 0; d.eye = eye ? d.eye + dt : 0;
			if (d.ear > 0.55 && d.id !== undefined && food.id === 'banana') { this.gag('phone'); return; } if (d.eye > 0.5 && ['donut', 'pink', 'brown'].includes(food.id)) { this.gag('telescope'); return; }
			d.cx += (d.x - d.cx) * dt * 1.2; d.cy += (d.y - d.cy) * dt * 1.2; const r = Math.hypot(d.x - d.cx, d.y - d.cy); if (r > 24) { const a = Math.atan2(d.y - d.cy, d.x - d.cx); if (d.a !== null) { let q = a - d.a; q -= Math.round(q / (2 * Math.PI)) * 2 * Math.PI; d.turn += q; } d.a = a; } d.turn *= 1 - 0.12 * dt; if (Math.abs(d.turn) > 13) { d.turn = 0; this.gag('dizzy'); }
		}
		gag(kind) { // little jokes with food still in the air; the food goes back to his hand and then he may eat it
			const d = this.drag, g = d.g, f = this.f, id = d.g.userData.food.id, start = g.position.clone(); this.drag = null; f.ext.fill(0); f.leanWant.set(0, 0, 0); let done = false; const side = start.x > 0 ? 1 : -1; this.held = kind === 'dizzy' ? null : {g, side: side > 0 ? 'L' : 'R'};
			if (kind === 'dizzy') { this.flow.run([{s: 'react', d: 0.5, on: () => { this.close = 0.6; f.blinkAt = 0; f.blinkN = 3; }, tick: (k) => f.look(Math.cos(k * 12) * 0.8, Math.sin(k * 12) * 0.6, 20)}, {s: 'react', d: 0, on: () => { A.sfx('giggle'); this.fx('star', v1.set(0, 1.02, -0.05), 6); f.do('Laugh', {done: () => { done = true; }}); }, until: () => done}, ...this.meal(g)], () => this.clear()); return; }
			const spot = kind === 'phone' ? V(side * 0.108, 0.885, 0.09) : V(side * 0.043, 0.912, 0.185);
			this.flow.run([{s: 'react', d: 0, on: () => { this.close = 0.75; f.do(kind, {done: () => { done = true; }}); if (kind === 'telescope' && side > 0) { /* his other eye is the open one */ } }, tick: () => { const h = f.node('Head'); g.position.lerp(v1.copy(spot).sub(v2.set(0, 0.897, 0.016)).applyMatrix4(h.matrixWorld), 0.25); if (kind === 'phone') g.rotation.set(0, side * 1.2, side * 0.25); }, until: () => done}, {s: 'recover', d: 0.05, on: () => { g.rotation.set(0, 0, 0); if (kind === 'telescope') this.learn('album', 'telescope'); else this.learn('album', 'phone'); }}, ...this.meal(g)], () => this.clear());
		}
		dragEnd(cancelled) {
			const d = this.drag; if (!d) return; this.drag = null; const g = d.g, f = this.f; f.ext.fill(0); f.leanWant.set(0, 0, 0); this.wake();
			const p = g.position, dist = Math.hypot(p.x - M.x, p.y - M.y); g.rotation.z = 0;
			if (cancelled) { this.close = 0; this.dropFood(); A.sfx('drop'); return; }
			if (this.onDrop && this.onDrop(d, g)) return;
			if (Tummy.full(this.full)) { const id = g.userData.food.id, from = p.clone(); this.dropFood(); this.refuse(id, from); return; }
			if (dist < 0.2) { this.held = {g, side: g.userData.fill ? 'L' : 'R'}; this.flow.run([{s: 'reach', d: 0.08}, ...this.meal(g)], () => this.clear()); return; }
			if (Math.abs(p.x) < 0.34 && p.y > 0.2) { const id = g.userData.food.id, from = p.clone(); this.dropFood(); this.serve(id, from); return; } // anywhere on him: he takes it
			const from = p.clone(), to = this.room.unproject(d.x, this.room.h + 60, 0.27, V()); this.close = 0; this.flow.run([{s: 'recover', d: 0.28, on: () => { A.sfx('whoosh'); f.do('nod'); }, tick: (k) => { p.lerpVectors(from, to, ease(k)); }, off: () => this.dropFood()}], () => this.clear());
		}
		zone(x, y) { this.room.unproject(x, y, 0.1, v1); const px = v1.x, py = v1.y; if (Math.abs(px) > 0.24) return null; if (py > 1.0) return 'hat'; if (py > 0.78 && Math.abs(px) < 0.11) return Math.abs(px) < 0.022 && Math.abs(py - 0.865) < 0.025 ? 'nose' : 'face'; if (py > 0.47 && py < 0.7 && Math.abs(px) < 0.13) return 'belly'; if (py < 0.14 && py > -0.05) return 'feet'; return py > 0 && py < 0.78 ? 'body' : null; }
		down(e) {
			A.unlock(); this.wake(); this.pointer = {x: e.clientX, y: e.clientY, id: e.pointerId};
			if (this.surprise && this.surprise.down && this.surprise.down(e)) return;
			if (this.mode === 'clean' && !this.cloth) { try { this.canvas.setPointerCapture(e.pointerId); } catch (x) { /* already gone */ } if (this.flow.busy) this.flow.cancel(); this.clothDown(e); return; }
			if (this.surprise || this.drag || this.cloth) return;
			if (this.flow.busy && this.food) { this.hurry = true; return; } // a tap while he eats: next bite, please
			const z = this.zone(e.clientX, e.clientY); if (!z) return; const o = this.outfit.on;
			const pick = {hat: o.hat ? ['hat', 'slip'] : ['nod', 'Wave'], nose: ['Sneeze'], face: o.face ? ['Laugh', 'push', 'Wink'] : ['Laugh', 'Wink', 'fake'], belly: this.full > 0.35 ? ['pat', 'Laugh'] : ['Laugh', 'pat'], feet: o.shoes === 'ducks' ? ['Walk', 'tiptoe'] : ['tiptoe', 'Jump'], body: o.hand ? [YF.ITEMS[o.hand].gag, 'spin'] : ['Wave', 'spin', 'up', 'clap']}[z];
			this.tailor.kick = 0.6; this.perform(this.react(z, pick), {close: z === 'face' || z === 'nose' ? 0.45 : 0});
		}
		moved(e) { if (this.surprise && this.surprise.swipe) this.surprise.swipe(e); const c = this.cloth; if (c && c.id === e.pointerId) { c.x = e.clientX; c.y = e.clientY; } else if (!c && !this.drag) { if (e.pointerType === 'mouse') this.pointer = {x: e.clientX, y: e.clientY}; if (!this.flow.busy && this.pointer) { this.room.unproject(e.clientX, e.clientY, 0.6, v1); this.lookAt(v1, 7); } } }
		up(e, cancelled) { if (this.surprise && this.surprise.up) this.surprise.up(e, cancelled); if (this.cloth && this.cloth.id === e.pointerId) this.clothUp(); if (this.pointer && e.pointerType !== 'mouse') this.pointer = null; }
	}
	const TAU2 = Math.PI * 2, q0 = new T.Matrix4();
	YF.Game = Game;
})();
