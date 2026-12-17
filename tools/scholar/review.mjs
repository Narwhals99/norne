// One isolated comparison for the online review and the offline file.
export function prepareOutfit(s,briar){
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
  swap('<title>Norne Character Maker</title>','<title>'+(briar?'Briar Mantle':'Archive Scholar')+' · Norne</title>');
  swap('const params = new URLSearchParams(location.search);',
    briar?"let cropped=false;const params=new URLSearchParams('body=female&race=kenku&tab=outfit&pose=idle&outfit=briar&view=q34&skin=Raven+black&eye=Amber');":
    "let cropped=false;const params=new URLSearchParams('body=male&race=lizardfolk&tab=outfit&pose=idle&outfit=scholar&view=q34&hair=windswept&female_hair=shield-braid');");
  swap('const L0 = !params.has', briar?"state.lzHeadFor='kenku';state.lzHead='crow';const L0 = !params.has": "state.lzHeadFor='lizardfolk';state.lzHead='skink';const L0 = !params.has");
  if(!briar)swap('await showBody(startBody, state.lod);',`await showBody(startBody, state.lod);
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
  if(briar){
    swap('data-garb="mage">Mage','data-garb="manatarms">Mail');
    swap('data-garb="scholar">Scholar','data-garb="briar">Briar');
    swap('cropped?1.35:1.0','cropped?1.22:.93');
    swap('cropped?1.48:2.23','cropped?1.57:2.04');
  }
  return s;
}
