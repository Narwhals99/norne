function scholarDesign({B,robe,skirt,belt,detail,female,group,panel,anchor}){
  const {sin,cos,PI,abs,pow}=Math,tau=PI*2;
  const top=female?1480:1520,waist=female?1018:1035,sz=female?.91:1;
  const nx=[5,7,10,14][detail],ny=[10,15,21,28][detail],N=[10,14,20,28][detail];
  const lerp=(a,b,t)=>a+(b-a)*t;
  function sheet(src,piece,mat,pat,side,length,fn,rows=ny){
    const out=group(src,piece,mat,pat);
    panel(out,nx,rows,(u,v)=>{
      const [x,y,lift]=fn(u,v),bind=anchor(src,x,y,side);
      return {p:[x,y,bind.z+side*lift],bind,v:v*length};
    },side<0);
  }
  function round(src,piece,mat,bind,center,r,tilt=0,pat=''){
    const out=group(src,piece,mat,pat);
    const facets=Math.max(...r)<16?[6,7,9,12][detail]:N;
    panel(out,facets,Math.ceil(facets/2),(u,v)=>{
      const a=u*tau,b=PI*(v-.5),x=r[0]*cos(a)*cos(b),y=r[1]*sin(b),z=r[2]*sin(a)*cos(b);
      return {p:[center[0]+x*cos(tilt)-y*sin(tilt),center[1]+y*cos(tilt)+x*sin(tilt),center[2]+z],bind};
    });
  }
  function tube(src,piece,mat,bind,path,r,pat=''){
    const out=group(src,piece,mat,pat),V=THREE.Vector3;
    const pts=path.map(p=>new V(...p));
    let prev;
    const frames=pts.map((pt,i)=>{
      const t=pts[Math.min(i+1,pts.length-1)].clone().sub(pts[Math.max(0,i-1)]).normalize();
      let x=prev||new V(0,0,1);
      if(Math.abs(x.dot(t))>.995)x=new V(1,0,0);
      x=x.clone().addScaledVector(t,-x.dot(t)).normalize();prev=x;
      return {x,y:new V().crossVectors(t,x),pt};
    });
    const radius=Array.isArray(r)?r:null;
    panel(out,radius?N:detail?8:5,pts.length-1,(u,v)=>{
      const i=Math.round(v*(pts.length-1)),{x,y,pt}=frames[i],w=radius?radius[i]:r;
      return {p:pt.clone().addScaledVector(x,w*cos(tau*u)).addScaledVector(y,w*sin(tau*u)).toArray(),bind};
    });
  }
  // Cream shirt inset and a folded V of brocade. Layer the right over left.
  sheet(robe,'Robe','Linen','',1,1,(u,v)=>[(2*u-1)*lerp(90,14,v)*sz,top+32-v*271,36+4*cos(u*21)]);
  for(const s of [-1,1]){
    const lap=group(robe,'Robe','Linen');
    panel(lap,nx,ny,(u,v)=>{
      const x=s*sz*(10+v*50+u*(61-56*v));
      const y=top+51-142*v+10*u-26*pow(1-u,3);
      const bind=anchor(robe,x,Math.min(y,top),1);
      const z=lerp((female?98:125)-23*u+6*sin(u*PI),bind.z+66,smooth(.14,.64,v))+15*sin(PI*v);
      return {p:[x,y,z],bind};
    },s<0);
    // Return the high points of the collar into the neckline.
    panel(lap,nx,nx,(u,v)=>{
      const x=s*sz*(71-5*v+12*sin(PI*u)),y=top+61-142*v-32*u;
      const bind=anchor(robe,x,Math.min(y,top),1);
      const edge=lerp(female?75:102,bind.z+66,smooth(.14,.64,v))+15*sin(PI*v);
      return {p:[x,y,lerp(edge,-48,u)],bind};
    },s>0);
    sheet(robe,'Robe','Ink','vine',1,3,(u,v)=>{
      const x=lerp(96,-8,v)+u*49-24;
      return [s*x*sz,top-39-v*232+u*10,47+6*sin(PI*u)+s*3];
    });
  }
  sheet(robe,'Robe','Ink','band',1,3,(u,v)=>[(u-.5)*30,top-252-v*(top-waist-252),15]);
  // Point collar, placket and brass shirt studs.
  sheet(robe,'Robe','Paper','',1,1,(u,v)=>[16*(u-.5),top+11-v*205,43]);
  for(let j=0;j<4;j++){
    const y=top-41-j*43,b=anchor(robe,0,y);
    round(robe,'Robe','Brass',b,[0,y,b.z+49],[5,5,4]);
  }
  // A silk stock covers the seam where the fitted shirt meets the throat.
  const stock=group(robe,'Robe','Wine','satin');
  panel(stock,6,ny,(u,v)=>{
    const x=(v-.5)*117*sz,y=top+29-60*u-8*sin(PI*v);
    const b=anchor(robe,x,top-15);
    return {p:[x,y,(female?89:114)+4*sin(u*13)-x*x*.0022],bind:b,v:1.4*v};
  });
  const rear=group(robe,'Mantle','Ink','seal');
  panel(rear,ny,ny,(u,v)=>{
    const x=sz*(u-.5)*(286+87*sin(v*PI)-72*v);
    const y=top+8-v*318+pow(abs(u-.5)*2,1.23)*82*v;
    const b=anchor(robe,x,Math.min(top,y),-1);
    return {p:[x,y,b.z-32-9*sin(PI*u)-3*sin(26*u)],bind:b};
  },true);
  for(const s of [-1,1]){
    sheet(robe,'Mantle','Wine','satin',-1,2.7,(u,v)=>[s*sz*(94+u*56+24*sin(v*PI)-21*v),
      top+7-v*274+61*u*v,54+sin(12*u)*5]);
  }
  // A curved, split shoulder cape with a deep embroidered outer border.
  for(const s of [-1,1]){
    const out=group(robe,'Mantle','Ink','vine');
    panel(out,ny,ny,(u,v)=>{
      const theta=lerp(.025,PI-.025,v);
      const x=s*sz*(63+(201+57*sin(theta))*u);
      const y=top-91+173*sin(theta)-u*(79-12*sin(theta))-30*pow(u,4);
      const z=(female?-34:-57)+(female?148:165)*cos(theta)*(1-.03*u);
      const bind=anchor(robe,x,lerp(Math.min(top-20,Math.max(y,top-(female?122:151))),female?1411:1434,smooth(126,192,abs(x))),cos(theta)>=0?1:-1);
      const surf=lerp(z,bind.z+Math.sign(cos(theta))*29,smooth(.47,.95,abs(cos(theta)))*(1-.58*smooth(.38,1,u)));
      return {p:[x,y,surf],bind,u:u*2,v:v*3};
    },s<0);
  }
  // Drape the scarf over the shoulders to the hip. A second layer descends
  // behind the sash into two slim embroidered panels on the robe skirt.
  for(const s of [-1,1]){
    const out=group(robe,'Scarf','Wine','satin');
    panel(out,nx,ny*2,(u,v)=>{
      const a=PI*Math.min(1,v/.42);
      const t=Math.max(0,(v-.42)/.58);
      const width=(58+21*sin(a))*sz;
      const x=s*(sz*(101-(female?15:4)*t+4*sin(t*PI))+(u-.5)*width);
      const y=top-104+sin(a)*185-t*(top-waist-130)-14*u;
      const side=v<.21?-1:1;
      const bind=anchor(robe,x,Math.min(top-2,y),side);
      const z=lerp((female?-26:-54)-(female?171:182)*cos(a),
        bind.z+side*(63-46*smooth(.35,1,t)+5*cos(u*12)),smooth(.38,.92,abs(cos(a))));
      return {p:[x,y,z+4*sin(9*u+7*v)],bind,v:6*v};
    },s<0);
    sheet(skirt,'Skirt','Wine','satin',1,3.5,(u,v)=>[s*(115+66*v+(u-.5)*74)*sz,
      waist-20-v*(s<0?394:341)+u*10-16*sin(u*PI),22+6*sin(11*u+v*5)]);
    sheet(skirt,'Skirt','Ink','vine',1,4,(u,v)=>[s*(37+37*v+(u-.5)*61)*sz,
      waist-24-v*(female?659:621)+25*u,12+4*sin(5*u+v*4)]);
  }
  // Two folded lengths of cloth around the back of the neck.
  const shawl=group(robe,'Scarf','Wine','satin');
  panel(shawl,nx,ny*2,(u,v)=>{
    const a=PI*(v*1.16-.08),x=sz*(110+32*u)*cos(a);
    const y=top+29-92*u-20*sin(a)+7*cos(13*u)-40*pow(2*abs(v-.5),6);
    const z=(female?-21:-49)-(157+18*u)*sin(a);
    return {p:[x,y,z],bind:anchor(robe,x,Math.min(top-10,y),-1),v:6*v};
  },true);
  // Leather waist belt with a cast rectangular buckle and keeper.
  const center=anchor(belt,0,waist),bz=female?145:158;
  const waistBand=group(belt,'Belt','Hide','satin');
  panel(waistBand,nx,ny*3,(u,v)=>{
    const a=tau*v,x=((female?200:185)-4*u)*sin(a),y=waist+73*(u-.5)-5*cos(a);
    const bind=anchor(belt,x,waist,Math.sign(cos(a))||1);
    return {p:[x,y,(female?-30:-23)+(female?158:168)*cos(a)+9*pow(Math.max(0,cos(a)),8)],bind,v:9*v};
  });
  for(const edge of [-1,1]){
    panel(waistBand,2,ny*3,(u,v)=>{
      const a=tau*v,shrink=1-u*.22,x=(female?198:183)*sin(a)*shrink;
      const y=waist+36*edge-5*cos(a),bind=anchor(belt,x,waist,Math.sign(cos(a))||1);
      const z=(female?-30:-23)+shrink*((female?158:168)*cos(a)+9*pow(Math.max(0,cos(a)),8));
      return {p:[x,y,z],bind,u:.5,v:0};
    });
  }
  const brass=(path,r)=>tube(belt,'Belt','Brass',center,path,r);
  brass([[-38,waist-32,bz],[-38,waist+17,bz],[-32,waist+22,bz],[32,waist+22,bz],[38,waist+17,bz],
    [38,waist-32,bz],[32,waist-37,bz],[-32,waist-37,bz],[-38,waist-32,bz]],6);
  brass([[-35,waist-6,bz+6],[8,waist-6,bz+6]],4);
  for(const s of [-1,1]){
    const x=s*75,b=anchor(belt,x,waist);
    round(belt,'Belt','Brass',b,[x,waist-4,bz-15],[6,6,4]);
  }
  // Short bell sleeves. The split ends curl inward to show a wine lining.
  for(const s of [-1,1]){
    const cy=female?1411:1434,cz=female?-54:-76;
    function bell(u,v,returning=0){
      const a=tau*u,x=lerp(female?193:218,female?345:381,v)+11*v*cos(a*3);
      const fold=sin(8*a-1.3*v)+.42*sin(13*a+3*v);
      const r=(female?59:79)+v*v*39+fold*(2+5*v)-returning*38;
      const b=anchor(robe,s*x,cy);
      return {p:[s*(x-returning*17),cy+cos(a)*r,cz+sin(a)*r],bind:b,u:v,v:u*6};
    }
    panel(group(robe,'Robe','Cloth'),N*2,ny,(u,v)=>bell(u,v),s<0);
    panel(group(robe,'Robe','Ink','vine'),N*2,nx,(u,v)=>{
      const t=bell(u,.58+.42*v);
      t.p[1]+=3*cos(tau*u);t.p[2]+=3*sin(tau*u);t.u=v;return t;
    },s<0);
    panel(group(robe,'Robe','Wine'),N*2,3,(u,v)=>bell(u,1,v),s<0);
  }
  // Turned-up linen cuffs follow a stable forearm triangle. Use a
  // flared outer roll, pinched hem, and two narrow contrast seams.
  for(const s of [-1,1]){
    const cx=female?562:624,cy=female?1415:1448,cz=female?-54:-75;
    const b=anchor(robe,s*cx,cy);
    const sleeve=group(robe,'Robe','Linen');
    const radius=(a,v)=>(female?73:87)-v*18+4*sin(28*v+sin(a*3))+3*sin(5*a+6*v);
    panel(sleeve,N,12,(u,v)=>{
      const a=u*tau,t=v*140-88,r=radius(a,v);
      return {p:[s*(cx+t+5*sin(a*3)),cy+cos(a)*r,cz+sin(a)*r*.93],bind:b};
    },s<0);
    panel(sleeve,N,3,(u,v)=>{
      const a=u*tau,r=(radius(a,1)+1)*(1-v*.61);
      return {p:[s*(cx+52-10*v+5*sin(a*3)),cy+cos(a)*r,cz+sin(a)*r*.93],bind:b};
    });
    for(const k of [-79,43]){
      const band=group(robe,'Robe','Ink','band');
      panel(band,3,N,(u,v)=>{
        const a=v*tau,r=lerp(radius(a,k>0?11/12:0),radius(a,k>0?1:1/12),u)+2;
        return {p:[s*(cx+k+18*(u-.5)+5*sin(3*a)),cy+cos(a)*r,cz+sin(a)*r*.93],bind:b,v:v*13};
      },s>0);
    }
  }
  for(const s of [-1,1]){
    const x=s*57;
    round(belt,'Belt','Boot',center,[x,waist-7,bz-9],[10,39,9]);
    round(belt,'Belt','Brass',center,[x,waist+15,bz],[4,4,3]);
  }
  // Stone clasp held by a circular brass bezel.
  const pin=anchor(robe,0,top-244),py=top-244,pz=pin.z+65;
  round(robe,'Robe','Brass',pin,[0,py,pz],[33,33,10]);
  round(robe,'Robe','Stone',pin,[0,py,pz+9],[21,21,9]);
  // Fine gold chain suspending the seal. Keep each link on its local
  // patch so that both sides stretch with the broad and narrow torsos.
  for(const s of [-1,1]){
    const chain=group(robe,'Robe','Brass');
    panel(chain,5,ny,(u,v)=>{
      const x=s*(25+74*v),y=py+12+145*v*v;
      const b=anchor(robe,x,y);
      return {p:[x+2.4*sin(tau*u),y+2*cos(tau*u),b.z+73+2*cos(tau*u)],bind:b};
    });
  }
  for(let j=0;j<10;j++){
    const a=j*tau/10;
    if(detail>0)round(robe,'Robe','Brass',pin,[26*cos(a),py+26*sin(a),pz+7],[3,3,3]);
  }
  // The scroll case is tied to one hip. The rolls share a rigid anchor.
  const hip=anchor(belt,-132,waist),cx=female?-158:-159,cz=125;
  function casing(material,a,b,r,pat='',offset=0){
    const p=h=>[cx+offset-h*.19,waist+h,cz+h*.06];
    tube(belt,'Scrolls',material,hip,[p(a),p(b)],[r,r],pat);
  }
  casing('Boot',-183,36,55);casing('Hide',-148,-14,56,'band');
  for(const y of [-183,-163,1,26])casing(y===-183||y===26?'Brass':'Hide',y,y+9,57);
  for(const s of [-1,1]){
    const h=s<0?156:114;
    casing('Paper',12,h,23,'',s*23);casing('Hide',h-29,h-21,24,'',s*23);
    casing('Paper',h-2,h+2,24,'',s*23);
    casing('Boot',h-16,h-2,17,'',s*23);
  }
  // Two strapping bands, their loops, and the flap button.
  for(const h of [-143,-16]){
    casing('Hide',h,h+15,59);
    casing('Brass',h,h+3,60);
  }
  for(const x of [-121,-149]){
    tube(belt,'Scrolls','Hide',hip,[[x,waist+18,70],[x,waist+40,124],[x-12,waist+23,174],[x-17,waist-23,179]],8);
  }
  round(belt,'Scrolls','Brass',hip,[cx+16,waist-67,cz+52],[14,14,7]);
  round(belt,'Scrolls','Hide',hip,[cx+34,waist-180,cz-11],[53,9,53],.19);
}
