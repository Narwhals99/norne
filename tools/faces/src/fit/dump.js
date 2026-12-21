const { chromium } = require('playwright');const fs=require('fs'),path=require('path');
const REPO='/home/user/norne';
(async()=>{const b=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage();
await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.host!='m.local')return r.abort();const f=path.join(REPO,decodeURIComponent(u.pathname));if(!fs.existsSync(f))return r.fulfill({status:404,body:''});r.fulfill({status:200,body:fs.readFileSync(f),contentType:f.endsWith('.html')?'text/html':f.endsWith('.js')?'text/javascript':'application/octet-stream'})});
await p.goto('http://m.local/maker/index.html?body=male&outfit=none');await p.waitForFunction(()=>window.__viewer&&window.__viewer.cur,null,{timeout:120000});
for(const tag of ['male','female'])for(const lod of [false,true]){
 const o=await p.evaluate(async([tag,lod])=>{await window.__viewer.showBody(tag,lod);const D=window.__raceDbg,B=D.B,m=B.parts[B.headPart],g=m.geometry,A=g.attributes,R=D.restMesh(B,m),O=D.floatMesh(B,m);
  const V=new D.THREE.Vector3(),n=A.position.count,pos=[],nor=[],uv=[],w=[];const nm=new D.THREE.Matrix3().getNormalMatrix(O.M),L=new D.THREE.Matrix3().setFromMatrix4(O.M);
  for(let i=0;i<n;i++){V.fromArray(O.p,i*3).applyMatrix4(O.M);pos.push(V.x,V.y,V.z);V.fromArray(O.n,i*3).applyMatrix3(nm).normalize();nor.push(V.x,V.y,V.z);
   uv.push(A.uv.getX(i),A.uv.getY(i));const q={};for(const c of ['X','Y','Z','W']){const k=A.skinWeight['get'+c](i);if(k>0){const nn=m.skeleton.bones[A.skinIndex['get'+c](i)].name;q[nn]=(q[nn]||0)+k}}w.push(q)}
  const morph={};for(const [k,t] of Object.entries(m.morphTargetDictionary||{})){const a=g.morphAttributes.position[t],e=[];for(let i=0;i<n;i++){V.fromBufferAttribute(a,i).applyMatrix3(L);e.push(V.x,V.y,V.z)}morph[k]=e}
  const inv={},ho=B.hOut;return {name:m.name,pos,nor,uv,w,morph,tris:Array.from(g.index.array),bones:m.skeleton.bones.map(b=>b.name),headRest:B.restW[B.iHead].elements,restW:Object.fromEntries(m.skeleton.bones.map((b,i)=>[b.name,m.skeleton.boneInverses[i].clone().multiply(m.bindMatrix).elements]))}},[tag,lod]);
 fs.writeFileSync(`cache/old-${tag}${lod?'-lod':''}.json`,JSON.stringify(o));console.log(tag,lod,o.name,o.pos.length/3,o.bones.join());}
await b.close()})()
