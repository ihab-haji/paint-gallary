/* Kitty Chase — the camera. One rig, six shots: menu drift, showroom, face, intro swoop, run chase, game-over orbit.
   Every shot produces a target pose; changing shot blends from the pose on screen, so there is never a cut.
   All smoothing is KC.damp (frame-rate independent). Portrait screens get a higher, further camera so all three lanes fit. */
(function () {
	'use strict';
	var KC = window.KC, THREE = window.THREE, C = KC.Cam = {};
	var cam = null, V = function () { return new THREE.Vector3(); };
	var st = {mode: 'menu', blend: 1, dur: 1, swoop: 0, from: {p: V(), l: V(), f: 50}, to: {p: V(), l: V(), f: 50}, cur: {p: V(), l: V(), f: 50},
		cx: 0, fl: 0, jy: 0, add: 0, back: 0, shake: 0, ang: 0, rad: 4, oh: 1.7, roll: 0, first: true};
	C.aspect = 1.6; C.shakeOn = true; C.calm = false;
	C.init = function (camera) { cam = camera; st.first = true; };
	// dur: seconds to blend from the current picture; swoop: 0..1 adds a sideways dip on the way (the start of a run)
	C.setMode = function (mode, dur, swoop, f) {
		st.from.p.copy(st.cur.p); st.from.l.copy(st.cur.l); st.from.f = st.cur.f;
		st.mode = mode; st.blend = st.first ? 1 : 0; st.dur = dur || 1; st.swoop = swoop || 0;
		st.zoom = mode === 'face' || st.face; st.face = mode === 'face' ? f : null;
		if (mode === 'over' && f) { st.ot = 0; st.ang = Math.atan2(st.cur.p.x - f.x, st.cur.p.z - f.z); st.rad = Math.max(3, Math.min(9, Math.hypot(st.cur.p.x - f.x, st.cur.p.z - f.z))); st.oh = st.cur.p.y - f.y; }
		if (mode === 'run' && f) { st.cx = f.x * 0.62; st.fl = f.floor; st.jy = 0; }
	};
	// the world moved by dz (a new run starts back at the origin): keep the picture
	C.rebase = function (dz) { st.from.p.z += dz; st.from.l.z += dz; st.cur.p.z += dz; st.cur.l.z += dz; };
	C.kick = function (a) { if (C.shakeOn && !C.calm) st.shake = Math.max(st.shake, a); };
	// f: {x, y, z, floor, k (0..1 speed), boost, fly}
	C.update = function (dt, t, f) {
		var to = st.to, cur = st.cur, port = C.aspect < 1, k, fb, dist, hgt, need, fl;
		if (st.mode === 'run') {
			// need: half the street width that must fit at the runner's depth (portrait shows the far lane a little further on)
			fb = port ? 68 : 56; need = port ? 2.5 : 3.3;
			dist = KC.clamp(need / (Math.tan(fb * Math.PI / 360) * C.aspect), 4.7, 9); hgt = 1.3 + dist * 0.33;
			// a giant is seen from further off, a tiny runner from closer and lower
			k = f.size || 1; k = k > 1 ? 1 + (k - 1) * 0.42 : 1 - (1 - k) * 0.42; dist *= k; hgt *= k;
			fl = f.fly ? f.y - 0.6 : f.air ? f.y * 0.55 + 0.5 : f.floor;
			st.cx = KC.damp(st.cx, f.x * 0.62, 7, dt); st.fl = KC.damp(st.fl, fl, f.fly ? 3 : 5.5, dt);
			st.jy = KC.damp(st.jy, f.fly || f.air ? 0 : (f.y - f.floor) * 0.38, 9, dt);
			st.add = KC.damp(st.add, f.k * 5 + (f.boost ? 8 : 0), 3, dt); st.back = KC.damp(st.back, (f.boost ? 0.9 : 0) + (f.fly ? 1.6 : 0), 3, dt);
			to.p.set(st.cx, st.fl + hgt + st.jy + (f.fly ? 0.5 : 0), f.z + dist + st.back);
			to.l.set(st.cx + (f.x - st.cx) * 0.6, st.fl + 1.15 + st.jy * 0.8, f.z - (3 + dist * 0.9));
			to.f = fb + st.add;
		} else if (st.mode === 'menu') {
			k = port ? 1.32 : 1;
			to.p.set(f.x + Math.sin(t * 0.14) * (C.calm ? 0.3 : 1.25) + 0.35, 1.28 + Math.sin(t * 0.1) * 0.1, f.z + 4.5 * k); to.l.set(f.x, 0.74, f.z); to.f = port ? 46 : 36;
			// C.aside: a board covers the right half (the wardrobe): kid and cat move into the free half
			st.side = KC.damp(st.side || 0, C.aside && !port ? 1.25 : 0, 5, dt); to.p.x += st.side; to.l.x += st.side;
		} else if (st.mode === 'showroom') {
			k = port ? 1.3 : 1;
			to.p.set(f.x + Math.sin(t * 0.2) * 0.3, 1.6, f.z + 5.7 * k); to.l.set(f.x, port ? 0.98 : 0.66, f.z + 0.2); to.f = port ? 48 : 34;
		} else if (st.mode === 'face') {
			// straight on through a long lens: at six metres the face keeps the proportions of its (orthographic) reference picture
			k = st.face; hgt = k.root.position.y + k.face.y; dist = 6;
			to.p.set(k.root.position.x, hgt, k.root.position.z + dist); to.l.set(k.root.position.x, hgt, k.root.position.z);
			to.f = Math.atan(Math.max(k.face.h, k.face.w / C.aspect) / 2 / (dist - 0.08)) * 360 / Math.PI;
		} else {   // 'over': a slow swing from side to side in front of the kid and the cat (never round the back, never into a wall)
			st.ot = (st.ot || 0) + dt; st.ang = KC.damp(st.ang, Math.sin(st.ot * (C.calm ? 0.14 : 0.3)) * 0.8, 1.4, dt); st.rad = KC.damp(st.rad, port ? 6.6 : 4.6, 1.6, dt); st.oh = KC.damp(st.oh, 1.65, 1.6, dt);
			to.p.set(f.x + Math.sin(st.ang) * st.rad, f.y + st.oh, f.z + Math.cos(st.ang) * st.rad); to.l.set(f.x, f.y + 0.62, f.z); to.f = port ? 50 : 40;
			// the score board covers the right half (or the bottom, in portrait): keep the cuddle in the free part
			if (port) to.l.y -= 2.35; else { k = 1.15; to.p.x += Math.cos(st.ang) * k; to.p.z -= Math.sin(st.ang) * k; to.l.x += Math.cos(st.ang) * k; to.l.z -= Math.sin(st.ang) * k; }
		}
		if (st.first) { st.first = false; st.blend = 1; }
		if (st.blend < 1) st.blend = Math.min(1, st.blend + dt / st.dur);
		k = st.blend; k = k * k * k * (k * (k * 6 - 15) + 10);
		cur.p.lerpVectors(st.from.p, to.p, k); cur.l.lerpVectors(st.from.l, to.l, k); cur.f = st.zoom ? st.from.f * Math.pow(to.f / st.from.f, k) : st.from.f + (to.f - st.from.f) * k;   // a steady zoom into and out of the face
		if (st.swoop && k < 1) { cur.p.x += Math.sin(Math.PI * k) * st.swoop * 2.2; cur.p.y -= Math.sin(Math.PI * k) * st.swoop * 0.35; }
		cam.position.copy(cur.p);
		if (st.shake > 0.001) { cam.position.x += Math.sin(t * 71) * st.shake; cam.position.y += Math.sin(t * 93 + 1.3) * st.shake * 0.7; st.shake = KC.damp(st.shake, 0, 9, dt); }
		cam.lookAt(cur.l);
		if (st.mode === 'run' && !C.calm) { st.roll = KC.damp(st.roll, (st.cx - f.x * 0.62) * 0.02, 8, dt); cam.rotateZ(st.roll); }
		if (Math.abs(cam.fov - cur.f) > 0.01 || cam.aspect !== C.aspect) { cam.fov = cur.f; cam.aspect = C.aspect; cam.updateProjectionMatrix(); }
	};
})();
