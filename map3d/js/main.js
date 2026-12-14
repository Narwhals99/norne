// Nörne in 3D: puts the pieces together and runs the picture.
import * as THREE from '../vendor/three.module.min.js';
import { loadWorld, makeLand, makeWater } from './terrain.js';
import { makeLines } from './lines.js';
import { makeTrees } from './trees.js';
import { makeTowns } from './towns.js';
import { makeZones } from './cities.js';
import { makeLabels } from './labels.js';
import { makeRig } from './controls.js';

const $ = (id) => document.getElementById(id);
const q = new URLSearchParams(location.search);
const glc = $('gl'), labc = $('lab'), bar = $('bar');
const still = q.has('still');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

async function start() {
  const W = await loadWorld('data/', (n) => { bar.style.transform = `scaleX(${n / 8})`; });
  const renderer = new THREE.WebGLRenderer({ canvas: glc, antialias: true, powerPreference: 'high-performance' });
  if (!renderer.capabilities.isWebGL2) throw new Error('WebGL 2 is needed');
  renderer.setClearColor(0x1a100a);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, 1, 5000);
  const phone = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 520;
  const land = makeLand(W), water = makeWater(W), lines = makeLines(W);
  let budget = phone ? 24000 : 48000;
  const towns = makeTowns(W, lines.bridges), trees = makeTrees(W, 48000, towns.clear);
  trees.setBudget(budget);
  lines.addStreets(towns.streets);
  const zones = makeZones(W, W.data.cities || []);
  zones.group.renderOrder = 1; trees.group.renderOrder = towns.group.renderOrder = 2;          // land, then the borough ground, then what stands on it
  scene.add(water.group, land.group, lines.group, zones.group, trees.group, towns.group);
  // sky, only seen when the view is tilted right down
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false,
    vertexShader: 'out vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * viewMatrix * vec4(position * 100.0 + cameraPosition, 1.0); gl_Position = p.xyww; }',
    fragmentShader: 'in vec3 vD; void main(){ float h = normalize(vD).y; vec3 c = mix(vec3(0.80, 0.77, 0.68), vec3(0.46, 0.61, 0.77), smoothstep(0.0, 0.2, h)); gl_FragColor = vec4(c, 1.0); }',
  }));
  sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);

  const labels = makeLabels(labc, W, camera, towns.towns);
  const rig = makeRig(glc, W, camera, (x, y) => {
    const l = labels.hit(x, y); if (!l) return false;
    const d = { nation: l.span * 1.5, sea: 60, capital: 13, city: 10, hood: 4.2, town: 7.5, landmark: 7, mount: 16, region: 30, geo: 30 }[l.t] || 12;
    if (l.fly && rig.goal.dist > l.fly.d * 1.05) { rig.flyTo(l.fly.x, l.fly.z, l.fly.d); return true; }
    rig.flyTo(l.x, l.z, Math.min(rig.goal.dist, d) === rig.goal.dist && rig.goal.dist < d * 1.4 ? rig.goal.dist : d); return true;
  });

  let ratio = 1, vw = 1, vh = 1, dirty = true;
  const maxRatio = Math.min(devicePixelRatio || 1, phone ? 1.75 : 2);
  function resize() {
    vw = glc.clientWidth || innerWidth; vh = glc.clientHeight || innerHeight;
    renderer.setPixelRatio(ratio); renderer.setSize(vw, vh, false);
    labels.resize(vw, vh, Math.min(devicePixelRatio || 1, 2));
    rig.resize(vw, vh); dirty = true;
  }
  ratio = maxRatio; addEventListener('resize', resize); resize();
  towns.setMinPx(phone ? 8 : 7);
  if (q.has('x')) rig.set({ x: +q.get('x'), z: +q.get('z'), dist: +q.get('d') || 40, yaw: +(q.get('yaw') || 0), tilt: +(q.get('tilt') || 0) });

  const rose = $('rose'), nv = new THREE.Vector3(), tv = new THREE.Vector3();
  rose.addEventListener('click', () => rig.north());
  $('title').addEventListener('click', () => rig.home());

  let last = performance.now(), time = 0, slow = 0, frames = 0, labelZ = -1;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!calm) time += dt;
    const moved = rig.update(dt) || dirty; dirty = false;
    const u = W.u; u.uTime.value = time; u.uPx.value = 2 * Math.tan(camera.fov * Math.PI / 360) / vh;
    const z = u.uZ.value;
    land.update(camera, vh, phone ? 9 : 7);
    lines.update(z); zones.update(z);
    const growing = trees.update(camera, z, rig.cur, phone);
    renderer.render(scene, camera);
    if (moved || growing || labelZ < 0) {
      labels.draw(z); labelZ = z;
      tv.set(rig.cur.x, rig.cur.ty, rig.cur.z).project(camera); nv.set(rig.cur.x, rig.cur.ty, rig.cur.z - z * 40).project(camera);
      rose.style.setProperty('--turn', Math.atan2((nv.x - tv.x) * vw, (nv.y - tv.y) * vh) + 'rad');
    }
    // ease off the sharpness if the device is struggling
    frames++; if (dt > 0.034 && !still) slow++;
    if (frames >= 90) {
      if (slow > 45 && ratio > 1) { ratio = Math.max(1, ratio - 0.25); renderer.setPixelRatio(ratio); renderer.setSize(vw, vh, false); }
      else if (slow > 45 && budget > 9000) { budget = Math.round(budget * 0.65); trees.setBudget(budget); }      // then thin the forests
      frames = slow = 0;
    }
    if (!still) requestAnimationFrame(frame);
  }
  await labels.fonts();
  $('load').classList.add('gone'); setTimeout(() => $('load').remove(), 900);
  window.__map = { W, rig, camera, renderer, land, trees, towns, labels, zones, frame: (t) => { dirty = true; frame(t ?? performance.now()); }, stats: () => ({ tris: renderer.info.render.triangles, calls: renderer.info.render.calls, trees: trees.shown, z: W.u.uZ.value, ratio, budget }) };
  requestAnimationFrame(frame);
}
start().catch((e) => { console.error(e); const el = $('err'); el.hidden = false; $('load').remove(); });
