// Writes private/fares.v1.js: the exact bytes of FaresWeb/Fares.glb as a classic script, because a file:// page cannot fetch a .glb.
//   node yalla-fares/tools/pack-avatar.cjs           write it
//   node yalla-fares/tools/pack-avatar.cjs --check   only check that the packed copy is still byte for byte the original
// private/ is in .gitignore: the avatar is family material and never leaves this computer.
const fs = require('fs'), path = require('path'), assert = require('assert'), crypto = require('crypto');
const SHA = '310b8bab99c081a61338573e3e4aa3324ee60c17a4cc321e1e378d63365b9fce';
const out = path.join(__dirname, '../private/fares.v1.js'), sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

if (!process.argv.includes('--check')) {
	const glb = fs.readFileSync(path.join(__dirname, '../../FaresWeb/Fares.glb'));
	assert.strictEqual(sha(glb), SHA, 'FaresWeb/Fares.glb is not the supplied file');
	fs.mkdirSync(path.dirname(out), {recursive: true});
	fs.writeFileSync(out, '(window.YF = window.YF || {}).GLB = "' + glb.toString('base64') + '";\n');
}
assert.strictEqual(sha(Buffer.from(fs.readFileSync(out, 'utf8').split('"')[1], 'base64')), SHA, 'private/fares.v1.js does not hold the original model');
console.log('private/fares.v1.js holds the original Fares.glb');
