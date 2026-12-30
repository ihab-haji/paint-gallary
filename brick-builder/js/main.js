/* Brick Builder: the page. Starts the 3D table and runs the screens around it:
   title (a box of bricks tips out onto the table; tap any brick and it hops)
   -> the hub: who is building and how big a builder, then what kind of play: models, adventures, puzzles, free build, my world
   -> building, step by step (or freely) -> the model becomes a toy to play with -> the next one.
   Also language, sound, music, and everything that is kept for next time. No spoken voice: pictures, the helping hand and the buddy do the telling. */
(function () {
	'use strict';
	const BB = window.BB;
	const K = window.Kit3D;
	const T = window.THREE;
	const W = window.BB_WORDS;
	const S = BB.Sound;
	const Buddy = BB.Buddy;
	const $ = (id) => document.getElementById(id);

	/* ---------- the table and the shared effects ---------- */
	const stage = new K.Stage($('stage'), {background: '#a8dcfb', fov: 34, maxRatio: 2, smooth: true});
	stage.sun.shadow.mapSize.set(2048, 2048);
	stage.renderer.toneMappingExposure = 1.08;
	stage.sun.intensity = 2.6;
	stage.hemi.intensity = 1.05;
	BB.table = new BB.Table(stage);
	BB.look = new BB.Look(stage, BB.table);
	const fx = {parts: new K.Particles(stage, {max: 900})};
	const photo = new BB.Photo(360);

	/* ---------- saved ---------- */
	const read = (key, fallback) => {
		try {
			return JSON.parse(localStorage.getItem(key)) || fallback;
		} catch (err) {
			return fallback;
		}
	};
	const data = BB.cleanSave(read('bb-v2', null), read('bb-v1', {}), read('bb-free-v1', []));
	const keep = () => {
		try {
			localStorage.setItem('bb-v2', JSON.stringify(data));
		} catch (err) {
			/* private mode, or full: the game goes on */
		}
	};

	/* ---------- words ---------- */
	const lang = () => S.state.lang;
	const ui = (key) => W.UI[lang()][key] || W.UI.en[key] || '';
	const num = (n) => (lang() === 'ar' ? Number(n).toLocaleString('ar-EG') : String(n));

	// the adventures: models with somewhere to go, or someone to help, once they are built
	const ADVENTURES = [
		{id: 'bridge'},
		{id: 'truck', quest: 'rescue'},
		{id: 'boat', quest: 'island'},
		{id: 'rocket'}
	];
	const modelOf = (id) => BB.MODELS.find((m) => m.id === id);
	const PALETTE = ['red', 'orange', 'yellow', 'lime', 'green', 'teal', 'azure', 'blue', 'purple', 'magenta', 'pink', 'white', 'brown', 'black'];
	// the toys' buttons
	const ICONS = {
		horn: '<path class="f" d="M4 9.5h3.5L13 5.5v13l-5.5-4H4z"/><path d="M16.5 9a4.2 4.2 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11"/>',
		siren: '<path d="M7 17v-4a5 5 0 0 1 10 0v4M4.5 20.5h15v-3.5h-15zM12 3v2M4.5 6.5l1.5 1.5M19.5 6.5 18 8"/>',
		quack: '<path d="M4.5 6.5h15v9.5H12l-4.5 3.5V16h-3z"/><path d="M9 11.2h6"/>',
		roar: '<path d="M4 6.5h16v10h-7.5L8 20v-3.5H4z"/><path d="m7.5 10 2 2.5 2.5-2.5 2.5 2.5 2-2.5"/>',
		dance: '<path d="M9.5 17.5V6l9-2v11.5"/><circle class="f" cx="7" cy="17.5" r="2.6"/><circle class="f" cx="16" cy="15.5" r="2.6"/>',
		loop: '<path d="M3.5 17.5h6c5 0 8-2.6 8-6a4 4 0 0 0-8 0c0 3.4 3 6 8 6h3"/>',
		jump: '<path d="M12 16V4.5M7 9l5-4.5L17 9M5 20h14"/>',
		launch: '<path d="M12 3c3 2.5 4.5 6 4.5 9.5V16h-9v-3.5C7.5 9 9 5.5 12 3z"/><circle cx="12" cy="10" r="1.8"/><path d="M7.5 13 5 16.5h2.5M16.5 13l2.5 3.5h-2.5M10 19l2 2.5 2-2.5"/>',
		night: '<path d="M19 14.5A8 8 0 0 1 9.5 5a8 8 0 1 0 9.5 9.5z"/>',
		shake: '<path d="M12 21v-7M6 14a6 6 0 1 1 12 0zM2.5 8v5M21.5 8v5"/>'
	};
	ICONS.toot = ICONS.horn;
	ICONS.tune = ICONS.dance;
	const svg = (inner) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + inner + '</svg>';

	function applyLang() {
		document.documentElement.lang = lang();
		document.documentElement.dir = lang() === 'ar' ? 'rtl' : 'ltr';
		document.querySelectorAll('[data-t]').forEach((el) => (el.textContent = ui(el.dataset.t)));
		document.title = W.UI.ar.title + ' · ' + W.UI.en.title;
		const label = (id, key) => $(id).setAttribute('aria-label', ui(key));
		[['homeBtn', 'home'], ['backBtn', 'back'], ['hintBtn', 'hint'], ['viewBtn', 'view'], ['turnBtn', 'turn'], ['undoBtn', 'undo'], ['redoBtn', 'redo'], ['clearBtn', 'clear'], ['aliveBtn', 'playit'], ['peekBtn', 'peek'], ['menuBtn', 'menu'], ['againBtn', 'again'], ['nextBtn', 'next']].forEach(([id, key]) => label(id, key));
		const ages = {little: [3, 4], creative: [5, 7], master: [8, 10]};
		document.querySelectorAll('#levels button').forEach((b) => {
			b.querySelector('b').textContent = ages[b.dataset.level].map(num).join('–');
			b.setAttribute('aria-label', ui('lv_' + b.dataset.level));
		});
		showKid();
		if (screen === 'at-menu') buildShelf();
		if (play && play.guided && !play.done) showStep(play.step, current.parts.length, current.parts[play.step]);
		if (play && play.toy) showToy(play.toy);
	}

	function applyToggles() {
		$('soundBtn').classList.toggle('off', !S.state.sound);
		$('musicBtn').classList.toggle('off', !S.state.music);
	}

	function showKid() {
		$('kidImg').style.backgroundImage = 'url(' + Buddy.src('idle') + ')';
		$('kidName').textContent = ui('kid_' + Buddy.who);
		$('kidBtn').setAttribute('aria-label', ui('kid_' + Buddy.who));
		document.querySelectorAll('#levels button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.level === data.level)));
	}

	/* ---------- screens ---------- */
	let screen = 'at-start';
	let tab = 'free'; // the menu opens on free building
	let play = null;
	let world = null;
	let pile = null;
	let current = null; // the model or puzzle being built
	let ctx = {}; // how it was started: {kind: 'build' | 'adv' | 'puzzle' | 'free', adv, creation, from}

	function phase(name, extra = '') {
		screen = name;
		document.body.className = (name + ' ' + extra).trim();
		$('start').classList.toggle('active', name === 'at-start');
		$('menu').classList.toggle('active', name === 'at-menu');
	}

	function leave() {
		if (play) play.dispose();
		if (world) world.dispose();
		if (pile) pile.dispose();
		play = world = pile = null;
		hideHand();
		stage.reset();
		BB.table.night(0);
		stage.onResize = null;
	}

	// the heap of bricks (title and hub)
	let drift = 0;

	function showPile(rain) {
		leave();
		pile = new BB.Pile(stage, {halfW: 14, halfD: 10, count: 360, maxH: 3});
		const portrait = stage.h > stage.w;
		const hw = portrait ? 7 : 11.5;
		const hd = portrait ? 10.5 : 7.5;
		stage.fit([new T.Vector3(-hw, 0, -hd), new T.Vector3(hw, 0, -hd), new T.Vector3(-hw, 0, hd), new T.Vector3(hw, 0, hd)], {dir: new T.Vector3(0, 1, 0.42), margin: 0, center: true, fov: 34});
		stage.setShadowBox(20);
		pile.camBase = stage.camBase.clone();
		pile.camLook = stage.camLook.clone();
		if (rain) pile.rainIn(() => S.sfx.rattle(2));
		stage.pointer = {
			down(p) {
				const o = pile.hit(p);
				if (!o) return;
				pile.hop(o);
				S.sfx.pick();
				stage.later(0.62, () => S.sfx.snap(0.6));
			}
		};
		stage.onFrame = (dt) => {
			// the camera drifts slowly over the heap
			drift += dt;
			const off = new T.Vector3(Math.sin(drift * 0.12) * 1.6, 0, Math.cos(drift * 0.09) * 0.8);
			stage.camBase.copy(pile.camBase).add(off);
			stage.camLook.copy(pile.camLook).add(off);
			pile.update(dt);
		};
	}

	function toStart(first = false) {
		phase('at-start');
		showPile(true);
		S.music(true, true);
	}

	function toMenu(to = tab) {
		if (screen !== 'at-start' && screen !== 'at-menu') showPile(false);
		tab = to;
		phase('at-menu');
		buildShelf();
		S.music(true, true);
	}

	/* ---------- the shelf: cards that are bricks ---------- */
	const shade = (hex, k) => '#' + new T.Color(hex).lerp(new T.Color(k > 0 ? '#ffffff' : '#000000'), Math.abs(k)).getHexString();
	const paint = (el, color) => {
		const hex = BB.COLORS[color];
		el.style.setProperty('--c', hex);
		el.style.setProperty('--c-hi', shade(hex, 0.3));
		el.style.setProperty('--c-lo', shade(hex, -0.35));
	};
	const STAR = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 3.5 30 16l13.6 1.8-10 9.5 2.6 13.6L24 34.3 11.8 41l2.6-13.6-10-9.5L18 16z" fill="#ffd23f" stroke="#24124d" stroke-width="3" stroke-linejoin="round"/></svg>';

	function freePhoto() {
		return photo.shoot('free', () => {
			const g = new T.Group();
			g.add(BB.baseplate(8, 8));
			[
				{k: 'b', w: 2, d: 4, x: -3, y: 0, z: -2, c: 'red'},
				{k: 'b', w: 2, d: 2, x: 1, y: 0, z: 0, c: 'yellow'},
				{k: 'b', w: 4, d: 2, x: -2, y: 3, z: -1, c: 'azure'},
				{k: 's', w: 2, x: -2, y: 6, z: -1, c: 'lime'},
				{k: 'r', x: 2, y: 3, z: 1, c: 'magenta'},
				{k: 'b', w: 1, d: 4, x: 2, y: 0, z: -3, c: 'orange', h: 3}
			].forEach((p) => {
				const b = BB.brick({h: 3, ...p});
				const at = BB.place({h: 3, ...p}, BB.BASE_H);
				b.position.set(at.x, at.y, at.z);
				g.add(b);
			});

			return g;
		}, {dir: new T.Vector3(0.9, 1.2, 1.5)});
	}
	const partsPhoto = (key, parts) => photo.shoot(key, () => BB.buildModel({parts}), {dir: new T.Vector3(0.75, 1, 1.35), margin: 0.82});

	// every card on the shelf: {color, name, star, photo(), go(), dots}
	function cards() {
		if (tab === 'build') return BB.MODELS.map((m) => ({color: m.color, name: ui(m.id), star: data.built[m.id], photo: () => photo.model(m), go: () => startModel(m, {kind: 'build'})}));
		if (tab === 'adv') {
			return ADVENTURES.map((a) => {
				const m = modelOf(a.id);

				return {color: m.color, name: ui(m.id), star: data.adv[a.id] ? 1 : 0, photo: () => photo.model(m), go: () => startModel(m, {kind: 'adv', adv: a})};
			});
		}
		if (tab === 'puzzle') {
			const colors = ['azure', 'yellow', 'magenta'];

			return [...BB.PUZZLES].sort((a, b) => a.level - b.level).map((p, i) => ({color: colors[p.level - 1], name: num(i + 1), dots: p.level, star: data.puzzles[p.id] ? 1 : 0, photo: () => partsPhoto('z:' + p.id, p.pre), go: () => startPuzzle(p)}));
		}
		const list = data.creations.map((c, i) => ({color: PALETTE[(i * 3 + 6) % 11], name: num(i + 1), photo: () => partsPhoto('c:' + c.id + ':' + c.list.length + ':' + JSON.stringify(c.list).length, c.list), go: () => startFree(c)}));
		if (data.creations.length < 12) list.unshift({color: 'purple', name: ui('newbuild'), photo: freePhoto, go: () => startFree(null)});

		return list;
	}

	function buildShelf() {
		document.querySelectorAll('#modes button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === tab)));
		const box = $('kits');
		box.innerHTML = '';
		box.scrollTop = 0;
		cards().forEach((c, i) => {
			const b = document.createElement('button');
			b.type = 'button';
			b.className = 'kit';
			b.style.setProperty('--i', Math.min(i, 8));
			paint(b, c.color);
			const studs = document.createElement('span');
			studs.className = 'studs';
			studs.innerHTML = '<i></i><i></i><i></i><i></i>';
			const pic = document.createElement('span');
			pic.className = 'pic';
			const name = document.createElement('span');
			name.className = 'name' + (c.dots ? ' num' : '');
			name.textContent = c.name;
			if (c.dots) {
				const dots = document.createElement('span');
				dots.className = 'dots';
				dots.innerHTML = [1, 2, 3].map((n) => '<i' + (n <= c.dots ? ' class="on"' : '') + '></i>').join('');
				name.appendChild(dots);
			}
			b.append(studs, pic, name);
			if (c.star) {
				const star = document.createElement('span');
				star.className = 'star';
				star.innerHTML = STAR + (c.star > 1 ? '<b>' + num(c.star) + '</b>' : '');
				b.appendChild(star);
			}
			b.setAttribute('aria-label', ui('m_' + tab) + ' ' + c.name);
			b.addEventListener('click', () => {
				S.sfx.snap();
				c.go();
			});
			box.appendChild(b);
			// photos are taken a frame apart so the shelf appears at once
			setTimeout(() => b.isConnected && (pic.style.backgroundImage = 'url(' + c.photo() + ')'), 30 + i * 24);
		});
	}

	/* ---------- building ---------- */
	function newPlay(opts) {
		leave();
		pile = null;
		drift = 0;
		play = new BB.Play(stage, fx, {level: data.level, onEvent, ...opts});
		stage.onFrame = (dt, t) => play && play.update(dt, t);
		stage.onResize = () => play && !play.toy && play.frame();
		S.music(true, false);
		setScore(0);
		$('hintBtn').classList.remove('offer');
	}

	function startModel(m, how = {kind: 'build'}) {
		current = m;
		ctx = how;
		phase('building', 'model');
		const quest = how.adv && how.adv.quest ? BB.Toys.quests[how.adv.quest] : null;
		newPlay({mode: 'model', model: m, instant: !!how.instant, story: how.adv ? {quest} : null});
		buildStuds(m.parts.length);
		$('peekImg').style.backgroundImage = 'url(' + photo.model(m) + ')';
		if (how.instant) return;
	}

	function startPuzzle(p) {
		current = p;
		ctx = {kind: 'puzzle'};
		phase('building', 'model puzzle');
		newPlay({mode: 'puzzle', model: p});
		buildStuds(p.parts.length);
		$('peekImg').style.backgroundImage = 'url(' + partsPhoto('zz:' + p.id, [...p.pre, ...p.parts]) + ')';
	}

	function startFree(creation) {
		current = null;
		ctx = {kind: 'free', creation: creation || {id: 'c' + Date.now(), list: []}};
		phase('building', 'free');
		newPlay({mode: 'free', saved: ctx.creation.list});
		$('undoBtn').disabled = $('redoBtn').disabled = true;
		pickColor('mix');
	}

	function startWorld() {
		leave();
		pile = null;
		phase('at-world');
		world = new BB.World(stage, fx, {have: new Set(Object.keys(data.built)), creations: data.creations, saved: data.world, onEvent: onWorld});
		stage.onFrame = (dt, t) => world && world.update(dt, t);
		S.music(true, false);
	}

	function onWorld(ev) {
		if (ev.type === 'moved') keep();
		if (ev.type === 'friend') S.sfx.quack();
		if (ev.type === 'play' && ev.model) startModel(ev.model, {kind: 'build', instant: true, from: 'world'});
		if (ev.type === 'build') startModel(ev.model, {kind: 'build', from: 'world'});
		if (ev.type === 'play' && ev.creation) startFree(ev.creation);
	}

	function buildStuds(n) {
		const box = $('stepStuds');
		box.innerHTML = '';
		for (let i = 0; i < n; i++) box.appendChild(document.createElement('i'));
	}

	function showStep(step, total, part) {
		$('stepNo').textContent = num(Math.min(step + 1, total));
		$('stepOf').textContent = '/ ' + num(total);
		[...$('stepStuds').children].forEach((el, i) => {
			el.classList.toggle('on', i < step);
			el.classList.toggle('now', i === step);
		});
		if (part) {
			$('stepImg').style.backgroundImage = 'url(' + photo.part(ctx.kind === 'puzzle' && current.decoy !== 'shape' ? {...part, c: 'white'} : part) + ')';
			const box = $('stepImg').parentElement;
			box.classList.remove('pop');
			void box.offsetWidth;
			box.classList.add('pop');
		}
	}

	function setScore(n) {
		$('scoreNo').textContent = num(n);
		const el = $('score');
		el.classList.remove('pop');
		void el.offsetWidth;
		if (n) el.classList.add('pop');
	}

	// the model is a toy now: its own button comes up
	function showToy(toy) {
		document.body.classList.toggle('toy', !!toy);
		if (!toy) return;
		const id = toy.actions[0];
		$('actBtn').innerHTML = svg(ICONS[id] || ICONS.jump) + '<span>' + ui('act_' + id) + '</span>';
		$('actBtn').setAttribute('aria-label', ui('act_' + id)); // on a narrow phone only the picture shows
		$('actBtn').classList.toggle('pulse', id === 'launch');
		$('againBtn').setAttribute('aria-label', ui(ctx.kind === 'free' ? 'build' : 'again'));
	}

	function onEvent(ev) {
		if (ev.type === 'step') showStep(ev.step, ev.total, ev.part);
		if (ev.type === 'hint') showHand(ev.from, ev.to);
		if (ev.type === 'hint-off') hideHand();
		if (ev.type === 'help') {
			$('hintBtn').classList.toggle('offer', ev.level >= 2);
			if (ev.level >= 2) Buddy.react('think');
		}
		if (ev.type === 'right') {
			$('hintBtn').classList.remove('offer');
			if (ev.step % 2 === 1 || ev.step === ev.total) Buddy.react('yes', 1.2);
		}
		if (ev.type === 'wrong') Buddy.react('think', 1.4);
		if (ev.type === 'save') {
			$('undoBtn').disabled = !ev.undo;
			$('redoBtn').disabled = !ev.redo;
			const c = ctx.creation;
			c.list = ev.list;
			data.creations = data.creations.filter((x) => x.id !== c.id);
			if (c.list.length) data.creations.push(c);
			keep();
		}
		if (ev.type === 'done') {
			showStep(current.parts.length, current.parts.length, null);
			document.body.classList.add('finished');
			if (ev.quick) return;
			Buddy.react('cheer', 2.6);
			if (ctx.kind === 'puzzle') data.puzzles[current.id] = true;
			else data.built[current.id] = (data.built[current.id] || 0) + 1;
			keep();
		}
		if (ev.type === 'toy') showToy(ev.toy);
		if (ev.type === 'star') {
			setScore(ev.n);
			if (ev.n % 3 === 0) Buddy.react('yes', 1.2);
		}
		if (ev.type === 'cheer') Buddy.react('cheer', 2.2);
		if (ev.type === 'quest') {
			Buddy.react('cheer', 3);
			if (ctx.adv) {
				data.adv[ctx.adv.id] = true;
				keep();
			}
		}
		if (ev.type === 'count') {
			const el = $('count');
			el.classList.remove('go');
			if (!ev.n) return;
			el.textContent = num(ev.n);
			void el.offsetWidth;
			el.classList.add('go');
			$('actBtn').classList.remove('pulse');
		}
		if (ev.type === 'landed') {
			$('actBtn').classList.add('pulse');
			if (ctx.adv) {
				data.adv[ctx.adv.id] = true;
				keep();
			}
		}
	}

	// the finished model shows itself for a moment (the instruction box's little picture)
	let peeking = null;

	function peek() {
		if (!play || !play.guided || play.done || peeking) return;
		const g = BB.ghostify(BB.buildModel({parts: current.parts.slice(play.step + 1)}, {plate: false}), 'white');
		g.position.y = play.top;
		play.base.add(g);
		peeking = g;
		S.sfx.swish();
		stage.later(1.8, () => {
			if (g.parent) g.parent.remove(g);
			peeking = null;
		});
	}

	function pickColor(c) {
		document.querySelectorAll('#palette button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.c === c)));
		if (play && play.mode === 'free') play.setColor(c);
	}

	// the next thing of the same kind (the play bar's "next")
	function next() {
		if (ctx.kind === 'puzzle') {
			const list = [...BB.PUZZLES].sort((a, b) => a.level - b.level);

			return startPuzzle(list[(list.indexOf(current) + 1) % list.length]);
		}
		if (ctx.kind === 'adv') {
			const a = ADVENTURES[(ADVENTURES.indexOf(ctx.adv) + 1) % ADVENTURES.length];

			return startModel(modelOf(a.id), {kind: 'adv', adv: a});
		}
		startModel(BB.MODELS[(BB.MODELS.indexOf(current) + 1) % BB.MODELS.length], {kind: 'build'});
	}

	function back() {
		S.sfx.tap();
		if (screen === 'at-menu') return toStart();
		if (ctx.from === 'world' && screen === 'building') {
			ctx = {};

			return startWorld();
		}
		toMenu(screen === 'at-world' ? tab : ctx.kind || tab);
	}

	/* ---------- the helping hand ---------- */
	let handAnim = null;

	function showHand(from, to) {
		const el = $('hand');
		if (handAnim) handAnim.cancel();
		if (!el.animate) return;
		handAnim = el.animate([
			{transform: 'translate(' + from.x + 'px, ' + from.y + 'px) scale(1.15)', opacity: 0},
			{transform: 'translate(' + from.x + 'px, ' + from.y + 'px) scale(1)', opacity: 1, offset: 0.15},
			{transform: 'translate(' + from.x + 'px, ' + from.y + 'px) scale(0.92)', opacity: 1, offset: 0.25},
			{transform: 'translate(' + to.x + 'px, ' + to.y + 'px) scale(0.92)', opacity: 1, offset: 0.75},
			{transform: 'translate(' + to.x + 'px, ' + to.y + 'px) scale(1.05)', opacity: 0}
		], {duration: K.reducedMotion ? 1600 : 1900, iterations: 2, easing: 'cubic-bezier(.45,0,.3,1)'});
	}

	function hideHand() {
		if (handAnim) handAnim.cancel();
		handAnim = null;
	}

	/* ---------- buttons ---------- */
	const click = (id, fn) => $(id).addEventListener('click', fn);
	click('playBtn', () => {
		S.sfx.snap();
		toMenu();
	});
	click('homeBtn', () => (location.href = '../index.html'));
	click('backBtn', back);
	click('langBtn', () => {
		S.setLang(lang() === 'ar' ? 'en' : 'ar');
		applyLang();
		S.sfx.tap();
	});
	['sound', 'music'].forEach((name) => click(name + 'Btn', () => {
		S.toggle(name);
		applyToggles();
	}));
	click('kidBtn', () => {
		const names = Buddy.names;
		Buddy.pick(names[(names.indexOf(Buddy.who) + 1) % names.length]);
		showKid();
		const b = $('kidBtn');
		b.classList.remove('swap');
		void b.offsetWidth;
		b.classList.add('swap');
		S.sfx.pop();
	});
	document.querySelectorAll('#levels button').forEach((b) => b.addEventListener('click', () => {
		data.level = b.dataset.level;
		keep();
		showKid();
		S.sfx.snap(0.7);
	}));
	document.querySelectorAll('#modes button').forEach((b) => b.addEventListener('click', () => {
		S.sfx.snap(0.8);
		if (b.dataset.mode === 'world') return startWorld();
		tab = b.dataset.mode;
		buildShelf();
	}));
	// 'mix' first: a tray of many colours, the way free building starts
	['mix', ...PALETTE].forEach((c) => {
		const b = document.createElement('button');
		b.type = 'button';
		b.setAttribute('role', 'radio');
		b.setAttribute('aria-label', c);
		b.dataset.c = c;
		if (c === 'mix') b.className = 'mix';
		else paint(b, c);
		b.addEventListener('click', () => pickColor(c));
		$('palette').appendChild(b);
	});
	click('hintBtn', () => play && play.hintNow());
	click('viewBtn', () => play && play.resetView());
	click('peekBtn', peek);
	click('turnBtn', () => play && play.turn());
	click('undoBtn', () => play && play.stepBack(-1));
	click('redoBtn', () => play && play.stepBack(1));
	click('clearBtn', () => play && play.clearAll());
	click('aliveBtn', () => play && play.playFree());
	click('actBtn', () => play && play.toy && play.toy.act());
	click('buddy', () => {
		Buddy.react('yes', 1);
		S.sfx.pop();
		if (play && play.guided && !play.done) play.hintNow();
	});
	click('againBtn', () => {
		if (ctx.kind === 'free') return void (play && play.playFree());
		if (ctx.kind === 'puzzle') return startPuzzle(current);
		startModel(current, {...ctx, instant: false});
	});
	click('menuBtn', back);
	click('nextBtn', next);

	// keys for a computer
	addEventListener('keydown', (e) => {
		if (e.key === 'Escape' && screen !== 'at-start') back();
		if (!play) return;
		if (e.key === 'r' || e.key === 'R') play.turn();
		if ((e.metaKey || e.ctrlKey) && e.key === 'z') play.stepBack(e.shiftKey ? 1 : -1);
		if (e.key === ' ' && play.toy) play.toy.act();
	});

	/* ---------- go ---------- */
	Buddy.mount($('buddy'));
	applyLang();
	applyToggles();
	toStart(true);
	window.BB.debug = {stage, data, look: BB.look, get play() {
		return play;
	}, get world() {
		return world;
	}, startModel, startPuzzle, startFree, startWorld, toMenu};
})();
