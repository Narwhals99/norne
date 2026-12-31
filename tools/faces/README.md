# Human faces

The 18 human faces of the character maker, nine per body. The races shape the same faces further, and beards, hair, moods
and the 3D fight figures all use them.

Every face is a finished head of its own: `maker/assets/face-<id>.glb` (skin, eyes, lashes, moods, body shapes and an elf
version), `face-<id>-lod.glb` (the same head for the light character models), `face-<id>.webp` (skin tint, blush, lips,
freckles, scars and brows) and `face-<id>-relief.webp` (creases and pores, left out with the light models). Skin, hair and
eye colours are still the player's.

The ids and names are the ones characters are saved with. Keep them.

## Human face study 01

Review scope is human faces only. Open `maker/index.html?faceReview&hair=side-swept&pose=arms_down`
directly. This uses an isolated character with no campaign or save target.
Drag and pinch or scroll to inspect each preset. Compare holds the camera,
expression, styling and lighting fixed. Narrow screens switch between Original
and Rework. The comparison can demonstrate both sculpts on the light mesh.
In the regular Maker the Light setting keeps the old sculpt.

Edit `HUMAN_PROFILES` and the rest-space brushes in `human.js` for proportions,
skin planes and resting expressions. The brush frame is measured in millimetres
from the template eye line, with positive Y down. The female frame compensates
for the shorter face. The shared head files, saved IDs and original morphs are
unchanged. The race step applies the human offsets and restores the original
positions, normals and colours on the way to another race. The beard follows
that surface through the existing cage. Changes to the shared source in
`src/characters.py` affect other races too.

From the repository root, run

```sh
python -B tools/faces/build_app.py .
python -B tools/faces/build_app.py . --check
node tools/faces/check-human.mjs
node tools/faces/check.mjs
node tools/maker/check.cjs
python -B tools/faces/review_offline.py human-faces.html
```

The last command creates a local, full-detail review file with Three.js, both
rigs, all 18 heads and the hairstyles used in the comparison. Keep that file
outside the published app. The online viewer loads its assets on demand.

## Change a face

1. Edit its entry in `src/characters.py`: age, build and mixture (`macro`), named features from -1 to 1 (`t`), a trace of
   expression at rest (`fu`), its brows and skin, and where it differs from the usual proportions (`prop`, in mm).
2. Run `tools/faces/src/build.sh <id>` (all 18 take under a minute without an id). It needs Python with
   `src/requirements.txt`, and `npm install` once in `src/`.
3. Run `node tools/faces/check.mjs` and `python tools/faces/src/check_eyes.py`, then look at the face from the front, three quarters and the side, in all four moods,
   as an Elf and a Dwarf, with a beard, and with `?lod`.

Faces read as different people when their structure differs (length and width of the head, jaw, nose, eye depth, mouth), not
when the same head is nudged. Good proportions keep them handsome, so `src/identity.py` measures every head and brings it to
the `IDEAL` table there: how far the chin and mouth sit below the eyes, face width, distance between the eyes, eye width and
how open they are. `prop` moves one face off that table; a few mm is plenty, and a long narrow face turns ugly first. The iris
is then set between the lids, looking straight ahead, with no white under it.
The gap between the inner corners of the eyes is about one eye wide: more reads as deformed. `LIDS` keeps the eyelids firm (low
fold, eye set back under the brow, corners level or lifted), and the skin under young eyes is eased flat.

## Files

| File | What it does |
| --- | --- |
| `build_app.py` | Puts `face.js`, `stubble.js`, `cast.json` and `cage.json` into `maker/index.html` (`--check` compares) |
| `face.js` | Skin, eye and lash materials, elf shaping, how beards hang on the new heads |
| `check.mjs` | Loads every face at both details through the maker's own code: moods, races, beards, stubble, neck edge |
| `src/mh.py`, `base.py`, `identity.py` | The base head and its sliders, fitted to the maker's skull, ears and neck |
| `src/face.py`, `paint.py`, `cage.py`, `cast.py`, `export.mjs` | Shape, pictures, beard fit, list of faces, packing |
| `src/fit/` | How the base head was fitted to the two bodies, once. Kept as a record; its paths are from that session. `mirror_ears.py` then gives both sides the same ear |

Run order in a full maker rebuild: this step takes the place of the old portrait step (after Bugfolk, before Kenku), and
`tools/gfx` still runs last.

The base head and its sliders are from [MakeHuman](http://www.makehumancommunity.org/) (CC0 1.0), taken from the
[Anny](https://pypi.org/project/anny/) package; the expressions are Mika Suominen's Face Units pack (CC0 1.0).
