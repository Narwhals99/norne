import {readFileSync} from 'node:fs';
// Run at the repo root. Stub browser, network and GPU, keeping Three.js and all skinned geometry.
const read=p=>readFileSync(p,'utf8');
const mod=js=>'data:text/javascript;base64,'+Buffer.from(js).toString('base64');
const three=mod(read('vendor/three.module.min.js')),THREE=await import(three);
const utils=mod(read('maker/lib/utils/BufferGeometryUtils.js').replaceAll("'three'","'"+three+"'"));
const {GLTFLoader}=await import(mod(read('maker/lib/loaders/GLTFLoader.js').replaceAll("'three'","'"+three+"'").replace('../utils/BufferGeometryUtils.js',utils)));
const {MeshoptDecoder}=await import(mod(read('maker/lib/libs/meshopt_decoder.module.js')));
const stub=new Proxy(function(){},{get(o,k){if(k===Symbol.iterator)return [][Symbol.iterator].bind([]);if(k===Symbol.toPrimitive)return ()=>0;return stub},apply(){return stub},construct(){return stub}});
const opt=process.argv.slice(2);
const sandbox={window:{__instant:true,__time:0,addEventListener(){}},getComputedStyle:()=>({getPropertyValue:()=>""}),document:stub,location:{search:''},MutationObserver:stub,requestAnimationFrame:stub,THREE,MeshoptDecoder,GLTFLoader,readFileSync,stub,opt};

sandbox.cancelAnimationFrame=stub;sandbox.setInterval=stub; sandbox.localStorage=stub; sandbox.innerWidth=1600;sandbox.innerHeight=1200;

globalThis.self=globalThis;
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
const nativeFetch=globalThis.fetch;
globalThis.fetch=async url=>String(url).startsWith('assets/')
  ? new Response(readFileSync('maker/'+url.split('?')[0])) : nativeFetch(url);
globalThis.document=stub;
globalThis.ProgressEvent=class{};

const js=read('maker/index.html').split('<script type="module">')[1].split('</script>')[0].split('/*UI TIDY CODE*/')[0].split('main().catch(')[0]
.replace(/^import .*$/gm,'').replace(/new THREE.WebGLRenderer\(.*?\);/,'stub;').replace('new OrbitControls(camera, canvas)','{target:new THREE.Vector3(),update(){},addEventListener(){}}')
.replace('async function loadGLB(url) {','async function loadGLB(url) {return loader.parseAsync(Uint8Array.from(readFileSync("maker/"+url)).buffer,"");')
.replace('const t = await new THREE.TextureLoader().loadAsync(src);','const t=new THREE.Texture({data:readFileSync("maker/"+url),width:1,height:1});');
const execCode=Object.getPrototypeOf(async()=>{}).constructor;
try{
const engine=await new execCode(...Object.keys(sandbox),js+`
// Use the maker's actual face selection, posing, tint and beard code.
raceSkinsInit();
state.race='human';
state.outfit='none';
state.hairStyle={male:'none',female:'none'};
let stubble=0,faces=0,expressions=0,beards=0,races=0,portraits=0;
const assert=(ok,label)=>{if(!ok)throw Error(label)};
const vector = new THREE.Vector3();
function ensureGeometry(m,id) {
  const g=m.geometry, A=g.attributes, n=A.position.count;
  for(const a of Object.values(A))assert(a.count===n, id+' attribute length');
  for(const a of Object.values(g.morphAttributes).flat())assert(a.count===n, id+' morph length');
  assert(g.index.array.every(i=>i<n), id+' triangle index');
  for(let i=0;i<n;i++){
    const w=A.skinWeight, total=w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i);
    assert(Math.abs(total-1)<.01,id+' weights');
    assert(Number.isFinite(vector.fromBufferAttribute(A.position,i).lengthSq()),id+' position');
  }
}
function sample(m,id){
  m.skeleton.update();
  for(let i=0;i<m.geometry.attributes.position.count;i+=9){
    m.getVertexPosition(i,vector);
    assert(Number.isFinite(vector.lengthSq()),id+' posed vertex');
  }
}
for(const family of ['human','elf','half-elf']){
state.race=family;
for(const tag of ['male','female'])for(const lod of [false,true]){
  await showBody(tag,lod);
  applyColours();tick();tick();
  for(const {id} of faceDefs(tag)){
    await setFace(id);tick();
    await Promise.all(Object.values(texCache));
    const ms=cur.faces[id],head=ms.find(m=>m.userData.skin);
    assert(head.visible && !cur.parts[cur.headPart].visible,id+' visibility');
    assert(hasMoods(cur,id),id+' expression data');
    for(const m of ms.filter(m=>!m.userData.grid))ensureGeometry(m,id);
    const shader={...THREE.ShaderLib.standard,uniforms:{}};
    head.material.onBeforeCompile(shader);
    assert(shader.fragmentShader.includes('pigmentFace') && shader.uniforms.portraitBrow,id+' brow hook');
    const eyes=ms.filter(m=>m.material.name==='PortraitEye');
    assert(eyes.length===1 && eyes[0].material.map.image.width===384,id+' iris');
    assert(head.material.map===await getTex('assets/face-'+id+'.webp',true) && !!head.material.normalMap===!lod,id+' skin pictures');
    if(family!=='human'){
      const g=head.geometry,O=floatMesh(cur,head),delta=new THREE.Matrix3().setFromMatrix4(O.M),{d}=shapeDelta(cur,head,shapeOf(raceDef(family)),'head');
      assert(d.every(Number.isFinite)&&d.some(x=>Math.abs(x)>1e-5),id+' missing elf shape');
      for(let i=0;i<g.attributes.position.count;i++){
        vector.fromArray(O.p,i*3).applyMatrix4(O.M);
        if(vector.y<FACE_FRAME[tag].o[1]-.1)assert(vector.fromArray(d,i*3).applyMatrix3(delta).length()<1e-6,id+' collar moved');
      }
      const tip=[0,0];   // both ears rise to a point, and by the same amount
      for(let i=0;i<d.length;i+=3){
        const side=vector.fromArray(O.p,i).applyMatrix4(O.M).x>0?1:0;
        tip[side]=Math.max(tip[side],vector.fromArray(d,i).applyMatrix3(delta).y);
      }
      assert(tip[0]>.009&&tip[1]>.009&&Math.abs(tip[0]-tip[1])<.003,id+' pointed ears as '+family+' '+tip);
      portraits++;
    }
    // the neck edge is the body's own, so no gap can open under a collar
    const base=floatMesh(cur,cur.parts[cur.headPart]),edge=[];
    for(let i=0;i<base.p.length;i+=3)edge.push(vector.fromArray(base.p,i).applyMatrix4(base.M).toArray());
    const own=floatMesh(cur,head);let low=0;
    for(let i=0;i<own.p.length/3;i++){
      const q=vector.fromArray(own.p,i*3).applyMatrix4(own.M).toArray();
      if(edge.some(e=>Math.hypot(e[0]-q[0],e[1]-q[1],e[2]-q[2])<2e-4))low++;
    }
    assert(low>=36,id+' neck seam '+low);
    for(const [mood] of MOODS){
      setMood(mood,true);tick();sample(head,id);expressions++;
    }
    setMood('',true);
    for(const bd of beardDefs(tag)){
      await loadBeardData(bd.files[Number(lod)]);
      setBeard(bd.id);tick();await Promise.all(Object.values(texCache));await null;tick();
      const hair=beardMeshes(cur),key=id+' '+bd.id;
      const skin=head.userData.own;
      if(bd.id==='stubble'){
        assert(hair.length===0 && skin.alphaMap===await getTex('assets/face-stubble.webp',false),key+' expected skin mask');
        const shader={...THREE.ShaderLib.standard,uniforms:{}};
        skin.onBeforeCompile(shader);
        assert(shader.fragmentShader.includes('whiskerCover') && shader.fragmentShader.includes('pigmentFace'),key+' mask shader');
        const saved=skin.alphaMap;
        for(const [mood] of MOODS){
          setMood(mood,true);tick();sample(head,key);
          assert(skin.alphaMap===saved,key+' expression mask');
        }
        setBeard('none');tick();
        assert(!skin.alphaMap&&!beardMeshes(cur).length,key+' mask not cleared');
        setBeard('stubble');tick();await Promise.all(Object.values(texCache));await null;tick();
        assert(skin.alphaMap===saved,key+' mask not restored');
        stubble++;
        continue;
      }
      assert(!skin.alphaMap,key+' stale mask');
      assert(hair.length,key+' missing beard');
      for(const m of hair) {
        const b=m.userData.bind;
        const cage=head.userData.cage;assert(m.visible && b.head===cage,key+' attachment');
        ensureGeometry(m,key);
        for(let i=0;i<b.n;i++){
          vector.fromArray(b.off,3*i);
          for(let k=3*i;k<3*i+3;k++)if(b.bary[k]){
            const root=b.roots[k], w=b.bary[k]/255, pos=cage.geometry.attributes.position;
            assert(root<pos.count,key+' root index');
            vector.x+=w*pos.getX(root);vector.y+=w*pos.getY(root);vector.z+=w*pos.getZ(root);
          }
          const pos=m.geometry.attributes.position;
          assert(Math.hypot(vector.x-pos.getX(i),vector.y-pos.getY(i),vector.z-pos.getZ(i))<1e-5,key+' detached');
        }
      }
      for(const [mood] of MOODS){
        setMood(mood,true);tick();
        for(const m of hair)sample(m,key);
      }
      beards++;
    }
    setBeard('none');setMood('',true);faces++;
  }
}
}
const id=state.face[cur.tag],mesh=cur.faces[id].find(m=>m.userData.skin);
const before=mesh.geometry.attributes.position.array.slice();
const saved=lookGet();
for(const race of ['elf','human','half-elf']){
  setRace(race);tick();tick();
  await Promise.all(Object.values(texCache));
  const map=await getTex('assets/face-'+id+'.webp',true);
  assert(mesh.material.map===map,race+' stale skin');
  const coords=mesh.geometry.attributes.position.array;
  assert(coords.every((x,i)=>before[i]===x)===(race==='half-elf'),race+' wrong sculpt');
  if(race==='human')assert(coords.every((x,i)=>x===mesh.geometry.userData.orig.p[i]),'human restore');
}
assert(JSON.stringify(lookGet())===JSON.stringify(saved),'race round trip');
state.eye=3;state.hair=4;applyColours();tick();
for(const id of ['human','elf','half-elf','dwarf','gnome','goblin','ogre','vampire','satyr','gorgon','centaur']){
  setRace(id);raceStep(cur,1);tick();tick();
  const head=cur.faces[state.face[cur.tag]].find(m=>m.userData.skin);
  assert(state.race===id && head.visible,id+' face switch');
  sample(head,id);races++;
}
setRace('human');await setFace('none');tick();
assert(cur.parts[cur.headPart].visible,'base head did not return');
await Promise.all(Object.values(texCache));
return {faces,expressions,beards,races,stubble,portraits};

`)(...Object.values(sandbox));
console.log(engine);
}catch(e){console.error(e.message.slice(-330),e.stack.split('\n').slice(1,6).map(t=>t.slice(0,195)));process.exitCode=1}
