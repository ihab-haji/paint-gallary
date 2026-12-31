/* Twelve surprises, "copy me" and the asking game. Each one is a small script on the shared Flow, props that are thrown away afterwards, and big picture buttons (ui.choose). */
(function () {
	'use strict';
	const YF = window.YF = window.YF || {}, T = window.THREE, A = YF.Audio, Kit = YF.Kit, I = YF.CH_I, TAU = Math.PI * 2, {sin, cos, min, max, abs} = Math;
	const V = (x, y, z) => new T.Vector3(x, y, z), ease = (k) => k * k * (3 - 2 * k), rnd = (a, b) => a + Math.random() * (b - a), v = V(), w = V();
	const used = new Set(); YF.once = (id) => { if (used.has(id)) return false; used.add(id); return true; }; // each surprise turns up by itself once per visit; from its button as often as you like

	class Show { // what every surprise shares
		constructor(g, id) { this.g = g; this.id = id; this.f = g.f; this.ui = g.ui; this.room = g.room; this.props = []; this.beats = []; this.mood = 'sneaky'; }
		put(o, at) { if (at) o.position.copy(at); this.props.push(o); if (!o.parent) this.room.scene.add(o); return o; }
		kit(fn, at, o) { const k = new Kit(), g = new T.Group(); fn(k, g); if (k.list.length) g.add(k.mesh(o || {})); g.traverse((m) => { if (m.isMesh) m.castShadow = true; }); return this.put(g, at); }
		food(id, at, size) { const m = YF.makeFood(id); if (size) m.scale.setScalar(size); return this.put(m, at); }
		drop(o) { const i = this.props.indexOf(o); if (i >= 0) this.props.splice(i, 1); this.room.unglow(o); YF.freeFood(o); }
		run(steps) { this.g.flow.run(steps.flat(), () => { this.f.stop(); }); }
		act(name, o) { let done = false; o = o || {}; return {s: 'perform', d: o.d || 0, on: () => { done = false; if (o.on) o.on(); this.f.do(name, {speed: o.speed, done: () => { done = true; }}); if (name === 'Laugh') A.sfx('giggle'); }, tick: o.tick, until: () => done, off: o.off}; }
		wait(d, tick, on) { return {s: 'perform', d, tick, on}; }
		move(o, from, to, d, arc, on) { const a = V(), b = V(); return {s: 'perform', d, on: () => { a.copy(typeof from === 'function' ? from() : from || o.position); b.copy(typeof to === 'function' ? to() : to); if (on) on(); }, tick: (k) => { o.position.lerpVectors(a, b, ease(k)); o.position.y += sin(k * Math.PI) * (arc || 0); this.g.lookAt(o.position, 12); }}; }
		call(on) { return {s: 'perform', d: 0, on}; }
		win(more) { if (this.won) return; this.won = true; this.ui.choose(null); this.run([this.call(() => { A.sfx('win'); this.g.fx('confetti', null, 26); this.g.learn('album', this.id); }), this.act('Laugh'), this.wait(0.2), this.call(() => (more ? more() : this.g.stopSurprise()))]); }
		head(out) { return this.f.node('HatSocket').getWorldPosition(out); }
		stop() { for (const o of this.props) { this.room.unglow(o); YF.freeFood(o); } this.props.length = 0; this.g.close = 0; this.f.ext.fill(0); this.f.reach('L', null); this.f.reach('R', null); this.f.look(0, 0); this.f.leanWant.set(0, 0, 0); if (this.off) this.off(); }
	}
	const wear = (g, id) => { if (g.outfit.on[YF.ITEMS[id].slot] !== id) { g.outfit.wear(id); g.dressUp(); g.tailor.kick = 0.7; A.sfx('cloth'); } };
	const paperBird = (k) => { k.plate('#fffaf0', [0, 0, 0], [[-0.02, 0], [0.026, 0.004], [0.006, 0.02]], 0.004, {k: 'dots', f: '#f2d9b0', bevel: 0.001}); for (const s of [-1, 1]) k.plate('#fff1d6', [0, 0.008, s * 0.006], [[-0.012, 0], [0.012, 0], [-0.008, 0.034]], 0.002, {a: [s * 0.55, 0, 0], bevel: 0.0006}); k.plate('#f2a03d', [0.03, 0.006, 0], [[-0.004, -0.003], [0.009, 0], [-0.004, 0.004]], 0.004, {bevel: 0.0006}); k.ball('#241a14', [0.018, 0.0085, 0.005], 0.002, {r: 0.2}); };

	const lemonFace = (k, c) => { k.ball(c || '#f7d02c', [0, 0, 0], [0.034, 0.028, 0.028], {k: 'citrus', r: 0.4, warp: (q) => { const a = abs(q.x); if (a > 0.75) { q.y *= 0.7; q.z *= 0.7; } }}); for (const q of [-1, 1]) { k.ball('#ffffff', [q * 0.0095, 0.006, 0.0245], [0.0068, 0.0082, 0.005], {r: 0.2}); k.ball('#241a14', [q * 0.0095, 0.005, 0.0288], 0.0036, {r: 0.1}); k.ball('#ff9f7a', [q * 0.019, -0.005, 0.0195], [0.005, 0.0033, 0.002]); } k.tube('#8a5a12', [[-0.004, -0.006, 0.0272], [0, -0.0075, 0.0278], [0.004, -0.006, 0.0272]], 0.0011, {n: 6}); };

	const SHOWS = {
		/* 1. a two-coloured moustache; wipe one half and he goes to look at the other half in a spoon */
		moustache(s) {
			const {g, f, ui} = s; let looked = false, start = 0;
			s.run([s.act('surprising', {on: () => { g.close = 0.9; f.stains.clear(); for (const [st, side] of [['milk', -1], ['choco', 1]]) { const c = YF.STAINS[st]; for (let n = 0; n <= 18; n++) { const a = n / 18, curl = max(0, a - 0.7) * 0.1; f.stains.blob(0.514 + side * (0.006 + a * 0.115), 0.785 - 0.008 * sin(a * 3.1) - curl, 0.0215 * (1 - a * 0.62), c[0], c[1], 1); } } A.sfx('pop'); }}), s.call(() => { start = f.stains.half(1); ui.say('moustache'); begin(); })]);
			const begin = () => { g.tool('sponge'); s.wipe = true; ui.choose([{id: 'wipe', icon: 'sponge', label: 'wipeMe'}], () => { if (!g.cloth) { g.cloth = {auto: true, k: 0, id: -1, d: 0}; g.close = 1; } }); };
			s.down = (e) => { if (!s.wipe) return true; g.clothDown(e); return true; };
			s.wiped = () => {
				if (looked) return; const a = f.stains.half(1), b = f.stains.half(-1); if (min(a, b) > start * 0.22 || max(a, b) < start * 0.35) return;
				looked = true; s.wipe = false; const auto = g.cloth && g.cloth.auto; g.clothUp(); const left = a > b, spoon = s.kit((k) => { k.tube('#dfe3e4', [[0, -0.17, 0], [0, -0.05, 0]], 0.0055, {n: 4, m: 0.7, r: 0.2}); k.ball('#e8ecec', [0, 0, 0], [0.042, 0.054, 0.014], {m: 0.6, r: 0.12}); k.tube(left ? '#5a2c14' : '#ffffff', [[0, 0.004, 0.0145], [(left ? 1 : -1) * 0.012, 0.006, 0.0145], [(left ? 1 : -1) * 0.022, 0.011, 0.012], [(left ? 1 : -1) * 0.026, 0.018, 0.01]], 0.0042, {n: 14, r: 0.4}); k.ball('#8c5a42', [0, -0.012, 0.0135], [0.009, 0.0026, 0.002]); }, V(-0.24, 0.6, 0.2));
				s.run([s.move(spoon, null, V(-0.128, 0.835, 0.2), 0.5, 0.04, () => { A.sfx('pick'); g.held = {g: spoon, side: 'R'}; }), s.act('think'), s.act('Surprise'), s.move(spoon, null, V(-0.3, 0.5, 0.15), 0.35, 0, () => { g.held = null; f.reach('R', null); }), s.call(() => { s.drop(spoon); ui.say('half'); begin(); if (auto) g.cloth = {auto: true, k: 0, id: -1, d: 0}; })]);
			};
			s.clean = () => { s.wipe = false; s.win(); };
		},
		/* 2. the doughnut telescope, and what he sees through it */
		telescope(s) {
			const {g, f} = s, d = s.food('donut', V(0.3, 0.6, 0.25)); let crumb = null; const eye = V(-0.043, 0.912, 0.19);
			s.tick = (dt) => { if (crumb) { const t = g.t * 7; crumb.position.y = 1.2 + abs(sin(t)) * 0.035; crumb.rotation.z = sin(t) * 0.35; crumb.position.x = 0.18 + sin(t * 0.5) * 0.03; } };
			g.onSpot = () => { crumb = s.kit((k) => { k.ball('#c98a45', [0, 0, 0], [0.017, 0.015, 0.014], {k: 'crumb', r: 0.95}); for (const q of [-1, 1]) { k.ball('#241a14', [q * 0.0055, 0.003, 0.0135], 0.0024, {r: 0.2}); k.tube('#a86a2c', [[q * 0.006, -0.012, 0], [q * 0.008, -0.024, 0.002]], 0.0022, {n: 3}); k.tube('#a86a2c', [[q * 0.015, 0, 0], [q * 0.025, 0.01, 0]], 0.002, {n: 3}); } }, V(0.18, 1.2, 0)); s.room.glow(crumb, '#ffd98a', 0.12); };
			s.tall = 0.16;
			s.run([s.move(d, null, eye, 0.5, 0.08, () => { g.close = 0.5; g.held = {g: d, side: 'R'}; A.sfx('pick'); }), s.act('telescope', {tick: () => d.position.lerp(v.copy(eye).sub(w.set(0, 0.897, 0.016)).applyMatrix4(f.node('Head').matrixWorld), 0.3)}), s.call(() => { s.props.splice(s.props.indexOf(d), 1); g.food = d; }), ...g.meal(d).slice(0, -3), s.call(() => { g.dropFood(); f.ext.fill(0); f.eatLock = 0; s.win(); })]);
		},
		/* 3. every pancake makes the chef's hat one fold taller; the third opens it like a flower */
		bakery(s) {
			const {g, f, ui} = s; wear(g, 'chef'); s.tall = 0.36; let n = 0, busy = true; const top = V(), folds = [], petals = [];
			const base = s.kit(() => {}, V()); f.node('HatSocket').add(base); base.position.set(0, 0.125, -0.006);
			const own = g.tailor.get('chef').parts[0], fold = (i) => { const q = new T.Group(), k = new Kit(); k.many(8, (o, j) => { const a = j * TAU / 8 + i * 0.4; o.ball('#fffaf0', [cos(a) * 0.052, 0, sin(a) * 0.052], [0.036, 0.034, 0.036], {k: 'weave', r: 0.92}); }); k.ball('#fffaf0', [0, 0.004, 0], [0.06, 0.036, 0.06], {k: 'weave', r: 0.92}); q.add(k.mesh({})); q.position.y = 0.03 + i * 0.05; q.scale.setScalar(0.001); base.add(q); folds.push(q); return q; };
			s.tick = (dt) => { folds.forEach((q, i) => { q.scale.setScalar(min(1, q.scale.x + dt * 4)); q.rotation.z = g.tailor.spring.rz * 0.4 * (i + 1); }); petals.forEach((p) => { p.rotation.z += (p.userData.open - p.rotation.z) * min(1, dt * 3.5); }); };
			const ask = () => ui.choose([{id: 'stack', food: 'stack', label: 'pancake', n: 3 - n}], toss);
			const toss = () => {
				if (busy) return; busy = true; const p = s.food('stack', V(0.34, 0.45, 0.3)); n++;
				s.run([s.move(p, null, () => s.head(top).add(w.set(0, 0.13 + folds.length * 0.05, 0)), 0.55, 0.22, () => A.sfx('whoosh')), s.call(() => { s.drop(p); A.sfx('boing'); A.sfx('bell', {n: n - 1}); g.tailor.kick = 0.9; fold(folds.length); g.fx('star', s.head(top).add(w.set(0, 0.2, -0.05)), 5); }), s.act(n === 2 ? 'fake' : 'hat'), s.call(() => { busy = false; if (n < 3) ask(); else bloom(); })]);
			};
			const bloom = () => {
				ui.choose(null); for (let i = 0; i < 7; i++) { const a = new T.Group(), p = new T.Group(), k = new Kit(); a.rotation.y = i * TAU / 7; k.ball('#fffaf0', [0.03, 0.045, 0], [0.026, 0.05, 0.03], {k: 'weave', r: 0.92}); k.ball('#ffd9d2', [0.017, 0.05, 0], [0.018, 0.036, 0.02], {k: 'weave', r: 0.92}); p.add(k.mesh({})); p.userData.open = -1.05; a.add(p); a.position.y = 0.175; base.add(a); petals.push(p); }
				const b = s.food('berry', V(), 0.036), plate = s.kit((k) => k.lathe('#fff6e6', [0, 0, 0], [[0.075, 0.012], [0.05, 0.002], [0, 0.0]], {r: 0.25, seg: 36}), V(-0.07, 0.6, 0.27)); g.held = {g: plate, side: 'R'}; s.head(b.position).add(w.set(0, 0.33, 0)); s.room.glow(b, '#ff9c8a', 0.14); A.sfx('surprise');
				s.run([s.wait(0.9, () => { s.head(b.position).add(w.set(0, 0.33, 0)); f.look(0, -0.9); }, () => f.do('Surprise')), s.move(b, null, V(-0.07, 0.635, 0.29), 0.7, 0.16), s.call(() => { A.sfx('cup'); g.fx('hearts', null, 8); }), s.act('love', {tick: () => {}}), s.call(() => s.win())]);
			};
			s.run([s.act('hat', {on: () => { own.visible = true; }}), s.call(() => { busy = false; ui.say('bakery'); ask(); })]);
		},
		/* 4. the lemon that peeks. The second time he knows it, and his mouth goes sour before it touches him */
		shylemon(s) {
			const {g, f, ui} = s, lemon = s.kit((k) => lemonFace(k), V());
			const at = (up) => { const t = s.room.trayTop; return V(t.x - 0.07, t.y - 0.07 + up * 0.105, t.z + 0.05); }; let up = 0, want = 0, seen = 0, tap = null; s.tick = (dt) => { if (s.free) return; up += (want - up) * min(1, dt * 7); lemon.position.copy(at(up)); lemon.rotation.z = sin(g.t * 3) * 0.12 * up; };
			const hide = () => { want = 0; A.sfx('whoosh'); }, peek = () => { want = 1; seen++; A.sfx('pop'); };
			s.down = () => { if (want && tap) { const t = tap; tap = null; t(); } return true; };
			const spot = () => { hide(); s.run([s.act('peek'), s.wait(0.7), s.call(() => { peek(); }), s.wait(0.6, () => g.lookAt(lemon.position, 9)), s.act('sour', {on: () => { g.close = 0.55; }}), s.call(() => { ui.say('lemon'); ui.choose([{id: 'orange', food: 'orange'}, {id: 'lemon', food: 'lemon'}], pick); })]); };
			const pick = (id) => { ui.choose(null); s.free = true; const sweet = id === 'orange', o = sweet ? s.food('orange', V(0.32, 0.45, 0.25)) : lemon; if (sweet) { s.free = false; want = 0; } s.run([s.move(o, null, V(0, 0.8, 0.25), 0.5, 0.1), s.call(() => { A.sfx('bite', {texture: 'juicy'}); if (sweet) s.drop(o); else o.visible = false; }), s.act(sweet ? 'love' : 'Sour'), s.call(() => s.win())]); };
			s.run([s.wait(0.8), s.call(() => { peek(); ui.say('peek'); }), s.wait(0.4, () => g.lookAt(lemon.position, 9)), s.act('smell'), s.call(() => { tap = spot; }), s.wait(2.6), s.call(() => { if (tap) { tap = null; spot(); } })]);
		},
		/* 5. crunchy food is the orchestra: listen, then tap the same things */
		orchestra(s) {
			const {g, f} = s, foods = ['carrot', 'cucumber', 'corn']; s.mood = 'calm'; wear(g, 'spoon');
			follow(s, foods.map((id, n) => ({id, food: id, play: () => { A.sfx('perc', {n: [1, 2, 4][n]}); f.do('conduct', {speed: 1.5}); g.fx('notes', v.set([0.25, 0, -0.25][n], 1.12, -0.1), 2); }})), 'orchestra', 5);
		},
		/* 6. a napkin goes into the abaya's pocket and comes back as a bird */
		pocket(s) {
			const {g, f, ui} = s; wear(g, 'abaya'); s.tall = 0.14; let bird = null, tilt = 0; const pocket = () => f.node('Hips').getWorldPosition(V()).add(V(-0.1, 0.05, 0.15));
			s.tick = (dt) => { if (bird && s.landed) { s.head(bird.position).add(w.set(0, 0.075 + (g.tailor.tall || 0), 0)); tilt += (f.node('Head').rotation.z * 1.6 - tilt) * min(1, dt * 3); bird.rotation.z = tilt + sin(g.t * 9) * 0.03; bird.position.y += abs(sin(g.t * 4)) * 0.006; } };
			const go = () => { ui.choose(null); const n = s.kit((k) => k.slab('#fffaf0', [0, 0, 0], [0.055, 0.055, 0.008], 0.003, {k: 'dots', f: '#f2d9b0'}), V(0.32, 0.45, 0.28));
				s.run([s.move(n, null, pocket, 0.6, 0.12, () => A.sfx('whoosh')), s.call(() => { s.drop(n); A.sfx('cloth'); }), s.act('pat'), s.act('think'), s.call(() => { bird = s.kit(paperBird, pocket()); bird.scale.setScalar(1.5); s.room.glow(bird, '#fff0c0', 0.2); A.sfx('tweet'); g.fx('star', pocket(), 6); }), {...s.move({position: V()}, () => pocket(), () => s.head(V()).add(V(0, 0.075, 0)), 1.1, 0.12), tick: (k) => { const p = pocket(), h = s.head(w); bird.position.set(p.x + (h.x - p.x) * ease(k) + sin(k * 9) * 0.07 * (1 - k), p.y + (h.y + 0.075 - p.y) * ease(k), 0.17 * (1 - k * k)); bird.rotation.z = sin(k * 40) * 0.2; g.lookAt(bird.position, 14); }}, s.call(() => { s.landed = true; A.sfx('tweet'); }), s.act('nod'), s.wait(0.9, (k) => f.leanWant.set(0, 0, sin(k * TAU) * 0.16)), s.call(() => { A.sfx('tweet'); s.win(); })]); };
			s.run([s.act('spin'), s.call(() => { ui.say('pocket'); ui.choose([{id: 'napkin', icon: 'napkin', label: 'napkin'}], go); })]);
		},
		/* 7. bite, bite, bite: a moon. Its last crumb flies past the window as a star */
		moon(s) {
			const {g, f} = s, b = s.food('biscuit', V(0.32, 0.45, 0.25)); s.props.pop(); g.food = b; g.held = {g: b, side: 'R'}; s.mood = 'calm';
			g.onBite = (food, left) => { if (!left && !s.star) { const p = s.star = s.kit((k) => k.plate('#ffe08a', [0, 0, 0], Array.from({length: 10}, (_, i) => { const a = i * TAU / 10 + TAU / 4, r = i % 2 ? 0.011 : 0.024; return [cos(a) * r, sin(a) * r]; }), 0.008, {bevel: 0.003, r: 0.3}), f.mouth(V()).add(V(0.02, 0, 0.06))); s.room.glow(p, '#ffe9a8', 0.24); } };
			const reach = s.move(b, null, V(-0.075, 0.665, 0.235), 0.4, 0.08, () => A.sfx('pick'));
			s.run([{...reach, tick: (k) => { reach.tick(k); g.grow(b, k); }}, ...g.meal(b).slice(0, -3), s.call(() => { g.dropFood(); f.ext.fill(0); f.eatLock = 0; f.leanWant.set(0, 0, 0); g.close = 0; A.sfx('star'); }), s.wait(1.7, (k) => { const p = s.star.position, a = ease(k); p.set(-0.62 * sin(a * 2.4), 0.86 + 0.62 * sin(a * 1.75), 0.18 - 1.0 * min(1, a * 1.6)); s.star.rotation.z = k * 9; g.lookAt(p, 14); if (Math.random() < 0.5) s.room.burst('star', {n: 1, at: p, vel: [0, -0.1, 0], g: -0.2, size: 0.008, life: 0.8, colors: ['#ffe08a'], spread: 0.01, push: 0.04}); }, () => f.do('peek')), s.call(() => { s.drop(s.star); s.star = null; s.win(); })]);
		},
		/* 8. three fruits, three bells: the bigger one rolls further. Guess first */
		parade(s) {
			const {g, f, ui} = s; wear(g, 'spoon'); const lift = max(0, (g.tailor.tall || 0) - 0.02); s.tall = 0.34 + lift; const y0 = 1.36 + lift, bx = [-0.08, 0.07, 0.21]; let round = 0, ok = 0;
			const Y = (x) => y0 - (x + 0.27) * 0.34, bells = bx.map((x, i) => { const b = s.kit((k) => { k.lathe('#e3b04a', [0, 0, 0], [[0.03, -0.02], [0.028, -0.012], [0.02, 0.004], [0.017, 0.02], [0, 0.027]], {m: 0.6, r: 0.25, seg: 28}); k.ball('#8a5a34', [0, -0.02, 0], 0.007); k.ring('#d94f33', [0, 0.031, 0], 0.006, 0.002, {seg: 5}); }, V(x + 0.028, Y(x) - 0.1, 0)); b.scale.setScalar(0.85 + i * 0.16); return b; });
			s.kit((k) => { for (const z of [-0.018, 0.018]) k.tube('#d3965a', [[-0.3, Y(-0.3) + 0.012, z], [0, Y(0), z], [0.27, Y(0.27), z]], 0.0045, {n: 12, k: 'wood', r: 0.6}); for (let i = 0; i < 8; i++) { const x = -0.29 + i * 0.08; k.tube('#c4864a', [[x, Y(x) - 0.003, -0.02], [x, Y(x) - 0.003, 0.02]], 0.0035, {n: 2, k: 'wood'}); } }, V());
			s.tick = (dt) => bells.forEach((b) => { b.userData.ring = max(0, (b.userData.ring || 0) - dt); b.rotation.z = sin(g.t * 22) * 0.35 * b.userData.ring; });
			const list = [['blueberry', 0.022, 0], ['apricot', 0.032, 1], ['orange', 0.043, 2]].sort(() => Math.random() - 0.5);
			const next = () => { const [id, r] = list[round]; const o = s.food(id, V(-0.27, Y(-0.27) + r, 0), r); s.fruit = o; ui.choose([0, 1, 2].map((i) => ({id: i, icon: 'bell', size: 0.62 + i * 0.19})), (i) => roll(o, i), {order: 'ltr'}); if (!round) ui.say('parade'); };
			const roll = (o, guess) => { ui.choose(null); const [, r, hit] = list[round], x1 = bx[hit]; let rung = false;
				s.run([s.wait(0.25, null, () => { f.do('conduct'); A.sfx('roll'); }), {s: 'perform', d: 0.75 + hit * 0.22, tick: (k) => { const x = -0.27 + (x1 + 0.27) * k * k; o.position.set(x, Y(x) + r, 0); o.rotation.z = -(x + 0.27) / r; g.lookAt(o.position, 16); }}, {s: 'perform', d: 0.65, on: () => {}, tick: (k) => { const b = bells[hit].position, t = k * 1.4; if (k < 0.3) o.position.lerpVectors(v.set(x1, Y(x1) + r, 0), w.set(b.x, b.y + 0.035 + r, 0.0), k / 0.3); else { if (!rung) { rung = true; A.sfx('bell', {n: 2 - hit}); bells[hit].userData.ring = 0.9; } const q = (k - 0.3) / 0.7; o.position.set(b.x + 0.16 * q, b.y + 0.035 + r + 0.1 * sin(q * 2.2) - 0.55 * q * q, -0.1 * q); } }}, s.call(() => { s.drop(o); const good = guess === hit; if (good) { ok++; g.fx('star', v.copy(bells[hit].position), 7); } f.do(good ? 'clap' : 'fake'); A.sfx(good ? 'win' : 'again'); }), s.wait(1.0), s.call(() => { if (++round < 3) next(); else if (ok) s.win(); else { round = 0; ui.say('retry'); next(); } })]); };
			s.run([s.act('conduct'), s.call(next)]);
		},
		/* 9. blow on the soup: the steam gathers into a cloud, waits, and rains three mint leaves */
		soupcloud(s) {
			const {g, f, ui, room} = s; s.tall = 0.2; let blown = 0, last = null, x = 0, done = false; const bowl = s.food('lentil', V(0.32, 0.5, 0.25)), cloud = s.kit((k) => { for (const [a, b, r] of [[0, 0, 0.042], [-0.045, -0.008, 0.032], [0.046, -0.006, 0.034], [-0.022, 0.024, 0.032], [0.024, 0.026, 0.03], [0.08, -0.014, 0.02], [-0.076, -0.014, 0.02]]) k.ball('#ffffff', [a, b, 0], [r, r * 0.86, r * 0.8], {r: 1}); }, V(0.02, 1.16, 0.02)); cloud.scale.setScalar(0.001); room.glow(cloud, '#dff1ff', 0.34);
			const puff = (n) => { if (!s.ready || done) return; blown = min(1, blown + n); s.puffT = 0.35; if (!s.sfxT) { A.sfx('blow'); s.sfxT = 0.45; } room.burst('bubble', {n: 2, at: v.copy(bowl.position).add(w.set(0, 0.05, 0)), vel: [0, 0.5, 0], g: 0.05, size: 0.012, life: 0.9, spread: 0.03}); if (blown >= 1) rain(); };
			s.down = (e) => { last = [e.clientX, e.clientY]; return true; }; s.swipe = (e) => { if (last) { const d = Math.hypot(e.clientX - last[0], e.clientY - last[1]); if (d > 30) { last = [e.clientX, e.clientY]; puff(0.045); } } }; s.up = () => { last = null; };
			s.tick = (dt) => { s.sfxT = max(0, (s.sfxT || 0) - dt); s.puffT = max(0, (s.puffT || 0) - dt); const e = f.ext; if (!done && s.ready) { e[I.Pucker] += ((s.puffT ? 0.95 : 0) - e[I.Pucker]) * min(1, dt * 14); e[I.CheekPuff] = s.puffT * 1.6; } const k = 0.15 + blown * 0.95, c = cloud.scale.x; if (blown > 0.02) cloud.scale.setScalar(c + (k - c) * min(1, dt * 4)); cloud.position.x = 0.02 + sin(g.t * 1.1) * 0.02; cloud.position.y = 1.16 + (g.tailor.tall || 0) + sin(g.t * 1.7) * 0.008; };
			const rain = () => { done = true; ui.choose(null); f.ext.fill(0); const leaves = [0, 1, 2].map((i) => { const o = s.kit((k) => k.ball('#4f9f5a', [0, 0, 0], [0.02, 0.004, 0.011], {k: 'leaf', r: 0.6, f: '#7fc07a'}), V()); o.visible = false; return o; });
				s.run([s.wait(0.9, () => f.look(0, -0.9), () => f.do('Surprise')), s.wait(2.4, (k) => { const l = Math.floor(k * 3 + 0.001); leaves.forEach((o, i) => { const q = min(1, max(0, (k - i * 0.22) / 0.55)); o.visible = q > 0; const b = bowl.position, c = cloud.position; o.position.set(c.x + (b.x - c.x) * q + sin(q * 11 + i) * 0.045 * (1 - q), c.y - 0.03 + (b.y + 0.028 - c.y) * q, c.z + (b.z + 0.01 - c.z) * ease(q)); o.rotation.set(sin(q * 9) * 0.7 * (1 - q), i * 2 + q * 5, 0); if (q === 1 && !o.userData.in) { o.userData.in = 1; A.sfx('bell', {n: i}); } if (l === i) g.lookAt(o.position, 10); }); }), s.act('smell'), s.call(() => s.win())]); };
			const target = V(0.05, 0.63, 0.21); s.run([s.move(bowl, null, target, 0.45, 0.08, () => { A.sfx('pick'); g.held = {g: bowl, side: 'L'}; }), s.act('warm'), s.call(() => { g.close = 0.25; s.ready = true; ui.say('soup'); ui.choose([{id: 'blow', icon: 'blow', label: 'blow'}], () => puff(0.17), {keep: true}); })]);
		},
		/* 10. copy me: he does two things, then three, then four */
		mirror(s) {
			const {g, f, ui} = s; s.mood = 'calm'; const list = [['Wink', 'wink', 0.75], ['clap', 'clap', 0], ['up', 'up', 0], ['nod', 'nod', 0.4]];
			follow(s, list.map(([id, icon, close]) => ({id, icon, label: id, slow: true, play: (done) => { g.close = close; f.do(id, {speed: 1.25, done}); A.sfx('bell', {n: ['Wink', 'clap', 'up', 'nod'].indexOf(id) % 3}); }})), 'mirror', 4);
		},
		/* 11. the spoon in the apron's pocket drums along. Touch him to change the step */
		apron(s) {
			const {g, f, ui, room} = s; wear(g, 'apron'); s.mood = 'dance'; const moves = ['Dance', 'clap', 'up', 'spin', 'conduct', 'tiptoe']; let i = 0, beat = -1, n = 0; room.stage('show');
			const bowl = s.kit((k) => k.lathe('#fff1d6', [0, 0, 0], [[0, 0.002], [0.03, 0.0], [0.05, 0.02], [0.056, 0.042], [0.052, 0.042], [0.044, 0.02], [0, 0.01]], {r: 0.3, seg: 32}), V());
			const go = () => { f.do(moves[i], {speed: 1.1, done: () => { if (g.surprise === s && !s.over) go(); }}); };
			s.tick = () => { g.busyFor = 1; bowl.position.copy(f.node('Hips').getWorldPosition(v)).add(w.set(0.075, 0.03, 0.17 + f.fullness * 0.04)); const b = A.beat(); if (b) { const q = Math.floor(b.pos * 4); if (q !== beat) { beat = q; g.tailor.kick = 0.45; A.sfx('perc', {n: q % 2}); if (q === 0) g.fx('notes', v.set(rnd(-0.35, 0.35), 0.9, -0.15), 2); } } };
			const next = () => { if (s.over) return; i = (i + 1) % moves.length; n++; A.sfx('pop'); f.stop(); if (n >= moves.length) { s.over = true; ui.choose(null); s.win(); } else go(); }; s.down = () => { next(); return true; };
			s.run([s.wait(0.2)]); go(); ui.say('apron'); ui.choose([{id: 'next', icon: 'spin', label: 'change'}], next, {keep: true}); A.mood('dance');
		},
		/* 12. which cup is the berry under? Sometimes it is under the hat */
		cups(s) {
			const {g, f, ui} = s, L = 0.135, by = 0.5, bz = 0.25; let speed = 0.62, round = 0, busy = true; const board = s.kit((k) => { k.slab('#d3965a', [0, 0, 0], [0.46, 0.018, 0.15], 0.008, {k: 'wood', f: '#c4864a', r: 0.55}); }, V(0, by, bz)); f.reach('L', V(0.205, by - 0.02, bz)); f.reach('R', V(-0.205, by - 0.02, bz));
			const cups = [0, 1, 2].map((i) => { const c = s.kit((k) => { k.lathe('#5fa9cf', [0, 0, 0], [[0.044, 0], [0.046, 0.004], [0.034, 0.078], [0.03, 0.084], [0, 0.085]], {r: 0.35, seg: 32}); k.ring('#fff1d6', [0, 0.024, 0], 0.0425, 0.004, {a: [1.5708, 0, 0]}); }, V((i - 1) * L, by + 0.009, bz)); c.userData.at = i; return c; }), berry = s.food('berry', V(), 0.021);
			let home = cups[1]; const under = () => berry.position.copy(home.position).setY(by + 0.032); s.tick = () => { if (!s.shown) { under(); } berry.visible = !!s.shown || home.position.y > by + 0.03; if (s.follow) g.lookAt(home.position, 6); };
			const lift = (c, up) => s.wait(0.28, (k) => { c.position.y = by + 0.009 + (up ? ease(k) : 1 - ease(k)) * 0.085; }, () => A.sfx(up ? 'pop' : 'cup'));
			const swap = (a, b) => { const p = [0, 0]; return {s: 'perform', d: () => speed, on: () => { p[0] = a.position.x; p[1] = b.position.x; A.sfx('whoosh'); }, tick: (k) => { const e = ease(k), z = sin(k * Math.PI) * 0.05; a.position.set(p[0] + (p[1] - p[0]) * e, by + 0.009, bz + z); b.position.set(p[1] + (p[0] - p[1]) * e, by + 0.009, bz - z); }, off: () => { [a.userData.at, b.userData.at] = [b.userData.at, a.userData.at]; }}; };
			const deal = () => { busy = true; ui.choose(null); home = cups[Math.floor(Math.random() * 3)]; const n = 2 + round; s.follow = true; const mix = []; for (let i = 0; i < n; i++) { const o = cups.slice().sort(() => Math.random() - 0.5); mix.push(swap(o[0], o[1])); } s.run([lift(home, true), s.wait(0.5), lift(home, false), ...mix, s.call(() => { busy = false; s.follow = false; f.look(0, 0); if (!round) ui.say('cups'); ui.choose([0, 1, 2].map((i) => ({id: i, icon: 'cup'})), pick, {order: 'ltr'}); })]); };
			const pick = (i) => { if (busy) return; busy = true; ui.choose(null); const c = cups.find((q) => q.userData.at === i), ok = c === home; s.run([lift(c, true), s.call(() => { if (ok) { A.sfx('win'); g.fx('star', v.copy(berry.position), 6); } else A.sfx('again'); }), s.wait(ok ? 0.4 : 0.5, (k) => { f.ext[I.Smile] = ok ? k : 0; f.ext[I.BrowUp] = k * 0.6; }), ...(ok ? [] : [lift(home, true), s.wait(0.6)]), lift(c, false), ...(ok ? [] : [lift(home, false)]), s.call(() => { f.ext.fill(0); if (ok) { round++; speed *= 0.82; } else speed = min(0.8, speed * 1.2); if (round < 3) deal(); else end(); })]); };
			const end = () => { s.shown = true; under(); const hat = g.outfit.on.hat; s.run([s.move(berry, null, () => (hat ? s.head(V()).add(V(0, 0.1, 0.1)) : V(0, 0.75, 0.3)), 0.6, 0.12), s.call(() => { if (hat) { berry.visible = false; s.shown = false; g.tailor.kick = 0.9; } A.sfx('pop'); f.reach('L', null); f.reach('R', null); s.drop(board); cups.forEach((c) => s.drop(c)); }), s.act(hat ? 'hat' : 'offer'), s.call(() => { s.tick = null; s.win(); })]); };
			s.run([s.act('nod'), s.call(deal)]);
		},
		/* the asking game: he wants something; find it. It gets a little harder after successes and easier after misses, and nobody loses */
		challenge(s) {
			const {g, f, ui} = s, r = new YF.Recent(1), plain = YF.FOODS.filter((q) => !YF.VARIANTS.includes(q.id)); s.feeds = true; s.mood = 'play'; let stars = 0, need = null, miss = 0, q = null;
			const ask = () => { miss = 0; if (g.full > 0.55) g.full = 0.35; q = YF.Challenge.ask(plain, g.save.level, Math.random, r); need = q.kind === 'exact' || q.kind === 'two' ? q.need.slice() : [q.key]; ui.ask(q, need); ui.stars(stars, 5); s.run([s.act('think', {speed: 1.3})]); ui.choose(q.set.map((id) => ({id, food: id})), give, {keep: true, drag: true}); };
			const give = (id, from) => { if (s.eating) return; if (q.ok(id) && (q.kind !== 'two' || need.includes(id))) { s.eating = true; ui.dim(id); g.serve(id, from); } else { miss++; g.save.level = YF.Challenge.level(g.save.level, false); g.store(); A.sfx('again'); ui.dim(id); if (miss > 1) ui.point(q.set.find((x) => q.ok(x) && (q.kind !== 'two' || need.includes(x)))); g.flow.run([s.act('nope')], () => f.stop()); } };
						g.onAte = (food) => { s.eating = false; if (q.kind === 'two') { need = need.filter((x) => x !== food.id); ui.ask(q, need); if (need.length) return; } stars++; if (!miss) g.save.level = YF.Challenge.level(g.save.level, true); g.store(); ui.stars(stars, 5); g.fx('star', null, 12); if (stars < 5) ask(); else { ui.ask(null); ui.choose(null); s.feeds = false; g.onAte = null; g.learn('album', 'challenge'); s.run([s.call(() => { A.sfx('win'); s.room.stage('show'); A.mood('dance'); g.fx('confetti', null, 40); }), s.act('up'), s.act('Dance'), s.act('Laugh'), s.call(() => g.stopSurprise())]); } };
			s.off = () => { ui.ask(null); ui.stars(0, 0); }; ask();
		}
	};
	// shows a pattern, waits for the same pattern back. Longer after a success; after a miss he shows it again and lights up the first one
	function follow(s, items, word, most) {
		const {g, f, ui} = s; let n = 2, seq = [], pos = 0, open = false, misses = 0; const list = items.map((i) => ({id: i.id, icon: i.icon, food: i.food, label: i.label}));
		const by = (id) => items.find((i) => i.id === id);
		const show = () => { open = false; pos = 0; s.run([s.wait(0.45), ...seq.flatMap((id) => { let done = false; const it = by(id); return [{s: 'perform', d: it.slow ? 0 : 0.62, on: () => { done = !it.slow; ui.light(id); it.play(() => { done = true; }); }, until: () => done}, s.wait(0.12)]; }), s.call(() => { open = true; f.look(0, 0); g.close = 0; if (misses > 1) ui.point(seq[0]); })]); };
		const deal = () => { seq = []; while (seq.length < n) { const id = items[Math.floor(Math.random() * items.length)].id; if (seq[seq.length - 1] !== id || Math.random() < 0.25) seq.push(id); } show(); };
		const pick = (id) => { if (!open) return; const it = by(id); ui.light(id); if (seq[pos] === id) { pos++; f.stop(); it.play(() => {}); if (pos === seq.length) { open = false; misses = 0; const last = n >= most; s.run([s.wait(it.slow ? 1.1 : 0.5), s.call(() => { A.sfx('win'); g.fx('star', null, 8); ui.stars(n - 1, most - 1); }), s.act(last ? 'clap' : 'Yum'), s.call(() => { if (last) s.win(); else { n++; deal(); } })]); } else if (misses > 1) ui.point(seq[pos]); }
			else { misses++; open = false; A.sfx('again'); if (misses > 2 && n > 2) { n--; seq.length = n; } s.run([s.act('fake'), s.call(show)]); } };
		ui.say(word); ui.stars(0, most - 1); ui.choose(list, pick, {keep: true}); s.off = () => ui.stars(0, 0);
		s.run([s.act('nod'), s.call(deal)]);
	}

	Object.assign(YF, {SHOWS, lemonFace, follow});
	// the list for the picture buttons: id, Arabic, English, the picture
	YF.SURPRISES = [
		['challenge', 'ماذا يريد فارس؟', 'What does Fares want?', {icon: 'think'}], ['moustache', 'الشارب الهارب', 'The runaway moustache', {food: ['milk', 'choc']}], ['telescope', 'منظار الدونات', 'Doughnut telescope', {food: ['donut']}], ['bakery', 'مخبز القبعة', 'The hat bakery', {wear: 'chef'}], ['shylemon', 'الليمونة الخجولة', 'The shy lemon', {food: ['lemon']}],
		['orchestra', 'أوركسترا المطبخ', 'Kitchen orchestra', {food: ['carrot', 'corn']}], ['pocket', 'الجيب السحري', 'The secret pocket', {wear: 'abaya'}], ['moon', 'قمر البسكويت', 'The cracker moon', {food: ['biscuit']}], ['parade', 'موكب الفواكه', 'The fruit parade', {food: ['orange', 'apricot']}],
		['soupcloud', 'غيمة الشوربة', 'The soup cloud', {food: ['lentil']}], ['mirror', 'قلّدني', 'Copy me', {icon: 'clap'}], ['apron', 'المريول الراقص', 'The dancing apron', {wear: 'apron'}], ['cups', 'أين الفراولة؟', 'Where is the berry?', {food: ['berry']}]
	].map(([id, ar, en, pic]) => ({id, ar, en, pic}));
	YF.startSurprise = (g, id) => {
		if (!SHOWS[id]) throw Error('Unknown surprise ' + id);
		if (g.surprise) g.stopSurprise(); g.flow.cancel(); g.dropFood(); g.clothUp(); g.tool(null); g.f.stop(); g.wake(); g.queue = null; g.close = 0; YF.once(id);
		const s = g.surprise = new Show(g, id); g.ui.surpriseOn(id); SHOWS[id](s); A.mood(s.mood); return s;
	};
	// things that set a surprise off by themselves while playing
	let crunch = 0, fruit = 0;
	YF.foodSurprise = (g, food) => {
		const on = g.outfit.on; crunch = food.texture === 'crunchy' ? crunch + 1 : 0; fruit = food.cat === 'fruit' ? fruit + 1 : 0;
		const id = food.id === 'stack' && on.hat === 'chef' ? 'bakery' : crunch >= 3 ? 'orchestra' : fruit >= 3 ? 'parade' : food.id === 'lemon' ? 'shylemon' : food.id === 'berry' ? 'cups' : food.id === 'lentil' ? 'soupcloud' : null;
		return id && YF.once(id) ? id : null;
	};
})();
