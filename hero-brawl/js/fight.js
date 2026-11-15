/* Hero Brawl: the fight. One hero against Hulk, best of three rounds.
     const m = new HB.Match(stage, arena, fx, kidRig, giantRig, {level, lang, on(event, data)})
     m.press(action)      'punch' | 'kick' | 'jump' | 'super'  (buffered for a moment, so combos feel easy)
     m.hold(dir, on)      'left' | 'right'
     m.startRound()       m.update(dt, real)   m.camera(dt)
   Events: hp {kid, giant} · meter v · hint 'jump'|'back'|null · ready · round n · fight · ko {winner} · roundEnd {winner, wins}
           matchEnd {winner} · dizzy · roar · hit {who, power}
   Fairness for little ones: every giant attack is announced (a glowing fist, a hint over the hero, the matching button
   pulses) and has an answer: walk back (= guard) from the big punch, jump the low sweep and the shockwaves.
   Hitting him fills the super meter; enough hits in a row make him dizzy. */
(function () {
	'use strict';
	const HB = (window.HB = window.HB || {});
	const K = window.Kit3D;
	const T = K.THREE;
	const P = HB.Poses;
	const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
	const rand = (a, b) => a + Math.random() * (b - a);
	const GRAV = 21;
	const KID_SCALE = 1.25;

	const LEVELS = {
		easy: {kidDmg: 1.35, giantDmg: 0.55, tel: 1.4, cool: [1.5, 2.5], speed: 1.15, leap: 0.2, stunAt: 20},
		strong: {kidDmg: 1.0, giantDmg: 0.95, tel: 1.0, cool: [0.75, 1.5], speed: 1.6, leap: 0.45, stunAt: 30}
	};

	// the hero's moves: duration, active window (0..1), reach (in front of his centre), damage, hit power, the spark colour
	const MOVES = {
		jab: {dur: 0.3, a: [0.2, 0.55], reach: 0.95, dmg: 4, power: 0.8, pitch: 1.3},
		cross: {dur: 0.36, a: [0.22, 0.55], reach: 1.05, dmg: 5, power: 1, pitch: 1.1},
		upper: {dur: 0.52, a: [0.3, 0.6], reach: 0.95, dmg: 8, power: 1.4, pitch: 0.9},
		kick: {dur: 0.55, a: [0.3, 0.58], reach: 1.3, dmg: 7, power: 1.2, pitch: 0.95},
		airkick: {dur: 0.6, a: [0.12, 0.9], reach: 1.15, dmg: 8, power: 1.3, pitch: 0.9}
	};
	const CHAIN = ['jab', 'cross', 'upper'];

	class Fighter {
		constructor(rig, kind) {
			this.rig = rig;
			this.kind = kind;
			this.poses = kind === 'kid' ? P.kid : P.giant;
			this.x = 0;
			this.y = 0;
			this.vx = 0;
			this.vy = 0;
			this.f = 1;
			this.yaw = 0;
			this.hp = 100;
			this.state = 'idle';
			this.st = 0;
			this.dur = 0;
			this.t = 0;
			this.w = 0;
			this.hitDone = false;
			this.inv = 0;
			this.flinch = 0;
			this.flash = 0;
			this.speed = 1;
			this.mats = new Set();
			rig.root.traverse((o) => {
				if (o.material && o.material.isMeshPhysicalMaterial && !o.material.transparent) this.mats.add(o.material);
			});
			this.mats.forEach((m) => {
				m.emissive = new T.Color('#fff4e0');
				m.emissiveIntensity = 0;
			});
		}

		set(state, dur = 0) {
			this.state = state;
			this.st = 0;
			this.dur = dur;
			this.hitDone = false;
		}

		get u() {
			return this.dur ? Math.min(1, this.st / this.dur) : 0;
		}

		get grounded() {
			return this.y <= 0.0001;
		}

		place(dt) {
			const r = this.rig.root;
			r.position.set(this.x, this.y, 0);
			const to = this.f > 0 ? Math.PI / 2 - 0.42 : -Math.PI / 2 + 0.42;
			this.yaw += (to - this.yaw) * (1 - Math.exp(-14 * dt));
			r.rotation.y = this.yaw;
		}

		pose(dt, speed = 16) {
			const s = {t: this.t, u: this.u, w: this.w, back: this.back};
			const fn = this.poses[this.poseName || this.state] || this.poses.idle;
			this.rig.apply(fn(s, this.rig.dim), dt, speed);
			if (this.flinch > 0) {
				const k = this.flinch;
				this.rig.j.spine.rotation.x -= k * 0.06;
				this.rig.j.head.rotation.x -= k * 0.1;
				this.flinch = Math.max(0, this.flinch - dt * 6);
			}
			if (this.flash > 0) {
				this.flash = Math.max(0, this.flash - dt * 9);
				this.mats.forEach((m) => (m.emissiveIntensity = this.flash * this.flash * 0.3));
			}
		}
	}

	class Match {
		constructor(stage, arena, fx, kidRig, giantRig, {level = 'easy', lang = 'en', on = () => {}} = {}) {
			this.st = stage;
			this.arena = arena;
			this.fx = fx;
			this.L = LEVELS[level] || LEVELS.easy;
			this.lang = lang;
			this.on = on;
			this.kid = new Fighter(kidRig, 'kid');
			this.giant = new Fighter(giantRig, 'giant');
			kidRig.root.scale.setScalar(KID_SCALE);
			this.kid.half = 0.34;
			this.giant.half = 0.8;
			this.held = {left: false, right: false};
			this.queue = [];
			this.round = 0;
			this.wins = {kid: 0, giant: 0};
			this.phase = 'idle';
			this.freeze = 0;
			this.meter = 0;
			this.combo = 0;
			this.lastStrike = -9;
			this.stun = 0;
			this.roared = false;
			this.cool = 2;
			this.hinted = {};
			this.cam = {mode: 'fight', t: 0, look: new T.Vector3(0, 1.3, 0), pos: new T.Vector3(0, 2, 10)};
			this.time = 0;
			[this.kid, this.giant].forEach((f) => stage.world.add(f.rig.root));
		}

		/* ---------- input ---------- */
		press(action) {
			if (this.phase !== 'fight') return;
			this.queue.push({a: action, at: this.time});
		}

		hold(dir, on) {
			this.held[dir] = on;
		}

		takeAction() {
			while (this.queue.length && this.time - this.queue[0].at > 0.3) this.queue.shift();

			return this.queue.length ? this.queue.shift().a : null;
		}

		peekAction() {
			while (this.queue.length && this.time - this.queue[0].at > 0.3) this.queue.shift();

			return this.queue.length ? this.queue[0].a : null;
		}

		/* ---------- rounds ---------- */
		startRound() {
			this.round++;
			const k = this.kid;
			const g = this.giant;
			k.x = -3.2;
			g.x = 3.2;
			k.y = g.y = 0;
			k.vx = k.vy = g.vx = g.vy = 0;
			k.f = 1;
			g.f = -1;
			k.yaw = Math.PI / 2 - 0.42;
			g.yaw = -Math.PI / 2 + 0.42;
			k.hp = g.hp = 100;
			k.inv = 0;
			this.stun = 0;
			this.roared = false;
			this.queue = [];
			this.cool = 1.6;
			this.st.timeScale = 1;
			this.fx.stars(k.rig, false);
			this.fx.stars(g.rig, false);
			this.fx.aura(k.rig, k.rig.spec.color, false);
			g.rig.glows.forEach((gl) => (gl.material.opacity = 0));
			k.set('intro', 2.2);
			g.set('roar', 2.2);
			g.poseName = this.round === 1 ? 'flex' : 'roar';
			k.rig.face.mood('fight');
			g.rig.face.mood(this.round === 1 ? 'angry' : 'yell');
			this.phase = 'intro';
			this.cam.mode = 'intro';
			this.cam.t = 0;
			this.on('hp', {kid: 100, giant: 100});
			this.on('meter', this.meter);
			this.on('round', this.round);
			HB.Sound.play('bell');
			HB.Sound.say(`round${Math.min(3, this.round)}`, this.lang);
			if (this.round > 1) HB.Sound.play('roar');
			this.st.later(2.2, () => {
				if (this.phase !== 'intro') return;
				this.phase = 'fight';
				this.cam.mode = 'fight';
				k.set('idle');
				g.set('idle');
				g.poseName = null;
				g.rig.face.mood('angry');
				this.on('fight');
				HB.Sound.say('fight', this.lang);
				HB.Sound.crowd(0.12);
				this.arena.cheer(1);
			});
		}

		/* ---------- the frame ---------- */
		update(dt, real) {
			this.time += real;
			const k = this.kid;
			const g = this.giant;
			if (this.freeze > 0) {
				this.freeze -= real;
				k.place(real);
				g.place(real);

				return;
			}
			k.t += dt;
			g.t += dt;
			k.st += dt;
			g.st += dt;
			if (this.phase === 'fight') {
				this.kidThink(dt);
				this.giantThink(dt);
				this.waves();
			} else if (this.phase === 'intro' || this.phase === 'ko') {
				// nothing to decide, just let the poses play
			}
			this.physics(k, dt);
			this.physics(g, dt);
			this.separate();
			k.inv = Math.max(0, k.inv - dt);
			k.rig.root.visible = k.inv > 0 && this.phase === 'fight' ? Math.sin(this.time * 40) > -0.4 : true;
			k.place(dt);
			g.place(dt);
			k.pose(dt, k.state === 'idle' || k.state === 'walk' ? 14 : 24);
			g.pose(dt, g.state === 'idle' || g.state === 'walk' ? 9 : 16);
			// faces look at each other
			k.rig.face.gaze(0.15, 0.45);
			g.rig.face.gaze(0.1, -0.35);
			k.rig.face.update(dt, this.time);
			g.rig.face.update(dt, this.time);
			this.stun = Math.max(0, this.stun - dt * 5);
		}

		physics(f, dt) {
			if (!f.grounded || f.vy > 0) {
				f.vy -= GRAV * (f.kind === 'giant' ? 0.75 : 1) * dt;
				f.y += f.vy * dt;
				if (f.y <= 0) {
					f.y = 0;
					f.vy = 0;
					this.landed(f);
				}
			}
			f.x += f.vx * dt;
			const lim = HB.LIMIT - (f.kind === 'giant' ? 0.4 : 0);
			f.x = clamp(f.x, -lim, lim);
		}

		separate() {
			const k = this.kid;
			const g = this.giant;
			if (k.state === 'down' && k.u > 0.2) return;
			const min = k.half + g.half;
			const d = k.x - g.x;
			if (Math.abs(d) < min) {
				const push = (min - Math.abs(d)) * Math.sign(d || -1);
				// the giant hardly moves; the hero slides
				k.x += push * 0.85;
				g.x -= push * 0.15;
				const lim = HB.LIMIT;
				if (Math.abs(k.x) > lim) {
					const over = Math.abs(k.x) - lim;
					k.x = Math.sign(k.x) * lim;
					g.x -= Math.sign(k.x) * over;
				}
			}
		}

		landed(f) {
			if (f.kind === 'kid') {
				HB.Sound.play('land');
				this.fx.dust(f.x, 0, 6, 0.6);
				if (f.state === 'jump' || f.state === 'airkick') f.set('idle');
			} else if (f.state === 'air') {
				this.giantLands();
			}
		}

		/* ---------- the hero ---------- */
		kidThink(dt) {
			const k = this.kid;
			const g = this.giant;
			const dir = (this.held.right ? 1 : 0) - (this.held.left ? 1 : 0);
			const free = k.state === 'idle' || k.state === 'walk';
			if (free) {
				k.f = g.x >= k.x ? 1 : -1;
				const act = this.takeAction();
				if (act && this.act(act)) return;
				if (dir) {
					k.vx = dir * 3.1;
					k.back = dir !== k.f;
					if (k.state !== 'walk') k.set('walk');
					k.w += dt * 11 * (k.back ? -1 : 1);
				} else {
					k.vx *= Math.exp(-dt * 20);
					if (k.state !== 'idle') k.set('idle');
					k.back = false;
				}
				k.rig.face.mood('fight');

				return;
			}
			const s = k.state;
			if (s === 'jump') {
				const act = this.peekAction();
				if (act === 'kick' || act === 'punch') {
					this.takeAction();
					k.set('airkick', MOVES.airkick.dur);
					HB.Sound.play('whoosh', {pitch: 0.9});
					k.rig.face.mood('yell');
				}
				if (dir) k.vx = dir * 3.1;

				return;
			}
			if (MOVES[s]) {
				const m = MOVES[s];
				k.vx = k.grounded ? k.f * (k.u < m.a[1] ? 1.1 : 0.2) : k.vx;
				if (!k.hitDone && k.u >= m.a[0] && k.u <= m.a[1]) this.kidHits(m);
				// a queued punch chains early, so mashing makes combos
				const next = this.peekAction();
				if (s !== 'airkick' && next && k.u > 0.62) {
					this.takeAction();
					this.act(next);

					return;
				}
				if (k.u >= 1) {
					if (s === 'airkick' && !k.grounded) return;
					this.lastStrike = this.time;
					k.set('idle');
				}

				return;
			}
			if (s === 'hurt') {
				k.vx *= Math.exp(-dt * 6);
				if (k.u >= 1) k.set('idle');

				return;
			}
			if (s === 'down') {
				k.vx *= Math.exp(-dt * 4);
				if (k.u >= 1) {
					k.set('idle');
					k.inv = 1.1;
				}

				return;
			}
			if (s === 'charge' || s === 'dash' || s === 'rush' || s === 'finisher') this.superStep(dt);
		}

		act(a) {
			const k = this.kid;
			if (a === 'jump') {
				if (!k.grounded) return false;
				k.vy = 7.6;
				k.y = 0.0002;
				k.set('jump');
				HB.Sound.play('jump');
				this.fx.dust(k.x, 0, 5, 0.5);

				return true;
			}
			if (a === 'punch') {
				const chain = this.time - this.lastStrike < 0.45 || (MOVES[k.state] && CHAIN.includes(k.state));
				const prev = CHAIN.indexOf(k.state);
				const next = chain ? CHAIN[(prev >= 0 ? prev + 1 : this.combo % 3)] || 'jab' : 'jab';
				this.combo = CHAIN.indexOf(next) + 1;
				k.set(next, MOVES[next].dur);
				HB.Sound.play('whoosh', {pitch: MOVES[next].pitch});
				k.rig.face.mood('yell');

				return true;
			}
			if (a === 'kick') {
				k.set('kick', MOVES.kick.dur);
				HB.Sound.play('whoosh', {pitch: 0.8});
				k.rig.face.mood('yell');

				return true;
			}
			if (a === 'super') {
				if (this.meter < 100) return false;
				this.startSuper();

				return true;
			}

			return false;
		}

		kidHits(m) {
			const k = this.kid;
			const g = this.giant;
			const tip = k.x + k.f * m.reach * KID_SCALE * 0.95;
			if (Math.abs(tip - g.x) > g.half + 0.25) return;
			if (g.state === 'down' && g.u > 0.15 && g.u < 0.85) return; // no hitting him while he's lying down
			k.hitDone = true;
			const hand = k.state === 'kick' || k.state === 'airkick' ? 'ftR' : k.state === 'jab' ? 'haL' : 'haR';
			const at = k.rig.at(hand);
			at.x = g.x - k.f * g.half * 0.7;
			if (this.finisher && k.state === 'upper') {
				// the super move's last blow: a huge uppercut that knocks him flat
				this.finisher = false;
				this.fx.aura(k.rig, k.rig.spec.color, false);
				at.y = 2.0;
				this.hurtGiant(10, 2, at, {noStun: true});
				this.arena.flash(k.rig.spec.color, 60);
				this.st.shake(0.4, 0.5);
				HB.Sound.play('heavy');
				HB.Sound.say('great', this.lang);
				if (this.phase === 'fight') {
					this.cancelGiant();
					g.set('down', 2.4);
					g.vx = k.f * 3.5;
					g.vy = 4;
					g.y = 0.001;
					g.rig.face.mood('dizzy');
					this.fx.stars(g.rig, true);
					this.st.timeScale = 0.35;
					this.st.later(0.25, () => (this.st.timeScale = 1));
				}

				return;
			}
			this.hurtGiant(m.dmg, m.power, at);
		}

		hurtGiant(dmg, power, at, {noStun = false, word = true} = {}) {
			const g = this.giant;
			const real = dmg * this.L.kidDmg;
			g.hp = Math.max(0, g.hp - real);
			g.flash = 1;
			g.flinch = 1;
			this.meter = Math.min(100, this.meter + dmg * 1.6);
			const words = HB.WORDS.t('words', this.lang);
			this.fx.hit(at, {power, color: this.kid.rig.spec.color === '#1fa8ff' ? '#7fd8ff' : '#ffd23f', word: word && power >= 1 ? words[Math.floor(Math.random() * words.length)] : null, lang: this.lang});
			HB.Sound.play('hit', {power, pitch: 1});
			this.st.shake(0.05 + power * 0.05, 0.15);
			this.freeze = 0.045 + power * 0.03;
			this.arena.cheer(0.6 + power * 0.2);
			if (power >= 1.2) HB.Sound.crowd(0.1);
			this.on('hp', {kid: this.kid.hp, giant: g.hp});
			this.on('meter', this.meter);
			this.on('hit', {who: 'giant', power});
			if (this.meter >= 100 && !this.readySaid) {
				this.readySaid = true;
				HB.Sound.play('ready');
				HB.Sound.say('ready', this.lang);
				this.on('ready');
			}
			if (g.hp <= 0) {
				this.knockout('kid');

				return;
			}
			if (g.state === 'idle' || g.state === 'walk') g.set('hurt', 0.35);
			if (!noStun && g.state !== 'stagger' && g.state !== 'down') {
				this.stun += dmg;
				if (this.stun >= this.L.stunAt) this.dizzy();
			}
		}

		dizzy() {
			const g = this.giant;
			this.stun = 0;
			this.cancelGiant();
			g.set('stagger', 2.2);
			g.rig.face.mood('dizzy');
			this.fx.stars(g.rig, true);
			HB.Sound.say('dizzy', this.lang);
			HB.Sound.play('grunt');
			this.on('dizzy');
			this.arena.cheer(1.2);
			HB.Sound.crowd(0.16);
		}

		/* ---------- the super move: power up, dash in, a flurry, an uppercut that knocks him down ---------- */
		startSuper() {
			const k = this.kid;
			this.meter = 0;
			this.readySaid = false;
			this.on('meter', 0);
			this.cancelGiant();
			k.set('charge', 0.7);
			k.vx = 0;
			k.rig.face.mood('yell');
			this.fx.aura(k.rig, k.rig.spec.color, true);
			this.arena.flash(k.rig.spec.color, 40);
			HB.Sound.play('power');
			this.cam.mode = 'super';
			this.cam.t = 0;
			this.st.timeScale = 0.55;
			this.on('super');
		}

		superStep(dt) {
			const k = this.kid;
			const g = this.giant;
			k.f = g.x >= k.x ? 1 : -1;
			if (k.state === 'charge') {
				if (k.u >= 1) {
					this.st.timeScale = 1;
					k.set('dash', 1.2);
					HB.Sound.play('bigWhoosh');
				}
			} else if (k.state === 'dash') {
				k.vx = k.f * 13;
				if (Math.random() < 0.8) this.fx.dust(k.x, 0, 2, 0.8);
				if (Math.abs(g.x - k.x) < k.half + g.half + 0.35 || k.u >= 1) {
					k.vx = 0;
					k.set('rush', 0.75);
					this.rushHits = 0;
				}
			} else if (k.state === 'rush') {
				k.vx = 0;
				const n = Math.floor(k.st / 0.11);
				if (n > this.rushHits && this.rushHits < 6) {
					this.rushHits++;
					const at = k.rig.at(this.rushHits % 2 ? 'haL' : 'haR');
					at.x = g.x - k.f * g.half * 0.6;
					at.y = 1.0 + Math.random() * 0.9;
					this.hurtGiant(3, 0.9, at, {noStun: true, word: false});
					if (this.phase !== 'fight') return;
				}
				if (k.u >= 1) {
					k.set('upper', 0.6);
					k.poseName = null;
					this.finisher = true;
				}
			}
			if (k.state === 'upper' && this.finisher) {
				// handled as a normal move, but the hit is the finisher
			}
		}

		/* ---------- the giant ---------- */
		cancelGiant() {
			const g = this.giant;
			g.rig.glows.forEach((gl) => (gl.material.opacity = 0));
			if (g.state !== 'down' && g.state !== 'stagger') {
				if (g.state === 'air') {
					g.vy = Math.min(g.vy, 0);
					g.vx = 0;
				}
				g.set('idle');
			}
			g.poseName = null;
			this.on('hint', null);
		}

		giantThink(dt) {
			const g = this.giant;
			const k = this.kid;
			const L = this.L;
			const dist = Math.abs(k.x - g.x);
			const busy = !(g.state === 'idle' || g.state === 'walk' || g.state === 'hurt');
			const glow = (on, which = [1]) => g.rig.glows.forEach((gl, i) => (gl.material.opacity = which.includes(i) ? on : 0));
			// the hero's super move owns the moment: Hulk just takes it
			if (['charge', 'dash', 'rush'].includes(k.state) || this.finisher) {
				g.vx = 0;
				if (g.state === 'idle' || g.state === 'walk') g.set('hurt', 0.3);

				return;
			}
			if (!busy) {
				g.f = k.x >= g.x ? 1 : -1;
				g.rig.face.mood('angry');
				if (g.state === 'hurt' && g.u < 1) {
					g.vx = -g.f * 0.6;

					return;
				}
				this.cool -= dt;
				const kidOk = k.state !== 'down' && k.inv <= 0.2;
				if (!this.roared && g.hp < 45) {
					this.roared = true;
					g.set('roar', 1.8);
					g.rig.face.mood('yell');
					HB.Sound.play('roar');
					HB.Sound.say('roar', this.lang);
					this.st.shake(0.25, 1.2);
					this.arena.cheer(1.3);
					// the roar blows the hero back a little (no damage)
					k.vx = Math.sign(k.x - g.x) * 5;
					if (k.state === 'idle' || k.state === 'walk') k.set('hurt', 0.5);
					this.on('roar');

					return;
				}
				if (this.cool <= 0 && kidOk) {
					const r = Math.random();
					if (dist < 2.7) {
						if (r < 0.4) this.giantAttack('punch');
						else if (r < 0.75) this.giantAttack('sweep');
						else this.giantAttack('slam');
					} else if (dist < 5.2) {
						if (r < 0.5) this.giantAttack('slam');
						else this.cool = 0.4;
					} else if (r < L.leap + 0.25) {
						this.giantAttack('leap');
					} else {
						this.cool = 0.5;
					}
					if (g.state !== 'idle' && g.state !== 'walk') return;
				}
				if (dist > 2.1) {
					g.vx = g.f * L.speed;
					if (g.state !== 'walk') g.set('walk');
					g.w += dt * 6.5;
					if (Math.floor(g.w / Math.PI) !== Math.floor((g.w - dt * 6.5) / Math.PI)) {
						HB.Sound.play('stomp');
						this.fx.dust(g.x + g.f * 0.2, 0, 4, 0.4);
						this.st.shake(0.03, 0.1);
					}
				} else {
					g.vx *= Math.exp(-dt * 10);
					if (g.state !== 'idle') g.set('idle');
				}

				return;
			}
			const s = g.state;
			const tel = (base) => base * L.tel;
			if (s === 'roar') {
				g.vx = 0;
				if (g.u >= 1) g.set('idle');
			} else if (s === 'punchTel') {
				g.vx = 0;
				glow(g.u, [1]);
				if (g.u >= 1) {
					g.set('punch', 0.75);
					HB.Sound.play('bigWhoosh');
					g.rig.face.mood('yell');
				}
			} else if (s === 'punch') {
				glow(1 - g.u, [1]);
				g.vx = g.u < 0.3 ? g.f * 2.2 : 0;
				if (!g.hitDone && g.u > 0.15 && g.u < 0.38) {
					const tip = g.x + g.f * 2.15;
					if (Math.abs(k.x - tip) < 0.75 + k.half || (Math.sign(k.x - g.x) === g.f && Math.abs(k.x - g.x) < 2.2)) {
						if (k.y < 1.9) {
							g.hitDone = true;
							this.hurtKid(15, {power: 1.4, down: true, from: g, at: new T.Vector3(k.x - g.f * 0.1, 1.2 + k.y, 0.2)});
						}
					}
				}
				if (g.u >= 1) this.giantRecover();
			} else if (s === 'sweepTel') {
				g.vx = 0;
				glow(g.u, [1]);
				if (g.u >= 1) {
					g.set('sweep', 0.7);
					HB.Sound.play('bigWhoosh');
					g.rig.face.mood('yell');
				}
			} else if (s === 'sweep') {
				glow(1 - g.u, [1]);
				if (!g.hitDone && g.u > 0.2 && g.u < 0.5) {
					if (Math.sign(k.x - g.x) === g.f && Math.abs(k.x - g.x) < 2.7 && k.y < 0.45) {
						g.hitDone = true;
						this.hurtKid(11, {power: 1.2, down: true, from: g, at: new T.Vector3(k.x, 0.4, 0.2)});
					}
				}
				if (g.u >= 1) this.giantRecover();
			} else if (s === 'slamTel') {
				g.vx = 0;
				glow(g.u, [0, 1]);
				if (g.u >= 1) {
					g.set('slam', 0.9);
					g.rig.face.mood('yell');
				}
			} else if (s === 'slam') {
				glow(Math.max(0, 1 - g.u * 3), [0, 1]);
				if (!g.hitDone && g.u > 0.17) {
					g.hitDone = true;
					const at = g.x + g.f * 1.3;
					this.quake(at, 1);
					if (Math.abs(k.x - at) < 0.9 && k.y < 0.8) this.hurtKid(13, {power: 1.4, down: true, from: g, at: new T.Vector3(k.x, 0.8, 0.2)});
				}
				if (g.u >= 1) this.giantRecover();
			} else if (s === 'leapTel') {
				g.vx = 0;
				if (g.u >= 1) {
					// leap to land just in front of the hero
					const target = clamp(k.x - Math.sign(k.x - g.x) * 1.7, -HB.LIMIT + 0.5, HB.LIMIT - 0.5);
					const air = 0.95;
					g.vy = (GRAV * 0.75 * air) / 2;
					g.vx = (target - g.x) / air;
					g.y = 0.001;
					g.set('air', air);
					HB.Sound.play('bigWhoosh');
					g.rig.face.mood('yell');
				}
			} else if (s === 'air') {
				// landing is handled in physics
			} else if (s === 'land') {
				g.vx = 0;
				if (g.u >= 1) this.giantRecover();
			} else if (s === 'stagger') {
				g.vx = 0;
				if (g.u >= 1) {
					this.fx.stars(g.rig, false);
					g.rig.face.mood('angry');
					this.giantRecover(0.8);
				}
			} else if (s === 'down') {
				g.vx *= Math.exp(-dt * 3);
				if (g.u >= 1) {
					this.fx.stars(g.rig, false);
					g.rig.face.mood('angry');
					this.giantRecover(0.8);
				}
			}
		}

		giantAttack(kind) {
			const g = this.giant;
			const L = this.L;
			const k = this.kid;
			g.vx = 0;
			const say = (key, hint) => {
				this.on('hint', hint);
				// the voice helps only the first few times each round, then the pictures do the work
				const n = (this.hinted[`${this.round}${key}`] = (this.hinted[`${this.round}${key}`] || 0) + 1);
				if (n <= 2) HB.Sound.say(key, this.lang);
			};
			if (kind === 'punch') {
				g.set('punchTel', 0.62 * L.tel);
				say('back', 'back');
				HB.Sound.play('grunt');
			} else if (kind === 'sweep') {
				g.set('sweepTel', 0.6 * L.tel);
				say('jump', 'jump');
				HB.Sound.play('grunt');
			} else if (kind === 'slam') {
				g.set('slamTel', 0.75 * L.tel);
				say('jump', 'jump');
				HB.Sound.play('grunt');
			} else if (kind === 'leap') {
				g.set('leapTel', 0.5 * L.tel);
				this.on('hint', 'back');
			}
			void k;
		}

		giantRecover(extra = 0) {
			const g = this.giant;
			g.rig.glows.forEach((gl) => (gl.material.opacity = 0));
			g.set('idle');
			g.rig.face.mood('angry');
			this.cool = rand(this.L.cool[0], this.L.cool[1]) + extra;
			this.on('hint', null);
		}

		giantLands() {
			const g = this.giant;
			g.vx = 0;
			g.set('land', 0.55);
			g.poseName = 'slam';
			this.quake(g.x, 0.9);
			const k = this.kid;
			if (Math.abs(k.x - g.x) < k.half + g.half + 0.3 && k.y < 0.8) this.hurtKid(10, {power: 1.2, down: true, from: g, at: new T.Vector3(k.x, 0.8, 0.2)});
			this.st.later(0.55, () => (g.poseName = null));
		}

		// the floor shakes and two shockwaves roll out
		quake(x, power) {
			HB.Sound.play('slam');
			this.st.shake(0.35 * power, 0.5);
			this.fx.dust(x, 0, 30, 1.6);
			this.fx.hit(new T.Vector3(x, 0.15, 0.3), {power: 1.2, color: '#b8ff7a'});
			const sp = this.L === LEVELS.easy ? 5.6 : 7.5;
			this.fx.wave(x, 1, sp);
			this.fx.wave(x, -1, sp);
			this.arena.cheer(1);
		}

		waves() {
			const k = this.kid;
			this.fx.waves.forEach((w) => {
				if (w.hit || !w.alive) return;
				if (Math.abs(w.x - k.x) < 0.35 && k.y < 0.35 && k.inv <= 0 && k.state !== 'down') {
					w.hit = true;
					this.hurtKid(9, {power: 1.1, down: false, from: {x: w.x - w.dir}, at: new T.Vector3(k.x, 0.4, 0.2), wave: true});
				}
			});
		}

		hurtKid(dmg, {power = 1, down = false, from, at, wave = false}) {
			const k = this.kid;
			const g = this.giant;
			if (k.inv > 0 || this.phase !== 'fight') return;
			const away = Math.sign(k.x - from.x) || -g.f;
			// walking back (or standing still facing him) on the ground is a guard
			const guarding = k.grounded && (k.state === 'walk' && k.back || k.state === 'block') && !wave;
			if (guarding) {
				k.hp = Math.max(1, k.hp - dmg * this.L.giantDmg * 0.15);
				k.set('block', 0.3);
				k.vx = away * 4;
				this.fx.block(at);
				HB.Sound.play('block');
				this.freeze = 0.05;
				this.st.shake(0.06, 0.15);
				this.on('hp', {kid: k.hp, giant: g.hp});
				this.st.later(0.3, () => {
					if (k.state === 'block') k.set('idle');
				});

				return;
			}
			k.hp = Math.max(0, k.hp - dmg * this.L.giantDmg);
			k.flash = 1;
			this.meter = Math.min(100, this.meter + dmg * 0.9);
			this.fx.hit(at, {power, color: '#9dff6a'});
			HB.Sound.play('heavy');
			this.st.shake(0.12 * power, 0.3);
			this.freeze = 0.09;
			k.rig.face.mood('hurt');
			k.vy = down ? 3.2 : 0;
			if (down) k.y = 0.001;
			k.vx = away * (down ? 4.5 : 3);
			k.set(down ? 'down' : 'hurt', down ? 1.7 : 0.45);
			this.on('hp', {kid: k.hp, giant: g.hp});
			this.on('meter', this.meter);
			this.on('hit', {who: 'kid', power});
			if (this.meter >= 100 && !this.readySaid) {
				this.readySaid = true;
				HB.Sound.play('ready');
				this.on('ready');
			}
			if (k.hp <= 0) this.knockout('giant');
		}

		/* ---------- knockout ---------- */
		knockout(winner) {
			if (this.phase !== 'fight') return;
			this.phase = 'ko';
			const k = this.kid;
			const g = this.giant;
			const loser = winner === 'kid' ? g : k;
			const champ = winner === 'kid' ? k : g;
			this.wins[winner]++;
			this.cancelGiant();
			this.fx.aura(k.rig, k.rig.spec.color, false);
			this.finisher = false;
			this.queue = [];
			this.held.left = this.held.right = false;
			HB.Sound.play('ko');
			HB.Sound.say('ko', this.lang);
			HB.Sound.crowd(0.22);
			this.arena.cheer(1.5);
			this.arena.flash('#ffffff', 50);
			this.st.timeScale = 0.3;
			this.freeze = 0.18;
			this.cam.mode = 'ko';
			this.cam.t = 0;
			this.cam.target = loser;
			loser.set('down', 1.4);
			loser.vx = Math.sign(loser.x - champ.x) * 3;
			loser.vy = 3;
			loser.y = 0.001;
			loser.rig.face.mood('dizzy');
			champ.vx = 0;
			this.on('ko', {winner});
			this.st.later(0.45, () => (this.st.timeScale = 1));
			this.st.later(1.4, () => {
				loser.set('dizzy');
				loser.vx = 0;
				this.fx.stars(loser.rig, true);
				champ.set('win');
				champ.rig.face.mood(winner === 'kid' ? 'happy' : 'yell');
				if (winner === 'kid') this.fx.confetti(champ.x, 2.2, 0);
				this.cam.mode = 'win';
				this.cam.t = 0;
				this.cam.target = champ;
			});
			this.st.later(3.6, () => {
				const done = this.wins.kid >= 2 || this.wins.giant >= 2;
				this.on('roundEnd', {winner, wins: {...this.wins}, done});
				if (done) {
					this.phase = 'over';
					this.on('matchEnd', {winner: this.wins.kid >= 2 ? 'kid' : 'giant'});
				}
			});
		}

		/* ---------- camera ---------- */
		camera(dt, real) {
			const st = this.st;
			const c = this.cam;
			c.t += real;
			const k = this.kid;
			const g = this.giant;
			const aspect = st.w / st.h;
			const tanH = Math.tan(((st.camera.fov / 2) * Math.PI) / 180);
			const pos = new T.Vector3();
			const look = new T.Vector3();
			let rate = 4;
			if (c.mode === 'fight') {
				const mid = (k.x + g.x) / 2 + (g.x - k.x) * 0.04;
				const span = Math.abs(g.x - k.x) + 4.2;
				const byW = span / 2 / (tanH * aspect);
				const byH = 5.0 / 2 / tanH;
				const d = Math.max(7, byW, byH);
				const hi = Math.max(k.y, g.y) * 0.3;
				look.set(mid, 1.7 + hi, 0);
				pos.set(mid, 2.0 + d * 0.04 + hi, d);
			} else if (c.mode === 'intro') {
				// a sweep round the two fighters, ending in the side view
				const u = Math.min(1, c.t / 2.2);
				const e = 1 - Math.pow(1 - u, 3);
				const a = -0.9 * (1 - e);
				const d = 7.5 + (1 - e) * 1.5;
				look.set(0, 1.3 + (1 - e) * 0.4, 0);
				pos.set(Math.sin(a) * d, 1.3 + (1 - e) * 1.2, Math.cos(a) * d);
				rate = 10;
			} else if (c.mode === 'super') {
				look.set(k.x + k.f * 0.9, 1.15, 0);
				pos.set(k.x - k.f * 1.0, 1.4, 4.4);
				rate = 6;
				if (k.state !== 'charge') c.mode = 'fight';
			} else if (c.mode === 'ko') {
				const f = c.target;
				look.set(f.x, 1.0, 0);
				pos.set(f.x + 1.6, 1.6, 4.6);
				rate = 3;
			} else if (c.mode === 'win') {
				const f = c.target;
				const a = 0.35 + Math.sin(c.t * 0.4) * 0.25;
				const d = f.kind === 'kid' ? 4.4 : 6.2;
				const h = f.kind === 'kid' ? 1.1 : 1.8;
				look.set(f.x, h, 0);
				pos.set(f.x + Math.sin(a) * d, h + 0.5, Math.cos(a) * d);
				rate = 2.5;
			}
			const kk = 1 - Math.exp(-rate * real);
			st.camLook.lerp(look, kk);
			st.camBase.lerp(pos, kk);
		}

		dispose() {
			[this.kid, this.giant].forEach((f) => {
				if (f.rig.root.parent) f.rig.root.parent.remove(f.rig.root);
				f.mats.forEach((m) => (m.emissiveIntensity = 0));
			});
			this.fx.clear();
		}
	}

	HB.Match = Match;
	HB.KID_SCALE = KID_SCALE;
	HB.LEVELS = LEVELS;
})();
