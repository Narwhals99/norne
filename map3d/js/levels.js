// Graphics levels for the map (the app-wide plan and the register of what each level turns on: docs/graphics-levels.md).
// A level is a ceiling: the map still steps its sharpness and forests down by itself when a device runs slow, and back up to
// the level's own values after a smooth spell. It never goes past the level the person chose.
export const LEVELS = ['low', 'medium', 'high', 'extra', 'max'];
//   ratio    sharpest picture (screen pixels per CSS pixel, never more than the screen has)
//   px       most pixels in the picture, in millions: on a big or very sharp screen the picture is made a little softer to stay
//            under it, since every effect costs its time per pixel (a 1920 x 1080 screen at its own size is never cut)
//   aa       smoothed edges
//   fps      most pictures a second while moving
//   trees    most trees drawn at once
//   minPx    how big a building must be on screen to stay drawn when zoomed out (smaller: more buildings from afar)
//   land     how coarse the land may get on screen, in pixels (smaller: finer land)
//   detail   painted detail on buildings: timber framing, lamp-lit windows, stone footings, roof courses (0 off, 1 on)
//   cobbles  city streets: 0 a plain band, 1 laid stones, 2 laid stones with their rounded tops lit
//   smoke    chimney smoke
//   flags    flags at the city gates: 0 still cloth, 1 in the wind, 2 in the wind with holes and a weave up close
//   banners  banners on poles, facades and the stadium in a city that flies them
//   avenueTrees  rows of trees along a grand city's avenues and riverside walks
//   skybridges   covered bridges between upper floors across a grand city's streets
//   sway     banners stir in the wind
//   ornaments  a stone city's window frames, shutters, balconies and flowers up close
//   shadows  the sun's own shadows from buildings, trees and flags: the side of the shadow picture in texels (0 none; hills are
//            shaded by the baked light map at every level)
//   light    stronger light: a warmer, brighter sun, cooler shade, deeper cloud shadows
//   rays     sun rays: light caught by the air where clouds and buildings let the sun through, haze glowing towards the sun
//   glint    the sun glinting off the water
//   dress    ordinary towns built with the redesigned cities' houses: timbers, windows, tiled mossy roofs, walls out of true
//   plants   up close: trees with leaves, grass, crops, hedges, stones, richer land, river shores (0 none, 1 thinner, 2 all)
//   ink      the finishing pass over the picture: 0 none, 1 soft dark where things meet, lamp glow and warmer colour, 2 ink outlines too
export const MAP = {
  low: { px: 2.1, ratio: 1, aa: false, fps: 30, trees: 12000, minPx: 9, land: 11, detail: 0, cobbles: 0, smoke: false, flags: 0, banners: false, avenueTrees: false, skybridges: false, sway: false, ornaments: false, shadows: 0, light: false, rays: false, glint: false, dress: false, plants: 0, ink: 0 },
  medium: { px: 2.6, ratio: 1.75, aa: true, fps: 60, trees: 24000, minPx: 8, land: 9, detail: 1, cobbles: 1, smoke: true, flags: 1, banners: true, avenueTrees: true, skybridges: false, sway: false, ornaments: false, shadows: 0, light: false, rays: false, glint: false, dress: false, plants: 0, ink: 0 },
  high: { px: 3.7, ratio: 2, aa: true, fps: 60, trees: 48000, minPx: 7, land: 7, detail: 1, cobbles: 2, smoke: true, flags: 2, banners: true, avenueTrees: true, skybridges: true, sway: true, ornaments: true, shadows: 0, light: false, rays: false, glint: false, dress: true, plants: 0, ink: 0 },
  extra: { px: 3.7, ratio: 2, aa: true, fps: 60, trees: 64000, minPx: 6, land: 6, detail: 1, cobbles: 2, smoke: true, flags: 2, banners: true, avenueTrees: true, skybridges: true, sway: true, ornaments: true, shadows: 0, light: false, rays: false, glint: false, dress: true, plants: 1, ink: 2 },
  max: { px: 4.6, ratio: 3, aa: true, fps: 60, trees: 80000, minPx: 5, land: 5, detail: 1, cobbles: 2, smoke: true, flags: 2, banners: true, avenueTrees: true, skybridges: true, sway: true, ornaments: true, shadows: 4096, light: true, rays: true, glint: true, dress: true, plants: 2, ink: 2 },
};
// where a device starts when the person has not chosen: a phone on medium, a computer on high
export const autoLevel = (phone) => (phone ? 'medium' : 'high');
// the level to use: the one asked for when it is a real level, else the device's own
export const pickLevel = (asked, phone) => (LEVELS.includes(asked) ? asked : autoLevel(phone));
// The app's graphics levers (Settings > Graphics, js/gfx.js in the app) turned into the map's own values: the level's row with
// each lever the host passes laid over it. A Custom mix in the app is a level with some levers changed.
//   sharp 1 to 5: the sharpness as at low .. max (the app's N.GFX_SHARP.map)
//   aa 0 or 1, fps 30 or 60: as they are
//   scenery 1 to 5: buildings kept from afar and land detail as at low .. max
//   trees 1 to 5: trees as at low .. max
//   build 0 to 2: painted building detail, city streets, flags, ordinary towns' houses and a stone city's extras as at low, medium, high
//   plants 0 to 2, ink 0 to 2: as they are
//   smoke 0 to 3: chimney smoke from 1 on, sun rays at 3
//   shadow 0 to 3: the sun's shadows, stronger light and glints on the water at 3 (Fine); below it the map has none
export function tuned(level, L) {
  const G = { ...MAP[level] };
  if (!L) return G;
  const at = (n) => MAP[LEVELS[Math.max(0, Math.min(4, Math.round(n) - 1))]];
  if (L.sharp > 0) G.ratio = at(L.sharp).ratio;
  if (L.aa != null) G.aa = !!L.aa;
  if (L.fps > 0) G.fps = L.fps;
  if (L.scenery != null) { const s = at(L.scenery); G.minPx = s.minPx; G.land = s.land; }
  if (L.trees != null) G.trees = at(L.trees).trees;
  if (L.build != null) {
    const b = MAP[['low', 'medium', 'high'][Math.max(0, Math.min(2, L.build))]];
    for (const k of ['detail', 'cobbles', 'flags', 'banners', 'avenueTrees', 'skybridges', 'sway', 'ornaments', 'dress']) G[k] = b[k];
  }
  if (L.plants != null) G.plants = L.plants;
  if (L.ink != null) G.ink = L.ink;
  if (L.smoke != null) { G.smoke = L.smoke > 0; G.rays = L.smoke >= 3; }
  if (L.shadow != null) { const fine = L.shadow >= 3; G.shadows = fine ? MAP.max.shadows : 0; G.light = G.glint = fine; }
  return G;
}
