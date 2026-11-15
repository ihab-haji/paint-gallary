/* Balloon Panic: the 3D party (GameScene). One game object on one Kit3D stage, started in one of three ways
   with game.start(cfg):
     attract  four buddies play by themselves behind the title (the camera drifts slowly round them)
     lobby    the whole cast waits on their podiums to be picked: tap a buddy to join or leave
     match    the real game
   start() wipes the old world, every tween, timer and particle (stage.reset), so nothing leaks between scenes.
   The camera glides from the last view to the new one, so screens never just cut. */
(function () {
	'use strict';
	const BP = (window.BP = window.BP || {});
	const K = window.Kit3D;
	const T = window.THREE;

	let BADGE = {};

	function badgeTex(color) {
		if (!BADGE[color]) {
			BADGE[color] = K.canvasTex(128, 128, (c) => {
				c.beginPath();
				c.arc(64, 68, 50, 0, Math.PI * 2);
				c.fillStyle = 'rgba(0,0,0,.25)';
				c.fill();
				c.beginPath();
				c.arc(64, 62, 50, 0, Math.PI * 2);
				c.fillStyle = color;
				c.fill();
				c.lineWidth = 9;
				c.strokeStyle = BP.Art.INK;
				c.stroke();
				c.beginPath();
				c.moveTo(40, 64);
				c.lineTo(57, 81);
				c.lineTo(88, 45);
				c.lineCap = 'round';
				c.lineJoin = 'round';
				c.lineWidth = 22;
				c.strokeStyle = BP.Art.INK;
				c.stroke();
				c.lineWidth = 11;
				c.strokeStyle = '#ffffff';
				c.stroke();
			});
		}

		return BADGE[color];
	}

	class Game {
		constructor(stage) {
			this.stage = stage;
			this.dt = 0;
			this.slow = 1;
			this.slowT = 0;
			this.punch = 0;
			this.lean = 0;
			stage.onFrame = (dt, t, real) => this.update(dt, t, real);
		}

		start(cfg) {
			const st = this.stage;
			const fromBase = st.camBase.clone();
			const fromLook = st.camLook.clone();
			const first = !this.cfg;
			if (this.input2) this.input2.destroy();
			st.reset();
			st.pointer = null;
			this.cfg = cfg && cfg.mode ? cfg : BP.attractConfig();
			cfg = this.cfg;
			const lobby = cfg.mode === 'lobby';
			const L = (this.L = BP.Layout.make(lobby ? 2 : cfg.players.length));
			this.input2 = null;
			this.round = null;
			this.cast = null;
			this.players = null;
			this.slow = 1;
			this.slowT = 0;
			this.punch = 0;
			this.lean = 0;
			this.arrowKick = 0;
			// a different happy place every time: meadow, forest, beach or rainbow park (never the same twice in a row)
			const themes = BP.Art.THEMES.filter((t) => t !== BP.lastTheme);
			this.theme = cfg.theme || (lobby && BP.lastTheme) || themes[Math.floor(Math.random() * themes.length)];
			BP.lastTheme = this.theme;
			this.place = BP.Art.world(this.theme, L);
			st.world.add(this.place.group);
			st.hemi.intensity = 0.95;
			st.sun.intensity = 2.2;
			st.hemi.color.set(this.place.look.hemi[0]);
			st.hemi.groundColor.set(this.place.look.hemi[1]);
			st.scene.background.set(this.place.look.sky[1]);
			this.fx = new BP.Effects(st);
			if (lobby) {
				this.buildLobby();
			} else {
				const attract = cfg.mode === 'attract';
				this.players = new BP.Players(this, L, cfg.players, {buttons: !attract});
				this.score = new BP.Score(this.players);
				this.pass = new BP.PassManager(this);
				this.explosion = new BP.Explosion(this);
				this.twists = new BP.Events(this);
				this.round = new BP.Round(this, {attract});
				if (!attract) this.input2 = new BP.Input(this);
				// "pass it this way": three arrows marching from the balloon to whoever is next
				this.chevrons = [0, 1, 2].map(() => {
					const m = new T.Mesh(BP.Art.chevronGeo(), new T.MeshBasicMaterial({color: '#ffffff', transparent: true, toneMapped: false, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4}));
					m.renderOrder = 4;
					m.visible = false;
					st.world.add(m);

					return m;
				});
				this.round.begin();
			}
			this.frame(cfg.mode, fromBase, fromLook, first);
			BP.events.emit('scene-ready', this);
		}

		// aim the camera for this screen, and glide there from wherever it was
		frame(mode, fromBase, fromLook, first) {
			const st = this.stage;
			const L = this.L;
			const pts = [];
			const V = (x, y, z) => pts.push(new T.Vector3(x, y, z));
			let dir;
			let margin = 0.04;
			if (mode === 'lobby') {
				L.lobby.forEach((s) => {
					V(s.x - 0.8, 0, s.z);
					V(s.x + 0.8, 0, s.z);
					V(s.x, 2.6, s.z); // room for the heading above
					V(s.x, -0.6, s.z + 0.9); // and for the options bar below
				});
				dir = L.land ? new T.Vector3(0, 0.36, 1) : new T.Vector3(0, 0.62, 1);
				margin = 0.02;
			} else {
				L.seats.forEach((s) => {
					V(s.x - 0.75, 0, s.z);
					V(s.x + 0.75, 0, s.z);
					V(s.x, 2.1, s.z);
					if (mode !== 'attract') V(s.x + s.side * 1.15, 0, s.z + 0.95);
				});
				V(0, 2.9, Math.min(...L.seats.map((s) => s.z))); // room for the pause button and round dots
				// a low, cinematic view; higher with four players, so the front row never hides the back row
				dir = mode === 'attract' ? new T.Vector3(0, 0.55, 1) : new T.Vector3(0, !L.land ? 1.05 : L.seats.length >= 4 ? 0.82 : 0.58, 1);
			}
			st.fit(pts, {dir, margin, fov: L.land ? 34 : 40, center: true});
			this.home = {base: st.camBase.clone(), look: st.camLook.clone()};
			st.setShadowBox(L.land ? 8 : 6.5);
			if (!first && !BP.reducedMotion) {
				// glide from the old view
				const g = {u: 0};
				st.camBase.copy(fromBase);
				st.camLook.copy(fromLook);
				this.glide = {from: {base: fromBase, look: fromLook}, g};
				st.tweens.to(g, {u: 1}, {duration: 0.9, ease: 'quadInOut', onComplete: () => (this.glide = null)});
			} else {
				this.glide = null;
			}
		}

		// a number in the digits of the language being played
		num(n) {
			return BP.Sound.state.lang === 'ar' ? Number(n).toLocaleString('ar-EG') : String(n);
		}

		say(key) {
			if (this.round && this.round.quiet) return;
			BP.Sound.say(key);
		}

		// a last-instant escape: half a second of slow motion and a little camera punch
		slowmo() {
			if (BP.reducedMotion) return;
			this.slowT = 0.5;
			this.punch = 0.07;
			BP.Sound.sfx.phew();
		}

		spinArrows() {
			this.arrowKick = 1;
		}

		/* ---------- the lobby: tap a buddy to join ---------- */
		buildLobby() {
			const st = this.stage;
			const A = BP.Art;
			const L = this.L;
			const lang = BP.Sound.state.lang;
			this.cast = A.CAST.map((sp, i) => {
				const seat = {...L.lobby[i], side: 1, dir: {x: 0, z: 1}};
				const b = new BP.Buddy(this, {sp, idx: i, seat, faceCam: true});
				b.halo = BP.glowDisc('#ffffff');
				b.halo.position.set(seat.x, 0.1, seat.z);
				b.halo.material.opacity = 0;
				st.world.add(b.halo);
				b.podium = A.podium(null);
				b.podium.position.set(seat.x, 0.16, seat.z);
				st.world.add(b.podium);
				b.label = K.label(window.BP_WORDS.UI[lang][`n_${sp}`] || sp, {size: 0.34, lang, stroke: A.INK, strokeW: 0.24});
				b.label.position.set(seat.x, 0.32, seat.z + 0.8);
				st.world.add(b.label);
				b.badge = new T.Sprite(new T.SpriteMaterial({map: badgeTex('#ffffff'), depthWrite: false, toneMapped: false}));
				b.badge.position.set(seat.x + 0.42, 1.55, seat.z + 0.1);
				b.badge.scale.setScalar(0.001);
				b.badge.renderOrder = 31;
				st.world.add(b.badge);

				return b;
			});
			const handler = {
				down: (p) => {
					let best = null;
					let bestD = Infinity;
					for (const b of this.cast) {
						const m = b.mid;
						const q = st.project(m);
						const r = Math.max(70, st.pxPerUnit(m) * 0.8);
						const d = Math.hypot(p.x - q.x, (p.y - q.y) * 0.75);
						if (d < r && d < bestD) {
							best = b;
							bestD = d;
						}
					}
					if (best) BP.events.emit('pick', best.sp);
				}
			};
			st.pointer = handler;
			// now and then one of them shows off, so the lobby never stands still
			st.every(2.6, () => {
				const b = this.cast[Math.floor(Math.random() * this.cast.length)];
				const was = BP.Sound.quiet;
				BP.Sound.quiet = true;
				try {
					b.tease();
				} finally {
					BP.Sound.quiet = was; // never leave the effects switched off, even if something goes wrong
				}
			});
			this.setPicks(this.cfg.picks || []);
		}

		// picks: four seats, each a species name or null. changed/on: who just joined or left (for the little show)
		setPicks(picks, changed, on) {
			if (!this.cast) return;
			const st = this.stage;
			this.cast.forEach((b) => {
				const slot = picks.indexOf(b.sp);
				const person = slot >= 0 ? BP.PEOPLE[slot] : null;
				b.setPerson(person);
				BP.Art.recolorPodium(b.podium, person ? person.color : null);
				st.tweens.kill([b.root.scale, b.badge.scale, b.halo.material, b.label.material]);
				if (person) b.halo.material.color.set(person.color);
				st.tweens.to(b.halo.material, {opacity: person ? 0.55 : 0}, {duration: 0.25});
				// picked buddies stand tall and bright; the others step back, so the choice is clear at a glance
				const sc = person ? 1.12 : 0.88;
				st.tweens.to(b.root.scale, {x: sc, y: sc, z: sc}, {duration: 0.3, ease: 'backOut'});
				st.tweens.to(b.label.material, {opacity: person ? 1 : 0.6}, {duration: 0.25});
				b.label.userData.opts.stroke = person ? person.color : BP.Art.INK;
				const txt = b.label.userData.text;
				b.label.userData.text = null;
				b.label.setText(txt);
				if (person) {
					b.badge.material.map = badgeTex(person.color);
					st.tweens.to(b.badge.scale, {x: 0.42, y: 0.42, z: 0.42}, {duration: 0.36, ease: 'backOut'});
				} else {
					st.tweens.to(b.badge.scale, {x: 0.001, y: 0.001, z: 0.001}, {duration: 0.2});
				}
				b.setBase(person ? 'happy' : 'idle');
				if (b.sp === changed) {
					if (on) {
						b.jump(0.3, 0.5);
						b.setExpr('cheer', 1.2);
						const m = b.mid;
						m.y += 0.3;
						this.fx.burst('star', m, 12, b.tint);
						this.fx.burst('confetti', m, 30);
						this.fx.ring(m, b.tint, 2.2, 0.4, true);
					} else {
						b.setExpr('sad', 1);
					}
				}
			});
		}

		// "all four seats are taken": the buddy shakes its head
		lobbyNo(sp) {
			const b = this.cast && this.cast.find((x) => x.sp === sp);
			if (!b) return;
			b.setExpr('sad', 0.8);
			this.stage.tweens.to(b, {kx: {from: -0.06, to: 0.06}}, {duration: 0.07, yoyo: true, repeat: 2, onComplete: () => (b.kx = 0)});
		}

		/* ---------- every frame ---------- */
		update(dt, t, real) {
			const st = this.stage;
			this.dt = dt;
			if (!this.cfg) return;
			if (this.place) this.place.tick(dt);
			// slow motion eases in and out (it slows the tweens and timers with it)
			if (!st.paused) {
				this.slowT -= real;
				this.slow += ((this.slowT > 0 ? 0.3 : 1) - this.slow) * Math.min(1, real * 12);
				st.timeScale = this.slow;
			}
			this.camera(t, real);
			if (st.paused) return;
			if (this.cast) {
				const ptr = st.ptrs.values().next().value;
				const look = ptr ? st.ground(ptr.x, ptr.y, 0.9) : null;
				for (const b of this.cast) {
					b.focus = look;
					b.update(dt, t);
				}

				return;
			}
			if (!this.round) return;
			this.round.update(dt, t);
			this.players.update(dt, t);
			this.hint(dt, t);
			// the camera leans in a touch as the pop gets close, and punches on a close escape
			const main = this.round.state === 'play' ? this.round.main() : null;
			const tense = main && !BP.reducedMotion ? Math.max(0, main.shown - 0.6) / 0.4 : 0;
			this.lean += (tense * 0.06 - this.lean) * Math.min(1, real * 3);
			this.punch *= Math.pow(0.004, real);
			st.zoom = 1 + this.lean + this.punch;
		}

		camera(t, real) {
			const st = this.stage;
			if (!this.home) return;
			const base = this.home.base;
			const look = this.home.look;
			if (this.glide) {
				const u = this.glide.g.u;
				st.camBase.copy(this.glide.from.base).lerp(base, u);
				st.camLook.copy(this.glide.from.look).lerp(look, u);

				return;
			}
			if (this.cfg.mode === 'attract' && !BP.reducedMotion) {
				// a slow drift round the party behind the title
				const a = Math.sin(t * 0.12) * 0.32;
				const v = base.clone().sub(look);
				v.applyAxisAngle(new T.Vector3(0, 1, 0), a);
				st.camBase.copy(look).add(v);
				st.camLook.copy(look);
			} else {
				st.camBase.copy(base);
				st.camLook.copy(look);
			}
		}

		// the marching arrows: from the most urgent balloon in a child's hands to the buddy it would go to
		hint(dt, t) {
			const r = this.round;
			const aim = this.input2 && this.input2.aim;
			let o = aim ? aim.obj : null;
			let target = aim ? aim.target : null;
			if (!o && r.state === 'play' && this.input2) {
				o = r.objs.filter((x) => x.state === 'held' && !x.holder.bot).sort((a, b) => a.left - b.left)[0] || null;
				target = o ? this.pass.next(o) : null;
			}
			this.arrowKick *= Math.pow(0.02, dt);
			const show = !!(o && target && o.state === 'held' && r.state === 'play');
			if (!show) {
				this.chevrons.forEach((c) => (c.visible = false));

				return;
			}
			// painted on the lawn, from the holder's podium toward the next buddy's podium
			const from = o.holder ? o.holder.seat : o.pos;
			const to = target.seat;
			const dx = to.x - from.x;
			const dz = to.z - from.z;
			const d = Math.hypot(dx, dz) || 1;
			const yaw = Math.atan2(dx, dz);
			const gap = (d - 1.5) / 3;
			this.chevrons.forEach((c, i) => {
				const at = 0.75 + gap * (i + 0.5);
				const wave = (Math.sin(t * 9 - i * 1.2) + 1) / 2;
				c.visible = gap > 0.12;
				c.position.set(from.x + (dx / d) * at, 0.115, from.z + (dz / d) * at);
				c.rotation.set(0, yaw + Math.PI + this.arrowKick * 6, 0);
				c.material.color.set(target.color);
				c.material.opacity = 0.45 + wave * 0.55;
				c.scale.setScalar(1.6 + wave * 0.35 + this.arrowKick);
			});
		}
	}

	BP.Game = Game;
})();
