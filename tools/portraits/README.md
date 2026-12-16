# Humanoid faces

This step applies the 18 portrait presets to the [generated maker](../../maker/README.md). Each preset also has individual elf and half-elf sculpts. Both detail levels use the existing male and female head topology, preset IDs and saved look format.

## Compare elven portraits

Serve the checkout over HTTP and open [the comparison viewer](review.html). Switch between the original and revised models, change race or body, drag to orbit and pinch to zoom. The viewer uses this checkout's generated maker with campaign input and saving disabled. The original view uses the maker's older shaping handles and human textures. Blank retains the plain base head.

In `elven.js`, each row contains two sets of dimensions in millimetres, first elf, then half-elf. The sculpt starts from the unposed mesh before the human pass. The head and all eye pieces share the same lid transformation. The maker caches the difference from the human positions and interpolates it during race changes. The original index order, mouth landmarks, skin weights and expression targets stay available to the beard and mood controls.

`paint.py` generates two additional WebPs per preset. The family maps use the same neutral UVs, with separate brow masks, lid contours, cheek colour and lip treatments. Ear shading uses the shaped head coordinates so it stays on the rim when the head turns.

The mouth uses the preset's sampled lip line. `elvenMouth` shapes the upper bow and lower lip independently around the line of contact. `softenLipRim` blends the shading into the chin. After subdivision, `lipCurvature` rounds each lip in the same coordinates as the pigment map. It runs on both levels of detail. `portraitMouthMask` isolates the inner mouth using the original triangle connectivity so the lining stays dark during smiles. Human portraits keep their original shading.

## Rebuild

Run the upstream maker generator first for a full rebuild. If rebuilding the Bugfolk, run [their build step](../bugfolk/README.md) too. The following commands also work directly on the checked-in page.

```sh
python tools/portraits/build_app.py .
python tools/portraits/build_app.py . --check
node tools/portraits/check.mjs
```

The builder needs NumPy and Pillow with WebP support. The elven revision used NumPy 2.3.5, Pillow 12.3.0 and libwebp 1.6.0. Use `--numpy-python PATH` if NumPy lives in a separate interpreter. The builder writes the maker page and 54 WebPs. The check flag repeats the build in memory and a temporary directory, then compares it against the checked-in files. A different WebP encoder can produce different bytes.

## Edit a face

- `landmarks.json` records the unposed mesh in millimetres relative to the maker's face frame. The eye includes its centre, horizontal range and 24 samples on each lid. The 13 mouth samples run from the centre to one corner.
- `styles.json` contains a row per preset. The fields in order are iris radius, brow rise, arch, thickness, sun exposure, age, freckling, mouth corner lift, jaw width change, cheek prominence, nose width and beard shadow. Keep the preset order stable because it determines each texture seed.
- `paint.py` makes skin and lip pigment in RGB and an inverted eyebrow mask in alpha. The maker applies the player's skin and hair colours at runtime.
- `portrait-face.js` fits eyes, sculpts features and assigns materials. `surface.js` blends the normals. `refine.js` adjusts expression deltas and subdivides the higher detail surface. Keep the original vertex indices intact because the beard data uses them as attachment points.

## Stubble

The male portrait presets use a seeded coverage mask from `stubble.js` in the same coordinates as the skin texture. It follows the mouth and chin through expressions. The shader uses the selected hair colour. Changing beard style clears the mask. The base head still uses the maker's original stubble mesh.

## Verification

The Node.js 24 test runs the maker with Three.js and the repository assets. It stubs browser controls and texture decoding. It checks both detail levels, every expression, the portrait material hook, switching stubble on and off, six mesh beards per male preset, changing humanoid races and returning to the base head. Attachment checks verify the mesh anchors and posed vertices. They cannot detect every instance of skin showing through a beard. Check the chin, upper lip and jaw visually after sculpt changes.

