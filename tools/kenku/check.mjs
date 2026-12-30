import {readFileSync} from 'node:fs';

// Run the maker module with real Three.js meshes and animation. Stub only the browser surface.
const read=p=>readFileSync(p,'utf8');
const mod=js=>'data:text/javascript;base64,'+Buffer.from(js).toString('base64');
const three=mod(read('vendor/three.module.min.js')),THREE=await import(three);
const utils=mod(read('maker/lib/utils/BufferGeometryUtils.js').replaceAll("'three'","'"+three+"'"));
const {GLTFLoader}=await import(mod(read('maker/lib/loaders/GLTFLoader.js').replaceAll("'three'","'"+three+"'").replace('../utils/BufferGeometryUtils.js',utils)));
const {MeshoptDecoder}=await import(mod(read('maker/lib/libs/meshopt_decoder.module.js')));

const stub=new Proxy(function(){},{get(o,k){if(k===Symbol.iterator)return [][Symbol.iterator].bind([]);if(k===Symbol.toPrimitive)return ()=>0;return stub},apply(){return stub},construct(){return stub}});
const opt=process.argv.slice(2);
const variants=['crow','rook','jay'];
const sandbox={window:{__instant:true,__time:0,addEventListener(){}},getComputedStyle:()=>({getPropertyValue:()=>""}),document:stub,location:{search:'?race=kenku&skin=Raven+black&tab=body'},MutationObserver:stub,requestAnimationFrame:stub,THREE,MeshoptDecoder,GLTFLoader,readFileSync,stub,opt,variants};
const js=read('maker/index.html').split('<script type="module">')[1].split('</script>')[0].split('/*UI TIDY CODE*/')[0].split('main().catch(')[0]
.replace(/^import .*$/gm,'').replace(/new THREE.WebGLRenderer\(.*?\);/,'stub;').replace('new OrbitControls(camera, canvas)','{target:new THREE.Vector3(),update(){},addEventListener(){}}')
.replace('async function loadGLB(url) {','async function loadGLB(url) {return loader.parseAsync(Uint8Array.from(readFileSync("maker/"+url)).buffer,"");');
globalThis.document=stub;
sandbox.fetch=async url=>new Response(readFileSync('maker/'+url.split('?')[0]));
const execCode=Object.getPrototypeOf(async()=>{}).constructor;
try {
const B=await new execCode(...Object.keys(sandbox),js+`
state.race='kenku';state.lzHeadFor='kenku';state.lzHead='jay'; state.hairStyle={male:'none',female:'none'};state.face={male:'none',female:'none'};
state.outfit=opt.includes('clothes')?'traveller':'none';
raceSkinsInit();state.skin=SKINS.findIndex(a=>a[0]==='Raven black');
if(state.skin<0)state.skin=0;
state.eye=Math.max(0,EYES.findIndex(a=>a[0]==='Amber'));
if(opt.includes('heavy')){state.weight=1;state.muscle=1}
if(opt.includes('thin')){state.weight=-1;state.muscle=-1}
if(opt.includes('tpose')) state.pose='rest';
if(opt.includes('pose')) state.pose=opt[opt.indexOf('pose')+1];
await showBody(opt.includes('female')?'female':'male',opt.includes('lod'));
applyColours();for(let i=0;i<5;i++)tick();
{
 const human=Object.values(cur.parts).filter(m=>!m.name.endsWith('_Head'));
 if(!human.every(m=>!m.material.visible))throw Error('original visible on Kenku');
 state.race='human';for(let i=0;i<5;i++)tick();
 if(human.some(m=>!m.material.visible))throw Error('original did not return');
 state.race='kenku';for(let i=0;i<5;i++)tick();
 if(!human.every(m=>!m.material.visible))throw Error('original visible on return to Kenku');
 if(opt.includes('clothes')&&(!cur.outfits.traveller||state.outfit!=='traveller'))throw Error('Outfit not loaded');
 const bills=new Map();
 const horns={crow:crowHorn, rook:rookHorn, jay:jayHorn};
 for(const id of ['crow','rook','jay','raven','rook','crow','raven','jay']){
   state.lzHeadFor='kenku';state.lzHead=id;for(let i=0;i<4;i++)tick();
   if(cur.lzShown!==id)throw Error('Head transition to '+id);
   for(const name of variants){
     for(const m of cur.exo[name]||[]){
       if(m.visible!==(m.userData.src.visible&&name===id))throw Error(name+' body on '+id);
     }
     if(id!==name&&cur[name+'Coat']?.some(m=>m.visible))throw Error(name+' feathers on '+id);
   }
   if(id==='raven'){
     if(!cur.lzHeads.raven[0].visible||!cur.lzHeads.raven.some(m=>m.name==='Race_KenkuBeak'&&m.visible))
       throw Error('Raven head or beak missing');
     if(!Object.values(cur.plume).flat().some(m=>m.visible))throw Error('Missing Raven plumage');
     continue;
   }
   const head=cur.lzHeads[id],coat=cur[id+'Coat'];
   if(!head[0].geometry.userData.collar)throw Error('Missing collar '+id);
   if(!coat.some(m=>m.visible))throw Error('Missing plumage '+id);
   if(Object.values(cur.plume).flat().some(m=>m.visible))throw Error('Double feathers');
   if(Object.values(cur.featherTail).flat().some(m=>m.visible))throw Error('Double tail');
   const bill=head.find(m=>m.material===horns[id]);
   const pos=bill.geometry.attributes.position.array;
   if(bills.has(id)){
     if(bills.get(id).some((n,i)=>pos[i]!==n))throw Error('Bill changed '+id);
   }else bills.set(id,pos.slice());
   if(id==='rook'||id==='jay'){
     const tail=coat.find(m=>m.userData.tailStart!==undefined);
     if(!tail?.visible||tail.geometry.drawRange.start!==(tail.userData.src.visible?0:tail.userData.tailStart))
       throw Error('Tail mask '+id);
   }
 }
 for(const id of variants)for(const m of [...cur[id+'Coat'],...cur.lzHeads[id].slice(1)]){
   const a=m.geometry.attributes;
   for(const data of Object.values(a)) if(data.count!==a.position.count||data.array.some(x=>!Number.isFinite(x)))throw Error('Bad attribute '+m.name);
   for(let v=0;v<a.position.count;v++){
     let sum=0;
     for(let i=0;i<4;i++){sum+=a.skinWeight.getComponent(v,i);if(a.skinIndex.getComponent(v,i)>=m.skeleton.bones.length)throw Error('Bad index '+m.name)}
     if(Math.abs(sum-1)>.00015)throw Error('Bad weight '+m.name);
   }
 }
 console.log('transition OK')
}
console.log('preview',cur.tag,state.pose,state.race,SKINS[state.skin],cur.hH,cur.soleY0);
return cur;`)(...Object.values(sandbox));
B.root.updateMatrixWorld(true);
for(const id of variants){
 const body=[...B.exo[id],B.lzHeads[id][0]],shared=new Map(),joints=new Map();
 let error=0,count=0,mismatches=0;
 const v=new THREE.Vector3(),n=new THREE.Vector3(),o=new THREE.Vector3();
 for(const m of body){
  m.skeleton.update();
  const g=m.geometry,A=g.attributes,pos=A.position;
  const name=m.name.replace(/^Race_[^_]+_/,'');
   if(g.index.array.some(i=>i>=pos.count))throw Error('Index issue');
   for(const a of Object.values(A))if(a.count!==pos.count||a.array.some(t=>!Number.isFinite(t)))throw Error('Invalid vertex data');
   for(let i=0;i<pos.count;i++){
     let sum=0;
     for(let k=0;k<4;k++){
       if(A.skinIndex.getComponent(i,k)>=m.skeleton.bones.length)throw Error('Bone index');
       sum+=A.skinWeight.getComponent(i,k);
     }
     if(Math.abs(sum-1)>.00015)throw Error('Bone weight');
   }
  for(let i=0;i<pos.count;i++){
   const key=[pos.getX(i),pos.getY(i),pos.getZ(i)].join(',');
   const opposite=shared.get(key);
   if(!opposite){shared.set(key,[m,i]);continue}
   const [prev,j]=opposite;if(m===prev)continue;
   const a=prev.name.replace(/^Race_[^_]+_/,''),pair=[a,name].sort().join('/');
   m.getVertexPosition(i,v).applyMatrix4(m.matrixWorld);prev.getVertexPosition(j,o).applyMatrix4(prev.matrixWorld);
   const d=v.distanceTo(o);
   if(!Number.isFinite(d))throw Error(pair);
   error=Math.max(d,error);count++;joints.set(pair,(joints.get(pair)||0)+1);
   const P=prev.geometry.attributes;
   for(const attr of ['normal','skinIndex','skinWeight','color']){
    for(let k=0;k<A[attr].itemSize;k++)if(P[attr].getComponent(j,k)!==A[attr].getComponent(i,k)){
       if(mismatches<2)console.log(pair,attr,i,j,P[attr].getComponent(j,k),A[attr].getComponent(i,k));
       mismatches++;
     }
   }
   for(let h=0;h<g.morphAttributes.position.length;h++){
    v.fromBufferAttribute(g.morphAttributes.position[h],i);o.fromBufferAttribute(prev.geometry.morphAttributes.position[h],j);
    if(v.distanceTo(o)>1e-7)throw Error(pair+' morph gap');
   }
  }
 }
 console.log('BOUNDARY',id,B.tag,!!B.lod,joints.size,count,mismatches,error,B.lzHeads[id][0].geometry.userData.collar);
 if(joints.size!==14||mismatches||error>1e-6)console.log('Review',JSON.stringify([...joints]));
 if(joints.size!==14||mismatches||error>1e-6)process.exitCode=1;
}
}catch(e){console.log(e.message.slice(0,200),e.stack.split('\n').slice(1,5).map(l=>l.slice(0,210)));process.exitCode=1}
