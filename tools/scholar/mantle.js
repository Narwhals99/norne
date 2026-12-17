function briarCut(B,shirt,{panel,group,anchor}){
  const {sin,cos,PI,abs,pow}=Math,tau=2*PI,f=B.tag==='female',level=scholarLevel(B);
  const n=[8,12,16,22][level],k=[5,7,10,14][level],top=f?1480:1524,belt=f?995:1013;
  const mix=(a,b,t)=>a*(1-t)+b*t;
  const cloth=(part,name,kind='cloth')=>group(shirt,part,name,kind);
  const front=(x,y)=>anchor(shirt,x,y,1);
  const head={idx:[],w:[],joint:shirt.skeleton.bones.findIndex(b=>b.name==='Head')};
  const spine=front(0,top-112);
  function button(part,name,b,x,y,z,rx,ry,rz){
    panel(cloth(part,name,''),n,k,(u,v)=>{
      const a=u*tau,t=(v-.5)*PI;
      return {p:[x+rx*cos(a)*cos(t),y+ry*sin(t),z+rz*sin(a)*cos(t)],bind:b};
    });
  }
  // Hood opening runs from the collar, over the brow and back down.
  // Rows taper into a pulled-back point with a crumpled crown.
  function hood(u,v){
    const a=(u-.5)*5.38,c=cos(a),s=sin(a),r=1-pow(v,3);
    const fold=(sin(9*a+v*3)*4+sin(5*a-v*7)*5)*r;
    const x=(135+21*v-11*c+fold)*s*r*(1-.94*smooth(.2,.91,v)*smooth(.8,1,abs(2*u-1)));
    const y=top+123+(159+fold)*c*r+40*v+40*sin(PI*v)-33*pow(v,6)-26*pow(1-c,2)*r;
    const z=mix(105+68*c+5*cos(a*5),-261,v)-32*sin(PI*v)*(1-c);
    return {p:[x,y,z],bind:head,u:u*6,v:v*3};
  }
  panel(cloth('Canopy','Leaf'),n*3,n,hood);
  panel(cloth('Canopy','Gold','bough'),n*3,4,(u,v)=>{
    const q=hood(u,v*.071);q.p[2]+=4;q.p[1]+=4*cos((u-.5)*5.38);q.p[0]+=4*sin((u-.5)*5.38);
    return {...q,u:u*9,v};
  });
  panel(cloth('Canopy','Pine'),n*3,4,(u,v)=>{
    const q=hood(u,0);q.p[0]*=1-v*.095;q.p[1]-=v*11;q.p[2]-=v*14;return q;
  });
  panel(cloth('Canopy','Leaf'),n,n,(u,v)=>{
    const a=hood(0,v),b=hood(1,v);
    return {p:[mix(a.p[0],b.p[0],u),a.p[1]-14*sin(u*PI),a.p[2]],bind:head};
  });
  // The cloak wraps forward over the shoulders and falls in long
  // pleats behind the hips. An uneven cut exposes the darker lining.
  function cloak(u,v,layer){
    const a=(u-.5)*4.93,c=cos(a),s=sin(a),back=smooth(-.06,.94,c);
    const ripple=sin(18*a+v*1.4)+.52*sin(9*a-4*v)+.38*cos(32*a);
    const drop=(layer?289+96*back:344+694*back)+48*s+21*sin(5*a);
    const fringe=pow(v,7)*(13*sin(37*a)+8*sin(63*a)+21*sin(16*a)+9*sin(98*a));
    const spread=layer?v:1-pow(1-v,1.9);
    const x=s*(123+spread*(219+76*back)+(layer?30:0)+ripple*(5+9*v));
    const y=top+95-drop*v+fringe+57*sin(PI*v)-6*abs(s)+15*sin(9*a+2*v);
    const z=-34-c*(113+(layer?45:0)+spread*(164+53*back)+ripple*(9+18*v)+back*v*v*84);
    const dropBind=!layer?smooth(.22,.82,v)*back:0;
    const bind=anchor(shirt,Math.max(-124,Math.min(124,x)),top-104-398*dropBind,c>0?-1:1);
    return {p:[x,y,z],bind,u:u*9,v:v*6};
  }
  for(const layer of [0,1]){
    const l=n*5;
    panel(cloth('Cape',layer?'Leaf':'Pine'),l,k+4,(u,v)=>cloak(u,v,layer));
    panel(cloth('Cape',layer?'Gold':'Edge','bough'),l,3,(u,v)=>{
      const a=(u-.5)*4.93,q=cloak(u,layer?.8+.08*v:.9+.046*v,layer);
      q.p[0]+=sin(a)*6;q.p[2]-=cos(a)*6;q.p[1]+=5;
      return {...q,u:u*(layer?14:18),v};
    });
  }
  // Folded neck wrap with two offset turns.
  for(const i of [0,1]){
    const cowl=(u,v)=>{
      const a=u*tau,r=148+25*i+21*v+9*sin(PI*v)+6*cos(13*v+2*a);
      const x=sin(a)*r,y=top+96-62*i-99*v-54*cos(a)+31*sin(a+.6*i)+12*sin(3*a+v);
      const z=-15+cos(a)*(r+17+17*i);
      return {p:[x,y,z],bind:spine,u:7*u,v};
    };
    panel(cloth('Cowl',i?'Leaf':'Pine'),n*3,k,cowl);
    panel(cloth('Cowl','Edge','bough'),n*3,3,(u,v)=>{
      const q=cowl(u,.77+.18*v);q.p[0]+=4*sin(u*tau);q.p[2]+=4*cos(u*tau);
      return {...q,u:12*u,v};
    });
  }
  const pin=[-115,top-82,181];
  button('Cowl','Gold',spine,...pin,48,48,12);
  button('Cowl','Bark',spine,pin[0],pin[1],194,39,39,6);
  panel(cloth('Cowl','Gold',''),32,2,(u,v)=>{
    const a=tau*u,r=(Math.round(u*32)%4===0?36:11)*v;
    return {p:[pin[0]+r*cos(a),pin[1]+r*sin(a),202],bind:spine};
  });
  button('Cowl','Gold',spine,pin[0],pin[1],206,9,9,6);
  // Tunic skirts and fitted torso follow the shape of the mail.
  const tunic=(u,v)=>{
    const a=tau*(u-.5),c=cos(a),s=sin(a),hip=smooth(.38,.95,v);
    const x=s*(195-9*sin(v*PI)+82*hip+5*sin(16*a))*(f?1:1.06);
    const y=top-57-v*(top-611)+pow(v,6)*(29*sin(9*a)+13*sin(31*a)+64*cos(a*3));
    const b=anchor(shirt,x,Math.max(658,y),c>0?1:-1);
    const z=-28+c*(193-14*sin(v*PI)+55*hip+9*sin(17*a+v));
    return {p:[x,y,mix(z,b.z+Math.sign(c)*28,.62*smooth(.4,.87,abs(c))*(1-hip))],bind:b,u:u*8,v:v*4};
  };
  panel(cloth('Tunic','Pine'),n*4,n*2,tunic);
  panel(cloth('Tunic','Gold','bough'),n*4,4,(u,v)=>{
    const q=tunic(u,.91+v*.044);q.p[0]*=1.039;q.p[2]*=1.047;
    return {...q,u:18*u,v};
  });
  // A broad belt and a narrower diagonal strap.
  for(const i of [0,1]){
    const band=cloth('Belt',i?'Hide':'Bark','strap');
    panel(band,n*4,5,(u,v)=>{
      const a=tau*u,c=cos(a),s=sin(a);
      const y=belt+(v-.5)*(i?48:76)+(i?234+196*s:-32*s);
      const x=s*(i?218:226),b=anchor(shirt,x,y,c>0?1:-1);
      const z=-26+c*(i?209+22*s+20*sin(a*2):201);
      return {p:[x,y,z],bind:b,u:u*8};
    });
  }
  // A small sliding buckle sits on the baldric at the breast.
  const mid=front(11,belt+244);
  panel(cloth('Belt','Gold',''),n*2,5,(u,v)=>{
    const a=tau*u,x=cos(a),y=sin(a),w=1+cos(tau*v)*.095;
    const dx=Math.sign(x)*pow(abs(x),.28)*41*w,dy=Math.sign(y)*pow(abs(y),.28)*26*w;
    return {p:[12+dx*.74-dy*.67,belt+244+dy*.74+dx*.67,192+dx*.15+4*sin(tau*v)],bind:mid};
  });
  for(const t of [-76,-54,54,76]){
    button('Belt','Gold',mid,12+.74*t,belt+244+.67*t,191+.18*t-t*t*.0014,4,4,4);
  }
  // Two overlapping fronts under the belt. Their points break up the hem.
  for(const s of [-1,1]){
    const flap=(u,v)=>{
      const a=s*(.12+.76*u+.21*v);
      const y=belt-34-v*(395+37*s+52*sin(PI*u)-55*u)+pow(v,6)*12*sin(17*u);
      const b=front(156*sin(a),Math.max(y,680));
      const x=(195+110*v)*sin(a),z=-26+(182+122*v+6*sin(9*u))*cos(a)+6*sin(17*u+v*4);
      return {p:[x,y,z],bind:b,u:u*2,v:v*3};
    };
    panel(cloth('Tunic','Leaf'),n,n,flap);
    panel(cloth('Tunic','Edge','bough'),n,4,(u,v)=>{
      const q=flap(.03+.115*v,u);q.p[2]+=7;
      return {...q,u:u*6,v};
    });
  }
  const center=front(0,belt);
  panel(cloth('Belt','Gold',''),n*2,5,(u,v)=>{
    const a=tau*u,x=cos(a),y=sin(a),w=1+cos(tau*v)*.13;
    return {p:[Math.sign(x)*pow(abs(x),.34)*50*w,belt+Math.sign(y)*pow(abs(y),.34)*40*w,183+7*sin(tau*v)],bind:center};
  });
  button('Belt','Gold',center,-18,belt,190,34,4,5);
  for(const j of [-2,-1,1,2])button('Belt','Gold',center,j*51+Math.sign(j)*19,belt-j*8,179-j*j*9,6,6,5);
  // A gusseted satchel with a turned flap and keeper.
  const hip=front(-146,belt),bag=cloth('Pouch','Hide');
  function satchel(x,y,z){return {p:[-148+x*.92-z*.39+y*.14,belt-115+y-x*.13,149+z*.92+x*.39],bind:hip};}
  const soft=t=>Math.sign(t)*pow(abs(t),.28);
  panel(bag,n*2,n,(u,v)=>{
    const a=tau*u,t=(v-.5)*PI;
    return satchel(91*soft(cos(a)*cos(t)),109*soft(sin(t)),60*soft(sin(a)*cos(t)));
  });
  panel(cloth('Pouch','Bark','strap'),n,k,(u,v)=>{
    const a=PI*.52*v;
    return {...satchel((u-.5)*181,109-111*pow(v,2)+18*abs(2*u-1),74*soft(sin(a))),u:u*2,v};
  });
  panel(cloth('Pouch','Hide','strap'),k,n,(u,v)=>({...satchel((v-.5)*37,111-u*175,79),u:u*2,v}));
  // Piping around the saddle flap frames the centre fastening.
  panel(cloth('Pouch','Edge',''),n,3,(u,v)=>{
    const x=(u-.5)*178;
    return satchel(x,6+18*abs(2*u-1)+4*v,76);
  });
  const stud=satchel(0,-32,86);button('Pouch','Gold',hip,...stud.p,12,12,8);
  for(const t of [-1,1]){
    const p=satchel(63*t,36,76);button('Pouch','Edge',hip,...p.p,6,6,4);
  }
  for(const s of [-1,1]){
    const cx=f?532:595,cy=f?1414:1441,cz=f?-53:-69;
    const bind=front(s*cx,cy);
    for(let j=0;j<4;j++){
      const bracer=(u,v,lip)=>{
        const a=tau*u,t=(j+v)/4,r=(f?73:85)-29*t+5*v+lip;
        return {p:[s*(cx+177*t-80+7*sin(2*a)),cy+cos(a)*r,cz+sin(a)*r],bind,u:4*u,v};
      };
      panel(cloth('Bracers','Hide','strap'),n*2,4,(u,v)=>bracer(u,v,0));
      button('Bracers','Gold',bind,s*(cx+44*j-53),cy,cz+(f?73:85)-j*7,5,5,5);
      panel(cloth('Bracers','Edge',''),n*2,2,(u,v)=>bracer(u,v*.1+.88,1));
    }
  }
}
