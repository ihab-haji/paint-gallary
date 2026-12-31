/* The worktop all stations share: things to grab, throw, tilt and put down, trays that slide, a hand that shows how, and Fares who watches and helps. */
(function () {
	'use strict';
	const YF = window.YF, T = window.THREE, A = YF.Audio, {sin, cos, min, max, abs, exp, hypot, floor, PI} = Math, TAU = PI * 2;
	const V = (x, y, z) => new T.Vector3(x, y, z), v = V(), w = V(), v3 = V(), q0 = new T.Quaternion(), e0 = new T.Euler(), m4 = new T.Matrix4(), c0 = new T.Color();
	const clamp = (x, a, b) => min(b, max(a, x)), ease = (k) => k * k * (3 - 2 * k), rnd = (a, b) => a + Math.random() * (b - a), damp = (a, b, k, dt) => a + (b - a) * (1 - exp(-k * dt));
	const Y = 0.5; // the top of the worktop

	// small things that lie on dough (or anything with a height) and ride along with it: one draw call per kind
	class Stuck {
		constructor(desk, parent, make, room, floorAt) { const k = new YF.Kit(); make(k); this.m = new T.InstancedMesh(k.geometry(), YF.stuff({}), room); this.m.count = 0; this.m.frustumCulled = false; this.m.castShadow = false; this.list = []; this.room = room; this.floorAt = floorAt; this.melt = 0; this.cook = 0; this.oven = {}; this.m.setColorAt(0, c0.set('#ffffff')); parent.add(this.m); }
		add(x, z, o) { if (this.list.length >= this.room) return false; o = o || {}; this.list.push({x, z, a: o.a || [0, rnd(0, 6), 0], s: o.s || 1, y: o.high || 0.1, vy: 0, on: false, lift: o.lift || 0}); this.m.setColorAt(this.list.length - 1, c0.set(o.c || '#ffffff')); this.m.instanceColor.needsUpdate = true; this.dirty = true; return true; }
		put(b, out) { const k = this.melt; return out.compose(v.set(b.x, b.y + b.lift * (1 - k), b.z), q0.setFromEuler(e0.set(b.a[0] * (1 - k), b.a[1], b.a[2] * (1 - k))), w.set(b.s * (1 + 0.9 * k), b.s * (1 - 0.5 * k), b.s * (1 + 0.9 * k)).multiplyScalar(1 - (this.oven.shrink || 0) * this.cook)); }
		bake(k) { if (k - this.cook < 0.03 && k < 1) return; this.cook = k; this.dirty = true; const o = this.oven, m = this.m; if (o.dark) m.material.color.setScalar(1 - o.dark * k); if (o.curl) { const p = m.geometry.attributes.position, b = this.base || (this.base = p.array.slice()); let R = 0; for (let i = 0; i < b.length; i += 3) R = max(R, hypot(b[i], b[i + 2])); for (let i = 0; i < b.length; i += 3) p.array[i + 1] = b[i + 1] + o.curl * k * R * (hypot(b[i], b[i + 2]) / R) ** 3; p.needsUpdate = true; m.geometry.computeVertexNormals(); } }
		near(x, z, r) { let best = null; for (const b of this.list) { const e = hypot(b.x - x, b.z - z); if (e < r) { r = e; best = b; } } return best; }
		drag(x, z, dx, dz, r) { for (const b of this.list) { const d = hypot(b.x - x, b.z - z); if (d < r) { const q = (1 - (d / r) ** 2) ** 2; b.x += dx * q; b.z += dz * q; this.dirty = true; } } }
		update(dt, moved) { let any = this.dirty || moved; for (const b of this.list) { const f = this.floorAt(b.x, b.z); if (!b.on) { b.vy -= 5 * dt; b.y += b.vy * dt; if (b.y <= f) { b.y = f; if (b.vy < -0.35) b.vy *= -0.28; else b.on = true; } any = true; } else if (any) b.y = f; } if (!any) return; this.dirty = false; this.list.forEach((b, i) => this.m.setMatrixAt(i, this.put(b, m4))); this.m.count = this.list.length; this.m.instanceMatrix.needsUpdate = true; }
		// takes out what lies inside: as geometry, so it can be eaten with the piece
		take(test, M) { const out = [], keep = [], cols = [], mc = this.m.material.color; this.list.forEach((b, i) => { this.m.getColorAt(i, c0); if (!test(b.x, b.z)) { keep.push(b); cols.push(c0.clone()); return; } const g = this.m.geometry.clone().applyMatrix4(new T.Matrix4().multiplyMatrices(M, this.put(b, m4))), C = g.attributes.color; for (let j = 0; j < C.count; j++) C.setXYZ(j, C.getX(j) * c0.r * mc.r, C.getY(j) * c0.g * mc.g, C.getZ(j) * c0.b * mc.b); out.push(g); }); this.list = keep; cols.forEach((c, i) => this.m.setColorAt(i, c)); this.m.instanceColor.needsUpdate = true; this.dirty = true; return out; }
		free() { this.m.removeFromParent(); this.m.geometry.dispose(); this.m.material.dispose(); this.m.dispose(); }
	}

	class Desk {
		constructor(s) {
			this.s = s; this.g = s.g; this.f = s.f; this.ui = s.ui; this.room = s.room; this.things = []; this.past = []; this.fingers = new Map(); this.idle = 0; this.t = 0; this.frees = []; this.acts = 0; this.rest = {L: V(0.17, Y + 0.034, 0.178), R: V(-0.17, Y + 0.034, 0.178)}; this.eyes = V(0, Y, 0.4);
			// the worktop leans towards the child: seen from above, while the camera stays level with his face. Everything on it lives in the bench, in its own upright world
			this.tall = this.room.h > this.room.w * 1.05; const L = this.lay = YF.BENCH[this.tall ? 'tall' : 'wide'], B = this.slope = new T.Group(); B.position.set(0, L.y, 0.115); B.rotation.x = L.lean; B.scale.setScalar(L.size); this.bench = new T.Group(); this.bench.position.set(0, -Y, -0.115); B.add(this.bench); this.room.scene.add(B); B.updateMatrixWorld(true); this.back2 = this.bench.matrixWorld.clone().invert(); this.cam = new T.PerspectiveCamera(); this.cam.matrixAutoUpdate = false; this.frees.push(() => B.removeFromParent());
			s.put = (o, at) => { if (at) o.position.copy(at); s.props.push(o); if (!o.parent) this.bench.add(o); return o; };
			document.body.classList.add('cooking'); this.ui.choose(null); this.ui.layout(); s.mood = 'play'; A.mood('play'); A.layers(2); this.layer = 2;
			this.top = s.kit((k) => { const z = this.tall ? 1.0 : 0.78; k.slab('#a5673a', [0, -0.02, z / 2], [1.7, 0.04, z], 0.016, {k: 'wood', r: 0.42, f: '#8f5530'}); k.slab('#8fae9a', [0, -0.3, z / 2], [1.66, 0.52, z - 0.04], 0.02, {r: 0.5}); for (const x of [-0.6, -0.2, 0.2, 0.6]) { k.slab('#9fbda9', [x, -0.28, z - 0.02], [0.36, 0.4, 0.02], 0.012, {r: 0.5}); k.ball('#d9a441', [x, -0.13, z], 0.013, {m: 0.6, r: 0.3}); } }, V(0, Y, 0.115)); this.top.traverse((m) => { if (m.isMesh) { m.receiveShadow = true; m.castShadow = false; } });
			if (!this.tall) { const o = s.kit((k) => { for (let i = 0; i < 3; i++) k.slab(i % 2 ? '#fff6e6' : '#5fb3a5', [-0.6, 0.006 + i * 0.0085, 0.3], [0.13 - i * 0.004, 0.0085, 0.1 - i * 0.003], 0.004, {k: 'weave', r: 1, a: [0, 0.18, 0]}); for (const x of [-0.035, 0, 0.035]) k.slab('#e2703a', [-0.6 + x, 0.0277, 0.3], [0.006, 0.0012, 0.094], 0.0005, {k: 'weave', r: 1, a: [0, 0.18, 0]}); k.lathe('#f3e4cb', [-0.63, 0, 0.18], [[0, 0], [0.03, 0], [0.034, 0.006], [0.036, 0.07], [0.038, 0.074], [0.034, 0.072], [0.031, 0.01], [0, 0.01]], {k: 'speck', f: '#d9bd92', r: 0.3, seg: 34}); for (let i = 0; i < 4; i++) { const a = i * 1.7, x = -0.63 + cos(a) * 0.014, z = 0.18 + sin(a) * 0.014; k.tube(i % 2 ? '#d99a55' : '#c98a45', [[x, 0.02, z], [x + cos(a) * 0.012, 0.1, z + sin(a) * 0.012]], 0.0042, {n: 3, k: 'wood', r: 0.6}); k.ball(i % 2 ? '#d99a55' : '#c98a45', [x + cos(a) * 0.015, 0.118, z + sin(a) * 0.015], i % 2 ? [0.012, 0.019, 0.005] : [0.009, 0.022, 0.004], {a: [0, a, 0], k: 'wood', r: 0.6}); } }, V(0, Y, 0)); o.traverse((m) => { if (m.isMesh) m.receiveShadow = true; }); } this.halo = s.put(new T.Mesh(new T.RingGeometry(0.86, 1, 48).rotateX(-PI / 2), new T.MeshBasicMaterial({color: '#ff9d2e', transparent: true, opacity: 0, depthWrite: false, toneMapped: false}))); this.halo.renderOrder = 2; this.ghost = this.hand();
			s.down = (e) => this.down(e); s.swipe = (e) => this.move(e); s.up = (e, off) => this.up(e, off); s.tick = (dt) => this.tick(dt); s.off = () => this.close(); s.desk = this; this.view('all');
		}
		close() { document.body.classList.remove('cooking'); if (this.lifted > 0) this.g.slip('face', 0); A.layers(null); for (const x of this.frees) x(); this.room.want.desk = null; this.closed = true; this.ui.layout(); }
		more() { this.layer = min(7, this.layer + 1); A.layers(this.layer); }
		view(n) { // close to the work; closer still for the small jobs
			const L = this.lay, z = {all: 1, work: this.tall ? 1 : 0.97, near: this.tall ? 0.95 : 0.92}[n]; this.looking = n; this.room.want.desk = z ? {y: 0.88, tilt: 0.045, eye: L.eye, high: L.high * z, wide: L.wide * z} : null;
		}

		/* ---------- where a finger is ---------- */
		sync() { const c = this.cam, r = this.room.cam; c.fov = r.fov; c.matrixWorld.multiplyMatrices(this.back2, r.matrixWorld); c.matrixWorldInverse.copy(c.matrixWorld).invert(); c.projectionMatrix.copy(r.projectionMatrix); c.projectionMatrixInverse.copy(r.projectionMatrixInverse); c.position.setFromMatrixPosition(c.matrixWorld); return c; }
		ray(x, y, h, out) { const c = this.sync(), o = c.position; out.set(x / this.room.w * 2 - 1, 1 - y / this.room.h * 2, 0.5).unproject(c).sub(o); return out.multiplyScalar((Y + h - o.y) / (abs(out.y) < 1e-4 ? -1e-4 : out.y)).add(o); }
		project(p, out) { out.copy(p).project(this.sync()); return out.set((out.x * 0.5 + 0.5) * this.room.w, (0.5 - out.y * 0.5) * this.room.h, out.z); }
		px(p) { return this.project(p, v3); }
		face() { return this.room.project(this.f.node('Head').getWorldPosition(v3), v3); } // his face on the screen
		toRoom(p) { return p.applyMatrix4(this.bench.matrixWorld); }
		toDesk(p) { return p.applyMatrix4(this.back2); }
		burst(name, o) { const z = this.lay.size; this.room.burst(name, {...o, at: this.toRoom(V().copy(o.at)), vel: V(...o.vel).applyAxisAngle(V(1, 0, 0), this.lay.lean).multiplyScalar(z).toArray(), size: o.size * z}); }
		scale(p) { const c = this.sync(); return this.room.h / 2 / Math.tan(c.fov * PI / 360) / max(0.1, c.position.distanceTo(p)); } // pixels per metre there

		/* ---------- things ---------- */
		// o: {r: size, foot: how far its middle is above its bottom, hold: how high it is carried, home: goes back, loose: rolls and bounces, zones: fn(thing) -> {p, r} magnet, over(dt), drop(), tap(), pour: {at: V, to: V, do(dt)}}
		add(obj, x, z, o) { const t = {o: obj, p: V(x, Y + (o.foot || 0), z), v: V(), r: 0.035, hold: 0.09, foot: 0, tilt: V(), want: V(), on: true, k: 1, ...o}; t.back = t.p.clone(); obj.position.copy(t.p); if (!obj.parent) this.s.put(obj); this.things.push(t); return t; }
		remove(t, keep) { const i = this.things.indexOf(t); if (i >= 0) this.things.splice(i, 1); for (const [id, f] of this.fingers) if (f.t === t) this.fingers.delete(id); if (!keep) this.s.drop(t.o); }
		pick(e) { let best = null, d0 = 1.0001; for (const t of this.things) { if (!t.on || t.held || (t.fly && t.fly.done) || !t.o.visible) continue; const p = this.px(v.copy(t.p).setY(t.p.y + (t.mid || 0))), R = max(34, t.r * this.scale(t.p) * 1.25), d = hypot(p.x - e.clientX, p.y - e.clientY) / R - (t.first || 0); if (d < d0) { d0 = d; best = t; } } return best; }
		down(e) {
			if (this.closed) return true; this.mark(); this.idle = 0; this.ghost.visible = false; this.used = true; try { this.g.canvas.setPointerCapture(e.pointerId); } catch (x) { /* already gone */ }
			const t = this.pick(e), f = {t, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, at: this.t, far: 0, p: V(), id: e.pointerId}; this.ray(e.clientX, e.clientY, 0, f.p); f.from = f.p.clone();
			if (t) { this.fingers.set(e.pointerId, f); t.fly = null; t.held = f; t.grabbed = true; t.v.set(0, 0, 0); A.sfx('pick'); if (t.start) t.start(f); return true; }
			if (this.rack && this.rack.down(f)) { f.rack = true; this.fingers.set(e.pointerId, f); return true; }
			this.fingers.set(e.pointerId, f); f.free = true; if (this.onDown) this.onDown(f); return true;
		}
		move(e) { const f = this.fingers.get(e.pointerId); if (!f) return; f.far = max(f.far, hypot(e.clientX - f.x0, e.clientY - f.y0)); f.x = e.clientX; f.y = e.clientY; if (f.rack) { const got = this.rack.move(f); if (got) { f.rack = false; f.t = got; got.held = f; got.grabbed = true; A.sfx('pick'); if (got.start) got.start(f); } } }
		up(e, off) {
			const f = this.fingers.get(e.pointerId); if (!f) return; this.fingers.delete(e.pointerId); this.idle = 0; const t = f.t; if (f.rack) { this.rack.up(f, off); return; } if (!t) { if (this.onUp) this.onUp(f, off); return; }
			t.held = null; if (!off && f.far < 10 && this.t - f.at < 0.45 && t.tap) { t.tap(); return; } if (t.drop && t.drop(off) === true) return; this.leave(t);
		}
		letGo(t) { t.held = null; for (const [id, f] of this.fingers) if (f.t === t) this.fingers.delete(id); }
		leave(t) { if (t.home) this.fly(t, t.back, 0.42); else if (abs(t.p.x) > (this.tall ? 0.2 : 0.55) || t.p.z < 0.1 || t.p.z > (this.tall ? 1.05 : 0.86)) this.fly(t, v.set(clamp(t.p.x, -0.3, 0.3), Y + t.foot, clamp(t.p.z, 0.3, 0.6)), 0.4); }
		fly(t, to, d, arc, done) { t.aimed = false; t.fly = {a: t.p.clone(), b: to.clone(), k: 0, d: d || 0.5, arc: arc === undefined ? 0.07 : arc, done}; t.want.set(0, 0, 0); }
		loose(t) { t.v.clampLength(0, 1.6); t.falls = true; }
		// a thing carried close to its place slides into it; far too is close enough for small hands
		// aim() gives a tall place {p: where to let go, q: a lower point of it}: what counts is where the finger is on the screen, as the child sees it
		sees(f, a) { const P = this.px(a.p), x = P.x, y = P.y, Q = this.px(a.q || a.p), dx = Q.x - x, dy = Q.y - y, L = dx * dx + dy * dy, k = L ? clamp(((f.x - x) * dx + (f.y - y) * dy) / L, 0, 1) : 0; return hypot(f.x - x - dx * k, f.y - y - dy * k) < max(56, (a.r || 0.085) * this.scale(a.p)); }
		finger(t, dt) {
			const f = t.held, g = this.ray(f.x, f.y, t.hold, v); if (t.lead) g.add(t.lead); const z = t.magnet && t.magnet(g); if (z) { const d = hypot(g.x - z.p.x, g.z - z.p.z), q = clamp(1.25 - d / z.r, 0, 1) * (z.pull === undefined ? 0.7 : z.pull); g.lerp(z.p, q); }
			const a = t.aim && t.aim(); t.aimed = !!(a && this.sees(f, a)); if (t.aimed) g.lerp(a.p, 0.88);
			g.x = clamp(g.x, -0.75, 0.75); g.z = clamp(g.z, 0.08, 1.05); w.copy(t.p); t.p.lerp(g, 1 - exp(-34 * dt)); t.v.lerp(w.sub(t.p).multiplyScalar(-1 / max(dt, 0.004)), 0.35);
			if (!t.stiff) { t.want.z = clamp(-t.v.x * 0.35, -0.5, 0.5) + (t.lean || 0); t.want.x = clamp(t.v.z * 0.3, -0.4, 0.4) + (t.bow || 0); } this.eyes.lerp(t.p, 0.3); if (t.over) t.over(dt, f);
		}
		tick(dt) {
			if (this.closed) return; this.t += dt; this.idle += dt; this.g.busyFor = 1; const T0 = this.things;
			for (const f of this.fingers.values()) if (f.free) { f.was = f.was || f.p.clone(); f.was.copy(f.p); this.ray(f.x, f.y, f.h || 0, f.p); if (this.onHold) this.onHold(f, dt); this.eyes.lerp(f.p, 0.25); }
			for (const t of T0.slice()) {
				if (t.held) this.finger(t, dt);
				else if (t.fly) { const y = t.fly; y.k = min(1, y.k + dt / y.d); t.p.lerpVectors(y.a, y.b, ease(y.k)); t.p.y += sin(y.k * PI) * y.arc; t.want.set(0, 0, 0); if (y.k >= 1) { t.fly = null; t.v.set(0, 0, 0); if (y.done) y.done(); else if (!t.quiet) A.sfx('cup'); } }
				else if (t.falls) { t.v.y -= 4.2 * dt; t.p.addScaledVector(t.v, dt); const fl = Y + t.foot; if (t.p.y < fl) { t.p.y = fl; if (t.v.y < -0.3) { t.v.y *= -0.34; t.squash = 1; if (t.land) t.land(); } else t.v.y = 0; t.v.x *= exp(-(t.slide || 5) * dt); t.v.z *= exp(-(t.slide || 5) * dt); if (t.rolls) t.want.x += t.v.z * dt / t.foot, (t.want.z -= t.v.x * dt / t.foot); } const xm = this.tall ? 0.185 : 0.5; if (abs(t.p.x) > xm) { t.v.x *= -0.5; t.p.x = clamp(t.p.x, -xm, xm); } /* never out of the picture */ const zm = this.tall ? 1 : 0.8; if (t.p.z < 0.16 || t.p.z > zm) { t.v.z *= -0.5; t.p.z = clamp(t.p.z, 0.16, zm); } if (t.v.lengthSq() < 1e-5 && t.p.y <= fl + 1e-4) t.falls = false; }
				if (t.own) t.own(dt); const o = t.o, k = 1 - exp(-16 * dt); o.position.copy(t.p); t.tilt.lerp(t.want, t.rolls ? 1 : k); if (!t.held && !t.falls && !t.rolls) t.want.multiplyScalar(exp(-9 * dt)); o.rotation.set(t.tilt.x, (t.turn || 0) + t.tilt.y, t.tilt.z); t.squash = damp(t.squash || 0, 0, 9, dt); const j = t.held ? 1.06 : 1, z = t.k * j; t.now = damp(t.now === undefined ? 0.01 : t.now, z, 14, dt); o.scale.set(t.now * (1 + 0.16 * t.squash), t.now * (1 - 0.24 * t.squash), t.now * (1 + 0.16 * t.squash));
			}
			for (let i = 0; i < T0.length; i++) for (let j = i + 1; j < T0.length; j++) { const a = T0[i], b = T0[j]; if (!a.loose || !b.loose || abs(a.p.y - b.p.y) > a.r + b.r) continue; const dx = b.p.x - a.p.x, dz = b.p.z - a.p.z, d = hypot(dx, dz), R = (a.r + b.r) * 0.86; if (d < R && d > 1e-5) { const q = (R - d) / d / 2; if (!a.held) { a.p.x -= dx * q; a.p.z -= dz * q; a.v.x -= dx * q * 6; a.v.z -= dz * q * 6; a.falls = true; } if (!b.held) { b.p.x += dx * q; b.p.z += dz * q; b.v.x += dx * q * 6; b.v.z += dz * q * 6; b.falls = true; } } }
			if (this.rack) this.rack.update(dt); if (this.step) this.step(dt); this.help(dt); this.fares(dt);
		}

		/* ---------- pouring: held over the place, a jug bends by itself, more the closer it is ---------- */
		pourer(t, o) { // o: {to: () => V, r, side: 1 | -1, lip: V in the jug, color, rate, gives(amount), wide}
			const st = this.s.put(new T.Mesh(new T.CylinderGeometry(1, 0.7, 1, 12, 1), new T.MeshStandardMaterial({color: o.color, roughness: 0.15}))); st.visible = false; let snd = 0; t.stiff = true; t.magnet = (g) => ({p: w.copy(o.to()).add(v3.set((o.side || 1) * 0.085, t.hold, 0)).setY(Y + t.hold), r: o.r || 0.17, pull: 0.55});
			t.over = (dt) => { const to = o.to(), d = hypot(t.p.x - to.x - (o.side || 1) * 0.085, t.p.z - to.z), k = clamp(1.35 - d / (o.r || 0.17), 0, 1); t.want.z = (o.side || 1) * 1.75 * ease(k); t.want.x = 0; const run = abs(t.tilt.z) > 1.05; st.visible = run; if (run) { v.copy(o.lip).applyQuaternion(t.o.quaternion).add(t.p); const bot = to.y, h = max(0.01, v.y - bot), r = (o.wide || 0.0055) * (0.75 + 0.3 * sin(this.t * 31)); st.scale.set(r, h, r); st.position.set((v.x * 2 + to.x) / 3, bot + h / 2, (v.z * 2 + to.z) / 3); o.gives((o.rate || 0.4) * dt * clamp((abs(t.tilt.z) - 1.05) / 0.5, 0.15, 1), st.position); snd -= dt; if (snd <= 0) { snd = 0.16; A.sfx('pour'); } } };
			const old = t.drop; t.drop = (off) => { st.visible = false; return old && old(off); }; t.stream = st; t.tap = () => { const to = o.to(); this.fly(t, v.set(to.x + (o.side || 1) * 0.085, Y + t.hold, to.z), 0.4, 0.05, () => { let n = 0; t.auto = true; const over = t.own; t.own = (dt) => { n += dt; t.over(dt); if (n > 1.1) { t.own = over; t.auto = false; t.drop(); this.leave(t); } }; }); }; return t;
		}
		puff(p, n, colors, size) { this.burst('bubble', {n: n || 8, at: p, vel: [0, 0.22, 0.02], g: 0.02, size: size || 0.012, life: 0.9, spread: 0.03, push: 0.16, colors: colors || ['#fffaf0'], floor: false}); }

		/* ---------- the hand that shows how ---------- */
		hand() { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.lineWidth = 7; x.lineJoin = x.lineCap = 'round'; x.strokeStyle = '#4a2c17'; x.fillStyle = '#fffaf0'; x.beginPath(); x.moveTo(46, 72); x.lineTo(46, 22); x.quadraticCurveTo(55, 8, 64, 22); x.lineTo(64, 56); x.quadraticCurveTo(74, 46, 81, 58); x.quadraticCurveTo(91, 50, 97, 63); x.quadraticCurveTo(110, 60, 110, 74); x.lineTo(108, 94); x.quadraticCurveTo(102, 118, 78, 118); x.lineTo(66, 118); x.quadraticCurveTo(52, 116, 42, 100); x.lineTo(23, 78); x.quadraticCurveTo(24, 62, 38, 68); x.closePath(); x.fill(); x.stroke(); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; const h = new T.Sprite(new T.SpriteMaterial({map: t, transparent: true, depthTest: false, toneMapped: false})); h.center.set(0.42, 0.88); h.renderOrder = 20; h.visible = false; this.frees.push(() => { t.dispose(); h.material.dispose(); }); this.bench.add(h); this.frees.push(() => h.removeFromParent()); return h; }
		// tip() gives what could be done next: {from, to, how: 'drag' | 'round' | 'tap', thing}
		help(dt) {
			const h = this.ghost, tip = this.tip && this.idle > (this.used ? 4 : 1.2) && !this.s.g.flow.busy ? this.tip() : null, H = this.halo.material; if (!tip) { h.visible = false; H.opacity = damp(H.opacity, 0, 9, dt); this.tipK = 0; return; }
			this.tipK = ((this.tipK || 0) + dt / 1.9) % 1.25; const k = min(1, this.tipK), e = tip.how === 'tap' ? 0 : ease(clamp((k - 0.15) / 0.65, 0, 1)); h.visible = true; h.material.opacity = clamp(min(k * 7, (1.12 - this.tipK) * 7), 0, 1); const s = 0.052; h.scale.set(s, s, 1);
			if (tip.how === 'round') { const a = k * TAU * 1.5; h.position.set(tip.from.x + cos(a) * tip.r, tip.from.y + 0.02, tip.from.z + sin(a) * tip.r); } else { h.position.lerpVectors(tip.from, tip.to || tip.from, e); h.position.y += 0.03 + sin(e * PI) * 0.04 - (tip.how === 'tap' ? 0.018 * abs(sin(k * PI * 2)) : 0); }
			this.halo.position.set(tip.from.x, Y + 0.002, tip.from.z); const r = (tip.size || 0.05) * (1 + 0.1 * sin(this.t * 6)); this.halo.scale.set(r, 1, r); H.opacity = damp(H.opacity, 0.75, 6, dt); if (tip.thing) tip.thing.squash = max(tip.thing.squash || 0, 0.35 * abs(sin(this.t * 5)));
		}

		/* ---------- Fares: watches the finger, keeps his hands on the worktop, leans in, and has opinions ---------- */
		fares(dt) {
			const f = this.f; if (this.eating) return; f.leanWant.set(f.act ? 0 : 0.012 + 0.01 * sin(this.t * 0.7), 0, -this.eyes.x * 0.1); this.g.lookAt(this.toRoom(w.copy(this.eyes)), 11); f.gazeWant.y = clamp(f.gazeWant.y, -0.6, 0.55); /* eyes stay open and visible */
			if (!f.act || this.holds) { const j = 0.004 * sin(this.t * 2.1); for (const q of ['L', 'R']) { v.copy(this.holds && this.holds[q] || this.rest[q]); v.y += q === 'L' ? j : -j; f.reach(q, this.toRoom(v), 0, 12); } } else { f.reach('L', null); f.reach('R', null); }
			if (this.lifted > 0 && (this.lifted -= dt) <= 0) this.g.slip('face', 0); this.acts -= dt; if (this.idle > 7 && this.acts < 0 && !f.act) { this.acts = 9; f.do(['think', 'nod', 'smell', 'Wink'][floor(rnd(0, 4))]); }
		}
		react(name, o) { if (this.eating || (this.f.act && !(o && o.now))) return; this.f.do(name, o); this.acts = 6; if (['surprising', 'up', 'Laugh', 'Sour', 'love', 'clap', 'cold'].includes(name) && ['glasses', 'bigglasses', 'starglasses', 'sunnies', 'hearts'].includes(this.g.outfit.on.face)) { this.g.slip('face', -2.6); this.lifted = 1.9; } if (name === 'Laugh') A.sfx('giggle'); }
		// Fares eats something real. The camera goes to his face and comes back
		eat(dish, then, plane) {
			const {g, f, s} = this; this.eating = true; const keep = this.looking; this.view('eat'); this.ghost.visible = false; g.food = dish; this.room.scene.attach(dish); const big = dish.scale.x, own = dish.userData.food.size, turn = dish.quaternion.clone(), from = dish.position.clone(), to = V(-0.075, 0.665, 0.235); if (YF.Tummy.full(g.full)) g.full = 0.8;
			s.run([{s: 'reach', d: plane ? 1.5 : 0.42, on: () => { g.held = {g: dish, side: 'R'}; f.reach('L', null); }, tick: (k) => { dish.position.lerpVectors(from, to, ease(k)); dish.position.y += sin(k * PI) * 0.05; dish.quaternion.slerpQuaternions(turn, q0.identity(), ease(k)); dish.scale.setScalar(big + (own - big) * k); if (plane) { dish.position.x += 0.13 * sin(k * TAU); dish.position.y += 0.05 * sin(k * TAU * 1.5); dish.rotateZ(0.6 * cos(k * TAU) * sin(k * PI)); } g.lookAt(dish.position, 14); }}, ...g.meal(dish).slice(0, -3), s.call(() => { g.dropFood(); f.ext.fill(0); f.eatLock = 0; f.leanWant.set(0, 0, 0); g.close = 0; }), s.act(['Yum', 'love', 'Laugh'][floor(rnd(0, 3))]), s.call(() => { this.eating = false; if (!this.closed) { this.view(keep); then(); } })]);
		}
	}

	/* ---------- a tray that slides sideways: any number of things in little bowls ---------- */
	class Rack { // list: [{id, make: (kit) => void, size, use: (desk, x, z, finger) => thing}]
		constructor(desk, list, o) {
			this.desk = desk; this.list = list; this.o = o = {gap: 0.098, z: desk.tall ? 0.86 : 0.7, y: 0.012, wide: desk.tall ? 0.235 : 0.42, ...o}; this.x = 0; this.vx = 0; this.max = max(0, (list.length - 1) * o.gap / 2 - o.wide + 0.06); this.group = desk.s.put(new T.Group(), V(0, Y, o.z)); this.x = this.goal = this.max;
			const k = new YF.Kit(); k.slab('#d3965a', [0, 0, 0], [o.wide * 2 + 0.05, 0.014, 0.112], 0.006, {k: 'wood', f: '#c4864a', r: 0.5}); this.base = k.mesh({}); this.base.receiveShadow = true; this.group.add(this.base); const b = new YF.Kit(); b.lathe('#fff6e6', [0, 0, 0], [[0, 0.002], [0.026, 0.002], [0.04, 0.02], [0.0425, 0.021], [0.039, 0.016], [0.025, 0.006], [0, 0.005]], {r: 0.25, seg: 26}); this.bowls = new T.InstancedMesh(b.geometry(), YF.stuff({}), list.length); this.bowls.frustumCulled = false; this.group.add(this.bowls);
			this.cells = list.map((it, i) => ({it, i, o: null, k: 0})); this.zone = {p: V(), r: 1};
			const G = o.tabs || [], tz = desk.tall ? -0.102 : -0.092, tg = desk.tall ? 0.45 / G.length : 0.085, tr = desk.tall ? min(0.033, tg * 0.47) : 0.028; this.tabs = G.map((b, i) => { const k = new YF.Kit(); k.cyl(b.color, [0, 0.003, 0], tr, tr, 0.008, {r: 0.35, seg: 36}); k.cyl('#fff8ea', [0, 0.0066, 0], tr * 0.86, tr * 0.86, 0.004, {r: 0.4, seg: 36}); const m = k.mesh({}), q = new YF.Kit(); b.make(q); const t = q.mesh({}); t.position.y = 0.011; t.scale.setScalar(b.size * tr / 0.03); const c = new T.Group(); c.add(m, t); c.position.set((i - (G.length - 1) / 2) * tg, 0, tz); this.group.add(c); return {o: c, r: tr, x: c.position.x, first: list.findIndex((e) => e.g === b.id), id: b.id, k: 1}; });
		}
		at(i) { return (i - (this.list.length - 1) / 2) * this.o.gap + this.x; }
		hits(f) { const p = this.desk.ray(f.x, f.y, 0.02, v); return abs(p.z - this.o.z) < 0.066 && abs(p.x) < this.o.wide + 0.04 ? p : null; }
		tab(f) { const p = this.desk.ray(f.x, f.y, 0.01, v); return this.tabs.find((t) => hypot(p.x - t.x, p.z - this.o.z - t.o.position.z) < t.r * 1.2); }
		jump(id) { const t = this.tabs.find((q) => q.id === id); if (!t) return; t.k = 1.3; this.vx = 0; this.goal = clamp(-this.o.wide + 0.07 - (t.first - (this.list.length - 1) / 2) * this.o.gap, -this.max, this.max); A.sfx('tick'); A.touch(this.tabs.indexOf(t) / this.tabs.length, 'marimba', 0.4); }
		down(f) { const b = this.tab(f); if (b) { f.tab = true; this.touched = this.desk.t; this.jump(b.id); return true; } const p = this.hits(f); if (!p) return false; this.touched = this.desk.t; f.rx = p.x; f.x1 = this.x; f.cell = this.cells.reduce((a, c) => (abs(this.at(c.i) - p.x) < abs(this.at(a.i) - p.x) ? c : a)); if (abs(this.at(f.cell.i) - p.x) > this.o.gap * 0.6) f.cell = null; this.vx = 0; return true; }
		move(f) { if (f.tab) return null; const p = this.desk.ray(f.x, f.y, 0.02, v), dx = abs(f.x - f.x0), dy = f.y0 - f.y; if (f.cell && ((!f.slide && dy > 12 && dy > dx * 0.8) || p.z < this.o.z - 0.07)) return this.out(f.cell, f); if (f.slide || dx > 10) { f.slide = true; const was = this.x; this.x = clamp(f.x1 + p.x - f.rx, -this.max - 0.04, this.max + 0.04); this.vx = this.vx * 0.6 + (this.x - was) * 0.4 * 60; } return null; }
		up(f, off) { if (!off && !f.tab && !f.slide && f.cell) { const t = this.out(f.cell, f); if (t) { t.held = null; if (t.tap) t.tap(); else this.desk.leave(t); } } }
		out(c) { const t = c.it.use(this.desk, this.at(c.i), this.o.z, c.it); if (t) { t.p.set(this.at(c.i), Y + 0.05, this.o.z); c.k = 0.3; } return t; }
		spot(id, out) { const c = this.cells.find((q) => q.it.id === id); return c ? out.set(this.at(c.i), Y + 0.03, this.o.z) : null; }
		show(id, hint) { if (hint && this.touched !== undefined && this.desk.t - this.touched < 15) return; const c = this.cells.find((q) => q.it.id === id); if (c) this.goal = clamp(-(c.i - (this.list.length - 1) / 2) * this.o.gap, -this.max, this.max); }
		update(dt) {
			const mid = this.cells.reduce((a, c) => (abs(this.at(c.i)) < abs(this.at(a.i)) ? c : a)).it.g; for (const t of this.tabs) { t.k = damp(t.k, t.id === mid ? 1.14 : 0.94, 9, dt); t.o.scale.setScalar(t.k); t.o.position.y = t.id === mid ? 0.006 : 0; } const held = [...this.desk.fingers.values()].some((f) => f.rack && !f.tab); if (!held) { this.x += this.vx * dt; this.vx *= exp(-3.2 * dt); if (abs(this.x) > this.max) { this.x = damp(this.x, clamp(this.x, -this.max, this.max), 14, dt); this.vx = 0; } if (this.goal !== undefined) { this.x = damp(this.x, this.goal, 5, dt); if (abs(this.x - this.goal) < 0.001) this.goal = undefined; } } else this.goal = undefined;
			for (const c of this.cells) { const x = this.at(c.i), see = clamp((this.o.wide + 0.012 - abs(x)) / 0.045, 0, 1); if (see > 0 && !c.o) { const k = new YF.Kit(); c.it.make(k); c.o = k.mesh({}); c.o.castShadow = false; this.group.add(c.o); } c.k = damp(c.k, 1, 6, dt); const s = max(0.001, see); this.bowls.setMatrixAt(c.i, m4.compose(v.set(x, 0.006, 0), q0.identity(), w.set(s, s, s))); if (c.o) { c.o.visible = see > 0.02; const z = (c.it.size || 1) * s * c.k; c.o.scale.setScalar(z); c.o.position.set(x, this.o.y + (c.it.up || 0.012) * s, 0); c.o.rotation.y = 0.25 * sin(this.desk.t * 0.9 + c.i); } } this.bowls.instanceMatrix.needsUpdate = true;
		}
		free() { this.bowls.geometry.dispose(); this.bowls.material.dispose(); this.bowls.dispose(); this.bowls.removeFromParent(); this.desk.s.drop(this.group); if (this.desk.rack === this) this.desk.rack = null; }
	}

	// a piece of the dough, exactly as it lies there, as something solid to hold and bite
	function carve(d, look, inside, crumb, unit) {
		const n = d.n, on = new Uint8Array(n * n), P = [], C = [], F = [], R = [], X = [], id = new Int32Array(n * n).fill(-1), s = look.cv.width, ink = look.ink.getImageData(0, 0, s, s).data, raw = look.u.uRaw.value, gold = look.u.uGold.value, bake = look.u.uBake.value, fl = c0.clone().set(crumb || '#fbe7c0').toArray(); let cx = 0, cz = 0, cnt = 0;
		for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const p = j * n + i; if (d.h[p] > 0.0022 && inside(d.wx(i), d.wx(j))) { on[p] = 1; cx += d.wx(i); cz += d.wx(j); cnt++; } } if (cnt < 12) return null; cx /= cnt; cz /= cnt;
		// the torn edge follows a soft line, not the squares of the field
		const sx = new Float32Array(n * n), sz = new Float32Array(n * n), rim = []; for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const p = j * n + i; sx[p] = d.wx(i); sz[p] = d.wx(j); if (on[p] && !(on[p - 1] && on[p + 1] && on[p - n] && on[p + n])) rim.push(p); } const edge = new Set(rim), ring8 = [1, -1, n, -n, n + 1, n - 1, -n + 1, -n - 1]; for (let k = 0; k < 4; k++) { const nx = rim.map((p) => { let x = sx[p], z = sz[p], c = 1; for (const o of ring8) if (edge.has(p + o)) { x += sx[p + o]; z += sz[p + o]; c++; } return [x / c, z / c]; }); rim.forEach((p, i) => { sx[p] = nx[i][0]; sz[p] = nx[i][1]; }); }
		const lin = (q) => (q <= 0.04045 ? q / 12.92 : ((q + 0.055) / 1.055) ** 2.4), vert = (i, j, y, c, r) => { P.push((sx[j * n + i] - cx) / unit, y / unit, (sz[j * n + i] - cz) / unit); C.push(...c); F.push(...fl); R.push(r, 1, 0); return P.length / 3 - 1; };
		for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const p = j * n + i; if (!on[p]) continue; const h = d.h[p], b = clamp(bake * (0.75 + 0.35 * sin(i * 0.7) * sin(j * 0.9)), 0, 1), q = (floor((d.wx(j) / look.u.uSize.value + 0.5) * s) * s + floor((d.wx(i) / look.u.uSize.value + 0.5) * s)) * 4, a = ink[q + 3] / 255, col = [0, 1, 2].map((k) => { const base = raw.toArray()[k] * (1 - b) + gold.toArray()[k] * 1.08 * b; return base * (1 - a) + lin(ink[q + k] / 255) * a; }); id[p] = vert(i, j, h, col, a > 0.4 ? 0.3 : 0.7); }
		const wall = (a, b) => { const q = [a, b].map((p) => [p % n, floor(p / n), d.h[p]]), t = q.map(([i, j, h]) => [vert(i, j, h, fl, 0.95), vert(i, j, 0, fl, 0.95)]); X.push(t[0][0], t[0][1], t[1][0], t[1][0], t[0][1], t[1][1]); };
		for (let j = 1; j < n - 2; j++) for (let i = 1; i < n - 2; i++) { const p = j * n + i, k = [p, p + 1, p + n, p + n + 1]; if (k.every((q) => id[q] >= 0)) { X.push(id[k[0]], id[k[2]], id[k[1]], id[k[1]], id[k[2]], id[k[3]]); const full = (q) => [q, q + 1, q + n, q + n + 1].every((r) => id[r] >= 0); if (!full(p - n)) wall(k[1], k[0]); if (!full(p + n)) wall(k[2], k[3]); if (!full(p - 1)) wall(k[0], k[2]); if (!full(p + 1)) wall(k[3], k[1]); } }
		if (X.length < 24) return null; const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.setAttribute('aFlesh', new T.Float32BufferAttribute(F, 3)); g.setAttribute('aSurf', new T.Float32BufferAttribute(R, 3)); g.setIndex(X); g.computeVertexNormals(); for (let p = 0; p < on.length; p++) if (on[p]) d.h[p] = 0; d.dirty = true; return {g, x: cx, z: cz, cells: cnt};
	}
	YF.BENCH = {wide: {y: 0.62, lean: 0.46, size: 1.38, high: 1.2, wide: 1.32, eye: 0.21}, tall: {y: 0.59, lean: 0.46, size: 1, high: 1.1, wide: 0.5, eye: 0.205}};
	Object.assign(YF, {Desk, Rack, Stuck, carve}); YF.COOK = {V, Y, clamp, ease, rnd, damp};
})();
