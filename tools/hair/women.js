// Settings > Graphics > Hair detail limits detail: the app opens the maker
// with it in the address, which the maker reads into GFX.hair (tools/gfx).
// Without it, Fine (High). An explicit phone body can always step down.
// Keep the part, silhouette and braiding at every level.
function portraitHairDetail(B){
  const limit=typeof GFX==='object'&&Number.isFinite(GFX.hair)?Math.max(0,Math.min(3,Math.round(GFX.hair))):2;
  return Math.min(B.lod?1:3,limit);
}

function womensGuides(g){
  const {waves,lock,pick}=g;
  const {sin,PI}=Math;
  const part=1;
  if(!waves)return shieldBraid(g);
  // The roots fan out from a part that narrows towards the crown.
  for(const s of [-1,1]){
    for(let j=0;j<16;j++){
      const f=j/15,z=84-136*f,d=sin(PI*f),x=part*(1-f);
      const base=149-47*Math.pow(1-f,4)-15*f*f;
      const h=pick(-3,3),sweep=3;
      const path=[
        [x+s*2,base-11,z-5],[x+s*10,base+8+h+sweep,z+9-10*f],
        [s*39+x*.46,base+13+h+sweep-3*d,z+15-25*f],
        [s*62,base+1+h+sweep-11*d,z+12-29*f],
        [s*(73+sweep-17*f*f),base-19+h-10*d,z-5-27*f],
        [s*(74+sweep-35*f*f),base-39+h-13*d,z-27-20*f]];
      path.push([s*(81-47*f*f),base-77,z-38-18*f],[s*(78-48*f*f),base-125,z-39-18*f]);
      lock(path,pick(10,15),pick(4,7),{root:.28,light:pick(.76,1.09),fly:3,fall:.53,twist:pick(-.34,.32)});
    }
  }
  riverWaves(g);
  crownFall(g);
  finishWaves(g);
}

// Overlap the swept sections at the back of the part. Guides continue to
// the hem on the long cut, or tuck underneath the plait on the updo.
function crownFall({waves,lock,pick,vec}){
  const {sin,cos,PI}=Math;
  for(let j=0;j<25;j++){
    const a=(j-12)*.111,side=sin(a),back=cos(a),h=pick(-3,4),d=waves?6:0;
    const path=[[(waves?4:14)+side*12,143,33],[side*39+7,154+d+h,26],
      [side*61,153-18*side*side+h+d,-back*43],
      [side*78,126-14*side*side+h+d,-back*88],
      [side*85,90+h,-back*114]];
    if(waves){
      const phase=pick(-.28,.28)+a*5.9;
      const end=pick(231,302);
      for(let k=0;k<=11;k++){
        const y=53-(53+end)*k/11,w=smooth(6,115,-y),theta=phase+1.14*k;
        path.push([side*(91+w*19)+sin(theta)*(8+6*w),y,
          -back*111-w*(30+23*Math.abs(side))+cos(theta)*(8+5*w)]);
      }
    }else{
      path.push([side*78,64+h,-back*111],[side*58,42+h,-back*83]);
    }
    lock(path,pick(9,15),pick(4,7),{root:.18,fall:waves?.73:.75,light:pick(.84,1.14),fly:3});
  }
}

function riverWaves({lock,pick,vec,sample}){
  const {PI,sin,cos}=Math;
  // Each curl follows a shared bend. A second, thinner ribbon follows the
  // outside of the curve, gradually separating towards the tapered ends.
  function group(s,path,num,w,d,light,spread){
    const phase=pick(0,2*PI);
    for(let j=0;j<num;j++){
      const offset=(j/(num-1)-.5)*spread,height=pick(-21,20),sway=pick(-9,10);
      const p=path.map(([x,y,z],k)=>{
        const t=k/(path.length-1),angle=phase+t*9+j*.52;
        const fan=smooth(0,.32,t),loose=smooth(.3,1,t);
        return vec(s*(x+fan*offset+sin(angle)*loose*9+sway*t*.6)+pick(-1.5,1.5),
          y+height*loose+pick(-2,2),z+cos(angle)*loose*11+offset*.65+pick(-2,2));
      });
      const small=j%3===1;
      lock(p,small?w*.5:w*pick(.8,1.17),small?d*.72:d,{
        root:.23,fall:pick(.6,.8),light:light*pick(.82,1.16),fly:small?2:4,twist:pick(-.5,.5)});
    }
  }
  for(const s of [-1,1]){
    for(let j=0;j<18;j++){
      const a=1.44+(PI-1.44)*j/17;
      const x=sin(a),z=cos(a),end=pick(232,294),phase=a*5+s*.5;
      const p=[sample(s*a,.36,0),sample(s*a,.82,10),sample(s*a,1.35,11)];
      for(let i=0;i<=10;i++){
        const y=45-(end+45)*i/10,r=phase+1.19*i,w=smooth(20,150,-y);
        p.push(vec(s*(x*(85+w*26)+12*sin(r)),y,z*113-w*(26+38*x)+12*cos(r)));
      }
      lock(p,pick(14,20),8,{root:.49,light:.64,under:true,fall:.76});
    }
    // Under the two curtains, shorter bends join the crown at the ear.
    for(let i=0;i<16;i++){
      const f=i/15,z=66-78*f,h=pick(-3,3);
      const p=[[s*5,119,52-51*f],[s*39,143+h,z+4],[s*70,112+h,z+7],
        [s*81,72,z+11],[s*83,20,z+5],[s*72,-31,z+11]];
      for(let k=0;k<8;k++){
        const y=-58-k*27,w=smooth(10,170,-y),r=f*4+k*1.39;
        p.push([s*(74+21*f+9*sin(r)),y,z+7+w*(41+28*f)+9*cos(r)]);
      }
      lock(p,pick(13,19),7,{root:.38,light:.63,under:true,fall:.75});
    }
    group(s,[[5,130,-4],[42,157,-13],[73,130,-19],[90,94,-25],[96,48,-26],
      [91,6,-36],[100,-31,-65],[111,-72,-87],[104,-115,-100],[84,-154,-112],
      [105,-190,-126],[110,-230,-103],[93,-267,-116]],7,13,7,.95,18);
    group(s,[[3,133,42],[32,158,45],[64,141,42],[86,103,28],[96,55,13],[89,19,19],
      [78,-17,34],[82,-52,59],[98,-85,81],[107,-112,105],[106,-144,111],[88,-182,110],
      [92,-216,121],[117,-245,131],[101,-276,142]],7,14,7,.9,18);
    group(s,[[2,117,68],[28,154,78],[55,141,76],[76,113,65],[93,72,57],[96,36,57],
      [87,4,58],[82,-37,75],[102,-72,85],[126,-108,99],[124,-133,109],
      [101,-167,119],[94,-202,136],[108,-234,144],[112,-260,130],[99,-280,130]],6,11,7,1.03,15);
    group(s,[[2,114,77],[11,139,92],[35,140,96],[55,112,96],[77,78,82],[94,49,77],
      [96,29,65],[85,3,61],[78,-31,70],[82,-57,89],[103,-89,102],[105,-120,118],
      [85,-160,123],[72,-192,139],[83,-228,153],[96,-248,141],[82,-276,130]],5,11,7,1.04,10);
    group(s,[[1,105,80],[9,125,99],[24,129,107],[44,100,108],[61,72,102],[83,46,91],
      [88,25,81],[79,-4,72],[69,-35,80],[72,-61,101],[91,-95,117],[91,-122,126],
      [73,-166,135],[72,-191,142],[91,-218,143],[88,-252,132]],4,9,5,1.11,7);
    group(s,[[4,120,71],[16,147,85],[38,140,99],[63,99,98],[81,74,91],[99,51,77],
      [106,20,55],[97,-6,54],[85,-32,61],[89,-53,77],[107,-83,102],[116,-107,112],
      [105,-140,114],[92,-177,130],[101,-206,156],[113,-229,155],[105,-256,150]],3,6,4,1.14,4);
  }
}

function finishWaves({lock,pick}){
  const {sin,cos}=Math;
  // Soft, open waves across the back. Offset the crests vertically to
  // break up the reflection without breaking the line of each lock.
  for(let j=0;j<22;j++){
    const a=(j-10.5)*.119,x=sin(a),back=cos(a);
    const wave=sin(3*a)*.91+pick(-.18,.18),end=pick(244,309);
    const path=[[x*12,142,24],[x*40,162-10*x*x,6],[x*70,151-22*x*x,-back*53],
      [x*90,114,-back*96],[x*101,73,-back*122]];
    for(let k=0;k<=11;k++){
      const y=42-(42+end)*k/11,w=smooth(16,135,-y);
      const theta=wave+1.12*k;
      path.push([x*(104+23*w)+sin(theta)*(10+10*w),y,
        -back*130-w*(33+29*Math.abs(x))+cos(theta)*10+pick(-2,2)]);
    }
    lock(path,pick(8,14),pick(4,7),{root:.13,light:pick(.87,1.11),fall:.69,fly:3,twist:pick(-.5,.5)});
  }
  for(const s of [-1,1]){
    for(let j=0;j<9;j++){
      const f=j/8,z=15*f,offset=pick(-2,2);
      const path=[[s*2,105,78-z],[s*8,117+18*f,94-z],[s*27,119+25*f,101-z],
        [s*46,99+23*f,97-z],[s*65,74+19*f,87-z],[s*80,50+17*f,71-z],
        [s*83,21,57-z],[s*71,-15,57-z],[s*68,-54,72-z],[s*80,-88,80-z]];
      lock(path,pick(7,12),pick(4,6),{root:.18,light:pick(.82,1),fly:2,twist:offset*.15});
    }
    for(let i=0;i<5;i++){
      const d=i*4;
      lock([[s*3,112,75-d],[s*10,138+d,99-d],[s*32,144+d*.76,105-d],
        [s*60,110+d*.66,101-d],[s*83,78,95-d],[s*100,43,79-d],
        [s*99,20,64-d],[s*88,-14,59-d],[s*82,-38,76-d],[s*91,-67,98-d],
        [s*106,-101,117-d],[s*101,-131,129-d],[s*84,-159,137-d],
        [s*80,-191,145-d],[s*96,-228,152-d],[s*88,-263,141-d]],
        pick(5,9),pick(3,5),{root:.17,light:pick(.87,1.16),fly:4,fall:.64});
    }
  }
}

function shieldBraid(g){
  const {lock,pick,sample}=g;
  const {PI,sin,cos}=Math;
  // Draw the crown back under the plait. Steer the front roots across
  // the forehead, and the rear roots into the centre of the nape.
  for(const s of [-1,1]){
    for(let j=0;j<21;j++){
      const f=j/20,z=82-129*f,part=21-16*f,h=147-44*Math.pow(1-f,4)-10*f*f;
      const rise=pick(-2,3);
      const path=[[part+s,h-9,z-5],[part+s*9,h+4+rise,z+7-f*10],
        [s*(31-15*f)+part*.72,h+8+rise,z+12-22*f],
        [s*(56-26*f*f),h-3+rise,z+6-38*f],
        [s*(71-43*f*f),h-15-7*f,z-12-39*f],
        [s*(78-61*f*f),h-36,z-35-23*f],
        [s*(75-63*f*f),h-51,z-66+5*f],
        [s*(66-58*f*f),h-69,z-86+28*f]];
      lock(path,pick(9,14),pick(3.5,6),{light:pick(.85,1.13),root:.23,fly:3,fall:.56});
    }
  }
  // Gather from the nape up into the plait. The ears remain exposed.
  for(const s of [-1,1]){
    for(let j=0;j<22;j++){
      const a=1.04+(PI-1.04)*j/21,side=sin(a);
      const b=1.39+.7*smooth(1.68,2.55,a);
      const path=[sample(s*a,b,-3),sample(s*a,b-.18,6),sample(s*(a+.11*side),b-.42,9),
        sample(s*(a+.21*side),b-.65,12),sample(s*(a+.29*side),b-.92,8)];
      lock(path,pick(7,12),pick(3,6),{fly:2,root:.29,fall:.58,light:pick(.64,.91)});
    }
    for(let j=0;j<10;j++){
      const f=j/9,d=pick(-3,3),long=s<0;
      const path=[[21,107+27*f,69-16*f],[21+s*10,111+25*f,89-13*f],
        [s*(long?21:51),105+25*f,(long?99:80)-12*f],[s*64,85+21*f,69-10*f],
        [s*75,73+17*f,40-7*f],[s*76,64+13*f,4],[s*64,64+12*f,-37],
        [s*47,53+d,-85],[s*21,49+d,-103]];
      lock(path,pick(6,11),pick(3,6),{root:.18,fall:.51,light:pick(.8,1.18),fly:4});
    }
    for(let j=0;j<4;j++){
      const b=pick(-2,2),y=pick(-8,12);
      lock([[s*61,91,45],[s*73,64,43+b],[s*74,31,38+b],[s*68,4,41+b],
        [s*71,-22,52+b],[s*67,-48+y,45+b],[s*63,-66+y,48+b]],
        j===0?2.3:.84,1.1,{fly:2,fall:.36,light:pick(.81,1.2)});
    }
  }
  crownFall(g);
  for(const s of [-1,1]){
    const sign=s<0?1:-1;
    for(let j=0;j<6;j++){
      const d=j*1.4;
      lock([[20,104,75],[20+12*s,112+d,92-d],[s*39,101+d,94+sign*6-d*.5],
        [s*61,84+d,79-d*.4],[s*75,70+d,51],[s*80,68+d,15],[s*77,78,-14],
        [s*67,88,-40]],pick(4,8),pick(2,4),{light:pick(.82,1.12),fly:3,root:.12,fall:.51});
    }
  }
  for(const s of [-1,1]){
    const long=s<0;
    for(let j=0;j<5;j++){
      const delta=j*2.4;
      lock([[20,105+delta,71],[20+s*8,111+delta,92],[s*(long?11:44),106+delta,long?103:90],
        [s*58,88+delta,84],[s*73,74+delta,57],[s*79,65+delta,21],[s*76,69,-14],[s*66,77,-39]],
        pick(4,8),pick(2,4),{root:.1,light:pick(.91,1.15),fly:3,fall:.45});
    }
    lock([[s*67,95,36],[s*76,66,42],[s*77,41,31],[s*73,14,26],
      [s*73,-9,34],[s*66,-31,38],[s*61,-49,32]],1.55,1,{fall:.39,fly:2});
  }
  // A thin edge of new growth softens the part and both temples.
  for(let j=0;j<54;j++){
    const a=(j-27)/36,b=1.027+.01*cos(a*7)+.13*smooth(.52,.8,Math.abs(a));
    const s=a>.26?1:-1;
    lock([sample(a,b+.025,-2),sample(a+s*.035,b-.012,3),
      sample(a+s*.11,b-.06,6),sample(a+s*.31,b-.09,8),sample(a+s*.5,b-.13,5)],
      pick(.8,1.7),.85,{root:.1,fly:1,light:pick(.64,.94),fall:.43});
  }
  crownPlait(g);
}

// Three continuous bundles weave over and under one another on a closed
// path. The doubled depth frequency makes alternate crossings swap order.
function crownPlait({detail,vertex,count,join,vec,radial}){
  const {PI,sin,cos}=Math,tau=2*PI;
  const route=[[0,165,44],[45,155,39],[78,124,29],[87,98,9],[84,87,-32],
    [72,76,-77],[41,62,-108],[0,52,-118],[-41,62,-108],[-72,76,-77],
    [-84,87,-32],[-87,98,9],[-78,124,29],[-45,155,39]];
  const curve=new THREE.CatmullRomCurve3(route.map(p=>vec(...p)),true);
  const cycles=6,steps=[96,144,216,288][detail],sides=[5,6,9,12][detail];
  for(let strand=0;strand<3;strand++){
    const nodes=[];
    for(let i=0;i<steps;i++){
      const f=i/steps,p=curve.getPointAt(f),t=curve.getTangentAt(f);
      const width=vec().crossVectors(t,radial(p)).normalize();
      const n=vec().crossVectors(width,t).normalize();
      const phase=cycles*tau*f+strand*tau/3;
      const centre=p.clone().addScaledVector(width,13.6*sin(phase)).addScaledVector(n,7.95*sin(2*phase));
      nodes.push({centre,n,phase});
    }
    for(let i=0;i<=steps;i++){
      const {centre,n,phase}=nodes[i%steps],base=count();
      const t=nodes[(i+1)%steps].centre.clone().sub(nodes[(i+steps-1)%steps].centre).normalize();
      const x=vec().crossVectors(t,n).normalize(),y=vec().crossVectors(x,t).normalize();
      const radius=9.25+.64*cos(2*phase);
      for(let k=0;k<=sides;k++){
        const u=k/sides,angle=tau*u+.21*sin(phase);
        const normal=x.clone().multiplyScalar(cos(angle)).addScaledVector(y,sin(angle)).normalize();
        const point=centre.clone().addScaledVector(normal,radius*(1+.06*sin(3*angle+phase)));
        const shade=(.93+.24*sin(2*phase))*(.93+.29*sin(angle));
        vertex(point,normal,t,0,i/steps,strand*.29+.42*u,shade,(strand-1)*.07,1.16);
      }
      if(i)join(base-sides-1,sides);
    }
  }
}
