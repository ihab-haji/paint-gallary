/* Balloon Panic: PassManager. Throwing, flying and catching: the heart of the game.
     pass.pass(obj, target, power)   throw obj to that buddy (power 0..1 = how hard the swipe was)
     pass.next(obj)                  who a plain "pass" goes to (round the circle; Reverse Chaos flips it)
     pass.fake(buddy)                a pretend throw: it lunges out and snaps back
   A throw is a real arc through the air (a lob over the middle, curving a little to one side), or a zig-zag
   off the edge of the lawn during Crazy Bounce. One throw per object at a time, never to a buddy who is
   already busy, never after the round has ended. */
(function () {
	'use strict';
	const BP = (window.BP = window.BP || {});
	const T = window.THREE;

	class PassManager {
		constructor(game) {
			this.game = game;
		}

		can(obj) {
			return !!obj && obj.state === 'held' && obj.locked <= 0 && this.game.round.state === 'play';
		}

		next(obj) {
			return this.game.players.next(obj.holder);
		}

		pass(obj, target, power = 0.5) {
			const g = this.game;
			if (!this.can(obj)) return false;
			const from = obj.holder;
			if (!target || target === from || target.busy) {
				obj.kick(3);
				BP.Sound.sfx.nope();

				return false;
			}
			// sticky: it takes a few tugs before it lets go
			if (obj.sticky > 1) {
				obj.sticky--;
				obj.kick(8);
				BP.Sound.sfx.squelch();
				g.fx.burst('goo', obj.pos, 6);
				from.setExpr('panic', 0.4);

				return false;
			}
			if (obj.sticky === 1) {
				obj.sticky = 0;
				BP.Sound.sfx.unstick();
				g.fx.burst('goo', obj.pos, 14);
			}
			const close = !obj.fake && obj.left < 0.75; // away at the very last instant
			g.score.pass(from, obj);
			from.throwAt(target.mid);
			obj.detach();
			obj.pull.set(0, 0, 0);
			this.launch(obj, target, power);
			BP.Sound.sfx.whoosh(power);
			g.round.onPass(obj, from, target, close);

			return true;
		}

		// the flight: a curved lob (or a zig-zag off the edge), sampled into points and followed at an even pace
		launch(obj, target, power = 0.5) {
			const g = this.game;
			const st = g.stage;
			const mods = g.round.mods;
			const cfg = BP.CONFIG[g.cfg.speed];
			obj.state = 'fly';
			obj.target = target;
			obj.ribbonTint = target.tint; // the ribbon wears the colour of whoever it is flying to
			target.incoming = obj;
			const S = obj.pos.clone();
			const E = obj.anchor(target, new T.Vector3());
			const flat = Math.hypot(E.x - S.x, E.z - S.z) || 1;
			const pts = [];
			const corners = [];
			if (mods.bounce) {
				// off the edge of the lawn, once or twice, like a pinball
				const R = g.L.stage * 0.9;
				const nodes = [S];
				const hops = Math.random() < 0.45 ? 2 : 1;
				let a = Math.atan2((S.z + E.z) / 2, (S.x + E.x) / 2) + Math.PI + (Math.random() - 0.5) * 1.4;
				for (let i = 0; i < hops; i++) {
					nodes.push(new T.Vector3(Math.cos(a) * R, 0.8 + Math.random() * 0.6, Math.sin(a) * R * 0.85 * (g.L.oval || 1)));
					a += (Math.random() < 0.5 ? 1 : -1) * (1 + Math.random());
				}
				nodes.push(E);
				for (let i = 1; i < nodes.length; i++) {
					for (let j = i === 1 ? 0 : 1; j <= 10; j++) {
						const u = j / 10;
						const p = nodes[i - 1].clone().lerp(nodes[i], u);
						p.y += Math.sin(u * Math.PI) * 0.5;
						pts.push(p);
					}
					if (i < nodes.length - 1) corners.push(pts.length - 1);
				}
			} else {
				// a lob: up and over, bending a little to one side
				const side = Math.random() < 0.5 ? -1 : 1;
				const nx = (-(E.z - S.z) / flat) * side;
				const nz = ((E.x - S.x) / flat) * side;
				const C = new T.Vector3((S.x + E.x) / 2 + nx * flat * 0.22, Math.max(S.y, E.y) + 0.5 + flat * 0.22, (S.z + E.z) / 2 + nz * flat * 0.22);
				for (let i = 0; i <= 28; i++) {
					const u = i / 28;
					const a = (1 - u) * (1 - u);
					const b = 2 * u * (1 - u);
					const c = u * u;
					pts.push(new T.Vector3(a * S.x + b * C.x + c * E.x, a * S.y + b * C.y + c * E.y, a * S.z + b * C.z + c * E.z));
				}
			}
			const len = [0];
			for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + pts[i].distanceTo(pts[i - 1]));
			const total = len[len.length - 1];
			const cornerAt = corners.map((i) => len[i]);
			let duration = cfg.flight * (0.55 + flat / 7.5) * (1.3 - power * 0.6) * Math.min(2.4, total / flat);
			if (mods.speed) duration *= 0.42;
			if (obj.mul > 1.2) duration *= 1.45; // a giant one is heavy
			let seg = 1;
			let hit = 0;
			obj.kick(6);
			const P = new T.Vector3();
			const D = new T.Vector3();
			const counter = {d: 0};
			obj.tween = st.tweens.to(counter, {d: total}, {
				duration, ease: mods.bounce ? 'linear' : 'sineInOut',
				onUpdate: () => {
					const d = counter.d;
					while (seg < pts.length - 1 && len[seg] < d) seg++;
					const a = pts[seg - 1];
					const b = pts[seg];
					const u = (d - len[seg - 1]) / Math.max(0.0001, len[seg] - len[seg - 1]);
					P.copy(a).lerp(b, u);
					D.copy(b).sub(a);
					obj.fly(P, D, g.dt);
					while (hit < cornerAt.length && d >= cornerAt[hit]) {
						hit++;
						obj.kick(12);
						BP.Sound.sfx.boing();
						g.fx.ring(obj.pos, 0xffffff, 1.2, 0.32);
						g.fx.burst('star', obj.pos, 5, 0xffd23f);
					}
					if (mods.speed) g.fx.burst('dot', obj.pos, 1, obj.tint);
				},
				onComplete: () => this.land(obj, target)
			});
		}

		land(obj, target) {
			const g = this.game;
			if (obj.state !== 'fly') return;
			obj.tween = null;
			obj.attach(target);
			BP.Sound.sfx.catch(obj.stage);
			g.fx.burst('sparkle', obj.pos, 8, target.tint);
			g.fx.ring(target.mid, target.tint, 1.5, 0.38, true);
			target.caught(obj.stage);
			g.round.onHold(obj);
		}

		// "ha, made you look!": the holder pretends to throw
		fake(b) {
			const g = this.game;
			const obj = b.obj;
			if (!this.can(obj)) return false;
			const target = this.next(obj) || g.players.random(b, () => true);
			if (!target) return false;
			const a = obj.anchor(target, new T.Vector3());
			obj.locked = 0.5;
			const L = obj.lunge;
			L.set(0, 0, 0);
			g.stage.tweens.to(L, {x: (a.x - obj.pos.x) * 0.5, y: 0.25, z: (a.z - obj.pos.z) * 0.5}, {duration: 0.21, ease: 'quadOut', yoyo: true});
			b.throwAt(target.mid);
			b.setExpr('smug', 1.1);
			target.setExpr('shock', 0.8);
			target.jump(0.14, 0.36);
			BP.Sound.sfx.whoosh(0.8);
			g.stage.later(0.17, () => BP.Sound.sfx.honk());
			g.score.prank(b, 'fake');

			return true;
		}
	}

	BP.PassManager = PassManager;
})();
