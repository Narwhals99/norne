// Crow uses the welded maker surface, region splitter and collar bridge from
// the Bugfolk build. The neutral shape is evaluated in bind-space millimetres.
const crowDown=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.59});
const crowHorn=new THREE.MeshStandardMaterial({color:0x3c393e,roughness:.38,vertexColors:true,side:THREE.DoubleSide});
const crowVane=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.52,metalness:.045});
function crowTone(g,bytes,bill=false){
  const v=atob(bytes),c=[];
  for(let i=0;i<v.length;i++){
    const x=v.charCodeAt(i)/96;
    if(bill)c.push(x*.92,x*.97,x);
    else c.push(x*.45,x*.46,x*.49);
  }
  g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));
}
function sculptCrow({verts,faces,sources},bones,female,low,rook=false,jay=false){
  const {sin,cos,exp,abs,atan2,min,max,hypot,PI}=Math;
  const S=smooth,G=(v,w)=>exp(-((v/w)**2)),blend=(a,b,t)=>a+(b-a)*t;
  const sk=sources.Torso.skeleton.bones, bone=n=>sk.findIndex(b=>b.name===n);
  const sh=bones.upperarm_l[0],el=bones.lowerarm_l[0],wr=bones.hand_l[0];
  const foot=bones.foot_l,knee=bones.calf_l,ank=foot[1],hip=bones.thigh_l;
  const dict=sources.Torso.morphTargetDictionary;
  const thin=3+3*dict.Thin, soft=3+3*dict.Soft;
  const digits=['thumb','index','middle','ring','pinky'];
  const segs=[];
  for(const name of digits){
    const joints=['01','02','03','04_leaf'].map(i=>bones[name+'_'+i+'_l']);
    for(let j=0;j<3;j++){
      const a=joints[j],b=joints[j+1],d=b.map((x,i)=>x-a[i]),l=hypot(...d);
      segs.push([a,d.map(v=>v/l),l]);
    }
  }
  const neutral=v=>[0,1,2].map(i=>v.p[i]+.35*v.p[thin+i]+.6*v.p[soft+i]);
  for(const v of verts){
    const [xx,y,z]=neutral(v),x=abs(xx),side=xx<0?-1:1;
    let X=x,Y=y,Z=z,value=.39,horn=0;
    const arm=S(sh-40,sh+54,x)*S(415,520,y);
    const torso=(1-arm)*S(-70,56,y);
    const az=atan2(x,z+21),front=S(.05,.56,cos(az));
    // A sloping shoulder mantle, convex breast and compact pelvic saddle.
    // Continuous radial displacement across clavicles and pelvis.
    const breast=G(y-515,147),waist=G(y-274,155),haunch=G(y-84,114);
    const neck=S(601,735,y)*G(x,115);
    const keel=G(x,49);
    X+=torso*x*(-.088*waist-.068*haunch-.039*breast+.135*neck);
    Z+=torso*((z+26)*(-.084*waist+.037*breast)+front*breast*(10+21*keel)
       +neck*(26+.22*(z+41))-11*G(y-623,90)*(1-front));
    Y+=torso*(18*neck-12*S(72,220,x)*G(y-659,93));
    if(female) Z+=torso*front*breast*(14*keel-22*G(x-87,51));
    value+=torso*(.09*breast-.09*waist+.08*front-.14*keel*G(y-632,93));
    if(arm>0){
      const f=(x-el)/(wr-el);
      const radial=atan2(y-608,z+(female?50:73));
      const ridge=cos(radial*4+.8*f);
      const upper=G(x-sh-52,115),mid=G(f-.42,.36);
      const k=arm*(.018*upper-.093*mid+.052*ridge*mid-.08*G(f-.93,.27));
      Y+=k*(y-610); Z+=k*(z+(female?51:75))-12*mid*arm;
      horn=arm*S(.65,.97,f);
      if(x>wr-70){
        // Ringed knuckles grow out of the original finger volumes.
        let dist=1e6,best;
        for(const [a,d,len] of segs){
          const r=[x-a[0],y-a[1],z-a[2]],u=max(0,min(len,r[0]*d[0]+r[1]*d[1]+r[2]*d[2]));
          const off=r.map((v,j)=>v-u*d[j]),l=hypot(...off);
          if(l<dist){dist=l;best=[u/len,off]}
        }
        const [u,off]=best,ridge=cos(u*4*PI),k=S(wr+16,wr+100,x)*G(dist-11,13);
        const lift=k*(.06+.071*ridge+.092*G(u,.19));
        X+=lift*off[0];Y+=lift*off[1];Z+=lift*off[2];
        value+=.15*k*ridge+.11*k;
      }
    }
    if(y<62){
      const thigh=S(60,-116,y),shin=S(knee[1]+23,knee[1]-150,y);
      X-=thigh*(x-hip[0])*.094;
      Z+=thigh*(30*G(y-knee[1],123)-17*G(y+153,147));
      const bend=S(-413,-604,y);
      if(shin){
        const axisZ=blend(knee[2]-16,foot[2]+10,S(-333,-750,y));
        const a=atan2(x-(foot[0]+10),z-axisZ);
        const face=cos(a),band=y/21.8+.095*face+.044*cos(a*3);
        const r=cos(PI*2*band),lip=((r+1)/2)**2;
        const line=S(-.54,.84,face);
        const tendon=G(abs(a)-2.46,.23);
        const radius=27+9.3*G(y+647,53)+3.7*G(y+797,55)+3.2*tendon+2.55*lip*(.37+.63*line);
        const x0=foot[0]+9*G(y+623,115);
        const z0=foot[2]-44*G(y+629,108)+62*S(-684,-866,y);
        X=blend(X,x0+radius*sin(a),bend);
        Z=blend(Z,z0+(radius+2.8)*face,bend);
        horn=S(-438,-527,y);
        value+=horn*(.035+.118*lip+.076*r+.065*line+.19*tendon);
        // Dampen weight morphs over the bony ankle, retaining the shared ring.
        for(let j=3;j<v.p.length;j++)v.p[j]*=1-.89*bend;
      }
    }
    const grain=cos(.12*x+.039*y-.056*z)*sin(.043*y+.09*z);
    const c=max(.064,value+.038*grain);
    v.color=[c*(.72+.28*horn),c*(.84+.054*horn),c*(.94-.27*horn)];
    const d=neutral(v);
    v.xyz=[side*X,Y,Z].map((q,j)=>q-d[j]+v.p[j]);
    if(jay)jayAnatomy(v,x,y,z,sh,el,wr,side);
    if(rook)rookAnatomy(v,x,y,z,sh,el,wr,side);
  }
  const V=(...a)=>new THREE.Vector3(...a);
  const vertex=(xyz,w,val,keratin=false)=>{
    const color=keratin?[val*.89,val*.84,val*.73]:[val,val*.92,val*.74];
    const id=verts.length;
    verts.push({xyz,p:xyz.concat(new Array(verts[0].p.length-3).fill(0)),w,color});
    return id;
  };
  // A parallel-transport frame gives the hooked ends a clean continuous arc.
  function sweep(key,fn,N,H,up){
    let prev=[],axis=up.clone();
    for(let j=0;j<=H;j++){
      const t=j/H,[p,r,h,w,bright,hard]=fn(t);
      const dir=fn(min(1,t+.0002))[0].sub(fn(max(0,t-.0002))[0]).normalize();
      const right=V().crossVectors(axis,dir).normalize();
      axis.crossVectors(dir,right).normalize();
      const row=[];
      for(let i=0;i<N;i++){
        const a=i*2*PI/N;
        const f=1+.038*cos(4*a)+.011*sin(9*a+3*t);
        const q=p.clone().addScaledVector(axis,h*f*cos(a)).addScaledVector(right,r*f*sin(a));
        const pigment=bright*(.79+.24*cos(a)+.12*cos(5*a+t));
        row.push(vertex(q.toArray(),w,pigment,hard));
      }
      if(j)for(let i=0;i<N;i++){
        const l=(i+1)%N;
        faces.push([prev[i],row[i],prev[l],key],[prev[l],row[i],row[l],key]);
      }
      if(j===0||j===H){
        const mid=vertex(p.toArray(),w,bright*.76,hard);
        for(let i=0;i<N;i++){
          const l=(i+1)%N;
          faces.push(j?[mid,row[l],row[i],key]:[mid,row[i],row[l],key]);
        }
      }
      prev=row;
    }
  }
  for(const side of [-1,1]){
    const s=side===1?'l':'r',S0=s.toUpperCase(),key='Foot_'+S0;
    const ball=bone('ball_'+s),fb=bone('foot_'+s);
    const ground=bones.root[1]-9;
    const cx=foot[0]*side, pad=foot[2]+110;
    // Replace the foot below the equipment cut. Recover the shared boundary
    // in mesh order, then loft the tarsus directly into the toe pad.
    const edges=new Map();
    let write=0;
    for(const tri of faces){
      if(tri[3]!==key){faces[write++]=tri;continue}
      for(let j=0;j<3;j++){
        const a=tri[j],b=tri[(j+1)%3];
        const pair=min(a,b)*verts.length+max(a,b);
        if(edges.has(pair))edges.delete(pair);else edges.set(pair,[a,b]);
      }
    }
    faces.length=write;
    const seam=new Map([...edges.values()]);
    let row=[seam.keys().next().value];
    while(row.length<seam.size && seam.get(row.at(-1))!==row[0])row.push(seam.get(row.at(-1)));
    if(row.length!==seam.size||row.length<6)throw Error('Crow ankle boundary '+key);
    const seamWeights=row.map(i=>verts[i].w);
    const n=row.length,center=row.map(i=>verts[i].xyz);
    const meanZ=center.reduce((r,p)=>r+p[2],0)/n;
    const a0=atan2(center[0][0]-cx,center[0][2]-meanZ);
    const turn=Math.sign(center.reduce((q,[x,y,z],i)=>{
      const v=center[(i+1)%n];return q+(z-meanZ)*(v[0]-cx)-(x-cx)*(v[2]-meanZ);
    },0));
    const steps=low?22:42;
    for(let j=1;j<=steps;j++){
      const t=j/steps,flatten=S(.68,1,t);
      const phase=t*7*2*PI,ridge=((1+cos(phase))*.5)**3;
      const next=[],unroll=S(0,.24,t);
      for(let i=0;i<n;i++){
        const a=a0+turn*i*2*PI/n;
        const radius=31-5*sin(PI*t)+1.76*ridge+17*G(t-.8,.14);
        const ry=radius*(1-.987*flatten);
        const lift=ground+(1-t)*(center[i][1]-ground);
        const dz=blend(meanZ,pad,S(.03,.84,t));
        const x=cx+ry*sin(a),z=dz+(ry+9*G(t-.78,.12))*cos(a);
        const q=[blend(center[i][0],x,unroll),lift,blend(center[i][2],z,unroll)];
        const val=.36+(.12+.13*cos(a))*(ridge+.51*cos(phase))+.075*cos(a*5);
        const f=S(0,.64,t),mix=new Map([[fb,f]]);
        for(let b=0;b<seamWeights[i].length;b+=2){
          const k=seamWeights[i][b];
          mix.set(k,(mix.get(k)||0)+(1-f)*seamWeights[i][b+1]);
        }
        const best=[...mix].sort((a,b)=>b[1]-a[1]).slice(0,4);
        const total=best.reduce((q,a)=>q+a[1],0);
        next.push(vertex(q,best.flatMap(([k,w])=>[k,w/total]),val));
      }
      for(let i=0;i<n;i++){
        const l=(i+1)%n;
        faces.push([row[i],row[l],next[i],key],[row[l],next[l],next[i],key]);
      }
      row=next;
    }
    for(let i=1;i<n-1;i++)faces.push([row[0],row[i],row[i+1],key]);
    // Three spreading digits plus a rear hallux. Bend weight is continuous
    // across the metatarsal pad, with the nails riding the terminal joint.
    for(const [angle,len,size,back] of [[.55,149,18,0],[-.54,136,17,0],[.014,177,20,0],[-2.94,112,16,1]]){
      const dir=V(side*sin(angle),0,cos(angle));
      const root=V(cx,ground+24,pad);
      const at=t=>root.clone().addScaledVector(dir,len*t);
      const wt=t=>{const b=back?0:S(.1,.68,t);return [fb,1-b,ball,b]};
      sweep(key,t=>{
        const p=at(t),k=cos(2*PI*(t*3.45-.32));
        const tile=cos(2*PI*(t*10-.17));
        const r=size*(1.15-.45*t+.109*k+.053*tile+.27*G(t-.89,.081));
        p.y=ground+size*(1.15-.27*t+.095*k)+7.4*G(t-.41,.26)+3.1*G(t-.87,.104);
        return [p,r,min(r*.97,p.y-ground-.35),wt(t),.44+.15*tile+.078*k];
      },low?10:16,low?26:61,V(0,1,0));
      const start=at(.925);start.y=ground+size*1.05;
      sweep(key,t=>{
        const p=start.clone().addScaledVector(dir,size*2.8*t);
        p.y+=size*(1.65*t-2.69*t*t);
        const r=size*(.68*(1-t)**.83+.013);
        return [p,r*.88,r,wt(1),.19+.125*t+.08*G(t-.12,.08),true];
      },low?9:14,low?9:21,V(0,1,0));
    }
    for(const digit of digits){
      const b=digit+'_03_'+s, p0=V(...bones[b]), p1=V(...bones[digit+'_04_leaf_'+s]);
      const d=p1.clone().sub(p0).normalize(), thumb=digit==='thumb';
      const lift=thumb?V(0,.45,-.87):V(0,1,0);
      const len=(thumb?42:digit==='pinky'?38:48)*(female?.92:1);
      const root=p1.addScaledVector(d,-13).addScaledVector(lift,3);
      sweep('Hand_'+S0,t=>{
        const p=root.clone().addScaledVector(d,len*t).addScaledVector(lift,len*(.18*t-.57*t*t*t));
        const r=(thumb?9.7:8.5)*((1-t)**.74+.018);
        return [p,r,r*.84,[bone(b),1],.16+.195*t+.16*G(t-.16,.061),true];
      },low?7:12,low?7:16,lift);
    }
  }
}
