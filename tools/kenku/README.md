# Kenku models

Crow 01, Rook 01 and Jay 01 use the character maker's male and female rigs at both detail levels. Raven keeps its original head, plumage and body. The existing selection IDs and saved looks still work.

## Build

From the repository root, run the following with Python 3.12 and Blender 5.2.2. Supply `--blender PATH` if Blender is outside PATH.

```sh
python tools/kenku/build_app.py .
python tools/kenku/build_app.py . --check
```

The first command rebuilds the six sculpts in a temporary directory and writes `maker/index.html`. The second rebuilds and compares without writing. For a change confined to the body or feathers, reuse the existing heads with `--heads-from maker/index.html`.

For a complete rebuild, generate the [maker](../../maker/README.md), then run the [Bugfolk](../bugfolk/README.md), [portrait](../portraits/README.md) and Kenku build steps in order. The Kenku step extends the Bugfolk surface and clothing code. The Bugfolk builder temporarily detaches these extensions when rebuilding an existing combined page.

## Edit

- Each folder under `models/` has a Blender sculpt and a bill generator. They produce a matched pair of head and bill meshes per detail level.
- `body.js` shapes the shared surface on the resting skeleton. `feathers.js` attaches the plumage and applies skin colors and outfit masks. `rook.js` and `jay.js` hold the individual anatomy, crest and feather patterns.
- `maker.patch.txt` records the hooks into the generated page. Each original block must occur once. If the underlying maker changes, update the hooks and inspect the generated diff.

## Verify

Run these checks from the repository root with Node.js 24. Each command switches between the three fitted Kenku, the existing Raven and a human.

```sh
node tools/kenku/check.mjs pose head_turn
node tools/kenku/check.mjs female heavy pose deep_squat
node tools/kenku/check.mjs lod thin pose walking_lunge
node tools/kenku/check.mjs female lod clothes pose arms_overhead
```

The tests use the real Three.js rigs and stub the browser and GPU. Each fitted model must have 14 connected region boundaries, matching normals, weights, skin indices, colors and morph deltas, and no gap over one micrometre. Check shading and clothing intersections separately in a browser.
