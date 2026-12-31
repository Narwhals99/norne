// Human faces, study 01. Only the human race uses these offsets. The original
// mesh stays in floatMesh, including the old elf target, equipment and moods.
// Full character models use the new surface. The Low preset keeps its old cost.
const HUMAN_SHAPE = { human: true, face: [] };
let humanPortraits = GFX.models > 0;
function setHumanPortraits(on) { humanPortraits = !!on; }
async function startFaceReview() {
  const { review } = await import('../tools/faces/review.js');
  window.__bakeHold = window.__instant = true;
  window.__time = 0;
  controls.enabled = false;
  review({
    viewer: window.__viewer, renderer, camera, canvas, faceDefs, skins: SKINS, moods: MOODS,
    centre: () => headFrame(cur).centre,
    draw(on) {
      setHumanPortraits(on);
      raceStep(cur, 1);
      tick();
    },
    textures: () => Promise.all(Object.values(texCache)),
  });
}

// Each row describes one silhouette in millimetres. Positive chin length
// lengthens the face, bony cheeks stand forward and fullness rounds the lower
// cheek. The last four values shape lip corners and skin. No random identity.
//                    jaw chin long  ledge arch  full  bridge tip   nose lip  grin skew heat weather
const HUMAN_PROFILES = {
  'hero':           [ 8,   5,  -2,    3,   3,  -1.5,   1.8, -1,    1,  2,  1.8,  .7, .95, .42],
  'lad':            [-2,  -2,  -4,   -1,   1,   4,    -2,    2.5, -1,  1,  2.3, -.5, 1.2, .10],
  'sunny':          [ 3,   3,  -3,    1,   3,   3.5,  -1,    1,    2,  3,  3.1,  .9, .85, .25],
  'noble':          [-3,  -3,  -1,    3,   2,  -2,     3,   -2,   -1,  1,   .7, -.8, .65, .18],
  'stern-veteran':  [ 8,   6,   2,    3,   3,  -2.5,   2,   -1.5,  2,  1,  -.6, -.6, .93, .88],
  'grizzled-elder': [ 3,   2,   1,    2,   1,   1,     3,   -3,    2, -1,  1.4,  .4, 1.1, 1.0],
  'brawler':        [10,   7,  -4,    4,   4,   2,    -2,    2,    3,  2,   .3,-1.3, 1.1, .85],
  'hawk-noble':     [-4,  -2,   3,    4,   4,  -3.5,   4,   -4,    0,  0,  -.3,  .7, .72, .70],
  'md-scoundrel':   [ 1,   0,   1,    2,   4,  -2.5,   1,    1,    0,  2,   .7, 1.4, .95, .58],
  'fc-rose':        [-3,  -2,  -2,    1,   2,   2,    -1.5,  1.5, -1,  2,  2.1, -.5, 1.2, .08],
  'fc-bright':      [ 3,   2,  -4,    0,   1,   4,    -2,    2,    0,  1,  2.5,  .6, 1.2, .12],
  'fc-heroine':     [ 6,   4,   1,    3,   4,  -1.5,   2,   -1,    1,  2,   .9, -.6, .95, .37],
  'fc-gentle':      [ 1,  -2,  -1,    1,   2,   3.5,  -2,    1,    1,  1,  1.8,  .4, .95, .08],
  'fc-spark':       [-4,  -3,  -2,    2,   3,   2,    -2,    3,   -1,  2,  1.7, 1.1, 1.2, .20],
  'fc-warden':      [ 1,   1,   1,    2,   4,  -1,    -1,    0,    2,  3,   .6, -.6, .91, .23],
  'fc-matron':      [ 6,   4,   0,    2,   2,   4,     1,   -2,    1,  1,  -.6,  .5, 1.2, .82],
  'fc-veteran':     [ 5,   4,   1,    3,   4,  -2,     2,   -1,    1,  1,   .1,-1.0, .98, .78],
  'fc-inquisitor':  [-5,  -3,   2,    2,   4,  -3,     3,   -3,   -1,  1,   .5,  .8, .68, .45],
};

function humanSculpt(B, m, R, dw) {
  const [jaw, chin, length, ledge, arch, full, bridge, tip, nose, lip, grin, skew, heat, weather] = m.userData.humanProfile;
  const male = B.tag === 'male', eyeY = male ? 1700.5 : 1655;
  const { pos, weld, nw } = R, hue = new Float32Array(nw * 3);
  const G = (v, r) => Math.exp(-(v*v)/(r*r));
  for (let i = 0; i < nw; ++i) {
    const k = 3*i, sx = pos[k]*1000, x = Math.abs(sx), side = Math.sign(sx);
    // Use the same brush positions for both rigs, measured from the eye line.
    const y = (eyeY - pos[k+1]*1000) * (male ? 1 : 1.085), z = pos[k+2]*1000 + (male ? 0 : 8);
    const front = smooth(4, 50, z), f = smooth(-65,-32,y)*smooth(123,97,y);
    const cheek = G(x-43,21)*G(y-26+.32*(x-43),14);
    const hollow = G(x-46,17)*G(y-49+.65*(x-46),19);
    const jawLine = G(y-74+.54*(x-44),33)*smooth(20,50,x)*smooth(79,58,x);
    const chinPad = G(y-97,18)*G(x,29);
    const brow = G(y+15+.13*(x-26),9)*G(x-24,26);
    const bridgePlane = G(x,9)*G(y-15,22);
    const noseEnd = G(x,15)*G(y-37,11);
    const mouth = G(y-66,13);
    const corner = mouth*G(x-26,12);
    // Keep the eyeball, eyelash roots and the rim of both lids together.
    const free = smooth(0,1,Math.hypot((x-31)/20,y/11)-.94);
    const mask = f*free*smooth(male ? 26 : 32,56,z);
    const hinge = jawLine*smooth(0,34,z)*smooth(24,64,y)*smooth(109,89,y)*.90;
    const narrow = smooth(0,22,x);
    const dx = chinPad*chin*narrow + arch*cheek*.36*smooth(68,45,x) + full*hollow*.50
      + nose*G(x-14,7)*G(y-40,10) + (lip*.8+grin*.4)*corner;
    const dy = length*G(y-102,27)*G(x,46) - tip*noseEnd
      - (grin+side*skew)*corner - .6*arch*cheek + brow*(male ? 1.5 : .55);
    const dz = ledge*chinPad + arch*cheek*.75 + full*hollow*.64 + bridge*bridgePlane
      + (.42*bridge-.3*tip)*noseEnd + mouth*G(x,21)*lip - (1+grin*.45)*corner
      + brow*(male ? 3.6 : 1.9) - G(y-81,6)*G(x,17)*.9;
    dw[k]   = .001*side*(mask*dx + jaw*hinge);
    dw[k+1] = -.001*dy*mask;
    dw[k+2] = .001*dz*mask;

    // Paint in rest space so the planes and flush follow the expression.
    const lids = G(x-31,21)*G(y+4,11), tired = G(x-28,18)*G(y-11,6);
    const temples = G(x-62,19)*G(y+9,43);
    const lips = mouth*G(x,23);
    const lowerLid = G(x-30,15)*G(y-5,3.2);
    const flush = heat*(.47*cheek+.38*noseEnd+.17*G(y-23,11)*G(x,44));
    const shade = .105*hollow+.10*temples+.12*G(y-83,9)*G(x,23)+.18*lids+.13*corner
      + weather*(.23*tired+.14*hollow+.14*G(x-7,4)*G(y+20,14));
    const light = .095*lowerLid+.15*cheek+.12*bridgePlane+.14*brow+.10*chinPad+.10*G(y+37,24)*G(x,33);
    const cool = (male ? .09+.14*weather : .025)*smooth(48,85,y)*(1-lips);
    const w = front*f;
    hue[k] = 1+w*(light-.85*shade+.09*flush-.64*cool);
    hue[k+1] = 1+w*(light-shade-.23*flush-.07*lips-.42*cool);
    hue[k+2] = 1+w*(light-.87*shade-.16*flush-.03*lips-.04*cool+.03*temples);
  }
  if (B.lod) preserveThinFaces(R, dw);
  const g = m.geometry, original = g.attributes.color;
  const paint = new Float32Array(3*weld.length);
  for (let i=0; i<weld.length; i++) {
    for (let c=0; c<3; c++) {
      const tone = Math.max(.2,hue[3*weld[i]+c]);
      paint[3*i+c] = original.getX(i)*Math.pow(tone,1/[.62,.95,1.05][c]);
    }
  }
  g.userData.humanColours = { original, painted: new THREE.BufferAttribute(paint,3) };
}

// Decimation leaves a few thin cheeks and lip triangles. If the projected
// area drops below 25%, move the apex and opposite edge apart.
// Repeat for adjacent triangles. Fixed vertices (neck, lids) never move.
function preserveThinFaces({ pos, tris, weld }, offsets) {
  const point = () => new THREE.Vector3();
  const a=point(), b=point(), c=point(), axis=point(), normal=point(), gradient=point();
  for (let pass=0; pass<5; pass++) {
    let corrections = 0;
    for (let t=0; t<tris.length; t+=3) {
      let i=3*weld[tris[t]], j=3*weld[tris[t+1]], k=3*weld[tris[t+2]];
      const ab = a.fromArray(pos,i).distanceToSquared(b.fromArray(pos,j));
      const ac = a.distanceToSquared(c.fromArray(pos,k)), bc = b.distanceToSquared(c);
      if (ac>ab && ac>bc) [j,k]=[k,j];
      else if (bc>ab) [i,k]=[k,i];
      if (!offsets[k] && !offsets[k+1] && !offsets[k+2]) continue;
      axis.fromArray(pos,j).sub(a.fromArray(pos,i));
      normal.crossVectors(axis,c.fromArray(pos,k).sub(a));
      const area = normal.length();
      if (area<1e-10) continue;
      a.fromArray(offsets,i);
      axis.add(b.fromArray(offsets,j).sub(a));
      c.add(b.fromArray(offsets,k).sub(a));
      gradient.crossVectors(normal.normalize(),axis);
      const projected = c.dot(gradient);
      if (projected >= area*.25) continue;
      const free = q => offsets[q] || offsets[q+1] || offsets[q+2];
      const spread = free(i) && free(j);
      gradient.multiplyScalar((area*.5-projected)/gradient.lengthSq());
      b.fromArray(offsets,k).addScaledVector(gradient,spread ? .65 : 1).toArray(offsets,k);
      if (spread) {
        b.fromArray(offsets,i).addScaledVector(gradient,-.35).toArray(offsets,i);
        b.fromArray(offsets,j).addScaledVector(gradient,-.35).toArray(offsets,j);
      }
      corrections++;
    }
    if (!corrections) break;
  }
}

function humanTint(m, amount) {
  const g = m.geometry, palette = g.userData.humanColours;
  if (!palette) return;
  const { original, painted } = palette;
  if (amount === 0 || amount === 1) {
    g.setAttribute('color', amount ? painted : original);
  } else {
    const mix = palette.mix ||= new THREE.BufferAttribute(new Float32Array(painted.array.length),3);
    for (let i=0; i<original.count; i++) {
      const ao = original.getX(i);
      for (let j=3*i; j<3*i+3; j++) mix.array[j] = ao + (painted.array[j]-ao)*amount;
    }
    mix.needsUpdate = true;
    g.setAttribute('color', mix);
  }
  m.userData.own.userData.humanWeight.value = amount;
}
