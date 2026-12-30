// Bundles entry.js; every import of 'three' itself resolves to the page's global THREE (three-global.js), so nothing is duplicated.
// Also writes vendor/basis.js: the Basis Universal transcoder (js + wasm) as text, because file:// pages cannot fetch it.
import {readFileSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const req = createRequire(join(process.env.NODE_PATH || new URL('node_modules', import.meta.url).pathname, 'x.js')), {build} = req('esbuild');
const here = (f) => fileURLToPath(new URL(f, import.meta.url));
await build({
	entryPoints: [here('entry.js')],
	bundle: true,
	minify: true,
	format: 'iife',
	target: 'es2020',
	outfile: here('../../vendor/three-addons.js'),
	define: {'import.meta.url': '"file:///"'},
	nodePaths: process.env.NODE_PATH ? [process.env.NODE_PATH] : [],
	banner: {js: '/* three.js r187 add-ons (MIT): GLTFLoader, KTX2Loader, MeshoptDecoder, SkeletonUtils. Built by kitty-chase/tools/three-addons. */'},
	plugins: [{name: 'three-global', setup(b) { b.onResolve({filter: /^three$/}, () => ({path: here('three-global.js')})); }}]
});
const basis = join(dirname(req.resolve('three')), '../examples/jsm/libs/basis');
writeFileSync(here('../../vendor/basis.js'), '/* Basis Universal transcoder (Apache-2.0, Binomial LLC), from three.js r187. Built by kitty-chase/tools/three-addons. */\nwindow.KC_BASIS = '
	+ JSON.stringify({js: readFileSync(join(basis, 'basis_transcoder.js'), 'utf8'), wasm: readFileSync(join(basis, 'basis_transcoder.wasm')).toString('base64')}) + ';\n');
