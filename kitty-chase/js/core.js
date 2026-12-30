/* Kitty Chase — core: the KC namespace, event bus and tiny maths helpers. Loaded first (also loads in node for the track tests). */
(function (root) {
	'use strict';
	var KC = root.KC = root.KC || {};
	var map = {};

	KC.bus = {
		on: function (name, fn) { (map[name] = map[name] || []).push(fn); return fn; },
		off: function (name, fn) { var a = map[name], i = a ? a.indexOf(fn) : -1; if (i >= 0) a.splice(i, 1); },
		emit: function (name, data) {
			var a = map[name], i;
			if (!a || !a.length) return;
			a = a.length === 1 ? a : a.slice();
			for (i = 0; i < a.length; i++) {
				try { a[i](data); } catch (e) { if (root.console) root.console.error('[KC.bus] ' + name, e); }
			}
		}
	};
	KC.TAU = Math.PI * 2;
	KC.clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
	KC.lerp = function (a, b, t) { return a + (b - a) * t; };
	// frame-rate independent smoothing: the same curve at 30, 60 or 120 fps
	KC.damp = function (a, b, lambda, dt) { return a + (b - a) * (1 - Math.exp(-lambda * dt)); };
	KC.smooth = function (t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
	// seeded generator (mulberry32): rng() -> [0, 1)
	KC.rand = function (seed) {
		var a = (seed === undefined ? 1 : seed) >>> 0 || 1;
		return function () {
			a = (a + 0x6D2B79F5) | 0;
			var t = Math.imul(a ^ (a >>> 15), 1 | a);
			t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
			return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
		};
	};
})(typeof window !== 'undefined' ? window : globalThis);
