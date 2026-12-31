/* Kitty Chase boot + wiring: loading, buttons, keys, the run's events -> missions/trophies, game over.
   Works without the 3D engine (KC.Game) or audio (KC.Audio): the screens then stand over a painted sky. */
window.KC = window.KC || {};
(() => {
	const $ = (id) => document.getElementById(id);
	const UI = KC.UI;
	const S = KC.Store;
	const G = () => KC.Game;
	const A = () => KC.Audio;
	const call = (obj, fn, ...args) => {
		try {
			return obj && typeof obj[fn] === 'function' ? obj[fn](...args) : undefined;
		} catch (e) {
			console.warn('KC.' + fn, e);
		}
	};

	// tiny bus in case core.js is missing, so the screens still run
	if (!KC.bus) {
		const m = {};
		KC.bus = {
			on: (n, f) => (m[n] = m[n] || []).push(f),
			off: (n, f) => (m[n] = (m[n] || []).filter((x) => x !== f)),
			emit: (n, d) => (m[n] || []).slice().forEach((f) => f(d))
		};
	}
	const bus = KC.bus;
	const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

	function applySettings() {
		const s = S.settings;
		call(A(), 'setMusic', s.music);
		call(A(), 'setSfx', s.sfx);
		call(G(), 'settings', {quality: s.quality, shake: s.shake, reducedMotion: reducedMotion.matches});
	}

	/* ---------- loading ---------- */
	function progress(p) {
		p = Math.max(0, Math.min(1, p || 0));
		const bar = $('loadbar');
		bar.style.setProperty('--p', p);
		bar.setAttribute('aria-valuenow', Math.round(p * 100));
		$('lbPct').textContent = Math.round(p * 100) + '%';
		bar.querySelectorAll('.lb-prints i').forEach((el, i) => el.classList.toggle('on', p >= (i + 1) / 6));
	}

	// grow the screens on big displays: 1 on phones, up to 1.35 on tablets and desktops
	function fit() {
		const z = Math.max(1, Math.min(1.35, innerWidth / 480, innerHeight / 740));
		document.documentElement.style.setProperty('--z', z.toFixed(3));
	}
	addEventListener('resize', fit);

	function boot() {
		fit();
		UI.applyLang();
		applySettings();
		UI.wirePress(document);
		UI.wireSwipe();
		KC.HUD.wire(bus);
		UI.show('loading');
		const t0 = performance.now();
		const ready = () => setTimeout(() => {
			progress(1);
			setTimeout(() => UI.show('menu'), 260);
		}, Math.max(0, 700 - (performance.now() - t0)));
		const game = G();
		if (game && typeof game.init === 'function') {
			bus.on('load:progress', (d) => progress(d && d.p));
			let done = false;
			const finish = () => {
				if (done) return;
				done = true;
				call(game, 'setKid', S.kid);
				applySettings();
				UI.sendWardrobe();
				ready();
			};
			bus.on('load:done', finish);
			Promise.resolve()
				.then(() => game.init($('stage')))
				.then(finish, (e) => {
					console.warn('KC.Game.init failed; showing the screens without 3D', e);
					document.body.classList.add('no3d');
					done = true;
					ready();
				});
		} else {
			document.body.classList.add('no3d');
			// no engine: fill the bar so the screen still feels alive
			let p = 0;
			const fake = setInterval(() => {
				p += 0.18;
				progress(p);
				if (p >= 1) {
					clearInterval(fake);
					ready();
				}
			}, 90);
		}
		const fsOK = document.fullscreenEnabled || document.webkitFullscreenEnabled;
		$('fsBtn').hidden = !fsOK;
	}

	/* ---------- the run ---------- */
	let run = null; // {coins, before: missions snapshot}
	let level = null; // the adventure level being played; null: the endless chase

	function play(id) {
		level = id || null;
		call(A(), 'unlock');
		call(A(), 'music', 'run');
		call(A(), 'sfx', 'go');
		UI.show('hud');
		KC.HUD.start(level);
		if (G()) {
			UI.mode = 'run';
			call(G(), 'setKid', S.kid);
			call(G(), 'setLevel', level);
			call(G(), 'start');
		}
	}

	// replay from a finished or paused run: back to the town first, then go (start() is defined from menu)
	function replay() {
		if (G()) {
			call(G(), 'quit');
			UI.mode = 'menu';
		}
		call(A(), 'resume');
		play(level);
	}

	function pause() {
		if (UI.screen !== 'hud') return;
		if (G() && !G().paused) call(G(), 'pause');
		call(A(), 'suspend');
		UI.show('pause');
	}
	function resume() {
		if (UI.screen !== 'pause') return;
		if (G() && G().paused) call(G(), 'resume');
		call(A(), 'resume');
		UI.show('hud');
	}
	function home() {
		KC.HUD.stop();
		call(G(), 'quit');
		call(A(), 'resume');
		UI.mode = 'menu';
		UI.show('menu');
	}

	bus.on('run:start', () => {
		run = {coins: 0, missions: 0, surprises: 0, zones: 0, catches: 0, stickers: [], level: S.level().level};
		S.startRun(S.kid);
	});
	bus.on('pause', () => UI.screen === 'hud' && pause());
	bus.on('resume', () => UI.screen === 'pause' && resume());

	// every counted thing a kid does feeds the missions; a toast shows real steps forward
	function track(kind, n = 1) {
		const changed = S.track(kind, n);
		changed.forEach((m) => {
			if (m.done && m.progress - n < m.target && run) run.missions++;
			const q = m.target <= 5 ? 1 : Math.ceil(m.target / 4);
			const crossed = m.done || Math.floor(m.progress / q) > Math.floor((m.progress - n) / q);
			if (crossed && UI.screen === 'hud') KC.HUD.toast(m);
		});
	}
	bus.on('coin', (d) => {
		if (!run) run = {coins: 0};
		const total = d && typeof d.total === 'number' ? d.total : run.coins + 1;
		const delta = Math.max(0, total - run.coins);
		run.coins = total;
		if (delta) track('coins', delta);
	});
	bus.on('jump', () => track('jump'));
	bus.on('slide', () => track('slide'));
	bus.on('lane', () => track('lane'));
	bus.on('catspot', () => track('cat'));
	// surprises: the HUD shows them; here they count for missions, the album and XP
	bus.on('surprise', (d) => {
		if (!d) return;
		if (!run) run = {coins: 0, missions: 0, surprises: 0, zones: 0, catches: 0, stickers: []};
		run.surprises++;
		if (d.kind === 'gift') {
			track('gift');
			if (S.STICKERS.includes(d.id) && S.addSticker(d.id)) run.stickers.push(d.id);
			if (S.STICKERS.includes(d.id)) track('sticker');
		} else if (d.kind === 'gem') track('gem');
		else if (d.kind === 'sticker') {
			if (S.addSticker(d.id)) run.stickers.push(d.id);
			track('sticker');
		}
		S.checkTrophies();
	});
	bus.on('ui:nameDone', () => track('name'));
	bus.on('ui:zone', (d) => {
		if (d && d.isNew && run) run.zones++;
		if (d && d.isNew) track('zone');
		S.checkTrophies();
	});
	let lastCatch = 0;
	const onCatch = () => {
		if (performance.now() - lastCatch < 3000) return;
		lastCatch = performance.now();
		if (run) run.catches++;
		track('catch');
		S.checkTrophies();
	};
	bus.on('catCaught', onCatch);
	bus.on('challenge', (d) => d && /^(win|done|won)$/.test(d.state) && onCatch());
	bus.on('powerup:start', (d) => {
		if (!d) return;
		track('power');
		track(d.id);
	});

	// the adventure: what is new goes on the game-over strip, and the trophies look again
	const found = (icon, label) => {
		if (run) (run.finds = run.finds || []).push({icon, label});
		S.checkTrophies();
	};
	bus.on('realm', (d) => d.isNew && found('w-' + d.id, UI.t('w_' + d.id)));
	bus.on('questDone', (d) => d.buddy !== 'cat' && found(d.buddy, UI.t('b_name_' + d.buddy)));
	bus.on('boss', (d) => d.win && d.id !== 'dino' && G().adventure().bosses[d.id] === 1 && found(d.id, UI.t('a_' + d.id)));

	bus.on('gameover', ended);
	bus.on('level', (d) => d.state === 'done' && ended(Object.assign({distance: G().stats.distance, level: d.id}, d)));
	function ended(d) {
		d = d || {};
		const kid = d.kid || S.kid;
		const score = Math.floor(d.score || 0);
		const res = S.recordRun({kid, score, coins: d.coins || 0, distance: Math.floor(d.distance || 0), level: d.level});
		const r = run || {missions: 0, surprises: 0, zones: 0, catches: 0, stickers: []};
		// XP: every run moves the level bar; missions, surprises, new places and catching the kitty move it more
		const xp = Math.round((d.distance || 0) / 4 + (d.coins || 0) / (d.level ? 3 : 1) + r.missions * 60 + r.surprises * 20 + r.zones * 40 + r.catches * 50 + (d.n || 0) * 60 + 10);
		const before = S.level();
		const lv = S.addXP(xp);
		lv.before = before;
		lv.xp = xp;
		lv.stickers = r.stickers.slice();
		lv.finds = r.finds || [];
		const prize = d.level && S.win(d.level);
		if (prize) {
			S.wear(prize.id, kid);
			lv.unlocks.push(prize);
		}
		run = null;
		KC.HUD.stop();
		call(A(), 'music', 'over');
		const isBest = score > 0 && (d.newBest || res.isBest);
		// let the kid's cuddle with the cat start before the board slides up
		// (a finished level first plays its ending: the monkey gives the hat back)
		setTimeout(() => showOver(score, d, isBest, kid, lv), d.level ? 4600 : reducedMotion.matches ? 300 : 1300);
	}

	// the XP bar fills; on a level up the star pops and what it opened shows below with the new stickers
	function showXP(lv) {
		const fill = $('xpFill');
		const L = lv.before;
		$('xpLvl').textContent = L.level;
		$('xpGain').textContent = '+' + UI.fmt(lv.xp);
		fill.style.transition = 'none';
		fill.style.setProperty('--p', (L.into / L.need).toFixed(3));
		void fill.offsetWidth;
		fill.style.transition = '';
		const up = lv.gained.length > 0;
		setTimeout(() => fill.style.setProperty('--p', up ? 1 : (lv.after.into / lv.after.need).toFixed(3)), 120);
		if (up)
			setTimeout(() => {
				$('xpLvl').textContent = lv.after.level;
				UI.bump($('xpRow').querySelector('.lvl-star'));
				$('xpRow').classList.add('up');
				fill.style.transition = 'none';
				fill.style.setProperty('--p', (lv.after.into / lv.after.need).toFixed(3));
				UI.sfx('record');
				UI.confetti({particleCount: 120, spread: 110, origin: {x: 0.5, y: 0.5}});
				$('xpGain').textContent = UI.t('levelUp');
				$('xpRow').setAttribute('aria-label', UI.t('levelUp') + ' ' + UI.t('level') + ' ' + lv.after.level);
			}, 1000);
	}
	function showNew(lv) {
		const box = $('newStuff');
		// picture first: an album badge before new stickers, a wardrobe badge before newly opened clothes
		const groups = [
			{kind: 'map', label: UI.t('map'), list: lv.finds},
			{kind: 'album', label: UI.t('newSticker'), list: lv.stickers.map((id) => ({icon: 'stickers/' + id, label: UI.t('st_' + id)}))},
			{kind: 'wardrobe', label: UI.t('newItems'), list: lv.unlocks.map((x) => ({icon: 'w/' + x.id, label: UI.t('s_' + x.slot)}))}
		].filter((g) => g.list.length);
		box.hidden = !groups.length;
		if (!groups.length) return;
		let n = 0;
		box.innerHTML = groups
			.map((g) => '<span class="ns-kind">' + UI.icon(g.kind) + '</span><span class="ns-row">' + g.list.map((x) => '<i class="ns" style="animation-delay:' + (0.5 + n++ * 0.15) + 's">' + UI.icon(x.icon) + '</i>').join('') + '</span>')
			.join('');
		box.setAttribute('aria-label', groups.map((g) => g.label + ': ' + g.list.map((x) => x.label).join(', ')).join('. '));
		box.setAttribute('role', 'img');
		setTimeout(() => {
			UI.sfx('achievement');
			UI.confetti({particleCount: 70, spread: 80, origin: {x: 0.5, y: 0.6}});
		}, 600);
	}

	function showOver(score, d, isBest, kid, lv) {
		if (UI.screen !== 'hud' && UI.screen !== 'pause') return;
		$('recordStamp').hidden = true;
		$('bestLine').hidden = isBest;
		$('finalScore').textContent = '0';
		$('overCoins').textContent = UI.fmt(d.coins);
		$('overDist').textContent = UI.fmt(d.distance);
		const rec = d.level && G().adventure().levels[d.level];
		$('overBest').textContent = UI.fmt(rec ? rec.best : S.bestFor(kid));
		$('overWord').textContent = UI.t(rec ? 'levelWon' : 'greatRun');
		$('overStars').hidden = !rec;
		$('over').classList.toggle('level', !!rec);
		if (rec) UI.stars($('overStars'), d.stars, ['', d.golds + '/3', Math.min(d.tricks, d.need) + '/' + d.need]);
		$('harderBtn').hidden = !(rec && d.n === 3 && G().profile() < 3);
		const list = $('overMissions');
		list.innerHTML = '';
		S.missions.list.forEach((m) => list.appendChild(UI.missionChip(m)));
		$('xpRow').classList.remove('up');
		UI.show('over');
		if (lv) {
			showXP(lv);
			showNew(lv);
		}
		UI.countUp($('finalScore'), score, 1300, 0, () => {
			if (isBest) {
				const st = $('recordStamp');
				$('bestLine').hidden = true;
				st.hidden = false;
				st.classList.remove('show');
				void st.offsetWidth;
				st.classList.add('show');
				UI.sfx('record');
				UI.confetti({particleCount: 140, spread: 100, origin: {x: 0.5, y: 0.35}});
			} else UI.sfx('reward');
			S.nextSetIfDone();
		});
	}

	/* ---------- store news: trophies and a bigger multiplier ---------- */
	S.on((name, d) => {
		if (name === 'trophy') {
			UI.sfx('achievement');
			// mid-run the small corner signboard says it, so the lanes and the score stay clear
			if (UI.screen === 'hud') KC.HUD.note({icon: d.icon, title: UI.t('newTrophy'), sub: UI.t(d.id)});
			else UI.pop(d.icon, UI.t('newTrophy'), UI.t(d.id));
		}
		if (name === 'missionSet') {
			UI.pop('x2', UI.t('multUp'), 'x' + d);
			UI.menuStats();
		}
		if (name === 'coins') UI.menuStats();
		if (name === 'wardrobe') UI.sendWardrobe(d.kid);
		if (name === 'dailyStep' && UI.screen === 'hud') KC.HUD.toast(d);
		if (name === 'daily') {
			UI.sfx('record');
			UI.pop('calendar', UI.t('dailyDone'), '+' + d.coins);
			UI.confetti({particleCount: 100, spread: 90, origin: {x: 0.5, y: 0.3}});
			UI.menuStats();
		}
	});

	// his close-up (a tap on the hero): the buttons step aside, the next tap is for him
	KC.bus.on('face', (d) => document.body.classList.toggle('face', d.on));

	/* ---------- buttons ---------- */
	const ACT = {
		play,
		levels: () => UI.show('levels'),
		goLevel: () => play(UI.levelId),
		harder() {
			G().adventure().profile = G().profile() + 1;
			S.save();
			replay();
		},
		again: replay,
		restart: replay,
		home,
		pause,
		resume,
		changeHero() {
			KC.HUD.stop();
			call(G(), 'quit');
			UI.mode = 'menu';
			UI.show('heroes');
		},
		heroes: () => UI.show('heroes'),
		missions: () => UI.show('missions'),
		trophies: () => UI.show('trophies'),
		rewards: () => UI.show('rewards'),
		family: () => UI.show('family'),
		settings: () => UI.show('settings'),
		wardrobe: () => UI.show('wardrobe'),
		album: () => UI.show('album'),
		map: () => UI.show('map'),
		daily: () => UI.show('daily'),
		// back to the app's list of games; stop sound and the 3D loop first
		exit() {
			KC.HUD.stop();
			call(G(), 'quit');
			call(A(), 'music', null);
			location.href = '../index.html';
		},
		back: () => UI.back(),
		prevKid: () => UI.stepKid(-1),
		nextKid: () => UI.stepKid(1),
		pickKid: () => UI.pickKid(),
		openGift: () => UI.openGift(),
		askReset: () => UI.show('confirm'),
		doReset() {
			S.reset();
			UI.applyLang();
			UI.back();
			UI.render('settings');
			UI.sfx('back');
		},
		fullscreen() {
			const d = document;
			const el = d.documentElement;
			if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d);
			else call(el, el.requestFullscreen ? 'requestFullscreen' : 'webkitRequestFullscreen');
		}
	};
	const QUIET = {back: 1, pickKid: 1, openGift: 1, prevKid: 1, nextKid: 1};
	document.addEventListener('click', (e) => {
		const b = e.target.closest('[data-act]');
		if (!b || b.disabled) return;
		call(A(), 'unlock');
		if (!QUIET[b.dataset.act]) UI.sfx('click');
		ACT[b.dataset.act] && ACT[b.dataset.act]();
	});
	// folder tabs inside boards, and the wardrobe's main button
	document.addEventListener('click', (e) => {
		const tb = e.target.closest('.tab[data-tab]');
		if (!tb) return;
		UI.sfx('click');
		UI.tab(tb.closest('.screen').id, tb.dataset.tab);
	});
	$('wardAct').addEventListener('click', () => UI.wardrobeAct());

	// settings controls (the pause board shares the sliders)
	document.querySelectorAll('.slider').forEach((sl) =>
		sl.addEventListener('input', () => {
			const v = sl.value / 100;
			S.settings[sl.dataset.set] = v;
			S.save();
			UI.syncSliders();
			call(A(), sl.dataset.set === 'music' ? 'setMusic' : 'setSfx', v);
		})
	);
	document.querySelectorAll('.slider').forEach((sl) => sl.addEventListener('change', () => sl.dataset.set === 'sfx' && UI.sfx('coin')));
	document.querySelectorAll('[data-lang]').forEach((b) =>
		b.addEventListener('click', () => {
			S.settings.lang = b.dataset.lang;
			S.save();
			UI.sfx('select');
			UI.applyLang();
		})
	);
	document.querySelectorAll('[data-q]').forEach((b) =>
		b.addEventListener('click', () => {
			S.settings.quality = b.dataset.q;
			S.save();
			UI.sfx('select');
			applySettings();
			UI.render('settings');
		})
	);
	// erasing everything needs a long press (a filling ring), so a small child can't wipe the family's scores by tapping
	(() => {
		const btn = $('resetYes');
		let timer = 0;
		const start = (e) => {
			if (e.type === 'keydown' && (e.repeat || (e.key !== 'Enter' && e.key !== ' '))) return;
			e.preventDefault();
			btn.classList.add('holding');
			timer = setTimeout(() => {
				btn.classList.remove('holding');
				ACT.doReset();
			}, 1400);
		};
		const stop = () => {
			clearTimeout(timer);
			btn.classList.remove('holding');
		};
		btn.addEventListener('pointerdown', start);
		btn.addEventListener('keydown', start);
		['pointerup', 'pointerleave', 'pointercancel', 'keyup', 'blur'].forEach((ev) => btn.addEventListener(ev, stop));
	})();

	['shake', 'voice', 'assist'].forEach((k) =>
		$(k + 'Sw').addEventListener('click', () => {
			S.settings[k] = !S.settings[k];
			S.save();
			UI.sfx('click');
			applySettings();
			UI.render('settings');
		})
	);

	/* ---------- keys: Enter plays, Esc pauses or goes back, arrows browse heroes ---------- */
	document.addEventListener('keydown', (e) => {
		const s = UI.screen;
		if (e.key === 'Enter' && !e.repeat) {
			const act = {menu: 'play', levels: 'goLevel', over: 'again', heroes: 'pickKid', pause: 'resume'}[s];
			// a focused button handles Enter itself
			if (act && !(document.activeElement && document.activeElement.closest('button, input'))) {
				e.preventDefault();
				ACT[act]();
			}
		} else if (e.key === 'Escape') {
			// the engine may handle Esc itself during a run; check after it has had its turn
			setTimeout(() => {
				if (UI.screen === 'hud') pause();
				else if (UI.screen === 'pause') resume();
				else if (['heroes', 'missions', 'trophies', 'rewards', 'family', 'settings', 'confirm', 'wardrobe', 'levels'].includes(UI.screen)) UI.back();
			}, 0);
		} else if (s === 'heroes' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
			UI.stepKid(e.key === 'ArrowLeft' ? -1 : 1);
		}
	});

	// leaving the app mid-run pauses it
	document.addEventListener('visibilitychange', () => document.hidden && UI.screen === 'hud' && pause());

	/* ---------- no page zoom, scroll, bounce or long-press menus while playing ---------- */
	['gesturestart', 'gesturechange', 'dblclick', 'contextmenu'].forEach((ev) => document.addEventListener(ev, (e) => e.preventDefault()));
	document.addEventListener(
		'touchmove',
		(e) => {
			if (e.touches.length > 1 || !e.target.closest('.shelf, .slider')) e.preventDefault();
		},
		{passive: false}
	);
	let lastTouch = 0;
	document.addEventListener(
		'touchend',
		(e) => {
			const now = e.timeStamp;
			if (now - lastTouch < 320 && !e.target.closest('button, input')) e.preventDefault();
			lastTouch = now;
		},
		{passive: false}
	);

	boot();
})();
