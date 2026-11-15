/* Hero Brawl: hit effects.
     const fx = new HB.FX(stage)
     fx.hit(pos, {power, color, word})     sparks + a white flash + a comic word ("POW!") that pops and fades
     fx.block(pos)                         a blue shield ripple
     fx.dust(x, z, n)                      a puff of floor dust (landing, stomping)
     fx.wave(x, dir, speed, color)         a ground shockwave travelling along the fight line -> {x, alive}
     fx.aura(rig, color, on)               the super-power glow round a fighter
     fx.stars(rig, on)                     dizzy stars circling a head
     fx.confetti(x, y, z)                  victory confetti
     fx.update(dt, t) */
(function () {
	'use strict';
	const HB = (window.HB = window.HB || {});
	const K = window.Kit3D;
	const T = K.THREE;
	const F = HB.Forge;
	const TAU = Math.PI * 2;

	function flashTex() {
		return F.tex.print('flashStar', 256, 256, (c, w) => {
			c.translate(w / 2, w / 2);
			const g = c.createRadialGradient(0, 0, 0, 0, 0, w / 2);
			g.addColorStop(0, 'rgba(255,255,255,1)');
			g.addColorStop(0.2, 'rgba(255,255,255,.8)');
			g.addColorStop(1, 'rgba(255,255,255,0)');
			c.fillStyle = g;
			c.beginPath();
			for (let i = 0; i < 16; i++) {
				const a = (i / 16) * TAU;
				const r = i % 2 ? w * 0.13 : w * 0.5;
				c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
			}
			c.closePath();
			c.fill();
		});
	}

	function ringTex() {
		return F.tex.print('waveRing', 256, 64, (c, w, h) => {
			const g = c.createLinearGradient(0, 0, 0, h);
			g.addColorStop(0, 'rgba(255,255,255,0)');
			g.addColorStop(0.6, 'rgba(255,255,255,.9)');
			g.addColorStop(1, 'rgba(255,255,255,0.2)');
			c.fillStyle = g;
			c.fillRect(0, 0, w, h);
		});
	}

	class FX {
		constructor(stage) {
			this.st = stage;
			this.sparks = new K.Particles(stage, {max: 900, additive: true});
			this.puffs = new K.Particles(stage, {max: 500});
			this.conf = new K.Confetti(stage, {max: 600, floor: 0});
			this.pops = [];
			this.waves = [];
			this.auras = new Map();
			this.starRings = new Map();
		}

		hit(p, {power = 1, color = '#ffd23f', word = null, lang = 'en'} = {}) {
			this.sparks.emit(p.x, p.y, p.z + 0.2, Math.round(18 * power), {shape: 'sparkle', color: ['#ffffff', color, '#ffe9a8'], speed: [3, 8 * power], life: [0.25, 0.5], size: [[0.25, 0.45], 0], gravity: 4, drag: 3});
			this.sparks.emit(p.x, p.y, p.z + 0.2, Math.round(8 * power), {shape: 'star', color: [color, '#ffffff'], speed: [2, 5], life: [0.4, 0.7], size: [[0.25, 0.4], 0], gravity: 6, up: 2});
			// the white burst
			const fm = new T.SpriteMaterial({map: flashTex(), color: '#fffbe6', transparent: true, blending: T.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false});
			const fl = new T.Sprite(fm);
			fl.position.set(p.x, p.y, p.z + 0.4);
			fl.material.rotation = Math.random() * TAU;
			fl.renderOrder = 40;
			this.st.scene.add(fl);
			this.pops.push({o: fl, t: 0, life: 0.18, kind: 'flash', s0: 0.6 * power, s1: 2.0 * power});
			if (word) {
				const lb = K.label(word, {size: 0.32 + power * 0.14, color: color, stroke: '#24124d', strokeW: 0.26, weight: 800, lang});
				lb.material.depthTest = false;
				lb.position.set(p.x + (Math.random() - 0.5) * 0.6, p.y + 0.75, p.z + 0.6);
				lb.material.rotation = (Math.random() - 0.5) * 0.4;
				this.st.scene.add(lb);
				this.pops.push({o: lb, t: 0, life: 0.75, kind: 'word', base: lb.scale.clone()});
			}
		}

		block(p) {
			this.sparks.emit(p.x, p.y, p.z + 0.2, 14, {shape: 'ring', color: ['#8fe3ff', '#ffffff'], speed: [1, 3], life: [0.25, 0.4], size: [[0.3, 0.6], 0.9], gravity: 0, drag: 4});
		}

		dust(x, z = 0, n = 14, power = 1) {
			this.puffs.emit(x, 0.08, z, n, {shape: 'puff', color: ['#cfc4e6', '#a99cc8', '#e8e0f5'], speed: [0.8 * power, 2.6 * power], dir: new T.Vector3(0, 0.25, 0), spread: 1, life: [0.5, 0.9], size: [[0.35, 0.6], [0.9, 1.4]], gravity: -0.6, drag: 2.5, alpha: [0.75, 0]});
		}

		// a ground wave rolling along the fight line from x in direction dir (+1/-1)
		wave(x, dir, speed = 7, color = '#9dff6a') {
			const m = new T.MeshBasicMaterial({map: ringTex(), color, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false});
			const mesh = new T.Mesh(F.geo('waveWall', () => new T.CylinderGeometry(1, 1, 1, 24, 1, true, -0.9, 1.8)), m);
			mesh.renderOrder = 22;
			mesh.position.set(x, 0.25, 0);
			mesh.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
			mesh.scale.set(0.4, 0.5, 0.4);
			this.st.scene.add(mesh);
			const w = {x, dir, speed, mesh, alive: true, age: 0, hit: false};
			this.waves.push(w);

			return w;
		}

		aura(rig, color, on) {
			let a = this.auras.get(rig);
			if (!a && on) {
				// a rim glow: bright at the silhouette, clear in the middle (so the hero stays visible)
				const m = new T.ShaderMaterial({
					uniforms: {c: {value: new T.Color(color)}, opacity: {value: 0}},
					vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
					fragmentShader: 'uniform vec3 c; uniform float opacity; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0 - abs(dot(vN, vV)), 2.2); gl_FragColor = vec4(c * (0.6 + f * 1.6), f * opacity); }',
					transparent: true, blending: T.AdditiveBlending, depthWrite: false
				});
				Object.defineProperty(m, 'opacity', {get: () => m.uniforms.opacity.value, set: (v) => (m.uniforms && (m.uniforms.opacity.value = v))});
				const s = new T.Mesh(F.SPHERE(), m);
				s.scale.set(0.55, 0.95, 0.55);
				s.position.y = 0.75;
				s.renderOrder = 21;
				rig.root.add(s);
				a = {mesh: s, on: false, rig, color};
				this.auras.set(rig, a);
			}
			if (a) a.on = on;
		}

		stars(rig, on) {
			let s = this.starRings.get(rig);
			if (!s && on) {
				const g = new T.Group();
				for (let i = 0; i < 5; i++) {
					const st = K.label('★', {size: 0.26, color: '#ffd23f', stroke: '#24124d', strokeW: 0.18});
					st.position.set(Math.cos((i / 5) * TAU) * 0.4, 0, Math.sin((i / 5) * TAU) * 0.4);
					g.add(st);
				}
				this.st.scene.add(g);
				s = {g, rig, on: true};
				this.starRings.set(rig, s);
			}
			if (s) {
				s.on = on;
				s.g.visible = on;
			}
		}

		confetti(x, y, z) {
			this.conf.burst(x, y, z, 160, {speed: [3, 7], up: 5});
		}

		update(dt, t) {
			this.pops = this.pops.filter((p) => {
				p.t += dt;
				const u = Math.min(1, p.t / p.life);
				if (p.kind === 'flash') {
					const s = p.s0 + (p.s1 - p.s0) * K.ease.expoOut(u);
					p.o.scale.set(s, s, 1);
					p.o.material.opacity = 1 - u;
				} else {
					const pop = u < 0.18 ? K.ease.backOut(u / 0.18) : 1;
					p.o.scale.set(p.base.x * pop, p.base.y * pop, 1);
					p.o.position.y += dt * 0.6;
					p.o.material.opacity = u > 0.65 ? 1 - (u - 0.65) / 0.35 : 1;
				}
				if (u >= 1) {
					p.o.parent.remove(p.o);
					p.o.material.dispose();

					return false;
				}

				return true;
			});
			this.waves = this.waves.filter((w) => {
				w.age += dt;
				w.x += w.dir * w.speed * dt;
				const grow = Math.min(1, w.age * 5);
				w.mesh.position.x = w.x;
				w.mesh.scale.set(0.5 + grow * 0.3, 0.2 + grow * 0.5 + Math.sin(w.age * 30) * 0.05, 0.9);
				w.mesh.material.opacity = Math.max(0, 1 - w.age / 1.6);
				if (Math.random() < 0.6) this.puffs.emit(w.x, 0.1, (Math.random() - 0.5) * 0.6, 1, {shape: 'puff', color: ['#c9ffa8', '#e8e0f5'], speed: [0.5, 1.5], dir: new T.Vector3(0, 1, 0), spread: 0.8, life: [0.3, 0.6], size: [[0.3, 0.5], [0.7, 1]], gravity: -1, alpha: [0.6, 0]});
				if (Math.abs(w.x) > HB.LIMIT + 2 || w.age > 1.6) {
					w.alive = false;
					w.mesh.parent.remove(w.mesh);
					w.mesh.material.dispose();

					return false;
				}

				return true;
			});
			this.auras.forEach((a) => {
				const m = a.mesh.material;
				const to = a.on ? 0.85 + Math.sin(t * 18) * 0.15 : 0;
				m.opacity += (to - m.opacity) * Math.min(1, dt * 10);
				a.mesh.visible = m.opacity > 0.01;
				const k = 1 + Math.sin(t * 9) * 0.04;
				a.mesh.scale.set(0.55 * k, 0.95 * k, 0.55 * k);
				if (a.on && Math.random() < 0.7) {
					const p = a.rig.root.position;
					const s = a.rig.root.scale.x;
					this.sparks.emit(p.x + (Math.random() - 0.5) * 0.6 * s, p.y + Math.random() * 1.5 * s, 0.1, 1, {shape: 'glow', color: [a.color, '#ffffff'], speed: [0.3, 1], dir: new T.Vector3(0, 1, 0), spread: 0.4, life: [0.3, 0.6], size: [[0.15, 0.3], 0], gravity: -3});
				}
			});
			this.starRings.forEach((s) => {
				if (!s.on) return;
				const head = s.rig.skull.getWorldPosition(new T.Vector3());
				s.g.position.set(head.x, head.y + s.rig.dim.R * s.rig.root.scale.y * 1.5, head.z);
				s.g.rotation.y = t * 4;
			});
		}

		clear() {
			this.pops.forEach((p) => p.o.parent && p.o.parent.remove(p.o));
			this.pops = [];
			this.waves.forEach((w) => w.mesh.parent && w.mesh.parent.remove(w.mesh));
			this.waves = [];
			this.starRings.forEach((s) => s.g.parent && s.g.parent.remove(s.g));
			this.starRings.clear();
			this.auras.forEach((a) => a.mesh.parent && a.mesh.parent.remove(a.mesh));
			this.auras.clear();
		}
	}

	HB.FX = FX;
})();
