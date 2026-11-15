/* Balloon Panic: all the 3D artwork, built in code from rounded toy shapes (no model files).
     BP.Art.buddy(sp)                 a rigged buddy (parts the animation in players.js moves)
     BP.Art.balloon(variant) / bomb() the thing being passed
     BP.Art.world(theme, L)           the party place: meadow, forest, beach or rainbow park
     BP.Art.podium(color) .prankButton(color) .shieldBubble() .wear.*  props
     BP.Art.portrait(sp, color)       a still 3D picture of a buddy cheering (a data URL) for the awards card
   Everything is soft, glossy vinyl with a marker-ink edge: the app's drawn look, made solid. */
(function () {
	'use strict';
	const BP = (window.BP = window.BP || {});
	const K = window.Kit3D;
	const T = window.THREE;
	const TAU = Math.PI * 2;
	const INK = '#24124d';
	const INK_W = 0.013;

	/* ---------- colour helpers ---------- */
	const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
	const mix = (a, b, t) => {
		const A = rgb(a);
		const B = rgb(b);

		return `#${A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
	};
	const lighten = (c, t) => mix(c, '#ffffff', t);
	const darken = (c, t) => mix(c, '#1a0b3d', t);
	const num = (hex) => parseInt(hex.slice(1), 16);

	/* ---------- the cast ---------- */
	// head: ellipsoid radii; eye: [angle from the middle, height angle]; mouth: how far down the face (0..1)
	const SPECIES = {
		bunny: {main: '#ff8fc0', dark: '#e2559b', light: '#fff1f7', ear: 'long', head: [0.4, 0.36, 0.35], eye: [0.36, 0.06], pitch: 1.25, tail: 'puff'},
		bear: {main: '#cf8f4f', dark: '#9a5f2a', light: '#f8dfb8', ear: 'round', head: [0.41, 0.36, 0.35], eye: [0.37, 0.08], pitch: 0.8, nose: '#4a2a12', tail: 'stub'},
		frog: {main: '#62d65c', dark: '#2f9e3f', light: '#e6ffc2', ear: 'none', head: [0.46, 0.31, 0.36], eye: [0.42, 0.62], pitch: 0.95, wide: 1.3},
		fox: {main: '#ff8a3d', dark: '#d65c16', light: '#fff3e0', ear: 'point', head: [0.42, 0.35, 0.35], eye: [0.36, 0.08], pitch: 1.1, tail: 'fox'},
		panda: {main: '#fbf9ff', dark: '#3d3557', light: '#ffffff', ear: 'round', head: [0.41, 0.36, 0.35], eye: [0.37, 0.07], limb: '#3d3557', pitch: 0.9, tail: 'stub'},
		chick: {main: '#ffd84a', dark: '#f0a31a', light: '#fff5bd', ear: 'tuft', head: [0.39, 0.37, 0.36], eye: [0.34, 0.1], beak: true, foot: '#ff9a2e', pitch: 1.4}
	};
	const CAST = Object.keys(SPECIES);

	const BALLOONS = [
		{col: '#ffc928', pat: 'dots'},
		{col: '#7be04b', pat: 'stripes'},
		{col: '#2fe0c0', pat: 'stars'},
		{col: '#ff5fd2', pat: 'zig'}
	];

	/* ---------- little canvas helpers (for face textures and decals) ---------- */
	function ell(c, x, y, rx, ry, rot = 0) {
		c.beginPath();
		c.ellipse(x, y, rx, ry, rot, 0, TAU);
	}

	function ink(c, w = 5) {
		c.lineWidth = w;
		c.strokeStyle = INK;
		c.lineJoin = 'round';
		c.lineCap = 'round';
		c.stroke();
	}

	function form(c, trace, fill, inside, w = 5) {
		trace();
		c.fillStyle = fill;
		c.fill();
		if (inside) {
			c.save();
			trace();
			c.clip();
			inside();
			c.restore();
		}
		trace();
		ink(c, w);
	}

	function rrect(c, x, y, w, h, r) {
		c.beginPath();
		c.roundRect(x, y, w, h, r);
	}

	/* ---------- mouths: drawn once, shared by everybody (and the silly bomb) ---------- */
	const MOUTHS = {
		smile(c) {
			c.beginPath();
			c.moveTo(-19, -3);
			c.quadraticCurveTo(0, 19, 19, -3);
			ink(c, 5.5);
		},
		open(c) {
			form(c, () => {
				c.beginPath();
				c.moveTo(-25, -8);
				c.lineTo(25, -8);
				c.quadraticCurveTo(25, 30, 0, 30);
				c.quadraticCurveTo(-25, 30, -25, -8);
				c.closePath();
			}, '#7a1b3f', () => {
				ell(c, 0, 26, 15, 11);
				c.fillStyle = '#ff7a9c';
				c.fill();
				c.fillStyle = '#fff';
				c.fillRect(-18, -8, 36, 8);
			}, 4.5);
		},
		o(c) {
			ell(c, 0, 4, 12, 16);
			c.fillStyle = '#7a1b3f';
			c.fill();
			ink(c, 4.5);
		},
		panic(c) {
			c.beginPath();
			c.moveTo(-28, -8);
			c.quadraticCurveTo(-14, -15, 0, -8);
			c.quadraticCurveTo(14, -1, 28, -8);
			c.lineTo(28, 10);
			c.quadraticCurveTo(14, 18, 0, 11);
			c.quadraticCurveTo(-14, 4, -28, 11);
			c.closePath();
			c.fillStyle = '#fff';
			c.fill();
			ink(c, 4.5);
			c.save();
			c.clip();
			c.lineWidth = 2.6;
			c.strokeStyle = INK;
			c.beginPath();
			for (let x = -19; x <= 19; x += 9.5) {
				c.moveTo(x, -16);
				c.lineTo(x, 20);
			}
			c.stroke();
			c.restore();
		},
		tongue(c) {
			rrect(c, -10, 0, 20, 30, 10);
			c.fillStyle = '#ff6f91';
			c.fill();
			ink(c, 4.5);
			c.beginPath();
			c.moveTo(0, 8);
			c.lineTo(0, 22);
			c.lineWidth = 2.6;
			c.strokeStyle = '#d94a70';
			c.stroke();
			c.beginPath();
			c.moveTo(-20, -4);
			c.quadraticCurveTo(0, 12, 20, -4);
			ink(c, 5.5);
		},
		wail(c) {
			form(c, () => {
				c.beginPath();
				c.moveTo(-18, -12);
				c.quadraticCurveTo(0, -20, 18, -12);
				c.quadraticCurveTo(30, 36, 0, 36);
				c.quadraticCurveTo(-30, 36, -18, -12);
				c.closePath();
			}, '#7a1b3f', () => {
				ell(c, 0, 34, 16, 12);
				c.fillStyle = '#ff7a9c';
				c.fill();
			}, 4.5);
		},
		grin(c) {
			c.beginPath();
			c.moveTo(-25, -7);
			c.quadraticCurveTo(0, 1, 25, -7);
			c.quadraticCurveTo(18, 22, 0, 22);
			c.quadraticCurveTo(-18, 22, -25, -7);
			c.closePath();
			c.fillStyle = '#fff';
			c.fill();
			ink(c, 4.5);
			c.beginPath();
			c.moveTo(-20, 7);
			c.quadraticCurveTo(0, 13, 20, 7);
			c.lineWidth = 2.4;
			c.stroke();
		}
	};

	// the mouth patch covers this much of the front of the head (radians): wide and a little below the middle
	const MP = {phi: 1.3, th0: -0.04, th: 0.8, w: 320, h: 200};
	const mouthTex = {};

	function mouthTexture(kind, wide = 1, big = 1) {
		const key = `${kind}|${wide}|${big}`;
		if (!mouthTex[key]) {
			mouthTex[key] = K.canvasTex(MP.w, MP.h, (c) => {
				c.translate(MP.w / 2, MP.h * 0.42);
				c.scale(1.5 * wide * big, 1.5 * big);
				MOUTHS[kind](c);
			});
		}

		return mouthTex[key];
	}

	// a patch of sphere (in the head's unit-sphere space) whose texture spans its front
	function patch(r, phi, th0, th, seg = 24) {
		return new T.SphereGeometry(r, seg, Math.round(seg * 0.6), Math.PI / 2 - phi / 2, phi, Math.PI / 2 + th0, th);
	}

	// the muzzle, cheeks and blush: one static texture per species, under the mouth
	const MZ = {phi: 1.9, th0: -0.36, th: 1.2, w: 384, h: 256};
	const muzzleTex = {};

	function muzzleTexture(name) {
		if (muzzleTex[name]) return muzzleTex[name];
		const sp = SPECIES[name];
		// canvas x/y from angles (radians from the face's middle)
		const X = (a) => MZ.w / 2 + (a / MZ.phi) * MZ.w;
		const Y = (a) => ((a - MZ.th0) / MZ.th) * MZ.h;
		const blush = (a, b, col) => {
			[-1, 1].forEach((s) => {
				const g = (c) => {
					const gr = c.createRadialGradient(X(s * a), Y(b), 2, X(s * a), Y(b), 26);
					gr.addColorStop(0, col);
					gr.addColorStop(1, 'rgba(255,120,150,0)');

					return gr;
				};
				muzzleTex[name]._c.fillStyle = g(muzzleTex[name]._c);
				ell(muzzleTex[name]._c, X(s * a), Y(b), 30, 18);
				muzzleTex[name]._c.fill();
			});
		};
		const tex = K.canvasTex(MZ.w, MZ.h, (c) => {
			muzzleTex[name] = {_c: c};
			if (name === 'bunny' || name === 'bear') {
				ell(c, X(0), Y(0.36), name === 'bear' ? 70 : 62, name === 'bear' ? 52 : 46);
				c.fillStyle = sp.light;
				c.fill();
			} else if (name === 'fox') {
				c.fillStyle = sp.light;
				ell(c, X(-0.34), Y(0.5), 74, 56, 0.4);
				c.fill();
				ell(c, X(0.34), Y(0.5), 74, 56, -0.4);
				c.fill();
			} else if (name === 'frog') {
				ell(c, X(0), Y(0.72), 150, 80);
				c.fillStyle = sp.light;
				c.fill();
			}
			blush(0.5, 0.3, name === 'chick' ? 'rgba(255,120,60,.55)' : 'rgba(255,90,130,.5)');
		});
		tex.colorSpace = T.SRGBColorSpace;
		muzzleTex[name] = tex;

		return tex;
	}

	/* ---------- materials ---------- */
	const toy = (c, o) => K.mat.toy(c, o);
	const matte = (c, o) => K.mat.matte(c, o);
	const SKIN = {rough: 0.55, coat: 0.25, sheen: 0.6};

	// a point on the head's surface at these angles (az: left/right from the middle, el: up/down), and its outward normal
	function onHead(R, az, el, lift = 0) {
		const d = new T.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
		const p = new T.Vector3(R[0] * d.x, R[1] * d.y, R[2] * d.z);
		const n = new T.Vector3(d.x / R[0], d.y / R[1], d.z / R[2]).normalize();
		p.addScaledVector(n, lift);

		return {p, n};
	}

	// point an object's +z along a normal
	function face(obj, n) {
		obj.lookAt(obj.position.clone().add(n));
	}

	/* ---------- a buddy: the rig players.js animates ---------- */
	const RIG = {head: 0.86, shoulder: [0.27, 0.5, 0.03], neck: 0.6};

	function buddy(name) {
		const sp = SPECIES[name];
		const S = K.sphere(32);
		const root = new T.Group();
		const g = new T.Group(); // squash, stretch, lean (pivot at the feet)
		root.add(g);
		const skin = toy(sp.main, SKIN);
		const limb = toy(sp.limb || sp.main, SKIN);
		const R = sp.head;
		const rig = {root, g, sp, name, eyes: [], brows: [], ears: [], arms: []};

		// body and belly
		rig.body = K.mesh(S, skin, {pos: [0, 0.34, 0], scale: [0.33, 0.31, 0.29], ink: INK_W});
		const S16 = K.sphere(16);
		const belly = K.mesh(S16, toy(sp.light, SKIN), {pos: [0, 0.3, 0.17], scale: [0.21, 0.2, 0.14], cast: false});
		g.add(rig.body, belly);
		// feet
		const foot = toy(sp.foot || sp.limb || sp.dark, SKIN);
		rig.feet = [-1, 1].map((s) => {
			const f = K.mesh(S16, foot, {pos: [s * 0.15, 0.055, 0.07], scale: [0.11, 0.07, 0.15], ink: INK_W});
			g.add(f);

			return f;
		});
		// tails
		if (sp.tail === 'fox') {
			const tail = (rig.tail = new T.Group());
			tail.position.set(0.05, 0.22, -0.24);
			const t1 = K.mesh(K.capsule(0.1, 0.26, 12), skin, {pos: [0.06, 0.14, -0.08], rot: [-0.9, 0, -0.35], ink: INK_W});
			const tip = K.mesh(S, toy(sp.light, SKIN), {pos: [0.12, 0.3, -0.2], scale: 0.11});
			tail.add(t1, tip);
			g.add(tail);
		} else if (sp.tail) {
			rig.tail = K.mesh(S, sp.tail === 'puff' ? toy('#ffffff', SKIN) : skin, {pos: [0, 0.22, -0.28], scale: sp.tail === 'puff' ? 0.1 : 0.08, ink: INK_W});
			g.add(rig.tail);
		}

		// the scarf in the player's colour (set later)
		rig.scarfMat = new T.MeshPhysicalMaterial({color: '#ffffff', roughness: 0.7, sheen: 1, sheenRoughness: 0.5, sheenColor: new T.Color('#ffffff')});
		rig.scarf = new T.Group();
		const band = K.mesh(K.torus(0.275, 0.068, 36), rig.scarfMat, {rot: [Math.PI / 2, 0, 0], scale: [1, 0.9, 1], ink: INK_W * 0.8});
		const knot = K.mesh(K.cone(0.11, 0.22, 3), rig.scarfMat, {pos: [0.1, -0.1, 0.24], rot: [0.45, 0.4, Math.PI + 0.25], ink: INK_W * 0.8});
		rig.scarf.add(band, knot);
		rig.scarf.position.y = RIG.neck;
		rig.scarf.visible = false;
		g.add(rig.scarf);

		// the head: everything on it moves with it
		const H = (rig.H = new T.Group());
		H.position.y = RIG.head;
		g.add(H);
		rig.head = K.mesh(S, skin, {scale: R, ink: INK_W});
		H.add(rig.head);
		// muzzle + cheeks, then the mouth (patches wrapped on the head)
		const mz = new T.Mesh(patch(1.004, MZ.phi, MZ.th0, MZ.th), new T.MeshStandardMaterial({map: muzzleTexture(name), transparent: true, depthWrite: false, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -1}));
		mz.renderOrder = 1;
		rig.head.add(mz);
		rig.mouthMat = new T.MeshStandardMaterial({map: mouthTexture('smile', sp.wide || 1), transparent: true, depthWrite: false, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2});
		rig.mouth = new T.Mesh(patch(1.008, MP.phi, MP.th0, MP.th), rig.mouthMat);
		rig.mouth.renderOrder = 2;
		rig.mouth.visible = !sp.beak;
		rig.head.add(rig.mouth);
		rig.mouthKind = 'smile';

		// nose
		if (!sp.beak && name !== 'frog') {
			const n = onHead(R, 0, -0.06, 0.005);
			const nose = K.mesh(S16, toy(sp.nose || (name === 'bunny' ? sp.dark : INK), {rough: 0.25, coat: 1}), {scale: [0.045, 0.033, 0.03], cast: false});
			nose.position.copy(n.p);
			face(nose, n.n);
			H.add(nose);
		} else if (name === 'frog') {
			[-1, 1].forEach((s) => {
				const n = onHead(R, s * 0.09, 0.02, 0);
				const d = K.mesh(S, toy(sp.dark), {scale: 0.012, cast: false});
				d.position.copy(n.p);
				H.add(d);
			});
		}
		// the chick's beak: two halves that open
		if (sp.beak) {
			const n = onHead(R, 0, -0.12, -0.02);
			const beak = (rig.beak = new T.Group());
			beak.position.copy(n.p);
			face(beak, n.n);
			const bm = toy('#ff9a2e', {rough: 0.3, coat: 0.8});
			rig.beakTop = K.mesh(K.cone(0.075, 0.13, 20), bm, {pos: [0, 0.012, 0.05], rot: [Math.PI / 2 - 0.12, 0, 0], scale: [1, 1, 0.55], ink: INK_W * 0.8});
			rig.beakBot = K.mesh(K.cone(0.06, 0.1, 20), toy('#f07a14', {rough: 0.3, coat: 0.8}), {pos: [0, -0.02, 0.04], rot: [Math.PI / 2 + 0.12, 0, 0], scale: [1, 1, 0.5], ink: INK_W * 0.8});
			beak.add(rig.beakTop, rig.beakBot);
			H.add(beak);
		}

		// ears
		if (sp.ear === 'long') {
			[-1, 1].forEach((s) => {
				const piv = new T.Group();
				piv.position.set(s * 0.13, 0.27, -0.03);
				const ear = K.mesh(K.capsule(0.075, 0.3, 14), skin, {pos: [0, 0.2, 0], scale: [1, 1, 0.62], ink: INK_W});
				const inner = K.mesh(K.capsule(0.04, 0.24, 10), toy(lighten(sp.dark, 0.45), SKIN), {pos: [0, 0.2, 0.03], scale: [1, 1, 0.5], cast: false});
				piv.add(ear, inner);
				piv.userData.base = s * -0.16;
				H.add(piv);
				rig.ears.push(piv);
			});
		} else if (sp.ear === 'round') {
			[-1, 1].forEach((s) => {
				const piv = new T.Group();
				piv.position.set(s * 0.27, 0.24, -0.02);
				const ear = K.mesh(S, limb, {scale: [0.12, 0.12, 0.08], ink: INK_W});
				piv.add(ear);
				if (!sp.limb) piv.add(K.mesh(S, toy(sp.light, SKIN), {pos: [0, 0, 0.045], scale: [0.065, 0.065, 0.04], cast: false}));
				piv.userData.base = s * -0.5;
				piv.rotation.z = piv.userData.base;
				H.add(piv);
				rig.ears.push(piv);
			});
		} else if (sp.ear === 'point') {
			[-1, 1].forEach((s) => {
				const piv = new T.Group();
				piv.position.set(s * 0.22, 0.23, -0.04);
				const ear = K.mesh(K.cone(0.12, 0.28, 20), skin, {pos: [0, 0.12, 0], scale: [1, 1, 0.55], ink: INK_W});
				const tip = K.mesh(K.cone(0.055, 0.1, 16), toy(darken(sp.dark, 0.5), SKIN), {pos: [0, 0.22, 0], scale: [1, 1, 0.6], cast: false});
				const inner = K.mesh(K.cone(0.065, 0.17, 16), toy(sp.light, SKIN), {pos: [0, 0.1, 0.035], scale: [1, 1, 0.4], cast: false});
				piv.add(ear, tip, inner);
				piv.userData.base = s * -0.42;
				H.add(piv);
				rig.ears.push(piv);
			});
		} else if (sp.ear === 'tuft') {
			const piv = new T.Group();
			piv.position.set(0, 0.33, 0);
			[-0.5, 0, 0.5].forEach((a) => {
				const f = K.mesh(K.capsule(0.03, 0.1, 8), toy(sp.dark, SKIN), {pos: [Math.sin(a) * 0.06, 0.07, 0], rot: [0, 0, -a], ink: INK_W * 0.8});
				piv.add(f);
			});
			piv.userData.base = 0;
			H.add(piv);
			rig.ears.push(piv);
		}

		// panda patches and frog eye bumps sit behind the eyes
		const [ea, el] = sp.eye;
		if (name === 'panda') {
			[-1, 1].forEach((s) => {
				const n = onHead(R, s * ea, el - 0.02, -0.012);
				const p = K.mesh(S16, toy(sp.dark, SKIN), {scale: [0.1, 0.125, 0.05], cast: false});
				p.position.copy(n.p);
				face(p, n.n);
				p.rotateZ(s * 0.5);
				H.add(p);
			});
		}
		if (name === 'frog') {
			[-1, 1].forEach((s) => {
				const n = onHead(R, s * ea, el, -0.07);
				const bump = K.mesh(S, skin, {scale: 0.13, ink: INK_W});
				bump.position.copy(n.p);
				H.add(bump);
			});
		}

		// eyes: a white, a pupil with a shine; and the shapes for happy (^ ^) and squeezed (> <) eyes
		const white = toy('#ffffff', {rough: 0.2, coat: 1});
		const black = toy('#1a1030', {rough: 0.12, coat: 1});
		const shine = K.mat.basic('#ffffff');
		const inkM = K.mat.basic(INK);
		const big = name === 'frog' ? 1.25 : 1;
		[-1, 1].forEach((s) => {
			const n = onHead(R, s * ea, el, name === 'frog' ? 0.07 : -0.005);
			const grp = new T.Group();
			grp.position.copy(n.p);
			face(grp, n.n);
			H.add(grp);
			const open = new T.Group();
			const w = K.mesh(S16, white, {scale: [0.075 * big, 0.092 * big, 0.045], ink: INK_W * 0.75, cast: false});
			const pupilG = new T.Group();
			pupilG.position.z = 0.03;
			const pupil = K.mesh(S16, black, {scale: [0.05 * big, 0.06 * big, 0.03], cast: false});
			const sh = K.mesh(K.sphere(8), shine, {pos: [-0.018 * big, 0.024 * big, 0.026], scale: 0.017 * big, cast: false});
			const sh2 = K.mesh(K.sphere(8), shine, {pos: [0.017 * big, -0.02 * big, 0.026], scale: 0.008 * big, cast: false});
			pupilG.add(pupil, sh, sh2);
			open.add(w, pupilG);
			const happy = K.mesh(K.torus(0.05 * big, 0.013, 16, Math.PI), inkM, {pos: [0, -0.02, 0.03], cast: false});
			happy.visible = false;
			const squeeze = new T.Group();
			[1, -1].forEach((k) => squeeze.add(K.mesh(K.capsule(0.012, 0.05, 6), inkM, {pos: [0, k * 0.018, 0.03], rot: [0, 0, Math.PI / 2 + k * s * 0.5], cast: false})));
			squeeze.visible = false;
			grp.add(open, happy, squeeze);
			rig.eyes.push({grp, open, pupilG, happy, squeeze, s});
			// the brow above it
			const bn = onHead(R, s * ea * 0.95, el + (name === 'frog' ? 0.38 : 0.27), 0.004);
			const brow = new T.Group();
			brow.position.copy(bn.p);
			face(brow, bn.n);
			brow.add(K.mesh(K.capsule(0.017, 0.07, 6), toy(darken(sp.dark, 0.35), {rough: 0.5}), {rot: [0, 0, Math.PI / 2 - s * 0.16], cast: false}));
			brow.userData.base = brow.position.clone();
			brow.userData.n = bn.n.clone();
			H.add(brow);
			rig.brows.push(brow);
		});

		// arms: each hangs from a shoulder pivot, pointed by the rig toward wherever the hand should go
		[-1, 1].forEach((s) => {
			const piv = new T.Group();
			piv.position.set(s * RIG.shoulder[0], RIG.shoulder[1], RIG.shoulder[2]);
			const arm = K.mesh(K.capsule(0.068, 0.17, 12), limb, {pos: [0, -0.13, 0], ink: INK_W});
			const paw = K.mesh(S16, limb, {pos: [0, -0.25, 0], scale: 0.085, ink: INK_W});
			piv.add(arm, paw);
			g.add(piv);
			rig.arms.push(piv);
		});

		root.traverse((o) => {
			if (o.isMesh && !o.userData.ink && o.castShadow === undefined) o.castShadow = true;
		});

		return rig;
	}

	function setMouth(rig, kind) {
		if (rig.mouthKind === kind || !MOUTHS[kind]) return;
		rig.mouthKind = kind;
		rig.mouthMat.map = mouthTexture(kind, rig.sp.wide || 1);
	}

	/* ---------- the balloon: a lathe of the classic balloon outline ---------- */
	let BALLOON_GEO = null;

	function balloonGeo() {
		if (BALLOON_GEO) return BALLOON_GEO;
		const pts = [];
		// the 2D outline (top at +1, knot at -1.05), radius ~1
		for (let i = 0; i <= 40; i++) {
			const u = i / 40;
			const a = u * Math.PI;
			const y = Math.cos(a);
			let r = Math.sin(a);
			r *= y < 0 ? 1 - Math.pow(-y, 2.2) * 0.42 : 1; // narrower toward the knot
			pts.push(new T.Vector2(Math.max(0.0001, r * 0.98), y * (y < 0 ? 1.08 : 1)));
		}
		BALLOON_GEO = new T.LatheGeometry(pts.reverse(), 48);
		BALLOON_GEO.userData.shared = true;
		BALLOON_GEO.computeVertexNormals();

		return BALLOON_GEO;
	}

	const patternTex = {};

	function balloonPattern(v) {
		if (patternTex[v]) return patternTex[v];
		const {col, pat} = BALLOONS[v];
		const tex = K.canvasTex(512, 256, (c, W, H) => {
			c.fillStyle = col;
			c.fillRect(0, 0, W, H);
			c.fillStyle = 'rgba(255,255,255,.9)';
			if (pat === 'dots') {
				for (let r = 0; r < 4; r++) for (let i = 0; i < 8; i++) {
					ell(c, ((i + (r % 2) * 0.5) / 8) * W, 40 + r * 52, 13, 15);
					c.fill();
				}
			} else if (pat === 'stripes') {
				for (let i = 0; i < 8; i++) c.fillRect((i / 8) * W, 0, W / 22, H);
			} else if (pat === 'stars') {
				for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) {
					c.save();
					c.translate(((i + (r % 2) * 0.5) / 6) * W, 50 + r * 70);
					c.beginPath();
					for (let k = 0; k < 10; k++) {
						const a = -Math.PI / 2 + (k * Math.PI) / 5;
						c.lineTo(Math.cos(a) * (k % 2 ? 8 : 20), Math.sin(a) * (k % 2 ? 8 : 20) * 1.15);
					}
					c.closePath();
					c.fill();
					c.restore();
				}
			} else {
				c.lineWidth = 12;
				c.strokeStyle = 'rgba(255,255,255,.9)';
				[70, 150].forEach((y) => {
					c.beginPath();
					for (let i = 0; i <= 16; i++) c.lineTo((i / 16) * W, y + (i % 2 ? -22 : 22));
					c.stroke();
				});
			}
		});
		patternTex[v] = tex;

		return tex;
	}

	// returns {root, spin, body, mat, knot}: root moves, spin wobbles/squashes, body is the rubber
	function balloon(v) {
		const root = new T.Group();
		const spin = new T.Group();
		root.add(spin);
		const m = new T.MeshPhysicalMaterial({
			color: '#ffffff', map: balloonPattern(v), roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08, sheen: 0.4, sheenColor: new T.Color('#ffffff'),
			emissive: new T.Color(BALLOONS[v].col), emissiveIntensity: 0.06
		});
		const body = new T.Mesh(balloonGeo(), m);
		body.castShadow = true;
		K.outline(body, 0.018);
		const knot = K.mesh(K.cone(0.12, 0.16, 16), K.mat.toy(darken(BALLOONS[v].col, 0.18), {rough: 0.3}), {pos: [0, -1.12, 0], rot: [Math.PI, 0, 0], ink: 0.02});
		body.add(knot);
		spin.add(body);

		return {root, spin, body, mat: m, knot, col: BALLOONS[v].col};
	}

	/* ---------- the silly bomb: a round toy with a face ---------- */
	function bomb() {
		const root = new T.Group();
		const spin = new T.Group();
		root.add(spin);
		const m = new T.MeshPhysicalMaterial({color: '#4a4488', roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.12, emissive: new T.Color('#ff6a00'), emissiveIntensity: 0});
		const body = new T.Mesh(K.sphere(40), m);
		body.castShadow = true;
		K.outline(body, 0.02);
		spin.add(body);
		// a shine stripe and the cap the fuse comes out of
		const cap = K.mesh(K.cylinder(0.3, 0.36, 0.26, 24), K.mat.toy('#a99bff', {rough: 0.3, coat: 1}), {pos: [0.38, 0.84, 0], rot: [0, 0, -0.42], ink: 0.02});
		spin.add(cap);
		// face (eyes + mouth) on the front
		const eyes = [-1, 1].map((s) => {
			const grp = new T.Group();
			grp.position.set(s * 0.3, 0.06, 0.92);
			grp.rotation.y = s * 0.3;
			const w = K.mesh(K.sphere(24), K.mat.toy('#ffffff', {rough: 0.2, coat: 1}), {scale: [0.2, 0.24, 0.1], ink: 0.02, cast: false});
			const pg = new T.Group();
			pg.position.z = 0.07;
			pg.add(K.mesh(K.sphere(20), K.mat.toy('#1a1030', {rough: 0.12, coat: 1}), {scale: [0.12, 0.14, 0.06], cast: false}));
			pg.add(K.mesh(K.sphere(12), K.mat.basic('#ffffff'), {pos: [-0.04, 0.05, 0.05], scale: 0.035, cast: false}));
			grp.add(w, pg);
			spin.add(grp);

			return {grp, pg, s};
		});
		const mouthMat = new T.MeshStandardMaterial({map: mouthTexture('smile', 1, 1.9), transparent: true, depthWrite: false, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2});
		const mouth = new T.Mesh(patch(1.01, MP.phi, MP.th0 + 0.12, MP.th), mouthMat);
		mouth.renderOrder = 2;
		spin.add(mouth);

		return {root, spin, body, mat: m, cap, eyes, mouthMat, mouthKind: 'smile'};
	}

	/* ---------- props ---------- */
	// a round podium in the player's colour (or a soft grey when nobody has picked that buddy)
	function podium(color) {
		const grp = new T.Group();
		const top = K.mesh(K.cylinder(0.62, 0.66, 0.16, 48), toy(color || '#e9e4f5', {rough: 0.35, coat: 0.8}), {pos: [0, -0.08, 0], receive: true, ink: 0.012});
		const rim = K.mesh(K.torus(0.62, 0.035, 48), toy(color ? lighten(color, 0.55) : '#ffffff', {rough: 0.3}), {pos: [0, 0.0, 0], rot: [Math.PI / 2, 0, 0], cast: false});
		const base = K.mesh(K.cylinder(0.7, 0.74, 0.08, 48), toy(color ? darken(color, 0.25) : '#cfc7e6', {rough: 0.5}), {pos: [0, -0.2, 0], receive: true});
		top.receiveShadow = true;
		grp.add(top, rim, base);
		grp.userData.top = top;
		grp.userData.rim = rim;
		grp.userData.base = base;

		return grp;
	}

	function recolorPodium(p, color) {
		p.userData.top.material = toy(color || '#e9e4f5', {rough: 0.35, coat: 0.8});
		p.userData.rim.material = toy(color ? lighten(color, 0.55) : '#ffffff', {rough: 0.3});
		p.userData.base.material = toy(color ? darken(color, 0.25) : '#cfc7e6', {rough: 0.5});
	}

	// the prank button: a big arcade button with a silly face on top
	const prankTop = {};

	function prankButton(color) {
		if (!prankTop[color]) {
			prankTop[color] = K.canvasTex(256, 256, (c) => {
				c.fillStyle = color;
				c.fillRect(0, 0, 256, 256);
				c.translate(128, 128);
				c.scale(3.4, 3.4);
				c.translate(-16, -16);
				ell(c, 16, 16, 12, 12);
				c.fillStyle = '#ffd23f';
				c.fill();
				ink(c, 1.6);
				c.beginPath();
				c.moveTo(9.5, 13.5);
				c.quadraticCurveTo(12, 11, 14, 13.5);
				c.moveTo(18.5, 13);
				c.lineTo(23.5, 13);
				ink(c, 2);
				c.beginPath();
				c.moveTo(10, 19);
				c.bezierCurveTo(13, 23.5, 19, 23.5, 22, 19);
				c.closePath();
				c.fillStyle = '#fff';
				c.fill();
				ink(c, 1.6);
				rrect(c, 14, 21, 5, 6.5, 2.5);
				c.fillStyle = '#ff6f91';
				c.fill();
				ink(c, 1.6);
			});
		}
		const grp = new T.Group();
		const base = K.mesh(K.cylinder(0.36, 0.4, 0.14, 40), toy('#ffffff', {rough: 0.4}), {pos: [0, 0.07, 0], receive: true, ink: 0.012});
		const cap = new T.Group();
		cap.position.y = 0.14;
		const capBody = K.mesh(K.cylinder(0.29, 0.3, 0.14, 40), toy(darken(color, 0.15), {rough: 0.25, coat: 1}), {pos: [0, 0.07, 0], ink: 0.012});
		const topM = new T.MeshPhysicalMaterial({map: prankTop[color], roughness: 0.25, clearcoat: 1});
		const top = new T.Mesh(new T.CircleGeometry(0.29, 40), topM);
		top.rotation.x = -Math.PI / 2;
		top.position.y = 0.141;
		cap.add(capBody, top);
		grp.add(base, cap);
		grp.userData.cap = cap;

		return grp;
	}

	// a soap-bubble shield
	function shieldBubble() {
		const m = new T.MeshPhysicalMaterial({color: '#bdf1ff', roughness: 0.05, transparent: true, opacity: 0.32, iridescence: 1, iridescenceIOR: 1.3, clearcoat: 1, depthWrite: false, side: T.DoubleSide});
		const s = new T.Mesh(K.sphere(32), m);
		s.scale.setScalar(0.78);
		s.position.y = 0.66;
		s.renderOrder = 5;

		return s;
	}

	/* ---------- things that land on a buddy's head after a pop ---------- */
	const wear = {
		splat(color) {
			const g = new T.Group();
			const m = toy(color, {rough: 0.15, coat: 1});
			g.add(K.mesh(K.sphere(16), m, {scale: [0.09, 0.09, 0.03], cast: false}));
			for (let i = 0; i < 5; i++) {
				const a = (i / 5) * TAU + Math.random();
				g.add(K.mesh(K.sphere(10), m, {pos: [Math.cos(a) * 0.09, Math.sin(a) * 0.09, 0], scale: [0.035, 0.035, 0.02], cast: false}));
			}

			return g;
		},
		spikes(color) {
			const g = new T.Group();
			const m = toy(color, SKIN);
			for (let i = 0; i < 9; i++) {
				const a = -1 + (i / 8) * 2;
				const c = K.mesh(K.cone(0.06, 0.3, 10), m, {pos: [Math.sin(a) * 0.26, 0.28 + Math.cos(a) * 0.04, -0.04 + (i % 2) * 0.06], rot: [0, 0, -a * 0.9], ink: INK_W});
				g.add(c);
			}

			return g;
		},
		afro(color) {
			const g = new T.Group();
			const m = toy(color, {rough: 0.85, sheen: 1});
			for (let i = 0; i < 22; i++) {
				const u = Math.random() * 2 - 1;
				const a = Math.random() * TAU;
				const r = Math.sqrt(1 - u * u);
				const p = new T.Vector3(r * Math.cos(a), Math.abs(u) * 0.8 + 0.25, r * Math.sin(a) * 0.9 - 0.08);
				g.add(K.mesh(K.sphere(14), m, {pos: [p.x * 0.4, p.y * 0.42, p.z * 0.4], scale: 0.17 + Math.random() * 0.05}));
			}

			return g;
		},
		hat() {
			const g = new T.Group();
			const tex = K.canvasTex(128, 128, (c) => {
				c.fillStyle = '#9b6bff';
				c.fillRect(0, 0, 128, 128);
				c.fillStyle = '#ffd23f';
				for (let i = -2; i < 6; i++) {
					c.beginPath();
					c.moveTo(i * 32, 0);
					c.lineTo(i * 32 + 16, 0);
					c.lineTo(i * 32 + 16 + 64, 128);
					c.lineTo(i * 32 + 64, 128);
					c.fill();
				}
			});
			g.add(K.mesh(K.cone(0.16, 0.42, 24), new T.MeshPhysicalMaterial({map: tex, roughness: 0.4, clearcoat: 0.6}), {pos: [0, 0.21, 0], ink: INK_W}));
			g.add(K.mesh(K.sphere(12), toy('#ff5fd2', {rough: 0.9, sheen: 1}), {pos: [0, 0.44, 0], scale: 0.07}));
			g.add(K.mesh(K.torus(0.16, 0.025, 20), toy('#ffd23f'), {rot: [Math.PI / 2, 0, 0]}));

			return g;
		}
	};

	/* ---------- sprites drawn in code: the warning sign, the comic POW, the pop counter ---------- */
	let WARN = null;

	function warnSprite() {
		if (!WARN) {
			WARN = K.canvasTex(128, 128, (c) => {
				c.translate(64, 68);
				c.beginPath();
				c.moveTo(0, -50);
				c.lineTo(52, 40);
				c.lineTo(-52, 40);
				c.closePath();
				c.lineJoin = 'round';
				c.lineWidth = 20;
				c.strokeStyle = INK;
				c.stroke();
				c.fillStyle = '#ffd23f';
				c.fill();
				c.lineWidth = 8;
				c.strokeStyle = '#ff5d73';
				c.stroke();
				c.fillStyle = INK;
				rrect(c, -7, -24, 14, 38, 7);
				c.fill();
				ell(c, 0, 25, 8, 8);
				c.fill();
			});
		}
		const s = new T.Sprite(new T.SpriteMaterial({map: WARN, depthWrite: false, toneMapped: false}));
		s.scale.setScalar(0.42);
		s.renderOrder = 25;

		return s;
	}

	let POW = null;

	function powSprite() {
		if (!POW) {
			POW = K.canvasTex(512, 512, (c) => {
				c.translate(256, 256);
				const spikes = (R, r, n, fill, w) => {
					c.beginPath();
					for (let i = 0; i < n * 2; i++) {
						const a = (i / (n * 2)) * TAU;
						const rr = i % 2 ? r * (0.9 + Math.random() * 0.15) : R * (0.9 + Math.random() * 0.15);
						c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
					}
					c.closePath();
					c.fillStyle = fill;
					c.fill();
					c.lineJoin = 'round';
					c.lineWidth = w;
					c.strokeStyle = INK;
					c.stroke();
				};
				spikes(240, 150, 14, '#ff5d73', 14);
				spikes(190, 115, 12, '#ffd23f', 12);
				spikes(120, 80, 10, '#ffffff', 10);
			});
		}
		const s = new T.Sprite(new T.SpriteMaterial({map: POW, depthWrite: false, depthTest: false, toneMapped: false, transparent: true}));
		s.renderOrder = 40;
		s.visible = false;

		return s;
	}

	// the pop counter by the podium: a yellow POP burst with the number on it
	function popCounter() {
		const cv = document.createElement('canvas');
		cv.width = 192;
		cv.height = 192;
		const c = cv.getContext('2d');
		const tex = new T.CanvasTexture(cv);
		tex.colorSpace = T.SRGBColorSpace;
		const s = new T.Sprite(new T.SpriteMaterial({map: tex, depthWrite: false, toneMapped: false}));
		s.renderOrder = 30;
		s.scale.setScalar(0.5);
		s.visible = false;
		s.setText = (txt) => {
			c.clearRect(0, 0, 192, 192);
			c.save();
			c.translate(96, 96);
			c.beginPath();
			for (let i = 0; i < 24; i++) {
				const a = (i / 24) * TAU;
				const r = i % 2 ? 62 : 84;
				c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
			}
			c.closePath();
			c.fillStyle = '#ffd23f';
			c.fill();
			c.lineJoin = 'round';
			c.lineWidth = 10;
			c.strokeStyle = INK;
			c.stroke();
			c.font = `800 ${txt.length > 1 ? 74 : 92}px Fredoka, "Baloo Bhaijaan 2", sans-serif`;
			c.textAlign = 'center';
			c.textBaseline = 'middle';
			c.lineWidth = 16;
			c.strokeStyle = INK;
			c.strokeText(txt, 0, 6);
			c.fillStyle = '#ffffff';
			c.fillText(txt, 0, 6);
			c.restore();
			tex.needsUpdate = true;

			return s;
		};
		s.setText('0');

		return s;
	}

	// a flat chevron for the "pass it this way" hint, painted on the lawn
	let CHEV = null;

	function chevronGeo() {
		if (CHEV) return CHEV;
		const sh = new T.Shape();
		sh.moveTo(-0.17, -0.12);
		sh.lineTo(0, 0.06);
		sh.lineTo(0.17, -0.12);
		sh.lineTo(0.17, 0.02);
		sh.lineTo(0, 0.2);
		sh.lineTo(-0.17, 0.02);
		sh.closePath();
		CHEV = new T.ShapeGeometry(sh);
		CHEV.rotateX(-Math.PI / 2);
		CHEV.userData.shared = true;

		return CHEV;
	}

	/* ---------- the party place ---------- */
	const THEMES = ['meadow', 'forest', 'beach', 'rainbow'];
	const LOOK = {
		meadow: {sky: ['#4fb8ff', '#9fe0ff', '#e8fbff'], ground: '#6cc443', ring: '#9be070', edge: '#fff6c8', hemi: ['#dff4ff', '#5d8a36']},
		forest: {sky: ['#5cc0ff', '#b6ecff', '#ecfdff'], ground: '#58b23f', ring: '#8fd667', edge: '#e9c58f', hemi: ['#e6fff0', '#3f6c2c']},
		beach: {sky: ['#3fb6ff', '#a8e6ff', '#f0fbff'], ground: '#f2cd7c', ring: '#fff0cc', edge: '#36c6e8', hemi: ['#e8f8ff', '#b88f52']},
		rainbow: {sky: ['#8fd4ff', '#d6f1ff', '#fff0fa'], ground: '#8fdc78', ring: '#c6f3b4', edge: '#ffc2e0', hemi: ['#fff0ff', '#6fae60']}
	};

	function seeded(seed) {
		let s = seed;

		return () => {
			s = (s * 16807) % 2147483647;

			return (s - 1) / 2147483646;
		};
	}

	// instanced little things (flowers, tufts, pebbles) scattered on the ground, never on the play area
	function scatter(group, geometry, material, n, rnd, {rMin = 4.2, rMax = 16, scale = [0.7, 1.3], y = 0, colors = null, avoid = null, tilt = 0} = {}) {
		const im = new T.InstancedMesh(geometry, material, n);
		const m = new T.Matrix4();
		const q = new T.Quaternion();
		const e = new T.Euler();
		const c = new T.Color();
		let k = 0;
		for (let i = 0; i < n * 4 && k < n; i++) {
			const a = rnd() * TAU;
			const r = rMin + Math.sqrt(rnd()) * (rMax - rMin);
			const x = Math.cos(a) * r;
			const z = Math.sin(a) * r * 0.85;
			if (avoid && avoid(x, z)) continue;
			const s = scale[0] + rnd() * (scale[1] - scale[0]);
			q.setFromEuler(e.set((rnd() - 0.5) * tilt, rnd() * TAU, (rnd() - 0.5) * tilt));
			m.compose(new T.Vector3(x, y, z), q, new T.Vector3(s, s, s));
			im.setMatrixAt(k, m);
			if (colors) im.setColorAt(k, c.set(colors[k % colors.length]));
			k++;
		}
		im.count = k;
		im.castShadow = false;
		im.receiveShadow = false;
		group.add(im);

		return im;
	}

	function tree(kind, s, col) {
		const g = new T.Group();
		if (kind === 'round') {
			g.add(K.mesh(K.cylinder(0.12, 0.18, 1.2, 10), matte('#9a6a3e'), {pos: [0, 0.6, 0]}));
			[[0, 1.7, 0, 0.85], [-0.45, 1.35, 0.15, 0.55], [0.48, 1.4, -0.1, 0.6], [0.1, 2.2, -0.1, 0.55]].forEach(([x, y, z, r]) =>
				g.add(K.mesh(K.sphere(14), toy(col, {rough: 0.75, coat: 0.1}), {pos: [x, y, z], scale: r})));
		} else if (kind === 'pine') {
			g.add(K.mesh(K.cylinder(0.1, 0.14, 0.6, 8), matte('#8a5a32'), {pos: [0, 0.3, 0]}));
			[[0.9, 1.1, 0.8], [0.72, 0.95, 1.45], [0.5, 0.8, 2.0]].forEach(([r, h, y]) => g.add(K.mesh(K.cone(r, h, 14), toy(col, {rough: 0.8, coat: 0.1}), {pos: [0, y, 0]})));
		} else if (kind === 'palm') {
			const trunk = new T.Group();
			for (let i = 0; i < 7; i++) trunk.add(K.mesh(K.cylinder(0.11, 0.14, 0.36, 10), matte(i % 2 ? '#c99561' : '#b58250'), {pos: [Math.sin(i * 0.25) * 0.25, 0.18 + i * 0.33, 0], rot: [0, 0, -0.12]}));
			g.add(trunk);
			const top = new T.Vector3(0.45, 2.45, 0);
			for (let i = 0; i < 7; i++) {
				const a = (i / 7) * TAU;
				const leaf = K.mesh(K.sphere(12), toy('#3fbf55', {rough: 0.7}), {pos: [top.x + Math.cos(a) * 0.55, top.y - 0.1, Math.sin(a) * 0.55], scale: [0.65, 0.07, 0.2], rot: [0, -a, -0.35]});
				g.add(leaf);
			}
			g.add(K.mesh(K.sphere(12), matte('#7a4a20'), {pos: [top.x, top.y - 0.15, 0.1], scale: 0.13}));
		} else if (kind === 'lolly') {
			g.add(K.mesh(K.cylinder(0.06, 0.06, 1.6, 8), toy('#ffffff', {rough: 0.3}), {pos: [0, 0.8, 0]}));
			const disc = K.mesh(K.cylinder(0.6, 0.6, 0.18, 32), toy(col, {rough: 0.2, coat: 1}), {pos: [0, 1.9, 0], rot: [Math.PI / 2, 0, 0], ink: 0.02});
			g.add(disc);
			g.add(K.mesh(K.torus(0.36, 0.06, 28), toy('#ffffff', {rough: 0.2, coat: 1}), {pos: [0, 1.9, 0.1]}));
		} else if (kind === 'mushroom') {
			g.add(K.mesh(K.cylinder(0.14, 0.18, 0.4, 12), toy('#fff6e8', {rough: 0.6}), {pos: [0, 0.2, 0]}));
			g.add(K.mesh(K.sphere(20), toy('#ff5d5d', {rough: 0.35, coat: 0.8}), {pos: [0, 0.42, 0], scale: [0.36, 0.24, 0.36], ink: 0.015}));
			for (let i = 0; i < 5; i++) {
				const a = (i / 5) * TAU;
				g.add(K.mesh(K.sphere(8), K.mat.basic('#ffffff'), {pos: [Math.cos(a) * 0.2, 0.55, Math.sin(a) * 0.2], scale: 0.05, cast: false}));
			}
		} else if (kind === 'bush') {
			[[0, 0.3, 0, 0.42], [-0.35, 0.22, 0.1, 0.3], [0.35, 0.24, -0.05, 0.32]].forEach(([x, y, z, r]) => g.add(K.mesh(K.sphere(12), toy(col, {rough: 0.8}), {pos: [x, y, z], scale: r})));
		}
		g.scale.setScalar(s);
		g.traverse((o) => o.isMesh && (o.castShadow = true));

		return g;
	}

	function cloud(s) {
		const g = new T.Group();
		const m = toy('#ffffff', {rough: 0.9, coat: 0, sheen: 0.4});
		[[0, 0, 0, 1], [-1.1, -0.2, 0.1, 0.75], [1.1, -0.15, 0, 0.8], [0.4, 0.45, 0, 0.7], [-0.5, 0.35, 0, 0.6]].forEach(([x, y, z, r]) => g.add(K.mesh(K.sphere(12), m, {pos: [x, y, z], scale: [r, r * 0.8, r], cast: false})));
		g.scale.setScalar(s);

		return g;
	}

	// a painted lawn (or sand): soft blotches of lighter and darker colour, repeated across the ground
	const groundTexs = {};

	function groundTex(theme, base) {
		if (groundTexs[theme]) return groundTexs[theme];
		const rnd = seeded(99);
		const tex = K.canvasTex(512, 512, (c, W, H) => {
			c.fillStyle = base;
			c.fillRect(0, 0, W, H);
			for (let i = 0; i < 220; i++) {
				const x = rnd() * W;
				const y = rnd() * H;
				const r = 12 + rnd() * 46;
				const light = rnd() < 0.5;
				const g = c.createRadialGradient(x, y, 0, x, y, r);
				g.addColorStop(0, light ? 'rgba(255,255,220,.13)' : 'rgba(20,60,10,.1)');
				g.addColorStop(1, 'rgba(0,0,0,0)');
				c.fillStyle = g;
				// wrap round the edges so the tiles meet
				[[0, 0], [W, 0], [-W, 0], [0, H], [0, -H]].forEach(([dx, dy]) => c.fillRect(x + dx - r, y + dy - r, r * 2, r * 2));
			}
			if (theme === 'beach') {
				for (let i = 0; i < 900; i++) {
					c.fillStyle = rnd() < 0.5 ? 'rgba(200,150,70,.25)' : 'rgba(255,255,255,.35)';
					c.fillRect(rnd() * W, rnd() * H, 2, 2);
				}
			}
		});
		tex.wrapS = tex.wrapT = T.RepeatWrapping;
		tex.repeat.set(26, 26);
		groundTexs[theme] = tex;

		return tex;
	}

	// a little flower: five round petals and a yellow middle, one geometry (coloured per instance)
	let FLOWER = null;

	function flowerGeo() {
		if (FLOWER) return FLOWER;
		const parts = [];
		for (let i = 0; i < 5; i++) {
			const a = (i / 5) * TAU;
			const p = new T.SphereGeometry(0.045, 6, 4);
			p.scale(1, 0.4, 1);
			p.translate(Math.cos(a) * 0.05, 0.1, Math.sin(a) * 0.05);
			parts.push(p.toNonIndexed());
		}
		const stem = new T.CylinderGeometry(0.008, 0.01, 0.1, 5);
		stem.translate(0, 0.05, 0);
		parts.push(stem.toNonIndexed());
		FLOWER = T.mergeGeometries(parts.map((g) => {
			g.deleteAttribute('uv');

			return g;
		}));
		const mid = new T.SphereGeometry(0.03, 6, 4).toNonIndexed();
		mid.deleteAttribute('uv');
		mid.translate(0, 0.115, 0);
		// the middle stays yellow: bake it as a second geometry group via vertex colours
		const all = T.mergeGeometries([FLOWER, mid]);
		const n = all.attributes.position.count;
		const col = new Float32Array(n * 3).fill(1);
		const start = FLOWER.attributes.position.count;
		for (let i = start; i < n; i++) col.set([1, 0.85, 0.2], i * 3);
		all.setAttribute('color', new T.BufferAttribute(col, 3));
		FLOWER = all;
		FLOWER.userData.shared = true;

		return FLOWER;
	}

	// a tuft of grass: a few soft blades leaning out
	let TUFT = null;

	function tuftGeo() {
		if (TUFT) return TUFT;
		const parts = [];
		for (let i = 0; i < 5; i++) {
			const a = (i / 5) * TAU;
			const b = new T.ConeGeometry(0.035, 0.26 - (i % 2) * 0.06, 4);
			b.translate(0, 0.12, 0);
			b.rotateZ(Math.cos(a) * 0.35);
			b.rotateX(Math.sin(a) * 0.35);
			b.translate(Math.cos(a) * 0.03, 0, Math.sin(a) * 0.03);
			const nb = b.toNonIndexed();
			nb.deleteAttribute('uv');
			parts.push(nb);
		}
		TUFT = T.mergeGeometries(parts);
		TUFT.computeVertexNormals();
		TUFT.userData.shared = true;

		return TUFT;
	}

	// scenery never moves: merge every mesh that shares a material into one, so the whole backdrop costs a few draw calls
	function bake(src) {
		src.updateMatrixWorld(true);
		const inv = new T.Matrix4().copy(src.matrixWorld).invert();
		const byMat = new Map();
		src.traverse((o) => {
			if (!o.isMesh || o.isInstancedMesh) return;
			const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
			['uv', 'uv1', 'uv2', 'color'].forEach((a) => g.deleteAttribute(a));
			g.applyMatrix4(new T.Matrix4().multiplyMatrices(inv, o.matrixWorld));
			const key = o.material.uuid;
			if (!byMat.has(key)) byMat.set(key, {mat: o.material, list: [], cast: false});
			const e = byMat.get(key);
			e.list.push(g);
			e.cast = e.cast || o.castShadow;
		});
		const out = new T.Group();
		byMat.forEach(({mat, list, cast}) => {
			const m = new T.Mesh(T.mergeGeometries(list), mat);
			m.castShadow = cast;
			m.receiveShadow = false;
			out.add(m);
			list.forEach((g) => g.dispose());
		});

		return out;
	}

	// returns {group, tick(dt, t)}; L.stage is the radius of the play area
	function world(theme, L) {
		const look = LOOK[theme] || LOOK.meadow;
		const group = new T.Group();
		const decor = new T.Group(); // trees, palms, hills, the rainbow: merged into a few meshes at the end
		const rnd = seeded(theme.length * 7 + 41);
		const R = L.stage;
		group.add(K.sky({top: look.sky[0], mid: look.sky[1], bottom: look.sky[2], radius: 120}));
		// the ground: a wide disc fading into the sky at the horizon
		const ground = new T.Mesh(new T.CircleGeometry(110, 64), new T.MeshStandardMaterial({color: '#ffffff', map: groundTex(theme, look.ground), roughness: 1}));
		ground.rotation.x = -Math.PI / 2;
		ground.receiveShadow = true;
		group.add(ground);
		// the party ring where everybody stands: a soft raised lawn with a dotted path round the middle
		const pad = K.mesh(K.cylinder(R, R + 0.14, 0.1, 72), matte(look.ring, {rough: 0.95}), {pos: [0, 0.05, 0], receive: true, cast: false});
		const edge = K.mesh(K.torus(R + 0.07, 0.07, 72), toy(look.edge, {rough: 0.6, coat: 0.2}), {pos: [0, 0.08, 0], rot: [Math.PI / 2, 0, 0], receive: true, cast: false});
		const oval = L.oval || 1;
		pad.scale.z = oval;
		edge.scale.y = oval;
		group.add(edge);
		group.add(pad);
		const ringR = R * 0.5;
		const dm = new T.InstancedMesh(K.cylinder(0.055, 0.055, 0.02, 12), K.mat.basic('#ffffff', {opacity: 0.9}), 40);
		const m4 = new T.Matrix4();
		for (let i = 0; i < 40; i++) {
			const a = (i / 40) * TAU;
			m4.makeTranslation(Math.cos(a) * ringR, 0.11, Math.sin(a) * ringR * 0.8 * oval);
			dm.setMatrixAt(i, m4);
		}
		group.add(dm);

		// keep the area in front of the camera clear (things there would hide the game)
		const avoidFront = (x, z) => (z > R * 0.55 && Math.abs(x) < R * 2.2) || (x * x) / (R * R) + (z * z) / (R * R * oval * oval) < 1.15;
		const flowerColors = theme === 'rainbow' ? ['#ffffff', '#ff9ec7', '#c9a7ff', '#ffd23f'] : theme === 'beach' ? ['#f2c779', '#fff3d6', '#ffb07a'] : ['#ffffff', '#ffe14d', '#ff9ec7', '#c9a7ff'];
		if (theme === 'beach') {
			// the sea at the back, little white waves, shells and starfish on the sand
			const sea = new T.Mesh(new T.PlaneGeometry(240, 80), toy('#1fa3e6', {rough: 0.15, coat: 1}));
			sea.rotation.x = -Math.PI / 2;
			sea.position.set(0, 0.02, -R - 46);
			group.add(sea);
			const foam = new T.Mesh(new T.PlaneGeometry(240, 1.2), K.mat.basic('#ffffff', {opacity: 0.85}));
			foam.rotation.x = -Math.PI / 2;
			foam.position.set(0, 0.03, -R - 6);
			group.add(foam);
			scatter(group, K.sphere(8), toy('#ffffff', {rough: 0.6}), 160, rnd, {rMin: R + 0.5, rMax: 18, scale: [0.04, 0.09], y: 0.01, colors: flowerColors, avoid: avoidFront});
			[[-1, -0.6], [1, -0.4], [-1.2, 0.5], [1.3, 0.7]].forEach(([sx, sz], i) => {
				const p = tree('palm', 1.2 + rnd() * 0.4);
				p.position.set(sx * (R + 2.8 + rnd() * 2), 0, sz * (R + 1));
				p.rotation.y = rnd() * TAU;
				decor.add(p);
			});
			// a beach umbrella and ball
			const umb = new T.Group();
			umb.add(K.mesh(K.cylinder(0.04, 0.04, 2, 8), toy('#ffffff'), {pos: [0, 1, 0]}));
			const canopy = K.mesh(new T.ConeGeometry(1.2, 0.5, 12, 1, true), toy('#ff5d73', {rough: 0.5, side: T.DoubleSide}), {pos: [0, 2, 0]});
			umb.add(canopy);
			umb.position.set(-R - 3, 0, -R - 1.5);
			decor.add(umb);
			const ball = K.mesh(K.sphere(24), toy('#ffffff', {rough: 0.3, coat: 1}), {pos: [R + 2.6, 0.35, -R * 0.6], scale: 0.35, ink: 0.015});
			decor.add(ball);
		} else {
			// flowers and grass tufts everywhere outside the ring
			scatter(group, flowerGeo(), new T.MeshStandardMaterial({vertexColors: true, roughness: 0.6}), theme === 'forest' ? 110 : 170, rnd, {rMin: R + 0.35, rMax: 18, scale: [0.8, 1.4], y: 0, colors: flowerColors, avoid: avoidFront});
			scatter(group, tuftGeo(), matte(theme === 'rainbow' ? '#79cf62' : theme === 'forest' ? '#3f9e39' : '#4fae3c'), 300, rnd, {rMin: R + 0.25, rMax: 18, scale: [0.7, 1.4], y: 0, avoid: avoidFront});
			const kinds = theme === 'forest' ? ['round', 'pine', 'pine', 'round', 'mushroom', 'bush'] : theme === 'rainbow' ? ['lolly', 'lolly', 'bush'] : ['round', 'bush', 'round', 'bush'];
			const leaf = theme === 'forest' ? ['#3fae55', '#4cc062', '#2f9e44'] : theme === 'rainbow' ? ['#ff7eb6', '#9b7bff', '#ffb74d', '#4dc3ff'] : ['#4cc062', '#5ccf6d', '#62d277'];
			const spots = [];
			const count = theme === 'forest' ? 26 : 18;
			for (let i = 0; i < count * 3 && spots.length < count; i++) {
				const a = Math.PI + rnd() * Math.PI + (rnd() < 0.3 ? rnd() * 1.2 - 0.6 : 0); // mostly behind and to the sides
				const r = R + 2.2 + rnd() * 9;
				const x = Math.cos(a) * r * 1.25;
				const z = Math.sin(a) * r * 0.9 - 0.5;
				if (avoidFront(x, z) || spots.some((s) => Math.hypot(s.x - x, s.z - z) < 1.8)) continue;
				spots.push({x, z});
			}
			spots.forEach((s, i) => {
				const kind = kinds[i % kinds.length];
				const t = tree(kind, 0.8 + rnd() * 0.6, leaf[i % leaf.length]);
				t.position.set(s.x, 0, s.z);
				t.rotation.y = rnd() * TAU;
				decor.add(t);
			});
			if (theme === 'rainbow') {
				const rc = ['#ff6b8b', '#ffa94d', '#ffe066', '#7ed957', '#4dc3ff', '#9b7bff'];
				const arch = new T.Group();
				rc.forEach((col, i) => arch.add(K.mesh(new T.TorusGeometry(9 - i * 0.42, 0.21, 10, 64, Math.PI), toy(col, {rough: 0.4, coat: 0.5}), {cast: false})));
				arch.position.set(0, 0, -R - 9);
				decor.add(arch);
			}
			// soft hills on the horizon
			[[-18, -26, 9, '#7fd35c'], [6, -30, 12, '#8be06a'], [26, -24, 8, '#74cc58'], [-36, -14, 10, '#86d867'], [38, -10, 9, '#7fd35c']].forEach(([x, z, r, col]) => {
				const h = K.mesh(K.sphere(20), matte(theme === 'rainbow' ? ['#ffc2e0', '#a6ecc8', '#c9b6ff'][Math.abs(Math.round(x)) % 3] : col, {rough: 1}), {pos: [x, -r * 0.45, z], scale: [r, r * 0.55, r * 0.8], cast: false});
				decor.add(h);
			});
		}
		group.add(bake(decor));
		K.dispose(decor);

		// butterflies (or, at the beach, little seagull-white ones) looping lazily round the party
		const flies = [];
		const wingCols = theme === 'beach' ? ['#ffffff', '#bfefff'] : ['#ff9ec7', '#ffd23f', '#9b7bff', '#6ccbff', '#ff9417'];
		for (let i = 0; i < 5; i++) {
			const fly = new T.Group();
			const wm = toy(wingCols[i % wingCols.length], {rough: 0.5, side: T.DoubleSide});
			const wings = [-1, 1].map((sd) => {
				const piv = new T.Group();
				const w = new T.Mesh(K.sphere(12), wm);
				w.scale.set(0.11, 0.012, 0.09);
				w.position.x = sd * 0.1;
				piv.add(w);
				fly.add(piv);

				return piv;
			});
			fly.add(K.mesh(K.capsule(0.018, 0.08, 6), K.mat.toy('#3d3557'), {rot: [Math.PI / 2, 0, 0], cast: false}));
			fly.userData = {wings, a: rnd() * Math.PI * 2, r: R + 1.2 + rnd() * 3, h: 0.7 + rnd() * 1.2, sp: 0.18 + rnd() * 0.16, ph: rnd() * 10};
			group.add(fly);
			flies.push(fly);
		}

		// clouds drifting across the sky
		const clouds = [];
		for (let i = 0; i < 5; i++) {
			const c = cloud(1 + rnd());
			c.position.set(-30 + i * 14 + rnd() * 6, 9 + rnd() * 5, -26 - rnd() * 12);
			group.add(c);
			clouds.push(c);
		}

		return {
			group, look,
			tick(dt) {
				if (K.reducedMotion) return;
				const now = performance.now() / 1000;
				flies.forEach((f) => {
					const u = f.userData;
					u.a += dt * u.sp;
					const x = Math.cos(u.a) * u.r;
					const z = Math.sin(u.a * 1.3) * u.r * 0.7 - 0.5;
					const y = u.h + Math.sin(now * 2.2 + u.ph) * 0.25;
					f.lookAt(x, y, z);
					f.position.set(x, y, z);
					const flap = Math.sin(now * 22 + u.ph) * 0.9;
					f.userData.wings[0].rotation.z = flap;
					f.userData.wings[1].rotation.z = -flap;
				});
				clouds.forEach((c, i) => {
					c.position.x += dt * (0.4 + i * 0.07);
					if (c.position.x > 42) c.position.x = -42;
				});
			}
		};
	}

	/* ---------- a still 3D picture of a buddy cheering, for the awards card ---------- */
	let PR = null;
	const portraits = {};

	function portrait(name, color) {
		const key = `${name}|${color}`;
		if (portraits[key]) return portraits[key];
		try {
			if (!PR) {
				const r = new T.WebGLRenderer({antialias: true, alpha: true, preserveDrawingBuffer: true});
				r.setPixelRatio(2);
				r.setSize(160, 220);
				r.outputColorSpace = T.SRGBColorSpace;
				r.toneMapping = T.NeutralToneMapping;
				const scene = new T.Scene();
				const pm = new T.PMREMGenerator(r);
				scene.environment = pm.fromScene(new T.RoomEnvironment(), 0.04).texture;
				scene.environmentIntensity = 0.6;
				scene.add(new T.HemisphereLight('#ffffff', '#9a8ab0', 1.4));
				const d = new T.DirectionalLight('#fff3dc', 2.2);
				d.position.set(-2, 4, 5);
				scene.add(d);
				const cam = new T.PerspectiveCamera(30, 160 / 220, 0.1, 50);
				cam.position.set(0, 1.0, 4.2);
				cam.lookAt(0, 0.78, 0);
				PR = {r, scene, cam};
			}
			const rig = buddy(name);
			rig.scarf.visible = true;
			rig.scarfMat.color.set(color);
			// hooray: arms up, happy eyes, open mouth
			rig.arms.forEach((a, i) => a.quaternion.setFromUnitVectors(new T.Vector3(0, -1, 0), new T.Vector3(i ? 0.55 : -0.55, 1, 0.15).normalize()));
			rig.eyes.forEach((e) => {
				e.open.visible = false;
				e.happy.visible = true;
			});
			setMouth(rig, 'open');
			if (rig.beakBot) rig.beakBot.rotation.x += 0.35;
			rig.root.rotation.y = -0.25;
			PR.scene.add(rig.root);
			PR.r.render(PR.scene, PR.cam);
			portraits[key] = PR.r.domElement.toDataURL('image/png');
			PR.scene.remove(rig.root);
			K.dispose(rig.root);
		} catch (err) {
			portraits[key] = '';
		}

		return portraits[key];
	}

	BP.Art = {chevronGeo, THEMES, CAST, SPECIES, BALLOONS, RIG, INK, num, lighten, darken, buddy, setMouth, balloon, bomb, podium, recolorPodium, prankButton, shieldBubble, wear, warnSprite, powSprite, popCounter, world, portrait, mouthTexture};
})();
