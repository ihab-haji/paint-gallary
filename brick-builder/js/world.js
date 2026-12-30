/* Brick Builder: My World. A big green plate where everything the child has built stands as a toy. Models not built yet wait as
   white ghosts (tap one to go and build it). Drag a toy to move it (it is kept for next time), tap it to play with it.
   Dragging the plate turns the world; two fingers or the wheel zoom. */
(function () {
	'use strict';
	const BB = window.BB;
	const K = window.Kit3D;
	const T = window.THREE;
	const S = BB.Sound;
	const clamp = K.clamp;
	const W = 30;
	const D = 18;
	const SCALE = 0.5;

	// not built yet: a plain white cast of the model, waiting for its colours
	const CAST = new T.MeshStandardMaterial({color: '#f3efe6', roughness: 0.85});
	CAST.userData.shared = true;

	BB.World = class {
		// have: Set of model ids built at least once; creations: [{id, list}] kept free builds; saved: {id: {x, z}}
		constructor(stage, fx, {have, creations = [], saved = {}, onEvent = () => {}}) {
			this.stage = stage;
			this.fx = fx;
			this.onEvent = onEvent;
			this.saved = saved;
			this.yaw = -0.25;
			this.fresh = 30; // shadows are drawn for the first half second (the companion's picture arrives a moment late), then only on change
			this.zoom = 1;
			this.fingers = new Map();
			const root = (this.root = new T.Group());
			root.add(BB.baseplate(W, D, 'green'));
			stage.world.add(root);
			this.items = [];
			const things = [
				...BB.MODELS.map((m) => ({id: m.id, model: m, parts: m.parts, have: have.has(m.id), turn: m.yaw + 0.5})),
				...creations.map((c) => ({id: c.id, creation: c, parts: c.list, have: true, turn: -0.3}))
			];
			things.forEach((th, i) => {
				const g = BB.buildModel({parts: th.parts}, {plate: false});
				if (!th.have) g.traverse((n) => n.isMesh && !n.userData.ink && (n.material = CAST));
				const holder = new T.Group();
				// centre the build on its holder so it turns and hops on the spot
				const box = new T.Box3().setFromObject(g);
				g.position.set(-(box.min.x + box.max.x) / 2, 0, -(box.min.z + box.max.z) / 2);
				holder.add(g);
				holder.scale.setScalar(SCALE);
				const at = saved[th.id] || {x: -12.5 + (i % 6) * 5, z: -5.5 + (Math.floor(i / 6) % 3) * 5.5};
				holder.position.set(at.x, BB.BASE_H, at.z);
				holder.rotation.y = th.turn;
				holder.userData = {...th, r: Math.max(box.max.x - box.min.x, box.max.z - box.min.z) * SCALE * 0.5, h: (box.max.y - box.min.y) * SCALE};
				root.add(holder);
				this.items.push(holder);
			});
			if (BB.Buddy) {
				this.friend = BB.Buddy.standee();
				const at = saved.friend || {x: 0, z: 7};
				this.friend.position.set(at.x, BB.BASE_H, at.z);
				this.friend.userData = {id: 'friend', have: true, r: 1.2, h: 3.4};
				root.add(this.friend);
				this.items.push(this.friend);
			}
			const portrait = stage.h > stage.w;
			const dir = new T.Vector3(0, portrait ? 1.5 : 1.1, 1);
			const pts = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => new T.Vector3((a * W) / 2, 0, (b * D) / 2));
			this.dist = stage.fit([...pts, new T.Vector3(0, 6, 0)], {dir, margin: 0.09, center: true, fov: 34});
			this.look = stage.camLook.clone();
			this.dir = dir.normalize();
			stage.setShadowBox(22);
			stage.pointer = {down: (p) => this.down(p), move: (p) => this.move(p), up: (p) => this.up(p)};
			this.onWheel = (e) => {
				e.preventDefault();
				this.zoom = clamp(this.zoom * Math.exp(-e.deltaY * 0.0015), 0.8, 2.4);
			};
			stage.renderer.domElement.addEventListener('wheel', this.onWheel, {passive: false});
		}

		// the toy nearest the finger (by where it shows on screen: ghosts and figures have no solid shape to hit)
		pick(p) {
			let best = null;
			let bestD = Infinity;
			const c = new T.Vector3();
			this.items.forEach((it) => {
				it.getWorldPosition(c);
				c.y += it.userData.h * 0.5;
				const q = this.stage.project(c);
				const reach = Math.max(54, this.stage.pxPerUnit(c) * (it.userData.r + 0.4));
				const d = Math.hypot(q.x - p.x, q.y - p.y);
				if (d < reach && d < bestD) {
					bestD = d;
					best = it;
				}
			});

			return best;
		}

		onPlate(p) {
			const g = this.stage.ground(p.x, p.y, BB.BASE_H);

			return g ? this.root.worldToLocal(g) : null;
		}

		down(p) {
			this.fingers.set(p.id, p);
			if (this.fingers.size === 2) {
				const [a, b] = [...this.fingers.values()];
				this.grab = this.orbit = null;
				this.pinch = {d: Math.hypot(a.x - b.x, a.y - b.y) || 1, zoom: this.zoom};

				return;
			}
			const it = this.pick(p);
			if (it) this.grab = {id: p.id, it, x: p.x, y: p.y, moved: false};
			else this.orbit = {id: p.id, x: p.x, yaw: this.yaw};
		}

		move(p) {
			if (this.pinch && this.fingers.size === 2) {
				const [a, b] = [...this.fingers.values()];
				this.zoom = clamp((this.pinch.zoom * Math.hypot(a.x - b.x, a.y - b.y)) / this.pinch.d, 0.8, 2.4);

				return;
			}
			const g = this.grab;
			if (g && p.id === g.id) {
				if (!g.moved && Math.hypot(p.x - g.x, p.y - g.y) > 12) {
					g.moved = true;
					S.sfx.pick();
				}
				if (!g.moved) return;
				const at = this.onPlate(p);
				if (!at) return;
				g.it.position.x = clamp(at.x, -W / 2 + 1.5, W / 2 - 1.5);
				g.it.position.z = clamp(at.z, -D / 2 + 1.5, D / 2 - 1.5);
				g.it.position.y = BB.BASE_H + 0.7;
			}
			if (this.orbit && p.id === this.orbit.id) this.yaw = this.orbit.yaw + (p.x - this.orbit.x) * 0.008;
		}

		up(p) {
			this.fingers.delete(p.id);
			if (this.pinch) {
				if (this.fingers.size < 2) this.pinch = null;

				return;
			}
			const g = this.grab;
			this.orbit = null;
			if (!g || p.id !== g.id) return;
			this.grab = null;
			const it = g.it;
			const u = it.userData;
			const tw = this.stage.tweens;
			if (g.moved) {
				// set it down on whole studs, and remember where
				it.position.x = Math.round(it.position.x);
				it.position.z = Math.round(it.position.z);
				tw.to(it.position, {y: BB.BASE_H}, {duration: 0.3, ease: 'bounceOut'});
				S.sfx.snap(0.7);
				this.saved[u.id] = {x: it.position.x, z: it.position.z};
				this.onEvent({type: 'moved', saved: this.saved});

				return;
			}
			tw.to(it.position, {y: {from: BB.BASE_H + 1.2, to: BB.BASE_H}}, {duration: 0.45, ease: 'bounceOut'});
			S.sfx.pick();
			if (u.id === 'friend') return void this.onEvent({type: 'friend'});
			this.stage.later(0.3, () => this.onEvent({type: u.have ? 'play' : 'build', model: u.model, creation: u.creation}));
		}

		update(dt, t) {
			const s = this.stage;
			this.root.rotation.y = this.yaw;
			s.zoom += (this.zoom - s.zoom) * (1 - Math.exp(-dt * 10));
			s.camLook.copy(this.look);
			s.camBase.copy(this.look).addScaledVector(this.dir, this.dist);
			if (this.friend && !this.grab) this.friend.rotation.z = Math.sin(t * 2) * 0.04;
			// the world mostly stands still, so its shadows are drawn again only after something moved or turned: half the drawing
			const sm = s.renderer.shadowMap;
			if (this.grab || this.yaw !== this.shadowYaw) this.fresh = 3;
			this.shadowYaw = this.yaw;
			sm.autoUpdate = false;
			if (this.fresh-- > 0) sm.needsUpdate = true;
		}

		dispose() {
			this.stage.renderer.shadowMap.autoUpdate = true;
			this.stage.pointer = null;
			this.stage.renderer.domElement.removeEventListener('wheel', this.onWheel);
		}
	};
})();
