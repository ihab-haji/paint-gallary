/* Hero Brawl: the arena, a rooftop stadium at sunset.
     const arena = HB.buildArena(stage)   arena.update(dt, t)   arena.cheer(power)   arena.flash(color)
   An eight-sided stage with a glowing rim, a cheering crowd in the stands, two light towers with beams,
   the city skyline with lit windows against an orange-violet sky, drifting dust in the light.
   The fight line is z = 0, from x = -LIMIT to +LIMIT. Lighting: a warm key from the front, cool and pink rims behind. */
(function () {
	'use strict';
	const HB = (window.HB = window.HB || {});
	const K = window.Kit3D;
	const T = K.THREE;
	const F = HB.Forge;
	const TAU = Math.PI * 2;
	const LIMIT = 6.4;

	function floorTex() {
		return F.canvas(1024, 1024, (c, w, h) => {
			const cx = w / 2;
			const g = c.createRadialGradient(cx, cx, 0, cx, cx, cx);
			g.addColorStop(0, '#4a3f78');
			g.addColorStop(0.7, '#3a3163');
			g.addColorStop(1, '#262049');
			c.fillStyle = g;
			c.fillRect(0, 0, w, h);
			// floor plates
			const r = F.rnd(17);
			c.strokeStyle = 'rgba(15,10,35,.55)';
			c.lineWidth = 3;
			for (let i = 0; i <= w; i += 128) {
				c.beginPath();
				c.moveTo(i, 0);
				c.lineTo(i, h);
				c.moveTo(0, i);
				c.lineTo(w, i);
				c.stroke();
			}
			for (let i = 0; i < 2600; i++) {
				c.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},${r() * 0.05})`;
				c.fillRect(r() * w, r() * h, 2 + r() * 6, 2 + r() * 6);
			}
			// painted rings and the centre star
			c.strokeStyle = 'rgba(255,210,63,.85)';
			c.lineWidth = 10;
			c.beginPath();
			c.arc(cx, cx, cx * 0.86, 0, TAU);
			c.stroke();
			c.strokeStyle = 'rgba(255,255,255,.25)';
			c.lineWidth = 5;
			c.beginPath();
			c.arc(cx, cx, cx * 0.78, 0, TAU);
			c.stroke();
			c.beginPath();
			c.arc(cx, cx, cx * 0.3, 0, TAU);
			c.stroke();
			c.save();
			c.translate(cx, cx);
			c.fillStyle = 'rgba(255,210,63,.22)';
			c.beginPath();
			for (let i = 0; i < 10; i++) {
				const a = (i / 10) * TAU - Math.PI / 2;
				const rr = i % 2 ? cx * 0.11 : cx * 0.25;
				c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
			}
			c.closePath();
			c.fill();
			c.restore();
			// the fight line, faint
			c.fillStyle = 'rgba(255,255,255,.08)';
			c.fillRect(cx * 0.2, cx - 6, w - cx * 0.4, 12);
		});
	}

	function windowsTex() {
		const t = F.canvas(128, 256, (c, w, h) => {
			c.fillStyle = '#000';
			c.fillRect(0, 0, w, h);
			const r = F.rnd(29);
			for (let y = 6; y < h - 6; y += 14) {
				for (let x = 6; x < w - 6; x += 14) {
					if (r() < 0.42) {
						c.fillStyle = r() < 0.75 ? `rgba(255,${190 + r() * 50},${110 + r() * 60},${0.6 + r() * 0.4})` : 'rgba(150,200,255,.7)';
						c.fillRect(x, y, 8, 9);
					}
				}
			}
		});
		t.wrapS = t.wrapT = T.RepeatWrapping;

		return t;
	}

	function haloTex() {
		return F.tex.print('halo', 128, 128, (c, w) => {
			const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
			g.addColorStop(0, 'rgba(255,255,255,1)');
			g.addColorStop(0.25, 'rgba(255,255,255,.45)');
			g.addColorStop(1, 'rgba(255,255,255,0)');
			c.fillStyle = g;
			c.fillRect(0, 0, w, w);
		});
	}

	function buildArena(stage) {
		const scene = stage.scene;
		const root = new T.Group();
		stage.world.add(root);
		const r = F.rnd(41);

		/* sky, fog, light */
		scene.background = new T.Color('#c8607a');
		scene.fog = new T.Fog('#33204f', 9, 60);
		const skyDome = K.sky({top: '#1b1f5e', mid: '#ff7a59', bottom: '#ffb070', sunDir: new T.Vector3(0.15, 0.04, -1), sunColor: '#ffd79a', radius: 170});
		skyDome.material.fog = false;
		root.add(skyDome);
		const R = stage.renderer;
		R.toneMapping = T.ACESFilmicToneMapping;
		R.toneMappingExposure = 1.0;
		stage.hemi.color.set('#ffe1cf');
		stage.hemi.groundColor.set('#3b2f62');
		stage.hemi.intensity = 0.6;
		stage.sun.color.set('#ffd8ad');
		stage.sun.intensity = 3.4;
		stage.setShadowBox(9);
		stage.sun.position.set(-5, 11, 10);
		scene.environmentIntensity = 0.5;
		const rimA = new T.DirectionalLight('#86b8ff', 2.6);
		rimA.position.set(7, 6, -8);
		const rimB = new T.DirectionalLight('#ff86c4', 1.7);
		rimB.position.set(-8, 4, -7);
		root.add(rimA, rimB);
		[-1, 1].forEach((sd) => {
			const sp = new T.SpotLight('#ffe3bd', 60, 30, 0.42, 0.6, 1.6);
			sp.position.set(sd * 6, 12, 5);
			sp.target.position.set(sd * 2.5, 0, 0);
			root.add(sp, sp.target);
		});

		/* the stage: an octagon with a bevel, plates on top, a glowing rim */
		const top = new T.MeshStandardMaterial({map: floorTex(), roughness: 0.38, metalness: 0.35, color: '#9a94b8'});
		const plat = new T.Mesh(new T.CylinderGeometry(9, 9.4, 0.6, 8, 1), [new T.MeshStandardMaterial({color: '#221b40', roughness: 0.5, metalness: 0.4}), top, top]);
		plat.rotation.y = Math.PI / 8;
		plat.position.y = -0.3;
		plat.receiveShadow = true;
		root.add(plat);
		// the glowing rim
		const rimMat = new T.MeshBasicMaterial({color: '#ffd23f', toneMapped: false});
		const rim = new T.Mesh(new T.TorusGeometry(9.02, 0.07, 8, 8), rimMat);
		rim.rotation.set(Math.PI / 2, 0, Math.PI / 8);
		rim.position.y = 0.0;
		root.add(rim);
		const glowMat = new T.MeshBasicMaterial({color: '#ffb347', transparent: true, opacity: 0.35, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false});
		const glow = new T.Mesh(new T.TorusGeometry(9.05, 0.3, 8, 8), glowMat);
		glow.rotation.copy(rim.rotation);
		root.add(glow);
		// corner posts with pads in the boys' colours and green
		const postCols = ['#ff5d73', '#1fa8ff', '#5bb53d', '#ffd23f'];
		for (let i = 0; i < 8; i++) {
			const a = (i / 8) * TAU;
			const x = Math.sin(a) * 8.75;
			const z = Math.cos(a) * 8.75;
			if (z > 1) continue; // keep the front open for the camera
			const p = new T.Mesh(F.geo('post', () => new T.CylinderGeometry(0.16, 0.2, 1.6, 16)), K.mat.toy('#d9dbe8', {coat: 0.8}));
			p.position.set(x, 0.8, z);
			p.castShadow = true;
			root.add(p);
			const pad = new T.Mesh(F.geo('pad', () => new T.CapsuleGeometry(0.24, 0.5, 6, 16)), K.mat.toy(postCols[i % 4], {coat: 0.7}));
			pad.position.set(x, 1.2, z);
			root.add(pad);
		}

		/* the stands: a curved bank of seats behind the stage, full of cheering fans */
		const standMat = new T.MeshStandardMaterial({color: '#1d1838', roughness: 0.8});
		for (let row = 0; row < 5; row++) {
			const rr = 14 + row * 1.5;
			const step = new T.Mesh(new T.CylinderGeometry(rr + 1.4, rr + 1.4, 0.7 + row * 0.7, 48, 1, false, Math.PI * 0.62, Math.PI * 0.76), standMat);
			step.position.set(0, (0.7 + row * 0.7) / 2 - 0.3, 0);
			step.receiveShadow = true;
			root.add(step);
		}
		const FANS = 190;
		const body = new T.InstancedMesh(F.geo('fanBody', () => new T.CapsuleGeometry(0.26, 0.42, 4, 10)), new T.MeshStandardMaterial({roughness: 0.75}), FANS);
		const heads = new T.InstancedMesh(F.geo('fanHead', () => new T.SphereGeometry(0.22, 14, 10)), new T.MeshStandardMaterial({roughness: 0.6}), FANS);
		const arms = new T.InstancedMesh(F.geo('fanArm', () => new T.CapsuleGeometry(0.07, 0.42, 4, 8)), new T.MeshStandardMaterial({roughness: 0.6}), FANS * 2);
		const shirts = ['#ff5d73', '#1fa8ff', '#5bb53d', '#ffd23f', '#9b6bff', '#ff9417', '#ffffff', '#e84ad1'];
		const skins = ['#f1c7a8', '#d9a07c', '#a8714f', '#f6d5bd', '#8a5a3c'];
		const fans = [];
		const col = new T.Color();
		for (let i = 0; i < FANS; i++) {
			const row = i % 5;
			const a = Math.PI * 0.64 + r() * Math.PI * 0.72;
			const rr = 14.6 + row * 1.5 + r() * 0.3;
			const f = {x: Math.sin(a) * rr, z: Math.cos(a) * rr, y: 0.7 + row * 0.7 - 0.3 + 0.55, ph: r() * TAU, sp: 5 + r() * 4, amp: 0.05 + r() * 0.08};
			fans.push(f);
			body.setColorAt(i, col.set(shirts[Math.floor(r() * shirts.length)]).multiplyScalar(0.42));
			const sk = skins[Math.floor(r() * skins.length)];
			heads.setColorAt(i, col.set(sk).multiplyScalar(0.45));
			arms.setColorAt(i * 2, col.set(sk).multiplyScalar(0.45));
			arms.setColorAt(i * 2 + 1, col.set(sk).multiplyScalar(0.45));
		}
		[body, heads, arms].forEach((m) => {
			m.instanceMatrix.setUsage(T.DynamicDrawUsage);
			m.frustumCulled = false;
			root.add(m);
		});
		const m4 = new T.Matrix4();
		const q = new T.Quaternion();
		const e = new T.Euler();
		const v = new T.Vector3();
		const one = new T.Vector3(1, 1, 1);
		let excite = 0.3;
		function placeFans(t) {
			fans.forEach((f, i) => {
				const hop = Math.max(0, Math.sin(t * f.sp + f.ph)) * f.amp * (0.4 + excite * 2.2);
				const face = Math.atan2(-f.x, -f.z);
				q.setFromEuler(e.set(0, face, 0));
				body.setMatrixAt(i, m4.compose(v.set(f.x, f.y + hop, f.z), q, one));
				heads.setMatrixAt(i, m4.compose(v.set(f.x, f.y + 0.62 + hop, f.z), q, one));
				const wave = excite > 0.5 ? 2.6 + Math.sin(t * f.sp * 1.3 + f.ph) * 0.4 : 0.5 + Math.sin(t * 2 + f.ph) * 0.2;
				[-1, 1].forEach((s, k) => {
					q.setFromEuler(e.set(0, face, s * wave));
					const ox = Math.cos(face) * 0.3 * s;
					const oz = -Math.sin(face) * 0.3 * s;
					arms.setMatrixAt(i * 2 + k, m4.compose(v.set(f.x + ox, f.y + 0.35 + hop + (excite > 0.5 ? 0.2 : 0), f.z + oz), q, one));
				});
			});
			body.instanceMatrix.needsUpdate = true;
			heads.instanceMatrix.needsUpdate = true;
			arms.instanceMatrix.needsUpdate = true;
		}

		/* light towers with beams */
		const beams = [];
		[-1, 1].forEach((s) => {
			const tower = new T.Group();
			tower.position.set(s * 13.5, 0, -6);
			root.add(tower);
			const pole = new T.Mesh(new T.CylinderGeometry(0.22, 0.32, 11, 12), new T.MeshStandardMaterial({color: '#3a335e', roughness: 0.5, metalness: 0.6}));
			pole.position.y = 5.5;
			tower.add(pole);
			const head = new T.Mesh(new T.BoxGeometry(2.6, 1.4, 0.4), new T.MeshStandardMaterial({color: '#2a2448', roughness: 0.5, metalness: 0.5}));
			head.position.set(0, 11.2, 0.2);
			head.rotation.y = -s * 0.5;
			tower.add(head);
			for (let i = 0; i < 6; i++) {
				const lamp = new T.Mesh(F.geo('lamp', () => new T.CircleGeometry(0.28, 20)), new T.MeshBasicMaterial({color: '#fff6dc', toneMapped: false}));
				lamp.position.set(-0.85 + (i % 3) * 0.85, i < 3 ? 0.35 : -0.35, 0.21);
				head.add(lamp);
			}
			// a soft cone of light down onto the stage
			const halo = new T.Sprite(new T.SpriteMaterial({map: haloTex(), color: '#ffe2b0', transparent: true, opacity: 0.85, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false}));
			halo.scale.set(7, 4.5, 1);
			halo.position.set(0, 11.2, 0.6);
			tower.add(halo);
			// a banner on the pole
			const ban = new T.Mesh(new T.PlaneGeometry(1.6, 3.6, 10, 1), new T.MeshStandardMaterial({color: s < 0 ? '#ff5d73' : '#1fa8ff', side: T.DoubleSide, roughness: 0.8}));
			ban.position.set(s * -0.9, 7.2, 0.3);
			tower.add(ban);
			ban.userData.wave = true;
			beams.push(ban);
		});

		/* the city: two rows of towers with lit windows */
		const win = windowsTex();
		const cityMat = new T.MeshStandardMaterial({color: '#241a40', roughness: 0.9, emissive: '#ffffff', emissiveMap: win, emissiveIntensity: 0.5, fog: false});
		const farMat = new T.MeshStandardMaterial({color: '#4a3666', roughness: 1, emissive: '#ffffff', emissiveMap: win, emissiveIntensity: 0.25, fog: false});
		[[cityMat, 55, 85, 60], [farMat, 85, 130, 50]].forEach(([m, z0, z1, n]) => {
			const box = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), m, n);
			for (let i = 0; i < n; i++) {
				const w = 4 + r() * 6;
				const hgt = 10 + r() * (z0 > 80 ? 30 : 20);
				const x = -110 + (i / n) * 220 + r() * 4;
				const z = -(z0 + r() * (z1 - z0));
				box.setMatrixAt(i, m4.compose(v.set(x, hgt / 2 - 6, z), q.identity(), new T.Vector3(w, hgt, w)));
			}
			root.add(box);
		});
		// a few rooftop beacons blinking
		const beacons = [];
		for (let i = 0; i < 10; i++) {
			const b = new T.Mesh(F.geo('beacon', () => new T.SphereGeometry(0.4, 8, 6)), new T.MeshBasicMaterial({color: '#ff4d5e', toneMapped: false, fog: false}));
			b.position.set(-90 + i * 20 + r() * 6, 10 + r() * 18, -45 - r() * 20);
			b.userData.ph = r() * TAU;
			root.add(b);
			beacons.push(b);
		}
		// the ground round the stage (the rooftop)
		const roof = new T.Mesh(new T.CircleGeometry(60, 48), new T.MeshStandardMaterial({color: '#2c2550', roughness: 0.9}));
		roof.rotation.x = -Math.PI / 2;
		roof.position.y = -0.6;
		roof.receiveShadow = true;
		root.add(roof);

		/* dust drifting in the light */
		const DUST = 160;
		const dg = new T.BufferGeometry();
		const dp = new Float32Array(DUST * 3);
		const seeds = [];
		for (let i = 0; i < DUST; i++) {
			seeds.push([(r() - 0.5) * 22, r() * 8, -2 - r() * 8, r() * TAU]);
		}
		dg.setAttribute('position', new T.BufferAttribute(dp, 3));
		const dust = new T.Points(dg, new T.PointsMaterial({color: '#ffe9c4', size: 0.06, transparent: true, opacity: 0.55, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false}));
		dust.frustumCulled = false;
		root.add(dust);

		// a coloured flash over everything (a super move, a knockout)
		const flashLight = new T.PointLight('#ffffff', 0, 30, 1.5);
		flashLight.position.set(0, 4, 4);
		root.add(flashLight);

		return {
			root, LIMIT,
			cheer(power = 1) {
				excite = Math.min(1.5, Math.max(excite, power));
			},
			flash(color = '#ffffff', power = 30) {
				flashLight.color.set(color);
				flashLight.intensity = power;
			},
			update(dt, t) {
				excite += (0.3 - excite) * Math.min(1, dt * 0.6);
				placeFans(t);
				for (let i = 0; i < DUST; i++) {
					const s = seeds[i];
					dp[i * 3] = s[0] + Math.sin(t * 0.2 + s[3]) * 0.6;
					dp[i * 3 + 1] = ((s[1] + t * 0.12) % 8) + 0.2;
					dp[i * 3 + 2] = s[2] + Math.cos(t * 0.17 + s[3]) * 0.5;
				}
				dg.attributes.position.needsUpdate = true;
				glowMat.opacity = 0.28 + Math.sin(t * 2.2) * 0.08 + excite * 0.12;
				beacons.forEach((b) => (b.visible = Math.sin(t * 2.4 + b.userData.ph) > 0.4));
				beams.forEach((b) => {
					if (!b.userData.wave) return;
					const p = b.geometry.attributes.position;
					for (let i = 0; i < p.count; i++) {
						const x = p.getX(i);
						p.setZ(i, Math.sin(t * 3 + x * 2.5) * 0.12 * (x + 0.8));
					}
					p.needsUpdate = true;
				});
				flashLight.intensity *= Math.exp(-dt * 7);
			}
		};
	}

	HB.LIMIT = LIMIT;
	HB.buildArena = buildArena;
})();
