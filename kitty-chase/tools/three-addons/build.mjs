// Bundles entry.js; every import of 'three' itself resolves to the page's global THREE (three-global.js), so nothing is duplicated.
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';

const here = (f) => fileURLToPath(new URL(f, import.meta.url));
await build({
	entryPoints: [here('entry.js')],
	bundle: true,
	minify: true,
	format: 'iife',
	target: 'es2019',
	outfile: here('../../vendor/three-addons.js'),
	banner: {js: '/* three.js r187 add-ons (MIT): GLTFLoader, SkeletonUtils. Built by kitty-chase/tools/three-addons. */'},
	plugins: [{name: 'three-global', setup(b) { b.onResolve({filter: /^three$/}, () => ({path: here('three-global.js')})); }}]
});
