// Bundle a local comparison without campaign loading, saves or external fonts.
import fs from 'node:fs';
function prepare(page,fade,women){
  const start=page.indexOf('/*APP SAVE BUTTONS*/'),end=page.indexOf('main().catch(',start);
  if(start<0||end<0)throw Error('Missing preview hooks');
  page=page.slice(0,start)+page.slice(end);
  function swap(before,after){
    if(!page.includes(before))throw Error('Maker template changed near '+before);
    page=page.replace(before,()=>after);
  }
  page=page.replace(/<!--APP FONTS-->[\s\S]*?<!--END APP FONTS-->/,'')
    .replace(/const LOOK_IN = .*?;\n/,'const LOOK_IN = null;\n')
    .replace(/<div class="row back-wrap">.*?<\/div>/,'');
  swap('function lookSave() {','function lookSave() { return false;');
  swap('const params = new URLSearchParams(location.search);',
    "const params=new URLSearchParams('body=male&race=half-elf&view=front&tab=hair&eye=Blue&brow=Brown&hair=windswept&outfit=traveller');");
  swap("pose: params.get('pose') || 'stance'","pose: 'idle'");
  swap('len * 1.8 / free; needW = len * 1.7','len * 1.82 / free; needW = len * 1.65');
  swap('PerspectiveCamera(30,','PerspectiveCamera(21,');
  swap('<div class="title">',`<div class="title">
    <div id="choice">
      <div role="group" aria-label="Cut"><button data-cut="0">Side Sweep</button><button data-cut="1">Ranger Shag</button></div>
      <div role="group" aria-label="Comparison"><button data-era="0">Original</button><button data-era="1">New</button></div>
      <div role="group" aria-label="Race"><button data-kind="human">Human</button><button data-kind="half-elf">Half-elf</button><button data-kind="elf">Elf</button></div>
    </div>`);
  swap('</style>',`#title,#info,.panel.off{display:none}
    .title{right:6px;left:6px;pointer-events:auto}
    #choice{display:flex;justify-content:center;gap:10px;flex-wrap:wrap}
    #choice div{display:flex;gap:2px;border:1px solid var(--line-3);padding:3px;border-radius:12px;background:var(--page-solid)}
    #choice button{border:0;cursor:pointer;min-height:37px;padding:0 16px;font:600 14px var(--f-ui);color:var(--ink-2);background:transparent;border-radius:8px}
    #choice button[aria-pressed=true]{background:var(--accent);color:var(--accent-ink)}
    #choice div:nth-child(2) button[aria-pressed=true]{background:var(--gold);color:var(--gold-ink)}
    @media(max-width:720px){#choice{gap:5px} #choice button{font-size:13px;padding:0 9px} #choice div:last-child{flex-basis:62%;justify-content:center} #choice div:last-child button{flex:1}}
    @media(max-width:363px){#choice button{font-size:12px;padding:0 5px}}
    </style>`);
  swap('main().catch(',`
    const choices=document.getElementById('choice');
    const rig='${women?'female':'male'}';
    const pairs=[['side-swept','windswept'],['shaggy','ranger-shag']];
    let cut=0;
    function markChoice(){
      const hair=state.body===rig?state.hairStyle[rig]:null;
      const index=pairs.findIndex(pair=>pair.includes(hair));
      if(index>=0)cut=index;
      for(const b of choices.querySelectorAll('button')){
        const d=b.dataset;
        b.setAttribute('aria-pressed',String(d.kind?d.kind===state.race:d.cut!==undefined?+d.cut===index:hair===pairs[cut][+d.era]));
      }
    }
    choices.addEventListener('click',async e=>{
      if(!cur||e.target.tagName!=='BUTTON')return;
      const d=e.target.dataset;
      if(d.kind)setRace(d.kind);
      else{
        if(state.body!==rig)await showBody(rig,state.lod);
        const era=d.era===undefined?1:+d.era;
        if(d.cut!==undefined)cut=+d.cut;
        await setHair(pairs[cut][era]);
        if(rig==='female'&&camGoal)fitCamera();
      }
      markChoice();
    });
    const refresh=new MutationObserver(markChoice);
    refresh.observe(document.getElementById('title'),{childList:true});
    refresh.observe(document.getElementById('hair-row'),{childList:true,attributes:true,subtree:true});
    markChoice();
    main().then(markChoice).catch(`);
  if(women){
    swap('body=male&race=half-elf&view=front&tab=hair&eye=Blue&brow=Brown&hair=windswept',
      'body=female&race=half-elf&view=front&tab=hair&eye=Green&brow=Brown&female_hair=river-waves');
    swap('>Side Sweep</button><button data-cut="1">Ranger Shag<',
      '>River Waves</button><button data-cut="1">Shield Braid<');
    swap("[['side-swept','windswept'],['shaggy','ranger-shag']]",
      "[['wavy-shoulder','river-waves'],['bun-updo','shield-braid']]");
    swap('len * 1.82 / free; needW = len * 1.65',
      "len * (cut===0?2.54:1.82) / free; needW = len * (cut===0?1.89:1.65)");
    swap('dir = new THREE.Vector3(...FACE_VIEWS', 'target.y+=cut===0?-.052:.017; dir = new THREE.Vector3(...FACE_VIEWS');
  }else if(fade){
    swap('view=front&tab=hair&eye=Blue&brow=Brown&hair=windswept',
      'view=q34&tab=hair&eye=Blue&brow=Dark+brown&hair=warrior-knot');
    swap('[0.62, 0.05, 0.95]', '[1, 0.055, 0.42]');
    swap('len * 1.82 / free; needW = len * 1.65','len * 1.93 / free; needW = len * 1.92');
    swap('>Side Sweep</button><button data-cut="1">Ranger Shag<',
      '>Warrior Knot</button><button data-cut="1">Coiled Fade<');
    swap("[['side-swept','windswept'],['shaggy','ranger-shag']]",
      "[['warrior-tail','warrior-knot'],['short-curly','coiled-fade']]");
  }
  return page;
}

const output=process.argv[2];
if(!output || !output.endsWith('.html'))throw Error('Pass a new .html output path');
const read=p=>fs.readFileSync(p,'utf8'),b64=p=>fs.readFileSync(p).toString('base64');
let s=prepare(read('maker/index.html'),process.argv.includes('--fade'),process.argv.includes('--women'));
const replace=(a,b)=>{if(!s.includes(a))throw Error(a);s=s.replace(a,()=>b)};
const imports={};
for(const p of ['vendor/three.module.min.js',...fs.readdirSync('maker/lib',{recursive:true}).filter(f=>f.endsWith('.js')).map(f=>'maker/lib/'+f.replaceAll('\\','/'))]){
 const key=p.startsWith('vendor')?'three':'three/addons/'+p.slice(10);
 imports[key]='data:text/javascript;base64,'+Buffer.from(read(p).replaceAll('../utils/BufferGeometryUtils.js','three/addons/utils/BufferGeometryUtils.js')).toString('base64');
}
s=s.replace(/<script type="importmap">[\s\S]*?<\/script>/,()=>'<script type="importmap">'+JSON.stringify({imports})+'</script>');
const assets={};
for (const f of fs.readdirSync('maker/assets')){
 const key='assets/'+f;
 assets[key]=b64('maker/'+key);
}
replace('const B64 = false;', 'const B64 = false; const offline='+JSON.stringify(assets)+';');
replace('const response = await fetch(url);', "const response = new Response(atob(offline[url.split('?')[0]]));");
replace("  if (!B64) return loader.loadAsync(url);","  if (!B64) return loader.parseAsync(Uint8Array.from(atob(offline[url]),v=>v.charCodeAt(0)).buffer,'');");
replace("const src = B64 ? 'data:image/webp;base64,' + (await (await fetch(url + '.b64.txt')).text()).trim() : url;", "const src='data:image/webp;base64,'+offline[url];");
replace("const r = await fetch(B64 ? url + '.b64.txt' : url);","const r=new Response(atob(offline[url]));");
replace('<title>Norne Character Maker</title>','<title>Norne · Hair studio</title>');
fs.writeFileSync(output,s,{flag:'wx'});
console.log(s.length,Object.keys(assets).length,Object.keys(imports));
