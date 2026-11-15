/* Water Blaster Arena: things to grab (PowerUpManager). Every few seconds something appears on a free spot,
   bouncing and spinning so little eyes find it; walk over it to take it.
     bottle   +55 water                       gold     full tank and a spray boost (rare)
     super    super soaker for 8 seconds       shield   bubble: no water gets through for 6 seconds
     reverse  everybody ELSE sprays backwards for 5 seconds (silly, never mean for long)
   At most 3 at once, so the arena never fills up. The refill rush event drops a handful of bottles.
   In 3D: a glossy water bottle, a golden tank, or a power badge floating inside a shimmering bubble. */
(function () {
	'use strict';
	const WB = (window.WB = window.WB || {});
	const K = window.Kit3D;
	const T = window.THREE;
	const KINDS = [['bottle', 5], ['super', 2], ['shield', 2], ['reverse', 1.2], ['gold', 0.7]];
	const ICON = {super: 'power-super', shield: 'power-shield', reverse: 'power-reverse'};
	const GRAB = 58;
	const TEX = {};
	const tex = (key) => {
		if (!TEX[key]) {
			TEX[key] = new T.CanvasTexture(WB.Art.iconCanvas(key, 4));
			TEX[key].colorSpace = T.SRGBColorSpace;
			TEX[key].userData.shared = true;
		}

		return TEX[key];
	};

	function model(kind) {
		const g = new T.Group();
		const M = K.mat;
		const ink = {ink: 0.012, inkColor: '#163552'};
		if (kind === 'bottle') {
			g.add(K.mesh(K.cylinder(0.14, 0.15, 0.38, 24), M.toy('#5cd0ff', {rough: 0.05, coat: 1, opacity: 0.85}), {pos: [0, 0.19, 0], ...ink}));
			g.add(K.mesh(K.cylinder(0.145, 0.155, 0.12, 24), M.toy('#ffffff', {rough: 0.4}), {pos: [0, 0.2, 0]}));
			g.add(K.mesh(K.cylinder(0.07, 0.13, 0.1, 18), M.toy('#5cd0ff', {rough: 0.05, coat: 1, opacity: 0.85}), {pos: [0, 0.43, 0]}));
			g.add(K.mesh(K.cylinder(0.075, 0.075, 0.07, 18), M.toy('#1f86d6'), {pos: [0, 0.5, 0], ...ink}));
			g.scale.setScalar(1.3);
		} else if (kind === 'gold') {
			g.add(K.mesh(K.cylinder(0.2, 0.2, 0.44, 28), M.toy('#ffd23f', {rough: 0.15, coat: 1, emissive: '#ffb400'}), {pos: [0, 0.24, 0], ...ink}));
			[0.08, 0.4].forEach((y) => g.add(K.mesh(K.torus(0.205, 0.03, 28), M.toy('#e8a800', {rough: 0.2}), {pos: [0, y, 0], rot: [Math.PI / 2, 0, 0]})));
			g.add(K.mesh(K.cylinder(0.07, 0.07, 0.1, 16), M.toy('#e8a800'), {pos: [0, 0.5, 0]}));
		} else {
			const bubble = K.mesh(K.sphere(32), M.toy('#bfefff', {rough: 0.05, coat: 1, opacity: 0.3}), {cast: false});
			bubble.scale.setScalar(0.36);
			bubble.position.y = 0.36;
			// see-through: it must not hide the badge inside it
			bubble.material = bubble.material.clone();
			bubble.material.depthWrite = false;
			bubble.material.userData.shared = false;
			g.add(bubble);
			const sp = new T.Sprite(new T.SpriteMaterial({map: tex(ICON[kind]), transparent: true, toneMapped: false}));
			sp.scale.set(0.5, 0.52, 1);
			sp.position.y = 0.36;
			sp.renderOrder = 6;
			g.add(sp);
		}
		g.traverse((m) => m.isMesh && !m.userData.ink && m.castShadow !== false && (m.castShadow = true));

		return g;
	}

	class Pickups {
		constructor(scene, L) {
			this.scene = scene;
			this.L = L;
			this.items = [];
			this.t = 6;
		}

		pickKind() {
			const total = KINDS.reduce((s, [, w]) => s + w, 0);
			let r = Math.random() * total;
			for (const [kind, w] of KINDS) {
				r -= w;
				if (r <= 0) return kind;
			}

			return 'bottle';
		}

		spawn(kind = this.pickKind(), at = null) {
			const p = at || this.L.randomFree(40);
			const s = this.scene;
			const g = model(kind);
			const shadow = K.blobShadow(0.7, 0.28);
			shadow.position.set(WB.wx(p.x), 0.013, WB.wz(p.y));
			g.position.set(WB.wx(p.x), 0, WB.wz(p.y));
			g.scale.multiplyScalar(0.01);
			s.stage.world.add(g, shadow);
			const full = kind === 'bottle' ? 1.3 : 1;
			s.stage.tweens.to(g.scale, {x: full, y: full, z: full}, {duration: 0.38, ease: 'backOut'});
			s.fx.burst(p.x, p.y, 'sparkle', 6, 0xffffff, 30);
			this.items.push({kind, x: p.x, y: p.y, g, shadow, life: kind === 'bottle' ? 16 : 12, ph: Math.random() * 6});
		}

		remove(it) {
			this.scene.stage.tweens.kill(it.g.scale);
			it.g.removeFromParent();
			it.shadow.removeFromParent();
			K.dispose(it.g);
			K.dispose(it.shadow);
			this.items.splice(this.items.indexOf(it), 1);
		}

		update(dt, t, fighters, live) {
			if (live) {
				this.t -= dt;
				if (this.t <= 0) {
					this.t = 7 + Math.random() * 4;
					if (this.items.length < 3) this.spawn();
				}
			}
			for (let i = this.items.length - 1; i >= 0; i--) {
				const it = this.items[i];
				it.life -= dt;
				const bob = Math.abs(Math.sin(t * 4 + it.ph)) * 0.14;
				it.g.position.y = 0.06 + bob;
				it.g.rotation.y = t * 1.6 + it.ph;
				it.g.visible = it.life < 2 ? Math.sin(t * 24) > -0.3 : true;
				it.shadow.scale.setScalar(1 - bob * 1.2);
				if (it.life <= 0) {
					this.remove(it);
					continue;
				}
				const f = fighters.find((o) => !o.out && Math.hypot(o.x - it.x, o.y - it.y) < GRAB);
				if (f) {
					this.take(f, it.kind, fighters);
					this.remove(it);
				}
			}
		}

		take(f, kind, fighters) {
			const s = this.scene;
			const fx = s.fx;
			fx.burst(f.x, f.y, 'sparkle', 10, 0xffffff, 90);
			if (kind === 'bottle') {
				f.tank = Math.min(100, f.tank + 55);
				WB.Sound.sfx.gulp();
				s.hud.pop(f, `+${s.num(55)}`, '#bff0ff');
			} else if (kind === 'gold') {
				f.tank = 100;
				f.boostT = 6;
				WB.Sound.sfx.golden();
				fx.burst(f.x, f.y, 'star', 16, 0xffd23f, 90);
				s.say('golden', true);
			} else if (kind === 'super') {
				f.superT = 8;
				f.tank = Math.max(f.tank, 60);
				WB.Sound.sfx.power();
				s.say('super', true);
			} else if (kind === 'shield') {
				f.shieldT = 6;
				WB.Sound.sfx.shieldPop();
				s.say('shield', true);
			} else if (kind === 'reverse') {
				WB.Sound.sfx.reverse();
				fighters.forEach((o) => {
					if (o !== f && !o.out && (!s.teams || o.team !== f.team)) {
						o.reverseT = 5;
						s.fx.burst(o.x, o.y, 'sparkle', 6, 0x9b6bff, 180);
					}
				});
				s.say('reverse', true);
			}
			f.setExpr('happy', 0.9);
		}

		clear() {
			while (this.items.length) this.remove(this.items[0]);
		}
	}

	WB.Pickups = Pickups;
})();
