/* KC.HUD: the in-run overlay. Score, coins, multiplier and power-up timers hug the top corners and the
   edge so the three lanes stay clear. Reads KC.Game.stats once per frame and only touches the DOM
   when a shown value changes. Also: mission toasts and the first-run swipe teacher. */
window.KC = window.KC || {};
(() => {
	const $ = (id) => document.getElementById(id);
	const UI = () => KC.UI;
	const POWER = {
		magnet: {icon: 'magnet', c: '#ff5a4e'},
		superJump: {icon: 'sneakers', c: '#16b3a8'},
		shield: {icon: 'shield', c: '#3fb6ff'},
		flight: {icon: 'balloons', c: '#ffc928'},
		x2: {icon: 'x2', c: '#8b6cff'},
		boost: {icon: 'skates', c: '#ff8a3d'},
		fish: {icon: 'fish', c: '#ff9a4d'},
		challenge: {icon: 'cat', c: '#ff5a4e'}
	};
	const TUT = {
		left: {icon: 'arrow-left', word: 'swipeLeft'},
		right: {icon: 'arrow-right', word: 'swipeRight'},
		jump: {icon: 'arrow-up', word: 'swipeUp'},
		slide: {icon: 'arrow-down', word: 'swipeDown'},
		done: {icon: 'star', word: 'greatJob'}
	};

	let raf = 0;
	const shown = {score: -1, coins: -1, mult: -1, kilo: 0};
	const chips = new Map();
	let toastQ = [];
	let toastBusy = false;
	let tutStep = null;
	let tutTimer = 0;
	// timers the UI keeps itself (kitty-helper fish, catch-the-kitty challenge): id -> {end, dur}
	const local = new Map();
	const race = {best: 0, passed: false, shown: -1};
	let word = '';
	let lit = [];
	let bannerQ = [];
	let bannerBusy = false;
	// the adventure row: hearts, and what is being collected in this world (or the boss's bells)
	const QICON = {fish: 'fish', egg: 'egg', gear: 'cog', bell: 'bell'};
	const HINT = {pit: 'arrow-up', raft: 'raft', wind: 'wind', chased: 'ball', spring: 'spring', drop: 'drop', tiny: 'tiny', giant: 'giant', maze: 'lanes', dino: 'dino', portal: 'portal', moon: 'moon', jet: 'jetpack', cart: 'cart', octo: 'octo', robot: 'robot',
		cross: 'fcart', catcart: 'cat', park: 'fcart', hop: 'orange', machine: 'button', follow: 'melon', slip: 'banana', topple: 'crates', chain: 'button', copycat: 'robot', awning: 'zone-market', pizza: 'pizza', frisbee: 'pizza', bubble: 'shield', ducks: 'duck', duck: 'duck'};
	const BELLS = 2; // enough to win a boss over (game.js onMark)
	let hearts = -1;
	let quest = null;
	let bells = -1; // -1: no boss around
	let oops = 0;
	let lvl = null; // in an adventure level: its last 'level' event
	const GAG = {hatThief: ['monkey', 'h_hat'], ride1: ['cart', 'h_ride_1'], ride2: ['cat', 'h_ride_2'], ride3: ['monkey', 'h_ride_3']};

	function frame() {
		raf = requestAnimationFrame(frame);
		const st = KC.Game && KC.Game.stats;
		if (!st) return;
		const score = Math.floor(st.score || 0);
		if (score !== shown.score) {
			shown.score = score;
			$('hudScore').textContent = UI().fmt(score);
			const kilo = Math.floor(score / 1000);
			if (kilo > shown.kilo) bounce($('hudScore'), 'tick');
			shown.kilo = kilo;
		}
		const coins = st.coins || 0;
		if (coins !== shown.coins) {
			shown.coins = coins;
			$('hudCoins').textContent = UI().fmt(coins);
		}
		if (st.hearts !== hearts) heartsRow(st.hearts, st.maxHearts);
		const mult = st.mult || 1;
		if (mult !== shown.mult) {
			if (shown.mult > 0) bounce($('hudMult'), 'up');
			shown.mult = mult;
			$('hudMult').firstElementChild.textContent = 'x' + mult;
		}
		const now = performance.now();
		const extra = [];
		local.forEach((v, id) => {
			const left = (v.end - now) / 1000;
			if (left <= 0) local.delete(id);
			else extra.push({id, left, dur: v.dur});
		});
		powers((st.powerups || []).concat(extra));
		if (lvl) $('race').style.setProperty('--p', (st.progress || 0).toFixed(3));
		else raceTick(st.distance || 0);
	}

	/* ---------- the adventure: hearts, collecting, the choice of roads, first-time hints, bosses ---------- */
	function heartsRow(n, max) {
		const el = $('hearts');
		const lost = n < hearts;
		if (el.children.length !== max) el.innerHTML = Array(max).fill(UI().icon('heart')).join('');
		[...el.children].forEach((h, i) => {
			if (hearts >= 0 && i === (lost ? n : n - 1)) bounce(h, lost ? 'lose' : 'gain');
			h.classList.toggle('off', i >= n);
		});
		el.setAttribute('aria-label', UI().t('heartsLbl') + ' ' + n + '/' + max);
		hearts = n;
	}
	function questRow(pop) {
		const el = $('quest');
		const q = bells >= 0 ? {kind: 'bell', got: Math.min(bells, BELLS), need: BELLS} : quest;
		el.hidden = !q;
		if (!q) return;
		if (el.dataset.kind !== q.kind || el.children.length !== q.need) {
			el.dataset.kind = q.kind;
			el.innerHTML = Array(q.need).fill(UI().icon(QICON[q.kind])).join('');
		}
		[...el.children].forEach((x, i) => x.classList.toggle('off', i >= q.got));
		if (pop && q.got) bounce(el.children[q.got - 1], 'gain');
		el.setAttribute('aria-label', UI().t('q_' + q.kind) + ' ' + q.got + '/' + q.need);
	}
	/* ---------- an adventure level: its acts, golden pineapples and chain reactions ---------- */
	function row(el, pic, got, need, label, pop) {
		el.hidden = false;
		if (el.children.length !== need) el.innerHTML = Array(need).fill(UI().icon(pic)).join('');
		[...el.children].forEach((x, i) => x.classList.toggle('off', i >= got));
		if (pop && got && got <= need) bounce(el.children[got - 1], 'gain');
		el.setAttribute('aria-label', UI().t(label) + ' ' + Math.min(got, need) + '/' + need);
	}
	function level(d) {
		lvl = d;
		row($('quest'), 'pineapple', d.golds, 3, 'st_gold', d.state === 'gold');
		row($('tricks'), 'button', d.tricks, d.need, 'st_trick', d.state === 'trick');
		if (d.state === 'act') cue('zone-market', d.act ? 'v_act_' + d.act : 'v_lv_' + d.id, 'zone');
		else if (d.state === 'rescue') cue('shield', 'v_rescue');
		else if (d.state === 'gold') say('v_gold');
		else if (d.state === 'done') {
			$('race').style.setProperty('--p', 1);
			cue('party', 'v_won', 'gold');
			UI().confetti({particleCount: 120, spread: 100, origin: {x: 0.5, y: 0.3}});
		}
	}
	const say = (id, force) => KC.Audio && KC.Audio.say && KC.Audio.say(id, force);
	// a picture, a short line for parents, and the same line spoken; it goes to the front: it is about what comes next
	function cue(icon, key, cls) {
		bannerQ.length = 0;
		banner({icon, title: UI().t(key), cls: 'hint ' + (cls || ''), ms: 2600});
		say(key, true);
	}
	function hint(d) {
		if (d.id === 'behind') return cue('ball', 'h_chased', 'coral');
		if (HINT[d.mech] && d.mech !== 'chased' && d.mech !== 'octo' && d.mech !== 'robot') cue(HINT[d.mech], 'h_' + d.mech);
	}
	function fork(d) {
		const el = $('fork');
		[...el.children].forEach((x, i) => (x.querySelector('.fk-pic').innerHTML = UI().icon('w-' + d.opts[i])));
		el.hidden = false;
		void el.offsetWidth;
		el.classList.add('show');
		bannerQ.length = 0;
		say('v_fork_' + d.opts.join('_'), true);
	}
	function forkOff() {
		$('fork').classList.remove('show');
		setTimeout(() => ($('fork').hidden = !$('fork').classList.contains('show')), 300);
	}
	function realm(d) {
		$('gateVeil').classList.remove('on');
		forkOff();
		bells = -1;
		bannerQ.length = 0;
		banner({icon: 'w-' + d.id, title: UI().t('w_' + d.id), sub: d.isNew ? UI().t('newWorld') : '', cls: d.isNew ? 'zone new' : 'zone'});
		say('v_' + d.id, true);
	}
	function boss(d) {
		if (d.id === 'dino') return;
		if (!d.phase) {
			bells = -1;
			questRow();
			banner({icon: d.win ? d.id : 'heart', title: UI().t(d.win ? 'v_bossWin' : 'v_bossLose'), cls: d.win ? 'gold hint' : 'hint'});
			return say(d.win ? 'v_bossWin' : 'v_bossLose', true);
		}
		if (d.phase === 1) {
			bells = 0;
			questRow();
			cue(d.id, 'h_' + d.id, 'coral');
		} else if (d.phase === 2) cue(d.id === 'robot' ? 'bell' : d.id, 'h_' + d.id + '_2', 'coral');
	}
	function questDone(d) {
		const key = 'v_' + d.kind;
		banner({icon: d.buddy, title: UI().t(key), sub: d.buddy === 'cat' ? '' : UI().t('newFriend'), cls: 'gold hint', ms: 2800});
		say(key, true);
		UI().confetti({particleCount: 80, spread: 80, origin: {x: 0.5, y: 0.25}});
	}

	/* ---------- race to the best distance: the kid's face slides toward the crown ---------- */
	function raceStart() {
		const kid = KC.Store.kid;
		$('raceGoal').src = 'img/ui/' + (lvl ? 'flag' : 'crown') + '.svg';
		$('race').classList.toggle('acts', !!lvl);
		race.best = (KC.Store.bestDist || {})[kid] || 0;
		race.passed = false;
		race.shown = -1;
		const el = $('race');
		el.hidden = !lvl && race.best < 50;
		if (lvl) {
			race.best = 0;
			$('raceN').textContent = '';
			el.setAttribute('aria-label', UI().t('lv_' + lvl.id));
		}
		el.classList.remove('passed');
		$('raceFace').src = UI().kidOf(kid).portrait;
		el.style.setProperty('--kid', UI().kidOf(kid).color);
	}
	function raceTick(dist) {
		if (!race.best || $('race').hidden) return;
		const left = Math.max(0, Math.ceil(race.best - dist));
		if (left === race.shown) return;
		race.shown = left;
		$('race').style.setProperty('--p', Math.min(1, dist / race.best).toFixed(3));
		$('raceN').textContent = left > 0 ? UI().fmt(left) + ' m' : '';
		$('race').setAttribute('aria-label', left + ' m ' + UI().t('toBeat'));
		if (left === 0) bestPassed();
	}
	function bestPassed() {
		if (race.passed) return;
		race.passed = true;
		$('race').classList.add('passed');
		banner({icon: 'crown', title: UI().t('newBest'), cls: 'gold'});
		UI().sfx('record');
		UI().confetti({particleCount: 60, spread: 70, origin: {x: 0.5, y: 0.2}});
	}

	/* ---------- the kid's name in letters: each one found lights a tile ---------- */
	function lettersStart(w) {
		word = String(w || '').toUpperCase();
		lit = word.split('').map(() => false);
		const el = $('letters');
		el.hidden = !word;
		el.classList.remove('full');
		el.innerHTML = word
			.split('')
			.map((c) => '<i class="lt num">' + c + '</i>')
			.join('');
		el.setAttribute('aria-label', UI().t('m_name'));
	}
	function letters(d) {
		const L = (d && d.letters) || {};
		if (L.word && String(L.word).toUpperCase() !== word) lettersStart(L.word);
		if (!word) return;
		const got = Array.isArray(L.got) ? L.got : [];
		const next = word.split('').map(() => false);
		// got may list indices, flags per letter, or the letters themselves (matched left to right)
		const used = new Set();
		got.forEach((g, i) => {
			if (typeof g === 'number') next[g] = true;
			else if (g === true) next[i] = true;
			else if (typeof g === 'string') {
				const k = word.split('').findIndex((c, j) => c === g.toUpperCase() && !used.has(j));
				if (k >= 0) {
					used.add(k);
					next[k] = true;
				}
			}
		});
		if (!got.length && d && d.id) {
			const k = word.split('').findIndex((c, j) => c === String(d.id).toUpperCase() && !lit[j]);
			if (k >= 0) next.splice(0, next.length, ...lit.map((v, j) => v || j === k));
		}
		const tiles = $('letters').children;
		next.forEach((on, i) => {
			if (on && !lit[i]) bounce(tiles[i], 'on');
			tiles[i].classList.toggle('lit', on);
		});
		const was = lit.every(Boolean);
		lit = next;
		if (!was && lit.length && lit.every(Boolean)) {
			$('letters').classList.add('full');
			banner({icon: 'party', title: UI().t('nameDone'), cls: 'gold'});
			UI().sfx('reward');
			UI().confetti({particleCount: 120, spread: 100, origin: {x: 0.5, y: 0.25}});
			if (KC.bus) KC.bus.emit('ui:nameDone', {word});
		} else UI().sfx('pop');
	}

	/* ---------- banner: a big signboard for places, the kitty challenge and records (top centre, brief) ---------- */
	function banner(b) {
		bannerQ.push(b);
		if (!bannerBusy) nextBanner();
	}
	function nextBanner() {
		const b = bannerQ.shift();
		const el = $('banner');
		if (!b) {
			bannerBusy = false;
			return;
		}
		bannerBusy = true;
		el.className = 'banner ' + (b.cls || '');
		el.innerHTML = '<span class="bn-pic">' + UI().icon(b.icon) + '</span><span class="bn-text"><b></b>' + (b.sub ? '<small></small>' : '') + '</span>';
		el.querySelector('b').textContent = b.title;
		if (b.sub) el.querySelector('small').textContent = b.sub;
		void el.offsetWidth;
		el.classList.add('show');
		setTimeout(() => {
			el.classList.remove('show');
			setTimeout(nextBanner, 380);
		}, b.ms || 2200);
	}

	/* ---------- surprises the engine hands out ---------- */
	function surprise(d) {
		if (!d) return;
		const t = UI().t;
		if (d.kind === 'letter') return letters(d);
		if (d.kind === 'gem') {
			bounce($('hudCoinLine'), 'sparkle');
			plus($('hudCoinLine'), d.value);
			UI().sfx('pop');
			return;
		}
		if (d.kind === 'fish') {
			const dur = +d.value > 0 ? +d.value : 8;
			local.set('fish', {end: performance.now() + dur * 1000, dur});
			return note({icon: 'fish', title: t('fish')});
		}
		if (d.kind === 'sticker') return note({icon: 'stickers/' + d.id, title: t('newSticker'), sub: t('st_' + d.id), cls: 'sticker'});
		if (d.kind === 'gift') {
			if (POWER[d.id]) return note({icon: POWER[d.id].icon, title: t('surprise'), sub: t('p_' + d.id)});
			if (KC.Store.STICKERS.includes(d.id)) return note({icon: 'stickers/' + d.id, title: t('surprise'), sub: t('st_' + d.id), cls: 'sticker'});
			plus($('hudCoinLine'), d.value);
			return note({icon: 'coin', title: t('surprise'), sub: '+' + UI().fmt(d.value || 0)});
		}
		if (d.kind === 'event') {
			const w = 'ev_' + d.id;
			const word = KC.WORDS.ar[w] ? t(w) : t('surprise');
			return banner({icon: 'party', title: word});
		}
	}
	function plus(anchor, v) {
		if (!v || UI().reduced.matches) return;
		const p = document.createElement('b');
		p.className = 'plus num';
		p.textContent = '+' + v;
		anchor.appendChild(p);
		setTimeout(() => p.remove(), 900);
	}

	function zone(d) {
		const z = UI().zoneOf && UI().zoneOf(d);
		if (!z) return;
		const isNew = KC.Store.discover(z.id, KC.Store.kid);
		if (KC.bus) KC.bus.emit('ui:zone', {id: z.id, isNew});
		banner({icon: z.icon, title: UI().t('z_' + z.id), sub: isNew ? UI().t('newPlace') : '', cls: isNew ? 'zone new' : 'zone'});
		if (isNew) {
			UI().sfx('achievement');
			UI().confetti({particleCount: 50, spread: 60, origin: {x: 0.5, y: 0.22}});
		}
	}

	let caughtAt = 0;
	function challenge(d) {
		if (!d) return;
		const s = d.state;
		if (s === 'start' || s === 'on') {
			const dur = +(d.dur || d.time || d.left) || 10;
			local.set('challenge', {end: performance.now() + dur * 1000, dur});
			banner({icon: 'cat', title: UI().t('catchKitty'), cls: 'coral'});
			UI().sfx('whoosh');
		} else if (s === 'win' || s === 'done' || s === 'won') {
			local.delete('challenge');
			caught();
		} else {
			local.delete('challenge');
			banner({icon: 'cat', title: UI().t('nextTime'), ms: 1400});
		}
	}
	function caught() {
		const now = performance.now();
		if (now - caughtAt < 3000) return;
		caughtAt = now;
		local.delete('challenge');
		banner({icon: 'cat', title: UI().t('caught'), cls: 'gold'});
		UI().sfx('record');
		UI().confetti({particleCount: 110, spread: 90, origin: {x: 0.5, y: 0.3}});
	}

	function powers(list) {
		const live = new Set();
		list.forEach((p) => {
			const def = POWER[p.id];
			if (!def) return;
			live.add(p.id);
			let el = chips.get(p.id);
			if (!el) {
				el = document.createElement('div');
				el.className = 'pchip';
				el.style.setProperty('--c', def.c);
				el.innerHTML = UI().icon(def.icon);
				$('powers').appendChild(el);
				chips.set(p.id, el);
			}
			const k = p.dur ? Math.max(0, Math.min(1, p.left / p.dur)) : 1;
			el.style.setProperty('--p', k.toFixed(3));
			el.classList.toggle('ending', p.left < 2);
		});
		chips.forEach((el, id) => {
			if (live.has(id)) return;
			chips.delete(id);
			el.classList.add('out');
			setTimeout(() => el.remove(), 320);
		});
	}

	function bounce(el, cls) {
		if (UI().reduced.matches) return;
		el.classList.remove(cls);
		void el.offsetWidth;
		el.classList.add(cls);
	}

	/* ---------- mission toast ---------- */
	function note(n) {
		toast(Object.assign({note: true}, n));
	}
	function toast(m) {
		toastQ = toastQ.filter((x) => x !== m);
		toastQ.push(m);
		if (!toastBusy) nextToast();
	}
	function nextToast() {
		const m = toastQ.shift();
		const el = $('toast');
		if (!m) {
			toastBusy = false;
			return;
		}
		toastBusy = true;
		if (m.note) {
			el.className = 'toast note ' + (m.cls || '');
			el.innerHTML = UI().icon(m.icon) + '<b></b>' + (m.sub ? '<small></small>' : '');
			el.querySelector('b').textContent = m.title;
			if (m.sub) el.querySelector('small').textContent = m.sub;
			requestAnimationFrame(() => el.classList.add('show'));
			UI().sfx('reward');
			setTimeout(() => {
				el.classList.remove('show');
				setTimeout(nextToast, 450);
			}, 1800);
			return;
		}
		const k = KC.Store.KIND[m.kind];
		el.className = 'toast' + (m.done ? ' done' : '');
		el.innerHTML = UI().icon(m.done ? 'check' : k.icon) + '<b></b><span class="bar-track"><i class="bar-fill"></i></span><small class="num"></small>';
		if (m.done) el.querySelector('.ic').style.cssText = 'background:#3cc85a;border:3px solid #2b1850;border-radius:50%;padding:7px';
		el.querySelector('b').textContent = m.done ? UI().t('missionDone') : UI().t(k.text);
		el.querySelector('small').textContent = UI().fmt(m.progress) + '/' + UI().fmt(m.target);
		const fill = el.querySelector('.bar-fill');
		fill.style.setProperty('--p', Math.max(0, (m.progress - 1) / m.target));
		requestAnimationFrame(() => {
			el.classList.add('show');
			requestAnimationFrame(() => fill.style.setProperty('--p', Math.min(1, m.progress / m.target)));
		});
		if (m.done) {
			UI().sfx('achievement');
		}
		setTimeout(() => {
			el.classList.remove('show');
			setTimeout(nextToast, 450);
		}, m.done ? 2600 : 1900);
	}

	/* ---------- first-run swipe teacher (driven by the engine's 'tutorial' events) ---------- */
	function tutorial(step) {
		const def = TUT[step];
		const el = $('tut');
		clearTimeout(tutTimer);
		if (!def) return hideTut();
		tutStep = step;
		el.hidden = false;
		el.className = 'tut ' + step;
		$('tutWord').textContent = UI().t(def.word);
		if (def.icon) $('tutArrow').firstElementChild.src = 'img/ui/' + def.icon + '.svg';
		// restart the entrance each step
		el.style.animation = 'none';
		void el.offsetWidth;
		el.style.animation = '';
		if (step === 'done') {
			KC.Store.tutorialDone = true;
			UI().sfx('reward');
			tutTimer = setTimeout(hideTut, 1600);
		}
	}
	function hideTut() {
		tutStep = null;
		$('tut').hidden = true;
	}
	// the kid did the move: hide the hint right away (the engine sends the next step)
	function acted(kind) {
		if (!tutStep || tutStep === 'done') return;
		if (kind === tutStep) hideTut();
	}

	function start(levelId) {
		lvl = levelId ? {id: levelId} : null;
		shown.score = shown.coins = shown.mult = -1;
		shown.kilo = 0;
		chips.forEach((el) => el.remove());
		chips.clear();
		local.clear();
		bannerQ = [];
		toastQ = [];
		const kid = KC.Store.kid;
		lettersStart(lvl ? '' : KC.WORDS.en['kid_' + kid] || kid);
		raceStart();
		hideTut();
		hearts = bells = -1;
		quest = null;
		oops = 0;
		questRow();
		$('tricks').hidden = true;
		$('fork').hidden = true;
		$('fork').classList.remove('show');
		$('gateVeil').classList.remove('on');
		$('hudScore').textContent = '0';
		$('hudCoins').textContent = '0';
		cancelAnimationFrame(raf);
		raf = requestAnimationFrame(frame);
	}
	function stop() {
		cancelAnimationFrame(raf);
		raf = 0;
		$('gateVeil').classList.remove('on');
		hideTut();
	}

	function wire(bus) {
		bus.on('coin', () => bounce($('hudCoinLine'), 'coinpop'));
		bus.on('tutorial', (d) => d && tutorial(d.step));
		bus.on('lane', (d) => acted(d && (d.dir === 'left' || d.dir < 0) ? 'left' : 'right'));
		bus.on('jump', () => acted('jump'));
		bus.on('slide', () => acted('slide'));
		bus.on('surprise', surprise);
		bus.on('zone', zone);
		bus.on('challenge', challenge);
		bus.on('catCaught', caught);
		bus.on('bestPassed', bestPassed);
		bus.on('quest', (d) => {
			quest = d;
			questRow(true);
		});
		bus.on('bell', (d) => {
			if (bells < 0) return; // a last bell after the boss has gone
			bells = d.n;
			questRow(true);
		});
		bus.on('hint', hint);
		bus.on('level', level);
		bus.on('gag', (d) => GAG[d.id] && cue(...GAG[d.id]));
		bus.on('fork', fork);
		bus.on('gate', () => {
			$('gateVeil').classList.add('on');
			forkOff();
		});
		bus.on('realm', realm);
		bus.on('boss', boss);
		bus.on('questDone', questDone);
		bus.on('milestone', () => say('v_good' + (1 + Math.floor(Math.random() * 3))));
		bus.on('stumble', () => say('v_oops' + (1 + (oops++ % 2))));
		bus.on('run:start', (d) => d && d.level || say('v_go'));
		bus.on('gameover', () => say('v_over', true));
	}

	KC.HUD = {start, stop, toast, note, banner, tutorial, wire, POWER, surprise, zone, challenge};
})();
