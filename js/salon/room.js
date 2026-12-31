import * as T from 'three';

// The private gallery, Gambler’s Firzhbal.
export function room(scene) {
  const pi=Math.PI, tau=2*pi, cos=Math.cos, sin=Math.sin;
  let seed=14847;
  const rand=()=>((seed=1664525*seed+1013904223>>>0)/4294967296);
  const group=new T.Group(); group.name='Private gallery'; scene.add(group);
  function paint(w,h,fn) {
    const c=document.createElement('canvas'); c.width=w; c.height=h;
    fn(c.getContext('2d'));
    const tex=new T.CanvasTexture(c); tex.colorSpace=T.SRGBColorSpace;
    return tex;
  }
  function path(ctx,pts,stroke,lw=2,fill,close=false) {
    ctx.beginPath(); for(const [x,y] of pts)ctx.lineTo(x,y); if(close)ctx.closePath();
    if(fill){ctx.fillStyle=fill;ctx.fill()}
    if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=lw;ctx.stroke()}
  }
  function wash(ctx,x,y,r,inner,outer) {
    const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,inner);g.addColorStop(1,outer);
    ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r);
  }
  const parquet=paint(1024,1024,c=>{
    c.scale(.5,.5);
    c.fillStyle='#28151b'; c.fillRect(0,0,2048,2048); c.translate(1024,1024);
    const ring=(rad,col,w)=>{c.beginPath();c.arc(0,0,rad,0,tau);c.strokeStyle=col;c.lineWidth=w;c.stroke()};
    for(let i=-16;i<=16;i++)for(let j=-16;j<=16;j++){
      c.save(); c.translate(i*72,j*72);
      path(c,[[36,0],[0,36],[-36,0],[0,-36]],'#30191b',3,'hsl('+Math.floor(11+rand()*12)+' 40% '+(15+rand()*5)+'%)',true);
      path(c,[[14,0],[0,14],[-14,0],[0,-14]],'#743922',1,'#381a1e',true);
      path(c,[[4,0],[0,5],[-4,0],[0,-5]],null,0,'#a06130',true);
      c.restore();
    }
    c.fillStyle='#351322';c.beginPath();c.arc(0,0,454,0,tau);c.fill();
    for(const r of [455,451,444,412,405,398,340,331,300])ring(r,'#99502b',r===405?4:2);
    for(let j=0;j<96;j++) {
      c.rotate(tau/96);
      path(c,[[-14,429],[0,414],[14,429],[0,442]],'#b07237',2,j%2?'#7c3025':'#2b252f',true);
      path(c,[[-26,382],[0,344],[26,382],[0,394]],'#8e4725',2,j%2?'#4b1720':'#622424',true);
    }
    for(const x of [-1,1]){
      for(const [a,b] of [[502,-611],[722,64]]){
        wash(c,x*a,b,338,'#000000f4','#00000000');
        for(let j=0;j<5;j++){
          const alpha=j*tau/5+.4;
          wash(c,x*a+190*sin(alpha),b+190*cos(alpha),140,'#000000c0','#00000000');
        }
      }
      wash(c,x*330,-811,193,'#ffa4356a','#ffa43500');
      wash(c,x*760,-130,192,'#ffa4354f','#ffa43500');
    }
    for(const x of [-2,-1,0,1]) {
      c.save();c.translate(x*426,-942);c.scale(.4,1);
      wash(c,0,0,410,'#44bac348','#20496e00');c.restore();
    }
    wash(c,0,0,390,'#0c0609','#0c060900');
    for(let i=0;i<160000;i++){c.fillStyle=i%2?'#ffca9725':'#00000032';c.fillRect(rand()*2048-1024,rand()*2048-1024,2,1)}
  });
  parquet.anisotropy=4;
  const ground=new T.Mesh(new T.PlaneGeometry(10.2,10.2),new T.MeshBasicMaterial({map:parquet}));
  ground.rotation.x=-pi/2; ground.position.y=-.005; group.add(ground);
  const windowMap=paint(512,1024,c=>{
    c.fillStyle='#18101b';c.fillRect(0,0,512,1024);
    c.beginPath(); c.moveTo(24,990);c.lineTo(24,268);c.arc(256,268,232,pi,tau);c.lineTo(488,990);c.closePath();
    c.fillStyle='#183a4c';c.fill(); c.save();c.clip();
    wash(c,256,636,492,'#82e7dd','#124266');
    for(let j=0;j<21;j++)for(let i=0;i<7;i++){
      const u=42+i*76+(j%2?38:0),v=48*j;
      path(c,[[u-38,v],[u,v-48],[u+38,v],[u,v+48]],'#14303c',4,['#13878c88','#38bdd388','#37669988','#bdfcdf55'][Math.floor(rand()*4)],true);
    }
    for(let j=0;j<32;j++){
      const p=tau*j/32;
      path(c,[[256,274],[256+255*cos(p),274+255*sin(p)]],'#0e2529',9);
    }
    for(const r of [203,170,135,61]){
      c.beginPath();c.arc(256,274,r,0,tau);
      c.strokeStyle='#110f19';c.lineWidth=16;c.stroke();c.strokeStyle='#ac8347';c.lineWidth=4;c.stroke()
    }
    for(let j=0;j<8;j++){
      c.save();c.translate(256,274);c.rotate(tau*j/8);
      path(c,[[0,29],[-30,69],[0,155],[30,69]],'#23202e',8,j%2?'#8bbabb':'#f7d780',true);
      c.restore();
    }
    for(const x of [83,197,315,429]){
      path(c,[[x,997],[x,500],[x+(x>256?-57:57),438]],'#221720',16);
      path(c,[[x+4,997],[x+4,500]],'#916537',3);
    }
    for(const y of [524,880,946])path(c,[[0,y],[512,y]],'#241723',12);
    path(c,[[256,514],[353,703],[256,882],[159,703]],'#101828',22,'#15718a',true);
    path(c,[[256,516],[350,703],[256,880],[162,703]],'#d39955',6,null,true);
    path(c,[[256,575],[271,671],[315,700],[271,726],[256,818],[241,726],[197,700],[241,671]],'#291926',6,'#b7fbd9',true);
    const grad=c.createLinearGradient(0,770,0,1000); grad.addColorStop(0,'#00000000'); grad.addColorStop(1,'#160e1aab');c.fillStyle=grad;c.fillRect(0,770,512,254); c.restore();
  });
  const glass=new T.MeshBasicMaterial({map:windowMap});
  const pane=new T.PlaneGeometry(1.84,3.68);
  const soft=paint(128,128,c=>{
    const g=c.createRadialGradient(64,64,0,64,64,64);
    for(const [v,a] of [[0,1],[.12,.6],[.3,.26],[.6,.08],[1,0]])g.addColorStop(v,'rgba(255,255,255,'+a+')');
    c.fillStyle=g;c.fillRect(0,0,128,128);
  });
  const lamps=[];
  function glow(x,y,z,size,col,opacity) {
    const s=new T.Sprite(new T.SpriteMaterial({map:soft,color:col,transparent:true,depthWrite:false,blending:T.AdditiveBlending,fog:false,opacity}));
    s.position.set(x,y,z);s.scale.set(size,size,1);group.add(s);
    lamps.push([s,opacity,rand()*8]);
  }
  // Pre-light the set and combine all timber, brass, glassware and upholstery in one geometry.
  const position=[],color=[],indices=[],boxGeo=new T.BoxGeometry();
  const frustum=new Map(),v=new T.Vector3(),n=new T.Vector3(),tint=new T.Color();
  function piece(geo,x,y,z,w,h,d,col,yaw=0,roll=0,fixed=false){
    const start=position.length/3,q=new T.Quaternion().setFromEuler(new T.Euler(0,yaw,roll,'YXZ'));
    const side=new T.Vector3(w,h,d),p=geo.attributes.position,norm=geo.attributes.normal;
    tint.set(col);
    for(let i=0;i<p.count;i++){
      v.fromBufferAttribute(p,i).multiply(side).applyQuaternion(q);
      n.fromBufferAttribute(norm,i).divide(side).normalize().applyQuaternion(q);
      position.push(v.x+x,v.y+y,v.z+z);
      const wy=v.y+y,wx=v.x+x,wz=v.z+z;
      const a=fixed?1:Math.max(.1,.48+n.y*.35-n.x*.21+n.z*.1)*(.36+.64*Math.min(1,Math.max(0,wy)));
      const d1=(Math.abs(wx)-2.52)**2+(wz+3.04)**2+(wy-1.14)**2;
      const d2=(Math.abs(wx)-1.06)**2+(wz+4.05)**2+(wy-1.82)**2;
      const hot=fixed?0:Math.max(0,1.28-Math.min(d1,d2))**2;
      const rim=fixed?0:Math.max(0,(wy-.6)*.25)*Math.max(0,n.y)*Math.max(0,-wz-1.4);
      color.push(tint.r*a*(1+hot*1.8)+rim*.02,tint.g*a*(1+hot*.82)+rim*.085,tint.b*a*(1+hot*.27)+rim*.12);
    }
    for(const idx of geo.index.array)indices.push(start+idx);
  }
  const box=(...args)=>piece(boxGeo,...args);
  function tube(x,y,z,top,bot,h,col,N=12,fixed=false) {
    const key=[N,(top/bot).toFixed(3)].join(',');
    if(!frustum.has(key))frustum.set(key,new T.CylinderGeometry(top/bot,1,1,N));
    piece(frustum.get(key),x,y,z,bot,h,bot,col,0,0,fixed);
  }
  const oak='#582929',dark='#2a111a',bronze='#96502a',edge='#ce8940',light='#ffdd90';
  function lantern(x,y,z,sc){
    const stem=(a,b,c,h,col,lit)=>tube(x,y+a*sc,z,b*sc,c*sc,h*sc,col,8,lit);
    stem(0,.105,.079,.25,light,true);
    stem(-.14,.107,.057,.058,bronze);stem(-.198,.057,.021,.063,edge);
    stem(.15,.061,.133,.08,edge);stem(.212,.018,.061,.059,bronze);
    for(let j=0;j<8;j++){
      const a=tau*j/8;
      box(x+.094*sc*sin(a),y,z+.094*sc*cos(a),.012*sc,.27*sc,.012*sc,bronze,a,-.10);
    }
    glow(x,y,z+.12*sc,1.56*sc,'#ff731b',.91);
  }
  box(0,2.55,-5.1,10.2,5.1,.18,dark);
  for(const x of [-4.24,-2.12,0,2.12,4.24]){
    const win=new T.Mesh(pane,glass);win.position.set(x,2.37,-4.965);group.add(win);
    for(const [r,w,c] of [[.95,.15,oak],[.885,.034,edge],[.849,.023,bronze],[.982,.019,edge]]){
      for(let j=0;j<24;j++){
        const a=pi*(j+.5)/24;
        box(x+r*cos(a),3.25+r*sin(a),-4.86,w,pi*r/24+.01,.09,c,0,a);
      }
      for(const u of [-1,1])box(x+u*r,1.89,-4.86,w,2.72,.09,c);
    }
    for(const u of [-1,1]){
      // Fluted wine-coloured velvet gathered in a brass tie.
      for(let j=0;j<8;j++){
        const a=x+u*(.61+.062*j);
        box(a,3.2,-4.75-.067*sin(j*2),.113,2.83,.087,['#5b101e','#8f2034','#491127','#ad3436'][j%4],0,u*.154);
        box(a+u*.121,1.1,-4.75-.066*sin(j*2),.111,1.58,.087,['#461124','#762332','#390c19','#8d1d29'][j%4],0,-u*.125);
      }
      box(x+u*.89,1.86,-4.61,.41,.085,.095,edge);
    }
    box(x,.37,-4.88,2.12,.74,.27,oak);
    for(let i=-2;i<=2;i++)box(x+i*.397,.33,-4.73,.349,.44,.07,dark);
    box(x,.77,-4.78,2.14,.11,.55,bronze);
  }
  for(const x of [-3.18,-1.06,1.06,3.18]){
    tube(x,2.33,-4.57,.138,.19,4.6,oak,10);
    for(const y of [.2,.7,.8,1.6,1.65,2.73,3.91,4.08])tube(x,y,-4.57,.205,.22,.068,edge);
    box(x,1.52,-4.29,.052,.052,.55,bronze);
    lantern(x,1.82,-4.05,1.43);
    glow(x,1.79,-4.4,2.25,'#fa5612',.49);
  }
  for(const s of [-1,1]){
    box(s*5.09,2.52,0,.2,5.1,10.3,dark);
    for(const z of [-3.2,-1.1,1,3.1]){
      box(s*4.85,2,z,.22,4,.19,oak);
      for(let j=0;j<3;j++){
        const y=.84+j*.51;
        box(s*4.77,y,z+.99,.47,.12,2,bronze);
        for(let k=0;k<11;k++){
          const zz=z+.17+.16*k,h=.155+rand()*.125,cc=['#1d6264','#862a25','#664233','#b54e22'][Math.floor(rand()*4)];
          tube(s*4.7,y+.05+h/2,zz,.055,.066,h,cc,7);
          tube(s*4.7,y+.081+h,zz,.025,.055,.063,cc,7);
          tube(s*4.7,y+.143+h,zz,.021,.021,.067,edge,7);
        }
      }
      lantern(s*4.34,1.91,z,1.4);
    }
  }
  function sideTable(x,z){
    tube(x,.39,z,.095,.145,.71,oak);
    tube(x,.08,z,.19,.38,.14,bronze);
    tube(x,.724,z,.686,.603,.173,oak,24);
    tube(x,.799,z,.69,.69,.028,edge,24);
    tube(x,.817,z,.634,.634,.032,'#234745',24);
    for(let i=0;i<5;i++){
      const a=i*tau/5+.4,b=sin(a),c=cos(a);
      const slat=(rad,y,w,h,d,col)=>box(x+b*rad,y,z+c*rad,w,h,d,col,a);
      slat(.932,.46,.45,.1,.44,oak);slat(.94,.521,.419,.061,.41,'#7c2227');
      slat(1.105,.88,.418,.715,.069,oak);slat(1.064,.91,.348,.521,.048,'#721929');
      slat(1.141,.9,.361,.57,.016,bronze);slat(1.155,.9,.338,.551,.018,'#471027');
      for(const u of [-1,1])for(const h of [-1,1]){
        box(x+b*1.17+c*u*.055,.917+h*.089,z+c*1.17-b*u*.055,.015,.213,.012,edge,a,u*h*.554);
      }
      box(x+b*1.171,.917,z+c*1.171,.061,.061,.012,edge,a,pi*.25);
      slat(1.11,.598,.438,.034,.096,bronze);
      slat(1.105,1.233,.445,.041,.095,bronze);
      for(const f of [-1,1])for(const r of [.79,1.103]){
        const xx=x+r*b+f*c*.19,zz=z+r*c-f*b*.19;
        tube(xx,.226,zz,.031,.027,.452,oak,6);
        if(r>1)tube(xx,1.267,zz,.026,.046,.099,edge,6);
      }
      for(let j=-1;j<=1;j++)box(x+b*.441+c*j*.077,.84,z+c*.441-b*j*.077,.072,.002,.11,j<0?'#752228':'#cda872',a+.09*j);
      tube(x+b*.355,.878,z+c*.355,.046,.046,.086,bronze,8);
    }
    tube(x,.89,z,.066,.135,.11,edge);
    lantern(x,1.14,z,1.1);
  }
  for(const s of [-1,1]){sideTable(s*2.52,-3.04); sideTable(s*3.58,.32)}
  const merged=new T.BufferGeometry();
  merged.setAttribute('position',new T.Float32BufferAttribute(position,3));merged.setAttribute('color',new T.Float32BufferAttribute(color,3));merged.setIndex(indices);
  group.add(new T.Mesh(merged,new T.MeshBasicMaterial({vertexColors:true})));
  for(const geo of frustum.values())geo.dispose();
  boxGeo.dispose();
  return t=>{
    for(const [sprite,base,phase] of lamps) sprite.material.opacity=base*(.93+.044*sin(t*5.77+phase)+.024*sin(t*9.14+phase*2));
  };
}
