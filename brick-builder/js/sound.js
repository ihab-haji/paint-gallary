/* Brick Builder: sound. Everything is made with Web Audio (no sound files) except the recorded voice.
     BB.Sound.sfx.snap()        the "click" of a brick going on: a hard plastic tick, a tiny second tick, a low thock
     BB.Sound.sfx.<name>()      pick, rattle, boing, whoosh, pop, fanfare, tap, swish, vroom, quack, blastoff
     BB.Sound.music(on, menu)   a soft marimba tune
     BB.Sound.say(key)          a recorded sentence from words.js (SAY); the device voice as a last resort
   Sound on/off and the language are shared with the rest of the app; music, voice and volume are this game's own. */
(function () {
	'use strict';
	const BB = (window.BB = window.BB || {});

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
		music: read('bb-music') !== 'off',
		voice: read('bb-voice') !== 'off',
		lang: read('paint-lang-v2') || 'ar'
	};
	const A = {ctx: null, master: null, sfx: null, music: null, voice: null, noise: null, timer: 0, step: 0, next: 0, playing: false, menu: false};
	const rnd = (a, b) => a + Math.random() * (b - a);

	function ctx() {
		if (!A.ctx) {
			const Ctx = window.AudioContext || window.webkitAudioContext;
			if (!Ctx) return null;
			A.ctx = new Ctx();
			A.master = A.ctx.createGain();
			A.master.gain.value = 0.85;
			A.master.connect(A.ctx.destination);
			const comp = A.ctx.createDynamicsCompressor();
			comp.threshold.value = -12;
			comp.ratio.value = 4;
			comp.connect(A.master);
			A.sfx = A.ctx.createGain();
			A.sfx.gain.value = state.sound ? 1 : 0;
			A.sfx.connect(comp);
			A.music = A.ctx.createGain();
			A.music.gain.value = 0;
			A.music.connect(comp);
			A.voice = A.ctx.createGain();
			A.voice.gain.value = 1.2;
			A.voice.connect(A.master);
			A.noise = A.ctx.createBuffer(1, A.ctx.sampleRate, A.ctx.sampleRate);
			const d = A.noise.getChannelData(0);
			for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
		}
		if (A.ctx.state !== 'running' && A.ctx.state !== 'closed') A.ctx.resume().catch(() => {});

		return A.ctx;
	}

	// an iPad only allows sound after a tap: the first tap makes the sound system (and starts the music asked for before it)
	['pointerdown', 'keydown', 'touchend'].forEach((ev) => addEventListener(ev, () => {
		const first = !A.ctx;
		ctx();
		if (first && A.want) music(A.want.on, A.want.menu);
	}, {passive: true, capture: true}));
	document.addEventListener('visibilitychange', () => {
		if (!A.ctx) return;
		if (document.hidden) A.ctx.suspend().catch(() => {});
		else A.ctx.resume().catch(() => {});
	});

	/* ---------- building blocks ---------- */
	function tone(freq, {type = 'sine', at = 0, dur = 0.15, vol = 0.3, to = null, attack = 0.005, out = null} = {}) {
		const ac = ctx();
		if (!ac) return;
		const t = ac.currentTime + at;
		const o = ac.createOscillator();
		const g = ac.createGain();
		o.type = type;
		o.frequency.setValueAtTime(freq, t);
		if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
		g.gain.setValueAtTime(0.0001, t);
		g.gain.exponentialRampToValueAtTime(vol, t + attack);
		g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
		o.connect(g).connect(out || A.sfx);
		o.start(t);
		o.stop(t + dur + 0.05);
	}

	function noise({at = 0, dur = 0.05, vol = 0.3, type = 'bandpass', freq = 3000, q = 1, to = null} = {}) {
		const ac = ctx();
		if (!ac) return;
		const t = ac.currentTime + at;
		const s = ac.createBufferSource();
		s.buffer = A.noise;
		s.playbackRate.value = rnd(0.8, 1.2);
		const f = ac.createBiquadFilter();
		f.type = type;
		f.frequency.setValueAtTime(freq, t);
		if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
		f.Q.value = q;
		const g = ac.createGain();
		g.gain.setValueAtTime(vol, t);
		g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
		s.connect(f).connect(g).connect(A.sfx);
		s.start(t, Math.random() * 0.5);
		s.stop(t + dur + 0.02);
	}

	// one hard plastic tick
	function tick(at = 0, vol = 0.5, pitch = 1) {
		noise({at, dur: 0.018, vol, freq: 3800 * pitch, q: 2.2});
		tone(1900 * pitch, {at, dur: 0.02, vol: vol * 0.25, type: 'square'});
	}

	const sfx = {
		// the click of a brick pressed onto studs
		snap(power = 1) {
			const p = rnd(0.92, 1.1);
			tick(0, 0.55 * power, p);
			tick(0.028, 0.32 * power, p * 1.12);
			tone(170 * p, {dur: 0.09, vol: 0.4 * power, to: 95});
			noise({dur: 0.04, vol: 0.18 * power, type: 'lowpass', freq: 900});
		},
		// picking a brick up from the tray: a little rattle
		pick() {
			for (let i = 0; i < 3; i++) tick(i * rnd(0.025, 0.04), rnd(0.12, 0.22), rnd(0.8, 1.3));
		},
		// lots of bricks landing (the heap)
		rattle(n = 6) {
			for (let i = 0; i < n; i++) tick(rnd(0, 0.35), rnd(0.06, 0.2), rnd(0.6, 1.4));
		},
		tap() {
			tick(0, 0.25, rnd(1, 1.3));
		},
		boing() {
			tone(320, {type: 'sine', dur: 0.32, vol: 0.32, to: 140});
			tone(480, {type: 'triangle', at: 0.04, dur: 0.22, vol: 0.12, to: 220});
		},
		whoosh() {
			noise({dur: 0.28, vol: 0.18, type: 'bandpass', freq: 500, to: 2600, q: 0.8});
		},
		swish() {
			noise({dur: 0.18, vol: 0.12, type: 'bandpass', freq: 1800, to: 700, q: 0.9});
		},
		pop() {
			tone(560, {dur: 0.09, vol: 0.3, to: 1100, type: 'sine'});
			noise({dur: 0.05, vol: 0.12, freq: 2200});
		},
		cheer() {
			[523, 659, 784, 1047].forEach((f, i) => tone(f, {type: 'triangle', at: i * 0.08, dur: 0.22, vol: 0.22}));
		},
		fanfare() {
			const seq = [523, 659, 784, 1047, 784, 1047, 1319];
			seq.forEach((f, i) => {
				tone(f, {type: 'triangle', at: i * 0.11, dur: 0.3, vol: 0.24});
				tone(f / 2, {type: 'sine', at: i * 0.11, dur: 0.3, vol: 0.12});
			});
			for (let i = 0; i < 10; i++) tick(0.75 + i * 0.05, rnd(0.08, 0.18), rnd(0.8, 1.6));
		},
		quack() {
			tone(520, {type: 'sawtooth', dur: 0.16, vol: 0.12, to: 300});
			tone(530, {type: 'square', at: 0.2, dur: 0.18, vol: 0.1, to: 280});
		},
		vroom() {
			tone(70, {type: 'sawtooth', dur: 1.2, vol: 0.14, to: 180, attack: 0.1});
			tone(140, {type: 'square', dur: 1.2, vol: 0.05, to: 330, attack: 0.1});
		},
		blastoff() {
			noise({dur: 2.2, vol: 0.32, type: 'lowpass', freq: 400, to: 2400, q: 0.7});
			tone(90, {type: 'sawtooth', dur: 1.6, vol: 0.12, to: 400, attack: 0.2});
		},
		ding() {
			tone(1319, {type: 'sine', dur: 0.5, vol: 0.2});
			tone(1976, {type: 'sine', at: 0.05, dur: 0.4, vol: 0.1});
		}
	};
	Object.keys(sfx).forEach((k) => {
		const fn = sfx[k];
		sfx[k] = (...a) => {
			if (state.sound && A.ctx && ctx()) fn(...a);
		};
	});

	/* ---------- music: a soft, bouncy marimba loop (pentatonic, so nothing ever clashes) ---------- */
	const SCALE = [0, 2, 4, 7, 9, 12, 14, 16];
	const MELODY = [0, 2, 4, 2, 5, 4, 2, -1, 3, 4, 5, 7, 5, 4, 2, -1, 0, 2, 4, 5, 4, 2, 1, -1, 2, 1, 0, 1, 2, -1, 0, -1];
	const BASS = [0, 0, 5, 5, 3, 3, 4, 4];
	const BEAT = 60 / 112 / 2;

	function marimba(freq, at, vol) {
		tone(freq, {type: 'sine', at, dur: 0.38, vol, out: A.music});
		tone(freq * 4, {type: 'sine', at, dur: 0.06, vol: vol * 0.25, out: A.music});
	}

	function schedule() {
		const ac = A.ctx;
		if (!ac || !A.playing) return;
		while (A.next < ac.currentTime + 0.25) {
			const i = A.step % MELODY.length;
			const at = A.next - ac.currentTime;
			const n = MELODY[i];
			if (n >= 0) marimba(392 * Math.pow(2, SCALE[n] / 12), at, 0.16);
			if (i % 4 === 0) marimba(98 * Math.pow(2, SCALE[BASS[(i / 4) % BASS.length]] / 12), at, 0.2);
			A.step++;
			A.next += BEAT;
		}
	}

	function music(on, menu = false) {
		A.menu = menu;
		A.want = {on, menu};
		if (!A.ctx) return;
		const ac = ctx();
		if (!ac) return;
		const want = on && state.music;
		const level = want ? (menu ? 0.32 : 0.22) : 0;
		A.music.gain.cancelScheduledValues(ac.currentTime);
		A.music.gain.setTargetAtTime(level, ac.currentTime, 0.3);
		if (want && !A.playing) {
			A.playing = true;
			A.next = ac.currentTime + 0.1;
			A.timer = setInterval(schedule, 80);
		} else if (!want && A.playing) {
			setTimeout(() => {
				if (A.music.gain.value < 0.01) {
					A.playing = false;
					clearInterval(A.timer);
				}
			}, 1500);
		}
	}

	/* ---------- the voice ---------- */
	const CLIPS = () => (state.lang === 'ar' ? window.BB_VOICE_AR : window.BB_VOICE_EN) || {};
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
			const v = state.lang === 'ar' ? all.find((x) => /^ar/i.test(x.lang)) : all.find((x) => /^en/i.test(x.lang));
			const u = new SpeechSynthesisUtterance(text);
			u.lang = v ? v.lang : state.lang === 'ar' ? 'ar-SA' : 'en-US';
			if (v) u.voice = v;
			u.rate = 0.92;
			speechSynthesis.speak(u);
		} catch (err) {
			/* no voice on this device */
		}
	}

	function duck(seconds) {
		const ac = A.ctx;
		if (!ac || !A.playing) return;
		const g = A.music.gain;
		const level = A.menu ? 0.32 : 0.22;
		g.cancelScheduledValues(ac.currentTime);
		g.setTargetAtTime(0.06, ac.currentTime, 0.08);
		g.setTargetAtTime(level, ac.currentTime + seconds, 0.4);
	}

	function say(key) {
		if (!state.voice) return;
		const text = window.BB_WORDS.SAY[state.lang][key];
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
			voice.node = el;
			el.play().catch(() => {});
		};
		duck(1.8);
		if (!HTTP || !A.ctx) {
			playElement();

			return;
		}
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
		if (!HTTP || !A.ctx) return;
		const map = CLIPS();
		Object.values(window.BB_WORDS.SAY[state.lang]).forEach((text) => {
			if (map[text]) clipBuffer(`audio/${state.lang}/${map[text]}.mp3`).catch(() => {});
		});
	}

	BB.Sound = {
		state, sfx, say, stopVoice, preload, music,
		toggle(name) {
			state[name] = !state[name];
			if (name === 'sound') {
				write('paint-sound', state.sound ? 'on' : 'off');
				if (A.sfx) A.sfx.gain.value = state.sound ? 1 : 0;
			}
			if (name === 'music') {
				write('bb-music', state.music ? 'on' : 'off');
				music(true, A.menu);
			}
			if (name === 'voice') {
				write('bb-voice', state.voice ? 'on' : 'off');
				if (!state.voice) stopVoice();
			}

			return state[name];
		},
		setLang(l) {
			state.lang = l;
			write('paint-lang-v2', l);
			stopVoice();
			preload();
		}
	};
})();
