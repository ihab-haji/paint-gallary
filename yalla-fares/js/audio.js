/* The band and the kitchen noises. Everything is original and made in code: no audio files, works offline and from file://.
   Instruments are rendered once into short samples, so playing the song costs almost nothing (the tablet stays cool).

     YF.Audio.unlock()            first tap
     YF.Audio.mood('play')        calm | play | dance | sneaky: the same band, other layers (sneaky is its own tune)
     YF.Audio.sfx('bite', {...})  every noise in the game
     YF.Audio.beat()              {bar, pos} of the music being heard now, so dances land on the beat */
(function () {
	'use strict';
	const YF = window.YF = window.YF || {};
	const SR = 32000, TAU = Math.PI * 2, BPM = 108, S16 = 60 / BPM / 4, BAR = S16 * 16;
	const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
	const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

	/* ---------- the song, written down ---------- */
	const STEP = {C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11};
	const midi = (s) => { const m = /^([A-G])([#b]?)(\d)$/.exec(s); return 12 * (+m[3] + 1) + STEP[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0); };
	// 'A4:2 r:2' = note and length in sixteenths, bars divided by |
	const tune = (text) => text.trim().split('|').map((bar) => {
		let at = 0;
		const out = [];
		for (const w of bar.trim().split(/\s+/)) {
			const [n, d] = w.split(':');
			if (n !== 'r') out.push({at, m: midi(n), d: +d});
			at += +d;
		}
		if (at !== 16) throw Error('bar is ' + at + '/16: ' + bar);
		return out;
	});
	const CH = {D: [50, 54, 57], G: [43, 59, 62], A: [45, 61, 64], Bm: [47, 62, 66], Em: [52, 55, 59], A7: [45, 61, 67], Gm: [43, 58, 62], Cm: [48, 63, 67], Fs: [42, 58, 61]};
	const HOOK = tune('A4:2 F#4:2 A4:2 B4:1 A4:1 F#4:2 D4:2 E4:2 F#4:2 | G4:3 B4:1 D5:4 B4:2 A4:2 G4:4 | A4:2 F#4:2 A4:2 B4:1 A4:1 D5:4 A4:4 | E4:2 F#4:2 G4:2 F#4:2 E4:6 r:2 | A4:2 F#4:2 A4:2 B4:1 A4:1 F#4:2 D4:2 E4:2 F#4:2 | G4:3 B4:1 D5:2 E5:2 D5:2 B4:2 G4:4 | C#5:2 B4:2 A4:2 G4:2 F#4:2 E4:2 C#4:2 E4:2 | D4:4 F#4:2 A4:2 D5:4 r:4');
	const HOOKC = ['D', 'G', 'D', 'A', 'D', 'G', 'A7', 'D'];
	const SONG = [
		{name: 'intro', lead: 'glock', drums: 1, mel: tune('r:8 A5:2 B5:2 A5:4 | r:8 D6:2 B5:2 G5:4 | r:8 A5:2 F#5:2 D5:4 | r:4 E5:2 F#5:2 G5:2 A5:2 B5:2 C#6:2'), ch: ['D', 'G', 'D', 'A7']},
		{name: 'A', lead: 'marimba', drums: 2, mel: HOOK, ch: HOOKC},
		{name: 'B', lead: 'reed', drums: 2, pad: 1, mel: tune('F#5:6 E5:2 D5:4 B4:4 | D5:6 C#5:1 B4:1 A4:4 G4:4 | A4:3 B4:1 D5:4 F#5:4 E5:2 D5:2 | E5:8 r:4 C#5:2 D5:2 | F#5:6 G5:2 F#5:4 D5:4 | E5:6 F#5:2 E5:4 B4:4 | C#5:4 E5:4 A5:4 G5:4 | F#5:2 G5:2 E5:4 r:8'), ch: ['Bm', 'G', 'D', 'A', 'Bm', 'Em', 'A7', 'A7']},
		{name: 'A2', lead: 'oud', second: 'glock', drums: 3, pad: 1, mel: HOOK, ch: HOOKC},
		// the Levantine turn: Hijaz on D, oud asks and the reed answers
		{name: 'C', lead: 'oud', answer: 'reed', drums: 4, mel: tune('D5:2 Eb5:1 D5:1 C5:2 Bb4:2 A4:4 F#4:2 G4:2 | A4:3 Bb4:1 A4:2 G4:2 F#4:4 D4:4 | G4:2 A4:2 Bb4:2 C5:2 D5:6 r:2 | Eb5:2 D5:2 C5:2 Bb4:2 C5:4 A4:4 | D5:2 Eb5:1 D5:1 C5:2 Bb4:2 A4:4 F#4:2 G4:2 | A4:1 Bb4:1 A4:1 G4:1 F#4:2 G4:2 A4:4 D5:4 | Eb5:2 D5:1 C5:1 D5:2 C5:1 Bb4:1 C5:2 Bb4:1 A4:1 Bb4:2 G4:2 | F#4:4 A4:2 F#4:2 D4:4 r:4'), ch: ['D', 'D', 'Gm', 'Cm', 'D', 'D', 'Cm', 'D']},
		{name: 'rest', lead: 'marimba', drums: 1, pad: 1, mel: tune('A4:4 r:4 F#5:4 r:4 | B4:4 r:4 G5:4 r:4 | A4:2 D5:2 F#5:4 E5:4 D5:4 | C#5:8 r:8 | A4:4 r:4 F#5:4 r:4 | B4:4 D5:4 G5:4 F#5:2 E5:2 | E5:2 C#5:2 A4:2 C#5:2 E5:2 G5:2 A5:2 C#6:2 | D6:8 r:8'), ch: ['D', 'G', 'D', 'A', 'Bm', 'G', 'A7', 'D']},
		{name: 'B2', lead: 'reed', second: 'marimba', drums: 3, pad: 1, mel: null, ch: null},
		{name: 'A3', lead: 'marimba', second: 'reed', drums: 4, pad: 1, mel: HOOK, ch: HOOKC}
	];
	SONG[6].mel = SONG[2].mel; SONG[6].ch = SONG[2].ch;
	const SNEAK = [{name: 'sneak', lead: 'pizz', answer: 'reed', drums: 0, mel: tune('B3:2 r:2 D4:2 r:2 F#4:2 F4:2 F#4:2 r:2 | G4:2 r:2 E4:2 r:2 B3:4 r:4 | B3:2 r:2 D4:2 r:2 F#4:2 B4:2 A#4:2 r:2 | C#5:2 A#4:2 F#4:2 E4:2 D4:2 C#4:2 r:4 | B4:2 r:2 F#4:2 r:2 D4:2 D#4:2 E4:2 r:2 | G4:2 F#4:2 E4:2 r:2 B4:4 r:4 | F#4:2 G4:2 G#4:2 A4:2 A#4:2 r:2 C#5:2 r:2 | B4:2 r:2 B3:2 r:10'), ch: ['Bm', 'Em', 'Bm', 'Fs', 'Bm', 'Em', 'Fs', 'Bm']}];
	const line = (song) => song.flatMap((s) => s.mel.map((mel, i) => ({s, i, mel, ch: s.ch[i], last: i === s.mel.length - 1})));
	const BARS = line(SONG), SBARS = line(SNEAK);

	const MOODS = {
		calm: {drums: 0.28, perc: 0.2, bass: 0.6, chords: 0.75, lead: 0.62, pad: 0.8, sparkle: 0.5},
		play: {drums: 0.72, perc: 0.6, bass: 0.9, chords: 0.85, lead: 0.85, pad: 0.7, sparkle: 0.7},
		dance: {drums: 1.05, perc: 1.05, bass: 1.05, chords: 0.9, lead: 1, pad: 0.8, sparkle: 1},
		sneaky: {drums: 0.5, perc: 0.55, bass: 0.9, chords: 0.7, lead: 0.9, pad: 0.4, sparkle: 0.6}
	};

	/* ---------- instruments, rendered to samples ---------- */
	const fill = (sec, fn) => { const n = Math.ceil(sec * SR), a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = fn(i / SR, i); for (let i = 0; i < 160; i++) a[n - 1 - i] *= i / 160; return a; };
	const level = (a, peak) => { let p = 0; for (const v of a) p = Math.max(p, Math.abs(v)); if (p) for (let i = 0; i < a.length; i++) a[i] *= peak / p; return a; };
	const onepole = (a, fc, high) => { const k = 1 - Math.exp(-TAU * fc / SR); let y = 0; for (let i = 0; i < a.length; i++) { y += k * (a[i] - y); a[i] = high ? a[i] - y : y; } return a; };
	const ring = (a, fc, q, gain) => { // adds one body resonance
		const w = TAU * fc / SR, r = Math.exp(-w / (2 * q)), b1 = 2 * r * Math.cos(w), b2 = -r * r, g = (1 - r) * gain;
		let y1 = 0, y2 = 0;
		for (let i = 0; i < a.length; i++) { const y = g * a[i] * 2 + b1 * y1 + b2 * y2; y2 = y1; y1 = y; a[i] += y; }
		return a;
	};
	function string(f, sec, bright, keep, pick) { // a plucked string (Karplus-Strong with a fractional delay)
		const p = SR / f, n = Math.floor(p), fr = p - n - 0.5, d = new Float32Array(n + 2), len = Math.ceil(sec * SR), out = new Float32Array(len);
		let lp = 0;
		for (let i = 0; i < n + 1; i++) { lp += bright * ((Math.random() * 2 - 1) - lp); d[i] = lp; }
		const c = Float32Array.from(d), at = Math.max(1, Math.floor(n * pick));
		for (let i = 0; i <= n; i++) d[i] = c[i] - c[(i + at) % (n + 1)];
		let w = 0, prev = 0, ap = 0, apx = 0;
		const size = n + 1, g = fr < 0 ? 0 : (1 - fr) / (1 + fr);
		for (let i = 0; i < len; i++) {
			const x = d[w], avg = keep * (0.5 * x + 0.5 * prev);
			prev = x;
			const y = g * avg + apx - g * ap; apx = avg; ap = y;
			d[w] = y; w = (w + 1) % size; out[i] = x;
		}
		return out;
	}
	const mix = (a, b, late, gain) => { for (let i = late; i < a.length; i++) a[i] += (b[i - late] || 0) * gain; return a; };
	const INST = {
		oud: (f) => { const a = mix(string(f, 1.5, 0.62, 0.996, 0.17), string(f * 1.0028, 1.5, 0.55, 0.9955, 0.21), 90, 0.75); ring(a, 185, 5, 1.6); ring(a, 410, 6, 0.9); return level(onepole(a, 5200), 0.8); },
		pizz: (f) => { const a = string(f, 0.6, 0.3, 0.975, 0.3); ring(a, 290, 4, 1.1); return level(onepole(a, 3000), 0.8); },
		bass: (f) => { const a = string(f, 1.1, 0.16, 0.994, 0.28); for (let i = 0; i < a.length; i++) { const t = i / SR; a[i] = a[i] * 0.9 + 0.75 * Math.sin(TAU * f * t) * Math.exp(-3.2 * t) * Math.min(1, t * 250); } ring(a, 98, 4, 1); return level(onepole(a, 1500), 0.85); },
		marimba: (f) => level(fill(1.1, (t) => Math.sin(TAU * f * t) * Math.exp(-5 * t) + 0.33 * Math.sin(TAU * f * 3.98 * t) * Math.exp(-17 * t) + 0.12 * Math.sin(TAU * f * 9.6 * t) * Math.exp(-45 * t) + 0.18 * (Math.random() * 2 - 1) * Math.exp(-420 * t)), 0.8),
		glock: (f) => level(fill(1.6, (t) => Math.sin(TAU * f * t) * Math.exp(-3.2 * t) + 0.45 * Math.sin(TAU * f * 2.756 * t) * Math.exp(-6.5 * t) + 0.2 * Math.sin(TAU * f * 5.404 * t) * Math.exp(-14 * t)), 0.6),
		reed: (f) => { // a clarinet-like reed: odd harmonics, breath, vibrato that arrives late
			let ph = 0;
			const a = fill(1.9, (t) => {
				ph += TAU * f * (1 - 0.022 * Math.exp(-26 * t) + 0.0065 * Math.min(1, Math.max(0, t - 0.16) * 4) * Math.sin(TAU * 5.4 * t)) / SR;
				const b = 0.62 + 0.38 * Math.min(1, t * 9);
				return Math.sin(ph) + b * (0.5 * Math.sin(3 * ph) + 0.24 * Math.sin(5 * ph) + 0.1 * Math.sin(7 * ph)) + 0.13 * Math.sin(2 * ph) + 0.05 * Math.sin(4 * ph) + 0.05 * (Math.random() * 2 - 1);
			});
			return level(onepole(a, 3400), 0.55);
		},
		pad: (f) => { const p = [0.9965, 1, 1.0038].map((k) => ({k, x: Math.random()})); const a = fill(2.7, (t) => { let y = 0; for (const o of p) { o.x = (o.x + f * o.k / SR) % 1; y += o.x * 2 - 1; } return y * Math.min(1, t * 3.4) * Math.min(1, (2.7 - t) * 2.2); }); return level(onepole(onepole(a, 1300), 1700), 0.5); }
	};
	const noise = () => Math.random() * 2 - 1;
	const HIT = {
		dum: () => { let ph = 0; return level(onepole(fill(0.5, (t) => { ph += TAU * (72 + 82 * Math.exp(-34 * t)) / SR; return Math.sin(ph) * Math.exp(-9.5 * t) + 0.35 * noise() * Math.exp(-160 * t); }), 3800), 0.95); },
		tak: () => level(onepole(fill(0.2, (t) => (0.6 * Math.sin(TAU * 1180 * t) + 0.42 * Math.sin(TAU * 1790 * t) + 0.25 * Math.sin(TAU * 2710 * t)) * Math.exp(-42 * t) + 0.7 * noise() * Math.exp(-95 * t)), 420, true), 0.7),
		ka: () => level(onepole(fill(0.11, (t) => 0.5 * Math.sin(TAU * 930 * t) * Math.exp(-62 * t) + 0.6 * noise() * Math.exp(-120 * t)), 600, true), 0.45),
		riq: () => level(onepole(fill(0.28, (t) => { let y = 0; for (const f of [5230, 6370, 7910, 9340, 11210]) y += Math.sin(TAU * f * t + f); return (y * 0.2 + 0.6 * noise()) * (Math.exp(-23 * t) + 0.35 * Math.exp(-75 * Math.abs(t - 0.035))); }), 4200, true), 0.5),
		shaker: () => level(onepole(fill(0.09, (t) => noise() * Math.sin(Math.PI * Math.min(1, t / 0.085)) ** 2), 5200, true), 0.32),
		clap: () => level(onepole(onepole(fill(0.24, (t) => { let e = 0; for (const d of [0, 0.011, 0.021, 0.03]) if (t >= d) e += Math.exp(-(d === 0.03 ? 26 : 210) * (t - d)); return noise() * e; }), 850, true), 5200), 0.7),
		spoon: () => level(fill(0.18, (t) => Math.sin(TAU * 2350 * t) * Math.exp(-38 * t) + 0.6 * Math.sin(TAU * 3920 * t) * Math.exp(-60 * t) + 0.3 * noise() * Math.exp(-500 * t)), 0.5)
	};
	class Bank {
		constructor(ctx) { this.ctx = ctx; this.kept = new Map(); }
		make(key, fn) {
			let b = this.kept.get(key);
			if (!b) { const a = fn(); b = this.ctx.createBuffer(1, a.length, SR); b.copyToChannel(a, 0); this.kept.set(key, b); }
			return b;
		}
		note(inst, m) { const root = Math.round(m / 3) * 3; return {buffer: this.make(inst + root, () => INST[inst](hz(root))), rate: Math.pow(2, (m - root) / 12)}; }
		hit(name) { return {buffer: this.make(name, HIT[name]), rate: 1}; }
	}

	/* ---------- the band ---------- */
	class Band {
		constructor(ctx, out) {
			this.ctx = ctx; this.bank = new Bank(ctx); this.bus = {}; this.playing = new Set();
			this.room = ctx.createConvolver();
			const len = Math.ceil(1.1 * ctx.sampleRate), ir = ctx.createBuffer(2, len, ctx.sampleRate); // a reverb must match the speaker's own rate
			for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = noise() * Math.exp(-5.2 * i / ctx.sampleRate) * (i < 300 ? i / 300 : 1); onepole(d, 3800); }
			this.room.buffer = ir;
			const wet = ctx.createGain(); wet.gain.value = 0.3; this.room.connect(wet).connect(out);
			const spot = {drums: [0, 0.08], perc: [0.35, 0.2], bass: [0, 0.03], chords: [-0.34, 0.25], lead: [0.08, 0.4], pad: [0, 0.4], sparkle: [0.42, 0.6]};
			for (const [k, [pan, send]] of Object.entries(spot)) {
				const g = ctx.createGain(), p = ctx.createStereoPanner(), s = ctx.createGain();
				g.gain.value = MOODS.play[k]; p.pan.value = pan; s.gain.value = send;
				g.connect(p).connect(out); g.connect(s).connect(this.room); this.bus[k] = g;
			}
		}
		mood(name, t, ramp) { for (const [k, v] of Object.entries(MOODS[name])) this.bus[k].gain.setTargetAtTime(v, t, ramp); }
		play(s, bus, t, vol, hold) {
			const src = this.ctx.createBufferSource(), g = this.ctx.createGain();
			src.buffer = s.buffer; src.playbackRate.value = s.rate; g.gain.value = vol;
			src.connect(g).connect(this.bus[bus]);
			t = Math.max(t, this.ctx.currentTime);
			if (hold) { g.gain.setValueAtTime(vol, t + hold); g.gain.setTargetAtTime(0, t + hold, 0.045); src.start(t); src.stop(t + hold + 0.3); } else src.start(t);
			this.playing.add(src); src.onended = () => { this.playing.delete(src); g.disconnect(); };
		}
		stop() { for (const s of this.playing) { try { s.stop(); } catch (e) { /* not started yet */ } } }
		// one bar of music at time t
		bar(b, t, dance) {
			const s = b.s, at = (i) => t + (i + (i % 2 ? 0.12 : 0)) * S16 + (Math.random() - 0.5) * 0.007, v = (x) => x * (0.9 + Math.random() * 0.18);
			const hit = (n, i, vol, bus) => this.play(this.bank.hit(n), bus || 'drums', at(i), v(vol));
			const D = s.drums + (dance && s.drums ? 1 : 0), fillBar = b.last && D > 1;
			// darbuka: the maqsum groove, busier as the song grows
			if (D) {
				for (const i of [0, 8]) hit('dum', i, 0.8);
				for (const i of [2, 6, 12]) if (!(fillBar && i === 12)) hit('tak', i, 0.5);
				if (D > 1) for (const i of [4, 7, 10, 14]) hit('ka', i, 0.42);
				if (D > 2) { for (const i of [3, 5, 11, 13, 15]) hit('ka', i, 0.26); hit('dum', 7, 0.4); }
				if (fillBar) for (let i = 12; i < 16; i++) { hit('tak', i, 0.3 + 0.1 * (i - 11)); if (D > 2) hit('ka', i + 0.5, 0.3); }
				for (let i = 0; i < 16; i += 2) hit(D > 2 ? 'riq' : 'shaker', i, i % 4 === 2 ? 0.4 : 0.2, 'perc');
				if (D > 1) for (const i of D > 3 ? [4, 12, 14] : [4, 12]) hit('clap', i, D > 2 ? 0.42 : 0.25, 'perc');
			} else { for (const i of [4, 12]) hit('spoon', i, 0.4, 'perc'); for (const i of [2, 6, 10, 14]) hit('shaker', i, 0.35, 'perc'); if (b.last) hit('tak', 2, 0.6); }
			const [root, third, fifth] = CH[b.ch], low = root > 47 ? root - 12 : root;
			const bass = (i, m, d, vol) => this.play(this.bank.note('bass', m), 'bass', at(i), v(vol), d * S16);
			if (!s.drums) { bass(0, low, 2, 0.6); bass(8, low + 7, 2, 0.5); } else {
				bass(0, low, 5, 0.72); bass(6, low + 12, 1.5, 0.42); bass(8, low + 7, 3, 0.62);
				if (D > 1) { bass(12, low, 1.5, 0.5); bass(14, low + (b.last ? 11 : 7), 1.5, 0.46); }
			}
			const comp = s.lead === 'oud' || !s.drums ? 'pizz' : 'oud';
			for (const i of D > 2 ? [2, 5, 6, 10, 13, 14] : [2, 6, 10, 14]) [third, fifth, root > 47 ? root + 12 : root + 24].forEach((m, k) => this.play(this.bank.note(comp, m), 'chords', at(i) + k * 0.011, v(0.2), S16 * 1.7));
			if (s.pad) [root > 47 ? root : root + 12, third, fifth].forEach((m) => this.play(this.bank.note('pad', m), 'pad', t, 0.12, BAR * 0.94));
			const VOL = {marimba: 0.5, oud: 0.5, reed: 0.34, glock: 0.2, pizz: 0.6};
			const lead = s.answer && b.i % 4 > 1 ? s.answer : s.lead;
			for (const n of b.mel) {
				const long = n.d * S16;
				this.play(this.bank.note(lead, n.m), lead === 'glock' ? 'sparkle' : 'lead', at(n.at), v(VOL[lead]), lead === 'reed' ? long * 0.9 : Math.max(long, 0.4));
				if (lead === 'oud' && n.d >= 4) for (let i = 2; i < n.d; i++) this.play(this.bank.note('oud', n.m), 'lead', at(n.at + i), v(0.2), S16); // tremolo on long notes
				if (s.second) this.play(this.bank.note(s.second, n.m + (s.second === 'reed' ? 0 : 12)), s.second === 'glock' ? 'sparkle' : 'lead', at(n.at), v(VOL[s.second] * 0.5), long * 0.9);
			}
		}
	}

	/* ---------- playing it live ---------- */
	const set = {music: 0.8, sfx: 0.9, muted: false};
	// the parts of the band, in the order they join in while he builds something
	const PARTS = ['perc', 'drums', 'bass', 'chords', 'lead', 'pad', 'sparkle'];
	let parts = null, touched = 0;
	const blend = (t, ramp) => { for (const k of PARTS) band.bus[k].gain.setTargetAtTime(parts ? (parts[k] ? MOODS[mood][k] : 0) : MOODS[mood][k], t, ramp); };
	let ctx, master, musicBus, sfxBus, voiceBus, duck, band, timer, next = 0, bar = 0, mood = 'calm', wanted = 'calm', wantPlay = false, log = [];
	function build() {
		const AC = window.AudioContext || window.webkitAudioContext;
		if (!AC) return false;
		ctx = new AC({latencyHint: 'interactive'});
		master = ctx.createDynamicsCompressor(); master.threshold.value = -14; master.ratio.value = 3.5; master.attack.value = 0.006; master.release.value = 0.18;
		const lift = ctx.createGain(); lift.gain.value = 1.35; master.connect(lift).connect(ctx.destination);
		musicBus = ctx.createGain(); duck = ctx.createGain(); sfxBus = ctx.createGain(); voiceBus = ctx.createGain(); voiceBus.connect(ctx.destination); // his echo skips the compressor: that one is for the band and makes speech pump
		duck.connect(musicBus).connect(master); sfxBus.connect(master);
		band = new Band(ctx, duck); band.mood(mood, 0, 0.01); gains(0.01);
		return true;
	}
	function gains(ramp) {
		if (!ctx) return;
		musicBus.gain.setTargetAtTime(set.muted ? 0 : set.music * 0.62, ctx.currentTime, ramp || 0.08);
		for (const b of [sfxBus, voiceBus]) b.gain.setTargetAtTime(set.muted ? 0 : set.sfx, ctx.currentTime, ramp || 0.04);
	}
	function tick() {
		if (!ctx || ctx.state !== 'running') return;
		if (next < ctx.currentTime - 0.2) next = ctx.currentTime + 0.06;
		while (next < ctx.currentTime + 0.35) {
			if ((wanted === 'sneaky') !== (mood === 'sneaky')) bar = 0; // another tune starts on its first bar
			if (wanted !== mood) { mood = wanted; blend(next, 0.35); }
			const list = mood === 'sneaky' ? SBARS : BARS;
			// silent music is not worth the battery
			if (set.music > 0 && !set.muted) band.bar(list[bar % list.length], next, mood === 'dance');
			log.push({t: next, bar}); if (log.length > 6) log.shift();
			bar++; next += BAR;
		}
	}

	/* ---------- noises ---------- */
	const rnd = (a, b) => a + Math.random() * (b - a);
	function tone(f0, f1, dur, vol, o) {
		o = o || {};
		const t = ctx.currentTime + (o.at || 0), s = ctx.createOscillator(), g = ctx.createGain();
		s.type = o.type || 'sine'; s.frequency.setValueAtTime(f0, t); s.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
		g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + (o.soft || 0.006)); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
		s.connect(g).connect(sfxBus); s.start(t); s.stop(t + dur + 0.03); s.onended = () => g.disconnect();
	}
	function hiss(f0, f1, dur, vol, o) {
		o = o || {};
		const t = ctx.currentTime + (o.at || 0), s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
		s.buffer = band.bank.make('white', () => fill(1.5, noise)); f.type = o.type || 'bandpass'; f.Q.value = o.q || 1;
		f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
		g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + (o.soft || 0.004)); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
		s.connect(f).connect(g).connect(sfxBus); s.start(t, Math.random()); s.stop(t + dur + 0.03); s.onended = () => g.disconnect();
	}
	const ding = (inst, m, vol, at) => { const n = band.bank.note(inst, m), s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = n.buffer; s.playbackRate.value = n.rate; g.gain.value = vol; s.connect(g).connect(sfxBus); s.start(ctx.currentTime + (at || 0)); s.onended = () => g.disconnect(); };
	const knock = (name, vol, at, rate) => { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = band.bank.hit(name).buffer; s.playbackRate.value = rate || 1; g.gain.value = vol; s.connect(g).connect(sfxBus); s.start(ctx.currentTime + (at || 0)); s.onended = () => g.disconnect(); };
	const PENTA = [74, 76, 78, 81, 83, 86, 88, 90];
	const crackle = (n, len, lo, hi, vol) => { for (let i = 0; i < n; i++) hiss(rnd(lo, hi), rnd(lo, hi), rnd(0.012, 0.04), vol * rnd(0.4, 1), {at: Math.random() * len, q: 2.5}); };
	const SFX = {
		tap: () => ding('marimba', PENTA[Math.floor(Math.random() * 5)] - 12, 0.4),
		pick: () => { ding('pizz', 74, 0.45); tone(420, 760, 0.09, 0.09); },
		drop: () => tone(520, 240, 0.12, 0.13),
		whoosh: () => hiss(500, 2600, 0.26, 0.16, {soft: 0.09, q: 0.8}),
		bite: ({texture}) => {
			if (texture === 'crunchy') { crackle(12, 0.13, 1400, 5200, 0.5); hiss(900, 500, 0.1, 0.35); }
			else if (texture === 'crisp') { crackle(9, 0.09, 2600, 7000, 0.4); tone(260, 120, 0.06, 0.2); }
			else if (texture === 'juicy') { hiss(1500, 420, 0.15, 0.36, {q: 1.6}); tone(330, 140, 0.11, 0.18); }
			else if (texture === 'sticky') { tone(190, 420, 0.16, 0.18); hiss(700, 1300, 0.12, 0.14, {q: 3}); }
			else { hiss(700, 300, 0.12, 0.3); tone(210, 110, 0.09, 0.2); }
		},
		chew: ({texture, side}) => { if (texture === 'crunchy' || texture === 'crisp') crackle(5, 0.08, side ? 1300 : 1900, 4200, 0.2); else { hiss(side ? 420 : 560, 280, 0.09, 0.15, {q: 1.8}); tone(160, 110, 0.05, 0.05); } },
		swallow: () => { tone(260, 130, 0.09, 0.16); tone(150, 330, 0.09, 0.11, {at: 0.1}); },
		slurp: () => { for (let i = 0; i < 7; i++) hiss(500 + i * 130, 900 + i * 160, 0.09, 0.16, {at: i * 0.085, q: 5}); },
		blow: () => hiss(700, 1100, 0.5, 0.13, {soft: 0.15, q: 0.7}),
		giggle: () => [79, 83, 81, 86, 83].forEach((m, i) => ding('marimba', m, 0.32 - i * 0.03, i * 0.085)),
		sour: () => { tone(900, 420, 0.35, 0.1, {type: 'triangle'}); tone(420, 1100, 0.22, 0.09, {at: 0.42, type: 'triangle'}); },
		shiver: () => { for (let i = 0; i < 9; i++) ding('glock', 90 + (i % 3) * 2, 0.09, i * 0.055); },
		yum: () => [74, 78, 81].forEach((m, i) => ding('marimba', m, 0.4, i * 0.1)),
		wow: () => tone(330, 880, 0.3, 0.13, {type: 'triangle', soft: 0.04}),
		sneeze: () => { tone(300, 620, 0.42, 0.06, {soft: 0.3}); hiss(2400, 500, 0.32, 0.55, {at: 0.46, q: 0.6}); tone(420, 90, 0.2, 0.2, {at: 0.46}); },
		pop: () => tone(320, 900, 0.07, 0.24),
		boing: () => { for (let i = 0; i < 5; i++) tone(180 + i * 25, 380 + i * 25, 0.1, 0.17 * Math.pow(0.7, i), {at: i * 0.09, type: 'triangle'}); },
		squeak: ({side}) => tone(side ? 880 : 1040, side ? 1320 : 1500, 0.08, 0.1, {type: 'triangle'}),
		cloth: () => hiss(1700, 900, 0.18, 0.16, {soft: 0.05, q: 0.7}),
		wipe: () => { hiss(1100, 1700, 0.12, 0.09, {soft: 0.04, q: 2}); if (Math.random() < 0.3) tone(1200, 1600, 0.07, 0.03); },
		clean: () => [81, 86, 90, 93].forEach((m, i) => ding('glock', m, 0.24, i * 0.07)),
		pat: () => { knock('dum', 0.42); knock('dum', 0.34, 0.24, 1.12); },
		step: () => knock('ka', 0.13, 0, 0.7),
		clap: () => knock('clap', 0.6, 0, rnd(0.95, 1.08)),
		bell: ({n}) => ding('glock', [81, 86, 90][n || 0], 0.5),
		roll: () => { for (let i = 0; i < 8; i++) knock('ka', 0.12 + 0.02 * i, i * 0.09, 0.8 + i * 0.05); },
		cup: () => knock('spoon', 0.22, 0, 0.62),
		poof: () => { hiss(900, 250, 0.3, 0.26, {soft: 0.02}); ding('glock', 93, 0.14, 0.08); },
		star: () => [90, 88, 86, 83, 81, 78].forEach((m, i) => ding('glock', m, 0.17, i * 0.055)),
		tweet: () => { for (let i = 0; i < 3; i++) tone(2300 + i * 180, 3100, 0.06, 0.06, {at: i * 0.11}); },
		again: () => { ding('pizz', 69, 0.5); ding('pizz', 66, 0.45, 0.16); },
		win: () => { [[74, 0], [78, 0.1], [81, 0.2], [86, 0.32], [90, 0.44]].forEach(([m, at]) => { ding('marimba', m, 0.45, at); ding('glock', m, 0.16, at); }); knock('riq', 0.4, 0.44); knock('clap', 0.4, 0.44); },
		surprise: () => { knock('dum', 0.6); [69, 74, 78, 81, 86].forEach((m, i) => ding('oud', m, 0.4, 0.05 + i * 0.05)); ding('glock', 93, 0.2, 0.34); },
		whir: (o) => { const p = (o && o.p) || 0; tone(70 + 210 * p, 76 + 230 * p, 0.15, 0.05 + 0.04 * p, {type: 'sawtooth', soft: 0.04}); hiss(500 + 1900 * p, 560 + 2100 * p, 0.15, 0.05 + 0.08 * p, {q: 0.9, soft: 0.04}); },
		chop: () => { knock('ka', 0.34, 0, 0.8); hiss(2400, 1100, 0.06, 0.12); },
		tick: () => knock('ka', 0.3, 0, 1.6),
		roller: () => { knock('dum', 0.16, 0, 1.5); hiss(260, 190, 0.16, 0.12, {q: 1.2, soft: 0.05}); },
		crunch: () => { crackle(16, 0.2, 1500, 6000, 0.45); hiss(1200, 500, 0.14, 0.16); },
		stretch: () => tone(rnd(240, 300), rnd(620, 760), 0.4, 0.06, {type: 'triangle', soft: 0.08}),
		bubble: () => tone(rnd(240, 420), rnd(560, 820), 0.06, 0.05),
		pour: () => { hiss(rnd(500, 800), rnd(900, 1500), 0.2, 0.09, {q: 2.5, soft: 0.05}); tone(rnd(380, 620), rnd(500, 820), 0.09, 0.035); },
		crack: () => { crackle(7, 0.05, 2200, 6000, 0.5); tone(900, 300, 0.05, 0.12); },
		squish: () => { hiss(500, 220, 0.16, 0.26, {q: 1.4, soft: 0.02}); tone(170, 90, 0.14, 0.2); },
		ice: () => { knock('shaker', 0.7); knock('spoon', 0.16, 0, rnd(1.1, 1.5)); },
		perc: ({n}) => { const k = ['spoon', 'tak', 'dum', 'clap', 'riq'][n || 0]; knock(k, 0.75); ding('marimba', PENTA[n || 0], 0.28); }
	};
	const LOUD = {win: 1, surprise: 1, sneeze: 1};
	let hushed = false;

	YF.Audio = {
		BAR, SONG, SFX, MOODS, set,
		unlock() {
			if (!ctx && !build()) return;
			wantPlay = true;
			if (ctx.state !== 'running') ctx.resume();
			if (!timer) { next = ctx.currentTime + 0.08; timer = setInterval(tick, 90); tick(); }
		},
		mood(m) { if (!MOODS[m]) throw Error('Unknown mood ' + m); wanted = m; },
		sfx(name, o) {
			if (!SFX[name]) throw Error('Unknown sound ' + name);
			if (!ctx || ctx.state !== 'running' || set.muted || !set.sfx) return;
			SFX[name](o || {});
			if (LOUD[name] && !hushed) { const t = ctx.currentTime; duck.gain.cancelScheduledValues(t); duck.gain.setTargetAtTime(0.45, t, 0.03); duck.gain.setTargetAtTime(1, t + 0.7, 0.25); }
		},
		volume(o) { Object.assign(set, o); gains(); },
		PARTS,
		// which parts play: a number (the first n), a list of names, or null for the whole band
		layers(p) { parts = p === null ? null : Object.fromEntries(PARTS.map((k, i) => [k, typeof p === 'number' ? i < p : p.includes(k)])); if (ctx) blend(ctx.currentTime, 0.12); },
		// notes that fit what the band is playing right now, low to high
		scale() { const b = log.length ? (mood === 'sneaky' ? SBARS : BARS)[log[Math.max(0, log.length - 2)].bar % (mood === 'sneaky' ? SBARS : BARS).length] : BARS[0], own = new Set(CH[b.ch].map((m) => m % 12)); if (mood !== 'sneaky' && b.s.name !== 'C') for (const m of [2, 4, 6, 9, 11]) if (![...own].some((q) => Math.abs(q - m) === 1 || Math.abs(q - m) === 11)) own.add(m); return Array.from({length: 27}, (_, i) => 67 + i).filter((m) => own.has(m % 12)); },
		// a finger on something: x 0..1 is low to high. Always in tune, always on the grid
		touch(x, inst, vol) {
			if (!ctx || ctx.state !== 'running' || set.muted || !set.sfx) return false; const now = ctx.currentTime; if (now < touched) return false;
			const from = log.length ? log[0].t : now, q = from + Math.ceil((now - from) / S16) * S16, l = this.scale(); touched = q + S16 * 0.6;
			ding(inst || 'marimba', l[Math.round(clamp(x, 0, 1) * (l.length - 1))], vol || 0.34, q - now); return true;
		},
		hush(on) { if (ctx) { duck.gain.cancelScheduledValues(ctx.currentTime); duck.gain.setTargetAtTime(on ? 0 : 1, ctx.currentTime, 0.08); } hushed = !!on; },
		/* the microphone: heard(block) gets the sound as it comes in. Resolves to a function that switches it off */
		async mic(heard) { // the plain microphone: the browser's own cleaning swallowed first words, and he never listens while he talks. voice.js evens it out
			if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw Object.assign(Error('no microphone here'), {name: 'NotFoundError'});
			this.unlock(); const stream = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1}, video: false});
			if (!ctx) { stream.getTracks().forEach((t) => t.stop()); throw Error('closed'); }
			await ctx.resume(); const src = ctx.createMediaStreamSource(stream), low = ctx.createBiquadFilter(), node = ctx.createScriptProcessor(4096, 1, 1), nil = ctx.createGain(); low.type = 'highpass'; low.frequency.value = 90; nil.gain.value = 0; // an old kind of node on purpose: worklets cannot load when the game is opened as a file. The long buffer keeps words whole when a picture takes long to draw
			node.onaudioprocess = (e) => heard(e.inputBuffer.getChannelData(0), ctx.sampleRate); src.connect(low).connect(node).connect(nil).connect(ctx.destination);
			return () => { node.onaudioprocess = null; src.disconnect(); low.disconnect(); node.disconnect(); nil.disconnect(); stream.getTracks().forEach((t) => t.stop()); };
		},
		say(samples, sr) { // plays a voice once and wipes it; tells how far it is, for his lips
			const b = ctx.createBuffer(1, samples.length, sr), s = ctx.createBufferSource(); b.copyToChannel(samples, 0); s.buffer = b; s.connect(voiceBus); const t = ctx.currentTime + 0.03, wipe = () => b.getChannelData(0).fill(0); let over = false; s.onended = () => { over = true; wipe(); }; s.start(t);
			return {at: () => ctx.currentTime - (ctx.outputLatency || 0) - t, get over() { return over; }, stop() { try { s.stop(); } catch (e) { /* already quiet */ } wipe(); }};
		},
		beat() {
			if (!ctx || !log.length) return null;
			const t = ctx.currentTime - (ctx.outputLatency || 0);
			for (let i = log.length - 1; i >= 0; i--) if (log[i].t <= t) return {bar: log[i].bar, pos: clamp((t - log[i].t) / BAR, 0, 1)};
			return null;
		},
		pause() { if (ctx && ctx.state === 'running') ctx.suspend(); },
		resume() { if (ctx && wantPlay) ctx.resume(); },
		dispose() { clearInterval(timer); timer = null; wantPlay = false; if (ctx) ctx.close(); ctx = band = null; log = []; },
		// tools only: renders the song without a speaker, so it can be measured or saved
		async render(m, bars, from) {
			const o = new OfflineAudioContext(2, Math.ceil(((bars || BARS.length) * BAR + 1.5) * SR), SR), c = o.createDynamicsCompressor(), g = o.createGain();
			c.threshold.value = -14; c.ratio.value = 3.5; g.gain.value = 0.62 * 0.8; g.connect(c).connect(o.destination);
			const b = new Band(o, g), list = m === 'sneaky' ? SBARS : BARS;
			b.mood(m, 0, 0.001);
			for (let i = 0; i < (bars || list.length); i++) b.bar(list[((from || 0) + i) % list.length], 0.05 + i * BAR, m === 'dance');
			return o.startRendering();
		}
	};
})();
