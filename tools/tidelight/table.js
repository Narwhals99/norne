/* Fictional, memory-only player table for the standalone review build. */
(function(){
  const N = window.N, g = N.G, channel = 'grp-wake';
  const players = [
    ['Finn','Cassian Vale','Cassian','noble-duelist'],
    ['Rose','Lyra Wren','Lyra','rogue-woman'],
    ['Eli','Bram Alder','Bram','dwarf-warrior'],
    ['Ada','Eira Thorn','Eira','elf-archer']
  ];
  // Live presence and writes are excluded. Local actions still use Norne’s controller.
  N.typingMark = N.typingStopAll = () => {};
  N.toggleNotify = v => { N.toast(v,'Notifications are off in the preview.'); N.render(v); };
  N.storeImg = data => data;
  N.dropImg = () => {};
  N.delMsg = id => {
    const i = g.msgs.findIndex(m => m.id === id && m.by === g.role && N.ownDelKinds.includes(m.kind));
    if (i !== -1) { g.msgs.splice(i,1); N.invalidateScenes(); }
  };
  N.MEMBERS = [];
  N.me = () => ({name:'Finn',role:'p1',email:'player@example.invalid'});
  N.seatsOf = () => ['p1'];
  N.signOut = () => location.reload();
  N.gated = null;
  N.gateHtml = () => '';
  g.role = 'p1'; g.me = N.me(); g.P.gm.name = 'Reed'; g.gmPic = 'wizard-old';
  g.seen.p1 = {}; g.scenes = {};
  players.forEach(([name, full, short, portrait], i) => {
    const seat = 'p'+(i+1), id = 'pc'+(i+1), color = N.seatColor(seat);
    g.P[seat] = {name, id:seat, char:id, color};
    g.chars[id] = Object.assign(N.blankChar(id,seat), {name:full, short, portrait, color, built:true});
  });
  Object.assign(g.chars.pc1, {
    race:'Human', age:'29', hc:'Exiled captain of the Kestrel', trouble:'A debt to the drowned',
    aspects:['Never leave a hand behind'], gold:86, fp:2, refresh:3,
    skills:{Notice:4, Athletics:3, Deceive:3, Lore:2, Stealth:2, Will:2, Strength:1},
    stressV:{phys:[1,2,2],ment:[1,2,2]}, stress:{phys:[true,false,false],ment:[false,false,false]},
    inv:[['Brass compass',1,'The needle points seaward.','items'],['Coil of rope',1,'Thirty yards of tarred hemp.','items'],
      ['Stormglass',2,'It turns milky white before a storm.','potion'],['Harbor pass',1,'A fading red seal.','scroll']],
    bio:'Cassian sailed the Kestrel into a fog bank three winters ago. Last week he walked into port alone, dry as a bone.'
  });
  g.groups = [
    {id:'wake', name:'The Night Watch', party:true, seats:N.seats()},
    {id:'scout',name:'Scouting party',seats:['p1','p2']},
    {id:'supper',name:'Tavern talk',seats:N.seats(),meta:true}
  ];
  g.known.pc2 = {id:'pc2', name:'Lyra Wren', portrait:'rogue-woman', race:'Human'};
  g.maps = [{id:'world', def:true, name:'Nörne',lvl:'world',w:2600,h:2160,vis:true,src:'maps/norne.jpg',pins:[
    {id:'port',name:'Bellhaven',type:'town',rx:.37,ry:.46,vis:true,desc:'A port of slate roofs and salt.'}]}];
  g.party = {map:'world',rx:.48,ry:.50};
  g.cats = [{name:'Places',ic:'places'},{name:'People',ic:'person'},{name:'History',ic:'history'}];
  g.wiki = [
    {id:'bell',title:'Bellhaven',cat:'Places',body:['At low tide you can walk the old road out to the bell tower. There is no record of who built it.'],img:'art/bg/harbor-ship.jpg'},
    {id:'reach',title:'The Salt Reach',cat:'Places',body:['A narrow sound between the last two lights on the coast.'],img:'art/bg/storm-sea-night.jpg'},
    {id:'keeper',title:'The keeper',cat:'People',body:['An appointment for life, traditionally given to the worst swimmer in town.']},
    {id:'gale',title:'The winter gale',cat:'History',body:['Six ships went missing the night the lamps went dark. Five of them have come home.']}
  ];
  g.news.issues = [{id:'ed1',t:Date.now()-3e6,paper:'The Bellhaven Post',no:'17',date:'12 Frostfall',price:'2 copper',
    headline:'Last light goes out in the Reach',limg:'art/bg/harbor-ship.jpg',lead:'The harbor master has ordered the chain raised until a replacement keeper can be found. Three captains have already set out in search of the last one.',stories:[],notices:['Lost — one brass compass. Reward offered.']}];
  const scene = {title:'The Drowned Bell',where:'The Salt Reach',art:'art/bg/storm-sea-night.jpg#f=50,14,1',tod:'night',aspects:[{t:'High tide'},{t:'Salt fog'}]};
  let t = Date.now()-18*60000;
  function add(by,kind,text,extra={},ch=channel) {
    const id='m'+g.msgs.length;
    g.msgs.push({id,ch,by,kind,text,t,as:kind==='rp' ? (by==='gm' ? 'Narrator' : N.charOf(by).short) : '',...extra});
    t+=51000; return id;
  }
  add('p3','meta','Same time on Thursday?',{},'table');
  add('gm','meta','Yes, see you then!',{},'table');
  add('gm','meta','You recognize the seal.',{},'dm-p1');
  add('gm','ask','',{roll:{ask:'p1',who:'Cassian',whoKey:'pc:pc1',skill:'Lore',action:'Overcome',bonus:2,opp:2,invokes:[]}},'dm-p1');
  add('p2','rp','"Meet me at the docks."',{},'grp-scout');
  add('p3','meta','I still have the notes.',{},'grp-supper');
  for (const m of g.msgs) if (m.ch!=='table') g.seen.p1[m.ch]=t;
  const msg=add('gm','scene','',{scene});
  g.scenes[channel]={...scene,msg};
  const roll=(by,skill,bonus,dice,opp)=>add(by,'roll','',{roll:{who:N.charOf(by).short,whoKey:'pc:'+N.charOf(by).id,skill,action:'Overcome',dice,bonus,opp,invokes:[]}});
  add('p4','rp','"Last boat leaves at midnight."');
  roll('p2','Athletics',3,[1,0,0,-1],2);
  add('p1','meta','Did we bring the lantern?');
  add('p3','meta','I have it. Still no oil though.');
  add('p4','rp','Eira draws the little boat alongside the tower.');
  roll('p1','Notice',4,[0,1,1,-1],3);
  add('gm','rp','The bell rings once beneath the hull. A moment later, every light along the coast goes out.');
  add('p2','rp','Lyra leans over the rail. "How deep is it here?"');
  add('p1','rp','"Deep enough to hide a church."');
  add('p3','rp','"Then who’s ringing the bell?"');
  add('gm','rp','A rope breaks the surface. Someone has tied it to the boat.');
  N.reviewTable = v => {
    Object.assign(v.ui,{ch:channel,mode:'rp',mapId:'world',stick:true});
    v.tidelight = true;
    const q=new URLSearchParams(location.search);
    if (q.has('battle')) {
      // Populate only the in-memory table with the regular board and rules.
      N.cbBegin(channel, 'fight');
      const cb = g.combat;
      cb.title = 'Crossing at low water';
      N.cbQuickZones();
      const npc = N.npcCard({name:'The keeper', portrait:'town-guard', skills:{Notice:2}});
      g.npcs.push(npc);
      const token = N.tokFromNpc(npc, 'foe');
      token.zone = cb.zones[2].id;
      cb.tokens.push(token);
      cb.tokens[1].zone = cb.zones[1].id;
      N.cbStart(); cb.joined = N.seats();
      N.cbNotice(); N.cbFirst(cb.tokens[0].id); N.cbGo();
    }
    if (q.has('day')) v.theme='day';
    if (q.has('night')) v.theme='night';
    if (q.has('guide')) { v.ui.sheet='compass'; }
    if (q.has('compare')) { v.tidelight=false; v.lay='classic'; v.style='storybook'; }
    N.render(v);
  };
})();
