// Fighters exported from the character maker WITH their moves (tools/bake-anim.js -> fighters/a-<id>.json).
// One fighter = skinned meshes on the maker's own skeleton (vertex colours), weapons as rigid pieces, and clips
// (on guard, run, the weapon's attacks, hit, block, dodge, knocked down) recorded frame by frame from the maker.
// Playback is plain sampling: no solving at run time, so four fighters cost little on a phone.
import * as THREE from 'three';
import { patchMaterial } from './scene.js';

const b64 = (s) => { const bin = atob(s); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; };
const cache = new Map();
export function loadFighterData(url) {
  if (!cache.has(url)) cache.set(url, fetch(url).then((r) => { if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); }).then(decode));
  return cache.get(url);
}

function geo(G, skinned) {
  const p16 = new Int16Array(b64(G.pos)), pos = new Float32Array(p16.length);
  for (let i = 0; i < pos.length; i++) pos[i] = p16[i] / G.scale;
  const c8 = new Uint8Array(b64(G.col)), col = new Float32Array(c8.length), c = new THREE.Color();
  for (let i = 0; i < c8.length; i += 3) { c.setRGB(c8[i] / 255, c8[i + 1] / 255, c8[i + 2] / 255, THREE.SRGBColorSpace); col[i] = c.r; col[i + 1] = c.g; col[i + 2] = c.b; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(b64(G.nrm)), 3, true));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (skinned) {
    g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(new Uint8Array(b64(G.si))), 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(b64(G.sw)), 4, true));
  }
  g.setIndex(new THREE.BufferAttribute(G.idx32 ? new Uint32Array(b64(G.idx)) : new Uint16Array(b64(G.idx)), 1));
  g.computeBoundingSphere();
  return g;
}

function alignAndMerge(rawGroups, nb) {
  if (!rawGroups.length) return [];
  const inv0 = [], inv0Raw = rawGroups[0].inv, bind0 = rawGroups[0].bind;
  for (let i = 0; i < nb; i++) inv0.push(new THREE.Matrix4().fromArray(inv0Raw, i * 16));
  const byKey = new Map(), unmerged = [];
  const invTmp = new THREE.Matrix4(), T = new THREE.Matrix4(), pred = new THREE.Matrix4(), nMat = new THREE.Matrix3(), v3 = new THREE.Vector3();
  for (const g of rawGroups) {
    const si = g.geo.attributes.skinIndex.array, sw = g.geo.attributes.skinWeight.array;
    const used = [];
    for (let i = 0; i < si.length; i++) if (sw[i] > 0 && !used.includes(si[i])) used.push(si[i]);
    let aligned = false;
    if (used.length && g.bind.every((x, i) => Math.abs(x - bind0[i]) < 1e-5)) {
      const u0 = used[0];
      T.copy(inv0[u0]).invert().multiply(invTmp.fromArray(g.inv, u0 * 16));
      let err = 0;
      for (const b of used) {
        pred.multiplyMatrices(inv0[b], T); invTmp.fromArray(g.inv, b * 16);
        for (let k = 0; k < 16; k++) err = Math.max(err, Math.abs(pred.elements[k] - invTmp.elements[k]));
      }
      if (err < 1e-3) {
        // bake the rigid bind-space offset T into position and normal so this group shares inv0
        const pos = g.geo.attributes.position, nrm = g.geo.attributes.normal;
        let isId = true;
        for (let k = 0; k < 16; k++) if (Math.abs(T.elements[k] - (k % 5 === 0 ? 1 : 0)) > 1e-6) { isId = false; break; }
        if (!isId) {
          nMat.getNormalMatrix(T);
          for (let i = 0; i < pos.count; i++) {
            v3.fromBufferAttribute(pos, i).applyMatrix4(T); pos.setXYZ(i, v3.x, v3.y, v3.z);
            v3.fromBufferAttribute(nrm, i).applyMatrix3(nMat).normalize(); nrm.setXYZ(i, v3.x, v3.y, v3.z);
          }
          pos.needsUpdate = nrm.needsUpdate = true;
        }
        const key = (g.off || 0) + '|' + (g.dbl || 0);
        if (!byKey.has(key)) byKey.set(key, []);
        byKey.get(key).push(g);
        aligned = true;
      }
    }
    if (!aligned) unmerged.push(g);
  }
  const out = [];
  for (const list of byKey.values()) {
    let nv = 0, ni = 0;
    for (const g of list) { nv += g.geo.attributes.position.count; ni += g.geo.index.count; }
    const pos = new Float32Array(nv * 3), nrm = new Int8Array(nv * 3), col = new Float32Array(nv * 3);
    const si = new Uint16Array(nv * 4), sw = new Uint8Array(nv * 4), pbr = new Float32Array(nv * 2);
    const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    let vo = 0, io = 0;
    for (const g of list) {
      const a = g.geo.attributes, c = a.position.count;
      const met = g.metal ? 0.85 : 0, rgh = g.metal ? 0.32 : Math.max(0.55, g.rough);
      pos.set(a.position.array, vo * 3); nrm.set(a.normal.array, vo * 3); col.set(a.color.array, vo * 3);
      si.set(a.skinIndex.array, vo * 4); sw.set(a.skinWeight.array, vo * 4);
      for (let i = 0; i < c; i++) { pbr[(vo + i) * 2] = met; pbr[(vo + i) * 2 + 1] = rgh; }
      const gi = g.geo.index.array;
      for (let i = 0; i < gi.length; i++) idx[io + i] = gi[i] + vo;
      vo += c; io += gi.length;
      g.geo.dispose();
    }
    const mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    mg.setAttribute('normal', new THREE.BufferAttribute(nrm, 3, true));
    mg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    mg.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    mg.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true));
    mg.setAttribute('aPbr', new THREE.BufferAttribute(pbr, 2));
    mg.setIndex(new THREE.BufferAttribute(idx, 1));
    mg.computeBoundingSphere();
    out.push({ geo: mg, pbr: true, off: list[0].off || 0, dbl: list[0].dbl || 0, shared: true, inv: inv0Raw, bind: bind0 });
  }
  return out.concat(unmerged);
}

// also for figures made on this device (js/figcache.js), which arrive as data, not a file
export function decodeFighter(J) { return decode(J); }
function decode(J) {
  const nb = J.bones.length;
  // bones in an order where parents come first
  const depth = J.bones.map((b) => { let d = 0, p = b.parent; while (p >= 0) { d++; p = J.bones[p].parent; } return d; });
  const order = [...J.bones.keys()].sort((a, b) => depth[a] - depth[b]);
  const clips = {};
  for (const [name, C] of Object.entries(J.clips)) {
    const raw = new Int16Array(b64(C.data)), off = new Int32Array(nb), still = new Uint8Array(nb);
    let o = 0;
    for (let i = 0; i < nb; i++) { off[i] = o; still[i] = C.mode[i] === 'c' ? 1 : 0; o += (still[i] ? 1 : C.frames) * 7; }
    const data = new Float32Array(raw.length);
    for (let i = 0; i < raw.length; i++) data[i] = (i % 7) < 4 ? raw[i] / 32767 : raw[i] / J.ps;
    const objs = {};
    for (const [k, s] of Object.entries(C.objs || {})) { const r = new Int16Array(b64(s)), d = new Float32Array(r.length);
      for (let i = 0; i < r.length; i++) { const j = i % 8; d[i] = j < 4 ? r[i] / 32767 : j < 7 ? r[i] / J.ps : r[i] / 4000; } objs[k] = d; }
    clips[name] = { name, fps: C.fps, frames: C.frames, dur: C.dur / 1000, loop: C.loop, attack: C.attack, data, off, still, scale: C.scale, objs };
  }
  const rawGroups = J.groups.map((G) => ({ geo: geo(G, true), metal: G.metal, rough: G.rough, off: G.off || 0, dbl: G.dbl || 0, inv: new Float32Array(b64(G.inv)), bind: G.bind }));
  const groups = alignAndMerge(rawGroups, nb);
  const objs = {};
  for (const [k, list] of Object.entries(J.objs)) objs[k] = list.map((G) => ({ geo: geo(G, false), metal: G.metal, rough: G.rough, dbl: G.dbl || 0 }));
  return { id: J.id, title: J.title, weapon: J.weapon, cat: J.cat, hand: J.hand, bones: J.bones, order, clips, groups, objs, tris: J.tris,
    attacks: Object.keys(clips).filter((k) => clips[k].attack) };
}

const MATS = new Map();
function material(metal, rough, U, off = 0, dbl = 0, pbr = false) {
  const key = (pbr ? 'pbr' : metal + '|' + rough) + '|' + off + '|' + dbl;
  if (!MATS.has(key)) {
    const m = pbr
      ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, envMapIntensity: 0.95 })
      : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: metal ? 0.32 : Math.max(0.55, rough), metalness: metal ? 0.85 : 0, envMapIntensity: metal ? 1.4 : 0.7 });
    if (dbl) m.side = THREE.DoubleSide;   // thin pieces (hair caps, cloth) are seen from both sides, as in the maker
    if (off) { m.polygonOffset = true; m.polygonOffsetFactor = off; m.polygonOffsetUnits = 1; }   // skin behind hair caps and brows
    patchMaterial(m, U, { sway: false, pbr });
    MATS.set(key, m);
  }
  return MATS.get(key);
}

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _p2 = new THREE.Vector3(), _s = new THREE.Vector3(), _m = new THREE.Matrix4();

// one fighter on the floor. Move it with F.root (position, rotation.y); F.play(clip) and F.update(dt) every frame.
export function makeFighter(D, U) {
  const root = new THREE.Group(); root.name = 'fighter-' + D.id;
  const bones = D.bones.map((b) => { const o = new THREE.Bone(); o.name = b.n; o.matrixAutoUpdate = false; o.matrixWorldAutoUpdate = false; return o; });
  const meshes = [];
  let sharedSkel = null, sharedBind = null;
  for (const G of D.groups) {
    let skel, bind;
    if (G.shared) {
      if (!sharedSkel) {
        const inv = []; for (let i = 0; i < bones.length; i++) inv.push(new THREE.Matrix4().fromArray(G.inv, i * 16));
        sharedSkel = new THREE.Skeleton(bones, inv);
        sharedBind = new THREE.Matrix4().fromArray(G.bind);
      }
      skel = sharedSkel; bind = sharedBind;
    } else {
      const inv = []; for (let i = 0; i < bones.length; i++) inv.push(new THREE.Matrix4().fromArray(G.inv, i * 16));
      skel = new THREE.Skeleton(bones, inv); bind = new THREE.Matrix4().fromArray(G.bind);
    }
    const m = new THREE.SkinnedMesh(G.geo, material(G.metal, G.rough, U, G.off, G.dbl, !!G.pbr));
    m.bind(skel, bind);
    m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
    root.add(m); meshes.push(m);
  }
  // weapons and shield: their world matrix is written directly each frame
  const objRoot = new THREE.Group(); objRoot.matrixAutoUpdate = false;
  const objs = {};
  for (const [k, list] of Object.entries(D.objs)) {
    const g = new THREE.Group(); g.matrixAutoUpdate = false; g.visible = false; g.userData.rel = new THREE.Matrix4();
    for (const G of list) { const m = new THREE.Mesh(G.geo, material(G.metal, G.rough, U, 0, G.dbl)); m.castShadow = true; m.frustumCulled = false; m.matrixAutoUpdate = false; g.add(m); }
    objs[k] = g; objRoot.add(g);
  }
  const nb = bones.length;
  const Lq = new Float32Array(nb * 4), Lp = new Float32Array(nb * 3), Ls = new Float32Array(nb * 3);   // the local pose now
  const Fq = new Float32Array(nb * 4), Fp = new Float32Array(nb * 3);                                     // the pose a fade starts from
  const world = bones.map(() => new THREE.Matrix4());
  const ix = new Map(D.bones.map((b, i) => [b.n, i]));
  const F = {
    D, root, objRoot, bones, objs, meshes, height: 1.75,
    clip: null, t: 0, speed: 1, fade: 0, fadeDur: 0, then: null, onEnd: null,
    // play a clip. opts: fade (s), then (clip that follows a one-shot; default guard), speed, onEnd
    play(name, opts = {}) {
      const C = D.clips[name] || D.clips.guard || Object.values(D.clips)[0];
      if (this.clip) { Fq.set(Lq); Fp.set(Lp); this.fade = 0; this.fadeDur = opts.fade == null ? 0.15 : opts.fade; } else this.fadeDur = 0;
      this.clip = C; this.t = opts.at || 0; this.speed = opts.speed || 1;
      this.then = opts.then === undefined ? (C.loop ? null : 'guard') : opts.then; this.onEnd = opts.onEnd || null;
      return C.dur;
    },
    sample() {
      const C = this.clip;
      let fx = this.t * C.fps;
      if (C.loop) fx = ((fx % C.frames) + C.frames) % C.frames; else fx = Math.min(Math.max(fx, 0), C.frames - 1);
      const f0 = Math.floor(fx), f1 = C.loop ? (f0 + 1) % C.frames : Math.min(f0 + 1, C.frames - 1), u = fx - f0;
      const w = this.fadeDur > 0 ? Math.min(1, this.fade / this.fadeDur) : 1, ws = w * w * (3 - 2 * w), d = C.data;
      for (let i = 0; i < nb; i++) {
        const o = C.off[i], still = C.still[i];
        const s = C.scale[i]; Ls[i * 3] = s[0]; Ls[i * 3 + 1] = s[1]; Ls[i * 3 + 2] = s[2];
        if (still && ws >= 1) {
          Lq[i * 4] = d[o]; Lq[i * 4 + 1] = d[o + 1]; Lq[i * 4 + 2] = d[o + 2]; Lq[i * 4 + 3] = d[o + 3];
          Lp[i * 3] = d[o + 4]; Lp[i * 3 + 1] = d[o + 5]; Lp[i * 3 + 2] = d[o + 6];
          continue;
        }
        const a = still ? o : o + f0 * 7, b = still ? o : o + f1 * 7;
        if (still) {
          _q.set(d[o], d[o + 1], d[o + 2], d[o + 3]);
        } else {
          _q.set(d[a], d[a + 1], d[a + 2], d[a + 3]); _q2.set(d[b], d[b + 1], d[b + 2], d[b + 3]); _q.slerp(_q2, u);
        }
        let px = still ? d[o + 4] : d[a + 4] + (d[b + 4] - d[a + 4]) * u;
        let py = still ? d[o + 5] : d[a + 5] + (d[b + 5] - d[a + 5]) * u;
        let pz = still ? d[o + 6] : d[a + 6] + (d[b + 6] - d[a + 6]) * u;
        if (ws < 1) {
          _q2.set(Fq[i * 4], Fq[i * 4 + 1], Fq[i * 4 + 2], Fq[i * 4 + 3]); _q2.slerp(_q, ws); _q.copy(_q2);
          px = Fp[i * 3] + (px - Fp[i * 3]) * ws; py = Fp[i * 3 + 1] + (py - Fp[i * 3 + 1]) * ws; pz = Fp[i * 3 + 2] + (pz - Fp[i * 3 + 2]) * ws;
        }
        Lq[i * 4] = _q.x; Lq[i * 4 + 1] = _q.y; Lq[i * 4 + 2] = _q.z; Lq[i * 4 + 3] = _q.w; Lp[i * 3] = px; Lp[i * 3 + 1] = py; Lp[i * 3 + 2] = pz;
      }
      for (const [k, g] of Object.entries(objs)) {
        const od = C.objs[k];
        if (!od) { g.visible = false; continue; }
        const a = f0 * 8, b = f1 * 8, sa = od[a + 7], sb = od[b + 7];
        if (sa <= 0 && sb <= 0) { g.visible = false; continue; }
        const uu = sa <= 0 ? 1 : sb <= 0 ? 0 : u;
        _q.set(od[a], od[a + 1], od[a + 2], od[a + 3]); _q2.set(od[b], od[b + 1], od[b + 2], od[b + 3]); _q.slerp(_q2, uu);
        _p.set(od[a + 4], od[a + 5], od[a + 6]).lerp(_p2.set(od[b + 4], od[b + 5], od[b + 6]), uu);
        const sc = sa <= 0 ? sb : sb <= 0 ? sa : sa + (sb - sa) * uu;
        g.userData.rel.compose(_p, _q, _s.set(sc, sc, sc));
        g.visible = true;
      }
    },
    update(dt) {
      if (!this.clip) this.play('guard');
      this.t += dt * this.speed; this.fade += dt;
      if (!this.clip.loop && this.t >= this.clip.dur) {
        const cb = this.onEnd; this.onEnd = null;
        if (this.then) this.play(this.then, { fade: 0.2 });
        if (cb) cb();
      }
      this.sample();
      root.updateMatrixWorld(true);
      const R = root.matrixWorld;
      for (const i of D.order) {
        // unscaled pose down the chain; each bone's own scale (height, build, race) goes on last, in its own axes
        _m.compose(_p.set(Lp[i * 3], Lp[i * 3 + 1], Lp[i * 3 + 2]), _q.set(Lq[i * 4], Lq[i * 4 + 1], Lq[i * 4 + 2], Lq[i * 4 + 3]), _s.set(1, 1, 1));
        const par = D.bones[i].parent;
        world[i].multiplyMatrices(par >= 0 ? world[par] : R, _m);
        bones[i].matrixWorld.copy(world[i]).scale(_s.set(Ls[i * 3], Ls[i * 3 + 1], Ls[i * 3 + 2]));
      }
      // objRoot stays at the origin, so a piece's own matrix is its world matrix (the scene's update keeps it so)
      for (const g of Object.values(objs)) if (g.visible) {
        g.matrix.multiplyMatrices(R, g.userData.rel); g.matrixWorld.copy(g.matrix);
        for (const m of g.children) m.matrixWorld.multiplyMatrices(g.matrixWorld, m.matrix);
      }
    },
    bone(name, out = new THREE.Vector3()) { return out.setFromMatrixPosition(world[ix.get(name) ?? 0]); },
    weaponTip(out = new THREE.Vector3()) {   // the far end of the held weapon (+Y of its model), or the main hand
      const g = Object.entries(objs).find(([k, o]) => k.startsWith('w_') && o.visible);
      if (!g) return this.bone(D.hand === 'l' ? 'hand_l' : 'hand_r', out);
      return out.set(0, 0.6, 0).applyMatrix4(g[1].matrixWorld);
    },
  };
  F.play('guard'); F.update(0);
  F.height = F.bone('Head').y - root.position.y + 0.12;
  return F;
}
