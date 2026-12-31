/* Opens a cooking station. Its files are only fetched the first time somebody cooks there. */
(function () {
	'use strict';
	const YF = window.YF, here = document.currentScript.src.replace(/open\.js.*$/, ''), had = {}, get = (n) => had[n] || (had[n] = new Promise((ok, no) => { const e = document.createElement('script'); e.src = here + n + '.js'; e.onload = ok; e.onerror = () => { had[n] = null; no(Error('Missing ' + n)); }; document.head.append(e); }));
	const NEED = {bread: ['dough', 'desk', 'book', 'gags', 'tops', 'kinds', 'bread'], pizza: ['dough', 'desk', 'book', 'gags', 'tops', 'slices', 'prep', 'bread'], cocktail: ['desk', 'book', 'gags', 'blend'], icecream: ['dough', 'desk', 'book', 'gags', 'scoop']};
	for (const id in NEED) YF.SHOWS[id] = (s) => { let gone = false; s.mood = 'play'; s.off = () => { gone = true; }; s.down = () => true; (async () => { for (const n of NEED[id]) await get(n); if (!gone) { const D = new YF.Desk(s); YF.STATIONS[id](D); YF.book.begin(D); if (YF.chef) YF.chef.begin(D); YF.gags.begin(D); } })().catch((e) => { console.error(e); if (!gone) s.g.stopSurprise(); }); };
	YF.STATIONS = {}; YF.STATIONS_ALL = Object.keys(NEED); YF.RECIPES = 'yalla-fares-recipes';
	YF.hasRecipes = () => { try { return (localStorage.getItem(YF.RECIPES) || '').length > 2; } catch (e) { return false; } }; YF.openChef = async (g) => { for (const n of [...new Set(Object.values(NEED).flat()), 'chef']) await get(n); YF.chef.wall(g); }; YF.openBook = async (g) => { await get('desk'); await get('book'); YF.book.open(g); };
})();
