/* Stuff: what everything except Fares's face is made of.
   A Kit collects rounded parts and bakes them into ONE geometry (one draw call per food, hat or cupboard).
   YF.stuff() is the one physically based material they all share: colour, roughness, metal and a procedural surface
   (bread, citrus, glaze, wood, knit, denim ...) travel per vertex, so nothing needs a texture file. */
(function () {
	'use strict';
	const YF = window.YF = window.YF || {}, T = window.THREE;
	const KIND = {plain: 0, bread: 1, skin: 2, citrus: 3, glaze: 4, char: 5, weave: 6, knit: 7, wood: 8, speck: 9, leaf: 10, grain: 11, denim: 12, clouds: 13, stripes: 14, checks: 15, dots: 16, crumb: 17};
	const geos = new Map(), keep = (k, fn) => { if (!geos.has(k)) geos.set(k, fn()); return geos.get(k); };
	const V = (x, y, z) => new T.Vector3(x, y, z), col = new T.Color(), mtx = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler();

	class Kit {
		constructor(o) { this.o = o || {}; this.list = []; }
		// geo + {c colour, f flesh or second colour, r roughness, k kind, m metal, p position, s scale, a rotation, warp(v)}
		add(geo, o) {
			const g = geo.clone(), s = o.s === undefined ? 1 : o.s, p = o.p || [0, 0, 0], a = o.a || [0, 0, 0];
			for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal') g.deleteAttribute(n);
			if (o.warp) { const P = g.attributes.position, v = V(); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); o.warp(v); P.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); }
			g.applyMatrix4(mtx.compose(V(...p), q.setFromEuler(e.set(...a)), Array.isArray(s) ? V(...s) : V(s, s, s)));
			const n = g.attributes.position.count;
			if (!g.index) g.setIndex([...Array(n).keys()]);
			const d = Object.assign({c: '#ffffff', r: 0.6, k: 'plain', m: 0}, this.o, o);
			const C = new Float32Array(n * 3), F = new Float32Array(n * 3), S = new Float32Array(n * 3);
			if (!(d.k in KIND)) throw Error('Unknown surface ' + d.k);
			const c = col.set(d.c).toArray(), f = col.set(d.f || d.c).toArray();
			for (let i = 0; i < n; i++) { C.set(c, i * 3); F.set(f, i * 3); S.set([d.r, KIND[d.k], d.m], i * 3); }
			if (d.shade) { const P = g.attributes.position; for (let i = 0; i < n; i++) { const k = d.shade(P.getX(i), P.getY(i), P.getZ(i)); for (let j = 0; j < 3; j++) C[i * 3 + j] *= k; } }
			g.setAttribute('color', new T.BufferAttribute(C, 3)); g.setAttribute('aFlesh', new T.BufferAttribute(F, 3)); g.setAttribute('aSurf', new T.BufferAttribute(S, 3));
			this.list.push(g);
			return this;
		}
		ball(c, p, s, o) { return this.add(keep('ball', () => new T.SphereGeometry(1, 24, 16)), {c, p, s, ...o}); }
		dot(c, p, s, o) { return this.add(keep('dot', () => new T.SphereGeometry(1, 9, 7)), {c, p, s, ...o}); }
		box(c, p, s, o) { const b = (o && o.round) || 0.2; return this.add(keep('box' + b, () => new T.RoundedBoxGeometry(2, 2, 2, 3, b)), {c, p, s, ...o}); }
		slab(c, p, [x, y, z], r, o) { return this.add(new T.RoundedBoxGeometry(x, y, z, (o && o.seg) || 2, Math.min(r, x / 2.01, y / 2.01, z / 2.01)), {c, p, ...o}); } // true sizes
		cyl(c, p, r0, r1, h, o) { const b = Math.min(0.12 * h, 0.12 * Math.max(r0, r1)); return this.lathe(c, p, [[0, -h / 2], [r0 - b, -h / 2], [r0, -h / 2 + b], [r1, h / 2 - b], [r1 - b, h / 2], [0, h / 2]], o); }
		ring(c, p, r, w, o) { return this.add(new T.TorusGeometry(r, w, (o && o.seg) || 12, 36, (o && o.arc) || Math.PI * 2), {c, p, ...o}); }
		lathe(c, p, pts, o) { if (this.smooth) pts = new T.SplineCurve(pts.map(([x, y]) => new T.Vector2(x, y))).getPoints(26).map((v) => [v.x, v.y]); return this.add(new T.LatheGeometry(pts.map(([x, y]) => new T.Vector2(Math.max(x, 0.0001), y)), (o && o.seg) || 28), {c, p, ...o}); }
		tube(c, pts, r, o) { return this.add(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((v) => V(...v))), (o && o.n) || 20, r, (o && o.seg) || 8), {c, ...o}); }
		// a flat outline with a thickness and a bevel: [[x, y], ...] or a T.Shape
		plate(c, p, shape, h, o) {
			const s = shape.getPoints ? shape : new T.Shape(shape.map(([x, y]) => new T.Vector2(x, y))), b = (o && o.bevel) || h * 0.3;
			return this.add(new T.ExtrudeGeometry(s, {depth: h - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 18}).translate(0, 0, -(h - 2 * b) / 2), {c, p, ...o});
		}
		many(n, fn) { for (let i = 0; i < n; i++) fn(this, i, i * 2.39996, Math.sqrt((i + 0.5) / n)); return this; } // sunflower spread: angle and radius
		geometry() { const g = T.mergeGeometries(this.list); for (const x of this.list) x.dispose(); this.list = []; return g; }
		mesh(o) { const m = new T.Mesh(this.geometry(), YF.stuff(o)); m.castShadow = true; return m; }
	}

	const HEAD = [
		'varying vec3 vObj, vFlesh, vSurf; uniform float uS;',
		'float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}',
		'float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}',
		// returns the tint, writes the height (for the bump) and a roughness change
		'vec3 surf(vec3 p,float k,vec3 base,vec3 two,out float h,out float dr){h=0.;dr=0.;',
		' if(k<.5)return base;',
		' if(k<1.5){float n=vn(p*4.)*.6+vn(p*11.)*.4;h=vn(p*24.)*.5;dr=.1*n;return base*mix(.74,1.14,n);}',
		' if(k<2.5){float s=smoothstep(.76,.86,vn(p*22.));return base*(.88+.2*vn(p*3.5))+s*.07;}',
		' if(k<3.5){h=vn(p*25.)*.8;return base*(.93+.13*vn(p*5.));}',
		' if(k<4.5){h=vn(p*3.)*1.5;return base*(.95+.1*vn(p*6.));}',
		' if(k<5.5){float n=smoothstep(.52,.74,vn(p*5.5));h=vn(p*16.)*.6;return mix(base*(.9+.2*vn(p*9.)),base*.36,n*.8);}',
		' if(k<6.5){float f=1.-smoothstep(.25,.9,fwidth(p.y*130.));h=sin(p.x*800.)*sin(p.y*800.)*.12*f;return base*(.95+.08*vn(p*90.));}',
		' if(k<7.5){float c=abs(fract(p.x*62.)-.5),r=fract(p.y*78.+c*1.1);float f=1.-smoothstep(.2,.8,fwidth(p.y*78.));h=(smoothstep(0.,.4,r)*smoothstep(1.,.6,r))*.6*f;h*=.5;return base*mix(1.,.95+.16*h,f)*(.97+.05*vn(p*40.));}',
		' if(k<8.5){float n=vn(vec3(p.x*1.5,p.y*13.,p.z*13.));h=n*.25;dr=.12*n;return base*mix(.74,1.1,n)*(.95+.1*vn(p*2.));}',
		' if(k<9.5){return base*(1.-.16*smoothstep(.8,.87,vn(p*30.)));}',
		' if(k<10.5){float v=abs(sin((abs(p.x)*1.1+p.y)*17.));h=v*.4;return base*(.8+.3*v);}',
		' if(k<11.5){vec3 c=floor(p*13.+vn(p*7.)*1.4);float n=h31(c);h=length(fract(p*13.+vn(p*7.)*1.4)-.5)*-.9;return mix(base,two,step(.72,n))*(.78+.4*h31(c+9.));}',
		' if(k<12.5){float f=1.-smoothstep(.25,.9,fwidth((p.x+p.y)*300.));float w=sin((p.x+p.y)*1900.);h=w*.1*f;return base*(.86+.24*vn(p*vec3(120.,26.,120.)))*(1.+.05*w*f);}',
		' if(k<13.5){vec2 g=vec2(p.x*13.+floor(p.y*17.)*.5,p.y*17.),i=fract(g)-.5;float d=min(min(length(i*vec2(1.,1.25)),length((i-vec2(.17,-.05))*vec2(1.25,1.6))),length((i+vec2(.17,.05))*vec2(1.25,1.6)));return mix(two,base,smoothstep(.2,.235,d));}',
		' if(k<14.5){return mix(base,two,smoothstep(.46,.5,abs(fract(p.y*22.)-.5)*2.-.02));}',
		' if(k<15.5){float a=step(.5,fract(p.x*36.)),b=step(.5,fract(p.y*36.));return mix(base,two,(a+b)*.5);}',
		' if(k<16.5){vec2 g=vec2(p.x*24.+floor(p.y*24.)*.5,p.y*24.);return mix(two,base,smoothstep(.2,.26,length(fract(g)-.5)));}',
		' float n=vn(p*9.);h=n*1.2;return base*(.72+.4*n);}'
	].join('\n');

	// o: {food: can be bitten, liquid, clear, scale (units per metre / 1), color}
	YF.stuff = function (o) {
		o = o || {};
		const m = new T.MeshStandardMaterial({vertexColors: true, roughness: 1, metalness: 1, side: o.food || o.liquid || o.double ? T.DoubleSide : T.FrontSide, transparent: !!o.clear, opacity: o.clear || 1});
		if (o.color) m.color.set(o.color);
		if (o.glow) { m.emissive.set(o.glow); m.emissiveIntensity = o.glowBy || 1; }
		const u = m.userData.u = {uS: {value: o.scale || 1}, uBite: {value: [0, 1, 2, 3, 4].map(() => new T.Vector4())}, uN: {value: 0}, uLevel: {value: new T.Vector4(0, 1, 0, 1e4)}};
		m.defines = Object.assign(m.defines || {}, o.food ? {FOOD: 1} : {}, o.liquid ? {LIQUID: 1} : {});
		m.onBeforeCompile = (s) => {
			Object.assign(s.uniforms, u);
			s.vertexShader = 'attribute vec3 aFlesh, aSurf; varying vec3 vObj, vFlesh, vSurf;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj=position;vFlesh=aFlesh;vSurf=aSurf;');
			s.fragmentShader = HEAD + '\nuniform vec4 uBite[5]; uniform int uN; uniform vec4 uLevel; float gH, gR;\n' + s.fragmentShader
				.replace('#include <clipping_planes_fragment>', [
					'#include <clipping_planes_fragment>',
					'#ifdef FOOD',
					'for(int i=0;i<5;i++){if(i>=uN)break;vec3 d=vObj-uBite[i].xyz;float r=uBite[i].w*(1.+.07*abs(sin(atan(d.y,d.x)*4.5))+.07*vn(vObj*9.));if(dot(d,d)<r*r)discard;}',
					'#endif',
					'#ifdef LIQUID',
					'if(dot(vObj,uLevel.xyz)>uLevel.w)discard;',
					'#endif'].join('\n'))
				.replace('#include <color_fragment>', [
					'float k=floor(vSurf.y+.5);',
					'diffuseColor.rgb*=surf(vObj*uS,k,vColor.rgb,vFlesh,gH,gR);',
					'#ifdef FOOD',
					'if(!gl_FrontFacing){float n=vn(vObj*8.);gH=vn(vObj*15.)*1.1;gR=.0;diffuseColor.rgb=diffuse*vFlesh*(.82+.3*n);}',
					'#endif',
					'#ifdef LIQUID',
					'if(!gl_FrontFacing)diffuseColor.rgb=min(vec3(1.),vFlesh*1.12);',
					'#endif'].join('\n'))
				.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(vSurf.x+gR,.05,1.);')
				.replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vSurf.z;')
				.replace('#include <normal_fragment_maps>', [
					'#include <normal_fragment_maps>',
					'#ifdef LIQUID',
					'if(!gl_FrontFacing)normal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);',
					'#elif !defined(PLAIN)',
					'{vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx);float dt=dot(sx,r1);vec2 dh=vec2(dFdx(gH),dFdy(gH))*' + (o.bump || 0.0016).toFixed(5) + ';normal=normalize(abs(dt)*normal-sign(dt)*(dh.x*r1+dh.y*r2));}',
					'#endif'].join('\n'));
		};
		m.customProgramCacheKey = () => 'stuff' + (o.bump || 0);
		return m;
	};
	// gives a supplied mesh (no per-vertex surface of its own) the attributes the shared material reads
	YF.dress = function (geo, kind, rough, two) {
		const n = geo.attributes.position.count, S = new Float32Array(n * 3), F = new Float32Array(n * 3), f = col.set(two || '#ffffff').toArray();
		for (let i = 0; i < n; i++) { S.set([rough, KIND[kind], 0], i * 3); F.set(f, i * 3); }
		geo.setAttribute('aSurf', new T.BufferAttribute(S, 3)); geo.setAttribute('aFlesh', new T.BufferAttribute(F, 3));
		if (!geo.attributes.color) geo.setAttribute('color', new T.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
		return geo;
	};
	YF.Kit = Kit; YF.KIND = KIND;
})();
