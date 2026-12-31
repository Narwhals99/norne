# Character maker

Open the Figure button on My character or an NPC card to edit the 3D figure. The main app opens the maker in an iframe so it can resume without reloading the campaign. The models, textures and head tables live in `maker/assets/`. The Three.js r160 add-ons live in `maker/lib/` and the main library in `vendor/`.

## Editing and rebuilding

The maker page and this guide are generated. Keep changes in the build tools. The base generator is the project working copy at `3d-pieces/maker/`. Its `theme/extract_theme.py` copies fonts, colours and controls from the app styles.

The following steps rebuild the checked-in page using its current head models. Use the same order after refreshing the base generator. To resculpt the heads, follow the individual model builders' Blender instructions instead of passing `--heads-from`.

```sh
python -B tools/bugfolk/build_app.py . --heads-from maker/index.html
python -B tools/faces/build_app.py .
python -B tools/kenku/build_app.py . --heads-from maker/index.html
python -B tools/hair/build_app.py .
python -B tools/scholar/build_app.py .
python -B tools/figshot/build_app.py .
python -B tools/figbake/build_app.py .
python -B tools/gfx/build_app.py .
python -B tools/maker/build_app.py .
```

Each step supports `--check`. Keep the four `heads-*.json` files alongside a split page when reusing models. The last step also copies this guide from `tools/maker/README.md`. Run `node tools/maker/check.cjs` at the repository root with Playwright installed. The check uses isolated local fixtures. Set `CHROME_PATH` to a system browser or use Playwright's Chromium. Set `MAKER_SCREENSHOTS` to an output directory to capture review images.

## Loading and saving

- Each launch takes a snapshot of one card on its own iframe. The parent checks the sending frame, launch ID, account and card before accepting Save. It places a pending record under `norne-maker-out-<launchId>` for `js/sync.js`. The test table updates its in-memory card only.
- Back asks before discarding edits and can close a failed launch even when 3D is unavailable. If a model fails to load, Save stays disabled while the user retries. An initial retry reloads just this maker with the same input.
- Player saves include a full-body picture for Inventory. `tools/figshot/` produces the picture. NPC saves omit it.
- Maker loads specialized head data only once a Lizardfolk, Kenku, Fishfolk or Bugfolk look needs it. The URL includes a content version. Both the normal editor and hidden fighter recordings wait for the selected models.
- The 3D fight page opens `index.html?bake=1&lod` with the look, weapon and ID in the URL fragment. The maker posts a `norne-figbake` response. See `tools/figbake/` for the format.
- Settings pass graphics options through `N.gfxQuery` in `js/gfx.js`. Sharpness, antialiasing, shadows, model detail, hair and outfit detail follow those settings. See `docs/graphics-levels.md`.
