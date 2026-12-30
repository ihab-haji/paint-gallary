/* Brick Builder: every finished model becomes a toy.
   BB.Toys.start(play, kind) takes the bricks that were just built and returns the toy:
     {kind, actions: ['horn', ...] (the buttons it wants), act(id), update(dt, t), down/move/up(p), dispose()}
   Most toys are "movers" (one shared behaviour with a few numbers each): touch the table and the car drives there, the duck waddles,
   the robot stomps, the boat sails, the plane flies; gold stars lie around to collect. The rest are one of a kind:
   the rocket (countdown, lift-off, a flight among the stars), the rainbow tower (a xylophone), the house (windows, door, night),
   the apple tree (shake it) and the bridge (walk a friend across the river to the kitten).
   A new toy is one entry in KINDS; a new mover is one line in MOVERS. */
(function () {
	'use strict';
	const BB = window.BB;
	const K = window.Kit3D;
	const T = window.THREE;
	const S = BB.Sound;
	const rand = (a, b) => a + Math.random() * (b - a);
	const clamp = K.clamp;
	const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
	const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
	const AREA = {x: 13, z: 8}; // the part of the table a toy plays on

	/* ---------- shared bits ---------- */
	// lift the built bricks off the plate into their own group, centred on their middle, front = +x; the plate (and the loose bricks) go away
	function take(play, {keep = 0, plate = false} = {}) {
		const s = play.stage;
		const kids = [...play.built.children].slice(keep);
		let x0 = Infinity;
		let x1 = -Infinity;
		let z0 = Infinity;
		let z1 = -Infinity;
		let top = 0;
		kids.forEach((k) => {
			const p = k.userData.part;
			const f = BB.foot(p);
			x0 = Math.min(x0, k.position.x - f.w / 2);
			x1 = Math.max(x1, k.position.x + f.w / 2);
			z0 = Math.min(z0, k.position.z - f.d / 2);
			z1 = Math.max(z1, k.position.z + f.d / 2);
			top = Math.max(top, k.position.y + BB.height(p));
		});
		const cx = (x0 + x1) / 2;
		const cz = (z0 + z1) / 2;
		const root = new T.Group();
		const body = new T.Group();
		root.add(body);
		kids.forEach((k) => {
			body.add(k);
			k.position.x -= cx;
			k.position.z -= cz;
		});
		root.rotation.y = play.yaw;
		root.position.copy(V(cx, 0, cz).applyAxisAngle(V(0, 1, 0), play.yaw));
		s.world.add(root);
		if (!plate) {
			s.tweens.to(play.plate.scale, {x: 0.001, z: 0.001}, {duration: 0.5, ease: 'backIn'});
			s.later(0.5, () => (play.plate.visible = false));
			s.tweens.to(root.position, {y: -play.top}, {duration: 0.35, ease: 'bounceOut', delay: 0.45});
			play.decor.visible = false;
		}

		return {root, body, kids, len: x1 - x0, wide: z1 - z0, top};
	}

	let starGeo = null;

	// a gold star to collect
	let starMat = null;

	function star() {
		if (!starGeo) {
			const sh = new T.Shape();
			for (let i = 0; i < 10; i++) {
				const r = i % 2 ? 0.34 : 0.78;
				const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
				sh[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
			}
			starGeo = new T.ExtrudeGeometry(sh, {depth: 0.2, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 2}).translate(0, 0, -0.1);
			starGeo.userData.shared = true;
		}
		const m = new T.Mesh(starGeo, starMat || (starMat = Object.assign(BB.Look.glow(new T.MeshBasicMaterial({color: '#ffc61a'}), 0.6), {userData: {shared: true}}))); // flat gold that glows: the table's light washes a shiny star out
		m.castShadow = true;
		K.outline(m, 0.07); // gold on pale wood needs its ink line to be seen

		return m;
	}

	// the play mat that rolls out under a toy: grass, a road going round and a crossing, like the rug on a playroom floor
	let matParts = null;

	function playMat() {
		const w = AREA.x * 2 + 4;
		const d = AREA.z * 2 + 4;
		if (!matParts) {
			const tex = K.canvasTex(1024, Math.round((1024 * d) / w), (c) => {
				const W = c.canvas.width;
				const H = c.canvas.height;
				const u = W / w; // pixels in one stud
				const box = (x, y, bw, bh, r) => {
					c.beginPath();
					c.roundRect(x, y, bw, bh, r);
				};
				c.clearRect(0, 0, W, H);
				box(4, 4, W - 8, H - 8, u * 1.6);
				c.fillStyle = '#8fd07a';
				c.fill();
				c.lineWidth = u * 0.3;
				c.strokeStyle = '#ffffff';
				c.setLineDash([u * 0.6, u * 0.5]);
				box(u * 0.7, u * 0.7, W - u * 1.4, H - u * 1.4, u * 1.2);
				c.stroke(); // the stitched edge
				// the road: once round, and one street through the middle
				const road = (dash) => {
					box(u * 3.2, u * 3.2, W - u * 6.4, H - u * 6.4, u * 4);
					c.stroke();
					c.beginPath();
					c.moveTo(u * 3.2, H / 2);
					c.lineTo(W - u * 3.2, H / 2);
					c.stroke();
					c.setLineDash(dash);
				};
				c.setLineDash([]);
				c.lineWidth = u * 3.4;
				c.strokeStyle = '#8b879c';
				road([u * 0.9, u * 0.9]);
				c.lineWidth = u * 0.22;
				c.strokeStyle = '#fff6d8';
				road([]);
				// a pond and some flowers on the grass
				c.fillStyle = '#6cc6f2';
				c.beginPath();
				c.ellipse(W * 0.27, H * 0.31, u * 2.1, u * 1.2, 0, 0, Math.PI * 2);
				c.fill();
				[[0.7, 0.3, '#ff6fae'], [0.76, 0.34, '#ffd23f'], [0.66, 0.36, '#ffffff'], [0.3, 0.7, '#ffd23f'], [0.24, 0.66, '#ff6fae'], [0.72, 0.69, '#ffffff'], [0.78, 0.65, '#ff6fae'], [0.5, 0.31, '#ffffff'], [0.5, 0.7, '#ffd23f']].forEach(([x, y, col]) => {
					c.fillStyle = col;
					for (let i = 0; i < 5; i++) {
						c.beginPath();
						c.arc(W * x + Math.cos(i * 1.257) * u * 0.3, H * y + Math.sin(i * 1.257) * u * 0.3, u * 0.22, 0, Math.PI * 2);
						c.fill();
					}
					c.fillStyle = '#ff9d00';
					c.beginPath();
					c.arc(W * x, H * y, u * 0.17, 0, Math.PI * 2);
					c.fill();
				});
			});
			tex.anisotropy = 8;
			const geo = new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2);
			geo.userData.shared = true;
			matParts = {geo, mat: Object.assign(new T.MeshStandardMaterial({map: tex, color: '#d2d2d2', transparent: true, roughness: 0.95, metalness: 0}), {userData: {shared: true}})}; // a little grey: full white glares under the table lamp
			matParts.mat.userData.shared = true;
		}
		const rug = new T.Mesh(matParts.geo, matParts.mat);
		rug.position.y = 0.04;
		rug.receiveShadow = true;

		return rug;
	}

	// the family's cream cat, as a brick figure
	BB.cat = function () {
		const g = new T.Group();
		const add = (p, x, y, z) => {
			const b = BB.brick(p);
			b.position.set(x, y, z);
			g.add(b);
		};
		add({k: 'b', w: 3, d: 2, h: 3, c: 'tan'}, 0, 0, 0);
		add({k: 'b', w: 2, d: 2, h: 3, c: 'white'}, 0.5, 1.2, 0);
		add({k: 'b', w: 1, d: 1, h: 1, c: 'tan'}, 1, 2.4, -0.5);
		add({k: 'b', w: 1, d: 1, h: 1, c: 'tan'}, 1, 2.4, 0.5);
		add({k: 'b', w: 1, d: 1, h: 3, c: 'tan'}, -1.9, 0.5, 0);
		const dot = (c, r, x, y, z) => {
			const e = new T.Mesh(K.sphere(12), K.mat.toy(c, {rough: 0.2}));
			e.scale.setScalar(r);
			e.position.set(x, y, z);
			g.add(e);
		};
		dot('#2a3a6b', 0.16, 1.52, 2, -0.45);
		dot('#2a3a6b', 0.16, 1.52, 2, 0.45);
		dot('#ff86c4', 0.12, 1.54, 1.7, 0);
		g.scale.setScalar(0.62);

		return g;
	};

	// how a toy tells the page things: stars collected, a goal reached, countdown numbers
	const tell = (play, ev) => play.onEvent(ev);

	function sparkle(play, at, color = '#ffd23f', n = 14) {
		play.fx.parts.emit(at.x, at.y, at.z, n, {shape: 'sparkle', color: [color, '#ffffff'], speed: [2, 5], up: 2, gravity: 5, life: [0.4, 0.8], size: [0.6, 0]});
	}

	// dragging empty space still turns the plate (for the toys that stay on it)
	function turner(play) {
		let o = null;

		return {
			down(p) {
				o = {x: p.x, yaw: play.yaw, moved: false};
			},
			move(p) {
				if (!o) return;
				if (Math.abs(p.x - o.x) > 10) o.moved = true;
				play.yaw = o.yaw + (p.x - o.x) * 0.009;
				play.base.rotation.y = play.yaw;
			},
			up() {
				const tapped = o && !o.moved;
				o = null;

				return tapped;
			}
		};
	}

	function hitOf(play, p, list) {
		const hit = play.ray(p).intersectObjects(list, true)[0];
		if (!hit) return null;
		let o = hit.object;
		while (o && !list.includes(o)) o = o.parent;

		return o;
	}

	/* ---------- movers ---------- */
	// speed (studs a second), turn (radians a second), style of moving, the button, and what the button does
	const MOVERS = {
		drive: {speed: 11, turn: 3.2, style: 'roll', action: 'horn'},
		ride: {speed: 8, turn: 2.2, style: 'roll', action: 'toot', smoke: true},
		waddle: {speed: 5, turn: 5, style: 'hop', action: 'quack'},
		hop: {speed: 6, turn: 5, style: 'hop', action: 'jump'},
		walk: {speed: 4.5, turn: 3.5, style: 'stomp', action: 'roar'},
		sail: {speed: 6, turn: 1.8, style: 'float', action: 'horn'},
		fly: {speed: 12, turn: 2.4, style: 'air', action: 'loop'}
	};

	function mover(play, kind) {
		const o = MOVERS[kind];
		const s = play.stage;
		const fx = play.fx;
		const story = play.story;
		const {root, body, kids, len, top} = take(play);
		const m = play.model;
		const robot = m && m.id === 'robot';
		const action = robot ? 'dance' : m && m.id === 'truck' ? 'siren' : o.action;
		const st = {x: root.position.x, z: root.position.z, h: -play.yaw, v: 0, target: null, held: false, t: 0, got: 0, turn: 0, alt: 0, trick: 0, puff: 0, step: 0};
		const spins = [];
		const props = [];
		const swings = [];
		root.traverse((n) => n.userData.spin && spins.push(n.userData.spin));
		kids.forEach((k) => {
			const p = k.userData.part;
			if (p.prop) props.push(k);
			if (p.swing) swings.push(k);
		});
		const chimney = o.smoke ? kids.filter((k) => k.userData.part.k === 'r').sort((a, b) => b.position.y - a.position.y)[0] : null;
		const extra = new T.Group(); // stars, water, the goal: everything this toy adds to the table
		s.world.add(extra);
		BB.flyTo(s, [V(-AREA.x, 0, -AREA.z), V(AREA.x, 0, -AREA.z), V(-AREA.x, 0, AREA.z), V(AREA.x, 0, AREA.z), V(0, top + 3, 0)], {dir: V(0, 1.25, 1), margin: 0.03, center: true});
		s.setShadowBox(20);
		if (o.style === 'float') {
			// the table becomes a pond
			const water = new T.Mesh(new T.CircleGeometry(27, 64), BB.Look.reflective(new T.MeshPhysicalMaterial({color: '#2aa8e8', roughness: 0.12, metalness: 0, clearcoat: 1, transparent: true, opacity: 0.94}), 1.7, 1));
			water.rotation.x = -Math.PI / 2;
			water.position.y = 0.06;
			water.receiveShadow = true;
			water.scale.setScalar(0.001);
			extra.add(water);
			s.tweens.to(water.scale, {x: 1, y: 1, z: 1}, {duration: 0.9, ease: 'cubicOut', delay: 0.3});
			S.sfx.splash();
		}
		else {
			const rug = playMat();
			rug.scale.setScalar(0.001);
			extra.add(rug);
			s.tweens.to(rug.scale, {x: 1, y: 1, z: 1}, {duration: 0.7, ease: 'backOut', delay: 0.25});
		}
		if (o.style === 'roll') {
			// the engine starts: the headlights come on
			const lamps = BB.Look.headlights(body, kids);
			if (lamps) {
				lamps.scale.setScalar(0.001);
				s.tweens.to(lamps.scale, {x: 1, y: 1, z: 1}, {duration: 0.35, ease: 'backOut', delay: 0.9});
			}
		}
		let shadow = null;
		if (o.style === 'air') {
			shadow = K.blobShadow(len * 0.7, 0.3);
			extra.add(shadow);
		}

		// stars to collect, a few at a time, never under the toy
		const stars = [];
		const place = (g) => {
			for (let i = 0; i < 20; i++) {
				g.position.set(rand(-AREA.x + 1.5, AREA.x - 1.5), 0, rand(-AREA.z + 1.5, AREA.z - 1.5));
				if (Math.hypot(g.position.x - st.x, g.position.z - st.z) > 5 && !stars.some((q) => q !== g && q.position.distanceTo(g.position) < 4)) break;
			}
		};
		for (let i = 0; i < 5; i++) {
			const g = star();
			place(g);
			g.scale.setScalar(0.001);
			s.tweens.to(g.scale, {x: 1, y: 1, z: 1}, {duration: 0.5, ease: 'backOut', delay: 0.9 + i * 0.12});
			extra.add(g);
			stars.push(g);
		}

		// an adventure has somewhere to get to
		let quest = null;
		if (story && story.quest) {
			quest = story.quest(play, extra);
			quest.arrow = play.makeArrow();
			quest.arrow.scale.setScalar(1.4);
			extra.add(quest.arrow);
		}

		const front = (d, y = 0.5) => root.localToWorld(V(d, y, 0));
		const act = () => {
			const tw = s.tweens;
			st.trick = 1;
			s.later(0.9, () => (st.trick = 0));
			if (action === 'horn') S.sfx.horn(o.style === 'float' ? 0.6 : 1);
			if (action === 'toot') {
				S.sfx.toot();
				if (chimney) {
					const c = chimney.getWorldPosition(V());
					fx.parts.emit(c.x, c.y + 1.4, c.z, 14, {shape: 'puff', color: '#ffffff', speed: [1, 3], dir: V(0, 1, 0), spread: 0.5, gravity: -0.6, life: [0.7, 1.2], size: [0.8, 2], alpha: [0.9, 0]});
				}
			}
			if (action === 'siren') S.sfx.siren();
			if (action === 'quack') S.sfx.quack();
			if (action === 'roar') {
				S.sfx.roar();
				s.shake(0.2, 0.5);
				tw.to(body.rotation, {z: {from: 0.35, to: 0}}, {duration: 0.9, ease: 'elasticOut'});
			}
			if (action === 'dance') {
				S.sfx.beep();
				tw.to(body.rotation, {y: {from: 0, to: Math.PI * 2}}, {duration: 0.8, ease: 'cubicInOut'});
				s.later(0.82, () => (body.rotation.y = 0));
			}
			if (action === 'loop') {
				S.sfx.whoosh();
				tw.to(body.rotation, {x: {from: 0, to: Math.PI * 2}}, {duration: 0.9, ease: 'cubicInOut'});
				s.later(0.92, () => (body.rotation.x = 0));
			}
			if (action === 'jump' || action === 'quack' || action === 'horn' || action === 'siren' || action === 'toot') {
				tw.to(body.scale, {x: {from: 1.12, to: 1}, y: {from: 0.86, to: 1}, z: {from: 1.12, to: 1}}, {duration: 0.5, ease: 'elasticOut'});
			}
			if (action === 'jump') {
				S.sfx.boing();
				st.jump = 1;
			}
		};

		const aim = (p) => {
			const g = s.ground(p.x, p.y, 0);
			if (g) st.target = {x: clamp(g.x, -AREA.x, AREA.x), z: clamp(g.z, -AREA.z, AREA.z)};
		};

		return {
			kind,
			actions: [action],
			act,
			goal: quest,
			down(p) {
				if (hitOf(play, p, [root])) return void act();
				st.held = true;
				aim(p);
			},
			move(p) {
				if (st.held) aim(p);
			},
			up() {
				st.held = false;
			},
			update(dt, t) {
				st.t += dt;
				s.active = performance.now(); // a moving toy is "someone playing": keep the picture smooth
				let turn = 0;
				if (st.target) {
					const dx = st.target.x - st.x;
					const dz = st.target.z - st.z;
					const d = Math.hypot(dx, dz);
					if (d > 0.8) {
						const diff = wrap(Math.atan2(dz, dx) - st.h);
						turn = clamp(diff, -o.turn * dt, o.turn * dt);
						st.h += turn;
						st.v += (o.speed * (Math.abs(diff) < 1.1 ? 1 : 0.3) * Math.min(1, d / 3 + 0.3) - st.v) * (1 - Math.exp(-dt * 4));
					} else {
						st.v *= Math.exp(-dt * 8);
						if (!st.held) st.target = null;
					}
				} else {
					st.v *= Math.exp(-dt * 5);
				}
				st.turn += (turn / Math.max(dt, 0.001) - st.turn) * (1 - Math.exp(-dt * 8));
				st.x = clamp(st.x + Math.cos(st.h) * st.v * dt, -AREA.x, AREA.x);
				st.z = clamp(st.z + Math.sin(st.h) * st.v * dt, -AREA.z, AREA.z);
				root.position.x = st.x;
				root.position.z = st.z;
				root.rotation.y = -st.h;
				const go = Math.min(1, Math.abs(st.v) / o.speed);
				const moving = go > 0.12;
				// how each kind of toy moves
				if (o.style === 'roll') {
					spins.forEach((w) => (w.rotation.x -= (st.v * dt) / 0.82));
					body.rotation.x = clamp(st.turn * 0.04, -0.12, 0.12) * go;
					body.position.y = moving ? Math.abs(Math.sin(st.t * 22)) * 0.025 : 0;
					st.puff -= dt * go;
					if (moving && st.puff < 0) {
						st.puff = 0.09;
						const c = chimney ? chimney.getWorldPosition(V()).add(V(0, 1.3, 0)) : front(-len / 2 - 0.2, 0.7);
						fx.parts.emit(c.x, c.y, c.z, 1, {shape: 'puff', color: '#ffffff', speed: [0.3, 0.9], gravity: chimney ? -1.2 : -0.5, life: [0.5, 0.9], size: chimney ? [0.6, 1.6] : [0.35, 0.9], alpha: [0.75, 0]});
					}
				}
				if (o.style === 'hop') {
					const hop = Math.abs(Math.sin(st.t * 9));
					st.jump = Math.max(0, (st.jump || 0) - dt * 1.4);
					body.position.y = hop * 0.4 * go + Math.sin((1 - st.jump) * Math.PI) * (st.jump ? 3 : 0);
					body.rotation.x = Math.sin(st.t * 9) * 0.12 * go;
				}
				if (o.style === 'stomp') {
					const ph = st.t * 6.5;
					body.position.y = Math.abs(Math.sin(ph)) * 0.25 * go;
					body.rotation.x = Math.sin(ph) * 0.09 * go;
					swings.forEach((k) => (k.rotation.z = Math.sin(ph) * 0.7 * k.userData.part.swing * go + (st.trick ? k.userData.part.swing * 1.2 : 0)));
					const stepNo = Math.floor(ph / Math.PI);
					if (moving && stepNo !== st.step) {
						st.step = stepNo;
						S.sfx.stomp();
						const c = front(0, 0.1);
						fx.parts.emit(c.x, 0.1, c.z, 4, {shape: 'puff', color: '#fff6e0', speed: [0.8, 1.6], gravity: 0, drag: 4, life: [0.25, 0.45], size: [0.4, 0.8], alpha: [0.7, 0]});
					}
				}
				if (o.style === 'float') {
					body.position.y = -0.3 + Math.sin(st.t * 2.1) * 0.07;
					body.rotation.z = Math.sin(st.t * 1.6) * 0.035 + go * 0.05;
					body.rotation.x = Math.sin(st.t * 1.3) * 0.03 + clamp(st.turn * 0.05, -0.1, 0.1);
					st.puff -= dt * go;
					if (moving && st.puff < 0) {
						st.puff = 0.07;
						const c = front(-len / 2, 0.1);
						fx.parts.emit(c.x, 0.2, c.z, 2, {shape: 'puff', color: ['#ffffff', '#d8f3ff'], speed: [0.6, 1.8], gravity: 0, drag: 2, life: [0.5, 0.9], size: [0.5, 1.3], alpha: [0.8, 0]});
					}
				}
				if (o.style === 'air') {
					st.alt += ((moving || st.held ? 3.4 : 0.9) - st.alt) * (1 - Math.exp(-dt * 2.5));
					body.position.y = st.alt + Math.sin(st.t * 2.4) * 0.12;
					if (!st.trick) body.rotation.x = clamp(st.turn * 0.25, -0.6, 0.6);
					body.rotation.z = go * -0.06;
					shadow.position.set(st.x, 0.03, st.z);
					shadow.material.opacity = 0.3 - st.alt * 0.04;
				}
				props.forEach((k) => (k.rotation.x += dt * (10 + go * 30)));
				// stars
				stars.forEach((g, i) => {
					g.rotation.set(-0.75, 0, Math.sin(st.t * 2.4 + i) * 0.3); // leaning back to face the high camera, waving
					g.position.y = (o.style === 'air' ? 3.6 : 1) + Math.sin(st.t * 3 + i * 1.7) * 0.18;
					if (g.userData.gone || Math.hypot(g.position.x - st.x, g.position.z - st.z) > 2.1 || (o.style === 'air' && st.alt < 2)) return;
					g.userData.gone = true;
					st.got++;
					S.sfx.star(st.got);
					sparkle(play, g.position);
					s.tweens.to(g.scale, {x: 0.001, y: 0.001, z: 0.001}, {duration: 0.2, ease: 'backIn'});
					tell(play, {type: 'star', n: st.got});
					if (st.got % 5 === 0) {
						S.sfx.fanfare();
						play.brickShower(V(st.x, 2, st.z));
						tell(play, {type: 'cheer'});
					}
					s.later(1.6, () => {
						place(g);
						g.userData.gone = false;
						s.tweens.to(g.scale, {x: 1, y: 1, z: 1}, {duration: 0.45, ease: 'backOut'});
					});
				});
				// the adventure's goal
				if (quest && !quest.done) {
					quest.arrow.position.set(quest.x, quest.y + Math.abs(Math.sin(t * 4)) * 0.7, quest.z);
					if (Math.hypot(quest.x - st.x, quest.z - st.z) < quest.r) {
						quest.done = true;
						quest.arrow.visible = false;
						st.target = null;
						quest.reach(root, body);
						S.sfx.fanfare();
						play.brickShower(V(quest.x, 3, quest.z));
						tell(play, {type: 'quest'});
					}
				}
			},
			dispose() {
				// taken off the table before the stage clears it: what was made for this toy alone (water, shadow) is given back here
				[root, extra].forEach((g) => {
					K.dispose(g);
					s.world.remove(g);
				});
			}
		};
	}

	/* ---------- the rocket: countdown, lift-off, a flight among the stars, and home again ---------- */
	function rocket(play) {
		const s = play.stage;
		const fx = play.fx;
		const {root, body, top} = take(play, {keep: 1, plate: true});
		const base = root.position.clone();
		const st = {mode: 'pad', t: 0, y: 0, x: 0, vx: 0, want: 0, k: 0, got: 0, count: 0};
		const extra = new T.Group();
		s.world.add(extra);
		const stars = [];
		const planets = [];
		// the two views: the launch pad from low down, and the flight from the side (worked out once, then followed by hand)
		const D0 = V(0.5, 0.55, 1).normalize();
		const D1 = V(0, 0.1, 1).normalize();
		const keepB = s.camBase.clone();
		const keepL = s.camLook.clone();
		const dist0 = s.fit([V(-6, 0, -6), V(6, 0, 6), V(0, top + 6, 0), V(-6, 0, 6), V(6, 0, -6)], {dir: D0, margin: 0.06, center: true});
		const look0 = s.camLook.clone();
		const dist1 = s.fit([V(-10, -7, 0), V(10, -7, 0), V(-10, 13, 0), V(10, 13, 0)], {dir: D1, margin: 0.02, center: true});
		const look1 = s.camLook.clone();
		s.camBase.copy(keepB);
		s.camLook.copy(keepL);
		s.tweens.kill(s.camBase);
		const HIGH = 90;
		const camL = keepL.clone();
		const camB = keepB.clone();

		const spawn = (g, y) => g.position.set(rand(-8.5, 8.5), y, 0);
		const launch = () => {
			if (st.mode !== 'pad') return;
			st.mode = 'count';
			st.count = 3;
			st.t = 0;
			tell(play, {type: 'count', n: 3});
			S.sfx.beep(0.8);
		};
		const land = () => {
			if (st.mode !== 'space') return;
			st.mode = 'down';
			st.t = 0;
			st.from = st.y;
		};

		return {
			kind: 'launch',
			actions: ['launch'],
			act: () => (st.mode === 'space' ? land() : launch()),
			down(p) {
				if (st.mode === 'pad') return void launch();
				st.held = true;
				st.want = ((p.x / s.w) * 2 - 1) * 9;
			},
			move(p) {
				if (st.held) st.want = ((p.x / s.w) * 2 - 1) * 9;
			},
			up() {
				st.held = false;
			},
			update(dt, t) {
				st.t += dt;
				s.active = performance.now();
				if (st.mode === 'count' && st.t > 0.85) {
					st.t = 0;
					st.count--;
					tell(play, {type: 'count', n: st.count});
					if (st.count > 0) {
						S.sfx.beep(0.8 + (3 - st.count) * 0.15);
					} else {
						st.mode = 'up';
						S.sfx.blastoff();
						s.shake(0.3, 1.4);
						tell(play, {type: 'cheer'});
					}
				}
				if (st.mode === 'count') {
					const c = root.localToWorld(V(rand(-1, 1), 0.6, rand(-1, 1)));
					fx.parts.emit(c.x, c.y, c.z, 1, {shape: 'puff', color: '#ffffff', speed: [1, 2.5], gravity: -0.2, drag: 2, life: [0.5, 0.9], size: [0.6, 1.5], alpha: [0.8, 0]});
				}
				if (st.mode === 'up') {
					st.y = Math.min(HIGH, Math.pow(st.t, 2.3) * 3.4);
					if (st.y >= HIGH) {
						st.mode = 'space';
						st.t = 0;
						for (let i = 0; i < 5; i++) {
							const g = star();
							spawn(g, HIGH + 6 + i * 5);
							extra.add(g);
							stars.push(g);
						}
						[['#ff8a3c', 3.2], ['#7ad0ff', 2.2], ['#d6a3ff', 4]].forEach(([c, r], i) => {
							const pl = new T.Mesh(K.sphere(32), K.mat.toy(c, {rough: 0.6, coat: 0.2}));
							pl.scale.setScalar(r);
							pl.position.set(rand(-16, 16), HIGH + 14 + i * 16, -18 - i * 6);
							extra.add(pl);
							planets.push(pl);
						});
					}
				}
				if (st.mode === 'space') {
					st.y = HIGH + Math.sin(st.t * 1.3) * 0.4;
					stars.forEach((g, i) => {
						g.position.y -= dt * 6;
						g.rotation.y = t * 2 + i;
						if (!g.userData.gone && Math.abs(g.position.x - st.x) < 1.9 && Math.abs(g.position.y - (st.y + 2.5)) < 2.6) {
							g.userData.gone = true;
							st.got++;
							S.sfx.star(st.got);
							sparkle(play, g.position);
							g.visible = false;
							tell(play, {type: 'star', n: st.got});
							if (st.got % 5 === 0) tell(play, {type: 'cheer'});
						}
						if (g.position.y < HIGH - 9) {
							spawn(g, HIGH + 15);
							g.visible = true;
							g.userData.gone = false;
						}
					});
					planets.forEach((pl) => {
						pl.position.y -= dt * 1.6;
						pl.rotation.y += dt * 0.2;
						if (pl.position.y < HIGH - 22) pl.position.set(rand(-16, 16), HIGH + 26, pl.position.z);
					});
					if (st.t > 40) land(); // a long trip: time to come home (it can fly again)
				}
				if (st.mode === 'down') {
					const k = Math.min(1, st.t / 3.2);
					st.y = st.from * (1 - K.ease.cubicInOut(k));
					st.want = 0;
					if (k >= 1) {
						st.mode = 'pad';
						st.y = 0;
						S.sfx.snap(1.2);
						s.shake(0.12, 0.3);
						stars.concat(planets).forEach((g) => extra.remove(g));
						stars.length = planets.length = 0;
						tell(play, {type: 'landed'});
					}
				}
				// steering: only up in space
				const want = st.mode === 'space' ? st.want : 0;
				const ox = st.x;
				st.x += (want - st.x) * (1 - Math.exp(-dt * 6));
				st.vx = (st.x - ox) / Math.max(dt, 0.001);
				root.position.set(base.x + st.x, base.y + st.y, base.z);
				body.rotation.z = clamp(-st.vx * 0.03, -0.4, 0.4);
				if (st.mode === 'up' || st.mode === 'down') root.rotation.y += dt * 2.5;
				// fire and smoke
				if (st.mode === 'up' || st.mode === 'space' || st.mode === 'down') {
					const c = root.localToWorld(V(0, 0.5, 0));
					fx.parts.emit(c.x, c.y, c.z, st.mode === 'space' ? 2 : 3, {shape: 'glow', color: ['#ffd23f', '#ff8a1e', '#ff4a2a'], dir: V(0, -1, 0), spread: 0.35, speed: [3, 6], gravity: 0, life: [0.2, 0.4], size: [0.9, 0.2]});
					if (st.y < 25) fx.parts.emit(c.x, c.y - 0.3, c.z, 1, {shape: 'puff', color: '#ffffff', speed: [1, 2.5], gravity: -0.3, drag: 2, life: [0.6, 1], size: [0.7, 1.8], alpha: [0.8, 0]});
				}
				// the sky turns to night on the way up; the camera goes with the rocket
				st.k += ((st.y > 4 ? 1 : 0) - st.k) * (1 - Math.exp(-dt * 1.6));
				BB.table.night(clamp(st.y / 45, 0, 1));
				const k = st.k;
				const l = (this._l || (this._l = V())).copy(look0).lerp(look1, k);
				l.y += st.y;
				const d = (this._d || (this._d = V())).copy(D0).lerp(D1, k).normalize();
				const e = 1 - Math.exp(-dt * 4);
				camL.lerp(l, e);
				camB.lerp(l.clone().addScaledVector(d, dist0 + (dist1 - dist0) * k), e);
				s.camLook.copy(camL);
				s.camBase.copy(camB);
				s.zoom += (1 - s.zoom) * e;
			},
			dispose() {
				BB.table.night(0);
				[root, extra].forEach((g) => {
					K.dispose(g);
					s.world.remove(g);
				});
			}
		};
	}

	/* ---------- the rainbow tower: a xylophone ---------- */
	function tower(play) {
		const s = play.stage;
		const bricks = [...play.built.children].sort((a, b) => a.position.y - b.position.y);
		const turn = turner(play);
		const ring = (i, at = 0) => s.later(at, () => {
			const b = bricks[i];
			if (!b) return;
			const y = b.userData.y0 ?? (b.userData.y0 = b.position.y);
			S.sfx.note(i);
			s.tweens.to(b.position, {y: {from: y + 0.55, to: y}}, {duration: 0.5, ease: 'bounceOut'});
			s.tweens.to(b.scale, {x: {from: 1.12, to: 1}, z: {from: 1.12, to: 1}}, {duration: 0.4, ease: 'elasticOut'});
			sparkle(play, b.getWorldPosition(V()).add(V(0, 1, 0)), BB.COLORS[b.userData.part.c], 8);
		});
		bricks.forEach((b, i) => ring(i, 0.15 + i * 0.16));
		let n = 0;

		return {
			kind: 'wiggle',
			actions: ['tune'],
			act() {
				// a little tune, up and down the tower
				[0, 0, 4, 4, 5, 5, 4, 3, 3, 2, 2, 1, 1, 0].forEach((i, k) => ring(Math.min(i, bricks.length - 1), k * 0.3));
			},
			down(p) {
				const b = hitOf(play, p, bricks);
				if (!b) return void turn.down(p);
				ring(bricks.indexOf(b));
				tell(play, {type: 'star', n: ++n});
			},
			move: (p) => turn.move(p),
			up: () => void turn.up(),
			update() {},
			dispose() {}
		};
	}

	/* ---------- the house: windows, the door, day and night ---------- */
	function house(play) {
		const s = play.stage;
		const fx = play.fx;
		const kids = [...play.built.children];
		const turn = turner(play);
		const st = {night: 0, want: 0, n: 0};
		const windows = kids.filter((k) => k.userData.part.c === 'glass');
		const doors = kids.filter((k) => k.userData.part.c === 'brown');
		const chimney = kids[kids.length - 1];
		windows.forEach((w) => {
			const m = new T.MeshPhysicalMaterial({color: '#fff1b8', emissive: new T.Color('#ffc94a'), emissiveIntensity: 0, roughness: 0.1, clearcoat: 0.6, transparent: true, opacity: 0.85});
			w.traverse((n) => n.isMesh && (n.material = m));
			w.userData.lamp = m;
			w.userData.on = false;
		});
		const light = (w, on, at = 0) => {
			w.userData.on = on;
			s.tweens.to(w.userData.lamp, {emissiveIntensity: on ? 3 : 0}, {duration: 0.35, delay: at});
		};
		windows.forEach((w, i) => light(w, true, 0.4 + i * 0.25));
		s.later(0.5, () => S.sfx.ding());
		// someone lives here: knock on the door and they come out to wave
		const friend = BB.Buddy ? BB.Buddy.standee() : null;
		if (friend) {
			friend.position.set(0, play.top, 0);
			friend.scale.setScalar(0.001);
			play.base.add(friend);
		}
		let out = false;
		const knock = () => {
			S.sfx.knock();
			if (!friend || out) return;
			out = true;
			const tw = s.tweens;
			friend.scale.setScalar(1);
			tw.to(friend.position, {z: 4.2}, {duration: 0.5, ease: 'backOut', delay: 0.45});
			s.later(1, () => {
				S.sfx.pop();
				tw.to(friend.position, {y: {from: play.top + 1.4, to: play.top}}, {duration: 0.5, ease: 'bounceOut'});
				tell(play, {type: 'cheer'});
			});
			s.later(4, () => tw.to(friend.position, {z: 0}, {duration: 0.4, ease: 'backIn'}));
			s.later(4.45, () => {
				friend.scale.setScalar(0.001);
				out = false;
			});
		};

		return {
			kind: 'lights',
			actions: ['night'],
			act() {
				st.want = st.want ? 0 : 1;
				S.sfx.swish();
				windows.forEach((w, i) => light(w, true, i * 0.1));
			},
			down(p) {
				const b = hitOf(play, p, kids);
				if (!b) return void turn.down(p);
				if (windows.includes(b)) {
					light(b, !b.userData.on);
					S.sfx.ding();
					tell(play, {type: 'star', n: ++st.n});
				} else if (doors.includes(b)) {
					knock();
				} else {
					play.wiggle(b);
					S.sfx.tap();
				}
			},
			move: (p) => turn.move(p),
			up: () => void turn.up(),
			update(dt) {
				st.night += (st.want - st.night) * (1 - Math.exp(-dt * 2));
				BB.table.night(st.night * 0.85);
				if (st.night > 0.02 && st.night < 0.98) s.active = performance.now();
				// smoke from the chimney
				if (Math.random() < dt * 2.4) {
					const c = chimney.getWorldPosition(V());
					fx.parts.emit(c.x, c.y + 1.4, c.z, 1, {shape: 'puff', color: ['#ffffff', '#eef2f6'], dir: V(0.2, 1, 0), spread: 0.15, speed: [0.6, 1], gravity: -0.4, drag: 0.6, life: [1.4, 2], size: [0.4, 1.4], alpha: [0.85, 0]});
				}
			},
			dispose() {
				BB.table.night(0);
			}
		};
	}

	/* ---------- the apple tree: shake it and the apples fall (they grow back) ---------- */
	function tree(play) {
		const s = play.stage;
		const kids = [...play.built.children];
		const apples = kids.filter((k) => k.userData.part.k === 'r' && k.userData.part.c === 'red');
		const turn = turner(play);
		let n = 0;
		apples.forEach((a) => (a.userData.home = a.position.clone()));
		const fall = (a, at = 0) => {
			if (a.userData.down) return;
			a.userData.down = true;
			const tw = s.tweens;
			const ang = Math.atan2(a.userData.home.z, a.userData.home.x) + rand(-0.4, 0.4);
			const r = rand(4.2, 6);
			tw.to(a.position, {x: Math.cos(ang) * r, z: Math.sin(ang) * r}, {duration: 0.7, ease: 'quadOut', delay: at});
			tw.to(a.position, {y: play.top - 0.2}, {duration: 0.7, ease: 'bounceOut', delay: at});
			s.later(at + 0.35, () => {
				S.sfx.tap();
				tell(play, {type: 'star', n: ++n});
			});
			s.later(at + 2.8, () => {
				a.position.copy(a.userData.home);
				a.userData.down = false;
				tw.to(a.scale, {x: {from: 0.001, to: 1}, y: {from: 0.001, to: 1}, z: {from: 0.001, to: 1}}, {duration: 0.5, ease: 'backOut'});
				S.sfx.pop();
			});
		};
		const shake = (all) => {
			S.sfx.rattle(5);
			s.tweens.to(play.built.rotation, {z: {from: 0.09, to: 0}}, {duration: 0.7, ease: 'elasticOut'});
			const up = apples.filter((a) => !a.userData.down);
			(all ? up : up.slice(0, 1)).forEach((a, i) => fall(a, i * 0.12));
		};

		return {
			kind: 'grow',
			actions: ['shake'],
			act: () => shake(true),
			down(p) {
				if (hitOf(play, p, kids)) shake(false);
				else turn.down(p);
			},
			move: (p) => turn.move(p),
			up: () => void turn.up(),
			update() {},
			dispose() {
				play.built.rotation.z = 0;
			}
		};
	}

	/* ---------- the bridge: walk a friend across the river to the kitten ---------- */
	const BANK = 6.1; // how far from the river's middle the friend and the kitten stand: on the plate, just past the bridge's ends
	function bridge(play) {
		const s = play.stage;
		const turn = turner(play);
		const props = play.sceneProps || BB.Toys.scenes.river(play);
		const who = props.friend;
		const deck = play.top + 4 * BB.PLATE; // the top of the bridge deck
		const height = (x) => play.top + (deck - play.top) * clamp((5.7 - Math.abs(x)) / 1.6, 0, 1);
		const st = {x: who.position.x, want: null, side: -1, n: 0, t: 0};

		return {
			kind: 'cross',
			actions: ['jump'],
			act() {
				S.sfx.boing();
				s.tweens.to(who.scale, {y: {from: 1.3, to: 1}}, {duration: 0.5, ease: 'elasticOut'});
				st.jump = 1;
			},
			down(p) {
				const at = play.plateAt(p.x, p.y);
				if (!at || Math.abs(at.z) > 9 || Math.abs(at.x) > 11) return void turn.down(p);
				st.want = clamp(at.x, -BANK, BANK);
				st.held = true;
			},
			move(p) {
				if (!st.held) return void turn.move(p);
				const at = play.plateAt(p.x, p.y);
				if (at) st.want = clamp(at.x, -BANK, BANK);
			},
			up() {
				st.held = false;
				turn.up();
			},
			update(dt, t) {
				st.t += dt;
				let v = 0;
				if (st.want !== null) {
					const d = st.want - st.x;
					v = clamp(d * 4, -5, 5);
					st.x += v * dt;
					if (Math.abs(d) < 0.1 && !st.held) st.want = null;
					s.active = performance.now();
				}
				st.jump = Math.max(0, (st.jump || 0) - dt * 1.6);
				who.position.set(st.x, height(st.x) + Math.abs(Math.sin(st.t * 9)) * 0.3 * Math.min(1, Math.abs(v) / 2) + Math.sin((1 - st.jump) * Math.PI) * (st.jump ? 1.6 : 0), 0);
				who.rotation.z = Math.sin(st.t * 9) * 0.08 * Math.min(1, Math.abs(v) / 2);
				props.cat.position.y = play.top + Math.abs(Math.sin(t * 3)) * (st.side > 0 ? 0.5 : 0.12);
				// reaching the other bank: the kitten is happy (and then it wants to go back the other way)
				const side = st.x > 5.8 ? 1 : st.x < -5.8 ? -1 : 0;
				if (side && side !== st.side) {
					st.side = side;
					S.sfx.star(++st.n);
					tell(play, {type: 'star', n: st.n});
					if (side > 0) {
						const c = props.cat.getWorldPosition(V()).add(V(0, 2, 0));
						play.fx.parts.emit(c.x, c.y, c.z, 10, {shape: 'heart', color: ['#ff5d8f', '#ff9ec0'], speed: [1, 2.4], up: 2.5, gravity: -1, life: [0.9, 1.5], size: [0.7, 1.1], alpha: [1, 0]});
						S.sfx.fanfare();
						tell(play, {type: st.n === 1 ? 'quest' : 'cheer'});
					}
				}
			},
			dispose() {}
		};
	}

	/* ---------- the places a story happens in ---------- */
	BB.Toys = {
		start(play, kind) {
			if (MOVERS[kind]) return mover(play, kind);
			const make = {launch: rocket, wiggle: tower, lights: house, grow: tree, cross: bridge}[kind];

			return make ? make(play) : mover(play, 'hop');
		},
		movers: MOVERS,
		scenes: {
			// a river across the plate, a friend on this bank, the kitten on the other
			river(play) {
				const g = new T.Group();
				const n = play.N;
				const water = new T.Mesh(K.rbox(4, 0.16, n, 0.06), BB.Look.reflective(new T.MeshPhysicalMaterial({color: '#1aa7e8', roughness: 0.1, clearcoat: 1, transparent: true, opacity: 0.9}), 1.5, 1));
				water.position.set(0, play.top + 0.1, 0);
				water.receiveShadow = true;
				g.add(water);
				const friend = BB.Buddy ? BB.Buddy.standee() : new T.Group();
				friend.position.set(-BANK, play.top, 0);
				const cat = BB.cat();
				cat.position.set(BANK, play.top, 2.6); // beside the way, so that the friend can come and stand next to it
				cat.rotation.y = Math.PI;
				g.add(friend, cat);
				play.base.add(g);

				return {group: g, friend, cat};
			}
		},
		// what an adventure asks for once the model is built: somewhere to go, and what happens there
		quests: {
			// the kitten is stuck up a tree: drive the fire truck to it
			rescue(play, extra) {
				const tree = BB.buildModel(BB.MODELS.find((m) => m.id === 'tree'), {plate: false});
				tree.scale.setScalar(0.62);
				tree.position.set(10, 0, -5);
				const cat = BB.cat();
				cat.position.set(10, 5.1, -5);
				extra.add(tree, cat);

				return {x: 10, z: -2, y: 7.5, r: 3.4, reach(root) {
					const s = play.stage;
					const to = root.position.clone();
					s.tweens.to(cat.position, {x: to.x, z: to.z}, {duration: 0.7, ease: 'quadInOut'});
					s.tweens.to(cat.position, {y: {from: 7, to: 0}}, {duration: 0.7, ease: 'bounceOut'});
					S.sfx.boing();
					s.later(0.8, () => {
						const c = cat.position;
						play.fx.parts.emit(c.x, 2.5, c.z, 10, {shape: 'heart', color: ['#ff5d8f', '#ff9ec0'], speed: [1, 2.4], up: 2.5, gravity: -1, life: [0.9, 1.5], size: [0.7, 1.1], alpha: [1, 0]});
					});
				}};
			},
			// sail to the island where the treasure is
			island(play, extra) {
				const isle = new T.Mesh(K.cylinder(3.4, 3.9, 0.7, 40), K.mat.toy('#f2d58c', {rough: 0.8, coat: 0}));
				isle.position.set(9.5, 0.3, -4.5);
				isle.receiveShadow = true;
				const palm = BB.buildModel(BB.MODELS.find((m) => m.id === 'tree'), {plate: false});
				palm.scale.setScalar(0.4);
				palm.position.set(10.3, 0.65, -5.4);
				const chest = BB.brick({k: 'b', w: 2, d: 2, h: 3, c: 'orange'});
				chest.position.set(8.4, 0.65, -3.6);
				extra.add(isle, palm, chest);

				return {x: 7.2, z: -2.2, y: 4.5, r: 3, reach() {
					const s = play.stage;
					s.tweens.to(chest.position, {y: {from: 2.4, to: 0.65}}, {duration: 0.6, ease: 'bounceOut'});
					for (let i = 0; i < 5; i++) s.later(i * 0.15, () => {
						S.sfx.star(i + 1);
						sparkle(play, V(8.4, 2.2, -3.6));
					});
				}};
			}
		}
	};
})();
