/* Dough that really gives way: a field of small columns on the worktop. Pressing, pushing and rolling only ever MOVE dough, so none is lost.
   The field goes to the graphics card as one small picture; the card makes the surface, its light and its crust. */
(function (root) {
	'use strict';
	const {exp, min, max, abs, sqrt, floor, hypot, cos, sin} = Math, EPS = 0.0009;

	class Dough {
		constructor(n, size) { this.n = n || 96; this.size = size || 0.46; this.cell = this.size / (this.n - 1); const N = this.n * this.n; this.h = new Float32Array(N); this.u = new Float32Array(N); this.v = new Float32Array(N); this.t = new Float32Array(N); this.awake = 0; this.shake = 0; this.dirty = true; this.edge = 0.0065; this.tidy = 0; this.seed = 4711; }
		gx(x) { return (x / this.size + 0.5) * (this.n - 1); }
		wx(i) { return (i / (this.n - 1) - 0.5) * this.size; }
		volume() { let s = 0; for (const v of this.h) s += v; return s * this.cell * this.cell; }
		clear() { this.h.fill(0); this.u.fill(0); this.v.fill(0); this.dirty = true; }
		at(x, z) { const n = this.n, a = this.gx(x), b = this.gx(z), i = floor(a), j = floor(b); if (i < 0 || j < 0 || i >= n - 1 || j >= n - 1) return 0; const f = a - i, g = b - j, p = j * n + i, h = this.h; return (h[p] * (1 - f) + h[p + 1] * f) * (1 - g) + (h[p + n] * (1 - f) + h[p + n + 1] * f) * g; }
		drop(a, b, q) { // puts an amount down between four columns
			const n = this.n; a = min(n - 2.001, max(1, a)); b = min(n - 2.001, max(1, b)); const i = floor(a), j = floor(b), f = a - i, g = b - j, p = j * n + i, h = this.h; h[p] += q * (1 - f) * (1 - g); h[p + 1] += q * f * (1 - g); h[p + n] += q * (1 - f) * g; h[p + n + 1] += q * f * g;
		}
		near(x, z, r, fn) { const n = this.n, a = this.gx(x), b = this.gx(z), R = r / this.cell; for (let j = max(1, floor(b - R)); j <= min(n - 2, b + R); j++) for (let i = max(1, floor(a - R)); i <= min(n - 2, a + R); i++) { const d = hypot(i - a, j - b) * this.cell; if (d <= r) fn(j * n + i, d, i, j); } }
		wake(e) { this.awake = max(this.awake, e || 3.5); this.dirty = true; }
		blob(x, z, r, H) { this.near(x, z, r, (p, d) => { this.h[p] += H * sqrt(max(0, 1 - (d / r) ** 2)) ** 0.8; }); this.wake(); }
		// a fingertip: down here, up all round
		press(x, z, r, depth) {
			const h = this.h; let sum = 0, W = 0; this.near(x, z, r * 1.25, (p, d) => { const q = min(max(0, h[p] - 0.0046) * 0.85, depth * exp(-2.2 * (d / r) ** 2)); h[p] -= q; sum += q; }); if (!sum) return 0;
			const ring = (d) => exp(-(((d - 1.45 * r) / (0.5 * r)) ** 2)); this.near(x, z, r * 2.6, (p, d) => { W += ring(d) * (h[p] > EPS ? 1 : 0.12); }); this.near(x, z, r * 2.6, (p, d) => { h[p] += sum * ring(d) * (h[p] > EPS ? 1 : 0.12) / W; });
			this.near(x, z, r * 2, (p, d) => { this.v[p] -= depth * 9 * exp(-((d / r) ** 2)); }); this.shake = 1; this.wake(); return sum;
		}
		// a finger that drags the dough along
		push(x, z, dx, dz, r, grip) {
			const h = this.h, a = dx / this.cell, b = dz / this.cell, list = this.list || (this.list = []); list.length = 0; this.near(x, z, r, (p, d, i, j) => { if (h[p] > EPS * 0.5) { const w = (1 - (d / r) ** 2) ** 2 * (grip === undefined ? 0.75 : grip), q = h[p] * w; h[p] -= q; list.push(i + a, j + b, q); } });
			for (let k = 0; k < list.length; k += 3) this.drop(list[k], list[k + 1], list[k + 2]); if (list.length) { this.tidy = max(this.tidy, 0.5); this.wake(); } return list.length / 3;
		}
		// pulls the dough together under two fingers
		pinch(x, z, r, k) { const h = this.h, list = this.list || (this.list = []); list.length = 0; const a = this.gx(x), b = this.gx(z); this.near(x, z, r, (p, d, i, j) => { const q = h[p] * k * (d / r) * (1 - d / r) * 3; h[p] -= q; list.push(a + (i - a) * 0.72, b + (j - b) * 0.72, q); }); for (let i = 0; i < list.length; i += 3) this.drop(list[i], list[i + 1], list[i + 2]); this.wake(); }
		// the rolling pin. Dough does not squash, it flows: what the pin takes off the thickness comes out at the rim, mostly ahead of the pin, some behind and beside it.
		// So the sheet stays even and grows. ang: the way the pin lies, m: how far it rolled, cap: as thin as it can get
		roll(x, z, ang, half, r, dx, dz, cap) {
			const h = this.h, n = this.n, c = cos(ang), s = sin(ang), m = hypot(dx, dz), L = m || 1, ox = dx / L, oz = dz / L, hits = this.hits || (this.hits = []); hits.length = 0; let sum = 0, W = 0;
			this.near(x, z, half + r, (p, d, i, j) => { const X = this.wx(i) - x, Z = this.wx(j) - z, along = abs(X * c + Z * s), off = abs(-X * s + Z * c); if (along > half || off > r || h[p] <= EPS) return; const w = (1 - (off / r) ** 2) * min(1, (half - along) / 0.018); hits.push(p, i, j, w); sum += h[p] * w; W += w; }); if (!W) return 0;
			const mean = sum / W, lim = max(cap, mean * 0.8), rate = min(0.6, m / r * 0.75); let moved = 0;
			for (let k = 0; k < hits.length; k += 4) { const p = hits[k], q = (h[p] - lim) * rate * hits[k + 3]; if (q <= 0) continue; h[p] -= q; moved += q; this.u[p] = max(this.u[p] - q * 0.55, -min(h[p] * 0.4, max(0, h[p] - 0.0042))); this.seed = (this.seed * 16807 + 11) % 2147483647; const a = this.seed / 2147483647, b = (a * 7.31) % 1, fan = (a - 0.5) * 2.5, way = b < 0.66 ? 1 : b < 0.82 ? -1 : 0, ux = way ? way * (ox * cos(fan) - oz * sin(fan)) : (a < 0.5 ? c : -c), uz = way ? way * (ox * sin(fan) + oz * cos(fan)) : (a < 0.5 ? s : -s); this.outflow(hits[k + 1], hits[k + 2], ux, uz, q, max(lim, this.edge)); }
			if (moved) { this.shake = 1; this.tidy = 1.3; this.wake(1.4); } return moved;
		}
		// walks from a column to the rim and lets the dough out there, never higher than the sheet itself
		outflow(i, j, ux, uz, q, top) { const n = this.n, h = this.h; let a = i, b = j; for (let k = 0; k < n && q > 0; k++) { a += ux; b += uz; if (a < 2 || b < 2 || a > n - 3 || b > n - 3) { a = min(n - 3, max(2, a)); b = min(n - 3, max(2, b)); this.drop(a, b, q); return; } const p = floor(b + 0.5) * n + floor(a + 0.5), room = top * 0.94 - h[p]; if (room > 0) { const e = min(q, room * 0.6); h[p] += e; q -= e; } } if (q > 0) this.drop(i, j, q); }
		// the skin of the dough pulls its rim smooth: corners go in, notches fill, nothing is lost
		smoothRim(k) {
			const n = this.n, h = this.h, t = this.t, E = this.edge, f = this.f || (this.f = new Float32Array(n * n)), b = this.b2 || (this.b2 = new Float32Array(n * n)); for (let p = 0; p < h.length; p++) f[p] = min(1, h[p] / E);
			for (let j = 2; j < n - 2; j++) for (let p = j * n + 2, e = p + n - 4; p < e; p++) t[p] = (f[p - 2] + f[p + 2] + 4 * (f[p - 1] + f[p + 1]) + 6 * f[p]) / 16; for (let j = 2; j < n - 2; j++) for (let p = j * n + 2, e = p + n - 4; p < e; p++) b[p] = (t[p - 2 * n] + t[p + 2 * n] + 4 * (t[p - n] + t[p + n]) + 6 * t[p]) / 16;
			let up = 0, dn = 0; for (let j = 2; j < n - 2; j++) for (let p = j * n + 2, e = p + n - 4; p < e; p++) { const m = b[p]; let q = 0; if (m > 0.03 && m < 0.97) { q = ((m > 0.5 ? min(1, (m - 0.5) * 2.4 + 0.5) : max(0, 0.5 - (0.5 - m) * 2.4)) - f[p]) * E * k; if (q < 0) q = max(q, -h[p]); else if (f[p] >= 1) q = 0; } t[p] = q; if (q > 0) up += q; else dn -= q; }
			const z = min(up, dn); if (z < 1e-9) return; const a = z / up, c = z / dn; for (let j = 2; j < n - 2; j++) for (let p = j * n + 2, e = p + n - 4; p < e; p++) h[p] += t[p] > 0 ? t[p] * a : t[p] * c;
		}
		// folds everything beyond a line back over the rest. (nx, nz) points from the kept half to the folded one
		fold(x, z, nx, nz) { const h = this.h, n = this.n, list = []; for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const p = j * n + i; if (h[p] <= EPS) continue; const d = (this.wx(i) - x) * nx + (this.wx(j) - z) * nz; if (d > 0) { list.push(i - 2 * d * nx / this.cell, j - 2 * d * nz / this.cell, h[p]); h[p] = 0; } } for (let k = 0; k < list.length; k += 3) this.drop(list[k], list[k + 1], list[k + 2]); if (list.length) { this.shake = 1; for (let p = 0; p < h.length; p++) if (h[p] > EPS) this.v[p] -= 0.05; this.wake(); } return list.length / 3; }
		// becomes a shape (inside 0..1 everywhere on the field) with the same amount of dough. k: how much of the way
		toShape(inside, k) { const V = this.h.reduce((a, b) => a + b, 0), S = inside.reduce((a, b) => a + b, 0) || 1; for (let p = 0; p < this.h.length; p++) this.h[p] += (inside[p] * V / S - this.h[p]) * k; this.wake(0.6); }
		// spun in the air: dough flows outward cell by cell, the thick middle fastest, until the sheet is wide enough. Nothing is added or lost
		fling(a) { const n = this.n, h = this.h, D = this.flow || (this.flow = new Float32Array(n * n)); D.fill(0); let far = 0; const lean = (this.odd = !this.odd) ? 0.95 : -0.95; for (let j = 2; j < n - 2; j++) for (let i = 2; i < n - 2; i++) { const p = j * n + i; if (h[p] < 0.002) continue; const x = this.wx(i), z = this.wx(j), r = hypot(x, z); far = max(far, r); if (h[p] < 0.0045 || r > 0.182) continue; const X = x - z * lean, Z = z + x * lean, s = abs(X) + abs(Z) + 1e-6, m = (h[p] - 0.0045) * min(0.24, a * (1.2 + r * 26) * s / max(r, 1e-6)), ax = abs(X) / s; D[p] -= m; D[p + (X < 0 ? -1 : 1)] += m * ax; D[p + (Z < 0 ? -n : n)] += m * (1 - ax); } if (far > 0.183) return 0; for (let p = 0; p < h.length; p++) h[p] += D[p]; this.dirty = true; this.tidy = 1; return 1; }
		swell(k) { for (let p = 0; p < this.h.length; p++) this.h[p] *= k; this.dirty = true; }
		update(dt) {
			const n = this.n, h = this.h; dt = min(dt, 0.033);
			if (this.awake > 0) { // dents fill slowly; a thin rim holds its place
				this.awake -= dt; this.dirty = true; const k = min(0.2, 2.6 * dt * min(1, this.awake + 0.15)), t = this.t; t.fill(0);
				for (let j = 1; j < n - 1; j++) for (let p = j * n + 1, e = p + n - 2; p < e; p++) for (const q of [p + 1, p + n]) { const a = h[p], b = h[q]; if (a < EPS && b < EPS) continue; let f = (a - b) * k; const steep = abs(a - b) - this.cell * 1.9; if (steep > 0) f += (a > b ? 1 : -1) * steep * 0.21; /* a wall of dough slumps */ if (a < EPS || b < EPS) { const top = max(a, b); if (top < this.edge) continue; f = (a > b ? 1 : -1) * ((top - this.edge) * k * 0.7 + max(0, steep) * 0.16); } t[p] -= f; t[q] += f; }
				for (let p = 0; p < h.length; p++) h[p] = max(0, h[p] + t[p]);
			}
			if (this.tidy > 0) { this.tidy -= dt; this.smoothRim(min(0.5, 9 * dt)); this.dirty = true; }
			if (this.shake > 0) { // the wobble that follows a poke
				const u = this.u, v = this.v; let e = 0; for (let j = 1; j < n - 1; j++) for (let p = j * n + 1, z = p + n - 2; p < z; p++) { if (h[p] < EPS) { u[p] = v[p] = 0; continue; } const lap = u[p - 1] + u[p + 1] + u[p - n] + u[p + n] - 4 * u[p]; v[p] += (-520 * u[p] + 900 * lap) * dt; v[p] *= exp(-9 * dt); }
				for (let p = 0; p < h.length; p++) { u[p] = max(-min(h[p] * 0.6, max(0, h[p] - 0.0042)), min(0.012, u[p] + v[p] * dt)); /* never down to the counter */ e = max(e, abs(u[p])); } this.shake = e > 0.00012 ? 1 : 0; if (!this.shake) { u.fill(0); v.fill(0); } this.dirty = true;
			}
		}
	}

	if (typeof module === 'object') { module.exports = {Dough}; return; }
	const YF = root.YF, T = root.THREE; YF.Dough = Dough;

	const GL = 'uniform sampler2D uH,uPaint;uniform float uTex,uCell,uSize,uBake,uDry,uWet,uGloss,uCut;uniform vec3 uRaw,uGold;uniform vec4 uSplit;varying vec2 vQ;\n' + [
		'float hh(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}',
		'float nz(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z);}',
		// a cubic spline through the columns, in four looks
		'float hs(vec2 q){vec2 p=q*uTex-.5,i=floor(p),f=p-i;vec2 w0=(1.-f)*(1.-f)*(1.-f)/6.,w1=(4.-6.*f*f+3.*f*f*f)/6.,w3=f*f*f/6.,w2=1.-w0-w1-w3,g0=w0+w1,g1=w2+w3,a=(i-.5+w1/g0+0.)/uTex,b=(i+1.5+w3/g1)/uTex;return g0.y*(g0.x*texture2D(uH,a).r+g1.x*texture2D(uH,vec2(b.x,a.y)).r)+g1.y*(g0.x*texture2D(uH,vec2(a.x,b.y)).r+g1.x*texture2D(uH,b).r);}',
		// the rim is rolled under like a real edge
		'float hq(vec2 q){float h=hs(q),t=clamp((h-.0026)/.0075,0.,1.);return h*sqrt(max(0.,1.-(1.-t)*(1.-t)));}'].join('\n');

	class DoughMesh { // the field as something to look at. y = 0 is the worktop
		constructor(d, o) {
			o = o || {}; this.d = d; const n = d.n, half = new Uint16Array(n * n); this.half = half; this.tex = new T.DataTexture(half, n, n, T.RedFormat, T.HalfFloatType); this.tex.minFilter = this.tex.magFilter = T.LinearFilter; this.tex.needsUpdate = true;
			const cv = this.cv = document.createElement('canvas'); cv.width = cv.height = o.paint || 256; this.ink = cv.getContext('2d', {willReadFrequently: true}); this.paint = new T.CanvasTexture(cv); this.paint.flipY = false; this.paint.colorSpace = T.SRGBColorSpace;
			const u = this.u = {uH: {value: this.tex}, uPaint: {value: this.paint}, uTex: {value: n}, uCell: {value: 1 / (o.seg || 140)}, uSize: {value: d.size * n / (n - 1)}, uBake: {value: 0}, uDry: {value: 0}, uWet: {value: 0}, uGloss: {value: 0}, uCut: {value: 0}, uRaw: {value: new T.Color(o.raw || '#f3dcb2')}, uGold: {value: new T.Color(o.gold || '#cd8f4a')}, uSplit: {value: new T.Vector4(0, 0, 0, 0)}};
			const m = this.m = new T.MeshStandardMaterial({color: '#ffffff', roughness: 0.8}); m.onBeforeCompile = (s) => {
				Object.assign(s.uniforms, u); s.vertexShader = GL + '\n' + s.vertexShader.replace('#include <begin_vertex>', `vQ=uv;{float cl=1.2/uTex,h=hs(uv);vec2 g=vec2(hs(uv+vec2(cl,0.))-hs(uv-vec2(cl,0.)),hs(uv+vec2(0.,cl))-hs(uv-vec2(0.,cl)))/(2.*cl);float L=dot(g,g);if(L>1e-7){vec2 s=g*(.0029-h)/L;float a=length(s);vQ+=s*(1.-smoothstep(uCell*.55,uCell*1.05,a));}}vec3 transformed=vec3((vQ.x-.5)*uSize,hq(vQ),(vQ.y-.5)*uSize);`);
				s.fragmentShader = GL + '\nuniform mat3 normalMatrix;float dB,dK;vec4 dP;\n' + s.fragmentShader.replace('#include <map_fragment>', [
					'float h0=hq(vQ);if(h0<.0004)discard;if(uCut>.5&&dot(vQ-.5,uSplit.xy)*uSize<uSplit.z)discard;vec3 W=vec3(vQ.x*uSize,h0,vQ.y*uSize);',
					'float e=1.6/uTex;float hx=hq(vQ+vec2(e,0.)),hX=hq(vQ-vec2(e,0.)),hz=hq(vQ+vec2(0.,e)),hZ=hq(vQ-vec2(0.,e));dK=(hx+hX+hz+hZ-4.*h0)*260.;',
					'dP=texture2D(uPaint,vQ);float n1=nz(W*70.),n2=nz(W*260.),n3=.55*nz(vec3(W.x*.8-W.z*.6,W.y,W.x*.6+W.z*.8)*21.+3.7)+.3*nz(vec3(W.x*.28+W.z*.96,W.y,W.z*.28-W.x*.96)*47.)+.15*n1;',
					'dB=clamp(uBake*(1.05-.5*smoothstep(-.1,.7,dK)+.35*(n3-.5)+.25*(n1-.5))-.12*(1.-smoothstep(0.,.02,h0)),0.,1.15);',
					'vec3 c=uRaw*(.95+.07*n1);c=mix(c,vec3(1.,.985,.95)*(.9+.12*n2),clamp(uDry+smoothstep(.5,.78,n3)*.34*(1.-uBake),0.,1.));c=mix(c,c*vec3(.93,.87,.74),uWet);c*=1.-.13*smoothstep(.66,.8,nz(W*430.))*(1.-uBake);',
					'vec3 g=mix(uGold*vec3(1.5,1.62,1.7),uGold,smoothstep(.35,.95,dB));g=mix(g,uGold*.55,smoothstep(.92,1.15,dB+.25*(n1-.5)));c=mix(c,g,smoothstep(.04,.62,dB));c*=1.-.3*smoothstep(.1,1.3,dK);c*=.72+.28*smoothstep(.001,.011,h0);',
					'c=mix(c,dP.rgb/max(dP.a,.004),smoothstep(.12,.55,dP.a));diffuseColor.rgb=c;'].join('\n'))
					.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(mix(mix(.84,.96,uDry),.34,uWet*.8),.5,dB*.6);roughnessFactor=mix(roughnessFactor,.24,max(uGloss*.7,smoothstep(.2,.7,dP.a)*.9));')
					.replace('#include <normal_fragment_maps>', [
						'{float px=2.*1.6/uTex*uSize,b=.00026+.0005*uDry+.0003*dB;vec3 q=W+vec3(.0012,0.,0.),r=W+vec3(0.,0.,.0012);float f0=nz(W*230.)+.8*nz(W*75.)*(1.+dB)+2.4*nz(W*31.),fx=nz(q*230.)+.8*nz(q*75.)*(1.+dB)+2.4*nz(q*31.),fz=nz(r*230.)+.8*nz(r*75.)*(1.+dB)+2.4*nz(r*31.);float pa=texture2D(uPaint,vQ+vec2(.004,0.)).a-texture2D(uPaint,vQ-vec2(.004,0.)).a,pb=texture2D(uPaint,vQ+vec2(0.,.004)).a-texture2D(uPaint,vQ-vec2(0.,.004)).a;',
						' vec3 N=normalize(vec3(-(hx-hX)/px-(fx-f0)*b/.0012*(1.-.8*dP.a)-pa*.8,1.,-(hz-hZ)/px-(fz-f0)*b/.0012*(1.-.8*dP.a)-pb*.8));normal=normalize(normalMatrix*N);}'].join('\n'));
			}; m.customProgramCacheKey = () => 'dough';
			const g = new T.PlaneGeometry(d.size * n / (n - 1), d.size * n / (n - 1), o.seg || 140, o.seg || 140); g.rotateX(-Math.PI / 2); const U = g.attributes.uv; for (let i = 0; i < U.count; i++) U.setY(i, 1 - U.getY(i)); this.mesh = new T.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true;
			// the soft dark under it, from the same picture
			this.shade = new T.Mesh(new T.PlaneGeometry(d.size, d.size).rotateX(-Math.PI / 2), new T.ShaderMaterial({uniforms: u, transparent: true, depthWrite: false, vertexShader: 'varying vec2 q;void main(){q=vec2(uv.x,1.-uv.y);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform sampler2D uH;varying vec2 q;void main(){float s=0.;for(int i=0;i<14;i++){float a=float(i)*2.4,r=sqrt(float(i)+.5)*.0125;s+=min(1.,texture2D(uH,q+vec2(-.014,-.014)+vec2(cos(a),sin(a))*r).r*48.);}gl_FragColor=vec4(.2,.09,.03,s/14.*.5);}'})); this.shade.position.y = 0.0006; this.shade.renderOrder = 1;
			this.group = new T.Group(); this.group.add(this.shade, this.mesh); this.sync(true);
		}
		sync(all) { const d = this.d; if (!d.dirty && !all) return; d.dirty = false; const f = T.DataUtils.toHalfFloat, a = this.half, h = d.h, u = d.u; for (let i = 0; i < a.length; i++) a[i] = h[i] > 0 ? f(h[i] + u[i]) : 0; this.tex.needsUpdate = true; }
		// colour that stays on the dough: x, z in metres
		dab(x, z, r, color, alpha) { this.dabs = (this.dabs || 0) + 1; const s = this.cv.width, k = s / this.u.uSize.value, X = s / 2 + x * k, Y = s / 2 + z * k, R = r * k, c = this.ink, g = c.createRadialGradient(X, Y, 0, X, Y, R), q = new T.Color(color), rgb = [q.r, q.g, q.b].map((v) => Math.round(255 * T.MathUtils.clamp(v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055, 0, 1))).join(','); g.addColorStop(0, 'rgba(' + rgb + ',' + (alpha || 0.9) + ')'); g.addColorStop(0.62, 'rgba(' + rgb + ',' + (alpha || 0.9) * 0.85 + ')'); g.addColorStop(1, 'rgba(' + rgb + ',0)'); c.fillStyle = g; c.fillRect(X - R, Y - R, 2 * R, 2 * R); this.paint.needsUpdate = true; }
		dispose() { this.group.removeFromParent(); this.tex.dispose(); this.paint.dispose(); this.m.dispose(); this.mesh.geometry.dispose(); this.shade.geometry.dispose(); this.shade.material.dispose(); }
	}
	YF.DoughMesh = DoughMesh;
})(typeof self === 'object' ? self : this);
