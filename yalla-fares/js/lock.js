/* His model on the website. family.bin is locked with AES-256-GCM; the key is made of the long secret in the family link (#family=...) and the password.
   Neither is in this repository: without the family link nobody can open the file, not even with the password. A device needs both once and remembers them. */
(function () {
	'use strict';
	const YF = window.YF = window.YF || {}, KEY = 'yf-family', BIN = new URL('../family.bin', document.currentScript.src).href;
	let me = {}, file = null;
	try { me = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* nothing kept, or no storage */ }
	const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(me)); } catch (e) { /* he asks again next time */ } };
	YF.Lock = {
		get has() { return !!me.s; }, // the family link was opened here
		get ready() { return !!(me.s && me.p); }, // and the password was right
		take(text) { const m = /(?:^|family=)([\w-]{43})$/.exec(String(text).trim()); if (!m) return false; if (m[1] !== me.s) { me = {s: m[1]}; keep(); } return true; },
		// gives {glb: ArrayBuffer, face: Blob}; fails with 'wrong' (link or password) or 'net'
		async open(pass) {
			const p = pass === undefined ? me.p : String(pass);
			if (!file) { try { const r = await fetch(BIN); if (!r.ok) throw Error(r.status); file = await r.arrayBuffer(); } catch (e) { throw Error('net'); } }
			let d;
			try {
				const key = await crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', new TextEncoder().encode(me.s + ':' + p)), 'AES-GCM', false, ['decrypt']);
				d = await crypto.subtle.decrypt({name: 'AES-GCM', iv: new Uint8Array(file, 0, 12)}, key, new Uint8Array(file, 12));
			} catch (e) { throw Error('wrong'); }
			file = null; if (me.p !== p) { me.p = p; keep(); }
			const n = new DataView(d).getUint32(0, true);
			return {face: new Blob([new Uint8Array(d, 4, n)], {type: 'image/jpeg'}), glb: d.slice(4 + n)};
		}
	};
	if (/family=/.test(location.hash) && YF.Lock.take(location.hash)) history.replaceState(null, '', location.pathname + location.search); // the secret does not stay in the address bar
})();
