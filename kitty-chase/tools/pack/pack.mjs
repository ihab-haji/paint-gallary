// Turns a Blender-exported GLB (or a list of PNG layers) into a pack the game can load: assets3d/<name>.js
//   node pack.mjs glb  <in.glb> <name> [--lod 1,0.35,0.1] [--err 0.01,0.05] [--etc1s] [--keep-attributes]
//   node pack.mjs ktx  <name> <srgb|linear> <uastc|etc1s> <layer0.png> [layer1.png ...]
//   node pack.mjs raw  <file> <name>
// GLB: weld -> LODs (meshes named "<mesh>@1", "<mesh>@2" next to the original) -> quantize -> meshopt; textures become KTX2/Basis.
// Skinned or morphed meshes never get LODs. Needs: npm install @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions
// meshoptimizer sharp (NODE_PATH may point at them) and KTX-Software's `ktx` (env KTX=path).
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {mkdtempSync, readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {join, dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url)), OUT = join(HERE, '../../assets3d');
const req = createRequire(join(process.env.NODE_PATH || join(HERE, 'node_modules'), 'x.js'));
const KTX = process.env.KTX || 'ktx';
const [mode, ...rest] = process.argv.slice(2), pos = [], opt = {};
for (let i = 0; i < rest.length; i++) { if (rest[i].startsWith('--')) { const k = rest[i].slice(2); opt[k] = rest[i + 1] && !rest[i + 1].startsWith('--') ? rest[++i] : true; } else pos.push(rest[i]); }

function emit(name, bytes) {
	mkdirSync(OUT, {recursive: true});
	writeFileSync(join(OUT, name + '.js'), 'KC.Assets.add(' + JSON.stringify(name) + ',"' + Buffer.from(bytes).toString('base64') + '");\n');
	console.log(name, (bytes.length / 1024).toFixed(0) + ' KB');
}
function toKtx(files, srgb, uastc) {
	const out = join(mkdtempSync(join(tmpdir(), 'ktx-')), 'o.ktx2');
	const f = opt.rgb ? 'R8G8B8' : 'R8G8B8A8', a = ['create', '--format', f + (srgb ? '_SRGB' : '_UNORM'), '--assign-tf', srgb ? 'srgb' : 'linear', '--generate-mipmap', '--mipmap-filter', 'lanczos4'];
	if (files.length > 1) a.push('--layers', String(files.length));
	if (uastc) a.push('--encode', 'uastc', '--uastc-quality', '2', '--uastc-rdo', '--uastc-rdo-l', String(opt.rdo || 2.5), '--zstd', '18');
	else a.push('--encode', 'basis-lz', '--clevel', '3', '--qlevel', String(opt.q || 190));
	execFileSync(KTX, [...a, ...files, out], {stdio: ['ignore', 'inherit', 'inherit']});

	return readFileSync(out);
}

if (mode === 'raw') emit(pos[1], readFileSync(pos[0]));
else if (mode === 'ktx') emit(pos[0], toKtx(pos.slice(3), pos[1] === 'srgb', pos[2] === 'uastc'));
else if (mode === 'glb') {
	const {NodeIO} = await import(req.resolve('@gltf-transform/core')), E = await import(req.resolve('@gltf-transform/extensions')), F = await import(req.resolve('@gltf-transform/functions'));
	const M = await import(req.resolve('meshoptimizer')), sharp = req('sharp');
	await Promise.all([M.MeshoptEncoder.ready, M.MeshoptDecoder.ready, M.MeshoptSimplifier.ready]);
	const io = new NodeIO().registerExtensions(E.ALL_EXTENSIONS).registerDependencies({'meshopt.encoder': M.MeshoptEncoder, 'meshopt.decoder': M.MeshoptDecoder});
	const doc = await io.read(pos[0]), root = doc.getRoot();
	await doc.transform(F.dedup({propertyTypes: ['Accessor', 'Texture'], keepUniqueNames: true}), F.weld());
	const lods = String(opt.lod || '1').split(',').map(Number), errs = String(opt.err || '0.01,0.06').split(',').map(Number);
	if (lods.length > 1) for (const node of root.listNodes()) {
		const mesh = node.getMesh();
		if (!mesh || node.getSkin() || mesh.listPrimitives().some((p) => p.listTargets().length) || /@/.test(node.getName()) || root.listNodes().some((n) => n.getName() === node.getName() + '@1')) continue;
		for (let l = 1; l < lods.length; l++) {
			const m2 = doc.createMesh(mesh.getName() + '@' + l), n2 = node.clone().setName(node.getName() + '@' + l).setMesh(m2);
			for (const p of mesh.listPrimitives()) {
				const q = p.clone(), idx = new Uint32Array(p.getIndices().getArray()), pa = p.getAttribute('POSITION').getArray(), na = p.getAttribute('NORMAL').getArray(), ca = p.getAttribute('COLOR_0');
				const n = pa.length / 3, at = new Float32Array(n * 6);
				for (let i = 0; i < n; i++) { at.set([na[i * 3], na[i * 3 + 1], na[i * 3 + 2]], i * 6); if (ca) { const e = ca.getElement(i, []); at.set(e.slice(0, 3), i * 6 + 3); } }
				const target = Math.max(24, Math.floor(idx.length * lods[l] / 3) * 3);
				let [ni] = M.MeshoptSimplifier.simplifyWithAttributes(idx, new Float32Array(pa), 3, at, 6, [0.4, 0.4, 0.4, 0.5, 0.5, 0.5], null, target, errs[l - 1], ['LockBorder'].slice(1));
				if (ni.length > target * 1.6) { const r = M.MeshoptSimplifier.simplifySloppy(idx, new Float32Array(pa), 3, null, target, errs[l - 1] * 2); if (opt.sloppy && r[0].length > 24) ni = r[0]; }
				q.setIndices(doc.createAccessor().setType('SCALAR').setArray(n > 65535 ? new Uint32Array(ni) : new Uint16Array(ni)).setBuffer(root.listBuffers()[0]));
				for (const s of q.listSemantics()) q.setAttribute(s, q.getAttribute(s).clone());
				F.compactPrimitive(q);
				m2.addPrimitive(q);
			}
			root.listScenes()[0].addChild(n2);
		}
	}
	const tris = (m) => m.listPrimitives().reduce((a, p) => a + p.getIndices().getCount() / 3, 0), table = {};
	for (const n of root.listNodes()) if (n.getMesh()) { const [b, l] = n.getName().split('@'); (table[b] = table[b] || [])[+l || 0] = tris(n.getMesh()); }
	console.log(Object.entries(table).map(([k, v]) => k + ' ' + v.join('/')).join('\n'));
	await doc.transform(F.prune({keepAttributes: !!opt['keep-attributes'], keepLeaves: true}));
	const texs = root.listTextures();
	if (texs.length) {
		const dir = mkdtempSync(join(tmpdir(), 'tex-')), basisu = doc.createExtension(E.KHRTextureBasisu).setRequired(true);
		void basisu;
		for (const [i, t] of texs.entries()) {
			const f = join(dir, i + '.png'), slots = F.listTextureSlots(t), srgb = slots.some((s) => /baseColor|emissive/i.test(s)), max = +opt.texmax || 1024;
			const meta = await sharp(t.getImage()).metadata(), r4 = (v) => Math.max(4, Math.round(Math.min(max, v) / 4) * 4);
			await sharp(t.getImage()).resize(r4(meta.width), r4(meta.height), {fit: 'fill'}).png().toFile(f);
			t.setImage(new Uint8Array(toKtx([f], srgb, !opt.etc1s || !srgb))).setMimeType('image/ktx2');
		}
	}
	// world-scaled uvs run far past 1: stored as int16 / 32 tiles (js/engine/town.js scales them back)
	if (opt.uv32) for (const m of root.listMeshes()) for (const p of m.listPrimitives()) {
		const a = p.getAttribute('TEXCOORD_0'), s = a.getArray(), q = new Int16Array(s.length);
		for (let i = 0; i < s.length; i++) { if (Math.abs(s[i]) >= 32) throw new Error('uv out of range in ' + m.getName()); q[i] = Math.round(s[i] / 32 * 32767); }
		a.setArray(q).setNormalized(true);
	}
	await doc.transform(F.reorder({encoder: M.MeshoptEncoder}), F.quantize({...(opt.hier ? {pattern: /^(?!POSITION)/} : {}), quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 14, quantizeColor: 8}));
	doc.createExtension(E.EXTMeshoptCompression).setRequired(true).setEncoderOptions({method: E.EXTMeshoptCompression.EncoderMethod.FILTER});
	emit(pos[1], await io.writeBinary(doc));
}
