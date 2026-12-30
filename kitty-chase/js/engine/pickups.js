/* Kitty Chase — collectibles: coins (one InstancedMesh, matrices written straight into the buffer), the six power-ups (magnet, super
   sneakers, shield, balloon bunch, x2 medal, rocket skates), each with a light beam so it is easy to spot, and the surprises (gift, name
   letter, fish treat, sticker card, gems). The models are in assets3d/street.js (tools/blender/kit/street.py), centred on their middle. */
(function () {
	'use strict';
	var KC = window.KC, THREE = window.THREE, L = KC.Look;
	var P = KC.Pickups = {onCoin: null, onPower: null, onItem: null};
	var CAP = 160, NEAR = 44, SKY = 90, st = {coins: null, far: null, beam: null, sky: [], scene: null, word: '', shim: 0, frame: 0};
	var MODEL = {superJump: 'superjump'};   // where the model's name differs from the pick-up's id
	var m4 = new THREE.Matrix4(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3(), eu = new THREE.Euler(), qu = new THREE.Quaternion();

	// a model out of the town's batches as a mesh of its own: the coin has a metal of its own, and there are too many to move row by row
	function solo(name, lod) {
		var g, b, id, r, src, geo = new THREE.BufferGeometry(), k, a, i, c, col, idx;
		for (g in KC.Town.batches) { b = KC.Town.batches[g]; id = b.userData.ids[name]; if (id && id[lod] >= 0) break; }
		r = b.getGeometryRangeAt(id[lod]); src = b.geometry;
		for (k in {position: 1, normal: 1}) { a = src.attributes[k]; geo.setAttribute(k, new THREE.BufferAttribute(a.array.slice(r.vertexStart * a.itemSize, (r.vertexStart + r.vertexCount) * a.itemSize), a.itemSize, a.normalized)); }
		c = src.attributes.aCol; col = new Float32Array(r.vertexCount * 3);
		// its baked shade, and a rim and paw that glow a little so the bloom catches them
		for (i = 0; i < r.vertexCount; i++) col.fill((0.35 + 0.65 * c.getW(r.vertexStart + i)) * (Math.abs(geo.attributes.position.getZ(i)) > 0.04 ? 1.7 : 1), i * 3, i * 3 + 3);
		geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
		idx = new Uint16Array(r.indexCount);
		for (i = 0; i < r.indexCount; i++) idx[i] = src.index.array[r.indexStart + i] - r.vertexStart;
		geo.setIndex(new THREE.BufferAttribute(idx, 1));
		return geo;
	}
	// everything else is a row of the town's batches, made the first time it is seen and hidden while it is not
	var rows = {};
	function show(key, name, tint) {
		var r = rows[key];
		if (!r) r = rows[key] = {id: KC.Town.add(name, m4, tint), on: true, seen: 0};
		KC.Town.move(r.id, m4);
		if (!r.on) { r.on = true; KC.Town.show(r.id, true); }
		r.seen = st.frame;
	}
	function hideUnseen() { for (var k in rows) if (rows[k].on && rows[k].seen !== st.frame) { rows[k].on = false; KC.Town.show(rows[k].id, false); } }
	function pose(x, y, z, ry, rz, s) { m4.compose(v3.set(x, y, z), qu.setFromEuler(eu.set(0, ry, rz)), s3.setScalar(s)); }
	P.GEMS = [0xff3b5c, 0x3f8cff, 0x2fd17a];   // ruby, sapphire, emerald
	var SHIM = {gift: 0xff8fb0, fish: 0x9fdcff, sticker: 0xffe27a, letter: 0x7fe0d6};
	// the letters of the hero's name: each has a model of its own (A to Z) that sits on the tile
	P.setWord = function (word) { st.word = word; };
	P.COLORS = {magnet: 0xff5a4d, superJump: 0x3fbf5a, shield: 0x58b7e8, flight: 0xffc531, x2: 0xa67fd0, boost: 0xff8a2a};

	P.init = function (scene, mats, quality) {
		var i;
		st.scene = scene;
		st.coins = new THREE.InstancedMesh(solo('coin', 0), mats.coin, CAP); st.coins.count = 0; st.coins.frustumCulled = false; st.coins.name = 'coins'; scene.add(st.coins);
		st.far = new THREE.InstancedMesh(solo('coin', 2), mats.coin, CAP); st.far.count = 0; st.far.frustumCulled = false; st.far.name = 'coinsFar'; scene.add(st.far);
		var g = new THREE.CylinderGeometry(0.55, 0.75, 5, 12, 1, true); g.translate(0, 2.5, 0);
		st.beam = new THREE.Mesh(g, new THREE.ShaderMaterial({transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, uniforms: {uCol: {value: new THREE.Color(0xffffff)}, uTime: L.uTime},
			vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
			fragmentShader: 'uniform vec3 uCol; uniform float uTime; varying vec2 vUv;\nvoid main() { float a = (1.0 - vUv.y); a = a * a * (0.32 + 0.1 * sin(uTime * 5.0 + vUv.y * 9.0)); gl_FragColor = vec4(uCol * a, a); }'}));
		st.beam.visible = false; scene.add(st.beam);
		for (i = 0; i < SKY; i++) st.sky.push({x: 0, y: 0, z: 0, alive: false, pull: 0});
	};
	P.reset = function () { for (var i = 0; i < SKY; i++) st.sky[i].alive = false; st.coins.count = st.far.count = 0; st.frame++; hideUnseen(); };
	// a weaving trail of coins up in the sky for the balloon ride, from z0 to z1 (z1 < z0)
	P.skyTrail = function (z0, z1, lane) {
		var i, n = Math.min(SKY, Math.floor((z0 - z1) / 2.2)), z, c, T = KC.Track;
		for (i = 0; i < SKY; i++) st.sky[i].alive = false;
		for (i = 0; i < n; i++) { z = z0 - i * 2.2; c = st.sky[i]; c.x = Math.sin(i * 0.21 + lane) * 2.4; c.y = KC.World.skyY(z) + 0.85; c.z = z; c.alive = true; c.pull = 0; }
	};
	function take(c, s, cy, magnet, dt) {
		var dz = c.z - s.z, dx, dy, k;
		if (dz > 8 || dz < -8) return false;
		dx = c.x - s.x; dy = c.y - cy;
		if (c.pull > 0 || (magnet && dx * dx + dy * dy + dz * dz < 52)) { c.pull += dt; k = Math.min(1, dt * (7 + c.pull * 40)); c.x -= dx * k; c.y -= dy * k; c.z -= dz * k; dx = c.x - s.x; dy = c.y - cy; dz = c.z - s.z; }
		return dz < 0.72 && dz > -0.72 && dx < 0.8 && dx > -0.8 && dy > -0.95 && dy < 0.95;
	}
	// one sim step: magnet pull and pick-ups. s = Sim state.
	P.step = function (run, s, magnet, flying, dt) {
		var cy = s.y + 0.7, i, j, ch, cs, c, p;
		for (i = 0; i < run.chunks.length; i++) {
			ch = run.chunks[i];
			if (s.z > ch.z0 + 9 || s.z < ch.z1 - 9) continue;
			cs = ch.coins;
			for (j = 0; j < cs.length; j++) { c = cs[j]; if (c.alive && take(c, s, cy, magnet, dt)) { c.alive = false; P.onCoin(c); } }
			p = ch.power;
			if (p && p.alive && !flying && Math.abs(p.z - s.z) < 0.85 && Math.abs(p.x - s.x) < 0.9 && Math.abs(p.y - cy) < 1.4) { p.alive = false; P.onPower(p); }
			cs = ch.items;
			for (j = 0; j < cs.length; j++) { p = cs[j]; if (p.alive && !flying && Math.abs(p.z - s.z) < 0.9 && Math.abs(p.x - s.x) < 0.9 && Math.abs(p.y - cy) < 1.5) { p.alive = false; P.onItem(p); } }
		}
		for (j = 0; j < SKY; j++) { c = st.sky[j]; if (c.alive && take(c, s, cy, true, dt)) { c.alive = false; P.onCoin(c); } }
	};
	function put(arr, n, c, t) {
		var a = t * 3.4 + c.z * 0.45, cs = Math.cos(a), sn = Math.sin(a), o = n * 16;
		arr[o] = cs; arr[o + 1] = 0; arr[o + 2] = -sn; arr[o + 3] = 0; arr[o + 4] = 0; arr[o + 5] = 1; arr[o + 6] = 0; arr[o + 7] = 0; arr[o + 8] = sn; arr[o + 9] = 0; arr[o + 10] = cs; arr[o + 11] = 0;
		arr[o + 12] = c.x; arr[o + 13] = c.y + Math.sin(t * 2.2 + c.z * 0.3) * 0.06; arr[o + 14] = c.z; arr[o + 15] = 1;
	}
	P.render = function (t, run, pz) {
		var arr = st.coins.instanceMatrix.array, far = st.far.instanceMatrix.array, n = 0, nf = 0, zn = pz - NEAR, i, j, cs, c, p, near = KC.Game.debug.phase === 'over' ? pz - 9 : pz + 10, seen = false, ng = 0, shim = false, gift;
		st.frame++;   // (once the run is over nothing floats between the camera and the hug)
		if (t - st.shim > 0.14) { st.shim = t; shim = true; }
		if (run) for (i = 0; i < run.chunks.length; i++) {
			cs = run.chunks[i].coins;
			for (j = 0; j < cs.length; j++) { c = cs[j]; if (!c.alive || c.z > near || c.z < pz - 150) continue; if (c.z > zn) { if (n < CAP) put(arr, n++, c, t); } else if (nf < CAP) put(far, nf++, c, t); }
			p = run.chunks[i].power;
			if (p && p.alive && p.z < near && p.z > pz - 150) {
				pose(p.x, p.y + Math.sin(t * 2.4) * 0.12, p.z, t * 1.8, 0, 1.25); show(p.id, MODEL[p.id] || p.id);
				if (!seen) { seen = true; st.beam.position.set(p.x, 0.02, p.z); st.beam.material.uniforms.uCol.value.set(P.COLORS[p.id]); }
			}
			cs = run.chunks[i].items;
			for (j = 0; j < cs.length; j++) {
				p = cs[j];
				if (!p.alive || p.z > near || p.z < pz - 150) continue;
				if (p.kind === 'gem') {
					if (ng >= 6) continue;
					pose(p.x, p.y + Math.sin(t * 1.32 + p.z * 0.3) * 0.06, p.z, t * 2.04 + p.z * 0.45, 0, 1); show('gem' + p.id + '_' + ng++, 'gem', P.GEMS[p.id]);
					if (shim && p.z > pz - 50) KC.FX.sparkle(p.x, p.y - 0.5, p.z, [P.GEMS[p.id], 0xffffff, 0xfff3b0][(t * 7 | 0) % 3]);   // prismatic twinkle
				} else {
					if (rows[p.kind] && rows[p.kind].seen === st.frame) continue;
					gift = p.kind === 'gift';
					pose(p.x, p.y + Math.sin(t * 2.6 + p.z) * 0.12, p.z, gift ? Math.sin(t * 2.2) * 0.5 : t * 1.7, gift ? Math.sin(t * 6.5) * 0.07 : 0, gift ? 1.15 + Math.sin(t * 5.2) * 0.05 : 1.1);
					show(p.kind, p.kind);
					if (p.kind === 'letter') show('glyph_' + st.word.charAt(p.id).toLowerCase(), 'glyph_' + st.word.charAt(p.id).toLowerCase());
					if (shim && p.z > pz - 50) KC.FX.sparkle(p.x, p.y - 0.5, p.z, SHIM[p.kind]);
				}
			}
		}
		for (j = 0; j < SKY; j++) { c = st.sky[j]; if (!c.alive || c.z > near || c.z < pz - 150) continue; if (c.z > zn) { if (n < CAP) put(arr, n++, c, t); } else if (nf < CAP) put(far, nf++, c, t); }
		st.beam.visible = seen;
		st.coins.count = n; st.coins.instanceMatrix.needsUpdate = true; st.far.count = nf; st.far.instanceMatrix.needsUpdate = true;
		hideUnseen();
	};
	P.dispose = function () {
		for (var k in rows) KC.Town.remove(rows[k].id);
		rows = {};
		if (st.coins) { st.coins.geometry.dispose(); st.coins.dispose(); st.far.geometry.dispose(); st.far.dispose(); st.beam.geometry.dispose(); st.beam.material.dispose(); st.coins = null; }
		st.sky = [];
	};
})();
