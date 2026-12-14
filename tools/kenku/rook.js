// Rook uses the same fitted skeleton, welded surface, morph deltas and
// equipment boundaries as Crow. All displacements below are in bind mm.
const rookHorn=new THREE.MeshStandardMaterial({
  vertexColors:true,side:THREE.DoubleSide,roughness:.435,metalness:.025
});
function rookBillColour(g,bill){
  const t=atob(bill.tone),m=atob(bill.base),rgb=[];
  const tip=new THREE.Color('#403b40'),root=new THREE.Color('#b3ac9e');
  const color=new THREE.Color();
  for(let i=0;i<t.length;i++){
    const shade=t.charCodeAt(i)/96;
    color.copy(tip).lerp(root,(m.charCodeAt(i)/255)**1.36).multiplyScalar(shade);
    rgb.push(color.r,color.g,color.b);
  }
  g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
}
function rookAnatomy(v,x,y,z,shoulder,elbow,wrist,side){
  const {exp,cos,sin,abs}=Math;
  const bell=(d,k)=>exp(-((d/k)**2)),S=smooth;
  const girdle=S(357,579,y)*S(770,642,y);
  const trunk=S(shoulder+66,shoulder-38,x);
  const shoulderCap=bell(x-shoulder,107)*bell(y-622,114);
  const throat=S(530,757,y)*bell(x,122);
  const waist=bell(y-240,155),flank=bell(y-400,114);
  const front=S(-50,57,z);
  const a=v.xyz;
  // A forward, high collar with the breast extending beneath both clavicles.
  // The flanks taper below the deep rib cage instead of cutting in at the hip.
  a[0]+=side*(trunk*x*(.082*girdle+.078*flank+.064*waist+.061*throat)+8*shoulderCap);
  a[1]+=21*throat+13*shoulderCap+9*front*flank;
  a[2]+=throat*18+trunk*((z+19)*(.149*girdle+.061*waist+.093*flank)+15*front*flank-8*girdle);
  const u=(x-elbow)/(wrist-elbow);
  const wing=S(shoulder-5,shoulder+104,x)*S(1,.72,u)*S(402,519,y);
  const muscle=.082*bell(u+.55,.47)+.14*bell(u-.31,.3);
  a[1]+=wing*(y-609)*muscle;
  a[2]+=wing*((z+55)*muscle-9*bell(u-.32,.18));
  const leg=S(35,-97,y)*S(-571,-375,y);
  a[0]+=side*leg*(x-121)*.126;
  a[2]+=leg*((z+51)*.143-15*bell(y+104,133)+17*bell(y+368,115));
  const hock=bell(y+608,104)*S(-820,-688,y);
  a[2]-=12*hock;
  a[0]+=side*(x-124)*hock*.063;
  const s=S(-440,-538,y)*S(-803,-756,y);
  const plate=.5+.5*cos(.29*y+.43*sin(.046*x));
  for(let i=0;i<3;i++)v.color[i]*=1+s*(.27*plate-.085);
}
// Feather roots follow the rig-specific eye frame. Longest vanes sit just
// behind the skull apex, with overlapping shorter vanes along both temples.
function rookHeadTracts(plume,eye,rnd,female){
  const {sin,cos,PI,abs}=Math,V=(...p)=>new THREE.Vector3(...p);
  const m=female?.967:1;
  const at=(x,y,z)=>V(x*m,eye.y+y*m,eye.z+z*m);
  for(const s of [-1,1]){
    // Swept, separated lance-shaped tips over a close, dark cap.
    for(let row=0;row<4;row++)for(let i=0;i<6;i++){
      const t=(i+.18*(row%2))/5.2,k=row/3;
      const x=.005+.055*t,y=.067+.014*sin(k*PI)-.027*t*t;
      const root=at(s*x,y,-.024-.073*k+.005*t);
      const loft=1.15-.85*k-.35*t+.072*cos(9*i+row);
      const L=(.123+.062*sin(k*2.62)-.060*t+.043*rnd()+.012*sin(7*i+2.1*row))*m;
      plume(root,V(s*(.22+.42*t),.69,.9-.58*k),V(s*(.04+.263*t)+.046,loft,-.72-.44*k),
        L,.031-.006*t,.088,.88+.21*cos(i)+.08*row,3);
    }
    // Shorter feathers sweep up from the saddle over the crest roots.
    for(let i=0;i<10;i++){
      const t=i/9;
      plume(at(s*(.002+.04*t),.041-.016*t,.025-.029*t),V(.66*s*t,.36,1),
         V(s*(.035+.35*t),1,-.52-.21*t),(.105-.027*t+.018*rnd())*m,.019,.17,1.03,1);
      plume(at(s*(.006+.043*t),.017+.009*t,.052-.046*t),V(.56*s,.53,.79),
         V(.71*s,.74,-.69),.055+.024*rnd(),.016,.17,.82,1);
    }
    // Along the forehead, small, densely overlapping feathers lead
    // into the two raised flights without covering the nostril.
    for(let i=0;i<13;i++){
      const t=i/12;
      plume(at(s*(.004+.037*t),.012+.008*t,.067-.028*t),V(s*.57,.59,.81),
        V(s*(.33+.57*t),.88-.32*t,-.44-.21*t),.028+.019*rnd(),.012,.196,.91,1);
      plume(at(s*(.001+.028*t),.007+.007*t,.060-.019*t),V(s*.59,.75,.66),
        V(s*.79,.62,-.38),.037+.011*rnd(),.009,.19,1.04,1);
    }
    // A dark bar at the eye separates the swept crest from the grizzled
    // fan of auricular feathers. Two shorter rows overlap the jaw hinge.
    for(let i=0;i<9;i++){
      const t=i/8;
      plume(at(s*(.052+.026*t),.037-.039*t,-.028-.024*t),V(s,.5-.63*t,.15),
         V(s*(.19-.08*t),.22-.52*t,-1),.108+.036*sin(t*PI)+.026*rnd(),.024,.145,.92,1);
    }
    for(let row=0;row<3;row++)for(let i=0;i<7;i++){
      const t=i/6,k=row*.5;
      const pos=at(s*(.068+.019*k-.006*t),-.016-.032*t+.006*k,-.020-.034*k-.009*t);
      const d=V((.42-.19*t)*s,-.14-.99*t-.11*k,-.97+.2*t);
      plume(pos,V(s,-.14*t,.09),d,.094-.026*t+.021*k+.014*rnd(),.019-.006*k,.256+.046*t,.98,4);
    }
    for(let i=0;i<12;i++){
      const t=i/11;
      plume(at(s*(.068+.012*t),-.006+.020*t,-.046-.032*t),
        V(s,.14,.24),V(s*.41,.23+.24*t,-1),.084+.015*rnd(),.014,.26,.92,i<5?4:1);
    }
    for(let i=0;i<7;i++){
      const t=i/6;
      plume(at(s*(.006+.047*t),-.083+.008*t,.015-.047*t*t),V(t*s,-.33,1-.63*t),
        V(.22*s,-1,-.34-.56*t),.129-.036*t+.014*rnd(),.024,.13,.76,1);
    }
  }
}
function rookMantle(part,fix,plume,sh,el,female,rnd){
  const {sin,cos,PI,abs}=Math,V=(...p)=>new THREE.Vector3(...p);
  if(part==='Torso'){
    for(const side of [-1,1]){
      fix('clavicle_'+(side===1?'l':'r'));
      for(let layer=0;layer<2;layer++)for(let i=0;i<14;i++){
        const t=i/13;
        const x=sh-.086-.014*abs(t-.5)+.018*layer;
        const y=(female?.658:.674)-.026*(2*t-1)**2-.02*layer;
        const z=(female?.015:.018)-t*(female?.134:.172);
        plume(V(side*x,y,z),V(side*.27,.9,1-2*t),V(side,-.38-.34*layer,-.28-.26*t),
          .119+.02*sin(PI*t)+.014*rnd(),.036,.15+.04*layer,1.03+.075*layer,1);
      }
    }
  }
  if(part.startsWith('ForeArm')){
    const s=part.endsWith('_L')?1:-1;
    fix('lowerarm_'+(s===1?'l':'r'));
    for(let layer=0;layer<2;layer++)for(let i=0;i<10;i++){
      const t=i/9;
      plume(V(s*(el+.008+.129*t),.592+.015*t+.011*layer,(female?-.083:-.115)-.006*layer),
        V(s*.15,-.64,-.76),V(s,-.53+.39*t,-.68+.14*t),(.197+.022*sin(t*PI)-.037*t)*(1-.29*layer),
        .049-.008*layer,.44-.17*t+.03*layer,.85+.16*layer,2);
    }
  }
  if(part==='Pelvis'){
    fix('pelvis');
    for(let row=0;row<3;row++)for(let i=-5;i<=5;i++){
      const t=i/5+.036*(row%2);
      plume(V(.052*t,.109+.026*row,-.109),V(.15*t,.77,-.67),
        V((.418-.06*row)*t,-1.04+.09*t*t+.033*rnd(),-.86),
        (.444-.025*t*t+.017*rnd())*(1-.223*row),.078-.01*row,.05+.028*abs(t),.81+.105*row,2);
    }
  }
}
