// Two portrait families on the maker's existing expression and beard topology.
// shapeOf retains the race's face array as it eases out, even when state.race
// already points at the next race. Follow the shape actually being drawn.
const isElven = race => race==='elf' || race==='half-elf';
function elvenFamily(shape) {
  for (const race of ['elf','half-elf']) if (shape.face===raceDef(race).face) return race;
  return null;
}
const elvenMap = (race,id) => 'assets/portrait-'+race+'-'+id+'.webp';
function syncPortraitSkin(){
  const id=state.face[cur.tag];
  const mt=cur.faces[id]?.find(m=>m.userData.skin)?.userData.own;
  if (!mt?.userData.baseMap) return;
  const race=state.race;
  if (mt.userData.finish===race) return;
  mt.userData.finish=race;
  mt.userData.earStrength.value=race==='elf'?1:race==='half-elf'?.6:0;
  mt.map=mt.userData.baseMap;
  if (!isElven(race)) return;
  getTex(elvenMap(race,id),true).then(map=>{
    if(mt.userData.finish===race) mt.map=map;
  }).catch(err=>{delete mt.userData.finish;console.error(err);});
}

// The inner lining is a separate island of triangles with a split edge.
// Its projected UVs overlap the lip pigment. Mask that island so no bright
// strip of skin shows through the contact line, including during smiles.
function portraitMouthMask(R,F,marks) {
  const parent=Int32Array.from({length:R.n},(_,i)=>i);
  function root(i){
    while(parent[i]!==i)i=parent[i]=parent[parent[i]];
    return i;
  }
  const tri=R.tris;
  for(let i=0;i<tri.length;i+=3){
    const a=root(tri[i]);
    parent[root(tri[i+1])]=a;
    parent[root(tri[i+2])]=a;
  }
  const outside=new Set();
  for(let i=0;i<R.n;i++){
    const k=3*R.weld[i],x=1000*R.pos[k]/F.s[0];
    const y=1000*(R.pos[k+1]-F.o[1])/F.s[1],z=1000*(R.pos[k+2]-F.o[2])/F.s[2];
    if(Math.abs(x)>marks.width+6 || Math.abs(y-marks.mouth[0])>16 || z< -61 || z> -9)
      outside.add(root(i));
  }
  return new THREE.BufferAttribute(Float32Array.from(parent,i=>outside.has(root(i))?0:1),1);
}

// Project in the deformed bind pose so the fold follows the swept rim
// and never repeats on the back of the head or moves during a head turn.
function portraitEars(mt,sh) {
  sh.uniforms.earFrame=mt.userData.earFrame;
  sh.uniforms.earStrength=mt.userData.earStrength;
  sh.vertexShader='uniform mat4 earFrame;\nvarying vec3 vEar;\nattribute float mouthInside;\nvarying float vInside;\n'+
    sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvInside = mouthInside;\nvEar = (earFrame * vec4(position,1.0)).xyz;');
  sh.fragmentShader='uniform float earStrength;\nvarying vec3 vEar;\nvarying float vInside;\n'+
    sh.fragmentShader.replace('#include <color_fragment>', `
    #include <color_fragment>
    if (earStrength > 0.0 && vInside > .5) diffuseColor.rgb *= vec3(.085,.034,.028);
    float ex = abs(vEar.x);
    if (earStrength > 0.0 && ex > 75.0 && vEar.z < -108.0) {
      float h = vEar.y;
      float s = (ex-79.0)*0.58 - (vEar.z+122.0)*0.42;
      float m = smoothstep(76.0,84.5,ex) * smoothstep(-9.0,11.0,h)
              * (1.0-smoothstep(85.0,92.0,h));
      float d = 43.0 + (earStrength>0.8 ? 0.94 : 0.91)*s - h;
      float groove = (d-9.5-0.9*sin(s*0.26))/4.3;
      float rim = (d-3.0)/2.5;
      vec2 hollow = vec2((s-10.0)/6.3,(h-28.0)/10.0);
      float arc = exp(-groove*groove) * smoothstep(2.0,13.0,s);
      float concha = exp(-dot(hollow,hollow));
      vec3 tint = vec3(1.055,.83,.79) - vec3(.33,.43,.38)*arc
                - vec3(.42,.50,.46)*concha + vec3(.21,.22,.18)*exp(-rim*rim);
      diffuseColor.rgb *= mix(vec3(1.0), tint, m);
    }`);
}

// Each pair is an elf and a half-elf. Distances in mm measured on the
// unposed head, before any human shaping. Centre-to-corner measurements
// are half widths. Preserve the original landmarks on elder and scarred faces.
//                     eyelid span, outer lift, jaw, cheek, alar inset, chin lift,
//                     mouth half width, corner lift, bridge relief
const elvenSculpts={
  hero:             [[33,4.8,-1.1,3.8,1.8,4.3,28,1.1,2.2],[31,2.7,1.4,3.1,.5,5.3,29,2.2,.8]],
  lad:              [[34,4.1,1.7,3.1,1.5,2.1,26,1.7,2.6],[32,2,3.1,2.4,.5,2.8,26,2.6,1.1]],
  sunny:            [[33,4.5,-.6,3.4,1.8,3,28,.4,1.7],[31,2.4,2.9,2.6,.3,4,29,1,.3]],
  noble:            [[32,5.4,1,3.1,1.5,3.8,26,.6,3.4],[30,3,3.4,2,.5,3.1,27,1.1,2.1]],
  'stern-veteran':  [[31,3.7,-.6,2.8,2.3,2.3,27,.3,1.4],[29,1.6,2.4,2.1,.7,3.4,28,.6,.4]],
  'grizzled-elder': [[30,3.4,.3,3.1,1.9,3.5,26,.8,2.6],[28,1.6,3.6,2.3,.6,3.5,27,.9,1.7]],
  brawler:          [[31,4,-1.3,3.1,2.8,2.6,27,1.2,2.9],[30,2,1.7,2.8,.9,2.4,29,1.6,1.1]],
  'hawk-noble':     [[32,5.4,.7,3.6,2,3.2,26,.8,3.7],[30,2.8,2.2,2.6,.6,3.6,27,1.1,3.1]],
  'md-scoundrel':   [[33,5.1,3.7,3.5,1.5,2.1,26,1.9,2.3],[31,3.1,5.2,2.1,.3,3,27,2.4,.9]],
  'fc-rose':        [[34,5.1,2.4,3.1,1.6,4.3,26.4,2.4,3.4],[32,2.8,4.2,2.5,.6,5.5,27,3.8,1.6]],
  'fc-bright':      [[35,4.5,1.5,3.1,1.9,4.8,25,2,2.9],[33,2,3.8,2.4,.9,5.7,26,3.4,1.1]],
  'fc-heroine':     [[34,5.2,2.9,3.6,1.3,3.1,26,1.6,3.3],[32,2.7,4.6,2.7,.5,4.6,27,2.5,1.8]],
  'fc-gentle':      [[33,4.1,2.7,2.6,1.7,4.7,26,2.8,3.6],[32,1.9,4.2,2.1,.4,5.2,27,3.6,1.9]],
  'fc-spark':       [[34,5.4,3.9,3.3,1.5,3.5,26,2.9,3.2],[33,3.6,5.4,2.2,.5,4.6,27,3.3,1.5]],
  'fc-warden':      [[33,4.7,1.5,2.9,1.6,3,26,1.5,3.5],[32,2.7,3.8,2.6,.6,3.7,27,2.4,2]],
  'fc-matron':      [[32,3.8,-1.8,2.9,1.7,3.5,26,1.5,2.4],[30,1.6,-.3,2.6,.4,4.2,27,1.9,1.1]],
  'fc-veteran':     [[33,4.7,-.4,3.8,1.6,3.9,26,2.3,3],[31,2.5,1.4,3.1,.4,4.1,27,2.8,1.2]],
  'fc-inquisitor':  [[34,5.6,2.6,3.2,1.3,3.8,26,1.5,4.6],[32,3,4,2,.4,3.8,26,2.1,3]]
};

// Work along the measured line of contact. The two rigs have different
// depth and spacing between the rolled edges of the upper and lower lip.
function elvenMouth(marks,female,elf,rogue,lift) {
  const {width:w,mouth}=marks, {abs,min,exp}=Math;
  const G=(x,r)=>exp(-x*x/(r*r)),S=smooth;
  const neutral=mouth[0]+(female?-.28:rogue?-.25:1.82);
  const rise=.14*(mouth.at(-1)-mouth[0])+.4*lift+(female?.59:.12)+(elf?.07:.39);
  return (x,y,z,side,dy,dz)=>{
    const u=min(1,x/w),t=u*(mouth.length-1),i=min(mouth.length-2,Math.floor(t));
    const line=mouth[i]+(mouth[i+1]-mouth[i])*(t-i),v=y-line;
    const fall=S(w+9,w-3,x)*S(19,6,abs(v))*S(-48,-36,z);
    if(!fall)return [dy,dz];
    const volume=S(1,.38,u);
    const arc=neutral+.44*G(x-6,5.7)-.24*G(x,4)-.26*G(u-.57,.2)
      +(rise+side*(rogue?1.6:elf?.23:.46))*S(.57,1.11,u);
    // Bring the rims into contact before tapering into the corners. Keep
    // the inner mouth behind them and preserve the existing expression rig.
    // Keep the contact line narrow. Build the two lip volumes independently
    // on either side, with paired peaks above and a broad cushion below.
    const roll=1.03-.65*G(v,2.15)+(.14+.065*volume)*G(abs(v)-6,4.5);
    const bow=G(x-6.2,4.8),centre=G(x,4.2);
    const height=arc+roll*v+(.54*bow-.28*centre)*G(v-6,3.6);
    const upper=(female?-1.17:1.07)*G(v-6.6,4.2)
      +(.49*bow-.19*centre)*G(v-7,3.7);
    const lower=(female?1.66:3.61)*G(v+5.25,3.6)
      -(female?1.25:.36)*G(v+10,2.9)+1.95*G(v+14,4.3);
    const pad=volume*((female?2.92:1.94)*G(v,3.05)+upper+lower);
    const depth=pad+1.58*G(v,6)*G(u-.62,.35)-.41*G(u-1,.21)*G(v,6);
    return [dy+fall*(height-y-dy),dz+fall*depth];
  };
}

// Roll the centre of the lip out between its two edges. Use the same
// unposed coordinates as the pigment, including on the finer mesh.
function lipCurvature(g,source,orig,marks,female) {
  const {position,normal}=g.attributes,{uv,mouthInside}=source;
  const lift=new THREE.Vector3(0,0,.001).applyMatrix3(new THREE.Matrix3().setFromMatrix4(orig.M).invert());
  const localUp=new THREE.Vector3(0,1,0).applyMatrix3(new THREE.Matrix3().setFromMatrix4(orig.M).transpose()).normalize();
  const n=new THREE.Vector3(),p=new THREE.Vector3(),{width,mouth}=marks;
  for(let i=0;i<position.count;i++){
    const x=Math.abs(192*uv.getX(i)-96),y=208*uv.getY(i)-88;
    if(x>=width || Math.abs(y-mouth[0])>17)continue;
    const t=x/width*(mouth.length-1),k=Math.floor(t);
    const h=y-mouth[k]-(t-k)*(mouth[k+1]-mouth[k]);
    const amplitude=smooth(.95,.24,x/width);
    const lower=h<0, r=lower?(female?5.2:7.15):5.8;
    const f=Math.min(1,Math.abs(h)/r);
    const amount=amplitude*(lower?(female?.66:1.07):.42);
    if(f===1)continue;
    p.fromBufferAttribute(position,i).addScaledVector(lift,amount*Math.sin(Math.PI*f));
    position.setXYZ(i,p.x,p.y,p.z);
    if(mouthInside.getX(i))continue;
    n.fromBufferAttribute(normal,i).addScaledVector(localUp,
      (lower?1:-1)*amount*.31*Math.cos(Math.PI*f)).normalize();
    normal.setXYZ(i,n.x,n.y,n.z);
  }
}

// The inside and outside lip faces meet at a hard normal split. Round
// the transition to the skin without dragging the mouth cavity forward.
function softenLipRim(g,R,F,orig,marks) {
  const N=g.attributes.normal,normal=new THREE.Vector3(),plane=new THREE.Vector3();
  const frame=new THREE.Matrix3().setFromMatrix4(orig.M).transpose();
  for(let i=0;i<R.n;i++){
    const k=R.weld[i]*3,x=(R.pos[k]-F.o[0])*1000/F.s[0];
    const y=(R.pos[k+1]-F.o[1])*1000/F.s[1],z=(R.pos[k+2]-F.o[2])*1000/F.s[2];
    const u=Math.abs(x)/marks.width;
    if(u>1.35 || z < -44)continue;
    const h=y-marks.mouth[0];
    const a=smooth(21,9,Math.abs(h))*smooth(1.35,.89,u)*smooth(-44,-35,z);
    if(!a)continue;
    plane.set(.56*x/marks.width,0,1).applyMatrix3(frame).normalize();
    normal.fromBufferAttribute(N,i);
    const rim=Math.exp(-h*h/12);
    normal.lerp(plane,a*(.075+.27*rim+.15*smooth(.65,1,u)+.36*smooth(-7,-14,h))).normalize();
    N.setXYZ(i,normal.x,normal.y,normal.z);
  }
}

function elvenTarget(B,m,race) {
  const {id,R,originalNormal,skin}=m.userData.portraitBind;
  const elf=race==='elf',female=B.tag==='female',F=FACE_FRAME[B.tag];
  const {eye:[ex,ey],range:[l,r],hi,lo,mouth,width,profile}=portraitProfiles[id];
  const [span,tilt,jaw,cheek,inset,chin,lipWidth,lift,bridge]=elvenSculpts[id][elf?0:1];
  const {abs,exp,min,max}=Math, S=smooth,G=(v,s)=>exp(-(v*v)/(s*s));
  const orig=floatMesh(B,m),inv=orig.M.clone().invert(),p=new THREE.Vector3();
  const g=new THREE.BufferGeometry(),P=new THREE.BufferAttribute(new Float32Array(R.n*3),3);
  g.setAttribute('position',P);
  g.setAttribute('normal',new THREE.BufferAttribute(originalNormal.slice(),3));
  g.userData.rest=R;
  if (skin) g.setIndex(new THREE.BufferAttribute(R.tris,1));
  const ear=skin&&earField(B,{geometry:g});
  const line=mouth[0],half=(r-l)/2,cornerSlope=((hi.at(-1)+lo.at(-1))-(hi[0]+lo[0]))/2;
  const mid=(hi[12]+lo[12])/2;
  const shapeLips=elvenMouth(portraitProfiles[id],female,elf,id==='md-scoundrel',lift);
  const eyeCentre=female?(elf?34.6:33.7):(elf?33.6:32.9);
  const eyeHeight=female?(elf?36.4:35.6):(id==='md-scoundrel'?41:elf?38.2:37.4);
  const aperture=hi[12]-lo[12];
  const open=min(1.35,max(female?.8:.89,(elf?9.4:9.85)/aperture));
  for(let i=0;i<R.n;i++){
    const w=R.weld[i],k=w*3;
    const X=(R.pos[k]-F.o[0])*1000/F.s[0],x=abs(X),side=X<0?-1:1;
    const y=(R.pos[k+1]-F.o[1])*1000/F.s[1],z=(R.pos[k+2]-F.o[2])*1000/F.s[2];
    const at=(a,b,u,v)=>G(x-a,u)*G(y-b,v);
    const front=S(-120,-61,z)*S(-93,-62,y)*S(118,72,y);
    // The lids and all three pieces of the eye follow one socket, including
    // the inner duct. Shape the arc around its centre, not the whole skull.
    const ax=x-ex,ay=y-mid,t=ax/half;
    const socket=skin?S(-84,-52,z)*S(5,21,y)*S(79,56,y)*S(2,14,x)*S(73,55,x):1;
    const rake=tilt-cornerSlope+(female?.97:-1.36);
    const point=S(.22,1.12,abs(t));
    let dx=socket*(eyeCentre-ex+ax*(span/(r-l)-1));
    let dy=socket*(eyeHeight-mid+.5*t*rake+(open-1)*ay-.27*point*(ay-.5*t*cornerSlope)*G(ay,10));
    let dz=socket*(female?.55:.86);
    if(skin){
      // Mandibular angle, chin pad, cheek shelf and the soft plane beneath.
      const hinge=at(58,-37,26,35),pad=at(0,-63,31,20);
      const edge=at(48,-50,21,19),arch=at(48,14+.26*(x-40),22,14);
      const apple=at(35,1,23,20),hollow=at(49,-17+.41*(x-47),24,15);
      const brow=at(33,ey+13+.16*(x-28),23,10);
      const nose=at(0,0,13,12),ala=at(14,-6,9,8),dorsum=at(0,20,8.2,24);
      const cheekbone=at(62,13,21,19);
      const mouthArea=at(0,line,width*1.7,17);
      const centre=S(0,16,x);
      const rogue=id==='md-scoundrel',young=profile[5]<.23;
      dx+=front*((jaw-(female?1.35:.7))*hinge+(female?1.5:1.8)*edge+(elf?.3:1.05)*pad*centre+
        (elf?1.9:.9)*cheekbone-(elf?2.5:.65)*hollow+
        (lipWidth/width-1-(female?.046:.056))*x*mouthArea*1.34-(inset+.94)*(ala+.57*dorsum)*S(0,8,x));
      dy+=front*((chin+(female?.33:2.6))*pad+(elf?2:1.3)*edge+cheek*.49*cheekbone+
        (female?1.16:2.34)*nose+(elf?.7:1.26)*ala+1.69*at(1,-10,6.3,6)-
        (female?.8:1.93)*at(8,-3,7,4.8)+
        (female?-.28:rogue?-.25:1.82)*mouthArea+side*.43*brow);
      dz+=front*(bridge*dorsum-(female?.8:3.48)*nose-.44*ala-
        1.11*at(13,16,7,17)+cheek*arch+
        (elf?1.36:3.59)*apple+(elf?-1.42:.54)*hollow+
        (female?1.58:1.83)*brow+1.2*at(ex,ey-8,17,5.5)+
        (female?2.1:young?2.28:1.25)*pad-
        .38*at(0,line-14,16,5)+.43*at(4,line+11,2.8,6)-.38*at(0,line+12,2.4,6)+
        1.76*at(width+1,line-4,11,13)+
        (female?.56:2.96)*at(32,-13,22,19));
      if(x<width+9 && abs(y-line)<24)[dy,dz]=shapeLips(x,y,z,side,dy,dz);
      // Pull the top rim out and back, leaving the lobe and root anchored.
      if(ear.inBox[w] && ear.dist[w]>.002){
        const root=S(.002,.014,ear.dist[w])*(female?S(80,85,x):1);
        const h=S(female?16:13,female?56:58,y);
        const fin=root*h*h;
        dx+=fin*(elf?29:14);
        dy+=fin*(elf?26:13)+root*h*1.7;
        dz-=fin*((elf?30:15)+(z+(female?146:137))*(elf?.6:.37));
      }
    }
    p.set(F.o[0]+(X+side*dx)*.001*F.s[0],F.o[1]+(y+dy)*.001*F.s[1],F.o[2]+(z+dz)*.001*F.s[2]).applyMatrix4(inv);
    P.setXYZ(i,p.x,p.y,p.z);
  }
  if(skin){
    portraitSoften({geometry:g},R,originalNormal,F,orig);
    softenLipRim(g,R,F,orig,portraitProfiles[id]);
    if(!B.lod)portraitRefine({geometry:g},R,F,true);
    lipCurvature(g,m.geometry.attributes,orig,portraitProfiles[id],female);
  }
  const d=g.attributes.position.array;
  if(d.length!==orig.p.length)throw Error('Mismatched portrait topology '+id);
  for(let i=0;i<d.length;i++)d[i]-=orig.p[i];
  return {d,nrm:g.attributes.normal.array};
}
