/* His model on the website. family.bin is locked with AES-256-GCM and opens with the password alone, once per device.
   shortcut: the file is public, so it is only as safe as the password; a longer password needs just a new family.bin (tools/lock-avatar.cjs). */
(function () {
	'use strict';
	const YF = window.YF = window.YF || {}, KEY = 'yf-family', BIN = new URL('../family.bin', document.currentScript.src).href;
	let me = {}, file = null;
	try { me = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* nothing kept, or no storage */ }
	const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(me)); } catch (e) { /* he asks again next time */ } };
	YF.Lock = {
		get ready() { return !!me.p; }, // the password was right here before
		// gives {glb: ArrayBuffer, face: Blob}; fails with 'wrong' or 'net'
		async open(pass) {
			const p = pass === undefined ? me.p : String(pass);
			if (!file) { try { const r = await fetch(BIN); if (!r.ok) throw Error(r.status); file = await r.arrayBuffer(); } catch (e) { throw Error('net'); } }
			let d;
			try {
				const key = await crypto.subtle.deriveKey({name: 'PBKDF2', hash: 'SHA-256', salt: new Uint8Array(file, 0, 12), iterations: 600000}, await crypto.subtle.importKey('raw', new TextEncoder().encode(p), 'PBKDF2', false, ['deriveKey']), {name: 'AES-GCM', length: 256}, false, ['decrypt']);
				d = await crypto.subtle.decrypt({name: 'AES-GCM', iv: new Uint8Array(file, 0, 12)}, key, new Uint8Array(file, 12));
			} catch (e) { throw Error('wrong'); }
			file = null; if (me.p !== p) { me.p = p; keep(); }
			const n = new DataView(d).getUint32(0, true);
			return {face: new Blob([new Uint8Array(d, 4, n)], {type: 'image/jpeg'}), glb: d.slice(4 + n)};
		}
	};
})();
