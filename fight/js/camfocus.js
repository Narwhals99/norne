// Where the live fight's wide shot looks (Jack, 2026-12-15): at where the fight is, rather than always the whole floor.
//  - everyone standing (the taken-out lie where they fell) is in one zone, the others empty: that zone;
//  - four zones: the zone of whoever's turn it is;
//  - an attack being aimed: the zones of everyone who can be hit, and the attacker's;
//  - someone being moved, or a fight spread over every zone: the whole floor (null).
// focusZones gives the zone numbers to frame; zoneFrame the middle and the corners of the box round their ground.
import * as THREE from 'three';

export function focusZones({ zones, slots, cur, pick = [], aim = '' }) {
  if (zones < 2 || !slots.length || aim === 'move') return null;
  const all = (ks) => (ks.size >= zones ? null : [...ks].sort());
  const c = slots.find((s) => s.id === cur);
  if (pick.length) { const ks = new Set(slots.filter((s) => pick.includes(s.id)).map((s) => s.zone)); if (c) ks.add(c.zone); return all(ks); }
  const up = slots.filter((s) => !s.down), ks = new Set((up.length ? up : slots).map((s) => s.zone));
  if (ks.size === 1) return [...ks];
  if (zones === 4 && c) return [c.zone];
  return all(ks);
}

// the ground of some zones (from the zone grid, js/zones.js) and the fighters on it, 2 m up so heads stay in the picture
export function zoneFrame(Z, slots, ks) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let j = 0; j < Z.H; j++) for (let i = 0; i < Z.W; i++) if (ks.includes(Z.zone[j * Z.W + i])) {
    const x = Z.x0 + (i + 0.5) * Z.cell, z = Z.z0 + (j + 0.5) * Z.cell;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
  }
  for (const s of slots) if (ks.includes(s.zone)) { const P = s.F.root.position; x0 = Math.min(x0, P.x); x1 = Math.max(x1, P.x); z0 = Math.min(z0, P.z); z1 = Math.max(z1, P.z); }
  if (!(x1 >= x0)) return null;
  const e = Z.cell * 0.5 + 0.4; x0 -= e; x1 += e; z0 -= e; z1 += e;
  const pts = []; for (const x of [x0, x1]) for (const z of [z0, z1]) for (const y of [0, 2]) pts.push(new THREE.Vector3(x, y, z));
  return { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, pts };
}
