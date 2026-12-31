/* Run with Node 24, Playwright, Chrome and WebKit. Uses a fresh isolated context on loopback.
   WEBKIT_EXE and CHROME_PATH are optional browser executable overrides. */
const fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const assert = require('node:assert/strict'), pw = require('playwright');
const root = path.resolve(__dirname, '../..');
const types = {'.js':'text/javascript', '.html':'text/html', '.css':'text/css', '.svg':'image/svg+xml',
  '.png':'image/png', '.jpg':'image/jpeg', '.webp':'image/webp', '.json':'application/json', '.glb':'model/gltf-binary'};
const server = http.createServer((req,res) => {
  const name = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  const f = path.resolve(root, '.' + name + (name.endsWith('/') ? 'index.html' : ''));
  if (req.method !== 'GET' || !f.startsWith(root+path.sep) || name.includes('/.') || !fs.statSync(f,{throwIfNoEntry:false})?.isFile()) {
    res.writeHead(404); res.end(); return;
  }
  res.writeHead(200, {'Content-Type':types[path.extname(f)]||'application/octet-stream'});
  fs.createReadStream(f).pipe(res);
});
async function check(engine) {
  const opts = engine === 'webkit' ? {executablePath:process.env.WEBKIT_EXE} :
    (process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH} : {channel:'chrome'});
  const br = await pw[engine].launch(opts);
  try {
    const pg = await br.newPage({viewport:{width:1520,height:920},serviceWorkers:'block'}), errors = [];
    const url = 'http://127.0.0.1:'+server.address().port;
    await pg.route('**/*', route => /^(blob:|data:)/.test(route.request().url()) || route.request().url().startsWith(url+'/') ? route.continue() : route.abort());
    pg.on('pageerror',e=>errors.push(e.message)); pg.setDefaultTimeout(6000);
    const start = async () => {
      await pg.goto(url+'/tools/tests/preview.html');
      await pg.waitForFunction(()=>window.N?.TEST && !!document.querySelector('.chat .msgs'));
      await pg.evaluate(()=>{window.v = N.views[0];});
    };
    const click = s=>pg.locator(s+':visible').first().click();
    const chat = id=>click('[data-a=ch][data-v="'+id+'"]');
    const draft = pg.locator('textarea[data-i=draft]').first();
    await start(); await chat('gm'); await draft.fill('Keep this private');
    await chat('table'); assert.equal(await draft.inputValue(),''); await draft.press('Enter');
    assert.ok(await pg.evaluate(()=>!N.G.msgs.some(m=>m.text==='Keep this private')));
    await chat('gm'); assert.equal(await draft.inputValue(),'Keep this private');
    await pg.evaluate(()=>navigator.serviceWorker.dispatchEvent(new MessageEvent('message',{data:{open:'table'}})));
    assert.equal(await draft.inputValue(),'');
    await start(); await click('[data-a=split2]'); await click('[data-a=split2Go][data-v=table]');
    const column = active => pg.locator('.pcol'+(active?'.on':':not(.on)')+' textarea[data-i=draft]');
    await column(true).fill('Left draft'); await column(false).focus();
    await pg.keyboard.type('Right draft'); await pg.keyboard.press('Enter');
    assert.deepEqual(await pg.evaluate(()=>[N.G.msgs.at(-1).ch,N.G.msgs.at(-1).text]),['table','Right draft']);
    assert.equal(await column(false).inputValue(),'Left draft');
    await column(false).focus(); await pg.keyboard.press('Enter');
    assert.deepEqual(await pg.evaluate(()=>[N.G.msgs.at(-1).ch,N.G.msgs.at(-1).text]),['grp-road','Left draft']);
    console.log(engine,'drafts and split keyboard OK');
    await start();
    await pg.evaluate(()=>{
      v.role=N.G.role='p1';v.ui=N.newUi(v.role);v.ui.ch='dm-p1';N.renderAll();
      const read=FileReader.prototype.readAsDataURL;
      FileReader.prototype.readAsDataURL=function(...args){window.resumePhoto=()=>read.call(this,...args)};
      const pick=N.pickImage;
      N.pickImage=cb=>pick((...args)=>{cb(...args);window.finished=true});
      window.flushes=0;N.flushMessages=()=>flushes++;
    });
    const pick=async()=>{
      await pg.evaluate(()=>{window.finished=false;window.resumePhoto=null});
      const chooser=pg.waitForEvent('filechooser');await click('[data-a=picSend]');
      await (await chooser).setFiles(path.join(root,'img/icon-192.png'));await pg.waitForFunction(()=>!!window.resumePhoto);
    };
    const resume=async()=>{await pg.evaluate(()=>resumePhoto());await pg.waitForFunction(()=>window.finished)};
    const before=await pg.evaluate(()=>N.G.msgs.length);
    await draft.fill('Only for GM');await pick();await chat('table');await draft.fill('New draft');await resume();
    assert.equal(await draft.inputValue(),'New draft');assert.equal(await pg.evaluate(()=>N.G.msgs.length),before);
    await chat('dm-p1');assert.equal(await draft.inputValue(),'Only for GM');await pick();await resume();
    assert.deepEqual(await pg.evaluate(()=>[N.G.msgs.at(-1).ch,N.G.msgs.at(-1).text,flushes]),['dm-p1','Only for GM',1]);
    console.log(engine,'delayed and ordinary photo OK');
    await start();
    const scroll = await pg.evaluate(()=>{
      const g=N.G;
      g.msgs=Array.from({length:30000},(_,i)=>({id:'m'+i,ch:v.ui.ch,by:'p1',kind:'meta',t:Date.now()-5000*(30000-i),text:i===4?'Rarest keyword':'Another line '+i}));
      N.invalidateScenes();N.renderAll();
      const node=v.root.querySelector('.msgs'),mo=new MutationObserver(()=>{});
      mo.observe(node,{childList:true});
      g.msgs.push({...g.msgs.at(-1),id:'added',t:Date.now(),text:'Added'});
      N.invalidateScenes();N.renderAll();
      const adds=mo.takeRecords().flatMap(x=>[...x.addedNodes]).filter(x=>x.dataset?.mid);
      mo.disconnect();v.ui.cq='Rarest';v.ui.sheet='search';N.render(v);
      return adds.map(x=>x.dataset.mid);
    });
    assert.deepEqual(scroll,['added']);
    await click('[data-a=cqGo][data-v=m4]');await pg.waitForSelector('.msgs [data-mid=m4]');
    const count=()=>pg.locator('.msgs [data-mid]').count();
    assert.equal(await count(),150);await click('[data-a=newerMsgs]');assert.equal(await count(),150);
    await click('[data-a=moreMsgs]');await pg.waitForSelector('.msgs [data-mid=m4]');
    await click('[data-a=latestMsgs]');await pg.waitForSelector('.msgs [data-mid=added]');assert.equal(await count(),150);
    const calls=await pg.evaluate(()=>{
      const g=N.G;v.ui.tab='world';v.ui.wikiCal=true;v.ui.calV={m:1,y:'1201'};v.ui.calSel=4;
      g.calYear='1201';g.calDates={'grp-road':{m:0,d:1,y:'1201',w:1,t:Date.now()}};
      g.calEv=Array.from({length:15},(_,i)=>({id:'e'+i,title:'Test event',m:0,d:3+i,y:'1200',n:1,rep:{k:'month',by:'nth',n:1}}));
      let count=0;const orig=N.calAnchor;N.calAnchor=()=>{count++;return orig()};N.appHtml(v);N.calAnchor=orig;return count;
    });
    assert.equal(calls,1);
    console.log(engine,'30k history, paging, rolling update and calendar OK');
    await start();
    const log=await pg.evaluate(()=>{
      const g=N.G;g.msgs=['meta','pic','gif','dev','rp','pic','meta'].map((kind,i)=>({id:'m'+i,kind,ch:'grp-road',by:'gm',as:'Narrator',t:Date.now()+i,text:'sentinel-'+kind,
        ...(i===6?{fc:'test'}:{}),...(kind==='pic'?{pic:{u:i===5?'fs:photo':'data:image/png;base64,AA',w:1,h:1}}:{}),...(kind==='gif'?{gif:{u:'https://example.invalid/gif',w:1,h:1}}:{})}));
      g.msgs.push({...g.msgs[0],ch:'gm',id:'secret',text:'Other channel'});
      N.archiveImage=async id=>id==='photo'?'data:image/jpeg;base64,BB':'';
      const sel={ch:new Set(['grp-road']),meta:true,rp:true,roll:true};
      const md=N.buildExport(sel),json=JSON.parse(N.buildExport({...sel,json:true}));
      N.openSheet(v,'wipe',{});Object.assign(v.ui.wipe,{step:2,ch:'grp-road'});N.render(v);
      return [json.chats[0].entries.length,...['sentinel-pic','sentinel-gif','sentinel-dev'].map(s=>md.includes(s))];
    });
    assert.deepEqual(log,[6,true,true,true]);
    await click('[data-a=wipeExp]');await pg.waitForSelector('a[download]');
    assert.ok(await pg.locator('[data-a=wipeOk]').isDisabled());
    const download=pg.waitForEvent('download');
    await click('a[download]');
    const archive=JSON.parse(fs.readFileSync(await (await download).path(),'utf8'));
    assert.equal(archive.count,7);assert.equal(archive.messages.length,7);assert.equal(archive.messages[6].fc,'test');
    assert.equal(archive.messages[1].pic.u,'data:image/png;base64,AA');
    assert.equal(archive.pictures['fs:photo'],'data:image/jpeg;base64,BB');
    assert.ok(!JSON.stringify(archive).includes('Other channel'));
    const advance=async()=>{await click('[data-a=wipeOk]');await click('[data-a=wipeStep][data-v="3"]')};
    await pg.evaluate(()=>N.G.msgs[0].text='A same-size edit after download');
    await advance();
    assert.deepEqual(await pg.evaluate(()=>[v.ui.wipe.step,!!v.ui.wipe.url,N.G.msgs.length]),[2,false,8]);
    await click('[data-a=wipeExp]');await click('a[download]');await advance();
    await pg.locator('[data-i=wipeType]').fill(await pg.evaluate(()=>N.chName(v.ui.wipe.ch,'gm')));
    await pg.evaluate(()=>N.G.msgs.push({...N.G.msgs[0],id:'new'}));
    await click('[data-a=wipeGo]');
    assert.deepEqual(await pg.evaluate(()=>[v.ui.wipe.step,!!v.ui.wipe.url,N.G.msgs.length]),[2,false,9]);
    await pg.evaluate(()=>N.archiveImage=async()=> '');await click('[data-a=wipeExp]');
    assert.equal(await pg.locator('a[download]').count(),0);
    assert.ok(await pg.evaluate(()=>v.ui.wipe.report.includes('incomplete')));
    assert.ok(await pg.locator('[data-a=wipeOk]').isDisabled());
    await pg.evaluate(()=>{N.archiveImage=async()=> 'data:image/jpeg;base64,BB';N.openSheet(v,'grpDel',{c:'road'});N.render(v)});
    assert.ok(await pg.locator('[data-a=wipeOk]').isDisabled());
    await click('[data-a=wipeExp]');await click('a[download]');await advance();
    await pg.locator('[data-i=wipeType]').fill('incorrect');
    assert.ok(await pg.locator('[data-a=wipeGo]').isDisabled());
    await pg.locator('[data-i=wipeType]').fill(await pg.evaluate(()=>N.chName(v.ui.wipe.ch,'gm')));
    await click('[data-a=wipeGo]');
    assert.deepEqual(await pg.evaluate(()=>[N.G.groups.some(x=>x.id==='road'),N.G.msgs.map(m=>m.id)]),[false,['secret']]);
    console.log(engine,'full archive, missing attachment, stale export and group deletion safeguards OK');
    await start();
    for(const width of [760,768,951,1024,1160,1280,1360,1600]){
      await pg.setViewportSize({width,height:960});await pg.waitForTimeout(140);
      await pg.waitForFunction(()=>N.chatDrawer(v)===!!document.querySelector('.shell.chat-drawer'));
      const dims=await pg.evaluate(()=>{
        const h=document.querySelector('.chat>.top.dt'), t=h.querySelector('h1'),box=document.querySelector('.composer textarea');
        const blocked=[...h.querySelectorAll('button')].filter(el=>{const b=el.getBoundingClientRect();return b.width&&!el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))});
        return {w:h.clientWidth,title:t.clientWidth,box:box.clientWidth,blocked:blocked.map(x=>x.dataset.a)};
      });
      assert.ok(dims.w>=390&&dims.title>=100&&dims.box>=75&&!dims.blocked.length, width+' '+JSON.stringify(dims));
      if(width===768){await click('[data-a=shelfDt]');await chat('table');assert.equal(await pg.locator('.duo-scrim').count(),0);await click('[data-a=shelfDt]');await chat('grp-road')}
    }
    assert.deepEqual(errors,[]);console.log(engine,'tablet and desktop OK');
    await pg.goto(url+'/tools/tests/preview.html?firzhbal');
    await pg.waitForSelector('.fz-hand');
    const handsFit=async()=>assert.ok(await pg.evaluate(()=>{
      const seats=[...document.querySelectorAll('.fz-seat')];
      return seats.length===3 && seats.every(s=>{
        const box=s.getBoundingClientRect(), cards=[...s.querySelector('.fz-hand').children];
        return box.left>=0 && box.right<=innerWidth && cards.every(c=>{
          const r=c.getBoundingClientRect();
          return r.width>0 && r.height>0 && r.left>=box.left && r.right<=box.right && r.top>=box.top && r.bottom<=box.bottom;
        });
      });
    }),engine+' hand overflow at '+pg.viewportSize().width);
    for(const width of [320,390,768,1024,1920,1360]){
      await pg.setViewportSize({width,height:880});await pg.waitForTimeout(350);
      await handsFit();
      const sheet=await pg.locator('.mg-sheet').boundingBox();
      assert.ok(sheet.x>=0 && sheet.x+sheet.width<=width && sheet.y>=0 && sheet.y+sheet.height<=881);
      if(width<=720) assert.ok(Math.abs(sheet.width-width*.94)<1 && Math.abs(sheet.x-width*.03)<1);
      if(width>=1024) assert.ok(Math.abs(sheet.width-Math.min(860,width*.9))<2,engine+' table width '+sheet.width);
    }
    assert.equal(await pg.locator('.fz-hand .down').count(),2);
    await click('[data-v=fzHit]');await click('[data-v=fzHit]');
    await pg.waitForSelector('.fz-flip.showing');
    assert.equal(await pg.locator('.mg-result').count(),0);
    await pg.waitForSelector('.fz-flip',{state:'detached'});
    await pg.waitForSelector('.mg-result.win');
    assert.match(await pg.locator('.mg-result').innerText(),/You won!/);
    await handsFit();
    assert.deepEqual(await pg.evaluate(()=>[...document.querySelectorAll('.fz-hand')].map(h=>h.children.length)),[5,2,6]);
    assert.equal(await pg.locator('.fz-hand .down').count(),0);
    assert.match(await pg.locator('.mg-pot').innerText(),/Gold transferred/);
    assert.deepEqual(await pg.evaluate(()=>{N.renderAll();return [N.G.chars.c1.gold,N.G.chars.c2.gold,N.G.npcs[2].gold]}),[90,90,120]);
    const table=await pg.locator('.mg-sheet-in').getAttribute('data-mg');
    await click('[data-v=fzNext]');
    assert.equal(await pg.locator('.mg-sheet-in').getAttribute('data-mg'),table);
    assert.match(await pg.locator('.mg-pot').innerText(),/Hand 2/);
    assert.equal(await pg.locator('.mgm.g-firz').count(),1);
    // Keep the local seat below every opponent, including six-person games.
    await pg.evaluate(()=>{
      const game=N.G.msgs.find(m=>m.mg?.id==='sample').mg;
      for(const npc of N.G.npcs.slice(3,6)) game.pl.push({k:'n:'+npc.name,n:npc.name,npc:npc.id,guest:true});
      N.renderAll();
    });
    const seats=await pg.locator('.fz-seat').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().top));
    assert.equal(seats.length,6);assert.equal(seats[0],seats[2]);assert.ok(seats.slice(0,5).every(top=>top<seats[5]));
    assert.deepEqual(errors,[]);console.log(engine,'Bluffer’s hands and payout OK');
    for(const game of ['bluff','gamb','fanik','gorfog']){
      await pg.goto(url+'/tools/tests/preview.html?tavern='+game);
      await pg.waitForSelector('.mg-sheet');
      await pg.evaluate(()=>{N.gfxSet('max');N.renderAll()});
      const scene=game==='bluff'||game==='gamb'?'table':game;
      const scrim=await pg.locator('.scrim:has(+ .mg-sheet)').evaluate(el=>getComputedStyle(el).backgroundImage);
      assert.equal(scrim,'none');
      const background=()=>pg.locator('.mg-sheet-in').evaluate(el=>getComputedStyle(el,'::before').backgroundImage);
      await pg.waitForSelector('.gf-die.roll',{state:'detached'});
      await click('[data-v=panel][data-k=Rules]');await pg.waitForSelector('.mg-help section p');
      await pg.evaluate(()=>N.renderAll());
      await click('[data-v=panel][data-k=Rules]');await pg.waitForSelector('.mg-help section',{state:'detached'});
      // the GM's End button stays in view, not tucked away in a menu
      assert.equal(await pg.locator('.mg-gm [data-v=end]:visible').count(),1);
      assert.ok((await background()).includes('/tavern/'+scene+'.webp'));
      await pg.evaluate(()=>{N.gfxSet('low');N.renderAll()});
      assert.ok(!(await background()).includes('/tavern/'));
      await pg.evaluate(()=>{N.gfxSet('max');N.renderAll()});
      for(const width of [320,390,768,1360]){
        await pg.setViewportSize({width,height:844});await pg.waitForTimeout(160);
        const fits=await pg.locator('.mg-sheet').evaluate(e=>{
          const r=e.getBoundingClientRect();
          return r.x>0 && r.y>0 && r.right<innerWidth && r.bottom<innerHeight &&
            [...e.querySelectorAll('.sh-b,.sh-h,.sh-f')].every(el=>el.scrollWidth<=el.clientWidth+1);
        });
        assert.ok(fits,engine+' '+game+' too wide at '+width);
        if(game==='bluff')await handsFit();
      }
      await pg.setViewportSize({width:390,height:844});
      if(game==='bluff'||game==='gamb'){
        assert.equal(await pg.locator('.fz-hand .down').count(),game==='bluff'?2:1);
        await click(game==='bluff'?'[data-v=fzDbl]':'[data-v=fzStand]');
        await pg.waitForSelector('[data-v=fzNext]');
      }else if(game==='fanik'){
        await click('[data-v=fkTap][data-k="n:7"]');
        await pg.waitForSelector('.fk-chip');
        await click('[data-v=fkUndo]');
        assert.equal(await pg.locator('.fk-chip').count(),0);
        await click('[data-v=mode][data-k=one]');await click('[data-v=fkTap][data-k=moon]');
        assert.equal(await pg.locator('.fk-c.mine[data-k=moon] .fk-chip').count(),1);
        await click('[data-v=mode][data-k=row]');await click('[data-v=fkTap][data-k="n:8"]');
        assert.match(await pg.locator('.fk-book').innerText(),/Row 7, 8, 9/);
        await click('[data-v=mode][data-k=two]');await click('[data-v=fkTap][data-k="n:4"]');await click('[data-v=fkTap][data-k="n:8"]');
        assert.match(await pg.locator('.fk-book').innerText(),/Corner 4, 5, 7, 8/);
        await click('[data-v=fkSpin]');
        await pg.waitForSelector('.fk-wheel.spin');
        await pg.waitForSelector('.fk-wheel.spin',{state:'detached',timeout:8500});
        const landed=await pg.locator('.fk-rot').evaluate(el=>{
          const matrix=new DOMMatrix(getComputedStyle(el).transform);
          const angle=(360-Math.atan2(matrix.b,matrix.a)*180/Math.PI)%360;
          const wedges=el.querySelectorAll('.fk-p text');
          return wedges[Math.floor(angle*wedges.length/360)].textContent;
        });
        assert.equal(landed,await pg.locator('.fk-ball').textContent());
      }else{
        await click('[data-v=gfRoll]');
        await pg.waitForSelector('.gf-die.roll');
        await pg.waitForSelector('.gf-die.roll',{state:'detached'});
        assert.equal(await pg.locator('.gf-seat:not(.me) :is(.gf-die,.gf-mini):not(.back)').count(),0);
        assert.equal(await pg.locator('.gf-seat.me .gf-die.fp').count(),3);
        assert.equal(await pg.locator('.gf-seat.me .gf-mini.fv').count(),2);
        assert.equal(await pg.locator('.gf-seat.me .gf-mini.fd').count(),1);
        await click('[data-v=gfBet][data-k=a]');
        assert.match(await pg.locator('.mg-pot').innerText(),/40 gold/);
      }
    }
    await click('.mg-icon[aria-label="Close table"]');
    await pg.waitForSelector('.mg-sheet',{state:'detached'});
    await click('.mgm.g-gorfog [data-v=game]');await pg.waitForSelector('.mg-sheet');
    assert.match(await pg.locator('.mg-pot').innerText(),/40 gold/);
    await click('.mg-gm [data-v=end]');
    assert.equal(await pg.locator('.mg-sheet .sh-f').count(),0);
    assert.doesNotMatch(await pg.locator('.mg-sheet').innerText(),/Your turn/);
    // A player at the table can see their own private card and no GM actions.
    await pg.emulateMedia({reducedMotion:'reduce'});
    await pg.goto(url+'/tools/tests/preview.html?tavern=bluff');
    await pg.waitForSelector('.fz-hand');
    await pg.evaluate(()=>{
      const v=N.views[0], m=N.G.msgs.find(m=>m.mg?.id==='tavern');
      v.role='p1';delete m.mv.p1;m.mg.hands[0].t=Date.now();N.renderAll();
    });
    assert.match(await pg.locator('.fz-seat.me').innerText(),/Brann/);
    assert.equal(await pg.locator('.fz-seat.me .fz-mine').count(),1);
    assert.equal(await pg.locator('.fz-hand .down').count(),2);
    assert.equal(await pg.locator('.mg-gm,.fz-flip,.fz-slide').count(),0);
    await click('[data-v=fzHit]');
    assert.equal(await pg.locator('.fz-seat.me .fz-hand>*').count(),3);
    assert.equal(await pg.locator('.fz-flip').count(),0);
    await pg.emulateMedia({reducedMotion:'no-preference'});
    assert.deepEqual(errors,[]);console.log(engine,'Minigame windows OK');
    await pg.goto(url+'/tools/tests/preview.html?tavern=gamb&deal');
    await pg.waitForSelector('.fz-flip');
    await click('[data-v=fzHit]');
    await pg.waitForSelector('.fz-dealer .fz-flip.showing');
    assert.equal(await pg.locator('.mg-result').count(),0);
    await pg.waitForSelector('.mg-result.win');
    assert.match(await pg.locator('.mg-result').innerText(),/\+10 gold/);
    await pg.goto(url+'/tools/tests/preview.html?tavern=bluff');
    await click('[data-v=fzHit]');await click('[data-v=fzHit]');
    await pg.waitForSelector('.mg-result.bust');
    assert.match(await pg.locator('.mg-result').innerText(),/Bust!/);
    await pg.goto(url+'/tools/tests/preview.html?tavern=gorfog&finish');
    await click('[data-v=gfRoll]');
    await pg.waitForSelector('.mg-result.win');
    assert.match(await pg.locator('.mg-result').innerText(),/\+20 gold/);
    await pg.goto(url+'/tools/tests/preview.html?gorfog');
    await pg.waitForSelector('.gf-seat');
    const purses=()=>pg.evaluate(()=>[N.G.chars.c1.gold,N.G.npcs[2].gold]);
    const stake=await pg.locator('.mg-pot').innerText();
    assert.equal(await pg.locator('.gf-die.roll').count(),0);
    assert.match(stake,/8 gold/);assert.match(stake,/Round 2 of 4/);assert.match(stake,/Ante 2 gold/);
    assert.equal(await pg.locator('.mg-result').count(),0);
    pg.once('dialog',dialog=>dialog.dismiss());
    await click('[data-v=void]');
    assert.deepEqual(await purses(),[100,100]);
    await click('[data-v=retry]');
    assert.deepEqual(await purses(),[104,96]);
    assert.equal(await pg.locator('.mg-result').count(),1);
    await pg.reload();await pg.waitForSelector('.gf-seat');
    pg.once('dialog',dialog=>dialog.accept());
    await click('[data-v=void]');
    assert.deepEqual(await purses(),[100,100]);
    assert.match(await pg.locator('.mg-warn').innerText(),/ended without payout/);
    assert.equal(await pg.locator('[data-v=retry],.mg-result').count(),0);
    assert.deepEqual(errors,[]);console.log(engine,'Gorfog hold, confirmation and retry OK');
  }finally{await br.close()}
}
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  try{for (const engine of ['chromium','webkit'])await check(engine)}finally{server.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
