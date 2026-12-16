// A short, irregular stubble field. Sample with scalp coordinates so it
// follows the head during poses. Mipmaps keep the fade stable at distance.
let fadeNoise;
function stubbleField(){
  if(fadeNoise)return fadeNoise;
  const n=256,bytes=new Uint8Array(n*n),rand=groomSeed(2027);
  for(let i=0;i<n*n;i++)bytes[i]=rand()*256;
  const tex=new THREE.DataTexture(bytes,n,n,THREE.RedFormat);
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
  tex.magFilter=THREE.LinearFilter;tex.minFilter=THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps=true;tex.needsUpdate=true;
  return fadeNoise=tex;
}

// Blend the clipped hair directly over the actual portrait. This preserves
// the complexion and the lighting on the temples as the user changes race.
function fadeMaterial(){
  const mt=new THREE.MeshStandardMaterial({transparent:true,depthWrite:false});
  mt.name='Hair';
  mt.customProgramCacheKey=()=>'norneFade02';
  mt.onBeforeCompile=sh=>{
    sh.uniforms.fadeGrain={value:stubbleField()};
    const vary='varying vec3 vClipped;\n';
    sh.vertexShader=vary+'attribute vec4 fiber;\n'+sh.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vClipped=vec3(uv,fiber.x);`);
    sh.fragmentShader=vary+'uniform sampler2D fadeGrain;\n'+sh.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 coord=vClipped.xy*vec2(7.,1.12);
        float speck=texture2D(fadeGrain,coord).r-.5;
        float tuft=texture2D(fadeGrain,coord*vec2(.42857,.29)).r-.5;
        float coverage=vClipped.z;
        float grain=(speck*.81+tuft*.32)*(.32+.68*sin(3.14*coverage));
        diffuseColor.a=smoothstep(.0,.18,coverage)*clamp(coverage+grain,0.,1.);
        diffuseColor.rgb*=.52+.28*speck;`)
      .replace('#include <opaque_fragment>',`
        outgoingLight=mix(outgoingLight,diffuseColor.rgb*.78,smoothstep(.38,.98,coverage));
        #include <opaque_fragment>`);
  };
  return mt;
}

function fadedGroom({knot,low,lock,pick,sample,radial,vec,vertex,join,count,emit}){
  const {PI,sin,cos,abs,max,min}=Math,tau=2*PI,S=smooth;
  const line=a=>1.063+.032*cos(a*7)+.011*sin(a*5)-.028*S(.55,1.2,abs(a))
    +.14*S(1.56,3.12,abs(a));
  function rim(a){
    a=abs(a);
    return 1.13+.02*cos(7*a)+.38*S(.685,.92,a)+.23*S(1.0,1.28,a)
      -.25*S(1.29,1.51,a)+.73*S(1.61,2.49,a)+.08*S(2.5,PI,a);
  }
  const cols=low?88:144,rows=low?24:36;
  for(let j=0;j<=rows;j++){
    const base=count(),f=j/rows;
    for(let i=0;i<=cols;i++){
      const u=i/cols,a=tau*(u-.5);
      const edge=rim(a)+.012*sin(31*a),b=max(.0001,edge*f);
      const top=line(a),dist=b-top;
      const height=knot?3.5:14+3*cos(2*b);
      const length=1-S(-.18,.03,dist);
      const depth=2.4+height*length-1.7*S(.93,1,f);
      const p=sample(a,b,depth),n=radial(p);
      const t=sample(a,b+.01,depth).sub(p).normalize();
      const feather=knot?.78+.19*length:.73+.21*length;
      const density=(1-.64*S(-.035,knot?.7:.56,dist))*(1-S(feather,1,f));
      vertex(p,n,t,u,b,density,1,0,-1);
    }
    if(j)join(base-cols-1,cols);
  }

  emit(fadeMaterial(),true);

  // Parallel transport keeps a round bundle closed when the guide curls
  // back on itself. A shallow twist breaks up the reflected bands.
  function tube(path,radius,{sides=7,light=1,shine=1,taper=.34,start=.54,twist=.8}={}){
    const N=low?max(4,sides-3):sides;
    const phase=pick(0,tau),grain=pick(0,1),warm=pick(-.09,.09);
    let x;
    for(let j=0;j<path.length;j++){
      const p=path[j],f=j/(path.length-1),base=count();
      const t=path[min(j+1,path.length-1)].clone().sub(path[max(j-1,0)]).normalize();
      if(!x)x=abs(t.x)<.85?vec(1,0,0):vec(0,0,1);
      x.addScaledVector(t,-x.dot(t)).normalize();
      const y=vec().crossVectors(t,x).normalize();
      const size=(start+(1-start)*S(0,.22,f))*(1-(1-taper)*S(.7,1,f));
      for(let k=0;k<=N;k++){
        const u=k/N,a=tau*u+phase+twist*f;
        const n=x.clone().multiplyScalar(cos(a)).addScaledVector(y,sin(a));
        const r=radius*size*(1+.065*cos(3*a+6*f)+.045*sin(8*f+phase));
        const v=p.clone().addScaledVector(n,r);
        const ao=(.52+.48*S(0,.25,f))*(1-.23*S(.88,1,f));
        vertex(v,n,t,0,f,grain+radius*.039*u,light*ao,warm,shine);
      }
      if(j)join(base-N-1,N);
    }
  }
  if(knot)warriorKnot({tube,vec,lock,sample,pick,line});
  else coiledFade({low,tube,vec,sample,pick,radial,line});
}

function warriorKnot({tube,vec,lock,sample,pick,line}){
  const {PI,sin,cos}=Math,tau=2*PI;
  // The swept top fans out from a narrow neck behind the crown.
  for(let layer=0;layer<3;layer++){
    const num=[22,28,24][layer];
    for(let j=0;j<num;j++){
      const side=(j+pick(-.34,.34))/(num-1)*2-1;
      const a=side*1.17,s=sin(a),c=cos(a);
      const h=pick(-3,3)+layer*3.1,w=pick(-6,6);
      const path=[sample(a,line(a)+pick(-.011,.011),-6),
        sample(a+.028,line(a)-.098,1.35+h*.18),
        [s*62+5,112+21*c+h*.7,79*c+2],
        [s*64+8+w*.51,124+34*c+h,50*c],
        [s*64+6+w,128+39*c+h,6*c-6],
        [s*61+7+w,137+29*c+h,-32],
        [s*44+w,141+15*c+h*.7,-63],
        [s*24,140+4*c+h*.4,-89],
        [s*9,136+pick(-6,7),-110]];
      lock(path,pick(6,11),pick(3,6),{root:.36,fall:.51,fly:layer+2,
        light:pick(.83,1.15)*(.67+.17*layer),under:layer===0,twist:pick(-.4,.4)});
    }
  }
  for(const side of [-1,1]){
    for(let j=0;j<34;j++){
      const a=1.06+j*2.06/34,q=side*a,b=line(q),r=pick(4,10);
      const root=sample(q,b+pick(-.029,.003),-4);
      const hold=sample(q,b-.077,r*.56);
      const comb=sample(q+side*.28,b-.18,r);
      const end=vec(side*pick(0,12),130+pick(-4,7),-108);
      const path=[root,hold,comb,comb.clone().lerp(end,.42).add(vec(side*8,9,-6)),
        comb.clone().lerp(end,.72).add(vec(side*3,6,-5)),end];
      lock(path,pick(5,10),pick(3,6),{fall:.62,root:.22,light:pick(.63,1),fly:3});
    }
  }
  // Longer ribbons flow across the shorter roots over each temple.
  for(const s of [-1,1]){
    for(let j=0;j<9;j++){
      const q=s*(.68+j*.055),h=pick(-2,2),lift=pick(1,3);
      lock([sample(q,line(q),-4),sample(q+.08*s,line(q)-.085,1.6),
        [s*(55+j*1.25+lift),128+h-1.55*j,54-4.2*j],[s*(65+lift),139+h-2.45*j,14-4*j],
        [s*(66+lift),143+h-2.23*j,-29-j*3.1],[s*(47+lift),145+h-1.35*j,-68-j*2],
        [s*26,141+h-.65*j,-92],[s*7,135,-111]],
        pick(6,11),pick(3,5),{light:pick(.77,1.06),fly:3,fall:.58,root:.1});
    }
  }
  // Dark wrapped tie, followed by loops around a tilted bun.
  const axis=vec(0,.49,-.87).normalize(),up=vec(0,.87,.49).normalize(),right=vec(1,0,0);
  const core=vec(0,136,-108);
  const polar=(base,a,r,offset)=>base.clone().addScaledVector(right,r*cos(a))
    .addScaledVector(up,r*sin(a)).addScaledVector(axis,offset);
  for(let j=0;j<4;j++){
    const path=[];
    for(let k=0;k<=30;k++)path.push(polar(core,tau*k/30,17+sin(j),j*3-7));
    tube(path,2.8,{sides:6,start:1,taper:1,light:.115,shine:.17});
  }
  const centre=core.clone().addScaledVector(axis,29);
  for(let j=0;j<40;j++){
    const a=tau*j/40,r=pick(24,32),height=pick(5,13),turn=pick(1.21,1.87);
    const path=[];
    for(let k=0;k<=20;k++){
      const f=k/20;
      path.push(polar(centre,a+turn*f,7+(r-7)*sin(PI*f),-25*cos(PI*f)+height*sin(PI*f)*.5));
    }
    tube(path,pick(5,8),{sides:8,light:pick(.72,1.1),taper:.65});
  }
  for(let j=0;j<17;j++){
    const a=tau*j/17,r=pick(26,34),turn=pick(2.6,3.8),path=[];
    for(let k=0;k<=10;k++){
      const f=k/10;
      path.push(polar(centre,a+turn*f,5+(r-5)*sin(PI*f),-24*cos(PI*f)+5*sin(PI*f)));
    }
    lock(path,pick(5,9),pick(4,6),{light:pick(.9,1.28),fly:5,twist:1});
  }
  for(let j=0;j<7;j++){
    const path=[],a=pick(.1,1.1),r=pick(18,24),skew=pick(-9,7);
    for(let k=0;k<=16;k++){
      const f=k/16,t=a+4.1*f;
      path.push(centre.clone().addScaledVector(right,(r+8)*cos(t))
        .addScaledVector(up,r*sin(t)+skew).addScaledVector(axis,29*sin(f*PI)-6));
    }
    tube(path,5,{sides:8,taper:.21,light:pick(.81,1.2)});
  }
  for(let j=0;j<13;j++){
    const x=pick(-14,12),y=pick(-9,8),z=pick(-6,8);
    lock([[x,142,-111],[x+3,122,-119],[x+8,110+y,-133+z],[x+3,105+y,-148+z],
      [x-4,112+y,-157+z]],pick(4,8),pick(3,6),{light:pick(.51,.88),fall:.47,fly:3});
  }
  // Vary the direction and lift at the hairline, then disappear into the tie.
  for(let j=0;j<30;j++){
    const a=pick(-.94,.95),s=sin(a),c=cos(a),k=pick(-5,4);
    lock([sample(a,line(a)+pick(-.021,.006),-3),sample(a+.036,line(a)-.08,3),
      [s*63+9,115+24*c+k,81*c+1],[s*61+14,127+37*c+k,55*c],
      [s*58+13,133+42*c+k,5*c],[s*51+7,141+31*c+k,-45],
      [s*35,148+9*c,-80],[s*9,136,-105]],
      pick(2,6),pick(2,4),{light:pick(.93,1.2),fly:4,root:.08,fall:.5,twist:pick(-.44,.6)});
  }
  for(let j=0;j<72;j++){
    const a=(j+pick(-.5,.5))/36-1,b=line(a);
    lock([sample(a,b+.012,-3),sample(a+.015,b-.04,.5),sample(a+.05,b-.11,2),
      sample(a+.09,b-.25,4),sample(a+.18,b-.39,3)],
      pick(.74,1.8),pick(.3,.8),{root:.11,fly:1,light:pick(.44,.74),fall:.41});
  }
}

function coiledFade({low,tube,vec,sample,pick,radial,line}){
  const {PI,cos,sin,acos}=Math;
  // Staggered spirals placed at near-equal area intervals on the scalp.
  const total=425;
  for(let i=0;i<total+90;i++){
    const edge=i>=total;
    const a=(i*2.39996323)%(2*PI)-PI;
    const b=edge?line(a)+pick(-.045,.035):acos(1-(i+.5)/total*(1-cos(line(a))))+pick(-.024,.024);
    const p=sample(a,b,0),n=radial(p);
    const u=vec().crossVectors(n,vec(0,0,1)).normalize().applyAxisAngle(n,pick(0,2*PI));
    const v=vec().crossVectors(n,u).normalize();
    const radius=edge?pick(3,5.4):pick(4.5,8),height=edge?pick(6.5,11):pick(18,32)-10*smooth(.62,1.15,b);
    const spin=pick(0,5),turn=pick(.84,1.42)*2*PI,tilt=pick(.53,1.42);
    const path=[],steps=low?10:17;
    for(let j=0;j<=steps;j++){
      const f=j/steps,t=f*turn;
      const x=radius*cos(t),y=radius*sin(t);
      path.push(p.clone().addScaledVector(n,5+(height-5)*sin(2.51*f)+y*sin(tilt))
        .addScaledVector(u,x+5*(f-.5)).addScaledVector(v,y*cos(tilt)+2*sin(spin+4*f)));
    }
    const r=edge?pick(2.3,3.8):pick(3.1,5.1);
    tube(path,r,{light:pick(.6,1.2),shine:.9,twist:pick(-1.2,1.2),taper:.11});
    if(!low&&i%2===0){
      const fly=path.map((point,k)=>point.clone().addScaledVector(n,r*.97)
        .addScaledVector(v,r*.77*cos(k*.48+spin)));
      tube(fly,.68,{sides:4,light:1.09,shine:.87,taper:.03});
    }
  }
}
