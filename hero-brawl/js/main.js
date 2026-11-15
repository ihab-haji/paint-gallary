/* Hero Brawl: the page. Title -> choose your hero -> VERSUS -> best of three rounds against Hulk -> result.
   The arena never stops: behind the menus Hulk flexes centre stage and the two brothers warm up in front of him.
   In a fight, the brother who isn't playing cheers from the ringside.
   Settings (hero, Hulk's strength, the boys' names) are remembered; the language is shared with the app. */
(function () {
	'use strict';
	const HB = window.HB;
	const K = window.Kit3D;
	const T = K.THREE;
	const $ = (id) => document.getElementById(id);
	const KEY = 'hero-brawl-v1';
	const PHOTOS = {little: 'img/little.jpg', big: 'img/big.jpg'};
	const GIANT_FACE = 'img/hulk.webp';

	const saved = (() => {
		try {
			return JSON.parse(localStorage.getItem(KEY)) || {};
		} catch (err) {
			return {};
		}
	})();
	const state = {
		lang: (() => {
			try {
				return localStorage.getItem('paint-lang-v2') === 'en' ? 'en' : 'ar';
			} catch (err) {
				return 'ar';
			}
		})(),
		hero: saved.hero === 'little' ? 'little' : 'big',
		level: saved.level === 'strong' ? 'strong' : 'easy',
		names: saved.names && typeof saved.names === 'object' ? saved.names : {}
	};
	const persist = () => {
		try {
			localStorage.setItem(KEY, JSON.stringify({hero: state.hero, level: state.level, names: state.names}));
		} catch (err) {
			/* private mode */
		}
	};
	const t = (key) => HB.WORDS.t(key, state.lang);
	const nameOf = (id) => (state.names[id] && state.names[id].trim()) || t(id);

	/* ---------- the 3D world ---------- */
	const stage = new K.Stage($('stage'), {background: '#c8607a', fov: 32});
	const arena = HB.buildArena(stage);
	const fx = new HB.FX(stage);
	const rigs = {little: HB.buildKid('little'), big: HB.buildKid('big')};
	const giant = HB.buildGiant();
	[rigs.little, rigs.big, giant].forEach((r) => stage.world.add(r.root));

	// menu puppets: a rig, a pose, its own clock
	const puppets = [
		{rig: rigs.little, pose: 'relax', t: 0, set: P(-1.75, 0.7, 0.35, 1.25)},
		{rig: rigs.big, pose: 'relax', t: 0, set: P(1.75, 0.7, -0.35, 1.25)},
		{rig: giant, pose: 'flex', t: 0, set: P(0, -2.4, 0, 1), giant: true}
	];

	function P(x, z, yaw, s) {
		return {x, z, yaw, s};
	}

	function placePuppets() {
		puppets.forEach((p) => {
			p.rig.root.position.set(p.set.x, 0, p.set.z);
			p.rig.root.rotation.set(0, p.set.yaw, 0);
			p.rig.root.scale.setScalar(p.set.s);
			p.rig.root.visible = true;
			p.rig.body.rotation.x = 0;
			p.rig.body.position.y = 0;
			p.rig.set((p.giant ? HB.Poses.giant : HB.Poses.kid)[p.pose]({t: 0, u: 0, w: 0}, p.rig.dim));
		});
	}

	function menuTick(dt, real) {
		puppets.forEach((p) => {
			p.t += dt;
			const lib = p.giant ? HB.Poses.giant : HB.Poses.kid;
			p.rig.apply(lib[p.pose]({t: p.t, u: 0, w: 0}, p.rig.dim), dt, 8);
			p.rig.face.gaze(0, p.giant ? -0.1 : 0.1);
			p.rig.face.update(dt, stage.time);
		});
		// the camera drifts slowly; in "choose your hero" it comes down to the boys
		const sel = document.body.classList.contains('at-select');
		const a = Math.sin(stage.time * 0.12) * 0.32;
		const d = sel ? 5.4 : 8.2;
		const h = sel ? 1.45 : 2.0;
		const look = new T.Vector3(0, sel ? 1.05 : 1.55, sel ? 0.4 : -0.6);
		const pos = new T.Vector3(Math.sin(a) * d, h, look.z + Math.cos(a) * d);
		const k = 1 - Math.exp(-2.2 * real);
		stage.camLook.lerp(look, k);
		stage.camBase.lerp(pos, k);
	}

	/* ---------- the fight ---------- */
	let match = null;
	let fan = null; // the brother cheering at the ringside
	const hud = new HB.Hud({
		press: (a) => match && match.press(a),
		hold: (d, on) => match && match.hold(d, on)
	});

	function onMatch(ev, data) {
		if (ev === 'hp') hud.hp(data);
		else if (ev === 'meter') hud.meter(data);
		else if (ev === 'hit') {
			hud.hit(data.who);
			if (fan && data.who === 'giant' && data.power >= 1) fan.cheer = 1.2;
		} else if (ev === 'hint') hud.hint(data, match ? -match.kid.f : -1);
		else if (ev === 'round') hud.banner(t('round')(data), 'round');
		else if (ev === 'fight') hud.banner(t('fight'), 'fight');
		else if (ev === 'super') flash();
		else if (ev === 'ko') {
			hud.hint(null);
			hud.banner(t('ko'), 'ko');
			flash();
			if (fan) fan.cheer = data.winner === 'kid' ? 4 : 0;
		} else if (ev === 'roundEnd') {
			hud.pips(data.wins);
			if (!data.done) stage.later(0.6, () => match && match.startRound());
		} else if (ev === 'matchEnd') {
			stage.later(0.6, () => showResult(data.winner));
		}
	}

	function flash() {
		const f = $('flash');
		f.classList.remove('go');
		void f.offsetWidth;
		f.classList.add('go');
	}

	function startMatch() {
		endMatch();
		const kid = rigs[state.hero];
		const other = rigs[state.hero === 'big' ? 'little' : 'big'];
		puppets.forEach((p) => (p.rig.root.visible = false));
		kid.root.visible = true;
		giant.root.visible = true;
		kid.body.rotation.x = 0;
		giant.body.rotation.x = 0;
		match = new HB.Match(stage, arena, fx, kid, giant, {level: state.level, lang: state.lang, on: onMatch});
		// the other brother watches from the ringside, by the corner post
		fan = {rig: other, t: 0, cheer: 0};
		other.root.visible = true;
		other.root.scale.setScalar(1.2);
		other.root.position.set(-7.6, 0, -2.6);
		other.root.rotation.set(0, Math.atan2(7.6, 2.6) * 0.8, 0);
		hud.setNames(nameOf(state.hero), t('giant'));
		hud.setFaces(PHOTOS[state.hero], GIANT_FACE);
		hud.reset();
		hud.pips({kid: 0, giant: 0});
		document.querySelectorAll('.screen').forEach((sc) => sc.classList.remove('active'));
		document.body.className = 'fighting';
		HB.Sound.startBeat();
		match.startRound();
	}

	function endMatch() {
		if (match) {
			match.dispose();
			match = null;
		}
		fan = null;
		[rigs.little, rigs.big, giant].forEach((r) => {
			if (!r.root.parent) stage.world.add(r.root);
		});
		stage.timeScale = 1;
		stage.paused = false;
		hud.hint(null);
	}

	function fanTick(dt) {
		if (!fan) return;
		fan.t += dt;
		fan.cheer = Math.max(0, fan.cheer - dt);
		const pose = fan.cheer > 0 ? HB.Poses.kid.win : HB.Poses.kid.relax;
		fan.rig.apply(pose({t: fan.t, u: 0, w: 0}, fan.rig.dim), dt, 10);
		fan.rig.face.mood(fan.cheer > 0 ? 'happy' : 'calm');
		fan.rig.face.gaze(0.4, 0.2);
		fan.rig.face.update(dt, stage.time);
	}

	/* ---------- screens ---------- */
	function show(id) {
		document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
		document.body.className = id === 'start' ? 'at-start' : id === 'select' ? 'at-select' : '';
	}

	function toMenu(screen = 'start') {
		endMatch();
		HB.Sound.stopBeat();
		['pauseOverlay', 'resultOverlay', 'versus'].forEach((id) => $(id).classList.add('hidden'));
		puppets.forEach((p) => (p.pose = p.giant ? 'flex' : 'relax'));
		placePuppets();
		show(screen);
		if (screen === 'select') pickHero(state.hero, false);
	}

	function buildHeroes() {
		const box = $('heroes');
		box.innerHTML = '';
		['little', 'big'].forEach((id) => {
			const c = document.createElement('div');
			c.className = 'hero-card';
			c.style.setProperty('--c', HB.KIDS[id].color);
			c.setAttribute('role', 'radio');
			c.tabIndex = 0;
			c.dataset.hero = id;
			c.innerHTML = `
				<span class="tick" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>
				<button class="rename" type="button" aria-label="${t('rename')}"><svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg></button>
				<img class="photo" src="${PHOTOS[id]}" alt="">
				<b class="name"></b>`;
			c.querySelector('.name').textContent = nameOf(id);
			c.addEventListener('click', (e) => {
				if (e.target.closest('.rename')) return;
				pickHero(id, true);
			});
			c.addEventListener('keydown', (e) => {
				if (e.key === 'Enter' || e.key === ' ') pickHero(id, true);
			});
			c.querySelector('.rename').addEventListener('click', () => {
				const v = prompt(t('rename'), nameOf(id));
				if (v === null) return;
				state.names[id] = v.trim().slice(0, 18);
				persist();
				c.querySelector('.name').textContent = nameOf(id);
			});
			box.appendChild(c);
		});
	}

	function pickHero(id, loud) {
		state.hero = id;
		persist();
		document.querySelectorAll('.hero-card').forEach((c) => {
			const on = c.dataset.hero === id;
			c.classList.toggle('on', on);
			c.setAttribute('aria-checked', on);
		});
		puppets.forEach((p) => {
			if (p.giant) return;
			const on = p.rig === rigs[id];
			p.pose = on ? 'thumbs' : 'relax';
			p.rig.face.mood(on ? 'grin' : 'calm');
		});
		if (loud) {
			HB.Sound.play('ready');
			const p = puppets.find((q) => q.rig === rigs[id]);
			p.pose = 'win';
			p.rig.face.mood('happy');
			stage.later(1.1, () => {
				if (p.pose === 'win') {
					p.pose = 'thumbs';
					p.rig.face.mood('grin');
				}
			});
		}
	}

	function pickLevel(lv) {
		state.level = lv;
		persist();
		document.querySelectorAll('#levelSeg .seg-btn').forEach((b) => b.setAttribute('aria-checked', b.dataset.level === lv));
	}

	function versus() {
		HB.Sound.unlock();
		const v = $('versus');
		$('vsHeroImg').src = PHOTOS[state.hero];
		$('vsGiantImg').src = GIANT_FACE;
		$('vsHeroName').textContent = nameOf(state.hero);
		$('vsGiantName').textContent = t('giant');
		$('vsHero').style.background = `linear-gradient(135deg, ${HB.KIDS[state.hero].color}, #2a1f4f)`;
		v.classList.remove('hidden');
		document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
		document.body.className = '';
		HB.Sound.play('vs');
		HB.Sound.crowd(0.14);
		setTimeout(() => {
			v.classList.add('hidden');
			startMatch();
		}, 2300);
	}

	function showResult(winner) {
		HB.Sound.stopBeat();
		const win = winner === 'kid';
		$('resultFace').src = win ? PHOTOS[state.hero] : GIANT_FACE;
		$('resultTitle').textContent = win ? t('youWin') : t('tryAgain');
		$('resultOverlay').querySelector('.card').classList.toggle('win', win);
		const pips = $('resultPips');
		pips.innerHTML = '';
		const order = [];
		for (let i = 0; i < match.wins.kid; i++) order.push('kid');
		for (let i = 0; i < match.wins.giant; i++) order.push('giant');
		order.forEach((w) => {
			const i = document.createElement('i');
			i.className = w;
			pips.appendChild(i);
		});
		$('resultOverlay').classList.remove('hidden');
		document.body.classList.add('over');
		hud.hint(null);
		HB.Sound.play(win ? 'win' : 'grunt');
		HB.Sound.say(win ? 'win' : 'lose', state.lang);
		if (win) fx.confetti(match.kid.x, 3, 0);
	}

	function pause(on) {
		if (!match || match.phase === 'over') return;
		stage.paused = on;
		document.body.classList.toggle('paused', on);
		$('pauseOverlay').classList.toggle('hidden', !on);
		if (on) {
			match.hold('left', false);
			match.hold('right', false);
			HB.Sound.stopBeat();
		} else {
			HB.Sound.startBeat();
		}
	}

	/* ---------- language, sound ---------- */
	function applyLang() {
		const lang = state.lang;
		document.documentElement.lang = lang;
		document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
		document.querySelectorAll('[data-t]').forEach((el) => {
			const v = t(el.dataset.t);
			if (typeof v === 'string') el.textContent = v;
		});
		buildHeroes();
		pickHero(state.hero, false);
		if (match) {
			match.lang = lang;
			hud.setNames(nameOf(state.hero), t('giant'));
		}
	}

	function syncToggles() {
		$('soundBtn').classList.toggle('off', HB.Sound.mute());
		$('musicBtn').classList.toggle('off', !HB.Sound.music());
		$('volume').value = Math.round(HB.Sound.volume() * 100);
	}

	/* ---------- wiring ---------- */
	addEventListener('pointerdown', () => HB.Sound.unlock(), {capture: true});
	$('playBtn').addEventListener('click', () => {
		HB.Sound.unlock();
		HB.Sound.play('tap');
		HB.Sound.say('choose', state.lang);
		toMenu('select');
	});
	$('backBtn').addEventListener('click', () => {
		HB.Sound.play('tap');
		toMenu('start');
	});
	$('goBtn').addEventListener('click', () => {
		HB.Sound.play('tap');
		versus();
	});
	document.querySelectorAll('#levelSeg .seg-btn').forEach((b) => b.addEventListener('click', () => {
		HB.Sound.play('tap');
		pickLevel(b.dataset.level);
	}));
	$('homeBtn').addEventListener('click', () => {
		HB.Sound.play('tap');
		location.href = '../index.html';
	});
	$('langBtn').addEventListener('click', () => {
		state.lang = state.lang === 'ar' ? 'en' : 'ar';
		try {
			localStorage.setItem('paint-lang-v2', state.lang);
		} catch (err) {
			/* private mode */
		}
		HB.Sound.play('tap');
		applyLang();
	});
	$('soundBtn').addEventListener('click', () => {
		HB.Sound.mute(!HB.Sound.mute());
		syncToggles();
	});
	$('musicBtn').addEventListener('click', () => {
		HB.Sound.music(!HB.Sound.music());
		syncToggles();
	});
	$('volume').addEventListener('input', (e) => HB.Sound.volume(e.target.value / 100));
	$('pauseBtn').addEventListener('click', () => pause(true));
	$('resumeBtn').addEventListener('click', () => pause(false));
	$('restartBtn').addEventListener('click', () => {
		$('pauseOverlay').classList.add('hidden');
		document.body.classList.remove('paused');
		startMatch();
	});
	$('menuBtn').addEventListener('click', () => toMenu('start'));
	$('againBtn').addEventListener('click', () => {
		$('resultOverlay').classList.add('hidden');
		HB.Sound.play('tap');
		versus();
	});
	$('changeBtn').addEventListener('click', () => {
		HB.Sound.play('tap');
		toMenu('select');
	});
	$('resultMenuBtn').addEventListener('click', () => toMenu('start'));
	addEventListener('keydown', (e) => {
		if (e.key === 'Escape' && match) pause(!stage.paused);
	});
	document.addEventListener('visibilitychange', () => {
		if (document.hidden && match && match.phase === 'fight') pause(true);
	});

	stage.onFrame = (dt, time, real) => {
		arena.update(dt, time);
		fx.update(dt, time);
		if (stage.paused) return;
		if (match) {
			match.update(dt, real);
			match.camera(dt, real);
			fanTick(dt);
			const k = match.kid;
			hud.track(stage, new T.Vector3(k.x, k.y + k.rig.dim.H * HB.KID_SCALE + 0.35, 0));
		} else {
			menuTick(dt, real);
		}
	};

	// test hooks (headless checks): ?auto=fight starts a fight straight away
	window.HB_APP = {state, startMatch, toMenu, get match() {
		return match;
	}, stage};

	applyLang();
	pickLevel(state.level);
	syncToggles();
	placePuppets();
	stage.camBase.set(0, 2.0, 8.2);
	stage.camLook.set(0, 1.55, -0.6);
	const q = new URLSearchParams(location.search);
	if (q.get('auto') === 'fight') startMatch();
	else if (q.get('auto') === 'select') toMenu('select');
})();
