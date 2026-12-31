/* Kitty Chase — the world: a seaside town in six districts, laid out by seed from the modelled pieces of KC.Town.
   The street is made of 48 m blocks. A block is a recipe (which houses, trees, boats and stalls stand where); its pieces are rows in the shared
   batches, added when the block comes within reach and taken out once it is behind, so nothing but matrices moves while running.
   Coordinates in a recipe: x across the street (sea on the left, lanes within 3.6), z from 0 (near end) to -48. */
(function () {
	'use strict';
	var KC = window.KC, THREE = window.THREE, L = KC.Look, T = KC.Town, TAU = Math.PI * 2, HP = Math.PI / 2;
	var W = KC.World = {}, SEG = W.SEG = 48, SEA = L.WATER_Y;
	var WALL = {
		quay: [0xf2b98b, 0xf6d58e, 0xe9a49a, 0xf7e8cf, 0xa9cbd8, 0xd98462], old: [0xf6d58e, 0xd98462, 0xf2b98b, 0xf7e8cf, 0xe9a49a],
		canal: [0xa9cbd8, 0xc9d3b0, 0xf7e8cf, 0xe9a49a, 0xf6d58e], beach: [0xf7e8cf, 0xa9cbd8, 0xf6d58e, 0xc9d3b0], market: [0xd98462, 0xf6d58e, 0xe9a49a, 0xf2b98b, 0xc9d3b0]
	}, ACC = [0x1f8a86, 0x2a4b73, 0x5e7f4b, 0xb5483a, 0xc98b2c], BOATC = [0x2f7fb5, 0xd9534a, 0x1f8a86, 0xf7f0e0, 0xe5a92f, 0x2a4b73];
	// width along the street, and the terrace height of the flat roofs (where the cat can sit)
	var HOUSE = {house_a: [6.8], house_b: [5.2], house_c: [7.6, 6.75], house_d: [6.0, 9.65], house_e: [6.6], house_f: [4.8, 9.65], house_g: [7.2], house_h: [6.2], house_i: [5.6, 9.65]};
	// how far each kind of thing is worth drawing, against a house = 1 (see T.lod)
	var FAR = {lamp: 0.9, lamp2: 0.9, bench: 0.5, cafe: 0.9, cafe2: 0.6, crates: 0.55, crates_b: 0.55, barrels: 0.55, bollard: 0.4, nets: 0.5, bunting: 0.6, lights: 0.55, canopy: 0.9, scooter: 0.6, bike: 0.5, cart: 0.8, waysign: 0.6, sunbeds: 0.8, hut: 1, stall_f: 0.9, stall_l: 0.9, stall_s: 0.9, stall_c: 0.9,
		pot_g: 0.45, pot_l: 0.45, pot_ag: 0.45, grass: 0.35, meadow: 0.4, agave: 0.45, bed: 0.6, bush_b: 0.7, bush_g: 0.7, box_topiary: 0.7, rock_a: 0.7, rock_b: 0.6,
		palm_a: 1.6, palm_b: 1.5, palm_c: 1.7, pine: 1.7, cypress: 1.6, cypress_s: 1.4, olive: 1.2, citrus: 1.2, box_olive: 1.1, box_citrus: 1.1, lighthouse: 3, belltower: 2.5, chapel: 2, windmill: 2, gate: 1.8, hill: 4, hill_a: 3, hill_b: 3, hill_c: 3, hill_w: 3, isle: 6, boat_sail: 1.6, boat_fish: 1.2, cliff: 1.6, rocks_sea: 1.4};
	var st = {scene: null, mats: null, q: 'high', reach: 5, seq: [], placed: [], gulls: [], isles: [], sky: null, sea: null, stage: -1, shaft: [], built: false, flockT: 0};
	var m4 = new THREE.Matrix4(), v3 = new THREE.Vector3(), q4 = new THREE.Quaternion(), s3 = new THREE.Vector3(1, 1, 1), eu = new THREE.Euler(0, 0, 0, 'YXZ');
	function mat(x, y, z, ry, s, rx, rz) { eu.set(rx || 0, ry || 0, rz || 0, 'YXZ'); return m4.compose(v3.set(x, y, z), q4.setFromEuler(eu), s3.setScalar(s || 1)); }
	function hillY(x) { var s = x / 13, f = s - Math.floor(s); return 5.4 * (Math.floor(s) + (f < 0.55 ? 0 : (1 - Math.cos((f - 0.55) / 0.45 * Math.PI)) / 2)) * (1 + x / 220); }   // the same numbers as the model (kit/props.py)

	/* ---------- a block being filled ---------- */
	function Block(i, rng) { this.z0 = -i * SEG; this.i = i; this.rng = rng; this.ids = []; this.boats = []; this.roofs = []; this.sky = null; this.shore = [-6.4, 0.3]; this.shaft = null; }
	Block.prototype = {
		r: function (a, b) { return a + this.rng() * (b - a); },
		pick: function (a) { return a[(this.rng() * a.length) | 0]; },
		// o: {y, ry, s, a (paint 1), b (paint 2)}
		put: function (n, x, z, o) { o = o || {}; var id = T.add(n, mat(x, o.y === undefined ? 0.14 : o.y, this.z0 + z, o.ry, o.s), o.a, o.b, FAR[n] || 1); if (id >= 0) this.ids.push(id); return id; },
		boat: function (n, x, z, ry, big) { var id = this.put(n, x, z, {y: SEA, ry: ry, a: this.pick(BOATC), b: this.pick(BOATC)}); if (id >= 0) this.boats.push({id: id, x: x, z: this.z0 + z, ry: ry, ph: this.r(0, 6), k: big ? 0.5 : 1, s: 1}); },
		// the 8 m paving modules from z0 to z1
		street: function (n, z0, z1) { for (var z = z0 - 4; z > z1; z -= 8) this.put(n, 0, z, {y: 0, s: 1.002}); }   // a hair larger, so no crack shows between two modules
	};
	var last = '';
	// a row of town houses along x (side 1 = right, fronts facing the street). o: {pal, set, gap (chance of a green gap)}. Gaps show the hillside.
	function row(S, side, x, z0, z1, o) {
		var z = z0, list = [], left = z0 - z1, n, w, g, i, slack, gaps, pal = WALL[o.pal], pa = S.pick(pal), pb;
		while (left > 4.8) {
			do n = S.pick(o.set); while (n === last || HOUSE[n][0] > left && left > 7.6);
			if (HOUSE[n][0] > left) { n = 'house_f'; if (HOUSE[n][0] > left) break; }
			last = n; list.push(n); left -= HOUSE[n][0];
		}
		// what is left over becomes one or two garden gaps rather than a crack at every wall
		gaps = left > 5.5 ? 2 : 1; g = {}; g[1 + ((S.rng() * Math.max(1, list.length - 1)) | 0)] = 1; if (gaps > 1) g[list.length - 1] = 1;
		slack = left / Object.keys(g).length;
		for (i = 0; i < list.length; i++) {
			if (g[i]) { garden(S, side, x, z, slack); z -= slack; }
			n = list[i]; w = HOUSE[n][0];
			do pb = S.pick(pal); while (pb === pa); pa = pb;
			S.put(n, x, z - w / 2, {y: 0.12, ry: -side * HP, a: pa, b: S.pick(ACC)});
			if (side > 0 && HOUSE[n][1]) S.roofs.push({x: x + 0.55, y: HOUSE[n][1] + 0.6, z: z - w / 2});
			z -= w;
		}
	}
	function garden(S, side, x, z, w) {
		if (w < 0.9) return;
		if (w > 2.2) { S.put(S.pick(['box_olive', 'box_citrus', 'cypress_s']), x + side * 1.2, z - w / 2, {s: S.r(0.9, 1.1), ry: S.r(0, TAU)}); S.put('bush_b', x + side * 3.4, z - w / 2, {ry: S.r(0, TAU), s: Math.min(1.2, w / 2.4)}); }
		S.put(S.pick(['pot_g', 'pot_l', 'pot_ag']), x - side * 0.1, z - 0.5, {ry: S.r(0, TAU)});
		if (w > 1.6) S.put('pot_l', x - side * 0.05, z - w + 0.5, {ry: S.r(0, TAU)});
	}
	// the terraced hillside behind the front row, with its own little houses, cypresses and pines
	function hill(S, x0, y0, white) {
		var i, k, x, z, n;
		S.put('hill', x0, 0, {y: y0});
		for (i = 0; i < 3; i++) for (k = 0; k < 2; k++) {
			x = 5.6 + i * 13; z = -13 - k * 24 + S.r(-2.5, 2.5) + (i & 1 ? 5 : 0);
			if (S.rng() < 0.86) S.put(white ? 'hill_w' : S.pick(['hill_a', 'hill_b', 'hill_c', 'hill_a', 'hill_w']), x0 + x, z, {y: y0 + hillY(x), ry: -HP});
			n = S.pick(['cypress', 'cypress', 'pine', 'olive']); S.put(n, x0 + x - 1.5 + S.r(-1, 1), z + 11 + S.r(-1, 1), {y: y0 + hillY(x) - 0.2, ry: S.r(0, TAU), s: S.r(0.9, 1.3)});
			if (S.rng() < 0.6) S.put('cypress', x0 + x + 1, z + 12.8, {y: y0 + hillY(x) - 0.2, s: S.r(0.75, 1.05)});
			if (S.rng() < 0.7) S.put('bush_b', x0 + x - 3.4, z + S.r(-6, 6), {y: y0 + hillY(x - 3.4) - 0.15, s: S.r(1.2, 1.9), ry: S.r(0, TAU)});
		}
	}
	// what stands along the right pavement, in groups with air between them (never on the lanes)
	function pavement(S, z0, z1, kinds) {
		var z = z0 - S.r(1, 2.5), k;
		for (; z > z1 + 2; z -= S.r(4.6, 7.2)) {
			k = S.pick(kinds);
			if (k === 'cafe') { S.put('cafe', 5.15, z, {ry: S.r(-0.2, 0.2), a: S.pick(ACC), b: S.pick(ACC)}); S.put('pot_g', 4.45, z + 1.7); }
			else if (k === 'bench') { S.put('bench', 5.9, z, {ry: -HP}); S.put('pot_l', 5.9, z + 1.35); S.put('pot_g', 5.9, z - 1.35); }
			else if (k === 'fruit') { S.put('crates', 5.7, z, {ry: S.r(-0.1, 0.1)}); S.put('crates_b', 5.75, z - 1.7, {ry: S.r(-0.15, 0.15)}); }
			else if (k === 'scooter') S.put('scooter', 4.8, z, {ry: 0.35 + S.r(-0.1, 0.1), b: S.pick([0x1f8a86, 0xd9534a, 0xe5a92f, 0x8fb8c8])});
			else if (k === 'bike') S.put('bike', 5.2, z, {ry: S.r(-0.2, 0.2) + Math.PI, a: S.pick(ACC)});
			else if (k === 'tree') { S.put(S.pick(['box_olive', 'box_citrus']), 5.1, z, {ry: S.r(0, TAU), s: S.r(0.9, 1.05)}); }
			else if (k === 'topiary') { S.put('box_topiary', 5.0, z); S.put('box_topiary', 5.0, z - 2.2); }
			else S.put(k, 5.3, z, {ry: S.r(0, TAU)});
		}
	}
	function lamps(S, xl, xr, step, n) { for (var z = -5; z > -SEG; z -= step) { if (xr) S.put(n || 'lamp', xr, z, {ry: Math.PI}); if (xl) S.put(n || 'lamp', xl, z - step / 2, {}); } }

	/* ---------- the districts ---------- */
	var R = {
		// the working quay: tall pastel fronts on the right, boats, nets and palms along the water
		quay: function (S) {
			var z, i, k = S.rng();
			S.street('st_quay', 0, -SEG); hill(S, 15.4, 0);
			row(S, 1, 7.25, 0, -SEG, {pal: 'quay', set: ['house_a', 'house_b', 'house_c', 'house_d', 'house_e', 'house_g', 'house_h', 'house_i']});
			pavement(S, 0, -SEG, ['cafe', 'bench', 'tree', 'bike', 'scooter', 'cafe', 'topiary']);
			for (z = -3; z > -SEG; z -= 6) S.put('bollard', -6.05, z, {y: 0.2});
			lamps(S, -5.35, 0, 16, 'lamp2');
			S.put(S.pick(['palm_a', 'palm_b']), -5.2, -10 - S.r(0, 3), {ry: S.r(0, TAU)}); S.put(S.pick(['palm_a', 'palm_c']), -5.25, -27 - S.r(0, 3), {ry: S.r(0, TAU)}); S.put('palm_b', -5.2, -41 - S.r(0, 3), {ry: S.r(0, TAU)});
			if (k < 0.5) S.put('davit', -5.3, -19, {}); else S.put('waysign', -5.0, -19, {ry: 0.2});
			S.put('nets', -5.2, -14.5 - S.r(0, 2), {ry: S.r(-0.2, 0.2)}); S.put('barrels', -5.35, -33.5, {ry: S.r(-0.3, 0.3)}); S.put('crates_b', -5.3, -36, {}); S.put('bench', -4.75, -23.5, {ry: -HP}); S.put('nets', -5.2, -46, {});
			for (i = 0, z = -6 - S.r(0, 4); z > -SEG + 3; z -= S.r(8, 11), i++) S.boat(i % 3 === 1 ? 'boat_row' : 'boat_fish', -8.9 - S.r(0, 0.8), z, (S.rng() < 0.5 ? 0 : Math.PI) + S.r(-0.12, 0.12));
			S.boat('boat_sail', -17 - S.r(0, 9), -14 - S.r(0, 22), S.r(0, TAU), true);
			if (S.rng() < 0.6) S.boat('boat_sail', -38 - S.r(0, 22), -8 - S.r(0, 30), S.r(0, TAU), true);
		},
		// a small square on the quay: low houses set back, parasols, a kiosk under the trees
		plaza: function (S) {
			var i, z;
			S.street('st_quay', 0, -SEG); hill(S, 24, 0);
			row(S, 1, 7.25, 0, -12.5, {pal: 'quay', set: ['house_f', 'house_h', 'house_d']}); row(S, 1, 7.25, -35.5, -SEG, {pal: 'quay', set: ['house_b', 'house_i', 'house_f']}); row(S, 1, 16.5, -12.5, -35.5, {pal: 'quay', set: ['house_a', 'house_c', 'house_g', 'house_e']});
			S.put('kiosk', 8.2, -17.5, {ry: -HP, a: 0xb5483a}); S.put('fountain', 11.6, -25, {}); S.put('citrus', 7.6, -22.6, {s: 1.1}); S.put('olive', 13.4, -19.5, {s: 1.15}); S.put('olive', 13.2, -31, {s: 1.1, ry: 2});
			for (i = 0; i < 3; i++) S.put('cafe', 6.0 + (i % 2) * 2.5, -28 - i * 2.4, {ry: S.r(-0.3, 0.3), a: S.pick(ACC), b: S.pick(ACC)});
			S.put('bench', 8.6, -21.2, {ry: Math.PI}); S.put('bed', 5.2, -13.6, {ry: 0}); S.put('bed', 5.2, -36.4, {});
			pavement(S, 0, -12, ['cafe', 'bike', 'bench']); pavement(S, -37, -SEG, ['scooter', 'tree', 'bench']);
			for (z = -3; z > -SEG; z -= 6) S.put('bollard', -6.05, z, {y: 0.2});
			lamps(S, -5.35, 0, 16, 'lamp2'); S.put('palm_c', -5.2, -9, {ry: 1}); S.put('palm_a', -5.2, -39, {ry: 3}); S.put('bench', -4.75, -17, {ry: -HP}); S.put('bench', -4.75, -31, {ry: -HP}); S.put('waysign', -5.1, -25, {ry: 0.2});
			S.put('bunting', 0, -11.5, {y: 6.5}); S.put('bunting', 0, -37, {y: 6.5, ry: 0.12});
			S.boat('boat_row', -8.7, -8, 0.1); S.boat('boat_row', -8.9, -13, 3.0); S.boat('boat_fish', -9.3, -28, 0.05); S.boat('boat_sail', -20, -34, 0.6, true);
		},
		// inside the old walls: a narrow street of worn flags, houses close on both sides, lines of lamps and washing overhead
		old: function (S, prev) {
			S.shore = [-46, 0.3]; shoreWall(S, prev); S.street('st_old', 0, -SEG); hill(S, 15.4, 0);
			row(S, 1, 6.9, 0, -SEG, {pal: 'old', set: ['house_b', 'house_d', 'house_e', 'house_i', 'house_h', 'house_f', 'house_g']});
			row(S, -1, -7.0, 0, -SEG, {pal: 'old', set: ['house_b', 'house_f', 'house_e', 'house_i', 'house_h']});
			pavement(S, 0, -SEG, ['cafe', 'topiary', 'bench', 'bike', 'pot_g', 'tree']); leftSide(S, 0, -SEG, ['cafe2', 'topiary', 'pot_l', 'barrels', 'bench', 'pot_g']);
			lamps(S, -4.5, 4.5, 16); S.put('lights', 0, -9, {y: 6.4}); S.put('bunting', 0, -26, {y: 6.5, ry: 0.1}); S.put('lights', 0, -40, {y: 6.4, ry: -0.1});
		},
		// the town gate: the street runs through a great stone arch between two towers
		gate: function (S, prev) {
			S.shore = [-46, 0.3]; shoreWall(S, prev); S.street('st_old', 0, -SEG); hill(S, 15.4, 0); S.sky = {z0: -8, z1: -38, y: 6.5};
			row(S, 1, 6.9, 0, -17, {pal: 'old', set: ['house_f', 'house_i', 'house_h', 'house_d']}); row(S, -1, -7.0, 0, -17, {pal: 'old', set: ['house_f', 'house_h', 'house_i']});
			row(S, 1, 6.9, -29, -SEG, {pal: 'old', set: ['house_b', 'house_i', 'house_f', 'house_d']}); row(S, -1, -7.0, -29, -SEG, {pal: 'old', set: ['house_f', 'house_b', 'house_h']});
			S.put('gate', 0, -23, {y: 0.1}); S.put('box_olive', 5.4, -17.2); S.put('box_olive', -5.4, -17.2, {ry: 2}); S.put('pot_g', 5.3, -28.6); S.put('pot_g', -5.3, -28.6);
			pavement(S, -30, -SEG, ['cafe', 'bench', 'topiary']); leftSide(S, 0, -15, ['cafe2', 'pot_l', 'bench']); leftSide(S, -31, -SEG, ['pot_g', 'bench', 'barrels']);
			lamps(S, -4.5, 4.5, 24); S.put('bunting', 0, -9, {y: 6.5}); S.put('bunting', 0, -39, {y: 6.5}); S.shaft = shafts(S.z0);
		},
		// a stone bridge over the canal, with boats beneath and houses along both banks
		bridge: function (S, prev) {
			var i, x;
			shoreWall(S, prev); S.street('st_quay', 0, -16); S.street('st_quay', -32, -SEG); S.put('st_bridge', 0, -24, {y: 0});
			row(S, 1, 7.25, 0, -15.5, {pal: 'canal', set: ['house_h', 'house_f', 'house_i', 'house_b']}); row(S, 1, 7.25, -33, -SEG, {pal: 'canal', set: ['house_d', 'house_f', 'house_b', 'house_h']});
			for (i = 0; i < 3; i++) { x = 14.4 + i * 16; S.put('canal_wall', x, -32, {y: 0}); S.put('canal_wall', x, -16, {y: 0, ry: Math.PI}); }
			for (i = 0, x = 19; x < 46; x += 7.6, i++) S.put(['house_e', 'house_c', 'house_b', 'house_a'][i % 4], x, -33.4, {y: 0.12, a: WALL.canal[i % 5], b: ACC[(i + S.i) % 5]});
			S.put('house_b', 49, -24, {y: 0.12, ry: -HP, a: WALL.canal[2], b: ACC[0]}); S.put('canal_wall', 46, -24, {y: 0, ry: -HP}); S.put('cypress', 44, -13, {s: 1.2}); S.put('cypress', 47.6, -18.4); S.put('cypress', 47.6, -29.6, {s: 1.1});
			S.boat('boat_row', 11.5, -20, 1.4); S.boat('boat_fish', 21, -27, 1.65, true); S.boat('boat_row', 31, -20.5, 1.5); S.boat('boat_fish', -11, -9, 0.1); S.boat('boat_row', -9.5, -40, 0); S.boat('boat_sail', -22, -26, 0.4, true);
			S.put('lamp2', -5.2, -8); S.put('lamp2', 5.2, -14.4); S.put('lamp2', -5.2, -40); S.put('lamp2', 5.2, -33.6);
			S.put('palm_a', -5.2, -4, {ry: 2}); S.put('palm_b', -5.2, -44, {ry: 4}); S.put('cafe', 5.15, -8); S.put('cafe', 5.15, -41); S.put('bench', -4.75, -12, {ry: -HP}); S.put('bench', -4.75, -36, {ry: -HP});
			S.put('bunting', 0, -24, {y: 6.5}); for (i = -3; i > -15; i -= 5.5) { S.put('bollard', -6.05, i, {y: 0.2}); S.put('bollard', -6.05, i - 32, {y: 0.2}); }
		},
		// the canal gardens: citrus and flower beds where the seaward houses would be
		garden: function (S, prev) {
			var i, z;
			S.shore = [-46, 0.3]; shoreWall(S, prev); S.street('st_town', 0, -SEG); hill(S, 15.4, 0);
			row(S, 1, 7.25, 0, -SEG, {pal: 'canal', set: ['house_a', 'house_c', 'house_d', 'house_e', 'house_i', 'house_b']});
			row(S, -1, -21, 0, -SEG, {pal: 'canal', set: ['house_e', 'house_g', 'house_a', 'house_c']});
			for (i = 0, z = -3; z > -SEG; z -= 6, i++) { S.put('bed', -5.5, z, {}); if (i % 2) S.put('bed', -11.6, z - 1, {ry: HP}); S.put(['citrus', 'olive', 'cypress', 'citrus'][i % 4], -9.2 - (i % 3) * 1.8, z - 2, {ry: S.r(0, TAU), s: S.r(1, 1.25)}); S.put('box_topiary', -5.4, z - 3); if (i % 2 === 0) S.put('bush_b', -15.5, z, {s: S.r(1.2, 1.7), ry: S.r(0, TAU)}); }
			S.put('fountain', -12.5, -24, {}); S.put('bench', -8.8, -24, {ry: HP * -1}); S.put('bench', -12.5, -28.4, {ry: 0}); S.put('pine', -17.5, -10, {s: 1.1}); S.put('palm_c', -16, -38, {ry: 2});
			pavement(S, 0, -SEG, ['cafe', 'bike', 'bench', 'scooter', 'tree', 'cafe']); lamps(S, -4.6, 0, 16, 'lamp2');
			S.put('bunting', 0, -14, {y: 6.5}); S.put('bunting', 0, -38, {y: 6.5, ry: 0.1});
		},
		// boardwalk over the sand: striped huts, sunbeds, palms and the surf
		beach: function (S, prev) {
			var z, i, x;
			S.shore = [-22.5, 0.05]; if (prev !== 'beach') S.put('rocks_sea', -20, 1, {y: SEA, s: 1.3}); S.street('st_beach', 0, -SEG); hill(S, 31, 0.4, true);
			for (z = -3.4; z > -SEG + 1; z -= S.r(3.3, 3.9)) if (S.rng() < 0.74) S.put('hut', 7.6 + S.r(0, 0.4), z, {y: 0.02, ry: -HP + S.r(-0.05, 0.05), a: S.pick([0xffffff, 0xf6d58e, 0xa9cbd8, 0xe9a49a, 0xc9d3b0]), b: S.pick(ACC)}); else { S.put(S.pick(['palm_a', 'palm_b']), 7.4, z, {y: 0, ry: S.r(0, TAU)}); S.put('agave', 6.2, z + 0.8, {y: 0.02}); }
			for (i = 0; i < 6; i++) { z = -4 - i * 8 + S.r(-1.5, 1.5); x = S.r(13, 27); S.put(S.pick(['palm_a', 'palm_c', 'pine', 'bush_g']), x, z, {y: 0.3, ry: S.r(0, TAU), s: S.r(0.9, 1.2)}); S.put('grass', S.r(11, 16), z - 2, {y: 0.3, s: 1.5}); S.put('grass', S.r(9.5, 12), z + 2, {y: 0.2, s: 1.3}); }
			for (i = 0, z = -5; z > -SEG + 2; z -= S.r(6, 8.5), i++) { x = -8.5 - S.r(0, 8); S.put('sunbeds', x, z, {y: -0.05 - 2.35 * Math.pow((-x - 4.05) / 34, 0.85), ry: HP + S.r(-0.5, 0.5), a: S.pick(ACC), b: S.pick(ACC)}); }
			S.put('palm_a', -7.4, -9 - S.r(0, 4), {y: -0.4, ry: 1, s: 1.05}); S.put('palm_c', -8.2, -24 - S.r(0, 3), {y: -0.5, ry: 3}); S.put('palm_b', -7.2, -39 - S.r(0, 4), {y: -0.4, ry: 5}); S.put('grass', -6, -17, {y: -0.2}); S.put('grass', -6.3, -33, {y: -0.2});
			if (S.i % 2) S.put('lifeguard', -12.5, -30, {y: -0.75, ry: -HP}); else { S.put('boat_row', -15.5, -30, {y: -0.75, ry: 0.5, a: S.pick(BOATC), b: 0xf7f0e0}); S.put('nets', -13, -28, {y: -0.7}); }
			for (z = -8; z > -SEG; z -= 16) S.put('lamp', 4.75, z, {y: 0, ry: Math.PI}); S.put('bunting', 0, -20, {y: 6.4});
			if (S.rng() < 0.7) S.boat('boat_sail', -40 - S.r(0, 25), -24, S.r(0, TAU), true);
		},
		// the headland: cliffs and surf on the left, a flowering bank on the right, chapel, windmill, and the lighthouse on its rock
		point: function (S, prev) { headland(S, prev); if (S.i % 2) S.put('chapel', 17, -26, {y: bankY(16) - 0.3, ry: -HP + 0.35}); },
		mill: function (S, prev) { headland(S, prev); S.put('windmill', 19, -24, {y: bankY(18) - 0.3, ry: -HP + 0.5}); },
		light: function (S, prev) { headland(S, prev); S.put('lighthouse', -18, -27, {y: SEA, ry: 0.5}); S.put('waysign', 4.8, -9, {ry: -0.3}); },
		// the covered market: stalls down the seaward side, shade sails overhead, shops opposite
		market: function (S, prev) {
			var z, i, k = ['stall_f', 'stall_l', 'stall_s', 'stall_c'], o = (S.rng() * 4) | 0;
			S.shore = [-46, 0.3]; shoreWall(S, prev); S.street('st_town', 0, -SEG); hill(S, 15.4, 0);
			row(S, 1, 7.25, 0, -SEG, {pal: 'market', set: ['house_a', 'house_c', 'house_g', 'house_h', 'house_i', 'house_d']});
			row(S, -1, -10.8, 0, -SEG, {pal: 'market', set: ['house_h', 'house_c', 'house_f', 'house_i', 'house_e']});
			for (i = 0, z = -3.5; z > -SEG + 2; z -= S.r(4.7, 5.6), i++) S.put(k[(i + o) % 4], -6.6, z, {ry: HP, a: ACC[(i + o) % 5], b: ACC[(i + o) % 5]});
			for (i = 0, z = -6.2; z > -SEG + 2; z -= S.r(9, 12), i++) S.put(['crates', 'barrels', 'crates_b', 'cart'][(i + o) % 4], -4.85, z, {ry: S.r(-0.2, 0.2)});
			pavement(S, 0, -SEG, ['fruit', 'cafe', 'bike', 'tree', 'fruit', 'scooter']);
			for (z = -8; z > -SEG; z -= 16) S.put('canopy', 0, z, {y: 6.1, a: S.pick(ACC), b: S.pick(ACC)}); lamps(S, 0, 4.5, 24);
		},
		// the fountain square under the bell tower
		square: function (S, prev) {
			var i;
			S.shore = [-46, 0.3]; shoreWall(S, prev); S.street('st_town', 0, -SEG); hill(S, 15.4, 0);
			row(S, 1, 7.25, 0, -SEG, {pal: 'market', set: ['house_a', 'house_e', 'house_g', 'house_d', 'house_b']}); row(S, -1, -10.8, 0, -9, {pal: 'market', set: ['house_h', 'house_c']}); row(S, -1, -24, -9, -39, {pal: 'market', set: ['house_e', 'house_g', 'house_a']}); row(S, -1, -10.8, -39, -SEG, {pal: 'market', set: ['house_c', 'house_h']});
			S.put('fountain', -12.5, -24, {s: 1.15}); S.put('belltower', -17.5, -33.5, {ry: 0.0, a: 0xe39a6c}); S.put('cart', -7.6, -14, {ry: 0.4}); S.put('kiosk', -8, -34, {ry: HP, a: 0x1f8a86});
			for (i = 0; i < 4; i++) S.put(i % 2 ? 'olive' : 'citrus', -9 - (i & 2) * 4, -13 - i * 6.6, {s: 1.15, ry: i * 2}); for (i = 0; i < 3; i++) S.put('cafe', -7.2 - (i % 2) * 2.4, -20.5 - i * 3.4, {ry: S.r(-0.3, 0.3), a: S.pick(ACC), b: S.pick(ACC)});
			S.put('bed', -5.3, -11, {}); S.put('bed', -5.3, -37.5, {}); S.put('bench', -4.9, -30.6, {ry: -HP}); S.put('bench', -4.9, -17, {ry: -HP}); pavement(S, 0, -SEG, ['cafe', 'fruit', 'bench', 'topiary']); lamps(S, -4.6, 0, 20, 'lamp2');
			S.put('lights', 0, -13, {y: 6.4}); S.put('lights', 0, -24, {y: 6.4, ry: 0.12}); S.put('lights', 0, -35, {y: 6.4, ry: -0.08});
		}
	};
	function bankY(x) { return 0.14 + 13 * (1 - Math.cos(Math.min(1, Math.max(0, (x - 5.4) / 34)) * Math.PI)) / 2; }   // the grass bank of st_point
	// where land follows open water, its end wall faces the runner: stone quay
	function shoreWall(S, prev) { if (S.shore[0] < -40 && prev && !/^(old|gate|garden|market|square)$/.test(prev)) for (var x = -14.4; x > -50; x -= 16) S.put('canal_wall', x, 0, {y: 0}); }
	function leftSide(S, z0, z1, kinds) {
		for (var z = z0 - S.r(2, 4), k; z > z1 + 2; z -= S.r(6, 9)) { k = S.pick(kinds); if (k === 'topiary') k = 'box_topiary'; S.put(k, k === 'bench' ? -5.9 : -5.5, z, {ry: k === 'bench' ? HP : S.r(-0.2, 0.2), a: S.pick(ACC), b: S.pick(ACC)}); }
	}
	function headland(S, prev) {
		var i, x, z;
		S.shore = [-9.6, 0.14]; S.street('st_point', 0, -SEG); hill(S, 43, 12.2, true);
		for (z = -6; z > -SEG; z -= 12) S.put('cliff', -6.3, z, {y: 0.1});
		for (i = 0; i < 4; i++) S.put('rocks_sea', -11 - S.r(0, 5), -5 - i * 12 - S.r(0, 5), {y: SEA - 0.1, ry: S.r(0, TAU), s: S.r(0.8, 1.35)});
		for (i = 0; i < 9; i++) { x = S.r(6.4, 13); z = -2 - i * 5 - S.r(0, 3); S.put(S.pick(['meadow', 'meadow', 'grass', 'bush_g', 'agave', 'rock_b']), x, z, {y: bankY(x) - 0.08, ry: S.r(0, TAU), s: S.r(0.9, 1.5)}); }
		for (i = 0; i < 7; i++) { x = S.r(13, 34); z = -3 - i * 6.6 - S.r(0, 3); if (Math.abs(z + 25) < 8 && x < 26) x = 30; S.put(S.pick(['pine', 'olive', 'cypress', 'olive', 'rock_a', 'bush_b']), x, z, {y: bankY(x) - 0.3, ry: S.r(0, TAU), s: S.r(1, 1.4)}); }
		S.put('bench', 5.2, -14, {ry: -HP}); S.put('lamp', 4.6, -20, {ry: Math.PI}); S.put('lamp', 4.6, -44, {ry: Math.PI});
		if (S.rng() < 0.6) S.boat('boat_sail', -36 - S.r(0, 25), -20, S.r(0, TAU), true);
	}
	// beams of sunlight slanting in under the gate (additive, drawn late)
	function shafts(z0) {
		var m = null, i, b;
		for (i = 0; i < st.shaft.length; i++) if (!st.shaft[i].visible) m = st.shaft[i];
		if (!m) { b = new L.Builder(); for (i = 0; i < 4; i++) b.plane(-2.7 + i * 1.75, 3.6, -20.2 - i * 1.7, 0.8, 0, 0, 1.9, -3.6, -0.6, [0, 0, 1, 1], 0xffffff); m = new THREE.Mesh(b.build(), st.mats.shaft); m.name = 'shafts'; m.renderOrder = 6; m.frustumCulled = false; st.shaft.push(m); st.scene.add(m); }
		m.position.z = z0; m.visible = true; return m;
	}
	// districts, in the story order of Track.ZONES: seven blocks each
	var ZPAT = {quay: ['quay', 'quay', 'plaza', 'quay', 'quay', 'plaza', 'quay'], oldtown: ['old', 'gate', 'old', 'old', 'gate', 'old', 'old'], canal: ['bridge', 'garden', 'bridge', 'garden', 'bridge', 'garden', 'bridge'],
		beach: ['beach', 'beach', 'beach', 'beach', 'beach', 'beach', 'beach'], lighthouse: ['point', 'point', 'mill', 'light', 'point', 'point', 'mill'], market: ['market', 'market', 'square', 'market', 'market', 'square', 'market']};
	W.home = null;   // a level's own stretch of town: these blocks over and over (set it before W.reset)
	function kindAt(i) { var Z = KC.Track.ZONES, k; if (W.home) return W.home[(i < 0 ? 0 : i) % W.home.length]; if (i < 0) return 'quay'; k = ZPAT[Z[((i / 7) | 0) % Z.length]][i % 7] || 'quay'; return R[k] ? k : 'quay'; }

	/* ---------- streaming ---------- */
	function fill(i) {
		var S = new Block(i, KC.rand((st.seed * 131 + i * 977 + 7) >>> 0)), k = kindAt(i);
		S.kind = k; R[k](S, kindAt(i - 1), kindAt(i + 1)); st.placed.push(S);
	}
	function empty(S) { for (var k = 0; k < S.ids.length; k++) T.remove(S.ids[k]); if (S.shaft) S.shaft.visible = false; }
	W.reset = function (seed) { for (var k = 0; k < st.placed.length; k++) empty(st.placed[k]); st.placed.length = 0; st.seed = seed || 1; last = ''; };

	W.init = function (scene, mats, quality) {
		st.scene = scene; st.mats = mats; st.q = quality;
		st.sky = L.makeSky(); st.sky.name = 'sky'; st.sky.layers.enable(1); scene.add(st.sky);   // layer 1 = what the water mirrors
		st.sea = L.makeSea(quality); st.sea.name = 'sea'; scene.add(st.sea);
	};
	// textures and models, then the batches. Resolves when the first street stands.
	W.build = function (onProgress) {
		var n = 0, N = 10, packs = ['town', 'props', 'bay', 'nature', 'street'];
		return Promise.all([T.load(packs, function () { n++; if (onProgress) onProgress(Math.min(0.95, n / N)); }), L.skyReady]).then(function () {
			var g, i;
			T.build(st.scene, 260, ['town']); T.build(st.scene, 760, ['props']); T.build(st.scene, 160, ['bay']); T.build(st.scene, 760, ['nature']); T.build(st.scene, 420, ['street']);   // street: what obstacles.js and pickups.js put on the lanes
			for (g in T.batches) if (/^bay:/.test(g)) T.batches[g].layers.enable(1);   // the harbour is mirrored; the street behind the quay never shows in the water
			for (i = 0; i < 7; i++) st.gulls.push({id: T.add('gull_body', mat(0, -50, 0), undefined, undefined, 1), cx: -24 + ((i * 7.3) % 30), cy: 9 + ((i * 3.7) % 9), cz: -20 - i * 15, r: 6 + ((i * 2.9) % 8), a: i * 1.9, sp: (0.3 + (i % 3) * 0.1) * (i % 2 ? 1 : -1)});
			for (i = 0; i < 2; i++) st.isles.push({id: T.add('isle', mat(0, -90, 0), undefined, undefined, FAR.isle), k: i});
			shafts(0).visible = false;   // made now, so its shader is compiled behind the loading screen
			st.stage = T.add('podium', mat(0, -9, 0), undefined, undefined, 1); T.show(st.stage, false);
			T.setEnv(L.envTex, L.ENV_K);
			st.built = true; W.setQuality(st.q); W.reset(1); if (onProgress) onProgress(1);
		});
	};
	var P = 420;   // the headlands across the bay drift by slowly and come round again
	W.update = function (dt, t, focusZ, cam) {
		if (!st.built) return;
		var i0 = Math.floor(-focusZ / SEG) - 1, i1 = i0 + 1 + st.reach, i, k, S, b, g, a, n, u, o;
		for (k = st.placed.length - 1; k >= 0; k--) { S = st.placed[k]; if (S.i < i0 || S.i > i1) { empty(S); st.placed.splice(k, 1); } }
		n = 0;
		for (i = i0; i <= i1; i++) {
			for (S = null, k = 0; k < st.placed.length; k++) if (st.placed[k].i === i) { S = st.placed[k]; break; }
			if (!S) { fill(i); n = 1; }
		}
		u = st.sea.material.uniforms;
		if (n || u.uZ0.value !== -i0 * SEG) {
			u.uZ0.value = -i0 * SEG;
			for (i = 0; i < 9; i++) { for (S = null, k = 0; k < st.placed.length; k++) if (st.placed[k].i === Math.min(i1, i0 + i)) S = st.placed[k]; if (S) u.uShore.value[i].set(S.shore[0], S.shore[1]); }
		}
		for (k = 0; k < st.placed.length; k++) for (S = st.placed[k], i = 0; i < S.boats.length; i++) {
			b = S.boats[i]; if (focusZ - b.z > 150 || focusZ - b.z < -30) continue;
			T.move(b.id, mat(b.x, SEA + Math.sin(t * 1.1 + b.ph) * 0.06, b.z, b.ry + Math.sin(t * 0.37 + b.ph) * 0.03, 1, Math.sin(t * 0.8 + b.ph) * 0.03 * b.k, Math.sin(t * 1.05 + b.ph * 1.7) * 0.05 * b.k));
		}
		if (st.flockT > 0) st.flockT -= dt;
		for (i = 0; i < st.gulls.length; i++) {
			g = st.gulls[i]; g.a += g.sp * dt; a = g.a;
			if (st.flockT > 0) { k = 1 - st.flockT / 5; n = Math.abs(i - 3); T.move(g.id, mat((i - 3) * 1.3, 5.6 - Math.sin(k * Math.PI) * 1.7 + n * 0.22, focusZ + 14 - k * 95 + n * 1.3, Math.PI, 1, 0, Math.sin(t * 3 + i) * 0.12)); continue; }   // the whole flock swoops down the street in a V
			T.move(g.id, mat(g.cx + Math.cos(a) * g.r, g.cy + Math.sin(a * 1.7) * 1.2, focusZ + g.cz + Math.sin(a) * g.r, Math.atan2(-Math.sin(a) * g.sp, Math.cos(a) * g.sp), 1, 0, 0.35 * (g.sp > 0 ? -1 : 1)));
		}
		for (i = 0; i < st.isles.length; i++) {
			o = cam.position.z * -0.12 + i * P / 2; o = ((o % P) + P) % P;
			T.move(st.isles[i].id, mat(cam.position.x - 120 - i * 45, SEA, cam.position.z - 235 + o * 0.42, HP + 0.35, 1.25));
		}
		st.sky.position.copy(cam.position); st.sea.position.x = cam.position.x; st.sea.position.z = cam.position.z;
		T.lod(cam, 14, st.reach * SEG);
	};
	// how high to fly at z (the balloon ride lifts over the old town gate)
	W.skyY = function (z) {
		var k, s, zz, e = 0, d;
		for (k = 0; k < st.placed.length; k++) {
			s = st.placed[k].sky; if (!s) continue;
			zz = z - st.placed[k].z0; d = zz > s.z0 ? zz - s.z0 : zz < s.z1 ? s.z1 - zz : 0;
			if (d < 16) e = Math.max(e, s.y * KC.smooth(1 - d / 16));
		}
		return 7 + e;
	};
	// a rooftop near z where the cat can show herself: {x, y, z} or null
	W.roofSpot = function (z) {
		var k, S, i, r, best = null, bd = 1e9, d;
		for (k = 0; k < st.placed.length; k++) for (S = st.placed[k], i = 0; i < S.roofs.length; i++) { r = S.roofs[i]; d = Math.abs(S.z0 + r.z - z); if (d < bd) { bd = d; best = W._spot; best.x = r.x; best.y = r.y; best.z = S.z0 + r.z; } }
		return best;
	};
	W._spot = {x: 0, y: 0, z: 0};
	W.setQuality = function (q) {
		var t = L.TIERS[q], m = st.sea && st.sea.material;
		st.q = q; st.reach = t.reach;
		if (m) { m.defines = q === 'low' ? {} : {KC_HI: 1}; m.uniforms.uFogNear.value = W.fog(q)[0]; m.uniforms.uFogFar.value = W.fog(q)[1]; m.needsUpdate = true; }
		if (st.built) { T.setLods(t.lods[0], t.lods[1]); T.setRise(t.reach * SEG - 44, t.reach * SEG); T.shadow(t.shadow); }
	};
	// surprise: the gulls come swooping down the street for five seconds
	W.flock = function () { st.flockT = 5; };
	// fog [near, far]: hides where new blocks appear
	W.fog = function (q) { return q === 'low' ? [70, 145] : q === 'medium' ? [90, 192] : q === 'high' ? [105, 240] : [120, 285]; };
	// time of day, 0 morning .. 2 sunset (see Look.applyTime)
	W.setTime = function (k, lights, post) { L.applyTime(k, {scene: st.scene, lights: lights, mats: st.mats, sky: st.sky, sea: st.sea, post: post}); };
	W.mirror = function (on) { st.sea.visible = !on; };
	// k 0..1: the showroom podium rises out of the street
	W.showStage = function (k) { if (!st.built) return; k = +k || 0; st.stageK = k; T.show(st.stage, k > 0.01); if (k > 0.01) T.move(st.stage, m4.compose(v3.set(0, 0, st.stageZ || 0), q4.identity(), s3.set(0.66, 0.66 * k, 0.66))); };
	W.setStageZ = function (z) { st.stageZ = z; };
	W.info = function () { return {rows: T.count(), blocks: st.placed.map(function (S) { return S.i + S.kind + ':' + S.ids.length; }).join(' ')}; };
	W.dispose = function () {
		[st.sky, st.sea].concat(st.shaft).forEach(function (m) { if (m) { m.parent && m.parent.remove(m); m.geometry.dispose(); if (m.material !== st.mats.shaft) m.material.dispose(); } });
		if (st.sky) st.sky.material.uniforms.tCl.value.dispose();
		if (st.sea) st.sea.material.uniforms.tWave.value.dispose();
		T.dispose(); st.placed = []; st.gulls = []; st.isles = []; st.shaft = []; st.built = false;
	};
})();
