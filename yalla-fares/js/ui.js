/* Buttons, shelves, bubble, album and the grown-ups' menu. All pictures of things are taken from the real 3D models. */
(function () {
	'use strict';
	const YF = window.YF = window.YF || {}, T = window.THREE, A = YF.Audio, $ = (id) => document.getElementById(id), word = (k) => YF.word(k), icon = (n) => YF.icon(n);
	const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
	const CATS = [['fruit', 'apple'], ['levant', 'kunafa'], ['sweet', 'ice'], ['meal', 'burger'], ['bakery', 'donut'], ['drink', 'orangejuice'], ['veg', 'carrot']];
	const RAILS = [['heroes', 'lion', ['suit']], ['hats', 'chef', ['hat']], ['coats', 'abaya', ['outer']], ['tops', 'tee', ['top']], ['legs', 'boots', ['bottom', 'shoes']], ['faces', 'bigglasses', ['face', 'neck']], ['props', 'umbrella', ['hand', 'back']]];
	const TOOLS = ['napkin', 'sponge', 'towel'], MESSY = ['choc', 'milk', 'berry', 'cookie'], FIRST = ['donut', 'lemon', 'milk'];

	class UI {
		constructor() {
			// a picture is only drawn once it is nearly on the screen: a long list costs nothing until it is scrolled
			this.want = new WeakMap(); this.seen = new IntersectionObserver((l) => { for (const e of l) if (e.isIntersecting) { this.seen.unobserve(e.target); const w = this.want.get(e.target); if (w) { this.wait.push(w); if (this.g) this.g.wake(); } } }, {rootMargin: '120px', scrollMargin: '160px'});
			this.pics = {}; this.wait = []; this.mode = 'feed'; this.tab = {feed: 'first', dress: 'all', surprise: 'games'}; this.v = new T.Vector3(); this.bubble = 0; }
		bind(game) {
			this.g = game; const on = (id, fn) => $(id).addEventListener('click', fn);
			for (const b of document.querySelectorAll('#modes button')) b.addEventListener('click', () => { A.unlock(); A.sfx('tap'); this.setMode(b.dataset.mode); });
			on('dance', () => { A.unlock(); this.g.dance(); }); on('albumBtn', () => { A.sfx('tap'); this.openAlbum(); }); on('stop', () => { A.sfx('drop'); this.g.stopSurprise(); });
			// the grown-ups' button wants a long press; a keyboard opens it at once
			const m = $('menuBtn'); let t = 0; const end = () => { clearTimeout(t); m.classList.remove('hold'); };
			m.addEventListener('pointerdown', () => { m.classList.add('hold'); t = setTimeout(() => { end(); this.openMenu(); }, 900); }); for (const n of ['pointerup', 'pointerleave', 'pointercancel']) m.addEventListener(n, end); m.addEventListener('click', (e) => { if (e.detail === 0) this.openMenu(); else A.sfx('tap'); }); m.addEventListener('contextmenu', (e) => e.preventDefault());
			for (const d of document.querySelectorAll('dialog')) { d.addEventListener('click', (e) => { if (e.target === d) d.close(); }); d.querySelector('.x').addEventListener('click', () => d.close()); }
			this.menu(); this.lang(); this.setMode('feed', true);
			let r = 0; const lay = () => { cancelAnimationFrame(r); r = requestAnimationFrame(() => this.layout()); }; this.ro = new ResizeObserver(lay); this.ro.observe($('stage')); this.ro.observe($('shelf')); this.ro.observe($('modes')); this.layout();
		}
		lang() {
			YF.lang = this.g.save.lang; const h = document.documentElement; h.lang = YF.lang; h.dir = YF.lang === 'en' ? 'ltr' : 'rtl'; document.title = word('title');
			for (const e of document.querySelectorAll('[data-w]')) e.textContent = word(e.dataset.w); for (const e of document.querySelectorAll('[data-l]')) { e.setAttribute('aria-label', word(e.dataset.l)); e.title = word(e.dataset.l); }
			for (const e of document.querySelectorAll('[data-i]')) if (!e.firstChild) e.innerHTML = icon(e.dataset.i);
			if (this.g.f) this.shelf();
		}
		layout() { // tells the camera which part of the screen is free, so he always stands in the middle of it, head to toe
			const s = $('stage').getBoundingClientRect(), wide = s.width > s.height * 1.05, was = this.wide; this.wide = wide; document.body.classList.toggle('wide', wide);
			const box = (id) => $(id).getBoundingClientRect(), room = this.g.room; if (!room) return;
			if (document.body.classList.contains('cooking')) { room.safe = wide ? {top: 10, bottom: 8, left: 8, right: 8} : {top: box('bar').bottom + 4, bottom: 12, left: 6, right: 6}; if (room.w !== s.width || room.h !== s.height) room.resize(s.width, s.height); return; } // at the stove the picture has the whole screen
			const ask = this.asking ? box('say').height + 8 : 0, top = (wide ? 14 : box('bar').bottom + 6) + ask; room.safe = wide ? {top, bottom: 14, left: Math.max(0, Math.max(box('shelf').right < s.width / 2 ? box('shelf').right : 0, box('modes').right < s.width / 2 ? box('modes').right : 0)) + 8, right: Math.max(0, s.width - Math.min(box('shelf').left > s.width / 2 ? box('shelf').left : s.width, box('modes').left > s.width / 2 ? box('modes').left : s.width)) + 8} : {top, bottom: s.height - Math.min(box('shelf').top, box('modes').top) + 6, left: 8, right: 8};
			if (room.w !== s.width || room.h !== s.height) room.resize(s.width, s.height); else room.snap = true;
			if (was !== undefined && was !== wide) requestAnimationFrame(() => this.layout());
		}

		/* ---------- 3D pictures, a few per frame, made once ---------- */
		pic(kind, id, size) {
			const key = kind + ':' + id, img = el('img'); img.alt = ''; img.draggable = false; img.width = img.height = size || 88;
			if (this.pics[key]) img.src = this.pics[key]; else { img.className = 'soon'; this.want.set(img, [key, kind, id, img]); this.seen.observe(img); } return img;
		}
		snap(kind, id) {
			const room = this.g.room; if (kind === 'food') { const o = YF.makeFood(id), url = room.shoot(o, 176, {up: 0.2}); YF.freeFood(o); return url; }
			const it = this.g.tailor.get(id), g = new T.Group(), skin = this.g.tailor.p.Skin.material; for (const p of it.parts) { if (p.isSkinnedMesh) { if (p.material !== skin) g.add(new T.Mesh(p.geometry, p.material)); } else { p.updateWorldMatrix(true, false); const c = p.clone(); c.visible = true; c.matrixAutoUpdate = false; c.matrix.copy(p.matrixWorld); g.add(c); } }
			return room.shoot(g, 176, {up: 0.12, side: YF.ITEMS[id].slot === 'back' ? -0.7 : 0});
		}
		frame(dt) {
			while (this.wait.length && !this.wait[0][3].isConnected) this.wait.shift();
			for (let n = 0; n < 2 && this.wait.length; n++) { const [key, kind, id, img] = this.wait.shift(); if (!img.isConnected) continue; img.src = this.pics[key] || (this.pics[key] = this.snap(kind, id)); img.classList.remove('soon'); }
			if (this.bubble > 0) { this.bubble -= dt; if (this.bubble <= 0) $('say').hidden = true; }
		}

		/* ---------- shelves ---------- */
		setMode(m, quiet) {
			if (this.g.surprise) this.g.stopSurprise(); this.mode = m; this.choosing = null;
			this.mark();
			if (!quiet) this.g.setMode(m === 'surprise' || m === 'cook' ? 'feed' : m); this.shelf();
		}
		tile(o) { // o: {pic, icon, label, name, cls, on(event), drag: food id}
			const b = el('button', 'tile ' + (o.cls || '')); b.type = 'button'; b.setAttribute('aria-label', o.label); b.title = o.label; if (o.pics && o.pics.length) { const p = el('span', 'pics n' + o.pics.length); o.pics.forEach((i) => p.append(i)); b.append(p); } if (o.icon) { const i = el('span', 'ico', icon(o.icon)); if (o.size) i.style.scale = o.size; b.append(i); } if (o.text) b.append(el('span', 'txt')), (b.lastChild.textContent = o.text); if (o.won !== undefined) { const w = el('span', 'won'); for (let i = 0; i < 3; i++) w.append(el('span', i < o.won ? 'on' : '', icon('star'))); b.append(w); b.setAttribute('aria-label', o.label + ' ' + o.won + ' / 3'); } if (o.mark) b.append(el('span', 'mark', icon('check')));
			if (o.drag) this.dragOut(b, o.drag, o.on); else b.addEventListener('click', () => { A.unlock(); o.on(); }); return b;
		}
		dragOut(b, id, tap) { // pulling a food out of the shelf towards him picks it up; along the shelf still scrolls
			let s = null, moved = false;
			b.addEventListener('pointerdown', (e) => { if (e.button) return; A.unlock(); s = {id: e.pointerId, x: e.clientX, y: e.clientY}; moved = false; });
			b.addEventListener('pointermove', (e) => { if (!s || e.pointerId !== s.id) return; if (moved) { this.g.dragMove(e); return; } const dx = e.clientX - s.x, dy = e.clientY - s.y, out = this.wide ? Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) : dy < -10 && Math.abs(dy) > Math.abs(dx) * 0.8; if (out && (!this.choosing || this.choosing.drag)) { const u = this.g.surprise; if (u && (!u.feeds || u.eating)) return; if (this.g.dragStart(id, e)) { moved = true; try { b.setPointerCapture(e.pointerId); } catch (x) { /* finger already gone */ } document.body.classList.add('dragging'); if (this.g.surprise) this.g.onDrop = (d) => { this.g.dropFood(); this.g.f.ext.fill(0); this.g.close = 0; this.choosing && this.choosing.cb(id, d.g.position.clone()); return true; }; } } });
			const end = (e, off) => { if (!s || e.pointerId !== s.id) return; s = null; if (moved) { document.body.classList.remove('dragging'); this.g.dragEnd(off); this.g.onDrop = null; } };
			b.addEventListener('pointerup', (e) => end(e, false)); b.addEventListener('pointercancel', (e) => end(e, true)); b.addEventListener('lostpointercapture', (e) => end(e, true)); b.addEventListener('contextmenu', (e) => e.preventDefault());
			b.addEventListener('click', (e) => { if (moved) { moved = false; return; } const r = b.getBoundingClientRect(); tap(this.g.room.unproject(r.left + r.width / 2, r.top + r.height / 2, 0.27, this.v).clone()); });
		}
		tabs(list, now, pick) { const t = $('tabs'); t.textContent = ''; t.hidden = !list.length; for (const [id, kind, pic, name] of list) { const b = el('button', 'tab'); b.type = 'button'; b.dataset.tab = id; b.setAttribute('aria-pressed', id === now); b.setAttribute('aria-label', name); b.title = name; b.append(pic ? this.pic(kind, pic, 48) : el('span', 'ico', icon(YF.ICONS[kind] ? kind : 'star'))); b.addEventListener('click', () => { A.sfx('tap'); pick(id); }); t.append(b); } }
		shelf() {
			const g = this.g, box = $('items'), m = this.mode, add = (o) => box.append(this.tile(o)); box.onscroll = null; box.textContent = ''; box.dir = ''; box.scrollTo(0, 0); $('shelf').className = m === 'cook' ? 'surprise' : m; $('stop').hidden = !g.surprise;
			if (m === 'feed') {
				this.tabs([['first', 'food', null, word('tryThis')], ...CATS.map(([c, f]) => [c, 'food', f, word(c)])], this.tab.feed, (id) => { this.tab.feed = id; this.shelf(); });
				const eaten = g.save.foods, plain = YF.FOODS, now = this.tab.feed; let list = now === 'first' ? [...FIRST, ...plain.filter((f) => !FIRST.includes(f.id) && !YF.VARIANTS.includes(f.id)).sort((a, b) => (eaten[a.id] || 0) - (eaten[b.id] || 0)).filter((f, i, l) => l.findIndex((x) => x.cat === f.cat) > i - 3).slice(0, 13).map((f) => f.id)] : plain.filter((f) => f.cat === now).map((f) => f.id);
				for (const id of list) add({pics: [this.pic('food', id)], label: YF.name(YF.FOOD[id]), drag: id, on: (from) => g.serve(id, from)});
			} else if (m === 'dress') {
				// everything in one list; the pictures above it jump to their part
				this.tabs([['all', 'grid', null, word('all')], ...RAILS.map(([id, p]) => [id, 'wear', p, word(id)])], this.tab.dress, (id) => this.toRail(id, true));
				const pair = el('div', 'pair'); pair.append(this.tile({icon: 'undo', cls: 'soft', label: word('undo'), on: () => { if (!g.undoWear()) A.sfx('drop'); this.worn(); }}), this.tile({icon: 'base', cls: 'soft', label: word('base'), on: () => { if (!g.baseWear()) A.sfx('drop'); this.worn(); }})); box.append(pair);
				for (const [rail, , slots] of RAILS) {
					const h = el('h3', 'rail'); h.textContent = word(rail); h.dataset.rail = rail; box.append(h);
					if (rail === 'tops') YF.TINTS.forEach((c) => { const b = this.tile({label: word('tint'), cls: 'tint', on: () => { g.tint(c); this.worn(); }}); b.style.setProperty('--c', c); b.dataset.tint = c; box.append(b); });
					for (const it of Object.values(YF.ITEMS)) if (slots.includes(it.slot)) { const b = this.tile({pics: [this.pic('wear', it.id)], label: YF.name(it), mark: true, on: () => { g.wear(it.id); this.worn(); }}); b.dataset.wear = it.id; box.append(b); }
				}
				this.worn(); box.onscroll = () => { cancelAnimationFrame(this.spy); this.spy = requestAnimationFrame(() => this.railNow()); }; if (this.tab.dress !== 'all') this.toRail(this.tab.dress, false);
			} else if (m === 'clean') {
				this.tabs([]); if (g.f.stains.total) { this.cleanShown = false; add({icon: 'magic', cls: 'go', label: word('magic'), text: word('magic'), on: () => g.autoClean()}); for (const t of TOOLS) { const b = this.tile({icon: t, label: word(t), text: word(t), on: () => { A.sfx('cloth'); g.tool(t); this.toolOn(t); }}); b.dataset.tool = t; box.append(b); } this.toolOn(g.toolId); }
				else { this.cleanShown = true; for (const id of MESSY) add({pics: [this.pic('food', id)], label: YF.name(YF.FOOD[id]), on: () => { this.setMode('feed'); g.serve(id); }}); }
			} else { const now = m === 'cook' ? m : this.tab.surprise; this.tabs(m === 'cook' ? [] : [['games', 'bolt', null, word('games')], ['minds', 'trophy', null, word('minds')], ['gifts', 'surprise', null, word('gifts')]], now, (id) => { this.tab.surprise = id; this.shelf(); }); if (m === 'cook') add({cls: 'card', icon: 'trophy', label: word('littleChef'), text: word('littleChef'), on: () => { A.sfx('tap'); YF.openChef(g); }}); for (const s of YF.SURPRISES) if ((s.game || 'gifts') === now) add({cls: 'card' + (s.pic.shadow ? ' shade' : s.pic.bubble ? ' soapy' : ''), pics: this.picsOf(s.pic).map(([k, id]) => this.pic(k, id, 80)), icon: s.pic.icon, label: YF.name(s), text: YF.name(s), won: s.game && s.game !== 'cook' ? Math.min(3, g.save.album[s.id] || 0) : undefined, on: () => { A.sfx('surprise'); YF.startSurprise(g, s.id); }}); if (m === 'cook' && YF.hasRecipes()) add({cls: 'card', icon: 'album', label: word('recipes'), text: word('recipes'), on: () => { A.sfx('tap'); YF.openBook(g); }}); }
		}
		toRail(id, glide) { // glides to one part of the clothes
			const box = $('items'), behavior = glide && !this.g.room.calm ? 'smooth' : 'instant', h = box.querySelector('[data-rail="' + id + '"]'); this.gliding = performance.now() + (glide ? 900 : 100); this.railOn(id);
			if (h) h.scrollIntoView({behavior, block: this.wide ? 'start' : 'nearest', inline: this.wide ? 'nearest' : 'start'}); else box.scrollTo({top: 0, left: 0, behavior});
		}
		railOn(id) { this.tab.dress = id; for (const b of $('tabs').children) { const on = b.dataset.tab === id; b.setAttribute('aria-pressed', on); if (on) b.scrollIntoView({block: 'nearest', inline: 'nearest', behavior: 'instant'}); } }
		railNow() { // scrolled by hand: the picture above follows
			if (this.mode !== 'dress' || performance.now() < this.gliding) return; const box = $('items'), a = box.getBoundingClientRect(), wide = this.wide, rtl = getComputedStyle(box).direction === 'rtl'; let now = 'all'; if (Math.abs(wide ? box.scrollTop : box.scrollLeft) > 12) for (const h of box.querySelectorAll('.rail')) { const r = h.getBoundingClientRect(); if ((wide ? r.top - a.top : rtl ? a.right - r.right : r.left - a.left) < 120) now = h.dataset.rail; } if (now !== this.tab.dress) this.railOn(now);
		}
		worn() { const on = Object.values(this.g.outfit.on); for (const b of $('items').querySelectorAll('.tile')) if (b.dataset.wear) b.setAttribute('aria-pressed', on.includes(b.dataset.wear)); else if (b.dataset.tint) b.setAttribute('aria-pressed', !this.g.outfit.on.top && (this.g.save.tint || YF.TINTS[0]) === b.dataset.tint); }
		toolOn(t) { for (const b of $('items').children) if (b.dataset.tool) { b.setAttribute('aria-pressed', b.dataset.tool === t); b.classList.remove('point'); } }
		hintTool(t) { for (const b of $('items').children) if (b.dataset.tool === t) b.classList.add('point'); }
		cleanDone() { if (this.mode === 'clean' && !this.cleanShown) { this.shelf(); this.say('clean1'); } }
		ate() { /* the shelf stays as it is: nothing jumps under a small finger */ }

		/* ---------- surprises: big choices instead of the shelf ---------- */
		surpriseOn(id) { this.back = this.mode === 'surprise' || this.mode === 'cook' ? this.mode : 'feed'; this.mode = this.home(id); this.mark(); this.choose(null); }
		home(id) { const s = YF.SURPRISES.find((x) => x.id === id); return s && s.game === 'cook' ? 'cook' : 'surprise'; } // the button a surprise lives under
		surpriseOver() { this.choosing = null; $('hint').hidden = true; this.ask(null); this.stars(0, 0); $('say').hidden = true; $('stop').hidden = true; if (this.mode === 'surprise' || this.mode === 'cook') { this.mode = this.back; this.mark(); this.shelf(); } }
		mark() { for (const b of document.querySelectorAll('#modes button')) b.setAttribute('aria-pressed', b.dataset.mode === this.mode); }
		choose(list, cb, o) {
			const box = $('items'); o = o || {}; $('shelf').className = 'choose'; $('stop').hidden = false; this.tabs([]); box.textContent = ''; box.dir = o.order || ''; this.choosing = list && {cb, ...o}; if (!list) return;
			for (const c of list) { const go = (from) => { if (!this.choosing) return; A.sfx('tap'); cb(c.id, from); }, b = this.tile({pics: c.food ? [this.pic('food', c.food, 104)] : c.wear ? [this.pic('wear', c.wear, 104)] : null, cls: 'big' + (c.num ? ' num' : ''), icon: c.icon, size: c.size, label: c.label ? word(c.label) : c.food ? YF.name(YF.FOOD[c.food]) : c.wear ? YF.name(YF.ITEMS[c.wear]) : String(c.num || c.id + 1), text: c.num ? (c.num).toLocaleString(YF.lang === 'en' ? 'en' : 'ar-EG') + '\n' + '●'.repeat(c.num) : c.label && word(c.label), drag: o.drag && c.food, on: go}); b.dataset.id = c.id; box.append(b); }
		}
		button(id) { return [...$('items').children].find((b) => b.dataset.id === String(id)); }
		light(id) { const b = this.button(id); if (b) { b.classList.remove('lit'); void b.offsetWidth; b.classList.add('lit'); } }
		point(id) { const b = this.button(id); if (b) b.classList.add('point'); }
		dim(id) { const b = this.button(id); if (b) b.disabled = true; }
		stars(n, of) { const s = $('stars'); s.hidden = !of; s.textContent = ''; for (let i = 0; i < of; i++) s.append(el('span', i < n ? 'on' : '', icon('star'))); s.setAttribute('aria-label', n + ' / ' + of); }
		say(k) { if (this.asking) return; if (this.g.surprise) { const h = $('hint'); h.textContent = word(k === 'bakery' ? 'bakery1' : k); h.hidden = false; return; } const s = $('say'); s.textContent = ''; s.append(document.createTextNode(word(k === 'bakery' ? 'bakery1' : k))); s.hidden = false; this.bubble = 3.2; }
		ask(q, need) { // what he wants, as pictures
			const s = $('say'); this.asking = !!q; requestAnimationFrame(() => this.layout()); if (!q) { s.hidden = true; return; } s.textContent = ''; this.bubble = 0; s.hidden = false; const one = CATS.find((c) => c[0] === q.key);
			if (q.kind === 'wear') need.forEach((id) => s.append(this.pic('wear', id, 76))); else if (q.kind === 'exact' || q.kind === 'two') need.forEach((id) => s.append(this.pic('food', id, 76))); else if (one) s.append(this.pic('food', one[1], 76), document.createTextNode(word(q.key))); else if (q.key === 'sour' || q.key === 'choco') s.append(this.pic('food', q.key === 'sour' ? 'lemon' : 'choc', 76), document.createTextNode(word(q.key))); else s.append(el('span', 'ico', icon(q.key)), document.createTextNode(word(q.key)));
			if (q.kind === 'exact') s.append(document.createTextNode(YF.name(YF.FOOD[need[0]])));
		}

		/* ---------- the album ---------- */
		picsOf(p) { return (p.food || []).map((f) => ['food', f]).concat(p.wear ? [['wear', p.wear]] : []); }
		entries() { const combos = YF.COMBOS.filter((c) => c.id !== 'twotone'); return [...YF.SURPRISES.map((s) => ({id: s.id, name: YF.name(s), pics: this.picsOf(s.pic), icon: s.pic.icon, play: () => { this.setMode(this.home(s.id)); YF.startSurprise(this.g, s.id); }})), {id: 'phone', name: word('phone'), pics: [['food', 'banana']], hint: word('phoneHint'), play: () => { this.setMode('feed'); this.g.combo({id: 'phone', act: 'phone', fx: 'notes'}); }}, ...combos.map((c) => ({id: c.id, name: YF.name(c), pics: [c.a, c.b].map((x) => (x[0] === '#' ? ['wear', x.slice(1)] : ['food', x])), play: () => { this.setMode('feed'); this.g.combo(c); }}))]; }
		openAlbum() {
			const box = $('pages'), have = this.g.save.album; box.textContent = ''; const all = this.entries(); $('count').textContent = all.filter((e) => have[e.id]).length + ' / ' + all.length;
			for (const e of all) { const got = !!have[e.id], b = this.tile({cls: 'card' + (got ? '' : ' locked'), pics: e.pics.length ? e.pics.map(([k, id]) => this.pic(k, id, 72)) : null, icon: e.icon, label: got ? e.name : word('tryThis') + ': ' + e.name, text: e.name, on: () => { $('album').close(); A.sfx('surprise'); if (got || YF.SURPRISES.some((s) => s.id === e.id)) e.play(); else this.recipe(e); }}); box.append(b); }
			$('album').showModal();
		}
		recipe(e) { // not found yet: puts the two things in front of the child instead of playing it for them
			const food = e.pics.filter((p) => p[0] === 'food').map((p) => p[1]), wear = e.pics.filter((p) => p[0] === 'wear').map((p) => p[1]); this.setMode('feed'); const box = $('items'), first = box.firstChild;
			for (const id of wear) { const b = this.tile({pics: [this.pic('wear', id)], cls: 'point', label: YF.name(YF.ITEMS[id]), on: () => { b.classList.remove('point'); if (this.g.outfit.on[YF.ITEMS[id].slot] !== id) this.g.wear(id); }}); box.insertBefore(b, first); }
			for (const id of food) box.insertBefore(this.tile({pics: [this.pic('food', id)], cls: 'point', label: YF.name(YF.FOOD[id]), drag: id, on: (from) => this.g.serve(id, from)}), first);
			if (e.hint) { $('say').textContent = e.hint; $('say').hidden = false; this.bubble = 4; }
		}
		found(id, first) { if (!first) return; const b = $('albumBtn'); b.classList.remove('new'); void b.offsetWidth; b.classList.add('new'); }

		/* ---------- grown-ups ---------- */
		menu() {
			const g = this.g, s = g.save, set = () => { g.store(); A.volume({music: s.music, sfx: s.sfx, muted: s.muted}); };
			const music = $('music'), sfx = $('sfx'), quiet = $('quiet'), calm = $('calm'), gfx = $('gfx'), lang = $('lang'); music.value = s.music; sfx.value = s.sfx; quiet.checked = s.muted; calm.checked = s.calm; gfx.value = s.gfx; lang.value = s.lang;
			music.addEventListener('input', () => { s.music = +music.value; set(); }); sfx.addEventListener('input', () => { s.sfx = +sfx.value; set(); }); sfx.addEventListener('change', () => A.sfx('pop')); quiet.addEventListener('change', () => { s.muted = quiet.checked; set(); });
			calm.addEventListener('change', () => { s.calm = calm.checked; g.store(); g.room.calm = g.f.still = s.calm || matchMedia('(prefers-reduced-motion: reduce)').matches; }); gfx.addEventListener('change', () => { s.gfx = gfx.value; g.store(); g.room.tier(g.tierName(g.touch)); this.layout(); }); lang.addEventListener('change', () => { s.lang = lang.value; g.store(); this.lang(); });
			$('reset').addEventListener('click', () => { try { localStorage.removeItem(YF.RECIPES); } catch (e) { /* nothing was kept */ } g.reset(); this.setMode('feed', true); $('settings').close(); });
		}
		openMenu() { $('settings').showModal(); }
	}
	YF.UI = UI;
})();
