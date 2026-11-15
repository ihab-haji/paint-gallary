/* Balloon Panic: BombManager. The silly bomb: a round toy with a face that gets more and more worried.
   The fuse burns with sparks and smoke, the toy rocks, hops and rattles, it glows warmer as the pop gets close.
   The fuse length follows the same unpredictable story as the balloon (hot.js), so a different length is
   left every round when it goes: a quick flash is the only warning. Nothing here looks like a real explosive. */
(function () {
	'use strict';
	const BP = (window.BP = window.BP || {});
	const K = window.Kit3D;
	const T = window.THREE;
	const MOUTHS = ['', 'smile', 'o', 'panic', 'wail'];

	let SPARK = null;

	class Bomb extends BP.Hot {
		constructor(game, opts) {
			super(game, {...opts, kind: 'bomb'});
			this.tint = 0xb39bff;
			this.variant = 0;
			const m = (this.model = BP.Art.bomb());
			this.root = m.root;
			this.st.world.add(this.root);
			this.rope = new K.Rope(12, 0.03, K.mat.toy('#ffe9b0', {rough: 0.8, coat: 0}));
			this.st.world.add(this.rope.mesh);
			if (!SPARK) {
				SPARK = K.canvasTex(128, 128, (c) => {
					const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
					g.addColorStop(0, 'rgba(255,255,255,1)');
					g.addColorStop(0.25, 'rgba(255,240,150,1)');
					g.addColorStop(0.6, 'rgba(255,160,40,.45)');
					g.addColorStop(1, 'rgba(255,120,0,0)');
					c.fillStyle = g;
					c.fillRect(0, 0, 128, 128);
				});
			}
			this.spark = new T.Sprite(new T.SpriteMaterial({map: SPARK, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false}));
			this.spark.renderOrder = 22;
			this.st.world.add(this.spark);
			this.goo = new T.Group();
			const gm = K.mat.toy('#8fdc2c', {rough: 0.15, coat: 1});
			[[0.6, 0.3, 0.6, 0.3], [-0.55, -0.2, 0.62, 0.26], [0.1, -0.7, 0.62, 0.24]].forEach(([x, y, z, s]) => this.goo.add(K.mesh(K.sphere(16), gm, {pos: [x, y, z], scale: s})));
			this.goo.visible = false;
			m.spin.add(this.goo);
			this.sparkT = 0;
			this.lean = 0;
			this._a = new T.Vector3();
			this._b = new T.Vector3();
			this._c = new T.Vector3();
			this.root.position.copy(this.pos);
		}

		get r() {
			return 0.34 * this.mul * (1 + this.shown * 0.12);
		}

		// held out in both hands
		holdY() {
			return 0.66 + this.r * 0.75;
		}

		onStage(stage) {
			this.kick(6);
			if (this.holder && stage >= 3) this.holder.setExpr('shock', 0.4);
		}

		flashWhite() {
			const m = this.model.mat;
			m.emissive.set('#ffffff');
			m.emissiveIntensity = 1.4;
		}

		draw(dt, t) {
			const stage = this.stage;
			const s = this.r;
			const over = Math.max(0, this.shown - 0.78) / 0.22;
			const M = this.model;
			let jx = 0;
			let jy = 0;
			if (this.state === 'fly') {
				M.spin.rotation.set(this.spin * 0.9, this.spin * 0.2, Math.sin(this.spin) * 0.3);
				M.spin.scale.set(s * (1 - this.sq * 0.5), s * (1 + this.sq), s * (1 - this.sq * 0.5));
			} else {
				// it rocks, then hops, then rattles; always turned a little toward the camera so the face shows
				const rock = [0, 0.04, 0.09, 0.16, 0.24][stage];
				const yaw = this.holder ? Math.atan2(this.holder.seat.dir.x * 0.4, 1) : 0;
				M.spin.rotation.set(0, yaw, Math.sin(t * (4 + stage * 3)) * rock);
				M.spin.scale.set(s * (1 + this.sq), s * (1 - this.sq), s * (1 + this.sq));
				const shake = [0, 0, 0.003, 0.01, 0.02 + over * 0.025][stage];
				jx = (Math.sin(t * 61) + Math.sin(t * 37.7)) * shake * 0.55;
				jy = (Math.sin(t * 53 + 1) + Math.sin(t * 29.3)) * shake * 0.55 + Math.abs(Math.sin(t * (3 + stage * 2.5))) * stage * 0.012;
			}
			this.root.position.set(this.pos.x + jx, this.pos.y + jy, this.pos.z);
			if (this.state !== 'burst') {
				M.mat.emissive.set('#ff6a00');
				M.mat.emissiveIntensity = Math.max(0, (this.shown - 0.35) / 0.65) * (0.45 + Math.sin(t * 12) * 0.18);
			}
			this.goo.visible = this.sticky > 0;
			// the face
			const mk = MOUTHS[stage];
			if (M.mouthKind !== mk) {
				M.mouthKind = mk;
				M.mouthMat.map = BP.Art.mouthTexture(mk, 1, 1.9);
			}
			const wide = 1 + this.shown * 0.45;
			M.eyes.forEach((e) => {
				e.grp.scale.setScalar(wide);
				e.pg.scale.setScalar(stage >= 3 ? 0.6 : 1);
				e.pg.position.set(stage >= 3 ? Math.sin(t * 34) * 0.012 : Math.sin(t * 1.3) * 0.02, stage >= 3 ? Math.sin(t * 27 + 1) * 0.012 : 0, 0.07);
			});
			this.fuse(dt, t);
		}

		// the burning fuse: a curl of rope from the cap, shorter and shorter, with a spark at its tip
		fuse(dt, t) {
			if (this.state === 'burst') {
				this.spark.visible = false;
				this.rope.mesh.visible = false;

				return;
			}
			const M = this.model;
			const len = 0.18 + 0.75 * (1 - this.shown);
			// in the bomb's own space (radius 1), then out into the world
			const a = M.spin.localToWorld(this._a.set(0.5, 1.12, 0));
			const b = M.spin.localToWorld(this._b.set(0.5 + len * 0.45, 1.12 + len * 0.7, 0.05));
			const e = M.spin.localToWorld(this._c.set(0.5 + len * 0.95 + Math.sin(t * 5) * 0.04, 1.12 + len * 0.5, 0.1));
			this.rope.radius = 0.028 * this.mul;
			this.rope.set([a, b, e]);
			this.rope.mesh.visible = true;
			const flick = 0.8 + Math.random() * 0.5;
			this.spark.visible = true;
			this.spark.position.copy(e);
			this.spark.scale.setScalar(0.32 * flick * this.mul);
			this.spark.material.rotation = t * 7;
			if (this.state === 'held' || this.state === 'fly') {
				this.sparkT -= dt;
				if (this.sparkT <= 0) {
					this.sparkT = 0.045;
					this.game.fx.burst('spark', e, 2);
					if (Math.random() < 0.3) this.game.fx.burst('puff', {x: e.x, y: e.y + 0.05, z: e.z}, 1, '#d9d2ff');
					if (!this.game.round.quiet) BP.Sound.sfx.fuse();
				}
			}
		}

		remove() {
			this.st.world.remove(this.root, this.rope.mesh, this.spark);
			this.model.mat.dispose();
			this.model.mouthMat.dispose();
			this.rope.geo.dispose();
			this.spark.material.dispose();
		}
	}

	BP.Bomb = Bomb;
})();
