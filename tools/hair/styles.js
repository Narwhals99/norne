// Part, temple and fringe guides are in mm relative to the head frame.
// A short cut hugs the occiput. Longer layers S-curve out over the collar.
function groomGuides({shag,lock,pick,sample,border}){
  const {sin,cos,PI}=Math;
  for(const s of [-1,1]){
    for(let layer=0;layer<3;layer++){
      const count=[14,18,17][layer],temple=shag?.98:1.13;
      for(let i=0;i<count;i++){
        const a=temple+(PI-temple)*(i+pick(-.38,.38))/(count-1);
        const rear=smooth(1.55,2.18,a);
        const sweep=(shag?.13:.22)*(1-smooth(1.52,3.2,a));
        const start=[.85,.38,.22][layer]+pick(-.14,.13);
        const height=layer*(shag?7:4)+pick(2,6);
        const end=border(a)+(shag?.14:.022)+pick(-.04,.06);
        const bend=pick(-.18,.17),path=[];
        const length=shag?(pick(31,53)+rear*26-layer*pick(17,28)):pick(0,6)-layer*11;
        const curl=shag?pick(11,27):pick(0,4);
        for(let j=0;j<=6;j++){
          const f=j/6;
          const theta=s*(a-sweep*(1-f)+bend*sin(f*7.5)+rear*(shag?.12:.075)*cos(f*8+i*.9));
          const p=sample(theta,start+(end-start)*f,
            height*sin(.34+2.37*f)+(shag?4:1)+layer*2*sin(9*f+i));
          const drop=smooth(.58,1,f);
          const flare=curl*drop*drop*(1-.41*rear);
          p.y-=length*drop;p.x+=s*flare*sin(a-.23);p.z+=flare*cos(a);
          if(shag&&rear>0){
            p.z-=rear*(9*drop+layer*5*sin(11*f+i));
            p.x+=s*drop*8*sin(i+layer);
          }
          path.push(p);
        }
        lock(path,[16,13,9][layer]*pick(.81,1.26),[6,6,4][layer]*pick(.72,1.26),
          {under:layer<2,root:.28,light:[.57,.81,1.08][layer],fly:layer+1,twist:pick(-.83,.87),fall:pick(.37,.6)});
      }
    }
    for(let j=0;j<7;j++){
      const z=12+j*5;
      lock([[s*52,106,z+14],[s*73,88,z+5],[s*77,62,z],[s*75,45,z-6],
        [s*73,pick(shag?6:30,46),z-5]],pick(3,8),3,{fall:.41,light:.73,fly:2});
    }
  }

  // Repeated guides fan away from the part line toward the temples.
  for(const s of [-1,1]){
    const long=!shag&&s<0;
    for(let i=0;i<18;i++){
      const f=(shag||s<0)?i/17:.15+.85*i/17,d=sin(f*PI),z=80-131*f;
      const x=(shag?6:23)+s*pick(-3,3)-f*12;
      const h=151-46*Math.pow(1-f,4)-13*f*f;
      const lift=(long?24:shag?16:9)+pick(-5,5)-17*f*f;
      const drop=shag?pick(9,36):pick(1,14);
      const side=shag?pick(9,19):long?10:3;
      const path=[
        [x,h-16,z-9],
        [x+s*7,h+lift+6,z+8-f*9],
        [s*(long?7:39),h+lift+12-d*5,z+19-14*f],
        [s*53,h+lift-3,z+12-11*f],
        [s*(73+side*.57-16*f*f),h-22-drop*.45,z-5],
        [s*(81+side*.66-26*f*f),h-37-drop-14*f,z-25+pick(-6,5)],
        [s*(78+side-44*f*f),h-34-drop-39*f+pick(-8,6),z-48]];
      lock(path,pick(10,16),pick(5,9),{light:pick(.84,1.16),fly:4,twist:pick(-.29,.48),fall:.45});
    }
  }

  // Smaller overlapping ribbons gather around each sculpted leading lock.
  function wave(path,w,d,num=3){
    const [x,y,z]=path[0];
    path=[[x,y-6,z-19],...path];
    lock(path,w,d,{fly:7,fall:.54,root:.15});
    for(let j=0;j<num;j++){
      const shift=(j%2?1:-1)*pick(.29,.92)*w;
      const p=path.map(([x,y,z],k)=>{
        const f=k/(path.length-1);
        return [x+shift*cos(f*2.2)+pick(-2,2),y+shift*sin(f*2.2)+pick(-2,4),
          z+pick(1,5)+f*f*pick(-7,8)];
      });
      lock(p,w*pick(.19,.46),d*.56,{fly:3,light:pick(.91,1.25),twist:pick(-.59,.59),fall:pick(.43,.7)});
    }
  }
  for(const s of [-1,1]){
    for(let i=0;i<12;i++){
      const f=i/11,y=148-f*34,z=55-115*f;
      const x=s*(shag?88:81);
      const flip=shag?pick(8,17):pick(2,6);
      const fall=shag?pick(39,65):pick(21,37);
      const r=1-.54*f*f;
      lock([[s*32,y-8,z],[s*56,y+pick(-1,9),z+12],[x*.92*r,y-13,z+9],
        [x*r,y-fall,z-10],[x*r+s*flip*.42,y-fall-11,z-31],
        [x*r+s*(flip-10),y-fall+pick(-13,3),z-52]],pick(6,13),pick(4,7),
        {light:pick(.8,1.25),fly:4,fall:.49,twist:pick(-.7,.7)});
    }
    if(shag){
      for(let j=0;j<16;j++){
        const a=1.74+j*.092,dx=s*sin(a),dz=cos(a);
        const side=sin(a),end=pick(-41,32)-25*(1-side),w=pick(-16,16);
        const layers=[[128,57,77],[110,82,105],[81,94,124],[57,96,123],
          [26+end*.47,86,112],[end+14,82,107],[end,97,124]];
        const guide=layers.map(([y,x,z],i)=>[dx*x+cos(a)*w*sin(i*1.5),y,dz*z+side*w*cos(i*1.25)]);
        lock(guide,pick(7,16),pick(5,9),{fly:4,twist:pick(-1,1),fall:.41,light:pick(.85,1.2)});
      }
    }
  }
  if(!shag){
    // Graduated baby hairs at the exposed front. Each guide starts inside
    // the forehead and merges with one of the two sides of the part.
    for(let i=0;i<43;i++){
      const a=-.58+1.46*i/42;
      const root=sample(a,border(a)+pick(-.012,.018),-5);
      const k=a>.36?1:-1;
      const path=[root,sample(a+.014*k,border(a)-.062,3),sample(a+.075*k,.9,13),
        sample(a+.18*k,.75,18),sample(a+.37*k,.57,12)];
      lock(path,pick(3,6),pick(1,3),{root:.49,fall:.46,light:.58,fly:2});
    }
    wave([[20,118,76],[17,151,96],[-9,160,105],[-40,138,106],[-58,107,100],[-81,89,80],[-98,99,48]],12,6);
    wave([[19,132,52],[8,162,71],[-17,168,85],[-45,150,97],[-65,129,90],[-89,121,68],[-99,131,45]],11,6);
    wave([[28,113,72],[41,133,84],[64,132,70],[82,111,48],[90,94,19],[88,88,-7],[79,95,-29]],14,7);
    wave([[8,108,84],[0,117,104],[-22,116,107],[-43,99,96],[-59,69,84],[-77,60,66]],11,6);
    wave([[31,112,74],[42,117,86],[58,113,81],[72,89,59],[78,66,22]],10,5);
    wave([[32,112,71],[50,124,77],[69,119,62],[80,97,43],[83,75,20],[79,65,-10]],14,7);
    wave([[37,113,71],[54,134,70],[77,126,48],[85,105,22],[84,94,-12],[75,96,-45]],10,5);
    wave([[12,109,83],[4,119,108],[-19,122,110],[-42,102,98],[-56,77,91],[-72,64,68],[-86,71,45]],15,8);
    wave([[23,110,79],[16,136,101],[-8,145,110],[-32,128,109],[-54,91,98],[-74,77,72],[-91,86,40]],17,9,4);
    wave([[29,114,76],[29,144,88],[7,160,97],[-22,151,102],[-50,121,101],[-71,101,78],[-89,102,47],[-92,113,25]],15,8);
    wave([[30,116,67],[26,153,77],[0,167,80],[-31,157,90],[-59,129,82],[-81,118,60],[-94,127,31]],11,6);
    wave([[-23,123,85],[-46,92,98],[-68,66,77],[-82,60,51],[-91,67,28]],9,4);
  }else{
    for(const s of [-1,1]){
      const mirror=path=>path.map(([x,y,z])=>[s*x,y+(s<0?-6:0),z]);
      wave(mirror([[20,132,62],[55,128,81],[72,97,66],[78,63,55],[87,46,31],[103,54,9]]),17,9);
      wave(mirror([[10,139,64],[44,151,81],[65,125,86],[76,93,70],[93,79,44],[104,88,23]]),13,7);
      wave(mirror([[41,113,66],[65,89,74],[75,53,57],[83,27,35],[94,25,14]]),10,6);
    }
    wave([[7,114,79],[-9,135,102],[-21,103,114],[-40,79,110],[-65,72,97],[-85,84,72]],16,7);
    wave([[7,130,72],[-12,150,98],[-33,128,111],[-50,98,105],[-72,83,92],[-97,93,62]],15,8);
    wave([[5,142,58],[-21,159,83],[-47,140,98],[-68,109,86],[-89,102,67],[-98,117,42]],11,7);
    wave([[9,132,69],[28,150,95],[47,128,107],[55,92,100],[68,69,88],[88,66,64],[98,77,44]],16,8);
    wave([[6,121,81],[16,128,106],[35,105,109],[54,76,96],[76,62,83]],10,5);
    wave([[-3,120,68],[4,126,105],[1,103,111],[-13,84,112],[-42,72,102]],13,6,2);
    wave([[4,131,78],[14,137,106],[17,109,117],[10,80,119],[-5,60,116]],11,6,2);
    wave([[8,134,69],[-3,148,101],[-13,135,119],[-23,109,122],[-47,92,113],[-78,96,97],[-94,110,73]],9,5);
    wave([[-12,131,82],[-22,102,111],[-35,79,115],[-51,67,108],[-66,66,97]],6,4,1);
  }
  // The top layer eases from the crown into the back instead of ending
  // along a horizontal ledge. Stagger the bends and lengths at the nape.
  for(let i=0;i<26;i++){
    const a=1.72+i*.113+pick(-.04,.04),s=sin(a),c=cos(a);
    const skew=pick(-11,11),j=pick(-5,6),l=shag?pick(4,46):pick(16,46);
    const r=shag?9:0;
    const path=[[11+s*10,140,0],[7+s*36,155+j,c*50],[s*(62+r)+skew*.6,141+j,c*(83+r)],
      [s*(78+r)+skew*.46,119+j,c*(106+r)],[s*(86+r)-skew*.32,87+j,c*(121+r)],
      [s*(82+r)-skew*.66,56+j+l*.3,c*(118+r)],[s*(73+r)+skew*.39,l,c*(106+r)]];
    if(shag)path.push([s*99+skew,l-11,c*127]);
    lock(path,pick(6,13),pick(3,7),{light:pick(.87,1.24),fly:4,twist:pick(-.7,.7),fall:.44});
  }
  if(shag){
    for(const s of [-1,1]){
      const mirror=path=>path.map(([x,y,z])=>[s*x,y+(s<0?-6:0),z]);
      wave(mirror([[26,148,43],[61,149,73],[76,126,83],[85,96,71],[101,87,40],[113,98,18]]),10,5,2);
      wave(mirror([[54,104,55],[72,91,70],[78,65,70],[90,45,51],[107,45,31]]),11,6,2);
      wave(mirror([[61,86,35],[76,78,52],[80,51,49],[77,27,43],[82,11,32]]),9,4,1);
      wave(mirror([[71,91,-14],[92,81,-26],[94,46,-42],[88,15,-51],[92,-7,-50],[101,-21,-39]]),12,7,2);
      wave(mirror([[58,95,-39],[80,72,-65],[86,42,-67],[77,14,-73],[79,-16,-69],[88,-43,-56]]),12,5,2);
    }
  }else{
    wave([[20,118,75],[14,151,92],[-11,159,109],[-41,136,112],[-55,101,105],[-72,82,86],[-91,83,61],[-101,96,39]],10,5,2);
    wave([[31,109,71],[52,128,83],[72,120,73],[83,99,56],[89,82,27],[86,79,-6]],9,4,2);
    wave([[34,118,65],[44,136,84],[64,136,79],[80,119,64],[87,99,43],[85,80,17],[79,71,-9]],12,5,3);
    wave([[6,113,84],[-5,127,106],[-31,116,108],[-47,87,105],[-66,64,87],[-83,62,64],[-92,72,44]],8,4,2);
    wave([[23,110,69],[32,127,88],[51,133,92],[70,120,78],[81,99,59],[86,76,33],[82,62,13]],11,6,3);
    wave([[28,110,72],[37,121,90],[57,118,86],[71,103,72],[80,79,52],[80,60,28]],8,4,2);
    wave([[14,105,78],[8,122,101],[-12,133,112],[-36,118,115],[-51,87,105],[-72,65,84],[-91,74,53]],7,4,2);
    wave([[25,111,72],[44,119,86],[65,107,82],[76,85,66],[78,62,43],[76,50,23]],8,4,2);
    wave([[25,114,72],[46,128,92],[68,116,84],[84,92,63],[87,74,37],[81,63,10]],9,5,2);
    wave([[-6,101,83],[-11,111,101],[-29,108,106],[-44,94,100],[-58,71,91],[-79,60,63]],8,4,2);
    // A few finer locks separate from the roll along the lower edge.
    wave([[25,109,72],[36,118,91],[55,110,90],[67,91,75],[74,76,63],[80,62,42]],5,3,1);
    wave([[8,104,80],[4,114,105],[-16,120,112],[-35,106,110],[-53,77,104],[-70,60,88],[-86,66,65]],4,3,1);
    for(let i=0;i<54;i++){
      const a=pick(-.45,.84),k=a<.34?-1:1,b=border(a);
      lock([sample(a,b+pick(.015,.05),-2.7),sample(a+.02*k,b-.01,2),
        sample(a+.05*k,b-.09,8),sample(a+.11*k,b-.19,14),sample(a+.19*k,b-.29,11)],
        pick(.42,.84),.5,{root:.08,fly:1,light:pick(.49,.87)});
    }
  }
}
