/* Hero Brawl: the in-fight HUD and the controls.
     const hud = new HB.Hud({press(action), hold(dir, on)})
     hud.setNames(hero, giant)  hud.setFaces(heroSrc, giantSrc)  hud.hp({kid, giant})  hud.meter(v)  hud.pips(wins)
     hud.banner(text, kind)  hud.hint(kind | null)  hud.track(stage, worldPos)  hud.hit(who)  hud.reset()
   Controls: every button reacts on pointerdown (no waiting for a click), move buttons are held, many fingers at once.
   Keyboard for testing: arrows / A D, Up / W / Space = jump, J or Z = punch, K or X = kick, L or C = super, Esc = pause. */
(function () {
	'use strict';
	const HB = (window.HB = window.HB || {});
	const $ = (id) => document.getElementById(id);

	const HINT_ICONS = {
		jump: '<svg viewBox="0 0 48 48"><path d="M24 38V12M12 23l12-12 12 12"/></svg>',
		back: '<svg viewBox="0 0 48 48"><path d="M29 10 15 24l14 14"/></svg>',
		backR: '<svg viewBox="0 0 48 48"><path d="M19 10l14 14-14 14"/></svg>'
	};

	class Hud {
		constructor(ctl) {
			this.ctl = ctl;
			this.el = {
				heroBar: $('heroBar'), giantBar: $('giantBar'),
				heroHp: $('heroBar').querySelector('.hp'), giantHp: $('giantBar').querySelector('.hp'),
				meter: $('meter'), track: $('meter').querySelector('.meter-track'),
				heroPips: $('heroPips'), giantPips: $('giantPips'),
				banner: $('banner'), bubble: $('bubble'), superBtn: $('superBtn'), jumpBtn: $('jumpBtn'),
				leftBtn: $('leftBtn'), rightBtn: $('rightBtn')
			};
			this.hintKind = null;
			this.bind();
		}

		bind() {
			const held = new Map(); // pointerId -> dir
			document.querySelectorAll('.ctl').forEach((b) => {
				const act = b.dataset.act;
				const dir = b.dataset.hold;
				b.addEventListener('pointerdown', (e) => {
					e.preventDefault();
					try {
						b.setPointerCapture(e.pointerId);
					} catch (err) {
						/* synthetic */
					}
					b.classList.add('down');
					HB.Sound.unlock();
					if (act) this.ctl.press(act);
					if (dir) {
						held.set(e.pointerId, dir);
						this.ctl.hold(dir, true);
					}
				});
				const up = (e) => {
					b.classList.remove('down');
					const d = held.get(e.pointerId);
					if (d) {
						held.delete(e.pointerId);
						if (![...held.values()].includes(d)) this.ctl.hold(d, false);
					}
				};
				b.addEventListener('pointerup', up);
				b.addEventListener('pointercancel', up);
				b.addEventListener('lostpointercapture', up);
				b.addEventListener('contextmenu', (e) => e.preventDefault());
			});
			const KEYS = {
				ArrowLeft: ['hold', 'left'], a: ['hold', 'left'], A: ['hold', 'left'],
				ArrowRight: ['hold', 'right'], d: ['hold', 'right'], D: ['hold', 'right'],
				ArrowUp: ['press', 'jump'], w: ['press', 'jump'], W: ['press', 'jump'], ' ': ['press', 'jump'],
				j: ['press', 'punch'], J: ['press', 'punch'], z: ['press', 'punch'], Z: ['press', 'punch'],
				k: ['press', 'kick'], K: ['press', 'kick'], x: ['press', 'kick'], X: ['press', 'kick'],
				l: ['press', 'super'], L: ['press', 'super'], c: ['press', 'super'], C: ['press', 'super']
			};
			addEventListener('keydown', (e) => {
				if (!document.body.classList.contains('fighting')) return;
				const k = KEYS[e.key];
				if (!k) return;
				e.preventDefault();
				HB.Sound.unlock();
				if (k[0] === 'hold') this.ctl.hold(k[1], true);
				else if (!e.repeat) this.ctl.press(k[1]);
			});
			addEventListener('keyup', (e) => {
				const k = KEYS[e.key];
				if (k && k[0] === 'hold') this.ctl.hold(k[1], false);
			});
			addEventListener('blur', () => {
				this.ctl.hold('left', false);
				this.ctl.hold('right', false);
			});
		}

		setNames(hero, giant) {
			$('heroName').textContent = hero;
			$('giantName').textContent = giant;
		}

		setFaces(hero, giant) {
			$('heroFace').src = hero;
			if (giant) $('giantFace').src = giant;
		}

		hp({kid, giant}) {
			[[this.el.heroHp, kid], [this.el.giantHp, giant]].forEach(([el, v]) => {
				const f = Math.max(0, v) / 100;
				el.style.setProperty('--v', f.toFixed(3));
				el.style.setProperty('--chip', f.toFixed(3));
				el.classList.toggle('low', f < 0.3);
			});
		}

		hit(who) {
			const bar = who === 'kid' ? this.el.heroBar : this.el.giantBar;
			bar.classList.remove('hit');
			void bar.offsetWidth;
			bar.classList.add('hit');
		}

		meter(v) {
			this.el.track.style.setProperty('--m', (v / 100).toFixed(3));
			const full = v >= 100;
			this.el.meter.classList.toggle('full', full);
			this.el.superBtn.classList.toggle('ready', full);
		}

		pips(wins) {
			[...this.el.heroPips.children].forEach((p, i) => p.classList.toggle('won', i < wins.kid));
			[...this.el.giantPips.children].forEach((p, i) => p.classList.toggle('won', i < wins.giant));
		}

		banner(text, kind = '') {
			const b = this.el.banner;
			b.className = 'banner';
			b.textContent = text;
			void b.offsetWidth;
			b.className = `banner show ${kind}`;
		}

		// kind: 'jump' | 'back' | null; dirBack: which arrow means "back" right now (-1 = left)
		hint(kind, dirBack = -1) {
			this.hintKind = kind;
			const bub = this.el.bubble;
			[this.el.jumpBtn, this.el.leftBtn, this.el.rightBtn].forEach((b) => b.classList.remove('hint'));
			if (!kind) {
				bub.classList.add('hidden');

				return;
			}
			bub.className = `bubble ${kind}`;
			bub.innerHTML = kind === 'jump' ? HINT_ICONS.jump : dirBack < 0 ? HINT_ICONS.back : HINT_ICONS.backR;
			if (kind === 'jump') this.el.jumpBtn.classList.add('hint');
			else (dirBack < 0 ? this.el.leftBtn : this.el.rightBtn).classList.add('hint');
		}

		// keep the hint bubble over the hero's head
		track(stage, pos) {
			if (!this.hintKind) return;
			const p = stage.project(pos);
			this.el.bubble.style.transform = `translate(${p.x}px, ${p.y}px)`;
		}

		reset() {
			this.hp({kid: 100, giant: 100});
			this.meter(0);
			this.hint(null);
		}
	}

	HB.Hud = Hud;
})();
