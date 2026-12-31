/* The pizza out of the oven: three straight rolls of the wheel, six real slices, each eaten from the tip to the crust. */
(function () {
	'use strict';
	const YF = window.YF, T = window.THREE, A = YF.Audio, {V, Y, clamp, rnd, damp} = YF.COOK, {sin, cos, abs, min, max, hypot, atan2, PI, floor, sqrt} = Math;
	const HALF = PI / 6, LEAN = 1.15, step = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, mix = (a, b, k) => a + (b - a) * k;

	/* ---------- the baked dough read back from its field: same height and colour recipe as the shader in dough.js, so nothing jumps when it turns into slices ---------- */
	const fr = (x) => x - floor(x), hash = (x, y, z) => { x = fr(x * 0.3183099 + 0.1) * 17; y = fr(y * 0.3183099 + 0.1) * 17; z = fr(z * 0.3183099 + 0.1) * 17; return fr(x * y * z * (x + y + z)); };
	const noise = (x, y, z) => { const i = floor(x), j = floor(y), k = floor(z), s = (t) => t * t * (3 - 2 * t), a = s(x - i), b = s(y - j), c = s(z - k), e = (J, K) => mix(hash(i, j + J, k + K), hash(i + 1, j + J, k + K), a); return mix(mix(e(0, 0), e(1, 0), b), mix(e(0, 1), e(1, 1), b), c); };
	const lin = (q) => (q <= 0.04045 ? q / 12.92 : ((q + 0.055) / 1.055) ** 2.4);
	function reader(d, look) { // {top(x, z): height, paint(x, z): [r, g, b, roughness]}
		const n = d.n, H = d.h.map((h, i) => (h > 0 ? h + d.u[i] : 0)), o = d.wx(0), c = d.wx(1) - o, s = look.cv.width, ink = look.ink.getImageData(0, 0, s, s).data, u = look.u, S = u.uSize.value, raw = u.uRaw.value.toArray(), gold = u.uGold.value.toArray(), bake = u.uBake.value, w = (f) => [(1 - f) ** 3 / 6, (4 - 6 * f * f + 3 * f ** 3) / 6, (1 + 3 * f + 3 * f * f - 3 * f ** 3) / 6, f ** 3 / 6];
		const field = (x, z) => { const X = (x - o) / c, Q = (z - o) / c, i = floor(X), j = floor(Q); if (i < 1 || j < 1 || i > n - 3 || j > n - 3) return 0; const a = w(X - i), b = w(Q - j); let h = 0; for (let q = 0; q < 4; q++) for (let p = 0; p < 4; p++) h += a[p] * b[q] * H[(j + q - 1) * n + i + p - 1]; return h; };
		const top = (x, z) => { const h = field(x, z), t = clamp((h - 0.0026) / 0.0075, 0, 1); return h * sqrt(max(0, 1 - (1 - t) ** 2)); };
		const dab = (x, z) => { const X = clamp((x / S + 0.5) * s - 0.5, 0, s - 1.01), Q = clamp((z / S + 0.5) * s - 0.5, 0, s - 1.01), i = floor(X), j = floor(Q), out = [0, 0, 0, 0]; for (const [p, q, k] of [[i, j, (1 - X + i) * (1 - Q + j)], [i + 1, j, (X - i) * (1 - Q + j)], [i, j + 1, (1 - X + i) * (Q - j)], [i + 1, j + 1, (X - i) * (Q - j)]]) { const m = (q * s + p) * 4, a = ink[m + 3] / 255 * k; for (let r = 0; r < 3; r++) out[r] += lin(ink[m + r] / 255) * a; out[3] += a; } return out; };
		const paint = (x, z) => {
			const h = top(x, z), e = 1.6 * c, K = (top(x + e, z) + top(x - e, z) + top(x, z + e) + top(x, z - e) - 4 * h) * 260, X = x + S / 2, Q = z + S / 2, n1 = noise(X * 70, h * 70, Q * 70), n3 = 0.55 * noise((X * 0.8 - Q * 0.6) * 21 + 3.7, h * 21 + 3.7, (X * 0.6 + Q * 0.8) * 21 + 3.7) + 0.3 * noise((X * 0.28 + Q * 0.96) * 47, h * 47, (Q * 0.28 - X * 0.96) * 47) + 0.15 * n1;
			const B = clamp(bake * (1.05 - 0.5 * step(-0.1, 0.7, K) + 0.35 * (n3 - 0.5) + 0.25 * (n1 - 0.5)) - 0.12 * (1 - step(0, 0.02, h)), 0, 1.15), g1 = step(0.35, 0.95, B), g2 = step(0.92, 1.15, B + 0.25 * (n1 - 0.5)), g3 = step(0.04, 0.62, B), dark = (1 - 0.3 * step(0.1, 1.3, K)) * (0.72 + 0.28 * step(0.001, 0.011, h)), p = dab(x, z), a = step(0.12, 0.55, p[3]);
			return [0, 1, 2].map((k) => mix(mix(raw[k] * (0.95 + 0.07 * n1), mix(mix(gold[k] * [1.5, 1.62, 1.7][k], gold[k], g1), gold[k] * 0.55, g2), g3) * dark, p[k] / max(p[3], 0.004), a)).concat(mix(mix(0.84, 0.5, B * 0.6), 0.24, step(0.2, 0.7, p[3]) * 0.9));
		};
		return {field, top, paint, gold};
	}
	// how far the dough reaches from (x, z) in the direction a
	const reach = (F, x, z, a) => { for (let r = 0.225; r > 0.004; r -= 0.0012) if (F.field(x + cos(a) * r, z + sin(a) * r) > 0.0018) return r; return 0; };
	// one slice, tip at (x, z), its middle in the direction a. Lies flat with the crust towards +z; the origin is where a hand would balance it
	function wedge(F, x, z, a, unit) {
		const N = 46, M = 44, P = [], C = [], L = [], S = [], X = [], flesh = [0.96, 0.8, 0.55], under = F.gold.map((k) => k * 0.8); let R = Array.from({length: M + 1}, (_, j) => reach(F, x, z, a - HALF + 2 * HALF * j / M)); for (let k = 0; k < 3; k++) R = R.map((r, j) => (R[max(0, j - 1)] + 2 * r + R[min(M, j + 1)]) / 4);
		const long = max(...R); if (long < 0.02) return null; const mid = long * 0.6, vert = (r, t, y, c, rough) => { P.push(r * sin(a - t) / unit, y / unit, (r * cos(t - a) - mid) / unit); C.push(c[0], c[1], c[2]); L.push(...flesh); S.push(rough, 0, 0); return P.length / 3 - 1; };
		const id = [], hole = []; for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) { const t = a - HALF + 2 * HALF * j / M, r = R[j] * (1 - (1 - i / N) ** 1.6), X0 = x + cos(t) * r, Z0 = z + sin(t) * r, y = i === N ? 0 : F.top(X0, Z0), c = F.paint(X0, Z0); hole.push(i < N && y < 0.0004); id.push(vert(r, t, y, c, c[3])); }
		const quad = (p, q, r, s) => X.push(p, q, r, r, q, s); for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const k = i * (M + 1) + j; if (!(hole[k] && hole[k + 1] && hole[k + M + 1] && hole[k + M + 2])) quad(id[k], id[k + 1], id[k + M + 1], id[k + M + 2]); }
		for (const j of [0, M]) { let was = null; for (let i = 0; i <= N; i++) { const t = a - HALF + 2 * HALF * j / M, r = R[j] * (1 - (1 - i / N) ** 1.6), k = i * (M + 1) + j, y = P[id[k] * 3 + 1] * unit, col = [C[id[k] * 3], C[id[k] * 3 + 1], C[id[k] * 3 + 2]], now = [vert(r, t, y, col, 0.6), vert(r, t, y * 0.86, flesh, 0.95), vert(r, t, y * 0.2, flesh, 0.95), vert(r, t, 0, under, 0.8)]; if (was) for (let q = 0; q < 3; q++) if (j) quad(was[q], was[q + 1], now[q], now[q + 1]); else quad(was[q], now[q], was[q + 1], now[q + 1]); was = now; } }
		const top = X.length / 3, low = new Map(), down = (p) => { if (!low.has(p)) { P.push(P[p * 3], 0, P[p * 3 + 2]); C.push(...under); L.push(...flesh); S.push(0.8, 0, 0); low.set(p, P.length / 3 - 1); } return low.get(p); }; for (let k = 0; k < top; k++) if (X[k * 3] < id.length && X[k * 3 + 1] < id.length && X[k * 3 + 2] < id.length) X.push(down(X[k * 3]), down(X[k * 3 + 2]), down(X[k * 3 + 1])); // the underside, with the same holes
		const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.setAttribute('aFlesh', new T.Float32BufferAttribute(L, 3)); g.setAttribute('aSurf', new T.Float32BufferAttribute(S, 3)); g.setIndex(X); g.computeVertexNormals(); return {g, long, mid};
	}
	// what lies across a cut is cut too: every point past the edge is laid flat against it. False if hardly anything is left
	const trim = (g, tip) => { const p = g.attributes.position, c = cos(HALF), s = sin(HALF); let left = 0; for (let i = 0; i < p.count; i++) { let x = p.getX(i), z = p.getZ(i) - tip, out = false; for (const q of [1, -1]) { const e = q * c * x - s * z; if (e > 0) { x -= q * c * e; z += s * e; out = true; } } if (z < 0) x = z = 0; if (out) p.setXYZ(i, x, p.getY(i), z + tip); else left++; } return left > p.count * 0.12; };
	YF.wedge = wedge; YF.trimSlice = trim;

	/* ---------- o: {d, look, bits, Z, middle, strings, stringGeo, stringMat, cheesy, ate, over} ---------- */
	YF.pizzaSlices = function (D, o) {
		const {d, look, bits, Z} = o, {s, g} = D, [cx, cz] = o.middle(), F = reader(d, look), at = (a, b) => (D.tall ? b : a), c0 = new T.Color(), m4 = new T.Matrix4(), v = V(), w = V(), stick = V(), U = YF.FOOD.pizza.size;
		for (const k in bits) bits[k].floorAt = F.top; // the toppings stay up when the dough opens under them
		const lines = [PI / 2, PI / 6, PI * 5 / 6].map((a) => ({a, x: cos(a), z: sin(a), r0: reach(F, cx, cz, a + PI), r1: reach(F, cx, cz, a), lo: 9, hi: -9, done: false})), R = max(...lines.map((l) => max(l.r0, l.r1))), size = (l) => max(0.01, l.r0 + l.r1); let slices = null, eaten = 0, on = null, spent = false, snd = 0, T0 = 0;
		// where to cut: a row of light dots, gone where the wheel has been
		const DOTS = 17, dots = s.put(new T.InstancedMesh(new T.SphereGeometry(1, 10, 6), new T.MeshBasicMaterial({color: '#ffffff', transparent: true, opacity: 0.92, depthTest: false}), DOTS * 3)); dots.frustumCulled = false; dots.renderOrder = 6;
		const guide = () => { const next = on || lines.find((l) => !l.done); lines.forEach((l, i) => { for (let k = 0; k < DOTS; k++) { const q = mix(-l.r0 - 0.014, l.r1 + 0.014, k / (DOTS - 1)), x = cx + l.x * q, z = cz + l.z * q, r = l.done || (q > l.lo - 0.012 && q < l.hi + 0.012) ? 0 : l === next ? 0.0046 + 0.0012 * sin(T0 * 6 - k * 0.7) : 0.0029; dots.setMatrixAt(i * DOTS + k, m4.makeScale(r, r * 0.4, r).setPosition(x, Y + F.top(x, z) + 0.004, Z + z)); } }); dots.instanceMatrix.needsUpdate = true; };
		const open = (l, a, b) => { const n = max(1, Math.ceil(abs(b - a) / 0.002)); for (let i = 0; i <= n; i++) { const q = mix(a, b, i / n); d.near(cx + l.x * q, cz + l.z * q, 0.0062, (p) => { d.h[p] = 0; }); } d.dirty = true; };
		const finish = (l) => { if (l.done) return; l.done = true; open(l, -l.r0 - 0.02, l.r1 + 0.02); const n = lines.filter((q) => q.done).length; A.sfx('crunch'); A.sfx('bell', {n: n - 1}); for (const q of [-0.6, 0, 0.6]) D.burst('chunk', {n: 5, at: v.set(cx + l.x * q * R, Y + 0.025, Z + cz + l.z * q * R), vel: [0, 0.42, 0.05], size: 0.003, life: 0.7, push: 0.22, colors: ['#e2b06a', '#fbe9c6', '#b9702f']}); g.fx('star', v.set(cx, Y + 0.08, Z + cz), 4); if (on === l) on = null; spent = true; if (n === 3) share(); else D.react(n === 1 ? 'surprising' : 'clap'); };
		// the wheel is where t.p is; it opens what it has rolled over
		const roll = (t) => { const X = t.p.x - cx, Q = t.p.z - Z - cz, q = X * on.x + Q * on.z; if (abs(X * on.z - Q * on.x) > 0.014 || q < -on.r0 - 0.03 || q > on.r1 + 0.03) return; t.turn = atan2(on.x, on.z); if (on.hi < on.lo) on.lo = on.hi = q; const a = min(on.lo, q), b = max(on.hi, q), more = on.lo - a + b - on.hi; if (more > 0) { if (q < on.lo) open(on, a, on.lo); else open(on, on.hi, b); on.lo = a; on.hi = b; snd += more; if (snd > 0.024) { snd = 0; A.sfx('crunch'); A.touch(clamp((on.hi - on.lo) / size(on), 0, 1), 'pizz', 0.3); D.burst('chunk', {n: 2, at: v.copy(t.p).setY(Y + 0.02), vel: [0, 0.3, 0.05], size: 0.0024, life: 0.5, push: 0.16, colors: ['#e2b06a', '#fbe9c6']}); } } };
		const share01 = (l) => (l.hi - l.lo) / size(l);

		const wheel = D.add(s.kit((k) => { k.cyl('#e4e9ec', [0, 0, 0], 0.042, 0.042, 0.003, {a: [0, 0, PI / 2], m: 0.75, r: 0.18, seg: 44}); k.cyl('#f6f8f9', [0, 0, 0], 0.024, 0.024, 0.0044, {a: [0, 0, PI / 2], m: 0.7, r: 0.25, seg: 32}); k.cyl('#d9a441', [0, 0, 0], 0.009, 0.009, 0.014, {a: [0, 0, PI / 2], m: 0.6, r: 0.3}); k.tube('#e2703a', [[0, 0.012, 0], [0, 0.058, 0.026], [0, 0.125, 0.072]], 0.0125, {n: 12, r: 0.35}); k.ball('#c95b2a', [0, 0.127, 0.0735], 0.0145, {r: 0.35}); }, V()), at(0.29, 0.13), at(0.42, 0.74), {foot: 0.042, r: 0.075, mid: 0.03, hold: 0.044, home: true, stiff: true, name: 'wheel', first: 0.2, turn: 0.7});
		const nearest = (x, z) => lines.reduce((a, l) => (abs(x * l.z - z * l.x) < abs(x * a.z - z * a.x) ? l : a));
		// what counts is the place on the pizza under the finger: from there the wheel falls onto the nearest line
		wheel.start = () => { on = null; spent = false; }; wheel.magnet = () => { const q = wheel.held; if (!q || slices) return null; D.ray(q.x, q.y, 0.012, stick); const x = stick.x - cx, z = stick.z - Z - cz, r = hypot(x, z); if (on && r > R + 0.075) { if (share01(on) > 0.3) finish(on); on = null; } if (r > R + 0.01) spent = false; /* one swipe, one cut */ if (!on && !spent && r > R * 0.28 && r < R + 0.025) { const l = nearest(x, z); if (!l.done) on = l; } if (!on) return null; const k = clamp(x * on.x + z * on.z, -on.r0 - 0.04, on.r1 + 0.04); return {p: w.set(cx + on.x * k, Y + 0.044, Z + cz + on.z * k), r: 9, pull: 1}; };
		wheel.over = () => { if (!on) return; roll(wheel); if (share01(on) > 0.72) finish(on); };
		wheel.drop = () => { if (on && share01(on) > 0.3) finish(on); on = null; return !!slices; };
		// a tap does it alone: n lines
		const auto = (n) => { const l = lines.find((q) => !q.done); if (!l || !n || slices || wheel.held || !D.things.includes(wheel)) { if (!slices) D.leave(wheel); return; } on = l; wheel.turn = atan2(l.x, l.z); D.fly(wheel, v.set(cx - l.x * (l.r0 + 0.03), Y + 0.044, Z + cz - l.z * (l.r0 + 0.03)), 0.24, 0.05, () => D.fly(wheel, v.set(cx + l.x * (l.r1 + 0.03), Y + 0.044, Z + cz + l.z * (l.r1 + 0.03)), 0.42, 0, () => { finish(l); if (!slices) auto(n - 1); })); };
		wheel.own = () => { if (on && !wheel.held && wheel.fly) roll(wheel); }; wheel.tap = () => auto(3);

		/* ---------- six slices ---------- */
		const cut = (i) => {
			const a = PI / 3 * i, k = wedge(F, cx, cz, a, U); if (!k) return null; const turn = atan2(cos(a), sin(a)), M = new T.Matrix4().makeScale(1 / U, 1 / U, 1 / U).multiply(new T.Matrix4().makeTranslation(0, 0, -k.mid)).multiply(new T.Matrix4().makeRotationY(-turn)).multiply(new T.Matrix4().makeTranslation(-cx, 0, -cz)), list = [k.g];
			for (const id in bits) { const b = bits[id], G = b.m.geometry; if (!G.boundingSphere) G.computeBoundingSphere(); const mc = b.m.material.color; b.list.forEach((q, n) => { const x = q.x - cx, z = q.z - cz, z1 = x * cos(a) + z * sin(a), x1 = abs(x * sin(a) - z * cos(a)); if (cos(HALF) * x1 - sin(HALF) * z1 > (G.boundingSphere.radius + G.boundingSphere.center.length()) * q.s * 1.9) return; const t = G.clone().applyMatrix4(new T.Matrix4().multiplyMatrices(M, b.put(q, m4))); if (!trim(t, -k.mid / U)) { t.dispose(); return; } b.m.getColorAt(n, c0); const C = t.attributes.color; for (let j = 0; j < C.count; j++) C.setXYZ(j, C.getX(j) * c0.r * mc.r, C.getY(j) * c0.g * mc.g, C.getZ(j) * c0.b * mc.b); list.push(t); }); }
			const kit = new YF.Kit(); kit.list.push(...list); return {G: kit.geometry(), a, turn, long: k.long, mid: k.mid};
		};
		const near = () => D.things.filter((t) => t.name === 'piece');
		// cheese holds on to the neighbours still lying there
		const pull = (t) => { for (const side of [-1, 1]) { const n = near().find((q) => q.i === (t.i + side + 6) % 6 && !q.moved); if (!n) continue; for (let k = 0; k < 3; k++) { const r = t.c.long * rnd(0.3, 0.68), e = t.c.a + side * HALF, x = cx + cos(e) * r, z = cz + sin(e) * r, y = F.top(x, z) + 0.002; o.strings.push({q: s.put(new T.Mesh(o.stringGeo, o.stringMat)), t, a: V(x + cos(n.c.a) * 0.013, Y + y, Z + z + sin(n.c.a) * 0.013), o: V(-side * r * sin(HALF), y, r * cos(HALF) - t.c.mid), max: rnd(0.12, 0.27)}); } } A.sfx('stretch'); };
		const feed = (t) => {
			if (D.eating || !D.things.includes(t)) { D.loose(t); return; } const {G, long, mid} = t.c, fit = min(1, 0.115 / long), G2 = G.clone().rotateX(LEAN).scale(fit, fit, fit), dish = YF.makeFood('pizza', (kk) => kk.list.push(G2)), u = dish.userData, q = fit / U;
			u.food = {...u.food, bites: 4, chews: 1}; u.left = 4; u.low = 0.07; u.spots = [[0, 0.14, 0.27], [0, 0.46, 0.37], [-0.25, 0.85, 0.31], [0.25, 0.86, 0.32]].map(([x, z, r]) => new T.Vector4(x * long * q, (mid - z * long) * sin(LEAN) * q, (z * long - mid) * cos(LEAN) * q, r * long * q));
			dish.position.copy(t.p); dish.quaternion.copy(t.o.quaternion).multiply(new T.Quaternion().setFromAxisAngle(V(1, 0, 0), -LEAN)); dish.scale.setScalar(t.o.scale.x / fit); D.remove(t, true); s.drop(t.o); D.bench.add(dish);
			D.eat(dish, () => { eaten++; o.ate(); if (!near().length) o.over(); }, eaten % 3 === 2);
		};
		const lay = (c, i) => {
			const m = new T.Mesh(c.G, YF.stuff({double: true, bump: 0.0011})), h = new T.Group(); m.castShadow = m.receiveShadow = true; h.add(m); const x = cx + cos(c.a) * c.mid, z = Z + cz + sin(c.a) * c.mid, t = D.add(h, x, z, {r: 0.05, hold: 0.09, k: U, name: 'piece', turn: c.turn, i, c}); t.now = U; h.scale.setScalar(U); h.rotation.y = c.turn;
			const f = D.f, J = YF.CH_I.JawOpen, mouth = () => { const p = D.face(), X = p.x, Q = p.y, b = D.px(t.p); return hypot(b.x - X, b.y - Q) < max(110, D.room.h * 0.23) || t.p.z < 0.24; };
			setTimeout(() => { if (D.closed || t.held || t.moved) return; D.fly(t, v.set(x + cos(c.a) * 0.013, Y, z + sin(c.a) * 0.013), 0.3, 0.022); t.quiet = true; A.touch(i / 5, 'marimba', 0.3); }, 60 + i * 70);
			t.start = () => { if (!t.moved) { if (o.cheesy()) { pull(t); D.react('surprising'); } t.moved = true; } t.bow = 0.55; if (abs(t.turn) > PI) t.turn -= Math.sign(t.turn) * 2 * PI; };
			t.over = (dt) => { t.turn = damp(t.turn, 0, 7, dt); const near = mouth(); f.ext[J] = damp(f.ext[J], near ? 0.5 : 0.12, 10, dt); }; t.drop = (off) => { f.ext[J] = 0; if (!off && mouth()) feed(t); else D.loose(t); return true; }; t.tap = () => feed(t);
		};
		// the slices are made one a frame, then all take the place of the whole at once
		const share = () => { slices = []; dots.visible = false; on = null; D.letGo(wheel); D.fly(wheel, v.set(at(0.95, 0.5), Y + 0.25, Z), 0.6, 0.1, () => D.remove(wheel)); let i = 0; making = () => { if (i < 6) { const c = cut(i++); if (c) slices.push(c); return; } making = null; look.group.visible = false; slices.forEach(lay); D.react('clap', {now: true}); g.fx('star', v.set(cx, Y + 0.12, Z + cz), 8); }; };
		let making = null; D.frees.push(() => { dots.dispose(); });

		return {
			lines, auto, wheel, wedges: () => near().length,
			step(dt) { T0 += dt; if (making) making(); else if (!slices) guide(); },
			// a finger on the pizza is as good as a hand on the wheel
			hold(q) { if (slices || wheel.held || hypot(q.p.x - cx, q.p.z - Z - cz) > R + 0.03 || hypot(q.p.x - q.from.x, q.p.z - q.from.z) < 0.01) return; q.free = false; q.t = wheel; wheel.held = q; wheel.fly = null; wheel.start(q); A.sfx('pick'); },
			tap(q) { if (!slices && !wheel.fly && hypot(q.p.x - cx, q.p.z - Z - cz) < R + 0.02) auto(1); },
			tip() { if (!slices) { const l = lines.find((q) => !q.done); return l && {from: V(cx - l.x * l.r0, Y + 0.03, Z + cz - l.z * l.r0), to: V(cx + l.x * l.r1, Y + 0.03, Z + cz + l.z * l.r1), size: 0.06}; } const t = near()[0]; return t && !D.eating ? {from: t.p, to: V(0, 0.85, 0.14), thing: t, size: 0.06} : null; }
		};
	};
})();
