/* Kitty Chase — adventure levels. Pure logic (no THREE, no DOM), so tools/levels-test.js runs it in node.
   A level is a story with an end: acts with a checkpoint gate each, set pieces that always come and picks that change from game to game.
     KC.Levels.add({id, home, acts: [[...]], ...})   'pick' = the director chooses; an id = that challenge; 'breath' = a calm stretch
   Its challenges are ordinary D.add(...) entries with realm = the level's id. Things move by where the runner is (Builder.mv), never by the
   clock, so the solver checks exactly what is played. The LevelDirector is the endless game's Director with a plan that ends. */
(function (root) {
	'use strict';
	var KC = root.KC, T = KC.Track, D = KC.Director, P = T.P, K = D.KINDS, BP = D.Builder.prototype, walk = D.walk, not = D.not, cells = D.cells, each = D.each;
	var V = KC.Levels = {list: [], byId: {}};
	V.add = function (l) { V.list.push(l); V.byId[l.id] = l; };
	// how hard: speed in m/s, the range of difficulty (0..4: more decisions, not just more speed), hearts, extra reaction time
	V.PROFILES = [
		{id: 'explorer', v: 7.2, lo: 0, hi: 1, hearts: 5, ease: 0.25}, {id: 'adventurer', v: 9, lo: 0.6, hi: 2.2, hearts: 4, ease: 0.08},
		{id: 'runner', v: 11.2, lo: 1.8, hi: 3.2, hearts: 3, ease: 0}, {id: 'master', v: 13.4, lo: 2.8, hi: 4, hearts: 3, ease: -0.05}
	];
	function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
	function side(b) { return b.rng() < 0.5 ? 1 : -1; }

	/* ================= MARKET MADNESS ================= */
	Object.assign(K, {
		fcart: {len: 1.5, hw: 0.98, y1: 1.9}, fruit: {len: 1.6, hw: 0.95, y1: 2.05, sm: 1}, orange: {len: 0.8, hw: 0.42, y1: 0.86, sm: 1}, orangeDrop: {len: 0.9, hw: 0.6, y1: 0.86, sm: 1, drop: 1},
		melonDrop: {len: 1.6, hw: 0.85, y1: 1.7, drop: 1}, melonS: {len: 1, hw: 0.5, y1: 0.95, sm: 1}, disc: {len: 1.8, hw: 1.15, y0: 1.0, y1: 1.4, sm: 1}, discLow: {len: 1.8, hw: 1.15, y0: 0.04, y1: 0.5, sm: 1},
		tower: {len: 0.95, hw: 1, y1: 0.92, sm: 1}, towerUp: {len: 0.9, hw: 0.6, y1: 5, sm: 1}, awning: {len: 2.5, hw: 1.15, y1: 0.86, sm: 1}, deck: {len: 12, hw: 1.15, y1: 3.0}, hurdle: {len: 0.5, hw: 1.05, y1: 0.6, sm: 1}, sign: {len: 0.4, hw: 1.2, y0: 1.0, y1: 2.4, sm: 1},
		duckling: {len: 0.75, hw: 0.4, y1: 0.7, sm: 1}, float: {len: 0.9, hw: 1.15, y1: 1.4}
	});
	// something that crosses the road from side to side and is in lane l when he gets there. k: metres sideways for every metre he runs
	BP.cross = function (kind, l, dir, k, o) {
		var ob = this.put(kind, l, o), s = this.mir ? -dir : dir, half = ob.len / 2; ob.dir = s;
		return this.mv(ob, function (c, d) { var x = clamp(-s * k * (d + half), -12, 12); c.x0 = c.bx0 + x; c.x1 = c.bx1 + x; });
	};
	// an orange bouncing up the road toward him; at the meeting point (here) it is at the top of its bounce (hi) or on the ground
	BP.bounce = function (l, hi, o) {
		var Q = 0.45, far = this.v * 3.4, dm = Q * far / (1 + Q), zk = this.z, len = this.v * 0.8, ob, A = 2.2;
		this.z += -dm; ob = this.put('orange', l, o); this.z = zk; ob.hop = true;
		return this.mv(ob, function (c, d) { var y = 0.04 + A * Math.abs(Math.sin(Math.PI * (d - dm) / len + (hi ? Math.PI / 2 : 0))); c.off = clamp(Q * (far - d), 0, 60); c.y0 = y; c.y1 = y + 0.84; });
	};
	function next(b, l) { return l === 1 ? (b.rng() < 0.5 ? 0 : 2) : 1; }
	var M = 'market';

	// --- moving carts: where will it be when I get there?
	D.add('crossCarts', 'cross', M, 1, function (b, lv) {
		var d = side(b); walk(b, 3 + (lv > 2.4 ? 1 : 0)).forEach(function (l, i) { b.cross('fcart', l, i % 2 ? -d : d, 0.2 + lv * 0.03); if (lv > 1.4 && i % 2) b.put('hurdle', next(b, l)); b.gap(2.5 - lv * 0.1); });
	});
	D.add('cartGap', 'cross', M, 2, function (b, lv) {   // two carts in convoy: only one gap, and it moves
		walk(b, 3).forEach(function (l) { var d = side(b); not(l).forEach(function (q) { b.cross('fcart', q, d, 0.16 + lv * 0.03); }); b.gap(2.7); });
	});
	D.add('catCart', 'catcart', M, 2, function (b, lv) {   // the cat lands on a passing cart and it rolls back the way it came
		walk(b, 2 + (lv > 2 ? 1 : 0)).forEach(function (l) {
			var turn = b.v * 1.7, k = 0.3, ob = b.put('fcart', l), s = (b.L(l) === 1 ? side(b) : b.L(l) ? -1 : 1); ob.turn = turn; ob.dir = s;
			b.mv(ob, function (c, d) { var x = clamp(d < turn ? s * k * d : s * k * turn - s * k * 1.4 * (d - turn), -12, 12); c.x0 = c.bx0 + x; c.x1 = c.bx1 + x; });
			b.mark('gag', {gag: 'catHop', ob: ob}); if (lv > 1) b.put('hurdle', next(b, l)); b.gap(3.1);
		});
	});
	D.add('parkCarts', 'park', M, 1, function (b, lv) {   // stallholders push their carts into the road: read which lane stays free
		walk(b, 3 + (lv > 2 ? 1 : 0)).forEach(function (l) {
			not(l).forEach(function (q) { var ob = b.put('fcart', q), s = b.L(q) === 1 ? (b.L(l) ? -1 : 1) : b.L(q) - 1, v = b.v; b.mv(ob, function (c, d) { var k = clamp((d - v * 1.15) / (v * 1.3), 0, 1); k = s * 9 * k * k * (3 - 2 * k); c.x0 = c.bx0 + k; c.x1 = c.bx1 + k; }); });
			if (lv > 1.6) { b.z -= 3; b.put(b.rng() < 0.5 ? 'hurdle' : 'sign', l); b.z += 3; }
			b.gap(2.7 - lv * 0.1);
		});
	});
	// --- fruit with a mind of its own
	D.add('oranges', 'hop', M, 1, function (b, lv) {   // run under the high ones, hop the low ones
		walk(b, 4 + (lv > 2 ? 1 : 0)).forEach(function (l, i) { b.bounce(l, i % 2); if (lv > 1) b.bounce(next(b, l), 1 - i % 2); if (lv > 2.4) b.bounce(not(l)[1], i % 2); b.gap(1.9); });
	});
	D.add('juiceJam', 'machine', M, 2, function (b, lv) {   // a chicken pecks the lever and the machine spits fruit; the red button stops it
		var p = b.int(3), id, w = walk(b, 5); b.mark('gag', {gag: 'juicer', at: b.z - b.bm * 6, side: b.L(0) ? 1 : -1});
		if (lv > 1.2) { b.put('hurdle', p); b.gap(1.3); }
		id = b.sw('pad', p); b.gap(2.2);
		w.forEach(function (l) { not(l).forEach(function (q, i) { b.put('orangeDrop', q, {unless: id}); }); b.gap(1.75); });
	});
	D.add('melonRun', 'follow', M, 1, function (b, lv) {   // a giant melon bowls through the stalls: run where it broke through
		var path = [], w = walk(b, 4 + (lv > 2 ? 1 : 0)), ob; b.gap(1.2); ob = b.obj('melonLead', -1, {len: 1.7}); path.push([b.z + b.v * 1.6, b.L(w[0])]);
		w.forEach(function (l, i) { path.push([b.z, b.L(l)]); not(l).forEach(function (q) { b.put('fruit', q); }); b.obj('fruit', b.L(l), {len: 1.6}).burst = true; if (lv > 1.5 && i % 2) { b.z -= b.bm * 1.1; b.put('hurdle', l); b.z += b.bm * 1.1; } b.gap(2.4); });
		ob.path = path; ob.len = path[0][0] - b.z; ob.z = path[0][0];
	});
	D.add('melonsBehind', 'chased', M, 2, function (b, lv) {
		b.gap(1.5); b.mark('behind'); walk(b, 3 + Math.min(2, lv | 0)).forEach(function (l, i) { if (lv > 2 && i % 2) not(l).forEach(function (q) { b.behind('melon', q); }); else b.behind('melon', l); b.gap(1.85); });
	});
	D.add('melonHill', 'cross', M, 2, function (b, lv) {   // small melons roll down a side street, one after the other: hop them
		var d = side(b), l = b.int(3); each(4 + (lv > 2 ? 1 : 0), function (i) { b.cross('melonS', l, d, 0.42); if (lv > 1) b.cross('melonS', (l + 1) % 3, d, 0.42); l = (l + 1 + b.int(2)) % 3; b.gap(1.8); });
	});
	D.add('slips', 'slip', M, 1, function (b, lv) {   // a peel sends him one lane over: hop it, or go round
		walk(b, 3 + (lv > 2 ? 1 : 0)).forEach(function (l) {
			var a = not(l), t = l === 1 ? a[b.int(2)] : 1; b.trig('push', l, {dir: t > l ? 1 : -1, low: true}); if (lv > 1.2) b.trig('push', a[0] === t ? a[1] : a[0], {dir: (a[0] === t ? a[1] : a[0]) < 1 ? 1 : -1, low: true});
			b.gap(1.05); b.put('fruit', t); b.gap(2);
		});
	});
	// --- chain reactions
	D.add('dominoes', 'topple', M, 1, function (b, lv) {   // a tower of crates tips the next one: hop over, or take the free side
		var s = side(b); each(3 + (lv > 2 ? 1 : 0), function () {
			var ob = b.obj('tower', 1, {len: 0.95, y1: 0.92}); ob.side = s; ob.x = s * 3.95;
			b.col(ob, {x0: s > 0 ? -1.1 : -4.2, x1: s > 0 ? 4.2 : 1.1, y1: 0.92, z1: b.z, z0: b.z - 0.95, sm: true}); if (lv > 1.4) b.put(lv > 2.6 ? 'fruit' : 'hurdle', b.mir ? 1 + s : 1 - s); s = -s; b.gap(2.4 - lv * 0.1);
		});
	});
	D.add('boxBridge', 'chain', M, 1, function (b, lv) {   // the button tips a tower over the broken road: a bridge, with a prize above it
		var p = b.int(3), id = b.sw('pad', p), l, len = clamp(b.v * 0.3, 2.6, 4.2), ob; b.gap(2.6);
		b.z += 1.1; b.put('towerUp', p, {unless: id}); b.z -= 1.1; b.pit(len, 'water'); ob = b.raft('bridge', p, len + 0.5, b.z + 0.25); ob.when = ob.cols[0].when = id; ob.cols[0].y1 = 0.3;
		b.z -= len / 2; b.gold(p, 2.1); b.z += len / 2; b.go(len).gap(2.2);
		l = next(b, p); not(l).forEach(function (q) { b.put('fruit', q); }); if (lv > 1.5) { b.gap(2); b.pit(b.v * 0.22, 'water'); b.go(b.v * 0.25); }
	});
	D.add('gongWall', 'chain', M, 2, function (b, lv) {   // GONG! The wall of fruit crates drops flat
		each(1 + (lv > 1.5 ? 1 : 0), function () {
			var p = b.int(2) * 2, o = b.int(2) ? 1 : 2 - p, id = b.sw('gong', p); b.gap(2.7);
			each(3, function (q) { if (q === p) b.put('fruit', q, {unless: id}).fall = true; else if (q === o) b.put('sign', q); else b.put('fruit', q); }); b.gap(2.6);
		});
	});
	D.add('copyBot', 'copycat', M, 2, function (b, lv) {   // a muddled robot copies his moves, wrongly: the lane IT picks is the one that opens
		b.mark('gag', {gag: 'copyBot', on: 1});
		each(2 + (lv > 1.6 ? 1 : 0), function (i) {
			var m = [[1, 2, 0], [2, 0, 1]][b.int(2)], ids = [0, 1, 2].map(function (q) { return b.sw('look', q, true); }), a = b.ch.obs.slice(-3); a.forEach(function (o, q) { o.to = m[q]; o.map = m; });
			b.gap(3); each(3, function (q) { var ob = b.obj('fruit', q, {len: 1.6}), id = ids[m.indexOf(q)]; b.col(ob, {x0: T.laneX(q) - 0.95, x1: T.laneX(q) + 0.95, y1: 2.05, z1: b.z, z0: b.z - 1.6, sm: true}).unless = ob.unless = id; }); b.gap(1.6);
		});
		b.mark('gag', {gag: 'copyBot', on: 0});
	});
	// --- roads above the road
	D.add('highRoad', 'awning', M, 1, function (b, lv) {   // bounce off an awning up to the boardwalk over the stalls, or stay low
		var n = Math.max(2, Math.round(b.bm * 2 / 4)) * 4; b.put('awning', 0, {bn: P.springV}); b.put('awning', 1, {bn: P.springV}); b.go(2.5 + b.v * 0.3);
		b.put('deck', 0, {len: n}); b.put('deck', 1, {len: n}); b.gap(1); b.put('hurdle', 2); b.z += b.bm; b.z -= n - 1.5; b.gold(0, 4); b.z += n - 1.5; b.go(n + b.v * 0.2);
		b.put('deck', 1, {len: n}); b.gap(1); b.put(lv > 1.5 ? 'sign' : 'hurdle', 2); if (lv > 2) b.put('fruit', 0); b.z += b.bm; b.go(n).gap(1.2);
	});
	D.add('awningHop', 'awning', M, 2, function (b, lv) {   // awning to awning: steer in the air
		var l = b.int(3), J = 11, step = b.v * 2 * J / P.g; each(3 + (lv > 2 ? 1 : 0), function (i) { b.put('awning', l, {bn: J, len: clamp(b.v * 0.3, 2.5, 4)}); if (lv > 1) b.put('fruit', not(l)[b.int(2)]); b.go(step); l = lv > 0.8 || i ? next(b, l) : l; }); b.gap(1.4);
	});
	D.add('pizzaPath', 'pizza', M, 2, function (b, lv) {   // the road is out: the chef throws pizzas to run on
		var w = walk(b, 3 + (lv > 2 ? 1 : 0)), len = b.bm * 2.2, step = b.bm * 1.3; b.mark('gag', {gag: 'chef', side: side(b), at: b.z - step});
		b.pit(step * (w.length - 1) + len, 'water'); w.forEach(function (l, i) { b.raft('pizzas', l, len, b.z - i * step); }); b.go(step * (w.length - 1) + len);
	});
	D.add('pizzaDuck', 'frisbee', M, 2, function (b, lv) {   // too many orders: pizzas spin across the road, high ones and low ones
		var d = side(b); b.mark('gag', {gag: 'chef', side: b.mir ? -d : d, at: b.z - b.bm * 2}); each(3 + (lv > 1.5 ? 1 : 0), function () { var hi = b.int(2), l = b.int(3); each(lv > 1 ? 3 : 2, function (i) { b.cross(hi ? 'disc' : 'discLow', (l + i) % 3, -d, 0.5); }); b.gap(2.4); });
	});
	D.add('bubble', 'bubble', M, 2, function (b, lv) {   // a soap bubble lifts him over the market: three heights, the prize on top
		var z = b.open('air'), h = 1, n = 4 + (lv > 2 ? 1 : 0); b.gap(1.9);
		each(n, function (i) { h = i === 2 ? 2 : h === 1 ? (b.rng() < 0.5 ? 0 : 2) : 1; if (i === 2) { b.z -= b.bm * 0.9; b.gold(1, 3.7); b.z += b.bm * 0.9; } each(3, function (l) { not(h).forEach(function (q) { if (lv > 1 || q !== 1 || l !== 1) b.put('float', l, {y0: [0, 1.5, 3.2][q], y1: [1.4, 3.1, 4.8][q], k: q}); }); }); b.gap(1.9); }); b.close(z);
	});
	// --- ducks
	D.add('duckWalk', 'ducks', M, 1, function (b, lv) {   // mother duck and her ducklings cross, in whatever order they like
		each(2 + (lv > 1.2 ? 1 : 0), function () {
			var n = 4 + (lv > 2 ? 1 : 0), form = b.int(3), dir = side(b), ob = b.obj('ducks', -1, {len: 1}), s = b.mir ? -dir : dir, i, x, z, z1 = b.z; ob.dir = s; ob.form = form;
			for (i = 0; i < n; i++) { x = (form === 2 ? (i % 2) * 0.9 + (i >> 1) * 1.0 : i * 0.95) - 1.6; z = form === 0 ? 0 : form === 1 ? Math.abs(i - 1.5) * 0.55 : (i % 2) * 0.9; b.col(ob, {x0: -s * x - 0.36, x1: -s * x + 0.36, y1: i ? 0.5 : 0.8, z1: z1 - z, z0: z1 - z - 0.75, sm: true}); }
			b.mv(ob, function (c, d) { var q = clamp(-s * 0.13 * d, -9, 9); c.x0 = c.bx0 + q; c.x1 = c.bx1 + q; }); b.gap(2.7);
		});
	});
	D.add('bigDuck', 'duck', M, 2, function (b, lv) {   // a giant inflatable duck fills the street: pull the plug, or bounce over it
		var p = b.int(2) * 2, id = b.sw('valve', p), ob; if (lv > 1) { b.gap(0.9); b.put('fruit', p === 0 ? 2 : 0); b.gap(2); } else b.gap(2.9);
		ob = b.obj('bigDuck', -1, {len: 3}); ob.unless = id; ob.valve = p === 0 ? b.L(0) : b.L(2); b.col(ob, {x0: -4.2, x1: 4.2, y1: 0.86, z1: b.z, z0: b.z - 3}).unless = id; ob.cols[0].bn = 13; b.go(3).gap(2.6);
	});
	// --- the finale: the runaway delivery cart
	D.add('rideBowl', 'ride', M, 1, function (b, lv) {   // bowling: straight through the crates, round the carts
		b.mark('gag', {gag: 'ride', on: 1}); b.gap(1.2); walk(b, 5).forEach(function (l, i) { b.row('xxx', 'fruit'); b.gap(1.25); if (i % 2 || lv > 1.6) { b.put('fcart', l); if (lv > 2.4) b.put('fcart', not(l)[b.int(2)]); } b.gap(1.25); });
	}, {set: 1, ride: 'dcart', first: 1});
	D.add('rideCat', 'ride', M, 2, function (b, lv) {   // the cat grabs the wheel: see which way she pulls, then steer back
		b.mark('gag', {gag: 'ride', on: 2}); b.gap(1); each(3 + (lv > 1.5 ? 1 : 0), function (i) { var d = i % 2 ? -1 : 1; b.trig('push', -1, {dir: d}); b.gap(1.6); b.put('fcart', d > 0 ? 2 : 0); if (lv > 1) b.row('xxx'.replace(/x/g, function (c, q) { return q === (d > 0 ? 2 : 0) ? '.' : 'x'; }), 'fruit'); b.gap(1.9); });
	}, {set: 1, ride: 'dcart'});
	D.add('rideMonkey', 'ride', M, 3, function (b, lv) {   // the monkey throws melons; the bridge is out, so take the ramp
		b.mark('gag', {gag: 'ride', on: 3}); b.gap(1); walk(b, 4).forEach(function (l, i) { b.put('melonDrop', l); if (lv > 1.4 && i % 2) b.put('melonDrop', not(l)[b.int(2)]); b.gap(1.95); });
		each(3, function (l) { b.trig('spring', l); }); b.go(0.6); b.pit(b.v * 0.6, 'water'); b.go(b.v * 0.62).gap(1.6);
	}, {set: 1, ride: 'dcart'});

	V.add({id: M, home: ['market', 'square'], tricks: 4,
		acts: [
			['slips', 'pick', 'highRoad', 'pick', 'melonRun', 'pick'],
			['juiceJam', 'pick', 'boxBridge', 'pick', 'breath', 'copyBot', 'pick'],
			['pizzaPath', 'pick', 'bigDuck', 'breath', 'bubble', 'pick'],
			['rideBowl', 'rideCat', 'rideMonkey']
		]});

	/* ---------- the level's director. o: Director's, plus {level, profile 0..3} ---------- */
	function LevelDirector(o) {
		this.lv = V.byId[o.level]; this.prof = V.PROFILES[o.profile || 0]; this.actI = 0; this.fails = 0; this.adapt = 0; this.sent = 0; this.starts = []; this.total = 1; this.ended = false;
		for (var i = 0; i < this.lv.acts.length; i++) { this.starts.push(this.total); this.total += this.lv.acts[i].length + 1; }
		D.Director.call(this, Object.assign({}, o, {first: o.level, max: 1}));
	}
	V.Director = LevelDirector;
	var LP = LevelDirector.prototype = Object.create(D.Director.prototype);
	LP.level = function () { return clamp((this.prof.lo + this.prof.hi) / 2 + this.adapt + (this.actI - 1.5) * 0.2, this.prof.lo, this.prof.hi); };
	LP.speed = function () { return Math.round(this.prof.v * (1 + 0.03 * this.actI) * 20) / 20; };
	LP.plan = function () {
		this.queue = []; this.pending = null; this.tension = 0; this.quest = {kind: '', need: 0, got: 0, out: 0, realm: this.realm};
		for (var i = this.actI; i < this.lv.acts.length; i++) this.queue = this.queue.concat(['gate' + i], this.lv.acts[i]);
		this.queue.push('finish');
	};
	LP.score = function (c, lv) {   // a set piece comes once, in its place: never as a pick
		for (var i = 0; i < this.lv.acts.length; i++) if (this.lv.acts[i].indexOf(c.id) >= 0) return 0;
		return D.Director.prototype.score.call(this, c, lv);
	};
	LP.next = function () {
		var q, c, self = this;
		if (this.pending) { q = this.pending; this.pending = null; return q; }
		q = this.queue.shift();
		if (!q) return 'rest';                      // past the finish: open road
		if (q === 'breath') { this.sent++; return q; }
		if (/^gate/.test(q) || q === 'finish') return {id: q, fixed: 1, lv: 1, make: function (z0, v, d, rng) {
			var b = new D.Builder(q, z0, v, d, rng, 1.3), ch; b.mir = false;
			if (q === 'finish') { b.gap(3); b.mark('finish'); b.obj('gate', -1).k = 9; b.go(9); b.obj('heap', -1, {len: 4.4}); b.go(6); ch = b.end(2); ch.mod = 'dcart'; b.z = z0 + 0.4; b.zone('dcart', b.z - ch.z1); }
			else { b.gap(self.actI || self.sent > 1 ? 2 : 0.6); b.obj('gate', -1).k = +q.slice(4); b.mark('gate', {act: +q.slice(4)}); b.gap(1.2); ch = b.end(0.4); }
			ch.realm = self.realm; return ch;
		}};
		c = q === 'pick' ? this.choose() : D.byId[q];
		return c ? this.spec(c) : 'breath';
	};
	LP.lead = 0.7;
	LP.ease = function (fresh) { return 1.1 + this.prof.ease + (fresh ? 0.1 : 0) + this.hurt * 0.08; };
	LP.firstLevel = function () { return Math.max(this.prof.lo, this.level() - 0.7); };
	LP.accepted = function (t, ch, run) { D.Director.prototype.accepted.call(this, t, ch, run); if (t.make) this.sent++; ch.step = this.sent; ch.act = this.actAt(this.sent); if (t.id === 'finish') this.ended = true; };
	LP.actAt = function (n) { for (var i = this.starts.length - 1; i > 0; i--) if (n >= this.starts[i]) return i; return 0; };
	LP.laid = function () {};
	LP.inBoss = function () { return false; };
	// out of hearts: the act starts again from its gate, a little kinder every time
	LP.retry = function (act) { this.actI = act; this.fails++; this.adapt = Math.max(-1.2, this.adapt - 0.5); this.ended = false; this.sent = this.starts[act] - 1; this.plan(); };
	LP.note = function (what, mech) {
		D.Director.prototype.note.call(this, what, mech);
		this.adapt = clamp(this.adapt + (what === 'clean' ? 0.05 : what === 'hit' ? -0.18 : 0), -1.2, 1);
	};
})(typeof window !== 'undefined' ? window : globalThis);
