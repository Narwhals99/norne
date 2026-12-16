# Side Sweep and Ranger Shag

These are additional male hairstyles. Side Sweep uses the saved ID `windswept` to keep it distinct from the existing `side-swept` cut. Ranger Shag uses `ranger-shag`. The old styles and face data are unchanged.

Run this step from the repository root after [portraits](../portraits/README.md).

```sh
python tools/hair/build_app.py .
python tools/hair/build_app.py . --check
node tools/hair/check.mjs
node tools/hair/preview.mjs "../Norne Hair Studio.html"
```

The preview command needs a new output path. It embeds the local maker, Three.js and assets in a standalone HTML file with campaign input and saving disabled. Open it in a WebGL browser, drag to orbit, and use Original and New to compare the two versions from the same angle.

Edit the control points in `styles.js` in millimetres. Positive Y points up and positive Z points forward. `groom.js` samples the neutral cranium, fits the roots and creates the layered ribbons, bound to Head. The reduced model samples fewer rows and fine strands from the same guides. `fiber.js` generates the strand texture and directional highlights. The meshes are created on demand and cached per body and detail level.

The geometry checks use the local portrait test harness. They check the two additions, original IDs, joint weights, finite positions and directions, swatches and visibility on human, elf and half-elf faces. Inspect the front, both temples, crown and nape in the browser when changing the guides.
