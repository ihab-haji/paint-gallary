# يلا يا فارس! (Yalla Fares!)

Feed him, dress him, wash him, surprise him. Arabic first, English in the grown-ups' menu. No build step, no network, no tracking.

**Private.** The game needs `private/fares.v1.js`, which holds the family's 3D model. That folder, `FaresWeb/`, `FaresMatch/` and `Fares*.glb` are git-ignored because this repository is public. Keep pictures of the game in `private/` too. On the website there is only `family.bin`, a locked copy: it opens with the family link and the password, once per device (`js/lock.js`).

- Lock it again after the model or the password changes: `node tools/lock-avatar.cjs <password> <website address>`. It prints the family link. The secret in that link lives in `private/family-key.txt`: never commit it or post the link in public.

- Play: open `index.html`.
- Make the private file again: `node tools/pack-avatar.cjs` (`--check` compares it with `FaresWeb/Fares.glb`, which is never changed).
- Test the rules: `node tools/logic-test.cjs`.

| File | What it does |
| --- | --- |
| `js/logic.js` | rules without pictures: one thing at a time, tummy, outfit, combos, asking game, saves |
| `js/foods.js`, `js/wear.js` | the data and the models of every food and every piece of clothing |
| `js/acts.js`, `js/fares.js` | his movements, face, hands, stains |
| `js/room.js`, `js/stuff.js` | kitchen, camera, mirror tray, glow, quality levels, materials |
| `js/audio.js` | the music and all sounds, made in code |
| `js/game.js` | eating, dragging, wiping, dressing |
| `js/surprises.js`, `js/challenges.js` | the surprises, and the challenges (harder after every win, up to three stars) |
| `js/cook/open.js` | opens a cooking station; its files load the first time it is used |
| `js/cook/desk.js`, `js/cook/dough.js` | the worktop (fingers, carrying, pouring, tray, hints) and the dough |
| `js/cook/bread.js`, `kinds.js`, `prep.js`, `tops.js`, `slices.js` | bakery and pizza: the oven, 14 breads made their own way, washing and slicing, toppings, cutting |
| `js/cook/blend.js`, `js/cook/scoop.js` | smoothies and ice cream |
| `js/cook/book.js`, `chef.js`, `gags.js` | undo and saved recipes, Little Chef goals, funny moments |
| `js/ui.js`, `js/words.js`, `js/main.js` | buttons, shelves, album, menu, words, start |

New food: one row in `foods.js` (data) and one model beside it. New clothes: one row in `ROWS` and one maker in `MAKE` in `wear.js`. The tests say what is missing.
