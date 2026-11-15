// Prints every sentence Brick Builder can say, per language, as JSON [[text, mood], ...] (read from ../words.js).
// calm = instructions, slow and clear; hype = the race's calls (praise, the finished models), quicker and brighter.
// Usage: node tools/phrases.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const CALM = new Set(['pick', 'howto', 'wrong', 'last', 'free', 'welcome']);
const sandbox = {window: {}};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'words.js'), 'utf8'), sandbox);
const say = sandbox.window.BB_WORDS.SAY;
const phrases = (lang) => Object.entries(say[lang]).map(([key, text]) => [text, CALM.has(key) ? 'calm' : 'hype']);
process.stdout.write(JSON.stringify({ar: phrases('ar'), en: phrases('en')}));
