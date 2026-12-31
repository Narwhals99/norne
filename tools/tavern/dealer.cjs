// Reproduce the house dealer with the local Norne character maker, without a campaign.
const {chromium}=require('playwright'), assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path');
const root=path.resolve(__dirname,'../..'), origin='http://127.0.0.1:8766';
const spec={id:'salon-crow',salon:true,weapon:'sword',look:{body:'male',race:'kenku',head3:'crow',height:65,skin:'Raven black',hair:'none',outfit:'fancy',style:{fancy:1}}};
(async()=>{
  const browser=await chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'});
  try {
    const p=await browser.newPage({serviceWorkers:'block'});
    await p.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.origin!==origin)return route.abort();
      if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><body>'});
      const file=path.resolve(root,'.'+decodeURIComponent(url.pathname));
      if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return route.abort();
      return route.fulfill({path:file});
    });
    await p.goto(origin);
    const result=await p.evaluate(spec=>new Promise((resolve,reject)=>{
      const frame=document.createElement('iframe');
      setTimeout(()=>reject(Error('Dealer export timeout')),120000);
      addEventListener('message',e=>{
        if(e.origin!==location.origin||e.source!==frame.contentWindow||e.data?.type!=='norne-figbake'||e.data.id!==spec.id)return;
        resolve({...e.data,head:frame.contentWindow.__viewer?.cur?.lzShown});
      });
      frame.src='/maker/index.html?bake=1&lod&gfx=medium#'+encodeURIComponent(JSON.stringify(spec));
      document.body.appendChild(frame);
    }),spec);
    assert(!result.error,result.error);assert.equal(result.head,'crow');
    const d=result.data;
    assert.equal(d.clips.guard.frames,1);
    assert.deepEqual(d.bones,JSON.parse(fs.readFileSync(path.join(root,'fight/npc/a-p07.json'))).bones);
    delete d.made;
    const target=path.join(root,'art/ui/tavern/dealer.json');
    fs.writeFileSync(target,JSON.stringify(d)+'\n');
    console.log('Dealer:',d.tris,'triangles,',fs.statSync(target).size,'bytes');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
