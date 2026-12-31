/* Fares. Wraps the supplied model (never changed on disk) and layers, in this order, every frame:
   the clip being played > authored act > breathing, weight and gaze > feet planted, hands reaching (IK) > face.
   All face meshes get the same 15 weights, so skin, eyes, teeth and mouth can never come apart. */
(function () {
	'use strict';
	const YF = window.YF = window.YF || {}, T = window.THREE;
	const CH = ['JawOpen', 'Smile', 'Pucker', 'CheekPuff', 'BrowUp', 'BrowKnit', 'BlinkL', 'BlinkR', 'Wide', 'Chew', 'Squint', 'LookX', 'LookY', 'Frown', 'Sneer'], I = Object.fromEntries(CH.map((c, i) => [c, i]));
	const SIGNED = {Chew: 1, LookX: 1, LookY: 1}, MOUTH = ['JawOpen', 'Pucker', 'CheekPuff', 'Chew', 'Smile', 'Frown'];
	const CLIPS = ['Idle', 'Wave', 'Walk', 'Run', 'Jump', 'Dance', 'Bite', 'Chew', 'Swallow', 'Laugh', 'Sour', 'Yum', 'Shiver', 'Wink', 'Surprise', 'Sneeze', 'Clean', 'Sip', 'Full'];
	const NODES = ['Head', 'Expression', 'Eyes', 'OralCavity', 'SmileTeeth', 'Everyday', 'MouthSocket', 'HatSocket', 'BellySocket', 'LeftGrip', 'RightGrip', 'Hips', 'Spine', 'Chest', 'Neck', 'Cap', 'Chef', 'Bunny', 'Bow', 'Abaya', 'Glasses'];
	const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
	const v1 = new T.Vector3(), v2 = new T.Vector3(), v3 = new T.Vector3(), v4 = new T.Vector3(), v5 = new T.Vector3(), q1 = new T.Quaternion(), q2 = new T.Quaternion(), q3 = new T.Quaternion(), e1 = new T.Euler();

	YF.loadFares = async function () {
		if (!YF.GLB && !YF.RAW) throw Error('private/fares.v1.js is missing: run node yalla-fares/tools/pack-avatar.cjs');
		const data = YF.RAW || Uint8Array.from(atob(YF.GLB), (c) => c.charCodeAt(0)).buffer; // RAW: unlocked on the website, see lock.js
		YF.GLB = YF.RAW = null; // 14 MB we do not need twice
		return new Fares(await new T.GLTFLoader().parseAsync(data, ''));
	};

	/* ---------- mess on the face: a small mask in the face's own UV space, never the supplied picture ---------- */
	const R = {u: 0.2, v: 0.54, w: 0.62, h: 0.44}, W = 512, H = 364, GX = 62, GY = 44;
	const TYPES = {sauce: 0, crumb: 1, drop: 2};
	class Stains {
		constructor() {
			this.c = document.createElement('canvas'); this.c.width = W; this.c.height = H;
			this.x = this.c.getContext('2d', {willReadFrequently: false});
			this.map = new T.CanvasTexture(this.c); this.map.flipY = false; this.map.colorSpace = T.SRGBColorSpace; this.map.generateMipmaps = false; this.map.minFilter = T.LinearFilter;
			this.grid = [0, 1, 2].map(() => new Float32Array(GX * GY)); // how much of each kind is where: decides when he is clean
			this.sum = [0, 0, 0];
		}
		get total() { return this.sum[0] + this.sum[1] + this.sum[2]; }
		blob(u, v, r, color, type, alpha) { // r in face UV units
			const x = (u - R.u) / R.w * W, y = (v - R.v) / R.h * H, p = r / R.w * W, c = this.x, a = alpha === undefined ? 0.96 : alpha;
			const g = c.createRadialGradient(x, y, 0, x, y, p), rgb = new T.Color(color), css = (k) => 'rgba(' + [rgb.r, rgb.g, rgb.b].map((n) => Math.round(255 * new T.Color().setRGB(n, n, n).convertLinearToSRGB().r)).join() + ',' + k + ')';
			g.addColorStop(0, css(a)); g.addColorStop(0.45, css(a * 0.8)); g.addColorStop(1, css(0)); // soft: neighbours melt together, the shader cuts the edge
			c.globalCompositeOperation = 'source-over'; c.fillStyle = g; c.fillRect(x - p, y - p, 2 * p, 2 * p);
			this.each(u, v, r, (i, k) => { const G = this.grid[TYPES[type || 'sauce']], add = Math.min(1 - G[i], k * a); G[i] += add; this.sum[TYPES[type || 'sauce']] += add; });
			this.map.needsUpdate = true;
		}
		each(u, v, r, fn) {
			const gx = (u - R.u) / R.w * GX - 0.5, gy = (v - R.v) / R.h * GY - 0.5, n = Math.max(0.6, r / R.w * GX);
			for (let y = Math.max(0, Math.ceil(gy - n)); y <= Math.min(GY - 1, gy + n); y++) for (let x = Math.max(0, Math.ceil(gx - n)); x <= Math.min(GX - 1, gx + n); x++) { const d = Math.hypot(x - gx, y - gy) / n; if (d < 1) fn(y * GX + x, Math.min(1, (1 - d) * 2.2)); }
		}
		// kinds: which sorts this cloth can lift. Returns how much went away
		wipe(u, v, r, kinds) {
			let gone = 0, left = 0, had = 0;
			this.each(u, v, r, (i, k) => { for (const t of [0, 1, 2]) { const G = this.grid[t]; had += G[i]; if (!kinds || kinds.includes(t)) { const d = Math.min(G[i], k); G[i] -= d; this.sum[t] -= d; gone += d; } else left += G[i]; } });
			if (gone > 0) {
				const x = (u - R.u) / R.w * W, y = (v - R.v) / R.h * H, p = r / R.w * W, c = this.x, g = c.createRadialGradient(x, y, 0, x, y, p), a = had ? clamp(gone / had * 1.3, 0.12, 1) : 1;
				g.addColorStop(0, 'rgba(0,0,0,' + a + ')'); g.addColorStop(0.6, 'rgba(0,0,0,' + a * 0.9 + ')'); g.addColorStop(1, 'rgba(0,0,0,0)');
				c.globalCompositeOperation = 'destination-out'; c.fillStyle = g; c.fillRect(x - p, y - p, 2 * p, 2 * p); this.map.needsUpdate = true;
			}
			if (this.total < 2.2) this.clear();
			return gone;
		}
		half(side) { let s = 0; for (const G of this.grid) for (let i = 0; i < G.length; i++) if ((i % GX + 0.5) / GX * R.w + R.u > 0.514 === side > 0) s += G[i]; return s; } // side 1: his left cheek (viewer right)
		clear() { this.x.clearRect(0, 0, W, H); for (const G of this.grid) G.fill(0); this.sum = [0, 0, 0]; this.map.needsUpdate = true; }
	}

	class Fares {
		constructor(gltf) {
			this.root = gltf.scene; this.names = {};
			this.root.traverse((o) => { if (!(o.name in this.names)) this.names[o.name] = o; });
			const missing = NODES.filter((n) => !this.names[n]).concat(CLIPS.filter((n) => !gltf.animations.some((a) => a.name === n)));
			if (missing.length) throw Error('Fares.glb lacks: ' + missing.join());
			this.face = []; this.belly = [];
			this.bones = []; this.root.traverse((o) => { if (o.isBone) this.bones.push(o); });
			this.rest = this.bones.map((b) => ({q: b.quaternion.clone(), p: b.position.clone()})); this.clipQ = this.rest.map((r) => r.q.clone()); this.clipHip = new T.Vector3().copy(this.node('Hips').position);
			this.root.traverse((m) => {
				if (!m.isMesh) return;
				const d = m.morphTargetDictionary;
				if (d && d.BlinkL !== undefined) { this.face.push(m); if (CH.some((c, i) => d[c] !== i)) throw Error('unexpected face channels'); }
				if (d && d.FullBelly !== undefined) this.belly.push(m);
				if (m.isSkinnedMesh) m.frustumCulled = false; // he is always in the picture
			});
			for (const n of ['Cap', 'Chef', 'Bunny', 'Bow', 'Abaya', 'Glasses']) { this.node(n).scale.setScalar(1); this.node(n).visible = false; }
			this.mixer = new T.AnimationMixer(this.root); this.clips = {};
			for (const a of gltf.animations) {
				const f = a.tracks.find((t) => /morphTargetInfluences/.test(t.name));
				this.clips[a.name] = {dur: a.duration, face: f && f.createInterpolant(), clip: new T.AnimationClip(a.name, a.duration, a.tracks.filter((t) => !/morphTargetInfluences/.test(t.name))), legs: a.tracks.some((t) => /UpLeg/.test(t.name))};
			}
			this.idle = this.mixer.clipAction(this.clips.Idle.clip); this.idle.play();
			this.stains = new Stains(); this.skins(); this.clothes(); this.lips();
			this.cur = new Float32Array(15); this.ext = new Float32Array(15); this.goal = new Float32Array(15); // what the face shows, what the game asks for
			this.mood = {Smile: 0.12}; this.eatLock = 0; this.fullness = 0; this.wantFull = 0;
			this.act = null; this.old = null; this.clock = 0; this.blinkAt = 1.6; this.blinkN = 1; this.onCue = null;
			this.gaze = new T.Vector2(); this.gazeWant = new T.Vector2(); this.gazeSpeed = 9;
			this.arm = {L: this.limb('Left', 1), R: this.limb('Right', -1)};
			this.leg = {L: this.legOf('Left'), R: this.legOf('Right')};
			this.hipY = 0; this.lean = new T.Vector3(); this.leanWant = new T.Vector3(); this.plant = 1; this.still = false;
			this.tmp = new Float32Array(6); this.springs = [];
		}
		node(n) { return this.names[n]; }

		/* ---------- materials ---------- */
		skins() {
			const u = this.skinU = {uMess: {value: this.stains.map}, uRect: {value: new T.Vector4(R.u, R.v, R.w, R.h)}, uHat: {value: new T.Vector4(0, 1, 0, 9)}, uDirty: {value: 0}, uTongue: {value: new T.Color('#ffffff')}, uTongueBy: {value: 0}};
			const done = new Map();
			const patch = (m) => {
				if (done.has(m)) return done.get(m);
				const c = m.clone(); done.set(m, c);
				c.toneMapped = false; // the supplied portrait colour goes to the screen exactly as painted
				if (m.name === 'FaresSkin' || m.name === 'Tongue' || m.name === 'Oral') {
					const skin = m.name === 'FaresSkin';
					c.onBeforeCompile = (s) => {
						Object.assign(s.uniforms, u);
						s.vertexShader = 'varying vec3 vLoc;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLoc=position;');
						s.fragmentShader = 'varying vec3 vLoc; uniform sampler2D uMess; uniform vec4 uRect,uHat; uniform float uDirty,uTongueBy; uniform vec3 uTongue;\n' + s.fragmentShader.replace('#include <map_fragment>', skin ? [
							'if(dot(vLoc,uHat.xyz)>uHat.w)discard;',
							'#include <map_fragment>',
							'if(uDirty>.5){vec2 q=(vMapUv-uRect.xy)/uRect.zw;if(q.x>0.&&q.y>0.&&q.x<1.&&q.y<1.){vec4 s=texture2D(uMess,q);if(s.a>.01){vec2 d=vec2(1./512.,1./364.)*1.6;',
							' float hx=texture2D(uMess,q+vec2(d.x,0.)).a-texture2D(uMess,q-vec2(d.x,0.)).a,hy=texture2D(uMess,q+vec2(0.,d.y)).a-texture2D(uMess,q-vec2(0.,d.y)).a;',
							' vec3 n=normalize(vec3(-hx*1.3,hy*1.3,1.));float sh=.78+.3*dot(n,normalize(vec3(-.45,.7,.55))),sp=pow(max(0.,dot(n,normalize(vec3(-.35,.62,.72)))),26.);',
							' vec3 c=s.rgb/max(s.a,.001);diffuseColor.rgb=mix(diffuseColor.rgb*mix(1.,.86,smoothstep(0.,.35,s.a)),c*sh+sp*.42*s.a,smoothstep(.3,.52,s.a)*.97);}}}',
							// the picture's grey backdrop peeks out at the hairline: paint it hair
							'{vec3 g=diffuseColor.rgb;float l=dot(g,vec3(.33)),s=max(max(abs(g.r-g.g),abs(g.g-g.b)),abs(g.r-g.b));if(vMapUv.y<.56)diffuseColor.rgb=mix(g,vec3(.021,.014,.011),smoothstep(.0,.05,l-mix(.045,.13,smoothstep(.05,.2,vMapUv.y)))*(1.-smoothstep(.025,.06,s)));}'
						].join('\n') : '#include <map_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,uTongue,uTongueBy);');
					};
					c.customProgramCacheKey = () => 'fares' + skin;
				}
				return c;
			};
			this.node('Head').traverse((m) => { if (m.isMesh && /FaresSkin|Oral|Tongue|Ivory|Cornea|Enamel|Mouth/.test(m.material.name)) m.material = patch(m.material); });
		}
		clothes() {
			// the supplied jumper, jeans and shoes, with the shared cloth surfaces; Skin and Nail stay skin
			const how = {Knit: ['knit', 0.92], Rib: ['knit', 0.95], Denim: ['denim', 0.86], Cuff: ['denim', 0.86], Rubber: ['plain', 0.5], Suede: ['weave', 0.9], Canvas: ['weave', 0.8]};
			this.part = {};
			for (const m of this.belly) {
				if (!m.isSkinnedMesh) continue;
				const n = m.material.name; this.part[n] = m; m.castShadow = true;
				if (how[n]) { const c = m.material.color.clone(); YF.dress(m.geometry, ...how[n]); m.material = YF.stuff({bump: 0.0009, double: /Knit|Rib|Cuff/.test(n)}); m.material.color.copy(c); m.material.name = n; }
				else { m.material = m.material.clone(); m.material.side = T.FrontSide; }
			}
			const s = this.part.Skin.material; s.color.set('#f3bd9c'); s.roughness = 0.62; s.name = 'Skin'; // closer to the painted face
			this.part.Nail.material.color.set('#f7c9b0');
		}
		// two points on the lips, so food can meet the real mouth whatever shape it is in
		lips() {
			let up = [9], low = [9];
			for (const m of this.node('Expression').children) {
				const u = m.geometry.attributes.uv;
				for (let i = 0; i < u.count; i++) { const x = u.getX(i), y = u.getY(i), a = Math.hypot(x - 0.514, y - 0.806), b = Math.hypot(x - 0.514, y - 0.822); m.geometry.boundingBox || m.geometry.computeBoundingBox(); if (m.geometry.boundingBox.min.y > -0.1 && a < up[0]) up = [a, m, i]; if (m.geometry.boundingBox.min.y < -0.1 && b < low[0]) low = [b, m, i]; }
			}
			this.lip = [up, low];
		}
		mouth(out) { // live midpoint between the lips, in the world
			out.set(0, 0, 0);
			for (const [, m, i] of this.lip) {
				v4.fromBufferAttribute(m.geometry.attributes.position, i);
				const M = m.geometry.morphAttributes.position;
				for (let k = 0; k < 15; k++) { const w = this.cur[k]; if (w) v4.addScaledVector(v5.fromBufferAttribute(M[k], i), w); }
				out.add(v4);
			}
			return out.multiplyScalar(0.5).applyMatrix4(this.node('Head').matrixWorld);
		}

		/* ---------- doing things ---------- */
		// starts an act (authored) or a clip (supplied), replacing whatever he was doing. done(finished) is always called once
		do(name, o) {
			o = o || {};
			const a = YF.ACTS[name], c = this.clips[name];
			if (!a && !c) throw Error('Unknown act ' + name);
			this.stop();
			const n = this.act = {name, t: 0, dur: (a || c).dur, a, c, w: 0, cue: 0, done: o.done, speed: o.speed || 1, loop: o.loop};
			if (c) { n.play = this.mixer.clipAction(c.clip).reset(); n.play.setLoop(T.LoopRepeat, Infinity).setEffectiveTimeScale(n.speed).setEffectiveWeight(1).fadeIn(0.16).play(); }
			return n;
		}
		stop() {
			const n = this.act;
			if (!n) return;
			this.act = null; this.old = n; if (n.play) n.play.fadeOut(0.22);
			if (n.done) { const d = n.done; n.done = null; d(n.t >= n.dur); }
		}
		get doing() { return this.act ? this.act.name : null; }
		look(x, y, speed) { this.gazeWant.set(clamp(x, -1, 1), clamp(y, -1, 1)); this.gazeSpeed = speed || 9; }
		// what a hand should hold on to: a world point, or null to let go
		reach(side, p, twist, speed) { const h = this.arm[side]; h.on = !!p; if (p) h.want.copy(p); h.twist = twist || 0; h.speed = speed || 9; }
		grip(side, out) { return this.node(side === 'L' ? 'LeftGrip' : 'RightGrip').getWorldPosition(out); }
		reset() { this.stop(); this.old = null; this.ext.fill(0); this.eatLock = 0; this.look(0, 0); this.reach('L', null); this.reach('R', null); this.leanWant.set(0, 0, 0); this.stains.clear(); this.wantFull = 0; this.skinU.uTongueBy.value = 0; }

		/* ---------- limbs ---------- */
		limb(s, sign) { const g = this.node(s + 'Grip'); return {sign, a: this.node(s + 'Arm'), b: this.node(s + 'ForeArm'), c: this.node(s + 'Hand'), sh: this.node(s + 'Shoulder'), grip: g, on: false, w: 0, want: new T.Vector3(), at: new T.Vector3(sign * 0.15, 0.5, 0.1), twist: 0, tw: 0, speed: 9, goal: new T.Vector3()}; }
		legOf(s) { const c = this.node(s + 'Foot'); c.updateWorldMatrix(true, false); return {toe: this.node(s + 'ToeBase'), a: this.node(s + 'UpLeg'), b: this.node(s + 'Leg'), c, home: c.getWorldPosition(new T.Vector3())}; }
		// two-bone IK: a turns, then b, so that c lands on target. pole: the way the joint bends
		solve(a, b, c, target, pole, w) {
			a.parent.updateWorldMatrix(false, false);
			a.updateWorldMatrix(false, false);
			const A = v1.setFromMatrixPosition(a.matrixWorld), la = b.position.length(), lb = c.position.length(), dir = v2.copy(target).sub(A), d = clamp(dir.length(), Math.abs(la - lb) + 0.002, la + lb - 0.0006);
			dir.normalize();
			const x = (la * la - lb * lb + d * d) / (2 * d), y = Math.sqrt(Math.max(0, la * la - x * x));
			const side = v3.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize();
			const elbow = v4.copy(A).addScaledVector(dir, x).addScaledVector(side, y), end = v5.copy(A).addScaledVector(dir, d);
			const turn = (bone, bind, to) => {
				bone.parent.matrixWorld.decompose(v3, q1, v1); // v1 and v3 are free from here on
				const from = v1.copy(bind).normalize().applyQuaternion(q1), q = q2.setFromUnitVectors(from, to).multiply(q1);
				bone.quaternion.slerp(q3.copy(q1).invert().multiply(q), w); bone.updateWorldMatrix(false, false);
			};
			turn(a, b.position, v2.copy(elbow).sub(v1.setFromMatrixPosition(a.matrixWorld)).normalize());
			turn(b, c.position, v2.copy(end).sub(v1.setFromMatrixPosition(b.matrixWorld)).normalize());
		}

		/* ---------- one frame ---------- */
		update(dt) {
			this.clock += dt;
			const t = this.clock, bones = this.bones, hips = this.node('Hips');
			bones.forEach((b, i) => b.quaternion.copy(this.clipQ[i])); hips.position.copy(this.clipHip);
			this.mixer.update(dt);
			bones.forEach((b, i) => this.clipQ[i].copy(b.quaternion)); this.clipHip.copy(hips.position);

			// the act
			const n = this.act, g = this.goal, tmp = this.tmp;
			g.fill(0);
			for (const [k, v] of Object.entries(this.mood)) g[I[k]] += v;
			let headP = 0, headY = 0, headR = 0, spP = 0, spY = 0, spR = 0, hx = 0, hy = 0, hr = 0, heel = 0, shrug = 0, plant = 1;
			if (n) {
				n.t += dt * n.speed; n.w = Math.min(1, n.w + dt * 7);
				const at = n.loop ? n.t % n.dur : Math.min(n.t, n.dur), w = n.w, set = (i, v) => { if (this.eatLock && MOUTH.includes(CH[i])) return; g[i] = g[i] * (1 - w) + v * w; };
				if (n.c) {
					if (n.c.face) n.c.face.evaluate(at).forEach((v, i) => set(i, v));
					if (n.c.legs) plant = 0;
				} else {
					const a = n.a;
					for (const c in a.face) set(I[c], YF.keyAt(a.face[c], at));
					if (a.head) { YF.keyAt(a.head, at, tmp); headP = tmp[0]; headY = tmp[1]; headR = tmp[2]; }
					if (a.spine) { YF.keyAt(a.spine, at, tmp); spP = tmp[0]; spY = tmp[1]; spR = tmp[2]; }
					if (a.hips) { YF.keyAt(a.hips, at, tmp); hx = tmp[0]; hy = tmp[1]; hr = tmp[2]; }
					if (a.heel) heel = YF.keyAt(a.heel, at);
					if (a.shrug) shrug = YF.keyAt(a.shrug, at);
					while (a.cue && n.cue < a.cue.length && a.cue[n.cue][0] <= n.t) { const c = a.cue[n.cue++][1]; if (this.onCue) this.onCue(c); if (this.act !== n) break; }
				}
				if (this.act === n && !n.loop && n.t >= n.dur) this.stop();
			}
			// alive: breath, weight, gaze
			const calm = this.still ? 0.35 : 1, br = Math.sin(t * 1.9), sway = Math.sin(t * 0.43) * Math.sin(t * 0.171 + 1);
			this.plant = damp(this.plant, plant, 12, dt);
			this.lean.x = damp(this.lean.x, this.leanWant.x, 7, dt); this.lean.y = damp(this.lean.y, this.leanWant.y, 7, dt); this.lean.z = damp(this.lean.z, this.leanWant.z, 7, dt);
			this.gaze.x = damp(this.gaze.x, this.gazeWant.x, this.gazeSpeed, dt); this.gaze.y = damp(this.gaze.y, this.gazeWant.y, this.gazeSpeed, dt);
			const add = (b, x, y, z) => b.quaternion.multiply(q1.setFromEuler(e1.set(x, y, z)));
			hips.position.x += hx + sway * 0.007 * calm; hips.position.y += hy - 0.005; add(hips, 0, hr, 0);
			add(this.node('Spine'), spP + this.lean.x * 0.6, spY + this.lean.y * 0.4, spR - sway * 0.02 * calm);
			add(this.node('Chest'), -0.01 * br * calm + this.lean.x * 0.4, 0, 0);
			for (const s of ['L', 'R']) this.arm[s].sh.position.y = this.rest[bones.indexOf(this.arm[s].sh)].p.y + shrug + 0.0016 * br;
			add(this.node('Neck'), headP * 0.3, headY * 0.3, headR * 0.3);
			const yaw = clamp(headY * 0.7 + this.gaze.x * 0.11, -0.15, 0.15);
			add(this.node('Head'), headP * 0.7 + this.gaze.y * 0.075 + 0.008 * Math.sin(t * 0.9) * calm, yaw, headR * 0.7 + this.lean.z + 0.014 * Math.sin(t * 0.53) * calm);
			this.root.updateMatrixWorld(true);

			// feet stay where they are unless a walking, running or jumping clip moves them
			if (this.plant > 0.01) for (const s of ['L', 'R']) {
				const l = this.leg[s], to = l.goal || (l.goal = new T.Vector3()); to.copy(l.home); to.y += heel * 1.5;
				this.solve(l.a, l.b, l.c, to, v3.set(0, 0, 1).clone(), this.plant);
				l.c.parent.matrixWorld.decompose(v1, q1, v2); q1.invert(); l.c.quaternion.slerp(heel ? q1.multiply(q2.setFromEuler(e1.set(Math.asin(clamp(heel / 0.085, 0, 0.8)), 0, 0))) : q1, this.plant); if (heel) l.toe.quaternion.setFromEuler(e1.set(-Math.asin(clamp(heel / 0.085, 0, 0.8)), 0, 0)); // toes stay flat
				l.c.updateMatrixWorld(true);
			}
			// hands: the game's wish first, then the act's
			for (const s of ['L', 'R']) {
				const h = this.arm[s], k = n && n.a && n.a[s];
				let w = 0, tw = 0, speed = h.speed;
				if (h.on) { h.goal.copy(h.want); w = 1; tw = h.twist; }
				else if (k) { YF.keyAt(k, Math.min(n.t, n.dur), tmp); w = tmp[0]; h.goal.set(h.sign * tmp[1], tmp[2], tmp[3] + (n.a.belly ? this.fullness * 0.055 : 0)); tw = tmp[4]; speed = 26; }
				h.w = damp(h.w, w, h.on || k ? 12 : 7, dt); h.tw = damp(h.tw, tw, 12, dt);
				if (h.w < 0.02 && !w) { this.grip(s, h.at); continue; }
				if (w) h.at.lerp(h.goal, 1 - Math.exp(-speed * dt));
				const pole = h.pole || (h.pole = new T.Vector3()), wrist = h.wrist || (h.wrist = new T.Vector3());
				pole.set(h.sign * 0.5, -1, -0.38);
				wrist.copy(h.at);
				for (let i = 0; i < 4; i++) { // the wrist goes where it puts the grip on the point
					this.solve(h.a, h.b, h.c, wrist, pole, h.w);
					if (h.tw) { h.c.quaternion.setFromAxisAngle(v1.copy(h.c.position).normalize(), h.tw * h.sign * -1); }
					h.c.updateMatrixWorld(true);
					if (i < 3) wrist.copy(h.at).add(v1.setFromMatrixPosition(h.c.matrixWorld)).sub(v2.setFromMatrixPosition(h.grip.matrixWorld));
				}
			}
			this.features(dt, t);
			for (const s of this.springs) s(dt, this);
		}
		features(dt, t) {
			const g = this.goal, x = this.ext, c = this.cur;
			for (let i = 0; i < 15; i++) if (SIGNED[CH[i]]) g[i] += x[i]; else g[i] = Math.max(g[i], x[i]);
			g[I.LookX] += this.gaze.x * 0.78; g[I.LookY] += this.gaze.y * 0.72;
			// one eyebrow is always a little ahead of the other thought
			g[I.BrowUp] += 0.035 + 0.035 * Math.sin(t * 0.7) + Math.max(0, -this.gaze.y) * 0.25;
			// limits, so strong shapes never pile up on each other
			const jaw = clamp(g[I.JawOpen], 0, 1);
			g[I.Smile] *= 1 - 0.55 * clamp(g[I.Pucker], 0, 1); g[I.Pucker] *= 1 - 0.35 * jaw; g[I.CheekPuff] *= 1 - 0.7 * jaw; g[I.Frown] *= 1 - clamp(g[I.Smile], 0, 1); g[I.Wide] *= 1 - 0.8 * clamp(g[I.Squint], 0, 1); g[I.BrowKnit] *= 1 - 0.5 * clamp(g[I.BrowUp], 0, 1);
			for (let i = 0; i < 15; i++) {
				const lid = i === I.BlinkL || i === I.BlinkR;
				c[i] = damp(c[i], clamp(g[i], SIGNED[CH[i]] ? -1 : 0, 1), lid ? 30 : i === I.JawOpen || i === I.Chew ? 24 : i === I.LookX || i === I.LookY ? 22 : 15, dt);
			}
			// blinks: uneven, sometimes double, never through a wink
			const winking = Math.abs(g[I.BlinkL] - g[I.BlinkR]) > 0.3, d = t - this.blinkAt;
			let b = 0;
			if (d > 0) { if (winking) this.blinkAt = t + 0.6; else if (d < 0.17) b = Math.sin(Math.PI * d / 0.17); else this.blinkAt = t + (--this.blinkN > 0 ? 0.09 : ((this.blinkN = Math.random() < 0.18 ? 2 : 1), 1.7 + Math.random() * Math.random() * 5)); }
			const squeeze = c[I.Squint] * 0.62 + c[I.Smile] * 0.18, lidMax = Math.max(0, 0.988 - squeeze);
			for (const m of this.face) {
				const w = m.morphTargetInfluences;
				for (let i = 0; i < 15; i++) w[i] = c[i];
				w[I.BlinkL] = Math.min(lidMax, Math.max(c[I.BlinkL], b)); w[I.BlinkR] = Math.min(lidMax, Math.max(c[I.BlinkR], b));
				w[I.Wide] *= 1 - b; w[I.LookX] *= 1 - 0.6 * b; w[I.LookY] *= 1 - 0.6 * b;
			}
			this.fullness = damp(this.fullness, this.wantFull, 2.2, dt);
			for (const m of this.belly) m.morphTargetInfluences[0] = this.fullness;
			this.skinU.uDirty.value = this.stains.total > 0 ? 1 : 0;
			this.skinU.uTongueBy.value = Math.max(0, this.skinU.uTongueBy.value - dt * 0.07);
		}
		dispose() {
			this.stop(); this.mixer.stopAllAction(); this.mixer.uncacheRoot(this.root); this.root.removeFromParent(); this.stains.map.dispose();
			this.root.traverse((m) => { if (m.geometry) m.geometry.dispose(); if (m.material) { if (m.material.map) m.material.map.dispose(); m.material.dispose(); } if (m.skeleton) m.skeleton.dispose(); });
		}
	}
	YF.Fares = Fares; YF.CH = CH; YF.CH_I = I; YF.CLIPS = CLIPS;
})();
