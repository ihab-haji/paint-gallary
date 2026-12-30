/* Kitty Chase — KC.Town: draws the modelled town (assets3d/*.js, authored in tools/blender/kit).
   One BatchedMesh per material: every house, lamp and crate is a row in it (matrix, two paint colours, which detail level to draw), so a whole
   street is a handful of draw calls. The caller moves rows in and out as the run goes on; T.lod() picks detail levels by distance.
     T.load()                                  -> Promise: textures and models
     T.add(name, matrix, tintA, tintB)         -> id (0xRRGGBB paints)      T.remove(id)      T.lod(x, z)
   Vertex data (kit.py): aCol = sqrt(linear rgb) + ambient occlusion, aMat = texture layer, tint slot, sway, glow. */
(function () {
	'use strict';
	const KC = window.KC, T3 = window.THREE, L = KC.Look, T = (KC.Town = {});
	const GROUPS = ['town', 'leaf', 'ground', 'gloss'], UV = 32, NO_MAPS = {};

	/* ---------- the world bends: down with distance and gently left and right as the run goes on, so the street never shows an endless straight
	   corridor and new buildings rise into view. Done in every material's project_vertex; exact (no bend) within 12 m, where the play is.
	   It levels out past 150 m, so sea and headlands stay
	   on one plane. Shadow maps (orthographic light) stay unbent; the mirror pass (camera under the water) bends the other way up. ---------- */
	const SC = T3.ShaderChunk, P0 = SC.project_vertex;
	// GLSL that bends the view-space position 'mv' (also for the hand-written shaders: sea, particles)
	L.BEND = (mv) => '{ ' +
		'	float kcD = max( 0.0, - dot( viewMatrix[ 2 ].xyz, ' + mv + '.xyz ) - 12.0 ), kcD2 = kcD * kcD / ( 1.0 + kcD * kcD / 26000.0 );\n' +
		'	float kcX = ( sin( cameraPosition.z * 0.0105 ) + 0.45 * sin( cameraPosition.z * 0.0263 + 1.7 ) ) * 0.00075;\n' +
		'	' + mv + '.xyz += mat3( viewMatrix ) * vec3( kcX * kcD2, ( cameraPosition.y < ' + L.WATER_Y.toFixed(2) + ' ? 0.00055 : - 0.00055 ) * kcD2, 0.0 ); }';
	SC.project_vertex = P0.replace('gl_Position = projectionMatrix * mvPosition;',
		'if ( projectionMatrix[ 2 ][ 3 ] < 0.0 ) ' + L.BEND('mvPosition') + '\n\tgl_Position = projectionMatrix * mvPosition;');
	// the same bend for the things the CPU has to place (nothing near the runner needs it)
	T.bendAt = (camZ, z) => { const d = Math.max(0, camZ - z - 12), d2 = d * d / (1 + d * d / 26000); return {x: (Math.sin(camZ * 0.0105) + 0.45 * Math.sin(camZ * 0.0263 + 1.7)) * 0.00075 * d2, y: -0.00055 * d2}; };

	/* ---------- materials ---------- */
	const VDECL = ['attribute vec4 aCol;', 'attribute vec4 aMat;', 'uniform float uTime;', 'uniform vec2 uRise;', 'varying vec3 vPaint;', 'varying vec2 vUvT;', 'varying float vAo;', 'varying float vGlow;', 'flat varying float vLay;', ''].join('\n');
	// nothing pops up at the far end of the street: a new house or tree starts flat on the ground out in the haze and grows as he comes nearer
	// (uRise: metres where it stands full height, and where it is still flat). The headlands across the bay (80 m to the left) always stand.
	const uRise = {value: new T3.Vector2(1e5, 2e5)};
	const VRISE = [
		'#ifdef USE_BATCHING',
		'	if ( projectionMatrix[ 2 ][ 3 ] < 0.0 && dot( viewMatrix[ 0 ].xyz, mvPosition.xyz ) > - 80.0 )',
		'		mvPosition.xyz -= viewMatrix[ 1 ].xyz * max( 0.0, dot( viewMatrix[ 1 ].xyz, mvPosition.xyz - viewMatrix[ 3 ].xyz ) ) * smoothstep( uRise.x, uRise.y, - dot( viewMatrix[ 2 ].xyz, mvPosition.xyz ) );',
		'#endif', ''].join('\n');
	const VTINT = [
		'	vUvT = uv * float( ' + UV + ' ); vAo = aCol.a; vLay = floor( aMat.x + 0.5 ); vGlow = aMat.w / 255.0;',
		'	vPaint = aCol.rgb * aCol.rgb;',
		'#ifdef USE_BATCHING_COLOR',
		'	{ vec4 kt = getBatchingColor( getIndirectIndex( gl_DrawID ) );',
		'	  float kb = kt.a; vec3 kB = vec3( floor( kb / 65536.0 ), mod( floor( kb / 256.0 ), 256.0 ), mod( kb, 256.0 ) ) / 255.0;',
		'	  vPaint *= aMat.y < 0.5 ? vec3( 1.0 ) : aMat.y < 1.5 ? kt.rgb : kB * kB; }',
		'#endif'].join('\n');
	const VSWAY = [
		'#include <begin_vertex>',
		'	float kcW = aMat.z / 255.0;',
		'	if ( kcW > 0.0 ) {',
		'		vec3 kwp = transformed;',
		'		#ifdef USE_BATCHING',
		'		kwp = ( batchingMatrix * vec4( transformed, 1.0 ) ).xyz;',
		'		#endif',
		'		float ph = uTime * 1.5 + kwp.x * 0.45 + kwp.z * 0.37, gust = 0.65 + 0.35 * sin( uTime * 0.43 + kwp.z * 0.06 );',
		'		transformed += vec3( sin( ph ) + 0.35 * sin( ph * 2.7 + kwp.y * 2.0 ), 0.25 * sin( ph * 1.4 + 1.0 ), 0.7 * cos( ph * 0.83 ) ) * kcW * kcW * gust * 0.34;',
		'	}'].join('\n');
	const FDECL = ['precision highp sampler2DArray;', 'uniform sampler2DArray tAlb;', 'uniform sampler2DArray tNrm;', 'uniform float uBump;', 'varying vec3 vPaint;', 'varying vec2 vUvT;', 'varying float vAo;', 'varying float vGlow;', 'flat varying float vLay;',
		'vec4 kcN;', ''].join('\n');
	const NMAP = [
		'#ifdef KC_BUMP',
		'	{ vec3 mp = vec3( kcN.xy * 2.0 - 1.0, 0.0 ); mp.xy *= uBump; mp.z = sqrt( max( 0.05, 1.0 - dot( mp.xy, mp.xy ) ) );',
		'	  vec3 q0 = dFdx( - vViewPosition ), q1 = dFdy( - vViewPosition ); vec2 s0 = dFdx( vUvT ), s1 = dFdy( vUvT );',
		'	  vec3 c1 = cross( q1, normal ), c0 = cross( normal, q0 ), tt = c1 * s0.x + c0 * s1.x, bb = c1 * s0.y + c0 * s1.y;',
		'	  float dd = max( dot( tt, tt ), dot( bb, bb ) ), sc = dd == 0.0 ? 0.0 : inversesqrt( dd );',
		'	  normal = normalize( tt * mp.x * sc - bb * mp.y * sc + normal * mp.z ); }',
		'#endif'].join('\n');
	const AOF = [
		'	float kAo = vAo * kcN.a;',
		'	reflectedLight.indirectDiffuse *= mix( vec3( kAo ), vec3( 1.0 ), vPaint * 0.22 );',   // light bounces around in bright, coloured corners
		'	reflectedLight.indirectSpecular *= clamp( kAo * 1.35 - 0.2, 0.0, 1.0 );',
		'	reflectedLight.directDiffuse *= 0.55 + 0.45 * smoothstep( 0.1, 0.75, vAo );'].join('\n');

	function declare(sh) { sh.defines = Object.assign(sh.defines || {}); sh.uniforms.uTime = L.uTime; sh.uniforms.uRise = uRise; sh.vertexShader = VDECL + sh.vertexShader.replace('#include <color_vertex>', VTINT).replace('#include <begin_vertex>', VSWAY).replace('#include <project_vertex>', () => SC.project_vertex.replace('if ( projectionMatrix', () => VRISE + 'if ( projectionMatrix')); }
	function arrayMat(key, maps, o) {
		const m = o.gloss ? new T3.MeshPhysicalMaterial({roughness: 1, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08}) : new T3.MeshStandardMaterial({roughness: 1, metalness: 0});
		m.defines = Object.assign(o.gloss ? {STANDARD: '', PHYSICAL: ''} : {STANDARD: ''}, o.bump === false ? {} : {KC_BUMP: 1});
		m.userData.u = {uBump: {value: o.bumpK || 1}};
		m.onBeforeCompile = (sh) => {
			declare(sh);
			sh.uniforms.tAlb = maps.alb; sh.uniforms.tNrm = maps.nrm; sh.uniforms.uBump = m.userData.u.uBump;
			sh.fragmentShader = FDECL + sh.fragmentShader
				.replace('#include <color_pars_fragment>', '').replace('#include <color_fragment>', '')
				.replace('#include <map_fragment>', '	vec4 kcA = texture( tAlb, vec3( vUvT, vLay ) ); kcN = texture( tNrm, vec3( vUvT, vLay ) );\n	diffuseColor.rgb = kcA.rgb * vPaint;')
				.replace('#include <roughnessmap_fragment>', '	float roughnessFactor = kcN.b;')
				.replace('#include <normal_fragment_maps>', NMAP)
				.replace('#include <emissivemap_fragment>', '	totalEmissiveRadiance += diffuseColor.rgb * vGlow * 2.6;')
				.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n' + (o.glass ? '	if ( vLay == 14.0 ) { material.roughness = 0.06 + 0.1 * kcN.b; material.specularColor = vec3( 0.13 ); material.specularColorBlended = vec3( 0.13 ); }' : ''))
				.replace('#include <aomap_fragment>', AOF);
			if (o.patch) o.patch(sh);
		};
		m.customProgramCacheKey = () => 'kc-arr-' + key;

		return m;
	}
	function leafMat(maps) {
		const m = new T3.MeshStandardMaterial({roughness: 0.62, metalness: 0, side: T3.DoubleSide});
		m.alphaToCoverage = true;
		// coverage comes from alpha, but the canvas must stay opaque or the page shines through every leaf edge: keep the alpha that is there
		m.blending = T3.CustomBlending; m.blendSrc = T3.OneFactor; m.blendDst = T3.ZeroFactor; m.blendSrcAlpha = T3.ZeroFactor; m.blendDstAlpha = T3.OneFactor;
		m.onBeforeCompile = (sh) => {
			declare(sh);
			sh.uniforms.tLeaf = maps.leaf;
			sh.fragmentShader = 'uniform sampler2D tLeaf;\nvarying vec3 vPaint;\nvarying vec2 vUvT;\nvarying float vAo;\n' + sh.fragmentShader
				.replace('#include <color_pars_fragment>', '').replace('#include <color_fragment>', '')
				// the cut-out edge is sharpened to one pixel, which alpha-to-coverage then smooths; far mips keep their body
				.replace('#include <map_fragment>', '	vec4 kl = texture2D( tLeaf, vUvT );\n	float kaa = ( kl.a - 0.42 ) / max( fwidth( kl.a ), 0.0001 ) + 0.5;\n	if ( kaa < 0.02 ) discard;\n	diffuseColor = vec4( kl.rgb * vPaint, clamp( kaa, 0.0, 1.0 ) );')
				.replace('normal *= faceDirection;', '')
				.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n	normal = normalize( vNormal );')
				// sun shining through the leaf
				.replace('#include <aomap_fragment>', '	reflectedLight.indirectDiffuse *= vAo;\n	#if NUM_DIR_LIGHTS > 0\n	reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[ 0 ].color * pow( max( 0.0, dot( - directionalLights[ 0 ].direction, geometryViewDir ) ), 2.0 ) * vec3( 0.30, 0.34, 0.10 ) * vAo;\n	reflectedLight.directDiffuse *= 0.45 + 0.55 * vAo;\n	#endif');
		};
		m.customProgramCacheKey = () => 'kc-leaf';

		return m;
	}
	const maps = (T.maps = {alb: {value: null}, nrm: {value: null}, galb: {value: null}, gnrm: {value: null}, leaf: {value: null}});
	T.arrayMat = arrayMat;
	function depthLeaf() {
		const m = new T3.MeshDepthMaterial({side: T3.DoubleSide});
		m.onBeforeCompile = (sh) => {
			declare(sh); sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n' + VTINT.split('\n')[0]);
			sh.uniforms.tLeaf = maps.leaf;
			sh.fragmentShader = 'uniform sampler2D tLeaf;\nvarying vec2 vUvT;\n' + sh.fragmentShader.replace('#include <map_fragment>', '	if ( texture2D( tLeaf, vUvT ).a < 0.45 ) discard;');
		};
		m.customProgramCacheKey = () => 'kc-leaf-depth';

		return m;
	}

	/* ---------- models ---------- */
	const models = (T.models = {});   // name -> [lod][group] = BufferGeometry, before batching
	// a pack as ordinary objects with their node trees intact (creatures that are animated by hand, one-off scenery):
	// Promise of {name: Object3D}. Clone freely: geometry and materials are shared. Materials named town, leaf or gloss become the town's; others stay.
	const scenes = {};
	T.nodes = (pack) => scenes[pack] || (scenes[pack] = T.load([]).then(() => KC.Assets.gltf(pack)).then((g) => {
		if (!T.mats.town) makeMats();
		const out = {};
		g.scene.traverse((o) => { if (o.isMesh) { const n = o.material.name; o.geometry = convert(o.geometry, null); if (T.mats[n]) { o.material = T.mats[n]; if (n === 'leaf') o.customDepthMaterial = depthLeaf(); } o.castShadow = o.receiveShadow = true; } });
		g.scene.traverse((o) => { if (o.userData.name) o.name = o.userData.name; });   // GLTFLoader numbers repeated names; every model has its own 'head'
		for (const c of g.scene.children.slice()) out[c.name] = c;

		return out;
	}));
	function convert(src, M) {
		const geo = new T3.BufferGeometry(), p = src.attributes.position, c = p.count, sn = src.attributes.normal, pos = new Float32Array(c * 3), v = new T3.Vector3(), nor = new Int8Array(c * 4);
		for (let i = 0; i < c; i++) {
			v.fromBufferAttribute(p, i); if (M) v.applyMatrix4(M); v.toArray(pos, i * 3);
			v.fromBufferAttribute(sn, i).normalize(); nor[i * 4] = v.x * 127; nor[i * 4 + 1] = v.y * 127; nor[i * 4 + 2] = v.z * 127;
		}
		const u8 = (a, norm) => { const out = new Uint8Array(c * 4), k = norm ? 255 : 1; for (let i = 0; i < c; i++) for (let j = 0; j < 4; j++) out[i * 4 + j] = Math.round(a.getComponent(i, j) * k); return new T3.BufferAttribute(out, 4, norm); };
		const uv = new Int16Array(c * 2), su = src.attributes.uv;
		for (let i = 0; i < c; i++) { uv[i * 2] = Math.round(su.getX(i) * 32767); uv[i * 2 + 1] = Math.round(su.getY(i) * 32767); }
		geo.setAttribute('position', new T3.BufferAttribute(pos, 3)); geo.setAttribute('normal', new T3.BufferAttribute(nor, 4, true));
		geo.setAttribute('uv', new T3.BufferAttribute(uv, 2, true)); geo.setAttribute('aCol', u8(src.attributes.color, true)); geo.setAttribute('aMat', u8(src.attributes._mat, false));
		geo.setIndex(new T3.BufferAttribute(c > 65535 ? new Uint32Array(src.index.array) : new Uint16Array(src.index.array), 1));
		src.dispose();

		return geo;
	}
	function readGltf(g, pack) {
		g.scene.updateMatrixWorld(true);
		g.scene.traverse((o) => {
			if (!o.isMesh) return;
			let n = o, name;
			while (n && !n.name.match(/^[a-z]+_?\w*(@\d)?$/)) n = n.parent;
			name = (g.parser.associations.get(o) || {}).nodes !== undefined ? g.parser.json.nodes[g.parser.associations.get(o).nodes].name : (g.parser.associations.get(o.parent) || {}).nodes !== undefined ? g.parser.json.nodes[g.parser.associations.get(o.parent).nodes].name : n.name;
			const [base, lod] = name.split('@'), geo = convert(o.geometry, o.matrixWorld);
			geo.setIndex(new T3.BufferAttribute(new Uint32Array(geo.index.array), 1));   // batches use 32-bit indices
			const m = (models[base] = models[base] || Object.assign([], {pack})), l = +lod || 0;
			(m[l] = m[l] || {})[o.material.name] = geo;
		});
	}
	T.load = (packs, prog) => {
		const A = KC.Assets, tex = (n, u, rep) => A.texture(n).then((t) => { if (rep !== false) t.wrapS = t.wrapT = T3.RepeatWrapping; t.anisotropy = 8; t.needsUpdate = true; u.value = t; if (prog) prog(); });

		return Promise.all((maps.alb.value ? [] : [tex('town_alb', maps.alb), tex('town_nrm', maps.nrm), tex('ground_alb', maps.galb), tex('ground_nrm', maps.gnrm), tex('leaves', maps.leaf, false)])
			.concat(packs.map((n) => A.gltf(n).then((g) => { readGltf(g, n); if (prog) prog(); }))));
	};

	/* ---------- the batches ---------- */
	const B = {}, rows = [], free = [];
	let LODS = [30, 75], shadows = true;
	T.mats = {};
	// scene: where the batches go; packs: which packs' models they hold (the street's things live apart from the harbour, which can be hidden)
	T.build = (scene, max, packs) => {
		const mine = Object.keys(models).filter((n) => !models[n].built && (!packs || packs.includes(models[n].pack))), set = mine.length ? models[mine[0]].pack : '';
		if (!mine.length) return;
		if (!T.mats.town) makeMats();
		fillBatches(scene, max, mine, set);
	};
	function makeMats() {
		T.mats.town = arrayMat('town', {alb: maps.alb, nrm: maps.nrm}, {glass: true});
		T.mats.ground = arrayMat('ground', {alb: maps.galb, nrm: maps.gnrm}, {});
		T.mats.leaf = leafMat(maps);
		T.mats.gloss = arrayMat('gloss', {alb: maps.alb, nrm: maps.nrm}, {gloss: true, glass: true});   // car paint and glazed toys: the town material under a clear coat
	}
	function fillBatches(scene, max, mine, set) {
		for (const g of GROUPS) {
			let nv = 0, ni = 0, any = false;
			for (const n of mine) models[n].forEach((l) => { if (l[g]) { any = true; nv += l[g].attributes.position.count; ni += l[g].index.count; } });
			if (!any) continue;
			const b = (B[set + ':' + g] = new T3.BatchedMesh(max, nv, ni, T.mats[g]));
			b.perObjectFrustumCulled = false; b.sortObjects = false; b.frustumCulled = false; b.name = set + '-' + g; b.receiveShadow = true; b.castShadow = g !== 'ground';
			if (g === 'leaf') b.customDepthMaterial = depthLeaf();
			b.userData.ids = {};
			for (const n of mine) b.userData.ids[n] = models[n].map((l) => l[g] ? b.addGeometry(l[g]) : -1);
			b.userData.down = {}; b.userData.was = [];
			for (const n of mine) { const q = b.userData.ids[n]; if (q[0] >= 0 && q[1] >= 0) b.userData.down[q[0]] = q[1]; if (q[1] >= 0 && q[2] >= 0) b.userData.down[q[1]] = q[2]; }
			b.setColorAt(b.addInstance(b.userData.ids[mine.find((n) => b.userData.ids[n].some((i) => i >= 0))].find((i) => i >= 0)), new T3.Vector4(1, 1, 1, 0)); b.setVisibleAt(0, false);   // makes the colour texture
			// the light sees only what is near it: the shadow list is culled against its own box, the picture's list is not (the bend would cull wrongly)
			b.onBeforeShadow = function (r, o, c, sc, geo, dm) {
				const ii = this._instanceInfo, down = this.userData.down, was = this.userData.was; let k = 0;
				for (let i = 0; i < ii.length; i++) if (ii[i].visible && ii[i].active) { const q = down[ii[i].geometryIndex]; if (q !== undefined) { was[k++] = i; was[k++] = ii[i].geometryIndex; ii[i].geometryIndex = q; } }
				this.perObjectFrustumCulled = true; this._visibilityChanged = true; this._updateDrawParameters(sc, geo, dm); this.perObjectFrustumCulled = false; this._visibilityChanged = true;
				for (let i = 0; i < k; i += 2) ii[was[i]].geometryIndex = was[i + 1];
			};
			scene.add(b);
		}
		for (const n of mine) { T.size = T.size || {}; const g = models[n][0].town || models[n][0].gloss || models[n][0].leaf || models[n][0].ground; g.computeBoundingBox(); T.size[n] = g.boundingBox.clone(); models[n].forEach((l) => { for (const k in l) l[k].dispose(); }); models[n] = Object.assign(models[n].map((l) => Object.keys(l)), {pack: models[n].pack, built: true}); }
	};
	const tc = new T3.Color(), tb = new T3.Box3();
	const paint = {toArray(a, o) { tc.setHex(this.a, T3.SRGBColorSpace); a[o] = tc.r; a[o + 1] = tc.g; a[o + 2] = tc.b; tc.setHex(this.b, T3.SRGBColorSpace); a[o + 3] = Math.round(Math.sqrt(tc.r) * 255) * 65536 + Math.round(Math.sqrt(tc.g) * 255) * 256 + Math.round(Math.sqrt(tc.b) * 255); }};
	T.add = (name, m, tintA, tintB, far) => {
		if (!models[name]) { console.warn('KC.Town: no model ' + name); return -1; }
		const r = {name, x: m.elements[12], z: m.elements[14], lod: -1, far: far || 1, inst: {}};
		// its reach from its own origin: toward the street's middle (either way) and ahead
		tb.copy(T.size[name]).applyMatrix4(m); r.x0 = tb.min.x - r.x; r.x1 = tb.max.x - r.x; r.z0 = tb.min.z - r.z; r.z1 = tb.max.z - r.z;
		paint.a = tintA === undefined ? 0xffffff : tintA; paint.b = tintB === undefined ? 0xffffff : tintB;
		for (const g in B) {
			const ids = B[g].userData.ids[name], first = ids && ids.find((i) => i >= 0);
			if (first === undefined) continue;
			const i = B[g].addInstance(first);
			B[g].setMatrixAt(i, m); B[g].setColorAt(i, paint); B[g].setVisibleAt(i, false); r.inst[g] = i;
		}
		const id = free.length ? free.pop() : rows.length;
		rows[id] = r;

		return id;
	};
	// for things that move (vehicles, coins): call every frame with the new matrix; detail follows on the next T.lod()
	T.move = (id, m) => { const r = rows[id]; r.x = m.elements[12]; r.z = m.elements[14]; for (const g in r.inst) B[g].setMatrixAt(r.inst[g], m); };
	T.show = (id, on) => { const r = rows[id]; r.hide = !on; r.lod = -9; };
	T.remove = (id) => { const r = rows[id]; if (!r) return; for (const g in r.inst) B[g].deleteInstance(r.inst[g]); rows[id] = null; free.push(id); };
	// detail by distance ahead. What lies outside the picture (beside or behind the camera) is kept only as a shadow caster, in its simplest form;
	// what is well behind is not drawn at all. back: metres behind the camera that still matter for shadows
	T.lod = (cam, back, reach) => {
		const z = cam.position.z, cx = cam.position.x, tan = Math.tan(cam.fov * Math.PI / 360) * cam.aspect * 1.1 + 0.15;   // a margin: the camera turns a little when he changes lane, and the far street bends
		for (const r of rows) {
			if (!r) continue;
			const d = z - r.z, n = models[r.name].length, ahead = d - r.z0, side = Math.max(0, r.x + r.x0 - cx, cx - r.x - r.x1), seen = ahead > 0 && ahead * tan + 0.8 > side;
			// small things stay to the end of the street too: only the haze may hide them, or they would pop up in plain view
			const f = Math.max(1, r.far);
			let l = r.hide || d + r.z1 < -back || d > reach * f ? -2 : !seen ? 2 : d > LODS[1] * f ? 2 : d > LODS[0] * f ? 1 : 0;
			if (l === 2 && !seen && (!shadows || n === 1)) l = -2;
			if (l >= n) l = r.far > 1 || n === 1 || !seen ? n - 1 : l - n >= 1 ? -2 : n - 1;
			if (l === r.lod) continue;
			r.lod = l;
			for (const g in r.inst) { const id = l < 0 ? -1 : B[g].userData.ids[r.name][l]; if (id >= 0) B[g].setGeometryIdAt(r.inst[g], id); B[g].setVisibleAt(r.inst[g], id >= 0); }
		}
	};
	T.setRise = (a, b) => uRise.value.set(a, b);
	T.setLods = (a, b) => { LODS = [a, b]; rows.forEach((r) => { if (r) r.lod = -1; }); };
	T.shadow = (on) => { shadows = on; rows.forEach((r) => { if (r) r.lod = -1; }); for (const g in B) if (!/ground$/.test(g)) B[g].castShadow = on; };
	T.batches = B;
	T.setEnv = (tex, k) => { for (const g in T.mats) { T.mats[g].envMap = tex; T.mats[g].envMapIntensity = k; T.mats[g].needsUpdate = true; } };
	T.count = () => rows.reduce((a, r) => a + (r ? 1 : 0), 0);
	T.dispose = () => { for (const g in B) { B[g].parent && B[g].parent.remove(B[g]); if (B[g].customDepthMaterial) B[g].customDepthMaterial.dispose(); B[g].dispose(); delete B[g]; } for (const g in T.mats) T.mats[g].dispose(); for (const k in maps) if (maps[k].value) { maps[k].value.dispose(); maps[k].value = null; } rows.length = free.length = 0; for (const n in models) delete models[n]; };
	void NO_MAPS;})();
