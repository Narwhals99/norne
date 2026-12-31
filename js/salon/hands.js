import {V} from './art.js';
import {clamp} from './set.js';

const bound=(v,min,max)=>Math.max(min,Math.min(max,v));

// Index every surface by the resolver's seat, including the last (dealer)
// seat. DOM order, display names and hand values are never identifiers.
export function seatHands(host,heads,initial,signal,request){
 const {gm,own,angles}=initial, layout=host.parentElement;
 const meta=layout.querySelector('.sal-meta');
 const frame={top:0,space:0,bottom:0};
 const point=V(), n=heads.length, dealer=n-1;
 const yaw=own<0?0:angles[own];
 const seats=heads.map((head,i)=>{
  const depth=Math.cos(angles[i]-yaw);
  return {head,i,local:i===own,depth,front:depth>.39};
 });
 // Reserve the centre of each row first. Outside hands can spread into
 // the margins without displacing the person directly in front of the GM.
 const order=seats.slice().sort((a,b)=>a.front!==b.front?Number(a.front)-Number(b.front):
   a.front?b.depth-a.depth:a.depth-b.depth);
 let width=0,height=0,dirty=true,previous,zoom=0;
 let fan=0,badge=0,gap=0,wide=0;
 const px=x=>Math.round(x)+'px';
 let inspecting=-1;
 function identify(row){
  const i=row?Number(row.dataset.chair):-1;
  if(i===inspecting)return;
  inspecting=i;
  seats.forEach(s=>s.el.classList.toggle('inspecting',s.i===i));
  request();
 }
 if(gm){
  const list=layout.querySelector('.sal-list');
  const at=el=>el?.nodeType===1&&list.contains(el)?el.closest('.sal-seat[data-chair]'):null;
  list.addEventListener('pointerover',e=>identify(at(e.target)),{signal});
  list.addEventListener('pointerout',e=>identify(at(e.relatedTarget)||at(document.activeElement)),{signal});
  list.addEventListener('focusin',e=>identify(at(e.target)),{signal});
  list.addEventListener('focusout',()=>identify(null),{signal});
  list.addEventListener('click',e=>at(e.target)?.focus({preventScroll:true}),{signal});
 }
 function sync(){
  seats.forEach(seat=>{
   const i=seat.i;
   seat.el=host.querySelector('.sal-spot[data-chair="'+i+'"]');
   seat.caption=seat.el.classList.contains('caption');
   seat.count=seat.el.querySelector('div').childElementCount;
   seat.el.classList.toggle('inspecting',i===inspecting);
  });
  dirty=true;
  // Morphing restores the 2D markup before each repaint. Reproject it
  // immediately, including in fixed view and with motion turned off.
  if(previous&&width&&height)project(previous,zoom);
 }
 function resize(w,h){
  width=w;height=h;
  const top=meta.offsetTop+meta.offsetHeight+6;
  const available=h-top;
  const tight=available<255||w<370||n>=6&&w<550;
  const tiny=available<165||w<285;
  fan=tiny||gm&&available<430?0:Math.round(bound(Math.min(available*.081,w/(n>=6?13:10)),tight?23:29,47));
  badge=tiny?19:tight?22:available<490||w<550?26:32;
  gap=badge<25?5:9;
  wide=Math.floor(Math.min((w-8)/(n>=6?4:3)-4,badge*4.8));
  frame.top=top;
  const pad=badge+fan*1.38+gap+10;
  frame.space=bound(pad-available*.145,0,available*.29);
  // An odd number of players puts a character directly in front of the
  // GM. Allow for their hand between the chair and the edge of the view.
  frame.bottom=own<0&&n%2===0?bound(pad-available*.085,0,available*.13):0;
  dirty=true;request();
 }
 // Tests candidate positions against all projected heads and the hands
 // already placed. Prefer a short, vertical pointer to the actual owner.
 function place(seat,placed){
  const {x,y,r,w,h,front}=seat;
  const cy=y+(front?1:-1)*(r+gap+h/2);
  // With the dealer opposite, keep room for a hand on either side
  // throughout a pan. The pointer can follow the dealer inside that lane.
  const sides=seat.i===dealer&&n>=4&&yaw===0?wide+4:0;
  const inset=Math.min(width/2,w/2+4+sides);
  let best=Infinity;
  function tryAt(cx,y0){
   const l=bound(cx,inset,width-inset),m=bound(y0,frame.top+h/2,height-4-h/2);
   let cost=(x-l)**2+(m-cy)**2;
   // Don't let a marker cross the table to escape a crowded corner.
   if(Math.abs(x-width/2)>w*.5 && Math.abs(l-width/2)<Math.abs(x-width/2)-w*.22)cost+=10000;
   if(front?m<y:m>y)cost+=40000;
   for(const p of placed){
    const dx=(p.w+w)/2+4-Math.abs(p.l-l),dy=(p.h+h)/2+3-Math.abs(p.m-m);
    if(dx>0&&dy>0)cost+=50000+dx*dy*30;
   }
   for(const p of seats){
    const dx=w/2+p.r-Math.abs(p.x-l),dy=h/2+p.r-Math.abs(p.y-m);
    if(dx>0&&dy>0)cost+=16000+dx*dy*20;
   }
   if(cost<best){best=cost;Object.assign(seat,{l,m,down:front})}
  }
  const dir=x<width/2?-1:1;
  tryAt(x,cy);
  if(best>0){
   for(const p of placed){
    tryAt(p.l+dir*((p.w+w)/2+5),cy);
    tryAt(x,p.m+(p.h+h)/2+4);
   }
   for(const offset of [.15,.35,.65,1]){
    tryAt(x+dir*offset*w,cy);
    tryAt(x,cy+(front?1:-1)*offset*h);
    tryAt(x+dir*(r+gap+w/2),cy-(front?1:-1)*offset*h);
   }
  }
  placed.push(seat);
 }
 function draw(s){
  const {el,x,y,r,l,m,w,h,down}=s;
  const a=el.style;
  // Root at the edge of the badge nearest the model. The tip ends just
  // outside the silhouette so it cannot cover a face or point at a neighbour.
  const ax=bound(x-l,-w/2+10,w/2-10),ay=(down?-1:1)*h/2;
  const dx=x-l-ax,dy=y-m-ay;
  a.setProperty('--px',px(l));a.setProperty('--py',px(m));
  a.setProperty('--pin-width',px(w));a.setProperty('--pin-height',px(h));
  a.setProperty('--badge',px(badge));a.setProperty('--fan',px(fan));
  const step=(w-fan-4)/Math.max(1,s.count-1);
  a.setProperty('--overlap',px(Math.min(0,step-fan-3)));
  a.setProperty('--anchor-x',px(ax));a.setProperty('--anchor-y',px(ay));
  a.setProperty('--line',px(Math.max(0,Math.hypot(dx,dy)-r)));
  a.setProperty('--angle',Math.atan2(dy,dx)+'rad');
  el.classList.toggle('below',down);
  el.classList.toggle('small',badge<=26);
  el.classList.toggle('narrow',w<100);
  el.classList.toggle('compact',!fan);
 }
 function project(cam,reveal){
  previous=cam;zoom=reveal;
  let changed=dirty;
  for(const s of seats){
   point.copy(s.head).project(cam);
   const x=Math.round((1+point.x)*width/2),y=Math.round((1-point.y)*height/2);
   const scale=height*.5*cam.projectionMatrix.elements[5]/Math.max(.1,cam.position.distanceTo(s.head));
   const r=bound(Math.round(scale*.195),8,68);
   const fade=s.i===dealer?1:1-clamp((reveal-.08)/.41);
   if(s.x!==x||s.y!==y||s.r!==r||s.fade!==fade)changed=true;
   Object.assign(s,{x,y,r,fade});
  }
  if(!changed)return;
  dirty=false;
  const placed=[];
  // Back to front in stable seat order. The player's own cards
  // already sit directly below their chair, next to their actions.
  for(const s of order){
   s.el.style.setProperty('--visible',s.fade);
   if(s.local||!s.fade)continue;
   s.w=s.i===dealer?Math.max(wide,95):wide;
   s.h=badge+(s.caption?12:0)+Math.ceil(fan*1.37);
   place(s,placed);draw(s);
  }
 }
 return {frame,resize,sync,project,get inspecting(){return inspecting}};
}
