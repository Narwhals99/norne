// Jay uses the same joint, morph and region maps as the two previous Kenku.
// The sculpt is expressed in the neutral maker's millimetre frame.
const jayHorn=new THREE.MeshStandardMaterial({
  color:0x353740,roughness:.355,metalness:.024,vertexColors:true,side:THREE.DoubleSide
});
function jayAnatomy(v,x,y,z,shoulder,elbow,wrist,side){
  const a=v.xyz,S=smooth, bell=(x,r)=>Math.exp(-((x/r)**2));
  const trunk=S(shoulder+54,shoulder-42,x);
  const keel=bell(x,63)*S(-23,73,z),front=bell(y-485,156);
  const flank=bell(y-326,176),nape=S(586,756,y)*bell(x,118);
  const tip=bell(x-shoulder,103)*bell(y-643,124);
  a[0]-=side*(x*trunk*(.063*front+.037*flank+.057*nape)+6*tip);
  a[1]+=trunk*(7*front+4*keel)-9*tip-5*nape;
  a[2]+=trunk*(8*keel*front-.104*(z+26)*flank+14*nape)-4*tip;
  const f=(x-elbow)/(wrist-elbow);
  const arm=S(shoulder+6,shoulder+71,x)*S(1,.65,f)*S(406,533,y);
  const taper=.085*bell(f+.54,.75)+.12*bell(f-.44,.27);
  a[1]-=arm*(y-610)*taper;
  a[2]-=arm*(z+67)*taper;
  const leg=S(48,-113,y)*S(-536,-391,y);
  a[0]-=side*leg*(x-123)*.112;
  a[2]+=leg*(7*bell(y+301,112)-.08*(z+49));
  const hock=bell(y+622,107)*S(-794,-695,y);
  a[2]+=hock*12;
  a[0]-=side*(x-124)*hock*.078;
}
function jayHead(plume,eye,rnd,female){
  const s=female?.968:1, V=(...p)=>new THREE.Vector3(...p);
  const at=(x,y,z)=>V(s*x,eye.y+s*y,eye.z+s*z);
  const {cos,sin,PI}=Math;
  for(const side of [-1,1]){
    // A low cap rises into a swept, overlapping crest. Its upper contour
    // narrows to the middle pair of long, slate-tipped feathers.
    for(let row=0;row<3;row++)for(let i=0;i<7;i++){
      const t=i/6,k=row/2;
      const root=at(side*(.004+.053*t),.053-.018*t*t+.007*k,-.022-.064*k);
      const axis=V(side*(.038+.284*t),.55-.34*k-.45*t+.042*cos(i),-1);
      const L=.159-.048*t-.011*k+.018*sin(PI*k)+.012*rnd();
      plume(root,V(.48*side*t,1,.35),axis,L*s,.031-.004*k,.135,1.06,3);
    }
    // Short front tracts follow the high, convex bridge into the eye mask.
    for(let layer=0;layer<3;layer++)for(let i=0;i<12;i++){
      const t=i/11;
      const x=.002+.054*t,y=.002+.014*layer+.009*t+.003*sin(i*3+layer);
      const z=.061-.026*t*t-.008*layer-.005*t;
      plume(at(side*x,y,z),V(side*.66*t,.39+.16*layer,.86),
        V(side*(.58+.83*t),.66-.24*t,-.37-.46*t),.026+.015*rnd(),.012,.121,.87,layer===1&&i>4?5:1);
    }
    for(let i=0;i<9;i++){
      const t=i/8;
      plume(at(side*(.003+.034*t),.008+.009*t,.061-.012*t),V(.52*side*t,.4,1),
         V(side*.65,.58,-.32),.018+.013*rnd(),.011,.086,.74,1);
    }
    // Layered brow, pale eyebrow flashes and an ink line from the eye
    // towards the nape. All roots here move rigidly with the skull.
    for(let i=0;i<10;i++){
      const t=i/9;
      plume(at(side*(.004+.039*t),.024+.003*t,.047-.029*t),V(.58*side,.61,.68),
        V(side*.57,.69,-.81),.055+.019*rnd(),.014,.174,1,1);
      plume(at(side*(.021+.042*t),.032+.004*t,.021-.063*t),V(side*.83,.54,.32),
        V(.53*side,.235,-1),.047+.018*rnd(),.012,.14,.95,5);
    }
    for(let i=0;i<7;i++){
      const t=i/6;
      plume(at(side*(.062+.012*t),.012-.026*t,-.027-.016*t),V(side,.37,.08),
        V(side*.21,.028-.65*t,-1),.07+.049*sin(t*PI)+.02*rnd(),.017,.127,1,6);
    }
    for(let row=0;row<2;row++)for(let i=0;i<8;i++){
      const t=i/7;
      plume(at(side*(.065-.013*t+.008*row),-.018-.030*t,-.017-.029*row),
        V(side,.14-.49*t,.09),V(side*.21,-.43-.83*t,-1),
        .078+.021*rnd()-.008*t,.024,.187,.95,4);
    }
    for(let i=0;i<9;i++){
      const t=i/8;
      plume(at(side*(.003+.048*t),-.058-.002*t,.044-.032*t*t),V(side*t,-.49,1-.68*t),
        V(side*(.1+.34*t),-1,-.48),.051+.024*rnd(),.017,.16,.73,4);
    }
    for(let i=0;i<8;i++){
      const t=i/7;
      plume(at(side*(.003+.048*t),-.078+.004*t,.016-.045*t*t),V(side*t,-.37,1-.66*t),
        V(side*(.09+.15*t),-1,-.58),.105-.025*t+.017*rnd(),.024,.11,.97,4);
    }
  }
}
function jayWings(part,fix,plume,sh,el,female,rnd){
  const V=(...p)=>new THREE.Vector3(...p),{sin,cos,PI,abs}=Math;
  if(part==='Torso'){
    for(const side of [-1,1]){
      fix('clavicle_'+(side===1?'l':'r'));
      for(let i=0;i<11;i++){
        const t=i/10;
        plume(V(side*(sh-.071-.017*abs(2*t-1)),(female?.65:.667)-.022*abs(2*t-1),
          (female?.012:.016)-t*(female?.123:.153)),V(side*.36,.92,.85-1.72*t),
          V(side,-.43,-.22),.103+.022*sin(t*PI),.033,.212,1,1);
      }
    }
  }
  if(part.startsWith('ForeArm')){
    const s=part.endsWith('_L')?1:-1;
    fix('lowerarm_'+(s===1?'l':'r'));
    // Broad outer primaries under a line of barred blue coverts.
    for(let layer=0;layer<2;layer++)for(let i=0;i<9;i++){
      const t=i/8;
      const centre=V(s*(el+.006+.151*t),.598+.018*t+.019*layer,(female?-.077:-.108)-.008*layer);
      plume(centre,V(s*.15,-.68,-.74),V(s,-.47+.43*t,-.78+.42*t),
        (.164+.063*sin(t*PI)-.058*t+.009*cos(i*7))*(1-.29*layer),.052-.009*layer,
        .35-.17*t+.084*layer,.98,layer?7:2);
    }
  }
  if(part.startsWith('UpperArm')){
    const s=part.endsWith('_L')?1:-1;
    fix('upperarm_'+(s===1?'l':'r'));
    for(let i=0;i<10;i++){
      const t=i/9;
      plume(V(s*(sh+.018+.057*sin(PI*t)),.633+.016*sin(PI*t),(female?-.009:-.018)-t*(female?.092:.134)),
        V(s*.23,.90,.89-1.69*t),V(s,.123,-.21),.119+.015*cos(i*.8),.035,.165,.91,7);
    }
  }
  if(part==='Pelvis'){
    fix('pelvis');
    // Eleven graduated rectrices, with short overlapping coverts above.
    for(let row=0;row<2;row++)for(let i=-5;i<=5;i++){
      const t=i/5+.031*row;
      plume(V(.038*t,.102+.031*row,-.107),V(.09*t,.76,-.68),
        V((.311-.025*row)*t,-1.02+.085*t*t,-.89),
        (.49-.115*t*t+.009*rnd())*(1-.39*row),.069-.009*row,.04+.036*abs(t),.97,row?7:2);
    }
  }
}
// Use each individual vane's local coordinates for the bars, so they
// articulate with the wing. A narrow light margin separates the last band.
function jayPigment(rgb,part,root,eye,kind,f,t,shade,warm){
  const S=smooth,{abs,sin,cos,PI}=Math;
  let r=.75+.13*warm,g=.91+.085*warm,b=1.01;
  const y=root.y, x=abs(root.x),z=root.z;
  if(part==='Head'){
    const side=S(.024,.063,x);
    const face=S(eye.z-.144,eye.z-.061,z);
    const chin=S(eye.y-.023,eye.y-.072,y)*face;
    const mask=side*face*(1-S(.016,.039,abs(y-eye.y-.105*(eye.z-z))));
    const top=S(eye.y+.015,eye.y+.059,y);
    const pale=chin*(1-.48*side);
    r=.52+.14*warm+2.5*pale-.22*top;
    g=.67+.17*warm+2.72*pale+.56*top;
    b=.78+.15*warm+2.72*pale+1.57*top;
    shade*=1-.74*mask;
  }else if(part==='Torso'){
    const breast=S(-.01,.074,z)*S(.184,.055,x);
    const arc=y-.45*x;
    const bib=breast*S(.05,.24,y)*S(.612,.515,arc);
    const dark=S(.51,.554,arc)*S(.631,.601,arc)*S(-.028,.038,z);
    const back=S(-.064,-.171,z)*S(.23,.502,y);
    r+=2.44*bib-.37*back;g+=2.52*bib+.17*back;b+=2.48*bib+.78*back;
    shade*=1-.77*dark;
  }else if(part==='Pelvis'){
    r=.76;g=.87;b=.97;
  }else if(part.includes('Arm')){
    r*=.64;g*=1.19;b*=1.81;
  }
  if(kind===3){
    r=.32+.16*warm;g=1.24+.28*warm;b=2.87+.42*warm;
    shade*=.78+.27*t;
  }else if(kind===4||kind===5){
    const light=(kind===5?3.45:2.53)*S(.09,.69,t)*(.83+.26*warm);
    r=.77+light;g=.89+1.13*light;b=1.04+.98*light;
  }else if(kind===6){r=.16;g=.18;b=.21}
  else if(kind===7||kind===2){
    const q=t-.043*abs(f)+.015*warm;
    const bar=cos(PI*2*(q*(kind===7?5.4:7.5)+.09*sin(q*PI)));
    const pigment=(.18+.82*S(-.34,.41,bar))*S(.12,.49,q);
    const tip=S(.831,.883,q)*S(.99,.956,q);
    const light=tip*(kind===7?3.94:2.77);
    r=.18+.23*pigment+light;
    g=.28+1.77*pigment+1.14*light;
    b=.44+3.66*pigment+1.03*light;
    if(kind===2)shade*=.83;
  }
  rgb.push(shade*r,shade*g,shade*b);
}
