/* Hero Brawl: the two brothers, modelled from their photo.
     HB.buildKid('little' | 'big') -> rig (HB.Rig) with rig.face (HB.Face), rig.dim, rig.spec
   Little brother: round toddler face, thick black bowl cut with a long fringe, big ears, navy tee,
     dark wide jeans with a rolled cuff, white velcro trainers with navy and red panels.
   Big brother: longer face, short faded sides with a tall quiff swept to one side, thick straight brows,
     charcoal tee with a green beanie and a big cream W, light-wash jeans, navy trainers with white laces.
   A kid stands with his feet at y = 0 and faces +z (the fighter turns him). */
(function () {
	'use strict';
	const HB = (window.HB = window.HB || {});
	const T = window.THREE;
	const F = HB.Forge;
	const {mat, tex, part, ell, taper, lathe, SPHERE, geo} = F;
	const TAU = Math.PI * 2;

	const SPECS = {
		little: {
			id: 'little', color: '#ff5d73', skin: '#f4cfb6', hair: '#140e0b', iris: '#4a2c1a',
			hipY: 0.5, thigh: 0.2, shin: 0.2, spine: 0.035, chest: 0.13, neck: 0.17, headUp: 0.15, R: 0.168,
			shX: 0.125, shY: 0.15, upper: 0.14, fore: 0.12, hipX: 0.065, girth: 1.06,
			shirt: '#1c2340', denim: '#28406b', wash: 0.18, headShape: {jaw: 0.86, cheek: 0.22, chin: 0.03, crown: 0.98},
			headScale: [1.04, 1.0, 1.0], eyeR: 0.215, eyeX: 0.35, eyeY: -0.06, browW: 0.26, browT: 0.055, browY: 0.24,
			mouthY: -0.47, ears: 1.15
		},
		big: {
			id: 'big', color: '#1fa8ff', skin: '#efc6a8', hair: '#120d0b', iris: '#3e2516',
			hipY: 0.6, thigh: 0.25, shin: 0.25, spine: 0.04, chest: 0.15, neck: 0.2, headUp: 0.15, R: 0.158,
			shX: 0.14, shY: 0.17, upper: 0.17, fore: 0.15, hipX: 0.072, girth: 1,
			shirt: '#4e4f55', denim: '#7f9cc4', wash: 0.28, headShape: {jaw: 0.8, cheek: 0.1, chin: 0.07, crown: 1.02},
			headScale: [0.97, 1.07, 0.98], eyeR: 0.195, eyeX: 0.355, eyeY: -0.03, browW: 0.3, browT: 0.06, browY: 0.22,
			mouthY: -0.46, ears: 1
		}
	};

	// a point on the unit sphere: polar angle th from +y, azimuth ph from +z toward +x
	const sph = (th, ph) => new T.Vector3(Math.sin(th) * Math.sin(ph), Math.cos(th), Math.sin(th) * Math.cos(ph));
	const dTh = (th, ph) => new T.Vector3(Math.cos(th) * Math.sin(ph), -Math.sin(th), Math.cos(th) * Math.cos(ph)); // down the surface
	const dPh = (th, ph) => new T.Vector3(Math.cos(ph), 0, -Math.sin(ph)); // around the head (toward -x at the front... his right)
	const M4 = new T.Matrix4();

	// a lock of hair: an ellipsoid lying on the head, long axis along dir, flat against the normal
	function lock(parent, m, R, th, ph, dir, {len = 0.3, wide = 0.14, thick = 0.07, lift = 1.08, slide = 0.1} = {}) {
		const n = sph(th, ph);
		const y = dir.clone().normalize();
		const x = new T.Vector3().crossVectors(y, n).normalize();
		const z = new T.Vector3().crossVectors(x, y).normalize();
		const o = new T.Mesh(SPHERE(), m);
		o.quaternion.setFromRotationMatrix(M4.makeBasis(x, y, z));
		o.position.copy(n).multiplyScalar((lift - 0.025) * R).addScaledVector(y, slide * R);
		o.scale.set(wide * 1.25 * R, len * R, thick * 1.1 * R);
		o.castShadow = true;
		parent.add(o);

		return o;
	}

	// a cap of hair: the part of a sphere within `angle` of its axis, the axis tilted forward (+) or back (-)
	function shell(parent, m, R, angle, tilt, scale = [1.07, 1.07, 1.07], pos = [0, 0, 0]) {
		const g = geo(`shell${angle}`, () => new T.SphereGeometry(1, 56, 28, 0, TAU, 0, angle));
		const o = part(parent, g, m, {scale: scale.map((v) => v * R), rot: [tilt, 0, 0], pos: pos.map((v) => v * R)});

		return o;
	}

	function hairLittle(skull, s) {
		const R = s.R;
		const h = mat.hair(s.hair);
		const r = F.rnd(5);
		shell(skull, h, R, Math.PI * 0.43, 0.08, [1.075, 1.06, 1.07]);
		shell(skull, h, R, Math.PI * 0.5, -1.0, [1.065, 1.05, 1.07]);
		// fullness at the back and over the ears
		ell(skull, h, [0, 0.12 * R, -0.42 * R], [0.98 * R, 0.86 * R, 0.72 * R]);
		// the crown: locks flowing out from a whorl at the back of the top
		for (let i = 0; i < 70; i++) {
			const th = 0.15 + r() * 1.15;
			const ph = r() * TAU;
			const d = dTh(th, ph).addScaledVector(dPh(th, ph), 0.25);
			lock(skull, h, R, th, ph, d.negate(), {len: 0.28 + r() * 0.12, wide: 0.11, thick: 0.045, lift: 1.06 + r() * 0.025, slide: 0});
		}
		// the long fringe across the forehead, swept a little to one side, with uneven tips
		for (let i = 0; i < 22; i++) {
			const ph = -1.3 + (i / 21) * 2.6 + (r() - 0.5) * 0.08;
			const th = 0.98 + Math.abs(ph) * 0.17;
			const d = dTh(th, ph).addScaledVector(dPh(th, ph), -0.3);
			lock(skull, h, R, th, ph, d.negate(), {len: 0.26 + r() * 0.08, wide: 0.12, thick: 0.055, lift: 1.07, slide: -0.16 - r() * 0.05});
		}
		// tufts over the ears
		[-1, 1].forEach((sd) => {
			for (let i = 0; i < 4; i++) {
				const ph = sd * (1.45 + i * 0.22);
				const th = 1.25 + i * 0.05;
				lock(skull, h, R, th, ph, dTh(th, ph).negate(), {len: 0.26, wide: 0.17, thick: 0.08, lift: 1.06, slide: -0.12});
			}
		});
	}

	function hairBig(skull, s) {
		const R = s.R;
		const h = mat.hair(s.hair);
		const fade = mat.hair('#2a211c', {rough: 0.75});
		const r = F.rnd(9);
		// short faded sides and back
		shell(skull, fade, R, Math.PI * 0.52, -0.55, [1.035, 1.03, 1.04]);
		shell(skull, fade, R, Math.PI * 0.4, -0.25, [1.04, 1.03, 1.04]);
		// the top: a thick mass, taller at the front
		shell(skull, h, R, Math.PI * 0.27, 0.12, [1.04, 1.13, 1.09], [0, 0.04, 0]);
		ell(skull, h, [0.05 * R, 0.9 * R, 0.3 * R], [0.62 * R, 0.3 * R, 0.55 * R], [0.2, 0, -0.1]);
		// the quiff: locks rising off the forehead and swept toward his left
		for (let i = 0; i < 46; i++) {
			const ph = -1.0 + r() * 1.9;
			const th = 0.2 + r() * 0.75;
			const d = dTh(th, ph).negate().addScaledVector(dPh(th, ph), 0.8);
			lock(skull, h, R, th, ph, d, {len: 0.3 + r() * 0.14, wide: 0.12, thick: 0.06, lift: 1.1 + (1 - th) * 0.14, slide: 0.05});
		}
		// the hairline: short locks standing up along the front edge
		for (let i = 0; i < 12; i++) {
			const ph = -1.0 + (i / 11) * 2.0;
			const th = 0.95 + Math.abs(ph) * 0.1;
			lock(skull, h, R, th, ph, dTh(th, ph).negate().addScaledVector(dPh(th, ph), 0.6), {len: 0.2, wide: 0.11, thick: 0.05, lift: 1.05, slide: 0.06});
		}
		// crown locks to finish the back of the top
		for (let i = 0; i < 26; i++) {
			const ph = Math.PI * 0.5 + r() * Math.PI;
			const th = 0.25 + r() * 0.55;
			lock(skull, h, R, th, ph, dTh(th, ph).negate().addScaledVector(dPh(th, ph), 0.5), {len: 0.3, wide: 0.12, thick: 0.05, lift: 1.06, slide: 0});
		}
		// a few strands falling forward over the right of the forehead
		for (let i = 0; i < 3; i++) {
			const ph = -0.55 + i * 0.16;
			const th = 0.82;
			lock(skull, h, R, th, ph, dTh(th, ph).addScaledVector(dPh(th, ph), 0.6).negate(), {len: 0.22, wide: 0.12, thick: 0.06, lift: 1.08, slide: -0.14});
		}
	}

	// the big brother's tee print: a green knitted beanie with a white HEART label above a big cream W
	function teePrint() {
		return tex.print('beanieW', 512, 512, (c, w, h) => {
			c.clearRect(0, 0, w, h);
			const cx = w / 2;
			// the beanie: a dome with knit ribs
			c.save();
			c.translate(cx, 150);
			const g = c.createLinearGradient(0, -110, 0, 100);
			g.addColorStop(0, '#3d8c78');
			g.addColorStop(1, '#2c6e5d');
			c.fillStyle = g;
			c.beginPath();
			c.moveTo(-150, 60);
			c.bezierCurveTo(-150, -120, 150, -120, 150, 60);
			c.closePath();
			c.fill();
			c.strokeStyle = 'rgba(15,50,40,.45)';
			c.lineWidth = 3;
			for (let x = -140; x <= 140; x += 16) {
				c.beginPath();
				c.moveTo(x, 58);
				c.quadraticCurveTo(x * 0.92, -20, x * 0.55, -78);
				c.stroke();
			}
			// the turned-up cuff
			c.fillStyle = '#4a9e88';
			c.beginPath();
			c.roundRect(-165, 40, 330, 82, 16);
			c.fill();
			c.strokeStyle = 'rgba(15,50,40,.4)';
			for (let x = -158; x <= 158; x += 12) {
				c.beginPath();
				c.moveTo(x, 46);
				c.lineTo(x, 116);
				c.stroke();
			}
			// the label
			c.fillStyle = '#f6f2e8';
			c.fillRect(-46, 58, 92, 40);
			c.fillStyle = '#2a2a2a';
			c.font = '700 26px Fredoka, sans-serif';
			c.textAlign = 'center';
			c.textBaseline = 'middle';
			c.fillText('HEART', 0, 79);
			c.restore();
			// the big W, slightly distressed
			c.fillStyle = '#efe6d2';
			c.font = '800 250px "Arial Black", Fredoka, sans-serif';
			c.textAlign = 'center';
			c.textBaseline = 'alphabetic';
			c.fillText('W', cx, 492);
			const r = F.rnd(4);
			c.globalCompositeOperation = 'destination-out';
			for (let i = 0; i < 260; i++) {
				c.fillStyle = `rgba(0,0,0,${0.3 + r() * 0.5})`;
				c.fillRect(r() * w, 290 + r() * 210, 1 + r() * 4, 1 + r() * 3);
			}
			c.globalCompositeOperation = 'source-over';
		});
	}

	function shoe(foot, s, side) {
		const little = s.id === 'little';
		const sole = mat.gloss('#f4f2ee', {rough: 0.55, coat: 0.2});
		const upper = little ? mat.cloth('#f7f7f5', null, {rough: 0.6}) : mat.cloth('#1b2a4f', null, {rough: 0.7});
		const panel = little ? mat.cloth('#1b2a4f', null, {rough: 0.6}) : mat.cloth('#f7f7f5', null, {rough: 0.6});
		const k = little ? 1.2 : 1.3;
		const g = new T.Group();
		g.scale.setScalar(k);
		foot.add(g);
		const y0 = -0.1 / k;
		part(g, F.geo('soleBox', () => new T.CapsuleGeometry(0.052, 0.12, 6, 16).rotateX(Math.PI / 2)), sole, {pos: [0, y0 + 0.022, 0.035], scale: [1, 0.42, 1]});
		ell(g, upper, [0, y0 + 0.058, 0.03], [0.054, 0.05, 0.105]);
		ell(g, upper, [0, y0 + 0.085, -0.02], [0.05, 0.055, 0.06]);
		// side panels (the swoosh-like flash)
		[-1, 1].forEach((sd) => ell(g, panel, [sd * 0.035, y0 + 0.06, 0.02], [0.022, 0.03, 0.07], [0, 0, 0]));
		// toe cap
		ell(g, little ? sole : panel, [0, y0 + 0.045, 0.1], [0.045, 0.03, 0.04]);
		if (little) {
			// the velcro strap and a red heel tab
			part(g, F.geo('strap', () => new T.BoxGeometry(0.105, 0.02, 0.05)), mat.cloth('#ffffff', null, {rough: 0.6}), {pos: [0, y0 + 0.098, 0.04], rot: [0.35, 0, 0]});
			ell(g, mat.cloth('#d8343c', null, {rough: 0.6}), [0, y0 + 0.08, -0.075], [0.025, 0.035, 0.012]);
		} else {
			// white laces
			for (let i = 0; i < 3; i++) part(g, F.geo('lace', () => new T.CapsuleGeometry(0.006, 0.05, 4, 6).rotateZ(Math.PI / 2)), mat.cloth('#ffffff', null, {rough: 0.6}), {pos: [0, y0 + 0.096 - i * 0.008, 0.04 + i * 0.022], rot: [0.5, 0, 0]});
		}
	}

	function buildKid(id) {
		const s = SPECS[id];
		const rig = new HB.Rig();
		rig.spec = s;
		const skin = mat.skin(s.skin);
		const knit = tex.knit(s.shirt);
		const shirt = mat.cloth('#ffffff', knit, {rough: 0.95, sheen: 0.12, tint: s.shirt});
		const denimTex = tex.denim(s.denim, s.wash, id === 'big' ? 9 : 3);
		const denim = mat.cloth('#ffffff', denimTex, {rough: 0.85, sheen: 0.15, tint: s.denim, bump: denimTex, bumpScale: 1.5});
		const G = s.girth;

		/* joints */
		rig.joint('hips', null, 0, s.hipY, 0);
		rig.joint('spine', 'hips', 0, s.spine, 0);
		rig.joint('chest', 'spine', 0, s.chest, 0);
		rig.joint('neck', 'chest', 0, s.neck, 0);
		rig.joint('head', 'neck', 0, 0.035, 0);
		[['L', 1], ['R', -1]].forEach(([n, sd]) => {
			rig.joint(`sh${n}`, 'chest', sd * s.shX, s.shY - 0.02, -0.005);
			rig.joint(`el${n}`, `sh${n}`, 0, -s.upper, 0);
			rig.joint(`ha${n}`, `el${n}`, 0, -s.fore, 0);
			rig.joint(`th${n}`, 'hips', sd * s.hipX, -0.02, 0);
			rig.joint(`kn${n}`, `th${n}`, 0, -s.thigh, 0);
			rig.joint(`ft${n}`, `kn${n}`, 0, -s.shin, 0);
		});
		const j = rig.j;

		/* torso: the tee in two shells (belly on the spine, chest on the chest) so it twists */
		const depth = 0.74;
		const belly = id === 'little' ? [[0.128, -0.07], [0.142, 0.0], [0.146, 0.06], [0.138, 0.12], [0.13, 0.16]] : [[0.128, -0.08], [0.134, 0.0], [0.13, 0.08], [0.128, 0.15], [0.128, 0.18]];
		const top = id === 'little' ? [[0.128, -0.04], [0.132, 0.04], [0.13, 0.1], [0.11, 0.145], [0.06, 0.168], [0.001, 0.172]] : [[0.127, -0.04], [0.134, 0.05], [0.14, 0.12], [0.13, 0.17], [0.07, 0.195], [0.001, 0.2]];
		part(j.spine, lathe(`belly${id}`, belly), shirt, {scale: [G, 1, depth * G]});
		part(j.chest, lathe(`chest${id}`, top), shirt, {scale: [1, 1, depth]});
		// the hem, rolled a little
		part(j.spine, F.geo(`hem${id}`, () => new T.TorusGeometry(1, 0.06, 8, 40)), shirt, {pos: [0, belly[0][1] + 0.005, 0], rot: [Math.PI / 2, 0, 0], scale: [belly[0][0] * G, belly[0][0] * depth * G, belly[0][0]]});
		// the ribbed collar
		const collarY = top[top.length - 2][1] - 0.008;
		part(j.chest, F.geo('collar', () => new T.TorusGeometry(1, 0.16, 10, 32)), shirt, {pos: [0, collarY, 0.004], rot: [Math.PI / 2 - 0.15, 0, 0], scale: [0.05, 0.042, 0.05]});
		if (id === 'big') {
			// the print, wrapped round the chest
			const pm = new T.MeshPhysicalMaterial({map: teePrint(), transparent: true, roughness: 0.9, sheen: 0.4, polygonOffset: true, polygonOffsetFactor: -2});
			pm.userData.shared = true;
			const pg = F.geo('printWrap', () => new T.CylinderGeometry(0.1385, 0.1385, 0.17, 32, 1, true, -0.78, 1.56));
			part(j.chest, pg, pm, {pos: [0, 0.035, 0.002], scale: [1, 1, depth], cast: false});
			// a little red tag at the hem
			part(j.spine, F.geo('tag', () => new T.BoxGeometry(0.018, 0.022, 0.006)), mat.cloth('#c8282f', null, {rough: 0.7}), {pos: [-0.105, -0.055, 0.075], rot: [0, -0.7, 0]});
		}

		/* jeans */
		part(j.hips, SPHERE(), denim, {pos: [0, -0.025, -0.004], scale: [0.138 * G, 0.1, 0.104 * G]});
		part(j.hips, F.geo(`band${id}`, () => new T.TorusGeometry(1, 0.08, 8, 40)), denim, {pos: [0, 0.035, 0], rot: [Math.PI / 2, 0, 0], scale: [0.132 * G, 0.1 * G, 0.132]});
		// back pockets and belt loops: tiny details that sell "jeans"
		[-1, 1].forEach((sd) => part(j.hips, F.geo('pocket', () => new T.BoxGeometry(0.06, 0.06, 0.004)), mat.cloth('#ffffff', denimTex, {rough: 0.8}), {pos: [sd * 0.055, -0.03, -0.1 * G], rot: [0.15, sd * 0.4, 0]}));
		['L', 'R'].forEach((n) => {
			const wide = id === 'little' ? 0.074 : 0.07;
			part(j[`th${n}`], taper(wide, wide * 0.94, s.thigh), denim);
			part(j[`kn${n}`], taper(wide * 0.95, wide * 1.04, s.shin), denim);
			if (id === 'little') {
				// a rolled-up cuff
				part(j[`kn${n}`], F.geo('cuff', () => new T.TorusGeometry(1, 0.22, 10, 28)), denim, {pos: [0, -s.shin + 0.018, 0], rot: [Math.PI / 2, 0, 0], scale: [0.078, 0.078, 0.07]});
			} else {
				// the "II" stitched marks on the left thigh
				if (n === 'L') {
					[0, 1].forEach((i) => part(j.thL, F.geo('mark', () => new T.BoxGeometry(0.006, 0.05, 0.004)), mat.cloth('#3b3f4a', null, {rough: 0.8}), {pos: [0.02 + i * 0.016, -0.08 - i * 0.004, 0.067], rot: [0.05, 0.2, 0.25]}));
				}
			}
			shoe(j[`ft${n}`], s, n === 'L' ? 1 : -1);
		});

		/* arms: short sleeves, then skin, then little fists */
		['L', 'R'].forEach((n) => {
			const sd = n === 'L' ? 1 : -1;
			part(j[`sh${n}`], SPHERE(), shirt, {scale: [0.056 * G, 0.05, 0.054 * G], pos: [0, -0.005, 0]});
			part(j[`sh${n}`], F.geo(`sleeve${id}`, () => new T.CylinderGeometry(0.055 * G, 0.064 * G, 0.1, 28, 1, true)), shirt, {pos: [sd * 0.004, -0.05, 0], rot: [0, 0, sd * 0.06]});
			part(j[`sh${n}`], F.geo(`sleeveHem${id}`, () => new T.TorusGeometry(0.064 * G, 0.006, 6, 28)), shirt, {pos: [sd * 0.007, -0.1, 0], rot: [Math.PI / 2, 0, 0]});
			part(j[`sh${n}`], taper(0.04 * G, 0.036 * G, s.upper), skin);
			part(j[`el${n}`], taper(0.036 * G, 0.03 * G, s.fore), skin);
			const hand = new T.Group();
			j[`ha${n}`].add(hand);
			// a fist: the knuckle block, the folded fingers, a thumb across the front
			ell(hand, skin, [0, -0.035, 0.004], [0.04, 0.045, 0.037]);
			for (let i = 0; i < 4; i++) ell(hand, skin, [(-0.018 + i * 0.012) * sd, -0.06, 0.022], [0.009, 0.013, 0.012]);
			const thumb = part(hand, taper(0.012, 0.011, 0.035), skin, {pos: [sd * 0.028, -0.02, 0.02], rot: [0, 0, sd * 0.9]});
			thumb.name = 'thumb';
			rig[`thumb${n}`] = thumb;
		});

		/* neck and head */
		part(j.neck, taper(0.045, 0.052, 0.08), skin, {pos: [0, 0.075, -0.004]});
		const skull = new T.Group();
		skull.position.set(0, s.headUp, 0.006);
		j.head.add(skull);
		rig.skull = skull;
		const R = s.R;
		part(skull, F.head(id, s.headShape), skin, {scale: s.headScale.map((v) => v * R)});
		// ears: a rim and a darker hollow
		[-1, 1].forEach((sd) => {
			const ear = new T.Group();
			ear.position.set(sd * 0.95 * R * s.headScale[0], -0.1 * R, -0.04 * R);
			ear.rotation.y = sd * (0.35 + (s.ears - 1));
			skull.add(ear);
			ell(ear, skin, [0, 0, 0], [0.11 * R * s.ears, 0.22 * R * s.ears, 0.15 * R]);
			ell(ear, mat.skin('#d79a86'), [sd * 0.04 * R, 0, 0.015 * R], [0.06 * R * s.ears, 0.15 * R * s.ears, 0.1 * R]);
		});
		// nose: a soft button with two nostrils
		ell(skull, skin, [0, -0.2 * R, 0.93 * R], [0.1 * R, 0.085 * R, 0.08 * R]);
		[-1, 1].forEach((sd) => ell(skull, mat.skin('#b9756a'), [sd * 0.04 * R, -0.25 * R, 0.97 * R], [0.022 * R, 0.014 * R, 0.02 * R], null, {cast: false}));
		// rosy cheeks
		const blush = new T.MeshBasicMaterial({color: '#f08f86', transparent: true, opacity: 0.22, depthWrite: false});
		blush.userData.shared = true;
		[-1, 1].forEach((sd) => ell(skull, blush, [sd * 0.5 * R, -0.3 * R, 0.8 * R], [0.2 * R, 0.12 * R, 0.08 * R], [0, sd * 0.55, 0], {cast: false}));
		rig.face = new HB.Face(skull, {
			R, skin: s.skin, irisColor: s.iris, eyeX: s.eyeX, eyeY: s.eyeY, eyeZ: 0.74, eyeR: s.eyeR,
			browY: s.browY, browW: s.browW, browT: s.browT, browColor: s.hair, mouthY: s.mouthY, mouthZ: 0.88, lip: '#c26a6a'
		});
		if (id === 'little') hairLittle(skull, s);
		else hairBig(skull, s);

		rig.dim = {H: s.hipY + s.spine + s.chest + s.neck + s.headUp + R, hip: s.hipY, thigh: s.thigh, shin: s.shin, upper: s.upper, fore: s.fore, R, kid: true};
		// soft contact shadow under the feet
		rig.root.add(window.Kit3D.blobShadow(0.5, 0.35));

		return rig;
	}

	HB.KIDS = SPECS;
	HB.buildKid = buildKid;
})();
