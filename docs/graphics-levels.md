# Graphics levels

Norne has five graphics levels and a Custom mix, in Settings > Graphics. Anything that costs frame time, memory, download or
battery is a lever with a value at each level, and every level below its fullest gets a cheaper version or goes without.
The rules agents follow are in `AGENTS.md`; this file is the plan, the levers and the register of what they cost.

| Level | Meant for | Pictures a second while moving | Triangles a picture | Draw calls |
| --- | --- | --- | --- | --- |
| Low | Old phones (about 2018 to 2020, 3 GB or less) | 30 | 600k | 100 |
| Medium | New phones | 60 | 900k | 150 |
| High | Old computers, built-in graphics | 60 | 1.5M | 250 |
| Extra | Mid-range computers, a graphics card | 60 | 3M | 400 |
| Max | Everything on | 60 | no cap | no cap |

## The setting

- One setting per device, not per account: `localStorage` key `norne-gfx`, one of `auto`, `low`, `medium`, `high`, `extra`,
  `max` or `custom`. `auto` starts a phone on Medium and a computer on High, which is how the app looked before levels.
- Custom is a level with some levers changed: `norne-gfx-c` = `{"base": "<level>", "v": {"<lever>": value}}`. Changing a
  lever while on a level starts Custom from that level; picking Custom again brings back the last mix.
- `js/gfx.js` holds the levers and their values at each level. In the app read them with `N.gfx()` (one object, every lever
  plus `level`, `mode`, `custom` and `sig`); do not read the keys yourself and do not invent your own device checks.
- The app's own effects are switched by data attributes that `render()` puts on `.app`: `data-glass`, `data-depth`,
  `data-vg`, `data-sky`, `data-idle`, `data-dice` (stylesheet rules in `css/gfx.css` and the effect's own file).
- Pages of their own get the level and their levers in the address: `?gfx=<level>&gq=sharp:3,aa:1,...` (`N.gfxQuery`).
  The 3D fight areas read it in `fight/js/levels.js`, the character maker in its `/*GFX*/` block (`tools/gfx/build_app.py`).
  Without it they pick Medium on a phone and High on a computer (the maker: as it always was).
- The 3D map is `createMap({ level, levers })`; `map3d/js/levels.js` `tuned()` lays the levers over the level's row.
- A level is a ceiling. A part may step down by itself on a slow device (the map thins its grass, lowers its sharpness, sets
  its sun shadows and ink pass aside and thins its forests; the fight areas lower their sharpness and then shadows), never up
  past what is set. The map also comes back one level lower on a device where it crashed (below).
- Levels change how things look, never what a player can learn. Names, pins, borders, rolls, cards and anything else a
  player needs work the same on Low.
- Smooth mode and the Depth switch were folded in on 2026-12-16: a device that had Smooth mode on starts on Low, one with
  Depth off starts on Custom with Raised shadows off.

## Placing a feature

A new effect, model or animation is placed in the change that adds it. In order:

1. **Measure** the change against the version before it: triangles, draw calls, time per picture, memory and download.
   For the 3D map, `map3d/tools/bench.cjs` in the private repo gives all but memory for two builds side by side; the
   tools in each part's README do the rest. Software graphics in the cloud only compare one version with another; say
   so, and say when a real phone was not tried. Then give it a cost:

   | Cost | What it adds |
   | --- | --- |
   | Free | Nothing measurable: under 2% time, no draw call, under 5k triangles |
   | Light | Under 5% time, under 5 draw calls, under 50k triangles, under 2 MB |
   | Medium | Under 15% time, under 20 draw calls, under 200k triangles, under 10 MB |
   | Heavy | More than that |

2. **Pick its lever** from the table below.
   - Under an existing lever when it is the same kind of thing that lever already turns down: a new kind of grass goes
     under Trees and plants, a new glow on chat bubbles under Frosted glass or Raised shadows, a new crowd member under
     People in fight areas.
   - A lever of its own when no lever fits, when it is medium or heavy and a player could want it off without losing
     anything else, or when it has its own steps of detail (Hair detail: Coarse, Medium, Fine, Full).
   - Free and light extras go under an existing lever, so the list in Settings stays short.
   - Its group is what it changes: **The app** (the app's own effects: blur, shadows, animation, dice, GIFs), **3D
     picture** (how every 3D picture is drawn: sharpness, edges, frame rate, shadows), **3D places** (what fills the map
     and the fight areas: scenery, trees, buildings, smoke, people) or **Figures and fights** (character models, hair,
     the fight board, the 3D fight areas).
   - A new lever is one line in `LEVERS` in `js/gfx.js`: id, group, name, options, its value at Low, Medium, High,
     Extra and Max, cost, and looks (1 a little, 2 clearly, 3 a lot). Settings shows it from there. Add a row to the
     levers table below. When a page of its own reads it (the fight areas, the maker), add its id to `N.GFX_FIGHT` or
     `N.GFX_MAKER` and read it there (`fight/js/levels.js`, `tools/gfx/build_app.py`); the 3D map reads it in
     `map3d/js/levels.js` `tuned()`.

3. **Pick its level.** First versions go low; the more demanding versions Jack asks for later go up.

   | | Where it goes |
   | --- | --- |
   | A first version | Build it light. On from Low when it is free or a player needs it, otherwise from Medium. If it cannot be made that light, say so with the numbers before placing it higher. |
   | An upgrade Jack asks for (more detail, more of something, a richer effect) | A higher step of the feature's lever, on from at least one level above the version it builds on and no lower than its cost allows: medium from High, heavy from Extra or Max. The earlier version stays as what the levels below show. |

   Do not move an existing feature to another level on your own. The effects that were already on before levels keep
   their place on Medium and High even where they measure heavy, so Auto looks as it did; Low is the way out for a device
   that struggles.

4. **Register it** below, in the same change: its lever, its cost at each level it touches, and what the levels below
   show (the earlier, cheaper version, or nothing).

## The levers

Cost is what the lever adds at its fullest; looks is how much it shows, 1 to 3 (both are on each lever in Settings).

| Lever | What it changes | Options | Low | Medium | High | Extra | Max | Cost | Looks |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Frosted glass | Blurred see-through panels, bars and Meta bubbles | Off, Except chat, Everywhere | Off | Except chat | Everywhere | Everywhere | Everywhere | Heavy | 2 |
| Raised shadows | Soft drop shadows under bubbles, pictures and buttons (`css/depth.css`) | Off, On | Off | On | On | On | On | Heavy | 2 |
| Edge shading | Darker screen edges (`css/vignette.css`) | Off, On | Off | On | On | On | On | Light | 1 |
| Tavern illustrations | Game-specific backgrounds, illustrated fallback cards and crescent wheel | Off, On | Off | On | On | On | On | Medium | 3 |
| Gambler’s Firzhbal | Casino room, seated figures and dealing camera | 2D, Fixed 3D, Moving 3D | 2D | 2D | 2D | Moving 3D | Moving 3D | Heavy | 3 |
| Night sky doodles | Storybook's night sky sketches | Off, On | Off | On | On | On | On | Light | 1 |
| Idle movement | Looping animations, star glints, figures breathing, leaves and grass in the wind | Still, Moving | Still | Moving | Moving | Moving | Moving | Medium | 1 |
| Dice rolls | The rolling dice before a result | Result only, Rolling dice | Rolling dice | Rolling dice | Rolling dice | Rolling dice | Rolling dice | Light | 3 |
| Attack animations | Camera zoom and shake on the fight board | Calm, Full | Calm | Full | Full | Full | Full | Light | 2 |
| GIFs and emoji | GIFs and animated emoji move, or show their first frame | Still, Moving | Still | Moving | Moving | Moving | Moving | Light | 2 |
| Sharpness | Screen pixels per CSS pixel in every 3D picture (each part's own steps, below) | Low to Max | Low | Medium | High | Extra | Max | Heavy | 3 |
| Smooth edges | Antialiasing in every 3D picture (software graphics make it look heavy, see below) | Off, On | Off | On | On | On | On | Medium | 2 |
| Frame rate | Most pictures a second in the 3D map and fight areas | 30, 60 | 30 | 60 | 60 | 60 | 60 | Heavy | 2 |
| Shadows | Fight areas and maker; map at Fine: the sun's shadows, stronger light, glints on water | Off, Hard, Soft, Fine | Off | Hard | Soft | Soft | Fine | Heavy | 3 |
| Scenery detail | Map: buildings from afar and land; fight areas: leaf cards, ground, far rows, lamps | Low to Max | Low | Medium | High | Extra | Max | Medium | 2 |
| Trees and plants | Map: trees drawn at once; fight areas: grass tufts | Low to Max | Low | Medium | High | Extra | Max | Medium | 2 |
| Buildings | Map: painted detail, cobbles, flags, ordinary towns in timber and tile | Flat, Painted, Full | Flat | Painted | Full | Full | Full | Light | 2 |
| Smoke and sunbeams | Map: chimney smoke, sun rays at Sun rays; fight areas: smoke puffs and sun shafts (Sun rays as Full) | Off, Some, Full, Sun rays | Off | Some | Full | Full | Sun rays | Light | 2 |
| Grass and leaves up close | Map, close in: trees with leaves, grass, flowers, crops, hedges, stones, richer land, river shores | Off, Some, Full | Off | Off | Off | Some | Full | Heavy | 3 |
| Map style | Map: a finishing pass. Shaded: soft dark where things meet, lamp glow, warmer colour. Inked: ink outlines too | Plain, Shaded, Inked | Plain | Plain | Plain | Inked | Inked | Heavy | 3 |
| People in fight areas | The tavern and street crowd | None, Some, Busy, Packed | None | Some | Busy | Packed | Packed | Heavy | 2 |
| Character models | Board figures: coarser heads and fewer segments round bodies and hair; maker: the light model files | Light, Full | Light | Full | Full | Full | Full | Medium | 1 |
| Hair detail | Maker: strands in River Waves and Shield Braid (below) | Coarse, Medium, Fine, Full | Coarse | Medium | Fine | Full | Full | Heavy | 2 |
| Outfit detail | Archive Scholar and Briar Mantle panels, fittings and embroidery | Coarse, Medium, Fine, Full | Coarse | Medium | Fine | Full | Full | Heavy | 2 |
| Figures on the fight board | 3D figures or the round tokens | Tokens, Figures | Figures | Figures | Figures | Figures | Figures | Heavy | 3 |
| 3D fight areas | Test mode fights in the 3D fight areas, or on the flat board | Off, On | On | On | On | On | On | Heavy | 3 |

Sharpness, screen pixels per CSS pixel (never more than the screen has). Each part keeps what it drew before levels on
Medium and High; the board's figures are a small picture, so they stay as sharp as the screen (`N.GFX_SHARP` in
`js/gfx.js`, copied in each part):

| Part | Low | Medium | High | Extra | Max |
| --- | --- | --- | --- | --- | --- |
| Fight board figures (more while the attack camera zooms) | 1x | up to 4x | up to 4x | up to 4x | up to 4x |
| 3D map | 1x | 1.75x | 2x | 2x | 3x |
| 3D fight areas | 1x | 1.5x | 2x | 2x | 3x |
| Character maker | 1x | 2x | 2x | 2x | 3x |

## Register

Measured 2026-12-16 in the cloud: Chrome with software graphics, so the numbers compare one setting with another and are
not what a phone does. A real phone's graphics chip does blur, shadows and smoothing far faster. Not yet tried on a real
phone at each level.

### The app's own effects

Phone screen 390 x 844 at 3x, the processor slowed 4 times, CPU and graphics time added up over all threads:

| Test | Medium | Low | One lever changed from Medium |
| --- | --- | --- | --- |
| Scrolling the Everyone chat for 4 s | 6.4 s | 3.0 s | Frosted glass Off 3.4 s, Everywhere 7.4 s; Raised shadows Off 3.5 s; both Off 3.2 s; Edge shading Off 6.2 s; Night sky doodles Off 6.1 s; Idle movement Still 5.9 s |
| Sitting still in a chat for 5 s | 4.3 s | 1.0 s | Idle movement Still 1.1 s |
| A dice roll, 3 s | 7.1 s | | Result only 2.3 s; Frosted glass Off 2.5 s (the roll's full-screen blur is most of it; the dice themselves add about 12%) |
| An attack on the fight board, 4 s | 15.0 s | | Attack animations Calm 14.7 s (about 2%) |

Frosted glass and Raised shadows cost together: the blur redraws the shadowed things under it, so turning off either takes
off most of the cost. Lower levels: Low has neither; Medium keeps the glass off the chat's Meta bubbles (as phones were).
GIFs could not be measured here (they come from the internet); Still draws each GIF's first frame once.

### Fight board figures

Six figures on the phone board, 5 s with the figures breathing:

| Setting | Time | Pictures drawn | Triangles |
| --- | --- | --- | --- |
| Medium | 17.8 s | 58 | 330k |
| Idle movement Still (figures only move when something happens) | 1.2 s | none needed | 330k |
| Sharpness Low (1x) | 17.1 s | 67 | |
| Smooth edges Off | 16.8 s | 71 | |
| Character models Light | | | 36% fewer: 36k a figure instead of 56k (60 looks), built 30% faster |
| Low | 1.2 s | none needed | |

Light models are the same figures with a coarser head (2,700 triangles a layer instead of 7,300) and 0.6 of the segments
round bodies, clothes and hair (never under 12); at board size they look the same.

### 3D fight areas (`fight/js/levels.js`)

Phone 390 x 844 at 3x (desktop 1280 x 800 at 2x), seed 11 by day, with the page's own slow-frame step-down off
(`&shot=1`). Time per picture is software graphics; draw calls and triangles are what a real device draws too:

| Area | Low | Medium | High | Extra | Max |
| --- | --- | --- | --- | --- | --- |
| Tavern, phone | 76 ms, 68 calls, 74k | 259 ms, 242 calls, 172k | 426 ms, 417 calls, 259k | 488 ms, 567 calls, 327k | 886 ms, 567 calls, 327k |
| Streets, phone | 172 ms, 53 calls, 93k | 624 ms, 142 calls, 190k | 1114 ms, 236 calls, 300k | 1166 ms, 324 calls, 376k | 2555 ms, 324 calls, 378k |
| Wilderness, phone | 98 ms, 67 calls, 78k | 364 ms, 120 calls, 81k | 669 ms, 120 calls, 102k | 722 ms, 120 calls, 102k | 1564 ms, 120 calls, 108k |
| Tavern, desktop | 236 ms, 79 calls | 886 ms, 253 calls | 1486 ms, 428 calls | | 1654 ms, 578 calls |
| Wilderness, desktop | 222 ms, 73 calls | 778 ms, 126 calls | 1606 ms, 126 calls | | 1822 ms, 126 calls |

One lever changed from Medium, phone (Tavern and Wilderness unless said; the same test runs about 15% apart):

| Lever | Change |
| --- | --- |
| Shadows Off | 27% and 39% less time, 99 and 52 fewer draw calls |
| Shadows Soft (the crowd casts shadows too) | 15% and 5% more, 33 more calls in the tavern |
| Shadows Fine (4096 map) | 14% and 66% more |
| Smooth edges Off | 24% and 27% less |
| Sharpness Low (1x) / High (2x) | 37% and 50% less / 52% and 56% more |
| People None / Busy / Packed (Tavern) | 24% less, 117 fewer calls, 98k fewer triangles / 7% more, 107 more calls, 87k more / 28% more, 218 more calls, 155k more |
| Scenery Low / High / Max (Streets, Wilderness) | the same / 36k and 16k more triangles / 38k and 19k more; time within the noise |
| Trees and plants Low / High / Max (Wilderness) | the same triangles / 5k more / 8k more; time within the noise |
| Smoke and sunbeams Off / Full (Streets) | within the noise / 20% more (the puffs are see-through and overlap) |
| Frame rate 30 | half the pictures while the camera moves |

Smooth edges cost a quarter of the time here because software graphics draws every sample with the processor. A phone's
graphics chip smooths edges in its own tile memory for little, which is why it stays on from Medium; the fight areas used
to switch it off on sharp phone screens. Low draws at 1x with no smoothing, no shadows, nobody in the tavern or street,
the old phone scenery with half the far trees and half the grass, no smoke and 30 pictures a second, about a third of
Medium's time. Medium is the page as phones had it (1.5x, hard shadows, the phone crowd and scenery), High as computers
had it.

Over budget: the tavern on Medium draws 242 times a picture (budget 150), on High 417 (250) and on Extra 567 (400). The
crowd (each person is several meshes) and the shadow pass are most of it.

### Character maker

One figure, so its cost is small next to the fight areas. Low draws at 1x with no smoothing or shadows and loads the light
model files; Medium and High are the maker as it always was (2x, smooth edges, soft shadows from a 2048 map); Max is 3x
with a 4096 shadow map.

### 3D map (`map3d/js/levels.js`)

| Feature | Lever | Cost | Low | Medium | High | Extra | Max |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Sharpness (screen pixels per CSS pixel) | Sharpness | Heavy on big screens | 1x | 1.75x | 2x | 2x | up to 3x |
| Most pixels in the picture (millions; a softer picture on bigger screens) | Sharpness | Heavy on big screens | 2.1 | 2.6 | 3.7 | 3.7 | 4.6 |
| Smoothed edges | Smooth edges | Medium | off | on | on | on | on |
| Pictures a second while moving | Frame rate | Medium | 30 | 60 | 60 | 60 | 60 |
| Trees drawn at once | Trees and plants | Medium | 12k | 24k | 48k | 64k | 80k |
| Buildings kept from afar (smallest on screen, px) | Scenery detail | Light | 9 | 8 | 7 | 6 | 5 |
| Land detail (coarsest on screen, px) | Scenery detail | Medium | 11 | 9 | 7 | 6 | 5 |
| Painted building detail (timber framing, lit windows, stone footings, roof courses) | Buildings | Light | flat colours | on | on | on | on |
| Ordinary towns built with the redesigned cities' houses: timber framing, lit windows, stone footings, tiled mossy roofs (`dress` in style.js) | Buildings (Full) | Medium (about 14 draw calls, 1% time) | plain houses | plain houses | on | on | on |
| Trees with crowns of leaves, fronds on palms, the trees in towns too (close in only) | Grass and leaves up close | Heavy | faceted | faceted | faceted | leaves | leaves |
| Grass, flowers, crops, hedges, bushes and stones on the ground (close in only) | Grass and leaves up close | Medium | none | none | none | thinner | all |
| Broad dabs of colour on the land, shores along the rivers (close in only) | Grass and leaves up close | Light | even land | even land | even land | on | on |
| Contact shading, lamp glow and a warmer grade (one pass over the picture, from its depth) | Map style (Shaded) | Heavy | none | none | none | on | on |
| Ink outlines, fading out under the fog of war and from far off (in the same pass) | Map style (Inked) | Light | none | none | none | on | on |
| City streets | Buildings | Light | plain band | cobblestones | cobblestones with lit rounded tops | same | same |
| Fog of war over what a player has not come to know (game information, no lever). Nothing is built or grown under it (towns, bridges, ships, trees, smoke, flags); borders and names show over it | none | Saves: with two towns explored, picture time -24% (whole map), -30% (a nation), -25% (over a fogged city), about -4% over an explored city on a computer; a Low phone -18% to -31%; draw calls -7 to -22, triangles -40% to -70%, about 30 fewer meshes. The fog itself: 1.5 MB, redrawing it after a change 40 to 60 ms once; a reveal over an unbuilt town makes the map again | on | on | on | on | on |
| Chimney smoke | Smoke and sunbeams | Light | off | on | on | on | on |
| Flags at the city gates (2 draw calls, about 17k triangles, only close in) | Buildings | Free | still cloth, ragged edge | in the wind | in the wind, holes and a weave up close | same | same |
| Buildings drawn only near and on screen (three tiers) | | saves | on | on | on | on | on |
| Stone city facades: arcades, shop fronts, doors, arched windows, tile friezes, dome ribs, the stadium's crowd (Prince City) | Buildings | Medium | flat colours | on | on | on | on |
| Stone city ornaments up close: window frames, blue shutters, iron balconies, flowers | Buildings | Light | off | off | on | on | on |
| Garrison and bug folk facades: clay walls with round and six-sided windows, teal doors, honeycomb friezes; casino arcades and arched windows glowing in the dome's colour, gilt frames, strings of bulbs, bulb-ringed domes; the fort's turf; windmill sails of canvas on laths (Fort Storm & Intznof) | Buildings | Medium (part of the facades above) | flat colours | on | on | on | on |
| Glowing casino signs: an emblem (dice, a spade, a beetle in a laurel, cards, a star) in light on a dark board, a border of bulbs (2 draw calls with their posts, close in only) | Buildings | Light | a plain glow in the sign's colour | on | on | on | on |
| The star fort, its camp and wagons, soldiers, crowds of gamblers, casinos, hive towers, windmills (the city's layout, the same at every level) | | Light | on | on | on | on | on |
| Windmill sails turning | Buildings (with the banners' wind) | Free | still | still | turning | same | same |
| Old royal stone facades: big weathered blocks patched with newer stone, soot under the cornices, heavy doors, boarded shop fronts, tall arched windows (many shuttered or boarded, few lit); the Daro banner (blue, a green band, white stars) (Eundir City) | Buildings | Medium (part of the facades above; about the same time as the facades it replaces) | flat colours | on | on | on | on |
| Odd circles in the Warrens' yards: two rings, runes, a seven-pointed star, a faint violet glow (1 draw call, close in only, still) | Buildings | Light | one faint ring | on | on | on | on |
| The Green Keep in its ward, the king's walls with round towers and gatehouses, barricades, a breach, the royal catacombs, roofless houses, fishers' boats and nets, shrines (the city's layout, the same at every level) | | Light | on | on | on | on | on |
| Smoke from a few burnt-out houses | Smoke and sunbeams (with chimney smoke) | Light | off | on | on | on | on |
| Palms along the casino strip and the bug folk's avenues | Buildings (avenue trees) | Light | none | on | on | on | on |
| The bug folk's banners on poles along their streets | Buildings (banners) | Light | none | still | in the wind | same | same |
| Golden city facades: gold walls with white marble trim, colonnaded ground floors, carved entablatures, framed windows with pediments, roof gardens, mirror panels and gold leaf on flat roofs, ribbed gold domes, mirrors showing the sky, the gold stadium's crowd (Mara) | Buildings | Medium (part of the facades above) | flat colours | on | on | on | on |
| Golden city ornaments up close: pilasters, carved rosettes, vines on the window sills | Buildings (ornaments) | Light | off | off | on | on | on |
| Gold catching the sun (a sheen from the light's direction on gold walls, domes and roofs) | | Free | on | on | on | on | on |
| The marble forum and its gold-domed rotunda, wind turbines, water wheels, the solar tower and its mirror rings, the solar furnace, the observatory on its terraces, the gold stadium, guild halls, the giant statue, kapok groves (the city's layout, the same at every level) | | Light | on | on | on | on | on |
| Wind turbine blades and water wheels turning | Buildings (with the banners' wind) | Free | still | still | turning | same | same |
| Raised walkways between the kapoks in a park | Buildings (skybridges) | Free | none | none | on | on | on |
| A mirror in the solar field catching the eye now and then | Shadows (Fine, with the glints) | Free | none | none | none | none | on |
| Small pieces of a look city leave sooner from afar (`farCap` in kit.js LOOKS: domed huts, onion crowns, porticos, sheds, ponds, mill chimneys, windmills; signs, posts, sentry boxes, the gatehouse; roofless houses, the mausoleum) | | saves | on | on | on | on | on |
| Paved city ground (squares, quaysides, the ground between houses), only where paved | Buildings | Light | plain stone colour | laid flagstones up close | same | same | same |
| Banners on poles, facades and the stadium | Buildings | Light | none | still | still | same | same |
| Banners stirring in the wind | Buildings | Free | still | still | in the wind | same | same |
| Rows of trees along avenues and riverside walks | Buildings | Light | none | on | on | on | on |
| Covered bridges between upper floors across streets | Buildings | Free | none | none | on | on | on |
| One mesh per model for a city with a look; far meshes skipped off screen | | saves | on | on | on | on | on |
| The sun's own shadows: buildings, trees, ships and flags shade the ground, the water and each other (a 4096 shadow picture, 2048 on a phone; from a region away and closer) | Shadows (Fine) | Heavy | none | none | none | none | on |
| Stronger light: a warmer, brighter sun, cooler blue shade, deeper cloud shadows | Shadows (Fine) | Free | plain | plain | plain | plain | on |
| The sun glinting off the sea, lakes and rivers (most when the view faces the sun) | Shadows (Fine) | Light | none | none | none | none | on |
| Sun rays: soft beams of light slanting down from the sun through gaps in the clouds, and the haze and low sky glowing towards the sun (1 draw call) | Smoke and sunbeams (Sun rays) | Light | none | none | none | none | on |
| Water and cloud movement | Idle movement (Still: the map only draws when moved) | Light | on | on | on | on | on |

Measured on Drinkhold's redesign (2026-12-16), desktop window 1280 x 800, software graphics, time per picture:

| View | Low | Medium | High | Extra | Max |
| --- | --- | --- | --- | --- | --- |
| Whole map | 315 ms | 401 ms | 584 ms | 517 ms | 551 ms |
| A nation | 369 ms | 540 ms | 643 ms | 637 ms | 627 ms |
| Drinkhold | 216 ms | 298 ms | 315 ms | 320 ms | 323 ms |
| Triangles, a nation | 576k | 625k | 720k | 793k | 810k |

Measured on Prince City's redesign (2026-12-16), same setup, after the changes above (time per picture, triangles, draw
calls). The city's layout is the same at every level; only the rows above change. Against the version before (main): over
Prince City +13% time on Low, +30 to 40% on Medium and High, about twice the building triangles (88k to 190k) and 15 more
draw calls; a nation or the whole map about the same time; Drinkhold's view 10 fewer draw calls. Loading takes about
0.3 s longer (the city's layout: 0.2 s on this computer).

| View | Low | Medium | High | Extra | Max |
| --- | --- | --- | --- | --- | --- |
| Prince City | 358 ms, 397k, 74 | 523 ms, 454k, 79 | 589 ms, 458k, 80 | 506 ms, 462k, 78 | 495 ms, 473k, 77 |
| Close over the Capitol | 343 ms, 359k, 70 | 463 ms, 415k, 73 | 448 ms, 420k, 74 | 481 ms, 425k, 72 | 461 ms, 436k, 73 |
| A nation | 308 ms, 443k, 95 | 537 ms, 580k, 98 | 741 ms, 767k, 99 | 652 ms, 807k, 102 | 700 ms, 869k, 102 |
| Whole map | 460 ms, 617k, 46 | 618 ms, 651k, 47 | 665 ms, 683k, 51 | 777 ms, 784k, 57 | 860 ms, 845k, 56 |

Measured on Fort Storm & Intznof's redesign (2026-12-16), same setup, the version before (main, with Prince City and Max
lighting) and after in the same run (time per picture, triangles, draw calls). The city's layout is the same at every
level. Over the city about +25% time on Low and +35 to 70% from Medium up, building triangles 45k to 130k on Low and 175k
on Max, about 28 more draw calls; a nation on Low about the same time at 100 draw calls (its budget, from 94; the far
caps in the look's `farCap` hold it there), on High +6%, on Max +19%. Loading takes about 0.2 to 0.4 s longer. Other
cities' layouts are byte for byte the same.

| View | Before | After |
| --- | --- | --- |
| Fort Storm & Intznof, Low | 383 ms, 297k, 37 | 477 ms, 397k, 64 |
| Fort Storm & Intznof, Medium | 371 ms, 299k, 38 | 627 ms, 432k, 66 |
| Fort Storm & Intznof, High | 447 ms, 301k, 37 | 607 ms, 434k, 66 |
| Fort Storm & Intznof, Max | 649 ms, 310k, 36 | 1105 ms, 443k, 67 |
| Phone over the Strip, Medium | 365 ms, 324k, 38 | 523 ms, 452k, 53 |
| A nation, Low | 398 ms, 94 calls | 399 ms, 500k, 100 |
| A nation, High | 791 ms, 94 calls | 841 ms, 845k, 120 |
| A nation, Max | 1154 ms, 97 calls | 1371 ms, 129 calls |

Measured on Eundir City's redesign (2026-12-16), same setup, main and the redesign in the same run. Over the city about
+28% time on Low and +35 to 55% from Medium up, building triangles 56k to 127k on Low and 162k on Max, about 20 more draw
calls. Daro's nation view on Low the same time at 54 draw calls (from 42); Ondari's view and the whole map the same. The
new facade painting (style 17) against the shop-front painting it replaces, same layout: within the noise. Other cities'
layouts are byte for byte the same.

| View | Before | After |
| --- | --- | --- |
| Eundir City, Low | 328 ms, 287k, 35 | 420 ms, 370k, 55 |
| Eundir City, Medium | 423 ms, 290k, 35 | 576 ms, 390k, 57 |
| Eundir City, High | 406 ms, 294k, 35 | 591 ms, 394k, 57 |
| Eundir City, Max | 673 ms, 306k, 35 | 1045 ms, 406k, 56 |
| Phone over the Green Keep, Medium | 408 ms, 313k, 42 | 568 ms, 413k, 62 |
| Daro's nation, Low | 378 ms, 421k, 42 | 354 ms, 445k, 54 |
| Daro's nation, High | 756 ms, 709k, 44 | 724 ms, 762k, 63 |
| Daro's nation, Max | 1138 ms, 803k, 42 | 1073 ms, 901k, 62 |
| Whole map, Low | 649 ms, 577k, 49 | 644 ms, 582k, 56 |

Measured on Mara's redesign (2026-12-16), same setup, the version before (main, with Fort Storm & Intznof) and after in
the same run (time per picture, triangles, draw calls). The city's layout is the same at every level; Low drops the
painting, High adds the ornaments, the turning blades and wheels and the park walkways, Max the mirrors' glints. Over
the city +6% time on Low, +23 to 25% on Medium and High, +34% on Max; building triangles 57k to 118k on Low and 77k to
152k on Max; about 27 more draw calls (one a model of the city's own). From a nation away about the same time, 18 more
draw calls (the forum, the turbines, the solar tower, the observatory and the stadium stay in view, `farCap` 8); from
the whole map 3 more (the gold dome, the forum and the bridges), as the far caps drop the rest. Mara's buildings go from
323 to 3,000 (Low) and 3,678 (High and up), about 0.3 MB of instance data. `js/kitgold.js` adds 15 KB to the download
(gzip). Loading takes about 0.4 to 0.9 s longer. Other cities' layouts are byte for byte the same.

| View | Before | After |
| --- | --- | --- |
| Mara, Low | 435 ms, 576k, 40 | 462 ms, 647k, 67 |
| Mara, Medium | 493 ms, 579k, 41 | 608 ms, 668k, 68 |
| Mara, High | 501 ms, 583k, 41 | 626 ms, 672k, 69 |
| Mara, Max | 838 ms, 596k, 44 | 1125 ms, 681k, 71 |
| Phone over the forum, Medium | 399 ms, 336k, 37 | 466 ms, 422k, 61 |
| A nation round Mara, Low | 457 ms, 770k, 39 | 451 ms, 779k, 57 |
| A nation round Mara, High | 1002 ms, 1650k, 44 | 935 ms, 1661k, 67 |
| A nation round Mara, Max | 1832 ms, 1945k, 49 | 1776 ms, 1974k, 79 |
| Whole map, Low | 353 ms, 279k, 40 | 352 ms, 281k, 43 |
| Whole map, Max | 649 ms, 349k, 51 | 621 ms, 351k, 57 |

Max lighting (2026-12-16, `map3d/js/sun.js`: the sun's shadows, sun rays, stronger light, glints), same setup, Max with and
without it. Below Max the pictures and the times are the same as before (pixel compare within the renderer's own
run-to-run noise; times within the noise, same triangles and draw calls). The shadow picture is drawn again every picture
the map draws, from the buildings, trees and flags only (the hills' shadows are baked); it is skipped from a region away
up (the view more than about 200 units out). GPU memory: the 4096 shadow picture is about 80 MB (64 MB depth and 16 MB of
unused colour); a phone steps down to 2048, about 20 MB. Software graphics draw a big depth picture slowly; a graphics card
does it far faster, so the time here is the worst case.

| View | Max before | Max with lighting | Shadows off | Sun rays off | Shadow pass |
| --- | --- | --- | --- | --- | --- |
| Prince City | 475 ms | 848 ms | 548 ms | 869 ms | 59 calls, 231k triangles |
| Close over the Capitol | 450 ms | 814 ms | 522 ms | 853 ms | 59 calls, 231k triangles |
| A nation | 633 ms | 968 ms | 661 ms | 956 ms | 67 calls, 329k triangles |
| Whole map | 560 ms | 587 ms | 594 ms | 592 ms | skipped |
| Phone over Prince City | 537 ms | 870 ms | 616 ms | 820 ms | 59 calls, 231k triangles |

So the shadows are most of it (about +60% time and the buildings and trees drawn twice), the sun rays are within the
noise (one draw call), and the stronger light and glints about +10 to 15%. A 2048 shadow picture instead of 4096 saves
about 10 to 20% here and is softer.

The inked close-up look (2026-12-21, `map3d/js/style.js`), same setup, before and after (time, triangles, draw calls). Low
and Medium are unchanged: the same triangles and draw calls, and the pictures and times within the run-to-run noise.

| View | Before | After |
| --- | --- | --- |
| A village, High | 237 ms, 559k, 50 | 239 ms, 570k, 64 |
| A village, Extra | 328 ms, 560k, 48 | 665 ms, 1173k, 69 |
| A village, Max | 522 ms, 568k, 49 | 1205 ms, 1273k, 67 |
| Prince City, High | 440 ms, 419k, 76 | 461 ms, 430k, 88 |
| Prince City, Extra | 394 ms, 423k, 75 | 679 ms, 666k, 94 |
| Prince City, Max | 710 ms, 433k, 77 | 1220 ms, 678k, 94 |
| A nation, Max | 925 ms, 796k, 90 | 1176 ms, 812k, 107 |
| Phone over a village, Extra | 270 ms, 335k, 41 | 841 ms, 614k, 62 |
| Phone over a village, Max | 386 ms, 345k, 41 | 957 ms, 672k, 61 |

One lever changed from Max, over the village: Grass and leaves Off 555 ms, Some within the noise of Full
(the leaves on the trees are most of the cost, and both have them); Map style Plain 1000 ms, Shaded about the same as
Inked. All of it is close in only except the finishing pass. A device that cannot keep up eases off (see Crash safety
below); it comes back after a smooth spell. Not tried on a real graphics
card yet.

### 3D map crash safety (2026-12-22)

Jake's laptop (GTX 1080) crashed on the map while phones run High and Max. Phones draw WebGL straight on their graphics chip;
a Windows browser turns every shader into Direct3D's language first and often runs on a laptop's small built-in chip instead
of its real card, so a computer can do worse than a phone. What the map does about it (`map3d/js/engine.js`, `js/map3d.js`):

- **Shaders made ready before the first picture** (`renderer.compileAsync`, the browser's background compiling). Before,
  all of them (22 programs on Max, the biggest 56 KB) were compiled inside the first picture, which stalls the page and the
  graphics card's watchdog with it.
- **Pixel budget** per level (the row above). A 1920 x 1080 screen at its own size is never cut; a sharp laptop screen is.
  Software GL, Prince City close up: 1920 x 1080 at 150% on High 1481 -> 1315 ms a picture (sharpness 1.5 -> 1.34).
- **Easing off within about a second.** Down in this order: grass two steps thinner, a softer picture (half steps above
  1.5x), no sun shadows, no ink pass, fewer trees; back up the other way round after a smooth spell. A step comes after 90
  moving pictures mostly slower than 30 a second, or as soon as 1.5 s has gone on pictures slower than 150 ms (then three steps
  at once). Before, only the grass, sharpness and trees stepped, and only after 90 moving pictures: on Max on software GL
  (1.6 s a picture) that was over two minutes; now grass, shadows, ink and trees are eased off within 9 seconds.
- **One level lower after a crash.** The graphics card dropping the map (`webglcontextlost`, a driver reset) makes it again
  one level lower at once; a page that died with the map on screen comes back one level lower. That holds on that device
  while the graphics setting stays as it was (`norne-map3d-cap`); picking another level tries it again. After a crash on Low
  the switch turns itself off, as before. Settings > Graphics says so.
- **Which graphics card drew it**, in Settings > Graphics under the 3D map switch (the browser's own name for it). A browser
  drawing without the card (SwiftShader, Basic Render) says so.

None of it changes a picture at a level a device keeps up with. Not tried on a real graphics card or Windows here.

### Character maker human faces (`tools/faces/`, Character models lever)

| Feature | Cost | Light (Low) | Full (Medium and up) |
| --- | --- | --- | --- |
| The 18 human faces: a head of their own with painted skin, eyes and lashes | Light | 3,900 triangles, no crease picture | 8,300 triangles, with creases and pores |

Against the faces they replace, software rendering at 390 x 700, Hero in Traveller, the whole portrait:

| Measurement | Low before | Low now | Max before | Max now |
| --- | ---: | ---: | ---: | ---: |
| Time per picture | 19 ms | 20 ms | 69 ms | 73 ms |
| Draw calls | 17 | 16 | 30 | 29 |
| Triangles | 8.8k | 10.5k | 49.6k | 48.9k |
| The head in memory | 236 KB | 213 KB | 1,053 KB | 528 KB |
| Download for one face | 123 KB | 108 KB | 140 KB | 235 KB |

### Character maker hair (`tools/hair/women.js`, Hair detail lever)

| Feature | Cost at full detail | Coarse (Low) | Medium (Medium) | Fine (High) | Full (Extra) | Full (Max) |
| --- | --- | --- | --- | --- | --- | --- |
| River Waves | Heavy | broad locks, 16k triangles | rounder locks, 31k | fine strands, 98k | full waves, 197k | same |
| Shield Braid | Heavy in software rendering | 96 braid samples, 9k triangles | 144 samples, 18k | 216 samples, 53k | 288 samples, 100k | same |

The two hairstyles take the Hair detail lever when built (the maker reads it from its address, `GFX.hair`; opened on its own, Fine). The light character models cap them at Medium. All versions retain the part, crown and length. Each adds one draw call over a bald portrait. The two guides together add about 5 KiB compressed to the maker and reuse the existing strand shader.

Chrome software rendering at 480 × 480, elf Rose in Traveller, full body mesh, one warm-up followed by four frames per cell with pixel readback. Times include the rest of the portrait. These figures compare versions on one computer. A physical phone was not tested. Memory covers the hair's vertex attributes, indices and hood morph before driver copies.

| Measurement | Low | Medium | High | Extra | Max |
| --- | ---: | ---: | ---: | ---: | ---: |
| Bald, ms | 15.9 | 16.5 | 15.7 | 15.1 | 15.8 |
| River Waves, ms | 42.0 | 51.8 | 89.0 | 126.3 | 138.8 |
| Shield Braid, ms | 26.3 | 29.2 | 44.3 | 63.7 | 63.9 |
| River Waves, MiB | 1.24 | 2.15 | 6.46 | 14.36 | 14.36 |
| Shield Braid, MiB | 0.61 | 1.06 | 3.05 | 5.82 | 5.82 |

### Briar Mantle (`tools/scholar/mantle.js`)

Heavy in software rendering at every setting. Outfit detail controls cloth subdivisions, embroidery and curved
fittings. All pieces remain available at Low. The light body caps detail at Medium. The hood adjusts to the Rook
crest at every setting.

| Measurement | Low | Medium | High | Extra | Max |
| --- | ---: | ---: | ---: | ---: | ---: |
| Hood segments across | 24 | 36 | 48 | 66 | 66 |
| Textile tile width, px | 128 | 128 | 256 | 256 | 256 |
| Outfit triangles | 17,304 | 25,832 | 38,008 | 60,980 | 60,980 |
| Outfit geometry, MiB | 1.11 | 1.64 | 2.37 | 3.73 | 3.73 |
| Man-at-arms frame, ms | 15.1 | 14.8 | 12.6 | 12.5 | 13.0 |
| Briar Mantle frame, ms | 32.2 | 33.8 | 37.0 | 45.6 | 42.7 |

Same 480 × 480 SwiftShader test as Archive Scholar below, varying only Outfit detail on the full body to isolate
its cost. Man-at-arms has 15,228 outfit triangles and 0.68 MiB of geometry. Briar adds 18 draws (40 total vs 22)
and about 5.2 KiB gzipped to the maker. Geometry counts exclude the spare hood positions, textures and driver
storage. The outfit uses existing GLBs. No physical phone timing.

### Archive Scholar (`tools/scholar`)

Heavy in software rendering. Each level keeps the same wearable pieces. Low and Medium use 128 px embroidery
tiles, High and above use 256 px. Low omits the small bezel studs. The light body caps the outfit at Medium.
Outfit detail controls the pattern density. A standalone maker defaults to Fine. Extra and Max use the same cuts.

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

### Character maker head loading

All levels load the selected family's models on first use. The **Character models** lever still chooses
the light or full mesh. Both sets ship together within a family. A default human downloads no special
head tables. The first selection of Lizardfolk adds 0.22 MB gzip, Fishfolk 0.38 MB, Kenku 2.43 MB and
Bugfolk 2.83 MB. Each table is reused across variants and bodies. The hidden fighter recorder waits for
the requested family too. Switching between all four in one session still loads all four tables.

Compared with `0a0bf1c`, a cold default human in Chrome 159 at 390 × 844, DPR 1 on desktop Radeon
graphics, served locally with gzip and external fonts disabled. The frame times are medians of 11 warm
frames with synchronous pixel readback. The renderer counts cover geometries and textures, excluding
browser heap and driver allocation sizes. The new logic adds no meshes or per-frame rendering effects.

| Level | Download MB, before → after | Frame ms, before → after | Draws | Triangles | Geometries / textures |
|---|---:|---:|---:|---:|---:|
| Low | 6.71 → 0.85 | 1.1 → 1.1 | 24 | 11,610 | 24 / 36 |
| Medium | 6.89 → 1.04 | 1.3 → 1.3 | 24 | 25,022 | 24 / 38 |
| High | 6.89 → 1.04 | 1.3 → 1.3 | 24 | 25,022 | 24 / 38 |
| Extra | 6.89 → 1.04 | 1.2 → 1.1 | 24 | 25,022 | 24 / 38 |
| Max | 6.89 → 1.04 | 1.2 → 1.2 | 24 | 25,022 | 24 / 38 |

## Still to do

- Try each level on a real old phone, a new phone and a computer; the cloud has no graphics chip.
- Lighter versions still to make: Raised shadows as plain box shadows for rounded things (cheaper than drop-shadow
  filters, `css/depth.css`), and a lighter crowd for Medium.
- GIFs and emoji on Still need the GIF's site to allow it (GIPHY does); a GIF from a site that doesn't keeps moving.
- Done (2026-12-19): Merged fighter/crowd `SkinnedMesh` groups into 1–3 meshes sharing one skeleton per character (`fight/js/fighters.js`), bringing Tavern draw calls under budget at every level (Medium 242 -> 113, High 417 -> 167, Extra 567 -> 219 on phone; High 428 -> 178 on desktop).
- Done (2026-12-19): Merged each look city's far-tier buildings (`z >= ZA`) into one `BufferGeometry` per city with `drawRange` culling (`map3d/js/towns.js`), so each redesigned city costs 1 draw call from afar.

### Gambler’s Firzhbal

The `salon` lever belongs to 3D places. Low through High use an overhead table.
Low draws the felt and cards with CSS. Medium and High add the existing Tavern
illustrations. These levels request no salon modules or models. The new styles
and plain app code add roughly 38 kB before compression. Custom can select
a fixed 3D camera. Extra and Max default to a moving camera. Reduced motion
skips the camera moves, idle loops and timed reveals. The visible hands and
actions use the same resolver at every level, including when WebGL fails.

Measured in Chrome at 1440 × 900 on the isolated three-seat practice hand
against `560698d`. The median full app redraw over 20 frames was 11.8 → 14.2 ms
on Low, 15.3 → 18.0 ms on High and 19.1 → 24.1 ms on Max. Ordinary scene frames
do not redraw the app. Extra and Max each rendered 30 frames/s, with 33.3 ms
between frames. Median CPU time to update and submit the scene was 1.1 ms
and 1.8 ms respectively. This measures browser submission, not GPU latency.

The 2D baseline makes no scene draws. With a dealer, three seated characters and
four bystanders, one Extra and Max sample used 166 calls, 254,775 triangles,
106 geometries and 24 textures. The actor selection changes slightly by table.
Compared with the previous Max table, unique uncompressed resources increased
by about 7.7 MB including shared Three.js, tavern actors, the maker and the
1.59 MB dealer. After collection, JS heap use rose from 4.0 to 15.4 MB and
array buffer backing storage from 2.2 to 14.6 MB. These exclude GPU allocations
and transient maker work. Sound is off until tapped and adds 17,368 bytes.
Idle movement, crowd, smoke, sharpness, smooth edges and maker detail follow
the local settings. The scene caps the canvas at 2.2 million pixels, pauses
in a hidden tab and releases its context on close.

#### Hands beside seated figures

The `salon` lever also controls hand placement. Low through High keep the
overhead view and order the player summary from left to right. Extra, Max
and Custom 3D project the existing public cards beside their seats. The GM
can highlight a seat from the full panel. The camera and labels share the
same draw loop. There are no new models, textures or animation timers.

Compared with `3e0ca28` in headless Chrome at 1440 × 900, with the same
three players and bystanders, the change added 7.9 kB uncompressed in 2D
and 15.3 kB total in 3D. Extra and Max both held 29 frames/s with a
34.7 ms median interval. The wider shot took 172 draws and 256,042
triangles, up from 169 and 256,036. Both versions used 106 geometries and
24 textures. Median scene submission was 1.1 → 0.9 ms on Extra and
0.9 → 0.9 ms on Max. The largest increase in collected JS heap was 0.05 MB.
The added per-frame cost is **Light** in 3D and there is no scene loop in 2D.

Full app redraws varied more. Median times over 20 forced redraws were
18.0 → 19.3 ms on Low, 21.6 → 23.9 ms on High, 21.7 → 14.4 ms on Extra and
12.2 → 12.2 ms on Max. These are browser measurements on a computer.
Phone layouts were tested at simulated sizes.

### Tavern illustrations

Low uses a shaded background, named cards and patterned backs. Medium through Max load only the current game's scene. Firzhbal loads the
painted table (326,200 bytes) and, where used, a sheet of rank illustrations and a compass
(66,208 bytes). Combined decoded RGBA size is about 6.63 MiB, so this is a Medium memory
cost. The custom switch only changes the art. The GM's own card images take precedence at every level.

On desktop Chrome at 1440 × 900, a synthetic three-seat Firzhbal table redrawn on each animation frame
had a median render and layout time of 18.8 ms before and 19.1 ms with illustrations at Max.
The median frame interval was 20.8 ms in both runs. Low took 15.6 ms with a 16.7 ms interval and
requested neither illustration. These are comparative local measurements over 85 warm frames,
not a physical phone benchmark. No added WebGL calls, triangles or animation loop.

Fanik loads the oasis painting and crescent wheel (393,521 bytes total). Gorfog loads the
lodge painting (371,598 bytes). Each scene decodes to about 6 MiB of RGBA pixels and stays
under the same Medium-cost Tavern illustrations switch. Low requests no illustration files.
There are no new WebGL calls, triangles or animation loops.

With the same Chrome setup and 85 warm frames, median render and layout times were as follows.
The baseline used the shared card-table illustration at Max. Timings vary with machine load.

| Game | Previous Max | Low | New Max | Median frame interval at new Max |
| --- | --- | --- | --- | --- |
| Fanik | 21.4 ms | 14.2 ms | 16.2 ms | 16.7 ms |
| Gorfog | 14.3 ms | 12.1 ms | 14.6 ms | 16.7 ms |

#### Windowed tables

Each scene now stays inside the game window. The layout works at every level.
Low keeps named cards and a plain wheel. Medium through Max reuse the same
Tavern illustrations and decoded image memory listed above. The change adds
no image downloads, WebGL draws, triangles or continuous animation loops.
Card deals, reveals and wheel spins play at every level, as they did before the
windowed tables (2026-12-31: they had been put under Idle movement, so the Fanik
wheel never spun on Low). Dice follow Dice rolls. Reduced motion skips these effects and shows the result immediately.

Desktop Chrome at 1440 × 900, median over 85 warm frames with a forced full
app redraw each frame. Previous Max used c83d367. The largest render and layout
increase was 1.7 ms for Gorfog in this run. Ordinary idle tables do not redraw
on every frame.

| Game | Previous Max | Low | Window at Max | Frame interval at Max, previous → window |
| --- | --- | --- | --- | --- |
| Firzhbal | 14.4 ms | 11.4 ms | 15.0 ms | 16.7 → 16.7 ms |
| Fanik | 16.6 ms | 12.7 ms | 16.6 ms | 16.7 → 16.7 ms |
| Gorfog | 16.3 ms | 11.9 ms | 18.0 ms | 16.7 → 20.8 ms |

#### Firzhbal and Gorfog reveals

Card and dice results are Still on Low, Simple on Medium and Full on High through Max.
Simple animates result banners. Full adds a brief burst of stars behind the crown.
Cards still turn over in sequence on Low. The system reduced motion preference
skips animations. Dice rolls set to Result only skips the throw.
All levels show the same final hand, dice and net result.

The effects are short CSS animations with inline vector symbols. No new images,
textures, WebGL calls, triangles or continuous frame loop. The light effects use the
existing illustration memory budget. Measured in desktop Chrome at 1440 × 900
over 30 warm frames with a forced app redraw per frame after a winning hand or
roll, compared with aa513ca. Results include the whole campaign UI and vary with load.

| Game | Previous Max | Low | New Max | Median frame interval at Max, previous → new |
| --- | --- | --- | --- | --- |
| Gambler’s Firzhbal | 18.9 ms | 12.0 ms | 18.0 ms | 20.8 → 20.8 ms |
| Gorfog | 15.7 ms | 12.4 ms | 21.7 ms | 16.7 → 24.9 ms |

#### Minigame audit (2026-12-31)

Jake's original pieces came back inside the windowed tables: the full Fanik board with every player's chips, the Gorfog
set-aside slide, and the Firzhbal deck pile. Costs, measured in headless Chrome at 1440 × 900 as the median of 80 forced
full app redraws against 07f7701/3ebe5eb:

| Change | Lever | Low | Max | Cost |
| --- | --- | --- | --- | --- |
| Fanik board (59 more buttons than the split tabs) | none, it is the game | 20.3 → 21.5 ms | 27.6 → 30.0 ms | Free |
| Winning spots pulse after the spin | Card and dice results | Outline only | Pulses three times | Free |
| Gorfog victories and defeats slide aside, then land on the pile | Dice rolls | Slides | Slides | Free |
| Firzhbal deck pile (only with a GM card back) | none | Same picture as the back | Same | Free |

No new images, WebGL, triangles or frame loops. Result only on Dice rolls, Still on Card and dice results, and the
system reduced motion setting all show the end state straight away.
