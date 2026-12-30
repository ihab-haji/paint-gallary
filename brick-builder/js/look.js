/* Brick Builder: the look. Everything between "the game knows where each brick is" and the picture on the screen:
   - instancing: every solid brick of one shape and colour is drawn in a single call, wherever the game put it. The game's own brick
     objects stay exactly as they are (they are still what is dragged, tapped and tweened); they are just no longer drawn one by one
   - procedural PBR maps: the table's grain as a normal map and a roughness map, a faint moulding grain in the plastic's gloss
   - planar reflections: the lacquered table and the water mirror what stands on them
   - emissive bloom: what glows (stars, lamps, flames, glints on the plastic) spills light
   - light you can see in the air: sun shafts with dust drifting in them, and the beams of a toy's headlights (soft shapes of light
     that fade with distance and angle, not fog marched ray by ray: that would cost a phone several times the whole rest of the picture)
   - colour grading and a soft dark edge
   Every step costs drawing time, so the look steps down by itself on a device that can't keep up:
   2 = all of it, 1 = no reflections, 0 = straight to the screen. Instancing stays at every level: it only ever saves work. */
(function () {
	'use strict';
	const BB = window.BB;
	const T = window.THREE;
	const V3 = () => new T.Vector3();

	// one black, see-through pixel: what the mirror shows while it is being painted, or when reflections are off
	const BLACK = new T.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
	BLACK.needsUpdate = true;
	const REFL = {map: {value: BLACK}, matrix: {value: new T.Matrix4()}, on: {value: 0}, time: {value: 0}};

	const VERT = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
	const pass = (fragmentShader, uniforms, extra = {}) => new T.ShaderMaterial({vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...extra});
	const NOISE = `
		float bbHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
		float bbNoise(vec3 x) {
			vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
			return mix(mix(mix(bbHash(i), bbHash(i + vec3(1, 0, 0)), f.x), mix(bbHash(i + vec3(0, 1, 0)), bbHash(i + vec3(1, 1, 0)), f.x), f.y),
				mix(mix(bbHash(i + vec3(0, 0, 1)), bbHash(i + vec3(1, 0, 1)), f.x), mix(bbHash(i + vec3(0, 1, 1)), bbHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
		}`;

	// light added on top of the picture. It leaves the fourth channel alone: that one says what glows (see Look.glow)
	const LIGHT = {transparent: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor, depthWrite: false, fog: false};

	// bright parts only, at half size (the soft knee keeps the edge of the glow from popping)
	const PRE = `uniform sampler2D tMap; uniform vec2 uTexel; uniform float uThr; uniform float uKnee; varying vec2 vUv;
		void main() {
			vec4 t = (texture2D(tMap, vUv + uTexel * vec2(-0.5, -0.5)) + texture2D(tMap, vUv + uTexel * vec2(0.5, -0.5)) + texture2D(tMap, vUv + uTexel * vec2(-0.5, 0.5)) + texture2D(tMap, vUv + uTexel * vec2(0.5, 0.5))) * 0.25;
			vec3 c = clamp(t.rgb, 0.0, 12.0);
			float b = max(c.r, max(c.g, c.b));
			float s = clamp(b - uThr + uKnee, 0.0, 2.0 * uKnee);
			s = s * s / (4.0 * uKnee + 0.0001);
			// what is brighter than the threshold glows, and so does what a material marked as glowing (fourth channel above 1)
			gl_FragColor = vec4(c * max(max(s, b - uThr) / max(b, 0.0001), clamp(t.a - 1.0, 0.0, 2.0)), 1.0);
		}`;
	const DOWN = `uniform sampler2D tMap; uniform vec2 uTexel; varying vec2 vUv;
		void main() {
			vec4 s = texture2D(tMap, vUv) * 4.0;
			s += texture2D(tMap, vUv - uTexel); s += texture2D(tMap, vUv + uTexel);
			s += texture2D(tMap, vUv + vec2(uTexel.x, -uTexel.y)); s += texture2D(tMap, vUv - vec2(uTexel.x, -uTexel.y));
			gl_FragColor = s / 8.0;
		}`;
	const UP = `uniform sampler2D tMap; uniform sampler2D tAdd; uniform vec2 uTexel; varying vec2 vUv;
		void main() {
			vec2 h = uTexel;
			vec4 s = texture2D(tMap, vUv + vec2(-h.x * 2.0, 0.0)) + texture2D(tMap, vUv + vec2(0.0, h.y * 2.0)) + texture2D(tMap, vUv + vec2(h.x * 2.0, 0.0)) + texture2D(tMap, vUv + vec2(0.0, -h.y * 2.0));
			s += (texture2D(tMap, vUv + vec2(-h.x, h.y)) + texture2D(tMap, vUv + vec2(h.x, h.y)) + texture2D(tMap, vUv + vec2(h.x, -h.y)) + texture2D(tMap, vUv + vec2(-h.x, -h.y))) * 2.0;
			gl_FragColor = s / 12.0 + texture2D(tAdd, vUv);
		}`;
	// the finished picture: the glow goes on, the light is squeezed into what a screen can show, then the grade
	const OUT = `uniform sampler2D tScene; uniform sampler2D tBloom; uniform float uBloom; uniform float uNight; uniform float uAspect; varying vec2 vUv;
		void main() {
			vec3 c = texture2D(tScene, vUv).rgb + texture2D(tBloom, vUv).rgb * uBloom;
			gl_FragColor = vec4(c, 1.0);
			#include <tonemapping_fragment>
			#include <colorspace_fragment>
			c = clamp(gl_FragColor.rgb, 0.0, 1.0);
			float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
			c = mix(vec3(l), c, 1.08); // a little more colour
			c = clamp(c, 0.0, 1.0);
			c = mix(c, c * c * (3.0 - 2.0 * c), 0.14); // a little more depth: an S curve, black stays black and white stays white
			c += 4.0 * l * (1.0 - l) * mix(vec3(-0.004, 0.0, 0.016), vec3(0.016, 0.006, -0.012), l); // cool shadows, warm lights, in the middle tones only
			c *= mix(vec3(1.0), vec3(0.84, 0.92, 1.12), uNight * 0.6); // night is blue
			vec2 q = (vUv - 0.5) * vec2(min(uAspect, 1.6), 1.0);
			c *= 1.0 - 0.15 * smoothstep(0.5, 1.05, length(q) * 1.25); // the soft dark edge
			c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0; // a grain of noise: no bands in the sky
			gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
		}`;

	const Look = (BB.Look = class {
		constructor(stage, table) {
			this.stage = stage;
			this.table = table;
			const r = stage.renderer;
			const q = /[?&]look=(\d)/.exec(location.search);
			this.level = q ? Number(q[1]) : 2;
			// the glow needs a picture that can hold light brighter than white
			this.hdr = r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float');
			this.buckets = new Map();
			this.inst = new T.Group();
			this.inst.raycast = () => {};
			stage.scene.add(this.inst);
			this.tri = new T.Mesh(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)));
			this.tri.frustumCulled = false;
			this.flat = new T.Camera();
			const tex = () => ({value: null});
			const v2 = () => ({value: new T.Vector2()});
			this.mPre = pass(PRE, {tMap: tex(), uTexel: v2(), uThr: {value: 1.9}, uKnee: {value: 0.5}});
			this.mDown = pass(DOWN, {tMap: tex(), uTexel: v2()});
			this.mUp = pass(UP, {tMap: tex(), tAdd: tex(), uTexel: v2()});
			this.mOut = pass(OUT, {tScene: tex(), tBloom: tex(), uBloom: {value: 0.5}, uNight: {value: 0}, uAspect: {value: 1}}, {toneMapped: true});
			this.vcam = new T.PerspectiveCamera();
			this.plane = new T.Plane();
			this.yUp = new T.Vector3(0, 1, 0);
			this.clip = new T.Vector4();
			this.q = new T.Vector4();
			this.px = new T.Vector2();
			this.clear = new T.Color();
			this.t0 = performance.now();
			this.acc = this.n = 0;

			// the table: real wood has grain you can feel and a lacquer that mirrors
			Look.wood(table.top.material);
			Look.reflective(table.top.material, 0.3);
			// its sky is written as screen colours; in the bright picture it has to be written as light
			const sky = table.sky.material;
			sky.uniforms.bbLin = {value: 0};
			sky.fragmentShader = 'uniform float bbLin;\n' + sky.fragmentShader.replace('gl_FragColor = vec4(c, 1.0);', 'gl_FragColor = vec4(mix(c, pow(max(c, 0.0), vec3(2.2)), bbLin), 1.0);');
			sky.needsUpdate = true;

			// sunlight in soft shafts with dust drifting in them. They come in from the sun's side and land beside the build plate, never on it
			this.sunDir = stage.sun.position.clone().normalize();
			this.shaftMat = new T.ShaderMaterial({
				uniforms: {uColor: {value: new T.Color('#fff0c4')}, uPower: {value: 0}, uTime: {value: 0}},
				vertexShader: 'varying vec2 vUv; varying float vFar; void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vFar = -mv.z; gl_Position = projectionMatrix * mv; }',
				fragmentShader: `uniform vec3 uColor; uniform float uPower; uniform float uTime; varying vec2 vUv; varying float vFar;
					void main() {
						float e = sin(vUv.x * 3.14159);
						float band = 0.72 + 0.28 * sin(vUv.x * 11.0 + sin(uTime * 0.2 + vUv.x * 4.0) * 1.2);
						float a = e * e * band * smoothstep(0.0, 0.05, vUv.y) * (1.0 - smoothstep(0.25, 1.0, vUv.y)) * smoothstep(6.0, 18.0, vFar); // nothing right in front of the lens
						gl_FragColor = vec4(uColor * a * uPower, 1.0);
						#include <tonemapping_fragment>
						#include <colorspace_fragment>
					}`,
				side: T.DoubleSide, ...LIGHT
			});
			this.shafts = new T.Group();
			const plane = new T.PlaneGeometry(1, 1).translate(0, 0.5, 0);
			const SHAFTS = [[-12, -9, 5.5], [-17.5, -1, 4.5], [-6.5, -15.5, 6.5]];
			SHAFTS.forEach(([x, z, w]) => {
				const m = new T.Mesh(plane, this.shaftMat);
				m.userData = {foot: new T.Vector3(x, 0.02, z), w};
				m.matrixAutoUpdate = false;
				m.frustumCulled = false;
				m.renderOrder = 5;
				this.shafts.add(m);
			});
			// the dust: specks around each shaft's middle line, drifting and catching the light
			const N = 26 * SHAFTS.length;
			const at = new Float32Array(N * 3);
			const seed = new Float32Array(N);
			const sideA = V3().crossVectors(this.sunDir, V3().set(0, 0, 1)).normalize();
			const sideB = V3().crossVectors(this.sunDir, sideA);
			for (let i = 0; i < N; i++) {
				const [x, z, w] = SHAFTS[i % SHAFTS.length];
				const turn = Math.random() * Math.PI * 2;
				const far = Math.sqrt(Math.random()) * w * 0.42;
				V3().set(x, 0.3, z).addScaledVector(this.sunDir, 0.5 + Math.random() * 11).addScaledVector(sideA, Math.cos(turn) * far).addScaledVector(sideB, Math.sin(turn) * far).toArray(at, i * 3);
				seed[i] = Math.random();
			}
			this.dustMat = new T.ShaderMaterial({
				uniforms: {uColor: {value: new T.Color('#fff4d6')}, uPower: {value: 0}, uTime: {value: 0}, uScale: {value: 1000}},
				vertexShader: `uniform float uTime; uniform float uScale; attribute float seed; varying float vA;
					void main() {
						vec3 p = position + vec3(sin(uTime * 0.21 + seed * 40.0), sin(uTime * 0.16 + seed * 71.0), cos(uTime * 0.19 + seed * 23.0)) * 0.5;
						vec4 mv = modelViewMatrix * vec4(p, 1.0);
						vA = (0.4 + 0.6 * sin(uTime * (0.7 + seed) + seed * 90.0)) * smoothstep(5.0, 14.0, -mv.z);
						gl_PointSize = (0.07 + 0.07 * seed) * uScale / -mv.z;
						gl_Position = projectionMatrix * mv;
					}`,
				fragmentShader: `uniform vec3 uColor; uniform float uPower; varying float vA;
					void main() {
						float a = smoothstep(0.5, 0.08, length(gl_PointCoord - 0.5)) * max(vA, 0.0) * uPower;
						gl_FragColor = vec4(uColor * a, 1.0);
						#include <tonemapping_fragment>
						#include <colorspace_fragment>
					}`,
				...LIGHT
			});
			const dust = new T.Points(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(at, 3)).setAttribute('seed', new T.BufferAttribute(seed, 1)), this.dustMat);
			dust.frustumCulled = false;
			dust.renderOrder = 6;
			this.shafts.add(dust);
			stage.scene.add(this.shafts);

			r.info.autoReset = false;
			stage.draw = () => this.render();
		}

		/* ---------- instancing ---------- */
		sync() {
			const sc = this.stage.scene;
			sc.updateMatrixWorld();
			this.buckets.forEach((b) => (b.n = 0));
			const visit = (o) => {
				if (!o.visible || o === this.inst) return;
				if (o.isMesh && !o.isInstancedMesh && o.geometry.userData.brick) {
					const m = o.material;
					// see-through bricks keep their own draw (they have to be sorted back to front)
					const solid = !m.transparent;
					o.layers.mask = solid ? 2 : 1;
					if (solid) this.put(o, m);
				}
				const ch = o.children;
				for (let i = 0; i < ch.length; i++) visit(ch[i]);
			};
			visit(sc);
			this.buckets.forEach((b, key) => {
				b.im.count = b.n;
				b.im.visible = b.n > 0;
				b.im.instanceMatrix.needsUpdate = true;
				b.idle = b.n ? 0 : b.idle + 1;
				if (b.idle > 900) {
					// a shape and colour nobody has used for a while
					this.inst.remove(b.im);
					b.im.dispose();
					this.buckets.delete(key);
				}
			});
		}

		put(o, m) {
			const key = o.geometry.id + '|' + m.id + (o.castShadow ? 'c' : '') + (o.receiveShadow ? 'r' : '');
			let b = this.buckets.get(key);
			if (!b || b.n === b.cap) {
				const cap = b ? b.cap * 2 : 16;
				const im = new T.InstancedMesh(o.geometry, m, cap);
				im.instanceMatrix.setUsage(T.DynamicDrawUsage);
				im.frustumCulled = false;
				im.raycast = () => {};
				if (b) {
					im.instanceMatrix.array.set(b.im.instanceMatrix.array);
					this.inst.remove(b.im);
					b.im.dispose();
				}
				this.inst.add(im);
				b = {im, cap, n: b ? b.n : 0, idle: 0};
				this.buckets.set(key, b);
			}
			b.im.instanceMatrix.array.set(o.matrixWorld.elements, b.n * 16);
			b.im.castShadow = o.castShadow;
			b.im.receiveShadow = o.receiveShadow;
			b.n++;
		}

		/* ---------- the picture ---------- */
		size(w, h) {
			[this.rtScene, this.rtMirror, ...(this.down || []), ...(this.up || [])].forEach((t) => t && t.dispose());
			this.w = w;
			this.h = h;
			const bright = {type: T.HalfFloatType, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false};
			// smooth edges: 4 samples, or 2 where the screen is already very dense
			this.rtScene = new T.WebGLRenderTarget(w, h, {...bright, depthBuffer: true, samples: w * h > 2.4e6 ? 2 : 4});
			this.down = [];
			this.up = [];
			let dw = w;
			let dh = h;
			for (let i = 0; i < 4; i++) {
				dw = Math.max(2, dw >> 1);
				dh = Math.max(2, dh >> 1);
				this.down.push(new T.WebGLRenderTarget(dw, dh, bright));
				if (i < 3) this.up.push(new T.WebGLRenderTarget(dw, dh, bright));
			}
			this.rtMirror = new T.WebGLRenderTarget(Math.max(2, w >> 1), Math.max(2, h >> 1), {minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false});
		}

		blit(mat, target, set) {
			Object.keys(set).forEach((k) => {
				const u = mat.uniforms[k];
				if (u.value && u.value.isVector2) u.value.copy(set[k]);
				else u.value = set[k];
			});
			this.tri.material = mat;
			this.stage.renderer.setRenderTarget(target);
			this.stage.renderer.render(this.tri, this.flat);
		}

		// the scene as the table top sees it: from below, upside down, without the table itself
		mirror() {
			const st = this.stage;
			const r = st.renderer;
			const cam = st.camera;
			const v = this.vcam;
			const at = V3().setFromMatrixPosition(cam.matrixWorld);
			const rot = new T.Matrix4().extractRotation(cam.matrixWorld);
			const to = V3().set(0, 0, -1).applyMatrix4(rot).add(at);
			v.position.set(at.x, -at.y, at.z);
			v.up.set(0, 1, 0).applyMatrix4(rot);
			v.up.y *= -1;
			v.lookAt(to.x, -to.y, to.z);
			v.projectionMatrix.copy(cam.projectionMatrix);
			v.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
			v.updateMatrixWorld();
			REFL.matrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);
			// nothing below the table shows in the mirror (a boat's hull under water, the tray's rim): the mirror camera's near side is the table itself
			// (Eric Lengyel's oblique near plane, as in three's own Reflector)
			const pl = this.plane.set(this.yUp, -0.03).applyMatrix4(v.matrixWorldInverse);
			const e = v.projectionMatrix.elements;
			const c = this.clip.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant);
			const q = this.q.set((Math.sign(c.x) + e[8]) / e[0], (Math.sign(c.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
			c.multiplyScalar(2 / c.dot(q));
			e[2] = c.x;
			e[6] = c.y;
			e[10] = c.z + 1;
			e[14] = c.w;
			const hidden = [this.table.group, this.table.sky, this.table.stars, this.shafts].filter((o) => o && o.visible);
			hidden.forEach((o) => (o.visible = false));
			const bg = st.scene.background;
			st.scene.background = null;
			// the shadows are this frame's own: painted once, by the main picture
			const sm = r.shadowMap;
			const auto = sm.autoUpdate;
			const need = sm.needsUpdate;
			sm.autoUpdate = sm.needsUpdate = false;
			const alpha = r.getClearAlpha();
			r.getClearColor(this.clear);
			r.setClearColor(0x000000, 0);
			REFL.map.value = BLACK; // nothing may read the mirror while it is painted
			r.setRenderTarget(this.rtMirror);
			r.render(st.scene, v);
			REFL.map.value = this.rtMirror.texture;
			r.setClearColor(this.clear, alpha);
			sm.autoUpdate = auto;
			sm.needsUpdate = need;
			st.scene.background = bg;
			hidden.forEach((o) => (o.visible = true));
		}

		// a device that can't keep up gets a lighter look, one step at a time (never back up: no flickering between looks)
		watch() {
			const now = performance.now();
			const dt = now - this.t0;
			this.t0 = now;
			if (dt > 250 || this.stage.fpsNow < this.stage.fps) return void (this.acc = this.n = 0); // resting on purpose
			this.acc += dt;
			if (++this.n < 90) return;
			const slow = this.acc / this.n > 1250 / this.stage.fps;
			this.acc = this.n = 0;
			if (slow && this.level > 0) this.level--;
		}

		// light added to the finished screen colours counts for far more than light added before the squeeze: the plain picture gets a fraction
		lights(post, night) {
			this.shaftMat.uniforms.uPower.value = (post ? 0.34 : 0.02) * (1 - night);
			this.dustMat.uniforms.uPower.value = (post ? 1.1 : 0.1) * (1 - night);
			BEAM.power.value = post ? 0.5 : 0.05;
			this.table.sky.material.uniforms.bbLin.value = post ? 1 : 0; // the sky is written as light for the full picture, as screen colours for the plain one
		}

		render() {
			const st = this.stage;
			const r = st.renderer;
			try {
				this.sync();
				st.scene.matrixWorldAutoUpdate = false; // sync() has just placed everything: the two pictures below need not do it again
				this.watch();
				r.info.reset();
				const night = this.table.dark || 0;
				const post = this.level >= 1 && this.hdr;
				const cam = st.camera;
				cam.updateMatrixWorld();
				// the shafts stand along the sun's rays and turn their flat side to the camera
				const eye = V3().setFromMatrixPosition(cam.matrixWorld);
				this.shafts.visible = night < 0.95;
				this.lights(post, night);
				this.dustMat.uniforms.uScale.value = (r.domElement.height * 0.5) / Math.tan((cam.fov * Math.PI) / 360);
				this.shaftMat.uniforms.uTime.value = this.dustMat.uniforms.uTime.value = REFL.time.value = st.time;
				this.shafts.children.forEach((m) => {
					if (!m.isMesh) return;
					const side = V3().crossVectors(this.sunDir, V3().subVectors(eye, m.userData.foot)).normalize();
					m.matrix.makeBasis(side.clone().multiplyScalar(m.userData.w), this.sunDir.clone().multiplyScalar(30), V3().crossVectors(side, this.sunDir)).setPosition(m.userData.foot);
					m.matrixWorldNeedsUpdate = true;
				});
				if (!post) {
					REFL.on.value = 0;
					r.setRenderTarget(null);

					return void r.render(st.scene, cam);
				}
				r.getDrawingBufferSize(this.px);
				if (this.px.x !== this.w || this.px.y !== this.h) this.size(this.px.x, this.px.y);
				REFL.on.value = this.level >= 2 && eye.y > 0.5 ? 1 : 0;
				if (REFL.on.value) this.mirror();
				r.setRenderTarget(this.rtScene);
				r.render(st.scene, cam);
				// the glow: bright parts, shrunk four times, then grown back and added up
				const texel = (t) => this.px.set(1 / t.width, 1 / t.height);
				this.blit(this.mPre, this.down[0], {tMap: this.rtScene.texture, uTexel: texel(this.rtScene)});
				for (let i = 1; i < this.down.length; i++) this.blit(this.mDown, this.down[i], {tMap: this.down[i - 1].texture, uTexel: texel(this.down[i - 1])});
				let src = this.down[this.down.length - 1];
				for (let i = this.up.length - 1; i >= 0; i--) {
					this.blit(this.mUp, this.up[i], {tMap: src.texture, tAdd: this.down[i].texture, uTexel: texel(src)});
					src = this.up[i];
				}
				this.mOut.uniforms.uNight.value = night;
				this.mOut.uniforms.uAspect.value = this.w / this.h;
				this.blit(this.mOut, null, {tScene: this.rtScene.texture, tBloom: src.texture});
			} catch (err) {
				// whatever went wrong, the game goes on with the plain picture
				console.error('look: back to the plain picture', err);
				st.draw = null;
				r.info.autoReset = true;
				r.setRenderTarget(null);
				REFL.on.value = 0;
				this.lights(false, this.table.dark || 0);
				st.scene.remove(this.inst, this.shafts);
				st.scene.traverse((o) => o.layers.mask === 2 && (o.layers.mask = 1));
			} finally {
				st.scene.matrixWorldAutoUpdate = true;
			}
		}
	});

	/* ---------- materials ---------- */
	// a solid thing that glows in its own colour (a gold star stays gold: it does not have to be whiter than white to shine).
	// k: how much of its colour spills over as glow
	Look.glow = function (m, k = 1) {
		m.onBeforeCompile = (sh) => {
			sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a = ' + (1 + k).toFixed(2) + ';');
		};
		m.customProgramCacheKey = () => 'bbGlow' + k;

		return m;
	};

	// moulded plastic is never perfectly even: the gloss wanders a little across each brick
	Look.plastic = function (m) {
		m.onBeforeCompile = (sh) => {
			sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBBp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBBp = position;');
			sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBBp;\n' + NOISE)
				.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + (bbNoise(vBBp * 5.0) - 0.5) * 0.09, 0.05, 1.0);');
		};
		m.customProgramCacheKey = () => 'bbPlastic';
	};

	// a surface lying flat on the table that mirrors what stands on it (strength: 0 = not at all, 1 = a mirror; ripple: water moves, wood does not)
	Look.reflective = function (m, strength = 0.3, ripple = 0) {
		m.onBeforeCompile = (sh) => {
			Object.assign(sh.uniforms, {bbReflMap: REFL.map, bbReflM: REFL.matrix, bbReflOn: REFL.on, bbTime: REFL.time, bbRefl: {value: strength}, bbRipple: {value: ripple}});
			sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 bbReflM;\nvarying vec4 vBBr;\nvarying vec2 vBBw;')
				.replace('#include <project_vertex>', '#include <project_vertex>\nvec4 bbW = modelMatrix * vec4(transformed, 1.0);\nvBBw = bbW.xz;\nvBBr = bbReflM * bbW;');
			sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D bbReflMap;\nuniform float bbRefl;\nuniform float bbReflOn;\nuniform float bbRipple;\nuniform float bbTime;\nvarying vec4 vBBr;\nvarying vec2 vBBw;')
				.replace('#include <opaque_fragment>', `{
					vec2 bbUv = vBBr.xy / vBBr.w;
					bbUv += bbRipple * vec2(sin(vBBw.y * 2.3 + bbTime * 1.6) + sin(vBBw.x * 1.7 - bbTime * 1.1), cos(vBBw.x * 2.9 + bbTime * 1.3)) * 0.0035;
					vec2 bbO = vec2(0.0025, 0.004) * (1.0 - bbRipple * 0.8); // lacquer blurs, water only ripples
					vec4 bbC = texture2D(bbReflMap, bbUv) * 0.4 + (texture2D(bbReflMap, bbUv + bbO) + texture2D(bbReflMap, bbUv - bbO) + texture2D(bbReflMap, bbUv + vec2(bbO.x, -bbO.y)) + texture2D(bbReflMap, bbUv - vec2(bbO.x, -bbO.y))) * 0.15;
					float bbF = min(1.0, bbRefl * (0.45 + 0.55 * pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 3.0))) * bbReflOn;
					outgoingLight = outgoingLight * (1.0 - saturate(bbC.a) * bbF) + bbC.rgb * bbF;
				}
				#include <opaque_fragment>`);
		};
		m.customProgramCacheKey = () => 'bbRefl';
		m.needsUpdate = true;

		return m;
	};

	// the wood's picture, read as a surface: dark grain lies lower (a normal map) and is duller (a roughness map)
	Look.wood = function (m) {
		const n = 512;
		const cv = document.createElement('canvas');
		cv.width = cv.height = n;
		const c = cv.getContext('2d', {willReadFrequently: true});
		c.drawImage(m.map.image, 0, 0, n, n);
		const d = c.getImageData(0, 0, n, n).data;
		const h = new Float32Array(n * n);
		for (let i = 0; i < n * n; i++) h[i] = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255;
		const at = (x, y) => h[((y + n) % n) * n + ((x + n) % n)];
		const normal = new Uint8Array(n * n * 4);
		const rough = new Uint8Array(n * n * 4);
		for (let y = 0; y < n; y++) {
			for (let x = 0; x < n; x++) {
				const dx = (at(x + 1, y) - at(x - 1, y)) * 7;
				const dy = (at(x, y + 1) - at(x, y - 1)) * 7;
				const l = Math.hypot(dx, dy, 1);
				const i = ((n - 1 - y) * n + x) * 4; // the picture's top row is the texture's last
				normal[i] = (-dx / l * 0.5 + 0.5) * 255;
				normal[i + 1] = (dy / l * 0.5 + 0.5) * 255;
				normal[i + 2] = (1 / l * 0.5 + 0.5) * 255;
				normal[i + 3] = rough[i + 3] = 255;
				rough[i + 1] = Math.min(0.95, Math.max(0.5, 0.6 + (0.8 - at(x, y)) * 1.8)) * 255; // green is where the roughness is read
			}
		}
		const tex = (data) => {
			const t = new T.DataTexture(data, n, n, T.RGBAFormat);
			t.wrapS = t.wrapT = T.RepeatWrapping;
			t.repeat.copy(m.map.repeat);
			t.minFilter = T.LinearMipmapLinearFilter;
			t.magFilter = T.LinearFilter;
			t.generateMipmaps = true;
			t.anisotropy = 4;
			t.needsUpdate = true;

			return t;
		};
		m.normalMap = tex(normal);
		m.normalScale.set(0.55, 0.55);
		m.roughnessMap = tex(rough);
		m.roughness = 1;
		m.needsUpdate = true;
	};

	/* ---------- light you can see ---------- */
	// a cone of light from the origin along +x: brightest where you look through most of it, fading with distance
	const BEAM = {power: {value: 0.5}};
	let beamMat = null;
	let lampGeo = null;
	let lampMat = null;
	const beamGeo = new Map();
	// made once and used by every toy: the stage must not throw it away with a toy
	const keep = (x) => {
		x.userData.shared = true;

		return x;
	};
	Look.beam = function (len, r0, r1) {
		beamMat = beamMat || new T.ShaderMaterial({
			uniforms: {uColor: {value: new T.Color('#fff1c2')}, uPower: BEAM.power},
			vertexShader: 'varying vec3 vN; varying vec3 vV; varying float vT; void main() { vT = uv.y; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
			fragmentShader: 'uniform vec3 uColor; uniform float uPower; varying vec3 vN; varying vec3 vV; varying float vT; void main() { float rim = abs(dot(normalize(vN), normalize(vV))); float far = max(0.0, 1.0 - vT); float a = rim * rim * far * sqrt(far) * uPower; gl_FragColor = vec4(uColor * a, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
			side: T.DoubleSide, ...LIGHT
		});
		beamMat.userData.shared = true;
		const key = len + '|' + r0 + '|' + r1;
		if (!beamGeo.has(key)) beamGeo.set(key, keep(new T.CylinderGeometry(r1, r0, len, 20, 1, true).translate(0, len / 2, 0).rotateZ(-Math.PI / 2)));

		return new T.Mesh(beamGeo.get(key), beamMat);
	};

	// headlights for a toy that drives: lamps on the lowest brick that reaches its front (+x), each with a beam. kids = its bricks, in body
	Look.headlights = function (body, kids) {
		let best = null;
		let front = -Infinity;
		kids.forEach((k) => {
			const p = k.userData.part;
			if (p.k === 'wheel') return;
			const x = k.position.x + BB.foot(p).w / 2;
			if (x > front + 0.01 || (Math.abs(x - front) <= 0.01 && k.position.y < best.position.y)) {
				front = x;
				best = k;
			}
		});
		if (!best) return null;
		const f = BB.foot(best.userData.part);
		const g = new T.Group();
		lampMat = lampMat || keep(new T.MeshBasicMaterial({color: new T.Color(3.4, 3, 2)})); // brighter than white: it glows
		lampGeo = lampGeo || keep(new T.CircleGeometry(0.2, 18).rotateY(Math.PI / 2));
		(f.d >= 2 ? [-(f.d / 2 - 0.42), f.d / 2 - 0.42] : [0]).forEach((z) => {
			const disc = new T.Mesh(lampGeo, lampMat);
			const beam = Look.beam(7, 0.18, 1.5);
			beam.rotation.z = -0.1;
			const one = new T.Group();
			one.add(disc, beam);
			one.position.set(front + 0.025, best.position.y + BB.height(best.userData.part) * 0.5, best.position.z + z);
			g.add(one);
		});
		body.add(g);

		return g;
	};
})();
