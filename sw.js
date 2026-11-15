/* Lets the installed app (iPad / Android home screen) open fast and work WITHOUT internet.
   - The first time it opens online, it saves the whole app: pages, code, every picture, your photos and the fonts.
   - Pages, code and styles: always try the newest version first, fall back to the saved copy when offline.
   - Pictures and fonts: use the saved copy (they rarely change). */
const CACHE = 'paint-studio-hero-brawl-01';
const CORE = ['./', 'index.html', 'style.css', 'magic.js', 'app.js', 'images.js', 'images-list.js', 'manifest.webmanifest',
	'assets/album.svg', 'assets/board.svg', 'assets/coloring.svg', 'assets/level2.svg', 'assets/blockmath.svg', 'block-math/index.html', 'block-math/vendor/three.min.js',
	'assets/cupball.svg', 'cup-ball/index.html', 'cup-ball/cup-ball.css', 'cup-ball/cup-ball.js', 'cup-ball/words.js', 'cup-ball/audio/ar/index.js', 'cup-ball/audio/en/index.js',
	'assets/memory.svg', 'memory-game/index.html', 'memory-game/cards.js',
	'assets/monkey.svg', 'assets/vendor/phaser.min.js', 'monkey-mischief/index.html', 'monkey-mischief/mm.css', 'monkey-mischief/words.js',
	'monkey-mischief/audio/ar/index.js', 'monkey-mischief/audio/en/index.js',
	'assets/water.svg', 'water-blaster/index.html', 'water-blaster/wb.css', 'water-blaster/words.js', 'water-blaster/audio/ar/index.js', 'water-blaster/audio/en/index.js',
	...['sound', 'art', 'layout', 'models', 'arena', 'fx', 'input', 'fighter', 'water', 'pickups', 'events', 'bot', 'hud', 'scene', 'main'].map((f) => `water-blaster/js/${f}.js`),
	'assets/balloon.webp', 'balloon-panic/index.html', 'balloon-panic/bp.css', 'balloon-panic/words.js', 'balloon-panic/audio/ar/index.js', 'balloon-panic/audio/en/index.js',
	...['config', 'audio', 'art', 'layout', 'effects', 'players', 'hot', 'balloon', 'bomb', 'pass', 'input', 'explosion', 'events', 'score', 'round', 'scene', 'main'].map((f) => `balloon-panic/js/${f}.js`),
	'assets/freeze.webp', 'assets/vendor/three.min.js', 'assets/three-kit/kit.js',
	'red-light/index.html', 'red-light/rl.css', 'red-light/words.js', 'red-light/audio/ar/index.js', 'red-light/audio/en/index.js',
	...['sound', 'referee', 'bots', 'runner', 'tilly', 'arena', 'hud', 'race', 'main'].map((f) => `red-light/js/${f}.js`),
	'assets/bricks.webp', 'brick-builder/index.html', 'brick-builder/bb.css', 'brick-builder/words.js', 'brick-builder/audio/ar/index.js', 'brick-builder/audio/en/index.js',
	...['sound', 'bricks', 'models', 'scene', 'play', 'main'].map((f) => `brick-builder/js/${f}.js`),
	'assets/brawl.webp', 'hero-brawl/index.html', 'hero-brawl/hb.css', 'hero-brawl/words.js', 'hero-brawl/img/little.jpg', 'hero-brawl/img/big.jpg', 'hero-brawl/img/hulk.webp', 'hero-brawl/audio/ar/index.js', 'hero-brawl/audio/en/index.js',
	...['sound', 'forge', 'kids', 'giant', 'poses', 'arena', 'fx', 'fight', 'hud', 'main'].map((f) => `hero-brawl/js/${f}.js`),
	'assets/puzzle.svg', 'puzzle/index.html', 'puzzle/puzzle.css', 'puzzle/puzzle.js', 'puzzle/art.js', 'puzzle/words.js', 'puzzle/audio/ar/index.js', 'puzzle/audio/en/index.js',
	...['puppy-garden', 'dino-valley', 'sea-turtle', 'farm-friends', 'ocean-friends', 'forest-picnic'].map((f) => `puzzle/pictures/${f}.jpg`),
	...['sound', 'art', 'layout', 'fx', 'input', 'monkey', 'bananas', 'baskets', 'traps', 'powerups', 'gorilla', 'bot', 'director', 'hud', 'scene', 'main'].map((f) => `monkey-mischief/js/${f}.js`),
	'assets/players/players.js', 'assets/players/heroes.js',
	'assets/vendor/gsap.min.js', 'assets/vendor/confetti.js',
	'assets/icons/apple-touch-icon.png', 'assets/icons/icon-192.png', 'assets/icons/icon-512.png', 'assets/icons/icon-maskable-512.png'];
const FONTS_CSS = 'https://fonts.googleapis.com/css2?family=Baloo+Bhaijaan+2:wght@500;700;800&family=Fredoka:wght@500;600;700&display=swap';

// read the picture lists (they are written for the page, so give them a "window" to write into)
self.window = self;
try {
	importScripts('images.js', 'images-list.js');
} catch (err) {
	/* no lists: only the core is saved */
}
try {
	importScripts('memory-game/cards.js');
} catch (err) {
	/* no memory game cards: its voice is saved when first played */
}
try {
	importScripts('monkey-mischief/audio/ar/index.js', 'monkey-mischief/audio/en/index.js');
} catch (err) {
	/* no monkey voice lists: its clips are saved when first played */
}

try {
	importScripts('water-blaster/audio/ar/index.js', 'water-blaster/audio/en/index.js');
} catch (err) {
	/* no water battle voice lists: its clips are saved when first played */
}

try {
	importScripts('puzzle/audio/ar/index.js', 'puzzle/audio/en/index.js');
} catch (err) {
	/* no puzzle voice lists: its clips are saved when first played */
}

// the puzzle game's recorded voice (puzzle/tools/make_voice.py)
function puzzleVoice() {
	const clips = (map, lang) => Object.values(map || {}).map((id) => `puzzle/audio/${lang}/${id}.mp3`);

	return [...clips(self.PUZZLE_VOICE_AR, 'ar'), ...clips(self.PUZZLE_VOICE_EN, 'en')];
}

// Monkey Mischief's recorded voice (monkey-mischief/tools/make_voice.py): every clip in both languages
function monkeyVoice() {
	const clips = (map, lang) => Object.values(map || {}).map((id) => `monkey-mischief/audio/${lang}/${id}.mp3`);

	return [...clips(self.MM_VOICE_AR, 'ar'), ...clips(self.MM_VOICE_EN, 'en')];
}

try {
	importScripts('balloon-panic/audio/ar/index.js', 'balloon-panic/audio/en/index.js');
} catch (err) {
	/* no balloon game voice lists: its clips are saved when first played */
}

// Balloon Panic's recorded voice (balloon-panic/tools/make_voice.py): every clip in both languages
function balloonVoice() {
	const clips = (map, lang) => Object.values(map || {}).map((id) => `balloon-panic/audio/${lang}/${id}.mp3`);

	return [...clips(self.BP_VOICE_AR, 'ar'), ...clips(self.BP_VOICE_EN, 'en')];
}

try {
	importScripts('red-light/audio/ar/index.js', 'red-light/audio/en/index.js');
} catch (err) {
	/* no Freeze Dash voice lists: its clips are saved when first played */
}
try {
	importScripts('brick-builder/audio/ar/index.js', 'brick-builder/audio/en/index.js');
} catch (err) {
	/* no Brick Builder voice lists: its clips are saved when first played */
}

// Brick Builder's recorded voice (brick-builder/tools/make_voice.py): every clip in both languages
function bricksVoice() {
	const clips = (map, lang) => Object.values(map || {}).map((id) => `brick-builder/audio/${lang}/${id}.mp3`);

	return [...clips(self.BB_VOICE_AR, 'ar'), ...clips(self.BB_VOICE_EN, 'en')];
}

// Freeze Dash's recorded voice (red-light/tools/make_voice.py): every clip in both languages
function freezeVoice() {
	const clips = (map, lang) => Object.values(map || {}).map((id) => `red-light/audio/${lang}/${id}.mp3`);

	return [...clips(self.RL_VOICE_AR, 'ar'), ...clips(self.RL_VOICE_EN, 'en')];
}

// Hero Brawl's recorded announcer (hero-brawl/tools/make_voice.py): every clip in both languages
try {
	importScripts('hero-brawl/audio/ar/index.js', 'hero-brawl/audio/en/index.js');
} catch (err) {
	/* no brawl voice lists: its clips are saved when first played */
}
function brawlVoice() {
	const v = self.HB_VOICE || {};
	const clips = (map, lang) => Object.values(map || {}).map((id) => `hero-brawl/audio/${lang}/${id}.mp3`);

	return [...clips(v.ar, 'ar'), ...clips(v.en, 'en')];
}

// Water Blaster Arena's recorded voice (water-blaster/tools/make_voice.py): every clip in both languages
function waterVoice() {
	const clips = (map, lang) => Object.values(map || {}).map((id) => `water-blaster/audio/${lang}/${id}.mp3`);

	return [...clips(self.WB_VOICE_AR, 'ar'), ...clips(self.WB_VOICE_EN, 'en')];
}

// the memory game's recorded voice (memory-game/tools/make_voice.py): every card name and phrase, in both languages
function memoryVoice() {
	const keys = ['title', 'look', 'go', 'great1', 'great2', 'great3', 'great4', 'win', 'open', 'prize'];
	(self.MEMORY_THEMES || []).forEach((theme) => keys.push(`th_${theme.id}`, ...theme.items.map((item) => item.id)));

	return ['ar', 'en'].flatMap((lang) => keys.map((key) => `memory-game/audio/${lang}/${key}.mp3`));
}

// the memory game's picture cards (memory-game/cards/<theme>/<name>.webp)
function memoryPictures() {
	return (self.MEMORY_THEMES || []).flatMap((theme) => theme.items.filter((item) => item.img).map((item) => `memory-game/${item.img}`));
}

function allPictures() {
	const config = self.PAINT_CONFIG || {};
	const listed = [...(config.album || []), ...(config.coloring || config.images || []), ...(config.level2 || [])];
	const found = self.PAINT_FOUND_IMAGES || [];
	const files = [...listed, ...found].map((entry) => (typeof entry === 'string' ? entry : entry.file));

	return [...new Set(files)];
}

async function saveFonts(cache) {
	try {
		const css = await fetch(FONTS_CSS);
		await cache.put(FONTS_CSS, css.clone());
		const files = (await css.text()).match(/https:\/\/fonts\.gstatic\.com\/[^)]+/g) || [];
		await Promise.all(files.map((url) => cache.add(url).catch(() => {})));
	} catch (err) {
		/* fonts are nice to have; the app still works with the device font */
	}
}

self.addEventListener('install', (event) => {
	event.waitUntil(
		caches.open(CACHE).then(async (cache) => {
			// "reload" = always download a fresh copy from the website, never an old one the browser kept
			const fresh = (file) => new Request(file, {cache: 'reload'});
			await cache.addAll(CORE.map(fresh));
			// one missing picture must not stop the rest from being saved
			await Promise.all([...allPictures(), ...memoryPictures(), ...memoryVoice(), ...monkeyVoice(), ...waterVoice(), ...balloonVoice(), ...freezeVoice(), ...brawlVoice(), ...bricksVoice(), ...puzzleVoice()].map((file) => cache.add(fresh(file)).catch(() => {})));
			await saveFonts(cache);
			// tell the open page that everything is saved
			const pages = await self.clients.matchAll({includeUncontrolled: true});
			pages.forEach((page) => page.postMessage('offline-ready'));
		}).then(() => self.skipWaiting())
	);
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		caches.keys()
			.then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
			.then(() => self.clients.claim())
	);
});

self.addEventListener('fetch', (event) => {
	const request = event.request;
	if (request.method !== 'GET') return;
	const url = new URL(request.url);
	const isFont = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
	if (url.origin !== self.location.origin && !isFont) return;
	if (url.pathname.endsWith('images-data.js')) return; // only needed when opened as a file, never online

	const save = (response) => {
		if (response.ok || response.type === 'opaque') {
			const copy = response.clone();
			caches.open(CACHE).then((cache) => cache.put(request, copy));
		}

		return response;
	};
	const savedFirst = () => caches.match(request).then((saved) => saved || fetch(request).then(save));
	// "no-cache" = ask the website if there is something newer (cheap when nothing changed)
	const networkFirst = () =>
		fetch(request, {cache: 'no-cache'})
			.then(save)
			.catch(() => caches.match(request, {ignoreSearch: true}).then((saved) => saved || caches.match('index.html')));

	event.respondWith(request.destination === 'image' || isFont ? savedFirst() : networkFirst());
});
