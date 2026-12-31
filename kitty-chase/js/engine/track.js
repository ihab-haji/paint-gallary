/* Kitty Chase — track logic: runner kinematics (Sim), hand-authored obstacle chunks, the reachability solver,
   the chunk generator (Run) and the autoplay bot. Pure logic (no THREE, no DOM) so tools/fairness-test.js runs it in node.

   Conventions: the runner moves toward -Z at speed v. Lanes 0,1,2 at x = -2.4, 0, +2.4.
   A collider is a box {x0,x1,y0,y1,z0,z1} (z0 = far end, z1 = near end) plus off (how far a moving one has driven toward +Z).
   y0 > 0 means it hangs (slide under it). ramp means its top rises from 0 at z1 to y1 at z0. Tops are floors you can run on. */
(function (root) {
	'use strict';
	var KC = root.KC = root.KC || {};
	var T = KC.Track = {};
	var LW = T.LANE_W = 2.4;
	var P = T.P = {
		g: 32, jumpV: 9.96, superV: 14.8, laneT: 0.17, slideT: 0.72, dropV: -24, coyote: 0.1, buffer: 0.16, brink: 0.12,
		springV: 15.5, moonG: 0.42, tinyK: 0.42, giantK: 2.1, air: [0.15, 1.85, 3.55], airV: 11,
		standH: 1.15, slideH: 0.6, airH: 0.95, halfW: 0.3, halfD: 0.26, stepTol: 0.42
	};
	var DT = 1 / 60, NSUB = 4, LD = DT * NSUB;   // solver: sim step, steps per decision, seconds per decision
	var TT = 2.6;                                 // seconds an oncoming vehicle drives before it meets the runner
	var now = (typeof performance !== 'undefined' && performance.now) ? function () { return performance.now(); } : Date.now;

	function laneX(l) { return (l - 1) * LW; }
	T.laneX = laneX;
	T.LD = LD;
	T.AHEAD = 190;
	T.POWERS = ['magnet', 'superJump', 'shield', 'flight', 'x2', 'boost'];
	// speed is a function of distance, so the speed at any chunk is known when the chunk is built
	T.speedAt = function (d) { var k = (d - 120) / 3000; k = k < 0 ? 0 : k > 1 ? 1 : k; return 9 + 11 * (1 - (1 - k) * (1 - k)); };
	T.beat = function (v, d) { var b = 0.64 - (v - 9) / 11 * 0.17; return d < 400 ? b * 1.25 : b; };
	T.level = function (d) { var k = (d - 220) / 2600; return 4 * (k < 0 ? 0 : k > 1 ? 1 : k); };
	// the run travels through zones in a story order, round and round; each is ZONE_LEN metres (seven world segments)
	T.ZONES = ['quay', 'oldtown', 'canal', 'beach', 'lighthouse', 'market'];
	T.ZONE_LEN = 336;
	T.zoneAt = function (d) { var i = Math.floor((d < 0 ? 0 : d) / T.ZONE_LEN); return {index: i, id: T.ZONES[i % T.ZONES.length]}; };

	/* ---------- Sim: the runner's kinematics. The game steps it at 120 Hz; the solver and the bot use the very same code. ---------- */
	var S = T.Sim = {mx: 0, my: 0, mz: 0};   // extra safety margins the solver adds so its paths hold in the real game at any frame timing
	S.make = function (lane, z) {
		return {lane: lane, prev: lane, x: laneX(lane), x0: laneX(lane), lt: 1, y: 0, vy: 0, ground: true, slide: 0, coy: 0, jbuf: 0, sbuf: 0,
			z: z || 0, sj: false, sw: 0, floor: 0, hit: null, side: false, landed: false, smash: null, jumped: false, mod: '', air: false, lvl: 0, ev: ''};
	};
	S.copy = function (a, b) {
		b = b || {};
		b.lane = a.lane; b.prev = a.prev; b.x = a.x; b.x0 = a.x0; b.lt = a.lt; b.y = a.y; b.vy = a.vy; b.ground = a.ground; b.slide = a.slide;
		b.coy = a.coy; b.jbuf = a.jbuf; b.sbuf = a.sbuf; b.z = a.z; b.sj = a.sj; b.sw = a.sw; b.floor = a.floor; b.hit = null; b.side = false; b.landed = false;
		b.smash = null; b.jumped = false; b.mod = a.mod; b.air = a.air; b.lvl = a.lvl; b.ev = '';
		return b;
	};
	// a collider that a switch puts there (when) or takes away (unless): s.sw is the last switch he set off
	function out(c, s) { return (c.when && c.when !== s.sw) || (c.unless && c.unless === s.sw); }
	T.out = out;
	function jump(s) { s.vy = (s.sj ? P.superV : P.jumpV) * (s.mod === 'tiny' ? 0.72 : 1); s.ground = false; s.slide = 0; s.coy = 0; s.jbuf = 0; s.jumped = true; }
	// a: 'L' | 'R' | 'J' | 'S'. Returns true when the move happened now (a jump in the air is buffered and returns false).
	S.act = function (s, a) {
		if (a === 'L' || a === 'R') {
			var nl = s.lane + (a === 'L' ? -1 : 1);
			if (nl < 0 || nl > 2) return false;
			s.prev = s.lane; s.lane = nl; s.x0 = s.x; s.lt = 0;
			return true;
		}
		// flying (jetpack): up and down move between three heights instead of jumping and sliding
		if (s.air) {
			nl = s.lvl + (a === 'J' ? 1 : -1);
			if (nl < 0 || nl > 2) return false;
			s.lvl = nl;
			return true;
		}
		if (a === 'J') {
			if (s.ground || s.coy > 0) { jump(s); return true; }
			s.jbuf = P.buffer;
			return false;
		}
		if (a === 'S') {
			if (s.mod === 'giant') return false;
			if (s.ground) { s.slide = P.slideT; return true; }
			if (s.vy > P.dropV) s.vy = P.dropV;   // fast drop, then roll on landing
			s.sbuf = 0.45;
			return true;
		}
		return false;
	};
	// mode 0 normal, 1 ghost (hits ignored: stumble grace), 2 boost (smash small things, hop onto big ones), 3 flying (no ground, no hits)
	S.step = function (s, dt, v, cols, n, mode) {
		var i, c, k, e, h, top, q, cz0, cz1, floor = 0, bn = 0, mx = S.mx, my = S.my, mz = S.mz, zp = s.z, mod = '', pit = null, tiny, gr, hw;
		s.hit = null; s.side = false; s.landed = false; s.smash = null; s.jumped = false; s.ev = '';
		if (s.lt < P.laneT) {
			s.lt += dt; k = s.lt / P.laneT; if (k > 1) k = 1;
			e = 1 - (1 - k) * (1 - k) * (1 - k);
			s.x = s.x0 + (laneX(s.lane) - s.x0) * e;
		}
		s.z -= v * dt;
		if (mode === 3) { s.ground = false; s.vy = 0; s.slide = 0; s.floor = 0; s.mod = ''; s.air = false; return; }
		// special colliders: zones change how he moves while he is inside; triggers act once, as he crosses their near edge in their lane
		for (i = 0; i < n; i++) {
			c = cols[i];
			if (!c.fx || c.dead || out(c, s)) continue;
			if (c.fx === 'zone') { if (s.z <= c.z1 && s.z > c.z0) mod = c.mod; continue; }
			if (!(zp > c.z1 && s.z <= c.z1) || (c.lane >= 0 && c.lane !== s.lane)) continue;
			if (c.fx === 'push') {   // a gust: one lane sideways, unless he ducks under it (low: a banana peel, unless he hops over it)
				k = s.lane + c.dir;
				if ((c.low ? s.y < 0.3 + my : s.slide <= 0) && k >= 0 && k <= 2) { s.prev = s.lane; s.lane = k; s.x0 = s.x; s.lt = 0; s.ev = c.low ? 'slip' : 'push'; s.evc = c; }
			} else if (c.fx === 'spring') { if (s.y < 0.5) { s.vy = P.springV; s.ground = false; s.slide = 0; s.coy = 0; s.ev = 'spring'; } }
			else if (c.fx === 'switch') { s.sw = c.id; s.ev = 'switch'; s.evc = c; }
			else if (c.fx === 'portal') { s.lane = s.prev = c.to; s.x = s.x0 = laneX(c.to); s.lt = P.laneT; s.ev = 'portal'; }
		}
		if (mod !== s.mod) { if (mod === 'giant') s.slide = 0; s.mod = mod; }
		tiny = mod === 'tiny'; gr = mod === 'moon' ? P.g * P.moonG : P.g;
		if (mod === 'air') { if (!s.air) { s.air = true; s.lvl = 1; s.slide = 0; s.ground = false; s.coy = s.jbuf = s.sbuf = 0; } }
		else if (s.air) { s.air = false; s.vy = 0; }
		if (s.air) {
			e = P.air[s.lvl] - s.y; k = P.airV * dt; s.y += e > k ? k : e < -k ? -k : e; s.vy = 0; s.floor = 0;
			for (i = 0; i < n; i++) {
				c = cols[i];
				if (c.dead || c.fx || c.pit || c.plat || mode === 1 || (c.beh && !c.off) || out(c, s)) continue;
				if (s.z + P.halfD + mz < c.z0 + c.off || s.z - P.halfD - mz > c.z1 + c.off || s.x + P.halfW + mx < c.x0 || s.x - P.halfW - mx > c.x1) continue;
				if (s.y + P.airH > c.y0 - my && s.y < c.y1 + my) { if (mode === 2) s.smash = c; else s.hit = c; }
			}
			if (s.hit) s.side = s.lt < P.laneT && !(laneX(s.prev) >= s.hit.x0 && laneX(s.prev) <= s.hit.x1);
			return;
		}
		if (!s.ground) { s.y += s.vy * dt - 0.5 * gr * dt * dt; s.vy -= gr * dt; }
		if (s.slide > 0) s.slide -= dt;
		if (s.coy > 0) s.coy -= dt;
		if (s.jbuf > 0) s.jbuf -= dt;
		if (s.sbuf > 0) s.sbuf -= dt;
		h = (s.slide > 0 ? P.slideH : (s.ground ? P.standH : P.airH)) * (tiny ? P.tinyK : mod === 'giant' ? P.giantK : 1); hw = P.halfW * (tiny ? 0.6 : 1);
		var px0 = s.x - hw - mx, px1 = s.x + hw + mx, pz0 = s.z - P.halfD - mz, pz1 = s.z + P.halfD + mz;
		for (i = 0; i < n; i++) {
			c = cols[i];
			if (c.dead || c.fx || (c.beh && !c.off) || out(c, s)) continue;
			cz0 = c.z0 + c.off; cz1 = c.z1 + c.off;
			if (c.pit) { if (s.z < cz1 + mz && s.z > cz0 - mz && s.x > c.x0 && s.x < c.x1) pit = c; continue; }
			// something that carries him over a pit counts only where it surely does (the solver's margins shrink it)
			if (c.plat) { if (s.z < cz1 + P.halfD - mz && s.z > cz0 - P.halfD + mz && s.x > c.x0 && s.x < c.x1 && s.y >= c.y1 - P.stepTol && c.y1 > floor) { floor = c.y1; bn = 0; } continue; }
			if ((mod === 'giant' || mod === 'dcart') && c.sm) { if (pz1 >= cz0 && pz0 <= cz1 && px1 >= c.x0 && px0 <= c.x1 && s.y < c.y1) s.smash = c; continue; }
			if (pz1 < cz0 || pz0 > cz1 || px1 < c.x0 || px0 > c.x1) continue;
			if (c.y0 > 0) {
				if (s.y + h > c.y0 - my && s.y < c.y1) { if (mode === 2) s.smash = c; else if (mode !== 1) s.hit = c; }
				continue;
			}
			top = c.y1;
			if (c.ramp) { q = (cz1 - pz0 - mz) / (cz1 - cz0); top = c.y1 * (q < 0 ? 0 : q > 1 ? 1 : q); }
			// (with the solver's margins a top holds him a little less far than it really does, so its paths never jump off too late)
			if (s.y >= top - P.stepTol + (c.ramp ? 0 : my)) { if (top > floor && (c.ramp || c.rmp || !mz || (s.z < cz1 + P.halfD - mz && s.z > cz0 - P.halfD + mz))) { floor = top; bn = c.bn || 0; } }
			else if (mode === 2) { if (c.sm) s.smash = c; else if (top > floor) floor = top; }
			else if (mode !== 1) s.hit = c;
		}
		if (s.hit) s.side = s.lt < P.laneT && !(laneX(s.prev) >= s.hit.x0 && laneX(s.prev) <= s.hit.x1);
		s.floor = floor;
		if (mode === 2 && s.y < floor) {
			s.y += (floor - s.y) * Math.min(1, 16 * dt);
			if (floor - s.y < 0.02) s.y = floor;
			s.vy = 0; s.ground = true;
		} else if (bn && s.y <= floor && (s.ground || s.vy <= 0)) {   // a stretched awning: up again
			s.y = floor; s.vy = bn; s.ground = false; s.slide = s.coy = s.jbuf = s.sbuf = 0; s.ev = 'bounce';
		} else if (s.ground) {
			if (floor < s.y - 0.001) {
				if (s.y - floor < 0.3 && !pit) s.y = floor;
				else { s.ground = false; s.vy = 0; s.coy = P.coyote; }
			} else s.y = floor;
		} else if (s.vy <= 0 && s.y <= floor) {
			s.y = floor; s.vy = 0; s.ground = true; s.landed = true;
			if (s.sbuf > 0) { s.slide = P.slideT; s.sbuf = 0; }
			else if (s.jbuf > 0) jump(s);
		}
		// a small foot may be over the edge for a moment: he falls only after P.brink s (the solver's paths never count on it)
		if (pit && floor <= 0 && s.y < 0.06 && !s.hit && mode === 0) { s.sink = (s.sink || 0) + dt; if (mz || s.sink > P.brink) { s.hit = pit; s.side = false; s.sink = 0; } } else s.sink = 0;
	};

	/* ---------- obstacle kinds: what each chunk letter puts in a lane ---------- */
	var ITEMS = {
		j: [{kind: 'barrier', len: 0.5, hw: 1.05, y1: 0.6, sm: 1, pad: 0.06}],
		s: [{kind: 'bar', len: 0.4, hw: 1.2, y0: 1.0, y1: 2.4, sm: 1, pad: 0}],
		x: [{kind: 'crates', len: 1.6, hw: 0.9, y1: 2.05, sm: 1, pad: 0.1}],   // too tall to hop onto: a normal jump tops out at 1.55 m
		v: [{kind: 'van', len: 4.6, hw: 0.95, y1: 2.1, pad: 0.1}],
		b: [{kind: 'bus', len: 11, hw: 1.0, y1: 3.0, pad: 0.1}],
		B: [{kind: 'rampBus', len: 5.5, hw: 1.0, y1: 3.0, ramp: 1, pad: 0}, {kind: 'bus', len: 11, hw: 1.0, y1: 3.0, pad: 0}],
		T: [{kind: 'rampTruck', len: 3, hw: 1.0, y1: 1.15, ramp: 1, pad: 0}, {kind: 'truck', len: 7.4, hw: 1.0, y1: 1.15, cab: 2.2, cabH: 2.15, pad: 0}],
		o: [{kind: 'van', len: 4.6, hw: 0.95, y1: 2.1, vz: 7, pad: 0.1}],
		O: [{kind: 'bus', len: 11, hw: 1.0, y1: 3.0, vz: 5, pad: 0.1}],
		// the later mechanics (each one is first met alone: see INTRO)
		r: [{kind: 'roll', len: 0.9, hw: 0.85, y1: 0.8, vz: 6, sm: 1, pad: 0.05}],           // a barrel rolling down the lane: hop it or step aside
		g: [{kind: 'gull', len: 0.7, hw: 1.1, y0: 1.0, y1: 2.3, vz: 9, sm: 1, pad: 0}],      // a gull swooping low: slide under it
		w: [{kind: 'swing', len: 0.4, hw: 1.2, y0: 1.0, y1: 2.4, sm: 1, pad: 0, shift: 1}],  // a hanging sign that swings in from the next lane: slide under it
		c: [{kind: 'van', len: 4.6, hw: 0.95, y1: 2.1, pad: 0.1, shift: 1}],                 // a van that pulls into this lane, well ahead of the runner
		d: [{kind: 'draw', len: 0.7, hw: 1.2, y1: 0.62, sm: 1, pad: 0.05}]                    // the lip of a rising drawbridge: jump it
	};
	// A "shift" obstacle is drawn sliding in from the next lane, but it is in its final lane (where its collider always is) by the time
	// the runner is SHIFT_END seconds away, so the solver's static check holds and there is time to react.
	T.SHIFT_START = 3.0; T.SHIFT_END = 1.7;
	var NEW = {r: 1, g: 1, w: 1, c: 1, d: 1};
	// [template that shows the mechanic alone, metres from which it may appear]
	var INTRO = {r: ['f1', 420], g: ['f2', 680], d: ['f3', 940], w: ['f4', 1200], c: ['f5', 1460]};
	// what each zone likes to put in the way (weights on templates that hold the letter)
	var ZB = {quay: {r: 3, x: 1.6, o: 1.6, T: 1.6}, oldtown: {s: 2.2, w: 3, j: 1.3}, canal: {d: 3.5, j: 1.5, v: 1.3}, beach: {g: 3, j: 1.6, s: 1.3}, lighthouse: {r: 2.2, g: 2.2, O: 1.5}, market: {x: 2.4, c: 3, v: 1.6, B: 1.6}};
	var STALL = {kind: 'stall', len: 2.0, hw: 0.95, y1: 2.2, sm: 1, pad: 0.1};
	T.ITEMS = ITEMS;

	/* ---------- chunks: hand-authored rows. [beats before the row, 'LMR' cells]. A beat is reaction time, so it scales with speed. ---------- */
	function tpl(id, tier, rows, extra) { var t = {id: id, tier: tier, rows: rows}, k; for (k in extra) t[k] = extra[k]; return t; }
	var TPL = T.TEMPLATES = [
		tpl('a1', 0, [[0, '.j.']]), tpl('a2', 0, [[0, 'j.j']]), tpl('a3', 0, [[0, 'x..'], [2, '..x']]), tpl('a4', 0, [[0, '.x.'], [2.5, 'j.j']]),
		tpl('a5', 0, [[0, 's..'], [2, '.s.'], [2, '..s']]), tpl('a6', 0, [[0, 'jjj']]), tpl('a7', 0, [[0, 'sss']]), tpl('a8', 0, [[0, 'x.x']]),
		tpl('a9', 0, [[0, 'xx.']]), tpl('a10', 0, [[0, '.B.']]),
		tpl('b1', 1, [[0, 'jjj'], [3, 'sss']]), tpl('b2', 1, [[0, 'xjx']]), tpl('b3', 1, [[0, 'xsx']]), tpl('b4', 1, [[0, 'x.x'], [2.5, '.x.']]),
		tpl('b5', 1, [[0, 'xx.'], [3, '.xx']]), tpl('b6', 1, [[0, 'v..'], [1.5, '..j']]), tpl('b7', 1, [[0, 'xBx']]), tpl('b8', 1, [[0, 'jsj']]),
		tpl('b9', 1, [[0, 'v.v'], [2, '.j.']]), tpl('b10', 1, [[0, 'B.x'], [2, '.j.']]),
		tpl('c1', 2, [[0, 'xx.'], [2.5, 'x.x'], [2.5, '.xx']]), tpl('c2', 2, [[0, 'o..']]), tpl('c3', 2, [[0, 'xo.']]),
		tpl('c4', 2, [[0, 'b.b'], [1.5, '.j.'], [2, '.s.']]), tpl('c5', 2, [[0, 'B.b'], [2, '.x.']]), tpl('c6', 2, [[0, 'T.x']]),
		tpl('c7', 2, [[0, 'jjj'], [2.5, 'xsx']]), tpl('c8', 2, [[0, 'vjv']]), tpl('c9', 2, [[0, 'sjs'], [2.5, 'jsj']]), tpl('c10', 2, [[0, '.B.'], [1, '.b.']]),
		tpl('d1', 3, [[0, 'o.o']]), tpl('d2', 3, [[0, 'Bbx']]), tpl('d3', 3, [[0, 'jxj'], [2, 'x.x'], [2, 'sxs']]), tpl('d4', 3, [[0, 'O..'], [1.5, '.x.']]),
		tpl('d5', 3, [[0, 'bBb']]), tpl('d6', 3, [[0, 'T.T'], [1.5, '.s.']]), tpl('d7', 3, [[0, 'ox.'], [2.5, '..j']]), tpl('d8', 3, [[0, 'sss'], [2, 'jjj'], [2, 'sss']]),
		tpl('d9', 3, [[0, 'v.x'], [1.5, '.o.']]),
		tpl('e1', 4, [[0, 'jjj'], [1.6, 'sss'], [1.6, 'jjj']]), tpl('e2', 4, [[0, 'xx.'], [1.7, '.xx'], [1.7, 'xx.']]), tpl('e3', 4, [[0, 'o.x'], [2, 'x.o']]),
		tpl('e4', 4, [[0, 'xsx'], [1.6, 'xjx'], [1.6, 'xsx']]), tpl('e5', 4, [[0, 'BxB'], [3, '.o.']]), tpl('e6', 4, [[0, 'O.O']]),
		tpl('e7', 4, [[0, 'jsj'], [1.6, 'sjs'], [1.6, 'x.x']]),
		tpl('f1', 1, [[0, '.r.']]), tpl('f2', 1, [[0, '.g.']]), tpl('f3', 1, [[0, 'ddd']]), tpl('f4', 1, [[0, '.w.']]), tpl('f5', 2, [[0, 'c..']]),
		tpl('g1', 2, [[0, 'r.r']]), tpl('g2', 2, [[0, 'g.g'], [2.5, '.j.']]), tpl('g3', 2, [[0, 'ddd'], [3, 'sss']]), tpl('g4', 2, [[0, 'w.x']]), tpl('g5', 3, [[0, 'c.x']]),
		tpl('h1', 3, [[0, 'rgr']]), tpl('h2', 3, [[0, 'x.c'], [2.5, '.r.']]), tpl('h3', 3, [[0, 'ddd'], [2, 'g.g']]), tpl('h4', 3, [[0, 'wsw']]), tpl('h5', 4, [[0, 'c.c'], [2, '.r.']]),
		tpl('h6', 4, [[0, 'rrr']]), tpl('h7', 4, [[0, 'gxg'], [2, 'ddd']]), tpl('h8', 4, [[0, 'B.x'], [1.5, 'g..']])
	];
	TPL.forEach(function (t) { var s = '', r, i, c; for (r = 0; r < t.rows.length; r++) for (i = 0; i < 3; i++) { c = t.rows[r][1].charAt(i); if (c !== '.' && s.indexOf(c) < 0) s += c; } t.letters = s; });
	var SPECIAL = {
		intro: tpl('intro', 0, [], {fixed: 1, lead: 5, exit: 0}),
		rest: tpl('rest', 0, [], {fixed: 1, lead: 3, exit: 0}),
		bonus: tpl('bonus', 0, [], {fixed: 1, lead: 15, exit: 0, bonus: 1}),
		breath: tpl('breath', 0, [], {fixed: 1, lead: 8, exit: 0, bonus: 2}),   // the calm stretch after a gauntlet: nothing but coins
		// first run: teaches left, right, jump, slide in that order (the engine freezes time until the right swipe)
		tut: tpl('tut', 0, [[2, '.xx'], [5, 'x..'], [5, 'jjj'], [5, 'sss']], {fixed: 1, tut: 1})
	};

	function addObs(ch, p, lane, z, v, rng, afterRamp) {
		var x = laneX(lane), pad = p.pad || 0;
		var o = {kind: p.kind, lane: lane, x: x, z: z, len: p.len, h: p.y1, vz: p.vz || 0, zAct: 0, act: false, off: 0, hid: false,
			variant: (rng() * 4) | 0, tint: (rng() * 6) | 0, cols: [], ch: ch, slot: -1, shift: 0};
		if (p.vz) { o.z = z - p.vz * TT; o.zAct = z + v * TT; }
		function col(z1, z0, y0, y1, ramp) {
			var c = {x0: x - p.hw, x1: x + p.hw, y0: y0, y1: y1, z0: z0, z1: z1, off: 0, ramp: !!ramp, sm: !!p.sm, dead: false, o: o, rmp: !!afterRamp || !!p.cab};
			o.cols.push(c); ch.cols.push(c);
			return c;
		}
		if (p.cab) {
			col(o.z, o.z - (p.len - p.cab), 0, p.y1, false);
			col(o.z - (p.len - p.cab), o.z - p.len, 0, p.cabH, false).rmp = false;
		} else col(o.z - pad, o.z - p.len + pad, p.y0 || 0, p.y1, p.ramp);
		ch.obs.push(o);
		return o;
	}
	function buildChunk(t, z0, v, d, rng, mirror) {
		var ch = {id: t.id, tier: t.tier, z0: z0, z1: z0, v: v, dist: d, obs: [], cols: [], coins: [], items: [], power: null, tut: null, lanes: null, alive: true, mirror: mirror};
		var bm = T.beat(v, d) * v, z = z0 - (t.lead === undefined ? 2 : t.lead) * bm, busy = [z0, z0, z0], r, l, i, cell, parts, p, zi, o, a, c;
		for (r = 0; r < t.rows.length; r++) {
			var cells = t.rows[r][1];
			z -= t.rows[r][0] * bm;
			// a lane that still holds a long vehicle pushes the whole row back, so nothing ever overlaps
			for (l = 0; l < 3; l++) if (cells.charAt(mirror ? 2 - l : l) !== '.' && z > busy[l] - bm) z = busy[l] - bm;
			for (l = 0; l < 3; l++) {
				cell = cells.charAt(mirror ? 2 - l : l);
				if (cell === '.') continue;
				parts = ITEMS[cell]; zi = z;
				for (i = 0; i < parts.length; i++) {
					p = parts[i];
					if (cell === 'x' && rng() < 0.4) p = STALL;
					o = addObs(ch, p, l, zi, v, rng, i > 0);
					if (p.shift) {   // it comes in from a free neighbour lane (none free: it just hangs there)
						a = l > 0 && cells.charAt(mirror ? 3 - l : l - 1) === '.'; c = l < 2 && cells.charAt(mirror ? 1 - l : l + 1) === '.';
						o.shift = (a && c ? (rng() < 0.5 ? -1 : 1) : a ? -1 : c ? 1 : 0) * LW;
					}
					zi -= p.len;
				}
				// an oncoming vehicle owns its lane all the way back to where it starts
				busy[l] = parts[0].vz ? zi - parts[0].vz * TT - 1.5 : zi;
			}
			if (t.tut) (ch.tut = ch.tut || []).push(z);
		}
		ch.z1 = Math.min(z, busy[0], busy[1], busy[2]) - (t.exit === undefined ? 1.5 : t.exit) * bm;
		return ch;
	}
	T.buildChunk = buildChunk; T.TT = TT;

	// solver copies of colliders: off0 = where it is now, and when it starts to move (seconds from now)
	function cloneCols(cols, zNow, v, out) {
		var i, c, o, res = out || [];
		res.length = 0;
		for (i = 0; i < cols.length; i++) {
			c = cols[i]; o = c.o;
			if (c.dead) continue;
			res.push({x0: c.x0, x1: c.x1, y0: c.y0, y1: c.y1, z0: c.z0, z1: c.z1, off: c.off, off0: c.off, ramp: c.ramp, sm: c.sm, dead: false, rmp: c.rmp,
				fx: c.fx, mod: c.mod, lane: c.lane, dir: c.dir, to: c.to, pit: c.pit, plat: c.plat, beh: c.beh, when: c.when, unless: c.unless, id: c.id, low: c.low, bn: c.bn, mv: c.mv, bx0: c.bx0, bx1: c.bx1, vz: o ? o.vz : 0, tAct: o && o.vz ? (o.act ? 0 : (zNow - o.zAct) / v) : 0});
		}
		return res;
	}
	T.cloneCols = cloneCols; T.setOff = setOff;
	// mv(c, z): a mover puts its collider where it belongs while the runner is at z, so the game, the solver and the bot always agree
	function setOff(c, t, z) { c.off = c.vz ? c.off0 + c.vz * Math.max(0, t - c.tAct) : c.off0; if (c.mv) c.mv(c, z); }

	/* ---------- Solver: layered search over (lane, lane-change phase, height, slide) with the real Sim.
	   Every state in a layer shares the same time and z, so it is a small exact DP. mask says which start lanes reach a state. ---------- */
	function keyOf(s) {
		var done = s.lt >= P.laneT, ltq = done ? 3 : Math.min(2, Math.round(s.lt / LD));
		var sq = s.slide > 0 ? Math.min(15, Math.ceil(s.slide / LD - 1e-6)) : 0;
		var sw = (s.sw % 97) * 1e11;
		if (s.air) return -sw - ((((s.lane * 3 + (done ? s.lane : s.prev)) * 4 + ltq) * 3 + s.lvl) * 1000 + Math.round(s.y * 50)) - 1;
		return sw + ((((((s.lane * 3 + (done ? s.lane : s.prev)) * 4 + ltq) * 2 + (s.ground ? 1 : 0)) * 16 + sq) * 2 + (s.coy > 0 ? 1 : 0)) * 1000
			+ Math.round(s.y * 50)) * 1000 + Math.round((s.vy + 40) * 10);
	}
	function Solver(cols, o) {
		var i;
		this.v = o.v; this.z = o.z0; this.zEnd = o.z1; this.t = 0; this.li = 0; this.cols = cols; this.pref = o.pref || null;
		this.done = false; this.best = null; this.deep = null; this.mask = 0; this.near = []; this.map = new Map(); this.layer = [];
		for (i = 0; i < o.origins.length; i++) {
			this.layer.push({s: o.origins[i], mask: 1 << i, cost: (o.pathOrigin === undefined || o.pathOrigin === i) ? 0 : Infinity, par: null, act: null, li: 0});
		}
	}
	function cand(nd, a) { var s = S.copy(nd.s); if (a) S.act(s, a); return {s: s, par: nd, act: a, dead: false}; }
	// a state that would run into something soon unless it acts: costs a little, so paths act in good time
	function danger(s, cols, v) {
		var i, c, d, lx = laneX(s.lane), pen = 0;
		if (s.air) return 0;
		for (i = 0; i < cols.length; i++) {
			c = cols[i];
			if (c.ramp || c.rmp || c.fx || c.plat || c.vz < 0 || out(c, s) || (c.pit && s.y > 0.1) || ((s.mod === 'giant' || s.mod === 'dcart') && c.sm) || lx < c.x0 || lx > c.x1) continue;
			d = s.z - (c.z1 + c.off);
			if (d < 0) continue;
			var low = c.y0 > 0 || c.y1 < 1 || c.y1 - s.y < 1.3;
			if (d > (v + c.vz) * (low ? 0.33 : 0.6)) continue;
			if (c.y0 > 0 ? !(s.slide > 0.15) : (c.y1 < 1 ? s.ground : s.y < c.y1 - P.stepTol)) pen = 0.35;
		}
		return pen;
	}
	Solver.prototype.stepLayer = function () {
		var v = this.v, cols = this.cols, L = this.layer, cs = [], i, j, k, n, c, nd, s, tj, zj, busy = false;
		var zA = this.z + 2, zB = this.z - v * 1.2;
		for (i = 0; i < cols.length; i++) { c = cols[i]; setOff(c, this.t, this.z); if (c.mv || c.beh && c.off || c.z1 + c.off + c.vz * 1.2 > zB && c.z0 + c.off < zA) busy = true; }
		for (i = 0; i < L.length; i++) {
			nd = L[i]; s = nd.s;
			cs.push(cand(nd, null));
			if (s.lt >= P.laneT) { if (s.lane > 0) cs.push(cand(nd, 'L')); if (s.lane < 2) cs.push(cand(nd, 'R')); }
			if (s.air) {
				if (s.lvl < 2 && Math.abs(P.air[s.lvl] - s.y) < 0.3) cs.push(cand(nd, 'J'));
				if (s.lvl > 0 && Math.abs(P.air[s.lvl] - s.y) < 0.3) cs.push(cand(nd, 'S'));
			} else if (busy || s.y > 0.3) {
				if (s.ground || s.coy > 0) cs.push(cand(nd, 'J'));
				if (s.ground && s.slide <= 0 && s.mod !== 'giant') cs.push(cand(nd, 'S'));
			}
		}
		// the margins cover half a step of travel each way, so a hit between two samples cannot slip through
		S.mx = 0.3; S.my = 0.1; S.mz = 0.08 + (v + 7) * DT * 0.5;
		for (j = 0; j < NSUB; j++) {
			tj = this.t + (j + 1) * DT; zj = this.z - v * (j + 1) * DT; n = 0;
			for (i = 0; i < cols.length; i++) { c = cols[i]; setOff(c, tj, zj); if (c.z1 + c.off > zj - 1.2 && c.z0 + c.off < zj + 1.2) this.near[n++] = c; }
			for (k = 0; k < cs.length; k++) { c = cs[k]; if (c.dead) continue; S.step(c.s, DT, v, this.near, n, 0); if (c.s.hit) c.dead = true; }
		}
		S.mx = 0; S.my = 0; S.mz = 0;
		this.t += LD; this.z -= v * LD; this.li++;
		var map = this.map, next = [], cost, key, ex, pl = this.pref ? this.pref(this.z) : -1;
		map.clear();
		for (k = 0; k < cs.length; k++) {
			c = cs[k];
			if (c.dead) continue;
			s = c.s;
			cost = c.par.cost + (c.act ? 1 - 0.002 * this.li : 0) + danger(s, cols, v) + (pl >= 0 ? 0.04 * Math.abs(s.lane - pl) : 0);
			key = keyOf(s); ex = map.get(key);
			if (!ex) { ex = {s: s, mask: c.par.mask, cost: cost, par: c.par, act: c.act, li: this.li}; map.set(key, ex); next.push(ex); }
			else { ex.mask |= c.par.mask; if (cost < ex.cost) { ex.cost = cost; ex.par = c.par; ex.act = c.act; } }
		}
		if (!next.length || this.z <= this.zEnd) {
			var src = next.length ? next : L, b = null, m = 0;
			for (i = 0; i < src.length; i++) { m |= src[i].mask; if (!b || src[i].cost < b.cost) b = src[i]; }
			if (next.length) { this.mask = m; this.best = b && b.cost < Infinity ? b : null; } else this.deep = b;
			this.done = true;
		}
		this.layer = next;
	};
	// runs until done or the time budget (ms) is used; returns true when done
	Solver.prototype.run = function (budget) {
		var t0 = budget ? now() : 0;
		while (!this.done) { this.stepLayer(); if (budget && now() - t0 > budget) break; }
		return this.done;
	};
	// the cheapest way through from the path origin: [{li: decision index, a}]
	Solver.prototype.path = function () {
		var acts = [], nd = this.best;
		for (; nd && nd.par; nd = nd.par) if (nd.act) acts.push({li: nd.li - 1, a: nd.act});
		return acts.reverse();
	};
	T.Solver = Solver;

	// plays a list of decisions through the Sim (any dt). cb(s, t) each step. Returns false on a hit.
	T.replay = function (cols, v, z1, s, acts, dt, cb) {
		var t = 0, ai = 0, n, i, c, step = 0, near = [];
		while (s.z > z1) {
			while (ai < acts.length && acts[ai].li * LD <= step * dt + 1e-9) { S.act(s, acts[ai].a); ai++; }
			step++; t = step * dt; n = 0;
			for (i = 0; i < cols.length; i++) { c = cols[i]; setOff(c, t, s.z); if (c.z1 + c.off > s.z - 3 && c.z0 + c.off < s.z + 3) near[n++] = c; }
			S.step(s, dt, v, near, n, 0);
			if (s.hit) return false;
			if (cb) cb(s, t);
		}
		return true;
	};

	/* ---------- coins: laid along the solver's own path, so they show a route that works ---------- */
	function layCoins(ch, acts, lane, run, dense) {
		var v = ch.v, sp = Math.max(1.5, Math.min(2.4, v * 0.13)), acc = sp * 0.5, pts = [], lanes = [], li = -1, s = S.make(lane, ch.z0);
		T.replay(cloneCols(ch.cols, ch.z0, v), v, ch.z1, s, acts, DT, function (st, t) {
			var l = Math.floor(t / LD);
			if (l !== li) { li = l; lanes.push(st.lane); }
			acc += v * DT;
			if (acc >= sp) {
				acc -= sp;
				pts.push({x: st.x, y: st.y + (st.slide > 0 ? 0.45 : 0.8), z: st.z, k: !st.ground || st.slide > 0 || st.lt < P.laneT, g: st.ground && st.y < 0.1});
			}
		});
		ch.lanes = lanes;
		var rng = run.rng, i = 0, n = pts.length, j, keep, pw = -1, sp = -1, due;
		if (run.power && !dense && !ch.noPower && -ch.z0 >= run.nextPower) {
			for (j = 2; j < Math.min(n, 12); j++) if (pts[j].g && !pts[j].k) { pw = j; break; }
			if (pw >= 0) {
				var ids = T.POWERS, id;
				do { id = ids[(rng() * ids.length) | 0]; } while (id === run.lastPower || (id === 'flight' && -ch.z0 < 300));
				if (run.forcePower) { id = run.forcePower; run.forcePower = null; }
				run.lastPower = id;
				ch.power = {id: id, x: pts[pw].x, y: 1.05, z: pts[pw].z, alive: true};
				run.nextPower = -ch.z0 + 330 + rng() * 240;
			}
		}
		// a surprise (letter, gem, gift, fish, sticker): one at most per chunk, on a plain stretch of the same safe path
		due = run.surprises && !dense && !ch.noPower ? run.due(-ch.z0) : null;
		if (due) {
			for (j = Math.max(3, pw + 4); j < n - 1; j++) if (pts[j].g && !pts[j].k) { sp = j; break; }
			if (sp >= 0) { ch.items.push({kind: due.kind, id: due.id, x: pts[sp].x, y: 1.0, z: pts[sp].z, alive: true}); run.took(due.kind, -ch.z0); }
		}
		while (i < n) {
			keep = dense ? n : 5 + ((rng() * 5) | 0);
			for (j = 0; i < n && (j < keep || pts[i].k); j++, i++) {
				if (sp >= 0 && Math.abs(i - sp) < 2) continue;
				if (pw >= 0 && Math.abs(i - pw) < 2) continue;
				ch.coins.push({x: pts[i].x, y: pts[i].y, z: pts[i].z, alive: true, pull: 0});
			}
			for (j = 3 + ((rng() * 5) | 0); i < n && j > 0 && !(i + 2 < n && pts[i + 2].k); j--) i++;
		}
		return s.lane;
	}

	/* ---------- Run: the live track. Builds verified chunks ahead of the runner, moves oncoming vehicles, drops what is behind. ---------- */
	function Run(o) {
		o = o || {};
		this.rng = KC.rand(o.seed === undefined ? 1 : o.seed);
		this.chunks = []; this.cols = []; this.movers = []; this.mvs = [];
		this.zGen = o.z0 === undefined ? -8 : o.z0; this.coinLane = 1; this.lastId = ''; this.job = null; this.tries = 0;
		this.power = o.power !== false; this.nextPower = 150 + this.rng() * 90; this.lastPower = ''; this.forcePower = o.forcePower || null;
		this.bonus = false; this.script = o.tutorial ? ['intro', 'tut'] : ['intro'];
		this.recent = []; this.seen = {}; this.beatN = 0; this.gaunt = false;
		// surprises: metres at which the next of each kind is due; word = how many letters the hero's name has
		this.surprises = o.surprises !== false; this.word = o.word || 0; this.letterI = 0; this.letterOut = null;
		this.next = {letter: 110, gem: 190 + this.rng() * 150, gift: 300 + this.rng() * 200, fish: 430 + this.rng() * 250, sticker: 800 + this.rng() * 600};
		this.fixedV = o.fixedV || 0; this.only = o.only || null;
		this.dir = o.director || null; this.hold = false; this.tight = 0;   // director: decides what comes next (js/engine/director.js); hold: waiting for the player's choice of road
		this.onSpawn = o.onSpawn || null; this.onDespawn = o.onDespawn || null;
		this.count = 0; this.near = 70; this.rejects = 0;   // near: this close to the end of the road the next chunk is solved at once, whatever it costs this.rejected = {};
	}
	var GAP = {letter: [230, 40], gem: [330, 260], gift: [480, 320], fish: [700, 300], sticker: [1500, 1000]};
	Run.prototype.due = function (d) {
		var q = this.next, ks = ['sticker', 'gift', 'fish', 'gem'], i;
		// a letter that was missed comes round again; the next one only after this one is picked up (the game counts letterI on)
		if (d >= q.letter && this.letterI < this.word && !(this.letterOut && this.letterOut.alive && this.letterOut.ch.alive)) return {kind: 'letter', id: this.letterI};
		for (i = 0; i < 4; i++) if (d >= q[ks[i]]) return {kind: ks[i], id: (this.rng() * (ks[i] === 'gem' ? 3 : 12)) | 0};
		return null;
	};
	Run.prototype.took = function (kind, d) { this.next[kind] = d + GAP[kind][0] + this.rng() * GAP[kind][1]; };
	// weighted pick: right difficulty for the distance, what the zone likes, nothing from the last six chunks, no mechanic that has not been introduced
	Run.prototype.pick = function () {
		var d = -this.zGen, lv = Math.min(4, T.level(d) + (this.gaunt ? 0.9 : 0)), zb = ZB[T.zoneAt(d).id], i, j, t, w, b, c, sum = 0, ws = [], r;
		if (this.only) return this.only;
		for (i = 0; i < TPL.length; i++) {
			t = TPL[i];
			w = (d < 400 && t.tier > 0) || t.tier > lv + 1.2 || this.recent.indexOf(t.id) >= 0 ? 0 : Math.exp(-(t.tier - lv) * (t.tier - lv) / 1.6);
			if (w) { b = 0.7; for (j = 0; j < t.letters.length; j++) { c = t.letters.charAt(j); if (NEW[c] && !this.seen[c]) w = 0; if (zb[c] > b) b = zb[c]; } w *= b; }
			ws.push(w); sum += w;
		}
		r = this.rng() * sum;
		for (i = 0; i < TPL.length; i++) { r -= ws[i]; if (r <= 0 && ws[i] > 0) return TPL[i]; }
		return TPL[0];
	};
	Run.prototype.begin = function () {
		var d = -this.zGen, v = this.fixedV || T.speedAt(d), t = null, ch, k, i, n = this.beatN % 8;
		if (this.dir) v = this.dir.speed(d);
		if (this.dir && !this.script.length) {
			t = this.tries > 5 ? SPECIAL.rest : this.dir.next(d, v, this);
			if (t === 'classic') t = this.pick();
			else if (typeof t === 'string') t = SPECIAL[t];
			if (t.make) ch = t.make(this.zGen, v, d, this.rng);
		} else if (this.script.length) t = SPECIAL[this.script.shift()];
		else if (this.bonus) { this.bonus = false; t = SPECIAL.bonus; }
		else if (this.tries > 5) t = SPECIAL.rest;
		else if (!this.only) {
			// rhythm: five ordinary chunks, a two-chunk gauntlet (harder patterns), then a breather full of coins
			this.gaunt = d > 500 && (n === 5 || n === 6);
			if (d > 500 && n === 7) t = SPECIAL.breath;
			// a new mechanic is first met on its own
			else for (k in INTRO) if (!this.seen[k] && d >= INTRO[k][1]) { for (i = 0; i < TPL.length; i++) if (TPL[i].id === INTRO[k][0]) t = TPL[i]; break; }
		}
		t = t || this.pick();
		ch = ch || buildChunk(t, this.zGen, v, d, this.rng, !t.fixed && this.rng() < 0.5);
		ch.gaunt = this.gaunt && !t.fixed;
		return {ch: ch, t: t, sol: new Solver(cloneCols(ch.cols, ch.z0, v), {v: v, z0: ch.z0, z1: ch.z1,
			origins: [S.make(0, ch.z0), S.make(1, ch.z0), S.make(2, ch.z0)], pathOrigin: this.coinLane})};
	};
	Run.prototype.finish = function () {
		var job = this.job, ch = job.ch, sol = job.sol, i, acts;
		this.job = null;
		// the fairness rule: a chunk is only used when every start lane has a way through
		if (sol.mask !== 7 || !sol.best) { this.tries++; this.rejects++; this.rejected[ch.id] = (this.rejected[ch.id] || 0) + 1; if (this.dir) this.dir.rejected(job.t); return false; }
		if (this.dir) this.dir.accepted(job.t, ch, this);
		this.tries = 0; this.lastId = ch.id; this.beatN++;
		if (!job.t.fixed) { this.recent.push(ch.id); if (this.recent.length > 6) this.recent.shift(); }
		for (i = 0; i < (job.t.letters || '').length; i++) if (NEW[job.t.letters.charAt(i)] && !this.seen[job.t.letters.charAt(i)]) { this.seen[job.t.letters.charAt(i)] = true; ch.intro = job.t.letters.charAt(i); }
		acts = sol.path();
		if (job.t.bonus) {
			// the cat's bonus trail: a weave with two hops (the breather: the same weave without the hops)
			var seq = this.coinLane === 0 ? 'RJRLJL' : this.coinLane === 2 ? 'LJLRJR' : 'LJRRJL', bl = Math.max(4, Math.round(T.beat(ch.v, ch.dist) * 2 / LD));
			if (job.t.bonus === 2) seq = seq.replace(/J/g, '');
			for (i = 0; i < seq.length; i++) acts.push({li: (i + 1) * bl, a: seq.charAt(i)});
		}
		ch.acts = acts; ch.lane0 = this.coinLane;
		this.coinLane = layCoins(ch, acts, this.coinLane, this, !!job.t.bonus);
		for (i = 0; i < ch.items.length; i++) { ch.items[i].ch = ch; if (ch.items[i].kind === 'letter') this.letterOut = ch.items[i]; }
		// the high road pays better: coins all along a bus roof the main path does not use, now and then with a gem at its far end
		var o, z, j, used;
		for (i = 0; i < ch.obs.length; i++) {
			o = ch.obs[i]; used = false;
			if (o.kind !== 'bus' || o.vz || !o.cols[0].rmp) continue;
			for (j = 0; j < ch.coins.length; j++) if (ch.coins[j].y > o.h && Math.abs(ch.coins[j].x - o.x) < 0.6 && ch.coins[j].z < o.z && ch.coins[j].z > o.z - o.len) used = true;
			if (used) continue;
			for (z = o.z - 1; z > o.z - o.len + 1.6; z -= 1.5) ch.coins.push({x: o.x, y: o.h + 0.8, z: z, alive: true, pull: 0});
			if (this.surprises && this.rng() < 0.4) ch.items.push({kind: 'gem', id: (this.rng() * 3) | 0, x: o.x, y: o.h + 1.0, z: o.z - o.len + 0.9, alive: true, ch: ch});
		}
		this.zGen = ch.z1; this.chunks.push(ch); this.count++;
		for (i = 0; i < ch.cols.length; i++) { this.cols.push(ch.cols[i]); if (ch.cols[i].mv) this.mvs.push(ch.cols[i]); }
		for (i = 0; i < ch.obs.length; i++) if (ch.obs[i].vz) this.movers.push(ch.obs[i]);
		if (this.dir) this.dir.laid(job.t, ch, this);
		if (this.onSpawn) this.onSpawn(ch);
		return true;
	};
	// pz: runner z. budget: ms the solver may use this call (0 = finish now).
	Run.prototype.update = function (pz, dt, budget) {
		var i, j, o, ch;
		while (this.zGen > pz - T.AHEAD && !this.hold) {
			if (!this.job) this.job = this.begin();
			if (!this.job.sol.run(this.zGen > pz - this.near ? 0 : budget)) break;
			this.finish();
			if (budget) break;   // one chunk a frame is plenty
		}
		for (i = 0; i < this.movers.length; i++) {
			o = this.movers[i];
			if (!o.act && pz <= o.zAct) o.act = true;
			// driven by where the runner is, not by the clock: the meeting point is exactly the one the solver checked, at any speed
			if (o.act) { o.off = o.vz * (o.zAct - pz) / o.ch.v; for (j = 0; j < o.cols.length; j++) o.cols[j].off = o.off; }
		}
		for (i = 0; i < this.mvs.length; i++) this.mvs[i].mv(this.mvs[i], pz);
		while (this.chunks.length && this.chunks[0].z1 > pz + 26) {
			ch = this.chunks.shift(); ch.alive = false;
			this.cols = this.cols.filter(function (c) { return c.o.ch !== ch; });
			this.movers = this.movers.filter(function (m) { return m.ch !== ch; });
			this.mvs = this.mvs.filter(function (c) { return c.o.ch !== ch; });
			if (this.onDespawn) this.onDespawn(ch);
		}
	};
	// an empty road from z on (a level's checkpoint): what stood there is gone, the director builds anew
	Run.prototype.clear = function (z) {
		var self = this;
		this.chunks.forEach(function (ch) { ch.alive = false; if (self.onDespawn) self.onDespawn(ch); });
		this.chunks = []; this.cols = []; this.movers = []; this.mvs = []; this.job = null; this.tries = 0; this.script = []; this.zGen = z; this.hold = false; this.coinLane = 1;
	};
	// fills the solver's path with coins on the chunks just ahead (the gulls' coin trail, the fountain's coin arc). Returns how many chunks it filled.
	Run.prototype.shower = function (pz) {
		var i, ch, n = 0;
		for (i = 0; i < this.chunks.length; i++) {
			ch = this.chunks[i];
			if (ch.z0 > pz - 16 || ch.z0 < pz - 120 || ch.showered || !ch.acts || ch.tut) continue;
			ch.showered = true; ch.coins.length = 0; layCoins(ch, ch.acts, ch.lane0, this, true); n++;
		}
		return n;
	};
	Run.prototype.chunkAt = function (z) {
		for (var i = 0; i < this.chunks.length; i++) if (z <= this.chunks[i].z0 && z > this.chunks[i].z1) return this.chunks[i];
		return null;
	};
	T.Run = Run;

	/* ---------- Bot: autoplay for testing. Looks a short way ahead with the same solver and takes the first move of the best plan. ---------- */
	function Bot(run) {
		var self = this;
		this.run = run; this.cols = []; this.acc = 0; this.coins = true;
		this.pref = function (z) {
			var ch = self.coins ? run.chunkAt(z) : null;
			if (!ch || !ch.lanes) return -1;
			var i = Math.floor((ch.z0 - z) / (ch.v * LD));
			return i < ch.lanes.length ? ch.lanes[i] : -1;
		};
	}
	// call once every Track.LD seconds of sim time. Returns 'L' | 'R' | 'J' | 'S' | null.
	Bot.prototype.decide = function (s, v, horizon) {
		var all = this.run.cols, src = [], i, c, zf = s.z - v * (horizon || 1.7) - 2;
		for (i = 0; i < all.length; i++) { c = all[i]; if (!c.dead && (c.o.vz || c.mv || (c.z1 + c.off > zf && c.z0 + c.off < s.z + 3))) src.push(c); }
		var sol = new Solver(cloneCols(src, s.z, v, this.cols), {v: v, z0: s.z, z1: zf + 2, origins: [S.copy(s)], pathOrigin: 0, pref: this.pref});
		sol.run(0);
		var nd = sol.best || sol.deep;
		if (!nd) return null;
		while (nd.par && nd.par.par) nd = nd.par;
		return nd.par ? nd.act : null;
	};
	T.Bot = Bot;
})(typeof window !== 'undefined' ? window : globalThis);
