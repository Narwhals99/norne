// Use the same local, GPU-free Three.js loader as the face checks.
import {readFileSync} from 'node:fs';
const template=readFileSync('tools/portraits/check.mjs','utf8');
const start=template.indexOf('// Use the maker');
const end=template.lastIndexOf('`)(...Object.values(sandbox));');
if(start<0||end<start)throw Error('Check the portrait test harness');
const tests=`
raceSkinsInit();
state.outfit='none';
state.hairStyle={male:'none',female:'none'};
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const list=hairDefs('male').map(d=>d.id),cuts=['windswept','ranger-shag','warrior-knot','coiled-fade'];
assert(new Set(list).size===list.length,'duplicate hair');
for(const id of ['undercut','warrior-tail','side-swept','shaggy','short-curly',...cuts])
  assert(list.includes(id),'missing '+id);
let pairs=0;
for (const lod of [false,true]){
  await showBody('male',lod);tick();tick();
  for(const id of cuts){
    const start=performance.now();
    await setHair(id);tick();
    const parts=cur.hairs[id];
    assert(parts.length===(hairOf(cur).fade?2:1),'missing layers');
    for(const m of parts){
      const g=m.geometry,A=g.attributes;
      console.log(m.name,lod?'low':'full',g.index.count/3,'triangles',Math.round(performance.now()-start),'ms');
      for(const [key,a] of Object.entries(A)){
        assert(a.count===A.position.count&&a.array.every(Number.isFinite),id+' '+key);
      }
      assert(g.index.array.every(i=>i<A.position.count),'index range');
      const v=new THREE.Vector3();
      for(let i=0;i<A.position.count;i++){
        assert(A.skinWeight.getX(i)===1&&m.skeleton.bones[A.skinIndex.getX(i)].name==='Head','binding');
        for(const a of [A.normal,A.flow])assert(Math.abs(v.fromBufferAttribute(a,i).length()-1)<.001,'unit directions');
      }
      for(let j=0;j<6;j++){
        state.hair=j;applyColours();
        assert(m.material.color.equals(new THREE.Color(HAIR[j][1]).multiplyScalar(m.material.userData.hair.lift)),'swatch');
      }
    }
    for(const family of ['human','elf','half-elf']){
      state.race=family;
      for(const face of faceDefs('male')){
        await setFace(face.id);tick();
        assert(Object.values(cur.hairs).flat().every(m=>m.visible===parts.includes(m)),'visibility');
        for(const m of parts){
          const A=m.geometry.attributes,v=new THREE.Vector3();
          m.skeleton.update();
          for(let i=0;i<A.position.count;i+=101){
            m.getVertexPosition(i,v);
            assert(Number.isFinite(v.lengthSq()),'posing');
          }
        }
        pairs++;
      }
    }
    await setHair('none');assert(parts.every(m=>!m.visible),'bald');
  }
}
await Promise.all(Object.values(texCache));
return {pairs};
`;
const runner=template.slice(0,start)+tests+template.slice(end);
await import('data:text/javascript;base64,'+Buffer.from(runner).toString('base64'));
