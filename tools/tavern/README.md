# Tavern tables

The original PNGs are AI-generated artwork for Norne. Rebuild the four WebP files with Node, sharp 0.35.5 and `node tools/tavern/export.cjs` from the repository root. The court is a four-column, two-row sprite sheet in rank order, with a compass in the last square. The crescent in Fanik uses the editable vector artwork in `art/ui/tavern/moon.svg`.

Serve this checkout on a separate origin and open one of these practice tables. The fixtures use synthetic players, local actions and no campaign connection. Reload to restart.

- `tools/tests/preview.html?tavern=bluff`
- `tools/tests/preview.html?tavern=gamb`
- `tools/tests/preview.html?tavern=fanik`
- `tools/tests/preview.html?tavern=gorfog`

Run the browser checks as described in [the regression guide](../tests/README.md).

## Gambler’s Firzhbal

For a fresh deal, use `?tavern=gamb&deal` as the GM or `?tavern=gamb&deal&player` as Brann.
Use `?tavern=gamb&done` to practice the GM’s late payout decision. Select **3D** at the
table for the moving camera, **Fix view** for a steady shot, and **2D** for the overhead
view. These buttons set the Gambler’s Firzhbal lever in this device’s Custom graphics.

In 3D, each public hand follows its seated figure. The local player’s cards stay
beside the action buttons. In the GM panel, tap, hover or tab to a row to light
up the corresponding hand. Only **Play as** switches the character you control.

The editable geometry, materials, dealer pose, lighting and camera are in `js/salon/`.
The GM panel and player controls are in `js/games.js` and `css/salon.css`. The scene
receives public cards and visual cues. The original game message still contains the
shuffled deck. A face-down card is a display convention, not server-enforced secrecy.
No salon code writes a purse or advances the hand. The existing payout receipt and
hold logic remain authoritative.

The Crow Kenku uses the existing figure maker. Its reproducible look is in
`tools/tavern/dealer.cjs`. To regenerate the dealer after a maker change, run

```sh
python tools/figbake/build_app.py .
node tools/tavern/dealer.cjs
node tools/tests/salon.cjs
```

The salon export records only the rest translations and scales needed to play
Norne’s tavern sitting animation. It omits weapons. The dealer script verifies
the named skeleton before writing the model used for the dealing pose.
Saved looks take precedence over the app’s usual figure selection. A hidden local
maker prepares one seat at a time. If a seat cannot load, the hand and name remain
available. Background patrons and anonymous NPCs use the existing tavern models.

The optional sounds use two cuts of the original generated effects in `foley.wav`.
Rebuild from the repository root with FFmpeg.

```sh
ffmpeg -i tools/tavern/foley.wav -ss 0.29 -t 0.41 -af volume=-10dB -ac 1 -b:a 96k art/ui/tavern/card.mp3
ffmpeg -i tools/tavern/foley.wav -ss 2.50 -t 0.90 -af volume=-2dB -ac 1 -b:a 96k art/ui/tavern/coins.mp3
```
