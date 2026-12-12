# Bugfolk models

This build step adds Strider, Spined, Shade and Longjaw to the generated character maker. Both body types use the maker's existing skinned meshes, morph targets and equipment boundaries. The model scripts produce the two detail levels of each head, including the mouthparts and antennae. The body sculpt and shell shading are in `body.js`. The integration points for the maker template are in `maker.patch.txt`.

## Building

Run the maker generator described in [the maker README](../../maker/README.md) first when rebuilding the whole maker. Then run the following from the repository root. The Bugfolk step also works on the checked-in maker by itself.

```sh
python tools/bugfolk/build_app.py .
```

Use Python 3.12 and Blender 5.2.2. Use `--blender PATH` when Blender is outside PATH. The build runs Blender in the background, assembles both detail levels in a temporary directory and writes only `maker/index.html`. For a reproducibility check, append `--check` to compare the generated output without writing.

For a body-only edit, reuse the current heads with `python tools/bugfolk/build_app.py . --heads-from maker/index.html`. After running the upstream generator, use a saved copy of the previous Bugfolk page for that option or rebuild with Blender. The integration step checks each hook before writing. If the upstream template has changed, update the matching hooks and review the diff.

## Checking the rig

Run these checks from the repository root using Node.js 24 and the checked-in maker assets. Each command exercises all four variants and transitions to and from the human body.

```sh
node tools/bugfolk/check.mjs pose head_turn
node tools/bugfolk/check.mjs female heavy pose deep_squat
node tools/bugfolk/check.mjs lod thin pose walking_lunge
node tools/bugfolk/check.mjs female lod clothes pose arms_overhead
```

Each variant must have 14 matching region boundaries, a connected neck, matching surface attributes and skin weights, and no gap over one micrometre. The checks run the maker geometry and poses with the browser surface stubbed. Check lighting, model rotation, skin selection and the Traveller outfit in a browser after visual changes.
