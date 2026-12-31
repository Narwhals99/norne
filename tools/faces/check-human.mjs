// Run from the repo root with node tools/faces/check-human.mjs.
import { sandbox, js } from './harness.mjs';

async function checkHumanFaces() {
  const assert = (ok, msg) => { if (!ok) throw Error(msg); };
  const cast = JSON.parse(readFileSync('tools/faces/cast.json', 'utf8'));
  const totals = { heads: 0, moods: 0, sharedRaceHeads: 0, triangles: 0, maxSeamShiftM: 0 };
  const vec = () => new THREE.Vector3();
  const same = (a, b) => a.length === b.length && a.every((v, i) => Object.is(v, b[i]));
  const meshes = id => cur.faces[id].filter(m => !m.userData.grid);
  function snapshot(id) {
    return meshes(id).map(m => {
      floatMesh(cur, m); // dequantize both versions before comparing
      const { position, normal, color } = m.geometry.attributes;
      assert(position.array.every(Number.isFinite) && normal.array.every(Number.isFinite), id + ' nonfinite geometry');
      const colours = color ? Array.from({length: color.count}, (_,i) => [color.getX(i),color.getY(i),color.getZ(i)]).flat() : [];
      const weight = m.userData.own.userData.humanWeight?.value || 0;
      assert(colours.every(Number.isFinite), id + ' nonfinite skin colour');
      assert(weight === Number(!!m.userData.skin && state.race === 'human' && humanPortraits), id + ' stale shading');
      return { p: position.array.slice(), n: normal.array.slice(), colours };
    });
  }
  function match(id, expected, label) {
    const got = snapshot(id);
    assert(expected.length === got.length && got.every(({ p, n, colours }, i) =>
      same(p, expected[i].p) && same(n, expected[i].n) && same(colours, expected[i].colours)),
      label + ' changed positions, normals or colours');
  }
  function toggle(enabled) {
    setHumanPortraits(enabled);
    tick(); tick();
    assert(humanPortraits === enabled, 'portrait toggle failed');
  }
  async function race(id) {
    await setRace(id);
    tick(); tick(); // instant mode still eases the previous race out before applying the new one
    assert(state.race === id, 'failed to switch to ' + id);
  }

  // Weld UV splits, then select the open boundary below the nose. The two
  // remaining open loops belong to the eyes, which must not count as a collar.
  function checkSculpt(head, original, revised, label) {
    const { nw, tris, weld, pos } = restMesh(cur, head);
    const counts = new Map();
    for (let i = 0; i < tris.length; i += 3) for (let k = 0; k < 3; k++) {
      const a = weld[tris[i + k]], b = weld[tris[i + (k + 1) % 3]];
      const key = Math.min(a, b) * nw + Math.max(a, b);
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    const ring = new Set();
    for (const [key, count] of counts) if (count === 1) {
      for (const w of [Math.floor(key / nw), key % nw]) if (pos[3*w + 1] < FACE_FRAME[cur.tag].o[1]) ring.add(w);
    }
    assert(ring.size === 36, label + ' unexpected neck ring size ' + ring.size);
    const { M } = floatMesh(cur, head);
    const before = Array.from(weld, (_, i) => vec().fromArray(original, 3*i).applyMatrix4(M));
    const after = Array.from(weld, (_, i) => vec().fromArray(revised, 3*i).applyMatrix4(M));
    for (let i = 0; i < weld.length; i++) if (ring.has(weld[i])) {
      const shift = before[i].distanceTo(after[i]);
      assert(shift <= 1e-6, label + ' collar moved ' + shift + ' m');
      totals.maxSeamShiftM = Math.max(totals.maxSeamShiftM, shift);
    }
    const u = vec(), v = vec(), oldNormal = vec(), newNormal = vec();
    for (let t = 0; t < tris.length; t += 3) {
      const a = tris[t], b = tris[t + 1], c = tris[t + 2];
      const normal = (p, out) => out.crossVectors(u.subVectors(p[b], p[a]), v.subVectors(p[c], p[a]));
      normal(before, oldNormal);
      if (oldNormal.length() < 2e-7) continue; // skip sub-0.1 mm² slivers in the original
      normal(after, newNormal);
      assert(oldNormal.dot(newNormal) > 0, label + ' flipped or collapsed triangle ' + t / 3);
      totals.triangles++;
    }
  }

  raceSkinsInit();
  state.race = 'human';
  state.outfit = state.beard = 'none';
  state.hairStyle = { male: 'none', female: 'none' };
  for (const tag of ['male', 'female']) for (const lod of [false, true]) {
    const ids = cast.filter(c => c.body === tag).map(c => c.id);
    assert(ids.length === 9 && same(ids, faceDefs(tag).map(c => c.id)), tag + ' face IDs changed');
    await showBody(tag, lod);
    assert(cur.tag === tag && cur.lod === lod, 'wrong rig or detail');
    for (const id of ids) {
      const label = id + (lod ? ' light' : ' full');
      toggle(false);
      await setFace(id);
      tick(); tick();
      const saved = lookGet(), original = snapshot(id);
      const i = meshes(id).findIndex(m => m.userData.skin), head = meshes(id)[i];
      assert(head.visible && saved.face === id && saved.body === tag && saved.race === 'human', label + ' selection');
      assert(same(original[i].p, floatMesh(cur, head).p), label + ' baseline differs from asset');
      toggle(true);
      const revised = snapshot(id);
      assert(!same(original[i].p, revised[i].p), label + ' no human sculpt applied');
      checkSculpt(head, original[i].p, revised[i].p, label);
      for (const [mood] of MOODS) {
        setMood(mood, true); tick();
        const vertex = vec();
        for (const m of meshes(id)) {
          m.skeleton.update();
          for (let k = 0; k < m.geometry.attributes.position.count; k++) {
            m.getVertexPosition(k, vertex);
            assert(Number.isFinite(vertex.lengthSq()), label + ' ' + mood + ' nonfinite posed vertex');
          }
        }
        totals.moods++;
      }
      setMood('', true);
      toggle(false);
      match(id, original, label + ' baseline restore');
      toggle(true);
      await race('goblin');
      assert(lookGet().face === id && !same(snapshot(id)[i].p, revised[i].p), label + ' goblin switch');
      await race('human');
      match(id, revised, label + ' human restore');
      assert(JSON.stringify(lookGet()) === JSON.stringify(saved), label + ' changed saved look');
      totals.heads++;
    }

    // Every race sharing these assets must render exactly the same head,
    // lashes and eyes with the pass on and off. All nine faces are now loaded.
    for (const { id: family } of RACES.filter(r => r.id !== 'human' && !r.heads)) {
      toggle(false);
      await race(family);
      const expected = ids.map(snapshot);
      toggle(true);
      ids.forEach((id, i) => match(id, expected[i], family + ' ' + id + ' after toggle'));
      await race('human');
      await race(family);
      for (const [i, id] of ids.entries()) {
        await setFace(id); tick();
        assert(lookGet().face === id && lookGet().race === family, family + ' lost selected ' + id);
        match(id, expected[i], family + ' ' + id);
        totals.sharedRaceHeads++;
      }
      await race('human');
    }
  }
  return totals;
}

const Engine = Object.getPrototypeOf(async () => {}).constructor;
const run = new Engine(...Object.keys(sandbox), js + '\nreturn (' + checkHumanFaces.toString() + ')();');
console.log(await run(...Object.values(sandbox)));
