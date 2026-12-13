function portraitSoften(m,R,old,F,orig){
  const g=m.geometry,A=g.attributes,P=A.position,N=A.normal,I=g.index.array;
  const n=R.nw,adj=Array.from({length:n},()=>new Set()),group=Array.from({length:n},()=>[]);
  for(let i=0;i<R.n;i++)group[R.weld[i]].push(i);
  for(let k=0;k<I.length;k+=3)for(let t=0;t<3;t++){
    const a=R.weld[I[k+t]],b=R.weld[I[k+(t+1)%3]];
    if(a!==b){adj[a].add(b);adj[b].add(a);}
  }
  const vec=i=>new THREE.Vector3().fromBufferAttribute(P,group[i][0]);
  const weights=new Float32Array(n);
  for(let i=0;i<n;i++){
    const x=Math.abs(R.pos[3*i])*1000;
    const y=(R.pos[3*i+1]-F.o[1])*1000,z=(R.pos[3*i+2]-F.o[2])*1000;
    weights[i]=smooth(-108,-53,z)*smooth(-86,-58,y)*smooth(126,73,y);
  }
  // Local tangential relaxation. Preserve the open collar, eyelid rims and
  // vermilion edge. Keep all original indices for the beard's attachment.
  const temp=new THREE.Vector3(),avg=new THREE.Vector3();
  for(let pass=0;pass<2;pass++){
    const rest=adj.map((a,i)=>vec(i));
    for(let k=0;k<n;k++){
      if(weights[k]<.0001||!adj[k].size)continue;
      const x=Math.abs(R.pos[k*3])*1e3,y=(R.pos[k*3+1]-F.o[1])*1e3;
      const keep=(y>19&&y<51&&x>14&&x<56)||(y<-13&&y>-50&&x<32);
      avg.set(0,0,0);let total=0;
      for(const b of adj[k]){
        const w=1/(.0005+rest[k].distanceTo(rest[b]));
        avg.addScaledVector(rest[b],w);total+=w;
      }
      avg.divideScalar(total);
      const p=rest[k].lerp(avg,(keep?.069:.27)*weights[k]);
      for(const i of group[k])P.setXYZ(i,p.x,p.y,p.z);
    }
  }
  const sums=adj.map(()=>new THREE.Vector3());
  const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();
  for(let j=0;j<I.length;j+=3){
    a.fromBufferAttribute(P,I[j]);b.fromBufferAttribute(P,I[j+1]);c.fromBufferAttribute(P,I[j+2]);
    const q=b.sub(a).cross(c.sub(a)).normalize();
    for(let v=0;v<3;v++)sums[R.weld[I[j+v]]].add(q);
  }
  sums.forEach(t=>t.normalize());
  for(let j=0;j<R.n;j++){
    const k=R.weld[j],n=temp.fromArray(old,j*3).normalize().lerp(sums[k],weights[k]*.63).normalize();
    N.setXYZ(j,n.x,n.y,n.z);
  }
  P.needsUpdate=N.needsUpdate=true;
}
