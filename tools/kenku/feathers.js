// Individual curved vanes. Strips share a shaft, but have their own width,
// sweep, tip, raised keel and split edges. UVs follow each shaft in motion.
crowVane.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec2 crowUV;\n'+shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\n crowUV=uv;');
  shader.fragmentShader='varying vec2 crowUV;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    float crowF=abs(crowUV.x), crowT=crowUV.y;
    float strand=153.0*(crowT-.167*crowF-.079*crowF*crowF+.011*sin(24.*crowT+crowF*3.));
    float aa=1.-smoothstep(1.8,5.4,fwidth(strand));
    float ray=sin(strand)+.42*sin(2.3*strand+3.*crowF);
    float shaft=1.-smoothstep(.008,.05+fwidth(crowF),crowF);
    diffuseColor.rgb*=1.+.245*aa*ray+.53*shaft*(1.-smoothstep(.36,.95,crowT));
    diffuseColor.rgb*=1.-.18*smoothstep(.72,.99,crowF);
    float crowBump=(.000042*ray+.000125*shaft);
  `).replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    vec3 crowX=dFdx(-vViewPosition),crowY=dFdy(-vViewPosition);
    vec3 crowA=cross(crowY,normal),crowB=cross(normal,crowX);
    float crowD=dot(crowX,crowA);
    normal=normalize(max(1.e-12,abs(crowD))*normal-sign(crowD)*(crowA*dFdx(crowBump)+crowB*dFdy(crowBump)));
  `).replace('#include <emissivemap_fragment>',`
    #include <emissivemap_fragment>
    float crowG=1.-max(0.,dot(normal,normalize(vViewPosition)));
    totalEmissiveRadiance+=vec3(.009,.021,.038)*crowG*crowG*(.4+crowT);
  `);
};
function crowPlumage(B,id='crow'){
  const rook=id==='rook',jay=id==='jay';
  const out=[],V=(...p)=>new THREE.Vector3(...p),S=smooth;
  const {sin,cos,PI,min,max,abs,hypot,floor}=Math;
  const low=B.lod,female=B.tag==='female',rnd=plRand(jay?15126:rook?9099:1138);
  const frame=B.exo[id],head=B.lzHeads[id][0];
  const eye=V();
  B.lzHeads[id][1].geometry.computeBoundingSphere();
  eye.copy(B.lzHeads[id][1].geometry.boundingSphere.center);
  const torso=frame.find(m=>m.name.endsWith('_Torso'));
  const sh=exoBone(torso,'upperarm_l').p.x,el=exoBone(torso,'lowerarm_l').p.x;
  const wrist=exoBone(torso,'hand_l').p.x;
  // Sample the neutral morphed body. The roots and the morph offsets carried
  // by every vane come from the exact same barycentric coordinates.
  for(const mesh of [head,...frame]){
    const part=mesh===head?'Head':mesh.name.slice(6+id.length);
    if(/^(Foot|Hand)/.test(part))continue;
    const g=mesh.geometry,A=g.attributes,P=A.position,N=A.normal,W=A.skinWeight,I=A.skinIndex;
    const MA=g.morphAttributes.position, dict=mesh.morphTargetDictionary;
    const pos=[],uv=[],rgb=[],wt=[],si=[],indices=[],origins=[],md=MA.map(()=>[]);
    const e=V(),u=V(),v=V(),q=V(),h=V(),p=V(),n=V();
    const neutral=new Float32Array(P.array);
    if(dict) for(const [k,f] of [['Thin',.35],['Soft',.6]]){
      const a=MA[dict[k]]?.array;if(a)for(let i=0;i<a.length;i++)neutral[i]+=a[i]*f;
    }
    const PP=new THREE.BufferAttribute(neutral,3);
    const baseOffset=V(),delta=MA.map(()=>V());
    let weights=[];
    function plume(root,normal,dir,L,width,lift,tone,kind=0){
      const crest=kind===3,cheek=kind===4,long=kind===2||crest||kind===7,detail=long||kind===1||cheek||kind===5||kind===6;
      const steps=jay&&(kind===7||kind===2)?(low?18:36):low?(long?8:4):(long?16:detail?10:6);
      const divisions=low&&!detail?2:4;
      const along=dir.clone().normalize(),side=V().crossVectors(along,normal).normalize();
      const up=V().crossVectors(side,along).normalize();
      const bend=(rnd()-.5)*.42*width,twist=(rnd()-.5)*.39;
      const nick=2+floor(rnd()*(steps-2)),split=rnd()>.5?-1:1;
      const warm=rnd(),k=tone*(.65+.40*rnd());
      // Reject any quill crossing the eye. Check its complete curved sweep
      // in eye coordinates, so both profile and front views stay clear.
      if(isHead){
        for(let j=0;j<=6;j++){
          const t=j/6;
          const mid=root.clone().addScaledVector(along,t*L)
            .addScaledVector(up,L*(lift*t+.087*sin(PI*t))).addScaledVector(side,bend*t*t);
          const dx=abs(mid.x)-eye.x,dy=mid.y-eye.y,dz=mid.z-eye.z;
          const depth=rook?.7071*(dx+dz):.768*dx+.64*dz;
          if(depth>.002&&depth<.052&&hypot(rook?.7071*(dx-dz):.64*dx-.768*dz,dy*1.21)<.020+.42*width*sin(t*PI))return;
          if(hypot(dx,dy,dz)<.020+.37*width*sin(t*PI))return;
        }
      }
      const offset=pos.length/3;
      for(let j=0;j<=steps;j++){
        const t=j/steps;
        const bell=Math.pow(max(.001,sin(PI*(.99*t+.007))),crest?.72:cheek?.79:long?.42:kind===1?.71:.65);
        const extent=width*.5*bell*(long?1:.81+.39*t);
        const arc=L*(lift*t + (crest?.105:long?.067:.087)*sin(t*PI))-.0034*(1-t);
        const spine=root.clone().addScaledVector(along,t*L).addScaledVector(up,arc).addScaledVector(side,bend*t*t);
        for(let i=0;i<=divisions;i++){
          const f=2*i/divisions-1;
          const fray=(j===nick&&f===split)?(rook?.58:.72):
            rook&&detail&&j===steps-3&&f===-split?.77:1;
          const dx=extent*f*fray;
          const dz=extent*(-.29*abs(f)-.18*f*f+twist*f*t);
          q.copy(spine).addScaledVector(side,dx).addScaledVector(up,dz).addScaledVector(along,-abs(dx)*.26);
          q.sub(baseOffset);
          pos.push(q.x,q.y,q.z);uv.push(f*bell*fray,t);
          const shade=k*(.16+.82*S(.02,.86,t)+.093*S(.81,.987,t))*(1-.24*abs(f)+.12*f);
          if(jay)jayPigment(rgb,part,root,eye,kind,f,t,shade,warm);
          else if(rook){
            const silk=crest?1+.55*(1-warm)*t:1;
            const glint=cheek?S(.1,.77,t)*(.96+.61*warm):0;
            rgb.push(shade*(.79+.18*warm)*silk+glint*1.96,
                     shade*(.87+.11*warm)*silk+glint*2.21,
                     shade*(1.08-.19*warm)*silk+glint*2.15);
          }else rgb.push(shade*(.76+.185*warm),shade*(.93-.078*warm),shade*(.91-.046*warm));
          origins.push(root.x,root.y,root.z,normal.z);
          for(let r=0;r<4;r++){
            si.push(weights[r]?.[0]||0);wt.push(weights[r]?.[1]||0);
          }
          delta.forEach((a,k)=>md[k].push(a.x,a.y,a.z));
          const m=offset+j*(divisions+1)+i;
          if(i&&j)indices.push(m-divisions-2,m-divisions-1,m,m-divisions-2,m,m-1);
        }
      }
    }
    // Even spacing in 3D prevents clumps at mesh seams. The direction field
    // runs from the throat to the keel, from the scapula to the wing tip,
    // and down the thigh to the scaly hock.
    const cells=new Map(),isHead=part==='Head',arm=/Arm/.test(part);
    const gap=(isHead?.0096:arm?.018:.020)*(low?1.34:1);
    function occupied(p){
      const x=floor(p.x/gap),y=floor(p.y/gap),z=floor(p.z/gap);
      for(let i=x-1;i<=x+1;i++)for(let j=y-1;j<=y+1;j++)for(let k=z-1;k<=z+1;k++){
        const arr=cells.get((i*512+j)*512+k);
        if(arr&&arr.some(a=>a.distanceToSquared(p)<gap*gap))return true;
      }
      const key=(x*512+y)*512+z;
      if(!cells.has(key))cells.set(key,[]);
      cells.get(key).push(p.clone());return false;
    }
    const idx=g.index.array,area=[];let sum=0;
    for(let i=0;i<idx.length;i+=3){
      e.fromBufferAttribute(PP,idx[i]);
      u.fromBufferAttribute(PP,idx[i+1]).sub(e);v.fromBufferAttribute(PP,idx[i+2]).sub(e);
      sum+=u.cross(v).length()*.5;area.push(sum);
    }
    const attempts=Math.ceil(sum*6.3/(gap*gap));
    for(let trial=0;trial<attempts;trial++){
      const a=sum*rnd();let lo=0,hi=area.length-1;
      while(lo<hi){const m=(lo+hi)>>1;if(a>area[m])lo=m+1;else hi=m}
      const ids=[idx[lo*3],idx[lo*3+1],idx[lo*3+2]];
      let b=rnd(),c=rnd();if(b+c>1){b=1-b;c=1-c}
      const bary=[b,c,1-b-c];
      p.set(0,0,0);n.set(0,0,0);
      for(let i=0;i<3;i++){
        p.addScaledVector(e.fromBufferAttribute(PP,ids[i]),bary[i]);
        n.addScaledVector(e.fromBufferAttribute(N,ids[i]),bary[i]);
      }
      n.normalize();
      const x=abs(p.x),y=p.y,z=p.z,s=p.x<0?-1:1;
      let len,wid,lift,dir,tone=1,kind=0;
      if(isHead){
        const dx=x-eye.x,dy=y-eye.y,dz=z-eye.z;
        const occ=S(-.023,-.114,dz),crown=S(.019,.072,dy);
        const chin=S(-.021,-.077,dy);
        if(hypot(dx,dy,dz)<.029||dz>.018&&x<.054&&dy<.022&&dy>-.065)continue;
        if(dz>.001&&x<.046&&dy<.025&&dy>-.076)continue;
        const hackle=chin*S(-.186,-.088,dz);
        const side=S(.034,.079,x);
        len=.021+.033*occ+.022*crown+.048*hackle+.021*side*S(-.031,-.075,dz);
        wid=.014+.006*occ+.009*hackle;
        lift=.10+.089*occ+.087*hackle;
        dir=V(s*(.21+.43*crown),-.36-.54*occ-1.65*chin+.39*crown,-1+.82*chin);
        if(dz>.005&&dy>.013&&x<.056){dir=V(s*.42,.07,-1);len=.021;wid=.009}
        if(dy<-.07&&dz>-.05){dir=V(s*.34,-1,-.1);lift=.34}
        if(n.z<-.7)dir.y-=1;
        tone=.71+.20*crown+.16*side-.12*chin;
        kind=1;
      }else if(arm){
        const along=(x-el)/(wrist-el),trail=S(.1,.85,-.76*n.z-.57*n.y);
        if(along>.77)continue;
        len=(.061+.037*trail+.043*S(sh+.13,sh,x))*(1-.5*S(.28,.84,along));
        wid=.033+.011*trail;lift=.14+.09*trail;
        dir=V(s,-.48*trail,-.28-.3*trail);
        tone=.86+.25*n.y+.14*trail;
      }else if(/Thigh|Shin/.test(part)){
        if(y<-.489)continue;
        const pant=S(-.141,-.432,y);
        len=.065+.056*pant;wid=.04+.006*pant;lift=.115+.13*pant;
        dir=V(.12*s,-1,-.21-.34*pant);tone=.85+.13*n.z-.2*pant;
      }else{
        const shoulder=S(.078,sh,x)*S(.44,.61,y);
        const chest=S(.31,.588,y);
        const back=S(-.28,-.84,n.z);
        const ruff=S(.596,.741,y)*S(.187,.073,x);
        len=.066+.035*chest+.014*shoulder+.017*back+.026*ruff;
        wid=.037+.007*chest-.01*ruff;
        lift=.135+.052*shoulder+.13*ruff;
        dir=V(s*(.58*shoulder-.28*chest+.28*back),-1,-.2-.46*shoulder+.51*ruff);
        tone=.79+.29*chest+.22*shoulder-.14*ruff;
        if(y<.005)len*=.85;
      }
      if(jay){
        if(isHead){
          const dz=z-eye.z,dy=y-eye.y,cap=S(.014,.079,dy);
          if(x<.052&&dz>.006&&dy<.024&&dy>-.067)continue;
          dir=V(s*(.22+.21*cap),-.47+.59*cap-1.28*S(-.03,-.078,dy),-1+.63*S(-.02,-.08,dy));
          len*=.71+.33*cap;
          wid*=.88;lift*=.83;
          if(dy<-.077&&dz<-.061)len*=.78;
        }else if(arm){
          len*=.85;wid*=.93;lift*=.75;dir.z-=.18;
        }else if(/Thigh|Shin/.test(part)){
          if(y<-.43)continue;
          len*=.87;wid*=.96;lift*=.85;
          dir.x+=s*.06;dir.z+=.06;
        }else{
          len*=.95+.21*S(.44,.614,y);wid*=1.02;
          lift*=.84+.14*S(.441,.66,y);
          dir.x-=s*.21*S(.33,.589,y);
          if(y>.51&&z>.023&&x<.114){lift+=.09;len*=1.11;wid*=.84}
          if(y>.63&&z>0){dir.z+=.23;len*=1.12}
        }
      }
      if(rook){
        if(isHead){
          const dz=z-eye.z,dy=y-eye.y;
          if(x<.056&&dz>.003&&dy<.022&&dy>-.066)continue;
          const cap=S(.006,.088,dy);
          dir=V(s*(.29+.13*cap),-.75+.99*cap-.76*S(-.034,-.084,dy),-.86+.56*S(-.011,-.065,dy));
          len*=.70+.44*cap+.12*S(-.03,-.08,dz);
          if(dy<-.085&&dz<-.032)len*=.69;
          if(dy<-.07&&dz>-.06)dir=V(.14*s,-1,-.5);
          if(dy<-.07&&dz<-.095)dir.y-=1.1;
          wid*=.89;
          lift+=.065*cap;
          tone*=.84+.24*cap;
        }else if(arm){
          const trail=S(.02,.89,-n.z);
          dir.z-=.36*trail;len*=1.04+.17*trail;wid*=1.07;
          lift+=.036*trail;
        }else if(/Thigh|Shin/.test(part)){
          const boot=S(-.108,-.393,y);
          len*=1+.33*boot;wid*=1+.23*boot;lift+=.078*boot;
          dir.z-=.34*boot;dir.x+=.21*s*boot;
        }else{
          const collar=S(.343,.664,y),wing=S(.067,.199,x)*collar;
          const stripe=.5+.5*cos(y*34-5.3*x);
          len*=1+.34*collar+.14*wing;wid*=1+.16*collar;
          lift+=.048*collar+.076*wing;
          dir.x+=s*(.37*wing-.24*collar);
          tone*=.86+.21*stripe+.15*wing;
          if(y>.6&&z<-.08)tone*=1.22;
          if(y>.52&&z>.015)tone*=1+.28*S(.11,.016,x);
          if(y>.51&&z>.015&&x<.089){wid*=.69;len*=1.09;lift+=.053}
        }
      }
      dir.addScaledVector(n,-dir.dot(n));
      if(dir.lengthSq()<.011||occupied(p))continue;
      if(!isHead&&!arm&&y>.55&&n.y>.24){
        dir.y-=.73*n.y;
        dir.x+=s*.19;
      }
      dir.normalize().applyAxisAngle(n,(rnd()-.5)*(isHead?.32:.18));
      const map=new Map();
      baseOffset.copy(p);for(const d of delta)d.set(0,0,0);
      for(let j=0;j<3;j++){
        const id=ids[j],bw=bary[j];
        baseOffset.addScaledVector(e.fromBufferAttribute(P,id),-bw);
        MA.forEach((m,k)=>delta[k].addScaledVector(e.fromBufferAttribute(m,id),bw));
        for(let i=0;i<4;i++){
          const bi=I.getComponent(id,i),f=W.getComponent(id,i);
          if(f)map.set(bi,(map.get(bi)||0)+bw*f);
        }
      }
      weights=[...map].sort((a,b)=>b[1]-a[1]).slice(0,4);
      const total=weights.reduce((q,w)=>q+w[1],0);
      weights.forEach(w=>w[1]/=total);
      plume(p,n,dir,len*(.82+.31*rnd()),wid*(.88+.24*rnd())*(low?1.24:1),lift*(.7+.51*rnd()),tone,kind);
    }
    // Deliberate primary groups keep the silhouette legible at table scale.
    baseOffset.set(0,0,0);delta.forEach(v=>v.set(0,0,0));
    const bodyIndices=indices.length;
    const fix=b=>weights=[[mesh.skeleton.bones.findIndex(x=>x.name===b),1]];
    if(jay){
      if(isHead){fix('Head');jayHead(plume,eye,rnd,female)}
      else jayWings(part,fix,plume,sh,el,female,rnd);
    }else if(rook){
      if(isHead){fix('Head');rookHeadTracts(plume,eye,rnd,female)}
      else rookMantle(part,fix,plume,sh,el,female,rnd);
    }else if(isHead){
      fix('Head');
      for(const s of [-1,1]){
        // Short nasal bristles, brow tracts and lapped feathers below the eye.
        for(let j=0;j<9;j++){
          const f=j/8;
          plume(V(s*(.002+.031*f),eye.y+.017-.008*f,eye.z+.044-.01*f),
            V(.47*s*f,.56,1),V(s*(.04+.49*f),-.58-.25*f,1),.020+.014*rnd(),.008,.091,.65,1);
          plume(V(s*(.018+.036*f),eye.y+.020+.006*f,eye.z+.044-.031*f),
            V(s*.71,.55,.8),V(s*.77,.19+.25*f,-.72),.05+.016*rnd(),.014,.144,.87,1);
          plume(V(s*(.017+.044*f),eye.y-.076+.013*f,eye.z+.039-.037*f),
            V(.78*s*f,-.6,.9-.36*f),V(s*.20,-.61,-.44),.066+.027*rnd(),.021,.086,.74,1);
        }
        for(let j=0;j<12;j++){
          const t=j/11;
          plume(V(s*(.002+.037*t),eye.y+.013+.014*t,eye.z+.058-.025*t),
            V(.48*s,.5,.93),V(s*.71,.64,-.31-.48*t),.037+.012*sin(j),.012,.173,.86,1);
        }
        for(let j=0;j<11;j++){
          const t=j/10;
          plume(V(s*(.003+.046*t),eye.y+.018+.008*t,eye.z+.054-.038*t),
            V(s*(.47+.32*t),.48,.75),V(s*.82,.43+.17*t,-.54),.03+.017*rnd(),.012,.225,.97,1);
        }
        for(let j=0;j<6;j++){
          const t=j/5;
          plume(V(s*(eye.x+.005+.009*sin(PI*t)),eye.y+.029-.062*t,eye.z-.034-.014*t),
            V(s,.35-.74*t,-.15),V(.066*s,-.13-.61*t,-1),.139+.043*sin(t*PI),.029,.153,.89+.19*(1-t),1);
        }
        for(let j=0;j<5;j++){
          const t=j/4;
          plume(V(s*(.009+.051*t),eye.y+.063-.015*t*t,eye.z-.056),V(.45*s*t,1,-.1),
            V(.18*s,-.14-.1*t,-1),.132-.018*t+.026*rnd(),.031,.118,1.06,1);
        }
        for(let j=0;j<5;j++){
          const t=j/4;
          plume(V(s*(.008+.048*t),eye.y-.084,eye.z-.001-.04*t*t),V(s*t,-.5,1-t*.7),
            V(s*(.09+.28*t),-1,-.55-.32*t),.136-.029*t+.013*rnd(),.028,.11,.9,1);
        }
      }
    }
    if(!rook&&!jay&&part==='Torso'){
      // Short overlapping scapular tracts fill the transition into the wings.
      for(const s of [-1,1]){
        fix('clavicle_'+(s===1?'l':'r'));
        for(let j=0;j<11;j++){
          const t=j/10;
          plume(V(s*(sh-.069-.018*abs(2*t-1)),(female?.653:.666)-.022*abs(2*t-1),
            (female?.012:.015)-t*(female?.125:.151)),
            V(s*.38,.92,.84-1.68*t),V(s,-.43,-.32),.095+.012*cos(j*7),.032,.22,1.02,1);
        }
      }
    }
    if(!rook&&!jay&&part.startsWith('ForeArm')){
      const s=part.endsWith('_L')?1:-1;
      fix('lowerarm_'+(s===1?'l':'r'));
      for(let i=0;i<9;i++){
        const t=i/8;
        plume(V(s*(el+.015+.141*t),.587+.01*t,(female?-.084:-.119)+.007*t),
          V(s*.19,-.52,-.88),V(s,-.28*(1-t),-.65+.29*t),.159+.04*sin(t*PI)-.048*t,.045,.32-.14*t,1.03-.17*t,2);
      }
    }
    if(!rook&&!jay&&part==='Pelvis'){
      fix('pelvis');
      // Shallow, rounded fan. The central pair is only slightly longer.
      for(let row=0;row<2;row++){
        for(let i=-5;i<=5;i++){
          const t=i/5+.039*row;
          plume(V(.049*t,.111+.034*row,-.107),V(.13*t,.69,-.77),
             V((.51-.11*row)*t,-.93+.1*t*t+.033*rnd(),-.78),(.408-.031*t*t+.021*rnd())*(1-.32*row),.081-.014*row,.05+.028*abs(t),.83+.16*row,2);
        }
      }
    }
    if(!indices.length)continue;
    const g2=new THREE.BufferGeometry(),attr=(k,a,n)=>g2.setAttribute(k,new THREE.Float32BufferAttribute(a,n));
    attr('position',pos,3);attr('uv',uv,2);attr('color',rgb,3);
    attr('skinWeight',wt,4);g2.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(si,4));
    g2.setIndex(indices);g2.computeVertexNormals();
    g2.morphAttributes.position=md.map(a=>new THREE.Float32BufferAttribute(a,3));
    g2.morphTargetsRelative=true;
    const coat=lzMesh(mesh,g2,crowVane,(jay?'Jay_Feathers_':rook?'Rook_Feathers_':'Crow_Feathers_')+part);
    coat.morphTargetDictionary=mesh.morphTargetDictionary;
    coat.morphTargetInfluences=mesh.morphTargetInfluences;
    coat.userData={src:mesh,origins:Float32Array.from(origins),tint:Float32Array.from(rgb)};
    if((rook||jay)&&part==='Pelvis')coat.userData.tailStart=bodyIndices;
    coat.castShadow=false;out.push(coat);
  }
  return out;
}
function crowFinish(B,r,id){
  const coatKey=id+'Coat',skinKey=id+'Skin';
  const active=r.id==='kenku'&&B.lzShown===id;
  if(active&&!B[coatKey])B[coatKey]=crowPlumage(B,id);
  if(!B[coatKey])return;
  const worn=B.outfits?.[state.outfit];
  const sleeves=worn?.some(m=>m.visible&&m.userData.piece==='Sleeves');
  for(const m of B[coatKey]){
    const tail=m.userData.tailStart;
    const covered=!m.userData.src.visible;
    if(tail!==undefined)m.geometry.setDrawRange(covered?tail:0,Infinity);
    m.visible=active&&(!covered||tail!==undefined)&&!(sleeves&&/Arm/.test(m.name));
  }
  if(active&&worn)for(const m of worn)if(m.material===crowDown&&m.userData.outfitSkin){
    if(!m.userData.crowTint){
      const c=m.geometry.attributes.position.count,values=new Float32Array(3*c);
      for(let i=0;i<c;i++)values.set([.017,.021,.029],3*i);
      m.userData.crowTint=new THREE.Float32BufferAttribute(values,3);
    }
    if(m.geometry.attributes.color!==m.userData.crowTint)m.geometry.setAttribute('color',m.userData.crowTint);
  }
  if(!active||B[skinKey]===state.skin)return;
  B[skinKey]=state.skin;
  const [name,hex]=SKINS[state.skin],lk=r.skins.find(s=>s.name===name)?.look||{};
  const colour=new THREE.Color(hex),alt=new THREE.Color(lk.col2||hex),belly=new THREE.Color(lk.belly||hex);
  const ink=new THREE.Color();
  for(const m of [...B[coatKey],...B.exo[id],B.lzHeads[id][0]]){
    const {origins:roots}=m.userData,c=m.geometry.attributes.color,pt=m.geometry.attributes.position;
    if(!m.userData.tint)m.userData.tint=c.array.slice();
    const orig=m.userData.tint;
    for(let i=0;i<c.count;i++){
      const x=roots?roots[i*4]:pt.getX(i),y=roots?roots[i*4+1]:pt.getY(i);
      const z=roots?roots[i*4+2]:pt.getZ(i);
      const d=smooth(-.44,-.56,y)+smooth(.661,.754,Math.abs(x));
      ink.copy(colour);
      if(lk.mark==='hood')ink.lerp(alt,lk.markAmt*smooth(lk.hoodY-.08,lk.hoodY+.046,y));
      if(lk.mark==='mottle')ink.lerp(alt,lk.markAmt*(.49+.24*Math.cos(39*x+33*y)+.24*Math.sin(86*z+21*y)));
      if(lk.belly)ink.lerp(belly,smooth(.016,.079,z)*smooth(.185,.062,Math.abs(x))*smooth(.01,.16,y)*smooth(.735,.58,y));
      if(id==='jay'&&roots){
        // Keep the individual vane markings legible in the pale skins.
        for(const key of ['r','g','b'])if(ink[key]>.115)ink[key]=.115+.33*(ink[key]-.115);
      }
      if(id==='rook'&&roots){
        const rim=smooth(.65,.98,m.geometry.attributes.uv.getY(i));
        const mantle=smooth(.41,.652,y)*smooth(.837,.721,y);
        ink.r*=1+.13*rim;
        ink.g*=1+.17*rim+.14*mantle;
        ink.b*=1+.24*rim+.24*mantle;
      }
      if(d>0)ink.lerp(crowHorn.color,Math.min(1,d)*.88);
      c.setXYZ(i,orig[3*i]*ink.r,orig[3*i+1]*ink.g,orig[3*i+2]*ink.b);
    }
    c.needsUpdate=true;
  }
}
