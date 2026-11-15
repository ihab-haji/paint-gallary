/* Freeze Dash: the page. Starts the 3D stage and runs the screens around the race:
   title (robot friends race by themselves behind it) -> who plays -> each round: fly-in, "tap to get ready", 3, 2, 1, GO,
   the race, the podium and stars -> after three rounds (three arenas, each a little sneakier) the champion.
   Also pause, language, sound, music, voice, keyboard keys for testing, and personal best times. */
(function () {
	'use strict';
	const RL = window.RL;
	const K = window.Kit3D;
	const W = window.RL_WORDS;
	const S = RL.Sound;
	const PP = window.PartyPlayers;
	const Hud = RL.Hud;
	const $ = (id) => document.getElementById(id);
	const ROUNDS = 3;
	const LANES = 8;

	/* ---------- the stage and the shared effects ---------- */
	const stage = new K.Stage($('stage'), {background: '#9fdcff', fov: 42, maxRatio: 1.75});
	const fx = {parts: new K.Particles(stage, {max: 900}), confetti: new K.Confetti(stage, {max: 400})};

	/* ---------- saved choices ---------- */
	const read = (key, fallback) => {
		try {
			return JSON.parse(localStorage.getItem(key)) || fallback;
		} catch (err) {
			return fallback;
		}
	};
	const save = (key, value) => {
		try {
			localStorage.setItem(key, JSON.stringify(value));
		} catch (err) {
			/* private mode */
		}
	};
	const settings = read('rl-settings-v1', {});
	if (settings.diff !== 'tricky') settings.diff = 'easy';
	const best = read('rl-best-v1', {}); // the fastest finish per player seat, in seconds

	/* ---------- words ---------- */
	const lang = () => S.state.lang;
	const ui = (key) => W.UI[lang()][key] || W.UI.en[key] || '';
	const num = (n, d = 0) => (lang() === 'ar' ? Number(n).toLocaleString('ar-EG', {minimumFractionDigits: d, maximumFractionDigits: d}) : Number(n).toFixed(d));

	function applyLang() {
		document.documentElement.lang = lang();
		document.documentElement.dir = lang() === 'ar' ? 'rtl' : 'ltr';
		document.querySelectorAll('[data-t]').forEach((el) => (el.textContent = ui(el.dataset.t)));
		document.title = `${W.UI.ar.title} · ${W.UI.en.title}`;
		if (picker) picker.setLang(lang());
	}

	function applyToggles() {
		$('soundBtn').classList.toggle('off', !S.state.sound);
		$('musicBtn').classList.toggle('off', !S.state.music);
		$('voiceBtn').classList.toggle('off', !S.state.voice);
		document.querySelectorAll('#diffSeg .seg-btn').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.diff === settings.diff)));
	}

	/* ---------- screens ---------- */
	function phase(name) {
		const keep = ['light-green', 'light-red', 'watching'].filter((c) => document.body.classList.contains(c));
		document.body.className = [name, ...(name === 'racing' ? keep : [])].join(' ');
		$('start').classList.toggle('active', name === 'at-start');
		$('lobby').classList.toggle('active', name === 'at-lobby');
	}

	let race = null;
	let match = null;
	let picker = null;
	let attractTimer = 0;

	const HEROES = window.PartyHeroes.LIST;
	const pickHero = () => HEROES[Math.floor(Math.random() * HEROES.length)];

	function attract() {
		clearTimeout(attractTimer);
		const cast = Array.from({length: LANES}, (_, i) => ({id: `b${i}`, human: false, hero: pickHero()}));
		race = new RL.Race(stage, fx, {cast, round: Math.floor(Math.random() * 3), diff: 'tricky', attract: true, lang: lang()});
		race.onEvent = (ev) => {
			if (ev.type === 'over') attractTimer = setTimeout(() => match || attract(), 2600);
		};
	}

	function toStart() {
		match = null;
		S.stopVoice();
		$('resultOverlay').classList.add('hidden');
		$('pauseOverlay').classList.add('hidden');
		stage.paused = false;
		if (!race || !race.attract) attract();
		phase('at-start');
		S.music(true, {menu: true});
	}

	function toLobby() {
		phase('at-lobby');
		if (!picker) picker = PP.picker($('players'), {lang: lang(), max: 4, tap: (on) => S.sfx.join(on)});
		else picker.setLang(lang());
		S.say('who');
	}

	/* ---------- a match: three rounds ---------- */
	function startMatch() {
		clearTimeout(attractTimer);
		const people = PP.active(4);
		const humans = people.map((p, i) => ({id: p.id, human: true, color: p.color, hero: PP.heroOf(p), name: PP.nameOf(p, lang()), img: PP.img(p), corner: i}));
		const used = new Set(humans.map((h) => h.hero));
		const bots = Array.from({length: LANES - humans.length}, (_, i) => {
			const free = HEROES.filter((h) => !used.has(h));
			return {id: `b${i}`, human: false, hero: free.length && i < free.length ? free[i] : pickHero()};
		});
		match = {round: 0, humans, bots, stars: new Map([...humans, ...bots].map((c) => [c.id, 0]))};
		S.preload();
		startRound();
	}

	function startRound() {
		const m = match;
		$('resultOverlay').classList.add('hidden');
		clearInterval(nextTimer);
		const cast = [...m.humans, ...m.bots];
		race = new RL.Race(stage, fx, {cast, round: m.round, diff: settings.diff, lang: lang()});
		race.onEvent = onRaceEvent;
		phase('racing');
		Hud.dots(m.round, ROUNDS);
		Hud.left(LANES, LANES);
		Hud.light('count', '');
		Hud.rail.build(cast.map((c) => ({id: c.id, color: c.human ? c.color : race.byId.get(c.id).color, me: c.human, img: c.img})));
		Hud.pads.build(m.humans, onHold);
		Hud.roundCard(`${ui('round')} ${num(m.round + 1)} ${ui('of')} ${num(ROUNDS)}`, ui(race.theme));
		S.music(true);
		S.say(m.round === 0 ? 'howto' : m.round === ROUNDS - 1 ? 'lastRound' : 'round2');
		race.onIntroDone = readyCheck;
		m.ready = new Set();
		m.held = new Set();
	}

	// before every race: each player taps their own button (it teaches the button, and nobody starts before they look)
	function readyCheck() {
		if (!race || race.state !== 'intro') return;
		race.ready();
		match.humans.forEach((h) => {
			Hud.pads.set(h.id, 'waiting', true);
			Hud.pads.say(h.id, ui('tapMe'));
			if (match.round === 0) Hud.pads.set(h.id, 'hint', true);
		});
		Hud.light('count', ui('tapMe'));
		$('startNowBtn').classList.remove('hidden');
		S.say('ready');
	}

	function markReady(id) {
		const m = match;
		if (!m || m.ready.has(id) || !race || race.state !== 'ready') return;
		m.ready.add(id);
		S.sfx.ready(m.ready.size - 1);
		Hud.pads.set(id, 'waiting', false);
		Hud.pads.set(id, 'ready', true);
		Hud.pads.say(id, ui('ready'), 1200);
		if (m.ready.size >= m.humans.length) setTimeout(go, 650);
	}

	function go() {
		if (!race || race.state !== 'ready') return;
		$('startNowBtn').classList.add('hidden');
		Hud.pads.all('waiting', false);
		Hud.pads.all('ready', false);
		match.humans.forEach((h) => Hud.pads.hush(h.id));
		race.go();
		// anyone already holding their button is running from GO
		match.held.forEach((id) => race.hold(id, true));
	}

	function onHold(id, held) {
		if (!match) return;
		if (held) match.held.add(id);
		else match.held.delete(id);
		if (held) S.unlock();
		if (race && race.state === 'ready' && held) markReady(id);
		if (race) race.hold(id, held);
		// the first time they hold on green, the finger hint has done its job
		if (held && race && race.state === 'race' && race.ref.light === 'green') Hud.pads.set(id, 'hint', false);
	}

	function onRaceEvent(ev) {
		const m = match;
		if (!m) return;
		switch (ev.type) {
			case 'count':
				Hud.light('count', num(ev.n));
				break;
			case 'turnback':
				Hud.light('green', ui('green'));
				document.body.classList.remove('watching');
				break;
			case 'dash':
				Hud.light('green', ui('green'));
				document.body.classList.remove('watching');
				break;
			case 'red':
				Hud.light('red', ui('red'));
				break;
			case 'scan':
				document.body.classList.add('watching');
				break;
			case 'caught':
				// out of this race: the button goes grey, the "Out!" bubble stays, one fewer runner
				Hud.rail.caught(ev.id);
				Hud.left(ev.left, LANES);
				if (m.humans.some((h) => h.id === ev.id)) {
					Hud.pads.set(ev.id, 'out', true);
					Hud.pads.set(ev.id, 'held', false);
					Hud.pads.say(ev.id, ui('oops'));
				}
				break;
			case 'finish':
				if (m.humans.some((h) => h.id === ev.id)) {
					Hud.pads.set(ev.id, 'done', true);
					Hud.pads.set(ev.id, 'hint', false);
					const prev = best[ev.id];
					if (!prev || ev.time < prev) {
						best[ev.id] = Math.round(ev.time * 10) / 10;
						m.newBest = m.newBest || new Set();
						m.newBest.add(ev.id);
						save('rl-best-v1', best);
					}
					m.times = m.times || new Map();
					m.times.set(ev.id, ev.time);
				}
				break;
			case 'over':
				document.body.classList.remove('watching');
				roundOver(ev.ranking);
				break;
			default:
				break;
		}
	}

	/* ---------- results ---------- */
	let nextTimer = 0;
	const STAR_FOR = [3, 2, 1];

	function rowFor(id, {place, stars, time}) {
		const h = match.humans.find((x) => x.id === id);
		const c = race.byId.get(id);
		const li = document.createElement('li');
		li.className = `rank${h ? ' me' : ' bot'}${place <= 3 ? ' top' : ''}`;
		li.style.setProperty('--c', h ? h.color : c.color);
		const who = h ? `<img src="${h.img}" alt="">` : Hud.ICON.bot(c.color);
		const starsHtml = stars ? `${Hud.ICON.star}<span>${num(stars)}</span>` : '';
		const timeHtml = time ? `<span class="t">${num(time, 1)}${ui('sec')}</span>` : '';
		const bestHtml = h && match.newBest && match.newBest.has(id) && time ? `<span class="best">${ui('best')}</span>` : '';
		li.innerHTML = `<span class="place">${num(place)}</span><span class="who">${who}</span><b></b><span class="meta">${bestHtml}${timeHtml}${starsHtml}</span>`;
		li.querySelector('b').textContent = h ? h.name : ui('robot');

		return li;
	}

	function roundOver(ranking) {
		const m = match;
		ranking.slice(0, 3).forEach((id, i) => m.stars.set(id, m.stars.get(id) + STAR_FOR[i]));
		Hud.pads.releaseAll();
		const last = m.round >= ROUNDS - 1;
		setTimeout(() => {
			if (match !== m) return;
			const side = lang() === 'ar' ? -1 : 1;
			// the final podium ranks the whole match by stars; a round's podium by finish order
			const order = last ? [...m.stars.entries()].sort((a, b) => b[1] - a[1] || ranking.indexOf(a[0]) - ranking.indexOf(b[0])).map((e) => e[0]) : ranking;
			race.podium(order.slice(0, 3), side);
			S.sfx.fanfare();
			S.music(true, {menu: true});
			showResults(order, ranking, last);
		}, 1400);
	}

	function showResults(order, ranking, last) {
		const m = match;
		const list = $('ranks');
		list.innerHTML = '';
		// the top three, plus every player who isn't in it
		const shown = order.filter((id, i) => i < 3 || m.humans.some((h) => h.id === id)).slice(0, 7);
		shown.forEach((id, i) => {
			const row = rowFor(id, {place: order.indexOf(id) + 1, stars: last ? m.stars.get(id) : STAR_FOR[ranking.indexOf(id)] || 0, time: !last && m.times && m.times.get(id)});
			row.style.animationDelay = `${0.2 + i * 0.09}s`;
			list.appendChild(row);
		});
		const top = order[0];
		const topHuman = m.humans.find((h) => h.id === top);
		const topStars = m.stars.get(top);
		const tie = last && m.humans.length > 1 && m.humans.filter((h) => m.stars.get(h.id) === topStars).length > 1 && topHuman;
		$('resultTitle').textContent = last ? (tie ? ui('champion') : `${topHuman ? topHuman.name : ui('robot')} · ${ui('champion')}`) : `${ui('roundWin')}: ${topHuman ? topHuman.name : ui('robot')}`;
		$('resultOverlay').classList.remove('hidden');
		document.body.classList.add('results');
		if (last) {
			S.say(tie ? 'tie' : 'champion');
			$('nextRing').classList.add('off');
			$('nextIn').textContent = ui('again');
		} else {
			if (m.newBest && m.newBest.size) setTimeout(() => match === m && S.say('best'), 1800);
			$('nextRing').classList.remove('off');
			let left = 8;
			const tick = () => {
				$('nextIn').textContent = ui('nextIn').replace('{n}', num(left));
				$('nextRing').style.setProperty('--f', String(left / 8));
				if (left-- <= 0) nextRound();
			};
			tick();
			nextTimer = setInterval(() => !document.body.classList.contains('paused') && tick(), 1000);
		}
		m.newBest = null;
		m.times = null;
	}

	function nextRound() {
		clearInterval(nextTimer);
		if (!match) return;
		if (match.round >= ROUNDS - 1) {
			S.say('again');
			startMatch();

			return;
		}
		match.round++;
		startRound();
	}

	/* ---------- pause ---------- */
	function pause() {
		if (!document.body.classList.contains('racing') || document.body.classList.contains('paused')) return;
		Hud.pads.releaseAll();
		stage.releaseAll();
		stage.paused = true;
		S.music(false);
		S.song(-1);
		document.body.classList.add('paused');
		$('pauseOverlay').classList.remove('hidden');
		$('volume').value = Math.round(S.state.volume * 100);
		S.say('paused');
	}

	function resume() {
		$('pauseOverlay').classList.add('hidden');
		document.body.classList.remove('paused');
		stage.paused = false;
		S.music(true, {menu: race && race.state === 'podium'});
	}

	/* ---------- every frame ---------- */
	stage.onFrame = (dt) => {
		if (!race) return;
		race.update(dt);
		if (match && race.ref) Hud.rail.update(race.cast.map((c) => ({id: c.id, p: c.p || 0})), race.ref.L);
	};

	/* ---------- one player alone: the whole screen is their button too ---------- */
	const screenFingers = new Set();
	stage.pointer = {
		down(p) {
			if (!match || match.humans.length !== 1 || !document.body.classList.contains('racing')) return;
			screenFingers.add(p.id);
			Hud.pads.press(match.humans[0].id, true);
		},
		up(p) {
			if (!screenFingers.delete(p.id) || screenFingers.size || !match) return;
			Hud.pads.press(match.humans[0].id, false);
		}
	};

	/* ---------- keys (for testing on a computer): each corner has its own ---------- */
	const KEYS = [['Space', 'KeyA'], ['Enter', 'KeyL', 'ArrowUp'], ['KeyQ'], ['KeyP']];
	const keyDown = new Set();
	addEventListener('keydown', (e) => {
		if (e.code === 'Escape') {
			if (document.body.classList.contains('paused')) resume();
			else pause();

			return;
		}
		const seat = KEYS.findIndex((list) => list.includes(e.code));
		if (seat < 0 || !match || !match.humans[seat] || !document.body.classList.contains('racing')) return;
		e.preventDefault();
		if (keyDown.has(e.code)) return;
		keyDown.add(e.code);
		Hud.pads.press(match.humans[seat].id, true);
	});
	addEventListener('keyup', (e) => {
		if (!keyDown.delete(e.code)) return;
		const seat = KEYS.findIndex((list) => list.includes(e.code));
		if (match && match.humans[seat]) Hud.pads.press(match.humans[seat].id, false);
	});
	document.addEventListener('visibilitychange', () => document.hidden && pause());
	addEventListener('blur', () => Hud.pads.releaseAll());

	/* ---------- buttons ---------- */
	const tap = (id, fn) => $(id).addEventListener('click', () => {
		S.unlock();
		S.sfx.tap();
		fn();
	});
	tap('playBtn', toLobby);
	tap('backBtn', () => phase('at-start'));
	tap('goBtn', startMatch);
	tap('startNowBtn', go);
	tap('pauseBtn', pause);
	tap('resumeBtn', resume);
	tap('restartBtn', () => {
		resume();
		startMatch();
	});
	tap('menuBtn', toStart);
	tap('resultMenuBtn', toStart);
	tap('againBtn', nextRound);
	$('homeBtn').addEventListener('click', () => (location.href = '../index.html'));
	tap('langBtn', () => {
		S.setLang(lang() === 'ar' ? 'en' : 'ar');
		applyLang();
		if (match) match.humans.forEach((h) => (h.name = PP.nameOf(PP.PEOPLE.find((p) => p.id === h.id), lang())));
	});
	tap('soundBtn', () => {
		S.setSound(!S.state.sound);
		applyToggles();
	});
	tap('musicBtn', () => {
		S.setMusic(!S.state.music);
		applyToggles();
	});
	tap('voiceBtn', () => {
		S.setVoice(!S.state.voice);
		applyToggles();
	});
	document.querySelectorAll('#diffSeg .seg-btn').forEach((b) =>
		b.addEventListener('click', () => {
			settings.diff = b.dataset.diff;
			save('rl-settings-v1', settings);
			S.sfx.tap();
			applyToggles();
		}));
	$('volume').addEventListener('input', (e) => S.setVolume(e.target.value / 100));
	window.addEventListener('pp-hero', () => picker && picker.setLang(lang()));

	/* ---------- go ---------- */
	applyLang();
	applyToggles();
	attract();
	phase('at-start');
	S.music(true, {menu: true});
	RL.debug = {stage, race: () => race, match: () => match};
})();
