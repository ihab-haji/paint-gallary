/* Balloon Panic: PlayerManager and the buddies.
   A Buddy is a 3D toy puppet animated in code every frame: it breathes, blinks, follows the balloon with
   its eyes and head, reaches for it with both arms, and acts out every feeling in the game: panic, laughing,
   shock, crying, dancing, celebrating, hiding and jumping.
     buddy.setBase(name)            the feeling it settles into (idle, worry, panic...)
     buddy.setExpr(name, seconds)   a feeling for a moment
     buddy.jump() .dance() .hide() .spin() .fall() .knock() .throwAt() .tease()
   Players stands the buddies on their podiums and answers "who is next?" and "who was tapped?". */
(function () {
	'use strict';
	const BP = (window.BP = window.BP || {});
	const K = window.Kit3D;
	const T = window.THREE;
	const lerp = (a, b, t) => a + (b - a) * t;
	const DOWN = new T.Vector3(0, -1, 0);

	// what a face does for each feeling. brow: + worried (inner ends up), - cheeky; arms: how the arms are held
	const EXPR = {
		idle: {eye: 'open', mouth: 'smile'},
		happy: {eye: 'happy', mouth: 'open', raise: 2},
		worry: {eye: 'open', mouth: 'o', brow: 0.32, raise: 4, wide: 1.1},
		panic: {eye: 'open', mouth: 'panic', brow: 0.5, raise: 8, wide: 1.3, pupil: 0.62, shake: 2.6},
		terror: {eye: 'open', mouth: 'wail', brow: 0.6, raise: 11, wide: 1.45, pupil: 0.45, shake: 4.5},
		shock: {eye: 'open', mouth: 'o', brow: 0.2, raise: 12, wide: 1.5, pupil: 0.42},
		cry: {eye: 'squeeze', mouth: 'wail', brow: 0.55, raise: 3, tears: true, bob: 0.6},
		laugh: {eye: 'happy', mouth: 'open', raise: 3, bob: 1},
		cheer: {eye: 'happy', mouth: 'open', raise: 3, arms: 'up'},
		tease: {eye: 'open', mouth: 'tongue', brow: -0.3, raise: 1, wink: true},
		smug: {eye: 'open', mouth: 'grin', brow: -0.34, raise: 0, lid: 0.62},
		hide: {eye: 'squeeze', mouth: 'panic', brow: 0.4, arms: 'cover'},
		dizzy: {eye: 'squeeze', mouth: 'o', brow: 0.2, raise: 4, sway: 1},
		sad: {eye: 'open', mouth: 'o', brow: 0.5, raise: 2, lid: 0.7}
	};
	const OPEN_BEAK = {open: 1, o: 1, panic: 1, wail: 1, tongue: 1};

	let GLOW = null;

	function glowDisc(color) {
		if (!GLOW) {
			GLOW = K.canvasTex(128, 128, (c) => {
				const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
				g.addColorStop(0, 'rgba(255,255,255,.9)');
				g.addColorStop(0.55, 'rgba(255,255,255,.35)');
				g.addColorStop(1, 'rgba(255,255,255,0)');
				c.fillStyle = g;
				c.fillRect(0, 0, 128, 128);
			});
		}
		const m = new T.Mesh(new T.PlaneGeometry(2.4, 2.4), new T.MeshBasicMaterial({map: GLOW, color, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false, opacity: 0.5}));
		m.rotation.x = -Math.PI / 2;
		m.position.y = 0.02;
		m.renderOrder = 2;

		return m;
	}

	class Buddy {
		constructor(game, {sp, idx = 0, person = null, seat, bot = false, scale = 1, faceCam = false}) {
			const A = BP.Art;
			this.game = game;
			this.stage = game.stage;
			this.sp = sp;
			this.spec = A.SPECIES[sp];
			this.idx = idx;
			this.bot = bot;
			this.seat = seat;
			this.scale = scale;
			this.phase = Math.random() * 10;
			this.obj = null; // what it is holding
			this.incoming = null; // what is flying towards it
			const rig = (this.rig = A.buddy(sp));
			this.root = rig.root;
			this.root.position.set(seat.x, 0.16, seat.z);
			this.root.scale.setScalar(scale);
			// turn toward the middle, but always show the face to the people holding the iPad
			const fx = faceCam ? 0 : seat.dir.x * 0.6;
			const fz = faceCam ? 1 : seat.dir.z * 0.6 + 0.8;
			this.yaw = Math.atan2(fx, fz);
			this.root.rotation.y = this.yaw;
			game.stage.world.add(this.root);
			this.blob = K.blobShadow(0.95, 0.3);
			this.blob.position.set(seat.x, 0.17, seat.z);
			game.stage.world.add(this.blob);
			this.over = []; // paint, wigs and hats from the last pop
			// feelings and moves
			this.base = 'idle';
			this.tmp = null;
			this.tmpT = 0;
			this.act = null;
			this.actT = 0;
			this.actDur = 1;
			this.blink = 1 + Math.random() * 3;
			this.wide = 1;
			this.earKick = 0;
			this.kx = 0;
			this.kz = 0;
			this.tilt = 0;
			this.look = null;
			this.lookT = 0;
			this.tearT = 0;
			this.teaseI = Math.floor(Math.random() * 5);
			this.teaseAt = 0;
			this.shield = null;
			this.armDir = [new T.Vector3(-0.25, -1, 0.05).normalize(), new T.Vector3(0.25, -1, 0.05).normalize()];
			this.tmpV = new T.Vector3();
			this.eyeV = new T.Vector3();
			this.armV = new T.Vector3();
			this.headYaw = 0;
			this.headPitch = 0;
			this.setPerson(person);
		}

		// which seat (colour) this buddy plays for; null = nobody picked it yet
		setPerson(person) {
			this.person = person;
			this.color = person ? person.color : '#ffffff';
			this.tint = BP.Art.num(this.color);
			this.rig.scarf.visible = !!person;
			if (person) this.rig.scarfMat.color.set(person.color);
		}

		// the middle of the buddy: what you tap, and where effects happen (world point)
		get mid() {
			return new T.Vector3(this.seat.x + this.kx, 0.16 + 0.58 * this.scale, this.seat.z + this.kz);
		}

		get face() {
			return this.rig.H.getWorldPosition(new T.Vector3());
		}

		get busy() {
			return !!(this.obj || this.incoming);
		}

		setBase(name) {
			this.base = name;
		}

		setExpr(name, seconds = 1) {
			this.tmp = name;
			this.tmpT = seconds;
		}

		start(act, seconds) {
			this.act = act;
			this.actT = 0;
			this.actDur = seconds;
		}

		jump(height = 0.2, seconds = 0.46) {
			if (this.act === 'spin' || this.act === 'fall') return;
			this.jumpH = height;
			this.start('jump', seconds);
			this.earKick = 0.5;
		}

		dance(seconds = 1.6) {
			this.start('dance', seconds);
		}

		hide(seconds = 1.2) {
			this.start('hide', seconds);
			this.setExpr('hide', seconds);
		}

		spin(seconds = 1.5) {
			this.start('spin', seconds);
		}

		// stiff as a board, then timber!
		fall(seconds = 2) {
			this.start('fall', seconds);
		}

		// pushed back by a pop, then springs home
		knock(dx, dz) {
			const tw = this.stage.tweens;
			tw.kill(this);
			this.kx = dx;
			this.kz = dz;
			tw.to(this, {kx: 0, kz: 0}, {duration: 0.7, ease: 'elasticOut'});
			this.earKick = 0.8;
		}

		throwAt(p) {
			this.throwTo = p.clone ? p.clone() : new T.Vector3(p.x, p.y, p.z);
			this.start('throw', 0.32);
		}

		// caught it! a little hop; the later the catch, the bigger the fright
		caught(stage) {
			this.jump(stage > 2 ? 0.16 : 0.09, 0.3);
			if (stage > 2) {
				this.setExpr('shock', 0.5);
				BP.Sound.sfx.gasp(this.spec.pitch);
			} else {
				this.setExpr('happy', 0.45);
			}
		}

		// a different silly move every time; returns its name
		tease() {
			const kind = ['tongue', 'dance', 'jump', 'hide', 'laugh'][this.teaseI++ % 5];
			const S = BP.Sound.sfx;
			if (kind === 'tongue') {
				this.setExpr('tease', 1);
				this.tilt = 0.22;
				S.raspberry();
			} else if (kind === 'dance') {
				this.dance(1.3);
				this.setExpr('cheer', 1.3);
				S.cheer();
			} else if (kind === 'jump') {
				this.jump(0.32, 0.55);
				this.setExpr('happy', 0.8);
				S.yip(this.spec.pitch);
			} else if (kind === 'hide') {
				this.hide(1.1);
				S.gasp(this.spec.pitch);
			} else {
				this.setExpr('laugh', 1.2);
				S.laugh(this.spec.pitch);
			}

			return kind;
		}

		glance(p, seconds = 0.9) {
			this.look = p;
			this.lookT = seconds;
		}

		/* ---------- things that land on the head after a pop ---------- */
		// at: [azimuth, elevation, lift] on the head; o: {scale, roll}
		wear(obj, at, {scale = 1, roll = 0} = {}) {
			const R = this.spec.head;
			const [az, el, lift = 0] = at;
			const d = new T.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
			const n = new T.Vector3(d.x / R[0], d.y / R[1], d.z / R[2]).normalize();
			obj.position.set(R[0] * d.x, R[1] * d.y, R[2] * d.z).addScaledVector(n, lift);
			obj.lookAt(obj.position.clone().add(n));
			if (roll) obj.rotateZ(roll);
			this.rig.H.add(obj);
			obj.scale.setScalar(0.05);
			this.stage.tweens.to(obj.scale, {x: scale, y: scale, z: scale}, {duration: 0.42, ease: 'backOut'});
			this.over.push(obj);

			return obj;
		}

		// tidy up before the next round
		clean() {
			this.over.forEach((o) => this.stage.tweens.to(o.scale, {x: 0.001, y: 0.001, z: 0.001}, {duration: 0.2, ease: 'backIn', onComplete: () => {
				if (o.parent) o.parent.remove(o);
				K.dispose(o);
			}}));
			this.over = [];
			this.wideBoost = 0;
			if (this.act === 'spin' || this.act === 'fall' || this.act === 'dance') this.act = null;
			this.tmpT = 0;
		}

		giveShield() {
			if (this.shield) return;
			this.shield = BP.Art.shieldBubble();
			this.root.add(this.shield);
			this.shield.scale.setScalar(0.1);
			this.stage.tweens.to(this.shield.scale, {x: 0.8, y: 0.8, z: 0.8}, {duration: 0.5, ease: 'backOut'});
		}

		popShield() {
			const s = this.shield;
			if (!s) return;
			this.shield = null;
			this.stage.tweens.to(s.scale, {x: 1.3, y: 1.3, z: 1.3}, {duration: 0.26});
			this.stage.tweens.to(s.material, {opacity: 0}, {duration: 0.26, onComplete: () => {
				this.root.remove(s);
				K.dispose(s);
			}});
		}

		// where a hand is right now, in the world (the balloon's string ends here)
		hand(side) {
			const arm = this.rig.arms[side < 0 ? 0 : 1];

			return arm.localToWorld(this.tmpV.set(0, -0.27, 0)).clone();
		}

		// point an arm toward a direction (in the buddy's own space), smoothly
		aimArm(i, dir, dt) {
			const cur = this.armDir[i];
			cur.lerp(dir.normalize(), Math.min(1, dt * 16)).normalize();
			this.rig.arms[i].quaternion.setFromUnitVectors(DOWN, cur);
		}

		update(dt, t) {
			const rig = this.rig;
			if (this.tmpT > 0) this.tmpT -= dt;
			const name = this.tmpT > 0 ? this.tmp : this.base;
			const E = EXPR[name] || EXPR.idle;
			const tt = t + this.phase;
			// a new feeling arrives with a little squash of the whole head, so faces never just switch
			if (name !== this.shownExpr) {
				this.shownExpr = name;
				this.facePop = 1;
			}
			this.facePop = (this.facePop || 0) * Math.pow(0.0006, dt);

			/* the move it is doing */
			let yOff = 0;
			let sx = 1;
			let sy = 1 + Math.sin(tt * 2.3) * 0.014; // breathing
			let roll = Math.sin(tt * 1.1) * 0.012;
			let pitch = 0;
			let yaw = 0;
			let arms = E.arms || (this.obj ? 'hold' : 'hang');
			if (this.act) {
				this.actT += dt;
				const p = Math.min(1, this.actT / this.actDur);
				if (this.act === 'jump') {
					yOff = Math.sin(p * Math.PI) * this.jumpH;
					const squash = p < 0.15 ? p / 0.15 : p > 0.85 ? (1 - p) / 0.15 : 0;
					const air = Math.sin(p * Math.PI);
					sx = 1 + squash * 0.1 - air * 0.06;
					sy = 1 - squash * 0.12 + air * 0.08;
					if (!this.obj) arms = 'up';
				} else if (this.act === 'dance') {
					roll = Math.sin(this.actT * 11) * 0.18;
					yaw = Math.sin(this.actT * 5.5) * 0.35;
					yOff = Math.abs(Math.sin(this.actT * 11)) * 0.07;
					if (!this.obj) arms = 'wave';
				} else if (this.act === 'hide') {
					const d = Math.min(1, p * 6, (1 - p) * 6);
					sy = 1 - d * 0.32;
					sx = 1 + d * 0.14;
					arms = 'cover';
				} else if (this.act === 'spin') {
					yaw = p * Math.PI * 2 * 4;
					yOff = Math.sin(p * Math.PI) * 0.14;
					arms = 'up';
				} else if (this.act === 'fall') {
					const d = p < 0.3 ? 0 : p < 0.5 ? (p - 0.3) / 0.2 : p < 0.8 ? 1 : (1 - p) / 0.2;
					pitch = -d * d * 1.3;
					arms = 'stiff';
				} else if (this.act === 'throw') {
					arms = 'throw';
					sx = 1 + Math.sin(p * Math.PI) * 0.06;
				}
				if (p >= 1) {
					if (this.act === 'spin') this.setExpr('dizzy', 1.6);
					this.act = null;
				}
			}
			if (E.bob) yOff += Math.abs(Math.sin(tt * 13)) * 0.03 * E.bob;
			if (E.sway) roll += Math.sin(tt * 6) * 0.14;
			const shake = E.shake || 0;
			const jx = shake ? (Math.sin(tt * 58) + Math.sin(tt * 36.4)) * shake * 0.0028 : 0; // a shiver, not a flicker
			this.root.position.set(this.seat.x + this.kx + jx, 0.16 + yOff, this.seat.z + this.kz);
			this.root.rotation.y = this.yaw + yaw;
			rig.g.scale.set(sx, sy, sx);
			rig.g.rotation.set(pitch, 0, roll);
			this.blob.position.set(this.seat.x + this.kx, 0.17, this.seat.z + this.kz);
			this.blob.material.opacity = 0.3 * Math.max(0.3, 1 - yOff * 2.5);
			this.tilt *= Math.pow(0.02, dt);
			const H = rig.H;
			H.position.y = BP.Art.RIG.head + Math.sin(tt * 2.3 + 0.6) * 0.005;
			H.scale.set(1 + this.facePop * 0.09, 1 - this.facePop * 0.07, 1 + this.facePop * 0.05);

			/* where it looks: the head turns a little, the eyes do the rest */
			if (this.lookT > 0) this.lookT -= dt;
			const target = this.lookT > 0 ? this.look : this.focus;
			const tp = target ? (target.isVector3 ? target : target.pos || null) : null;
			let hy = 0;
			let hp = 0;
			const local = this.tmpV;
			if (tp) {
				H.updateWorldMatrix(true, false);
				local.copy(tp);
				this.root.worldToLocal(local);
				local.y -= BP.Art.RIG.head;
				hy = Math.max(-0.55, Math.min(0.55, Math.atan2(local.x, Math.max(0.2, local.z)) * 0.6));
				hp = Math.max(-0.25, Math.min(0.3, -Math.atan2(local.y, Math.hypot(local.x, local.z)) * 0.4));
			}
			this.headYaw = lerp(this.headYaw, hy, Math.min(1, dt * 6));
			this.headPitch = lerp(this.headPitch, hp, Math.min(1, dt * 6));
			H.rotation.set(this.headPitch, this.headYaw, this.tilt + Math.sin(tt * 1.7) * 0.02 + (E.bob ? Math.sin(tt * 13) * 0.05 : 0));

			/* eyes */
			this.blink -= dt;
			if (this.blink < -0.12) this.blink = 1.4 + Math.random() * 3.6;
			const open = E.eye === 'open';
			const wide = Math.min(1.7, (E.wide || 1) + (this.wideBoost || 0));
			const shut = open && this.blink < 0 && wide < 1.2; // eyes wide with fright do not blink
			this.wide = lerp(this.wide, wide, Math.min(1, dt * 14));
			let lx = 0;
			let ly = 0;
			if (tp) {
				const e0 = rig.eyes[0].grp;
				const v = e0.worldToLocal(this.eyeV.copy(tp));
				const d = Math.hypot(v.x, v.y, v.z) || 1;
				lx = Math.max(-1, Math.min(1, v.x / d * 2.2)) * 0.022;
				ly = Math.max(-1, Math.min(1, v.y / d * 2.2)) * 0.02;
			}
			rig.eyes.forEach((e, i) => {
				const winking = E.wink && i === 1;
				const lid = shut || winking ? 0.1 : E.lid || 1;
				e.open.visible = open;
				e.happy.visible = E.eye === 'happy';
				e.squeeze.visible = E.eye === 'squeeze';
				const w = open ? this.wide : 1;
				e.grp.scale.set(w, w * lid, w);
				e.pupilG.visible = open && lid > 0.5 && !winking;
				e.pupilG.scale.setScalar(E.pupil || 1);
				e.pupilG.position.set(lx, ly - (E.lid ? 0.01 : 0), 0.03);
			});
			rig.brows.forEach((b, i) => {
				const s = i ? 1 : -1;
				b.children[0].rotation.z = Math.PI / 2 - s * 0.16 - s * (E.brow || 0); // inner ends a touch up (friendly); more when worried, down when cheeky
				b.position.copy(b.userData.base);
				b.position.y += (E.raise || 0) * 0.0035 + (this.wide - 1) * 0.08;
			});

			/* mouth (the chick has a beak that opens instead) */
			if (rig.beak) {
				const o = OPEN_BEAK[E.mouth] ? 0.35 + (E.bob ? Math.sin(tt * 13) * 0.12 : 0) : 0;
				rig.beakBot.rotation.x = Math.PI / 2 + 0.12 + o;
				rig.beakTop.rotation.x = Math.PI / 2 - 0.12 - o * 0.4;
			} else {
				BP.Art.setMouth(rig, E.mouth);
				rig.mouth.scale.set(1, E.bob ? 1 + Math.sin(tt * 13) * 0.04 : 1, 1);
			}

			/* ears flop a beat behind the body */
			this.earKick *= Math.pow(0.01, dt);
			rig.ears.forEach((ear, i) => {
				const s = rig.ears.length === 1 ? 1 : i ? 1 : -1;
				const droop = name === 'cry' || name === 'sad' ? 0.5 : name === 'shock' || name === 'terror' ? -0.12 : 0;
				ear.rotation.z = ear.userData.base - s * (droop + Math.sin(tt * 1.6 + i) * 0.05 + this.earKick * Math.sin(tt * 22) * 0.3) + shake * 0.012 * Math.sin(tt * 40);
				ear.rotation.x = -this.earKick * 0.2 * Math.sin(tt * 18);
			});

			/* arms */
			const v = this.armV;
			for (let i = 0; i < 2; i++) {
				const s = i ? 1 : -1;
				if (arms === 'hold' && this.obj) {
					v.copy(this.obj.pos);
					this.root.worldToLocal(v);
					v.sub(rig.arms[i].position);
					v.x -= s * 0.04;
				} else if (arms === 'up') {
					v.set(s * 0.5, 1, 0.15 + Math.sin(tt * 9 + i) * 0.15);
				} else if (arms === 'wave') {
					v.set(s * 0.8, 0.6 + Math.sin(this.actT * 11 + i * Math.PI) * 0.5, 0.25);
				} else if (arms === 'cover') {
					v.set(-s * 0.35, 0.9, 1);
				} else if (arms === 'stiff') {
					v.set(s * 0.06, -1, 0);
				} else if (arms === 'throw') {
					const p = Math.min(1, this.actT / this.actDur);
					const swing = Math.sin(p * Math.PI);
					v.set(-s * 0.1, 0.2 + swing * 0.8, 1);
				} else if (shake) {
					v.set(s * 0.6, 0.5 + Math.sin(tt * 20 + i) * 0.3, 0.5);
				} else {
					v.set(s * (0.28 + Math.sin(tt * 2.1 + i * 0.8) * 0.05), -1, 0.06);
				}
				this.aimArm(i, v, dt);
			}
			// feet tap when dancing or in a panic
			const tap = this.act === 'dance' ? Math.sin(this.actT * 11) * 0.03 : shake ? Math.sin(tt * 30) * 0.01 : 0;
			rig.feet[0].position.y = 0.055 + Math.max(0, tap);
			rig.feet[1].position.y = 0.055 + Math.max(0, -tap);
			if (rig.tail) rig.tail.rotation.y = Math.sin(tt * (shake ? 14 : 2.6)) * (shake ? 0.35 : 0.2);

			/* crying: two fountains of tears */
			if (E.tears) {
				this.tearT -= dt;
				if (this.tearT <= 0) {
					this.tearT = 0.07;
					rig.eyes.forEach((e) => this.game.fx.burst('drop', e.grp.getWorldPosition(new T.Vector3()), 1));
				}
			}
			if (this.shield) {
				this.shield.rotation.y = tt * 0.8;
				this.shield.material.opacity = 0.28 + Math.sin(tt * 4) * 0.08;
			}
		}

		destroy() {
			this.stage.world.remove(this.root);
			this.stage.world.remove(this.blob);
		}
	}

	/* ---------- the players of a match ---------- */
	class Players {
		// list: [{sp, person, bot}] in seat order
		constructor(game, L, list, {buttons = true} = {}) {
			const A = BP.Art;
			const st = game.stage;
			this.game = game;
			this.stage = st;
			this.L = L;
			this.dir = 1; // which way round a plain "pass" goes
			this.list = list.map((p, i) => {
				const seat = L.seats[i];
				const b = new Buddy(game, {sp: p.sp, idx: i, person: p.person, seat, bot: p.bot});
				b.halo = glowDisc(p.person.color);
				b.halo.position.set(seat.x, 0.1, seat.z);
				st.world.add(b.halo);
				b.podium = A.podium(p.person.color);
				b.podium.position.set(seat.x, 0.16, seat.z);
				st.world.add(b.podium);
				// the pop count, floating in front of the podium
				b.popTag = A.popCounter();
				b.popTag.position.set(seat.x - seat.side * 0.55, 0.36, seat.z + 0.62);
				st.world.add(b.popTag);
				// the prank button, on the outer side of the podium
				if (buttons && !p.bot) {
					b.prankBtn = A.prankButton(p.person.color);
					b.prankBtn.position.set(seat.x + seat.side * 0.78, 0.1, seat.z + 0.72);
					st.world.add(b.prankBtn);
					b.prank = b.prankBtn.position.clone().setY(0.28);
				} else {
					b.prank = null;
				}

				return b;
			});
			// clockwise round the middle (as seen from above)
			const ang = (b) => Math.atan2(b.seat.z, b.seat.x);
			this.order = this.list.slice().sort((a, b) => ang(a) - ang(b));
		}

		// the next buddy round the circle who can take it
		next(from, ok = (b) => !b.busy) {
			const n = this.order.length;
			const i = this.order.indexOf(from);
			for (let s = 1; s < n; s++) {
				const b = this.order[(i + this.dir * s + n * n) % n];
				if (ok(b)) return b;
			}

			return null;
		}

		random(not, ok = (b) => !b.busy) {
			const free = this.list.filter((b) => b !== not && ok(b));

			return free.length ? free[Math.floor(Math.random() * free.length)] : null;
		}

		// whose prank button is under the finger? (screen pixels)
		prankAt(x, y) {
			const st = this.stage;
			let best = null;
			let bestD = Infinity;
			for (const b of this.list) {
				if (!b.prank) continue;
				const p = st.project(b.prank);
				const r = Math.max(46, st.pxPerUnit(b.prank) * 0.42);
				const d = Math.hypot(x - p.x, y - p.y);
				if (d < r && d < bestD) {
					best = b;
					bestD = d;
				}
			}

			return best;
		}

		// whose buddy is under the finger? (a generous oval round the whole buddy: little fingers are not precise)
		at(x, y) {
			const st = this.stage;
			let best = null;
			let bestD = Infinity;
			for (const b of this.list) {
				const m = b.mid;
				const p = st.project(m);
				const r = Math.max(70, st.pxPerUnit(m) * 0.75);
				const d = Math.hypot(x - p.x, (y - p.y) * 0.75);
				if (d < r && d < bestD) {
					best = b;
					bestD = d;
				}
			}

			return best;
		}

		setPops(b, n) {
			const tag = b.popTag;
			tag.setText(`${this.game.num(n)}`);
			tag.visible = true;
			this.stage.tweens.kill(tag.scale);
			tag.scale.setScalar(0.5);
			this.stage.tweens.to(tag.scale, {x: 0.8, y: 0.8}, {duration: 0.16, yoyo: true});
		}

		pressPrank(b) {
			if (!b.prankBtn) return;
			const cap = b.prankBtn.userData.cap;
			this.stage.tweens.kill(cap.position);
			this.stage.tweens.to(cap.position, {y: 0.07}, {duration: 0.07, yoyo: true, ease: 'quadOut'});
		}

		update(dt, t) {
			for (const b of this.list) {
				b.update(dt, t);
				if (b.halo) b.halo.material.opacity = 0.4 + Math.sin(t * 3 + b.idx) * 0.08;
			}
		}
	}

	BP.Buddy = Buddy;
	BP.Players = Players;
	BP.EXPR = EXPR;
	BP.glowDisc = glowDisc;
})();
