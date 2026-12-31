/* The funny echo: hears when somebody speaks, and gives the same words back in another voice.
   Nothing is saved and nothing is sent anywhere: a sentence lives in memory until it has been said back, then it is wiped. */
(function (root) {
	'use strict';
	const {max, min, abs, sin, tanh, exp, PI, floor, sqrt} = Math;
	const rms = (a) => { let s = 0; for (const v of a) s += v * v; return sqrt(s / (a.length || 1)); };

	/* cuts speech out of the stream: learns how loud the room is, starts with a little run-up, ends after a short silence */
	class Ear {
		constructor(sr) { this.sr = sr; this.floor = 0.0015; this.level = 0; this.pre = []; this.got = []; this.reset(); }
		reset() { for (const b of [...this.pre, ...this.got]) b.fill(0); this.pre = []; this.got = []; this.on = false; this.quiet = 0; this.voiced = 0; this.len = 0; this.loud = 0; this.low = 1; this.high = 0; }
		room(block) { this.floor = min(0.012, rms(block)); } // how loud the room is before anybody speaks
		feed(block) { // returns the finished sentence, or null
			const r = this.level = rms(block), d = block.length / this.sr, gate = max(0.004, this.floor * 2.8);
			if (!this.on) {
				if (r < gate) this.floor += (r - this.floor) * min(1, d * 2.5);
				this.pre.push(Float32Array.from(block)); while (this.pre.length * d > 0.3) this.pre.shift().fill(0);
				this.loud = r > gate ? this.loud + d : 0;
				if (this.loud > 0.05) { this.on = true; this.got = this.pre; this.pre = []; this.voiced = this.loud; this.quiet = 0; this.len = this.got.length * d; }
				return null;
			}
			this.got.push(Float32Array.from(block)); this.len += d; this.low = min(this.low, r); this.high = max(this.high, r);
			if (r > gate * 0.75) { this.voiced += d; this.quiet = 0; } else this.quiet += d;
			if (this.quiet < 0.7 && this.len < 8) return null;
			const fan = this.len >= 8 && this.high < this.low * 2; if (this.len >= 8) this.floor = max(this.floor, min(0.05, this.low)); // eight even seconds are a fan, not a child
			const ok = this.voiced > 0.16 && !fan, n = max(0, this.got.reduce((s, b) => s + b.length, 0) - floor(max(0, this.quiet - 0.25) * this.sr)), out = new Float32Array(ok ? n : 0); let at = 0; for (const b of this.got) { if (at < out.length) out.set(b.subarray(0, out.length - at), at); at += b.length; }
			this.reset(); return ok ? out : null;
		}
	}
	function still(x, sr) { // turns the room down between the words, and leaves the words alone
		const W = floor(sr / 50), lv = []; for (let o = 0; o + W <= x.length; o += W) lv.push(rms(x.subarray(o, o + W)));
		const s = lv.slice().sort((a, b) => a - b), room = 2.5 * min(s[floor(s.length * 0.1)], s[s.length - 1] * 0.1); if (!room) return x;
		let g = 0.25; return x.map((v, i) => { const j = floor(i / W), want = max(0.25, min(1, max(lv[j - 1] || 0, lv[j] || 0, lv[j + 1] || 0) / room)); g += (want - g) / (sr * (want > g ? 0.004 : 0.06)); return v * g; });
	}
	const resample = (x, k) => { const n = max(1, floor(x.length / k)), y = new Float32Array(n); for (let i = 0; i < n; i++) { const p = i * k, j = floor(p), f = p - j, a = x[j - 1] || 0, b = x[j], c = x[j + 1] || 0, d = x[j + 2] || 0; y[i] = b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a))); } return y; }; // a curve through four samples: a straight line sounds dull
	/* longer or shorter at the same pitch: overlapping grains, each slid to where it fits the last one best */
	function stretch(x, sr, k) {
		const G = floor(sr * 0.05), H = G >> 1, S = floor(sr * 0.011), n = max(G, floor(x.length * k)), y = new Float32Array(n + G), win = Float32Array.from({length: G}, (_, i) => 0.5 - 0.5 * Math.cos(2 * PI * i / G)); let prev = 0;
		for (let o = 0; o < n; o += H) {
			let p = floor(o / k), best = p, top = -1e9;
			if (o) { const want = prev + H, look = (from, to, step) => { for (let q = max(0, from); q <= to; q += step) { if (q + H >= x.length || want + H >= x.length) break; let c = 0, e = 1e-9; for (let i = 0; i < H; i += 5) { c += x[want + i] * x[q + i]; e += x[q + i] * x[q + i]; } c /= sqrt(e); if (c > top) { top = c; best = q; } } }; look(p - S, p + S, 4); look(best - 3, best + 3, 1); }
			prev = best; for (let i = 0; i < G; i++) y[o + i] += (x[best + i] || 0) * (o || i >= H ? win[i] : 1);
		}
		return y.slice(0, n);
	}
	const pitch = (x, sr, k) => resample(stretch(x, sr, k), k);
	const echo = (x, sr, gap, keep, times) => { const g = floor(sr * gap), y = new Float32Array(x.length + g * times); for (let t = 0; t <= times; t++) { const v = keep ** t; for (let i = 0; i < x.length; i++) y[i + g * t] += x[i] * v; } return y; };
	const VOICES = {
		mouse: (x, sr) => resample(pitch(x, sr, 1.5), 1.07),
		giant: (x, sr) => { const y = pitch(x, sr, 0.62); const k = 1 - exp(-2 * PI * 3400 / sr); let l = 0; for (let i = 0; i < y.length; i++) { l += k * (y[i] - l); y[i] = l; } return echo(resample(y, 0.95), sr, 0.07, 0.22, 2); },
		robot: (x, sr) => { const y = new Float32Array(x.length), d = floor(sr / 118); for (let i = 0; i < x.length; i++) y[i] = x[i] * (0.5 + 0.5 * tanh(2.5 * sin(2 * PI * 58 * i / sr))) + (y[i - d] || 0) * 0.5; return y; },
		bubble: (x, sr) => { const p = pitch(x, sr, 1.18), y = new Float32Array(p.length); for (let i = 0; i < y.length; i++) { const t = i / sr, q = i + sr * 0.003 * (1 + sin(2 * PI * 6.2 * t)), j = floor(q), f = q - j; y[i] = ((p[j] || 0) * (1 - f) + (p[j + 1] || 0) * f) * (0.72 + 0.28 * sin(2 * PI * 9 * t)); } return y; },
		cave: (x, sr) => echo(pitch(x, sr, 0.9), sr, 0.26, 0.38, 4)
	};
	function speak(x, sr, name) { // the finished voice: as loud as speech should be (one hard 'p' does not make the rest quiet), rounded peaks, soft ends
		if (!VOICES[name]) throw Error('Unknown voice ' + name);
		const y = VOICES[name](still(x, sr), sr); let p = 0; for (const v of y) p = max(p, abs(v)); let q = 0, n = 1; for (const v of y) if (abs(v) > p * 0.05) { q += v * v; n++; }
		const g = p > 1e-4 ? max(0.7 / p, min(2.2 / p, 0.2 / sqrt(q / n))) : 0, e = min(floor(sr * 0.012), y.length >> 2); for (let i = 0; i < y.length; i++) { const v = y[i] * g, a = abs(v); y[i] = (a > 0.6 ? Math.sign(v) * (0.6 + 0.3 * tanh((a - 0.6) / 0.3)) : v) * min(1, i / e, (y.length - 1 - i) / e); } return y;
	}
	// how far his mouth opens (0..1) and how round it is, sixty times a second
	function lips(y, sr) { const W = floor(sr / 60), out = []; let top = 0.02; for (let o = 0; o + W <= y.length; o += W) { let s = 0, z = 0; for (let i = o; i < o + W; i++) { s += y[i] * y[i]; if (i > o && (y[i] > 0) !== (y[i - 1] > 0)) z++; } const r = sqrt(s / W); top = max(top, r); out.push([r, min(1, z * 0.0225)]); } return out.map(([r, z]) => [min(1, (r / top) ** 0.7 * 1.15), 1 - z]); }
	const api = {Ear, VOICES, speak, lips, still, pitch};
	if (typeof module === 'object') module.exports = api; else (root.YF = root.YF || {}).Voice = api;
})(typeof self === 'object' ? self : this);
