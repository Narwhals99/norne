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
const variants=['strider','spined','shade','longjaw'];
const sandbox={window:{__instant:true,__time:0,addEventListener(){}},getComputedStyle:()=>({getPropertyValue:()=>""}),document:stub,location:{search:'?race=bugfolk&skin=Sand+bronze&tab=body'},MutationObserver:stub,requestAnimationFrame:stub,THREE,MeshoptDecoder,GLTFLoader,readFileSync,stub,opt};
const js=read('maker/index.html').split('<script type="module">')[1].split('</script>')[0].split('/*UI TIDY CODE*/')[0].split('main().catch(')[0]
.replace(/^import .*$/gm,'').replace(/new THREE.WebGLRenderer\(.*?\);/,'stub;').replace('new OrbitControls(camera, canvas)','{target:new THREE.Vector3(),update(){},addEventListener(){}}')
.replace('async function loadGLB(url) {','async function loadGLB(url) {return loader.parseAsync(Uint8Array.from(readFileSync("maker/"+url)).buffer,"");');
globalThis.document=stub;
sandbox.fetch=async url=>new Response(readFileSync('maker/'+url.split('?')[0]));
const execCode=Object.getPrototypeOf(async()=>{}).constructor;
try {
const B=await new execCode(...Object.keys(sandbox),js+`
state.race='bugfolk';state.lzHeadFor='bugfolk';state.lzHead='longjaw'; state.hairStyle={male:'none',female:'none'};state.face={male:'none',female:'none'};
state.outfit=opt.includes('clothes')?'traveller':'none';
raceSkinsInit();state.skin=SKINS.findIndex(a=>a[0]==='Sand bronze');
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
 if(!human.every(m=>!m.material.visible))throw Error('original visible on Bugfolk');
 state.race='human';for(let i=0;i<5;i++)tick();
 if(human.some(m=>!m.material.visible))throw Error('original did not return');
 state.race='bugfolk';for(let i=0;i<5;i++)tick();
 if(!human.every(m=>!m.material.visible))throw Error('original visible on return to Bugfolk');
 for(const id of ['shade','spined','longjaw','shade','strider','longjaw','spined','shade','strider','longjaw']){
  state.lzHeadFor='bugfolk';state.lzHead=id;
  for(let i=0;i<4;i++)tick();
  if(cur.lzShown!==id)throw Error('Head transition to '+id);
  if(human.some(m=>m.material.visible===(id==='strider'||id==='spined'||id==='shade'||id==='longjaw')))throw Error('Incorrect donor visibility on '+id);
  for(const v of ['strider','spined','shade','longjaw']){
    if(cur.exo[v]?.some(m=>m.visible!==(v===id&&m.userData.src.visible)))throw Error('Body mask '+v+' on '+id);
  }
  if(!cur.lzHeads[id][0].geometry.userData.collar)throw Error('Missing collar on '+id);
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
    for(let k=0;k<A[attr].itemSize;k++)if(P[attr].getComponent(j,k)!==A[attr].getComponent(i,k))mismatches++;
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
