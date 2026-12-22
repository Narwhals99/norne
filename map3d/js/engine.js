// Nörne in 3D: the map itself, as a part any page can hold. The stand-alone page (main.js) and the app's Map tab
// (js/map3d.js in the app) both start it with createMap().
import * as THREE from '../vendor/three.module.min.js';
import { loadWorld, makeLand, makeWater } from './terrain.js';
import { makeLines } from './lines.js';
import { makeTrees } from './trees.js';
import { makeSun } from './sun.js';
import { makeTowns } from './towns.js';
import { prepCities, makeSmoke, LOOKS } from './kit.js';
import { tuned, pickLevel } from './levels.js';
import { makeZones } from './cities.js';
import { makeLabels } from './labels.js';
import { makeFow } from './fow.js';
import { makeFlags } from './flags.js';
import { makeRig } from './controls.js';
import { makeFinish, makeCover, makeTownTrees, leafyTrees } from './style.js';

// how close a tap on a name flies in, by the kind of thing named
const FLY = { sea: 60, capital: 13, city: 10, hood: 4.2, town: 7.5, landmark: 7, mount: 16, region: 30, geo: 30, pin: 6 };

/* opts:
     gl, lab     the two canvases: the picture, and the clear sheet of names over it
     data        where the baked files are: a folder address ('data/'), or a function name -> address or Blob
     onStep(n)   called 8 times while loading
     see(key)    optional. The host may hide what a viewer has not been shown: false leaves a place or nation out, and keeps a
                 borough's name and border off its streets (seeBoroughs() changes that later, without making the map again)
     live(key)   optional. The host's own name for a place: { text, sub }, or null to hide its name
     onPick(l)   a tap on a name (l.key is set when the host knows the place), or null for a tap on open map.
                 Return true and the map stays where it is; otherwise it flies to the name
     onDraw(s)   after every drawn frame that moved: s.turn is the compass angle
     phone, calm, still  small screen, no water movement, no draw loop (the host calls frame())
     level       graphics level: low, medium, high, extra or max (levels.js). Anything else: the device's own (a phone medium,
                 a computer high). To change it, dispose the map and make a new one
     plain(key)  optional. true draws that designed city (D.cities, by its pin's key) as an ordinary town: the viewer has not
                 been there yet
     fow         optional: { seen, known } shapes for a fog of war (fow.js). Nothing is built under it; borders and names show
                 over it. setFow()
                 changes it later without making the map again
     levers      optional. The app's graphics levers laid over the level (levels.js tuned): sharp, aa, fps, shadow, scenery,
                 trees, build, smoke, plants, ink
     onLost()    optional. The graphics card dropped the map (a driver reset, or the card ran out of memory). The map stops
                 for good; the host decides what to start instead */
export async function createMap(opts) {
  const glc = opts.gl, labc = opts.lab;
  const W = await loadWorld(opts.data, opts.onStep);
  const D = W.data, see = opts.see;
  if (see) {                                                           // the viewer's own share of the world, settled before anything is built
    D.nations = D.nations.filter((n) => !n.key || see(n.key));
    D.places = D.places.filter((p) => !p.key || see(p.key));
    // a borough stays standing when the viewer has not been shown it: only its name and its border wait for the reveal
    D.cities = (D.cities || []).filter((c) => (!c.key || see(c.key)) && (!c.map || see(c.map)));
  }
  if (opts.plain) D.cities = (D.cities || []).filter((c) => !c.key || !opts.plain(c.key));
  const phone = opts.phone ?? (matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 520);
  const level = pickLevel(opts.level, phone), G = tuned(level, opts.levers);
  const renderer = new THREE.WebGLRenderer({ canvas: glc, antialias: G.aa && !G.ink, powerPreference: 'high-performance' });
  if (!renderer.capabilities.isWebGL2) { renderer.dispose(); throw new Error('WebGL 2 is needed'); }
  /* which graphics card the browser drew with: a laptop's browser often runs on the small chip beside its real card, and a
     browser that has given up on the card draws with the processor (SwiftShader, Basic Render), many times slower */
  const glx = renderer.getContext(), dbg = glx.getExtension('WEBGL_debug_renderer_info');
  const gpu = String((dbg && glx.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) || glx.getParameter(glx.RENDERER) || '');
  const soft = /swiftshader|llvmpipe|softpipe|basic render|software/i.test(gpu);
  renderer.setClearColor(0x1a100a);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, 1, 5000);
  W.u.uSty.value.set(G.plants ? 1 : 0, G.dress ? 1 : 0, G.plants ? 1 : 0, 0);
  prepCities(W);                                                       // cities with a look of their own draw their own streets
  const land = makeLand(W), water = makeWater(W), lines = makeLines(W);
  let budget = G.trees;
  /* the fog of war is made first: nothing is built or grown where it lies (towns, bridges, ships, trees, smoke, flags), so a
     player's map draws only what they have come to know. Borders and names still show over it */
  let fow = opts.fow ? makeFow(W, opts.fow) : null;
  W.fogAt = (x, z) => (fow ? fow.at(x, z) : 2);
  const towns = makeTowns(W, lines.bridges, { minPx: G.minPx, detail: G.detail, G, dress: G.dress, leafy: G.plants > 0, hide: fow ? (x, z) => fow.at(x, z) === 0 : null });
  const trees = makeTrees(W, G.trees, towns.clear, G.plants ? leafyTrees : null);
  // up close (style.js): what grows on the ground, leaves on the trees in towns, and the finishing pass
  const cover = G.plants ? makeCover(W, towns, G.plants) : null, townTrees = G.plants ? makeTownTrees(W, towns.townTrees) : null, finish = G.ink ? makeFinish(renderer, W, camera, G.ink, G.aa) : null;
  trees.setBudget(budget);
  lines.addStreets(towns.streets, towns.cobbles, LOOKS.timber.street, G.cobbles);
  const zones = makeZones(W, D.cities || []), smoke = makeSmoke(W, G.smoke ? towns.smoke.filter((s) => !fow || fow.at(s[0], s[2])) : []);
  const fs = D.flagSheet, flags = makeFlags(W, fs ? towns.flags : [], W.tex.flags, fs ? [fs.cols, fs.rows] : [1, 1], { minPx: G.minPx, wave: G.flags > 0, wear: Math.max(1, G.flags) });
  if (see) zones.see(see);
  zones.group.renderOrder = towns.pave.renderOrder = 1; trees.group.renderOrder = towns.group.renderOrder = 2;          // land, then the borough ground, then what stands on it
  flags.group.renderOrder = 2;
  if (cover) { cover.under.renderOrder = 1; cover.group.renderOrder = townTrees.group.renderOrder = 2; scene.add(cover.under, cover.group, townTrees.group); }
  lines.deep.visible = !!finish;
  scene.add(water.group, land.group, lines.group, zones.group, towns.pave, trees.group, towns.group, flags.group, smoke.group);
  // sky, only seen when the view is tilted right down
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { uSun: W.u.uSun, uMax: W.u.uMax },
    vertexShader: 'out vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * viewMatrix * vec4(position * 100.0 + cameraPosition, 1.0); gl_Position = p.xyww; }',
    // on Max the low sky glows towards the sun, as the haze does
    fragmentShader: `uniform vec3 uSun; uniform vec4 uMax; in vec3 vD;
void main(){ vec3 d = normalize(vD); float h = d.y; vec3 c = mix(vec3(0.80, 0.77, 0.68), vec3(0.46, 0.61, 0.77), smoothstep(0.0, 0.2, h));
  if (uMax.y > 0.0) c += vec3(0.10, 0.05, -0.03) * uMax.y * pow(max(dot(normalize(d.xz + 1e-5), normalize(uSun.xz)), 0.0), 2.0) * (1.0 - smoothstep(0.0, 0.25, h));
  gl_FragColor = vec4(c, 1.0); }`,
  }));
  sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);
  // Max: the sun's shadows, sun rays, stronger light and glints (sun.js). Below Max it only sets the air the rays would light
  const sun = makeSun(renderer, W, scene, {
    size: phone ? Math.min(G.shadows, 2048) : G.shadows, light: G.light, rays: G.rays, glint: G.glint,     // a phone: a quarter of the memory
    casters: [towns.group, trees.group, flags.group, ...(townTrees ? [townTrees.group] : [])], hide: [...(cover ? [cover.under, cover.group] : []), water.group, land.group, lines.group, zones.group, towns.pave, smoke.group, sky],
  });

  // a borough the viewer has not been shown has no name, whatever the host calls it
  const labels = makeLabels(labc, W, camera, towns.towns, (key) => (zones.hidden(key) ? null : opts.live ? opts.live(key) : undefined));
  function flyToLabel(l) {
    const d = l.t === 'nation' ? l.span * 1.5 : l.d || FLY[l.t] || 12;
    if (l.fly && rig.goal.dist > l.fly.d * 1.05) { rig.flyTo(l.fly.x, l.fly.z, l.fly.d); return; }
    rig.flyTo(l.x, l.z, Math.min(rig.goal.dist, d) === rig.goal.dist && rig.goal.dist < d * 1.4 ? rig.goal.dist : d);
  }
  const rig = makeRig(glc, W, camera, (x, y) => {
    const l = labels.hit(x, y);
    if (opts.onPick && opts.onPick(l || null)) return !!l;
    if (!l) return false;
    flyToLabel(l); return true;
  });

  let ratio = 1, vw = 1, vh = 1, dirty = true, gone = false, maxRatio = 1;
  // the sharpest the picture may be: the level's, never more than the screen has, and under the level's pixel budget
  const ceiling = () => Math.max(1, Math.min(devicePixelRatio || 1, G.ratio, Math.sqrt(G.px * 1e6 / Math.max(1, vw * vh))));
  function resize() {
    const w = glc.clientWidth, h = glc.clientHeight;
    if (!w || !h || gone) return false;                                // not on the page just now
    if (w === vw && h === vh && !resize.first) return false;
    const was = maxRatio; resize.first = false; vw = w; vh = h; maxRatio = ceiling();
    if (ratio > maxRatio || ratio === was) ratio = maxRatio;            // stepped down for speed: stays down; at the ceiling: follows it
    renderer.setPixelRatio(ratio); renderer.setSize(vw, vh, false);
    labels.resize(vw, vh, Math.min(devicePixelRatio || 1, 2));
    rig.resize(vw, vh); dirty = true; return true;
  }
  resize.first = true; resize();
  towns.setMinPx(G.minPx); flags.setMinPx(G.minPx);

  const nv = new THREE.Vector3(), tv = new THREE.Vector3(), pv = new THREE.Vector3(), ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const calm = !!opts.calm, still = !!opts.still, top = budget;
  /* Pacing. The screen asks for a picture at its own rate (a gaming laptop: 144 or more a second), but the map never draws
     more than its level allows (60 a second, 30 on low), and once the view has stood still for WAKE ms only REST a second: just the water and the clouds
     move then, slowly. With calm nothing moves at all, and the last picture stands until the view does. */
  const STEP = 1000 / G.fps, REST = 1000 / 15, WAKE = 1200, SLOW_MS = Math.max(34, STEP * 1.25);
  let last = performance.now(), time = 0, labelZ = -1, raf = 0, running = false, wasGrowing = true;
  let drawn = null, due = 0, stir = 0, pend = false, prev = 0, paced = false;
  /* Easing off on a slow device: a step down when moving is mostly slower than 30 a second, or at once when pictures take
     far too long (a laptop's browser on its small graphics chip), and a step back after a smooth spell. Down, in this order:
     thinner grass, a softer picture, no sun shadows, no ink pass, fewer trees; back up the other way round. Never past the level */
  let slow = 0, frames = 0, good = 0, hold = 0, wait = 20000, lush = 1, crawl = 0;   // lush: how much of the ground cover stands; crawl: ms spent on very slow pictures
  let inked = !!finish;                                                // the finishing pass is on (it can be set aside while the device is slow)
  const thin = (v) => { lush = v; cover.setAmount(v); dirty = true; };
  function sharp() { renderer.setPixelRatio(ratio); renderer.setSize(vw, vh, false); dirty = true; }
  function step(now) {                                                 // time goes on, and the camera eases towards where it was sent
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
    if (!calm) time += dt;
    return rig.update(dt);
  }
  function draw(moved) {
    moved = moved || dirty; dirty = false;
    const u = W.u; u.uTime.value = time;
    const z = u.uZ.value;
    let growing = false;
    if (moved || wasGrowing) {
      u.uPx.value = 2 * Math.tan(camera.fov * Math.PI / 360) / vh;
      if (moved) {
        land.update(camera, vh, G.land);
        lines.update(z); zones.update(z); towns.update(z); if (townTrees) townTrees.update(z); flags.update(z); smoke.update(z);
      }
      growing = trees.update(camera, z, rig.cur, phone);
      if (cover && cover.update(camera, rig.cur, phone)) growing = true;
      wasGrowing = growing;
      sun.update(camera, rig.cur, true);
    } else {
      sun.update(camera, rig.cur, false);
    }
    lines.deep.visible = !!finish && inked;
    if (finish && inked) drawn = finish.render(scene, rig.cur.dist); else { drawn = null; renderer.setRenderTarget(null); renderer.render(scene, camera); }
    if (moved || growing || labelZ < 0) {
      labels.draw(z); labelZ = z;
      if (opts.onDraw) {
        tv.set(rig.cur.x, rig.cur.ty, rig.cur.z).project(camera); nv.set(rig.cur.x, rig.cur.ty, rig.cur.z - z * 40).project(camera);
        opts.onDraw({ turn: Math.atan2((nv.x - tv.x) * vw, (nv.y - tv.y) * vh), z, moving: moved });
      }
    }
    return growing;
  }
  function down() {                                                    // one step down; false when there is nothing left to give
    if (cover && lush > 0.5) thin(lush - 0.3);                          // grass first: two steps thinner
    else if (ratio > 1) { ratio = Math.max(1, ratio - (ratio > 1.5 ? 0.5 : 0.25)); sharp(); }
    else if (sun.on) { sun.setOn(false); dirty = true; }
    else if (inked) { inked = false; dirty = true; }
    else if (budget > 9000) { budget = Math.round(budget * 0.65); trees.setBudget(budget); dirty = true; }      // then thin the forests
    else return false;
    return true;
  }
  function up() {
    if (budget < top) { budget = Math.min(top, Math.round(budget / 0.65)); trees.setBudget(budget); }
    else if (finish && !inked) inked = true;
    else if (G.shadows && !sun.on) sun.setOn(true);
    else if (ratio < maxRatio) { ratio = Math.min(maxRatio, ratio + 0.25); sharp(); }
    else if (cover && lush < 1) thin(Math.min(1, lush + 0.3));
    else return false;
    dirty = true; return true;
  }
  const full = () => budget >= top && (!finish || inked) && (!G.shadows || sun.on) && ratio >= maxRatio && (!cover || lush >= 1);
  function judge(now) {
    if (slow > 45 || crawl > 1500) {
      // far too slow: several steps at once, so a struggling card gets relief within a second instead of after a minute
      for (let n = crawl > 1500 ? 3 : 1; n > 0 && down(); n--);
      hold = now + wait; wait = Math.min(wait * 2, 300000); good = 0;                              // a step that fails again waits longer
    } else if (slow < 5 && now > hold) {
      if (++good >= 3 && !full()) { up(); good = 0; }                   // a device that has cooled down
    } else good = 0;
    frames = slow = crawl = 0;
  }
  function tick(now) {
    raf = running ? requestAnimationFrame(tick) : 0;
    if (gone) return;
    const moved = step(now) || dirty;
    if (moved) { if (now - stir >= WAKE) due = 0; stir = now; }         // waking up draws at once
    pend = pend || moved;
    const awake = now - stir < WAKE;
    if (!awake && calm) return;
    if (now < due - 4) return;
    const gap = awake ? STEP : REST;
    due = Math.max(due + gap, now + gap - 4);
    if (draw(pend)) stir = now;                                        // forests still filling in: keep the full pace
    pend = false;
    const span = now - prev; prev = now;
    if (awake && paced && !still) {                                    // only moving pictures count
      frames++;
      if (span > SLOW_MS) { slow++; if (span > 150 || (cover && slow > frames / 2)) crawl += Math.min(span, 800); }
      if (frames >= 90 || crawl > 1500) judge(now);
    }
    paced = awake;
  }
  /* Every shader is made ready before the first picture, with the browser's own background compiling where it has it. On
     Windows the browser turns each shader into Direct3D's own language first, which can take seconds for the big ones; done
     in the first picture instead, that stalls the whole page (and the graphics card's watchdog with it) */
  try { await renderer.compileAsync(scene, camera); } catch (e) { /* the first picture compiles what is left */ }
  /* the graphics card dropped the map: nothing drawn from now on, and the host is told so it can start something lighter */
  let lost = false;
  glc.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (lost || gone) return; lost = true; api.stop(); if (opts.onLost) opts.onLost(); });
  await labels.fonts();

  const api = {
    W, rig, camera, renderer, land, trees, towns, flags, labels, zones,
    resize,
    /* the draw loop: start() when the map is on screen, stop() when it is not */
    start() { if (running || gone || lost || still) return; running = true; last = stir = performance.now(); dirty = true; due = 0; paced = false; raf = requestAnimationFrame(tick); },
    stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; },
    get running() { return running; },
    /** true once the camera is where it was sent: a flight or a zoom is over */
    get settled() { const c = rig.cur, g = rig.goal; return Math.abs(c.dist - g.dist) < g.dist * 0.012 && Math.hypot(c.x - g.x, c.z - g.z) < g.dist * 0.012; },
    /* one picture now, outside the loop (the stand-alone page's ?still mode and tests) */
    frame(t) { if (lost || gone) return; dirty = true; step(t ?? performance.now()); draw(true); },
    redraw() { dirty = true; labelZ = -1; },
    /* where a spot on the ground is on screen (CSS px), or null when it is behind the view */
    project(x, z, out) {
      pv.set(x, Math.max(0, W.heightAt(x, z)), z).project(camera);
      if (pv.z > 1 || pv.z < -1) return null;
      out = out || {}; out.x = (pv.x * 0.5 + 0.5) * vw; out.y = (-pv.y * 0.5 + 0.5) * vh; return out;
    },
    /* fly so that a box of the world (x0, z0, x1, z1) fills the view. near = { x, z, k }: stand over that spot instead of the
       middle of the box, k times as close (a phone opening a wide map on the place that matters). top: px at the top of
       the view that the host's own controls cover, so the box is fitted into what is left below them */
    fit(x0, z0, x1, z1, snap, near, top = 0) {
      const w = Math.max(0.5, x1 - x0), h = Math.max(0.5, z1 - z0), asp = vw / vh, t = Math.tan(camera.fov * Math.PI / 360);
      const whole = w >= W.w * 0.97 && h >= W.h * 0.97, free = Math.max(0.5, 1 - top / vh);
      if (whole && !near) { rig.home(); if (snap) rig.snap(); return; }
      const d = Math.min(rig.far, Math.max(w / (2 * t * asp), h * 0.78 / (2 * t) / free) * 1.12);
      const g = near ? { x: near.x, z: near.z, dist: d * (near.k || 1) } : { x: (x0 + x1) / 2, z: (z0 + z1) / 2 + h * 0.03, dist: d };
      g.z -= top * g.dist * t / vh * 1.2;                               // half the covered strip, as ground
      if (snap) rig.set({ ...g, yaw: 0, tilt: 0 }); else { rig.goal.yaw = Math.round(rig.cur.yaw / (2 * Math.PI)) * 2 * Math.PI; rig.goal.tilt = 0; rig.flyTo(g.x, g.z, g.dist); }
    },
    /* what the view is over: the spot in the middle and how much ground the screen holds, in world units */
    view: () => ({ x: rig.cur.x, z: rig.cur.z, w: W.u.uZ.value * vw, h: W.u.uZ.value * vh }),
    flyTo(x, z, d) { rig.flyTo(x, z, d); },
    /* which boroughs this viewer has been shown (key -> bool): the rest keep their streets but lose their names and borders */
    seeBoroughs(fn) { if (zones.see(fn)) { dirty = true; labelZ = -1; } },
    /* the fog of war: new shapes (fow.js), or null for none. Forests regrow to match at once. true: the fog drew back from a
       place that was left unbuilt, so the host should make the map again to see its houses */
    setFow(f) {
      if (gone) return false;
      if (!f) { if (fow) { fow.dispose(); fow = null; } }
      else if (fow) fow.set(f); else fow = makeFow(W, f);
      trees.regrow(); dirty = true; labelZ = -1;
      return towns.skipped.some(([x, z]) => W.fogAt(x, z) > 0);
    },
    /* how well a spot is known under the fog: 0 fog, 1 charted, 2 seen (2 everywhere with no fog) */
    fogAt: (x, z) => (fow ? fow.at(x, z) : 2),
    /* the spot on the ground under a point of the screen (CSS px), or null when it is sky */
    ground(sx, sy) {
      ray.setFromCamera(ndc.set((sx / vw) * 2 - 1, -(sy / vh) * 2 + 1), camera);
      const o = ray.ray.origin, d = ray.ray.direction;
      if (d.y > -1e-4) return null;
      let y = 0, t = 0;
      for (let k = 0; k < 4; k++) { t = (y - o.y) / d.y; y = Math.max(0, W.heightAt(o.x + d.x * t, o.z + d.z * t)); }
      const x = o.x + d.x * t, z = o.z + d.z * t;
      return x < 0 || z < 0 || x > W.w || z > W.h ? null : { x, z };
    },
    flyToKey(key) { const l = labels.byKey(key); if (l) flyToLabel(l); return !!l; },
    level, gpu, soft, get lost() { return lost; }, stats: () => ({ level, tris: drawn ? drawn.tris : renderer.info.render.triangles, calls: drawn ? drawn.calls : renderer.info.render.calls, cover: cover ? cover.shown : null, shadow: { ...sun.stats }, trees: trees.shown, z: W.u.uZ.value, ratio, budget, lush, shadows: sun.on, ink: !!finish && inked, awake: performance.now() - stir < WAKE, buildings: towns.cost(camera) }),
    /* gives the graphics memory back. The canvases are finished with after this */
    dispose() {
      if (gone) return; gone = true; api.stop();
      scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); const m = o.material; if (m) (Array.isArray(m) ? m : [m]).forEach((x) => x.dispose()); });
      for (const t of Object.values(W.tex)) t.dispose();
      if (fow) fow.dispose(); if (finish) finish.dispose(); if (cover) { cover.dispose(); townTrees.dispose(); } trees.dispose(); sun.dispose(); renderer.dispose(); try { renderer.forceContextLoss(); } catch (e) { /* already gone */ }
    },
  };
  return api;
}
