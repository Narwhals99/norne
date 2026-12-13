// Facial hair clipped close to the skin. Sample in the same bind-pose space
// as the skin pigment so the lip boundary follows the face and its expressions.
const whiskers = new Map();
function stubbleMask(id) {
  if (whiskers.has(id)) return whiskers.get(id);
  const {mouth,width:w} = portraitProfiles[id];
  const W=768,H=832,a=new Uint8Array(W*H);
  const G=(x,r)=>Math.exp(-x*x/(r*r)), S=smooth, M=Math;
  let seed=3723;
  const random=()=>((seed=M.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let i=0;i<W;i++){
    const x=M.abs((i+.5)/4-96),u=M.min(1,x/w),t=u*(mouth.length-1),k=M.min(mouth.length-2,M.floor(t));
    const line=mouth[k]+(t-k)*(mouth[k+1]-mouth[k]);
    const upper=(5.65+.89*G(x-6.2,3.7)-.66*G(x,3.5))*(1-u**1.93)**.85;
    const lower=7.18*(1-u*u)**.93;
    for(let j=0;j<439;j++){
      const y=(j+.5)/4-88,dy=y-line;
      const shade=S(-8,-35,y-.53*(x-32))*S(19,45,x)*S(75,60,x);
      const chin=S(-8,-27,dy)*S(62,33,x);
      const moustache=G(dy-10.3,6)*S(w+7,w-9,x)*(.54+.46*S(1,6,x));
      const accent=G(x,8.5)*G(dy+12,6);
      const rim=dy>0?dy-upper:-dy-lower;
      const edge=S(.55,5.4,M.hypot(M.max(0,x-w),M.max(0,rim)));
      const mask=M.min(1,shade+chin+.98*moustache+accent*.78)*edge*S(-85,-67,y);
      const tilt=M.sin(x*.84+y*.22)+M.sin(.4*x-.78*y);
      const c=mask*(.13+.22*random()+.016*tilt+.52*random()**7);
      a[j*W+i]=M.round(255*c);
    }
  }
  const map=new THREE.DataTexture(a,W,H,THREE.RedFormat);
  map.magFilter=THREE.LinearFilter;map.minFilter=THREE.LinearMipmapLinearFilter;
  map.generateMipmaps=true;map.needsUpdate=true;
  whiskers.set(id,map);
  return map;
}
function setPortraitStubble(B) {
  const id=state.face[B.tag];
  const mt=B.faces[id]?.find(m=>m.userData.skin)?.userData.own;
  if(!mt?.userData.portrait || B.tag!=='male')return false;
  const map=state.beard==='stubble'?stubbleMask(id):null;
  if(mt.alphaMap!==map){
    mt.alphaMap=map;
    mt.needsUpdate=true;
  }
  return !!map;
}

