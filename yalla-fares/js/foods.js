/* The food lab: every food is one row of data (what it is, how it feels, how he reacts) and one little model.
   ROWS: id, Arabic, English, kind, flavours, texture, temperature, size (metres per model unit), bites, chews per bite, crumb, stain, tool, reactions
   Reactions are names from acts.js or the supplied clips; a different one is picked each time. */
(function (root) {
	'use strict';
	const ROWS = [
		['donut', 'دونات فارس', 'Doughnut', 'bakery', 'sweet choco', 'soft', 'cool', 0.05, 3, 3, 'cookie', 'choco', 'hand', 'sweet love Laugh'],
		['lemon', 'ليمونة', 'Lemon', 'fruit', 'sour', 'juicy', 'cool', 0.043, 2, 2, '', '', 'hand', 'sour'],
		['milk', 'حليب', 'Milk', 'drink', 'milky', 'liquid', 'cool', 0.05, 3, 0, '', 'milk', 'cup', 'sweet Yum'],
		['banana', 'موزة', 'Banana', 'fruit', 'sweet', 'soft', 'cool', 0.056, 3, 2, '', '', 'hand', 'sweet Wink'],
		['apple', 'تفاحة', 'Apple', 'fruit', 'sweet', 'crisp', 'cool', 0.045, 3, 4, '', '', 'hand', 'crunch sweet'],
		['choc', 'شوكولاتة', 'Chocolate', 'sweet', 'sweet choco', 'sticky', 'cool', 0.047, 3, 3, '', 'choco', 'hand', 'love sweet'],
		['ice', 'بوظة', 'Ice cream', 'sweet', 'sweet cold', 'soft', 'cold', 0.052, 3, 2, '', 'cream', 'hand', 'cold'],
		['cookie', 'كعكة', 'Cookie', 'bakery', 'sweet choco', 'crunchy', 'cool', 0.045, 3, 4, 'cookie', 'choco', 'hand', 'crunch Laugh'],
		['biscuit', 'بسكويت القمر', 'Moon biscuit', 'bakery', 'sweet nutty', 'crunchy', 'cool', 0.045, 3, 4, 'cookie', '', 'hand', 'crunch surprising'],
		['berry', 'فراولة', 'Strawberry', 'fruit', 'sweet sour', 'juicy', 'cool', 0.041, 2, 3, '', 'jam', 'hand', 'sweet Wink'],
		['melon', 'بطيخ', 'Watermelon', 'fruit', 'sweet', 'juicy', 'cold', 0.052, 3, 3, '', 'juice', 'hand', 'sweet cold'],
		['pizza', 'بيتزا', 'Pizza', 'meal', 'salty', 'soft', 'warm', 0.054, 3, 3, 'bread', 'tomato', 'hand', 'warm Dance'],
		['cucumber', 'خيارة', 'Cucumber', 'veg', 'fresh', 'crunchy', 'cool', 0.052, 3, 5, '', '', 'hand', 'crunch'],
		['grapes', 'عنب', 'Grapes', 'fruit', 'sweet', 'juicy', 'cool', 0.045, 3, 2, '', 'purple', 'hand', 'Laugh sweet'],
		['carrot', 'جزرة', 'Carrot', 'veg', 'sweet fresh', 'crunchy', 'cool', 0.054, 3, 5, '', '', 'hand', 'crunch Wink'],
		['pear', 'كمثرى', 'Pear', 'fruit', 'sweet', 'juicy', 'cool', 0.046, 3, 3, '', '', 'hand', 'surprising sweet'],
		['orange', 'برتقالة', 'Orange', 'fruit', 'sweet sour', 'juicy', 'cool', 0.043, 3, 2, '', 'juice', 'hand', 'sweet surprising'],
		['tomato', 'طماطم', 'Tomato', 'veg', 'fresh', 'juicy', 'cool', 0.041, 2, 2, '', 'tomato', 'hand', 'surprising'],
		['bun', 'خبزة', 'Bread bun', 'bakery', 'nutty', 'soft', 'warm', 0.045, 3, 3, 'bread', '', 'hand', 'warm Yum'],
		['egg', 'بيضة عيون', 'Fried egg', 'meal', 'salty', 'soft', 'warm', 0.048, 2, 2, '', 'yolk', 'hand', 'warm Wink'],
		['burger', 'برغر', 'Burger', 'meal', 'salty', 'soft', 'warm', 0.047, 4, 4, 'bread', 'tomato', 'hand', 'love surprising'],
		['blueberry', 'توت أزرق', 'Blueberries', 'fruit', 'sweet sour', 'juicy', 'cool', 0.043, 2, 2, '', 'purple', 'hand', 'Dance sweet'],
		['cherry', 'كرز', 'Cherries', 'fruit', 'sweet', 'juicy', 'cool', 0.045, 2, 2, '', 'jam', 'hand', 'Laugh Wink'],
		['shake', 'حليب الفراولة', 'Strawberry milk', 'drink', 'sweet milky', 'liquid', 'cold', 0.05, 3, 0, '', 'pinkmilk', 'cup', 'cold sweet'],
		['peach', 'دراقة', 'Peach', 'fruit', 'sweet', 'juicy', 'cool', 0.044, 3, 3, '', '', 'hand', 'love Wink'],
		['kiwi', 'كيوي', 'Kiwi', 'fruit', 'sour sweet', 'juicy', 'cool', 0.043, 2, 2, '', '', 'hand', 'sour surprising'],
		['dark', 'كوكيز داكن', 'Dark cookie', 'bakery', 'choco', 'crunchy', 'cool', 0.045, 3, 4, 'dark', 'choco', 'hand', 'crunch sweet'],
		['pistachio', 'بوظة فستق', 'Pistachio ice cream', 'sweet', 'nutty cold', 'soft', 'cold', 0.052, 3, 2, '', 'green', 'hand', 'cold'],
		['pink', 'دونات الورد', 'Pink doughnut', 'bakery', 'sweet', 'soft', 'cool', 0.05, 3, 3, 'cookie', 'jam', 'hand', 'Dance sweet'],
		['cheese', 'جبنة', 'Cheese', 'meal', 'salty milky', 'soft', 'cool', 0.043, 3, 3, '', '', 'hand', 'surprising sticky'],
		['ivory', 'شوكولاتة بيضاء', 'White chocolate', 'sweet', 'sweet milky', 'sticky', 'cool', 0.047, 3, 3, '', 'cream', 'hand', 'Wink love'],
		['raspberry', 'توت العليق', 'Raspberry', 'fruit', 'sour sweet', 'juicy', 'cool', 0.041, 2, 2, '', 'jam', 'hand', 'sour Laugh'],
		['stack', 'فطائر', 'Pancakes', 'bakery', 'sweet', 'soft', 'warm', 0.048, 4, 3, 'bread', 'honey', 'hand', 'warm love'],
		['cocoa', 'كاكاو', 'Cocoa', 'drink', 'choco milky', 'liquid', 'warm', 0.05, 3, 0, '', 'cocoa', 'cup', 'warm'],
		['corn', 'ذرة', 'Corn', 'veg', 'sweet salty', 'crunchy', 'warm', 0.052, 3, 5, '', '', 'hand', 'crunch'],
		['clementine', 'يوسفي', 'Clementine', 'fruit', 'sweet', 'juicy', 'cool', 0.04, 2, 2, '', '', 'hand', 'sweet Yum'],
		['mushroom', 'فطر', 'Mushroom', 'veg', 'nutty', 'soft', 'warm', 0.045, 2, 3, '', '', 'hand', 'surprising'],
		['brown', 'دونات الكاكاو', 'Cocoa doughnut', 'bakery', 'choco sweet', 'soft', 'cool', 0.05, 3, 3, 'dark', 'choco', 'hand', 'Laugh sweet'],
		['mango', 'مانجا', 'Mango', 'fruit', 'sweet', 'juicy', 'cool', 0.048, 3, 2, '', 'juice', 'hand', 'love sweet'],
		['pineapple', 'أناناس', 'Pineapple', 'fruit', 'sweet sour', 'juicy', 'cool', 0.048, 3, 3, '', '', 'hand', 'surprising sour'],
		['pomegranate', 'رمان', 'Pomegranate', 'fruit', 'sweet sour', 'crisp', 'cool', 0.044, 3, 4, '', 'jam', 'hand', 'crunch surprising'],
		['apricot', 'مشمش', 'Apricot', 'fruit', 'sweet sour', 'juicy', 'cool', 0.038, 2, 2, '', '', 'hand', 'sweet Wink'],
		['date', 'تمرة', 'Date', 'fruit', 'sweet', 'sticky', 'cool', 0.04, 2, 4, '', '', 'hand', 'sticky love'],
		['fig', 'تين', 'Fig', 'fruit', 'sweet', 'soft', 'cool', 0.041, 2, 3, '', '', 'hand', 'sweet surprising'],
		['avocado', 'أفوكادو', 'Avocado', 'veg', 'nutty fresh', 'soft', 'cool', 0.046, 3, 2, '', 'green', 'hand', 'Yum surprising'],
		['broccoli', 'بروكلي', 'Broccoli', 'veg', 'fresh', 'crunchy', 'warm', 0.047, 3, 4, 'green', '', 'hand', 'crunch surprising'],
		['sweetpotato', 'بطاطا حلوة', 'Sweet potato', 'veg', 'sweet', 'soft', 'warm', 0.048, 3, 2, '', '', 'hand', 'warm sweet'],
		['hummus', 'حمص', 'Hummus', 'levant', 'nutty salty', 'soft', 'cool', 0.05, 3, 2, '', 'cream', 'spoon', 'Yum love'],
		['falafel', 'فلافل', 'Falafel', 'levant', 'salty', 'crunchy', 'warm', 0.04, 2, 4, 'green', '', 'hand', 'crunch warm'],
		['tabbouleh', 'تبولة', 'Tabbouleh', 'levant', 'fresh sour', 'crisp', 'cool', 0.05, 3, 4, 'green', '', 'spoon', 'crunch surprising'],
		['labneh', 'لبنة', 'Labneh', 'levant', 'milky sour', 'soft', 'cool', 0.05, 3, 1, '', 'milk', 'spoon', 'Yum sweet'],
		['manousheh', 'منقوشة زعتر', 'Zaatar manousheh', 'levant', 'salty nutty', 'soft', 'warm', 0.054, 3, 3, 'green', '', 'hand', 'love warm'],
		['lentil', 'شوربة عدس', 'Lentil soup', 'levant', 'salty', 'liquid', 'warm', 0.05, 3, 0, '', 'yolk', 'spoon', 'warm'],
		['maqluba', 'مقلوبة', 'Maqluba', 'levant', 'salty nutty', 'soft', 'warm', 0.05, 3, 3, 'rice', '', 'spoon', 'love surprising'],
		['musakhan', 'لفة مسخن', 'Musakhan roll', 'levant', 'salty', 'soft', 'warm', 0.052, 3, 3, 'bread', 'jam', 'hand', 'love warm'],
		['kunafa', 'كنافة نابلسية', 'Kunafa Nabulsi', 'levant', 'sweet milky', 'sticky', 'warm', 0.05, 3, 3, 'orange', 'honey', 'spoon', 'sticky love'],
		['qatayef', 'قطايف', 'Qatayef', 'levant', 'sweet nutty', 'soft', 'warm', 0.045, 2, 3, 'green', 'honey', 'hand', 'sticky sweet'],
		['maamoul', 'معمول', 'Maamoul', 'levant', 'sweet nutty', 'crunchy', 'cool', 0.039, 2, 3, 'sugar', 'sugar', 'hand', 'sweet love'],
		['sambousek', 'سمبوسك', 'Sambousek', 'levant', 'salty milky', 'crunchy', 'warm', 0.046, 2, 4, 'bread', '', 'hand', 'crunch warm'],
		['melonjuice', 'عصير بطيخ', 'Watermelon juice', 'drink', 'sweet', 'liquid', 'cold', 0.05, 3, 0, '', 'tongue-red', 'cup', 'cold sweet'],
		['lemonade', 'ليموناضة', 'Lemonade', 'drink', 'sour sweet', 'liquid', 'cold', 0.05, 3, 0, '', '', 'cup', 'sour'],
		['orangejuice', 'عصير برتقال', 'Orange juice', 'drink', 'sweet sour', 'liquid', 'cool', 0.05, 3, 0, '', 'juice', 'cup', 'sweet Yum'],
		['fizz', 'فقاعات التوت', 'Berry bubbles', 'drink', 'sweet fizzy', 'liquid', 'cold', 0.05, 3, 0, '', 'tongue-blue', 'cup', 'fizzy'],
		['yogurt', 'لبن زبادي', 'Yogurt', 'meal', 'milky sour', 'soft', 'cool', 0.05, 3, 1, '', 'milk', 'spoon', 'Yum sour'],
		['honeytoast', 'خبز بالعسل', 'Honey toast', 'bakery', 'sweet', 'crisp', 'warm', 0.048, 3, 4, 'bread', 'honey', 'hand', 'sticky sweet'],
		['popcorn', 'بوشار', 'Popcorn', 'sweet', 'salty sweet', 'crisp', 'warm', 0.048, 3, 4, 'sugar', '', 'hand', 'crunch Laugh'],
		['pretzel', 'كعك مملح', 'Pretzel', 'bakery', 'salty', 'crunchy', 'warm', 0.05, 3, 4, 'bread', '', 'hand', 'crunch'],
		['croissant', 'كرواسان', 'Croissant', 'bakery', 'nutty', 'crisp', 'warm', 0.05, 3, 3, 'bread', '', 'hand', 'love warm'],
		['waffle', 'وافل', 'Waffle', 'bakery', 'sweet', 'crisp', 'warm', 0.046, 3, 3, 'bread', 'honey', 'hand', 'sticky sweet'],
		['popsicle', 'مصاصة ثلج', 'Fruit ice pop', 'sweet', 'sweet cold', 'crisp', 'cold', 0.05, 3, 2, '', 'tongue-red', 'hand', 'cold']
	];
	// the look-alikes: same shape as another food in other colours, so they do not count as extra foods
	const VARIANTS = ['pink', 'brown', 'dark', 'ivory', 'pistachio', 'clementine'];
	const STAINS = { // colour, sort, how it lands: trail (lip and cheek), lip (moustache), smear, dots, tongue
		choco: ['#43200f', 'sauce', 'trail'], milk: ['#fff8ea', 'sauce', 'lip'], pinkmilk: ['#f9b9c4', 'sauce', 'lip'], cocoa: ['#7a4526', 'sauce', 'lip'], cream: ['#fdeccb', 'sauce', 'smear'], jam: ['#b51f38', 'sauce', 'smear', 0.72], juice: ['#f08a35', 'drop', 'drops', 0.62], tomato: ['#c8391d', 'sauce', 'trail'], purple: ['#5a3370', 'sauce', 'smear', 0.75], yolk: ['#f4ab22', 'sauce', 'smear'], honey: ['#d98a1c', 'sauce', 'trail', 0.7], green: ['#8fae5a', 'sauce', 'smear'], sugar: ['#ffffff', 'crumb', 'dots'], 'tongue-red': ['#d2203a', 'tongue', 'tongue'], 'tongue-blue': ['#4c4fae', 'tongue', 'tongue']
	};
	const CRUMBS = {cookie: '#b06a2c', bread: '#d9954a', dark: '#4a2614', green: '#5e7d32', rice: '#f2d27a', orange: '#e9862a', sugar: '#fff7ea'};
	const KEYS = ['id', 'ar', 'en', 'cat', 'flavors', 'texture', 'temp', 'size', 'bites', 'chews', 'crumb', 'stain', 'tool', 'react'];
	const FOODS = ROWS.map((r) => { const f = Object.fromEntries(KEYS.map((k, i) => [k, r[i]])); f.flavors = f.flavors.split(' '); f.react = f.react.split(' '); f.chewTime = {crunchy: 0.2, crisp: 0.19, juicy: 0.23, soft: 0.25, sticky: 0.33, liquid: 0.26}[f.texture]; return f; });
	const byId = Object.fromEntries(FOODS.map((f) => [f.id, f]));

	/* Two things in a row that make something special happen. a and b are food ids, @flavour, or a wearable as #id.
	   act: what he performs; fx: the picture that pops up; both orders count. */
	const COMBOS = [
		['twotone', 'milk', 'choc', 'shared'], // surprise 1 has its own script
		['cocoacloud', 'cocoa', 'croissant', 'love', 'steam', 'سحابة الكاكاو', 'Cocoa cloud'],
		['fruitdance', 'banana', 'berry', 'Dance', 'notes', 'رقصة الفواكه', 'Fruit dance'],
		['coldhot', 'ice', 'lentil', 'surprising', 'snow', 'بارد وحار', 'Hot and cold'],
		['breakfast', 'egg', 'manousheh', 'up', 'sun', 'فطور الشمس', 'Sunny breakfast'],
		['cheesemoon', 'cheese', 'biscuit', 'telescope', 'star', 'قمر الجبنة', 'Cheese moon'],
		['popfizz', 'popcorn', 'fizz', 'fizzy', 'bubbles', 'فرقعة الفقاعات', 'Pop and fizz'],
		['honeybee', 'honeytoast', '#antennae', 'spin', 'notes', 'نحلة العسل', 'Honey bee'],
		['rabbit', 'carrot', '#bunny', 'crunch', 'hop', 'أرنب الجزر', 'Carrot bunny'],
		['seedhelmet', 'melon', '#melonhat', 'Laugh', 'seeds', 'خوذة البذور', 'Seed helmet'],
		['sweetsour', 'lemon', 'honeytoast', 'love', 'hearts', 'حامض وحلو', 'Sweet and sour'],
		['picnic', 'falafel', 'hummus', 'clap', 'leaves', 'نزهة الزيتون', 'Olive picnic'],
		['rainsoup', 'lentil', '#umbrella', 'tiptoe', 'drops', 'شوربة المطر', 'Rainy soup'],
		['dinocrunch', 'broccoli', '#dino', 'crunch', 'leaves', 'ديناصور الشجر', 'Tree dinosaur'],
		['pilotjuice', 'orangejuice', '#pilot', 'up', 'clouds', 'طيار البرتقال', 'Orange pilot'],
		['sleepymilk', 'milk', '#nightcap', 'smell', 'zzz', 'حليب النوم', 'Sleepy milk'],
		['datemilk', 'date', 'labneh', 'pat', 'hearts', 'تمر ولبنة', 'Dates and labneh'],
		['partycake', 'kunafa', 'pomegranate', 'clap', 'confetti', 'حفلة الكنافة', 'Kunafa party']
	].map(([id, a, b, act, fx, ar, en]) => ({id, a, b, act, fx, ar: ar || 'الشارب الهارب', en: en || 'The runaway moustache'}));
	for (const f of FOODS) {
		const c = COMBOS.find((x) => x.a === f.id || x.b === f.id);
		f.with = COMBOS.filter((x) => x.a === f.id || x.b === f.id).map((x) => (x.a === f.id ? x.b : x.a));
		// every food knows a friend: a named recipe, or something with the opposite taste
		if (!f.with.length) { const sweet = f.flavors.includes('sweet'); f.with = FOODS.filter((x) => x !== f && x.cat !== f.cat && x.flavors.includes(sweet ? 'milky' : 'sweet')).slice(f.id.length % 5, f.id.length % 5 + 2).map((x) => x.id); }
		f.hint = c ? {ar: 'جرّبها مع ' + (byId[f.with[0]] ? byId[f.with[0]].ar : 'لبسة مضحكة'), en: 'Try it with ' + (byId[f.with[0]] ? byId[f.with[0]].en.toLowerCase() : 'something funny to wear')} : {ar: 'ما رأيك بـ' + byId[f.with[0]].ar + ' بعدها؟', en: 'How about ' + byId[f.with[0]].en.toLowerCase() + ' next?'};
	}
	const DATA = {FOODS, FOOD: byId, VARIANTS, STAINS, CRUMBS, COMBOS};
	if (typeof module === 'object') { module.exports = DATA; return; }
	const YF = root.YF = root.YF || {};
	Object.assign(YF, DATA);

	/* ---------- models (about one unit in radius, front towards +z) ---------- */
	const T = root.THREE, TAU = Math.PI * 2, {sin, cos, sqrt, abs, max} = Math;
	const G = {leaf: '#5d8f34', leaf2: '#7fae45', stem: '#7a4a24', bread: '#d98f3f', crust: '#b96a24', crumb: '#f8dfae', cream: '#fff3dc', dark: '#4a2210', choc: '#3b1a0c', gold: '#f5b52e', red: '#d92b26', white: '#fffaf0', mint: '#8fd0bd', teal: '#1d8c82'};
	const leaf = (k, x, y, z, s, a) => k.ball(G.leaf, [x, y, z], [s, s * 0.32, s * 0.5], {a: a || [0.4, 0, 0.6], k: 'leaf', r: 0.55});
	const fruit = (k, c, f, s, o) => k.ball(c, [0, 0, 0], s, {k: 'skin', r: 0.34, f, ...o});
	const dimple = (d) => (v) => { const r = Math.hypot(v.x, v.z); if (v.y > 0) v.y -= d * Math.exp(-r * r * 9); else v.y += d * 0.6 * Math.exp(-r * r * 14); };
	const sprinkle = (k, n, R, y, cols, size) => k.many(n, (q, i, a) => { const r = R + 0.17 * cos(i * 30); q.box(cols[i % cols.length], [cos(a) * r, sin(a) * r, y - 0.35 * abs(r - R)], [size, size * 0.42, size * 0.42], {a: [0, 0, a * 2.3], r: 0.4, round: 0.6}); });
	const citrus = (k, skin, seg, pith) => { // a half fruit, cut face to the front
		k.ball(skin, [0, 0, -0.05], [0.95, 0.95, 0.72], {k: 'citrus', r: 0.42, f: seg, warp: (v) => { if (v.z > 0.32) v.z = 0.32; }});
		k.cyl(pith, [0, 0, 0.2], 0.9, 0.88, 0.1, {a: [Math.PI / 2, 0, 0], f: seg, r: 0.6});
		for (let i = 0; i < 9; i++) { const a = i * TAU / 9, s = new T.Shape(); s.moveTo(0.1, 0); s.absarc(0, 0, 0.76, -0.27, 0.27); s.lineTo(0.1, 0); k.plate(seg, [cos(a) * 0.03, sin(a) * 0.03, 0.27], s, 0.09, {a: [0, 0, a], r: 0.16, k: 'glaze', f: seg}); }
	};
	const donut = (k, dough, glaze, cols) => {
		k.ring(dough, [0, 0, 0], 0.58, 0.36, {k: 'bread', r: 0.8, f: G.crumb, seg: 18});
		k.add(new T.TorusGeometry(0.58, 0.345, 14, 56), {c: glaze, p: [0, 0, 0.055], k: 'glaze', r: 0.16, f: G.crumb, warp: (v) => { const a = Math.atan2(v.y, v.x), r = Math.hypot(v.x, v.y); if (v.z < 0.02 + 0.05 * sin(a * 7) + 0.04 * sin(a * 3)) { const t = 0.58 + (r - 0.58) * 0.93; v.x *= t / r; v.y *= t / r; v.z = max(v.z, -0.05 + 0.05 * sin(a * 7)); } }});
		sprinkle(k, 34, 0.58, 0.4, cols, 0.075);
	};
	const cookie = (k, dough, chip, inside) => { k.ball(dough, [0, 0, 0], [0.92, 0.9, 0.24], {k: 'bread', r: 0.88, f: inside, warp: (v) => { const a = Math.atan2(v.y, v.x), w = 1 + 0.035 * sin(a * 5) + 0.02 * sin(a * 11); v.x *= w; v.y *= w; }}); k.many(13, (q, i, a, r) => q.box(chip, [cos(a) * r * 0.74, sin(a) * r * 0.74, 0.245 - 0.12 * r * r], [0.105, 0.09, 0.06], {a: [0, 0, a], r: 0.3, f: chip})); };
	const cone = (k, scoop, topping, cherry) => {
		k.add(new T.ConeGeometry(0.5, 1.35, 28, 6), {c: '#dc9a4e', p: [0, -0.42, 0], a: [Math.PI, 0, 0], k: 'bread', r: 0.85, f: G.crumb});
		for (let i = 0; i < 7; i++) for (const s of [1, -1]) k.tube('#b8722c', [0, 1, 2, 3, 4].map((j) => { const y = 0.22 - j * 0.3, r = 0.505 * (1 - j * 0.222), a = i * TAU / 7 + s * j * 0.42; return [cos(a) * r, y, sin(a) * r]; }), 0.022, {n: 10, seg: 5, r: 0.8, f: G.crumb});
		k.ball(scoop, [0, 0.52, 0], [0.62, 0.55, 0.6], {k: 'grain', f: scoop, r: 0.5, warp: (v) => { if (v.y < -0.25) { const w = 1.12 + 0.07 * sin(Math.atan2(v.z, v.x) * 7); v.x *= w; v.z *= w; v.y = -0.3 + v.y * 0.15; } }});
		k.ball(topping, [0.02, 0.86, 0.04], [0.44, 0.27, 0.42], {k: 'glaze', r: 0.18, f: topping, warp: (v) => { const a = Math.atan2(v.z, v.x); if (v.y < 0) v.y *= 1.1 + 0.8 * max(0, sin(a * 5)); }});
		if (cherry) k.ball(G.red, [0.04, 1.16, 0.05], 0.13, {k: 'skin', r: 0.2}); else k.many(9, (q, i, a, r) => q.box('#6f9a3a', [cos(a) * r * 0.34, 1.05 - r * 0.12, sin(a) * r * 0.34], [0.05, 0.04, 0.04], {a: [a, a, 0]}));
	};
	const bar = (k, c, wrap) => { for (const x of [-1, 0, 1]) for (const y of [0, 1, 2]) k.box(c, [x * 0.36, y * 0.36 - 0.02, 0], [0.18, 0.18, 0.11], {k: 'glaze', r: 0.26, f: c, round: 0.32}); k.box(c, [0, 0.34, -0.03], [0.55, 0.56, 0.08], {r: 0.3, f: c}); k.box(wrap, [0, -0.58, 0], [0.6, 0.42, 0.16], {r: 0.5, f: G.cream, round: 0.12}); k.box('#e8d6a4', [0, -0.15, 0], [0.585, 0.06, 0.15], {r: 0.25, m: 0.6}); k.ball(G.cream, [0, -0.6, 0.15], [0.27, 0.22, 0.03]); k.ball(G.gold, [0, -0.6, 0.175], [0.13, 0.13, 0.02]); };
	const cluster = (k, c, r, rows, f, o) => { for (let j = 0; j < rows; j++) for (let i = 0; i < rows - j; i++) for (const z of j < rows - 1 ? [-1, 1] : [0]) k.ball(c, [(i - (rows - 1 - j) / 2) * r * 1.75, 0.5 - j * r * 1.6, z * r * 0.6], r * (0.95 + 0.08 * sin(i * 3 + j)), {k: 'skin', r: 0.24, f, ...o}); };
	const halfRound = (r) => { const s = new T.Shape(); s.moveTo(-r, 0); s.absarc(0, 0, r, Math.PI, TAU); s.lineTo(-r, 0); return s; };

	const HAND = {
		donut: (k) => donut(k, G.dark, '#fbe9cb', [G.dark, '#6d3a1c']), pink: (k) => donut(k, G.bread, '#f57fa2', [G.gold, G.white, '#86d7d1', '#e33729']), brown: (k) => donut(k, G.bread, '#4b230f', [G.white, G.gold, '#f57fa2', '#86d7d1']),
		lemon: (k) => { citrus(k, '#f6cf1d', '#ffe768', '#fff6d2'); k.ball('#f6cf1d', [0.9, 0.05, -0.2], [0.24, 0.2, 0.2], {k: 'citrus', f: '#fff6d2'}); leaf(k, -0.55, 0.85, -0.15, 0.36); },
		orange: (k) => { citrus(k, '#f58a1a', '#ffad3c', '#fff0d0'); leaf(k, 0.2, 1.0, -0.2, 0.33); },
		clementine: (k) => { k.many(9, (q, i) => { const a = i * TAU / 9; q.ball('#fb9a22', [cos(a) * 0.36, 0.02, sin(a) * 0.36], [0.46, 0.62, 0.3], {a: [0, -a, 0], k: 'glaze', r: 0.3, f: '#ffc057'}); }); k.many(4, (q, i) => { const a = 0.8 + i * TAU / 4; q.ball('#f08316', [cos(a) * 0.62, -0.5, sin(a) * 0.62], [0.42, 0.06, 0.3], {a: [0, -a, 0.35], k: 'citrus', f: '#fff0d0'}); }); },
		banana: (k) => {
			const arc = (t, r) => { const a = -0.95 + t * 1.9; return [0.55 - cos(a) * 1.15 + 0.25, sin(a) * 1.15, r || 0]; };
			k.tube('#fbeab4', [0.02, 0.2, 0.4, 0.6, 0.8, 0.98].map((t) => arc(t)), 0.27, {n: 26, seg: 12, r: 0.6, f: '#fdf3cf', k: 'bread'}); k.ball('#fbeab4', arc(0.99), [0.26, 0.2, 0.26], {f: '#fdf3cf'});
			k.tube('#f4c81f', [0, 0.12, 0.25, 0.4, 0.5].map((t) => arc(t)), 0.315, {n: 20, seg: 6, k: 'skin', r: 0.5, f: '#fff0a8'});
			for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + 0.4, b = arc(0.5); k.tube('#f4c81f', [[b[0] + cos(a) * 0.24, b[1] - 0.05, sin(a) * 0.24], [b[0] + cos(a) * 0.5, b[1] + 0.12, sin(a) * 0.5], [b[0] + cos(a) * 0.72, b[1] - 0.18, sin(a) * 0.7], [b[0] + cos(a) * 0.74, b[1] - 0.5, sin(a) * 0.72]], 0.1, {n: 12, seg: 6, k: 'skin', f: '#fff0a8'}); }
			k.ball('#5b3a1c', arc(0), [0.1, 0.12, 0.1]);
		},
		apple: (k) => { fruit(k, '#d8262c', '#fff2cf', [0.86, 0.8, 0.86], {warp: dimple(0.28), shade: (x, y) => 1 + 0.25 * max(0, y) * max(0, x)}); k.tube(G.stem, [[0, 0.5, 0], [0.03, 0.75, 0], [0.1, 0.95, 0]], 0.045, {n: 6, seg: 6}); leaf(k, 0.33, 0.86, 0.02, 0.27); },
		tomato: (k) => { k.ball('#df3420', [0, 0, 0], [0.86, 0.7, 0.86], {k: 'skin', r: 0.2, f: '#f0705a', warp: (v) => { const w = 1 + 0.05 * cos(Math.atan2(v.z, v.x) * 5); v.x *= w; v.z *= w; dimple(0.22)(v); }}); for (let i = 0; i < 5; i++) { const a = i * TAU / 5; k.ball(G.leaf, [cos(a) * 0.25, 0.58, sin(a) * 0.25], [0.28, 0.045, 0.09], {a: [0, -a, -0.25]}); } k.cyl(G.leaf, [0, 0.68, 0], 0.05, 0.04, 0.22); },
		peach: (k) => { fruit(k, '#f7935a', '#ffd98a', [0.84, 0.82, 0.8], {r: 0.75, warp: (v) => { v.z -= 0.09 * Math.exp(-v.x * v.x * 90) * (v.z > 0 ? 1 : 0); dimple(0.2)(v); }, shade: (x, y) => 0.92 + 0.2 * max(0, -x + y * 0.4)}); leaf(k, 0.3, 0.8, 0, 0.33); k.cyl(G.stem, [0, 0.72, 0], 0.04, 0.04, 0.2); },
		apricot: (k) => { fruit(k, '#f6a13a', '#ffce73', [0.8, 0.84, 0.76], {r: 0.7, warp: (v) => { v.z -= 0.11 * Math.exp(-v.x * v.x * 70) * (v.z > 0 ? 1 : 0); }}); k.ball('#8a5327', [0, 0.82, 0], [0.07, 0.06, 0.07]); },
		mango: (k) => { k.ball('#f3b02c', [0, 0, 0], [0.72, 0.95, 0.5], {k: 'skin', r: 0.35, f: '#ffc93f', a: [0, 0, -0.25], warp: (v) => { v.x += 0.22 * v.y * v.y; }, shade: (x, y) => 1 - 0.2 * max(0, y)}); k.ball('#e0592f', [0.33, 0.35, 0.02], [0.44, 0.52, 0.47], {k: 'skin', r: 0.35, f: '#ffc93f', a: [0, 0, -0.3]}); for (let x = -1; x < 2; x++) for (let y = -1; y < 3; y++) k.box('#ffc42e', [x * 0.24 - 0.1, y * 0.24 - 0.15, 0.4], [0.095, 0.095, 0.12], {r: 0.25, k: 'glaze', f: '#ffd25a'}); k.cyl(G.stem, [0.38, 0.9, 0], 0.045, 0.035, 0.18, {a: [0, 0, -0.4]}); },
		pear: (k) => { k.lathe('#b9c84a', [0, 0, 0], [[0, -0.8], [0.42, -0.76], [0.7, -0.45], [0.7, -0.15], [0.5, 0.2], [0.33, 0.5], [0.24, 0.74], [0, 0.84]], {k: 'skin', r: 0.4, f: '#fbf5d6'}); k.tube(G.stem, [[0, 0.78, 0], [0.03, 0.95, 0], [0.12, 1.08, 0]], 0.04, {n: 6, seg: 6}); leaf(k, 0.3, 0.93, 0, 0.24); },
		pineapple: (k) => { k.lathe('#e6a52a', [0, -0.15, 0], [[0, -0.75], [0.45, -0.72], [0.6, -0.4], [0.62, 0], [0.56, 0.38], [0.4, 0.62], [0, 0.66]], {k: 'plain', r: 0.6, f: '#ffe27a'}); for (let j = 0; j < 7; j++) for (let i = 0; i < 11; i++) { const a = (i + (j % 2) / 2) * TAU / 11, y = -0.72 + j * 0.2, r = 0.62 * sqrt(max(0.1, 1 - ((y + 0.15) / 0.86) ** 2 * 0.62)); k.dot('#c97f1c', [cos(a) * r, y, sin(a) * r], [0.12, 0.1, 0.07], {a: [0, Math.PI / 2 - a, 0], r: 0.55, f: '#ffe27a'}); } k.many(12, (q, i, a, r) => q.ball(G.leaf2, [cos(a) * r * 0.2, 0.72 + 0.2 * (1 - r), sin(a) * r * 0.2], [0.07, 0.42 - 0.12 * r, 0.03], {a: [sin(a) * r * 0.8, -a, -cos(a) * r * 0.8], k: 'leaf'})); },
		pomegranate: (k) => { k.ball('#c0283a', [0, 0, 0], [0.84, 0.8, 0.8], {k: 'skin', r: 0.38, f: '#fbe3c0', warp: (v) => { if (v.z > 0.45 && Math.hypot(v.x + 0.08, v.y) < 0.62) v.z = 0.45; }}); k.many(34, (q, i, a, r) => q.dot(i % 5 ? '#b3122d' : '#e0405a', [cos(a) * r * 0.5 - 0.08, sin(a) * r * 0.5, 0.45], [0.075, 0.09, 0.08], {r: 0.1, a: [0, 0, a]})); for (let i = 0; i < 6; i++) { const a = i * TAU / 6; k.ball('#b8462f', [cos(a) * 0.14, 0.86, sin(a) * 0.14], [0.05, 0.16, 0.08], {a: [sin(a) * 0.5, -a, -cos(a) * 0.5]}); } },
		date: (k) => { k.ball('#6b2f12', [0, 0, 0], [0.52, 0.92, 0.5], {k: 'crumb', r: 0.2, f: '#a8652c', a: [0, 0, 0.35]}); k.ball('#c79a55', [-0.3, 0.86, 0], [0.13, 0.08, 0.13], {a: [0, 0, 0.35]}); k.ball('#d7a868', [0.1, 0.05, 0.44], [0.09, 0.42, 0.08], {a: [0, 0, 0.35], r: 0.5}); },
		fig: (k) => { k.lathe('#5d3560', [-0.25, 0, -0.1], [[0, -0.75], [0.45, -0.68], [0.64, -0.35], [0.55, 0.05], [0.28, 0.45], [0.1, 0.72], [0, 0.8]], {k: 'skin', f: '#f3b7a0', r: 0.6}); k.ball('#f6e3bb', [0.42, -0.25, 0.2], [0.52, 0.56, 0.2], {f: '#f3b7a0'}); k.ball('#d9546a', [0.42, -0.25, 0.3], [0.4, 0.44, 0.15], {k: 'grain', f: '#f7c77e', r: 0.3}); },
		berry: (k) => { k.lathe('#da2233', [0, 0, 0], [[0, -0.88], [0.18, -0.78], [0.5, -0.32], [0.68, 0.15], [0.62, 0.5], [0.35, 0.64], [0, 0.66]], {k: 'skin', r: 0.24, f: '#ffd9cf'}); for (let j = 0; j < 6; j++) for (let i = 0; i < 9; i++) { const a = (i + (j % 2) / 2) * TAU / 9, y = -0.6 + j * 0.21, r = [0.32, 0.47, 0.6, 0.685, 0.69, 0.64][j]; k.dot('#ffd267', [cos(a) * r, y, sin(a) * r], [0.03, 0.05, 0.03]); } for (let i = 0; i < 7; i++) { const a = i * TAU / 7; k.ball(G.leaf, [cos(a) * 0.3, 0.68, sin(a) * 0.3], [0.3, 0.05, 0.12], {a: [0, -a, 0.18], k: 'leaf'}); } k.cyl(G.leaf, [0, 0.82, 0], 0.05, 0.04, 0.26); },
		raspberry: (k) => { for (let j = 0; j < 6; j++) { const y = 0.45 - j * 0.22, r = [0.5, 0.58, 0.55, 0.45, 0.31, 0.13][j], n = [9, 10, 10, 8, 6, 3][j]; for (let i = 0; i < n; i++) { const a = (i + (j % 2) / 2) * TAU / n; k.dot('#cf2351', [cos(a) * r, y, sin(a) * r], 0.17, {r: 0.32, f: '#f3879f'}); } } k.ball('#cf2351', [0, 0, 0], [0.5, 0.62, 0.5], {f: '#f3879f'}); for (let i = 0; i < 5; i++) { const a = i * TAU / 5; k.ball(G.leaf2, [cos(a) * 0.25, 0.66, sin(a) * 0.25], [0.28, 0.045, 0.1], {a: [0, -a, 0.2]}); } },
		blueberry: (k) => { [[-0.42, -0.25, 0.1], [0.42, -0.28, 0.05], [0, 0.38, 0], [0.02, -0.3, 0.5]].forEach(([x, y, z], i) => { k.ball('#3d4f96', [x, y, z], 0.46, {k: 'crumb', r: 0.62, f: '#a99ad6'}); k.ring('#2b3770', [x, y + 0.33, z + 0.3], 0.12, 0.045, {a: [-0.8, 0, 0], arc: TAU, r: 0.7, f: '#a99ad6'}); }); leaf(k, 0.35, 0.82, 0, 0.32); },
		grapes: (k) => { cluster(k, '#6b3b8c', 0.27, 4, '#c9b1dd'); k.tube(G.stem, [[0, 0.6, 0], [0, 0.85, 0], [0.12, 1.05, 0]], 0.045, {n: 6, seg: 6}); leaf(k, -0.32, 0.86, 0.1, 0.36, [0.7, 0, -0.4]); },
		cherry: (k) => { for (const s of [-1, 1]) { k.ball('#b8142a', [s * 0.42, -0.4, 0], 0.46, {k: 'skin', r: 0.13, f: '#f3808c', warp: dimple(0.12)}); k.tube('#6e9a35', [[s * 0.42, 0, 0], [s * 0.3, 0.45, 0], [0, 0.95, 0]], 0.03, {n: 10, seg: 6}); } leaf(k, 0.28, 0.92, 0, 0.33); },
		kiwi: (k) => { k.ball('#87633a', [0, 0, -0.1], [0.9, 0.84, 0.7], {k: 'crumb', r: 0.98, f: '#a8cf4a', warp: (v) => { if (v.z > 0.3) v.z = 0.3; }}); k.cyl('#93c03a', [0, 0, 0.16], 0.82, 0.8, 0.1, {a: [Math.PI / 2, 0, 0], k: 'glaze', r: 0.2, f: '#a8cf4a', s: [1, 1, 0.93]}); k.ball('#f3f1c8', [0, 0, 0.2], [0.27, 0.22, 0.05], {r: 0.4}); for (let i = 0; i < 22; i++) { const a = i * TAU / 22; k.dot('#1f1a12', [cos(a) * (0.42 + 0.05 * (i % 2)), sin(a) * (0.37 + 0.05 * (i % 2)), 0.215], [0.055, 0.022, 0.02], {a: [0, 0, a], r: 0.2}); } },
		melon: (k) => { const s = [[1, '#2f7a37', -0.0, 0.42], [0.93, '#dff0b8', 0, 0.44], [0.86, '#ee4a4e', 0, 0.46]]; for (const [r, c, y, h] of s) k.plate(c, [0, 0.42 + y, 0], halfRound(r), h, {k: r === 0.86 ? 'crumb' : 'skin', r: 0.35, f: '#ff7d7b', bevel: 0.03}); for (const z of [-0.235, 0.235]) k.many(9, (q, i) => { const a = Math.PI + 0.35 + (i % 5) * 0.61, r = i < 5 ? 0.62 : 0.34; q.dot('#2a1512', [cos(a) * r, 0.42 + sin(a) * r, z], [0.036, 0.06, 0.025], {a: [0, 0, a + 1.57], r: 0.2}); }); },
		avocado: (k) => { k.ball('#3d5526', [0, -0.05, -0.12], [0.72, 0.95, 0.5], {k: 'citrus', r: 0.7, f: '#dbe58a', warp: (v) => { const w = v.y > 0 ? 1 - 0.32 * v.y : 1; v.x *= w; if (v.z > 0.3) v.z = 0.3; }}); k.ball('#b9cf62', [0, -0.05, 0.02], [0.65, 0.88, 0.09], {warp: (v) => { if (v.y > 0) v.x *= 1 - 0.32 * v.y; }, r: 0.45, f: '#dbe58a'}); k.ball('#e8eda6', [0, -0.08, 0.06], [0.54, 0.74, 0.07], {warp: (v) => { if (v.y > 0) v.x *= 1 - 0.32 * v.y; }, r: 0.4, f: '#eef0b4'}); k.ball('#7a451f', [0, -0.27, 0.12], [0.31, 0.31, 0.24], {k: 'wood', r: 0.35}); },
		cucumber: (k) => { k.tube('#4d8a36', [[-0.28, -1, 0], [-0.08, -0.4, 0.03], [0, 0.2, 0.03], [-0.08, 0.72, 0]], 0.34, {n: 24, seg: 14, k: 'skin', r: 0.4, f: '#dcefae'}); k.cyl('#d6eaa2', [-0.09, 0.75, 0], 0.32, 0.31, 0.06, {a: [0, 0, 0.12], f: '#e6f3c2', r: 0.35}); k.many(10, (q, i, a, r) => q.dot('#f3f6cf', [-0.09 + cos(a) * r * 0.2, 0.79, sin(a) * r * 0.2], [0.02, 0.015, 0.045], {a: [0, -a, 0]})); k.many(22, (q, i) => q.dot('#6ea94c', [0.33 * cos(i * 2.4) - 0.08, -0.85 + i * 0.07, 0.34 * abs(sin(i * 2.4))], 0.035)); k.ball('#3d7029', [-0.29, -1, 0], [0.32, 0.18, 0.32], {f: '#dcefae'}); },
		carrot: (k) => { k.lathe('#ef7b22', [0, 0, 0], [[0, -1.05], [0.08, -0.98], [0.2, -0.55], [0.32, -0.05], [0.41, 0.35], [0.36, 0.52], [0, 0.55]], {k: 'crumb', r: 0.55, f: '#ffb04f'}); for (let i = 0; i < 6; i++) k.ring('#cf5f12', [0, -0.75 + i * 0.21, 0], 0.15 + 0.044 * i, 0.014, {a: [1.57, 0, i], arc: 2.2 + (i % 3)}); k.many(9, (q, i, a, r) => q.ball(i % 2 ? G.leaf : G.leaf2, [cos(a) * r * 0.22, 0.83, sin(a) * r * 0.2], [0.08, 0.36, 0.06], {a: [sin(a) * r * 0.7, 0, -cos(a) * r * 0.75], k: 'leaf'})); },
		corn: (k) => { k.lathe('#f3c238', [0, 0, 0], [[0, -0.85], [0.3, -0.8], [0.38, -0.3], [0.33, 0.45], [0.16, 0.9], [0, 0.98]], {f: '#fff2bd'}); for (let j = 0; j < 14; j++) for (let i = 0; i < 12; i++) { const a = i * TAU / 12, y = -0.72 + j * 0.117, r = j < 4 ? 0.36 : 0.385 - (j - 4) * 0.0215; k.dot(['#ffd24a', '#f8bd2b', '#ffdf73'][(i * 7 + j * 3) % 3], [cos(a) * r, y, sin(a) * r], [0.1, 0.066, 0.08], {a: [0, Math.PI / 2 - a, 0], r: 0.22, f: '#fff2bd'}); } for (const s of [-1, 1, 0]) k.ball(s ? '#8fbd55' : '#7aa745', [s * 0.36, -0.55, s ? 0.05 : -0.32], [0.2, 0.62, 0.1], {a: [s ? 0 : -0.3, 0, -s * 0.38], k: 'leaf'}); },
		mushroom: (k) => { k.lathe('#f7ead2', [0, 0, 0], [[0, -0.85], [0.26, -0.82], [0.3, -0.6], [0.22, -0.2], [0.3, 0.1], [0, 0.12]], {k: 'crumb', f: '#fff8e8'}); k.lathe('#b8743c', [0, 0, 0], [[0, 0.02], [0.6, -0.02], [0.8, 0.06], [0.8, 0.22], [0.6, 0.55], [0.3, 0.74], [0, 0.8]], {k: 'crumb', r: 0.6, f: '#fff3dc'}); for (let i = 0; i < 26; i++) { const a = i * TAU / 26; k.box('#e4cba4', [cos(a) * 0.47, 0.01, sin(a) * 0.47], [0.2, 0.05, 0.012], {a: [0, -a, 0]}); } k.many(9, (q, i, a, r) => q.ball('#f3dcb6', [cos(a) * r * 0.6, 0.77 - r * r * 0.4, sin(a) * r * 0.6], [0.09, 0.03, 0.09])); },
		broccoli: (k) => { k.lathe('#a8c66b', [0, 0, 0], [[0, -0.95], [0.24, -0.92], [0.22, -0.4], [0.36, 0], [0, 0.1]], {f: '#dbe9ad'}); k.many(5, (q, i, a) => q.tube('#a8c66b', [[0, -0.35, 0], [cos(a) * 0.25, -0.05, sin(a) * 0.25], [cos(a) * 0.45, 0.25, sin(a) * 0.42]], 0.12, {n: 8, seg: 7, f: '#dbe9ad'})); const heads = [[0, 0.5, 0, 0.48], ...[0, 1, 2, 3, 4, 5].map((i) => [cos(i * 1.047) * 0.5, 0.24, sin(i * 1.047) * 0.44, 0.36])]; for (const [x, y, z, r] of heads) { k.ball('#3f7a2c', [x, y, z], r * 0.92, {k: 'crumb', r: 0.95, f: '#9cc063'}); k.many(24, (q, i, a) => { const t = 1 - i / 24 * 1.1, s = sqrt(max(0, 1 - t * t)); q.dot(i % 3 ? '#4a8a33' : '#5da03f', [x + cos(a) * s * r, y + t * r, z + sin(a) * s * r], r * 0.24, {r: 0.95, f: '#9cc063'}); }); } },
		sweetpotato: (k) => { k.ball('#b9563a', [0, -0.1, -0.06], [0.58, 0.95, 0.5], {k: 'char', r: 0.85, f: '#f79a3c', a: [0, 0, 0.2]}); k.ball('#f58a2c', [0, -0.05, 0.36], [0.33, 0.68, 0.18], {k: 'crumb', r: 0.5, f: '#ffb15c', a: [0, 0, 0.2]}); k.box('#ffe9a6', [-0.02, 0.1, 0.55], [0.15, 0.12, 0.06], {r: 0.2, a: [0, 0, 0.3]}); },
		cookie: (k) => cookie(k, '#d18f48', G.choc, '#eab974'), dark: (k) => cookie(k, '#5a2e18', G.cream, '#7c4527'),
		biscuit: (k) => { k.cyl('#e2a95a', [0, 0, 0], 0.9, 0.9, 0.24, {a: [1.5708, 0, 0], k: 'bread', r: 0.85, f: '#f5d696', seg: 40}); for (let i = 0; i < 22; i++) { const a = i * TAU / 22; k.ball('#d3933f', [cos(a) * 0.88, sin(a) * 0.88, 0], [0.1, 0.1, 0.12], {k: 'bread', f: '#f5d696', r: 0.85}); } k.ring('#c98a3a', [0, 0, 0.12], 0.66, 0.022, {f: '#f5d696'}); for (const [x, y, r] of [[-0.28, 0.25, 0.14], [0.26, 0.05, 0.2], [-0.12, -0.32, 0.11], [0.3, 0.42, 0.08]]) k.ring('#c98a3a', [x, y, 0.12], r, 0.024, {f: '#f5d696'}); },
		choc: (k) => bar(k, '#4a2110', '#d8432f'), ivory: (k) => bar(k, '#fdeecb', '#169c96'),
		ice: (k) => cone(k, '#f8a9b8', '#5a2a14', true), pistachio: (k) => cone(k, '#a9cc77', '#fff3d6', false),
		pizza: (k) => { const s = new T.Shape(); s.moveTo(0, -1); s.lineTo(0.7, 0.55); s.quadraticCurveTo(0, 0.82, -0.7, 0.55); s.lineTo(0, -1); k.plate('#e5a552', [0, 0, -0.06], s, 0.16, {k: 'bread', f: G.crumb, r: 0.85}); const c = new T.Shape(); c.moveTo(0, -0.86); c.lineTo(0.6, 0.48); c.quadraticCurveTo(0, 0.7, -0.6, 0.48); c.lineTo(0, -0.86); k.plate('#f7c653', [0, 0, 0.05], c, 0.12, {k: 'char', f: '#ffe39a', r: 0.35}); k.tube('#d08a3a', [[-0.72, 0.56, 0.02], [-0.35, 0.7, 0.04], [0, 0.74, 0.05], [0.35, 0.7, 0.04], [0.72, 0.56, 0.02]], 0.14, {k: 'char', f: G.crumb, r: 0.85}); for (const [x, y] of [[-0.25, 0.3], [0.25, 0.22], [0, -0.2]]) k.cyl('#d4402a', [x, y, 0.12], 0.17, 0.16, 0.07, {a: [1.57, 0, 0], r: 0.35, f: '#f0705a'}); for (const [x, y, a] of [[0.02, 0.45, 0.4], [-0.12, 0.02, 1.4], [0.16, -0.03, 2.4]]) k.ball(G.leaf, [x, y, 0.15], [0.13, 0.065, 0.025], {a: [0, 0, a], k: 'leaf'}); k.ring('#2f2a33', [0.02, -0.5, 0.13], 0.07, 0.035); },
		bun: (k) => { k.ball('#d88c39', [0, 0, 0], [0.92, 0.62, 0.72], {k: 'bread', r: 0.6, f: '#fff0cf', warp: (v) => { if (v.y < -0.3) v.y = -0.3 + (v.y + 0.3) * 0.3; v.y -= 0.1 * Math.exp(-v.x * v.x * 60) * (v.y > 0 ? 1 : 0); }}); k.many(26, (q, i, a, r) => q.dot('#fff2d0', [cos(a) * r * 0.75, 0.61 * sqrt(max(0, 1 - r * r * 0.68)), sin(a) * r * 0.55], [0.045, 0.02, 0.028], {a: [0, a, 0]})); },
		egg: (k) => { k.ball('#fffdf5', [0, 0, 0], [0.95, 0.85, 0.13], {r: 0.3, f: '#fffdf5', warp: (v) => { const a = Math.atan2(v.y, v.x), w = 1 + 0.1 * sin(a * 3 + 1) + 0.06 * sin(a * 5); v.x *= w; v.y *= w; }, shade: (x, y) => (Math.hypot(x, y) > 0.9 ? 0.86 : 1)}); k.ball('#fbab17', [0.05, 0.05, 0.1], [0.37, 0.37, 0.22], {r: 0.12, f: '#ffc447'}); k.many(8, (q, i, a, r) => q.dot('#3a3128', [cos(a) * r * 0.7, sin(a) * r * 0.6, 0.14], 0.015)); },
		burger: (k) => { k.lathe('#d98c39', [0, 0, 0], [[0, -0.72], [0.72, -0.7], [0.84, -0.55], [0.8, -0.4], [0, -0.38]], {k: 'bread', f: '#fbe3b2', r: 0.7}); k.lathe('#5b3018', [0, 0, 0], [[0, -0.4], [0.8, -0.4], [0.89, -0.28], [0.8, -0.14], [0, -0.13]], {k: 'crumb', f: '#8a4f2f', r: 0.8}); k.box('#ffb92e', [0, -0.1, 0], [0.68, 0.035, 0.68], {a: [0, 0.6, 0], r: 0.35, warp: (v) => { v.y -= 0.25 * max(0, Math.hypot(v.x, v.z) - 1) * 10; }}); k.lathe('#dd3a25', [0, 0, 0], [[0, -0.06], [0.78, -0.06], [0.8, 0.02], [0, 0.03]], {r: 0.3, f: '#f0705a'}); k.add(new T.CylinderGeometry(0.92, 0.92, 0.05, 60, 1), {c: '#7fb542', p: [0, 0.07, 0], f: '#c6e08c', r: 0.45, warp: (v) => { const a = Math.atan2(v.z, v.x), r = Math.hypot(v.x, v.z); v.y += 0.06 * sin(a * 11) * r; }}); k.lathe('#dd9540', [0, 0, 0], [[0, 0.1], [0.82, 0.1], [0.88, 0.22], [0.78, 0.5], [0.48, 0.74], [0, 0.82]], {k: 'bread', f: '#fbe3b2', r: 0.5}); k.many(24, (q, i, a, r) => q.dot('#fff2d0', [cos(a) * r * 0.66, 0.82 - 0.36 * r * r, sin(a) * r * 0.66], [0.055, 0.025, 0.035], {a: [0, a, 0]})); },
		stack: (k) => { for (let i = 0; i < 4; i++) k.lathe(i % 2 ? '#d99343' : '#e3a04e', [0.03 * sin(i * 3), i * 0.25 - 0.5, 0.03 * cos(i * 4)], [[0, -0.1], [0.78, -0.1], [0.87, 0], [0.8, 0.1], [0, 0.11]], {k: 'char', f: '#ffe9b8', r: 0.75}); k.add(new T.SphereGeometry(1, 40, 14), {c: '#c9761a', p: [0, 0.35, 0], s: [0.62, 0.07, 0.62], r: 0.08, f: '#eba53a', warp: (v) => { const a = Math.atan2(v.z, v.x), h = max(0, sin(a * 3 + 1)); v.x *= 1 + 0.35 * h; v.z *= 1 + 0.35 * h; if (h > 0.6 && Math.hypot(v.x, v.z) > 1.15) v.y -= 4 * h; }}); k.box('#ffe58f', [0.02, 0.46, 0], [0.19, 0.08, 0.19], {a: [0, 0.4, 0], r: 0.25}); k.ball('#da2233', [-0.32, 0.5, 0.25], [0.15, 0.17, 0.15], {k: 'skin', r: 0.25}); },
		cheese: (k) => { const s = new T.Shape(); s.moveTo(-0.95, -0.5); s.lineTo(0.95, -0.5); s.lineTo(0.95, 0.05); s.lineTo(-0.95, 0.55); s.lineTo(-0.95, -0.5); for (const [x, y, r] of [[-0.45, -0.12, 0.2], [0.15, -0.22, 0.14], [0.6, -0.12, 0.11], [-0.05, 0.12, 0.1], [-0.72, 0.28, 0.08]]) { const h = new T.Path(); h.absellipse(x, y, r, r * 0.92, 0, TAU); s.holes.push(h); } k.plate('#fbc53a', [0, 0, 0], s, 0.7, {k: 'crumb', r: 0.42, f: '#ffde7d', bevel: 0.05}); k.box('#e99a1f', [0, -0.02, -0.28], [0.88, 0.46, 0.06], {f: '#ffde7d', warp: (v) => { if (v.y > 0) v.y *= 0.55 - v.x * 0.45 + 0.4; }}); },
		falafel: (k) => { k.ball('#8a4f22', [0, 0, 0], [0.82, 0.74, 0.76], {k: 'char', r: 0.96, f: '#8fae4e'}); k.many(60, (q, i, a) => { const t = 1 - i / 30, s = sqrt(max(0, 1 - t * t)); q.dot(['#a5642c', '#7a4119', '#b87838'][i % 3], [cos(a) * s * 0.8, t * 0.72, sin(a) * s * 0.74], 0.075 + 0.02 * (i % 3), {r: 0.95, f: '#8fae4e'}); }); k.many(9, (q, i, a, r) => q.dot('#fbe7bd', [cos(a) * r * 0.5, 0.74 - r * r * 0.18, sin(a) * r * 0.45 + 0.1], [0.05, 0.02, 0.03])); },
		manousheh: (k) => { k.cyl('#e4ad61', [0, 0, 0], 0.93, 0.93, 0.13, {a: [1.5708, 0, 0], k: 'char', r: 0.85, f: G.crumb, seg: 40}); k.ring('#dca052', [0, 0, 0.03], 0.86, 0.1, {k: 'char', f: G.crumb, r: 0.85}); k.cyl('#5c6a26', [0, 0, 0.05], 0.8, 0.78, 0.08, {a: [1.5708, 0, 0], k: 'grain', f: '#8a8a35', r: 0.4, seg: 36}); k.many(46, (q, i, a, r) => q.dot(i % 3 ? '#fbeac4' : '#a33b26', [cos(a) * r * 0.74, sin(a) * r * 0.74, 0.1], [0.028, 0.018, 0.012], {a: [0, 0, a]})); },
		musakhan: (k) => { k.tube('#e2b06b', [[-0.42, -0.9, 0], [-0.14, -0.3, 0], [0.12, 0.3, 0], [0.3, 0.72, 0]], 0.36, {n: 20, seg: 16, k: 'char', f: '#f6d9a0', r: 0.85}); k.ball('#9a2a3e', [0.32, 0.78, 0], [0.32, 0.14, 0.32], {a: [0, 0, -0.38], k: 'grain', f: '#e9b27a', r: 0.35}); k.many(12, (q, i, a, r) => q.dot(['#f3dcb2', '#7f1f36', '#d9a35c'][i % 3], [0.34 + cos(a) * r * 0.24, 0.89 - cos(a) * r * 0.1, sin(a) * r * 0.24], [0.075, 0.045, 0.05], {a: [0, a, 0], r: 0.4})); k.tube(G.white, [[-0.62, -0.62, 0.25], [-0.25, -0.62, 0.45], [0.18, -0.62, 0.2]], 0.05, {n: 12, seg: 6}); },
		qatayef: (k) => { const s = new T.Shape(); s.moveTo(-0.9, 0.1); s.absarc(0, 0.1, 0.9, Math.PI, TAU); s.quadraticCurveTo(0, 0.42, -0.9, 0.1); k.plate('#c77d30', [0, 0.15, 0], s, 0.52, {k: 'char', f: '#fff0cf', r: 0.4, bevel: 0.22}); k.ball('#fff6df', [0, 0.32, 0], [0.7, 0.16, 0.2], {k: 'crumb', f: '#fff6df', r: 0.5}); k.many(24, (q, i, a, r) => q.box(i % 3 ? '#7ea23e' : '#5f8430', [cos(a) * r * 0.6, 0.46, sin(a) * r * 0.16], [0.05, 0.035, 0.035], {a: [a, a, a]})); },
		maamoul: (k) => { k.lathe('#e7bd78', [0, 0, 0], [[0, -0.5], [0.7, -0.5], [0.86, -0.36], [0.82, -0.05], [0.58, 0.36], [0.25, 0.54], [0, 0.58]], {k: 'bread', r: 0.92, f: '#8a4a22', shade: () => 1.05}); for (let j = 0; j < 3; j++) for (let i = 0; i < 12 - j * 3; i++) { const n = 12 - j * 3, a = i * TAU / n; k.ball('#f0cb8d', [cos(a) * [0.8, 0.6, 0.34][j], [0.02, 0.32, 0.5][j], sin(a) * [0.8, 0.6, 0.34][j]], [0.05, 0.14, 0.05], {a: [sin(a) * [0.5, 0.8, 1.2][j], 0, -cos(a) * [0.5, 0.8, 1.2][j]], f: '#8a4a22', r: 0.9}); } k.many(40, (q, i, a, r) => q.dot('#ffffff', [cos(a) * r * 0.7, 0.59 - 0.5 * r * r, sin(a) * r * 0.7], [0.05, 0.02, 0.05], {r: 1})); },
		sambousek: (k) => { const s = new T.Shape(); s.moveTo(0, 0.85); s.quadraticCurveTo(0.12, 0.8, 0.9, -0.52); s.quadraticCurveTo(0, -0.78, -0.9, -0.52); s.quadraticCurveTo(-0.12, 0.8, 0, 0.85); k.plate('#db9440', [0, 0, 0], s, 0.42, {k: 'char', f: '#fff3d4', r: 0.6, bevel: 0.19}); for (let i = 0; i < 11; i++) k.ball('#e8a955', [-0.82 + i * 0.165, -0.62 - 0.06 * sin(i / 10 * 3.14), 0], [0.085, 0.1, 0.09], {a: [0, 0, 0.5], k: 'bread', f: '#fff3d4'}); },
		honeytoast: (k) => { const s = new T.Shape(); s.moveTo(-0.66, -0.8); s.lineTo(0.66, -0.8); s.lineTo(0.68, 0.3); s.bezierCurveTo(1.0, 0.55, 0.75, 0.9, 0.35, 0.84); s.lineTo(-0.35, 0.84); s.bezierCurveTo(-0.75, 0.9, -1.0, 0.55, -0.68, 0.3); s.lineTo(-0.66, -0.8); k.plate('#c07b34', [0, 0, -0.02], s, 0.3, {k: 'bread', f: G.crumb, r: 0.9}); k.plate('#f1c987', [0, 0, 0.08], s, 0.16, {s: [0.88, 0.88, 1], k: 'char', f: G.crumb, r: 0.85}); k.add(new T.SphereGeometry(1, 36, 12), {c: '#e39a1e', p: [0, 0.05, 0.16], s: [0.5, 0.52, 0.06], r: 0.07, f: '#f7bf4f', warp: (v) => { const a = Math.atan2(v.y, v.x), w = 1 + 0.18 * sin(a * 3) + 0.12 * sin(a * 5 + 1); v.x *= w; v.y *= w * (v.y < 0 ? 1.12 : 1); }}); },
		popcorn: (k) => { for (let i = 0; i < 10; i++) { const a = i * TAU / 10; k.add(new T.CylinderGeometry(0.62, 0.45, 1.05, 4, 1, false, a, TAU / 10), {c: i % 2 ? '#e2453a' : '#fff8ea', p: [0, -0.42, 0], r: 0.6}); } k.many(30, (q, i, a, r) => { const x = cos(a) * r * 0.58, z = sin(a) * r * 0.58, y = 0.32 - r * r * 0.25 + 0.16 * (i % 3); for (let j = 0; j < 4; j++) q.dot(j ? '#fffaf0' : '#f6cf74', [x + 0.09 * cos(j * 2.1 + i), y + 0.06 * sin(j * 1.7), z + 0.09 * sin(j * 2.1 + i)], 0.115, {r: 0.9, f: '#fffaf0'}); }); },
		pretzel: (k) => { k.tube('#a85c22', [[-0.12, -0.72, 0.1], [0.42, -0.1, 0.12], [0.82, 0.4, 0], [0.55, 0.78, 0], [0.08, 0.5, 0], [0, 0.25, 0], [-0.08, 0.5, 0], [-0.55, 0.78, 0], [-0.82, 0.4, 0], [-0.42, -0.1, -0.02], [0.12, -0.72, -0.02]].map(([x, y, z]) => [x * 1.05, y, z]), 0.165, {n: 90, seg: 12, k: 'bread', f: '#fbe3b2', r: 0.4}); k.tube('#a85c22', [[-0.72, 0.1, 0], [-0.5, -0.45, 0], [0, -0.68, 0], [0.5, -0.45, 0], [0.72, 0.1, 0]], 0.17, {n: 30, seg: 12, k: 'bread', f: '#fbe3b2', r: 0.4}); k.many(20, (q, i) => { const a = i * TAU / 20; q.box('#ffffff', [cos(a) * 0.7, sin(a) * 0.62 + 0.05, 0.17], 0.03, {a: [i, i, 0], r: 0.3}); }); },
		croissant: (k) => { for (let i = -4; i <= 4; i++) { const a = i * 0.31, r = 0.4 - 0.055 * abs(i); k.ball(i % 2 ? '#d38a35' : '#dd9a45', [sin(a) * 0.95, cos(a) * 0.75 - 0.55, 0], [0.19, r, r * 0.95], {a: [0, 0, -a + 0.18], k: 'bread', f: '#ffeec2', r: 0.45}); } },
		waffle: (k) => { k.slab('#dc9a46', [0, 0, 0], [1.6, 1.6, 0.2], 0.16, {k: 'bread', f: '#ffe7b0', r: 0.75}); for (let i = 0; i < 5; i++) { const p = -0.68 + i * 0.34; k.slab('#cc8433', [p, 0, 0.13], [0.09, 1.55, 0.13], 0.04, {f: '#ffe7b0', k: 'bread'}); k.slab('#cc8433', [0, p, 0.13], [1.55, 0.09, 0.13], 0.04, {f: '#ffe7b0', k: 'bread'}); } k.ball('#d2811c', [0.05, 0.1, 0.17], [0.5, 0.42, 0.05], {r: 0.07}); k.ball('#fff4d8', [0, 0.12, 0.27], [0.27, 0.24, 0.17], {k: 'crumb', r: 0.4}); k.ball('#3d4f96', [0.2, 0.0, 0.33], 0.1, {r: 0.5}); k.ball('#da2233', [-0.12, 0.2, 0.42], [0.1, 0.12, 0.1], {r: 0.25}); },
		popsicle: (k) => { k.slab('#ef3f55', [0, 0.45, 0], [0.86, 0.68, 0.36], 0.18, {k: 'glaze', r: 0.18, f: '#ff8b94'}); k.slab('#ffb13a', [0, 0.07, 0], [0.88, 0.62, 0.37], 0.12, {k: 'glaze', r: 0.18, f: '#ffd27d'}); k.slab('#8cc63f', [0, -0.27, 0], [0.86, 0.46, 0.36], 0.14, {k: 'glaze', r: 0.18, f: '#c5e58f'}); k.slab('#e8c48e', [0, -0.78, 0], [0.2, 0.75, 0.09], 0.045, {k: 'wood', r: 0.8}); k.ball('#e33b47', [0.16, 0.5, 0.17], [0.13, 0.15, 0.03], {r: 0.3}); }
	};
	/* bowls: [bowl colour, contents colour, second colour, surface, roughness, topping] */
	const BOWL = {
		hummus: ['#f2e6cf', '#e6c98f', '#e6c98f', 'glaze', 0.55, (k) => { k.ring('#d9b878', [0, 0.36, 0], 0.4, 0.09, {a: [1.57, 0, 0], r: 0.5}); k.ball('#b8901f', [0, 0.33, 0], [0.34, 0.05, 0.34], {r: 0.06}); k.many(6, (q, i, a) => q.ball('#e0b769', [cos(a) * 0.18, 0.4, sin(a) * 0.18], 0.09)); k.many(20, (q, i, a, r) => q.dot('#b8371f', [cos(a) * r * 0.62, 0.41, sin(a) * r * 0.62], 0.02)); leaf(k, 0.3, 0.45, 0.2, 0.13); }],
		tabbouleh: ['#e8f0e2', '#4d8a35', '#d23b28', 'grain', 0.7, (k) => k.many(44, (q, i, a, r) => q.box(['#4f9238', '#6fae48', '#d8402c', '#f3e6b8'][i % 4], [cos(a) * r * 0.6, 0.52 - 0.18 * r * r, sin(a) * r * 0.6], [0.08, 0.035, 0.05], {a: [a, a * 2, a], r: 0.6}))],
		labneh: ['#cfe3e8', '#fffaf0', '#fffaf0', 'glaze', 0.45, (k) => { k.ring('#fffaf0', [0, 0.37, 0], 0.38, 0.1, {a: [1.57, 0, 0], r: 0.4}); k.ball('#a9b13c', [0, 0.35, 0], [0.32, 0.05, 0.32], {r: 0.05}); for (const [x, z] of [[0.45, 0.3], [-0.4, 0.38], [-0.2, -0.4]]) k.ball('#4c5a22', [x, 0.44, z], [0.12, 0.1, 0.1], {r: 0.25}); }],
		lentil: ['#dd7a3c', '#eda53a', '#eda53a', 'glaze', 0.2, (k) => { k.tube('#fff3dc', [[-0.3, 0.34, 0.1], [0, 0.34, 0.3], [0.3, 0.34, 0], [0, 0.34, -0.2], [-0.1, 0.34, 0.05]], 0.03, {n: 24, seg: 5}); k.many(12, (q, i, a, r) => q.dot('#b8431f', [cos(a) * r * 0.55, 0.34, sin(a) * r * 0.55], 0.022)); k.ball('#f5d22a', [0.42, 0.42, 0.32], [0.16, 0.13, 0.08], {k: 'citrus'}); }],
		maqluba: ['#f5ead6', '#e9b850', '#c98a2e', 'grain', 0.6, (k) => { k.lathe('#e9b850', [0, 0, 0], [[0, 0.3], [0.6, 0.3], [0.54, 0.75], [0, 0.78]], {k: 'grain', f: '#c98a2e', r: 0.6}); for (let i = 0; i < 5; i++) { const a = i * TAU / 5; k.cyl('#4b2a4a', [cos(a) * 0.32, 0.8, sin(a) * 0.32], 0.17, 0.17, 0.07, {r: 0.4}); k.cyl('#d8b169', [cos(a) * 0.32, 0.815, sin(a) * 0.32], 0.14, 0.14, 0.06, {k: 'char', r: 0.5}); } k.many(14, (q, i, a, r) => q.ball('#f7e3b6', [cos(a) * r * 0.45, 0.86, sin(a) * r * 0.45], [0.075, 0.03, 0.035], {a: [0, a, 0.2]})); }],
		kunafa: ['#fff6e6', '#f0812a', '#f7a03f', 'grain', 0.35, (k) => { k.lathe('#fff3cf', [0, 0, 0], [[0, 0.24], [0.7, 0.24], [0.72, 0.38], [0, 0.4]], {r: 0.4}); k.lathe('#ee7a22', [0, 0, 0], [[0, 0.36], [0.71, 0.36], [0.72, 0.5], [0.66, 0.54], [0, 0.55]], {k: 'grain', f: '#ffa94a', r: 0.18}); k.many(26, (q, i, a, r) => q.box(i % 2 ? '#7ea23e' : '#5f8430', [cos(a) * r * 0.3, 0.58, sin(a) * r * 0.3], [0.045, 0.03, 0.03], {a: [a, a, a]})); }],
		yogurt: ['#8fd0bd', '#fffbf2', '#fffbf2', 'glaze', 0.35, (k) => { k.ball('#fffbf2', [0, 0.4, 0], [0.5, 0.13, 0.5], {r: 0.35}); k.tube('#e19a22', [[-0.4, 0.42, 0.2], [-0.1, 0.52, -0.1], [0.15, 0.53, 0.2], [0.42, 0.43, -0.1]], 0.04, {n: 20, seg: 6, r: 0.08}); for (const [x, z, c] of [[0.15, 0.3, '#3d4f96'], [-0.2, 0.32, '#da2233'], [0.3, -0.2, '#3d4f96'], [-0.3, -0.12, '#da2233']]) k.ball(c, [x, 0.52, z], 0.12, {r: 0.35}); }]
	};
	/* cups: [liquid colour, cup: glass or a mug colour, extra] */
	const CUP = {
		milk: ['#fff9ec', 'glass', null], cocoa: ['#6b3a1e', '#e8a33c', (k) => k.many(5, (q, i, a, r) => q.box('#fffaf0', [cos(a) * r * 0.34, 0.6, sin(a) * r * 0.34], [0.1, 0.075, 0.1], {a: [0, a, 0.1], r: 0.7, round: 0.5}))], shake: ['#f7a9b7', 'glass', (k) => { k.ball('#fff6ea', [0, 0.72, 0], [0.5, 0.2, 0.5], {k: 'crumb'}); k.ball('#da2233', [0.12, 0.92, 0.1], [0.14, 0.16, 0.14], {r: 0.25}); }],
		melonjuice: ['#ee4a4e', 'glass', (k) => k.plate('#ee4a4e', [0.5, 0.95, 0], halfRound(0.3), 0.1, {a: [0, 0, 0.5], r: 0.3})], lemonade: ['#ffef9a', 'glass', (k) => { k.cyl('#f6cf1d', [0.52, 0.78, 0], 0.3, 0.3, 0.09, {a: [1.57, 0, 0], k: 'citrus'}); k.cyl('#fff3a8', [0.52, 0.78, 0.02], 0.25, 0.25, 0.09, {a: [1.57, 0, 0]}); leaf(k, -0.2, 0.75, 0.1, 0.2); }],
		orangejuice: ['#ff9d23', 'glass', (k) => { k.cyl('#f58a1a', [-0.52, 0.8, 0], 0.3, 0.3, 0.09, {a: [1.57, 0, 0], k: 'citrus'}); k.cyl('#ffc465', [-0.52, 0.8, 0.02], 0.25, 0.25, 0.09, {a: [1.57, 0, 0]}); }], fizz: ['#7f6fd0', 'glass', (k) => { for (const [x, y, z] of [[0.1, 0.72, 0.1], [-0.15, 0.7, 0], [0.0, 0.74, -0.2]]) k.ball('#3d4f96', [x, y, z], 0.13, {r: 0.4}); }]
	};
	const spoon = () => { const k = new YF.Kit({r: 0.22, m: 0.85}); k.ball('#e9e2d2', [0, 0, 0], [0.3, 0.09, 0.38], {warp: (v) => { if (v.y > 0) v.y *= -0.55; }}); k.tube('#e9e2d2', [[0, 0, 0.34], [0, 0.1, 0.6], [0, 0.16, 1.1], [0, 0.1, 1.6]], 0.055, {n: 16}); k.ball('#e9e2d2', [0, 0.09, 1.62], [0.11, 0.05, 0.16]); return k.mesh({}); };

	function spots(geo, n) { // where the bites land: from the top edge, left and right in turn; narrow foods are eaten downwards
		geo.computeBoundingBox();
		const b = geo.boundingBox, P = geo.attributes.position, w = b.max.x - b.min.x, h = b.max.y - b.min.y, cx = (b.max.x + b.min.x) / 2, cz = (b.max.z + b.min.z) / 2, thin = w < h * 0.62, r = thin ? max(0.42, w * 0.78) : 0.47, out = [];
		const X = geo.index, top = (x) => { let y = -9; for (let i = 0; i < X.count; i++) { const p = X.getX(i), q = X.getX(i % 3 === 2 ? i - 2 : i + 1), a = P.getX(p), c = P.getX(q); if ((a <= x) !== (c <= x)) y = max(y, P.getY(p) + (P.getY(q) - P.getY(p)) * (x - a) / (c - a)); } return y < -8 ? b.max.y : y; };
		for (let i = 0; i < n; i++) {
			if (thin) { const y = b.max.y - (i + 1) * h / n * 0.94 + r; let sx = 0, c = 0; for (let j = 0; j < P.count; j++) if (abs(P.getY(j) - y) < 0.16) { sx += P.getX(j); c++; } out.push(new T.Vector4(c ? sx / c : cx, y, cz, r * 1.08)); }
			else { const x = cx + [0.02, 0.5, -0.5, 0][i % 4] * w * 0.62; out.push(new T.Vector4(x, (i === 3 ? 0 : top(x)) - 0.06, cz + 0.05, r)); }
		}
		return out;
	}
	YF.makeFood = function (id, own) { // own: a dish the child made: a maker like those in HAND, or a list like those in CUP
		const f = byId[id], g = new T.Group(); if (!f) throw Error('Unknown food ' + id);
		const u = g.userData = {food: f, left: f.bites, spots: []}, k = new YF.Kit();
		if (typeof own === 'function') { own(k); u.main = k.mesh({food: true, bump: 0.0011}); u.spots = spots(u.main.geometry, f.bites); g.add(u.main); }
		else if (HAND[id]) { k.smooth = ['pear', 'berry', 'pineapple', 'fig', 'carrot', 'corn', 'broccoli', 'maamoul', 'mushroom'].includes(id); HAND[id](k); u.main = k.mesh({food: true, bump: 0.0011}); u.spots = id === 'cherry' ? [new T.Vector4(0.6, -0.25, 0, 0.5), new T.Vector4(-0.42, -0.4, 0, 0.5)] : spots(u.main.geometry, f.bites); g.add(u.main); if (!['pizza', 'melon', 'carrot', 'cucumber', 'banana', 'popsicle', 'ice', 'pistachio', 'manousheh', 'corn'].includes(id)) u.main.rotation.x = 0.12; }
		else if (BOWL[id]) {
			const [c, fill, two, kind, rough, top] = BOWL[id];
			k.lathe(c, [0, 0, 0], [[0, -0.55], [0.38, -0.55], [0.42, -0.46], [0.72, -0.2], [0.93, 0.2], [0.98, 0.36], [0.93, 0.38], [0.88, 0.22], [0.66, -0.12], [0, -0.32]], {k: 'speck', r: 0.25, seg: 40}); k.ring('#d9964a', [0, 0.37, 0], 0.955, 0.028, {a: [1.5708, 0, 0], r: 0.3, seg: 6});
			g.add(k.mesh({double: true}));
			const q = new YF.Kit(); q.lathe(fill, [0, 0, 0], [[0, -0.3], [0.62, -0.12], [0.86, 0.2], [0.84, 0.28], [0.5, 0.33], [0, 0.34]], {k: kind, f: two, r: rough, seg: 40}); top(q); u.fill = q.mesh({bump: 0.001}); g.add(u.fill);
			u.spoon = spoon(); const p = new YF.Kit(); p.ball(fill, [0, 0.03, 0], [0.24, 0.13, 0.29], {k: kind, f: two, r: rough}); p.ball(two, [0.05, 0.1, 0.04], [0.14, 0.08, 0.16], {k: kind, f: fill, r: rough}); u.portion = p.mesh({bump: 0.001}); u.spoon.add(u.portion); u.spoon.position.set(0.3, 0.55, 0.25); u.spoon.rotation.set(-0.5, 0.7, 0); u.portion.visible = false; g.add(u.spoon);
			g.children.forEach((m) => { m.rotation.x += m === u.spoon ? 0 : 0.0; });
		} else {
			const [c, cup, extra] = own || CUP[id], glass = cup === 'glass', out = [[0, -0.95], [0.46, -0.95], [0.5, -0.9], [0.62, 0.78], [0.6, 0.82], [0.57, 0.78], [0.46, -0.8], [0, -0.82]];
			if (glass) { k.lathe('#f1fbf8', [0, 0, 0], out, {r: 0.06, seg: 36}); k.ring('#ffffff', [0, 0.8, 0], 0.595, 0.024, {a: [1.5708, 0, 0], r: 0.1, seg: 6}); u.cup = k.mesh({clear: 0.17, double: true}); u.cup.material.depthWrite = false; u.cup.castShadow = false; u.cup.renderOrder = 3; }
			else { k.lathe(cup, [0, 0, 0], [[0, -0.95], [0.55, -0.95], [0.62, -0.86], [0.62, 0.74], [0.59, 0.8], [0.55, 0.74], [0.54, -0.78], [0, -0.82]], {k: 'speck', r: 0.25, seg: 36}); k.ring(cup, [0.68, -0.08, 0], 0.32, 0.085, {k: 'speck', r: 0.25, arc: Math.PI, a: [0, 0, -Math.PI / 2]}); u.cup = k.mesh({double: true}); }
			const l = new YF.Kit(); l.lathe(c, [0, 0, 0], [[0, -0.81], [0.45, -0.8], [0.545, 0.62], [0, 0.62]], {k: id === 'fizz' ? 'speck' : 'plain', f: c, r: 0.25, seg: 36}); u.liquid = l.mesh({liquid: true}); u.level = 0.6; u.liquid.material.userData.u.uLevel.value.set(0, 1, 0, 0.6); g.add(u.liquid);
			if (extra) { const x = new YF.Kit(); extra(x); u.extra = x.mesh({}); g.add(u.extra); }
			g.add(u.cup);
		}
		g.scale.setScalar(f.size); g.name = 'food-' + id;
		return g;
	};
	YF.bite = function (g) { // takes the next mouthful out of the model; returns how many are left
		const u = g.userData, i = u.food.bites - u.left; u.left = max(0, u.left - 1);
		const k = u.left / u.food.bites;
		if (u.main) { const m = u.main.material.userData.u; m.uBite.value[Math.min(i, 4)].copy(u.spots[i]); m.uN.value = Math.min(i + 1, 5); }
		if (u.fill) { u.fill.scale.set(0.72 + 0.28 * k, max(0.12, k), 0.72 + 0.28 * k); u.fill.position.y = -0.2 * (1 - k); }
		return u.left;
	};
	YF.freeFood = (g) => { g.removeFromParent(); g.traverse((m) => { if (m.isMesh) { m.geometry.dispose(); m.material.dispose(); } }); };
})(typeof self === 'object' ? self : this);
