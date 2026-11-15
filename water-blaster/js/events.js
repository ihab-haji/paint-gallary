/* Water Blaster Arena: surprises (EventManager). One short event at a time, announced with a card, a sting and
   the voice, with a quiet gap after it, so the youngest are never swamped.
     storm     a giant sprinkler pops up and sprays round and round
     cannon    a water cannon on the pool sweeps a thick stream across the arena
     slippery  the whole floor gets wet: everyone slides
     balloons  water balloons fall on circles that show where they will land
     rush      water bottles everywhere
     wave      a big wave crosses the top or the bottom half (shown first): run to the other half!
   Everything an event makes is removed when it ends (and stage.reset() clears the rest on a new round). */
(function () {
	'use strict';
	const WB = (window.WB = window.WB || {});
	const K = window.Kit3D;
	const T = window.THREE;
	const M = K.mat;
	const ORDER = ['storm', 'wave', 'rush', 'balloons', 'cannon', 'slippery'];
	const INK = {ink: 0.014, inkColor: '#163552'};
	const shuffle = (a) => {
		for (let i = a.length - 1; i > 0; i--) {
			const j = Math.floor(Math.random() * (i + 1));
			[a[i], a[j]] = [a[j], a[i]];
		}

		return a;
	};

	class Events {
		constructor(scene, L) {
			this.scene = scene;
			this.L = L;
			this.cur = null;
			this.t = 11; // the first surprise comes a little after the start
			this.deck = [];
			this.objs = [];
		}

		get active() {
			return this.cur ? this.cur.key : null;
		}

		next() {
			if (!this.deck.length) this.deck = shuffle(ORDER.slice());

			return this.deck.pop();
		}

		update(dt, t, fighters, live) {
			const s = this.scene;
			if (this.cur) {
				this.cur.t -= dt;
				this.cur.tick(dt, t, fighters, live);
				if (this.cur.t <= 0) this.stop();

				return;
			}
			if (s.state !== 'play' && s.state !== 'attract') return;
			this.t -= dt;
			if (this.t <= 0) this.start(this.next());
		}

		start(key) {
			const s = this.scene;
			const ev = this[key]();
			ev.key = key;
			this.cur = ev;
			s.announce(key, ev.icon);
			s.hud.event(key, ev.icon, ev.t);
		}

		stop() {
			if (!this.cur) return;
			if (this.cur.end) this.cur.end();
			this.objs.forEach((o) => {
				this.scene.stage.tweens.kill([o, o.scale, o.position, o.material]);
				o.removeFromParent();
				K.dispose(o);
			});
			this.objs = [];
			this.cur = null;
			this.scene.slippery = false;
			this.scene.hud.event(null);
			this.t = (this.scene.splashTime ? 9 : 14) + Math.random() * 4;
		}

		keep(o, x, y, h = 0) {
			if (x !== undefined) o.position.set(WB.wx(x), h, WB.wz(y));
			this.scene.stage.world.add(o);
			this.objs.push(o);

			return o;
		}

		grow(o, to = 1, ms = 0.42) {
			o.scale.setScalar(0.01);
			this.scene.stage.tweens.to(o.scale, {x: to, y: to, z: to}, {duration: ms, ease: 'backOut'});
		}

		/* ---------- the events ---------- */
		storm() {
			const s = this.scene;
			// somewhere open, away from everybody's deck
			const p = this.L.randomFree(70);
			const g = new T.Group();
			g.add(K.mesh(K.cylinder(0.32, 0.42, 0.2, 28), M.toy('#35b84a', {rough: 0.4}), {pos: [0, 0.1, 0], ...INK}));
			g.add(K.mesh(K.cylinder(0.08, 0.1, 0.5, 14), M.toy('#d6e2ea', {rough: 0.2, coat: 1}), {pos: [0, 0.4, 0]}));
			const arm = new T.Group();
			arm.position.y = 0.66;
			arm.add(K.mesh(K.capsule(0.06, 1.0, 10), M.toy('#ffd23f'), {rot: [0, 0, Math.PI / 2], ...INK}));
			[-1, 1].forEach((sd) => arm.add(K.mesh(K.cylinder(0.09, 0.06, 0.16, 12), M.toy('#1f86d6'), {pos: [sd * 0.56, 0, 0]})));
			g.add(arm);
			this.keep(g, p.x, p.y);
			this.grow(g);
			let ang = 0;
			let acc = 0;

			return {
				t: 7.5, icon: 'sprinkler',
				tick: (dt) => {
					ang += dt * 2.4;
					arm.rotation.y = -ang;
					acc += dt * 22;
					while (acc >= 1) {
						acc -= 1;
						[0, Math.PI].forEach((o) => {
							const a = ang + o + (Math.random() - 0.5) * 0.25;
							s.water.spawn({x: p.x + Math.cos(ang + o) * 56, y: p.y + Math.sin(ang + o) * 56, a, speed: 560, range: 230 + Math.random() * 90, dmg: 1.2, z: 66});
						});
					}
					if (Math.random() < dt * 3) WB.Sound.sfx.splash();
				}
			};
		}

		cannon() {
			const s = this.scene;
			const P = this.L.pool;
			const g = new T.Group();
			g.add(K.mesh(K.cylinder(0.5, 0.6, 0.3, 28), M.toy('#ff9417', {rough: 0.35}), {pos: [0, 0.15, 0], ...INK}));
			const turret = new T.Group();
			turret.position.y = 0.45;
			turret.add(K.mesh(K.sphere(28), M.toy('#1f86d6', {rough: 0.3, coat: 1}), {scale: 0.36, ...INK}));
			turret.add(K.mesh(K.cylinder(0.16, 0.2, 0.9, 20), M.toy('#1f86d6', {rough: 0.3, coat: 1}), {pos: [0.5, 0.05, 0], rot: [0, 0, Math.PI / 2 - 0.15], ...INK}));
			turret.add(K.mesh(K.torus(0.17, 0.05, 20), M.toy('#ffd23f'), {pos: [0.92, 0.12, 0], rot: [0, Math.PI / 2, 0]}));
			g.add(turret);
			this.keep(g, P.x, P.y, 0.02);
			this.grow(g, 1.1, 0.5);
			WB.Sound.sfx.cannon();
			let ang = Math.random() * Math.PI * 2;
			const dirSpin = Math.random() < 0.5 ? 1 : -1;
			let acc = 0;
			let warm = 1.2; // turns a little before it sprays

			return {
				t: 8, icon: 'cannon',
				tick: (dt, time) => {
					ang += dt * 0.8 * dirSpin;
					turret.rotation.y = -ang;
					g.position.y = 0.02 + Math.sin(time * 3) * 0.03;
					if (warm > 0) {
						warm -= dt;

						return;
					}
					acc += dt * 30;
					while (acc >= 1) {
						acc -= 1;
						const a = ang + (Math.random() - 0.5) * 0.16;
						s.water.spawn({x: P.x + Math.cos(ang) * 100, y: P.y + Math.sin(ang) * 100, a, speed: 820, range: 520 + Math.random() * 60, dmg: 1.15, size: 1.4, z: 60});
					}
					if (Math.random() < dt * 2) WB.Sound.sfx.splash();
				}
			};
		}

		slippery() {
			const s = this.scene;
			s.slippery = true;
			// a shiny film all over the floor
			const sheen = new T.Mesh(new T.PlaneGeometry(this.L.W / 100, this.L.H / 100), new T.MeshPhysicalMaterial({color: '#7fd8ff', transparent: true, opacity: 0, roughness: 0.02, clearcoat: 1, depthWrite: false}));
			sheen.rotation.x = -Math.PI / 2;
			sheen.renderOrder = 1;
			this.keep(sheen, this.L.W / 2, this.L.H / 2, 0.014);
			for (let i = 0; i < 14; i++) {
				const p = this.L.randomFree(30);
				s.fx.puddle(p.x, p.y, 1.4);
			}
			WB.Sound.sfx.slip();

			return {
				t: 8, icon: 'puddle-a',
				tick: (dt, time) => {
					sheen.material.opacity = Math.min(sheen.material.opacity + dt, 0.22 + Math.sin(time * 4) * 0.06);
				}
			};
		}

		balloons() {
			const s = this.scene;
			let next = 0.2;
			let n = 0;
			const cols = ['#ff5d73', '#3ec5ff', '#ffd23f', '#7ed957', '#9b6bff'];

			return {
				t: 7.5, icon: 'balloon-0',
				tick: (dt, time, fighters) => {
					next -= dt;
					if (next > 0 || n >= 12) return;
					next = 0.45;
					n++;
					// half of them aim near someone, the rest anywhere (so standing still never works)
					const alive = fighters.filter((f) => !f.out);
					let p = this.L.randomFree(40);
					if (alive.length && Math.random() < 0.5) {
						const f = alive[Math.floor(Math.random() * alive.length)];
						p = {x: f.x + (Math.random() - 0.5) * 160, y: f.y + (Math.random() - 0.5) * 100};
					}
					// the circle on the floor where it will land
					const mark = new T.Mesh(K.geo('targetring', () => new T.RingGeometry(0.62, 0.74, 48).rotateX(-Math.PI / 2)), new T.MeshBasicMaterial({color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, toneMapped: false}));
					mark.renderOrder = 3;
					this.keep(mark, p.x, p.y, 0.02);
					mark.scale.setScalar(0.3);
					s.stage.tweens.to(mark.scale, {x: 1, y: 1, z: 1}, {duration: 0.3});
					s.stage.tweens.to(mark.material, {opacity: 0.9}, {duration: 0.3});
					// the balloon, dropping from the sky
					const b = new T.Group();
					b.add(K.mesh(K.sphere(28), M.toy(cols[n % 5], {rough: 0.15, coat: 1}), {scale: [0.26, 0.3, 0.26], ...INK}));
					b.add(K.mesh(K.cone(0.05, 0.08, 10), M.toy(cols[n % 5]), {pos: [0, -0.32, 0], rot: [Math.PI, 0, 0]}));
					this.keep(b, p.x, p.y, 7);
					WB.Sound.sfx.balloon();
					const fall = {h: 7};
					s.stage.tweens.to(fall, {h: 0.25}, {
						duration: 1.1, ease: 'quadIn',
						onUpdate: () => {
							b.position.y = fall.h;
							b.rotation.z = Math.sin(fall.h * 3) * 0.2;
						},
						onComplete: () => {
							b.visible = false;
							mark.visible = false;
							WB.Sound.sfx.splash();
							s.fx.burst(p.x, p.y, 'big', 16, 0xffffff, 10);
							s.fx.ring(p.x, p.y, 1.3);
							s.fx.puddle(p.x, p.y, 1.3);
							s.fighters.forEach((f) => {
								if (!f.out && Math.hypot(f.x - p.x, (f.y - p.y) * 1.3) < 84) f.soak(s.live ? 9 : 3, f.x, f.y, 60);
							});
						}
					});
				}
			};
		}

		rush() {
			for (let i = 0; i < 6; i++) this.scene.stage.later(i * 0.16, () => this.scene.pickups.spawn('bottle'));

			return {t: 4, icon: 'bottle', tick() {}};
		}

		wave() {
			const s = this.scene;
			const L = this.L;
			const topHalf = Math.random() < 0.5;
			const y0 = topHalf ? 0 : L.H / 2;
			const fromLeft = Math.random() < 0.5;
			const dir = fromLeft ? 1 : -1;
			// first: the half that will be hit glows, with arrows pointing the way the wave goes
			const warn = new T.Mesh(new T.PlaneGeometry(L.W / 100, L.H / 200), new T.MeshBasicMaterial({color: '#1f86d6', transparent: true, opacity: 0, depthWrite: false, toneMapped: false}));
			warn.rotation.x = -Math.PI / 2;
			warn.renderOrder = 2;
			this.keep(warn, L.W / 2, y0 + L.H / 4, 0.02);
			s.stage.tweens.to(warn.material, {opacity: 0.28}, {duration: 0.3, yoyo: true, repeat: 2});
			const chevron = new T.Shape();
			chevron.moveTo(-0.25, 0.4);
			chevron.lineTo(0.2, 0);
			chevron.lineTo(-0.25, -0.4);
			chevron.lineTo(-0.05, -0.4);
			chevron.lineTo(0.4, 0);
			chevron.lineTo(-0.05, 0.4);
			chevron.closePath();
			const cgeo = new T.ExtrudeGeometry(chevron, {depth: 0.06, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2});
			const arrows = [0.3, 0.5, 0.7].map((f, i) => {
				const a = K.mesh(cgeo, M.toy('#ffffff', {rough: 0.3}), {rot: [-Math.PI / 2, 0, fromLeft ? 0 : Math.PI], ...INK, cast: false});
				this.keep(a, L.W * f, y0 + L.H / 4, 0.1);
				const x0 = a.position.x;
				s.stage.tweens.to(a.position, {x: x0 + dir * 0.4}, {duration: 0.4, yoyo: true, repeat: 3, delay: i * 0.08, ease: 'sineInOut'});

				return a;
			});
			// the wave: a rolling wall of water with a foamy crest
			const wave = new T.Group();
			const len = L.H / 200 + 0.3;
			const body = K.mesh(new T.CylinderGeometry(0.7, 0.7, len, 32, 1, false, 0, Math.PI), new T.MeshPhysicalMaterial({color: '#3ec5ff', roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.85, side: T.DoubleSide}), {rot: [Math.PI / 2, 0, 0]});
			wave.add(body);
			const crest = K.mesh(K.capsule(0.22, len - 0.2, 12), M.toy('#f2fbff', {rough: 0.6}), {pos: [0.05, 0.7, 0], rot: [Math.PI / 2, 0, 0]});
			wave.add(crest);
			wave.scale.x = dir;
			wave.visible = false;
			let x = fromLeft ? -200 : L.W + 200;
			this.keep(wave, x, y0 + L.H / 4, 0);
			const hit = new Set();
			let delay = 1.7;
			const speed = (L.W + 400) / 2.6;
			let started = false;

			return {
				t: 1.7 + 2.9, icon: 'icon-wave', topHalf,
				tick: (dt, time, fighters, live) => {
					if (delay > 0) {
						delay -= dt;

						return;
					}
					if (!started) {
						started = true;
						arrows.forEach((a) => (a.visible = false));
						wave.visible = true;
						WB.Sound.sfx.wave();
					}
					x += speed * dt * dir;
					wave.position.set(WB.wx(x), Math.sin(time * 8) * 0.04, WB.wz(y0 + L.H / 4));
					crest.rotation.z = Math.sin(time * 10) * 0.05;
					const front = x + (fromLeft ? -100 : 100);
					if (Math.random() < dt * 30) s.fx.burst(front + dir * 20, y0 + Math.random() * L.H / 2, 'splash', 2, 0xffffff, 60);
					for (const f of fighters) {
						if (f.out || hit.has(f)) continue;
						const inHalf = topHalf ? f.y < L.H / 2 + 10 : f.y > L.H / 2 - 10;
						if (inHalf && Math.abs(f.x - front) < 70) {
							hit.add(f);
							f.soak(live ? 14 : 4, f.x, f.y, 60);
							f.vx += dir * 520;
							s.fx.burst(f.x, f.y, 'big', 14, 0xffffff, 60);
							WB.Sound.sfx.ouch(f.pitch);
						}
					}
				}
			};
		}

		clear() {
			if (this.cur) this.stop();
		}
	}

	WB.Events = Events;
})();
