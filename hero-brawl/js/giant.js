/* Hero Brawl: Hulk, the big green giant (built from the family's reference picture: a muscle-bound vinyl figure).
     HB.buildGiant() -> rig (HB.Rig) with rig.face, rig.dim, rig.fistL / rig.fistR (for the glow when he winds up)
   Every muscle is its own soft shape on the joint it moves with: pecs and lats on the chest, a six-pack on the spine,
   deltoids, biceps and triceps on the shoulders, forearm bulges on the elbows. Navy-violet shorts with a gold belt,
   torn brown wraps round the shins, bare feet with toes, a square jaw, a heavy brow and messy black hair.
   He stands with his feet at y = 0 and faces +z. */
(function () {
	'use strict';
	const HB = (window.HB = window.HB || {});
	const T = window.THREE;
	const F = HB.Forge;
	const {mat, part, ell, taper, SPHERE, geo} = F;
	const TAU = Math.PI * 2;

	const GREEN = '#5bb53d';
	const SHORTS = '#4b4f8e';
	const GOLD = '#c99a3c';
	const WRAP = '#8a5a34';
	const HAIR = '#0c0907';

	function buildGiant() {
		const rig = new HB.Rig();
		const skin = mat.skin(GREEN, {sheen: '#d4ff9c', rough: 0.46, coat: 0.22});
		const skinDeep = mat.skin('#4a9e31', {sheen: '#c2f58c', rough: 0.5, coat: 0.15});
		const shorts = mat.cloth(SHORTS, null, {rough: 0.7, sheen: 0.8});
		const gold = mat.gloss(GOLD, {rough: 0.35, coat: 0.6, metal: 0.55});
		const wrap = mat.cloth(WRAP, null, {rough: 0.9});

		rig.joint('hips', null, 0, 1.12, 0);
		rig.joint('spine', 'hips', 0, 0.1, 0);
		rig.joint('chest', 'spine', 0, 0.36, 0);
		rig.joint('neck', 'chest', 0, 0.56, -0.04);
		rig.joint('head', 'neck', 0, 0.1, 0.02);
		[['L', 1], ['R', -1]].forEach(([n, sd]) => {
			rig.joint(`sh${n}`, 'chest', sd * 0.56, 0.43, -0.03);
			rig.joint(`el${n}`, `sh${n}`, 0, -0.48, 0);
			rig.joint(`ha${n}`, `el${n}`, 0, -0.44, 0);
			rig.joint(`th${n}`, 'hips', sd * 0.25, -0.06, 0);
			rig.joint(`kn${n}`, `th${n}`, 0, -0.52, 0);
			rig.joint(`ft${n}`, `kn${n}`, 0, -0.5, 0);
		});
		const j = rig.j;

		/* the waist and the six-pack */
		ell(j.spine, skin, [0, 0.14, -0.01], [0.4, 0.36, 0.3]);
		for (let r = 0; r < 3; r++) {
			[-1, 1].forEach((sd) => {
				const y = 0.04 + r * 0.115;
				part(j.spine, geo('abBlock', () => new T.SphereGeometry(1, 24, 16)), skin, {pos: [sd * 0.078, y, 0.27 - Math.abs(y - 0.14) * 0.15], scale: [0.072, 0.05, 0.05]});
			});
		}
		[-1, 1].forEach((sd) => ell(j.spine, skin, [sd * 0.31, 0.12, 0.06], [0.13, 0.24, 0.2], [0, 0, sd * 0.12]));

		/* the chest: ribcage, pecs, lats, traps, upper back */
		ell(j.chest, skin, [0, 0.2, -0.03], [0.54, 0.48, 0.37]);
		[-1, 1].forEach((sd) => {
			ell(j.chest, skin, [sd * 0.2, 0.31, 0.22], [0.29, 0.2, 0.17], [0.1, sd * 0.12, sd * 0.18]);
			ell(j.chest, skin, [sd * 0.42, 0.16, -0.06], [0.22, 0.36, 0.27], [0, 0, sd * 0.15]);
			// the serratus ridges under the arms
			for (let i = 0; i < 3; i++) ell(j.chest, skinDeep, [sd * 0.46, 0.02 + i * 0.07, 0.12], [0.05, 0.035, 0.07], [0, sd * 0.6, sd * 0.4]);
		});
		ell(j.chest, skin, [0, 0.5, -0.09], [0.46, 0.2, 0.27]);
		ell(j.chest, skin, [0, 0.3, -0.2], [0.5, 0.36, 0.24]);

		/* the neck */
		part(j.neck, taper(0.17, 0.21, 0.22), skin, {pos: [0, 0.14, 0]});

		/* arms */
		['L', 'R'].forEach((n) => {
			const sd = n === 'L' ? 1 : -1;
			ell(j[`sh${n}`], skin, [sd * 0.02, -0.04, 0], [0.235, 0.24, 0.24]);
			part(j[`sh${n}`], taper(0.19, 0.155, 0.47), skin);
			ell(j[`sh${n}`], skin, [0, -0.24, 0.08], [0.15, 0.22, 0.15]);
			ell(j[`sh${n}`], skin, [0, -0.22, -0.07], [0.15, 0.24, 0.15]);
			part(j[`el${n}`], taper(0.165, 0.12, 0.43), skin);
			ell(j[`el${n}`], skin, [sd * 0.02, -0.12, 0.01], [0.17, 0.2, 0.16]);
			// the fist: a big knuckled block, four knuckles, a thumb across the fingers
			const fist = new T.Group();
			j[`ha${n}`].add(fist);
			part(fist, geo('fistBox', () => new T.RoundedBoxGeometry(1, 1, 1, 5, 0.32)), skin, {pos: [0, -0.13, 0.02], scale: [0.29, 0.27, 0.27]});
			for (let i = 0; i < 4; i++) ell(fist, skin, [(-0.1 + i * 0.066) * sd, -0.25, 0.08], [0.042, 0.05, 0.05]);
			for (let i = 0; i < 4; i++) ell(fist, skinDeep, [(-0.1 + i * 0.066) * sd, -0.2, 0.14], [0.03, 0.04, 0.02], null, {cast: false});
			part(fist, taper(0.055, 0.05, 0.15), skin, {pos: [sd * 0.13, -0.16, 0.13], rot: [0, 0, -sd * 1.35]});
			rig[`fist${n}`] = fist;
		});

		/* shorts and the gold belt */
		ell(j.hips, shorts, [0, -0.04, 0], [0.43, 0.25, 0.31]);
		part(j.hips, geo('belt', () => new T.TorusGeometry(1, 0.06, 10, 48)), gold, {pos: [0, 0.14, 0], rot: [Math.PI / 2, 0, 0], scale: [0.45, 0.335, 0.6]});

		/* legs */
		['L', 'R'].forEach((n) => {
			const sd = n === 'L' ? 1 : -1;
			part(j[`th${n}`], taper(0.275, 0.26, 0.17), shorts, {pos: [0, 0.0, 0]});
			part(j[`th${n}`], taper(0.27, 0.19, 0.52), skin);
			ell(j[`th${n}`], skin, [sd * 0.02, -0.24, 0.07], [0.21, 0.3, 0.19]);
			ell(j[`th${n}`], skin, [-sd * 0.08, -0.28, 0], [0.15, 0.25, 0.16]);
			part(j[`kn${n}`], taper(0.19, 0.14, 0.5), skin);
			ell(j[`kn${n}`], skin, [0, -0.15, -0.07], [0.18, 0.25, 0.17]);
			// the torn wrap: a band with ragged points hanging off it
			part(j[`kn${n}`], geo('wrapBand', () => new T.CylinderGeometry(1, 1.05, 1, 28, 1, true)), wrap, {pos: [0, -0.4, 0], scale: [0.17, 0.12, 0.17]});
			part(j[`kn${n}`], geo('wrapRim', () => new T.TorusGeometry(1, 0.12, 8, 28)), wrap, {pos: [0, -0.34, 0], rot: [Math.PI / 2, 0, 0], scale: [0.175, 0.175, 0.2]});
			for (let i = 0; i < 9; i++) {
				const a = (i / 9) * TAU + 0.3;
				part(j[`kn${n}`], geo('tatter', () => new T.ConeGeometry(0.035, 0.11, 6).rotateX(Math.PI)), wrap, {pos: [Math.sin(a) * 0.17, -0.5, Math.cos(a) * 0.17], rot: [Math.cos(a) * 0.35, 0, -Math.sin(a) * 0.35], scale: [1, 0.7 + (i % 3) * 0.3, 1]});
			}
			// the bare foot and five toes
			ell(j[`ft${n}`], skin, [0, -0.04, 0.08], [0.17, 0.085, 0.27]);
			ell(j[`ft${n}`], skin, [0, 0.0, -0.04], [0.14, 0.1, 0.13]);
			for (let i = 0; i < 5; i++) {
				const x = sd * (-0.1 + i * 0.05);
				ell(j[`ft${n}`], skin, [x, -0.06, 0.33 - Math.abs(i - 1) * 0.015], [0.03 + (i === 0 ? 0.01 : 0), 0.035, 0.045]);
			}
		});

		/* the head: square jaw, heavy brow, a broad nose, angry eyes, clenched teeth, messy black hair */
		const skull = new T.Group();
		skull.position.set(0, 0.2, 0.06);
		j.head.add(skull);
		rig.skull = skull;
		const R = 0.235;
		part(skull, F.head('giant', {jaw: 1.02, square: 1, cheek: 0.06, chin: 0.18, brow: 0.22, back: 0.94, crown: 0.95}), skin, {scale: [0.98 * R, 1.1 * R, 1.0 * R]});
		// the jaw muscles and the chin
		// a square jaw block, cheekbones, a cleft chin
		part(skull, geo('jawBox', () => new T.RoundedBoxGeometry(1, 1, 1, 6, 0.42)), skin, {pos: [0, -0.56 * R, 0.12 * R], scale: [1.55 * R, 0.74 * R, 1.36 * R]});
		// the nose: bridge, a broad tip, flared wings
		ell(skull, skin, [0, -0.08 * R, 0.92 * R], [0.12 * R, 0.25 * R, 0.12 * R], [-0.25, 0, 0]);
		ell(skull, skin, [0, -0.27 * R, 0.99 * R], [0.13 * R, 0.11 * R, 0.11 * R]);
		[-1, 1].forEach((sd) => ell(skull, skin, [sd * 0.12 * R, -0.3 * R, 0.93 * R], [0.08 * R, 0.07 * R, 0.07 * R]));
		// the frown furrow between the brows
		ell(skull, skinDeep, [0, 0.14 * R, 0.96 * R], [0.05 * R, 0.1 * R, 0.04 * R], null, {cast: false});
		// ears
		[-1, 1].forEach((sd) => ell(skull, skin, [sd * 0.95 * R, -0.1 * R, -0.05 * R], [0.1 * R, 0.2 * R, 0.13 * R], [0, sd * 0.3, 0]));
		rig.face = new HB.Face(skull, {
			R, skin: GREEN, lidSheen: '#d4ff9c', irisColor: '#6b7a3a', eyeX: 0.31, eyeY: 0.0, eyeZ: 0.8, eyeR: 0.19,
			browY: 0.17, browW: 0.36, browT: 0.11, browOut: 0.09, browColor: HAIR, mouthY: -0.56, mouthZ: 0.93, lip: '#3f7f2a', lashColor: '#24361a'
		});
		rig.face.mood('angry');
		// hair: a cap and messy locks swept up and back
		const hair = mat.hair(HAIR, {rough: 0.5});
		const cap = part(skull, geo('gCap', () => new T.SphereGeometry(1, 48, 24, 0, TAU, 0, Math.PI * 0.42)), hair, {scale: [1.04 * R, 1.12 * R, 1.06 * R], rot: [-0.15, 0, 0]});
		cap.position.y = 0.04 * R;
		part(skull, geo('gBack', () => new T.SphereGeometry(1, 48, 24, 0, TAU, 0, Math.PI * 0.5)), hair, {scale: [1.03 * R, 1.06 * R, 1.05 * R], rot: [-1.1, 0, 0]});
		const r = F.rnd(21);
		const UP = new T.Vector3(0, 1, 0);
		for (let i = 0; i < 44; i++) {
			const th = 0.1 + r() * 0.95;
			const ph = -1.5 + r() * 3.0 + (i % 2 ? Math.PI : 0) * 0.4;
			const n = new T.Vector3(Math.sin(th) * Math.sin(ph), Math.cos(th), Math.sin(th) * Math.cos(ph));
			const back = new T.Vector3(Math.cos(th) * Math.sin(ph), -Math.sin(th), Math.cos(th) * Math.cos(ph)).negate(); // up the head, toward the back
			const y = back.clone().add(new T.Vector3((r() - 0.5) * 0.6, 0.2, -0.3)).normalize();
			const x = new T.Vector3().crossVectors(y, n).normalize();
			const z = new T.Vector3().crossVectors(x, y).normalize();
			const o = new T.Mesh(SPHERE(), hair);
			o.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z));
			o.position.copy(n).multiplyScalar(1.07 * R).addScaledVector(y, 0.1 * R);
			o.position.y += 0.06 * R;
			o.scale.set(0.16 * R, (0.42 + r() * 0.18) * R, 0.08 * R);
			o.castShadow = true;
			skull.add(o);
		}
		void UP;
		// a few strands falling over the forehead
		for (let i = 0; i < 3; i++) ell(skull, hair, [(-0.25 + i * 0.2) * R, 0.62 * R, 0.82 * R], [0.11 * R, 0.24 * R, 0.07 * R], [0.9, 0, -0.4 + i * 0.3]);

		// the glow on a fist while he winds up a big hit (a warning for the kids)
		const glowTex = F.tex.print('fistGlow', 128, 128, (c, w) => {
			const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
			g.addColorStop(0, 'rgba(255,255,255,1)');
			g.addColorStop(0.3, 'rgba(255,255,255,.6)');
			g.addColorStop(1, 'rgba(255,255,255,0)');
			c.fillStyle = g;
			c.fillRect(0, 0, w, w);
		});
		rig.glows = ['L', 'R'].map((n) => {
			const gm = new T.SpriteMaterial({map: glowTex, color: '#ff6a2a', transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false});
			const g = new T.Sprite(gm);
			g.scale.setScalar(1.1);
			g.position.set(0, -0.15, 0.05);
			g.renderOrder = 8;
			rig[`fist${n}`].add(g);

			return g;
		});

		rig.dim = {H: 2.66, hip: 1.12, thigh: 0.52, shin: 0.5, upper: 0.48, fore: 0.44, R, kid: false};
		rig.root.add(window.Kit3D.blobShadow(1.5, 0.4));

		return rig;
	}

	HB.buildGiant = buildGiant;
})();
