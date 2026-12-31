/* Kitty Chase — the gameplay director. Pure logic (no THREE, no DOM), so tools/adventure-test.js runs it in node.
   It decides what the runner meets next: which challenge, how hard, when to rest, when a boss comes and which worlds a fork offers.
   Everything random comes from the run's seed. Every chunk it proposes still has to pass Track's solver before it is used.

   A challenge is {id, mech, realm, cost 0..4, make(b, lv)}: add one with D.add(...) and the director starts using it.
     mech  the skill it asks for; variety, first-time hints and the child's skill are all tracked per mech
     b     a ChunkBuilder: b.gap(beats), b.put(kind, lane), b.pit(...), b.zone(...), b.on(event) ... lanes are mirrored half the time */
(function (root) {
	'use strict';
	var KC = root.KC = root.KC || {}, T = KC.Track, P = T.P, LW = T.LANE_W;
	var D = KC.Director = {list: [], byId: {}};
	function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }

	/* ---------- what each kind of thing measures. hw half width, sm: small enough to knock over ---------- */
	var K = D.KINDS = {
		log: {len: 0.6, hw: 1.1, y1: 0.6, sm: 1}, vine: {len: 0.4, hw: 1.2, y0: 1.0, y1: 3.4, sm: 1}, rock: {len: 1.7, hw: 0.95, y1: 2.1, sm: 1},
		banana: {len: 0.7, hw: 0.9, y1: 0.55, sm: 1, drop: 1}, totem: {len: 1, hw: 1.1, y1: 4.6}, wall: {len: 1, hw: 1.2, y1: 2.5}, tunnel: {len: 1.2, hw: 1.2, y0: 0.62, y1: 4.6},
		mush: {len: 0.6, hw: 1.0, y1: 0.55, sm: 1}, crystal: {len: 1.5, hw: 0.95, y1: 2.2, sm: 1}, crystalDrop: {len: 1.5, hw: 0.95, y1: 2.2, sm: 1, drop: 1}, crystalLow: {len: 0.6, hw: 1.1, y1: 0.6, sm: 1},
		stalac: {len: 0.6, hw: 1.15, y0: 1.0, y1: 4, sm: 1}, bot: {len: 0.6, hw: 1.1, y1: 0.6, sm: 1}, botHigh: {len: 0.6, hw: 1.15, y0: 1.0, y1: 2.3, sm: 1},
		foot: {len: 2.2, hw: 1.0, y1: 3, drop: 1}, tailLow: {len: 0.8, hw: 1.2, y1: 0.6}, tailHigh: {len: 0.8, hw: 1.2, y0: 1.0, y1: 2.3},
		slam: {len: 4.5, hw: 0.85, y1: 1.9, drop: 1}, crate: {len: 1.6, hw: 0.95, y1: 2.05, sm: 1}, long: {len: 6, hw: 0.95, y1: 2.6}, roof: {len: 10, hw: 1.15, y1: 3.0}, post: {len: 0.8, hw: 1.0, y1: 4.6}
	};
	var BAND = [[0, 1.4], [1.5, 3.1], [3.2, 4.8]];   // flying: what a beam at each of the three heights fills

	/* ---------- ChunkBuilder ---------- */
	function Builder(id, z0, v, d, rng, ease) {
		this.ch = {id: id, tier: 2, z0: z0, z1: z0, v: v, dist: d, obs: [], cols: [], coins: [], items: [], quest: [], marks: [], power: null, tut: null, lanes: null, alive: true, mirror: false, noPower: true};
		this.z = z0; this.far = z0; this.v = v; this.rng = rng; this.bm = T.beat(v, 1000) * v * ease; this.mir = rng() < 0.5;
	}
	var BP = Builder.prototype;
	BP.L = function (l) { return this.mir ? 2 - l : l; };
	BP.gap = function (beats) { this.z -= beats * this.bm; return this; };
	BP.go = function (m) { this.z -= m; return this; };
	BP.int = function (n) { return (this.rng() * n) | 0; };
	BP.obj = function (kind, l, o) {
		o = o || {};
		var ob = {kind: kind, lane: l, x: l < 0 ? 0 : T.laneX(l), z: this.z, len: o.len || 1, h: o.y1 || 0, vz: 0, zAct: 0, act: false, off: 0, hid: false, variant: this.int(4), tint: this.int(6), cols: [], ch: this.ch, slot: -1, shift: 0, own: true, drop: o.drop || 0, k: o.k || 0};
		this.ch.obs.push(ob);
		return ob;
	};
	BP.col = function (ob, c) {
		c.off = 0; c.dead = false; c.o = ob; c.ramp = false; c.rmp = false; c.sm = !!c.sm; c.y0 = c.y0 || 0;
		ob.cols.push(c); this.ch.cols.push(c);
		if (c.z0 < this.far) this.far = c.z0;
		return c;
	};
	// a solid thing in lane l at the current z. o overrides the kind's sizes
	BP.put = function (kind, l, o) {
		var d = K[kind], q = {}, k, ob, x, c;
		for (k in d) q[k] = d[k]; for (k in o) q[k] = o[k];
		l = this.L(l); ob = this.obj(kind, l, q); x = T.laneX(l);
		c = this.col(ob, {x0: x - q.hw, x1: x + q.hw, y0: q.y0 || 0, y1: q.y1, z1: this.z, z0: this.z - q.len, sm: q.sm});
		if (q.bn) c.bn = q.bn;
		if (q.when) c.when = ob.when = q.when;
		if (q.unless) c.unless = ob.unless = q.unless;
		return ob;
	};
	// 'x.x' style row of one kind, or a map letter -> kind
	BP.row = function (cells, kinds, o) { var i, c; for (i = 0; i < 3; i++) { c = cells.charAt(i); if (c !== '.') this.put(typeof kinds === 'string' ? kinds : kinds[c], i, o); } return this; };
	// something that rolls up from behind and overtakes him; it reaches him at the current z
	BP.behind = function (kind, l) {
		var vz = -this.v * 1.75, z = this.z, ob, x, len = 1.7;
		l = this.L(l); x = T.laneX(l); ob = this.obj(kind, l, {len: len, y1: 1.7});
		ob.vz = vz; ob.z = z - vz * T.TT; ob.zAct = z + this.v * T.TT; ob.zMeet = z;
		var c = this.col(ob, {x0: x - 0.85, x1: x + 0.85, y1: 1.7, z1: ob.z, z0: ob.z - len, beh: true});
		if (z - len < this.far) this.far = z - len;
		return c;
	};
	// no ground for len metres. lanes: undefined = the whole road
	BP.pit = function (len, style, lanes) {
		var i, l, ob;
		if (!lanes) { ob = this.obj('pit', -1, {len: len}); ob.style = style; this.col(ob, {x0: -4.2, x1: 4.2, y1: 0, z1: this.z, z0: this.z - len, pit: true}); return this; }
		for (i = 0; i < lanes.length; i++) { l = this.L(lanes[i]); ob = this.obj('pit', l, {len: len}); ob.style = style; this.col(ob, {x0: T.laneX(l) - 1.2, x1: T.laneX(l) + 1.2, y1: 0, z1: this.z, z0: this.z - len, pit: true}); }
		return this;
	};
	// a raft or plank he can run on, over a pit
	BP.raft = function (kind, l, len, at) {
		l = this.L(l); var z = at === undefined ? this.z : at, zk = this.z, ob;
		this.z = z; ob = this.obj(kind, l, {len: len}); this.z = zk;
		this.col(ob, {x0: T.laneX(l) - 1.35, x1: T.laneX(l) + 1.35, y1: 0.25, z1: z, z0: z - len, plat: true});
		return ob;
	};
	// triggers: 'push' (dir -1|1), 'spring', 'portal' (to). l < 0: every lane
	BP.trig = function (fx, l, o) {
		o = o || {}; if (l >= 0) l = this.L(l);
		var ob = this.obj(fx, l, {len: 0.5}), c = {x0: -9, x1: 9, y1: 0, z1: this.z, z0: this.z - 0.5, fx: fx, lane: l};
		if (fx === 'push') { c.dir = ob.dir = this.mir ? -o.dir : o.dir; c.low = ob.low = o.low; }
		if (fx === 'portal') c.to = ob.to = this.L(o.to);
		this.col(ob, c);
		return ob;
	};
	// from here to len metres on, the runner is 'tiny' | 'giant' | 'moon' | 'air' | 'cart'
	BP.zone = function (mod, len) { var ob = this.obj('zone', -1, {len: len}); ob.mod = mod; this.ch.mod = mod; this.col(ob, {x0: -9, x1: 9, y1: 0, z1: this.z, z0: this.z - len, fx: 'zone', mod: mod, lane: -1}); return ob; };
	// open the zone now, close it later at the then current z
	BP.open = function (mod) { return this.zone(mod, 1); };
	BP.close = function (ob) { var len = ob.z - this.z; ob.len = len; ob.cols[0].z0 = ob.z - len; if (this.z < this.far) this.far = this.z; return this; };
	// flying: a beam at height lv (0..2) in lane l
	BP.beam = function (l, lv) { return this.put('beam', l, {len: 0.8, hw: 1.15, y0: BAND[lv][0], y1: BAND[lv][1], k: lv}); };
	// a note for the engine at the current z: boss phases, chasers, picture hints
	BP.mark = function (id, o) { var m = {id: id, z: this.z}, k; for (k in o) m[k] = o[k]; this.ch.marks.push(m); return this; };
	// makes ob's colliders move: f(c, d) with d = metres he still has to run to z (default: ob's near edge)
	BP.mv = function (ob, f, z) { if (z === undefined) z = ob.z; ob.mv = true; ob.cols.forEach(function (c) { c.bx0 = c.x0; c.bx1 = c.x1; c.mv = function (c, pz) { f(c, pz - z); }; }); return ob; };
	// a switch in lane l (l < 0: a line over the whole road). Colliders with {when: id} appear and {unless: id} vanish once he runs over it
	var SW = 0;
	BP.sw = function (kind, l, raw) {
		if (l >= 0 && !raw) l = this.L(l);
		// in the middle of a solver step, so that a lane change on the very line cannot be read two ways
		var u = this.v * T.LD, z0 = this.ch.z0, id = (SW = SW % 89 + 1) /* under the 97 the solver's state key has room for */, ob; this.z = z0 - (Math.floor((z0 - this.z) / u) + 0.5) * u;
		ob = this.obj(kind, l, {len: 0.5}); ob.id = id;
		this.col(ob, {x0: -9, x1: 9, y1: 0, z1: this.z, z0: this.z - 0.5, fx: 'switch', lane: l, id: id});
		if (!raw) for (u = 0; u < 4; u++) this.ch.coins.push({x: T.laneX(l), y: 0.8, z: this.z + 1 + u * 1.7, alive: true, pull: 0});   // coins lead to it
		return id;
	};
	BP.gold = function (l, y) { l = this.L(l); this.ch.quest.push({kind: 'gold', x: T.laneX(l), y: y, z: this.z, alive: true, ch: this.ch}); return this; };
	BP.end = function (beats) { this.ch.z1 = Math.min(this.z, this.far) - beats * this.bm; return this.ch; };
	K.beam = {len: 0.8, hw: 1.15, y1: 1.4};

	D.add = function (id, mech, realm, cost, make, o) { var c = {id: id, mech: mech, realm: realm, cost: cost, fn: make, w: 1}, k; for (k in o) c[k] = o[k]; D.list.push(c); D.byId[id] = c; return c; };
	// a walk over the lanes, one step at a time, never standing still
	function walk(b, n) { var l = b.int(3), out = [l], i; for (i = 1; i < n; i++) { l = l === 1 ? (b.rng() < 0.5 ? 0 : 2) : 1; out.push(l); } return out; }
	function not(l) { return [0, 1, 2].filter(function (x) { return x !== l; }); }
	function cells(open, c) { var s = '', i; for (i = 0; i < 3; i++) s += i === open ? '.' : (c || 'x'); return s; }
	function each(n, f) { for (var i = 0; i < n; i++) f(i); }

	/* ================= THE HARBOUR ================= */
	D.add('cracks', 'pit', 'harbor', 1, function (b, lv) { each(2 + (lv > 2 ? 1 : 0), function () { b.pit(b.v * (0.2 + lv * 0.025), 'crack'); b.go(b.v * 0.3).gap(2.6 - lv * 0.15); }); });
	D.add('holes', 'pit', 'harbor', 2, function (b, lv) { walk(b, 3 + (lv > 1 ? 1 : 0)).forEach(function (l) { b.pit(b.bm * 0.8, 'crack', not(l)); b.gap(2.1); }); });
	D.add('flood', 'raft', 'harbor', 2, function (b, lv) {   // a wave covers the road; planks show the dry way
		var w = walk(b, 3 + (lv > 2 ? 1 : 0)), len = b.bm * 2.2, step = b.bm * 1.3;
		b.pit(step * (w.length - 1) + len, 'water');
		w.forEach(function (l, i) { b.raft('plank', l, len, b.z - i * step); });
		b.mark('wave'); b.go(step * (w.length - 1) + len);
	});
	D.add('gusts', 'wind', 'harbor', 2, function (b, lv) {   // the wind shoves him one lane over: read the flags, then steer back
		each(2 + (lv > 1 ? 1 : 0), function (i) { var d = i % 2 ? -1 : 1; b.trig('push', -1, {dir: d}); b.gap(1.5); b.row(d > 0 ? '..x' : 'x..', 'crate'); b.gap(1.9); });
	});
	D.add('gustDuck', 'wind', 'harbor', 3, function (b) {   // walls on both sides: duck under the gust or be blown into one
		b.put('long', 0, {len: b.bm * 1.7}); b.put('long', 2, {len: b.bm * 1.7}); b.gap(0.5); b.trig('push', -1, {dir: b.rng() < 0.5 ? 1 : -1}); b.gap(1.2);
	});
	D.add('runaway', 'chased', 'harbor', 2, function (b, lv) {   // giant toy balls bounce down the street from behind
		var w = walk(b, 3 + Math.min(2, lv | 0)); b.gap(1.5); b.mark('behind'); w.forEach(function (l) { b.behind('ball', l); b.gap(1.7); });
	});
	D.add('roofs', 'spring', 'harbor', 3, function (b) {   // bounce up and run along the roofs, or stay low among the crates
		b.trig('spring', 0); b.trig('spring', 1); b.go(b.v * 0.32); var len = b.bm * 2.2;
		b.put('roof', 0, {len: len}); b.put('roof', 1, {len: len}); b.gap(0.8); b.put('crate', 2); b.z += b.bm * 0.8; b.go(len + b.v * 0.24);
		b.put('roof', 1, {len: len}); b.gap(0.9); b.put('crate', 2); b.z += b.bm * 0.9; b.go(len);
	});
	D.add('leap', 'spring', 'harbor', 2, function (b) {   // the bridge is out: only the springs reach the other side
		b.trig('spring', 0); b.trig('spring', 2); b.go(0.6); b.pit(b.v * 0.62, 'water'); b.go(b.v * 0.62);
	});

	/* ================= DINOSAUR JUNGLE ================= */
	D.add('trunks', 'mix', 'jungle', 1, function (b, lv) { var a = ['log', 'vine'], i = b.int(2); each(3 + (lv > 2 ? 1 : 0), function () { b.row('xxx', a[i++ % 2]); b.gap(2.3 - lv * 0.12); }); });
	D.add('thicket', 'mix', 'jungle', 2, function (b) { b.row('xlx', {x: 'rock', l: 'log'}); b.gap(2.3); b.row('vxv', {v: 'vine', x: 'rock'}); b.gap(2.3); b.row('xvx', {x: 'rock', v: 'vine'}); });
	D.add('river', 'raft', 'jungle', 3, function (b, lv) {   // hop from raft to raft
		var n = 3, r = b.v * 0.78, g = b.v * 0.16, l = b.int(3), tot = n * r + (n + 1) * g, z = b.z - g, i, l2;
		b.pit(tot, 'river');
		for (i = 0; i < n; i++) { b.raft('raft', l, r, z); if (lv < 2 || i === n - 1) { l2 = l === 1 ? (b.rng() < 0.5 ? 0 : 2) : 1; b.raft('raft', l2, r, z); } l = l === 1 ? (b.rng() < 0.5 ? 0 : 2) : 1; if (i === 0 && lv < 2) l = 1; z -= r + g; }
		b.go(tot);
	});
	D.add('bananas', 'drop', 'jungle', 2, function (b, lv) {   // the monkey throws ahead: watch where the shadows fall
		b.mark('monkey', {on: 1}); each(4 + (lv > 2 ? 1 : 0), function (i) { var l = b.int(3); b.put('banana', l); if (i % 2) b.put('banana', (l + 1 + b.int(2)) % 3); b.gap(1.55); }); b.mark('monkey', {on: 0});
	});
	D.add('eggs', 'chased', 'jungle', 3, function (b, lv) {   // dinosaur eggs roll down the hill, sometimes two abreast
		b.gap(1.5); b.mark('behind'); walk(b, 3 + (lv > 2 ? 1 : 0)).forEach(function (l, i) { if (i % 2) not(l).forEach(function (q) { b.behind('egg', q); }); else b.behind('egg', l); b.gap(1.9); });
	});
	D.add('tinyTown', 'tiny', 'jungle', 2, function (b) {   // shrink and slip through mouse holes no big runner could use
		var z; b.obj('potion', -1, {k: 1}); z = b.open('tiny'); b.gap(1.6); b.row('xxx', 'tunnel'); b.gap(2); b.row('xxx', 'mush'); b.gap(2); b.row('xtx', {x: 'totem', t: 'tunnel'}); b.gap(1.4); b.close(z);
	});
	D.add('giantStomp', 'giant', 'jungle', 2, function (b) {   // grow, and run straight through the rocks: only the old totems still stop him
		var z; b.obj('potion', -1, {k: 2}); z = b.open('giant'); b.gap(1.7);
		walk(b, 4).forEach(function (l, i) { b.row('xxx', 'rock'); b.gap(1); if (i % 2) b.put('totem', l); b.gap(1); }); b.close(z);
	});
	D.add('overWall', 'spring', 'jungle', 3, function (b) {   // a wall across the whole road: find the bouncy mushroom
		each(2, function () { b.trig('spring', b.int(3)); b.go(b.v * 0.3); b.row('xxx', 'wall'); b.go(b.v * 0.9).gap(1.7); });
	});
	D.add('ruins', 'maze', 'jungle', 3, function (b, lv) {   // corridors through the temple: every wall is long, so choose early
		walk(b, 3 + (lv > 2 ? 1 : 0)).forEach(function (l) { not(l).forEach(function (q) { b.put('totem', q, {len: b.bm * 0.9}); }); b.gap(2.3); });
	});
	D.add('collapse', 'pit', 'jungle', 3, function (b) {   // the temple floor gives way
		b.mark('shakeOn'); b.pit(b.v * 0.24, 'jungle'); b.go(b.v * 0.3).gap(2.1); walk(b, 2).forEach(function (l) { b.pit(b.bm * 0.8, 'jungle', not(l)); b.gap(2.1); }); b.pit(b.v * 0.26, 'jungle'); b.go(b.v * 0.3); b.mark('shakeOff');
	});
	D.add('dinoWalk', 'dino', 'jungle', 2, function (b, lv) {   // she strolls over the road: run between her feet
		b.mark('dino', {on: 1}); b.gap(1.5); walk(b, 5).forEach(function (l, i) { b.put('foot', l); if (lv > 1.5 && i % 2) b.put('foot', not(l)[b.int(2)]); b.gap(1.95); });
	}, {set: 1});
	D.add('dinoTail', 'dino', 'jungle', 3, function (b, lv) {   // she turns, and her tail sweeps the road: low, jump; high, duck
		var hi = b.int(2); b.mark('dino', {on: 2}); b.gap(1.2); each(3 + (lv > 2 ? 1 : 0), function () { b.row('xxx', hi ? 'tailHigh' : 'tailLow'); hi = b.rng() < 0.7 ? 1 - hi : hi; b.gap(2.4); });
	}, {set: 1});
	D.add('dinoBoth', 'dino', 'jungle', 3, function (b) { b.mark('dino', {on: 3}); b.gap(1); walk(b, 4).forEach(function (l, i) { if (i % 2) b.row('xxx', b.rng() < 0.5 ? 'tailLow' : 'tailHigh'); else { b.put('foot', l); b.put('foot', not(l)[b.int(2)]); } b.gap(2.3); }); b.mark('dino', {on: 0}); }, {set: 1});

	/* ================= CRYSTAL CAVE ================= */
	D.add('shards', 'mix', 'cave', 1, function (b, lv) { b.row('lsl', {l: 'crystalLow', s: 'stalac'}); b.gap(2.4 - lv * 0.1); b.row('xlx', {x: 'crystal', l: 'crystalLow'}); b.gap(2.4 - lv * 0.1); b.row('sls', {l: 'crystalLow', s: 'stalac'}); });
	D.add('ceiling', 'drop', 'cave', 2, function (b, lv) { b.mark('shakeOn'); walk(b, 3 + (lv > 1 ? 1 : 0)).forEach(function (l) { b.row(cells(l), 'crystalDrop'); b.gap(2); }); b.mark('shakeOff'); });
	D.add('portals', 'portal', 'cave', 2, function (b) {   // the only way on is through the portal, and it comes out on the far side
		each(2, function (i) { var a = i ? 2 : 0, t = 2 - a; b.row(cells(a), 'wall', {len: 1.2, y1: 4.6}); b.go(1.8); b.trig('portal', a, {to: t}); b.go(b.v * 0.28); b.row(cells(t), 'wall', {len: 1.2, y1: 4.6}); b.gap(2.6); });
	});
	D.add('moonLeap', 'moon', 'cave', 2, function (b, lv) { var z = b.open('moon'); b.gap(1.4); each(2, function () { b.pit(b.v * (0.75 + lv * 0.05), 'glow'); b.go(b.v * 1.25).gap(1.6); }); b.close(z); });
	D.add('moonWalls', 'moon', 'cave', 3, function (b) { var z = b.open('moon'); b.gap(1.4); each(2, function () { b.row('xxx', 'wall'); b.go(b.v * 1.1).gap(1.4); }); b.close(z); });
	D.add('jetGates', 'jet', 'cave', 2, function (b, lv) {   // three heights: fly over, between or under
		var z = b.open('air'), h = 1; b.gap(1.8); each(4 + (lv > 2 ? 1 : 0), function () { h = h === 1 ? (b.rng() < 0.5 ? 0 : 2) : 1; [0, 1, 2].forEach(function (l) { not(h).forEach(function (q) { b.beam(l, q); }); }); b.gap(1.7); }); b.close(z);
	});
	D.add('jetMaze', 'jet', 'cave', 3, function (b, lv) {   // one open window in a wall of nine
		var z = b.open('air'), h = 1, l = 1, k; b.gap(1.8);
		each(4 + (lv > 2 ? 1 : 0), function (i) { if (i % 2) h = h === 1 ? (b.rng() < 0.5 ? 0 : 2) : 1; else l = l === 1 ? (b.rng() < 0.5 ? 0 : 2) : 1; for (k = 0; k < 9; k++) if (k !== l * 3 + h) b.beam((k / 3) | 0, k % 3); b.gap(2); }); b.close(z);
	});
	D.add('jetField', 'jet', 'cave', 2, function (b) { var z = b.open('air'), k; b.gap(1.8); each(6, function () { var a = b.int(9), c = (a + 1 + b.int(8)) % 9, e = (a + 1 + b.int(8)) % 9; for (k = 0; k < 9; k++) if (k === a || k === c || k === e) b.beam((k / 3) | 0, k % 3); b.gap(1.1); }); b.close(z); });
	D.add('mineCart', 'cart', 'cave', 2, function (b, lv) {   // missing rails: switch tracks, and jump where all three end
		var z = b.open('cart'); b.gap(1.6); walk(b, 3 + (lv > 2 ? 1 : 0)).forEach(function (l, i) { if (i % 3 === 2) { b.pit(b.v * 0.24, 'glow'); b.go(b.v * 0.3).gap(1.9); } b.pit(b.bm * 0.7, 'glow', not(l)); b.gap(1.9); }); b.close(z);
	});
	D.add('cartDuck', 'cart', 'cave', 3, function (b) { var z = b.open('cart'); b.gap(1.6); b.row('xxx', 'stalac'); b.gap(2.2); b.pit(b.v * 0.24, 'glow'); b.go(b.v * 0.3).gap(2); b.row('sxs', {s: 'stalac', x: 'crystal'}); b.gap(1.5); b.close(z); });

	/* ================= BOSSES: three phases each; ring the bell at the end of every phase ================= */
	D.add('octoSlam', 'octo', 'harbor', 2, function (b, lv) { b.mark('octo', {on: 1}); b.gap(2.5); walk(b, 4).forEach(function (l, i) { b.put('slam', i % 2 || lv > 1.5 ? not(l)[0] : l); if (i % 2 || lv > 1.5) b.put('slam', not(l)[1]); b.gap(1).go(4.5).gap(1.2); }); }, {boss: 1});
	D.add('octoSweep', 'octo', 'harbor', 3, function (b) { var hi = b.int(2); b.mark('octo', {on: 2}); b.gap(1.6); each(4, function () { b.row('xxx', hi ? 'tailHigh' : 'tailLow', {k: 1}); hi = 1 - hi; b.gap(2.3); }); }, {boss: 2});
	D.add('octoFlood', 'octo', 'harbor', 3, function (b) { b.mark('octo', {on: 3}); b.gap(1.4); var w = walk(b, 4), len = b.bm * 2.4, s = b.bm * 1.5; b.pit(s * 3 + len, 'water'); w.forEach(function (l, i) { b.raft('plank', l, len, b.z - i * s); }); b.go(s * 3 + len).gap(1.6); b.row(cells(b.int(3)), 'slam'); b.go(4.5); b.mark('octo', {on: 0}); }, {boss: 3});
	D.add('roboBars', 'robot', 'cave', 2, function (b) { b.mark('robot', {on: 1}); b.gap(2.5); var i = b.int(2); each(4, function () { b.row('xxx', i++ % 2 ? 'botHigh' : 'bot'); b.gap(2.2); }); }, {boss: 1});
	D.add('roboPort', 'robot', 'cave', 3, function (b) { b.mark('robot', {on: 2}); b.gap(1.4); D.byId.portals.fn(b, 2); walk(b, 2).forEach(function (l) { b.row(cells(l), 'crystalDrop'); b.gap(2); }); }, {boss: 2});
	D.add('roboSky', 'robot', 'cave', 3, function (b) { b.mark('robot', {on: 3}); b.gap(1); D.byId.jetGates.fn(b, 1); b.gap(1.4); b.mark('robot', {on: 0}); }, {boss: 3});

	/* ---------- forks: two gates to two worlds, a pillar between them ---------- */
	var FORK = {id: 'fork', fixed: 1, kind: 'fork'};
	D.REALMS = ['harbor', 'jungle', 'cave'];
	var QUEST = {harbor: 'fish', jungle: 'egg', cave: 'gear'};

	/* ---------- the director itself. o: {seed, skill, mech: {id: {ok, bad}}, seen: {challenge id: last run}, runNo, first: realm } ---------- */
	function Director(o) {
		o = o || {};
		this.rng = KC.rand((o.seed || 1) * 7 + 13); this.max = o.max === undefined ? 1 : o.max; this.skill = Math.min(this.max, o.skill === undefined ? 0.3 : o.skill); this.mech = o.mech || {}; this.seen = o.seen || {}; this.runNo = o.runNo || 1;
		this.realm = o.first || 'harbor'; this.act = 0; this.queue = []; this.pending = null; this.recent = []; this.recentMech = []; this.tension = 0; this.pace = this.paceFor(); this.fork = null;
		this.quest = null; this.boss = null; this.bossTurn = this.runNo % 2; this.hurt = 0; this.log = [];
		this.plan();
	}
	D.Director = Director;
	var DP = Director.prototype;
	DP.paceFor = function () { return 0.76 + 0.24 * this.skill; };
	DP.level = function () { return clamp(this.skill * 3.4 + this.act * 0.25 - this.hurt * 0.8, 0, 4); };
	// metres per second for the next chunk: faster with distance, scaled to the child, never a jump between two chunks
	DP.speed = function (d) { var p = this.paceFor(); this.pace += clamp(p - this.pace, -0.03, 0.02); return Math.round(T.speedAt(d) * this.pace * 20) / 20; };
	DP.plan = function () {
		var h = this.realm === 'harbor', q;
		if (h) q = this.act === 0 ? ['classic', 'classic', 'pick', 'classic', 'pick', 'breath', 'pick', 'classic', 'pick'] : ['pick', 'classic', 'pick', 'pick', 'breath', 'pick', 'pick'];
		else q = ['pick', 'pick', 'pick', 'breath', 'pick', 'pick'];
		if (this.realm === 'jungle') q = q.concat(['breath', 'dinoWalk', 'dinoTail', 'dinoBoth', 'breath']);
		else if (this.realm === 'cave') q = q.concat(this.bossTurn++ % 2 ? ['breath', 'roboBars', 'roboPort', 'roboSky', 'breath'] : ['pick', 'pick']);
		else if (this.act > 0) q = q.concat(['breath', 'octoSlam', 'octoSweep', 'octoFlood', 'breath']);
		this.queue = q.concat(['fork']); this.tension = 0;
		this.quest = {kind: QUEST[this.realm], need: 5, got: 0, out: 0, realm: this.realm};
	};
	// how much the director wants challenge c now: difficulty that fits, a skill not just used, something new to this child
	DP.score = function (c, lv) {
		var i, w, m, gap = this.recentMech.lastIndexOf(c.mech), run;
		if (c.realm !== this.realm || c.boss || c.set || this.recent.indexOf(c.id) >= 0) return 0;
		w = c.w * Math.exp(-(c.cost - lv) * (c.cost - lv) / 2.2);
		i = gap < 0 ? 9 : this.recentMech.length - gap;
		w *= i <= 1 ? 0.04 : i === 2 ? 0.35 : Math.min(2, 0.6 + i * 0.2);
		run = this.seen[c.id]; w *= run === undefined ? 1.8 : this.runNo - run > 2 ? 1.3 : 1;
		m = this.mech[c.mech]; if (m && m.bad > m.ok && m.bad > 2) w *= 0.55;   // struggling with this one: less of it for now
		return w;
	};
	DP.choose = function () {
		var lv = this.level(), ws = [], sum = 0, i, r;
		for (i = 0; i < D.list.length; i++) { ws.push(this.score(D.list[i], lv)); sum += ws[i]; }
		if (!sum) return null;
		r = this.rng() * sum;
		for (i = 0; i < D.list.length; i++) { r -= ws[i]; if (r <= 0 && ws[i] > 0) return D.list[i]; }
		return null;
	};
	DP.ease = function (fresh) { return 1.32 - 0.3 * this.skill + (fresh ? 0.22 : 0) + this.hurt * 0.1; };
	DP.firstLevel = function () { return 0; };
	DP.spec = function (c) {
		var self = this, m = this.mech[c.mech], fresh = !m || m.ok + m.bad < 1, lv = fresh ? this.firstLevel() : this.level(), ease = this.ease(fresh), k = this.lead || 1;
		return {id: c.id, fixed: 1, c: c, fresh: fresh, make: function (z0, v, d, rng) {
			var b = new Builder(c.id, z0, v, d, rng, ease), ch;
			b.gap((fresh ? 3.2 : 2.2) * k); c.fn(b, lv); ch = b.end(1.3 * k);
			// a ride goes on from chunk to chunk: its zone is the whole chunk (the first one: from where he jumps in)
			if (c.ride) { ch.mod = c.ride; b.z = c.first ? z0 - b.bm * 1.6 : z0 + 0.4; b.zone(c.ride, b.z - ch.z1 + 0.4); }
			ch.mech = c.mech; ch.fresh = fresh; ch.boss = c.boss || 0; ch.lv = lv; ch.realm = self.realm;
			return ch;
		}};
	};
	DP.makeFork = function () {
		var self = this, o = D.REALMS.filter(function (r) { return r !== self.realm; }), t;
		if (this.rng() < 0.5) { t = o[0]; o[0] = o[1]; o[1] = t; }
		return {id: 'fork', fixed: 1, fork: o, make: function (z0, v, d, rng) {
			var b = new Builder('fork', z0, v, d, rng, 1.2), ch; b.mir = false; b.gap(4.5); b.mark('fork', {opts: o});
			b.gap(3.5); b.put('post', 1); b.obj('arch', 0, {len: 0.8}).realm = o[0]; b.obj('arch', 2, {len: 0.8}).realm = o[1];
			ch = b.end(0); ch.fork = {z: b.z - 0.4, opts: o}; ch.z1 = b.z - 1.5; ch.realm = self.realm;
			return ch;
		}};
	};
	// what comes next: a template name of Track's ('classic', 'breath'), or {id, make}
	DP.next = function () {
		var q, c;
		if (this.pending) { q = this.pending; this.pending = null; return q; }
		if (this.hurt > 1 && this.queue[0] !== 'breath' && !this.inBoss()) { this.hurt = 0.5; return 'breath'; }   // two bumps close together: a calm stretch first
		if (this.tension > 5 + this.skill * 5 && this.queue[0] === 'pick') { this.tension = 0; return 'breath'; }
		q = this.queue.shift() || 'fork';
		if (q === 'breath') { this.tension = 0; return q; }
		if (q === 'classic') { this.tension += 1; return q; }
		if (q === 'fork') return this.makeFork();
		c = q === 'pick' ? this.choose() : D.byId[q];
		return c ? this.spec(c) : 'breath';
	};
	DP.inBoss = function () { var c = D.byId[this.recent[this.recent.length - 1]]; return !!c && c.boss > 0 && c.boss < 3; };
	DP.rejected = function (t) { this.pending = t.make && !(t.fails > 3) ? t : null; t.fails = (t.fails || 0) + 1; };
	DP.accepted = function (t, ch, run) {
		if (ch.realm === undefined) ch.realm = this.realm;
		if (t.fork) { this.fork = ch.fork; run.hold = true; }
		if (!t.c) return;
		this.recent.push(t.id); if (this.recent.length > 7) this.recent.shift();
		this.recentMech.push(t.c.mech); if (this.recentMech.length > 9) this.recentMech.shift();
		this.tension += t.c.cost; this.seen[t.id] = this.runNo; this.log.push(t.id);
		if (t.fresh && !this.mech[t.c.mech]) this.mech[t.c.mech] = {ok: 0, bad: 0, met: 1};
	};
	// after the coins are down: swap one for a quest thing, or for the bell that ends a boss phase
	DP.laid = function (t, ch) {
		var q = this.quest, i = -1, c;
		if (!t.c || !ch.coins.length) return;
		if (ch.boss) i = ch.coins.length - 1;
		else if (q.out < q.need) { i = (ch.coins.length * (0.35 + this.rng() * 0.4)) | 0; q.out++; }
		if (i < 0) return;
		c = ch.coins.splice(i, 1)[0];
		ch.quest.push({kind: ch.boss ? 'bell' : q.kind, x: c.x, y: c.y + 0.1, z: c.z, alive: true, ch: ch});
	};
	// he ran through one of the gates
	DP.take = function (i, run) { var r = this.fork.opts[i]; this.fork = null; this.realm = r; this.act++; this.plan(); run.hold = false; return r; };
	// what the child did: 'clean' after each chunk without a bump, 'hit' for a bump, 'close' for a near miss
	DP.note = function (what, mech) {
		var m = mech ? this.mech[mech] || (this.mech[mech] = {ok: 0, bad: 0}) : null;
		if (what === 'clean') { this.skill = clamp(this.skill + 0.014, 0, this.max); this.hurt = Math.max(0, this.hurt - 0.34); if (m) m.ok++; }
		else if (what === 'hit') { this.skill = clamp(this.skill - 0.045, 0, 1); this.hurt = Math.min(2, this.hurt + 1); if (m) m.bad++; }
		else if (what === 'close') this.skill = clamp(this.skill - 0.003, 0, 1);
	};
	D.Builder = Builder; D.walk = walk; D.not = not; D.cells = cells; D.each = each;
	void P; void LW; void FORK;
})(typeof window !== 'undefined' ? window : globalThis);
