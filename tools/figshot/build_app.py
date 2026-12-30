"""tools/figshot/build_app.py <repo> [--check]: the character maker's Save also takes a full-body picture of the character
for the Equipment panel on the Inventory screen (Jack, 2026-12-14). Patches the checked-in maker/index.html in place and
can be re-run (it swaps its own /*FIG SHOT*/ block). Run it after the maker generator and its other steps, because
look_save.py rewrites lookSave().

What the picture is: the character from the front, the whole body, on a see-through ground, in the pose on screen when
Save is pressed. It is cropped to the body and kept small enough to ride on the character's card:
  shot = {src: JPEG data: address (colours), m: PNG data: address (the see-through edge as a mask), a: width / height,
          p: {head, chest, waist, handR, handL, back, hip, footR, footL: [x, y] from 0 to 1 on the picture}}
The spots come from the skeleton after the height pass, so the Equipment lines land on hands and feet of any race or
height. iPhones can't save WebP from a canvas, hence the JPEG + mask pair. The app (js/sync.js takeMakerLook) puts it
on the card as figShot; js/views.js invDoll draws it.
"""
import sys, os, re
repo = sys.argv[1]
check = '--check' in sys.argv
path = os.path.join(repo, 'maker', 'index.html')
s = open(path, encoding='utf-8').read()
orig = s

CODE = r'''/*FIG SHOT*/
// the full-body picture for the app's Equipment panel (tools/figshot/build_app.py)
function figShot() {
  try {
    if (!cur || !cur.hBones || !cur.hOut) return null;
    const W = 720, H = 1200, keep = { pr: renderer.getPixelRatio(), pos: camera.position.clone(), q: camera.quaternion.clone(),
      fov: camera.fov, ruler: ruler.visible, floor: floor.visible, clear: renderer.getClearAlpha(), bg: scene.background };
    renderer.setPixelRatio(1); renderer.setSize(W, H, false);
    camera.clearViewOffset(); camera.aspect = W / H; camera.fov = 22; camera.updateProjectionMatrix();
    // the whole 8 ft column from the front, so every height and race fits
    const top = 2.7, half = top / 2, t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const target = new THREE.Vector3(0, half - 0.04, 0), dist = half / t * 1.06;
    camera.position.set(0, target.y + 0.15, dist); camera.lookAt(target); camera.updateMatrixWorld();
    ruler.visible = false; floor.visible = false; scene.background = null; renderer.setClearColor(0x000000, 0);
    renderer.render(scene, camera);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(renderer.domElement, 0, 0, W, H);
    // spots: bones after the height pass (applyHeight leaves them in matrixWorld)
    const m4 = new THREE.Matrix4(), at = (name, dy) => { const b = cur.hBones.find((q) => q.name === name); if (!b) return null;
      const v = new THREE.Vector3().setFromMatrixPosition(b.matrixWorld); if (dy) v.y += dy; v.project(camera); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; };
    let crown = null;
    if (cur.topL && cur.iHead >= 0) { m4.fromArray(cur.hOut[cur.iHead]); const base = new THREE.Vector3().setFromMatrixPosition(m4), cr = cur.topL.clone().applyMatrix4(m4);
      const v = base.lerp(cr, 0.8); v.project(camera); crown = [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; }
    const mid = (a, b, k) => a && b ? [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k] : a || b;
    const P = { head: crown || at('Head', 0.1), chest: mid(at('spine_03'), at('spine_02'), 0.3), waist: at('spine_01'),
      handR: mid(at('hand_r'), at('middle_01_r'), 0.6), handL: mid(at('hand_l'), at('middle_01_l'), 0.6),
      back: mid(at('clavicle_l'), at('upperarm_l'), 0.75), hip: at('thigh_l'), footR: mid(at('foot_r'), at('ball_r'), 0.3), footL: mid(at('foot_l'), at('ball_l'), 0.3) };
    // put the view back as it was
    camera.fov = keep.fov; ruler.visible = keep.ruler; floor.visible = keep.floor; scene.background = keep.bg; renderer.setClearColor(0x000000, keep.clear);
    renderer.setPixelRatio(keep.pr); fitCamera(); camera.position.copy(keep.pos); camera.quaternion.copy(keep.q); camera.updateMatrixWorld();
    // crop to the body
    const d = x.getImageData(0, 0, W, H).data; let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y += 2) for (let i = 0; i < W; i += 2) if (d[(y * W + i) * 4 + 3] > 24) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return null;
    const pad = Math.round((y1 - y0) * 0.025); x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(W - 1, x1 + pad); y1 = Math.min(H - 1, y1 + pad);
    const cw = x1 - x0 + 1, ch = y1 - y0 + 1, k = Math.min(1, 640 / ch), ow = Math.round(cw * k), oh = Math.round(ch * k);
    // colours: JPEG over the figure's own edge colour (no dark fringe); edge: the alpha as a mask
    const col = document.createElement('canvas'); col.width = ow; col.height = oh; const cx = col.getContext('2d');
    cx.fillStyle = '#6b5a48'; cx.fillRect(0, 0, ow, oh); cx.drawImage(c, x0, y0, cw, ch, 0, 0, ow, oh);
    const msk = document.createElement('canvas'); msk.width = ow; msk.height = oh; const mx = msk.getContext('2d');
    mx.drawImage(c, x0, y0, cw, ch, 0, 0, ow, oh);
    const md = mx.getImageData(0, 0, ow, oh); for (let i = 0; i < md.data.length; i += 4) { md.data[i] = md.data[i + 1] = md.data[i + 2] = 0; const a = md.data[i + 3]; md.data[i + 3] = a < 8 ? 0 : a > 247 ? 255 : a; }
    mx.putImageData(md, 0, 0);
    let src = col.toDataURL('image/jpeg', 0.84); if (src.length > 110000) src = col.toDataURL('image/jpeg', 0.7);
    const m = msk.toDataURL('image/png');
    const rel = (q) => q ? [Math.round((q[0] - x0) / cw * 1e4) / 1e4, Math.round((q[1] - y0) / ch * 1e4) / 1e4] : null;
    const p = {}; for (const [kk, q] of Object.entries(P)) { const r = rel(q); if (r) p[kk] = r; }
    return { src, m, a: Math.round(cw / ch * 1e4) / 1e4, p };
  } catch (e) { console.warn('figShot', e); try { fitCamera(); } catch (e2) {} return null; }
}
/*END FIG SHOT*/
'''

if '/*FIG SHOT*/' in s:
    s = re.sub(r'/\*FIG SHOT\*/.*?/\*END FIG SHOT\*/\n', lambda m: CODE, s, flags=re.S)
else:
    anchor = '/*END LOOK SAVE*/\n'
    assert s.count(anchor) == 1, 'LOOK SAVE block missing: run the maker generator first'
    s = s.replace(anchor, anchor + CODE, 1)

old = "localStorage.setItem('norne-maker-out', JSON.stringify({ cid: LOOK_IN.cid, look, t: Date.now() }));"
new = "localStorage.setItem('norne-maker-out', JSON.stringify({ cid: LOOK_IN.cid, look, shot: figShot(), t: Date.now() }));"
if new not in s and "const look = lookGet(), shot = LOOK_IN.cid.startsWith('npc:') ? null : figShot();" not in s:
    assert s.count(old) == 1, 'lookSave() changed: update tools/figshot/build_app.py'
    s = s.replace(old, new, 1)
old = "lookGet, lookSave, lookDirty, get cur()"
if 'lookDirty, figShot, get cur()' not in s:
    assert s.count(old) == 1
    s = s.replace(old, 'lookGet, lookSave, lookDirty, figShot, get cur()', 1)

if check:
    print('up to date' if s == orig else 'maker/index.html needs tools/figshot/build_app.py'); sys.exit(0 if s == orig else 1)
open(path, 'w', encoding='utf-8').write(s)
print('ok' if s != orig else 'already up to date')
