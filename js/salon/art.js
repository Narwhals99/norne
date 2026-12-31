import * as T from 'three';
export const V=(...v)=>new T.Vector3(...v), pi=Math.PI, tau=2*pi, sin=Math.sin, cos=Math.cos;
export function canvas(w,h,paint){
 const el=document.createElement('canvas'); el.width=w;el.height=h; if(paint)paint(el.getContext('2d'),w,h);return el;
}
export function texture(c){const tx=new T.CanvasTexture(c);tx.colorSpace=T.SRGBColorSpace; tx.anisotropy=8; return tx}
export const grad=(c,y,h,...cs)=>{const g=c.createLinearGradient(0,y,0,y+h);cs.forEach((s,i)=>g.addColorStop(i/(cs.length-1),s));return g}
export function box(c,x,y,w,h,r,f,s,lw=1){
 c.beginPath(); c.roundRect(x,y,w,h,r); if(f){c.fillStyle=f;c.fill()}if(s){c.strokeStyle=s;c.lineWidth=lw;c.stroke()}
}
export function line(c,pts,col,lw=1,fill){
 c.beginPath();for(let i=0;i<pts.length;i+=2)c.lineTo(pts[i],pts[i+1]);
 if(fill){c.fillStyle=fill;c.fill()}if(col){c.lineWidth=lw;c.strokeStyle=col;c.stroke()}
}
export function star(c,x,y,r,f='#f9cb78',k=.25){
 c.save();c.translate(x,y);c.beginPath(); for(let i=0;i<8;i++){let d=i%2?r*k:r;c.lineTo(d*sin(i*pi/4),d*cos(i*pi/4))}c.fillStyle=f;c.fill();c.restore()
}
export function word(c,s,x,y,size,col,face='Georgia',weight=600,a='center',max=1000,space=0){
 c.fillStyle=col;c.textAlign=a;c.textBaseline='middle';c.font=weight+' '+size+'px "'+face+'"';c.letterSpacing=space+'px';c.fillText(s,x,y,max);c.letterSpacing='0px'
}
export function rad(c,x,y,r,...cs){
 const g=c.createRadialGradient(x,y,0,x,y,r);cs.forEach((s,i)=>g.addColorStop(i/(cs.length-1),s));return g
}
let seed=32145;
export const rand=()=>((seed=1664525*seed+1013904223>>>0)/4294967296);
function grain(c,n){
 const {width:w,height:h}=c.canvas, im=c.getImageData(0,0,w,h);
 for(let i=0;i<im.data.length;i+=4){const v=(rand()-.5)*n;for(let j=0;j<3;j++)im.data[i+j]+=v}
 c.putImageData(im,0,0)
}
export const ranks=['','Miner','Soldier','Captain','Commander','Prince','Queen','King'], suits={G:'Gold',S:'Silver',M:'Meteorite',O:'Obsidian'};
const ink={G:'#946118',S:'#3e6578',M:'#864764',O:'#282438'};
// Each shoe owns its materials, including the GM's art. Only public faces are requested.
export function cardArt(id,court){
 const back=id==='back',r=back?8:Number(id[1]),k=id[0],a=back?'#f7c46c':ink[k];
 return canvas(260,380,c=>{
 const border=grad(c,0,380,'#fff2ce','#ca8a44','#e0bb72','#935420');
 box(c,1,1,258,378,18,back?'#65212b':grad(c,6,369,'#fff9e6','#f6e4be','#f7e3b4'),border,4);
 box(c,11,11,238,358,11,null,a,3);box(c,17,17,226,346,8,null,a,1.5);
 if(back){
 c.save();c.beginPath();c.rect(20,20,220,340);c.clip();
 for(let i=-360;i<275;i+=34){line(c,[i,20,i+340,360],'#c47d4c',1.7);line(c,[i,360,i+340,20],'#c47d4c',1.7)}
 c.restore();c.fillStyle='#f6db9f';c.beginPath();c.arc(130,190,109,0,tau);c.fill()
 }else{
 word(c,r===1?'1/8':r,130,61,r===1?59:76,'#301c18');for(const x of [45,215]){star(c,x,58,16,a);star(c,x,77,5,a)}
 word(c,ranks[r],130,292,38,'#301c18','Georgia',700,'center',211);
 word(c,suits[k].toUpperCase(),130,336,26,a,'Segoe UI',700,'center',213,2.5)
 }
 if (!court) {if(!back) word(c,r===1?'1/8':r,130,181,112,a); else star(c,130,190,105,'#8e2827');}
 else {c.save(); c.globalCompositeOperation='multiply'; c.filter='brightness(1.2)'; c.drawImage(court,((r-1)%4)*144,Math.floor((r-1)/4)*144,144,144,back?24:37,back?84:80,back?212:186,back?212:186);c.restore();}
 grain(c,12);
 })
}
export const felt=angles=>texture(canvas(1024,1024,c=>{
 c.scale(.5,.5);
 c.translate(1024,1024);c.fillStyle=rad(c,0,-90,1140,'#247965','#135047','#103635','#061a20');c.fillRect(-1024,-1024,2048,2048);
 function ring(r,col,w){c.beginPath(); c.arc(0,0,r,0,tau);c.strokeStyle=col;c.lineWidth=w;c.stroke()}
 const g='#d8ae61',f='#b79354',d='#af9147a6';
 ring(995,g,7);ring(984,d,3);ring(904,f,4);ring(894,f,2);
 for(let i=0;i<96;i++){
 c.rotate(tau/96);line(c,[-31,946,0,916,31,946,0,974,-31,946],f,2);star(c,0,946,i%4?10:21,g,.4);
 }
 for (const angle of angles) {
 c.save();c.rotate(-angle);c.translate(0,630);
 for(let j=0;j<2;j++)box(c,-238+j*9,-157+j*9,476-j*18,314-j*18,36-j*6,null,j?d:f,j?2:4);
 for(let s of [-1,1]){star(c,s*236,0,23,g);star(c,s*257,0,7,g);star(c,s*273,0,4,g)}
 c.restore();
 }
 ring(347,f,4);ring(337,d,2);ring(226,f,4);ring(212,f,2);
 for(let i=0;i<80;i++){c.rotate(tau/80);star(c,0,246,i%5?4:12,d)}
 for(let i=0;i<8;i++){
 c.rotate(pi/4);line(c,[-24,61,0,199,24,61],g,3,d);line(c,[0,77,0,192],g,3);star(c,0,320,10,f)
 }
 for(let s of [-1,1]){
 c.save();c.rotate(s*pi/2);for(let i=-4;i<=4;i++)star(c,i*22,282,7-Math.abs(i),g);c.restore()
 }
 ring(82,g,4);ring(74,d,2);star(c,0,0,62,g,.31);
 function letters(str,flip){c.save();if(flip)c.rotate(pi);const step=.138; for (let i=0;i<str.length;i++){c.save();c.rotate((i-(str.length-1)/2)*step);word(c,str[i],0,-290,46,g,'Georgia',500);c.restore()}c.restore()}
 letters('FIRZHBAL',false);letters('FIRZHBAL',true);
 grain(c,30)
}));
export const puff=texture(canvas(128,128,c=>{c.fillStyle=rad(c,64,64,64,'#fff','#ffffff80','#fff0');c.fillRect(0,0,128,128)}));
export const light=texture(canvas(256,256,c=>{c.fillStyle=rad(c,128,128,128,'#fffcde','#ffad4c6a','#fb61051c','#ea450000');c.fillRect(0,0,256,256)}));
export const wood=texture(canvas(1024,128,c=>{
 c.fillStyle=grad(c,0,128,'#401a15','#863e20','#512114','#6a3119','#35170f');c.fillRect(0,0,1024,128);
 for(let i=0;i<360;i++){let y=rand()*128;c.beginPath();c.moveTo(0,y);c.bezierCurveTo(342,y+rand()*12-6,780,y+rand()*15-7,1024,y);c.strokeStyle=rand()<.42?'#ef995d26':'#15030040'; c.lineWidth=rand()*3;c.stroke()}
 grain(c,12)
}));
