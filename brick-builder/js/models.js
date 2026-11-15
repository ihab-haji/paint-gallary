/* Brick Builder: the models, step by step (one part per step, bottom to top, like a real instruction booklet).
   A part: k (b brick/plate, s slope, r round, cone, wheel), w x d studs, h plates (3 = brick), c colour,
   x, z = the stud cell of its back-left corner on the baseplate (0,0 = the centre), y = plates above the baseplate,
   rot = quarter turns (slopes fall toward +z at 0, -x at 1, -z at 2, +x at 3).
   Wheels are placed by their centre (x, z) and side (+1 / -1 = which way the hub faces).
   alive: what the finished model does (it comes alive when the last brick clicks in). */
(function () {
	'use strict';
	const BB = (window.BB = window.BB || {});
	const b = (w, d, x, y, z, c, more = {}) => ({k: 'b', w, d, x, y, z, c, h: 3, ...more});

	BB.MODELS = [
		{
			id: 'tower',
			color: 'red',
			yaw: -0.55,
			alive: 'wiggle',
			parts: [
				b(4, 2, -2, 0, -1, 'red'),
				b(2, 4, -1, 3, -2, 'orange'),
				b(4, 2, -2, 6, -1, 'yellow'),
				b(2, 4, -1, 9, -2, 'green'),
				b(4, 2, -2, 12, -1, 'blue'),
				b(2, 4, -1, 15, -2, 'purple')
			]
		},
		{
			id: 'duck',
			color: 'yellow',
			yaw: -0.75,
			alive: 'waddle',
			parts: [
				b(4, 2, -2, 0, -1, 'yellow'),
				b(4, 2, -3, 3, -1, 'yellow'),
				b(2, 2, 1, 3, -1, 'yellow'),
				b(1, 2, -3, 6, -1, 'yellow'),
				b(2, 2, 1, 6, -1, 'yellow'),
				b(1, 2, 3, 7, -1, 'orange', {h: 1}),
				{k: 'r', x: 2, y: 9, z: -1, c: 'black', h: 1},
				{k: 'r', x: 2, y: 9, z: 0, c: 'black', h: 1}
			]
		},
		{
			id: 'car',
			color: 'azure',
			yaw: -0.6,
			alive: 'drive',
			parts: [
				{k: 'wheel', x: -2, z: 1.38, side: 1, y: 0, c: 'grey'},
				{k: 'wheel', x: 2, z: 1.38, side: 1, y: 0, c: 'grey'},
				{k: 'wheel', x: -2, z: -1.38, side: -1, y: 0, c: 'grey'},
				{k: 'wheel', x: 2, z: -1.38, side: -1, y: 0, c: 'grey'},
				b(6, 2, -3, 2, -1, 'black', {h: 1}),
				b(6, 2, -3, 3, -1, 'red'),
				b(2, 2, -1, 6, -1, 'glass'),
				{k: 's', w: 2, rot: 3, x: 1, y: 6, z: -1, c: 'red'},
				b(1, 2, -3, 6, -1, 'black'),
				b(2, 2, -1, 9, -1, 'red', {h: 1})
			]
		},
		{
			id: 'rocket',
			color: 'blue',
			yaw: -0.4,
			alive: 'launch',
			parts: [
				b(4, 4, -2, 0, -2, 'grey', {h: 1}),
				b(2, 2, -1, 1, -1, 'white'),
				b(1, 2, -2, 1, -1, 'red'),
				b(1, 2, 1, 1, -1, 'red'),
				b(2, 2, -1, 4, -1, 'white'),
				b(2, 2, -1, 7, -1, 'azure'),
				b(2, 2, -1, 10, -1, 'white'),
				{k: 'cone', x: -1, y: 13, z: -1, c: 'red'}
			]
		},
		{
			id: 'house',
			color: 'green',
			yaw: -0.5,
			alive: 'lights',
			parts: [
				b(6, 2, -3, 0, -2, 'white'),
				b(2, 2, -3, 0, 0, 'white'),
				b(2, 2, -1, 0, 0, 'brown'),
				b(2, 2, 1, 0, 0, 'white'),
				b(6, 2, -3, 3, -2, 'white'),
				b(2, 2, -3, 3, 0, 'glass'),
				b(2, 2, -1, 3, 0, 'brown'),
				b(2, 2, 1, 3, 0, 'glass'),
				b(6, 2, -3, 6, -2, 'white'),
				b(6, 2, -3, 6, 0, 'white'),
				{k: 's', w: 6, rot: 2, x: -3, y: 9, z: -2, c: 'red'},
				{k: 's', w: 6, rot: 0, x: -3, y: 9, z: 0, c: 'red'},
				b(1, 1, 1, 12, -1, 'grey')
			]
		}
	];

	// where a part sits (its footprint centre, bottom) in the baseplate's own space
	BB.place = function (p, baseTop) {
		if (p.k === 'wheel') return {x: p.x, y: baseTop + p.y * BB.PLATE, z: p.z};
		const f = BB.foot(p);

		return {x: p.x + f.w / 2, y: baseTop + p.y * BB.PLATE, z: p.z + f.d / 2};
	};

	// the same shape in another colour / another shape in the same colour: the tray's "not this one" bricks
	BB.decoys = function (p, n = 2) {
		const out = [];
		const colors = BB.FUN.filter((c) => c !== p.c && c !== 'white');
		const shapes = [
			{k: 'b', w: 2, d: 2, h: 3},
			{k: 'b', w: 1, d: 2, h: 3},
			{k: 'b', w: 2, d: 4, h: 3},
			{k: 'b', w: 1, d: 4, h: 3},
			{k: 'r', h: 3},
			{k: 's', w: 2}
		];
		const same = (a) => a.k === p.k && (a.w || 1) === (p.w || 1) && (a.d || 1) === (p.d || 1) && (a.h || 3) === (p.h || 3);
		while (out.length < n) {
			let d;
			if (out.length === 0 || p.k === 'wheel' || p.k === 'cone') d = {...p, c: colors[Math.floor(Math.random() * colors.length)]};
			else d = {...shapes[Math.floor(Math.random() * shapes.length)], c: p.c === 'glass' ? 'azure' : p.c, rot: 0};
			if (d.k === 'wheel') d = {k: 'b', w: 2, d: 2, h: 3, c: colors[out.length]};
			if (same(d) && d.c === p.c) continue;
			if (out.some((o) => o.k === d.k && o.c === d.c && o.w === d.w && o.d === d.d)) continue;
			out.push(d);
		}

		return out;
	};
})();
