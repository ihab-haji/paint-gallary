/* Undo, start again, and the book of things the child has made. A station only says what is there (D.keep.snap) and how to put it back (D.keep.back); a recipe is the same thing as plain data. All of it stays on this device. */
(function () {
	'use strict';
	const YF = window.YF, A = YF.Audio, KEY = YF.RECIPES, MOST = 18, ROOM = 1.6e6, $ = (id) => document.getElementById(id); // ROOM keeps most of the storage free for the rest of the game
	const read = () => { try { const l = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(l) ? l.filter((r) => r && YF.STATIONS_ALL.includes(r.id) && r.made && typeof r.made === 'object' && /^data:image\/(webp|png|jpeg);/.test(r.pic)) : []; } catch (e) { return []; } };
	const write = (l) => { l = l.slice(0, MOST); while (l.length) { const s = JSON.stringify(l); if (s.length < ROOM) try { localStorage.setItem(KEY, s); return true; } catch (e) { /* full: the oldest goes */ } l.pop(); } return false; };

	Object.assign(YF.Desk.prototype, {
		mark() { const q = this.keep && !this.eating && this.keep.snap(); if (!q) return; if (this.past.length && this.past[0].phase !== q.phase) this.past = []; const top = this.past[this.past.length - 1]; if (!top || top.sig !== q.sig) this.past.push(q); if (this.past.length > 14) this.past.splice(1, 1); show(this); },
		drop() { for (const id of [...this.fingers.keys()]) this.up({pointerId: id}, true); },
		undo() { this.idle = 0; if (!this.keep || this.eating) { A.sfx('drop'); return false; } this.drop(); const now = this.keep.snap(); let q = null; if (now) do q = this.past.pop(); while (q && q.sig === now.sig); if (!q || q.phase !== now.phase) { if (now) this.past = [now]; A.sfx('drop'); show(this); return false; } this.keep.back(q); if (!this.past.length) this.past.push(q); A.sfx('whoosh'); this.react('nod'); show(this); return true; },
		again() { this.idle = 0; if (this.eating) { A.sfx('drop'); return; } this.drop(); const now = this.keep && this.keep.snap(), q = this.past[0]; if (now && q && q.phase === now.phase && q.sig !== now.sig) { this.past = [q]; this.keep.back(q); A.sfx('whoosh'); show(this); return; } const aim = YF.goal; YF.startSurprise(this.g, this.s.id); YF.goal = aim || null; },
		// a real picture of what stands there: drawn and read in the same moment
		photo(p, r) { const c = this.g.canvas, k = c.width / this.room.w, a = this.px(p), x = a.x * k, y = a.y * k, R = r * this.scale(p) * k, o = document.createElement('canvas'); o.width = o.height = 200; this.room.render(); o.getContext('2d').drawImage(c, x - R, y - R, R * 2, R * 2, 0, 0, 200, 200); return o.toDataURL('image/webp', 0.82); },
		save(made, pic) { if (!made || !pic) return; const one = JSON.stringify(made), l = read().filter((r) => JSON.stringify(r.made) !== one); l.unshift({id: this.s.id, made, pic}); write(l); const b = $('bookBtn'); if (b) { b.classList.remove('new'); void b.offsetWidth; b.classList.add('new'); } }
	});

	let desk = null; const word = (k) => YF.word(k);
	const button = (id, icon, label, on) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'round'; b.id = id; b.innerHTML = YF.icon(icon); b.dataset.l = label; b.addEventListener('click', on); return b; };
	const show = (D) => { const b = $('undoBtn'); if (b) b.classList.toggle('off', !(D && D.past.length)); };
	const make = () => {
		if ($('chef')) return; const box = document.createElement('div'); box.id = 'chef';
		box.append(button('undoBtn', 'undo', 'undo', () => desk && desk.undo()), button('againBtn', 'again', 'restart', () => desk && desk.again()), button('bookBtn', 'album', 'recipes', () => { A.sfx('tap'); open(desk.g); })); document.body.append(box);
		const d = document.createElement('dialog'); d.id = 'recipes'; d.setAttribute('aria-labelledby', 'recT'); d.innerHTML = '<header><h2 id="recT" data-w="recipes"></h2></header><p id="noRec" data-w="noRecipes"></p><div class="pages"></div>'; const x = button('', 'close', 'close', () => d.close()); x.removeAttribute('id'); x.classList.add('x'); d.firstChild.append(x); d.addEventListener('click', (e) => { if (e.target === d) d.close(); }); document.body.append(d);
	};
	const names = () => { for (const r of [$('chef'), $('recipes')]) { for (const e of r.querySelectorAll('[data-w]')) e.textContent = word(e.dataset.w); for (const e of r.querySelectorAll('[data-l]')) { e.setAttribute('aria-label', word(e.dataset.l)); e.title = word(e.dataset.l); } } };
	const open = (g) => {
		make(); names(); const d = $('recipes'), box = d.querySelector('.pages'), l = read(); box.textContent = ''; $('noRec').hidden = l.length > 0;
		for (const r of l) { const b = document.createElement('button'), i = new Image(); b.type = 'button'; b.className = 'tile card made'; i.src = r.pic; i.alt = ''; b.append(i); b.setAttribute('aria-label', YF.name(YF.SURPRISES.find((s) => s.id === r.id))); b.addEventListener('click', () => { d.close(); A.unlock(); A.sfx('surprise'); g.ui.setMode(g.ui.home(r.id)); YF.redo = r; YF.startSurprise(g, r.id); }); box.append(b); }
		d.showModal();
	};
	YF.book = {read, open, begin(D) { make(); names(); desk = D; show(D); $('chef').hidden = false; D.frees.push(() => { if (desk === D) { desk = null; $('chef').hidden = true; } }); const r = YF.redo; YF.redo = null; if (r && r.id === D.s.id) try { D.remake(r.made); } catch (e) { console.error(e); D.react('fake'); } }};
})();
