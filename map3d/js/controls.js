// Camera: drag to move, wheel or pinch to zoom, two-finger twist or right-drag to turn and tilt. No buttons needed.
import * as THREE from '../vendor/three.module.min.js';
import { clamp, lerp } from './util.js';

export function makeRig(canvas, W, camera, onTap) {
  const NEAR = 3.4, RAD = Math.PI / 180;
  let far = 400, vw = 1, vh = 1;
  const goal = { x: W.w / 2, z: W.h / 2, dist: 1e9, yaw: 0, tilt: 0 };
  const cur = { ...goal, ty: 0 };
  let rate = 10, moved = true;
  const vel = { x: 0, z: 0 };
  const ray = new THREE.Vector3(), tmp = new THREE.Vector3();

  const basePitch = (d) => lerp(36, 66, clamp(Math.log(d / NEAR) / Math.log(far / NEAR), 0, 1) ** 0.8);
  const pitchOf = (s) => clamp(basePitch(s.dist) + s.tilt, 12, 86) * RAD;

  function apply() {
    const el = pitchOf(cur), c = Math.cos(el);
    camera.position.set(cur.x + cur.dist * Math.sin(cur.yaw) * c, cur.ty + cur.dist * Math.sin(el), cur.z + cur.dist * Math.cos(cur.yaw) * c);
    camera.up.set(0, 1, 0);
    camera.lookAt(cur.x, cur.ty, cur.z);
    camera.near = Math.max(0.05, cur.dist * 0.04); camera.far = cur.dist * 14 + 900;
    camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
    const u = W.u;
    u.uCam.value.copy(camera.position);
    u.uZ.value = 2 * cur.dist * Math.tan(camera.fov * RAD / 2) / vh;
    u.uFog.value.set(cur.dist * 1.7, cur.dist * lerp(4.2, 9, Math.sin(el) ** 2) + 30);   // a low view fades into haze sooner, as a real horizon does
  }
  // where a screen point meets the ground (a level plane through the point being looked at)
  function ground(px, py, out) {
    ray.set(px / vw * 2 - 1, -(py / vh * 2 - 1), 0.5).unproject(camera).sub(camera.position);
    const t = ray.y < -1e-5 ? (cur.ty - camera.position.y) / ray.y : 1e5;
    return out.copy(camera.position).addScaledVector(ray, Math.min(t, 1e5));
  }
  const homeAt = { x: W.w / 2, z: W.h / 2 };
  function limit(s) {
    s.dist = clamp(s.dist, NEAR, far);
    const k = 1 - (s.dist / far) ** 1.4;
    s.x = clamp(s.x, lerp(homeAt.x, 0, k) - 2, lerp(homeAt.x, W.w, k) + 2);
    s.z = clamp(s.z, lerp(homeAt.z, 0, k) - 2, lerp(homeAt.z, W.h, k) + 2);
    s.tilt = clamp(s.tilt, 12 - basePitch(s.dist), 86 - basePitch(s.dist));
  }
  function snap() { cur.x = goal.x; cur.z = goal.z; cur.dist = goal.dist; cur.yaw = goal.yaw; cur.tilt = goal.tilt; moved = true; apply(); }
  function resize(w, h) {
    vw = w; vh = h;
    const asp = w / h;
    camera.aspect = asp; camera.fov = asp >= 1 ? 32 : 2 * Math.atan(Math.tan(16 * RAD) / asp ** 0.6) / RAD;
    const wasFar = goal.dist >= far * 0.98, keep = { ...cur };
    // the farthest view is the one that just holds the whole sheet: search for it, since the tilt makes the near edge wider
    const m = asp < 0.8 ? 3 : 9, corners = [[-m, -m], [W.w + m, -m], [-m, W.h + m], [W.w + m, W.h + m]];
    const fit = (d) => {
      far = d; cur.dist = d; cur.yaw = 0; cur.tilt = 0; cur.ty = 0; cur.x = homeAt.x; let lo = 0, hi = 0, wide = 0;
      for (let it = 0; it < 4; it++) {
        cur.z = homeAt.z; apply(); lo = 9; hi = -9; wide = 0;
        for (const c of corners) { tmp.set(c[0], 0, c[1]).project(camera); lo = Math.min(lo, tmp.y); hi = Math.max(hi, tmp.y); wide = Math.max(wide, Math.abs(tmp.x)); }
        homeAt.z += (lo + hi) / 2 * -d * Math.tan(camera.fov * RAD / 2) / Math.sin(pitchOf(cur));     // slide until the sheet sits in the middle
      }
      return Math.max(wide, (hi - lo) / 2);
    };
    let a = 60, b = 6000;
    for (let i = 0; i < 22; i++) { const d = Math.sqrt(a * b); if (fit(d) > 0.985) a = d; else b = d; }
    fit(b); far = b;
    Object.assign(cur, keep);
    if (wasFar || goal.dist > far) { goal.dist = far; goal.x = homeAt.x; goal.z = homeAt.z; }
    limit(goal); snap();
  }
  function zoomAt(px, py, f, smooth) {
    const before = goal.dist; goal.dist = clamp(goal.dist * f, NEAR, far); f = goal.dist / before;
    const g = ground(px, py, tmp);
    if (smooth) { goal.x = g.x + (goal.x - g.x) * f; goal.z = g.z + (goal.z - g.z) * f; limit(goal); rate = 10; return; }
    const gx = g.x, gz = g.z;
    cur.dist = goal.dist; apply(); ground(px, py, tmp);
    goal.x = cur.x += gx - tmp.x; goal.z = cur.z += gz - tmp.z; limit(goal); snap();
  }

  // ---- pointers -----------------------------------------------------------------------------------------------------------
  const pts = new Map(); let grab = null, turning = false, twist = 0, lastPinch = null, downAt = 0, downPos = null, travel = 0, lastTap = 0, lastMove = 0;
  /* Two fingers: a pinch zooms and nothing else. The map turns only once the fingers clearly go round each other.
     two: '' not yet told apart, 'zoom', 'turn'. twist: the angle turned since base (radians), base: the finger distance
     it is measured from. A pinch moves the fingers apart far more than round, so each stretch of pinch starts the count
     again; a twist has to pile up TURN_AT with the fingers hardly moving apart (more, TURN_LATE, after a pinch began),
     and at least ARC pixels of travel, since fingers close together swing through big angles on a wobble. */
  const TURN_AT = 0.26, TURN_LATE = 0.5, ARC = 20;
  let two = '', base = 0;
  const pos = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  function pinchState() {
    const [a, b] = [...pts.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y), a: Math.atan2(b.y - a.y, b.x - a.x), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
  }
  canvas.addEventListener('pointerdown', (e) => {
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* not a live pointer */ }
    const p = pos(e); pts.set(e.pointerId, p);
    vel.x = vel.z = 0; goal.x = cur.x; goal.z = cur.z; goal.dist = cur.dist;
    if (pts.size === 1) {
      downAt = e.timeStamp; downPos = p; travel = 0;
      turning = e.button === 2 || e.shiftKey || e.ctrlKey;
      grab = turning ? null : ground(p.x, p.y, new THREE.Vector3());
    } else if (pts.size === 2) { lastPinch = pinchState(); twist = 0; two = ''; base = lastPinch.d; grab = null; travel = 99; }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) return;
    const p = pos(e), old = pts.get(e.pointerId); pts.set(e.pointerId, p);
    const now = e.timeStamp, dt = Math.max(1, now - lastMove) / 1000; lastMove = now;
    if (pts.size === 1) {
      travel += Math.hypot(p.x - old.x, p.y - old.y);
      if (turning) { goal.yaw = cur.yaw -= (p.x - old.x) * 0.006; goal.tilt = cur.tilt += (p.y - old.y) * 0.25; limit(goal); cur.tilt = goal.tilt; moved = true; apply(); return; }
      if (!grab) return;
      const g = ground(p.x, p.y, tmp), dx = grab.x - g.x, dz = grab.z - g.z;
      goal.x = cur.x + dx; goal.z = cur.z + dz; limit(goal);
      vel.x = lerp(vel.x, (goal.x - cur.x) / dt, 0.5); vel.z = lerp(vel.z, (goal.z - cur.z) / dt, 0.5);
      cur.x = goal.x; cur.z = goal.z; moved = true; apply();
    } else if (pts.size === 2 && lastPinch) {
      const s = pinchState();
      const g0 = ground(lastPinch.mx, lastPinch.my, new THREE.Vector3());
      let da = s.a - lastPinch.a; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
      twist += da;
      goal.dist = cur.dist = clamp(cur.dist * lastPinch.d / Math.max(s.d, 1), NEAR, far);
      if (two !== 'turn') {
        const arc = Math.abs(twist) * (s.d + base) / 4, pull = Math.abs(s.d - base) / 2;        // each finger's way round, and apart
        if (Math.abs(twist) > (two ? TURN_LATE : TURN_AT) && arc > ARC && arc > pull * 1.6) two = 'turn';
        else if (pull > Math.max(22, base * 0.14)) { two = 'zoom'; twist = 0; base = s.d; }
      } else goal.yaw = cur.yaw += da;               // the map goes round with the fingers: the ground under them stays under them
      apply();
      const g1 = ground(s.mx, s.my, tmp);
      goal.x = cur.x += g0.x - g1.x; goal.z = cur.z += g0.z - g1.z; limit(goal); cur.x = goal.x; cur.z = goal.z;
      lastPinch = s; moved = true; apply();
    }
  });
  const up = (e) => {
    if (!pts.has(e.pointerId)) return;
    const p = pts.get(e.pointerId); pts.delete(e.pointerId);
    if (pts.size === 1) { const q = [...pts.values()][0]; grab = ground(q.x, q.y, new THREE.Vector3()); lastPinch = null; return; }
    lastPinch = null; grab = null;
    const now = e.timeStamp;                                         // when the finger really lifted, however busy the page is
    if (now - lastMove > 90) vel.x = vel.z = 0;
    if (travel < 7 && now - downAt < 600 && !turning) {
      vel.x = vel.z = 0;
      if (onTap && onTap(p.x, p.y)) { lastTap = 0; return; }
      if (now - lastTap < 380) { zoomAt(p.x, p.y, 0.5, true); lastTap = 0; } else lastTap = now;
    }
    turning = false;
  };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault(); const p = pos(e);
    const d = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY;
    zoomAt(p.x, p.y, Math.exp(clamp(d, -240, 240) * (e.ctrlKey ? 0.010 : 0.0016)), true);
  }, { passive: false });
  canvas.addEventListener('keydown', (e) => {
    const stepW = W.u.uZ.value * Math.min(vw, vh) * 0.22, c = Math.cos(goal.yaw), s = Math.sin(goal.yaw);
    const move = (dx, dz) => { goal.x += dx * c + dz * s; goal.z += -dx * s + dz * c; };
    const k = e.key; rate = 8;
    if (k === 'ArrowLeft') move(-stepW, 0); else if (k === 'ArrowRight') move(stepW, 0);
    else if (k === 'ArrowUp') move(0, -stepW); else if (k === 'ArrowDown') move(0, stepW);
    else if (k === '+' || k === '=') goal.dist *= 0.7; else if (k === '-' || k === '_') goal.dist /= 0.7;
    else if (k === 'q' || k === 'Q') goal.yaw += 0.26; else if (k === 'e' || k === 'E') goal.yaw -= 0.26;
    else if (k === 'Home') home(); else return;
    e.preventDefault(); limit(goal);
  });

  function update(dt) {
    if (!pts.size && (Math.abs(vel.x) + Math.abs(vel.z)) > 1e-4) {             // glide on after a flick
      goal.x += vel.x * dt; goal.z += vel.z * dt; limit(goal); cur.x = goal.x; cur.z = goal.z;
      const f = Math.exp(-dt * 4.5); vel.x *= f; vel.z *= f; moved = true;
      if (Math.abs(vel.x) + Math.abs(vel.z) < W.u.uZ.value * 4) vel.x = vel.z = 0;
    }
    const k = 1 - Math.exp(-dt * rate);
    const dd = goal.dist - cur.dist, dx = goal.x - cur.x, dz = goal.z - cur.z, dy = goal.yaw - cur.yaw, dtl = goal.tilt - cur.tilt;
    if (Math.abs(dd) > cur.dist * 1e-4 || Math.abs(dx) + Math.abs(dz) > cur.dist * 1e-4 || Math.abs(dy) > 1e-4 || Math.abs(dtl) > 1e-3) {
      cur.dist += dd * k; cur.x += dx * k; cur.z += dz * k; cur.yaw += dy * k; cur.tilt += dtl * k; moved = true;
    }
    const ty = Math.max(0, W.heightAt(cur.x, cur.z)) * clamp(1.6 - cur.dist / 60, 0, 1);
    if (Math.abs(ty - cur.ty) > 1e-3) { cur.ty += (ty - cur.ty) * (1 - Math.exp(-dt * 5)); moved = true; }
    const was = moved; moved = false;
    if (was) apply();
    return was;
  }
  function flyTo(x, z, dist) { goal.x = x; goal.z = z; if (dist) goal.dist = dist; limit(goal); rate = 3.2; vel.x = vel.z = 0; }
  function home() { goal.x = homeAt.x; goal.z = homeAt.z; goal.dist = far; goal.yaw = Math.round(cur.yaw / (2 * Math.PI)) * 2 * Math.PI; goal.tilt = 0; rate = 3.2; }
  function north() { goal.yaw = Math.round(cur.yaw / (2 * Math.PI)) * 2 * Math.PI; goal.tilt = 0; rate = 5; }
  return { update, resize, flyTo, home, north, zoomAt, cur, goal, snap, dbg: () => ({ pts: pts.size, lastTap, travel, downAt, turning }), get far() { return far; }, NEAR, set(o) { Object.assign(goal, o); limit(goal); snap(); } };
}
