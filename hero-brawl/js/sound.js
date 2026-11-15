/* Hero Brawl: every sound is made in the browser (no files): whooshes, punches, the giant's roar, the crowd,
   the bell, and a driving fight beat. The announcer speaks with recorded clips when they exist
   (audio/<lang>/index.js from tools/make_voice.py), else with the device's own voice.
     HB.Sound.unlock()  .play(name, opts)  .music(on)  .crowd(level)  .say(key, lang)  .mute(on)  .volume(v) */
(function () {
	'use strict';
	const HB = (window.HB = window.HB || {});
	let ctx = null;
	let master = null;
	let sfxBus = null;
	let musicBus = null;
	let noiseBuf = null;
	let crowdGain = null;
	let muted = false;
	let musicOn = true;
	let vol = 0.9;
	const KEY = 'hero-brawl-sound-v1';
	try {
		const s = JSON.parse(localStorage.getItem(KEY)) || {};
		if (typeof s.muted === 'boolean') muted = s.muted;
		if (typeof s.music === 'boolean') musicOn = s.music;
		if (typeof s.vol === 'number') vol = s.vol;
	} catch (err) {
		/* defaults */
	}
	const save = () => {
		try {
			localStorage.setItem(KEY, JSON.stringify({muted, music: musicOn, vol}));
		} catch (err) {
			/* private mode */
		}
	};

	function unlock() {
		if (!ctx) {
			const AC = window.AudioContext || window.webkitAudioContext;
			if (!AC) return;
			ctx = new AC();
			master = ctx.createGain();
			master.gain.value = muted ? 0 : vol;
			const comp = ctx.createDynamicsCompressor();
			comp.threshold.value = -14;
			comp.ratio.value = 5;
			master.connect(comp).connect(ctx.destination);
			sfxBus = ctx.createGain();
			sfxBus.connect(master);
			musicBus = ctx.createGain();
			musicBus.gain.value = musicOn ? 0.32 : 0;
			musicBus.connect(master);
			noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
			const d = noiseBuf.getChannelData(0);
			for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
			startCrowd();
		}
		if (ctx.state === 'suspended') ctx.resume();
	}

	const now = () => ctx.currentTime;

	function env(g, t, a, peak, d, end = 0.0001) {
		g.gain.setValueAtTime(0.0001, t);
		g.gain.exponentialRampToValueAtTime(peak, t + a);
		g.gain.exponentialRampToValueAtTime(end, t + a + d);
	}

	function noise(t, dur, {type = 'bandpass', f0 = 1000, f1 = null, q = 1, peak = 0.5, a = 0.005, bus = sfxBus} = {}) {
		const src = ctx.createBufferSource();
		src.buffer = noiseBuf;
		const f = ctx.createBiquadFilter();
		f.type = type;
		f.frequency.setValueAtTime(f0, t);
		if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
		f.Q.value = q;
		const g = ctx.createGain();
		env(g, t, a, peak, dur);
		src.connect(f).connect(g).connect(bus);
		src.start(t, Math.random());
		src.stop(t + a + dur + 0.05);
	}

	function tone(t, dur, {type = 'sine', f0 = 200, f1 = null, peak = 0.5, a = 0.004, bus = sfxBus} = {}) {
		const o = ctx.createOscillator();
		o.type = type;
		o.frequency.setValueAtTime(f0, t);
		if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
		const g = ctx.createGain();
		env(g, t, a, peak, dur);
		o.connect(g).connect(bus);
		o.start(t);
		o.stop(t + a + dur + 0.05);
	}

	const SFX = {
		whoosh: (o) => noise(now(), 0.16, {f0: 600 * (o.pitch || 1), f1: 2600 * (o.pitch || 1), q: 1.2, peak: 0.35}),
		bigWhoosh: () => noise(now(), 0.4, {f0: 200, f1: 900, q: 0.9, peak: 0.5}),
		hit: (o) => {
			const t = now();
			const p = o.power || 1;
			tone(t, 0.12 + p * 0.06, {f0: 170 * (o.pitch || 1), f1: 55, peak: 0.8});
			noise(t, 0.08, {type: 'highpass', f0: 1800, peak: 0.45});
			noise(t, 0.16, {type: 'lowpass', f0: 900, peak: 0.6 * p});
		},
		heavy: () => {
			const t = now();
			tone(t, 0.45, {f0: 120, f1: 35, peak: 1});
			noise(t, 0.35, {type: 'lowpass', f0: 600, f1: 120, peak: 0.9});
			noise(t, 0.06, {type: 'highpass', f0: 2500, peak: 0.5});
		},
		block: () => {
			const t = now();
			[880, 1320, 1990].forEach((f, i) => tone(t, 0.25, {type: 'triangle', f0: f, peak: 0.16 / (i + 1)}));
			noise(t, 0.05, {type: 'highpass', f0: 3000, peak: 0.3});
		},
		jump: () => tone(now(), 0.18, {type: 'triangle', f0: 320, f1: 720, peak: 0.25}),
		land: () => noise(now(), 0.12, {type: 'lowpass', f0: 500, peak: 0.4}),
		stomp: () => {
			const t = now();
			tone(t, 0.3, {f0: 80, f1: 40, peak: 0.9});
			noise(t, 0.25, {type: 'lowpass', f0: 400, peak: 0.7});
		},
		slam: () => {
			const t = now();
			tone(t, 0.8, {f0: 90, f1: 28, peak: 1});
			noise(t, 0.9, {type: 'lowpass', f0: 800, f1: 90, peak: 1});
			noise(t + 0.05, 0.5, {type: 'bandpass', f0: 300, q: 0.6, peak: 0.5});
		},
		roar: () => {
			// a growl: two detuned saws through a moving formant, plus breath
			const t = now();
			const dur = 1.5;
			[1, 1.013].forEach((k) => {
				const o = ctx.createOscillator();
				o.type = 'sawtooth';
				o.frequency.setValueAtTime(95 * k, t);
				o.frequency.linearRampToValueAtTime(130 * k, t + 0.35);
				o.frequency.linearRampToValueAtTime(80 * k, t + dur);
				const lfo = ctx.createOscillator();
				lfo.frequency.value = 23;
				const lg = ctx.createGain();
				lg.gain.value = 9;
				lfo.connect(lg).connect(o.frequency);
				const f = ctx.createBiquadFilter();
				f.type = 'bandpass';
				f.Q.value = 2.5;
				f.frequency.setValueAtTime(450, t);
				f.frequency.linearRampToValueAtTime(900, t + 0.4);
				f.frequency.linearRampToValueAtTime(380, t + dur);
				const g = ctx.createGain();
				g.gain.setValueAtTime(0.0001, t);
				g.gain.exponentialRampToValueAtTime(0.55, t + 0.12);
				g.gain.setValueAtTime(0.55, t + dur - 0.4);
				g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
				o.connect(f).connect(g).connect(sfxBus);
				o.start(t);
				lfo.start(t);
				o.stop(t + dur + 0.05);
				lfo.stop(t + dur + 0.05);
			});
			noise(t, dur, {f0: 700, f1: 300, q: 0.8, peak: 0.35, a: 0.1});
		},
		grunt: () => {
			const t = now();
			tone(t, 0.25, {type: 'sawtooth', f0: 140, f1: 90, peak: 0.25});
			noise(t, 0.2, {f0: 500, q: 1.5, peak: 0.2});
		},
		kidHey: () => {
			const t = now();
			tone(t, 0.12, {type: 'triangle', f0: 620, f1: 820, peak: 0.18});
		},
		bell: () => {
			const t = now();
			[0, 0.32].forEach((d) => [1, 2.76, 5.4].forEach((k, i) => tone(t + d, 1.2, {type: 'sine', f0: 820 * k, peak: 0.3 / (i + 1)})));
		},
		ko: () => {
			const t = now();
			tone(t, 1.4, {f0: 70, f1: 25, peak: 1});
			noise(t, 1.2, {type: 'lowpass', f0: 1200, f1: 80, peak: 0.9});
			[523, 659, 784, 1046].forEach((f, i) => tone(t + 0.5 + i * 0.09, 0.5, {type: 'triangle', f0: f, peak: 0.18}));
		},
		power: () => {
			const t = now();
			tone(t, 0.7, {type: 'sawtooth', f0: 180, f1: 1400, peak: 0.25});
			[660, 880, 1320].forEach((f, i) => tone(t + 0.08 * i, 0.5, {type: 'triangle', f0: f, peak: 0.15}));
		},
		ready: () => {
			const t = now();
			[784, 988, 1175, 1568].forEach((f, i) => tone(t + i * 0.07, 0.3, {type: 'triangle', f0: f, peak: 0.16}));
		},
		tap: () => tone(now(), 0.08, {type: 'triangle', f0: 640, f1: 900, peak: 0.15}),
		vs: () => {
			const t = now();
			tone(t, 1.0, {type: 'sawtooth', f0: 55, f1: 110, peak: 0.4});
			noise(t, 0.9, {f0: 300, f1: 3000, q: 0.7, peak: 0.4});
			tone(t + 0.7, 0.6, {f0: 90, f1: 40, peak: 0.9});
		},
		win: () => {
			const t = now();
			[523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => tone(t + i * 0.12, 0.35, {type: 'square', f0: f, peak: 0.08}));
		}
	};

	function play(name, o = {}) {
		if (!ctx || muted) return;
		const fn = SFX[name];
		if (fn) fn(o);
	}

	/* ---------- the crowd: filtered noise that swells with excitement ---------- */
	function startCrowd() {
		const src = ctx.createBufferSource();
		src.buffer = noiseBuf;
		src.loop = true;
		const f = ctx.createBiquadFilter();
		f.type = 'bandpass';
		f.frequency.value = 900;
		f.Q.value = 0.5;
		crowdGain = ctx.createGain();
		crowdGain.gain.value = 0.03;
		src.connect(f).connect(crowdGain).connect(sfxBus);
		src.start();
	}

	function crowd(level = 0.03) {
		if (!crowdGain) return;
		const t = now();
		crowdGain.gain.cancelScheduledValues(t);
		crowdGain.gain.setTargetAtTime(Math.max(0.0001, level), t, 0.15);
		if (level > 0.08) crowdGain.gain.setTargetAtTime(0.035, t + 1.2, 0.8);
	}

	/* ---------- the fight beat: kick, snare, hats, a bass riff in D minor, 132 bpm ---------- */
	let seqTimer = null;
	let step = 0;
	let nextT = 0;
	const BPM = 132;
	const BASS = [38, 0, 38, 41, 0, 38, 43, 41, 38, 0, 38, 45, 0, 43, 41, 36];

	function mtof(m) {
		return 440 * Math.pow(2, (m - 69) / 12);
	}

	function beat(t, s) {
		const b = s % 16;
		if (b % 4 === 0) tone(t, 0.22, {f0: 140, f1: 42, peak: 0.9, bus: musicBus});
		if (b === 4 || b === 12) {
			noise(t, 0.16, {type: 'bandpass', f0: 1800, q: 0.7, peak: 0.5, bus: musicBus});
			tone(t, 0.1, {type: 'triangle', f0: 220, f1: 160, peak: 0.3, bus: musicBus});
		}
		noise(t, 0.035, {type: 'highpass', f0: 7000, peak: b % 2 ? 0.12 : 0.22, bus: musicBus});
		const n = BASS[b];
		if (n) {
			tone(t, 0.16, {type: 'sawtooth', f0: mtof(n), peak: 0.22, bus: musicBus});
			tone(t, 0.16, {type: 'square', f0: mtof(n + 12), peak: 0.05, bus: musicBus});
		}
		// a stab every bar
		if (b === 0 && Math.floor(s / 16) % 2 === 0) [62, 65, 69].forEach((m) => tone(t, 0.3, {type: 'sawtooth', f0: mtof(m), peak: 0.05, bus: musicBus}));
	}

	function music(on) {
		if (on === undefined) return musicOn;
		if (!ctx) return;
		if (on && !seqTimer) {
			nextT = now() + 0.1;
			step = 0;
			seqTimer = setInterval(() => {
				const spb = 60 / BPM / 4;
				while (nextT < now() + 0.15) {
					beat(nextT, step++);
					nextT += spb;
				}
			}, 40);
		} else if (!on && seqTimer) {
			clearInterval(seqTimer);
			seqTimer = null;
		}
	}

	function setMusic(on) {
		musicOn = on;
		save();
		if (musicBus) musicBus.gain.setTargetAtTime(on ? 0.32 : 0, now(), 0.1);
	}

	/* ---------- the announcer ---------- */
	let voiceOn = true;
	let clipAudio = null;

	function say(key, lang) {
		if (muted || !voiceOn) return;
		const line = HB.WORDS.say(key, lang);
		if (!line) return;
		const lib = window.HB_VOICE && window.HB_VOICE[lang];
		const id = lib && lib[line];
		if (id) {
			try {
				if (clipAudio) clipAudio.pause();
				clipAudio = new Audio(`audio/${lang}/${id}.mp3`);
				clipAudio.volume = Math.min(1, vol + 0.1);
				clipAudio.play().catch(() => speak(line, lang));

				return;
			} catch (err) {
				/* fall through to the device voice */
			}
		}
		speak(line, lang);
	}

	function speak(text, lang) {
		if (!('speechSynthesis' in window)) return;
		try {
			speechSynthesis.cancel();
			const u = new SpeechSynthesisUtterance(text);
			u.lang = lang === 'ar' ? 'ar-SA' : 'en-US';
			u.rate = lang === 'ar' ? 0.85 : 1.0;
			u.pitch = 1.25;
			u.volume = Math.min(1, vol + 0.1);
			const v = speechSynthesis.getVoices().find((x) => x.lang && x.lang.toLowerCase().startsWith(lang === 'ar' ? 'ar' : 'en'));
			if (v) u.voice = v;
			speechSynthesis.speak(u);
		} catch (err) {
			/* no voice on this device */
		}
	}

	HB.Sound = {
		unlock, play, crowd, say,
		music: (on) => (on === undefined ? musicOn : setMusic(on)),
		startBeat: () => music(true),
		stopBeat: () => music(false),
		mute(on) {
			if (on === undefined) return muted;
			muted = on;
			save();
			if (master) master.gain.setTargetAtTime(on ? 0 : vol, now(), 0.05);
			if (on && 'speechSynthesis' in window) speechSynthesis.cancel();
		},
		voice(on) {
			if (on === undefined) return voiceOn;
			voiceOn = on;
		},
		volume(v) {
			if (v === undefined) return vol;
			vol = v;
			save();
			if (master && !muted) master.gain.setTargetAtTime(v, now(), 0.05);
		}
	};
})();
