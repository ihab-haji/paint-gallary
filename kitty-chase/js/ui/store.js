/* KC.Store: everything Kitty Chase remembers, in localStorage 'kc.v1'.
   Fields are readable straight off KC.Store (KC.Store.kid, .settings, .best, .coins, .tutorialDone, ...)
   and also as KC.Store.data. Missions and trophies (definitions + progress) live here too. */
window.KC = window.KC || {};
(() => {
	const KEY = 'kc.v1';
	const POWERS = ['magnet', 'superJump', 'shield', 'flight', 'x2', 'boost'];

	// mission kinds: "total" grows across runs, "run" counts the best single run
	const KIND = {
		coins: {icon: 'coin', text: 'm_coins'},
		jump: {icon: 'arrow-up', text: 'm_jump'},
		slide: {icon: 'arrow-down', text: 'm_slide'},
		lane: {icon: 'lanes', text: 'm_lane'},
		flight: {icon: 'balloons', text: 'm_flight'},
		power: {icon: 'star', text: 'm_power'},
		distance: {icon: 'flag', text: 'm_distance', run: true},
		cat: {icon: 'cat', text: 'm_cat'},
		runs: {icon: 'replay', text: 'm_runs'},
		score: {icon: 'trophy', text: 'm_score', run: true},
		magnet: {icon: 'magnet', text: 'm_magnet'},
		shield: {icon: 'shield', text: 'm_shield'},
		boost: {icon: 'skates', text: 'm_boost'},
		x2: {icon: 'x2', text: 'm_x2'},
		superJump: {icon: 'sneakers', text: 'm_superJump'},
		gift: {icon: 'gift', text: 'm_gift'},
		gem: {icon: 'gem', text: 'm_gem'},
		name: {icon: 'party', text: 'm_name'},
		sticker: {icon: 'album', text: 'm_sticker'},
		catch: {icon: 'cat', text: 'm_catch'},
		zone: {icon: 'map', text: 'm_zone'}
	};
	// collectible stickers (img/ui/stickers/<id>.svg), in album order
	const STICKERS = ['icecream', 'seagull', 'lighthouse', 'sunflower', 'boat', 'kitty', 'shell', 'crab', 'starfish', 'kite', 'anchor', 'beachball'];
	const SETS = [
		[['coins', 50], ['jump', 10], ['flight', 1]],
		[['distance', 500], ['gift', 3], ['cat', 1]],
		[['coins', 100], ['lane', 20], ['gem', 1]],
		[['name', 1], ['runs', 3], ['shield', 1]],
		[['distance', 1000], ['sticker', 1], ['coins', 200]],
		[['slide', 10], ['magnet', 1], ['catch', 1]],
		[['zone', 3], ['superJump', 1], ['gem', 3]],
		[['cat', 2], ['slide', 20], ['boost', 1]],
		[['score', 5000], ['x2', 1], ['power', 5]],
		[['distance', 1500], ['coins', 500], ['lane', 50]],
		[['runs', 10], ['cat', 5], ['jump', 50]]
	];

	const TROPHIES = [
		{id: 'a_first', icon: 'flag', test: (s) => s.stats.runs >= 1},
		{id: 'a_m1000', icon: 'sneakers', test: (s) => s.stats.farthest >= 1000},
		{id: 'a_m3000', icon: 'skates', test: (s) => s.stats.farthest >= 3000},
		{id: 'a_coinsRun', icon: 'magnet', test: (s) => s.stats.mostCoins >= 100},
		{id: 'a_coins1000', icon: 'coin', test: (s) => s.stats.coins >= 1000},
		{id: 'a_allPower', icon: 'x2', test: (s) => POWERS.every((p) => s.stats.powerups[p] > 0)},
		{id: 'a_cat10', icon: 'cat', test: (s) => s.stats.cats >= 10},
		{id: 'a_flyer', icon: 'balloons', test: (s) => s.stats.powerups.flight >= 5},
		{id: 'a_mission', icon: 'missions', test: (s) => s.missions.set >= 1},
		{id: 'a_runs25', icon: 'replay', test: (s) => s.stats.runs >= 25},
		{id: 'a_record', icon: 'crown', test: (s) => s.stats.records >= 1},
		{id: 'a_both', icon: 'heroes', test: (s) => Object.keys(s.stats.kidsPlayed).length >= 2},
		{id: 'a_gift3', icon: 'gift', test: (s) => s.stats.gifts >= 3},
		{id: 'a_jump100', icon: 'arrow-up', test: (s) => s.stats.jumps >= 100},
		{id: 'a_name', icon: 'party', test: (s) => s.stats.names >= 1},
		{id: 'a_gifts3', icon: 'gift', test: (s) => s.stats.surpriseGifts >= 3},
		{id: 'a_gem', icon: 'gem', test: (s) => s.stats.gems >= 1},
		{id: 'a_sticker', icon: 'album', test: (s) => Object.keys(s.stickers).length >= 1},
		{id: 'a_album', icon: 'crown', test: (s) => STICKERS.every((k) => s.stickers[k] > 0)},
		{id: 'a_catch', icon: 'cat', test: (s) => s.stats.catches >= 1},
		{id: 'a_shop', icon: 'wardrobe', test: (s) => s.stats.bought >= 1},
		{id: 'a_level5', icon: 'star', test: (s) => levelOf(s.xp).level >= 5},
		{id: 'a_daily3', icon: 'calendar', test: (s) => s.daily.streak >= 3},
		{id: 'a_zones', icon: 'map', test: (s) => Object.values(s.zones).some((z) => Object.keys(z).length >= 5)},
		{id: 'a_worlds', icon: 'w-jungle', test: (s) => Object.values(s.adv).some((a) => Object.keys(a.worlds).length >= 3)},
		{id: 'a_friends', icon: 'egg', test: (s) => Object.values(s.adv).some((a) => a.buddies.length >= 2)},
		{id: 'a_octo', icon: 'octo', test: (s) => Object.values(s.adv).some((a) => a.bosses.octo)},
		{id: 'a_robot', icon: 'robot', test: (s) => Object.values(s.adv).some((a) => a.bosses.robot)},
		{id: 'a_market', icon: 'zone-market', test: (s) => Object.values(s.adv).some((a) => a.levels && a.levels.market)},
		{id: 'a_market3', icon: 'pineapple', test: (s) => Object.values(s.adv).some((a) => a.levels && a.levels.market && a.levels.market.stars.every(Boolean))}
	];
	const GIFT = [50, 75, 100, 125, 150, 200, 300];

	/* ---------- player level: XP from every run; each level opens new wardrobe items and pays a coin bonus ---------- */
	const need = (lvl) => 200 + 150 * (lvl - 1); // XP from this level to the next
	function levelOf(xp) {
		let lvl = 1;
		let left = Math.max(0, xp || 0);
		while (left >= need(lvl)) left -= need(lvl++);
		return {level: lvl, into: left, need: need(lvl)};
	}

	/* ---------- wardrobe: bought only with coins earned in the game; lvl = the level that opens it ---------- */
	const SLOTS = ['hat', 'glasses', 'kit', 'cape', 'shoes', 'bag', 'cat', 'trail'];
	const ITEMS = [
		{id: 'cap_red', slot: 'hat', price: 150, lvl: 1},
		{id: 'shoes_orange', slot: 'shoes', price: 200, lvl: 1},
		{id: 'cap_teal', slot: 'hat', price: 250, lvl: 2},
		{id: 'shades_pink', slot: 'glasses', price: 200, lvl: 2},
		{id: 'cat_bow', slot: 'cat', price: 250, lvl: 3},
		{id: 'bag_rocket', slot: 'bag', price: 400, lvl: 3},
		{id: 'shoes_lime', slot: 'shoes', price: 350, lvl: 4},
		{id: 'trail_stars', slot: 'trail', price: 500, lvl: 4},
		{id: 'shades_teal', slot: 'glasses', price: 400, lvl: 5},
		{id: 'kit_home', slot: 'kit', price: 600, lvl: 5},
		{id: 'cat_bell', slot: 'cat', price: 450, lvl: 6},
		{id: 'cape_red', slot: 'cape', price: 800, lvl: 6},
		{id: 'cap_gold', slot: 'hat', price: 700, lvl: 7},
		{id: 'trail_hearts', slot: 'trail', price: 700, lvl: 7},
		{id: 'bag_dino', slot: 'bag', price: 650, lvl: 8},
		{id: 'kit_away', slot: 'kit', price: 900, lvl: 8},
		{id: 'shades_gold', slot: 'glasses', price: 900, lvl: 9},
		{id: 'shoes_gold', slot: 'shoes', price: 1000, lvl: 9},
		{id: 'cape_purple', slot: 'cape', price: 1200, lvl: 10},
		{id: 'trail_rainbow', slot: 'trail', price: 1500, lvl: 10},
		{id: 'hat_straw', slot: 'hat', price: 0, won: 'market'} // not for sale: the monkey gives it back at the end of that level
	];
	const item = (id) => ITEMS.find((x) => x.id === id);

	/* ---------- daily challenges: 3 a day, picked by the date; finishing all 3 grows the streak ---------- */
	const DAILY = [['coins', 150], ['jump', 15], ['slide', 10], ['lane', 30], ['distance', 800], ['cat', 2], ['gift', 2], ['gem', 1], ['power', 3], ['runs', 3], ['flight', 1], ['magnet', 1], ['shield', 1], ['catch', 1], ['zone', 2]];
	const dailyPay = (day) => (day === 7 ? 700 : day === 3 ? 300 : 100); // day = 1..7 of the streak week

	const fresh = () => ({
		settings: {music: 0.7, sfx: 0.9, lang: 'ar', quality: 'auto', shake: true, voice: true, assist: false},
		kid: 'laith',
		best: {},
		coins: 0,
		missions: {set: 0, list: makeSet(0)},
		achievements: {},
		tutorialDone: false,
		stats: {runs: 0, jumps: 0, slides: 0, lanes: 0, coins: 0, cats: 0, distance: 0, farthest: 0, mostCoins: 0, records: 0, gifts: 0, surpriseGifts: 0, gems: 0, names: 0, catches: 0, bought: 0, dailies: 0, powerups: {}, kidsPlayed: {}},
		runs: {},
		stickers: {},
		xp: 0,
		owned: {},
		equipped: {},
		daily: {day: '', list: [], streak: 0, last: ''},
		zones: {},
		bestDist: {},
		gift: {last: '', streak: 0},
		adv: {} // per kid: what KC.Game.adventure() learned and unlocked
	});

	function makeSet(n) {
		// after the last set the list starts again with doubled goals
		const round = Math.floor(n / SETS.length);
		return SETS[n % SETS.length].map(([kind, target]) => ({kind, target: target * (round + 1), progress: 0, done: false}));
	}

	let data;
	try {
		data = JSON.parse(localStorage.getItem(KEY));
	} catch (e) {}
	const base = fresh();
	if (!data || typeof data !== 'object') data = base;
	else {
		// fill any field an older save is missing
		for (const k in base) if (data[k] === undefined) data[k] = base[k];
		data.settings = Object.assign(base.settings, data.settings);
		data.stats = Object.assign(base.stats, data.stats);
	}

	const today = (d = new Date()) => d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
	const listeners = [];
	const emit = (name, detail) => {
		listeners.forEach((fn) => fn(name, detail));
		if (KC.bus) KC.bus.emit('store:' + name, detail);
	};

	const Store = {
		KEY,
		POWERS,
		KIND,
		STICKERS,
		TROPHIES,
		ITEMS,
		SLOTS,
		levelOf,
		item,
		dailyPay,
		GIFT,
		get data() {
			return data;
		},
		save() {
			try {
				localStorage.setItem(KEY, JSON.stringify(data));
			} catch (e) {}
		},
		reset() {
			const keep = data.settings;
			data = fresh();
			data.settings = keep;
			Store.save();
			emit('reset');
		},
		/** listen to store changes: fn(name, detail); names: mission, missionSet, trophy, coins, reset */
		on(fn) {
			listeners.push(fn);
		},
		set(key, value) {
			if (key in data.settings) data.settings[key] = value;
			else data[key] = value;
			Store.save();
		},
		mult() {
			return Math.min(30, 1 + data.missions.set);
		},
		bestFor(kid) {
			return data.best[kid || data.kid] || 0;
		},
		/** add to a mission counter (events during a run); returns missions that changed */
		track(kind, amount = 1) {
			const s = data.stats;
			if (kind === 'jump') s.jumps += amount;
			else if (kind === 'slide') s.slides += amount;
			else if (kind === 'lane') s.lanes += amount;
			else if (kind === 'cat') s.cats += amount;
			else if (kind === 'gift') s.surpriseGifts += amount;
			else if (kind === 'gem') s.gems += amount;
			else if (kind === 'name') s.names += amount;
			else if (kind === 'catch') s.catches += amount;
			else if (POWERS.includes(kind)) s.powerups[kind] = (s.powerups[kind] || 0) + amount;
			Store.daily();
			trackDaily(kind, amount);
			const changed = [];
			data.missions.list.forEach((m) => {
				if (m.done || KIND[m.kind].run || m.kind !== kind) return;
				m.progress = Math.min(m.target, m.progress + amount);
				changed.push(m);
				if (m.progress >= m.target) complete(m);
			});
			if (changed.length) Store.save();
			return changed;
		},
		/** a run is over: bank coins, bests, run-scoped missions, trophies */
		recordRun(r) {
			const kid = r.kid || data.kid;
			const s = data.stats;
			const before = data.best[kid] || 0;
			const isBest = !r.level && r.score > before; // a level keeps its own best (adv().levels)
			if (isBest) data.best[kid] = r.score;
			if (isBest && before > 0) s.records++;
			data.coins += r.coins || 0;
			s.coins += r.coins || 0;
			s.distance += r.distance || 0;
			s.farthest = Math.max(s.farthest, r.distance || 0);
			s.mostCoins = Math.max(s.mostCoins, r.coins || 0);
			s.kidsPlayed[kid] = 1;
			if (!r.level) data.bestDist[kid] = Math.max(data.bestDist[kid] || 0, Math.floor(r.distance || 0));
			Store.daily();
			data.daily.list.forEach((m) => {
				if (!m.done && m.kind === 'distance') bumpDaily(m, Math.max(m.progress, Math.floor(r.distance || 0)) - m.progress);
			});
			data.runs[kid] = data.runs[kid] || [];
			if (!r.level) data.runs[kid].unshift({score: r.score, coins: r.coins, distance: r.distance, at: Date.now()});
			data.runs[kid].length = Math.min(data.runs[kid].length, 5);
			data.missions.list.forEach((m) => {
				if (m.done || !KIND[m.kind].run) return;
				m.progress = Math.min(m.target, Math.max(m.progress, Math.floor(m.kind === 'score' ? r.score : r.distance) || 0));
				if (m.progress >= m.target) complete(m);
			});
			Store.checkTrophies();
			Store.save();
			return {isBest, before};
		},
		/** a new run started: counts it (runs mission) */
		startRun(kid) {
			data.stats.runs++;
			Store.track('runs', 1);
		},
		/** when every mission of the set is done, the next set comes in and the multiplier grows */
		nextSetIfDone() {
			const m = data.missions;
			if (!m.list.every((x) => x.done)) return false;
			m.set++;
			m.list = makeSet(m.set);
			Store.save();
			emit('missionSet', Store.mult());
			Store.checkTrophies();
			return true;
		},
		checkTrophies() {
			const won = [];
			TROPHIES.forEach((t) => {
				if (!data.achievements[t.id] && t.test(data)) {
					data.achievements[t.id] = Date.now();
					won.push(t);
				}
			});
			if (won.length) {
				Store.save();
				won.forEach((t) => emit('trophy', t));
			}
			return won;
		},
		/** a sticker was found; returns true the first time this sticker is collected */
		addSticker(id) {
			if (!STICKERS.includes(id)) return false;
			const isNew = !data.stickers[id];
			data.stickers[id] = (data.stickers[id] || 0) + 1;
			Store.save();
			emit('sticker', {id, isNew});
			return isNew;
		},
		/** player level now: {level, into, need} */
		level() {
			return levelOf(data.xp);
		},
		/** add XP after a run; returns {before, after, gained: [levels], unlocks: [items], bonus} */
		addXP(n) {
			const before = levelOf(data.xp);
			data.xp += Math.max(0, Math.round(n || 0));
			const after = levelOf(data.xp);
			const gained = [];
			for (let l = before.level + 1; l <= after.level; l++) gained.push(l);
			const unlocks = ITEMS.filter((x) => x.lvl > before.level && x.lvl <= after.level);
			const bonus = gained.reduce((a, l) => a + l * 25, 0);
			if (bonus) {
				data.coins += bonus;
				emit('coins', data.coins);
			}
			Store.save();
			if (gained.length) emit('level', {level: after.level, unlocks, bonus});
			return {before, after, gained, unlocks, bonus};
		},
		/** wardrobe: what the kid can do with an item now: 'worn' | 'owned' | 'buy' | 'poor' | 'locked' */
		itemState(id, kid) {
			const x = item(id);
			if (!x) return 'locked';
			if (data.owned[id]) return Store.worn(kid)[x.slot] === id ? 'worn' : 'owned';
			if (x.won || levelOf(data.xp).level < x.lvl) return 'locked';
			return data.coins >= x.price ? 'buy' : 'poor';
		},
		worn(kid) {
			const k = kid || data.kid;
			return (data.equipped[k] = data.equipped[k] || {});
		},
		/** spend earned coins on an item (and put it on); false if it can't be bought */
		buy(id, kid) {
			const x = item(id);
			if (!x || Store.itemState(id, kid) !== 'buy') return false;
			data.coins -= x.price;
			data.owned[id] = Date.now();
			data.stats.bought++;
			emit('coins', data.coins);
			Store.wear(id, kid);
			Store.checkTrophies();
			return true;
		},
		/** a level's own costume, the first time it is finished; the item, or undefined */
		win(level) {
			const x = ITEMS.find((i) => i.won === level && !data.owned[i.id]);
			if (x) data.owned[x.id] = Date.now();
			return x;
		},
		/** put an owned item on (or take it off when it is already on) */
		wear(id, kid) {
			const x = item(id);
			if (!x || !data.owned[id]) return false;
			const w = Store.worn(kid);
			if (w[x.slot] === id) delete w[x.slot];
			else w[x.slot] = id;
			Store.save();
			emit('wardrobe', {kid: kid || data.kid, slots: Object.assign({}, w)});
			return true;
		},
		/** today's three challenges (made fresh on a new day) */
		daily() {
			const d = data.daily;
			const day = today();
			if (d.day !== day) {
				let h = 0;
				for (const ch of day) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
				const pool = DAILY.slice();
				d.list = [];
				while (d.list.length < 3) {
					const [kind, target] = pool.splice(h % pool.length, 1)[0];
					d.list.push({kind, target, progress: 0, done: false});
					h = (h * 1103515245 + 12345) >>> 0;
				}
				d.day = day;
				Store.save();
			}
			return d;
		},
		/** the streak day (1..7) that finishing today's challenges counts as */
		dailyDay() {
			const d = data.daily;
			const y = new Date();
			y.setDate(y.getDate() - 1);
			if (d.last === today()) return ((d.streak - 1) % 7) + 1;
			return d.last === today(y) ? (d.streak % 7) + 1 : 1;
		},
		/** a zone was reached; returns true when this kid sees it for the first time */
		discover(zone, kid) {
			const k = kid || data.kid;
			const z = (data.zones[k] = data.zones[k] || {});
			if (z[zone]) return false;
			z[zone] = Date.now();
			Store.save();
			return true;
		},
		giftReady() {
			return data.gift.last !== today();
		},
		/** the streak day the next (or today's) gift belongs to, 1..7 */
		giftDay() {
			const g = data.gift;
			if (!Store.giftReady()) return g.streak;
			const y = new Date();
			y.setDate(y.getDate() - 1);
			return g.last === today(y) ? (g.streak % 7) + 1 : 1;
		},
		openGift() {
			if (!Store.giftReady()) return 0;
			const day = Store.giftDay();
			const coins = GIFT[day - 1];
			data.gift = {last: today(), streak: day};
			data.coins += coins;
			data.stats.gifts++;
			Store.checkTrophies();
			Store.save();
			emit('coins', data.coins);
			return coins;
		}
	};

	function bumpDaily(m, n) {
		if (n <= 0) return;
		m.progress = Math.min(m.target, m.progress + n);
		if (m.progress < m.target) return;
		m.done = true;
		const d = data.daily;
		emit('dailyStep', m);
		if (!d.list.every((x) => x.done) || d.last === today()) return;
		const y = new Date();
		y.setDate(y.getDate() - 1);
		d.streak = d.last === today(y) ? d.streak + 1 : 1;
		d.last = today();
		const day = ((d.streak - 1) % 7) + 1;
		const coins = dailyPay(day);
		data.coins += coins;
		data.stats.dailies++;
		Store.save();
		emit('daily', {day, streak: d.streak, coins});
		emit('coins', data.coins);
	}
	function trackDaily(kind, n) {
		data.daily.list.forEach((m) => !m.done && m.kind === kind && kind !== 'distance' && bumpDaily(m, n));
	}

	function complete(m) {
		m.done = true;
		emit('mission', m);
	}

	// KC.Store.kid, KC.Store.settings, ... read and write the saved data directly
	['settings', 'kid', 'best', 'coins', 'missions', 'achievements', 'tutorialDone', 'stats', 'runs', 'gift', 'stickers', 'xp', 'owned', 'equipped', 'zones', 'bestDist', 'adv'].forEach((k) =>
		Object.defineProperty(Store, k, {
			enumerable: true,
			get: () => data[k],
			set: (v) => {
				data[k] = v;
				Store.save();
			}
		})
	);

	KC.Store = Store;
})();
