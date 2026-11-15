/* Water Blaster Arena: the 3D splashers and the things they carry, built from soft rounded shapes.
   A splasher stands with its feet at (0, 0, 0) and faces +Z; one world unit = 100 game units.
     WB.Models.splasher(charId, color, weapon) -> rig  (see Fighter for how it is animated)
     WB.Models.blaster(kind, color)            -> Group (points along +Z)
     WB.Models.swimRing(color)                 -> Mesh  (a striped float in the player's colour)
   The four kids keep their silhouettes (pigtails, spiky hair, a cap, curls with arm floaties); Ducky is a duck.
   Faces are the 2D expressions (WB.Art.faceCanvas) painted onto the front of the 3D head, so every expression
   reads instantly. Geometries and materials are shared (Kit3D.geo / Kit3D.mat), so many splashers stay cheap. */
(function () {
	'use strict';
	const WB = (window.WB = window.WB || {});
	const K = window.Kit3D;
	const T = window.THREE;
	const M = K.mat;
	const INK = '#163552';
	const shade = (c, a) => WB.Art.shade(c, a);
	// a mesh whose ink edge keeps the same width however the shape is scaled
	function mk(geo, m, o = {}) {
		if (o.ink && o.scale) {
			const s = typeof o.scale === 'number' ? o.scale : (o.scale[0] + o.scale[1] + o.scale[2]) / 3;
			o = {...o, ink: o.ink / s};
		}

		return K.mesh(geo, m, o);
	}

	/* ---------- batching: many little parts that never move apart become one mesh per material ----------
	   batch(group) merges every mesh under group (relative to group) except under children flagged
	   userData.dynamic, and meshes flagged userData.noBatch. Ink edges batch too (they follow the normals). */
	const _inv = new T.Matrix4();
	const _m = new T.Matrix4();
	function batch(group) {
		group.updateMatrixWorld(true);
		_inv.copy(group.matrixWorld).invert();
		const buckets = new Map();
		const walk = (o) => {
			for (const c of o.children) {
				if (c.userData.dynamic) continue;
				if (c.isMesh && !c.isInstancedMesh && !Array.isArray(c.material) && !c.material.isShaderMaterial && !c.userData.noBatch && c.visible) {
					const m = c.material;
					const key = `${m.uuid}|${c.castShadow}|${c.receiveShadow}|${c.renderOrder}`;
					if (!buckets.has(key)) buckets.set(key, {m, cast: c.castShadow, receive: c.receiveShadow, order: c.renderOrder, list: []});
					buckets.get(key).list.push(c);
				}
				walk(c);
			}
		};
		walk(group);
		const gone = [];
		buckets.forEach((b) => {
			if (b.list.length < 2) return;
			const needUv = !!b.m.map;
			const needCol = !!b.m.vertexColors;
			const geos = [];
			b.list.forEach((mesh) => {
				const src = mesh.geometry;
				if ((needUv && !src.attributes.uv) || (needCol && !src.attributes.color)) return;
				const g = new T.BufferGeometry();
				const ni = src.index ? src.toNonIndexed() : src;
				g.setAttribute('position', ni.attributes.position.clone());
				g.setAttribute('normal', ni.attributes.normal.clone());
				if (needUv) g.setAttribute('uv', ni.attributes.uv.clone());
				if (needCol) g.setAttribute('color', ni.attributes.color.clone());
				if (ni !== src) ni.dispose();
				_m.multiplyMatrices(_inv, mesh.matrixWorld);
				g.applyMatrix4(_m);
				geos.push(g);
				gone.push(mesh);
			});
			if (geos.length < 2) return;
			const merged = T.mergeGeometries(geos, false);
			geos.forEach((g) => g.dispose());
			if (!merged) return;
			const out = new T.Mesh(merged, b.m);
			out.castShadow = b.cast;
			out.receiveShadow = b.receive;
			out.renderOrder = b.order;
			out.userData.batched = true;
			if (b.m.userData && b.m === b.m) out.userData.ink = b.list[0].userData.ink;
			group.add(out);
		});
		gone.forEach((mesh) => {
			mesh.removeFromParent();
			if (!mesh.geometry.userData.shared && !mesh.userData.ink) mesh.geometry.dispose();
		});

		return group;
	}

	// only shapes big enough to matter cast a shadow (each caster costs a draw in the shadow pass)
	const _s = new T.Vector3();
	function bigCasters(root, min = 0.12) {
		root.updateMatrixWorld(true);
		root.traverse((m) => {
			if (!m.isMesh) return;
			if (m.userData.ink) {
				m.castShadow = false;

				return;
			}
			if (!m.castShadow) return;
			if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
			m.getWorldScale(_s);
			m.castShadow = m.geometry.boundingSphere.radius * Math.max(_s.x, _s.y, _s.z) >= min;
		});
	}

	/* ---------- faces ---------- */
	const FACE_TEX = {};
	function faceTex(expr, duck) {
		const key = `${expr}${duck ? 'd' : ''}`;
		if (!FACE_TEX[key]) {
			const t = new T.CanvasTexture(WB.Art.faceCanvas(expr, duck));
			t.colorSpace = T.SRGBColorSpace;
			t.anisotropy = 4;
			t.userData.shared = true;
			FACE_TEX[key] = t;
		}

		return FACE_TEX[key];
	}
	// a curved patch on the front of the head: 2 radians wide and tall, centred where the eyes sit
	const facePatch = (r) => K.geo(`face${r}`, () => new T.SphereGeometry(r, 28, 20, Math.PI / 2 - 1, 2, Math.PI / 2 - 0.94, 2));

	/* ---------- the blasters ---------- */
	function blaster(kind, color) {
		const g = new T.Group();
		const body = M.toy(color, {rough: 0.35, coat: 0.8});
		const dark = M.toy(shade(color, -0.3), {rough: 0.4, coat: 0.6});
		const white = M.toy('#ffffff', {rough: 0.35, coat: 0.7});
		const yellow = M.toy('#ffd23f', {rough: 0.35, coat: 0.7});
		const tank = M.toy('#7fdcff', {rough: 0.1, coat: 1, opacity: 0.82});
		const add = (geo, m, pos, scale, rot, ink = 0) => g.add(mk(geo, m, {pos, scale, rot, ink, inkColor: INK}));
		if (kind === 'rapid') {
			add(K.rbox(0.16, 0.13, 0.34, 0.05), body, [0, 0, 0.02], null, null, 0.01);
			add(K.cylinder(0.075, 0.075, 0.14, 18), tank, [0, 0.11, -0.04], null, [0, 0, Math.PI / 2]);
			[[-0.04, 0.025], [0.04, 0.025], [0, -0.035]].forEach(([x, y]) => add(K.cylinder(0.026, 0.026, 0.2, 10), yellow, [x, y, 0.24], null, [Math.PI / 2, 0, 0]));
			add(K.cylinder(0.075, 0.075, 0.03, 18), dark, [0, 0, 0.17], null, [Math.PI / 2, 0, 0]);
		} else if (kind === 'power') {
			add(K.sphere(24), tank, [0, 0.1, -0.06], [0.15, 0.15, 0.15], null, 0.012);
			add(K.rbox(0.18, 0.15, 0.3, 0.06), body, [0, -0.02, 0.06], null, null, 0.01);
			add(K.cone(0.1, 0.16, 18), yellow, [0, -0.01, 0.28], null, [-Math.PI / 2, 0, 0], 0.008);
			add(K.torus(0.1, 0.022, 18), white, [0, -0.01, 0.2]);
		} else {
			add(K.rbox(0.13, 0.12, 0.36, 0.05), body, [0, 0, 0.02], null, null, 0.01);
			add(K.cylinder(0.06, 0.06, 0.16, 16), tank, [0, 0.1, -0.05], null, [Math.PI / 2, 0, 0], 0.008);
			add(K.cylinder(0.032, 0.04, 0.14, 12), yellow, [0, 0.01, 0.25], null, [Math.PI / 2, 0, 0], 0.008);
			add(K.rbox(0.05, 0.12, 0.06, 0.02), dark, [0, -0.09, -0.04], null, [0.3, 0, 0]);
		}
		g.userData.nozzle = kind === 'power' ? 0.36 : kind === 'rapid' ? 0.34 : 0.32;

		return g;
	}

	/* ---------- the swim ring: a striped torus in the player's colour ---------- */
	function swimRing(color) {
		const geo = K.geo(`swim${color}`, () => {
			const g = new T.TorusGeometry(0.36, 0.13, 14, 40);
			const pos = g.attributes.position;
			const cols = new Float32Array(pos.count * 3);
			const a = new T.Color(color);
			const w = new T.Color('#ffffff');
			for (let i = 0; i < pos.count; i++) {
				const ang = Math.atan2(pos.getY(i), pos.getX(i));
				const c = Math.floor(((ang + Math.PI) / (Math.PI * 2)) * 8) % 2 ? a : w;
				cols.set([c.r, c.g, c.b], i * 3);
			}
			g.setAttribute('color', new T.BufferAttribute(cols, 3));

			return g;
		});
		const m = mk(geo, M.toy('#ffffff', {rough: 0.3, coat: 0.9}), {rot: [Math.PI / 2, 0, 0], ink: 0.014, inkColor: INK});
		m.material = m.material.clone();
		m.material.vertexColors = true;
		m.material.userData.shared = false;

		return m;
	}

	/* ---------- a splasher ---------- */
	function splasher(charId, color, weapon) {
		const ch = WB.Art.CHARDEF[charId];
		const duck = ch.kind === 'duck';
		const skin = M.toy(ch.skin, {rough: 0.55, coat: 0.25, sheen: 0.3});
		const hairCol = ch.hair;
		const hair = M.toy(hairCol, {rough: 0.6, coat: 0.3, sheen: 0.5});
		const white = M.toy('#ffffff', {rough: 0.4, coat: 0.6});
		const team = new T.Group(); // root: placed on the ground, turned to face the aim
		const body = new T.Group(); // bobs, leans and shivers
		team.add(body);
		const rig = {root: team, body, duck, legs: [], arms: [], tier: 0, flat: 0};
		const add = (parent, geo, m, o = {}) => {
			const mesh = mk(geo, m, o);
			parent.add(mesh);

			return mesh;
		};
		// clothes get darker (and shinier) as they get wet: four looks per colour
		const clothCol = duck ? '#ffd23f' : color;
		rig.clothMats = [0, 1, 2, 3].map((t) => M.toy(shade(clothCol, -0.12 * t), {rough: t >= 2 ? 0.22 : 0.45, coat: t >= 2 ? 1 : 0.5}));

		if (duck) {
			/* Ducky: a round rubber duck in a sailor collar */
			rig.torso = add(body, K.sphere(32), rig.clothMats[0], {pos: [0, 0.36, 0], scale: [0.36, 0.3, 0.38], ink: 0.012, inkColor: INK});
			add(body, K.cone(0.12, 0.18, 12), rig.clothMats[0], {pos: [0, 0.42, -0.36], rot: [-1.2, 0, 0]});
			add(body, K.torus(0.2, 0.04, 20), M.toy('#22c55e', {rough: 0.4}), {pos: [0, 0.6, 0.02], rot: [Math.PI / 2 - 0.2, 0, 0]});
			[-1, 1].forEach((s) => {
				const f = new T.Group();
				f.position.set(s * 0.13, 0.08, 0.02);
				add(f, K.sphere(16), M.toy('#ff9a2e', {rough: 0.5}), {pos: [0, -0.04, 0.06], scale: [0.11, 0.05, 0.15]});
				body.add(f);
				rig.legs.push(f);
			});
		} else {
			/* legs, flip-flops and white shorts with a stripe in the player's colour */
			[-1, 1].forEach((s) => {
				const leg = new T.Group();
				leg.position.set(s * 0.1, 0.3, 0);
				add(leg, K.capsule(0.055, 0.16, 10), skin, {pos: [0, -0.13, 0], ink: 0.008, inkColor: INK});
				add(leg, K.sphere(16), M.toy(color, {rough: 0.5}), {pos: [0, -0.27, 0.03], scale: [0.08, 0.035, 0.12]});
				body.add(leg);
				rig.legs.push(leg);
			});
			add(body, K.cylinder(0.19, 0.2, 0.13, 24), white, {pos: [0, 0.31, 0], ink: 0.008, inkColor: INK});
			add(body, K.cylinder(0.197, 0.197, 0.03, 24), M.toy(color), {pos: [0, 0.34, 0]});
			/* the swimsuit */
			rig.torso = add(body, K.sphere(32), rig.clothMats[0], {pos: [0, 0.47, 0], scale: [0.22, 0.2, 0.19], ink: 0.01, inkColor: INK});
			add(body, K.torus(0.17, 0.02, 20, Math.PI), white, {pos: [0, 0.47, 0.02], rot: [0, 0, Math.PI], scale: [1.18, 0.6, 1.1]});
			add(body, K.cylinder(0.07, 0.08, 0.08, 14), skin, {pos: [0, 0.62, 0]});
		}

		/* arms reaching forward to the blaster's grip */
		const grip = new T.Vector3(0, 0.5, 0.3);
		[-1, 1].forEach((s) => {
			const arm = new T.Group();
			const sh = new T.Vector3(s * (duck ? 0.3 : 0.2), duck ? 0.42 : 0.56, 0.02);
			arm.position.copy(sh);
			const to = grip.clone().add(new T.Vector3(s * 0.06, -0.03, -0.02)).sub(sh);
			arm.quaternion.setFromUnitVectors(new T.Vector3(0, -1, 0), to.clone().normalize());
			const len = to.length();
			if (duck) add(arm, K.sphere(14), rig.clothMats[0], {pos: [0, -len / 2, 0], scale: [0.07, len / 2 + 0.04, 0.1]});
			else add(arm, K.capsule(0.045, Math.max(0.02, len - 0.09), 10), skin, {pos: [0, -len / 2 + 0.02, 0], ink: 0.007, inkColor: INK});
			// a hand round the grip
			add(arm, K.sphere(14), duck ? rig.clothMats[0] : skin, {pos: [0, -len, 0], scale: 0.055});
			if (ch.kind === 'curly') add(arm, K.torus(0.06, 0.035, 16), M.toy('#ffe14d', {rough: 0.25, coat: 1}), {pos: [0, -0.06, 0], rot: [Math.PI / 2, 0, 0], ink: 0.008, inkColor: INK});
			body.add(arm);
			rig.arms.push(arm);
		});

		/* the blaster */
		rig.gunHolder = new T.Group();
		rig.gunHolder.position.copy(grip).add(new T.Vector3(0, 0.03, 0));
		body.add(rig.gunHolder);
		rig.guns = {};
		['standard', 'rapid', 'power'].forEach((k) => {
			const gk = blaster(k, color);
			gk.visible = k === weapon;
			rig.gunHolder.add(gk);
			rig.guns[k] = gk;
		});

		/* the head */
		const head = (rig.head = new T.Group());
		head.position.set(0, duck ? 0.86 : 0.93, 0);
		body.add(head);
		const R = duck ? 0.3 : 0.32;
		add(head, K.sphere(36), duck ? rig.clothMats[0] : skin, {scale: R, ink: 0.014, inkColor: INK});
		rig.faceMat = new T.MeshStandardMaterial({map: faceTex('normal', duck), transparent: true, depthWrite: false, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2});
		rig.face = add(head, facePatch(R + 0.004), rig.faceMat, {cast: false});
		rig.face.renderOrder = 2;
		rig.expr = 'normal';
		const hairG = (rig.hair = new T.Group());
		head.add(hairG);
		const hadd = (geo, m, o) => add(hairG, geo, m, o);
		if (duck) {
			// a little sailor hat and a tuft
			hadd(K.cylinder(0.2, 0.2, 0.04, 24), white, {pos: [0, 0.25, -0.03], rot: [-0.25, 0, 0.1], ink: 0.008, inkColor: INK});
			hadd(K.cylinder(0.12, 0.15, 0.1, 20), M.toy('#22c55e', {rough: 0.45}), {pos: [0, 0.31, -0.04], rot: [-0.25, 0, 0.1], ink: 0.008, inkColor: INK});
			hadd(K.cone(0.05, 0.16, 10), rig.clothMats[0], {pos: [0.06, 0.32, 0.08], rot: [0.5, 0, -0.5]});
		} else {
			// the back of the hair: a sphere set back from the face, so the face stays clear
			hadd(K.sphere(32), hair, {pos: [0, 0.05, -0.05], scale: [R * 1.06, R * 1.02, R * 1.02], ink: 0.012, inkColor: INK});
			// a fringe over the forehead
			[-0.13, 0, 0.13].forEach((x, i) => hadd(K.sphere(16), hair, {pos: [x, 0.2 - Math.abs(x) * 0.3, 0.2], scale: [0.11, 0.07, 0.08], rot: [0.6, 0, i - 1]}));
			if (ch.kind === 'pigtails') {
				[-1, 1].forEach((s) => {
					hadd(K.sphere(20), hair, {pos: [s * 0.38, -0.02, -0.06], scale: [0.11, 0.15, 0.11], rot: [0, 0, s * 0.4], ink: 0.01, inkColor: INK});
					hadd(K.torus(0.05, 0.02, 14), M.toy(color), {pos: [s * 0.31, 0.06, -0.06], rot: [0, Math.PI / 2, s * 0.4]});
				});
			} else if (ch.kind === 'spiky') {
				for (let i = 0; i < 9; i++) {
					const a = -1.2 + (i / 8) * 2.4;
					const up = new T.Vector3(Math.sin(a) * 0.8, 0.9, -0.35 - Math.abs(Math.sin(a)) * 0.2).normalize();
					const m = hadd(K.cone(0.075, 0.2, 10), hair, {ink: 0.008, inkColor: INK});
					m.position.copy(up).multiplyScalar(R * 0.98).add(new T.Vector3(0, 0.03, -0.04));
					m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), up);
				}
			} else if (ch.kind === 'cap') {
				hadd(K.sphere(32), M.toy(color, {rough: 0.45}), {pos: [0, 0.07, -0.01], scale: [R * 1.08, R * 0.82, R * 1.08], ink: 0.012, inkColor: INK});
				hadd(K.cylinder(0.2, 0.2, 0.03, 24), M.toy(shade(color, -0.2), {rough: 0.45}), {pos: [0, 0.14, 0.28], scale: [1, 1, 0.75], rot: [0.12, 0, 0], ink: 0.008, inkColor: INK});
				hadd(K.sphere(10), white, {pos: [0, 0.34, -0.01], scale: 0.035});
			} else if (ch.kind === 'curly') {
				for (let i = 0; i < 12; i++) {
					const a = (i / 12) * Math.PI * 2;
					hadd(K.sphere(14), hair, {pos: [Math.cos(a) * 0.27, 0.18 + Math.sin(a * 2) * 0.03, Math.sin(a) * 0.24 - 0.05], scale: 0.1, ink: 0.007, inkColor: INK});
				}
				hadd(K.sphere(18), hair, {pos: [0, 0.3, -0.04], scale: [0.18, 0.1, 0.18]});
			}
			if (ch.kind !== 'pigtails' && ch.kind !== 'curly') [-1, 1].forEach((s) => add(head, K.sphere(12), skin, {pos: [s * R, -0.01, -0.02], scale: [0.04, 0.07, 0.06]}));
		}
		rig.hairBase = hairG.position.y;

		team.traverse((m) => m.isMesh && !m.userData.ink && (m.castShadow = true));
		bigCasters(team, 0.1);
		// batch what never moves apart: each leg, arm, blaster, the hair, the head, and the body itself
		rig.torso.userData.noBatch = true; // its material changes as it gets wet
		[...rig.legs, ...rig.arms, rig.gunHolder, head, hairG].forEach((g) => (g.userData.dynamic = true));
		rig.legs.forEach(batch);
		rig.arms.forEach(batch);
		Object.values(rig.guns).forEach((gk) => batch(gk));
		batch(hairG);
		batch(head);
		batch(body);

		return rig;
	}

	// change the face (cheap: just swaps the painted texture)
	function setExpr(rig, expr) {
		if (rig.expr === expr) return;
		rig.expr = expr;
		rig.faceMat.map = faceTex(expr, rig.duck);
	}

	// show how wet a splasher is: darker shiny clothes, flatter hair
	function setTier(rig, tier) {
		if (rig.tier === tier) return;
		rig.tier = tier;
		rig.torso.material = rig.clothMats[tier];
		rig.flat = [0, 0.15, 0.6, 1][tier];
		rig.hair.scale.set(1 + rig.flat * 0.04, 1 - rig.flat * 0.22, 1 + rig.flat * 0.03);
		rig.hair.position.y = rig.hairBase - rig.flat * 0.03;
	}

	WB.Models = {splasher, blaster, swimRing, setExpr, setTier, faceTex, batch, bigCasters};
})();
