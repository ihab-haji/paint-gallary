/* Kitty Chase — obstacles: puts the street's models (assets3d/street.js, authored in tools/blender/kit/street.py) where the track says.
   Visual language: red/white stripes = in the way; sunflower yellow with white arrows = a safe way (ramps, the bus's roof, the truck's bed)
   and, pointing down, "slide under". Every model stands on the centre of its collider, fronts face +z (toward the runner). */
(function () {
	'use strict';
	var KC = window.KC, THREE = window.THREE;
	var O = KC.Obstacles = {};
	// kind -> models to choose from (by the obstacle's variant)
	var MODEL = {
		barrier: ['barrier'], bar: ['bar'], crates: ['pile_a', 'pile_b'], stall: ['stall'], roll: ['barrel'], gull: ['gull'], swing: ['swing'], draw: ['drawlip'],
		van: ['van', 'van_lug'], bus: ['bus'], truck: ['truck'], rampBus: ['ramp_bus'], rampTruck: ['ramp_truck']
	};
	// [body, second colour]
	var CREAM = 0xfff1d6, TINT = {
		van: [[0xf4553f, CREAM], [0xffb81f, CREAM], [0x3fa4e0, CREAM], [0xfff1d6, 0xf4553f], [0x4fc08d, CREAM], [0xa582e0, CREAM]],
		bus: [[0x14968e, CREAM], [0xf0493c, CREAM], [0x2472b0, CREAM], [0xffa31a, CREAM], [0x3d9a56, CREAM], [0x8455b8, CREAM]],
		truck: [[0x2472b0, CREAM], [0xf4553f, CREAM], [0x3d9a56, CREAM], [0xffb81f, CREAM], [0x14968e, CREAM], [0xfff1d6, 0x2472b0]]
	};
	var live = [], pool = {};   // live: {o, id, key}; pool: rows of the town's batches waiting to be used again, by model and colour
	var m4 = new THREE.Matrix4(), v3 = new THREE.Vector3(), Y1 = new THREE.Vector3(0, 1, 0), X1 = new THREE.Vector3(1, 0, 0), s1 = new THREE.Vector3(),
		q0 = new THREE.Quaternion(), qPi = new THREE.Quaternion().setFromAxisAngle(Y1, Math.PI), qr = new THREE.Quaternion();

	O.init = function () {};
	// pz: where the runner is drawn. Everything that moves is a function of it (see Track.Run.update), so nothing ever jitters against him:
	// oncoming vehicles, rolling barrels and gulls drive toward him; "shift" obstacles slide or swing in from the next lane; the drawbridge lip rises.
	function place(o, pz) {
		var T = KC.Track, v = o.ch.v, off = o.vz && o.act ? Math.max(0, o.vz * (o.zAct - pz) / v) : 0, x = o.x, y = 0, z = o.z + off - o.len / 2, q = q0, p;
		s1.set(1, 1, 1);
		if (o.shift) { p = KC.clamp((o.z + v * T.SHIFT_START - pz) / (v * (T.SHIFT_START - T.SHIFT_END)), 0, 1); x += o.shift * (o.kind === 'swing' ? Math.cos(p * 7.85) * (1 - p) : 1 - p * p * (3 - 2 * p)); }
		if (o.kind === 'draw') s1.y = 0.1 + 0.9 * KC.smooth(KC.clamp((o.z + 36 - pz) / 14, 0, 1));
		else if (o.kind === 'roll') { y = 0.4; q = qr.setFromAxisAngle(X1, off / 0.4); }
		else if (o.kind === 'gull') y = Math.sin(off * 0.9) * 0.07;
		else if (TINT[o.kind] && !o.vz) q = qPi;   // parked, or driving the runner's way: he sees its back
		return m4.compose(v3.set(x, y, z), q, s1);
	}
	O.spawn = function (ch) {
		var i, o, names, name, t, key, id;
		for (i = 0; i < ch.obs.length; i++) {
			o = ch.obs[i]; names = MODEL[o.kind];
			if (!names) continue;
			name = names[o.variant % names.length]; t = TINT[o.kind]; key = name + (t ? o.tint % t.length : ''); t = t ? t[o.tint % t.length] : [];
			place(o, Infinity);
			if (pool[key] && pool[key].length) { id = pool[key].pop(); KC.Town.move(id, m4); KC.Town.show(id, true); }
			else id = KC.Town.add(name, m4, t[0], t[1]);
			live.push({o: o, id: id, key: key});
		}
	};
	function release(l) { KC.Town.show(l.id, false); (pool[l.key] = pool[l.key] || []).push(l.id); }
	O.despawn = function (ch) { live = live.filter(function (l) { if (l.o.ch !== ch) return true; release(l); return false; }); };
	O.reset = function () { live.forEach(release); live = []; };
	// knocks a small obstacle away (boost, or the first bump): it and its colliders are gone
	O.smash = function (o) {
		if (o.hid) return;
		o.hid = true;
		for (var i = 0; i < o.cols.length; i++) o.cols[i].dead = true;
		live.forEach(function (l) { if (l.o === o) KC.Town.show(l.id, false); });
	};
	O.update = function (pz) {
		for (var i = 0, l; i < live.length; i++) { l = live[i]; if (!l.o.hid && (l.o.act || l.o.shift || l.o.kind === 'draw')) KC.Town.move(l.id, place(l.o, pz)); }
	};
	O.dispose = function () { O.reset(); for (var k in pool) pool[k].forEach(KC.Town.remove); pool = {}; };
})();
