/* Kitty Chase — the comedy events. Short scenes with actors, started by a mark on the road ({id: 'gag', gag, ...}, see levels.js) or, on a calm
   stretch, by CE.surprise(): one that has not been seen lately. The rules part of a joke (what blocks, opens, pushes) is in the challenge and is
   checked by the solver; the scene here acts it out: something to notice, the joke, a reaction.
     CE.add(id, {calm, start(m, s), step(m, dt, t, pz, v) -> false when it is over, end(m)})   m: the mark's data, m.t: seconds since the start */
(function () {
	'use strict';
	const KC = window.KC, A = KC.Adventure, T = KC.Track, {st, beast, turn, sfx} = A.kit, FX = KC.FX, PL = KC.Player, CE = (KC.Comedy = {defs: {}, live: [], log: []});
	const clamp = KC.clamp, V3 = window.THREE.Vector3, w1 = new V3(), w2 = new V3(), PI = Math.PI, arc = (a, b, k, h) => a + (b - a) * k + Math.sin(PI * k) * h;
	const cat = () => KC.Game.debug.cat, catS = () => KC.Game.debug.catS;
	CE.add = (id, d) => { CE.defs[id] = d; };
	CE.play = (id, m) => { const d = CE.defs[id]; if (!d) return; m = Object.assign({}, m, {t: 0, def: d, id}); CE.log.push(id); CE.live.push(m); if (d.start) d.start(m); };
	const stop = (m) => { if (m.def.end) m.def.end(m); };
	CE.step = (dt, t, pz, v) => { for (const m of CE.live.slice()) { m.t += dt; if (m.def.step(m, dt, t, pz, v) === false) { stop(m); CE.live.splice(CE.live.indexOf(m), 1); } } hat(dt, t); };
	CE.reset = () => { CE.live.forEach(stop); CE.live.length = 0; CE.log.length = 0; H.on = ''; H.kid = null; for (const n in st.beasts) if (st.beasts[n].own) st.beasts[n].root.visible = false; };
	CE.cut = () => { CE.live.forEach(stop); CE.live.length = 0; };   // back to a checkpoint: the scenes end, the story (who has the hat) stays
	// a calm stretch: the scene seen longest ago
	CE.surprise = () => { const ids = Object.keys(CE.defs).filter((k) => CE.defs[k].calm && CE.log.slice(-2).indexOf(k) < 0); if (ids.length) CE.play(ids[(Math.random() * ids.length) | 0], {}); };
	// an actor under the scene's own control; null while its pack is missing
	const actor = (n) => { const b = beast(n); if (!b) return null; b.own = true; b.root.visible = true; return b; };
	const off = (n) => { const b = st.beasts[n]; if (b) { b.root.visible = false; } };
	const say = (id) => KC.bus.emit('gag', {id});

	/* ---------- the straw hat: on his head, in the monkey's paw, or flying between them. It follows a head; nobody's model is touched ---------- */
	const H = (CE.hat = {on: '', k: 1, from: new V3()});
	function head(who, out) {
		const kid = H.kid || PL.kid, root = who === 'kid' ? kid && kid.root : st.beasts.monkey && st.beasts.monkey.root; if (!root) return null;
		let h = root.userData.head; if (!h) { h = root.userData.head = who === 'kid' ? root.getObjectByName('Head') || (kid.anchors && kid.anchors.head) : st.beasts.monkey.p.head; }
		if (!h) return out.copy(root.position).setY(root.position.y + 1.1);
		return h.getWorldPosition(out);
	}
	CE.hatTo = (who) => { const b = st.beasts.hat; if (!b) return; H.from.copy(b.root.position); H.on = who; H.k = b.root.visible ? 0 : 1; };
	function hat(dt, t) {
		const b = H.on && actor('hat'); if (!b) return;
		const up = H.on === 'kid' ? CE.hatUp(H.kid || PL.kid) : 0.62;
		if (!head(H.on, w1)) return;
		w1.y += up; H.k = Math.min(1, H.k + dt * 2);
		b.root.position.lerpVectors(H.from, w1, H.k); b.root.position.y += Math.sin(PI * H.k) * 1.4;
		b.root.rotation.set(0.10 + (1 - H.k) * 6, 0.2, Math.sin(t * 13) * 0.04); b.root.scale.setScalar(H.on !== 'kid' ? 1.15 : (H.kid || PL.kid).height > 1.2 ? 0.92 : 0.82);
		b.root.visible = H.on === 'kid' ? (H.kid || PL.kid).root.visible : !!(st.beasts.monkey && st.beasts.monkey.root.visible) || H.k < 1;
	}
	// outside the level: he won his hat back, so he may wear it everywhere (the wardrobe's 'hat_straw')
	CE.wear = (kid, dt, t) => { const b = st.beasts.hat; if (!kid) { if (H.kid) { H.on = ''; H.kid = null; if (b) b.root.visible = false; } return; } H.kid = kid; H.on = 'kid'; H.k = 1; hat(dt, t); };
	CE.hatUp = (kid) => (kid && kid.height > 1.2 ? 0.31 : 0.13);   // from the head bone to where the brim rests

	/* ---------- the scenes ---------- */
	function monkeyRun(b, x, y, z, t, back, scale) { const k = Math.sin(t * 13); b.root.position.set(x, y + Math.abs(k) * 0.16, z); b.root.rotation.set(0, back ? 0 : PI, k * 0.05); b.root.scale.setScalar(scale || 0.85); turn(b.p.legL, k * 0.9); turn(b.p.legR, -k * 0.9); turn(b.p.armL, back ? -2.5 : -k * 0.8); turn(b.p.armR, back ? -2.5 + k * 0.3 : k * 0.8); turn(b.p.tail, 0, k * 0.4); turn(b.p.head, 0, Math.sin(t * 3) * 0.2); }
	// the start of the story: down from an awning, hat off, away
	CE.add('hatThief', {
		start() { CE.hatTo('kid'); H.k = 1; },
		step(m, dt, t, pz) {
			const s = m.t; if (s < 1.1) return true;
			const b = actor('monkey'); if (!b) return false;
			if (s < 1.7) { const k = (s - 1.1) / 0.6; if (!m.a) { m.a = 1; sfx('monkey'); } monkeyRun(b, arc(5.5, PL.rx + 0.35, k, 0), arc(4, 1.0, k, 1), pz - 2.6 + 2.0 * k, t, false); return true; }
			if (!m.b) { m.b = 1; CE.hatTo('monkey'); sfx('slip'); sfx('monkey'); FX.power(PL.rx, PL.ry + 1.3, pz, 0xffd23a, -PL.v); if (PL.kid) { PL.kid.play('stumble'); PL.anim = 'stumble'; PL.lock = 0.5; } say('hatThief'); }
			const k = clamp((s - 1.7) / 2, 0, 1), out = clamp((s - 6.2) / 0.9, 0, 1);
			monkeyRun(b, PL.rx * (1 - k) + Math.sin(s * 1.6) * 2.2 * k + out * 6, arc(1.0 * (1 - Math.min(1, k * 3)), 5, out, 1.2), pz - 0.6 - k * 9, t, s > 3 && s < 4.6);
			return s < 7.1;
		},
		end() { off('monkey'); }
	});
	// he shows off with the hat, and drops something useful by mistake
	CE.add('monkeyTease', {
		calm: true,
		step(m, dt, t, pz) {
			const b = actor('monkey'), s = m.t, i = clamp(s / 0.8, 0, 1), o = clamp((s - 4.6) / 0.8, 0, 1); if (!b) return false;
			if (!m.a) { m.a = 1; sfx('monkey'); }
			monkeyRun(b, -5 * (1 - i) + Math.sin(s * 2) * 1.6 + o * 6, arc(3.6 * (1 - i), 5, o, 1), pz - 8.5, t, true);
			if (s > 2.4 && !m.b) { m.b = 1; m.x = b.root.position.x; FX.power(m.x, 1.6, pz - 8, 0x58b7e8, -PL.v); PL.give('shield'); say('monkeyTease'); }
			return s < 5.4;
		},
		end() { off('monkey'); }
	});
	// a giant cat asleep on the roofs sneezes: everything light flies, and coins rain on the road
	CE.add('sneeze', {
		calm: true,
		start(m) { const c = cat(), sp = KC.World.roofSpot(PL.s.z - 52); m.ok = sp && !/chase|help|gag/.test(catS().m); if (!m.ok) return; catS().m = 'gag'; if (c.root.parent !== st.scene) st.scene.add(c.root); c.root.position.set(sp.x, sp.y, sp.z); c.root.rotation.set(0, 0.9 * (sp.x > 0 ? -1 : 1) + PI, 0); c.root.visible = true; c.play('sit'); m.z = sp.z; },
		step(m, dt, t, pz, v) {
			if (!m.ok) return false; const c = cat(), d = pz - m.z, k = clamp((v * 3.4 - d) / (v * 1.1), 0, 1);
			c.root.scale.setScalar(4.6 * (1 + (k < 1 ? k * 0.14 : 0))); c.root.scale.y *= 1 + Math.sin(t * 2) * 0.02;
			if (k > 0.05 && !m.a) { m.a = 1; sfx('inhale'); }
			if (k >= 1 && !m.b) { m.b = 1; sfx('sneeze'); KC.Cam.kick(0.12); KC.Game.debug.run.shower(PL.s.z); for (let i = 0; i < 4; i++) FX.confetti(c.root.position.x * 0.5, 3, m.z + i * 4); c.play('happy'); say('sneeze'); }
			return d > -8;
		},
		end(m) { if (m.ok) { cat().root.visible = false; cat().root.scale.setScalar(1); catS().m = 'hidden'; } }
	});
	// a chicken wants to know what the lever does
	CE.add('juicer', {
		start(m) { m.x = m.side * 6; },
		step(m, dt, t, pz, v) {
			const j = actor('juicer'), c = actor('chicken'); if (!j || !c) return false;
			const d = pz - m.at, k = clamp((v * 6.2 - d) / (v * 0.6), 0, 1), jam = st.obs.some((o) => o.kind === 'orangeDrop' && o.going), sh = k >= 1 ? (jam ? 0.12 : 0.03) : 0, f = m.side > 0 ? -0.55 : 0.55;
			j.root.position.set(m.x + Math.sin(t * 41) * sh, 0, m.at + Math.cos(t * 37) * sh); j.root.rotation.set(0, f, Math.sin(t * 29) * sh * 0.4); j.root.scale.setScalar(1 + (jam ? Math.sin(t * 11) * 0.05 : 0)); turn(j.p.lever, k * 1.5);
			w2.set(-1.42, 2.55 - k * 1.1, 0.95 + k * 0.9).applyEuler(j.root.rotation).add(j.root.position);
			const hop = k >= 1 ? Math.abs(Math.sin(t * 9)) * 0.7 : Math.sin(t * 3) > 0.7 ? 0.12 : 0, fl = k > 0 ? Math.sin(t * 32) : 0;
			c.root.position.set(w2.x, w2.y + hop, w2.z); c.root.rotation.set(k < 1 ? Math.max(0, Math.sin(t * 5)) * 0.3 : 0, f + (k >= 1 ? Math.sin(t * 6) * 0.6 : 0), 0); c.root.scale.setScalar(1.1); turn(c.p.wingL, 0, 0, 0.6 * Math.abs(fl) * (k > 0 ? 2 : 0)); turn(c.p.wingR, 0, 0, -0.6 * Math.abs(fl) * (k > 0 ? 2 : 0)); turn(c.p.head, Math.sin(t * 6) * 0.2, Math.sin(t * 1.7) * 0.4);
			if (k >= 1 && !m.a) { m.a = 1; sfx('chicken'); sfx('rumble'); say('juicer'); }
			if (jam && !m.b) { m.b = 1; sfx('deflate'); sfx('chicken'); FX.confetti(m.x * 0.6, 3, m.at); KC.Game.debug.run.shower(PL.s.z); }
			if (k >= 1 && Math.random() < 0.4) { w2.set(0, 1.3, 2.4).applyEuler(j.root.rotation).add(j.root.position); if (jam) FX.smash(w2.x, 2.5, w2.z, 0xffb52e); else FX.sparkle(w2.x, w2.y, w2.z, 0xff9a1f); }
			return d > -6;
		},
		end() { off('juicer'); off('chicken'); }
	});
	CE.add('chef', {
		start(m) { m.x = m.side * 5.1; st.chefX = m.side * 6; },
		step(m, dt, t, pz) {
			const c = actor('chef'), o = actor('oven'); if (!c || !o) return false;
			const k = Math.sin(t * 7);
			o.root.position.set(m.side * 6.7, 0, m.at - 1.6); o.root.rotation.y = -m.side * 0.7; o.root.scale.setScalar(0.95);
			c.root.position.set(m.x, Math.abs(k) * 0.08, m.at); c.root.rotation.set(0, -m.side * 0.45 + k * 0.15, 0); c.root.scale.setScalar(1.15);
			turn(c.p.armL, -1.5 - k * 0.9, 0, 0.3); turn(c.p.armR, -1.5 + k * 0.9, 0, -0.3); turn(c.p.head, 0, Math.sin(t * 1.6) * 0.35, k * 0.05);
			if (!m.a && pz - m.at < 34) { m.a = 1; sfx('monkey'); say('chef'); }
			return pz - m.at > -7;
		},
		end() { off('chef'); off('oven'); }
	});
	// the cat hops on a passing cart; her weight turns it round
	CE.add('catHop', {
		start(m) { m.ok = !/chase|help|gag/.test(catS().m); if (m.ok) { const c = cat(); catS().m = 'gag'; if (c.root.parent !== st.scene) st.scene.add(c.root); c.root.scale.setScalar(1.25); c.root.rotation.set(0, PI, 0); } },
		step(m, dt, t, pz, v) {
			if (!m.ok) return false; const c = cat(), o = m.ob, d = pz - o.z, k = clamp((o.turn * 1.5 - d) / (o.turn * 0.5), 0, 1), x = (o.cols[0].x0 + o.cols[0].x1) / 2;
			c.root.visible = k > 0 && !o.hid;
			c.root.position.set(arc(-o.dir * 7, x, k, 0), arc(5, 0.95, k, 1.5), o.z - 0.3);
			if (k > 0 && !m.a) { m.a = 1; c.play('jump'); sfx('cat'); }
			if (k >= 1 && !m.b) { m.b = 1; c.play('sit'); sfx('creak'); FX.smash(x, 1.2, o.z, 0xff9a1f); say('catHop'); }
			return d > -6;
		},
		end(m) { if (m.ok) { cat().root.visible = false; cat().root.scale.setScalar(1); catS().m = 'hidden'; } }
	});
	// a robot that wants to be like him, and mixes up left and right
	CE.add('copyBot', {
		start(m) { if (!m.on) { CE.live.forEach((q) => { if (q.id === 'copyBot' && q.on) q.out = true; }); m.dead = true; } },
		step(m, dt, t, pz, v) {
			if (m.dead) return false; const b = actor('robot'); if (!b) return false;
			let map = [2, 1, 0], z = -Infinity, ln = PL.s.lane; for (const o of st.obs) if (o.kind === 'look' && o.z > z && o.z < pz + v * 3.2) { z = o.z; map = o.map; if (o.hop) m.kept = o.to; }
			if (z > pz && m.kept !== undefined) ln = m.kept; else { m.kept = undefined; ln = map[ln]; }
			m.o = clamp((m.o || 0) + (m.out ? -dt : dt) * 1.4, 0, 1); m.x = KC.damp(m.x || 0, T.laneX(ln), 9, dt);
			const y = PL.s.ground ? 0 : PL.ry * 0.8, k = Math.sin(t * 15), lost = Math.abs(m.x - T.laneX(ln)) > 0.4;
			b.root.position.set(m.x, y + 0.15 + (1 - m.o) * 7 + Math.abs(k) * 0.08, pz - v * 1.2); b.root.scale.setScalar(0.62); b.root.rotation.set(0, PI + (lost ? t * 14 : Math.sin(t * 2) * 0.3), k * 0.05);
			turn(b.p.armL, k * 1.2); turn(b.p.armR, -k * 1.2); turn(b.p.head, 0, Math.sin(t * 4) * 0.5); turn(b.p.antenna, k * 0.3);
			if (!m.a) { m.a = 1; sfx('robot'); say('copyBot'); }
			return !(m.out && m.o <= 0);
		},
		end() { off('robot'); }
	});
	// the runaway cart. 1: hold on! 2: the cat takes the wheel 3: the monkey throws melons
	CE.add('ride', {
		start(m) { for (const q of CE.live) if (q !== m && q.id === 'ride') q.out = true; if (m.on === 1) { sfx('boost'); FX.confetti(PL.s.x, PL.s.y, PL.s.z - 8); } if (m.on === 2) { const c = cat(); catS().m = 'gag'; if (c.root.parent !== st.scene) st.scene.add(c.root); c.root.scale.setScalar(1.3); c.play('jump'); sfx('cat'); } say('ride' + m.on); },
		step(m, dt, t, pz, v) {
			if (m.out) return false;
			if (m.on === 2) {
				const c = cat(), k = clamp(m.t / 0.7, 0, 1); let pull = 0; for (const o of st.obs) if (o.kind === 'push' && o.z < pz && o.z > pz - v * 1.5) pull = o.dir;
				if (k >= 1 && !m.a) { m.a = 1; c.play('sit'); }
				c.root.visible = true; c.root.position.set(arc(5, PL.rx - 0.42, k, 0), arc(3, PL.ry + 0.98, k, 1), pz - 0.95); c.root.rotation.set(0, PI - pull * 0.9, -pull * 0.35);
			}
			if (m.on === 3) {
				const b = actor('monkey'); if (!b) return false; m.g = KC.damp(m.g === undefined ? 24 : m.g, 13, 0.35, dt); m.x = KC.damp(m.x || 0, T.laneX(1 + Math.round(Math.sin(t * 0.9))) * 0.9, 4, dt);
				monkeyRun(b, m.x, 0.1, pz - m.g, t, true, 1.15); if (!m.a) { m.a = 1; sfx('monkey'); }
			}
			return true;
		},
		end(m) { if (m.on === 2) { cat().root.visible = false; cat().root.scale.setScalar(1); catS().m = 'hidden'; } if (m.on === 3) off('monkey'); }
	});
	// the end: the monkey gives the hat back, a little ashamed
	CE.add('hatBack', {
		start(m) { m.p = Object.assign({}, KC.Game.debug.over); sfx('monkey'); },
		step(m, dt, t) {
			const b = actor('monkey'), k = clamp((m.t - 0.5) / 0.7, 0, 1), q = Math.sin(t * 4); if (!b) return false;
			b.root.visible = m.t > 0.5; b.root.scale.setScalar(0.85); b.root.position.set(m.p.x - arc(5, 1.15, k, 0), m.p.y + Math.sin(PI * k) * 1.2, m.p.z - 0.1); b.root.rotation.set(0, 0.45, 0);
			turn(b.p.armL, m.t < 1.9 ? -2 : -0.4 + q * 0.2); turn(b.p.armR, m.t < 1.9 ? -2 : -0.4 - q * 0.2); turn(b.p.head, m.t > 1.9 ? 0.25 : 0, 0.3, q * 0.08); turn(b.p.legL, 0); turn(b.p.legR, 0); turn(b.p.tail, 0, q * 0.4);
			if (m.t > 1.7 && !m.a) { m.a = 1; CE.hatTo('kid'); sfx('reward'); }
			return true;
		},
		end() { off('monkey'); }
	});
})();
