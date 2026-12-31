/* KC.UI: screens, words, toy-button feel, and the menu panels (missions, trophies, gifts, family, settings, heroes).
   KC.UI.show(screenId) switches screens; KC.UI.screen is the current one.
   Screen ids: loading, menu, heroes, missions, trophies, rewards, family, settings, confirm, hud, pause, over */
window.KC = window.KC || {};
(() => {
	const $ = (id) => document.getElementById(id);
	const S = () => KC.Store;
	const A = () => KC.Audio;
	const G = () => KC.Game;
	const icon = (n, cls = '') => '<img class="ic ' + cls + '" src="img/ui/' + n + '.svg" alt="" draggable="false">';
	const PANELS = ['missions', 'trophies', 'rewards', 'family', 'settings', 'confirm', 'wardrobe', 'levels'];
	// panes that live inside another screen's board: show('album') opens Trophies on its album tab
	const ALIAS = {album: ['trophies', 'album'], map: ['family', 'map'], daily: ['missions', 'daily']};
	const fmt = (n) => Math.floor(n || 0).toLocaleString('en-US');
	const reduced = matchMedia('(prefers-reduced-motion: reduce)');

	const t = (key) => KC.WORDS.t(key, S().settings.lang);

	const kids = () =>
		(KC.Kids && KC.Kids.list) || [
			{id: 'laith', color: '#c2334d', portrait: 'img/faces/laith.jpg'},
			{id: 'faris', color: '#ff5a3c', portrait: 'img/faces/faris.jpg'}
		];
	const kidOf = (id) => kids().find((k) => k.id === id) || kids()[0];
	const kidName = (id) => t('kid_' + id);

	function sfx(name, opts) {
		try {
			A() && A().sfx(name, opts);
		} catch (e) {}
	}
	function mode(m) {
		if (UI.mode === m) return;
		UI.mode = m;
		try {
			G() && G().setMode(m);
		} catch (e) {
			console.warn('setMode', e);
		}
	}

	/* ---------- words ---------- */
	function applyLang() {
		const lang = S().settings.lang;
		const html = document.documentElement;
		html.lang = lang;
		html.dir = lang === 'ar' ? 'rtl' : 'ltr';
		document.querySelectorAll('[data-t]').forEach((el) => (el.textContent = t(el.dataset.t)));
		document.querySelectorAll('[data-ta]').forEach((el) => el.setAttribute('aria-label', t(el.dataset.ta)));
		document.querySelectorAll('.rb:not([data-ta])').forEach((el) => {
			const cap = el.querySelector('.cap');
			if (cap) el.setAttribute('aria-label', cap.textContent);
		});
		document.title = t('title_a') + ' ' + t('title_b');
		if (UI.screen && RENDER[UI.screen]) RENDER[UI.screen]();
		menuStats();
	}

	/* ---------- screens ---------- */
	function show(id) {
		if (ALIAS[id]) {
			const [screen, pane] = ALIAS[id];
			if (UI.screen !== screen) show(screen);
			UI.tab && UI.tab(screen, pane);
			return;
		}
		const next = $(id);
		if (!next) return;
		const prev = UI.screen;
		if (prev === id) return;
		// a confirm sits over its panel, so that panel stays lit underneath
		document.querySelectorAll('.screen.on').forEach((s) => (id === 'confirm' && s.id === prev) || s.classList.remove('on'));
		UI.prevScreen = prev;
		UI.screen = id;
		document.body.dataset.screen = id;
		if (KC.Cam) KC.Cam.aside = id === 'wardrobe';   // the board takes half of a wide screen: the hero steps into the other half
		document.body.classList.toggle('dim', (PANELS.includes(id) && id !== 'wardrobe') || id === 'pause');
		if (UI.tab && next.querySelector('.tabs')) UI.tab(id);
		if (RENDER[id]) RENDER[id]();
		if (id === 'menu' || PANELS.includes(id)) mode('menu');
		if (id === 'menu') {
			try {
				A() && A().music('menu');
			} catch (e) {}
		}
		if (id === 'heroes') mode('showroom');
		next.classList.add('on');
		// keyboard users land on the main action
		const first = next.querySelector('[data-focus], #playBtn, #pickBtn, #resumeBtn, #againBtn, .close, button');
		if (first && document.activeElement && document.activeElement !== document.body) first.focus({preventScroll: true});
		if (KC.bus) KC.bus.emit('ui:screen', {id, prev});
	}

	function back() {
		sfx('back');
		const s = UI.screen;
		if (s === 'confirm') {
			$('confirm').classList.remove('on');
			UI.screen = 'settings';
			document.body.dataset.screen = 'settings';
			return;
		}
		if (s === 'heroes') {
			try {
				G() && G().setKid(S().kid);
			} catch (e) {}
		}
		show('menu');
	}

	/* ---------- the toy-button feel: sink on press, spring on release ---------- */
	function wirePress(root) {
		root.addEventListener('pointerdown', (e) => {
			const b = e.target.closest('.tb, .rb');
			if (!b) return;
			b.classList.add('down');
			const up = () => {
				b.classList.remove('down');
				if (!reduced.matches) {
					b.classList.remove('boing');
					void b.offsetWidth;
					b.classList.add('boing');
				}
				window.removeEventListener('pointerup', up);
				window.removeEventListener('pointercancel', up);
			};
			window.addEventListener('pointerup', up);
			window.addEventListener('pointercancel', up);
		});
		root.addEventListener('animationend', (e) => e.target.classList && e.target.classList.remove('boing'));
	}

	/* ---------- little helpers other screens use ---------- */
	function countUp(el, to, ms = 1200, from = 0, done) {
		if (reduced.matches || to <= from) {
			el.textContent = fmt(to);
			done && done();
			return;
		}
		const t0 = performance.now();
		const step = (now) => {
			const k = Math.min(1, (now - t0) / ms);
			const e = 1 - Math.pow(1 - k, 3);
			el.textContent = fmt(from + (to - from) * e);
			if (k < 1) requestAnimationFrame(step);
			else done && done();
		};
		requestAnimationFrame(step);
	}

	const popQ = [];
	let popBusy = false;
	function pop(iconName, title, sub) {
		popQ.push([iconName, title, sub]);
		if (!popBusy) nextPop();
	}
	function nextPop() {
		const next = popQ.shift();
		popBusy = !!next;
		if (!next) return;
		popOne(...next);
		setTimeout(nextPop, 2400);
	}
	function popOne(iconName, title, sub) {
		const p = document.createElement('div');
		p.className = 'pop';
		p.innerHTML = icon(iconName) + '<span><b></b><small></small></span>';
		p.querySelector('b').textContent = title;
		p.querySelector('small').textContent = sub || '';
		$('popper').appendChild(p);
		setTimeout(() => p.remove(), 3400);
	}

	function confetti(opts) {
		if (!window.confetti || reduced.matches) return;
		const colors = ['#ffc928', '#ff5a4e', '#16b3a8', '#8b6cff', '#ffffff', '#ff8fb1'];
		const o = Object.assign({particleCount: 90, spread: 75, origin: {x: 0.5, y: 0.6}, zIndex: 60, colors, shapes: ['circle', 'square', 'star'], scalar: 1.2}, opts);
		window.confetti(o);
	}

	function coinBurst(fromEl, n = 12) {
		if (reduced.matches) return;
		const r = fromEl.getBoundingClientRect();
		for (let i = 0; i < n; i++) {
			const c = document.createElement('img');
			c.src = 'img/ui/coin.svg';
			c.className = 'burst';
			c.alt = '';
			const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
			const d = 110 + Math.random() * 90;
			c.style.left = r.left + r.width / 2 - 22 + 'px';
			c.style.top = r.top + r.height * 0.45 - 22 + 'px';
			c.style.setProperty('--dx', Math.cos(a) * d + 'px');
			c.style.setProperty('--dy', Math.sin(a) * d - 60 + 'px');
			c.style.setProperty('--r', (Math.random() * 360 - 180).toFixed(0) + 'deg');
			c.style.animationDelay = i * 18 + 'ms';
			document.body.appendChild(c);
			setTimeout(() => c.remove(), 1300);
		}
	}

	/* ---------- menu numbers ---------- */
	function menuStats() {
		$('menuCoins').textContent = fmt(S().coins);
		$('menuBest').textContent = fmt(S().bestFor());
		$('multPip').textContent = 'x' + S().mult();
		$('giftDot').hidden = !S().giftReady();
		if (document.body.classList.contains('no3d')) $('menuKid').style.setProperty('--kid-img', 'url("' + kidOf(S().kid).portrait + '")');
	}

	/* ---------- mission rows (missions board, game over, toast) ---------- */
	function missionRow(m, tag = 'button') {
		const k = S().KIND[m.kind];
		const el = document.createElement(tag === 'button' ? 'li' : 'div');
		el.innerHTML =
			'<button class="mrow' + (m.done ? ' done' : '') + '" type="button"><span class="m-ic">' + icon(k.icon) + (m.done ? '<i class="tick">' + icon('check') + '</i>' : '') + '</span>' +
			'<span class="m-body"><span class="m-top"><span class="m-text"></span><span class="m-n num"></span></span>' +
			'<span class="bar-track"><i class="bar-fill"></i></span></span></button>';
		el.querySelector('.m-text').textContent = t(k.text);
		el.querySelector('.m-n').textContent = fmt(m.progress) + ' / ' + fmt(m.target);
		el.querySelector('.bar-fill').style.setProperty('--p', Math.min(1, m.progress / m.target));
		el.querySelector('.mrow').setAttribute('aria-label', t(k.text) + ' ' + m.progress + '/' + m.target);
		el.querySelector('.mrow').addEventListener('click', (e) => {
			sfx('click');
			bump(e.currentTarget.querySelector('.m-ic'));
		});
		return el;
	}

	// compact mission chip (game over): picture, bar, numbers
	function missionChip(m) {
		const k = S().KIND[m.kind];
		const li = document.createElement('li');
		li.className = 'mchip' + (m.done ? ' done' : '');
		li.innerHTML = '<span class="m-ic">' + icon(k.icon) + (m.done ? '<i class="tick">' + icon('check') + '</i>' : '') + '</span><span class="bar-track"><i class="bar-fill"></i></span><b class="num"></b>';
		li.querySelector('b').textContent = fmt(m.progress) + '/' + fmt(m.target);
		li.querySelector('.bar-fill').style.setProperty('--p', Math.min(1, m.progress / m.target));
		li.setAttribute('aria-label', t(k.text) + ' ' + m.progress + '/' + m.target);
		return li;
	}

	// a tapped picture wiggles: the answer to every tap, without sound or words
	function bump(el) {
		if (!el || reduced.matches) return;
		el.classList.remove('wiggle');
		void el.offsetWidth;
		el.classList.add('wiggle');
	}

	/* ---------- panels ---------- */
	const RENDER = {
		menu: menuStats,

		missions() {
			S().nextSetIfDone();
			const ms = S().missions;
			$('multBig').textContent = 'x' + S().mult();
			$('multSteps').innerHTML = ms.list.map((m) => icon('star', m.done ? 'on' : '')).join('');
			const list = $('mlist');
			list.innerHTML = '';
			ms.list.forEach((m) => list.appendChild(missionRow(m)));
		},

		trophies() {
			const won = S().achievements;
			const all = S().TROPHIES;
			$('tCount').textContent = Object.keys(won).length + '/' + all.length;
			const shelf = $('shelf');
			shelf.innerHTML = '';
			all.forEach((tr) => {
				const b = document.createElement('button');
				b.type = 'button';
				b.className = 'medal' + (won[tr.id] ? '' : ' locked');
				b.setAttribute('aria-label', t(tr.id) + (won[tr.id] ? '' : ', ' + t('locked')));
				b.innerHTML = '<span class="disc">' + icon(tr.icon) + (won[tr.id] ? '' : icon('lock', 'lock')) + '</span>';
				b.addEventListener('click', () => {
					shelf.querySelectorAll('.sel').forEach((x) => x.classList.remove('sel'));
					b.classList.add('sel');
					sfx(won[tr.id] ? 'achievement' : 'click');
					bump(b.querySelector('.disc'));
					$('tCaption').innerHTML = '';
					$('tCaption').append(t(tr.id));
					const sm = document.createElement('small');
					sm.textContent = won[tr.id] ? t('unlocked') : t('locked');
					$('tCaption').append(sm);
				});
				shelf.appendChild(b);
			});
			$('tCaption').textContent = '';
		},

		rewards() {
			const ready = S().giftReady();
			const box = $('giftBox');
			box.className = 'giftbox ' + (ready ? 'ready' : 'opened');
			box.disabled = !ready;
			box.setAttribute('aria-label', ready ? t('giftTap') : t('giftWait'));
			$('giftNote').textContent = ready ? t('giftTap') : t('giftWait');
			const day = S().giftDay();
			$('days').innerHTML = S()
				.GIFT.map((c, i) => {
					const d = i + 1;
					const st = d < day || (!ready && d === day) ? 'past' : d === day ? 'today' : 'future';
					return '<li class="' + st + '"><span class="d">' + icon(st === 'past' ? 'coin' : 'gift') + '</span><b class="num">' + c + '</b></li>';
				})
				.join('');
		},

		// a podium: each kid stands on a plinth as tall as their best run; last runs hang below as little flags
		family() {
			const best = S().best;
			const top = Math.max(0, ...kids().map((k) => best[k.id] || 0));
			const fam = $('fam');
			fam.innerHTML = '';
			kids().forEach((k, i) => {
				const runs = (S().runs[k.id] || []).slice(0, 3);
				const b = best[k.id] || 0;
				const col = document.createElement('div');
				col.className = 'kidcol';
				col.style.setProperty('--kid', k.color);
				col.style.setProperty('--h', top ? (0.35 + 0.65 * (b / top)).toFixed(3) : 0.35);
				col.style.animationDelay = i * 90 + 'ms';
				col.innerHTML =
					'<span class="face"><img alt="" src="' + k.portrait + '" draggable="false">' + (top > 0 && b === top ? icon('crown', 'crown') : '') + '</span>' +
					'<span class="plinth"><b class="kname"></b><span class="kbest">' + icon('star') + '<b class="num">' + fmt(b) + '</b></span></span>' +
					'<span class="flags">' + (runs.length ? runs.map((r) => '<i class="num">' + short(r.score) + '</i>').join('') : '<i class="none">' + icon('flag') + '</i>') + '</span>';
				col.querySelector('.kname').textContent = kidName(k.id);
				col.setAttribute('aria-label', kidName(k.id) + ' ' + t('best') + ' ' + b + (runs.length ? ', ' + t('lastRuns') + ' ' + runs.map((r) => r.score).join(', ') : ', ' + t('noRuns')));
				fam.appendChild(col);
			});
		},

		settings() {
			const s = S().settings;
			document.querySelectorAll('[data-lang]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.lang === s.lang)));
			document.querySelectorAll('[data-q]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.q === s.quality)));
			['shake', 'voice', 'assist'].forEach((k) => $(k + 'Sw').setAttribute('aria-checked', String(!!s[k])));
			syncSliders();
		},

		pause: () => syncSliders(),

		heroes() {
			UI.viewKid = S().kid;
			heroView(false);
		}
	};

	const short = (n) => (n >= 10000 ? Math.round(n / 1000) + 'k' : n >= 1000 ? (n / 1000).toFixed(1).replace('.0', '') + 'k' : String(n));

	function syncSliders() {
		document.querySelectorAll('.slider').forEach((sl) => {
			const v = S().settings[sl.dataset.set];
			sl.value = Math.round(v * 100);
			sl.style.setProperty('--v', v);
		});
	}

	/* ---------- heroes showroom ---------- */
	function heroView(animate) {
		const k = kidOf(UI.viewKid);
		const list = kids();
		const plate = $('kidPlate');
		plate.style.setProperty('--kid', k.color);
		$('kidName').textContent = kidName(k.id);
		const mine = k.id === S().kid;
		$('kidPicked').hidden = !mine;
		$('pickBtn').classList.toggle('chosen', mine);
		$('pickBtn').querySelector('b').textContent = mine ? t('picked') : t('thisIsMe');
		$('kidDots').innerHTML = list.map((x) => '<i class="' + (x.id === k.id ? 'on' : '') + '"></i>').join('');
		$('showImg').src = k.portrait;
		if (animate && !reduced.matches) {
			plate.classList.remove('swap');
			void plate.offsetWidth;
			plate.classList.add('swap');
		}
	}

	function stepKid(dir) {
		const list = kids();
		const i = list.findIndex((k) => k.id === UI.viewKid);
		UI.viewKid = list[(i + dir + list.length) % list.length].id;
		sfx('whoosh');
		try {
			G() && G().setKid(UI.viewKid);
		} catch (e) {}
		heroView(true);
	}

	function pickKid() {
		const id = UI.viewKid;
		const already = id === S().kid;
		S().kid = id;
		try {
			G() && G().setKid(id);
		} catch (e) {}
		UI.sendWardrobe && UI.sendWardrobe(id);
		heroView(true);
		if (already) return show('menu');
		sfx('select');
		confetti({origin: {x: 0.5, y: 0.75}, particleCount: 120});
		setTimeout(() => UI.screen === 'heroes' && show('menu'), 1500);
	}

	// swipe left/right anywhere on the showroom
	function wireSwipe() {
		let x0 = null;
		let y0 = 0;
		const el = $('heroes');
		el.addEventListener('pointerdown', (e) => {
			if (e.target.closest('button')) return;
			x0 = e.clientX;
			y0 = e.clientY;
		});
		el.addEventListener('pointerup', (e) => {
			if (x0 === null) return;
			const dx = e.clientX - x0;
			const dy = e.clientY - y0;
			x0 = null;
			if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) stepKid(dx < 0 ? 1 : -1);
		});
	}

	/* ---------- the daily gift ---------- */
	function openGift() {
		const box = $('giftBox');
		if (!S().giftReady() || box.classList.contains('shake') || box.classList.contains('open')) return;
		box.classList.remove('ready');
		box.classList.add('shake');
		$('giftNote').textContent = '';
		sfx('whoosh');
		setTimeout(
			() => {
				const coins = S().openGift();
				box.classList.remove('shake');
				box.classList.add('open');
				$('giftAmt').textContent = '+' + coins;
				sfx('reward');
				coinBurst(box, 16);
				confetti({origin: {x: 0.5, y: 0.45}, particleCount: 70});
				menuStats();
				setTimeout(() => {
					box.classList.remove('open');
					RENDER.rewards();
				}, 2300);
			},
			reduced.matches ? 0 : 520
		);
	}

	const UI = {
		screen: null,
		prevScreen: null,
		mode: null,
		viewKid: null,
		show,
		back,
		t,
		applyLang,
		render: (id) => RENDER[id] && RENDER[id](),
		RENDER,
		PANELS,
		countUp,
		pop,
		confetti,
		coinBurst,
		missionRow,
		missionChip,
		short: (n) => short(n),
		menuStats,
		syncSliders,
		stepKid,
		pickKid,
		openGift,
		sfx,
		bump,
		mode,
		kids,
		kidOf,
		kidName,
		icon,
		fmt,
		reduced,
		wirePress,
		wireSwipe
	};
	KC.UI = UI;
})();
