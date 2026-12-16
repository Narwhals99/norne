// Each lock shares a field of fine, gently diverging strands. The first two
// channels modulate pigment and transverse slope, the third separates the tips.
let groomField;
function hairGrain(){
  if(groomField)return groomField;
  const W=1024,H=128, data=new Uint8Array(W*H*4);
  const rand=groomSeed(5194),noise=Array.from({length:W},()=>rand()-.5);
  const sample=i=>noise[(i+W*2)%W];
  for(let j=0;j<H;j++)for(let i=0;i<W;i++){
    const a=i*2*Math.PI/W,v=j/H;
    const x=i+2.6*Math.sin(7*a+v*5)+.78*Math.sin(29*a-6*v)+.56*Math.cos(53*a+v*9);
    const u=Math.floor(x),t=x-u,b=4*(i+W*j);
    const light=(1-t)*sample(u)+t*sample(u+1);
    const lock=.5*Math.sin(x*.19635)+.3*Math.sin(x*.06749)+.12*Math.sin(x*.399);
    const put=(k,z)=>data[b+k]=Math.min(255,Math.max(0,255*z));
    put(0,.5+light*.76+lock*.22);
    put(1,.5+.51*(sample(u+1)-sample(u-1))+.105*Math.cos(x*.19635));
    put(2,.48+.67*sample(Math.floor(x/3))+.36*light+.17*lock);
    put(3,1);
  }
  const tex=new THREE.DataTexture(data,W,H);
  tex.wrapS=THREE.RepeatWrapping;tex.magFilter=THREE.LinearFilter;
  tex.minFilter=THREE.LinearMipmapLinearFilter;tex.anisotropy=4;
  tex.generateMipmaps=true;tex.needsUpdate=true;
  return groomField=tex;
}

function hairFiberMaterial(){
  const mt=new THREE.MeshStandardMaterial({side:THREE.DoubleSide,roughness:.73});
  mt.name='Hair';mt.alphaToCoverage=true;
  mt.customProgramCacheKey=()=>'norneGroom01';
  mt.onBeforeCompile=sh=>{
    sh.uniforms.strandTexture={value:hairGrain()};
    const vary='varying vec4 vFiber;\nvarying vec3 vAxis;\nvarying vec2 vLock;\n';
    sh.vertexShader=vary+'attribute vec4 fiber;\nattribute vec3 flow;\n'+
      sh.vertexShader.replace('#include <skinnormal_vertex>', `
      #include <skinnormal_vertex>
      vFiber=fiber;
      vLock=uv;
      vec3 axis=flow;
      #ifdef USE_SKINNING
        axis=(skinMatrix*vec4(axis,0.)).xyz;
      #endif
      vAxis=normalize(normalMatrix*axis);`);
    sh.fragmentShader=vary+'uniform sampler2D strandTexture;\n'+sh.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 grain=texture2D(strandTexture,vec2(vFiber.x,vLock.y)).rgb-.5;
      float edge=abs(vLock.x);
      float fray=smoothstep(.37,1.,vLock.y);
      float cover=.97-edge+grain.z*(.18+.47*fray)-.11*fray;
      float feather=clamp(fwidth(cover)*.62,.025,.28);
      diffuseColor.a=smoothstep(-feather,feather,cover);
      if (diffuseColor.a < .1)discard;
      vec3 n=normalize(vNormal);
      vec3 t=normalize(vAxis);
      vec3 v=normalize(vViewPosition);
      vec3 b=cross(n,t);
      n=normalize(n+b*(.53*grain.y+.17*grain.r));
      vec3 key=normalize((viewMatrix*vec4(-.47,.86,.83,0.)).xyz);
      vec3 fill=normalize((viewMatrix*vec4(.84,.32,.75,0.)).xyz);
      vec3 back=normalize((viewMatrix*vec4(.4,.81,-.85,0.)).xyz);
      float light=.46+.54*dot(n,key);
      float wrap=.5+.5*dot(n,fill);
      float ao=vFiber.y*(1.-.52*edge*edge);
      float tone=clamp(1.+grain.r*1.71+grain.z*.34,.26,1.81);
      vec3 tint=diffuseColor.rgb*vec3(1.+vFiber.z,1.+vFiber.z*.22,1.-vFiber.z*.58);
      vec3 body=tint*(.135+1.06*light*light+.17*wrap*wrap)*tone;
      vec3 h=normalize(key+v);
      float strand=dot(normalize(t+n*(.085+grain.y*.24)),h);
      float gloss=exp(-53.*strand*strand)*.63+.45*exp(-12.*(strand-.17)*(strand-.17));
      gloss*=smoothstep(.06,.86,dot(n,h))*(.78+grain.r+grain.y*.41);
      float edgeLight=pow(1.-clamp(dot(n,v),0.,1.),3.)*max(dot(n,back),0.);
      float rear=dot(t,normalize(v+back));
      float bounce=exp(-28.*rear*rear)*max(dot(n,back),0.);
      vec3 sheen=(vec3(.049,.043,.041)+.55*tint)*vFiber.w*(gloss+.65*bounce+.76*edgeLight);
      outgoingLight=(body+sheen)*ao;
      gl_FragColor=vec4(outgoingLight,diffuseColor.a);`);
  };
  return mt;
}
