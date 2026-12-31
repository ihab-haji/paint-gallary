/* Starts everything, and says plainly what is missing if it cannot. */
(function () {
	'use strict';
	const YF = window.YF, $ = (id) => document.getElementById(id), fail = (k, note) => { const s = $('start'); s.classList.add('bad'); $('loading').textContent = YF.word(k); if (note) { const p = document.createElement('p'); p.textContent = YF.word(note); $('loading').after(p); } };
	const raw = (() => { try { return localStorage.getItem('yalla-fares'); } catch (e) { return null; } })(); YF.lang = YF.migrate(raw).lang; document.documentElement.lang = YF.lang; document.documentElement.dir = YF.lang === 'en' ? 'ltr' : 'rtl'; for (const e of document.querySelectorAll('[data-w]')) e.textContent = YF.word(e.dataset.w);
	if (!YF.GLB) { fail('missing', 'missingNote'); return; }
	const ui = new YF.UI(), game = new YF.Game($('stage'), ui); YF.game = game;
	game.load().then(() => {
		ui.bind(game); $('start').classList.add('ready'); const go = $('go'); go.hidden = false; $('loading').hidden = true; go.focus({preventScroll: true});
		go.addEventListener('click', () => { YF.Audio.unlock(); YF.Audio.mood('play'); $('start').remove(); game.perform('Wave'); });
	}).catch((e) => { console.error(e); fail(/webgl/i.test(String(e)) ? 'noGL' : 'missing', /webgl/i.test(String(e)) ? null : 'missingNote'); });
})();
