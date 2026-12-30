// No origin-wide input or output slot. The parent validates this launch before
// storing the handoff and reports any failure without dropping the open editor.
let submitting = false;
function lookSave() {
  if (!LOOK_IN?.cid || !LOOK_IN.launchId || !window.__viewer || submitting || loading.size || failed.size) return false;
  submitting = true;
  const look = lookGet(), shot = LOOK_IN.cid.startsWith('npc:') ? null : figShot();
  parent.postMessage({maker:'save', launchId:LOOK_IN.launchId, cid:LOOK_IN.cid, look, shot}, location.origin);
  return true;
}
