/* Brick Builder: the page. Starts the 3D table and runs the screens around it:
   title (a box of bricks tips out onto the table; tap any brick and it hops) -> what shall we build? (every model is a brick card)
   -> building, step by step, or free build -> the model comes alive -> next model.
   Also language, sound, music, voice, the finished-model stars, and the free build that is kept for next time. */
(function () {
	'use strict';
	const BB = window.BB;
	const K = window.Kit3D;
	const T = window.THREE;
	const W = window.BB_WORDS;
	const S = BB.Sound;
	const $ = (id) => document.getElementById(id);

	/* ---------- the table and the shared effects ---------- */
	const stage = new K.Stage($('stage'), {background: '#a8dcfb', fov: 34, maxRatio: 1.75});
	stage.renderer.toneMappingExposure = 1.08;
	stage.sun.intensity = 2.6;
	stage.hemi.intensity = 1.05;
	BB.table = new BB.Table(stage);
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
	const save = (key, value) => {
		try {
			localStorage.setItem(key, JSON.stringify(value));
		} catch (err) {
			/* private mode */
		}
	};
	const progress = read('bb-v1', {built: {}});
	let freeSaved = read('bb-free-v1', []);

	/* ---------- words ---------- */
	const lang = () => S.state.lang;
	const ui = (key) => W.UI[lang()][key] || W.UI.en[key] || '';
	const num = (n) => (lang() === 'ar' ? Number(n).toLocaleString('ar-EG') : String(n));

	function applyLang() {
		document.documentElement.lang = lang();
		document.documentElement.dir = lang() === 'ar' ? 'rtl' : 'ltr';
		document.querySelectorAll('[data-t]').forEach((el) => (el.textContent = ui(el.dataset.t)));
		document.title = `${W.UI.ar.title} · ${W.UI.en.title}`;
		$('homeBtn').setAttribute('aria-label', ui('home'));
		$('backBtn').setAttribute('aria-label', ui('back'));
		if (screen === 'at-menu') buildMenu();
		if (play && play.mode === 'model') showStep(play.step, play.model.parts.length, play.model.parts[Math.min(play.step, play.model.parts.length - 1)]);
	}

	function applyToggles() {
		$('soundBtn').classList.toggle('off', !S.state.sound);
		$('musicBtn').classList.toggle('off', !S.state.music);
		$('voiceBtn').classList.toggle('off', !S.state.voice);
	}

	/* ---------- screens ---------- */
	let screen = 'at-start';
	let play = null;
	let pile = null;
	let current = null;

	function phase(name, extra = '') {
		screen = name;
		document.body.className = `${name} ${extra}`.trim();
		$('start').classList.toggle('active', name === 'at-start');
		$('menu').classList.toggle('active', name === 'at-menu');
		if (name !== 'building') $('doneOverlay').classList.add('hidden');
	}

	// the heap of bricks (title and menu)
	let drift = 0;

	function showPile(rain) {
		if (play) {
			play.dispose();
			play = null;
		}
		hideHand();
		stage.reset();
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
				const list = pile.bricks;
				const rc = new T.Raycaster();
				rc.setFromCamera(new T.Vector2((p.x / stage.w) * 2 - 1, -(p.y / stage.h) * 2 + 1), stage.camera);
				const hit = rc.intersectObjects(list, true)[0];
				if (!hit) return;
				let o = hit.object;
				while (o && !list.includes(o)) o = o.parent;
				if (!o) return;
				pile.hop(o);
				S.sfx.pick();
				stage.later(0.62, () => S.sfx.snap(0.6));
			}
		};
		stage.onFrame = (dt, t) => {
			// the camera drifts slowly over the heap
			drift += dt;
			const off = new T.Vector3(Math.sin(drift * 0.12) * 1.6, 0, Math.cos(drift * 0.09) * 0.8);
			stage.camBase.copy(pile.camBase).add(off);
			stage.camLook.copy(pile.camLook).add(off);
		};
	}

	function toStart(first = false) {
		S.stopVoice();
		phase('at-start');
		showPile(true);
		S.music(true, true);
		if (!first) S.say('welcome');
	}

	function toMenu() {
		S.stopVoice();
		if (screen !== 'at-start') showPile(false);
		phase('at-menu');
		buildMenu();
		S.music(true, true);
		S.say('pick');
	}

	/* ---------- the menu: model cards that are bricks ---------- */
	const shade = (hex, k) => {
		const c = new T.Color(hex);
		const target = k > 0 ? new T.Color('#ffffff') : new T.Color('#000000');

		return `#${c.lerp(target, Math.abs(k)).getHexString()}`;
	};

	function freePhoto() {
		return photo.shoot('free', () => {
			const g = new T.Group();
			g.add(BB.baseplate(8, 8));
			const pieces = [
				{k: 'b', w: 2, d: 4, x: -3, y: 0, z: -2, c: 'red'},
				{k: 'b', w: 2, d: 2, x: 1, y: 0, z: 0, c: 'yellow'},
				{k: 'b', w: 4, d: 2, x: -2, y: 3, z: -1, c: 'azure'},
				{k: 's', w: 2, x: -2, y: 6, z: -1, c: 'lime'},
				{k: 'r', x: 2, y: 3, z: 1, c: 'magenta'},
				{k: 'b', w: 1, d: 4, x: 2, y: 0, z: -3, c: 'orange', h: 3}
			];
			pieces.forEach((p) => {
				const b = BB.brick({h: 3, ...p});
				const at = BB.place({h: 3, ...p}, BB.BASE_H);
				b.position.set(at.x, at.y, at.z);
				g.add(b);
			});

			return g;
		}, {dir: new T.Vector3(0.9, 1.2, 1.5)});
	}

	function buildMenu() {
		const box = $('kits');
		box.innerHTML = '';
		const cards = [...BB.MODELS.map((m) => ({id: m.id, color: m.color, model: m})), {id: 'free', color: 'purple'}];
		cards.forEach((c, i) => {
			const hex = BB.COLORS[c.color];
			const b = document.createElement('button');
			b.type = 'button';
			b.className = 'kit';
			b.style.setProperty('--i', i);
			b.style.setProperty('--c', hex);
			b.style.setProperty('--c-hi', shade(hex, 0.3));
			b.style.setProperty('--c-lo', shade(hex, -0.35));
			const studs = document.createElement('span');
			studs.className = 'studs';
			studs.innerHTML = '<i></i><i></i><i></i><i></i>';
			const pic = document.createElement('span');
			pic.className = 'pic';
			const name = document.createElement('span');
			name.className = 'name';
			name.textContent = c.id === 'free' ? ui('free') : ui(c.id);
			b.append(studs, pic, name);
			const times = progress.built[c.id] || 0;
			if (times && c.model) {
				const star = document.createElement('span');
				star.className = 'star';
				star.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 3.5 30 16l13.6 1.8-10 9.5 2.6 13.6L24 34.3 11.8 41l2.6-13.6-10-9.5L18 16z" fill="#ffd23f" stroke="#24124d" stroke-width="3" stroke-linejoin="round"/></svg>${times > 1 ? `<b>${num(times)}</b>` : ''}`;
				b.appendChild(star);
			}
			b.setAttribute('aria-label', name.textContent);
			b.addEventListener('click', () => {
				S.sfx.snap();
				if (c.model) startModel(c.model);
				else startFree();
			});
			box.appendChild(b);
			// photos are taken one per frame so the menu appears at once
			requestAnimationFrame(() => {
				const url = c.model ? photo.model(c.model) : freePhoto();
				pic.style.backgroundImage = `url(${url})`;
			});
		});
	}

	/* ---------- building ---------- */
	function newPlay(opts) {
		hideHand();
		stage.reset();
		pile = null;
		drift = 0;
		play = new BB.Play(stage, fx, {lang: lang(), onEvent, ...opts});
		stage.onFrame = (dt, t) => play && play.update(dt, t);
		S.music(true, false);
	}

	function startModel(m) {
		current = m;
		S.stopVoice();
		phase('building', 'model');
		newPlay({mode: 'model', model: m});
		buildStuds(m.parts.length);
		S.say('howto');
	}

	function startFree() {
		current = null;
		S.stopVoice();
		phase('building', 'free');
		newPlay({mode: 'free', saved: freeSaved});
		S.say('free');
	}

	function buildStuds(n) {
		const box = $('stepStuds');
		box.innerHTML = '';
		for (let i = 0; i < n; i++) box.appendChild(document.createElement('i'));
	}

	function showStep(step, total, part) {
		$('stepNo').textContent = num(Math.min(step + 1, total));
		[...$('stepStuds').children].forEach((el, i) => {
			el.classList.toggle('on', i < step);
			el.classList.toggle('now', i === step);
		});
		if (part) {
			$('stepImg').style.backgroundImage = `url(${photo.part(part)})`;
			const box = $('stepImg').parentElement;
			box.classList.remove('pop');
			void box.offsetWidth;
			box.classList.add('pop');
		}
	}

	function onEvent(ev) {
		if (ev.type === 'step') showStep(ev.step, ev.total, ev.part);
		if (ev.type === 'hint') showHand(ev.from, ev.to);
		if (ev.type === 'hint-off') hideHand();
		if (ev.type === 'save') {
			freeSaved = ev.list;
			save('bb-free-v1', freeSaved);
		}
		if (ev.type === 'done') {
			showStep(current.parts.length, current.parts.length, null);
			document.body.classList.add('finished');
			progress.built[current.id] = (progress.built[current.id] || 0) + 1;
			save('bb-v1', progress);
			const wait = current.alive === 'launch' ? 6.6 : 3.2;
			setTimeout(() => {
				if (!play || !play.done) return;
				$('doneImg').style.backgroundImage = `url(${photo.model(current)})`;
				const i = BB.MODELS.indexOf(current);
				$('nextBtn').classList.toggle('hidden', false);
				$('nextBtn').dataset.next = BB.MODELS[(i + 1) % BB.MODELS.length].id;
				$('doneOverlay').classList.remove('hidden');
				S.sfx.cheer();
			}, wait * 1000);
		}
	}

	/* ---------- the helping hand ---------- */
	let handAnim = null;

	function showHand(from, to) {
		const el = $('hand');
		if (handAnim) handAnim.cancel();
		if (!el.animate) return;
		const reduce = K.reducedMotion;
		handAnim = el.animate([
			{transform: `translate(${from.x}px, ${from.y}px) scale(1.15)`, opacity: 0},
			{transform: `translate(${from.x}px, ${from.y}px) scale(1)`, opacity: 1, offset: 0.15},
			{transform: `translate(${from.x}px, ${from.y}px) scale(0.92)`, opacity: 1, offset: 0.25},
			{transform: `translate(${to.x}px, ${to.y}px) scale(0.92)`, opacity: 1, offset: 0.75},
			{transform: `translate(${to.x}px, ${to.y}px) scale(1.05)`, opacity: 0}
		], {duration: reduce ? 1600 : 1900, iterations: 2, easing: 'cubic-bezier(.45,0,.3,1)'});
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
	click('backBtn', () => {
		S.sfx.tap();
		if (screen === 'at-menu') toStart();
		else toMenu();
	});
	click('langBtn', () => {
		S.setLang(lang() === 'ar' ? 'en' : 'ar');
		applyLang();
		S.sfx.tap();
	});
	click('soundBtn', () => {
		S.toggle('sound');
		applyToggles();
	});
	click('musicBtn', () => {
		S.toggle('music');
		applyToggles();
	});
	click('voiceBtn', () => {
		S.toggle('voice');
		applyToggles();
	});
	click('turnBtn', () => play && play.turn());
	click('clearBtn', () => play && play.clearAll());
	click('againBtn', () => current && startModel(current));
	click('menuBtn', () => toMenu());
	click('nextBtn', () => {
		const m = BB.MODELS.find((x) => x.id === $('nextBtn').dataset.next);
		if (m) startModel(m);
	});

	// keys for testing on a computer
	addEventListener('keydown', (e) => {
		if (e.key === 'Escape' && screen !== 'at-start') toMenu();
		if ((e.key === 'r' || e.key === 'R') && play) play.turn();
	});

	/* ---------- go ---------- */
	applyLang();
	applyToggles();
	toStart(true);
	window.BB.debug = {stage, get play() {
		return play;
	}, startModel, startFree, toMenu};
})();
