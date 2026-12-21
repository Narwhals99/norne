// The comparison page for the style experiment (js/style.js): the map as it is and the new looks, switched on the spot.
import { createMap } from './engine.js';

const $ = (id) => document.getElementById(id), q = new URLSearchParams(location.search);
const PRE = { now: [], ink: ['shade', 'ink', 'leaves', 'ground', 'houses'], soft: ['shade', 'leaves', 'ground', 'houses'], brush: ['shade', 'brush', 'leaves', 'ground', 'houses'] };
const PLACES = {
  Village: { x: 132.5, z: 116.95, dist: 4.5, yaw: 0.2, tilt: -10 }, Drinkhold: { x: 160.7, z: 112.9, dist: 3.8, yaw: -0.5, tilt: -16 },
  'Prince City': { x: 140, z: 95.3, dist: 4.5, yaw: 0.2, tilt: -8 }, Forest: { x: 123.6, z: 118.3, dist: 6, yaw: 0.3, tilt: -12 },
};
let style = new Set(PRE[q.get('look')] || PRE.ink), prev = 0; const gaps = [];
const map = await createMap({
  gl: $('gl'), lab: $('lab'), data: 'data/', level: q.get('level') || 'max', compare: true, style: Object.fromEntries([...style].map((k) => [k, true])), still: q.has('still'),
  calm: matchMedia('(prefers-reduced-motion: reduce)').matches,
  onStep: (n) => { $('bar').style.transform = `scaleX(${n / 8})`; },
  onDraw: (s) => {
    $('rose').style.setProperty('--turn', s.turn + 'rad');
    const t = performance.now(), g = t - prev; prev = t; if (!s.moving || g > 1000) return;       // only pictures drawn while the view moves
    gaps.push(g); if (gaps.length > 40) gaps.shift(); if (gaps.length > 8 && gaps.length % 4 === 0) $('fps').textContent = Math.round(1000 / (gaps.reduce((a, b) => a + b) / gaps.length)) + ' fps, sharpness ' + map.stats().ratio + 'x';
  },
}).catch((e) => { console.error(e); $('err').hidden = false; $('load').remove(); throw e; });
addEventListener('resize', () => map.resize());
function show() {
  const key = [...style].sort().join(); gaps.length = 0; $('fps').textContent = 'move the map';
  document.querySelectorAll('[data-pre]').forEach((b) => b.setAttribute('aria-pressed', PRE[b.dataset.pre].slice().sort().join() === key));
  document.querySelectorAll('[data-part]').forEach((b) => b.setAttribute('aria-pressed', style.has(b.dataset.part)));
}
document.querySelectorAll('[data-pre]').forEach((b) => b.addEventListener('click', () => { style = new Set(PRE[b.dataset.pre]); map.setStyle(Object.fromEntries([...style].map((k) => [k, true]))); show(); }));
document.querySelectorAll('[data-part]').forEach((b) => b.addEventListener('click', () => { const k = b.dataset.part; if (style.has(k)) style.delete(k); else style.add(k); map.setStyle(Object.fromEntries([...style].map((s) => [s, true]))); show(); }));
for (const [n, c] of Object.entries(PLACES)) { const b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.addEventListener('click', () => { map.rig.set(c); gaps.length = 0; }); $('places').append(b); }
$('more').addEventListener('click', () => { const o = $('pan').classList.toggle('open'); $('more').setAttribute('aria-expanded', o); });
$('rose').addEventListener('click', () => map.rig.north());
$('load').classList.add('gone'); setTimeout(() => $('load').remove(), 900);
map.rig.set(PLACES.Village); show(); window.__map = map; if (q.has('still')) map.frame(); else map.start();
