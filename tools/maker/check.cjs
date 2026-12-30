// Run with Playwright on NODE_PATH. All pages, assets and cards are local fixtures.
// Set CHROME_PATH for system Chrome and MAKER_SCREENSHOTS to a directory for review.
const {chromium} = require('playwright');
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const repo = path.resolve(__dirname, '../..'), base = 'http://127.0.0.1:8766/';
const read = file => fs.readFileSync(path.join(repo, file), 'utf8');
const app = read('js/app.js');
const frame = app.slice(app.indexOf('N.makerFrame = '), app.indexOf('/* iPhones and iPads have no back button', app.indexOf('N.makerFrame = ')));
const launch = app.slice(app.indexOf("case 'makerOpen':"), app.indexOf("case 'fightAreas':"));
const shell = '<!doctype html><body><script>const N=window.N={};</script><script src="/js/gfx.js"></script><script>' +
  frame + 'const gm=true, g=N.G={chars:{pc:{id:"pc"}},npcs:[{id:"a",name:"Alpha",look3d:{race:"human",headSize:114,face:"hero"}},' +
  '{id:"b",name:"Beta",look3d:{race:"human",headSize:124}}]},G=()=>g;N.me=()=>({uid:"synthetic"});N.renderAll=()=>{};' +
  'N.takeMakerLook=id=>window.saved=JSON.parse(localStorage.getItem("norne-maker-out-"+id));' +
  'N.makerHandoffVersion=2;function pick(val){switch("makerOpen"){' + launch + '}}</script>';
const snap = async (p,name) => {
  if (process.env.MAKER_SCREENSHOTS) await p.screenshot({path:path.join(process.env.MAKER_SCREENSHOTS, name+'.png')});
};
async function run(browser) {
  const ctx = await browser.newContext({viewport:{width:390,height:844}});
  let fail = '', pending, release, delay;
  const heads = [];
  await ctx.route('**/*', async route => {
    const url = route.request().url();
    if (!url.startsWith(base)) return route.abort();
    let file = new URL(url).pathname.slice(1);
    if (file === 'fixture') return route.fulfill({contentType:'text/html',body:shell});
    if (file.endsWith('/')) file += 'index.html';
    if (delay?.file===file) { const {started,gate}=delay; delay=null; started(); await gate; }
    if (file.includes('heads-')) heads.push(file);
    if (fail==='stale' && file==='maker/index.html') return route.fulfill({contentType:'text/html',body:'<button>Old Save</button>'});
    if (file === fail) return route.fulfill({status:404,body:'Missing fixture'});
    const dest = path.resolve(repo, file);
    if (!dest.startsWith(repo+path.sep) || !fs.existsSync(dest)) return route.abort();
    return route.fulfill({path:dest});
  });
  function hold(file) {
    let started;
    pending = new Promise(r => started=r);
    const gate = new Promise(r => release=r);
    delay={file,started,gate};
  }
  const page = async (level='low', gl=true) => {
    const p = await ctx.newPage();
    p.setDefaultTimeout(15000);
    if (!gl) await p.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(k,...args) {return k.includes('webgl') ? null : get.call(this,k,...args)};
    });
    await p.goto(base+'fixture');
    await p.evaluate(l => N.gfxSet(l),level);
    return p;
  };
  const open = (p, id='npc:a') => p.evaluate(val => pick(val), id);
  const ready = async p => {
    await p.frameLocator('iframe').locator('#mk-back').waitFor();
    const f = p.frames()[1];
    await f.waitForFunction(()=>window.__viewer?.ready);
    return f;
  };
  const close = async p => p.waitForFunction(()=>!document.querySelector('#makerfr'));
  let a=await page(), b=await page();
  hold('maker/index.html');
  await open(a); await pending; await open(b,'npc:b'); release();
  let fa=await ready(a),fb=await ready(b);
  assert.equal(await fa.evaluate(()=>__viewer.lookGet().headSize),114);
  assert.equal(await fb.evaluate(()=>__viewer.lookGet().headSize),124);
  assert.deepEqual(heads,[]);
  await fa.evaluate(()=>{ __viewer.setHead(128); document.querySelector('#mk-save').click() });
  await close(a);
  assert.equal(await a.evaluate(()=>saved.cid),'npc:a');
  assert.equal(await a.evaluate(()=>saved.look.headSize),128);
  await fb.evaluate(()=>{ __viewer.setHead(121); document.querySelector('#mk-save').click() });
  await close(b);
  assert.equal(await b.evaluate(()=>saved.cid),'npc:b');
  assert.equal(await a.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('norne-maker-out-')).length),2);
  console.log('PASS isolated launches and saves');
  await a.close(); await b.close();

  a=await page('low',false);
  await open(a);
  await a.frameLocator('iframe').locator('#mk-back').click();
  await close(a);await a.close();
  a=await page();fail='maker/index.html';await open(a);
  await a.locator('#makerfr > button').click();await close(a);await a.close();fail='';
  console.log('PASS Back with WebGL disabled and failed frame navigation');

  a=await page();fail='stale';await open(a);
  await a.locator('#makerfr > button').waitFor();
  assert.equal(await a.locator('iframe').isVisible(),false);
  await a.locator('#makerfr > button').click();await close(a);fail='';
  await a.evaluate(()=>{delete N.makerHandoffVersion;localStorage.setItem('norne-maker-in', JSON.stringify({cid:'npc:b'}))});
  await open(a);
  await a.frameLocator('iframe').locator('#status').filter({hasText:'reload'}).waitFor();
  assert.equal(await a.frameLocator('iframe').locator('#mk-save').isVisible(),false);
  await a.frameLocator('iframe').locator('#mk-back').click();await close(a);await a.close();
  console.log('PASS incompatible editor or sync versions cannot save to a legacy slot');

  a=await page();fail='maker/assets/face-hero-lod.glb';await open(a);
  await a.frameLocator('iframe').locator('#mk-retry').waitFor();
  assert.equal(await a.frames()[1].evaluate(()=>document.getElementById('mk-save').disabled),true);
  await snap(a,'maker-retry');
  fail='';await a.frameLocator('iframe').locator('#mk-retry').click();
  fa=await ready(a);assert.equal(await fa.evaluate(()=>__viewer.lookGet().face),'hero');
  await a.evaluate(()=>{window.put=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw new Error('Quota')}});
  await fa.evaluate(()=>{ __viewer.setHead(122);__viewer.lookSave() });
  await fa.locator('#status').filter({hasText:'Free some space'}).waitFor();
  assert.equal(await a.evaluate(()=>window.saved),undefined);
  await a.evaluate(()=>Storage.prototype.setItem=window.put);
  await fa.evaluate(()=>{__viewer.setHead(122);__viewer.lookSave()});await close(a);
  assert.equal(await a.evaluate(()=>saved.look.face),'hero');
  console.log('PASS missing face blocks save and retry restores original selection');

  await open(a,'pc');fa=await ready(a);
  hold('maker/assets/heads-kenku.json');
  await fa.evaluate(()=>{__viewer.setRace('kenku')}); await pending;
  assert.equal(await fa.evaluate(()=>__viewer.lookSave()),false);
  await fa.evaluate(()=>__viewer.setRace('human')); release();
  await fa.waitForFunction(()=>document.getElementById('mk-save').disabled===false);
  assert.equal(await fa.evaluate(()=>__viewer.state.race),'human');
  fail='maker/assets/heads-bugfolk.json';
  await fa.evaluate(()=>__viewer.setRace('bugfolk'));
  assert.equal(await fa.evaluate(()=>__viewer.lookSave()),false);
  fail='';await fa.locator('#mk-retry').click();
  await fa.waitForFunction(()=>__viewer.state.race==='bugfolk'&&!!__viewer.cur.lzShown);
  for (const id of ['lizardfolk','fishfolk','kenku']) {
    await fa.evaluate(r=>__viewer.setRace(r),id);
    await fa.waitForFunction(r=>__viewer.state.race===r && !!__viewer.cur.lzShown && __viewer.cur.lzShown===__viewer.state.lzHead,id);
  }
  assert.equal(heads.filter(x=>x.endsWith('heads-kenku.json')).length,1);
  await fa.evaluate(async()=>{await __viewer.setOutfit('briar');__viewer.setTab('outfit')});
  await fa.waitForTimeout(500);await snap(a,'maker-low-phone');
  await fa.locator('#mk-save').click();await close(a);
  assert.equal(await a.evaluate(()=>saved.cid),'pc');
  assert.equal(await a.evaluate(()=>saved.look.race),'kenku');
  assert.ok(await a.evaluate(()=>saved.shot?.src));
  console.log('PASS on-demand heads, out of order selection, retry, player shot');
  await a.close();

  a=await page('max');await a.setViewportSize({width:1360,height:850});
  await a.evaluate(()=>{N.TEST=true;g.npcs[0].look3d={race:'kenku',head3:'crow',outfit:'briar',body:'female',skin:'Raven black'}});
  const prior=await a.evaluate(()=>Object.keys(localStorage).length);
  await open(a);fa=await ready(a);
  await fa.waitForFunction(()=>__viewer.cur.lzShown==='crow');
  await fa.evaluate(()=>__viewer.setTab('outfit'));await fa.waitForTimeout(800);
  await snap(a,'maker-max-desktop'); await fa.locator('#mk-save').click();await close(a);
  assert.equal(await a.evaluate(()=>g.npcs[0].look3d.head3),'crow');
  assert.equal(await a.evaluate(()=>Object.keys(localStorage).length),prior);
  console.log('PASS saved Kenku, test-table isolation, Low/Max layouts');
  for (const race of ['human','kenku']) {
    const result=await a.evaluate(id=>new Promise(resolve=>{
      const f=document.createElement('iframe');
      const on=e=>{if(e.source!==f.contentWindow||e.data?.type!=='norne-figbake')return;
        removeEventListener('message',on);f.remove();resolve(e.data.error||e.data.data?.id)};
      addEventListener('message',on);
      f.src='/maker/index.html?bake=1&lod#'+encodeURIComponent(JSON.stringify({id,look:{race:id,head3:id==='kenku'?'jay':null},weapon:'sword'}));
      document.body.appendChild(f);
    }),race);
    assert.equal(result,race);
  }
  console.log('PASS hidden human and Kenku recordings');
  await ctx.close();
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH, args:['--enable-unsafe-swiftshader']});
  try {await run(browser)} finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
