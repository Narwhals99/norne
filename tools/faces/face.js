// The 18 human faces (tools/faces/README.md). Each face-<id>.glb is a finished head: skin, eyes and lashes, with the
// moods, the body's own Weight / Muscle shapes and an elf shape as morphs. face-<id>.webp holds the skin's pigment (RGB,
// multiplied over the chosen skin colour) and the brows (alpha, 0 = hair); face-<id>-relief.webp the fine relief (RG) and gloss (B).
const portraitBrow = {value: new THREE.Color()};
const isElven = (race) => race === 'elf' || race === 'half-elf';
function elvenFamily(shape) {   // the race being drawn, also while one race glides into the next
  for (const race of ['elf', 'half-elf']) if (shape.face === raceDef(race).face) return race;
  return null;
}
// ---- eyes: one picture per eye colour, laid over the front of the eyeball
const irisMaps = new Map();
function portraitIris(swatch) {
  if (irisMaps.has(swatch)) return irisMaps.get(swatch);
  const N = 384, px = new Uint8Array(N * N * 4), col = new THREE.Color(swatch).toArray();
  const {sin, exp, hypot, atan2, pow, round, min, max} = Math, G = (x, w) => exp(-x * x / (w * w)), S = smooth;
  const enc = (x) => round(255 * min(1, max(0, 1.055 * pow(max(.0032, x), 1 / 2.4) - .055)));
  const R = .465;               // iris radius over the eyeball's
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i + .5) / N * 2 - 1, y = (j + .5) / N * 2 - 1, r = hypot(x, y) / R, a = atan2(y, x), k = 4 * (j * N + i);
    const iris = S(1.035, .955, r), pupil = S(.36, .42, r);
    const fib = 1 + .20 * sin(47 * a + 3 * sin(5 * a)) * S(.35, .6, r) + .13 * sin(83 * a + 5 * r) + .09 * sin(29 * a - 7 * r);
    const collar = G(r - .53 - .03 * sin(23 * a), .13), limb = 1 - .80 * S(.76, 1.0, r);
    const lit = (.92 - .55 * y) * limb * fib;           // light gathers low in the iris, opposite the key light
    const vein = G(sin(9 * a + 4 * r), .05) * S(1.3, 2.1, r) * .10;
    for (let c = 0; c < 3; c++) {
      const white = [.52, .485, .46][c] * (1 - (vein + .16 * S(1.25, 2.1, r)) * [.25, .9, .9][c]);
      const base = (col[c] * 1.25 + .014) * lit + collar * [.075, .045, .012][c];
      px[k + c] = enc(white * (1 - iris) + max(.002, base) * iris * pupil + .0025 * iris);
    }
    px[k + 3] = 255;
  }
  const tex = new THREE.DataTexture(px, N, N);
  tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = true; tex.anisotropy = 4;
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.needsUpdate = true;
  irisMaps.set(swatch, tex);
  return tex;
}
function eyeMaterial(mt) {
  mt.vertexColors = true; mt.roughness = .16; mt.metalness = 0; mt.color.set(0xffffff);
  mt.onBeforeCompile = (sh) => {
    // the wet front of the eye: a soft window of light, up and to the key light's side, that stays put as the camera moves
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
      vec2 q = vMapUv * 2. - 1.;
      float win = smoothstep(.105, .055, length((q - vec2(-.155, .175)) * vec2(1., .82))) * .85 + smoothstep(.06, .02, length(q - vec2(.17, -.19))) * .16;
      outgoingLight += win * vColor.r * vec3(1., .99, .96);
      #include <opaque_fragment>`);
  };
  mt.customProgramCacheKey = () => 'norneEye2';
}
// ---- lashes: one strip of tapering, curving hairs (upper row in the top half, lower row under it)
let lashMap;
function lashTexture() {
  if (lashMap) return lashMap;
  const W = 512, H = 128, a = new Float32Array(W * H);
  let seed = 7; const rnd = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
  for (const [y0, n, wide] of [[0, 58, 2.5], [64, 30, .9]]) for (let h = 0; h < n; h++) {
    const u0 = (h + .5 + (rnd() - .5) * .8) / n, len = .68 + .32 * rnd(), lean = (u0 - .42) * .16 + (rnd() - .5) * .05;
    for (let s = 0; s <= 1; s += .012) {
      const x = (u0 + lean * s * s) * W, y = y0 + 1 + s * len * 61, w = wide * (1 - .8 * s) + .3;
      for (let i = Math.floor(x - 4); i <= x + 4; i++) for (let j = Math.floor(y - 1); j <= y + 1; j++) {
        if (i < 0 || i >= W || j < y0 || j >= y0 + 64) continue;
        a[j * W + i] = Math.max(a[j * W + i], Math.min(1, Math.max(0, w + .5 - Math.abs(i + .5 - x))));
      }
    }
  }
  for (let j = 0; j < 31; j++) for (let i = 0; i < W; i++) a[j * W + i] = Math.max(a[j * W + i], smooth(34, 26, j) * smooth(0, .16, i / W));   // the upper lash line, fading towards the nose
  const px = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) { px[4 * i] = px[4 * i + 1] = px[4 * i + 2] = 255; px[4 * i + 3] = 255 * a[i]; }
  lashMap = new THREE.DataTexture(px, W, H);
  lashMap.generateMipmaps = true; lashMap.magFilter = THREE.LinearFilter; lashMap.minFilter = THREE.LinearMipmapLinearFilter; lashMap.anisotropy = 4; lashMap.needsUpdate = true;
  return lashMap;
}
// ---- skin
function skinMaterial(mt, map, relief) {
  mt.map = map; mt.normalMap = relief || null; mt.vertexColors = true;
  mt.transparent = false; mt.alphaTest = 0;
  mt.userData.portrait = true;
  mt.userData.humanWeight = { value: 0 };
  mt.onBeforeCompile = (sh) => {
    sh.uniforms.portraitBrow = portraitBrow;
    sh.uniforms.humanWeight = mt.userData.humanWeight;
    let f = 'uniform vec3 portraitBrow;\nuniform float humanWeight;\n' + sh.fragmentShader;
    f = f.replace('#include <map_fragment>', `
      vec4 pigmentFace = texture2D(map, vMapUv);
      vec3 tone = pigmentFace.rgb * 1.25;
      vec3 richer = max(tone * .66, 1. + (tone - 1.) * vec3(1.58, 1.37, 1.34));
      diffuseColor.rgb *= mix(tone, richer, humanWeight);
      pigmentFace.a *= 1. - humanWeight * .52 * (1. - pigmentFace.a);`);
    // shadow in the folds of the face is warm: light that gets through skin comes out red
    f = f.replace('#include <color_fragment>', `
      vec3 fold = pow(vColor, vec3(.62, .95, 1.05));
      const vec3 lum = vec3(.3, .6, .1);
      vec3 browHair = mix(min(portraitBrow, diffuseColor.rgb * .38), portraitBrow, smoothstep(1.2, 2., dot(portraitBrow, lum) / dot(diffuseColor.rgb, lum)));   // dark brows still read on dark skin
      diffuseColor.rgb = mix(browHair * (.62 + .38 * vColor.r), diffuseColor.rgb, pigmentFace.a) * fold;`);
    if (mt.alphaMap) f = f.replace('#include <alphamap_fragment>',
      'float whiskerCover = texture2D(alphaMap, vMapUv).r;\ndiffuseColor.rgb = mix(diffuseColor.rgb, portraitBrow * (.46 + .46 * diffuseColor.rgb), whiskerCover);');
    f = f.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular *= vColor.r * vColor.r;');   // no shine inside the lips and folds
    if (mt.normalMap) {
      f = f.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * texture2D(normalMap, vNormalMapUv).b / .62;');
      f = f.replace('#include <normal_fragment_maps>', `
        vec3 mapN = vec3(texture2D(normalMap, vNormalMapUv).xy * 2. - 1., 0.);
        mapN.z = sqrt(max(0., 1. - dot(mapN.xy, mapN.xy)));
        mapN.xy *= normalScale * (1. - .24 * humanWeight);
        normal = normalize(tbn * mapN);`);
    }
    f = f.replace('#include <lights_physical_fragment>', 'roughnessFactor *= 1. - .27 * humanWeight;\n#include <lights_physical_fragment>');
    sh.fragmentShader = f;
  };
  mt.customProgramCacheKey = () => 'norneFace' + (mt.normalMap ? 'R' : '') + (mt.alphaMap ? 'W' : '');
  mt.needsUpdate = true;
}
// one colour per vertex for the fighters recorded from this maker (tools/figbake), which carry no pictures
const srgb8 = (c) => c.convertLinearToSRGB().toArray().map((v) => Math.round(255 * Math.min(1, Math.max(0, v))));
function bakeColours(mt, map) {
  mt.userData.bakeColour = (g) => {
    const U = g.attributes.uv, A = g.attributes.color;
    let w, h, d;
    if (mt.name === 'PortraitEye') ({ data: d, width: w, height: h } = mt.map.image);
    else {
      const im = map.image, cv = document.createElement('canvas'); w = cv.width = 256; h = cv.height = 192;
      const cx = cv.getContext('2d', { willReadFrequently: true });
      cx.drawImage(im, 0, 0, w, h); d = cx.getImageData(0, 0, w, h).data;
    }
    return (k) => {
      const i = 4 * (Math.min(h - 1, Math.max(0, Math.floor(U.getY(k) * h))) * w + Math.min(w - 1, Math.max(0, Math.floor(U.getX(k) * w))));
      const c = new THREE.Color().setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, THREE.SRGBColorSpace), ao = A ? A.getX(k) : 1;
      if (mt.name === 'Skin') c.multiplyScalar(1.25).multiply(mt.color).lerp(portraitBrow.value, d[i + 3] < 8 ? 1 : 1 - d[i + 3] / 255);
      return srgb8(c.multiplyScalar(.45 + .55 * ao));
    };
  };
}
async function sculptPortrait(B, ms, fd) {
  const [map, relief] = await Promise.all([getTex('assets/face-' + fd.id + '.webp', true), B.lod ? null : getTex('assets/face-' + fd.id + '-relief.webp', false)]);
  for (const m of ms) {
    const mt = m.material, g = m.geometry, d = m.morphTargetDictionary || {};
    // the elf shape is worked into the race step (elvenTarget), not blended on the GPU
    if ('Elf' in d) {
      const n = d.Elf;
      m.userData.elf = g.morphAttributes.position[n];
      for (const k of ['position', 'normal']) if (g.morphAttributes[k]) g.morphAttributes[k] = g.morphAttributes[k].filter((_, i) => i !== n);
      m.updateMorphTargets();
      m.morphTargetDictionary = Object.fromEntries(Object.entries(d).filter(([k]) => k !== 'Elf').map(([k, i]) => [k, i > n ? i - 1 : i]));
      m.morphTargetInfluences = Object.keys(m.morphTargetDictionary).map(() => 0);
      if (!g.morphAttributes.position.length) { delete g.morphAttributes.position; delete g.morphAttributes.normal; }
    }
    if (mt.name === 'Skin') {
      m.userData.humanProfile = HUMAN_PROFILES[fd.id];
      skinMaterial(mt, map, relief); bakeColours(mt, map);
    }
    else if (mt.name === 'PortraitEye') { eyeMaterial(mt); bakeColours(mt); }
    else if (mt.name === 'Lash') {
      mt.map = lashTexture(); mt.side = THREE.DoubleSide; mt.roughness = .8;
      mt.alphaTest = .3; mt.alphaToCoverage = !!GFX.aa;
      m.castShadow = false;
    }
    tint(mt);
  }
  if (B.tag === 'male') beardCage(B, ms.find((m) => m.userData.skin), fd.id);
}
// The elf share of the race shape, added to the race step's rest-space moves (the ears come from the race itself).
function elvenInto(B, m, race, dw, weld) {
  const L = floatMesh(B, m).L, a = m.userData.elf, k = race === 'elf' ? 1 : .55;
  const seen = new Uint8Array(dw.length / 3);
  for (let i = 0; i < weld.length; i++) {
    if (seen[weld[i]]) continue;
    seen[weld[i]] = 1;   // vertices that share a spot move it once; added, so the race's pointed ears stay
    const w = 3 * weld[i], x = a.getX(i) * k, y = a.getY(i) * k, z = a.getZ(i) * k;
    dw[w] += L[0] * x + L[3] * y + L[6] * z; dw[w + 1] += L[1] * x + L[4] * y + L[7] * z; dw[w + 2] += L[2] * x + L[5] * y + L[8] * z;
  }
}
// ---- beards hang on the maker's old head (1,442 / 1,042 vertices). The cage is that head laid over the new face:
// each of its vertices sits at a fixed spot of the texture layout, so it follows every face, mood and race.
const CAGE_UV = /*CAGE*/{};
function beardCage(B, m, id) {
  const uv = CAGE_UV[B.lod ? 'lod' : 'full']; if (!uv || !m) return;
  const q = b64arr(uv, Uint16Array), g = m.geometry, U = g.attributes.uv, I = g.index.array, n = q.length / 2;
  const tri = new Uint32Array(3 * n), bary = new Float32Array(3 * n), best = new Float32Array(n).fill(-1e9);
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2], ax = U.getX(a), ay = U.getY(a), bx = U.getX(b), by = U.getY(b), cx = U.getX(c), cy = U.getY(c);
    const D = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); if (Math.abs(D) < 1e-9) continue;
    const x0 = Math.min(ax, bx, cx) - .004, x1 = Math.max(ax, bx, cx) + .004, y0 = Math.min(ay, by, cy) - .004, y1 = Math.max(ay, by, cy) + .004;
    for (let i = 0; i < n; i++) {
      const x = q[2 * i] / 65535, y = q[2 * i + 1] / 65535;
      if (x < x0 || x > x1 || y < y0 || y > y1) continue;
      const w1 = ((x - ax) * (cy - ay) - (y - ay) * (cx - ax)) / D, w2 = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / D, w0 = 1 - w1 - w2, s = Math.min(w0, w1, w2);
      if (s > best[i]) { best[i] = s; tri.set([a, b, c], 3 * i); const z = [w0, w1, w2].map((v) => Math.max(0, v)), sum = z[0] + z[1] + z[2]; bary.set(z.map((v) => v / sum), 3 * i); }
    }
  }
  // in the old head's own space, on its own bones: the beard files' offsets are measured there
  const old = B.parts[B.headPart], M = floatMesh(B, old).M.clone().invert().multiply(floatMesh(B, m).M), e = M.elements;
  const e0 = Math.hypot(...new THREE.Vector3().setFromMatrixColumn(floatMesh(B, old).M.clone().invert(), 0).toArray());   // metres to the old head's units
  const mix = (A, w) => {
    const r = new Float32Array(3 * n);
    for (let i = 0; i < n; i++) {
      let x = 0, y = 0, z = 0;
      for (let k = 0; k < 3; k++) { const v = tri[3 * i + k], q = bary[3 * i + k]; x += q * A.getX(v); y += q * A.getY(v); z += q * A.getZ(v); }
      for (let c = 0; c < 3; c++) r[3 * i + c] = e[c] * x + e[4 + c] * y + e[8 + c] * z + w * e[12 + c];
    }
    return new THREE.BufferAttribute(r, 3);
  };
  // a hair's breadth off the skin, so no face pokes through its beard
  const point = new THREE.Vector3(), rest = floatMesh(B, old).M;
  const lift = b64arr(CAGE_UV[B.lod ? 'lodLift' : 'fullLift'], Uint8Array), raise = (r) => {
    const N = mix(g.attributes.normal, 0).array;
    const weight = m.userData.own.userData.humanWeight.value;
    for (let i = 0; i < n; i++) {
      // The coarser cage bridges the stronger chin planes. Give it up to
      // 2.2 mm extra clearance there, fading out before the mouth and neck.
      let gap = lift[i] / 60000;
      if (weight) {
        const p = point.fromBufferAttribute(r,i).applyMatrix4(rest);
        gap += .0022 * weight * smooth(1.624,1.609,p.y) * smooth(.05,.084,p.z) * smooth(.048,.024,Math.abs(p.x));
      }
      if (!gap) continue;
      const l = Math.hypot(N[3 * i], N[3 * i + 1], N[3 * i + 2]) || 1, h = gap * e0;
      for (let c = 0; c < 3; c++) r.array[3 * i + c] += N[3 * i + c] / l * h;
    }
    return r;
  };
  // the face's own bone weights, on the old head's bones
  const bone = new Map(old.skeleton.bones.map((b, i) => [b.name, i])), to = m.skeleton.bones.map((b) => bone.get(b.name) ?? 0);
  const si = new Uint16Array(4 * n), sw = new Float32Array(4 * n), JI = g.attributes.skinIndex, JW = g.attributes.skinWeight;
  for (let i = 0; i < n; i++) {
    const acc = new Map();
    for (let k = 0; k < 3; k++) for (let j = 0; j < 4; j++) {
      const v = tri[3 * i + k], w = JW.getComponent(v, j) * bary[3 * i + k], b = to[JI.getComponent(v, j)];
      if (w > 0) acc.set(b, (acc.get(b) || 0) + w);
    }
    [...acc].sort((a, b) => b[1] - a[1]).slice(0, 4).forEach(([b, w], j) => { si[4 * i + j] = b; sw[4 * i + j] = w; });
  }
  const c = new THREE.BufferGeometry();
  c.setAttribute('position', raise(mix(g.attributes.position, 1)));
  c.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); c.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  c.morphAttributes.position = (g.morphAttributes.position || []).map((A) => { const b = mix(A, 0); b.name = A.name; return b; });
  c.userData.shapeKey = g.userData.shapeKey;
  m.userData.cage = { geometry: c, morphTargetDictionary: m.morphTargetDictionary, uuid: m.uuid, parent: old.parent, position: old.position, quaternion: old.quaternion, scale: old.scale,
    bindMode: old.bindMode, skeleton: old.skeleton, bindMatrix: old.bindMatrix, get visible() { return m.visible; },
    follow() { if (c.userData.shapeKey === g.userData.shapeKey) return; c.userData.shapeKey = g.userData.shapeKey; c.attributes.position.array.set(raise(mix(g.attributes.position, 1)).array); } };
}
