import {readFileSync} from 'node:fs';
// Run at the repo root. Stub browser, network and GPU, keeping Three.js and all skinned geometry.
const read=p=>readFileSync(p,'utf8');
const mod=js=>'data:text/javascript;base64,'+Buffer.from(js).toString('base64');
const three=mod(read('vendor/three.module.min.js')),THREE=await import(three);
const utils=mod(read('maker/lib/utils/BufferGeometryUtils.js').replaceAll("'three'","'"+three+"'"));
const {GLTFLoader}=await import(mod(read('maker/lib/loaders/GLTFLoader.js').replaceAll("'three'","'"+three+"'").replace('../utils/BufferGeometryUtils.js',utils)));
const {MeshoptDecoder}=await import(mod(read('maker/lib/libs/meshopt_decoder.module.js')));
const stub=new Proxy(function(){},{get(o,k){if(k===Symbol.iterator)return [][Symbol.iterator].bind([]);if(k===Symbol.toPrimitive)return ()=>0;return stub},apply(){return stub},construct(){return stub}});
const opt=process.argv.slice(2);
const sandbox={window:{__instant:true,__time:0,addEventListener(){}},getComputedStyle:()=>({getPropertyValue:()=>""}),document:stub,location:{search:''},MutationObserver:stub,requestAnimationFrame:stub,THREE,MeshoptDecoder,GLTFLoader,readFileSync,stub,opt};

sandbox.cancelAnimationFrame=stub;sandbox.setInterval=stub; sandbox.localStorage=stub; sandbox.innerWidth=1600;sandbox.innerHeight=1200;

globalThis.self=globalThis;
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
const nativeFetch=globalThis.fetch;
globalThis.fetch=async url=>String(url).startsWith('assets/')
  ? new Response(readFileSync('maker/'+url.split('?')[0])) : nativeFetch(url);
globalThis.document=stub;
globalThis.ProgressEvent=class{};

const js=read('maker/index.html').split('<script type="module">')[1].split('</script>')[0].split('/*UI TIDY CODE*/')[0].split('main().catch(')[0]
.replace(/^import .*$/gm,'').replace(/new THREE.WebGLRenderer\(.*?\);/,'stub;').replace('new OrbitControls(camera, canvas)','{target:new THREE.Vector3(),update(){},addEventListener(){}}')
.replace('async function loadGLB(url) {','async function loadGLB(url) {return loader.parseAsync(Uint8Array.from(readFileSync("maker/"+url)).buffer,"");')
.replace('const t = await new THREE.TextureLoader().loadAsync(src);','const t=new THREE.Texture({data:readFileSync("maker/"+url),width:1,height:1});');
export { sandbox, js };
