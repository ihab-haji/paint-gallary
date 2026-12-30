/* Kitty Chase — the world: the seaside harbour town. Modular building kits and street props are combined by seed into
   street segments (48 m each) of five biomes: harbour quay, market street, old town gate, canal bridge, beach boardwalk.
   Each segment is two merged meshes (props that cast shadows / buildings that only receive) plus a shared ground plane;
   boats and gulls are instanced. Segments are built once at load and pooled; nothing is allocated while running. */
(function () {
	'use strict';
	var KC = window.KC, THREE = window.THREE, L = KC.Look, PAL = L.PAL, U = L.U, TAU = Math.PI * 2;
	var W = KC.World = {}, SEG = W.SEG = 48;
	var FLOWERS = [0xff6f91, 0xffc531, 0xff5a4d, 0xffffff, 0xc77dff, 0xff9a4c], FLAGS = [0xff5a4d, 0xffc531, 0x1aa39a, 0xfff3dc, 0x58b7e8, 0xff8fb0];
	function pick(rng, a) { return a[(rng() * a.length) | 0]; }
	function rnd(rng, a, b) { return a + rng() * (b - a); }

	/* ---------- small kits (b = Look.Builder; everything is in the builder's current frame) ---------- */
	function flowerBox(b, rng, x, y, z, w) {
		var i, n = Math.max(3, Math.round(w / 0.24));
		b.box(w, 0.2, 0.26, x, y, z, PAL.terracotta, {r: 0.03});
		for (i = 0; i < n; i++) {
			b.sphere(0.11, x - w / 2 + (i + 0.5) * w / n, y + 0.24, z + 0.02, i % 2 ? PAL.leaf : PAL.leafDark, {seg: 5, rings: 3});
			b.sphere(0.075, x - w / 2 + (i + 0.5) * w / n + rnd(rng, -0.04, 0.04), y + 0.34, z + 0.07, pick(rng, FLOWERS), {seg: 5, rings: 3});
		}
	}
	function pot(b, rng, x, y, z, s, flowers) {
		b.lathe([[0.16 * s, 0], [0.24 * s, 0.34 * s], [0.27 * s, 0.38 * s], [0.2 * s, 0.4 * s]], 8, x, y, z, PAL.terracotta);
		b.sphere(0.26 * s, x, y + 0.56 * s, z, PAL.leaf, {seg: 6, rings: 4, sy: 0.85, g: 0.75});
		if (flowers) for (var i = 0; i < 4; i++) b.sphere(0.07 * s, x + Math.cos(i * 1.7) * 0.18 * s, y + 0.68 * s + (i % 2) * 0.08 * s, z + Math.sin(i * 1.7) * 0.18 * s, pick(rng, FLOWERS), {seg: 5, rings: 3});
	}
	function windowKit(b, rng, x, y, w, h, type, trim, accent, shutters, fbox) {
		var s;
		// about one window in four has the lamp on inside: a warm pane that glows a little
		if (rng() < 0.27) b.color(0xffe2a0, 1.5); else b.color(0xffffff);
		b.push(x, y, 0.035); b.arch(w, h, L.uv(type), null, type === 'win1' ? 1 : 0); b.pop();
		b.box(w + 0.26, 0.1, 0.2, x, y - 0.1, 0.07, trim, {r: 0.03});
		if (type !== 'win1') b.box(w + 0.18, 0.1, 0.1, x, y + h, 0.03, trim, {r: 0.03});
		if (shutters) for (s = -1; s <= 1; s += 2) {
			b.box(w * 0.5, h, 0.05, x + s * (w * 0.76 + 0.02), y, 0.06, accent, {r: 0.012, ry: -s * 0.25});
			if (!b.lod) { b.color(accent, 0.78); b.box(w * 0.5 - 0.12, h - 0.18, 0.03, x + s * (w * 0.76 + 0.02), y + 0.09, 0.085, null, {r: 0, ry: -s * 0.25}); }
		}
		if (fbox) { if (b.lod) { for (s = 2 * Math.max(3, Math.round((w + 0.1) / 0.24)); s > 0; s--) rng();   // the far version must draw the same random numbers as the near one
				b.box(w + 0.1, 0.2, 0.2, x, y - 0.32, 0.2, PAL.terracotta, {r: 0}); b.box(w, 0.14, 0.16, x, y - 0.12, 0.2, PAL.leaf, {r: 0}); } else flowerBox(b, rng, x, y - 0.32, 0.2, w + 0.1); }
	}
	function balcony(b, rng, x, y, bw, trim) {
		var i, n = b.lod ? 4 : Math.round(bw / 0.24);
		b.box(bw, 0.12, 0.85, x, y - 0.12, 0.42, trim, {r: 0.04});
		b.box(bw, 0.06, 0.06, x, y + 0.9, 0.82, PAL.dark, {r: 0.015}); b.box(0.06, 0.06, 0.8, x - bw / 2 + 0.03, y + 0.9, 0.42, PAL.dark, {r: 0}); b.box(0.06, 0.06, 0.8, x + bw / 2 - 0.03, y + 0.9, 0.42, PAL.dark, {r: 0});
		for (i = 0; i <= n; i++) b.box(0.03, 0.9, 0.03, x - bw / 2 + 0.03 + i * (bw - 0.06) / n, y, 0.82, PAL.dark, {r: 0});
		if (!b.lod) for (i = 1; i < 4; i += 2) { b.box(0.03, 0.9, 0.03, x - bw / 2 + 0.03, y, 0.82 - i * 0.2, null, {r: 0}); b.box(0.03, 0.9, 0.03, x + bw / 2 - 0.03, y, 0.82 - i * 0.2, null, {r: 0}); }
		pot(b, rng, x - bw / 2 + 0.3, y, 0.55, 0.7, true); pot(b, rng, x + bw / 2 - 0.3, y, 0.55, 0.7, true);
	}
	// striped canvas awning from the wall at height y, sloping out by dep and down by drop
	function awning(b, x, y, w, dep, drop, band, col) {
		var i, n = Math.round(w / (b.lod ? 0.5 : 0.25)), sw = w / n, x0, a, c, d, e, uv = L.band(band, 0, w * U.awn);
		b.color(0xffffff); b.plane(x, y - drop / 2, dep / 2, w / 2, 0, 0, 0, drop / 2, -dep / 2, uv);
		b.color(0xffffff, 0.6); b.plane(x, y - drop / 2 - 0.012, dep / 2, -w / 2, 0, 0, 0, drop / 2, -dep / 2, uv);
		for (i = 0; i < n; i++) {
			x0 = x - w / 2 + i * sw; b.color(i % 2 ? 0xfff8ea : col);
			b.aux1(0); a = b.vert(x0, y - drop, dep, 0, 0.2, 1); c = b.vert(x0 + sw, y - drop, dep, 0, 0.2, 1);
			b.aux1(0.22); d = b.vert(x0 + sw, y - drop - 0.17, dep, 0, 0.2, 1); e = b.vert(x0, y - drop - 0.17, dep, 0, 0.2, 1);
			b.quad2(e, d, c, a);
			b.aux1(0.3); b.tri2(e, b.vert(x0 + sw / 2, y - drop - 0.3, dep, 0, 0.2, 1), d);
		}
		b.aux1(0);
		b.box(0.04, 0.04, dep, x - w / 2 + 0.06, y - drop - 0.04, dep / 2, PAL.dark, {r: 0}); b.box(0.04, 0.04, dep, x + w / 2 - 0.06, y - drop - 0.04, dep / 2, null, {r: 0});
	}
	// round picture sign hanging from a bracket (faces up and down the street)
	function hangSign(b, x, y, n, col) {
		b.box(0.05, 0.05, 1.05, x, y, 0.52, PAL.dark, {r: 0}); b.box(0.03, 0.2, 0.03, x, y - 0.2, 0.42, null, {r: 0}); b.box(0.03, 0.2, 0.03, x, y - 0.2, 0.9, null, {r: 0});
		b.cyl(0.47, 0.47, 0.07, x - 0.035, y - 0.66, 0.66, col, {rz: -Math.PI / 2, seg: 14, cap: 0});
		b.push(x + 0.04, y - 0.66, 0.66, Math.PI / 2); b.color(0xffffff, 1.4).disc(0.47, L.uv('sign' + n), null, 14); b.pop();
		b.push(x - 0.04, y - 0.66, 0.66, -Math.PI / 2); b.color(0xffffff, 1.4).disc(0.47, L.uv('sign' + n), null, 14); b.pop();
	}
	// terracotta gable roof on a w x d rectangle centred on the current frame; ridge along X; stepped tile courses
	function roofGable(b, w, d, rh, wall) {
		var N = b.lod ? 3 : 6, ov = 0.4, x0 = -w / 2 - 0.25, x1 = w / 2 + 0.25, u1 = (x1 - x0) * U.roof, r = L.uv('roof'), s, i, ze, za, zc, ya, yc, sg, run = d / 2 + ov, ny, nz, A, B, C, D, lift = 0.08;
		for (s = 0; s < 2; s++) {
			sg = s ? -1 : 1; ze = sg * run; ny = run; nz = sg * rh;
			for (i = 0; i < N; i++) {
				za = ze * (1 - i / N); zc = ze * (1 - (i + 1) / N); ya = rh * (i / N) - rh * ov / run + lift; yc = rh * ((i + 1) / N) - rh * ov / run;
				b.color(0xffffff, i === 0 ? 0.92 : 1);
				A = b.vert(x0, ya, za, 0, ny, nz, 0, r[1]); B = b.vert(x1, ya, za, 0, ny, nz, u1, r[1]); C = b.vert(x1, yc, zc, 0, ny, nz, u1, r[3]); D = b.vert(x0, yc, zc, 0, ny, nz, 0, r[3]);
				b.quadA(A, B, C, D);
				b.color(PAL.roofDark, 0.7);   // the little step under each course
				A = b.vert(x0, ya - lift - 0.02, za, 0, 0, sg); B = b.vert(x1, ya - lift - 0.02, za, 0, 0, sg); C = b.vert(x1, ya, za, 0, 0, sg); D = b.vert(x0, ya, za, 0, 0, sg);
				b.quadA(A, B, C, D);
			}
		}
		for (s = -1; s <= 1; s += 2) {   // gable ends
			b.color(wall, 0.95);
			A = b.vert(s * w / 2, -0.25, d / 2, s, 0, 0); B = b.vert(s * w / 2, -0.25, -d / 2, s, 0, 0); C = b.vert(s * w / 2, rh - rh * ov / run - 0.04, 0, s, 0, 0);
			b.triA(A, B, C);
		}
		b.cyl(0.14, 0.14, x1 - x0 + 0.1, x0 - 0.05, rh - rh * ov / run + 0.06, 0, PAL.roofDark, {rz: -Math.PI / 2, seg: 6, cap: 2});
	}
	function flatRoof(b, rng, w, d, wall, trim) {
		var i, k = rng();
		b.box(w, 0.5, 0.2, 0, 0, d / 2 - 0.1, wall, {r: 0.05}); b.box(w, 0.5, 0.2, 0, 0, -d / 2 + 0.1, null, {r: 0.05});
		b.box(0.2, 0.5, d, -w / 2 + 0.1, 0, 0, null, {r: 0.05}); b.box(0.2, 0.5, d, w / 2 - 0.1, 0, 0, null, {r: 0.05});
		b.box(w + 0.1, 0.08, 0.3, 0, 0.5, d / 2 - 0.1, trim, {r: 0.03});
		if (k < 0.4) {   // pergola with a vine
			for (i = 0; i < 4; i++) b.box(0.1, 2.1, 0.1, (i % 2 ? 1 : -1) * (w / 2 - 0.7), 0, (i < 2 ? 1 : -1) * 1.2 + 0.6, 0xfffaf0, {r: 0.02});
			for (i = 0; i < 5; i++) b.box(w - 0.9, 0.07, 0.09, 0, 2.1, -0.9 + i * 0.75, 0xfffaf0, {r: 0});
			for (i = 0; i < 7; i++) b.sphere(rnd(rng, 0.3, 0.45), rnd(rng, -w / 2 + 0.8, w / 2 - 0.8), 2.25, rnd(rng, -0.6, 1.8), i % 2 ? PAL.leaf : PAL.leafDark, {seg: 6, rings: 3, sy: 0.6});
			for (i = 0; i < 5; i++) b.sphere(0.1, rnd(rng, -w / 2 + 0.8, w / 2 - 0.8), 2.42, rnd(rng, -0.6, 1.8), pick(rng, FLOWERS), {seg: 5, rings: 3});
		} else if (k < 0.75) {   // washing line
			b.box(0.07, 1.7, 0.07, -w / 2 + 0.6, 0, 1.4, PAL.wood, {r: 0}); b.box(0.07, 1.7, 0.07, w / 2 - 0.6, 0, 1.4, null, {r: 0});
			b.box(w - 1.2, 0.02, 0.02, 0, 1.62, 1.4, PAL.dark, {r: 0});
			for (i = 0; i < 5; i++) { var cx = -w / 2 + 1.0 + i * (w - 2) / 4, cw = rnd(rng, 0.25, 0.4), ch = rnd(rng, 0.5, 0.8); b.color(pick(rng, FLAGS));
				b.aux1(0.05); var a = b.vert(cx - cw, 1.62, 1.4, 0, 0, 1), c = b.vert(cx + cw, 1.62, 1.4, 0, 0, 1); b.aux1(0.5); b.quad2(b.vert(cx - cw, 1.62 - ch, 1.4, 0, 0, 1), b.vert(cx + cw, 1.62 - ch, 1.4, 0, 0, 1), c, a); }
			b.aux1(0);
			b.cyl(0.5, 0.5, 0.9, w / 4, 0.3, -1.6, 0xf4f1ea, {seg: 10}); b.cyl(0.0, 0.52, 0.25, w / 4, 1.2, -1.6, PAL.metal, {seg: 10});
		} else {   // roof garden with a parasol
			for (i = 0; i < 3; i++) pot(b, rng, -w / 2 + 0.7 + i * 0.9, 0, -d / 2 + 0.7, 1.2, true);
			parasol(b, w / 4, 0, 0.8, pick(rng, FLAGS), 1.0);
		}
		b.box(0.6, 1.0, 0.6, -w / 4, 0, -d / 4, wall, {r: 0.05}); b.box(0.72, 0.1, 0.72, -w / 4, 1.0, -d / 4, PAL.terracotta, {r: 0.03});
	}
	function parasol(b, x, y, z, col, s) {
		var i, a0, a1, c, p, q, R = 1.35 * s, hy = y + 2.25 * s;
		b.cyl(0.03, 0.035, 2.5 * s, x, y, z, 0xf4f1ea, {seg: 5, cap: 0});
		for (i = 0; i < 8; i++) {
			a0 = i / 8 * TAU; a1 = (i + 1) / 8 * TAU; b.color(i % 2 ? 0xfff8ea : col);
			c = b.vert(x, hy + 0.42 * s, z, 0, 1, 0); p = b.vert(x + Math.cos(a0) * R, hy, z + Math.sin(a0) * R, Math.cos(a0) * 0.4, 0.9, Math.sin(a0) * 0.4); q = b.vert(x + Math.cos(a1) * R, hy, z + Math.sin(a1) * R, Math.cos(a1) * 0.4, 0.9, Math.sin(a1) * 0.4);
			b.tri2(c, p, q);
			b.aux1(0.25); b.quad2(b.vert(x + Math.cos(a0) * R, hy - 0.14 * s, z + Math.sin(a0) * R, Math.cos(a0), 0.2, Math.sin(a0)), b.vert(x + Math.cos(a1) * R, hy - 0.14 * s, z + Math.sin(a1) * R, Math.cos(a1), 0.2, Math.sin(a1)), q, p); b.aux1(0);
		}
		b.sphere(0.06 * s, x, hy + 0.46 * s, z, 0xf4f1ea, {seg: 5, rings: 3});
	}
	function vine(b, rng, x, y0, y1, z) {
		var i, n = Math.round((y1 - y0) / 0.42), y;
		for (i = 0; i < n; i++) { y = y0 + i * (y1 - y0) / n; b.sphere(rnd(rng, 0.26, 0.42), x + rnd(rng, -0.3, 0.3), y, z, i % 2 ? PAL.leaf : PAL.leafDark, {seg: 6, rings: 3, sz: 0.45, g: 0.8}); if (i % 2) b.sphere(0.08, x + rnd(rng, -0.3, 0.3), y + 0.1, z + 0.16, pick(rng, FLOWERS), {seg: 5, rings: 3}); }
	}
	function doorKit(b, x, n) {
		b.box(1.55, 0.13, 0.5, x, 0, 0.2, PAL.stone, {r: 0.04});
		b.push(x, 0.13, 0.045); b.arch(1.2, 2.45, L.uv('door' + n), 0xffffff, n === 0 ? 1 : 0); b.pop();
		b.box(0.07, 0.07, 0.3, x + 0.85, 2.3, 0.15, PAL.dark, {r: 0}); b.color(0xfff1c0, 2.6).cyl(0.11, 0.07, 0.22, x + 0.85, 2.0, 0.3, null, {seg: 6}); b.cyl(0.0, 0.14, 0.1, x + 0.85, 2.22, 0.3, PAL.dark, {seg: 6});
	}
	/* a town house. Local frame: the facade is the plane z = 0 facing +Z, the body goes back to -depth. Returns the roof height. */
	function house(b, rng, w, floors, o) {
		o = o || {};
		var H0 = 3.3, HF = 2.85, h = H0 + (floors - 1) * HF, d = o.depth || 7, wall = o.wall || pick(rng, PAL.pastel), trim = rng() < 0.7 ? 0xfffaf0 : 0xf3e6cc, acc = pick(rng, PAL.accent),
			i, f, n, x, y, shop = o.shop === undefined ? (rng() < 0.62 ? (rng() * 4) | 0 : -1) : o.shop, wt = pick(rng, ['win0', 'win1', 'win3', 'win4', 'win0']), sh = rng() < 0.75, top;
		b.box(w, h, d, 0, 0, -d / 2, wall, {r: 0.1, g: 0.82});
		b.box(w + 0.08, 0.6, 0.14, 0, 0, 0, PAL.stone, {r: 0.04});
		b.box(w + 0.1, 0.16, 0.2, 0, H0 - 0.12, 0.02, trim, {r: 0.04});
		b.box(w + 0.34, 0.28, d + 0.34, 0, h - 0.06, -d / 2, trim, {r: 0.07});
		if (shop >= 0 && w >= 5) {
			var sx = -w / 2 + 2.2, frameC = [0xd9734a, 0xff8fb0, 0x2f7fb5, 0x3f8f5a][shop], bi = (rng() * 3) | 0;
			b.push(sx, 0.62, 0.06); b.arch(3.3, 2.15, L.uv('shop' + shop), 0xffffff, 0); b.pop();
			b.box(3.66, 0.2, 0.16, sx, 2.74, 0.06, frameC, {r: 0.04}); b.box(0.18, 2.16, 0.14, sx - 1.74, 0.6, 0.05, null, {r: 0.04}); b.box(0.18, 2.16, 0.14, sx + 1.74, 0.6, 0.05, null, {r: 0.04});
			awning(b, sx, 3.12, 4, 1.5, 0.6, ['awnR', 'awnT', 'awnY'][bi], [0xff5a4d, 0x1aa39a, 0xffc531][bi]);
			hangSign(b, Math.min(w / 2 - 0.3, sx + 2.3), 4.1, shop, frameC);
			if (w >= 6) doorKit(b, Math.min(w / 2 - 0.9, sx + 2.9), 1 + ((rng() * 2) | 0));
		} else {
			var dx = rnd(rng, -0.6, 0.6);
			doorKit(b, dx, (rng() * 3) | 0);
			for (i = -1; i <= 1; i += 2) if (Math.abs(i * (w / 2 - 1.3) - dx) > 1.55) windowKit(b, rng, i * (w / 2 - 1.3), 1.15, 1.0, 1.45, wt, trim, acc, sh, rng() < 0.5);
			if (rng() < 0.5) { b.push(dx - 1.25, 1.55, 0.03); b.arch(0.62, 0.62, L.uv(rng() < 0.6 ? 'poster' : 'tiles'), 0xffffff, 0); b.pop(); }
			if (rng() < 0.6) pot(b, rng, dx + 1.15, 0, 0.45, 1.1, true);
		}
		n = Math.max(2, Math.floor(w / 2.3));
		for (f = 1; f < floors; f++) {
			y = H0 + (f - 1) * HF + 0.78;
			for (i = 0; i < n; i++) {
				x = (i + 0.5) / n * w - w / 2;
				if (rng() < 0.2 && w / n > 2.1) { windowKit(b, rng, x, y - 0.62, 1.1, 2.05, 'win2', trim, acc, false, false); balcony(b, rng, x, y - 0.62, 1.9, trim); }
				else windowKit(b, rng, x, y, 1.0, 1.45, wt, trim, acc, sh, rng() < 0.3);
			}
		}
		i = rng();
		if (i < 0.52) { var rh = rnd(rng, 1.3, 1.9); b.push(0, h + 0.22, -d / 2); roofGable(b, w + 0.2, d + 0.2, rh, wall); b.pop(); top = h + rh;
			b.box(0.55, 1.5, 0.55, rnd(rng, -w / 3, w / 3), h + 0.5, -d * 0.72, wall, {r: 0.05}); }
		else if (i < 0.68) { b.push(0, h + 0.22, -d / 2, Math.PI / 2); roofGable(b, d + 0.2, w + 0.2, rnd(rng, 1.5, 2.1), wall); b.pop(); top = h + 1.6;
			b.push(0, h + 0.75, 0.3); b.disc(0.4, L.uv('win4'), 0xffffff, 12); b.pop(); }
		else { b.push(0, h + 0.2, -d / 2); flatRoof(b, rng, w, d, wall, trim); b.pop(); top = h + 0.25; }
		if (rng() < 0.3) vine(b, rng, (rng() < 0.5 ? -1 : 1) * (w / 2 - 0.25), 0.4, h - 0.6, 0.1);
		b.cyl(0.05, 0.05, h - 0.3, w / 2 - 0.12, 0.1, 0.08, PAL.metal, {seg: 5, cap: 0});
		// the side wall you see coming down the street
		if (o.near && floors > 2) { b.push(o.near * w / 2, 0, -d / 2, o.near * Math.PI / 2); windowKit(b, rng, 0, h - 2.1, 0.9, 1.3, 'win4', trim, acc, true, false); b.pop(); }
		return top;
	}
	function lamp(b, rng, x, z, side) {
		var i, bx = x - side * 0.5;
		b.cyl(0.15, 0.2, 0.5, x, 0, z, PAL.dark, {seg: 8}); b.cyl(0.05, 0.07, 4.3, x, 0.5, z, null, {seg: 6, cap: 0}); b.sphere(0.1, x, 4.85, z, null, {seg: 6, rings: 3});
		b.box(0.9, 0.05, 0.05, x + side * 0.45, 4.6, z, null, {r: 0}); b.box(0.04, 0.26, 0.04, x + side * 0.85, 4.34, z, null, {r: 0});
		b.cyl(0.02, 0.24, 0.16, x + side * 0.85, 4.28, z, null, {seg: 6}); b.color(0xfff3c4, 3.4).cyl(0.19, 0.11, 0.34, x + side * 0.85, 3.94, z, null, {seg: 6, cap: 0}); b.cyl(0.12, 0.12, 0.05, x + side * 0.85, 3.9, z, PAL.dark, {seg: 6, cap: 2});
		b.box(0.55, 0.04, 0.04, x - side * 0.27, 3.7, z, null, {r: 0});
		b.sphere(0.26, bx, 3.3, z, PAL.wood, {seg: 7, rings: 4, sy: 0.7});
		for (i = 0; i < 6; i++) { b.sphere(0.13, bx + Math.cos(i) * 0.17, 3.44, z + Math.sin(i) * 0.17, i % 2 ? PAL.leaf : PAL.leafDark, {seg: 5, rings: 3}); b.aux1(0.25); b.sphere(0.09, bx + Math.cos(i + 0.5) * 0.22, 3.5 - (i % 3) * 0.22, z + Math.sin(i + 0.5) * 0.22, pick(rng, FLOWERS), {seg: 5, rings: 3}); b.aux1(0); }
	}
	function palm(b, rng, x, z, h) {
		var seg = 5, sl = h / seg, px = x, py = 0, pz = z, tilt = 0, dt = rnd(rng, -0.09, 0.09), i, j, k, n = 9, yaw, len, t, al, hy, wd, c, l, r, pc, pl, pr;
		for (i = 0; i < seg; i++) {
			tilt += dt;
			b.cyl(0.2 - (i + 1) * 0.018, 0.2 - i * 0.018 + 0.02, sl + 0.04, px, py, pz, i % 2 ? 0xb89263 : 0xa8814f, {rz: tilt, seg: 7, cap: 0});
			px -= Math.sin(tilt) * sl; py += Math.cos(tilt) * sl;
		}
		for (i = 0; i < 3; i++) b.sphere(0.14, px + Math.cos(i * 2.1) * 0.2, py - 0.12, pz + Math.sin(i * 2.1) * 0.2, 0x8a5a33, {seg: 5, rings: 3});
		for (k = 0; k < n; k++) {
			yaw = k / n * TAU + rnd(rng, -0.2, 0.2); len = rnd(rng, 2.1, 2.9);
			b.push(px, py, pz, yaw);
			for (j = 0; j <= 5; j++) {
				t = j / 5; al = t * len * (1 - t * 0.18); hy = Math.sin(t * 2.0) * len * 0.3 - t * t * len * 0.62 + (k % 2) * 0.12 * (1 - t); wd = 0.36 * (t < 0.3 ? 0.45 + t / 0.3 * 0.55 : (1 - t) / 0.7 + 0.04);
				b.aux1(t * t * 0.85);
				b.color(0x4f9a44, 1 - t * 0.1); c = b.vert(al, hy, 0, 0, 1, 0);
				b.color(t > 0.75 ? 0x9bc15a : 0x6fb850); l = b.vert(al, hy - wd * 0.45, wd, 0, 0.8, 0.5); r = b.vert(al, hy - wd * 0.45, -wd, 0, 0.8, -0.5);
				if (j) { b.quad2(pc, pl, l, c); b.quad2(pc, c, r, pr); }
				pc = c; pl = l; pr = r;
			}
			b.pop();
		}
		b.aux1(0);
	}
	function planter(b, rng, x, z, kind) {
		var i;
		b.box(1.5, 0.62, 1.5, x, 0, z, kind ? PAL.stone : 0xf6efe0, {r: 0.1, g: 0.85}); b.box(1.3, 0.06, 1.3, x, 0.6, z, 0x6b4a2f, {r: 0});
		for (i = 0; i < 6; i++) b.sphere(0.09, x + Math.cos(i * 1.05) * 0.5, 0.74, z + Math.sin(i * 1.05) * 0.5, pick(rng, FLOWERS), {seg: 5, rings: 3});
		for (i = 0; i < 6; i++) b.sphere(0.14, x + Math.cos(i * 1.05 + 0.5) * 0.48, 0.68, z + Math.sin(i * 1.05 + 0.5) * 0.48, PAL.leaf, {seg: 5, rings: 3});
	}
	function olive(b, rng, x, z) {
		var i;
		b.cyl(0.14, 0.24, 1.3, x, 0.6, z, 0x8a6a48, {rz: 0.12, seg: 7, cap: 0}); b.cyl(0.09, 0.13, 0.9, x - 0.15, 1.8, z, 0x8a6a48, {rz: -0.4, seg: 6, cap: 0});
		for (i = 0; i < 6; i++) b.sphere(rnd(rng, 0.7, 1.0), x + Math.cos(i * 1.1) * 0.75, 2.9 + (i % 2) * 0.45, z + Math.sin(i * 1.1) * 0.75, i % 2 ? PAL.olive : 0x7d8c4c, {seg: 7, rings: 4, sy: 0.8, g: 0.7});
		b.sphere(0.9, x, 3.6, z, 0x9cab66, {seg: 7, rings: 4, sy: 0.8});
	}
	// a string of flags between two points; sags in the middle; flags flutter
	function mast(b, x, z, h) { b.cyl(0.05, 0.07, h, x, 0, z, 0xfffaf0, {seg: 6}); b.sphere(0.1, x, h + 0.04, z, 0xff5a4d, {seg: 6, rings: 3}); }
	function bunting(b, x0, y0, z0, x1, y1, z1, sag, n) {
		var i, t, px, py, pz, qx, qy, qz, a, c, d, e, dx = x1 - x0, dz = z1 - z0, l = Math.sqrt(dx * dx + dz * dz) || 1, nx = -dz / l, nz = dx / l;
		for (i = 0; i <= n; i++) {
			t = i / n; qx = x0 + dx * t; qy = y0 + (y1 - y0) * t - sag * 4 * t * (1 - t); qz = z0 + dz * t;
			if (i) {
				b.aux1(0.04); b.color(PAL.dark);
				a = b.vert(px, py + 0.02, pz, nx, 0, nz); c = b.vert(qx, qy + 0.02, qz, nx, 0, nz); d = b.vert(qx, qy - 0.02, qz, nx, 0, nz); e = b.vert(px, py - 0.02, pz, nx, 0, nz);
				b.quad2(a, c, d, e);
				b.color(FLAGS[i % FLAGS.length]);
				a = b.vert(px + (qx - px) * 0.12, py - 0.02, pz + (qz - pz) * 0.12, nx, 0, nz); c = b.vert(px + (qx - px) * 0.88, qy - 0.02 + (py - qy) * 0.12, pz + (qz - pz) * 0.88, nx, 0, nz);
				b.aux1(0.7); d = b.vert((px + qx) / 2, (py + qy) / 2 - 0.5, (pz + qz) / 2, nx, 0, nz);
				b.tri2(a, c, d);
			}
			px = qx; py = qy; pz = qz;
		}
		b.aux1(0);
	}
	function bench(b, x, z, ry) {
		b.push(x, 0, z, ry);
		for (var i = 0; i < 3; i++) { b.box(1.7, 0.05, 0.13, 0, 0.45, -0.16 + i * 0.16, PAL.wood, {r: 0.015}); if (i < 2) b.box(1.7, 0.13, 0.05, 0, 0.62 + i * 0.2, -0.27, null, {r: 0.015}); }
		b.box(0.07, 0.9, 0.07, -0.7, 0, -0.27, PAL.dark, {r: 0}); b.box(0.07, 0.9, 0.07, 0.7, 0, -0.27, null, {r: 0}); b.box(0.07, 0.45, 0.07, -0.7, 0, 0.15, null, {r: 0}); b.box(0.07, 0.45, 0.07, 0.7, 0, 0.15, null, {r: 0});
		b.pop();
	}
	// a wooden crate: slatted sides (texture with dark gaps and a stencil mark), corner posts, top rails, the dark inside showing through
	function crate(b, rng, x, y, z, s, fruit) {
		var w = 0.8 * s, h = 0.5 * s, d = 0.6 * s, uv = L.uv('crate'), e = 0.035 * s, i, sx, sz;
		b.box(w - 0.02 * s, h - 0.01 * s, d - 0.02 * s, x, y, z, 0x5a3d22, {r: 0.02});
		b.color(0xffffff);
		b.plane(x, y + h / 2, z + d / 2, w / 2 - e, 0, 0, 0, h / 2 - 0.01 * s, 0, uv); b.plane(x, y + h / 2, z - d / 2, -(w / 2 - e), 0, 0, 0, h / 2 - 0.01 * s, 0, uv);
		b.plane(x + w / 2, y + h / 2, z, 0, 0, -(d / 2 - e), 0, h / 2 - 0.01 * s, 0, uv); b.plane(x - w / 2, y + h / 2, z, 0, 0, d / 2 - e, 0, h / 2 - 0.01 * s, 0, uv);
		for (i = 0; i < 4; i++) { sx = i % 2 ? 1 : -1; sz = i < 2 ? 1 : -1; b.box(0.075 * s, h + 0.01 * s, 0.075 * s, x + sx * (w / 2 - 0.02 * s), y, z + sz * (d / 2 - 0.02 * s), 0xc08f52, {r: 0.018 * s}); }
		if (!b.lod) for (i = -1; i <= 1; i += 2) { b.box(w - 0.06 * s, 0.05 * s, 0.07 * s, x, y + h - 0.05 * s, z + i * (d / 2 - 0.02 * s), 0xe2b574, {r: 0.016 * s}); b.box(0.07 * s, 0.05 * s, d - 0.06 * s, x + i * (w / 2 - 0.02 * s), y + h - 0.05 * s, z, null, {r: 0.016 * s}); }
		if (fruit) { b.sphere(0.32 * s, x, y + 0.44 * s, z, fruit, {seg: 7, rings: 4, sy: 0.5, sz: 0.75}); for (i = 0; i < 4; i++) b.sphere(0.1 * s, x + (i % 2 ? 0.16 : -0.16) * s, y + 0.58 * s, z + (i < 2 ? 0.1 : -0.1) * s, fruit, {seg: 5, rings: 3}); }
	}
	var FRUIT = [0xff9a2e, 0xe5483f, 0xffd84a, 0x7ec850, 0xb65fcf, 0xff6f91];
	// a market stall (decoration, always off the street): counter, striped roof, crates of fruit
	function stall(b, rng, x, z, ry, w) {
		var i, bi = (rng() * 3) | 0;
		b.push(x, 0, z, ry);
		b.box(w, 0.9, 1.0, 0, 0, 0, 0xe2c9a0, {r: 0.04, g: 0.85}); b.box(w + 0.12, 0.07, 1.12, 0, 0.9, 0, PAL.wood, {r: 0.02});
		b.plane(0, 0.45, 0.505, w / 2 - 0.06, 0, 0, 0, 0.36, 0, L.band('plank', 0, w * U.plank), 0xffffff);
		for (i = -1; i <= 1; i += 2) { b.box(0.08, 2.5, 0.08, i * (w / 2 - 0.06), 0, -0.44, 0xfffaf0, {r: 0.02}); b.box(0.08, 2.1, 0.08, i * (w / 2 - 0.06), 0, 0.44, null, {r: 0.02}); }
		b.push(0, 0, -0.48); awning(b, 0, 2.62, w + 0.5, 1.7, 0.55, ['awnR', 'awnT', 'awnY'][bi], [0xff5a4d, 0x1aa39a, 0xffc531][bi]); b.pop();
		for (i = 0; i < Math.floor(w / 0.9); i++) { b.push(-w / 2 + 0.5 + i * 0.9, 0.97, 0.05, 0, 1, 1, 1, 0.28); crate(b, rng, 0, 0, 0, 0.95, FRUIT[(i + bi * 2) % 6]); b.pop(); }
		crate(b, rng, w / 2 + 0.55, 0, 0.2, 1, pick(rng, FRUIT)); crate(b, rng, w / 2 + 0.6, 0.5, 0.15, 0.9, pick(rng, FRUIT));
		b.pop();
	}
	function cafeSet(b, rng, x, z, col) {
		var i, a;
		parasol(b, x, 0, z, col, 1);
		b.cyl(0.5, 0.5, 0.05, x, 0.72, z, 0xfffaf0, {seg: 10, cap: 2}); b.cyl(0.25, 0.3, 0.04, x, 0, z, PAL.dark, {seg: 8});
		for (i = 0; i < 3; i++) { a = i * 2.1 + 0.5; b.push(x + Math.cos(a) * 0.85, 0, z + Math.sin(a) * 0.85, -a + Math.PI / 2);
			b.box(0.4, 0.04, 0.4, 0, 0.44, 0, col, {r: 0.015}); b.box(0.4, 0.42, 0.04, 0, 0.5, 0.18, null, {r: 0.015}); b.box(0.04, 0.44, 0.04, -0.17, 0, -0.17, PAL.dark, {r: 0}); b.box(0.04, 0.44, 0.04, 0.17, 0, -0.17, null, {r: 0}); b.box(0.04, 0.9, 0.04, -0.17, 0, 0.18, null, {r: 0}); b.box(0.04, 0.9, 0.04, 0.17, 0, 0.18, null, {r: 0});
			b.pop(); }
	}
	function bollard(b, x, z) { b.lathe([[0.2, 0], [0.16, 0.12], [0.13, 0.5], [0.24, 0.6], [0.24, 0.7], [0.1, 0.78], [0, 0.78]], 8, x, 0, z, PAL.dark); b.cyl(0.19, 0.19, 0.12, x, 0.28, z, 0xe8d9b0, {seg: 8, cap: 0}); }
	function barrel(b, x, y, z) { b.lathe([[0.26, 0], [0.33, 0.22], [0.34, 0.45], [0.33, 0.68], [0.26, 0.9], [0, 0.9]], 9, x, y, z, 0xa9713f); b.cyl(0.345, 0.345, 0.05, x, y + 0.2, z, PAL.dark, {seg: 9, cap: 0}); b.cyl(0.345, 0.345, 0.05, x, y + 0.66, z, null, {seg: 9, cap: 0}); }
	function beachHut(b, rng, x, z, ry) {
		var col = pick(rng, [0xff5a4d, 0x1aa39a, 0xffc531, 0x58b7e8, 0xff8fb0]), i;
		b.push(x, 0, z, ry);
		b.box(2.4, 0.25, 2.6, 0, 0, -1.3, PAL.wood, {r: 0.03});
		for (i = 0; i < 6; i++) b.box(0.4, 2.3, 0.08, -1.0 + i * 0.4, 0.25, 0, i % 2 ? 0xfffaf0 : col, {r: 0.01});
		b.box(2.4, 2.3, 2.5, 0, 0.25, -1.3, 0xfffaf0, {r: 0.04, g: 0.85});
		b.push(0, 0.27, 0.05); b.arch(0.9, 1.9, L.uv('door2'), col, 0); b.pop();
		b.push(0, 2.55, -1.3, Math.PI / 2); roofGable(b, 2.7, 2.5, 0.9, col); b.pop();
		b.pop();
	}
	W.kit = {house: house, palm: palm, lamp: lamp, planter: planter, olive: olive, bunting: bunting, bench: bench, stall: stall, cafeSet: cafeSet, parasol: parasol, crate: crate, bollard: bollard, barrel: barrel, pot: pot, beachHut: beachHut, awning: awning, roofGable: roofGable, FRUIT: FRUIT, FLAGS: FLAGS, FLOWERS: FLOWERS};

	/* ---------- boats and gulls (instanced) ---------- */
	function hull(b, len, wid, h, keel) {
		var N = 8, i, k, t, w, yg, yk, yc, x, prev = null, cur, dprev = null, dcur, ys, zs, SG = [[-1, 0.25], [-0.75, -0.6], [0, -1], [0.75, -0.6], [1, 0.25]], a, c, d;
		for (i = 0; i <= N; i++) {
			t = i / N; x = -len / 2 + t * len;
			w = i === N ? 0.03 : wid / 2 * (t < 0.5 ? 0.8 + 0.2 * (t / 0.5) : Math.pow(Math.cos((t - 0.5) / 0.5 * Math.PI / 2), 0.7));
			yg = h * (1 + 0.4 * t * t); yk = h * 0.55 * t * t * t; yc = yk + (yg - yk) * 0.32;
			ys = [yg, yc, yk, yc, yg]; zs = [-w, -w * 0.72, 0, w * 0.72, w]; cur = [];
			for (k = 0; k < 5; k++) { b.aux1(k === 2 ? 0 : 1); b.color(k === 2 ? keel : 0xffffff, k === 0 || k === 4 ? 1 : 0.86); cur.push(b.vert(x, ys[k], zs[k], t * 0.5, SG[k][1], SG[k][0])); }
			b.aux1(0); b.color(0xe9d3a6); dcur = [b.vert(x, yg - 0.13, -w * 0.94, 0, 1, 0), b.vert(x, yg - 0.13, w * 0.94, 0, 1, 0)];
			if (prev) { for (k = 0; k < 4; k++) b.quadA(prev[k], prev[k + 1], cur[k + 1], cur[k]); b.quadA(dprev[0], dprev[1], dcur[1], dcur[0]); }
			else { b.aux1(1); b.color(0xffffff, 0.8); a = []; for (k = 0; k < 5; k++) a.push(b.vert(x, ys[k], zs[k], -1, 0, 0)); b.triA(a[0], a[1], a[2]); b.triA(a[0], a[2], a[3]); b.triA(a[0], a[3], a[4]); b.aux1(0); }
			prev = cur; dprev = dcur;
		}
		b.color(0xfffaf0); // gunwale rail
		for (k = -1; k <= 1; k += 2) b.box(len * 0.5, 0.07, 0.08, -len * 0.22, h * 1.02, k * (wid / 2 - 0.04), null, {r: 0.02});
	}
	function boatGeo(type) {
		var b = new L.Builder(), a, c, d, i;
		if (type === 0) {   // fishing boat
			hull(b, 6.2, 2.3, 0.95, 0x9c3b30);
			b.box(1.6, 1.25, 1.4, -1.3, 0.82, 0, 0xfffaf0, {r: 0.08, g: 0.9}); b.aux1(1); b.box(1.9, 0.1, 1.7, -1.3, 2.07, 0, 0xffffff, {r: 0.03}); b.aux1(0);
			b.box(0.04, 0.5, 0.95, -0.49, 1.38, 0, 0x2c5f7c, {r: 0}); b.box(0.95, 0.5, 0.04, -1.3, 1.38, 0.71, null, {r: 0}); b.box(0.95, 0.5, 0.04, -1.3, 1.38, -0.71, null, {r: 0});
			b.cyl(0.045, 0.06, 3.4, 0.5, 0.82, 0, PAL.wood, {seg: 5, cap: 0}); b.box(1.9, 0.05, 0.05, -0.4, 3.3, 0, null, {r: 0});
			b.color(0xff5a4d); a = b.vert(0.5, 4.2, 0, 0, 0, 1); c = b.vert(0.5, 3.85, 0, 0, 0, 1); d = b.vert(-0.05, 4.02, 0, 0, 0, 1); b.tri2(a, c, d);
			for (i = 0; i < 3; i++) b.sphere(0.17, 1.0 - i * 0.9, 0.86, 1.16 - i * 0.02, i % 2 ? 0xffffff : 0xff8a2a, {seg: 6, rings: 4});
			b.box(0.7, 0.45, 0.55, 1.5, 0.84, 0.2, 0xc99a5e, {r: 0.03}); b.box(0.6, 0.4, 0.5, 1.45, 0.84, -0.45, 0x58b7e8, {r: 0.03});
			b.cyl(0.26, 0.26, 0.09, -2.12, 1.45, 0, 0xff5a4d, {rz: -Math.PI / 2, seg: 10, cap: 2});
		} else if (type === 1) {   // sailing boat
			hull(b, 7, 2.1, 0.9, 0x26456e);
			b.box(2.4, 0.5, 1.3, -0.4, 0.8, 0, 0xfffaf0, {r: 0.1}); b.box(0.9, 0.22, 0.03, -0.4, 0.98, 0.66, 0x2c5f7c, {r: 0}); b.box(0.9, 0.22, 0.03, -0.4, 0.98, -0.66, null, {r: 0});
			b.cyl(0.05, 0.07, 7.2, 0.6, 0.8, 0, 0xf4f1ea, {seg: 5, cap: 0}); b.box(3.3, 0.07, 0.07, -1.05, 1.95, 0, 0xf4f1ea, {r: 0});
			b.color(0xfffaf0); a = b.vert(0.52, 2.05, 0, 0, 0, 1); c = b.vert(0.52, 7.7, 0, 0, 0, 1); d = b.vert(-2.65, 2.05, 0, 0, 0, 1); b.tri2(a, c, d);
			b.aux1(1); b.color(0xffffff); a = b.vert(0.72, 6.9, 0, 0, 0, 1); c = b.vert(3.3, 1.25, 0, 0, 0, 1); d = b.vert(0.72, 1.7, 0, 0, 0, 1); b.tri2(a, c, d); b.aux1(0);
		} else {   // rowing boat
			hull(b, 3.3, 1.35, 0.5, 0x7a5030);
			b.box(0.28, 0.05, 1.1, -0.6, 0.42, 0, PAL.wood, {r: 0.01}); b.box(0.28, 0.05, 1.0, 0.5, 0.44, 0, null, {r: 0.01});
			b.box(2.0, 0.04, 0.06, -0.1, 0.56, 0.5, 0xe9d3a6, {r: 0, ry: 0.12}); b.box(2.0, 0.04, 0.06, -0.1, 0.56, -0.5, null, {r: 0, ry: -0.12});
		}
		return b.build('aTint');
	}
	function gullGeo() {
		var b = new L.Builder(), s, a, c, d, e, t;
		b.sphere(0.16, 0, 0, 0, 0xffffff, {seg: 6, rings: 4, sx: 2.2, sy: 0.8}); b.sphere(0.1, 0.36, 0.06, 0, 0xffffff, {seg: 5, rings: 3});
		b.cyl(0, 0.035, 0.14, 0.44, 0.05, 0, 0xffb020, {rz: -Math.PI / 2, seg: 4, cap: 0});
		for (s = -1; s <= 1; s += 2) {
			b.aux1(0); b.color(0xffffff); a = b.vert(0.13, 0.05, s * 0.1, 0, 1, 0); c = b.vert(-0.15, 0.05, s * 0.1, 0, 1, 0);
			b.aux1(0.5); d = b.vert(-0.12, 0.1, s * 0.62, 0, 1, 0); e = b.vert(0.15, 0.1, s * 0.62, 0, 1, 0); b.quad2(a, e, d, c);
			b.aux1(1); b.color(0x55606a); t = b.vert(-0.08, 0.06, s * 1.18, 0, 1, 0); b.tri2(e, t, d);
		}
		b.aux1(0); b.color(0xe8edf0); b.tri2(b.vert(-0.3, 0, 0.08, 0, 1, 0), b.vert(-0.3, 0, -0.08, 0, 1, 0), b.vert(-0.54, 0.02, 0, 0, 1, 0));
		return b.build('aSway');
	}

	/* ---------- the far view: hill towns, lighthouse on its rock, sails on the horizon, clouds ---------- */
	function farGeo(rng) {
		var b = new L.Builder(), P = W.FAR_P = 420, rep, i, j, x, z, r, hcol, hills = [], hs;
		for (i = 0; i < 7; i++) hills.push({x: 78 + rng() * 60, z: i * P / 7 + rng() * 20, r: 46 + rng() * 34, h: 0.42 + rng() * 0.2, town: true}, {x: -(205 + rng() * 60), z: i * P / 7 + rng() * 30, r: 50 + rng() * 40, h: 0.3 + rng() * 0.16, town: i % 2 === 0});
		for (rep = -1; rep <= 1; rep++) for (i = 0; i < hills.length; i++) {
			hs = hills[i]; x = hs.x; z = hs.z + rep * P - P / 2; r = hs.r; hcol = i % 3 ? 0x9fbf7a : 0xb5c98a;
			b.sphere(r, x, -4, z, hcol, {seg: 10, rings: 5, sy: hs.h, g: 0.9});
			var hr = KC.rand(i * 13 + 5);   // the same town on every repeat, so the wrap is seamless
			if (hs.town) for (j = 0; j < 12; j++) {
				var a = hr() * TAU, q = 0.25 + hr() * 0.6, hx = x + Math.cos(a) * r * q, hz = z + Math.sin(a) * r * q, hy = -4 + Math.sqrt(Math.max(0, 1 - q * q)) * r * hs.h - 0.6, s = 3.4 + hr() * 3;
				if (x > 0 && hx > x + r * 0.2) continue;
				b.box(s, s * (0.9 + hr() * 0.9), s, hx, hy, hz, pick(hr, PAL.pastel), {r: 0}); b.box(s * 1.12, s * 0.22, s * 1.12, hx, hy + s * (0.9 + 0.4), hz, PAL.terracotta, {r: 0});
			}
			for (j = 0; j < 4; j++) { var ca = hr() * TAU, cq = 0.3 + hr() * 0.5; b.cyl(0, 2.2, 9 + hr() * 5, x + Math.cos(ca) * r * cq, -4 + Math.sqrt(1 - cq * cq) * r * hs.h - 1, z + Math.sin(ca) * r * cq, 0x4f8a55, {seg: 5, cap: 0}); }
		}
		return b.build('aSway');
	}
	function midGeo(rng) {
		var b = new L.Builder(), P = W.MID_P = 900, rep, i, z, x, a, c, d;
		for (rep = -1; rep <= 1; rep++) {
			z = rep * P; rng = KC.rand(31);   // every repeat identical, so the wrap is seamless
			// the lighthouse on its rock
			x = -92;
			for (i = 0; i < 6; i++) b.sphere(7 + (i % 3) * 3, x + Math.cos(i * 1.2) * 8, L.WATER_Y - 0.5, z + Math.sin(i * 1.2) * 9, i % 2 ? 0xa59a8a : 0x948979, {seg: 7, rings: 4, sy: 0.45, g: 0.8});
			b.lathe([[3.3, 0, 0xfffaf0], [3.0, 4, 0xfffaf0], [3.0, 4, 0xe5483f], [2.6, 9, 0xe5483f], [2.6, 9, 0xfffaf0], [2.25, 14, 0xfffaf0], [2.25, 14, 0xe5483f], [2.0, 18.5, 0xe5483f], [2.9, 19, 0xfffaf0], [2.9, 19.5, 0xfffaf0]], 12, x, 2.5, z);
			b.cyl(2.9, 2.9, 0.1, x, 22, z, 0xfffaf0, {seg: 12}); b.cyl(2.8, 2.8, 1.0, x, 22.1, z, PAL.dark, {seg: 12, cap: 0});
			b.color(0xfff3b0, 7).cyl(1.6, 1.6, 2.6, x, 22.1, z, null, {seg: 10, cap: 0}); b.cyl(0, 2.1, 1.8, x, 24.7, z, 0xe5483f, {seg: 10, cap: 0}); b.sphere(0.35, x, 26.6, z, PAL.dark, {seg: 6, rings: 3});
			b.box(6, 4, 5, x + 7, 1.6, z + 3, 0xfffaf0, {r: 0.2}); b.push(x + 7, 5.6, z + 3); roofGable(b, 6.2, 5.2, 1.8, 0xfffaf0); b.pop();
			// breakwater
			b.box(3, 2.4, 70, x + 4, L.WATER_Y - 0.6, z + 48, 0xb5a995, {r: 0.4});
			// an island with palms
			x = -70; b.sphere(13, x, L.WATER_Y - 1.5, z + 380, PAL.sand, {seg: 9, rings: 4, sy: 0.3}); b.sphere(6, x + 2, L.WATER_Y, z + 381, 0x8fbf6a, {seg: 8, rings: 4, sy: 0.4});
			palm(b, rng, x - 3, z + 378, 6); palm(b, rng, x + 4, z + 384, 7.5);
			// sails out at sea
			for (i = 0; i < 5; i++) { var sx = -60 - rng() * 110, sz = z + 120 + i * 150 + rng() * 60, s = 1.3 + rng() * 0.9;
				b.box(7 * s, 1.0 * s, 2 * s, sx, L.WATER_Y - 0.2, sz, pick(rng, [0xfffaf0, 0x26456e, 0xd9534a, 0x1aa39a]), {r: 0.3 * s, ry: Math.PI / 2});
				b.color(0xfffaf0); a = b.vert(sx, L.WATER_Y + 1 * s, sz + 0.5 * s, 1, 0, 0); c = b.vert(sx, L.WATER_Y + 9 * s, sz + 0.5 * s, 1, 0, 0); d = b.vert(sx, L.WATER_Y + 1 * s, sz + 4.4 * s, 1, 0, 0); b.tri2(a, c, d);
				b.color(pick(rng, FLAGS)); a = b.vert(sx, L.WATER_Y + 1.3 * s, sz + 0.1 * s, 1, 0, 0); c = b.vert(sx, L.WATER_Y + 7.5 * s, sz + 0.1 * s, 1, 0, 0); d = b.vert(sx, L.WATER_Y + 1.3 * s, sz - 3 * s, 1, 0, 0); b.tri2(a, c, d); }
		}
		return b.build('aSway');
	}
	function cloudGeo(rng) {
		var b = new L.Builder(), i, j, a, R, x, y, z, s, n;
		for (i = 0; i < 16; i++) {
			a = i / 16 * TAU + rng() * 0.3; R = 330 + rng() * 190; x = Math.cos(a) * R; z = Math.sin(a) * R; y = 70 + rng() * 110; s = 16 + rng() * 16; n = 5 + ((rng() * 3) | 0);
			b.push(x, y, z, -a);
			for (j = 0; j < n; j++) b.sphere(s * (0.6 + rng() * 0.5) * (1 - Math.abs(j - (n - 1) / 2) / n), 0, (rng() - 0.3) * s * 0.3, (j - (n - 1) / 2) * s * 0.75, 0xffffff, {seg: 8, rings: 5, sy: 0.62, g: 0.8});
			b.pop();
		}
		return b.build();
	}

	/* ---------- street segments. Local frame: x across, z from 0 (near) to -48 (far). bC = props that cast shadows, bS = the rest ---------- */
	function slab(b, x0, x1, z0, z1, col, y) { y = y === undefined ? -0.02 : y; b.plane((x0 + x1) / 2, y, (z0 + z1) / 2, Math.abs(x1 - x0) / 2, 0, 0, 0, 0, -Math.abs(z1 - z0) / 2, null, col); }
	function quayWall(b, z0, z1) {
		var len = z0 - z1, zc = (z0 + z1) / 2;
		b.color(0xffffff); b.plane(-6.4, -0.5, zc, 0, 0, len / 2, 0, 0.5, 0, L.band('stone', 0, len * U.stone));
		b.color(0x8fa58a, 0.8); b.plane(-6.4, -1.7, zc, 0, 0, len / 2, 0, 0.7, 0, L.band('stone', 0.37, 0.37 + len * U.stone));
	}
	function rowHouses(b, rng, side, fx, z0, z1, o) {
		var z = z0, roofs = [], w, floors, top, oo;
		while (z - z1 > 4.4) {
			w = rnd(rng, 5.2, 8.4); if (z - w - z1 < 4.6) w = z - z1;
			floors = (o && o.floors) || (2 + ((rng() * 2.7) | 0));
			oo = {near: side > 0 ? 1 : -1, depth: (o && o.depth) || 7, shop: o && o.shop};
			var set = rng() * 0.45;
			b.push(fx + side * set, 0, z - w / 2, side > 0 ? -Math.PI / 2 : Math.PI / 2);
			top = house(b, rng, w - 0.1, floors, oo);
			b.pop();
			roofs.push({x: fx + side * (set + 2.4), y: top, z: z - w / 2});
			z -= w;
		}
		return roofs;
	}
	function furniture(bC, rng, z0, z1, leftX, o) {
		var z, i = (rng() * 2) | 0, col;
		for (z = z0 - 5; z > z1 + 2; z -= 12, i++) {
			if (i % 2) lamp(bC, rng, 4.75, z, -1); else lamp(bC, rng, leftX, z, 1);
			if (!o || !o.noPalm) { if (i % 2) { planter(bC, rng, leftX - 0.1, z - 1.2, 0); palm(bC, rng, leftX - 0.1, z - 1.2, rnd(rng, 4.6, 6.2)); } else if (rng() < 0.6) { planter(bC, rng, 5.1, z - 6, 1); olive(bC, rng, 5.1, z - 6); } }
		}
		// strings of flags, hung high on masts so they never fill the top of the picture
		for (z = z0 - 11; z > z1 + 4; z -= 22) { mast(bC, leftX - 0.5, z, 7.0); bunting(bC, leftX - 0.5, 6.95, z, 6.6, 7.2, z - 3, 0.8, 16); }
		for (z = z0 - 9; z > z1 + 6; z -= 17) { col = pick(rng, [0xff5a4d, 0x1aa39a, 0xff8fb0, 0x58b7e8]);   // never coin gold: that colour belongs to things you can collect
			if (rng() < 0.7) cafeSet(bC, rng, 5.25, z, col); else bench(bC, 5.6, z, -Math.PI / 2); }
	}
	function threshold(b) { slab(b, -6.4, 6.4, -0.04, -0.4, 0xd3c2a4, 0.008); }   // a flush band of stone where two segments meet: nothing a kid could take for a step

	function crane(b, x, z) {
		b.box(1.4, 0.5, 1.4, x, 0, z, 0x4a5560, {r: 0.08}); b.box(0.46, 6.3, 0.46, x, 0.5, z, 0x1aa39a, {r: 0.06});
		b.box(1.3, 1.15, 1.3, x, 6.75, z, 0xfffaf0, {r: 0.14}); b.box(0.06, 0.5, 0.9, x - 0.66, 7.05, z, 0x2c5f7c, {r: 0}); b.box(1.36, 0.14, 1.36, x, 7.9, z, 0xff5a4d, {r: 0.05});
		b.box(8.2, 0.3, 0.3, x - 2.9, 8.2, z, 0x1aa39a, {r: 0.05, rz: -0.09}); b.box(1.2, 0.7, 0.9, x + 1.4, 7.7, z, 0x4a5560, {r: 0.1});
		b.box(0.04, 3.1, 0.04, x - 6.3, 5.4, z, 0x2a3038, {r: 0}); b.box(0.3, 0.3, 0.3, x - 6.3, 5.1, z, 0xff5a4d, {r: 0.07}); crate(b, null, x - 6.3, 4.55, z, 1.1, null);
	}
	function lighthouse(b, x, y, z, s) {
		var i;
		b.push(x, y, z, 0, s, s, s);
		b.lathe([[2.7, 0], [2.7, 0.5], [2.15, 0.8]], 12, 0, 0, 0, 0xe8dcc4);
		for (i = 0; i < 5; i++) b.cyl(1.86 - i * 0.14, 2.0 - i * 0.14, 2.2, 0, 0.8 + i * 2.2, 0, i % 2 ? 0xfffaf0 : 0xe5483f, {seg: 12, cap: 0});
		b.cyl(1.75, 1.75, 0.24, 0, 11.8, 0, 0x3a4450, {seg: 12, cap: 2}); b.lathe([[1.72, 0], [1.72, 0.5]], 12, 0, 12.0, 0, 0xfffaf0);
		b.color(0xfff3b0, 6).cyl(0.95, 0.95, 1.3, 0, 12.04, 0, null, {seg: 10, cap: 0});
		b.cyl(0, 1.25, 0.95, 0, 13.34, 0, 0xe5483f, {seg: 12, cap: 0}); b.sphere(0.2, 0, 14.3, 0, 0xfffaf0, {seg: 6, rings: 4});
		b.box(0.7, 1.3, 0.1, 0, 0.8, 1.98, 0x1f8f8a, {r: 0.04});
		b.pop();
	}
	// Lighthouse Point: the promenade rounds a windy headland. Rocks in the surf, a grassy cliff, pennants snapping in the wind, and (v 0) the lighthouse up close.
	function segPoint(bC, bS, rng, v) {
		var m = {ground: 'flag', boats: [], roofs: [], sky: null}, z, i, x, r, a, c;
		quayWall(bS, 0, -SEG); threshold(bS);
		bS.color(0x9ccf78); a = bS.vert(6.4, -0.02, 0, -0.27, 1, 0); c = bS.vert(6.4, -0.02, -SEG, -0.27, 1, 0);
		bS.color(0x7fb862); bS.quadA(a, bS.vert(52, 12.6, 0, -0.27, 1, 0), bS.vert(52, 12.6, -SEG, -0.27, 1, 0), c);
		bS.box(0.34, 0.36, SEG, 6.25, 0, -SEG / 2, 0xe8dcc4, {r: 0.07});
		for (i = 0; i < 9; i++) { x = 8 + rng() * 26; z = -2 - rng() * 44; r = 0.6 + rng() * 1.3; bS.sphere(r, x, (x - 6.4) * 0.276 - r * 0.35, z, i % 2 ? 0xa9a79c : 0x8f958f, {seg: 6, rings: 4, sy: 0.7}); }
		for (i = 0; i < 26; i++) { x = 7 + rng() * 22; z = -1 - rng() * 46; bC.aux1(0.3); if (i % 3) bC.cyl(0, 0.13, 0.7 + rng() * 0.4, x, (x - 6.4) * 0.276, z, 0x5fa64e, {seg: 4, cap: 0}); else bC.sphere(0.13, x, (x - 6.4) * 0.276 + 0.25, z, pick(rng, FLOWERS), {seg: 5, rings: 3}); bC.aux1(0); }
		// rocks in the surf
		for (i = 0; i < 8; i++) { x = -8 - rng() * 12; r = 1 + rng() * 1.8; bS.sphere(r, x, L.WATER_Y - r * 0.35, -3 - rng() * 42, i % 2 ? 0x8c8f8a : 0x9d9a8c, {seg: 7, rings: 4, sy: 0.75}); }
		for (z = -3; z > -SEG; z -= 6) bollard(bC, -5.85, z);
		for (z = -5; z > -SEG; z -= 12) lamp(bC, rng, 5.2, z, -1);
		// pennants on masts, snapping in the wind
		for (i = 0, z = -9; z > -SEG + 3; z -= 13, i++) { mast(bC, -5.3, z, 5.2); bC.color(FLAGS[i % FLAGS.length]); bC.aux1(0.9); bC.tri2(bC.vert(-5.3, 5.1, z, 0, 0, 1), bC.vert(-5.3, 4.5, z, 0, 0, 1), bC.vert(-3.9, 4.8, z, 0, 0, 1)); bC.aux1(0); }
		bench(bC, 5.6, -16 - rng() * 6, -Math.PI / 2); bench(bC, 5.6, -34 - rng() * 6, -Math.PI / 2);
		if (v === 0) {
			bS.sphere(9, -19, L.WATER_Y - 3.2, -24, 0x9d9a8c, {seg: 9, rings: 5, sy: 0.55}); lighthouse(bS, -19, L.WATER_Y + 1.2, -24, 1.15);
			bS.box(2.6, 0.3, 9, -11, -0.32, -24, PAL.wood, {r: 0.05, ry: Math.PI / 2});   // the plank walk out to the light
		} else {
			// a little white chapel up on the grass
			bS.push(20, 3.6, -24 - (v - 1) * 9, -Math.PI / 2); bS.box(4.4, 3.4, 5.6, 0, 0, 0, 0xfffaf0, {r: 0.12}); bS.push(0, 3.4, 0); roofGable(bS, 4.8, 6, 1.9, 0xfffaf0); bS.pop(); bS.box(1.2, 2.6, 1.2, 0, 3.4, 2.0, 0xfffaf0, {r: 0.1}); bS.cyl(0, 0.95, 1.2, 0, 6.0, 2.0, PAL.terracotta, {seg: 4}); bS.box(0.9, 1.7, 0.1, 0, 0, 2.82, 0x1f8f8a, {r: 0.04}); bS.pop();
			m.boats.push({type: 1, x: -26 - rng() * 14, z: -8 - rng() * 30, ry: rng() * TAU, tint: (rng() * 6) | 0, ph: rng() * 6});
		}
		return m;
	}
	function segQuay(bC, bS, rng) {
		var m = {ground: 'cobble', boats: [], roofs: null, sky: null}, z, i;
		slab(bS, 6.4, 60, 0, -SEG, 0xe6d8c0);
		m.roofs = rowHouses(bS, rng, 1, 6.7, 0, -SEG);
		quayWall(bS, 0, -SEG); threshold(bS);
		for (z = -3; z > -SEG; z -= 6) bollard(bC, -5.85, z);
		furniture(bC, rng, 0, -SEG, -4.85);
		for (i = 0, z = -7 - rng() * 4; z > -SEG + 5; z -= 9 + rng() * 6, i++) m.boats.push({type: rng() < 0.5 ? 0 : (rng() < 0.6 ? 2 : 1), x: -8.6 - rng() * 1.6, z: z, ry: Math.PI / 2 + (rng() - 0.5) * 0.3, tint: (rng() * 6) | 0, ph: rng() * 6});
		if (rng() < 0.8) m.boats.push({type: 1, x: -19 - rng() * 8, z: -10 - rng() * 28, ry: rng() * TAU, tint: (rng() * 6) | 0, ph: rng() * 6});
		// working harbour: a dock crane, heaps of net with floats, crates of fish on ice
		crane(bC, -5.15, -14 - rng() * 22);
		for (i = 0; i < 2; i++) { z = -5 - rng() * 40; bC.sphere(0.75, -5.2, -0.05, z, 0x2f8f8a, {seg: 8, rings: 4, sy: 0.34}); bC.sphere(0.12, -5.5, 0.22, z + 0.3, 0xff8a4c, {seg: 6, rings: 3}); bC.sphere(0.12, -4.9, 0.2, z - 0.35, 0xff8a4c, {seg: 6, rings: 3}); bC.sphere(0.11, -5.1, 0.26, z + 0.05, 0xfffaf0, {seg: 6, rings: 3});
			crate(bC, rng, -5.25, 0, z - 1.5, 1, 0xbfe6f7); }
		for (i = 0; i < 3; i++) { z = -6 - rng() * 38; if (rng() < 0.5) { barrel(bC, -5.3, 0, z); barrel(bC, -5.25, 0, z - 0.75); } else { crate(bC, rng, -5.3, 0, z, 1, pick(rng, FRUIT)); crate(bC, rng, -5.35, 0.5, z + 0.05, 0.9, null); crate(bC, rng, -5.2, 0, z - 0.95, 1, null); } }
		return m;
	}
	function segMarket(bC, bS, rng) {
		var m = {ground: 'cobble', boats: [], roofs: null, sky: null}, z, w;
		slab(bS, 6.4, 60, 0, -SEG, 0xe6d8c0); slab(bS, -60, -6.4, 0, -SEG, 0xe6d8c0);
		m.roofs = rowHouses(bS, rng, 1, 6.7, 0, -SEG, {shop: undefined});
		rowHouses(bS, rng, -1, -10.2, 0, -SEG, {floors: 2, depth: 6});
		threshold(bS);
		for (z = -3.5; z > -SEG + 3;) { w = rnd(rng, 2.6, 3.6); stall(bC, rng, -7.4, z - w / 2, Math.PI / 2, w); z -= w + rnd(rng, 1.4, 2.6); }
		furniture(bC, rng, 0, -SEG, -4.6, {noPalm: true});
		for (z = -6; z > -SEG + 4; z -= 14) { mast(bC, -5.7, z, 7.1); bunting(bC, -5.7, 7.05, z, 6.6, 7.3, z + 2.5, 0.8, 16); }
		return m;
	}
	function segBoard(bC, bS, rng) {
		var m = {ground: 'plank', boats: [], roofs: null, sky: null}, z, i, x, col, a, c;
		slab(bS, 6.4, 60, 0, -SEG, PAL.sand);
		// the beach: sand sloping down into the sea
		bS.color(PAL.sand); a = bS.vert(-6.4, -0.12, 0, 0.05, 1, 0); c = bS.vert(-6.4, -0.12, -SEG, 0.05, 1, 0); bS.color(0xe8cf9c); bS.quadA(a, c, bS.vert(-36, -1.75, -SEG, 0.05, 1, 0), bS.vert(-36, -1.75, 0, 0.05, 1, 0));
		bS.box(0.3, 0.3, SEG, -6.3, -0.2, -SEG / 2, PAL.wood, {r: 0.04}); threshold(bS);
		for (z = -2; z > -SEG; z -= 4) { bC.cyl(0.09, 0.1, 1.0, -6.1, 0, z, PAL.wood, {seg: 6}); bC.sphere(0.12, -6.1, 1.02, z, 0xfffaf0, {seg: 5, rings: 3}); if (z > -SEG + 4) bC.box(0.04, 0.04, 4, -6.1, 0.72, z - 2, 0xe8d9b0, {r: 0}); }
		for (i = 0, z = -5; z > -SEG + 3; z -= 6.5 + rng() * 3, i++) {
			x = -10 - rng() * 12; col = pick(rng, [0xff5a4d, 0x1aa39a, 0xffc531, 0x58b7e8, 0xff8fb0]);
			bC.push(x, -0.3 - (-x - 6.4) * 0.055, z, rng() * 3);
			parasol(bC, 0, 0, 0, col, 1.05); bC.box(0.9, 0.05, 1.9, 0.9, 0.02, 0.2, pick(rng, FLAGS), {r: 0.02}); bC.box(0.9, 0.05, 1.9, -0.9, 0.02, -0.1, pick(rng, FLAGS), {r: 0.02});
			if (i % 2) { bC.cyl(0.45, 0.6, 0.45, 2.2, 0, 1.2, PAL.sand, {seg: 8}); bC.cyl(0.0, 0.2, 0.4, 2.2, 0.45, 1.2, PAL.sand, {seg: 6}); bC.cyl(0.14, 0.17, 0.5, 2.7, 0, 0.8, PAL.sand, {seg: 6}); bC.sphere(0.28, 1.2, 0.3, 2.2, 0xffffff, {seg: 8, rings: 5}); bC.sphere(0.285, 1.2, 0.3, 2.2, col, {seg: 8, rings: 5, sx: 0.5}); }
			bC.pop();
		}
		for (i = 0; i < 3; i++) palm(bC, rng, -8 - rng() * 3, -6 - i * 15 - rng() * 5, rnd(rng, 5, 6.6));
		// lifeguard chair
		z = -14 - rng() * 20; bC.push(-9, -0.4, z, 0.4); for (i = 0; i < 4; i++) bC.box(0.1, 2.6, 0.1, (i % 2 ? 0.6 : -0.6), 0, (i < 2 ? 0.6 : -0.6), 0xfffaf0, {r: 0.02}); bC.box(1.5, 0.1, 1.5, 0, 2.5, 0, 0xfffaf0, {r: 0.03}); bC.box(1.3, 0.9, 0.1, 0, 2.6, -0.65, 0xff5a4d, {r: 0.03}); bC.cyl(0.03, 0.03, 1.6, 0.65, 2.6, -0.65, 0xfffaf0, {seg: 4, cap: 0}); bC.color(0xff5a4d); bC.aux1(0.5); bC.tri2(bC.vert(0.65, 4.2, -0.65, 0, 0, 1), bC.vert(0.65, 3.75, -0.65, 0, 0, 1), bC.vert(1.35, 3.97, -0.65, 0, 0, 1)); bC.aux1(0); bC.pop();
		// right: beach huts, palms, dunes, and houses behind
		for (z = -3; z > -SEG + 3; z -= 3.1) { if (rng() < 0.78) beachHut(bS, rng, 8.6, z - 1.3, -Math.PI / 2); else { planter(bC, rng, 7.6, z - 1.3, 0); palm(bC, rng, 7.6, z - 1.3, rnd(rng, 4.5, 6)); } }
		for (i = 0; i < 6; i++) { x = 14 + rng() * 5; z = -4 - i * 8; bS.sphere(4 + rng() * 2.5, x, -0.6, z, PAL.sand, {seg: 8, rings: 4, sy: 0.4}); for (a = 0; a < 5; a++) bS.cyl(0, 0.12, 0.9, x + rnd(rng, -2.5, 2.5), 0.9, z + rnd(rng, -2.5, 2.5), 0x8fb35a, {seg: 4, cap: 0}); }
		m.roofs = rowHouses(bS, rng, 1, 21, 0, -SEG, {depth: 6, shop: -1});
		for (z = -5; z > -SEG; z -= 12) lamp(bC, rng, 5.2, z, -1);
		for (z = -11; z > -SEG + 4; z -= 24) { mast(bC, -6.1, z, 6.6); mast(bC, 5.6, z - 2, 6.6); bunting(bC, -6.1, 6.55, z, 5.6, 6.55, z - 2, 0.8, 16); }
		m.boats.push({type: 1, x: -44 - rng() * 12, z: -10 - rng() * 28, ry: rng() * TAU, tint: (rng() * 6) | 0, ph: rng() * 6});
		return m;
	}
	// a stone wall with a round opening; front face at z = zf (+Z), back at zb
	function archWall(b, R, ys, ytop, zf, zb, halfW, col) {
		var N = 12, i, a0, a1, x0, y0, x1, y1, am, k, A, B, C, D, s;
		b.box(halfW - R, ytop, zf - zb, -(R + halfW) / 2, 0, (zf + zb) / 2, col, {r: 0.1, g: 0.85}); b.box(halfW - R, ytop, zf - zb, (R + halfW) / 2, 0, (zf + zb) / 2, null, {r: 0.1, g: 0.85});
		for (i = 0; i < N; i++) {
			a0 = i / N * Math.PI; a1 = (i + 1) / N * Math.PI; am = (a0 + a1) / 2; x0 = Math.cos(a0) * R; y0 = ys + Math.sin(a0) * R; x1 = Math.cos(a1) * R; y1 = ys + Math.sin(a1) * R;
			for (s = 0; s < 2; s++) { k = s ? zb : zf; b.color(col);
				A = b.vert(x0, y0, k, 0, 0, s ? -1 : 1); B = b.vert(x1, y1, k, 0, 0, s ? -1 : 1); C = b.vert(x1, ytop, k, 0, 0, s ? -1 : 1); D = b.vert(x0, ytop, k, 0, 0, s ? -1 : 1); b.quadA(A, B, C, D);
				b.color(i % 2 ? 0xfff6e0 : 0xe8dcc4);   // the ring of arch stones
				A = b.vert(x0, y0, k + (s ? -0.07 : 0.07), 0, 0, s ? -1 : 1); B = b.vert(x1, y1, k + (s ? -0.07 : 0.07), 0, 0, s ? -1 : 1);
				C = b.vert(Math.cos(a1) * (R + 0.6), ys + Math.sin(a1) * (R + 0.6), k + (s ? -0.07 : 0.07), 0, 0, s ? -1 : 1); D = b.vert(Math.cos(a0) * (R + 0.6), ys + Math.sin(a0) * (R + 0.6), k + (s ? -0.07 : 0.07), 0, 0, s ? -1 : 1); b.quadA(A, B, C, D); }
			b.color(col, 0.62);
			A = b.vert(x0, y0, zf, -Math.cos(a0), -Math.sin(a0), 0); B = b.vert(x1, y1, zf, -Math.cos(a1), -Math.sin(a1), 0); C = b.vert(x1, y1, zb, -Math.cos(a1), -Math.sin(a1), 0); D = b.vert(x0, y0, zb, -Math.cos(a0), -Math.sin(a0), 0); b.quadA(A, B, C, D);
		}
		for (s = -1; s <= 1; s += 2) { b.color(col, 0.7); b.plane(s * R, ys / 2, (zf + zb) / 2, 0, 0, -s * (zf - zb) / 2, 0, ys / 2, 0, L.band('stone', 0, (zf - zb) * U.stone)); }
	}
	function segGate(bC, bS, rng) {
		var m = {ground: 'flag', boats: [], roofs: null, sky: {z0: -8, z1: -38, y: 6.5}}, i, s, col = 0xe2d6bf, a, c, z;
		slab(bS, 6.4, 60, 0, -SEG, 0xe0d4be); slab(bS, -60, -6.4, 0, -SEG, 0xe0d4be); threshold(bS);
		m.roofs = rowHouses(bS, rng, 1, 6.7, 0, -15.5).concat(rowHouses(bS, rng, 1, 6.7, -30.5, -SEG));
		rowHouses(bS, rng, -1, -6.9, 0, -15.5, {shop: -1}); rowHouses(bS, rng, -1, -6.9, -30.5, -SEG, {shop: -1});
		archWall(bC, 4.7, 2.6, 9.2, -19, -27, 11.5, col);
		for (i = -9; i <= 9; i++) if (i % 2) bC.box(1.0, 0.8, 1.0, i * 1.15, 9.2, -19.5, col, {r: 0.08});
		for (i = 0; i < 16; i++) bC.box(rnd(rng, 0.7, 1.3), rnd(rng, 0.4, 0.6), 0.1, (rng() < 0.5 ? -1 : 1) * rnd(rng, 5.6, 10.6), rnd(rng, 0.6, 8.4), -18.98, pick(rng, [0xd6c8ae, 0xece2cf, 0xcdbf9f]), {r: 0.03});
		bC.push(0, 8.15, -18.9); bC.disc(0.85, L.uv('paw'), 0xffffff, 16); bC.pop(); bC.cyl(0.98, 0.98, 0.1, 0, 8.15, -19.0, 0xfff6e0, {rx: Math.PI / 2, seg: 16, cap: 0});
		for (s = -1; s <= 1; s += 2) {
			bC.cyl(3.0, 3.2, 12, s * 9.3, 0, -23, col, {seg: 12, cap: 0, g: 0.85}); bC.cyl(3.4, 3.0, 0.7, s * 9.3, 12, -23, 0xfff6e0, {seg: 12});
			bC.cyl(0, 3.7, 4.2, s * 9.3, 12.7, -23, PAL.terracotta, {seg: 12, cap: 0}); bC.cyl(0.03, 0.03, 2.2, s * 9.3, 16.7, -23, PAL.dark, {seg: 4, cap: 0});
			bC.color(s < 0 ? 0xff5a4d : 0xffc531); bC.aux1(0.1); a = bC.vert(s * 9.3, 18.8, -23, 0, 0, 1); c = bC.vert(s * 9.3, 17.9, -23, 0, 0, 1); bC.aux1(1); bC.tri2(a, c, bC.vert(s * 9.3 + 1.5, 18.35, -23, 0, 0, 1)); bC.aux1(0);
			bC.push(s * 9.3, 0, -23, s * -0.5); bC.push(0, 6.2, 3.06); bC.arch(0.9, 1.5, L.uv('win1'), 0xffffff, 1); bC.pop(); bC.push(0, 9.2, 3.02); bC.arch(0.8, 1.3, L.uv('win1'), 0xffffff, 1); bC.pop(); bC.pop();
			vine(bC, rng, s * 5.6, 0.4, 6.5, -18.85);
			bC.box(0.06, 0.06, 0.7, s * 4.3, 3.4, -18.6, PAL.dark, {r: 0}); bC.color(0xfff3c4, 3.2).cyl(0.16, 0.1, 0.34, s * 4.3, 2.95, -18.3, null, {seg: 6}); bC.cyl(0, 0.2, 0.14, s * 4.3, 3.29, -18.3, PAL.dark, {seg: 6});
			pot(bC, rng, s * 5.5, 0, -18.2, 1.5, true);
		}
		for (z = -5; z > -15; z -= 9) { lamp(bC, rng, 4.75, z, -1); lamp(bC, rng, -4.75, z - 4, 1); }
		for (z = -33; z > -SEG; z -= 9) { lamp(bC, rng, 4.75, z, -1); lamp(bC, rng, -4.75, z - 4, 1); }
		[[-8, -10], [-38, -40]].forEach(function (p) { mast(bC, -6.2, p[0], 7.0); mast(bC, 6.2, p[1], 7.0); bunting(bC, -6.2, 6.95, p[0], 6.2, 6.95, p[1], 0.8, 16); }); bunting(bC, -4.3, 6.6, -18.9, 4.3, 6.6, -18.9, 1.5, 12);
		// beams of sunlight slanting in under the arch (drawn with the additive shaft material)
		var bx = new L.Builder();
		for (i = 0; i < 4; i++) bx.plane(-2.7 + i * 1.75, 3.6, -20.2 - i * 1.7, 0.8, 0, 0, 1.9, -3.6, -0.6, [0, 0, 1, 1], 0xffffff);
		m.shaftGeo = bx.build();
		return m;
	}
	function segBridge(bC, bS, rng) {
		var m = {ground: 'flag', boats: [], roofs: null, sky: null}, s, z, x, i, Z0 = -17, Z1 = -31;
		slab(bS, 6.4, 70, 0, Z0, 0xe6d8c0); slab(bS, 6.4, 70, Z1, -SEG, 0xe6d8c0); threshold(bS);
		m.roofs = rowHouses(bS, rng, 1, 6.7, 0, Z0 + 0.4).concat(rowHouses(bS, rng, 1, 6.7, Z1 - 0.4, -SEG));
		quayWall(bS, 0, Z0); quayWall(bS, Z1, -SEG);
		// canal walls and the houses along both banks
		for (s = 0; s < 2; s++) { z = s ? Z1 : Z0; bS.color(0xffffff); bS.plane(38, -0.5, z, s ? 32 : -32, 0, 0, 0, 0.5, 0, L.band('stone', 0, 64 * U.stone)); bS.color(0x8fa58a, 0.8); bS.plane(38, -1.7, z, s ? 32 : -32, 0, 0, 0, 0.7, 0, L.band('stone', 0.2, 0.2 + 64 * U.stone));
			for (x = 17.5; x < 60; x += 7.2) { bS.push(x, 0, s ? Z1 - 0.5 : Z0 + 0.5, s ? 0 : Math.PI); house(bS, rng, 7, 2 + ((rng() * 2) | 0), {depth: 6, shop: -1}); bS.pop(); } }
		// the far little bridge over the canal
		bS.push(40, L.WATER_Y, (Z0 + Z1) / 2, Math.PI / 2); archWall(bS, 5.2, 0.2, 6.6, 1.3, -1.3, 7.6, 0xe2d6bf); bS.box(15.4, 0.3, 3.2, 0, 6.6, 0, 0xfff6e0, {r: 0.1}); bS.pop();
		// balustrades along the deck
		for (s = -1; s <= 1; s += 2) {
			bC.box(0.5, 0.22, Z0 - Z1 + 1.6, s * 6.05, 0, (Z0 + Z1) / 2, 0xfff6e0, {r: 0.05}); bC.box(0.44, 0.16, Z0 - Z1 + 1.6, s * 6.05, 1.0, (Z0 + Z1) / 2, 0xfff6e0, {r: 0.05});
			for (z = Z0 + 0.4; z > Z1 - 0.5; z -= 0.62) bC.lathe([[0.1, 0], [0.14, 0.22], [0.07, 0.42], [0.13, 0.66], [0.09, 0.8]], 6, s * 6.05, 0.2, z, 0xf3ead6);
			for (i = 0; i < 2; i++) { z = i ? Z1 - 0.7 : Z0 + 0.7; bC.box(0.6, 1.5, 0.6, s * 6.05, 0, z, 0xe8dcc4, {r: 0.08}); bC.sphere(0.3, s * 6.05, 1.75, z, 0xfff6e0, {seg: 8, rings: 5}); }
			lamp(bC, rng, s * 5.4, (Z0 + Z1) / 2, -s);
			bS.color(0xd9ccb4, 0.8); bS.plane(s * 6.4, -1.1, (Z0 + Z1) / 2, 0, 0, s * (Z1 - Z0) / 2 * -1, 0, 1.1, 0);
		}
		for (z = -3; z > Z0; z -= 6) bollard(bC, -5.85, z); for (z = Z1 - 3; z > -SEG; z -= 6) bollard(bC, -5.85, z);
		planter(bC, rng, -4.9, -8, 0); palm(bC, rng, -4.9, -8, 5.6); planter(bC, rng, -4.9, -40, 0); palm(bC, rng, -4.9, -40, 5.2); cafeSet(bC, rng, 5.25, -9, 0x1aa39a); cafeSet(bC, rng, 5.25, -41, 0xff5a4d);
		mast(bC, -5.4, (Z0 + Z1) / 2 - 1, 6.4); mast(bC, 5.4, (Z0 + Z1) / 2 + 1, 6.4); bunting(bC, -5.4, 6.35, (Z0 + Z1) / 2 - 1, 5.4, 6.35, (Z0 + Z1) / 2 + 1, 0.8, 14);
		m.boats.push({type: 2, x: 13, z: -22, ry: 0.2, tint: 1, ph: 1}, {type: 2, x: 24, z: -27, ry: 2.9, tint: 4, ph: 3}, {type: 0, x: -10, z: -8, ry: 1.7, tint: 2, ph: 2}, {type: 1, x: -20, z: -24, ry: 0.4, tint: 0, ph: 4}, {type: 0, x: -9.2, z: -41, ry: 1.5, tint: 5, ph: 5});
		return m;
	}
	// the little round stage for the character showroom
	function stageGeo() {
		var b = new L.Builder(), rng = KC.rand(5), i, a;
		b.cyl(2.7, 2.85, 0.26, 0, 0, 0, 0xfff6e0, {seg: 28}); b.cyl(2.72, 2.87, 0.12, 0, 0.02, 0, 0xff5a4d, {seg: 28, cap: 0});
		b.push(0, 0.265, 0, 0, 1, 1, 1, -Math.PI / 2); b.disc(1.5, L.uv('paw'), 0xffffff, 24); b.pop();
		for (i = 0; i < 14; i++) { a = i / 14 * TAU; b.color(i % 2 ? 0xffc531 : 0xfff3c4, 2.4).sphere(0.09, Math.cos(a) * 2.5, 0.3, Math.sin(a) * 2.5, null, {seg: 6, rings: 3}); }
		b.cyl(0.06, 0.08, 3.6, -3.1, 0, -1.4, 0xfffaf0, {seg: 6}); b.cyl(0.06, 0.08, 3.6, 3.1, 0, -1.4, 0xfffaf0, {seg: 6}); b.sphere(0.14, -3.1, 3.66, -1.4, 0xffc531, {seg: 6, rings: 4}); b.sphere(0.14, 3.1, 3.66, -1.4, 0xffc531, {seg: 6, rings: 4});
		bunting(b, -3.1, 3.5, -1.4, 3.1, 3.5, -1.4, 0.6, 12);
		pot(b, rng, -2.6, 0, -2.3, 1.6, true); pot(b, rng, 2.6, 0, -2.3, 1.6, true);
		return b.build('aSway');
	}

	/* ---------- the live world: places pooled segments around the camera, bobs the boats, flies the gulls ---------- */
	var st = {scene: null, mats: null, q: 'high', variants: {}, placed: [], seq: [], boats: [], gulls: null, gullData: [], sky: null, sea: null, far: null, mid: null, clouds: null, stage: null, groundGeo: null, ahead: 6, dirty: true, built: false};
	var BUILD = {quay: segQuay, market: segMarket, board: segBoard, gate: segGate, bridge: segBridge, point: segPoint}, COUNT = {quay: 3, market: 3, board: 2, gate: 2, bridge: 2, point: 3};
	var TINTS = [0x2f7fb5, 0xd9534a, 0x3f8f5a, 0xfffaf0, 0xffc531, 0x1aa39a];
	var m4 = new THREE.Matrix4(), v3 = new THREE.Vector3(), q4 = new THREE.Quaternion(), s3 = new THREE.Vector3(1, 1, 1), eu = new THREE.Euler(), col = new THREE.Color(), counts = [0, 0, 0];

	W.init = function (scene, mats, quality) {
		var rng = KC.rand(99), i, im, g;
		st.scene = scene; st.mats = mats; st.q = quality; st.ahead = quality === 'high' ? 6 : 4;
		st.sky = L.makeSky(); st.sky.name = 'sky'; scene.add(st.sky); st.sets = [];
		st.sea = L.makeSea(quality); st.sea.name = 'sea'; scene.add(st.sea);
		st.clouds = new THREE.Mesh(cloudGeo(rng), new THREE.MeshBasicMaterial({vertexColors: true, fog: false})); st.clouds.frustumCulled = false; st.clouds.name = 'clouds'; scene.add(st.clouds);
		st.far = new THREE.Mesh(farGeo(rng), mats.far); st.far.frustumCulled = false; st.far.name = 'far'; scene.add(st.far);
		st.mid = new THREE.Mesh(midGeo(rng), mats.far); st.mid.frustumCulled = false; st.mid.name = 'mid'; scene.add(st.mid);
		[st.sky, st.clouds, st.far, st.mid].forEach(function (o) { o.layers.enable(1); });   // layer 1 = what the water mirrors
		for (i = 0; i < 3; i++) {
			im = new THREE.InstancedMesh(boatGeo(i), mats.prop, 24);
			im.geometry.setAttribute('iTint', new THREE.InstancedBufferAttribute(new Float32Array(24 * 3), 3));
			im.frustumCulled = false; im.count = 0; im.name = 'boats' + i; im.layers.enable(1); scene.add(im); st.boats.push(im);
		}
		var gm = new THREE.MeshLambertMaterial({vertexColors: true});
		gm.onBeforeCompile = function (sh) {
			sh.uniforms.uTime = L.uTime;
			sh.vertexShader = 'attribute float aSway;\nuniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n\ttransformed.y += aSway * sin(uTime * 7.0 + float(gl_InstanceID) * 1.7) * 0.45;');
		};
		st.gulls = new THREE.InstancedMesh(gullGeo(), gm, 8); st.gulls.frustumCulled = false; scene.add(st.gulls);
		for (i = 0; i < 8; i++) st.gullData.push({cx: -26 + rng() * 34, cy: 9 + rng() * 9, cz: -20 - i * 16, r: 6 + rng() * 9, a: rng() * TAU, sp: (0.35 + rng() * 0.3) * (i % 2 ? 1 : -1)});
		st.stage = new THREE.Mesh(stageGeo(), mats.scenery); st.stage.visible = false; st.stage.castShadow = st.stage.receiveShadow = true; scene.add(st.stage);
		g = st.groundGeo = new THREE.BufferGeometry();
		g.setAttribute('position', new THREE.Float32BufferAttribute([-6.4, 0, 0, 6.4, 0, 0, 6.4, 0, -SEG, -6.4, 0, -SEG], 3));
		g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
		g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, SEG / 6, 0, SEG / 6], 2));   // a whole number of tiles, so segments join without a seam
		g.setIndex([0, 1, 2, 0, 2, 3]); g.computeBoundingSphere(); g.computeBoundingBox();
	};
	// builds every segment variant, one per tick so the loading bar moves. Resolves when done.
	W.build = function (onProgress) {
		var kinds = [], k, i, bC = new L.Builder(), bS = new L.Builder();
		for (k in COUNT) for (i = 0; i < COUNT[k]; i++) kinds.push([k, i]);
		return new Promise(function (resolve, reject) {
			var n = 0;
			(function next() {
				try {
					if (n >= kinds.length) { st.built = true; W.reset(1); resolve(); return; }
					var kd = kinds[n], m;
					bC.reset(); bS.reset();
					bC.lod = bS.lod = 0;
					m = BUILD[kd[0]](bC, bS, KC.rand(1000 + n * 77), kd[1]);
					m.kind = kd[0]; m.geoC = bC.build('aSway'); m.geoS = bS.build('aSway'); m.pool = []; m.tris = bC.tris() + bS.tris();
					// the same segment again without bevels, for when it is far down the street
					bC.reset(); bS.reset(); bC.lod = bS.lod = 1;
					BUILD[kd[0]](bC, bS, KC.rand(1000 + n * 77), kd[1]);
					m.farC = bC.build('aSway'); m.farS = bS.build('aSway'); m.trisFar = bC.tris() + bS.tris();
					(st.variants[kd[0]] = st.variants[kd[0]] || []).push(m);
					n++;
					if (onProgress) onProgress(n / kinds.length);
					setTimeout(next, 0);
				} catch (e) { reject(e); }
			})();
		});
	};
	// the town is laid out in zones, in the story order of Track.ZONES; each zone is seven segments. Letters: which kind of segment
	// (q quay, m market street, g old town gate, b canal bridge, o beach boardwalk, p headland, L the headland with the lighthouse).
	var ZPAT = {quay: 'qqqqqqq', oldtown: 'mgmmgmm', canal: 'bmbmbmb', beach: 'ooooooo', lighthouse: 'pppLppp', market: 'mmmmmmm'}, ZKIND = {q: 'quay', m: 'market', g: 'gate', b: 'bridge', o: 'board', p: 'point', L: 'point'};
	function genSeq(seed) {
		var rng = KC.rand(seed * 7 + 3), Z = KC.Track.ZONES, seq = [], last = -1, i, c, k, v;
		for (i = 0; i < 7 * Z.length * 3; i++) {
			c = ZPAT[Z[((i / 7) | 0) % Z.length]].charAt(i % 7); k = ZKIND[c];
			if (c === 'L') v = 0; else do { v = (rng() * COUNT[k]) | 0; } while ((COUNT[k] > 1 && v === last) || (c === 'p' && v === 0));
			last = v; seq.push({kind: k, v: v});
		}
		return seq;
	}
	function segAt(i) { return i < 0 ? {kind: 'quay', v: (-i) % 3} : st.seq[i % st.seq.length]; }
	function show(set, on) { for (var k in set) set[k].visible = on; }
	function place(i) {
		var d = segAt(i), m = st.variants[d.kind][d.v], set = m.pool.pop(), k;
		if (!set) {
			set = {C: new THREE.Mesh(m.geoC, st.mats.scenery), S: new THREE.Mesh(m.geoS, st.mats.scenery), G: new THREE.Mesh(st.groundGeo, st.mats.ground[m.ground])};
			set.C.castShadow = true; set.C.name = d.kind + d.v + '.C'; set.S.name = d.kind + d.v + '.S'; set.G.name = 'ground';
			if (m.shaftGeo) { set.X = new THREE.Mesh(m.shaftGeo, st.mats.shaft); set.X.name = 'shafts'; set.X.renderOrder = 6; }
			st.sets.push({set: set, m: m});
			for (k in set) { set[k].receiveShadow = true; set[k].matrixAutoUpdate = false; st.scene.add(set[k]); }
		}
		for (k in set) { set[k].position.z = -i * SEG; set[k].updateMatrix(); }
		show(set, true);
		st.placed.push({i: i, m: m, set: set, far: -1});
	}
	// a new town layout for a new run (same pieces, new order)
	W.reset = function (seed) {
		var k;
		for (k = 0; k < st.placed.length; k++) { show(st.placed[k].set, false); st.placed[k].m.pool.push(st.placed[k].set); }
		st.placed.length = 0; st.seq = genSeq(seed || 1); st.dirty = true;
	};
	function wrapOff(z, k, P) { var o = (-z * k) % P; if (o < 0) o += P; return o - P / 2; }
	W.update = function (dt, t, focusZ, cam) {
		if (!st.built) return;
		var i0 = Math.floor(-focusZ / SEG) - 1, i1 = i0 + st.ahead + 1, i, k, p, b, im, n, has, g, a, arr;
		for (k = st.placed.length - 1; k >= 0; k--) {
			p = st.placed[k];
			if (p.i < i0 || p.i > i1) { show(p.set, false); p.m.pool.push(p.set); st.placed.splice(k, 1); st.dirty = true; }
		}
		for (i = i0; i <= i1; i++) {
			has = false;
			for (k = 0; k < st.placed.length; k++) if (st.placed[k].i === i) { has = true; break; }
			if (!has) { place(i); st.dirty = true; }
		}
		counts[0] = counts[1] = counts[2] = 0;
		for (k = 0; k < st.placed.length; k++) {
			p = st.placed[k];
			// full detail where the runner is and one segment on (two on the high tier); the far version beyond
			n = p.i > i0 + (st.q === 'high' ? 2 : 1) + (-focusZ / SEG - i0 - 1 > 0.5 ? 1 : 0) ? 1 : 0;
			if (n !== p.far) { p.far = n; p.set.C.geometry = n ? p.m.farC : p.m.geoC; p.set.S.geometry = n ? p.m.farS : p.m.geoS; }
			p.set.C.layers.mask = p.set.S.layers.mask = p.i > i0 && p.i <= i0 + 4 ? 3 : 1;   // the water mirrors the four segments around the runner
			for (i = 0; i < p.m.boats.length; i++) {
				b = p.m.boats[i]; im = st.boats[b.type]; n = counts[b.type];
				if (n >= 24) continue;
				eu.set(Math.sin(t * 0.9 + b.ph) * 0.035, b.ry, Math.sin(t * 1.15 + b.ph * 1.7) * 0.05, 'YXZ');
				m4.compose(v3.set(b.x, L.WATER_Y - 0.28 + Math.sin(t * 1.3 + b.ph) * 0.07, -p.i * SEG + b.z), q4.setFromEuler(eu), s3);
				im.setMatrixAt(n, m4);
				if (st.dirty) { col.set(TINTS[b.tint]); arr = im.geometry.attributes.iTint.array; arr[n * 3] = col.r; arr[n * 3 + 1] = col.g; arr[n * 3 + 2] = col.b; }
				counts[b.type] = n + 1;
			}
		}
		for (i = 0; i < 3; i++) { im = st.boats[i]; im.count = counts[i]; im.instanceMatrix.needsUpdate = true; if (st.dirty) im.geometry.attributes.iTint.needsUpdate = true; }
		st.dirty = false;
		if (st.flockT > 0) st.flockT -= dt;
		for (i = 0; i < st.gullData.length; i++) {
			g = st.gullData[i]; g.a += g.sp * dt; a = g.a;
			if (st.flockT > 0) {   // the whole flock swoops down the street in a V, low overhead
				k = 1 - st.flockT / 5; n = Math.abs(i - 3.5);
				eu.set(Math.sin(t * 9 + i) * 0.25, Math.PI / 2, 0, 'YXZ');
				m4.compose(v3.set((i - 3.5) * 1.15, 5.4 - Math.sin(k * Math.PI) * 1.7 + n * 0.22, focusZ + 14 - k * 95 + n * 1.3), q4.setFromEuler(eu), s3);
				st.gulls.setMatrixAt(i, m4); continue;
			}
			eu.set(0.35 * (g.sp > 0 ? 1 : -1), Math.atan2(-Math.cos(a) * g.sp, -Math.sin(a) * g.sp), 0, 'YXZ');
			m4.compose(v3.set(g.cx + Math.cos(a) * g.r, g.cy + Math.sin(a * 1.7) * 1.2, focusZ + g.cz + Math.sin(a) * g.r), q4.setFromEuler(eu), s3);
			st.gulls.setMatrixAt(i, m4);
		}
		st.gulls.instanceMatrix.needsUpdate = true;
		st.sky.position.copy(cam.position);
		st.clouds.position.set(cam.position.x, 0, cam.position.z); st.clouds.rotation.y = t * 0.004;
		st.sea.position.x = cam.position.x; st.sea.position.z = cam.position.z;
		st.far.position.z = cam.position.z + wrapOff(cam.position.z, 0.06, W.FAR_P);
		st.mid.position.z = cam.position.z + wrapOff(cam.position.z, 0.3, W.MID_P);
	};
	// how high to fly at z (the balloon ride lifts over the old town gate)
	W.skyY = function (z) {
		var k, p, s, zz, e = 0, d;
		for (k = 0; k < st.placed.length; k++) {
			p = st.placed[k]; s = p.m.sky;
			if (!s) continue;
			zz = z + p.i * SEG;
			d = zz > s.z0 ? zz - s.z0 : zz < s.z1 ? s.z1 - zz : 0;
			if (d < 16) e = Math.max(e, s.y * KC.smooth(1 - d / 16));
		}
		return 7 + e;
	};
	// a rooftop near z where the cat can show herself: {x, y, z} or null
	W.roofSpot = function (z) {
		var k, p, i, r, best = null, bd = 1e9, d;
		for (k = 0; k < st.placed.length; k++) {
			p = st.placed[k];
			for (i = 0; p.m.roofs && i < p.m.roofs.length; i++) { r = p.m.roofs[i]; d = Math.abs(-p.i * SEG + r.z - z); if (d < bd) { bd = d; best = W._spot; best.x = r.x; best.y = r.y; best.z = -p.i * SEG + r.z; } }
		}
		return best;
	};
	W._spot = {x: 0, y: 0, z: 0};
	W.setQuality = function (q) {
		var i, s;
		st.q = q; st.ahead = q === 'high' ? 6 : q === 'medium' ? 5 : 3;
		// the tier decides which materials the street wears (PBR or plain diffuse)
		for (i = 0; st.sets && i < st.sets.length; i++) { s = st.sets[i]; s.set.C.material = s.set.S.material = st.mats.scenery; s.set.G.material = st.mats.ground[s.m.ground]; }
		if (st.stage) st.stage.material = st.mats.scenery;
		if (st.sea) { st.sea.material.defines = q === 'low' ? {} : {KC_HI: 1}; st.sea.material.uniforms.uFogNear.value = W.fog(q)[0]; st.sea.material.uniforms.uFogFar.value = W.fog(q)[1]; st.sea.material.needsUpdate = true; }
	};
	// fog [near, far]: the low tier draws fewer segments, so its fog closes in sooner
	// the haze only softens the far end of the street (and hides where new blocks appear)
	// surprise: the gulls come swooping down the street for five seconds
	W.flock = function () { st.flockT = 5; };
	W.fog = function (q) { return q === 'high' ? [150, 300] : q === 'medium' ? [125, 250] : [85, 150]; };
	// time of day, 0 morning .. 2 sunset (see Look.applyTime)
	W.setTime = function (k, lights, post) { L.applyTime(k, {scene: st.scene, lights: lights, mats: st.mats, sky: st.sky, sea: st.sea, post: post}); };
	// on = the mirror pass is about to be drawn: no sea in it, and every segment in its far version
	W.mirror = function (on) {
		var k, p;
		st.sea.visible = !on;
		for (k = 0; k < st.placed.length; k++) { p = st.placed[k]; p.set.C.geometry = on || p.far ? p.m.farC : p.m.geoC; p.set.S.geometry = on || p.far ? p.m.farS : p.m.geoS; }
	};
	// k 0..1: the showroom podium rises out of the street
	W.showStage = function (k) { if (!st.stage) return; k = +k || 0; st.stage.visible = k > 0.01; st.stage.scale.set(0.66, Math.max(0.01, k), 0.66); };
	W.setStageZ = function (z) { if (st.stage) st.stage.position.z = z; };
	W.info = function () { var o = {}, k; for (k in st.variants) o[k] = st.variants[k].map(function (m) { return m.tris + '/' + m.trisFar; }); return o; };
	// test hook: how far apart the centres of the near and far versions of each segment are (0 = same layout)
	W.lodCheck = function () {
		var o = {}, k, i, m, a, b;
		for (k in st.variants) for (i = 0; i < st.variants[k].length; i++) { m = st.variants[k][i]; [['geoS', 'farS'], ['geoC', 'farC']].forEach(function (p) { m[p[0]].computeBoundingBox(); m[p[1]].computeBoundingBox(); a = m[p[0]].boundingBox; b = m[p[1]].boundingBox; o[k + i + p[0]] = +(a.min.distanceTo(b.min) + a.max.distanceTo(b.max)).toFixed(2); }); }
		return o;
	};
	W.dispose = function () {
		var k, i;
		for (k in st.variants) for (i = 0; i < st.variants[k].length; i++) { st.variants[k][i].geoC.dispose(); st.variants[k][i].geoS.dispose(); st.variants[k][i].farC.dispose(); st.variants[k][i].farS.dispose(); }
		[st.sky, st.sea, st.clouds, st.far, st.mid, st.gulls, st.stage].concat(st.boats).forEach(function (m) { if (m) { m.geometry.dispose(); if (m.material !== st.mats.scenery && m.material !== st.mats.prop && m.material !== st.mats.far) m.material.dispose(); } });
		if (st.groundGeo) st.groundGeo.dispose();
		st.variants = {}; st.placed = []; st.boats = []; st.gullData = []; st.built = false;
	};
})();
