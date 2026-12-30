/* Brick Builder: building. One class for every way to play:
     mode 'model':  a ghost shows where the next part goes (tinted in its colour, with a bouncing arrow); the tray holds that part
                    and one to three look-alikes (by skill level). Drag the right one onto the baseplate and it clicks in.
     mode 'puzzle': the same, but the model is partly built already and the ghost keeps its secret (which colour? which shape?).
     mode 'free':   a big baseplate, a tray of shapes in mixed colours that never runs out and a palette of colours. Drag a brick (or tap it, then tap
                    where it goes): a ghost shows where it will land. Tap a placed brick to paint it, drag it off the plate to put it away.
   Dragging empty space turns the plate and tilts the view; two fingers or the wheel zoom. Every drop is forgiving: nothing is lost.
   When a model is finished it becomes a toy to play with (js/toys.js). */
(function () {
	'use strict';
	const BB = window.BB;
	const K = window.Kit3D;
	const T = window.THREE;
	const S = BB.Sound;
	const rand = (a, b) => a + Math.random() * (b - a);
	const pickOf = (list) => list[Math.floor(Math.random() * list.length)];
	const clamp = K.clamp;
	const TAP_PX = 10;
	const V = () => new T.Vector3();

	const FREE_SHAPES = [
		{k: 'b', w: 2, d: 4, h: 3},
		{k: 'b', w: 2, d: 2, h: 3},
		{k: 'b', w: 1, d: 4, h: 3},
		{k: 'b', w: 1, d: 2, h: 3},
		{k: 'b', w: 1, d: 1, h: 3},
		{k: 's', w: 2},
		{k: 'r', h: 3},
		{k: 'b', w: 2, d: 4, h: 1}
	];
	// the free tray is a box of mixed bricks: each shape starts in its own colour
	const FREE_COLORS = ['red', 'yellow', 'blue', 'lime', 'orange', 'purple', 'azure', 'pink'];

	// how much help each kind of builder gets: bricks to choose from, seconds before a hint, how near the drop must be (studs), the arrow
	BB.LEVELS = {
		little: {options: 2, hint: 4, near: 99, arrow: true},
		creative: {options: 3, hint: 7, near: 99, arrow: true},
		master: {options: 4, hint: 12, near: 3, arrow: false}
	};

	// the see-through "put it here" look: the part's own colour, faint, with clear edges
	const GHOSTS = new Map();

	function ghostMat(color) {
		if (!GHOSTS.has(color)) {
			const hex = BB.COLORS[color] || color;
			const m = new T.MeshBasicMaterial({color: new T.Color(hex).lerp(new T.Color('#ffffff'), 0.25), transparent: true, opacity: 0.4, depthWrite: false, toneMapped: false});
			GHOSTS.set(color, m);
		}

		return GHOSTS.get(color);
	}
	// dark enough to be seen on the light plate, also around a white brick
	const EDGE = new T.LineBasicMaterial({color: '#2f5f9e', transparent: true, opacity: 0.95, toneMapped: false});

	function ghostify(group, color) {
		const m = ghostMat(color);
		group.traverse((o) => {
			if (!o.isMesh) return;
			o.material = m;
			o.castShadow = false;
			o.receiveShadow = false;
			o.renderOrder = 5;
			o.raycast = () => {};
			const key = 'edges:' + o.geometry.uuid;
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
	BB.ghostify = ghostify;

	// move the camera to a new framing over a moment (Stage.fit jumps; this glides)
	BB.flyTo = function (stage, points, opts, seconds = 1.1) {
		const b0 = stage.camBase.clone();
		const l0 = stage.camLook.clone();
		stage.fit(points, opts);
		const b1 = stage.camBase.clone();
		const l1 = stage.camLook.clone();
		stage.camBase.copy(b0);
		stage.camLook.copy(l0);
		stage.tweens.to(stage.camBase, {x: b1.x, y: b1.y, z: b1.z}, {duration: seconds, ease: 'cubicInOut'});
		stage.tweens.to(stage.camLook, {x: l1.x, y: l1.y, z: l1.z}, {duration: seconds, ease: 'cubicInOut'});
		stage.tweens.to(stage, {zoom: 1}, {duration: seconds, ease: 'cubicInOut'});
	};

	BB.Play = class {
		constructor(stage, fx, {mode = 'model', model = null, saved = null, level = 'creative', instant = false, story = null, onEvent = () => {}} = {}) {
			this.stage = stage;
			this.fx = fx;
			this.mode = mode;
			this.model = model;
			this.story = story;
			this.onEvent = onEvent;
			this.cfg = BB.LEVELS[level] || BB.LEVELS.creative;
			this.guided = mode !== 'free';
			this.N = mode === 'free' ? 20 : 14;
			this.top = BB.BASE_H;
			this.yaw = model ? model.yaw : -0.35;
			this.spin = 0;
			this.zoom = 1;
			this.held = null;
			this.orbit = null;
			this.pinch = null;
			this.fingers = new Map();
			this.step = 0;
			this.placed = [];
			this.done = false;
			this.idle = 0;
			this.help = 0;
			this.trayTurn = 0;
			this.toy = null;
			this.color = null; // the palette's colour; null = mixed
			this.sel = -1;
			this.t = 0;

			// the baseplate and everything built on it turn together
			const base = (this.base = new T.Group());
			this.plate = BB.baseplate(this.N, this.N);
			base.add(this.plate);
			this.built = new T.Group();
			base.add(this.built);
			stage.world.add(base);

			// the tray in front (it never turns), clear of the plate's corners whichever way the plate is turned
			const n = this.guided ? this.cfg.options : FREE_SHAPES.length;
			this.trayD = mode === 'free' ? 5.2 : 4;
			this.trayZ = this.N * 0.71 + this.trayD / 2 + 0.5;
			this.slots = [];
			this.trayGroup = new T.Group();
			stage.world.add(this.trayGroup);
			this.buildTrayMat(n);

			// loose bricks lying around the table
			this.decor = new T.Group();
			stage.world.add(this.decor);
			BB.table.scatter(this.decor, this.N * 0.75 + 2, this.N * 0.65 + 2, mode === 'free' ? 12 : 16, [{x: 0, z: this.trayZ, w: this.trayHalf + 2.5, d: 5}]);
			const scene = (story && story.scene) || (model && model.scene);
			if (BB.Toys.scenes[scene]) this.sceneProps = BB.Toys.scenes[scene](this);

			this.frame();
			if (this.guided) {
				(model.pre || []).forEach((p) => this.addBuilt(p));
				this.arrow = this.makeArrow();
				base.add(this.arrow);
				if (instant) {
					model.parts.forEach((p) => this.addBuilt(p));
					this.step = model.parts.length;
					this.trayGroup.visible = false;
					stage.later(0.3, () => this.finish(true));
				} else {
					this.nextStep(true);
				}
			} else {
				this.heights = new Float32Array(this.N * this.N);
				FREE_SHAPES.forEach((s, i) => this.fillSlot(i, {...s, c: FREE_COLORS[i % FREE_COLORS.length]}, 0.2 + i * 0.06));
				(saved || []).forEach((p) => this.addPlaced(p, false));
				this.hist = [JSON.stringify(this.list())];
				this.hi = 0;
			}
			stage.pointer = {down: (p) => this.down(p), move: (p) => this.move(p), up: (p) => this.up(p)};
			this.onWheel = (e) => {
				e.preventDefault();
				if (!this.toy) this.zoom = clamp(this.zoom * Math.exp(-e.deltaY * 0.0015), 0.7, 2);
			};
			stage.renderer.domElement.addEventListener('wheel', this.onWheel, {passive: false});
		}

		/* ---------- camera ---------- */
		frame() {
			const n = this.N / 2;
			const m = this.model;
			const h = m ? Math.max(...[...(m.pre || []), ...m.parts].map((p) => BB.place(p, this.top).y + BB.height(p))) : 4;
			const portrait = this.stage.h > this.stage.w;
			// free build on a wide screen: the tools and the colours stand at the two ends, and the tray must not slide under them
			const half = this.trayHalf / (1 - 2 * (this.mode === 'free' && !portrait ? Math.min(0.2, 150 / this.stage.w) : 0));
			const pts = [
				new T.Vector3(-n, 0, -n), new T.Vector3(n, 0, -n), new T.Vector3(-n, 0, n), new T.Vector3(n, 0, n),
				new T.Vector3(0, h + 2.5, 0),
				new T.Vector3(-half, 0, this.trayZ + this.trayD / 2), new T.Vector3(half, 0, this.trayZ + this.trayD / 2)
			];
			const dir = new T.Vector3(0, portrait ? 1.4 : 1.2, 1.15);
			this.dist = this.stage.fit(pts, {dir, margin: portrait ? 0.05 : 0.1, center: true, fov: 34});
			this.look = this.stage.camLook.clone();
			this.pitch0 = Math.atan2(dir.y, dir.z);
			if (this.pitch === undefined) this.pitch = this.pitch0;
			this.stage.setShadowBox(this.N + 6, new T.Vector3(0, 0, 2));
		}

		// back to the view the model started with
		resetView() {
			const tw = this.stage.tweens;
			tw.to(this, {yaw: this.model ? this.model.yaw : -0.35, pitch: this.pitch0, zoom: 1}, {duration: 0.6, ease: 'cubicOut'});
			this.spin = 0;
			S.sfx.swish();
		}

		// turn the plate so the spot the next part goes to faces the child (a spot at the back would hide behind the build)
		faceSpot(at) {
			if (Math.hypot(at.x, at.z) < 1.2) return;
			const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
			const a = wrap(Math.atan2(at.x, at.z) + this.yaw); // 0 = straight toward the camera
			if (Math.abs(a) < 1.15) return;
			this.spin = 0;
			this.stage.tweens.to(this, {yaw: this.yaw - (a - Math.sign(a) * 0.7)}, {duration: 0.7, ease: 'cubicInOut'});
		}

		/* ---------- the tray ---------- */
		buildTrayMat(n) {
			const gapX = (this.gapX = this.mode === 'free' ? 2.95 : n > 3 ? 4.2 : 5);
			this.trayHalf = ((n - 1) * gapX) / 2 + 1.8;
			const mat = new T.Mesh(K.rbox(this.trayHalf * 2, 0.36, this.trayD, 0.17), K.mat.toy('#e9f4fb', {rough: 0.35, coat: 0.6}));
			mat.position.set(0, -0.12, this.trayZ);
			mat.receiveShadow = true;
			this.trayGroup.add(mat);
			const lip = new T.Mesh(K.rbox(this.trayHalf * 2 + 0.3, 0.2, this.trayD + 0.3, 0.1), K.mat.toy('#bfe0f5', {rough: 0.4}));
			lip.position.set(0, -0.24, this.trayZ);
			this.trayGroup.add(lip);
			for (let i = 0; i < n; i++) this.slots.push({x: -((n - 1) * gapX) / 2 + i * gapX, z: this.trayZ, brick: null});
			// free build: the ring that marks the shape picked by a tap
			if (this.mode === 'free') {
				this.ring = new T.Mesh(K.torus(1.5, 0.12, 40), K.mat.basic('#ffd23f'));
				this.ring.rotation.x = Math.PI / 2;
				this.ring.position.set(0, 0.12, this.trayZ);
				this.ring.visible = false;
				this.trayGroup.add(this.ring);
			}
		}

		fillSlot(i, part, delay = 0) {
			const s = this.slots[i];
			const p = {...part, rot: this.mode === 'free' ? this.trayTurn : part.rot || 0, side: 1};
			const b = BB.brick(p);
			b.userData.slot = i;
			b.userData.part = p;
			// a long brick lies smaller on the tray, so that it never covers its neighbours (in the hand it is full size again)
			const rest = (b.userData.rest = this.guided ? Math.min(1, (this.gapX - 0.7) / BB.foot(p).w) : 1);
			b.position.set(s.x, 0.05, s.z);
			b.scale.setScalar(0.001);
			this.trayGroup.add(b);
			s.brick = b;
			this.stage.later(delay, () => {
				if (s.brick !== b) return;
				this.stage.tweens.to(b.scale, {x: rest, y: rest, z: rest}, {duration: 0.45, ease: 'backOut'});
				if (delay) S.sfx.tap();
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

		/* ---------- model and puzzle: steps ---------- */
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

		// a part that is simply there (the built half of a puzzle, a model shown finished)
		addBuilt(p) {
			const b = BB.brick(p);
			const at = BB.place(p, this.top);
			b.position.set(at.x, at.y, at.z);
			b.userData.part = p;
			this.built.add(b);

			return b;
		}

		nextStep(first = false) {
			const parts = this.model.parts;
			if (this.step >= parts.length) return this.finish();
			const p = parts[this.step];
			const puzzle = this.mode === 'puzzle';
			// the ghost: in a puzzle it does not give the answer away (white when the colour is the question, hidden for the hardest)
			if (this.ghost) this.base.remove(this.ghost);
			const ghost = ghostify(BB.brick(p), puzzle && this.model.decoy !== 'shape' ? 'white' : p.c);
			const at = BB.place(p, this.top);
			ghost.position.set(at.x, at.y, at.z);
			ghost.scale.setScalar(0.001);
			ghost.visible = !(puzzle && this.model.level === 3 && this.model.decoy === 'shape');
			this.base.add(ghost);
			this.ghost = ghost;
			this.slotAt = at;
			this.stage.tweens.to(ghost.scale, {x: 1, y: 1, z: 1}, {duration: 0.4, ease: 'backOut', delay: first ? 0.5 : 0.15});
			this.arrowY = at.y + BB.height(p) + 0.9;
			this.arrow.position.set(at.x, this.arrowY, at.z);
			this.arrow.visible = this.cfg.arrow || !ghost.visible;
			this.faceSpot(at);
			// the tray: the right part and its look-alikes, in a random order
			this.clearTray(!first);
			const options = [p, ...BB.decoys(p, this.cfg.options - 1, puzzle ? this.model.decoy : 'mix')].sort(() => Math.random() - 0.5);
			this.wrongs = 0;
			this.help = 0;
			this.stage.later(first ? 0.6 : 0.3, () => options.forEach((o, i) => this.fillSlot(i, o, 0.01 + i * 0.08)));
			this.idle = 0;
			this.onEvent({type: 'step', step: this.step, total: parts.length, part: p});
		}

		isRight(part) {
			const p = this.model.parts[this.step];
			if (!p || part.k !== p.k || part.c !== p.c) return false;
			if (p.k === 'wheel' || p.k === 'cone') return true;
			if (p.k === 'r') return (part.h || 3) === (p.h || 3) && (part.w || 1) === (p.w || 1);
			if (p.k === 's') return (part.w || 2) === (p.w || 2);

			return (part.w || 1) === (p.w || 1) && (part.d || 1) === (p.d || 1) && (part.h || 3) === (p.h || 3);
		}

		/* ---------- pointers ---------- */
		ray(p) {
			const s = this.stage;
			const rc = this._rc || (this._rc = new T.Raycaster());
			rc.layers.enable(1); // solid bricks are drawn together by look.js and live on layer 1: still there to be touched
			rc.setFromCamera((this._v2 || (this._v2 = new T.Vector2())).set((p.x / s.w) * 2 - 1, -(p.y / s.h) * 2 + 1), s.camera);

			return rc;
		}

		// which of these bricks is under the finger; forgiving = else the nearest one (little fingers miss)
		hitBrick(p, list, forgiving = true) {
			const hits = this.ray(p).intersectObjects(list, true);
			if (hits.length) {
				let o = hits[0].object;
				while (o && !list.includes(o)) o = o.parent;
				if (o) return o;
			}
			if (!forgiving) return null;
			const s = this.stage;
			let best = null;
			let bestD = Math.max(70, Math.min(s.w, s.h) * 0.09);
			const c = V();
			list.forEach((b) => {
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
			if (this.toy) return void (this.toy.down && this.toy.down(p));
			if (this.done) return;
			this.fingers.set(p.id, p);
			// a second finger: while holding a brick it turns the brick; otherwise two fingers zoom
			if (this.held && p.id !== this.held.id) {
				if (this.mode === 'free') this.turnHeld();

				return;
			}
			if (this.held) return;
			if (this.fingers.size === 2) {
				const [a, b] = [...this.fingers.values()];
				this.pending = null;
				this.orbit = null;
				this.pinch = {d: Math.hypot(a.x - b.x, a.y - b.y) || 1, zoom: this.zoom};

				return;
			}
			const tray = this.slots.map((s) => s.brick).filter(Boolean);
			const hit = this.hitBrick(p, tray);
			if (hit) {
				this.pending = {id: p.id, brick: hit, x: p.x, y: p.y, from: 'tray'};

				return;
			}
			if (this.mode === 'free') {
				const placed = this.placed.map((q) => q.node);
				const ph = placed.length ? this.hitBrick(p, placed, false) : null; // a real hit only: "nearest" would grab the wrong one
				if (ph) {
					this.pending = {id: p.id, brick: ph, x: p.x, y: p.y, from: 'plate'};

					return;
				}
			}
			this.orbit = {id: p.id, x: p.x, y: p.y, yaw: this.yaw, pitch: this.pitch, lastX: p.x, lastT: performance.now(), v: 0, moved: false};
			this.stage.tweens.kill(this);
		}

		move(p) {
			if (this.toy) return void (this.toy.move && this.toy.move(p));
			if (this.pinch && this.fingers.size === 2) {
				const [a, b] = [...this.fingers.values()];
				this.zoom = clamp((this.pinch.zoom * Math.hypot(a.x - b.x, a.y - b.y)) / this.pinch.d, 0.7, 2);

				return;
			}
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
				const o = this.orbit;
				const now = performance.now();
				if (Math.hypot(p.x - o.x, p.y - o.y) > TAP_PX) o.moved = true;
				this.yaw = o.yaw + (p.x - o.x) * 0.009;
				this.pitch = clamp(o.pitch + (p.y - o.y) * 0.005, 0.42, 1.3);
				o.v = ((p.x - o.lastX) * 0.009) / Math.max(0.008, (now - o.lastT) / 1000);
				o.lastX = p.x;
				o.lastT = now;
			}
		}

		up(p) {
			if (this.toy) return void (this.toy.up && this.toy.up(p));
			this.fingers.delete(p.id);
			if (this.pinch) {
				if (this.fingers.size < 2) this.pinch = null;

				return;
			}
			if (this.pending && p.id === this.pending.id) {
				const pd = this.pending;
				this.pending = null;
				this.tap(pd);

				return;
			}
			if (this.held && p.id === this.held.id) return void this.drop();
			if (this.orbit && p.id === this.orbit.id) {
				const o = this.orbit;
				this.orbit = null;
				if (!o.moved) return void this.tapSpace(p);
				this.spin = clamp(o.v, -6, 6);
			}
		}

		// a tap on a brick (no drag)
		tap(pd) {
			const b = pd.brick;
			if (this.guided) {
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
			if (pd.from === 'tray') {
				if (!this.again(b)) return void this.select(b.userData.slot);
				if (this.sel !== b.userData.slot) this.select(b.userData.slot); // it stays the picked one
				this.recolor(b, this.nextColor(b.userData.part.c));

				return void S.sfx.pop();
			}
			// free build, a brick on the plate: with a shape picked, the new brick goes on top; otherwise the tap paints it
			if (this.sel >= 0 && this.stamp(pd)) return;
			this.paint(b, this.again(b) ? this.nextColor(b.userData.part.c) : this.color);
		}

		// a tap on empty space: in free build, put the picked shape there
		tapSpace(p) {
			if (this.mode === 'free' && this.sel >= 0) this.stamp(p);
		}

		/* ---------- free build: pick, stamp, paint ---------- */
		select(i) {
			this.sel = this.sel === i ? -1 : i;
			this.ring.visible = this.sel >= 0;
			if (this.sel >= 0) {
				const s = this.slots[i];
				const f = s.brick ? BB.foot(s.brick.userData.part) : {w: 2, d: 2};
				this.ring.position.x = s.x;
				this.ring.scale.setScalar(Math.max(f.w, f.d) * 0.36 + 0.42);
				if (s.brick) this.stage.tweens.to(s.brick.position, {y: {from: 0.9, to: 0.05}}, {duration: 0.45, ease: 'bounceOut'});
			}
			S.sfx.pick();
		}

		// put a copy of the picked shape where the finger tapped
		stamp(p) {
			const s = this.slots[this.sel];
			if (!s || !s.brick) return false;
			const spot = this.freeSpot(s.brick.userData.part, p.x, p.y, 0);
			if (!spot) return false;
			const b = BB.brick(spot.part);
			const from = V();
			s.brick.getWorldPosition(from);
			b.position.copy(from);
			this.stage.world.add(b);
			this.held = {brick: b, part: spot.part, from: 'tray'};
			this.snapHeld(spot);

			return true;
		}

		recolor(b, c) {
			b.userData.part = {...b.userData.part, c};
			b.traverse((o) => {
				if (o.isMesh) o.material = BB.plastic(c);
			});
			this.stage.tweens.to(b.scale, {x: {from: 1.15, to: 1}, y: {from: 0.85, to: 1}, z: {from: 1.15, to: 1}}, {duration: 0.4, ease: 'elasticOut'});
		}

		// is this the second quick tap on the same brick? Then it takes the next colour (and the next, for as long as the tapping goes on)
		again(b) {
			const now = performance.now();
			const twice = this.tapped === b && now - this.tapAt < 400;
			this.tapped = b;
			this.tapAt = now;

			return twice;
		}

		nextColor(c) {
			return BB.FUN[(BB.FUN.indexOf(c) + 1) % BB.FUN.length];
		}

		paint(b, c = this.color) {
			const rec = this.placed.find((q) => q.node === b);
			if (!rec || !c || rec.p.c === c) return void this.wiggle(b);
			this.recolor(b, c);
			rec.p = b.userData.part;
			this.changed();
			S.sfx.pop();
			const at = b.getWorldPosition(V());
			this.fx.parts.emit(at.x, at.y + 1, at.z, 10, {shape: 'sparkle', color: [BB.COLORS[c], '#ffffff'], speed: [1.5, 3], up: 1.5, gravity: 4, life: [0.35, 0.6], size: [0.45, 0]});
		}

		// the palette. A colour goes to the picked shape (the one in the ring), or to every shape when none is picked; 'mix' gives every
		// shape its own colour again. The colour is also the paint for a brick already on the plate (tap it)
		setColor(name) {
			this.color = name === 'mix' ? null : name;
			this.slots.forEach((s, i) => {
				const b = s.brick;
				if (!b || (this.color && this.sel >= 0 && i !== this.sel)) return;
				const c = this.color || FREE_COLORS[i % FREE_COLORS.length];
				if (b.userData.part.c === c) return;
				this.recolor(b, c);
			});
			S.sfx.pop();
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
				if (this.mode === 'free') this.stage.later(0.3, () => !this.slots[i].brick && !this.toy && this.fillSlot(i, {...b.userData.part}, 0.01));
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
				this.lifted = true; // the change is recorded when the brick lands or is put away
			}
			this.stage.world.attach(b);
			this.stage.tweens.kill(b.scale);
			this.stage.tweens.kill(b.position);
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
			this.removePreview();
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

		spotOnScreen() {
			const c = (this._sc || (this._sc = V())).set(this.slotAt.x, this.slotAt.y + 0.5, this.slotAt.z);
			this.base.localToWorld(c);

			return {c, q: this.stage.project(c)};
		}

		// is the finger over the plate (or right by the spot)? A drop anywhere else just goes back to the tray
		overPlate(px, py) {
			const s = this.stage;
			const {q} = this.spotOnScreen();
			if (Math.hypot(q.x - px, q.y - py) < Math.max(130, Math.min(s.w, s.h) * 0.2)) return true;
			const at = this.plateAt(px, py);

			return !!at && Math.abs(at.x) < this.N / 2 + 0.5 && Math.abs(at.z) < this.N / 2 + 0.5;
		}

		// near enough to the spot for this builder (the youngest: anywhere on the plate)
		nearSpot(px, py) {
			if (this.cfg.near > 50 || this.help >= 2) return true;
			const {c, q} = this.spotOnScreen();

			return Math.hypot(q.x - px, q.y - (py - Math.min(70, this.stage.h * 0.07))) < Math.max(90, this.stage.pxPerUnit(c) * this.cfg.near);
		}

		drop() {
			const h = this.held;
			if (!this.guided) {
				const spot = this.freeSpot(h.part, h.px, h.py);
				if (spot) return this.snapHeld(spot);
				this.poof(h.brick);
				this.held = null;
				this.removePreview();
				if (this.lifted) this.changed();

				return;
			}
			const right = this.isRight(h.part);
			const on = this.overPlate(h.px, h.py);
			if (right && on && this.nearSpot(h.px, h.py)) return this.snapHeld();
			this.returnHeld();
			if (right && on) {
				// the right brick, not quite the right place: the spot waves "over here"
				S.sfx.tap();
				if (this.ghost) this.stage.tweens.to(this.ghost.scale, {x: {from: 1.25, to: 1}, y: {from: 1.25, to: 1}, z: {from: 1.25, to: 1}}, {duration: 0.5, ease: 'elasticOut'});
				this.arrow.visible = true;
			} else if (on) {
				// the wrong brick: back to the tray, no fuss; after a few tries there is one brick fewer to choose from
				this.wrongs++;
				S.sfx.boing();
				this.onEvent({type: 'wrong'});
				if (this.wrongs >= 2) this.fewer();
				this.stage.later(0.4, () => this.hint(this.wrongs >= 2));
			}
		}

		// take one wrong brick off the tray (never the last one: there is always a choice to make)
		fewer() {
			const wrong = this.slots.filter((s) => s.brick && !this.isRight(s.brick.userData.part));
			if (wrong.length < 2) return;
			const s = wrong[0];
			this.poof(s.brick);
			s.brick = null;
		}

		returnHeld() {
			const h = this.held;
			this.held = null;
			const b = h.brick;
			const i = this.slots.findIndex((s) => !s.brick);
			if (i < 0 || this.done) return void this.poof(b);
			const s = this.slots[i];
			s.brick = b;
			b.userData.slot = i;
			this.trayGroup.attach(b);
			const tw = this.stage.tweens;
			tw.to(b.position, {x: s.x, y: 0.05, z: s.z}, {duration: 0.45, ease: 'backOut'});
			tw.to(b.rotation, {x: 0, y: 0, z: 0}, {duration: 0.4, ease: 'cubicOut'});
			const rest = b.userData.rest || 1;
			tw.to(b.scale, {x: rest, y: rest, z: rest}, {duration: 0.3, ease: 'cubicOut'});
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
			if (this.guided) {
				this.arrow.visible = false;
				const g = this.ghost;
				this.ghost = null;
				this.stage.later(0.05, () => this.base.remove(g));
			}
			const hover = at.y + 0.9;
			const fly = Math.min(0.32, 0.12 + b.position.distanceTo(V().set(at.x, hover, at.z)) * 0.02);
			tw.to(b.position, {x: at.x, y: hover, z: at.z}, {duration: fly, ease: 'cubicOut'});
			tw.to(b.rotation, {x: 0, y: 0, z: 0}, {duration: fly, ease: 'cubicOut'});
			tw.to(b.scale, {x: 1, y: 1, z: 1}, {duration: fly, ease: 'cubicOut'});
			S.sfx.whoosh();
			this.stage.later(fly, () => {
				tw.to(b.position, {y: at.y}, {duration: 0.1, ease: 'quadIn'});
				this.stage.later(0.1, () => this.clicked(b, p, at));
			});
			if (!this.guided) {
				this.placed.push({p, node: b});
				this.rebuildHeights();
				this.changed();
			}
		}

		clicked(b, p, at) {
			S.sfx.snap();
			const tw = this.stage.tweens;
			tw.to(b.scale, {x: {from: 1.08, to: 1}, y: {from: 0.84, to: 1}, z: {from: 1.08, to: 1}}, {duration: 0.45, ease: 'elasticOut'});
			// the whole build gives a little nod
			tw.to(this.built.position, {y: {from: -0.06, to: 0}}, {duration: 0.3, ease: 'backOut'});
			this.stage.shake(0.05, 0.12);
			const c = V().set(at.x, at.y, at.z);
			this.base.localToWorld(c);
			const f = BB.foot(p);
			this.fx.parts.emit(c.x, c.y + 0.05, c.z, 14, {shape: 'puff', color: ['#ffffff', '#fff6d8'], speed: [1.6, 3], dir: new T.Vector3(0, 0.15, 0), spread: 1, gravity: 0, drag: 5, life: [0.3, 0.5], size: [0.5, 0.9], alpha: [0.85, 0], box: Math.max(f.w, f.d) * 0.4});
			this.fx.parts.emit(c.x, c.y + BB.height(p), c.z, 8, {shape: 'sparkle', color: ['#ffffff', '#fff3a0'], speed: [1.5, 3.5], up: 2, gravity: 5, life: [0.35, 0.6], size: [0.5, 0]});
			if (!this.guided) return;
			this.step++;
			const total = this.model.parts.length;
			this.onEvent({type: 'right', step: this.step, total});
			if (this.step < total) {
				this.stage.later(0.25, () => this.nextStep());
			} else {
				this.stage.later(0.25, () => this.finish());
			}
		}

		poof(b) {
			const c = V();
			b.getWorldPosition(c);
			this.fx.parts.emit(c.x, c.y + 0.4, c.z, 16, {shape: 'puff', color: ['#ffffff', '#eaf6ff'], speed: [1, 2.6], gravity: -0.5, drag: 3, life: [0.35, 0.6], size: [0.6, 1.2], alpha: [0.9, 0]});
			S.sfx.pop();
			this.stage.tweens.to(b.scale, {x: 0.001, y: 0.001, z: 0.001}, {duration: 0.22, ease: 'backIn'});
			this.stage.later(0.25, () => b.parent && b.parent.remove(b));
		}

		/* ---------- free build: where a brick can go ---------- */
		cells(p) {
			return BB.cells(p).map(([x, z]) => [x + this.N / 2, z + this.N / 2]);
		}

		// lift = how far above the finger the brick is carried (0 for a tap: it goes exactly where the finger tapped)
		freeSpot(part, px, py, lift = Math.min(70, this.stage.h * 0.07)) {
			// pointing at a brick that is already there means "on top of that one"; otherwise the spot on the plate under the finger
			let at = null;
			const nodes = this.placed.map((q) => q.node);
			const hit = nodes.length ? this.ray({x: px, y: py - lift}).intersectObjects(nodes, true)[0] : null;
			if (hit) {
				at = this.base.worldToLocal(hit.point.clone());
				if (hit.face) at.addScaledVector(this.base.worldToLocal(hit.object.localToWorld(hit.face.normal.clone())).sub(this.base.worldToLocal(hit.object.localToWorld(V()))).setY(0), -0.35);
			} else {
				at = this.plateAt(px, py - lift);
			}
			if (!at) return null;
			const f = BB.foot(part);
			const n = this.N / 2;
			if (Math.abs(at.x) > n + 1.5 || Math.abs(at.z) > n + 1.5) return null;
			const x = Math.max(-n, Math.min(n - f.w, Math.round(at.x - f.w / 2)));
			const z = Math.max(-n, Math.min(n - f.d, Math.round(at.z - f.d / 2)));
			const p = {...part, x, z, y: 0};
			this.cells(p).forEach(([cx, cz]) => (p.y = Math.max(p.y, this.heights[cz * this.N + cx])));
			if (p.y > 60) return null;

			return {part: p, at: BB.place(p, this.top)};
		}

		rebuildHeights() {
			this.heights.fill(0);
			this.placed.forEach(({p}) => this.cells(p).forEach(([cx, cz]) => {
				const k = cz * this.N + cx;
				this.heights[k] = Math.max(this.heights[k], p.y + BB.plates(p));
			}));
		}

		covered(rec) {
			const top = rec.p.y + BB.plates(rec.p);
			const mine = new Set(this.cells(rec.p).map(([a, b]) => a + ',' + b));

			return this.placed.some((q) => q !== rec && q.p.y >= top && this.cells(q.p).some(([a, b]) => mine.has(a + ',' + b)));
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

		/* ---------- free build: keeping, undoing ---------- */
		list() {
			return this.placed.map(({p}) => ({k: p.k, w: p.w, d: p.d, h: p.h, c: p.c, rot: p.rot || 0, x: p.x, y: p.y, z: p.z}));
		}

		// something changed: remember it (for undo) and keep it (for next time)
		changed() {
			this.lifted = false;
			const snap = JSON.stringify(this.list());
			if (snap === this.hist[this.hi]) return;
			this.hist.length = this.hi + 1;
			this.hist.push(snap);
			if (this.hist.length > 80) this.hist.shift();
			this.hi = this.hist.length - 1;
			this.tell();
		}

		tell() {
			this.onEvent({type: 'save', list: JSON.parse(this.hist[this.hi]), undo: this.hi > 0, redo: this.hi < this.hist.length - 1});
		}

		// dir -1 = undo, +1 = redo
		stepBack(dir) {
			const i = this.hi + dir;
			if (this.mode !== 'free' || this.held || this.toy || i < 0 || i >= this.hist.length) return;
			this.hi = i;
			this.restore(JSON.parse(this.hist[i]));
			this.tell();
			S.sfx.swish();
		}

		restore(list) {
			this.placed.forEach(({node}) => this.built.remove(node));
			this.placed = [];
			list.forEach((p) => this.addPlaced(p, false));
			if (!list.length) this.rebuildHeights();
			this.stage.tweens.to(this.built.scale, {y: {from: 0.9, to: 1}}, {duration: 0.35, ease: 'elasticOut'});
		}

		clearAll() {
			if (!this.placed.length || this.toy) return;
			const list = this.placed;
			this.placed = [];
			this.rebuildHeights();
			this.changed();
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
		}

		// free build comes alive: the creation hops off the plate and follows the finger; again = back to building
		playFree() {
			if (this.mode !== 'free' || this.held) return false;
			if (this.toy) {
				this.toy.dispose();
				this.toy = null;
				this.trayGroup.visible = true;
				this.plate.visible = true;
				this.plate.scale.setScalar(1);
				this.decor.visible = true;
				this.restore(JSON.parse(this.hist[this.hi]));
				this.frame();
				this.onEvent({type: 'toy', toy: null});

				return false;
			}
			if (!this.placed.length) return false;
			if (this.sel >= 0) this.select(this.sel);
			this.removePreview();
			this.trayGroup.visible = false;
			this.startToy('hop');

			return true;
		}

		/* ---------- help: it grows step by step, and only when it is needed ---------- */
		// 1 the right brick hops, 2 a hand shows the way, 3 the hint button offers to put it on
		hint(more = false) {
			if (!this.guided || this.done || this.held || this.toy) return;
			const s = this.slots.find((x) => x.brick && this.isRight(x.brick.userData.part));
			if (!s) return;
			this.help = Math.max(this.help + 1, more ? 2 : 1);
			const b = s.brick;
			this.stage.tweens.to(b.position, {y: {from: 0.05, to: 1.1}}, {duration: 0.22, ease: 'quadOut'});
			this.stage.later(0.22, () => s.brick === b && this.stage.tweens.to(b.position, {y: 0.05}, {duration: 0.4, ease: 'bounceOut'}));
			this.arrow.visible = true;
			if (this.ghost) this.ghost.visible = true;
			if (this.help >= 2) this.onEvent({type: 'hint', from: this.stage.project(V().set(s.x, 0.6, s.z)), to: this.spotOnScreen().q});
			this.onEvent({type: 'help', level: this.help});
			this.idle = 0;
		}

		// the hint button: first it shows, then it does
		hintNow() {
			if (!this.guided || this.done || this.held || this.toy) return;
			if (this.help < 2) return void this.hint(true);
			const s = this.slots.find((x) => x.brick && this.isRight(x.brick.userData.part));
			if (!s) return;
			this.grab({id: -1, brick: s.brick, from: 'tray'}, {x: 0, y: 0});
			this.snapHeld();
		}

		hideHint() {
			this.onEvent({type: 'hint-off'});
		}

		/* ---------- done: the model becomes a toy ---------- */
		finish(quick = false) {
			if (this.done) return;
			this.done = true;
			this.arrow.visible = false;
			this.clearTray(true);
			this.hideHint();
			const s = this.stage;
			const m = this.model;
			// the empty tray slides away
			s.tweens.to(this.trayGroup.position, {z: 8}, {duration: 0.6, ease: 'backIn', delay: 0.3});
			s.later(0.95, () => (this.trayGroup.visible = false));
			if (!quick) {
				S.sfx.fanfare();
				this.brickShower(V().set(0, BB.place(m.parts[m.parts.length - 1], this.top).y + 2, 0));
				this.zoom = 1.14;
				this.spin = 1.1;
			}
			this.onEvent({type: 'done', quick});
			if (this.mode === 'puzzle') {
				s.tweens.to(this.built.position, {y: {from: 0, to: 1.2}}, {duration: 0.25, ease: 'quadOut', delay: 0.5});
				s.later(0.75, () => s.tweens.to(this.built.position, {y: 0}, {duration: 0.5, ease: 'bounceOut'}));

				return;
			}
			s.later(quick ? 0.1 : 2.4, () => this.startToy(m.alive));
		}

		startToy(kind) {
			this.spin = 0;
			this.fingers.clear();
			this.orbit = this.pinch = this.pending = null;
			this.stage.tweens.kill(this);
			this.toy = BB.Toys.start(this, kind);
			this.onEvent({type: 'toy', toy: this.toy});
		}

		// a shower of tiny bricks (instead of paper confetti: this is a brick world)
		brickShower(at) {
			const s = this.stage;
			const n = K.reducedMotion ? 10 : 34;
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
				const tx = at.x + Math.cos(a) * r;
				const tz = at.z + Math.sin(a) * r + 1;
				s.tweens.to(b.position, {x: tx, z: tz}, {duration: 1.1, ease: 'linear', delay});
				s.tweens.to(b.position, {y: at.y + rand(3, 6)}, {duration: 0.45, ease: 'quadOut', delay});
				s.later(delay + 0.45, () => s.tweens.to(b.position, {y: 0.02}, {duration: 0.65, ease: 'bounceOut'}));
				s.tweens.to(b.rotation, {x: 0, z: 0, y: rand(-6, 6)}, {duration: 1.1, ease: 'cubicOut', delay});
				if (i % 3 === 0) s.later(delay + 0.9, () => S.sfx.tap());
				s.tweens.to(b.scale, {x: 0.001, y: 0.001, z: 0.001}, {duration: 0.4, ease: 'backIn', delay: delay + 2.6});
				s.later(delay + 3.1, () => s.world.remove(b));
			}
			S.sfx.rattle(10);
		}

		/* ---------- every frame ---------- */
		update(dt, t) {
			this.t += dt;
			if (this.toy) return void this.toy.update(dt, t);
			const s = this.stage;
			// the plate turns: dragged, then coasting
			if (!this.orbit) {
				this.yaw += this.spin * dt;
				this.spin *= Math.exp(-dt * (this.done ? 0.4 : 2.5));
			}
			this.base.rotation.y = this.yaw;
			// the view: tilt and zoom glide to where the fingers put them
			s.zoom += (this.zoom - s.zoom) * (1 - Math.exp(-dt * 10));
			s.camLook.copy(this.look);
			s.camBase.copy(this.look).addScaledVector((this._dir || (this._dir = V())).set(0, Math.sin(this.pitch), Math.cos(this.pitch)), this.dist);
			// the arrow bobs over the ghost; the ghost breathes (brighter when the right brick is on its way)
			if (this.arrow && this.arrow.visible) this.arrow.position.y = this.arrowY + Math.abs(Math.sin(t * 4)) * 0.6;
			const near = this.held && this.guided && this.isRight(this.held.part) ? 0.2 : 0;
			const pulse = 0.48 + near + Math.sin(t * 5) * 0.12;
			GHOSTS.forEach((m) => m.isMaterial && (m.opacity = pulse));
			EDGE.opacity = 0.8 + Math.sin(t * 5) * 0.2; // never so faint that the place is lost
			// the tray bricks sway a little, so they look like things to pick up
			this.slots.forEach((sl, i) => {
				if (sl.brick && !s.tweens.isTweening(sl.brick.rotation)) sl.brick.rotation.y = Math.sin(t * 1.4 + i * 1.3) * (this.guided ? 0.22 : 0.1);
			});
			if (this.ring && this.ring.visible) this.ring.rotation.z = t * 1.5;
			// the held brick follows the finger
			if (this.held && this.held.id !== undefined) this.follow(dt);
			// a quiet while: a little help, then a little more
			if (this.guided && !this.done && !this.held && !this.pending) {
				this.idle += dt;
				if (this.idle > this.cfg.hint * (this.help ? 1.6 : 1)) this.hint();
			}
		}

		follow(dt) {
			const h = this.held;
			const b = h.brick;
			const s = this.stage;
			let target;
			// lift the brick a little above the finger so the finger doesn't hide it
			const lift = Math.min(70, s.h * 0.07);
			if (!this.guided) {
				// only look for the spot again when the finger (or the plate) has moved
				const key = h.px + ',' + h.py + ',' + this.yaw.toFixed(3) + ',' + (h.part.rot || 0);
				if (key !== h.key) {
					h.key = key;
					h.spot = this.freeSpot(h.part, h.px, h.py);
				}
				const spot = h.spot;
				if (spot) {
					const pk = spot.part.x + ',' + spot.part.z + ',' + spot.part.y + ',' + (h.part.rot || 0);
					if (pk !== this.previewKey) {
						this.removePreview();
						this.previewKey = pk;
						this.preview = ghostify(BB.brick(spot.part), spot.part.c);
						this.preview.position.set(spot.at.x, spot.at.y, spot.at.z);
						this.base.add(this.preview);
						S.sfx.tap();
					}
					target = V().set(spot.at.x, spot.at.y + 1.4, spot.at.z);
					this.base.localToWorld(target);
				} else {
					this.removePreview();
				}
			} else if (this.isRight(h.part) && this.overPlate(h.px, h.py) && this.nearSpot(h.px, h.py)) {
				// the right brick near its place: it is drawn to the spot (a magnet feeling)
				target = V().set(this.slotAt.x, this.slotAt.y + 1.3, this.slotAt.z);
				this.base.localToWorld(target);
			}
			if (!target) target = s.ground(h.px, h.py - lift, 2.2) || b.position.clone();
			const k = 1 - Math.exp(-dt * 22);
			const ox = b.position.x;
			b.position.lerp(target, k);
			// lean into the movement
			h.vx = (b.position.x - ox) / Math.max(dt, 0.001);
			h.tilt += (clamp(-h.vx * 0.05, -0.5, 0.5) - h.tilt) * k;
			b.rotation.z = h.tilt;
			b.rotation.y += (this.yaw - b.rotation.y) * k * 0.5; // turn to match the plate
		}

		dispose() {
			if (this.toy) this.toy.dispose();
			this.toy = null;
			this.stage.pointer = null;
			this.stage.renderer.domElement.removeEventListener('wheel', this.onWheel);
			this.removePreview();
		}
	};
})();
