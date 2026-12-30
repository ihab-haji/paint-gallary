/* Kitty Chase — obstacles: the models for everything the track puts in a lane, drawn as one InstancedMesh per kind.
   Visual language: red/white stripes = obstacle; sunflower yellow with white chevrons = a safe way (ramps, bus roof walkway,
   the "slide under" panel); vehicles are saturated toy colours. Each model's origin is its near edge (z = 0), it extends to -len. */
(function () {
	'use strict';
	var KC = window.KC, THREE = window.THREE, L = KC.Look, PAL = L.PAL, U = L.U;
	var O = KC.Obstacles = {};
	var GLASS = 0x2c5f7c, TYRE = 0x2a3038;
	var TINT = {
		van: [0xff6b5a, 0xffc531, 0x58b7e8, 0xfffaf0, 0x7fd6a8, 0xc9a9f2], bus: [0x1aa39a, 0xff5a4d, 0x2f7fb5, 0xffb020, 0x1aa39a, 0x8a5fb0],
		truck: [0x2f7fb5, 0xff6b5a, 0x3f8f5a, 0xffc531, 0x1aa39a, 0xfffaf0]
	};
	var CAP = {barrier: 28, bar: 18, crates: 14, crates2: 14, roll: 10, gull: 10, swing: 8, draw: 12, stall: 14, van: 14, bus: 12, truck: 8, rampBus: 8, rampTruck: 8};
	var PAINT = {van: 1, bus: 1, truck: 1};   // clear-coated car paint; the rest is wood, canvas and painted metal
	var st = {meshes: {}, lists: {}, dirty: true, scene: null};
	var m4 = new THREE.Matrix4(), v3 = new THREE.Vector3(), q0 = new THREE.Quaternion(), qPi = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI), s1 = new THREE.Vector3(1, 1, 1), s0 = new THREE.Vector3(0, 0, 0), col = new THREE.Color();

	function wheel(b, x, y, z, r, w) {
		var s = x < 0 ? -1 : 1;
		b.cyl(r, r, w, s < 0 ? x : x - w, y, z, TYRE, {rz: -Math.PI / 2, seg: 10, cap: 2}); b.cyl(r * 0.5, r * 0.5, 0.03, s < 0 ? x - 0.03 : x, y, z, 0xf4f1ea, {rz: -Math.PI / 2, seg: 8, cap: 2});
	}
	function hazard(b, x, y, z, hw, hh, face) { b.color(0xffffff); b.plane(x, y, z, face * hw, 0, 0, 0, hh, 0, L.band('hazard', 0, hw * 2 * U.hazard)); }
	// a stack of market crates: [x, y, z, turn, fruit colour or 0] each, with a strip of hazard tape so it reads as "go round"
	function crateStack(list) {
		return function (b) {
			var K = KC.World.kit, i, c;
			for (i = 0; i < list.length; i++) { c = list[i]; b.push(c[0], c[1], c[2], c[3]); K.crate(b, null, 0, 0, 0, 1.13, c[4] || null); b.pop(); }
			hazard(b, 0, 0.3, -0.06, 0.92, 0.07, 1); hazard(b, 0, 0.3, -1.54, 0.92, 0.07, -1);
		};
	}
	var GEO = {
		barrier: function (b) {
			var s;
			for (s = -1; s <= 1; s += 2) { b.box(0.09, 0.78, 0.09, s * 0.86, 0, -0.25, 0xfffaf0, {r: 0.02, rx: 0.3}); b.box(0.09, 0.78, 0.09, s * 0.86, 0, -0.25, null, {r: 0.02, rx: -0.3}); b.sphere(0.1, s * 0.86, 0.82, -0.25, 0xffb020, {seg: 6, rings: 4}); }
			b.box(2.1, 0.36, 0.1, 0, 0.36, -0.25, 0xfffaf0, {r: 0.03}); hazard(b, 0, 0.54, -0.195, 1.03, 0.16, 1); hazard(b, 0, 0.54, -0.305, 1.03, 0.16, -1);
			b.box(2.0, 0.1, 0.08, 0, 0.1, -0.25, 0xff4338, {r: 0.02});
		},
		bar: function (b) {
			var s, i;
			for (s = -1; s <= 1; s += 2) { b.cyl(0.24, 0.28, 0.12, s * 1.13, 0, -0.2, TYRE, {seg: 10}); for (i = 0; i < 5; i++) b.cyl(0.07, 0.07, 0.5, s * 1.13, 0.1 + i * 0.5, -0.2, i % 2 ? 0xfffaf0 : 0xff4338, {seg: 7, cap: i === 4 ? 1 : 0}); b.sphere(0.11, s * 1.13, 2.64, -0.2, 0xffb020, {seg: 6, rings: 4}); }
			b.box(2.2, 1.4, 0.07, 0, 1.02, -0.2, 0xfffaf0, {r: 0.03});
			hazard(b, 0, 2.27, -0.16, 1.08, 0.13, 1); hazard(b, 0, 1.17, -0.16, 1.08, 0.13, 1); hazard(b, 0, 2.27, -0.24, 1.08, 0.13, -1); hazard(b, 0, 1.17, -0.24, 1.08, 0.13, -1);
			// the yellow panel with arrows pointing down: go under
			b.color(0xffffff); b.plane(-0.5, 1.72, -0.16, 0, -0.4, 0, 0.45, 0, 0, L.band('chev', 0, 0.8 * U.chev)); b.plane(0.5, 1.72, -0.16, 0, -0.4, 0, 0.45, 0, 0, L.band('chev', 0, 0.8 * U.chev));
			b.box(2.0, 0.82, 0.02, 0, 1.31, -0.245, 0xffc531, {r: 0});
		},
		crates: crateStack([[-0.46, 0, -0.42, 0.06, 0], [0.46, 0, -0.44, -0.05, 0], [-0.45, 0, -1.17, -0.04, 0], [0.47, 0, -1.15, 0.08, 0], [-0.3, 0.57, -0.5, 0.22, 0], [0.42, 0.57, -1.05, -0.3, 0xe5483f], [0.05, 1.14, -0.72, 0.5, 0xff9a2e]]),
		crates2: crateStack([[-0.46, 0, -0.44, -0.07, 0], [0.46, 0, -0.42, 0.04, 0], [-0.46, 0, -1.16, 0.05, 0], [0.45, 0, -1.17, -0.09, 0], [0.34, 0.57, -0.46, -0.18, 0], [-0.36, 0.57, -1.1, 1.45, 0x7ec850], [-0.38, 0.57, -0.4, 0.12, 0xffd84a], [0.3, 1.14, -0.62, -0.4, 0xb65fcf]]),
		// a barrel rolling down the lane (drawn centred, so it can turn): warning-red hoops, a white bung that shows the roll
		roll: function (b) {
			var i;
			b.cyl(0.36, 0.36, 1.5, -0.75, 0, 0, 0xc98b4e, {rz: -Math.PI / 2, seg: 12, cap: 2}); b.cyl(0.4, 0.4, 0.9, -0.45, 0, 0, 0xd9a05e, {rz: -Math.PI / 2, seg: 12, cap: 0});
			for (i = -1; i <= 1; i++) b.cyl(0.412, 0.412, 0.1, i * 0.5 - 0.05, 0, 0, i ? 0xff4338 : 0xfffaf0, {rz: -Math.PI / 2, seg: 12, cap: 0});
			for (i = -1; i <= 1; i += 2) b.cyl(0.2, 0.2, 0.03, i < 0 ? -0.78 : 0.75, 0, 0, 0xfffaf0, {rz: -Math.PI / 2, seg: 10, cap: 2});
			b.box(0.34, 0.07, 0.2, 0.25, 0.37, 0, 0xfffaf0, {r: 0.02}); b.box(0.2, 0.07, 0.34, -0.3, -0.44, 0, 0xfffaf0, {r: 0.02});
		},
		// a gull swooping low (it flies toward +z once turned round): white, grey wing tips, and a red neckerchief in the "obstacle" colour
		gull: function (b) {
			var s;
			b.sphere(0.3, 0, 1.6, -0.35, 0xfffaf0, {seg: 9, rings: 6, sz: 1.7, sy: 0.85}); b.sphere(0.19, 0, 1.74, -0.82, 0xfffaf0, {seg: 8, rings: 5});
			b.cyl(0, 0.06, 0.24, 0, 1.72, -0.98, 0xffa020, {rx: -Math.PI / 2, seg: 6}); b.cyl(0.215, 0.2, 0.1, 0, 1.56, -0.7, 0xff4338, {seg: 8, cap: 0});
			for (s = -1; s <= 1; s += 2) {
				b.sphere(0.035, s * 0.1, 1.8, -0.95, 0x1d2630, {seg: 5, rings: 3});
				b.box(0.74, 0.05, 0.44, s * 0.5, 1.66, -0.4, 0xf4f6f8, {r: 0.02, rz: s * 0.3}); b.box(0.36, 0.045, 0.3, s * 0.98, 1.84, -0.36, 0x93a1ae, {r: 0.02, rz: s * -0.12});
			}
			b.box(0.26, 0.04, 0.4, 0, 1.62, 0.1, 0xf4f6f8, {r: 0.015});
		},
		// a hanging sign on two chains that swings in from the next lane: the same "go under" panel as the scaffold bar
		swing: function (b) {
			var s;
			for (s = -1; s <= 1; s += 2) b.box(0.035, 4.4, 0.035, s * 0.8, 2.3, -0.2, TYRE, {r: 0});
			b.box(2.2, 1.3, 0.09, 0, 1.03, -0.2, 0xfffaf0, {r: 0.04});
			hazard(b, 0, 2.2, -0.15, 1.08, 0.12, 1); hazard(b, 0, 1.16, -0.15, 1.08, 0.12, 1); hazard(b, 0, 2.2, -0.25, 1.08, 0.12, -1); hazard(b, 0, 1.16, -0.25, 1.08, 0.12, -1);
			b.color(0xffffff); b.plane(-0.5, 1.68, -0.15, 0, -0.38, 0, 0.45, 0, 0, L.band('chev', 0, 0.8 * U.chev)); b.plane(0.5, 1.68, -0.15, 0, -0.38, 0, 0.45, 0, 0, L.band('chev', 0, 0.8 * U.chev));
			b.box(2.0, 0.8, 0.02, 0, 1.28, -0.255, 0xffc531, {r: 0});
		},
		// one lane's width of a drawbridge lip (it rises as the runner comes near): planks on top, hazard stripes on the face
		draw: function (b) {
			b.box(2.4, 0.62, 0.66, 0, 0, -0.36, 0xb98552, {r: 0.05, g: 0.85});
			b.color(0xffffff); b.plane(0, 0.624, -0.36, 1.16, 0, 0, 0, 0, -0.3, L.band('plank', 0, 2.3 * U.plank));
			hazard(b, 0, 0.34, -0.026, 1.17, 0.2, 1); b.box(2.4, 0.09, 0.1, 0, 0.6, -0.06, 0xff4338, {r: 0.03});
		},
		stall: function (b) {
			var K = KC.World.kit, i, s;
			b.box(1.8, 0.75, 1.7, 0, 0.55, -1.0, 0xe2c9a0, {r: 0.06, g: 0.85}); b.box(1.9, 0.08, 1.8, 0, 1.3, -1.0, PAL.wood, {r: 0.02});
			for (s = -1; s <= 1; s += 2) { b.cyl(0.5, 0.5, 0.1, s < 0 ? -1.0 : 0.9, 0.5, -1.0, PAL.woodDark, {rz: -Math.PI / 2, seg: 12, cap: 2}); b.cyl(0.12, 0.12, 0.14, s < 0 ? -1.02 : 0.88, 0.5, -1.0, 0xffc531, {rz: -Math.PI / 2, seg: 8, cap: 2});
				b.box(0.07, 1.0, 0.07, s * 0.85, 1.3, -0.25, 0xfffaf0, {r: 0.015}); b.box(0.07, 1.0, 0.07, s * 0.85, 1.3, -1.75, null, {r: 0.015}); }
			for (i = 0; i < 5; i++) b.sphere(0.27, -0.55 + (i % 3) * 0.55, 1.5 + (i > 2 ? 0.3 : 0), -0.75 - (i % 2) * 0.5 - (i > 2 ? 0.2 : 0), i % 2 ? 0x5fae4e : 0x7ec850, {seg: 8, rings: 5, sx: 1.15});
			b.push(0, 0, -1.9); K.awning(b, 0, 2.5, 2.1, 1.9, 0.3, 'awnR', 0xff5a4d); b.pop();
			hazard(b, 0, 0.92, -0.14, 0.9, 0.12, 1); hazard(b, 0, 0.92, -1.86, 0.9, 0.12, -1);
			b.box(0.08, 0.08, 0.7, 0, 0.5, -0.1, PAL.woodDark, {r: 0.02});
		},
		van: function (b) {
			var s, i;
			b.aux1(1); b.box(1.9, 1.13, 4.5, 0, 0.32, -2.3, 0xffffff, {r: 0.16, g: 0.88}); b.box(1.86, 1.12, 2.95, 0, 1.0, -1.52, 0xffffff, {r: 0.14}); b.box(1.8, 0.14, 1.5, 0, 1.97, -3.5, 0xffffff, {r: 0.05});
			b.aux1(0); b.box(1.74, 0.66, 1.34, 0, 1.36, -3.55, GLASS, {r: 0.08});
			b.box(1.94, 0.22, 0.2, 0, 0.26, -4.5, 0xf4f1ea, {r: 0.06}); b.box(1.0, 0.26, 0.06, 0, 0.82, -4.56, TYRE, {r: 0.02});
			for (s = -1; s <= 1; s += 2) { b.color(0xfff3b0, 3.2).sphere(0.15, s * 0.64, 0.98, -4.52, null, {seg: 8, rings: 5, sz: 0.5}); b.box(0.2, 0.3, 0.06, s * 0.78, 0.95, 0, 0xff4338, {r: 0.02}); b.box(0.04, 0.12, 0.3, s * 0.96, 1.5, -3.0, 0xf4f1ea, {r: 0.01});
				b.push(s * 0.945, 1.55, -1.5, s * Math.PI / 2); b.disc(0.4, L.uv('sign2'), 0xffffff, 14); b.pop(); b.box(0.03, 0.12, 4.3, s * 0.955, 0.8, -2.3, 0xf4f1ea, {r: 0}); }
			b.box(1.94, 0.26, 0.2, 0, 0.26, -0.04, 0xf4f1ea, {r: 0.06}); hazard(b, 0, 0.39, 0.065, 0.92, 0.1, 1); b.box(0.03, 1.5, 0.03, 0, 0.6, 0.01, TYRE, {r: 0}); b.box(0.16, 0.05, 0.04, 0.14, 1.2, 0.02, 0xf4f1ea, {r: 0});
			for (i = 0; i < 2; i++) for (s = -1; s <= 1; s += 2) wheel(b, s * 0.98, 0.38, i ? -3.55 : -0.95, 0.38, 0.26);
		},
		bus: function (b) {
			var s, i, k;
			b.aux1(1); b.box(2.0, 1.25, 10.9, 0, 0.35, -5.5, 0xffffff, {r: 0.18, g: 0.88}); b.box(2.0, 1.22, 10.9, 0, 1.7, -5.5, 0xffffff, {r: 0.18});
			b.aux1(0); b.box(2.05, 0.2, 10.95, 0, 1.53, -5.5, 0xfff6e0, {r: 0.05}); b.box(1.9, 0.13, 10.7, 0, 2.87, -5.5, 0xfff6e0, {r: 0.05});
			// the walkway on the roof: yellow with arrows = you can run here
			b.color(0xffffff); b.plane(0, 3.004, -5.5, 0, 0, -5.2, -0.5, 0, 0, L.band('chev', 0, 10.4 * U.chev));
			for (s = -1; s <= 1; s += 2) {
				b.box(0.07, 0.14, 10.5, s * 0.9, 2.98, -5.5, 0xffc531, {r: 0.02});
				for (k = 0; k < 8; k++) { b.box(0.04, 0.55, 1.0, s * 1.0, 0.86, -0.98 - k * 1.27, GLASS, {r: 0}); b.box(0.04, 0.6, 1.0, s * 1.0, 2.03, -0.98 - k * 1.27, null, {r: 0}); }
				b.color(0xfff3b0, 3.2).sphere(0.16, s * 0.68, 0.62, -10.93, null, {seg: 8, rings: 5, sz: 0.5}); b.box(0.22, 0.3, 0.06, s * 0.8, 0.7, 0.0, 0xff4338, {r: 0.02});
				for (i = 0; i < 3; i++) wheel(b, s * 1.03, 0.42, [-1.7, -6.6, -9.2][i], 0.42, 0.28);
			}
			for (i = 0; i < 2; i++) { k = i ? -10.96 : 0.01; b.box(1.62, 0.6, 0.05, 0, 0.9, k, GLASS, {r: 0}); b.box(1.62, 0.62, 0.05, 0, 2.02, k, null, {r: 0}); b.box(1.3, 0.24, 0.06, 0, 1.51, k, 0xffc531, {r: 0.02});
				b.box(2.04, 0.24, 0.16, 0, 0.3, i ? -10.9 : -0.05, 0xf4f1ea, {r: 0.06}); hazard(b, 0, 0.42, i ? -10.985 : 0.035, 0.96, 0.09, i ? -1 : 1); }
			b.push(0, 1.63, 0.045); b.disc(0.1, L.uv('paw'), 0xffffff, 10); b.pop();
		},
		truck: function (b) {
			var s, i;
			b.box(1.7, 0.3, 7.2, 0, 0.5, -3.7, TYRE, {r: 0.05}); b.box(2.0, 0.24, 5.2, 0, 0.91, -2.6, 0xc99a5e, {r: 0.04});
			b.color(0xffffff); b.plane(0, 1.153, -2.6, 0, 0, -2.55, -0.9, 0, 0, L.band('plank', 0, 5.1 * U.plank));
			for (s = -1; s <= 1; s += 2) { b.box(0.08, 0.2, 5.2, s * 0.96, 1.13, -2.6, 0xffc531, {r: 0.02}); for (i = 0; i < 3; i++) wheel(b, s * 1.0, 0.42, [-1.1, -3.9, -6.4][i], 0.42, 0.28);
				b.color(0xfff3b0, 3.2).sphere(0.15, s * 0.66, 0.9, -7.38, null, {seg: 8, rings: 5, sz: 0.5}); b.box(0.2, 0.24, 0.06, s * 0.8, 0.72, 0.0, 0xff4338, {r: 0.02}); b.box(0.04, 0.5, 0.9, s * 1.0, 1.42, -6.5, GLASS, {r: 0}); }
			b.aux1(1); b.box(2.0, 1.65, 2.2, 0, 0.5, -6.3, 0xffffff, {r: 0.18, g: 0.88}); b.aux1(0);
			b.box(1.62, 0.6, 0.05, 0, 1.38, -7.39, GLASS, {r: 0}); b.box(1.2, 0.44, 0.05, 0, 1.56, -5.19, GLASS, {r: 0});
			hazard(b, 0, 1.3, -5.185, 0.95, 0.11, 1);   // stripes on the back of the cab: jump it or leave the truck
			b.box(2.0, 0.22, 0.16, 0, 0.3, -7.36, 0xf4f1ea, {r: 0.06}); b.box(1.9, 0.14, 0.1, 0, 0.5, 0, 0xf4f1ea, {r: 0.03}); hazard(b, 0, 0.57, 0.055, 0.92, 0.06, 1);
		}
	};
	function rampGeo(len, h) {
		return function (b) {
			var SL = Math.sqrt(len * len + h * h), th = Math.atan2(h, len), u1 = SL * U.chev, r = L.uv('chev'), s, A, B, C, D;
			b.color(0xffffff);
			A = b.vert(-1, 0.02, 0, 0, len, h, 0, r[1]); B = b.vert(1, 0.02, 0, 0, len, h, 0, r[3]); C = b.vert(1, h, -len, 0, len, h, u1, r[3]); D = b.vert(-1, h, -len, 0, len, h, u1, r[1]); b.quadA(A, B, C, D);
			for (s = -1; s <= 1; s += 2) {
				b.color(0xe8a628); A = b.vert(s, 0, 0, s, 0, 0); B = b.vert(s, 0, -len, s, 0, 0); b.color(0xffc531); C = b.vert(s, h, -len, s, 0, 0); b.triA(A, B, C);
				b.push(s * 0.95, h / 2 + 0.03, -len / 2, 0, 1, 1, 1, th); b.box(0.1, 0.14, SL, 0, 0, 0, 0xfffaf0, {r: 0.03}); b.pop();
				b.box(0.12, h - 0.08, 0.12, s * 0.8, 0, -len + 0.12, TYRE, {r: 0.02}); b.box(0.1, h * 0.5, 0.1, s * 0.8, 0, -len * 0.5, null, {r: 0.02});
			}
			b.color(0xe8a628, 0.8); A = b.vert(-1, 0, -len, 0, 0, -1); B = b.vert(1, 0, -len, 0, 0, -1); C = b.vert(1, h, -len, 0, 0, -1); D = b.vert(-1, h, -len, 0, 0, -1); b.quadA(A, B, C, D);
			b.box(2.0, 0.06, 0.3, 0, 0, -0.12, 0xfffaf0, {r: 0.02});
		};
	}
	GEO.rampBus = rampGeo(5.5, 3.0); GEO.rampTruck = rampGeo(3, 1.15);

	O.init = function (scene, mats) {
		var k, b, im;
		st.scene = scene;
		for (k in CAP) {
			b = new L.Builder(); GEO[k](b);
			im = new THREE.InstancedMesh(b.build('aTint'), PAINT[k] ? mats.paint : mats.prop, CAP[k]);
			im.geometry.setAttribute('iTint', new THREE.InstancedBufferAttribute(new Float32Array(CAP[k] * 3).fill(1), 3));
			im.count = 0; im.frustumCulled = false; im.castShadow = true; im.receiveShadow = true; im.name = k;
			scene.add(im); st.meshes[k] = im; st.lists[k] = [];
		}
	};
	function listOf(o) { return st.lists[o.kind === 'crates' && (o.variant & 1) ? 'crates2' : o.kind]; }
	O.spawn = function (ch) { for (var i = 0, l; i < ch.obs.length; i++) { l = listOf(ch.obs[i]); if (l) l.push(ch.obs[i]); } st.dirty = true; };
	O.despawn = function (ch) { for (var k in st.lists) { var a = st.lists[k], i, n = 0; for (i = 0; i < a.length; i++) if (a[i].ch !== ch) a[n++] = a[i]; a.length = n; } st.dirty = true; };
	O.reset = function () { for (var k in st.lists) { st.lists[k].length = 0; st.meshes[k].count = 0; } st.dirty = true; };
	// knocks a small obstacle away (boost, or the first bump): it and its colliders are gone
	O.smash = function (o) { if (o.hid) return; o.hid = true; for (var i = 0; i < o.cols.length; i++) o.cols[i].dead = true; st.dirty = true; };
	// pz: where the runner is drawn. Everything that moves is a function of it (see Track.Run.update), so nothing ever jitters against him:
	// oncoming vehicles, rolling barrels and gulls drive toward him; "shift" obstacles slide or swing in from the next lane; the drawbridge lip rises.
	var qr = new THREE.Quaternion(), X1 = new THREE.Vector3(1, 0, 0);
	O.update = function (pz) {
		var T = KC.Track, k, a, im, i, o, n, t, arr, off, x, p, v;
		for (k in st.lists) {
			a = st.lists[k]; im = st.meshes[k]; n = Math.min(a.length, CAP[k]); t = TINT[k];
			for (i = 0; i < n; i++) {
				o = a[i];
				if (!st.dirty && !o.act && !o.shift && k !== 'draw') continue;
				if (o.hid) m4.compose(v3.set(0, -50, 0), q0, s0);
				else {
					v = o.ch.v; off = o.vz && o.act ? Math.max(0, o.vz * (o.zAct - pz) / v) : 0; x = o.x; s1.set(1, 1, 1);
					if (o.shift) { p = KC.clamp((o.z + v * T.SHIFT_START - pz) / (v * (T.SHIFT_START - T.SHIFT_END)), 0, 1); x += o.shift * (k === 'swing' ? Math.cos(p * 7.85) * (1 - p) : 1 - p * p * (3 - 2 * p)); }
					if (k === 'draw') s1.y = 0.1 + 0.9 * KC.smooth(KC.clamp((o.z + 36 - pz) / 14, 0, 1));
					if (k === 'roll') m4.compose(v3.set(x, 0.4, o.z + off - o.len / 2), qr.setFromAxisAngle(X1, off / 0.4), s1);
					else if (k === 'gull') m4.compose(v3.set(x, Math.sin(off * 0.9) * 0.07, o.z + off - o.len), qPi, s1);
					else m4.compose(v3.set(x, 0, o.vz ? o.z + off - o.len : o.z), o.vz ? qPi : q0, s1);
				}
				im.setMatrixAt(i, m4); im.instanceMatrix.needsUpdate = true;
				if (st.dirty && t) { col.set(t[o.tint % t.length]); arr = im.geometry.attributes.iTint.array; arr[i * 3] = col.r; arr[i * 3 + 1] = col.g; arr[i * 3 + 2] = col.b; im.geometry.attributes.iTint.needsUpdate = true; }
			}
			im.count = n;
		}
		st.dirty = false;
	};
	O.dispose = function () { for (var k in st.meshes) { st.scene.remove(st.meshes[k]); st.meshes[k].geometry.dispose(); st.meshes[k].dispose(); } st.meshes = {}; st.lists = {}; };
})();
