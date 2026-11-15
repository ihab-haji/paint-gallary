---
version: 1
slug: "brick-builder-index-html"
primary_target: "brick-builder/index.html"
related_targets: ["brick-builder/bb.css"]
---

# Brick Builder (brick-builder/index.html)

Scope: a new game page inside My Paint Studio's established world. Mode: Experience (the 3D bricks are the work; menus recede).

Audience and job: one child aged 2–6 on the family iPad. Build real-looking toy-brick models step by step (rainbow tower, duck, race car, rocket, house) or build freely on a big baseplate. The brief: "very attractive, colours like a real brick game, must look like the real thing" (user's reference: a photo of a heap of glossy bricks). No trademarked names, logos or stud lettering.

Decisions: the user skipped the question round and said "continue", so these were the defaults: build-the-model plus free build, a single player. Forgiving play: a wrong brick bounces back to the tray, tapping the right brick flies it in, and after 6 quiet seconds a hand shows the way.

## Direction contract

THESIS: Real bricks, real click. True brick proportions (1 x 1.2 x 0.4 units), rounded studs, hollow undersides with tubes and pins, glossy ABS plastic and a hard two-tick "click" sound with a squash when a part goes on. Everything else (menus, the instruction box) is made of bricks too.

OWN-WORLD: The app's family (Fredoka / Baloo Bhaijaan 2, frosted round buttons, the chunky sunny go button, violet-plum ink #24124d) on a sunny light-wood play table under a sky dome. The palette is the brick palette in js/bricks.js (vivid like a new box: red, orange, yellow, lime, green, teal, azure, blue, purple, magenta, pink, brown, white), with a green baseplate.

SIGNATURES: the title is a heap of ~200 bricks tipped out of a box (it rains in, and any brick hops when tapped); the model cards are bricks with studs on top; the instruction box is a light-blue booklet callout with a "1x" part photo and a row of studs as the progress bar; at the end a shower of tiny bricks falls and the model comes alive (the tower wobbles, the duck waddles and quacks, the car drives, the rocket blasts off, the house lights up and its chimney smokes).

FORM: the Freeze Dash / Water Blaster page structure (an always-on Kit3D stage behind DOM menus).

ASSETS: assets/bricks.webp (home cover) is rendered in code from the game's own bricks (brick-builder/tools/cover.html, then a screenshot at 800x600 and `cwebp -q 82`). Voice: brick-builder/tools/make_voice.py (edge-tts, like the other games).

Detector advisories kept on purpose: the hard ink offset on the go button and the bouncy easing belong to the app's family (shared with Freeze Dash).
