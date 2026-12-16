// Graphics levels for the map (the app-wide plan and the register of what each level turns on: docs/graphics-levels.md).
// A level is a ceiling: the map still steps its sharpness and forests down by itself when a device runs slow, and back up to
// the level's own values after a smooth spell. It never goes past the level the person chose.
export const LEVELS = ['low', 'medium', 'high', 'extra', 'max'];
//   ratio    sharpest picture (screen pixels per CSS pixel, never more than the screen has)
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
export const MAP = {
  low: { ratio: 1, aa: false, fps: 30, trees: 12000, minPx: 9, land: 11, detail: 0, cobbles: 0, smoke: false, flags: 0, banners: false, avenueTrees: false, skybridges: false, sway: false, ornaments: false, shadows: 0, light: false, rays: false, glint: false },
  medium: { ratio: 1.75, aa: true, fps: 60, trees: 24000, minPx: 8, land: 9, detail: 1, cobbles: 1, smoke: true, flags: 1, banners: true, avenueTrees: true, skybridges: false, sway: false, ornaments: false, shadows: 0, light: false, rays: false, glint: false },
  high: { ratio: 2, aa: true, fps: 60, trees: 48000, minPx: 7, land: 7, detail: 1, cobbles: 2, smoke: true, flags: 2, banners: true, avenueTrees: true, skybridges: true, sway: true, ornaments: true, shadows: 0, light: false, rays: false, glint: false },
  extra: { ratio: 2, aa: true, fps: 60, trees: 64000, minPx: 6, land: 6, detail: 1, cobbles: 2, smoke: true, flags: 2, banners: true, avenueTrees: true, skybridges: true, sway: true, ornaments: true, shadows: 0, light: false, rays: false, glint: false },
  max: { ratio: 3, aa: true, fps: 60, trees: 80000, minPx: 5, land: 5, detail: 1, cobbles: 2, smoke: true, flags: 2, banners: true, avenueTrees: true, skybridges: true, sway: true, ornaments: true, shadows: 4096, light: true, rays: true, glint: true },
};
// where a device starts when the person has not chosen: a phone on medium, a computer on high
export const autoLevel = (phone) => (phone ? 'medium' : 'high');
// the level to use: the one asked for when it is a real level, else the device's own
export const pickLevel = (asked, phone) => (LEVELS.includes(asked) ? asked : autoLevel(phone));
