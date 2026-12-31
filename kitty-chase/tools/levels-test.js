/* Checks the adventure levels in node:  node tools/levels-test.js [whole levels per profile, default 40] [only profile 0..3]
   A. every challenge of every level at each profile's speed and difficulty: passable from all three lanes, and the solution replays at 60 and 120 Hz.
   B. whole levels: they end, every set piece comes, no pick repeats within five, prizes and switches are there, and a bot finishes without a hit. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), dir = path.join(__dirname, '..');
globalThis.window = globalThis;
['js/core.js', 'js/engine/track.js', 'js/engine/director.js', 'js/engine/levels.js'].forEach((f) => vm.runInThisContext(fs.readFileSync(path.join(dir, f), 'utf8'), {filename: f}));
const KC = globalThis.KC, T = KC.Track, S = T.Sim, D = KC.Director, V = KC.Levels, RUNS = +process.argv[2] || 40, ONLY = process.argv[3] === undefined ? -1 : +process.argv[3], fails = [], t0 = Date.now();
const solve = (ch, v) => { const s = new T.Solver(T.cloneCols(ch.cols, ch.z0, v), {v, z0: ch.z0, z1: ch.z1, origins: [0, 1, 2].map((l) => S.make(l, ch.z0)), pathOrigin: 1}); s.run(0); return s; };
const own = D.list.filter((c) => V.byId[c.realm]);
console.log('A. ' + own.length + ' level challenges, ' + new Set(own.map((c) => c.mech)).size + ' mechanics; ' + D.list.length + ' challenges in the whole game');
let made = 0;
for (const c of own) {
	let line = c.id.padEnd(13) + c.mech.padEnd(9);
	V.PROFILES.forEach((p, pi) => {
		if (ONLY >= 0 && pi !== ONLY) return;
		let ok = 0, n = 0, replayed = true;
		for (const lv of [p.lo, (p.lo + p.hi) / 2, p.hi]) for (let seed = 1; seed <= 12; seed++) {
			const d = new V.Director({level: c.realm, profile: pi, seed, runNo: 1, mech: {[c.mech]: {ok: seed % 3, bad: 0}}}); d.level = () => lv;
			const v = Math.round(p.v * (1 + 0.03 * (seed % 4)) * 20) / 20, ch = d.spec(c).make(-100, v, 1000, KC.rand(seed * 77 + pi)), s = solve(ch, v); n++; made++;
			if (s.mask !== 7 || !s.best) continue;
			ok++;
			for (const dt of [1 / 60, 1 / 120]) if (!T.replay(T.cloneCols(ch.cols, ch.z0, v), v, ch.z1, S.make(1, ch.z0), s.path(), dt)) { replayed = false; fails.push('replay hit: ' + c.id + ' ' + p.id + ' lv' + lv); }
		}
		line += (ok === n ? 'ok' : ok + '/' + n).padStart(7) + (replayed ? '' : '!');
		if (ok < n * 0.7) fails.push('often impossible: ' + c.id + ' for ' + p.id + ' ' + ok + '/' + n);
	});
	console.log(line);
}
// every prize and every button can really be had: search for a run without a hit that takes it
function reach(ch, v, got) {
	const cols = T.cloneCols(ch.cols, ch.z0, v), key = (s, w) => [s.lane, s.prev, s.lt < 0.3 ? Math.round(s.lt * 15) : 9, Math.round(s.y * 6), Math.round(s.vy * 1.5), +s.ground, Math.round(Math.max(0, s.slide) * 10), s.sw, s.lvl, w].join();
	let live = [0, 1, 2].map((l) => [S.make(l, ch.z0), 0]);
	for (let step = 0; live.length; step++) {
		const next = new Map();
		for (const [s0, w0] of live) for (const a of ['', 'L', 'R', 'J', 'S']) {
			const s = S.copy(s0); let w = w0, ok = true; if (a) S.act(s, a);
			for (let q = 1; q <= 4 && ok; q++) {
				const near = cols.filter((c) => { T.setOff(c, step / 15 + q / 60, s.z); return c.z1 + c.off > s.z - 3 && c.z0 + c.off < s.z + 3; });
				S.step(s, 1 / 60, v, near, near.length, 0); if (s.hit) ok = false; else if (!w && got(s)) w = 1;
			}
			if (!ok) continue;
			if (s.z <= ch.z1) { if (w) return true; continue; }
			next.set(key(s, w), [s, w]);
		}
		live = [...next.values()]; if (live.length > 900) live = live.filter((x, i) => x[1] || i % 2);
	}
	return false;
}
let wanted = 0;
for (const c of own) V.PROFILES.forEach((p, pi) => {
	if (ONLY >= 0 && pi !== ONLY) return;
	for (let seed = 1; seed <= 4; seed++) {
		const d = new V.Director({level: c.realm, profile: pi, seed, runNo: 1, mech: {}}); d.level = () => (seed % 2 ? p.lo : p.hi);
		const ch = d.spec(c).make(-100, p.v, 1000, KC.rand(seed * 77 + pi)), want = [];
		for (const q of ch.quest || []) if (q.kind === 'gold') want.push(['prize', (s) => Math.abs(q.z - s.z) < 1 && Math.abs(q.x - s.x) < 1.05 && Math.abs(q.y - s.y - 0.7) < 1.6]);
		for (const o of ch.obs) if (/^(pad|gong|valve)$/.test(o.kind)) want.push(['button', (s) => s.ev === 'switch' && s.sw === o.id]);
		for (const [n, f] of want) { wanted++; if (!reach(ch, p.v, f)) fails.push(n + ' out of reach: ' + c.id + ' ' + p.id + ' seed ' + seed); }
	}
});
console.log('   prizes and buttons looked for: ' + wanted + ', out of reach: ' + fails.filter((f) => / out of reach/.test(f)).length);
let seqs = 0, rejects = 0, hits = 0, bots = 0, len = [], worst = 0; const use = {}, orders = new Set(), hitIn = {};
for (const L of V.list) for (let pi = 0; pi < 4; pi++) if (ONLY < 0 || pi === ONLY) for (let r = 0; r < RUNS; r++) {
	const dirr = new V.Director({level: L.id, profile: pi, seed: r * 4 + pi + 1, runNo: r + 1, mech: {}}), ids = [], bot = r < 6; let gold = 0, sw = 0, act = 0, fin = null;
	const run = new T.Run({seed: r * 4 + pi + 1, director: dirr, power: false, surprises: false, onSpawn: (ch) => { ids.push(ch.id); seqs++; use[ch.id] = (use[ch.id] || 0) + 1; for (const q of ch.quest || []) if (q.kind === 'gold') gold++; if (ch.obs.some((o) => /pad|gong|valve|look/.test(o.kind))) sw++; const f = (ch.marks || []).find((m) => m.id === 'finish'); if (f) fin = f.z; }});
	const s = S.make(1, 0), B = new T.Bot(run), dt = 1 / 120; let step = 0, ghost = 0, acts = new Set();
	while ((fin === null || s.z > fin) && s.z > -6000) {
		const c0 = performance.now(); run.update(s.z, dt, 0); worst = Math.max(worst, performance.now() - c0);
		const ch = run.chunkAt(s.z), v = ch ? ch.v : 8; if (ch && ch.act !== undefined && ch.act !== act) { act = dirr.actI = ch.act; }
		if (!bot) { s.z -= 3; continue; }
		if (step % 8 === 0) { const a = B.decide(s, v, 2.6); if (a) S.act(s, a); }
		const near = run.cols.filter((c) => c.z1 + c.off > s.z - 4 && c.z0 + c.off < s.z + 4);
		S.step(s, dt, v, near, near.length, ghost > 0 ? 1 : 0); if (ghost > 0) ghost -= dt;
		if (s.smash) s.smash.o.cols.forEach((c) => (c.dead = true));
		if (s.hit) { hits++; hitIn[ch && ch.id] = (hitIn[ch && ch.id] || 0) + 1; ghost = 1.6; if (s.hit.pit) { s.vy = 12; s.ground = false; } fails.push('bot hit: ' + L.id + ' ' + pi + ' run ' + r + ' in ' + (ch && ch.id) + ' on ' + s.hit.o.kind); }
		step++;
	}
	if (fin === null) fails.push('no finish: ' + L.id + ' ' + pi + ' ' + r); else len.push(-fin);
	if (bot) bots++;
	const picks = ids.filter((x) => D.byId[x]); picks.forEach((x, i) => { if (picks.slice(Math.max(0, i - 5), i).includes(x)) fails.push('repeat of ' + x); });
	for (const a of L.acts) for (const x of a) if (x !== 'pick' && x !== 'breath' && !ids.includes(x)) fails.push('set piece missing: ' + x + ' (' + V.PROFILES[pi].id + ')');
	if (gold !== 3) fails.push('prizes: ' + gold); if (sw < L.tricks) fails.push('too few switches: ' + sw);
	orders.add(picks.join('>')); rejects += run.rejects;
}
len.sort((a, b) => a - b);
console.log('\nB. ' + (RUNS * (ONLY < 0 ? 4 : 1) * V.list.length) + ' whole levels, ' + (seqs + made) + ' challenge sequences checked (' + made + ' alone, ' + seqs + ' in levels); different orders ' + orders.size);
console.log('   thrown away by the solver: ' + rejects + '; level length ' + Math.round(len[0]) + '..' + Math.round(len[len.length - 1]) + ' m; slowest generator step ' + worst.toFixed(0) + ' ms');
console.log('   never used: ' + (own.filter((c) => !use[c.id]).map((c) => c.id).join(', ') || 'none') + '; bot: ' + bots + ' levels, hits ' + hits + ' ' + JSON.stringify(hitIn));
console.log('\n' + (fails.length ? 'FAIL (' + fails.length + ')\n' + [...new Set(fails)].slice(0, 40).join('\n') : 'PASS') + '  [' + ((Date.now() - t0) / 1000).toFixed(1) + ' s]');
process.exit(fails.length ? 1 : 0);
