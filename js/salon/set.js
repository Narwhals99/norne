import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {V,pi,tau,sin,cos,rand,cardArt,texture,light,wood,felt,puff} from './art.js';
export const clamp=x=>Math.max(0,Math.min(1,x)),mix=(a,b,f)=>a+(b-a)*f,sm=x=>clamp(x)**2*(3-2*clamp(x)),ease=(t,a,b)=>sm((t-a)/(b-a));
const mat=(color,shiny=0)=>new T.MeshStandardMaterial({color,metalness:shiny,roughness:.78-.6*shiny});
const basic=(color,map=null)=>new T.MeshBasicMaterial({color,map});
const brass=mat('#e59e48',.34),polish=mat('#f6d18c',.4),mahogany=new T.MeshStandardMaterial({map:wood,roughness:.5}), trim=mat('#3c201e'),fabric=mat('#671f30'),ebony=mat('#281725'),linen=mat('#fff0bb');
const mesh=(par,g,m,x=0,y=0,z=0)=>{let o=new T.Mesh(g,m);par.add(o);o.position.set(x,y,z);return o};
const group=(par,x,y,z)=>{const o=new T.Group();par.add(o);o.position.set(x,y,z);return o};
const cyl=(par,m,x,y,z,r,h,n=32,b=r)=>mesh(par,new T.CylinderGeometry(r,b,h,n),m,x,y,z);
const box=(par,m,x,y,z,w,h,d)=>mesh(par,new T.BoxGeometry(w,h,d),m,x,y,z);
const ball=(par,m,x,y,z,r)=>mesh(par,new T.SphereGeometry(r,12,8),m,x,y,z);
const rim=(par,m,x,y,z,r,w,n=96)=>{const o=mesh(par,new T.TorusGeometry(r,w,12,n),m,x,y,z);o.rotation.x=pi/2;return o};
function glow(par,x,y,z,w,sz=w,map=light,col=0xffffff){
 const o=new T.Sprite(new T.SpriteMaterial({map,transparent:true,color:col,blending:T.AdditiveBlending,depthWrite:false}));o.position.set(x,y,z);o.scale.set(w,sz,1);par.add(o);return o
}
function drop(par,x,y,z,w,h,opacity=.65){
 const o=mesh(par,new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:0x0a060f,map:puff,transparent:true,opacity,depthWrite:false}),x,y,z); o.rotation.x=-pi/2;return o
}
export function pipe(scene,smoke){
 const p=group(scene,0,0,0);p.matrixAutoUpdate=false;
 const z=.23,x=.103,y=.012;
 const a=V(.006,.029,.1),b=V(x,y,z),stem=cyl(p,trim,0,0,0,.0095,a.distanceTo(b),16,.006);
 stem.position.lerpVectors(a,b,.5);stem.quaternion.setFromUnitVectors(V(0,1,0),b.clone().sub(a).normalize());
 cyl(p,mahogany,x,y+.015,z,.031,.067,16,.021);cyl(p,brass,x,y+.041,z,.032,.012,16);cyl(p,ebony,x,y+.048,z,.028,.003);cyl(p,basic('#ff7940'),x,y+.05,z,.022,.002);
 const fire=glow(p,x,y+.058,z,.135);
 const clouds=Array.from({length:smoke?12:0},()=>glow(p,0,0,0,.03,.045,puff,0xd7ddd4));
 return (F,t)=>{
 p.matrix.copy(F.bones[F.D.bones.findIndex(b=>b.n==='Head')].matrixWorld);p.matrixWorldNeedsUpdate=true;
 fire.material.opacity=.48+.32*sin(t*3);
 clouds.forEach((q,i)=>{const f=(i/12+t*.39)%1;
 q.position.set(x+.084*sin(f*5.4+t*1.95)*f+.03*f,y+.061+.37*f,z+f*.067*cos(f*10-t*1.4));
 q.scale.setScalar(.019+.126*f);q.material.opacity=.38*(1-f)*(.75+.25*cos(t*3.1))})
 }
}
export function chair(par,a,dist,seaty=.49){
 const p=group(par,dist*sin(a),seaty,dist*cos(a));p.rotation.y=a;
 drop(p,0,-seaty+.009,0,1.22,1.22,.97);
 cyl(p,mahogany,0,-.06,0,.334,.092);cyl(p,fabric,0,-.011,0,.332,.066);rim(p,brass,0,-.029,0,.335,.009);
 box(p,mahogany,0,.299,.321,.538,.552,.056);box(p,fabric,0,.318,.284,.469,.435,.066);
 for(let s of [-1,1]){
 for(let t of [-1,1]){cyl(p,mahogany,s*.207,-seaty*.5,t*.198,.048,seaty,12,.034);cyl(p,brass,s*.207,.048-seaty,t*.198,.043,.035,12)}
 cyl(p,mahogany,s*.26,.264,.31,.034,.66,16);ball(p,brass,s*.26,.614,.31,.043);
 for(let j=0;j<6;j++)ball(p,brass,s*.213,.124+j*.074,.248,.008);
 }
 box(p,brass,0,.57,.31,.501,.028,.075);
}
// Merge static details (chair studs, rails, trim) by material before upload.
function batch(root){
 root.updateMatrixWorld(true);
 const groups=new Map(),inv=root.matrixWorld.clone().invert();
 root.traverse(obj=>{
  if(!obj.isMesh||obj.material.transparent||obj.userData.moving)return;
  const m=obj.material;
  if(!groups.has(m))groups.set(m,[]);
  groups.get(m).push(obj);
 });
 for(const [m,group] of groups){
  if(group.length<2)continue;
  const geometries=group.map(o=>o.geometry.applyMatrix4(inv.clone().multiply(o.matrixWorld)));
  mesh(root,mergeGeometries(geometries),m);
  for(const o of group){o.removeFromParent();o.geometry.dispose();}
 }
}

function shoe(illustrated,request,signal){
 const mats=new Map(),loaded=new Map();
 let court=null;
 const refresh=()=>{
  for(const [id,m] of mats){
   const img=loaded.get(m.userData.url);
   const cv=cardArt(id,court);
   if(img){
    const ctx=cv.getContext('2d'),k=Math.min(cv.width/img.width,cv.height/img.height);
    ctx.fillStyle='#241b17';ctx.fillRect(0,0,cv.width,cv.height);
    ctx.drawImage(img,(cv.width-img.width*k)/2,(cv.height-img.height*k)/2,img.width*k,img.height*k);
   }
   m.map.image=cv;m.map.needsUpdate=true;
  }
  request();
 };
 function read(src,onload){
  const img=new Image();img.crossOrigin='anonymous';
  img.onload=()=>{if(!signal.aborted){onload(img);refresh()}};
  img.src=src;
 }
 if(illustrated)read('art/ui/tavern/court.webp',img=>{court=img});
 return (id,sources)=>{
  if(!mats.has(id)){
   const m=basic('#ffffff',texture(cardArt(id,court)));m.alphaTest=.35;
   mats.set(id,m);
  }
  const m=mats.get(id),url=sources[id]||'';
  if(url!==m.userData.url){
   m.userData.url=url;
   if(url&&!loaded.has(url)){loaded.set(url,null);read(url,img=>loaded.set(url,img));}
  }
  return m
 };
}
function stack(p,x,z,n){
 const root=group(p,x,.805,z);drop(root,.01,0,.013,.179,.167,.95);
 for(let i=0;i<n;i++){
 const h=.015*i+.008,dx=(rand()-.5)*.012,dz=(rand()-.5)*.012;
 cyl(root,i%2?polish:brass,dx,h,dz,.045,.014,24);
 if(i===n-1){rim(root,brass,dx,h+.008,dz,.035,.002,24);cyl(root,brass,dx,h+.008,dz,.022,.003,4)}
 }
 batch(root);return root
}
export function furniture(scene,angles,data,request,signal){
 const material=shoe(data.gfx.tavern,request,signal);
 const feltMat=basic('#ffffff',felt(angles));
 const n=angles.length-1;
 const table=group(scene,0,0,0);
 drop(scene,0,.012,0,4.8,4.8,1);
 cyl(table,mahogany,0,.39,0,.36,.775,24,.53);
 cyl(table,brass,0,.12,0,.52,.03,24);cyl(table,mahogany,0,.68,0,1.225,.188,128,1.12);
 cyl(table,brass,0,.731,0,1.218,.018,128);cyl(table,trim,0,.773,0,1.224,.045,128);
 const fel=mesh(table,new T.CircleGeometry(1.116,128),feltMat,0,.8,0);fel.rotation.x=-pi/2;
 rim(table,polish,0,.797,0,1.104,.014);rim(table,mahogany,0,.788,0,1.182,.072);
 rim(table,brass,0,.824,0,1.124,.009);rim(table,brass,0,.811,0,1.25,.008);
 for(let i=0;i<64;i++){
 let a=i*tau/64;ball(table,brass,1.218*sin(a),.846,1.218*cos(a),.01);
 if(i%4===2){const h=box(table,polish,1.18*sin(a),.86,1.18*cos(a),.038,.003,.038);h.rotation.y=a+pi/4}
 }
 const lamps=[];
 for(let s of [-1,1]){
 const a=n>3?pi-3*pi/(n+1):2.243,x=s*.99*sin(a),z=.99*cos(a);
 drop(table,x,.802,z,.39,.39,.99);
 cyl(table,brass,x,.817,z,.085,.025,28,.109);cyl(table,polish,x,.84,z,.062,.025,28,.088);
 cyl(table,ebony,x,.88,z,.031,.065);cyl(table,brass,x,.926,z,.087,.05,28,.026);rim(table,polish,x,.956,z,.086,.006,28);
 cyl(table,linen,x,1.014,z,.051,.12,24);
 cyl(table,trim,x,1.083,z,.004,.038,8);
 const f=ball(table,basic('#fffac8'),x,1.124,z,.021);f.scale.y=2.2;const halo=glow(table,x,1.127,z,.79);
 f.userData.moving=true;lamps.push([f,halo]);
 }
 for(let i=0;i<angles.length;i++){
  const a=angles[i],y=i===n?.544:.515;
  chair(table,a,i===n?1.435:1.49,y);
  drop(table,.974*sin(a),.801,.974*cos(a),.78,.58,.64);
  drop(scene,1.59*sin(a),.008,1.59*cos(a),1.63,1.53,.92);
 }
 batch(table);
 for(let i=0;i<3;i++)stack(table,.289+.093*i,-.762-i*.027,4+i%3*2);
 const piles=angles.slice(0,n).map(()=>[stack(table,0,0,4),stack(table,0,0,4),stack(table,0,0,4)]);
 const deck=group(scene,-.345,.803,-.889);deck.rotation.y=-.19;
 drop(deck,0,0,.022,.34,.428,.95);
 const pack=box(deck,linen,0,.036,0,.161,.07,.232);
 const plane=new T.PlaneGeometry(.16,.234);
 const back=mesh(deck,plane,material('back',data.sources),0,.072,0);back.rotation.x=-pi/2;
 const lightTurn=glow(scene,0,.819,0,1.04,.29,puff,0xffaa34);
 const pool=[];
 let used=0;
 function update(state){
  data=state;used=0;
  const h=.07*data.left/28;
  deck.visible=data.left>0;pack.scale.y=h/.07;pack.position.y=h/2;back.position.y=h+.002;
  const reverse=material('back',data.sources);
  data.cast.forEach((s,i)=>s.cards.forEach(({id,at,show},j)=>{
   const front=material(id,data.sources);
   if(!pool[used]){
    const o=group(scene,0,0,0),sh=drop(scene,0,.802,0,.251,.329,.85);
    const f=mesh(o,plane,front,0,.0008,0),b=mesh(o,plane,reverse,0,-.0008,0);
    f.rotation.x=-pi/2;b.rotation.x=pi/2;
    pool.push({o,sh,f,b});
   }
   const obj=pool[used++];obj.f.material=front;obj.b.material=reverse;
   Object.assign(obj,{i,j,at,show,id});
  }));
  for(let k=used;k<pool.length;k++)pool[k].o.visible=pool[k].sh.visible=false;
 }
 // Times come from the same per-hand cue map as the DOM flips. Render from
 // absolute timestamps rather than accumulating deltas when the tab is hidden.
 function draw(t,now,inspecting){
  const selected=inspecting>=0?inspecting:data.turn;
  const a=angles[selected]||0;
  lightTurn.visible=selected>=0;
  lightTurn.position.set(.674*sin(a),.825,.674*cos(a));
  lightTurn.material.opacity=inspecting>=0?.72:.28*(.83+.17*sin(t*4));
  lamps.forEach(([f,h],i)=>{
   const a=sin(t*12+i*3)+cos(t*16.7-i*2);
   f.scale.y=2.1+.15*a;f.rotation.z=.11*a;h.material.opacity=.59+.05*a;
  });
  piles.forEach(([stake,extra,win],i)=>{
   const s=data.cast[i],a=angles[i],x=sin(a),z=cos(a);
   const shift=n>3?.284:.35;
   const paid=data.paid?(data.settled?ease(now,data.settled,data.settled+780):1):0;
   const lost=s.net<0?paid:0;
   const dest=(o,dx,r,f,tx,tz)=>{
    o.position.set(mix(r*x+dx*z,tx,f),.805,mix(r*z-dx*x,tz,f));
   };
   stake.visible=!s.guest && lost<1;
   extra.visible=stake.visible && s.double;
   win.visible=s.net>0 && paid>0;
   dest(stake,shift,.778,lost,.345,-.69);
   dest(extra,shift,.876,lost,.4,-.72);
   dest(win,shift,.677,1-paid,.28,-.7);
  });
  for(let k=0;k<used;k++){
   const {o,sh,i,j,at,show,id}=pool[k];
   o.visible=sh.visible=now>=at;if(!o.visible)continue;
   const a=angles[i],q=clamp((now-at)/620),f=sm(q);
   const reveal=show?clamp((now-show)/620):0;
   const count=data.cast[i].cards.reduce((v,c,l)=>v+(l<2?1:ease(now,c.at,c.at+550)),0);
   const dx=(j-(count-1)*.5)*Math.min(.172,.345/(count-1))*(i===n?-1:1);
   const z=.674+.016*Math.abs(dx/.17);
   const tx=dx*cos(a)+z*sin(a),tz=z*cos(a)-dx*sin(a);
   o.position.set(mix(-.345,tx,f),.806+.003*j+(1-f)*.069+.105*sin(q*pi)+.121*sin(reveal*pi),mix(-.889,tz,f));
   const face=id==='back'?0:show?sm(reveal):sm((q-.08)/.82);
   o.rotation.set(-.13*sin(q*pi),mix(-.19,(i===n?0:a)-.29*dx,f),pi*(1-face),'YXZ');
   sh.position.set(o.position.x+.012,.8021,o.position.z+.012);sh.rotation.z=o.rotation.y;sh.material.opacity=.85-.63*sin(q*pi)
  }
 }
 return {update,draw};
}
