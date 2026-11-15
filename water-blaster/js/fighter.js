/* Water Blaster Arena: one splasher (PlayerController + WetnessManager for one player), in 3D.
   The game moves a round "feet" circle (x, y in ground units, radius 26); the 3D splasher (models.js) follows it
   every frame: it turns to where its water goes, runs with a little bounce, flinches when hit, shivers when nearly
   soaked, drips, and wears a shield bubble or a power badge. A colour ring on the floor and a wet meter over the
   head show whose splasher it is and how wet they are.
     wet   0..100   25 / 50 / 75 change the look (darker shiny clothes, flat hair, drips, panic); 100 = TOTALLY SOAKED
     tank  0..100   spraying uses it; taps and bottles fill it; it trickles back slowly so nobody is ever stuck
   States: ok · out (soaked: flew into the pool and floats on a ring, cheering, until the round ends). */
(function () {
	'use strict';
	const WB = (window.WB = window.WB || {});
	const K = window.Kit3D;
	const T = window.THREE;
	const BASE_SPEED = 320;
	const ACCEL = 11; // gentle: the splasher eases up to speed and eases to a stop (no jerks under a small finger)
	const BRAKE = 13;
	const DRY_DELAY = 2.6; // seconds without a hit before you start to dry
	const DRY_RATE = 2.4; // % per second
	const TRICKLE = 2.2; // tank % per second while not spraying
	const U = 100;
	const SCALE = 1.3; // the splashers stand a little taller than the 2D frame, so they read on a tablet
	const BADGE = {super: 'power-super', reverse: 'power-reverse', gold: 'gold-tank'};
	const BADGE_TEX = {};

	function badgeTex(key) {
		if (!BADGE_TEX[key]) {
			const t = new T.CanvasTexture(WB.Art.iconCanvas(key, 4));
			t.colorSpace = T.SRGBColorSpace;
			t.userData.shared = true;
			BADGE_TEX[key] = t;
		}

		return BADGE_TEX[key];
	}

	// the wet meter over the head: a rounded bar that fills blue, then orange, then red and pulsing
	function meterMat() {
		return new T.ShaderMaterial({
			uniforms: {frac: {value: 0}, col: {value: new T.Color('#3ec5ff')}, pulse: {value: 0}},
			vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
			fragmentShader: `uniform float frac, pulse; uniform vec3 col; varying vec2 vUv;
				float box(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
				void main(){
					vec2 p = (vUv - 0.5) * vec2(5.0, 1.0);
					float outer = box(p, vec2(2.48, 0.48), 0.48);
					if (outer > 0.0) discard;
					float inner = box(p, vec2(2.24, 0.26), 0.26);
					vec3 ink = vec3(0.086, 0.208, 0.322);
					vec3 c = mix(vec3(1.0), ink, smoothstep(-0.12, -0.06, outer));
					if (inner < 0.0) {
						float x = (p.x + 2.24) / 4.48;
						c = x < frac ? col * (1.0 + 0.25 * (0.5 - vUv.y)) : vec3(0.84, 0.93, 0.97);
					}
					c = mix(c, vec3(1.0, 0.28, 0.34), pulse * smoothstep(-0.12, -0.02, outer));
					gl_FragColor = vec4(c, 1.0);
				}`,
			toneMapped: false, depthTest: false, transparent: true
		});
	}

	class Fighter {
		constructor(scene, {player, slot, idx, bot = false, char, weapon, team, x, y}) {
			this.scene = scene;
			this.player = player;
			this.slot = slot;
			this.idx = idx;
			this.bot = bot;
			this.char = char;
			this.weapon = weapon;
			this.team = team;
			this.color = new T.Color(player.color).getHex();
			this.pitch = [1.05, 0.92, 1.18, 0.98, 1.1][idx % 5];
			this.x = x;
			this.y = y;
			this.r = 26;

			const world = scene.stage.world;
			const g = (this.g = new T.Group()); // on the floor at the splasher's feet
			world.add(g);
			this.rig = WB.Models.splasher(char, player.color, weapon);
			this.rig.root.scale.setScalar(SCALE);
			g.add(this.rig.root);
			this.shadow = K.blobShadow(1, 0.3);
			this.shadow.position.y = 0.012;
			g.add(this.shadow);
			// the colour ring under the feet (and the team ring)
			this.ringMat = K.mat.basic(player.color, {opacity: 0.95}).clone();
			this.ringMat.userData.shared = false;
			this.ring = new T.Mesh(K.geo('feetring', () => new T.RingGeometry(0.34, 0.45, 40).rotateX(-Math.PI / 2)), this.ringMat);
			this.ring.position.y = 0.016;
			this.ring.renderOrder = 2;
			g.add(this.ring);
			if (team !== null) {
				this.teamRing = new T.Mesh(K.geo('teamring', () => new T.RingGeometry(0.5, 0.56, 40).rotateX(-Math.PI / 2)), K.mat.basic(team ? '#ffffff' : '#ffd23f', {opacity: 0.95}));
				this.teamRing.position.y = 0.017;
				g.add(this.teamRing);
			}
			// a soaked splasher floats on this
			this.float = WB.Models.swimRing(player.color);
			this.float.visible = false;
			world.add(this.float);
			// shield bubble
			this.bubble = new T.Mesh(K.sphere(32), new T.MeshPhysicalMaterial({color: '#bfefff', transparent: true, opacity: 0.28, roughness: 0.05, clearcoat: 1, iridescence: 1, iridescenceIOR: 1.6, depthWrite: false}));
			this.bubble.scale.setScalar(0.85);
			this.bubble.position.y = 0.8;
			this.bubble.visible = false;
			this.bubble.renderOrder = 5;
			g.add(this.bubble);
			// what power you have, over your head
			this.badge = new T.Sprite(new T.SpriteMaterial({map: badgeTex('power-super'), transparent: true, toneMapped: false}));
			this.badge.scale.set(0.5, 0.52, 1);
			this.badge.visible = false;
			this.badge.renderOrder = 31;
			g.add(this.badge);
			// the wet meter
			this.meterMat = meterMat();
			this.meter = new T.Mesh(K.geo('meterplane', () => new T.PlaneGeometry(0.85, 0.17)), this.meterMat);
			this.meter.renderOrder = 32;
			g.add(this.meter);
			// "go and fill up!": an arrow on the floor pointing to the nearest tap
			const arrow = new T.Shape();
			arrow.moveTo(0, 0.22);
			arrow.lineTo(0.2, -0.02);
			arrow.lineTo(0.08, -0.02);
			arrow.lineTo(0.08, -0.22);
			arrow.lineTo(-0.08, -0.22);
			arrow.lineTo(-0.08, -0.02);
			arrow.lineTo(-0.2, -0.02);
			arrow.closePath();
			this.arrow = K.mesh(K.geo('taparrow', () => new T.ExtrudeGeometry(arrow, {depth: 0.05, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2})), K.mat.toy(player.color, {rough: 0.3, coat: 0.8}), {ink: 0.02, inkColor: '#163552'});
			this.arrowPivot = new T.Group();
			this.arrow.rotation.x = -Math.PI / 2;
			this.arrow.position.set(0, 0.25, 0);
			this.arrowPivot.add(this.arrow);
			this.arrowPivot.visible = false;
			world.add(this.arrowPivot);
			this.yaw = 0;
			this.recoil = 0;
			this.squash = 0;
			this.reset();
		}

		reset() {
			this.vx = 0;
			this.vy = 0;
			this.wet = 0;
			this.tank = 100;
			this.state = 'ok';
			this.aim = this.slot === 0 || this.slot === 2 ? 0 : Math.PI; // start facing the middle
			this.want = this.aim;
			this.yaw = Math.atan2(Math.cos(this.aim), Math.sin(this.aim));
			this.spraying = false;
			this.fireT = 0;
			this.assist = 0;
			this.sinceHit = 99;
			this.hitT = 0;
			this.expr = 'normal';
			this.exprT = 0;
			this.blinkT = 2 + Math.random() * 3;
			this.walk = Math.random() * 6;
			this.dripT = 0;
			this.superT = 0;
			this.shieldT = 0;
			this.boostT = 0;
			this.reverseT = 0;
			this.slideT = 0;
			this.invuln = 0;
			this.panicked = false;
			this.warnedEmpty = false;
			this.wins = this.wins || 0;
			this.outAt = 0;
			this.hop = 0;
		}

		get out() {
			return this.state === 'out';
		}

		get tier() {
			return this.wet < 25 ? 0 : this.wet < 50 ? 1 : this.wet < 75 ? 2 : 3;
		}

		place(x, y) {
			this.x = x;
			this.y = y;
			this.vx = 0;
			this.vy = 0;
		}

		setExpr(expr, t = 0.6) {
			this.expr = expr;
			this.exprT = t;
		}

		/* ---------- movement (dir from a joystick, keyboard or the bot); the game moves and collides ---------- */
		move(dt, dir, slippery) {
			if (this.out) return;
			// wet splashers (and a slippery floor) slide a little more: never slower, just skiddier
			const slip = Math.min(1, (this.wet >= 50 ? (this.wet - 40) / 90 : 0) + (slippery ? 0.55 : 0));
			const speed = BASE_SPEED * (this.bot ? 0.86 : 1) * (this.boostT > 0 ? 1.12 : 1);
			const tx = dir.x * dir.mag * speed;
			const ty = dir.y * dir.mag * speed;
			const a = 1 - Math.exp(-dt * (dir.mag > 0.05 ? ACCEL : BRAKE) * (1 - slip * 0.78));
			this.vx += (tx - this.vx) * a;
			this.vy += (ty - this.vy) * a;
			if (dir.mag > 0.05 && !this.aimLocked) this.want = Math.atan2(dir.y, dir.x);
			// sliding sideways on a wet floor: a little "wheee"
			if (slip > 0.3 && Math.hypot(this.vx - tx, this.vy - ty) > 160) {
				this.slideT -= dt;
				if (this.slideT <= 0) {
					this.slideT = 0.9;
					WB.Sound.sfx.slip();
					this.scene.fx.burst(this.x, this.y, 'splash', 3);
				}
			}
		}

		/* ---------- getting wet ---------- */
		// a hit: returns true when it counted (no shield, not already out)
		soak(amount, fx, fy, fz = 60) {
			if (this.out || this.invuln > 0) return false;
			if (this.shieldT > 0) {
				WB.Sound.sfx.shieldBlock();
				this.scene.fx.burst(fx, fy, 'sparkle', 2, 0xbfe9ff, fz);

				return false;
			}
			const before = this.tier;
			this.wet = Math.min(100, this.wet + amount);
			this.sinceHit = 0;
			this.hitT = 0.18;
			if (this.exprT <= 0.1 || this.expr !== 'hit') this.setExpr('hit', 0.35);
			WB.Sound.sfx.hit(this.wet);
			if (Math.random() < 0.18) WB.Sound.sfx.ouch(this.pitch);
			if (this.tier > before) {
				// a new wetness level: a bigger splash so everyone sees it
				this.scene.fx.burst(this.x, this.y, 'splash', 10, 0xffffff, 90);
				this.squash = 1;
				if (this.tier === 3 && !this.panicked) {
					this.panicked = true;
					WB.Sound.sfx.panic(this.pitch);
					this.scene.onCritical(this);
				}
			}
			if (this.wet >= 100) this.scene.soaked(this);

			return true;
		}

		/* ---------- soaked: spin, fly into the pool, land on a ring ---------- */
		goOut(spot) {
			if (this.out) return;
			this.state = 'out';
			this.outAt = this.scene.stage.time;
			this.spraying = false;
			WB.Sound.spray(this.player.id, false);
			this.vx = 0;
			this.vy = 0;
			this.shieldT = this.superT = this.boostT = this.reverseT = 0;
			this.setExpr('soaked', 99);
			Object.values(this.rig.guns).forEach((gk) => (gk.visible = false));
			this.meter.visible = false;
			this.badge.visible = false;
			this.bubble.visible = false;
			this.arrowPivot.visible = false;
			const s = this.scene;
			this.flying = {t: 0, dur: 1.15, sx: this.x, sy: this.y, ex: spot.x, ey: spot.y};
			s.fx.burst(this.x, this.y, 'big', 26, 0xffffff, 70);
			s.fx.burst(this.x, this.y, 'bubble', 10, 0xffffff, 70);
			s.fx.ring(this.x, this.y, 1.6);
			s.fx.shake(0.008, 260);
			WB.Sound.sfx.soaked();
		}

		/* ---------- every frame ---------- */
		update(dt, scene) {
			if (this.invuln > 0) this.invuln -= dt;
			if (this.exprT > 0) {
				this.exprT -= dt;
				if (this.exprT <= 0) this.expr = 'normal';
			}
			if (this.hitT > 0) this.hitT -= dt;
			if (this.superT > 0) this.superT = Math.max(0, this.superT - dt);
			if (this.shieldT > 0) this.shieldT = Math.max(0, this.shieldT - dt);
			if (this.boostT > 0) this.boostT = Math.max(0, this.boostT - dt);
			if (this.reverseT > 0) this.reverseT = Math.max(0, this.reverseT - dt);
			if (this.out) return;
			this.sinceHit += dt;
			// dry off slowly when nobody is hitting you (not in big splash time)
			if (this.sinceHit > DRY_DELAY && !scene.splashTime && this.wet > 0) {
				this.wet = Math.max(0, this.wet - DRY_RATE * dt);
				if (this.wet < 70) this.panicked = false;
			}
			if (!this.spraying && this.tank < 100) this.tank = Math.min(100, this.tank + TRICKLE * dt);
			// the aim swings smoothly toward where the splasher wants it
			let d = this.want + (this.assist || 0) - this.aim;
			d = Math.atan2(Math.sin(d), Math.cos(d));
			this.aim += d * (1 - Math.exp(-dt * 12));
		}

		render(dt, time) {
			const rig = this.rig;
			const g = this.g;
			if (this.out) return this.renderOut(dt, time);
			const speed = Math.hypot(this.vx, this.vy);
			const moving = speed > 30;
			if (moving) this.walk += dt * (6 + speed * 0.03);
			const sw = Math.sin(this.walk);
			const step = moving ? (sw > 0 ? 1 : 2) : 0;
			// every footfall is heard: a pat when dry, a squelch when soaked
			if (step && step !== this.lastStep && !this.bot && this.scene.state !== 'attract') WB.Sound.sfx.step(this.wet, !!this.scene.slippery);
			this.lastStep = step;
			const tier = this.tier;
			WB.Models.setTier(rig, tier);

			// face: blink now and then; worried when wet, panicking when nearly soaked
			this.blinkT -= dt;
			let expr = this.expr;
			if (expr === 'normal') {
				if (tier === 3) expr = 'panic';
				else if (tier === 2) expr = 'worried';
				if (this.blinkT < 0.12 && expr === 'normal') expr = 'blink';
				if (this.blinkT <= 0) this.blinkT = 2 + Math.random() * 3;
			}
			WB.Models.setExpr(rig, expr);

			// where it stands and which way it faces (toward where the water goes)
			g.position.set(WB.wx(this.x), 0, WB.wz(this.y));
			const ln = this.scene.lean || {x: 0, z: 0};
			g.rotation.set(ln.x, 0, ln.z);
			const want = Math.atan2(Math.cos(this.aim), Math.sin(this.aim));
			let dy = want - this.yaw;
			dy = Math.atan2(Math.sin(dy), Math.cos(dy));
			this.yaw += dy * (1 - Math.exp(-dt * 18));
			rig.root.rotation.y = this.yaw;
			// the head turns partly toward the camera, so the face shows whichever way the splasher aims
			const camYaw = this.scene.lean && this.scene.lean.z ? -Math.PI / 2 : 0;
			let hd = camYaw - this.yaw;
			hd = Math.atan2(Math.sin(hd), Math.cos(hd));
			const hTo = Math.max(-1.2, Math.min(1.2, hd)) * 0.75;
			rig.head.rotation.y += (hTo - rig.head.rotation.y) * (1 - Math.exp(-dt * 10));
			// running: legs swing, a bounce, a lean into the run
			const amp = moving ? Math.min(1, speed / 250) : 0;
			rig.legs.forEach((leg, i) => (leg.rotation.x = (i ? -1 : 1) * sw * 0.75 * amp));
			const bob = (moving ? Math.abs(sw) * 0.05 : 0) + this.hop / U;
			const fwd = (this.vx * Math.cos(this.aim) + this.vy * Math.sin(this.aim)) / BASE_SPEED;
			const side = (-this.vx * Math.sin(this.aim) + this.vy * Math.cos(this.aim)) / BASE_SPEED;
			const shiver = tier === 3 ? Math.sin(time * 40) * 0.018 : 0;
			const flinch = this.hitT > 0 ? -0.05 : 0;
			rig.body.position.set(shiver, bob, flinch);
			rig.body.rotation.x = fwd * 0.16 + (this.hitT > 0 ? -0.12 : 0);
			rig.body.rotation.z = -side * 0.12 + (moving ? sw * 0.05 : 0);
			// a new wetness level squashes the whole splasher for a beat
			this.squash *= Math.exp(-dt * 9);
			const breathe = 1 + Math.sin(time * 3 + this.idx) * 0.015;
			const sq = Math.sin(this.squash * Math.PI) * 0.12;
			rig.body.scale.set(1 + sq, (moving ? 1 : breathe) - sq * 0.8, 1 + sq);
			// the blaster: kicks when it fires, bigger with super soaker
			this.recoil *= Math.exp(-dt * 14);
			const firing = this.spraying && this.tank > 0;
			rig.gunHolder.position.z = 0.3 - this.recoil * 0.06 + (firing ? Math.sin(time * 60) * 0.006 : 0);
			rig.gunHolder.scale.setScalar(this.superT > 0 ? 1.25 : 1);
			Object.entries(rig.guns).forEach(([k, gk]) => (gk.visible = k === this.weapon));
			this.ringMat.opacity = this.invuln > 0 ? 0.4 + 0.4 * Math.sin(time * 30) : 0.95;
			this.ring.visible = true;
			if (this.teamRing) this.teamRing.visible = true;
			this.shadow.visible = true;

			// drips: more and faster the wetter you are
			if (tier) {
				this.dripT -= dt;
				if (this.dripT <= 0) {
					this.dripT = [0, 0.5, 0.22, 0.09][tier];
					this.scene.fx.drip(this.x, this.y, 70 + Math.random() * 40);
					if (tier === 3 && Math.random() < 0.15) this.scene.fx.puddle(this.x + (Math.random() - 0.5) * 20, this.y + 4, 0.45);
				}
			}

			// shield bubble
			this.bubble.visible = this.shieldT > 0;
			if (this.shieldT > 0) {
				this.bubble.material.opacity = this.shieldT < 1.2 ? 0.12 + 0.2 * Math.abs(Math.sin(time * 14)) : 0.28;
				this.bubble.scale.setScalar(0.85 * (1 + Math.sin(time * 5) * 0.03));
				this.bubble.rotation.y = time;
			}
			// what power you have, above your head
			const pw = this.superT > 0 ? 'super' : this.reverseT > 0 ? 'reverse' : this.boostT > 0 ? 'gold' : null;
			this.badge.visible = !!pw;
			if (pw) {
				const tex = badgeTex(BADGE[pw]);
				if (this.badge.material.map !== tex) this.badge.material.map = tex;
				this.badge.position.set(0, 2.38 + bob + Math.sin(time * 6) * 0.04, 0);
				this.badge.material.rotation = this.reverseT > 0 ? time * 4 : 0;
			}
			// the wet meter faces the camera
			this.meter.visible = this.scene.state !== 'attract';
			if (this.meter.visible) {
				this.meter.position.set(0, 1.98 + bob, 0);
				this.meter.quaternion.copy(this.scene.stage.camera.quaternion);
				const u = this.meterMat.uniforms;
				u.frac.value = this.wet / 100;
				u.col.value.set(this.wet < 50 ? '#3ec5ff' : this.wet < 75 ? '#ffa53d' : '#ff4757');
				u.pulse.value = this.wet >= 75 ? Math.abs(Math.sin(time * 9)) : 0;
			}
			// empty: an arrow on the floor points to the nearest tap
			const show = this.tank < 12 && !this.bot && this.scene.state === 'play';
			this.arrowPivot.visible = show;
			if (show) {
				const taps = this.scene.L.taps;
				const tap = taps.reduce((a, b) => (Math.hypot(a.x - this.x, a.y - this.y) < Math.hypot(b.x - this.x, b.y - this.y) ? a : b));
				const a = Math.atan2(tap.y - this.y, tap.x - this.x);
				const r = 0.62 + Math.sin(time * 8) * 0.08;
				this.arrowPivot.position.set(g.position.x + Math.cos(a) * r, 0, g.position.z + Math.sin(a) * r);
				this.arrowPivot.rotation.y = -a - Math.PI / 2;
			}
		}

		// soaked: the flight into the pool, then bobbing on a ring and cheering
		renderOut(dt, time) {
			const rig = this.rig;
			const F = this.flying;
			let x;
			let y;
			let h = 0;
			let spin = 0;
			const landed = !F || F.t >= F.dur;
			if (!landed) {
				F.t += dt;
				const u = Math.min(1, F.t / F.dur);
				x = F.sx + (F.ex - F.sx) * u;
				y = F.sy + (F.ey - F.sy) * u;
				h = Math.sin(u * Math.PI) * 2.6;
				spin = u * Math.PI * 4;
				this.shadow.visible = true;
				this.shadow.scale.setScalar(1 - Math.sin(u * Math.PI) * 0.5);
				if (F.t >= F.dur) this.landed(F.ex, F.ey);
			} else {
				x = F ? F.ex : this.x;
				y = F ? F.ey : this.y;
				h = -0.42 + Math.sin(time * 2.4 + this.idx) * 0.04;
				// after a moment the soaked splasher cheers for whoever is still playing
				if (this.expr === 'soaked' && time - this.outAt > 2.6) this.setExpr('cheer', 99);
				this.shadow.visible = false;
			}
			WB.Models.setTier(rig, 3);
			WB.Models.setExpr(rig, this.expr);
			this.g.position.set(WB.wx(x), h, WB.wz(y));
			rig.root.rotation.y = this.yaw + spin * 0.5;
			rig.body.rotation.set(landed ? Math.sin(time * 1.8 + this.idx) * 0.08 : spin, 0, landed ? Math.sin(time * 1.5 + this.idx) * 0.1 : 0);
			rig.body.position.set(0, 0, 0);
			rig.body.scale.setScalar(1);
			rig.legs.forEach((leg) => (leg.rotation.x = landed ? Math.sin(time * 4) * 0.3 : 0.6));
			this.ring.visible = false;
			if (this.teamRing) this.teamRing.visible = false;
			this.float.visible = landed;
			if (landed) {
				this.float.position.set(WB.wx(x), 0.08 + Math.sin(time * 2.4 + this.idx) * 0.04, WB.wz(y));
				this.float.rotation.y = Math.sin(time * 1.8 + this.idx) * 0.1;
				this.float.rotation.z = Math.sin(time * 1.5 + this.idx) * 0.06;
			}
		}

		landed(x, y) {
			const s = this.scene;
			s.fx.burst(x, y, 'big', 22, 0xffffff, 10);
			s.fx.burst(x, y, 'bubble', 12, 0xffffff, 10);
			s.fx.ring(x, y, 1.8);
			s.fx.shake(0.006, 200);
			WB.Sound.sfx.plunge();
			WB.Sound.sfx.giggle(this.pitch);
		}

		destroy() {
			WB.Sound.spray(this.player.id, false);
		}
	}

	WB.Fighter = Fighter;
})();
