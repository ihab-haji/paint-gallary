/* Kitty Chase: the family cat, a fluffy cream Himalayan with grey-brown points and big blue eyes.
   Plain script, needs THREE and kids.js (KC.CharKit). Same shape as a kid:

     const cat = KC.Cat.build({quality: 'high' | 'low'})
     scene.add(cat.root)        paws at y = 0, faces -Z, cat.height in metres
     cat.play('run', {fade})    idle, run, jump, sit, happy, cuddle, peek
     cat.setSpeed(k)  cat.setLean(v)  cat.setGrounded(b)  cat.update(dt)  cat.dispose()
     cat.equip(['bow', 'bell'])  wardrobe; [] takes them off

   cuddle: the torso is centred on root's origin, upright, so parent root to kid.anchors.cuddle.
   peek:   root's origin is the top of the ledge she peeks over; only head and front paws rise above y = 0. */
(function () {
	'use strict';
	const T = window.THREE;
	const KC = (window.KC = window.KC || {});
	const {Rig, Mesher, Spring, Tracker, grid, loft, limb, ball, sweep, makeEye, eyeMaterial, rng, xf, clamp, lerp, smooth, gauss, V, PI, TAU, DEG} = KC.CharKit;

	const CREAM = '#fffaf0';
	const SHADE = '#f0dfc6';
	const POINT = '#8f7868';
	const DARK = '#6f5d52';
	const EYE = {iris: '#55b4f0', dark: '#2573c4', glow: '#bdeeff', rim: '#123a6b', glow2: 'rgba(215,247,255,0.85)', sclera: '#dde8f1', size: 0.72, pupil: 0.5, slit: 0.62};

	// pose = one flat array; states write it, play() cross-fades it
	const N = ['x', 'y', 'z', 'rx', 'ry', 'rz', 'len', 'cx', 'cy', 'cz', 'hx', 'hy', 'hz', 'fl0', 'fl1', 'fl2', 'fr0', 'fr1', 'fr2', 'hl0', 'hl1', 'hl2', 'hr0', 'hr1', 'hr2',
		't0', 't1', 't2', 't3', 't4', 'tz', 'tw', 'ear', 'earTw', 'lid', 'happy', 'mouth', 'sq'];
	const I = {};
	N.forEach((n, i) => (I[n] = i));
	const DEF = {idle: {fade: 0.3}, run: {fade: 0.18}, jump: {fade: 0.1, restart: true}, sit: {fade: 0.4}, happy: {fade: 0.3}, cuddle: {fade: 0.35}, peek: {fade: 0.2, restart: true}};
	let furMat = null;

	// a fluffy ellipsoid: lobes of fur that hang a little; amp in fractions of the radius
	function fluff(rx, ry, rz, nu, nv, amp, fu, fv, seed) {
		return grid(nu, nv, (u, v, o) => {
			const az = u * TAU;
			const el = v * PI;
			const s = Math.pow(0.5 + 0.5 * Math.sin(az * fu + Math.sin(el * 3 + seed) * 1.4) * Math.sin(el * fv + seed), 1.7);
			const r = 1 + amp * s * Math.sin(el);
			o.set(Math.sin(az) * Math.sin(el) * rx * r, (-Math.cos(el) - amp * 0.6 * s * Math.sin(el)) * ry, Math.cos(az) * Math.sin(el) * rz * r);
		});
	}

	function build(opts = {}) {
		const hi = opts.quality !== 'low';
		const root = new T.Group();
		root.name = 'cat';
		const bank = new T.Group();
		const model = new T.Group();
		model.rotation.y = PI;
		root.add(bank);
		bank.add(model);
		const rig = new Rig(model);
		rig.bone('hips', null, 0, 0.2, -0.13);
		rig.bone('chest', 'hips', 0, 0.01, 0.2);
		rig.bone('hc', 'chest', 0, 0.15, 0.095);
		const HEAD = {rx: 0.138, ry: 0.114, rz: 0.112, cy: 0.05, cz: 0.02};
		const headZ = (x, y) => HEAD.cz + HEAD.rz * Math.sqrt(Math.max(0, 1 - (x / HEAD.rx) ** 2 - ((y - HEAD.cy) / HEAD.ry) ** 2));
		const eyes = [];
		const ER = 0.039;
		for (let s = -1; s <= 1; s += 2) {
			const n = s > 0 ? 'L' : 'R';
			const at = V(s * 0.056, 0.06, headZ(0.056, 0.06) - ER * 0.62);
			['eye', 'lidU', 'lidD'].forEach((b) => rig.bone(b + n, 'hc', at.x, at.y, at.z));
			rig.b['eye' + n].rotation.order = 'YXZ';
			rig.bone('ear' + n, 'hc', s * 0.08, 0.132, 0.0);
			eyes.push({side: s, at, ball: rig.b['eye' + n], up: rig.b['lidU' + n], low: rig.b['lidD' + n]});
			rig.bone('f' + n, 'chest', s * 0.066, -0.03, 0.035);
			rig.bone('f' + n + '1', 'f' + n, 0, -0.085, 0);
			rig.bone('h' + n, 'hips', s * 0.078, -0.02, -0.015);
			rig.bone('h' + n + '1', 'h' + n, 0, -0.085, 0);
		}
		rig.bone('glint', 'hc');
		rig.bone('jaw', 'hc', 0, -0.012, 0.1);
		rig.bone('t0', 'hips', 0, 0.075, -0.13);
		for (let i = 1; i < 5; i++) rig.bone('t' + i, 't' + (i - 1), 0, 0.075, 0);

		const B = new Mesher(rig);
		const E = new Mesher(rig);
		const C = (hex) => new T.Color(hex);
		const cCream = C(CREAM);
		const cShade = C(SHADE);
		const cPoint = C(POINT);
		const cDark = C(DARK);
		const seg = (n) => (hi ? n : Math.max(6, Math.round(n * 0.6)));
		// fur colour: cream, warmer in the valleys between lobes and underneath
		const fur = (rx, ry, rz, amp, point = 0) => (col, x, y, z) => {
			const s = (Math.hypot(x / rx, y / ry, z / rz) - 1) / (amp || 1);
			col.copy(cShade).lerp(cCream, smooth(-0.05, 0.45, s) * smooth(-ry * 1.2, -ry * 0.3, y) * 0.8 + 0.2);
			if (point) col.lerp(cPoint, point);
		};
		const puff = (bone, x, y, z, rx, ry, rz, amp, fu, fv, seed, point, nu = 20, nv = 12) => {
			const f = fur(rx, ry, rz, amp, point);
			B.add(fluff(rx, ry, rz, seg(nu), seg(nv), amp, fu, fv, seed), (col, px, py, pz) => f(col, px - x, py - y, pz - z), bone, xf(x, y, z));
		};
		const tq = new T.Quaternion();
		const tm = new T.Matrix4();
		const down = V(0, -1, 0);
		// a soft fur tip pointing along (dx, dy, dz): the fluff is a fringe on the outline, the volumes stay smooth
		const tuft = (bone, x, y, z, dx, dy, dz, len, r, point = 0) => {
			tq.setFromUnitVectors(down, V(dx, dy, dz).normalize());
			B.add(limb(r, r * 0.3, len, seg(7), 0, 0, 2), cCream.clone().lerp(cShade, 0.2).lerp(cPoint, point), bone, tm.compose(V(x, y, z), tq, V(1, 1, 0.75)));
		};
		// a soft clump of fur lying on an ellipsoid (centre, radii), from direction d0 to d1: wide, rounded at the tip
		const tipProf = (W) => (s) => W * smooth(-0.05, 0.25, s) * (s < 0.7 ? 1 : Math.sqrt(Math.max(0.03, 1 - ((s - 0.7) / 0.3) ** 2)));
		const clump = (bone, cx, cy, cz, rx, ry, rz, d0, d1, w, lift, point = 0) => {
			const n = hi ? 6 : 4;
			const ring = hi ? 6 : 4;
			const pts = [];
			const nrm = [];
			for (let i = 0; i <= n; i++) {
				const s = i / n;
				const d = d0.clone().lerp(d1, s).normalize();
				pts.push(V(cx + d.x * rx, cy + d.y * ry, cz + d.z * rz).addScaledVector(d, 0.003 + lift * Math.sin(PI * Math.min(1, s * 0.85 + 0.1))));
				nrm.push(d);
			}
			B.add(sweep(pts, nrm, tipProf(w), tipProf(w * 0.28), ring), (col, x, y, z, k) => col.copy(cShade).lerp(cCream, 0.55 + 0.45 * smooth(0, 0.6, Math.floor(k / (ring + 1)) / n)).lerp(cPoint, point), bone);
		};
		// body: haunches, belly, chest ruff, mane
		puff('hips', 0, 0.035, 0.02, 0.124, 0.124, 0.152, 0.06, 4, 3, 1);
		puff('chest', 0, 0.0, -0.085, 0.118, 0.114, 0.13, 0.05, 4, 3, 2);
		puff('chest', 0, 0.005, 0.04, 0.13, 0.14, 0.12, 0.07, 5, 3, 3);
		puff('chest', 0, 0.09, 0.075, 0.108, 0.092, 0.092, 0.06, 5, 3, 4, 0, 16, 10);
		for (let i = 0; i < 7; i++) {
			const a = lerp(-1.9, 1.9, i / 6);
			clump('chest', 0, 0.005, 0.04, 0.13, 0.14, 0.12, V(Math.sin(a) * 0.75, 0.6, Math.cos(a) * 0.75), V(Math.sin(a * 1.08), -0.5, Math.cos(a * 1.08)), 0.056, 0.011);
		}
		for (let i = 0; i < 6; i++) {
			const a = lerp(-1.6, 1.6, i / 5);
			clump('chest', 0, 0.005, 0.04, 0.13, 0.14, 0.12, V(Math.sin(a) * 0.5, 0.85, Math.cos(a) * 0.5), V(Math.sin(a), 0.12, Math.cos(a)), 0.05, 0.016);
		}
		// head: wide and flat-faced, a darker mask round the nose, cheek fluff
		const cMask = cCream.clone().lerp(cPoint, 0.8);
		B.add(fluff(HEAD.rx, HEAD.ry, HEAD.rz, seg(30), seg(20), 0.03, 5, 3, 5), (col, x, y, z) => {
			const m = gauss(x * x * 0.7 + (y - 0.025) ** 2 * 1.2, 0.078) * smooth(0.02, 0.07, z);
			col.copy(cCream).lerp(cShade, 0.5 * smooth(0, -0.08, y - HEAD.cy)).lerp(cPoint, Math.min(1, 1.15 * m)).lerp(cDark, 0.5 * gauss(x * x + (y - 0.005) ** 2, 0.03) * smooth(0.06, 0.1, z));
		}, 'hc', xf(0, HEAD.cy, HEAD.cz));
		for (let s = -1; s <= 1; s += 2) {
			puff('hc', s * 0.102, 0.01, 0.02, 0.064, 0.055, 0.058, 0.1, 4, 2, 6 + s, 0, 14, 9);
			[[1, -0.1, 0.25], [0.9, -0.6, 0.25], [0.5, -1, 0.35]].forEach(([dx, dy, dz]) => clump('hc', s * 0.102, 0.01, 0.02, 0.064, 0.055, 0.058, V(s * 0.25, 0.35, 0.9), V(s * dx, dy, dz), 0.024, 0.012));
			B.add(ball(0.025, 0.02, 0.02, 10, 7), cCream.clone().lerp(cPoint, 0.25), 'hc', xf(s * 0.021, 0.008, headZ(0.02, 0.008) - 0.004));
			// ears: dark points, pink inside, a white tuft at the base
			const n = s > 0 ? 'L' : 'R';
			const ear = [{y: -0.02, rx: 0.05, rz: 0.04}, {y: 0.02, rx: 0.042, rz: 0.032}, {y: 0.055, rx: 0.027, rz: 0.021}, {y: 0.078, rx: 0.013, rz: 0.011}, {y: 0.088, rx: 0.0005, rz: 0.0005}];
			B.add(loft(ear, seg(12), 2), (col, x, y) => col.copy(cPoint).lerp(cDark, smooth(0, 0.07, y)), 'ear' + n, xf(0, 0, 0, -0.1, 0, -s * 0.28));
			B.add(loft(ear.map((r) => ({y: r.y, rx: r.rx * 0.62, rz: r.rz * 0.6})), seg(10), 1), '#f2aaa6', 'ear' + n, xf(-s * 0.002, 0.002, 0.02, -0.1, 0, -s * 0.28));
			for (let i = 0; i < 2; i++) tuft('ear' + n, -s * (0.014 - i * 0.016), -0.014, 0.028, -s * (0.25 - i * 0.35), 1, 0.2, 0.034 - i * 0.004, 0.013);
			// whiskers
			for (let i = 0; i < 3; i++) B.add(limb(0.0019, 0.0009, 0.085 - i * 0.008, 4, 0, 0, 1), '#ffffff', 'hc', xf(s * 0.03, 0.012 - i * 0.004, 0.103, 0.25 - i * 0.16, 0, s * (1.45 + i * 0.12)));
			// legs: short and fluffy with darker paws
			['f', 'h'].forEach((l) => {
				const r1 = l === 'f' ? 0.044 : 0.054;
				B.add(limb(r1, 0.038, 0.085, seg(10), 0.004, l === 'h' ? -0.008 : 0), fur(r1, 0.085, r1, 1), l + n);
				B.add(limb(0.038, 0.035, 0.07, seg(10)), (col, x, y) => col.copy(cCream).lerp(cPoint, 0.5 * smooth(-0.02, -0.09, y)), l + n + '1');
				B.add(ball(0.04, 0.027, 0.05, 10, 7), cCream.clone().lerp(cPoint, 0.55), l + n + '1', xf(0, -0.068, 0.014));
			});
		}
		B.add(ball(0.02, 0.016, 0.016, 8, 6), cCream.clone().lerp(cPoint, 0.2), 'hc', xf(0, -0.012, headZ(0, -0.012) - 0.006));
		B.add(ball(0.0125, 0.009, 0.008, 8, 6), '#ef8f93', 'hc', xf(0, 0.03, headZ(0, 0.03) + 0.004));
		// mouth: a tiny dark "w"; the jaw bone opens a pink meow
		for (let s = -1; s <= 1; s += 2) B.add(limb(0.0028, 0.002, 0.016, 4, 0, 0, 1), cDark, 'hc', xf(0, 0.018, headZ(0, 0.018) + 0.0015, 0, 0, s * 2.2));
		B.add(ball(0.013, 0.012, 0.006, 8, 6), '#e8757f', 'jaw', xf(0, 0, headZ(0, -0.012) - 0.1 + 0.012));
		B.add(ball(0.016, 0.0145, 0.004, 8, 6), '#3a1418', 'jaw', xf(0, 0.001, headZ(0, -0.012) - 0.1 + 0.0095));
		// tail: a big plume, darker towards the tip
		const TR = [0.05, 0.07, 0.08, 0.074, 0.056];
		TR.forEach((r, i) => {
			// the colour runs along the whole tail, not per segment: one plume, no rings
			B.add(fluff(r, 0.1, r, seg(16), seg(10), 0.03, 3, 2, 10 + i), (col, x, y) => col.copy(cCream).lerp(cShade, 0.3).lerp(cPoint, clamp(0.08 + 0.13 * (i + y / 0.075), 0, 0.75)), 't' + i, xf(0, 0.04, 0));
		});
		for (let k = 0; k < 4; k++) {
			const a = (k * PI) / 2 + 0.4;
			clump('t4', 0, 0.04, 0, TR[4], 0.1, TR[4], V(Math.cos(a), -0.2, Math.sin(a)), V(Math.cos(a) * 0.45, 0.9, Math.sin(a) * 0.45), TR[4] * 0.75, 0.008, 0.62);
		}

		// happy eyes: a dark arc takes the eye's place (the eyeball and lids shrink into the head)
		const arcs = [];
		for (let s = -1; s <= 1; s += 2) {
			const pts = [];
			const nrm = [];
			for (let i = 0; i <= 8; i++) {
				const t = i / 4 - 1;
				const x = s * (0.056 + t * ER * 0.9);
				const y = 0.056 + ER * 0.4 * (1 - t * t);
				pts.push(V(x, y, headZ(x, y) + 0.006));
				nrm.push(V(x / HEAD.rx ** 2, (y - HEAD.cy) / HEAD.ry ** 2, (headZ(x, y) - HEAD.cz) / HEAD.rz ** 2).normalize());
			}
			arcs.push(rig.bone('arc' + (s > 0 ? 'L' : 'R'), 'hc', s * 0.056, 0.06, headZ(0.056, 0.06)));
			B.add(sweep(pts, nrm, (v) => 0.0045 * Math.sqrt(Math.sin(PI * clamp(v, 0.03, 0.97))), () => 0.003, 6), '#2e221d', 'arc' + (s > 0 ? 'L' : 'R'), null, false, 'hc');
		}
		eyes.forEach((e) => makeEye({
			R: ER, hi, eyes: E, skin: B, ball: e.ball.name, up: e.up.name, low: e.low.name, glintBone: 'glint', glintSpace: 'hc', at: e.at,
			lidColor: cCream.clone().lerp(cPoint, 0.62), lidShade: cPoint, lashColor: '#2e221d'
		}));
		// wardrobe: a bow and a bell at the throat, folded into the chest (bone scale 0.001) until equip() asks for them
		rig.bone('gBow', 'chest', 0, 0.05, 0.08);
		rig.bone('gBell', 'chest', 0, 0.02, 0.08);
		[-1, 1].forEach((s) => B.add(ball(0.032, 0.022, 0.011, 10, 6), (col, x) => col.set('#e5343a').multiplyScalar(0.7 + 0.3 * smooth(0.005, 0.04, Math.abs(x))), 'gBow', xf(s * 0.031, 0.055, 0.188, 0, -s * 0.3, s * 0.3), false, 'chest'));
		B.add(ball(0.012, 0.014, 0.011, 8, 6), '#b8141f', 'gBow', xf(0, 0.055, 0.196), false, 'chest');
		B.add(ball(0.019, 0.019, 0.019, 10, 8), (col, x, y) => col.set('#f2b632').multiplyScalar(0.7 + 0.3 * smooth(0.005, 0.03, y)), 'gBell', xf(0, 0.016, 0.192), false, 'chest');
		B.add(ball(0.004, 0.011, 0.004, 6, 4), '#6b4a12', 'gBell', xf(0, 0.008, 0.2095), false, 'chest');
		rig.finish();
		furMat = furMat || new T.MeshStandardMaterial({vertexColors: true, roughness: 0.95});
		const eyeMat = eyeMaterial(EYE);
		const body = B.mesh(furMat);
		const eyeMesh = E.mesh(eyeMat, false);
		const b = rig.b;
		const restLen = b.chest.position.z;

		/* ----- states ----- */
		const P = (p, k, v) => (p[I[k]] = v);
		const tail = (p, a, b0, c, d, e, sway, t, tw = 0) => {
			p[I.t0] = a;
			p[I.t1] = b0;
			p[I.t2] = c;
			p[I.t3] = d;
			p[I.t4] = e;
			p[I.tz] = sway * Math.sin(t * 1.7);
			p[I.tw] = tw;
		};
		const sitBase = (p, t, th) => {
			P(p, 'y', -0.1);
			P(p, 'z', 0.03);
			P(p, 'rx', -th);
			P(p, 'len', -0.04);
			P(p, 'cx', -0.12);
			P(p, 'hx', th + 0.02 + 0.03 * Math.sin(t * 1.9));
			for (const l of ['fl', 'fr']) {
				p[I[l + '0']] = th + 0.12;
				p[I[l + '2']] = l === 'fl' ? -0.08 : 0.08;
			}
			for (const l of ['hl', 'hr']) {
				p[I[l + '0']] = -1.0 + th;
				p[I[l + '1']] = 1.75;
				p[I[l + '2']] = l === 'hl' ? 0.3 : -0.3;
			}
			tail(p, th - 1.75, 0.15, 0.2, 0.25, 0.25, 0.1, t);
			P(p, 'tz', 0.55 + 0.06 * Math.sin(t * 1.3));
		};
		let phase = 0;
		let speed = 1;
		const ST = {
			idle(p, t) {
				P(p, 'y', -0.004 + 0.003 * Math.sin(t * 2.2));
				P(p, 'hy', 0.25 * Math.sin(t * 0.55));
				P(p, 'hx', -0.06 + 0.04 * Math.sin(t * 0.8));
				P(p, 'hz', 0.08 * Math.sin(t * 0.4 + 1));
				tail(p, -0.55, -0.25, 0.25, 0.45, 0.5, 0.22, t);
				P(p, 'earTw', Math.max(0, Math.sin(t * 1.3) - 0.93) * 6);
			},
			run(p) {
				const a = TAU * phase;
				const s1 = Math.sin(a);
				P(p, 'y', 0.035 * Math.sin(a + 2.2) + 0.012);
				P(p, 'rx', 0.14 * Math.sin(a + 1.2));
				P(p, 'cx', -0.24 * Math.sin(a + 1.5));
				P(p, 'len', 0.03 * s1);
				P(p, 'hx', -0.1 + 0.1 * Math.sin(a + 1.5));
				p[I.fl0] = -0.25 - 0.85 * s1;
				p[I.fr0] = -0.25 - 0.85 * Math.sin(a - 0.5);
				p[I.fl1] = 0.75 + 0.7 * Math.sin(a - 1.9);
				p[I.fr1] = 0.75 + 0.7 * Math.sin(a - 2.4);
				p[I.hl0] = -0.1 + 0.85 * Math.sin(a - 0.4);
				p[I.hr0] = -0.1 + 0.85 * Math.sin(a - 0.9);
				p[I.hl1] = 0.75 + 0.65 * Math.sin(a + 1.0);
				p[I.hr1] = 0.75 + 0.65 * Math.sin(a + 0.5);
				tail(p, -1.6 + 0.12 * Math.sin(a + 0.6), -0.06, 0.05 + 0.1 * Math.sin(a - 0.5), 0.1, 0.12 + 0.15 * Math.sin(a - 1.4), 0.1, a / 1.7);
				P(p, 'ear', -0.45);
				P(p, 'lid', 3);
			},
			jump(p, t) {
				const u = smooth(0, 0.16, t);
				P(p, 'rx', -0.42 * u);
				P(p, 'cx', -0.1);
				P(p, 'len', 0.035 * u);
				P(p, 'hx', 0.3 * u);
				p[I.fl0] = p[I.fr0] = -1.25 * u;
				p[I.fl1] = p[I.fr1] = 0.35;
				p[I.hl0] = p[I.hr0] = 1.0 * u;
				p[I.hl1] = p[I.hr1] = 0.25;
				tail(p, -1.3, -0.1, 0.05, 0.1, 0.1, 0.05, t);
				P(p, 'ear', -0.5);
				P(p, 'lid', 6);
				P(p, 'sq', 0.05 * (1 - u));
			},
			sit(p, t) {
				sitBase(p, t, 0.6);
				P(p, 'hy', 0.2 * Math.sin(t * 0.6));
				P(p, 'hz', 0.1 * Math.sin(t * 0.45));
				P(p, 'earTw', Math.max(0, Math.sin(t * 1.1 + 1) - 0.94) * 7);
			},
			happy(p, t) {
				sitBase(p, t, 0.6);
				const bnc = Math.abs(Math.sin(t * 6));
				p[I.y] += 0.012 * bnc;
				P(p, 'hz', 0.16 * Math.sin(t * 3));
				p[I.hx] -= 0.12;
				P(p, 'happy', 1);
				P(p, 'mouth', 0.6 + 0.4 * Math.sin(t * 6));
				P(p, 'tw', 0.5);
				p[I.fl0] += -0.5 * Math.max(0, Math.sin(t * 6));
				p[I.fl1] = 0.6 * Math.max(0, Math.sin(t * 6));
			},
			cuddle(p, t) {
				const purr = Math.sin(t * 38) * 0.0015;
				const rock = Math.sin(t * 2.2);
				P(p, 'y', -0.2 - 0.1 + purr);
				P(p, 'z', 0.13 + 0.02);
				P(p, 'rx', -1.42);
				P(p, 'len', -0.05);
				P(p, 'rz', 0.05 * rock);
				P(p, 'hx', 1.05);
				P(p, 'hz', 0.16 + 0.05 * rock);
				p[I.fl0] = p[I.fr0] = -0.25;
				p[I.fl1] = p[I.fr1] = 0.5;
				p[I.hl0] = p[I.hr0] = -1.0;
				p[I.hl1] = p[I.hr1] = 1.3;
				tail(p, -1.65, 0.1, 0.1, 0.15, 0.2, 0.3, t);
				P(p, 'happy', 1);
				P(p, 'mouth', 0.15);
			},
			peek(p, t) {
				// pops up from behind a ledge: overshoot, then looks about
				const up = 1 - Math.exp(-t * 9) * Math.cos(t * 13);
				P(p, 'y', -0.72 + 0.27 * up);
				P(p, 'z', 0.08);
				P(p, 'rx', -1.2);
				P(p, 'hx', 0.95);
				P(p, 'hy', 0.3 * Math.sin(t * 1.4));
				P(p, 'hz', 0.14 * Math.sin(t * 0.9));
				p[I.fl0] = p[I.fr0] = -1.5;
				p[I.fl1] = p[I.fr1] = 0.55;
				p[I.fl2] = -0.1;
				p[I.fr2] = 0.1;
				tail(p, -1.7, 0, 0, 0, 0, 0.1, t);
				P(p, 'lid', 6);
				P(p, 'earTw', Math.max(0, Math.sin(t * 2.3) - 0.9) * 5);
			}
		};

		const cur = new Float32Array(N.length);
		const from = new Float32Array(N.length);
		const tgt = new Float32Array(N.length);
		let state = 'idle';
		let stT = 0;
		let fadeT = 1;
		let fadeD = 0.2;
		let lean = 0;
		let leanTo = 0;
		const rnd = rng(5);
		let blinkIn = 2;
		let blinkT = -1;
		const tracker = new Tracker(b.hips);
		const tailS = [0, 1, 2, 3, 4].map((i) => ({x: new Spring(120 - i * 14, 8), z: new Spring(110 - i * 13, 7)}));
		const earS = new Spring(260, 12);
		const tris = (body.geometry.index.count + eyeMesh.geometry.index.count) / 3;
		// [upper bone, lower bone, side, pose slots] so apply() builds no strings
		const legs = [[b.fL, b.fL1, 1, I.fl0, I.fl1, I.fl2], [b.fR, b.fR1, -1, I.fr0, I.fr1, I.fr2], [b.hL, b.hL1, 1, I.hl0, I.hl1, I.hl2], [b.hR, b.hR1, -1, I.hr0, I.hr1, I.hr2]];
		const TI = [I.t0, I.t1, I.t2, I.t3, I.t4];
		const tails = [b.t0, b.t1, b.t2, b.t3, b.t4];

		function apply(dt) {
			const p = cur;
			b.hips.position.set(p[I.x], 0.2 + p[I.y], -0.13 + p[I.z]);
			b.hips.rotation.set(p[I.rx], p[I.ry], p[I.rz]);
			b.chest.position.z = restLen + p[I.len];
			b.chest.rotation.set(p[I.cx], p[I.cy], p[I.cz]);
			b.hc.rotation.set(p[I.hx], p[I.hy], p[I.hz]);
			for (let i = 0; i < 4; i++) {
				const g = legs[i];
				g[0].rotation.set(p[g[3]], 0, g[2] * p[g[5]]);
				g[1].rotation.x = p[g[4]];
			}
			lean += (leanTo - lean) * (1 - Math.exp(-dt * 12));
			bank.rotation.z = -lean * 0.2;
			bank.rotation.y = -lean * 0.22;
			const sq = 1 + p[I.sq];
			bank.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
			// tail and ears trail behind what the body does
			const acc = tracker.update(dt);
			const e = model.matrixWorld.elements;
			const ax = acc.x * e[0] + acc.y * e[1] + acc.z * e[2];
			const ay = acc.x * e[4] + acc.y * e[5] + acc.z * e[6];
			const wag = Math.sin(stT * 11) * p[I.tw];
			for (let i = 0; i < 5; i++) {
				const sx = tailS[i].x.step(dt, -ay * 0.8, 0.5);
				const sz = tailS[i].z.step(dt, -ax * 0.8, 0.5);
				tails[i].rotation.set(p[TI[i]] + sx * (0.3 + i * 0.15), 0, p[I.tz] * (0.4 + i * 0.25) + sz * (0.3 + i * 0.15) + wag * i * 0.2);
			}
			const es = earS.step(dt, -ay * 1.2, 0.5);
			b.earL.rotation.set(p[I.ear] + es * 0.6, 0, p[I.earTw] * 0.25 + es * 0.3);
			b.earR.rotation.set(p[I.ear] + es * 0.6, 0, -es * 0.3);
			// face
			blinkIn -= dt;
			if (blinkIn <= 0 && blinkT < 0) {
				blinkT = 0;
				blinkIn = 2 + rnd() * 4;
			}
			let blink = 0;
			if (blinkT >= 0) {
				blinkT += dt;
				if (blinkT >= 0.2) blinkT = -1;
				else blink = Math.sin((PI * blinkT) / 0.2);
			}
			const happy = p[I.happy];
			const upA = lerp(lerp(42 + p[I.lid], 22, happy), -15, blink);
			const arcK = smooth(0.45, 0.9, happy);
			const eyeK = Math.max(0.001, 1 - arcK);
			const lowA = lerp(lerp(-46, 27, happy), Math.max(lerp(-46, 27, happy), -18), blink);
			for (let i = 0; i < 2; i++) {
				eyes[i].up.scale.setScalar(eyeK);
				eyes[i].low.scale.setScalar(eyeK);
				eyes[i].ball.scale.setScalar(eyeK);
				arcs[i].scale.setScalar(Math.max(0.001, arcK));
				eyes[i].up.rotation.x = -upA * DEG;
				eyes[i].low.rotation.x = -lowA * DEG;
				eyes[i].ball.rotation.set(0, eyes[i].side * 0.03, 0);
			}
			b.glint.scale.setScalar(Math.max(0.001, 1 - Math.max(happy, blink) * 1.2));
			b.jaw.scale.set(1, Math.max(0.02, p[I.mouth]), 1);
		}

		const api = {
			id: 'cat', root, height: 0.56,
			anchors: {head: b.hc, chest: b.chest},
			info: {triangles: tris, meshes: 2, bones: rig.bones.length},
			get state() {
				return state;
			},
			play(name, o) {
				const d = DEF[name];
				if (!d || (name === state && !d.restart)) return api;
				from.set(cur);
				fadeD = o && o.fade !== undefined ? o.fade : d.fade;
				fadeT = fadeD > 0 ? 0 : 1;
				state = name;
				stT = 0;

				return api;
			},
			setLean(v) {
				leanTo = clamp(v || 0, -1, 1);
			},
			setSpeed(k) {
				speed = clamp(k || 0, 0.3, 2.4);
			},
			setGrounded() {},
			update(dt) {
				dt = clamp(dt || 0, 0, 0.1);
				stT += dt;
				phase = (phase + dt * 2.7 * (0.6 + 0.4 * speed)) % 1;
				tgt.fill(0);
				ST[state](tgt, stT);
				if (fadeT < 1) {
					fadeT = Math.min(1, fadeT + dt / fadeD);
					const w = fadeT * fadeT * (3 - 2 * fadeT);
					for (let i = 0; i < cur.length; i++) cur[i] = from[i] + (tgt[i] - from[i]) * w;
				} else cur.set(tgt);
				apply(dt);
			},
			// wardrobe: any of 'bow', 'bell'; an empty list takes them off
			equip(items) {
				const has = (n) => !!items && items.indexOf(n) >= 0;
				b.gBow.scale.setScalar(has('bow') ? 1 : 0.001);
				b.gBell.scale.setScalar(has('bell') ? 1 : 0.001);
				api.gear = ['bow', 'bell'].filter(has);

				return api;
			},
			dispose() {
				if (root.parent) root.parent.remove(root);
				body.geometry.dispose();
				eyeMesh.geometry.dispose();
				eyeMat.map.dispose();
				eyeMat.emissiveMap.dispose();
				eyeMat.dispose();
				rig.skeleton.dispose();
			}
		};
		api.equip(opts.wear);
		api.update(0);

		return api;
	}

	KC.Cat = {states: Object.keys(DEF), wardrobe: ['bow', 'bell'], build};
})();
