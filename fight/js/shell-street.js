// The street shell: the road (cobbles, or a packed-earth lane for villages) with puddles, raised pavements or grass
// verges in front of the house rows, the far end of the street (a bridge and domed palace, a mill block, a church
// tower, a hill town), optional strings of lanterns or bunting across the street, and for the docks a quay edge and
// water on one side. House fronts themselves are pieces (line slots); each side's houses hide when the camera is
// outside that row, so a free camera always sees in.
import * as THREE from 'three';
import { part, merge, place, vary, smooth, C, strip, V } from './geo.js';
import { mulberry32, makeNoise, stream, hash32 } from './rng.js';
import { cobbleTexture, stoneTexture, pieceTexture } from './fx.js';
import { streetEnd, farRow } from './pieces-street.js';

// The street runs left to right along the fight floor (world x). The shell is built in street-local space (along the
// street = local z, across = local x) inside a group turned 90 degrees, so local (x, y, z) = world (z, y, -x): local +x is
// the back row (world -z), local -x the front row on the camera side.
export function streetDims(K) {
  const S = K.shell.street || {};
  const w = S.water === 'front' ? 'left' : S.water === 'back' ? 'right' : (S.water || null);
  return { fx: S.fronts || 7.0, kerb: S.kerb || 5.6, water: w };
}

export function streetShell(plan, K, pal, U, L, phone, patchMaterial) {
  const D = streetDims(K), S = K.shell.street || {}, J = plan.junction || null;
  const g = new THREE.Group(); g.name = 'street';
  const loc = new THREE.Group(); loc.name = 'street-local'; loc.rotation.y = Math.PI / 2; g.add(loc);
  const toWorld = (o) => Object.assign(o, { x: o.z, z: -o.x });
  const r = stream(plan.seed, 'street'), nz = makeNoise('street|' + plan.seed);
  const mat = (tex, rough = 0.9) => patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, map: tex, roughness: rough, metalness: 0, envMapIntensity: L.env }), U, { sway: false });
  const halos = [], smoke = [];

  // ---- the road: one big plane; colour carries the wear, puddle darkening and gutters ----
  const Z0 = -112, Z1 = 112, XB = J ? (D.fx + 6.5 + (J.far || J.len)) + 12 : 40;
  const puddles = [];
  for (let i = 0; i < (S.puddles ?? 6); i++) puddles.push({ x: (r() * 2 - 1) * (D.kerb - 1), z: -16 + r() * 32, a: 0.6 + r() * 1.6, b: 0.4 + r() * 0.9, t: r() * 3 });
  {
    const xa = D.water === 'left' ? -(D.kerb + 1.2) : -40, xb = D.water === 'right' ? D.kerb + 1.2 : XB;
    const geo = new THREE.PlaneGeometry(xb - xa, Z1 - Z0, phone ? 30 : 90, phone ? 56 : 180); geo.rotateX(-Math.PI / 2); geo.translate((xa + xb) / 2, 0, (Z0 + Z1) / 2);
    const P = geo.attributes.position, n = P.count, col = new Float32Array(n * 3), uv = new Float32Array(n * 2), tx = new Float32Array(n), c = new THREE.Color();
    const base = pal.road ? pal.road.clone() : C('#8a8478'), dirt = pal.dirt || C('#7a6448'), grass = (pal.grass && pal.grass[0]) || C('#5a6a34');
    for (let i = 0; i < n; i++) {
      const x = P.getX(i), z = P.getZ(i);
      let ax = Math.abs(x);
      if (J && x > D.kerb - 0.6 && Math.abs(z - J.x) < J.w / 2) ax = Math.min(ax, Math.abs(z - J.x) * D.kerb / (J.w / 2));   // the side street
      uv[i * 2] = x / 2.2; uv[i * 2 + 1] = z / 2.2;
      c.setRGB(1, 1, 1); tx[i] = 1;
      // wear down the middle, darker near the kerbs and under the houses
      c.multiplyScalar(0.92 + 0.12 * (1 - smooth(0, D.kerb, ax)) + nz.fbm2(x * 0.25, z * 0.25) * 0.1);
      if (S.lane) {      // village: earth with cobbles showing through, grass verges toward the houses
        const earth = smooth(-0.3, 0.4, nz.fbm2(x * 0.18 + 4, z * 0.18) + 0.15 - Math.abs(x) * 0.03);
        c.lerp(dirt.clone().multiplyScalar(1.5), earth * 0.8); tx[i] = 1 - earth * 0.75;
        const verge = smooth(D.kerb - 1.6 + nz.n2(z * 0.4, 1) * 0.8, D.kerb + 0.4, ax);
        c.lerp(grass.clone().multiplyScalar(1.35).lerp(dirt, nz.n2(x * 0.6, z * 0.6) * 0.3 + 0.1), verge * 0.9); tx[i] *= 1 - verge * 0.85;
      }
      for (const p of puddles) {
        const q = Math.hypot((x - p.x) / p.a, (z - p.z) / p.b) + nz.n2(x * 1.7 + p.t, z * 1.7) * 0.35;
        if (q < 1) c.multiplyScalar(1 - 0.3 * smooth(1, 0.6, q));
      }
      if (!S.lane) c.multiplyScalar(1 - 0.25 * smooth(D.kerb - 0.6, D.kerb - 0.1, ax) * (1 - smooth(D.kerb - 0.05, D.kerb, ax)));   // gutter
      col[i * 3] = c.r * base.r; col[i * 3 + 1] = c.g * base.g; col[i * 3 + 2] = c.b * base.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('aTex', new THREE.BufferAttribute(tx, 1));
    geo.computeVertexNormals();
    const tex = cobbleTexture(S.lane ? '#d8ccb8' : '#dcd6cc', S.lane ? '#8a7a62' : '#5a544a', 3);
    const rm = new THREE.MeshStandardMaterial({ vertexColors: true, map: tex, roughness: S.wet ? 0.42 : 0.85, metalness: 0, envMapIntensity: L.env }); rm.userData.texMix = true;
    const m = new THREE.Mesh(geo, patchMaterial(rm, U, { sway: false })); m.receiveShadow = true; m.name = 'road'; loc.add(m);
  }
  // puddles: dark glassy patches that pick up the sky and the lamps
  if (puddles.length) {
    const pm = new THREE.MeshStandardMaterial({ color: pal.puddle || C('#2a3038'), roughness: 0.03, metalness: 0.0, envMapIntensity: L.env * 3, transparent: true, opacity: 0.78, depthWrite: false });
    const geos = [];
    for (const p of puddles) {
      const sh = new THREE.Shape();
      for (let k = 0; k <= 20; k++) { const a = k / 20 * Math.PI * 2, rr = 0.72 + 0.28 * nz.n2(Math.cos(a) * 1.3 + p.t, Math.sin(a) * 1.3); const px = Math.cos(a) * p.a * rr * 0.8, pz = Math.sin(a) * p.b * rr * 0.8; k ? sh.lineTo(px, pz) : sh.moveTo(px, pz); }
      const gg = new THREE.ShapeGeometry(sh); gg.rotateX(-Math.PI / 2); gg.translate(p.x, 0.012, p.z);
      gg.deleteAttribute('uv'); geos.push(gg.index ? gg.toNonIndexed() : gg);
    }
    const pg = new THREE.Mesh(merge(geos.map((x) => { x.computeVertexNormals(); return x; })), pm); pg.name = 'puddles'; pg.renderOrder = 1; pg.receiveShadow = true; loc.add(pg);
  }

  // ---- pavements: raised flagstones with a kerb, in front of each house row (cities and mills) ----
  if (S.pavement !== false && !S.lane) {
    const tex = stoneTexture(S.flags || '#a8a090', '#4a443a', 12);
    for (const sx of [-1, 1]) {
      if (D.water && D.water === (sx < 0 ? 'left' : 'right')) continue;
      const spans = sx > 0 && J ? [[Z0, J.x - J.w / 2], [J.x + J.w / 2, Z1]] : [[Z0, Z1]];
      for (const [za, zb] of spans) {
      const w = 30, geo = new THREE.BoxGeometry(w, 0.16, zb - za, 1, 1, 1); geo.translate(sx * (D.kerb + w / 2), 0.08, (za + zb) / 2);
      const P = geo.attributes.position, uv = new Float32Array(P.count * 2), col = new Float32Array(P.count * 3);
      for (let i = 0; i < P.count; i++) { uv[i * 2] = P.getX(i) / 2.4; uv[i * 2 + 1] = P.getZ(i) / 2.4; col.set([0.95, 0.95, 0.95], i * 3); }
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const m = new THREE.Mesh(geo, mat(tex, 0.8)); m.receiveShadow = true; m.name = 'pavement'; loc.add(m);
      }
    }
  }

  // ---- the docks: a quay wall, mooring posts and water on one side ----
  if (D.water) {
    const sx = D.water === 'left' ? -1 : 1, qx = sx * (D.kerb + 0.6);
    const tex = stoneTexture(pal.quay ? '#' + pal.quay.getHexString() : '#6a6458', '#2a2620', 14);
    const wall = new THREE.BoxGeometry(1.2, 2.2, Z1 - Z0); wall.translate(qx, -1.0, (Z0 + Z1) / 2);
    const P = wall.attributes.position, uv = new Float32Array(P.count * 2), col = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) { uv[i * 2] = P.getZ(i) / 2.4; uv[i * 2 + 1] = P.getY(i) / 2.4; const k = 0.7 + 0.3 * smooth(-1.4, 0.1, P.getY(i)); col.set([k, k, k], i * 3); }
    wall.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); wall.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const wm = new THREE.Mesh(wall, mat(tex, 0.9)); wm.receiveShadow = true; wm.castShadow = true; wm.name = 'quay'; loc.add(wm);
    const water = new THREE.PlaneGeometry(120, Z1 - Z0 + 40, 1, 1); water.rotateX(-Math.PI / 2); water.translate(sx * (D.kerb + 1.2 + 60), -0.9, (Z0 + Z1) / 2 - 20);
    const wmat = new THREE.MeshStandardMaterial({ color: pal.water || C('#1e2a30'), roughness: 0.3, metalness: 0, envMapIntensity: L.env * 0.9 });
    const wmesh = new THREE.Mesh(water, wmat); wmesh.name = 'water'; wmesh.receiveShadow = true; loc.add(wmesh);
    // a low timber rail along the quay edge, broken where the steps go down
    { const fm = patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, envMapIntensity: L.env }), U, { sway: false }), fg = [];
      const fx = qx - sx * 0.35, wood = pal.timber || C('#3a2a1e');
      for (let z = Z0 + 4; z < Z1 - 4; z += 2.2) { if (r() < 0.2) { z += 2.2; continue; } fg.push(part(place(new THREE.BoxGeometry(0.16, 1.0, 0.16), { x: fx, y: 0.6, z }), { flat: true, color: wood })); fg.push(part(place(new THREE.BoxGeometry(0.08, 0.1, 2.2), { x: fx, y: 0.95, z: z + 1.1 }), { flat: true, color: wood })); }
      const fmesh = new THREE.Mesh(merge(fg), fm); fmesh.castShadow = true; fmesh.receiveShadow = true; fmesh.name = 'quay-rail'; loc.add(fmesh); }
    // a few moored boats
    const bmat = patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, envMapIntensity: L.env }), U, { sway: false });
    const boats = [];
    for (let i = 0; i < 5; i++) boats.push(boatGeo({ r: mulberry32(hash32('boat' + i + plan.seed)), nz, pal }, sx * (D.kerb + 3.2 + r() * 4), -22 + i * 9 + r() * 4));
    const bm = new THREE.Mesh(merge(boats), bmat); bm.castShadow = true; bm.receiveShadow = true; bm.name = 'boats'; loc.add(bm);
  }

  // ---- the far end of the street ----
  if (S.end) {
    const ctx = { r: mulberry32(hash32('end|' + S.end + '|' + plan.seed)), nz: makeNoise('end|' + S.end), pal, v: 0, smoke: [] };
    const geo = streetEnd(ctx, S.end, J ? J.w : D.fx * 2);
    const ex = J ? J.x : 0, ez = -(D.fx + 6.5 + (J ? (J.far || J.len) : 20));
    for (const [x, y, z, s] of ctx.smoke) smoke.push({ x: x + ex, y, z: z + ez, s });
    const em = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, envMapIntensity: L.env });
    em.map = pieceTexture('masonry', K.palette); em.userData.texMix = true;
    const m = new THREE.Mesh(geo, patchMaterial(em, U, { sway: false }));
    m.position.set(ex, 0, ez); m.castShadow = true; m.receiveShadow = true; m.name = 'street-end'; g.add(m);
  }

  // ---- far rows: simple houses carrying both streets on into the haze, and a block closing each far end ----
  {
    const kind = S.farRows || { church: 'cottage', arch: 'town', factory: 'mill', hilltown: 'dock' }[S.end] || 'cottage';
    const ctx = { r: mulberry32(hash32('far|' + plan.seed)), nz: makeNoise('far|' + plan.seed), pal, v: 0, smoke: [] };
    const fm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, envMapIntensity: L.env });
    fm.map = pieceTexture('masonry', K.palette); fm.userData.texMix = true;
    const mat = patchMaterial(fm, U, { sway: false });
    const x0 = S.rowEnd || 27.6, x1 = phone ? 86 : 108, fx = D.fx, geos = [];
    const add = (len, x, z, ry) => { const geo = farRow(ctx, kind, len); if (geo) { geo.rotateY(ry); geo.translate(x, 0, z); geos.push(geo); } };
    add(x1 - x0, x0, -fx, 0); add(x1 - x0, -x1, -fx, 0);                                   // back row, both ends
    if (D.water !== 'left') { add(x1 - x0, x1, fx, Math.PI); add(x1 - x0, -x0, fx, Math.PI); }   // front row, both ends
    const across = D.water === 'left' ? fx + 4 + D.kerb : 2 * fx + 8;
    add(across, x1 + 0.5, -(fx + 4), -Math.PI / 2); add(across, -(x1 + 0.5), -(fx + 4) + across, Math.PI / 2);   // closing each end
    if (J) {
      const z0 = 4 + 6.5 + J.len, zEnd = fx + 6.5 + (J.far || J.len) - 1.5, xo = J.w / 2 + 0.3;
      if (zEnd > z0 + 3) { add(zEnd - z0, J.x - xo, -z0, Math.PI / 2); add(zEnd - z0, J.x + xo, -zEnd, -Math.PI / 2); }
      // close the side street's far end with a cross row (a T), unless its end piece is itself a wall across it (arch, gate)
      if (!['arch', 'factory'].includes(S.end)) { const span = J.w / 2 + 16; add(2 * span, J.x - span, -zEnd, 0); }
    }
    if (geos.length) {
      const fmesh = new THREE.Mesh(merge(geos), mat); fmesh.receiveShadow = true; fmesh.castShadow = !phone; fmesh.name = 'far-rows'; g.add(fmesh);
    }
  }

  // ---- strings across the street: lanterns (warm halos at night) or bunting ----
  if (S.strings) {
    const lmat = patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0, envMapIntensity: L.env }), U, { sway: true });
    const geos = [];
    for (const sxl of S.strings.x || [D.kerb - 0.5]) for (let za = -24; za < 24; za += 8) {
      const y0 = S.strings.y || 6.0, sag = 0.8, n = 12;
      const pts = []; for (let k = 0; k <= n; k++) { const t = k / n; pts.push(V(sxl, y0 - sag * 4 * t * (1 - t), za + t * 8)); }
      for (let k = 0; k < n; k++) {
        const a = pts[k], b = pts[k + 1], mid = a.clone().add(b).multiplyScalar(0.5), len = a.distanceTo(b);
        const cg = new THREE.CylinderGeometry(0.012, 0.012, len, 3); cg.rotateX(Math.PI / 2 - Math.atan2(b.y - a.y, b.z - a.z)); cg.translate(mid.x, mid.y, mid.z);
        geos.push(part(cg, { color: C('#2a2420'), ao: false }));
      }
      for (let k = 1; k < n; k += S.strings.kind === 'lanterns' ? 3 : S.strings.kind === 'mixed' ? 1 : 1) {
        const p = pts[k];
        const pennant = S.strings.kind === 'bunting' || (S.strings.kind === 'mixed' && k % 3 !== 0);
        if (pennant) {
          const ps = S.strings.kind === 'mixed' ? 0.7 : 1, cc = (pal.bunting || [C('#a83a2a'), C('#d8b04a'), C('#3a5a8a')])[(k + Math.round(za)) % 3 < 0 ? 0 : (k + Math.round(za / 8)) % 3];
          for (const sg of [1, -1]) {
            const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.22 * ps * sg, 0, 0, 0.22 * ps * sg, 0, -0.45 * ps, 0], 3)); tri.translate(p.x, p.y, p.z);
            geos.push(part(tri, { color: cc, sway: 0.5, ao: false }));
          }
        } else {
          const lg = new THREE.SphereGeometry(0.11, 7, 5); lg.scale(1, 1.3, 1); lg.translate(p.x, p.y - 0.25, p.z);
          geos.push(part(lg, { color: pal.lampGlass || C('#ffcf80'), glow: 1, ao: false, sway: 0.2 }));
          halos.push(toWorld({ x: p.x, y: p.y - 0.25, z: p.z, size: 0.7, color: S.strings.halo || '#ffb860', flicker: 0.5 }));
        }
      }
    }
    const sm = new THREE.Mesh(merge(geos), lmat); sm.name = 'strings'; loc.add(sm);
  }

  // which row a piece stands in (for hiding it when the camera is behind that row)
  const wallOf = (x, z) => (z < -D.fx + 0.9 ? 'back' : z > D.fx - 2.0 ? 'front' : null);
  function update(cam) {
    const p = cam.position;
    return { back: p.z < -D.fx + 0.4, front: p.z > D.fx - 0.4 };
  }
  return { group: g, update, wallOf, halos, smoke, lamps: [], dims: D };
}

// a small clinker rowing boat, pointing along z, floating at the water line
function boatGeo(ctx, x, z) {
  const { r, pal } = ctx;
  const L = 3.6 + r() * 1.6, W = 1.3, H = 0.6, parts = [];
  const hull = new THREE.CylinderGeometry(W / 2, W / 2, L, 10, 4, true, Math.PI / 2, Math.PI);
  const P = hull.attributes.position;
  for (let i = 0; i < P.count; i++) { const y = P.getY(i), t = Math.abs(y) / (L / 2); P.setX(i, P.getX(i) * (1 - t * t * 0.85)); P.setZ(i, P.getZ(i) * (1 - t * t * 0.4) * (H / (W / 2))); }
  hull.rotateX(Math.PI / 2); hull.rotateZ(Math.PI);
  const col = pal.boat || C('#5a3a24');
  parts.push(part(hull, { flat: true, color: (p) => vary(col, 1, (Math.floor((p.y + 1) / 0.12) % 2) * 0.06 - 0.05), ao: false }));
  const back = hull.clone(); parts.push(part(doubleFaces(back), { flat: true, color: vary(col, 1, -0.2).clone(), ao: false }));
  for (const t of [-0.25, 0.2]) parts.push(part(place(new THREE.BoxGeometry(W * 0.9, 0.05, 0.25), { y: -0.1, z: t * L }), { flat: true, color: C('#8a6a44'), ao: false }));
  const g = merge(parts); g.rotateY(r() * 0.3 - 0.15); g.translate(x, -0.55, z);
  return g;
}
function doubleFaces(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position.array;
  for (let t = 0; t < P.length; t += 9) for (let k = 0; k < 3; k++) { const a = P[t + 3 + k]; P[t + 3 + k] = P[t + 6 + k]; P[t + 6 + k] = a; }
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  return g;
}
void strip;
