/* Hero Brawl: every word on screen and every spoken line, in Arabic (with harakat) and English.
     HB.WORDS.t(key, lang)    screen text
     HB.WORDS.say(key, lang)  a spoken line (tools/make_voice.py records each one) */
(function () {
	'use strict';
	const HB = (window.HB = window.HB || {});
	const TEXT = {
		ar: {
			title: 'نِزَالُ الْأَبْطَالِ', tagline: 'اِخْتَرْ بَطَلَكَ وَوَاجِهِ الْعِمْلَاقَ الْأَخْضَرَ', play: 'اِلْعَبْ',
			choose: 'اِخْتَرْ بَطَلَكَ', go: 'هَيَّا!', easy: 'سَهْل', strong: 'قَوِيّ', level: 'قُوَّةُ هَالْك',
			little: 'البَطَلُ الصَّغِير', big: 'البَطَلُ الكَبِير', giant: 'هَالْك', rename: 'اُكْتُبِ الِاسْمَ:',
			round: (n) => ['الْجَوْلَةُ الْأُولَى', 'الْجَوْلَةُ الثَّانِيَةُ', 'الْجَوْلَةُ الْأَخِيرَةُ'][Math.min(2, n - 1)], fight: 'اِنْطَلِقْ!',
			ko: 'ضَرْبَةٌ قَاضِيَة!', youWin: 'أَنْتَ الْبَطَل!', tryAgain: 'كِدْتَ تَفُوز!', again: 'مَرَّةً أُخْرَى', change: 'بَطَلٌ آخَر',
			pause: 'اِسْتِرَاحَة', resume: 'تَابِعْ', restart: 'اِبْدَأْ مِنْ جَدِيد', home: 'الرَّئِيسِيَّة', volume: 'الصَّوْت',
			punch: 'لَكْمَة', kick: 'رَكْلَة', jump: 'قَفْزَة', super: 'قُوَّة خَارِقَة', left: 'يَسَار', right: 'يَمِين',
			jumpHint: 'اِقْفِزْ!', blockHint: 'اِرْجِعْ!', words: ['بُوم!', 'طَاخ!', 'بَاو!', 'وَاو!']
		},
		en: {
			title: 'Hero Brawl', tagline: 'Pick your hero and take on the green giant', play: 'Play',
			choose: 'Choose your hero', go: "Let's go!", easy: 'Easy', strong: 'Strong', level: "Hulk's strength",
			little: 'Little Hero', big: 'Big Hero', giant: 'Hulk', rename: 'Type the name:',
			round: (n) => ['Round 1', 'Round 2', 'Final round'][Math.min(2, n - 1)], fight: 'Fight!',
			ko: 'K.O.!', youWin: 'You win!', tryAgain: 'So close!', again: 'Play again', change: 'Other hero',
			pause: 'Paused', resume: 'Keep playing', restart: 'Start over', home: 'Home', volume: 'Volume',
			punch: 'Punch', kick: 'Kick', jump: 'Jump', super: 'Super', left: 'Left', right: 'Right',
			jumpHint: 'Jump!', blockHint: 'Back!', words: ['POW!', 'BAM!', 'WHAM!', 'BOOM!']
		}
	};
	const SAY = {
		ar: {
			welcome: 'نِزَالُ الْأَبْطَال!', choose: 'اِخْتَرْ بَطَلَكَ!', round1: 'الْجَوْلَةُ الْأُولَى!', round2: 'الْجَوْلَةُ الثَّانِيَة!',
			round3: 'الْجَوْلَةُ الْأَخِيرَة!', fight: 'اِنْطَلِقْ!', ko: 'ضَرْبَةٌ قَاضِيَة!', win: 'أَنْتَ الْبَطَل! هَزَمْتَ هَالْك!',
			lose: 'كِدْتَ تَفُوز! حَاوِلْ مَرَّةً أُخْرَى!', jump: 'اِقْفِزْ!', back: 'اِرْجِعْ لِلْخَلْف!', ready: 'الْقُوَّةُ الْخَارِقَةُ جَاهِزَة!',
			dizzy: 'هَالْك دَائِخ! اِضْرِبْهُ!', great: 'رَائِع!', roar: 'هَالْك غَاضِب!'
		},
		en: {
			welcome: 'Hero Brawl!', choose: 'Choose your hero!', round1: 'Round one!', round2: 'Round two!', round3: 'Final round!',
			fight: 'Fight!', ko: 'K.O.!', win: 'You win! You beat the Hulk!', lose: 'So close! Try again!', jump: 'Jump!',
			back: 'Step back!', ready: 'Super power ready!', dizzy: 'Hulk is dizzy! Hit him!', great: 'Great hit!', roar: 'Hulk is angry!'
		}
	};
	HB.WORDS = {
		TEXT, SAY,
		t: (key, lang) => {
			const v = (TEXT[lang] || TEXT.en)[key];

			return v === undefined ? TEXT.en[key] : v;
		},
		say: (key, lang) => (SAY[lang] || SAY.en)[key] || ''
	};
})();
