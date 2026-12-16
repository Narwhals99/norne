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
  ? new Response(readFileSync('maker/'+url)) : nativeFetch(url);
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
    assert(eyes.length>=2 && eyes.every(m=>m.material.map.image.width===512),id+' iris');
    if(family!=='human'){
      assert(head.material.map===await getTex(elvenMap(family,id),true),id+' map '+family);
      for(const m of [head,...eyes]){
        const {R}=m.userData.portraitBind,g=m.geometry;
        const {d,nrm}=shapeDelta(cur,m,shapeOf(raceDef(family)),m===head?'head':'eyes',eyes);
        assert(d.every(Number.isFinite)&&nrm.every(Number.isFinite),id+' invalid delta');
        assert(d.some(x=>Math.abs(x)>1e-5),id+' missing sculpt');
        assert(g.attributes.position.array.some((x,i)=>x!==g.userData.orig.p[i]),id+' neutral mesh');
        if(m!==head)continue;
        const inside=g.attributes.mouthInside.array;
        assert(inside.some(Boolean) && inside.every(x=>x===0||x===1),id+' mouth lining mask');
        assert(shader.fragmentShader.includes('vInside') && shader.uniforms.earStrength.value>0,id+' lining shader');
        for(let j=0;j<R.tris.length;j+=3){
          const a=inside[R.tris[j]],b=inside[R.tris[j+1]],c=inside[R.tris[j+2]];
          assert(a===b && b===c,id+' mask crosses lip edge');
        }
        const delta=new THREE.Matrix3().setFromMatrix4(g.userData.orig.M);
        for(let i=0;i<R.n;i++){
          const y=R.pos[3*R.weld[i]+1]-FACE_FRAME[tag].o[1];
          if(inside[i])assert(Math.abs(y*1000/FACE_FRAME[tag].s[1]-portraitProfiles[id].mouth[0])<=16,id+' mask outside mouth');
          if(y<-.1)assert(vector.fromArray(d,i*3).applyMatrix3(delta).length()<1e-6,id+' collar moved');
        }
      }
      portraits++;
    }
    for(const [mood] of MOODS){
      setMood(mood,true);tick();sample(head,id);expressions++;
    }
    setMood('',true);
    for(const bd of beardDefs(tag)){
      await loadBeardData(bd.files[Number(lod)]);
      setBeard(bd.id);tick();
      const hair=beardMeshes(cur),key=id+' '+bd.id;
      const skin=head.userData.own;
      if(bd.id==='stubble'){
        assert(hair.length===0 && skin.alphaMap?.image?.width===768,key+' expected skin mask');
        const shader={...THREE.ShaderLib.standard,uniforms:{}};
        skin.onBeforeCompile(shader);
        assert(shader.fragmentShader.includes('whiskerCover') && shader.fragmentShader.includes('pigmentFace'),key+' mask shader');
        const saved=skin.alphaMap;
        const pixels=saved.image.data;
        assert(saved.format===THREE.RedFormat && pixels.length===768*832,key+' coverage dimensions');
        assert(pixels.some(value=>value>0) && !pixels.subarray(439*768).some(Boolean),key+' coverage area');
        for(const [mood] of MOODS){
          setMood(mood,true);tick();sample(head,key);
          assert(skin.alphaMap===saved,key+' expression mask');
        }
        setBeard('none');tick();
        assert(!skin.alphaMap&&!beardMeshes(cur).length,key+' mask not cleared');
        setBeard('stubble');tick();
        assert(skin.alphaMap===saved,key+' mask not restored');
        stubble++;
        continue;
      }
      assert(!skin.alphaMap,key+' stale mask');
      assert(hair.length,key+' missing beard');
      for(const m of hair) {
        const b=m.userData.bind;
        assert(m.visible && b.head===head,key+' attachment');
        ensureGeometry(m,key);
        for(let i=0;i<b.n;i++){
          vector.fromArray(b.off,3*i);
          for(let k=3*i;k<3*i+3;k++)if(b.bary[k]){
            const root=b.roots[k], w=b.bary[k]/255, pos=head.geometry.attributes.position;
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
  const map=race==='human'?mesh.material.userData.baseMap:await getTex(elvenMap(race,id),true);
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
