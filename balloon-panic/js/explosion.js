/* Balloon Panic: ExplosionManager. The pop, and what it does to whoever was holding on.
   Every pop is a show: a flash, a comic burst, shockwaves, real tumbling confetti, stars, rainbow smoke, a
   camera shake and a knock-back. Then the buddy gets one of seven silly looks, dealt like cards so two pops
   in a row never match:
     paint · spiky hair · giant afro · frozen in shock · rainbow smoke · party hat and confetti · spinning top
   Nothing hurts and nothing is scary: the looks are gone when the next round starts. */
(function () {
	'use strict';
	const BP = (window.BP = window.BP || {});
	const LOOKS = ['paint', 'spiky', 'afro', 'shock', 'smoke', 'confetti', 'spin'];
	const WIGS = ['#ff5fd2', '#34e0b0', '#ffd23f', '#6ccbff', '#ff9417'];
	const PAINT = ['#ff5d73', '#ffd23f', '#34e0b0', '#1fa8ff', '#9b6bff', '#ff9417', '#ff5fd2'];

	class Explosion {
		constructor(game) {
			this.game = game;
			this.bag = [];
			this.lastLook = null;
		}

		deal() {
			if (!this.bag.length) {
				this.bag = LOOKS.slice().sort(() => Math.random() - 0.5);
				if (this.bag[this.bag.length - 1] === this.lastLook) this.bag.reverse();
			}
			this.lastLook = this.bag.pop();

			return this.lastLook;
		}

		// returns the look the buddy got
		fire(obj, victim) {
			const g = this.game;
			const fx = g.fx;
			const S = BP.Sound.sfx;
			const at = obj.pos.clone();
			if (obj.kind === 'bomb') S.boom();
			else S.pop();
			fx.flash(0.75, 300);
			fx.shake(0.015, 380);
			fx.pow(at, 1.0 + obj.r * 0.6);
			fx.ring(at, 0xffffff, 3.4, 0.52);
			g.stage.later(0.09, () => fx.ring(at, obj.tint, 4.6, 0.64));
			fx.ring(at, obj.tint, 4, 0.6, true);
			fx.burst('confetti', at, 90);
			fx.burst('star', at, 18, 0xffd23f);
			fx.burst('smoke', at, 14);
			if (obj.kind === 'bomb') fx.burst('spark', at, 30);
			else fx.burst('shred', at, 22, obj.tint);
			// knocked back, away from the pop
			const m = victim.mid;
			const dx = m.x - at.x;
			const dz = m.z - at.z;
			const d = Math.hypot(dx, dz) || 1;
			victim.knock((dx / d) * 0.24, (dz / d) * 0.18);
			const look = this.deal();
			this[look](victim);
			// everyone else thinks it is hilarious
			g.players.list.forEach((b, i) => {
				if (b === victim) return;
				g.stage.later(0.26 + i * 0.12, () => {
					if (Math.random() < 0.6) {
						b.setExpr('laugh', 2.2);
						S.laugh(b.spec.pitch);
					} else {
						b.setExpr('cheer', 2.2);
						b.dance(1.5);
					}
				});
			});

			return look;
		}

		later(sec, fn) {
			const token = this.game.round.token;
			this.game.stage.later(sec, () => token === this.game.round.token && fn());
		}

		// put something on the head (head space: metres from the head's middle)
		put(b, obj, pos, scale = 1, rot = null) {
			obj.position.set(pos[0], pos[1], pos[2]);
			if (rot) obj.rotation.set(rot[0], rot[1], rot[2]);
			b.rig.H.add(obj);
			obj.scale.setScalar(0.05);
			this.game.stage.tweens.to(obj.scale, {x: scale, y: scale, z: scale}, {duration: 0.42, ease: 'backOut'});
			b.over.push(obj);
		}

		// a face full of colourful paint
		paint(b) {
			const tints = PAINT.slice().sort(() => Math.random() - 0.5);
			[[-0.4, 0.05], [0.35, 0.25], [0.05, -0.35], [-0.6, -0.3], [0.6, -0.15], [0, 0.55]].forEach(([az, el], i) => {
				this.game.stage.later(i * 0.06, () => {
					b.wear(BP.Art.wear.splat(tints[i % tints.length]), [az, el, 0.004], {scale: 0.8 + Math.random() * 0.5, roll: Math.random() * 6});
					BP.Sound.sfx.splat();
				});
			});
			b.setExpr('shock', 1.1);
			this.later(1.1, () => {
				b.setExpr('cry', 2);
				BP.Sound.sfx.cry(b.spec.pitch);
			});
		}

		// hair standing straight up
		spiky(b) {
			this.put(b, BP.Art.wear.spikes(BP.Art.darken(b.spec.dark, 0.1)), [0, 0.04, -0.02], 1);
			b.wideBoost = 0.25;
			b.setExpr('shock', 2.8);
			const f = b.face;
			f.y += 0.45;
			this.game.fx.burst('zig', f, 9);
			BP.Sound.sfx.zap();
			this.later(0.7, () => {
				const p = b.face;
				p.y += 0.5;
				this.game.fx.burst('zig', p, 6);
			});
		}

		// a giant fluffy wig
		afro(b) {
			this.put(b, BP.Art.wear.afro(WIGS[Math.floor(Math.random() * WIGS.length)]), [0, 0.02, -0.04], 1.08);
			BP.Sound.sfx.boing();
			b.setExpr('shock', 0.8);
			this.later(0.8, () => {
				b.setExpr('smug', 2.2);
				b.dance(1.2);
			});
		}

		// eyes like saucers, stiff as a board, then... timber
		shock(b) {
			b.wideBoost = 0.4;
			b.setExpr('shock', 2.9);
			b.fall(2.4);
			BP.Sound.sfx.gasp(b.spec.pitch);
			this.later(1.1, () => BP.Sound.sfx.splat());
		}

		// lost in a rainbow cloud
		smoke(b) {
			this.game.fx.cloud(b.face, 2.3, 0.4);
			b.setExpr('dizzy', 1.4);
			this.later(1.4, () => {
				b.setExpr('cry', 1.6);
				BP.Sound.sfx.cry(b.spec.pitch);
			});
		}

		// a party hat lands on its head and it rains confetti
		confetti(b) {
			this.put(b, BP.Art.wear.hat(), [0.06, b.spec.head[1] * 0.82, 0], 1, [0, 0, -0.22]);
			const f = b.face;
			f.y += 1.2;
			this.game.fx.shower(f, 2.4, 0.9);
			BP.Sound.sfx.horn();
			b.setExpr('shock', 0.5);
			this.later(0.5, () => {
				b.setExpr('laugh', 2.4);
				BP.Sound.sfx.laugh(b.spec.pitch);
			});
		}

		// round and round like a spinning top, then dizzy
		spin(b) {
			b.spin(1.6);
			b.setExpr('shock', 1.6);
			BP.Sound.sfx.spin();
			this.later(1.6, () => {
				const f = b.face;
				f.y += 0.45;
				this.game.fx.burst('star', f, 8, 0xffd23f);
			});
		}
	}

	BP.Explosion = Explosion;
})();
