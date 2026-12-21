# Human faces

The 18 human faces of the character maker, nine per body. The races shape the same faces further, and beards, hair, moods
and the 3D fight figures all use them.

Every face is a finished head of its own: `maker/assets/face-<id>.glb` (skin, eyes, lashes, moods, body shapes and an elf
version), `face-<id>-lod.glb` (the same head for the light character models), `face-<id>.webp` (skin tint, blush, lips,
freckles, scars and brows) and `face-<id>-relief.webp` (creases and pores, left out with the light models). Skin, hair and
eye colours are still the player's.

The ids and names are the ones characters are saved with. Keep them.

## Change a face

1. Edit its entry in `src/characters.py`: age, build and mixture (`macro`), named features from -1 to 1 (`t`), a trace of
   expression at rest (`fu`), and its brows and skin.
2. Run `tools/faces/src/build.sh <id>` (all 18 take under a minute without an id). It needs Python with
   `src/requirements.txt`, and `npm install` once in `src/`.
3. Run `node tools/faces/check.mjs` and `python tools/faces/src/check_eyes.py`, then look at the face from the front, three quarters and the side, in all four moods,
   as an Elf and a Dwarf, with a beard, and with `?lod`.

Faces read as different people when their structure differs (length and width of the head, jaw, nose, eye depth, mouth), not
when the same head is nudged. Good proportions keep them handsome: eyes one eye width apart, lids resting on the iris.

## Files

| File | What it does |
| --- | --- |
| `build_app.py` | Puts `face.js`, `stubble.js`, `cast.json` and `cage.json` into `maker/index.html` (`--check` compares) |
| `face.js` | Skin, eye and lash materials, elf shaping, how beards hang on the new heads |
| `check.mjs` | Loads every face at both details through the maker's own code: moods, races, beards, stubble, neck edge |
| `src/mh.py`, `base.py`, `identity.py` | The base head and its sliders, fitted to the maker's skull, ears and neck |
| `src/face.py`, `paint.py`, `cage.py`, `cast.py`, `export.mjs` | Shape, pictures, beard fit, list of faces, packing |
| `src/fit/` | How the base head was fitted to the two bodies, once. Kept as a record; its paths are from that session |

Run order in a full maker rebuild: this step takes the place of the old portrait step (after Bugfolk, before Kenku), and
`tools/gfx` still runs last.

The base head and its sliders are from [MakeHuman](http://www.makehumancommunity.org/) (CC0 1.0), taken from the
[Anny](https://pypi.org/project/anny/) package; the expressions are Mika Suominen's Face Units pack (CC0 1.0).
