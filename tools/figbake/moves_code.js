/*MOVES CODE*/
// ===== combat moves for the maker body (Jack 2026-12-02): every weapon type's attacks, shots, throws, magic, and the
// reactions (hit, block, dodge, knocked down) plus a walk. Mirrors the toy figures in the live app (js/armory.js, js/figkit.js):
// same weapon list, same move names, same beats (a close attack lands 720 ms in, a shot or throw is loosed at 1050 ms).
// How it works:
//  - a move is a function (ms, sh, W) -> { rot, hips, feet, yaw, hands, ... } like a stance, in base-body metres;
//  - torso, head and fingers are rotations (rotBuilder), the legs are solved to planted feet (solveLeg) BEFORE the height pass;
//  - the arms are solved AFTER the height pass, in the final skeleton, so hands meet the weapon exactly on every
//    height, race and build: a hand is given a grip point `p`, the way the weapon points `tip`, and where the elbow goes `pole`;
//  - the weapon is a small model placed on the solved hand (grip at its origin, +Y to the tip, +Z the leading edge).
// Source: 3d-pieces/moves/moves_code.js, put into the maker page by 3d-pieces/moves/add_moves.py.
const MV = { weapon: 'sword', name: null, t0: 0, loop: true, slow: false, objs: {}, fx: {}, diag: {} };
const m01 = (x) => Math.min(1, Math.max(0, x));
const mseg = (t, a, b) => m01((t - a) / (b - a));
const eOut = (u) => 1 - Math.pow(1 - u, 3), eIn = (u) => u * u * u;
const eIO = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
const eBack = (u) => { const c = 1.4; return 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2); };
const mixv = (a, b, u) => (a == null || b == null ? (u < 0.5 ? a : b) : typeof a === 'number' ? a + (b - a) * u : a.map((v, i) => v + (b[i] - v) * u));
// a hand key: grip point, weapon direction (null = an open, free hand), elbow direction, how far the handle lies across the palm
const HK = (p, tip = null, pole = null, cant = null) => ({ p, tip, pole, cant });
const hmix = (a, b, u) => ({ p: mixv(a.p, b.p, u), tip: mixv(a.tip, b.tip, u), pole: mixv(a.pole, b.pole, u), cant: mixv(a.cant, b.cant, u) });
// seq(start, [next, u], ...): each step blends the running value toward `next` by u (numbers, arrays or hand keys)
const seq = (v, ...steps) => { for (const [n, u] of steps) v = (v && v.p ? hmix(v, n, u) : mixv(v, n, u)); return v; };
const mirH = (h) => ({ p: [-h.p[0], h.p[1], h.p[2]], tip: h.tip && [-h.tip[0], h.tip[1], h.tip[2]], pole: h.pole && [-h.pole[0], h.pole[1], h.pole[2]], cant: h.cant });

// ---------- weapon models (metres; grip at the origin, +Y to the tip, +Z the leading edge)
const WM = {
  steel: new THREE.MeshStandardMaterial({ color: 0xc9d0d8, metalness: 0.35, roughness: 0.38, flatShading: true }),
  iron: new THREE.MeshStandardMaterial({ color: 0x7d838c, metalness: 0.3, roughness: 0.5, flatShading: true }),
  brass: new THREE.MeshStandardMaterial({ color: 0xc9983f, metalness: 0.35, roughness: 0.45, flatShading: true }),
  wood: new THREE.MeshStandardMaterial({ color: 0x7a5231, roughness: 0.8, flatShading: true }),
  pale: new THREE.MeshStandardMaterial({ color: 0xb08a55, roughness: 0.8, flatShading: true }),
  wrap: new THREE.MeshStandardMaterial({ color: 0x4a3324, roughness: 0.9, flatShading: true }),
  leather: new THREE.MeshStandardMaterial({ color: 0x8a5a34, roughness: 0.85, flatShading: true }),
  cord: new THREE.MeshStandardMaterial({ color: 0xe9dfc8, roughness: 0.9 }),
  stone: new THREE.MeshStandardMaterial({ color: 0x8f8a80, roughness: 0.9, flatShading: true }),
  gem: new THREE.MeshStandardMaterial({ color: 0x8fd0ff, emissive: 0x3a8cff, emissiveIntensity: 1.4, roughness: 0.3, flatShading: true }),
  glow: new THREE.MeshBasicMaterial({ color: 0x7fc4ff, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending }),
};
const wAdd = (g, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
const wCyl = (g, r1, r2, y0, y1, mat, n = 8) => wAdd(g, new THREE.CylinderGeometry(r1, r2, y1 - y0, n), mat, 0, (y0 + y1) / 2, 0);
const wBox = (g, w, h, d, mat, x = 0, y = 0, z = 0) => wAdd(g, new THREE.BoxGeometry(w, h, d), mat, x, y, z);
const wBall = (g, r, mat, x = 0, y = 0, z = 0) => wAdd(g, new THREE.IcosahedronGeometry(r, 1), mat, x, y, z);
// a blade with a diamond section: wide along Z (the edge), thin along X
function wBlade(g, y0, len, wid, tip = 0.1, mat = WM.steel) {
  const b = wAdd(g, new THREE.CylinderGeometry(wid * 0.42, wid * 0.5, len, 4), mat, 0, y0 + len / 2, 0);
  b.scale.set(0.2, 1, 1); b.rotation.y = 0;
  const t = wAdd(g, new THREE.ConeGeometry(wid * 0.42, tip, 4), mat, 0, y0 + len + tip / 2, 0);
  t.scale.set(0.2, 1, 1);
  return b;
}
// a flat plate cut from an outline in the Z (forward) / Y (along the weapon) plane, thick along X
function wPlate(g, pts, thick, mat, y = 0, z = 0) {
  const s = new THREE.Shape();
  pts.forEach(([u, v], i) => (i ? s.lineTo(u, v) : s.moveTo(u, v)));
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false });
  geo.translate(0, 0, -thick / 2); geo.rotateY(-Math.PI / 2);
  return wAdd(g, geo, mat, 0, y, z);
}
function wSword(len, wid, guard, hilt, tip) {
  const g = new THREE.Group();
  wCyl(g, 0.014, 0.016, -hilt + 0.06, 0.06, WM.wrap);
  wBall(g, 0.024, WM.brass, 0, -hilt + 0.045, 0);
  wBox(g, 0.03, 0.022, guard, WM.brass, 0, 0.07, 0);
  wBlade(g, 0.08, len, wid, tip);
  return g;
}
const AXE = (k) => [[0, -0.03 * k], [0.05 * k, -0.045 * k], [0.12 * k, -0.11 * k], [0.145 * k, -0.04 * k], [0.15 * k, 0.03 * k], [0.12 * k, 0.1 * k], [0.05 * k, 0.045 * k], [0, 0.03 * k]];
function wAxe(y0, y1, k, both) {
  const g = new THREE.Group();
  wCyl(g, 0.015, 0.017, y0, y1, WM.wood);
  wCyl(g, 0.018, 0.018, -0.07, 0.07, WM.wrap);
  const hy = y1 - 0.07 * k;
  wPlate(g, AXE(k), 0.016, WM.steel, hy, 0.012);
  if (both) wPlate(g, AXE(k).map(([u, v]) => [-u, v]).reverse(), 0.016, WM.steel, hy, -0.012);
  else wBox(g, 0.03, 0.06 * k, 0.03, WM.iron, 0, hy, -0.02);
  wCyl(g, 0.024, 0.024, hy - 0.04 * k, hy + 0.04 * k, WM.iron);
  if (both) wAdd(g, new THREE.ConeGeometry(0.018, 0.08, 4), WM.steel, 0, y1 + 0.04, 0);
  return g;
}
function wPole(y0, y1, r = 0.015, mat = WM.wood) { const g = new THREE.Group(); wCyl(g, r, r, y0, y1, mat); return g; }
function wBow(h, c) {
  const g = new THREE.Group();
  const pts = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1].map((u) => new THREE.Vector3(0, u * h, -c * u * u));
  const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.013, 6), WM.pale);
  tube.castShadow = true; g.add(tube);
  wCyl(g, 0.018, 0.018, -0.07, 0.07, WM.wrap);
  const half = () => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 1, 4), WM.cord); g.add(m); return m; };
  const st = [half(), half()];
  const arrow = new THREE.Group();
  const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.7, 5), WM.pale); sh.rotation.x = Math.PI / 2; sh.position.z = 0.35; arrow.add(sh);
  const hd = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.05, 4), WM.steel); hd.rotation.x = Math.PI / 2; hd.position.z = 0.72; arrow.add(hd);
  const fl = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.002, 0.08), WM.cord); fl.position.z = 0.05; arrow.add(fl);
  g.add(arrow);
  const D = 0.64 - c, up = new THREE.Vector3(0, 1, 0);
  g.userData.nock = (draw) => -(c + draw * D);
  g.userData.set = (draw, shown) => {
    const n = new THREE.Vector3(0, 0, -(c + draw * D));
    st.forEach((m, i) => { const a = new THREE.Vector3(0, (i ? 1 : -1) * h, -c), d = n.clone().sub(a);
      m.position.copy(a).addScaledVector(d, 0.5); m.scale.set(1, d.length(), 1); m.quaternion.setFromUnitVectors(up, d.normalize()); });
    arrow.position.copy(n); arrow.visible = shown;
  };
  g.userData.set(0, false);
  return g;
}
// what each weapon is: cat melee | shot | thrown | magic; moves in turn; off = where the second hand holds it (metres along the
// weapon from the main grip); hand 'l' = held in the left hand; both = worn on both fists
const WEAPONS = {
  sword: { n: 'Sword', cat: 'melee', moves: ['chop', 'cut', 'poke'], make: () => wSword(0.78, 0.055, 0.2, 0.17, 0.1) },
  shortsword: { n: 'Shortsword', cat: 'melee', moves: ['chop', 'cut', 'poke'], make: () => wSword(0.52, 0.06, 0.16, 0.16, 0.09) },
  dagger: { n: 'Dagger', cat: 'melee', moves: ['poke', 'cut', 'poke'], make: () => wSword(0.24, 0.042, 0.1, 0.15, 0.07) },
  hatchet: { n: 'Hatchet', cat: 'melee', moves: ['chop', 'cut'], make: () => wAxe(-0.1, 0.36, 0.72) },
  battleaxe: { n: 'Battleaxe', cat: 'melee', moves: ['chop', 'cut', 'bash'], make: () => wAxe(-0.12, 0.62, 1) },
  club: { n: 'Club', cat: 'melee', moves: ['bash', 'cut'], make: () => { const g = new THREE.Group();
    wCyl(g, 0.045, 0.017, -0.1, 0.5, WM.wood, 9); wBall(g, 0.046, WM.wood, 0, 0.5, 0); wCyl(g, 0.02, 0.02, -0.08, 0.06, WM.wrap);
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 2 + (i > 3 ? Math.PI / 4 : 0), y = i > 3 ? 0.47 : 0.37, r = i > 3 ? 0.045 : 0.037;
      const sp = wAdd(g, new THREE.ConeGeometry(0.012, 0.04, 4), WM.iron, Math.sin(a) * r, y, Math.cos(a) * r); sp.rotation.order = 'YXZ'; sp.rotation.set(Math.PI / 2, a, 0); }
    return g; } },
  mace: { n: 'Mace', cat: 'melee', moves: ['bash', 'cut'], make: () => { const g = new THREE.Group();
    wCyl(g, 0.014, 0.016, -0.1, 0.42, WM.wood); wCyl(g, 0.018, 0.018, -0.08, 0.06, WM.wrap); wBall(g, 0.022, WM.brass, 0, -0.11, 0);
    wAdd(g, new THREE.IcosahedronGeometry(0.055, 0), WM.iron, 0, 0.46, 0);
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; const f = wAdd(g, new THREE.ConeGeometry(0.018, 0.05, 4), WM.iron, Math.sin(a) * 0.06, 0.46, Math.cos(a) * 0.06); f.rotation.order = 'YXZ'; f.rotation.set(Math.PI / 2, a, 0); }
    wAdd(g, new THREE.ConeGeometry(0.016, 0.05, 4), WM.iron, 0, 0.53, 0);
    return g; } },
  spear: { n: 'Spear', cat: 'melee', off: 0.5, moves: ['thrust', 'thrust', 'sweep'], make: () => { const g = wPole(-0.75, 1.0);
    wCyl(g, 0.019, 0.019, 0.98, 1.03, WM.brass); const b = wBlade(g, 1.03, 0.16, 0.08, 0.12); b.scale.x = 0.3; wCyl(g, 0.018, 0.018, -0.07, 0.07, WM.wrap); return g; } },
  staff: { n: 'Fighting staff', cat: 'melee', off: 0.5, moves: ['sweep', 'thrust', 'slam'], make: () => { const g = wPole(-0.6, 1.1, 0.017, WM.pale);
    [-0.57, 1.07].forEach((y) => wCyl(g, 0.021, 0.021, y - 0.04, y + 0.04, WM.wrap)); [-0.05, 0.55].forEach((y) => wCyl(g, 0.02, 0.02, y - 0.04, y + 0.04, WM.wrap)); return g; } },
  greatsword: { n: 'Greatsword', cat: 'melee', off: -0.17, moves: ['slam', 'sweep'], make: () => wSword(1.12, 0.08, 0.3, 0.34, 0.14) },
  waraxe: { n: 'Waraxe', cat: 'melee', off: -0.3, moves: ['slam', 'sweep'], make: () => { const g = wAxe(-0.42, 0.78, 1.25, true); wCyl(g, 0.018, 0.018, -0.38, -0.22, WM.wrap); return g; } },
  warhammer: { n: 'Warhammer', cat: 'melee', off: -0.3, moves: ['slam', 'sweep'], make: () => { const g = new THREE.Group();
    wCyl(g, 0.016, 0.018, -0.42, 0.74, WM.wood); wCyl(g, 0.02, 0.02, -0.07, 0.07, WM.wrap); wCyl(g, 0.02, 0.02, -0.38, -0.22, WM.wrap); wBall(g, 0.026, WM.brass, 0, -0.43, 0);
    wBox(g, 0.1, 0.1, 0.2, WM.iron, 0, 0.72, 0); [-0.085, 0.085].forEach((z) => wBox(g, 0.115, 0.115, 0.03, WM.steel, 0, 0.72, z));
    return g; } },
  glaive: { n: 'Glaive', cat: 'melee', off: 0.5, moves: ['sweep', 'thrust', 'slam'], make: () => { const g = wPole(-0.7, 1.0);
    wCyl(g, 0.02, 0.02, 0.96, 1.02, WM.brass); wCyl(g, 0.018, 0.018, -0.07, 0.07, WM.wrap);
    wPlate(g, [[-0.02, 0], [0.025, 0], [0.065, 0.1], [0.07, 0.24], [0.04, 0.36], [-0.015, 0.44], [-0.025, 0.2]], 0.014, WM.steel, 1.0, 0);
    return g; } },
  knuckles: { n: 'Knuckles', cat: 'melee', both: 1, moves: ['jabs', 'hook'], make: () => { const g = new THREE.Group();
    wBox(g, 0.03, 0.09, 0.02, WM.brass, 0, 0.005, 0.062);
    for (let i = 0; i < 4; i++) wBall(g, 0.011, WM.brass, 0, -0.03 + i * 0.023, 0.075);
    return g; } },
  shortbow: { n: 'Shortbow', cat: 'shot', hand: 'l', moves: ['bow'], make: () => wBow(0.46, 0.13) },
  longbow: { n: 'Longbow', cat: 'shot', hand: 'l', moves: ['bow'], make: () => wBow(0.72, 0.16) },
  // a crossbow is held by a short grip under the stock: its +Y is up and it shoots along +Z
  crossbow: { n: 'Crossbow', cat: 'shot', moves: ['xbow'], make: () => { const g = new THREE.Group();
    wBox(g, 0.035, 0.045, 0.62, WM.wood, 0, 0.075, 0.08); wBox(g, 0.03, 0.1, 0.035, WM.wood, 0, 0.0, 0);
    wBox(g, 0.04, 0.03, 0.05, WM.iron, 0, 0.085, 0.37);
    const pr = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([-1, -0.5, 0, 0.5, 1].map((u) => new THREE.Vector3(u * 0.3, 0.09, 0.36 - 0.09 * u * u))), 12, 0.011, 6), WM.iron);
    pr.castShadow = true; g.add(pr);
    const str = wBox(g, 0.6, 0.004, 0.004, WM.cord, 0, 0.09, 0.27);
    const q = new THREE.Group(); const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.3, 5), WM.pale); sh.rotation.x = Math.PI / 2; sh.position.z = 0.15; q.add(sh);
    const hd = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.045, 4), WM.steel); hd.rotation.x = Math.PI / 2; hd.position.z = 0.32; q.add(hd);
    q.position.set(0, 0.105, 0.1); g.add(q);
    g.userData.set = (cocked) => { q.visible = cocked; str.position.z = cocked ? 0.12 : 0.27; str.scale.x = cocked ? 0.75 : 1; };
    return g; } },
  sling: { n: 'Sling', cat: 'shot', moves: ['sling'], make: () => { const g = new THREE.Group();
    [-0.008, 0.008].forEach((x) => wAdd(g, new THREE.CylinderGeometry(0.003, 0.003, 0.5, 4), WM.cord, x, 0.25, 0));
    const p = wBall(g, 0.035, WM.leather, 0, 0.51, 0); p.scale.set(1, 0.6, 0.8);
    const st = wBall(g, 0.022, WM.stone, 0, 0.52, 0);
    g.userData.set = (loaded) => { st.visible = loaded; };
    return g; } },
  tknife: { n: 'Throwing knives', cat: 'thrown', moves: ['throw'], make: () => { const g = new THREE.Group();
    wCyl(g, 0.011, 0.011, -0.05, 0.04, WM.wrap); wBlade(g, 0.04, 0.13, 0.035, 0.06); return g; } },
  tstar: { n: 'Throwing stars', cat: 'thrown', moves: ['flick'], make: () => { const g = new THREE.Group(), pts = [];
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? 0.025 : 0.07; pts.push([Math.sin(a) * r, Math.cos(a) * r]); }
    wPlate(g, pts, 0.008, WM.steel, 0.05, 0); return g; } },
  taxe: { n: 'Throwing axes', cat: 'thrown', moves: ['throw'], make: () => wAxe(-0.09, 0.3, 0.62) },
  javelin: { n: 'Javelins', cat: 'thrown', moves: ['hurl'], make: () => { const g = wPole(-0.75, 0.75, 0.011, WM.pale);
    const b = wBlade(g, 0.75, 0.1, 0.045, 0.1); b.scale.x = 0.35; wCyl(g, 0.014, 0.014, -0.07, 0.07, WM.wrap); return g; } },
  twodaggers: { n: 'Two daggers', cat: 'melee', dual: 'dagger', moves: ['twin', 'flurry', 'scissor'], make: () => wSword(0.24, 0.042, 0.1, 0.15, 0.07) },
  twoswords: { n: 'Two shortswords', cat: 'melee', dual: 'shortsword', moves: ['twin', 'flurry', 'scissor'], make: () => wSword(0.52, 0.06, 0.16, 0.16, 0.09) },
  magicstaff: { n: 'Magic staff', cat: 'magic', moves: ['magic'], make: () => { const g = wPole(-0.55, 0.95, 0.016, WM.wood);
    wCyl(g, 0.02, 0.02, -0.07, 0.07, WM.wrap); wCyl(g, 0.022, 0.03, 0.93, 0.99, WM.brass);
    const gem = wAdd(g, new THREE.OctahedronGeometry(0.055, 0), WM.gem, 0, 1.06, 0);
    const glow = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), WM.glow); glow.position.y = 1.06; g.add(glow);
    g.userData.set = (k) => { glow.scale.setScalar(0.05 + 0.09 * k); glow.visible = k > 0.01; gem.rotation.y = k * 6; };
    return g; } },
};
const MOVE_LABELS = { chop: 'Overhead chop', cut: 'Side cut', poke: 'Thrust', bash: 'Heavy bash', slam: 'Overhead slam', sweep: 'Wide sweep',
  thrust: 'Long thrust', jabs: 'Jab and cross', hook: 'Hook and uppercut', bow: 'Draw and loose', xbow: 'Aim and shoot', sling: 'Whirl and loose',
  throw: 'Overhand throw', flick: 'Flick', hurl: 'Javelin throw', twin: 'Twin cut', flurry: 'Flurry', scissor: 'Scissor cut', magic: 'Cast a spell',
  hit: 'Hit', block: 'Shield block', dodge: 'Dodge', down: 'Knocked down', walk: 'Walk', run: 'Run', guard: 'On guard' };
const MOVE_DUR = { melee: 1700, shot: 1900, thrown: 1900, magic: 1900, hit: 1300, block: 1300, dodge: 1300, down: 2600, walk: 900, run: 660, guard: 3200 };
const REACTIONS = ['hit', 'block', 'dodge', 'down', 'walk', 'run', 'guard'];
// moves that loop and keep the weapon in hand (run, on guard: for the fight scenes)
const CYCLES = ['walk', 'run', 'guard'], ARMED_CYCLES = ['run', 'guard'];
function wObj(key, make) {
  if (!MV.objs[key]) { const o = new THREE.Group(); o.add(make()); o.matrixAutoUpdate = false; o.visible = false; scene.add(o); MV.objs[key] = o; }
  return MV.objs[key];
}
const wShield = () => { const g = new THREE.Group();
  const d = wAdd(g, new THREE.CylinderGeometry(0.27, 0.27, 0.025, 20), WM.wood); d.rotation.x = Math.PI / 2;
  const r = wAdd(g, new THREE.TorusGeometry(0.27, 0.016, 6, 24), WM.iron);
  wBall(g, 0.06, WM.iron, 0, 0, 0.02).scale.z = 0.6;
  return g; };
const wArrow = () => { const g = new THREE.Group();
  const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.7, 5), WM.pale); sh.rotation.x = Math.PI / 2; g.add(sh);
  const hd = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.05, 4), WM.steel); hd.rotation.x = Math.PI / 2; hd.position.z = 0.37; g.add(hd);
  const fl = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.002, 0.08), WM.cord); fl.position.z = -0.3; g.add(fl); return g; };
const wStone = () => { const g = new THREE.Group(); wBall(g, 0.022, WM.stone); return g; };
const wOrb = () => { const g = new THREE.Group(); wBall(g, 0.05, WM.gem); const gl = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), WM.glow); g.add(gl); return g; };

// ---------- the moves. Axes for points and directions: x = the character's left, y = up, z = forward, in metres on the
// base body (shoulders at y 1.455, x +-0.21; a grip can reach about 0.58 from its shoulder).
const POLE_R = [-0.55, -0.8, -0.25], POLE_L = [0.55, -0.8, -0.25];
const FEET0 = { l: [0.05, 0.15, 6], r: [0.08, -0.16, 32] };
function mvBody() {
  const rb = rotBuilder(), add = rb.add;
  return { rot: rb.rot, add, fingers: rb.fingers,
    twist(d) { add('pelvis', [0, 0, 1, 0.3 * d]); add('spine_01', [0, 0, 1, 0.2 * d]); add('spine_02', [0, 0, 1, 0.25 * d]); add('spine_03', [0, 0, 1, 0.25 * d]); },
    bend(d) { add('spine_01', [1, 0, 0, 0.3 * d]); add('spine_02', [1, 0, 0, 0.35 * d]); add('spine_03', [1, 0, 0, 0.35 * d]); },
    tilt(d) { add('spine_01', [0, 1, 0, 0.3 * d]); add('spine_02', [0, 1, 0, 0.35 * d]); add('spine_03', [0, 1, 0, 0.35 * d]); },
    head(yaw = 0, pitch = 0, roll = 0) { add('neck_01', [0, 0, 1, 0.4 * yaw], [1, 0, 0, 0.4 * pitch], [0, 1, 0, 0.4 * roll]); add('Head', [0, 0, 1, 0.6 * yaw], [1, 0, 0, 0.6 * pitch], [0, 1, 0, 0.6 * roll]); },
    // a closed hand (round a grip or a fist) or a loose open one
    hand(side, closed) { rb.fingers(side, closed ? 80 : 22, closed ? 0 : 0.3);
      if (closed) { const r = (d) => (side === 'l' ? [0, 1, 0, d] : [0, -1, 0, d]); add(`thumb_01_${side}`, r(14)); add(`thumb_02_${side}`, r(30)); add(`thumb_03_${side}`, r(36)); } },
  };
}
// the common shape of a right-handed close attack: steps in on the left foot as the blow lands
function mvStep(o, s, reach = 1, wide = 0) {
  o.hips = [0.01 * s, -0.05 - 0.05 * s, 0.13 * s * reach];
  o.feet = { l: [0.05 + wide * s, 0.15 + 0.2 * s * reach, 6, 0.05 * Math.sin(Math.PI * m01(s))], r: [0.08 + wide * s, -0.16, 32, 0, 0.5 * s] };
  o.yaw = -8;
}
// ---------- key-pose moves (rework 2026-12-02). A move is a list of whole-body key poses on a timeline:
//   py / cy = how far the hips / the chest are turned (degrees, + = to the left), bend = forward lean, hips = [left, up, forward],
//   fl / fr = feet [out, forward, toe-out, lift, heel-up], R / L = hand keys written in room axes for THAT pose, head = [yaw, pitch, roll] offsets.
// Playing it: the hips run ahead of the chest and the chest ahead of the arms (lead, in ms), so a blow unwinds from the ground up.
// Hands are carried by the chest and travel on arcs round their shoulder; the head stays on the target.
const KT = [0, 170, 560, 720, 800, 1020, 1500], KE = ['io', 'io', 'io', 'in', 'out', 'io', 'io'];
const KTT = [0, 170, 820, 1050, 1150, 1400, 1850];
const K_C = new THREE.Vector3(0, 1.455, 0), K_SH = { r: new THREE.Vector3(-0.21, 0, 0), l: new THREE.Vector3(0.21, 0, 0) };
const kRad = THREE.MathUtils.degToRad;
const kQ = (cy, bend) => new THREE.Quaternion().setFromAxisAngle(Y_AXIS, kRad(cy)).multiply(new THREE.Quaternion().setFromAxisAngle(X_AXIS, kRad(bend)));
const kV = (a) => new THREE.Vector3(a[0], a[1], a[2]);
function kSlerp(a, b, u) {
  const d = Math.min(1, Math.max(-1, a.dot(b))), ang = Math.acos(d);
  if (ang < 1e-3 || ang > 3.1) return a.clone().lerp(b, u).normalize();
  const s = Math.sin(ang);
  return a.clone().multiplyScalar(Math.sin((1 - u) * ang) / s).addScaledVector(b, Math.sin(u * ang) / s);
}
function kSeg(def, ms) {
  const t = def.t; let i = 1; while (i < t.length - 1 && ms >= t[i]) i++;
  let u = m01((ms - t[i - 1]) / (t[i] - t[i - 1])); const e = (def.ease && def.ease[i]) || 'io';
  u = e === 'in' ? u * u : e === 'out' ? 1 - (1 - u) * (1 - u) : e === 'lin' ? u : u * u * (3 - 2 * u);
  return [i - 1, i, u];
}
// a key's hand in the chest's own frame at that key
function kLocal(h, key, W) {
  if (!h) return null;
  const qi = kQ(key.cy || 0, key.bend || 0).invert();
  if (h.p) return { p: kV(h.p).sub(K_C).applyQuaternion(qi), tip: h.tip && kV(h.tip).normalize().applyQuaternion(qi), pole: h.pole && kV(h.pole).normalize().applyQuaternion(qi), cant: h.cant, src: h };
  return { on: h.on === 'off' ? W.off : h.on, onW: h.onW, pole: h.pole && kV(h.pole).normalize().applyQuaternion(qi), src: h };
}
function kHand(A, B, u, sd, Rc) {
  if (!A || !B) return null;
  const arr = (v) => v && [v.x, v.y, v.z];
  const pole = A.pole && B.pole ? A.pole.clone().lerp(B.pole, u).normalize().applyQuaternion(Rc) : (u < 0.5 ? A.pole : B.pole) ? (u < 0.5 ? A.pole : B.pole).clone().applyQuaternion(Rc) : null;
  if (A.p && B.p) {
    const s = K_SH[sd], da = A.p.clone().sub(s), db = B.p.clone().sub(s), la = da.length(), lb = db.length();
    const p = kSlerp(da.normalize(), db.normalize(), u).multiplyScalar(la + (lb - la) * u).add(s).applyQuaternion(Rc).add(K_C);
    const tip = A.tip && B.tip ? kSlerp(A.tip, B.tip, u).applyQuaternion(Rc) : (u < 0.5 ? A.tip : B.tip) ? (u < 0.5 ? A.tip : B.tip).clone().applyQuaternion(Rc) : null;
    const src = u < 0.5 ? A.src : B.src;
    return Object.assign({}, src, { p: arr(p), tip: arr(tip), pole: arr(pole), cant: mixv(A.cant, B.cant, u) });
  }
  if (A.on != null && B.on != null) return Object.assign({}, B.src, { on: A.on + (B.on - A.on) * u, pole: arr(pole) });
  const X = u < 0.5 ? A : B;
  return kHand(X, X, 0, sd, Rc);
}
function kplay(ms, def, W) {
  const keys = []; def.keys.forEach((k, i) => keys.push(k || keys[i - 1]));
  const ld = Object.assign({ hips: 45, chest: 22, feet: 20 }, def.lead || {});
  const num = (lead, f, dflt = 0) => { const [a, b, u] = kSeg(def, ms + lead); return mixv(f(keys[a]) ?? dflt, f(keys[b]) ?? dflt, u); };
  const b = mvBody(), o = { rot: b.rot, yaw: 0 };
  const py = num(ld.hips, (k) => k.py), cy = num(ld.chest, (k) => k.cy), bend = num(ld.chest, (k) => k.bend), tilt = num(ld.chest, (k) => k.tilt);
  b.add('pelvis', [0, 0, 1, py]);
  const tw = cy - py; b.add('spine_01', [0, 0, 1, 0.3 * tw]); b.add('spine_02', [0, 0, 1, 0.35 * tw]); b.add('spine_03', [0, 0, 1, 0.35 * tw]);
  b.bend(bend); if (tilt) b.tilt(tilt);
  const hd = num(ld.chest, (k) => k.head, [0, 0, 0]);
  b.head(Math.max(-75, Math.min(75, -cy * 0.92)) + hd[0], -bend * 0.6 + hd[1], hd[2] - tilt * 0.6);
  o.hips = num(ld.hips, (k) => k.hips, [0, 0, 0]).slice();
  // feet: a foot that travels lifts on the way
  { const [a, c, u] = kSeg(def, ms + ld.feet); o.feet = {};
    for (const [sd, kk] of [['l', 'fl'], ['r', 'fr']]) {
      const pad = (f) => { const v = (f || FEET0[sd]).slice(); while (v.length < 5) v.push(0); return v; };
      const A = pad(keys[a][kk]), B = pad(keys[c][kk]), f = mixv(A, B, u);
      f[0] += 0.04; f[3] += Math.min(0.07, Math.hypot(B[0] - A[0], B[1] - A[1]) * 0.3) * Math.sin(Math.PI * u);
      o.feet[sd] = f;
    } }
  { const [a, c, u] = kSeg(def, ms), Rc = kQ(cy, bend); o.hands = {};
    for (const [sd, kk] of [['r', 'R'], ['l', 'L']]) { const h = kHand(kLocal(keys[a][kk], keys[a], W), kLocal(keys[c][kk], keys[c], W), u, sd, Rc); if (h) o.hands[sd] = h; } }
  return o;
}
// the ready poses the attacks start from and come back to (left foot leads, body turned side-on, knees bent)
const K1 = { ready: { py: -28, cy: -38, bend: 6, hips: [0, -0.07, 0], fl: [0.03, 0.2, 0], fr: [0.1, -0.22, 50],
  R: HK([-0.3, 1.12, 0.2], [0.25, 0.7, 0.66], POLE_R), L: HK([0.12, 1.3, 0.34], null, POLE_L) } };
const K2 = { ready: { py: -20, cy: -28, bend: 8, hips: [0, -0.08, 0], fl: [0.04, 0.2, 0], fr: [0.1, -0.2, 45],
  R: HK([-0.14, 1.08, 0.26], [0.12, 0.75, 0.65], POLE_R), L: { on: 'off' } } };
const K3 = { ready: { py: -45, cy: -60, bend: 6, hips: [0, -0.09, 0], fl: [0.03, 0.24, 0], fr: [0.1, -0.24, 55],
  R: HK([-0.22, 1.0, -0.08], [0.12, 0.22, 0.97], [-0.4, -0.3, -0.85]), L: { on: 0.5 } } };
const KB = { ready: { py: -25, cy: -32, bend: 8, hips: [0, -0.08, 0], fl: [0.04, 0.22, -4], fr: [0.1, -0.2, 45, 0, 0.3],
  L: HK([0.1, 1.44, 0.3], [-0.5, 0.85, 0.2], [0.3, -1, -0.1]), R: HK([-0.13, 1.4, 0.14], [0.5, 0.85, 0.1], [-0.35, -0.9, -0.2]), head: [0, 8, 0] } };
const KD = { ready: { py: -26, cy: -34, bend: 8, hips: [0, -0.08, 0], fl: [0.03, 0.2, 0], fr: [0.1, -0.22, 50],
  R: HK([-0.28, 1.14, 0.2], [0.2, 0.75, 0.63], POLE_R), L: HK([0.14, 1.2, 0.36], [-0.15, 0.7, 0.7], POLE_L) } };
const MOVES = {
  // ----- close attacks, reworked from reference (2026-12-02): key poses of the whole body, played in layers.
  // The hips lead, the chest follows, the arm and weapon come last and cut THROUGH the target (contact at 720 ms is
  // mid-swing), then a follow-through and a separate recovery. Hands are keyed in the chest's own frame, so turning
  // the trunk is what swings the weapon, and they travel on arcs round the shoulder.
  chop(ms, sh) { return kplay(ms, { t: KT, ease: KE, keys: [K1.ready, K1.ready,
    { py: -40, cy: -62, bend: -6, hips: [-0.02, -0.06, -0.06], fl: [0.03, 0.2, 0], fr: [0.1, -0.22, 50],
      R: HK([-0.3, 1.74, -0.14], [-0.3, 0.55, -0.78], [-1, 0.25, 0.1]), L: HK([0.14, 1.34, 0.34], null, POLE_L), head: [0, 2, 0] },
    { py: 6, cy: 12, bend: 12, hips: [0.02, -0.12, 0.17], fl: [0.03, 0.44, 0], fr: [0.1, -0.22, 40, 0, 0.5],
      R: HK([-0.06, 1.3, 0.5], [0.22, 0.38, 0.9], [-0.5, -0.8, -0.2]), L: HK([0.34, 1.12, 0.02], null, POLE_L), head: [0, 4, 0] },
    { py: 22, cy: 42, bend: 22, hips: [0.03, -0.15, 0.2], fl: [0.03, 0.44, 0], fr: [0.1, -0.22, 30, 0, 0.7],
      R: HK([0.1, 1.02, 0.3], [0.7, -0.38, 0.6], [-0.3, -0.9, 0.1]), L: HK([0.38, 1.08, -0.12], null, POLE_L), head: [0, 6, 0] },
    null, K1.ready] }); },
  cut(ms, sh) { return kplay(ms, { t: KT, ease: KE, keys: [K1.ready, K1.ready,
    { py: -42, cy: -66, bend: 2, hips: [-0.02, -0.08, -0.06], fl: [0.03, 0.2, 0], fr: [0.1, -0.22, 50],
      R: HK([-0.42, 1.42, -0.22], [-0.78, 0.3, -0.55], [-0.5, -0.6, -0.6]), L: HK([0.14, 1.34, 0.34], null, POLE_L) },
    { py: 6, cy: 16, bend: 8, hips: [0.02, -0.12, 0.15], fl: [0.03, 0.42, 0], fr: [0.1, -0.22, 40, 0, 0.5],
      R: HK([-0.06, 1.36, 0.5], [0.55, 0.08, 0.83], [-0.5, -0.8, -0.2]), L: HK([0.36, 1.14, 0.0], null, POLE_L) },
    { py: 26, cy: 58, bend: 10, hips: [0.03, -0.13, 0.17], fl: [0.03, 0.42, 0], fr: [0.1, -0.22, 28, 0, 0.7],
      R: HK([0.26, 1.3, 0.22], [0.93, 0.12, -0.3], [-0.2, -0.95, 0.1]), L: HK([0.4, 1.1, -0.14], null, POLE_L) },
    null, K1.ready] }); },
  poke(ms, sh) { return kplay(ms, { t: [0, 190, 520, 720, 800, 1000, 1500], ease: KE, lead: { hips: 20, chest: 10, feet: -30 }, keys: [K1.ready, K1.ready,
    { py: -44, cy: -66, bend: 2, hips: [0, -0.09, -0.07], fl: [0.03, 0.2, 0], fr: [0.1, -0.22, 50],
      R: HK([-0.3, 1.18, -0.16], [0.02, 0.1, 1], [-0.4, -0.3, -0.85], 45), L: HK([0.14, 1.34, 0.36], null, POLE_L) },
    { py: 28, cy: 54, bend: 14, hips: [0.01, -0.17, 0.22], fl: [0.03, 0.52, 0], fr: [0.1, -0.22, 30, 0, 0.75],
      R: HK([-0.06, 1.3, 0.62], [0, 0.0, 1], [-0.6, -0.75, -0.1], 55), L: HK([0.36, 1.1, -0.2], null, [0.5, -0.5, -0.7]) },
    { py: 30, cy: 58, bend: 16, hips: [0.01, -0.18, 0.25], fl: [0.03, 0.52, 0], fr: [0.1, -0.22, 30, 0, 0.8],
      R: HK([-0.05, 1.3, 0.64], [0, -0.02, 1], [-0.6, -0.75, -0.1], 55), L: HK([0.38, 1.08, -0.24], null, [0.5, -0.5, -0.7]) },
    null, K1.ready] }); },
  bash(ms, sh) { const hop = Math.sin(mseg(ms, 400, 700) * Math.PI); const o = kplay(ms, { t: KT, ease: KE, keys: [K1.ready, K1.ready,
    { py: -40, cy: -62, bend: -14, hips: [-0.01, -0.03, -0.06], fl: [0.03, 0.2, 0], fr: [0.1, -0.22, 50, 0, 0.3],
      R: HK([-0.2, 1.7, -0.22], [-0.1, -0.35, -0.93], [-0.8, 0.5, 0.3]), L: HK([0.24, 1.42, 0.3], null, POLE_L), head: [0, -6, 0] },
    { py: 4, cy: 8, bend: 24, hips: [0.01, -0.15, 0.17], fl: [0.03, 0.44, 0], fr: [0.1, -0.22, 40, 0, 0.5],
      R: HK([-0.1, 1.16, 0.5], [0.05, 0.12, 0.99], [-0.5, -0.8, -0.2]), L: HK([0.36, 1.06, -0.04], null, POLE_L), head: [0, 8, 0] },
    { py: 12, cy: 20, bend: 38, hips: [0.02, -0.22, 0.2], fl: [0.03, 0.44, 0], fr: [0.1, -0.22, 34, 0, 0.7],
      R: HK([-0.08, 1.02, 0.34], [0.12, -0.6, 0.79], [-0.5, -0.8, 0]), L: HK([0.4, 1.0, -0.14], null, POLE_L), head: [0, 6, 0] },
    null, K1.ready] }); o.hips[1] += 0.05 * hop; return o; },
  // ----- two hands (the left hand holds the weapon too: below the right on a long handle, ahead of it on a pole)
  slam(ms, sh, W) { if (W.off > 0) return MOVES.slamPole(ms, sh, W);
    const rise = Math.sin(mseg(ms, 330, 660) * Math.PI); const o = kplay(ms, { t: KT, ease: KE, lead: { hips: 40, chest: 20, feet: 10 }, keys: [K2.ready, K2.ready,
    { py: -16, cy: -22, bend: -16, hips: [0, -0.02, -0.05], fl: [0.04, 0.2, 0], fr: [0.1, -0.2, 45, 0, 0.3],
      R: HK([-0.04, 1.84, -0.08], [-0.06, 0.1, -0.99], [-1, 0.3, 0.3]), L: { on: W.off, pole: [1, 0.3, 0.3] }, head: [0, -6, 0] },
    { py: 0, cy: 4, bend: 24, hips: [0, -0.15, 0.16], fl: [0.04, 0.44, 0], fr: [0.1, -0.2, 38, 0, 0.5],
      R: HK([-0.02, 1.2, 0.46], [0, 0.14, 0.99], POLE_R), L: { on: W.off, pole: POLE_L }, head: [0, 8, 0] },
    { py: 4, cy: 8, bend: 40, hips: [0, -0.24, 0.19], fl: [0.04, 0.44, 0], fr: [0.1, -0.2, 34, 0, 0.7],
      R: HK([-0.02, 1.02, 0.34], [0, -0.6, 0.8], POLE_R), L: { on: W.off, pole: POLE_L }, head: [0, 4, 0] },
    null, K2.ready] }, W); o.hips[1] += 0.04 * rise; return o; },
  slamPole(ms, sh, W) { return kplay(ms, { t: KT, ease: KE, lead: { hips: 40, chest: 20, feet: 10 }, keys: [K3.ready, K3.ready,
    { py: -40, cy: -50, bend: -12, hips: [0, -0.04, -0.05], fl: [0.03, 0.26, 0], fr: [0.1, -0.24, 55],
      R: HK([-0.12, 1.5, -0.2], [0.1, 0.96, 0.25], [-1, 0, 0.2]), L: { on: 0.42, pole: [0.8, -0.3, 0.3] }, head: [0, -4, 0] },
    { py: -24, cy: -28, bend: 22, hips: [0, -0.16, 0.14], fl: [0.03, 0.46, 0], fr: [0.1, -0.24, 45, 0, 0.5],
      R: HK([-0.12, 1.12, 0.1], [0.12, 0.1, 0.99], POLE_R), L: { on: 0.36, pole: POLE_L }, head: [0, 8, 0] },
    { py: -24, cy: -30, bend: 36, hips: [0, -0.24, 0.17], fl: [0.03, 0.46, 0], fr: [0.1, -0.24, 40, 0, 0.7],
      R: HK([-0.12, 1.08, 0.06], [0.1, -0.2, 0.97], POLE_R), L: { on: 0.34, pole: POLE_L }, head: [0, 4, 0] },
    null, K3.ready] }, W); },
  sweep(ms, sh, W) { if (W.off > 0) return MOVES.sweepPole(ms, sh, W);
    return kplay(ms, { t: KT, ease: KE, keys: [K2.ready, K2.ready,
    { py: -44, cy: -70, bend: 4, hips: [-0.02, -0.1, -0.06], fl: [0.04, 0.2, 0], fr: [0.1, -0.2, 55],
      R: HK([-0.3, 1.3, -0.26], [-0.72, 0.45, -0.52], [-0.5, -0.6, -0.6]), L: { on: W.off } },
    { py: 8, cy: 14, bend: 10, hips: [0.02, -0.14, 0.14], fl: [0.04, 0.42, 0], fr: [0.1, -0.2, 40, 0, 0.5],
      R: HK([-0.02, 1.22, 0.48], [0.5, 0.04, 0.87], POLE_R), L: { on: W.off } },
    { py: 30, cy: 72, bend: 10, hips: [0.03, -0.14, 0.16], fl: [0.04, 0.42, 0], fr: [0.1, -0.2, 26, 0, 0.75],
      R: HK([0.26, 1.24, 0.2], [0.9, 0.2, -0.38], [-0.2, -0.95, 0.1]), L: { on: W.off } },
    null, K2.ready] }, W); },
  sweepPole(ms, sh, W) { return kplay(ms, { t: KT, ease: KE, keys: [K3.ready, K3.ready,
    { py: -48, cy: -70, bend: 2, hips: [-0.02, -0.1, -0.06], fl: [0.03, 0.26, 0], fr: [0.1, -0.24, 60],
      R: HK([-0.26, 1.0, 0.0], [-0.1, 0.9, -0.3], [-0.5, -0.4, -0.75]), L: { on: 0.4 } },
    { py: -20, cy: -24, bend: 10, hips: [0.02, -0.15, 0.13], fl: [0.03, 0.46, 0], fr: [0.1, -0.24, 45, 0, 0.5],
      R: HK([-0.2, 1.1, 0.16], [0.42, 0.02, 0.9], POLE_R), L: { on: 0.34 } },
    { py: 12, cy: 30, bend: 10, hips: [0.03, -0.15, 0.15], fl: [0.03, 0.46, 0], fr: [0.1, -0.24, 32, 0, 0.7],
      R: HK([-0.04, 1.08, 0.22], [0.95, 0.05, 0.3], [-0.4, -0.9, 0]), L: { on: 0.36 } },
    null, K3.ready] }, W); },
  // spear thrust: the rear hand drives the shaft through the lead hand until the hands nearly meet; the point goes first,
  // the body follows and the front foot lands last. Coming back, the foot recovers first and the lead hand slides out again.
  thrust(ms, sh, W) { return kplay(ms, { t: [0, 190, 520, 720, 810, 1000, 1500], ease: KE, lead: { hips: 10, chest: 0, feet: -40 }, keys: [K3.ready, K3.ready,
    { py: -58, cy: -76, bend: 0, hips: [0, -0.11, -0.13], fl: [0.03, 0.24, 0], fr: [0.1, -0.24, 60],
      R: HK([-0.3, 1.04, -0.42], [0.1, 0.08, 0.99], [-0.4, -0.2, -0.9]), L: { on: 0.62 } },
    { py: -22, cy: -16, bend: 16, hips: [0.01, -0.19, 0.24], fl: [0.03, 0.6, 0], fr: [0.1, -0.24, 45, 0, 0.75],
      R: HK([0.0, 1.22, 0.36], [0.0, 0.02, 1], [-0.6, -0.75, -0.1]), L: { on: 0.16 }, head: [0, 4, 0] },
    { py: -20, cy: -12, bend: 18, hips: [0.01, -0.2, 0.27], fl: [0.03, 0.6, 0], fr: [0.1, -0.24, 45, 0, 0.8],
      R: HK([0.0, 1.22, 0.38], [0.0, 0.0, 1], [-0.6, -0.75, -0.1]), L: { on: 0.15 }, head: [0, 4, 0] },
    null, K3.ready] }, W); },
  // ----- fists: a boxer's guard (chin tucked, elbows in, rear heel up)
  // jab, then the cross: the jab snaps out off the rear foot and straight back; the cross turns the rear hip and
  // shoulder through with the rear heel swinging out, weight onto the lead leg, lead hand back at the chin
  jabs(ms, sh) { return kplay(ms, { t: [0, 180, 300, 390, 520, 610, 720, 790, 980, 1480], ease: ['io', 'io', 'io', 'out', 'io', 'io', 'in', 'out', 'io', 'io'], lead: { hips: 35, chest: 18, feet: 0 }, keys: [KB.ready, KB.ready, KB.ready,
    { py: -40, cy: -58, bend: 5, hips: [0.01, -0.09, 0.06], fl: [0.04, 0.26, -4], fr: [0.1, -0.2, 45, 0, 0.45],
      L: HK([0.04, 1.46, 0.67], [-0.97, 0.22, 0.05], [0.45, -0.85, 0]), R: KB.ready.R, head: [0, 8, 0] },
    KB.ready,
    { py: -40, cy: -56, bend: 4, hips: [-0.01, -0.1, -0.03], fl: [0.04, 0.22, -4], fr: [0.1, -0.2, 48, 0, 0.3],
      L: HK([0.12, 1.42, 0.22], [-0.45, 0.85, 0.25], [0.3, -1, -0.1]), R: HK([-0.14, 1.38, 0.06], [0.5, 0.85, 0.1], [-0.4, -0.8, -0.5]), head: [0, 8, 0] },
    { py: 18, cy: 48, bend: 8, hips: [0.03, -0.11, 0.11], fl: [0.04, 0.26, -4], fr: [0.1, -0.2, 8, 0, 0.75],
      R: HK([0.03, 1.46, 0.64], [0.97, 0.22, 0.05], [-0.5, -0.8, 0.1]), L: HK([0.15, 1.42, 0.1], [-0.5, 0.85, 0.1], [0.3, -1, -0.1]), head: [0, 8, 0] },
    { py: 20, cy: 52, bend: 8, hips: [0.03, -0.11, 0.12], fl: [0.04, 0.26, -4], fr: [0.1, -0.2, 6, 0, 0.8],
      R: HK([0.03, 1.46, 0.66], [0.97, 0.22, 0.05], [-0.5, -0.8, 0.1]), L: HK([0.15, 1.42, 0.1], [-0.5, 0.85, 0.1], [0.3, -1, -0.1]), head: [0, 8, 0] },
    KB.ready, KB.ready] }); },
  // lead hook, then the rear uppercut: the hook turns hips and shoulders together on the lead foot with the elbow level
  // with the fist; the uppercut dips, then drives up off the rear leg
  hook(ms, sh) { return kplay(ms, { t: [0, 180, 330, 470, 560, 720, 800, 980, 1480], ease: ['io', 'io', 'io', 'in', 'io', 'in', 'out', 'io', 'io'], lead: { hips: 35, chest: 18, feet: 0 }, keys: [KB.ready, KB.ready,
    { py: -14, cy: -18, bend: 6, hips: [0.03, -0.11, 0.03], fl: [0.04, 0.2, -4], fr: [0.1, -0.2, 45, 0, 0.3],
      L: HK([0.3, 1.4, 0.16], [0, 1, 0.1], [0.9, -0.4, -0.2]), R: KB.ready.R, head: [0, 8, 0] },
    { py: -56, cy: -76, bend: 6, hips: [0.0, -0.1, 0.02], fl: [0.04, 0.2, -42, 0, 0.35], fr: [0.1, -0.2, 50, 0, 0.2],
      L: HK([-0.14, 1.46, 0.54], [0.2, 0.97, -0.1], [1, 0.02, -0.2]), R: KB.ready.R, head: [0, 8, 0] },
    { py: -46, cy: -60, bend: 12, hips: [-0.02, -0.19, -0.02], fl: [0.04, 0.2, -10], fr: [0.1, -0.2, 46, 0, 0.3],
      L: HK([0.12, 1.4, 0.2], [-0.45, 0.85, 0.25], [0.3, -1, -0.1]), R: HK([-0.2, 1.08, 0.12], [-0.6, 0.3, 0.74], [-0.5, -0.5, -0.7]), head: [0, 10, 0] },
    { py: 10, cy: 30, bend: -4, hips: [0.02, -0.04, 0.08], fl: [0.04, 0.22, -4], fr: [0.1, -0.2, 14, 0, 0.8],
      R: HK([-0.0, 1.5, 0.4], [-0.75, 0.1, -0.65], [-0.3, -0.9, 0.3]), L: HK([0.15, 1.42, 0.1], [-0.5, 0.85, 0.1], [0.3, -1, -0.1]), head: [0, 4, 0] },
    { py: 12, cy: 34, bend: -6, hips: [0.02, -0.03, 0.08], fl: [0.04, 0.22, -4], fr: [0.1, -0.2, 12, 0, 0.85],
      R: HK([0.0, 1.57, 0.37], [-0.75, 0.15, -0.65], [-0.3, -0.9, 0.3]), L: HK([0.15, 1.42, 0.1], [-0.5, 0.85, 0.1], [0.3, -1, -0.1]), head: [0, 2, 0] },
    KB.ready, KB.ready] }); },
  // ----- a weapon in each hand
  // left cut, then the right one over the top of it as the body turns back through
  twin(ms, sh) { return kplay(ms, { t: [0, 150, 330, 470, 560, 720, 800, 1020, 1500], ease: ['io', 'io', 'io', 'in', 'out', 'in', 'out', 'io', 'io'], keys: [KD.ready, KD.ready,
    { py: -14, cy: -8, bend: 0, hips: [0, -0.07, -0.03], fl: [0.03, 0.2, 0], fr: [0.1, -0.22, 50],
      L: HK([0.36, 1.62, 0.0], [0.3, 0.6, -0.74], [1, 0.2, 0.2]), R: KD.ready.R },
    { py: -44, cy: -64, bend: 10, hips: [0, -0.1, 0.06], fl: [0.03, 0.28, 0], fr: [0.1, -0.22, 50, 0, 0.2],
      L: HK([0.04, 1.3, 0.56], [-0.3, 0.3, 0.9], [0.5, -0.8, -0.2]), R: HK([-0.3, 1.62, -0.24], [-0.3, 0.6, -0.74], [-1, 0.2, 0.1]) },
    { py: -48, cy: -72, bend: 10, hips: [0, -0.1, 0.06], fl: [0.03, 0.28, 0], fr: [0.1, -0.22, 50, 0, 0.2],
      L: HK([-0.06, 1.04, 0.36], [-0.7, -0.3, 0.65], [0.5, -0.8, -0.2]), R: HK([-0.3, 1.72, -0.2], [-0.3, 0.55, -0.78], [-1, 0.25, 0.1]) },
    { py: 6, cy: 14, bend: 14, hips: [0.02, -0.13, 0.18], fl: [0.03, 0.46, 0], fr: [0.1, -0.22, 40, 0, 0.55],
      R: HK([-0.04, 1.3, 0.52], [0.25, 0.35, 0.9], [-0.5, -0.8, -0.2]), L: HK([0.32, 1.05, 0.0], [0.2, 0.5, 0.84], POLE_L) },
    { py: 22, cy: 44, bend: 22, hips: [0.03, -0.15, 0.2], fl: [0.03, 0.46, 0], fr: [0.1, -0.22, 30, 0, 0.7],
      R: HK([0.12, 1.02, 0.3], [0.7, -0.38, 0.6], [-0.3, -0.9, 0.1]), L: HK([0.36, 1.02, -0.1], [0.3, 0.5, 0.8], POLE_L) },
    null, KD.ready] }); },
  // four quick stabs, left right left, then the right one with the whole body behind it
  flurry(ms, sh) {
    const A = (z) => ({ py: -44, cy: -62, bend: 10, hips: [0, -0.11, 0.05 + z], fl: [0.03, 0.26 + z, 0], fr: [0.1, -0.22, 50, 0, 0.3],
      L: HK([0.03, 1.32, 0.6], [0, 0.05, 1], [0.6, -0.75, -0.1], 50), R: HK([-0.26, 1.2, -0.02], [0.1, 0.25, 0.96], [-0.5, -0.5, -0.7], 40) });
    const Bk = (z, f) => ({ py: 20 + f, cy: 40 + 2 * f, bend: 12 + f, hips: [0.01, -0.12 - 0.004 * f, 0.08 + z], fl: [0.03, 0.26 + z, 0], fr: [0.1, -0.22, 30, 0, 0.6],
      R: HK([-0.03, 1.32, 0.6 + 0.004 * f], [0, 0.05, 1], [-0.6, -0.75, -0.1], 50), L: HK([0.3, 1.2, 0.04], [-0.1, 0.25, 0.96], [0.5, -0.5, -0.7], 40) });
    return kplay(ms, { t: [0, 150, 290, 400, 520, 720, 800, 1020, 1500], ease: ['io', 'io', 'io', 'io', 'io', 'in', 'out', 'io', 'io'], lead: { hips: 25, chest: 12, feet: 10 },
      keys: [KD.ready, KD.ready, A(0), Bk(0.02, 0), A(0.04), Bk(0.24, 5), Bk(0.26, 8), null, KD.ready] }); },
  // both blades open wide, then shear across each other
  scissor(ms, sh) { const hop = Math.sin(mseg(ms, 400, 700) * Math.PI); const o = kplay(ms, { t: KT, ease: KE, keys: [KD.ready, KD.ready,
    { py: -8, cy: -8, bend: -12, hips: [0, -0.04, -0.04], fl: [0.05, 0.2, 0], fr: [0.1, -0.2, 40, 0, 0.2],
      R: HK([-0.58, 1.44, 0.0], [-0.65, 0.55, 0.52], [-0.4, -0.8, -0.5]), L: HK([0.58, 1.44, 0.0], [0.65, 0.55, 0.52], [0.4, -0.8, -0.5]), head: [0, -4, 0] },
    { py: 0, cy: 0, bend: 16, hips: [0, -0.14, 0.16], fl: [0.05, 0.42, 0], fr: [0.1, -0.2, 36, 0, 0.5],
      R: HK([0.04, 1.28, 0.48], [0.7, 0.2, 0.68], [-0.5, -0.85, 0]), L: HK([-0.02, 1.16, 0.44], [-0.7, 0.1, 0.7], [0.5, -0.85, 0]) },
    { py: 0, cy: 0, bend: 26, hips: [0, -0.18, 0.18], fl: [0.05, 0.42, 0], fr: [0.1, -0.2, 34, 0, 0.6],
      R: HK([0.1, 1.2, 0.4], [0.92, -0.05, 0.38], [-0.5, -0.85, 0]), L: HK([-0.04, 1.12, 0.4], [-0.92, -0.1, 0.38], [0.5, -0.85, 0]) },
    null, KD.ready] }); o.hips[1] += 0.04 * hop; return o; },
  // ----- from a distance
  bow(ms, sh, W) { const b = mvBody(), o = { rot: b.rot };
    const raise = eOut(mseg(ms, 100, 450)), draw = Math.max(0.62 * mseg(ms, 300, 450), 0.62 + 0.38 * eOut(mseg(ms, 450, 1050))) * (ms < 300 ? 0 : 1) * (1 - eOut(mseg(ms, 1050, 1110))), low = 1 - eIO(mseg(ms, 1500, 1850)), k = raise * low;
    const rel = ms > 1050 ? Math.exp(-(ms - 1050) / 120) : 0;
    const L = seq(HK([0.26, 1.02, 0.26], [0.3, 0.9, 0.3], POLE_L, 0), [HK([-0.095, 1.55 + 0.02 * rel, 0.72], [0.04, 1, 0.12 * rel], [0.9, -0.3, 0.1], 0), k]);
    L.e = [0, 0, 1]; L.eK = k;
    b.add('pelvis', [0, 0, 1, -34 * k]); b.twist(-44 * k); b.head(64 * k, -2 * k * draw, 0); b.tilt(-5 * k * draw); b.bend(-3 * k * draw);
    o.hips = [0, -0.05 * k, (-0.03 - 0.03 * draw) * k]; o.feet = { l: [0.05, 0.14 + 0.16 * k, 6 - 46 * k], r: [0.1, -0.16 - 0.14 * k, 32 + 40 * k] }; o.yaw = -8 * (1 - k);
    // the string hand: on the nock while the bow is up, then it springs back off the string
    const dr = mseg(ms, 300, 450) * (ms < 1050 ? 1 : 0);
    o.hands = { l: L, r: ms < 1050 && ms > 300 ? { onW: [0, 0.015, W.obj.children[0].userData.nock(draw) ], free: 1, pole: [-0.75, 0.15, -0.65], w: dr, closed: 1 }
      : HK(seq([-0.24, 1.05, 0.2], [[-0.3, 1.4 + 0.04 * rel, -0.22 - 0.1 * rel], k]), null, [-0.5, 0.1, -0.85]) };
    o.wset = [draw, ms > 280 && ms < 1050]; o.fly = { kind: 'arrow', u: mseg(ms, 1050, 1700) };
    return o; },
  xbow(ms, sh, W) { const b = mvBody(), o = { rot: b.rot };
    const raise = eOut(mseg(ms, 100, 520)), low = 1 - eIO(mseg(ms, 1450, 1850)), k = raise * low, aim = mseg(ms, 520, 1050);
    const kick = ms > 1050 ? Math.exp(-(ms - 1050) / 110) : 0;
    const R = seq(HK([-0.22, 1.02, 0.24], [0.1, 0.8, -0.6], POLE_R, 0), [HK([-0.1, 1.4 + 0.03 * kick, 0.24 - 0.05 * kick], [0, 1, 0.06 * kick], [-0.7, -0.7, -0.1], 0), k]);
    R.e = seq([0.1, -0.5, 0.86], [[0, 0.1 * kick, 1], k]); R.eK = 1;
    b.twist(-26 * k); b.head(36 * k, 4 * k * aim, 8 * k * aim); b.bend(8 * k - 9 * kick * k);
    b.add('pelvis', [0, 0, 1, -14 * k]);
    o.hips = [0, -0.08 * k, 0.03 * k - 0.05 * kick]; o.feet = { l: [0.07, 0.15 + 0.13 * k, 6 - 6 * k], r: [0.12, -0.16 - 0.1 * k, 32 + 20 * k, 0, 0.2 * k] }; o.yaw = -8 * (1 - k);
    o.hands = { r: R, l: { onW: [0, 0.03, 0.22], free: 1, pole: [0.5, -0.85, 0], under: 1 } };
    o.wset = [ms < 1050]; o.fly = { kind: 'arrow', u: mseg(ms, 1050, 1600) };
    return o; },
  sling(ms, sh) { const b = mvBody(), o = { rot: b.rot };
    const up = eOut(mseg(ms, 80, 400)), rel = eOut(mseg(ms, 1030, 1150)), low = 1 - eIO(mseg(ms, 1450, 1850));
    const turns = Math.pow(mseg(ms, 200, 1050), 1.7) * 3.5 * Math.PI * 2, out = up * (1 - rel);
    const c = [Math.sin(turns) * 0.05 * out, 0, Math.cos(turns) * 0.05 * out];
    const G = HK([-0.24, 1.08, 0.26], [0.2, 0.9, 0.3], POLE_R);
    const R = seq(G, [HK([-0.24 + c[0], 1.86, 0.02 + c[2]], [0.2, 0.9, 0.3], [-1, 0, 0.3]), up * low], [HK([-0.14, 1.5, 0.52], [0.1, 0.5, 0.86], POLE_R), rel * low]);
    const L = seq(HK([0.26, 1.1, 0.2], null, POLE_L), [HK([0.3, 1.3, 0.34], null, POLE_L), up * low], [HK([0.36, 1.04, -0.06], null, POLE_L), rel * low]);
    const tw = seq(0, [-46, up], [34, rel]) * low; b.add('pelvis', [0, 0, 1, 0.35 * tw]); b.twist(tw * 0.75); b.bend(seq(0, [-8, up], [16, rel]) * low); b.head(-tw * 0.9, 0);
    { const u = up * low, r = rel * low; o.hips = [0.01 * r, -0.06 * u - 0.07 * r, -0.07 * u * (1 - rel) + 0.16 * r];
      o.feet = { l: [0.07, 0.15 + 0.05 * u + 0.22 * r, 6 - 6 * u, 0.05 * Math.sin(Math.PI * rel)], r: [0.13, -0.16 - 0.06 * u, 32 + 16 * u, 0, 0.65 * r] }; o.yaw = -8 * (1 - u); }
    // the cord flies out level and whirls faster and faster; let go, it hangs from the hand again
    R.wtip = out > 0.02 ? [Math.sin(turns) * out, 0.12 * out - (1 - out), Math.cos(turns) * out] : [0, -1, 0.05];
    o.hands = { r: R, l: L }; o.wset = [ms < 1050]; o.fly = { kind: 'stone', u: mseg(ms, 1050, 1650), h: 0.25 };
    return o; },
  throw(ms, sh) { const o = kplay(ms, { t: KTT, ease: KE, lead: { hips: 60, chest: 30, feet: 30 }, keys: [K1.ready, K1.ready,
    { py: -50, cy: -80, bend: -8, hips: [-0.01, -0.06, -0.08], fl: [0.03, 0.2, 0], fr: [0.1, -0.22, 55],
      R: HK([-0.3, 1.74, -0.16], [0, 0.6, -0.8], [-1, 0.1, 0.3]), L: HK([0.1, 1.42, 0.5], null, POLE_L) },
    { py: 10, cy: 30, bend: 16, hips: [0.02, -0.13, 0.18], fl: [0.03, 0.46, 0], fr: [0.1, -0.22, 36, 0, 0.6],
      R: HK([-0.1, 1.5, 0.56], [0, 0.5, 0.86], [-0.5, -0.8, -0.1]), L: HK([0.36, 1.1, -0.04], null, POLE_L) },
    { py: 24, cy: 52, bend: 28, hips: [0.03, -0.17, 0.21], fl: [0.03, 0.46, 0], fr: [0.1, -0.22, 28, 0, 0.75],
      R: HK([0.12, 1.0, 0.3], [0.5, -0.5, 0.7], [-0.3, -0.9, 0.1]), L: HK([0.38, 1.05, -0.14], null, POLE_L) },
    null, K1.ready] });
    o.fly = { kind: 'self', u: mseg(ms, 1050, 1650), spin: 14 }; o.gone = ms >= 1050; return o; },
  flick(ms, sh) { const o = kplay(ms, { t: KTT, ease: KE, lead: { hips: 50, chest: 25, feet: 20 }, keys: [K1.ready, K1.ready,
    { py: 26, cy: 55, bend: 8, hips: [0.01, -0.09, -0.03], fl: [0.03, 0.2, 0], fr: [0.1, -0.22, 40],
      R: HK([0.2, 1.34, 0.2], [0.75, 0.6, 0.2], [-0.4, -0.9, 0.1]), L: HK([0.34, 1.1, 0.06], null, POLE_L) },
    { py: -20, cy: -35, bend: 8, hips: [0, -0.11, 0.1], fl: [0.03, 0.34, 0], fr: [0.1, -0.22, 48, 0, 0.3],
      R: HK([-0.28, 1.4, 0.42], [-0.4, 0.3, 0.86], [-0.6, -0.75, -0.2]), L: HK([0.26, 1.16, 0.22], null, POLE_L) },
    { py: -28, cy: -52, bend: 8, hips: [0, -0.11, 0.11], fl: [0.03, 0.34, 0], fr: [0.1, -0.22, 50, 0, 0.3],
      R: HK([-0.5, 1.36, 0.2], [-0.8, 0.2, 0.56], [-0.6, -0.75, -0.2]), L: HK([0.24, 1.16, 0.26], null, POLE_L) },
    null, K1.ready] });
    o.fly = { kind: 'self', u: mseg(ms, 1050, 1600), spin: 22, flat: 1 }; o.gone = ms >= 1050; return o; },
  hurl(ms, sh) { const J = Object.assign({}, K1.ready, { R: HK([-0.26, 1.1, 0.26], [0.1, 0.3, 0.95], POLE_R, 30) });
    const o = kplay(ms, { t: [0, 120, 400, 820, 1050, 1150, 1400, 1850], ease: ['io', 'io', 'io', 'io', 'in', 'out', 'io', 'io'], lead: { hips: 60, chest: 30, feet: 30 }, keys: [J, J,
    { py: -40, cy: -56, bend: 0, hips: [0, -0.06, -0.03], fl: [0.03, 0.2, 0], fr: [0.1, -0.22, 55],
      R: HK([-0.34, 1.64, -0.1], [0, 0.12, 0.99], [-1, -0.3, 0.2], 35), L: HK([0.08, 1.4, 0.5], null, POLE_L) },
    { py: -60, cy: -88, bend: -10, hips: [0, -0.08, -0.1], fl: [0.03, 0.2, 0], fr: [0.1, -0.24, 60],
      R: HK([-0.16, 1.62, -0.62], [0.05, 0.2, 0.98], [-0.8, -0.4, -0.4], 35), L: HK([0.06, 1.44, 0.66], null, POLE_L) },
    { py: 14, cy: 34, bend: 18, hips: [0.02, -0.14, 0.22], fl: [0.03, 0.54, 0], fr: [0.1, -0.24, 36, 0, 0.7],
      R: HK([-0.1, 1.66, 0.5], [0, 0.0, 1], [-0.7, -0.7, 0], 40), L: HK([0.36, 1.1, -0.06], null, POLE_L) },
    { py: 26, cy: 56, bend: 30, hips: [0.03, -0.18, 0.25], fl: [0.03, 0.54, 0], fr: [0.1, -0.24, 28, 0, 0.8],
      R: HK([0.1, 1.1, 0.36], [0.3, -0.5, 0.8], [-0.3, -0.9, 0.1], 40), L: HK([0.38, 1.06, -0.14], null, POLE_L) },
    null, J] });
    o.fly = { kind: 'self', u: mseg(ms, 1050, 1700), spin: 0 }; o.gone = ms >= 1050; return o; },
  magic(ms, sh) { const b = mvBody(), o = { rot: b.rot };
    const pre = eOut(mseg(ms, 0, 160)), raise = eOut(mseg(ms, 100, 900)), rel = eOut(mseg(ms, 900, 1050)), low = 1 - eIO(mseg(ms, 1350, 1800));
    const G = HK([-0.28, 1.12, 0.26], [0.05, 1, 0.1], POLE_R, 0);
    const R = seq(G, [HK([-0.34, 1.56, -0.02], [0.05, 0.9, -0.42], [-0.8, -0.5, -0.2], 0), raise * low], [HK([-0.12, 1.4, 0.52], [0, 0.55, 0.84], POLE_R, 0), rel * low]);
    const L = seq(HK([0.26, 1.1, 0.2], null, POLE_L), [HK([0.14, 1.5, 0.42], null, [0.8, -0.5, -0.2]), raise * low * (1 - rel)], [HK([0.36, 1.12, -0.06], null, POLE_L), rel * low]);
    const tw = seq(0, [-44, raise], [30, rel]) * low; b.add('pelvis', [0, 0, 1, 0.35 * tw]); b.twist(tw * 0.75); b.bend(seq(0, [-10, raise], [16, rel]) * low); b.head(-tw * 0.9, seq(0, [-6, raise], [4, rel]) * low);
    { const u = raise * low, r = rel * low; o.hips = [0.01 * r, -0.05 * u - 0.08 * r, -0.07 * u * (1 - rel) + 0.17 * r];
      o.feet = { l: [0.07, 0.15 + 0.05 * u + 0.24 * r, 6 - 6 * u, 0.05 * Math.sin(Math.PI * rel)], r: [0.13, -0.16 - 0.06 * u, 32 + 16 * u, 0, 0.65 * r] }; o.yaw = -8 * (1 - u); }
    o.hands = { r: R, l: L }; o.wset = [raise * (1 - rel) * low + 0.15 * pre * low]; o.fly = { kind: 'orb', u: mseg(ms, 950, 1500), from: 'tip' };
    return o; },
  // ----- what happens to the one attacked
  hit(ms, sh) { const b = mvBody(), o = { rot: b.rot };
    const k = eOut(mseg(ms, 200, 260)), r = mseg(ms, 260, 900), a = k * (1 - eIO(r)), sw = Math.sin(Math.min(1, r * 1.4) * Math.PI) * k;
    b.bend(-24 * sw - 4 * a); b.twist(-14 * a); b.head(10 * a, -18 * sw, 6 * a);
    o.hips = [0.015 * Math.sin(ms * 0.09) * (1 - r) * k, -0.05 * a, -0.16 * a];
    o.feet = { l: [0.06, 0.1 - 0.06 * a, 8], r: [0.09, -0.12 - 0.26 * a, 28, 0.04 * Math.sin(Math.PI * m01(k * (1 - r) * 1.2))] }; o.yaw = -6;
    o.hands = { r: HK([-0.5, 1.18 + 0.2 * sw, 0.16], null, [-0.7, -0.6, -0.4]), l: HK([0.5, 1.22 + 0.22 * sw, 0.2], null, [0.7, -0.6, -0.4]) };
    o.w = eOut(mseg(ms, 190, 260)) * (1 - eIO(mseg(ms, 700, 1150)));
    o.flash = [ms > 200 ? 1 - mseg(ms, 200, 600) : 0, 0xff3a28]; return o; },
  block(ms, sh) { const b = mvBody(), o = { rot: b.rot };
    const up = eOut(mseg(ms, 100, 350)), dn = eIO(mseg(ms, 850, 1200)), k = up * (1 - dn), jolt = Math.sin(mseg(ms, 350, 700) * Math.PI);
    b.bend(10 * k - 9 * jolt * k); b.twist(-18 * k); b.head(14 * k, 6 * k);
    o.hips = [0, -0.09 * k, -0.03 * k - 0.05 * jolt * k]; o.feet = { l: [0.06, 0.18, 4], r: [0.1, -0.2, 40, 0, 0.25] }; o.yaw = -10;
    const L = HK([-0.06, 1.34 - 0.02 * jolt, 0.36 - 0.07 * jolt], [0.1, 1, 0.1], [0.75, -0.65, 0], 0); L.e = [-1, 0.05, 0.25]; L.eK = 1;
    o.hands = { l: L, r: HK([-0.32, 1.0, -0.04], [0.3, 0.9, 0.3], [-0.6, -0.5, -0.6]) };
    o.w = k; o.shield = 1; o.flash = [ms > 330 ? 0.5 * (1 - mseg(ms, 330, 700)) : 0, 0x3d8bff]; return o; },
  dodge(ms, sh) { const b = mvBody(), o = { rot: b.rot };
    const k = eOut(mseg(ms, 0, 200)) * (1 - eIO(mseg(ms, 600, 1000)));
    b.tilt(26 * k); b.bend(14 * k); b.twist(16 * k); b.head(-14 * k, 4 * k, -16 * k); b.add('pelvis', [0, 1, 0, 8 * k]);
    o.hips = [0.2 * k, -0.2 * k, -0.04 * k];
    o.feet = { l: [0.3 * k + 0.03, 0.02, 24], r: [0.04, -0.04, 10, 0, 0.3 * k] }; o.yaw = 0;
    o.hands = { l: HK([0.62, 1.02, 0.12], null, [0.6, -0.6, -0.5]), r: HK([0.02, 1.16, 0.3], null, [-0.7, -0.7, -0.2]) };
    o.w = eOut(mseg(ms, 0, 160)) * (1 - eIO(mseg(ms, 650, 1050))); return o; },
  // falls flat on its back, lies there, gets up again (the whole figure tips about its heels; legs and arms are plain rotations)
  down(ms, sh) { const b = mvBody(), o = { rot: b.rot }, add = b.add;
    const f = mseg(ms, 250, 750), up = eIO(mseg(ms, 1900, 2450)), k = eBack(f) * (1 - up), kk = m01(k), flail = Math.sin(m01(f) * Math.PI) * (1 - up);
    o.root = { deg: -86 * kk, lift: [0, 0.12 * kk, -0.1 * kk] };
    b.bend(-10 * flail + 6 * kk); b.head(0, 14 * flail - 8 * kk, 0);
    for (const [sd, sg] of [['l', 1], ['r', -1]]) {
      add('upperarm_' + sd, [0, sg, 0, 78 - 30 * kk], [-1, 0, 0, 50 * flail - 12 * kk]); add('lowerarm_' + sd, [0, 0, -sg, 20 + 30 * flail]);
      add('thigh_' + sd, [-1, 0, 0, (sd === 'l' ? 30 : 16) * flail + 4 * kk], [0, sg, 0, -6 * kk]); add('calf_' + sd, [1, 0, 0, (sd === 'l' ? 55 : 30) * flail + 6 * kk]);
      add('foot_' + sd, [-1, 0, 0, 18 * kk]);
    }
    o.legsFK = 1; o.hips = [0, 0, 0]; o.feet = { l: [0.02, 0, 8], r: [0.02, 0, 8] }; o.yaw = 0; o.hands = {};
    o.w = eOut(mseg(ms, 200, 300)) * (1 - eIO(mseg(ms, 2300, 2600))); o.flash = [ms > 200 ? 1 - mseg(ms, 200, 500) : 0, 0xff2a4a]; return o; },
  walk(ms, sh) { const b = mvBody(), o = { rot: b.rot };
    const p = (ms / 900) * Math.PI * 2, s = Math.sin(p), c = Math.cos(p);
    b.twist(-7 * s); b.bend(4); b.head(4 * s, 0); b.add('pelvis', [0, 1, 0, 2.5 * c]);
    o.hips = [0.012 * c, -0.03 + 0.018 * Math.abs(c), 0];
    o.feet = { l: [0.0, 0.2 * s, 4, 0.08 * Math.max(0, c), 0.5 * Math.max(0, -s) * Math.max(0, c) + 0.35 * Math.max(0, -s)],
               r: [0.0, -0.2 * s, 4, 0.08 * Math.max(0, -c), 0.35 * Math.max(0, s)] }; o.yaw = 0;
    o.hands = { l: HK([0.27, 0.98 + 0.03 * Math.abs(s), -0.18 * s + 0.04], null, [0.3, -0.3, -0.9]), r: HK([-0.27, 0.98 + 0.03 * Math.abs(s), 0.18 * s + 0.04], null, [-0.3, -0.3, -0.9]) };
    o.cycle = 1; return o; },
  // a run (fight scenes: to the target and back), weapon in hand. Runs on the spot; the scene moves the figure.
  // Built from how people run: each foot is on the ground for under 40% of the stride, so there is a moment with both
  // feet off the ground; the heel kicks up behind, then the knee drives forward; the hips are lowest as the body passes
  // over the planted foot. Arms swing from the shoulder with the elbows bent and close to the body, opposite to the legs;
  // the weapon hand swings less and the blade trails low and back. Leaning from the hips, head up.
  run(ms, sh, W) { const b = mvBody(), o = { rot: b.rot };
    const ph = ((ms / 660) % 1 + 1) % 1, TAU = Math.PI * 2, ST = 0.38;
    const foot = (q) => {   // q = this leg's phase: 0 = lands in front, ST = pushes off behind
      if (q < ST) { const u = q / ST; return [0.02, 0.27 - 0.6 * u, 4, 0, 0.25 * mseg(u, 0.7, 1)]; }
      const u = (q - ST) / (1 - ST), e = eIO(u);
      return [0.02, -0.33 + 0.6 * e, 4, 0.3 * Math.sin(Math.PI * Math.pow(u, 0.75)) + 0.02, 1.15 * Math.sin(Math.PI * Math.min(1, u * 1.7)) * (1 - u)];
    };
    o.feet = { l: foot(ph), r: foot((ph + 0.5) % 1) }; o.yaw = 0;
    o.hips = [0.012 * Math.cos(TAU * ph), -0.045 - 0.032 * Math.cos(2 * TAU * (ph - ST / 2)), 0.05];
    const swR = Math.cos(TAU * ph), swL = -swR;   // the right arm comes forward as the left foot lands
    b.add('pelvis', [1, 0, 0, 6], [0, 1, 0, 5 * swR]); b.bend(9); b.twist(-8 * swR); b.head(5 * swR, -11, 0);
    const main = W.hand === 'l' ? 'l' : 'r', other = main === 'l' ? 'r' : 'l', sgn = { l: 1, r: -1 };
    const arc = (sd, sw, amp) => { const t = (sw * amp + 1) / 2;   // hand on an arc beside the body: back by the hip, forward at the chest
      return [sgn[sd] * (0.2 - 0.03 * t), 1.455 - 0.4 + 0.15 * t + 0.03 * Math.sin(Math.PI * t), -0.2 + 0.44 * t]; };
    const pole = (sd) => [sgn[sd] * 0.18, -0.25, -0.95];
    const sw = { r: swR, l: swL };
    const free = (sd) => { const h = HK(arc(sd, sw[sd], 1), null, pole(sd)); h.closed = 1; return h; };
    const two = W.off != null && !W.dual && !W.both;
    o.hands = {};
    if (two) {   // a long weapon carried across the body in both hands, bobbing with the stride
      const bob = 0.02 * Math.cos(2 * TAU * ph);
      o.hands[main] = HK([sgn[main] * 0.1, 1.08 + bob, 0.28], [-sgn[main] * 0.55, 0.7, 0.45], pole(main), 12);
      const oh = HK([0, 0, 0], null, pole(other)); oh.on = W.off; o.hands[other] = oh;
      b.twist(4 * swR);
    } else {
      // the blade stands up out of the fist square to the forearm, so the wrist stays straight; a bow is carried upright
      const tip = (sd) => (W.cat === 'shot' ? [sgn[sd] * 0.1, 0.95, 0.25] : [sgn[sd] * 0.25, 1, -0.1]);
      const held = (sd) => { const h = HK(arc(sd, sw[sd], 0.6), tip(sd), pole(sd), 12); if (W.cat !== 'shot') h.perp = 1; return h; };
      o.hands[main] = held(main);
      o.hands[other] = W.dual || W.both ? held(other) : free(other);
    }
    o.cycle = 1; return o; },
  // on guard (fight scenes): the ready pose the weapon's first attack starts from, breathing, weapon in hand
  guard(ms, sh, W) {
    const first = (W.moves || []).find((m) => MOVES[m]) || 'walk', o = MOVES[first](0, sh, W);
    const p = (ms / 3200) * Math.PI * 2, s = Math.sin(p);
    o.hips = (o.hips || [0, 0, 0]).slice(); o.hips[1] += 0.006 * s - 0.004;
    for (const [bn, r] of [['spine_02', [1, 0, 0, 1.4 * s]], ['spine_03', [1, 0, 0, 1.0 * s]], ['Head', [0, 0, 1, 2.5 * Math.sin(p * 2 + 1)]]]) o.rot[bn] = (o.rot[bn] || []).concat([r]);
    o.cycle = 1; delete o.flash; return o; },
};

// ---------- playing a move
function mvWeapon() { return WEAPONS[MV.weapon] || WEAPONS.sword; }
function mvPlay(name) {
  if (state.pose !== 'stance') setPose('stance');
  MV.name = name; MV.t0 = performance.now(); MV.launch = null;
  mvSyncUI();
}
function mvStop() { MV.name = null; mvSyncUI(); }
function mvDur(name) { return MOVE_DUR[name] || MOVE_DUR[(Object.values(WEAPONS).find((w) => w.moves.includes(name)) || {}).cat] || 1700; }
// where the playing move is now: { name, ms, w } or null (w = how far the move has taken over from the stance)
function mvNow() {
  if (!MV.name) return null;
  const D = mvDur(MV.name), cyc = CYCLES.includes(MV.name);
  let ms, w = 1;
  if (typeof window.__moveMs === 'number') ms = window.__moveMs;
  else {
    const el = (performance.now() - MV.t0) * (MV.slow ? 0.25 : 1);
    if (cyc) { ms = el % D; w = sstep(el / 250); }
    else if (MV.loop) { ms = el % (D + 700); if (ms > D) { MV.launch = null; return null; } }
    else { ms = el; if (ms > D) { MV.name = null; mvSyncUI(); return null; } }
  }
  if (!cyc) w = sstep(ms / 150) * (1 - sstep((ms - (D - 260)) / 260));
  if (typeof window.__moveW === 'number') w = window.__moveW;   // fight bakes: the move fully on, no blend from the stance
  return { name: MV.name, ms, w, D };
}
function mvWeaponFor(name) {
  const W = mvWeapon();
  if (W.moves.includes(name) || ARMED_CYCLES.includes(name)) { if (!W.obj) W.obj = wObj('w_' + MV.weapon, W.make); return W; }
  return { n: '', cat: 'none', moves: [], off: 0 };
}
// one pose description -> bone targets with the legs solved (or plain rotations with legsFK)
function mvSolve(B, S, nm, sh) {
  const tq = targetsFor(B, withShape(S.rot, nm));
  const hb = B.bones[HIP];
  const hp = hb.p0.clone().add(new THREE.Vector3(...S.hips).applyQuaternion(hb.Qp.clone().invert()));
  if (S.legsFK) return { tq, hp };
  const R = restLegs(B), spread = 0.03 * Math.max(sh.weight, 0) + 0.018 * Math.max(sh.muscle, 0), T = {}, FQ = {};
  for (const sd of ['l', 'r']) {
    const [out, fwd, toe, lift = 0, pitch = 0] = S.feet[sd], sgn = sd === 'l' ? 1 : -1;
    T[sd] = R[sd].ankle.clone().add(new THREE.Vector3(sgn * (out + spread), lift + 0.12 * Math.sin(pitch), fwd));
    FQ[sd] = new THREE.Quaternion().setFromAxisAngle(Y_AXIS, THREE.MathUtils.degToRad((S.yaw || 0) + sgn * toe))
      .multiply(new THREE.Quaternion().setFromAxisAngle(X_AXIS, pitch)).multiply(R[sd].footQ);
  }
  // lower the hips until both legs reach their feet
  for (let it = 0; it < 4; it++) {
    let drop = 0;
    for (const sd of ['l', 'r']) {
      const f = legFK(B, tq, hp, sd), H = f.thigh.p, L = f.calf.p.distanceTo(H) + f.foot.p.distanceTo(f.calf.p);
      const d = H.distanceTo(T[sd]), max = L * 0.992;
      if (d > max) { const dy = H.y - T[sd].y, hz = Math.sqrt(Math.max(d * d - dy * dy, 0)); drop = Math.max(drop, dy - Math.sqrt(Math.max(max * max - hz * hz, 0.01))); }
    }
    if (drop < 1e-4) break;
    hp.add(new THREE.Vector3(0, -drop, 0).applyQuaternion(hb.Qp.clone().invert()));
  }
  for (const sd of ['l', 'r']) solveLeg(B, tq, hp, sd, T[sd], FQ[sd]);
  return { tq, hp };
}
const _rootQ = new THREE.Quaternion();
// called from tick() before the pose is written: the stance pose with the move blended over it
function mvTargets(B, T, stance) {
  const now = mvNow();
  const rootB = B.bones.root;
  if (!now) { B.mvPost = null; if (B.mvRooted) { rootB.bone.quaternion.copy(rootB.q0); rootB.bone.position.copy(rootB.p0); B.mvRooted = false; } return null; }
  const od = outfitDef(state.outfit);
  const sh = { weight: state.weight, muscle: state.muscle, female: B.tag === 'female', bulk: (od && od.bulk) || 0 };
  const W = mvWeaponFor(now.name);
  const S = MOVES[now.name](now.ms, sh, W);
  const w = now.w * (S.w == null ? 1 : S.w);
  // fingers: closed round a grip or in a fist, loose otherwise
  for (const sd of ['l', 'r']) { const h = S.hands && S.hands[sd]; if (!h) continue;
    const closed = !!(h.tip || h.on != null || h.closed);
    const fb = rotBuilder(); fb.fingers(sd, closed ? 80 : h.under ? 35 : 22, closed ? 0 : 0.3);
    if (closed) { const r = (d) => (sd === 'l' ? [0, 1, 0, d] : [0, -1, 0, d]); fb.add(`thumb_01_${sd}`, r(14)); fb.add(`thumb_02_${sd}`, r(30)); fb.add(`thumb_03_${sd}`, r(36)); }
    for (const [bn, rs] of Object.entries(fb.rot)) S.rot[bn] = (S.rot[bn] || []).concat(rs);
  }
  const M = mvSolve(B, S, 'move', sh);
  const tq = {};
  for (const n of Object.keys(B.bones)) tq[n] = stance.tq[n].clone().slerp(M.tq[n], w);
  const hp = stance.hp.clone().lerp(M.hp, w);
  // the root bone: tips the whole figure (knocked down)
  if (S.root) {
    const R = new THREE.Quaternion().setFromAxisAngle(X_AXIS, THREE.MathUtils.degToRad(S.root.deg * w));
    tq.root = R.multiply(rootB.q0);
    rootB.bone.position.copy(rootB.p0).add(new THREE.Vector3(...S.root.lift).multiplyScalar(w)); B.mvRooted = true;
  } else if (B.mvRooted) { rootB.bone.position.copy(rootB.p0); B.mvRooted = false; }
  B.mvPost = { S, w, W, now };
  return { tq, hp };
}

// ---------- after the height pass: arms and weapons in the final skeleton
const _v = () => new THREE.Vector3(), _q = () => new THREE.Quaternion();
const mPos = (m) => new THREE.Vector3().setFromMatrixPosition(m);
const mScale = (m) => { const e = m.elements; return new THREE.Vector3(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10])); };
const mQuat = (m) => { const p = _v(), q = _q(), s = _v(); m.decompose(p, q, s); return q; };
const _fm = new THREE.Matrix4();
function frameQ(d, h) {
  const x = d.clone().normalize(), y = h.clone().addScaledVector(x, -h.dot(x)).normalize(), z = x.clone().cross(y);
  return new THREE.Quaternion().setFromRotationMatrix(_fm.makeBasis(x, y, z));
}
function mvRest(B) {
  if (B.mvR) return B.mvR;
  const ix = (n) => B.hBones.findIndex((b) => b.name === n), rp = (n) => mPos(B.restW[ix(n)]), rq = (n) => mQuat(B.restW[ix(n)]);
  const R = { side: {}, i: {} };
  for (const sd of ['l', 'r']) {
    const u = rp('upperarm_' + sd), l = rp('lowerarm_' + sd), h = rp('hand_' + sd);
    const idx = rp('index_01_' + sd), pk = rp('pinky_01_' + sd), mid = rp('middle_01_' + sd);
    const Yg = idx.clone().sub(pk).normalize(), Zg = mid.clone().sub(h); Zg.addScaledVector(Yg, -Zg.dot(Yg)).normalize();
    const Xg = Yg.clone().cross(Zg);
    const Qg0 = new THREE.Quaternion().setFromRotationMatrix(_fm.makeBasis(Xg, Yg, Zg));
    const palm = idx.clone().add(pk).multiplyScalar(0.5).multiplyScalar(0.78).addScaledVector(h, 0.22); palm.y -= 0.03;
    const Qh0 = rq('hand_' + sd);
    const hi = ix('hand_' + sd), kids = [];
    B.hBones.forEach((b, i) => { let p = B.hParent[i]; while (p >= 0) { if (p === hi) { kids.push(i); break; } p = B.hParent[p]; } });
    R.side[sd] = { iu: ix('upperarm_' + sd), il: ix('lowerarm_' + sd), ih: hi, kids,
      Qu0: rq('upperarm_' + sd), Ql0: rq('lowerarm_' + sd), Qh0,
      Fu0i: frameQ(l.clone().sub(u), Y_AXIS).invert(), Fl0i: frameQ(h.clone().sub(l), Y_AXIS).invert(),
      Gq: Qh0.clone().invert().multiply(Qg0), GqI: Qg0.clone().invert().multiply(Qh0),
      gripL: palm.clone().sub(h).applyQuaternion(Qh0.clone().invert()), sh0: u, len0: u.distanceTo(l) + l.distanceTo(h),
      back: new THREE.Vector3(0, 1, 0).applyQuaternion(rq('lowerarm_' + sd).invert()) };
  }
  R.C = R.side.l.sh0.clone().add(R.side.r.sh0).multiplyScalar(0.5);
  R.A = (R.side.l.len0 + R.side.r.len0) / 2;
  R.rootQ0i = rq('root').invert(); R.iroot = ix('root');
  return (B.mvR = R);
}
// the rotation of a hand whose grip points along t, rolled toward e, with the handle canted across the palm
function gripQ(t, e, cantDeg) {
  const c = THREE.MathUtils.degToRad(cantDeg), Yg = t.clone().multiplyScalar(Math.cos(c)).addScaledVector(e, -Math.sin(c)).normalize();
  const Zg = t.clone().multiplyScalar(Math.sin(c)).addScaledVector(e, Math.cos(c)).normalize(), Xg = Yg.clone().cross(Zg);
  return new THREE.Quaternion().setFromRotationMatrix(_fm.makeBasis(Xg, Yg, Zg));
}
// solve one arm in the final skeleton. grip = the point the palm closes on; t = weapon direction or null; returns what it did
function mvArm(B, sd, grip, t, h, w, ctx) {
  const R = mvRest(B).side[sd], bones = B.hBones, sgn = sd === 'l' ? -1 : 1;
  const Mu = bones[R.iu].matrixWorld, Ml = bones[R.il].matrixWorld, Mh = bones[R.ih].matrixWorld;
  const S0 = mPos(Mu), E0 = mPos(Ml), H0 = mPos(Mh), su = mScale(Mu), sl = mScale(Ml), sh = mScale(Mh);
  const l1 = E0.distanceTo(S0), l2 = H0.distanceTo(E0), QhFK = mQuat(Mh);
  const gl = R.gripL.clone().multiply(sh);
  let pole = ctx.dir(h.pole || (sd === 'l' ? POLE_L : POLE_R)).normalize();
  if (w < 1) pole = E0.clone().sub(S0).addScaledVector(H0.clone().sub(S0), -0.5).normalize().lerp(pole, w).normalize();
  let f = grip.clone().sub(S0).normalize().addScaledVector(pole, 0.5).normalize(), Qh = null, e = null, E, Tc, d1, d2, hinge, Ql;
  const cant = h.cant == null ? 12 : h.cant, t0 = h.perp && t ? t.clone() : null;
  for (let pass = 0; pass < (t0 ? 5 : 3); pass++) {
    // h.perp: the weapon is held square to the forearm (a straight wrist), leaning toward t
    if (t0) { t = t0.clone().addScaledVector(f, -t0.dot(f)); if (t.length() < 0.2) t.copy(t0); t.normalize(); }
    if (t) {
      e = f.clone().addScaledVector(t, -f.dot(t));
      const hint = ctx.dir([0, -1, 0]); hint.addScaledVector(t, -hint.dot(t));
      if (e.length() < 0.35) e.addScaledVector(hint, 0.35 - e.length());
      e.normalize();
      if (h.e) { const ee = ctx.dir(h.e); ee.addScaledVector(t, -ee.dot(t)).normalize(); e.lerp(ee, h.eK == null ? 1 : h.eK).normalize(); }
      Qh = gripQ(t, e, cant).multiply(R.GqI);
    }
    let wrist = Qh ? grip.clone().sub(gl.clone().applyQuaternion(Qh)) : grip.clone().addScaledVector(f, -gl.length());
    if (w < 1) wrist = H0.clone().lerp(wrist, w);
    const dir = wrist.clone().sub(S0), len = dir.length(), d = Math.min(Math.max(len, Math.abs(l1 - l2) + 1e-3), (l1 + l2) * 0.999), n = dir.clone().normalize();
    const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), hgt = Math.sqrt(Math.max(l1 * l1 - a * a, 0));
    const pp = pole.clone().addScaledVector(n, -pole.dot(n)); if (pp.length() < 1e-3) pp.set(0, -1, 0).addScaledVector(n, n.y); pp.normalize();
    E = S0.clone().addScaledVector(n, a).addScaledVector(pp, hgt); Tc = S0.clone().addScaledVector(n, d);
    d1 = E.clone().sub(S0).normalize(); d2 = Tc.clone().sub(E).normalize();
    hinge = d1.clone().cross(d2); if (hinge.length() < 1e-4) hinge.copy(pp).cross(n); hinge.normalize().multiplyScalar(sgn);
    Ql = frameQ(d2, hinge).multiply(R.Fl0i).multiply(R.Ql0);
    if (!t) Qh = Ql.clone().multiply(R.Ql0.clone().invert()).multiply(R.Qh0);
    f = d2;
    ctx.miss[sd] = len - d;
  }
  if (w < 1) Qh = QhFK.clone().slerp(Qh, w);
  // the forearm takes the hand's turn about its own length (the rig has no twist bones)
  const carried = Ql.clone().multiply(R.Ql0.clone().invert()).multiply(R.Qh0);
  const dq = Qh.clone().multiply(carried.invert()), pr = d2.clone().multiplyScalar(dq.x * d2.x + dq.y * d2.y + dq.z * d2.z);
  const tw = new THREE.Quaternion(pr.x, pr.y, pr.z, dq.w); if (tw.lengthSq() > 1e-8) { tw.normalize(); Ql.premultiply(tw); }
  const Qu = frameQ(d1, hinge).multiply(R.Fu0i).multiply(R.Qu0);
  const old = Mh.clone().invert();
  Mu.compose(S0, Qu, su); Ml.compose(E, Ql, sl); Mh.compose(Tc, Qh, sh);
  const rel = Mh.clone().multiply(old);
  for (const i of R.kids) bones[i].matrixWorld.premultiply(rel);
  const fin = new THREE.Vector3(0, 0, 1).applyQuaternion(Qh.clone().multiply(R.Gq));
  ctx.wrist[sd] = Math.round(THREE.MathUtils.radToDeg(Math.acos(m01(fin.dot(d2)))));
  return { grip: Tc.clone().add(gl.clone().applyQuaternion(Qh)), Qh, t, e, R, S0, reach: (l1 + l2) * 0.985 + 0, gl: gl.length(), E, d2, Ql, l2 };
}
function mvPlace(o, pos, q, s) { o.matrix.compose(pos, q, new THREE.Vector3(s, s, s)); o.matrixWorld.copy(o.matrix); o.visible = true; o.traverse((c) => { if (c !== o) c.matrixWorldNeedsUpdate = true; }); o.updateMatrixWorld(true); }
function mvPost(B) {
  for (const o of Object.values(MV.objs)) o.visible = false;
  const P = B.mvPost;
  if (!P) { if (MV.flashed) mvFlash(B, 0, 0); return; }
  const { S, w, W, now } = P, R = mvRest(B), bones = B.hBones;
  const su = mPos(bones[R.side.l.iu].matrixWorld), sr = mPos(bones[R.side.r.iu].matrixWorld), C = su.clone().add(sr).multiplyScalar(0.5);
  const lenOf = (sd) => { const r = R.side[sd]; return mPos(bones[r.iu].matrixWorld).distanceTo(mPos(bones[r.il].matrixWorld)) + mPos(bones[r.il].matrixWorld).distanceTo(mPos(bones[r.ih].matrixWorld)); };
  const k = (lenOf('l') + lenOf('r')) / 2 / R.A;
  const rootQ = mQuat(bones[R.iroot].matrixWorld).multiply(R.rootQ0i);
  const ctx = { miss: {}, wrist: {},
    pt: (p) => new THREE.Vector3(p[0], p[1], p[2]).sub(R.C).multiplyScalar(k).applyQuaternion(rootQ).add(C),
    dir: (d) => new THREE.Vector3(d[0], d[1], d[2]).applyQuaternion(rootQ) };
  const hands = S.hands || {}, main = W.hand === 'l' ? 'l' : 'r', other = main === 'l' ? 'r' : 'l';
  const done = {};
  let wq = null, wpos = null;
  const armed = W.cat && W.cat !== 'none';
  const doHand = (sd) => {
    const h = hands[sd]; if (!h) return;
    let grip, t = null, hw = w * (h.w == null ? 1 : h.w);
    if (h.on != null || h.onW) {
      if (!wq) return;
      const r = R.side[sd], sp = mPos(bones[r.iu].matrixWorld), reach = lenOf(sd) * 0.97 + r.gripL.length() * 0.5;
      if (h.onW) grip = new THREE.Vector3(...h.onW).multiplyScalar(k).applyQuaternion(wq).add(wpos);
      else {
        // a second hand on the handle or shaft: where it is held if it can reach, else as near as it can get
        const tipW = new THREE.Vector3(0, 1, 0).applyQuaternion(wq);
        let y = h.on;
        for (let i = 0; i < 12; i++) { grip = wpos.clone().addScaledVector(tipW, y * k); if (grip.distanceTo(sp) <= reach || Math.abs(y) <= 0.14) break; y -= Math.sign(y) * 0.04; }
        t = tipW;
      }
    } else { grip = ctx.pt(h.p); if (h.tip) t = ctx.dir(h.tip).normalize(); }
    done[sd] = mvArm(B, sd, grip, t, h, hw, ctx);
  };
  doHand(main);
  // the weapon sits on the main hand
  const mh = done[main];
  const scl = k * Math.min(1, w * 1.6);
  if (armed && mh && mh.t) {
    const hs = hands[main];
    let tW = mh.t, eW = mh.e;
    if (hs.wtip) { tW = ctx.dir(hs.wtip).normalize(); eW = new THREE.Vector3(0, 1, 0); eW.addScaledVector(tW, -eW.dot(tW)); if (eW.length() < 0.1) eW.set(0, 0, 1); eW.normalize(); }
    // follow the solved hand (it may still be blending in from the stance)
    const Qg = mh.Qh.clone().multiply(mh.R.Gq);
    const cant = THREE.MathUtils.degToRad(hs.cant == null ? 12 : hs.cant);
    wq = hs.wtip ? new THREE.Quaternion().setFromRotationMatrix(_fm.makeBasis(tW.clone().cross(eW), tW, eW))
      : Qg.clone().multiply(new THREE.Quaternion().setFromAxisAngle(X_AXIS, cant));
    wpos = mh.grip;
    const obj = W.obj;
    if (obj.children[0].userData.set && S.wset) obj.children[0].userData.set(...S.wset);
    const u = S.fly && S.fly.kind === 'self' ? S.fly.u : 0;
    if (!S.gone) mvPlace(obj, wpos, wq, scl);
    else if (u > 0 && u < 1) {
      if (!MV.launch) MV.launch = { p: wpos.clone(), q: wq.clone() };
      const fwd = ctx.dir([0, 0, 1]), p = MV.launch.p.clone().addScaledVector(fwd, u * 7 * k); p.y += 0.25 * k * Math.sin(u * Math.PI) ;
      const spin = new THREE.Quaternion().setFromAxisAngle(ctx.dir(S.fly.flat ? [0, 1, 0] : [1, 0, 0]), u * S.fly.spin);
      const q0 = S.fly.spin ? MV.launch.q : new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), fwd);
      mvPlace(obj, p, spin.multiply(q0), k);
    }
    if (W.dual || W.both) MV.wq2 = true;
  }
  doHand(other);
  const oh = done[other];
  if (armed && (W.dual || W.both) && oh && oh.t) {
    const hs = hands[other], Qg = oh.Qh.clone().multiply(oh.R.Gq), cant = THREE.MathUtils.degToRad(hs.cant == null ? 12 : hs.cant);
    const o2 = wObj('w2_' + MV.weapon, W.make);
    mvPlace(o2, oh.grip, Qg.multiply(new THREE.Quaternion().setFromAxisAngle(X_AXIS, cant)), scl);
  }
  // a shield strapped to the left forearm
  if (S.shield && done.l) {
    const a = done.l, n = R.side.l.back.clone().applyQuaternion(a.Ql).normalize();
    const pos = a.E.clone().addScaledVector(a.d2, a.l2 * 0.62).addScaledVector(n, 0.05 * k);
    const q = new THREE.Quaternion().setFromRotationMatrix(_fm.makeBasis(a.d2.clone().cross(n).normalize(), a.d2, n));
    mvPlace(wObj('shield', wShield), pos, q, scl);
  }
  // what flies off: an arrow or quarrel, a sling stone, a bolt of magic
  if (S.fly && S.fly.kind !== 'self' && S.fly.u > 0 && S.fly.u < 1 && wq) {
    if (!MV.launch) { const off = S.fly.from === 'tip' ? [0, 1.06, 0] : S.fly.kind === 'stone' ? [0, 0.5, 0] : [0, 0.05, 0.3];
      MV.launch = { p: new THREE.Vector3(...off).multiplyScalar(k).applyQuaternion(wq).add(wpos) }; }
    const fwd = ctx.dir([0, 0, 1]), u = S.fly.u, p = MV.launch.p.clone().addScaledVector(fwd, u * 7 * k); p.y += (S.fly.h || 0) * k * Math.sin(u * Math.PI) - (S.fly.kind === 'orb' ? 0.25 * k * u : 0);
    const o = wObj('fx_' + S.fly.kind, S.fly.kind === 'arrow' ? wArrow : S.fly.kind === 'stone' ? wStone : wOrb);
    mvPlace(o, p, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), fwd), k);
  }
  if (!(S.fly && S.fly.u > 0)) MV.launch = null;
  mvFlash(B, S.flash ? S.flash[0] * w : 0, S.flash ? S.flash[1] : 0);
  MV.diag = { name: now.name, ms: Math.round(now.ms), miss: ctx.miss, wrist: ctx.wrist, k };
  window.__mv = MV.diag;
}
// a quick tint of the whole figure: red when hit, blue on a block
const _fc = new THREE.Color();
function mvFlash(B, kf, hex) {
  if (!kf && !MV.flashed) return;
  MV.flashed = kf > 0.001;
  _fc.setHex(hex || 0);
  B.root.traverse((o) => { if (!o.isMesh || !o.visible) return;
    for (const m of (Array.isArray(o.material) ? o.material : [o.material])) { if (!m || !m.emissive || m.emissiveMap) continue;
      if (m.userData.mvE == null) m.userData.mvE = m.emissive.getHex();
      if (MV.flashed) m.emissive.setHex(m.userData.mvE).lerp(_fc, kf * 0.3); else m.emissive.setHex(m.userData.mvE); } });
}

// ---------- the Moves tab
function mvSyncUI() {
  document.querySelectorAll('#move-row button, #react-row button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.move === MV.name)));
  const lb = document.getElementById('mv-loop'), sb = document.getElementById('mv-slow');
  if (lb) lb.setAttribute('aria-pressed', String(MV.loop)); if (sb) sb.setAttribute('aria-pressed', String(MV.slow));
}
function mvSetWeapon(id, play) {
  if (!WEAPONS[id]) id = 'sword';
  MV.weapon = id;
  const sel = document.getElementById('mv-weapon'); if (sel) sel.value = id;
  const row = document.getElementById('move-row');
  [...row.querySelectorAll('button')].forEach((b) => b.remove());
  const seen = new Set();
  for (const m of WEAPONS[id].moves) { if (seen.has(m)) continue; seen.add(m);
    const b = document.createElement('button'); b.textContent = MOVE_LABELS[m]; b.dataset.move = m; b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => (MV.name === m && !MV.loop ? mvStop() : mvPlay(m))); row.appendChild(b); }
  if (play || (MV.name && !REACTIONS.includes(MV.name))) mvPlay(WEAPONS[id].moves[0]); else mvSyncUI();
}
function buildMovesUI() {
  const sel = document.getElementById('mv-weapon');
  const groups = [['Close', (w) => w.cat === 'melee' && !w.dual], ['Two weapons', (w) => w.dual], ['From a distance', (w) => w.cat === 'shot'], ['Thrown', (w) => w.cat === 'thrown'], ['Magic', (w) => w.cat === 'magic']];
  for (const [label, test] of groups) { const og = document.createElement('optgroup'); og.label = label;
    for (const [id, w] of Object.entries(WEAPONS)) if (test(w)) { const op = document.createElement('option'); op.value = id; op.textContent = w.n; og.appendChild(op); }
    sel.appendChild(og); }
  sel.addEventListener('change', () => mvSetWeapon(sel.value, true));
  const rr = document.getElementById('react-row');
  for (const m of REACTIONS) { const b = document.createElement('button'); b.textContent = MOVE_LABELS[m]; b.dataset.move = m; b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => (MV.name === m ? mvStop() : mvPlay(m))); rr.appendChild(b); }
  document.getElementById('mv-loop').addEventListener('click', () => { MV.loop = !MV.loop; mvSyncUI(); });
  document.getElementById('mv-slow').addEventListener('click', () => { MV.slow = !MV.slow; if (MV.name) MV.t0 = performance.now(); mvSyncUI(); });
  document.getElementById('mv-stop').addEventListener('click', mvStop);
  mvSetWeapon(params.get('weapon') || 'sword', false);
  if (params.get('move')) { const m = params.get('move'); if (MOVES[m]) { if (!REACTIONS.includes(m)) { const id = WEAPONS[MV.weapon].moves.includes(m) ? MV.weapon : Object.keys(WEAPONS).find((x) => WEAPONS[x].moves.includes(m)); mvSetWeapon(id, false); } mvPlay(m); } }
  else if (state.tab === 'moves') mvPlay(WEAPONS[MV.weapon].moves[0]);
  window.__mvPlay = mvPlay; window.__mvWeapon = mvSetWeapon;
  // for the fight-scene export (fight-scenes/tools/bake-anim.js)
  window.__mvObjs = MV.objs; window.__mvDur = mvDur; window.__mvMoves = (id) => (WEAPONS[id] || WEAPONS.sword).moves;
  window.__mvCat = (id) => (WEAPONS[id] || WEAPONS.sword).cat; window.__mvHand = (id) => (WEAPONS[id] || WEAPONS.sword).hand || 'r';
}
/*END MOVES CODE*/
