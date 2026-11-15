/* Water Blaster Arena: controls (InputManager). Up to 4 children touch the same screen at once.
   Every finger (pointer) is owned by exactly one control from touch-down to lift, so hands never fight:
     - the joystick: a finger that lands near a player's joystick steers that splasher (the knob follows)
     - the water button: hold it to spray (a finger that lands on it sprays until it lifts); one tap is a full squirt
     - follow my finger: a finger that lands on or near a splasher drags it; it runs to the finger and eases to a stop
     - tap your splasher (the one holding the blaster): a squirt, aimed by itself at whoever is closest
   Fingers are traced onto the 3D floor (stage.ground), so every hit test is in ground units, exact under the
   camera's perspective. The joystick knob and the button are real 3D parts of each player's deck: the knob tilts
   and slides, the button sinks while it is held.
   Keyboard for testing on a computer: P1 WASD + Space/E · P2 arrows + Enter · P3 IJKL + O · P4 TFGH + Y.
     const input = new WB.Input(scene, layout, humans)
     input.dir(slot) -> {x, y, mag}   input.held(slot) -> spraying?   input.takePress(slot) -> true once per press */
(function () {
	'use strict';
	const WB = (window.WB = window.WB || {});
	const JOY_GRAB = 150;
	const JOY_MAX = 70;
	const DEAD = 0.14;
	const FULL = 0.6;
	const BTN_GRAB = 100; // the water button is big and forgiving
	const FINGER_GRAB = 150; // a finger this close to a splasher takes it
	const FINGER_FAR = 420; // ...or, on open floor, the closest splasher this near runs to the finger
	const TAP_MS = 280; // shorter than this, and barely moved: that was a tap on the blaster
	const SQUIRT = {tap: 950, button: 600}; // how long one tap sprays (ms)
	const KEYS = [
		{up: 'KeyW', left: 'KeyA', down: 'KeyS', right: 'KeyD', act: 'KeyE', act2: 'Space'},
		{up: 'ArrowUp', left: 'ArrowLeft', down: 'ArrowDown', right: 'ArrowRight', act: 'Enter', act2: 'ShiftRight'},
		{up: 'KeyI', left: 'KeyJ', down: 'KeyK', right: 'KeyL', act: 'KeyO', act2: 'KeyU'},
		{up: 'KeyT', left: 'KeyF', down: 'KeyG', right: 'KeyH', act: 'KeyY', act2: 'KeyR'}
	];
	const now = () => performance.now();

	class Input {
		constructor(scene, L, slots) {
			this.scene = scene;
			this.L = L;
			this.stage = scene.stage;
			this.pads = slots.map(({slot, fighter}) => ({
				slot, fighter, corner: L.corners[slot], deck: scene.arena.decks[slot],
				joyPointer: null, btnPointer: null, dragPointer: null, target: null, burst: 0, knobX: 0, knobY: 0, presses: 0, keys: null, sink: 0
			}));
			this.owner = new Map(); // pointer id -> {pad, kind}
			this.enabled = true;
			this.down = new Set();
			this.stage.pointer = {down: (p) => this.onDown(p), move: (p) => this.onMove(p), up: (p) => this.onUp(p)};
			this.onKey = (e) => this.key(e);
			addEventListener('keydown', this.onKey);
			addEventListener('keyup', this.onKey);
			this.pads.forEach((p, i) => (p.keys = KEYS[p.slot] || KEYS[i]));
		}

		// a finger, in ground units
		at(p) {
			const g = this.stage.ground(p.x, p.y, 0.1);
			if (!g) return null;

			return {x: WB.gx(g.x), y: WB.gz(g.z)};
		}

		key(e) {
			if (e.repeat && e.type === 'keydown') {
				if (this.isGameKey(e.code)) e.preventDefault();

				return;
			}
			if (e.type === 'keydown') {
				this.down.add(e.code);
				this.pads.forEach((p) => {
					if (this.enabled && (e.code === p.keys.act || e.code === p.keys.act2)) p.presses++;
				});
				if (this.isGameKey(e.code)) e.preventDefault();
			} else {
				this.down.delete(e.code);
			}
		}

		isGameKey(code) {
			return this.pads.some((p) => Object.values(p.keys).includes(code)) && !(document.activeElement && document.activeElement.tagName === 'BUTTON' && (code === 'Space' || code === 'Enter') && !document.body.classList.contains('playing') && !document.body.classList.contains('ready'));
		}

		onDown(ptr) {
			if (!this.enabled || this.owner.has(ptr.id)) return;
			const w = this.at(ptr);
			if (!w) return;
			const {x, y} = w;
			// 1) a water button?
			for (const p of this.pads) {
				if (p.btnPointer === null && Math.hypot(x - p.corner.button.x, y - p.corner.button.y) < BTN_GRAB) {
					this.owner.set(ptr.id, {pad: p, kind: 'btn'});
					p.btnPointer = ptr.id;
					p.presses++;
					p.burst = Math.max(p.burst, now() + SQUIRT.button); // even the quickest tap is a real squirt

					return;
				}
			}
			// 2) a joystick? (closest free one)
			let best = null;
			let bestD = JOY_GRAB;
			for (const p of this.pads) {
				const d = Math.hypot(x - p.corner.joy.x, y - p.corner.joy.y);
				if (d < bestD && p.joyPointer === null) {
					best = p;
					bestD = d;
				}
			}
			if (best) {
				best.joyPointer = ptr.id;
				this.owner.set(ptr.id, {pad: best, kind: 'joy'});
				this.setKnob(best, x, y);

				return;
			}
			// 3) follow my finger: the splasher under the finger, or the closest one on open floor
			let who = null;
			let whoD = FINGER_FAR;
			for (const p of this.pads) {
				const f = p.fighter;
				if (f.out || p.dragPointer !== null) continue;
				const d = Math.hypot(x - f.x, y - f.y);
				if (d < whoD) {
					who = p;
					whoD = d;
				}
			}
			if (who) {
				who.dragPointer = ptr.id;
				who.target = {x, y};
				this.owner.set(ptr.id, {pad: who, kind: 'drag', x0: x, y0: y, t0: now(), onGun: whoD < FINGER_GRAB, moved: 0});
			}
		}

		onMove(ptr) {
			const own = this.owner.get(ptr.id);
			if (!own) return;
			const w = this.at(ptr);
			if (!w) return;
			if (own.kind === 'joy') {
				this.setKnob(own.pad, w.x, w.y);
			} else if (own.kind === 'drag') {
				own.pad.target = w;
				own.moved = Math.max(own.moved, Math.hypot(w.x - own.x0, w.y - own.y0));
			}
		}

		onUp(ptr) {
			const own = this.owner.get(ptr.id);
			if (!own) return;
			this.owner.delete(ptr.id);
			// a quick tap on your own splasher: squirt!
			if (own.kind === 'drag' && own.onGun && own.moved < 30 && now() - own.t0 < TAP_MS) {
				own.pad.burst = Math.max(own.pad.burst, now() + SQUIRT.tap);
				own.pad.presses++;
			}
			this.release(own);
		}

		release({pad, kind}) {
			if (kind === 'drag') {
				pad.dragPointer = null;
				pad.target = null;
			} else if (kind === 'joy') {
				pad.joyPointer = null;
				pad.knobX = 0;
				pad.knobY = 0;
			} else {
				pad.btnPointer = null;
			}
		}

		releaseAll() {
			this.owner.forEach((own) => this.release(own));
			this.owner.clear();
			this.down.clear();
		}

		setKnob(p, x, y) {
			let dx = x - p.corner.joy.x;
			let dy = y - p.corner.joy.y;
			const d = Math.hypot(dx, dy);
			if (d > JOY_MAX) {
				dx = (dx / d) * JOY_MAX;
				dy = (dy / d) * JOY_MAX;
			}
			p.knobX = dx;
			p.knobY = dy;
		}

		// every frame: the knob and the button follow the fingers (with a little spring)
		update(dt) {
			const k = 1 - Math.exp(-dt * 22);
			this.pads.forEach((p) => {
				const D = p.deck;
				if (!D) return;
				const kx = D.knob.position.x + (p.knobX / 100 - D.knob.position.x) * k;
				const kz = D.knob.position.z + (p.knobY / 100 - D.knob.position.z) * k;
				D.knob.position.x = kx;
				D.knob.position.z = kz;
				D.knob.rotation.set(kz * 0.5, 0, -kx * 0.5);
				const pressed = p.btnPointer !== null || now() < p.burst - SQUIRT.button + 140 || this.down.has(p.keys.act) || this.down.has(p.keys.act2);
				p.sink += ((pressed ? 1 : 0) - p.sink) * (1 - Math.exp(-dt * 30));
				D.cap.position.y = 0.1 - p.sink * 0.1;
				D.cap.scale.set(1 + p.sink * 0.04, 1, 1 + p.sink * 0.04);
				// where a finger is leading the splasher
				const f = p.fighter;
				const show = !!p.target && !f.out && Math.hypot(p.target.x - f.x, p.target.y + 36 - f.y) > 30;
				D.mark.visible = show;
				if (show) D.mark.position.set(WB.wx(p.target.x), 0.03, WB.wz(p.target.y + 36));
			});
		}

		dir(slot) {
			const p = this.pads.find((q) => q.slot === slot);
			const out = {x: 0, y: 0, mag: 0};
			if (!p || !this.enabled) return out;
			const K = p.keys;
			const kx = (this.down.has(K.right) ? 1 : 0) - (this.down.has(K.left) ? 1 : 0);
			const ky = (this.down.has(K.down) ? 1 : 0) - (this.down.has(K.up) ? 1 : 0);
			if (kx || ky) {
				const n = Math.hypot(kx, ky);

				return {x: kx / n, y: ky / n, mag: 1};
			}
			if (p.joyPointer !== null) {
				const m = Math.hypot(p.knobX, p.knobY) / JOY_MAX;
				if (m < DEAD) return out;
				const n = Math.hypot(p.knobX, p.knobY);

				// full speed from just past half-way: small hands rarely push to the rim
				return {x: p.knobX / n, y: p.knobY / n, mag: Math.min(1, 0.35 + (0.65 * (m - DEAD)) / (FULL - DEAD))};
			}
			if (p.target) {
				// run to a spot just under the finger (so the finger does not hide the splasher), easing in to land softly
				const f = p.fighter;
				const dx = p.target.x - f.x;
				const dy = p.target.y + 36 - f.y;
				const d = Math.hypot(dx, dy);
				if (d < 12) return out;

				return {x: dx / d, y: dy / d, mag: Math.min(1, 0.18 + d / 110)};
			}

			return out;
		}

		held(slot) {
			const p = this.pads.find((q) => q.slot === slot);
			if (!p || !this.enabled) return false;

			return p.btnPointer !== null || now() < p.burst || this.down.has(p.keys.act) || this.down.has(p.keys.act2);
		}

		takePress(slot) {
			const p = this.pads.find((q) => q.slot === slot);
			if (!p || !p.presses) return false;
			p.presses = 0;

			return true;
		}

		destroy() {
			if (this.stage.pointer && this.stage.pointer.down) this.stage.pointer = null;
			removeEventListener('keydown', this.onKey);
			removeEventListener('keyup', this.onKey);
			this.owner.clear();
		}
	}

	WB.Input = Input;
})();
