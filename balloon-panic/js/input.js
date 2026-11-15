/* Balloon Panic: InputManager. Up to 4 children touch the same screen at once.
   Every finger is owned by exactly one thing from touch-down to lift, so hands never fight:
     - tap another buddy                     -> the balloon flies to that buddy
     - tap the balloon (or your own buddy)   -> PASS: it goes to the next buddy round the circle
     - drag or swipe the balloon             -> it is thrown that way; a faster swipe is a faster throw
     - tap your prank button                 -> a silly face or dance; while you hold the balloon: a fake throw
   Hit tests are done on the screen, against where things appear in 3D, with generous finger-sized areas.
   Keyboard for testing on a computer:
     1 2 3 4  throw to that player · Space  pass to the next
     pass / prank per player:  P1 A / S · P2 L / K · P3 T / Y · P4 ArrowUp / ArrowDown */
(function () {
	'use strict';
	const BP = (window.BP = window.BP || {});
	const TAP = 26; // a finger that moved less than this (CSS pixels) was a tap
	const KEYS = [{pass: 'KeyA', prank: 'KeyS'}, {pass: 'KeyL', prank: 'KeyK'}, {pass: 'KeyT', prank: 'KeyY'}, {pass: 'ArrowUp', prank: 'ArrowDown'}];

	class Input {
		constructor(game) {
			this.game = game;
			this.stage = game.stage;
			this.owner = new Map(); // pointer id -> the gesture it started
			this.aim = null; // {obj, target}: where a drag is pointing right now
			this.handler = {down: (p) => this.down(p), move: (p) => this.move(p), up: (p) => this.up(p)};
			this.stage.pointer = this.handler;
			this.onKey = (e) => this.key(e);
			addEventListener('keydown', this.onKey);
		}

		// the objects someone is holding, the most urgent first
		held(ok = () => true) {
			return this.game.round.objs.filter((o) => o.state === 'held' && ok(o)).sort((a, b) => a.left - b.left);
		}

		key(e) {
			if (e.repeat || document.body.classList.contains('paused')) return;
			const g = this.game;
			const list = g.players.list;
			const n = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code);
			if (n >= 0 && list[n]) {
				const o = this.held((h) => h.holder !== list[n])[0];
				if (o) g.pass.pass(o, list[n], 0.6);

				return;
			}
			if (e.code === 'Space') {
				e.preventDefault();
				const o = this.held()[0];
				if (o) g.pass.pass(o, g.pass.next(o), 0.6);

				return;
			}
			list.forEach((b, i) => {
				if (b.bot || !KEYS[i]) return;
				if (e.code === KEYS[i].pass && b.obj) g.pass.pass(b.obj, g.pass.next(b.obj), 0.6);
				if (e.code === KEYS[i].prank) this.prank(b);
			});
		}

		prank(b) {
			const g = this.game;
			if (g.round.state !== 'play') return;
			const now = g.stage.time;
			if (now < b.teaseAt) return;
			b.teaseAt = now + 0.9;
			g.players.pressPrank(b);
			if (b.obj) {
				g.pass.fake(b);

				return;
			}
			b.tease();
			g.score.prank(b, 'tease');
			const f = b.face;
			f.y += 0.45;
			g.fx.burst('star', f, 5, b.tint);
			// everyone glances over: that is the distraction
			g.players.list.forEach((o) => o !== b && o.glance(b.face, 0.8));
		}

		// a held object under the finger (screen pixels)
		objAt(x, y) {
			const st = this.stage;
			let best = null;
			let bestD = Infinity;
			for (const o of this.held((h) => !h.holder.bot)) {
				const p = st.project(o.pos);
				const r = st.pxPerUnit(o.pos) * o.r * 1.15 + 34;
				const d = Math.hypot(x - p.x, y - p.y);
				if (d < r && d < bestD) {
					best = o;
					bestD = d;
				}
			}

			return best;
		}

		down(p) {
			if (this.owner.has(p.id)) return;
			const g = this.game;
			const P = g.players;
			// 1) a prank button
			const joker = P.prankAt(p.x, p.y);
			if (joker) {
				this.owner.set(p.id, {kind: 'btn'});
				this.prank(joker);

				return;
			}
			if (g.round.state !== 'play') return;
			// 2) the balloon itself, or the buddy holding it: the start of a pass, a drag or a swipe
			let obj = this.objAt(p.x, p.y);
			const b = P.at(p.x, p.y);
			if (!obj && b && b.obj && !b.bot && b.obj.state === 'held') obj = b.obj;
			if (obj) {
				this.owner.set(p.id, {kind: 'obj', obj, holder: obj.holder, x0: p.x, y0: p.y, x: p.x, y: p.y, trail: [{x: p.x, y: p.y, t: p.t}]});

				return;
			}
			// 3) another buddy: "throw it to them!"
			if (b) {
				const o = this.held((h) => h.holder !== b && !h.holder.bot)[0];
				this.owner.set(p.id, {kind: 'tap'});
				if (o) g.pass.pass(o, b, 0.55);
				else b.jump(0.07, 0.24);
			}
		}

		move(p) {
			const gs = this.owner.get(p.id);
			if (!gs || gs.kind !== 'obj') return;
			gs.x = p.x;
			gs.y = p.y;
			gs.trail.push({x: p.x, y: p.y, t: p.t});
			if (gs.trail.length > 8) gs.trail.shift();
			const o = gs.obj;
			if (o.state !== 'held' || o.holder !== gs.holder) return;
			// the balloon leans after the finger, like pulling on rubber
			const st = this.stage;
			const a = st.ground(gs.x0, gs.y0, o.pos.y);
			const b = st.ground(gs.x, gs.y, o.pos.y);
			const moved = Math.hypot(gs.x - gs.x0, gs.y - gs.y0);
			if (a && b) {
				const d = b.sub(a);
				const len = d.length();
				if (len > 0.001) d.multiplyScalar(Math.min(0.32, len * 0.4) / len);
				o.pull.copy(d);
			}
			this.aim = moved > TAP ? {obj: o, target: this.pick(gs)} : null;
		}

		// who a drag is pointing at: the buddy under the finger, else the closest one in that direction (on screen)
		pick(gs) {
			const st = this.stage;
			const P = this.game.players;
			const under = P.at(gs.x, gs.y);
			if (under && under !== gs.holder && !under.busy) return under;
			const from = st.project(gs.holder.mid);
			const ang = Math.atan2(gs.y - gs.y0, gs.x - gs.x0);
			let best = null;
			let bestD = 1.25;
			for (const b of P.list) {
				if (b === gs.holder || b.busy) continue;
				const m = st.project(b.mid);
				const a = Math.atan2(m.y - from.y, m.x - from.x);
				const diff = Math.abs(Math.atan2(Math.sin(a - ang), Math.cos(a - ang)));
				if (diff < bestD) {
					best = b;
					bestD = diff;
				}
			}

			return best;
		}

		up(p) {
			const gs = this.owner.get(p.id);
			if (!gs) return;
			this.owner.delete(p.id);
			if (gs.kind !== 'obj') return;
			this.finish(gs, p.t);
		}

		finish(gs, now) {
			const g = this.game;
			const o = gs.obj;
			if (this.aim && this.aim.obj === o) this.aim = null;
			o.pull.set(0, 0, 0);
			if (o.state !== 'held' || o.holder !== gs.holder) return;
			const moved = Math.hypot(gs.x - gs.x0, gs.y - gs.y0);
			if (moved < TAP) {
				g.pass.pass(o, g.pass.next(o), 0.5);

				return;
			}
			// how fast was the finger going at the end? (screens a second)
			const old = gs.trail.find((q) => now - q.t < 130) || gs.trail[0];
			const dt = Math.max(16, now - old.t) / 1000;
			const short = Math.min(this.stage.w, this.stage.h) || 1;
			const speed = Math.hypot(gs.x - old.x, gs.y - old.y) / dt / short;
			const power = Math.max(0.25, Math.min(1, speed / 2.6));
			g.pass.pass(o, this.pick(gs) || g.pass.next(o), power);
		}

		update() {}

		releaseAll() {
			this.owner.forEach((gs) => {
				if (gs.kind === 'obj') gs.obj.pull.set(0, 0, 0);
			});
			this.owner.clear();
			this.aim = null;
		}

		destroy() {
			removeEventListener('keydown', this.onKey);
			if (this.stage.pointer === this.handler) this.stage.pointer = null;
			this.owner.clear();
		}
	}

	BP.Input = Input;
})();
