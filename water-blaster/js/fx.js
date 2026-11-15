/* Water Blaster Arena: juice (EffectsManager) in 3D. Splash crowns, mist, drips, bubbles, stars, sparkles,
   puddles that slowly dry, ripple rings on the floor and the pool, and screen shakes.
   Made once per page and reused every round (nothing new is created in the middle of a round).
     fx.burst(x, y, kind, n, tint, h)   x, y in ground units, h = height above the floor (ground units)
     fx.splash(x, y, n, h) · fx.drip(x, y, h) · fx.puddle(x, y, size) · fx.ring(x, y, size, h) · fx.shake(power, ms) */
(function () {
	'use strict';
	const WB = (window.WB = window.WB || {});
	const K = window.Kit3D;
	const T = window.THREE;
	const U = 100;
	const UP = new T.Vector3(0, 1, 0);
	const DOWN = new T.Vector3(0, -1, 0);

	// a pool of flat pictures lying on the floor, each with its own fade (one draw call per picture)
	class Decals {
		constructor(stage, tex, max, {y = 0.012, order = 2} = {}) {
			this.max = max;
			this.items = Array.from({length: max}, () => ({on: false, x: 0, z: 0, y, s: 1, rot: 0, age: 0, kind: 'puddle', size: 1}));
			this.i = 0;
			const geo = new T.PlaneGeometry(1, 1);
			geo.rotateX(-Math.PI / 2);
			this.alpha = new T.InstancedBufferAttribute(new Float32Array(max), 1);
			this.alpha.setUsage(T.DynamicDrawUsage);
			geo.setAttribute('ialpha', this.alpha);
			const m = new T.MeshBasicMaterial({map: tex, transparent: true, depthWrite: false, toneMapped: false});
			m.onBeforeCompile = (sh) => {
				sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float ialpha; varying float vA;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvA = ialpha;');
				sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vA;').replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a *= vA;');
			};
			this.mesh = new T.InstancedMesh(geo, m, max);
			this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
			this.mesh.frustumCulled = false;
			this.mesh.renderOrder = order;
			this.mesh.count = max;
			stage.scene.add(this.mesh);
			this.m4 = new T.Matrix4();
			this.q = new T.Quaternion();
			this.v = new T.Vector3();
			this.sv = new T.Vector3();
			this.up = new T.Vector3(0, 1, 0);
			this.clear();
		}

		add(x, z, size, kind, y) {
			const d = this.items[this.i++ % this.max];
			d.on = true;
			d.x = x;
			d.z = z;
			d.size = size;
			d.kind = kind;
			d.age = 0;
			d.rot = Math.random() * Math.PI * 2;
			if (y !== undefined) d.y = y;
		}

		clear() {
			this.items.forEach((d, i) => {
				d.on = false;
				this.alpha.setX(i, 0);
			});
			this.alpha.needsUpdate = true;
		}

		update(dt) {
			let any = false;
			this.items.forEach((d, i) => {
				if (!d.on) return;
				any = true;
				d.age += dt;
				let s;
				let a;
				if (d.kind === 'ring') {
					const u = Math.min(1, d.age / 0.65);
					s = d.size * (0.3 + 1.0 * (1 - Math.pow(1 - u, 2)));
					a = 1 - u;
					if (u >= 1) d.on = false;
				} else {
					s = d.size * (d.age < 0.22 ? 0.4 + 0.6 * (d.age / 0.22) : 1);
					a = d.age < 2.6 ? 0.9 : Math.max(0, 0.9 * (1 - (d.age - 2.6) / 2.4));
					if (d.age > 5) d.on = false;
				}
				this.q.setFromAxisAngle(this.up, d.rot);
				this.m4.compose(this.v.set(d.x, d.y, d.z), this.q, this.sv.set(s, 1, s * (d.kind === 'ring' ? 1 : 0.62)));
				this.mesh.setMatrixAt(i, this.m4);
				this.alpha.setX(i, d.on ? a : 0);
			});
			if (any) {
				this.mesh.instanceMatrix.needsUpdate = true;
				this.alpha.needsUpdate = true;
			}
		}
	}

	class Fx {
		constructor(stage) {
			this.stage = stage;
			this.p = new K.Particles(stage, {max: 1600});
			this.glow = new K.Particles(stage, {max: 400, additive: true});
			const puddleTex = K.canvasTex(256, 256, (c) => {
				[[128, 128, 92, 60], [80, 110, 50, 34], [176, 150, 56, 36], [120, 170, 60, 30]].forEach(([x, y, rx, ry]) => {
					c.fillStyle = 'rgba(62,170,240,0.55)';
					c.beginPath();
					c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
					c.fill();
				});
				c.fillStyle = 'rgba(255,255,255,0.7)';
				c.beginPath();
				c.ellipse(110, 110, 28, 8, -0.2, 0, Math.PI * 2);
				c.fill();
			});
			const ringTex = K.canvasTex(256, 256, (c) => {
				c.lineWidth = 14;
				c.strokeStyle = 'rgba(255,255,255,0.95)';
				c.beginPath();
				c.arc(128, 128, 112, 0, Math.PI * 2);
				c.stroke();
				c.lineWidth = 8;
				c.strokeStyle = 'rgba(160,230,255,0.85)';
				c.beginPath();
				c.arc(128, 128, 84, 0, Math.PI * 2);
				c.stroke();
			});
			this.puddles = new Decals(stage, puddleTex, 40, {y: 0.011, order: 1});
			this.rings = new Decals(stage, ringTex, 24, {y: 0.05, order: 4});
			stage.ticking.add(this);
		}

		update(dt) {
			this.puddles.update(dt);
			this.rings.update(dt);
		}

		clear() {
			this.puddles.clear();
			this.rings.clear();
		}

		/* x, y: ground units; h: height in ground units */
		burst(x, y, kind, n = 8, tint = 0xffffff, h = 0) {
			const X = WB.wx(x);
			const Z = WB.wz(y);
			const Y = h / U;
			const col = typeof tint === 'number' ? `#${tint.toString(16).padStart(6, '0')}` : tint;
			const white = col === '#ffffff';
			const up = UP;
			if (kind === 'splash') this.p.emit(X, Y, Z, n, {shape: 'drop', color: ['#bfefff', '#6fd3ff', '#ffffff'], dir: up, spread: 0.7, speed: [1.4, 3.2], gravity: 11, life: [0.4, 0.6], size: [[0.1, 0.16], 0.04], alpha: [1, 0.6], floor: 0.02});
			else if (kind === 'big') this.p.emit(X, Y, Z, n, {shape: 'drop', color: ['#bfefff', '#3ec5ff', '#ffffff'], dir: up, spread: 0.8, speed: [2.4, 5], gravity: 12, life: [0.6, 0.9], size: [[0.16, 0.24], 0.05], alpha: [1, 0.6], floor: 0.02});
			else if (kind === 'mist') this.p.emit(X, Y, Z, n, {shape: 'puff', color: ['#ffffff', '#d9f6ff'], speed: [0.2, 0.9], gravity: -0.4, life: [0.3, 0.45], size: [0.2, 0.5], alpha: [0.6, 0], drag: 2});
			else if (kind === 'sparkle') this.glow.emit(X, Y, Z, n, {shape: 'sparkle', color: white ? ['#ffffff', '#fff7b0'] : [col, '#ffffff'], speed: [0.6, 2.2], gravity: 1.2, life: [0.4, 0.7], size: [0.26, 0], alpha: [1, 0.2]});
			else if (kind === 'star') this.p.emit(X, Y, Z, n, {shape: 'star', color: white ? ['#ffe14d'] : [col, '#ffe14d'], dir: up, spread: 0.9, speed: [1.6, 3.4], gravity: 6, life: [0.7, 1], size: [0.3, 0.05], alpha: [1, 0.4], floor: 0.02});
			else if (kind === 'bubble') this.p.emit(X, Y, Z, n, {shape: 'ring', color: ['#e9fbff', '#bff0ff'], dir: up, spread: 0.5, speed: [0.3, 0.9], gravity: -0.8, life: [0.7, 1], size: [0.08, 0.16], alpha: [0.95, 0], drag: 1.5});
			else if (kind === 'drip') this.p.emit(X, Y, Z, n, {shape: 'drop', color: ['#9fe6ff', '#e9fbff'], dir: DOWN, spread: 0.15, speed: [0.3, 0.8], gravity: 7, life: [0.38, 0.5], size: [0.07, 0.04], alpha: [0.95, 0.4], floor: 0.02});
			else this.p.emit(X, Y, Z, n, {shape: 'drop', color: ['#bfefff'], speed: [1, 2.5], gravity: 9, life: [0.4, 0.6], size: [0.12, 0.04]});
		}

		// a drop hits: a crown of drops, a puff of mist
		splash(x, y, n = 5, h = 0) {
			this.burst(x, y, 'splash', n, 0xffffff, h);
			this.burst(x, y, 'mist', 2, 0xffffff, h);
		}

		drip(x, y, h = 80) {
			this.burst(x + (Math.random() - 0.5) * 30, y, 'drip', 1, 0xffffff, h);
		}

		puddle(x, y, size = 1) {
			this.puddles.add(WB.wx(x), WB.wz(y), 0.95 * size, 'puddle');
		}

		ring(x, y, size = 1, h = 4) {
			this.rings.add(WB.wx(x), WB.wz(y), 1.25 * size, 'ring', h / U + 0.01);
		}

		shake(power = 0.005, ms = 200) {
			this.stage.shake(power * 22, ms / 1000);
		}
	}

	WB.Fx = Fx;
})();
