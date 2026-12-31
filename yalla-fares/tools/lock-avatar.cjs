// Writes family.bin, the locked copy of his model for the website, and prints the family link.
//   node yalla-fares/tools/lock-avatar.cjs <password> [website address]
// The long secret stays in private/family-key.txt (git-ignored). Delete that file to make a new one: old family links then stop working.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), dir = path.join(__dirname, '../private/'), pass = process.argv[2];
if (!pass) throw Error('Which password?');
const kf = dir + 'family-key.txt'; if (!fs.existsSync(kf)) fs.writeFileSync(kf, crypto.randomBytes(32).toString('base64url'), {mode: 0o600});
const secret = fs.readFileSync(kf, 'utf8').trim(), glb = Buffer.from(fs.readFileSync(dir + 'fares.v1.js', 'utf8').split('"')[1], 'base64'), face = fs.readFileSync(dir + 'kitty-chase-face.jpg'), n = Buffer.alloc(4); n.writeUInt32LE(face.length);
const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', crypto.createHash('sha256').update(secret + ':' + pass).digest(), iv);
fs.writeFileSync(path.join(__dirname, '../family.bin'), Buffer.concat([iv, c.update(Buffer.concat([n, face, glb])), c.final(), c.getAuthTag()]));
console.log((process.argv[3] || 'https://<your website>/') + '#family=' + secret);
