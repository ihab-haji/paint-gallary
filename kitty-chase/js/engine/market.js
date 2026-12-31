/* Kitty Chase — Market Madness: how its things look and move (models: assets3d/market.js). One entry per kind the level puts on the road
   (js/engine/levels.js); adventure.js calls DRAW[kind](o, pz, v, t, far, y, k) for each of them every frame.
   Positions come from the colliders' own movers, asked with the drawn position of the runner, so picture and rules never part. */
(function () {
	'use strict';
	const KC = window.KC, A = KC.Adventure, T = KC.Track, {st, put, mat, sfx, MODEL, CAPS} = A.kit, DRAW = A.DRAW, clamp = KC.clamp, FX = KC.FX, PI = Math.PI;
	const now = {}, live = (o, pz, i) => { const c = o.cols[i || 0]; now.bx0 = c.bx0; now.bx1 = c.bx1; now.x0 = c.x0; now.x1 = c.x1; now.y0 = c.y0; now.y1 = c.y1; now.off = 0; if (c.mv) c.mv(now, pz); now.x = (now.x0 + now.x1) / 2; return now; };
	const ease = (k) => k * k * (3 - 2 * k), drop = (k) => (k < 0.72 ? (k / 0.72) ** 2 : 1 - 0.07 * Math.sin((k - 0.72) / 0.28 * PI)), once = (o, n) => (o['_' + n] ? false : (o['_' + n] = true));
	for (const n of ['orange', 'melon', 'pizza', 'fcart', 'tower', 'deck', 'awning', 'heapBig', 'gong', 'pad', 'gate', 'peel', 'gold', 'duck', 'duckling', 'bigDuck']) MODEL[n] = ['market', n];
	Object.assign(MODEL, {crateA: ['street', 'pile_a'], crateB: ['street', 'pile_b'], stallM: ['street', 'stall'], hurdle: ['street', 'barrier'], sign: ['street', 'bar']});
	Object.assign(CAPS, {pizza: 60, orange: 40, duckling: 40, deck: 30, melon: 40, crateA: 30, crateB: 30, stallM: 30, fcart: 24});

	const crates = (o, x, y, z, rx, far) => put(['crateA', 'crateB', 'stallM', 'crateA'][o.variant], 0, mat(x, y, z - 0.85, 0, 1, 1.1, 0.88, rx || 0), far);
	const JUICE = [0xff9a1f, 0xffc531, 0xe2402f, 0x7fb53c];
	function burst(o, x, z) { FX.smash(x, 0.3, z, JUICE[o.tint % 4]); FX.smash(x, 1, z, JUICE[(o.tint + 1) % 4]); FX.dust(x, 0, z, 6); sfx('crunch', {pan: x / 5}); }
	// a wall of fruit crates. burst: the melon breaks it; fall: the gong lays it flat; unless: the robot runs through it
	DRAW.fruit = (o, pz, v, t, far) => {
		const d = pz - o.z;
		if (o.burst) { if (d < v * 1.25) { if (once(o, 'b')) burst(o, o.x, o.z - 0.8); return; } }
		if (o.going) {
			const k = (t - o.going) / 0.55;
			if (!o.fall) { if (k > 1) { if (once(o, 'b')) burst(o, o.x, o.z - 0.8); return; } } else {
				if (k > 1 && once(o, 'b')) { FX.dust(o.x, 0, o.z - 2, 12); sfx('thud'); KC.Cam.kick(0.06); }
				if (k > 1.6) return;
				crates(o, o.x, 0.4 * clamp(k, 0, 1), o.z - 0.9 * clamp(k, 0, 1), -PI / 2 * drop(clamp(k, 0, 1)), far); return;
			}
		}
		crates(o, o.x, 0, o.z, 0, far);
	};
	DRAW.hurdle = (o, pz, v, t, far) => put('hurdle', 0, mat(o.x, 0, o.z - 0.25), far);
	DRAW.sign = (o, pz, v, t, far) => put('sign', 0, mat(o.x, 0, o.z - 0.2), far);
	DRAW.fcart = (o, pz, v, t, far) => {
		const x = live(o, pz).x, was = o.lx === undefined ? x : o.lx, sp = clamp((x - was) * 9, -1, 1); o.lx = x;
		if (Math.abs(x) > 11) return;
		put('fcart', 0, mat(x, Math.abs(Math.sin(x * 5)) * 0.03, o.z, 0, 1, 1, 1, 0, -sp * 0.05), far);
		if (Math.abs(sp) > 0.05 && Math.random() < 0.12) FX.dust(x, 0, o.z - 0.7, 1);
	};
	DRAW.orange = (o, pz, v, t, far) => { const c = live(o, pz), q = 1 - 0.3 * Math.max(0, 1 - c.y0 * 3); put('orange', 0, mat(c.x, c.y0 + 0.42 * q, o.z + c.off - 0.4, 0, 1.05 / Math.sqrt(q), 1.05 * q, 1.05 / Math.sqrt(q), (o.z + c.off) * 0.8), far); if (c.y0 < 0.1 && pz - o.z < 40 && Math.random() < 0.3) FX.dust(c.x, 0, o.z + c.off, 1); };
	DRAW.orangeDrop = (o, pz, v, t, far, y) => { if (o.going) { if (y < 8 && once(o, 'b')) burst(o, o.x, o.z); return; } put('orange', 0, mat(o.x, 0.45 + y, o.z - 0.45, o.variant, 1.12, 1.12, 1.12, y * 2), far); };
	DRAW.melonDrop = (o, pz, v, t, far, y) => put('melon', 0, mat(o.x, 0.82 + y, o.z - 0.8, o.variant, 1, 1, 1, y), far);
	DRAW.melonS = (o, pz, v, t, far) => { const x = live(o, pz).x; if (Math.abs(x) < 10) put('melon', 0, mat(x, 0.5 + Math.abs(Math.sin(x * 1.3)) * 0.12, o.z - 0.5, 0, 0.58, 0.58, 0.58, 0, -x / 0.5), far); };
	// the melon that leads the way: always the same time ahead of him, so every wall opens in good time
	DRAW.melonLead = (o, pz, v, t) => {
		const z = pz - v * 1.25, P = o.path, end = P[P.length - 1]; let x, i = 1, k;
		if (z > P[0][0] + 2 || z < end[0] - 26) return;
		if (once(o, 's')) sfx('rumble');
		while (i < P.length && P[i][0] > z) i++;
		if (i >= P.length) x = T.laneX(end[1]) + (end[0] - z) * 0.42 * (end[1] ? 1 : -1);
		else { k = clamp((P[i - 1][0] - z) / (P[i - 1][0] - P[i][0]), 0, 1); x = i === 1 ? T.laneX(P[1][1]) + (1 - k) * 9 : T.laneX(P[i - 1][1]) + (T.laneX(P[i][1]) - T.laneX(P[i - 1][1])) * ease(clamp((k - 0.25) / 0.45, 0, 1)); }
		put('melon', 0, mat(x, 1.02 + Math.abs(Math.sin(z * 0.35)) * 0.4, z, 0, 1.22, 1.22, 1.22, -z / 1.02), false);
		if (Math.random() < 0.5) FX.dust(x, 0, z + 0.8, 1);
	};
	// a tower of crates that tips over the road
	DRAW.tower = (o, pz, v, t, far) => {
		const k = clamp((v * 2.0 - (pz - o.z)) / (v * 0.85), 0, 1), a = drop(k), lean = k === 0 ? Math.sin(t * 3 + o.z) * 0.025 : 0;
		if (k > 0.72 && once(o, 'b')) { sfx('thud'); KC.Cam.kick(0.07); for (let i = 0; i < 4; i++) FX.dust(o.x - o.side * i * 1.3, 0, o.z - 0.4, 4); FX.smash(o.x - o.side * 4.6, 0.6, o.z - 0.4, 0xff9a1f); }
		if (k > 0 && once(o, 'c')) sfx('creak');
		put('tower', 0, mat(o.x + o.side * 0.4 * a, 0.46 * a, o.z - 0.47, 0, 1, 1, 1, 0, o.side * (PI / 2 * a + lean)), far);
	};
	DRAW.towerUp = () => {};   // drawn by its bridge
	DRAW.bridge = (o, pz, v, t, far) => {
		const k = o.coming ? clamp((t - o.coming) / 0.75, 0, 1) : 0, a = drop(k);
		if (k > 0.72 && once(o, 'b')) { sfx('thud'); sfx('wave'); KC.Cam.kick(0.08); for (let i = 0; i < 5; i++) FX.dust(o.x + (i % 2 ? 0.9 : -0.9), 0, o.z - i, 3); }
		put('tower', 0, mat(o.x, -0.17 * a, o.z + 0.35 * (1 - a), 0, 1.25, o.len / 5.1 * a + (1 - a), 1, -PI / 2 * a + (k === 0 ? Math.sin(t * 2.4) * 0.02 : 0)), far);
	};
	const boing = (o, t, n) => { const k = o.hop ? Math.max(0, 1 - (t - o.hop) * n) : 0; return Math.sin(k * 10) * k; };
	DRAW.awning = (o, pz, v, t, far) => { const b = boing(o, t, 2.2); put('awning', 0, mat(o.x, 0, o.z, 0, 1 + b * 0.06, 1 - b * 0.35, o.len / 2.5), far); };
	DRAW.deck = (o, pz, v, t, far) => { for (let i = 0, n = Math.round(o.len / 4); i < n; i++) { const z = o.z - i * 4; if (z < pz + 14 && z > pz - 110) put('deck', 0, mat(o.x, 0, z), far || pz - z > 20); } };
	// pizzas: thrown in one by one, a good second and a half before he needs them
	DRAW.pizzas = (o, pz, v, t, far) => {
		const n = Math.max(1, Math.round(o.len / 2.35));
		for (let i = 0; i < n; i++) {
			const z = o.z - (i + 0.5) * o.len / n, k = clamp((pz - z - v * 1.3) / (v * 0.8), 0, 1), s = st.chefX || 6;
			if (k >= 1) continue;
			if (k === 0 && !o['_' + i]) { o['_' + i] = true; sfx('splat', {pan: o.x / 5}); for (let j = 0; j < 5; j++) FX.sparkle(o.x, 0.2, z, 0xbfe8ff); }
			put('pizza', 0, mat(o.x + (s - o.x) * k * k, Math.sin(t * 2 + z) * 0.015 + 0.16 + Math.sin(PI * Math.min(1, k * 1.2)) * 4 + k * 2, z - k * 4, t * 9 * k + z, 1.05), far);
		}
	};
	DRAW.disc = DRAW.discLow = (o, pz, v, t, far) => { const c = live(o, pz); if (Math.abs(c.x) < 10) put('pizza', 0, mat(c.x, (c.y0 + c.y1) / 2 - 0.02 + Math.sin(t * 5 + o.lane) * 0.03, o.z - 0.9, t * 11, 0.92, 0.92, 0.92, 0.10), far); };
	DRAW.float = (o, pz, v, t, far) => { const y = [0.72, 2.3, 4][o.k] + Math.sin(t * 1.6 + o.lane * 2 + o.z) * 0.07; if ((o.lane + o.k) % 2) put('melon', 0, mat(o.x, y, o.z - 0.45, t * 0.5, 0.86, 0.86, 0.6), far); else put('orange', 0, mat(o.x, y, o.z - 0.45, t * 0.6, 1.62, 1.5, 1.2), far); };
	DRAW.ducks = (o, pz, v, t, far) => {
		for (let i = 0; i < o.cols.length; i++) {
			const c = o.cols[i], x = live(o, pz, i).x, w = Math.sin(t * 9 + i * 1.7); if (c.dead || Math.abs(x) > 9) continue;
			put(i ? 'duckling' : 'duck', 0, mat(x, Math.abs(w) * 0.05, (c.z0 + c.z1) / 2, o.dir * (PI / 2 - 0.35), i ? 0.8 : 1.25, i ? 0.8 : 1.25, i ? 0.8 : 1.25, 0, w * 0.13), far);
		}
		if (pz - o.z < v * 2.2 && once(o, 'q')) sfx('quack');
	};
	// the giant duck: loses air all by itself; with the plug out it goes flat at once
	DRAW.bigDuck = (o, pz, v, t) => {
		const d = pz - o.z, slow = clamp((d - v * 0.9) / (v * 3.2), 0, 1), p = o.going ? clamp((t - o.going) / 1.1, 0, 1) : 0, b = boing(o, t, 1.8), h = (0.3 + 0.7 * slow) * (1 - ease(p)) + 0.035;
		if (o.going && p < 1) { if (once(o, 'g')) { sfx('deflate'); sfx('quack'); } for (let i = 0; i < 2; i++) FX.step(o.x + T.laneX(o.valve) * 0.8, 0.5, o.z + 0.2, 1); }
		const w = Math.sin(t * 2) * 0.03 * slow + (p > 0 && p < 1 ? Math.sin(t * 34) * 0.06 : 0);
		put('bigDuck', 0, mat(0, 0, o.z - 2, w, 11.2 + p * 1.2, 7.4 * h * (1 - b * 0.3), 6.4 + p * 1.4, 0, w), false);
	};
	DRAW.pad = DRAW.valve = DRAW.look = (o, pz, v, t, far) => { const p = o.hop ? 0.35 : 1 + Math.sin(t * 5) * 0.12, s = o.kind === 'look' ? 0.75 : 1; put('pad', 0, mat(o.x, 0.01, o.z + 0.7, 0, s, p, s), far); if (!o.hop && pz - o.z < 40 && Math.random() < 0.12) FX.sparkle(o.x, 0.3, o.z, 0xffe27a); };
	DRAW.gong = (o, pz, v, t, far) => { DRAW.pad(o, pz, v, t, far); const s = o.lane === 0 ? -1 : 1, b = boing(o, t, 0.8); put('gong', 0, mat(s * 4.75, 0, o.z - 0.6, -s * 0.45 + b * 0.05, 1, 1, 1, b * 0.12), far); };
	DRAW.push = (o, pz, v, t, far) => put('peel', 0, mat(o.x, 0, o.z - 0.2, o.variant, 1.1), far);
	DRAW.gate = (o, pz, v, t, far) => put('gate', 0, mat(0, 0, o.z), pz - o.z > 60);
	DRAW.heap = (o, pz, v, t) => put('heapBig', 0, mat(0, 0, o.z), false);
})();
