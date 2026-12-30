/* Kitty Chase — effects. One pooled particle system (a ring buffer of point sprites: no allocation after init), speed lines
   glued to the camera, the shield bubble, the power-up ring under the runner, the balloon bunch and the showroom spotlight. */
(function () {
	'use strict';
	var KC = window.KC, THREE = window.THREE, L = KC.Look, F = KC.FX = {};
	var N = 512, head = 0, pos, vel, colr, par, life, max, s0, s1, grav, drag, kind, geo, pts, mat, lines, bubble, aura, balloons, spot, cache = {}, colDirty = false, hi = true, lt = 0, petalT = 0, scene = null;
	var CONF = [0xff5a4d, 0xffc531, 0x1aa39a, 0x58b7e8, 0xff8fb0, 0xa67fd0, 0xfffaf0];
	function rgb(hex) { return cache[hex] || (cache[hex] = [(hex >> 16 & 255) / 255, (hex >> 8 & 255) / 255, (hex & 255) / 255]); }
	function R(a, b) { return a + Math.random() * (b - a); }
	// kind: 0 glow (adds light), 1 dust puff, 2 sparkle star (adds light), 3 confetti square, 4 footstep dust, 5 petal
	function emit(x, y, z, vx, vy, vz, lf, a0, a1, hex, k, gr, dr) {
		var i = head, c = rgb(hex), j = i * 3;
		head = (head + 1) % N;
		pos[j] = x; pos[j + 1] = y; pos[j + 2] = z; vel[j] = vx; vel[j + 1] = vy; vel[j + 2] = vz; colr[j] = c[0]; colr[j + 1] = c[1]; colr[j + 2] = c[2];
		life[i] = max[i] = lf; s0[i] = a0; s1[i] = a1; kind[i] = k; grav[i] = gr; drag[i] = dr; colDirty = true;
	}
	function n(k) { return hi ? k : Math.ceil(k / 2); }
	// vz: the runner's speed (negative), so the sparkle travels with him for a moment instead of being left behind
	F.coin = function (x, y, z, vz) { var i, a; vz = (vz || -4) * 0.8; for (i = 0; i < n(4); i++) { a = Math.random() * 6.28; emit(x, y, z, Math.cos(a) * R(1.5, 3), R(1, 3), Math.sin(a) * R(1, 2) + vz, 0.26, 0.3, 0.06, 0xffe066, 2, 5, 2); } };   // small and short: a twinkle, never a halo
	F.dust = function (x, y, z, k) { var i, a; for (i = 0; i < n(k); i++) { a = Math.random() * 6.28; emit(x + Math.cos(a) * 0.2, y + 0.08, z + Math.sin(a) * 0.2, Math.cos(a) * R(0.8, 2.4), R(0.3, 1.1), Math.sin(a) * R(0.8, 2.4) - 2, R(0.35, 0.55), 0.35, 1.0, 0xeadfc8, 1, -0.6, 3); } };
	// one footfall: two faint puffs low behind the shoe. k 0..1: how hard
	F.step = function (x, y, z, k) { var i; k = k === undefined ? 1 : k; for (i = 0; i < n(2); i++) emit(x + R(-0.06, 0.06), y + 0.05, z + 0.08, R(-0.35, 0.35), R(0.25, 0.6) * k, R(0.2, 0.9), R(0.28, 0.42), 0.12, 0.34 + 0.16 * k, 0xe6d9c0, 4, -0.3, 3); };
	F.power = function (x, y, z, hex, vz) { var i, a; vz = (vz || -4) * 0.9; for (i = 0; i < n(18); i++) { a = i / 18 * 6.28; emit(x, y, z, Math.cos(a) * 4, Math.sin(a) * 4 + 1, vz, 0.6, 0.7, 0.1, i % 2 ? hex : 0xffffff, 2, 2, 0.6); } emit(x, y, z, 0, 0, vz, 0.35, 3.2, 0.5, hex, 0, 0, 0); };
	F.smash = function (x, y, z, hex) { var i; for (i = 0; i < n(14); i++) emit(x + R(-0.7, 0.7), y + R(0.2, 1.4), z, R(-4, 4), R(2, 7), R(-9, -2), R(0.6, 1), 0.32, 0.22, i % 3 ? hex : 0xfffaf0, 3, 16, 1); F.dust(x, y, z, 6); };
	F.whoosh = function (x, y, z) { var i; for (i = 0; i < n(8); i++) emit(x + R(-0.2, 0.2), y + R(0.2, 1.5), z - R(0, 2), 0, 0, R(6, 14), 0.25, 0.5, 0.15, 0xffffff, 0, 0, 0); };
	F.flame = function (x, y, z) { emit(x + R(-0.12, 0.12), y + 0.1, z + 0.2, R(-0.4, 0.4), R(0, 0.8), R(2, 5), 0.3, 0.6, 0.08, Math.random() < 0.5 ? 0xffb020 : 0xff6a2a, 0, -1, 1); };
	F.sparkle = function (x, y, z, hex) { emit(x + R(-0.4, 0.4), y + R(0, 1.2), z + R(-0.3, 0.3), 0, R(0.3, 1.2), 0, 0.5, 0.42, 0.05, hex, 2, 0, 0); };
	// a jet of water from the roadside (called every frame while the fountains play)
	F.jet = function (x, z) { emit(x + R(-0.08, 0.08), 0.1, z + R(-0.08, 0.08), R(-0.35, 0.35), R(7.5, 9.5), R(-0.35, 0.35), R(0.9, 1.15), 0.2, 0.1, Math.random() < 0.3 ? 0xffffff : 0xbfe8ff, 0, 15, 0.3); };
	// one rocket bursting in the sky
	F.fireworks = function (x, y, z, hex) { var i, a, e, sp; for (i = 0; i < n(46); i++) { a = Math.random() * 6.28; e = Math.random() * 3.14 - 1.57; sp = R(5, 7); emit(x, y, z, Math.cos(a) * Math.cos(e) * sp, Math.sin(e) * sp, Math.sin(a) * Math.cos(e) * sp, R(0.8, 1.3), 0.5, 0.1, i % 4 ? hex : 0xffffff, 2, 4, 1.6); } };
	F.confetti = function (x, y, z) { var i; for (i = 0; i < n(90); i++) emit(x + R(-3.5, 3.5), y + R(2.5, 4.5), z + R(-7, 1), R(-1.5, 1.5), R(-1, 3), R(-2, 1), R(1.6, 2.8), 0.3, 0.26, CONF[i % CONF.length], 3, 5, 1.4); };

	F.init = function (sc, camera, mats, quality) {
		var i, b, a, r, z, arrP, arrL, idx;
		scene = sc; hi = quality === 'high';
		pos = new Float32Array(N * 3); vel = new Float32Array(N * 3); colr = new Float32Array(N * 3); par = new Float32Array(N * 3);
		life = new Float32Array(N); max = new Float32Array(N); s0 = new Float32Array(N); s1 = new Float32Array(N); grav = new Float32Array(N); drag = new Float32Array(N); kind = new Float32Array(N);
		geo = new THREE.BufferGeometry();
		geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('aCol', new THREE.BufferAttribute(colr, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('aPar', new THREE.BufferAttribute(par, 3).setUsage(THREE.DynamicDrawUsage));
		mat = new THREE.ShaderMaterial({
			transparent: true, depthWrite: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: {uScale: {value: 600}},
			vertexShader: 'attribute vec3 aCol; attribute vec3 aPar; uniform float uScale; varying vec3 vCol; varying vec2 vPar;\nvoid main() {\n\tvCol = aCol; vPar = aPar.yz;\n\tvec4 mv = modelViewMatrix * vec4(position, 1.0);\n\t' + L.BEND('mv') + '\n\tgl_Position = projectionMatrix * mv;\n\tgl_PointSize = aPar.x * uScale / max(0.1, -mv.z);\n}',
			fragmentShader: 'varying vec3 vCol; varying vec2 vPar;\nvoid main() {\n\tvec2 p = gl_PointCoord - 0.5; float d = length(p); float m; float add = 1.0;\n\tif (vPar.y < 0.5) m = smoothstep(0.5, 0.05, d);\n\telse if (vPar.y < 1.5 || (vPar.y > 3.5 && vPar.y < 4.5)) { m = smoothstep(0.5, 0.1, d) * (vPar.y > 3.5 ? 0.45 : 0.75); add = 0.0; }\n\telse if (vPar.y < 2.5) m = max(0.0, 1.0 - (abs(p.x) * abs(p.y) * 90.0 + d * 1.7)) + smoothstep(0.2, 0.0, d);\n\telse if (vPar.y > 4.5) { vec2 q = vec2(p.x + p.y, p.x - p.y); m = smoothstep(0.42, 0.34, length(q * vec2(0.75, 1.5))); add = 0.0; }\n\telse { m = step(abs(p.x), 0.4) * step(abs(p.y), 0.26); add = 0.0; }\n\tfloat a = min(1.0, m) * vPar.x;\n\tif (a < 0.01) discard;\n\tgl_FragColor = vec4(vCol * a, a * (1.0 - add));\n}'
		});
		pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 8; scene.add(pts);
		// speed lines: thin streaks around the view axis, rushing toward the camera
		var LN = 40; arrP = new Float32Array(LN * 4 * 3); arrL = new Float32Array(LN * 4 * 3); idx = [];
		for (i = 0; i < LN; i++) { a = (i % 2 ? Math.PI : 0) + R(-0.75, 0.75); r = R(2.2, 3.6); z = Math.random() * 14;   // left and right of the view, never across the sky
			for (b = 0; b < 4; b++) { arrP[(i * 4 + b) * 3] = Math.cos(a) * r; arrP[(i * 4 + b) * 3 + 1] = Math.sin(a) * r * 0.75; arrL[(i * 4 + b) * 3] = z; arrL[(i * 4 + b) * 3 + 1] = b % 2 ? 1 : -1; arrL[(i * 4 + b) * 3 + 2] = b < 2 ? 0 : 1; }
			idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2); }
		var lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(arrP, 3)); lg.setAttribute('aL', new THREE.BufferAttribute(arrL, 3)); lg.setIndex(idx);
		lines = new THREE.Mesh(lg, new THREE.ShaderMaterial({transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: {uT: {value: 0}, uA: {value: 0}},
			vertexShader: 'attribute vec3 aL; uniform float uT; uniform float uA; varying float vA;\nvoid main() {\n\tvec3 p = position; float zz = mod(aL.x - uT, 14.0);\n\tp.z = -1.6 - zz - aL.z * 1.1;\n\tp.xy += normalize(vec2(-p.y, p.x)) * aL.y * 0.009;\n\tvA = uA * smoothstep(0.0, 2.5, zz) * smoothstep(14.0, 9.0, zz);\n\tgl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);\n}',
			fragmentShader: 'varying float vA;\nvoid main() { gl_FragColor = vec4(vec3(vA) * 0.4, vA); }'}));
		lines.frustumCulled = false; lines.visible = false; lines.renderOrder = 9; camera.add(lines);
		// shield bubble
		bubble = new THREE.Mesh(new THREE.SphereGeometry(0.98, 20, 12), new THREE.ShaderMaterial({transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, uniforms: {uA: {value: 1}, uTime: L.uTime},
			vertexShader: 'varying vec3 vN; varying vec3 vV; varying float vY;\nvoid main() {\n\tvec4 mv = modelViewMatrix * vec4(position, 1.0);\n\tvN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vY = position.y;\n\tgl_Position = projectionMatrix * mv;\n}',
			fragmentShader: 'uniform float uA; uniform float uTime; varying vec3 vN; varying vec3 vV; varying float vY;\nvoid main() {\n\tfloat f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);\n\tfloat band = 0.5 + 0.5 * sin(vY * 9.0 - uTime * 4.0);\n\tfloat a = (f * 0.9 + 0.07 + band * 0.05) * uA;\n\tgl_FragColor = vec4(mix(vec3(0.3, 0.7, 1.0), vec3(1.0), f) * a, a);\n}'}));
		bubble.visible = false; bubble.renderOrder = 7; scene.add(bubble);
		a = new THREE.RingGeometry(0.5, 0.62, 28); a.rotateX(-Math.PI / 2);
		aura = new THREE.Mesh(a, new THREE.MeshBasicMaterial({color: 0xffffff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false}));
		aura.visible = false; scene.add(aura);
		// the balloon bunch for the flight power-up
		b = new L.Builder();
		[[-0.34, 1.1, 0, 0xff5a4d], [0.34, 1.16, 0.1, 0xffc531], [0, 1.52, -0.08, 0x58b7e8], [-0.2, 1.42, 0.3, 0xff8fb0], [0.24, 1.46, -0.3, 0x7fd6a8]].forEach(function (c) {
			b.sphere(0.34, c[0], c[1], c[2], c[3], {seg: 10, rings: 7, sy: 1.18}); b.cyl(0.06, 0, 0.08, c[0], c[1] - 0.46, c[2], c[3], {seg: 5});
			b.push(c[0], c[1] - 0.44, c[2], 0, 1, 1, 1, Math.atan2(-c[2], c[1]), Math.atan2(c[0], c[1])); b.box(0.014, c[1] - 0.3, 0.014, 0, -(c[1] - 0.3), 0, 0xfffaf0, {r: 0}); b.pop();
		});
		balloons = new THREE.Mesh(b.build('aTint'), mats.prop); balloons.visible = false; balloons.castShadow = true; scene.add(balloons);
		// showroom spotlight: a soft cone of light and a warm pool on the stage
		a = new THREE.CylinderGeometry(0.25, 1.25, 6.5, 20, 1, true); a.translate(0, 3.25, 0);
		spot = new THREE.Mesh(a, new THREE.ShaderMaterial({transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
			vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
			fragmentShader: 'varying vec2 vUv;\nvoid main() { float a = (0.25 + 0.75 * vUv.y) * 0.16 * smoothstep(0.0, 0.12, vUv.y); gl_FragColor = vec4(vec3(1.0, 0.93, 0.72) * a, a); }'}));
		spot.visible = false; scene.add(spot);
	};
	F.setQuality = function (q) { hi = q === 'high'; };
	F.reset = function () { for (var i = 0; i < N; i++) { life[i] = 0; par[i * 3] = 0; } geo.attributes.aPar.needsUpdate = true; bubble.visible = aura.visible = balloons.visible = false; lines.visible = false; };
	F.spot = function (on, x, y, z) { spot.visible = on; if (on) spot.position.set(x, y, z); };
	// s: {x, y, z, shield 0|1|2 (2 = about to end), aura hex|0, blink, fly, lines 0..1}
	F.update = function (dt, t, cam, bufH, s) {
		var i, j, k, a;
		// a few bougainvillea petals drift across the street on the sea breeze
		if (hi && !KC.Cam.calm && !s.fly && (petalT -= dt) < 0) { petalT = 0.45; emit(R(-7, 5), s.y + R(2.6, 5), s.z - R(16, 40), R(0.5, 1.2), R(-0.5, -0.2), R(-0.3, 0.6), 3.2, 0.11, 0.09, Math.random() < 0.6 ? 0xe86fb4 : 0xfff0e2, 5, 0.05, 0.05); }
		for (i = 0; i < N; i++) {
			if (life[i] <= 0) continue;
			life[i] -= dt; j = i * 3;
			if (life[i] <= 0) { par[j] = 0; continue; }
			k = 1 - life[i] / max[i]; a = 1 - drag[i] * dt; if (a < 0) a = 0;
			vel[j] *= a; vel[j + 1] = vel[j + 1] * a - grav[i] * dt; vel[j + 2] *= a;
			pos[j] += vel[j] * dt; pos[j + 1] += vel[j + 1] * dt; pos[j + 2] += vel[j + 2] * dt;
			par[j] = s0[i] + (s1[i] - s0[i]) * k; par[j + 1] = kind[i] === 1 || kind[i] === 4 ? (1 - k) * 0.55 : Math.min(1, (1 - k) * 2.5); par[j + 2] = kind[i];
			if (kind[i] === 3) par[j] *= 0.55 + 0.45 * Math.abs(Math.sin(life[i] * 13 + i));   // confetti tumbling
		}
		geo.attributes.position.needsUpdate = true; geo.attributes.aPar.needsUpdate = true;
		if (colDirty) { geo.attributes.aCol.needsUpdate = true; colDirty = false; }
		mat.uniforms.uScale.value = bufH / (2 * Math.tan(cam.fov * Math.PI / 360));
		a = hi && !KC.Cam.calm ? s.lines : 0;
		lines.visible = a > 0.01;
		if (lines.visible) { lt += dt * 26; lines.material.uniforms.uT.value = lt % 14000; lines.material.uniforms.uA.value = a; }
		bubble.visible = s.shield > 0;
		if (bubble.visible) { bubble.position.set(s.x, s.y + 0.66, s.z); bubble.material.uniforms.uA.value = s.shield === 2 ? 0.35 + 0.65 * (Math.sin(t * 16) > 0 ? 1 : 0) : 1; }
		aura.visible = !!s.aura && !s.fly;
		if (aura.visible) { aura.position.set(s.x, s.y + 0.04, s.z); aura.material.color.setHex(s.aura); aura.material.opacity = s.blink ? (Math.sin(t * 16) > 0 ? 0.6 : 0.08) : 0.34 + 0.12 * Math.sin(t * 6); aura.rotation.y = t * 2; aura.scale.setScalar(1 + 0.08 * Math.sin(t * 6)); }
		balloons.visible = !!s.fly;
		if (balloons.visible) { balloons.position.set(s.x, s.y + 0.95, s.z); balloons.rotation.z = Math.sin(t * 1.7) * 0.07; balloons.rotation.x = 0.1 + Math.sin(t * 1.3) * 0.05; }
	};
	F.dispose = function () { [pts, lines, bubble, aura, balloons, spot].forEach(function (m) { if (!m) return; if (m.parent) m.parent.remove(m); m.geometry.dispose(); if (m !== balloons) m.material.dispose(); }); };
})();
