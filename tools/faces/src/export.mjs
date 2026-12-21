// node export.mjs <face.json> <outdir> : full + phone GLB, quantised + meshopt, vertex order kept
import {Document,NodeIO,Accessor} from '@gltf-transform/core';import {EXTMeshoptCompression,KHRMeshQuantization} from '@gltf-transform/extensions';import {quantize,simplifyPrimitive,compactPrimitive,dedup,weldPrimitive} from '@gltf-transform/functions';import {MeshoptEncoder,MeshoptDecoder,MeshoptSimplifier} from 'meshoptimizer';import fs from 'fs';
await MeshoptEncoder.ready;await MeshoptDecoder.ready;await MeshoptSimplifier.ready;
const io=new NodeIO().registerExtensions([EXTMeshoptCompression,KHRMeshQuantization]).registerDependencies({'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder});
const inv=JSON.parse(fs.readFileSync(new URL('data/bones.json',import.meta.url)));
export async function run(file,out){const J=JSON.parse(fs.readFileSync(file));const res={};
for(const lod of [0,1]){const d=new Document(),b=d.createBuffer(),sc=d.createScene();const js=J.bones.map(n=>{const x=d.createNode(n);sc.addChild(x);return x});
 const ib=d.createAccessor().setType('MAT4').setArray(new Float32Array(J.bones.flatMap(n=>inv[J.tag][n]))).setBuffer(b);
 for(const m of J.meshes){const n=m.pos.length/3;const A=(a,t)=>d.createAccessor().setType(t).setArray(a).setBuffer(b);
  const p=d.createPrimitive().setMaterial(d.createMaterial(m.mat)).setIndices(A(new Uint16Array(m.tris),'SCALAR')).setAttribute('POSITION',A(new Float32Array(m.pos),'VEC3')).setAttribute('NORMAL',A(new Float32Array(m.nor),'VEC3')).setAttribute('TEXCOORD_0',A(new Float32Array(m.uv),'VEC2'));
  if(m.col)p.setAttribute('COLOR_0',A(new Uint8Array(m.col.map(v=>Math.round(255*Math.min(1,Math.max(0,v))))),'VEC3').setNormalized(true));
  const J0=new Uint8Array(n*4),W0=new Float32Array(n*4);for(let i=0;i<n;i++){const w=m.w.slice(i*5,i*5+5).map((v,k)=>[v,k]).sort((a,b)=>b[0]-a[0]).slice(0,4);const s=w.reduce((a,x)=>a+x[0],0)||1;w.forEach(([v,k],q)=>{J0[i*4+q]=v>0?k:0;W0[i*4+q]=v/s})}
  p.setAttribute('JOINTS_0',A(J0,'VEC4')).setAttribute('WEIGHTS_0',A(W0,'VEC4'));const names=Object.keys(m.morph);
  for(const k of names){const t=d.createPrimitiveTarget(k).setAttribute('POSITION',A(new Float32Array(m.morph[k]),'VEC3'));if(m.mnor[k]&&!lod)t.setAttribute('NORMAL',A(new Float32Array(m.mnor[k]),'VEC3'));p.addTarget(t)}
  const me=d.createMesh(m.name).addPrimitive(p).setExtras({targetNames:names});const nd=d.createNode(m.name).setMesh(me).setSkin(d.createSkin().setInverseBindMatrices(ib).setSkeleton(js[0]));js.forEach(x=>nd.getSkin().addJoint(x));sc.addChild(nd);
  if(lod&&m.mat!=='Lash'){   // the phone version: fewer triangles, with every point of the lids and the neck edge kept
   const I=new Uint32Array(m.tris),P=new Float32Array(m.pos),skin=m.mat==='Skin',lock=new Uint8Array(n);
   if(skin)for(const v of m.keep)lock[v]=1;
   const at=new Float32Array(m.nor);
   const [ix]=MeshoptSimplifier.simplifyWithAttributes(I,P,3,at,3,skin?[.25,.25,.25]:[.05,.05,.05],lock,Math.floor(I.length/3*(skin?.47:.36))*3,skin?.02:.05,skin?['LockBorder']:[]);
   p.getIndices().setArray(new Uint16Array(ix));compactPrimitive(p)}
  if(lod)res.tris=(res.tris||0)+p.getIndices().getCount()/3;}
 await d.transform(quantize({quantizePosition:15,quantizeNormal:8,quantizeTexcoord:13,quantizeWeight:8,quantizationVolume:'scene'}));
 d.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({method:EXTMeshoptCompression.EncoderMethod.FILTER});
 const f=`${out}/face-${J.id}${lod?'-lod':''}.glb`;await io.write(f,d);res[lod?'lod':'full']=fs.statSync(f).size}
 return res}
for(const f of process.argv.slice(2,-1))console.log(f.split('/').pop(),JSON.stringify(await run(f,process.argv.at(-1))))
