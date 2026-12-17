function garmentPanels(B,meshes,robe,fabric,prefix){
  const detail=scholarLevel(B),female=B.tag==='female',V=THREE.Vector3;
  const materials=new Map();
  function material(name,kind){
    const key=name+kind;
    if(!materials.has(key))materials.set(key,fabric(name,kind,detail));
    return materials.get(key);
  }
  const vec=(...p)=>new V(...p);
  const surfaces=new Map();
  function surface(m){
    if(surfaces.has(m))return surfaces.get(m);
    const M=floatMesh(B,m).M,g=m.geometry,A=g.attributes;
    const pts=Array.from({length:A.position.count},(_,i)=>vec().fromBufferAttribute(A.position,i).applyMatrix4(M).multiplyScalar(1000));
    const val={m,g,A,pts,M,inv:M.clone().invert()};
    surfaces.set(m,val);return val;
  }
  function anchor(src,x,y,side=1){
    const {pts,g}=surface(src),I=g.index.array;
    const onArm=src===robe&&Math.abs(x)>158;
    // The coat and its piping are separate GLB meshes. Sample just
    // outside the placket to avoid projecting onto the garment's back.
    if(src===robe&&Math.abs(x)<28&&side===1)x=x<0?-28:28;
    let z=-Infinity,idx=null,w=null;
    for(let j=0;j<I.length;j+=3){
      const a=pts[I[j]],b=pts[I[j+1]],c=pts[I[j+2]];
      if(y<Math.min(a.y,b.y,c.y)||y>Math.max(a.y,b.y,c.y)||x<Math.min(a.x,b.x,c.x)||x>Math.max(a.x,b.x,c.x))continue;
      const d=(b.y-c.y)*(a.x-c.x)+(c.x-b.x)*(a.y-c.y);
      if(Math.abs(d)<1e-6)continue;
      const u=((b.y-c.y)*(x-c.x)+(c.x-b.x)*(y-c.y))/d;
      const v=((c.y-a.y)*(x-c.x)+(a.x-c.x)*(y-c.y))/d;
      if(u<-.0001||v<-.0001||u+v>1.0001)continue;
      const h=side*(u*a.z+v*b.z+(1-u-v)*c.z);
      if(h>z){idx=[I[j],I[j+1],I[j+2]];w=[u,v,1-u-v];z=h;}
    }
    // At narrow openings a ray can reach an inside face. Use a nearby
    // exterior sample instead of folding the whole facing through the shirt.
    const minimum=side===1&&src===robe&&y<=(female?1415:1465)&&Math.abs(x)<112?67:onArm?-160:-18;
    if(!idx||z<minimum){
      let near=Infinity;
      for(let j=0;j<pts.length;j++){
        const p=pts[j];
        if(side*p.z<minimum)continue;
        const d=(x-p.x)**2+(y-p.y)**2+((onArm?.19:.48)*(p.z-(onArm?65:122)*side))**2;
        if(d<near){near=d;z=p.z*side;idx=[j];w=[1];}
      }
    }
    return {idx,w,z:z*side};
  }
  const batches=new Map();
  function group(src,piece,mat,kind=''){
    const key=src.uuid+piece+mat+kind;
    if(batches.has(key))return batches.get(key);
    const {g,A,inv}=surface(src);
    const morph=g.morphAttributes.position||[];
    const out={src,piece,mt:material(mat,kind),p:[],uv:[],index:[],bones:[],weights:[],delta:morph.map(()=>[])};
    out.add=(p,bind,u=0,v=0)=>{
      const n=out.p.length/3;
      vec(...p).multiplyScalar(.001).applyMatrix4(inv).toArray(out.p,out.p.length);out.uv.push(u,v);
      const influences=new Map();
      for(let j=0;j<bind.idx.length;j++)for(let b=0;b<4;b++){
        const index=A.skinIndex.getComponent(bind.idx[j],b);
        const value=A.skinWeight.getComponent(bind.idx[j],b)*bind.w[j];
        if(value>0)influences.set(index,(influences.get(index)||0)+value);
      }
      if(bind.joint!==undefined)influences.set(bind.joint,1);
      const pairs=[...influences].sort((a,b)=>b[1]-a[1]).slice(0,4);
      const sum=pairs.reduce((s,p)=>s+p[1],0);
      for(let j=0;j<4;j++){out.bones.push(pairs[j]?.[0]||0);out.weights.push((pairs[j]?.[1]||0)/sum);}
      for(let k=0;k<morph.length;k++)for(let c=0;c<3;c++){
        let d=0;
        for(let j=0;j<bind.idx.length;j++)d+=morph[k][['getX','getY','getZ'][c]](bind.idx[j])*bind.w[j];
        out.delta[k].push(d);
      }
      return n;
    };
    batches.set(key,out);return out;
  }
  // Stitch a parametric panel into one draw per fabric and clothing piece.
  function panel(out,cols,rows,fn,flip=false){
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      const u=i/cols,v=j/rows,data=fn(u,v);
      const a=out.add(data.p,data.bind,data.u??u,data.v??v);
      if(!j||!i)continue;
      const b=a-1,c=b-cols,d=c-1;
      out.index.push(...(flip?[a,b,c,c,b,d]:[a,c,b,c,d,b]));
    }
  }
  function finish(){
    for(const out of batches.values()){
      const g=new THREE.BufferGeometry();
      for(const [key,a,n] of [['position',out.p,3],['uv',out.uv,2],['skinWeight',out.weights,4]])
        g.setAttribute(key,new THREE.Float32BufferAttribute(a,n));
      g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(out.bones,4));
      g.setIndex(out.index);g.computeVertexNormals();g.morphTargetsRelative=true;
      g.morphAttributes.position=out.delta.map(a=>new THREE.Float32BufferAttribute(a,3));
      const m=skinnedClone(out.src,g,out.mt);
      m.morphTargetInfluences=out.delta.map(()=>0);
      m.name=prefix+out.piece;
      meshes.push(m);
    }
  }
  return {material,surface,anchor,group,panel,finish};
}

function scholarTailor(B,meshes){
  const detail=scholarLevel(B),female=B.tag==='female';
  const find=part=>meshes.find(m=>m.name.endsWith('_'+part+'_1'));
  const robe=find('Robe'),skirt=find('Skirt'),belt=find('Sash');
  const {material,surface,anchor,group,panel,finish}=garmentPanels(B,meshes,robe,scholarMaterial,'Archive_');
  // Fold the stock stand collar down under the wide shirt collar.
  for(const m of meshes.filter(m=>m.name.includes('_Robe'))){
    const {pts,inv,A}=surface(m);
    const high=female?1504:1548;
    pts.forEach((p,i)=>{
      const dist=Math.abs(p.x);
      if(dist>(female?450:505)){
        const shrink=smooth(female?450:505,female?490:551,dist)*.39;
        p.y+=((female?1416:1448)-p.y)*shrink;
        p.z+=((female?-55:-74)-p.z)*shrink;
        const v=p.clone().multiplyScalar(.001).applyMatrix4(inv);
        A.position.setXYZ(i,v.x,v.y,v.z);
        return;
      }
      if(p.y<=high||dist>122)return;
      const k=smooth(high,high+32,p.y);
      p.y=high+Math.min(9,(p.y-high)*.16);
      p.z=Math.min(lerpLimit(p.z,k),p.z);
      const v=p.clone().multiplyScalar(.001).applyMatrix4(inv);
      A.position.setXYZ(i,v.x,v.y,v.z);
    });
  }
  function lerpLimit(z,t){return z*(1-t)+10*t;}
  scholarDesign({B,robe,skirt,belt,detail,female,group,panel,anchor});
  // Keep the base fittings isolated from the original Mage outfit.
  for(let i=meshes.length-1;i>=0;i--){
    const m=meshes[i],part=m.name.replace(/^Outfit_mage_/,'').replace(/_\d+$/,'');
    if(!['Robe','Boots','Trousers','Skirt'].includes(part)){
      if(m!==belt)m.removeFromParent();
      meshes.splice(i,1);continue;
    }
    const source=m.material.name;
    const name=({Boots:'Boot',Sole:'Sole',Trousers:'Ink',Robe:'Cloth',Lining:'Wine',Trim:'Ink'})[source]||'Cloth';
    const cloth=source==='Robe',pts=surface(m).pts;
    if(cloth){
      const uv=[],colors=[],hem=[];
      for(const p of pts){
        const arm=Math.abs(p.x),sleeve=part==='Robe'&&arm>(female?240:268);
        uv.push(sleeve?p.z/195:(p.x+.38*p.z)/188,(sleeve?arm:p.y)/224);
        hem.push(part==='Skirt'?(p.y-(female?266:294))/100:9,p.x,p.z+42);
        const wave=part==='Skirt'?Math.sin(14*Math.atan2(p.x,p.z)+p.y*.003):Math.sin(.12*arm+.016*p.y);
        const value=.8+wave*.14+Math.sin(.052*p.y+arm*.019)*.075;
        colors.push(value,value,value);
      }
      m.geometry.setAttribute('hem',new THREE.Float32BufferAttribute(hem,3));
      m.geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
      m.geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    }
    m.material=material(name,cloth?'field':'');
    if(cloth)m.material.vertexColors=true;
  }
  finish();
  belt.removeFromParent();
}
