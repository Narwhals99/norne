// Max only: the sun's own shadows, and its rays (the levers are in levels.js: shadows, light, rays, glint; their costs are in
// docs/graphics-levels.md). Below Max nothing here runs, and the light code in util.js draws as before.
import * as THREE from '../vendor/three.module.min.js';
import { NOISE, sstep, hash2 } from './util.js';

/* The shadows. Before each picture the buildings, trees and flags are drawn once more as seen from the sun, depth only, into a
   square picture that covers what the camera sees. Every surface then looks itself up in it (util.js sunShadow). The square
   moves in whole texels and changes size in quarter steps of a doubling, so shadows hold still while the view pans and zooms
   instead of crawling. The land casts none of its own: its hills' shadows are baked into the light map already.
     casters  groups drawn into the shadow picture
     hide     everything else in the scene, left out of that pass
     size     the shadow picture's side in texels (0: no shadows)
     light, rays, glint   stronger light, sun rays, glints on water */
export function makeSun(renderer, W, scene, opts) {
  const u = W.u, size = opts.size || 0, casters = opts.casters || [], hide = opts.hide || [];
  u.uMax.value.set(opts.light ? 1 : 0, opts.rays ? 1 : 0, opts.glint ? 1 : 0, 0);
  const stats = { calls: 0, tris: 0 };
  const rays = opts.rays ? makeRays(W) : null;
  if (rays) scene.add(rays.mesh);
  let firstRays = true;
  if (!size) return { setOn() {}, on: false, update: (camera, cur, dirty = true) => { if (rays && (dirty || firstRays)) { firstRays = false; rays.update(camera, cur); } }, stats, dispose() { if (rays) rays.dispose(); } };

  const rt = new THREE.WebGLRenderTarget(size, size, {
    format: THREE.RedFormat, depthBuffer: true, generateMipmaps: false,
    depthTexture: new THREE.DepthTexture(size, size, THREE.UnsignedIntType),
  });
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 100);
  // the sun's own axes: it looks down -ez, along the light
  const ez = u.uSun.value.clone().normalize(), ex = new THREE.Vector3(0, 1, 0).cross(ez).normalize(), ey = ez.clone().cross(ex);
  cam.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(ex, ey, ez));

  // the same vertex shader as each caster's own material, so a building grows, spreads and hides exactly as it is drawn; no colour
  const twins = new Map();
  function twin(m) {
    let t = twins.get(m);
    if (!t) {
      t = new THREE.ShaderMaterial({
        vertexShader: m.vertexShader, fragmentShader: m.userData.depthFS || 'void main(){}', uniforms: m.uniforms, defines: m.defines,
        side: THREE.DoubleSide, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2,
      });
      twins.set(m, t);
    }
    return t;
  }

  // the corners and edge middles of the screen, followed to the ground (or as far as the view reaches)
  const ndc = [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1], [-1, 0], [1, 0], [0, 0]];
  const ray = new THREE.Vector3(), eye = new THREE.Vector3(), p = new THREE.Vector3();
  function fit(camera, cur) {
    const strength = 1 - sstep(110, 200, cur.dist);                 // from a whole region away a building is under a pixel
    if (strength <= 0) return 0;
    const reach = cur.dist * 3.2, floor = cur.ty, lift = Math.min(1.5, 0.2 + cur.dist * 0.25), tall = 4 + lift;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    eye.copy(camera.position);
    for (const [nx, ny] of ndc) {
      ray.set(nx, ny, 0.5).unproject(camera).sub(eye).normalize();
      const t = ray.y < -1e-4 ? Math.min(reach, (floor - eye.y) / ray.y) : reach;
      p.copy(eye).addScaledVector(ray, t); p.y = floor;
      for (let k = 0; k < 2; k++) {                                    // the ground, and a point above it so tall casters at the edge count
        const lx = p.dot(ex), ly = p.dot(ey), lz = p.dot(ez);
        x0 = Math.min(x0, lx); x1 = Math.max(x1, lx); y0 = Math.min(y0, ly); y1 = Math.max(y1, ly); z0 = Math.min(z0, lz); z1 = Math.max(z1, lz);
        p.y += lift;
      }
    }
    let w = Math.max(x1 - x0, y1 - y0) * 1.06;
    w = Math.pow(2, Math.ceil(Math.log2(w) * 4) / 4);
    const texel = w / size;
    const cx = Math.round((x0 + x1) / 2 / texel) * texel, cy = Math.round((y0 + y1) / 2 / texel) * texel;
    const cz = z1 + tall / Math.max(ez.y, 0.2) + 1;                  // anything up the sunbeam that could shade the view is in front
    cam.position.copy(ex).multiplyScalar(cx).addScaledVector(ey, cy).addScaledVector(ez, cz);
    cam.left = cam.bottom = -w / 2; cam.right = cam.top = w / 2; cam.near = 0.5; cam.far = cz - z0 + 2;
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    u.uShadowM.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    u.uShadowP.value.set(strength, 1 / size, texel, texel * 1.2 / (cam.far - cam.near));
    return strength;
  }

  const saved = [], shown = [];
  function render() {
    for (const o of hide) { shown.push(o.visible); o.visible = false; }
    if (rays) rays.mesh.visible = false;
    for (const g of casters) g.traverse((m) => { if (m.isMesh) { saved.push(m, m.material); m.material = twin(m.material); } });
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(before);
    stats.calls = renderer.info.render.calls; stats.tris = renderer.info.render.triangles;
    for (let i = 0; i < saved.length; i += 2) saved[i].material = saved[i + 1];
    hide.forEach((o, i) => { o.visible = shown[i]; });
    if (rays) rays.mesh.visible = true;
    saved.length = shown.length = 0;
    u.uShadow.value = rt.depthTexture;                                // bound only once it holds a picture
  }

  let first = true, on = true;
  function update(camera, cur, dirty = true) {
    if (!dirty && !first) return;
    first = false;
    if (rays) rays.update(camera, cur);
    if (on && fit(camera, cur) > 0) render();
    else { u.uShadowP.value.x = 0; stats.calls = stats.tris = 0; }
  }
  function dispose() { rt.dispose(); for (const t of twins.values()) t.dispose(); if (rays) rays.dispose(); }
  /* a slow device can do without the shadows for a while (engine.js); they come back once it keeps up again */
  function setOn(v) { if (on === !!v) return; on = !!v; first = true; }
  return { update, stats, dispose, setOn, get on() { return on; } };
}

/* Sun rays: soft beams of light slanting down from the sun through gaps in the clouds, laid out on a grid fixed to the world so
   they stay put as the view pans. The grid is sized to the view a doubling at a time; while zooming, one size of beam fades out
   as the next fades in, so beams never swell or slide. A beam is a long strip turned about its own axis to face the eye, added
   to the picture as light (one draw call). It fades out before it reaches the ground, so where it meets the land never shows,
   dims where a cloud stands over it, and comes and goes slowly. */
const RAYS_VS = /* glsl */`
in vec3 aG; in vec4 aB;
uniform vec3 uSun; uniform float uTime;
out vec2 vUv; out float vA, vSeed; out vec3 vW;
${NOISE}
void main(){
  vec3 g = aG, mid = g + uSun * (aB.y * 0.5);
  vec3 side = cross(uSun, normalize(cameraPosition - mid)); float sl = length(side); side /= max(sl, 1e-4);
  vec3 p = g + uSun * (position.y * aB.y) + side * (position.x * aB.x);
  float cloud = smoothstep(0.50, 0.78, fbm(g.xz * 0.03 + vec2(uTime * 0.010, uTime * 0.004)));
  vW = p; vUv = position.xy; vSeed = aB.w;
  vA = aB.z * smoothstep(0.15, 0.45, sl) * (1.0 - 0.8 * cloud) * (0.65 + 0.35 * sin(uTime * 0.25 + aB.w * 6.283));
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const RAYS_FS = /* glsl */`
precision highp float;
uniform vec3 uCam; uniform vec2 uFog; uniform float uTime; uniform vec4 uMax;
in vec2 vUv; in float vA, vSeed; in vec3 vW;
${NOISE}
void main(){
  float x = vUv.x, y = vUv.y, across = 1.0 - x * x;                     // x across the beam, y from the ground (0) up to the sun (1)
  float along = smoothstep(0.0, 0.25, y) * (1.0 - smoothstep(0.35, 1.0, y));
  float dust = 0.65 + 0.35 * vnoise(vec2(x * 1.3 + vSeed * 9.0, y * 6.0 - uTime * 0.12 + vSeed * 3.0));
  float fog = 1.0 - smoothstep(uFog.x, uFog.y, length(vW - uCam));
  float a = across * across * along * dust * fog * vA * uMax.y;
  if (a < 0.002) discard;
  gl_FragColor = vec4(vec3(1.0, 0.86, 0.62), a);
}`;
function makeRays(W) {
  const N = 96, u = W.u, sun = u.uSun.value;
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const aG = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3), aB = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4);
  aG.setUsage(THREE.DynamicDrawUsage); aB.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aG', aG); g.setAttribute('aB', aB); g.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({
    vertexShader: RAYS_VS, fragmentShader: RAYS_FS, uniforms: { ...u },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 5;
  const STRENGTH = 0.75, list = [];
  function update(camera, cur) {
    const lg = Math.log2(Math.max(cur.dist, 0.3) * 0.2), o0 = Math.floor(lg), f = lg - o0, fs = f * f * (3 - 2 * f);
    const R = cur.dist * 1.3, roof = camera.position.y * 0.7;
    list.length = 0;
    for (const [oct, wgt] of [[o0, 1 - fs], [o0 + 1, fs]]) {
      if (wgt < 0.01) continue;
      const S = 2 ** oct, i0 = Math.floor((cur.x - R) / S), i1 = Math.floor((cur.x + R) / S), j0 = Math.floor((cur.z - R) / S), j1 = Math.floor((cur.z + R) / S);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const k = oct * 7 + 101;
        if (hash2(i, j, k) > 0.36) continue;                             // about one cell in three has a beam
        const x = (i + hash2(i, j, k + 1)) * S, z = (j + hash2(i, j, k + 2)) * S, d = Math.hypot(x - cur.x, z - cur.z);
        if (d < R) list.push({ i, j, k, S, x, z, d, wgt });
      }
    }
    list.sort((a, b) => a.d - b.d);
    let n = 0;
    for (const b of list) {
      if (n >= N) break;
      const { i, j, k, S, x, z, d } = b, y = Math.max(0, W.heightAt(x, z));
      const len = Math.min(S * (2.5 + 2.5 * hash2(i, j, k + 3)), (roof - y) / sun.y);
      if (len < S) continue;
      aG.setXYZ(n, x, y, z);
      aB.setXYZW(n, S * (0.06 + 0.20 * hash2(i, j, k + 4)), len, STRENGTH * b.wgt * (0.6 + 0.4 * hash2(i, j, k + 5)) * (1 - sstep(R * 0.6, R, d)), hash2(i, j, k + 6));
      n++;
    }
    g.instanceCount = n; aG.needsUpdate = aB.needsUpdate = true;
    mesh.visible = n > 0;
  }
  return { mesh, update, dispose() { g.dispose(); mat.dispose(); } };
}
