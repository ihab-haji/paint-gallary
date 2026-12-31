// Writes family.bin, the locked copy of his model for the website. It is public: the password is all that protects it.
//   node yalla-fares/tools/lock-avatar.cjs <password>
const fs = require('fs'), path = require('path'), crypto = require('crypto'), dir = path.join(__dirname, '../private/'), pass = process.argv[2];
if (!pass) throw Error('Which password?');
const glb = Buffer.from(fs.readFileSync(dir + 'fares.v1.js', 'utf8').split('"')[1], 'base64'), face = fs.readFileSync(dir + 'kitty-chase-face.jpg'), n = Buffer.alloc(4); n.writeUInt32LE(face.length);
const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', crypto.pbkdf2Sync(pass, iv, 600000, 32, 'sha256'), iv);
fs.writeFileSync(path.join(__dirname, '../family.bin'), Buffer.concat([iv, c.update(Buffer.concat([n, face, glb])), c.final(), c.getAuthTag()]));
