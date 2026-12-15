// Redistribute the four expression shapes in millimetres. Move the cheek with
// the mouth corner. A smile raises the lower lids without widening the stare.
function portraitMoods(m,R,F,orig,marks) {
  const g=m.geometry, p=g.morphAttributes.position;
  if (!p) return;
  const S=smooth, G=(v,w)=>Math.exp(-(v*v)/(w*w)),[ex,ey]=marks.eye;
  const width=marks.width, y0=marks.mouth[0], age=marks.profile[5];
  const basis=new THREE.Matrix3().setFromMatrix4(orig.M).invert();
  const V=new THREE.Vector3();
  for(const name of ['Happy','Sad','Sly','Cocky']){
    const n=m.morphTargetDictionary?.[name];
    if(n===undefined)continue;
    const old=p[n],v=new Float32Array(3*R.n);
    const happy=name==='Happy',sly=name==='Sly',sad=name==='Sad';
    for(let i=0;i<R.n;i++){
      const w=R.weld[i]*3,X=1000*(R.pos[w]-F.o[0])/F.s[0],x=Math.abs(X),sign=X<0?-1:1;
      const y=1000*(R.pos[w+1]-F.o[1])/F.s[1],z=1000*(R.pos[w+2]-F.o[2])/F.s[2];
      const cheek=G(x-37,19)*G(y-5,17),brow=G(x-ex,27)*G(y-ey-18,10.8);
      const lid=G(x-ex,15)*G(y-ey+8,5.5),smile=G(y-y0,17.5)*S(width+25,width+2,x);
      const lift=G(x-width,11)*G(y-y0,12.4);
      const facing=S(-76,-37,z)*S(-75,-42,y);
      const k=happy?.62:sad?.7:sly?.53:.75;
      const scale=k*(1-.47*smile*G(x,15));
      const smileSign=happy?1:sad?-.44:sign>0?(sly?.76:.63):.07;
      const dy=(.89*lid+1.87*cheek+1.23*lift)*smileSign+
         (happy?-.8*brow:sad?.41*brow:sly?sign*.24*brow:0)-
         (happy?.85*G(x-ex,17)*G(y-ey-4,4.7):0);
      const dx=sign*smileSign*lift*1.25;
      const dz=(1.75*cheek+.45*lid-.96*lift)*smileSign;
      V.set(dx*F.s[0],dy*F.s[1],dz*F.s[2]).applyMatrix3(basis).multiplyScalar(.001*facing);
      V.x+=old.getX(i)*scale;V.y+=old.getY(i)*scale;V.z+=old.getZ(i)*scale;
      V.toArray(v,i*3);
    }
    const attr=new THREE.BufferAttribute(v,3);attr.name=old.name;
    p[n]=attr;
    if(g.morphAttributes.normal?.[n]){
      const a=g.morphAttributes.normal[n],u=new Float32Array(3*R.n);
      for(let i=0;i<a.count;i++)V.fromBufferAttribute(a,i).multiplyScalar(sly?.53:.68).toArray(u,3*i);
      g.morphAttributes.normal[n]=new THREE.BufferAttribute(u,3);
    }
  }
}
// Split the silhouette and feature triangles with curved midpoints. Every
// original index stays put for beard roots, and the shared neck is untouched.
function portraitRefine(m,R,F,surfaceOnly=false) {
  const g=m.geometry,A=g.attributes,I=g.index.array;
  const n=R.n,edges=new Map(),mid=[],faces=[];
  const amount=Array.from(R.weld,w=>{
    const y=(R.pos[3*w+1]-F.o[1])*1e3,z=(R.pos[3*w+2]-F.o[2])*1e3;
    return smooth(-92,-58,y)*smooth(-116,-65,z)*smooth(135,90,y);
  });
  function split(a,b) {
    if(amount[a]+amount[b]<.07)return -1;
    const k=Math.min(a,b)*n+Math.max(a,b);
    if(!edges.has(k)){edges.set(k,n+mid.length);mid.push([a,b]);}
    return edges.get(k);
  }
  function triangle(a,b,c,u,v,w){
    if(u<0&&v<0&&w<0){faces.push(a,b,c);return;}
    if(u>=0&&v>=0&&w>=0){faces.push(a,u,w,u,b,v,w,v,c,u,v,w);return;}
    if(u<0||(v<0&&w>=0))return triangle(b,c,a,v,w,u);
    if(v<0)faces.push(a,u,c,u,b,c);
    else faces.push(a,u,c,u,v,c,u,b,v);
  }
  for(let k=0;k<I.length;k+=3){
    const a=I[k],b=I[k+1],c=I[k+2];
    triangle(a,b,c,split(a,b),split(b,c),split(c,a));
  }
  function extend(a,unit=false){
    const size=a.itemSize,nums=new Float32Array((n+mid.length)*size);
    const get=['getX','getY','getZ','getW'];
    for(let i=0;i<n;i++)for(let k=0;k<size;k++)nums[i*size+k]=a[get[k]](i);
    for(let j=0;j<mid.length;j++){
      const [u,v]=mid[j],p=(n+j)*size;
      for(let k=0;k<size;k++)nums[p+k]=.5*(nums[size*u+k]+nums[size*v+k]);
      if(unit){
        const length=Math.hypot(nums[p],nums[p+1],nums[p+2])||1;
        for(let k=0;k<3;k++)nums[p+k]/=length;
      }
    }
    const b=new THREE.BufferAttribute(nums,size);b.name=a.name;return b;
  }
  const pos=extend(A.position),norm=extend(A.normal,true);
  const indices=surfaceOnly?null:new Uint16Array((n+mid.length)*4),weights=surfaceOnly?null:new Float32Array(indices.length);
  if(!surfaceOnly)for(let i=0;i<n;i++)for(let k=0;k<4;k++){
    const get=['getX','getY','getZ','getW'][k];
    indices[i*4+k]=A.skinIndex[get](i);weights[i*4+k]=A.skinWeight[get](i);
  }
  const P=new THREE.Vector3(),Q=new THREE.Vector3(),V=new THREE.Vector3();
  const normals=Array.from({length:R.nw},()=>new THREE.Vector3());
  for(let i=0;i<n;i++)normals[R.weld[i]].add(V.fromBufferAttribute(A.normal,i));
  normals.forEach(q=>q.normalize());
  for(let i=0;i<mid.length;i++){
    const [a,b]=mid[i],j=i+n;
    const s=normals[R.weld[a]],t=normals[R.weld[b]];
    P.fromBufferAttribute(A.position,a);Q.fromBufferAttribute(A.position,b);
    const delta=V.subVectors(Q,P),f=.074*(amount[a]+amount[b])*smooth(.2,.9,s.dot(t));
    const u=-delta.dot(s)*f,v=delta.dot(t)*f;
    P.lerp(Q,.5).addScaledVector(s,u).addScaledVector(t,v);
    pos.setXYZ(j,P.x,P.y,P.z);
    if(surfaceOnly)continue;
    const weightsFor=new Map();
    for(const r of [a,b])for(let k=0;k<4;k++){
      const b=indices[4*r+k],w=weights[4*r+k];
      if(w)weightsFor.set(b,(weightsFor.get(b)||0)+w);
    }
    const items=Array.from(weightsFor).sort((a,b)=>b[1]-a[1]).slice(0,4);
    const sum=items.reduce((s,p)=>s+p[1],0)||1;
    items.forEach(([b,w],k)=>{indices[4*j+k]=b;weights[4*j+k]=w/sum;});
  }
  g.setAttribute('position',pos);g.setAttribute('normal',norm);
  if(surfaceOnly)return;
  for(const [key,attr] of Object.entries(A)){
    if(['position','normal','skinIndex','skinWeight'].includes(key))continue;
    g.setAttribute(key,extend(attr));
  }
  g.setAttribute('skinIndex',new THREE.BufferAttribute(indices,4));
  g.setAttribute('skinWeight',new THREE.BufferAttribute(weights,4));
  for(const [k,attrs] of Object.entries(g.morphAttributes))g.morphAttributes[k]=attrs.map(a=>extend(a));
  g.setIndex(faces);
}
