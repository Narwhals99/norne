# Nörne in 3D

A zoomable 3D map of the world, built from the GM's world map. Preview only: nothing in the app links to it yet.

## What is here

- `index.html`, `js/`, `fonts/`: the page. It loads three.js from the repo's `vendor/three.module.min.js`.
- `build.py`: puts a runnable copy together from this folder, three.js and the baked data.

The baked data (a height map, ground colours, masks and `world.json` with the place names) is made from the
campaign's maps and is kept out of this public repo. It lives in the private backups repository under `map3d/`,
next to the tools that bake it.

    python3 map3d/build.py <data dir> <out dir>
    cd <out dir> && python3 -m http.server 8765

## How the page is put together

| File | Job |
| --- | --- |
| `js/main.js` | Start-up, the draw loop, easing the sharpness and the forests on slow devices |
| `js/terrain.js` | Loads the data; land tiles in five levels of detail; sea, lake and ponds |
| `js/lines.js` | Rivers, roads, borders, tunnels and ferry routes as ribbons; where bridges go |
| `js/trees.js` | Forests: a few big trees from far off, many true-size trees close up |
| `js/towns.js` | Settlements as clusters of buildings, city walls, harbours, bridges, ferries |
| `js/cities.js` | Cities that have a plan: laid out borough by borough, and the borough borders and ground that fade in close up |
| `js/labels.js` | Names on a 2D canvas over the picture; tap a name to fly there |
| `js/controls.js` | Drag to pan, wheel or pinch to zoom, two fingers or right-drag to turn and tilt |
| `js/util.js` | Shared noise, light and haze for every shader |

World units: 1 unit is 10 px of the 2400 x 2000 world map, x east, z south, y up, sea level 0.

A city with a plan comes in `world.json` under `cities`: its boroughs as rounded rectangles (centre, half length, half
width, turn, corner radius, the plan's colour, a kind such as homes, port, keep or park) and its bridges. Those
cities are built from their boroughs instead of as a cluster, stay in place at every zoom and thin out with
distance. Their borders and names show only when the view is close.

Add `?still` to the address to stop the draw loop for screenshots (`window.__map.frame()` draws one frame), and
`&x=..&z=..&d=..` to start at a spot.
