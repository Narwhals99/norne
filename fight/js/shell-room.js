// The room shell for indoor kits (tavern / inn): plank or flagstone floor, three walls (the fourth side stays open
// for the camera, like a stage), timber framing, ceiling beams, an optional gallery along the back wall, and iron
// candle wheels hung over the fight floor. Walls are single-sided and facing in, and each wall's framing hides when the
// camera is outside that wall, so a free or side camera always sees in.
import * as THREE from 'three';
import { part, merge, place, vary, mix, smooth, C, tube, V } from './geo.js';
import { mulberry32, makeNoise, stream, hash32 } from './rng.js';
import { FLOOR } from './generate.js';
import { plankTexture, stoneTexture, plasterTexture } from './fx.js';
import { chandelier, CHANDELIER_HALO } from './pieces-tavern.js';

export function roomDims(K) {
  const S = K.shell.room || {};
  return { rx: S.rx || FLOOR.hx + 4.5, back: S.back || FLOOR.hz + 5, front: S.front || FLOOR.hz + 6, height: S.height || 6.2, beamY: S.beamY || 4.9, gallery: S.gallery !== false, galleryY: S.galleryY || 3.2 };
}

export function roomShell(plan, K, pal, U, L, phone, patchMaterial) {
  const D = roomDims(K), S = K.shell.room || {};
  const g = new THREE.Group(); g.name = 'room';
  const groups = { left: new THREE.Group(), right: new THREE.Group(), back: new THREE.Group(), beams: new THREE.Group() };
  for (const [k, v] of Object.entries(groups)) { v.name = 'room-' + k; g.add(v); }
  const r = stream(plan.seed, 'room'), nz = makeNoise('room|' + plan.seed);
  const mat = (tex, rough = 0.9) => patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, map: tex, roughness: rough, metalness: 0, envMapIntensity: L.env }), U, { sway: false });
  const vmat = patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, envMapIntensity: L.env }), U, { sway: false });

  // ---- floor ----
  {
    const W = D.rx * 2 + 2, Dd = D.back + D.front + 2;
    const geo = new THREE.PlaneGeometry(W, Dd, 40, 30); geo.rotateX(-Math.PI / 2); geo.translate(0, 0, (D.front - D.back) / 2);
    const P = geo.attributes.position, n = P.count, col = new Float32Array(n * 3), uv = new Float32Array(n * 2), c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const x = P.getX(i), z = P.getZ(i);
      uv[i * 2] = x / 2; uv[i * 2 + 1] = z / 2;
      const wall = Math.min(D.rx - Math.abs(x), z + D.back);
      const k = (0.62 + 0.38 * smooth(0, 2.2, wall)) * (1 + nz.fbm2(x * 0.3, z * 0.3) * 0.12) * (1 + 0.1 * (1 - smooth(0, 4.5, Math.hypot(x / 1.3, z))));
      c.setRGB(k, k * 0.97, k * 0.92); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const tex = S.floor === 'flags' ? stoneTexture(K.palette.flags || '#8a8070', '#3a332a', 5) : plankTexture(K.palette.floor || '#6e4a2e', 6);
    const m = new THREE.Mesh(geo, mat(tex, 0.8)); m.receiveShadow = true; m.name = 'floor'; g.add(m);
  }

  // ---- walls: plaster (or stone) above a planked wainscot, single-sided facing in ----
  const wallTex = S.wall === 'stone' ? stoneTexture(K.palette.wallStone || '#857b6c', '#3c342a', 8) : plasterTexture(K.palette.plaster || '#cbb28a', 9);
  const wainTex = plankTexture(K.palette.wain || '#5a3c26', 10);
  const wallM = mat(wallTex, 0.95), wainM = mat(wainTex, 0.85);
  const H = D.height, wain = S.wainscot ?? 1.15;
  const walls = [
    ['back', D.rx * 2, (geo) => place(geo, { z: -D.back })],
    ['left', D.back + D.front, (geo) => place(geo, { ry: Math.PI / 2, x: -D.rx, z: (D.front - D.back) / 2 })],
    ['right', D.back + D.front, (geo) => place(geo, { ry: -Math.PI / 2, x: D.rx, z: (D.front - D.back) / 2 })],
  ];
  for (const [side, len, put] of walls) {
    for (const [y0, y1, m, tile] of [[0, wain, wainM, 2], [wain, H, wallM, 2.4]]) {
      const geo = new THREE.PlaneGeometry(len, y1 - y0, Math.ceil(len / 1.5), 6); geo.translate(0, (y0 + y1) / 2, 0);
      const P = geo.attributes.position, n = P.count, col = new Float32Array(n * 3), uv = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) {
        const x = P.getX(i), y = P.getY(i);
        uv[i * 2] = x / tile; uv[i * 2 + 1] = y / tile;
        const k = (0.6 + 0.4 * smooth(0, 1.2, y)) * (1 - 0.35 * smooth(H - 2.2, H, y)) * (0.92 + 0.08 * nz.n2(x * 0.4, y * 0.4 + 7)) * (0.75 + 0.25 * smooth(0, 2.5, len / 2 - Math.abs(x)));
        col[i * 3] = k; col[i * 3 + 1] = k * 0.98; col[i * 3 + 2] = k * 0.94;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      put(geo);
      const mesh = new THREE.Mesh(geo, m); mesh.receiveShadow = true; groups[side].add(mesh);
    }
  }

  // ---- timber framing on each wall: posts, a rail on the wainscot, a top plate, braces ----
  const wood = (base) => (p) => vary(base, 1, nz.n3(p.x * 0.5 + p.z * 0.5, p.y * 12, p.z * 12 + p.x * 12) * 0.08 + nz.n3(p.x * 3, p.y * 3, p.z * 3) * 0.05);
  const timber = C(K.palette.woodDark || '#3e2a1c'), timberL = C(K.palette.wood || '#6b4a30');
  const frame = { back: [], left: [], right: [] };
  const beamBox = (w, h, d, at) => { const b = new THREE.BoxGeometry(w, h, d); return place(b, at); };
  for (const side of ['back', 'left', 'right']) {
    const len = side === 'back' ? D.rx * 2 : D.back + D.front, step = S.postStep || 3.2;
    const parts = [];
    for (let s = -len / 2; s <= len / 2 + 0.01; s += step) {
      parts.push(beamBox(0.3, H, 0.22, { x: s, y: H / 2, z: 0.11 }));
      if (S.braces !== false) for (const sx of [-1, 1]) if (Math.abs(s + sx * 0.6) < len / 2) parts.push(beamBox(0.14, 1.1, 0.12, { x: s + sx * 0.42, y: H - 1.2, z: 0.09, rz: sx * 0.75 }));
    }
    parts.push(beamBox(len, 0.12, 0.12, { y: wain, z: 0.07 }));
    parts.push(beamBox(len, 0.32, 0.26, { y: H - 0.16, z: 0.13 }));
    parts.push(beamBox(len, 0.16, 0.1, { y: 0.08, z: 0.05 }));
    const geo = merge(parts.map((p) => part(p, { flat: true, color: wood(timber) })));
    const put = walls.find((w) => w[0] === side)[2];
    put(geo); if (side === 'back') geo.translate(0, 0, 0);
    const mesh = new THREE.Mesh(geo, vmat); mesh.castShadow = false; mesh.receiveShadow = true; groups[side].add(mesh);
    frame[side] = mesh;
  }

  // ---- gallery along the back wall (walkway, railing, braces) ----
  if (D.gallery) {
    const parts = [], gy = D.galleryY, dep = 1.7, z0 = -D.back;
    parts.push(part(beamBox(D.rx * 2, 0.22, dep, { y: gy, z: z0 + dep / 2 }), { flat: true, color: wood(timberL) }));
    parts.push(part(beamBox(D.rx * 2, 0.3, 0.2, { y: gy - 0.2, z: z0 + dep - 0.1 }), { flat: true, color: wood(timber) }));
    parts.push(part(beamBox(D.rx * 2, 0.1, 0.12, { y: gy + 1.0, z: z0 + dep - 0.06 }), { flat: true, color: wood(timber) }));
    for (let x = -D.rx + 0.2; x < D.rx; x += 0.32) parts.push(part(beamBox(0.06, 0.88, 0.06, { x, y: gy + 0.55, z: z0 + dep - 0.06 }), { flat: true, color: wood(timberL) }));
    for (let x = -D.rx + 1.6; x < D.rx - 1; x += 3.2) parts.push(part(beamBox(0.14, 1.5, 0.14, { x, y: gy - 0.75, z: z0 + 0.6, rx: -0.7 }), { flat: true, color: wood(timber) }));
    // the underside, so it reads from below
    const under = new THREE.PlaneGeometry(D.rx * 2, dep); under.rotateX(Math.PI / 2); under.translate(0, gy - 0.115, z0 + dep / 2);
    parts.push(part(under, { color: wood(vary(timber, 1, -0.05).clone()) }));
    const mesh = new THREE.Mesh(merge(parts), vmat); mesh.castShadow = true; mesh.receiveShadow = true; groups.back.add(mesh);
  }

  // ---- ceiling beams and ceiling (planks, facing down: from above the camera sees straight through) ----
  {
    const parts = [];
    for (let z = -D.back + 1.2; z < D.front; z += 2.6) parts.push(part(beamBox(D.rx * 2, 0.34, 0.3, { y: D.beamY, z }), { flat: true, color: wood(timber) }));
    for (let x = -D.rx + 2; x < D.rx; x += 4) parts.push(part(beamBox(0.24, 0.24, D.back + D.front, { x, y: D.beamY + 0.29, z: (D.front - D.back) / 2 }), { flat: true, color: wood(timber) }));
    const mesh = new THREE.Mesh(merge(parts), vmat); mesh.receiveShadow = true; groups.beams.add(mesh);
    const ceil = new THREE.PlaneGeometry(D.rx * 2, D.back + D.front, 4, 4); ceil.rotateX(Math.PI / 2); ceil.translate(0, H, (D.front - D.back) / 2);
    const cu = new Float32Array(ceil.attributes.position.count * 2), cc = new Float32Array(ceil.attributes.position.count * 3).fill(0.55);
    for (let i = 0; i < ceil.attributes.position.count; i++) { cu[i * 2] = ceil.attributes.position.getX(i) / 2; cu[i * 2 + 1] = ceil.attributes.position.getZ(i) / 2; }
    ceil.setAttribute('uv', new THREE.BufferAttribute(cu, 2)); ceil.setAttribute('color', new THREE.BufferAttribute(cc, 3));
    groups.beams.add(new THREE.Mesh(ceil, wainM));
  }

  // ---- iron candle wheels over the floor ----
  const halos = [], lamps = [];
  {
    const ctx = { r: mulberry32(hash32('chandelier')), nz: makeNoise('chandelier'), pal, v: 0 };
    const geo = chandelier(ctx);
    const spots = phone ? [[-3, -0.6], [3.2, 0.2]] : [[-3.4, -0.8], [3.4, 0.1], [0, -4.6]];
    const mesh = new THREE.InstancedMesh(geo, vmat, spots.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
    spots.forEach(([x, z], i) => {
      x += (r() - 0.5) * 0.8; z += (r() - 0.5) * 0.6; const y = D.beamY - 1.15 - r() * 0.35, ry = r() * 6.28;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry); mesh.setMatrixAt(i, m4.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1)));
      for (const [hx, hy, hz, s, f] of CHANDELIER_HALO(0.75)) halos.push({ x: x + hx * Math.cos(ry) + hz * Math.sin(ry), y: y + hy, z: z - hx * Math.sin(ry) + hz * Math.cos(ry), size: s, color: '#ffcf7a', flicker: f });
      lamps.push({ x, y: y + 0.25, z });
    });
    mesh.castShadow = false; mesh.name = 'chandeliers'; groups.beams.add(mesh);
    // the wheels hang from the beams, so they hide with them when the camera is above the beams
  }

  // which wall a piece stands against (for hiding it when the camera is behind that wall)
  const wallOf = (x, z) => (x < -D.rx + 2.2 ? 'left' : x > D.rx - 2.2 ? 'right' : z < -D.back + 2.4 ? 'back' : null);
  function update(cam) {
    const p = cam.position;
    groups.left.visible = p.x > -D.rx + 0.2; groups.right.visible = p.x < D.rx - 0.2; groups.back.visible = p.z > -D.back + 0.2;
    groups.beams.visible = p.y < D.beamY - 0.4;
    return { left: !groups.left.visible, right: !groups.right.visible, back: !groups.back.visible };
  }
  return { group: g, update, wallOf, halos, lamps, dims: D };
}
