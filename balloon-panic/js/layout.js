/* Balloon Panic: where everyone stands, in metres on the party lawn (x right, z toward the camera, y up).
     2 players face each other · 3 make a triangle · 4 stand around the middle
   A wide screen spreads them left and right; a tall one stacks them front and back.
   BP.Layout.make(n) -> {land, stage, seats: [{x, z, side, dir}], lobby: [{x, z}], center}
   seat.dir points from the seat to the middle; seat.side is the outer side (where the prank button goes). */
(function () {
	'use strict';
	const BP = (window.BP = window.BP || {});

	const SEATS = {
		land: {
			2: [[-2.3, 0.15], [2.3, 0.15]],
			3: [[-2.25, -0.95], [2.25, -0.95], [0, 1.55]],
			4: [[-2.35, -1.25], [2.35, -1.25], [-2.35, 1.4], [2.35, 1.4]]
		},
		port: {
			2: [[0, -2.5], [0, 2.6]],
			3: [[-1.15, -2.45], [1.15, -2.45], [0, 2.6]],
			4: [[-1.2, -2.45], [1.2, -2.45], [-1.2, 2.6], [1.2, 2.6]]
		}
	};

	const land = () => innerWidth >= innerHeight * 0.95;

	function make(n) {
		const L = land();
		const raw = SEATS[L ? 'land' : 'port'][Math.max(2, Math.min(4, n))];
		const seats = raw.map(([x, z]) => {
			const d = Math.hypot(x, z) || 1;
			const side = Math.abs(x) < 0.1 ? 1 : Math.sign(x);

			return {x, z, side, dir: {x: -x / d, z: -z / d}};
		});
		// the buddies waiting to be picked: one row on a wide screen, two rows on a tall one
		const lobby = L
			? Array.from({length: 6}, (_, i) => ({x: (i - 2.5) * 1.95, z: 0}))
			: Array.from({length: 6}, (_, i) => ({x: [-1.5, 0, 1.5][i % 3], z: i < 3 ? -1.7 : 1.7}));

		// oval: how much longer the lawn is front to back (a tall screen stretches it)
		return {land: L, stage: L ? 3.7 : 2.6, oval: L ? 1 : 1.45, seats, lobby, center: {x: 0, z: 0}};
	}

	BP.Layout = {make, land};
})();
