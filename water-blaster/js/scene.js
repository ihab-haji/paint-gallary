/* Water Blaster Arena: the game (GameScene + RoundManager), in 3D. Builds the arena, the splashers and every
   system, then runs one round:
     attract  Ducky-style bots splash each other behind the start menu (nobody gets soaked)
     ready    everyone can already run and spray; each player presses their water button (✓) → 3 · 2 · 1 · SPLASH
     play     Last one dry (or Teams): soaked players fly into the pool; surprises every ~15 s;
              after 70 s it is BIG SPLASH TIME (nobody dries off any more, water soaks more) so rounds stay short
     over     the winner celebrates; main.js shows the stars and starts the next round by itself
   game.start(cfg) begins a round: stage.reset() forgets every tween, timer, particle and object of the last one.
   Movement is simple and kind: feet are circles that slide along cover, decks, the pool's edge and each other. */
(function () {
	'use strict';
	const WB = (window.WB = window.WB || {});
	const K = window.Kit3D;
	const T = window.THREE;
	const SPLASH_TIME = 70;
	const TAP_RATE = 48;

	class Game {
		constructor(stage) {
			this.stage = stage;
			this.fx = new WB.Fx(stage);
			this.state = 'idle';
			this.fighters = [];
			stage.onFrame = (dt, t) => this.update(dt, t);
			stage.onResize = () => this.fit();
		}

		get live() {
			return this.state === 'play';
		}

		start(cfg) {
			const st = this.stage;
			this.shutdown();
			st.reset();
			this.cfg = cfg = cfg && cfg.fighters ? cfg : WB.attractConfig();
			this.teams = !!cfg.teams;
			this.slippery = false;
			this.splashTime = false;
			this.clock = 0;
			this.voiceAt = -10;

			const slotPlayers = [null, null, null, null];
			cfg.fighters.forEach((f) => (slotPlayers[f.slot] = f.player));
			const L = (this.L = WB.Layout.make(slotPlayers));
			this.arena = WB.Arena.build(st, L, cfg.theme);
			this.fit();

			// splashers
			const wins = cfg.wins || {};
			this.fighters = cfg.fighters.map((p, i) => {
				const c = L.corners[p.slot];
				const f = new WB.Fighter(this, {
					player: p.player, slot: p.slot, idx: i, bot: !!p.bot, char: p.char, weapon: p.weapon,
					team: this.teams ? (p.slot % 2) : null, x: c.start.x, y: c.start.y
				});
				f.top = c.top;
				f.wins = wins[p.player.id] || 0;

				return f;
			});
			// what feet cannot walk through: the decks in the corners and the cover
			this.walls = [...L.corners.map((c) => ({x: c.cx, y: c.cy, r: c.r})), ...L.solids.map((o) => ({x: o.x, y: o.y, r: o.r}))];

			// systems
			this.water = new WB.Water(this, L);
			this.pickups = new WB.Pickups(this, L);
			this.surprises = new WB.Events(this, L);
			this.input2 = null;
			if (this.hud && this.hud.destroy) this.hud.destroy();
			if (cfg.attract) {
				this.state = 'attract';
				document.getElementById('hud3').hidden = true;
				this.hud = {update() {}, announce() {}, event() {}, shout() {}, pop() {}, countdown() {}, markReady() {}, layout() {}, destroy() {}};
				this.surprises.t = 5;
				st.pointer = null;
			} else {
				this.hud = new WB.Hud(this, L, this.fighters, cfg.round || 1);
				const humans = this.fighters.filter((f) => !f.bot).map((f) => ({slot: f.slot, fighter: f}));
				this.input2 = new WB.Input(this, L, humans);
				this.state = 'ready';
				this.hud.showReady(this.input2.pads);
				st.later(0.5, () => this.say(cfg.round > 1 ? 'next' : 'ready'));
				WB.Sound.music(true, {menu: true}); // the soft tune while everyone gets ready
				// bots are ready at once
				if (!humans.length) st.later(0.8, () => this.countdown());
			}
			WB.events.emit('scene-ready', this);
		}

		// the camera: from above with a gentle tilt (the iPad lies flat between the players); on a tall screen the
		// arena turns sideways so it fills the screen
		fit() {
			const L = this.L;
			if (!L) return;
			const st = this.stage;
			const W = L.W / 100;
			const H = L.H / 100;
			const tall = st.h > st.w * 1.05;
			const cam = st.camera;
			const tilt = 0.72;
			let dir;
			if (tall) {
				cam.up.set(1, 0, 0);
				dir = new T.Vector3(-tilt, 1, 0);
			} else {
				cam.up.set(0, 1, 0);
				dir = new T.Vector3(0, 1, tilt);
			}
			const pts = [];
			[-1, 1].forEach((sx) => [-1, 1].forEach((sz) => {
				pts.push(new T.Vector3((sx * W) / 2, 0, (sz * H) / 2));
				pts.push(new T.Vector3((sx * (W - 2)) / 2, 1.2, (sz * (H - 1)) / 2));
			}));
			st.fit(pts, {dir, look: new T.Vector3(0, 0, tall ? 0 : 0.15), margin: 0.005, fov: 30});
			// the splashers lean back a little, away from the camera, so their faces tip up toward it (they still read as standing)
			this.lean = tall ? {x: 0, z: -0.42} : {x: -0.42, z: 0};
			st.setShadowBox(Math.max(W, H) * 0.62);
			if (this.hud && this.hud.layout) this.hud.layout();
		}

		/* ---------- helpers the systems call ---------- */
		num(n) {
			return WB.Sound.state.lang === 'ar' ? Number(n).toLocaleString('ar-EG') : String(n);
		}

		say(key, low = false) {
			if (this.state === 'attract') return;
			const now = this.stage.time;
			if (low && now - this.voiceAt < 2.4) return;
			this.voiceAt = now;
			WB.Sound.say(key);
		}

		announce(key, icon) {
			if (this.state === 'attract') return;
			this.hud.announce(window.WB_WORDS.SAY[WB.Sound.state.lang][key], icon);
			WB.Sound.sfx.sting();
			this.say(key);
		}

		// cover that gets hit gives a little squash
		wobble(o) {
			const tw = this.stage.tweens;
			if (tw.isTweening(o.scale)) return;
			const sx = o.scale.x;
			const sy = o.scale.y;
			tw.to(o.scale, {x: sx * 1.06, y: sy * 0.94, z: sx * 1.06}, {duration: 0.07, yoyo: true});
		}

		onBump(a, b) {
			if (this.state === 'attract') return;
			if (Math.hypot(a.vx - b.vx, a.vy - b.vy) > 260) WB.Sound.sfx.thud();
		}

		onCritical(f) {
			if (this.state !== 'play') return;
			this.fx.burst(f.x, f.y, 'sparkle', 6, 0xff4757, 180);
			if (!f.bot) this.say('almost', true);
		}

		onEmpty(f) {
			if (this.state === 'play' && !f.bot) this.say('empty', true);
		}

		// someone reached 100%
		soaked(f) {
			if (f.out) return;
			if (this.state !== 'play') {
				// warming up or behind the menu: nobody leaves, they just drip a lot
				f.wet = 72;

				return;
			}
			const used = this.fighters.filter((o) => o.out).map((o) => o.floatSpot);
			const spot = this.L.floats.find((p) => !used.includes(p)) || this.L.floats[0];
			f.floatSpot = spot;
			f.goOut(spot);
			this.hud.shout(f, window.WB_WORDS.SAY[WB.Sound.state.lang].soaked, '#bff0ff');
			this.say('soaked');
		}

		/* ---------- starting and ending ---------- */
		forceStart() {
			if (this.state !== 'ready') return;
			this.input2.pads.forEach((p) => this.hud.markReady(p.slot));
			this.countdown();
		}

		countdown() {
			if (this.state !== 'ready') return;
			const st = this.stage;
			this.state = 'count';
			WB.events.emit('counting');
			st.later(0.5, () => this.hud.hideReady && this.hud.hideReady());
			// the warm-up wet goes away: everybody starts dry
			this.fighters.forEach((f) => {
				f.wet = 0;
				f.tank = 100;
				f.panicked = false;
			});
			this.water.clear();
			const steps = [['three', '3', 3], ['two', '2', 2], ['one', '1', 1], ['go', null, 0]];
			steps.forEach(([key, n, v], i) => {
				st.later(0.7 + i, () => {
					const lang = WB.Sound.state.lang;
					this.hud.countdown(n ? this.num(n) : window.WB_WORDS.SAY[lang].go);
					WB.Sound.sfx.count(v);
					this.say(key);
					this.fighters.forEach((f) => (f.hopKick = v ? 0.5 : 1));
					if (!v) this.go();
				});
			});
		}

		go() {
			const st = this.stage;
			this.state = 'play';
			this.clock = 0;
			this.fighters.forEach((f) => {
				f.wet = 0;
				f.tank = 100;
				f.invuln = 0.6;
			});
			WB.Sound.music(true);
			WB.events.emit('playing');
			this.fighters.forEach((f, i) => st.later(i * 0.12, () => WB.Sound.sfx.giggle(f.pitch)));
			st.later(1.3, () => this.state === 'play' && this.hud.announce(window.WB_WORDS.SAY[WB.Sound.state.lang].fight, 'icon-drop'));
			st.later(4, () => this.state === 'play' && this.pickups.spawn('bottle'));
		}

		checkEnd() {
			const alive = this.fighters.filter((f) => !f.out);
			let done = alive.length <= 1;
			if (this.teams) done = new Set(alive.map((f) => f.team)).size <= 1;
			if (!done) return;
			const st = this.stage;
			this.state = 'over';
			WB.Sound.stopSprays();
			WB.Sound.music(false);
			WB.Sound.sfx.whistle();
			this.surprises.clear();
			this.fighters.forEach((f) => (f.spraying = false));
			const winners = alive;
			winners.forEach((f) => {
				f.wins++;
				f.setExpr('cheer', 99);
			});
			// let the last flight land, then celebrate
			st.later(1.3, () => {
				winners.forEach((f) => {
					this.fx.burst(f.x, f.y, 'star', 18, 0xffd23f, 120);
					st.tweens.to(f, {hop: 40}, {duration: 0.26, yoyo: true, repeat: 4, ease: 'quadOut'});
				});
				WB.events.emit('over', {
					teams: this.teams,
					team: winners.length ? winners[0].team : null,
					list: this.fighters.map((f) => ({player: f.player, bot: f.bot, char: f.char, wins: f.wins, wet: f.wet, out: f.out, win: winners.includes(f), team: f.team}))
				});
			});
		}

		/* ---------- every frame ---------- */
		update(dt, t) {
			if (!this.L || this.state === 'idle') return;
			const st = this.state;
			const canSpray = st === 'play' || st === 'ready' || st === 'attract';
			if (this.input2) this.input2.update(dt);
			if (st === 'play') {
				this.clock += dt;
				if (!this.splashTime && this.clock > SPLASH_TIME) {
					this.splashTime = true;
					this.announce('splashTime', 'icon-drop');
					WB.Sound.music(true, {fast: true});
				}
			}
			if (dt <= 0) {
				this.hud.update(t);

				return;
			}

			for (const f of this.fighters) {
				let dir = {x: 0, y: 0, mag: 0};
				let spray = false;
				if (!f.out && st !== 'over' && st !== 'count') {
					if (f.bot) {
						dir = WB.Bot.think(f, this, dt);
						spray = f.botSpray;
					} else {
						dir = this.input2.dir(f.slot);
						spray = this.input2.held(f.slot);
						if (this.input2.takePress(f.slot) && st === 'ready' && this.hud.markReady(f.slot)) {
							WB.Sound.sfx.ready();
							WB.Sound.sfx.giggle(f.pitch);
							f.setExpr('happy', 1.5);
							f.hopKick = 1;
							this.fx.burst(f.x, f.y, 'star', 10, f.color, 120);
							if (this.hud.allReady) this.countdown();
						}
					}
				}
				f.move(dt, dir, this.slippery);
				f.update(dt, this);
				f.spraying = spray && canSpray && !f.out;
				if (!f.out) {
					this.water.assist(f, this.water.target(f, this.fighters, this.teams));
					if (f.spraying) this.water.fire(f, dt);
				}
				const hiss = f.spraying && f.tank > 0 && st !== 'attract';
				if (hiss !== !!f.hissing && !f.bot) WB.Sound.sfx[hiss ? 'trigger' : 'release']();
				f.hissing = hiss;
				WB.Sound.spray(f.player.id, hiss, f.weapon, f.tank);
			}
			this.physics(dt);

			this.refill(dt, t);
			this.splashPads(dt, t);
			this.water.update(dt, this.fighters, this.teams, this.live);
			this.pickups.update(dt, t, this.fighters, st === 'play' || st === 'attract');
			this.surprises.update(dt, t, this.fighters, this.live);
			for (const f of this.fighters) {
				// a happy hop (ready, go)
				if (f.hopKick) {
					f.hop = Math.max(f.hop, f.hopKick * 30);
					f.hopKick = 0;
					f.hopV = 0;
				}
				if (!this.stage.tweens.isTweening(f) && f.hop > 0) f.hop = Math.max(0, f.hop - dt * 160);
				f.render(dt, t);
			}
			this.sceneryLife(dt);
			this.arena.update(dt, t);
			this.hud.update(t);
			if (st === 'play') this.checkEnd();
		}

		// move every splasher and slide it along whatever it bumps into
		physics(dt) {
			const L = this.L;
			const list = this.fighters.filter((f) => !f.out);
			for (const f of list) {
				f.x += f.vx * dt;
				f.y += f.vy * dt;
			}
			for (let it = 0; it < 2; it++) {
				for (const f of list) {
					for (const w of this.walls) this.push(f, w.x, w.y, w.r + f.r);
					this.keepDry(f);
					const r = f.r;
					if (f.x < r) [f.x, f.vx] = [r, Math.max(0, f.vx)];
					if (f.x > L.W - r) [f.x, f.vx] = [L.W - r, Math.min(0, f.vx)];
					if (f.y < r) [f.y, f.vy] = [r, Math.max(0, f.vy)];
					if (f.y > L.H - r) [f.y, f.vy] = [L.H - r, Math.min(0, f.vy)];
				}
				for (let i = 0; i < list.length; i++) {
					for (let j = i + 1; j < list.length; j++) {
						const a = list[i];
						const b = list[j];
						const dx = b.x - a.x;
						const dy = b.y - a.y;
						const d = Math.hypot(dx, dy);
						const min = a.r + b.r;
						if (d >= min || d === 0) continue;
						const nx = dx / d;
						const ny = dy / d;
						const o = (min - d) / 2;
						a.x -= nx * o;
						a.y -= ny * o;
						b.x += nx * o;
						b.y += ny * o;
						if (it === 0) this.onBump(a, b);
						const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
						if (rel < 0) {
							a.vx += rel * nx * 0.5;
							a.vy += rel * ny * 0.5;
							b.vx -= rel * nx * 0.5;
							b.vy -= rel * ny * 0.5;
						}
					}
				}
			}
		}

		// out of a circle (x, y, min): pushed to its edge, sliding along it
		push(f, x, y, min) {
			const dx = f.x - x;
			const dy = f.y - y;
			const d = Math.hypot(dx, dy);
			if (d >= min) return;
			const nx = d ? dx / d : 1;
			const ny = d ? dy / d : 0;
			f.x = x + nx * min;
			f.y = y + ny * min;
			const into = f.vx * nx + f.vy * ny;
			if (into < 0) {
				f.vx -= into * nx;
				f.vy -= into * ny;
			}
		}

		// nobody walks into the pool: slide along its edge
		keepDry(f) {
			const L = this.L;
			const P = L.pool;
			const pad = 26;
			if (!L.inPool(f.x, f.y, pad)) return;
			// push out along the ellipse's normal, to just outside the padded edge
			const rx = P.rx + pad;
			const ry = P.ry + pad;
			const ax = (f.x - P.x) / (rx * rx);
			const ay = (f.y - P.y) / (ry * ry);
			const al = Math.hypot(ax, ay) || 1;
			const nx = ax / al;
			const ny = ay / al;
			const ang = Math.atan2((f.y - P.y) / ry, (f.x - P.x) / rx);
			f.x = P.x + Math.cos(ang) * rx * 1.001;
			f.y = P.y + Math.sin(ang) * ry * 1.001;
			const into = f.vx * nx + f.vy * ny;
			if (into < 0) {
				f.vx -= into * nx;
				f.vy -= into * ny;
			}
		}

		// standing at a tap fills the tank; the tap pours a stream into the blaster
		refill(dt) {
			for (const tp of this.arena.taps) {
				let busy = false;
				let level = 0;
				for (const f of this.fighters) {
					if (f.out || Math.hypot(f.x - tp.spot.x, f.y - tp.spot.y) > 92) continue;
					level = Math.max(level, f.tank / 100);
					if (f.tank < 100) {
						f.tank = Math.min(100, f.tank + TAP_RATE * dt);
						busy = true;
						if (Math.random() < dt * 14) this.fx.burst(f.x + (Math.random() - 0.5) * 20, f.y, 'bubble', 1, 0xffffff, 90);
						if (f.tank >= 100) {
							this.hud.pop(f, '100%', '#bff0ff');
							WB.Sound.sfx.gulp();
						}
					}
				}
				const s = tp.stream.scale;
				s.y += ((busy ? 0.5 : 0.001) - s.y) * Math.min(1, dt * 12);
				tp.stream.position.y = 0.48 - s.y / 2;
				if (busy) {
					WB.Sound.sfx.refill(level);
					if (Math.random() < dt * 20) this.fx.burst(tp.x, tp.y + (tp.top ? 32 : -32), 'splash', 1, 0xffffff, 4);
				}
			}
		}

		// splash pads pop a fountain for a moment; standing in it makes you a little wet
		splashPads(dt) {
			for (const p of this.arena.pads) {
				p.t -= dt;
				const want = p.on > 0 ? 1.1 + Math.sin(this.stage.time * 18) * 0.08 : 0.001;
				p.h += (want - p.h) * Math.min(1, dt * 10);
				p.column.scale.set(1, p.h, 1);
				p.column.position.y = p.h / 2;
				p.column.visible = p.h > 0.02;
				if (p.on > 0) {
					p.on -= dt;
					if (Math.random() < dt * 30) this.fx.burst(p.x + (Math.random() - 0.5) * 30, p.y, 'splash', 2, 0xffffff, 100);
					if (Math.random() < dt * 6) this.fx.burst(p.x, p.y, 'mist', 1, 0xffffff, 60);
					for (const f of this.fighters) {
						if (!f.out && Math.hypot(f.x - p.x, (f.y - p.y) * 1.5) < 60) f.soak(dt * (this.live ? 7 : 2), f.x, f.y, 50);
					}
				} else if (p.t <= 0) {
					p.t = 6 + Math.random() * 3;
					p.on = 1.6;
					this.fx.ring(p.x, p.y, 1);
					if (this.state !== 'attract') WB.Sound.sfx.splash();
				}
			}
		}

		sceneryLife() {
			// umbrella tops turn see-through when someone stands under them (never lose your splasher)
			for (const u of this.arena.umbrellas) {
				const under = this.fighters.some((f) => Math.hypot(f.x - u.x, f.y - u.y) < 110);
				u.a += ((under ? 0.35 : 1) - u.a) * 0.2;
			}
		}

		shutdown() {
			WB.Sound.stopSprays();
			if (this.input2) this.input2.destroy();
			this.input2 = null;
			if (this.pickups) this.pickups.items = [];
			this.fighters.forEach((f) => f.destroy());
			this.fighters = [];
			this.fx.clear();
		}
	}

	WB.Game = Game;
})();
