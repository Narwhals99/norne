// Graphics levels for the fight areas (2026-12-16). The app's plan and the register of what each level turns on are in the
// app's docs/graphics-levels.md; its Settings > Graphics hands the levels to this page in the address:
//   ?gfx=<low|medium|high|extra|max>&gq=sharp:3,aa:1,fps:60,shadow:2,scenery:3,trees:3,smoke:2,crowd:2,idle:1
// gq is the app's levers (a Custom mix changes some of them); without it the level's own row below is used, and without a
// level a phone gets medium and a computer high, which is how this page looked before levels.
// A level is a ceiling: the page still lowers its sharpness, then its shadows, when frames run slow.
export const LEVELS = ['low', 'medium', 'high', 'extra', 'max'];
// the app's levers at each level (the same numbers as the app's js/gfx.js)
const AT = {
  low: { sharp: 1, aa: 0, fps: 30, shadow: 0, scenery: 1, trees: 1, smoke: 0, crowd: 0, idle: 0 },
  medium: { sharp: 2, aa: 1, fps: 60, shadow: 1, scenery: 2, trees: 2, smoke: 1, crowd: 1, idle: 1 },
  high: { sharp: 3, aa: 1, fps: 60, shadow: 2, scenery: 3, trees: 3, smoke: 2, crowd: 2, idle: 1 },
  extra: { sharp: 4, aa: 1, fps: 60, shadow: 2, scenery: 4, trees: 4, smoke: 2, crowd: 3, idle: 1 },
  max: { sharp: 5, aa: 1, fps: 60, shadow: 3, scenery: 5, trees: 5, smoke: 2, crowd: 3, idle: 1 },
};
const clampI = (x, a, b) => Math.max(a, Math.min(b, Math.round(x)));
// Sharpness Low..Max (1..5) in screen pixels per CSS pixel: 1.5x on Medium and 2x on High, as phones and computers drew
// before levels (the app's N.GFX_SHARP.fight)
const SHARP = [1, 1.5, 2, 2, 3];
// the page's own values from the levers:
//   ratio      sharpest picture (screen pixels per CSS pixel)
//   aa         smoothed edges
//   fps        most pictures a second
//   shadow     0 none, 1 hard (1024 map), 2 soft (2048), 3 soft and fine (4096)
//   lite       lighter scenery: fewer leaf cards, coarser ground and street, nearer far rows, fewer lamps, no far-row shadows
//   farK       how many far trees (1 = the kit's count)
//   grass      grass tufts: 'phone' count, full count, or the full count times this
//   smoke, shafts  chimney smoke puffs and sun shafts at most
//   crowd      0 nobody, 1 the kit's phone count, 2 its computer count, 3 everyone there is
//   crowdShadow  the crowd casts shadows
//   wind       leaves and grass move
export function quality(params, phone) {
  const asked = params.get('gfx');
  const level = LEVELS.includes(asked) ? asked : phone ? 'medium' : 'high';
  const L = { ...AT[level] };
  for (const kv of (params.get('gq') || '').split(',')) {
    const [k, v] = kv.split(':'); if (k in L && v !== '' && Number.isFinite(+v)) L[k] = +v;
  }
  const s = clampI(L.scenery, 1, 5), t = clampI(L.trees, 1, 5), sh = clampI(L.shadow, 0, 3), sm = clampI(L.smoke, 0, 2);
  return {
    level, levers: L,
    ratio: SHARP[clampI(L.sharp || 3, 1, 5) - 1], aa: !!L.aa, fps: L.fps >= 60 ? 60 : 30,
    shadow: sh, shadowMap: [0, 1024, 2048, 4096][sh], crowdShadow: sh >= 2,
    lite: s <= 2, farK: [0.5, 0.7, 1, 1, 1.2][s - 1],
    grass: [0.5, 'phone', 1, 1, 1.25][t - 1],
    smoke: [0, 10, 18][sm], shafts: [0, 5, 8][sm],
    crowd: clampI(L.crowd, 0, 3), wind: !!L.idle,
  };
}
