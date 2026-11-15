/* Brick Builder: building. One class for both ways to play:
     mode 'model': a ghost shows where the next part goes (tinted in its colour, with a bouncing arrow); the tray holds that part
                   and two look-alikes. Drag the right one onto the baseplate (anywhere near is fine) and it clicks in.
     mode 'free':  a big baseplate and a tray of bricks that never runs out. Drag a brick: a ghost shows where it will land
                   (on the plate or on top of other bricks). Tap a brick to change its colour, tap with a second finger
                   (or the Turn button) to turn the one you hold. Drag a brick off the plate to put it away.
   Dragging empty space spins the baseplate. Every drop is forgiving: nothing is ever lost by a wrong move. */
(function () {
	'use strict';
	const BB = window.BB;
	const K = window.Kit3D;
	const T = window.THREE;
	const S = BB.Sound;
	const rand = (a, b) => a + Math.random() * (b - a);
	const pickOf = (list) => list[Math.floor(Math.random() * list.length)];
	const TAP_PX = 10;

	const FREE_SHAPES = [
		{k: 'b', w: 2, d: 4, h: 3},
		{k: 'b', w: 2, d: 2, h: 3},
		{k: 'b', w: 1, d: 4, h: 3},
		{k: 'b', w: 1, d: 2, h: 3},
		{k: 's', w: 2},
		{k: 'r', h: 3},
		{k: 'b', w: 2, d: 4, h: 1}
	];
	const FREE_START = ['red', 'yellow', 'blue', 'lime', 'orange', 'magenta', 'azure'];

	// the see-through "put it here" look: the part's own colour, faint, with bright edges
	const GHOSTS = new Map();

	function ghostMat(color) {
		if (!GHOSTS.has(color)) {
			const hex = BB.COLORS[color] || color;
			const m = new T.MeshBasicMaterial({color: new T.Color(hex).lerp(new T.Color('#ffffff'), 0.25), transparent: true, opacity: 0.4, depthWrite: false, toneMapped: false});
			GHOSTS.set(color, m);
		}

		return GHOSTS.get(color);
	}
	const EDGE = new T.LineBasicMaterial({color: '#ffffff', transparent: true, opacity: 0.95, toneMapped: false});

	function ghostify(group, color) {
		const m = ghostMat(color);
		group.traverse((o) => {
			if (!o.isMesh) return;
			o.material = m;
			o.castShadow = false;
			o.receiveShadow = false;
			o.renderOrder = 5;
			const key = `edges:${o.geometry.uuid}`;
			let eg = GHOSTS.get(key);
			if (!eg) {
				eg = new T.EdgesGeometry(o.geometry, 35);
				eg.userData.shared = true;
				GHOSTS.set(key, eg);
			}
			const lines = new T.LineSegments(eg, EDGE);
			lines.renderOrder = 6;
			lines.raycast = () => {};
			o.add(lines);
		});

		return group;
	}

	BB.Play = class {
		constructor(stage, fx, {mode = 'model', model = null, lang = 'en', saved = null, onEvent = () => {}} = {}) {
			this.stage = stage;
			this.fx = fx;
			this.mode = mode;
			this.model = model;
			this.onEvent = onEvent;
			this.lang = lang;
			this.N = mode === 'free' ? 14 : 10;
			this.top = BB.BASE_H;
			this.yaw = model ? model.yaw : -0.35;
			this.spin = 0;
			this.held = null;
			this.orbit = null;
			this.step = 0;
			this.placed = [];
			this.done = false;
			this.idle = 0;
			this.trayTurn = 0;
			this.alive = null;
			this.t = 0;

			// the baseplate and everything built on it turn together
			const base = (this.base = new T.Group());
			base.add(BB.baseplate(this.N, this.N, mode === 'free' ? 'green' : 'green'));
			this.built = new T.Group();
			base.add(this.built);
			stage.world.add(base);

			// the tray in front (it never turns)
			this.trayZ = this.N / 2 + (mode === 'free' ? 3.6 : 3);
			this.slots = [];
			this.trayGroup = new T.Group();
			stage.world.add(this.trayGroup);
			this.buildTrayMat(mode === 'free' ? FREE_SHAPES.length : 3);

			// loose bricks lying around the table
			const decor = new T.Group();
			stage.world.add(decor);
			BB.table.scatter(decor, this.N * 0.75 + 2, this.N * 0.65 + 2, mode === 'free' ? 14 : 18, [{x: 0, z: this.trayZ + 2, w: this.trayHalf + 2.5, d: 6}]);

			this.frame();
			if (mode === 'model') {
				this.arrow = this.makeArrow();
				base.add(this.arrow);
				this.nextStep(true);
			} else {
				this.heights = new Float32Array(this.N * this.N);
				FREE_SHAPES.forEach((s, i) => this.fillSlot(i, {...s, c: FREE_START[i]}, 0.2 + i * 0.06));
				(saved || []).forEach((p) => this.addPlaced(p, false));
			}
			stage.pointer = {down: (p) => this.down(p), move: (p) => this.move(p), up: (p) => this.up(p)};
		}

		/* ---------- camera ---------- */
		frame() {
			const n = this.N / 2;
			const h = this.model ? Math.max(...this.model.parts.map((p) => BB.place(p, this.top).y + BB.height(p))) : 4;
			const pts = [
				new T.Vector3(-n, 0, -n), new T.Vector3(n, 0, -n), new T.Vector3(-n, 0, n), new T.Vector3(n, 0, n),
				new T.Vector3(0, h + 2.5, 0),
				new T.Vector3(-this.trayHalf, 0, this.trayZ + this.trayD / 2), new T.Vector3(this.trayHalf, 0, this.trayZ + this.trayD / 2)
			];
			const portrait = this.stage.h > this.stage.w;
			this.stage.fit(pts, {dir: new T.Vector3(0, portrait ? 1.4 : 1.2, 1.15), margin: portrait ? 0.05 : 0.1, center: true, fov: 34});
			this.stage.setShadowBox(this.N + 6, new T.Vector3(0, 0, 2));
		}

		/* ---------- the tray ---------- */
		buildTrayMat(n) {
			const gapX = this.mode === 'free' ? 3.1 : 5;
			this.trayHalf = ((n - 1) * gapX) / 2 + 1.8;
			this.trayD = this.mode === 'free' ? 5.2 : 4;
			const mat = new T.Mesh(K.rbox(this.trayHalf * 2, 0.36, this.trayD, 0.17), K.mat.toy('#e9f4fb', {rough: 0.35, coat: 0.6}));
			mat.position.set(0, -0.12, this.trayZ);
			mat.receiveShadow = true;
			this.trayGroup.add(mat);
			const lip = new T.Mesh(K.rbox(this.trayHalf * 2 + 0.3, 0.2, this.trayD + 0.3, 0.1), K.mat.toy('#bfe0f5', {rough: 0.4}));
			lip.position.set(0, -0.24, this.trayZ);
			this.trayGroup.add(lip);
			for (let i = 0; i < n; i++) this.slots.push({x: -((n - 1) * gapX) / 2 + i * gapX, z: this.trayZ, brick: null});
		}

		fillSlot(i, part, delay = 0) {
			const s = this.slots[i];
			const p = {...part, rot: this.mode === 'free' ? this.trayTurn : part.rot || 0, side: 1};
			if (this.mode === 'model' && p.k === 's') p.rot = part.rot || 0;
			const b = BB.brick(p);
			b.userData.slot = i;
			b.userData.part = p;
			b.position.set(s.x, 0.05, s.z);
			b.scale.setScalar(0.001);
			this.trayGroup.add(b);
			s.brick = b;
			this.stage.later(delay, () => {
				if (s.brick !== b) return;
				this.stage.tweens.to(b.scale, {x: 1, y: 1, z: 1}, {duration: 0.45, ease: 'backOut'});
				S.sfx.tap();
			});

			return b;
		}

		clearTray(fly = true) {
			this.slots.forEach((s) => {
				const b = s.brick;
				s.brick = null;
				if (!b) return;
				if (!fly) return void this.trayGroup.remove(b);
				this.stage.tweens.to(b.scale, {x: 0.001, y: 0.001, z: 0.001}, {duration: 0.25, ease: 'backIn'});
				this.stage.later(0.3, () => this.trayGroup.remove(b));
			});
		}

		/* ---------- model mode: steps ---------- */
		makeArrow() {
			const g = new T.Group();
			const m = K.mat.toy('#ffd23f', {rough: 0.3, coat: 0.7});
			const head = new T.Mesh(K.cone(0.55, 0.75, 24), m);
			head.rotation.x = Math.PI;
			const stem = new T.Mesh(K.cylinder(0.2, 0.2, 0.7, 16), m);
			stem.position.y = 0.7;
			[head, stem].forEach((x) => {
				x.castShadow = true;
				K.outline(x, 0.04);
			});
			g.add(head, stem);

			return g;
		}

		nextStep(first = false) {
			const parts = this.model.parts;
			if (this.step >= parts.length) return this.finish();
			const p = parts[this.step];
			// the ghost
			if (this.ghost) this.base.remove(this.ghost);
			const ghost = ghostify(BB.brick(p), p.c);
			const at = BB.place(p, this.top);
			ghost.position.set(at.x, at.y, at.z);
			ghost.scale.setScalar(0.001);
			this.base.add(ghost);
			this.ghost = ghost;
			this.slotAt = at;
			this.stage.tweens.to(ghost.scale, {x: 1, y: 1, z: 1}, {duration: 0.4, ease: 'backOut', delay: first ? 0.5 : 0.15});
			this.arrowY = at.y + BB.height(p) + 0.9;
			this.arrow.position.set(at.x, this.arrowY, at.z);
			this.arrow.visible = true;
			// the tray: the right part and two look-alikes, in a random order
			this.clearTray(!first);
			const options = [p, ...BB.decoys(p, 2)].sort(() => Math.random() - 0.5);
			this.wrongs = 0;
			this.stage.later(first ? 0.6 : 0.3, () => options.forEach((o, i) => this.fillSlot(i, o, i * 0.08)));
			this.idle = 0;
			this.onEvent({type: 'step', step: this.step, total: parts.length, part: p});
			if (this.step === parts.length - 1 && parts.length > 2) this.stage.later(0.7, () => S.say('last'));
		}

		isRight(part) {
			const p = this.model.parts[this.step];
			if (part.k !== p.k || part.c !== p.c) return false;
			if (p.k === 'wheel' || p.k === 'cone' || p.k === 'r') return part.k !== 'r' || (part.h || 3) === (p.h || 3);
			if (p.k === 's') return (part.w || 2) === (p.w || 2);

			return (part.w || 1) === (p.w || 1) && (part.d || 1) === (p.d || 1) && (part.h || 3) === (p.h || 3);
		}

		/* ---------- pointers ---------- */
		hitBrick(p, list) {
			const s = this.stage;
			const rc = this._rc || (this._rc = new T.Raycaster());
			rc.setFromCamera(new T.Vector2((p.x / s.w) * 2 - 1, -(p.y / s.h) * 2 + 1), s.camera);
			const hits = rc.intersectObjects(list, true);
			if (hits.length) {
				let o = hits[0].object;
				while (o && !list.includes(o)) o = o.parent;
				if (o) return o;
			}
			// forgiving: the nearest one to the finger (little fingers miss)
			let best = null;
			let bestD = Math.max(70, Math.min(s.w, s.h) * 0.09);
			list.forEach((b) => {
				const c = new T.Vector3();
				b.getWorldPosition(c);
				c.y += 0.5;
				const q = s.project(c);
				const d = Math.hypot(q.x - p.x, q.y - p.y);
				if (d < bestD) {
					bestD = d;
					best = b;
				}
			});

			return best;
		}

		down(p) {
			if (this.done && this.mode === 'model') return;
			// a second finger while holding a brick: turn it
			if (this.held && p.id !== this.held.id) {
				if (this.mode === 'free') this.turnHeld();

				return;
			}
			if (this.held) return;
			const tray = this.slots.map((s) => s.brick).filter(Boolean);
			const hit = this.hitBrick(p, tray);
			if (hit) {
				this.pending = {id: p.id, brick: hit, x: p.x, y: p.y, from: 'tray', t: performance.now()};

				return;
			}
			if (this.mode === 'free') {
				const placed = this.placed.map((q) => q.node);
				const ph = placed.length ? this.hitBrickStrict(p, placed) : null;
				if (ph) {
					this.pending = {id: p.id, brick: ph, x: p.x, y: p.y, from: 'plate', t: performance.now()};

					return;
				}
			}
			this.orbit = {id: p.id, x: p.x, yaw: this.yaw, lastX: p.x, lastT: performance.now(), v: 0};
		}

		// placed bricks need a real hit (no "nearest" guess: that would grab the wrong one)
		hitBrickStrict(p, list) {
			const s = this.stage;
			const rc = this._rc || (this._rc = new T.Raycaster());
			rc.setFromCamera(new T.Vector2((p.x / s.w) * 2 - 1, -(p.y / s.h) * 2 + 1), s.camera);
			const hits = rc.intersectObjects(list, true);
			if (!hits.length) return null;
			let o = hits[0].object;
			while (o && !list.includes(o)) o = o.parent;

			return o || null;
		}

		move(p) {
			if (this.pending && p.id === this.pending.id) {
				if (Math.hypot(p.x - this.pending.x, p.y - this.pending.y) > TAP_PX) this.grab(this.pending, p);
				else return;
			}
			if (this.held && p.id === this.held.id) {
				this.held.px = p.x;
				this.held.py = p.y;
				this.idle = 0;

				return;
			}
			if (this.orbit && p.id === this.orbit.id) {
				const now = performance.now();
				const dx = p.x - this.orbit.x;
				this.yaw = this.orbit.yaw + dx * 0.009;
				this.orbit.v = ((p.x - this.orbit.lastX) * 0.009) / Math.max(0.008, (now - this.orbit.lastT) / 1000);
				this.orbit.lastX = p.x;
				this.orbit.lastT = now;
			}
		}

		up(p) {
			if (this.pending && p.id === this.pending.id) {
				const pd = this.pending;
				this.pending = null;
				this.tap(pd);

				return;
			}
			if (this.held && p.id === this.held.id) {
				this.drop();

				return;
			}
			if (this.orbit && p.id === this.orbit.id) {
				this.spin = Math.max(-6, Math.min(6, this.orbit.v));
				this.orbit = null;
			}
		}

		// a tap (no drag)
		tap(pd) {
			const b = pd.brick;
			if (this.mode === 'model') {
				// tapping the right brick flies it in (the youngest can build by tapping); a wrong one just wiggles
				if (this.isRight(b.userData.part)) {
					this.grab(pd, {x: pd.x, y: pd.y});
					this.snapHeld();
				} else {
					this.wiggle(b);
					S.sfx.tap();
				}

				return;
			}
			// free build: a tap changes the colour
			this.recolor(b, pd.from);
		}

		recolor(b, from) {
			const old = b.userData.part;
			const list = BB.FUN.filter((c) => c !== old.c);
			const part = {...old, c: pickOf(list)};
			if (from === 'tray') {
				const i = b.userData.slot;
				this.trayGroup.remove(b);
				const nb = this.fillSlot(i, part);
				nb.scale.setScalar(0.6);
			} else {
				const rec = this.placed.find((q) => q.node === b);
				if (!rec) return;
				rec.p.c = part.c;
				b.traverse((o) => {
					if (o.isMesh) o.material = BB.plastic(part.c);
				});
				b.userData.part = rec.p;
				this.stage.tweens.to(b.scale, {x: {from: 1.12, to: 1}, y: {from: 0.86, to: 1}, z: {from: 1.12, to: 1}}, {duration: 0.4, ease: 'elasticOut'});
				this.save();
			}
			S.sfx.pop();
			const c = new T.Vector3();
			b.getWorldPosition(c);
			this.fx.parts.emit(c.x, c.y + 1, c.z, 10, {shape: 'sparkle', color: [BB.COLORS[part.c], '#ffffff'], speed: [1.5, 3], up: 1.5, gravity: 4, life: [0.35, 0.6], size: [0.45, 0]});
		}

		wiggle(b) {
			const r = b.rotation.y;
			this.stage.tweens.to(b.rotation, {y: {from: r - 0.35, to: r}}, {duration: 0.5, ease: 'elasticOut'});
		}

		grab(pd, p) {
			const b = pd.brick;
			this.pending = null;
			if (pd.from === 'tray') {
				const i = b.userData.slot;
				this.slots[i].brick = null;
				if (this.mode === 'free') this.stage.later(0.35, () => !this.slots[i].brick && this.fillSlot(i, {...b.userData.part, c: pickOf(BB.FUN)}));
			} else {
				// lifting a brick off the plate: only when nothing sits on it
				const rec = this.placed.find((q) => q.node === b);
				if (!rec || this.covered(rec)) {
					this.wiggle(b);
					S.sfx.tap();

					return;
				}
				this.placed = this.placed.filter((q) => q !== rec);
				this.rebuildHeights();
				this.save();
			}
			this.stage.world.attach(b);
			this.stage.tweens.kill(b.scale);
			this.stage.tweens.kill(b.position);
			b.scale.setScalar(1);
			this.held = {id: pd.id, brick: b, part: {...b.userData.part}, from: pd.from, px: p.x, py: p.y, vx: 0, tilt: 0};
			this.stage.tweens.to(b.scale, {x: 1.12, y: 1.12, z: 1.12}, {duration: 0.2, ease: 'backOut'});
			S.sfx.pick();
			this.idle = 0;
			this.hideHint();
		}

		turnHeld() {
			const h = this.held;
			if (!h || h.part.k === 'r') return;
			h.part.rot = ((h.part.rot || 0) + 1) % 4;
			const mesh = h.brick.userData.mesh;
			if (mesh) this.stage.tweens.to(mesh.rotation, {y: -h.part.rot * (Math.PI / 2)}, {duration: 0.25, ease: 'backOut'});
			h.brick.userData.part = h.part;
			if (this.preview) {
				this.base.remove(this.preview);
				this.preview = null;
			}
			S.sfx.swish();
		}

		// the Turn button: the held brick, or else every brick in the tray
		turn() {
			if (this.held) return this.turnHeld();
			this.trayTurn = (this.trayTurn + 1) % 4;
			this.slots.forEach((s) => {
				const b = s.brick;
				if (!b || b.userData.part.k === 'r') return;
				b.userData.part = {...b.userData.part, rot: this.trayTurn};
				if (b.userData.mesh) this.stage.tweens.to(b.userData.mesh.rotation, {y: -this.trayTurn * (Math.PI / 2)}, {duration: 0.3, ease: 'backOut'});
			});
			S.sfx.swish();
		}

		/* ---------- dropping ---------- */
		// the point on the baseplate under the finger, in the plate's own space
		plateAt(px, py) {
			const g = this.stage.ground(px, py, this.top);
			if (!g) return null;

			return this.base.worldToLocal(g);
		}

		drop() {
			const h = this.held;
			if (this.mode === 'model') {
				const right = this.isRight(h.part);
				const near = this.nearSlot(h.px, h.py);
				if (right && near) return this.snapHeld();
				if (!right && near) {
					// the wrong brick: back to the tray, and the right one hops to say "me!"
					this.wrongs++;
					S.sfx.boing();
					if (this.wrongs === 1 || this.wrongs % 3 === 0) S.say('wrong');
					this.returnHeld();
					this.stage.later(0.4, () => this.hint(true));

					return;
				}
				this.returnHeld();

				return;
			}
			// free build
			const spot = this.freeSpot(h.part, h.px, h.py);
			if (spot) return this.snapHeld(spot);
			this.poof(h.brick);
			this.held = null;
			this.removePreview();
		}

		nearSlot(px, py) {
			const s = this.stage;
			const c = new T.Vector3(this.slotAt.x, this.slotAt.y + 0.5, this.slotAt.z);
			this.base.localToWorld(c);
			const q = s.project(c);
			if (Math.hypot(q.x - px, q.y - py) < Math.max(130, Math.min(s.w, s.h) * 0.2)) return true;
			const at = this.plateAt(px, py);

			return !!at && Math.abs(at.x) < this.N / 2 + 0.5 && Math.abs(at.z) < this.N / 2 + 0.5;
		}

		returnHeld() {
			const h = this.held;
			this.held = null;
			const b = h.brick;
			const i = this.slots.findIndex((s) => !s.brick);
			if (i < 0 || this.done) {
				this.poof(b);

				return;
			}
			const s = this.slots[i];
			s.brick = b;
			b.userData.slot = i;
			this.trayGroup.attach(b);
			const tw = this.stage.tweens;
			tw.to(b.position, {x: s.x, y: 0.05, z: s.z}, {duration: 0.45, ease: 'backOut'});
			tw.to(b.rotation, {x: 0, y: 0, z: 0}, {duration: 0.4, ease: 'cubicOut'});
			tw.to(b.scale, {x: 1, y: 1, z: 1}, {duration: 0.3, ease: 'cubicOut'});
		}

		// the brick clicks into its place (model: the ghost's spot; free: the spot found under the finger)
		snapHeld(spot = null) {
			const h = this.held;
			this.held = null;
			const b = h.brick;
			const p = spot ? spot.part : this.model.parts[this.step];
			const at = spot ? spot.at : this.slotAt;
			this.removePreview();
			this.built.attach(b);
			const tw = this.stage.tweens;
			tw.kill(b.position);
			tw.kill(b.rotation);
			// the part takes its final shape (model parts may be turned)
			if (b.userData.mesh) b.userData.mesh.rotation.y = -(p.rot || 0) * (Math.PI / 2);
			if (p.k === 'wheel' && b.userData.spin) b.userData.spin.rotation.y = (p.side || 1) > 0 ? -Math.PI / 2 : Math.PI / 2;
			b.userData.part = p;
			if (this.mode === 'model') {
				this.arrow.visible = false;
				const g = this.ghost;
				this.ghost = null;
				this.stage.later(0.05, () => this.base.remove(g));
			}
			const hover = at.y + 0.9;
			const fly = Math.min(0.32, 0.12 + b.position.distanceTo(new T.Vector3(at.x, hover, at.z)) * 0.02);
			tw.to(b.position, {x: at.x, y: hover, z: at.z}, {duration: fly, ease: 'cubicOut'});
			tw.to(b.rotation, {x: 0, y: 0, z: 0}, {duration: fly, ease: 'cubicOut'});
			tw.to(b.scale, {x: 1, y: 1, z: 1}, {duration: fly, ease: 'cubicOut'});
			S.sfx.whoosh();
			this.stage.later(fly, () => {
				tw.to(b.position, {y: at.y}, {duration: 0.1, ease: 'quadIn'});
				this.stage.later(0.1, () => this.clicked(b, p, at));
			});
			if (this.mode === 'free') {
				const rec = {p, node: b};
				this.placed.push(rec);
				this.rebuildHeights();
				this.save();
			}
		}

		clicked(b, p, at) {
			S.sfx.snap();
			const tw = this.stage.tweens;
			tw.to(b.scale, {x: {from: 1.08, to: 1}, y: {from: 0.84, to: 1}, z: {from: 1.08, to: 1}}, {duration: 0.45, ease: 'elasticOut'});
			// the whole build gives a little nod
			tw.to(this.built.position, {y: {from: -0.06, to: 0}}, {duration: 0.3, ease: 'backOut'});
			this.stage.shake(0.05, 0.12);
			const c = new T.Vector3(at.x, at.y, at.z);
			this.base.localToWorld(c);
			const f = BB.foot(p);
			this.fx.parts.emit(c.x, c.y + 0.05, c.z, 14, {shape: 'puff', color: ['#ffffff', '#fff6d8'], speed: [1.6, 3], dir: new T.Vector3(0, 0.15, 0), spread: 1, gravity: 0, drag: 5, life: [0.3, 0.5], size: [0.5, 0.9], alpha: [0.85, 0], box: Math.max(f.w, f.d) * 0.4});
			this.fx.parts.emit(c.x, c.y + BB.height(p), c.z, 8, {shape: 'sparkle', color: ['#ffffff', '#fff3a0'], speed: [1.5, 3.5], up: 2, gravity: 5, life: [0.35, 0.6], size: [0.5, 0]});
			if (this.mode !== 'model') return;
			this.step++;
			const total = this.model.parts.length;
			if (this.step < total) {
				if (this.step % 2 === 0 && this.step < total - 1) S.say(pickOf(['great', 'super', 'nice']));
				this.stage.later(0.25, () => this.nextStep());
			} else {
				this.stage.later(0.25, () => this.finish());
			}
		}

		poof(b) {
			const c = new T.Vector3();
			b.getWorldPosition(c);
			this.fx.parts.emit(c.x, c.y + 0.4, c.z, 16, {shape: 'puff', color: ['#ffffff', '#eaf6ff'], speed: [1, 2.6], gravity: -0.5, drag: 3, life: [0.35, 0.6], size: [0.6, 1.2], alpha: [0.9, 0]});
			S.sfx.pop();
			this.stage.tweens.to(b.scale, {x: 0.001, y: 0.001, z: 0.001}, {duration: 0.22, ease: 'backIn'});
			this.stage.later(0.25, () => b.parent && b.parent.remove(b));
		}

		/* ---------- free build: where a brick can go ---------- */
		cells(p, x, z) {
			const f = BB.foot(p);
			const out = [];
			for (let i = 0; i < f.w; i++) for (let j = 0; j < f.d; j++) out.push([x + i + this.N / 2, z + j + this.N / 2]);

			return out;
		}

		freeSpot(part, px, py) {
			const at = this.plateAt(px, py - Math.min(70, this.stage.h * 0.07));
			if (!at) return null;
			const f = BB.foot(part);
			const n = this.N / 2;
			if (Math.abs(at.x) > n + 1.5 || Math.abs(at.z) > n + 1.5) return null;
			const x = Math.max(-n, Math.min(n - f.w, Math.round(at.x - f.w / 2)));
			const z = Math.max(-n, Math.min(n - f.d, Math.round(at.z - f.d / 2)));
			let y = 0;
			this.cells(part, x, z).forEach(([cx, cz]) => (y = Math.max(y, this.heights[cz * this.N + cx])));
			if (y > 60) return null;
			const p = {...part, x, z, y};

			return {part: p, at: BB.place(p, this.top)};
		}

		plates(p) {
			if (p.k === 'cone') return 6;
			if (p.k === 's' || p.k === 'r') return 3;

			return p.h || 3;
		}

		rebuildHeights() {
			this.heights.fill(0);
			this.placed.forEach(({p}) => this.cells(p, p.x, p.z).forEach(([cx, cz]) => {
				const k = cz * this.N + cx;
				this.heights[k] = Math.max(this.heights[k], p.y + this.plates(p));
			}));
		}

		covered(rec) {
			const top = rec.p.y + this.plates(rec.p);
			const mine = new Set(this.cells(rec.p, rec.p.x, rec.p.z).map(([a, b]) => `${a},${b}`));

			return this.placed.some((q) => q !== rec && q.p.y >= top && this.cells(q.p, q.p.x, q.p.z).some(([a, b]) => mine.has(`${a},${b}`)));
		}

		addPlaced(p, animate = true) {
			const b = BB.brick(p);
			const at = BB.place(p, this.top);
			b.position.set(at.x, at.y, at.z);
			this.built.add(b);
			this.placed.push({p: {...p}, node: b});
			b.userData.part = p;
			this.rebuildHeights();
			if (animate) this.clicked(b, p, at);
		}

		removePreview() {
			if (this.preview) this.base.remove(this.preview);
			this.preview = null;
			this.previewKey = '';
		}

		save() {
			if (this.mode !== 'free') return;
			this.onEvent({type: 'save', list: this.placed.map(({p}) => ({k: p.k, w: p.w, d: p.d, h: p.h, c: p.c, rot: p.rot || 0, x: p.x, y: p.y, z: p.z}))});
		}

		clearAll() {
			if (!this.placed.length) return;
			const list = this.placed;
			this.placed = [];
			this.rebuildHeights();
			this.save();
			S.sfx.rattle(14);
			list.forEach(({node}, i) => {
				const a = rand(0, Math.PI * 2);
				const d = rand(6, 12);
				const tw = this.stage.tweens;
				const delay = i * 0.015;
				tw.to(node.position, {x: node.position.x + Math.cos(a) * d, z: node.position.z + Math.sin(a) * d}, {duration: 0.7, ease: 'cubicOut', delay});
				tw.to(node.position, {y: node.position.y + rand(2, 5)}, {duration: 0.35, ease: 'quadOut', delay});
				tw.to(node.rotation, {x: rand(-6, 6), z: rand(-6, 6)}, {duration: 0.7, delay});
				tw.to(node.scale, {x: 0.001, y: 0.001, z: 0.001}, {duration: 0.3, ease: 'backIn', delay: delay + 0.45});
				this.stage.later(0.8 + delay, () => this.built.remove(node));
			});
			this.stage.later(0.6, () => S.say('clear'));
		}

		/* ---------- help for the youngest: after a quiet while, the right brick hops and a hand shows the way ---------- */
		hint(now = false) {
			if (this.mode !== 'model' || this.done || this.held) return;
			const s = this.slots.find((x) => x.brick && this.isRight(x.brick.userData.part));
			if (!s) return;
			const b = s.brick;
			this.stage.tweens.to(b.position, {y: {from: 0.05, to: 1.1}}, {duration: 0.22, ease: 'quadOut'});
			this.stage.later(0.22, () => this.stage.tweens.to(b.position, {y: 0.05}, {duration: 0.4, ease: 'bounceOut'}));
			const from = this.stage.project(new T.Vector3(s.x, 0.6, s.z));
			const c = new T.Vector3(this.slotAt.x, this.slotAt.y + 0.5, this.slotAt.z);
			this.base.localToWorld(c);
			const to = this.stage.project(c);
			this.onEvent({type: 'hint', from, to, now});
			this.idle = 0;
		}

		hideHint() {
			this.onEvent({type: 'hint-off'});
		}

		/* ---------- done: the model comes alive ---------- */
		finish() {
			if (this.done) return;
			this.done = true;
			this.arrow.visible = false;
			this.clearTray(true);
			this.hideHint();
			// the empty tray slides away
			this.stage.tweens.to(this.trayGroup.position, {z: 6}, {duration: 0.6, ease: 'backIn', delay: 0.3});
			this.stage.later(0.95, () => (this.trayGroup.visible = false));
			const m = this.model;
			const s = this.stage;
			S.sfx.fanfare();
			this.stage.later(0.4, () => S.say(`done_${m.id}`));
			const top = new T.Vector3(0, BB.place(m.parts[m.parts.length - 1], this.top).y + 2, 0);
			this.brickShower(top);
			s.tweens.to(s, {zoom: 1.12}, {duration: 1.4, ease: 'sineInOut'});
			this.spin = 0.9;
			this.alive = {kind: m.alive, t: 0};
			this.prepareAlive();
			this.onEvent({type: 'done'});
		}

		// a shower of tiny bricks (instead of paper confetti: this is a brick world)
		brickShower(at) {
			const s = this.stage;
			const n = Kit3D.reducedMotion ? 10 : 34;
			for (let i = 0; i < n; i++) {
				const p = {k: 'b', w: pickOf([1, 2]), d: 2, h: pickOf([1, 3]), c: pickOf(BB.FUN)};
				const b = BB.brick(p);
				b.scale.setScalar(0.38);
				const a = rand(0, Math.PI * 2);
				const r = rand(2, this.N * 0.75);
				b.position.set(at.x, at.y + 1, at.z);
				b.rotation.set(rand(0, 6), rand(0, 6), rand(0, 6));
				s.world.add(b);
				const delay = rand(0, 0.35);
				const tx = Math.cos(a) * r;
				const tz = Math.sin(a) * r + 1;
				s.tweens.to(b.position, {x: tx, z: tz}, {duration: 1.1, ease: 'linear', delay});
				s.tweens.to(b.position, {y: at.y + rand(3, 6)}, {duration: 0.45, ease: 'quadOut', delay});
				s.later(delay + 0.45, () => s.tweens.to(b.position, {y: 0.02}, {duration: 0.65, ease: 'bounceOut'}));
				s.tweens.to(b.rotation, {x: 0, z: 0, y: rand(-6, 6)}, {duration: 1.1, ease: 'cubicOut', delay});
				s.later(delay + 0.9, () => S.sfx.tap());
				s.tweens.to(b.scale, {x: 0.001, y: 0.001, z: 0.001}, {duration: 0.4, ease: 'backIn', delay: delay + 3.2});
				s.later(delay + 3.7, () => s.world.remove(b));
			}
			S.sfx.rattle(10);
		}

		prepareAlive() {
			const a = this.alive;
			const kids = [...this.built.children]; // a copy: the groups made below are added to built too
			if (a.kind === 'lights') {
				const warm = new T.MeshPhysicalMaterial({color: '#fff1b8', emissive: new T.Color('#ffc94a'), emissiveIntensity: 0, roughness: 0.1, clearcoat: 0.6, transparent: true, opacity: 0.85});
				a.warm = warm;
				kids.forEach((k) => k.userData.part && k.userData.part.c === 'glass' && k.traverse((o) => o.isMesh && (o.material = warm)));
				this.stage.tweens.to(warm, {emissiveIntensity: 1.6}, {duration: 0.8, delay: 0.5});
				this.stage.later(0.5, () => S.sfx.ding());
			}
			if (a.kind === 'launch') {
				// the pad stays; everything above it is the rocket
				a.rocket = new T.Group();
				this.built.add(a.rocket);
				kids.slice(1).forEach((k) => a.rocket.attach(k));
				this.stage.later(0.9, () => {
					S.sfx.blastoff();
					this.stage.shake(0.25, 1.2);
				});
			}
			if (a.kind === 'drive') {
				a.car = new T.Group();
				this.built.add(a.car);
				kids.forEach((k) => a.car.attach(k));
				this.stage.later(0.6, () => S.sfx.vroom());
			}
			if (a.kind === 'waddle') {
				a.duck = new T.Group();
				this.built.add(a.duck);
				kids.forEach((k) => a.duck.attach(k));
			}
			if (a.kind === 'wiggle') kids.forEach((k, i) => (k.userData.baseY = k.position.y));
		}

		runAlive(dt) {
			const a = this.alive;
			if (!a) return;
			a.t += dt;
			const t = a.t;
			const fx = this.fx;
			if (a.kind === 'wiggle') {
				// a wave runs up the tower, then it sways like jelly
				this.built.children.forEach((k, i) => {
					const w = Math.max(0, Math.sin((t - i * 0.12) * 5)) * Math.exp(-Math.max(0, t - 1.5) * 0.4);
					k.position.y = k.userData.baseY + w * 0.5;
					k.rotation.y = Math.sin(t * 4 + i * 0.6) * 0.07 * Math.min(1, t);
				});
			}
			if (a.kind === 'waddle') {
				const d = a.duck;
				const R = 1.4;
				const ang = t * 0.9;
				d.position.set(Math.cos(ang) * R - R, Math.abs(Math.sin(t * 7)) * 0.35, Math.sin(ang) * R);
				d.rotation.y = -ang - Math.PI / 2 + Math.PI;
				d.rotation.z = Math.sin(t * 7) * 0.12;
				if (Math.floor(t / 1.3) !== a.q) {
					a.q = Math.floor(t / 1.3);
					S.sfx.quack();
				}
			}
			if (a.kind === 'drive') {
				const R = 1.6;
				const ang = Math.max(0, t - 0.5) * 1.6;
				const c = a.car;
				c.position.set(Math.sin(ang) * R, Math.abs(Math.sin(t * 18)) * 0.03, R - Math.cos(ang) * R);
				c.rotation.y = -ang;
				c.traverse((o) => o.userData.spin && (o.userData.spin.rotation.x -= dt * 9));
				if (t > 0.5 && Math.random() < 0.3) {
					const tail = new T.Vector3(-3.3, 0.6, 0);
					a.car.localToWorld(tail);
					fx.parts.emit(tail.x, tail.y, tail.z, 1, {shape: 'puff', color: '#ffffff', speed: [0.3, 0.8], gravity: -0.6, life: [0.5, 0.8], size: [0.35, 0.9], alpha: [0.7, 0]});
				}
			}
			if (a.kind === 'launch') {
				const r = a.rocket;
				const up = t < 0.9 ? 0 : t < 3.4 ? Math.pow(t - 0.9, 2.2) * 3.2 : t < 6.2 ? Math.max(0, 24 * (1 - Kit3D.ease.cubicOut((t - 3.4) / 2.8))) : 0;
				r.position.y = up;
				r.rotation.y += dt * (t > 0.9 && t < 6.2 ? 3 : 0);
				if (t > 0.6 && t < 6.2) {
					const base = new T.Vector3(0, this.top + 1.2 * BB.PLATE + up, 0);
					this.base.localToWorld(base);
					fx.parts.emit(base.x, base.y, base.z, 3, {shape: 'glow', color: ['#ffd23f', '#ff8a1e', '#ff4a2a'], dir: new T.Vector3(0, -1, 0), spread: 0.35, speed: [3, 6], gravity: 0, life: [0.2, 0.4], size: [0.9, 0.2]});
					fx.parts.emit(base.x, base.y - 0.3, base.z, 1, {shape: 'puff', color: '#ffffff', speed: [1, 2.5], gravity: -0.3, drag: 2, life: [0.6, 1], size: [0.7, 1.8], alpha: [0.8, 0]});
				}
				if (t > 6.2 && !a.landed) {
					a.landed = true;
					S.sfx.snap(1.2);
				}
			}
			if (a.kind === 'lights' && Math.random() < dt * 2.4) {
				// smoke from the chimney
				const c = new T.Vector3(1.5, this.top + 14 * BB.PLATE + 0.3, -0.5);
				this.base.localToWorld(c);
				fx.parts.emit(c.x, c.y, c.z, 1, {shape: 'puff', color: ['#ffffff', '#eef2f6'], dir: new T.Vector3(0.2, 1, 0), spread: 0.15, speed: [0.6, 1], gravity: -0.4, drag: 0.6, life: [1.4, 2], size: [0.4, 1.4], alpha: [0.85, 0]});
			}
		}

		/* ---------- every frame ---------- */
		update(dt, t) {
			this.t += dt;
			// the plate turns: dragged, then coasting
			if (!this.orbit) {
				this.yaw += this.spin * dt;
				this.spin *= Math.exp(-dt * (this.done ? 0 : 2.5));
				if (this.done && Math.abs(this.spin) < 0.35) this.spin = 0.35 * Math.sign(this.spin || 1);
			}
			this.base.rotation.y = this.yaw;
			// the arrow bobs over the ghost; the ghost breathes
			if (this.arrow && this.arrow.visible) {
				this.arrow.position.y = this.arrowY + Math.abs(Math.sin(t * 4)) * 0.6;
			}
			const pulse = 0.32 + Math.sin(t * 5) * 0.14;
			GHOSTS.forEach((m) => m.isMaterial && (m.opacity = pulse));
			EDGE.opacity = 0.6 + Math.sin(t * 5) * 0.35;
			// the tray bricks sway a little, so they look like things to pick up
			this.slots.forEach((s, i) => {
				if (s.brick && !this.stage.tweens.isTweening(s.brick.rotation)) s.brick.rotation.y = Math.sin(t * 1.4 + i * 1.3) * (this.mode === 'free' ? 0.12 : 0.22);
			});
			// the held brick follows the finger
			if (this.held) this.follow(dt);
			// a quiet while: show how
			if (this.mode === 'model' && !this.done && !this.held && !this.pending) {
				this.idle += dt;
				if (this.idle > 6) this.hint();
			}
			this.runAlive(dt);
		}

		follow(dt) {
			const h = this.held;
			const b = h.brick;
			const s = this.stage;
			let target;
			// lift the brick a little above the finger so the finger doesn't hide it
			const lift = Math.min(70, s.h * 0.07);
			if (this.mode === 'free') {
				const spot = this.freeSpot(h.part, h.px, h.py);
				if (spot) {
					const key = `${spot.part.x},${spot.part.z},${spot.part.y},${h.part.rot || 0}`;
					if (key !== this.previewKey) {
						this.removePreview();
						this.previewKey = key;
						this.preview = ghostify(BB.brick(spot.part), spot.part.c);
						this.preview.position.set(spot.at.x, spot.at.y, spot.at.z);
						this.base.add(this.preview);
						S.sfx.tap();
					}
					target = new T.Vector3(spot.at.x, spot.at.y + 1.4, spot.at.z);
					this.base.localToWorld(target);
				} else {
					this.removePreview();
				}
			} else if (this.isRight(h.part) && this.nearSlot(h.px, h.py)) {
				// the right brick near its place: it is drawn to the spot (a magnet feeling)
				target = new T.Vector3(this.slotAt.x, this.slotAt.y + 1.3, this.slotAt.z);
				this.base.localToWorld(target);
			}
			if (!target) target = s.ground(h.px, h.py - lift, 2.2) || b.position.clone();
			const k = 1 - Math.exp(-dt * 18);
			const ox = b.position.x;
			b.position.lerp(target, k);
			// lean into the movement
			h.vx = (b.position.x - ox) / Math.max(dt, 0.001);
			h.tilt += (Math.max(-0.5, Math.min(0.5, -h.vx * 0.05)) - h.tilt) * k;
			b.rotation.z = h.tilt;
			b.rotation.y += (this.yaw - b.rotation.y) * k * 0.5; // turn to match the plate
		}

		dispose() {
			this.stage.pointer = null;
			this.removePreview();
		}
	};
})();
