/* Kitty Chase — fairness test for the track generator. Run: node kitty-chase/tools/fairness-test.js [seeds] [metres]
   A: every hand-authored chunk at every speed: which ones the solver accepts (the generator only ever uses accepted ones).
   B: thousands of generated chunks across the whole speed ramp: for each start lane an independently solved path is
      replayed through the real 120 Hz kinematics with no safety margin and must reach the end without a hit.
   C: the autoplay bot plays whole runs at 120 Hz; it must never be hit. */
'use strict';
var fs = require('fs'), path = require('path'), vm = require('vm');
['../js/core.js', '../js/engine/track.js'].forEach(function (f) { vm.runInThisContext(fs.readFileSync(path.join(__dirname, f), 'utf8'), {filename: f}); });
var T = KC.Track, S = T.Sim, fails = [], t0 = Date.now();
var SEEDS = +process.argv[2] || 12, METRES = +process.argv[3] || 7000;

// can a runner starting in this lane get through? (own solve, then an exact replay at 120 Hz)
function laneOk(ch, lane) {
	var sol = new T.Solver(T.cloneCols(ch.cols, ch.z0, ch.v), {v: ch.v, z0: ch.z0, z1: ch.z1, origins: [S.make(lane, ch.z0)], pathOrigin: 0});
	sol.run(0);
	if (!sol.best) return false;
	return T.replay(T.cloneCols(ch.cols, ch.z0, ch.v), ch.v, ch.z1, S.make(lane, ch.z0), sol.path(), 1 / 120, null);
}

// A
var rows = [], speeds = [9, 11, 13, 15, 17, 19, 20], never = [];
T.TEMPLATES.forEach(function (tp) {
	var line = (tp.id + '     ').slice(0, 5) + 't' + tp.tier + ' ', any = false;
	speeds.forEach(function (v) {
		var ok = 0, m, l;
		for (m = 0; m < 2; m++) {
			var ch = T.buildChunk(tp, -100, v, 1000, KC.rand(7 + m), !!m), good = true;
			for (l = 0; l < 3; l++) if (!laneOk(ch, l)) good = false;
			if (good) ok++;
		}
		line += ok === 2 ? ' ok ' : ok === 1 ? ' half' : ' --  ';
		if (ok) any = true;
	});
	if (!any) never.push(tp.id);
	rows.push(line);
});
console.log('A. chunk x speed (m/s): ' + speeds.join('   '));
console.log(rows.join('\n'));
console.log('never accepted at any speed: ' + (never.length ? never.join(', ') : 'none'));
// negative controls: walls with no way through must be refused, or the test proves nothing
[['xxx'], ['bbb'], ['vvv'], ['OOO'], ['xvb']].forEach(function (n) {
	var tp = {id: 'neg', tier: 0, rows: n.length > 1 ? [[0, n[0]], [n[2], n[1]]] : [[0, n[0]]]};
	var ch = T.buildChunk(tp, -100, 14, 1000, KC.rand(3), false), sol = new T.Solver(T.cloneCols(ch.cols, ch.z0, 14), {v: 14, z0: ch.z0, z1: ch.z1, origins: [S.make(0, ch.z0), S.make(1, ch.z0), S.make(2, ch.z0)]});
	sol.run(0);
	if (sol.mask === 7) fails.push('A negative control accepted: ' + n.join(' / '));
});
console.log('negative controls (impossible walls) refused: ' + (fails.length ? 'NO' : 'yes'));
// solver cost at runtime
(function () { var n = 0, ms = 0, worst = 0; T.TEMPLATES.forEach(function (tp) { [9, 14, 20].forEach(function (v) { var ch = T.buildChunk(tp, -100, v, 1000, KC.rand(5), false), a = process.hrtime.bigint();
	new T.Solver(T.cloneCols(ch.cols, ch.z0, v), {v: v, z0: ch.z0, z1: ch.z1, origins: [S.make(0, ch.z0), S.make(1, ch.z0), S.make(2, ch.z0)], pathOrigin: 1}).run(0);
	var d = Number(process.hrtime.bigint() - a) / 1e6; n++; ms += d; if (d > worst) worst = d; }); });
	console.log('solver cost per chunk: mean ' + (ms / n).toFixed(2) + ' ms, worst ' + worst.toFixed(2) + ' ms (the game slices it across frames)'); })();

// B
var chunks = 0, obstacles = 0, coins = 0, bySpeed = {}, rejects = 0, rejected = {}, used = {}, items = {}, zones = {}, repeats = 0, lastIds = [];
for (var seed = 1; seed <= SEEDS; seed++) {
	lastIds = [];
	var run = new T.Run({seed: seed, tutorial: seed === 1, word: 5, onSpawn: function (ch) {
		// collectibles: always on a lane, inside their chunk, and never inside an obstacle (they sit on the solver's own path)
		ch.items.forEach(function (it) {
			items[it.kind] = (items[it.kind] || 0) + 1;
			if (!(Math.abs(it.x) <= 2.41 && it.z <= ch.z0 && it.z >= ch.z1)) fails.push('B ' + it.kind + ' off the lanes in ' + ch.id);
			ch.cols.forEach(function (c) { if (!c.ramp && !c.o.vz && it.x >= c.x0 && it.x <= c.x1 && it.z <= c.z1 && it.z >= c.z0 && it.y >= c.y0 && it.y <= c.y1) fails.push('B ' + it.kind + ' inside ' + c.o.kind + ' in ' + ch.id); });
		});
		if (ch.tier !== undefined && ch.obs.length) { if (lastIds.indexOf(ch.id) >= 0) repeats++; lastIds.push(ch.id); if (lastIds.length > 6) lastIds.shift(); }
		zones[T.zoneAt(-ch.z0).id] = (zones[T.zoneAt(-ch.z0).id] || 0) + 1;
		chunks++; obstacles += ch.obs.length; coins += ch.coins.length; used[ch.id] = (used[ch.id] || 0) + 1;
		var b = Math.round(ch.v); bySpeed[b] = (bySpeed[b] || 0) + 1;
		for (var l = 0; l < 3; l++) if (!laneOk(ch, l)) fails.push('B seed ' + seed + ' chunk ' + ch.id + ' v=' + ch.v.toFixed(1) + ' lane ' + l + ' mirror ' + ch.mirror);
		var i, c; for (i = 0; i < ch.coins.length; i++) { c = ch.coins[i]; if (!(c.y > 0.3 && c.y < 7 && Math.abs(c.x) <= 2.41)) fails.push('B coin off the lanes in ' + ch.id); }
	}});
	for (var z = 0; z > -METRES; z -= 40) run.update(z, 0, 0);
	rejects += run.rejects;
	for (var k in run.rejected) rejected[k] = (rejected[k] || 0) + run.rejected[k];
}
console.log('\nB. generated chunks verified: ' + chunks + ' (' + obstacles + ' obstacles, ' + coins + ' coins) over ' + SEEDS + ' seeds x ' + METRES + ' m');
console.log('   chunks by speed (m/s): ' + JSON.stringify(bySpeed));
console.log('   candidates the solver rejected (never spawned): ' + rejects + ' ' + JSON.stringify(rejected));
console.log('   chunk kinds used: ' + Object.keys(used).length + ' of ' + (T.TEMPLATES.length + 5) + '; a pattern repeated within six chunks: ' + repeats + ' times');
console.log('   surprises placed on the safe path: ' + JSON.stringify(items) + '; chunks per zone: ' + JSON.stringify(zones));
if (repeats) fails.push('B pattern repeated inside the no-repeat window');

// C
var botDist = 0, botHits = 0, botCoins = 0, botCoinsAll = 0, dt = 1 / 120;
for (seed = 101; seed < 101 + Math.max(2, SEEDS / 2); seed++) {
	var r2 = new T.Run({seed: seed, onDespawn: function (ch) { botCoinsAll += ch.coins.length; ch.coins.forEach(function (c) { if (!c.alive) botCoins++; }); }});
	var bot = new T.Bot(r2), s = S.make(1, 0), step = 0, ghost = 0, i, c, cn;
	while (-s.z < METRES) {
		var v = T.speedAt(-s.z);
		r2.update(s.z, dt, 0);
		if (step % 8 === 0) { var a = bot.decide(s, v); if (a) S.act(s, a); }
		S.step(s, dt, v, r2.cols, r2.cols.length, ghost > 0 ? 1 : 0);
		if (ghost > 0) ghost -= dt;
		if (s.hit) { botHits++; ghost = 1.2; var hc = r2.chunkAt(s.z); fails.push('C bot hit: seed ' + seed + ' at ' + (-s.z).toFixed(0) + ' m, chunk ' + (hc ? hc.id : '?') + ', ' + s.hit.o.kind); }
		for (i = 0; i < r2.chunks.length; i++) { cn = r2.chunks[i].coins; for (var j = 0; j < cn.length; j++) { c = cn[j]; if (c.alive && Math.abs(c.z - s.z) < 0.7 && Math.abs(c.x - s.x) < 0.8 && Math.abs(c.y - s.y - 0.6) < 1) c.alive = false; } }
		step++;
	}
	botDist += -s.z;
}
console.log('\nC. bot at 120 Hz: ' + Math.round(botDist) + ' m, hits: ' + botHits + ', coins collected: ' + botCoins + ' of ' + botCoinsAll);
console.log('\n' + (fails.length ? 'FAIL (' + fails.length + ')\n' + fails.slice(0, 30).join('\n') : 'PASS') + '  [' + ((Date.now() - t0) / 1000).toFixed(1) + ' s]');
process.exit(fails.length ? 1 : 0);
