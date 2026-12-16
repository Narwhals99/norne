// The normal maker IDs remain available for existing saved looks.
ASSETS.hair.male.push(
  {id:'windswept',title:'Side Sweep',groom:true,lift:1.06},
  {id:'ranger-shag',title:'Ranger Shag',groom:true,lift:1.04},
  {id:'warrior-knot',title:'Warrior Knot',groom:true,lift:1.04,fade:true},
  {id:'coiled-fade',title:'Coiled Fade',groom:true,lift:.91,fade:true}
);
ASSETS.hair.female.push(
  {id:'river-waves',title:'River Waves',groom:true,lift:1.09},
  {id:'shield-braid',title:'Shield Braid',groom:true,lift:1.08}
);

function groomSeed(seed){
  return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
}

// Polar samples about the cranial centre in millimetres, in the unposed
// head frame. The surface is shared by all hair choices for a rig.
function hairScalp(B){
  if(B.hairScalp)return B.hairScalp;
  const R=restMesh(B,B.parts[B.headPart]),F=FACE_FRAME[B.tag];
  const origin=new THREE.Vector3(...F.o).add(new THREE.Vector3(0,.055,-.118));
  const verts=Array.from({length:R.nw},(_,i)=>new THREE.Vector3().fromArray(R.pos,i*3).sub(origin).multiplyScalar(1000));
  const tris=[];
  for(let i=0;i<R.tris.length;i+=3){
    const points=[0,1,2].map(k=>verts[R.weld[R.tris[i+k]]]);
    if(points.every(p=>p.y< -83))continue;
    if(points.every(p=>Math.abs(p.x)>76&&p.y<14))continue;
    tris.push(points);
  }
  const ray=new THREE.Ray(),hit=new THREE.Vector3(),N=72,M=25;
  const direction=(a,b)=>new THREE.Vector3(80*Math.sin(a)*Math.sin(b),102*Math.cos(b),103*Math.cos(a)*Math.sin(b)).normalize();
  const radii=new Float32Array(N*(M+1));
  for(let j=0;j<=M;j++)for(let i=0;i<N;i++){
    ray.direction.copy(direction(2*Math.PI*i/N,j*.1));
    let d=Infinity;
    for(const [a,b,c] of tris)if(ray.intersectTriangle(a,b,c,false,hit))d=Math.min(d,hit.length());
    radii[j*N+i]=d<128?d:88;
  }
  return B.hairScalp=(a,b,lift=0)=>{
    const u=(a/(Math.PI*2)+2)%1*N,v=Math.max(0,Math.min(M-.001,b*10));
    const i=Math.floor(u),j=Math.floor(v),fraction=u-i;
    const sample=k=>radii[N*k+i]*(1-fraction)+radii[N*k+(i+1)%N]*fraction;
    const p=direction(a,b).multiplyScalar(sample(j)*(1+j-v)+sample(j+1)*(v-j)+lift);
    p.y+=55;
    return p;
  };
}

function createGroom(B,def){
  const shag=def.id==='ranger-shag',woman=B.tag==='female',waves=def.id==='river-waves';
  const detail=woman?portraitHairDetail(B):null,low=woman?detail<2:B.lod;
  const {PI,sin,cos,abs,pow,min,max}=Math;
  const random=groomSeed(shag?733:1001),pick=(a,b)=>a+(b-a)*random(),S=smooth;
  const vec=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
  const sample=hairScalp(B),src=B.parts[B.headPart],frame=FACE_FRAME[B.tag];
  const origin=vec(...frame.o);origin.z-=.118;
  const o=floatMesh(B,src),inverse=o.M.clone().invert();
  const toNormal=new THREE.Matrix3().setFromMatrix4(o.M).transpose();
  const bone=src.skeleton.bones.findIndex(b=>b.name==='Head');
  if(bone<0)throw Error('Missing head joint');
  const positions=[],normals=[],uv=[],indices=[],flow=[],fiber=[],drape=[],collar=[];
  const toLocal=waves?new THREE.Matrix3().setFromMatrix4(inverse):null;
  const q=vec();
  function vertex(p,n,t,x,y,u,shade,warm,shine){
    if(waves){
      drape.push(S(14,202,-p.y)*.89);
      // The folded rogue hood reaches above the shoulder blades.
      const raise=S(-20,105,-p.y)*(1-S(133,264,-p.y))*S(12,75,-p.z)*(1-.68*S(100,184,-p.z));
      q.set(.000115*p.x,.011,-.049).multiplyScalar(raise).applyMatrix3(toLocal).toArray(collar,collar.length);
    }
    q.copy(p).multiplyScalar(.001).add(origin).applyMatrix4(inverse).toArray(positions,positions.length);
    q.copy(n).applyMatrix3(toNormal).normalize().toArray(normals,normals.length);
    q.copy(t).applyMatrix3(toNormal).normalize().toArray(flow,flow.length);
    uv.push(x,y);fiber.push(u,shade,warm,shine);
  }
  function join(k,w){
    for(let i=0;i<w;i++){
      const a=k+i,b=a+w+1;
      indices.push(a,b,a+1,a+1,b,b+1);
    }
  }
  const radial=p=>vec(p.x,((waves?max(27,p.y):p.y)-55)*.72,p.z*.72).normalize();
  function border(a){
    a=abs(a);
    return 1.07+.031*cos(8*a)+.37*S(.49,1.04,a)+.26*S(.91,1.26,a)
      -.25*S(1.26,1.48,a)+.76*S(1.67,2.53,a)+.055*S(2.51,PI,a);
  }
  // A fitted underlayer bridges the roots. Feather the final row into the skin.
  const around=detail===0?48:low?64:100,rings=detail===0?10:low?14:22;
  if(!def.fade)for(let j=0;j<=rings;j++){
    const v=j/rings;
    for(let i=0;i<=around;i++){
      const a=2*PI*(i/around-.5),b=max(.00001,v*(border(a)+.009*sin(29*a)+(woman?.029:.066)*(1-S(.56,.96,abs(a)))));
      const thick=shag?8:5.8;
      const depth=thick+1.75-(thick+2.55)*S(.78,1,v);
      const p=sample(a,b,depth),n=radial(p),t=sample(a,b+.02,depth).sub(p).normalize();
      vertex(p,n,t,0,v,5.7*i/around,.39+.05*cos(29*a),0,.24);
    }
    if(j)join((j-1)*(around+1),around);
  }
  // Swept, cambered locks. Fine ribbons break up the silhouettes and tips.
  function lock(path,width,depth,opt={}){
    const {light=1,twist=0,root=.12,fall=.58,fly=2}=opt;
    const curve=new THREE.CatmullRomCurve3(path.map(p=>Array.isArray(p)?vec(...p):p));
    const steps=max(12,Math.ceil(curve.getLength()/(opt.under?9:6.65)));
    const points=woman?curve.getSpacedPoints(steps):curve.getPoints(steps),frames=[],phase=pick(0,2*PI);
    const start=pick(0,.99),warm=pick(-.105,.115),shine=pick(.8,1.23),shade=pick(.83,1.16)*light;
    let last=null;
    for(let j=0;j<=steps;j++){
      const f=j/steps,p=points[j],t=points[min(j+1,steps)].clone().sub(points[max(0,j-1)]).normalize();
      const up=radial(p);
      let across=vec().crossVectors(t,up);
      if(last&&f>.16){
        const old=last.clone().addScaledVector(t,-t.dot(last)).normalize();
        if(across.dot(old)<0)across.negate();
        across=old.lerp(across.normalize(),.36);
      }
      if(across.lengthSq()<1e-5)across.crossVectors(t,vec(0,0,1));
      last=across.normalize().clone();
      across.applyAxisAngle(t,twist*(f-.15)+.14*sin(phase+f*6));
      const n=vec().crossVectors(across,t).normalize();
      if(n.dot(up)<0)n.negate();
      const size=(root+(1-root)*S(0,.28,f))*(1-.995*pow(S(fall,1,f),.78));
      frames.push({p,t,across,n,size,f});
    }
    function strip(cols,step,off,w,d,deflect,finish,bright,seed){
      const base=positions.length/3;
      let row=0;
      for(let j=0;;j=min(steps,j+step)){
        const {p,t,across,n,size,f}=frames[j];
        const taper=finish*pow(f,3.2);
        const lateral=off*(.77+.23*cos(phase+f*4))*size+deflect*f*f;
        for(let c=0;c<=cols;c++){
          const a=c/cols*2-1,z=cols>1?Math.sin(1.38*a):a;
          const arch=cols>1?Math.cos(1.38*a):.88;
          const pos=p.clone().addScaledVector(across,width*(lateral+z*w*size));
          const lift=off===0?0:Math.sqrt(max(.02,1-off*off))*.9;
          pos.addScaledVector(n,depth*((d*arch+lift)*size+taper));
          if(off!==0)pos.addScaledVector(t,width*deflect*pow(f,4));
          const normal=n.clone().addScaledVector(across,cols>1?z*.8+off*.41:off*.48).normalize();
          const ao=(.22+.78*S(0,.34,f))*(1-.24*S(.87,1,f));
          const u=start+seed+.0077*width*w*a+.005*sin(phase+f*5+a*.4);
          vertex(pos,normal,t,a,f,u,bright*shade*ao,warm,shine);
        }
        if(row++)join(base+(row-2)*(cols+1),cols);
        if(j===steps)break;
      }
    }
    const stride=woman?(opt.under?[6,5,3,2][detail]:[4,3,2,1][detail]):low?2:1;
    strip(detail===0?2:low||opt.under?3:5,stride,0,1,1,0,0,1,0);
    // Consume identical random numbers at both resolutions so the larger
    // waves, part and fringe keep their shape through a detail switch.
    for(let h=0;h<fly;h++){
      const side=h%2?1:-1,dense=h<2;
      const cfg=[dense&&!low?2:1,low||!dense?2:1,side*pick(.36,1.06),dense?pick(.08,.235):pick(.018,.066),
        pick(.18,.39),pick(-.86,.86),pick(-.2,1.2),pick(.84,1.24),pick(.2,.69)];
      if(woman){
        cfg[1]=max(stride,2,cfg[1]);
        if(!opt.under&&h<[0,0,1,3][detail])strip(...cfg);
      }else if(!opt.under&&(!low||h===0))strip(...cfg);
    }
  }
  const pieces=[];
  function emit(mt,fade=false){
    const g=new THREE.BufferGeometry(),count=positions.length/3;
    for(const [key,data,size] of [['position',positions,3],['normal',normals,3],['flow',flow,3],['fiber',fiber,4],['uv',uv,2]]){
      g.setAttribute(key,new THREE.Float32BufferAttribute(data,size));
      data.length=0;
    }
    const bones=new Uint16Array(count*4),weights=new Float32Array(count*4);
    const spine=waves?src.skeleton.bones.findIndex(b=>b.name==='spine_03'):-1;
    for(let i=0;i<count;i++){
      const w=spine>=0?drape[i]:0;
      bones[i*4]=bone;weights[i*4]=1-w;
      if(w){bones[i*4+1]=spine;weights[i*4+1]=w;}
    }
    g.setAttribute('skinIndex',new THREE.BufferAttribute(bones,4));
    g.setAttribute('skinWeight',new THREE.BufferAttribute(weights,4));
    if(waves){
      const hood=new THREE.Float32BufferAttribute(collar,3);
      hood.name='Fit_rogue_hood';
      g.morphAttributes.position=[hood];
      g.morphTargetsRelative=true;
    }
    g.setIndex(indices);g.computeBoundingSphere();indices.length=0;
    mt.userData.hair=def;faceMats.add(mt);tint(mt);
    const m=skinnedClone(src,g,mt);
    m.name=(fade?'Fade_':'Hair_')+def.id;
    m.morphTargetDictionary=undefined;m.morphTargetInfluences=undefined;
    if(waves)m.updateMorphTargets();
    m.castShadow=!fade;m.visible=false;
    pieces.unshift(m);
  }
  if(woman){
    womensGuides({waves,lock,pick,vec,sample,radial,vertex,join,detail,count:()=>positions.length/3});
  }else if(def.fade){
    fadedGroom({knot:def.id==='warrior-knot',low,lock,pick,sample,radial,vec,vertex,join,
      count:()=>positions.length/3,emit});
  }else groomGuides({shag,lock,pick,sample,border});
  emit(hairFiberMaterial());
  return pieces;
}
