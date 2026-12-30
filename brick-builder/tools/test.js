/* Brick Builder: the building rules, checked without a browser.   Run:  node brick-builder/tools/test.js
   Covers what must never go wrong quietly: every model and puzzle can really be built (whole studs, on the plate, nothing floating,
   nothing inside anything else), turned bricks cover the right studs, the tray's "not this one" bricks are never secretly right,
   every word exists in both languages, and whatever is found in the browser's storage (old, damaged, nonsense) is made safe. */
const assert = require('node:assert/strict');
const path = require('node:path');

globalThis.window = globalThis;
window.THREE = {}; // the rules never draw anything
['words.js', 'js/bricks.js', 'js/models.js'].forEach((f) => require(path.join(__dirname, '..', f)));
const BB = window.BB;
const UI = window.BB_WORDS.UI;
let n = 0;
const check = (name, fn) => {
	fn();
	n++;
	console.log('ok  ' + name);
};
const brick = (o) => ({k: 'b', w: 2, d: 2, h: 3, c: 'red', x: 0, y: 0, z: 0, rot: 0, ...o});

check('every model can be built: ' + BB.MODELS.map((m) => m.id).join(', '), () => {
	assert.ok(BB.MODELS.length >= 13);
	BB.MODELS.forEach((m) => assert.deepEqual(BB.checkModel(m), [], m.id));
});

check('every puzzle can be built, with its ready-made part (' + BB.PUZZLES.length + ')', () => {
	assert.ok(BB.PUZZLES.length >= 12);
	BB.PUZZLES.forEach((p) => {
		assert.deepEqual(BB.checkModel(p), [], p.id);
		assert.ok(p.pre.length && p.parts.length, p.id + ' has something given and something to add');
		assert.ok([1, 2, 3].includes(p.level) && ['color', 'shape', 'mix'].includes(p.decoy), p.id);
	});
});

check('ids are unique and every model names its toy and its colour', () => {
	const ids = [...BB.MODELS, ...BB.PUZZLES].map((m) => m.id);
	assert.equal(new Set(ids).size, ids.length);
	BB.MODELS.forEach((m) => assert.ok(m.alive && BB.COLORS[m.color] && Number.isFinite(m.yaw), m.id));
});

check('the checker refuses what cannot be built', () => {
	const bad = (parts, word) => assert.ok(BB.checkModel({id: 't', parts}).some((e) => e.includes(word)), word + ': ' + JSON.stringify(BB.checkModel({id: 't', parts})));
	bad([brick(), brick({y: 6})], 'floats'); // a gap under the second brick
	bad([brick(), brick({x: 1})], 'inside another part'); // two bricks in the same studs
	bad([brick(), brick({x: 4})], 'off the plate'); // 10 studs wide: x runs -5..4, a 2-wide brick at 4 hangs over
	bad([brick(), brick({x: 0.5, y: 3})], 'stud'); // half a stud
	assert.deepEqual(BB.checkModel({id: 't', parts: [brick(), brick({y: 3})]}), []); // stacked: fine
	assert.deepEqual(BB.checkModel({id: 't', parts: [brick(), brick({x: 1, y: 3})]}), []); // half over the edge of the one below: still held
});

check('a turned brick covers the turned studs', () => {
	assert.deepEqual(BB.foot(brick({d: 4})), {w: 2, d: 4});
	assert.deepEqual(BB.foot(brick({d: 4, rot: 1})), {w: 4, d: 2});
	assert.deepEqual(BB.foot(brick({d: 4, rot: 2})), {w: 2, d: 4});
	assert.deepEqual(BB.foot(brick({d: 4, rot: 3})), {w: 4, d: 2});
	assert.equal(BB.cells(brick({d: 4, rot: 1})).length, 8);
	assert.deepEqual(BB.cells(brick({d: 4, rot: 1})).at(-1), [3, 1]);
	assert.deepEqual(BB.cells(brick({x: -5, z: -5})), [[-5, -5], [-5, -4], [-4, -5], [-4, -4]]);
});

check('heights: brick 3 plates, plate 1, slope 3, wheel 5, cone 6', () => {
	assert.equal(BB.plates(brick()), 3);
	assert.equal(BB.plates(brick({h: 1})), 1);
	assert.equal(BB.plates({k: 's', w: 2}), 3);
	assert.equal(BB.plates({k: 'wheel'}), 5);
	assert.equal(BB.plates({k: 'cone'}), 6);
});

check('the tray\'s other bricks are never the right one', () => {
	// "right" the way the game decides it (play.js isRight): the same kind, colour and size
	const right = (a, p) => a.k === p.k && a.c === p.c && (a.w || 1) === (p.w || 1) && (a.d || 1) === (p.d || 1) && (a.h || 3) === (p.h || 3);
	[...BB.MODELS, ...BB.PUZZLES].forEach((m) => m.parts.forEach((p) => ['color', 'shape', 'mix'].forEach((mode) => {
		for (let round = 0; round < 8; round++) {
			const ds = BB.decoys(p, 3, mode);
			assert.equal(ds.length, 3);
			ds.forEach((d) => assert.ok(!right(d, p) && !d.hang && BB.COLORS[d.c], m.id + ' ' + mode + ': ' + JSON.stringify(d)));
			assert.equal(new Set(ds.map((d) => [d.k, d.c, d.w, d.d, d.h].join())).size, 3, m.id + ': three different bricks');
		}
	})));
});

check('every word is there in Arabic and in English', () => {
	assert.deepEqual(Object.keys(UI.ar).sort(), Object.keys(UI.en).sort());
	const need = [...BB.MODELS.map((m) => m.id), 'm_build', 'm_adv', 'm_puzzle', 'm_free', 'm_world', 'kid_laith', 'kid_faris', 'lv_little', 'lv_creative', 'lv_master',
		...['horn', 'toot', 'siren', 'quack', 'roar', 'dance', 'loop', 'jump', 'launch', 'tune', 'night', 'shake'].map((a) => 'act_' + a)];
	need.forEach((k) => assert.ok(UI.ar[k] && UI.en[k], 'missing word: ' + k));
});

check('saved progress: a first visit, old saves, damaged saves', () => {
	const fresh = BB.cleanSave(null, null, null);
	assert.deepEqual(fresh, {v: 2, built: {}, puzzles: {}, adv: {}, level: 'creative', creations: [], world: {}});
	// the old version's two records are carried over
	const old = BB.cleanSave(null, {built: {car: 2, duck: 1}}, [brick(), {k: 'nope'}]);
	assert.deepEqual(old.built, {car: 2, duck: 1});
	assert.equal(old.creations.length, 1);
	assert.equal(old.creations[0].list.length, 1); // the unknown part is dropped, the good one kept
	// once there is a new record the old free build is not brought back again
	assert.equal(BB.cleanSave({v: 2}, {}, [brick()]).creations.length, 0);
	// nonsense of every kind falls back, and never throws
	['text', 7, [], true, {built: 'x', puzzles: 3, adv: [], world: {car: {x: 'a'}, duck: null}, level: 'wizard', creations: [{id: 1, list: 'no'}, null, {list: [null, 5, brick({c: 'nocolour'}), brick({y: -3}), brick({y: 3.5})]}]}]
		.forEach((junk) => assert.deepEqual(BB.cleanSave(junk, junk, junk), fresh));
	// good values survive
	const good = BB.cleanSave({v: 2, built: {car: 3.9, bad: -1}, puzzles: {p_row: true}, adv: {truck: true}, level: 'little', world: {car: {x: 3, z: -4}}, creations: [{id: 'c1', list: [brick()]}]}, null, null);
	assert.deepEqual(good.built, {car: 3});
	assert.equal(good.level, 'little');
	assert.deepEqual(good.world, {car: {x: 3, z: -4}});
	assert.ok(good.puzzles.p_row && good.adv.truck && good.creations[0].id === 'c1');
	// no more than a shelf-full of free builds is kept
	assert.equal(BB.cleanSave({creations: Array.from({length: 40}, (_, i) => ({id: 'c' + i, list: [brick()]}))}, null, null).creations.length, 12);
});

console.log('\n' + n + ' groups of checks passed');
