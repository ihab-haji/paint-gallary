/* Freeze Dash: the referee. The one authority on the race: the light, its random timing, every runner's position and speed,
   who got caught, who crossed the line and in what order. It knows nothing about Three.js or the page:
     const ref = new RL.Referee({runners: [{id, vmax}], level, diff})
     ref.setInput(id, held)          a player's button (or a bot's choice): the only thing a runner can send
     ref.step(1 / 60)                one fixed tick; returns the events that happened in it
     ref.snapshot()                  plain data for the view (and, one day, for a network room to broadcast)
   Caught moving while Tilly watches = OUT of the race (they watch the rest from the side).
   Events: count {n} · green {dur} · warn · twitch · red · scan · caught {id, left} · turnback · bounce {id} · mud {id}
           finish {id, place, time} · dash · over {ranking} */
(function () {
	'use strict';
	const RL = (window.RL = window.RL || {});

	const TRACK = 30; // start line to finish line
	const STEP = 1 / 60;
	const ACCEL = 7.5; // 0 to full speed in about a third of a second
	const DECEL = 15; // full speed to a stop in about a sixth of a second: letting go really stops you
	const MOVING = 0.3; // faster than this while she is watching = caught

	// how the light behaves, by difficulty and by round (rounds get a little sneakier)
	const TIMING = {
		easy: {green: [[3.2, 6.5], [2.8, 6], [2.4, 5.6]], red: [1.4, 3], grace: [1.05, 0.95, 0.85], short: 0.08, twitch: [0.2, 0.35, 0.5]},
		tricky: {green: [[2.2, 7], [2, 6.5], [2, 6]], red: [1, 4], grace: [0.75, 0.65, 0.55], short: 0.16, twitch: [0.35, 0.5, 0.65]}
	};
	const TURN = 0.45; // Tilly turning around to look
	const TURN_BACK = 0.5;
	const DASH = 4; // after the first runner finishes: everyone else gets one last run in

	const rand = (a, b) => a + Math.random() * (b - a);

	class Referee {
		// runners: [{id, vmax, human}]; level: 0, 1, 2 (the round); diff: 'easy' | 'tricky'; layout: [{kind: 'pad'|'mud', at, len}]
		constructor({runners, level = 0, diff = 'easy', layout = [], countdown = true}) {
			this.L = TRACK;
			this.T = TIMING[diff] || TIMING.easy;
			this.level = Math.min(2, level);
			this.layout = layout;
			this.runners = runners.map((r) => ({
				id: r.id, human: !!r.human, vmax: r.vmax || 2.4, p: 0, prevP: 0, v: 0, held: false, mode: 'wait',
				outT: 0, out: 0, air: 0, airDur: 0, safe: false, place: 0, time: 0, caught: 0, hits: new Set()
			}));
			this.byId = new Map(this.runners.map((r) => [r.id, r]));
			this.phase = countdown ? 'count' : 'green';
			this.t = 0;
			this.clock = 0; // race time since GO
			this.light = countdown ? 'red' : 'green';
			this.watching = false; // Tilly's eyes are open and catching
			this.places = 0;
			this.outs = 0;
			this.out = [];
			this.n = 4;
			if (!countdown) this.goGreen();
		}

		setInput(id, held) {
			const r = this.byId.get(id);
			if (r) r.held = !!held;
		}

		emit(type, data = {}) {
			this.out.push({type, ...data});
		}

		goGreen() {
			this.phase = 'green';
			this.t = 0;
			this.light = 'green';
			this.watching = false;
			const short = Math.random() < this.T.short;
			const [a, b] = short ? [1.2, 1.9] : this.T.green[this.level];
			this.greenDur = rand(a, b);
			this.warned = false;
			// a fake-out: she twitches as if to turn, and doesn't
			this.twitchAt = !short && this.greenDur > 3 && Math.random() < this.T.twitch[this.level] ? rand(1.1, this.greenDur - 1.4) : -1;
			this.runners.forEach((r) => (r.safe = false));
			this.emit('green', {dur: this.greenDur});
		}

		step(dt = STEP) {
			this.out = [];
			this.t += dt;
			if (this.phase !== 'count' && this.phase !== 'over') this.clock += dt;
			switch (this.phase) {
				case 'count': {
					// 3, 2, 1 ... GO (Tilly is still looking: nobody moves yet)
					const n = 3 - Math.floor(this.t / 0.85);
					if (n !== this.n && n >= 0) {
						this.n = n;
						if (n > 0) this.emit('count', {n});
					}
					if (this.t >= 0.85 * 3) {
						this.runners.forEach((r) => (r.mode = 'run'));
						this.phase = 'turnback';
						this.t = 0;
						this.light = 'green';
						this.emit('turnback', {go: true});
					}
					break;
				}
				case 'green':
					if (!this.warned && this.t >= this.greenDur - 0.75) {
						this.warned = true;
						this.emit('warn');
					}
					if (this.twitchAt > 0 && this.t >= this.twitchAt) {
						this.twitchAt = -1;
						this.emit('twitch');
					}
					if (this.t >= this.greenDur) {
						this.phase = 'turning';
						this.t = 0;
						this.light = 'red';
						this.redDur = rand(this.T.red[0], this.T.red[1]);
						this.emit('red');
					}
					break;
				case 'turning':
					if (this.t >= TURN) {
						this.phase = 'red';
						this.t = 0;
					}
					break;
				case 'red':
					// the grace counts from the moment the light changed: a small child's reaction time, then she sees everything
					if (!this.watching && TURN + this.t >= this.T.grace[this.level]) {
						this.watching = true;
						this.emit('scan');
					}
					if (this.t >= this.redDur) {
						this.watching = false;
						this.phase = 'turnback';
						this.t = 0;
						this.light = 'green'; // she is turning away: safe to go again
						this.emit('turnback');
					}
					break;
				case 'turnback':
					if (this.t >= TURN_BACK) this.goGreen();
					break;
				case 'dash':
					if (this.t >= DASH || this.dashDone()) this.finish();
					break;
				default:
					break;
			}
			this.runners.forEach((r) => this.move(r, dt));
			if (this.phase !== 'count' && this.phase !== 'over' && this.allSettled()) this.finish();

			return this.out;
		}

		move(r, dt) {
			r.prevP = r.p;
			const L = this.L;
			if (r.mode === 'wait') return;
			if (r.mode === 'out') {
				// caught: out of this race, frozen where Tilly saw them
				r.v = 0;
				r.outT += dt;

				return;
			}
			if (r.mode === 'done') {
				// over the line: jog on a few steps and stop to cheer
				const stopAt = L + 1.2 + Math.min(r.place, 6) * 0.15;
				r.v = r.p < stopAt ? Math.max(0.6, r.v - DECEL * 0.15 * dt) : Math.max(0, r.v - DECEL * dt);
				r.p = Math.min(stopAt, r.p + r.v * dt);

				return;
			}
			// running: hold = speed up, let go = stop
			const slow = this.inMud(r) ? 0.5 : 1;
			const top = r.vmax * slow;
			const want = r.held && this.phase !== 'over' ? top : 0;
			if (r.v < want) r.v = Math.min(want, r.v + ACCEL * dt);
			else r.v = Math.max(want, r.v - DECEL * dt);
			if (r.air > 0) {
				// in the air after a bounce pad: you cannot stop mid-jump
				r.air -= dt;
				r.v = Math.max(r.v, r.vmax * 1.5);
			}
			r.p += r.v * dt;
			this.touchLayout(r);
			// caught moving while she is watching
			if (this.watching && !r.safe && (r.v > MOVING || r.air > 0)) {
				// caught moving: out of the race (they watch the rest from the side)
				r.caught++;
				r.mode = 'out';
				r.outT = 0;
				r.out = ++this.outs;
				r.v = 0;
				r.air = 0;
				this.emit('caught', {id: r.id, left: this.left()});
			}
			if (r.p >= L) {
				r.p = L;
				r.mode = 'done';
				r.place = ++this.places;
				r.time = this.clock;
				r.air = 0;
				this.emit('finish', {id: r.id, place: r.place, time: r.time});
				if (r.place === 1 && this.phase !== 'dash') {
					// one last green run for everyone else (she turns to cheer and stops catching)
					this.phase = 'dash';
					this.t = 0;
					this.light = 'green';
					this.watching = false;
					this.emit('dash');
				}
			}
		}

		// everyone who matters is in: every player (or, with no players, every runner)
		dashDone() {
			const people = this.runners.filter((r) => r.human);

			return (people.length ? people : this.runners).every((r) => r.mode !== 'run') && this.t > 1.2;
		}

		// how many runners are still in the race
		left() {
			return this.runners.filter((r) => r.mode === 'run' || r.mode === 'wait').length;
		}

		// the race is over when nobody who matters can still run: every player is out or home
		// (a short pause first, so the last elimination can be seen)
		allSettled() {
			const people = this.runners.filter((r) => r.human);
			const list = people.length ? people : this.runners;

			return list.every((r) => r.mode === 'done' || (r.mode === 'out' && r.outT > 1.8));
		}

		inMud(r) {
			return this.layout.some((it) => it.kind === 'mud' && r.p >= it.at && r.p <= it.at + it.len);
		}

		touchLayout(r) {
			for (const it of this.layout) {
				if (r.hits.has(it)) continue;
				if (it.kind === 'pad' && r.prevP < it.at && r.p >= it.at) {
					r.hits.add(it);
					r.air = 0.62;
					r.airDur = 0.62;
					this.emit('bounce', {id: r.id});
				} else if (it.kind === 'mud' && r.p >= it.at && r.prevP < it.at) {
					r.hits.add(it);
					this.emit('mud', {id: r.id});
				}
			}
		}

		finish() {
			this.phase = 'over';
			this.t = 0;
			this.watching = false;
			this.emit('over', {ranking: this.ranking()});
		}

		// finishers in the order they crossed, then everyone else by how far they got
		ranking() {
			const rank = (r) => (r.place ? 0 : r.mode === 'out' ? 2 : 1);
			return this.runners.slice().sort((a, b) => rank(a) - rank(b) || (a.place ? a.place - b.place : rank(a) === 2 ? b.out - a.out : b.p - a.p)).map((r) => r.id);
		}

		snapshot() {
			return {
				phase: this.phase, t: this.t, light: this.light, watching: this.watching, greenDur: this.greenDur || 0, clock: this.clock,
				runners: this.runners.map(({id, p, v, mode, air, airDur, outT, place, time}) => ({id, p, v, mode, air, airDur, outT, place, time}))
			};
		}
	}

	Referee.STEP = STEP;
	Referee.TRACK = TRACK;
	RL.Referee = Referee;
})();
