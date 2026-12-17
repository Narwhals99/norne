# Archive Scholar and Briar Mantle

The maker stores this outfit as `scholar`. It uses the existing Mage garment files on both rigs. Each Scholar load gets a fresh copy of the fitted coat, boots, trousers and split skirt. The sash is a temporary fitting surface for the belt. The original outfit stays selectable.

Run from the repository root after the base maker, race, portrait and hair steps and before the final figure bake step. The installer also supports rebuilding on the current committed page.

```sh
python tools/scholar/build_app.py .
python tools/gfx/build_app.py .
python tools/scholar/build_app.py . --check
python tools/gfx/build_app.py . --check
node tools/scholar/check.mjs
node tools/scholar/check.mjs briar
node tools/scholar/preview.mjs "../Archive Scholar.html"
node tools/scholar/preview.mjs "../Briar Mantle.html" --briar
```

Use a new output path for the offline HTML. It embeds the maker, assets and Three.js, with campaign reads and saving disabled. Open it in a WebGL browser. Drag to rotate and use Mage and Scholar to compare from the same angle. Select Outfit for palettes and pieces.

## Editing the garment

The second outfit, `briar`, reuses the fitted mail, hose and boots from a separate load of `manatarms`.
Edit the swatches, textile tiles and crest clearance in `briar.js`. Edit hood, mantle, cowl, tunic,
satchel and strap patterns in `mantle.js`. Both outfits share the panel and binding helpers in `tailor.js`.
The comparison at `tools/scholar/review.html` starts on a female Crow and uses the same isolated controls
as the offline preview. The Mail and Briar buttons compare outfits without changing the view.

### Archive Scholar

- `design.js` defines the patterns in millimetres, with Y up and Z forward. Both rigs start in a T pose. Change the panel curves and fittings here. The skirt carries the two lower wine panels. The scarf switch controls the upper drape.
- `tailor.js` projects each panel onto the fitted garment, interpolates the four shape targets and normalizes up to four joint influences per vertex. Small solid pieces such as the clasp share one anchor. Batches are grouped by source rigged mesh, garment piece and material.
- `cloth.js` defines the palette, wear dependencies, embroidery repeats, cylindrical hem pattern and [detail settings](../../docs/graphics-levels.md). Reopen the maker after changing Outfit detail in Graphics settings.

The Node check exercises both body meshes at both resolutions with the maker's actual GLBs. It checks joint indices, weights, shape buffers, posed vertices, equipment visibility and switching back to Mage. Visually check the collar, mantle, rolled cuffs and hip case when changing the patterns. These are skinned surfaces without cloth collision, so deep bends and raised arms can overlap the nearby panels.
