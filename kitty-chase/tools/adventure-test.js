/* Checks the director in node:  node tools/adventure-test.js [runs]
   A. every challenge, at every speed and level: passable from all three lanes, and its solution replays at 60 and 120 Hz.
   B. whole adventures with children of different skill: nothing impossible gets through, no pattern repeats in a short window,
      difficulty moves gently, forks always resolve, and a bot plays the first ones through without a hit. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), dir = path.join(__dirname, '..');
globalThis.window = globalThis;
['js/core.js', 'js/engine/track.js', 'js/engine/director.js'].forEach((f) => vm.runInThisContext(fs.readFileSync(path.join(dir, f), 'utf8'), {filename: f}));
const KC = globalThis.KC, T = KC.Track, S = T.Sim, D = KC.Director, RUNS = +process.argv[2] || 60, fails = [], t0 = Date.now();
const solve = (ch, v) => { const s = new T.Solver(T.cloneCols(ch.cols, ch.z0, v), {v, z0: ch.z0, z1: ch.z1, origins: [0, 1, 2].map((l) => S.make(l, ch.z0)), pathOrigin: 1}); s.run(0); return s; };

console.log('A. ' + D.list.length + ' challenges, ' + new Set(D.list.map((c) => c.mech)).size + ' mechanics');
const weak = {};
let made = 0;
for (const c of D.list) {
	let line = c.id.padEnd(11) + c.realm.padEnd(8) + c.mech.padEnd(8);
	for (const v of [7, 9, 11, 13, 15, 17, 20]) {
		let ok = 0, n = 0;
		for (const lv of [0, 2, 4]) for (const seed of [1, 2, 3, 4]) {
			const b = new D.Builder(c.id, -100, v, 1000, KC.rand(seed * 77 + lv), lv ? 1.05 : 1.5);
			b.gap(2.2); c.fn(b, lv); const ch = b.end(1.3), s = solve(ch, v); n++; made++;
			if (s.mask !== 7 || !s.best) continue;
			ok++;
			for (const dt of [1 / 60, 1 / 120]) if (!T.replay(T.cloneCols(ch.cols, ch.z0, v), v, ch.z1, S.make(1, ch.z0), s.path(), dt)) fails.push('replay hit: ' + c.id + ' v' + v + ' lv' + lv + ' dt' + dt.toFixed(4));
		}
		line += (ok === n ? ' ok ' : ok + '/' + n).padStart(6);
		if (ok < n * 0.5) (weak[c.id] = weak[c.id] || []).push(v);
	}
	console.log(line);
}
console.log('seldom passable (the solver throws these away):', JSON.stringify(weak));

const use = {}, realms = {}, sigs = [];
let chunks = 0, rejects = 0, repeats = 0, spikes = 0, forks = 0, seqs = 0, rests = 0, botHits = 0, botM = 0, worst = 0, bossN = 0;
const byMech = {};
for (let r = 0; r < RUNS; r++) {
	const kid = r / RUNS, rng = KC.rand(r * 31 + 5), dirr = new D.Director({seed: r + 1, skill: 0.2 + 0.6 * kid, runNo: r + 1, mech: {}}), bot = r < Math.min(RUNS, 14);
	const run = new T.Run({seed: r + 1, director: dirr, onSpawn: (ch) => {
		chunks++; realms[ch.realm] = (realms[ch.realm] || 0) + 1; use[ch.id] = (use[ch.id] || 0) + 1; if (ch.boss) bossN++;
		if (ch.id === 'rest') rests++;
		if (ch.mech) { byMech[ch.mech] = (byMech[ch.mech] || 0) + 1; if (hist.slice(-5).includes(ch.id)) { repeats++; } hist.push(ch.id); }
		if (last && Math.abs(ch.v / last - 1) > 0.09) { spikes++; fails.push('speed jump ' + last + ' -> ' + ch.v + ' at ' + ch.id); }
		last = ch.v;
	}}), hist = []; let last = 0;
	const s = S.make(1, 0), B = new T.Bot(run), dt = 1 / 120; let step = 0, ghost = 0, cur = null, hurt = false;
	const END = -3200;
	while (s.z > END) {
		const c0 = performance.now(); run.update(s.z, dt, 0); worst = Math.max(worst, performance.now() - c0);
		const ch = run.chunkAt(s.z), v = ch ? ch.v : last || 9;
		if (ch !== cur) { if (cur && cur.mech) dirr.note(hurt || (!bot && rng() > 0.55 + kid * 0.5) ? 'hit' : 'clean', cur.mech); if (cur) seqs++; cur = ch; hurt = false; }
		if (dirr.fork && s.z <= dirr.fork.z) { forks++; dirr.take(s.lane === 2 ? 1 : 0, run); }
		if (!bot) { s.z -= 2; s.lane = (rng() * 3) | 0; continue; }
		if (step % 8 === 0) { const a = B.decide(s, v, 2.8); if (a) S.act(s, a); }
		const near = run.cols.filter((c) => c.z1 + c.off > s.z - 4 && c.z0 + c.off < s.z + 4);
		S.step(s, dt, v, near, near.length, ghost > 0 ? 1 : 0);
		if (ghost > 0) ghost -= dt;
		if (s.smash) s.smash.o.cols.forEach((c) => (c.dead = true));
		if (s.hit) { botHits++; hurt = true; ghost = 1.6; if (s.hit.pit) { s.vy = 12; s.ground = false; } fails.push('bot hit: run ' + r + ' at ' + (-s.z | 0) + ' m in ' + (ch && ch.id) + ' on ' + s.hit.o.kind + ' v' + v); }
		step++;
	}
	if (bot) botM += -s.z;
	rejects += run.rejects; sigs.push(dirr.log.slice(0, 12).join('>'));
}
console.log('\nB. ' + RUNS + ' adventures: ' + chunks + ' chunks, ' + seqs + ' played in sequence, ' + forks + ' forks, ' + bossN + ' boss phases');
console.log('   thrown away by the solver: ' + rejects + ' (' + (100 * rejects / (chunks + rejects)).toFixed(1) + '%), plain rests used instead: ' + rests);
console.log('   same challenge again within five: ' + repeats + '; different first-12 sequences: ' + new Set(sigs).size + ' of ' + RUNS + '; speed jumps: ' + spikes);
console.log('   chunks per world: ' + JSON.stringify(realms) + '\n   per mechanic: ' + JSON.stringify(byMech));
console.log('   never used: ' + (D.list.filter((c) => !use[c.id]).map((c) => c.id).join(', ') || 'none') + '; slowest generator step ' + worst.toFixed(1) + ' ms');
console.log('   bot: ' + Math.round(botM) + ' m, hits ' + botHits);
if (repeats) fails.push('repeats: ' + repeats);
console.log('\n' + (fails.length ? 'FAIL (' + fails.length + ')\n' + [...new Set(fails)].slice(0, 40).join('\n') : 'PASS') + '  [' + ((Date.now() - t0) / 1000).toFixed(1) + ' s]');
process.exit(fails.length ? 1 : 0);
