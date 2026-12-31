"""tools/figbake/build_app.py <repo> [--check]: the character maker can make a fighter for Norne's 3D fights
(Jack, 2026-12-15: "if they don't have a figure designed by Jake, make them one based on their stats").

The 3D fight page (fight/, js/figcache.js) opens the maker hidden, as maker/?bake=1&lod#<json {id, look, weapon}>,
for every fighter it has no figure for yet. In bake mode the maker shows nothing, puts the look on, waits for its
models to load, then records the fighter the way 3d-pieces/fight-scenes/tools/bake-anim.js does in a test browser:
the skinned meshes once (morphs, race shaping and the mood baked in, a colour per vertex), every bone per frame of each
clip (on guard, run, the weapon's attacks, hit, block, dodge, knocked down), weapons and the shield as rigid pieces. It
posts the result to the fight page as {type:'norne-figbake', id, data} in the format js/fighters.js plays, and the fight
page keeps it on the device.

This step patches the checked-in maker/index.html in place and can be re-run (it swaps its own blocks):
  - the moves code becomes tools/figbake/moves_code.js (the maker's moves with the run and on-guard cycles the fight
    page needs, and the hooks the recording reads: __mvObjs, __mvDur, __mvMoves, __mvCat, __mvHand),
  - tick() stops asking for the next frame while window.__bakeHold is set, so the recording can step it itself,
  - /*FIG BAKE IN*/ hands the look from the address to the maker's saved-look start (LOOK_IN),
  - /*FIG BAKE*/ is the recording.
Run it last, after the maker generator and the Bugfolk, portrait, Kenku and figshot steps.
"""
import sys, os, re
HERE = os.path.dirname(os.path.abspath(__file__))
repo = sys.argv[1]
check = '--check' in sys.argv
path = os.path.join(repo, 'maker', 'index.html')
s = open(path, encoding='utf-8').read()
orig = s

# ---- the moves code (with run + on guard and the recording hooks)
moves = open(os.path.join(HERE, 'moves_code.js'), encoding='utf-8').read().strip() + '\n'
assert moves.startswith('/*MOVES CODE*/') and moves.rstrip().endswith('/*END MOVES CODE*/')
assert s.count('/*MOVES CODE*/') == 1, 'moves block missing: run the maker generator first'
s = re.sub(r'/\*MOVES CODE\*/.*?/\*END MOVES CODE\*/\n', lambda m: moves, s, count=1, flags=re.S)

# ---- tick() hands the frame loop over to the recording
HOLD_OLD = '  renderer.render(scene, camera);\n  requestAnimationFrame(tick);\n}\n'
HOLD_NEW = '  renderer.render(scene, camera);\n  if (!window.__bakeHold) requestAnimationFrame(tick);\n}\n'
if HOLD_NEW not in s:
    assert s.count(HOLD_OLD) == 1, 'tick() end not found'
    s = s.replace(HOLD_OLD, HOLD_NEW, 1)

# ---- the look comes from the address in bake mode
BAKE_IN = r'''/*FIG BAKE IN*/
// Norne's 3D fights (tools/figbake/build_app.py): maker/?bake=1&lod#<{id, look, weapon}> records that look as a fighter
const BAKE = (() => { if (!params.has('bake')) return null;
  try { const o = JSON.parse(decodeURIComponent(location.hash.slice(1))); return o && o.id && o.look && typeof o.look === 'object' ? o : null; } catch (e) { return null; } })();
const BAKE_IN = BAKE ? { cid: 'bake', name: '', look: BAKE.look } : null;
// what is still loading (models, pictures, the hair and beard data): the recording waits until nothing is
let bakePend = 0;
if (BAKE) {
  document.documentElement.classList.add('bake');
  const st = document.createElement('style');
  st.textContent = 'html.bake body > :not(#app):not(script), html.bake #app > :not(canvas) { display: none !important; }';
  document.head.appendChild(st);
  renderer.shadowMap.enabled = false; renderer.setPixelRatio(1);
  const M = THREE.DefaultLoadingManager, s0 = M.itemStart.bind(M), e0 = M.itemEnd.bind(M);
  M.itemStart = (u) => { bakePend++; s0(u); }; M.itemEnd = (u) => { bakePend = Math.max(0, bakePend - 1); e0(u); };
  const f0 = window.fetch.bind(window);
  window.fetch = (...a) => { bakePend++; return f0(...a).finally(() => { bakePend = Math.max(0, bakePend - 1); }); };
}
/*END FIG BAKE IN*/
'''
if '/*FIG BAKE IN*/' in s:
    s = re.sub(r'/\*FIG BAKE IN\*/.*?/\*END FIG BAKE IN\*/\n', lambda m: BAKE_IN, s, count=1, flags=re.S)
else:
    anchor = '/*LOOK SAVE*/\n'
    assert s.count(anchor) == 1, 'LOOK SAVE block missing: run the maker generator first'
    s = s.replace(anchor, BAKE_IN + anchor, 1)
LI_OLD, LI_NEW = 'const LOOK_IN = (() => {', 'const LOOK_IN = BAKE_IN || (() => {'
if LI_NEW not in s:
    assert s.count(LI_OLD) == 1, 'LOOK_IN not found'
    s = s.replace(LI_OLD, LI_NEW, 1)

# ---- the recording
CODE = r'''/*FIG BAKE*/
// Records the look on screen as a fighter for the 3D fight page (js/fighters.js format, see tools/figbake/README.md).
// The same recording as 3d-pieces/fight-scenes/tools/bake-anim.js, run in the player's own browser: it steps tick()
// itself (window.__bakeHold), one call per frame, with the move fully on (__moveW) and the idle sway still (__time).
if (BAKE) (async () => {
  const send = (o) => { try { parent.postMessage(Object.assign({ type: 'norne-figbake', id: BAKE.id }, o), location.origin); } catch (e) {} };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // a breather for the fight page, which shares this thread: a message comes back sooner than a timer in a hidden frame
  const ch = new MessageChannel(); let wake = null; ch.port1.onmessage = () => { const w = wake; wake = null; if (w) w(); };
  const yieldNow = () => new Promise((r) => { wake = r; ch.port2.postMessage(0); });
  try {
    const t0 = performance.now();
    while (!(window.__viewer && window.__viewer.ready)) {
      if (window.__makerFailure) throw new Error(window.__makerFailure);
      if (performance.now() - t0 > 90000) throw new Error('the maker did not load');
      await sleep(50);
    }
    if (!window.__mvPlay || !window.__mvMoves) throw new Error('the maker has no moves');
    window.__bakeHold = true; window.__instant = true; window.__time = 1; window.__moveW = 1; window.__moveMs = 0;
    window.__mvWeapon(BAKE.weapon || 'sword', false); window.__mvPlay('guard');
    // faces, hair, beards and race parts can still be loading: step until nothing has been in flight for a while
    let quiet = 0;
    while (quiet < 8 && performance.now() - t0 < 120000) { tick(); await sleep(60); quiet = bakePend ? 0 : quiet + 1; }
    const B = cur; if (!B) throw new Error('no body');
    const data = await bakeFighter(B, BAKE.weapon || 'sword', yieldNow);
    data.id = BAKE.id; data.title = BAKE.title || ''; data.made = new Date().toISOString();
    send({ data, ms: Math.round(performance.now() - t0) });
  } catch (e) { console.error(e); send({ error: String((e && e.message) || e) }); }
})();
async function bakeFighter(B, weapon, breathe) {
  const REACT = ['hit', 'block', 'dodge', 'down'];
  let sceneRoot = B.root; while (sceneRoot.parent) sceneRoot = sceneRoot.parent;
  B.root.updateMatrixWorld(true);
  const rootInv = B.root.matrixWorld.clone().invert();
  // ---- meshes (once: geometry is in bind space, so the pose does not matter)
  const meshes = []; B.root.traverseVisible((o) => { if (o.isSkinnedMesh) meshes.push(o); });
  // Seated figures borrow the tavern pose. Keep the full rig ahead of face
  // subsets so a head cannot precede its parent in the local transform pass.
  if (BAKE.salon) meshes.sort((a,b) => b.skeleton.bones.length - a.skeleton.bones.length);
  const bones = [], boneIx = new Map();
  for (const m of meshes) for (const bn of m.skeleton.bones) if (!boneIx.has(bn)) { boneIx.set(bn, bones.length); bones.push(bn); }
  const parentOf = bones.map((bn) => (boneIx.has(bn.parent) ? boneIx.get(bn.parent) : -1));
  let hairCol = null; B.root.traverseVisible((o) => { if (o.isMesh && o.material && o.material.name === 'Hair') hairCol = o.material.color; });
  const colOf = (mat) => {
    let col = mat.color ? mat.color.clone() : new THREE.Color(1, 1, 1);
    if (mat.name === 'HairFade' && hairCol) col = hairCol.clone();
    if (mat.map && mat.name !== 'Hair' && mat.name !== 'HairFade' && mat.map.image && mat.map.image.width) {
      const im = mat.map.image, cv = document.createElement('canvas'); cv.width = cv.height = 8;
      try { const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(im, 0, 0, 8, 8); const d = cx.getImageData(0, 0, 8, 8).data; let r = 0, g = 0, bb = 0;
        for (let q = 0; q < d.length; q += 4) { r += d[q]; g += d[q + 1]; bb += d[q + 2]; }
        col.multiply(new THREE.Color().setRGB(r / 64 / 255, g / 64 / 255, bb / 64 / 255, THREE.SRGBColorSpace)); } catch (e) {}
    }
    const s = col.clone().convertLinearToSRGB(); return [Math.round(s.r * 255), Math.round(s.g * 255), Math.round(s.b * 255)];
  };
  const sig = (m) => { const a = []; for (const M of m.skeleton.boneInverses) for (const e of M.elements) a.push(e.toFixed(4)); for (const e of m.bindMatrix.elements) a.push(e.toFixed(4)); return a.join(','); };
  const groups = new Map();
  let tris = 0;
  for (const o of meshes) {
    const g = o.geometry, P = g.attributes.position, N = g.attributes.normal, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const ranges = g.groups && g.groups.length ? g.groups : [{ start: 0, count: g.index ? g.index.count : P.count, materialIndex: 0 }];
    const mP = g.morphAttributes.position, mN = g.morphAttributes.normal, infl = o.morphTargetInfluences, rel = g.morphTargetsRelative;
    const idx = g.index ? (q) => g.index.getX(q) : (q) => q;
    const s = sig(o);
    for (const r of ranges) {
      const mat = mats[r.materialIndex || 0]; if (!mat || !mat.visible || mat.type === 'ShadowMaterial' || (mat.colorWrite === false) || mat.name === 'Lash') continue;
      const metal = (mat.metalness || 0) > 0.4, off = mat.polygonOffset ? mat.polygonOffsetFactor || 1 : 0, dbl = mat.side === 2 ? 1 : 0, key = s + '|' + metal + '|' + off + '|' + dbl;
      if (!groups.has(key)) {
        const inv = new Array(bones.length).fill(null);
        o.skeleton.bones.forEach((bn, i) => { inv[boneIx.get(bn)] = Array.from(o.skeleton.boneInverses[i].elements); });
        groups.set(key, { metal, off, dbl, inv, bind: Array.from(o.bindMatrix.elements), p: [], n: [], c: [], si: [], sw: [], i: [], rough: [] });
      }
      const G = groups.get(key), at = mat.userData.bakeColour && mat.userData.bakeColour(g), col = at ? null : colOf(mat), map = new Map();   // a face keeps its brows, lips and irises, point by point
      const paint = BAKE.salon && !at && mat.vertexColors && g.attributes.color;
      const rgb = paint && new THREE.Color(); // Kenku feathers and other vertex-painted parts
      for (let q = r.start; q < r.start + Math.min(r.count, (g.index ? g.index.count : P.count) - r.start); q++) {
        const k = idx(q); let to = map.get(k);
        if (to === undefined) {
          to = G.p.length / 3; map.set(k, to);
          let x = P.getX(k), y = P.getY(k), z = P.getZ(k), nx = N ? N.getX(k) : 0, ny = N ? N.getY(k) : 1, nz = N ? N.getZ(k) : 0;
          if (mP && infl) { let sum = 0; for (let t = 0; t < mP.length; t++) { const w = infl[t]; if (!w) continue; sum += w;
            x += mP[t].getX(k) * w; y += mP[t].getY(k) * w; z += mP[t].getZ(k) * w;
            if (mN) { nx += mN[t].getX(k) * w; ny += mN[t].getY(k) * w; nz += mN[t].getZ(k) * w; } }
            if (!rel && sum) { x -= P.getX(k) * sum; y -= P.getY(k) * sum; z -= P.getZ(k) * sum; } }
          const nl = Math.hypot(nx, ny, nz) || 1;
          const colour = paint ? rgb.fromBufferAttribute(paint,k).multiply(mat.color).convertLinearToSRGB()
            .toArray().map(x => Math.round(255 * Math.min(1, Math.max(0, x)))) : at ? at(k) : col;
          G.p.push(x, y, z); G.n.push(nx / nl, ny / nl, nz / nl); G.c.push(...colour); G.rough.push(mat.roughness ?? 0.8);
          for (let j = 0; j < 4; j++) { const w = SW.getComponent(k, j); G.si.push(w ? boneIx.get(o.skeleton.bones[SI.getComponent(k, j)]) : 0); G.sw.push(w); }
        }
        G.i.push(to);
      }
      tris += r.count / 3;
    }
  }
  await breathe();
  // ---- rigid objects (weapon, second weapon, shield): geometry in object space
  const objMeshes = (obj) => { const out = []; obj.updateMatrixWorld(true); const inv = obj.matrixWorld.clone().invert();
    obj.traverse((c) => { if (!c.isMesh || !c.visible) return; let vis = true; for (let a = c; a && a !== obj; a = a.parent) if (!a.visible) vis = false; if (!vis) return;
      const M = inv.clone().multiply(c.matrixWorld), g = c.geometry, P = g.attributes.position, N = g.attributes.normal, mat = Array.isArray(c.material) ? c.material[0] : c.material;
      if (mat.transparent && mat.opacity < 0.9) return;
      const v = new THREE.Vector3(), nn = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(M), p = [], n = [], ii = [];
      for (let k = 0; k < P.count; k++) { v.fromBufferAttribute(P, k).applyMatrix4(M); p.push(v.x, v.y, v.z); nn.fromBufferAttribute(N, k).applyMatrix3(nm).normalize(); n.push(nn.x, nn.y, nn.z); }
      if (g.index) for (let q = 0; q < g.index.count; q++) ii.push(g.index.getX(q)); else for (let q = 0; q < P.count; q++) ii.push(q);
      out.push({ p, n, i: ii, col: colOf(mat), dbl: mat.side === 2 ? 1 : 0, metal: (mat.metalness || 0) > 0.4, rough: mat.roughness ?? 0.6 }); });
    return out; };
  const objs = {};
  const objKeys = () => sceneRoot.children.filter((o) => o.isGroup && o.matrixAutoUpdate === false);
  const nameOf = (o) => { for (const [k, v] of Object.entries(window.__mvObjs || {})) if (v === o) return k; return o.uuid; };
  // ---- clips
  const clipList = [{ name: 'guard', move: 'guard', dur: 3200, fps: 15, loop: true }, { name: 'run', move: 'run', dur: 660, fps: 30, loop: true }];
  for (const m of [...new Set(window.__mvMoves(weapon))]) clipList.push({ name: m, move: m, dur: window.__mvDur(m), fps: 30, attack: true });
  for (const m of REACT) clipList.push({ name: m, move: m, dur: window.__mvDur(m), fps: 30 });
  // The table needs limb lengths and scales from just one frame, no attacks or held weapons.
  if (BAKE.salon) clipList.splice(0,clipList.length,{name:'guard',move:'guard',dur:1000,fps:1,loop:true});
  const clips = {};
  const m4 = new THREE.Matrix4(), pw = new THREE.Matrix4(), Pv = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3();
  const gl = Array.from({ length: bones.length }, () => new THREE.Matrix4());
  for (const C of clipList) {
    window.__mvPlay(C.move);
    const frames = C.loop ? Math.round(C.dur / 1000 * C.fps) : Math.round(C.dur / 1000 * C.fps) + 1;
    const bq = bones.map(() => []), bs = bones.map(() => null), ob = {};
    for (let f = 0; f < frames; f++) {
      window.__moveMs = Math.min(C.dur - 1, (f * 1000) / C.fps);
      tick();
      if (f % 6 === 5) await breathe();
      // the height pass leaves each bone's world matrix as position * rotation * its own scale: keep that scale apart
      // (the same every frame) and store the unscaled pose relative to the parent
      for (let i = 0; i < bones.length; i++) {
        m4.copy(rootInv).multiply(bones[i].matrixWorld).decompose(Pv, Q, S);
        if (!bs[i]) bs[i] = S.toArray();
        gl[i].compose(Pv, Q, S.set(1, 1, 1));
        const L = parentOf[i] >= 0 ? pw.copy(gl[parentOf[i]]).invert().multiply(gl[i]) : gl[i].clone();
        L.decompose(Pv, Q, S);
        bq[i].push(Q.x, Q.y, Q.z, Q.w, Pv.x, Pv.y, Pv.z);
      }
      for (const o of BAKE.salon ? [] : objKeys()) {
        const key = nameOf(o);
        if (key.startsWith('fx_')) continue;
        if (!ob[key]) ob[key] = [];
        while (ob[key].length < f * 8) ob[key].push(0, 0, 0, 1, 0, 0, 0, 0);
        if (!o.visible) { ob[key].push(0, 0, 0, 1, 0, 0, 0, 0); continue; }
        m4.copy(rootInv).multiply(o.matrixWorld).decompose(Pv, Q, S);
        if (!objs[key] && S.x > 0.01) objs[key] = objMeshes(o);   // the shield grows in from scale 0 on block
        ob[key].push(Q.x, Q.y, Q.z, Q.w, Pv.x, Pv.y, Pv.z, S.x);
      }
    }
    for (const k of Object.keys(ob)) { while (ob[k].length < frames * 8) ob[k].push(0, 0, 0, 1, 0, 0, 0, 0); if (!ob[k].some((v, j) => j % 8 === 7 && v > 0)) delete ob[k]; }
    clips[C.name] = { fps: C.fps, frames, dur: C.dur, loop: !!C.loop, attack: !!C.attack, bones: bq, scale: bs, objs: ob };
  }
  window.__mvPlay('guard'); window.__moveMs = 0;
  return bakePack({ bones: bones.map((bn, i) => ({ n: bn.name, parent: parentOf[i] })), groups: [...groups.values()], objs, clips, tris,
    cat: window.__mvCat(weapon), hand: window.__mvHand(weapon), weapon });
}
// packed like bake-anim.js encode(): positions int16 with a scale, normals int8, colours uint8, quaternions x32767
function bakePack(r) {
  const b64 = (a) => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  const packGeo = (G) => {
    const nv = G.p.length / 3; let mx = 0; for (const v of G.p) mx = Math.max(mx, Math.abs(v));
    const S = Math.floor(32000 / Math.max(mx, 1e-3)), pos = new Int16Array(nv * 3); for (let k = 0; k < nv * 3; k++) pos[k] = Math.round(G.p[k] * S);
    const nrm = new Int8Array(nv * 3); for (let k = 0; k < nv * 3; k++) nrm[k] = Math.round(Math.max(-1, Math.min(1, G.n[k])) * 127);
    const idx = nv < 65536 ? new Uint16Array(G.i) : new Uint32Array(G.i);
    const rough = G.rough ? G.rough.reduce((a, x) => a + x, 0) / G.rough.length : G.roughV;
    const o = { verts: nv, scale: S, dbl: G.dbl || 0, metal: !!G.metal, rough: +(+rough).toFixed(2), idx32: nv >= 65536, pos: b64(pos), nrm: b64(nrm), col: b64(new Uint8Array(G.c)), idx: b64(idx) };
    if (G.si) { o.si = b64(new Uint8Array(G.si)); o.sw = b64(new Uint8Array(G.sw.map((w) => Math.round(w * 255)))); }
    return o;
  };
  const groups = r.groups.map((G) => Object.assign(packGeo(G), {
    inv: b64(new Float32Array(G.inv.flatMap((m) => m || [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]))), bind: G.bind, off: G.off || 0, dbl: G.dbl || 0 }));
  const objs = {};
  for (const [k, list] of Object.entries(r.objs)) objs[k] = list.map((m) => packGeo({ p: m.p, n: m.n, i: m.i, c: new Array(m.p.length / 3).fill(m.col).flat(), metal: m.metal, roughV: m.rough, dbl: m.dbl }));
  const PS = 2000, clips = {};
  for (const [name, C] of Object.entries(r.clips)) {
    const mode = [], data = [];
    C.bones.forEach((tr) => {
      let still = true; for (let f = 1; f < C.frames && still; f++) for (let j = 0; j < 7; j++) if (Math.abs(tr[f * 7 + j] - tr[j]) > 2e-4) { still = false; break; }
      mode.push(still ? 'c' : 'f');
      const n = still ? 1 : C.frames;
      let pq = null;
      for (let f = 0; f < n; f++) { let q = tr.slice(f * 7, f * 7 + 4);
        if (pq && q[0] * pq[0] + q[1] * pq[1] + q[2] * pq[2] + q[3] * pq[3] < 0) q = q.map((v) => -v);
        pq = q; data.push(...q.map((v) => Math.round(v * 32767)), ...tr.slice(f * 7 + 4, f * 7 + 7).map((v) => Math.round(v * PS))); }
    });
    const ob = {};
    for (const [k, tr] of Object.entries(C.objs)) ob[k] = b64(new Int16Array(tr.map((v, j) => Math.round(v * (j % 8 < 4 ? 32767 : j % 8 < 7 ? PS : 4000)))));
    clips[name] = { fps: C.fps, frames: C.frames, dur: C.dur, loop: C.loop, attack: C.attack, mode: mode.join(''), data: b64(new Int16Array(data)),
      scale: C.scale.map((s) => s.map((v) => +v.toFixed(5))), objs: ob };
  }
  return { v: 1, weapon: r.weapon, cat: r.cat, hand: r.hand, tris: r.tris, ps: PS, bones: r.bones, groups, objs, clips };
}
/*END FIG BAKE*/
'''
if '/*FIG BAKE*/' in s:
    s = re.sub(r'/\*FIG BAKE\*/.*?/\*END FIG BAKE\*/\n', lambda m: CODE, s, count=1, flags=re.S)
else:
    anchor = '/*END FIG SHOT*/\n'
    assert s.count(anchor) == 1, 'FIG SHOT block missing: run tools/figshot/build_app.py first'
    s = s.replace(anchor, anchor + CODE, 1)

if check:
    print('up to date' if s == orig else 'OUT OF DATE: run python3 tools/figbake/build_app.py .')
    sys.exit(0 if s == orig else 1)
if s != orig:
    open(path, 'w', encoding='utf-8').write(s)
print(path, 'patched' if s != orig else 'unchanged', len(s), 'bytes')
