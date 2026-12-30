/* Kitty Chase — collectibles: coins (one InstancedMesh, matrices written straight into the buffer) and the six power-up
   pickups (magnet, super sneakers, shield bubble, balloon bunch, x2 medal, rocket skates), each with a light beam so it is easy to spot. */
(function () {
	'use strict';
	var KC = window.KC, THREE = window.THREE, L = KC.Look;
	var P = KC.Pickups = {onCoin: null, onPower: null, onItem: null};
	var tc = new THREE.Color(), CAP = 160, NEAR = 44, SKY = 90, st = {coins: null, far: null, power: {}, beam: null, sky: [], scene: null, hi: true, item: {}, gems: null, glyph: null, shim: 0};

	function coinGeo(hi) {
		var b = new L.Builder(), s, i, seg = hi ? 16 : 10;
		b.push(0, 0, 0, 0, 1, 1, 1, Math.PI / 2);
		b.lathe([[0, -0.05], [0.3, -0.05], [0.345, -0.022], [0.345, 0.022], [0.3, 0.05], [0, 0.05]], seg, 0, 0, 0, 0xffffff);
		b.color(0xffffff, 2.1).lathe([[0.3, -0.066], [0.345, -0.03], [0.345, 0.03], [0.3, 0.066], [0.26, 0.05]], seg, 0, 0, 0, null);   // raised rim, glowing a little so the bloom catches it
		b.pop();
		if (hi) for (s = -1; s <= 1; s += 2) {   // a paw print on both faces
			b.push(0, 0, s * 0.05, s < 0 ? Math.PI : 0, 1, 1, 1, Math.PI / 2);
			b.cyl(0.1, 0.12, 0.022, 0, 0, 0.05, 0xffffff, {seg: 8}); for (i = 0; i < 3; i++) b.cyl(0.045, 0.055, 0.022, (i - 1) * 0.11, 0, -0.09 - (i === 1 ? 0.04 : 0), null, {seg: 6});
			b.pop();
		}
		return b.build().scale(0.85, 0.85, 0.85);
	}
	// the same coin from further than NEAR metres: a plain disc
	function coinFar() { var b = new L.Builder(); b.push(0, 0, 0, 0, 1, 1, 1, Math.PI / 2); b.cyl(0.293, 0.293, 0.1, 0, -0.05, 0, 0xffffff, {seg: 10, cap: 2}); b.pop(); return b.build(); }
	var PGEO = {
		magnet: function (b) {
			var i, a0, R = 0.28, n = 7, s;
			for (i = 0; i < n; i++) { a0 = i / n * Math.PI; b.cyl(0.115, 0.115, 2 * R * Math.sin(Math.PI / n / 2) + 0.03, Math.cos(a0) * R, 0.05 + Math.sin(a0) * R, 0, 0xe5483f, {rz: a0 + Math.PI / n / 2, seg: 8, cap: 0}); }
			for (s = -1; s <= 1; s += 2) { b.cyl(0.115, 0.115, 0.3, s * R, -0.25, 0, 0xe5483f, {seg: 8, cap: 0}); b.cyl(0.12, 0.12, 0.16, s * R, -0.4, 0, 0xeef2f5, {seg: 8, cap: 2}); }
		},
		superJump: function (b) {
			var i, s;
			b.box(0.36, 0.1, 0.82, 0, -0.2, 0, 0xfffaf0, {r: 0.045}); b.box(0.34, 0.24, 0.5, 0, -0.12, -0.14, 0x3fbf5a, {r: 0.09}); b.sphere(0.2, 0, -0.02, 0.2, 0x3fbf5a, {seg: 8, rings: 5, sy: 0.75, sz: 1.2});
			b.box(0.3, 0.26, 0.28, 0, 0.1, -0.24, 0x3fbf5a, {r: 0.08}); b.box(0.33, 0.08, 0.31, 0, 0.34, -0.24, 0xfffaf0, {r: 0.03}); b.sphere(0.12, 0, 0.02, 0.33, 0xfffaf0, {seg: 7, rings: 4, sy: 0.6});
			for (i = 0; i < 3; i++) b.box(0.24, 0.025, 0.035, 0, 0.14 - i * 0.045, 0.02 + i * 0.07, 0xfffaf0, {r: 0});
			for (i = 0; i < 3; i++) b.cyl(0.17 - i * 0.02, 0.17 - i * 0.02, 0.035, 0, -0.3 - i * 0.085, 0, 0xffc531, {seg: 10, cap: 2});
			for (s = -1; s <= 1; s += 2) { b.color(0xffffff); b.tri2(b.vert(s * 0.18, 0.18, -0.3, s, 0, 0), b.vert(s * 0.2, 0.42, -0.62, s, 0, 0), b.vert(s * 0.19, 0.06, -0.52, s, 0, 0)); }
		},
		shield: function (b) {
			var s, i, a, c, p, q;
			b.sphere(0.42, 0, 0, 0, 0x58b7e8, {seg: 14, rings: 9}); b.cyl(0.46, 0.46, 0.07, 0, -0.035, 0, 0xfffaf0, {seg: 16, cap: 0});
			for (s = -1; s <= 1; s += 2) { b.color(0xffc531); c = b.vert(0, 0, s * 0.43, 0, 0, s); for (i = 0; i < 10; i++) { a = i / 10 * Math.PI * 2 + Math.PI / 2; p = b.vert(Math.cos(a) * (i % 2 ? 0.1 : 0.24), Math.sin(a) * (i % 2 ? 0.1 : 0.24), s * 0.425, 0, 0, s); if (i) b.triA(c, q, p); q = p; }
				b.triA(c, q, c + 1); }
		},
		flight: function (b) {
			var cs = [[-0.22, 0.2, 0, 0xff5a4d], [0.22, 0.24, 0.06, 0xffc531], [0, 0.5, -0.05, 0x58b7e8]], i, c;
			for (i = 0; i < 3; i++) { c = cs[i]; b.sphere(0.25, c[0], c[1], c[2], c[3], {seg: 10, rings: 7, sy: 1.15}); b.cyl(0.05, 0, 0.07, c[0], c[1] - 0.33, c[2], c[3], {seg: 5});
				b.push(c[0], c[1] - 0.3, c[2], 0, 1, 1, 1, 0, Math.atan2(c[0], 0.25 + c[1])); b.box(0.014, 0.35 + c[1], 0.014, 0, -(0.35 + c[1]), 0, 0xfffaf0, {r: 0}); b.pop(); }
		},
		x2: function (b) {
			b.cyl(0.44, 0.44, 0.1, 0, 0, -0.05, 0xffc531, {rx: Math.PI / 2, seg: 18, cap: 0});
			b.push(0, 0, 0.051); b.disc(0.44, L.uv('x2'), 0xffffff, 18); b.pop(); b.push(0, 0, -0.051, Math.PI); b.disc(0.44, L.uv('x2'), 0xffffff, 18); b.pop();
		},
		boost: function (b) {
			var i;
			b.box(0.3, 0.3, 0.52, 0, -0.08, 0, 0xff5a4d, {r: 0.1}); b.box(0.28, 0.3, 0.28, 0, 0.2, -0.12, 0xff5a4d, {r: 0.08}); b.box(0.31, 0.08, 0.31, 0, 0.47, -0.12, 0xfffaf0, {r: 0.03});
			b.box(0.32, 0.06, 0.76, 0, -0.14, 0, 0x2c3540, {r: 0.02});
			for (i = 0; i < 4; i++) b.cyl(0.1, 0.1, 0.09, (i % 2 ? 0.07 : -0.16), -0.25, (i < 2 ? 0.24 : -0.24), 0xffc531, {rz: -Math.PI / 2, seg: 10, cap: 2});
			b.cyl(0.085, 0.085, 0.46, 0.25, 0.05, -0.2, 0xeef2f5, {rx: Math.PI / 2, seg: 8, cap: 0}); b.cyl(0, 0.085, 0.16, 0.25, 0.05, 0.26, 0xff5a4d, {rx: Math.PI / 2, seg: 8, cap: 0});
			b.cyl(0, 0.075, 0.3, 0.25, 0.05, -0.2, 0xffb020, {rx: -Math.PI / 2, seg: 8, cap: 0});
		}
	};
	/* the surprises: gift box, name letter, fish treat, sticker card (one mesh each: only one is ever near) and gems (instanced, tinted per gem) */
	var IGEO = {
		gift: function (b) {
			var s;
			b.box(0.64, 0.5, 0.64, 0, -0.3, 0, 0xff5a8a, {r: 0.07}); b.box(0.7, 0.16, 0.7, 0, 0.2, 0, 0xff7fa6, {r: 0.05});
			b.color(0xffe27a, 1.7).box(0.16, 0.68, 0.66, 0, -0.31, 0, null, {r: 0.02}); b.box(0.66, 0.68, 0.16, 0, -0.31, 0, null, {r: 0.02});
			for (s = -1; s <= 1; s += 2) b.sphere(0.17, s * 0.17, 0.44, 0, null, {seg: 8, rings: 5, sy: 0.6, sz: 0.55});
			b.sphere(0.08, 0, 0.42, 0, null, {seg: 6, rings: 4});
		},
		fish: function (b) {
			var s;
			b.sphere(0.3, 0, 0, 0, 0x7fd0f2, {seg: 10, rings: 6, sx: 1.6, sz: 0.5}); b.sphere(0.2, 0.05, -0.06, 0, 0xeaf7ff, {seg: 8, rings: 5, sx: 1.7, sz: 0.52});
			for (s = -1; s <= 1; s += 2) { b.color(0x3f9ee0, 1.4); b.tri2(b.vert(-0.44, 0, 0, 0, 0, s), b.vert(-0.78, 0.26, 0, 0, 0, s), b.vert(-0.78, -0.26, 0, 0, 0, s)); b.sphere(0.05, 0.3, 0.06, s * 0.13, 0x16324a, {seg: 5, rings: 3}); }
			b.color(0x3f9ee0, 1.4); b.tri2(b.vert(-0.1, 0.27, 0, 0, 0, 1), b.vert(0.16, 0.27, 0, 0, 0, 1), b.vert(-0.06, 0.48, 0, 0, 0, 1));
		},
		sticker: function (b) {
			b.box(0.66, 0.78, 0.05, 0, -0.39, 0, 0xfff8ea, {r: 0.022});
			b.color(0xffffff, 1.35); b.plane(0, 0, 0.027, 0.31, 0, 0, 0, 0.37, 0, L.uv('card')); b.plane(0, 0, -0.027, -0.31, 0, 0, 0, 0.37, 0, L.uv('card'));
		},
		letter: function (b) { b.box(0.8, 0.8, 0.16, 0, -0.4, 0, 0x1aa39a, {r: 0.07}); b.color(0xfff3b0, 1.8).box(0.88, 0.88, 0.08, 0, -0.44, 0, null, {r: 0.04}); },
		gem: function (b) { b.aux1(1); b.color(0xffffff, 1.55).lathe([[0, -0.4], [0.3, 0.06], [0.19, 0.27], [0, 0.27]], 6, 0, 0, 0, null); b.aux1(0); }
	};
	P.GEMS = [0xff3b5c, 0x3f8cff, 0x2fd17a];   // ruby, sapphire, emerald
	var SHIM = {gift: 0xff8fb0, fish: 0x9fdcff, sticker: 0xffe27a, letter: 0x7fe0d6};
	// the letters of the hero's name, drawn once per run into a strip of eight cells
	P.setWord = function (word) {
		var cv = st.glyph.map.image, c = cv.getContext('2d'), i;
		c.clearRect(0, 0, 512, 64); c.font = '900 54px Fredoka, "Arial Rounded MT Bold", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
		for (i = 0; i < word.length && i < 8; i++) { c.fillStyle = 'rgba(0,60,60,0.5)'; c.fillText(word.charAt(i), i * 64 + 33, 36); c.fillStyle = '#fffbe8'; c.fillText(word.charAt(i), i * 64 + 32, 34); }
		st.glyph.map.needsUpdate = true;
	};
	P.COLORS = {magnet: 0xff5a4d, superJump: 0x3fbf5a, shield: 0x58b7e8, flight: 0xffc531, x2: 0xa67fd0, boost: 0xff8a2a};

	P.init = function (scene, mats, quality) {
		var id, b, m, i;
		st.scene = scene; st.hi = quality === 'high';
		st.coins = new THREE.InstancedMesh(coinGeo(st.hi), mats.coin, CAP); st.coins.count = 0; st.coins.frustumCulled = false; st.coins.name = 'coins'; scene.add(st.coins);
		st.far = new THREE.InstancedMesh(coinFar(), mats.coin, CAP); st.far.count = 0; st.far.frustumCulled = false; st.far.name = 'coinsFar'; scene.add(st.far);
		for (id in PGEO) { b = new L.Builder(); PGEO[id](b); m = new THREE.Mesh(b.build('aTint'), mats.paint); m.scale.setScalar(1.25); m.visible = false; m.castShadow = true; scene.add(m); st.power[id] = m; }
		var g = new THREE.CylinderGeometry(0.55, 0.75, 5, 12, 1, true); g.translate(0, 2.5, 0);
		st.beam = new THREE.Mesh(g, new THREE.ShaderMaterial({transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, uniforms: {uCol: {value: new THREE.Color(0xffffff)}, uTime: L.uTime},
			vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
			fragmentShader: 'uniform vec3 uCol; uniform float uTime; varying vec2 vUv;\nvoid main() { float a = (1.0 - vUv.y); a = a * a * (0.32 + 0.1 * sin(uTime * 5.0 + vUv.y * 9.0)); gl_FragColor = vec4(uCol * a, a); }'}));
		st.beam.visible = false; scene.add(st.beam);
		for (i = 0; i < SKY; i++) st.sky.push({x: 0, y: 0, z: 0, alive: false, pull: 0});
		for (id in IGEO) {
			b = new L.Builder(); IGEO[id](b);
			if (id === 'gem') { m = st.gems = new THREE.InstancedMesh(b.build('aTint'), mats.paint, 6); m.geometry.setAttribute('iTint', new THREE.InstancedBufferAttribute(new Float32Array(18).fill(1), 3)); m.count = 0; m.frustumCulled = false; m.name = 'gems'; }
			else { m = st.item[id] = new THREE.Mesh(b.build('aTint'), mats.paint); m.visible = false; m.castShadow = true; m.name = id; }
			scene.add(m);
		}
		// the letter on the token: its own little glowing texture, shown on both faces
		var cv = document.createElement('canvas'), tx, pg = new THREE.PlaneGeometry(0.62, 0.62), f;
		cv.width = 512; cv.height = 64; tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.repeat.set(1 / 8, 1);
		st.glyph = new THREE.MeshStandardMaterial({map: tx, emissive: 0xffffff, emissiveMap: tx, emissiveIntensity: 1.5, roughness: 0.5, transparent: true, depthWrite: false});
		for (i = 0; i < 2; i++) { f = new THREE.Mesh(pg, st.glyph); f.position.z = i ? -0.085 : 0.085; f.rotation.y = i ? Math.PI : 0; f.renderOrder = 4; st.item.letter.add(f); }
	};
	P.reset = function () { for (var i = 0; i < SKY; i++) st.sky[i].alive = false; st.coins.count = st.far.count = st.gems.count = 0; for (var id in st.item) st.item[id].visible = false; };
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
		var arr = st.coins.instanceMatrix.array, far = st.far.instanceMatrix.array, n = 0, nf = 0, zn = pz - NEAR, i, j, cs, c, p, m, id, seen = false, ng = 0, ga = st.gems.instanceMatrix.array, gt = st.gems.geometry.attributes.iTint.array, shim = false, o;
		for (id in st.power) st.power[id].visible = false;
		for (id in st.item) st.item[id].visible = false;
		if (t - st.shim > 0.14) { st.shim = t; shim = true; }
		if (run) for (i = 0; i < run.chunks.length; i++) {
			cs = run.chunks[i].coins;
			for (j = 0; j < cs.length; j++) { c = cs[j]; if (!c.alive || c.z > pz + 10 || c.z < pz - 150) continue; if (c.z > zn) { if (n < CAP) put(arr, n++, c, t); } else if (nf < CAP) put(far, nf++, c, t); }
			p = run.chunks[i].power;
			if (p && p.alive && p.z < pz + 10 && p.z > pz - 150) {
				m = st.power[p.id]; m.visible = true; m.position.set(p.x, p.y + Math.sin(t * 2.4) * 0.12, p.z); m.rotation.y = t * 1.8;
				if (!seen) { seen = true; st.beam.position.set(p.x, 0.02, p.z); st.beam.material.uniforms.uCol.value.set(P.COLORS[p.id]); }
			}
			cs = run.chunks[i].items;
			for (j = 0; j < cs.length; j++) {
				p = cs[j];
				if (!p.alive || p.z > pz + 10 || p.z < pz - 150) continue;
				if (p.kind === 'gem') {
					if (ng >= 6) continue;
					put(ga, ng, p, t * 0.6); c = tc.set(P.GEMS[p.id]); gt[ng * 3] = c.r; gt[ng * 3 + 1] = c.g; gt[ng * 3 + 2] = c.b; ng++;
					if (shim && p.z > pz - 50) KC.FX.sparkle(p.x, p.y - 0.5, p.z, [P.GEMS[p.id], 0xffffff, 0xfff3b0][(t * 7 | 0) % 3]);   // prismatic twinkle
				} else {
					m = st.item[p.kind]; if (m.visible) continue;
					m.visible = true; m.position.set(p.x, p.y + Math.sin(t * 2.6 + p.z) * 0.12, p.z); m.rotation.y = p.kind === 'gift' ? Math.sin(t * 2.2) * 0.5 : t * 1.7;
					m.rotation.z = p.kind === 'gift' ? Math.sin(t * 6.5) * 0.07 : 0; m.scale.setScalar(p.kind === 'gift' ? 1.15 + Math.sin(t * 5.2) * 0.05 : 1.1);
					if (p.kind === 'letter') st.glyph.map.offset.x = p.id / 8;
					if (shim && p.z > pz - 50) KC.FX.sparkle(p.x, p.y - 0.5, p.z, SHIM[p.kind]);
				}
			}
		}
		for (j = 0; j < SKY; j++) { c = st.sky[j]; if (!c.alive || c.z > pz + 10 || c.z < pz - 150) continue; if (c.z > zn) { if (n < CAP) put(arr, n++, c, t); } else if (nf < CAP) put(far, nf++, c, t); }
		st.beam.visible = seen;
		st.coins.count = n; st.coins.instanceMatrix.needsUpdate = true; st.far.count = nf; st.far.instanceMatrix.needsUpdate = true;
		st.gems.count = ng; st.gems.instanceMatrix.needsUpdate = true; st.gems.geometry.attributes.iTint.needsUpdate = true;
	};
	P.dispose = function () { var id; for (id in st.item) st.item[id].geometry.dispose(); if (st.gems) { st.gems.geometry.dispose(); st.gems.dispose(); } if (st.glyph) { st.glyph.map.dispose(); st.glyph.dispose(); st.item.letter.children[0].geometry.dispose(); } st.item = {}; st.gems = null; if (st.coins) { st.coins.geometry.dispose(); st.coins.dispose(); st.far.geometry.dispose(); st.far.dispose(); } for (id in st.power) st.power[id].geometry.dispose(); if (st.beam) { st.beam.geometry.dispose(); st.beam.material.dispose(); } st.power = {}; st.sky = []; };
})();
