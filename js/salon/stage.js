import * as T from 'three';
import {V,sin,cos} from './art.js';
import {furniture,mix,ease} from './set.js';
import {room} from './room.js';
import {cast} from './cast.js';
import {makeUniforms} from '../../fight/js/scene.js';

// Rendering owns only this subtree. All game state, input and clocks belong to
// the parent sheet, so even losing the graphics context cannot stall a hand.
export function mount(host,initial,signal,onFailure){
 const {gfx,gm,own,angles}=initial;
 const wrap=document.createElement('div');
 wrap.setAttribute('data-keep','');wrap.style.cssText='position:absolute;inset:0';
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(46,1,.03,32);
 const renderer=new T.WebGLRenderer({antialias:!!gfx.aa,alpha:false});
 const canvas=renderer.domElement;
 renderer.setClearColor(0x130b1c);
 wrap.append(canvas);host.append(wrap);
 let frame=0,ro,last=0,width=0,height=0,elapsed=0,end=0,show=0,times=[],data=initial;
 const born=Date.now(),pos=V();
 const step=1000/Math.min(gfx.fps,30);
 const request=()=>{
  if(!frame&&!signal.aborted&&!document.hidden)frame=requestAnimationFrame(draw);
 };
 function visibility(){
  cancelAnimationFrame(frame);frame=0;last=0;request();
 }
 function cleanup(){
  cancelAnimationFrame(frame);ro?.disconnect();
  document.removeEventListener('visibilitychange',visibility);
  canvas.removeEventListener('webglcontextlost',onFailure);
  wrap.remove();
  const owned=new Set();
  scene.traverse(o=>{
   if(o.geometry)owned.add(o.geometry);
   if(o.skeleton)owned.add(o.skeleton);
   if(o.material)for(const m of [].concat(o.material)){
    owned.add(m);if(m.map)owned.add(m.map);
   }
  });
  for(const obj of owned)obj.dispose();
  renderer.dispose();renderer.forceContextLoss();
 }
 signal.addEventListener('abort',cleanup,{once:true});
 canvas.addEventListener('webglcontextlost',onFailure);
 document.addEventListener('visibilitychange',visibility);
 const U=makeUniforms();U.uDap.value=0;
 const warm=new T.DirectionalLight(0xffddae,2.12);warm.position.set(-4,5,2);
 const cool=new T.DirectionalLight(0x92cdff,2.5);cool.position.set(2,3,-6);
 const fill=new T.HemisphereLight(0xfff4e2,0x704053,1.3);
 const lamp=new T.PointLight(0xffb965,2.75,4,1.72);lamp.position.set(0,1.84,-.29);
 scene.add(warm,cool,fill,lamp);scene.fog=new T.Fog(0x251120,4,13);
 const bg=room(scene),table=furniture(scene,angles,data,request,signal);
 const actors=cast(scene,U,angles,data,signal,request);
 const tags=data.cast.slice(0,-1).map(s=>{
  const tag=document.createElement('span');tag.className='sal-tag';
  tag.textContent=s.name;wrap.append(tag);return tag;
 });
 let focus=0;
 function camera(now,dt){
  const narrow=cam.aspect<1,compact=height<420;
  const base=height<260?[0,3.42,3.97,0,1.96,0,56]:compact?[0,3.3,3.91,0,1.34,0,49]:
   narrow?[0,3.48,3.88,0,1.19,0,52]:[gm?0:-.53,3.9,3.21,0,gm?.97:.84,0,46];
  const target=(v,f)=>{for(let i=0;i<7;i++)base[i]=mix(base[i],v[i],f)};
  let reveal=0;
  if(data.gfx.salon===2&&data.animate){
   const a=angles[data.turn];
   const side=gm||data.turn<0||data.turn===own?0:sin(a);
   focus=mix(focus,side,1-Math.exp(-dt/330));
   target([focus*.95,2.91,3.33,-focus*.54,compact?1.31:1.06,-.17,48],Math.abs(focus)*.78);
   if(gfx.idle)target([-2.5,1.94,3.57,0,compact?1.27:.94,0,50],1-ease(now,born+260,born+2460));
   if(show){
    reveal=ease(now,show-480,show+350)-ease(now,end+260,end+1380);
    target([.32,2.07,1.64,0,compact?1.23:.95,-.9,40],reveal);
   }
  }
  const [x,y,z,u,w,r,f]=base;
  cam.position.set(x,y,z);cam.lookAt(u,w,r);
  cam.fov=Math.max(f,2*Math.atan((.435-.15*reveal)/cam.aspect)*180/Math.PI);
  cam.updateProjectionMatrix();cam.updateMatrixWorld(true);
  tags.forEach((tag,i)=>{
   const a=angles[i];
   pos.set(1.48*sin(a),cos(a)>.71?.79:1.66,1.48*cos(a)).project(cam);
   const x=(pos.x+1)*width*.5,y=(1-pos.y)*height*.5;
   tag.hidden=(!gm&&i===own)||reveal>.2||height<340||x<54||x>width-54||y<118||y>height-20;
   if(!tag.hidden){tag.style.left=Math.round(x)+'px';tag.style.top=Math.round(y)+'px'}
  });
 }
 function draw(stamp){
  frame=0;
  if(!host.isConnected||signal.aborted||document.hidden)return;
  const dt=last?stamp-last:step;
  if(dt<step-1){request();return}
  last=stamp;
  const now=Date.now();
  if(gfx.idle&&data.animate)elapsed+=Math.min(dt,100)/1000;
  if(!width||!height)return;
  try{
   camera(now,dt);
   bg(elapsed);table.draw(elapsed,now);actors(elapsed,now,times,show);
   renderer.render(scene,cam);
  }catch{onFailure();return}
  if(data.animate&&(gfx.idle||now<end+1400))request();
 }
 ro=new ResizeObserver(()=>{
  width=host.clientWidth;height=host.clientHeight;
  if(!width||!height)return;
  const scale=Math.min(devicePixelRatio,[0,1,1.25,1.5,1.75,2][gfx.sharp],Math.sqrt(2200000/(width*height)));
  renderer.setSize(Math.round(width*scale),Math.round(height*scale),false);
  cam.aspect=width/height;request();
 });
 ro.observe(host);
 return {update(state){
  data=state;table.update(data);
  tags.forEach((tag,i)=>tag.classList.toggle('current',i===data.turn));
  const cards=data.cast.flatMap(s=>s.cards);
  times=cards.filter(c=>c.at).map(c=>c.at/1000);
  show=data.cast.at(-1).cards[1]?.show||0;
  end=Math.max(show,...cards.map(c=>c.at||0),data.settled)+780;
  request();
 }};
}
