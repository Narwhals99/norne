# Tavern tables

The original PNGs are AI-generated artwork for Norne. Rebuild the four WebP files with Node, sharp 0.35.5 and `node tools/tavern/export.cjs` from the repository root. The court is a four-column, two-row sprite sheet in rank order, with a compass in the last square. The crescent in Fanik uses the editable vector artwork in `art/ui/tavern/moon.svg`.

Serve this checkout on a separate origin and open one of these practice tables. The fixtures use synthetic players, local actions and no campaign connection. Reload to restart.

- `tools/tests/preview.html?tavern=bluff`
- `tools/tests/preview.html?tavern=gamb`
- `tools/tests/preview.html?tavern=fanik`
- `tools/tests/preview.html?tavern=gorfog`

Run the browser checks as described in [the regression guide](../tests/README.md).
