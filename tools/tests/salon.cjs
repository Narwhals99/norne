// Run from the repository root with Playwright and Chrome. All requests are
// served from this revision. No login, shared campaign, or remote file store.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../..'),origin='http://127.0.0.1:8766';
async function check(browser){
  const p=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
  const errors=[],requests=new Set();
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(10000);
  await p.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin)return route.abort();
    requests.add(url.pathname);
    const file=path.resolve(root,'.'+decodeURIComponent(url.pathname));
    if(!file.startsWith(root+path.sep)||!fs.statSync(file,{throwIfNoEntry:false})?.isFile())return route.abort();
    return route.fulfill({path:file});
  });
  const open=async(q='')=>{
    await p.goto(origin+'/tools/tests/preview.html?tavern=gamb'+q);
    await p.waitForSelector('.sal-panel');
    await p.evaluate(()=>{
      window.view=N.views[0];window.game=N.G.msgs.find(m=>m.mg?.id==='tavern');
      N.gfxSet('low');N.renderAll();
    });
  };
  const click=id=>p.locator('.mg-salon [data-v="'+id+'"]').click();
  const count=s=>p.locator('.mg-salon '+s).count();
  const funds=()=>p.evaluate(()=>[N.G.chars.c1.gold,N.G.chars.c2.gold,N.G.npcs.find(n=>n.id==='n3').gold]);
  const wait=s=>p.waitForSelector('.mg-salon '+s);
  const checkHands=async(width,height,visible)=>{
    await p.setViewportSize({width,height});
    await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
    await p.waitForFunction(n=>{
      const stage=document.querySelector('.sal-stage'), bounds=stage.getBoundingClientRect();
      const top=document.querySelector('.sal-meta').getBoundingClientRect().bottom;
      const hands=[...stage.querySelectorAll('.sal-spot:not(.local)')];
      if(hands.length!==n||!stage.querySelector('canvas'))return false;
      const rects=hands.map(e=>e.getBoundingClientRect());
      return rects.every((a,i)=>a.width>0&&a.top>=top&&a.bottom<=bounds.bottom&&a.left>=bounds.left&&a.right<=bounds.right&&
        rects.slice(0,i).every(b=>a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top));
    },visible);
    assert(await p.evaluate(()=>[...document.querySelectorAll('.sal-spot')].every(spot=>{
      const seat=document.querySelector('.sal-seat[data-chair="'+spot.dataset.chair+'"]');
      const cards=e=>[...e.querySelectorAll('.fz-card')].map(x=>x.className+' '+x.textContent);
      return seat&&seat.querySelector('.sal-name b').textContent===spot.querySelector('b').textContent&&
        JSON.stringify(cards(seat))===JSON.stringify(cards(spot));
    })),'Each hand must match its seat at '+width+' x '+height);
  };
  await p.emulateMedia({reducedMotion:'reduce'});
  await open('&deal');
  assert.equal(await count('.sal-list .down'),1);
  assert.equal(await count('.fz-flip,.fz-slide'),0);
  assert(![...requests].some(s=>s.includes('/salon/')||s.includes('dealer.json')));
  await p.evaluate(()=>{
    window.saved=document.querySelector('[data-v=fzStand]');
    const npc=N.G.npcs.find(n=>n.id==='n3');npc.gold=10;N.renderAll();
  });
  assert.equal(await count('[data-v=fzDbl]:disabled'),1);
  await click('fzHit');
  await wait('[data-v=fzNext]');
  assert.deepEqual(await funds(),[90,90,20]);
  await p.evaluate(()=>{N.renderAll();N.renderAll()});
  assert.deepEqual(await funds(),[90,90,20]);
  await click('fzNext');
  assert.deepEqual(await p.evaluate(()=>{
    const before=JSON.stringify(game.mg.np);N.mg.act(view,saved);
    return [game.mg.h,JSON.stringify(game.mg.np)===before];
  }),[1,true]);

  await open('&done');
  await wait('[data-v=retry]');
  assert.equal(await count('[data-v=end],[data-v=fzNext]'),0);
  assert.deepEqual(await funds(),[100,100,100]);
  p.once('dialog',d=>d.dismiss());await click('void');
  await wait('[data-v=retry]');
  await click('retry');await wait('[data-v=fzNext]');
  const paid=await funds();assert.notDeepEqual(paid,[100,100,100]);
  await p.evaluate(()=>N.renderAll());assert.deepEqual(await funds(),paid);
  await open('&done');
  p.once('dialog',d=>d.accept());await click('void');
  assert.equal(await count('[data-v=retry],[data-v=fzNext]'),0);
  assert.deepEqual(await funds(),[100,100,100]);

  await open('&player&deal');
  assert.equal(await count('.sal-gm,.mg-as,.mg-gm,[data-v=fzForce]'),0);
  assert.equal(await count('.sal-seat.me.current'),1);
  await click('fzDbl');
  assert.equal(await p.evaluate(()=>JSON.parse(game.mv.p1).d),true);
  assert.equal(await count('[data-v=fzNext]'),0);
  await open();
  await p.evaluate(()=>{delete game.mv.p1;N.renderAll()});
  await wait('[data-v=fzForce]');
  p.once('dialog',d=>d.dismiss());await click('end');
  p.once('dialog',d=>d.dismiss());await click('fzForce');
  assert.equal(await p.evaluate(()=>game.mg.fs['p1:0']),undefined);
  p.once('dialog',d=>d.accept());await click('fzForce');
  assert.equal(await p.evaluate(()=>game.mg.fs['p1:0']),true);
  await p.evaluate(()=>{
    game.mg.pl.push(...Array.from({length:3},(_,i)=>({k:'n:guest'+i,n:'Guest with a long name '+i,guest:true})));
    game.mg.np={};game.mv={};game.mg.fs={};N.renderAll();
  });
  assert.equal(await count('.sal-list .sal-seat'),7);
  assert.equal(await count('.mg-as button'),4);
  for(const [width,height] of [[320,568],[390,844],[844,390],[768,1024],[1440,900]]){
    await p.setViewportSize({width,height});
    assert(await p.evaluate(()=>['.sal-list','.sal-decide','.sh-h','.sal-meta','.sh-f'].every(s=>{
      const e=document.querySelector('.mg-salon '+s);return !e||e.scrollWidth<=e.clientWidth+1;
    })),'Overflow at '+width+' x '+height);
  }
  console.log('GM, player, six seats, low balance, stale turn and payout holds OK');

  await open();
  await p.evaluate(()=>{
    // Real maker look on a synthetic card. No saved player data.
    N.G.chars.c2.look3d={body:'female',race:'elf',height:70,skin:'Fair',outfit:'traveller'};
    game.mg.pics={back:'art/ui/tavern/moon.svg',O5:'img/icon-192.png?hole'};
    const img=N.imgUrl;window.holeRead=false;
    N.imgUrl=src=>{if(src===game.mg.pics.O5)holeRead=true;return img(src)};
    N.renderAll();
    window.bakes=[];window.figures=[];
    addEventListener('message',e=>{
      if(e.origin!==location.origin||e.data?.type!=='norne-figbake')return;
      const d=e.data.data;
      if(d)bakes.push([e.data.id,d.clips.guard.frames,Object.keys(d.objs).length]);
    });
    new MutationObserver(records=>{
      for(const r of records)for(const el of r.addedNodes)if(el.tagName==='IFRAME'&&el.src.includes('?bake=1')){
        const spec=JSON.parse(decodeURIComponent(new URL(el.src).hash.slice(1)));
        figures.push([spec.id,spec.look.race,spec.look.body]);
      }
    }).observe(document.body,{childList:true});
  });
  await click('salonMode');
  await wait('.sal-stage canvas');
  await p.waitForFunction(()=>bakes.length===2,undefined,{timeout:60000});
  assert.deepEqual(await p.evaluate(()=>bakes),[['salon-0',1,0],['salon-1',1,0]]);
  assert.deepEqual(await p.evaluate(()=>figures),[['salon-0','dwarf','male'],['salon-1','elf','female']]);
  await checkHands(390,844,4);
  await p.locator('.sal-list [data-chair="1"]').hover();
  assert.equal(await count('.sal-spot.inspecting[data-chair="1"]'),1);
  await p.mouse.move(1,1);
  await p.locator('.sal-list [data-chair="0"]').focus();
  await p.evaluate(()=>N.renderAll());
  assert.equal(await count('.sal-spot.inspecting[data-chair="0"]'),1);
  await p.keyboard.press('Tab');
  assert.equal(await count('.sal-spot.inspecting[data-chair="1"]'),1);
  await p.evaluate(()=>document.activeElement.blur());
  assert.equal(await count('.sal-spot.inspecting'),0);
  // Rotate into short windows with the last seat active. Its full hand must
  // stay in the list viewport, while the GM can still scroll to other hands.
  for(const [width,height] of [[320,568],[844,390],[390,844]]){
    await p.setViewportSize({width,height});
    await p.waitForFunction(()=>{
      const a=document.querySelector('.sal-list').getBoundingClientRect();
      const b=document.querySelector('.sal-list .current').getBoundingClientRect();
      return b.top>=a.top-1 && b.bottom<=a.bottom+1;
    });
  }
  assert(requests.has('/art/ui/tavern/dealer.json'));
  assert.equal(await count('.fz-deck .hasimg'),1);
  assert.equal(await p.evaluate(()=>holeRead),false);
  assert.equal(await p.evaluate(()=>{
    const c=document.querySelector('.sal-stage canvas');
    N.renderAll();N.renderAll();return c===document.querySelector('.sal-stage canvas');
  }),true);
  await click('salonSound');await click('salonSound');
  await p.evaluate(()=>{window.beforeFix=document.querySelector('.sal-stage canvas')});
  await click('salonMode');
  assert.equal(await p.evaluate(()=>N.gfx().salon),1);
  await wait('.sal-stage canvas');
  assert(await p.evaluate(()=>beforeFix===document.querySelector('.sal-stage canvas')));
  // Losing WebGL must leave a playable view with the same masked dealer.
  await p.evaluate(()=>document.querySelector('.sal-stage canvas').dispatchEvent(new Event('webglcontextlost',{cancelable:true})));
  await wait('.sal-flat');assert.equal(await count('.sal-list .down'),1);
  await click('fzStand');await wait('[data-v=fzNext]');
  assert.equal(await p.evaluate(()=>holeRead),true);
  await click('salonMode');
  assert.equal(await p.evaluate(()=>N.gfx().salon),0);
  await click('salonMode');await wait('.sal-stage canvas');
  await p.locator('.mg-salon [data-a=closeSheet]').click();
  await p.waitForTimeout(300);
  assert.equal(await p.locator('.sal-stage,iframe[src*="bake=1"]').count(),0);
  await open('&player');
  await click('salonMode');await wait('.sal-stage canvas');
  const sizes=[[390,844],[320,568],[844,390],[1440,900]];
  for(const [w,h] of sizes){
    await checkHands(w,h,3);
    const x=async selector=>p.locator(selector).evaluate(e=>{const b=e.getBoundingClientRect();return b.x+b.width/2});
    const mid=await x('.sal-stage');
    assert(await x('.sal-spot[data-chair="2"]')<mid,'Innkeeper sits on the left');
    assert(await x('.sal-spot[data-chair="1"]')>mid,'Isolde sits on the right');
    assert.equal(await count('.sal-spot.local:visible'),0);
    assert.equal(await count('.sal-dock .me[data-chair="0"]:visible'),1);
    assert.equal(await count('.sal-spot[data-chair="3"] .down'),1);
  }
  // Pan toward either opponent in portrait. The other hand still needs
  // clear space between its pointer and the centre of the owner's head.
  await p.setViewportSize({width:390,height:844});
  await p.emulateMedia({reducedMotion:'no-preference'});
  await p.evaluate(()=>{delete game.mv.p2;game.mg.np={};N.renderAll()});
  await click('fzStand');
  for(const i of [1,2]){
    if(i===2)await p.evaluate(()=>{game.mv.p2=game.mv.p1;N.renderAll()});
    await wait('.sal-spot.current[data-chair="'+i+'"]');
    await p.waitForTimeout(1250);
    await checkHands(390,844,3);
    assert(await p.evaluate(()=>[...document.querySelectorAll('.sal-spot:not(.local)')].every(e=>
      parseFloat(e.style.getPropertyValue('--line'))>0)),'Hands clear of faces on turn '+i);
  }
  await p.emulateMedia({reducedMotion:'reduce'});
  await p.evaluate(()=>{
    game.mg.pl.push(...Array.from({length:3},(_,i)=>({k:'n:guest'+i,n:'Same name',guest:true})));
    game.mg.np={};game.mv={};N.renderAll();
  });
  for(const [w,h] of sizes)await checkHands(w,h,6);
  await click('fzStand');
  await wait('.sal-spot.current[data-chair="1"]');
  assert.equal(await p.locator('.sal-spot.current>span>small').textContent(),'Deciding');
  await p.evaluate(()=>{view.role='gm';N.renderAll()});
  await wait('.sal-gm .sal-stage canvas');
  for(const [w,h] of sizes)await checkHands(w,h,7);
  await p.evaluate(()=>{game.mg.pl.pop();N.renderAll()});
  await checkHands(320,568,6);
  assert.deepEqual(errors,[]);
  console.log('3D, maker seats, hand placement, GM focus, fixed camera, redraw, context loss and teardown OK');
}
(async()=>{
  const browser=await chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'});
  try{await check(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
