// Reuse the fitted shirt, skirt and footwear patterns with independent
// materials. The scholar has its own pieces, style choices and saved ID.
function scholarDefinition(){
  const base=outfitDef('mage');
  const styles=[
    ['Scriptorium','#39304a','#231d32','#792332','#ddc8a1','#694031','#e3ae59','#38a9a4'],
    ['Verdigris','#224649','#102c34','#b26330','#efe0b9','#503026','#edbb64','#62d4c3'],
    ['Midnight','#242d48','#191f33','#3b5880','#ded9cf','#3e3040','#c8d3da','#be434e']
  ].map(([title,Cloth,Ink,Wine,Linen,Hide,Brass,Stone])=>({title,colors:{
    Cloth,Ink,Wine,Linen,Hide,Brass,Stone,Paper:'#e8c98f',Boot:'#39242a',Sole:'#21191b'
  }}));
  const pieces={};
  for(const tag of ['male','female']){
    pieces[tag]=base.pieces[tag].filter(p=>['Robe','Skirt','Trousers','Boots'].includes(p.id))
      .map(p=>({...p,meshes:[...p.meshes],title:p.id==='Robe'?'Coat':p.title}));
    const add=(id,title,needs)=>pieces[tag].push({id,title,needs,meshes:[],hides:[]});
    add('Mantle','Mantle',['Robe']);
    add('Scarf','Scarf',['Robe']);
    add('Belt','Belt',['Robe']);
    add('Scrolls','Scrolls',['Belt','Robe']);
    for(const p of pieces[tag])p.meshes.push('Archive_'+p.id);
  }
  return {id:'scholar',title:'Archive Scholar',files:base.files,pieces,styles:{male:styles,female:styles}};
}
ASSETS.outfits.push(scholarDefinition());

function scholarLevel(B){
  let level='auto';
  try{level=localStorage.getItem('norne-gfx')||level;}catch{}
  const n=({low:0,medium:1,high:2,extra:3,max:3})[level]??2;
  return Math.min(B.lod?1:3,n);
}

// One repeat of the embroidered border. Red is thread coverage and green
// carries the value of the cloth. The repeat follows each piece's own UVs.
const scholarTextiles=new Map();
function scholarTextile(kind,detail){
  const key=kind+(detail>1?'fine':'coarse');
  if(scholarTextiles.has(key))return scholarTextiles.get(key);
  const c=document.createElement('canvas'),size=detail>1?256:128;
  c.width=size;c.height=size;
  const g=c.getContext('2d');
  g.scale(size/256,size/256);
  g.fillStyle='#007f00';g.fillRect(0,0,256,256);
  const gold='#ff9600',shadow='#405c00',leaf='#df8d00';
  function line(points,w,color){
    g.beginPath();
    for(const [x,y] of points)g.lineTo(x,y);
    g.strokeStyle=color;g.lineWidth=w;g.stroke();
  }
  function bud(x,y,a,w,h){
    g.save();g.translate(x,y);g.rotate(a);
    g.beginPath();g.moveTo(0,0);g.quadraticCurveTo(-w,-h*.35,0,-h);
    g.quadraticCurveTo(w,-h*.35,0,0);g.fillStyle=leaf;g.fill();
    line([[0,-2],[0,-h*.65]],1.9,shadow);
    g.restore();
  }
  function star(x,y,r){
    g.save();g.translate(x,y);g.beginPath();
    for(let i=0;i<16;i++){const a=i*Math.PI/8,k=r*(i%2?.23:i%4?.63:1);g.lineTo(k*Math.cos(a),k*Math.sin(a));}
    g.fillStyle=gold;g.fill();g.restore();
  }
  if(kind!=='field'){
    for(const x of [8,248,24,232])line([[x,0],[x,256]],x===8||x===248?8:3,gold);
    for(const x of [16,240])for(let y=4;y<256;y+=8)line([[x,y-2],[x,y+2]],3,leaf);
  }
  if(kind==='seal'){
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6;
      bud(128+40*Math.sin(a),128-40*Math.cos(a),a,17,51);
    }
    star(128,128,52);
    for(const r of [37,92,98]){
      g.strokeStyle=leaf;g.lineWidth=2;g.beginPath();g.arc(128,128,r,0,Math.PI*2);g.stroke();
    }
  }
  if(kind==='vine'||kind==='field'){
    line([[128,-2],[128,205]],4,leaf);
    for(let j=0;j<3;j++)for(const s of [-1,1]){
      const y=72+55*j;
      line([[128,y],[128+27*s,y-20],[128+50*s,y-52]],3.5,leaf);
      bud(128+44*s,y-44,s*.63,14,45);
      bud(128+25*s,y-19,s*.12,12,40);
      bud(128+33*s,y-26,s*1.33,14,47);
    }
    star(128,231,25);star(60,208,11);star(196,208,11);
  }
  if(kind==='band'){
    for(let y=0;y<256;y+=128){
      line([[128,y],[202,y+64],[128,y+128],[54,y+64],[128,y]],5,leaf);
      star(128,y+64,48);
    }
  }
  if(kind==='satin'){
    for(let x=27;x<230;x++){
      const v=Math.floor(106+25*Math.sin(x*.069)+13*Math.sin(x*.14));
      g.fillStyle='rgb(0,'+v+',0)';g.fillRect(x,0,1,256);
    }
    for(let y=0;y<256;y+=64)for(const x of [38,218])star(x,y+22,9);
  }
  const tex=new THREE.CanvasTexture(c);
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.anisotropy=4;
  scholarTextiles.set(key,tex);
  return tex;
}

function scholarMaterial(name,kind,detail){
  const metal=name==='Brass';
  const mt=new THREE.MeshStandardMaterial({side:THREE.DoubleSide,roughness:metal?.34:name==='Stone'?.21:.79,
    metalness:metal?.63:0});
  mt.name=name;
  if(metal){mt.envMap=metalEnv();mt.envMapIntensity=.77;}
  if(kind){
    mt.map=scholarTextile(kind,detail);
    const strength=kind==='field'?.025:kind==='vine'?.73:1;
    mt.customProgramCacheKey=()=>'scholar'+kind+detail;
    mt.onBeforeCompile=sh=>{
      const metal=[...faceMats].find(m=>m.name==='Brass'&&m.userData.outfit==='scholar'&&m.userData.body===mt.userData.body);
      sh.uniforms.scholarThread={value:metal?metal.color:new THREE.Color('#e3ae59')};
      if(kind==='field'){
        sh.vertexShader='attribute vec3 hem; varying vec3 vHem;\n'+sh.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\nvHem=hem;');
        sh.fragmentShader='varying vec3 vHem;\n'+sh.fragmentShader;
      }
      sh.fragmentShader='uniform vec3 scholarThread;\n'+sh.fragmentShader.replace('#include <map_fragment>',`
        vec2 p=vMapUv;
        vec3 weave=texture2D(map,p).rgb;
        float thread=weave.r*${strength.toFixed(2)};
        float light=weave.g*2.;
        float nap=sin(370.*p.x)*sin(340.*p.y)*.048;
        diffuseColor.rgb=mix(diffuseColor.rgb*(light+nap),scholarThread*(.78+nap),thread);
        ${kind==='field'?`
          if(vHem.x<1.1){
            float b=abs(vHem.x-.56);
            float turn=atan(vHem.y,vHem.z)/6.2831853;
            float d=abs(fract(turn*24.)-.5)+b*1.6;
            float edge=1.-smoothstep(.025,.055,abs(b-.38));
            float stitch=1.-smoothstep(.035,.075,abs(d-.38));
            diffuseColor.rgb=mix(diffuseColor.rgb*.58,scholarThread*.66,max(edge,stitch));
          }`:''}
      `);
    };
  }
  return mt;
}
