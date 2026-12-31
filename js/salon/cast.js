import {makeFighter,decodeFighter} from '../../fight/js/fighters.js';
import {V,pi,tau,sin,cos} from './art.js';
import {pipe} from './set.js';
import {dealPose} from './performance.js';

// Take the seated rotations from a Norne tavern patron. Preserve the maker's
// scale, bone lengths and skin bindings, even if the bone ordering differs.
function seated(D,P){
 const a=P.clips.sit,b=D.clips.guard;
 const indices=D.bones.map(bone=>P.bones.findIndex(p=>p.n===bone.n));
 if(indices.includes(-1))throw Error('Incompatible seated rig');
 const clip={...a,off:indices.map(i=>a.off[i]),still:indices.map(i=>a.still[i]),data:a.data.slice(),scale:b.scale,objs:{}};
 D.bones.forEach((bone,i)=>{
  if(bone.n==='root'||bone.n==='pelvis')return;
  const xyz=b.data.subarray(b.off[i]+4,b.off[i]+7);
  for(let j=0;j<(clip.still[i]?1:clip.frames);j++)clip.data.set(xyz,clip.off[i]+7*j+4);
 });
 return {...D,clips:{sit:clip},objs:{}};
}

// A single same-origin maker at a time. The appearance is local to the frame
// fragment, never included in a request, shared game message or public cache.
function bake(look,query,index,signal){
 return new Promise((resolve,reject)=>{
  const frame=document.createElement('iframe'),id='salon-'+index;
  const finish=(data)=>{
   clearTimeout(timer);
   removeEventListener('message',receive);
   signal.removeEventListener('abort',cancel);
   frame.remove();
   if(data)resolve(data);else reject(Error('Seat unavailable'));
  };
  const cancel=()=>finish(null),timer=setTimeout(cancel,60000);
  const receive=e=>{
   if(e.origin!==location.origin||e.source!==frame.contentWindow||e.data?.type!=='norne-figbake'||e.data.id!==id)return;
   finish(e.data.data);
  };
  addEventListener('message',receive);
  signal.addEventListener('abort',cancel,{once:true});
  frame.hidden=true;frame.tabIndex=-1;frame.title='Preparing seated figure';
  frame.src='maker/index.html?bake=1&lod&'+query+'#'+encodeURIComponent(JSON.stringify({id,salon:true,look,weapon:'sword'}));
  document.body.appendChild(frame);
 });
}

export function cast(scene,U,angles,data,signal,request,heads){
 const library=new Map(),actors=[],n=angles.length-1;
 function load(path){
  if(!library.has(path))library.set(path,fetch(path,{signal}).then(async r=>{
   if(!r.ok)throw Error('Missing figure');
   const raw=await r.json();
   if(!signal.aborted)return decodeFighter(raw);
  }));
  return library.get(path);
 }
 const patron=id=>load('fight/npc/a-p'+id+'.json');
 const axis=V(0,1,0);
 function sit(D,i,x,y,z,a,gesture='sit'){
  if(signal.aborted)return;
  const drinks=gesture==='sitsip',offset=i*.73;
  const F=makeFighter(D,U);
  F.play(drinks?'sitsip':'sit',{fade:0,at:offset});F.update(0);
  F.root.rotation.y=a+pi;
  F.root.position.copy(V(x,y+.10,z)).sub(F.bone('pelvis').applyAxisAngle(axis,a+pi));
  // Sample the actual seated rig once. Sips and idle sways must not make
  // text bob up and down while someone is reading a hand.
  if(i<=n){F.update(0);F.bone('Head',heads[i]);}
  F.objRoot.visible=drinks;
  scene.add(F.root,F.objRoot);
  actors[i]={F,offset,smoke:gesture==='pipe'?pipe(scene,data.gfx.smoke):null};
  request();
 }
 function seat(D,i,gesture){
  const a=angles[i],d=i===n?1.435:1.49;
  sit(D,i,d*sin(a),i===n?.544:.515,d*cos(a),a,gesture);
 }
 // Missing models leave the named chair available. Never substitute an
 // unrelated patron for a player's saved appearance.
 Promise.all([load('art/ui/tavern/dealer.json'),patron('07')]).then(([d,p])=>{
  if(!signal.aborted)seat(seated(d,p),n);
 }).catch(()=>{});
 let seed=0;
 for(const c of String(data.id))seed=(seed*31+c.charCodeAt(0))>>>0;
 const drinkers=['14','08','13','11','15','03','10','12'];
 const smokers=['16','04','07','15'];
 const pick=(list,i)=>list[(seed+i)%list.length];
 const places=[[-1,2],[1,3],[1,4],[-1,1]];
 for(let i=0;i<=[-1,0,1,3][data.gfx.crowd];i++){
  const [k,j]=places[i],a=.4+j*tau/5;
  patron(i===0?pick(smokers,0):pick(drinkers,i)).then(d=>
   sit(d,n+1+i,k*2.52+.93*sin(a),.55,-3.04+.93*cos(a),a,i===0?'pipe':'sitsip')
  ).catch(()=>{});
 }
 const queue=[],looks=new Map();
 for(let i=0;i<n;i++){
  const s=data.cast[i];
  if(s.look)queue.push(i);
  else if(s.npc)patron(i%2?pick(drinkers,0):pick(smokers,1)).then(d=>seat(d,i,i%2?'sitsip':'pipe')).catch(()=>{});
 }
 if(data.own>=0)queue.sort((i,j)=>(j===data.own)-(i===data.own));
 async function dress(){
  for(const i of queue){
   if(signal.aborted)return;
   const look=data.cast[i].look,key=JSON.stringify(look);
   try {
    if(!looks.has(key)){
     const [raw,p]=await Promise.all([bake(look,data.query,i,signal),patron(look.body==='female'?'11':'07')]);
     if(signal.aborted)return;
     looks.set(key,seated(decodeFighter(raw),p));
    }
    seat(looks.get(key),i);
   }catch{} // one missing part must not hide any other hand
  }
 }
 dress();
 return (t,now,times,show)=>{
  actors.forEach(({F,offset,smoke},i)=>{
   F.t=offset+t*(.84+.027*i);
   F.update(0);
   if(i===n)dealPose(F,now/1000,times,show/1000);
   if(smoke)smoke(F,t);
  });
 };
}
