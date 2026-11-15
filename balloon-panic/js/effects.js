/* Balloon Panic: EffectsManager. Confetti that tumbles down for real, stars, rainbow smoke, sparks,
   shockwaves, the comic POW, a white flash and a camera shake. Particles live in two pools made once
   (normal and glowing), so nothing new is created in the middle of a round.
     fx.burst(kind, at, n, tint)   at = {x, y, z}
     fx.ring(at, tint, size, sec, flat)   fx.pow(at, size)   fx.flash()   fx.shake()   fx.trail(at, tint, r)
     fx.shower(at, sec, width)     fx.cloud(at, sec, spread) */
(function () {
	'use strict';
	const BP = (window.BP = window.BP || {});
	const K = window.Kit3D;
	const T = window.THREE;
	const PARTY = ['#ff5d73', '#ffd23f', '#34e0b0', '#1fa8ff', '#9b6bff', '#ff9417', '#ffffff', '#ff5fd2'];
	const RAINBOW = ['#ff7a8a', '#ffc24d', '#fff07a', '#7de38a', '#6ccbff', '#b08cff', '#ff8fe0'];
	const hex = (n) => (typeof n === 'number' ? `#${n.toString(16).padStart(6, '0')}` : n);

	let RING_TEX = null;

	class Effects {
		constructor(stage) {
			this.stage = stage;
			this.soft = stage.fxSoft || (stage.fxSoft = new K.Particles(stage, {max: 1400}));
			this.glow = stage.fxGlow || (stage.fxGlow = new K.Particles(stage, {max: 900, additive: true}));
			this.conf = stage.fxConf || (stage.fxConf = new K.Confetti(stage, {max: 600, floor: 0.09}));
			if (!RING_TEX) {
				RING_TEX = K.canvasTex(256, 256, (c) => {
					const g = c.createRadialGradient(128, 128, 70, 128, 128, 126);
					g.addColorStop(0, 'rgba(255,255,255,0)');
					g.addColorStop(0.6, 'rgba(255,255,255,1)');
					g.addColorStop(1, 'rgba(255,255,255,0)');
					c.fillStyle = g;
					c.fillRect(0, 0, 256, 256);
				});
			}
			// shockwave rings: a few camera-facing ones and a few lying on the grass
			this.rings = Array.from({length: 6}, () => {
				const s = new T.Sprite(new T.SpriteMaterial({map: RING_TEX, transparent: true, depthWrite: false, toneMapped: false, blending: T.AdditiveBlending}));
				s.visible = false;
				s.renderOrder = 35;
				stage.world.add(s);

				return s;
			});
			this.flats = Array.from({length: 6}, () => {
				const m = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({map: RING_TEX, transparent: true, depthWrite: false, toneMapped: false}));
				m.rotation.x = -Math.PI / 2;
				m.visible = false;
				m.renderOrder = 3;
				stage.world.add(m);

				return m;
			});
			this.ri = 0;
			this.fi = 0;
			this.powS = BP.Art.powSprite();
			stage.world.add(this.powS);
			this.white = document.getElementById('flash');
		}

		burst(kind, at, n = 8, tint) {
			const {x, y, z} = at;
			const c = tint !== undefined ? hex(tint) : null;
			const S = this.soft;
			const G = this.glow;
			switch (kind) {
				case 'confetti':
					this.conf.burst(x, y, z, n, {speed: [2.5, 6], up: 3.5});
					break;
				case 'star':
					S.emit(x, y, z, n, {shape: 'star', color: c || '#ffd23f', speed: [1.2, 3], up: 1.6, gravity: 5, life: [0.6, 1], size: [[0.2, 0.3], 0.04], alpha: [1, 0.6], spin: [2, 6]});
					break;
				case 'smoke':
					S.emit(x, y, z, n, {shape: 'puff', color: RAINBOW, speed: [0.3, 1.2], gravity: -0.5, drag: 1.5, life: [0.9, 1.6], size: [[0.4, 0.6], [1.1, 1.5]], alpha: [0.85, 0]});
					break;
				case 'puff':
					S.emit(x, y, z, n, {shape: 'puff', color: c || '#ffffff', speed: [0.2, 0.8], gravity: -0.4, drag: 2, life: [0.4, 0.75], size: [[0.25, 0.35], [0.55, 0.75]], alpha: [0.8, 0]});
					break;
				case 'spark':
					G.emit(x, y, z, n, {shape: 'sparkle', color: ['#fff07a', '#ffb02e', '#ffffff'], speed: [0.5, 1.8], up: 0.6, gravity: 3, life: [0.25, 0.55], size: [[0.12, 0.2], 0], alpha: [1, 0.6]});
					break;
				case 'sparkle':
					G.emit(x, y, z, n, {shape: 'sparkle', color: c || '#ffffff', speed: [0.5, 1.6], up: 0.4, gravity: 1, life: [0.4, 0.75], size: [[0.18, 0.28], 0], alpha: [1, 0.7]});
					break;
				case 'shred':
					S.emit(x, y, z, n, {shape: 'dot', color: c || '#ffc928', speed: [2, 5], up: 1.5, gravity: 9, drag: 0.6, life: [0.7, 1.2], size: [[0.1, 0.16], 0.06], alpha: [1, 0.8], floor: 0.1});
					break;
				case 'drop':
					S.emit(x, y, z, n, {shape: 'drop', color: '#6ccbff', dir: new T.Vector3(0, 0.6, 0.6), spread: 0.9, speed: [1, 1.6], gravity: 6, life: 0.6, size: [0.1, 0.06], alpha: [1, 0.6], spin: 0});
					break;
				case 'zig':
					G.emit(x, y, z, n, {shape: 'sparkle', color: ['#fff07a', '#ffffff'], speed: [0.6, 1.6], gravity: 0, life: [0.26, 0.42], size: [[0.2, 0.3], 0.05], alpha: [1, 0.4]});
					break;
				case 'goo':
					S.emit(x, y, z, n, {shape: 'dot', color: ['#9be33a', '#6fc41f'], speed: [0.6, 1.8], up: 0.8, gravity: 7, life: 0.6, size: [[0.12, 0.18], 0.05], alpha: [1, 0.8], floor: 0.1});
					break;
				case 'dot':
					G.emit(x, y, z, n, {shape: 'glow', color: c || '#ffffff', speed: [0.02, 0.2], gravity: 0, life: 0.36, size: [0.22, 0], alpha: [0.8, 0]});
					break;
				case 'heart':
					S.emit(x, y, z, n, {shape: 'heart', color: c || '#ff5fd2', speed: [0.4, 1], up: 1, gravity: -0.5, life: [0.8, 1.2], size: [[0.16, 0.22], 0.05], alpha: [1, 0.5], spin: [0.5, 1.5]});
					break;
				default:
					S.emit(x, y, z, n, {shape: 'glow', color: c || '#ffffff'});
			}
		}

		// the glowing ribbon behind a throw: a soft colour trail with a bright core (a rainbow during a long combo)
		trail(at, tint, r, rainbow = false) {
			const col = rainbow ? `hsl(${Math.round((performance.now() / 4) % 360)}, 95%, 65%)` : hex(tint);
			this.glow.emit(at.x, at.y, at.z, 1, {shape: 'glow', color: new T.Color(col).getStyle(), speed: 0, gravity: 0, life: 0.42, size: [r * 1.4, r * 0.2], alpha: [0.55, 0]});
			this.glow.emit(at.x, at.y, at.z, 1, {shape: 'glow', color: '#ffffff', speed: 0, gravity: 0, life: 0.3, size: [r * 0.5, 0.02], alpha: [0.7, 0]});
		}

		// an expanding circle of light: facing the camera, or lying on the grass (flat)
		ring(at, tint = 0xffffff, size = 2.4, sec = 0.48, flat = false) {
			const st = this.stage;
			const s = flat ? this.flats[this.fi++ % this.flats.length] : this.rings[this.ri++ % this.rings.length];
			st.tweens.kill(s.scale);
			st.tweens.kill(s.material);
			s.position.set(at.x, flat ? 0.1 : at.y, at.z);
			s.material.color.set(hex(tint));
			s.material.opacity = 0.95;
			s.visible = true;
			s.scale.set(0.2, 0.2, 0.2);
			const w = size * 0.75;
			st.tweens.to(s.scale, {x: w, y: w, z: w}, {duration: sec, ease: 'cubicOut'});
			st.tweens.to(s.material, {opacity: 0}, {duration: sec, ease: 'quadIn', onComplete: () => (s.visible = false)});
		}

		// the comic burst behind a pop
		pow(at, size = 1) {
			const st = this.stage;
			const s = this.powS;
			st.tweens.kill(s.scale);
			st.tweens.kill(s.material);
			s.position.set(at.x, at.y, at.z);
			s.material.opacity = 1;
			s.material.rotation = (Math.random() - 0.5) * 0.7;
			s.visible = true;
			s.scale.setScalar(0.2);
			const w = 2.2 * size;
			st.tweens.to(s.scale, {x: w, y: w}, {duration: 0.2, ease: 'backOut'});
			st.tweens.to(s.scale, {x: w * 1.3, y: w * 1.3}, {duration: 0.24, delay: 0.33});
			st.tweens.to(s.material, {opacity: 0}, {duration: 0.24, delay: 0.33, onComplete: () => (s.visible = false)});
		}

		flash(strength = 0.7, ms = 260) {
			const el = this.white;
			if (!el) return;
			el.style.transition = 'none';
			el.style.opacity = String(BP.reducedMotion ? strength * 0.4 : strength);
			void el.offsetWidth;
			el.style.transition = `opacity ${ms}ms ease-out`;
			el.style.opacity = '0';
		}

		shake(power = 0.015, ms = 260) {
			if (BP.reducedMotion) return;
			this.stage.shake(power * 14, ms / 1000);
		}

		// confetti falling over one spot for a while
		shower(at, sec = 2, width = 1.2) {
			this.stage.every(0.07, () => this.conf.rain(at.x, at.y, at.z, 2, width), Math.round(sec / 0.07));
		}

		// a rainbow cloud that hangs about
		cloud(at, sec = 2, spread = 0.5) {
			this.stage.every(0.11, () => this.burst('smoke', {x: at.x + (Math.random() - 0.5) * spread * 2, y: at.y + (Math.random() - 0.5) * spread, z: at.z + 0.1}, 2), Math.round(sec / 0.11));
		}
	}

	Effects.PARTY = PARTY.map((c) => parseInt(c.slice(1), 16));
	BP.Effects = Effects;
})();
