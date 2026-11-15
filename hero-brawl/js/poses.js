/* Hero Brawl: the fighters' body language, as poses the rig eases toward.
   A pose is {joint: [x, y, z] radians, lift, shift, tilt, bodyY}. Joints: hips spine chest neck head,
   shL elL haL / shR elR haR (L = the fighter's own left: the far side from the camera), thL knL ftL / thR knR ftR.
   Model space: +z forward, so shoulder x < 0 swings an arm forward, knee x > 0 bends a shin back.
     HB.Poses.kid[name](s)   HB.Poses.giant[name](s)   s = {t (seconds alive), u (0..1 through a move), w (walk phase), dim}
   Every move has a wind-up, a snap and a settle: "e" below is the extension curve of a strike. */
(function () {
	'use strict';
	const HB = (window.HB = window.HB || {});
	const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
	const ease = (x) => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
	// 0 -> 1 fast over [0, peak], hold to hold, then back to 0
	const strike = (u, peak = 0.32, hold = 0.5) => (u < peak ? ease(u / peak) : u < hold ? 1 : 1 - ease((u - hold) / (1 - hold)));
	const flatFeet = (p) => {
		['L', 'R'].forEach((n) => {
			const th = p[`th${n}`] || [0, 0, 0];
			const kn = p[`kn${n}`] || [0, 0, 0];
			if (!p[`ft${n}`]) p[`ft${n}`] = [-(th[0] + kn[0]) * 0.9, 0, -th[2]];
		});

		return p;
	};

	/* ---------- the boys ---------- */
	const kidStance = (t) => {
		const b = Math.sin(t * 6.5);

		return {
			lift: -0.035 + b * 0.012,
			hips: [0, -0.28, 0],
			spine: [0.1, 0, 0],
			chest: [0.06, -0.05, 0],
			neck: [0, 0.12, 0],
			head: [-0.12, 0.12, 0],
			shL: [-1.05, 0, 0.3],
			elL: [-1.75, 0, 0],
			haL: [0.2, 0, 0],
			shR: [-0.75, 0, -0.32],
			elR: [-2.05, 0, 0],
			haR: [0.2, 0, 0],
			thL: [-0.38, 0, 0.08],
			knL: [0.45, 0, 0],
			thR: [0.28, 0, -0.1],
			knR: [0.38, 0, 0],
			ftR: [-0.55, 0, 0.1]
		};
	};

	const kid = {
		idle: (s) => flatFeet(kidStance(s.t)),
		// calm and happy, for menus
		relax: (s) => flatFeet({
			lift: Math.sin(s.t * 2.2) * 0.006,
			hips: [0, 0, 0], spine: [0.02, 0, 0], head: [-0.05 + Math.sin(s.t * 0.9) * 0.05, Math.sin(s.t * 0.6) * 0.15, 0],
			shL: [0.05, 0, 0.12], elL: [-0.25, 0, 0], shR: [0.05, 0, -0.12], elR: [-0.25, 0, 0],
			thL: [0, 0, 0.04], thR: [0, 0, -0.04]
		}),
		// the thumbs-up from the photo
		thumbs: (s) => flatFeet({
			lift: Math.sin(s.t * 2.2) * 0.006,
			spine: [0, 0, 0], head: [-0.05, 0, 0.08],
			shL: [0.05, 0, 0.12], elL: [-0.3, 0, 0],
			shR: [-0.55, 0, -0.35], elR: [-1.9, 0, 0.25], haR: [0, -1.4, 0],
			thL: [0, 0, 0.04], thR: [0, 0, -0.04]
		}),
		walk: (s) => {
			const p = kidStance(s.t);
			const w = s.w;
			const back = s.back ? -1 : 1;
			p.thL = [-0.38 + Math.sin(w) * 0.42 * back, 0, 0.08];
			p.knL = [0.45 + Math.max(0, -Math.sin(w)) * 0.7, 0, 0];
			p.thR = [0.28 - Math.sin(w) * 0.42 * back, 0, -0.1];
			p.knR = [0.38 + Math.max(0, Math.sin(w)) * 0.7, 0, 0];
			p.ftL = [-(p.thL[0] + p.knL[0]) * 0.8, 0, 0];
			p.ftR = [-(p.thR[0] + p.knR[0]) * 0.8, 0, 0];
			p.lift = -0.03 + Math.abs(Math.cos(w)) * 0.025;
			if (s.back) {
				// walking backwards = guarding: arms tight, leaning away
				p.spine = [-0.05, 0, 0];
				p.shL = [-1.35, 0, -0.25];
				p.elL = [-1.5, 0, 0];
				p.shR = [-1.35, 0, 0.25];
				p.elR = [-1.5, 0, 0];
			}

			return p;
		},
		block: (s) => flatFeet({
			lift: -0.06, hips: [0, -0.2, 0], spine: [-0.12, 0, 0], head: [0.1, 0.1, 0],
			shL: [-1.45, 0, -0.3], elL: [-1.45, 0, 0], shR: [-1.45, 0, 0.3], elR: [-1.45, 0, 0],
			thL: [-0.3, 0, 0.1], knL: [0.6, 0, 0], thR: [0.45, 0, -0.1], knR: [0.5, 0, 0]
		}),
		jab: (s) => {
			const p = kidStance(s.t);
			const e = strike(s.u, 0.3, 0.5);
			p.shL = [-1.05 - 0.5 * e, 0, 0.3 - 0.28 * e];
			p.elL = [-1.75 * (1 - e) - 0.05, 0, 0];
			p.chest = [0.06, -0.05 - 0.4 * e, 0];
			p.hips = [0, -0.28 - 0.1 * e, 0];
			p.shift = 0.04 * e;

			return flatFeet(p);
		},
		cross: (s) => {
			const p = kidStance(s.t);
			const e = strike(s.u, 0.3, 0.52);
			p.shR = [-0.75 - 0.85 * e, 0, -0.32 + 0.3 * e];
			p.elR = [-2.05 * (1 - e) - 0.05, 0, 0];
			p.chest = [0.1, -0.05 + 0.65 * e, 0];
			p.hips = [0, -0.28 + 0.45 * e, 0];
			p.thR = [0.28 + 0.1 * e, 0, -0.1];
			p.shL = [-1.2, 0, 0.1];
			p.lift = -0.05 * e - 0.03;
			p.shift = 0.06 * e;

			return flatFeet(p);
		},
		upper: (s) => {
			const p = kidStance(s.t);
			const u = s.u;
			const dip = u < 0.25 ? ease(u / 0.25) : 0;
			const e = strike(u, 0.45, 0.62) * (u > 0.2 ? 1 : 0);
			p.lift = -0.09 * dip + 0.1 * e - 0.03;
			p.shR = [-0.4 - 2.3 * e, 0, -0.3 + 0.2 * e];
			p.elR = [-1.6 + 1.1 * e, 0, 0];
			p.chest = [0.25 * dip - 0.25 * e, 0.45 * e, 0];
			p.spine = [0.2 * dip - 0.1 * e, 0, 0];
			p.head = [-0.3 * e, 0.12, 0];
			p.thL = [-0.5 * e - 0.38 * (1 - e), 0, 0.08];
			p.knL = [0.7 * dip + 0.2, 0, 0];

			return flatFeet(p);
		},
		kick: (s) => {
			const p = kidStance(s.t);
			const u = s.u;
			const ch = u < 0.28 ? ease(u / 0.28) : u < 0.62 ? 1 : 1 - ease((u - 0.62) / 0.38);
			const ex = u < 0.25 ? 0 : u < 0.42 ? ease((u - 0.25) / 0.17) : u < 0.6 ? 1 : 1 - ease((u - 0.6) / 0.3);
			p.thR = [0.28 - 1.85 * ch, 0, -0.1];
			p.knR = [0.38 + 1.5 * ch * (1 - ex) - 0.3 * ex, 0, 0];
			p.ftR = [0.6 * ex, 0, 0];
			p.spine = [0.1 - 0.4 * ch, 0, 0];
			p.chest = [0.06, 0.2 * ch, 0];
			p.shL = [-0.6, 0, 0.9 * ch + 0.3];
			p.elL = [-1.0, 0, 0];
			p.shR = [-0.2, 0, -0.9 * ch - 0.3];
			p.elR = [-1.0, 0, 0];
			p.thL = [-0.15, 0, 0.08];
			p.knL = [0.2, 0, 0];
			p.lift = -0.02;

			return flatFeet(p);
		},
		jump: (s) => flatFeet({
			lift: 0, spine: [0.15, 0, 0], head: [-0.1, 0.12, 0],
			shL: [-1.8, 0, 0.5], elL: [-1.0, 0, 0], shR: [-1.3, 0, -0.6], elR: [-1.4, 0, 0],
			thL: [-1.0, 0, 0.1], knL: [1.7, 0, 0], thR: [-0.5, 0, -0.1], knR: [1.9, 0, 0]
		}),
		airkick: (s) => {
			const e = ease(s.u / 0.3);

			return {
				lift: 0, spine: [-0.3 * e, 0, 0], chest: [0, 0.3, 0], head: [0.1, 0.1, 0],
				shL: [-0.4, 0, 1.1], elL: [-0.8, 0, 0], shR: [-0.2, 0, -1.2], elR: [-0.6, 0, 0],
				thR: [-1.0 - 0.5 * e, 0, -0.05], knR: [1.5 * (1 - e) + 0.05, 0, 0], ftR: [0.7, 0, 0],
				thL: [0.2, 0, 0.1], knL: [1.8, 0, 0], ftL: [0.2, 0, 0]
			};
		},
		hurt: (s) => {
			const k = 1 - ease(s.u);

			return flatFeet({
				lift: -0.05, spine: [-0.4 * k - 0.05, 0, 0.1 * k], chest: [-0.2 * k, 0, 0], head: [-0.4 * k, 0, 0.15 * k],
				shL: [0.2, 0, 0.9 * k + 0.2], elL: [-0.6, 0, 0], shR: [0.2, 0, -0.9 * k - 0.2], elR: [-0.6, 0, 0],
				thL: [-0.2, 0, 0.1], knL: [0.4, 0, 0], thR: [0.3, 0, -0.1], knR: [0.4, 0, 0]
			});
		},
		// knocked down: falls back, lies a moment, then the fighter springs up (u through the whole thing)
		down: (s) => {
			const u = s.u;
			const fall = u < 0.3 ? ease(u / 0.3) : u < 0.72 ? 1 : 1 - ease((u - 0.72) / 0.28);

			return {
				tilt: -1.45 * fall, bodyY: 0.14 * fall, lift: -0.05 * fall,
				spine: [-0.1, 0, 0], head: [0.4 * fall, 0, 0.2 * Math.sin(s.t * 5) * fall],
				shL: [-0.3 * fall, 0, 1.4 * fall], elL: [-0.5, 0, 0], shR: [-0.3 * fall, 0, -1.4 * fall], elR: [-0.5, 0, 0],
				thL: [-0.5 * fall, 0, 0.2], knL: [0.8 * fall, 0, 0], thR: [-0.2 * fall, 0, -0.2], knR: [0.5 * fall, 0, 0]
			};
		},
		// sitting down dizzy: lost the round, but nothing worse than a wobble
		dizzy: (s, dim) => ({
			lift: -dim.hip * 0.78, spine: [-0.1 + Math.sin(s.t * 3) * 0.08, 0, Math.sin(s.t * 2.5) * 0.12], head: [0.1, 0, Math.sin(s.t * 3.4) * 0.25],
			shL: [0.7, 0, 0.6], elL: [-0.3, 0, 0], shR: [0.7, 0, -0.6], elR: [-0.3, 0, 0],
			thL: [-1.5, 0, 0.3], knL: [0.35, 0, 0], ftL: [0.6, 0, 0], thR: [-1.5, 0, -0.3], knR: [0.35, 0, 0], ftR: [0.6, 0, 0]
		}),
		win: (s) => {
			const hop = Math.abs(Math.sin(s.t * 7));

			return flatFeet({
				lift: hop * 0.1, spine: [-0.1, 0, 0], head: [-0.3, 0, Math.sin(s.t * 3.5) * 0.15],
				shL: [-0.3, 0, 2.6 + Math.sin(s.t * 14) * 0.15], elL: [-0.35, 0, 0], shR: [-0.3, 0, -2.6 - Math.sin(s.t * 14 + 1) * 0.15], elR: [-0.35, 0, 0],
				thL: [-0.15 * hop, 0, 0.12], knL: [0.3 * hop, 0, 0], thR: [-0.15 * hop, 0, -0.12], knR: [0.3 * hop, 0, 0]
			});
		},
		// gathering super power: fists at the hips, chest out, a glow
		charge: (s) => flatFeet({
			lift: -0.08 + Math.sin(s.t * 30) * 0.008, hips: [0, 0, 0], spine: [-0.15, 0, 0], head: [-0.25, 0, 0],
			shL: [0.45, 0, 0.55], elL: [-1.5, 0, 0], shR: [0.45, 0, -0.55], elR: [-1.5, 0, 0],
			thL: [-0.25, 0, 0.3], knL: [0.6, 0, 0], thR: [0.2, 0, -0.3], knR: [0.6, 0, 0]
		}),
		dash: (s) => flatFeet({
			lift: -0.06, spine: [0.5, 0, 0], head: [-0.4, 0, 0],
			shL: [0.9, 0, 0.3], elL: [-0.5, 0, 0], shR: [0.9, 0, -0.3], elR: [-0.5, 0, 0],
			thL: [-0.9, 0, 0.05], knL: [0.6, 0, 0], thR: [0.6, 0, -0.05], knR: [0.8, 0, 0]
		}),
		// a flurry: alternating straight punches, very fast
		rush: (s) => {
			const k = Math.sin(s.t * 38);
			const p = kidStance(s.t);
			const a = Math.max(0, k);
			const b = Math.max(0, -k);
			p.shL = [-1.05 - 0.5 * a, 0, 0.3 - 0.28 * a];
			p.elL = [-1.75 * (1 - a), 0, 0];
			p.shR = [-0.75 - 0.85 * b, 0, -0.32 + 0.3 * b];
			p.elR = [-2.05 * (1 - b), 0, 0];
			p.chest = [0.1, -0.35 * a + 0.5 * b, 0];
			p.lift = -0.06;

			return flatFeet(p);
		},
		intro: (s) => {
			// a little warm-up: two quick punches in the air, then into the stance
			const p = kidStance(s.t);
			const k = Math.max(0, Math.sin(s.t * 9)) * (s.t < 1.2 ? 1 : 0);
			p.shR = [-0.75 - 0.8 * k, 0, -0.32 + 0.3 * k];
			p.elR = [-2.05 * (1 - k), 0, 0];

			return flatFeet(p);
		}
	};

	/* ---------- the giant ---------- */
	const giantBase = (t) => {
		const br = Math.sin(t * 2.1);

		return {
			lift: -0.06 + br * 0.012,
			hips: [0, 0, 0],
			spine: [0.16 + br * 0.015, 0, 0],
			chest: [0.08, 0, 0],
			neck: [-0.05, 0, 0],
			head: [-0.22, 0, 0],
			shL: [-0.28, 0, 0.36], elL: [-0.6, 0, 0], haL: [0.1, 0, 0],
			shR: [-0.28, 0, -0.36], elR: [-0.6, 0, 0], haR: [0.1, 0, 0],
			thL: [-0.12, 0, 0.12], knL: [0.25, 0, 0],
			thR: [0.12, 0, -0.12], knR: [0.25, 0, 0]
		};
	};

	const giant = {
		idle: (s) => flatFeet(giantBase(s.t)),
		walk: (s) => {
			const p = giantBase(s.t);
			const w = s.w;
			p.thL = [-0.12 + Math.sin(w) * 0.38, 0, 0.12];
			p.knL = [0.25 + Math.max(0, -Math.sin(w)) * 0.55, 0, 0];
			p.thR = [0.12 - Math.sin(w) * 0.38, 0, -0.12];
			p.knR = [0.25 + Math.max(0, Math.sin(w)) * 0.55, 0, 0];
			p.ftL = [-(p.thL[0] + p.knL[0]) * 0.8, 0, 0];
			p.ftR = [-(p.thR[0] + p.knR[0]) * 0.8, 0, 0];
			p.hips = [0, Math.sin(w) * 0.12, Math.sin(w) * 0.05];
			p.chest = [0.08, -Math.sin(w) * 0.15, -Math.sin(w) * 0.04];
			p.shL[0] = -0.28 - Math.sin(w) * 0.3;
			p.shR[0] = -0.28 + Math.sin(w) * 0.3;
			p.lift = -0.07 + Math.abs(Math.cos(w)) * 0.05;

			return p;
		},
		// "most muscular": arms curled in front, hunched, every muscle squeezed
		flex: (s) => {
			const k = 0.85 + Math.sin(s.t * 3) * 0.15;

			return flatFeet({
				lift: -0.14, spine: [0.35, 0, 0], chest: [0.12, 0, 0], head: [-0.45, 0, Math.sin(s.t * 1.5) * 0.05],
				shL: [-0.55 * k, 0, 0.55], elL: [-1.25 * k, 0, 0], shR: [-0.55 * k, 0, -0.55], elR: [-1.25 * k, 0, 0],
				thL: [-0.2, 0, 0.25], knL: [0.45, 0, 0], thR: [0.2, 0, -0.25], knR: [0.45, 0, 0]
			});
		},
		// a right hook: big wind-up (tel = 0..1 of the warning), then the swing
		punchTel: (s) => {
			const p = giantBase(s.t);
			const e = ease(s.u);
			p.shR = [0.4 * e - 0.28, 0, -0.36 - 0.65 * e];
			p.elR = [-0.6 - 1.1 * e, 0, 0];
			p.chest = [0.08, -0.55 * e, 0];
			p.hips = [0, -0.2 * e, 0];
			p.lift = -0.06 - 0.08 * e;
			p.shL = [-0.8, 0, 0.5];
			p.elL = [-1.2, 0, 0];

			return flatFeet(p);
		},
		punch: (s) => {
			const p = giantBase(s.t);
			const e = strike(s.u, 0.22, 0.55);
			p.shR = [0.12 - 1.75 * e, 0, -1.01 + 0.9 * e];
			p.elR = [-1.7 + 1.55 * e, 0, 0];
			p.chest = [0.08 + 0.15 * e, -0.55 + 1.0 * e, 0];
			p.hips = [0, -0.2 + 0.45 * e, 0];
			p.spine = [0.25 + 0.15 * e, 0, 0];
			p.shift = 0.25 * e;
			p.lift = -0.14;
			p.thR = [0.35 * e, 0, -0.12];

			return flatFeet(p);
		},
		// a low sweep along the floor (jump over it)
		sweepTel: (s) => {
			const p = giantBase(s.t);
			const e = ease(s.u);
			p.lift = -0.06 - 0.28 * e;
			p.spine = [0.16 + 0.45 * e, 0, 0];
			p.chest = [0.08, -0.7 * e, 0];
			p.shR = [-0.3, 0, -0.36 - 1.0 * e];
			p.elR = [-0.3, 0, 0];
			p.thL = [-0.5 * e - 0.12, 0, 0.3];
			p.knL = [0.25 + 0.7 * e, 0, 0];
			p.thR = [0.12, 0, -0.3 * e - 0.12];
			p.knR = [0.25 + 0.5 * e, 0, 0];

			return flatFeet(p);
		},
		sweep: (s) => {
			const p = giant.sweepTel({...s, u: 1});
			const e = strike(s.u, 0.35, 0.6);
			p.chest = [0.08, -0.7 + 1.5 * e, 0];
			p.shR = [-0.3 - 1.2 * e, 0, -1.36 + 0.9 * e];
			p.elR = [-0.2, 0, 0];

			return p;
		},
		// both fists overhead, then down into the floor: a shockwave (jump over it)
		slamTel: (s) => {
			const p = giantBase(s.t);
			const e = ease(s.u);
			p.shL = [-0.28 - 2.65 * e, 0, 0.36 - 0.2 * e];
			p.shR = [-0.28 - 2.65 * e, 0, -0.36 + 0.2 * e];
			p.elL = [-0.6 - 0.2 * e, 0, 0];
			p.elR = [-0.6 - 0.2 * e, 0, 0];
			p.spine = [0.16 - 0.4 * e, 0, 0];
			p.head = [-0.4 * e - 0.1, 0, 0];
			p.lift = -0.06 + 0.06 * e;

			return flatFeet(p);
		},
		slam: (s) => {
			const p = giantBase(s.t);
			const e = strike(s.u, 0.18, 0.7);
			p.shL = [-2.93 + 2.0 * e, 0, 0.16];
			p.shR = [-2.93 + 2.0 * e, 0, -0.16];
			p.elL = [-0.8 + 0.7 * e, 0, 0];
			p.elR = [-0.8 + 0.7 * e, 0, 0];
			p.spine = [-0.24 + 1.0 * e, 0, 0];
			p.chest = [0.25 * e, 0, 0];
			p.head = [-0.5 * e, 0, 0];
			p.lift = -0.4 * e;
			p.thL = [-0.6 * e, 0, 0.3];
			p.knL = [1.0 * e, 0, 0];
			p.thR = [0.1, 0, -0.3];
			p.knR = [0.9 * e, 0, 0];

			return flatFeet(p);
		},
		// crouch, then a huge leap
		leapTel: (s) => {
			const p = giant.idle(s);
			const e = ease(s.u);
			p.lift = -0.35 * e;
			p.spine = [0.5 * e, 0, 0];
			p.shL = [0.6 * e, 0, 0.5];
			p.shR = [0.6 * e, 0, -0.5];
			p.thL = [-0.7 * e, 0, 0.2];
			p.knL = [1.2 * e, 0, 0];
			p.thR = [-0.5 * e, 0, -0.2];
			p.knR = [1.1 * e, 0, 0];

			return flatFeet(p);
		},
		air: () => ({
			lift: 0, spine: [-0.1, 0, 0], head: [-0.3, 0, 0],
			shL: [-2.6, 0, 0.6], elL: [-0.5, 0, 0], shR: [-2.6, 0, -0.6], elR: [-0.5, 0, 0],
			thL: [-0.9, 0, 0.2], knL: [1.3, 0, 0], thR: [-0.4, 0, -0.2], knR: [1.4, 0, 0]
		}),
		roar: (s) => {
			const sh = Math.sin(s.t * 40) * 0.02;

			return flatFeet({
				lift: -0.1, spine: [-0.3 + sh, 0, 0], chest: [-0.15, 0, 0], neck: [-0.2, 0, 0], head: [-0.5, sh * 3, 0],
				shL: [0.05, 0, 0.75], elL: [-0.5, 0, 0], shR: [0.05, 0, -0.75], elR: [-0.5, 0, 0],
				thL: [-0.25, 0, 0.3], knL: [0.45, 0, 0], thR: [0.25, 0, -0.3], knR: [0.45, 0, 0]
			});
		},
		stagger: (s) => {
			const w = s.t * 3;

			return flatFeet({
				lift: -0.12, hips: [0, 0, Math.sin(w) * 0.1], spine: [0.3 + Math.sin(w * 1.3) * 0.08, 0, -Math.sin(w) * 0.1],
				head: [0.2, Math.sin(w * 0.7) * 0.3, Math.sin(w * 1.1) * 0.25],
				shL: [0.1, 0, 0.25], elL: [-0.2, 0, 0], shR: [0.1, 0, -0.25], elR: [-0.2, 0, 0],
				thL: [-0.2, 0, 0.15], knL: [0.5, 0, 0], thR: [0.2, 0, -0.15], knR: [0.5, 0, 0]
			});
		},
		down: (s) => kid.down(s),
		dizzy: (s, dim) => ({
			lift: -dim.hip * 0.8, spine: [-0.15 + Math.sin(s.t * 2.5) * 0.06, 0, Math.sin(s.t * 2) * 0.08], head: [0.2, 0, Math.sin(s.t * 3) * 0.2],
			shL: [0.5, 0, 0.7], elL: [-0.3, 0, 0], shR: [0.5, 0, -0.7], elR: [-0.3, 0, 0],
			thL: [-1.45, 0, 0.35], knL: [0.4, 0, 0], ftL: [0.5, 0, 0], thR: [-1.45, 0, -0.35], knR: [0.4, 0, 0], ftR: [0.5, 0, 0]
		}),
		// he won the round: pounds his chest
		win: (s) => {
			const k = Math.max(0, Math.sin(s.t * 8));
			const j = Math.max(0, -Math.sin(s.t * 8));

			return flatFeet({
				lift: -0.06, spine: [-0.15, 0, 0], head: [-0.4, 0, 0],
				shL: [-0.9 - 0.3 * k, 0, 0.6], elL: [-1.9, 0, 0], shR: [-0.9 - 0.3 * j, 0, -0.6], elR: [-1.9, 0, 0],
				thL: [-0.12, 0, 0.15], knL: [0.25, 0, 0], thR: [0.12, 0, -0.15], knR: [0.25, 0, 0]
			});
		},
		hurt: (s) => {
			const p = giantBase(s.t);
			const k = 1 - ease(s.u);
			p.spine = [0.16 - 0.3 * k, 0, 0];
			p.head = [-0.22 - 0.35 * k, 0, 0.1 * k];
			p.shL = [0.1, 0, 0.6 * k + 0.36];
			p.shR = [0.1, 0, -0.6 * k - 0.36];

			return flatFeet(p);
		}
	};

	HB.Poses = {kid, giant, ease, strike};
})();
