/* Freeze Dash: the race's on-screen parts (DOM over the 3D field).
     RL.Hud.light(kind, text)          the big pill: 'green' (runner icon) · 'red' (stop hand) · 'count' (3, 2, 1)
     RL.Hud.dots(round, total)         which round this is
     RL.Hud.rail.build(list) / .update(runners, L) / .caught(id)   every runner's head on the way to the flag
     RL.Hud.pads.build(people, onHold)  one big hold button per player, in their own corner; many fingers at once
     RL.Hud.pads.set(id, cls, on) / .say(id, text, ms)
     RL.Hud.roundCard(small, big)      "Round 2 · Sunset Beach"
     RL.Hud.ICON                       the drawn icons (run, stop, star, clock, finger, bot) */
(function () {
	'use strict';
	const RL = (window.RL = window.RL || {});
	const $ = (id) => document.getElementById(id);
	const INK = '#24124d';

	const ICON = {
		// a little runner mid-stride
		run: `<svg viewBox="0 0 48 48" aria-hidden="true"><g fill="#13994a" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">
			<circle cx="29" cy="9" r="5.5"/>
			<path d="M24 16.5c4-1.5 8 .5 9.5 4l2 5 6 2.5-1.6 4-8-3.2-1.4-3.6-3 7 6 5.3-1.3 9-4.6-.6 1-6.8-7.5-5.8-3.2 6.4-8.4 1.6-.8-4.4 6-1.2 5.6-12.2-3.6 1.6-3.2 6-4-2 4-7.2z"/></g></svg>`,
		// an open hand: stop!
		stop: `<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#c81e3c" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"
			d="M14 26V14.5a3 3 0 0 1 6 0V23V9.5a3 3 0 0 1 6 0V23V11.5a3 3 0 0 1 6 0V24v-7.5a3 3 0 0 1 6 0V29c0 9-5.5 15-13.5 15-6 0-9-3-12-8l-4.5-7.5a3 3 0 0 1 5-3.2z"/></svg>`,
		star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6l2.8 6 6.5.7-4.9 4.4 1.4 6.4L12 16.8 6.2 20.1l1.4-6.4L2.7 9.3l6.5-.7z"/></svg>',
		clock: `<svg viewBox="0 0 24 24" aria-hidden="true" style="fill:none;stroke:${INK};stroke-width:2.2;stroke-linecap:round"><circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 2M10 3h4M18.5 6.5l1.5-1.5"/></svg>`,
		finger: `<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#fff" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"
			d="M17 6.5a3.5 3.5 0 0 1 7 0V22l2-.6a3.4 3.4 0 0 1 4.3 2.6l3.4-.6a3.4 3.4 0 0 1 4 3l2.5-.2a3.4 3.4 0 0 1 3.6 3.4V36c0 6-4.5 10-11 10h-5c-4.4 0-7.4-2-9.4-5.6L9.3 31a3.6 3.6 0 0 1 5.6-4.4l2.1 2.4z"/></svg>`,
		bot: (c) => `<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="9" y="12" width="30" height="27" rx="11" fill="#e9eef5" stroke="${INK}" stroke-width="2.4"/>
			<rect x="14" y="19" width="20" height="12" rx="6" fill="#22304a"/><circle cx="20" cy="25" r="2.4" fill="#7ef0ff"/><circle cx="28" cy="25" r="2.4" fill="#7ef0ff"/>
			<path d="M24 12V6" stroke="${INK}" stroke-width="2.4"/><circle cx="24" cy="5" r="3" fill="${c}" stroke="${INK}" stroke-width="2"/></svg>`
	};

	/* ---------- the light ---------- */
	let lastKind = '';
	function light(kind, text) {
		const el = $('light');
		if (kind !== lastKind || kind === 'count') {
			el.classList.remove('flip');
			void el.offsetWidth;
			el.classList.add('flip');
			$('lightIc').innerHTML = kind === 'green' ? ICON.run : kind === 'red' ? ICON.stop : ICON.clock;
		}
		lastKind = kind;
		el.className = `light ${kind} flip`;
		$('lightWord').textContent = text;
		document.body.classList.toggle('light-green', kind === 'green');
		document.body.classList.toggle('light-red', kind === 'red' || kind === 'count');
	}

	// how many runners are still in: drops (and shakes) every time someone is out
	function left(n, total) {
		$('leftIc').innerHTML = ICON.run;
		$('leftN').textContent = n;
		$('leftPill').setAttribute('aria-label', `${n} / ${total}`);
		const el = $('leftPill');
		el.classList.remove('drop');
		void el.offsetWidth;
		if (n < total) el.classList.add('drop');
	}

	function dots(round, total) {
		$('roundDots').innerHTML = Array.from({length: total}, (_, i) => `<i class="${i === round ? 'on' : i < round ? 'done' : ''}"></i>`).join('');
	}

	/* ---------- the progress rail ---------- */
	const rail = {
		els: new Map(),
		build(list) {
			const root = $('rail');
			root.querySelectorAll('.rail-dot').forEach((d) => d.remove());
			this.els.clear();
			list.forEach((r) => {
				const d = document.createElement('span');
				d.className = `rail-dot${r.me ? ' me' : ''}`;
				d.style.setProperty('--c', r.color);
				if (r.me && r.img) d.innerHTML = `<img src="${r.img}" alt="">`;
				root.appendChild(d);
				this.els.set(r.id, d);
			});
		},
		update(runners, L) {
			runners.forEach((r) => {
				const d = this.els.get(r.id);
				if (d) d.style.insetInlineStart = `${Math.min(100, (r.p / L) * 100).toFixed(2)}%`;
			});
		},
		caught(id) {
			const d = this.els.get(id);
			if (d) d.classList.add('out');
		}
	};

	/* ---------- the hold buttons ---------- */
	const pads = {
		els: new Map(),
		timers: new Map(),
		// people: [{id, color, name, img, corner}]; onHold(id, held) fires on every change
		build(people, onHold) {
			const root = $('pads');
			root.innerHTML = '';
			this.els.clear();
			people.forEach((p) => {
				const el = document.createElement('div');
				el.className = `pad c${p.corner}`;
				el.style.setProperty('--c', p.color);
				el.innerHTML = `<button class="pad-btn" type="button" aria-label="${p.name}"><img src="${p.img}" alt="" draggable="false"></button>
					<span class="pad-name"></span><span class="pad-say"></span><span class="pad-hint">${ICON.finger}</span>`;
				el.querySelector('.pad-name').textContent = p.name;
				const btn = el.querySelector('.pad-btn');
				// every finger on this button counts; the button is held while at least one is down
				const fingers = new Set();
				const change = () => {
					const held = fingers.size > 0;
					if (held === el.classList.contains('held')) return;
					el.classList.toggle('held', held);
					onHold(p.id, held);
				};
				btn.addEventListener('pointerdown', (e) => {
					e.preventDefault();
					try {
						btn.setPointerCapture(e.pointerId);
					} catch (err) {
						/* synthetic events */
					}
					fingers.add(e.pointerId);
					change();
				});
				const up = (e) => {
					fingers.delete(e.pointerId);
					change();
				};
				['pointerup', 'pointercancel', 'lostpointercapture'].forEach((type) => btn.addEventListener(type, up));
				btn.addEventListener('contextmenu', (e) => e.preventDefault());
				el.release = () => {
					fingers.clear();
					change();
				};
				el.press = (on) => {
					if (on) fingers.add('key');
					else fingers.delete('key');
					change();
				};
				root.appendChild(el);
				this.els.set(p.id, el);
			});
		},
		set(id, cls, on = true) {
			const el = this.els.get(id);
			if (el) el.classList.toggle(cls, on);
		},
		all(cls, on) {
			this.els.forEach((el) => el.classList.toggle(cls, on));
		},
		say(id, text, ms = 0) {
			const el = this.els.get(id);
			if (!el) return;
			el.querySelector('.pad-say').textContent = text;
			el.classList.add('say');
			clearTimeout(this.timers.get(id));
			if (ms) this.timers.set(id, setTimeout(() => el.classList.remove('say'), ms));
		},
		hush(id) {
			const el = this.els.get(id);
			if (el) el.classList.remove('say');
		},
		press(id, on) {
			const el = this.els.get(id);
			if (el) el.press(on);
		},
		releaseAll() {
			this.els.forEach((el) => el.release());
		}
	};

	function roundCard(small, big) {
		const el = $('roundCard');
		$('roundNo').textContent = small;
		$('roundName').textContent = big;
		el.classList.remove('show');
		void el.offsetWidth;
		el.classList.add('show');
	}

	RL.Hud = {light, left, dots, rail, pads, roundCard, ICON};
})();
