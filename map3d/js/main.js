// Nörne in 3D on a page of its own: the map (engine.js) with a title, a compass and a loading bar round it.
import { createMap } from './engine.js';

const $ = (id) => document.getElementById(id);
const q = new URLSearchParams(location.search);
const bar = $('bar'), rose = $('rose');
const still = q.has('still');

async function start() {
  const map = await createMap({
    gl: $('gl'), lab: $('lab'), data: 'data/', still,
    calm: matchMedia('(prefers-reduced-motion: reduce)').matches,
    onStep: (n) => { bar.style.transform = `scaleX(${n / 8})`; },
    onDraw: (s) => rose.style.setProperty('--turn', s.turn + 'rad'),
  });
  addEventListener('resize', () => map.resize());
  if (q.has('x')) map.rig.set({ x: +q.get('x'), z: +q.get('z'), dist: +q.get('d') || 40, yaw: +(q.get('yaw') || 0), tilt: +(q.get('tilt') || 0) });
  rose.addEventListener('click', () => map.rig.north());
  $('title').addEventListener('click', () => map.rig.home());
  $('load').classList.add('gone'); setTimeout(() => $('load').remove(), 900);
  window.__map = map;
  if (still) map.frame(); else map.start();
}
start().catch((e) => { console.error(e); const el = $('err'); el.hidden = false; $('load').remove(); });
