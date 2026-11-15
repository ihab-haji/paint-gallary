/* Balloon Panic: BalloonManager. How the crazy balloon looks, swells and squeaks.
   Four stages, read from how big it has grown (hot.js decides when it pops):
     1 normal         small, a gentle bob
     2 getting bigger a soft wobble, the rubber starts to creak
     3 danger         a strong wobble, the rubber turns pale where it is stretched thin
     4 extreme panic  enormous, lopsided, shaking, a warning sign above it
   It floats on its string above the holder's hand, leans after the hand, and tumbles when thrown. */
(function () {
	'use strict';
	const BP = (window.BP = window.BP || {});
	const K = window.Kit3D;
	const T = window.THREE;
	const UP = new T.Vector3(0, 1, 0);

	class Balloon extends BP.Hot {
		constructor(game, opts) {
			super(game, {...opts, kind: 'balloon'});
			const A = BP.Art;
			this.variant = opts.variant % A.BALLOONS.length;
			this.tint = A.num(A.BALLOONS[this.variant].col);
			const m = (this.model = A.balloon(this.variant));
			this.root = m.root;
			this.st.world.add(this.root);
			// the string, from the knot to a hand
			this.rope = new K.Rope(14, 0.011, K.mat.toy('#ffffff', {rough: 0.6, coat: 0}));
			this.st.world.add(this.rope.mesh);
			// sticky goo blobs (shown during the sticky twist)
			this.goo = new T.Group();
			const gm = K.mat.toy('#8fdc2c', {rough: 0.15, coat: 1});
			[[0.6, 0.3, 0.55, 0.32], [-0.5, -0.1, 0.65, 0.26], [0.1, -0.6, 0.75, 0.24], [0.2, 0.75, 0.5, 0.2]].forEach(([x, y, z, s]) => this.goo.add(K.mesh(K.sphere(16), gm, {pos: [x, y, z], scale: s})));
			this.goo.visible = false;
			m.body.add(this.goo);
			this.warn = A.warnSprite();
			this.warn.visible = false;
			this.st.world.add(this.warn);
			this.puffT = 0;
			this.lean = new T.Quaternion();
			this._v = new T.Vector3();
			this._k = new T.Vector3();
			this._h = new T.Vector3();
			this.root.position.copy(this.pos);
		}

		get r() {
			return (0.2 + 0.5 * Math.pow(this.shown, 0.85)) * this.mul;
		}

		// it floats above the head on its string, so it never hides the holder's face
		holdY() {
			return 1.42 + this.r * 0.95;
		}

		reach() {
			return 0.28 + this.r * 0.75;
		}

		onStage(stage) {
			BP.Sound.sfx.creak(this.shown);
			this.kick(6);
			this.game.fx.burst('sparkle', this.pos, 5 + stage * 2, 0xffffff);
			if (this.holder && stage >= 3) this.holder.setExpr('shock', 0.4);
		}

		flashWhite() {
			const m = this.model.mat;
			m.emissive.set('#ffffff');
			m.emissiveIntensity = 1.2;
		}

		draw(dt, t) {
			const stage = this.stage;
			const r = this.r;
			const over = Math.max(0, this.shown - 0.78) / 0.22; // how deep into "extreme panic"
			const spin = this.model.spin;
			let jx = 0;
			let jy = 0;
			let jz = 0;
			if (this.state === 'fly') {
				// stretched a little along the throw, tumbling
				spin.rotation.set(Math.sin(this.spin) * 0.6, this.spin * 0.3, Math.cos(this.spin * 0.8) * 0.5);
				this.model.body.scale.set(r * (1 - this.sq * 0.5) * 0.92, r * (1 + this.sq) * 1.1, r * (1 - this.sq * 0.5) * 0.92);
			} else {
				const amp = [0, 0.01, 0.028, 0.055, 0.085][stage] + over * 0.04;
				const wob = Math.sin(t * (5 + stage * 3.2)) * amp;
				// stage 4: the rubber bulges unevenly, as if it cannot hold the air
				const bulge = over * Math.sin(t * 23) * 0.035;
				this.model.body.scale.set(r * (1 + this.sq + wob + bulge), r * (1 - this.sq - wob + bulge * 0.4), r * (1 + this.sq * 0.6 - wob * 0.5));
				// lean so the knot points at the hand (a balloon on a string), with a gentle sway
				if (this.holder) {
					const hand = this.holder.hand(this.holder.seat.dir.x >= 0 ? 1 : -1);
					this._v.copy(this.pos).sub(hand).normalize();
					this.lean.setFromUnitVectors(UP, this._v);
				} else {
					this.lean.identity();
				}
				spin.quaternion.slerp(this.lean, Math.min(1, dt * 6));
				spin.rotation.z += Math.sin(t * 2.4) * 0.002 * (1 + stage * 4);
				const shake = stage === 4 ? 0.01 + over * 0.035 : stage === 3 ? 0.004 : 0;
				// a tremble made of two waves: it shivers without flickering
				jx = (Math.sin(t * 61) + Math.sin(t * 37.7)) * shake * 0.55;
				jy = (Math.sin(t * 53 + 1) + Math.sin(t * 29.3)) * shake * 0.55;
				jz = Math.sin(t * 47) * shake * 0.4;
			}
			this.root.position.set(this.pos.x + jx, this.pos.y + jy, this.pos.z + jz);
			// stretched thin: the rubber goes pale and glows a little
			const strain = Math.max(0, Math.min(1, (this.shown - 0.42) / 0.5));
			const m = this.model.mat;
			if (this.state !== 'burst') {
				m.emissive.set('#ffffff');
				m.emissiveIntensity = 0.04 + strain * 0.32 + (stage === 4 ? Math.abs(Math.sin(t * 9)) * 0.12 : 0);
			}
			this.goo.visible = this.sticky > 0;
			// air rushing in: a puff of sound whenever it surges
			if (this.state === 'held' && this.rate > 0.1 && !this.game.round.quiet) {
				this.puffT -= dt;
				if (this.puffT <= 0) {
					this.puffT = 0.34;
					BP.Sound.sfx.inflate(this.shown);
					this.kick(2.5);
				}
			}
			// the warning sign
			const warn = stage === 4 && this.state !== 'burst' && !this.fake;
			this.warn.visible = warn;
			if (warn) {
				const pulse = 1 + Math.abs(Math.sin(t * 9)) * 0.25;
				this.warn.scale.setScalar(0.5 * pulse);
				this.warn.position.set(this.pos.x, this.pos.y + r * 1.25 + 0.38, this.pos.z);
			}
			this.string(t);
		}

		// the string: from the knot to a hand while held, a wiggly tail while flying
		string(t) {
			const knot = this.model.knot.getWorldPosition(this._k);
			const hand = this._h;
			if (this.state === 'held' && this.holder) {
				hand.copy(this.holder.hand(this.holder.seat.dir.x >= 0 ? 1 : -1));
			} else {
				hand.copy(knot).sub(this.root.position).normalize().multiplyScalar(0.45).add(knot);
				hand.x += Math.sin(t * 20) * 0.04;
				hand.y -= 0.12;
			}
			const mid = knot.clone().lerp(hand, 0.5);
			mid.y -= 0.08 + Math.sin(t * 3) * 0.02;
			mid.x += Math.sin(t * 3.3) * 0.03;
			this.rope.set([knot, mid, hand]);
			this.rope.mesh.visible = this.state !== 'burst';
		}

		remove() {
			const w = this.st.world;
			w.remove(this.root, this.rope.mesh, this.warn);
			this.model.mat.dispose();
			this.rope.geo.dispose();
		}
	}

	BP.Balloon = Balloon;
})();
