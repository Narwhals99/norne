// Generate a self-contained file for review. Campaign input and saving
// are disabled, while the normal maker materials and controls still run.
import fs from 'node:fs';
const output=process.argv[2];
if(!output?.endsWith('.html'))throw Error('Provide a new HTML file path');
const read=p=>fs.readFileSync(p,'utf8');
let s=read('maker/index.html');
const point=s.indexOf('/*APP SAVE BUTTONS*/'),main=s.indexOf('main().catch(',point);
if(point<0||main<0)throw Error('Missing maker bootstrap');
s=s.slice(0,point)+s.slice(main);
function swap(before,after){
  if(!s.includes(before))throw Error('Missing maker hook '+before);
  s=s.replace(before,()=>after);
}
s=s.replace(/<!--APP FONTS-->[\s\S]*?<!--END APP FONTS-->/,'')
  .replace(/const LOOK_IN = .*?;\n/,'const LOOK_IN = null;\n')
  .replace(/<div class="row back-wrap">.*?<\/div>/,'');
swap('function lookSave() {','function lookSave() { return false;');
swap('<title>Norne Character Maker</title>','<title>Archive Scholar · Norne</title>');
swap('const params = new URLSearchParams(location.search);',
  "let cropped=false;const params=new URLSearchParams('body=male&race=lizardfolk&tab=outfit&pose=idle&outfit=scholar&view=q34&hair=windswept&female_hair=shield-braid');");
swap('const L0 = !params.has', "state.lzHeadFor='lizardfolk';state.lzHead='skink';const L0 = !params.has");
swap('await showBody(startBody, state.lod);',`await showBody(startBody, state.lod);
  lzHeadLook(raceDef(state.race),'skink');
  state.hair=HAIR.findIndex(h=>h[0]==='Flame orange');
  applyColours();applyMaterials();`);
swap('PerspectiveCamera(30,','PerspectiveCamera(20,');
swap('needH = (up ? 3.25 : 2.62) / free; needW = span;',`
  needH=(up?2.83:cropped?1.48:2.23)/free;
  needW=tpose?2.28:cropped?1.08:1.28;`);
swap('up ? 1.58 : 1.26','up?1.28:cropped?1.35:1.0');
swap('[0.62, 0.10, 1]', '[0.42,0.06,1]');
swap('<div class="title">',`<div class="title">
  <div id="review">
    <div role="group" aria-label="Outfit comparison"><button data-garb="mage">Mage</button><button data-garb="scholar">Scholar</button></div>
    <div role="group" aria-label="Body"><button data-rig="male">Male</button><button data-rig="female">Female</button></div>
    <div role="group" aria-label="View"><button data-look="full">Full</button><button data-look="detail">Detail</button><button data-look="back">Back</button></div>
  </div>`);
swap('</style>',`#title,#info,.panel.off{display:none}
  .title{right:4px;left:4px;pointer-events:auto}
  #review{display:flex;justify-content:center;gap:8px;flex-wrap:wrap}
  #review div{display:flex;gap:2px;border:1px solid var(--line-3);padding:3px;border-radius:12px;background:var(--page-solid)}
  #review button{border:0;cursor:pointer;min-height:36px;padding:0 15px;font:600 14px var(--f-ui);color:var(--ink-2);background:transparent;border-radius:8px}
  #review button[aria-pressed=true]{background:var(--accent);color:var(--accent-ink)}
  #review div:first-child button[aria-pressed=true]{background:var(--gold);color:var(--gold-ink)}
  @media(max-width:710px){#review{gap:4px} #review button{font-size:13px;padding:0 10px} #review div:last-child{flex-basis:62%;justify-content:center} #review div:last-child button{flex:1}}
  </style>`);
swap('main().catch(',`
  const gallery=document.getElementById('review');
  function markReview(){
    const cameraMode=state.view==='back'?'back':cropped?'detail':'full';
    for(const b of gallery.querySelectorAll('button')){
      const d=b.dataset;
      b.setAttribute('aria-pressed',String(d.garb?d.garb===state.outfit:d.rig?d.rig===state.body:d.look===cameraMode));
    }
  }
  gallery.addEventListener('click',async e=>{
    if(!cur||e.target.tagName!=='BUTTON')return;
    const {rig,garb,look}=e.target.dataset;
    if(rig)await showBody(rig,state.lod);
    if(garb)await setOutfit(garb);
    if(look){
      cropped=look==='detail';setFocus('body');setView(look==='back'?'back':'q34');snapCamera();
    }
    markReview();
  });
  new MutationObserver(markReview).observe(document.getElementById('title'),{childList:true});
  main().then(markReview).catch(`);
const imports={};
for(const file of ['vendor/three.module.min.js',...fs.readdirSync('maker/lib',{recursive:true}).filter(f=>f.endsWith('.js')).map(f=>'maker/lib/'+f.replaceAll('\\','/'))]){
  const key=file.startsWith('vendor')?'three':'three/addons/'+file.slice(10);
  const js=read(file).replaceAll('../utils/BufferGeometryUtils.js','three/addons/utils/BufferGeometryUtils.js');
  imports[key]='data:text/javascript;base64,'+Buffer.from(js).toString('base64');
}
s=s.replace(/<script type="importmap">[\s\S]*?<\/script>/,()=>'<script type="importmap">'+JSON.stringify({imports})+'</script>');
const assets={};
for (const f of fs.readdirSync('maker/assets'))assets['assets/'+f]=fs.readFileSync('maker/assets/'+f).toString('base64');
swap('const B64 = false;', 'const B64 = false; const offline='+JSON.stringify(assets)+';');
swap("  if (!B64) return loader.loadAsync(url);","  if (!B64) return loader.parseAsync(Uint8Array.from(atob(offline[url]),v=>v.charCodeAt(0)).buffer,'');");
swap("const src = B64 ? 'data:image/webp;base64,' + (await (await fetch(url + '.b64.txt')).text()).trim() : url;", "const src='data:image/webp;base64,'+offline[url];");
swap("const r = await fetch(B64 ? url + '.b64.txt' : url);","const r=new Response(atob(offline[url]));");
fs.writeFileSync(output,s,{flag:'wx'});
