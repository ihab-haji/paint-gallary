/* Water Blaster Arena: what everyone sees around the play (the gameplay HUD), as crisp page elements laid over
   the 3D arena and pinned to it (every frame they follow where their spot in the arena is on screen).
   - Each corner: the player's face sticker inside a wetness ring that fills with water (blue, orange, red and
     shaking when nearly soaked), the wet % in a pill, and a star for every round they have won. A soaked player's
     badge wears a swim ring. Corners across the table are turned around, so everybody reads their own.
   - The water button on each deck shows the water left as a ring around it (drawn in 3D by arena.js).
   - Over the pool: the round number and who is still dry (faces); under it the current surprise and its timer.
   - Announcements as big cards (a second one faces the players at the top), the ready check and 3 · 2 · 1. */
(function () {
	'use strict';
	const WB = (window.WB = window.WB || {});
	const T = window.THREE;
	const num = (n) => (WB.Sound.state.lang === 'ar' ? Number(n).toLocaleString('ar-EG') : String(n));
	const pct = (n) => `${num(n)}${WB.Sound.state.lang === 'ar' ? '٪' : '%'}`;
	const el = (tag, cls, parent, html) => {
		const e = document.createElement(tag);
		if (cls) e.className = cls;
		if (html) e.innerHTML = html;
		if (parent) parent.appendChild(e);

		return e;
	};
	const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 6 6.6.8-4.9 4.6 1.3 6.5L12 17.2l-5.9 3.2 1.3-6.5L2.5 9.3l6.6-.8z"/></svg>';
	const CHECK = '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21"/><path d="M14 25l7 7 13-15"/></svg>';
	const ARROW = '<svg viewBox="0 0 60 40" aria-hidden="true"><path d="M4 14h30V4l22 16-22 16V26H4z"/></svg>';
	const SWIM = (c) => `<svg viewBox="0 0 120 44" aria-hidden="true"><ellipse cx="60" cy="22" rx="50" ry="15" fill="none" stroke="#163552" stroke-width="20"/><ellipse cx="60" cy="22" rx="50" ry="15" fill="none" stroke="${c}" stroke-width="13"/><ellipse cx="60" cy="22" rx="50" ry="15" fill="none" stroke="#fff" stroke-width="13" pathLength="100" stroke-dasharray="7 18"/></svg>`;

	class Hud {
		constructor(scene, L, fighters, round) {
			this.scene = scene;
			this.stage = scene.stage;
			this.L = L;
			this.fighters = fighters;
			this.top = fighters.some((f) => f.top);
			const root = (this.root = document.getElementById('hud3'));
			root.innerHTML = '';
			root.hidden = false;
			this.v = new T.Vector3();

			// corners
			this.corners = fighters.map((f) => {
				const c = L.corners[f.slot];
				const box = el('div', 'cb', root);
				box.style.setProperty('--c', f.player.color);
				// the % and the stars sit beside the face, on the side toward the middle of the table
				box.style.setProperty('--side', String(c.top ? -c.sx : c.sx));
				const face = el('div', 'cb-face', box, `<svg class="cb-ring" viewBox="0 0 120 120" aria-hidden="true"><circle class="bg" cx="60" cy="60" r="56"/><circle class="track" cx="60" cy="60" r="46"/><circle class="fill" cx="60" cy="60" r="46" pathLength="100" stroke-dasharray="0 100"/><circle class="edge" cx="60" cy="60" r="56"/></svg>`);
				const img = el('img', 'cb-img', face);
				img.alt = '';
				img.src = !f.bot && WB.faces && WB.faces[f.player.id] && WB.faces[f.player.id].src ? WB.faces[f.player.id].src : WB.Art.icon('bot-face');
				if (f.bot) img.classList.add('bot');
				const swim = el('div', 'cb-swim', face, SWIM(f.player.color));
				const pill = el('span', 'cb-pct', box);
				const stars = el('span', 'cb-stars', box);
				const check = el('div', 'cb-check', box, CHECK);

				return {f, c, box, face, fill: face.querySelector('.fill'), swim, pill, stars, check, shown: -1, wins: -1, out: null, tone: ''};
			});

			// over the pool: round + who is still dry
			this.roundEl = el('div', 'hud-round', root);
			this.roundTxt = el('b', '', this.roundEl);
			this.roundFaces = fighters.map((f) => {
				const i = el('img', f.bot ? 'bot' : '', this.roundEl);
				i.alt = '';
				i.src = !f.bot && WB.faces && WB.faces[f.player.id] ? WB.faces[f.player.id].src : WB.Art.icon('bot-face');

				return i;
			});
			this.round = round;
			this.roundTxt.textContent = WB.WORD('round').replace('{n}', num(round));
			// under the pool: the current surprise
			this.evEl = el('div', 'hud-ev', root, '<svg viewBox="0 0 80 80" aria-hidden="true"><circle class="track" cx="40" cy="40" r="33"/><circle class="fill" cx="40" cy="40" r="33" pathLength="100" stroke-dasharray="100 100"/></svg><img alt="">');
			this.evFill = this.evEl.querySelector('.fill');
			this.ev = null;
			// announcement cards (one for the bottom, one turned around for the top)
			this.cards = (this.top ? [false, true] : [false]).map((flip) => {
				const card = el('div', 'hud-card', root, '<img alt=""><b></b>');

				return {flip, card, img: card.querySelector('img'), txt: card.querySelector('b')};
			});
			this.ready = null;
			this.layout();
		}

		// where a spot in the arena is on screen
		at(x, y, h = 0) {
			this.v.set(WB.wx(x), h / 100, WB.wz(y));

			return this.stage.project(this.v);
		}

		// which way is "down" for someone sitting on this side (dy > 0: the bottom of the arena), as a CSS rotation
		turn(x, y, dy) {
			const a = this.at(x, y);
			const b = this.at(x, y + dy * 100);

			return Math.atan2(-(b.x - a.x), b.y - a.y);
		}

		layout() {
			const st = this.stage;
			const L = this.L;
			// a tall screen (a phone held upright) shows the arena turned sideways: keep every word upright there
			this.tall = st.h > st.w * 1.05;
			// sizes follow how big the arena is on this screen
			const ppu = st.pxPerUnit(new T.Vector3(0, 0, 0));
			this.root.style.setProperty('--u', `${Math.max(0.55, Math.min(1.25, ppu / 72))}`);
			this.corners.forEach((o) => {
				const c = o.c;
				o.rot = this.tall ? 0 : this.turn(c.cx, c.cy, c.top ? -1 : 1);
			});
			this.cards.forEach((cd) => {
				cd.rot = this.tall ? 0 : this.turn(L.W / 2, cd.flip ? 190 : L.H - 250, cd.flip ? -1 : 1);
				cd.card.style.display = this.tall && cd.flip ? 'none' : '';
			});
			this.bottomRot = this.tall ? 0 : this.turn(L.W / 2, L.H / 2, 1);
		}

		place(node, p, rot = 0, extra = '') {
			node.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -50%) rotate(${rot.toFixed(3)}rad)${extra}`;
		}

		/* ---------- every frame ---------- */
		update(time) {
			const s = this.scene;
			const P = this.L.pool;
			this.corners.forEach((o) => {
				const {f, c} = o;
				const w = Math.round(f.wet);
				const crit = f.wet >= 75 && !f.out;
				const shake = crit ? Math.sin(time * 40) * 2 : 0;
				this.place(o.box, this.at(c.avatar.x + shake, c.avatar.y, 12), o.rot);
				const tone = f.out ? 'out' : f.wet < 50 ? 'blue' : f.wet < 75 ? 'orange' : 'red';
				if (tone !== o.tone) {
					o.tone = tone;
					o.box.dataset.tone = tone;
				}
				if (o.out !== f.out) {
					o.out = f.out;
					o.box.classList.toggle('out', f.out);
				}
				if (o.shown !== w) {
					o.shown = w;
					o.fill.setAttribute('stroke-dasharray', `${w} 100`);
					o.pill.textContent = pct(w);
				}
				if (o.wins !== f.wins) {
					o.wins = f.wins;
					const n = Math.min(f.wins, 5);
					o.stars.innerHTML = STAR.repeat(n) + (f.wins > 5 ? `<i>+${num(f.wins - 5)}</i>` : '');
				}
				// the ring of water left round the water button (3D, on the deck)
				const deck = s.arena.decks[f.slot];
				if (deck) {
					const low = f.tank < 20;
					deck.tank.uniforms.frac.value = f.tank / 100;
					deck.tank.uniforms.col.value.set(low ? (Math.sin(time * 12) > 0 ? '#ff4757' : '#ffa53d') : '#3ec5ff');
					deck.tank.uniforms.alpha.value = f.out ? 0.4 : 1;
					deck.icon.material.opacity = f.out ? 0.35 : f.tank < 1 ? 0.5 + 0.5 * Math.abs(Math.sin(time * 6)) : 1;
				}
			});
			this.place(this.roundEl, this.at(P.x, P.y - P.ry - 70, 10), this.bottomRot);
			this.roundFaces.forEach((img, i) => img.classList.toggle('gone', this.fighters[i].out));
			if (this.ev) {
				const f = Math.max(0, 1 - (this.stage.time - this.ev.start) / this.ev.dur);
				this.evFill.setAttribute('stroke-dasharray', `${(f * 100).toFixed(1)} 100`);
				this.place(this.evEl, this.at(P.x, P.y + P.ry + 72, 10), this.bottomRot, ` translateY(${(Math.sin(time * 6) * 2).toFixed(1)}px)`);
			}
			if (this.ready) {
				this.ready.forEach((r) => {
					if (r.done) return;
					const D = r.pad.deck;
					const k = (time * 1.1) % 1;
					D.ready.scale.setScalar(1 + k * 0.5);
					D.ready.material.opacity = 1 - k;
					const c = r.pad.corner;
					const b = c.button;
					const mx = b.x + (this.L.W / 2 - b.x) * 0.16;
					const my = b.y + (this.L.H / 2 - b.y) * 0.3;
					const bob = 0.5 + Math.sin(time * 7) * 0.5;
					const pa = this.at(mx + (b.x - mx) * bob * 0.3, my + (b.y - my) * bob * 0.3, 30);
					const pb = this.at(b.x, b.y, 10);
					this.place(r.arrow, pa, Math.atan2(pb.y - pa.y, pb.x - pa.x));
				});
			}
			this.floaters(time);
		}

		/* ---------- the current surprise ---------- */
		event(key, icon, dur) {
			this.ev = key ? {key, dur, start: this.stage.time} : null;
			this.evEl.classList.toggle('on', !!key);
			if (key) this.evEl.querySelector('img').src = WB.Art.icon(icon);
		}

		/* ---------- announcements ---------- */
		announce(text, iconKey) {
			const L = this.L;
			this.cards.forEach((cd) => {
				cd.txt.textContent = text;
				cd.img.hidden = !iconKey;
				if (iconKey) cd.img.src = WB.Art.icon(iconKey);
				const p = this.tall ? {x: this.stage.w / 2, y: this.stage.h * 0.62} : this.at(L.W / 2, cd.flip ? 190 : L.H - 250, 20);
				this.place(cd.card, p, cd.rot);
				cd.card.classList.remove('show');
				void cd.card.offsetWidth;
				cd.card.classList.add('show');
			});
		}

		/* ---------- ready check ---------- */
		showReady(pads) {
			this.ready = pads.map((p) => {
				const arrow = el('div', 'hud-arrow', this.root, ARROW);
				arrow.style.setProperty('--c', p.fighter.player.color);
				if (p.deck) p.deck.ready.visible = true;

				return {pad: p, arrow, done: false};
			});
		}

		markReady(slot) {
			const r = this.ready && this.ready.find((q) => q.pad.slot === slot);
			if (!r || r.done) return false;
			r.done = true;
			r.arrow.remove();
			if (r.pad.deck) r.pad.deck.ready.visible = false;
			const o = this.corners.find((q) => q.f.slot === slot);
			if (o) o.check.classList.add('on');

			return true;
		}

		get allReady() {
			return !this.ready || this.ready.every((r) => r.done);
		}

		hideReady() {
			if (!this.ready) return;
			this.ready.forEach((r) => {
				r.arrow.remove();
				if (r.pad.deck) r.pad.deck.ready.visible = false;
			});
			this.corners.forEach((o) => o.check.classList.remove('on'));
			this.ready = null;
		}

		/* ---------- 3 · 2 · 1 · SPLASH ---------- */
		countdown(text) {
			const P = this.L.pool;
			(this.top && !this.tall ? [false, true] : [false]).forEach((flip) => {
				const t = el('div', `hud-count${this.top ? ' small' : ''}`, this.root);
				t.textContent = text;
				this.place(t, this.at(P.x, flip ? P.y - 40 : P.y + 40, 20), flip ? this.bottomRot + Math.PI : this.bottomRot);
				setTimeout(() => t.remove(), 950);
			});
		}

		// a big word over a splasher (TOTALLY SOAKED!), facing whoever sits on that side
		shout(f, text, color = '#ffffff') {
			this.float(f, text, color, 'hud-shout', 2.1, 230);
		}

		// a small word over a splasher (+55, 100%)
		pop(f, text, color = '#ffffff') {
			this.float(f, text, color, 'hud-pop', 1.4, 200);
		}

		float(f, text, color, cls, life, h) {
			const t = el('div', cls, this.root);
			t.textContent = text;
			t.style.color = color;
			this.floating = this.floating || [];
			this.floating.push({t, f, x: f.x, y: f.y, h, born: this.stage.time, life, rot: this.tall ? 0 : this.turn(f.x, f.y, f.top ? -1 : 1)});
		}

		floaters() {
			if (!this.floating || !this.floating.length) return;
			const now = this.stage.time;
			this.floating = this.floating.filter((o) => {
				const age = now - o.born;
				if (age > o.life) {
					o.t.remove();

					return false;
				}
				const rise = age > o.life - 0.5 ? (age - (o.life - 0.5)) * 80 : 0;
				this.place(o.t, this.at(o.x, o.y, o.h + rise), o.rot);

				return true;
			});
		}

		destroy() {
			this.root.innerHTML = '';
			this.floating = [];
		}
	}

	WB.Hud = Hud;
})();
