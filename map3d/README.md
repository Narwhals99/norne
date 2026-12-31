# Nörne in 3D

A zoomable 3D map of the world, built from the GM's world map. It runs in two places from the same code:

- **In the app**, as everyone's Map tab (on by default; Settings > Graphics > 3D map turns it off on a device).
  `js/map3d.js` in the app is the glue; see "In the app" below.
- **On its own page** (`index.html` here), for previews.

## What is here

- `index.html`, `js/`, `fonts/`: the page. It loads three.js from the repo's `vendor/three.module.min.js`
  (`vendor/three.module.min.js` in this folder only passes that one copy on, so the app never loads three.js twice;
  `build.py` puts the real file there in a built page).
- `build.py`: puts a runnable copy together from this folder, three.js and the baked data.

The baked data (a height map, ground colours, masks and `world.json` with the place names) is made from the
campaign's maps and is kept out of this public repo. It lives in the private backups repository under `map3d/`,
next to the tools that bake it.

    python3 map3d/build.py <data dir> <out dir>
    cd <out dir> && python3 -m http.server 8765

## How the page is put together

| File | Job |
| --- | --- |
| `js/engine.js` | The map as a part any page can hold: `createMap({ gl, lab, data, ... })` builds it and gives back fly, fit, project, start, stop and dispose. Also the draw loop (at most 60 pictures a second, 15 once the view stands still, none with calm) easing off on slow devices (grass, sharpness, sun shadows, ink pass, forests) and back again after a smooth spell, compiling every shader before the first picture, and telling the host when the graphics card drops the map (`onLost`; the app then makes it one level lower) |
| `js/main.js` | The stand-alone page: starts the engine on its two canvases, the loading bar, the compass |
| `js/terrain.js` | Loads the data; land tiles in five levels of detail; sea, lake and ponds |
| `js/lines.js` | Rivers, roads, borders, tunnels and ferry routes as ribbons; where bridges go |
| `js/trees.js` | Forests: a few big trees from far off, many true-size trees close up |
| `js/towns.js` | Settlements as clusters of buildings, city walls, harbours, bridges, ferries |
| `js/cities.js` | Cities that have a plan: laid out borough by borough, and the borough borders and ground that fade in close up |
| `js/levels.js` | The graphics levels (low, medium, high, extra, max): what each turns on, and the level a device starts on. Plan and register: `docs/graphics-levels.md` |
| `js/flags.js` | Flags on poles at the main way into a city: where the road meets the wall or the city's edge, weathered cloth in the wind |
| `js/kit.js` | Cities that also have a look (`look` in their data): a building kit and a street plan made on the device from the boroughs, the land and a few feature tags; chimney smoke |
| `js/sun.js` | Max lighting: the sun's own shadows (a depth picture drawn from the sun each frame, looked up by every surface in `util.js` LIGHT), sun rays (beams on a world grid sized to the view), and the switches for stronger light and glints on water. Off below Max; the levers are Shadows (Fine) and Smoke and sunbeams (Sun rays) |
| `js/style.js` | The inked close-up look: what grows on the ground (sown in small tiles round the view, a few milliseconds a picture), trees with leaves, ordinary towns in the redesigned cities' houses, and the finishing pass (contact shading, lamp glow, ink outlines from the depth picture). The levers are Grass and leaves up close, Map style and Buildings. All of it reads the fog of war: nothing grows and no ink shows under it |
| `js/kitstone.js` | The stone look (`layout: 'stone'` in kit.js's LOOKS): a grand stone city's buildings, layout, facade painting and paved ground |
| `js/kitfort.js` | A frontier garrison's own pieces for the stone look: a bastioned star fort and its camp, wagons, windmills, soldiers, the bug folk's clay houses and hive towers, a casino strip with glowing signs, an oasis, kilns |
| `js/kitroyal.js` | An old royal capital's own pieces for the stone look: a keep under green copper roofs in its walled ward, town walls with round towers and gatehouses, barricades and a breach, a royal burial ground, roofless houses, rune circles, fishers' boats and nets, shrines by the water |
| `js/kitgold.js` | A golden harbour city's own pieces for the stone look: a marble forum with a gold-domed rotunda, wind turbines, water wheels, a solar tower and its mirror field, a solar furnace, an observatory on terraces, a stadium, guild halls, a giant statue, kapok groves with walkways; the gold-and-marble painting |
| `js/labels.js` | Names on a 2D canvas over the picture; tap a name to fly there |
| `js/controls.js` | Drag to pan, wheel or pinch to zoom, two fingers or right-drag to turn and tilt |
| `js/util.js` | Shared noise, light and haze for every shader |

World units: 1 unit is 10 px of the 2400 x 2000 world map, x east, z south, y up, sea level 0.

A city with a plan comes in `world.json` under `cities`: its boroughs as rounded rectangles (centre, half length, half
width, turn, corner radius, the plan's colour, a kind such as homes, port, keep or park) and its bridges. Those
cities are built from their boroughs instead of as a cluster, stay in place at every zoom and thin out with
distance. Their borders and names show only when the view is close.

Who sees a designed city (V1): a player sees a city's own look and its boroughs only once
their character has been there, that is, a scene in their chats has a shared location in that city or one of its
boroughs (the same record the Stats page counts). Until then the city is drawn as an ordinary cluster of houses, with its
name, place and roads unchanged; the GM always sees the designed city. Borough names and borders still follow Jake's
reveal of each borough pin.
A scene off the road, a place where the party banner stood, or a stroke of the GM's fog brush inside the city's walls
also counts (js/map3d.js `N.map3dBeen`, engine option `plain`).

Fog of war (map3d/js/fow.js, js/map3d.js): a player sees only what their character has come to know. Clear: every
shared scene location in their chats (the borough, else the city or town, else the spot off the road), the way between
two stops (the scene's "Came by": Road, the default, takes the shortest way by road or ferry; Sea by ferry routes;
Overland and Teleport clear only where they arrive), each place the party banner stood while they were in the party
(the banner pin's `tr`, kept by moveParty), and what the GM painted for them. Charted (sepia, as if inked): city maps
the GM shared with them by name. The rest lies under the fog, and nothing is built or grown there (towns, bridges, ships, trees, smoke and flags), so a
player's map costs less the less they have explored. Borders and every name show over the fog, and the land's shape shows
through it, so the fog changes looks, never what the flat maps tell them. When the fog draws back from a town that was
never built, the map is made again from the same view. The GM sees no fog. Map > Fog of war opens a bar to pick a
player, see their fog, and paint it away (Reveal) or back (Hide) with a small, medium or large brush; strokes are kept
in `g.fow[seat]` (gm/misc `fow`) and each player gets their own in only/<seat> (`fw`). The fog is redrawn in place when
any of this changes (`setFow`), with no new map; a city they reach for the first time makes the map again so it
appears designed.

A city that also carries a `look` (`timber`, `ondari`, `garrison`, `daro` or `golden`) is built by `js/kit.js` or `js/kitstone.js` instead. Each borough carries a kit
kind (`g`: dense, hill, slum, homes) and features (`f`: castle, market, arena, graves, quay, watch); `k` stays an old
kind so an older page still draws the city its old way. The kit lays out, in this order: stone arch bridges across the
river the short way, the landmarks (a castle on the borough's highest ground, a paved market square, an arena, a
walled graveyard, a watch house), main streets from the bridges and the roads coming in, then each borough's own
streets (on a hill: contour streets a block apart and lanes down the slope; on the flat: meandering rings joined by
short staggered lanes), quays with cranes and boats, and houses gable to the street on both sides. The world's roads
stop at the city's edge and its own cobbled streets take over. Timber framing, windows with lamps, stone footings,
ashlar and roof courses are painted by the fragment shader and fade out with distance, so close-up detail costs no
triangles (a house is 16 to 42).

The stone look (`js/kitstone.js`) is for a grand capital. Borough kinds (`g`): grand, dense, homes, villas, works, port,
park; features (`f`) add a capitol, squares, a market, a stadium, a temple, a cemetery, a park, a beach, bell and bank
towers, a lighthouse; `lk` gives a borough a neighbourhood look of its own (brick, plaster, a people's own stone). It lays
out arch bridges with statues, the capitol on a stone podium with its plaza, the landmarks, quays along the sea (with
ships at a port) and embankments with tree-lined walks along both river banks, avenues and each borough's grid, then
houses shoulder to shoulder round every block, each as deep as the block allows, palazzi with courtyards, back courts,
mills, skybridges and banners. The ground between is paved from a mask (`pave` in the layout's result, drawn by
`PAVE_VS/FS` before the buildings). Arcades, shop fronts, doors, arched windows with frames, blue shutters, iron
balconies, flowers, tile friezes, ribbed domes, the stadium's tiers and crowd, banners and flagstones are all painted
(`STONE_FS`, painting codes in `x4`) and drop out with distance. The layout is the same at every graphics level: a level
only drops whole extras (`lv` on an object: banners, avenue trees, skybridges) and painting.

The garrison look (kit.js `garrison`, also `layout: 'stone'`) adds the features of `js/kitfort.js`: `starfort` (a five-bastion
fort with ditch, ravelins and glacis, barracks round a drill yard, a watchtower, sentry boxes and flags; it is the city's kept
landmark), `camp` (the rest of a `base` borough in blocks of tents, wagons drawn up, a supply train on the road in),
`windmills` (in the open beyond a borough's far edge; the sails turn with the banners' sway), `hives` (clusters of clay
towers), `strip` (a boulevard down the borough with casino palaces, towers and drums along both sides, glowing signs on
posts and facades, palms, crowds), `oasis` (a pool among palms, an inn) and `kilns`. Its neighbourhood looks: `hive` (clay
houses under a rounded parapet, some domed, a floor lower than their neighbours, palms, hive towers, the club's banners on
poles), `strip` (every house a little casino) and `brick`. Painting codes added: 12 clay (12.5 round), 13 a windmill
(sails as canvas on laths), 14 the fort's earthworks (turf, a sandy ditch), 15 a casino (arcades of light, arched windows
glowing in the dome's colour, gilt frames, strings of bulbs, bulb-ringed domes), 16 a glowing sign (its emblem in `x4[2]`:
0 dice, 1 a spade, 2 a beetle in a laurel, 3 cards, 4 a star). A banner's emblem 2 is the beetle in a gold laurel; a
stadium's `x4[2]` over 1.5 fills its stands in teal and black.

The `daro` look (kit.js, also `layout: 'stone'`) adds the features of `js/kitroyal.js`: `greenkeep` (a square donjon under
a steep green roof, round corner towers under cones, a gate tower, in a walled ward with towers and a gatehouse that faces
the way in; a paved forecourt with a statue and banners; the city's kept landmark), `walls` (the borough walled round a
little inside its edge: curtains with battlements, a round tower every third stretch, a gatehouse between two towers
wherever an avenue passes, half of them barricaded, stretches patched in newer stone, two breaches with rubble and a
stockade), `catacombs` (a walled cypress garden round a domed mausoleum, tombs in rows), `circles` (rings scorched into
the yards with a faint glow, standing stones), `strand` (the sand kept clear, boats drawn up on it, nets drying) and
`shrines` (small domed shrines along the water). Its kind `warren` lays narrow lanes that wander and stop short, small
tall houses pressed together. The look's `ruin` share by borough kind turns houses into roofless shells (and smoke rises
from a few in the warrens); `noSky` leaves out skybridges. Painting codes added: 17 old royal stone (17.5 round: big
weathered blocks, soot, heavy doors, boarded shop fronts, tall arched windows shuttered, boarded or dark, few lit; on a
building over 0.1 tall, a keep's few narrow windows), 18 a rune circle (rings, runes, a seven-pointed star, glowing in its
roof colour; one faint ring on Low). A banner's emblem 3 is the Daro flag (blue, a green band, white four-pointed stars).

The golden look (kit.js `golden`, also `layout: 'stone'`) adds the features of `js/kitgold.js`: `assembly` (a marble forum
on the driest stretch of the borough: a platform with steps, a gold-domed rotunda and a domed court with porticos, two
stoas, a column and statues; the city's kept landmark), `turbines` (rows of three-bladed wind turbines along the borough's
sea shore, facing the wind off the sea), `solar` (a tower with a glowing receiver and rings of mirrors on the side away
from the sun, each turned to throw the sun at it), `furnace` (a concave mirror facing the sun with rows of heliostats
before it and the furnace at its focus), `wheels` (undershot water wheels along the zone's quays and riverside walks),
`observatory` (three marble terraces on the borough's highest ground, a ribbed dome with a telescope), `spring` (a pool
among stoas and palms), `guild` (a palazzo with a domed drum and banners on a square), `arena` (an oval stadium in gold),
`colossus` (a giant gilt statue) and `jungle` (kapok trees; in a park, raised walkways between them). Its houses are gold
with white marble trim: colonnaded ground floors, framed windows with pediments, flat roofs of gardens, mirror panels or
gold leaf. Painting codes added: 20 gold (20.5 a drum), 21 marble (21.5 a civic building), 22 a mirror (`x4[2]` 0 a
heliostat, 1 the great dish), 23 a machine (its blades or wheel turn at `x4[2]`, from High), 24 the solar tower, 25 the
gold stadium. Gold catches the sun (a sheen from the light's direction, the same at every level).

Flags: a place the bake gives `fl` (cells on `flags.jpg`, laid out as `flagSheet` says) and `way` (its main road in, outside
to in) flies those flags on poles beside that road. An ordinary city turns its wall's gate to face the road and keeps a lane
of the road clear of houses; the poles stand either side of the gate. A city with a plan gets them where the road reaches
its first borough (with a look: the edge where the world's road stops), a town where the road reaches its houses. One
flag flies on both sides of the way. The cloth is faded, stained and worn ragged in the shader (`js/flags.js`); which flags
and which road are the bake's business, so the code holds no names. A bake without `flagSheet` simply has no flags.

Buildings are drawn in three tiers (`towns.js`): those seen from across the world share one mesh per model; the rest
sit in tiles of the world (64 units for what is seen a region away, 32 for close-up detail), and a tile is drawn only
when the view is close enough for it and it is on screen. A city with a look has one mesh per model of its own instead,
whatever the zoom (its many kinds of building would otherwise cost up to three draws each). Meshes outside the tiles
carry bounds that grow with the zoom as their buildings do, so they too are skipped when off screen. In every mesh the buildings are sorted by the zoom they
disappear at, so only the ones still showing are sent. `stats().buildings` reports the draw calls, instances and
triangles sent for the last picture.

## In the app

The switch is `N.map3dOn()` (js/map3d.js): on for everyone unless `localStorage` `norne-map3d` is `0` on this device
(Settings > Graphics > 3D map). With it on, `mapPage` (js/views.js) draws an empty box
(`[data-m3d]`) where the map picture would go and keeps everything else: the map picker, search, chips, the place
card. After each redraw `N.map3dSync` puts the 3D canvas (one element, kept across redraws) into that box.

- **Places are the app's pins.** Every name in `world.json` carries `key`, "map id|pin id". A tap on a name goes to
  `N.map3dTap` (js/app.js), which opens that pin's map and then does what a tap on the pin does. A pin the bake does
  not know is drawn as a dot with its name, at once, with no new bake. A pin hidden from the viewer loses its name. A borough (a "hood" pin on a city plan) that Jake has not
  shown the viewer keeps its houses and streets, since anyone in the city can see those, but has no name and no border
  or ground tint; they appear as soon as he reveals the pin (`seeBoroughs` in engine.js, no new bake).
- **Maps are places on the world.** `world.json` has `frames`: map id to `[x, z, width, height]` in world units.
  Picking a map flies to its frame; the map the view comes to rest over becomes the open map (`over` in
  js/map3d.js), so Back, the picker and the GM's Edit map always mean the map in view. A map without a frame, another
  floor of a map, and Edit map show the flat picture exactly as before.
- **The data is private.** `N.map3dDocs` (js/sync.js) reads it from the database: `mapimgs/map3d` (what there is) and
  `mapimgs/map3d_<i>` (the files end to end, base64, in pieces). A seat can have its own copy, `mapimgs/map3d-<seat>`
  and `map3d-<seat>_<i>`, which leaves out the names of places that seat has not been shown; a player reads it first and
  falls back to `mapimgs/map3d`. They carry the same `vis` / `aud` fields as a map
  picture, so `firestore.rules` already lets only the GM and the seats it was baked for read them. A copy is kept in
  Cache storage (`norne-map3d`) and reused until `v` changes. `tools/publish.js` in the private repository writes
  the documents; its workflow runs when a new bake is merged there.
- **It can always step aside.** No data for this person, no WebGL 2, or data in a format this copy of the app does
  not know (`fmt`): the flat maps show and Settings says why in one line, under the switch. A mark on the device while the map is on
  screen (`norne-map3d-live`) turns the switch off if the page died there, and `#safe` in the address turns it off.
  The drawing stops when the Map tab is left, and the graphics memory is given back a minute later.

Everyone gets it. The bake holds what the seats it was made from can see; `tools/publish.js` writes one copy per
other seat with the names of the places that seat has not been shown taken out (a place it is shown later gets its name
from the pin, with no new bake). A pin a seat sees and the bake does not know is a dot with its name.

Checks: the private repository's `map3d/tools/` has a harness (the app on real maps, the data from a local folder)
and `app.cjs`, which walks through the switch, place cards, Open map, Back, the picker, chips, search, the party,
the scene beacon, the GM's Edit map, a phone, and every fallback. `N.map3dState()` shows the glue's state.

## The stand-alone page

Add `?still` to the address to stop the draw loop for screenshots (`window.__map.frame()` draws one frame), and
`&x=..&z=..&d=..` to start at a spot.
