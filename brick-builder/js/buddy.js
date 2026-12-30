/* Brick Builder: the building companion. One of the family's children (their own sticker pictures, img/kids.js) keeps the builder
   company: a face in the corner that reacts for a moment (a thumbs-up when a part goes on, a cheer at the end, a thinking face with a
   hint), and a stand-up figure in the 3D world (it lives in the house, crosses the bridge, stands in My World). */
(function () {
	'use strict';
	const BB = window.BB;
	const K = window.Kit3D;
	const T = window.THREE;
	const KIDS = window.BB_KIDS;
	// which sticker shows which mood
	const MOODS = {
		laith: {idle: 'yes', yes: 'yes', cheer: 'yes', think: 'think'},
		faris: {idle: 'flower', yes: 'love', cheer: 'cheer', think: 'flower'}
	};
	let who = 'laith';
	try {
		who = MOODS[localStorage.getItem('bb-buddy')] ? localStorage.getItem('bb-buddy') : 'laith';
	} catch (err) {
		/* private mode */
	}
	let el = null;
	let img = null;
	let timer = 0;
	const src = (mood, kid = who) => KIDS[kid][MOODS[kid][mood] || MOODS[kid].idle];
	const textures = new Map();
	const show = (mood) => (img.style.backgroundImage = `url(${src(mood)})`);

	BB.Buddy = {
		names: Object.keys(MOODS),
		src,
		get who() {
			return who;
		},
		mount(node) {
			el = node;
			img = node.querySelector('.pic');
			show('idle');
		},
		pick(name) {
			if (!MOODS[name]) return;
			who = name;
			try {
				localStorage.setItem('bb-buddy', name);
			} catch (err) {
				/* private mode */
			}
			if (img) show('idle');
		},
		// a mood for a moment: 'yes' (a part went on), 'cheer' (finished, a star), 'think' (a hint)
		react(mood, seconds = 1.8) {
			if (!el) return;
			clearTimeout(timer);
			show(mood);
			el.dataset.mood = '';
			void el.offsetWidth; // start the little animation again
			el.dataset.mood = mood;
			timer = setTimeout(() => {
				show('idle');
				el.dataset.mood = 'idle';
			}, seconds * 1000);
		},
		// the child as a stand-up toy figure: the sticker on a round yellow foot
		standee() {
			const g = new T.Group();
			if (!textures.has(who)) {
				const tex = new T.TextureLoader().load(src('idle'));
				tex.colorSpace = T.SRGBColorSpace;
				tex.userData.shared = true;
				textures.set(who, tex);
			}
			const mat = new T.MeshBasicMaterial({map: textures.get(who), transparent: true, alphaTest: 0.4, side: T.DoubleSide, toneMapped: false});
			const pic = new T.Mesh(new T.PlaneGeometry(3.2, 3.2), mat);
			pic.position.y = 1.8;
			pic.rotation.order = 'YXZ';
			pic.rotation.x = -0.35; // leaning back a little: seen from above, a card standing straight up is squashed
			pic.castShadow = true;
			// a cut-out card seen from its edge is a line: it always turns its face to whoever is looking
			const at = new T.Vector3();
			const q = new T.Quaternion();
			const e = new T.Euler();
			pic.onBeforeRender = (r, sc, cam) => {
				pic.getWorldPosition(at);
				pic.rotation.y = Math.atan2(cam.position.x - at.x, cam.position.z - at.z) - e.setFromQuaternion(g.getWorldQuaternion(q), 'YXZ').y;
			};
			const foot = new T.Mesh(K.cylinder(0.95, 1.05, 0.26, 28), BB.plastic('yellow'));
			foot.position.y = 0.13;
			foot.castShadow = foot.receiveShadow = true;
			g.add(pic, foot);

			return g;
		}
	};
})();
