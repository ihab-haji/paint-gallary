/* Freeze Dash: sound. Everything is made with Web Audio (no sound files) except the recorded voice.
     RL.Sound.song(k)              Tilly's music-box song, driven by how far through the green light we are (0..1):
                                   it is stretched to fit every green, so its last high note always means "she turns NOW"
     RL.Sound.music(on, {menu})    the bouncy party groove (soft on the menus); RL.Sound.hush(on) cuts it on red for tension
     RL.Sound.sfx.<name>(...)      short effects (a few random variations each, so they never repeat exactly)
     RL.Sound.say(key)             a recorded sentence from words.js (SAY); the device voice as a last resort
   Sound on/off and the language are shared with the rest of the app; music, voice and volume are this game's own. */
(function () {
	'use strict';
	const RL = (window.RL = window.RL || {});

	const read = (k) => {
		try {
			return localStorage.getItem(k);
		} catch (err) {
			return null;
		}
	};
	const write = (k, v) => {
		try {
			localStorage.setItem(k, v);
		} catch (err) {
			/* private mode */
		}
	};

	const state = {
		sound: read('paint-sound') !== 'off',
		music: read('rl-music') !== 'off',
		voice: read('rl-voice') !== 'off', // on by default: the voice calls the lights, which matters to kids who can't read
		volume: Math.max(0, Math.min(1, Number(read('rl-volume') || 0.8))),
		lang: read('paint-lang-v2') || 'ar'
	};
	const A = {ctx: null, master: null, sfx: null, music: null, voice: null, noise: null, timer: 0, step: 0, next: 0, playing: false, menu: false, hushed: false, songI: -1};

	function ctx() {
		if (!A.ctx) {
			const Ctx = window.AudioContext || window.webkitAudioContext;
			if (!Ctx) return null;
			A.ctx = new Ctx();
			A.master = A.ctx.createGain();
			A.master.gain.value = state.volume;
			A.master.connect(A.ctx.destination);
			const comp = A.ctx.createDynamicsCompressor();
			comp.threshold.value = -14;
			comp.ratio.value = 5;
			comp.connect(A.master);
			A.sfx = A.ctx.createGain();
			A.sfx.gain.value = 0.9;
			A.sfx.connect(comp);
			A.music = A.ctx.createGain();
			A.music.gain.value = 0;
			A.music.connect(comp);
			A.voice = A.ctx.createGain();
			A.voice.gain.value = 1.15;
			A.voice.connect(A.master);
			// a music-box room: a short, bright echo for Tilly's song
			A.box = A.ctx.createGain();
			const delay = A.ctx.createDelay(1);
			delay.delayTime.value = 0.21;
			const fb = A.ctx.createGain();
			fb.gain.value = 0.28;
			const tint = A.ctx.createBiquadFilter();
			tint.type = 'lowpass';
			tint.frequency.value = 4200;
			A.box.connect(A.sfx);
			A.box.connect(delay).connect(tint).connect(fb).connect(delay);
			tint.connect(A.sfx);
			A.noise = A.ctx.createBuffer(1, A.ctx.sampleRate, A.ctx.sampleRate);
			const d = A.noise.getChannelData(0);
			for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
		}
		if (A.ctx.state !== 'running' && A.ctx.state !== 'closed') A.ctx.resume().catch(() => {});

		return A.ctx;
	}

	// an iPad only allows sound after a tap, and pauses it when the app is left: every tap wakes it up
	(function keepAlive() {
		let primed = false;
		const wake = () => {
			const ac = ctx();
			if (!ac || primed) return;
			primed = true;
			try {
				const src = ac.createBufferSource();
				src.buffer = ac.createBuffer(1, 1, ac.sampleRate);
				src.connect(ac.destination);
				src.start(0);
			} catch (err) {
				primed = false;
			}
		};
		['pointerdown', 'touchend', 'mousedown', 'keydown'].forEach((type) => document.addEventListener(type, wake, {capture: true, passive: true}));
		const back = () => {
			if (!document.hidden && A.ctx && A.ctx.state !== 'running') A.ctx.resume().catch(() => {});
		};
		document.addEventListener('visibilitychange', back);
		window.addEventListener('pageshow', back);
		window.addEventListener('focus', back);
		try {
			if (navigator.audioSession) navigator.audioSession.type = 'playback';
		} catch (err) {
			/* not supported */
		}
	})();

	const live = () => A.ctx && A.ctx.state === 'running';
	const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
	const pick = (list) => list[Math.floor(Math.random() * list.length)];
	const vary = (v, f = 0.1) => v * (1 - f + Math.random() * f * 2);
	const outOf = (name) => (name === 'music' ? A.music : name === 'box' ? A.box : A.sfx);

	function tone({freq, at = 0, dur = 0.2, type = 'triangle', vol = 0.18, slide = 0, out = 'sfx', attack = 0.006}) {
		const ac = A.ctx;
		if (!ac || !live() || (out !== 'music' && !state.sound)) return;
		const t0 = ac.currentTime + at;
		const osc = ac.createOscillator();
		const g = ac.createGain();
		osc.type = type;
		osc.frequency.setValueAtTime(freq, t0);
		if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t0 + dur);
		g.gain.setValueAtTime(0.0001, t0);
		g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
		g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
		osc.connect(g).connect(outOf(out));
		osc.start(t0);
		osc.stop(t0 + dur + 0.05);
	}

	function noise({at = 0, dur = 0.2, vol = 0.15, from = 800, to = 2000, type = 'bandpass', q = 1.2, out = 'sfx'}) {
		const ac = A.ctx;
		if (!ac || !live() || (out !== 'music' && !state.sound)) return;
		const t0 = ac.currentTime + at;
		const src = ac.createBufferSource();
		src.buffer = A.noise;
		src.loop = true;
		const f = ac.createBiquadFilter();
		f.type = type;
		f.Q.value = q;
		f.frequency.setValueAtTime(from, t0);
		f.frequency.exponentialRampToValueAtTime(Math.max(30, to), t0 + dur);
		const g = ac.createGain();
		g.gain.setValueAtTime(0.0001, t0);
		g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
		g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
		src.connect(f).connect(g).connect(outOf(out));
		src.start(t0, Math.random() * 0.5);
		src.stop(t0 + dur + 0.05);
	}

	const gate = new Map();
	const limit = (key, ms) => {
		const now = performance.now();
		if (now - (gate.get(key) || 0) < ms) return false;
		gate.set(key, now);

		return true;
	};

	/* ---------- Tilly's song: a music box that winds down into the turn ---------- */
	const TUNE = [76, 79, 81, 79, 76, 74, 72, 74, 76, 79, 76, 72, 84];
	function boxNote(n, vol = 0.16) {
		const f = midi(n);
		tone({freq: f, dur: 0.9, type: 'sine', vol, out: 'box', attack: 0.003});
		tone({freq: f * 2.005, dur: 0.35, type: 'sine', vol: vol * 0.35, out: 'box', attack: 0.002});
		tone({freq: f * 4.01, dur: 0.08, type: 'triangle', vol: vol * 0.25, out: 'box', attack: 0.001});
	}

	// k: how far through the green (0..1). Each note plays once as k passes it; the last, high note lands right at the turn.
	function song(k) {
		if (k < 0) {
			A.songI = -1;

			return;
		}
		const at = (i) => (i < TUNE.length - 1 ? (i / (TUNE.length - 1)) * 0.93 : 0.985);
		while (A.songI + 1 < TUNE.length && k >= at(A.songI + 1)) {
			A.songI++;
			const last = A.songI === TUNE.length - 1;
			boxNote(TUNE[A.songI], last ? 0.24 : 0.15);
			if (last) boxNote(TUNE[A.songI] - 12, 0.12);
		}
	}

	/* ---------- the effects ---------- */
	const sfx = {
		tap() {
			tone({freq: vary(700), slide: 1100, dur: 0.09, type: 'sine', vol: 0.15});
		},
		join(on) {
			[0, 4, 7].forEach((s, i) => tone({freq: midi((on ? 72 : 67) + (on ? s : -s)), at: i * 0.05, dur: 0.14, type: 'triangle', vol: 0.12}));
		},
		ready(i = 0) {
			tone({freq: midi(72 + [0, 4, 7, 12][i % 4]), dur: 0.16, type: 'square', vol: 0.06});
			tone({freq: midi(84 + [0, 4, 7, 12][i % 4]), at: 0.06, dur: 0.18, type: 'sine', vol: 0.1});
		},
		count(n) {
			tone({freq: midi(n === 1 ? 79 : 72), dur: 0.22, type: 'square', vol: 0.07});
			tone({freq: midi(n === 1 ? 91 : 84), dur: 0.18, type: 'sine', vol: 0.1});
		},
		go() {
			[72, 76, 79, 84].forEach((n, i) => tone({freq: midi(n), at: i * 0.05, dur: 0.3, type: 'square', vol: 0.06}));
			noise({dur: 0.4, vol: 0.12, from: 1200, to: 6000, type: 'highpass'});
		},
		// the light flips: a bright two-note ding for green, a low buzz and clunk for red
		green() {
			tone({freq: midi(79), dur: 0.16, type: 'triangle', vol: 0.16});
			tone({freq: midi(86), at: 0.09, dur: 0.3, type: 'triangle', vol: 0.16});
		},
		red() {
			tone({freq: 110, dur: 0.42, type: 'sawtooth', vol: 0.08});
			tone({freq: 116, dur: 0.42, type: 'square', vol: 0.05});
			tone({freq: 90, slide: 40, dur: 0.18, type: 'sine', vol: 0.4});
		},
		// Tilly spinning round: a toy servo whirr
		turn(back = false) {
			const f0 = back ? 520 : 260;
			const f1 = back ? 260 : 620;
			tone({freq: f0, slide: f1, dur: 0.42, type: 'sawtooth', vol: 0.05});
			noise({dur: 0.4, vol: 0.06, from: f0 * 3, to: f1 * 3, q: 4});
		},
		// she is watching: a soft scanner hum
		scan() {
			tone({freq: midi(91), dur: 0.08, type: 'sine', vol: 0.12});
			tone({freq: midi(96), at: 0.1, dur: 0.12, type: 'sine', vol: 0.1});
		},
		// a fake-out glance: whirr and a curious "hmm?"
		twitch() {
			tone({freq: 300, slide: 460, dur: 0.16, type: 'sawtooth', vol: 0.04});
			tone({freq: midi(69), slide: midi(74), at: 0.18, dur: 0.22, type: 'triangle', vol: 0.12});
		},
		// the song is ending: the key winding down
		warn() {
			for (let i = 0; i < 5; i++) noise({at: i * 0.11 + i * i * 0.012, dur: 0.03, vol: 0.12, from: 3200, to: 2400, q: 6});
		},
		step(pitch = 1, loud = 1) {
			if (!limit(`step${pitch.toFixed(2)}`, 70)) return;
			noise({dur: 0.05, vol: 0.07 * loud, from: vary(900 * pitch), to: 300, q: 1.5});
		},
		// caught = out: a boing, a wobble and a slide-whistle all the way down, then a cartoon thud
		caught() {
			tone({freq: 330, slide: 660, dur: 0.12, type: 'sine', vol: 0.22});
			tone({freq: 660, slide: 180, at: 0.12, dur: 0.5, type: 'sine', vol: 0.18});
			tone({freq: midi(pick([64, 65, 67])), slide: 140, at: 0.3, dur: 0.7, type: 'triangle', vol: 0.09});
			noise({at: 0.25, dur: 0.6, vol: 0.06, from: 2400, to: 400});
			tone({freq: 110, slide: 50, at: 0.9, dur: 0.22, type: 'sine', vol: 0.4});
		},
		// out: a puff, then a cheerful pop as they reappear on the sideline
		pop() {
			noise({dur: 0.25, vol: 0.12, from: 3000, to: 700});
			tone({freq: midi(84), slide: midi(96), at: 0.08, dur: 0.12, type: 'sine', vol: 0.14});
		},
		bounce() {
			tone({freq: 160, slide: 900, dur: 0.22, type: 'sine', vol: 0.22});
			tone({freq: 320, slide: 1400, at: 0.03, dur: 0.18, type: 'triangle', vol: 0.06});
		},
		mud() {
			if (!limit('mud', 200)) return;
			noise({dur: 0.25, vol: 0.12, from: 500, to: 160, type: 'lowpass', q: 4});
			tone({freq: 120, slide: 70, dur: 0.2, type: 'sine', vol: 0.12});
		},
		finish(place = 1) {
			const base = place === 1 ? 84 : 79;
			[0, 4, 7, 12].forEach((s, i) => tone({freq: midi(base + s), at: i * 0.07, dur: 0.35, type: 'triangle', vol: place === 1 ? 0.14 : 0.08}));
		},
		fanfare() {
			const seq = [[72, 0], [72, 0.12], [72, 0.24], [77, 0.4], [81, 0.7], [79, 0.9], [84, 1.15]];
			seq.forEach(([n, at]) => {
				tone({freq: midi(n), at, dur: 0.35, type: 'square', vol: 0.06});
				tone({freq: midi(n + 12), at, dur: 0.3, type: 'triangle', vol: 0.08});
			});
			noise({at: 1.15, dur: 1.2, vol: 0.08, from: 6000, to: 2000, type: 'highpass'});
		},
		star() {
			tone({freq: midi(pick([88, 91, 93])), dur: 0.3, type: 'sine', vol: 0.1});
		}
	};

	/* ---------- the groove: a bouncy party loop in C (so the music box sits on top of it) ---------- */
	const BPM = 118;
	const STEP = 60 / BPM / 4;
	const BASS = [36, 36, 43, 36, 41, 41, 45, 41, 43, 43, 38, 43, 36, 36, 40, 43];
	const CHORDS = [[60, 64, 67], [65, 69, 72], [67, 71, 74], [60, 64, 67]];
	const musicLevel = () => (state.music && A.playing ? (A.menu ? 0.09 : A.hushed ? 0.0001 : 0.13) : 0.0001);

	function schedule() {
		const ac = A.ctx;
		while (A.next < ac.currentTime + 0.15) {
			const s = A.step % 64;
			const at = A.next - ac.currentTime;
			const bar = Math.floor(s / 16);
			const q = s % 16;
			if (!A.menu) {
				if (q % 4 === 0) tone({freq: 150, slide: 45, at, dur: 0.14, type: 'sine', vol: 0.45, out: 'music'});
				if (q === 4 || q === 12) noise({at, dur: 0.1, vol: 0.12, from: 1800, to: 1200, q: 0.8, out: 'music'});
			}
			if (q % 2 === 1) noise({at, dur: 0.03, vol: A.menu ? 0.03 : 0.05, from: 8000, to: 9000, type: 'highpass', q: 0.7, out: 'music'});
			if (q % 2 === 0) tone({freq: midi(BASS[(bar * 4 + q / 2) % 16]), at, dur: STEP * 1.6, type: 'triangle', vol: 0.2, out: 'music'});
			if (q === 2 || q === 6 || q === 10 || q === 14) CHORDS[bar].forEach((n) => tone({freq: midi(n), at, dur: STEP * 1.2, type: 'square', vol: 0.025, out: 'music'}));
			A.next += STEP;
			A.step++;
		}
	}

	function updateMusic() {
		const ac = A.ctx;
		if (!ac) return;
		const want = musicLevel();
		A.music.gain.cancelScheduledValues(ac.currentTime);
		A.music.gain.setTargetAtTime(want, ac.currentTime, A.hushed ? 0.04 : 0.25);
		const run = state.music && A.playing;
		if (run && !A.timer) {
			A.next = ac.currentTime + 0.05;
			A.timer = setInterval(() => live() && schedule(), 40);
		} else if (!run && A.timer) {
			clearInterval(A.timer);
			A.timer = 0;
		}
	}

	function duck(seconds) {
		const ac = A.ctx;
		if (!ac || !A.music) return;
		const g = A.music.gain;
		g.cancelScheduledValues(ac.currentTime);
		g.setTargetAtTime(Math.min(0.04, musicLevel()), ac.currentTime, 0.06);
		g.setTargetAtTime(musicLevel(), ac.currentTime + seconds, 0.4);
	}

	/* ---------- the voice: recorded clips (audio/<lang>/), the device voice only as a last resort ---------- */
	const CLIPS = () => (state.lang === 'ar' ? window.RL_VOICE_AR : window.RL_VOICE_EN) || {};
	const HTTP = location.protocol.startsWith('http');
	const buffers = new Map();
	const voice = {id: 0, node: null};

	function clipBuffer(url) {
		if (!buffers.has(url)) {
			const ac = ctx();
			const load = fetch(url)
				.then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status))))
				.then((data) => new Promise((done, fail) => ac.decodeAudioData(data, done, fail)));
			load.catch(() => buffers.delete(url));
			buffers.set(url, load);
		}

		return buffers.get(url);
	}

	function stopVoice() {
		voice.id++;
		try {
			if (voice.node) voice.node.stop ? voice.node.stop() : voice.node.pause();
		} catch (err) {
			/* already finished */
		}
		voice.node = null;
		if ('speechSynthesis' in window) speechSynthesis.cancel();
	}

	function deviceSpeak(text) {
		if (!('speechSynthesis' in window)) return;
		try {
			const all = speechSynthesis.getVoices();
			const v = state.lang === 'ar' ? all.find((x) => /Zariyah/i.test(x.name)) || all.find((x) => /^ar/i.test(x.lang)) : all.find((x) => /^en/i.test(x.lang));
			const u = new SpeechSynthesisUtterance(text);
			u.lang = v ? v.lang : state.lang === 'ar' ? 'ar-SA' : 'en-US';
			if (v) u.voice = v;
			u.rate = 0.95;
			u.volume = state.volume;
			speechSynthesis.speak(u);
		} catch (err) {
			/* no voice on this device */
		}
	}

	function say(key) {
		if (!state.voice) return;
		const text = window.RL_WORDS.SAY[state.lang][key];
		if (!text) return;
		stopVoice();
		const id = voice.id;
		const clip = CLIPS()[text];
		if (!clip) {
			deviceSpeak(text);

			return;
		}
		const url = `audio/${state.lang}/${clip}.mp3`;
		const playElement = () => {
			if (id !== voice.id) return;
			const el = new Audio(url);
			el.volume = state.volume;
			voice.node = el;
			el.play().catch(() => {});
		};
		if (!HTTP || !ctx()) {
			playElement();

			return;
		}
		duck(1.6);
		clipBuffer(url)
			.then((buffer) => {
				if (id !== voice.id) return;
				const src = A.ctx.createBufferSource();
				src.buffer = buffer;
				src.connect(A.voice);
				src.start();
				voice.node = src;
			})
			.catch(playElement);
	}

	function preload() {
		if (!HTTP || !ctx()) return;
		const map = CLIPS();
		Object.values(window.RL_WORDS.SAY[state.lang]).forEach((text) => {
			if (map[text]) clipBuffer(`audio/${state.lang}/${map[text]}.mp3`).catch(() => {});
		});
	}

	RL.Sound = {
		state, sfx, song, say, stopVoice, preload,
		unlock: () => ctx(),
		music(on, {menu = false} = {}) {
			if (on && (A.menu !== menu || !A.playing)) A.step = 0;
			A.playing = on;
			A.menu = menu;
			A.hushed = false;
			updateMusic();
		},
		// silence on red: only the scanner and the children's breathing
		hush(on) {
			if (A.hushed === on) return;
			A.hushed = on;
			updateMusic();
		},
		setSound(on) {
			state.sound = on;
			write('paint-sound', on ? 'on' : 'off');
		},
		setVoice(on) {
			state.voice = on;
			write('rl-voice', on ? 'on' : 'off');
			if (!on) stopVoice();
		},
		setMusic(on) {
			state.music = on;
			write('rl-music', on ? 'on' : 'off');
			updateMusic();
		},
		setVolume(v) {
			state.volume = Math.max(0, Math.min(1, v));
			write('rl-volume', String(state.volume));
			if (A.master) A.master.gain.setTargetAtTime(state.volume, A.ctx.currentTime, 0.05);
		},
		setLang(lang) {
			state.lang = lang;
			write('paint-lang-v2', lang);
			stopVoice();
			preload();
		}
	};
})();
