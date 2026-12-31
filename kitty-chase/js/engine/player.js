/* Kitty Chase — the runner: wraps Track.Sim with the rules that are about the kid, not about physics:
   power-ups and their timers, the kid-friendly stumble rule (first bump = stumble, a second within 6 s ends the run),
   near misses, and which animation the model shows. Positions are kept for two sim steps so drawing can interpolate. */
(function () {
	'use strict';
	var KC = window.KC, T = KC.Track, S = T.Sim, P = T.P;
	var PL = KC.Player = {};
	var DUR = PL.DUR = {magnet: 10, superJump: 10, shield: 20, flight: 7.5, x2: 12, boost: 4.5};
	var SFX = {magnet: 'magnet', superJump: 'superJump', shield: 'shield', flight: 'balloon', x2: 'powerup', boost: 'boost'};
	var near = [], fxT = 0, leanT = 0, leanD = 0, landT = 0;
	PL.s = S.make(1, 0); PL.px = PL.py = PL.pz = 0; PL.rx = PL.ry = PL.rz = 0; PL.v = 9;
	PL.kid = null; PL.run = null; PL.alive = false; PL.ghost = 0; PL.sinceHit = 99; PL.fly = false; PL.slow = 1; PL.points = 0;
	PL.left = {}; PL.list = []; PL.threat = null; PL.hitCol = null;
	// hearts: a bump costs one, twelve clean seconds give one back; onHit tells the director. rescue: the bubble that lifts him out of a hole
	PL.hearts = PL.max = 3; PL.onHit = null; PL.rescue = 0; PL.mod = ''; PL.stepT = 0;
	var HEAL = 12;

	function emit(n, d) { KC.bus.emit(n, d); }
	function sfx(n, o) { var A = KC.Audio; if (A && A.sfx) { try { A.sfx(n, o); } catch (e) {} } }
	PL.sfx = sfx;

	PL.reset = function (kid, lane, z) {
		var i;
		PL.kid = kid; PL.s = S.make(lane, z); PL.px = PL.rx = PL.s.x; PL.py = PL.ry = 0; PL.pz = PL.rz = z;
		PL.alive = true; PL.ghost = 0; PL.sinceHit = 99; PL.fly = false; PL.slow = 1; PL.points = 0; PL.threat = null; PL.hitCol = null;
		PL.rescue = PL.stepT = PL.healT = 0; PL.mod = ''; PL.missCd = 0; PL.lock = 0; PL.anim = ''; PL.edge = false; PL.list.length = 0; fxT = leanT = landT = 0;
		for (i = 0; i < T.POWERS.length; i++) PL.left[T.POWERS[i]] = 0;
	};
	PL.give = function (id) {
		var s = PL.s, i, p = null, dur = DUR[id];
		if (!dur || !PL.alive) return;
		for (i = 0; i < PL.list.length; i++) if (PL.list[i].id === id) p = PL.list[i];
		if (!p) { p = {id: id, left: dur, dur: dur}; PL.list.push(p); }
		p.left = PL.left[id] = dur;
		emit('powerup:start', {id: id, dur: dur}); sfx('powerup'); if (SFX[id] !== 'powerup') sfx(SFX[id]);
		if (id === 'superJump') s.sj = true;
		if (id === 'x2') emit('mult', {mult: PL.mult()});
		if (id === 'flight') { PL.fly = true; s.slide = 0; KC.Pickups.skyTrail(s.z - PL.v * 1.2, s.z - PL.v * (dur - 0.7), s.lane); }
		if (PL.kid) PL.kid.play('collect');
		KC.FX.power(s.x, s.y + 0.8, s.z, KC.Pickups.COLORS[id], -PL.v);
	};
	function end(id) {
		var s = PL.s;
		PL.left[id] = 0;
		emit('powerup:end', {id: id}); sfx('powerEnd');
		if (id === 'superJump') s.sj = false;
		if (id === 'x2') emit('mult', {mult: PL.mult()});
		// coming down from the sky or out of the dash: a moment of grace so the landing is never a trap
		if (id === 'flight') { PL.fly = false; s.ground = false; s.vy = 0; PL.ghost = Math.max(PL.ghost, 2.2); }
		if (id === 'boost') PL.ghost = Math.max(PL.ghost, 1.3);
	}
	function drop(id) { for (var i = 0; i < PL.list.length; i++) if (PL.list[i].id === id) { PL.list.splice(i, 1); end(id); return; } }
	PL.base = 1;
	PL.mult = function () { return PL.base * (PL.left.x2 > 0 ? 2 : 1); };

	// a: 'L' | 'R' | 'J' | 'S'. Returns true when it did something.
	PL.input = function (a) {
		var s = PL.s;
		if (!PL.alive) return false;
		if (PL.fly && (a === 'J' || a === 'S')) return false;
		if (!S.act(s, a)) return false;
		if (a === 'L' || a === 'R') {
			leanD = a === 'L' ? -1 : 1; leanT = 0.3;
			emit('lane', {dir: a === 'L' ? 'left' : 'right'}); sfx('lane');
			if (PL.kid && !PL.fly) PL.kid.play(a === 'L' ? 'laneLeft' : 'laneRight');
		} else if (a === 'J') jumped();
		else if (s.slide > 0) { emit('slide'); sfx('slide'); }
		return true;
	};
	// what happened at a trigger he ran over
	var EV = {
		spring: function (s) { sfx('spring'); KC.FX.dust(s.x, 0, s.z, 6); KC.Adventure.sprung(s.z); },
		bounce: function (s) { sfx('spring'); KC.FX.dust(s.x, s.y, s.z, 5); KC.Adventure.sprung(s.z); if (PL.kid) PL.kid.play('jump'); },
		push: function (s) { sfx('wind'); leanD = s.lane > s.prev ? 1 : -1; leanT = 0.35; },
		slip: function (s) { sfx('slip'); leanD = s.lane > s.prev ? 1 : -1; leanT = 0.45; s.evc.o.hid = true; KC.FX.dust(s.x, 0, s.z, 5); if (PL.kid) { PL.kid.play('stumble'); PL.anim = 'stumble'; PL.lock = 0.5; } },
		switch: function (s) { KC.Adventure.switched(s.evc); if (PL.onSwitch) PL.onSwitch(s.evc.o); },
		portal: function (s, v) { sfx('portal'); KC.FX.power(s.x, s.y + 0.7, s.z, 0x7ae0ff, -v); }
	};
	PL.onSwitch = null;
	function jumped() { emit('jump'); sfx(PL.s.sj ? 'superJump' : 'jump'); KC.FX.dust(PL.s.x, PL.s.y, PL.s.z, 3); }

	// would the runner, as he is now, run into c?
	function blocks(c, s) {
		if (c.dead || s.x + P.halfW < c.x0 || s.x - P.halfW > c.x1) return false;
		var h = s.slide > 0 ? P.slideH : (s.ground ? P.standH : P.airH);
		return c.y0 > 0 ? (s.y + h > c.y0 && s.y < c.y1) : s.y < c.y1 - P.stepTol;
	}
	function nearMiss(n, v) {
		var s = PL.s, i, c, d, th = PL.threat;
		if (th) {
			if (blocks(th, s)) return;
			PL.threat = null;
			if (PL.missCd <= 0) { PL.missCd = 1.2; PL.points += 25; emit('nearmiss'); sfx('nearmiss'); KC.FX.whoosh(s.x, s.y, s.z); }
			return;
		}
		for (i = 0; i < n; i++) {
			c = near[i]; if (c.ramp || c.fx || c.pit || c.plat || c.beh || T.out(c, s)) continue;
			d = s.z - P.halfD - (c.z1 + c.off);
			if (d >= 0 && d < (v + c.o.vz) * 0.16 && blocks(c, s)) { PL.threat = c; return; }
		}
	}
	// small things fall over; from a big one the runner is shoved into a free lane next to it
	function knock(c) {
		var s = PL.s, cols = PL.run.cols, l, i, k, q, lx, free;
		if (c.sm) { KC.Obstacles.smash(c.o); KC.FX.smash(s.x, s.y, s.z - 0.8, 0xff5a4d); return; }
		if (s.side) l = s.prev;
		else for (k = 0, l = -1; k < 2 && l < 0; k++) {
			q = s.lane + (k ? 1 : -1) * (s.lane === 2 ? -1 : 1); if (q < 0 || q > 2) continue;
			lx = T.laneX(q); free = true;
			for (i = 0; i < cols.length && free; i++) { c = cols[i]; if (!c.dead && !c.fx && !T.out(c, s) && lx > c.x0 && lx < c.x1 && c.z1 + c.off > s.z - 8 && c.z0 + c.off < s.z + 1.5 && c.y0 === 0 && c.y1 > s.y + P.stepTol) free = false; }
			if (free) l = q;
		}
		if (l >= 0 && l !== s.lane) { s.prev = s.lane; s.lane = l; s.x0 = s.x; s.lt = 0; leanD = l > s.prev ? 1 : -1; leanT = 0.3; }
	}
	function hit(c) {
		var s = PL.s;
		PL.threat = null;
		if (c.pit) { s.vy = 11; s.ground = false; PL.rescue = 1.5; sfx('rescue'); KC.FX.power(s.x, s.y, s.z, 0x58d8ff, -PL.v); }
		if (PL.left.shield > 0) { drop('shield'); sfx('shieldPop'); PL.ghost = 1.3; if (!c.pit) knock(c); KC.FX.power(s.x, s.y + 0.7, s.z, 0x58b7e8, -PL.v); return; }
		if (PL.onHit) PL.onHit(c);
		if (--PL.hearts <= 0) { PL.alive = false; PL.hitCol = c; emit('crash'); sfx('crash'); return; }
		PL.sinceHit = 0; PL.healT = 0; PL.ghost = 1.8; PL.lock = 0.75;
		if (!c.pit) { PL.slow = 0.5; knock(c); }
		if (PL.kid) { PL.kid.play('stumble'); PL.anim = 'stumble'; }
		emit('stumble'); sfx('stumble'); KC.Cam.kick(0.16);
	}

	PL.step = function (dt, v, run) {
		var s = PL.s, cols = run.cols, n = 0, i, c, mode, p, l;
		PL.px = s.x; PL.py = s.y; PL.pz = s.z; PL.v = v; PL.run = run;
		for (i = PL.list.length - 1; i >= 0; i--) { p = PL.list[i]; l = PL.left[p.id] - dt; PL.left[p.id] = l; p.left = l > 0 ? l : 0; if (l <= 0) { PL.list.splice(i, 1); end(p.id); } }
		if (PL.ghost > 0) PL.ghost -= dt;
		if (PL.missCd > 0) PL.missCd -= dt;
		if (PL.lock > 0) PL.lock -= dt;
		PL.sinceHit += dt; PL.slow += (1 - PL.slow) * Math.min(1, dt * 1.6);
		for (i = 0; i < cols.length; i++) { c = cols[i]; if (!c.dead && c.z1 + c.off > s.z - 4 && c.z0 + c.off < s.z + 4) near[n++] = c; }
		mode = PL.fly ? 3 : PL.left.boost > 0 ? 2 : PL.ghost > 0 ? 1 : 0;
		S.step(s, dt, v, near, n, mode);
		if (PL.fly) s.y += (KC.World.skyY(s.z) - s.y) * Math.min(1, dt * 2.4);
		if (s.jumped) jumped();
		if (PL.rescue > 0) PL.rescue -= dt;
		if (PL.hearts < PL.max && (PL.healT = (PL.healT || 0) + dt) > HEAL) { PL.healT = 0; PL.hearts++; emit('heart', {n: PL.hearts}); sfx('heart'); }
		if (s.ev) {
			if (EV[s.ev]) EV[s.ev](s, v);
			emit('trigger', {id: s.ev}); s.ev = '';
		}
		if (s.mod !== PL.mod) { sfx(s.mod === 'tiny' ? 'shrink' : s.mod === 'giant' ? 'grow' : s.mod === 'air' ? 'boost' : s.mod ? 'superJump' : 'powerEnd'); KC.FX.power(s.x, s.y + 0.8, s.z, s.mod ? 0xffd23a : 0xffffff, -v); emit('mod', {id: s.mod, was: PL.mod}); PL.mod = s.mod; PL.anim = ''; }
		if (s.ground && mode < 2 && !s.mod && !(s.slide > 0) && KC.FX.step && (PL.stepT += dt * v) > 1.9) { PL.stepT = 0; KC.FX.step(s.x, s.y, s.z, Math.min(1, v / 18)); }
		if (s.landed) { landT = 0.2; emit('land'); sfx('land'); KC.FX.dust(s.x, s.y, s.z, 6); }
		if (s.smash) { KC.Obstacles.smash(s.smash.o); KC.FX.smash(s.x, s.y, s.z - 1, 0xffc531); sfx('crash', {soft: true}); KC.Cam.kick(0.08); PL.points += 10; }
		// still inside something when the grace runs out: it lasts until he is clear
		if (s.hit && PL.edge) { PL.ghost = 0.25; s.hit = null; }
		PL.edge = mode !== 0 || PL.ghost > 0;
		if (s.hit) hit(s.hit); else if (mode === 0) nearMiss(n, v);
		fxT += dt;
		if (fxT > 0.035) {
			fxT = 0;
			if (PL.left.boost > 0) { KC.FX.flame(s.x - 0.14, s.y, s.z); KC.FX.flame(s.x + 0.14, s.y, s.z); }
			else if (s.slide > 0 && s.ground) KC.FX.dust(s.x, s.y, s.z + 0.3, 1);
		}
	};

	// a: 0..1 between the last two sim steps; dt: frame time (already scaled when time is slowed)
	PL.render = function (a, dt, t) {
		var s = PL.s, kid = PL.kid, want;
		PL.rx = PL.px + (s.x - PL.px) * a; PL.ry = PL.py + (s.y - PL.py) * a; PL.rz = PL.pz + (s.z - PL.pz) * a;
		if (!kid) return;
		kid.root.position.set(PL.rx, PL.ry, PL.rz);
		// the grace after a bump shows as a blink
		kid.root.visible = !(PL.ghost > 0 && PL.sinceHit < 2 && Math.sin(t * 34) > 0.2);
		if (leanT > 0) leanT -= dt;
		if (landT > 0) landT -= dt;
		kid.setLean(leanT > 0 ? leanD * Math.min(1, leanT / 0.12) : 0);
		kid.setSpeed(1 + (PL.v - 9) / 11 * 0.8);
		if (s.mod === 'cart' || s.mod === 'dcart') kid.root.position.y += 0.34;
		want = PL.fly || s.mod === 'air' ? 'fly' : (s.mod === 'cart' || s.mod === 'dcart') && s.ground && !(s.slide > 0) ? 'idle' : !s.ground ? (s.vy > 0 ? 'jump' : 'fall') : s.slide > 0 ? 'slide' : 'run';
		kid.setGrounded(s.ground);
		if (want === 'run' && (PL.lock > 0 || landT > 0)) return;   // let the stumble / the landing play out
		if (want !== PL.anim) { kid.play(want); PL.anim = want; }
	};
})();
