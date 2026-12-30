/* Brick Builder: the places. A sunny play table (light wood, loose bricks lying around the edges) under a soft sky,
   the heap of bricks behind the title (dropped one by one onto a height map, so they stack like a real tipped-out box),
   and a little second renderer that photographs models and parts for the menus and the instruction box. */
(function () {
	'use strict';
	const BB = (window.BB = window.BB || {});
	const K = window.Kit3D;
	const T = window.THREE;
	const rand = (a, b) => a + Math.random() * (b - a);
	const pickOf = (list) => list[Math.floor(Math.random() * list.length)];
	const tones = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, new T.Color(v)]));
	const DAY = tones({top: '#58b9f5', mid: '#a8dcfb', bottom: '#fff3df', fog: '#bfe5fb'});
	const NIGHT = tones({top: '#070b2e', mid: '#1b2463', bottom: '#3a2f6e', fog: '#141a4a'});

	/* ---------- the table ---------- */
	function woodTexture() {
		return K.canvasTex(1024, 1024, (c, w, h) => {
			c.fillStyle = '#f0cf9c';
			c.fillRect(0, 0, w, h);
			// planks
			for (let i = 0; i < 6; i++) {
				const y = (i * h) / 6;
				c.fillStyle = i % 2 ? 'rgba(198,140,78,.10)' : 'rgba(255,240,210,.12)';
				c.fillRect(0, y, w, h / 6);
				c.fillStyle = 'rgba(140,86,40,.28)';
				c.fillRect(0, y, w, 2);
			}
			// grain
			for (let i = 0; i < 260; i++) {
				const y = Math.random() * h;
				c.strokeStyle = `rgba(150,96,46,${rand(0.04, 0.12)})`;
				c.lineWidth = rand(1, 3);
				c.beginPath();
				c.moveTo(0, y);
				for (let x = 0; x <= w; x += 64) c.lineTo(x, y + Math.sin(x / rand(90, 200) + i) * rand(2, 7));
				c.stroke();
			}
		});
	}

	BB.Table = class {
		constructor(stage) {
			this.stage = stage;
			const g = (this.group = new T.Group());
			const tex = woodTexture();
			tex.wrapS = tex.wrapT = T.RepeatWrapping;
			tex.repeat.set(2.2, 2.2);
			const top = new T.Mesh(new T.CylinderGeometry(30, 30, 1, 96), new T.MeshStandardMaterial({map: tex, roughness: 0.62, metalness: 0}));
			top.position.y = -0.5;
			top.receiveShadow = true;
			this.top = top;
			g.add(top);
			const rim = new T.Mesh(new T.TorusGeometry(30, 0.5, 12, 96), K.mat.matte('#d9ad6e', {rough: 0.6}));
			rim.rotation.x = Math.PI / 2;
			rim.position.y = -0.5;
			g.add(rim);
			this.sky = K.sky({top: DAY.top, mid: DAY.mid, bottom: DAY.bottom, sunDir: new T.Vector3(-0.5, 0.5, -0.6)});
			stage.scene.add(this.sky);
			stage.scene.add(g);
			stage.scene.fog = new T.Fog(DAY.fog, 60, 140);
			// the haze belongs to the far edge of the table: when the camera backs off (a tall, narrow screen) it backs off too
			stage.scene.onBeforeRender = (r, sc, cam) => {
				sc.fog.near = Math.max(60, cam.position.length() * 1.5);
				sc.fog.far = sc.fog.near + 80;
			};
		}

		// k: 0 = the sunny day, 1 = a starry night (the rocket's trip, bedtime at the house)
		night(k) {
			if (k === this.dark) return;
			this.dark = k;
			const st = this.stage;
			const u = this.sky.material.uniforms;
			['top', 'mid', 'bottom'].forEach((n) => u[n].value.copy(DAY[n]).lerp(NIGHT[n], k));
			u.sunColor.value.set('#fff6d5').multiplyScalar(1 - k);
			st.scene.fog.color.copy(DAY.fog).lerp(NIGHT.fog, k);
			st.sun.intensity = 2.6 - 1.9 * k;
			st.hemi.intensity = 1.05 - 0.55 * k;
			st.scene.environmentIntensity = 0.55 - 0.3 * k;
			if (!this.stars && k > 0) {
				const pos = [];
				for (let i = 0; i < 420; i++) pos.push(...new T.Vector3().randomDirection().multiplyScalar(130).toArray());
				const g = new T.BufferGeometry();
				g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
				this.stars = new T.Points(g, new T.PointsMaterial({color: new T.Color(3, 3, 3), size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false, toneMapped: false}));
				this.stars.frustumCulled = false;
				this.stars.renderOrder = -9;
				st.scene.add(this.stars);
			}
			if (this.stars) {
				this.stars.material.opacity = k;
				this.stars.visible = k > 0.01;
			}
		}

		// loose bricks lying around a w x d area (a real play table is never tidy)
		scatter(group, halfW, halfD, n = 26, keepOut = []) {
			const out = [];
			for (let i = 0; i < n * 4 && out.length < n; i++) {
				const a = rand(0, Math.PI * 2);
				const r = rand(1.15, 1.9);
				const x = Math.cos(a) * halfW * r;
				const z = Math.sin(a) * halfD * r;
				if (keepOut.some((k) => Math.abs(x - k.x) < k.w && Math.abs(z - k.z) < k.d)) continue;
				if (out.some((o) => Math.hypot(o.x - x, o.z - z) < 2.6)) continue;
				const p = randomPart();
				const br = BB.brick(p);
				const upside = Math.random() < 0.22;
				br.position.set(x, upside ? BB.height(p) : 0, z);
				br.rotation.set(upside ? Math.PI : 0, rand(0, Math.PI * 2), 0);
				group.add(br);
				out.push({x, z});
			}
		}
	};

	function randomPart() {
		const shapes = [
			{k: 'b', w: 2, d: 4},
			{k: 'b', w: 2, d: 4},
			{k: 'b', w: 2, d: 2},
			{k: 'b', w: 2, d: 2},
			{k: 'b', w: 1, d: 4},
			{k: 'b', w: 1, d: 2},
			{k: 'b', w: 2, d: 3},
			{k: 'b', w: 2, d: 4, h: 1},
			{k: 's', w: 2},
			{k: 'r'},
			{k: 'b', w: 1, d: 1}
		];

		return {h: 3, ...pickOf(shapes), c: pickOf(BB.FUN)};
	}
	BB.randomPart = randomPart;

	/* ---------- the heap: a box of bricks tipped out on the table ----------
	   360 bricks would be 360 things to draw (twice: once more for their shadows). Bricks of one shape are drawn together instead
	   (one instanced mesh per shape, each brick with its own colour and place), and once the heap lies still its shadows are kept
	   rather than drawn again every frame. Each brick is still its own little "holder" that tweens can move, so it can rain in and hop. */
	BB.Pile = class {
		constructor(stage, {halfW = 15, halfD = 10, count = 150, maxH = 2.2} = {}) {
			this.stage = stage;
			this.group = new T.Group();
			this.bricks = [];
			this.busy = 0;
			const shapes = new Map(); // geometry -> the bricks of that shape
			const cell = 0.5;
			const nx = Math.ceil((halfW * 2 + 6) / cell);
			const nz = Math.ceil((halfD * 2 + 6) / cell);
			const hf = new Float32Array(nx * nz);
			const ix = (x) => Math.max(0, Math.min(nx - 1, Math.round((x + halfW + 3) / cell)));
			const iz = (z) => Math.max(0, Math.min(nz - 1, Math.round((z + halfD + 3) / cell)));
			for (let n = 0; n < count; n++) {
				const p = randomPart();
				if (p.k === 'r' && Math.random() < 0.6) p.k = 'b';
				const geo = BB.brick(p).userData.mesh.geometry;
				const f = BB.foot(p);
				const H = BB.height(p);
				// lean toward the middle a bit so the heap is fuller where the title sits
				// find a spot where the heap is still low (a tipped-out box spreads out; it doesn't tower)
				let x = 0;
				let z = 0;
				let yaw = 0;
				let pts = [];
				let top = Infinity;
				for (let tries = 0; tries < 14 && top > maxH * 0.6; tries++) {
					const tx = rand(-halfW, halfW);
					const tz = rand(-halfD, halfD);
					const ty = rand(0, Math.PI * 2);
					const cs = Math.cos(ty);
					const sn = Math.sin(ty);
					const tp = [];
					for (let u = -f.w / 2; u <= f.w / 2 + 1e-6; u += 0.5) for (let v = -f.d / 2; v <= f.d / 2 + 1e-6; v += 0.5) tp.push([tx + u * cs + v * sn, tz - u * sn + v * cs]);
					let h = 0;
					tp.forEach(([px, pz]) => (h = Math.max(h, hf[iz(pz) * nx + ix(px)])));
					if (h < top) {
						top = h;
						x = tx;
						z = tz;
						yaw = ty;
						pts = tp;
					}
				}
				if (top > maxH) continue;
				const upside = Math.random() < 0.28;
				const side = !upside && Math.random() < 0.12;
				const tiltX = rand(-0.3, 0.3);
				const tiltZ = rand(-0.3, 0.3);
				let lift = H * 0.5;
				let rx = tiltX;
				let rz = tiltZ;
				if (upside) rx = Math.PI + tiltX;
				if (side) {
					rz = Math.PI / 2 + tiltZ * 0.5;
					lift = (f.w * 0.5) | 0 || 0.5;
				}
				const holder = new T.Object3D(); // never drawn itself: it carries the brick's place into its instanced mesh
				holder.position.set(x, top + lift, z);
				holder.rotation.set(rx, yaw, rz, 'YXZ');
				const restY = holder.position.y;
				pts.forEach(([px, pz]) => {
					const k = iz(pz) * nx + ix(px);
					hf[k] = Math.max(hf[k], top + (side ? lift * 2 : H) * 0.92);
				});
				holder.userData = {restY, rest: holder.rotation.clone(), part: p, delay: n, half: H / 2};
				if (!shapes.has(geo)) shapes.set(geo, []);
				shapes.get(geo).push(holder);
				this.bricks.push(holder);
			}
			const plastic = BB.plastic('#ffffff'); // each brick's own colour multiplies this white
			const tint = new T.Color();
			this.meshes = [...shapes].map(([geo, list]) => {
				const im = new T.InstancedMesh(geo, plastic, list.length);
				im.castShadow = im.receiveShadow = true;
				im.frustumCulled = false;
				list.forEach((h, i) => {
					h.userData.mesh = im;
					h.userData.index = i;
					im.setColorAt(i, tint.set(BB.COLORS[h.userData.part.c]));
				});
				im.userData.list = list;
				this.group.add(im);

				return im;
			});
			stage.world.add(this.group);
			this.sync();
			this.still(false);
		}

		// write every holder's place into its instanced mesh (the brick spins round its middle, so it hangs half its height below)
		sync() {
			const m = this._m || (this._m = new T.Matrix4());
			const off = this._o || (this._o = new T.Matrix4());
			this.bricks.forEach((h) => {
				h.updateMatrix();
				m.multiplyMatrices(h.matrix, off.makeTranslation(0, -h.userData.half, 0));
				h.userData.mesh.setMatrixAt(h.userData.index, m);
			});
			this.meshes.forEach((im) => {
				im.instanceMatrix.needsUpdate = true;
				im.boundingSphere = null; // taps are tested against where the bricks are now
			});
		}

		// lying still: the shadows are drawn once and kept
		still(yes) {
			const sm = this.stage.renderer.shadowMap;
			sm.autoUpdate = !yes;
			sm.needsUpdate = true;
		}

		update(dt) {
			if (this.busy <= 0) return;
			this.busy -= dt;
			this.sync();
			if (this.busy <= 0) this.still(true);
			else this.still(false);
		}

		// the brick under the finger
		hit(p) {
			const s = this.stage;
			const rc = this._rc || (this._rc = new T.Raycaster());
			rc.setFromCamera(new T.Vector2((p.x / s.w) * 2 - 1, -(p.y / s.h) * 2 + 1), s.camera);
			const hit = rc.intersectObjects(this.meshes, false)[0];

			return hit ? hit.object.userData.list[hit.instanceId] : null;
		}

		dispose() {
			this.still(false);
		}

		// the bricks rain down onto the table, a few at a time
		rainIn(onClick) {
			const s = this.stage;
			this.busy = 0.15 + this.bricks.length * 0.012 + 1.2;
			this.bricks.forEach((b, i) => {
				const d = b.userData;
				b.scale.setScalar(0); // not here yet
				const at = 0.15 + i * 0.012 + Math.random() * 0.1;
				s.later(at, () => {
					b.scale.setScalar(1);
					b.position.y = d.restY + rand(12, 18);
					b.rotation.set(rand(-3, 3), rand(0, 6), rand(-3, 3));
					s.tweens.to(b.position, {y: d.restY}, {duration: rand(0.45, 0.6), ease: 'bounceOut'});
					s.tweens.to(b.rotation, {x: d.rest.x, y: d.rest.y, z: d.rest.z}, {duration: 0.5, ease: 'cubicOut'});
					if (onClick && i % 3 === 0) s.later(0.32, () => onClick(i));
				});
			});

			return 0.15 + this.bricks.length * 0.012 + 0.7;
		}

		// tap a brick in the heap: it hops and spins
		hop(b) {
			const s = this.stage;
			if (b.userData.hopping) return;
			b.userData.hopping = true;
			this.busy = Math.max(this.busy, 1);
			const d = b.userData;
			s.tweens.to(b.position, {y: d.restY + 3.2}, {duration: 0.28, ease: 'quadOut'});
			s.tweens.to(b.rotation, {y: d.rest.y + Math.PI * 2}, {duration: 0.6, ease: 'cubicOut'});
			s.later(0.28, () => s.tweens.to(b.position, {y: d.restY}, {duration: 0.42, ease: 'bounceOut'}));
			s.later(0.75, () => {
				b.rotation.y = d.rest.y;
				d.hopping = false;
			});
		}
	};

	/* ---------- photos of models and parts for the menus (one small offscreen renderer) ---------- */
	BB.Photo = class {
		constructor(size = 320) {
			this.size = size;
			const r = (this.r = new T.WebGLRenderer({antialias: true, alpha: true, preserveDrawingBuffer: true}));
			r.setPixelRatio(1);
			r.setSize(size, size, false);
			r.outputColorSpace = T.SRGBColorSpace;
			r.toneMapping = T.NeutralToneMapping;
			r.toneMappingExposure = 1.05;
			const sc = (this.scene = new T.Scene());
			const pm = new T.PMREMGenerator(r);
			sc.environment = pm.fromScene(new T.RoomEnvironment(), 0.04).texture;
			sc.environmentIntensity = 0.6;
			pm.dispose();
			sc.add(new T.HemisphereLight('#ffffff', '#c8b090', 0.95));
			const sun = new T.DirectionalLight('#fff4e0', 2.4);
			sun.position.set(-5, 10, 7);
			sc.add(sun);
			this.cam = new T.PerspectiveCamera(30, 1, 0.1, 200);
			this.cache = new Map();
		}

		shoot(key, build, {dir = new T.Vector3(1, 0.95, 1.6), w = this.size, h = this.size, margin = 1.12} = {}) {
			if (this.cache.has(key)) return this.cache.get(key);
			const g = build();
			this.scene.add(g);
			this.r.setSize(w, h, false);
			const box = new T.Box3().setFromObject(g);
			const c = box.getCenter(new T.Vector3());
			const rad = box.getBoundingSphere(new T.Sphere()).radius;
			this.cam.aspect = w / h;
			const fov = (this.cam.fov * Math.PI) / 180;
			const dist = (rad * margin) / Math.sin(Math.min(fov, fov * this.cam.aspect) / 2);
			this.cam.position.copy(c).addScaledVector(dir.clone().normalize(), dist);
			this.cam.lookAt(c);
			this.cam.updateProjectionMatrix();
			this.r.render(this.scene, this.cam);
			const url = this.r.domElement.toDataURL('image/png');
			this.scene.remove(g);
			this.cache.set(key, url);

			return url;
		}

		model(m) {
			return this.shoot(`m:${m.id}`, () => BB.buildModel(m), {dir: new T.Vector3(Math.sin(m.yaw + 0.9) * 1.3, 1, Math.cos(m.yaw + 0.9) * 1.3), margin: 0.82});
		}

		part(p) {
			const key = `p:${p.k}|${p.w}|${p.d}|${p.h}|${p.c}|${p.rot || 0}`;

			return this.shoot(key, () => {
				const g = new T.Group();
				const b = BB.brick({...p, side: 1});
				g.add(b);

				return g;
			}, {dir: new T.Vector3(0.9, 1.05, 1.5), margin: 1.02, w: 220, h: 220});
		}
	};

	// a finished model as one group on its baseplate (for photos and the menu)
	BB.buildModel = function (m, {plate = true} = {}) {
		const g = new T.Group();
		const top = plate ? BB.BASE_H : 0;
		if (plate) g.add(BB.baseplate(8, 8));
		m.parts.forEach((p) => {
			const b = BB.brick(p);
			const at = BB.place(p, top);
			b.position.set(at.x, at.y, at.z);
			g.add(b);
		});

		return g;
	};
})();
