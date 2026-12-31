/* Norne: graphics and performance (Jack, 2026-12-16). Settings > Graphics.
   One setting per device (localStorage `norne-gfx`): auto, low, medium, high, extra, max, or custom. Auto starts a phone on
   Medium and a computer on High, which is how the app looked before there were levels. Each level is a set of levers
   (below). Custom is a level's levers with some of them changed (`norne-gfx-c` = {base, v:{lever: value}}); changing any
   lever while on a level starts Custom from that level.
   Everything that costs frame time, memory, download or battery reads its lever here: the app's own effects (render() puts
   them on .app as data attributes for the stylesheets), the figures on the fight board, the 3D map, the 3D fight areas and
   the character maker (those two are pages of their own: they get the levers in their address, N.gfxQuery).
   The levels, the budgets, what each lever costs and what the levels below a feature show: docs/graphics-levels.md.
   A level is a ceiling: a part may step down by itself on a slow device, never up past what is set here.
   Levels change how things look, never what a player can learn. */
(function(){
const N = window.N;
const KEY = 'norne-gfx', CKEY = 'norne-gfx-c';
const LEVELS = ['low', 'medium', 'high', 'extra', 'max'];
const LEVEL_INFO = {low:{name:'Low', who:'Old phones'}, medium:{name:'Medium', who:'New phones'}, high:{name:'High', who:'Old computers'},
  extra:{name:'Extra', who:'Mid-range computers'}, max:{name:'Max', who:'Everything on'}};
const Q5 = [[1, 'Low'], [2, 'Medium'], [3, 'High'], [4, 'Extra'], [5, 'Max']];
const OFFON = [[0, 'Off'], [1, 'On']];
/* the levers. at: the value at Low, Medium, High, Extra, Max. cost: what it adds at its fullest (free, light, medium,
   heavy, as in docs/graphics-levels.md). looks: how much it shows (1 a little, 2 clearly, 3 a lot). where: what it changes */
const GROUPS = [{id:'app', name:'The app'}, {id:'pic', name:'3D picture'}, {id:'world', name:'3D places'}, {id:'fig', name:'Figures and fights'}];
const LEVERS = [
  {id:'glass', g:'app', name:'Frosted glass', opts:[[0, 'Off'], [1, 'Except chat'], [2, 'Everywhere']], at:[0, 1, 2, 2, 2], cost:'heavy', looks:2},
  {id:'depth', g:'app', name:'Raised shadows', opts:OFFON, at:[0, 1, 1, 1, 1], cost:'heavy', looks:2},
  {id:'shade', g:'app', name:'Edge shading', opts:OFFON, at:[0, 1, 1, 1, 1], cost:'light', looks:1},
  {id:'tavern', g:'app', name:'Tavern illustrations', opts:OFFON, at:[0, 1, 1, 1, 1], cost:'medium', looks:3},
  {id:'salon', g:'world', name:'Gambler’s Firzhbal', opts:[[0,'2D'],[1,'3D · fixed camera'],[2,'3D · moving camera']], at:[0,0,0,2,2], cost:'heavy', looks:3},
  {id:'tableFx', g:'app', name:'Card and dice results', opts:[[0, 'Still'], [1, 'Simple'], [2, 'Full']], at:[0, 1, 2, 2, 2], cost:'light', looks:2},
  {id:'sky', g:'app', name:'Night sky doodles', opts:OFFON, at:[0, 1, 1, 1, 1], cost:'light', looks:1},
  {id:'idle', g:'app', name:'Idle movement', opts:[[0, 'Still'], [1, 'Moving']], at:[0, 1, 1, 1, 1], cost:'medium', looks:1},
  {id:'dice', g:'app', name:'Dice rolls', opts:[[0, 'Result only'], [1, 'Rolling dice']], at:[1, 1, 1, 1, 1], cost:'light', looks:3},
  {id:'hits', g:'app', name:'Attack animations', opts:[[0, 'Calm'], [1, 'Full']], at:[0, 1, 1, 1, 1], cost:'light', looks:2},
  {id:'gifs', g:'app', name:'GIFs and emoji', opts:[[0, 'Still'], [1, 'Moving']], at:[0, 1, 1, 1, 1], cost:'light', looks:2},
  {id:'sharp', g:'pic', name:'Sharpness', opts:Q5, at:[1, 2, 3, 4, 5], cost:'heavy', looks:3},
  {id:'aa', g:'pic', name:'Smooth edges', opts:OFFON, at:[0, 1, 1, 1, 1], cost:'medium', looks:2},
  {id:'fps', g:'pic', name:'Frame rate', opts:[[30, '30'], [60, '60']], at:[30, 60, 60, 60, 60], cost:'heavy', looks:2},
  {id:'shadow', g:'pic', name:'Shadows', opts:[[0, 'Off'], [1, 'Hard'], [2, 'Soft'], [3, 'Fine']], at:[0, 1, 2, 2, 3], cost:'heavy', looks:3},
  {id:'scenery', g:'world', name:'Scenery detail', opts:Q5, at:[1, 2, 3, 4, 5], cost:'medium', looks:2},
  {id:'trees', g:'world', name:'Trees and plants', opts:Q5, at:[1, 2, 3, 4, 5], cost:'medium', looks:2},
  {id:'build', g:'world', name:'Buildings', opts:[[0, 'Flat'], [1, 'Painted'], [2, 'Full']], at:[0, 1, 2, 2, 2], cost:'light', looks:2},
  {id:'smoke', g:'world', name:'Smoke and sunbeams', opts:[[0, 'Off'], [1, 'Some'], [2, 'Full'], [3, 'Sun rays']], at:[0, 1, 2, 2, 3], cost:'light', looks:2},
  {id:'plants', g:'world', name:'Grass and leaves up close', opts:[[0, 'Off'], [1, 'Some'], [2, 'Full']], at:[0, 0, 0, 1, 2], cost:'heavy', looks:3},
  {id:'ink', g:'world', name:'Map style', opts:[[0, 'Plain'], [1, 'Shaded'], [2, 'Inked']], at:[0, 0, 0, 2, 2], cost:'heavy', looks:3},
  {id:'crowd', g:'world', name:'People in fight areas', opts:[[0, 'None'], [1, 'Some'], [2, 'Busy'], [3, 'Packed']], at:[0, 1, 2, 3, 3], cost:'heavy', looks:2},
  {id:'models', g:'fig', name:'Character models', opts:[[0, 'Light'], [1, 'Full']], at:[0, 1, 1, 1, 1], cost:'medium', looks:1},
  {id:'hair', g:'fig', name:'Hair detail', opts:[[0, 'Coarse'], [1, 'Medium'], [2, 'Fine'], [3, 'Full']], at:[0, 1, 2, 3, 3], cost:'heavy', looks:2},
  {id:'outfit', g:'fig', name:'Outfit detail', opts:[[0, 'Coarse'], [1, 'Medium'], [2, 'Fine'], [3, 'Full']], at:[0, 1, 2, 3, 3], cost:'heavy', looks:2},
  {id:'figs', g:'fig', name:'Figures on the fight board', opts:[[0, 'Tokens'], [1, 'Figures']], at:[1, 1, 1, 1, 1], cost:'heavy', looks:3},
  {id:'f3d', g:'fig', name:'3D fight areas', opts:OFFON, at:[1, 1, 1, 1, 1], cost:'heavy', looks:3},
];
const BY = Object.fromEntries(LEVERS.map(l => [l.id, l]));
/* Sharpness Low..Max (1..5) as screen pixels per CSS pixel, for each 3D part. Each part has its own steps so that Medium
   and High draw what that part drew before there were levels: the board's figures are a small picture and stay as sharp
   as the screen, the full-screen fight areas stop at 1.5x on Medium. The 3D map (map3d/js/levels.js), the fight areas
   (fight/js/levels.js) and the maker (tools/gfx/build_app.py) keep a copy of their row */
N.GFX_SHARP = {board:[1, 4, 4, 4, 4], map:[1, 1.75, 2, 2, 3], fight:[1, 1.5, 2, 2, 3], maker:[1, 2, 2, 2, 3]};
const COST_NAME = {free:'Free', light:'Light', medium:'Medium', heavy:'Heavy'};
N.GFX = {LEVELS, LEVEL_INFO, LEVERS, GROUPS, COST_NAME};

const get = k => { try { return localStorage.getItem(k); } catch(e) { return null; } };
const put = (k, s) => { try { if (s == null) localStorage.removeItem(k); else localStorage.setItem(k, s); } catch(e) {} };
/* a phone or tablet (a finger, or a small screen) starts on Medium, anything else on High. The screen's own size, not the
   window's, so making a window narrow doesn't change it */
const phoneish = () => { try { return matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 520; } catch(e) { return false; } };
N.gfxAuto = () => phoneish() ? 'medium' : 'high';
const okLevel = l => LEVELS.includes(l) ? l : null;
const okVal = (id, x) => { const L = BY[id]; return L && L.opts.some(o => o[0] === x) ? x : undefined; };
const preset = lv => { const i = LEVELS.indexOf(lv), o = {}; for (const L of LEVERS) o[L.id] = L.at[i]; return o; };
const readC = () => { try { const c = JSON.parse(get(CKEY) || 'null'); if (c && typeof c === 'object') return {base:okLevel(c.base) || N.gfxAuto(), v:c.v && typeof c.v === 'object' ? c.v : {}}; } catch(e) {} return null; };

/* Smooth mode and the Depth switch are gone (2026-12-16): a device that had Smooth mode on starts on Low, and one with
   Depth switched off starts on its own level with Raised shadows off */
(() => {
  if (get(KEY) == null) {
    if (get('norne-lite') === '1') put(KEY, 'low');
    else if (get('norne-dp') === '0') { put(KEY, 'custom'); put(CKEY, JSON.stringify({base:N.gfxAuto(), v:{depth:0}})); }
  }
  put('norne-lite', null); put('norne-dp', null);
})();

/* what is set: the mode (auto, a level or custom), the level it stands on, and every lever's value. Read once and kept
   (parts ask on every frame); a change here or in another tab of Norne reads it again */
let memo = null;
N.gfxMode = () => { const m = get(KEY); return m === 'custom' && readC() ? 'custom' : okLevel(m) || 'auto'; };
N.gfx = () => {
  if (memo) return memo;
  const mode = N.gfxMode(), c = mode === 'custom' ? readC() : null, base = c ? c.base : mode === 'auto' ? N.gfxAuto() : mode;
  const out = preset(base);
  if (c) for (const k in c.v) { const x = okVal(k, c.v[k]); if (x !== undefined) out[k] = x; }
  out.mode = mode; out.level = base; out.custom = !!c;
  /* sig: every lever in one string, so a part can tell whether anything changed */
  out.sig = LEVERS.map(L => out[L.id]).join(',');
  return (memo = out);
};
addEventListener('storage', e => { if (e.key !== KEY && e.key !== CKEY) return; memo = null; if (N.renderAll) N.renderAll(); });
N.gfxPreset = preset;
/* pick a level (or auto). Custom comes back to the mix kept from last time, or starts from the level in use */
N.gfxSet = mode => {
  if (mode === 'custom') { if (!readC()) put(CKEY, JSON.stringify({base:N.gfx().level, v:{}})); put(KEY, 'custom'); }
  else if (mode === 'auto') put(KEY, null);
  else if (okLevel(mode)) put(KEY, mode);
  memo = null;
};
/* change one lever: on a level, Custom starts from that level with this one change */
N.gfxLever = (id, x) => {
  x = okVal(id, typeof x === 'string' ? +x : x); if (x === undefined) return;
  const cur = N.gfx(), c = cur.custom ? readC() : {base:cur.level, v:{}};
  c.v[id] = x;
  /* a lever put back to its level's own value is no longer a change */
  if (preset(c.base)[id] === x) delete c.v[id];
  put(CKEY, JSON.stringify(c)); put(KEY, 'custom'); memo = null;
};
/* GIFs and emoji on Still: a moving picture shows its first frame, drawn once onto a canvas. A picture from another site
   only when that site allows it (GIPHY does); otherwise, or until the still is ready, it keeps moving */
const stills = new Map();
let stillT = 0;
N.gfxStill = src => {
  if (!src || N.gfx().gifs) return src;
  if (stills.has(src)) return stills.get(src) || src;
  stills.set(src, '');
  const img = new Image();
  if (!/^(data|blob):/.test(src)) img.crossOrigin = 'anonymous';
  img.onload = () => {
    try { const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext('2d').drawImage(img, 0, 0);
      c.toBlob(b => { stills.set(src, b ? URL.createObjectURL(b) : null);
        if (b && !stillT) stillT = setTimeout(() => { stillT = 0; if (N.renderAll) N.renderAll(); }, 60); }, 'image/png'); }
    catch(e) { stills.set(src, null); } };
  img.onerror = () => stills.set(src, null);
  img.src = src;
  return src;
};
/* the levers a page of its own needs, for its address: gfx=<level>&gq=sharp:3,aa:1,... (fight/, maker/) */
N.GFX_FIGHT = ['sharp', 'aa', 'fps', 'shadow', 'scenery', 'trees', 'smoke', 'crowd', 'idle'];
N.GFX_MAKER = ['sharp', 'aa', 'shadow', 'models', 'hair', 'outfit'];
N.gfxQuery = ids => { const g = N.gfx(); return `gfx=${g.level}&gq=${ids.map(k => k + ':' + g[k]).join(',')}`; };
})();
