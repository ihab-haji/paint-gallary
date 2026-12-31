/* Kitty Chase — the shared look: renderer + lights, palette, the mesh Builder (bevelled, vertex-coloured, merged geometry),
   the texture atlas and ground textures (all painted on canvas once at load), materials, sky and sea shaders.
   Performance rules kept here: one atlas + vertex colours so a whole street segment is one or two draw calls; Lambert for
   scenery (no specular maths), Standard only for vehicles/coins; no alpha test and no transparent scenery. */
(function () {
	'use strict';
	var KC = window.KC, THREE = window.THREE, TAU = Math.PI * 2;
	var L = KC.Look = {};
	var PAL = L.PAL = {
		sea: 0x1fb3ad, seaDeep: 0x0d7f95, seaLight: 0x86e6d6, sand: 0xf2dcae, stone: 0xd8ccb8, stoneDark: 0xa99d88, cobble: 0xd9c8aa,
		terracotta: 0xd9734a, roofDark: 0xb85a38, cream: 0xfff3dc, white: 0xffffff, sunflower: 0xffc531, coral: 0xff5a4d, teal: 0x1aa39a,
		navy: 0x26456e, leaf: 0x5aa84b, leafDark: 0x3d8a45, olive: 0x8f9c58, wood: 0xb07a45, woodDark: 0x7a5030, metal: 0x66727c, dark: 0x2c3540,
		pastel: [0xffd8b5, 0xffe7a6, 0xcdebd6, 0xbfe2f4, 0xf9c9cc, 0xe5d5f2, 0xfff1d6, 0xf8b99c, 0xfde3c8, 0xd9efc2],
		accent: [0x1aa39a, 0x26456e, 0xd9534a, 0x3f8f5a, 0xe8a628, 0x8a5fb0, 0x2f7fb5, 0xb5573a]
	};
	L.uTime = {value: 0};
	L.SUN = new THREE.Vector3(-0.62, 0.62, 0.42).normalize();
	L.FOG = 0xb2daf6;
	L.EXPOSURE = 0.93;
	L.WATER_Y = -1.3;

	/* ---------- Builder ---------- */
	var ccache = {}, tc = new THREE.Color(), NO = {}, tmpM = new THREE.Matrix4(), tmpP = new THREE.Vector3(), tmpQ = new THREE.Quaternion(),
		tmpS = new THREE.Vector3(), tmpE = new THREE.Euler(), WU = 2016 / 2048, WV = 1 - 2016 / 2048, WUV = [WU, WV, WU, WV];
	function lin(hex) { var c = ccache[hex]; if (!c) { tc.set(hex); c = ccache[hex] = [tc.r, tc.g, tc.b]; } return c; }
	var BOX = (function () {
		var P3 = [], f, a, b, s, k, sa, sb, faces = [], extra = [], p, sg, o;
		function vOn(ax, sgn, g) { var su = g[(ax + 1) % 3], sv = g[(ax + 2) % 3]; return (ax * 2 + (sgn > 0 ? 1 : 0)) * 4 + (su < 0 ? (sv < 0 ? 0 : 3) : (sv < 0 ? 1 : 2)); }
		function tri(i, j, m, out, dst) {
			var A = P3[i], B = P3[j], C = P3[m], nx = (B[1] - A[1]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[1] - A[1]),
				ny = (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]), nz = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
			if (nx * out[0] + ny * out[1] + nz * out[2] < 0) dst.push(i, m, j); else dst.push(i, j, m);
		}
		for (f = 0; f < 6; f++) {
			a = f >> 1; s = f & 1 ? 1 : -1;
			for (k = 0; k < 4; k++) { p = [0, 0, 0]; p[a] = s; p[(a + 1) % 3] = ((k === 1 || k === 2) ? 1 : -1) * 0.8; p[(a + 2) % 3] = (k >= 2 ? 1 : -1) * 0.8; P3.push(p); }
		}
		for (f = 0; f < 6; f++) { o = [0, 0, 0]; o[f >> 1] = f & 1 ? 1 : -1; tri(f * 4, f * 4 + 1, f * 4 + 2, o, faces); tri(f * 4, f * 4 + 2, f * 4 + 3, o, faces); }
		for (a = 0; a < 3; a++) for (b = a + 1; b < 3; b++) for (sa = -1; sa <= 1; sa += 2) for (sb = -1; sb <= 1; sb += 2) {
			var c = 3 - a - b; sg = [0, 0, 0]; sg[a] = sa; sg[b] = sb;
			sg[c] = -1; var A1 = vOn(a, sa, sg), B1 = vOn(b, sb, sg);
			sg[c] = 1; var A2 = vOn(a, sa, sg), B2 = vOn(b, sb, sg);
			o = [0, 0, 0]; o[a] = sa; o[b] = sb;
			tri(A1, A2, B2, o, extra); tri(A1, B2, B1, o, extra);
		}
		for (a = -1; a <= 1; a += 2) for (b = -1; b <= 1; b += 2) for (s = -1; s <= 1; s += 2) { sg = [a, b, s]; tri(vOn(0, a, sg), vOn(1, b, sg), vOn(2, s, sg), sg, extra); }
		return {faces: faces, all: faces.concat(extra)};
	})();

	function Builder() {
		this.cap = 16384; this.n = 0; this.icap = 32768; this.ni = 0;
		this.pos = new Float32Array(this.cap * 3); this.nor = new Float32Array(this.cap * 3); this.col = new Float32Array(this.cap * 3);
		this.uv = new Float32Array(this.cap * 2); this.aux = new Float32Array(this.cap); this.idx = new Uint32Array(this.icap);
		this.m = new THREE.Matrix4(); this.nm = new THREE.Matrix3(); this.stack = []; this.ident = true;
		this.r = 1; this.g = 1; this.b = 1; this.a = 0;
		this.lod = 0;   // 1 = the far version of a model: no bevels, fewer sides on round things (same outline, about half the triangles)
	}
	var BP = Builder.prototype;
	function grown(old, len) { var a = new old.constructor(len); a.set(old); return a; }
	BP.reset = function () { this.n = 0; this.ni = 0; this.stack.length = 0; this.m.identity(); this.nm.identity(); this.ident = true; this.a = 0; return this; };
	BP.color = function (hex, k) { var c = lin(hex); k = k === undefined ? 1 : k; this.r = c[0] * k; this.g = c[1] * k; this.b = c[2] * k; return this; };
	BP.aux1 = function (a) { this.a = a; return this; };   // sway weight (scenery) or tint mask (vehicles)
	BP.vert = function (x, y, z, nx, ny, nz, u, v, k) {
		if (this.n >= this.cap) {
			this.cap *= 2; this.pos = grown(this.pos, this.cap * 3); this.nor = grown(this.nor, this.cap * 3); this.col = grown(this.col, this.cap * 3);
			this.uv = grown(this.uv, this.cap * 2); this.aux = grown(this.aux, this.cap);
		}
		var i = this.n, i3 = i * 3, e, q, X, Y, Z, l;
		if (!this.ident) {
			e = this.m.elements; q = this.nm.elements;
			X = e[0] * x + e[4] * y + e[8] * z + e[12]; Y = e[1] * x + e[5] * y + e[9] * z + e[13]; Z = e[2] * x + e[6] * y + e[10] * z + e[14];
			x = X; y = Y; z = Z;
			X = q[0] * nx + q[3] * ny + q[6] * nz; Y = q[1] * nx + q[4] * ny + q[7] * nz; Z = q[2] * nx + q[5] * ny + q[8] * nz;
			nx = X; ny = Y; nz = Z;
		}
		l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
		k = k === undefined ? 1 : k;
		this.pos[i3] = x; this.pos[i3 + 1] = y; this.pos[i3 + 2] = z;
		this.nor[i3] = nx / l; this.nor[i3 + 1] = ny / l; this.nor[i3 + 2] = nz / l;
		this.col[i3] = this.r * k; this.col[i3 + 1] = this.g * k; this.col[i3 + 2] = this.b * k;
		this.uv[i * 2] = u === undefined ? WU : u; this.uv[i * 2 + 1] = v === undefined ? WV : v;
		this.aux[i] = this.a;
		return this.n++;
	};
	BP.tri = function (a, b, c) {
		if (this.ni + 3 > this.icap) { this.icap *= 2; this.idx = grown(this.idx, this.icap); }
		this.idx[this.ni++] = a; this.idx[this.ni++] = b; this.idx[this.ni++] = c;
	};
	BP.quad = function (a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); };
	// seen from both sides (flags, fronds, canopies)
	BP.tri2 = function (a, b, c) { this.tri(a, b, c); this.tri(a, c, b); };
	BP.quad2 = function (a, b, c, d) { this.tri2(a, b, c); this.tri2(a, c, d); };
	// winds the triangle to face the way vertex a's normal points, so kit code never has to think about winding
	BP.triA = function (a, b, c) {
		var p = this.pos, n = this.nor, A = a * 3, B = b * 3, C = c * 3, ux = p[B] - p[A], uy = p[B + 1] - p[A + 1], uz = p[B + 2] - p[A + 2], vx = p[C] - p[A], vy = p[C + 1] - p[A + 1], vz = p[C + 2] - p[A + 2];
		if ((uy * vz - uz * vy) * n[A] + (uz * vx - ux * vz) * n[A + 1] + (ux * vy - uy * vx) * n[A + 2] < 0) this.tri(a, c, b); else this.tri(a, b, c);
	};
	BP.quadA = function (a, b, c, d) { this.triA(a, b, c); this.triA(a, c, d); };
	// nested transforms: push(x, y, z, ry, sx, sy, sz, rx, rz) ... pop()
	BP.push = function (x, y, z, ry, sx, sy, sz, rx, rz) {
		this.stack.push(this.m.clone());
		tmpE.set(rx || 0, ry || 0, rz || 0, 'YXZ');
		tmpM.compose(tmpP.set(x || 0, y || 0, z || 0), tmpQ.setFromEuler(tmpE), tmpS.set(sx || 1, sy || sx || 1, sz || sx || 1));
		this.m.multiply(tmpM); this.nm.getNormalMatrix(this.m); this.ident = false;
		return this;
	};
	BP.pop = function () { this.m.copy(this.stack.pop()); this.nm.getNormalMatrix(this.m); return this; };
	// soft box: centre x/z, bottom at y. o: {r bevel, g bottom shade, t top shade, rx, ry, rz}
	var H3 = [0, 0, 0], p3 = [0, 0, 0], n3 = [0, 0, 0];
	BP.box = function (w, h, d, x, y, z, hex, o) {
		o = o || NO;
		if (hex !== undefined && hex !== null) this.color(hex);
		if (o.rx || o.ry || o.rz) { this.push(x, y, z, o.ry, 1, 1, 1, o.rx, o.rz); this.box(w, h, d, 0, 0, 0, null, {r: o.r, g: o.g, t: o.t}); return this.pop(); }
		var r = o.r === undefined ? Math.min(0.05, Math.min(w, h, d) * 0.22) : o.r, base = this.n, f, a, s, k, u, v, ix, i;
		if (this.lod || r < 0.012) r = 0;   // every box is bevelled; only the far versions of the street (100 m on) and hair-thin rods are not
		var gb = o.g === undefined ? 1 : o.g, gt = o.t === undefined ? 1 : o.t;
		H3[0] = w / 2; H3[1] = h / 2; H3[2] = d / 2;
		for (f = 0; f < 6; f++) {
			a = f >> 1; s = f & 1 ? 1 : -1; u = (a + 1) % 3; v = (a + 2) % 3;
			n3[0] = n3[1] = n3[2] = 0; n3[a] = s;
			for (k = 0; k < 4; k++) {
				p3[a] = s * H3[a]; p3[u] = ((k === 1 || k === 2) ? 1 : -1) * (H3[u] - r); p3[v] = (k >= 2 ? 1 : -1) * (H3[v] - r);
				this.vert(x + p3[0], y + H3[1] + p3[1], z + p3[2], n3[0], n3[1], n3[2], undefined, undefined, p3[1] < 0 ? gb : gt);
			}
		}
		ix = r > 0 ? BOX.all : BOX.faces;
		for (i = 0; i < ix.length; i += 3) this.tri(base + ix[i], base + ix[i + 1], base + ix[i + 2]);
		return this;
	};
	// cylinder / cone: radius top, radius bottom, height; bottom centre at (x, y, z). o: {seg, cap 0|1|2, g, rx, ry, rz}
	BP.cyl = function (rt, rb, h, x, y, z, hex, o) {
		o = o || NO;
		if (hex !== undefined && hex !== null) this.color(hex);
		if (o.rx || o.ry || o.rz) { this.push(x, y, z, o.ry, 1, 1, 1, o.rx, o.rz); this.cyl(rt, rb, h, 0, 0, 0, null, {seg: o.seg, cap: o.cap, g: o.g}); return this.pop(); }
		var seg = o.seg || 10, cap = o.cap === undefined ? 1 : o.cap, i, a, cs, sn, base = this.n, sl = (rb - rt) / h, nl = 1 / Math.sqrt(1 + sl * sl), gb = o.g === undefined ? 1 : o.g, p, c;
		if (this.lod && Math.max(rt, rb) < 0.7) seg = Math.max(4, Math.round(seg * 0.6));
		for (i = 0; i <= seg; i++) {
			a = i / seg * TAU; cs = Math.cos(a); sn = Math.sin(a);
			this.vert(x + cs * rb, y, z + sn * rb, cs * nl, sl * nl, sn * nl, undefined, undefined, gb);
			this.vert(x + cs * rt, y + h, z + sn * rt, cs * nl, sl * nl, sn * nl);
		}
		for (i = 0; i < seg; i++) { p = base + i * 2; this.tri(p, p + 1, p + 3); this.tri(p, p + 3, p + 2); }
		if (cap >= 1 && rt > 0.001) {
			c = this.vert(x, y + h, z, 0, 1, 0); p = this.n;
			for (i = 0; i <= seg; i++) { a = i / seg * TAU; this.vert(x + Math.cos(a) * rt, y + h, z + Math.sin(a) * rt, 0, 1, 0); }
			for (i = 0; i < seg; i++) this.tri(c, p + i + 1, p + i);
		}
		if (cap === 2) {
			c = this.vert(x, y, z, 0, -1, 0, undefined, undefined, gb); p = this.n;
			for (i = 0; i <= seg; i++) { a = i / seg * TAU; this.vert(x + Math.cos(a) * rb, y, z + Math.sin(a) * rb, 0, -1, 0, undefined, undefined, gb); }
			for (i = 0; i < seg; i++) this.tri(c, p + i, p + i + 1);
		}
		return this;
	};
	// ball: centre (x, y, z). o: {seg, sx, sy, sz, g bottom shade}
	BP.sphere = function (r, x, y, z, hex, o) {
		o = o || NO;
		if (hex !== undefined && hex !== null) this.color(hex);
		var seg = o.seg || 8, rings = o.rings || Math.max(4, (seg >> 1) + 1), sx = o.sx || 1, sy = o.sy || 1, sz = o.sz || 1, gb = o.g === undefined ? 1 : o.g,
			base = this.n, i, j, ph, th, nx, ny, nz, a, b;
		if (this.lod) { seg = Math.max(r < 0.3 ? 4 : 5, Math.round(seg * 0.7)); rings = Math.max(r < 0.3 ? 2 : 3, Math.round(rings * 0.7)); }
		for (j = 0; j <= rings; j++) {
			ph = j / rings * Math.PI;
			for (i = 0; i <= seg; i++) {
				th = i / seg * TAU; nx = Math.sin(ph) * Math.cos(th); ny = Math.cos(ph); nz = Math.sin(ph) * Math.sin(th);
				this.vert(x + nx * r * sx, y + ny * r * sy, z + nz * r * sz, nx / sx, ny / sy, nz / sz, undefined, undefined, 1 + (gb - 1) * (j / rings));
			}
		}
		for (j = 0; j < rings; j++) for (i = 0; i < seg; i++) { a = base + j * (seg + 1) + i; b = a + seg + 1; if (j > 0) this.tri(a, a + 1, b); if (j < rings - 1) this.tri(a + 1, b + 1, b); }
		return this;
	};
	// flat rectangle: centre + half vectors U and V (normal = U x V). uv = [u0, v0, u1, v1] in the atlas
	BP.plane = function (cx, cy, cz, ux, uy, uz, vx, vy, vz, uv, hex) {
		if (hex !== undefined && hex !== null) this.color(hex);
		uv = uv || WUV;
		var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
		var a = this.vert(cx - ux - vx, cy - uy - vy, cz - uz - vz, nx, ny, nz, uv[0], uv[1]), b = this.vert(cx + ux - vx, cy + uy - vy, cz + uz - vz, nx, ny, nz, uv[2], uv[1]),
			c = this.vert(cx + ux + vx, cy + uy + vy, cz + uz + vz, nx, ny, nz, uv[2], uv[3]), d = this.vert(cx - ux + vx, cy - uy + vy, cz - uz + vz, nx, ny, nz, uv[0], uv[3]);
		this.quad(a, b, c, d);
		return this;
	};
	// surface of revolution: pts = [[radius, y, hex?], ...] from the bottom up
	BP.lathe = function (pts, seg, x, y, z, hex) {
		if (hex !== undefined && hex !== null) this.color(hex);
		var base = this.n, n = pts.length, i, j, a, b, dr, dy, l, th;
		for (j = 0; j < n; j++) {
			a = pts[Math.max(0, j - 1)]; b = pts[Math.min(n - 1, j + 1)]; dr = b[0] - a[0]; dy = b[1] - a[1]; l = Math.sqrt(dr * dr + dy * dy) || 1;
			if (pts[j][2] !== undefined) this.color(pts[j][2]);
			for (i = 0; i <= seg; i++) { th = i / seg * TAU; this.vert(x + pts[j][0] * Math.cos(th), y + pts[j][1], z + pts[j][0] * Math.sin(th), dy / l * Math.cos(th), -dr / l, dy / l * Math.sin(th)); }
		}
		for (j = 0; j < n - 1; j++) for (i = 0; i < seg; i++) { a = base + j * (seg + 1) + i; b = a + seg + 1; this.tri(a, b, a + 1); this.tri(a + 1, b, b + 1); }
		return this;
	};
	// textured disc at the origin of the current transform, facing +Z
	BP.disc = function (r, uv, hex, seg) {
		if (hex !== undefined && hex !== null) this.color(hex);
		uv = uv || WUV; seg = seg || 14; if (this.lod) seg = Math.max(6, seg >> 1);
		var um = (uv[0] + uv[2]) / 2, vm = (uv[1] + uv[3]) / 2, ud = (uv[2] - uv[0]) / 2, vd = (uv[3] - uv[1]) / 2, c = this.vert(0, 0, 0, 0, 0, 1, um, vm), p = this.n, i, a;
		for (i = 0; i <= seg; i++) { a = i / seg * TAU; this.vert(Math.cos(a) * r, Math.sin(a) * r, 0, 0, 0, 1, um + Math.cos(a) * ud, vm + Math.sin(a) * vd); }
		for (i = 0; i < seg; i++) this.tri(c, p + i, p + i + 1);
		return this;
	};
	// textured rectangle with a round top (arched window or door): bottom centre at the origin, facing +Z. round = 0 gives a plain rectangle
	BP.arch = function (w, h, uv, hex, round) {
		if (hex !== undefined && hex !== null) this.color(hex);
		uv = uv || WUV;
		var R = w / 2, hr = round === 0 ? h : h - R, self = this, seg = round === 0 ? 1 : (this.lod ? 4 : 8), i, a, c, p;
		function pt(px, py) { return self.vert(px, py, 0, 0, 0, 1, uv[0] + (px + R) / w * (uv[2] - uv[0]), uv[1] + py / h * (uv[3] - uv[1])); }
		c = pt(0, 0); p = this.n; pt(R, 0);
		if (round === 0) { pt(R, h); pt(-R, h); } else for (i = 0; i <= seg; i++) { a = i / seg * Math.PI; pt(Math.cos(a) * R, hr + Math.sin(a) * R); }
		pt(-R, 0);
		for (i = p; i < this.n - 1; i++) this.tri(c, i, i + 1);
		return this;
	};
	BP.tris = function () { return this.ni / 3; };
	BP.build = function (auxName) {
		var g = new THREE.BufferGeometry(), n = this.n, i, nb = new Int8Array(n * 3), ab;
		for (i = 0; i < n * 3; i++) nb[i] = Math.round(this.nor[i] * 127);
		g.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(0, n * 3), 3));
		g.setAttribute('normal', new THREE.BufferAttribute(nb, 3, true));
		g.setAttribute('color', new THREE.BufferAttribute(this.col.slice(0, n * 3), 3));
		g.setAttribute('uv', new THREE.BufferAttribute(this.uv.slice(0, n * 2), 2));
		if (auxName) { ab = new Uint8Array(n); for (i = 0; i < n; i++) ab[i] = Math.round(Math.min(1, this.aux[i]) * 255); g.setAttribute(auxName, new THREE.BufferAttribute(ab, 1, true)); }
		g.setIndex(new THREE.BufferAttribute(n > 65535 ? this.idx.slice(0, this.ni) : new Uint16Array(this.idx.subarray(0, this.ni)), 1));
		g.computeBoundingBox(); g.computeBoundingSphere();
		return g;
	};
	L.Builder = Builder;
	L.lin = lin;

	/* ---------- the atlas ---------- */
	var AT = {}, AS = 2048;
	function reg(name, x, y, w, h) { AT[name] = [x / AS, 1 - (y + h) / AS, (x + w) / AS, 1 - y / AS]; }
	// uv rect of a picture; band(name, a, b) = a tiling strip from u = a to u = b
	L.uv = function (name) { return AT[name]; };
	L.band = function (name, a, b) { var r = AT[name]; return [a, r[1], b, r[3]]; };
	L.U = {roof: 1 / 9.6, stone: 1 / 12.8, awn: 1 / 8, hazard: 1 / 6.4, chev: 1 / 12.8, plank: 1 / 10};
	function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
	function lg(c, x0, y0, x1, y1, st) { var g = c.createLinearGradient(x0, y0, x1, y1), i; for (i = 0; i < st.length; i += 2) g.addColorStop(st[i], st[i + 1]); return g; }
	function fr(c, col, x, y, w, h) { c.fillStyle = col; c.fillRect(x, y, w, h); }
	function circ(c, col, x, y, r) { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
	function ell(c, col, x, y, rx, ry, rot) { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, rx, ry, rot || 0, 0, TAU); c.fill(); }
	function glass(c, x, y, w, h) {
		fr(c, lg(c, 0, y, 0, y + h, [0, '#8fd0ee', 0.55, '#4b9fc9', 1, '#2c7ba6']), x, y, w, h);
		fr(c, lg(c, 0, y, 0, y + h * 0.3, [0, 'rgba(8,40,70,0.38)', 1, 'rgba(8,40,70,0)']), x, y, w, h * 0.3);
		c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.fillStyle = 'rgba(255,255,255,0.3)';
		c.beginPath(); c.moveTo(x + w * 0.1, y + h); c.lineTo(x + w * 0.5, y); c.lineTo(x + w * 0.68, y); c.lineTo(x + w * 0.28, y + h); c.fill();
		c.beginPath(); c.moveTo(x + w * 0.6, y + h); c.lineTo(x + w * 0.86, y + h * 0.3); c.lineTo(x + w * 0.92, y + h * 0.3); c.lineTo(x + w * 0.66, y + h); c.fill(); c.restore();
	}
	function windowArt(c, x, y, frame, kind) {
		var w = 256, h = 320, m = 24;
		fr(c, frame, x, y, w, h);
		if (kind === 'arch') { c.save(); c.beginPath(); c.moveTo(x + m, y + h - m); c.lineTo(x + m, y + 128); c.arc(x + 128, y + 128, 128 - m, Math.PI, 0); c.lineTo(x + w - m, y + h - m); c.closePath(); c.clip(); glass(c, x, y, w, h); c.restore(); }
		else glass(c, x + m, y + m, w - 2 * m, h - 2 * m);
		c.fillStyle = frame;
		if (kind === 'door') { fr(c, frame, x + 122, y + m, 12, h - 2 * m); fr(c, frame, x + m, y + 200, w - 2 * m, 12); rr(c, x + m + 6, y + 218, 86, 72, 6); c.fill(); rr(c, x + 140, y + 218, 86, 72, 6); c.fill();
			c.fillStyle = 'rgba(0,0,0,0.1)'; rr(c, x + m + 16, y + 228, 66, 52, 4); c.fill(); rr(c, x + 150, y + 228, 66, 52, 4); c.fill(); }
		else { fr(c, frame, x + 122, y + m, 12, h - 2 * m); fr(c, frame, x + m, y + (kind === 'arch' ? 132 : 110), w - 2 * m, 10); if (kind !== 'arch') fr(c, frame, x + m, y + 204, w - 2 * m, 10); }
		if (kind === 'blind') { for (var i = 0; i < 5; i++) fr(c, i % 2 ? '#ffe9a8' : '#ffc94d', x + m, y + m + i * 22, w - 2 * m, 22); fr(c, 'rgba(0,0,0,0.18)', x + m, y + m + 110, w - 2 * m, 6); }
		if (kind === 'curtain') { c.fillStyle = 'rgba(255,244,222,0.85)'; c.beginPath(); c.moveTo(x + m, y + m); c.quadraticCurveTo(x + 100, y + 120, x + m, y + 230); c.fill(); c.beginPath(); c.moveTo(x + w - m, y + m); c.quadraticCurveTo(x + 156, y + 120, x + w - m, y + 230); c.fill(); }
		c.strokeStyle = 'rgba(0,0,0,0.16)'; c.lineWidth = 3; c.strokeRect(x + m, y + m, w - 2 * m, h - 2 * m);
		fr(c, 'rgba(0,0,0,0.1)', x, y + h - 10, w, 10);
	}
	function doorArt(c, x, y, col, dark, kind) {
		var w = 256, h = 320, i;
		fr(c, '#e9dcc4', x, y, w, h);
		c.fillStyle = col;
		if (kind === 'arch') { c.beginPath(); c.moveTo(x + 22, y + h); c.lineTo(x + 22, y + 128); c.arc(x + 128, y + 128, 106, Math.PI, 0); c.lineTo(x + w - 22, y + h); c.fill();
			c.save(); c.beginPath(); c.arc(x + 128, y + 128, 88, Math.PI, 0); c.closePath(); c.clip(); glass(c, x + 30, y + 30, 196, 110); c.restore();
			c.strokeStyle = col; c.lineWidth = 9; for (i = 1; i < 4; i++) { c.beginPath(); c.moveTo(x + 128, y + 128); c.lineTo(x + 128 + Math.cos(Math.PI + i * Math.PI / 4) * 92, y + 128 + Math.sin(Math.PI + i * Math.PI / 4) * 92); c.stroke(); }
			fr(c, col, x + 36, y + 122, 184, 14);
		} else fr(c, col, x + 22, y + 18, w - 44, h - 18);
		c.fillStyle = dark;
		var top = kind === 'arch' ? 150 : 40;
		if (kind === 'panes') { glass(c, x + 44, y + 40, 168, 90); fr(c, col, x + 124, y + 40, 8, 90); fr(c, col, x + 44, y + 81, 168, 8); top = 150; c.fillStyle = dark; }
		rr(c, x + 42, y + top, 76, (h - top - 30) * 0.5, 8); c.fill(); rr(c, x + 138, y + top, 76, (h - top - 30) * 0.5, 8); c.fill();
		rr(c, x + 42, y + top + (h - top - 30) * 0.5 + 12, 76, (h - top - 30) * 0.5 - 12, 8); c.fill(); rr(c, x + 138, y + top + (h - top - 30) * 0.5 + 12, 76, (h - top - 30) * 0.5 - 12, 8); c.fill();
		fr(c, 'rgba(0,0,0,0.22)', x + 126, y + (kind === 'arch' ? 136 : 18), 4, h);
		circ(c, '#f4c542', x + 112, y + 226, 9); circ(c, '#f4c542', x + 144, y + 226, 9); circ(c, 'rgba(255,255,255,0.7)', x + 110, y + 223, 3);
		fr(c, 'rgba(0,0,0,0.18)', x + 22, y + h - 8, w - 44, 8);
	}
	function shopArt(c, x, y, frame, kind) {
		var w = 384, h = 256, i, px, py, cols;
		fr(c, frame, x, y, w, h); glass(c, x + 16, y + 16, w - 32, h - 40);
		fr(c, 'rgba(20,40,60,0.25)', x + 16, y + 16, w - 32, h - 40);
		fr(c, '#f6ead2', x + 16, y + 150, w - 32, 10); fr(c, '#f6ead2', x + 16, y + 88, w - 32, 8);
		if (kind === 'bakery') {
			for (i = 0; i < 4; i++) { px = x + 62 + i * 88; ell(c, '#d99a52', px, y + 132, 34, 19); ell(c, '#f0bd73', px - 4, y + 126, 24, 9); c.strokeStyle = '#a8662c'; c.lineWidth = 3; c.beginPath(); c.moveTo(px - 14, y + 122); c.lineTo(px - 6, y + 138); c.moveTo(px + 2, y + 120); c.lineTo(px + 10, y + 138); c.stroke(); }
			for (i = 0; i < 5; i++) { c.save(); c.translate(x + 60 + i * 66, y + 78); c.rotate(-0.5); rr(c, -9, -34, 18, 68, 9); c.fillStyle = '#e2a85c'; c.fill(); fr(c, '#b9752f', -7, -14, 14, 3); fr(c, '#b9752f', -7, 4, 14, 3); c.restore(); }
			for (i = 0; i < 3; i++) { px = x + 78 + i * 114; fr(c, '#fff', px - 34, y + 196, 68, 14); ell(c, '#f7a8b8', px, y + 190, 30, 16); circ(c, '#e23b4e', px, y + 174, 7); }
		} else if (kind === 'ice') {
			cols = ['#ff9ec4', '#9be3c3', '#fff0b8', '#b98a5e', '#c9a9f2', '#ffb347'];
			for (i = 0; i < 6; i++) { px = x + 48 + i * 58; fr(c, '#dfe9ef', px - 24, y + 164, 48, 44); ell(c, cols[i], px, y + 166, 23, 14); ell(c, 'rgba(255,255,255,0.5)', px - 7, y + 160, 8, 4); }
			for (i = 0; i < 5; i++) { px = x + 62 + i * 66; c.fillStyle = '#e8b56a'; c.beginPath(); c.moveTo(px - 15, y + 108); c.lineTo(px + 15, y + 108); c.lineTo(px, y + 148); c.fill(); circ(c, cols[(i * 2 + 1) % 6], px, y + 100, 17); circ(c, cols[i % 6], px, y + 80, 14); circ(c, 'rgba(255,255,255,0.55)', px - 5, y + 74, 4); }
			for (i = 0; i < 5; i++) { px = x + 52 + i * 70; rr(c, px - 16, y + 34, 32, 44, 8); c.fillStyle = cols[(i + 3) % 6]; c.fill(); fr(c, '#fff', px - 16, y + 44, 32, 8); }
		} else if (kind === 'fish') {
			fr(c, '#eaf6fb', x + 16, y + 160, w - 32, 56);
			for (i = 0; i < 16; i++) circ(c, i % 2 ? '#d5ecf5' : '#ffffff', x + 30 + i * 22, y + 166 + (i % 3) * 14, 13);
			cols = ['#9fb7c4', '#ff8d6b', '#6fb3d9', '#c2cfd6', '#f2b54a'];
			for (i = 0; i < 5; i++) { px = x + 64 + (i % 3) * 110 + (i > 2 ? 54 : 0); py = y + (i > 2 ? 196 : 174); ell(c, cols[i], px, py, 34, 13); c.beginPath(); c.moveTo(px + 30, py); c.lineTo(px + 50, py - 13); c.lineTo(px + 50, py + 13); c.fill(); circ(c, '#fff', px - 20, py - 3, 5); circ(c, '#223', px - 21, py - 3, 2.5); ell(c, 'rgba(255,255,255,0.4)', px, py - 5, 20, 3); }
			for (i = 0; i < 3; i++) { px = x + 78 + i * 114; c.strokeStyle = '#f6ead2'; c.lineWidth = 4; c.beginPath(); c.moveTo(px, y + 16); c.lineTo(px, y + 52); c.stroke(); ell(c, cols[i + 1], px, y + 78, 14, 30); c.beginPath(); c.moveTo(px, y + 104); c.lineTo(px - 13, y + 124); c.lineTo(px + 13, y + 124); c.fill(); }
		} else {
			cols = ['#ff6f91', '#ffc531', '#ff8a4c', '#c77dff', '#ffffff', '#ff5a4d'];
			for (i = 0; i < 5; i++) { px = x + 56 + i * 68; c.fillStyle = i % 2 ? '#7ec8c2' : '#f2a65a'; c.beginPath(); c.moveTo(px - 22, y + 168); c.lineTo(px + 22, y + 168); c.lineTo(px + 16, y + 214); c.lineTo(px - 16, y + 214); c.fill();
				for (var k = 0; k < 7; k++) { var ax = px + Math.cos(k * 0.9) * 20, ay = y + 142 - Math.abs(Math.sin(k * 1.7)) * 26; c.strokeStyle = '#4f9d4a'; c.lineWidth = 3; c.beginPath(); c.moveTo(px, y + 168); c.lineTo(ax, ay); c.stroke(); circ(c, cols[(i + k) % 6], ax, ay, 9); circ(c, '#fff3b0', ax, ay, 3); } }
			for (i = 0; i < 6; i++) { px = x + 46 + i * 58; ell(c, '#5aa84b', px, y + 70, 22, 16); circ(c, cols[i], px - 8, y + 62, 8); circ(c, cols[(i + 2) % 6], px + 8, y + 66, 8); circ(c, cols[(i + 4) % 6], px, y + 76, 7); fr(c, '#b07a45', px - 14, y + 80, 28, 8); }
		}
		c.strokeStyle = 'rgba(0,0,0,0.2)'; c.lineWidth = 3; c.strokeRect(x + 16, y + 16, w - 32, h - 40);
		fr(c, 'rgba(255,255,255,0.14)', x + 16, y + 16, 60, h - 40);
		fr(c, 'rgba(0,0,0,0.16)', x, y + h - 22, w, 6);
	}
	function signArt(c, x, y, ring, kind) {
		var cx = x + 128, cy = y + 128, i;
		circ(c, ring, cx, cy, 128); circ(c, '#fff6e0', cx, cy, 104); c.strokeStyle = 'rgba(0,0,0,0.12)'; c.lineWidth = 4; c.beginPath(); c.arc(cx, cy, 104, 0, TAU); c.stroke();
		c.lineCap = 'round'; c.lineJoin = 'round';
		if (kind === 'bakery') { c.strokeStyle = '#b9752f'; c.lineWidth = 26; c.beginPath(); c.arc(cx - 30, cy - 8, 32, 0.6, TAU - 0.3); c.stroke(); c.beginPath(); c.arc(cx + 30, cy - 8, 32, Math.PI + 0.3, Math.PI * 3 - 0.6); c.stroke(); c.beginPath(); c.moveTo(cx - 52, cy + 50); c.quadraticCurveTo(cx, cy + 4, cx + 52, cy + 50); c.stroke();
			c.strokeStyle = '#e8ae62'; c.lineWidth = 10; c.beginPath(); c.arc(cx - 30, cy - 8, 32, 1.2, 4.6); c.stroke(); c.beginPath(); c.arc(cx + 30, cy - 8, 32, 4.9, 8.2); c.stroke(); }
		else if (kind === 'ice') { c.fillStyle = '#e8b56a'; c.beginPath(); c.moveTo(cx - 36, cy + 4); c.lineTo(cx + 36, cy + 4); c.lineTo(cx, cy + 86); c.fill(); c.strokeStyle = '#c48a3c'; c.lineWidth = 4; for (i = -1; i < 2; i++) { c.beginPath(); c.moveTo(cx + i * 18 - 10, cy + 8); c.lineTo(cx + i * 6 + 6, cy + 56); c.stroke(); }
			circ(c, '#ff9ec4', cx - 20, cy - 16, 32); circ(c, '#9be3c3', cx + 22, cy - 18, 30); circ(c, '#fff0b8', cx, cy - 52, 30); circ(c, 'rgba(255,255,255,0.6)', cx - 10, cy - 62, 8); circ(c, '#e23b4e', cx + 4, cy - 84, 10); }
		else if (kind === 'fish') { ell(c, '#2f8fb8', cx - 10, cy, 66, 36); c.beginPath(); c.moveTo(cx + 46, cy); c.lineTo(cx + 88, cy - 34); c.lineTo(cx + 88, cy + 34); c.fill(); circ(c, '#fff', cx - 44, cy - 8, 12); circ(c, '#16324a', cx - 46, cy - 8, 6); c.strokeStyle = '#8fd0ee'; c.lineWidth = 6; for (i = 0; i < 3; i++) { c.beginPath(); c.arc(cx - 14 + i * 22, cy, 18, -0.9, 0.9); c.stroke(); } }
		else if (kind === 'flower') { for (i = 0; i < 6; i++) ell(c, i % 2 ? '#ff6f91' : '#ff8fa8', cx + Math.cos(i * TAU / 6) * 40, cy - 14 + Math.sin(i * TAU / 6) * 40, 28, 28); circ(c, '#ffc531', cx, cy - 14, 24); c.strokeStyle = '#4f9d4a'; c.lineWidth = 12; c.beginPath(); c.moveTo(cx, cy + 40); c.lineTo(cx, cy + 92); c.stroke(); ell(c, '#5aa84b', cx + 24, cy + 70, 22, 10, -0.5); }
		else if (kind === 'cafe') { c.fillStyle = '#d9534a'; rr(c, cx - 50, cy - 8, 86, 70, 16); c.fill(); c.strokeStyle = '#d9534a'; c.lineWidth = 14; c.beginPath(); c.arc(cx + 44, cy + 22, 22, -1.2, 1.2); c.stroke(); fr(c, '#d9534a', cx - 66, cy + 68, 120, 12); c.strokeStyle = '#b9a58a'; c.lineWidth = 8; for (i = -1; i < 2; i++) { c.beginPath(); c.moveTo(cx - 8 + i * 26, cy - 24); c.quadraticCurveTo(cx - 20 + i * 26, cy - 44, cx - 8 + i * 26, cy - 64); c.stroke(); } }
		else { c.strokeStyle = '#26456e'; c.lineWidth = 16; c.beginPath(); c.moveTo(cx, cy - 46); c.lineTo(cx, cy + 66); c.moveTo(cx - 36, cy - 22); c.lineTo(cx + 36, cy - 22); c.stroke(); c.beginPath(); c.arc(cx, cy + 6, 60, 0.25, Math.PI - 0.25); c.stroke(); c.lineWidth = 12; c.beginPath(); c.arc(cx, cy - 62, 16, 0, TAU); c.stroke(); }
	}
	function catArt(c, cx, cy, s) {   // the lost kitty: fluffy cream face, grey-brown points, blue eyes
		var i;
		for (i = 0; i < 12; i++) circ(c, '#fff6e6', cx + Math.cos(i * TAU / 12) * 50 * s, cy + 6 * s + Math.sin(i * TAU / 12) * 44 * s, 20 * s);
		c.fillStyle = '#a89684'; c.beginPath(); c.moveTo(cx - 54 * s, cy - 26 * s); c.lineTo(cx - 44 * s, cy - 76 * s); c.lineTo(cx - 14 * s, cy - 44 * s); c.fill(); c.beginPath(); c.moveTo(cx + 54 * s, cy - 26 * s); c.lineTo(cx + 44 * s, cy - 76 * s); c.lineTo(cx + 14 * s, cy - 44 * s); c.fill();
		ell(c, '#fffaf0', cx, cy, 54 * s, 46 * s); ell(c, '#c9b8a6', cx, cy + 8 * s, 30 * s, 24 * s); ell(c, '#fffaf0', cx, cy + 20 * s, 22 * s, 14 * s);
		circ(c, '#3f9ee0', cx - 22 * s, cy - 4 * s, 11 * s); circ(c, '#3f9ee0', cx + 22 * s, cy - 4 * s, 11 * s); circ(c, '#12263a', cx - 22 * s, cy - 4 * s, 6 * s); circ(c, '#12263a', cx + 22 * s, cy - 4 * s, 6 * s); circ(c, '#fff', cx - 25 * s, cy - 8 * s, 3 * s); circ(c, '#fff', cx + 19 * s, cy - 8 * s, 3 * s);
		c.fillStyle = '#ff8fa3'; c.beginPath(); c.moveTo(cx - 6 * s, cy + 10 * s); c.lineTo(cx + 6 * s, cy + 10 * s); c.lineTo(cx, cy + 17 * s); c.fill();
	}
	L.makeAtlas = function (size) {
		var cv = document.createElement('canvas'), c = cv.getContext('2d'), rng = KC.rand(11), i, j, x, y, k, cols;
		cv.width = cv.height = size; c.scale(size / AS, size / AS);
		// roof tiles (one course, tiles side by side)
		reg('roof', 0, 8, AS, 144);
		cols = ['#d9734a', '#cf6a42', '#e08258', '#c96239', '#d67a52', '#e28b5f'];
		for (i = 0; i < 32; i++) { x = i * 64; fr(c, cols[(rng() * 6) | 0], x, 0, 64, 160);
			fr(c, lg(c, x, 0, x + 64, 0, [0, 'rgba(70,24,8,0.42)', 0.22, 'rgba(70,24,8,0)', 0.5, 'rgba(255,232,200,0.26)', 0.8, 'rgba(70,24,8,0)', 1, 'rgba(70,24,8,0.46)']), x, 0, 64, 160); }
		fr(c, lg(c, 0, 96, 0, 160, [0, 'rgba(60,20,6,0)', 1, 'rgba(60,20,6,0.5)']), 0, 96, AS, 64); fr(c, 'rgba(255,240,220,0.2)', 0, 0, AS, 10);
		// stone blocks
		reg('stone', 0, 166, AS, 148);
		cols = ['#ece2cf', '#e2d6c0', '#f3ebdb', '#d9ccb4', '#e8dcc4'];
		fr(c, '#b8ab94', 0, 160, AS, 160);
		for (j = 0; j < 2; j++) for (i = 0; i <= 16; i++) { x = i * 128 - j * 64; y = 160 + j * 80; c.fillStyle = cols[(i * 7 + j * 3) % 5]; rr(c, x + 3, y + 3, 122, 74, 9); c.fill(); fr(c, 'rgba(255,255,255,0.35)', x + 10, y + 5, 108, 4); fr(c, 'rgba(90,70,40,0.16)', x + 10, y + 68, 108, 5); }
		// awnings
		[['awnR', '#ff5a4d'], ['awnT', '#1aa39a'], ['awnY', '#ffc531']].forEach(function (a, n) {
			y = 320 + n * 80; reg(a[0], 0, y + 6, AS, 68);
			for (i = 0; i < 32; i++) fr(c, i % 2 ? '#fff8ea' : a[1], i * 64, y, 64, 80);
			fr(c, lg(c, 0, y, 0, y + 80, [0, 'rgba(0,0,0,0.22)', 0.5, 'rgba(0,0,0,0)', 1, 'rgba(255,255,255,0.12)']), 0, y, AS, 80);
		});
		// hazard stripes (obstacles) and chevrons (ramps: the safe way up)
		reg('hazard', 0, 566, AS, 68); fr(c, '#fff8ea', 0, 560, AS, 80); c.fillStyle = '#ff4338';
		for (i = -1; i < 17; i++) { c.beginPath(); c.moveTo(i * 128, 640); c.lineTo(i * 128 + 64, 640); c.lineTo(i * 128 + 144, 560); c.lineTo(i * 128 + 80, 560); c.fill(); }
		reg('chev', 0, 646, AS, 68); fr(c, '#ffc531', 0, 640, AS, 80); c.strokeStyle = '#fff8e0'; c.lineWidth = 16; c.lineJoin = 'miter';
		for (i = 0; i < 16; i++) { c.beginPath(); c.moveTo(i * 128 + 34, 650); c.lineTo(i * 128 + 74, 680); c.lineTo(i * 128 + 34, 710); c.stroke(); }
		// wood planks
		reg('plank', 0, 726, AS, 116);
		for (j = 0; j < 3; j++) { y = 720 + j * 43; for (x = 0; x < AS;) { k = 300 + ((rng() * 400) | 0); if (x + k > AS - 200) k = AS - x; fr(c, ['#e6cfa6', '#dcc195', '#edd9b4', '#d5b98c'][(rng() * 4) | 0], x, y, k, 43); fr(c, 'rgba(90,60,30,0.3)', x + k - 3, y, 3, 43); x += k; }
			fr(c, 'rgba(90,60,30,0.34)', 0, y + 40, AS, 3); fr(c, 'rgba(255,255,255,0.22)', 0, y, AS, 3);
			c.strokeStyle = 'rgba(120,85,45,0.16)'; c.lineWidth = 2; for (i = 0; i < 26; i++) { x = rng() * AS; c.beginPath(); c.moveTo(x, y + 8 + rng() * 26); c.lineTo(x + 60 + rng() * 120, y + 8 + rng() * 26); c.stroke(); } }
		// windows and doors
		[['cream', '#fff8ea', 'rect'], ['arch', '#fff8ea', 'arch'], ['french', '#f3e6cc', 'door'], ['blind', '#fff8ea', 'blind'], ['curtain', '#e6f1ee', 'curtain']].forEach(function (w, n) { reg('win' + n, n * 256 + 2, 914, 252, 316); windowArt(c, n * 256, 912, w[1], w[2]); });
		doorArt(c, 1280, 912, '#1f8f8a', '#187a76', 'arch'); reg('door0', 1282, 914, 252, 316);
		doorArt(c, 1536, 912, '#d9534a', '#c2433b', 'panes'); reg('door1', 1538, 914, 252, 316);
		doorArt(c, 1792, 912, '#a9713f', '#8f5c30', 'rect'); reg('door2', 1794, 914, 252, 316);
		[['bakery', '#d9734a'], ['ice', '#ff8fb0'], ['fish', '#2f7fb5'], ['flower', '#3f8f5a']].forEach(function (s, n) { shopArt(c, n * 384, 1232, s[1], s[0]); reg('shop' + n, n * 384 + 2, 1234, 380, 252); });
		// lost-kitty poster and a painted tile panel
		fr(c, '#fff8ea', 1536, 1232, 256, 256); fr(c, '#ffd8b5', 1548, 1244, 232, 232); catArt(c, 1664, 1350, 1.15);
		c.fillStyle = '#ff5a4d'; c.beginPath(); c.moveTo(1664, 1466); c.bezierCurveTo(1630, 1440, 1640, 1418, 1664, 1436); c.bezierCurveTo(1688, 1418, 1698, 1440, 1664, 1466); c.fill(); reg('poster', 1538, 1234, 252, 252);
		fr(c, '#fffaf0', 1792, 1232, 256, 256);
		for (j = 0; j < 4; j++) for (i = 0; i < 4; i++) { x = 1792 + i * 64; y = 1232 + j * 64; c.strokeStyle = '#d8cdb6'; c.lineWidth = 2; c.strokeRect(x, y, 64, 64);
			if ((i + j) % 2) { for (k = 0; k < 4; k++) ell(c, '#2f7fb5', x + 32 + Math.cos(k * TAU / 4) * 15, y + 32 + Math.sin(k * TAU / 4) * 15, 13, 7, k * TAU / 4); circ(c, '#ffc531', x + 32, y + 32, 7); }
			else { c.fillStyle = '#1aa39a'; c.beginPath(); c.moveTo(x + 32, y + 8); c.lineTo(x + 56, y + 32); c.lineTo(x + 32, y + 56); c.lineTo(x + 8, y + 32); c.fill(); circ(c, '#fffaf0', x + 32, y + 32, 9); } }
		reg('tiles', 1794, 1234, 252, 252);
		// shop signs (pictures, no words)
		[['bakery', '#d9734a'], ['ice', '#ff8fb0'], ['fish', '#2f7fb5'], ['flower', '#3f8f5a'], ['cafe', '#e8a628'], ['anchor', '#1aa39a']].forEach(function (s, n) { signArt(c, n * 256, 1488, s[1], s[0]); reg('sign' + n, n * 256, 1488, 256, 256); });
		circ(c, '#8a5fb0', 1664, 1616, 128); circ(c, '#a67fd0', 1664, 1616, 104); c.fillStyle = '#fff3b0'; c.font = '900 150px Fredoka, "Arial Rounded MT Bold", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('x2', 1664, 1622); reg('x2', 1536, 1488, 256, 256);
		circ(c, '#1aa39a', 1920, 1616, 128); ell(c, '#fff6e0', 1920, 1640, 46, 38); for (i = 0; i < 4; i++) ell(c, '#fff6e0', 1920 + (i - 1.5) * 44, 1576 - (i === 1 || i === 2 ? 22 : 0), 19, 24); reg('paw', 1792, 1488, 256, 256);
		fr(c, '#ffffff', 1984, 1984, 64, 64);
		// the side of a wooden crate: four slats with dark gaps between them, nail heads, and a stencilled "this way up" mark
		fr(c, '#4a3018', 0, 1746, 256, 236); reg('crate', 4, 1750, 248, 228);
		cols = ['#d9a866', '#cf9c5a', '#e2b574', '#c8934f'];
		for (i = 0; i < 4; i++) { y = 1750 + i * 58; fr(c, cols[i], 4, y, 248, 50); fr(c, 'rgba(255,240,210,0.4)', 4, y, 248, 4); fr(c, 'rgba(60,35,15,0.32)', 4, y + 45, 248, 5);
			c.strokeStyle = 'rgba(110,70,35,0.28)'; c.lineWidth = 2; for (j = 0; j < 4; j++) { x = 10 + rng() * 70; c.beginPath(); c.moveTo(x, y + 9 + j * 10); c.lineTo(x + 70 + rng() * 100, y + 10 + j * 10); c.stroke(); }
			circ(c, '#5a3d22', 16, y + 25, 4); circ(c, '#5a3d22', 240, y + 25, 4); }
		c.save(); c.translate(128, 1864); c.rotate(-0.05); c.globalAlpha = 0.7; c.fillStyle = c.strokeStyle = '#5a2f1a'; c.lineWidth = 9; c.lineJoin = 'miter';
		for (i = -1; i <= 1; i += 2) { c.beginPath(); c.moveTo(i * 78, 34); c.lineTo(i * 78, -20); c.stroke(); c.beginPath(); c.moveTo(i * 78 - 22, -14); c.lineTo(i * 78, -44); c.lineTo(i * 78 + 22, -14); c.fill(); }
		c.beginPath(); c.arc(-14, 6, 26, 0, TAU); c.arc(14, 6, 26, 0, TAU); c.fill(); c.beginPath(); c.ellipse(16, -34, 18, 8, -0.6, 0, TAU); c.fill(); c.strokeRect(-52, -52, 104, 100);
		c.restore();
		// a collectible sticker card: cream, rainbow foil edge, a big star
		reg('card', 264, 1750, 196, 228);
		fr(c, lg(c, 260, 1746, 464, 1982, [0, '#ff8fb0', 0.25, '#ffc531', 0.5, '#7fd6a8', 0.75, '#58b7e8', 1, '#c9a9f2']), 260, 1746, 204, 236); c.fillStyle = '#fff8ea'; rr(c, 276, 1762, 172, 204, 18); c.fill();
		c.fillStyle = '#ffb020'; c.beginPath(); for (i = 0; i < 10; i++) { k = i % 2 ? 30 : 68; c.lineTo(362 + Math.sin(i * TAU / 10) * k, 1858 - Math.cos(i * TAU / 10) * k); } c.fill(); circ(c, '#fff3b0', 350, 1846, 12);
		var t = new THREE.CanvasTexture(cv);
		t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4;
		return t;
	};

	/* ---------- ground: the cross-section x = -6.4..6.4 m across, 6.4 m along, tiling along the street ---------- */
	L.GROUND_W = 12.8;
	L.makeGround = function (kind, W) {
		var cv = document.createElement('canvas'), c = cv.getContext('2d'), rng = KC.rand(kind.length * 31 + 5), H = W / 2, PX = 160, i, j, x, y, w, h, n, cols, r;
		cv.width = W; cv.height = H; c.scale(W / 2048, W / 2048);
		function X(m) { return (m + 6.4) * PX; }
		function stones(x0, x1, sw, sh, palette, mortar, rad) {
			n = Math.round(1024 / sh); h = 1024 / n; fr(c, mortar, x0, 0, x1 - x0, 1024);
			for (j = 0; j < n; j++) for (x = x0 - (j % 2 ? sw / 2 : 0); x < x1;) { w = sw * (0.8 + rng() * 0.4); var xa = Math.max(x, x0), xb = Math.min(x + w, x1);
				if (xb - xa > 6) { c.fillStyle = palette[(rng() * palette.length) | 0]; rr(c, xa + 2, j * h + 2, xb - xa - 4, h - 4, rad); c.fill(); fr(c, 'rgba(255,255,255,0.28)', xa + 6, j * h + 3, xb - xa - 12, 2.5); fr(c, 'rgba(70,50,25,0.18)', xa + 6, j * h + h - 5, xb - xa - 12, 3); } x += w; }
		}
		function tileRow(m) {   // the painted lane line
			n = 20; h = 1024 / n; x = X(m) - 24;
			for (j = 0; j < n; j++) { y = j * h; fr(c, '#fffaf0', x, y, 48, h); c.strokeStyle = '#cdbf9f'; c.lineWidth = 2; c.strokeRect(x + 1, y + 1, 46, h - 2);
				if (j % 2) { c.fillStyle = '#2f7fb5'; c.beginPath(); c.moveTo(x + 24, y + 8); c.lineTo(x + 40, y + h / 2); c.lineTo(x + 24, y + h - 8); c.lineTo(x + 8, y + h / 2); c.fill(); circ(c, '#fffaf0', x + 24, y + h / 2, 6); }
				else { circ(c, '#ffc531', x + 24, y + h / 2, 12); circ(c, '#1aa39a', x + 24, y + h / 2, 5); } }
		}
		if (kind === 'plank') {
			n = 32; h = 1024 / n; cols = ['#d9b98a', '#cfad7c', '#e2c69b', '#c9a474', '#d4b283'];
			for (j = 0; j < n; j++) for (x = 0; x < 2048;) { w = 500 + rng() * 600; fr(c, cols[(rng() * 5) | 0], x, j * h, w, h); fr(c, 'rgba(70,45,20,0.4)', x + w - 3, j * h, 3, h); x += w; }
			for (j = 0; j < n; j++) { fr(c, 'rgba(70,45,20,0.42)', 0, j * h + h - 3, 2048, 3); fr(c, 'rgba(255,255,255,0.2)', 0, j * h, 2048, 2.5); }
			c.strokeStyle = 'rgba(110,75,40,0.14)'; c.lineWidth = 2; for (i = 0; i < 260; i++) { x = rng() * 2048; y = rng() * 1024; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 50 + rng() * 140, y + rng() * 4 - 2); c.stroke(); }
			[-3.6, 3.6].forEach(function (m) { fr(c, '#fff8ea', X(m) - 12, 0, 24, 1024); fr(c, 'rgba(0,0,0,0.12)', X(m) + 8, 0, 4, 1024); });
			[-1.2, 1.2].forEach(function (m) { for (j = 0; j < 8; j++) { fr(c, '#1aa39a', X(m) - 9, j * 128 + 14, 18, 100); fr(c, 'rgba(255,255,255,0.25)', X(m) - 9, j * 128 + 14, 5, 100); } });
			for (j = 0; j < n; j++) [-3.9, -1.5, -0.9, 0.9, 1.5, 3.9].forEach(function (m) { circ(c, 'rgba(60,40,20,0.5)', X(m), j * h + h / 2, 3); });
		} else {
			var flag = kind === 'flag';
			stones(X(-3.6), X(3.6), flag ? 150 : 40, flag ? 100 : 26, flag ? ['#d9cfbd', '#cfc4b0', '#e3dacb', '#c7bba6'] : ['#dccbac', '#d2c09f', '#e5d6b9', '#c9b694', '#d8c4a0', '#e0cfae'], flag ? '#a99c86' : '#b3a184', flag ? 12 : 8);
			stones(0, X(-3.85), 104, 68, ['#efe4cf', '#e7dac2', '#f4ecdb', '#e0d2b8'], '#bcae94', 8);
			stones(X(3.85), 2048, 104, 68, ['#efe4cf', '#e7dac2', '#f4ecdb', '#e0d2b8'], '#bcae94', 8);
			[-3.72, 3.72].forEach(function (m) { fr(c, '#a89a80', X(m) - 22, 0, 44, 1024); for (j = 0; j < 8; j++) { c.fillStyle = j % 2 ? '#f6efe0' : '#ece2cd'; rr(c, X(m) - 20, j * 128 + 2, 40, 124, 8); c.fill(); fr(c, 'rgba(255,255,255,0.4)', X(m) - 16, j * 128 + 5, 6, 118); } });
			tileRow(-1.2); tileRow(1.2);
			// the quay's cap stones on the harbour side
			fr(c, '#a89a80', 0, 0, X(-5.35), 1024); for (j = 0; j < 5; j++) { c.fillStyle = j % 2 ? '#e6dcc8' : '#dccfb8'; rr(c, 3, j * 204.8 + 3, X(-5.35) - 6, 199, 12); c.fill(); fr(c, 'rgba(255,255,255,0.35)', 10, j * 204.8 + 7, X(-5.35) - 20, 5); }
			if (flag) for (i = 0; i < 70; i++) circ(c, 'rgba(110,150,80,0.35)', X(-3.6) + rng() * 1152, rng() * 1024, 3 + rng() * 7);
		}
		// big soft blotches so the tiling does not read as a pattern (drawn wrapped)
		for (i = 0; i < 14; i++) { x = rng() * 2048; y = rng() * 1024; r = 90 + rng() * 160; var col = rng() < 0.5 ? 'rgba(255,240,205,' : 'rgba(120,95,60,';
			for (j = -1; j <= 1; j++) { var g = c.createRadialGradient(x, y + j * 1024, 0, x, y + j * 1024, r); g.addColorStop(0, col + '0.13)'); g.addColorStop(1, col + '0)'); c.fillStyle = g; c.fillRect(x - r, y + j * 1024 - r, r * 2, r * 2); } }
		var t = new THREE.CanvasTexture(cv);
		t.colorSpace = THREE.SRGBColorSpace; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
		return t;
	};
	L.makeBlob = function () {
		var cv = document.createElement('canvas'), c = cv.getContext('2d'), g;
		cv.width = cv.height = 64; g = c.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, 'rgba(30,25,40,0.55)'); g.addColorStop(0.6, 'rgba(30,25,40,0.25)'); g.addColorStop(1, 'rgba(30,25,40,0)');
		c.fillStyle = g; c.fillRect(0, 0, 64, 64);
		return new THREE.CanvasTexture(cv);
	};

	/* ---------- renderer, lights, environment ---------- */
	L.setupRenderer = function (r) {
		r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.CustomToneMapping; r.toneMappingExposure = L.EXPOSURE;   // ACES filmic + the grade (see GRADE); with post on, the composite pass does the same
		if (KC.Assets) KC.Assets.init(r);
		r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;   // r187 folded the soft filter into this one
	};
	// what each quality tier draws. refl: 1 = the water mirror every frame, 2 = every other frame, 0 = sky colour instead (reflScale: its size
	// against the picture); shadow: size of the shadow map; reach: how many 48 m blocks ahead; lods: where models get simpler (metres; -1 = the finest is never used, so nothing changes shape near the runner);
	// heroShadow: he casts a real shadow (his 130k triangles once more); without it he stands on the soft round one
	L.TIERS = {
		ultra: {post: true, msaa: 4, levels: 4, taps: 32, refl: 1, reflScale: 0.6, shadow: true, shadowSize: 4096, dpr: 2, reach: 6, lods: [60, 120], heroShadow: true},
		high: {post: true, msaa: 2, levels: 3, taps: 24, refl: 2, reflScale: 0.4, shadow: true, shadowSize: 1024, dpr: 2, reach: 5, lods: [48, 100], heroShadow: true},
		medium: {post: true, msaa: 2, levels: 3, taps: 12, refl: 2, reflScale: 0.3, shadow: true, shadowSize: 1024, dpr: 1.5, reach: 4, lods: [-1, 85], heroShadow: false},
		low: {post: false, refl: 0, reflScale: 0, shadow: false, shadowSize: 0, dpr: 1.25, reach: 3, lods: [-1, 85], heroShadow: false}
	};
	L.ENV_K = 0.74;   // how strongly the sky lights the town
	L.lights = function (scene) {
		// the sky's own light comes from the environment map (warm bounce from the paving, cool blue from above); this is only a breath of fill for
		// materials without one. The sun is the key light: low enough to rake across the fronts and throw long, readable shadows.
		var hemi = new THREE.HemisphereLight(0xcfe8ff, 0xf6dfb8, 0.3), sun = new THREE.DirectionalLight(0xffe7c2, 3.3), cam = sun.shadow.camera, RANGE = 46, snap;
		scene.add(hemi); scene.add(sun); scene.add(sun.target);
		// a tight box that follows the runner: 32 m wide, 46 m along the street
		cam.up.set(0, 0, -1); cam.left = -13; cam.right = 19; cam.bottom = -9; cam.top = RANGE - 9; cam.near = 5; cam.far = 130; cam.updateProjectionMatrix();
		sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 2.2; sun.shadow.intensity = 0.92;
		return {
			hemi: hemi, sun: sun,
			follow: function (z) { snap = (RANGE / sun.shadow.mapSize.x) / Math.sqrt(1 - L.SUN.z * L.SUN.z); z = Math.round(z / snap) * snap;   // whole texels, so shadow edges do not swim
				 sun.target.position.set(0, 0, z); sun.position.set(L.SUN.x * 70, L.SUN.y * 70, z + L.SUN.z * 70); sun.target.updateMatrixWorld(); },
			shadows: function (on, size) {
				sun.castShadow = on;
				if (on && size && size !== sun.shadow.mapSize.x) { sun.shadow.mapSize.set(size, size); sun.shadow.radius = size / 900; if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
			}
		};
	};
	// a small sky to reflect in glossy paint, coins and the heroes (only those materials get it)
	// the light of a real clear morning (assets3d/env.js: 128 x 64 RGBE, sun removed, warm paving below), prefiltered for every roughness
	var envData = null;
	L.makeEnv = function (renderer) {
		var pm = new THREE.PMREMGenerator(renderer), n, i, k, b, t, rt;
		if (!envData) {
			b = KC.Assets.bytes('env'); n = 128 * 64; envData = new Float32Array(n * 4);
			for (i = 0; i < n; i++) { k = Math.pow(2, b[i * 4 + 3] - 136); envData[i * 4] = b[i * 4] * k; envData[i * 4 + 1] = b[i * 4 + 1] * k; envData[i * 4 + 2] = b[i * 4 + 2] * k; envData[i * 4 + 3] = 1; }
		}
		t = new THREE.DataTexture(envData, 128, 64, THREE.RGBAFormat, THREE.FloatType);
		t.mapping = THREE.EquirectangularReflectionMapping; t.flipY = true; t.minFilter = t.magFilter = THREE.LinearFilter; t.colorSpace = THREE.LinearSRGBColorSpace;
		if (!renderer.extensions.has('OES_texture_float_linear')) t.minFilter = t.magFilter = THREE.NearestFilter;
		t.needsUpdate = true;
		rt = pm.fromEquirectangular(t); t.dispose(); pm.dispose(); L.envTex = rt.texture; if (KC.Town) KC.Town.setEnv(L.envTex, L.ENV_K);   // made anew after a lost graphics context: the town must follow
		return rt;
	};

	/* ---------- the grade: one GLSL function used by the composite pass (high, medium) and by the tone-mapping hook (low) ---------- */
	var GRADE = [
		'vec3 kcGrade( vec3 c ) {',
		'	c = c * vec3( 1.045, 1.0, 0.935 ) + vec3( 0.0, 0.006, 0.022 ) * ( 1.0 - c );',   // warm sunlit highlights, a breath of blue in the shadows
		'	c = pow( max( c, 0.0 ), vec3( 0.97, 1.0, 1.04 ) );',
		'	float kl = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );',
		'	c = mix( vec3( kl ), c, 1.14 );',
		'	c = mix( c, c * c * ( 3.0 - 2.0 * c ), 0.2 );',
		'	return clamp( c, 0.0, 1.0 );',
		'}'].join('\n');
	(function () {
		var SC = THREE.ShaderChunk, a;
		function sub(name, from, to) { a = SC[name]; SC[name] = a.replace(from, to); if (SC[name] === a) console.warn('KC.Look: shader chunk ' + name + ' not patched'); }
		// low tier: no post pass, so the grade rides on three's tone-mapping hook
		sub('tonemapping_pars_fragment', 'vec3 CustomToneMapping( vec3 color ) { return color; }', GRADE + '\nvec3 CustomToneMapping( vec3 color ) { return kcGrade( ACESFilmicToneMapping( color ) ); }');
		// height fog: the haze lies low over the street and the water and thins out above the roofs
		// one sample of a sun glint on a smooth edge can be hundreds of times brighter than white; in an HDR target it would survive the
		// multisample resolve as a hard white dot with a halo. Nothing a surface sends out needs more than three times white.
		sub('opaque_fragment', 'gl_FragColor = vec4( outgoingLight, diffuseColor.a );', 'gl_FragColor = vec4( min( outgoingLight, vec3( 3.0 ) ), diffuseColor.a );');
		sub('fog_pars_vertex', 'varying float vFogDepth;', 'varying float vFogDepth;\n\tvarying float vKcFogH;');
		sub('fog_vertex', 'vFogDepth = - mvPosition.z;', 'vFogDepth = - mvPosition.z;\n\tvKcFogH = dot( viewMatrix[ 1 ].xyz, mvPosition.xyz - viewMatrix[ 3 ].xyz );');
		sub('fog_pars_fragment', 'varying float vFogDepth;', 'varying float vFogDepth;\n\tvarying float vKcFogH;');
		sub('fog_fragment', 'float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );', 'float fogFactor = smoothstep( fogNear, fogFar, vFogDepth ) * ( 1.0 - 0.6 * smoothstep( 5.0, 40.0, vKcFogH ) );');
	})();
	// the same grade in JS, for the one colour that has to match on the low tier: the fog against the sky's horizon
	L.gradeColor = function (col, exposure) {
		var c = [col.r, col.g, col.b], v = [0, 0, 0], o = [0, 0, 0], i, x, l, G = [1.045, 1, 0.935], LF = [0, 0.006, 0.022], GM = [0.97, 1, 1.04], k = exposure / 0.6;
		v[0] = (0.59719 * c[0] + 0.35458 * c[1] + 0.04823 * c[2]) * k; v[1] = (0.076 * c[0] + 0.90834 * c[1] + 0.01566 * c[2]) * k; v[2] = (0.0284 * c[0] + 0.13383 * c[1] + 0.83777 * c[2]) * k;
		for (i = 0; i < 3; i++) { x = v[i]; v[i] = (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.432951) + 0.238081); }
		o[0] = 1.60475 * v[0] - 0.53108 * v[1] - 0.07367 * v[2]; o[1] = -0.10208 * v[0] + 1.10813 * v[1] - 0.00605 * v[2]; o[2] = -0.00327 * v[0] - 0.07276 * v[1] + 1.07602 * v[2];
		for (i = 0; i < 3; i++) { x = Math.min(1, Math.max(0, o[i])); x = x * G[i] + LF[i] * (1 - x); o[i] = Math.pow(Math.max(0, x), GM[i]); }
		l = 0.2126 * o[0] + 0.7152 * o[1] + 0.0722 * o[2];
		for (i = 0; i < 3; i++) { x = l + (o[i] - l) * 1.14; x = x + (x * x * (3 - 2 * x) - x) * 0.2; x = Math.min(1, Math.max(0, x)); o[i] = x <= 0.0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - 0.055; }
		return o;   // display (sRGB-encoded) r, g, b
	};

	/* ---------- PBR maps: a roughness map and a normal map computed once from an albedo canvas.
	   Height is brightness (grout, grooves and joints sit low); saturated paint is glazed; window glass is smooth and mirror-like. ---------- */
	L.pbrMaps = function (tex, size, o) {
		o = o || {};
		var cv = document.createElement('canvas'), cx, d, n = size * size, h = new Float32Array(n), i, r, g, b, mx, mn, glass, rough, x, y, xl, xr, yu, yd, nx, ny, il, st = o.bump || 2.2, out = {};
		cv.width = cv.height = size; cx = cv.getContext('2d', {willReadFrequently: true}); cx.drawImage(tex.image, 0, 0, size, size);
		d = cx.getImageData(0, 0, size, size).data;
		var rimg = cx.createImageData(size, size), nimg = cx.createImageData(size, size), rd = rimg.data, nd = nimg.data;
		for (i = 0; i < n; i++) {
			r = d[i * 4] / 255; g = d[i * 4 + 1] / 255; b = d[i * 4 + 2] / 255; mx = Math.max(r, g, b); mn = Math.min(r, g, b);
			glass = o.glass && b > r * 1.25 && b >= g * 0.98 && b > 0.32;
			h[i] = glass ? 0.3 : 0.3 * r + 0.59 * g + 0.11 * b;
			rough = glass ? 0.07 : (o.rough || 0.86) - (mx - mn) * (o.glaze || 0.35) - (h[i] - 0.6) * 0.3;
			rd[i * 4] = 255; rd[i * 4 + 1] = Math.max(12, Math.min(255, rough * 255)); rd[i * 4 + 2] = 0; rd[i * 4 + 3] = 255;
		}
		for (y = 0; y < size; y++) {
			yu = ((y + size - 1) % size) * size; yd = ((y + 1) % size) * size;
			for (x = 0; x < size; x++) {
				xl = (x + size - 1) % size; xr = (x + 1) % size; i = (y * size + x) * 4;
				nx = (h[y * size + xl] - h[y * size + xr]) * st; ny = (h[yd + x] - h[yu + x]) * st; il = 1 / Math.sqrt(nx * nx + ny * ny + 1);
				nd[i] = (nx * il * 0.5 + 0.5) * 255; nd[i + 1] = (ny * il * 0.5 + 0.5) * 255; nd[i + 2] = (il * 0.5 + 0.5) * 255; nd[i + 3] = 255;
			}
		}
		[['rough', rimg], ['normal', nimg]].forEach(function (p) {
			var c = document.createElement('canvas'), t; c.width = c.height = size; c.getContext('2d').putImageData(p[1], 0, 0);
			t = new THREE.CanvasTexture(c); t.wrapS = tex.wrapS; t.wrapT = tex.wrapT; t.anisotropy = tex.anisotropy; t.minFilter = tex.minFilter; t.magFilter = tex.magFilter; t.generateMipmaps = tex.generateMipmaps;
			out[p[0]] = t;
		});
		return out;
	};

	/* ---------- materials ---------- */
	// planar reflection of the bay, shared by the sea and the wet stone (KC.Game renders it; see L.makeReflector)
	L.refl = {tex: {value: null}, m: {value: new THREE.Matrix4()}, on: {value: 0}};
	var SWAY_V = '#include <begin_vertex>\n\tfloat kcPh = uTime * 1.9 + position.x * 0.7 + position.z * 0.5;\n\t#ifdef USE_INSTANCING\n\tkcPh += float( gl_InstanceID ) * 1.3;\n\t#endif\n\ttransformed.x += sin(kcPh) * 0.16 * aSway;\n\ttransformed.z += cos(kcPh * 0.8) * 0.1 * aSway;\n\ttransformed.y += sin(kcPh * 1.3) * 0.05 * aSway;';
	// vertex colours above 1 glow: the part over 1 is emitted light (lamps, signs, headlights), and that is what the bloom picks up
	function glow(sh) {
		sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>',
			'#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )\n\ttotalEmissiveRadiance += max( vColor.rgb - 1.0, 0.0 ) * diffuseColor.rgb;\n\tdiffuseColor.rgb *= min( vColor.rgb, vec3( 1.0 ) );\n#endif');
	}
	function sway(sh) { sh.uniforms.uTime = L.uTime; sh.vertexShader = 'attribute float aSway;\nuniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', SWAY_V); }
	function tint(sh) { sh.vertexShader = 'attribute float aTint;\nattribute vec3 iTint;\n' + sh.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n\tvColor.rgb *= mix(vec3(1.0), iTint, aTint);'); }
	// wet stone: puddles beside the lanes mirror the town through the bay's reflection (the view ray is carried on down to the water plane)
	function wet(sh) {
		sh.uniforms.tRefl = L.refl.tex; sh.uniforms.uReflM = L.refl.m; sh.uniforms.uReflOn = L.refl.on;
		sh.vertexShader = 'varying vec3 vKcW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n\tvKcW = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
		sh.fragmentShader = 'varying vec3 vKcW;\nuniform sampler2D tRefl; uniform mat4 uReflM; uniform float uReflOn;\nfloat kcH( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }\nfloat kcN( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( kcH( i ), kcH( i + vec2( 1.0, 0.0 ) ), f.x ), mix( kcH( i + vec2( 0.0, 1.0 ) ), kcH( i + vec2( 1.0 ) ), f.x ), f.y ); }\n' +
			sh.fragmentShader.replace('#include <opaque_fragment>', [
				'{',
				'	float kn = kcN( vKcW.xz * 0.21 ) * 0.65 + kcN( vKcW.xz * 0.6 + 7.1 ) * 0.35;',
				'	float kw = smoothstep( 0.56, 0.63, kn ) * smoothstep( 3.5, 4.0, abs( vKcW.x ) ) * uReflOn;',   // never in the lanes
				'	vec3 kd = normalize( vKcW - cameraPosition );',
				'	vec4 kr = uReflM * vec4( vKcW + kd * ( ( vKcW.y - ( ' + L.WATER_Y.toFixed(2) + ' ) ) / max( - kd.y, 0.03 ) ), 1.0 );',
				'	vec3 kc = texture2D( tRefl, kr.xy / kr.w + normal.xy * 0.012 ).rgb;',
				'	float kf = 0.08 + 0.92 * pow( 1.0 - max( - kd.y, 0.0 ), 4.0 );',
				'	outgoingLight = mix( outgoingLight * mix( 1.0, 0.6, kw ), kc, kw * kf * 0.9 );',
				'}',
				'#include <opaque_fragment>'].join('\n'));
	}
	function patched(mat, key, fns) { mat.onBeforeCompile = function (sh) { for (var i = 0; i < fns.length; i++) fns[i](sh); }; mat.customProgramCacheKey = function () { return 'kc-' + key; }; return mat; }
	L.makeMaterials = function (q) {
		var M = {}, lo = q === 'low', pm;
		M.atlas = L.makeAtlas(lo ? 1024 : 2048);
		pm = M.atlasMaps = L.pbrMaps(M.atlas, lo ? 512 : 1024, {glass: true, bump: 2.4, rough: 0.9, glaze: 0.3});
		M.groundTex = {}; M.groundMaps = {}; M.hi = {ground: {}}; M.lo = {ground: {}};
		// the town: albedo + roughness + normal maps, lit by the sky's environment map. The low tier is the same without the normal map.
		M.hi.scenery = patched(new THREE.MeshStandardMaterial({map: M.atlas, vertexColors: true, roughness: 1, metalness: 0, roughnessMap: pm.rough, normalMap: pm.normal}), 'sceneHi', [sway, glow]);
		M.lo.scenery = patched(new THREE.MeshStandardMaterial({map: M.atlas, vertexColors: true, roughness: 1, metalness: 0, roughnessMap: pm.rough}), 'sceneLo', [sway, glow]);
		['cobble', 'plank', 'flag'].forEach(function (k) {
			var t = M.groundTex[k] = L.makeGround(k, q === 'high' ? 2048 : 1024), g = M.groundMaps[k] = L.pbrMaps(t, lo ? 512 : 1024, {bump: k === 'plank' ? 2.0 : 3.2, rough: k === 'plank' ? 0.82 : 0.92, glaze: 0.75});
			M.hi.ground[k] = patched(new THREE.MeshStandardMaterial({map: t, color: 0xd6c6ad, roughness: 1, metalness: 0, roughnessMap: g.rough, normalMap: g.normal}), 'wet', [wet]);
			M.lo.ground[k] = new THREE.MeshStandardMaterial({map: t, color: 0xd6c6ad, roughness: 1, metalness: 0, roughnessMap: g.rough});
		});
		// the hills and the lighthouse across the bay: their own, much longer haze, so they stay readable
		M.far = new THREE.MeshStandardMaterial({map: M.atlas, vertexColors: true, roughness: 1, metalness: 0, fog: false});
		M.farFog = {value: new THREE.Vector3()};
		patched(M.far, 'far', [glow, function (sh) {
			sh.uniforms.kcFog = M.farFog;
			sh.vertexShader = 'varying float vKcDist;\nvarying float vKcH;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n\tvKcDist = -mvPosition.z;\n\tvKcH = dot( viewMatrix[ 1 ].xyz, mvPosition.xyz - viewMatrix[ 3 ].xyz );');
			sh.fragmentShader = 'varying float vKcDist;\nvarying float vKcH;\nuniform vec3 kcFog;\n' + sh.fragmentShader.replace('#include <fog_fragment>', 'gl_FragColor.rgb = mix(gl_FragColor.rgb, kcFog, (smoothstep(260.0, 900.0, vKcDist) * 0.8 + 0.04) * (1.0 - 0.5 * smoothstep(8.0, 60.0, vKcH)));');
		}]);
		// wood, canvas and painted props (crates, stalls, barriers, boats): the atlas with its PBR maps, tinted per instance where the model says so (aTint)
		M.prop = patched(new THREE.MeshStandardMaterial({map: M.atlas, vertexColors: true, roughness: 0.85, metalness: 0, roughnessMap: pm.rough, normalMap: pm.normal}), 'prop', [tint, glow]);
		// car paint and the glossy toys (vans, buses, power-ups, gifts, gems, letters): clear-coated
		M.paint = patched(new THREE.MeshPhysicalMaterial({map: M.atlas, vertexColors: true, roughness: 0.42, metalness: 0.05, clearcoat: 0.8, clearcoatRoughness: 0.12}), 'paint', [tint, glow]);
		M.coin = patched(new THREE.MeshPhysicalMaterial({color: 0xffb300, vertexColors: true, roughness: 0.3, metalness: 0.7, clearcoat: 0.6, clearcoatRoughness: 0.15, emissive: 0xa85a00, emissiveIntensity: 0.3}), 'coin', [glow]);
		M.blob = new THREE.MeshBasicMaterial({map: L.makeBlob(), transparent: true, depthWrite: false, toneMapped: false});   // the low tier's stand-in for the shadow map: a soft dark sprite
		// soft beams of light under an arch: uv.x runs across the beam, uv.y down it
		M.shaft = new THREE.ShaderMaterial({transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: {uTime: L.uTime},
			vertexShader: 'varying vec2 vUv; varying float vD;\nvoid main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }',
			fragmentShader: 'uniform float uTime; varying vec2 vUv; varying float vD;\nvoid main() {\n\tfloat a = sin(vUv.x * 3.14159); a *= a;\n\ta *= smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.45, vUv.y);\n\ta *= 0.8 + 0.2 * sin(vUv.x * 40.0 + uTime * 0.7);\n\ta *= smoothstep(1.5, 7.0, vD) * 0.3;\n\tgl_FragColor = vec4(vec3(1.0, 0.9, 0.66) * a * 1.3, a);\n}'});
		L.setTier(M, q);
		return M;
	};
	// picks the scenery and ground materials for a tier
	L.setTier = function (M, q) { M.tier = q; M.scenery = (q === 'low' ? M.lo : M.hi).scenery; M.ground = (q === 'low' ? M.lo : M.hi).ground; };
	// the sky to reflect and to be lit by: every physical material gets it
	L.setEnv = function (M, tex) {
		var k, s, t;
		function set(m, i) { m.envMap = tex; m.envMapIntensity = i; m.needsUpdate = true; }
		M.env = tex;
		set(M.prop, 0.6); set(M.paint, 1.0); set(M.coin, 1.0); set(M.far, 0.35);
		for (s = 0; s < 2; s++) { t = s ? M.hi : M.lo; set(t.scenery, 0.5); for (k in t.ground) set(t.ground[k], 0.35); }
	};
	// post on: everything is drawn linear and the fog is mixed before the grade. Post off (low): the fog is mixed after it, so it gets the graded colour.
	L.setFog = function (M, scene, post, col) {
		var c = col || tc.set(L.FOG), d;
		if (post) { scene.fog.color.copy(c); M.farFog.value.set(c.r, c.g, c.b); }
		else { d = L.gradeColor(c, L.EXPOSURE); scene.fog.color.setRGB(d[0], d[1], d[2], THREE.SRGBColorSpace); M.farFog.value.set(d[0], d[1], d[2]); }
	};
	L.disposeMaterials = function (M) {
		var k, s, t;
		[M.atlas, M.blob.map, M.atlasMaps.rough, M.atlasMaps.normal, M.far, M.prop, M.paint, M.coin, M.blob, M.shaft].forEach(function (x) { x.dispose(); });
		for (k in M.groundTex) { M.groundTex[k].dispose(); M.groundMaps[k].rough.dispose(); M.groundMaps[k].normal.dispose(); }
		for (s = 0; s < 2; s++) { t = s ? M.hi : M.lo; t.scenery.dispose(); for (k in t.ground) t.ground[k].dispose(); }
	};

	/* ---------- time of day: k = 0 bright morning, 1 golden afternoon, 2 sunset glow. A long run drifts through them. ---------- */
	var TOD = [
		{dir: [-0.62, 0.62, 0.42], sun: 0xffe9c6, si: 3.3, hs: 0xcfe8ff, hg: 0xf6dfb8, hi: 0.3, top: 0x1c6fd0, mid: 0x58b0ee, hor: 0xbfe2f4, cl: 0xffffff, cs: 0xa9c4de},
		{dir: [-0.78, 0.46, -0.16], sun: 0xffd694, si: 3.3, hs: 0xd4e6ff, hg: 0xf8dcae, hi: 0.3, top: 0x2a78cc, mid: 0x83bfe8, hor: 0xf6e2c0, cl: 0xfff3dc, cs: 0xb9bccc},
		{dir: [-0.42, 0.27, -0.86], sun: 0xffaa62, si: 3.0, hs: 0xe9d6f2, hg: 0xf4c79a, hi: 0.35, top: 0x4668b4, mid: 0xe9a684, hor: 0xffd09a, cl: 0xffd9b0, cs: 0xb98aa4}
	], todC = new THREE.Color(), todD = new THREE.Color(), todV = new THREE.Vector3();
	function todCol(out, key, i, f) { return out.set(TOD[i][key]).lerp(todD.set(TOD[i + 1][key]), f); }
	// o: {scene, lights, mats, sky, sea, post}
	L.applyTime = function (k, o) {
		var i = k >= 1 ? 1 : 0, f = Math.min(1, Math.max(0, k - i)), a = TOD[i], b = TOD[i + 1], u;
		L.SUN.set(a.dir[0], a.dir[1], a.dir[2]).lerp(todV.set(b.dir[0], b.dir[1], b.dir[2]), f).normalize();
		todCol(o.lights.sun.color, 'sun', i, f); o.lights.sun.intensity = a.si + (b.si - a.si) * f;
		todCol(o.lights.hemi.color, 'hs', i, f); todCol(o.lights.hemi.groundColor, 'hg', i, f); o.lights.hemi.intensity = a.hi + (b.hi - a.hi) * f;
		u = o.sky.material.uniforms; u.uA.value = o.post ? 0 : 1; todCol(u.uTop.value, 'top', i, f); todCol(u.uMid.value, 'mid', i, f); todCol(u.uHor.value, 'hor', i, f); todCol(u.uCl.value, 'cl', i, f); todCol(u.uCs.value, 'cs', i, f); u.uSun.value.copy(o.lights.sun.color);
		todCol(todC, 'hor', i, f); L.setFog(o.mats, o.scene, o.post, todC);
		u = o.sea.material.uniforms; u.uFog.value.copy(o.post ? todC : o.scene.fog.color); todCol(u.uSky.value, 'mid', i, f); u.uSunC.value.copy(o.lights.sun.color);
	};

	/* ---------- sky ---------- */
	// a painted gradient with real cumulus shapes in it (assets3d/clouds.js: R = sunlit, G = cover), coloured by the time of day
	L.makeSky = function () {
		var tex = new THREE.Texture(), img = new Image(), url = URL.createObjectURL(new Blob([KC.Assets.bytes('clouds')], {type: 'image/webp'}));
		tex.wrapS = THREE.RepeatWrapping; tex.colorSpace = THREE.NoColorSpace; tex.anisotropy = 4;
		L.skyReady = new Promise(function (res) { img.onload = function () { tex.image = img; tex.needsUpdate = true; URL.revokeObjectURL(url); res(); }; img.onerror = function () { res(); }; });
		img.src = url;
		var m = new THREE.ShaderMaterial({
			side: THREE.BackSide, depthWrite: false, fog: false,
			uniforms: {uTop: {value: new THREE.Color(0x1c6fd0)}, uMid: {value: new THREE.Color(0x58b0ee)}, uHor: {value: new THREE.Color(L.FOG)}, uCl: {value: new THREE.Color(0xffffff)}, uCs: {value: new THREE.Color(0xa9c4de)}, uSun: {value: new THREE.Color(0xfff2cf)}, uSunDir: {value: L.SUN}, uA: {value: 1}, tCl: {value: tex}, uTime: L.uTime},
			vertexShader: 'varying vec3 vDir;\nvoid main() {\n\tvDir = position;\n\tgl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);\n\tgl_Position.z = gl_Position.w;\n}',
			fragmentShader: ['uniform float uA; uniform float uTime; uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uHor; uniform vec3 uCl; uniform vec3 uCs; uniform vec3 uSun; uniform vec3 uSunDir; uniform sampler2D tCl;',
				'varying vec3 vDir;',
				'void main() {',
				'	vec3 d = normalize(vDir); float h = max(d.y, 0.0);',
				'	vec3 c = mix(uHor, uMid, smoothstep(0.0, 0.16, h)); c = mix(c, uTop, smoothstep(0.08, 0.62, h));',
				'	float s = max(dot(d, uSunDir), 0.0);',
				// the seam of the panorama lies behind the camera; derivatives come from the unbroken angle
				'	float a = atan(d.x, d.z), u = (a + 0.9) / 6.2831853 + uTime * 0.00035, v = asin(clamp(d.y, 0.0, 1.0)) / 1.5707963;',
				'	vec2 g = vec2(1.0 / 2048.0, 1.0 / 512.0);',
				'	vec4 k = textureGrad(tCl, vec2(u, v), vec2(fwidth(v) * 0.25, 0.0), vec2(0.0, fwidth(v)));',
				'	float lit = smoothstep(0.1, 0.85, k.r), cov = smoothstep(0.12, 0.8, k.g) * smoothstep(0.0, 0.045, h) * 0.96;',
				'	vec3 cl = mix(uCs, uCl * 1.12, lit) + uSun * pow(s, 5.0) * 0.35;',
				'	c = mix(c, mix(cl, uHor, 0.55 * smoothstep(0.24, 0.02, h)), cov);',
				'	c += uSun * (pow(s, 6.0) * 0.14 + pow(s, 900.0) * 6.0);',
				'	gl_FragColor = vec4(c, uA);',   // with post on, alpha 0 marks open sky for the god-ray pass
				'	#include <tonemapping_fragment>',
				'	#include <colorspace_fragment>',
				'}'].join('\n')
		});
		var sky = new THREE.Mesh(new THREE.SphereGeometry(700, 32, 16), m);
		sky.frustumCulled = false; sky.renderOrder = 5; sky.matrixAutoUpdate = true;
		return sky;
	};

	/* ---------- sea ---------- */
	// a small tileable field of wave slopes: many sine waves whose periods all fit the tile, so it repeats without a seam. RG = slope, B = height
	function waveTexture(n) {
		var d = new Uint8Array(n * n * 4), rng = KC.rand(17), W = [], i, x, y, k, w, sx, sy, h, p;
		for (i = 0; i < 34; i++) { k = 1 + ((rng() * rng() * 13) | 0); w = rng() * 6.283; W.push([Math.round(Math.cos(w) * k), Math.round(Math.sin(w) * k) || 1, rng() * 6.283, 1 / Math.pow(k, 1.05)]); }
		for (y = 0; y < n; y++) for (x = 0; x < n; x++) {
			sx = sy = h = 0;
			for (i = 0; i < 34; i++) { w = W[i]; p = (w[0] * x + w[1] * y) / n * 6.2831853 + w[2]; k = Math.exp(Math.sin(p) - 1) * w[3]; h += k; k *= Math.cos(p); sx += k * w[0]; sy += k * w[1]; }   // exp(sin): narrow crests, wide troughs, like water
			i = (y * n + x) * 4; d[i] = KC.clamp(128 + sx * 11, 0, 255); d[i + 1] = KC.clamp(128 + sy * 11, 0, 255); d[i + 2] = KC.clamp(h * 42, 0, 255); d[i + 3] = 255;
		}
		var t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
		return t;
	}
	// The sea knows where the shore is: uShore holds, for each 48 m block from uZ0 on, the x of the waterline and how fast the bottom falls away
	// (metres of depth per metre), so water is clear turquoise over sand, deep blue in the open bay, and breaks in foam where it meets land.
	L.makeSea = function (q) {
		var m = new THREE.ShaderMaterial({
			fog: false, defines: q === 'low' ? {} : {KC_HI: 1},
			uniforms: {uTime: L.uTime, uDeep: {value: new THREE.Color(0x0a4f86)}, uSea: {value: new THREE.Color(0x12a3b4)}, uShal: {value: new THREE.Color(0x7fe3d0)}, uFog: {value: new THREE.Color(L.FOG)}, uSky: {value: new THREE.Color(0x58b0ee)}, uSunC: {value: new THREE.Color(0xffe9c6)}, uSunDir: {value: L.SUN},
				uFogNear: {value: 70}, uFogFar: {value: 330}, tWave: {value: waveTexture(256)}, tRefl: L.refl.tex, uReflM: L.refl.m, uReflOn: L.refl.on, uZ0: {value: 0}, uShore: {value: [0, 1, 2, 3, 4, 5, 6, 7, 8].map(function () { return new THREE.Vector2(-6.4, 0.25); })}},
			vertexShader: [
				'uniform mat4 uReflM; uniform float uTime; varying vec3 vW; varying vec4 vRefl; varying float vD;',
				'void main() {',
				'	vec4 w = modelMatrix * vec4(position, 1.0); float d0 = distance(w.xz, cameraPosition.xz), k = smoothstep(150.0, 30.0, d0);',
				'	vW = w.xyz;',
				'	w.y += k * (0.07 * sin(w.x * 0.33 + w.z * 0.21 + uTime * 0.9) + 0.05 * sin(w.z * 0.52 - w.x * 0.27 + uTime * 1.25) + 0.03 * sin(w.x * 0.9 + uTime * 1.7));',
				'	vec4 mv = viewMatrix * w; vD = - mv.z; vec4 m0 = mv;',
				'	' + L.BEND('mv'),
				// where this point lies in the mirror picture: that pass bends the other way up
				'	vec3 off = (mv.xyz - m0.xyz) * mat3(viewMatrix); vRefl = uReflM * vec4(vW.x + off.x, vW.y - off.y, vW.z + off.z, 1.0);',
				'	gl_Position = projectionMatrix * mv;',
				'}'].join('\n'),
			fragmentShader: [
				'uniform float uTime; uniform vec3 uDeep; uniform vec3 uSea; uniform vec3 uShal; uniform vec3 uFog; uniform vec3 uSky; uniform vec3 uSunC; uniform vec3 uSunDir; uniform float uFogNear; uniform float uFogFar; uniform float uZ0; uniform vec2 uShore[9];',
				'uniform sampler2D tRefl; uniform sampler2D tWave; uniform float uReflOn;',
				'varying vec3 vW; varying vec4 vRefl; varying float vD;',
				'void main() {',
				'	vec2 p = vW.xz; vec3 toCam = cameraPosition - vW; float d = length(toCam); vec3 V = toCam / d;',
				// three layers of the same slopes at sizes and headings that never line up again
				'	vec3 w1 = texture2D(tWave, p * 0.061 + uTime * vec2(0.011, 0.007)).xyz, w2 = texture2D(tWave, vec2(p.y, -p.x) * 0.137 + uTime * vec2(-0.017, 0.013)).xyz;',
				'	#ifdef KC_HI',
				'	vec3 w3 = texture2D(tWave, (p + p.yx * vec2(0.4, -0.4)) * 0.019 + uTime * vec2(0.004, -0.005)).xyz;',
				'	#else',
				'	vec3 w3 = w1;',
				'	#endif',
				'	vec2 g = (w1.xy - 0.502) * 1.1 + (w2.xy - 0.502) * 0.8 + (w3.xy - 0.502) * 0.9;',
				'	float calm = 1.0 / (1.0 + d * 0.012); g *= mix(0.45, 1.0, calm);',
				'	vec3 N = normalize(vec3(-g.x * 0.62, 1.0, -g.y * 0.62));',
				// depth from the distance to the shore of this block, blended into the next
				'	float b = clamp((uZ0 - p.y) / 48.0 - 0.5, 0.0, 7.999), bf = smoothstep(0.35, 0.65, fract(b)); int bi = int(b);',
				'	vec2 sh = mix(uShore[bi], uShore[bi + 1], bf);',
				'	float off = sh.x - p.x + (w3.z - 0.5) * 2.4; float dep = p.x > 5.0 ? 1.6 : max(0.0, off) * sh.y;',
				'	float see = 1.0 - exp(- dep * (0.75 + 0.9 * (1.0 - V.y)));',   // looking along the water you see less of the bottom
				'	vec3 c = mix(uShal, uSea, smoothstep(0.0, 0.62, see)); c = mix(c, uDeep, smoothstep(0.55, 1.0, see) * 0.92);',
				'	c *= 0.72 + 0.5 * w3.z + 0.16 * (w1.z - 0.4);',   // broad patches of light and dark water
				'	float body = pow(max(0.0, dot(V, -vec3(uSunDir.x, -0.25, uSunDir.z))), 2.0) * w1.z; c += uShal * body * 0.16;',
				'	c *= mix(vec3(1.0), uSunC, 0.35);',
				'	float nv = max(dot(V, N), 0.0), fres = 0.02 + 0.98 * pow(1.0 - nv, 5.0);',
				'	#ifdef KC_HI',
				'	vec2 ruv = vRefl.xy / vRefl.w + N.xz * vec2(0.10, 0.17) * mix(1.0, 0.35, smoothstep(10.0, 120.0, d));',
				'	vec3 refl = mix(uSky, texture2D(tRefl, clamp(ruv, 0.002, 0.998)).rgb, uReflOn);',
				'	#else',
				'	vec3 refl = mix(uFog, uSky, smoothstep(0.0, 0.5, reflect(-V, N).y));',
				'	#endif',
				'	c = mix(c, refl, min(fres, 0.72));',
				// the sun: a tight glitter path, held back from sparkling noise by widening with distance
				'	vec3 H = normalize(V + uSunDir); float nh = max(dot(normalize(vec3(N.x * 1.5, N.y, N.z * 1.5)), H), 0.0);',
				'	c += uSunC * (pow(nh, mix(420.0, 120.0, smoothstep(10.0, 140.0, d))) * 2.4 + pow(nh, 40.0) * 0.12) * smoothstep(300.0, 90.0, d);',
				// foam: lace at the waterline, and long lazy swells rolling onto shallow sand
				'	float lace = w1.z * 0.6 + w2.z * 0.7;',
				'	float edge = p.x > 5.0 ? 0.0 : smoothstep(0.62, 0.0, off * (sh.y > 0.12 ? 1.0 : 0.45)), roll = 0.0;',
				'	if (sh.y < 0.12 && p.x < 5.0) { float ph = off * 0.42 + uTime * 0.42 + w3.z * 1.6; roll = pow(0.5 + 0.5 * sin(ph), 14.0) * smoothstep(13.0, 1.0, off) * smoothstep(-0.2, 0.8, off); }',
				'	float foam = smoothstep(0.62, 0.95, edge * 0.9 + roll * 0.75 + (lace - 0.62) * 0.75);',
				'	c = mix(c, vec3(0.93, 0.98, 0.97) * mix(vec3(1.0), uSunC, 0.3), foam * 0.9);',
				'	c = mix(c, uFog, smoothstep(uFogNear * 1.25, uFogFar * 1.7, vD));',
				'	gl_FragColor = vec4(c, 1.0);',
				'	#include <tonemapping_fragment>',
				'	#include <colorspace_fragment>',
				'}'].join('\n')
		});
		// rings that grow with distance: fine where the waves move and the world bends, coarse out in the haze
		var g = new THREE.RingGeometry(0.01, 1, 72, 40), a = g.attributes.position, i, r, k;
		for (i = 0; i < a.count; i++) { r = Math.hypot(a.getX(i), a.getY(i)); k = r > 0 ? Math.pow(r, 2.6) * 620 / r : 0; a.setXYZ(i, a.getX(i) * k, 0, -a.getY(i) * k); }
		var sea = new THREE.Mesh(g, m);
		sea.position.y = L.WATER_Y; sea.frustumCulled = false;
		return sea;
	};

	/* ---------- planar reflection: the scene seen from the mirrored camera, clipped at the water (oblique near plane), into a small target.
	   Only objects on layer 1 are drawn (sky, hills, boats, the street's far versions), and the shadow map is left alone. ---------- */
	L.makeReflector = function (renderer) {
		var R = {rt: null, cam: new THREE.PerspectiveCamera(), y: L.WATER_Y}, plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4(), tgt = new THREE.Vector3(), rot = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), p0 = new THREE.Vector3();
		var half = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
		R.cam.layers.set(1); R.cam.matrixAutoUpdate = true;
		R.setSize = function (w, h) {
			w = Math.max(2, w | 0); h = Math.max(2, h | 0);
			if (R.rt && R.rt.width === w && R.rt.height === h) return;
			if (R.rt) R.rt.dispose();
			R.rt = new THREE.WebGLRenderTarget(w, h, {type: half ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: true, stencilBuffer: false});
			R.rt.texture.generateMipmaps = false; L.refl.tex.value = R.rt.texture;
		};
		R.render = function (scene, cam) {
			var c = R.cam, e, auto = renderer.shadowMap.autoUpdate;
			c.position.set(cam.position.x, 2 * R.y - cam.position.y, cam.position.z);
			rot.extractRotation(cam.matrixWorld);
			tgt.set(0, 0, -1).applyMatrix4(rot).add(cam.position); tgt.y = 2 * R.y - tgt.y;
			c.up.set(0, 1, 0).applyMatrix4(rot); c.up.y = -c.up.y;
			c.lookAt(tgt); c.updateMatrixWorld(); c.matrixWorldInverse.copy(c.matrixWorld).invert();
			c.projectionMatrix.copy(cam.projectionMatrix); c.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
			L.refl.m.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
			// near plane = the water, so nothing below it gets into the mirror (Lengyel's oblique frustum)
			p0.set(cam.position.x, R.y, cam.position.z); plane.setFromNormalAndCoplanarPoint(UP, p0).applyMatrix4(c.matrixWorldInverse);
			clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant); e = c.projectionMatrix.elements;
			q.x = (Math.sign(clip.x) + e[8]) / e[0]; q.y = (Math.sign(clip.y) + e[9]) / e[5]; q.z = -1; q.w = (1 + e[10]) / e[14];
			clip.multiplyScalar(2 / clip.dot(q));
			e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1 - 0.003; e[14] = clip.w;
			renderer.shadowMap.autoUpdate = false;
			renderer.setRenderTarget(R.rt); renderer.render(scene, c); renderer.setRenderTarget(null);
			renderer.shadowMap.autoUpdate = auto;
		};
		R.dispose = function () { if (R.rt) R.rt.dispose(); R.rt = null; L.refl.tex.value = null; };
		return R;
	};

	/* ---------- post: the scene goes into an HDR target (multisampled), then
	   bright parts -> half-size -> a chain of ever smaller blurs and back up (bloom); light shafts toward the sun at quarter size (god-rays);
	   and ONE full-size pass adds both, tone-maps (ACES), grades, vignettes and writes sRGB. ---------- */
	L.makePost = function (renderer) {
		var hdr = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'), TYPE = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
		var P = {scene: null, hdr: hdr, levels: 4, taps: 28, rays: true, }, D = [], U = [], RY = null, i;
		var tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
		var quad = new THREE.Mesh(tri, null), qs = new THREE.Scene(), qc = new THREE.Camera(); quad.frustumCulled = false; qs.add(quad);
		var VS = 'varying vec2 vUv;\nvoid main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
		function mat(fs, u, def) { return new THREE.ShaderMaterial({vertexShader: VS, fragmentShader: fs, uniforms: u, defines: def || {}, depthTest: false, depthWrite: false, toneMapped: false, fog: false}); }
		function tex() { return {value: null}; }
		var pre = mat('uniform sampler2D t; uniform vec2 uTexel; uniform float uThr; varying vec2 vUv;\nvoid main() {\n\tvec4 a = texture2D(t, vUv + uTexel * vec2(-0.5, -0.5)), b = texture2D(t, vUv + uTexel * vec2(0.5, -0.5)), c = texture2D(t, vUv + uTexel * vec2(-0.5, 0.5)), d = texture2D(t, vUv + uTexel * vec2(0.5, 0.5));\n\tfloat wa = 1.0 / (1.0 + max(a.r, max(a.g, a.b))), wb = 1.0 / (1.0 + max(b.r, max(b.g, b.b))), wc = 1.0 / (1.0 + max(c.r, max(c.g, c.b))), wd = 1.0 / (1.0 + max(d.r, max(d.g, d.b)));\n\tvec3 s = (a.rgb * wa + b.rgb * wb + c.rgb * wc + d.rgb * wd) / (wa + wb + wc + wd);   // weighted, so one hot pixel cannot light up the whole blur\n\tfloat br = max(s.r, max(s.g, s.b)), k = 0.15, soft = clamp(br - uThr + k, 0.0, 2.0 * k);\n\tsoft = soft * soft / (4.0 * k);\n\tgl_FragColor = vec4(s * max(soft, br - uThr) / max(br, 1e-4), 1.0 - min(1.0, (a.a + b.a + c.a + d.a) * 0.25));\n}', {t: tex(), uTexel: {value: new THREE.Vector2()}, uThr: {value: hdr ? 1.5 : 0.93}});
		var down = mat('uniform sampler2D t; uniform vec2 uTexel; varying vec2 vUv;\nvoid main() { gl_FragColor = (texture2D(t, vUv + uTexel * vec2(-1.0, -1.0)) + texture2D(t, vUv + uTexel * vec2(1.0, -1.0)) + texture2D(t, vUv + uTexel * vec2(-1.0, 1.0)) + texture2D(t, vUv + uTexel * vec2(1.0, 1.0))) * 0.25; }', {t: tex(), uTexel: {value: new THREE.Vector2()}});
		var up = mat('uniform sampler2D tLow; uniform sampler2D tHigh; uniform vec2 uTexel; varying vec2 vUv;\nvoid main() {\n\tvec3 b = (texture2D(tLow, vUv + uTexel * vec2(-0.5, -0.5)).rgb + texture2D(tLow, vUv + uTexel * vec2(0.5, -0.5)).rgb + texture2D(tLow, vUv + uTexel * vec2(-0.5, 0.5)).rgb + texture2D(tLow, vUv + uTexel * vec2(0.5, 0.5)).rgb) * 0.25;\n\tgl_FragColor = vec4(texture2D(tHigh, vUv).rgb + b, 1.0);\n}', {tLow: tex(), tHigh: tex(), uTexel: {value: new THREE.Vector2()}});
		// god-rays: from every pixel, walk toward the sun's place on screen and count how much open sky the walk crosses; they fade away from the sun
		var rays = mat('uniform sampler2D t; uniform vec2 uSun; uniform vec2 uAspect; varying vec2 vUv;\nvoid main() {\n\tfloat n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));\n\tvec2 d = uSun - vUv; float len = length(d * uAspect);\n\tvec2 st = d * (min(len, 0.75) / max(len, 1e-4)) / float(TAPS), p = vUv + st * n; float sum = 0.0, w = 1.0, tot = 0.0;\n\tfor (int i = 0; i < TAPS; i++) {\n\t\tfloat m = (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) ? 0.7 : texture2D(t, p).a;\n\t\tsum += m * w; tot += w; w *= 0.95; p += st;\n\t}\n\tfloat fall = clamp(1.0 - len / 1.15, 0.0, 1.0);\n\tgl_FragColor = vec4(vec3(sum / tot * fall * fall), 1.0);\n}', {t: tex(), uSun: {value: new THREE.Vector2()}, uAspect: {value: new THREE.Vector2(1, 1)}}, {TAPS: 28});
		var comp = mat([
			'uniform sampler2D tScene; uniform sampler2D tBloom; uniform sampler2D tRays; uniform float uBloom; uniform float uRays; uniform float uExp; uniform float uVig; uniform vec2 uAspect; varying vec2 vUv;',
			'vec3 kcFit( vec3 v ) { vec3 a = v * ( v + 0.0245786 ) - 0.000090537; vec3 b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081; return a / b; }',
			'vec3 kcAces( vec3 c ) {',   // the same curve as THREE.ACESFilmicToneMapping, so post on and post off agree
			'	const mat3 mi = mat3( vec3( 0.59719, 0.07600, 0.02840 ), vec3( 0.35458, 0.90834, 0.13383 ), vec3( 0.04823, 0.01566, 0.83777 ) );',
			'	const mat3 mo = mat3( vec3( 1.60475, -0.10208, -0.00327 ), vec3( -0.53108, 1.10813, -0.07276 ), vec3( -0.07367, -0.00605, 1.07602 ) );',
			'	return clamp( mo * kcFit( mi * ( c * uExp / 0.6 ) ), 0.0, 1.0 );',
			'}',
			GRADE,
			'void main() {',
			'	vec4 s = texture2D( tScene, vUv );',
			'	vec3 c = s.rgb + texture2D( tBloom, vUv ).rgb * uBloom;',
			'	float ray = texture2D( tRays, vUv ).r;',
			'	c += vec3( 1.0, 0.86, 0.6 ) * ray * uRays * mix( 0.35, 1.0, min( s.a, 1.0 ) );',   // shafts over the town, only a soft glow in the open sky
			'	c = kcGrade( kcAces( c ) );',
			'	vec2 v = ( vUv - 0.5 ) * uAspect; c *= 1.0 - uVig * smoothstep( 0.35, 1.05, dot( v, v ) * 2.0 );',
			// alpha 64 marks Faris (orbit.js): his colours are finished, so no bloom, tone curve, grade or vignette. Glowing things in front add up to 1 each, hence the 8
			'	c = mix( c, clamp( s.rgb, 0.0, 1.0 ), clamp( ( s.a - 8.0 ) / 56.0, 0.0, 1.0 ) );',
			'	c = mix( c * 12.92, 1.055 * pow( c, vec3( 1.0 / 2.4 ) ) - 0.055, step( 0.0031308, c ) );',
			'	gl_FragColor = vec4( c, 1.0 );',
			'}'].join('\n'), {tScene: tex(), tBloom: tex(), tRays: tex(), uBloom: {value: 0.3}, uRays: {value: 0}, uExp: {value: L.EXPOSURE}, uVig: {value: 0.16}, uAspect: {value: new THREE.Vector2(1, 1)}});
		function target(w, h, samples, depth) { var t = new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), {type: TYPE, depthBuffer: !!depth, stencilBuffer: false, samples: samples || 0}); t.texture.generateMipmaps = false; return t; }
		function pass(m, out) { quad.material = m; renderer.setRenderTarget(out); renderer.render(qs, qc); }
		P.passes = 0;
		// o: {msaa, levels (bloom blur levels), taps (god-ray samples, 0 = off)}
		P.setSize = function (w, h, o) {
			P.free();
			P.levels = o.levels; P.rays = o.taps > 0;
			if (o.taps > 0 && rays.defines.TAPS !== o.taps) { rays.defines.TAPS = o.taps; rays.needsUpdate = true; }
			P.scene = target(w, h, o.msaa, true);
			for (i = 0; i < P.levels; i++) { D.push(target(w >> (i + 1), h >> (i + 1))); if (i < P.levels - 1) U.push(target(w >> (i + 1), h >> (i + 1))); }
			RY = target(w >> 2, h >> 2);
			comp.uniforms.uAspect.value.set(Math.min(1, w / h) * 1.0, Math.min(1, h / w)); rays.uniforms.uAspect.value.set(Math.max(1, w / h), Math.max(1, h / w));
			P.passes = 1 + (P.levels - 1) * 2 + (P.rays ? 1 : 0) + 1;
		};
		P.free = function () { if (P.scene) P.scene.dispose(); D.forEach(function (t) { t.dispose(); }); U.forEach(function (t) { t.dispose(); }); if (RY) RY.dispose(); D.length = U.length = 0; P.scene = RY = null; };
		// sun: where the sun is on screen (uv, may be outside 0..1); k: how much the camera faces it (0 = rays off, the pass is skipped)
		P.render = function (scene, camera, sun, k) {
			var n = P.levels, src;
			renderer.setRenderTarget(P.scene); renderer.render(scene, camera);
			pre.uniforms.t.value = P.scene.texture; pre.uniforms.uTexel.value.set(1 / P.scene.width, 1 / P.scene.height); pass(pre, D[0]);
			for (i = 1; i < n; i++) { down.uniforms.t.value = D[i - 1].texture; down.uniforms.uTexel.value.set(1 / D[i - 1].width, 1 / D[i - 1].height); pass(down, D[i]); }
			src = D[n - 1];
			for (i = n - 2; i >= 0; i--) { up.uniforms.tLow.value = src.texture; up.uniforms.tHigh.value = D[i].texture; up.uniforms.uTexel.value.set(1 / src.width, 1 / src.height); pass(up, U[i]); src = U[i]; }
			k = P.rays ? k : 0;
			if (k > 0.01) { rays.uniforms.t.value = D[0].texture; rays.uniforms.uSun.value.copy(sun); pass(rays, RY); }
			comp.uniforms.tScene.value = P.scene.texture; comp.uniforms.tBloom.value = src.texture; comp.uniforms.tRays.value = RY.texture; comp.uniforms.uRays.value = k > 0.01 ? P.rayK * k : 0;
			comp.uniforms.uBloom.value = P.bloomK / Math.max(1, n - 1);
			pass(comp, null);
		};
		P.bloomK = 0.55; P.rayK = 0.42;
		P.dispose = function () { P.free(); tri.dispose(); [pre, down, up, rays, comp].forEach(function (m) { m.dispose(); }); };
		return P;
	};
})();
