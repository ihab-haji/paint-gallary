/* Starts everything, and says plainly what is missing if it cannot. */
(function () {
	'use strict';
	const YF = window.YF, $ = (id) => document.getElementById(id), fail = (k, note) => { const s = $('start'); s.classList.add('bad'); $('loading').textContent = YF.word(k); if (note) { const p = document.createElement('p'); p.textContent = YF.word(note); $('loading').after(p); } };
	const raw = (() => { try { return localStorage.getItem('yalla-fares'); } catch (e) { return null; } })(); YF.lang = YF.migrate(raw).lang; document.documentElement.lang = YF.lang; document.documentElement.dir = YF.lang === 'en' ? 'ltr' : 'rtl'; for (const e of document.querySelectorAll('[data-w]')) e.textContent = YF.word(e.dataset.w);
	// on the website: the family link once, the password once, then this device remembers
	const unlock = async () => {
		const L = YF.Lock, wait = $('loading'), open = async (p) => { YF.RAW = (await L.open(p)).glb; };
		if (L.ready) { try { await open(); return; } catch (e) { if (e.message !== 'wrong') { fail('lockNet'); throw e; } } }
		await new Promise((done) => {
			const f = document.createElement('form'); f.id = 'lock'; f.innerHTML = '<label for="key"></label><input id="key" autocomplete="off" autocapitalize="off" spellcheck="false" dir="ltr" required aria-describedby="keyBad"><p id="keyBad" role="alert"></p><button type="submit"></button>';
			const [label, box, bad, go] = f.children, ask = () => { label.textContent = YF.word(L.has ? 'lockPass' : 'lockLink'); box.type = L.has ? 'password' : 'text'; box.inputMode = L.has ? 'numeric' : 'text'; box.value = ''; go.textContent = YF.word('lockOpen'); box.focus(); };
			f.addEventListener('submit', async (e) => {
				e.preventDefault(); bad.textContent = '';
				if (!L.has) { if (!L.take(box.value)) bad.textContent = YF.word('lockBadLink'); else ask(); return; }
				go.disabled = true; go.textContent = YF.word('lockWait');
				try { await open(box.value.trim()); f.remove(); wait.hidden = false; done(); } catch (x) { ask(); bad.textContent = YF.word(x.message === 'net' ? 'lockNet' : 'lockWrong'); }
				go.disabled = false;
			});
			wait.hidden = true; wait.after(f); ask();
		});
	};
	const begin = () => {
		const ui = new YF.UI(), game = new YF.Game($('stage'), ui); YF.game = game;
		game.load().then(() => {
			ui.bind(game); $('start').classList.add('ready'); const go = $('go'); go.hidden = false; $('loading').hidden = true; go.focus({preventScroll: true});
			go.addEventListener('click', () => { YF.Audio.unlock(); YF.Audio.mood('play'); $('start').remove(); game.perform('Wave'); });
		}).catch((e) => { console.error(e); fail(/webgl/i.test(String(e)) ? 'noGL' : 'missing', /webgl/i.test(String(e)) ? null : 'missingNote'); });
	};
	if (YF.GLB) begin(); else if (!window.isSecureContext || location.protocol === 'file:') fail('missing', 'missingNote'); else unlock().then(begin, () => {});
})();
