// Per-preset dimensions and contours are measured in the unposed FACE_FRAME (mm).
const portraitProfiles = /*FACES_DATA*/;
const portraitBrow = {value:new THREE.Color()};
const portraitEyes = new Map();
function portraitIris(id, swatch) {
  const {eye,hi,lo,range,profile}=portraitProfiles[id];
  const elf=state.race==='elf',kin=elf||state.race==='half-elf';
  const key=id+'|'+swatch+(kin?'|'+state.race:'');
  if(portraitEyes.has(key))return portraitEyes.get(key);
  for(const [k,old] of portraitEyes)if(k.startsWith(id+'|')){
    old.dispose();portraitEyes.delete(k);
  }
  const [left,right]=range, [ex,ey]=eye;
  const female=id.startsWith('fc-');
  const {cos,sin,sqrt,hypot,pow,exp,atan2,max,min,abs,round,floor}=Math;
  const G=(x,a)=>exp(-x*x/(a*a)), S=smooth;
  const W=512,H=192,rgba=new Uint8Array(W*H*4);
  const color=new THREE.Color(swatch).toArray();
  function interp(p,x) {
    const u=(p.length-1)*max(0,min(1,(x-left)/(right-left)));
    const i=min(p.length-2,floor(u));
    return p[i]+(p[i+1]-p[i])*(u-i);
  }
  const cx=ex+(kin?(female?1.16:-.57):female?1.05:-.18);
  const cy=interp(lo,cx)*.5+interp(hi,cx)*.5+(kin?(female?1.3:.94):female?1.25:(id==='md-scoundrel'?.26:profile[5]>.5?.61:.96));
  const radius=kin ? (right-left)*(female?.222:.239)*(elf?1.01:.99) : profile[0]*(female?1.144:1.073);
  const gamma=x=>round(255*min(1,1.055*pow(max(.0032,x),1/2.4)-.055));
  for(let i=0;i<W;i++){
    const px=(i+.5)/4-64,u=abs(px),x=(px<0?-1:1)*(u-cx)/(radius*.941);
    const upper=interp(hi,u),lower=interp(lo,u);
    for(let j=0;j<H;j++){
      const y0=ey-24+(j+.5)/4, y=(y0-cy)/radius*(kin?(female?.80:.835):.824);
      const a=atan2(y,x),r=hypot(x,y);
      const lid=upper-y0;
      const shade=(.27+.73*S(.1,5.3,lid))*(.21+.79*S(.05,1.49,lid))*(.49+.51*S(-.1,.92,y0-lower));
      const warm=G(u-left,5)+.57*G(u-right,4);
      const lowerEdge=S(-1.4,1.5,y0-lower);
      const side=(.31+.69*G(u-cx,14))*(.21+.79*S(0,5,min(u-left,right-u)));
      let reflect=.015;
      const amt=S(1.03,.935,r);
      const twist=a+.048*sin(11*a+2*r)+.016*cos(17*a+5*r);
      const rays=.98+.17*sin(twist*41)+.115*sin(twist*72+r*7)+.16*sin(17*a-5*r);
      const lit=(1.02-.55*y)*rays*(.18+.82*S(1,.766,r))*(.33+.67*S(.36,.52,r));
      const edge=G(r-.61-.046*cos(17*a),.096);
      const pupil=kin?S(.45,.539,r):S(.419,.49,r);
      const glint=G(hypot(x+.31,y-.204),kin?.102:.129)*1.56+G(hypot(x-.28,y+.363),kin?.083:.068)*.41;
      const water=G(y0-lower-.36,.18)*G(u-ex,11);
      const idx=(j*W+i)*4;
      for(let k=0;k<3;k++){
        const white=((kin?.395:.628)-.024*k)*(.76+.24*lowerEdge)*side*(1-warm*[.29,.55,.6][k]);
        const iris=(color[k]*lit*(elf?1.12:kin?1.02:1)+(kin?.09:.048)*edge*[1,.65,.18][k]+.004)*pupil+.004*(1-pupil);
        const wet=amt*(.012+.034*G(y-.26,.22)*G(x,.52))+.062*water+.96*glint;
        rgba[idx+k]=gamma((white*(1-amt)+iris*amt)*shade+wet+(kin?.082*G(x+.43,.24)*G(y-.21,.13):0));
      }
      rgba[idx+3]=255;
    }
  }
  const tex=new THREE.DataTexture(rgba,W,H);
  tex.colorSpace=THREE.SRGBColorSpace;
  tex.generateMipmaps=true;
  tex.magFilter=THREE.LinearFilter;tex.minFilter=THREE.LinearMipmapLinearFilter;
  tex.needsUpdate=true;
  portraitEyes.set(key,tex);
  return tex;
}
function portraitMaterial(mt,map) {
  mt.map=map;
  mt.userData.portrait=true;
  mt.vertexColors=false;
  mt.transparent=false;mt.alphaTest=0;
  mt.onBeforeCompile=sh=>{
    sh.uniforms.portraitBrow=portraitBrow;
    portraitEars(mt,sh);
    if (mt.alphaMap) sh.fragmentShader=sh.fragmentShader.replace('#include <alphamap_fragment>',
      'float whiskerCover = texture2D(alphaMap,vMapUv).r;\n'+
      'diffuseColor.rgb = mix(diffuseColor.rgb,portraitBrow*(0.46+0.46*diffuseColor.rgb),whiskerCover);');
    sh.fragmentShader='uniform vec3 portraitBrow;\n'+sh.fragmentShader.replace('#include <map_fragment>',
     'vec4 pigmentFace=texture2D(map,vMapUv);\n'+
     'diffuseColor.rgb=mix(portraitBrow, diffuseColor.rgb*pigmentFace.rgb/0.7084,pigmentFace.a);');
  };
  mt.customProgramCacheKey=()=>'nornePortrait1';
  mt.needsUpdate=true;
}
async function sculptPortrait(B,ms,fd){
  const id=fd.id,landmarks=portraitProfiles[id];
  if(!landmarks)return;
  const F=FACE_FRAME[B.tag],female=B.tag==='female',rogue=id==='md-scoundrel';
  const {eye,profile,mouth,width}=landmarks;
  const [ex,ey]=eye,[radius,rise,arch,thick,sun,age,freckle,lift,jaw,cheek,nose]=profile;
  const [map]=await Promise.all([getTex('assets/portrait-'+id+'.webp',true),
      isElven(state.race) && getTex(elvenMap(state.race,id),true)]);
  const {abs,exp,min,max}=Math,S=smooth;
  const G=(x,w)=>exp(-x*x/(w*w));
  const turn=female?.107:rogue?.092:.085;
  const orbit=female?.161:.046;
  for(const m of ms){
    const mt=m.material;
    // Narrowing from the race handles compounds the carved temples and jaw.
    m.userData.raceNarrow=fd.raceNarrow??(id==='noble'||id==='hawk-noble'?.34:female?.57:.64);
    if(mt.name==='Brow'||mt.name==='Lash'){
      // The brow mask and lid margin are now attached to the expression surface.
      m.userData.grid=true;continue;
    }
    const skin=mt.name==='Skin',isEye=['Iris','Pupil','Sclera','PortraitEye'].includes(mt.name);
    if(!skin&&!isEye)continue;
    const g=m.geometry,orig=floatMesh(B,m),R=restMesh(B,m);
    const pos=g.attributes.position,v=new THREE.Vector3(),inverse=orig.M.clone().invert();
    const uv=new Float32Array(pos.count*2);
    const originalNormal=g.attributes.normal.array.slice();
    // Keep the unposed GLB coordinates, before the human pass or subdivision.
    m.userData.portraitBind={id,R,originalNormal,skin};
    for(let i=0;i<pos.count;i++){
      const w=R.weld[i]*3;
      const px=1000*(R.pos[w]-F.o[0])/F.s[0],x=abs(px),side=px<0?-1:1;
      const y=1000*(R.pos[w+1]-F.o[1])/F.s[1],z=1000*(R.pos[w+2]-F.o[2])/F.s[2];
      const O=(u,v,s,t)=>G(x-u,s)*G(y-v,t);
      const front=S(-117,-57,z)*S(-93,-61,y)*S(115,75,y);
      const zone=isEye?1:S(-85,-58,z)*S(4,22,y)*S(79,57,y)*S(4,15,x)*S(78,59,x);
      const ax=x-ex,ay=y-ey;
      // Ease the steep outer corners and seat the eyeballs, rims and ducts together.
      let dx=zone*(-(female?2.12:1.0)-orbit*ax);
      const half=.5*(landmarks.range[1]-landmarks.range[0]);
      const taper=S(.38,1.22,abs(ax)/half);
      let dy=zone*(-turn*ax-(female?.12:.068)*ay+(female?.7:-.76)
        -(.369*taper)*ay*G(ay,10.6));
      if(!isEye){
        const lid=G(ax,half)*G(ay-4.6,3.9)*S(-57,-37,z);
        dy-=lid*(female?.29:age<.39?.53:age>.8?-1.20:-.36);
      }
      let dz=zone*(female?.7:.48);
      if(skin){
        const line=mouth[0],muzzle=O(0,line,width*1.37,19);
        const lips=S(width+4,width-5,x)*G(y-line,11);
        const dl=G(x-width+1.7,8.5)*G(y-line,12.5);
        const jawPlane=O(57,-38,25,31),tip=O(0,-63,25,18);
        const ridge=O(35,ey+14,25,10),malar=O(42,13,20,14);
        const cheekFlat=O(49,-15,23,18);
        const alar=O(13,-6,9,7),bridge=O(4,20,9,24);
        const subtle=O(20,6,15,15),sideNose=O(15,17,6,17);
        const broad=id==='brawler'||id==='fc-matron'||id==='stern-veteran';
        const fine=id==='noble'||id==='fc-inquisitor'||id==='md-scoundrel';
        const soft=['lad','fc-bright','fc-gentle','sunny'].includes(id);
        const jawHinge=O(58,-29,22,24),bone=O(54,18,20,15),lipcurve=O(9,line-4,14,6);
        const widthFactor=broad?1.63:soft?.62:fine?-1.22:0;
        dx+=front*(widthFactor*jawHinge+1.71*bone*(fine?1.4:.48)+
           (female?-2.86:-2.38)*O(67,-12,17,27)+
           (soft?.04:broad?.067:-.011)*x*muzzle);
        dy+=front*((broad?-1.49:fine?-.92:soft?2.18:.88)*tip+(.46*bone));
        dz+=front*((broad?1.8:soft?2.41:fine?-1.1:.18)*O(33,-3,26,21)+
           (female?.94:.76)*lipcurve-1.43*O(0,line-13,14,5)+.92*bone);
        dx+=front*(jaw*jawPlane+(.87+.21*cheek)*malar-.89*cheekFlat+
            (female?.032:-.027)*x*muzzle+nose*alar+
            .37*nose*bridge*S(0,5,x)+.72*tip*S(0,17,x));
        dy+=front*(lift*dl+side*.57*dl+side*.72*ridge+.96*tip+
            (female?-1.46:1.08)*muzzle+.37*G(x-7,4.4)*G(y-line-6,4.9)-
            (female?.62:1.33)*O(2,-1,10,8)+.47*side*alar);
        dz+=front*(cheek*malar-(.96+1.93*age)*cheekFlat+
           (female?1.33:3.4)*ridge+1.45*G(ax,19)*G(ay+9,4.8)-
           .93*sideNose+.69*alar+(female?1.1:1.62)*bridge+
           (female?-.67:-2.79)*O(4,0,8.7,7.2)+.89*subtle+
           (.36+1.16*age)*tip+.91*G(x-4,2.7)*G(y-line-12,6.0)-
           .76*G(x,2.3)*G(y-line-12,6.6)-
           1.51*dl+1.62*lips+.46*G(x,14)*G(y-line+5.8,2.7));
        if(id==='brawler')dx+=front*side*1.75*bridge;
        if(id==='hawk-noble'||id==='fc-inquisitor')dz+=front*2.9*bridge;
        if(rogue)dy+=1.87*side*dl*front;
        // UVs are fixed in the undeformed bind pose. Roll the projection away
        // from the skull behind each ear, to prevent details on the back.
        const wrap=S(-60,-109,z);
        const u=px+side*78*wrap;
        const back=S(-127,-172,z);
        uv[2*i]=max(.001,min(.999,(u+96)/192));
        uv[2*i+1]=max(.001,min(.999,(y+88)/208+back));
      }else{
        uv[i*2]=(px+64)/128;uv[i*2+1]=(y-ey+24)/48;
      }
      v.set(F.o[0]+(px+side*dx)*.001*F.s[0],F.o[1]+(y+dy)*.001*F.s[1],F.o[2]+(z+dz)*.001*F.s[2]).applyMatrix4(inverse);
      pos.setXYZ(i,v.x,v.y,v.z);
    }
    g.setAttribute('uv',new THREE.BufferAttribute(uv,2));
    if(skin){
      portraitMaterial(mt,map);
      mt.userData.baseMap=map;
      const frame=new THREE.Matrix4().makeScale(...F.s.map(s=>1000/s));
      frame.multiply(new THREE.Matrix4().makeTranslation(...F.o.map(x=>-x))).multiply(orig.M);
      mt.userData.earFrame={value:frame};
      mt.userData.earStrength={value:0};
      g.setAttribute('mouthInside',portraitMouthMask(R,F,landmarks));
      portraitSoften(m,R,originalNormal,F,orig);
      portraitMoods(m,R,F,orig,landmarks);
      if(!B.lod)portraitRefine(m,R,F);
    }else{
      mt.name='PortraitEye';mt.userData.eyeId=id;
      mt.roughness=.385;mt.vertexColors=false;
      mt.color.set(0xffffff);
      mt.map=portraitIris(id,EYES[state.eye][1]);mt.needsUpdate=true;
    }
    delete g.userData.orig;delete g.userData.rest;
    g.computeBoundingSphere();
  }
}

