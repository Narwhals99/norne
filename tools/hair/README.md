# Procedural hairstyles

These cuts are additional choices. The old styles and face data are unchanged.

| Cut | Saved ID | Preview comparison |
| --- | --- | --- |
| Side Sweep | `windswept` | Side Swept |
| Ranger Shag | `ranger-shag` | Shaggy |
| Warrior Knot | `warrior-knot` | Warrior Tail |
| Coiled Fade | `coiled-fade` | Short Curly |
| River Waves | `river-waves` | Wavy Shoulder |
| Shield Braid | `shield-braid` | Bun Updo |

Run this step from the repository root after [portraits](../portraits/README.md).

```sh
python tools/hair/build_app.py .
python tools/hair/build_app.py . --check
node tools/hair/check.mjs
node tools/hair/preview.mjs "../Norne Hair Studio.html"
node tools/hair/preview.mjs "../Knot and Coils.html" --fade
node tools/hair/preview.mjs "../River Waves and Shield Braid.html" --women
```

The preview command needs a new output path. It embeds the local maker, Three.js and assets in a standalone HTML file with campaign input and saving disabled. Open it in a WebGL browser, drag to orbit, and use Original and New to compare the two versions from the same angle.

Edit the control points in `styles.js` in millimetres. Positive Y points up and positive Z points forward. `groom.js` samples the neutral cranium, fits the roots and creates the layered ribbons, bound to Head. The reduced model samples fewer rows and fine strands from the same guides. `fiber.js` generates the strand texture and directional highlights. The meshes are created on demand and cached per body and detail level.

Edit the knot, curls and shaved sides in `fade.js`. A separate layer blends clipped hair over the current face. The twisted bundles and coils use closed cross sections so the backs stay solid when viewed in profile. The reduced models retain the guide layout and use fewer vertices per curve.

Edit the women's cuts in `women.js`. Shield Braid wraps three continuous bundles around a closed path. River Waves splits at the shoulders. The lower lengths blend into the upper spine and use the maker's `Fit_rogue_hood` morph for the folded hood. The detail cap is read when the maker first builds a cut. See the [graphics register](../../docs/graphics-levels.md) for the sampling levels.

The geometry checks use the local portrait test harness. They check all six additions, original IDs, joint weights, finite positions and directions, swatches and visibility on human, elf and half-elf faces. Inspect the front, both temples, crown and nape in the browser when changing the guides.
