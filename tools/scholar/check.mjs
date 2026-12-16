// Run the actual maker with local GLBs and Three.js in the portrait test harness.
import {readFileSync} from 'node:fs';
const harness=readFileSync('tools/portraits/check.mjs','utf8');
const start=harness.indexOf('// Use the maker');
const end=harness.lastIndexOf('`)(...Object.values(sandbox));');
if(start<0||end<start)throw Error('Check the portrait harness');
const tests=`
raceSkinsInit();
state.race='lizardfolk';state.lzHead='skink';state.lzHeadFor=state.race;
state.hairStyle={male:'none',female:'none'};
const expect=(ok,label)=>{if(!ok)throw Error(label);};
const point=new THREE.Vector3();
for(const tag of ['male','female'])for(const lod of [false,true]){
  state.weight=0;state.muscle=0;state.outfit='scholar';state.wear.scholar={};
  await showBody(tag,lod);
  const list=cur.outfits.scholar;
  const parts=list.filter(m=>m.name.startsWith('Archive_'));
  expect(parts.length>0,'No scholar geometry');
  for(const p of outfitDef('scholar').pieces[tag])
    expect(list.some(m=>m.userData.piece===p.id&&m.visible),'Missing '+p.id);
  for(const m of parts){
    const g=m.geometry,A=g.attributes;
    expect(g.morphAttributes.position.length===4,m.name+' shapes');
    for(const attr of [...Object.values(A),...g.morphAttributes.position]){
      expect(attr.count===A.position.count&&attr.array.every(Number.isFinite),m.name+' attribute');
    }
    for(let i=0;i<A.position.count;i++){
      let sum=0;
      for(let c=0;c<4;c++){
        sum+=A.skinWeight.getComponent(i,c);
        expect(A.skinIndex.getComponent(i,c)<m.skeleton.bones.length,'joint');
      }
      expect(Math.abs(sum-1)<.0001,m.name+' skin weights');
    }
  }
  for(const [pose,w,muscle] of [['idle',0,0],['walking_lunge',-1,.4],['arms_overhead',1,1],['deep_squat',0,-1]]){
    state.weight=w;state.muscle=muscle;applyShape();setPose(pose);tick();
    expect(state.pose===pose,'Unknown pose '+pose);
    scene.updateMatrixWorld(true);
    for(const m of parts){
      m.skeleton.update();
      for(let i=0;i<m.geometry.attributes.position.count;i+=13){
        m.getVertexPosition(i,point).applyMatrix4(m.matrixWorld);
        expect(Number.isFinite(point.lengthSq())&&point.length()<4,m.name+' posed vertex');
      }
    }
  }
  state.wear.scholar={Belt:false};applyMaterials();
  expect(!list.some(m=>m.visible&&['Belt','Scrolls'].includes(m.userData.piece)),'Floating case');
  state.wear.scholar={};applyMaterials();
  await setOutfit('mage');
  expect(!list.some(m=>m.visible)&&cur.outfits.mage.some(m=>m.visible),'Mage switch');
  await setOutfit('scholar');
  expect(!cur.outfits.mage.some(m=>m.visible)&&parts.every(m=>m.visible),'Scholar switch');
  console.log(tag,lod?'light':'full',parts.reduce((n,m)=>n+m.geometry.index.count/3,0),'added triangles');
}
return 'Scholar checks passed';
`;
const code=harness.slice(0,start)+tests+harness.slice(end);
await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
