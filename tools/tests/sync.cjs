/* node tools/tests/sync.cjs. Node 22+. No network, SDK credentials or live data. */
'use strict';
const path = require('node:path'), fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict');
const source = path.resolve(__dirname,'../..');
const read = file => fs.readFileSync(path.join(source,'js',file+'.js'),'utf8');
const core = read('core'), sync = read('sync'), notes = read('notes');
const pause = () => new Promise(resolve => setImmediate(resolve));
const no = () => {};
const asDoc = (id,data)=>({id,data:()=>structuredClone(data)});
const snapshot = (data,fromCache=false) => ({metadata:{fromCache},data:()=>structuredClone(data),exists:()=>data!=null});
const query = (rows,fromCache=false,changes) => {
  const docs = Object.entries(rows).map(([id,d])=>asDoc(id,d));
  return {metadata:{fromCache},docs,docChanges:()=>changes||docs.map(doc=>({doc,type:'added'}))};
};
const members = {leader:{role:'gm',name:'Leader'},a:{role:'p1',seat:'p1',name:'A'},b:{role:'p2',seat:'p2',name:'B'}};
const note = {id:'n',text:'draft 1',title:'A note',t:1};
const msg = {id:'m1',by:'p1',kind:'meta',text:'original',ch:'table',t:5,aud:['*'],roll:null};
async function make(role='p1',opt={}){
  const writes = [], warnings = [], deletions = [], timers = new Map(), listeners = new Map(), events = {}, storage = opt.storage || new Map();
  let now = 0, last = 0;
  const set = (fn,ms)=>{const id=++last;timers.set(id,{at:now+ms,fn});return id;};
  const tick = ms=>{const end=now+ms;for(;;){const first=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];if(!first||first[1].at>end) break;const [id,{at,fn}]=first;now=at;timers.delete(id);fn();}now=end;};
  const emit = (k,...args)=>(events[k]||[]).forEach(fn=>fn(...args));
  const world = {
    crypto,TextEncoder,URL,URLSearchParams,console:{log:no,error:e=>warnings.push(e.code||String(e)),warn:(...a)=>warnings.push(a.join(' '))},
    location:{search:'',reload:()=>writes.push({op:'reload'})},
    addEventListener:(k,fn)=>(events['win:'+k]??=[]).push(fn),
    document:{hidden:false,activeElement:null,addEventListener:(k,fn)=>(events[k]??=[]).push(fn)},
    setTimeout:set,clearTimeout:id=>timers.delete(id),
    localStorage:{get length(){return storage.size;},key:i=>[...storage.keys()][i],getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
    indexedDB:{databases:async()=>[{name:'norne-fig3d'},{name:'unrelated-project'}],deleteDatabase:n=>deletions.push(n)},
  };
  world.window=world;
  const ctx = vm.createContext(world);
  const run = (src,filename)=>vm.runInContext(src,ctx,{filename});
  run(core,'core.js'); run(notes,'notes.js');
  const end = sync.lastIndexOf('})();');assert(end>0);
  run(sync.slice(0,end)+'N.__start = (backend,role,warm)=>{F=backend;WARM=warm;CACHED=!!backend.getDocsFromCache;db={};V={ui:{}};ME={uid:role==="gm"?"leader":"a",role,seats:[]};return start(role);};'+sync.slice(end),'sync.js');
  const N = world.N, g = N.G;
  Object.assign(N,{render:no,renderAll:no,newUi:()=>({}),toast:(_,t)=>warnings.push(t),toastAll:t=>warnings.push(t),plFor:()=>({p:[]})});
  const card=(id,player,fields)=>({...N.blankChar(id,player),name:id,short:id,built:true,...fields});
  const cards={pc1:JSON.stringify(card('pc1','p1')),pc2:JSON.stringify(card('pc2','p2'))};
  const fixtures = {
    'game/chars':snapshot(cards), members:query(members), 'msgs:*':query({m1:msg}), 'msgs:p1':query({}),
    'groups:p1':query({}),msgs:query({m1:msg}),groups:query({}), 'notes/p1':snapshot({n_n:JSON.stringify(note)}), ...opt.fixtures
  };
  const write=(op,ref,data,extra)=>{writes.push({at:now,op,ref,data:structuredClone(data),extra:structuredClone(extra)});return Promise.resolve();};
  const counter=opt.counter||{last:0};
  const F = {
    waitForPendingWrites:async()=>{},
    runTransaction:async(db,handler)=>handler({
      get:async ref=>ref==='gm/seatCounter'?snapshot(counter):fixtures.members.docs.find(d=>'members/'+d.id===ref),
      set:(ref,fields)=>{Object.assign(counter,fields);write('counter',ref,fields);},
      update:(ref,fields)=>write('update',ref,fields),
    }),
    doc:(_, ...segs)=>segs.join('/'),collection:(_,p)=>p,query:(c,a)=>c+':'+a,where:(_,__,q)=>q,
    onSnapshot:(ref,...args)=>{
      const ok=args.find(f=>typeof f==='function'),bad=args.at(-1);
      listeners.set(ref,{ok,bad});
      if(opt.start?.[ref])opt.start[ref](ok,bad);
      else ok(fixtures[ref]||opt.snap?.(ref)||snapshot(null));
      return no;
    },
    getDoc:async()=>snapshot(null),
    setDoc:(p,d,e)=>write('set',p,d,e),deleteDoc:p=>write('delete',p),updateDoc:(p,d,e)=>write('update',p,d,e),
    deleteField:()=>'[delete]', FieldPath:class {constructor(...parts){this.parts=parts;}},
    signOut:()=>write('signOut'),terminate:()=>write('terminate'),clearIndexedDbPersistence:()=>write('clear'),
    writeBatch:()=>({set:(p,d,e)=>write('batchSet',p,d,e),delete:p=>write('batchDelete',p),update:(p,d)=>write('batchUpdate',p,d),commit:()=>write('batchCommit')}),
    ...opt.F,
  };
  const pending=N.__start(F,role,!!opt.warm);
  await pause();
  if (opt.beforeLive) await opt.beforeLive({N,g,writes,tick});
  await pending;
  await pause();
  tick(1000); await pause();
  writes.length=0;
  return {N,g,world,tick,emit,storage,cards,warnings,deletions,writes,F,recv:(ref,s)=>listeners.get(ref).ok(s),msgs:()=>writes.filter(x=>x.ref?.startsWith('msgs/'))};
}

async function main(){
  // A terminal read error after a cached result never counts as server confirmation.
  for (const path of ['gm/misc','game/meta','groups','members','msgs']) {
    const cached = path==='groups' ? query({},true) : path==='members' ? query(members,true) :
      path==='msgs' ? query({m1:msg},true) : snapshot({},true);
    const s=await make('gm',{warm:true,start:{[path]:(ok,fail)=>{ok(cached);fail({code:'resource-exhausted'});}}});
    assert(!s.N.campaignReady(),path+' still needs the server');
    assert(!s.N.chatReady());
    s.g.calYear='1201';s.N.syncNow();s.tick(500);await pause();
    assert(!s.writes.some(w=>w.ref?.startsWith('game/') || w.ref?.startsWith('gm/')));
    assert([...s.storage.keys()].some(k=>k.startsWith('norne-unsynced-')));
  }
  // Offline replay must not replace a server collection with the older copy that was edited.
  {
    const s=await make('gm',{warm:true,fixtures:{'gm/misc':snapshot({pics:'[]'},true),'gm/wiki':snapshot({},true)}});
    const pics=[{id:'photo',src:'fs:existing'}],book={id:'book',title:'Existing',gm:true,o:0};
    s.recv('gm/misc',snapshot({pics:JSON.stringify(pics)}));s.recv('gm/wiki',snapshot({book:JSON.stringify(book)}));
    s.tick(500);await pause();
    assert.equal(s.g.pics[0].id,'photo');assert.equal(s.g.wiki[0].id,'book');
    assert(!s.writes.some(w=>w.op.toLowerCase().includes('delete')||w.ref==='gm/wiki'||w.ref==='gm/misc'&&w.data.pics));
    assert(!s.storage.has('norne-unsynced-leader-gm'));
  }
  for (const restart of [false,true]) {
    const old={id:'old',src:'fs:old',name:'Before'},remote={id:'remote',src:'fs:remote'},local={id:'local',src:'fs:local'};
    const book={id:'book',title:'Lore',gm:true,parts:[{id:'a',text:'Before'},{id:'b',text:'Second'}]};
    const current={...book,parts:[book.parts[0],{id:'b',text:'Server edit'},{id:'c',text:'New section'}]};
    const misc=(pics,rnotes)=>({pics:JSON.stringify(pics),rnotes:JSON.stringify(rnotes)});
    const server={'gm/misc':snapshot(misc([{...old,dir:'new'},remote],{one:{text:'A'},two:{text:'B'}})),
      'gm/wiki':snapshot({book:JSON.stringify(current)})};
    const first=await make('gm',{warm:true,fixtures:{
      'gm/misc':snapshot(misc([old],{one:{text:'A'}}),true),'gm/wiki':snapshot({book:JSON.stringify(book)},true)}});
    first.g.pics[0].name='Local name';first.g.pics.unshift(local);first.g.rnotes.three={text:'C'};
    first.g.wiki[0].parts[0].text='Offline edit';first.emit('win:pagehide');
    const s=restart?await make('gm',{storage:first.storage,fixtures:server}):first;
    if(!restart){for(const [key,doc] of Object.entries(server))s.recv(key,doc);s.tick(500);await pause();}
    assert.deepEqual(JSON.parse(JSON.stringify(s.g.pics)),[local,{...old,name:'Local name',dir:'new'},remote]);
    assert.deepEqual(Object.keys(s.g.rnotes).sort(),['one','three','two']);
    assert.deepEqual(Array.from(s.g.wiki[0].parts,p=>p.text),['Offline edit','Server edit','New section']);
    assert(!s.storage.has('norne-unsynced-leader-gm'));
    if(!restart){
      const data=s.writes.find(w=>w.ref==='gm/misc').data;
      assert.equal(JSON.parse(data.pics).length,3);assert(JSON.parse(data.rnotes).two);
      assert.equal(JSON.parse(s.writes.find(w=>w.ref==='gm/wiki').data.book).parts.length,3);
    }
  }
  for(const consent of [false,true]){
    // A same-field conflict remains local. Only download it after explicit consent.
    const s=await make('gm',{warm:true,fixtures:{'gm/misc':snapshot({pics:JSON.stringify([{id:'p',name:'Before'}])},true)}});
    let prompts=0,downloads=0;
    s.world.confirm=()=>{prompts++;return consent;};
    s.world.Blob=Blob;s.world.URL={createObjectURL:()=> 'blob:preview',revokeObjectURL:no};
    s.world.document.body={appendChild:no};s.world.document.createElement=()=>({click:()=>downloads++,remove:no});
    s.g.pics[0].name='Local';s.emit('win:pagehide');
    s.recv('gm/misc',snapshot({pics:JSON.stringify([{id:'p',name:'Server'}])}));s.tick(500);await pause();
    s.N.syncNow();s.tick(500);await pause();
    assert.equal(prompts,1);assert.equal(downloads,consent?1:0);
    assert.equal(s.g.pics[0].name,'Server');assert(s.storage.get('norne-unsynced-leader-gm').includes('Local'));
  }
  for (const mode of ['sameField','deletedOnServer','deletedLocally','nestedDelete']) {
    const key='norne-unsynced-leader-gm',old={id:'book',title:'Lore',text:'Old',gm:true,parts:[{id:'a',text:'Original'}]};
    const first=await make('gm',{warm:true,fixtures:{'gm/wiki':snapshot({book:JSON.stringify(old)},true)}});
    if(mode==='deletedLocally')first.g.wiki.splice(0,1);
    else if(mode==='nestedDelete')first.g.wiki[0].parts=[];
    else first.g.wiki[0].text='Local draft';
    first.emit('win:pagehide');
    const updated={...old,text:'Latest',parts:[{id:'a',text:'Server change'}]};
    const fixtures={'gm/wiki':snapshot(mode==='deletedOnServer'?{}:{book:JSON.stringify(updated)})};
    const s=await make('gm',{storage:first.storage,fixtures});
    if(mode==='deletedOnServer')assert.equal(s.g.wiki.length,0);
    else{assert.equal(s.g.wiki[0].text,'Latest');assert.equal(s.g.wiki[0].parts[0].text,'Server change');}
    assert(s.storage.has(key));assert(s.warnings.some(w=>/conflict/i.test(w)));
    if(mode==='sameField')assert(s.storage.get(key).includes('Local draft'));
    const second=await make('gm',{storage:s.storage,fixtures});
    assert(second.storage.has(key));assert.equal(second.g.wiki[0]?.text,mode==='deletedOnServer'?undefined:'Latest');
  }
  {
    const s=await make('p1',{warm:true,fixtures:{'game/meta':snapshot({},true)}});
    s.g.chars.pc1.fp=2;s.emit('win:pagehide');
    s.recv('game/chars',snapshot({...s.cards,pc1:JSON.stringify({...JSON.parse(s.cards.pc1),fp:1})}));
    s.recv('game/meta',snapshot({}));s.tick(500);await pause();
    assert.equal(s.g.chars.pc1.fp,1);assert(s.storage.has('norne-unsynced-a-p1'));
    assert(!s.writes.some(w=>w.ref==='game/chars'&&JSON.parse(w.data.pc1).fp===2));
  }
  {
    const {N,deletions,writes}=await make();
    await N.wipeDevice();
    assert.deepEqual(deletions,[]);
    assert(writes.some(w=>w.op==='clear'));
  }
  {
    const {g,cards,writes,tick,emit,recv}=await make();
    g.chars.pc1.fp=2; emit('click');tick(100);
    recv('game/chars',snapshot({...cards,
      pc1:JSON.stringify({...JSON.parse(cards.pc1),name:'fresh'}),
      pc2:JSON.stringify({...JSON.parse(cards.pc2),fp:1})}));
    tick(500);
    assert.equal(g.chars.pc1.fp,2);assert.equal(g.chars.pc1.name,'fresh');assert.equal(g.chars.pc2.fp,1);
    assert.equal(JSON.parse(writes.find(w=>w.ref==='game/chars').data.pc1).fp,2);
  }
  for(const rollback of [false,true]){
    const {N,g,F,recv,cards}=await make();
    let reject,n=0;
    F.setDoc=(ref)=>ref==='game/chars'&&!n++?new Promise((_,r)=>reject=r):Promise.resolve();
    g.chars.pc1.fp=1;N.syncNow();
    if(rollback) recv('game/chars',snapshot(cards));
    reject(new Error('fixture'));await pause();
    assert.equal(g.chars.pc1.fp,1);N.syncNow();assert.equal(n,2);
  }
  for(const own of [false,true]){
    const {N,g,recv,tick,emit,msgs}=await make();
    const m=g.msgs[0];m.text='fixed';m.ed=1;emit('click');tick(100);
    if(own){m.rx={p1:['👍']};N.saveRx(m,'p1');emit('click');}
    else{
      const changed={...msg,rx:{p2:['👍']}};
      recv('msgs:*',query({m1:changed},false,[{type:'modified',doc:asDoc('m1',changed)}]));
    }
    tick(500);
    assert.equal(g.msgs[0].text,'fixed');assert(g.msgs[0].rx);
    assert.equal(msgs().at(-1).data.text,'fixed');assert(!msgs().at(-1).data.rx);
  }
  {
    const {g,tick,emit,writes,storage}=await make('p1',{warm:true,fixtures:{'game/meta':snapshot({},true)}});
    g.chars.pc1.fp=2;emit('click');tick(500);emit('win:pagehide');
    assert(!writes.some(w=>w.ref==='game/chars'));assert(storage.has('norne-unsynced-a-p1'));
    const restored=await make('p1',{storage});
    assert.equal(restored.g.chars.pc1.fp,2);assert(!storage.has('norne-unsynced-a-p1'));
  }
  for (const role of ['p1','gm']) {
    // A party listener starts from the groups snapshot and can lag behind the entire startup.
    const key=role==='p1'?'norne-unsynced-a-p1':'norne-unsynced-leader-gm';
    const groups=query({g1:{name:'Party',seats:['p1'],party:true}});
    const card={id:'pc1',player:'p1',name:'Before',short:'Before',built:true,fp:3};
    const fixtures={'game/chars':snapshot({}),groups,'groups:p1':groups};
    const cached=await make(role,{warm:true,fixtures:{...fixtures,'game/meta':snapshot({},true),
      'parties/g1':snapshot({pc1:JSON.stringify(card)})}});
    cached.g.chars.pc1.fp=2;cached.emit('win:pagehide');
    const storage=cached.storage;
    assert.deepEqual(JSON.parse(storage.get(key))['card/pc1'],{fp:'2'});
    const opts={fixtures,storage,start:{'parties/g1':no}};
    const slow=await make(role,opts);
    slow.tick(17000);slow.emit('win:pagehide');
    assert(!slow.N.campaignReady());
    assert(!slow.writes.some(w=>w.ref==='game/chars'||w.ref==='parties/g1'));
    assert.deepEqual(JSON.parse(storage.get(key))['card/pc1'],{fp:'2'});
    if(role==='p1') assert(slow.N.gated.includes('appReload')&&slow.N.gated.includes('signOut'));
    else assert(!slow.N.gated);
    const {N,g,recv,tick,writes}=await make(role,opts);
    recv('parties/g1',snapshot({pc1:JSON.stringify({...card,name:'Server name'})}));
    await pause();tick(500);await pause();
    assert(N.campaignReady());assert(!N.gated);
    assert.equal(g.chars.pc1.name,'Server name');assert.equal(g.chars.pc1.fp,2);
    assert.equal(JSON.parse(writes.find(w=>w.ref==='parties/g1').data.pc1).fp,2);
    assert(!writes.some(w=>w.ref==='game/chars'&&w.data.pc1));
    assert(!storage.has(key));
  }
  {
    const {g,storage,recv,cards,emit,tick}=await make('p1',{warm:true,fixtures:{'game/meta':snapshot({},true)}});
    g.chars.pc1.fp=2;emit('click');tick(100);
    recv('game/chars',snapshot({...cards,pc1:JSON.stringify({...JSON.parse(cards.pc1),name:'new name'})}));
    emit('win:pagehide');
    const saved=JSON.parse(storage.get('norne-unsynced-a-p1'));
    assert.deepEqual(saved['card/pc1'],{fp:'2'});
    const other=await make('p1',{storage,fixtures:{'game/chars':snapshot({...cards,pc1:JSON.stringify({...JSON.parse(cards.pc1),name:'latest name'})})}});
    assert.equal(other.g.chars.pc1.name,'latest name');assert.equal(other.g.chars.pc1.fp,2);
  }
  {
    const {N,g,tick,emit,writes,storage}=await make('gm',{warm:true,fixtures:{
      'game/meta':snapshot({},true),'gm/wiki':snapshot({entry:JSON.stringify({id:'entry',title:'Original',text:'before'})})}});
    g.wiki[0].title='Cached edit';emit('win:pagehide');
    assert(!N.campaignReady());assert(!writes.some(w=>w.ref==='gm/wiki'));
    const restored=await make('gm',{storage,fixtures:{
      'gm/wiki':snapshot({entry:JSON.stringify({id:'entry',title:'Original',text:'newer server text'})})}});
    assert.equal(restored.g.wiki[0].title,'Cached edit');assert.equal(restored.g.wiki[0].text,'newer server text');
    assert(!storage.has('norne-unsynced-leader-gm'));
  }
  {
    const {g}=await make('p1',{start:{'msgs:*':ok=>{ok(query({m1:msg},true));ok(query({m1:msg},false,[]));}}});
    assert.equal(g.msgs.length,1);
  }
  {
    const {N,tick,storage}=await make();
    const st={isConnected:true},v={role:'p1',ui:{pnNote:'n'},root:{querySelector:()=>st}};
    let count=0,last;
    N.pnWrite=async(s,data)=>{count++;last=JSON.parse(data.n_n);if(count===1) throw new Error('fixture');};
    N.pn.input(v,{value:'draft 2'},'pnText');
    tick(900);await pause();assert(st.textContent.startsWith('Unsaved'));assert(N.pn.unsaved());
    N.pn.load('p1',{n_n:JSON.stringify(note)},true);
    assert(N.pn.html(v,false).includes('draft 2'));
    await N.pn.flushAll();assert.equal(last.text,'draft 2');assert.equal(count,2);assert(st.textContent.startsWith('Saved'));
    assert(!storage.has('norne-note-drafts-a-p1'));
    let complete;
    N.pnWrite=(s,data)=>{last=JSON.parse(data.n_n);return new Promise(r=>complete=r);};
    N.pn.input(v,{value:'first'},'pnText');tick(710);await pause();
    N.pn.input(v,{value:'second'},'pnText');complete();await pause();
    assert.equal(last.text,'second');assert(st.textContent.startsWith('Saving'));complete();await pause();
    assert(!N.pn.unsaved());
  }
  {
    const {N,g,writes,F}=await make();
    let complete;F.setDoc=()=>new Promise(r=>complete=r);
    g.msgs.push({id:'m2',t:10,kind:'meta',ch:'table',text:'bye',by:'p1'});
    const leaving=N.signOut();await pause();assert(!writes.some(w=>w.op==='clear'));
    complete();await leaving;assert(writes.some(w=>w.op==='clear'));
  }
  {
    const {N,tick,writes,F,world}=await make();
    F.waitForPendingWrites=()=>new Promise(()=>{});
    let asked=0;world.confirm=()=>{asked++;return false;};
    const leaving=N.signOut();tick(5500);await leaving;
    assert.equal(asked,1);assert(!writes.some(w=>w.op==='clear'||w.op==='reload'));
  }
  {
    const {N,g,writes}=await make('gm');
    g.wiki.push({id:'w',title:'Oversized',text:'a'.repeat(1050000),gm:true});
    g.wiki.push({id:'visible',title:'Published',text:'public'});
    N.syncNow();
    assert(!writes.some(w=>w.ref?.endsWith('/wiki')));
    g.wiki[0].text='small';N.syncNow();
    assert(writes.some(w=>w.ref==='gm/wiki'&&w.op==='batchSet'));
    assert(writes.some(w=>w.ref==='game/wiki'&&w.op==='batchSet'));
  }
  {
    // Both originals fit. Only the combined private projection exceeds the limit.
    const {N,g,writes}=await make('gm');
    g.wiki.push({id:'w',title:'Wiki',text:'a'.repeat(530000),see:['p1']});
    g.news.issues.push({id:'n',text:'b'.repeat(530000),see:['p1']});
    N.syncNow();
    assert(!writes.some(w=>['gm/wiki','gm/news','only/p1'].includes(w.ref)));
    g.news.issues[0].text='small';N.syncNow();
    for(const ref of ['gm/wiki','gm/news','only/p1']) assert(writes.some(w=>w.ref===ref&&w.op==='batchSet'));
  }
  {
    // Startup must not publish the master before it knows which private copy to remove.
    let finish;
    await make('gm',{start:{'only/p1':ok=>{finish=ok;}},beforeLive:async({N,g,writes,tick})=>{
      g.wiki.push({id:'w',title:'Now private',gm:true});
      tick(500);N.syncNow();
      assert(!writes.some(w=>w.ref==='gm/wiki'));
      finish(snapshot({'w:w':JSON.stringify({id:'w',title:'Earlier'})}));
      await pause();tick(500);
      assert(writes.some(w=>w.op==='batchSet'&&w.ref==='gm/wiki'));
      assert(writes.some(w=>w.op==='batchSet'&&w.ref==='only/p1'&&w.data['w:w']==='[delete]'));
    }});
  }
  {
    // A cached empty projection is not proof that there is nothing to revoke.
    const {N,g,writes,tick,recv,storage}=await make('gm',{warm:true,fixtures:{'only/p1':snapshot({},true)}});
    g.wiki.push({id:'w',title:'Now private',gm:true});N.syncNow();
    assert(!writes.some(w=>w.ref==='gm/wiki'));assert(storage.has('norne-unsynced-leader-gm'));
    recv('only/p1',snapshot({'w:w':JSON.stringify({id:'w',title:'Earlier'})}));tick(500);await pause();
    assert(writes.some(w=>w.op==='batchSet'&&w.ref==='gm/wiki'));
    assert(writes.some(w=>w.op==='batchSet'&&w.ref==='only/p1'&&w.data['w:w']==='[delete]'));
    assert(!storage.has('norne-unsynced-leader-gm'));
  }
  {
    // A newly admitted seat can also lag after startup. Independent saves continue.
    let finish;
    const {N,g,writes,tick,recv}=await make('gm',{start:{'only/p3':ok=>{finish=ok;}}});
    recv('members',query({...members,c:{name:'C',role:'p3',seat:'p3'}}));
    g.wiki.push({id:'w',title:'Shared',see:['p3']});
    g.chars.pc1.fp=2;
    N.syncNow();
    assert(!writes.some(w=>w.ref==='gm/wiki'));
    assert(writes.some(w=>w.ref==='game/chars'&&JSON.parse(w.data.pc1).fp===2));
    finish(snapshot({}));await pause();tick(500);
    for(const ref of ['gm/wiki','only/p3'])assert(writes.some(w=>w.ref===ref&&w.op==='batchSet'));
  }
  {
    const key='norne-unsynced-leader-gm',storage=new Map([[key,JSON.stringify({'wiki/w':{id:'"w"',title:'"Recovered"'}})]]);
    const {N,g,writes,warnings}=await make('gm',{storage,start:{'only/p1':(_,fail)=>fail({code:'permission-denied'})}});
    assert(N.campaignReady());assert.equal(g.wiki[0].title,'Recovered');assert(storage.has(key));
    assert(warnings.some(t=>t.includes('on hold')));
    g.wiki[0].gm=true;g.states=[{id:'s',name:'Still works'}];
    N.syncNow();
    assert(!writes.some(w=>w.ref?.endsWith('/wiki')));assert(writes.some(w=>w.ref==='gm/states'));
    assert(storage.has(key));
  }
  {
    const c={role:'pending',name:'C'},d={role:'pending',name:'D'};
    const opts={counter:{last:0},fixtures:{members:query({...members,c,d})}};
    const first=await make('gm',opts),second=await make('gm',opts);
    await first.N.admit('c');await second.N.admit('d');
    const extra=await first.N.addSeat('a');
    assert.deepEqual([first.writes.find(x=>x.ref==='members/c').data.seat,second.writes.find(x=>x.ref==='members/d').data.seat,extra],['p3','p4','p5']);
  }
  {
    const event={id:'e',title:'Event',m:2,d:1,n:1};
    let finish;
    await make('gm',{fixtures:{'game/meta':snapshot({cale:JSON.stringify([event])})},
      start:{'gm/misc':ok=>{finish=ok;}},
      beforeLive:async({writes,tick})=>{
        tick(350);await pause();assert(!writes.some(x=>x.ref==='game/meta'));
        finish(snapshot({cal:JSON.stringify([event])}));
      }});
  }
  {
    const {N,g,writes,tick,recv}=await make('gm');
    g.wiki=[{id:'w1',title:'Page',imgs:[{src:'fs:img5#f=test'}]}];
    N.syncNow();await pause();
    const visibility=writes.find(w=>w.ref==='mapimgs/img5');
    assert(visibility?.extra?.merge);
    assert.deepEqual(Object.keys(visibility.data).sort(),['aud','vis']);
    g.msgs[0].pic={u:'fs:img1#f=test'};
    g.pics=[{id:'saved',src:'fs:img2'}];
    N.dropImg('fs:img1');N.dropImg('fs:img2');N.dropImg('fs:map3d');N.dropImg('fs:img3');
    tick(1);await pause();
    assert.deepEqual(writes.filter(x=>x.op==='delete').map(x=>x.ref),['mapimgs/img3']);
    g.wiki=[{id:'big',title:'big',body:['a'.repeat(1060000)]}];
    N.dropImg('fs:img4');tick(1);await pause();
    assert.equal(writes.filter(x=>x.op==='delete').length,1);
    recv('msgs',query({m1:msg},true,[]));
    assert(!N.chatReady());
  }
  {
    const other={...msg,ch:'gm',id:'m2'};
    const {N,g,writes}=await make('gm',{fixtures:{msgs:query({m1:msg,m2:other})}});
    const saved=[JSON.stringify(g.msgs.find(x=>x.id==='m1'))];
    assert.equal(N.wipeChat('table'),false);
    assert.equal(N.wipeChat('gm',saved),false);
    g.msgs.find(x=>x.id==='m1').text='edited since export';
    assert.equal(N.wipeChat('table',saved),false);
    assert.equal(writes.length,0);
    assert.equal(N.wipeChat('table',[JSON.stringify(g.msgs.find(x=>x.id==='m1'))]),1);
    assert.equal(g.msgs.length,1);assert.equal(g.msgs[0].id,'m2');
    assert.deepEqual(writes.filter(w=>w.op==='batchDelete').map(w=>w.ref),['msgs/m1']);
  }
  {
    const {N,g,writes}=await make('p1');
    assert.equal(N.wipeChat('table',[JSON.stringify(g.msgs[0])]),false);
    assert.equal(writes.length,0);
  }
  for(const party of [false,true]){
    const c={id:'pc1',player:'p1',short:'Party card',built:true,fp:1};
    const {N,g,writes,recv,emit,tick}=await make('gm',{fixtures:{
      groups:query({g1:{name:'Party',seats:['p1'],party}}),
      'parties/g1':snapshot({pc1:JSON.stringify(c)})}});
    if(party) g.chars.pc1.fp=2;
    assert.equal(N.dropGroup('g1'),false);
    assert(N.dropGroup('g1',[]));emit('click');
    const save=writes.find(w=>w.op==='batchSet'&&w.ref==='game/chars');
    if(party) assert.equal(JSON.parse(save.data.pc1).fp,2);else assert(!save);
    recv('parties/g1',snapshot(null));tick(500);
    assert.equal(g.chars.pc1.fp,party?2:3);
  }
  {
    const {N,g,writes,tick}=await make('gm');
    N.testLive=()=>['gm','dm-p1','grp-missing'].map(ch=>({id:ch,ch,tokens:[{kind:'pc',ref:'pc1'},{kind:'pc',ref:'pc2'}]}));
    g.trialBoards=Object.fromEntries(N.testLive().map(cb=>[cb.id,{trial:true,c:{pc1:{id:'pc1',fp:1,conDf:'hidden'},pc2:{id:'pc2',fp:2}}}]));
    N.syncNow();tick(500);
    // A legacy GM tab treats each entry in gm/tests as a complete card to restore.
    // It must never see partial combat records, even while both builds are open.
    const board=writes.find(w=>w.ref==='gm/trialBoards');
    assert(board);
    assert(!writes.some(w=>w.ref==='gm/tests'));
    const legacy=snapshot({'dm-p1':JSON.stringify({c:{pc1:{id:'pc1',gold:100,inv:['bow']}},n:{}})});
    const again=await make('gm',{fixtures:{'gm/tests':legacy,'gm/trialBoards':snapshot(board.data)}});
    assert.equal(again.g.tsnap,undefined);
    assert.equal(again.g.trialBoards['dm-p1'].c.pc1.fp,1);
    delete again.g.trialBoards['dm-p1'];again.N.syncNow();
    assert(again.writes.some(w=>w.ref==='gm/trialBoards'&&w.data['dm-p1']==='[delete]'));
    assert(!again.writes.some(w=>w.ref==='gm/tests'));
    const published=writes.filter(w=>w.ref?.startsWith('only/')&&w.data.trial);
    assert.equal(published.length,1);assert.equal(published[0].ref,'only/p1');
    assert.deepEqual(JSON.parse(published[0].data.trial),{'dm-p1':{id:'pc1',fp:1}});
  }
  {
    const {N,storage,warnings,writes,recv,tick}=await make('gm',{warm:true,fixtures:{
      'gm/npcs':snapshot({n:JSON.stringify({id:'n',name:'Test NPC'})}),'game/meta':snapshot({},true)
    }});
    storage.set('norne-maker-out',JSON.stringify({cid:'npc:n',look:{body:'updated'},t:Date.now()}));N.takeMakerLook();
    assert(storage.has('norne-maker-out'));assert(!writes.some(w=>w.ref==='gm/npcs'));
    recv('game/meta',snapshot({}));tick(500);await pause();
    assert(!storage.has('norne-maker-out'));assert(warnings.at(-1).includes('look is saved'));
  }
  {
    const {N,storage,warnings,F}=await make();
    let reject;F.setDoc=()=>new Promise((_,r)=>reject=r);
    const key='norne-maker-out-test';
    storage.set(key,JSON.stringify({cid:'pc1',look:{body:'new'},owner:'a',launchId:'test',t:Date.now()}));
    N.takeMakerLook('test');assert(storage.has(key));reject(new Error('fixture'));await pause();
    assert(storage.has(key));assert(!warnings.some(t=>t.includes('look is saved')));
    F.setDoc=async()=>{};N.takeMakerLook('test');await pause();assert(!storage.has(key));
  }
  {
    const cards=Object.fromEntries(Array.from({length:9},(_,i)=>['pc'+(i+1),JSON.stringify({
      id:'pc'+(i+1),player:'p'+(i+1),short:'pc'+(i+1),built:true,portrait:'data:image/jpeg,'+'a'.repeat(110000)
    })]));
    const {N,writes,warnings,storage}=await make('p1',{fixtures:{'game/chars':snapshot(cards)}});
    const shot={src:'data:image/png,'+'a'.repeat(70000),a:1,p:{}};
    storage.set('norne-maker-out',JSON.stringify({cid:'pc1',look:{body:'new'},t:Date.now(),shot}));
    N.takeMakerLook();
    assert(storage.has('norne-maker-out'));assert(!writes.some(w=>w.ref==='game/chars'));
    assert(!warnings.some(t=>t.includes('look is saved')));
  }
  // A gold game must pay both sides and mark the receipt in one commit, even when
  // sources live in different documents. Emulate delayed snapshots and failed commits.
  for(const scenario of ['unrelated','blocked','reject','denied','changed','party','extra','pending','early']){
    const player=scenario==='party', one=scenario==='extra', foe=player?'p2':'n:Visitor';
    const roll=JSON.stringify({rl:{1:1}});
    const game={id:'gx',t:2,by:'gm',ch:'table',kind:'game',text:'Game',aud:['*'],roll:null,
      mg:{g:'gorfog',id:'x',pl:[{k:'p1',n:'A',c:'pc1'},{k:foe,n:'Visitor',...(player?{c:'pc2'}:one?{x:'extra',xc:'table'}:{npc:'n1'})}],
        gold:true,ante:10,paid:{},dice:{p1:'++----',[foe]:'++++--'},seq:1,np:player?{}:{[foe]:roll}},
      mv:{p1:roll,...(player?{p2:roll}:{})}};
    const fixtures={msgs:query({gx:game})};
    if(player){
      fixtures.groups=query({g1:{name:'Party',seats:['p2'],party:true}});
      fixtures['parties/g1']=snapshot({pc2:JSON.stringify({id:'pc2',short:'B',player:'p2',built:true,gold:5})});
    }
    const defaults=[];
    const {N,g,writes,world,F,recv,cards}=await make('gm',{fixtures,beforeLive:async({tick,writes})=>{
      tick(500);defaults.push(...writes);
    }});
    vm.runInContext(read('games'),world);
    const notes=[];N.purseNote=(o,k,b)=>notes.push([o.id,b,o.gold]);
    g.chars.pc1.gold=10;
    if(player)g.chars.pc2.gold=10;
    else if(one)g.extras={table:[{id:'extra',name:'Visitor',gold:10}]};
    else g.npcs=[{id:'n1',name:'Visitor',gold:10}];
    const winner=()=>player?g.chars.pc2:one?g.extras.table[0]:g.npcs[0];
    const other=player?'parties/g1':one?'gm/misc':'gm/npcs';
    N.syncNow();await pause();
    const server={'msgs/gx':game,'game/chars':cards};
    for(const w of [...defaults,...writes]) if(w.ref)server[w.ref]={...server[w.ref],...w.data};
    writes.length=0;
    let commits=0,release;
    F.runTransaction=async(db,run)=>{
      const staged={};
      const stage=(path,patch)=>{staged[path]={...server[path],...structuredClone(patch)};};
      await run({get:async path=>snapshot(server[path]),set:stage,update:stage});
      if(scenario==='reject')throw Error('Simulated rejection');
      if(scenario==='denied')throw Object.assign(Error('Private database details'),{code:'permission-denied'});
      if(scenario==='pending') await new Promise(resolve=>release=resolve);
      assert.deepEqual(Object.keys(staged).sort(),['game/chars',other,'msgs/gx'].sort());
      assert.deepEqual(staged['msgs/gx'].mv,game.mv);
      Object.assign(server,staged);commits++;
      if(scenario==='early'||scenario==='extra'){
        winner().notes='Edited before the watch';N.syncNow();
        assert(!writes.some(w=>w.ref===other));
        recv('game/chars',snapshot(server['game/chars']));recv(other,snapshot(server[other]));
        recv('msgs',query({gx:server['msgs/gx']}));
      }
    };
    if(scenario==='unrelated'||scenario==='blocked'){
      // The wiki and NPCs are staged in the same campaign batch. The wiki
      // stays unsaved, but it must only prevent payment if the purse itself
      // differs from its saved copy.
      g.wiki=[{id:'w',gm:true,title:'Too large',text:'a'.repeat(1050000)}];
      if(scenario==='blocked')winner().gold=15;
      N.syncNow();await pause();assert(!writes.some(w=>w.ref==='gm/wiki'||w.ref===other));
    }
    if(scenario==='changed')server['game/chars'].pc1=JSON.stringify({...g.chars.pc1,gold:8});
    // A result already finished when the GM opens Norne waits for the GM's choice (it may have been settled by hand).
    N.mg.check();assert.equal(commits,0);assert(N.mg.summary(g.msgs[0]).includes('on hold'));
    assert(N.mg.foot({role:'gm',ui:{}},g.msgs[0]).includes('Pay out now'));
    N.mg.act({role:'gm',ui:{}},{dataset:{id:'gx',v:'retry'}});
    N.mg.check();N.mg.check();N.flushMessages();await pause();
    if(scenario==='pending'){
      g.chars.pc1.short='Edited';g.chars.pc2.short='Independent';
      g.msgs.push({id:'normal',by:'gm',kind:'meta',ch:'table',t:9,text:'Still sent'});
      N.syncNow();assert(writes.some(w=>w.ref==='msgs/normal'));
      assert(writes.some(w=>w.ref==='game/chars'&&w.data.pc2&&!w.data.pc1));
      assert(!writes.some(w=>w.ref==='msgs/gx'));release();await pause();
    }
    if(['blocked','reject','denied','changed'].includes(scenario)){
      N.syncNow();assert.equal(commits,0);assert.equal(notes.length,0);
      assert(!writes.some(w=>w.ref==='msgs/gx'||w.ref===other||w.ref==='game/chars'));
      assert.equal(g.chars.pc1.gold,10);assert.equal(winner().gold,scenario==='blocked'?15:10);
      assert(N.mg.summary(g.msgs[0]).includes('on hold'));
      const reason={blocked:'card changed',reject:'Could not confirm the payout',denied:'database denied',changed:'card changed'}[scenario];
      const table=role=>N.mg.html({role,ui:{}},g.msgs[0]);
      assert(table('gm').includes(reason),scenario);
      assert(!table('gm').includes('Private database details'));
      assert(!table('p1').includes(reason));assert(!JSON.stringify(g.msgs[0]).includes(reason));
      assert(!table('p1').includes('class="mg-result'));assert(!table('gm').includes('class="mg-result'));
      if(scenario!=='blocked')continue;
      winner().gold=10;g.wiki=[];N.mg.act({role:'gm',ui:{}},{dataset:{id:'gx',v:'retry'}});N.mg.check();await pause();
    }
    assert.equal(commits,1,scenario);assert(server['msgs/gx'].mg.paid.end);
    assert.equal(JSON.parse(server['game/chars'].pc1).gold,0);
    assert.equal((player?JSON.parse(server[other].pc2):one?JSON.parse(server[other].extras).table[0]:JSON.parse(server[other].n1)).gold,20);
    assert.equal(g.chars.pc1.gold,0);assert.equal(winner().gold,20);
    assert.equal(notes.length,player?2:1);assert(g.msgs[0].mg.paid.end);
    if(scenario==='early'||scenario==='extra')assert.equal(winner().notes,'Edited before the watch');
    N.syncNow();N.mg.check();await pause();assert.equal(commits,1);
    if(scenario==='unrelated'){
      assert.equal(g.wiki[0].text.length,1050000);assert(!writes.some(w=>w.ref==='gm/wiki'));
    }
    assert(!writes.some(w=>w.ref==='msgs/gx'||(w.ref==='game/chars'&&w.data.pc1&&JSON.parse(w.data.pc1).gold!==0)));
    if(scenario==='pending')assert(writes.some(w=>w.data?.pc1&&JSON.parse(w.data.pc1).short==='Edited'));
  }
  // A finished Bluffer's hand waits for the final NPC move, even if it takes
  // more than five seconds. An independent chat save must not gate payment.
  {
    const game={id:'bluff',kind:'game',ch:'table',by:'gm',t:1,aud:['*'],text:'Cards',roll:null,
      mg:{id:'cards',g:'firz',v:'bluff',gold:true,ante:10,h:0,paid:{},np:{},
        pl:[{k:'p1',n:'A',c:'pc1'},{k:'p2',n:'B',c:'pc2'},{k:'n:Visitor',n:'Visitor',npc:'n1'}],
        hands:[{deck:'G7G5G4S7S5S4M2'}]},
      mv:{p1:'{"h":0,"s":true}',p2:'{"h":0,"s":true}'}};
    const {N,g,world,F,recv,tick}=await make('gm',{fixtures:{msgs:query({bluff:game})}});
    vm.runInContext(read('games'),world);
    const server={'msgs/bluff':game};
    let saveMove,saveChat,commits=0;
    F.setDoc=(ref,data)=>ref==='msgs/other' ? new Promise(resolve=>saveChat=resolve)
      : Promise.resolve(server[ref]=structuredClone(data));
    F.updateDoc=(ref,data)=>new Promise(resolve=>saveMove=()=>{Object.assign(server[ref],structuredClone(data));resolve();});
    F.runTransaction=async(db,run)=>{
      const staged={};
      const stage=(ref,data)=>{staged[ref]={...server[ref],...structuredClone(data)};};
      await run({get:async ref=>snapshot(server[ref]),set:stage,update:stage});
      Object.assign(server,staged);commits++;
    };
    g.chars.pc1.gold=g.chars.pc2.gold=100;g.npcs=[{id:'n1',name:'Visitor',gold:100}];
    N.syncNow();await pause();
    g.wiki=[{id:'w',gm:true,title:'Too large',text:'a'.repeat(1050000)}];
    g.msgs.push({id:'other',ch:'table',kind:'meta',by:'gm',text:'Other chat',t:2});
    N.syncNow();await pause();
    N.mg.check();// the GM's screen sees the hand being played
    g.msgs[0].mg.np['n:Visitor']='{"h":0,"s":true}';
    N.mg.check();await pause();tick(6000);await pause();
    assert.equal(commits,0);assert.equal(N.mg.summary(g.msgs[0]),'Payout pending');
    saveMove();await pause();
    assert.equal(commits,1);assert(server['msgs/bluff'].mg.paid.h0);
    assert.deepEqual([g.chars.pc1.gold,g.chars.pc2.gold,g.npcs[0].gold],[120,90,90]);
    assert.deepEqual([JSON.parse(server['game/chars'].pc1).gold,JSON.parse(server['game/chars'].pc2).gold,JSON.parse(server['gm/npcs'].n1).gold],[120,90,90]);
    saveChat();recv('msgs',query({bluff:server['msgs/bluff']}));N.mg.check();await pause();assert.equal(commits,1);
  }
  await historyChecks();
  console.log('Sync regression checks passed');
}
/* The chat is read without re-reading its whole history on every visit (the database's daily read limit). */
async function historyChecks(){
  const DAY=864e5, now=Date.now();
  const rows={old1:{id:'old1',by:'gm',kind:'meta',text:'old one',ch:'table',t:now-10*DAY,aud:['*'],roll:null},
    old2:{id:'old2',by:'gm',kind:'meta',text:'old two',ch:'grp-x',t:now-9*DAY,aud:['p1'],roll:null},
    recent:{id:'recent',by:'gm',kind:'meta',text:'recent',ch:'table',t:now-3600e3,aud:['*'],roll:null}};
  const backend=(server,cache,log)=>({
    getDocsFromServer:async q=>{log.push('server:'+q);return query(Object.fromEntries(Object.entries(server).filter(([,d])=>q==='msgs'||d.aud.includes(q.split(':')[1]))));},
    getDocsFromCache:async q=>{log.push('cache:'+q);return query(Object.fromEntries(Object.entries(cache).filter(([,d])=>q==='msgs'||d.aud.includes(q.split(':')[1]))),true);},
    getDoc:async ref=>{if(ref.startsWith('msgs/'))log.push('get:'+ref);const id=ref.split('/')[1];return snapshot(ref.startsWith('msgs/')?server[id]??null:null);},
  });
  const live=(rows,cutOf)=>ref=>{const m=/^msgs(?::([^:]+))?:(\d+)$/.exec(ref);if(!m)return null;cutOf.push(+m[2]);
    return query(Object.fromEntries(Object.entries(rows).filter(([,d])=>d.t>=+m[2]&&(!m[1]||d.aud.includes(m[1])))));};
  // First visit: everything once from the server, then only the last two days live.
  let log=[],cuts=[];
  const first=await make('gm',{warm:true,F:backend(rows,{},log),snap:live(rows,cuts),fixtures:{msgs:undefined}});
  assert.deepEqual(log,['server:msgs']);assert.equal(cuts.length,1);
  assert(cuts[0]<=Date.now()-2*DAY&&cuts[0]>now-3*DAY,'live window two days '+(now-cuts[0])/DAY);
  assert.deepEqual(Array.from(first.g.msgs,m=>m.id),['old1','old2','recent']);
  const rec=JSON.parse(first.storage.get('norne-hist-leader-gm'));assert(rec.full>=now&&rec.n===3);
  // Next visit: the older messages come from the device's copy; nothing is read from the server but the live window.
  log=[];cuts=[];
  const again=await make('gm',{warm:true,storage:first.storage,F:backend(rows,rows,log),snap:live(rows,cuts),fixtures:{msgs:undefined}});
  assert.deepEqual(log,['cache:msgs']);assert.deepEqual(Array.from(again.g.msgs,m=>m.id),['old1','old2','recent']);
  // A copy that lost messages reads everything again.
  log=[];
  await make('gm',{warm:true,storage:new Map(first.storage),F:backend(rows,{recent:rows.recent},log),snap:live(rows,[]),fixtures:{msgs:undefined}});
  assert.deepEqual(log,['cache:msgs','server:msgs']);
  // A week later: everything once more.
  const stale=new Map(first.storage),r=JSON.parse(stale.get('norne-hist-leader-gm'));r.full-=8*DAY;stale.set('norne-hist-leader-gm',JSON.stringify(r));
  log=[];await make('gm',{warm:true,storage:stale,F:backend(rows,rows,log),snap:live(rows,[]),fixtures:{msgs:undefined}});
  assert.deepEqual(log,['server:msgs']);
  // The GM fixing an old message announces it; a deleted old message announced in game/hist goes, and stays gone.
  again.g.msgs[0].text='fixed';again.N.syncNow();again.tick(2000);await pause();
  const note=again.writes.find(w=>w.ref==='game/hist');assert(note&&note.data.l.some(e=>e[1]==='i'&&e[2]==='old1'),'old edit announced');
  const server2={...rows};delete server2.old2;log=[];
  const p=await make('p1',{warm:true,storage:new Map(),F:backend(rows,{},log),snap:live(rows,[]),fixtures:{'msgs:*':undefined,'msgs:p1':undefined}});
  assert.deepEqual(Array.from(p.g.msgs,m=>m.id),['old1','old2','recent']);
  const prec=JSON.parse(p.storage.get('norne-hist-a-p1'));
  log=[];const p2=await make('p1',{warm:true,storage:p.storage,F:backend(server2,rows,log),snap:live(server2,[]),
    fixtures:{'msgs:*':undefined,'msgs:p1':undefined,'game/hist':snapshot({l:[[prec.hx+5,'i','old2']],cut:0})}});
  await pause();await pause();
  assert(log.includes('get:msgs/old2'));assert.deepEqual(Array.from(p2.g.msgs,m=>m.id),['old1','recent']);
  log=[];const p3=await make('p1',{warm:true,storage:p2.storage,F:backend(server2,rows,log),snap:live(server2,[]),fixtures:{'msgs:*':undefined,'msgs:p1':undefined}});
  assert.deepEqual(Array.from(p3.g.msgs,m=>m.id),['old1','recent'],'gone stays gone');
  // A player given a chat's history by the GM reads everything once.
  log=[];await make('p1',{warm:true,storage:new Map(p2.storage),F:backend(rows,rows,log),snap:live(rows,[]),
    fixtures:{'msgs:*':undefined,'msgs:p1':undefined,'game/hist':snapshot({l:[],cut:0,ff:{p1:now+DAY}})}});
  await pause();await pause();assert(log.includes('server:msgs:p1'),'full read for the seat');
  // Without the player index, the live list falls back to everything.
  const refs=[];
  const fb=await make('p1',{warm:true,storage:new Map(p2.storage),F:backend(rows,rows,[]),start:new Proxy({},{get:(_,ref)=>typeof ref==='string'&&/^msgs:[^:]+:\d+$/.test(ref)?(ok,bad)=>{refs.push(ref);bad({code:'failed-precondition'});}:undefined}),
    snap:ref=>{refs.push(ref);return null;},fixtures:{'msgs:*':query({fallback:{...rows.recent,id:'fallback',t:now-5*DAY}}),'msgs:p1':query({})}});
  assert(refs.some(r=>/^msgs:\*:\d+$/.test(r)));assert(fb.g.msgs.some(m=>m.id==='fallback'),'listens to everything instead');assert(fb.N.campaignReady!==undefined);
}
main().catch(e=>{console.error(e.stack);process.exitCode=1;});
