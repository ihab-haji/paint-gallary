---
version: 1
slug: "red-light-index-html"
primary_target: "red-light/index.html"
related_targets: ["red-light/rl.css"]
---

# Freeze Dash (red-light/index.html)

Scope: a new game page inside My Paint Studio's established world. Mode: Experience (the 3D race is the work; menus recede).

Audience and job: children 2–6 with siblings and parents on one iPad. A red-light / green-light race against a giant robot girl, Tilly the Watchbot: run while she faces away, freeze when she turns. Pictures, colour, sound and voice carry every instruction.

Constraints: plain HTML/CSS/JS + Three.js through the shared Kit3D (no build, offline, file://), Arabic (RTL) and English, fixed player colours, touch targets 64px+, nothing frightening; elimination stays cartoon (no violence).

Decisions taken with the user: the online spec (Colyseus/NestJS, 2–12 online) is translated to the app's local multiplayer: 1–4 kids on one iPad plus friendly computer runners filling the field to 8; a caught runner is OUT of that race (the user's later call, overriding the first answer): frozen, a dizzy spin, flat on their back with stars, then a puff and they cheer from the sideline as a spectator; their button greys out with a lasting "Out!"; the race ends once every player is out or home; one giant hold-to-run button per player corner. The referee is an authoritative fixed-step simulation, separate from the 3D view, so a network room could run it later.

## Direction contract

THESIS: Tilly is the clock. No countdown numbers predict the turn: her music-box song plays while she faces away and its last note is the turn, so kids learn to listen and watch her, not a timer. Refuses the HUD-heavy arcade race (minimaps, speedometers, timers).

OWN-WORLD: The app's family (Fredoka / Baloo Bhaijaan 2, frosted glass controls, chunky sunny ink-edged "go" button, violet-plum ink), carried into glossy vinyl-toy 3D: warm sand field with chalk lanes, a sky-blue dome, lavender mountains, candy-striped barriers in the six player colours, a checkered finish. Tilly in mint and cream with pink pigtail buns and a turning wind-up key. Light state owns the screen edge: a green or red glow frame.

STORY: See the race run itself behind the title, tap Play, tap your hero, hold your button to run, let go when the song stops, giggle at the bonks, cross the line, stand on the podium.

FIRST VIEWPORT: In a race: camera low behind the pack, Tilly huge at the far end between two giant traffic lights; a big pill light (icon + word) top centre; each player's hold button (their hero bust, their colour ring, 120px) in their own corner; a slim progress rail along the top with every runner's head.

FORM: Extension of the Balloon Panic / Water Blaster page structure (always-on stage behind DOM menus); structure pinned by the user's brief, no concept round run. seed: none (unavailable)

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
