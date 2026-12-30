// The version is in the file name, so no browser or offline cache can hand out an older model: raise it with every new OrbitBoy.glb.
// Writes models/OrbitBoy.v2.js: the exact bytes of OrbitKit/OrbitBoy.glb as a classic script, because a file:// page cannot fetch a .glb.
//   node kitty-chase/tools/orbit-pack.js           write it
//   node kitty-chase/tools/orbit-pack.js --check   only check that the packed copy is still byte for byte the original
const fs = require('fs'), path = require('path'), assert = require('assert'), crypto = require('crypto');
const SHA = 'd001fa20df1ca607dc29244c91c74154e7c9b606f8d11c0c69c989c1406754bc';
const out = path.join(__dirname, '../models/OrbitBoy.v2.js'), sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

if (!process.argv.includes('--check')) {
	const glb = fs.readFileSync(path.join(__dirname, '../../OrbitKit/OrbitBoy.glb'));
	assert.strictEqual(sha(glb), SHA, 'OrbitKit/OrbitBoy.glb is not the supplied file');
	fs.mkdirSync(path.dirname(out), {recursive: true});
	fs.writeFileSync(out, '(window.KC = window.KC || {}).ORBIT_GLB = "' + glb.toString('base64') + '";\n');
}
assert.strictEqual(sha(Buffer.from(fs.readFileSync(out, 'utf8').split('"')[1], 'base64')), SHA, 'models/OrbitBoy.v2.js does not hold the original model');
console.log('models/OrbitBoy.v2.js holds the original OrbitBoy.glb');
