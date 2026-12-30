/* Kitty Chase — KC.Assets: the model and texture packs. A pack (assets3d/<name>.js, written by tools/pack/pack.mjs) is a classic
   script that hands over base64 data, so the game also runs from file:// and offline, where fetch() of a .glb is not possible.
     KC.Assets.add(name, base64)      called by the pack files
     KC.Assets.init(renderer)         once, before the first load (KTX2 needs to know which compressed formats the GPU reads)
     KC.Assets.gltf(name)             -> Promise of the parsed GLB (meshopt geometry, KTX2 textures); cached
     KC.Assets.texture(name)          -> Promise of a KTX2 texture (2D or array); cached
     KC.Assets.bytes(name)            -> Uint8Array (the pack must be loaded)
     KC.Assets.need(name)             -> Promise: the pack file is loaded; gltf() and texture() call it themselves */
(function () {
	'use strict';
	const KC = (window.KC = window.KC || {}), T = window.THREE, raw = {}, done = {};
	let ktx = null, loader = null;
	const A = (KC.Assets = {});
	A.add = (name, b64) => { raw[name] = b64; };
	const DIR = document.currentScript.src.replace(/js\/engine\/assets\.js.*$/, 'assets3d/'), coming = {};
	// a script tag, because fetch() of a local file is not possible from file://
	A.need = (name) => A.has(name) ? Promise.resolve() : coming[name] || (coming[name] = new Promise((res, rej) => {
		const s = document.createElement('script'); s.src = DIR + name + '.js'; s.onload = res; s.onerror = () => { delete coming[name]; rej(new Error('KC.Assets: could not load ' + name)); }; document.head.appendChild(s);
	}));
	A.has = (name) => name in raw || name in done;
	A.bytes = (name) => {
		if (!(name in raw)) throw new Error('KC.Assets: no pack named ' + name);
		const s = atob(raw[name]), n = s.length, a = new Uint8Array(n);
		for (let i = 0; i < n; i++) a[i] = s.charCodeAt(i);
		delete raw[name];   // the text is not needed twice

		return a;
	};
	A.init = (renderer) => {
		if (ktx) return;
		const m = new T.LoadingManager(), B = window.KC_BASIS, urls = {};
		urls['basis_transcoder.js'] = URL.createObjectURL(new Blob([B.js], {type: 'text/javascript'}));
		const w = atob(B.wasm), wb = new Uint8Array(w.length);
		for (let i = 0; i < w.length; i++) wb[i] = w.charCodeAt(i);
		urls['basis_transcoder.wasm'] = URL.createObjectURL(new Blob([wb], {type: 'application/wasm'}));
		window.KC_BASIS = null;
		m.setURLModifier((u) => urls[u.split('/').pop()] || u);
		ktx = new T.KTX2Loader(m).setTranscoderPath('basis/').setWorkerLimit(2).detectSupport(renderer);
		loader = new T.GLTFLoader().setKTX2Loader(ktx).setMeshoptDecoder(T.MeshoptDecoder);
	};
	A.gltf = (name) => done[name] || (done[name] = A.need(name).then(() => T.MeshoptDecoder.ready).then(() => new Promise((res, rej) => loader.parse(A.bytes(name).buffer, '', res, rej))));
	A.texture = (name) => done[name] || (done[name] = A.need(name).then(() => new Promise((res, rej) => ktx.parse(A.bytes(name).buffer, res, rej))));
	// frees the transcoder's workers once everything is loaded
	A.idle = () => { if (ktx) ktx.workerPool.dispose(); };
})();
