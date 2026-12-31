/* The challenges, on the same Show helpers as the surprises. Every win makes the next go of that challenge a little harder (three steps). Nobody loses: a miss costs a moment, not the game. */
(function () {
	'use strict';
	const YF = window.YF, T = window.THREE, A = YF.Audio, I = YF.CH_I, SHOWS = YF.SHOWS, TAU = Math.PI * 2, {sin, cos, min, max, abs} = Math;
	const V = (x, y, z) => new T.Vector3(x, y, z), v = V(), w = V(), clamp = (x, a, b) => min(b, max(a, x)), ease = (k) => k * k * (3 - 2 * k), rnd = (a, b) => a + Math.random() * (b - a);
	const shuffle = (l) => { l = l.slice(); for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; }, some = (l, n) => shuffle(l).slice(0, n);
	const plain = YF.FOODS.filter((f) => !YF.VARIANTS.includes(f.id)), solid = plain.filter((f) => f.cat !== 'drink' && f.tool !== 'spoon').map((f) => f.id), ids = (l) => l.map((f) => f.id);
	const level = (s) => min(3, s.g.save.album[s.id] || 0), progress = (s, n, need) => s.ui.stars(Math.floor(n / need * 5 + 0.001), 5);
	const aim = (s, z, fn) => { const go = (e) => { fn(s.room.unproject(e.clientX, e.clientY, z, v)); return true; }; s.down = go; s.swipe = go; };
	const arrows = (s, fn) => s.ui.choose([{id: -1, icon: 'left', label: 'left'}, {id: 1, icon: 'right', label: 'right'}], fn, {keep: true, order: 'ltr'}); // for hands that cannot drag
	const board = (s, y, z) => { const b = s.kit((k) => k.slab('#d3965a', [0, 0, 0], [0.46, 0.018, 0.15], 0.008, {k: 'wood', f: '#c4864a', r: 0.55}), V(0, y, z)); s.f.reach('L', V(0.205, y - 0.02, z)); s.f.reach('R', V(-0.205, y - 0.02, z)); return b; };
	// question, pictures, answer. make(round) gives {before: steps, choices, right, good: steps}
	function quiz(s, word, rounds, make) {
		const {g, f, ui} = s; let n = 0, q = null, open = false, miss = 0;
		const next = () => { q = s.q = make(n); miss = 0; ui.choose(null); s.run([...q.before, s.call(() => { ui.say(word); open = true; ui.choose(q.choices, pick, {keep: true, order: q.order}); })]); };
		const pick = (id) => { if (!open) return; if (id === q.right) { open = false; n++; A.sfx('win'); ui.light(id); ui.stars(n, rounds); g.fx('star', null, 7); s.run([...q.good, s.call(() => (n < rounds ? next() : s.win()))]); } else { miss++; A.sfx('again'); ui.dim(id); if (miss > 1) ui.point(q.right); f.stop(); f.do('nope'); } };
		ui.stars(0, rounds); s.run([s.act('nod'), s.call(next)]);
	}

	Object.assign(SHOWS, {
		/* food falls from the sky; the basket follows the finger. A caught sock lands on his head */
		rain(s) {
			const {g, f, ui, room} = s, lv = level(s), need = 6 + lv * 2, y = 0.6, z = 0.27, sky = 1.42 + (g.tailor.tall || 0); s.tall = 0.32 + (g.tailor.tall || 0); s.mood = 'dance'; let want = 0, got = 0, t = 0.2, live = false;
			const basket = s.kit((k) => { k.lathe('#dca45c', [0, 0, 0], [[0, 0], [0.058, 0], [0.084, 0.066], [0.09, 0.072], [0.081, 0.068], [0.056, 0.008], [0, 0.008]], {k: 'knit', r: 0.95, seg: 32}); k.ring('#c4864a', [0, 0.071, 0], 0.087, 0.006, {a: [1.5708, 0, 0], k: 'knit'}); }, V(0, y, z));
			const drops = s.drops = some(solid, 5).map((id) => s.food(id, V(0, -5, z), 0.036)); for (let i = 0; i < 1 + (lv > 0); i++) { const o = s.kit((k) => { k.tube(['#5fa9cf', '#d94f33'][i], [[0, 0.045, 0], [0, 0, 0], [0.012, -0.022, 0], [0.045, -0.03, 0]], 0.0165, {n: 20, seg: 10, k: 'stripes', f: '#fff6e6', r: 1}); k.ring('#fff6e6', [0, 0.046, 0], 0.0145, 0.005, {a: [1.5708, 0, 0]}); }, V(0, -5, z)); o.userData.sock = true; drops.push(o); }
			s.tick = (dt) => {
				g.busyFor = 1; basket.position.x += (want - basket.position.x) * min(1, dt * 15); basket.rotation.z = clamp((basket.position.x - want) * 1.5, -0.25, 0.25); f.reach('L', w.set(basket.position.x + 0.083, y + 0.03, z), 0, 24); f.reach('R', w.set(basket.position.x - 0.083, y + 0.03, z), 0, 24);
				let low = null; for (const o of drops) { const u = o.userData; if (u.hat > 0) { u.hat -= dt; s.head(o.position).add(w.set(0, 0.07 + (g.tailor.tall || 0), 0)); if (u.hat <= 0) { o.position.y = -5; u.on = false; } continue; } if (!u.on) continue; const was = o.position.y; o.position.y -= (0.4 + lv * 0.09) * dt; o.rotation.z += dt * u.spin; if (!low || o.position.y < low.position.y) low = o;
					if (live && was > y + 0.05 && o.position.y <= y + 0.05 && abs(o.position.x - basket.position.x) < 0.088) { u.on = false; if (u.sock) { u.hat = 1.7; u.on = true; got = max(0, got - 1); A.sfx('boing'); f.do('fake'); } else { o.position.y = -5; got++; A.sfx('pop'); A.sfx('bell', {n: got % 3}); g.fx('star', v.set(basket.position.x, y + 0.09, z), 4); if (got >= need) { live = false; drops.forEach((q) => { q.visible = false; }); s.win(); } } progress(s, got, need); }
					else if (o.position.y < 0.03) { u.on = false; if (!u.sock) { A.sfx('drop'); room.burst('chunk', {n: 5, at: v.copy(o.position).setY(0.05), vel: [0, 0.6, 0], size: 0.008, life: 0.7, colors: ['#e8b25a', '#fff1d6']}); } o.position.y = -5; } }
				if (low) g.lookAt(low.position, 9); t -= dt; if (live && t <= 0) { t = 1.2 - lv * 0.17; const free = drops.filter((o) => !o.userData.on), o = free[Math.floor(Math.random() * free.length)]; if (o) { o.position.set(rnd(-0.19, 0.19), sky, z); o.userData.on = true; o.userData.spin = rnd(-2, 2); } }
			};
			aim(s, z, (p) => { want = clamp(p.x, -0.19, 0.19); }); progress(s, 0, need); s.run([s.act('nod'), s.call(() => { live = true; ui.say('rain'); arrows(s, (d) => { want = clamp(want + d * 0.095, -0.19, 0.19); }); })]);
		},
		/* a tower of pancakes on his head: the next one swings, a tap lets go */
		tower(s) {
			const {g, f, ui, room} = s, lv = level(s), need = 5 + lv, H = 0.023, hat = g.tailor.tall || 0; s.tall = 0.34 + hat + need * H; s.mood = 'sneaky'; let cur = null, state = '', last = 0, n = 0, vy = 0, T0 = 0, live = false;
			const st = s.kit((k) => k.lathe('#fff6e6', [0, 0, 0], [[0.092, 0.012], [0.06, 0.001], [0, 0]], {r: 0.25, seg: 36}), V()), cake = () => s.kit((k) => { k.cyl('#e3a857', [0, 0, 0], 0.068, 0.066, H * 0.92, {k: 'bread', r: 0.85, seg: 36}); k.cyl('#b9702c', [0, H * 0.47, 0], 0.062, 0.064, 0.002, {k: 'bread', r: 0.8, seg: 36}); }, V(0, 9, 0));
			const base = () => s.head(w).y + hat + 0.012, fresh = () => { cur = cake(); state = 'swing'; T0 = 0; };
			s.tick = (dt) => {
				g.busyFor = 1; s.head(st.position).add(w.set(0, hat, 0)); st.rotation.z += (-last * 0.7 + sin(g.t * 2.3) * 0.006 * n - st.rotation.z) * min(1, dt * 5); if (!cur) return; T0 += dt; const x0 = st.position.x, top = base() + 0.012 + n * H;
				if (state === 'swing') { cur.position.set(x0 + sin(T0 * (1.9 + lv * 0.35)) * 0.17, top + 0.17, 0); cur.rotation.z = -cos(T0 * (1.9 + lv * 0.35)) * 0.12; s.off0 = cur.position.x - x0 - last; }
				else { vy += 3.4 * dt; cur.position.y -= vy * dt; cur.rotation.z *= 0.9; if (state === 'fall' && cur.position.y <= top) { let d = cur.position.x - x0 - last; if (abs(d) < 0.056 - lv * 0.005) { const neat = abs(d) < 0.014; if (neat) d = 0; last += d; st.add(cur); s.props.splice(s.props.indexOf(cur), 1); cur.position.set(last, 0.024 + n * H, 0); cur.rotation.z = 0; n++; cur = null; progress(s, n, need); A.sfx('boing'); A.sfx('bell', {n: n % 3}); if (neat) g.fx('star', v.set(x0, top, 0.05), 7); if (n >= need) { live = false; s.win(); } else fresh(); } else { state = 'miss'; A.sfx('again'); f.do('fake'); cur.userData.v = Math.sign(d) * 0.25; } }
					if (state === 'miss') { cur.position.x += cur.userData.v * dt; cur.rotation.z -= cur.userData.v * dt * 20; if (cur.position.y < 0.04) { A.sfx('drop'); s.drop(cur); fresh(); } } }
				if (cur && !f.act) g.lookAt(cur.position, 8);
			};
			const go = () => { if (live && state === 'swing') { state = 'fall'; vy = 0; A.sfx('whoosh'); } return true; }; s.down = go; progress(s, 0, need);
			s.run([s.act('hat'), s.call(() => { live = true; fresh(); ui.say('tower'); ui.choose([{id: 'go', icon: 'letgo', label: 'letgo'}], go, {keep: true}); })]);
		},
		/* cheeky lemons pop up from behind him. Later an orange joins in, and that one is a friend */
		lemons(s) {
			const {g, f, ui, room} = s, lv = level(s), need = 8 + lv * 2, up = g.tailor.tall || 0; s.tall = 0.12 + up; let got = 0, t = 0.5, live = false, at = -1, k = 0, hold = 0, hit = 0; const lemon = s.kit((q) => YF.lemonFace(q), V(0, -5, 0)), friend = s.kit((q) => YF.lemonFace(q, '#f08a24'), V(0, -5, 0)); for (const o of [lemon, friend]) o.scale.setScalar(1.55);
			const holes = [[[0.07, 0.72], [0.205, 0.87]], [[-0.07, 0.72], [-0.205, 0.87]], [[0, 0.95], [0, 1.085 + up]], [[0.05, 0.42], [0.21, 0.47]], [[-0.05, 0.42], [-0.21, 0.47]], [[0.05, 0.2], [0.19, 0.2]], [[-0.05, 0.2], [-0.19, 0.2]]]; let who = lemon;
			s.tick = (dt) => {
				g.busyFor = 1; if (!live) return; t -= dt;
				if (at < 0) { if (t <= 0) { let n; do n = Math.floor(Math.random() * holes.length); while (n === s.lastHole); at = s.lastHole = n; who = lv > 0 && Math.random() < 0.28 ? friend : lemon; s.who = who === lemon ? lemon : null; k = 0; hit = 0; hold = 1.55 - lv * 0.24; A.sfx('pop'); } return; }
				hold -= dt; const out = hold > 0 && !hit; k = clamp(k + (out ? dt * 7 : -dt * 6), 0, 1); const [a, b] = holes[at], e = ease(k); who.position.set(a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, -0.13); who.rotation.z = sin(g.t * 9) * 0.12; const q = hit ? 0.5 : 0; who.scale.set(1.55 * (1 + q * 0.6), 1.55 * (1 - q), 1.55); if (!f.act) g.lookAt(who.position, 12);
				if (!out && k <= 0) { who.position.y = -5; at = -1; s.who = null; t = rnd(0.2, 0.6); }
			};
			s.down = (e) => { if (!live || at < 0 || hit || k < 0.25) return true; room.project(who.position, v); if (Math.hypot(v.x - e.clientX, v.y - e.clientY) > max(62, 0.075 * room.h)) return true; hit = 1; s.who = null;
				if (who === lemon) { got++; A.sfx('squeak', {side: got % 2}); A.sfx('bell', {n: got % 3}); room.burst('drop', {n: 7, at: who.position, vel: [0, 0.6, 0.2], size: 0.008, life: 0.7, colors: ['#ffe45c', '#fff3a8'], push: 0.4}); if (got % 4 === 0) f.do('Laugh'); progress(s, got, need); if (got >= need) { live = false; lemon.position.y = friend.position.y = -5; s.win(); } } else { A.sfx('again'); f.do('nope'); } return true; };
			progress(s, 0, need); s.run([s.act('peek'), s.call(() => { live = true; ui.say(lv ? 'oranges' : 'lemons'); })]);
		},
		/* soap bubbles with food inside; pop only what he asks for */
		bubbles(s) {
			const {g, f, ui, room} = s, lv = level(s), need = 5 + lv * 2, cat = some(['fruit', 'veg', 'bakery'], 1)[0], good = some(plain.filter((x) => x.cat === cat).map((x) => x.id), 3), bad = some(plain.filter((x) => x.cat !== cat && x.cat !== 'drink' && x.tool !== 'spoon').map((x) => x.id), 3); s.mood = 'calm'; s.tall = 0.1 + (g.tailor.tall || 0); let got = 0, live = false;
			const all = s.bubs = shuffle([...good, ...bad]).map((id, i) => { const b = s.kit((k) => k.ball('#dff3ff', [0, 0, 0], 0.056, {r: 0.05}), V(), {clear: 0.28}), o = YF.makeFood(id); o.scale.setScalar(0.034); b.add(o); b.userData.yes = good.includes(id); b.userData.i = i; return b; });
			const wide = () => clamp(room.visW * (1 - 2 * max(room.safe.left, room.safe.right) / room.w) / 2 - 0.06, 0.2, 0.42), start = (b, y) => { const side = b.userData.i % 2 ? 1 : -1; b.position.set(side * rnd(0.19, wide()), y, 0.12); b.userData.x = b.position.x; b.userData.v = (0.14 + lv * 0.045) * rnd(0.85, 1.25); b.visible = true; }; all.forEach((b) => start(b, -0.1 - Math.floor(b.userData.i / 2) * 0.42));
			s.tick = (dt) => { g.busyFor = 1; if (!live) return; for (const b of all) { b.position.y += b.userData.v * dt; b.position.x = b.userData.x + sin(g.t * 1.4 + b.userData.i * 2) * 0.015; b.rotation.z = sin(g.t + b.userData.i) * 0.25; if (b.position.y > 1.3 + (g.tailor.tall || 0)) start(b, -0.08); } if (!f.act) g.lookAt(all[Math.floor(g.t / 2) % 6].position, 4); };
			s.down = (e) => { if (!live) return true; let best = null, d = 1e9; for (const b of all) { if (!b.visible) continue; room.project(b.position, v); const q = Math.hypot(v.x - e.clientX, v.y - e.clientY); if (q < d) { d = q; best = b; } } if (!best || d > max(56, 0.062 * room.h)) return true; const p = best.position; A.sfx('pop'); room.burst('bubble', {n: 7, at: p, vel: [0, 0.2, 0], g: -0.3, size: 0.011, life: 0.7, spread: 0.04, push: 0.35, colors: ['#ffffff', '#dff3ff', '#ffe3ee']}); if (best.userData.yes) { got++; A.sfx('bell', {n: got % 3}); if (got % 3 === 0) f.do('Yum'); progress(s, got, need); } else { A.sfx('sneeze'); f.do('Sneeze'); } start(best, -0.08 - Math.random() * 0.2); if (got >= need) { live = false; all.forEach((b) => { b.visible = false; }); ui.ask(null); s.win(); } return true; };
			s.off = () => ui.ask(null); ui.ask({kind: 'cat', key: cat}, [cat]); progress(s, 0, need); s.run([s.act('blow'), s.call(() => { live = true; })]);
		},
		/* an orange on a tray that will not sit still: it rolls towards the finger */
		balance(s) {
			const {g, f, ui, room} = s, lv = level(s), need = 9 + lv * 3, y = 0.56, z = 0.25, r = 0.036, b = board(s, y, z), o = s.food('orange', V(0, y + 0.01 + r, z), r); let tilt = 0, want = 0, x = 0, vx = 0, t = 0, live = false, falling = 0; s.mood = 'sneaky'; s.ball = () => [x, vx];
			s.tick = (dt) => {
				g.busyFor = 1; tilt += (want - tilt) * min(1, dt * 9); b.rotation.z = -tilt; const c = cos(tilt), n = sin(tilt); f.reach('L', w.set(0.205 * c, y - 0.02 - 0.205 * n, z), 0, 24); f.reach('R', w.set(-0.205 * c, y - 0.02 + 0.205 * n, z), 0, 24); if (!live) return;
				if (falling) { falling += dt; o.position.x += vx * dt; o.position.y -= falling * 2.6 * dt; if (o.position.y < 0.04) { A.sfx('drop'); falling = 0; x = vx = want = 0; } return; }
				const push = (0.16 + lv * 0.07) * (sin(g.t * 1.7) + sin(g.t * 2.9 + 1) * 0.8 + sin(g.t * 0.8 + 4)); vx += (tilt * 2.6 + push) * dt; vx *= 1 - 0.35 * dt; x += vx * dt; o.position.set(x * c, y + 0.01 + r - x * n, z); o.rotation.z = -x / r; t += dt; g.lookAt(o.position, 14); f.ext[I.BrowKnit] = min(0.6, abs(x) * 4); f.ext[I.JawOpen] = max(0, abs(x) - 0.12) * 4; progress(s, t, need);
				if (abs(x) > 0.225) { falling = 0.01; f.ext.fill(0); A.sfx('wow'); f.do('Surprise'); t = max(0, t - 1.5); } else if (t >= need) { live = false; f.ext.fill(0); f.reach('L', null); f.reach('R', null); s.tick = null; s.drop(b); s.drop(o); s.win(); }
			};
			aim(s, z, (p) => { want = clamp(p.x * 1.5, -0.3, 0.3); }); s.up = () => { want = 0; }; s.nudge = (d) => { want = clamp(d, -0.3, 0.3); }; progress(s, 0, need);
			s.run([s.act('nod'), s.call(() => { live = true; ui.say('balance'); arrows(s, (d) => { want = clamp(want + d * 0.12, -0.3, 0.3); }); })]);
		},
		/* a cloth comes down, one food is gone, and his cheeks are very full */
		missing(s) {
			const {g, f} = s, lv = level(s), y = 0.5, z = 0.25; board(s, y, z); const cloth = s.kit((k) => { k.slab('#fff1d6', [0, 0, 0], [0.45, 0.1, 0.012], 0.005, {k: 'checks', f: '#e2703a', r: 0.95}); }, V(0, -5, z + 0.075)); let set = [];
			quiz(s, 'eaten', 3, (n) => { set.forEach((o) => s.drop(o)); const many = min(5, 3 + Math.floor((lv + n) / 2)), pickd = some(solid, many + 2), here = pickd.slice(0, many), gone = here[Math.floor(Math.random() * many)], R = many > 4 ? 0.031 : 0.036; set = here.map((id, i) => { const o = s.food(id, V((i - (many - 1) / 2) * 0.42 / many, y + 0.012 + R * 0.95, z), R); o.userData.id = id; return o; });
				return {right: gone, choices: shuffle(lv + n > 1 ? [gone, ...pickd.slice(many)] : [gone, ...some(here.filter((q) => q !== gone), 2)]).map((id) => ({id, food: id})),
					before: [s.wait(2.6 - lv * 0.25, (k) => g.lookAt(v.set(sin(k * 6) * 0.2, y, z), 6)), s.move(cloth, V(0, 0.2, z + 0.085), V(0, y + 0.055, z + 0.085), 0.4, 0, () => A.sfx('cloth')), s.wait(0.55, null, () => { A.sfx('chew', {texture: 'crunchy'}); set.find((o) => o.userData.id === gone).visible = false; f.ext[I.CheekPuff] = 1; f.ext[I.Pucker] = 0.3; }), s.move(cloth, null, V(0, 0.2, z + 0.085), 0.35, 0, () => A.sfx('whoosh')), s.call(() => { cloth.position.y = -5; f.look(0.5, -0.3); })],
					good: [s.call(() => { A.sfx('swallow'); f.ext.fill(0); }), s.act('Laugh')]}; });
		},
		/* only the shadow shows. The right answer turns the light on */
		shadow(s) {
			const lv = level(s), g = s.g, dark = new T.MeshBasicMaterial({color: '#5a3a22'}); s.tall = 0.34 + (g.tailor.tall || 0); let o = null; const y = 1.235 + (g.tailor.tall || 0), all = plain.filter((f) => f.tool !== 'spoon'); const drop = () => { if (o) { o.traverse((m) => { if (m.userData.real) { m.material = m.userData.real; m.userData.real = null; } }); s.drop(o); o = null; } }; s.off = () => dark.dispose(); const stop = s.stop.bind(s); s.stop = () => { drop(); stop(); }; s.tick = (dt) => { if (o && !o.userData.lit) o.rotation.y = sin(g.t * 1.3) * 0.35; };
			quiz(s, 'shadow', 4 + min(1, lv), (n) => { drop(); const f = some(all, 1)[0], near = lv + n > 2 ? all.filter((q) => q !== f && q.cat === f.cat) : all.filter((q) => q.cat !== f.cat); o = s.food(f.id, V(0, y, 0), 0.001); o.traverse((m) => { if (m.isMesh) { m.userData.real = m.material; m.material = dark; m.castShadow = false; } });
				return {right: f.id, choices: shuffle([f.id, ...some(ids(near), 2 + min(2, Math.floor((lv + n) / 2)))]).map((id) => ({id, food: id})), before: [s.wait(0.5, (k) => { o.scale.setScalar(0.085 * ease(k)); }, () => { A.sfx('pop'); s.f.do('think'); s.f.look(0, -0.8); })],
					good: [s.wait(0.9, (k) => { o.userData.lit = true; o.rotation.y = ease(k) * TAU; }, () => { o.traverse((m) => { if (m.userData.real) { m.material = m.userData.real; m.userData.real = null; } }); A.sfx('surprise'); s.f.do('up'); }), s.wait(0.5)]}; });
		},
		/* four things, one is from somewhere else */
		odd(s) {
			const lv = level(s), {g} = s, was = {...g.outfit.on}, hats = ['cap', 'bunny', 'crown', 'melonhat', 'boots', 'ducks', 'bigglasses', 'umbrella']; s.off = () => { g.outfit.load(was); g.dressUp(); };
			quiz(s, 'odd', 5, (n) => { const cat = some(['fruit', 'veg', 'bakery', 'sweet', 'drink'], 1)[0], three = some(ids(plain.filter((f) => f.cat === cat)), 3), thing = lv + n < 3, x = thing ? some(hats, 1)[0] : some(ids(plain.filter((f) => f.cat !== cat && f.cat !== 'levant' && !(cat === 'fruit' && f.cat === 'veg') && !(cat === 'bakery' && f.cat === 'sweet') && !(cat === 'sweet' && f.cat === 'bakery'))), 1)[0];
				return {right: x, choices: shuffle([...three, x]).map((id) => (thing && id === x ? {id, wear: id} : {id, food: id})), before: [s.act('think', {speed: 1.4})], good: thing ? [s.call(() => { g.outfit.load(was); g.outfit.wear(x); g.dressUp(); g.tailor.kick = 0.8; A.sfx('cloth'); }), s.act('Laugh')] : [s.act('clap')]}; });
		},
		/* they hop onto the tray one by one; how many are there? Later some hop off again */
		count(s) {
			const {g, f} = s, lv = level(s), y = 0.5, z = 0.25; board(s, y, z); let set = []; const clear = () => { set.forEach((o) => s.drop(o)); set = []; };
			quiz(s, 'count', 4, (n) => { clear(); const id = some(['cherry', 'apple', 'orange', 'berry', 'apricot', 'cookie', 'tomato'], 1)[0], many = 1 + Math.floor(Math.random() * 2) + min(4, n + lv), away = lv > 1 && many > 2 ? 1 : 0, left = many - away, R = 0.03; const steps = [];
				for (let i = 0; i < many; i++) steps.push(s.wait(0.4, (k) => { const o = set[i], x = (i - (many - 1) / 2) * min(0.1, 0.42 / many); o.position.set(x * k + 0.3 * (1 - k), y + 0.01 + R + sin(k * Math.PI) * 0.13, z); g.lookAt(o.position, 14); if (k === 1 && !o.userData.in) { o.userData.in = 1; A.sfx('bell', {n: i % 3}); } }, () => { set.push(s.food(id, V(0.3, y, z), many > 5 ? 0.027 : R)); }), s.wait(0.12)); if (away) steps.push(s.wait(0.6, (k) => { const o = set[many - 1]; o.position.x += 0.008; o.position.y = y + 0.04 + sin(k * 3.1) * 0.12 - k * k * 0.5; o.visible = k < 0.95; }, () => A.sfx('boing')));
				const opts = new Set([left]); while (opts.size < 3 + (lv > 1)) opts.add(max(1, left + Math.floor(rnd(-2, 3)) || 1) + (left < 2 && Math.random() < 0.5 ? 2 : 0));
				return {right: left, order: 'ltr', choices: [...opts].sort((a, b) => a - b).map((q) => ({id: q, num: q})), before: steps, good: [...Array.from({length: left}, (_, i) => s.wait(0.24, (k) => { set[i].position.y = y + 0.01 + R + sin(k * Math.PI) * 0.05; }, () => A.sfx('perc', {n: i % 4}))), s.act('Yum')]}; });
		},
		/* a picture of an outfit: find the pieces. Later the picture hides and he has to be dressed from memory */
		outfit(s) {
			const {g, f, ui} = s, lv = level(s), was = {...g.outfit.on}; s.mood = 'play'; let need = [], round = 0, open = false, miss = 0, hide = 0; g.room.stage('dress'); s.off = () => { ui.ask(null); g.outfit.load(was); g.dressUp(); };
			const by = {}; for (const it of Object.values(YF.ITEMS)) if (it.id !== 'thobe' && it.id !== 'gardener') (by[it.slot] || (by[it.slot] = [])).push(it.id); // these two cover other slots
			s.tick = (dt) => { if (hide > 0) { hide -= dt; if (hide <= 0) { ui.ask(null); ui.say('outfit'); A.sfx('whoosh'); } } };
			const deal = () => { g.outfit.on = {}; g.dressUp(); miss = 0; const slots = some(['hat', 'top', 'outer', 'shoes', 'hand', 'face', 'bottom'], min(4, 2 + Math.floor((lv + round) / 2))); need = slots.map((q) => some(by[q], 1)[0]); s.need = need; const others = some(slots.flatMap((q) => by[q]).filter((q) => !need.includes(q)), slots.length + 1), set = shuffle([...need, ...others]); ui.ask({kind: 'wear'}, need); s.run([s.act('spin'), s.call(() => { open = true; hide = lv + round > 1 ? 2.6 : 0; ui.choose(set.map((id) => ({id, wear: id})), pick, {keep: true}); if (!hide) ui.say('outfit'); })]); };
			const pick = (id) => { if (!open) return; if (need.includes(id)) { need = s.need = need.filter((q) => q !== id); g.outfit.wear(id); g.dressUp(); g.tailor.kick = 0.8; A.sfx('cloth'); A.sfx('pop'); ui.dim(id); if (need.length) { f.stop(); f.do('nod'); } else { open = false; hide = 0; ui.ask(null); ui.stars(++round, 3); A.sfx('win'); g.fx('star', null, 10); s.run([s.act(YF.ITEMS[id].gag), s.act('up'), s.call(() => (round < 3 ? deal() : s.win()))]); } } else { miss++; ui.dim(id); A.sfx('again'); f.stop(); f.do('nope'); if (miss > 1) ui.point(need[0]); } };
			ui.stars(0, 3); deal();
		}
	});

	Object.assign(SHOWS, {
		/* the sparkle sweeps past his open mouth; a tap throws popcorn at it */
		popcorn(s) {
			const {g, f, ui, room} = s, lv = level(s), need = 5 + lv, z = 0.2, from = V(0.3, 0.5, 0.24); s.mood = 'play'; let n = 0, t = 0, live = false, fly = null, k = 0; const M = V(), to = V(), a = V();
			s.kit((q) => { q.lathe('#fff6e6', [0, 0, 0], [[0, -0.07], [0.042, -0.07], [0.058, 0.03], [0.054, 0.03], [0.04, -0.06], [0, -0.06]], {k: 'stripes', f: '#e2553c', r: 0.8, seg: 32}); for (let i = 0; i < 14; i++) { const b = i * 2.4, r = 0.012 * Math.sqrt(i); q.ball(i % 3 ? '#fff3cf' : '#ffe08a', [cos(b) * r, 0.03 + (14 - i) * 0.0016, sin(b) * r], 0.013, {k: 'crumb', r: 0.9}); } }, from);
			const corn = s.kit((q) => { for (const [x, y, c] of [[0, 0, '#fff3cf'], [0.011, 0.006, '#fffaf0'], [-0.01, 0.007, '#ffe9a8'], [0.002, -0.009, '#fffaf0']]) q.ball(c, [x, y, 0], 0.0115, {k: 'crumb', r: 0.9}); }, V(0, -5, z)), spot = s.kit((q) => q.plate('#ffc93c', [0, 0, 0], Array.from({length: 10}, (_, i) => { const b = i * TAU / 10 + TAU / 4, r = i % 2 ? 0.011 : 0.024; return [cos(b) * r, sin(b) * r]; }), 0.006, {bevel: 0.002, r: 0.3}), V(0, -5, z)); room.glow(spot, '#ffd98a', 0.1);
			s.tick = (dt) => {
				g.busyFor = 1; f.node('MouthSocket').getWorldPosition(M); if (!live) return; t += dt; s.off0 = sin(t * (1.7 + lv * 0.4)) * 0.17;
				if (!fly) { spot.position.set(M.x + s.off0, M.y, z); spot.rotation.z = t * 2; if (!f.act) { f.ext[I.JawOpen] = 0.75; f.ext[I.BrowUp] = 0.5; g.lookAt(spot.position, 10); } return; }
				k += dt / (fly === 'go' ? 0.5 : 0.7);
				if (fly === 'go') { corn.position.lerpVectors(from, to, min(1, k)); corn.position.y += sin(min(1, k) * Math.PI) * 0.17; corn.rotation.z += dt * 12; if (!f.act) g.lookAt(corn.position, 16); if (k < 1) return; if (abs(to.x - M.x) < 0.042 - lv * 0.004) { n++; corn.position.y = -5; fly = null; f.ext.fill(0); A.sfx('bite', {texture: 'crunchy'}); A.sfx('bell', {n: n % 3}); room.burst('chunk', {n: 5, at: M, vel: [0, 0.3, 0.3], size: 0.007, life: 0.7, colors: ['#fff3cf', '#ffe08a']}); progress(s, n, need); if (n >= need) { live = false; spot.position.y = -5; s.win(); } else f.do('crunch', {speed: 1.7}); } else { fly = 'off'; k = 0; a.copy(corn.position); A.sfx('boing'); f.ext.fill(0); f.do('fake', {speed: 1.6}); } }
				else { corn.position.set(a.x + Math.sign(a.x - M.x) * k * 0.16, a.y + sin(k * 2.2) * 0.12 - k * k * 0.75, z + k * 0.08); if (k >= 1) { A.sfx('drop'); corn.position.y = -5; fly = null; } }
			};
			const go = () => { if (live && !fly) { fly = 'go'; k = 0; to.copy(spot.position); A.sfx('whoosh'); } return true; }; s.down = go; progress(s, 0, need);
			s.run([s.act('nod'), s.call(() => { live = true; ui.say('popcorn'); ui.choose([{id: 'go', icon: 'toss', label: 'toss'}], go, {keep: true}); })]);
		},
		/* hold to pour, let go at the green band */
		pour(s) {
			const {g, f, ui, room} = s, lv = level(s), need = 4, y = 0.5, z = 0.25, H = 0.17, tol = 0.12 - lv * 0.018; board(s, y, z); let n = 0, level0 = 0, goal = 0.6, on = false, live = false, snd = 0, wob = 0; const cols = ['#f28c28', '#e0405a', '#8a4fb0', '#7fb93c'];
			const juice = s.kit((k) => k.cyl('#ffffff', [0, 0.5, 0], 0.98, 1, 1, {r: 0.15, seg: 32}), V(0, y + 0.014, z)), band = s.kit((k) => k.cyl('#3fae6a', [0, 0, 0], 1, 1, 1, {r: 0.4, seg: 36}), V(0, y, z), {clear: 0.5}), stream = s.kit((k) => k.cyl('#ffffff', [0, 0.5, 0], 0.0065, 0.0065, 1, {r: 0.15}), V(0, -5, z));
			juice.children[0].material = juice.children[0].material.clone(); stream.children[0].material = juice.children[0].material; s.off = () => juice.children[0].material.dispose();
			s.kit((k) => k.lathe('#e6f5fb', [0, 0, 0], [[0, 0.004], [0.042, 0.004], [0.05, 0.19], [0.052, 0.19], [0.045, 0], [0, 0]], {r: 0.06, seg: 36}), V(0, y + 0.009, z), {clear: 0.34});
			const jug = s.kit((k) => { k.lathe('#fff6e6', [0, 0, 0], [[0, -0.06], [0.04, -0.06], [0.052, -0.02], [0.036, 0.04], [0.042, 0.062], [0.037, 0.062], [0.03, 0.04], [0, 0.03]], {k: 'stripes', f: '#5fa9cf', r: 0.35, seg: 32}); k.ring('#5fa9cf', [0.056, -0.004, 0], 0.03, 0.007, {r: 0.4}); k.ball('#fff6e6', [-0.043, 0.056, 0], [0.014, 0.008, 0.012]); }, V(0.115, y + 0.27, z));
			const fresh = () => { level0 = 0.02; goal = rnd(0.42, 0.82); juice.children[0].material.color.set(cols[n % 4]); band.scale.set(0.0525, tol * 2 * H, 0.0525); band.position.y = y + 0.014 + goal * H; };
			const judge = () => { if (!live || on) return; const d = level0 - goal; if (abs(d) <= tol) { live = false; n++; A.sfx('win'); ui.stars(n, need); g.fx('star', v.set(0, y + 0.2, z), 9); s.run([s.act('Yum', {speed: 1.4}), s.call(() => { if (n >= need) s.win(); else { fresh(); live = true; } })]); } };
			s.pour = (k) => { if (!live && k) return; const was = on; on = !!k; if (was && !on) judge(); }; s.gap = () => goal - level0; s.busy = () => !live;
			s.tick = (dt) => {
				g.busyFor = 1; if (on && live) { level0 += (0.3 + lv * 0.08) * dt; snd -= dt; if (snd <= 0) { snd = 0.42; A.sfx('blow'); } if (level0 > goal + tol + 0.03) { on = false; live = false; wob = 1; A.sfx('again'); room.burst('drop', {n: 16, at: v.set(0, y + 0.2, z), vel: [0, 0.9, 0.1], size: 0.011, life: 0.9, push: 0.5, colors: [cols[n % 4]]}); s.run([s.act('fake', {speed: 1.3}), s.call(() => { fresh(); live = true; })]); } }
				wob = max(0, wob - dt); juice.scale.set(0.0445, max(0.002, level0 * H), 0.0445); juice.rotation.z = sin(g.t * 24) * 0.05 * wob; const p = on && live; jug.rotation.z += ((p ? 1.15 : 0) - jug.rotation.z) * min(1, dt * 14); const top = y + 0.262, bot = y + 0.014 + level0 * H; stream.position.set(0.028, p && jug.rotation.z > 0.7 ? bot : -5, z); stream.scale.y = max(0.01, top - bot); if (!f.act) g.lookAt(v.set(0, bot, z), 9);
			};
			s.down = () => { s.pour(true); return true; }; s.up = () => s.pour(false); ui.stars(0, need);
			s.run([s.act('nod'), s.call(() => { fresh(); live = true; ui.say('pour'); ui.choose([{id: 'pour', icon: 'pour', label: 'pourIt'}], () => s.pour(!on), {keep: true}); })]); // the button: one tap starts, the next stops
		},
		/* fruit rides the rail in time with the song; tap when it is over the drum */
		drum(s) {
			const {g, f, ui, room} = s, lv = level(s), need = 10 + lv * 4, y = 0.6, z = 0.27, beat = A.BAR / 4, win = 0.36 - lv * 0.03, gap = 0.115; s.mood = 'dance'; let clock = 0, next = 4, got = 0, live = false, hit = 0; room.stage('show');
			s.kit((k) => { for (const q of [-0.02, 0.02]) k.tube('#d3965a', [[-0.36, y - 0.03, z + q], [0.36, y - 0.03, z + q]], 0.0045, {n: 2, k: 'wood', r: 0.6}); }, V());
			const pot = s.kit((k) => { k.cyl('#e2553c', [0, -0.045, 0], 0.056, 0.062, 0.08, {k: 'stripes', f: '#ffc93c', r: 0.5, seg: 36}); k.cyl('#fff6e6', [0, -0.002, 0], 0.06, 0.06, 0.008, {r: 0.6, seg: 36}); }, V(0, y - 0.045, z)), ring = s.kit((k) => k.ring('#ffc93c', [0, 0, 0], 0.036, 0.004, {m: 0.3, r: 0.3}), V(0, y, z)); room.glow(ring, '#ffd98a', 0.13);
			const notes = ['apple', 'orange', 'berry', 'lemon', 'tomato', 'peach'].map((id) => { const o = s.food(id, V(0, -5, z), 0.024); o.userData.at = -99; return o; }); s.off = () => { f.leanWant.set(0, 0, 0); };
			s.near = () => notes.find((o) => o.userData.on && abs(o.userData.at - clock) < 0.12);
			s.tick = (dt) => {
				g.busyFor = 1; hit = max(0, hit - dt * 5); const b = A.beat(); clock += dt / beat; if (b) { let d = (b.pos * 4 - clock) % 1; d -= Math.round(d); clock += d * dt * 1.2; } // his clock leans on the song's, but keeps going if the sound stops
				const p = clock % 1; if (!f.act) f.leanWant.set(0.05 * cos(p * TAU), 0, 0.05 * sin(clock * Math.PI)); pot.scale.set(1 + hit * 0.1, 1 - hit * 0.12, 1 + hit * 0.1); ring.scale.setScalar(1 + 0.12 * max(0, 1 - p * 3) + hit * 0.25);
				if (!live) return; f.reach('R', w.set(-0.075, y + 0.055 - hit * 0.075, z), 0, 26); f.reach('L', w.set(0.15, y - 0.09, z), 0, 14);
				if (next - clock < 3.4) { const o = notes.find((q) => !q.userData.on); if (o) { o.userData.on = true; o.userData.at = next; o.visible = true; o.scale.setScalar(0.024); } next += lv > 1 && Math.random() < 0.35 ? 1 : 2; }
				for (const o of notes) if (o.userData.on) { const d = o.userData.at - clock; o.position.set(d * gap, y + abs(sin(d * Math.PI)) * 0.02, z); o.rotation.z = d * 2; if (d < -1.2) { o.userData.on = false; o.position.y = -5; } }
			};
			const go = () => { if (!live) return true; hit = 1; let o = null; for (const q of notes) if (q.userData.on && abs(q.userData.at - clock) < win && (!o || abs(q.userData.at - clock) < abs(o.userData.at - clock))) o = q; if (!o) { A.sfx('cup'); return true; } o.userData.on = false; o.position.y = -5; got++; A.sfx('perc', {n: got % 4}); g.tailor.kick = 0.4; room.burst('note', {n: 3, at: v.set(0, y + 0.04, z), vel: [0, 0.7, 0], g: -0.5, size: 0.014, life: 1, push: 0.3, colors: ['#e2553c', '#ffc93c', '#5fa9cf']}); progress(s, got, need); if (got >= need) { live = false; notes.forEach((q) => { q.visible = false; }); f.reach('L', null); f.reach('R', null); s.win(); } return true; };
			s.down = go; progress(s, 0, need); s.run([s.act('conduct', {speed: 1.6}), s.call(() => { live = true; next = Math.ceil(clock) + 4; ui.say('drum'); ui.choose([{id: 'go', icon: 'drum', label: 'hitIt'}], go, {keep: true}); })]);
		},
		/* musical statues: clap while he dances, hands off when he freezes */
		freeze(s) {
			const {g, f, ui, room} = s, lv = level(s), need = 12 + lv * 3; s.mood = 'dance'; let got = 0, t = 0, mine = 0, live = false, n = null, was = ''; room.stage('show');
			const lamp = s.kit((k) => { k.ball('#ffffff', [0, 0, 0], 0.036, {r: 0.25}); k.ring('#fff1d6', [0, 0, 0.004], 0.041, 0.006, {k: 'wood', r: 0.5}); }, V(0.27, 1.0, 0)); lamp.children[0].material = lamp.children[0].material.clone(); const paint = (c) => lamp.children[0].material.color.set(c);
			const quiet = (q) => A.volume({music: q ? 0 : g.save.music}); s.off = () => { quiet(false); lamp.children[0].material.dispose(); };
			const phase = (p) => { s.phase = p; mine = 0; if (p === 'dance') { t = rnd(2.2, 3.6 - lv * 0.3); quiet(false); paint('#58d27f'); n = f.do('Dance', {loop: true, speed: f.clips.Dance.dur / A.BAR}); } else { t = rnd(1.5, 2.4); quiet(true); paint('#ff6a4d'); if (n && f.act === n) { n.speed = 1e-4; n.play.setEffectiveTimeScale(1e-4); } f.ext[I.Wide] = 0.7; f.ext[I.CheekPuff] = 0.7; A.sfx('drop'); room.burst('star', {n: 5, at: lamp.position, vel: [0, 0.2, 0], size: 0.008, life: 0.7, colors: ['#ff9a7a']}); } };
			s.tick = (dt) => { g.busyFor = 1; if (!live) return; t -= dt; mine += dt; lamp.scale.setScalar(1 + (s.phase === 'dance' ? 0.08 * abs(sin(g.t * 6)) : 0)); if (t <= 0) { was = s.phase; if (was === 'freeze') f.ext.fill(0); phase(was === 'dance' ? 'freeze' : 'dance'); got += 0; s.claps = 0; } };
			const go = () => { if (!live) return true; if (s.phase === 'dance') { if ((s.claps = (s.claps || 0) + 1) > 4) { A.sfx('clap'); return true; } got++; A.sfx('clap'); g.tailor.kick = 0.4; g.fx('notes', v.set(rnd(-0.3, 0.3), 0.8, 0), 2); } else if (mine > 0.4) { got = max(0, got - 2); A.sfx('boing'); f.ext.fill(0); f.do('fake'); t = 1.3; } progress(s, got, need); if (got >= need) { live = false; f.ext.fill(0); quiet(false); s.win(); } return true; };
			s.down = go; progress(s, 0, need); s.run([s.act('clap'), s.call(() => { live = true; ui.say('freeze'); ui.choose([{id: 'go', icon: 'clap', label: 'clap'}], go, {keep: true}); phase('dance'); })]);
		},
		/* the bee follows its nose: keep the flower with it until the honey jar is full. Leave it alone too long and it tickles him */
		bee(s) {
			const {g, f, ui, room} = s, lv = level(s), need = 9 + lv * 2, z = 0.26; let t = 0, full = 0, lost = 0, live = false, sp = 0; const want = V(0, 0.6, z);
			const flower = s.kit((k) => { for (let i = 0; i < 7; i++) { const a = i * TAU / 7; k.ball(i % 2 ? '#ff8fb0' : '#ffb3c8', [cos(a) * 0.024, sin(a) * 0.024, 0], [0.017, 0.017, 0.006], {k: 'leaf', f: '#ffd6e2', r: 0.7}); } k.ball('#ffc93c', [0, 0, 0.005], [0.015, 0.015, 0.009], {k: 'crumb', r: 0.9}); k.tube('#4f9f5a', [[0, -0.02, -0.004], [0.006, -0.06, -0.004], [0, -0.1, -0.004]], 0.0035, {n: 8}); }, want);
			const bee = s.kit((k, q) => { k.ball('#ffc93c', [0, 0, 0], [0.026, 0.02, 0.02], {k: 'stripes', f: '#3a2b1c', r: 0.7}); k.ball('#ffc93c', [0.024, 0.004, 0], 0.0145, {r: 0.6}); for (const e of [-1, 1]) { k.ball('#ffffff', [0.032, 0.008, e * 0.006 + 0.004], 0.0048, {r: 0.2}); k.ball('#241a14', [0.0355, 0.008, e * 0.006 + 0.005], 0.0025, {r: 0.1}); k.tube('#3a2b1c', [[0.027, 0.016, e * 0.005], [0.034, 0.029, e * 0.008]], 0.0013, {n: 4}); } }, V(0.3, 0.9, z)), wings = s.kit((k) => { for (const e of [-1, 1]) k.ball('#eaf7ff', [-0.003 + e * 0.008, 0.028, e * 0.006], [0.011, 0.019, 0.003], {a: [0, 0, -e * 0.4], r: 0.2}); }, V(), {clear: 0.7});
			const jar = V(-0.3, 0.42, 0.1); const honey = s.kit((k) => k.cyl('#f0a21c', [0, 0.5, 0], 0.044, 0.044, 1, {r: 0.2, seg: 32}), jar.clone()); s.kit((k) => { k.lathe('#eef8fb', [0, 0, 0], [[0, 0], [0.047, 0], [0.05, 0.012], [0.05, 0.085], [0.04, 0.1], [0.043, 0.108]], {r: 0.08, seg: 32}); }, jar, {clear: 0.35});
			flower.scale.setScalar(1.35); s.pos = () => bee.position; const path = (q) => v.set(sin(q * 0.9) * 0.23 + sin(q * 2.1) * 0.04, 0.68 + sin(q * 1.35 + 0.6) * 0.27 + sin(q * 2.7) * 0.04, z);
			s.tick = (dt) => {
				g.busyFor = 1; flower.position.lerp(want, min(1, dt * 18)); flower.rotation.z = sin(g.t * 2) * 0.12; const by = flower.position.distanceTo(bee.position); if (live) { sp += ((by < 0.1 ? 1 : 1.12) - sp) * dt; t += dt * (0.72 + lv * 0.14) * sp; const p = path(t), dx = p.x - bee.position.x; bee.position.lerp(p, min(1, dt * 6)); if (abs(dx) > 0.002) bee.scale.x = dx > 0 ? 1 : -1; }
				bee.rotation.z = sin(g.t * 5) * 0.12; wings.position.copy(bee.position); wings.scale.set(bee.scale.x, 0.75 + 0.35 * sin(g.t * 60), 1); if (!f.act) g.lookAt(bee.position, 14); honey.scale.y = max(0.002, 0.09 * min(1, full / need)); if (!live) return;
				if (by < 0.1) { full += dt; lost = 0; if (Math.random() < dt * 6) room.burst('star', {n: 1, at: bee.position, vel: [0, -0.1, 0], g: -0.4, size: 0.006, life: 0.7, colors: ['#ffc93c', '#ffe08a']}); if (Math.floor(full) > Math.floor(full - dt)) A.sfx('bell', {n: Math.floor(full) % 3}); progress(s, full, need); if (full >= need) { live = false; s.win(); } }
				else { lost += dt; if (lost > 4.5) { lost = 0; full = max(0, full - 1); f.do('Sneeze'); progress(s, full, need); } }
			};
			aim(s, z, (p) => { want.set(clamp(p.x, -0.34, 0.34), clamp(p.y, 0.25, 1.1), z); }); progress(s, 0, need); s.run([s.act('smell'), s.call(() => { live = true; ui.say('bee'); })]);
		},
		/* two baskets, food in between: which side does it go? */
		sort(s) {
			const {g, f, ui, room} = s, lv = level(s), need = 8 + lv * 2, z = 0.27, y = 0.5, pair = shuffle(some([['fruit', 'veg'], ['sweet', 'veg'], ['drink', 'bakery'], ['fruit', 'bakery']], 1)[0]), face = {fruit: 'apple', veg: 'carrot', sweet: 'ice', drink: 'milk', bakery: 'croissant'}; let got = 0, o = null, cat = 0, k = 0, state = '', last = '', x0 = 0;
			const X = [-0.2, 0.2]; for (const i of [0, 1]) { s.kit((q) => { q.lathe(['#dca45c', '#5fa9cf'][i], [0, 0, 0], [[0, 0], [0.055, 0], [0.078, 0.07], [0.083, 0.076], [0.075, 0.072], [0.053, 0.008], [0, 0.008]], {k: 'knit', r: 0.95, seg: 32}); }, V(X[i], y, z)); s.food(face[pair[i]], V(X[i], y + 0.03, z + 0.085), 0.026); f.reach(i ? 'L' : 'R', V(X[i] * 0.62, y + 0.01, z - 0.02)); }
			const next = () => { cat = Math.floor(Math.random() * 2); let id; do id = some(plain.filter((q) => q.cat === pair[cat]), 1)[0].id; while (id === last); last = id; if (o) s.drop(o); o = s.food(id, V(0, 1.25, z), 0.04); state = 'fall'; k = 0; s.side = cat; A.sfx('pop'); };
			s.tick = (dt) => {
				g.busyFor = 1; if (!o) return; k += dt; if (!f.act) g.lookAt(o.position, 12);
				if (state === 'fall') { const T0 = 3.6 - lv * 0.55, q = min(1, k / T0); o.position.y = 1.2 - 0.78 * q; o.rotation.z = sin(k * 3) * 0.2; if (q >= 1) { A.sfx('drop'); f.do('fake', {speed: 1.6}); next(); } }
				else { const q = min(1, k / 0.38); o.position.set(x0 + (X[s.to] - x0) * q, s.y0 + (y + 0.05 - s.y0) * q + sin(q * Math.PI) * 0.1, z); if (state === 'in') o.scale.setScalar(0.04 * (1 - 0.4 * q)); if (q >= 1) { if (state === 'in') { got++; A.sfx('bell', {n: got % 3}); g.fx('star', v.set(X[s.to], y + 0.1, z), 4); progress(s, got, need); if (got >= need) { s.drop(o); o = null; s.side = null; s.win(); } else next(); } else { A.sfx('boing'); f.do('nope', {speed: 1.7}); s.y0 = y + 0.05; x0 = X[s.to]; s.to = s.to ? 0 : 1; state = 'in0'; k = 0; } } if (state === 'in0' && k > 0.36) next(); }
			};
			const go = (i) => { if (!o || state !== 'fall') return true; s.to = i; x0 = o.position.x; s.y0 = o.position.y; k = 0; state = i === cat ? 'in' : 'out'; A.sfx('whoosh'); return true; };
			s.down = (e) => go(e.clientX < room.w / 2 + (room.project(v.set(0, y, z), w).x - room.w / 2) ? 0 : 1); progress(s, 0, need);
			s.run([s.act('nod'), s.call(() => { ui.say('sort'); ui.choose([0, 1].map((i) => ({id: i, food: face[pair[i]]})), go, {keep: true, order: 'ltr'}); next(); })]);
		},
		/* he ate something behind your back; his face gives it away */
		taste(s) {
			const {g, f, ui} = s, lv = level(s), kinds = {sour: ['lemon', 'lemonade'], cold: ['ice', 'popsicle', 'pistachio'], crunch: ['carrot', 'cucumber', 'pretzel', 'corn'], warm: ['lentil', 'cocoa'], sticky: ['honeytoast', 'date', 'waffle'], fizzy: ['fizz']}, r = new YF.Recent(3); let idle = 0; const show = (a) => { f.do(a, {speed: 0.9}); if (a === 'sour') A.sfx('sour'); else if (a === 'cold') A.sfx('shiver'); else if (a === 'crunch') A.sfx('chew', {texture: 'crunchy'}); };
			s.tick = (dt) => { g.close = 0.6; if (ui.choosing && !f.act && !s.won) { idle += dt; if (idle > 1.8) { idle = 0; show(s.q.act); } } else idle = 0; }; // he keeps showing it until it is guessed
			quiz(s, 'taste', 4 + (lv > 1), (n) => { const easy = lv + n < 2 ? ['sour', 'cold', 'crunch'] : Object.keys(kinds), act = r.pick(easy), id = some(kinds[act], 1)[0], others = some(Object.keys(kinds).filter((q) => q !== act), lv + n > 2 ? 3 : 2).map((q) => some(kinds[q], 1)[0]);
				return {act, right: id, choices: shuffle([id, ...others]).map((q) => ({id: q, food: q})), before: [s.wait(0.5, null, () => { f.look(0.8, 0); A.sfx('chew', {texture: 'soft'}); f.ext[I.CheekPuff] = 0.8; }), s.call(() => { f.ext.fill(0); f.look(0, 0); }), s.act(act, {speed: 0.9, on: () => { if (act === 'sour') A.sfx('sour'); else if (act === 'cold') A.sfx('shiver'); }})], good: [s.act('Laugh')]}; });
		},
		/* the curtain drops for a moment; one thing he wears is different */
		changed(s) {
			const {g, f} = s, lv = level(s), was = {...g.outfit.on}, by = {}; g.room.stage('dress'); s.off = () => { g.outfit.load(was); g.dressUp(); }; for (const it of Object.values(YF.ITEMS)) if (it.id !== 'thobe' && it.id !== 'gardener') (by[it.slot] || (by[it.slot] = [])).push(it.id);
			const cur = s.kit((k) => { k.slab('#d9793a', [0, 0, 0], [0.86, 1.5, 0.02], 0.009, {k: 'stripes', f: '#fff1d6', r: 0.95}); k.tube('#8a5a34', [[-0.46, 0.76, 0], [0.46, 0.76, 0]], 0.012, {n: 2, k: 'wood', r: 0.5}); }, V(0, 3, 0.42)), put = (l) => { g.outfit.on = {}; l.forEach((id) => g.outfit.wear(id)); g.dressUp(); };
			quiz(s, 'changed', 3, (n) => { const slots = some(['hat', 'top', 'bottom', 'shoes', 'hand', 'face'], min(5, 3 + Math.floor((lv + n) / 2))), a = slots.map((q) => some(by[q], 1)[0]), i = Math.floor(Math.random() * a.length), b = a.slice(); b[i] = some(by[slots[i]].filter((q) => q !== a[i]), 1)[0];
				return {right: b[i], choices: shuffle(b).map((id) => ({id, wear: id})), before: [s.call(() => { put(a); g.tailor.kick = 0.6; A.sfx('cloth'); }), s.act('spin'), s.wait(2.4 - lv * 0.3), s.move(cur, V(0, 2.2, 0.42), V(0, 0.72, 0.42), 0.5, 0, () => A.sfx('whoosh')), s.wait(0.6, null, () => { put(b); A.sfx('cloth'); }), s.move(cur, null, V(0, 2.2, 0.42), 0.5, 0, () => A.sfx('whoosh')), s.call(() => { cur.position.y = 5; f.look(0, 0); })], good: [s.act(YF.ITEMS[b[i]].gag)]}; });
		},
		/* the same food in several sizes; tap them from small to big */
		order(s) {
			const {g, f, ui, room} = s, lv = level(s), y = 0.5, z = 0.25, rounds = 3; board(s, y, z); let set = [], pos = 0, round = 0, open = false, miss = 0; s.next0 = () => (open ? set.find((o) => o.userData.n === pos) : null);
			const deal = () => { set.forEach((o) => s.drop(o)); pos = miss = 0; const many = min(5, 3 + Math.floor((lv + round) / 2)), id = some(['apple', 'orange', 'tomato', 'cookie', 'donut', 'peach', 'cherry', 'berry'], 1)[0], step = 0.44 / many; let mix; do mix = shuffle([...Array(many).keys()]); while (mix.every((q, i) => q === i)); set = mix.map((n, i) => { const R = 0.017 + n * (many > 4 ? 0.0062 : 0.0085), o = s.food(id, V((i - (many - 1) / 2) * step, y + 0.01 + R, z), R); Object.assign(o.userData, {n, R, y0: y + 0.01 + R, hop: 0, bad: 0}); return o; }); A.sfx('pop'); s.run([s.act('nod', {speed: 1.4}), s.call(() => { open = true; ui.say('order'); })]); };
			s.tick = (dt) => { g.busyFor = 1; for (const o of set) { const u = o.userData; u.hop = max(0, u.hop - dt * 2.4); u.bad = max(0, u.bad - dt * 2); o.position.y = u.y0 + (u.done ? 0.045 : 0) + sin(u.hop * Math.PI) * 0.06 + (miss > 1 && !u.done && u.n === pos ? abs(sin(g.t * 6)) * 0.02 : 0); o.rotation.z = sin(u.bad * 25) * 0.3 * u.bad; } };
			s.down = (e) => { if (!open) return true; let o = null, d = 1e9; for (const q of set) { if (q.userData.done) continue; room.project(q.position, v); const k = Math.hypot(v.x - e.clientX, v.y - e.clientY); if (k < d) { d = k; o = q; } } if (!o || d > max(48, 0.06 * room.h)) return true; const u = o.userData; g.lookAt(o.position, 14);
				if (u.n === pos) { u.done = true; u.hop = 1; pos++; miss = 0; A.sfx('bell', {n: min(2, pos - 1)}); if (pos === set.length) { open = false; ui.stars(++round, rounds); A.sfx('win'); g.fx('star', null, 9); s.run([s.act('clap'), s.call(() => (round < rounds ? deal() : s.win()))]); } } else { miss++; u.bad = 1; A.sfx('again'); f.stop(); f.do('nope', {speed: 1.4}); } return true; };
			ui.stars(0, rounds); deal();
		},
		/* apple, banana, apple, banana… and then? */
		pattern(s) {
			const {g} = s, lv = level(s), y = 0.5, z = 0.25, R = 0.029; board(s, y, z); let set = []; const mark = s.kit((k) => { k.ring('#e2703a', [0, 0, 0], 0.03, 0.0035, {r: 0.4}); k.ball('#e2703a', [0, 0, 0], 0.006); }, V(0, -5, z)); const X = (i) => (i - 2.5) * 0.073;
			s.tick = () => { if (mark.position.y > 0) mark.scale.setScalar(1 + sin(g.t * 5) * 0.08); };
			quiz(s, 'pattern', 4, (n) => { set.forEach((o) => s.drop(o)); set = []; mark.position.y = -5; const hard = lv + n, rule = some(hard < 2 ? [[0, 1]] : hard < 4 ? [[0, 1], [0, 0, 1], [0, 1, 1]] : [[0, 1, 2], [0, 0, 1], [0, 1, 1]], 1)[0], food = some(solid.filter((q) => q !== 'stack'), 4), seq = Array.from({length: 6}, (_, i) => food[rule[i % rule.length]]), right = seq[5];
				return {right, order: 'ltr', choices: shuffle([right, ...some(food.filter((q) => q !== right), 1 + (hard > 0) + (hard > 3))].concat(food.slice(0, 2)).filter((q, i, l) => l.indexOf(q) === i)).map((id) => ({id, food: id})), before: [...[0, 1, 2, 3, 4].map((i) => s.wait(0.36, (k) => { const o = set[i]; o.scale.setScalar(R * ease(k)); g.lookAt(o.position, 14); }, () => { set.push(s.food(seq[i], V(X(i), y + 0.012 + R, z), 0.001)); A.sfx('bell', {n: rule[i % rule.length]}); })), s.call(() => { mark.position.set(X(5), y + 0.012 + R, z); })],
					good: [s.call(() => { mark.position.y = -5; set.push(s.food(right, V(X(5), y + 0.012 + R, z), R)); A.sfx('pop'); }), s.act('Yum')]}; });
		}
	});

	const QUICK = ['rain', 'tower', 'lemons', 'bubbles', 'balance', 'popcorn', 'pour', 'drum', 'freeze', 'bee', 'sort'], CLEVER = ['challenge', 'mirror', 'orchestra', 'cups', 'parade']; // two rows of challenges: fast hands, and thinking
	const NEW = [
		['popcorn', 'فشار في الفم', 'Popcorn catch', {food: ['popcorn']}], ['pour', 'صبّ العصير', 'Pour the juice', {food: ['orangejuice']}], ['drum', 'طبلة الفواكه', 'Fruit drum', {icon: 'drum'}], ['freeze', 'ارقص وتجمّد!', 'Dance and freeze!', {icon: 'dance'}], ['bee', 'النحلة والزهرة', 'The bee and the flower', {icon: 'bee'}], ['sort', 'أي سلة؟', 'Which basket?', {food: ['apple', 'carrot']}],
		['taste', 'ماذا ذاق فارس؟', 'What did he taste?', {food: ['lemon', 'ice']}], ['changed', 'ما الذي تغيّر؟', 'What changed?', {wear: 'melonhat'}], ['order', 'من الصغير للكبير', 'Small to big', {food: ['tomato']}], ['pattern', 'ما التالي؟', 'What comes next?', {food: ['apple', 'banana']}],
		['rain', 'مطر الطعام', 'Food rain', {food: ['apple', 'banana']}], ['tower', 'برج الفطائر', 'Pancake tower', {food: ['stack']}], ['lemons', 'الليمونات المشاغبة', 'Cheeky lemons', {food: ['lemon', 'lemon']}], ['bubbles', 'فقاعات لذيذة', 'Tasty bubbles', {food: ['berry'], bubble: true}], ['balance', 'لا توقعها!', 'Do not drop it!', {food: ['orange']}],
		['missing', 'ماذا اختفى؟', 'What is gone?', {food: ['cookie', 'croissant']}], ['shadow', 'لمن الظل؟', 'Whose shadow?', {food: ['pineapple'], shadow: true}], ['odd', 'من الغريب؟', 'Odd one out', {food: ['pear'], wear: 'boots'}], ['count', 'كم واحدة؟', 'How many?', {food: ['cherry', 'cherry']}], ['outfit', 'مثل الصورة', 'Match the outfit', {wear: 'crown'}]
	].map(([id, ar, en, pic]) => ({id, ar, en, pic, game: QUICK.includes(id) ? 'games' : 'minds'}));
	for (const x of YF.SURPRISES) x.game = CLEVER.includes(x.id) && 'minds';
	YF.SURPRISES.splice(1, 0, ...NEW);
})();
