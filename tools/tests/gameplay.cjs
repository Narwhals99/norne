/* Run node tools/tests/gameplay.cjs.
 * No external packages or network. Expose controller closures in VM memory only.
 * Uses actual JS state transitions and no mounted DOM, no Firebase, no test-table substitution.
 */
const fs=require("node:fs"), vm=require("node:vm"), path=require("node:path"), assert=require("node:assert/strict");
const read=file=>fs.readFileSync(path.resolve(__dirname,"../../js/"+file+".js"),"utf8");
const noop=()=>{};
function game(){
  const env=vm.createContext({console:{...console,warn:(e)=>{throw e}},crypto, URL, URLSearchParams, navigator:{}, location:{search:""}, document:{addEventListener:noop,createElement:()=>({style:{}})}, matchMedia:()=>({matches:false,addEventListener:noop}), addEventListener:noop, setInterval:noop, setTimeout:noop, clearTimeout:noop, clearInterval:noop, requestAnimationFrame:noop});
  env.window=env;
  for (let file of ["core","views","combat","sheets","app","games"]) {
    let body=read(file);
    if (file==="app") body=body.replace(/\}\)\(\);\s*$/, "N.audit={act,input,change,doRoll,askRoll,sceneAdvantage,conSettle,doInvoke};})();");
    vm.runInContext(body,env,{filename:"js/"+file+".js"});
  }
  const N=env.N,g=N.G;
  for (let i=1;i<=3;i++) {
    const id="c"+i, role="p"+i;
    g.P[role]={id:role,name:"Player"+i,char:id};
    g.chars[id]={...N.blankChar(id,role),built:true,short:"PC"+i,gold:10,skills:{Fighting:3,Shooting:2,Crafting:5}};
  }
  const ch="grp-a"; g.groups.push({id:"a",seats:["p1","p2","p3"],name:"Group A",meta:false});
  const v=role=>({id:role,role,dev:"desktop",ui:{...N.newUi(role),ch},root:{isConnected:false,querySelector:()=>null}});
  const gm=v("gm"), player=v("p1"), player2=v("p2"); N.views.push(gm); N.focusFight(ch);
  const act=(actor,a,d={})=>N.audit.act(actor,a,{dataset:d},{});
  const fight=(id,test=false)=>Object.assign(g.combat,{id,state:"live",test,ch:g.fch,zones:[{id:"z",name:"Zone"}],tokens:[{...N.tokFromPc(g.chars.c1),id:"a"+id,zone:"z"},{...N.tokFromNpc(N.npcCard({id:"npc",name:"Bandit"}),"foe"),id:"b"+id,zone:"z"}]});
  return {env,N,g,ch,gm,player,player2,act,fight,pc:g.chars.c1,second:g.chars.c2,third:g.chars.c3};
}
let count=0;
function run(name,cb){
  try {cb(game()); count++;} catch (err) {console.error(name, err);process.exitCode=1;}
}
function fill(N,n){
  for(let i=0;i<n;i++) N.push({ch:"table",by:"p1",kind:"meta",text:"filler"});
}
run("controls",({N,g,pc,second})=>{
  const dice=N.rollDice(); assert.equal(dice.length,4); assert(dice.every(x=>[-1,0,1].includes(x)));
  const base={bonus:0,invokes:[{how:'free'},{reroll:true},{opp:true}],opp:2};
  let count=0;
  for (let a=-1;a<=1;a++) for(let b=-1;b<=1;b++) for(let c=-1;c<=1;c++) for(let d=-1;d<=1;d++){
    const sh=a+b+c+d, r={...base,dice:[a,b,c,d]}, o=N.outcome(r);
    assert.equal(N.rollTotal(r),sh+2); assert.equal(o.sh,sh); assert.equal(o.k,sh<0?"fail":sh===0?"tie":sh<3?"succ":"style"); count++;
  }
  const debt={id:'debt',n:5,to:second.id};pc.debts=[debt];assert(N.debtCheck(pc,debt,7).err);
  assert.equal(N.debtPay(pc,true,debt.id,5).to,second.short);
  assert.equal(pc.gold+second.gold,20);assert.equal(second.gold,15);
  assert.equal(count,81);
});
// A remote message revision while the edit sheet is open must survive a change to another field.
for(const variant of ["voice","text","conflict","portrait"])run("message_"+variant,({N,g,gm,act,ch})=>{
  const m=N.push({ch,by:"p1",kind:variant==="portrait"?"rp":"meta",as:"PC1",text:"Original"});
  act(gm,"msgEdit",{v:m.id});
  const latest={...m,text:"Author's edit"};
  if(variant==="voice")act(gm,"medAs",{v:"char"});
  else {
    N.audit.input(gm,{dataset:{i:"med"},value:"GM edit"});
    if(variant==="text")Object.assign(latest,{kind:"rp",as:"Another name",text:m.text});
    if(variant==="portrait"){
      N.pcLooks=()=>({names:["PC1","Alias"],pics:["new portrait"]});
      Object.assign(latest,{as:"Alias",pt:"new portrait",text:m.text});
    }
  }
  g.msgs[g.msgs.indexOf(m)]=latest;
  act(gm,"msgSave");
  if(variant==="conflict"){
    assert.equal(latest.text,"Author's edit");assert.equal(gm.ui.sheet,"msgEdit");assert.equal(gm.ui.med.text,"GM edit");
  }else{
    assert.equal(latest.text,variant==="voice"?"Author's edit":"GM edit");assert.equal(latest.kind,"rp");
    if(variant==="text")assert.equal(latest.as,"Another name");
    if(variant==="portrait"){assert.equal(latest.as,"Alias");assert.equal(latest.pt,"new portrait");}
    assert.equal(gm.ui.med,null);
  }
});
run("separateFightAndChatDrafts",({N,g,gm,act,fight,ch})=>{
  gm.ui=Object.assign(N.newUi("gm"),{ch});N.typingMark=noop;
  g.groups.push({id:"b",name:"Group B",seats:["p2"],meta:false});
  const a={channel:ch,fight:"A"},b={channel:"grp-b",fight:"B"};
  const type=(data,value)=>N.audit.input(gm,{dataset:{i:"fcDraft",...data},value});
  const chat=value=>N.audit.input(gm,{dataset:{i:"draft",channel:gm.ui.ch},value,style:{}});
  fight("A");type(a,"Private fight A");chat("Regular A");
  assert(N.fightComposer(gm).includes('value="Private fight A"'));
  act(gm,"ch",{v:b.channel});fight("B");chat("Regular B");
  assert(!N.fightComposer(gm).includes("Private fight A"));
  assert.equal(N.fightComposer(gm).split('data-fight="B"').length,3);
  act(gm,"fcSend",b);act(gm,"fcSend",a);assert.equal(g.msgs.length,0);
  type(b,"For B");act(gm,"fcSend",b);
  assert.equal(g.msgs[0].ch,b.channel);assert.equal(g.msgs[0].fc,"B");assert.equal(g.msgs[0].text,"For B");
  assert.equal(gm.ui.draft,"Regular B");N.send(gm);
  assert.equal(g.msgs[1].text,"Regular B");assert.equal(g.msgs[1].ch,b.channel);assert(!g.msgs[1].fc);
  act(gm,"ch",{v:ch});assert.equal(gm.ui.draft,"Regular A");
  assert(N.fightComposer(gm).includes('value="Private fight A"'));
  fight("replacement");assert(!N.fightComposer(gm).includes("Private fight A"));
  act(gm,"fcSend",a);assert.equal(g.msgs.length,2);
});
// G4. A replacement request or edited creditor must be approved independently.
for (const variant of ["ok","recipient","amount","current"]) {
  run("debt_"+variant,({N,g,pc,second,third,gm,player,act})=>{
    pc.debts=[{id:"debt",n:5,to:second.id}];
    act(player,"debtPay",{c:pc.id,k:"debt"}); N.debtNotes();
    const request=g.msgs.find(m=>m.dpay);
    if(variant==="recipient") N.audit.change(gm,{dataset:{i:"debtTo",c:pc.id,k:"debt"},value:third.id});
    if(variant==="amount") pc.debts[0].n=9;
    if(variant==="current") pc.debtAsk.m="other request";
    act(gm,"debtOk",{v:request.id});act(gm,"debtOk",{v:request.id});
    const approved=variant==="ok";
    assert.equal(request.dpay.st,approved?"ok":"no");
    assert.deepEqual([pc.gold,second.gold,third.gold],approved?[5,15,10]:[10,10,10]);
    if(!approved) assert.equal(pc.debts[0].id,"debt");
    if(variant==="current") assert.equal(pc.debtAsk.m,"other request");
  });
}
// G1, G2 and G5. Simulate views in separate browsers by deferring GM settlement.
function sendAttack({N,g,gm},cb){
  N.openRoll(gm,{who:"pc:c1",target:cb.tokens[1].id,action:"attack",skill:"Fighting",ctx:"cb"});
  N.audit.doRoll(gm);
  const ask=g.msgs.find(m=>m.kind==="ask");assert(ask&&ask.roll.fight);return ask;
}
function answer(s,ask,v=s.player){
  const {N,g,gm}=s;
  N.views.pop(); N.audit.askRoll(v,ask.id); N.views.push(gm);
  const m=g.msgs.find(m=>m.roll?.due===ask.id);
  assert(m);return m;
}
for (const variant of ["same","away","different","newer","missing","old","overlap","unready","legacy","legacyNew","turn"]) {
  run("attack_"+variant,(s)=>{
    const {N,g,gm,ch,fight}=s;
    const first=fight("A"),ask=sendAttack(s,first);
    assert.equal(ask.roll.cid,"A");assert.equal(ask.roll.round,first.exchange);
    if(variant.startsWith("legacy")) for (const k of ["cid","turnToken","round","actorToken"]) delete ask.roll[k];
    const m=answer(s,ask);
    if (["away","different"].includes(variant)) {gm.ui.ch="dm-p1"; N.focusFight(gm.ui.ch);}
    if (variant==="different") fight("B");
    if (variant==="newer"||variant==="legacyNew") {N.cbEnd();fight("B");}
    if (variant==="turn") first.exchange++;
    if (variant==="overlap") first.pending={att:"bA",def:"aA",stage:"defend",msgId:"previous",total:3};
    if (variant==="missing") g.msgs.splice(g.msgs.indexOf(ask),1);
    if (variant==="old") fill(N,800);
    if (variant==="unready") N.campaignReady=()=>false;
    N.renderAll();
    assert.equal(g.fch,gm.ui.ch);
    if (["missing","overlap","unready"].includes(variant)) {
      assert.equal(m.roll.due,ask.id);
      if(variant==="missing")g.msgs.unshift(ask);
      if(variant==="overlap"){assert.equal(first.pending.msgId,"previous");first.pending=null;}
      if(variant==="unready") N.campaignReady=()=>true;
      N.invalidateActions();N.renderAll();
    }
    assert.equal(m.roll.due,undefined);
    const expired=["newer","legacyNew","turn"].includes(variant);
    assert.equal(!!m.roll.unused,expired);
    assert.equal(first.pending?.def,expired?undefined:"bA");
    if(g.combat.id==="B")assert(!g.combat.pending);
    N.invalidateActions();N.renderAll();
    const notices=g.msgs.filter(x=>x.kind==="sys"&&x.text.includes("attacks"));
    assert.equal(notices.length,expired?0:1);
    if(!expired)assert.equal(notices[0].ch,ch);
  });
}
run("endCancels",s=>{
  const {N,g,fight}=s, cb=fight("A"), ask=sendAttack(s,cb);
  N.cbEnd();assert(ask.roll.cancelled);
  N.audit.askRoll(s.player,ask.id);assert(!g.msgs.some(m=>m.roll?.due));
});
run("missingReplyCancel",s=>{
  const {N,g,gm,act,fight}=s,cb=fight("A"),ask=sendAttack(s,cb);
  const reply=answer(s,ask);g.msgs.splice(g.msgs.indexOf(reply),1);
  N.invalidateActions();N.renderAll();
  act(gm,"cbNext");assert.equal(gm.ui.sheet,"askRoll");assert.equal(gm.ui.sheetArg,ask.id);
  act(gm,"askCancel",{id:ask.id});assert(ask.roll.cancelled);assert(!N.awaitingFightRoll(cb));
  // A stale player writes the old request roll field and its delayed answer.
  delete ask.roll.cancelled;ask.roll.done=reply.id;g.msgs.push(reply);N.invalidateActions();N.renderAll();
  assert(reply.roll.unused);assert(!cb.pending);assert(!N.awaitingFightRoll(cb));
});
run("missingSettledReply",s=>{
  const {N,g,fight}=s,cb=fight("A"),ask=sendAttack(s,cb);
  const reply=answer(s,ask);N.renderAll();assert.equal(ask.answerId,reply.id);
  g.msgs.splice(g.msgs.indexOf(reply),1);N.invalidateActions();N.renderAll();
  assert(!N.awaitingFightRoll(cb));cb.pending=null;
  delete reply.roll.replyTo;reply.roll.due=ask.id;g.msgs.push(reply);N.invalidateActions();N.renderAll();
  assert(!cb.pending);assert(!reply.roll.due);assert.equal(reply.roll.replyTo,ask.id);
  assert.equal(g.msgs.filter(m=>m.kind==="sys"&&m.text.includes("attacks")).length,1);
});
run("combatControls",({N,g,pc,gm,ch,act,fight})=>{
 const cb=fight("A"),[a,d]=cb.tokens, dice=[0,1,0,-1];
 const att=N.push({kind:"roll",ch,by:"gm",roll:{who:pc.short,whoKey:"pc:"+pc.id,dice,bonus:1,skill:"Fighting",action:"Attack",invokes:[],fight:true}});
 const def=N.push({kind:"roll",ch,by:"gm",roll:{who:d.name,whoKey:"tok:"+d.id,dice,bonus:0,opp:1,skill:"Athletics",action:"Defend",invokes:[],fight:true}});
 cb.pending={att:a.id,def:d.id,total:1,skill:"Fighting",stage:"defend",msgId:att.id,defMsg:def.id};
 N.cbResolve();assert.equal(cb.pending.shifts,1);act(gm,"cbAbsorb",{k:"box",i:"0"});assert(d.stress[0]);
 N.cbShift(-1);assert(!d.stress[0]);assert.equal(cb.aspects.filter(x=>x.boost).length,1);
 N.cbShift(-2);assert.equal(cb.aspects.filter(x=>x.boost).length,0);assert.equal(N.outcome(def.roll).k,"succ");

});
run("lateContest",({N,g,gm,player,act,ch,fight})=>{
 const cb=fight("A"),[a,d]=cb.tokens;
 Object.assign(cb,{kind:"contest",ord:[d.id,a.id],turn:1,scoreBy:"team",goal:3,score:{},rnd:{rolls:{}}});
 const foe=N.push({ch,kind:"roll",by:"gm",roll:{who:d.name,whoKey:"tok:"+d.id,skill:"Notice",action:"Overcome",dice:[0,0,0,0],bonus:0,fight:true,contest:cb.id,invokes:[]}});
 cb.rnd.rolls[d.id]=foe.id;
 N.openRoll(gm,{who:"pc:c1",action:"overcome",skill:"Crafting",ctx:"cb",contest:true});
 N.audit.doRoll(gm);const ask=g.msgs.find(m=>m.kind==="ask");assert(ask);
 assert.equal(N.cbNext(),false);assert.equal(cb.exchange,1);assert.equal(cb.score.foe||0,0);
 N.views.pop();N.audit.askRoll(player,ask.id);N.views.push(gm);N.renderAll();
 assert(cb.rnd.rolls[a.id]);assert.equal(cb.exchange,1);
 N.cbNext();assert.equal(cb.exchange,2);assert.equal(cb.score.foe||0,0);assert(cb.score.ally>=1);
});
for(const order of ["gmFirst","playerFirst"]){
  run("duplicate_"+order,s=>{
    const {N,g,gm,player,fight}=s,cb=fight("A"),ask=sendAttack(s,cb);
    const first=order==="gmFirst"?gm:player,last=first===gm?player:gm;
    // A second device rolled before it saw the first device's response.
    N.views.pop();N.audit.askRoll(last,ask.id);const second=g.msgs.pop();
    delete ask.roll.done;N.views.push(gm);N.audit.askRoll(first,ask.id);N.renderAll();
    const chosen=cb.pending.msgId;
    ask.roll.done=second.id;g.msgs.push(second);N.invalidateActions();N.renderAll();
    assert.equal(ask.roll.done,chosen);assert.equal(cb.pending.msgId,chosen);assert(second.roll.unused);
    assert.equal(g.msgs.filter(m=>m.kind==="sys"&&m.text.includes("attacks")).length,1);
  });
}
for(const n of [399,400]){
 run("heal_"+n,({N,g,pc,gm,act,ch})=>{
   const k="mild",v="Bruise",st="recovering";pc.cons[k]=v;N.setConSt(pc,k,st);
   const roll={who:pc.short,whoKey:"pc:"+pc.id,skill:"Strength",bonus:4,action:"Overcome",opp:5,dice:[1,0,0,-1],invokes:[],heal:{c:pc.id,k,v,st,who:pc.short}};
   const m=N.push({ch,kind:"roll",by:"gm",roll});N.audit.conSettle(pc,roll.heal,N.outcome(roll));
   for(let i=0;i<n;i++)N.push({ch:"table",kind:"meta",by:"p1",text:"filler"});
   act(gm,"shifts",{id:m.id});act(gm,"shAdj",{d:"1"});act(gm,"shAdj",{d:"1"});act(gm,"shApply");
   N.invalidateActions();N.renderAll();assert.equal(roll.heal.res,"healed");assert(!pc.cons.mild);
 });
}
// G3. Test boards get throwaway combat fields, regular card and chat activity is durable.
for (const finish of ["cbCancelSetup","cbTest"]) {
  run("testSetup_"+finish,({N,g,fight,pc,gm,act})=>{
    const cb=fight("trial",true),t=cb.tokens[0];cb.state="setup";pc.fp=4;
    act(gm,"tokFp",{t:t.id,d:"-1"});act(gm,"tokStress",{t:t.id,i:"0"});
    N.tokSrcCons(t).mild="Trial injury";
    const copy=N.trialCard(t);assert.equal(copy.fp,3);assert(copy.stress.phys[0]);
    act(gm,finish);assert(!g.trialBoards[cb.id]);
    assert.equal(pc.fp,4);assert(!pc.stress.phys[0]);assert(!pc.cons.mild);
  });
}
run("testFight",s=>{
  const {N,g,gm,pc,second,ch,act,fight}=s;
  N.delMsg=id=>{g.msgs=g.msgs.filter(m=>m.id!==id);};
  pc.fp=3;pc.sasp=["Cover"];N.setAspFree(pc,"Cover",1);pc.hc="Legend";
  const cb=fight("test",true),[a,d]=cb.tokens;
  d.type="supporting";const npc={id:d.ref,name:"Bandit",fp:3,cons:{},skills:{}};g.npcs.push(npc);
  g.tsnap={[cb.id]:{c:{[pc.id]:structuredClone({...pc,gold:77})},n:{}}};
  const original=JSON.stringify(g.tsnap);
  N.testSnap();
  const sim=N.trialCard(a);assert(sim!==pc);assert.equal(sim.gold,undefined);
  const m=N.push({ch:"dm-p1",by:"gm",kind:"roll",roll:{who:"PC1",skill:"History",action:"Overcome",dice:[0,1,0,1],bonus:0,invokes:[]}});
  const regular=N.push({ch,kind:"meta",by:"p1",text:"unrelated"});
  const legacy=N.push({ch,kind:"sys",by:"gm",text:"other",tf:cb.id});
  const board=N.push({ch,kind:"meta",by:"gm",text:"test",fc:cb.id});
  assert(!m.tf&&!regular.tf);assert.equal(board.tf,cb.id);
  act(gm,"tokFp",{t:a.id,d:"-1"});act(gm,"tokFp",{t:d.id,d:"1"});
  act(gm,"tokStress",{t:a.id,i:"0"});
  assert.equal(sim.fp,2);assert.equal(pc.fp,3);assert(!pc.stress.phys[0]);assert(N.tokStress(a).s[0]);
  assert.equal(N.tokFpPool(d).o.fp,4);assert.equal(npc.fp,3);
  cb.pending={att:d.id,def:a.id,stage:"absorb",shifts:1,fx:{}};
  N.cbAbsorb("mild");assert(sim.cons.mild);assert(!pc.cons.mild);
  N.tokSrcCons(d).mild="Bruised";assert(!npc.cons.mild);assert.equal(N.tokConsOwner(d).cons.mild,"Bruised");
  const roll=N.push({ch,kind:"roll",by:"gm",roll:{fight:true,cid:cb.id,who:pc.short,whoKey:"pc:"+pc.id,skill:"Notice",action:"Overcome",opp:2,dice:[0,0,0,0],bonus:1,invokes:[]}});
  for(const aspect of ["Cover","Legend"]){
    act(gm,"invoke",{id:roll.id});const i=N.invokeOptions(gm,roll).findIndex(o=>o.t===aspect);assert(i>=0);
    N.audit.doInvoke(gm,i,false);
  }
  assert.equal(N.aspFree(pc,"Cover"),1);assert.equal(N.aspFree(sim,"Cover"),0);
  assert.equal(sim.fp,1);assert.equal(pc.fp,3);
  gm.ui.xf={from:"c:c1",to:"c:c2",q:5,k:"gold"};
  act(gm,"xfGo");assert.deepEqual([pc.gold,second.gold],[5,15]);
  pc.fp=7;pc.notes="edited";pc.cons.mild="Real injury";npc.fp=9;
  act(gm,"cbEndGo");
  assert.deepEqual([pc.gold,second.gold,pc.fp,npc.fp],[5,15,7,9]);
  assert.equal(pc.notes,"edited");assert.equal(pc.cons.mild,"Real injury");
  assert(g.msgs.includes(m)&&g.msgs.includes(regular)&&g.msgs.includes(legacy));
  assert(!g.msgs.includes(board)&&!g.msgs.includes(roll));assert(!g.trialBoards[cb.id]);
  assert.equal(JSON.stringify(g.tsnap),original);
});
// G5, G6. Explicitly submit the same finished game more than once, including after history rebuild.
function start(s,kind="gorfog",extra={}){
  const {N,g,gm,ch,pc,second}=s;
  gm.ui.mgs={g:kind,ch,pcs:[pc.id,second.id],npcs:[],gold:true,ante:10,...extra};
  N.mg.act(gm,{dataset:{v:"start"}});
  return g.msgs.filter(m=>m.kind==="game").at(-1);
}
function finish(m){
  m.mg.dice={p1:"++++--"+"0".repeat(18),p2:"++----"+"0".repeat(18)};
  m.mv={p1:JSON.stringify({rl:{1:1}}),p2:JSON.stringify({rl:{1:1}})};
}
const move=({N,gm},m,v)=>N.mg.act(gm,{dataset:{id:m.id,v}});
run("unaffordable",s=>{
  s.second.gold=1;assert(!start(s));assert(s.N.mg.setupFoot(s.gm).includes("disabled"));
});
for(const n of [299,300,1500]){
  run("gorfog_"+n,s=>{
    const {N,pc,second}=s,m=start(s);finish(m);fill(N,n);
    N.campaignReady=()=>false;N.renderAll();assert(!m.mg.paid.end);
    N.campaignReady=()=>true;N.renderAll();N.invalidateActions();N.renderAll();
    assert(m.mg.paid.end);assert.deepEqual([pc.gold,second.gold],[20,0]);
  });
}
for(const variant of ["short","limit","missing","end","overlap"]){
  run("held_"+variant,s=>{
    const {N,g,pc,second}=s;
    const earlier=variant==="overlap"&&start(s),m=start(s);finish(m);
    if(earlier) finish(earlier);
    else if(variant==="limit")pc.gold=N.GOLD_MAX;
    else if(variant==="missing")delete g.chars[second.id];
    else second.gold=1;
    const before=earlier?[20,0]:[pc.gold,second.gold];
    N.renderAll();assert(m.mg.hold);assert(!m.mg.paid.end);assert.deepEqual([pc.gold,second.gold],before);
    if(variant==="end") {
      let prompts=0;
      s.env.confirm=()=>++prompts===2;
      move(s,m,"end");assert(!m.mg.over);assert.equal(prompts,0);
      N.mg.act(s.player,{dataset:{id:m.id,v:"void"}});assert.equal(prompts,0);
      move(s,m,"void");assert(!m.mg.over);assert(m.mg.hold);
      move(s,m,"void");N.renderAll();assert(m.mg.voided);assert(!m.mg.paid.end);
      second.gold=10;move(s,m,"retry");N.renderAll();assert.deepEqual([pc.gold,second.gold],[10,10]);return;
    }
    pc.gold=10;second.gold=10;g.chars[second.id]=second;
    N.renderAll();assert(m.mg.hold);move(s,m,"retry");N.invalidateActions();N.renderAll();
    assert(m.mg.paid.end);assert.deepEqual([pc.gold,second.gold],[20,0]);
  });
}
run("gorfogRoundTwoPending",s=>{
  const {N,gm,pc,second}=s,m=start(s,"gorfog",{ante:2});
  const play=JSON.stringify({rl:{1:1,2:1},b:{1:{c:"a"}}});
  m.mg.dice={p1:"++--00++",p2:"+---00+-"};m.mv={p1:play,p2:play};
  N.campaignReady=()=>false;N.renderAll();
  assert.equal(N.mg.summary(m),"Payout pending");
  assert(!N.mg.foot(gm,m).includes('data-v="end"'));
  move(s,m,"end");assert(!m.mg.over);assert(!m.mg.paid.end);
  N.campaignReady=()=>true;N.renderAll();N.renderAll();
  assert(m.mg.paid.end);assert.equal(N.mg.summary(m),"PC1 won 8 gold");
  assert.deepEqual([pc.gold,second.gold],[14,6]);
});
run("firzhbal",s=>{
  const {N,pc,second}=s,m=start(s,"firz");m.mg.hands[0].deck="G7G2S7S2G3";
  m.mv={p1:JSON.stringify({h:0,s:true}),p2:JSON.stringify({h:0,s:true})};
  second.gold=1;N.renderAll();assert(m.mg.hold);assert(!m.mg.paid.h0);
  move(s,m,"fzNext");assert.equal(m.mg.h,0);
  second.gold=10;move(s,m,"retry");N.renderAll();
  assert(m.mg.paid.h0);assert.deepEqual([pc.gold,second.gold],[20,0]);
  move(s,m,"fzNext");assert.equal(m.mg.h,0);
});
// A result found finished on opening Norne, or left waiting past two minutes, may have been settled by hand: it holds.
run("lateResultHolds",s=>{
  const {N,env,gm,pc,second}=s,D=vm.runInContext("Date",env),m=start(s,"firz");m.mg.hands[0].deck="G7G2S7S2G3";
  N.campaignReady=()=>false;N.renderAll();
  m.mv={p1:JSON.stringify({h:0,s:true}),p2:JSON.stringify({h:0,s:true})};
  N.renderAll();const now=D.now;D.now=()=>now()+180000;
  pc.gold=second.gold=15;// the GM fixed the gold by hand meanwhile
  N.campaignReady=()=>true;N.renderAll();N.renderAll();
  assert(!m.mg.paid.h0);assert.deepEqual([pc.gold,second.gold],[15,15]);
  assert(N.mg.summary(m).includes("on hold"));assert(N.mg.foot(gm,m).includes("Pay out now"));
  env.window.confirm=()=>true;move(s,m,"void");N.renderAll();
  assert(m.mg.over&&m.mg.voided);assert.deepEqual([pc.gold,second.gold],[15,15]);
  D.now=now;
});
run("bluffPending",s=>{
  const {N,g,gm,pc,second}=s;
  N.campaignReady=()=>false;
  const m=start(s,"firz",{fv:"bluff",npcs:["Visitor"]});
  m.mg.hands[0].deck="G7G5G4S7S5S4M2";
  m.mv={p1:'{"h":0,"s":true}',p2:'{"h":0,"s":true}'};
  m.mg.np["n:Visitor"]='{"h":0,"s":true}';
  N.renderAll();assert.equal(N.mg.summary(m),"Payout pending");
  assert(!N.mg.foot(gm,m).includes('data-v="end"'));
  move(s,m,"end");move(s,m,"fzNext");assert(!m.mg.over);assert.equal(m.mg.h,0);
  N.campaignReady=()=>true;N.renderAll();N.renderAll();
  assert(m.mg.paid.h0);assert.deepEqual([pc.gold,second.gold],[20,0]);
  assert.equal(N.mg.summary(m),"PC1 won 20 gold");
});
run("bluffGuest",s=>{
  const {N,pc,second}=s;
  N.campaignReady=()=>false;
  const m=start(s,"firz",{fv:"bluff",npcs:["Visitor"]});
  m.mg.hands[0].deck="G4G5G7S4S5S7M2";
  m.mv={p1:'{"h":0,"s":true}',p2:'{"h":0,"s":true}'};
  m.mg.np["n:Visitor"]='{"h":0,"s":true}';
  N.campaignReady=()=>true;N.renderAll();
  assert.equal(N.mg.summary(m),"Guest won. Bets returned.");
  assert.deepEqual([pc.gold,second.gold],[10,10]);
});
for (const fv of ["bluff","gamb"]) run("session_"+fv,s=>{
  const {N,g,gm,player,pc,second}=s;
  const options={fv,npcs:["Visitor"],ante:5};
  pc.gold=second.gold=100;
  g.npcs=[N.npcCard({id:"visitor",name:"Visitor",gold:100})];
  N.campaignReady=()=>false;
  const m=start(s,"firz",options), game=m.mg;
  for(let h=0;h<3;h++){
    assert.equal(game.h,h);assert.equal(game.hands.length,h+1);
    game.hands[h].deck="G7G5G4S7S5S4M6M7O2";
    assert.match(N.mg.summary(m),/PC1.*turn/);
    m.mv={p1:JSON.stringify({h,s:true}),p2:JSON.stringify({h,s:true})};
    game.np["n:Visitor"]=JSON.stringify({h,s:true});
    N.campaignReady=()=>true;N.renderAll();N.renderAll();
    assert.equal(Object.keys(game.paid).length,h+1);
    assert.deepEqual([pc.gold,second.gold,g.npcs[0].gold],[100+(fv==="bluff"?10:5)*(h+1),100-5*(h+1),100-5*(h+1)]);
    assert(N.mg.foot(gm,m).includes("Deal hand "+(h+2)));
    assert(N.mg.foot(player,m).includes("Waiting for the GM"));
    gm.ui.sheet=null;gm.ui.mgs={g:"firz",ch:s.ch,pcs:[pc.id,second.id],gold:true,...options};
    assert(N.mg.setupFoot(gm).includes("Resume"));
    assert.equal(start(s,"firz",options),m);assert.equal(gm.ui.sheetArg,m.id);
    assert.equal(g.msgs.filter(x=>x.kind==="game").length,1);
    N.mg.act(player,{dataset:{id:m.id,v:"fzNext",h:String(h)}});assert.equal(game.h,h);
    if(h<2){
      N.campaignReady=()=>false;
      if(h) N.mg.act(gm,{dataset:{id:m.id,v:"fzNext",h:"0"}});
      assert.equal(game.h,h);move(s,m,"fzNext");
    }
  }
  move(s,m,"end");assert(game.over);assert.notEqual(start(s,"firz",options),m);
});
run("insufficientDouble",s=>{
  const {N,player}=s,m=start(s,"firz");m.mg.hands[0].deck="G7G2S7S2G3";
  N.mg.act(player,{dataset:{id:m.id,v:"fzDbl"}});assert(!m.mv?.p1);
  const dice=start(s);dice.mg.dice={p1:"0".repeat(24),p2:"0".repeat(24)};
  dice.mv={p1:JSON.stringify({rl:{1:1}}),p2:JSON.stringify({rl:{1:1}})};
  N.mg.act(player,{dataset:{id:dice.id,v:"gfBet",k:"d"}});assert(!JSON.parse(dice.mv.p1).b);
});
run("oddTie",s=>{
  const {N,pc,second,third}=s,m=start(s,"gorfog",{ante:1,pcs:[pc.id,second.id,third.id]});
  finish(m);m.mg.dice.p3=m.mg.dice.p2;m.mg.dice.p2=m.mg.dice.p1;m.mv.p3=m.mv.p2;
  N.renderAll();assert(m.mg.paid.end);assert.deepEqual([pc.gold,second.gold,third.gold],[11,10,9]);
});
run("guest",s=>{
  const {N,pc,second}=s,m=start(s,"gorfog",{npcs:["Visitor"]});
  finish(m);const guest=m.mg.pl.find(p=>p.guest);assert(guest);
  m.mg.dice[guest.k]="++++++"+"0".repeat(18);m.mg.np[guest.k]=m.mv.p1;
  N.renderAll();assert(m.mg.paid.end);assert.deepEqual([pc.gold,second.gold],[10,10]);
});
run("fanik",s=>{
  const {N,pc,second}=s,m=start(s,"fanik");
  m.mg.sp=[{n:1,bets:{p1:JSON.stringify([["n:2",10]]),p2:JSON.stringify([["n:3",10]])}}];
  m.mg.pendingSpin=true;second.gold=1;N.renderAll();assert(m.mg.hold);assert.equal(pc.gold,10);
  second.gold=10;move(s,m,"retry");N.renderAll();assert(m.mg.paid.r0);
  assert.deepEqual([pc.gold,second.gold],[0,0]);
});
if(!process.exitCode)console.log(count+" gameplay checks passed.");
