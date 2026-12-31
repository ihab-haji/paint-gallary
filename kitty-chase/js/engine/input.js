/* Kitty Chase — input: swipes (pointer events) and keys become 'L' | 'R' | 'J' | 'S' | 'pause', a touch that did not move 'tap' (with its place).
   A swipe fires as soon as the finger has travelled far enough, not on release, and can be chained without lifting. */
(function () {
	'use strict';
	var KC = window.KC, I = KC.Input = {}, el = null, cb = null, id = -1, sx = 0, sy = 0, moved = false;
	var KEYS = {ArrowLeft: 'L', KeyA: 'L', ArrowRight: 'R', KeyD: 'R', ArrowUp: 'J', KeyW: 'J', Space: 'J', ArrowDown: 'S', KeyS: 'S', Escape: 'esc', KeyP: 'pause'};
	function thr() { return Math.max(20, Math.min(window.innerWidth, window.innerHeight) * 0.045); }
	// swipes count anywhere on the screen (the HUD lies over the canvas), except when they start on a button
	function down(e) {
		if (id !== -1 || (e.target && e.target.closest && e.target.closest('button, a, input, select, textarea, [role="button"], [data-kc-noswipe]'))) return;
		id = e.pointerId; sx = e.clientX; sy = e.clientY; moved = false;
	}
	function move(e) {
		if (e.pointerId !== id) return;
		var dx = e.clientX - sx, dy = e.clientY - sy, t = thr();
		if (Math.abs(dx) < t && Math.abs(dy) < t) return;
		moved = true;
		cb(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'L' : 'R') : (dy < 0 ? 'J' : 'S'));
		sx = e.clientX; sy = e.clientY;
		if (e.cancelable) e.preventDefault();
	}
	function up(e) { if (e.pointerId !== id) return; id = -1; if (!moved && e.type === 'pointerup') cb('tap', e.clientX, e.clientY); }
	function key(e) {
		var a = KEYS[e.code];
		if (!a || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
		var tg = e.target && e.target.tagName;
		if (tg === 'INPUT' || tg === 'TEXTAREA' || tg === 'SELECT') return;
		if (cb(a) && a !== 'pause' && a !== 'esc') e.preventDefault();
	}
	// fn(action) returns true when the game used it (then the key's default is prevented, e.g. page scroll on Space)
	I.attach = function (host, fn) {
		I.detach(); el = host; cb = fn;
		el.style.touchAction = 'none';
		window.addEventListener('pointerdown', down); window.addEventListener('pointermove', move, {passive: false});
		window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
		window.addEventListener('keydown', key);
	};
	I.detach = function () {
		if (!el) return;
		window.removeEventListener('pointerdown', down); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
		window.removeEventListener('keydown', key);
		el = null; cb = null; id = -1;
	};
})();
