/* Progress screens: wardrobe (coins buy outfits), daily challenges, the sticker album, the zone map,
   the level badge, and the folder tabs that switch panes inside a board. Extends KC.UI (loads after ui.js). */
window.KC = window.KC || {};
(() => {
	const UI = KC.UI;
	const S = () => KC.Store;
	const $ = (id) => document.getElementById(id);
	const {icon, t, fmt, sfx, bump} = UI;
	const R = UI.RENDER;

	/* ---------- the run's places, in trail order. The engine's 'zone' {id, index} maps here by id, else by index ---------- */
	const ZONES = [
		{id: 'quay', icon: 'stickers/anchor'},
		{id: 'market', icon: 'zone-market'},
		{id: 'beach', icon: 'stickers/beachball'},
		{id: 'garden', icon: 'stickers/sunflower'},
		{id: 'oldtown', icon: 'zone-town'},
		{id: 'lighthouse', icon: 'stickers/lighthouse'},
		{id: 'pier', icon: 'zone-pier'}
	];
	const zoneOf = (d) => (d && (ZONES.find((z) => z.id === d.id) || (typeof d.index === 'number' ? ZONES[((d.index % ZONES.length) + ZONES.length) % ZONES.length] : null))) || null;

	/* ---------- folder tabs inside a board ---------- */
	function tab(screen, pane) {
		const root = $(screen);
		if (!root) return;
		const tabs = root.querySelectorAll('.tab');
		if (!pane) pane = tabs[0] && tabs[0].dataset.tab;
		tabs.forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === pane)));
		root.querySelectorAll('.pane').forEach((p) => (p.hidden = p.dataset.pane !== pane));
		const shown = root.querySelector('.pane:not([hidden])');
		if (shown && !UI.reduced.matches) {
			shown.classList.remove('pane-in');
			void shown.offsetWidth;
			shown.classList.add('pane-in');
		}
	}

	/* ---------- level badge (menu) ---------- */
	function levelBadge() {
		const L = S().level();
		$('lvlNum').textContent = L.level;
		$('lvlFill').style.setProperty('--p', (L.into / L.need).toFixed(3));
		$('lvlBadge').setAttribute('aria-label', t('level') + ' ' + L.level + ', ' + t('wardrobe'));
		const d = S().daily();
		const left = !d.list.every((m) => m.done);
		$('menuDailyDot').hidden = !left;
		$('dailyDot').hidden = !left;
		$('advDot').hidden = !!adventure().levels;
	}

	/* ---------- adventure levels: the poster, its three stars, and how hard to play it ---------- */
	const PROFILE_ICON = ['paw', 'sneakers', 'skates', 'crown'];
	const STAR = [['flag', 'st_end'], ['pineapple', 'st_gold'], ['button', 'st_trick']];
	// three stars, each over the picture of what earns it; n: what to write under them ('2/3')
	function stars(el, won, n = []) {
		el.innerHTML = STAR.map((s, i) => '<span class="lv-star' + (won[i] ? ' on' : '') + '">' + icon('star') + '<i>' + icon(s[0]) + (n[i] ? '<b class="num">' + n[i] + '</b>' : '') + '</i></span>').join('');
		el.setAttribute('aria-label', STAR.map((s, i) => t(s[1]) + (won[i] ? ' ✓' : '') + (n[i] ? ' ' + n[i] : '')).join(', '));
	}
	const adventure = () => (KC.Game && KC.Game.adventure ? KC.Game.adventure() : {});
	R.levels = () => {
		const L = KC.Levels.list[0]; // shortcut: one finished level, add prev/next (and its poster) here when the second one ships
		const a = adventure();
		const rec = (a.levels && a.levels[L.id]) || {stars: []};
		const hard = KC.Game.profile();
		UI.levelId = L.id;
		$('lvName').textContent = t('lv_' + L.id);
		stars($('lvStars'), rec.stars);
		$('lvHint').textContent = t('pr_' + hard);
		const box = $('lvHard');
		box.innerHTML = '';
		KC.Levels.PROFILES.forEach((p, i) => {
			const b = document.createElement('button');
			b.type = 'button';
			b.className = 'chip ico';
			b.setAttribute('role', 'radio');
			b.setAttribute('aria-checked', String(i === hard));
			b.setAttribute('aria-label', t('pr_' + i));
			b.innerHTML = icon(PROFILE_ICON[i]) + '<span class="pips">' + '<i></i>'.repeat(i + 1) + '</span>';
			b.addEventListener('click', () => {
				a.profile = i;
				S().settings.assist = i === 0 && S().settings.assist; // the helping hand always means the gentlest: choosing more turns it off
				S().save();
				sfx('select');
				R.levels();
				box.children[i].focus({preventScroll: true});
				bump(box.children[i].querySelector('.ic'));
			});
			box.appendChild(b);
		});
	};

	/* ---------- daily challenges ---------- */
	function renderDaily() {
		const d = S().daily();
		const doneToday = d.list.every((m) => m.done);
		const cur = S().dailyDay(); // the streak day today counts as (or counted as)
		const streak = $('streak');
		streak.innerHTML = '';
		for (let day = 1; day <= 7; day++) {
			const li = document.createElement('li');
			const big = day === 3 || day === 7;
			const st = day < cur || (doneToday && day === cur) ? 'past' : day === cur ? 'today' : 'future';
			li.className = st + (big ? ' big' : '');
			li.innerHTML = '<span class="d">' + icon(st === 'past' ? 'check' : big ? 'gift' : 'coin') + '</span><b class="num">' + S().dailyPay(day) + '</b>';
			streak.appendChild(li);
		}
		streak.setAttribute('aria-label', t('streak') + ' ' + d.streak);
		const list = $('dlist');
		list.innerHTML = '';
		d.list.forEach((m) => list.appendChild(UI.missionRow(m)));
	}

	/* ---------- sticker album ---------- */
	function renderAlbum() {
		const have = S().stickers;
		const all = S().STICKERS;
		$('aCount').textContent = all.filter((k) => have[k]).length + '/' + all.length;
		const grid = $('albumGrid');
		grid.innerHTML = '';
		all.forEach((id, i) => {
			const n = have[id] || 0;
			const b = document.createElement('button');
			b.type = 'button';
			b.className = 'stk' + (n ? '' : ' locked');
			b.style.setProperty('--tilt', ((i * 37) % 11) - 5 + 'deg');
			b.setAttribute('aria-label', n ? t('st_' + id) + ' x' + n : t('locked'));
			b.innerHTML = icon('stickers/' + id) + (n ? (n > 1 ? '<b class="num cnt">x' + n + '</b>' : '') : '<i class="q">?</i>');
			b.addEventListener('click', () => {
				grid.querySelectorAll('.sel').forEach((x) => x.classList.remove('sel'));
				b.classList.add('sel');
				sfx(n ? 'pop' : 'click');
				bump(b.querySelector('.ic'));
				$('aCaption').textContent = n ? t('st_' + id) : t('locked');
			});
			grid.appendChild(b);
		});
		$('aCaption').textContent = '';
	}

	/* ---------- zone map: a winding trail of places; each kid's face marks the places they reached ---------- */
	const SPOTS = [[14, 14], [50, 14], [86, 14], [86, 52], [50, 52], [14, 52], [50, 88]];
	// the adventure worlds: a reached one can be picked as the place to start; saved friends come along on a run
	const WORLDS = ['harbor', 'jungle', 'cave'];
	const FRIENDS = ['dino', 'robot'];
	function renderWorlds() {
		const box = $('worlds');
		const a = KC.Game && KC.Game.adventure && KC.Game.adventure();
		box.hidden = !a;
		if (!a) return;
		box.innerHTML = '';
		const add = (cls, pic, label, open, on, act) => {
			const b = document.createElement('button');
			b.type = 'button';
			b.className = cls + (open ? '' : ' locked') + (on ? ' sel' : '');
			b.innerHTML = '<span class="medal-pic">' + icon(pic) + (open ? '' : '<i class="q">?</i>') + '</span>' + (on ? '<i class="tick">' + icon(cls === 'world' ? 'flag' : 'heart') + '</i>' : '');
			b.setAttribute('aria-label', open ? label : t('notYet'));
			b.setAttribute('aria-pressed', String(!!on));
			b.addEventListener('click', () => {
				sfx('click');
				if (open) act();
				S().save();
				renderWorlds();
				$('mCaption').textContent = open ? label + (cls === 'world' ? ': ' + t('startHere') : a.buddy === pic ? ': ' + t('comesAlong') : '') : t('notYet');
			});
			box.appendChild(b);
		};
		WORLDS.forEach((w) => add('world', 'w-' + w, t('w_' + w), a.worlds[w], a.start === w, () => (a.start = w)));
		FRIENDS.forEach((f) => add('friend', f, t('b_name_' + f), a.buddies.includes(f), a.buddy === f, () => (a.buddy = a.buddy === f ? null : f)));
	}
	function renderMap() {
		renderWorlds();
		const kids = UI.kids();
		const zones = S().zones;
		const trail = $('trail');
		trail.innerHTML =
			'<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="road-o" d="M14 14H86C100 14 100 52 86 52H14C0 52 0 88 14 88H96"/><path class="road" d="M14 14H86C100 14 100 52 86 52H14C0 52 0 88 14 88H96"/><path class="road-dash" d="M14 14H86C100 14 100 52 86 52H14C0 52 0 88 14 88H96"/></svg>';
		ZONES.forEach((z, i) => {
			const who = kids.filter((k) => zones[k.id] && zones[k.id][z.id]);
			const b = document.createElement('button');
			b.type = 'button';
			b.className = 'stop' + (who.length ? '' : ' locked');
			b.style.left = (document.documentElement.dir === 'rtl' ? 100 - SPOTS[i][0] : SPOTS[i][0]) + '%';
			b.style.top = SPOTS[i][1] + '%';
			b.style.animationDelay = i * 60 + 'ms';
			b.innerHTML = '<span class="medal-pic">' + icon(z.icon) + (who.length ? '' : '<i class="q">?</i>') + '</span><span class="who">' + who.map((k) => '<img alt="" src="' + k.portrait + '" style="--kid:' + k.color + '" draggable="false">').join('') + '</span>';
			const label = who.length ? t('z_' + z.id) + ': ' + who.map((k) => UI.kidName(k.id)).join(', ') : t('notYet');
			b.setAttribute('aria-label', label);
			b.addEventListener('click', () => {
				trail.querySelectorAll('.sel').forEach((x) => x.classList.remove('sel'));
				b.classList.add('sel');
				sfx('click');
				bump(b.querySelector('.medal-pic'));
				$('mCaption').textContent = who.length ? t('z_' + z.id) : t('notYet');
			});
			trail.appendChild(b);
		});
		$('mCaption').textContent = '';
	}

	/* ---------- wardrobe ---------- */
	let slot = null;
	let sel = null;
	const itemsOf = (s) => S().ITEMS.filter((x) => x.slot === s);
	function renderWardrobe() {
		const kid = S().kid;
		const worn = S().worn(kid);
		if (!slot) slot = S().SLOTS[0];
		$('wardCoins').textContent = fmt(S().coins);
		$('wardLvl').textContent = S().level().level;
		const slots = $('slots');
		slots.innerHTML = '';
		S().SLOTS.forEach((s) => {
			const on = worn[s];
			const b = document.createElement('button');
			b.type = 'button';
			b.setAttribute('role', 'tab');
			b.className = 'slot' + (on ? ' has' : '');
			b.setAttribute('aria-selected', String(s === slot));
			b.setAttribute('aria-label', t('s_' + s));
			b.innerHTML = icon('w/' + (on || itemsOf(s)[0].id)) + (on ? '<i class="tick">' + icon('check') + '</i>' : '');
			b.addEventListener('click', () => {
				slot = s;
				sel = null;
				sfx('click');
				renderWardrobe();
			});
			slots.appendChild(b);
		});
		const list = itemsOf(slot);
		if (!sel || !list.some((x) => x.id === sel)) sel = (list.find((x) => worn[slot] === x.id) || list[0]).id;
		const items = $('items');
		items.innerHTML = '';
		list.forEach((x) => {
			const st = S().itemState(x.id, kid);
			const b = document.createElement('button');
			b.type = 'button';
			b.setAttribute('role', 'listitem');
			b.className = 'item ' + st + (x.id === sel ? ' sel' : '');
			b.setAttribute('aria-label', t('s_' + x.slot) + ', ' + (st === 'locked' ? (x.won ? t('lv_' + x.won) : t('needLevel') + ' ' + x.lvl) : st === 'worn' || st === 'owned' ? t(st === 'worn' ? 'takeOff' : 'wear') : x.price));
			b.innerHTML =
				icon('w/' + x.id, 'pic') +
				(st === 'worn' ? '<i class="tick">' + icon('check') + '</i>' : '') +
				(st === 'locked' ? '<span class="tag lock">' + icon('lock') + (x.won ? icon('zone-' + x.won) : '<b class="num">' + x.lvl + '</b>') + '</span>' : '') +
				(st === 'buy' || st === 'poor' ? '<span class="tag price">' + icon('coin') + '<b class="num">' + fmt(x.price) + '</b></span>' : '');
			b.addEventListener('click', () => {
				const was = sel;
				sel = x.id;
				// owned things go on and off with one tap; the rest shows its price or lock first
				if (was === x.id || st === 'owned' || st === 'worn') return act();
				sfx('click');
				renderWardrobe();
			});
			items.appendChild(b);
		});
		const x = S().item(sel);
		const st = S().itemState(sel, kid);
		const btn = $('wardAct');
		btn.className = 'tb tb-md ward-act ' + {worn: 'tb-cream', owned: 'tb-teal', buy: 'tb-yellow', poor: 'tb-yellow poor', locked: 'tb-cream locked'}[st];
		$('wardActIc').src = 'img/ui/' + {worn: 'close', owned: 'check', buy: 'coin', poor: 'coin', locked: 'lock'}[st] + '.svg';
		$('wardActTx').textContent = st === 'worn' ? t('takeOff') : st === 'owned' ? t('wear') : st === 'locked' ? (x.won ? t('lv_' + x.won) : t('level') + ' ' + x.lvl) : fmt(x.price);
		btn.setAttribute('aria-label', st === 'buy' || st === 'poor' ? t('buy') + ' ' + x.price + (st === 'poor' ? ', ' + t('needCoins') : '') : st === 'locked' && !x.won ? t('needLevel') + ' ' + x.lvl : $('wardActTx').textContent);
	}
	function act() {
		const kid = S().kid;
		const st = S().itemState(sel, kid);
		if (st === 'buy') {
			S().buy(sel, kid);
			sfx('reward');
			UI.coinBurst($('wardCoins'), 10);
			UI.confetti({origin: {x: 0.5, y: 0.7}, particleCount: 80});
		} else if (st === 'owned' || st === 'worn') {
			S().wear(sel, kid);
			sfx(st === 'owned' ? 'select' : 'back');
		} else {
			// not yet: the coin plaque or the level star wiggles to say why
			sfx('back');
			bump(st === 'poor' ? $('wardCoins').parentElement : $('wardLvl').parentElement);
			bump($('wardAct'));
			return;
		}
		renderWardrobe();
		const cell = $('items').querySelector('.item.sel .pic');
		bump(cell);
	}

	/* ---------- the engine hears what each kid wears ---------- */
	function sendWardrobe(kid) {
		const k = kid || S().kid;
		const slots = Object.assign({}, S().worn(k));
		if (KC.bus) KC.bus.emit('wardrobe', {kid: k, items: Object.values(slots), slots});
	}

	// panels that now have a second pane
	const baseMissions = R.missions;
	R.missions = () => {
		baseMissions();
		renderDaily();
	};
	const baseTrophies = R.trophies;
	R.trophies = () => {
		baseTrophies();
		renderAlbum();
	};
	const baseFamily = R.family;
	R.family = () => {
		baseFamily();
		renderMap();
	};
	R.wardrobe = renderWardrobe;
	const baseMenu = R.menu;
	R.menu = () => {
		baseMenu();
		levelBadge();
	};

	const baseStats = UI.menuStats;
	UI.menuStats = () => {
		baseStats();
		levelBadge();
	};

	Object.assign(UI, {stars, tab, levelBadge, renderDaily, renderAlbum, renderMap, renderWardrobe, wardrobeAct: act, sendWardrobe, ZONES, zoneOf});
})();
