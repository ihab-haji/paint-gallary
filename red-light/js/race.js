/* Freeze Dash: one race on the field. Builds the arena, Tilly and the runners, runs the referee on a fixed 60 Hz tick
   (the view interpolates between ticks, so motion is smooth at any frame rate) and turns the referee's events into
   motion, light, particles and sound. The page (main.js) owns the screens; this owns the 3D.
     const race = new RL.Race(stage, fx, {cast, round, diff, attract})
     race.onEvent = (ev) => {}       every referee event, after the race has shown it
     race.ready() / race.go()        the ready check, then 3, 2, 1, GO
     race.hold(id, held)             a player's button
     race.update(dt)                 every frame
     race.podium(ids)                the top three on the podium, everyone else cheering behind */
(function () {
	'use strict';
	const RL = (window.RL = window.RL || {});
	const K = window.Kit3D;
	const T = K.THREE;
	const S = () => RL.Sound;
	const STEP = RL.Referee.STEP;

	const BOT_COLORS = ['#8fa3b8', '#c9a27e', '#7fb8a4', '#b59cc9', '#d4a5a5', '#9cb6d4', '#c2b280', '#a3c4a8'];
	const HUMAN_LANES = [3, 4, 2, 5];
	const LANES = 8;

	class Race {
		// cast: [{id, human, color, hero, name}] (players first); round 0..2; diff 'easy' | 'tricky'; attract: a demo race
		constructor(stage, fx, {cast, round = 0, diff = 'easy', attract = false, lang = 'en'}) {
			this.stage = stage;
			this.fx = fx;
			this.round = round;
			this.diff = diff;
			this.attract = attract;
			this.theme = RL.Arena.THEME_ORDER[round % 3];
			this.layout = attract ? RL.Arena.LAYOUTS[Math.floor(Math.random() * 3)] : RL.Arena.LAYOUTS[round % 3];
			this.state = 'intro';
			this.acc = 0;
			this.t = 0;
			this.onEvent = null;
			stage.reset();
			stage.timeScale = 1;

			// the field and Tilly
			const arena = (this.arena = RL.Arena.build(stage, {theme: this.theme, lanes: LANES, layout: this.layout}));
			stage.world.add(arena.group);
			const tilly = (this.tilly = new RL.Tilly());
			tilly.group.position.set(0, 0, arena.tillyZ);
			stage.world.add(tilly.group);
			stage.setShadowBox(22, new T.Vector3(0, 0, -16));

			// the runners: players in the middle lanes (the best seen), robot friends in the rest
			const free = [...Array(LANES).keys()].filter((i) => !HUMAN_LANES.slice(0, cast.filter((c) => c.human).length).includes(i));
			let h = 0;
			let b = 0;
			this.cast = cast.map((c) => {
				const lane = c.human ? HUMAN_LANES[h++] : free[b++];
				const color = c.color || BOT_COLORS[b % BOT_COLORS.length];
				const view = new RL.Runner({color, hero: c.hero, name: c.name, lang, human: c.human});
				view.group.position.set(arena.laneX(lane), 0, 0.6);
				view.onStep = (r, k) => S().sfx.step(c.human ? 1 + lane * 0.04 : 0.8, c.human ? 1 : 0.35);
				stage.world.add(view.group);

				return {...c, color, lane, view, x: arena.laneX(lane), dust: Math.random() * 0.2, cheer: 0, almost: false};
			});
			this.byId = new Map(this.cast.map((c) => [c.id, c]));
			const vmax = (c) => (c.human ? 2.4 : 2.4 * (diff === 'easy' ? 0.86 : 0.95) * (0.92 + Math.random() * 0.1));
			this.ref = new RL.Referee({runners: this.cast.map((c) => ({id: c.id, human: c.human, vmax: vmax(c)})), level: round, diff, layout: this.layout});
			this.ref.runners.forEach((r) => (this.byId.get(r.id).vmax = r.vmax));
			this.bots = new RL.Bots(this.ref, this.cast.filter((c) => !c.human).map((c) => c.id), {diff, attract});

			// Tilly starts facing the runners, eyes off, like a doll before the game
			tilly.snap('look');
			tilly.setLight('off');
			tilly.mood('watch');
			arena.setLight('red');

			// the camera: an intro flight from Tilly's face back to the start line
			this.cam = {base: new T.Vector3(0, 6, 12), look: new T.Vector3(0, 1.5, -10)};
			this.introT = 0;
			this.introDur = attract ? 0 : 2.6;
			if (attract) this.go();
			this.placeFollow(true);
		}

		/* ---------- flow ---------- */
		ready() {
			this.state = 'ready';
		}

		go() {
			if (!this.attract) {
				this.tilly.setLight('red');
				this.arena.setLight('red');
			}
			this.state = 'race';
			this.acc = 0;
		}

		hold(id, held) {
			if (this.state === 'race') this.ref.setInput(id, held);
			if (this.state === 'ready' && held) {
				const c = this.byId.get(id);
				if (c) c.cheer = 0.8; // a little wave: "I'm ready!"
			}
		}

		/* ---------- every frame ---------- */
		update(dt) {
			this.t += dt;
			if (this.state === 'race') {
				this.acc += dt;
				let n = 0;
				while (this.acc >= STEP && n < 8) {
					this.bots.think(STEP);
					this.ref.step(STEP).forEach((ev) => this.show(ev));
					this.acc -= STEP;
					n++;
				}
				if (n === 8) this.acc = 0; // a long hitch (the tab was hidden): don't fast-forward the race
				const k = this.ref.phase === 'green' ? this.ref.t / this.ref.greenDur : -1;
				S().song(this.attract ? -1 : k);
			}
			const alpha = this.state === 'race' ? this.acc / STEP : 1;
			const red = this.ref.light === 'red';
			const done = this.state === 'podium';
			this.ref.runners.forEach((r) => {
				const c = this.byId.get(r.id);
				const p = r.prevP + (r.p - r.prevP) * alpha;
				c.p = p;
				if (!c.onPodium) c.view.group.position.set(c.x, 0, -p);
				c.cheer = Math.max(0, c.cheer - dt);
				// out: after the flop, a puff of stars and they pop up on the sideline to watch and cheer the others on
				if (r.mode === 'out' && !c.bench && r.outT > 1.5 && !c.onPodium && !c.cheerLine) {
					c.bench = true;
					this.fx.parts.emit(c.x, 0.5, -p, 22, {shape: 'puff', color: ['#ffffff', '#ffe9f3'], speed: [1, 2.5], up: 1, gravity: 0, drag: 3, life: [0.5, 0.9], size: [0.6, 1.2], alpha: [0.9, 0]});
					this.fx.parts.emit(c.x, 0.8, -p, 12, {shape: 'star', color: ['#ffd23f', '#ff8fc0', c.color], speed: [2, 3.5], up: 2, gravity: 5, life: [0.5, 0.9], size: [0.3, 0.1]});
					const side = c.x < 0 ? -1 : 1;
					c.x = side * (this.arena.half + 2.1 + (c.lane % 2) * 0.7);
					if (!this.attract) S().sfx.pop();
				}
				const cheering = c.cheer > 0 || c.onPodium || c.cheerLine || c.bench || (r.mode === 'done' && r.v < 0.2);
				c.view.update(dt, {v: r.v, vmax: r.vmax, mode: r.mode, air: r.air, airDur: r.airDur, outT: r.outT, bench: c.bench || c.onPodium || c.cheerLine, red: red && this.state === 'race', cheer: cheering, face: cheering});
				// dust from running feet
				if (r.v > 1 && r.air <= 0 && r.mode === 'run') {
					c.dust -= dt;
					if (c.dust <= 0) {
						c.dust = 0.12;
						this.fx.parts.emit(c.x, 0.1, -p + 0.25, 1, {shape: 'puff', color: ['#f6e3bd', '#ffffff'], speed: [0.2, 0.6], up: 0.4, gravity: -0.2, life: [0.4, 0.7], size: [0.25, 0.65], alpha: [0.55, 0], spin: 0.5});
					}
				}
				// sliding back after being caught: a trail of puffs
				if (r.mode === 'stun' && r.p < r.prevP) this.fx.parts.emit(c.x, 0.15, -p, 1, {shape: 'puff', color: '#ffffff', speed: [0.1, 0.4], up: 0.3, gravity: 0, life: [0.3, 0.5], size: [0.3, 0.6], alpha: [0.6, 0]});
				// "almost there!" once per race, when a player gets close
				if (c.human && !c.almost && p > this.ref.L - 6 && r.mode === 'run' && this.state === 'race') {
					c.almost = true;
					if (!this.saidAlmost && this.ref.places === 0) {
						this.saidAlmost = true;
						this.later(0.3, () => S().say('almost'));
					}
				}
			});
			this.tilly.update(dt);
			this.arena.update(dt);
			this.moveCamera(dt);
		}

		later(sec, fn) {
			this.stage.later(sec, fn);
		}

		/* ---------- the camera ---------- */
		followTarget() {
			const people = this.cast.filter((c) => c.human);
			const list = (people.length ? people : this.cast).map((c) => c.p || 0);
			const lo = Math.min(...list);
			const hi = Math.max(...list);
			const spread = hi - lo;
			const aspect = this.stage.w / Math.max(1, this.stage.h);
			const k = Math.max(1, Math.min(2.2, 1.55 / aspect)); // portrait screens: further back and higher, so every lane fits
			const back = (10.8 + spread * 0.22) * k;
			const up = (6.2 + spread * 0.16) * k;
			const L = this.ref.L;
			return {
				base: new T.Vector3(0, up, -Math.min(lo, L - 3) + back),
				look: new T.Vector3(0, 1.9, -Math.min(hi, L) - 10)
			};
		}

		placeFollow(snap) {
			const f = this.followTarget();
			if (snap) {
				this.cam.base.copy(f.base);
				this.cam.look.copy(f.look);
			}

			return f;
		}

		moveCamera(dt) {
			const st = this.stage;
			let target;
			if (this.state === 'intro' && this.introDur) {
				// fly from Tilly's face back over the field to the start line
				this.introT += dt;
				const u = K.ease.sineInOut(Math.min(1, this.introT / this.introDur));
				const f = this.followTarget();
				const z0 = this.arena.tillyZ;
				const fromBase = new T.Vector3(2.5, 6.8, z0 + 9);
				const fromLook = new T.Vector3(0, 6.2, z0);
				this.cam.base.copy(fromBase).lerp(f.base, u);
				this.cam.look.copy(fromLook).lerp(f.look, u);
				st.camBase.copy(this.cam.base);
				st.camLook.copy(this.cam.look);
				if (this.introT >= this.introDur && this.onIntroDone) {
					const fn = this.onIntroDone;
					this.onIntroDone = null;
					fn();
				}

				return;
			}
			if (this.state === 'podium') target = this.podiumCam;
			else target = this.followTarget();
			const e = 1 - Math.exp(-dt * (this.state === 'podium' ? 2.2 : 3));
			this.cam.base.lerp(target.base, e);
			this.cam.look.lerp(target.look, e);
			st.camBase.copy(this.cam.base);
			st.camLook.copy(this.cam.look);
			// a slow push toward Tilly while she is watching: tension
			const z = this.ref.watching && this.state === 'race' ? 1.06 : 1;
			st.zoom += (z - st.zoom) * (1 - Math.exp(-dt * 2.5));
		}

		/* ---------- the referee's events, shown ---------- */
		show(ev) {
			const tilly = this.tilly;
			const quiet = this.attract;
			const sfx = quiet ? null : S().sfx;
			switch (ev.type) {
				case 'count':
					if (sfx) sfx.count(ev.n);
					if (!quiet) S().say(['', 'one', 'two', 'three'][ev.n]);
					break;
				case 'turnback':
					tilly.turn('away', 0.5);
					tilly.scan(false);
					tilly.setLight('green');
					this.arena.setLight('green');
					if (sfx) {
						sfx.turn(true);
						if (ev.go) sfx.go();
						else sfx.green();
						S().hush(false);
						S().say(ev.go ? 'go' : 'green');
					}
					break;
				case 'green':
					S().song(-1);
					tilly.mood('sing');
					break;
				case 'warn':
					tilly.warn();
					if (sfx) sfx.warn();
					break;
				case 'twitch':
					tilly.twitch();
					if (sfx) {
						sfx.twitch();
						if (Math.random() < 0.5) this.later(0.7, () => this.ref.phase === 'green' && S().say('fake'));
					}
					break;
				case 'red':
					tilly.turn('look', 0.45);
					tilly.mood('watch');
					tilly.setLight('red');
					this.arena.setLight('red');
					S().song(-1);
					if (sfx) {
						sfx.red();
						sfx.turn(false);
						S().hush(true);
						S().say('red');
					}
					break;
				case 'scan':
					tilly.scan(true);
					if (sfx) sfx.scan();
					break;
				case 'caught': {
					const c = this.byId.get(ev.id);
					const at = new T.Vector3(c.x, 1.2, -c.p);
					tilly.spot(at);
					this.fx.parts.emit(at.x, 1.5, at.z, 14, {shape: 'star', color: ['#ffd23f', '#ffffff', '#ff8fc0'], speed: [1.5, 3], up: 1.5, gravity: 4, life: [0.5, 0.9], size: [0.3, 0.1]});
					if (sfx) sfx.caught();
					if (c.human && !quiet) {
						this.stage.shake(0.2, 0.35);
						if (!this.saidCaught || this.t - this.saidCaught > 3) {
							this.saidCaught = this.t;
							this.later(0.45, () => S().say('caught'));
						}
					}
					break;
				}
				case 'bounce': {
					const c = this.byId.get(ev.id);
					this.fx.parts.emit(c.x, 0.2, -c.p, 10, {shape: 'sparkle', color: ['#ffd23f', '#ff8fc0'], speed: [1, 2.5], up: 1, gravity: 2, life: [0.3, 0.6], size: [0.35, 0.05]});
					if (sfx && (c.human || Math.random() < 0.3)) sfx.bounce();
					break;
				}
				case 'mud': {
					const c = this.byId.get(ev.id);
					this.fx.parts.emit(c.x, 0.1, -c.p, 8, {shape: 'drop', color: ['#8a5a3c', '#a8724d'], speed: [1, 2], up: 1.5, gravity: 9, life: [0.3, 0.6], size: [0.18, 0.08]});
					if (sfx && c.human) sfx.mud();
					break;
				}
				case 'finish': {
					const c = this.byId.get(ev.id);
					if (c.human || ev.place === 1) {
						this.fx.confetti.burst(c.x, 1.2, -this.ref.L, ev.place === 1 ? 70 : 30, {speed: [2, 4], up: 4});
						if (sfx) sfx.finish(ev.place);
					}
					if (ev.place === 1 && !quiet) this.later(0.2, () => S().say('winner'));
					break;
				}
				case 'dash':
					// she turns round to cheer: no more catching, everyone run in!
					tilly.turn('look', 0.5);
					tilly.scan(false);
					tilly.mood('happy');
					tilly.setLight('green');
					this.arena.setLight('green');
					if (sfx) S().hush(false);
					break;
				case 'over':
					this.state = 'over';
					tilly.mood('happy');
					break;
				default:
					break;
			}
			if (this.onEvent) this.onEvent(ev);
		}

		/* ---------- the podium ---------- */
		podium(top, side = 1) {
			this.state = 'podium';
			const g = new T.Group();
			const z = -this.ref.L + 3.5;
			g.position.set(0, 0, z);
			const steps = [{x: 0, h: 1.3, c: '#ffd23f', n: '1'}, {x: -1.7, h: 0.9, c: '#dfe7f2', n: '2'}, {x: 1.7, h: 0.6, c: '#ffb27a', n: '3'}];
			steps.forEach((s, i) => {
				const block = K.mesh(K.rbox(1.6, s.h, 1.4, 0.18), K.mat.toy(s.c, {coat: 0.9}), {pos: [s.x, s.h / 2, 0], ink: 0.03, receive: true});
				g.add(block);
				const num = K.label(s.n, {size: 0.62, color: '#ffffff', stroke: '#24124d', strokeW: 0.3});
				num.position.set(s.x, s.h / 2, 0.75);
				g.add(num);
				const id = top[i];
				const c = id && this.byId.get(id);
				if (!c) return;
				c.onPodium = true;
				c.bench = false;
				const rr = this.ref.byId.get(id);
				if (rr.mode === 'out') rr.mode = 'done';
				c.view.group.position.set(s.x, 4, z);
				c.view.yaw = 0;
				this.stage.tweens.to(c.view.group.position, {y: s.h}, {duration: 0.7, delay: 0.25 + (2 - i) * 0.25, ease: 'bounceOut'});
				this.later(0.5 + (2 - i) * 0.25, () => this.fx.parts.emit(s.x, s.h + 0.3, z, 16, {shape: 'star', color: ['#ffd23f', '#ffffff'], speed: [1.5, 3], up: 2, gravity: 4, life: [0.6, 1], size: [0.35, 0.1]}));
			});
			this.stage.world.add(g);
			// everyone else lines up behind, cheering
			const rest = this.cast.filter((c) => !c.onPodium);
			rest.forEach((c, i) => {
				c.cheerLine = true;
				c.x = (i - (rest.length - 1) / 2) * 1.25;
				c.view.group.position.set(c.x, 0, z - 2.6);
				c.p = -(z - 2.6);
				const r = this.ref.byId.get(c.id);
				r.p = r.prevP = c.p;
				r.v = 0;
				r.mode = 'done';
				c.bench = false;
			});
			this.cast.forEach((c) => c.view.update(0, {v: 0, mode: 'done', face: true, cheer: true}));
			this.tilly.turn('look', 0.4);
			this.tilly.mood('happy');
			this.fx.confetti.burst(0, 3.5, z, 140, {speed: [2, 5], up: 5});
			const narrow = this.stage.w / Math.max(1, this.stage.h) < 1.1;
			const dx = narrow ? 0 : 1.7 * side; // the results card covers one side: the podium sits on the other
			this.podiumCam = {base: new T.Vector3(dx, narrow ? 5.2 : 4.3, z + (narrow ? 14 : 11)), look: new T.Vector3(dx, narrow ? 1.6 : 2.3, z - 1.5)};
		}
	}

	RL.Race = Race;
})();
