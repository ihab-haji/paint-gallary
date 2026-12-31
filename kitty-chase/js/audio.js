/* Kitty Chase audio: live-synthesized music and sfx (Web Audio). No voice: the user wants music and sounds only.
   Everything is a safe no-op until KC.Audio.unlock() runs inside a user gesture. */
window.KC = window.KC || {};
(function () {
	'use strict';
	const KC = window.KC;

	const AC = window.AudioContext || window.webkitAudioContext;
	const MAX_VOICES = 18;
	const vol = {music: 0.8, sfx: 0.9};
	let g = null; // the live graph
	let wanted = null; // cue asked for (kept until unlock)
	let paused = false;
	let intensity = 0;
	let ambienceOn = false;

	const clamp01 = (v) => Math.min(1, Math.max(0, Number(v) || 0));
	const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

	/* ---------- graph: music -> duck -> master, sfx -> master, then compressor and a soft ceiling ---------- */
	function makeGraph(ac) {
		const master = ac.createGain();
		const comp = ac.createDynamicsCompressor();
		comp.threshold.value = -16;
		comp.knee.value = 8;
		comp.ratio.value = 6;
		comp.attack.value = 0.004;
		comp.release.value = 0.2;
		const clip = ac.createWaveShaper(); // linear to 0.7, then bends toward 0.95: peaks can never reach 0 dBFS
		const curve = new Float32Array(2049);
		for (let i = 0; i < curve.length; i++) {
			const x = i / 1024 - 1;
			const m = Math.abs(x);
			curve[i] = Math.sign(x) * (m < 0.7 ? m : 0.7 + 0.25 * Math.tanh((m - 0.7) / 0.25));
		}
		clip.curve = curve;
		master.connect(comp).connect(clip).connect(ac.destination);
		const music = ac.createGain();
		const duck = ac.createGain();
		const sfx = ac.createGain();
		music.gain.value = vol.music * 0.42;
		sfx.gain.value = vol.sfx * 1.1;
		music.connect(duck).connect(master);
		sfx.connect(master);
		const noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
		const d = noise.getChannelData(0);
		for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
		return {ac, music, duck, sfx, noise, voices: []};
	}

	/* ---------- primitives. A "bag" is one sound: its own gain, freed when its last source ends ---------- */
	function bag(out, volume = 1, pan = 0) {
		const ac = g.ac;
		const gain = ac.createGain();
		gain.gain.value = volume;
		const b = {in: gain, gain, live: 0, srcs: new Set(), extra: [], done: null};
		if (pan && ac.createStereoPanner) {
			const p = ac.createStereoPanner();
			p.pan.value = pan;
			gain.connect(p).connect(out);
			b.extra.push(p);
		} else gain.connect(out);
		return b;
	}

	function track(b, src, nodes, t, end) {
		b.live++;
		b.srcs.add(src);
		src.onended = () => {
			src.disconnect();
			nodes.forEach((n) => n.disconnect());
			b.srcs.delete(src);
			if (--b.live === 0) {
				b.gain.disconnect();
				b.extra.forEach((n) => n.disconnect());
				if (b.done) b.done();
			}
		};
		src.start(t);
		src.stop(end);
	}

	function env(t, dur, a, peak) {
		const e = g.ac.createGain();
		e.gain.setValueAtTime(0, t);
		e.gain.linearRampToValueAtTime(peak, t + a);
		e.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak * 0.001), t + dur);
		return e;
	}

	// pitched voice: f -> f1 glide, optional lowpass (lp -> lp1) and vibrato [rate, depth in Hz]
	function tone(b, t, {f, f1, glide, dur = 0.2, a = 0.005, peak = 0.3, type = 'sine', lp, lp1, vib}) {
		const ac = g.ac;
		const o = ac.createOscillator();
		o.type = type;
		o.frequency.setValueAtTime(f, t);
		if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + (glide || dur));
		const e = env(t, dur, a, peak);
		const nodes = [e];
		let head = o;
		if (lp) {
			const fl = ac.createBiquadFilter();
			fl.frequency.setValueAtTime(lp, t);
			if (lp1) fl.frequency.exponentialRampToValueAtTime(lp1, t + dur);
			head.connect(fl);
			head = fl;
			nodes.push(fl);
		}
		head.connect(e).connect(b.in);
		if (vib) {
			const lfo = ac.createOscillator();
			const depth = ac.createGain();
			lfo.frequency.value = vib[0];
			depth.gain.value = vib[1];
			lfo.connect(depth).connect(o.frequency);
			track(b, lfo, [depth], t, t + dur + 0.02);
		}
		track(b, o, nodes, t, t + dur + 0.02);
	}

	function noise(b, t, {dur = 0.2, a = 0.004, peak = 0.3, type = 'bandpass', f = 1000, f1, q = 1}) {
		const ac = g.ac;
		const src = ac.createBufferSource();
		src.buffer = g.noise;
		src.loop = true;
		const fl = ac.createBiquadFilter();
		fl.type = type;
		fl.Q.value = q;
		fl.frequency.setValueAtTime(f, t);
		if (f1) fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
		const e = env(t, dur, a, peak);
		src.connect(fl).connect(e).connect(b.in);
		track(b, src, [fl, e], t, t + dur + 0.02);
	}

	/* ---------- instruments ---------- */
	const marimba = (b, t, m, peak = 0.3, dur = 0.45) => {
		tone(b, t, {f: mtof(m), dur, peak});
		tone(b, t, {f: mtof(m) * 3.93, dur: dur * 0.2, peak: peak * 0.22});
	};
	const steel = (b, t, m, peak = 0.22, dur = 0.55) => {
		const f = mtof(m);
		tone(b, t, {f: f * 1.012, f1: f, glide: 0.05, dur, peak});
		tone(b, t, {f: f * 2.003, dur: dur * 0.6, peak: peak * 0.45});
		tone(b, t, {f: f * 3.01, dur: dur * 0.25, peak: peak * 0.16});
	};
	const bell = (b, t, m, peak = 0.18, dur = 0.6) => {
		tone(b, t, {f: mtof(m), dur, peak});
		tone(b, t, {f: mtof(m) * 2.76, dur: dur * 0.35, peak: peak * 0.2});
	};
	const whistle = (b, t, m, peak, dur) => tone(b, t, {f: mtof(m) * 0.97, f1: mtof(m), glide: 0.06, dur, a: 0.03, peak, vib: [5.5, mtof(m) * 0.008]});
	const bass = (b, t, m, dur, peak = 0.34) => {
		tone(b, t, {f: mtof(m), dur, a: 0.012, peak});
		tone(b, t, {f: mtof(m), dur: dur * 0.7, a: 0.012, peak: peak * 0.3, type: 'triangle', lp: 900});
	};
	const kick = (b, t, peak = 0.55) => tone(b, t, {f: 130, f1: 46, glide: 0.11, dur: 0.22, peak});
	const clap = (b, t, peak = 0.2) => [0, 0.012, 0.024].forEach((d, i) => noise(b, t + d, {dur: i === 2 ? 0.12 : 0.02, f: 1500, q: 0.9, peak}));
	const shaker = (b, t, peak = 0.07) => noise(b, t, {dur: 0.06, a: 0.012, type: 'highpass', f: 6500, peak});
	const wood = (b, t, peak = 0.1) => tone(b, t, {f: 820, f1: 760, dur: 0.07, peak});

	/* ---------- sound effects ---------- */
	const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
	let streak = 0;
	let lastCoin = -9;
	function nextStreak(t) {
		streak = t - lastCoin < 0.7 ? Math.min(streak + 1, PENTA.length - 1) : 0;
		lastCoin = t;
		return streak;
	}
	const arp = (b, t, notes, step, inst, peak, dur) => notes.forEach((m, i) => inst(b, t + i * step, m, peak, dur));

	const SFX = {
		bell: (b, t) => [0, 0.13].forEach((d) => [88, 95, 100].forEach((m, i) => bell(b, t + d, m, 0.13 - i * 0.03, 0.8))),
		quest: (b, t) => arp(b, t, [79, 83, 86, 91], 0.055, bell, 0.13, 0.45),
		heart: (b, t) => arp(b, t, [72, 79, 84], 0.09, marimba, 0.2, 0.4),
		thud(b, t) {
			tone(b, t, {f: 110, f1: 42, dur: 0.32, peak: 0.5});
			noise(b, t, {dur: 0.2, type: 'lowpass', f: 600, f1: 150, peak: 0.35});
		},
		rumble(b, t) {
			noise(b, t, {dur: 1.3, a: 0.4, type: 'lowpass', f: 160, f1: 320, peak: 0.5});
			[0.1, 0.42, 0.72, 1].forEach((d) => tone(b, t + d, {f: 95, f1: 55, dur: 0.16, peak: 0.26}));
		},
		wave(b, t) {
			noise(b, t, {dur: 1.7, a: 0.8, type: 'lowpass', f: 400, f1: 2600, peak: 0.36});
			noise(b, t + 0.8, {dur: 1.2, a: 0.1, f: 3200, f1: 900, q: 0.7, peak: 0.16});
		},
		wind: (b, t) => noise(b, t, {dur: 0.8, a: 0.3, f: 500, f1: 1500, q: 4, peak: 0.42}),
		spring(b, t) {
			tone(b, t, {f: 170, f1: 900, dur: 0.42, a: 0.01, peak: 0.26, type: 'triangle', vib: [24, 45]});
		},
		portal(b, t) {
			arp(b, t, [67, 72, 76, 79, 84, 88], 0.05, bell, 0.1, 0.6);
			noise(b, t, {dur: 0.8, a: 0.4, f: 600, f1: 4200, q: 1.5, peak: 0.16});
		},
		rescue(b, t) {
			tone(b, t, {f: 280, f1: 900, dur: 0.4, a: 0.03, peak: 0.24});
			arp(b, t + 0.2, [79, 84, 88], 0.07, bell, 0.1, 0.35);
		},
		shrink: (b, t) => tone(b, t, {f: 420, f1: 1500, dur: 0.45, a: 0.02, peak: 0.2, vib: [13, 60]}),
		grow(b, t) {
			tone(b, t, {f: 320, f1: 90, dur: 0.55, a: 0.03, peak: 0.34, type: 'triangle', vib: [9, 14]});
			tone(b, t + 0.5, {f: 100, f1: 50, dur: 0.25, peak: 0.4});
		},
		// the market's own noises
		gong(b, t) { [98, 147, 233, 311, 466].forEach((f, i) => tone(b, t, {f, f1: f * 0.985, dur: 2.2 - i * 0.3, a: 0.01, peak: 0.24 - i * 0.035, vib: [5 + i, f * 0.006]})); noise(b, t, {dur: 0.3, f: 1800, q: 0.7, peak: 0.12}); },
		slip(b, t) { tone(b, t, {f: 700, f1: 1900, dur: 0.24, a: 0.01, peak: 0.18}); tone(b, t + 0.26, {f: 1500, f1: 260, dur: 0.3, peak: 0.16, type: 'triangle'}); },
		crunch(b, t) { [0, 0.05, 0.11].forEach((d, i) => noise(b, t + d, {dur: 0.12, f: 1300 - i * 300, q: 0.9, peak: 0.3})); tone(b, t, {f: 160, f1: 60, dur: 0.18, peak: 0.34}); [0.12, 0.2, 0.27].forEach((d, i) => tone(b, t + d, {f: 300 + i * 90, f1: 180, dur: 0.07, peak: 0.12})); },
		creak: (b, t) => tone(b, t, {f: 190, f1: 330, dur: 0.5, a: 0.08, peak: 0.12, type: 'sawtooth', lp: 900, vib: [27, 26]}),
		splat(b, t) { noise(b, t, {dur: 0.14, type: 'lowpass', f: 1400, f1: 300, peak: 0.3}); tone(b, t, {f: 240, f1: 90, dur: 0.12, peak: 0.2}); },
		quack: (b, t) => [0, 0.17, 0.32].forEach((d, i) => tone(b, t + d, {f: 430 - i * 25, f1: 300, dur: 0.12, a: 0.01, peak: 0.15, type: 'sawtooth', lp: 1700, lp1: 900})),
		chicken: (b, t) => [0, 0.12, 0.24, 0.42].forEach((d, i) => tone(b, t + d, {f: i === 3 ? 620 : 480, f1: i === 3 ? 980 : 420, dur: i === 3 ? 0.34 : 0.08, a: 0.01, peak: 0.13, type: 'sawtooth', lp: 1900, vib: i === 3 ? [16, 30] : undefined})),
		deflate(b, t) { tone(b, t, {f: 420, f1: 110, dur: 1.1, a: 0.02, peak: 0.12, type: 'sawtooth', lp: 1100, lp1: 500, vib: [31, 40]}); noise(b, t, {dur: 1.1, a: 0.03, f: 2600, f1: 900, q: 1.2, peak: 0.16}); },
		inhale: (b, t) => noise(b, t, {dur: 1, a: 0.85, f: 500, f1: 1900, q: 2.2, peak: 0.3}),
		sneeze(b, t) { noise(b, t, {dur: 0.5, a: 0.01, f: 2400, f1: 500, q: 0.6, peak: 0.4}); tone(b, t, {f: 620, f1: 240, dur: 0.4, peak: 0.2, type: 'triangle'}); tone(b, t, {f: 120, f1: 50, dur: 0.4, peak: 0.35}); },
		// the creatures: playful, never frightening
		monkey: (b, t) => [0, 0.13, 0.26, 0.36, 0.46].forEach((d, i) => tone(b, t + d, {f: 520 + i * 60, f1: 860 + i * 70, dur: 0.1, a: 0.015, peak: 0.13, type: 'sawtooth', lp: 1500, lp1: 2600})),
		robot: (b, t) => [0, 7, 3, 12, 10].forEach((n, i) => tone(b, t + i * 0.095, {f: mtof(67 + n), dur: 0.085, peak: 0.1, type: 'square', lp: 2200, lp1: 1400})),
		roar(b, t) {
			tone(b, t, {f: 150, f1: 260, glide: 0.25, dur: 0.85, a: 0.12, peak: 0.24, type: 'sawtooth', lp: 500, lp1: 1100, vib: [19, 14]});
			noise(b, t + 0.05, {dur: 0.7, a: 0.2, type: 'lowpass', f: 700, f1: 300, peak: 0.16});
		},
		bird: (b, t) => [0, 0.16, 0.3].forEach((d, i) => tone(b, t + d, {f: 1900 + i * 240, f1: 2700 - i * 150, dur: 0.11, a: 0.02, peak: 0.07})),
		drip: (b, t) => tone(b, t, {f: 900, f1: 1700, dur: 0.09, peak: 0.13}),
		coin(b, t) {
			const m = 83 + PENTA[nextStreak(t)];
			tone(b, t, {f: mtof(m), dur: 0.09, peak: 0.16, type: 'triangle'});
			bell(b, t + 0.045, m + 5, 0.17, 0.28);
		},
		coinStreak(b, t, o) {
			const n = Math.min(PENTA.length - 1, o.n ?? o.streak ?? streak);
			arp(b, t, [0, 4, 7, 12].map((x) => 79 + PENTA[n] / 2 + x), 0.05, bell, 0.11, 0.3);
		},
		jump(b, t) {
			tone(b, t, {f: 260, f1: 620, dur: 0.22, a: 0.015, peak: 0.22, type: 'triangle'});
			noise(b, t, {dur: 0.2, a: 0.03, f: 700, f1: 2600, peak: 0.12});
		},
		land(b, t) {
			tone(b, t, {f: 150, f1: 60, dur: 0.14, peak: 0.4});
			noise(b, t, {dur: 0.09, type: 'lowpass', f: 900, peak: 0.25});
		},
		slide(b, t) {
			noise(b, t, {dur: 0.55, a: 0.05, f: 2400, f1: 500, q: 1.2, peak: 0.28});
			tone(b, t, {f: 320, f1: 140, dur: 0.3, peak: 0.08, type: 'triangle'});
		},
		lane: (b, t) => noise(b, t, {dur: 0.13, a: 0.04, f: 900, f1: 2400, q: 1.4, peak: 0.34}),
		stumble(b, t) {
			[0, 0.11, 0.2].forEach((d, i) => tone(b, t + d, {f: 210 - i * 35, f1: 90, dur: 0.12, peak: 0.3, type: 'triangle'}));
			tone(b, t + 0.05, {f: 420, f1: 300, dur: 0.4, peak: 0.1, vib: [14, 40]}); // cartoon boing
		},
		crash(b, t) {
			// a soft cartoon bonk, a wobble and twinkles: clearly "oops", never frightening
			tone(b, t, {f: 190, f1: 55, dur: 0.3, peak: 0.45});
			noise(b, t, {dur: 0.25, type: 'lowpass', f: 1800, f1: 300, peak: 0.3});
			tone(b, t + 0.12, {f: 500, f1: 180, dur: 0.6, peak: 0.16, type: 'triangle', vib: [11, 45]});
			arp(b, t + 0.35, [91, 88, 84, 88], 0.11, bell, 0.07, 0.3);
		},
		powerup(b, t) {
			arp(b, t, [72, 76, 79, 84, 88], 0.06, steel, 0.17, 0.4);
			noise(b, t, {dur: 0.5, a: 0.3, type: 'highpass', f: 3000, f1: 9000, peak: 0.07});
		},
		powerEnd: (b, t) => arp(b, t, [81, 76, 72], 0.1, marimba, 0.18, 0.3),
		magnet(b, t) {
			tone(b, t, {f: 200, f1: 800, dur: 0.5, a: 0.04, peak: 0.16, type: 'triangle', vib: [18, 60]});
			arp(b, t + 0.25, [76, 83, 88], 0.07, bell, 0.12, 0.4);
		},
		shield(b, t) {
			[60, 67, 72, 76].forEach((m, i) => tone(b, t + i * 0.03, {f: mtof(m), f1: mtof(m + 12), glide: 0.35, dur: 0.7, a: 0.08, peak: 0.1}));
			noise(b, t, {dur: 0.6, a: 0.25, f: 2000, f1: 5000, q: 3, peak: 0.1});
		},
		shieldPop(b, t) {
			tone(b, t, {f: 900, f1: 180, dur: 0.12, peak: 0.3});
			noise(b, t, {dur: 0.09, f: 2500, q: 0.8, peak: 0.3});
			arp(b, t + 0.08, [88, 93, 96], 0.05, bell, 0.08, 0.35);
		},
		balloon(b, t) {
			[0, 0.09, 0.18].forEach((d, i) => tone(b, t + d, {f: 300 + i * 90, f1: 620 + i * 160, dur: 0.14, a: 0.02, peak: 0.22}));
			whistle(b, t + 0.3, 84, 0.12, 0.45);
		},
		boost(b, t) {
			noise(b, t, {dur: 0.9, a: 0.25, f: 300, f1: 3500, q: 0.8, peak: 0.35});
			tone(b, t, {f: 110, f1: 440, dur: 0.7, a: 0.2, peak: 0.14, type: 'sawtooth', lp: 500, lp1: 2500});
			arp(b, t + 0.35, [72, 79, 84], 0.08, steel, 0.14, 0.45);
		},
		superJump(b, t) {
			tone(b, t, {f: 200, f1: 1100, dur: 0.4, a: 0.02, peak: 0.24, vib: [16, 30]});
			arp(b, t + 0.15, [79, 84, 91], 0.07, bell, 0.11, 0.35);
		},
		nearmiss(b, t) {
			noise(b, t, {dur: 0.3, a: 0.12, f: 3000, f1: 800, q: 1.5, peak: 0.22});
			bell(b, t + 0.1, 93, 0.08, 0.3);
		},
		milestone: (b, t) => [[72, 76], [76, 79], [79, 84], [84, 88]].forEach((c, i) => c.forEach((m) => steel(b, t + i * 0.13, m, 0.13, i === 3 ? 0.9 : 0.3))),
		cat(b, t) {
			// meow: a voiced glide through a moving formant
			const o = {dur: 0.55, a: 0.07, vib: [6, 12], type: 'sawtooth'};
			tone(b, t, {...o, f: 520, f1: 780, glide: 0.18, peak: 0.12, lp: 900, lp1: 2600});
			tone(b, t + 0.18, {...o, dur: 0.4, f: 780, f1: 500, peak: 0.1, lp: 2600, lp1: 800});
			tone(b, t, {f: 620, f1: 560, dur: 0.55, a: 0.08, peak: 0.12});
		},
		click: (b, t) => tone(b, t, {f: 700, f1: 1050, dur: 0.07, peak: 0.4, type: 'triangle'}),
		back: (b, t) => tone(b, t, {f: 650, f1: 380, dur: 0.11, peak: 0.38, type: 'triangle'}),
		select: (b, t) => arp(b, t, [76, 83], 0.07, marimba, 0.24, 0.35),
		reward(b, t) {
			arp(b, t, [72, 76, 79, 84, 79, 84, 88], 0.085, steel, 0.15, 0.5);
			noise(b, t + 0.4, {dur: 0.8, a: 0.15, type: 'highpass', f: 7000, peak: 0.06});
		},
		achievement(b, t) {
			arp(b, t, [67, 72, 76], 0.12, steel, 0.17, 0.35);
			[72, 76, 79, 84].forEach((m) => steel(b, t + 0.4, m, 0.11, 1));
		},
		record(b, t) {
			[[0, 79], [0.14, 79], [0.28, 79], [0.42, 84], [0.7, 83], [0.84, 84]].forEach(([d, m]) => {
				steel(b, t + d, m, 0.18, 0.4);
				whistle(b, t + d, m, 0.07, 0.2);
			});
			[72, 76, 79, 88].forEach((m) => steel(b, t + 1.05, m, 0.11, 1.2));
			clap(b, t + 0.42);
			clap(b, t + 1.05);
		},
		countdown: (b, t) => marimba(b, t, 72, 0.4, 0.35),
		go(b, t) {
			[72, 76, 79, 84].forEach((m) => steel(b, t, m, 0.14, 0.8));
			noise(b, t, {dur: 0.4, a: 0.1, f: 800, f1: 4000, peak: 0.12});
		},
		whoosh: (b, t) => noise(b, t, {dur: 0.55, a: 0.25, f: 350, f1: 2800, q: 1, peak: 0.3}),
		vehicle(b, t) {
			noise(b, t, {dur: 1.3, a: 0.7, type: 'lowpass', f: 1400, f1: 250, peak: 0.3});
			tone(b, t, {f: 98, f1: 74, dur: 1.3, a: 0.6, peak: 0.16, type: 'sawtooth', lp: 400, vib: [9, 3]});
		},
		seagull(b, t) {
			[0, 0.3, 0.55].forEach((d, i) => tone(b, t + d, {f: 1500 - i * 80, f1: 950, dur: 0.24, a: 0.05, peak: 0.07 - i * 0.012, type: 'sawtooth', lp: 2600, vib: [22, 50]}));
		}
	};
	const lastPlayed = {};

	function playSfx(name, o) {
		const fn = SFX[name];
		if (!fn) return;
		const t = g.ac.currentTime + 0.005;
		// the same sound twice in one frame only gets louder, so drop the copy
		if (t - (lastPlayed[name] ?? -9) < 0.03) return;
		lastPlayed[name] = t;
		while (g.voices.length >= MAX_VOICES) kill(g.voices.shift());
		const b = bag(g.sfx, o.volume ?? 1, o.pan ?? 0);
		const list = g.voices;
		b.done = () => {
			const i = list.indexOf(b);
			if (i >= 0) list.splice(i, 1);
		};
		list.push(b);
		fn(b, t, o);
	}

	function kill(b) {
		const t = g.ac.currentTime;
		b.gain.gain.setTargetAtTime(0, t, 0.01);
		b.srcs.forEach((s) => s.stop(t + 0.05));
	}

	/* ---------- the world he runs in: it colours the music (key, instruments) and the air (waves, leaves, a cave) ---------- */
	let realm = 'harbor';
	const AIR = {harbor: 550, jungle: 1500, cave: 210};
	const KEY_OF = {harbor: 0, jungle: -2, cave: 3};
	const inKey = {};
	function world(id) {
		realm = AIR[id] ? id : 'harbor';
		if (amb) amb.lp.frequency.setTargetAtTime(AIR[realm], g.ac.currentTime, 0.6);
	}
	function bars(name) {
		const k = name === 'run' ? KEY_OF[realm] : 0;
		if (!k) return SONGS[name].bars;
		return (inKey[realm] = inKey[realm] || SONGS[name].bars.map((b) => ({...b, mel: b.mel.map((n) => ({...n, m: n.m + k})), chord: b.chord.map((m) => m + k)})));
	}

	/* ---------- harbour ambience: slow waves and the odd gull ---------- */
	let amb = null;
	function ambience(on) {
		ambienceOn = on;
		if (!g) return;
		const ac = g.ac;
		if (on && !amb && !paused) {
			const src = ac.createBufferSource();
			src.buffer = g.noise;
			src.loop = true;
			const lp = ac.createBiquadFilter();
			lp.frequency.value = AIR[realm];
			const gain = ac.createGain();
			gain.gain.value = 0;
			gain.gain.setTargetAtTime(0.07, ac.currentTime, 0.8);
			const lfo = ac.createOscillator();
			const depth = ac.createGain();
			lfo.frequency.value = 0.13;
			depth.gain.value = 0.045;
			lfo.connect(depth).connect(gain.gain);
			src.connect(lp).connect(gain).connect(g.sfx);
			src.start();
			lfo.start();
			const me = {src, lp, lfo, gain, nodes: [src, lp, gain, lfo, depth], timer: 0};
			const gull = () => {
				me.timer = setTimeout(() => {
					playSfx({jungle: 'bird', cave: 'drip'}[realm] || 'seagull', {volume: 0.6, pan: Math.random() * 1.4 - 0.7});
					gull();
				}, 5000 + Math.random() * 9000);
			};
			gull();
			amb = me;
		} else if ((!on || paused) && amb) {
			const me = amb;
			amb = null;
			clearTimeout(me.timer);
			const t = ac.currentTime;
			me.gain.gain.setTargetAtTime(0, t, 0.15);
			me.src.onended = () => me.nodes.forEach((n) => n.disconnect());
			me.src.stop(t + 0.8);
			me.lfo.stop(t + 0.8);
		}
	}

	/* ---------- music. A bar is 8 eighth notes: a note, "-" holds, "." rests ---------- */
	const NOTE = {c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11};
	const CHORDS = {C: [48, 60, 64, 67], G: [43, 59, 62, 67], Am: [45, 60, 64, 69], F: [41, 60, 65, 69], Em: [40, 59, 64, 67]};
	function parse(bar) {
		const out = [];
		bar.split(' ').forEach((tok, i) => {
			if (tok === '-') {
				if (out.length) out[out.length - 1].len++;
			} else if (tok !== '.') out.push({at: i * 2, m: 12 * (Number(tok.slice(-1)) + 1) + NOTE[tok[0]], len: 1});
		});
		return out;
	}
	const song = (bpm, bars) => ({bpm, bars: bars.map(([chord, mel]) => ({chord: CHORDS[chord], mel: parse(mel)}))});

	const SONGS = {
		menu: song(100, [
			['C', 'e5 - . g5 - . a5 g5'], ['F', 'a5 - - . f5 - . .'], ['Am', 'c5 - . e5 - . g5 e5'], ['G', 'd5 - - - . . . .'],
			['C', 'e5 - . g5 - . c6 -'], ['F', 'a5 - g5 f5 - . . .'], ['G', 'd5 . e5 . g5 - d5 -'], ['C', 'c5 - - - . . . .']
		]),
		run: song(128, [
			['C', 'e5 g5 . a5 g5 . e5 .'], ['G', 'd5 . g5 . b4 d5 - .'], ['Am', 'c5 e5 . a5 g5 . e5 .'], ['F', 'f5 e5 d5 c5 d5 - - .'],
			['C', 'e5 g5 . a5 g5 . c6 .'], ['G', 'b5 . g5 . d5 g5 - .'], ['F', 'a5 g5 f5 . e5 f5 a5 .'], ['G', 'g5 - - . g5 a5 b5 .'],
			['F', 'c6 - a5 . c6 a5 f5 .'], ['G', 'b5 - g5 . b5 g5 d5 .'], ['Em', 'g5 . e5 g5 b5 - g5 .'], ['Am', 'a5 - - . e5 . a5 .'],
			['F', 'c6 . c6 a5 . f5 a5 .'], ['G', 'd6 . d6 b5 . g5 b5 .'], ['C', 'c6 - g5 . e5 g5 c6 .'], ['G', 'd6 - b5 - g5 . . .']
		]),
		over: song(82, [['C', 'e5 . . . g5 - . .'], ['F', 'a5 - . . c6 - . .'], ['C', 'g5 . . . e5 - . .'], ['G', 'd5 - - - . . . .']])
	};

	// one 16th-note step of a cue
	const PLAY = {
		menu(b, t, s, bar, sx) {
			bar.mel.filter((n) => n.at === s).forEach((n) => marimba(b, t, n.m, 0.26, 0.25 + n.len * sx * 2));
			const [root, ...c] = bar.chord;
			if (s === 0 || s === 8) bass(b, t, s ? root + 7 : root, sx * 6, 0.26);
			if (s === 4 || s === 12 || s === 14) c.forEach((m, i) => marimba(b, t + i * 0.012, m, 0.07, 0.3));
			if (s % 2 === 0) shaker(b, t, s % 4 === 2 ? 0.045 : 0.02);
			if (s === 12) wood(b, t, 0.07);
		},
		run(b, t, s, bar, sx, x, n) {
			bar.mel.filter((v) => v.at === s).forEach((v) => {
				const dur = 0.12 + v.len * sx * 2;
				steel(b, t, v.m, 0.19, dur + 0.15);
				if (n >= 8) whistle(b, t, v.m, 0.055, dur); // the B half is whistled
				if (x > 0.65) marimba(b, t, v.m + 12, 0.07, 0.2);
			});
			const [root, ...c] = bar.chord;
			const riff = {0: 0, 3: 0, 6: 7, 8: 12, 11: 7, 14: 7};
			if (s in riff) bass(b, t, root + riff[s], sx * 2.4);
			if (s % 4 === 2) c.forEach((m) => marimba(b, t, m, 0.075, 0.16));
			if (s % 8 === 0 || (x > 0.35 && s % 4 === 0)) kick(b, t, 0.42);
			if (s === 4 || s === 12) clap(b, t, 0.16);
			if (s % 2 === 0) shaker(b, t, s % 4 === 2 ? 0.09 : 0.045);
			else if (x > 0.2) shaker(b, t, 0.05 * x);
			if (s === 7 || s === 10) wood(b, t, 0.08);
			if (x > 0.8 && s % 2 === 1) marimba(b, t, c[(s >> 1) % 3] + 12, 0.05, 0.14);
		},
		// the jungle: the tune on wood, over tumbling log drums
		jungle(b, t, s, bar, sx, x) {
			bar.mel.filter((v) => v.at === s).forEach((v) => {
				marimba(b, t, v.m, 0.24, 0.2 + v.len * sx * 2);
				if (x > 0.5) marimba(b, t + 0.02, v.m - 12, 0.1, 0.25);
			});
			const [root, ...c] = bar.chord;
			if (s === 0 || s === 6 || s === 10) bass(b, t, root + (s === 10 ? 7 : 0), sx * 3);
			const log = {0: 118, 3: 158, 4: 140, 6: 118, 8: 118, 10: 176, 11: 158, 14: 140}[s];
			if (log) tone(b, t, {f: log, f1: log * 0.72, dur: 0.15, peak: 0.26});
			if (s % 4 === 2) c.forEach((m) => marimba(b, t, m, 0.05, 0.14));
			shaker(b, t, s % 2 ? 0.03 + 0.03 * x : 0.07);
			if (s === 5 || s === 13) wood(b, t, 0.1);
		},
		// the cave: the tune in glass bells with an echo, soft pulse underneath
		cave(b, t, s, bar, sx, x) {
			bar.mel.filter((v) => v.at === s).forEach((v) => {
				bell(b, t, v.m, 0.13, 0.5 + v.len * sx * 2);
				bell(b, t + sx * 3, v.m + 12, 0.035, 0.5);
			});
			const [root, ...c] = bar.chord;
			if (s % 4 === 0) bass(b, t, root + (s === 12 ? 7 : 0), sx * 3, 0.26);
			bell(b, t, c[s % 3] + (s % 6 > 2 ? 12 : 0), 0.028, 0.25);
			if (s === 0 || s === 8) kick(b, t, 0.36);
			if (x > 0.3 && s % 4 === 2) shaker(b, t, 0.06);
			if (s === 12) clap(b, t, 0.09);
		},
		over(b, t, s, bar, sx) {
			bar.mel.filter((n) => n.at === s).forEach((n) => marimba(b, t, n.m, 0.2, 0.3 + n.len * sx * 2));
			const [root, ...c] = bar.chord;
			if (s === 0) bass(b, t, root, sx * 12, 0.22);
			if (s === 0 || s === 10) c.forEach((m, i) => steel(b, t + i * 0.05, m, 0.06, 1.2));
		}
	};

	// the short warm "nice try" before the soft game-over loop; returns its length
	function sting(b, t) {
		[[0, 77], [0.16, 76], [0.32, 74], [0.56, 79]].forEach(([d, m]) => steel(b, t + d, m, 0.2, 0.5));
		[60, 64, 67, 72].forEach((m, i) => steel(b, t + 0.85 + i * 0.05, m, 0.14, 1.4));
		bass(b, t, 41, 0.5);
		bass(b, t + 0.56, 43, 0.3);
		bass(b, t + 0.85, 48, 1.2);
		return 2.3;
	}

	/* ---------- cue player: lookahead scheduler, one gain per cue so cues cross-fade ---------- */
	let cue = null;
	let timer = 0;

	function startCue(name) {
		const t = g.ac.currentTime;
		if (cue) {
			const old = cue.gain;
			old.gain.cancelScheduledValues(t);
			old.gain.setTargetAtTime(0, t, 0.15);
			setTimeout(() => old.disconnect(), 3000);
		}
		cue = null;
		if (!SONGS[name]) return;
		const gain = g.ac.createGain();
		gain.gain.setValueAtTime(0, t);
		gain.gain.linearRampToValueAtTime(1, t + (name === 'menu' ? 0.8 : 0.15));
		gain.connect(g.music);
		cue = {name, gain, step: 0, next: t + 0.08};
		if (name === 'over') cue.next += sting(bag(gain), cue.next);
	}

	// schedule everything that starts before "until"
	function pump(until) {
		const s = SONGS[cue.name];
		const sx = 60 / s.bpm / 4;
		while (cue.next < until) {
			const n = Math.floor(cue.step / 16) % s.bars.length;
			const b = bag(cue.gain);
			const song = bars(cue.name);
			((cue.name === 'run' && PLAY[realm]) || PLAY[cue.name])(b, cue.next, cue.step % 16, song[n], sx, intensity, n);
			if (!b.live) b.gain.disconnect(); // a silent step has no source to free it
			cue.next += sx;
			cue.step++;
		}
	}

	function tick() {
		clearTimeout(timer);
		if (!g || paused || document.hidden) return;
		if (cue) {
			const now = g.ac.currentTime;
			if (cue.next < now) cue.next = now + 0.05; // timers stalled: do not burst the backlog
			pump(now + 0.18);
		}
		timer = setTimeout(tick, 40);
	}

	/* ---------- ducking (music dips under a big moment) ---------- */
	let duckTimer = 0;

	function duck(seconds = 1.5) {
		if (!g) return;
		clearTimeout(duckTimer);
		g.duck.gain.setTargetAtTime(0.3, g.ac.currentTime, 0.08);
		duckTimer = setTimeout(unduck, seconds * 1000);
	}
	function unduck() {
		clearTimeout(duckTimer);
		if (g) g.duck.gain.setTargetAtTime(1, g.ac.currentTime, 0.35);
	}

	/* ---------- the guide's voice: one recorded line at a time, audio/<lang>/<id>.mp3 (tools/make_voice.py) ---------- */
	const line = typeof Audio === 'function' ? new Audio() : null;
	const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
	let lineOk = false;
	function say(id, force) {
		const s = KC.Store && KC.Store.settings;
		if (!line || !vol.sfx || paused || document.hidden || (s && s.voice === false)) return;
		if (!force && !line.paused && !line.ended) return; // small talk never cuts a hint off
		line.src = 'audio/' + ((s && s.lang) || 'ar') + '/' + id + '.mp3';
		line.volume = vol.sfx;
		const p = line.play();
		if (p) p.then(() => duck(Math.min(6, line.duration || 2)), () => {}); // no clip or no tap yet: the picture says it
	}

	/* ---------- public ---------- */
	function unlock() {
		// tablets only let a sound start later if the same player was started by a touch once
		if (line && !lineOk) {
			lineOk = true;
			line.src = SILENT;
			const p = line.play();
			if (p) p.catch(() => (lineOk = false));
		}
		if (!AC) return;
		if (!g) {
			try {
				g = makeGraph(new AC());
			} catch (e) {
				return;
			}
			if (wanted) startCue(wanted);
			if (ambienceOn) ambience(true);
			tick();
		}
		if (g.ac.state !== 'running' && !document.hidden) g.ac.resume();
	}
	['pointerdown', 'touchend', 'keydown'].forEach((ev) => window.addEventListener(ev, unlock, {capture: true, passive: true}));

	document.addEventListener('visibilitychange', () => {
		if (!g) return;
		if (document.hidden) {
			g.ac.suspend();
		} else {
			g.ac.resume();
			tick();
		}
	});

	function setVol(kind, v) {
		vol[kind] = clamp01(v);
		if (g) g[kind].gain.setTargetAtTime(vol[kind] * (kind === 'music' ? 0.42 : 1.1), g.ac.currentTime, 0.05);
	}

	KC.Audio = {
		unlock,
		music(name) {
			name = SONGS[name] ? name : null;
			if (name === wanted) return;
			wanted = name;
			if (g) startCue(name);
		},
		sfx(name, opts = {}) {
			if (name === 'ambience') return ambience(!(opts.stop || opts.on === false));
			if (g && g.ac.state === 'running' && vol.sfx) playSfx(name, opts);
		},
		setIntensity(v) {
			intensity = clamp01(v);
		},
		setMusic: (v) => setVol('music', v),
		setSfx: (v) => setVol('sfx', v),
		say,
		world,
		duck,
		// pause: music and ambience stop, but menu clicks still work
		suspend() {
			if (paused) return;
			paused = true;
			if (line) line.pause();
			if (!g) return;
			g.music.gain.setTargetAtTime(0, g.ac.currentTime, 0.04);
			ambience(ambienceOn);
			g.voices.splice(0).forEach(kill);
		},
		resume() {
			if (!paused) return;
			paused = false;
			if (!g) return;
			g.ac.resume();
			setVol('music', vol.music);
			if (cue) cue.next = g.ac.currentTime + 0.05;
			ambience(ambienceOn);
			tick();
		},
		sfxNames: Object.keys(SFX).concat('ambience'),
		// for tools/audio-test.html: render a sound or a cue offline and hand back the AudioBuffer
		render(kind, name, seconds = 2, x = intensity) {
			const live = [g, cue, intensity];
			const ac = new OfflineAudioContext(2, Math.ceil(44100 * seconds), 44100);
			g = makeGraph(ac);
			cue = null;
			intensity = x;
			if (kind === 'music') {
				startCue(name);
				pump(seconds);
			} else {
				delete lastPlayed[name];
				lastCoin = -9;
				playSfx(name, {});
				delete lastPlayed[name];
			}
			[g, cue, intensity] = live;
			return ac.startRendering();
		}
	};
})();
