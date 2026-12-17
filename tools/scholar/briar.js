// Briar Mantle. Keep the fitted mail shirt, hose and boots from a fresh
// copy of the Man-at-arms pattern. All of the outer layers are cut here.
function briarDefinition(){
  const base=outfitDef('manatarms'),pieces={};
  for(const tag of ['male','female']){
    pieces[tag]=base.pieces[tag].filter(p=>['Hauberk','Trousers','Boots'].includes(p.id)).map(p=>({...p,meshes:[...p.meshes]}));
    for(const [id,title,needs] of [['Tunic','Tunic',['Hauberk']],['Cape','Cloak',[]],['Cowl','Cowl',[]],
      ['Canopy','Hood',['Cowl']],['Bracers','Bracers',['Hauberk']],['Belt','Belt',['Hauberk']],['Pouch','Satchel',['Belt','Hauberk']]])
      pieces[tag].push({id,title,needs,meshes:['Briar_'+id],hides:[]});
  }
  const styles=[
    ['Moss','#535936','#454828','#8c7345','#b59860','#693f27','#3f261d'],
    ['Rowan','#833736','#50212b','#ac6c42','#edb76e','#61382a','#361e19'],
    ['Storm','#385469','#243544','#628799','#d3ceab','#523533','#31222a']
  ].map(([title,Leaf,Pine,Edge,Gold,Hide,Bark])=>({title,colors:{
    Leaf,Pine,Edge,Gold,Hide,Bark,Mail:'#796e5d',Trousers:'#39322e',Sole:'#241a17',Lining:'#221e1b'
  }}));
  return {id:'briar',title:'Briar Mantle',files:base.files,pieces,styles:{male:styles,female:styles}};
}
ASSETS.outfits.push(briarDefinition());

const briarMaps=new Map();
function briarMap(kind,detail){
  const size=detail>1?256:128,key=kind+size;
  if(briarMaps.has(key))return briarMaps.get(key);
  const c=document.createElement('canvas');c.width=c.height=size;
  const g=c.getContext('2d');g.scale(size/256,size/256);
  const line=(a,b,x,y,w,col)=>{g.strokeStyle=col;g.lineWidth=w;g.beginPath();g.moveTo(a,b);g.lineTo(x,y);g.stroke();};
  let seed=491;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  g.fillStyle=kind==='mail'?'#392f2a':'#cecbc0';g.fillRect(0,0,256,256);
  if(kind==='mail'){
    for(let j=-1;j<18;j++)for(let i=-1;i<9;i++){
      const x=i*32+(j%2)*16,y=j*16;
      for(const [ink,w,d] of [['#151619',9,2],['#aaaba5',5,0],['#f9edcd',2,-2]]){
        g.strokeStyle=ink;g.lineWidth=w;g.beginPath();g.ellipse(x,y+d,13,10,j%2?.36:-.36,0,Math.PI*2);g.stroke();
      }
    }
  }else{
    for(let i=0;i<256;i+=3)line(i,0,i,256,1,'#ffffff26');
    for(let i=0;i<5400;i++){
      const x=rand()*256,y=rand()*256;
      line(x,y,x+rand()*6,y+rand()*1.8,.5+rand()*2,rand()>.5?'#35281634':'#fff5ca42');
    }
    for(let i=0;i<750;i++){
      const x=rand()*256,y=rand()*256;
      g.fillStyle=rand()<.5?'#48301a19':'#fff5bc20';g.beginPath();g.ellipse(x,y,2+rand()*9,2+rand()*4,rand()*3,0,Math.PI*2);g.fill();
    }
    if(kind==='strap'){
      for(const y of [7,249,28,228])line(0,y,256,y,8,'#483528');
      for(const y of [20,236])for(let i=0;i<256;i+=24)line(i,y,i+14,y,4,'#ffe9c3');
    }
    if(kind==='bough'){
      g.fillStyle='#483921';g.fillRect(0,0,256,256);
      for(const y of [9,248])line(0,y,256,y,7,'#e8bd80');
      for(let i=0;i<256;i+=16)line(i,229,i+8,229,4,'#ffda8d');
      for(let i=0;i<256;i+=64){
        const y=122+28*Math.sin(i*Math.PI/128);
        line(i,y,i+64,122+28*Math.sin((i+64)*Math.PI/128),8,'#bc9554');
        for(const sign of [-1,1]){
          g.save();g.translate(i+3,y);g.scale(1,sign);g.fillStyle='#fff1bc';g.beginPath();
          g.moveTo(0,0);g.quadraticCurveTo(7,66,53,80);g.quadraticCurveTo(48,25,0,0);g.fill();
          line(0,0,38,62,4,'#634027');g.restore();
        }
      }
    }
  }
  const map=new THREE.CanvasTexture(c);
  map.wrapS=map.wrapT=THREE.RepeatWrapping;map.anisotropy=4;
  briarMaps.set(key,map);return map;
}
function briarMaterial(name,kind,level){
  const gold=name==='Gold',metal=gold||name==='Mail';
  const m=new THREE.MeshStandardMaterial({side:THREE.DoubleSide,roughness:gold?.39:metal?.57:.89,metalness:gold?.68:metal?.38:0});
  m.name=name;
  if(kind==='bough'){m.metalness=.18;m.roughness=.78;}
  if(kind==='cloth'||kind==='strap'){
    // Use the same weathering on both faces of the folds. The fine
    // canvas grain sits over uneven dye and a few much larger faded marks.
    m.customProgramCacheKey=()=>'briar-fabric';
    m.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        vec2 p=vMapUv;
        vec3 wool=texture2D(map,p).rgb;
        float bend=sin(p.y*6.0+sin(p.x*5.4));
        float dye=sin(p.x*8.7+bend)*sin(p.y*9.6+p.x*2.);
        float mark=sin(p.x*39.+p.y*13.)*sin(p.y*37.-p.x*21.);
        float fleck=smoothstep(.7,.98,mark+.24*dye)*smoothstep(.71,.91,wool.g);
        diffuseColor.rgb*=wool*(.98+.15*dye+.07*mark+.06*bend);
        diffuseColor.rgb+=vec3(.013,.009,.004)*fleck;
      `);
    };
  }
  if(metal){m.envMap=metalEnv();m.envMapIntensity=.72;}
  if(kind)m.map=briarMap(kind,level);
  return m;
}
function briarTailor(B,meshes){
  const shirt=meshes.find(m=>m.name.endsWith('Hauberk_1'));
  const kit=garmentPanels(B,meshes,shirt,briarMaterial,'Briar_');
  for(const m of [...meshes]){
    const id=m.name.split('_')[2];
    if(!['Hauberk','Boots','Trousers'].includes(id)){
      m.removeFromParent();meshes.splice(meshes.indexOf(m),1);continue;
    }
    const mail=m===shirt;
    const name=mail?'Mail':({Trousers:'Trousers',BootCuff:'Hide',Sole:'Sole'})[m.material.name]||'Bark';
    const uv=[];
    const {pts,inv,A}=kit.surface(m);
    for(const [i,p] of pts.entries()){
      if(mail){
        const t=p.y<1150?1:1-smooth(148,236,Math.abs(p.x));
        const rate=1-(.38*t+.14*(1-t));
        const pos=p.clone();pos.x*=1-.38*t;pos.z=(pos.z+42)*rate-42;
        pos.y+=(1440-pos.y)*.26*(1-t);
        if(p.y<1120)pos.y+=87*(1-smooth(660,940,p.y));
        pos.multiplyScalar(.001).applyMatrix4(inv);A.position.setXYZ(i,pos.x,pos.y,pos.z);
      }
      const arm=mail&&Math.abs(p.x)>215&&p.y>1150;
      uv.push((arm?p.z:p.x+.49*p.z)/86,(arm?p.x:p.y)/97);
    }
    m.geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    m.material=kit.material(name,mail?'mail':'cloth');
  }
  briarCut(B,shirt,kit);
  kit.finish();
  // The Rook's crest is taller than the other three heads. Give it room
  // under the crown while leaving the bottom edge tucked into the cowl.
  for(const m of meshes.filter(m=>m.name==='Briar_Canopy')){
    const pos=m.geometry.attributes.position,M=kit.surface(shirt).M,inv=M.clone().invert();
    const rest=pos.array.slice(),raised=rest.slice();
    for(let i=0;i<pos.count;i++){
      const p=new THREE.Vector3().fromBufferAttribute(pos,i).applyMatrix4(M);
      const t=smooth(B.tag==='female'?1.54:1.58,B.tag==='female'?1.77:1.81,p.y);
      p.x*=1+.26*smooth(1.48,1.68,p.y);p.y+=.119*t;p.z-=.024*t;
      p.applyMatrix4(inv).toArray(raised,i*3);
    }
    let tall=false;
    m.onBeforeRender=()=>{
      const rook=B.lzShown==='rook'&&state.race==='kenku';
      if(rook===tall)return;
      pos.array.set(rook?raised:rest);pos.needsUpdate=true;tall=rook;
    };
  }
}
