/* Brick Builder: the models, step by step (one part per step, bottom to top, like a real instruction booklet).
   A part: k (b brick/plate, s slope, r round, cone, wheel), w x d studs, h plates (3 = brick), c colour,
   x, z = the stud cell of its back-left corner on the baseplate (0,0 = the centre), y = plates above the baseplate,
   rot = quarter turns (slopes fall toward +z at 0, -x at 1, -z at 2, +x at 3).
   Wheels are placed by their centre (x, z) and side (+1 / -1 = which way the hub faces); the chassis plate they carry has hang: true.
   Things that move face +x (the front of the car, the duck's beak).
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
				b(3, 2, 1, 6, -1, 'orange', {h: 1}),
				b(2, 2, 1, 7, -1, 'yellow'),
				{k: 'r', x: 2, y: 10, z: -1, c: 'black', h: 1},
				{k: 'r', x: 2, y: 10, z: 0, c: 'black', h: 1}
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
				b(6, 2, -3, 2, -1, 'black', {h: 1, hang: true}),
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
		},
		{
			id: 'robot',
			color: 'orange',
			yaw: -0.3,
			alive: 'walk',
			cat: 'robot',
			parts: [
				b(3, 1, -1, 0, -2, 'dark', {h: 1}),
				b(3, 1, -1, 0, 1, 'dark', {h: 1}),
				b(2, 1, -1, 1, -2, 'azure'),
				b(2, 1, -1, 1, 1, 'azure'),
				b(2, 6, -1, 4, -3, 'dark', {h: 1}),
				b(2, 4, -1, 5, -2, 'azure'),
				b(2, 4, -1, 8, -2, 'azure'),
				b(2, 1, -1, 5, -3, 'orange', {h: 5, swing: 1}),
				b(2, 1, -1, 5, 2, 'orange', {h: 5, swing: -1}),
				b(2, 2, -1, 11, -1, 'dark', {h: 1}),
				b(3, 4, -1, 12, -2, 'white', {h: 1}),
				b(2, 4, -1, 13, -2, 'white'),
				{k: 'r', x: 1, y: 13, z: -2, c: 'black', h: 2},
				{k: 'r', x: 1, y: 13, z: 1, c: 'black', h: 2},
				b(2, 2, -1, 16, -1, 'orange', {h: 1}),
				{k: 'r', x: 0, y: 17, z: 0, c: 'orange', h: 3}
			]
		},
		{
			id: 'train',
			color: 'blue',
			yaw: -0.5,
			alive: 'ride',
			cat: 'vehicle',
			parts: [
				{k: 'wheel', x: -3, z: 1.38, side: 1, y: 0, c: 'red'},
				{k: 'wheel', x: 0, z: 1.38, side: 1, y: 0, c: 'red'},
				{k: 'wheel', x: 3, z: 1.38, side: 1, y: 0, c: 'red'},
				{k: 'wheel', x: -3, z: -1.38, side: -1, y: 0, c: 'red'},
				{k: 'wheel', x: 0, z: -1.38, side: -1, y: 0, c: 'red'},
				{k: 'wheel', x: 3, z: -1.38, side: -1, y: 0, c: 'red'},
				b(8, 2, -4, 2, -1, 'black', {h: 1, hang: true}),
				b(8, 2, -4, 3, -1, 'blue'),
				{k: 'r', w: 2, x: 0, y: 6, z: -1, c: 'blue', h: 3},
				{k: 'r', w: 2, x: 2, y: 6, z: -1, c: 'blue', h: 3},
				b(3, 2, -4, 6, -1, 'glass'),
				b(3, 2, -4, 9, -1, 'blue', {h: 1}),
				b(4, 2, -4, 10, -1, 'red', {h: 1}),
				{k: 'r', w: 2, x: 2, y: 9, z: -1, c: 'yellow', h: 1},
				{k: 'r', x: 2, y: 10, z: 0, c: 'black', h: 4}
			]
		},
		{
			id: 'dino',
			color: 'lime',
			yaw: -0.6,
			alive: 'walk',
			cat: 'animal',
			parts: [
				b(2, 2, -3, 0, -1, 'green'),
				b(2, 2, 1, 0, -1, 'green'),
				b(8, 2, -5, 3, -1, 'lime', {h: 1}),
				b(6, 2, -3, 4, -1, 'green'),
				{k: 's', w: 2, rot: 1, x: -5, y: 4, z: -1, c: 'green'},
				{k: 's', w: 2, rot: 1, x: -3, y: 7, z: -1, c: 'orange'},
				{k: 's', w: 2, rot: 1, x: -1, y: 7, z: -1, c: 'orange'},
				b(2, 2, 1, 7, -1, 'green'),
				b(2, 2, 1, 10, -1, 'green'),
				b(4, 2, 1, 13, -1, 'green'),
				{k: 'r', x: 2, y: 16, z: -1, c: 'black', h: 1},
				{k: 'r', x: 2, y: 16, z: 0, c: 'black', h: 1}
			]
		},
		{
			id: 'boat',
			color: 'teal',
			yaw: -0.55,
			alive: 'sail',
			cat: 'vehicle',
			parts: [
				b(6, 4, -3, 0, -2, 'red'),
				{k: 's', w: 4, rot: 1, x: -5, y: 0, z: -2, c: 'red'},
				{k: 's', w: 4, rot: 3, x: 3, y: 0, z: -2, c: 'red'},
				b(8, 4, -4, 3, -2, 'white', {h: 1}),
				b(2, 2, -3, 4, -1, 'white'),
				b(2, 2, -1, 4, -1, 'glass'),
				b(4, 2, -3, 7, -1, 'red', {h: 1}),
				{k: 'r', w: 2, x: -3, y: 8, z: -1, c: 'yellow', h: 3},
				{k: 'r', w: 2, x: -3, y: 11, z: -1, c: 'black', h: 1},
				{k: 'r', x: 3, y: 4, z: 0, c: 'black', h: 6},
				b(2, 1, 2, 10, 0, 'yellow', {h: 2})
			]
		},
		{
			id: 'plane',
			color: 'yellow',
			yaw: -0.4,
			alive: 'fly',
			cat: 'vehicle',
			parts: [
				{k: 'wheel', x: 1, z: 1.38, side: 1, y: 0, c: 'grey'},
				{k: 'wheel', x: 1, z: -1.38, side: -1, y: 0, c: 'grey'},
				b(1, 2, -3, 0, -1, 'black', {h: 2}),
				b(8, 2, -3, 2, -1, 'yellow', {h: 1, hang: true}),
				b(8, 2, -4, 3, -1, 'yellow'),
				b(3, 10, -2, 6, -5, 'red', {h: 1}),
				b(3, 2, 1, 6, -1, 'yellow', {h: 1}),
				{k: 's', w: 2, rot: 1, x: -2, y: 7, z: -1, c: 'yellow'},
				{k: 's', w: 2, rot: 3, x: 0, y: 7, z: -1, c: 'glass'},
				b(2, 6, -4, 6, -3, 'red', {h: 1}),
				{k: 's', w: 2, rot: 3, x: -4, y: 7, z: -1, c: 'red'},
				b(1, 2, 4, 3, -1, 'black', {h: 1}),
				b(1, 4, 4, 4, -2, 'black', {h: 1, prop: 'x'})
			]
		},
		{
			id: 'truck',
			color: 'red',
			yaw: -0.55,
			alive: 'drive',
			cat: 'vehicle',
			parts: [
				{k: 'wheel', x: -3, z: 1.38, side: 1, y: 0, c: 'grey'},
				{k: 'wheel', x: 2, z: 1.38, side: 1, y: 0, c: 'grey'},
				{k: 'wheel', x: -3, z: -1.38, side: -1, y: 0, c: 'grey'},
				{k: 'wheel', x: 2, z: -1.38, side: -1, y: 0, c: 'grey'},
				b(8, 2, -4, 2, -1, 'black', {h: 1, hang: true}),
				b(8, 2, -4, 3, -1, 'red'),
				b(8, 4, -4, 6, -2, 'white', {h: 1}),
				b(5, 4, -4, 7, -2, 'red'),
				b(1, 4, 1, 7, -2, 'red'),
				b(2, 4, 2, 7, -2, 'glass'),
				b(3, 4, 1, 10, -2, 'red', {h: 1}),
				b(1, 4, -4, 10, -2, 'grey', {h: 1}),
				b(1, 4, -2, 10, -2, 'grey', {h: 1}),
				b(1, 4, 0, 10, -2, 'grey', {h: 1}),
				b(8, 1, -5, 11, -2, 'grey', {h: 1}),
				b(8, 1, -5, 11, 1, 'grey', {h: 1}),
				{k: 'r', x: 3, y: 11, z: -1, c: 'azure', h: 2},
				{k: 'r', x: 3, y: 11, z: 0, c: 'azure', h: 2}
			]
		},
		{
			id: 'tree',
			color: 'green',
			yaw: -0.5,
			alive: 'grow',
			cat: 'nature',
			parts: [
				{k: 'r', w: 2, x: -1, y: 0, z: -1, c: 'brown', h: 3},
				{k: 'r', w: 2, x: -1, y: 3, z: -1, c: 'brown', h: 3},
				b(4, 4, -2, 6, -2, 'green'),
				b(6, 4, -3, 9, -2, 'green'),
				b(4, 6, -2, 12, -3, 'green'),
				b(4, 4, -2, 15, -2, 'green'),
				{k: 'r', x: 2, y: 12, z: 0, c: 'red', h: 2},
				{k: 'r', x: -3, y: 12, z: -1, c: 'red', h: 2},
				{k: 'r', x: -1, y: 15, z: 2, c: 'red', h: 2},
				{k: 'r', x: 0, y: 15, z: -3, c: 'red', h: 2},
				{k: 'r', x: 1, y: 18, z: 1, c: 'red', h: 2},
				{k: 'r', x: -2, y: 18, z: -2, c: 'red', h: 2}
			]
		},
		{
			id: 'bridge',
			color: 'purple',
			yaw: -0.6,
			alive: 'cross',
			scene: 'river',
			cat: 'building',
			parts: [
				{k: 's', w: 4, rot: 1, x: -5, y: 0, z: -2, c: 'grey'},
				b(1, 4, -3, 0, -2, 'grey'),
				b(1, 4, 2, 0, -2, 'grey'),
				{k: 's', w: 4, rot: 3, x: 3, y: 0, z: -2, c: 'grey'},
				b(8, 4, -4, 3, -2, 'tan', {h: 1}),
				b(1, 1, -4, 4, -2, 'red', {h: 2}),
				b(1, 1, 3, 4, -2, 'red', {h: 2}),
				b(1, 1, -4, 4, 1, 'red', {h: 2}),
				b(1, 1, 3, 4, 1, 'red', {h: 2}),
				b(8, 1, -4, 6, -2, 'red', {h: 1}),
				b(8, 1, -4, 6, 1, 'red', {h: 1}),
				{k: 'r', x: -4, y: 7, z: -2, c: 'yellow', h: 2},
				{k: 'r', x: 3, y: 7, z: -2, c: 'yellow', h: 2},
				{k: 'r', x: -4, y: 7, z: 1, c: 'yellow', h: 2},
				{k: 'r', x: 3, y: 7, z: 1, c: 'yellow', h: 2}
			]
		}
	];

	// "which brick finishes it?": pre is already built, the child adds parts in order; decoy = how the wrong bricks differ
	BB.PUZZLES = [
		{
			id: 'p_row',
			kind: 'pattern',
			level: 1,
			yaw: -0.5,
			decoy: 'color',
			pre: [
				b(1, 2, -3, 0, -1, 'red'),
				b(1, 2, -2, 0, -1, 'blue'),
				b(1, 2, -1, 0, -1, 'red'),
				b(1, 2, 0, 0, -1, 'blue')
			],
			parts: [
				b(1, 2, 1, 0, -1, 'red'),
				b(1, 2, 2, 0, -1, 'blue')
			]
		},
		{
			id: 'p_tower',
			kind: 'pattern',
			level: 2,
			yaw: -0.5,
			decoy: 'color',
			pre: [
				b(2, 2, -1, 0, -1, 'red'),
				b(2, 2, -1, 3, -1, 'yellow'),
				b(2, 2, -1, 6, -1, 'blue'),
				b(2, 2, -1, 9, -1, 'red')
			],
			parts: [
				b(2, 2, -1, 12, -1, 'yellow'),
				b(2, 2, -1, 15, -1, 'blue')
			]
		},
		{
			id: 'p_twins',
			kind: 'pattern',
			level: 3,
			yaw: -0.5,
			decoy: 'color',
			pre: [
				b(1, 2, -5, 0, -1, 'orange'),
				b(1, 2, -4, 0, -1, 'orange'),
				b(1, 2, -3, 0, -1, 'purple'),
				b(1, 2, -2, 0, -1, 'orange'),
				b(1, 2, -1, 0, -1, 'orange'),
				b(1, 2, 0, 0, -1, 'purple')
			],
			parts: [
				b(1, 2, 1, 0, -1, 'orange'),
				b(1, 2, 2, 0, -1, 'orange'),
				b(1, 2, 3, 0, -1, 'purple')
			]
		},
		{
			id: 'p_wall',
			kind: 'missing',
			level: 1,
			yaw: -0.5,
			decoy: 'shape',
			pre: [
				b(2, 2, -5, 0, -1, 'red'),
				b(2, 2, -1, 0, -1, 'red'),
				b(2, 2, 3, 0, -1, 'red')
			],
			parts: [
				b(2, 2, -3, 0, -1, 'red'),
				b(2, 2, 1, 0, -1, 'red')
			]
		},
		{
			id: 'p_stairs',
			kind: 'missing',
			level: 2,
			yaw: -0.5,
			decoy: 'shape',
			pre: [
				b(2, 2, -4, 0, -1, 'teal'),
				b(2, 2, 0, 0, -1, 'teal'),
				b(2, 2, 0, 3, -1, 'teal'),
				b(2, 2, 0, 6, -1, 'teal'),
				b(2, 2, 2, 0, -1, 'teal'),
				b(2, 2, 2, 3, -1, 'teal'),
				b(2, 2, 2, 6, -1, 'teal'),
				b(2, 2, 2, 9, -1, 'teal')
			],
			parts: [
				b(2, 2, -2, 0, -1, 'teal'),
				b(2, 2, -2, 3, -1, 'teal')
			]
		},
		{
			id: 'p_house',
			kind: 'missing',
			level: 3,
			yaw: -0.5,
			decoy: 'shape',
			pre: [
				b(6, 2, -3, 0, -2, 'yellow'),
				b(2, 2, -3, 0, 0, 'yellow'),
				b(2, 2, -1, 0, 0, 'brown'),
				b(6, 2, -3, 3, -2, 'yellow')
			],
			parts: [
				b(2, 2, 1, 0, 0, 'yellow'),
				b(6, 2, -3, 3, 0, 'yellow'),
				{k: 's', w: 6, rot: 2, x: -3, y: 6, z: -2, c: 'red'},
				{k: 's', w: 6, rot: 0, x: -3, y: 6, z: 0, c: 'red'}
			]
		},
		{
			id: 'p_butterfly',
			kind: 'mirror',
			level: 1,
			yaw: -0.6,
			decoy: 'mix',
			pre: [
				b(2, 2, -1, 0, -1, 'black'),
				b(2, 2, -1, 3, -1, 'black'),
				{k: 'r', x: -1, y: 6, z: 0, c: 'yellow', h: 2},
				{k: 'r', x: 0, y: 6, z: 0, c: 'yellow', h: 2},
				b(2, 2, -3, 0, -1, 'pink'),
				b(3, 2, -4, 3, -1, 'purple')
			],
			parts: [
				b(2, 2, 1, 0, -1, 'pink'),
				b(3, 2, 1, 3, -1, 'purple')
			]
		},
		{
			id: 'p_castle',
			kind: 'mirror',
			level: 2,
			yaw: -0.6,
			decoy: 'mix',
			pre: [
				b(2, 2, -1, 0, -1, 'brown'),
				b(2, 2, -3, 0, -1, 'tan'),
				b(2, 2, -3, 3, -1, 'azure'),
				{k: 'cone', x: -3, y: 6, z: -1, c: 'red'}
			],
			parts: [
				b(2, 2, 1, 0, -1, 'tan'),
				b(2, 2, 1, 3, -1, 'azure'),
				{k: 'cone', x: 1, y: 6, z: -1, c: 'red'}
			]
		},
		{
			id: 'p_ship',
			kind: 'mirror',
			level: 3,
			yaw: -0.6,
			decoy: 'mix',
			pre: [
				b(2, 2, -1, 0, -1, 'white'),
				b(2, 2, -1, 3, -1, 'white'),
				{k: 'cone', x: -1, y: 6, z: -1, c: 'red'},
				b(2, 2, -3, 0, -1, 'blue'),
				{k: 's', w: 2, rot: 1, x: -5, y: 0, z: -1, c: 'orange'},
				{k: 's', w: 2, rot: 1, x: -3, y: 3, z: -1, c: 'purple'},
				{k: 'r', x: -2, y: 6, z: 0, c: 'yellow', h: 1}
			],
			parts: [
				b(2, 2, 1, 0, -1, 'blue'),
				{k: 's', w: 2, rot: 3, x: 3, y: 0, z: -1, c: 'orange'},
				{k: 's', w: 2, rot: 3, x: 1, y: 3, z: -1, c: 'purple'},
				{k: 'r', x: 1, y: 6, z: 0, c: 'yellow', h: 1}
			]
		},
		{
			id: 'p_grow',
			kind: 'count',
			level: 1,
			yaw: -0.9,
			decoy: 'shape',
			pre: [
				b(1, 1, -2, 0, -3, 'red'),
				b(1, 2, -1, 0, -3, 'orange'),
				b(1, 3, 0, 0, -3, 'yellow')
			],
			parts: [
				b(1, 4, 1, 0, -3, 'purple'),
				b(1, 5, 2, 0, -3, 'blue')
			]
		},
		{
			id: 'p_down',
			kind: 'count',
			level: 2,
			yaw: -0.9,
			decoy: 'shape',
			pre: [
				b(1, 5, 0, 0, -3, 'blue'),
				b(1, 4, 0, 3, -3, 'green'),
				b(1, 3, 0, 6, -3, 'yellow')
			],
			parts: [
				b(1, 2, 0, 9, -3, 'orange'),
				b(1, 1, 0, 12, -3, 'red')
			]
		},
		{
			id: 'p_hill',
			kind: 'count',
			level: 3,
			yaw: -0.9,
			decoy: 'shape',
			pre: [
				b(1, 1, -4, 0, -2, 'azure'),
				b(1, 2, -3, 0, -2, 'azure'),
				b(1, 3, -2, 0, -2, 'azure'),
				b(1, 4, -1, 0, -2, 'magenta'),
				b(1, 3, 0, 0, -2, 'azure')
			],
			parts: [
				b(1, 2, 1, 0, -2, 'azure'),
				b(1, 1, 2, 0, -2, 'azure')
			]
		}
	];

	// where a part sits (its footprint centre, bottom) in the baseplate's own space
	BB.place = function (p, baseTop) {
		if (p.k === 'wheel') return {x: p.x, y: baseTop + p.y * BB.PLATE, z: p.z};
		const f = BB.foot(p);

		return {x: p.x + f.w / 2, y: baseTop + p.y * BB.PLATE, z: p.z + f.d / 2};
	};

	/* ---------- the rules of building (pure numbers: the game and the tests share them) ---------- */
	// how many plates of height a part takes up when something is stacked on it
	BB.plates = function (p) {
		if (p.k === 'cone') return 6;
		if (p.k === 'wheel') return 5;
		if (p.k === 's') return 3;

		return p.h || 3;
	};

	// the stud cells a part covers, as [x, z] pairs in the plate's own grid (0,0 = the centre)
	BB.cells = function (p) {
		const f = BB.foot(p);
		const out = [];
		for (let i = 0; i < f.w; i++) for (let j = 0; j < f.d; j++) out.push([p.x + i, p.z + j]);

		return out;
	};

	// can this model really be built, one part at a time, on an n x n plate? Returns a list of problems (empty = fine).
	// Each part must sit on whole studs, inside the plate, not inside another part, on the plate or on studs of an earlier part,
	// and with nothing already above it (a brick goes on from the top). pre = parts that are already built (puzzles).
	BB.checkModel = function (m, n = 10) {
		const errs = [];
		const tops = new Map(); // "x,z" -> [[y0, y1], ...] of the parts built so far
		const all = [...(m.pre || []), ...m.parts];
		all.forEach((p, i) => {
			const tag = `${m.id} #${i + 1} (${p.k} ${p.c})`;
			if (!BB.COLORS[p.c]) errs.push(`${tag}: unknown colour`);
			if (p.k === 'wheel') return; // wheels hang on the side of the chassis, off the grid
			if (![p.x, p.y, p.z].every(Number.isInteger)) return void errs.push(`${tag}: not on whole studs`);
			const y1 = p.y + BB.plates(p);
			let held = p.y === 0 || !!p.hang;
			BB.cells(p).forEach(([x, z]) => {
				if (x < -n / 2 || x >= n / 2 || z < -n / 2 || z >= n / 2) errs.push(`${tag}: off the plate at ${x},${z}`);
				(tops.get(`${x},${z}`) || []).forEach(([a, b]) => {
					if (p.y < b && y1 > a) errs.push(`${tag}: inside another part at ${x},${z}`);
					else if (a >= y1) errs.push(`${tag}: an earlier part is already above it at ${x},${z}`);
					if (b === p.y) held = true;
				});
			});
			if (!held) errs.push(`${tag}: floats (nothing under it at y=${p.y})`);
			BB.cells(p).forEach(([x, z]) => {
				const k = `${x},${z}`;
				tops.set(k, [...(tops.get(k) || []), [p.y, y1]]);
			});
		});
		if (m.parts.length < 2) errs.push(`${m.id}: needs at least two parts`);

		return errs;
	};

	// what is kept between visits, made safe: v2 = the "bb-v2" record (or null), v1 = the old {built}, free = the old free build.
	// Anything missing, old or damaged falls back to a fresh start for that part only; nothing here can throw.
	BB.cleanSave = function (v2, v1, free) {
		const obj = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
		const d = obj(v2);
		const out = {v: 2, built: {}, puzzles: {}, adv: {}, level: 'creative', creations: [], world: {}};
		const built = Object.keys(obj(d.built)).length ? d.built : obj(obj(v1).built);
		Object.keys(built).forEach((k) => Number.isFinite(built[k]) && built[k] > 0 && (out.built[k] = Math.floor(built[k])));
		['puzzles', 'adv'].forEach((k) => Object.keys(obj(d[k])).forEach((id) => d[k][id] && (out[k][id] = true)));
		Object.keys(obj(d.world)).forEach((id) => {
			const at = obj(d.world[id]);
			if (Number.isFinite(at.x) && Number.isFinite(at.z)) out.world[id] = {x: at.x, z: at.z};
		});
		if (['little', 'creative', 'master'].includes(d.level)) out.level = d.level;
		const okPart = (p) => p && typeof p === 'object' && !!BB.COLORS[p.c] && ['b', 's', 'r', 'cone'].includes(p.k) && [p.x, p.y, p.z].every(Number.isInteger) && p.y >= 0 && p.y < 80;
		const lists = Array.isArray(d.creations) ? d.creations : [];
		lists.forEach((c) => c && Array.isArray(c.list) && out.creations.push({id: String(c.id), list: c.list.filter(okPart)}));
		if (!v2 && Array.isArray(free) && free.length) out.creations.push({id: 'c1', list: free.filter(okPart)});
		out.creations = out.creations.filter((c) => c.list.length).slice(0, 12);

		return out;
	};

	// the same shape in another colour / another shape in the same colour: the tray's "not this one" bricks
	BB.decoys = function (p, n = 2, mode = 'mix') {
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
			if (mode !== 'shape' && (mode === 'color' || out.length === 0 || p.k === 'wheel' || p.k === 'cone')) d = {...p, c: colors[Math.floor(Math.random() * colors.length)]};
			else d = {...shapes[Math.floor(Math.random() * shapes.length)], c: p.c === 'glass' ? 'azure' : p.c, rot: 0};
			if (d.k === 'wheel' && mode !== 'color') d = {k: 'b', w: 2, d: 2, h: 3, c: colors[out.length]};
			delete d.hang;
			if (same(d) && d.c === p.c) continue;
			if (out.some((o) => o.k === d.k && o.c === d.c && o.w === d.w && o.d === d.d)) continue;
			out.push(d);
		}

		return out;
	};
})();
