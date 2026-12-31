/* The rules of the game with no pictures in them, so node can test them (tools/logic-test.cjs). */
(function (root) {
	'use strict';
	/* ---------- one thing at a time: a run of timed steps that can be cancelled at any moment, driven only by update(dt) ---------- */
	class Flow {
		constructor() { this.state = 'idle'; this.steps = null; this.i = 0; this.t = 0; this.undo = null; this.id = 0; }
		get busy() { return !!this.steps; }
		// steps: [{s: state name, d: seconds, on(), tick(k 0..1, dt), off()}]; undo is called only if it is cancelled
		run(steps, undo) { this.cancel(); this.steps = steps; this.i = -1; this.undo = undo || null; this.id++; this.next(); return this.id; }
		next() {
			const id = this.id;
			this.i++; this.t = 0;
			if (this.i >= this.steps.length) { this.steps = null; this.undo = null; this.state = 'idle'; return; }
			const s = this.steps[this.i]; this.state = s.s || this.state;
			if (s.on) s.on();
			return id;
		}
		update(dt) {
			let guard = 0;
			while (this.steps && guard++ < 50) {
				const id = this.id, s = this.steps[this.i], d = typeof s.d === 'function' ? s.d() : s.d || 0;
				this.t += dt;
				if (s.tick) s.tick(d ? Math.min(1, this.t / d) : 1, dt);
				if (this.id !== id || !this.steps) return; // the step started something else
				if (this.t < d || (s.until && !s.until())) return;
				if (s.off) s.off();
				if (this.id !== id || !this.steps) return;
				dt = 0; this.next();
			}
		}
		cancel() { const u = this.undo; this.steps = null; this.undo = null; this.state = 'idle'; this.id++; if (u) u(); }
	}

	/* ---------- the round tummy: fills, saturates, always comes back by itself ---------- */
	const Tummy = {
		CAP: 0.96, STEP: 0.155,
		eat: (v, bites) => Math.min(1, v + Tummy.STEP * Math.max(0.34, bites / 3)),
		rest: (v, dt, dancing) => Math.max(0, v - dt * (dancing ? 0.06 : 0.011)),
		full: (v) => v >= Tummy.CAP
	};

	/* ---------- surprises without repeats: picks something not used lately ---------- */
	class Recent {
		constructor(n) { this.n = n; this.list = []; }
		pick(options, rnd) {
			const keep = Math.min(this.n, options.length - 1), late = this.list.slice(-keep || this.list.length), fresh = keep ? options.filter((o) => !late.includes(o)) : options;
			const o = (fresh.length ? fresh : options)[Math.floor((rnd || Math.random)() * (fresh.length || options.length))];
			this.list.push(o); if (this.list.length > this.n * 2) this.list.shift();
			return o;
		}
	}

	/* ---------- the wardrobe ---------- */
	const SLOTS = ['hat', 'face', 'neck', 'top', 'bottom', 'outer', 'shoes', 'hand', 'back', 'suit'];
	class Outfit {
		constructor(items) { this.items = items; this.on = {}; this.past = []; }
		// what cannot be worn together with this item: the same slot, and slots it says it covers (both ways round)
		clashes(id) { const a = this.items[id]; return Object.values(this.on).filter((o) => { const b = this.items[o]; return o !== id && (b.slot === a.slot || (a.no || []).includes(b.slot) || (b.no || []).includes(a.slot)); }); }
		wear(id) {
			const it = this.items[id]; if (!it) throw Error('Unknown wearable ' + id);
			this.past.push({...this.on}); if (this.past.length > 60) this.past.shift();
			if (this.on[it.slot] === id) { delete this.on[it.slot]; return {on: false, off: [id]}; }
			const off = this.clashes(id); for (const o of off) delete this.on[this.items[o].slot];
			this.on[it.slot] = id; return {on: true, off};
		}
		undo() { if (!this.past.length) return false; this.on = this.past.pop(); return true; }
		base() { if (!Object.keys(this.on).length) return false; this.past.push({...this.on}); this.on = {}; return true; }
		load(on) { this.on = {}; for (const s of SLOTS) { const id = on && on[s]; if (id && this.items[id] && this.items[id].slot === s && !this.clashes(id).length) this.on[s] = id; } }
	}

	/* ---------- combos ---------- */
	const same = (want, got) => want === got.id || (want[0] === '#' && got.worn.includes(want.slice(1)));
	// last: the food before this one; id: the food just finished; worn: ids he is wearing
	const combo = (list, last, id, worn) => list.find((c) => (c.a === id && same(c.b, {id: last, worn})) || (c.b === id && same(c.a, {id: last, worn}))) || null;

	/* ---------- the challenge: he asks for things, a little harder after successes, easier after misses ---------- */
	const ASKS = [
		{id: 'exact', lv: 0}, {id: 'cat', lv: 1, keys: ['fruit', 'veg', 'drink', 'bakery']}, {id: 'texture', lv: 1, keys: ['crunchy']}, {id: 'temp', lv: 2, keys: ['cold', 'warm']}, {id: 'flavor', lv: 2, keys: ['sour', 'choco']}, {id: 'two', lv: 3}
	];
	const Challenge = {
		level: (lv, ok) => Math.max(0, Math.min(3, lv + (ok ? 0.5 : -0.5))),
		choices: (lv) => 3 + Math.min(3, Math.floor(lv)),
		ask(foods, lv, rnd, recent) {
			const kinds = ASKS.filter((a) => a.lv <= lv && a.lv >= lv - 2), a = recent.pick(kinds.map((k) => k.id), rnd), pick = (l) => l[Math.floor(rnd() * l.length)];
			const def = ASKS.find((k) => k.id === a), key = def.keys && pick(def.keys);
			const fits = {exact: null, cat: (f) => f.cat === key, texture: (f) => f.texture === key, temp: (f) => f.temp === key, flavor: (f) => f.flavors.includes(key), two: null}[a];
			const good = fits ? foods.filter(fits) : foods, want = pick(good);
			const need = a === 'two' ? [want.id, pick(foods.filter((f) => f !== want)).id] : [want.id];
			const wrong = foods.filter((f) => !need.includes(f.id) && !(fits && fits(f))), set = need.slice();
			while (set.length < Challenge.choices(lv)) { const w = pick(wrong).id; if (!set.includes(w)) set.push(w); }
			for (let i = set.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [set[i], set[j]] = [set[j], set[i]]; }
			return {kind: a, key, need, set, ok: (id) => (fits ? fits(foods.find((f) => f.id === id)) : need.includes(id))};
		}
	};

	/* ---------- what is remembered on this device ---------- */
	const FRESH = () => ({v: 2, lang: 'ar', music: 0.8, sfx: 0.9, muted: false, calm: false, gfx: 'auto', tint: null, outfit: {}, album: {}, foods: {}, level: 0});
	const num = (v, d) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : d);
	const migrate = (raw) => {
		const s = FRESH(); let o = null;
		try { o = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (e) { return s; }
		if (!o || typeof o !== 'object' || Array.isArray(o)) return s;
		if (!o.v || o.v < 2) o = {...o, music: o.volume, sfx: o.volume, outfit: Array.isArray(o.wear) ? {} : o.outfit, album: Array.isArray(o.album) ? Object.fromEntries(o.album.map((k) => [k, 1])) : o.album}; // version 1 had one volume and lists
		s.lang = o.lang === 'en' ? 'en' : 'ar'; s.music = num(o.music, s.music); s.sfx = num(o.sfx, s.sfx); s.muted = !!o.muted; s.calm = !!o.calm;
		s.gfx = ['auto', 'high', 'mid', 'low'].includes(o.gfx) ? o.gfx : 'auto'; s.tint = /^#[0-9a-f]{6}$/i.test(o.tint) ? o.tint : null; s.level = Math.max(0, Math.min(3, +o.level || 0));
		for (const k of ['outfit', 'album', 'foods']) if (o[k] && typeof o[k] === 'object') for (const [a, b] of Object.entries(o[k])) if (/^[\w-]{1,24}$/.test(a) && (typeof b === 'number' || (typeof b === 'string' && /^[\w-]{1,24}$/.test(b)))) s[k][a] = b;
		return s;
	};
	const api = {Flow, Tummy, Recent, Outfit, SLOTS, combo, Challenge, migrate, FRESH};
	if (typeof module === 'object') module.exports = api; else Object.assign(root.YF = root.YF || {}, api);
})(typeof self === 'object' ? self : this);
