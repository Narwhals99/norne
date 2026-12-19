// Builds three.js objects from a plan (the generator's resolved piece list). Repeated pieces are instanced, every
// piece shares one material, and the shell (ground, sky, far trees, grass, lights) comes from the kit + seed.
import * as THREE from 'three';
import { MODELS as FOREST, farTree, coverTuft } from './pieces-forest.js';
import { makeNoise, stream, mulberry32, hash32 } from './rng.js';
import { FLOOR, edgeDist } from './generate.js';
import { smooth } from './geo.js';
import { haloPoints, sunShafts, mountains, beamQuads, pieceTexture, smokePuffs } from './fx.js';
import { MODELS as TAVERN } from './pieces-tavern.js';
import { roomShell } from './shell-room.js';
import { foliageTexture, SOLID_UV } from './foliage.js';
import { surfaceTexture } from './surface.js';
import { MODELS as STREET } from './pieces-street.js';
import { streetShell } from './shell-street.js';

const KIT_MODELS = { forest: FOREST, tavern: TAVERN, street: STREET };
const geoCache = new Map();

// ---- shared material: wind sway, night glow, dithered fade (camera hook) and dappled sun ----------------------------
export function makeUniforms() {
  return { uTime: { value: 0 }, uWind: { value: 1 }, uGlow: { value: 0 }, uDap: { value: 0.5 }, uDapTex: { value: dappleTexture() } };
}
export function patchMaterial(mat, U, { sway = true, pbr = false } = {}) {
  const surf = !!mat.userData.surf;      // solid parts wear a layer of the surface sheet, picked per vertex by aSurf = (u, v, layer)
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    if (surf) sh.uniforms.uSurf = { value: surfaceTexture() };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute float aSway; attribute float aGlow; attribute float aFade; attribute float aTex;
uniform float uTime; uniform float uWind;
varying float vGlow; varying float vFade; varying vec3 vWp; varying float vTex;${surf ? `
attribute vec3 aSurf; varying vec3 vSurf;` : ''}${pbr ? `
attribute vec2 aPbr; varying vec2 vPbr;` : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
${sway ? `{
  #ifdef USE_INSTANCING
  vec2 ph = instanceMatrix[3].xz;
  #else
  vec2 ph = vec2(0.0);
  #endif
  float sw = aSway * uWind;
  transformed.x += sin(uTime * 1.5 + ph.x * 0.6 + transformed.y * 0.5) * sw * 0.07;
  transformed.z += cos(uTime * 1.2 + ph.y * 0.6 + transformed.y * 0.4) * sw * 0.05;
}` : ''}
vGlow = aGlow; vFade = aFade; vTex = aTex;${surf ? ' vSurf = aSurf;' : ''}${pbr ? ' vPbr = aPbr;' : ''}`)
      .replace('#include <skinning_vertex>', `#include <skinning_vertex>
{
  vec4 wp4 = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
  wp4 = instanceMatrix * wp4;
  #endif
  vWp = (modelMatrix * wp4).xyz;
}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uGlow; uniform float uDap; uniform sampler2D uDapTex; uniform float uTime;
varying float vGlow; varying float vFade; varying vec3 vWp; varying float vTex;${surf ? `
uniform mediump sampler2DArray uSurf; varying vec3 vSurf;` : ''}${pbr ? `
varying vec2 vPbr;` : ''}`)
      .replace('#include <map_fragment>', (surf ? `diffuseColor.rgb *= texture( uSurf, vSurf ).rgb;
` : '') + (mat.userData.texMix ? `#ifdef USE_MAP
  { vec4 texel = texture2D( map, vMapUv ); diffuseColor.rgb *= mix( vec3( 1.0 ), texel.rgb, vTex ); }
#endif` : mat.userData.leaf ? `#ifdef USE_MAP
  if ( vTex > 0.5 ) {      // a leaf card: cut out by the foliage sheet's alpha, shaded by its colour. Far away the cut loosens so thin leaves do not vanish.
    vec4 texel = texture2D( map, vMapUv );
    vec2 px = vMapUv * 1024.0;
    float lod = max( 0.0, 0.5 * log2( max( dot( dFdx( px ), dFdx( px ) ), dot( dFdy( px ), dFdy( px ) ) ) ) );
    if ( texel.a < mix( 0.5, 0.2, clamp( lod / 3.0, 0.0, 1.0 ) ) ) discard;
    diffuseColor.rgb *= texel.rgb;
  }
#endif` : '#include <map_fragment>'))
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
if (vFade > 0.01) {
  float b = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));   // interleaved gradient noise: an even, grain-free dissolve
  if (vFade > 0.985 || b < vFade) discard;
}`)
      .replace('#include <roughnessmap_fragment>', pbr ? `#include <roughnessmap_fragment>
roughnessFactor = vPbr.y;` : '#include <roughnessmap_fragment>')
      .replace('#include <metalnessmap_fragment>', pbr ? `#include <metalnessmap_fragment>
metalnessFactor = vPbr.x;` : '#include <metalnessmap_fragment>')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += diffuseColor.rgb * vGlow * uGlow * 1.6;`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
{
  float d1 = texture2D(uDapTex, vWp.xz * 0.06 + vec2(uTime * 0.004, 0.0)).r;
  float d2 = texture2D(uDapTex, vWp.xz * 0.115 + vec2(0.0, -uTime * 0.006) + 0.37).r;
  float dap = mix(1.0, 0.3 + 1.5 * d1 * (0.45 + 0.55 * d2), uDap);
  reflectedLight.directDiffuse *= dap; reflectedLight.directSpecular *= dap;
}`);
  };
  mat.customProgramCacheKey = () => 'norne-fight-' + (sway ? 's' : 'n') + (mat.userData.texMix ? 't' : '') + (mat.userData.leaf ? 'l' : '') + (surf ? 'u' : '') + (pbr ? 'p' : '');
  return mat;
}

// kits whose pieces wear leaf cards (shell.foliage): the material carries the foliage sheet. alphaTest also makes the
// shadow pass cut the same shapes; solid parts keep their UVs on the sheet's plain white cell.
export function leafMaterial(m) { m.map = foliageTexture(); m.alphaTest = 0.5; m.userData.leaf = true; return m; }

// soft light spots for the "sun through leaves" dapples (tileable)
function dappleTexture() {
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const cx = cv.getContext('2d'); cx.fillStyle = '#000'; cx.fillRect(0, 0, S, S);
  const r = mulberry32(7);
  for (let i = 0; i < 90; i++) {
    const x = r() * S, y = r() * S, rad = 6 + r() * 26, a = 0.35 + r() * 0.6;
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
      const g = cx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
      g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(0.55, `rgba(255,255,255,${a * 0.6})`); g.addColorStop(1, 'rgba(255,255,255,0)');
      cx.fillStyle = g; cx.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
    }
  }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace;
  return t;
}
// fine speckle for the ground (multiplies the vertex colours)
let _detail = null;
function detailTexture() {
  if (_detail) return _detail;
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const cx = cv.getContext('2d'); cx.fillStyle = 'rgb(236,236,236)'; cx.fillRect(0, 0, S, S);
  const r = mulberry32(11);
  for (let i = 0; i < 2600; i++) {
    const x = r() * S, y = r() * S, l = r(), v = l < 0.5 ? 150 + r() * 60 : 245 + r() * 10, len = 1 + r() * 4, a = r() * Math.PI;
    cx.strokeStyle = `rgba(${v},${v},${v},${0.35 + r() * 0.5})`; cx.lineWidth = 0.6 + r() * 1.2;
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { cx.beginPath(); cx.moveTo(x + ox, y + oy); cx.lineTo(x + ox + Math.cos(a) * len, y + oy + Math.sin(a) * len); cx.stroke(); }
  }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 4;
  return (_detail = t);
}

export function paletteColors(pal) {
  const out = {};
  for (const [k, v] of Object.entries(pal)) out[k] = Array.isArray(v) ? v.map((x) => new THREE.Color(x)) : new THREE.Color(v);
  return out;
}
export function pieceGeometry(kitId, model, v, pal, palKey, lite = false, surf = false) {
  const key = kitId + '|' + model + '|' + v + '|' + palKey + (lite ? '|lite' : '') + (surf ? '|surf' : '');
  if (geoCache.has(key)) return geoCache.get(key);
  const fn = (KIT_MODELS[kitId] || {})[model] || Object.values(KIT_MODELS).map((M) => M[model]).find(Boolean);
  if (!fn) throw new Error('no model ' + model);
  const ctx = { r: mulberry32(hash32(model + '|' + v)), nz: makeNoise(model + '|' + v), pal, v, lite, smoke: [], seats: [] };      // lite: fewer leaf cards (lower Scenery detail, js/levels.js)
  const g = fn(ctx);
  if (surf && !g.attributes.aSurf) {      // a model borrowed from a kit without the surface sheet: plain colour, no leaf cards
    const n = g.attributes.position.count, uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { uv[i * 2] = SOLID_UV[0]; uv[i * 2 + 1] = SOLID_UV[1]; }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aTex', new THREE.BufferAttribute(new Float32Array(n), 1));
    g.setAttribute('aSurf', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  }
  if (ctx.smoke.length) g.userData.smoke = ctx.smoke;     // chimney tops: [x, y, z, scale] in the piece's own space
  if (ctx.seats.length) g.userData.seats = ctx.seats;     // places to sit (tavern chairs, benches): [x, seat y, z, facing, table y]
  geoCache.set(key, g);
  return g;
}

// ground height: flat on the fight floor, small bumps beyond it, hills far out
export function makeGround(seed) {
  const nz = makeNoise('ground|' + seed);
  const H = (x, z) => {
    const d = edgeDist(x, z), rr = Math.hypot(x, z);
    const bump = smooth(0.4, 3, d) * (nz.fbm2(x * 0.22, z * 0.22) * 0.45 + 0.12);
    const hills = smooth(10, 34, rr) * (2.2 + nz.fbm2(x * 0.05 + 3, z * 0.05) * 2.4);
    return bump + hills;
  };
  return { H, nz };
}

// ---- the builder -------------------------------------------------------------------------------------------------------
// Q: the page's graphics values (js/levels.js quality). Without it, a phone gets the lighter scene and a computer the full one
export function buildScene(plan, K, { phone, U, Q }) {
  Q = Q || { lite: !!phone, farK: phone ? 0.7 : 1, grass: phone ? 'phone' : 1, smoke: phone ? 10 : 18, shafts: phone ? 5 : 8, shadow: phone ? 1 : 2, shadowMap: phone ? 1024 : 2048 };
  const lite = !!Q.lite;
  const root = new THREE.Group(); root.name = 'fight-scene';
  const L = K.light[plan.time] || K.light.day;
  const palRaw = Object.assign({}, K.palette, L.pal || {});
  const pal = paletteColors(palRaw), palKey = hash32(JSON.stringify(palRaw)).toString(36);
  const kind = K.shell.kind || 'outdoor';
  const byId = Object.fromEntries(K.pieces.map((p) => [p.id, p]));
  const ground = kind === 'outdoor' ? makeGround(plan.seed) : { H: () => 0, nz: makeNoise('flat|' + plan.seed) };
  const stats = { pieces: 0, instancedGroups: 0 };
  U.uGlow.value = L.glow || 0; U.uDap.value = L.dapple || 0;

  // shared piece material
  const pmat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: K.shell.pieceRough || 0.9, metalness: 0, envMapIntensity: L.env });
  if (K.shell.pieceTex) { pmat.map = pieceTexture(K.shell.pieceTex, K.palette); pmat.userData.texMix = true; }
  const farRaw = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: L.env });
  if (K.shell.foliage) leafMaterial(pmat);
  if (K.shell.surf) pmat.userData.surf = true;
  leafMaterial(farRaw);      // the far tree line is always built from leaf cards, whatever the kit
  const mat = patchMaterial(pmat, U);
  const farMat = patchMaterial(farRaw, U, { sway: false });

  // pieces, instanced per (model, variant)
  const items = [];
  plan.pieces.forEach(([id, v, x, z, ry, s], i) => { const p = byId[id]; if (p) items.push({ p, v, x, z, ry, s, i }); });
  const groups = new Map();
  for (const it of items) { const k = it.p.model + '|' + it.v; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(it); }
  const fadeIndex = new Map();     // plan piece index -> { mesh, inst }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sv = new THREE.Vector3(), pv = new THREE.Vector3();
  const footY = (x, z, r) => { let y = ground.H(x, z); for (let a = 0; a < 4; a++) y = Math.min(y, ground.H(x + Math.cos(a * 1.571) * r * 0.7, z + Math.sin(a * 1.571) * r * 0.7)); return y; };
  for (const [k, list] of groups) {
    const base = pieceGeometry(K.id, list[0].p.model, list[0].v, pal, palKey, lite, !!K.shell.surf);
    const g = new THREE.BufferGeometry();
    for (const [n, a] of Object.entries(base.attributes)) g.setAttribute(n, a);
    const fade = new THREE.InstancedBufferAttribute(new Float32Array(list.length), 1); fade.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aFade', fade);
    g.boundingBox = base.boundingBox; g.boundingSphere = base.boundingSphere;
    const mesh = new THREE.InstancedMesh(g, mat, list.length);
    list.forEach((it, j) => {
      const r = (it.p.r || 0.3) * it.s;
      pv.set(it.x, footY(it.x, it.z, r) - (it.p.sink || 0.02), it.z);
      q.setFromEuler(e.set(0, it.ry * Math.PI / 180, 0)); sv.setScalar(it.s);
      mesh.setMatrixAt(j, m4.compose(pv, q, sv));
      if (!base.boundingBox) base.computeBoundingBox();
      fadeIndex.set(it.i, { mesh, inst: j, fade, box: base.boundingBox.clone().applyMatrix4(m4), local: base.boundingBox, m: m4.clone() });   // world box, for the camera fades
    });
    mesh.computeBoundingSphere();
    mesh.castShadow = !list[0].p.clutter && (list[0].p.h || 0) >= 0.3;
    mesh.receiveShadow = true;
    mesh.name = k;
    root.add(mesh);
    stats.instancedGroups++; stats.pieces += list.length;
  }

  // the shell: outdoor ground + far trees + grass, or a room
  let room = null;
  if (kind === 'room') { room = roomShell(plan, K, pal, U, L, lite, patchMaterial); root.add(room.group); }
  if (kind === 'street') { room = streetShell(plan, K, pal, U, L, lite, patchMaterial); root.add(room.group); }
  if (kind === 'outdoor') root.add(groundMesh(plan, K, pal, ground, items, lite, U, L));

  // far ring: a dense tree line, instanced, no shadows (villages get one too, kept off the street)
  if (kind === 'outdoor' || (kind === 'street' && K.shell.far)) {
    const r = stream(plan.seed, 'far');
    const F = K.shell.far, n = Math.round(F.count * Q.farK);
    const kinds = F.kinds || ['pine', 'round'];
    for (const kind of kinds) {
      const ctx = { r: mulberry32(hash32('far|' + kind)), nz: makeNoise('far|' + kind), pal, v: 0, lite };
      const geo = farTree(ctx, kind);
      const mesh = new THREE.InstancedMesh(geo, farMat, n);
      let c = 0;
      for (let i = 0; i < n * 3 && c < n; i++) {
        const a = r() * Math.PI * 2, d = Math.sqrt(F.r0 * F.r0 + r() * (F.r1 * F.r1 - F.r0 * F.r0));
        const x = Math.cos(a) * d * 1.15, z = Math.sin(a) * d * 0.95, s = 0.85 + r() * 0.6, ry = r() * 6.28;
        if (r() < 0.5) continue;
        if (edgeDist(x, z) < 8.5) continue;
        if (z > 0 && Math.abs(x) < z * 1.4 + 6) continue;      // keep the open front (and the camera) clear
        if (K.shell.kind === 'street' && (Math.abs(z) < 16 || (plan.junction && z < 0 && Math.abs(x - plan.junction.x) < 9))) continue;
        pv.set(x, ground.H(x, z) - 0.2, z); q.setFromEuler(e.set(0, ry, 0)); sv.set(s, s * (0.9 + r() * 0.35), s);
        mesh.setMatrixAt(c, m4.compose(pv, q, sv));
        mesh.setColorAt(c, new THREE.Color().setScalar(0.85 + r() * 0.3));
        c++;
      }
      mesh.count = c; mesh.computeBoundingSphere(); mesh.receiveShadow = false; mesh.name = 'far-' + kind;
      root.add(mesh);
    }
  }

  // grass cover tufts (surface dressing, regenerated from the seed)
  if (kind === 'outdoor') {
    const r = stream(plan.seed, 'cover');
    const n = Q.grass === 'phone' ? K.shell.cover.grassPhone : Math.round(K.shell.cover.grass * Q.grass);
    const ctx = { r: mulberry32(hash32('cover')), nz: makeNoise('cover'), pal, v: 0 };
    const geo = coverTuft(ctx);
    const mesh = new THREE.InstancedMesh(geo, mat, n);
    const big = items.filter((it) => (it.p.r || 0) * it.s > 0.45);
    const cc = new THREE.Color();
    let c = 0;
    for (let i = 0; i < n * 3 && c < n; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 15, x = Math.cos(a) * d * 1.2, z = Math.sin(a) * d;
      const ell = Math.hypot(x / 5.4, z / 3.5);
      const keep = edgeDist(x, z) > 0 ? 1 : 0.12 + 0.88 * smooth(0.55, 1.05, ell);
      if (r() > keep) continue;
      if (big.some((it) => Math.hypot(it.x - x, it.z - z) < (it.p.r || 0) * it.s * 0.9)) continue;
      const s = 0.7 + r() * 0.8;
      pv.set(x, ground.H(x, z) - 0.02, z); q.setFromEuler(e.set(0, r() * 6.28, 0)); sv.set(s, s * (edgeDist(x, z) > 0 ? 1.2 : 0.7), s);
      mesh.setMatrixAt(c, m4.compose(pv, q, sv));
      const gc = pal.grass[Math.floor(r() * pal.grass.length)];
      cc.copy(gc).lerp(pal.grassDry, r() * 0.45).multiplyScalar(0.95 + r() * 0.15);
      mesh.setColorAt(c, cc);
      c++;
    }
    mesh.count = c; mesh.computeBoundingSphere(); mesh.receiveShadow = true; mesh.castShadow = false; mesh.name = 'cover';
    root.add(mesh);
  }

  // sky dome with night stars
  root.add(skyDome(L));
  // lights
  const lights = new THREE.Group(); root.add(lights);
  const el = L.elev * Math.PI / 180, az = L.az * Math.PI / 180;
  const sun = new THREE.DirectionalLight(L.sun, L.sunI);
  sun.position.set(Math.sin(az) * Math.cos(el) * 40, Math.sin(el) * 40, Math.cos(az) * Math.cos(el) * 40);
  sun.castShadow = Q.shadow > 0;
  const sm = Q.shadowMap || 1024;
  sun.shadow.mapSize.set(sm, sm);
  Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 100 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  lights.add(sun, sun.target);
  lights.add(new THREE.HemisphereLight(L.hemiSky, L.hemiGround, L.hemiI));
  const glowLights = [];
  for (const it of items) {
    const lt = it.p.light; if (!lt) continue;
    if (!(lt.always || (plan.time === 'night' && lt.night) || (plan.time === 'dusk' && lt.dusk) || (plan.time === 'day' && lt.day))) continue;
    glowLights.push(it);
  }
  // nearest the floor centre first, so the lights that touch the fight are the ones kept
  glowLights.sort((a, b) => Math.hypot(a.x, a.z * 1.5) - Math.hypot(b.x, b.z * 1.5));
  let maxL = (K.shell.lights || [2, 4])[lite ? 0 : 1];
  if (room) for (const lp of room.lamps.slice(0, Math.max(1, maxL - 2))) {
    const pl = new THREE.PointLight(K.shell.lampColor || '#ffc27a', (K.shell.lampI || 9) * (L.lampK || 1), 11, 1.5); pl.position.set(lp.x, lp.y, lp.z); lights.add(pl); maxL--;
  }
  for (const it of glowLights.slice(0, maxL)) {
    const lt = it.p.light;
    const k = plan.time === 'dusk' && !lt.always ? 0.5 : plan.time === 'day' && !lt.always ? 0.35 : 1;
    const pl = new THREE.PointLight(lt.color, lt.intensity * k * (L.lampK || 1), lt.distance, lt.decay || 1.6);
    const c = Math.cos(it.ry * Math.PI / 180), sn = Math.sin(it.ry * Math.PI / 180), lx = (lt.x || 0) * it.s, lz = (lt.z || 0) * it.s;
    pl.position.set(it.x + lx * c + lz * sn, ground.H(it.x, it.z) + lt.y * it.s, it.z - lx * sn + lz * c);
    lights.add(pl);
  }
  // glow halos round lamps, candles and flames (soft bloom without a post pass)
  {
    const hs = [];
    for (const it of items) {
      const H0 = it.p.halo; if (!H0) continue;
      const c = Math.cos(it.ry * Math.PI / 180), sn = Math.sin(it.ry * Math.PI / 180), y0 = ground.H(it.x, it.z);
      for (const [hx, hy, hz, size, fl] of H0) hs.push({ x: it.x + (hx * c + hz * sn) * it.s, y: y0 + hy * it.s, z: it.z + (-hx * sn + hz * c) * it.s, size: size * it.s, color: it.p.haloColor, flicker: fl });
    }
    if (room) hs.push(...room.halos);
    const strength = L.halo ?? (plan.time === 'night' ? 1 : plan.time === 'dusk' ? 0.65 : 0.18);
    const hp = haloPoints(hs, strength, U); if (hp) root.add(hp);
  }
  // chimney smoke: from pieces that have chimneys (geometry userData.smoke) and from the shell (far mill stacks)
  if (K.shell.smoke !== false && Q.smoke > 0) {
    const src = [];
    for (const it of items) {
      const sm = pieceGeometry(K.id, it.p.model, it.v, pal, palKey, lite, !!K.shell.surf).userData.smoke; if (!sm) continue;
      const c = Math.cos(it.ry * Math.PI / 180), sn = Math.sin(it.ry * Math.PI / 180);
      for (const [hx, hy, hz, sc] of sm) src.push({ x: it.x + (hx * c + hz * sn) * it.s, y: hy * it.s, z: it.z + (-hx * sn + hz * c) * it.s, s: sc * it.s });
    }
    if (room && room.smoke) src.push(...room.smoke);
    const sp = smokePuffs(src.slice(0, Q.smoke), L, U, plan.seed); if (sp) root.add(sp);
  }
  // sun shafts through the trees, distant mountains
  if (L.shafts && Q.shafts > 0) { const sh = sunShafts(plan.seed, L, ground, edgeDist, { U, count: Q.shafts }); if (sh) root.add(sh); }
  if (K.shell.backdrop === 'mountains') root.add(mountains(plan.seed, L, K.shell.mountains || {}));
  // light falling in through windows (day and dusk)
  if (L.windowBeams) {
    const list = [];
    for (const it of items) {
      if (!it.p.beam) continue;
      const a = it.ry * Math.PI / 180, nx = Math.sin(a), nzz = Math.cos(a), [by, bw] = it.p.beam;
      const dir = new THREE.Vector3(nx * 0.75, -0.62, nzz * 0.75).normalize();
      list.push({ a: new THREE.Vector3(it.x + nx * 0.1, by * it.s, it.z + nzz * 0.1).addScaledVector(dir, -0.2), dir, len: 7, wid: bw * it.s });
    }
    const bq = beamQuads(list, L.beamColor || L.sun, L.windowBeams, U); if (bq) root.add(bq);
  }
  // pieces against a wall hide with that wall when the camera is outside it
  const wallItems = room ? items.map((it) => [it.i, room.wallOf(it.x, it.z)]).filter((w) => w[1]) : [];
  // fireflies at night
  let fireflies = null;
  if (L.fireflies) { fireflies = fireflyPoints(plan.seed, L.fireflies, ground, U); root.add(fireflies); }

  const fog = new THREE.Fog(L.fog, L.fogNear, L.fogFar);
  const update = room ? (cam) => room.update(cam) : null;
  // places to sit (chairs round tables, benches), in world space, for the crowd
  const seats = [];
  for (const it of items) {
    const ss = pieceGeometry(K.id, it.p.model, it.v, pal, palKey, lite, !!K.shell.surf).userData.seats; if (!ss) continue;
    const a = it.ry * Math.PI / 180, c = Math.cos(a), sn = Math.sin(a);
    for (const [hx, hy, hz, f, ty] of ss) seats.push({ x: it.x + (hx * c + hz * sn) * it.s, y: hy * it.s, z: it.z + (-hx * sn + hz * c) * it.s, yaw: f + a, table: ty * it.s, i: it.i });
  }
  return { root, fog, sun, L, fadeIndex, stats, ground, update, wallItems, seats, lamps: room ? room.lamps : [], envScene: () => envScene(L), dispose() {
    const mats = new Set([mat, farMat]);
    root.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      if (o.geometry && !geoIsCached(o.geometry)) o.geometry.dispose();
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => mats.add(m));
    });
    for (const m of mats) m.dispose();
  } };
}
function geoIsCached(g) { for (const v of geoCache.values()) if (v === g) return true; return false; }

function groundMesh(plan, K, pal, ground, items, lite, U, L) {
  const segs = lite ? 70 : 90, ext = 75, a = 11, b = ext - a;
  const g = new THREE.PlaneGeometry(2, 2, segs, segs); g.rotateX(-Math.PI / 2);
  const P = g.attributes.position, n = P.count;
  const col = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  const nz = ground.nz;
  const trees = items.filter((it) => (it.p.tags || []).includes('tree') || it.p.id === 'gianttree');
  const c = new THREE.Color(), dark = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const u = P.getX(i), w = P.getZ(i);
    const x = Math.sign(u) * (a * Math.abs(u) + b * Math.abs(u) ** 3), z = Math.sign(w) * (a * Math.abs(w) + b * Math.abs(w) ** 3) * 0.9;
    const y = ground.H(x, z);
    P.setXYZ(i, x, y, z);
    uv[i * 2] = x / 2.4; uv[i * 2 + 1] = z / 2.4;
    // grass, dry patches
    c.copy(pal.grass[0]).lerp(pal.grass[1], 0.5 + nz.fbm2(x * 0.18, z * 0.18) * 0.9);
    c.lerp(pal.grassDry, smooth(0.15, 0.55, nz.fbm2(x * 0.09 + 9, z * 0.09)) * 0.55);
    // worn patch on the fight floor
    const ell = Math.hypot(x / 5.6, z / 3.7);
    const worn = (1 - smooth(0.35, 1.1, ell + nz.fbm2(x * 0.5, z * 0.5) * 0.35)) * 0.75;
    c.lerp(pal.dirt, worn * (0.75 + nz.n2(x * 1.4, z * 1.4) * 0.25));
    // fallen leaves and shade around the trees, darker under the trees beyond the clearing
    let lit = 0, shade = 0;
    for (const t of trees) {
      const d = Math.hypot(t.x - x, t.z - z), R0 = (t.p.crown || 2) * t.s;
      if (d < R0 * 1.3) { lit = Math.max(lit, (1 - d / (R0 * 1.3))); shade = Math.max(shade, 1 - d / (R0 * 1.3)); }
    }
    c.lerp(pal.litter, lit * 0.45 * smooth(-0.2, 0.4, nz.fbm2(x * 0.7, z * 0.7) + 0.2));
    c.lerp(pal.litter, smooth(0.3, 0.7, nz.fbm2(x * 0.3 - 5, z * 0.3)) * 0.3);
    // a worn trail leading off into the trees behind the clearing (and out past the camera)
    if (K.shell.path) {
      const px = Math.sin(z * 0.11 + (plan.seed % 7)) * 2.2 + Math.sin(z * 0.27 + 1.3) * 0.8;
      const hw = 0.75 + 0.25 * nz.n2(z * 0.3, 4);
      const on = (1 - smooth(hw * 0.6, hw * 1.25, Math.abs(x - px) + nz.n2(x * 1.3, z * 1.3) * 0.25)) * smooth(FLOOR.hz - 1, FLOOR.hz + 2, Math.abs(z));
      c.lerp(pal.dirt, on * 0.85);
    }
    const away = smooth(1.5, 6, edgeDist(x, z));
    c.multiplyScalar(1 - 0.22 * Math.max(away, shade * 0.6));
    c.multiplyScalar(1.08);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.computeVertexNormals(); g.computeBoundingSphere();
  const m = patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, map: detailTexture(), roughness: 1, metalness: 0, envMapIntensity: L.env }), U, { sway: false });
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.name = 'ground';
  return mesh;
}

function skyDome(L, forEnv = false) {
  const g = new THREE.SphereGeometry(forEnv ? 50 : 160, 24, 14);
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(L.skyTop) }, hor: { value: new THREE.Color(L.skyHorizon) }, gnd: { value: new THREE.Color(L.hemiGround) }, stars: { value: L.fireflies && !forEnv ? 1 : 0 } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 top; uniform vec3 hor; uniform vec3 gnd; uniform float stars; varying vec3 vD;
      float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }
      void main(){ float h = vD.y; vec3 c = h > 0.0 ? mix(hor, top, pow(clamp(h,0.0,1.0), 0.55)) : mix(hor, gnd, clamp(-h*3.0,0.0,1.0));
        if (stars > 0.5 && h > 0.05) { vec3 q = floor(vD * 260.0); float s = step(0.9975, h3(q)); c += vec3(s) * 0.8 * smoothstep(0.05, 0.4, h); }
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.name = 'sky'; mesh.renderOrder = -1; mesh.frustumCulled = false;
  return mesh;
}
// a tiny scene of just the sky, turned into image-based light (PMREM) for soft ambient light and metal reflections
function envScene(L) { const s = new THREE.Scene(); s.add(skyDome(L, true)); return s; }

function fireflyPoints(seed, n, ground, U) {
  const r = stream(seed, 'fireflies');
  const pos = new Float32Array(n * 3), ph = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let x, z; do { x = (r() * 2 - 1) * 13; z = (r() * 2 - 1) * 10; } while (edgeDist(x, z) < 0.3 || edgeDist(x, z) > 7);
    pos[i * 3] = x; pos[i * 3 + 1] = ground.H(x, z) + 0.4 + r() * 2.2; pos[i * 3 + 2] = z; ph[i] = r() * 100;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aPh', new THREE.BufferAttribute(ph, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: U.uTime, uPx: { value: Math.min(window.devicePixelRatio || 1, 2) } },
    vertexShader: `attribute float aPh; uniform float uTime; uniform float uPx; varying float vA;
      void main(){ vec3 p = position + vec3(sin(uTime*0.7+aPh)*0.5, sin(uTime*0.9+aPh*1.3)*0.3, cos(uTime*0.6+aPh*0.7)*0.5);
        vec4 mv = modelViewMatrix * vec4(p,1.0); gl_Position = projectionMatrix * mv;
        vA = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime*2.3 + aPh*5.0), 3.0);
        gl_PointSize = uPx * 30.0 / max(1.0, -mv.z * 0.22); }`,
    fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(vec3(1.0, 0.92, 0.55) * a * vA, a * vA); }`,
  });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.name = 'fireflies';
  return pts;
}

// faint floor outline and zone lines (preview aid)
export function floorMarks(zones) {
  const y = 0.03, pts = [];
  const { hx, hz } = FLOOR;
  const seg = (a, b) => pts.push(a[0], y, a[1], b[0], y, b[1]);
  seg([-hx, -hz], [hx, -hz]); seg([hx, -hz], [hx, hz]); seg([hx, hz], [-hx, hz]); seg([-hx, hz], [-hx, -hz]);
  for (const [u0, v0, u1, v1] of zones) {
    const x0 = (u0 - 0.5) * FLOOR.w, x1 = (u1 - 0.5) * FLOOR.w, z0 = (v0 - 0.5) * FLOOR.d, z1 = (v1 - 0.5) * FLOOR.d;
    if (u0 > 0) seg([x0, z0], [x0, z1]); if (v0 > 0) seg([x0, z0], [x1, z0]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false }));
  l.name = 'floor-marks'; l.renderOrder = 2;
  return l;
}
