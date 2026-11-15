/* Freeze Dash: the computer runners. Each bot only "presses its button" through the referee, like a child does,
   and only knows what a child knows: the light, the song ending, and how far everyone has got.
   Each has its own nerve (how long it dares to keep running) and reaction time, so some get caught too.
   Kind to small players: on Easy no bot crosses the line before the first player does,
   and a bot that gets far ahead waits (and dances) for the pack. */
(function () {
	'use strict';
	const RL = (window.RL = window.RL || {});
	const rand = (a, b) => a + Math.random() * (b - a);

	class Bots {
		// ids: the bot runner ids; diff: 'easy' | 'tricky'; attract: a demo race with no players
		constructor(ref, ids, {diff = 'easy', attract = false} = {}) {
			this.ref = ref;
			this.diff = diff;
			this.attract = attract;
			this.list = ids.map((id) => ({
				id, held: false, wait: rand(0.1, 0.5),
				nerve: rand(0, 1), // 1 = runs right up to the turn
				react: diff === 'easy' ? rand(0.25, 0.95) : rand(0.2, 0.75), // a few are slow enough to get caught (and go out)
				stopIn: -1, lastPhase: ''
			}));
		}

		think(dt) {
			const ref = this.ref;
			const people = ref.runners.filter((r) => r.human && (r.mode === 'run' || r.mode === 'wait')); // players still in the race
			const best = people.length ? Math.max(...people.map((r) => r.p)) : Infinity;
			const someoneHome = ref.runners.some((r) => r.human && r.mode === 'done');
			for (const b of this.list) {
				const r = ref.byId.get(b.id);
				if (b.lastPhase !== ref.phase) {
					// a new phase: decide how this bot reacts to it
					b.lastPhase = ref.phase;
					if (ref.phase === 'green') {
						b.wait = rand(0.05, 0.45); // a little slow off the mark sometimes
						b.stopIn = -1;
						b.nerve = Math.min(1, Math.max(0, b.nerve + rand(-0.25, 0.25)));
					} else if (ref.phase === 'turning') {
						b.stopIn = b.react * rand(0.7, 1.2);
					} else if (ref.phase === 'dash') {
						b.wait = rand(0, 0.3);
					}
				}
				let held = b.held;
				if (ref.phase === 'green' || ref.phase === 'dash' || (ref.phase === 'turnback' && ref.light === 'green')) {
					b.wait -= dt;
					held = b.wait <= 0;
					// the song is ending: the careful ones stop now
					if (ref.phase === 'green' && ref.warned && b.nerve < 0.55) held = false;
				} else if (ref.phase === 'turning' || ref.phase === 'red') {
					if (b.stopIn > 0) b.stopIn -= dt;
					held = held && b.stopIn > 0;
					if (ref.phase === 'red') held = false;
				} else {
					held = false;
				}
				if (!this.attract && people.length) {
					// rubber band: never run away from the children
					// (their patience grows with time, so a child who just stands still doesn't hold the race up forever)
					const lead = (this.diff === 'easy' ? 2.5 : 7) + Math.max(0, ref.clock - 30) * 0.4;
					if (r.p > best + lead) held = false;
					// on Easy, a player crosses the line first (unless they haven't moved for over a minute)
					if (this.diff === 'easy' && !someoneHome && ref.clock < 70 && r.p > ref.L - 0.8) held = false;
				}
				if (held !== b.held || ref.phase === 'turning') {
					b.held = held;
					ref.setInput(b.id, held);
				}
			}
		}
	}

	RL.Bots = Bots;
})();
