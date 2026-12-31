/* Opens a cooking station. Its files are only fetched the first time somebody cooks there. */
(function () {
	'use strict';
	const YF = window.YF, here = document.currentScript.src.replace(/open\.js.*$/, ''), had = {}, get = (n) => had[n] || (had[n] = new Promise((ok, no) => { const e = document.createElement('script'); e.src = here + n + '.js'; e.onload = ok; e.onerror = () => { had[n] = null; no(Error('Missing ' + n)); }; document.head.append(e); }));
	const NEED = {bread: ['dough', 'desk', 'bread']};
	for (const id in NEED) YF.SHOWS[id] = (s) => { let gone = false; s.mood = 'play'; s.off = () => { gone = true; }; s.down = () => true; (async () => { for (const n of NEED[id]) await get(n); if (!gone) YF.STATIONS[id](new YF.Desk(s)); })().catch((e) => { console.error(e); if (!gone) s.g.stopSurprise(); }); };
	YF.STATIONS = {};
})();
