// Nörne in 3D on a page of its own: the map (engine.js) with a title, a compass and a loading bar round it.
import { createMap } from './engine.js';

const $ = (id) => document.getElementById(id);
const q = new URLSearchParams(location.search);
const bar = $('bar'), rose = $('rose');
const still = q.has('still');
// graphics level: picked below the map, kept on this device (and in the address as #gfx-<level>, for a page that cannot store)
const LEVELS = ['low', 'medium', 'high', 'extra', 'max'], gfx = $('gfx');
let saved = null; try { saved = localStorage.getItem('norne-gfx'); } catch (e) { /* no storage here */ }
const hashed = location.hash.startsWith('#gfx-') ? location.hash.slice(5) : '';
const asked = q.get('level') || (LEVELS.includes(hashed) ? hashed : saved) || 'auto';

async function start() {
  const map = await createMap({
    gl: $('gl'), lab: $('lab'), data: 'data/', still, level: asked,
    levers: q.has('gq') ? Object.fromEntries(q.get('gq').split(',').map((s) => s.split(':')).map(([k, v]) => [k, +v])) : null,      // single levers for tests: gq=plants:0,ink:2
    calm: matchMedia('(prefers-reduced-motion: reduce)').matches,
    onStep: (n) => { bar.style.transform = `scaleX(${n / 8})`; },
    onDraw: (s) => rose.style.setProperty('--turn', s.turn + 'rad'),
  });
  addEventListener('resize', () => map.resize());
  if (q.has('x')) map.rig.set({ x: +q.get('x'), z: +q.get('z'), dist: +q.get('d') || 40, yaw: +(q.get('yaw') || 0), tilt: +(q.get('tilt') || 0) });
  rose.addEventListener('click', () => map.rig.north());
  gfx.value = LEVELS.includes(asked) ? asked : 'auto';
  gfx.options[0].textContent = 'Auto: ' + map.level[0].toUpperCase() + map.level.slice(1);
  gfx.addEventListener('change', () => {
    try { localStorage.setItem('norne-gfx', gfx.value); } catch (e) { /* the address keeps it */ }
    location.hash = gfx.value === 'auto' ? '' : 'gfx-' + gfx.value;
    location.reload();
  });
  $('title').addEventListener('click', () => map.rig.home());
  $('load').classList.add('gone'); setTimeout(() => $('load').remove(), 900);
  window.__map = map;
  if (still) map.frame(); else map.start();
}
start().catch((e) => { console.error(e); const el = $('err'); el.hidden = false; $('load').remove(); });
