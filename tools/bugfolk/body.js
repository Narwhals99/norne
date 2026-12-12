// Build one editable surface from the maker's human mesh. The GLB splits vertices
// at UVs and equipment boundaries. Weld them before subdivision so both sides of
// every cut get identical skin weights, morph deltas, normals and sculpt offsets.
// Each spine is an extrusion of the shared body surface. The widths and
// sweep vectors are in the same bind frame as the donor's skeleton.
function spinedFans(bones,female) {
  const [s,,u]=bones.upperarm_l,[e,,z]=bones.lowerarm_l,[,k]=bones.calf_l,[,a]=bones.foot_l;
  return [
    [[s-48,697,u-30],[40,43,54],[9,82,-39],[21,9,-32]],
    [[s+7,689,u-14],[43,42,65],[-7,139,-30],[-9,8,-56]],
    [[s+64,670,u-17],[41,40,55],[3,82,-24],[2,-4,-40]],
    [[s+94,610,u-92],[42,56,46],[7,22,-49],[-12,-1,-20]],
    [[e+48,684,z-25],[57,54,47],[-22,68,-21],[-60,12,-13]],
    [[e+115,671,z-18],[43,50,40],[-21,51,-15],[-32,8,-10]],
    [[e+175,660,z-14],[38,42,34],[-17,37,-8],[-22,2,-8]],
    [[202,k+76,-62],[52,67,54],[34,31,-12],[9,15,-18]],
    [[169,k-118,-153],[54,67,60],[12,46,-60],[2,35,-15]],
    [[159,k-193,-160],[52,50,45],[14,29,-42],[3,29,-12]],
    [[146,k-260,-160],[42,50,43],[12,26,-35],[3,19,-7]],
    [[132,a,-162],[42,59,51],[3,26,-44],[0,19,-8]]
  ];
}
function spinedGrow(verts,peaks){
  const {abs,max,min,exp,hypot}=Math;
  const bell=(x,w)=>exp(-x*x/(w*w)),S=smooth;
  for(const [target,size,growth,sweep] of peaks){
    for(const sign of [1,-1]){
      let best=Infinity,base;
      const near=[],[a,b,c]=target;
      for(const v of verts){
        const p=v.rest;
        if(abs(sign*p[0]-a)>92||abs(p[1]-b)>92||abs(p[2]-c)>92)continue;
        near.push(v);
        const d=((sign*p[0]-a)/size[0])**2+((p[1]-b)/size[1])**2+((p[2]-c)/size[2])**2;
        if(d<best){best=d;base=p;}
      }
      if(!base)continue;
      for(const v of near){
        const p=v.rest;
        const w=hypot((p[0]-base[0])/size[0],(p[1]-base[1])/size[1],(p[2]-base[2])/size[2]);
        if(w>=1)continue;
        const t=(1-w)**1.55*(1+.085*bell(w-.39,.1)),fold=bell(w-.7,.135),lip=bell(w-.41,.19);
        for(let j=0;j<3;j++){
          const f=(j===0?sign:1)*(growth[j]*t+sweep[j]*t*t);
          v.xyz[j]+=f;v.default[j]+=f;
          const shade=(1-.45*fold+.17*lip-.86*S(.29,0,w)),k=S(.92,.41,w);
          v.color[j]=shade*((1-k)*v.color[j]+k*(1.59+.19*j));
        }
      }
    }
  }
}

function striderSurface(B,peaks) {
  const sources = {}, verts = [], faces = [], byPosition = new Map();
  const regions = new Map();
  for (const m of Object.values(B.parts)) {
    const part = m.name.replace(/^(Body|LOD)_/, '');
    if (part === 'Head') continue;
    const g = m.geometry, P = g.attributes.position, local = [];
    const {skinIndex: si, skinWeight: sw} = g.attributes;
    sources[part] = m;
    regions.set(part, []);
    for (let i = 0; i < P.count; ++i) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
      const key = [x,y,z].map(t => Math.round(t*1e6)).join('/');
      let id = byPosition.get(key);
      if (id === undefined) {
        id = verts.length;
        byPosition.set(key,id);
        const p = [x*1000,y*1000,z*1000];
        for (const a of g.morphAttributes.position || []) {
          p.push(1000*a.getX(i),1000*a.getY(i),1000*a.getZ(i));
        }
        const w = [];
        for(let j=0;j<4;j++) if(sw.getComponent(i,j)>0)
          w.push(si.getComponent(i,j),sw.getComponent(i,j));
        verts.push({p,w});
      }
      local.push(id);
    }
    const tri = g.index.array;
    for (let j = 0; j < tri.length; j += 3)
      faces.push([local[tri[j]],local[tri[j+1]],local[tri[j+2]],part]);
  }
  const topo = {verts,faces,sources,regions};
  // Edge lengths are measured on the donor mesh in mm. Avoid spending a
  // whole extra subdivision level on the already dense hands and feet.
  const bisect = (cutoff) => {
    const cache = new Map(), next = [], count=verts.length;
    const midpoint = (a,b) => {
      const key = Math.min(a,b)*count+Math.max(a,b);
      let id=cache.get(key);
      if(id!==undefined) return id;
      const A=verts[a], D=verts[b], p=A.p, q=D.p;
      const sq=(p[0]-q[0])**2+(p[1]-q[1])**2+(p[2]-q[2])**2;
      const hand=Math.abs(p[0]+q[0])>(B.tag==='female'?1350:1470);
      let threshold=cutoff*(hand?.57:1);
      if(peaks && sq>12 && cutoff<=14){
        const x=Math.abs(.5*(p[0]+q[0])),y=.5*(p[1]+q[1]),z=.5*(p[2]+q[2]);
        for(const [[a,b,c],[l,m,n]] of peaks){
          if(Math.abs(x-a)>86||Math.abs(y-b)>85||Math.abs(z-c)>85)continue;
          const u=((x-a)/l)**2+((y-b)/m)**2+((z-c)/n)**2;
          if(u<1.3)threshold=Math.min(threshold,(B.lod?10.2:6.3)*(u<.32?.61:1));
        }
      }
      if(sq<threshold*threshold) return -1;
      const weights=new Map();
      for(const {w} of [A,D])for(let j=0;j<w.length;j+=2)
        weights.set(w[j],(weights.get(w[j])||0)+w[j+1]);
      const best=[...weights].sort((l,r)=>r[1]-l[1]).slice(0,4);
      const tot=best.reduce((s,e)=>s+e[1],0), w=[];
      for(const [i,v] of best) w.push(i,v/tot);
      id=verts.length;
      verts.push({p:p.map((x,i)=>(x+q[i])*.5),w});
      cache.set(key,id);
      return id;
    };
    for (const [a,b,c,k] of topo.faces) {
      const u=midpoint(a,b),v=midpoint(b,c),w=midpoint(c,a);
      if(u>=0&&v>=0&&w>=0) next.push([a,u,w,k],[b,v,u,k],[c,w,v,k],[u,v,w,k]);
      else if(u<0&&v<0&&w<0) next.push([a,b,c,k]);
      else if(u<0&&v>=0&&w>=0) next.push([a,b,v,k],[a,v,w,k],[c,w,v,k]);
      else if(v<0&&u>=0&&w>=0) next.push([b,c,w,k],[b,w,u,k],[a,u,w,k]);
      else if(w<0&&u>=0&&v>=0) next.push([c,a,u,k],[c,u,v,k],[b,v,u,k]);
      else if(u>=0) next.push([a,u,c,k],[u,b,c,k]);
      else if(v>=0) next.push([b,v,a,k],[v,c,a,k]);
      else next.push([c,w,b,k],[w,a,b,k]);
    }
    topo.faces=next;
    // A Laplacian pass on the welded surface softens the original triangle edges.
    // Preserve the collar seam and avoid shrinking the fingertips.
    const acc=new Float64Array(verts.length*4);
    for(const f of next)for(let i=0;i<3;i++){
      const id=f[i]*4,q=verts[f[(i+1)%3]].p;
      acc[id]+=q[0];acc[id+1]+=q[1];acc[id+2]+=q[2];acc[id+3]++;
    }
    for(let i=0;i<verts.length;i++){
      const p=verts[i].p, h=i*4,n=acc[h+3];
      if(!n||p[1]>720)continue;
      const k=(i<count?.39:.27)*(Math.abs(p[0])>680||p[1]<-850?.48:1);
      for(let j=0;j<3;j++)p[j]+=k*(acc[h+j]/n-p[j]);
    }
  };
  for(const mm of peaks?(B.lod?[39,22,14]:[23,13,10,10]):(B.lod?[39,22]:[23,13,10]))bisect(mm);
  return topo;
}

// Build region index buffers only after computing shared normals. All boundary
// vertices are copied from the same refined source, including for hidden outfits.
// Shade shares the welded donor surface, joints and digit construction with
// the other Bugfolk. All carapace cuts are defined in the neutral build.
function shadeFans(bones){
  const [s,,u]=bones.upperarm_l,[e,,z]=bones.lowerarm_l,[,k]=bones.calf_l,[,a]=bones.foot_l;
  return [
    [[s+24,685,u-26],[63,49,61],[-12,25,-23],[-4,6,-18]],
    [[e+35,668,z-12],[49,59,33],[-39,50,-5],[-23,9,-8]],
    [[e+90,670,z-19],[38,49,38],[-24,32,-9],[-13,6,-6]],
    [[e+148,652,z-21],[32,35,35],[-18,23,-9],[-8,6,-2]],
    [[e+58,625,z-79],[44,49,46],[-17,4,-31],[-19,4,-11]],
    [[190,k+26,-36],[46,49,52],[20,34,-6],[3,19,-3]],
    [[151,k-86,-135],[36,58,45],[12,23,-28],[0,13,-8]],
    [[155,k-181,-159],[48,55,59],[5,11,-23],[0,22,-6]],
    [[132,a,-150],[32,47,46],[0,11,-30],[1,12,-5]]
  ];
}
function shadeTorso(v){
  const {x,y,z,female,trunk,s,c,u,front,side,back,collar}=v;
  const {abs,cos,sin,sqrt,pow,min,max,exp}=Math;
  const S=smooth,G=(x,w)=>exp(-x*x/(w*w));
  let relief=0,pigment=.21,ivory=.065,tissue=.05;
  const cut=(q,w,d,a)=>{
    const gap=G(q,w),edge=G(q-1.59*w,w*1.04);
    relief+=d*a*(edge*.8-gap);
    pigment*=max(.06,1+a*(.58*edge-.84*gap));
    ivory+=a*(.48*edge-.22*gap);
    tissue=max(tissue,.85*gap*a);
  };
  // An overlapping diamond-shaped central keel tapers into the pelvic arch.
  const yy=y-(female?6:0),m=sqrt(u*u+96)-9;
  const upper=S(373,456,yy-.34*m)*S(692,606,yy);
  const thorax=G(y-533,139),abd=G(y-268,169);
  const a=yy-393-.53*m-.00115*u*u;
  const b=yy-445-.64*m+.00069*u*u;
  const shell=S(-48,68,y)*S(734,654,y);
  const leaf=abs((yy-515)*.54)+u-61;
  const split=u-(18+.00086*(y-427)**2);
  const sideWing=G(u-118,48)*G(y-519,137);
  const flap=S(-21,33,a)*S(681,618,y);
  const under=G(u-48,26)*G(y-477,50);
  pigment+=shell*(.29*front+.21*back+.11*thorax+.2*G(u-34,29));
  pigment+=front*(.19*G(leaf+10,14)*upper+.11*G(u-97,25)*thorax);
  ivory+=front*(.53*G(leaf+14,23)*upper+.31*G(u-122,39)*thorax);
  relief+=thorax*(5+4.7*front+5.5*back)+front*(6.7*G(leaf+20,19)*upper+3*under);
  cut(a,8.2,8.5,front*shell);
  cut(b,7.4,6,front*flap*S(4,48,u));
  cut(-leaf,6,6,front*upper);
  cut(u-1.7,6,4.1,upper*.8+shell*.23);
  cut(split,6.1,5.7,front*flap*S(534,460,y));
  cut(yy-545-.43*m,8,5,front*upper*S(9,79,u));
  cut(yy-610+.31*u,7.7,4.1,shell*sideWing*.86);
  const shoulder=u-(174-.00098*(yy-602)**2);
  cut(shoulder,6.7,5.4,G(y-569,75)*front);
  // Six sternites. Each line becomes an oblique folded seam at the flank.
  const base=yy-(.57*m-.00142*m*m)*(.77+.34*front);
  const belt=shell*S(458,367,base);
  for(let i=0;i<6;i++){
    const mid=48+53*i+1.55*i*i;
    const f=base-mid+4.8*cos(.059*u+i*.26);
    const h=G(f-22,23),r=G(u-(31+i*3.5),28);
    pigment+=.24*belt*h*(.4+.9*r);
    ivory+=belt*(.40*r*h+.23*G(u-68,16)*h);
    relief+=belt*h*(2.4+4*r);
    cut(f,6.4+i*.31,5.7,belt*(1-.48*side));
    cut(f+.56*(m-96)-12,5.5,4.6,belt*side*.83);
    const port=G(f-19-.56*(u-79),10)*G(u-79-i,8)*front;
    pigment*=1-.92*port;relief-=5.6*port;
    tissue=max(tissue,port*.92);
  }
  const lateral=u-58-.00089*(yy-225)**2;
  cut(lateral,5.8,3.8,belt*front*.67);
  cut(lateral-23,6.2,3.8,belt*front*.53);
  cut(yy-12-.67*m,8,6,front*S(170,91,u));
  // Wing-case channels continue down the back without a separate shell mesh.
  const elytra=back*S(285,431,y)*S(697,630,y);
  const vane=u-25-.36*(y-370)+.0011*(y-536)**2;
  const feather=G(vane+31,24);
  pigment+=elytra*(.1+.23*feather+.32*G(u-15,10));
  ivory+=elytra*(.35*feather+.58*G(u-15,12));
  relief+=elytra*(6*feather+7*G(u-19,13));
  cut(u-3,7,7,back*shell);
  cut(vane,6.8,7,elytra);
  cut(vane-47,8,6.2,elytra*.84);
  for(const d of [0,47,104])cut(yy-350-d-.83*m,7,5,elytra*S(0,50,vane+29));
  // Tall, fluted throat with repeated scale edges; leave the collar ring intact.
  const scales=front*G(y-635,78)*G(u-105,68);
  cut(yy-636+.13*u,6.3,5.3,.84*scales);
  cut(yy-597-.18*u,5.8,4.7,.62*scales);
  cut(yy-489+.68*u,6.4,5.7,.71*G(u-96,58)*front);
  const neck=S(592,659,y)*S(759,726,y);
  for(let j=0;j<6;j++)cut(y-620-23*j-.56*m,4.9,3.9,neck*.76);
  cut(u-29-.23*(690-y),4.4,3,neck*front);
  const waist=G(y-290,135),pelvis=G(y-125,95);
  const slope=trunk*S(745,707,y);
  const offset=(relief-3.2*side)*slope;
  const dx=s*offset-x*(.218*waist+.13*pelvis+.038*thorax+.13*neck)*slope;
  let dz=c*offset-(z+37)*(.206*waist+.085*pelvis+.032*thorax+.104*neck)*slope;
  if(female)dz+=front*thorax*(19*G(u,55)-27*G(u-79,48))*trunk;
  return [dx,dz,max(.067,pigment),ivory,tissue];
}
function shadeLimb(v){
  const {x,y,z,isArm,t,angle,rA,rB,external,a,b,k,shaft,hinge,end,flow}=v;
  const {abs,sin,cos,exp,sqrt,min,max}=Math,S=smooth,G=(v,w)=>exp(-v*v/(w*w));
  // Lean flexors under an overlapping, lanceolate outer plate.
  const upper=S(-.19,.17,a)*S(1.06,.77,a);
  const lower=S(-.07,.14,b)*S(.99,.70,b);
  const axial=sin(angle-(isArm?1.24:.25)-.19*sin(3.1*b+.6*a));
  const basal=G(a-.07,.24),mask=(upper+.92*lower)*(1-.82*hinge);
  const centre=G(axial,.41),lip=G(axial-.34,.19);
  const eff=abs(axial)-(.59-.37*abs(.54-(upper>lower?a:b)));
  const knee=G(k-1,54)*S(-15,31,rB);
  let ivory=.052+.26*external*mask+.32*centre*mask;
  let pigment=.22+.26*mask+.22*external*centre*mask+.15*lip;
  let tissue=max(.79*hinge,.71*end)*shaft;
  let relief=mask*(6*centre+4.6*lip)+basal*external*6;
  function cut(q,w,d,f){
    const g=G(q,w),edge=G(q-1.52*w,1.11*w);
    relief+=(.73*edge-g)*f*d;ivory+=f*.58*edge;
    pigment*=max(.12,1+(.65*edge-.83*g)*f);tissue=max(tissue,f*g*.75);
  }
  cut(eff,.098,5.1,mask);
  cut(axial+.13,.105,4.7,mask*.81);
  cut(a-.24-.14*flow,.037,4.3,external*basal*.85);
  cut(a-.75-.197*flow,.032,5.4,S(-.3,.45,flow));
  cut(a-.87+.13*flow,.036,4.9,.81);
  cut(b-.105-.12*flow,.025,4.1,.93);
  cut(b-.38+.21*flow,.032,3.9,external*.84);
  cut(b-.73+.16*flow,.031,3.2,.83);
  cut(b-.86+.09*flow,.016,2.8,.58);
  // Slender lozenge-shaped overlapping plates on the outside of each limb.
  const forward=S(-.69,.7,cos(angle-.28));
  const outside=external*.59+forward*.41;
  const arrow=abs(sin(angle*.5-(isArm?.55:.31)));
  const roots=G(a-.52,.45)*upper;
  const cap=G(a-.12,.26)*external;
  for(let j=0;j<3;j++){
    const wave=a-.36-.2*j+.54*arrow+.019*cos(6*angle);
    const amount=outside*(isArm?.71:1)*S(.735,.33,arrow)*S(.06,.32,a);
    cut(wave,.032,5.6,amount);
    ivory+=.52*amount*G(wave+.047,.069);
    pigment+=.39*amount*G(wave+.07,.058);
    relief+=3.7*amount*G(wave+.076,.061);
  }
  const split=angle-(isArm?.95:.52)-.24*sin(4*a+.42);
  cut(abs(sin(split*.5))-.23,.049,4.8,cap);
  cut(b-.28+.26*arrow,.032,5.4,lower*external);
  cut(b-.56+.23*arrow,.032,5.3,lower*external);
  cut(b-.069-.18*arrow,.022,4.3,lower*forward);
  cut(b-.65-.41*abs(sin(.5*angle)),.027,4.1,lower*.83);
  const feather=G(sin(split),.33)*roots;
  relief+=4.2*feather;
  pigment+=.23*feather;ivory+=.21*feather;
  const guard=external*G(b-.23,.22);
  relief+=7.4*guard+3.9*external*G(a-.28,.3);
  if(!isArm){
    relief+=knee*(12+6*G(rA,22));
    cut(abs(rA)-26+.17*k,6,4.8,knee*.84);
    cut(k+37-.84*abs(rA),7,5,knee);
    pigment+=knee*.54;ivory+=knee*.73;
    const tibia=G(b-.44,.24)*S(-.13,.9,cos(angle));
    pigment+=tibia*(.25+.25*G(sin(angle-.14),.26));
    relief+=tibia*(4.1+6.4*G(sin(angle-.14),.26));
    cut(abs(sin(angle*.5-.08))-.27+.13*b,.063,4.2,tibia);
  }
  const shrink=shaft*(.075+.085*G(a-.67,.26)+.142*hinge+.089*G(b-.77,.2));
  return [t*(relief-shrink*min(82,sqrt(rA*rA+rB*rB))),pigment,ivory,tissue];
}

// Tarnish is sampled in the bind pose. Pigment marks remain stable when
// the player changes pose, bone proportions or muscle/weight controls.
const shadeMat=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,metalness:.18,roughness:.42});
shadeMat.onBeforeCompile=sh=>{
  sh.uniforms.shMark=RSC.mark;sh.uniforms.shSecond=RSC.col2;sh.uniforms.shAmt=RSC.markAmt;
  sh.vertexShader='varying vec3 vShade;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvShade=position;');
  sh.fragmentShader=`
  varying vec3 vShade;
  uniform float shMark,shAmt;
  uniform vec3 shSecond;
  float shHash(vec3 p){
    p=fract(p*.1031);p+=dot(p,p.yzx+33.33);
    return fract((p.x+p.y)*p.z);
  }
  float shNoise(vec3 p){
    vec3 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
    vec3 x=vec3(1.,0.,0.),y=x.yxz,z=x.yzx;
    return mix(mix(mix(shHash(i),shHash(i+x),u.x),mix(shHash(i+y),shHash(i+y+x),u.x),u.y),
      mix(mix(shHash(i+z),shHash(i+z+x),u.x),mix(shHash(i+y+z),shHash(i+y+z+x),u.x),u.y),u.z);
  }
  `+sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    vec3 pSh=vShade*32.;
    float fSh=length(fwidth(vShade));
    float distant=1.-smoothstep(.0017,.007,fSh);
    float closeup=1.-smoothstep(.0006,.0028,fSh);
    float pigment=dot(vColor.rgb,vec3(.48,.39,.13));
    float clouds=shNoise(pSh*.52),chips=shNoise(pSh*3.8);
    float patches=shNoise(pSh+.35*chips);
    float grit=mix(.5,shNoise(pSh*10.),distant);
    float grain=mix(.5,shNoise(pSh*26.),closeup);
    float patina=.39*patches+.27*chips+.20*grit+.14*clouds;
    float vein=pow(abs(sin(17.*pSh.x+23.*pSh.y-9.*pSh.z+9.*patches+4.*chips)),20.)*closeup;
    float glint=smoothstep(.665,.842,grit*.50+chips*.28+grain*.22);
    float pits=smoothstep(.67,.84,.56*chips+.31*grit+.13*clouds);
    float wear=smoothstep(.38,1.38,pigment+.95*(patina-.5));
    vec3 chitin=diffuseColor.rgb;
    if(shMark>5.5){
      float plate=smoothstep(.32,.76,.59*pigment+.32*patina+.38*(grit-.5));
      chitin*=vec3(.58,.69,.91);
      chitin+=shSecond*shAmt*(.13+1.52*wear+.84*plate)*plate;
      chitin+=vec3(.33,.225,.107)*glint*(.32+wear);
    }else if(shMark>2.5){
      float m=smoothstep(.405,.59,.56*clouds+.23*chips+.21*grit);
      chitin=mix(chitin,shSecond*vColor.rgb,m*min(.96,shAmt*1.14));
    }else{
      chitin*=mix(vec3(.62,.56,.66),vec3(1.18,.97,.65),smoothstep(.29,.69,patina));
      chitin+=vec3(.062,.038,.014)*wear;
    }
    chitin*=.57+.81*smoothstep(.27,.69,patina);
    chitin*=1.-.41*pits-.14*vein+.28*(grain-.5);
    diffuseColor.rgb=chitin+glint*vec3(.083,.061,.027)*min(1.2,pigment);
    float shadeHeight=(.31*grit+.25*grain-.30*pits+.16*glint-.12*vein)*.00082;
  `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    roughnessFactor=clamp(roughnessFactor+.085+.29*(patina-.5)-.15*wear+.16*(grain-.5),.24,.8);
  `).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    vec3 shx=dFdx(-vViewPosition),shy=dFdy(-vViewPosition),uSh=cross(shy,normal),vSh=cross(normal,shx);
    float dSh=dot(shx,uSh)*faceDirection;
    normal=normalize(max(1.e-13,abs(dSh))*normal-sign(dSh)*(uSh*dFdx(shadeHeight)+vSh*dFdy(shadeHeight)));
  `);
};

// All plates, flexures and the tips at the joints grow from Norne's skinned
// body. Separate outfit regions share positions along their boundary.
function longjawFans(bones){
  const [q,,w]=bones.upperarm_l,[e,,z]=bones.lowerarm_l,[,k]=bones.calf_l,[,a]=bones.foot_l;
  return [
    [[q+26,688,w-42],[73,52,84],[-7,16,-17],[-5,4,-17]],
    [[q+56,650,w-83],[45,51,49],[-13,8,-19],[-10,5,-13]],
    [[e+25,670,z-17],[54,57,50],[-45,30,-16],[-27,2,-8]],
    [[e+94,668,z-19],[50,49,38],[-17,19,-7],[-13,3,-6]],
    [[e+42,615,z-87],[55,58,50],[-23,8,-22],[-13,4,-12]],
    [[192,k+21,-37],[55,57,64],[14,24,-6],[1,14,-3]],
    [[156,k-94,-151],[56,75,46],[7,18,-32],[1,13,-12]],
    [[152,k-196,-167],[46,67,58],[4,9,-17],[0,6,-4]],
    [[133,a,-163],[38,44,43],[0,12,-31],[0,17,-9]]
  ];
}
// Recessed suture, rolled edge on one side, and a narrow secondary growth line.
function longjawPlate(tone,ivory){
  const bell=x=>Math.exp(-x*x);
  const p={tone,ivory,fold:.03,r:0};
  p.cut=(q,w,d,f)=>{
    if(f<.005||Math.abs(q)>w*5.7)return;
    const u=q/w,g=bell(u),rim=bell((u-1.62)*.86),line=bell((u-3.16)*1.14);
    p.r+=d*f*(.83*rim-.9*g-.19*line);
    p.tone*=Math.max(.09,1+f*(.38*rim-.74*g-.14*line));
    p.ivory+=f*(.42*rim-.17*g+.044*line);
    p.fold=Math.max(p.fold,g*f*.66);
  };
  return p;
}
function longjawTorso({x,y,z,female,trunk,s,c,u,front,side,back}){
  const {abs,sqrt,sin,cos,pow,max,exp}=Math;
  const S=smooth,G=(v,w)=>exp(-v*v/(w*w));
  const m=sqrt(u*u+124)-11,yy=y-(female?6:0);
  const waist=G(yy-260,137),chest=G(yy-521,129),hip=G(yy-94,95);
  const body=S(-43,51,yy)*S(727,657,yy);
  const shell=front*body,outer=S(68,139,u),middle=G(u,61);
  const p=longjawPlate(.40+.23*body+.13*front+.08*chest,.084+.14*front);
  const cut=p.cut;
  // A broad, domed thorax. The split over the sternum fans into two scalloped
  // margins and small vent pores. The inner ridges meet under the throat.
  const arch=yy-(404+.0061*m*m-.042*m);
  const panel=shell*S(-7,35,arch)*S(673,611,yy);
  const breast=G(u-75,69)*G(yy-534,75);
  const seam=u-17-.00168*(yy-407)**2;
  const wing=yy-603+.00275*(u-60)**2;
  const lip=G(arch-26,29);
  p.r+=chest*(9.7+14.5*breast*front+back*6)+panel*(7.9*G(seam+14,22)+6.7*lip);
  p.tone+=front*(.25*breast+.18*G(seam+9,17)*chest+.13*lip);
  p.ivory+=panel*(.28*lip+.24*G(seam+11,18)+.16*G(wing+23,22));
  cut(arch,7.9,8.1,shell*S(201,137,u));
  cut(arch-36,6.1,4.1,panel*S(8,61,seam)*.78);
  cut(3-u,6,5.5,body*front*S(331,423,yy));
  cut(seam,6.9,5.9,panel);
  cut(wing,7.1,6.9,shell*S(2,49,seam));
  cut(yy-552-.36*m+.0011*m*m,6.9,5.4,panel*S(23,-9,seam));
  cut(yy-496-.44*m,6.3,4.8,.87*panel*S(33,-16,seam));
  const guard=G(yy-553,90)*S(69,130,u)*front;
  cut(u-147-.22*(yy-547)+.0039*(yy-552)**2,7.6,6.2,guard);
  cut(u-174-.16*(yy-552)+.0022*(yy-552)**2,7.2,5.4,guard);
  for(let i=0;i<3;i++){
    const vent=G(yy-485-24*i-.54*(u-100),7.4)*G(u-93-11*i,15)*panel;
    p.tone*=1-.9*vent;p.fold=max(p.fold,vent*.77);p.r-=7*vent;
    const line=yy-513-26*i+.23*(u-60);
    cut(line,5.3,2.7,.52*panel*G(seam-24,19));
  }
  // The sternites wrap round the flank into the shorter dorsal sections.
  const flex=body*S(439,360,arch+404);
  const off=yy+.00335*m*m-18*outer+.12*m-42*side;
  const gutter=u-66-.00117*(yy-265)**2;
  const belly=flex*front;
  for(let j=0;j<6;j++){
    const wave=off-(53+52*j+1.41*j*j);
    const a=G(wave-25,25),lobe=G(gutter+35,29);
    const f=flex*S(63,5,gutter);
    p.tone+=f*a*(.11+.14*lobe);
    p.ivory+=f*a*(.14+.19*lobe);
    p.r+=f*a*(3.5+4.3*lobe);
    cut(wave,6.4+.4*j,6.7,f);
    const gill=wave-.64*(u-106)-10;
    cut(gill,7.2,5,flex*S(-21,18,gutter)*S(165,122,u)*.87);
    const hole=G(gill-17,10)*G(gutter-22,9)*belly;
    p.r-=5.4*hole;p.tone*=1-.8*hole;p.fold=max(p.fold,.72*hole);
  }
  cut(gutter,6.6,5.9,flex*front);
  cut(gutter-24,6.3,4.8,flex*front*.78);
  cut(yy-17-.54*m,7.7,7.9,front*G(u-62,73));
  cut(yy-64-.72*m,6.8,4.4,front*G(u-119,31));
  // The folded pelvic shield spreads out towards the back of the leg.
  const hipCase=G(yy-92,120)*S(67,133,u)*(.55+.45*back);
  const bend=yy-55-.74*(u-103)-.0027*(u-145)**2;
  cut(bend,7,5.9,hipCase);cut(bend-47,7.6,5.4,hipCase);
  cut(bend+49,7.2,5.2,hipCase);
  p.r+=hipCase*6.2*G(bend-22,31);
  p.tone+=hipCase*(.21+.14*G(bend-22,29));
  p.ivory+=hipCase*.23*G(bend-20,31);
  // Joined wing cases with a raised split down the spine and branching veins.
  const elytra=back*S(237,369,yy)*S(695,617,yy);
  const blade=u-(21+.41*(yy-304)-.00116*(yy-530)**2);
  const lobe=G(blade+36,37),vein=G(u-17,15);
  p.r+=elytra*(14*lobe+11*vein+6*G(blade-33,28));
  p.tone+=elytra*(.18*vein+.16*lobe);
  p.ivory+=elytra*(.48*vein+.23*lobe);
  cut(u-4,7,8,body*back);
  cut(blade,7.7,7.3,elytra);cut(blade-51,7,5.2,elytra);
  for(let i=0;i<4;i++){
    const line=yy-307-i*57-.8*m+.0021*m*m;
    cut(line,7.6,5,elytra*S(-35,25,blade)*.82);
    cut(blade+16+i*12+.081*(yy-453),4.8,2.7,.56*elytra*S(9,37,u));
  }
  cut(yy-603+.32*u,7.6,7.1,back*G(yy-578,106));
  // Concentric collars diminish into the head's throat creases.
  const collar=S(562,658,yy)*S(763,728,yy);
  for(let j=0;j<6;j++)cut(y-594-j*24-.38*m+.0015*m*m,5.1,4.2,collar*.86);
  cut(u-31-.39*(704-yy),5.7,4.5,collar*.92);
  cut(u-52-.38*(704-yy),5.3,4,collar*.69);
  p.tone*=1-.31*collar+.11*G(u-54,34)*collar-.22*side;
  p.fold=max(p.fold,.59*side*G(yy-511,63));
  const shape=trunk*S(747,708,y);
  const dx=(s*p.r-x*(.143*waist+.053*hip+.09*collar-.018*chest))*shape;
  let dz=(c*p.r-(z+36)*(.123*waist+.035*hip+.097*collar))*shape;
  if(female)dz+=front*chest*trunk*(23.8*middle-24*G(u-82,54));
  return [dx,dz,max(.07,p.tone),p.ivory,p.fold];
}
function longjawLimb({isArm,t,angle,rA,rB,external,a,b,k,shaft,hinge,end,flow}){
  const {abs,sin,cos,max,min,sqrt,exp,hypot}=Math;
  const S=smooth,G=(x,w)=>exp(-x*x/(w*w));
  const upper=S(-.22,.21,a)*S(1.03,.83,a);
  const lower=S(-.09,.13,b)*S(1.04,.8,b);
  const p=longjawPlate(.37+.16*external,.074);
  const cut=p.cut,face=S(-.39,.81,cos(angle-.22)),out=.62*external+.38*face;
  const guard=G(a-.127,.24)*out;
  const pad=G(a-.42,.29),fore=G(b-.294,.298);
  const muscle=shaft*(1-.7*hinge-.2*end);
  const turn=angle-(isArm?1.19:.39)+.27*cos(a*3.6+.22);
  const arc=1-cos(turn),tendon=G(sin(turn),.3);
  const foil=G(arc-.09,.24)*upper;
  const width=G(a-.45,.38);
  p.fold=.78*hinge+.48*end;
  p.tone+=muscle*(.13+.12*out+.15*tendon)+.18*foil;
  p.ivory+=.26*muscle*out+.25*foil;
  p.r+=guard*10.1+6.2*pad*out+5.5*foil+4.1*tendon*muscle;
  // Curved upper shield with two small locking flanges over the joint.
  cut(a-.325+.18*arc,.033,5.6,guard);
  cut(a-.481+.22*arc,.032,5.7,out*G(a-.34,.21)*.88);
  const line=arc-.24+.68*(a-.5)**2;
  cut(line,.077,5.8,upper*width);
  cut(line-.37,.095,4.4,upper*width*.82);
  cut(sin(turn)+.11,.106,3.4,upper*.75);
  cut(a-.78-.12*flow,.031,4.8,upper+.27*hinge);
  cut(a-.885-.135*flow,.034,3.4,.69);
  p.r+=4.9*G(a-.765-.13*flow,.056);
  const radial=angle-(isArm?1.29:.18)-.37*sin(b*2.9);
  const sweep=1-cos(radial);
  const narrow=abs(sin(radial*.5)),crest=G(narrow,.31);
  const f=lower*(1-.58*end);
  // Polished outer forearm, with an inner fold and two curved seams at the wrist.
  const scute=sweep-.36+.41*(b-.29);
  p.r+=fore*(7.7*external+5.4*crest+3.2*face)+3.6*G(b-.08,.09)*external;
  p.tone+=f*(.23*crest+.12*face);
  p.ivory+=f*(.31*crest+.27*G(scute+.11,.13));
  cut(scute,.081,5.3,f);
  cut(scute-.38,.087,4.5,.79*f);
  cut(sin(radial),.111,3.6,lower*.79);
  cut(b-.084-.09*flow,.03,4.1,.84);
  cut(b-.199-.134*flow,.033,5.2,out*.84);
  cut(b-.61+.17*flow,.029,4.3,lower*S(.11,.71,sweep));
  cut(b-.796+.075*flow,.027,4.1,.92);
  cut(b-.885+.045*flow,.021,3.7,.82);
  const fleck=G(b-.317+.14*flow,.06)*G(arc-.48,.22);
  p.ivory+=.51*fleck;p.r+=3.2*fleck;
  if(isArm){
    // Low ridges fold into the arm as it rotates under the shoulder.
    const cap=G(a-.13,.245)*S(-.31,.62,sin(angle));
    const line=cos(angle)-.2-.37*a;
    cut(line,.112,4.7,cap);
    cut(line-.41,.1,4.2,cap*.84);
    cut(a-.188+.26*arc,.036,4.3,cap*.78);
    p.ivory+=.29*cap*G(line-.18,.21);p.r+=3.2*cap*G(line-.16,.17);
    const joint=G(k,57)*S(4,66,rA);
    p.r+=6.2*joint;
    cut(abs(rB)-26+.21*k,6.7,4.7,joint*.93);
    cut(k+63-.67*abs(rB),7.4,5,joint);
    p.tone+=.26*joint;p.ivory+=.35*joint;
  } else {
    const inner=G(angle-2.74,.9)+G(angle+3.54,.9);
    const femur=upper*inner,vein=sin(angle+.23+.48*a);
    cut(vein-.015,.13,5.8,femur);cut(vein-.55,.12,5,femur);
    cut(a-.58-.11*vein,.036,4.3,femur);
    p.tone+=femur*(.31+.13*G(vein-.24,.33));
    p.ivory+=femur*.23*G(vein-.19,.27);
    p.r+=femur*6.6*G(vein-.24,.31);
    const ridge=sin(angle-.14)-.19*cos(a*3);
    const thigh=face*G(a-.48,.287)*upper;
    cut(ridge-.27,.088,4.6,thigh);
    cut(ridge+.27,.086,4.1,thigh*.83);
    cut(a-.5+.21*ridge,.029,4.4,thigh*.86);
    cut(a-.621+.21*ridge,.028,3.9,thigh*.73);
    p.ivory+=thigh*.28*G(ridge-.01,.32);
    p.r+=thigh*3.8*G(ridge-.08,.22);
    const kneecap=G(k,63)*S(-10,32,rB);
    const shin=G(b-.4,.272)*face;
    const outer=G(a-.36,.25)*S(.05,.73,sin(angle));
    const brace=abs(rA)-35+.006*(k+10)**2;
    p.r+=kneecap*(14+7*G(rA,25))+shin*(5.9+7*G(rA-12,21))+5.5*outer;
    cut(brace,6.6,5.7,kneecap*.97);
    cut(k+52-.61*abs(rA),7.1,6.2,kneecap);
    cut(k-57+.41*abs(rA),6.8,5.8,kneecap);
    p.tone+=kneecap*.41+shin*.14+outer*.22;
    p.ivory+=kneecap*.5+.18*shin;
    cut(b-.437+.15*narrow,.022,4.3,shin);
    cut(b-.52+.26*sweep,.021,4.8,external*lower*.78);
    for(let j=0;j<3;j++){
      const h=a-.39-j*.157+.215*(1-cos(angle-.96));
      cut(h,.026,4.4,outer*.81);
      p.tone+=.18*G(h+.067,.071)*outer;
    }
  }
  const radius=min(87,hypot(rA,rB));
  const taper=shaft*(.034+.109*hinge+.083*G(a-.658,.213)+.088*G(b-.745,.217));
  return [t*(p.r-radius*taper),max(.07,p.tone),p.ivory,p.fold];
}


// Tarnish is sampled in the bind pose. Pigment marks remain stable when
// the player changes pose, bone proportions or muscle/weight controls.
const longjawMat=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,metalness:.13,roughness:.42});
longjawMat.onBeforeCompile=sh=>{
  sh.uniforms.shMark=RSC.mark;sh.uniforms.shSecond=RSC.col2;sh.uniforms.shAmt=RSC.markAmt;
  sh.vertexShader='varying vec3 vLongjaw;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvLongjaw=position;');
  sh.fragmentShader=`
  varying vec3 vLongjaw;
  uniform float shMark,shAmt;
  uniform vec3 shSecond;
  float shHash(vec3 p){
    p=fract(p*.1031);p+=dot(p,p.yzx+33.33);
    return fract((p.x+p.y)*p.z);
  }
  float shNoise(vec3 p){
    vec3 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
    vec3 x=vec3(1.,0.,0.),y=x.yxz,z=x.yzx;
    return mix(mix(mix(shHash(i),shHash(i+x),u.x),mix(shHash(i+y),shHash(i+y+x),u.x),u.y),
      mix(mix(shHash(i+z),shHash(i+z+x),u.x),mix(shHash(i+y+z),shHash(i+y+z+x),u.x),u.y),u.z);
  }
  `+sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    vec3 pSh=vLongjaw*32.;
    float fSh=length(fwidth(vLongjaw));
    float distant=1.-smoothstep(.0017,.007,fSh);
    float closeup=1.-smoothstep(.0006,.0028,fSh);
    float pigment=dot(vColor.rgb,vec3(.48,.39,.13));
    float clouds=shNoise(pSh*.52),chips=shNoise(pSh*3.8);
    float patches=shNoise(pSh+.35*chips);
    float grit=mix(.5,shNoise(pSh*10.),distant);
    float grain=mix(.5,shNoise(pSh*26.),closeup);
    float patina=.38*patches+.26*chips+.17*grit+.19*clouds;
    // Fine striations follow the grain underneath the more irregular spots.
    float strand=sin(91.*pSh.y+17.*pSh.x-19.*pSh.z+12.*patches+17.*chips+7.*clouds);
    float etch=pow(abs(strand),18.)*closeup;
    float dots=smoothstep(.655,.805,.33*chips+.47*grit+.20*grain);
    float pits=smoothstep(.69,.845,.53*grit+.33*chips+.14*clouds);
    float lip=smoothstep(.54,1.36,pigment+.45*(patina-.5));
    float stain=smoothstep(.46,.64,.49*clouds+.27*patches+.16*chips+.08*grit);
    vec3 shellTint=diffuseColor.rgb;
    if(shMark>5.5){
      float plate=smoothstep(.51,.893,.64*pigment+.29*patina+.31*(grit-.5));
      shellTint*=vec3(.63,.68,.87);
      shellTint+=shSecond*shAmt*(.32+1.6*lip+.6*plate)*plate;
      shellTint+=vec3(.4,.26,.095)*dots*(.58+lip);
    }else if(shMark>2.5){
      float m=smoothstep(.439,.592,.55*clouds+.22*chips+.12*patches+.11*grit);
      shellTint=mix(shellTint,shSecond*vColor.rgb,m*min(1.,shAmt*1.24));
    }else{
      shellTint*=mix(vec3(.93,.81,.82),vec3(.9,.427,.37),stain);
      shellTint+=vec3(.08,.053,.023)*lip;
    }
    float variance=.71+.58*smoothstep(.26,.747,patina);
    shellTint*=variance*(1.-.49*pits-.102*etch+.255*(grain-.5));
    diffuseColor.rgb=shellTint+vec3(.121,.084,.052)*dots*min(1.,pigment);
    float ljHeight=(.26*grit+.2*grain-.39*pits+.21*dots-.126*etch)*.00064;
  `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    roughnessFactor=clamp(roughnessFactor+.057+.245*(patina-.5)-.126*lip+.18*(grain-.5),.25,.76);
  `).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    vec3 shx=dFdx(-vViewPosition),shy=dFdy(-vViewPosition),uSh=cross(shy,normal),vSh=cross(normal,shx);
    float dSh=dot(shx,uSh)*faceDirection;
    normal=normalize(max(1.e-13,abs(dSh))*normal-sign(dSh)*(uSh*dFdx(ljHeight)+vSh*dFdy(ljHeight)));
  `);
};

function striderBody(B,variant) {
  const shade=variant==='shade',spined=variant==='spined',longjaw=variant==='longjaw';
  const sculptedSpurs=spined||shade||longjaw;
  const base=B.parts.Body_Torso||B.parts.LOD_Torso;
  const landmarks={};
  if(sculptedSpurs) for(const name of ['upperarm_l','lowerarm_l','calf_l','foot_l']) landmarks[name]=exoBone(base,name).p.multiplyScalar(1000).toArray();
  const peaks=longjaw?longjawFans(landmarks):shade?shadeFans(landmarks):spined?spinedFans(landmarks,B.tag==='female'):null;
  const surface=striderSurface(B,peaks);
  const {sources,verts,faces,regions}=surface, out=[];
  const bones={};
  for(const b of sources.Torso.skeleton.bones)bones[b.name]=exoBone(sources.Torso,b.name).p.multiplyScalar(1000).toArray();
  const female=bones.upperarm_l[0]<200;
  const bodyCount=verts.length;
  sculptStrider(surface,bones,female,B.lod,peaks,shade,longjaw);
  const normals=new Float64Array(verts.length*3);
  for(const [a,b,c,key] of faces){
    const p=verts[a].xyz,q=verts[b].xyz,r=verts[c].xyz;
    const x=q[0]-p[0],y=q[1]-p[1],z=q[2]-p[2],X=r[0]-p[0],Y=r[1]-p[1],Z=r[2]-p[2];
    const nx=y*Z-z*Y,ny=z*X-x*Z,nz=x*Y-y*X;
    for(const k of [a,b,c]){
      normals[3*k]+=nx;normals[3*k+1]+=ny;normals[3*k+2]+=nz;
    }
    regions.get(key).push(a,b,c);
  }
  // Use the neighbouring triangles on both sides of each seam. Concave folds
  // trap pigment while the narrow exposed ridges wear to a lighter shell.
  const curvature=new Float32Array(bodyCount),valence=new Uint16Array(bodyCount);
  for(const face of faces)for(let j=0;j<3;j++){
    const a=face[j],b=face[(j+1)%3];
    if(a>=bodyCount||b>=bodyCount)continue;
    const v=verts[a].xyz,w=verts[b].xyz,k=a*3;
    const x=v[0]-w[0],y=v[1]-w[1],z=v[2]-w[2];
    const u=normals[k],s=normals[k+1],t=normals[k+2];
    const div=Math.sqrt((u*u+s*s+t*t)*(x*x+y*y+z*z))||1;
    curvature[a]+=(u*x+s*y+t*z)/div;
    valence[a]++;
  }
  for(let i=0;i<bodyCount;i++){
    const k=Math.max(-.51,Math.min(.46,2.8*curvature[i]/(valence[i]||1)));
    const c=verts[i].color;
    c[0]*=1+k; c[1]*=1+1.17*k; c[2]*=1+1.33*k;
  }
  for(const [key,tris] of regions){
    const src=sources[key],g=new THREE.BufferGeometry(),map=new Map(),pos=[],nor=[],col=[],si=[],sw=[];
    const md=(src.geometry.morphAttributes.position||[]).map(()=>[]);
    const indices=tris.map(i=>{
      if(map.has(i))return map.get(i);
      const v=verts[i],n=map.size;
      map.set(i,n);
      for(let j=0;j<3;j++)pos.push(v.xyz[j]*.001);
      const x=normals[3*i],y=normals[3*i+1],z=normals[3*i+2],q=Math.hypot(x,y,z)||1;
      nor.push(x/q,y/q,z/q); col.push(...v.color);
      for(let j=0;j<8;j+=2){si.push(v.w[j]||0);sw.push(v.w[j+1]||0)}
      for(let j=0;j<md.length;j++)for(let k=0;k<3;k++)md[j].push(v.p[3+j*3+k]*.001);
      return n;
    });
    g.setIndex(indices);
    g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
    g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(si,4));
    g.setAttribute('skinWeight',new THREE.Float32BufferAttribute(sw,4));
    g.morphAttributes.position=md.map(a=>new THREE.Float32BufferAttribute(a,3));
    g.morphTargetsRelative=src.geometry.morphTargetsRelative;
    const mesh=lzMesh(src,g,bugShell[variant],'Race_'+variant[0].toUpperCase()+variant.slice(1)+'_'+key);
    if(key.startsWith('ForeArm')||(sculptedSpurs&&/^(UpperArm|Hand|Torso)/.test(key))){
      // Keep a close-fitting surface under sleeves. The wrist itself is
      // unchanged, so the knuckle and hand geometry can stay fully exposed.
      const cuff=Float32Array.from(pos),forearm=bones.lowerarm_l,wrist=bones.hand_l;
      const bare=g.attributes.position;
      for(const [i,n] of map){
        const v=verts[i],j=n*3;
        if(i>=bodyCount)continue;
        const along=(Math.abs(v.p[0])-forearm[0])/(wrist[0]-forearm[0]);
        const ease=v=>{const t=Math.min(1,Math.max(0,v));return t*t*(3-2*t)};
        const blend=ease((along+.366)/.19)*(1-ease((along-(female?.68:.19))/(female?.13:.18)));
        for(let k=0;k<3;k++){
          const c=forearm[k]+along*(wrist[k]-forearm[k]);
          const p=k===0?v.p[k]:c+.80*(v.p[k]-c);
          if(sculptedSpurs){
            const amount=smooth(bones.upperarm_l[0]-119,bones.upperarm_l[0]-36,Math.abs(v.p[0]))*smooth(410,516,v.p[1])*(1-ease((along-.49)/.24));
            cuff[j+k]+=amount*(v.p[k]*.001-cuff[j+k]);
          }else cuff[j+k]+=blend*(p*.001-cuff[j+k]);
        }
      }
      const cut=tris.findIndex(i=>i>=bodyCount);
      mesh.userData.sleeve={bare,fit:new THREE.BufferAttribute(cuff,3),cut:sculptedSpurs||cut<0?tris.length:cut,on:false};
    }
    mesh.userData.src=src;
    mesh.morphTargetDictionary=src.morphTargetDictionary;
    mesh.morphTargetInfluences=src.morphTargetInfluences;
    out.push(mesh);
  }
  return out;
}

// Sculpt the neutral Bugfolk build of the creator's human mesh. Work in mm.
// Offset deltas go back to the unposed geometry, preserving the four body sliders.
function sculptStrider(surface,bones,female,low,peaks,shade,longjaw){
  const {verts,faces,sources}=surface;
  const {min,max,exp,sqrt,hypot,sin,cos,abs,pow,atan2,PI}=Math;
  const sat=x=>max(0,min(1,x)), mix=(a,b,t)=>a+t*(b-a);
  const S=(a,b,x)=>{const u=sat((x-a)/(b-a));return u*u*(3-2*u)};
  const bell=x=>exp(-x*x), G=(x,o,w)=>bell((x-o)/w);
  const dict=sources.Torso.morphTargetDictionary||{};
  const thin=3+3*dict.Thin,soft=3+3*dict.Soft;
  const sk=sources.Torso.skeleton.bones;
  const shoulder=bones.upperarm_l[0],elbow=bones.lowerarm_l[0],wrist=bones.hand_l[0];
  const knee=bones.calf_l[1],ankle=bones.foot_l[1];
  const segments=[];
  for(const digit of ['index','middle','ring','pinky','thumb']){
    const joints=['01','02','03','04_leaf'].map(n=>bones[digit+'_'+n+'_l']);
    for(let j=1;j<4;j++){
      const a=joints[j-1],b=joints[j],d=b.map((v,i)=>v-a[i]),len=hypot(...d);
      segments.push([a,d.map(v=>v/len),len,digit==='thumb',j]);
    }
  }
  const N=verts.length;
  const params = (v) => {
    const p=v.p;
    const D=[0,1,2].map(j=>(p[thin+j]||0)*.55+(p[soft+j]||0)*.85);
    const sign=p[0]<0?-1:1;
    const x=abs(p[0]+D[0]),y=p[1]+D[1],z=p[2]+D[2];
    let X=x,Y=y,Z=z;
    let arm=0, leg=0;
    for(let i=0;i<v.w.length;i+=2){
      const b=sk[v.w[i]].name;
      if(/^(upperarm|lowerarm|hand|thumb|index|middle|pinky|ring)/.test(b))arm+=v.w[i+1];
      if(/^(thigh|calf|foot|ball)/.test(b))leg+=v.w[i+1];
    }
    // Pigment, ivory, exposed connective tissue and local height. Every
    // transition follows anatomical landmarks rather than the GLB zone cuts.
    let pigment=.78,ivory=.13,tissue=0,relief=0;
    const groove=(q,w,h,amount=1)=>{
      const k=q/w,cut=bell(k),rim=bell((k-1.85)*.8);
      relief+=h*amount*(.84*rim-.82*cut+.23*bell((k-3.1)/2.1));
      pigment*=max(.05,1+amount*(.23*rim-.85*cut));
      ivory+=amount*.31*rim;
      tissue=max(tissue,.89*amount*cut);
    };
    const armMix=max(S(shoulder-46,shoulder+63,x)*S(435,530,y),arm*S(shoulder-105,shoulder+38,x));
    const legMix=max(S(65,-72,y),leg*S(166,20,y));
    const trunk=(1-armMix)*(1-legMix);
    if(trunk>.001){
      const collar=S(675,757,y),spineZ=-25-29*S(360,650,y);
      const u=x/(female?.88:1);
      const angle=atan2(x,z-spineZ),s=sin(angle),c=cos(angle);
      const front=S(-.1,.43,c),back=S(.01,-.52,c),side=S(.53,.96,s);
      if(shade||longjaw){
        const [dx,dz,light,bone,flex]=(longjaw?longjawTorso:shadeTorso)({x,y,z,female,trunk,s,c,u,front,side,back,collar});
        X+=dx;Z+=dz;
        pigment=mix(pigment,light,trunk);ivory=mix(ivory,bone,trunk);tissue=mix(tissue,flex,trunk);
      }else{
      const waist=G(y,252,144),chest=G(y,529,125);
      // Trim the flanks through the original waist and preserve the shoulder girdle.
      X-=x*(.195*waist+.068*G(y,67,94))*trunk;
      Z-=(z-spineZ)*.163*waist*trunk;
      if(female){
        // Continuous breast shield. Soften the human sternum underneath it.
        Z+=trunk*front*chest*(22*G(u,0,58)-29*G(u,86,48));
      }
      const shell=trunk*S(-45,65,y)*(1-collar);
      const outer=S(238,149,u);
      const keel=G(u,0,26),ridge=G(u,21,12);
      const abdomen=G(y,312,210);
      // Sweeping dorsal and ventral lines break at the lateral membrane.
      const curve=peaks?y-.40*sqrt(u*u+85)-.00091*u*u:y-(.28*(sqrt(u*u+1250)-35)+18*G(u,93,46)-7)*(.48+.48*front);
      const bridge=S(.96,.58,s),sideRibs=1-bridge;
      const cap=S(409,470,y-.21*u);
      const vMask=peaks?shell*S(440,383,curve):shell*(1-cap)*(.11+.89*bridge);
      const belly=front*G(u,0,92)*G(y,240,244);
      pigment+=trunk*(.14*front+.095*chest-.41*side-.34*back+.23*belly);
      ivory+=trunk*front*(.19+.28*belly+keel*.12);
      relief+=shell*(keel*(3+6*front)+chest*8+abdomen*4);
      // Curved sternal scutes with shorter lateral pleats. The lowest line
      // follows the pelvis into the existing upper thigh, never a waist band.
      for(let i=0;i<6;i++){
        const p=peaks?40+61*i:49+i*49+i*i*3.78;
        const d=curve-p+(peaks?1.4:9)*cos(u*.037+i*.58);
        const amount=vMask*(.8+.17*cos(i))*(1-.24*keel);
        groove(d,6.5+i*.44,3.8+i*.53,amount);
        relief+=vMask*(3.3*G(d,22,21)+2.9*G(u,44,21)*G(d,24,31));
        const slit=G(d-.28*(u-92),-9,12)*G(s,.836,.078)*shell;
        pigment*=1-.91*slit;relief-=slit*7;
        // Paired spiracles recessed just behind the lateral edge of each fold.
        const port=G(u,70+6*sin(i*.92),8)*G(d-.57*(u-70),11,13)*front*shell;
        pigment*=1-.89*port;relief-=port*4.1;
        const lip=G(u,63+6*sin(i*.92),9)*G(d-.51*(u-63),12,16)*front*shell;
        ivory+=lip*.48;relief+=lip*2.6;
        groove(y+.26*u-p-75,6.5,4.6,shell*sideRibs*(1-cap)*.63);
        ivory+=amount*G(d,19,10)*G(u,61,18);
      }
      // Radial sockets in the pronotum sweep from the keel to each deltoid.
      const breast = peaks?curve-411:y-458-.16*(sqrt(u*u+380)-20)-34*G(u,116,54);
      const wing = u-(43+.45*(y-496)+13*sin((y-486)/48));
      const stalk=G(wing,0,46)*chest;
      groove(breast,10,7,shell*outer*(front+back*.47)*.92);
      groove(u-3,5,4,shell*S(426,517,y)*(.64*front+.44*back));
      const thorax=shell*front*S(445,511,y)*S(661,589,y);
      const stem=peaks?u-20-.0016*(y-438)**2:u-(6+.21*(y-464)+10*sin((y-456)*.024));
      groove(stem,4.9,3.7,thorax*.71);
      if(peaks){
        const guard=front*shell*S(393,458,y)*S(680,620,y);
        const scallop=y-512-.54*u+.00081*u*u;
        groove(scallop,7,6.3,guard*S(0,42,stem));
        groove(scallop+44,6,4.6,guard*S(0,41,stem));
        groove(stem-33,7,5,guard*.68);
        groove(u-21-.42*(y-310),8,7,back*shell*S(253,388,y));
        relief+=guard*(7*G(stem,-12,11)+4.4*G(scallop,13,10));
        ivory+=guard*(.38*G(stem,-15,10)+.36*G(scallop,14,10));
        X-=trunk*x*.055*waist;
      }
      relief+=5.7*thorax*G(stem,12,15);
      ivory+=.43*thorax*G(stem,10,9);
      groove(wing-22,7,4,shell*front*G(y,574,79));
      groove(y-600-.26*u+16*sin(u*.023),7,5,shell*outer*.51*G(u,104,76));
      groove(y-659-.16*u,6,4,shell*.53);
      relief+=shell*(11*stalk+5*G(u,75,53)*G(y,561,97)+4*ridge*cap);
      pigment*=1+shell*(.28*stalk-.35*side-.19*G(wing,-45,21)*chest);
      ivory+=shell*(.33*G(wing,3,12)*chest+.42*G(u,120,17)*side*abdomen);
      for(let j=0;j<3;j++){
        const slit=G(wing-6*j,47,21)*G(y-.51*u,447+j*19,6.5)*shell*front;
        relief-=slit*6.2; pigment*=1-.86*slit;
        const ray=G(wing,1,32)*G(y-.71*u,458+j*23,5.4)*thorax;
        relief-=ray*2.6; pigment*=1-.47*ray;
      }
      const axilla=trunk*G(u,181,34)*G(y,518,69);
      tissue=max(tissue,.78*axilla);
      // Dorsal wing cases narrow into the lower spine, with a shallow midline sulcus.
      if(back>0){
        const t=trunk*back*S(254,401,y)*S(706,636,y);
        const edge=u-((y-295)*.355+18*G(y,520,80));
        groove(edge,8,10,t);groove(u-7,7,9,t);
        relief+=t*(23*G(edge,-41,53)+12*G(u,54,35));
        pigment*=1-.44*t*G(edge,-33,35);
        ivory+=t*.52*G(edge,-13,9);
        for(let j=0;j<3;j++){
          const rib=edge+17+18*j+.12*(y-488)+6*sin(y*.035+j*.29);
          groove(rib,4.7,3.7,t*S(16,47,u)*.72);
        }
        const fan=G(edge,32,20)*G(y,568,92)*t;
        groove(y-.58*u-493,6,5,fan);
        groove(y-.63*u-461,6,5,fan*.8);
        ivory+=t*G(edge,8,7)*.49;
      }
      // Scaled, tapering throat on the human neck loop. Leave the attachment
      // at the head untouched so that the original neck weights still meet.
      const neck=trunk*S(618,676,y)*S(765,737,y);
      for(let i=0;i<5;i++)groove(y-647-i*21-25*s,4.7,3.4,neck*.73);
      pigment*=1-.51*neck;
      tissue=max(tissue,.48*neck*side);
      const hipLine=y-17-.58*(sqrt(u*u+700)-26);
      groove(hipLine,8,5,trunk*front*S(169,84,u)*.62);
      tissue=max(tissue,.49*G(y,16,76)*front*trunk);
      const yLift=S(655,717,y)*S(758,699,y);
      const r=relief*(1-S(708,741,y));
      X+=s*r;Z+=c*r;
      Y+=5*yLift*trunk*side;
      }
    }
    // Both sets of limbs share a vein structure and medial shading. Track the
    // grain around the bone so that the lines wrap across elbows and knees.
    if(armMix>0||legMix>0){
      const isArm=armMix>legMix,t=isArm?armMix:legMix;
      const a=isArm?(x-shoulder)/(elbow-shoulder):(100-y)/(100-knee);
      const b=isArm?(x-elbow)/(wrist-elbow):(knee-y)/(knee-ankle);
      const k=isArm?elbow-x:y-knee;
      const shaft=1-S(.78,1.06,b);
      const rA=isArm?y-(female?611:603):x-(female?119:126);
      const rB=z-(isArm?(female?-55:-83):mix(-39,-93,S(0,.6,b)));
      const angle=atan2(rA,rB),ca=cos(angle),sa=sin(angle);
      const outside=isArm?sa:sa*.59+ca*.81;
      const external=S(-.55,.75,outside);
      const hinge=G(k,0,isArm?39:58);
      const end=G(b,1,.089);
      const stripe=cos(angle*2.0+.7*sin(3.6*a)-.48);
      const flow=.6*sa+.4*ca;
      let r;
      if(shade||longjaw){
        const [delta,light,bone,flex]=(longjaw?longjawLimb:shadeLimb)({x,y,z,isArm,t,angle,rA,rB,external,a,b,k,shaft,hinge,end,flow});
        r=delta;
        pigment=mix(pigment,light,t);ivory=mix(ivory,bone,t);tissue=max(tissue,flex*t);
      }else{
      const limbIvory=S(-.35,.97,stripe)*(.25+.74*external)*shaft;
      pigment=mix(pigment,.43+.29*external+.35*limbIvory,t);
      ivory=mix(ivory,.04+.86*limbIvory,t);
      tissue=max(tissue,t*(.8*hinge+.52*end+.24*(1-external)));
      relief=0;
      const shoulderCurve=a-.24-.095*ca-.12*sa;
      groove(shoulderCurve,.038,4,t*(.34+.47*external));
      groove(shoulderCurve-.11,.021,3.2,t*(.17+.45*external)*G(stripe,.42,.61));
      groove(a-.86+.12*flow,.029,4.1,t*.83);
      groove(b-.117-.102*flow,.029,4.8,t*.74);
      const flute=abs(sin(angle*1.5+.57*sin(3.5*a)+.4));
      groove(flute-.23,.128,3.5,t*shaft*(1-hinge)*.81);
      const vein=t*shaft*G(flute,.46,.14)*(1-hinge);
      ivory+=vein*.49; relief+=vein*2.3;
      const top=t*external*(1-hinge)*G(a,.42,.36);
      const margin=.81+.32*cos((a-.15)*4.8);
      const vane=abs(sin((angle-margin)*.5))-.42+.14*a;
      groove(vane,.067,3.8,.86*top);
      relief+=top*G(vane,-.102,.115)*3.8;
      ivory+=top*G(vane,-.102,.081)*.42;
      // The angular facets widen at the outside of the forearm and lower leg.
      const carina=G(b,.38,.285)*t*external;
      const blade=angle-(isArm?1.58:.44)-.49*cos(b*4.2);
      groove(abs(sin(blade*.5))-.32+.16*(b-.42),.058,4.6,carina*.89);
      relief+=carina*6*G(blade,0,.32);
      ivory+=carina*.53*G(blade,0,.25);
      pigment+=carina*.25*G(blade,0,.24);
      if(isArm){
        const acromion=t*G(a,.057,.23)*S(-.36,.78,sa);
        relief+=acromion*(7+5*G(ca,.33,.38));
        pigment+=acromion*.25; ivory+=acromion*.31;
      }
      const dashes=G(sin(a*16+cos(angle*3)),0,.33)*G(stripe,-.42,.33)*shaft*t;
      pigment*=1-.61*dashes;relief-=1.85*dashes;
      const line=b+.165*flow;
      groove(line-.72,.027,3.8,t*shaft*.74);
      groove(line-.813,.021,3.1,t*shaft*.57);
      // Distinct polished kneecap and long keel along the metatarsal side.
      const patella=G(k,3,61)*G(ca,1,.33)*t;
      relief+=patella*(10+6*G(sa,0,.22))+G(b,.33,.27)*external*t*(4+6*G(flute,.67,.24));
      groove(abs(sa)-.37+.19*sin(k*.035),.11,3.2,patella*.86);
      ivory+=patella*.48; pigment+=patella*.49;
      const long=t*shaft*(.035*G(b,.32,.23)-.102*G(a,.6,.28)-.052*hinge-(isArm?.022:.083));
      if(peaks){
        const fore=G(b,.34,.28),upper=S(.13,.4,a)*S(1,.82,a);
        relief+=t*shaft*(11*fore+8*G(b,.06,.09)+4.5*G(k,0,55)+(isArm?5:3)*upper);
        groove(k-64-.56*abs(rA)-.36*rB,7,5,t*.84);
        groove(k+74-.56*abs(rA)+.68*rB,7,4.7,t);
        groove(rA-10-.00032*k*k,8,5.5,t*upper*S(-10,32,rB));
        pigment+=.16*t*fore;ivory+=.24*fore*external;
      }
      r=relief+long*min(86,hypot(rA,rB));
      }
      Z+=ca*r;
      if(isArm){
        Y+=sa*r;
        // Keep the hand and finger skeleton. Etch the breaks in each phalanx.
        const d=x-wrist;
        groove(d+2,6,2,.66*t);
        if(d>0){
          const palm=S(3,79,d);
          const knuckle=G(d,female?95:118,30);
          const stria=.5+.5*cos((z+(female?13:27))*.224-.023*d);
          const top=S(602,632,y);
          Y+=t*top*palm*(knuckle*6+4*stria);
          pigment*=1-palm*(.31-.36*stria);
          ivory+=knuckle*stria*.63;
          // Map each digit to its own phalanges so the folds follow the grip.
          let best=1e6,F;
          for(const [[i,j,k],[dx,dy,dz],len,thumb,part] of segments){
            const dist=(x-i)*dx+(y-j)*dy+(z-k)*dz;
            const f=max(0,min(len,dist)),u=x-i-f*dx,v=y-j-f*dy,w=z-k-f*dz;
            const rr=u*u+v*v+w*w;
            if(rr<best){best=rr;F=[u,v,w,f/len,part,thumb,dist]}
          }
          const [u,v,w,f,j,,dx]=F;
          const influence=S(31,13,sqrt(best))*S(-16,4,j===1?dx:6);
          const edge=G(f,.18,.117)+.41*G(f,.88,.105);
          const flex=G(f,.035,.106)+G(f,1,.065);
          const expand=influence*(.19*edge-.17*flex+.064*G(f,.41,.29));
          X+=u*expand;Y+=v*expand;Z+=w*expand;
          const spread=S(42,153,d)*S(0,48,d)*(longjaw?.165:shade?.18:.14);
          if(longjaw) {X+=.052*d; ivory+=.51*stria*palm; pigment+=.21*stria*palm;Y+=2.8*top*stria*palm;}
          if(shade) {X+=.061*d;ivory+=.33*stria*palm; pigment+=.16*stria*palm;}
          Z+=spread*(z+(female?49:67));
          pigment*=1+influence*(.61*edge+.23*G(f,.46,.28));
          ivory+=influence*.49*edge;tissue=max(tissue,flex*.77*influence);
        }
      }else{
        X+=sa*r;
        // A more pronounced hock and spring through the heel. Keep the sole
        // planted and keep the upper thigh continuous with the original pelvis.
        Z+=t*((longjaw?42:shade?40:34)*G(k,0,172)-(longjaw?62:shade?64:54)*G(b,.74,.25));
        X+=t*(x-125)*(-.1*G(b,.52,.42));
        const foot=S(-766,-875,y);
        const toe=S(-49,95,z);
        const ground=S(-954,-876,y);
        Y+=foot*(1-toe)*(longjaw?65:shade?73:55)*S(38,-95,z);
        Z+=foot*toe*34;
        X+=foot*toe*(x-133)*.23;
        if(foot>.01){
          const flutes=.5+.5*cos((x-102)*.206-.008*(z-85));
          const tendons=foot*toe*ground;
          const instep=y+900+.48*(z-26)-.42*abs(x-135);
          const scute=G(instep,17,8)+.74*G(instep,43,6);
          const flex=G(instep,5,6)+.75*G(instep,35,4);
          const knuckle=G(z,82,19)*flutes;
          Y+=tendons*(5+18*flutes+9*knuckle+6*scute-3*flex);
          Z+=foot*(5*scute-3*flex+7*G(z,112,31)*flutes);
          pigment*=1+toe*foot*(-.24+.33*flutes)+.36*scute;
          ivory+=foot*(toe*.45*flutes+.57*scute+.28*knuckle);
          tissue=max(tissue,foot*max(toe*(1-flutes)*.78,flex*.84));
        }
      }
    }
    if(peaks)v.rest=[sign*x,y,z];
    v.xyz=[sign*X-D[0],Y-D[1],Z-D[2]];
    v.default=[sign*X,Y,Z];
    const light=max(.062,pigment)*(1-.77*sat(tissue)),pale=sat(ivory);
    v.color=[light*(.77+1.14*pale),light*(.49+1.52*pale),light*(.51+1.88*pale)];
  };
  for(let i=0;i<N;i++)params(verts[i]);
  if(peaks)spinedGrow(verts,peaks);
  striderExtremities(surface,bones,female,low,!!peaks,shade,longjaw);
}

// Anchor keratin outgrowths to the surface of the shaped donor mesh. Carry
// the same weights through each root, switching to the last finger bone at tips.
function striderExtremities({verts,faces,sources},bones,female,low,spined,shade,longjaw){
  const {PI,sin,cos,max,min,hypot,abs}=Math;
  const add=(a,b,t=1)=>a.map((v,i)=>v+t*b[i]);
  const unit=a=>a.map(x=>x/(hypot(...a)||1));
  const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x];
  const boneIndex=new Map(sources.Torso.skeleton.bones.map((b,i)=>[b.name,i]));
  const zones={};
  for(const [a,b,c,key] of faces){
    const set=zones[key]||=new Set();set.add(a);set.add(b);set.add(c);
  }
  function grow(key,at,axis,bend,length,size,claw,rig){
    const n=low?8:13,h=low?7:13;
    const dir=unit(axis),radial=unit(cross(dir,bend));
    let id=-1,best=Infinity;
    for(const i of zones[key]){
      const p=verts[i].default;
      const d=(p[0]-at[0])**2+(p[1]-at[1])**2+(p[2]-at[2])**2;
      if(d<best){best=d;id=i}
    }
    const v=verts[id],base=add(v.xyz,dir,-.87*size);
    const index=boneIndex.get(rig);
    for(let j=0;j<=h;j++){
      const t=j/h,q=1-t;
      const centre=add(add(base,dir,t*length),bend,t*t);
      const tangent=unit(add(dir,bend,2*t/length)),perp=cross(tangent,radial);
      const pad=Math.exp(-((t-.28)**2)/.013),joint=Math.exp(-((t-.41)**2)/.0019);
      const radius=size*q**.82*(1+.24*pad-.115*joint+.03*sin(t*27))+.04;
      const k=claw?.058+.54*q**2+.51*pad-.13*joint:.13+1.32*q+.16*pad;
      for(let a=0;a<n;a++){
        const angle=2*PI*a/n;
        const xyz=add(add(centre,radial,radius*cos(angle)),perp,radius*.83*sin(angle));
        const i=verts.length,l=a?i-1:i+n-1;
        verts.push({xyz,color:[k,k*(claw?.74:1.02),k*(claw?.65:1.19)],p:v.p,w:index===undefined?v.w:[index,1]});
        if(j)faces.push([l-n,i-n,i,key],[l-n,i,l,key]);
      }
    }
  }
  for(const side of ['l','r']){
    const s=side==='l'?1:-1, end='_'+side.toUpperCase();
    for(const name of ['thumb','index','middle','ring','pinky']){
      const a=bones[name+'_03_'+side],b=bones[name+'_04_leaf_'+side],d=unit(add(b,a,-1));
      const f=add(b,d,7);
      f[2]+=.14*(b[2]+(female?49:67));
      grow('Hand'+end,f,add(d,[0,.21,0]),[3*s,longjaw?-46:shade?-39:-29,3],name==='thumb'?(longjaw?56:shade?52:43):(longjaw?77:shade?71:spined?65:55),name==='pinky'?8:10,true,name+'_03_'+side);
    }
    for(let j=0;j<4;j++){
      const x=95+j*36;
      grow('Foot'+end,[s*x,-923+(female?6:0),181+14*(1-j)],[s*(j-1.25)*.21,.38,1],[5*(j-1)*s,shade?-48:-41,2],(longjaw?82:shade?89:74)-4*j,(shade?20:18.5)-1.42*j,true,'ball_'+side);
    }
    if(spined)continue;
    const elbow=bones['lowerarm_'+side],knee=bones['calf_'+side];
    for(let j=0;j<3;j++){
      grow('ForeArm'+end,add(elbow,[s*(67+54*j),53,-34]),[-s*.41,.94,-.39],[-s*29,-12,-6],67-j*12,15-2*j,false);
      grow('Shin'+end,add(knee,[32*s,-172-58*j,-130]),[.19*s,.44,-1],[4*s,32,-2],59-j*9,15-2*j,false);
    }
    grow('Foot'+end,[139*s,-843,-187],[s*.18,.34,-1],[3*s,24,4],46,14,false);
  }
}

// Bridge the actual open collar of the subdivided human torso to the
// small of the Strider's neck. Both boundaries carry full morph and skin data.
function striderThroat(B,head,id){
  const torso=B.exo?.[id]?.find(m=>m.name.endsWith('_Torso'))?.geometry;
  if(!torso)return;
  const pos=head.attributes.position,ts=torso.attributes.position;
  const tris=[],src=head.index.array;
  for(let i=0;i<src.length;i+=3){
    const a=src[i],b=src[i+1],c=src[i+2];
    if(Math.min(pos.getY(a),pos.getY(b),pos.getY(c))>(id==='longjaw'?.776:id==='spined'?.782:.786))tris.push(a,b,c);
  }
  function contour(p,indices,neck){
    const edges=new Map(),n=p.count;
    for(let i=0;i<indices.length;i++){
      const a=indices[i],b=indices[i%3===2?i-2:i+1];
      if(neck && (p.getY(a)<.70||p.getY(b)<.70||Math.abs(p.getX(a))>.12||Math.abs(p.getX(b))>.12))continue;
      const key=Math.min(a,b)*n+Math.max(a,b);
      if(edges.has(key))edges.delete(key);else edges.set(key,[a,b]);
    }
    const adjacent=new Map(),links=i=>{if(!adjacent.has(i))adjacent.set(i,[]);return adjacent.get(i)};
    for(const [a,b] of edges.values()){links(a).push(b);links(b).push(a)}
    const verts=[...adjacent.keys()];
    if(verts.length<6||verts.some(i=>links(i).length!==2))return;
    const mid=verts.reduce((v,i)=>v+p.getZ(i),0)/verts.length;
    const score=i=>Math.abs(Math.atan2(p.getX(i),p.getZ(i)-mid));
    const ring=[verts.reduce((a,b)=>score(a)<score(b)?a:b)];
    while(ring.length<=verts.length){
      const prev=ring.at(-2),next=links(ring.at(-1)).find(v=>v!==prev);
      if(next===ring[0])break;
      ring.push(next);
    }
    if(ring.length!==verts.length)return;
    if(p.getX(ring[2])<p.getX(ring.at(-2)))ring.push(...ring.splice(1).reverse());
    // Arc length keeps the connecting strips evenly spaced around both loops.
    const length=[0];ring.push(ring[0]);
    for(let j=1;j<ring.length;j++){
      const a=ring[j-1],b=ring[j];
      length.push(length.at(-1)+Math.hypot(p.getX(a)-p.getX(b),p.getZ(a)-p.getZ(b)));
    }
    return {ring,u:length.map(v=>v/length.at(-1))};
  }
  const base=contour(ts,torso.index.array,true),upper=contour(pos,tris,false);
  if(!base||!upper)return;
  const channels=g=>[g.attributes.position,g.attributes.color,g.attributes.skinIndex,g.attributes.skinWeight,...g.morphAttributes.position];
  const A=channels(head),D=channels(torso);
  const read=(parts,i)=>parts.map(a=>Array.from({length:a.itemSize},(_,k)=>a.getComponent(i,k)));
  const out=A.map(a=>Array.from(a.array));
  const append=row=>{
    const i=out[0].length/3;
    row.forEach((a,j)=>out[j].push(...a));return i;
  };
  const blend=(a,b,t)=>{
    const r=a.map((p,j)=>p.map((v,k)=>v+(b[j][k]-v)*t));
    const w={};
    for(const [q,f]of [[a,1-t],[b,t]])for(let i=0;i<4;i++)w[q[2][i]]=(w[q[2][i]]||0)+f*q[3][i];
    const first=Object.entries(w).sort((a,b)=>b[1]-a[1]).slice(0,4);
    const total=first.reduce((s,p)=>s+p[1],0)||1;
    for(let i=0;i<4;i++){r[2][i]=first[i]?+first[i][0]:0;r[3][i]=(first[i]?.[1]||0)/total}
    return r;
  };
  const lower=base.ring.map(i=>read(D,i));
  const bottom=lower.slice(0,-1).map(append);bottom.push(bottom[0]);
  let last=bottom;
  const n=upper.ring.length-1;
  for(let j=1;j<=7;j++){
    const t=j/7,row=[];
    let k=0;
    for(let h=0;h<n;h++){
      const u=upper.u[h];
      if(j===7){row.push(upper.ring[h]);continue}
      while(base.u[k+1]<u)k++;
      const v=blend(lower[k],lower[k+1],(u-base.u[k])/(base.u[k+1]-base.u[k]||1));
      const r=blend(v,read(A,upper.ring[h]),t);
      const a=2*Math.PI*u, phase=t*4*Math.PI+1.6*Math.cos(2*a);
      const radius=Math.sin(t*Math.PI)*(.0018*Math.sin(phase)-.001);
      r[0][0]+=radius*Math.sin(a); r[0][2]+=radius*Math.cos(a);
      r[1]=r[1].map(c=>c*(1+.32*Math.sin(phase)*Math.sin(t*Math.PI)));
      row.push(append(r));
    }
    row.push(row[0]);
    const u0=j===1?base.u:upper.u;
    for(let a=0,b=0;a<last.length-1||b<n;){
      if(b===n||u0[a+1]<=upper.u[b+1]){tris.push(last[a],last[a+1],row[b]);a++}
      else {tris.push(last[a],row[b+1],row[b]);b++}
    }
    last=row;
  }
  for(let i=0;i<4;i++){
    const Attr=i===2?THREE.Uint16BufferAttribute:THREE.Float32BufferAttribute;
    head.setAttribute(['position','color','skinIndex','skinWeight'][i],new Attr(out[i],A[i].itemSize));
  }
  head.morphAttributes.position=out.slice(4).map(a=>new THREE.Float32BufferAttribute(a,3));
  head.setIndex(tris);head.deleteAttribute('normal');head.computeVertexNormals();
  const n1=head.attributes.normal,n0=torso.attributes.normal;
  for(let i=0;i<bottom.length-1;i++){
    const a=base.ring[i],b=bottom[i],v=new THREE.Vector3().fromBufferAttribute(n0,a);
    v.add(new THREE.Vector3().fromBufferAttribute(n1,b)).normalize();
    n0.setXYZ(a,v.x,v.y,v.z);n1.setXYZ(b,v.x,v.y,v.z);
  }
  n0.needsUpdate=true;
  head.userData.collar=bottom.length-1;
}


// Bind each shell to the same skeleton, source visibility and morph controls as its underlying body part.
const striderCoat = (vertexColors) => {
  const mat = new THREE.MeshStandardMaterial({vertexColors,side:THREE.DoubleSide,metalness:.13,roughness:.4});
  mat.onBeforeCompile = sh => {
    sh.uniforms.stLook=RSC.mark;
    sh.uniforms.stStain=RSC.col2;
    sh.uniforms.stAmt=RSC.markAmt;
    sh.uniforms.stSize=RSC.markSize;
    sh.uniforms.stShine=RSC.sheen;
    sh.vertexShader = 'varying vec3 vShell;\n'+sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvShell=position;');
    sh.fragmentShader = `
    varying vec3 vShell;
    uniform float stLook,stAmt,stSize;
    uniform vec3 stStain,stShine;
    float strHash(vec3 v){v=fract(v*.1031);v+=dot(v,v.yzx+33.33);return fract((v.x+v.y)*v.z);}
    float strNoise(vec3 v){
      vec3 i=floor(v),q=fract(v); q=q*q*(3.-2.*q);
      vec2 z=vec2(0.,1.);
      return mix(mix(mix(strHash(i),strHash(i+z.yxx),q.x),mix(strHash(i+z.xyx),strHash(i+z.yyx),q.x),q.y),
       mix(mix(strHash(i+z.xxy),strHash(i+z.yxy),q.x),mix(strHash(i+z.xyy),strHash(i+1.),q.x),q.y),q.z);
    }\n`+sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      // Coordinates stay in the bind pose. Veining and wear run uninterrupted
      // across all material cuts, even on bent elbows and flexed knuckles.
      vec3 sp=vShell*36.;
      float footprint=length(fwidth(sp));
      float fade=1.-smoothstep(.024,.12,footprint);
      float coarse=1.-smoothstep(.075,.29,footprint);
      float patches=strNoise(sp*.58);
      float base=strNoise(sp);
      float chips=strNoise(sp*4.1);
      float grain=mix(.5,strNoise(sp*9.3),coarse);
      float pores=mix(.5,strNoise(sp*19.),fade);
      float wash=base*.46+chips*.31+grain*.23;
      float prominence=clamp(dot(vColor.rgb,vec3(.39,.39,.22))*.51,0.,1.);
      float ridges=smoothstep(.29,.78,prominence+.49*(wash-.5));
      float thread=sp.x*3.3-sp.y*5.7+sp.z*4.+base*8.+chips*2.;
      float veins=pow(max(0.,sin(thread)),9.)*coarse;
      float cut=smoothstep(.60,.75,.47*chips+.29*patches+.24*grain);
      float flecks=smoothstep(.63,.8,.5*grain+.18*pores+.32*wash);
      vec3 enamel=diffuseColor.rgb;
      if(stLook>2.5 && stLook<3.5){
        float stain=strNoise(vShell/stSize)*.58+.25*chips+.17*grain;
        float tide=smoothstep(.422,.575,stain);
        enamel=mix(enamel,stStain*vColor.rgb,clamp(stAmt*1.24*tide,0.,1.));
      }else if(stLook>5.5){
        float edge=smoothstep(.45,.76,prominence+wash*.8-.4);
        enamel=mix(enamel,stStain*(.39+.81*prominence),clamp(stAmt*(1.79*edge+.91*flecks),0.,1.));
      }else{
        float rust=smoothstep(.46,.68,patches*.56+.28*chips+.16*grain);
        enamel*=mix(vec3(.84,.95,1.12),vec3(.91,.52,.33),rust);
        enamel+=stShine*ridges*.49;
      }
      enamel*=mix(vec3(.43,.37,.32),vec3(1.38,1.33,1.29),smoothstep(.22,.74,wash));
      float pepper=smoothstep(.64,.78,grain*.43+pores*.24+chips*.33);
      enamel*=1.-.53*cut-.28*pepper-.11*veins;
      enamel+=vec3(.18,.128,.076)*flecks*(.22+prominence);
      diffuseColor.rgb=enamel*(1.+.36*(pores-.5)+.14*(grain-.5));
      float striderHeight=(.19*grain+.29*pores-.31*cut+.14*flecks-.21*veins)*.00059;
    `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor+.12-.14*ridges+.33*(wash-.5)+.22*(pores-.5),.25,.83);
    `).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      vec3 sdx=dFdx(-vViewPosition),sdy=dFdy(-vViewPosition);
      vec3 s1=cross(sdy,normal),s2=cross(normal,sdx);
      float det=dot(sdx,s1)*faceDirection;
      vec3 grad=sign(det)*(s1*dFdx(striderHeight)+s2*dFdy(striderHeight));
      normal=normalize(max(1.e-13,abs(det))*normal-grad);
    `);
  };
  return mat;
};
const striderHidden=new THREE.MeshBasicMaterial({visible:false});
const striderShell=striderCoat(true),striderHead=striderCoat(true),striderHorn=striderCoat(true);
function striderClothing(B,active,pieces,mat){
  const worn=active?B.outfits?.[state.outfit]:null;
  const sleeves=!!worn?.some(m=>m.visible&&m.userData.piece==='Sleeves');
  for(const m of pieces){
    const s=m.userData.sleeve;
    if(!s||s.on===sleeves)continue;
    s.on=sleeves;
    m.geometry.setAttribute('position',sleeves?s.fit:s.bare);
    m.geometry.setDrawRange(0,sleeves?s.cut:Infinity);
  }
  // Outfits include a patch of the donor's exposed neck and arms. Keep its
  // clipping mask, restore its exact material when leaving the Strider head.
  for(const group of Object.values(B.outfits||{}))for(const m of group){
    if(!m.userData.zoneTris)continue;
    if(worn===group && m.userData.outfitSkin){m.material=mat;}else if(worn===group && m.material.name==='Skin'){
      const g=m.geometry;
      if(!m.userData.striderTint){
        const rgb=[];
        for(let i=0;i<g.attributes.position.count;i++)rgb.push(.46,.34,.31);
        m.userData.striderTint=new THREE.Float32BufferAttribute(rgb,3);
      }
      m.userData.outfitSkin=m.material;
      m.userData.previousTint=g.attributes.color;
      g.setAttribute('color',m.userData.striderTint);
      m.material=mat;
    }else if(worn!==group && m.userData.outfitSkin){
      m.material=m.userData.outfitSkin;
      if(m.userData.previousTint)m.geometry.setAttribute('color',m.userData.previousTint);
      else m.geometry.deleteAttribute('color');
      delete m.userData.outfitSkin;
    }
  }
}
function striderPigment(g,data){
 const a=atob(data),tint=[];
 for(let i=0;i<a.length;i++){
   const k=a.charCodeAt(i)/96;
   tint.push(k*(.57+.38*k),k*(.37+.54*k),k*(.39+.45*k))
 }
 g.setAttribute('color',new THREE.Float32BufferAttribute(tint,3));
}

const spinedMat=striderCoat(true);
const spinedPaint=spinedMat.onBeforeCompile;
spinedMat.onBeforeCompile=sh=>{
  spinedPaint(sh);
  sh.fragmentShader=sh.fragmentShader.replace('vShell*36.', 'vShell*31.').replace('vec3(.91,.52,.33)','vec3(.87,.43,.28)').replace('stAmt*1.24','stAmt*1.33').replace('*.00059','*.00071');
};
const bugShell={strider:striderShell,spined:spinedMat,shade:shadeMat,longjaw:longjawMat};
