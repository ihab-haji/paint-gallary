# Kitty Chase 3D packs

Each file is one pack as a plain script (`KC.Assets.add(name, base64)`), so the game also runs from a double-clicked `index.html` and offline.
Do not edit them by hand.

| Pack | Built from |
|---|---|
| `town` `props` `bay` `nature` `street` `realms` `market` | `tools/blender/kit/<name>.py` (`bay` comes out of `props.py`), then `tools/pack/pack.mjs glb … --keep-attributes --uv32` |
| `town_alb` `town_nrm` `ground_alb` `ground_nrm` `leaves` | `tools/textures/make_textures.py`, `make_leaves.py`, then `pack.mjs ktx` |
| `clouds` `env` | `tools/textures/make_sky.py`, then `pack.mjs raw` |
| `faris` `cat` | `tools/blender/build_faris.py`, `build_cat.py`, then `pack.mjs glb` |

See them on their own with `tools/asset-preview.html` and `tools/kids-preview.html` (through a local web server).

## Sources and licences
- Texture scans and the sky (white_stucco, rock_face_03, coast_sand_01, leafy_grass, palm_tree_bark, kloofendal puresky): Poly Haven, CC0.
- Faris's base body: MakeHuman base mesh, CC0.
- `vendor/basis.js`: Basis Universal, Apache-2.0. `vendor/three-addons.js`: three.js, MIT.
- Everything else is modelled in the scripts above.
