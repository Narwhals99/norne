// Facial hair clipped close to the skin: one coverage picture in the faces' shared texture layout.
function setPortraitStubble(B) {
  const mt = B.faces[state.face[B.tag]]?.find((m) => m.userData.skin)?.userData.own;
  if (!mt?.userData.portrait || B.tag !== 'male') return false;
  const on = state.beard === 'stubble';
  mt.userData.stubble = on;
  if (on && !mt.alphaMap) getTex('assets/face-stubble.webp', false).then((t) => { if (mt.userData.stubble) { mt.alphaMap = t; mt.needsUpdate = true; } });
  else if (!on && mt.alphaMap) { mt.alphaMap = null; mt.needsUpdate = true; }
  return on;
}
