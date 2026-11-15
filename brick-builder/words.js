/* Brick Builder: every word the game shows or says, in Arabic (with full harakat) and English.
   SAY = spoken by the recorded kids' voice (audio/<lang>/) and shown on screen.
   UI  = shown only (buttons, labels).
   After changing any SAY text, record the voice again: python3 tools/make_voice.py */
(() => {
	const SAY = {
		ar: {
			welcome: 'هَيَّا نَبْنِي بِالْمُكَعَّبَاتِ!',
			pick: 'مَاذَا نَبْنِي الْيَوْمَ؟',
			howto: 'اِسْحَبِ الْقِطْعَةَ إِلَى الْمَكَانِ اللَّامِعِ!',
			great: 'رَائِعٌ!',
			super: 'مُمْتَازٌ!',
			nice: 'أَحْسَنْتَ!',
			wrong: 'أُوبْس! جَرِّبِ الْقِطْعَةَ الْأُخْرَى!',
			last: 'بَقِيَتْ قِطْعَةٌ وَاحِدَةٌ!',
			done_tower: 'يَا سَلَامُ! بَنَيْتَ بُرْجَ قَوْسِ قُزَحَ!',
			done_duck: 'كْوَاك كْوَاك! بَنَيْتَ بَطَّةً!',
			done_car: 'بْرُوم بْرُوم! بَنَيْتَ سَيَّارَةَ سِبَاقٍ!',
			done_rocket: 'ثَلَاثَة، اِثْنَان، وَاحِد… اِنْطَلِقْ!',
			done_house: 'بَنَيْتَ بَيْتًا جَمِيلًا!',
			free: 'اِبْنِ أَيَّ شَيْءٍ تُحِبُّهُ!',
			clear: 'نَظِيفٌ! هَيَّا نَبْنِي مِنْ جَدِيدٍ!'
		},
		en: {
			welcome: "Let's build with bricks!",
			pick: 'What shall we build today?',
			howto: 'Drag the brick to the shiny spot!',
			great: 'Great!',
			super: 'Super!',
			nice: 'Well done!',
			wrong: 'Oops! Try the other brick!',
			last: 'Just one more brick!',
			done_tower: 'Wow! You built a rainbow tower!',
			done_duck: 'Quack quack! You built a duck!',
			done_car: 'Vroom vroom! You built a race car!',
			done_rocket: 'Three, two, one… blast off!',
			done_house: 'You built a lovely house!',
			free: 'Build anything you like!',
			clear: "All clean! Let's build again!"
		}
	};

	const UI = {
		ar: {
			title: 'عَالَمُ الْمُكَعَّبَاتِ',
			tagline: 'رَكِّبْ، كَدِّسْ، وَابْنِ!',
			play: 'اِلْعَبْ',
			pick: 'مَاذَا نَبْنِي؟',
			free: 'بِنَاءٌ حُرٌّ',
			tower: 'بُرْجُ قَوْسِ قُزَحَ',
			duck: 'بَطَّةٌ',
			car: 'سَيَّارَةُ سِبَاقٍ',
			rocket: 'صَارُوخٌ',
			house: 'بَيْتٌ',
			bricks: '{n} قِطَع',
			done: 'بَنَيْتَهَا!',
			next: 'التَّالِي',
			again: 'مِنْ جَدِيدٍ',
			menu: 'الْقَائِمَةُ',
			turn: 'لُفَّ',
			clear: 'اِمْسَحْ',
			home: 'الرَّئِيسِيَّةُ',
			back: 'رُجُوعٌ'
		},
		en: {
			title: 'Brick Builder',
			tagline: 'Click, stack and build!',
			play: 'Play',
			pick: 'What shall we build?',
			free: 'Free build',
			tower: 'Rainbow tower',
			duck: 'Duck',
			car: 'Race car',
			rocket: 'Rocket',
			house: 'House',
			bricks: '{n} bricks',
			done: 'You built it!',
			next: 'Next',
			again: 'Again',
			menu: 'Models',
			turn: 'Turn',
			clear: 'Clear',
			home: 'Home',
			back: 'Back'
		}
	};

	window.BB_WORDS = {SAY, UI};
})();
