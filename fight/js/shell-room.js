// The room shell for indoor kits (tavern / inn): plank or flagstone floor, three walls (the fourth side stays open
// for the camera, like a stage), timber framing, ceiling beams, an optional gallery along the back wall, and iron
// candle wheels hung over the fight floor. Walls are single-sided and facing in, and each wall's framing hides when the
// camera is outside that wall, so a free or side camera always sees in.
import * as THREE from 'three';
import { place, smooth, C } from './geo.js';
import { mulberry32, makeNoise, stream, hash32 } from './rng.js';
import { FLOOR } from './generate.js';
import { layerTexture } from './fx.js';
import { SURF } from './surface.js';
import { S as solid, beam, finish, woodC } from './solid.js';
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
  const vraw = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, envMapIntensity: L.env });
  vraw.userData.surf = true;        // the timbers wear the surface sheet, like the pieces
  const vmat = patchMaterial(vraw, U, { sway: false });

  // ---- floor ----
  {
    const W = D.rx * 2 + 2, Dd = D.back + D.front + 2;
    const geo = new THREE.PlaneGeometry(W, Dd, 40, 30); geo.rotateX(-Math.PI / 2); geo.translate(0, 0, (D.front - D.back) / 2);
    const P = geo.attributes.position, n = P.count, col = new Float32Array(n * 3), uv = new Float32Array(n * 2), c = new THREE.Color(), flags = S.floor === 'flags';
    for (let i = 0; i < n; i++) {
      const x = P.getX(i), z = P.getZ(i);
      if (flags) { uv[i * 2] = x / 4.8; uv[i * 2 + 1] = z / 4.8; } else { uv[i * 2] = z / 2.2; uv[i * 2 + 1] = x / 4.4; }       // boards run across the room, a hand wide
      const wall = Math.min(D.rx - Math.abs(x), z + D.back);
      const k = (0.62 + 0.38 * smooth(0, 2.2, wall)) * (1 + nz.fbm2(x * 0.3, z * 0.3) * 0.12) * (1 + 0.1 * (1 - smooth(0, 4.5, Math.hypot(x / 1.3, z))));
      c.setRGB(k, k * 0.97, k * 0.92); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const tex = flags ? layerTexture('ashlar', K.palette.flags || '#8a8070', 0.44) : layerTexture('planks', K.palette.floor || '#6e4a2e', 0.36);      // levels keep the room as dim as it always was
    const m = new THREE.Mesh(geo, mat(tex, 0.8)); m.receiveShadow = true; m.name = 'floor'; g.add(m);
  }

  // ---- walls: plaster (or stone) above a planked wainscot, single-sided facing in ----
  const wallTex = S.wall === 'stone' ? layerTexture('rubble', K.palette.wallStone || '#857b6c', 0.6) : layerTexture('plaster', K.palette.plaster || '#cbb28a', 0.52);
  const wainTex = layerTexture('planks', K.palette.wain || '#5a3c26', 0.5);
  const wallM = mat(wallTex, 0.95), wainM = mat(wainTex, 0.85);
  const H = D.height, wain = S.wainscot ?? 1.15;
  const walls = [
    ['back', D.rx * 2, (geo) => place(geo, { z: -D.back })],
    ['left', D.back + D.front, (geo) => place(geo, { ry: Math.PI / 2, x: -D.rx, z: (D.front - D.back) / 2 })],
    ['right', D.back + D.front, (geo) => place(geo, { ry: -Math.PI / 2, x: D.rx, z: (D.front - D.back) / 2 })],
  ];
  for (const [side, len, put] of walls) {
    for (const [y0, y1, m, tu, tv] of [[0, wain, wainM, 1.76, 3.2], [wain, H, wallM, S.wall === 'stone' ? 2.4 : 4, S.wall === 'stone' ? 2.4 : 4]]) {
      const geo = new THREE.PlaneGeometry(len, y1 - y0, Math.ceil(len / 1.5), 6); geo.translate(0, (y0 + y1) / 2, 0);
      const P = geo.attributes.position, n = P.count, col = new Float32Array(n * 3), uv = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) {
        const x = P.getX(i), y = P.getY(i);
        uv[i * 2] = x / tu; uv[i * 2 + 1] = y / tv;
        const k = (0.6 + 0.4 * smooth(0, 1.2, y)) * (1 - 0.35 * smooth(H - 2.2, H, y)) * (0.92 + 0.08 * nz.n2(x * 0.4, y * 0.4 + 7)) * (0.75 + 0.25 * smooth(0, 2.5, len / 2 - Math.abs(x)));
        col[i * 3] = k; col[i * 3 + 1] = k * 0.98; col[i * 3 + 2] = k * 0.94;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      put(geo);
      const mesh = new THREE.Mesh(geo, m); mesh.receiveShadow = true; groups[side].add(mesh);
    }
  }

  // ---- timber framing on each wall: posts on plinths, a rail on the wainscot, a top plate, braces ----
  const timber = C(K.palette.woodDark || '#3e2a1c'), timberL = C(K.palette.wood || '#6b4a30');
  const wctx = { nz }, tim = (w, h, d, at, base = timber, o = {}) => solid(beam(w, h, d, at, SURF.timber, o), { surf: SURF.timber, color: woodC(wctx, base) });
  const boards = (w, h, d, at, base, tile, along) => solid(beam(w, h, d, at, SURF.planks, { tile, along }), { surf: SURF.planks, color: woodC(wctx, base) });
  const frame = { back: [], left: [], right: [] };
  for (const side of ['back', 'left', 'right']) {
    const len = side === 'back' ? D.rx * 2 : D.back + D.front, step = S.postStep || 3.2;
    const parts = [];
    for (let s = -len / 2; s <= len / 2 + 0.01; s += step) {
      parts.push(tim(0.3, H, 0.22, { x: s, y: H / 2, z: 0.11 }), tim(0.4, 0.34, 0.28, { x: s, y: 0.17, z: 0.14 }));
      if (S.braces !== false) for (const sx of [-1, 1]) if (Math.abs(s + sx * 0.6) < len / 2) parts.push(tim(0.15, 1.15, 0.12, { x: s + sx * 0.44, y: H - 1.2, z: 0.09, rz: sx * 0.75 }));
    }
    parts.push(tim(len, 0.1, 0.16, { y: wain + 0.02, z: 0.08 }, timberL), tim(len, 0.07, 0.1, { y: wain - 0.07, z: 0.05 }));
    parts.push(tim(len, 0.32, 0.26, { y: H - 0.16, z: 0.13 }));
    parts.push(tim(len, 0.18, 0.1, { y: 0.09, z: 0.05 }));
    const geo = finish(parts);
    const put = walls.find((w) => w[0] === side)[2];
    put(geo);
    const mesh = new THREE.Mesh(geo, vmat); mesh.castShadow = false; mesh.receiveShadow = true; groups[side].add(mesh);
    frame[side] = mesh;
  }

  // ---- gallery along the back wall: a boarded walkway on joists, newel posts, balusters, a handrail, braces ----
  if (D.gallery) {
    const parts = [], gy = D.galleryY, dep = 1.7, z0 = -D.back, W = D.rx * 2;
    parts.push(boards(W, 0.08, dep, { y: gy + 0.07, z: z0 + dep / 2 }, timberL, [1.7, 3.4], 0));
    for (let x = -D.rx + 0.4; x < D.rx; x += 0.8) parts.push(tim(0.12, 0.16, dep - 0.1, { x, y: gy - 0.05, z: z0 + dep / 2 - 0.05 }));
    parts.push(tim(W, 0.32, 0.2, { y: gy - 0.08, z: z0 + dep - 0.1 }));
    parts.push(tim(W, 0.09, 0.14, { y: gy + 1.06, z: z0 + dep - 0.07 }));
    parts.push(tim(W, 0.06, 0.08, { y: gy + 0.2, z: z0 + dep - 0.07 }));
    for (let x = -D.rx + 0.2; x < D.rx; x += 0.32) parts.push(tim(0.05, 0.8, 0.05, { x, y: gy + 0.62, z: z0 + dep - 0.07 }, timberL));
    for (let x = -D.rx + 1.6; x < D.rx - 1; x += 3.2) {
      parts.push(tim(0.16, 1.26, 0.16, { x, y: gy + 0.6, z: z0 + dep - 0.07 }), tim(0.22, 0.07, 0.22, { x, y: gy + 1.26, z: z0 + dep - 0.07 }));
      parts.push(tim(0.14, 1.5, 0.14, { x, y: gy - 0.75, z: z0 + 0.6, rx: -0.7 }));
    }
    const mesh = new THREE.Mesh(finish(parts), vmat); mesh.castShadow = true; mesh.receiveShadow = true; groups.back.add(mesh);
  }

  // ---- ceiling beams and ceiling (planks, facing down: from above the camera sees straight through) ----
  {
    const parts = [];
    for (let z = -D.back + 1.2; z < D.front; z += 2.6) parts.push(tim(D.rx * 2, 0.34, 0.3, { y: D.beamY, z }));
    for (let x = -D.rx + 2; x < D.rx; x += 4) parts.push(tim(0.24, 0.24, D.back + D.front, { x, y: D.beamY + 0.29, z: (D.front - D.back) / 2 }));
    const mesh = new THREE.Mesh(finish(parts), vmat); mesh.receiveShadow = true; groups.beams.add(mesh);
    const ceil = new THREE.PlaneGeometry(D.rx * 2, D.back + D.front, 4, 4); ceil.rotateX(Math.PI / 2); ceil.translate(0, H, (D.front - D.back) / 2);
    const cu = new Float32Array(ceil.attributes.position.count * 2), cc = new Float32Array(ceil.attributes.position.count * 3).fill(0.55);
    for (let i = 0; i < ceil.attributes.position.count; i++) { cu[i * 2] = ceil.attributes.position.getX(i) / 1.76; cu[i * 2 + 1] = ceil.attributes.position.getZ(i) / 3.2; }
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
