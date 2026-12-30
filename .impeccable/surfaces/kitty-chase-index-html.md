---
version: 1
slug: "kitty-chase-index-html"
primary_target: "kitty-chase/index.html"
related_targets: ["kitty-chase/kc.css"]
---

# Kitty Chase (kitty-chase/index.html)

Scope: a new 3D game inside My Paint Studio's world, with its own complete game-UI language (the user asked for a premium mobile-game look, beyond the app's frosted-glass family). Mode: Experience (the run and the 3D heroes are the work; DOM frames them).

Audience and job: children 2–8 (Laith ~7, Faris ~4) and parents on an iPad or phone. An endless three-lane runner chasing the family cat through a seaside harbor town. Pictures, colour and the recorded voice carry every action; text is for parents.

Constraints: plain HTML/CSS/JS, offline + file:// (fonts come from Google Fonts as the shared build brief pins, cached for offline by the app's sw.js like every other game; under file:// without that cache the faces fall back), Arabic default (RTL) and English, touch targets 64px+, safe areas, portrait-first and iPad landscape, no emoji/glyph icons, no gambling or purchases, nothing manipulative, no eyebrow labels.

Decisions taken (brief-pinned, no questions asked per the user's instruction): screens, contracts and fonts are pinned by the shared build brief; missions raise a multiplier (every three completed adds x1); the daily gift is a fixed, visible coin amount growing with the day streak (no odds).

## Direction contract

THESIS: Harbor toy-box. Every control is a chunky glossy candy-toy object with a real lip and a press squash, sitting on painted signboards with ribbon banners; the 3D kid stays centre-stage and the DOM only frames him. Refuses the website look: no card grids, no glass panels, no flat pills.

OWN-WORLD: Sunflower yellow (#ffc928) for Play, sea teal (#16b3a8 / deep #0b6f78) for secondary, coral (#ff5a4e) ribbons and warnings, cream signboard (#fff5df) with a sand rim, deep plum ink (#2b1850) outlines 3px on everything, terracotta accents. Fredoka / Baloo Bhaijaan 2 at 700 with ink stroke and a stacked extrusion for titles and numbers. One sticker icon family: 48-grid, filled shapes, 2.5px ink outline, white gloss highlight.

STORY: Watch the kid wave in the harbor, see coins and best score at a glance, press the huge yellow Play, swipe to run, laugh at the stumble, hear "Great run!", watch the score count up, play again.

FIRST VIEWPORT: Menu: "all games" exit button then coin and best plaques top-start, settings/fullscreen top-end, title lockup sized from the viewport height (never over the kid's head), the 3D kid unobstructed in the middle 50%, side docks of 72px round toy buttons with tiny captions (Heroes, Wardrobe, Missions / Gifts, Trophies, Family), a star level badge with its XP bar, and a 240px+ yellow Play slab bottom centre with a play triangle.
ADDITIONS (same world): Wardrobe (coins only, level-locked items, board low in portrait while the 3D view slides up), folder tabs inside boards (Missions|Today, Trophies|Stickers, Scores|Map), sticker album of die-cut stickers, zone trail map, HUD race-to-best bar, name-letter tiles, surprise notes in the corner signboard, top-centre banners for places / catch-the-kitty / records, game-over XP bar with level-up pill and new-things strip.

FORM: Always-on 3D stage behind DOM screens (like Balloon Panic / Freeze Dash), screens swap with a spring pop; HUD hugs the top corners and the edge, never the lane centre. seed: none (roll skipped: the direction is pinned by the user's brief, which also asked for no questions)

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
