# Graphics levels

Norne is getting five graphics levels. Anything that costs frame time, memory, download or battery is placed on a level when
it is added, and every level below it gets a cheaper version or goes without. The rules agents follow are in `AGENTS.md`;
this file is the plan and the register.

| Level | Meant for | Pictures a second while moving | Sharpness cap | Triangles a picture | Draw calls |
| --- | --- | --- | --- | --- | --- |
| Low | Old phones (about 2018 to 2020, 3 GB or less) | 30 | 1x | 600k | 100 |
| Medium | New phones | 60 | 1.75x | 900k | 150 |
| High | Old computers, built-in graphics | 60 | 2x | 1.5M | 250 |
| Extra | Mid-range computers, a graphics card | 60 | 2x | 3M | 400 |
| Max | Everything on | 60 | 3x | no cap | no cap |

- One setting per device, not per account: `localStorage` key `norne-gfx`, one of `auto`, `low`, `medium`, `high`, `extra`,
  `max`. `auto` starts a phone on Medium and a computer on High, which is how the app looked before levels existed.
- A level is a ceiling. Code may step down by itself on a slow device (the 3D map already lowers its sharpness and forests
  when frames run slow) and back up after a smooth spell, but never past the level the person chose.
- Engines take the level as an option and never decide it themselves: the 3D map is `createMap({ level })`, with its table
  in `map3d/js/levels.js`. The 3D fight areas and the character maker get the same option when they are next worked on.
- Levels change how things look, never what a player can learn. Names, pins, borders, rolls, cards and anything else a player
  needs to see work the same on Low.

## Placing a feature

Measure the change against the version before it: triangles, draw calls, time per picture, memory and download. For the 3D
map, `map3d/tools/bench.cjs` in the private repo gives all but memory for two builds side by side. Software graphics in the
cloud only compare one version with another; say so, and say when a real phone was not tried.

| Cost | What it adds | Lowest level |
| --- | --- | --- |
| Free | Nothing measurable: under 2% time, no draw call, under 5k triangles | Low |
| Light | Under 5% time, under 5 draw calls, under 50k triangles, under 2 MB | Medium (Low too if it carries information) |
| Medium | Under 15% time, under 20 draw calls, under 200k triangles, under 10 MB | High, with a lighter version on Medium when the look depends on it |
| Heavy | More than that | Extra or Max |

Every feature above Low says what the levels below it show: a cheaper version (fewer, smaller, flat colour, still) or
nothing. Add its row to the register below in the same change.

## Register

### 3D map (`map3d/js/levels.js`)

| Feature | Cost | Low | Medium | High | Extra | Max |
| --- | --- | --- | --- | --- | --- | --- |
| Sharpness (screen pixels per CSS pixel) | Heavy on big screens | 1x | 1.75x | 2x | 2x | up to 3x |
| Smoothed edges | Medium | off | on | on | on | on |
| Pictures a second while moving | Medium | 30 | 60 | 60 | 60 | 60 |
| Trees drawn at once | Medium | 12k | 24k | 48k | 64k | 80k |
| Buildings kept from afar (smallest on screen, px) | Light | 9 | 8 | 7 | 6 | 5 |
| Land detail (coarsest on screen, px) | Medium | 11 | 9 | 7 | 6 | 5 |
| Painted building detail (timber framing, lit windows, stone footings, roof courses) | Light | flat colours | on | on | on | on |
| City streets | Light | plain band | cobblestones | cobblestones with lit rounded tops | same | same |
| Chimney smoke | Light | off | on | on | on | on |
| Flags at the city gates (2 draw calls, about 17k triangles, only close in) | Free | still cloth, ragged edge | in the wind | in the wind, holes and a weave up close | same | same |
| Buildings drawn only near and on screen (three tiers) | saves | on | on | on | on | on |
| Water and cloud movement | Light | on | on | on | on | on |

Measured on Drinkhold's redesign (2026-12-16), desktop window 1280 x 800, software graphics, time per picture:

| View | Low | Medium | High | Extra | Max |
| --- | --- | --- | --- | --- | --- |
| Whole map | 315 ms | 401 ms | 584 ms | 517 ms | 551 ms |
| A nation | 369 ms | 540 ms | 643 ms | 637 ms | 627 ms |
| Drinkhold | 216 ms | 298 ms | 315 ms | 320 ms | 323 ms |
| Triangles, a nation | 576k | 625k | 720k | 793k | 810k |

### Character maker hair (`tools/hair/women.js`)

| Feature | Cost at full detail | Low | Medium | High | Extra | Max |
| --- | --- | --- | --- | --- | --- | --- |
| River Waves | Heavy | broad locks, 16k triangles | rounder locks, 31k | fine strands, 98k | full waves, 197k | same |
| Shield Braid | Heavy in software rendering | 96 braid samples, 9k triangles | 144 samples, 18k | 216 samples, 53k | 288 samples, 100k | same |

The two hairstyles use the device setting when built. The phone model caps them at Medium. Auto uses that cap on the phone model and High on the full model. All versions retain the part, crown and length. Each adds one draw call over a bald portrait. The two guides together add about 5 KiB compressed to the maker and reuse the existing strand shader.

Chrome software rendering at 480 × 480, elf Rose in Traveller, full body mesh, one warm-up followed by four frames per cell with pixel readback. Times include the rest of the portrait. These figures compare versions on one computer. A physical phone was not tested. Memory covers the hair's vertex attributes, indices and hood morph before driver copies.

| Measurement | Low | Medium | High | Extra | Max |
| --- | ---: | ---: | ---: | ---: | ---: |
| Bald, ms | 15.9 | 16.5 | 15.7 | 15.1 | 15.8 |
| River Waves, ms | 42.0 | 51.8 | 89.0 | 126.3 | 138.8 |
| Shield Braid, ms | 26.3 | 29.2 | 44.3 | 63.7 | 63.9 |
| River Waves, MiB | 1.24 | 2.15 | 6.46 | 14.36 | 14.36 |
| Shield Braid, MiB | 0.61 | 1.06 | 3.05 | 5.82 | 5.82 |

### Archive Scholar (`tools/scholar`)

Heavy in software rendering. Each level keeps the same wearable pieces. Low and Medium use 128 px embroidery
tiles, High and above use 256 px. Low omits the small bezel studs. The light body caps the outfit at Medium.
Auto uses High on the full body. Extra and Max use the same cuts.

| Archive Scholar | Low | Medium | High | Extra | Max |
| --- | --- | --- | --- | --- | --- |
| Panel grid | 5 × 10 | 7 × 15 | 10 × 21 | 14 × 28 | 14 × 28 |
| Outfit triangles | 18,340 | 25,036 | 36,518 | 55,906 | 55,906 |
| Outfit geometry, MiB | 1.15 | 1.57 | 2.27 | 3.42 | 3.42 |
| Mage frame, ms | 18.1 | 19.5 | 20.8 | 18.5 | 18.6 |
| Scholar frame, ms | 23.2 | 27.2 | 28.9 | 36.6 | 33.3 |

Chrome SwiftShader, 480 × 480, idle full male half-elf without hair, median of seven frames after warmup
with synchronous readback. No physical phone measurements. Mage uses 17,724 outfit triangles and 0.75 MiB of
geometry. Scholar adds four draws (38 total vs 34) and about 9.2 KiB to the gzipped maker. The fitted garment
GLBs are reused. Geometry sizes count attribute, index and morph arrays, excluding texture and driver storage.

### Not placed yet

Tag these when they are next worked on: the 3D fight areas (crowd size, full or light figures, shadows), the character
maker (full or light models), and the heavier effects in the app itself (blurred glass panels, animated stars, the dice
animation, animated emoji).

## Still to do

- A Graphics row in the app's Settings that writes `norne-gfx`, and `js/map3d.js` passing it to the map as `level`.
- The fight areas and the maker reading the same setting.
