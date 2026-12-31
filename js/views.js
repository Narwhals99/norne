/* Norne: every screen, rendered for the viewer (GM or player, phone or desktop). */
(function(){
const N = window.N, {esc, fmt, IC, STAR, MARK, sgn, ladderWord, rollTotal, diceSum, outcome} = N;
const G = () => N.G;
/* Formatting a time through the browser's locale code is slow, and a redraw asks for every message's time and date again
   (it was over a third of every redraw). The formatters are made once and each minute's text is kept. */
const DTF = {}, dtf = (k, o) => DTF[k] || (DTF[k] = new Intl.DateTimeFormat([], o));
const TXT = new Map(), txt = (k, t, o) => { const key = k + Math.floor(t / 60000); let r = TXT.get(key);
  if (r === undefined) { if (TXT.size > 6000) TXT.clear(); r = dtf(k, o).format(new Date(t)); TXT.set(key, r); } return r; };
const hhmm = t => txt('t', t, {hour:'numeric', minute:'2-digit'});
/* Jake: the real-world day a message was sent. Chats get a divider line wherever the day changes, and every time shows its full date on hover */
const dayKey = t => { const d = new Date(t); return d.getFullYear() * 400 + d.getMonth() * 32 + d.getDate(); };
const fullDate = t => txt('d', t, {weekday:'long', month:'long', day:'numeric', year:'numeric'});
const dayName = t => { const d = new Date(t), now = new Date(), y = new Date(now); y.setDate(now.getDate() - 1);
  if (dayKey(d) === dayKey(now)) return 'Today';
  if (dayKey(d) === dayKey(y)) return 'Yesterday';
  return d.toLocaleDateString([], {weekday:'short', month:'short', day:'numeric', ...(d.getFullYear() === now.getFullYear() ? {} : {year:'numeric'})}); };
const timeTag = t => `<time datetime="${new Date(t).toISOString()}" title="${esc(fullDate(t))} · ${hhmm(t)}">${hhmm(t)}</time>`;
const isGM = v => v.role === 'gm';
/* Storybook Night: a few real stars of the star tile (same seeded maths as index.html) glint now and then.
   Made once; css/sky.css shows them only in Storybook Night with motion allowed. */
let glintsCache = '', glintsKey = '';
const glintsHtml = () => {
  /* only the stars this device's screen can show: every glint is an animation the browser keeps running, seen or not
     (a phone ran 80 of them, about a dozen on screen) */
  const sw = Math.max(screen.width || 0, innerWidth || 0) + 20, sh = Math.max(screen.height || 0, innerHeight || 0) + 20, key = sw + 'x' + sh;
  if (glintsCache && glintsKey === key) return glintsCache;
  glintsKey = key;
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, st = [];
  for (let i = 0; i < 210; i++) { const r = rnd() * 1.05 + .25; rnd(); const a = rnd() * .6 + .2; st.push({x:rnd() * 520, y:rnd() * 520, ok:r > 1.05 && a > .6}); }
  for (let i = 0; i < 4; i++) { const x = rnd() * 500 + 10, y = rnd() * 500 + 10; rnd(); st.push({x, y, ok:true, gold:true}); }
  const pick = st.filter(o => o.ok), out = [];
  let k = 0;
  for (let ty = 0; ty < 1040; ty += 520) for (let tx = 0; tx < 2080; tx += 520) pick.forEach((o, i) => {
    if (!o.gold && (i + tx / 520 + ty / 260) % 4) return;
    const t = 9 + (k * 7.3) % 13, d = -((k * 4.1) % t);
    if (o.x + tx < sw && o.y + ty < sh) out.push(`<i class="gl${o.gold ? ' g' : ''}" style="left:${(o.x + tx).toFixed(1)}px;top:${(o.y + ty).toFixed(1)}px;--t:${t.toFixed(1)}s;--d:${d.toFixed(1)}s"></i>`);
    k++;
  });
  return (glintsCache = `<div class="sketchsky" aria-hidden="true"></div><div class="glints" aria-hidden="true">${out.join('')}</div>`);
};
const pn = c => G().P[c.player]?.name || 'A former player';
const fateDie = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><path d="M12 8.2v7.6M8.2 12h7.6"/></svg>';
N.fateDie = fateDie;

/* ================= shell ================= */
N.appHtml = function(v){
  const g = G(), gm = isGM(v), ph = v.dev === 'phone';
  v._panes = null; /* deskPage fills in what the desktop side panels show this time */
  v._dtTools = ''; v._dtRail = null; /* the chat's buttons and the side panel width for the desktop top bar */
  /* phone players open their inventory from the character sheet, so no Inventory tab there */
  if (ph && !gm && v.ui.tab === 'inv') { v.ui.tab = 'hero'; v.ui.charSel = null; v.ui.heroInv = true; }
  /* the new layout: four tabs. News sits inside World, Inventory inside Character, and the GM tab became the Actions menu */
  const nl = N.nlOn(v);
  if (nl && v.ui.tab === 'gm') v.ui.tab = 'chat';
  const tabs = nl ? [['chat','Chat','chat'],['map','Map','map'],['world','World','world'], gm ? ['cast','Cast','cast'] : ['hero','Character','hero']]
    : [['chat','Chat','chat'],['map','Map','map'],['world','World','world'],['news','News','newsL'], ...(gm ? [['cast','Cast','cast'], ['gm','GM','crown']] : [['hero','Character','hero'], ...(ph ? [] : [['inv','Inventory','bag']])])];
  const cur = id => v.ui.tab === id || (nl && ((id === 'world' && v.ui.tab === 'news') || (id === 'hero' && v.ui.tab === 'inv')));
  const otherUnread = N.channelsFor(v.role).some(c => !(v.ui.tab === 'chat' && v.ui.ch === c) && !N.chArchived(c) && N.unread(v.role, c));
  const fightLive = Object.values(N.allFights()).some(f => f.state === 'live');
  const newsNew = gm ? 0 : N.newsUnseen(v.role).length;
  /* Level Up (Jack): +1 on Character when a player has points to spend, and on Cast for the GM per level up waiting for approval */
  const lvlN = gm ? N.pcs().filter(c => c.lvl && c.lvl.st === 'sent').length : (N.charOf(v.role)?.lvl?.st === 'open' ? 1 : 0), lvlTab = gm ? 'cast' : 'hero';
  const me = N.personObj(v.role);

  const shelfOn = v.ui.tab === 'chat' && !(nl && !ph);
  /* desktop (old layout): the nav is always the slim icon rail, on every tab, so it never jumps between a labelled list and icons (Jack, 2026-11-28). The chat list sits beside it on the Chat tab only. */
  const dtop = N.dtopOn(v);
  const railOn = v.dev === 'desktop' && !nl && !dtop;
  const drawer = railOn && N.chatDrawer(v), hideShelf = drawer ? !v.ui.drawerOpen : v.ui.shelfOff;
  const nav = `<nav class="nav" aria-label="Sections">
    <div class="mark">${MARK}<b>N<small>ORNE</small></b></div>
    <div class="navl scroll">
      ${shelfOn && v.dev === 'desktop' && hideShelf ? `<button type="button" class="ni shopen" data-a="shelfDt" title="Show the chat list" aria-label="Show the chat list">${IC('list')}<span>Chats</span></button>` : ''}
      ${tabs.map(([id,l,ic]) => `<button type="button" class="ni" title="${l}" data-a="tab" data-v="${id}" ${cur(id)?'aria-current="page"':''}>${IC(ic)}<span>${l}</span><span class="end">${id==='chat'&&fightLive?`<span class="tag ember">${IC('swords')}Fight</span>`:''}${id==='chat'&&(shelfOn||gm||railOn)&&!nl&&otherUnread?'<span class="dot"></span>':''}${(id==='news'||(nl&&id==='world'))&&newsNew?`<span class="badge gold">${newsNew}</span>`:''}${id===lvlTab&&lvlN?`<span class="badge gold" title="Level up">${lvlN}</span>`:''}</span></button>
        ${id==='chat' && (!shelfOn && !railOn && (!gm || nl)) ? `<div class="sub" role="group" aria-label="Chats">${N.channelsFor(v.role).filter(c => !N.chArchived(c) || c === v.ui.ch).map(c => chanBtn(v,c)).join('')}</div>` : ''}`).join('')}
    </div>
    <div class="art" aria-hidden="true"></div>
    ${nl && !ph ? '<div class="navgrip" role="separator" aria-orientation="vertical" aria-label="Drag to resize the menu" title="Drag to resize"></div>' : ''}<button type="button" class="who" data-a="sheet" data-v="profile">${N.av(me,38)}<span><b>${esc(me.name)}</b><small>${gm?'Game master':'Player'}</small></span><span class="end">${IC('gear')}</span></button>
  </nav>`;

  /* desktop top bar (N.dtopOn): the left rail holds only the chats, the sections sit in a slim bar along the top */
  const dtNav = dtop ? chatRail(v, me, gm) : '';

  const tabbar = `<nav class="tabbar" aria-label="Sections">${tabs.map(([id,l,ic]) => `<button type="button" data-a="tab" data-v="${id}" ${cur(id)?'aria-current="page"':''}><span class="ti">${IC(ic)}</span>${l}${id==='chat'&&fightLive?`<span class="fightdot">${IC('swords')}</span>`:id==='chat'&&otherUnread?'<span class="dot"></span>':''}${(id==='news'||(nl&&id==='world'))&&newsNew?'<span class="dot"></span>':''}${id===lvlTab&&lvlN?`<span class="tbn" aria-label="${lvlN} level up">${lvlN}</span>`:''}</button>`).join('')}</nav>`;

  let page = '';
  if (v.ui.tab === 'chat') { const tg = todGlow(v); page = chatPage(v); if (tg) page = page.replace(/^(\s*<main class="page)([^>]*>)/, `$1 todpage$2${tg}`); }
  else if (v.ui.tab === 'map') page = `<main class="page">${mapPage(v)}</main>`;
  else if (v.ui.tab === 'world') page = `<main class="page${nl ? ' nlw' : ''}">${nl ? N.nl.worldSeg(v, newsNew) : ''}${worldPage(v)}</main>`;
  else if (v.ui.tab === 'news') page = `<main class="page${nl ? ' nlw' : ''}">${nl ? N.nl.worldSeg(v, newsNew) : ''}${newsPage(v)}</main>`;
  else if (v.ui.tab === 'hero') page = `<main class="page${nl ? ' nlw' : ''}">${nl ? N.nl.heroSeg(v) : ''}${heroPage(v)}</main>`;
  else if (v.ui.tab === 'cast') page = `<main class="page">${castPage(v)}</main>`;
  else if (v.ui.tab === 'inv') page = `<main class="page${nl ? ' nlw' : ''}">${nl ? N.nl.heroSeg(v) : ''}${invPage(v)}</main>`;
  else if (v.ui.tab === 'gm') page = `<main class="page">${gmPage(v)}</main>`;

  /* the chat's own buttons sit in the right part of the bar, centred over the side panels (or at the right end when they are folded) */
  const dtTools = dtop && v.ui.tab === 'chat' && v._dtTools ? `<div class="ttools${v._dtRail ? '' : ' off'}"${v._dtRail ? ` style="--railw:${v._dtRail}px"` : ''}><div class="tnt">${v._dtTools}${v._dtRail != null ? `<button type="button" class="ibtn" data-a="railFold" data-v="${v._dtFold}" aria-pressed="${!!v._dtRail}" aria-label="${v._dtRail ? 'Hide' : 'Show'} the side panels" title="${v._dtRail ? 'Hide' : 'Show'} the side panels">${N.nl && N.nl.PANEL || IC('list')}</button>` : ''}</div></div>` : '';
  const dtBar = dtop ? `<nav class="topnav" aria-label="Sections">${v.ui.tab === 'chat' && !N.splitOn(v) ? `<div class="tname"><h1>${esc(N.chName(v.ui.ch, v.role))}</h1>${N.chHint(v.ui.ch, v.role) ? `<span class="sub">${esc(N.chHint(v.ui.ch, v.role))}</span>` : ''}</div>` : ''}<div class="tnl">${tabs.filter(([id]) => id !== 'chat').map(([id,l,ic]) => `<button type="button" class="tbi" title="${l}" data-a="tab" data-v="${id}" ${cur(id)?'aria-current="page"':''}>${IC(ic)}<span>${l}</span>${id==='news'&&newsNew?`<span class="badge gold">${newsNew}</span>`:''}${id===lvlTab&&lvlN?`<span class="badge gold" title="Level up">${lvlN}</span>`:''}</button>`).join('')}</div>${dtTools}</nav>` : '';
  const tip = nl ? N.nl.tipHtml(v, page) : '';
  return `<div class="stars" aria-hidden="true"></div>${todGlow(v)}${glintsHtml()}${tip}${N.TEST ? `<div class="testbar" role="status"><b>GM test mode</b><span>A pretend table. Nothing here is saved or sent.</span><button type="button" data-a="gmTest" data-v="off">Leave</button></div>` : ''}
    ${dtop ? `<div class="shell dtop">${dtNav}${dtBar}${page}</div>` : `<div class="shell${v.dev === 'desktop' && v.ui.tab === 'chat' && N.fightAvail(v) && v.ui.fightOpen ? ' compact' : ''}${railOn ? ' shelved' : ''}${drawer ? ' chat-drawer' : ''}${railOn && (!shelfOn || hideShelf) ? ' shelf-off' : ''}"${v.ui.shelfW || v.ui.navW ? ` style="${v.ui.shelfW ? `--shelfw:${v.ui.shelfW}px;` : ''}${v.ui.navW ? `--navw:${v.ui.navW}px` : ''}"` : ''}>${nav}${shelfOn && v.dev === 'desktop' && !hideShelf ? shelfHtml(v) + (drawer ? '<div class="duo-scrim" data-a="shelfDt"></div>' : '') : ''}${page}${tabbar}</div>`}
    ${shelfOn && v.dev === 'phone' && v.ui.shelf ? `<div class="scrim shelf-scrim" data-a="shelf"></div>${shelfHtml(v)}` : ''}
    ${v.ui.sheet ? `<div class="scrim" data-a="closeSheet"></div>${N.sheetHtml(v)}` : ''}
    ${v.ui.pop ? `<div class="scrim" style="background:transparent;backdrop-filter:none" data-a="closePop"></div>${popHtml(v)}` : ''}
    ${v.ui.alertBox ? `<div class="scrim alert-scrim"></div><div class="alertbox" role="alertdialog" aria-modal="true" aria-label="${esc(v.ui.alertBox.title)}"><span class="ic">${IC('warn')}</span><h3>${esc(v.ui.alertBox.title)}</h3><p>${esc(v.ui.alertBox.body)}</p><div class="btns">${v.ui.alertBox.btns.map(([l, a, cls]) => `<button type="button" class="btn ${cls}" data-a="${a}">${esc(l)}</button>`).join('')}</div></div>` : ''}
    ${N.updReady && !v.ui.toast ? `<div class="toast upd" role="status"><span class="star4"></span><span>Norne was updated.</span><button type="button" data-a="appReload">Reload</button><button type="button" data-a="appLater" aria-label="Not now">${IC('x')}</button></div>` : ''}
    ${N.newFog && N.newFog(v) && !v.ui.toast && !N.updReady ? `<div class="toast upd" role="status"><span class="star4"></span><span>New on the map: fog of war</span><button type="button" data-a="newFog" data-v="go">Open map</button><button type="button" data-a="newFog" aria-label="Got it">${IC('x')}</button></div>` : ''}
    ${v.ui.toast ? `<div class="toast" role="status"><span class="star4"></span><span>${esc(v.ui.toast.text)}</span>${v.ui.toast.undo?'<button type="button" data-a="undo">Undo</button>':''}</div>` : ''}`;
};

/* the scene's time of day tints the chat it is in (css/tod.css). A background layer only (Jack, 2026-12-02): one copy
   behind the whole shell, and one inside the chat page just above the page's own background, so every text, bubble,
   panel and button draws on top of it. Never in the way of a tap.
   Profile can turn it off on a device. The background is written inline so the Black and white look keeps its gradients */
function todGlow(v){
  const k = v.ui.tab === 'chat' && v.tod !== false ? (G().scenes[v.ui.ch] || {}).tod : null;
  return k && N.todOf(k) ? `<div class="todglow" data-tod="${k}" aria-hidden="true" style="background:var(--todbg)"></div>` : '';
}
/* the time of day line under a scene's name: a sun or moon and the name */
N.todLine = (sc, cls) => { const t = sc && N.todOf(sc.tod); return t ? `<span class="${cls || 'tod'}" data-tod="${t[0]}">${IC(t[2])}<span>${t[1]}</span></span>` : ''; };
/* desktop top bar: the left rail is only the chats, as round pictures with their new-message count, one group per kind
   of chat (the same groups and colours as the chat list) with a thin line between groups. The chat you are in is ringed
   while the Chat page is open. Its name shows on hover */
function chatRail(v, me, gm){
  const chs = N.channelsFor(v.role), live = chs.filter(c => !N.chArchived(c)), arch = chs.filter(c => N.chArchived(c));
  const bub = c => { const n = N.unread(v.role, c), on = v.ui.tab === 'chat' && v.ui.ch === c, nm = esc(N.chName(c, v.role)), cb = N.fightIn(c), fight = !!cb && (cb.state === 'live' || (gm && cb.state === 'setup'));
    return `<button type="button" class="crb${n && !on ? ' new' : ''}" data-k="${N.shSec(c)}" data-a="ch" data-v="${c}" title="${nm}" aria-label="${nm}${n && !on ? `, ${n} new` : ''}" ${on ? 'aria-current="true"' : ''}>${chanIcon(v, c, 46)}${fight ? `<span class="crf">${IC('swords')}</span>` : ''}${n && !on ? `<span class="badge">${n > 99 ? '99+' : n}</span>` : ''}</button>`; };
  const groups = shSecs(v).map(([k]) => live.filter(c => N.shSec(c) === k)).filter(l => l.length).map(l => `<div class="crg">${l.map(bub).join('')}</div>`);
  const extra = (gm ? `<button type="button" class="crb crx" data-a="sheet" data-v="dms" title="Private chats" aria-label="Private chats"><span class="cic">${IC('whisper')}</span></button><button type="button" class="crb crx" data-a="grpNew" title="New group chat" aria-label="New group chat"><span class="cic">${IC('plus')}</span></button>` : '')
    + (arch.length ? `<button type="button" class="crb crx" data-a="shArch" aria-expanded="${!!v.ui.shArch}" title="Archived chats" aria-label="Archived chats">${'<span class="cic">' + IC('archive') + '</span>'}</button>${v.ui.shArch || arch.includes(v.ui.ch) ? arch.map(bub).join('') : ''}` : '');
  return `<nav class="nav crail" aria-label="Chats">
    <div class="mark">${MARK}</div>
    <div class="navl scroll" data-sk="crail">${groups.join('')}${extra ? `<div class="crg">${extra}</div>` : ''}</div>
    <button type="button" class="who" data-a="sheet" data-v="profile" title="${esc(me.name)}" aria-label="You and settings">${N.av(me,42)}</button>
  </nav>`;
}
function chanIcon(v, c, sz){
  sz = sz || 24;
  const g = G();
  if (c === 'table') return `<span class="cic">${IC('users')}</span>`;
  if (c === 'gm') return `<span class="cic">${IC('lock')}</span>`;
  if (c.startsWith('grp-') && N.grpOf(c)?.pic) return N.av({name:N.grpOf(c).name, portrait:N.grpOf(c).pic}, sz, 'grpav');
  if (c.startsWith('grp-')) return `<span class="cic grp">${IC(N.grpOf(c)?.party || N.grpOf(c)?.was ? 'banner' : 'whisper')}</span>`;
  if (isGM(v)) return N.av(g.P[c.slice(3)] ? N.personObj(c.slice(3)) : {name:'?'}, sz);
  return N.av(N.personObj('gm'), sz);
}
N.chanIcon = chanIcon;
function chanBtn(v, c){
  const n = N.unread(v.role, c), cur = v.ui.tab === 'chat' && v.ui.ch === c;
  return `<button type="button" data-a="ch" data-v="${c}" title="${esc(N.chName(c, v.role))}" aria-label="${esc(N.chName(c, v.role))}" ${cur?'aria-current="true"':''} class="${n&&!cur?'new':''}">${chanIcon(v,c)}<span>${esc(N.chName(c, v.role))}</span>${n&&!cur?`<span class="badge">${n}</span>`:''}</button>`;
}
/* the Discord-style list of chats: always beside the chat on desktop, a drawer from the left on phones */
function chanLast(v, c){
  const ms = G().msgs;
  for (let i = ms.length - 1; i >= 0; i--) {
    const m = ms[i];
    if (m.ch !== c || m.fc || (m.kind === 'scene' && (m.quiet || !m.scene))) continue;
    if (m.kind === 'scene') return 'New scene: ' + m.scene.title;
    if (m.kind === 'roll') return `${m.by !== 'gm' && N.metaOnly(m.ch) ? N.metaName(m.by) : m.roll.who} rolled`;
    if (m.kind === 'ask') { if (m.roll && m.roll.done) continue; return `${m.roll ? m.roll.who : 'Someone'} is asked to roll`; }
    if (m.kind === 'fight' || m.kind === 'combat') return 'A fight';
    if (m.kind === 'pic') return `${isMe(v, m) ? 'You' : metaObj(m).name} sent a picture`;
    if (m.kind === 'news') return 'New edition of the paper';
    if (m.kind === 'dram') return 'A dramatic narration';
    if (m.kind === 'sys') return m.text || '';
    const who = isMe(v, m) ? 'You' : m.kind === 'ooc' || m.kind === 'meta' || N.metaRp(m) ? metaObj(m).name : N.speakerObj(m).name;
    return `${who}: ${N.plainText(m.text || '')}`;
  }
  return '';
}
/* a person out of character; in Everyone they show by their own name on every character */
const metaObj = m => N.msgPerson(m);
/* in Everyone, what you wrote on another of your characters is still yours */
const isMe = (v, m) => m.by === v.role || (N.metaOnly(m.ch) && N.sameUser(m.by, v.role));
function shelfRow(v, c){
  const n = N.unread(v.role, c), cur = v.ui.ch === c, cb = N.fightIn(c), fight = !!cb && (cb.state === 'live' || (isGM(v) && cb.state === 'setup'));
  return `<button type="button" class="shr${n&&!cur?' new':''}" data-a="ch" data-v="${c}" title="${esc(N.chName(c, v.role))}" ${cur?'aria-current="true"':''}>${chanIcon(v,c)}<span class="t"><b>${esc(N.chName(c, v.role))}</b><small>${esc(chanLast(v, c).replace(/\s+/g, ' ').slice(0, 90))}</small></span>${fight?`<span class="tag ember">${IC('swords')}</span>`:''}${n&&!cur?`<span class="badge">${n}</span>`:''}</button>`;
}
N.shelfHtml = v => shelfHtml(v);
/* Jack (2026-11-28): the chat list is split into one panel per kind of chat, each with its own colour, icon and heading,
   so Everyone, the party, chats with just the GM, player-to-player roleplay, Meta chats and GM notes never look alike.
   A group chat or party with only one person in it (a "Solo" chat or Solo party; several characters of the same account
   count as one person) is a chat with the GM, so it sits with the private chats */
N.grpSolo = c => { const gr = N.grpOf(c); if (!gr || gr.meta) return false;
  const who = new Set((gr.seats || []).map(s => N.G.P[s]?.uid || s)); return who.size === 1; };
N.shSec = c => c === 'table' ? 'all' : c === 'gm' ? 'notes' : c.startsWith('dm-') ? 'gm' : N.grpOf(c)?.meta ? 'meta' : N.grpSolo(c) ? 'gm' : N.grpOf(c)?.party ? 'party' : 'pp';
/* under a chat's name in its header: only who is in a group chat. Everyone, GM notes and private chats say it in their name */
N.chHint = (c, role) => c.startsWith('grp-') ? N.chSub(c, role) : '';
function shSecs(v){
  const gm = isGM(v);
  return [
    ['all', 'The table', 'users'],
    ['party', gm ? 'Parties' : 'Your party', 'banner'],
    ['gm', gm ? 'One on one' : 'You and the GM', 'crown'],
    ['pp', 'Player to player', 'mask'],
    ['meta', 'Meta chats', 'chatL'],
    ['notes', 'Only you', 'lock']];
}
/* Jack (2026-11-28): each panel folds from its heading (remembered per device, localStorage norne-shfold).
   A folded panel still shows the chat you're in, and its heading counts the new messages hidden inside */
N.shFolds = () => { try { return new Set(JSON.parse(localStorage.getItem('norne-shfold') || '[]')); } catch(e) { return new Set(); } };
function shelfSec(v, [k, t, ic], list, extra){
  if (!list.length && !extra) return '';
  const fold = N.shFolds().has(k), show = fold ? list.filter(c => c === v.ui.ch) : list;
  const n = list.filter(c => c !== v.ui.ch).reduce((a, c) => a + N.unread(v.role, c), 0);
  return `<section class="shg shsec${fold ? ' fold' : ''}" data-k="${k}" role="group" aria-label="${t}"><button type="button" class="shsh" data-a="shFold" data-v="${k}" aria-expanded="${!fold}" title="${fold ? 'Show' : 'Fold'} ${t}"><span class="shi">${IC(ic)}</span><span class="shht"><h3>${t}</h3>${fold ? `<small>${list.length} ${list.length === 1 ? 'chat' : 'chats'} folded</small>` : ''}</span>${!fold && list.length > 1 ? `<span class="shn" aria-label="${list.length} chats">${list.length}</span>` : ''}${n ? fold ? `<span class="badge" aria-label="${n} new">${n}</span>` : `<span class="shdot" aria-hidden="true"></span>` : ''}<span class="shcar" aria-hidden="true">${IC('caret')}</span></button>${show.length || (!fold && extra) ? `<div class="shrs">${show.map(c => shelfRow(v, c)).join('')}${fold ? '' : extra || ''}</div>` : ''}</section>`;
}
function shelfHtml(v){
  /* Jack (2026-11-28): the Party / Player to player / Meta filter boxes are gone; each panel folds from its heading instead */
  const gm = isGM(v), ph = v.dev === 'phone', chs = N.channelsFor(v.role);
  const me = N.personObj(v.role);
  /* beside an open fight on desktop the list shrinks to just the chat pictures, so the board keeps its room */
  const mini = !ph && fightAvail(v) && v.ui.fightOpen;
  return `<aside class="shelf${ph?' drawer':''}${mini?' mini':''}" aria-label="Chats">
    <header class="shh">${STAR.replace('<svg','<svg class="st"')}<h2>Chats</h2>${ph ? `<button type="button" class="ibtn" data-a="shelf" aria-label="Close the chat list">${IC('x')}</button>` : `<button type="button" class="ibtn sm shx" data-a="shelfDt" aria-label="Hide the chat list" title="Hide the chat list">${IC('left')}</button>`}</header>
    <div class="shl scroll" data-sk="shelf">
      ${(() => { const S = shSecs(v), live = chs.filter(c => !N.chArchived(c)), of = k => live.filter(c => N.shSec(c) === k);
        const dmNew = gm && N.seats().length ? `<button type="button" class="shr shnew" data-a="sheet" data-v="dms" title="Private chats"><span class="cic">${IC('whisper')}</span><span class="t"><b>Private chats</b></span></button>` : '';
        const grNew = gm ? `<button type="button" class="shr shnew" data-a="grpNew" title="New group chat"><span class="cic">${IC('plus')}</span><span class="t"><b>New group chat</b></span></button>` : '';
        return S.map(s => (s[0] === 'notes' && gm ? `<div class="shg shnewg">${grNew}</div>` : '') + shelfSec(v, s, of(s[0]), s[0] === 'gm' ? dmNew : '')).join(''); })()}
      ${archShelf(v, chs.filter(c => N.chArchived(c)))}
    </div>
    ${ph ? `<button type="button" class="who" data-a="sheet" data-v="profile">${N.av(me,38)}<span><b>${esc(me.name)}</b><small>${gm?'Game master':'Player'}</small></span><span class="end">${IC('gear')}</span></button>` : mini ? '' : '<div class="shelfgrip" role="separator" aria-orientation="vertical" aria-label="Drag to resize the chat list" title="Drag to resize"></div>'}
  </aside>`;
}
/* Jake: archived group chats wait at the bottom of the list behind one button; open it to read one again */
function archShelf(v, list){
  if (!list.length) return '';
  const open = !!v.ui.shArch || list.includes(v.ui.ch);
  return `<div class="shg sharch" role="group" aria-label="Archived chats"><button type="button" class="shr sharch-b" data-a="shArch" aria-expanded="${open}"><span class="cic">${IC('archive')}</span><span class="t"><b>Archived chats</b><small>${list.length} ${list.length === 1 ? 'chat' : 'chats'}</small></span>${IC(open ? 'caret' : 'right')}</button>${open ? list.map(c => shelfRow(v, c)).join('') : ''}</div>`;
}
function shelfBtn(v){
  const other = N.channelsFor(v.role).some(c => c !== v.ui.ch && !N.chArchived(c) && N.unread(v.role, c));
  return `<button type="button" class="ibtn shelfb" data-a="shelf" aria-label="All chats">${IC('list')}${other?'<span class="dot"></span>':''}</button>`;
}
function meBtn(v){
  const me = N.personObj(v.role);
  return `<button type="button" class="me-btn" data-a="sheet" data-v="profile" aria-label="You and settings">${N.av(me,34)}</button>`;
}
function sideBtn(v, where){
  if (isGM(v)) return where === 'chat' ? meBtn(v) : '<span class="ibtn" style="visibility:hidden" aria-hidden="true"></span>';
  const c = N.charOf(v.role);
  return `<button type="button" class="me-btn" data-a="sheet" data-v="hero" aria-label="My character">${N.av({name:c.short, portrait:c.built?c.portrait:null, color:c.color},34)}</button>`;
}

/* ================= chat ================= */
/* the fight board only opens in the chat the fight lives in */
function fightAvail(v){
  const cb = G().combat;
  if (v.ui.ch !== N.fightCh()) return false;
  if (isGM(v)) return cb.state !== 'off';
  return cb.state === 'live' && (cb.joined.includes(v.role) || v.ui.watching || !!N.myTok(v));
}
function chatPage(v){
  const gm = isGM(v), fa = fightAvail(v);
  if (v.dev === 'phone') {
    const sl = v.ui.slide ? ` slide-${v.ui.slide}` : '';
    if (fa && v.ui.fightPane === 'fight') return `<main class="page${sl}">${N.f3x() && N.gfx().f3d ? N.f3xView(v) : N.fightView(v)}</main>`;
    if (sideOpen(v)) return N.nlOn(v) ? N.nl.sidePhone(v, sl) : sidePage(v, sl);
    return `<main class="page${sl}">${chatView(v)}${rollFx(v)}<button type="button" class="sidetab" data-a="sidePane" data-v="1" aria-label="Open the side panels" title="Side panels (or swipe in from the right edge)">${IC('left')}</button></main>`;
  }
  if (fa && v.ui.fightOpen && N.f3x() && N.gfx().f3d) return `<main class="page f3xpage">${N.f3xView(v)}</main>`;
  if (fa && v.ui.fightOpen && G().combat.state === 'live') return N.combatDesk(v);
  if (fa && v.ui.fightOpen) return `<main class="page fighting">${N.fightView(v)}${G().combat.state === 'setup' ? `<aside class="fight-chat setup-col scroll" data-sk="setup">${N.setupPanel(v)}</aside>` : `<div class="fight-chat">${chatView(v, true)}</div>`}</main>`;
  /* roleplay: the chat, the card (or GM screen) on the right, and the roleplay actions under it */
  v.ui.rpSeen = (G().msgs.findLast(m => m.ch === v.ui.ch) || {}).t || 0;
  if (N.nlOn(v)) return N.nl.desk(v, chatPair(v));
  return deskPage(v, chatPair(v), `<div class="rail-a scroll" data-sk="rail">${gm ? gmScreen(v) : heroQuick(v)}</div>`, 'rp');
}
/* desktop: the big panel (C) on the left, and on the right the top panel (A) over the actions (B).
   The line on the right side's left edge drags to share the width; roleplay and combat remember their own widths.
   Jack (2026-11-12): each of the two right-hand panels has a picker in its header, so anyone can swap in another page
   (map, wiki, news, inventory, ...). Picked per device (localStorage), roleplay and combat each remember their own. */
const PANE_KEYS = {rp:['paneA', 'paneB'], cb:['paneAc', 'paneBc']};
/* what a side panel can show here: [id, label, icon]. 'def' is the panel the screen came with on top, 'recent' the one under it */
function paneOpts(v, mode){
  const gm = isGM(v), rp = mode === 'rp';
  return [
    ['def', rp ? (gm ? 'GM screen' : 'Character card') : (gm ? 'Battlefield' : 'Character card'), rp ? (gm ? 'crown' : 'hero') : (gm ? 'swords' : 'hero')],
    ['recent', rp ? 'Recent actions' : N.cbKind() === 'fight' ? 'Fight results and chat' : 'Results and chat', rp ? 'dice' : 'swords'],
    ...(gm && !rp ? [['gms', 'GM screen', 'crown']] : []),
    ['map', 'Map', 'map'], ['world', 'World', 'world'], ['news', 'News', 'newsL'],
    ...(gm ? [['cast', 'Cast', 'cast']] : [['hero', 'Character sheet', 'scroll']]), ['inv', 'Inventory', 'bag'], ...(N.pn && N.pn.on(v) ? [['notes', 'My notes', 'notes']] : [])];
}
/* the two panels' picks for this screen, falling back to the panels it came with */
function panePicks(v, mode){
  const ids = paneOpts(v, mode).map(o => o[0]), [ka, kb] = PANE_KEYS[mode];
  let a = ids.includes(v.ui[ka]) ? v.ui[ka] : 'def', b = ids.includes(v.ui[kb]) ? v.ui[kb] : 'recent';
  if (a === b) b = a === 'recent' ? 'def' : 'recent';
  return [a, b];
}
N.paneOpts = paneOpts; N.panePicks = panePicks; N.PANE_KEYS = PANE_KEYS;
/* one page drawn into a side panel: pages read v._pane to lay themselves out narrow (one column, back buttons) */
function paneBody(v, id, slot, a, mode){
  if (id === 'def') return a;
  if (id === 'recent') return `<div class="rcnt rc-in">${N.recentHtml(v, mode)}${mode === 'cb' ? fightComposer(v) : ''}</div>`;
  if (id === 'gms') return `<div class="rail-a scroll" data-sk="rail-${slot}">${gmScreen(v)}</div>`;
  if (id === 'notes') return `<div class="pane-c pane-notes scroll" data-sk="pane-notes-${slot}">${N.pn.html(v, false, 'pnp' + slot)}</div>`;
  v._pane = id;
  try {
    const page = id === 'map' ? mapPage(v) : id === 'world' ? worldPage(v) : id === 'news' ? newsPage(v) : id === 'hero' ? heroPage(v) : id === 'cast' ? castPage(v) : id === 'inv' ? invPage(v) : '';
    return `<div class="pane-c pane-${id}">${page}</div>`;
  } finally { v._pane = null; }
}
function paneHead(v, slot, id, mode, fold){
  const o = paneOpts(v, mode).find(x => x[0] === id), off = v.ui.recentOff;
  return `<div class="pane-h"><button type="button" class="pane-pick" data-a="pop" data-v="pane${slot.toUpperCase()}" aria-haspopup="menu" title="Pick what this panel shows">${IC(o[2])}<b>${esc(o[1])}</b>${IC('caret')}</button>${fold ? `<button type="button" class="pane-fold" data-a="recentFold" aria-expanded="${!off}" aria-label="${off ? 'Open' : 'Fold'} this panel" title="${off ? 'Open' : 'Fold'} this panel">${IC('caret').replace('<svg', `<svg style="rotate:${off ? 0 : 180}deg"`)}</button>` : ''}</div>`;
}
/* phones (Jack, 2026-11-12): swipe in from the right edge of a chat for the same two panels the desktop has on its right
   (Panel A over Panel B, each with its picker); swipe back to the right, or use the arrow, to return to the chat */
const sideOpen = v => v.dev === 'phone' && v.ui.tab === 'chat' && !!v.ui.sidePane && !(fightAvail(v) && v.ui.fightPane === 'fight');
N.sideOpen = sideOpen;
function sidePage(v, sl){
  const gm = isGM(v), mode = 'rp', off = v.ui.recentOff, [pa, pb] = panePicks(v, mode);
  const a = `<div class="rail-a scroll" data-sk="rail">${gm ? gmScreen(v) : heroQuick(v)}</div>`;
  v._paneMode = mode; v._panes = off ? [pa] : [pa, pb];
  return `<main class="page sidepg${sl || ''}"><div class="sp-top"><button type="button" class="ibtn" data-a="sidePane" data-v="0" aria-label="Close the side panels and go back to the chat">${IC('left')}</button><span><b>${esc(N.chName(v.ui.ch, v.role))}</b><small>Side panels</small></span></div>
    <div class="rail sp${off ? ' rc-off' : ''}">
    <section class="pane pa pane-is-${pa}">${paneHead(v, 'a', pa, mode)}${paneBody(v, pa, 'a', a, mode)}</section>
    <section class="pane pb rcnt pane-is-${pb}">${paneHead(v, 'b', pb, mode, true)}${off ? '' : paneBody(v, pb, 'b', a, mode)}</section></div></main>`;
}
function deskPage(v, c, a, mode, cls){
  /* every line between panels drags and every panel beside the main one folds; roleplay and combat remember their own sizes */
  const rp = mode === 'rp', off = v.ui.recentOff, wk = rp ? 'railW' : 'railWc', hk = rp ? 'rcH' : 'rcHc', ok = rp ? 'railOff' : 'railOffc';
  const w = v.ui[wk] || (!rp && isGM(v) ? 560 : 0), h = v.ui[hk];
  const [pa, pb] = panePicks(v, mode), plain = pa === 'def' && pb === 'recent';
  v._paneMode = mode; v._dtRail = v.ui[ok] ? 0 : (w || 330); v._dtFold = ok;
  if (v.ui[ok]) return `<main class="page with-rail rail-off${cls ? ' ' + cls : ''}">${c}<aside class="rail"><button type="button" class="railopen" data-a="railFold" data-v="${ok}" aria-label="Show the side panel" title="Show the side panel">${IC('left')}<span>${!plain ? 'Side panels' : rp ? 'Card and actions' : N.cbKind() === 'fight' ? 'Fight panel' : 'Side panel'}</span></button></aside></main>`;
  v._panes = off ? [pa] : [pa, pb];
  return `<main class="page with-rail${cls ? ' ' + cls : ''}" data-wk="${wk}" data-hk="${hk}"${w ? ` style="--railw:${w}px"` : ''}>${c}<aside class="rail${off ? ' rc-off' : ''}"${h && !off ? ` style="--rch:${h}px"` : ''}>
    <div class="railgrip" role="separator" aria-orientation="vertical" aria-label="Drag to resize the side panel" title="Drag to resize"></div>
    <button type="button" class="railx" data-a="railFold" data-v="${ok}" aria-label="Hide the side panel" title="Hide the side panel">${IC('reply')}</button>
    <section class="pane pa pane-is-${pa}">${paneHead(v, 'a', pa, mode)}${paneBody(v, pa, 'a', a, mode)}</section>
    <section class="pane pb rcnt pane-is-${pb}">${off ? '' : '<div class="rowgrip" role="separator" aria-orientation="horizontal" aria-label="Drag to resize" title="Drag to resize"></div>'}${paneHead(v, 'b', pb, mode, true)}
      ${off ? '' : paneBody(v, pb, 'b', a, mode)}</section>
  </aside></main>`;
}
/* desktop, when this chat has a fight: one switch between the roleplay screen and the combat screen.
   In combat a count shows talk that came in since the roleplay screen was last open. */
function modeSeg(v){
  const cb = v.ui.fightOpen, g = G();
  const n = cb ? g.msgs.filter(m => m.ch === v.ui.ch && m.by !== v.role && m.t > (v.ui.rpSeen || 0) && !isAction(m) && m.kind !== 'scene').length : 0;
  return `<div class="seg modeseg" role="group" aria-label="Screen"><button type="button" data-a="mode" data-v="rp" aria-pressed="${!cb}">${IC('chatL')}Roleplay${n ? `<i class="nb">${n}</i>` : ''}</button><button type="button" data-a="mode" data-v="cb" aria-pressed="${!!cb}">${IC(N.kw().ic)}${N.cbKind() === 'fight' ? 'Combat' : N.kw().W}</button></div>`;
}
/* the chat that belongs to one fight: questions, what you'd like to do next. It stays with the fight, never in the roleplay chat */
function fightComposer(v){
  const ch = v.ui.ch, cb = N.fightIn(ch); if (!cb?.id || cb.state !== 'live') return '';
  const draft = v.ui.fcDrafts.get(ch), text = draft?.fight === cb.id ? draft.text : '';
  const context = `data-channel="${esc(ch)}" data-fight="${esc(cb.id)}"`;
  return `<form class="fc-comp" onsubmit="return false"><input class="inp" id="fc-${v.id}" data-i="fcDraft" ${context} value="${esc(text)}" placeholder="Talk about the fight…" autocomplete="off" enterkeyhint="send"><button type="button" class="ibtn" data-a="fcSend" ${context} aria-label="Send to the fight chat">${IC('send')}</button></form>`;
}
N.deskPage = deskPage; N.modeSeg = modeSeg; N.fightComposer = fightComposer; N.rMsg = rMsg;
/* the GM screen / character panel beside the chat: on by default when there is room, the viewer can flip it */
function railShown(v){
  return v.dev === 'desktop';
}
/* desktop: two chats side by side (Jake). The active chat is drawn as usual; the other one is drawn as if it were active
   (N.splitOther) with its own scroll keys. Its column is dimmed a little until pressed */
function chatPair(v){
  if (!N.splitOn(v)) return chatView(v);
  const a = chatView(v), tools = v._dtTools, b = N.splitOther(v, () => chatView(v)).replace(/data-sk="([^"]+)"/g, 'data-sk="$1-2"').replace(/ data-bottom="1"/, ' data-bottom="1" data-other="1"');
  v._dtTools = tools;
  const L = v.ui.side === 'R' ? b : a, R = v.ui.side === 'R' ? a : b;
  return `<div class="chatpair"><div class="pcol${v.ui.side === 'R' ? '' : ' on'}" data-col="L">${L}</div><div class="pcol${v.ui.side === 'R' ? ' on' : ''}" data-col="R">${R}</div></div>`;
}
function chatView(v, side){
  const g = G(), gm = isGM(v), ch = v.ui.ch, sc = g.scenes[ch], cb = g.combat;
  const fa = fightAvail(v), grpBtn = gm && !!N.grpOf(ch);
  /* Jake: the GM ends the day in a party or group chat where people roleplay (not a Meta-only one) */
  const dayBtn = grpBtn && !N.metaOnly(ch);
  const topPh = `<div class="top ph${dayBtn && !fa ? ' busy' : ''}">${shelfBtn(v)}${fa ? `<div style="flex:1;display:flex;justify-content:center">${fightSeg(v)}</div>` : `<button type="button" class="chname" data-a="shelf">${chanIcon(v,ch)}<span><b>${esc(N.chName(ch, v.role))}</b>${N.chHint(ch, v.role) ? `<small>${esc(N.chHint(ch, v.role))}</small>` : ''}</span></button>`}${dayBtn && !fa ? `<button type="button" class="ibtn" data-a="sheet" data-v="nextDay" aria-label="Next day" title="Next day">${IC('sun')}</button>` : ''}${grpBtn && !fa ? `<button type="button" class="ibtn${N.chPaused(ch) ? ' on' : ''}" data-a="grpPause" data-v="${ch.slice(4)}" aria-label="${N.chPaused(ch) ? 'Resume the chat' : 'Pause the chat'}" title="${N.chPaused(ch) ? 'Resume the chat' : 'Pause the chat'}">${IC(N.chPaused(ch) ? 'play' : 'lock')}</button>` : ''}${grpBtn && !fa ? `<button type="button" class="ibtn" data-a="grpEdit" data-v="${ch.slice(4)}" aria-label="Edit this group chat" title="Edit this group chat">${IC('gear')}</button>` : ''}${N.oh && !fa ? N.oh.topBtn(v) : ''}${N.mu ? N.mu.topBtn(v) : ''}${N.pn ? N.pn.topBtn(v) : ''}<button type="button" class="ibtn" data-a="sheet" data-v="search" aria-label="Search the chats" title="Search the chats">${IC('search')}</button>${N.nlOn(v) ? (fa && v.ui.fightPane === 'fight' ? '' : `<button type="button" class="ibtn nlside" data-a="sidePane" data-v="1" aria-label="Side panel" title="Side panel">${N.nl.PANEL}</button>`) : sideBtn(v, 'chat')}</div>`;
  /* desktop top bar (N.dtopOn): the chat's buttons move up into the top bar, over the side panels (Jack, 2026-12-14).
     The header keeps the chat's name and the Roleplay | Combat switch */
  if (!side && N.dtopOn(v)) {
    const ib = (a, val, ic, label, on, extra) => `<button type="button" class="ibtn${on ? ' on' : ''}" data-a="${a}"${val ? ` data-v="${val}"` : ''}${extra || ''} aria-label="${label}" title="${label}">${IC(ic)}</button>`;
    v._dtTools = (dayBtn && !fa ? ib('sheet', 'nextDay', 'sun', 'Next day') : '')
      + (grpBtn ? ib('grpPause', ch.slice(4), N.chPaused(ch) ? 'play' : 'lock', N.chPaused(ch) ? 'Resume the chat' : 'Pause the chat', N.chPaused(ch)) : '')
      + (grpBtn ? ib('grpEdit', ch.slice(4), 'gear', 'Edit this group chat') : '')
      + (N.oh ? N.oh.topBtn(v) : '')
      + (N.mu ? N.mu.topBtn(v) : '') + (N.pn ? N.pn.topBtn(v) : '')
      + ib('sheet', 'search', 'search', 'Search the chats')
      + (N.splitOn(v) ? '' : ib('split2', '', 'split', 'Open another chat beside this one'))
      + (gm ? ib('sheet', 'export', 'export', 'Export the log') : '');
  }
  /* desktop top bar: the chat's name sits in the bar too (Jack, 2026-12-14). Two chats side by side keep a name over each column */
  const dtSplit = !side && N.dtopOn(v) && N.splitOn(v);
  const dtFight = fa ? (cb.state === 'setup' ? `<button type="button" class="btn sm" data-a="openFight" style="--h:36px">${IC(N.kw().ic)}Back to ${N.kw().w} setup</button>` : modeSeg(v)) : '';
  const topDt = side ? '' : N.dtopOn(v) ? (dtSplit ? `<header class="top dt"><div style="flex:1;min-width:0"><h1>${esc(N.chName(ch, v.role))}</h1>${N.chHint(ch, v.role) ? `<span class="sub">${esc(N.chHint(ch, v.role))}</span>` : ''}</div>
    <button type="button" class="ibtn" data-a="split2Off" aria-label="Close this chat" title="Close this chat (keep the other one)">${IC('x')}</button>${dtFight}</header>` : dtFight ? `<header class="top dt dtf"><div style="flex:1"></div>${dtFight}</header>` : '') : `<header class="top dt"><div style="flex:1;min-width:0"><h1>${esc(N.chName(ch, v.role))}</h1>${N.chHint(ch, v.role) ? `<span class="sub">${esc(N.chHint(ch, v.role))}</span>` : ''}</div>
    ${dayBtn && !fa ? `<button type="button" class="btn sm" data-a="sheet" data-v="nextDay" style="--h:36px" aria-label="Next day" title="End the day and start the next one">${IC('sun')}Next day</button>` : ''}
    ${grpBtn ? `<button type="button" class="btn sm${N.chPaused(ch) ? ' gold' : ''}" data-a="grpPause" data-v="${ch.slice(4)}" style="--h:36px" aria-label="${N.chPaused(ch) ? 'Resume chat' : 'Pause chat'}" title="${N.chPaused(ch) ? 'Let the players talk again' : 'Stop the players from sending messages'}">${IC(N.chPaused(ch) ? 'play' : 'lock')}${N.chPaused(ch) ? 'Resume chat' : 'Pause chat'}</button>` : ''}
    ${grpBtn ? `<button type="button" class="btn sm" data-a="grpEdit" data-v="${ch.slice(4)}" style="--h:36px" title="Edit group" aria-label="Edit group">${IC('gear')}Edit group</button>` : ''}
    ${N.oh ? N.oh.topBtn(v, true) : ''}${N.mu ? N.mu.topBtn(v) : ''}${N.pn ? N.pn.topBtn(v) : ''}
    <button type="button" class="ibtn" data-a="sheet" data-v="search" aria-label="Search the chats" title="Search the chats">${IC('search')}</button>
    ${N.splitOn(v) ? `<button type="button" class="ibtn" data-a="split2Off" aria-label="Close this chat" title="Close this chat (keep the other one)">${IC('x')}</button>` : `<button type="button" class="ibtn" data-a="split2" aria-label="Open another chat beside this one" title="Open another chat beside this one">${IC('split')}</button>`}
    ${gm ? `<button type="button" class="ibtn" data-a="sheet" data-v="export" aria-label="Export the log" title="Export the log">${IC('export')}</button>` : ''}
    ${N.nlOn(v) && !(fa && v.ui.fightOpen) ? `<button type="button" class="ibtn nlside" data-a="nlSideOff" aria-pressed="${!v.ui.nlSideOff}" aria-label="${v.ui.nlSideOff ? 'Show' : 'Hide'} the side panel" title="${v.ui.nlSideOff ? 'Show' : 'Hide'} the side panel">${N.nl.PANEL}</button>` : ''}
    ${fa ? (cb.state === 'setup' ? `<button type="button" class="btn sm" data-a="openFight" style="--h:36px">${IC(N.kw().ic)}Back to ${N.kw().w} setup</button>` : modeSeg(v)) : ''}</header>`;
  const fightbar = (cb.state === 'live' && ch === N.fightCh() && !N.owedTok(v) && !fa) ? (() => {
    const cur = N.curTok(), k = N.cbKind(), K = N.kw();
    const sub = k === 'challenge' ? (c => `${c.done} of ${c.all} rolled · ${c.ok} succeeded`)(N.chalCount()) : k === 'contest' ? N.ctKeys().map(x => `${esc(N.ctName(x, v))} ${cb.score?.[x] || 0}`).join(' · ') + (cur ? ` · ${esc(N.tokName(cur))}’s turn` : '') : cur ? `${esc(N.tokName(cur))}’s turn · exchange ${cb.exchange}` : '';
    return `<div class="fightbar">${IC(K.ic,'sw')}<div class="t">${k === 'fight' ? 'Fight on' : K.W + ':'} ${esc(cb.title)}${N.testTag(cb)}<span>${sub}</span></div>${fa ? `<button type="button" class="btn sm gold" data-a="openFight">Back to the fight</button>` : `<button type="button" class="btn sm" data-a="watch">Watch</button>`}</div>`;
  })() : '';
  /* an attack waiting on this screen's defense shows above the chat too, so it isn't missed with the board closed */
  const owed = N.owedTok(v), pend = cb.pending;
  const owedBar = owed ? (pend.stage === 'defend'
    ? `<div class="fightbar owed">${IC('attack','sw')}<div class="t">${esc(N.tokName(N.tokById(pend.att)))} attacks ${gm ? esc(N.tokName(owed)) : 'you'}!<span>${esc(pend.skill)} for ${sgn(pend.total)} ${ladderWord(pend.total)}. Roll the defense.</span></div>${N.defBtn(owed, v)}</div>`
    : pend.stage === 'style'
    ? `<div class="fightbar owed">${IC('attack','sw')}<div class="t">${esc(N.tokName(N.tokById(pend.att)))} hit ${esc(N.tokName(owed))} with style<span>Pick the full ${pend.dmg} shift${pend.dmg>1?'s':''}, or ${Math.max(0, pend.dmg - 2)} and a boost.</span></div><button type="button" class="btn sm gold" data-a="openFight">Pick on the board</button></div>`
    : `<div class="fightbar owed">${IC('warn','sw')}<div class="t">${gm ? esc(N.tokName(owed)) + ' takes' : 'You take'} ${pend.shifts} shift${pend.shifts>1?'s':''}<span>Pick a stress box or a consequence on the board.</span></div><button type="button" class="btn sm gold" data-a="openFight">Soak the hit</button></div>`) : '';
  /* an open store in this chat: players browse it; the GM also sees one being set up */
  const craft = !side && gm && N.craftOf(ch), craftIt = craft && N.itemById(craft.make);
  const craftBar = craft ? `<div class="fightbar shopbar craftbar">${IC('gear','sw')}<div class="t">Crafting setup${craftIt ? ': ' + esc(craftIt.name) : ''}<span>Only you see it until you roll.</span></div><button type="button" class="btn sm gold" data-a="sheet" data-v="craft" data-c="${esc(ch)}">Continue</button></div>` : '';
  const shop = N.shopOf(ch), shopOn = shop && shop.state === 'open';
  const shopBar = !side && shop && (gm || shopOn) ? (() => {
    const keep = (shop.npcs || []).map(n => n.name), n = (shop.items || []).length;
    return `<div class="fightbar shopbar">${IC('coins','sw')}<div class="t">${shopOn ? `Shopping at ${esc(shop.name || 'the store')}` : `Store setup${shop.name ? ': ' + esc(shop.name) : ''}`}<span>${shopOn ? `${n} item${n === 1 ? '' : 's'} for sale${keep.length ? ' · ' + esc(keep.join(', ')) : ''}` : 'Only you see it until you open the store.'}</span></div>${gm ? `<button type="button" class="btn sm${shopOn ? '' : ' gold'}" data-a="sheet" data-v="shop" data-c="${esc(ch)}">${shopOn ? 'Manage' : 'Continue setup'}</button>` : ''}${shopOn ? `<button type="button" class="btn sm gold" data-a="sheet" data-v="store" data-c="${esc(ch)}">Browse</button>` : ''}</div>`;
  })() : '';
  const chipRow = (!side && fa) ? `<div class="chname-row only-ph"><button type="button" class="chname" data-a="shelf">${chanIcon(v,ch)}<span><b>${esc(N.chName(ch, v.role))}</b></span>${IC('caret')}</button></div>` : '';
  return `<section class="chat" aria-label="${esc(N.chName(ch, v.role))}">
    ${side ? '' : topPh}${chipRow}${topDt}
    ${side ? '' : N.sceneNow(v)}
    <div class="msgs scroll" id="msgs-${v.id}" data-sk="msgs" data-bottom="1">${fightbar && side ? '' : ''}${renderMsgs(v, side)}</div>
    ${fightbar && !side ? '' : ''}
    ${composer(v)}
  </section>`.replace('<div class="msgs', (!side ? (owedBar || fightbar) + (N.mu ? N.mu.bar(v) : '') + shopBar + craftBar : '') + '<div class="msgs');
}
function fightSeg(v){
  const n = N.unread(v.role, N.fightCh());
  /* the same Roleplay | Combat switch as on a computer */
  return `<div class="seg modeseg" role="group" aria-label="Screen"><button type="button" data-a="pane" data-v="chat" aria-pressed="${v.ui.fightPane==='chat'}">${IC('chatL')}Roleplay${n&&v.ui.fightPane!=='chat'?'<span class="dot"></span>':''}</button><button type="button" data-a="pane" data-v="fight" aria-pressed="${v.ui.fightPane==='fight'}">${IC(N.kw().ic)}${N.cbKind() === 'fight' ? 'Combat' : N.kw().W}</button></div>`;
}
N.sceneArt = (sc) => {
  if (!sc) return '';
  if (sc.place) { const mp = G().maps.find(m => m.id === sc.place.map), u = mp ? N.mapMid(mp.src) : ''; return `background-image:${u ? `url(${u})` : 'none'};background-size:420% auto;background-position:${(sc.place.rx*100).toFixed(1)}% ${(sc.place.ry*100).toFixed(1)}%`; }
  return '';
};
/* a scene's own picture (not a map place) sits inside its box as a framed layer */
N.scenePic = sc => sc && !sc.place ? N.bgPic(sc.art) : '';
/* the scene that was up when a message was said: the newest scene line at or before it in its chat.
   Before the chat's first scene, or after one ended, there was none (null). Scenes have always been chat lines, so old chats work too */
N.sceneAt = (ch, id) => {
  const ms = G().msgs, i = ms.findIndex(m => m.id === id); if (i < 0) return undefined;
  for (let j = i; j >= 0; j--) { const m = ms[j]; if (m.ch === ch && m.kind === 'scene') return m.scene ? Object.assign({msg:m.id}, m.scene) : null; }
  return null;
};
/* the banner over the chat: the live scene, or while scrolled back through older messages the scene they were said in */
N.sceneNow = v => {
  const ch = v.ui.ch, p = v.ui.past && v.ui.past.ch === ch ? v.ui.past : null;
  if (p) { const sc = N.sceneAt(ch, p.ref); if (sc !== undefined) return sceneBanner(v, sc, ch, true); }
  return sceneBanner(v, G().scenes[ch], ch);
};
function sceneBanner(v, sc, ch, past){
  const gm = isGM(v), priv = ch.startsWith('dm-') || ch.startsWith('grp-');
  if (!sc && past) return '';
  if (!sc) {
    if (!gm || ch === 'gm') return '';
    return `<section class="scene empty"><div class="in" style="grid-template-columns:auto 1fr auto;display:grid;align-items:center;gap:12px"><span class="cic" style="width:34px;height:34px;border-radius:50%;display:grid;place-items:center;background:var(--sunk);color:var(--gold-tx)">${IC('image')}</span><h2>No scene in this chat yet</h2><button type="button" class="btn sm primary" data-a="sheet" data-v="scene">Set the scene</button></div></section>`;
  }
  const nl = N.nlOn(v), min = nl ? !v.ui.sceneBig : v.ui.sceneMin;
  if (nl && min) return N.nl.sceneLine(v, sc, ch, past);
  const onlyWho = !priv ? '' : ch.startsWith('grp-') ? `${esc(N.chName(ch, v.role))} scene` : gm ? `Only ${esc(G().P[ch.slice(3)]?.name || 'them')} sees this scene` : 'Your private scene';
  /* Jack (2026-11-28): on a computer the banner is as tall as the screen allows (see app.css), and its bottom edge drags to
     make it taller or shorter; the height is kept on this device (v.ui.sceneH, saved as norne-sceneh), double-click resets */
  const sh = !min && v.ui.sceneH ? ` style="--sceneh:${v.ui.sceneH}px"` : '';
  return `<section class="scene${min?' min':''}${past?' past':''}" aria-label="${past ? 'Scene at the time' : 'Scene'}" data-scn="${sc.msg || ''}"${sh}>
    <div class="art${sc.place?' map':''}" style="${N.sceneArt(sc)}">${N.scenePic(sc)}</div>
    <div class="in">
      ${min ? `<span class="star4"></span>` : !priv && !past && !sc.date ? '' : `<span class="eyebrow">${STAR.replace('<svg','<svg style="width:11px;height:11px"')}<span>${priv ? onlyWho : 'Scene'}</span>${past ? `<span class="then">· Earlier</span>` : ''}${sc.date?`<span style="color:var(--ink-3);letter-spacing:.1em">· ${esc(sc.date)}</span>`:''}</span>`}
      <h2>${esc(sc.title)}</h2>
      ${N.todLine(sc)}
      <span class="where">${esc(sc.where||'')}</span>
      ${sc.aspects?.length ? `<div class="icards">${sc.aspects.map((a,i)=>{ const f = N.sceneFreeLeft(sc, i); return `<span class="icard" style="--rot:${i%2?.8:-.9}deg">${a.on?`<span class="k">On ${esc(a.on)}</span>`:''}<span>${N.emoText(N.marks(esc(a.t)))}</span>${f?`<span class="fi">${'<i></i>'.repeat(f)}</span>`:''}</span>`; }).join('')}</div>` : ''}
    </div>
    <div class="ctl">${past ? `<button type="button" class="btn sm" data-a="sceneLive" aria-label="Back to the newest messages and the scene now">${IC('caret')}<span>Now</span></button>` : gm ? `<button type="button" class="btn sm" data-a="sheet" data-v="tod" aria-label="Time of day" title="Time of day">${IC('clock')}<span class="only-dt">Time</span></button><button type="button" class="btn sm" data-a="sheet" data-v="scene">${IC('image')}<span class="only-dt">Edit scene</span><span class="only-ph">Scene</span></button>` : ''}<button type="button" class="btn sm" data-a="sceneMin" aria-label="${min?'Show the scene':'Shrink the scene'}" style="padding:0 9px">${IC(min?'caret':'caret').replace('<svg', `<svg style="rotate:${min?0:180}deg"`)}</button></div>
    ${min ? '' : `<div class="scenegrip" role="separator" aria-orientation="horizontal" aria-label="Drag to make the scene picture taller or shorter" title="Drag to resize · double-click to reset"></div>`}
  </section>`;
}
/* fight rolls, fight results and table notices; on a computer they live in the side panel's Recent actions instead of the chat */
function isAction(m){
  return m.kind === 'sys' && !m.sceneEnd && !m.shop && !m.buy && !m.haggle && !m.sell && !m.purse && !m.craft && !m.wheel && !m.dpay || m.kind === 'fight' || m.kind === 'combat' || m.kind === 'roll';
}
/* the part of the actions that belongs to a fight: fight rolls, results, and the fight's own notices */
function isFightAct(m){
  return !!m.fc || (m.kind === 'roll' && !!(m.roll.fight || m.roll.target || m.roll.action === 'Attack' || m.roll.action === 'Defend')) || (m.kind === 'sys' && !!(m.res || m.fight))
    || (m.t < FLAGS_T && (m.kind === 'roll' || (m.kind === 'sys' && !m.fightEnd && !m.act && !TABLE_NOTE.test(m.text || ''))) && inOldFight(m));
}
/* rolls and notices saved before fights marked their own messages (31 Oct 2026) carry no mark: one that falls between a fight's
   start card and its end note belongs to that fight, except the table notes the GM makes anyway (stress, fate points, inventory).
   FLAGS_T is when that marking went live (PR #37 merged 01:27 UTC); anything newer is judged by its own marks only */
const FLAGS_T = Date.UTC(2026, 9, 31, 1, 28), TABLE_NOTE = /stress box\.$|fate point|inventory|The party heads|character card/;
let OLDW = {key:'', w:{}};
function inOldFight(m){
  const ms = G().msgs, key = ms.length + ':' + (ms[ms.length - 1] || {}).id;
  if (OLDW.key !== key) {
    const w = {}, open = {};
    for (const x of ms) {
      if (x.t >= FLAGS_T) break;
      if (x.kind === 'combat' || x.kind === 'fight') { if (open[x.ch]) open[x.ch][1] = x.t; open[x.ch] = [x.t, Infinity]; (w[x.ch] = w[x.ch] || []).push(open[x.ch]); }
      else if (open[x.ch] && x.kind === 'sys' && (x.fightEnd || /^The fight on .* is over/.test(x.text || ''))) { open[x.ch][1] = x.t; open[x.ch] = null; }
    }
    OLDW = {key, w};
  }
  return (OLDW.w[m.ch] || []).some(([a, b]) => m.t > a && m.t < b);
}
/* on desktop the actions always live in Recent actions, folded or not; they never spill into the chat */
const actionsOut = (v, side) => !side && v.dev === 'desktop' && v.ui.tab === 'chat' && railShown(v);
N.isAction = isAction; N.isFightAct = isFightAct; N.hhmm = hhmm; N.timeTag = timeTag; N.dayName = dayName;
/* Bound the message DOM on every page. An ID anchors a page even as new lines arrive. */
N.MSGWIN = 150;
function renderMsgs(v, side){
  const g = G(), out1 = actionsOut(v, side), page = v.ui.historyAt?.ch === v.ui.ch && v.ui.historyAt;
  const ms = g.msgs.filter(m => m.ch === v.ui.ch && !(m.kind === 'scene' && (m.quiet || !m.scene)) && !(m.kind === 'ask' && (!m.roll || m.roll.done)) && !m.fc
    && ((page?.center && page.id === m.id) || (!(out1 && isAction(m)) && !(v.dev === 'phone' && isFightAct(m)))));
  if (!ms.length) return `<div class="quiet"><div class="art"></div><p>${v.ui.ch.startsWith('dm-') ? 'Nothing here yet. Anything said here stays between you two.' : v.ui.ch.startsWith('grp-') ? 'Nothing here yet. Only the people in this group see what’s said here.' : 'Nothing here yet.'}</p></div>`;
  let out = '', prev = null, firstNarr = true;
  /* only the newest roll in a chat starts open; a roll someone opened or closed by hand stays that way */
  v._lastRoll = (ms.findLast(m => m.kind === 'roll') || {}).id;
  const seen = (g.seen[v.role] || {})[v.ui.ch] || 0; let divDone = false;
  const size = N.MSGWIN, last = Math.max(0, ms.length - size), step = size - 20;
  const at = page ? ms.findIndex(m => m.id === page.id) : -1;
  const cut = at < 0 ? last : Math.min(last, Math.max(0, at - (page.center ? Math.floor(size / 2) : 0)));
  const end = Math.min(ms.length, cut + size);
  if (page) page.latest = end === ms.length;
  if (cut) out += `<button type="button" class="more-msgs" data-a="moreMsgs" data-v="${esc(ms[Math.max(0, cut - step)].id)}">Show earlier messages <small>(${cut})</small></button>`;
  for (let i = 0; i < end; i++) {
    const m = ms[i];
    if (i < cut) { if (m.kind === 'rp' && m.by === 'gm' && m.as === 'Narrator' && !m.day) firstNarr = false; if (m.kind === 'scene') firstNarr = true; prev = m; continue; }
    /* a new real-world day (and the first message drawn) gets a date line, and starts a fresh speaker group */
    const newDay = m.t && (i === cut || !prev || !prev.t || dayKey(prev.t) !== dayKey(m.t));
    if (newDay) out += `<div class="day-div date-div" role="separator"><span title="${esc(fullDate(m.t))}">${esc(dayName(m.t))}</span></div>`;
    if (!divDone && m.by !== v.role && m.t > seen && seen > 0 && v.ui.showNew) { out += `<div class="day-div" style="color:var(--ember)">New</div>`; divDone = true; }
    const h = rMsg(v, m, m.re || newDay ? null : prev, firstNarr);
    out += h ? msgWrap(v, m, h) : h;
    if (m.kind === 'rp' && m.by === 'gm' && m.as === 'Narrator' && !m.day) firstNarr = false;
    if (m.kind === 'scene') firstNarr = true;
    prev = m;
  }
  if (end < ms.length) {
    out += `<button type="button" class="more-msgs" data-a="newerMsgs" data-v="${cut + step >= last ? '' : esc(ms[cut + step].id)}">Show newer messages <small>(${ms.length - end})</small></button>`;
    out += '<button type="button" class="more-msgs" data-a="latestMsgs">Back to latest</button>';
  }
  return out;
}
/* Everyone can react to a message or reply to it: long-press on a phone, the buttons beside it on a computer.
   The GM can also edit or delete any message from the same menu; a player can edit and delete their own. */
function msgWrap(v, m, h){
  const social = N.msgSocial(m), gm = isGM(v);
  if (!social && !gm) return h;
  const narr = m.kind === 'rp' && !!N.speakerObj(m).narr, mine = isMe(v, m) && !narr;
  const tools = `<span class="mtools">${social ? `<button type="button" data-a="msgMenu" data-v="${m.id}" data-emo="1" aria-label="React" title="React">${IC('smile')}</button><button type="button" data-a="reply" data-v="${m.id}" aria-label="Reply" title="Reply">${IC('reply')}</button>` : ''}${gm || N.canEdit(v, m) || N.canDel(v, m) ? `<button type="button" class="mdots" data-a="msgMenu" data-v="${m.id}" aria-label="${gm ? 'Edit or delete this message' : N.canEdit(v, m) && N.canDel(v, m) ? 'Edit or delete your message' : N.canDel(v, m) ? 'Delete your message' : 'Edit this message'}" title="More">${IC('dots')}</button>` : ''}</span>`;
  /* the hover buttons sit beside the message itself where there is one, otherwise at the row's corner */
  const rx = social ? rxPill(v, m) : '', ins = (s, at, x) => s.slice(0, at) + x + s.slice(at);
  let inner;
  const at = h.indexOf('<div class="body">');
  if (at >= 0) inner = ins(h, at + 18, tools + rx);
  /* narrator text: the buttons follow the "Narrator" line, so they sit by the words, not at the column's far edge */
  else if (h.startsWith('<div class="narr')) { const w = h.indexOf('</div>', h.indexOf('<div class="who">')); inner = ins(ins(h, h.indexOf('>') + 1, rx), w + rx.length, tools); }
  /* a result card: the buttons sit just outside its right edge */
  else if (h.startsWith('<div class="resm')) inner = ins(h, h.indexOf('>') + 1, tools + rx);
  else inner = `<div class="mwb">${h}${tools}${rx}</div>`;
  return `<div class="mw${mine ? ' mine' : ''}${narr ? ' nw' : ''}${rx ? ' hasrx' : ''}${v.ui.pop?.mid === m.id || v.ui.reply === m.id ? ' on' : ''}" data-mid="${m.id}">${m.re ? replyQuote(v, m.re) : ''}${inner}</div>`;
}
/* the line above a reply that shows what it answers; tapping it jumps to that message */
function replyQuote(v, id){
  const o = G().msgs.find(x => x.id === id);
  if (!o) return `<div class="rq gone">${IC('reply')}<span>The message this answers was deleted</span></div>`;
  return `<button type="button" class="rq" data-a="jumpMsg" data-v="${o.id}">${IC('reply')}<b style="--who:${N.msgColor(o)}">${esc(N.msgWho(o))}</b><span>${N.emoText(esc(N.plainText(N.msgSnip(o))))}</span></button>`;
}
/* reactions: a little bubble on the message's inner bottom corner (the most used emoji and a count).
   Tapping it opens the message menu, where your own reactions are lit and can be taken back.
   It pops in only when the reactions changed, not on every redraw. */
function rxPill(v, m){
  const by = {}, order = [];
  for (const [who, list] of Object.entries(m.rx || {})) for (const e of list || []) { if (!by[e]) { by[e] = []; order.push(e); } by[e].push(who); }
  order.sort((a, b) => by[b].length - by[a].length);
  const sig = order.map(e => e + by[e].length).join(','), seen = v._rxSig || (v._rxSig = new Map()), fresh = seen.has(m.id) && seen.get(m.id) !== sig;
  seen.set(m.id, sig);
  if (!order.length) return '';
  const n = order.reduce((s, e) => s + by[e].length, 0), me = order.some(e => by[e].includes(v.role));
  const who = order.map(e => `${e} ${by[e].map(x => N.metaOnly(m.ch) ? N.metaName(x) : N.personObj(x).name).join(', ')}`).join(' · ');
  return `<button type="button" class="rxp${me ? ' me' : ''}${fresh ? ' rxnew' : ''}" data-a="msgMenu" data-v="${m.id}" title="${esc(who)}" aria-label="Reactions: ${esc(who)}">${order.slice(0, 3).map(e => `<span>${N.emj(e)}</span>`).join('')}${n > 1 ? `<b>${n}</b>` : ''}</button>`;
}
function rMsg(v, m, prev, firstNarr){
  const g = G(), mine = isMe(v, m), time = timeTag(m.t), txt = N.emoText(fmt(m.text)) + (m.ed ? ' <span class="ed">edited</span>' : '');
  if (m.kind === 'dev') return `<div class="dev-note"><div class="dev-note-label">Dev Note ${time}</div><div class="dev-note-body">${txt}</div></div>`;
  /* a store opening or closing is a line in the chat like a scene, with Browse while that store is still open */
  if (m.kind === 'sys' && m.shop) { const live = N.shopOpen(m.ch), on = m.shop === 'open' && live && live.id === m.shopId;
    return `<div class="scenem shopm${m.shop === 'end' ? ' end' : ''}"><span class="th">${IC('coins')}</span><span><span>${m.shop === 'open' ? 'Store open' : 'Shopping over'}</span><b>${esc(m.shopName || 'The store')}</b></span>${on ? `<button type="button" class="btn sm gold" data-a="sheet" data-v="store" data-c="${esc(m.ch)}">Browse</button>` : ''}</div>`; }
  /* a store request (Jake): Purchase waits for the GM's Confirm, Bargain asks the GM for a roll */
  if (m.kind === 'sys' && (m.buy || m.haggle)) { const b = m.buy || m.haggle, gm = isGM(v), ask = b.st === 'ask', buy = !!m.buy;
    const lab = buy ? {ask:'Purchase · waiting for the GM', ok:'Bought', no:'Purchase turned down'}[b.st] : {ask:'Bargain', roll:'Bargain', done:'Bargain'}[b.st];
    const btns = !gm ? '' : buy ? (ask ? `<span class="askb"><button type="button" class="btn sm gold" data-a="buyOk" data-v="${m.id}">${IC('check')}Confirm</button><button type="button" class="btn sm" data-a="buyNo" data-v="${m.id}">Decline</button></span>` : '')
      : b.st !== 'done' ? `<span class="askb"><button type="button" class="btn sm gold" data-a="haggleRoll" data-v="${m.id}">${IC('dice')}Roll</button>${N.shopOpen(m.ch) ? `<button type="button" class="btn sm" data-a="sheet" data-v="shop" data-c="${esc(m.ch)}">${IC('coins')}Prices</button>` : ''}<button type="button" class="btn sm ghost" data-a="buyNo" data-v="${m.id}">Done</button></span>` : '';
    return `<div class="scenem shopm askm ${buy ? 'buy' : 'haggle'} st-${esc(b.st)}"><span class="th">${IC(buy ? (b.st === 'ok' ? 'check' : b.st === 'no' ? 'x' : 'coins') : 'hand')}</span><span class="tx"><span>${lab}</span><b>${esc(b.who)} · ${N.emoText(N.marks(esc(b.name)))}</b><small>${buy && b.st === 'ok' ? 'Paid ' : buy ? '' : 'Price now '}${b.price ? N.goldTxt(b.price) : 'Free'}${buy ? '' : ' · wants to talk it down with a roll'}</small></span>${btns}</div>`; }
  /* a player paying a debt (Jake 2026-12-13), in GM notes: the GM approves or denies it */
  if (m.kind === 'sys' && m.dpay) { const p = m.dpay, gm = isGM(v), ask = p.st === 'ask';
    const lab = {ask:'Debt payment · waiting for you', ok:'Debt paid', no:'Debt payment turned down'}[p.st] || 'Debt payment';
    const btns = gm && ask ? `<span class="askb"><button type="button" class="btn sm gold" data-a="debtOk" data-v="${m.id}">${IC('check')}Approve</button><button type="button" class="btn sm" data-a="debtNo" data-v="${m.id}">Deny</button></span>` : '';
    return `<div class="scenem shopm askm debtm st-${esc(p.st)}"><span class="th">${IC(p.st === 'ok' ? 'check' : p.st === 'no' ? 'x' : 'coins')}</span><span class="tx"><span>${lab}</span><b>${esc(p.who)} → ${esc(p.toName)}</b><small>${N.goldTxt(p.n)}${p.why ? ` · ${esc(p.why)}` : ''}</small></span>${btns}</div>`; }
  /* an offer to sell to the store (Jake): the GM answers Buy or Bargain; after a Bargain the player can name a new price */
  if (m.kind === 'sys' && m.sell) { const b = m.sell, gm = isGM(v), me = N.charOf(v.role), live = N.shopOpen(m.ch);
    const lab = {ask:'Offer to sell · waiting for the GM', ok:'Sold to the store', no:'Bargain · the shopkeeper doesn’t like the price'}[b.st] || 'Offer to sell';
    const btns = gm ? (b.st === 'ask' ? `<span class="askb"><button type="button" class="btn sm gold" data-a="sellOk" data-v="${m.id}">${IC('check')}Buy</button><button type="button" class="btn sm" data-a="sellNo" data-v="${m.id}">${IC('hand')}Bargain</button></span>` : '')
      : b.st === 'no' && me && me.id === b.c && live && !N.shopAsk(m.ch, me.id, b.k, 'sell') ? `<span class="askb"><button type="button" class="btn sm gold" data-a="sellAgain" data-v="${m.id}">${IC('coins')}New price</button></span>` : '';
    return `<div class="scenem shopm askm sell st-${esc(b.st)}"><span class="th">${IC(b.st === 'ok' ? 'check' : b.st === 'no' ? 'hand' : 'coins')}</span><span class="tx"><span>${lab}</span><b>${esc(b.who)} · ${N.emoText(N.marks(esc(b.name)))}</b><small>${b.st === 'ok' ? 'Got ' : 'Asks '}${N.goldTxt(b.price)}</small></span>${btns}</div>`; }
  /* a crafting card (Jake): what was used up and what came of it. The GM picks a tie's end here, and is told when an invoke
     or shifts after the roll changed its result */
  if (m.kind === 'sys' && m.craft) { const c = m.craft, gm = isGM(v), r = g.msgs.find(x => x.id === c.roll);
    const lo = r && N.outcome(r.roll), live = lo ? (lo.k === 'fail' ? 'fail' : lo.k === 'tie' ? 'tie' : 'ok') : c.st;
    const lab = {ok:c.style ? 'Crafted with style' : 'Crafted', fail:'Crafting failed', tie:c.nod ? 'Crafting · no difficulty' : 'Crafting · tie', hand:'Crafting · settled by hand'}[c.st] || 'Crafting';
    const used = (c.used || []).map(([n, q, w]) => `${n} ×${q}${w && w !== c.who ? ` (${w})` : ''}`).join(', ');
    const sub = `${c.st === 'ok' ? 'Now in their inventory' : c.st === 'fail' ? 'Nothing made' : c.st === 'tie' ? 'Waiting for the GM' : 'The GM gives what they made'}${used ? ` · Used up: ${esc(used)}` : ' · No ingredients'}`;
    let btns = '';
    if (gm && c.st === 'tie') btns = `<span class="askb"><button type="button" class="btn sm gold" data-a="craftTie" data-m="${m.id}" data-v="ok">${IC('check')}Success</button><button type="button" class="btn sm" data-a="craftTie" data-m="${m.id}" data-v="fail">Failure</button><button type="button" class="btn sm" data-a="craftTie" data-m="${m.id}" data-v="hand">${IC('hand')}Settle by hand</button></span>`;
    else if (gm && !c.pick && live !== c.st) btns = `<span class="askb"><span class="craft-gm">The roll is now ${{ok:'a success', fail:'a failure', tie:'a tie'}[live]}.</span><button type="button" class="btn sm gold" data-a="craftRe" data-m="${m.id}">${IC('swap')}Update</button></span>`;
    const note = gm && c.st === 'ok' && c.style ? `<span class="craft-gm">${IC('lock')}Either grant additional products, or return some consumed ingredients.</span>`
      : gm && c.st === 'hand' ? `<span class="craft-gm">${IC('lock')}Give ${esc(c.who)} what they made from the Item catalog or their inventory.<button type="button" class="btn sm" data-a="sheet" data-v="items">${IC('items')}Item catalog</button></span>` : '';
    return `<div class="scenem shopm askm craftm st-${esc(c.st === 'ok' ? 'ok' : c.st === 'fail' ? 'no' : c.st)}"><span class="th">${IC(c.st === 'ok' ? 'check' : c.st === 'fail' ? 'x' : 'gear')}</span><span class="tx"><span>${lab}</span><b>${esc(c.who)} · ${N.emoText(N.marks(esc(c.name)))} ×${c.q}</b><small>${sub}</small></span>${btns}${note}</div>`; }
  if (m.kind === 'sys' && m.wheel) return N.wheelCard(m, isGM(v));
  if (m.kind === 'sys' && m.purse) return `<div class="sysm purse">${IC(m.purse.k === 'fp' ? 'star' : 'coins')}<span>${esc(m.text)}</span></div>`;
  if (m.kind === 'sys' && m.sceneEnd) return `<div class="scenem end"><span class="th">${IC('stop')}</span><span><span>Scene ended</span><b>${esc(m.sceneTitle || (m.text || '').replace(/^Scene ended:? ?|\.$/g, '') || 'The scene')}</b></span></div>`;
  if (m.kind === 'sys') return m.res ? resCard(m.res, v) : m.fightEnd ? `<button type="button" class="sysm fend" data-a="sheet" data-v="fightRec" data-c="${m.fightEnd}">${IC('swords')}<span>${esc(m.text)}</span><b>See what happened</b></button>` : `<div class="sysm">${IC('sparkle')}<span>${esc(m.text)}</span></div>`;
  if (m.kind === 'scene') { const sc = m.scene; if (!sc) return ''; return `<div class="scenem" data-scn="${m.id}"><span class="th" style="${N.sceneArt(sc)}">${N.scenePic(sc)}</span><span><span>New scene</span><b>${esc(sc.title)}</b></span></div>`; }
  if (m.kind === 'note') return `<div class="m mine gmv"><div class="body"><div class="who" style="--who:var(--ink-3)">${IC('lock').replace('<svg','<svg style="width:12px;height:12px"')}Note to self ${time}</div><div class="bub" style="background:var(--raise);color:var(--ink);box-shadow:inset 0 0 0 1px var(--line-2)">${txt}</div></div></div>`;
  if (m.kind === 'fight' || m.kind === 'combat') return fightCard(v, m);
  if (m.kind === 'news') return `<div class="fightcard" style="box-shadow:0 0 0 1px color-mix(in srgb,var(--gold) 45%,transparent),0 18px 40px -18px rgba(0,0,0,.9)"><div class="in" style="padding-top:18px;grid-template-columns:auto 1fr;align-items:center"><div class="herald" style="all:unset;display:contents"><span class="np" style="width:54px;height:66px;border-radius:4px;background:#efe6cc;rotate:-4deg;display:grid;place-items:center;font:400 12px/1 var(--f-mast);color:#2a2418;box-shadow:0 6px 14px -6px rgba(0,0,0,.7)">News</span></div><div style="display:grid;gap:6px"><span class="eyebrow" style="color:var(--gold-tx)">${IC('newsL')}New edition</span><h3 style="font-size:18px">${esc(m.text)}</h3><div class="row"><button type="button" class="btn sm gold" data-a="readNews" data-id="${esc(m.nid||'')}">Read it</button></div></div></div></div>`;
  /* Jake 2026-12-02: a roll the GM sent to a player, waiting for them. Once rolled the roll itself takes its place */
  if (m.kind === 'ask') return askCard(v, m);
  if (m.kind === 'dram') return N.dn ? N.dn.card(v, m) : '';
  if (m.kind === 'game') return N.mg ? N.mg.card(v, m) : '';
  m = N.metaRoll(m);
  if (m.kind === 'roll' && v.dev === 'phone') { const rn = rnoteRow(v, m); return rn ? `<div class="rlwrap">${rollLine(v, m)}<div class="rlnote">${rn}</div></div>` : rollLine(v, m); }
  if (m.kind === 'roll') {
    const pc = (m.roll.whoKey || '').startsWith('pc:') && g.chars[m.roll.whoKey.slice(3)];
    const s = pc ? {name:pc.short, portrait:pc.built ? pc.portrait : null, color:pc.color} : m.by === 'gm' ? {name:m.roll.who, color:'var(--c-npc)', portrait:m.pt || N.npcByName(m.roll.who.replace(/ \d+$/,''))?.portrait} : N.speakerObj({by:m.by, as:''});
    return `<div class="m rollm${mine?' mine':''}">${N.av(s,32)}<div class="body"><div class="who" style="--who:${s.color}">${esc(m.roll.who)}${m.ch==='gm'?'<span class="tag gold">Secret</span>':''}${time}</div>${rRoll(v, m)}</div></div>`;
  }
  const cont = prev && prev.by === m.by && prev.kind === m.kind && (prev.as||'') === (m.as||'') && m.t - prev.t < 180000 && m.kind !== 'scene';
  if (m.kind === 'gif') {
    const p = metaObj(m), gf = m.gif || {}, src = N.gifSrc(gf.u);
    /* GIFs are always table talk: posted as the person, never as a character */
    return `<div class="m ooc gifm${mine?' mine':''}">${N.av(p,32)}<div class="body"><div class="who" style="--who:var(--ink-3)">${esc(p.name)}<span class="tag">Meta</span> ${time}</div>${N.gifBad.has(src) ? `<div class="gifbox gifbad">${IC('image')}<span>This GIF didn’t load</span>${N.gifLinkOk(gf.u) ? `<a href="${esc(gf.u)}" target="_blank" rel="noopener noreferrer">Open link</a>` : ''}</div>` : `<div class="gifbox"><img class="gif" src="${esc(N.gfxStill(src))}" alt="GIF" loading="lazy" ${gf.w && gf.h ? `style="aspect-ratio:${+gf.w}/${+gf.h}"` : ''}></div>`}</div></div>`;
  }
  if (m.kind === 'pic') {
    const p = metaObj(m), pc = m.pic || {};
    /* a picture someone sent: tap it to see it big */
    return `<div class="m ooc gifm picm${mine?' mine':''}">${N.av(p,32)}<div class="body"><div class="who" style="--who:var(--ink-3)">${esc(p.name)}<span class="tag">Meta</span> ${time}</div><button type="button" class="gifbox" data-a="picView" data-v="${m.id}" aria-label="Open the picture"><img class="gif" src="${esc(N.show(N.imgUrl(pc.u)))}" alt="${esc(m.text || 'Picture')}" loading="lazy" ${pc.w && pc.h ? `style="aspect-ratio:${+pc.w}/${+pc.h}"` : ''}></button>${m.text ? `<div class="bub">${N.emoText(fmt(m.text))}${m.ed ? ' <span class="ed">edited</span>' : ''}</div>` : ''}</div></div>`;
  }
  if (m.kind === 'ooc' || m.kind === 'meta' || N.metaRp(m)) {
    const p = metaObj(m);
    const big = N.emojiOnly(m.text);
    return `<div class="m ${big ? 'emom' : 'ooc'}${mine?' mine':''}${cont?' cont':''}">${N.av(p,32)}<div class="body">${cont?'':`<div class="who" style="--who:var(--ink-3)">${esc(p.name)} ${time}</div>`}<div class="${big ? 'bigemo' : 'bub'}">${txt}</div></div></div>`;
  }
  const s = N.speakerObj(m);
  if (s.narr && m.day) return `<div class="narr dayl"><div class="who">${IC('sun')}Narrator<span class="tag gold">Next day</span> ${time}</div><p>${txt}</p></div>`;
  if (s.narr) return `<div class="narr${firstNarr?' first':''}"><div class="who">${STAR.replace('<svg','<svg style="width:11px;height:11px"')}Narrator ${time}</div><p>${txt}</p></div>`;
  const gmv = mine && isGM(v) ? ' gmv' : '';
  return `<div class="m say${s.npc?' npc':''}${mine?' mine':''}${gmv}${cont?' cont':''}" style="--spk:${s.color}">${N.av(s,32)}<div class="body">${cont?'':`<div class="who" style="--who:${s.color}">${esc(s.name)}${s.npc?'<span class="tag">NPC</span>':''} ${time}</div>`}<div class="bub">${N.emoText(sayFmt(m.text)) + (m.ed ? ' <span class="ed">edited</span>' : '')}</div></div></div>`;
}
/* roleplay lines: words "in quotes" are spoken and read normally, everything else is description in the story font */
function sayFmt(t){
  /* lists first, then inside each part: words in quotes are speech, the rest is action.
     The marks are done on the whole line first, so one can wrap speech ("||He says "Bob did it"||", "*nods and says "fine"*");
     the quotes are then found in the text between the tags, and every mark open at a quote is closed there and reopened after,
     so each piece is whole HTML of its own. A " is &quot; once escaped; tags never hold a curly quote */
  return N.blocks(t, s => {
    const h = N.inl(s), open = [];
    const shut = () => open.map(x => `</${x.n}>`).reverse().join(''), reopen = () => open.map(x => x.t).join('');
    let out = '<span class="rpd">', q = null;
    for (const tk of h.split(/(<[^>]+>)/)) {
      if (!tk) continue;
      if (tk[0] === '<') { out += tk; const m = tk.match(/^<(\/?)([a-z]+)/i); if (!m || /^(br|img|wbr|hr)$/i.test(m[2]) || /\/>$/.test(tk)) continue;
        if (m[1]) { const i = open.map(x => x.n).lastIndexOf(m[2].toLowerCase()); if (i >= 0) open.splice(i, 1); } else open.push({n:m[2].toLowerCase(), t:tk}); continue; }
      /* a spoiler stays one piece (it opens with one tap), so quotes inside it don't split it */
      if (open.some(x => /class="spoil"/.test(x.t))) { out += tk; continue; }
      let at = 0;
      while (at < tk.length) {
        const re = q === null ? /&quot;|“/g : q === '“' ? /”/g : /&quot;/g; re.lastIndex = at; const f = re.exec(tk);
        if (!f) { out += tk.slice(at); break; }
        if (q === null) { out += tk.slice(at, f.index) + shut() + '</span>' + reopen() + f[0]; q = f[0]; }
        else { out += tk.slice(at, f.index) + f[0] + shut() + '<span class="rpd">' + reopen(); q = null; }
        at = f.index + f[0].length;
      }
    }
    if (q === null) out += shut() + '</span>' + reopen();
    /* marks closed and reopened right at a quote leave empty pairs behind; action that is only spaces needs no story font */
    for (let k = 0; k < 4; k++) { const was = out; out = out.replace(/<(strong|em|u|s|span|a)\b[^>]*><\/\1>/g, ''); if (out === was) break; }
    return out.replace(/<span class="rpd">(\s*)<\/span>/g, '$1');
  });
}
/* phones: a roll in the roleplay chat is one small line; tapping it opens the full card */
/* a roleplay roll the GM made against an NPC card and/or a skill: "against Brannoc (Will)" */
/* a custom fight event: what was happening, as the GM wrote it */
const evText = r => typeof r.event === 'string' ? r.event : '';
N.evText = evText;
const vsLabel = r => r.vs ? ` against ${r.vs.name ? `<b>${esc(r.vs.name)}</b>${r.vs.skill ? ` (${esc(r.vs.skill)})` : ''}` : `<b>${esc(r.vs.skill)}</b>`}` : '';
function rollLine(v, m){
  const r = m.roll, tot = rollTotal(r), o = outcome(r), seen = r.skill === 'Bonus' || skSeen(v, r.skill, r.whoKey, r.who), fx = v._rfx && v._rfx.id === m.id && Date.now() - v._rfx.at < RFX_MS;
  return `<button type="button" class="rl${fx ? ' fx' : ''}" ${fx ? `style="--el:-${Date.now() - v._rfx.at}ms"` : ''} data-a="sheet" data-v="rollCard" data-c="${m.id}" aria-label="${esc(r.who)} rolled ${sgn(tot)}. Open the roll">
    ${seen ? `<span class="rld">${r.dice.map(d => `<i class="${d>0?'p':d<0?'m':'z'}">${d>0?'+':d<0?'−':''}</i>`).join('')}</span>` : ''}<span class="rlt"><b>${esc(r.who)}</b> ${esc(r.skill)} · ${r.event ? 'event' : esc(r.action.toLowerCase())}${r.vs?.name?` vs ${esc(r.vs.name)}`:''}${m.ch==='gm'?' · secret':''}</span><b class="rlv">${sgn(tot)}${r.opp!=null?`<small>vs</small>${sgn(r.opp)}`:''}</b>${o ? `<span class="out ${o.k}${o.mis ? ' mis' : ''}">${o.t}</span>` : ''}</button>`;
}
/* phones: right after you roll, the dice tumble across the screen, show the total, then shrink into the line in the chat.
   Like the board's dice it keeps its place across redraws (a negative delay), so a new message doesn't restart it. */
const RFX_MS = 2700;
function rollFx(v){
  /* a roll someone else makes in this chat plays here too, once, as it arrives (the newest roll per chat is remembered;
     the first look at a chat only notes it). GM secret rolls never reach players, so only the GM sees those. */
  const ch = v.ui.ch, last = G().msgs.findLast(x => x.ch === ch && x.kind === 'roll' && !isFightAct(x)), seen = v._rl || (v._rl = {});
  if (last && seen[ch] !== last.id) {
    if (ch in seen && (!v._rfx || v._rfx.id !== last.id) && Date.now() - (last.t || 0) < 20000) { v._rfx = {id:last.id, at:Date.now()}; setTimeout(() => N.render(v), RFX_MS + 60); }
    seen[ch] = last.id;
  }
  const f = v._rfx; if (!f || Date.now() - f.at > RFX_MS) return '';
  const m = G().msgs.find(x => x.id === f.id); if (!m || (m.ch !== ch && !f.own)) return '';
  const r = m.roll, tot = rollTotal(r), face = d => d > 0 ? '+' : d < 0 ? '−' : '';
  const cube = (d, i) => `<span class="cube" style="--i:${i}"><i class="f fr ${d>0?'p':d<0?'m':'z'}">${face(d)}</i><i class="f bk">−</i><i class="f rt p">+</i><i class="f lf"></i><i class="f tp m">−</i><i class="f bt p">+</i></span>`;
  return `<div class="rfx" style="--el:-${Date.now() - f.at}ms" aria-hidden="true"><div class="grp">${r.skill === 'Bonus' || skSeen(v, r.skill, r.whoKey, r.who) ? `<div class="rtray">${r.dice.map(cube).join('')}</div>` : ''}<div class="rfx-t"><small>${esc(r.who)} · ${esc(r.skill)}</small><b>${sgn(tot)} <span>${ladderWord(tot)}</span></b></div></div></div>`;
}
N.RFX_MS = RFX_MS;
/* Jake: on rolls, a player sees a character's skill level only when it is their own character or the GM revealed that skill
   to them (Sheet reveals). The total and the result always show. card: the card id behind a roll's roller, or by name */
const cardOfKey = key => { const [k, id] = String(key || '').split(/:(.*)/s);
  if (k === 'pc' || k === 'npc') return id;
  if (k === 'tok') { const t = N.tokById(id); return t && (t.kind === 'pc' || t.kind === 'npc') ? t.ref : null; }
  return null; };
function skSeen(v, skill, key, name){
  if (isGM(v)) return true;
  const g = G(), mine = N.charOf(v.role), base = String(name || '').replace(/ \d+$/, '');
  let id = cardOfKey(key);
  if (!id && name) {
    if (mine && (mine.short === name || mine.name === name)) return true;
    const t = (g.combat?.tokens || []).find(x => N.tokName(x) === name); if (t && (t.kind === 'pc' || t.kind === 'npc')) id = t.ref;
  }
  if (mine && id && id === mine.id) return true;
  const kn = (id && g.known?.[id]) || (!id && name ? Object.values(g.known || {}).find(x => x.name === name || x.name === base) : null);
  return !!(kn && (kn.skills || []).some(([n]) => n === skill));
}
N.skSeen = skSeen;
const skHid = '<span class="skh" title="Not revealed to you">?</span>';
/* Jake: the GM's note on a roll. The GM sees it (and who it's shown to) and can change it; a picked player sees just the words */
function rnoteRow(v, m, pre){
  const g = G(), gm = isGM(v), hit = !pre && m.kind === 'roll' ? N.rnHit(m.roll) : null;
  /* the GM's own entry, or what this player was shown (a string is just the main note) */
  let main = null, outs = [];
  if (gm) { const n = (g.rnotes || {})[m.id]; if (!n) return '';
    const who = l => (l || []).map(st => N.personObj(st).name).join(', ');
    if (n.t) main = {t:n.t, sub:`${pre ? 'Your GM note' : 'GM note'} · ${who(n.see) ? 'shown to ' + esc(who(n.see)) : 'only you'}`};
    outs = N.RN_OUT.filter(([k]) => n.o && n.o[k] && n.o[k].t).map(([k, l]) => ({k, l, t:n.o[k].t, sub:who(n.o[k].see) ? 'shown to ' + esc(who(n.o[k].see)) : 'only you'})); }
  else { const x = (g.rnMine || {})[m.id]; if (!x) return ''; const o = typeof x === 'string' ? {t:x} : x;
    if (o.t) main = {t:o.t, sub:`Note from ${esc(N.gmName())}`};
    outs = N.RN_OUT.filter(([k]) => o[k]).map(([k, l]) => ({k, l, t:o[k], sub:''})); }
  if (!main && !outs.length) return '';
  const tx = t => N.emoText(N.marks(esc(t)));
  const mainH = main ? `<span class="rn-main"><small>${main.sub}</small>${tx(main.t)}</span>` : '';
  /* Jake 2026-12-03: the outcome notes, the one this roll landed on lit up */
  const outH = outs.length ? `<span class="rn-outs">${outs.map(x => `<span class="rn-o ${x.k}${hit === x.k ? ' hit' : hit ? ' dim' : ''}"><small>${IC(x.k === 'mf' ? 'warn' : x.k === 'sws' ? 'star' : 'swap')}${x.l}${hit === x.k ? ' · this happened' : ''}${x.sub ? ` · ${x.sub}` : ''}</small>${tx(x.t)}</span>`).join('')}</span>` : '';
  const body = `<span>${mainH}${outH}</span>`;
  if (gm && !pre) return `<button type="button" class="rnote gm" data-a="rnOpen" data-v="${m.id}">${IC('lock')}${body}${IC('pen')}</button>`;
  return `<div class="rnote${gm ? ' gm' : ''}">${IC(gm ? 'lock' : 'scroll')}${body}</div>`;
}
N.rnoteRow = rnoteRow;
function askCard(v, m){
  const x = m.roll || {}; if (x.done) return '';
  const g = G(), mine = x.ask === v.role, gm = isGM(v), pc = (x.whoKey || '').startsWith('pc:') && g.chars[x.whoKey.slice(3)];
  const s = pc ? {name:pc.short, portrait:pc.built ? pc.portrait : null, color:pc.color} : {name:x.who, color:'var(--c-npc)'};
  const what = `${esc(x.skill)} ${sgn(x.bonus)}${x.opp != null && !x.contest ? ` against ${sgn(x.opp)}` : ''}`;
  return `<div class="m askroll${mine ? ' mine' : ''}">${N.av(s, 32)}<div class="body"><div class="who" style="--who:${s.color}">${esc(x.who)}<span class="tag gold">Roll</span></div>
    <div class="askr-card"><span class="askr-ic">${N.fateDie}</span><span class="askr-tx"><b>${mine ? `${esc(N.gmName())} wants you to roll` : gm ? `Waiting for ${esc(x.who)} to roll` : `${esc(N.gmName())} asked ${esc(x.who)} to roll`}</b><small>${esc(x.action || 'Roll')} · ${what}</small></span>
    ${mine ? `<button type="button" class="btn sm gold" data-a="askOpen" data-id="${m.id}">${N.fateDie}Roll</button>` : gm ? `<button type="button" class="btn sm" data-a="askOpen" data-id="${m.id}">Open</button>` : ''}</div></div></div>`;
}
function rRoll(v, m){
  const r = m.roll, tot = rollTotal(r), o = outcome(r), fold = v.ui.folded.has(m.id) ? v.ui.folded.get(m.id) : m.id !== v._lastRoll;
  const dice = r.dice.map(d => `<span class="die ${d>0?'p':d<0?'m':'z'}">${d>0?'+':d<0?'−':'·'}</span>`).join('');
  const canInv = N.rollEditable?.(v, m) && (isGM(v) || (r.whoKey === 'pc:' + (G().P[v.role]||{}).char && m.by === v.role));
  /* GM notes hold secret rolls, unless the fight itself is kept there (then its rolls are the fight's own and can be invoked on) */
  const secret = m.ch === 'gm' && N.fightCh() !== 'gm';
  /* Jake 2026-12-01: the GM can invoke on them too (only the GM sees GM notes), e.g. from GM notes beside a character sheet */
  /* the GM's shifts on the result: roleplay rolls and custom events with a difficulty; an attack's result is changed on its result card */
  const seen = r.skill === 'Bonus' || skSeen(v, r.skill, r.whoKey, r.who), oppSeen = !r.vs?.name || !r.vs.skill || skSeen(v, r.vs.skill, null, r.vs.name);
  const canShift = isGM(v) && canInv && r.opp != null && !(isFightAct(m) && (r.target || r.action === 'Attack' || r.action === 'Defend'));
  return `<div class="roll${fold?' folded':''}${secret?' secret':''}">${r.unused ? '<span class="tag">Not applied</span>' : ''}
    ${fold ? `<div class="rh"><span class="grow"><b>${esc(r.skill)}</b></span>${r.event ? '<span class="tag gold evtag">Event</span>' : ''}<span class="mini-tot">${sgn(tot)}${o ? ` <small class="mo ${o.k}${o.mis ? ' mis' : ''}">(${o.t.toLowerCase()})</small>` : ''}</span><button type="button" class="ibtn sm" data-a="fold" data-id="${m.id}" data-f="1" aria-label="Expand roll">${IC('caret')}</button></div>` : `<div class="rh"><span class="grow"><b>${esc(r.skill)} ${seen ? sgn(N.skillPart(r)) : skHid}</b>${r.gear?` + ${r.gearL || 'gear'} ${sgn(r.gear)}`:''}${r.dist?` − distance ${r.dist}`:''}${r.mod || r.buf ? ' ' + N.bufDebTxt(r, (w, x) => (w === 'buff' ? '+ buff ' : '− debuff ') + x.slice(1), ' ') : ''} · ${esc(r.action)}${r.target?` ${r.action==='Defend'?'against':'on'} <b>${esc(r.target)}</b>`:''}${vsLabel(r)}</span>${r.event ? '<span class="tag gold evtag">Event</span>' : ''}<button type="button" class="ibtn sm" data-a="fold" data-id="${m.id}" data-f="${fold?1:''}" aria-label="${fold?'Expand':'Collapse'} roll">${IC('caret').replace('<svg',`<svg style="rotate:${fold?0:180}deg"`)}</button></div>`}
    ${evText(r) ? `<div class="evt">${IC('magic')}<span>${esc(evText(r))}</span></div>` : ''}
    ${r.why ? `<div class="evt why">${IC('heart')}<span>${esc(r.why)}</span></div>` : ''}
    ${r.heal && r.heal.res ? `<div class="evt why heal">${IC(['down','healed','recover','harder','hold'].includes(r.heal.res) ? 'check' : 'heart')}<span>${esc(N.healLine(r))}</span></div>${r.heal.res === 'pick' && isGM(v) ? `<div class="cq-pick">${(r.heal.opts || []).map(k => `<button type="button" class="btn sm" data-a="conPick" data-id="${m.id}" data-v="${k}">Move to ${esc(N.conSlotL(N.conOwnerOf ? N.conOwnerOf(r.heal) : null, k))}</button>`).join('')}</div>` : ''}` : ''}
    ${rnoteRow(v, m)}
    <div class="rb">${seen ? `<div class="dice${v.ui.fresh===m.id?' fresh':''}">${dice}</div>` : ''}${r.opp!=null ? `<div class="tot vs"><span class="n"><b>${sgn(tot)}</b><span>${ladderWord(tot)}</span></span><i>vs</i><span class="n opp"><b>${sgn(r.opp)}</b><span>${ladderWord(r.opp)}</span></span></div>` : `<div class="tot"><b>${sgn(tot)}</b><span>${ladderWord(tot)}</span></div>`}</div>
    ${r.oppDice && seen && oppSeen ? `<div class="oppd">${esc(r.vs?.name || 'The other side')} rolled <span class="od">${r.oppDice.map(d => `<span class="${d>0?'op':d<0?'om':'oz'}">${d>0?'+':d<0?'−':''}</span>`).join('')}</span> ${sgn(diceSum({dice:r.oppDice}))} on ${r.vs?.skill ? esc(r.vs.skill) + ' ' : ''}${oppSeen ? sgn(r.oppBase) : skHid}${r.invokes.some(i => i.opp) ? ` + ${2*r.invokes.filter(i => i.opp).length} invoked` : ''} = <b>${sgn(r.opp)}</b></div>` : ''}
    ${r.invokes.length ? `<div class="inv">${r.invokes.map(i => (i.opp ? `+2 to beat from “${esc(i.aspect)}”` : i.reroll ? `Rerolled with “${esc(i.aspect)}” (was ${sgn(i.was ? i.was.reduce((a,b)=>a+b,0) : 0)})` : `+2 from “${esc(i.aspect)}”`) + (i.by ? `, ${esc(i.by)}` : '')).join(' · ')}</div>` : ''}
    <div class="rf">${seen ? `<span class="math">Dice ${sgn(diceSum(r))} · ${esc(r.skill)} ${seen ? sgn(N.skillPart(r)) : skHid}${r.gear?` · ${r.gearL || 'gear'} ${sgn(r.gear)}`:''}${r.dist?` · <span class="dist">distance −${r.dist}</span>`:''}${r.mod || r.buf ? ' · ' + N.bufDebTxt(r, (w, x, k) => `<span class="${k === 'buf' ? 'buf' : 'dist'}">${w} ${x}</span>`) : ''}${N.plusInvokes(r)?` · invokes +${2*N.plusInvokes(r)}`:''}${r.shift?` · <span class="gsh ${r.shift > 0 ? 'buf' : 'dist'}">${esc(N.gmName())} ${sgn(r.shift)} shift${Math.abs(r.shift) === 1 ? '' : 's'}</span>`:''}</span>` : '<span class="math"></span>'}${o?`<span class="out ${o.k}${o.mis ? ' mis' : ''}">${o.t}${o.sh?` · ${o.sh>0?'+':'−'}${Math.abs(o.sh)}`:''}</span>`:''}${canShift ? `<button type="button" class="btn sm shbtn" data-a="shifts" data-id="${m.id}" style="--h:28px" title="Add or take away shifts from the result">${IC('swap')}Shifts</button>` : ''}${canInv && (!secret || isGM(v)) ? `<button type="button" class="btn sm" data-a="invoke" data-id="${m.id}" style="--h:28px">${IC('cards')}Invoke</button>` : ''}</div>
  </div>`;
}
/* GM only: the catalog items behind an attack's gear (N.atkItems) with the GM's notes on them. Built when shown,
   never saved into a message, so players' devices never get the notes. '' when nothing is equipped behind it */
function atkNotes(v, t, sk){
  const xs = v && isGM(v) ? N.atkItems(t, sk) : []; if (!xs.length) return '';
  const lock = IC('lock').replace('<svg', '<svg aria-hidden="true"');
  return `<div class="atkgm"><span class="atkgm-h">${lock}${xs.some(x => x.it.gm) ? 'Your gear notes · only you see these' : 'Gear in this attack'}</span>${xs.map(({l, it}) => `<p><b>${N.emoText(N.marks(esc(it.name)))}</b> <small>${l} ${sgn(N.itemRating(it))}</small>${it.gm ? `<span>${N.emoText(N.marks(esc(it.gm)))}</span>` : ''}</p>`).join('')}</div>`;
}
N.atkNotes = atkNotes;
/* the result of a fight step, posted once the dice are in: an attack against a defense, or the turn order */
/* vw: who is looking (for hidden skill levels); v is left out on a past fight's card to hide the GM's buttons */
function resCard(res, v, vw = v){
  if (res.k === 'order' && res.hand) return `<div class="resm"><div class="rs-h">${IC('clock')}<b>Turn order</b><small>Set by ${esc(N.gmName())}</small></div>
    <ol class="rs-rows">${(res.rows||[]).map((x, i) => `<li><span class="nm">${esc(x.n)}</span><b>${i + 1}</b></li>`).join('')}</ol></div>`;
  /* a contest round: everyone's best roll, who won it, and the score after it */
  if (res.k === 'round') return `<div class="resm round ${res.out?.k === 'tie' ? 'tie' : 'miss'}"><div class="rs-h">${IC('flag')}<b>Round ${res.n}</b><small>Contest · first to ${res.goal || 3}</small></div>
    <ul class="rs-rows">${(res.rows||[]).map(x => `<li${x.win ? ' class="win"' : ''}><span class="nm"><small>${esc(x.n)}</small>${esc(x.who)}</span><span class="mt">${esc(x.sk)}</span><b>${sgn(x.tot)}<small>${ladderWord(x.tot)}</small></b></li>`).join('')}</ul>
    <div class="rs-out"><span class="out ${res.out?.k === 'tie' ? 'tie' : 'succ'}">${esc(res.out?.t || '')}</span><span>${esc(res.after || '')}</span></div>
    <div class="rs-score">${(res.score || []).map(x => `<span><b>${x.p}</b>${esc(x.n)}</span>`).join('')}</div></div>`;
  if (res.k === 'order') return `<div class="resm"><div class="rs-h">${IC('clock')}<b>Turn order</b><small>Notice rolls</small></div>
    <ol class="rs-rows">${(res.rows||[]).map(x => `<li><span class="nm">${esc(x.n)}</span><span class="mt">${!vw || skSeen(vw, 'Notice', null, x.n) ? `Notice ${sgn(x.sk)} · dice ${sgn((x.d||[]).reduce((a,b)=>a+b,0))}` : `Notice ${skHid}`}</span><b>${sgn(x.tot)}</b></li>`).join('')}</ol></div>`;
  const row = (x, lab) => `<li><span class="nm"><small>${lab}</small>${esc(x.n)}</span><span class="mt">${esc(x.sk)} ${!vw || skSeen(vw, x.sk, null, x.n) ? sgn(x.b - (x.g||0) + (x.dist||0) - (x.mod||0)) : skHid}${x.g?` · ${x.gl || 'gear'} ${sgn(x.g)}`:''}${x.dist?` · distance −${x.dist}`:''}${x.mod || x.buf ? ' · ' + N.bufDebTxt(x, (w, y) => w + ' ' + y) : ''}</span><b>${sgn(x.tot)}<small>${ladderWord(x.tot)}</small></b></li>`;
  const [a, d] = res.rows || [];
  return `<div class="resm ${res.out?.k||''}"><div class="rs-h">${IC('swords')}<b>${esc(res.title)}</b></div>
    <ul class="rs-rows">${a ? row(a, 'Attack') : ''}${d ? row(d, 'Defense') : ''}</ul>
    ${res.calc ? `<div class="rs-calc">${IC('sword')}${esc(res.calc)}</div>` : ''}
    ${res.k === 'clash' && res.anim?.att && a ? atkNotes(v, N.tokById(res.anim.att), a.sk) : ''}
    <div class="rs-out"><span class="out ${res.out?.k === 'hit' ? 'fail' : res.out?.k === 'tie' ? 'tie' : 'succ'}">${esc(res.out?.t || '')}</span><span>${esc(res.after || '')}</span>${v && isGM(v) && res.rid && N.cbOpen()?.resId === res.rid ? `<button type="button" class="btn sm shbtn" data-a="shifts" data-id="fight" style="--h:28px" title="Add or take away shifts from this result">${IC('swap')}Shifts</button>` : ''}</div></div>`;
}
function fightCard(v, m){
  const g = G(), cb = g.combat, live = cb.state === 'live' && cb.id === m.cid, gm = isGM(v);
  const toks = cb.tokens.filter(t => t.zone);
  const mine = !gm && !!N.myTok(v), K = N.KIND[m.ck || 'fight'];
  return `<div class="fightcard"><div class="art">${(b => N.bgPic(N.imgUrl(b) ? b : N.FIGHTBG))(m.bg || (live ? cb.bg : ''))}</div><div class="in">
    <span class="eyebrow">${IC(K.ic)}${live ? (m.ck ? `A ${K.w} begins` : 'A fight breaks out') : `The ${K.w} is over`}${m.test ? N.testTag(m) : ''}</span>
    <h3>${esc(m.text)}</h3>
    ${live ? `<div class="who">${toks.slice(0,6).map(t => N.av(N.tokObj(t),28)).join('')}<span>${toks.length} in the ${K.w} · ${cb.zones.length} zone${cb.zones.length === 1 ? '' : 's'}</span></div>
    <div class="row">${gm ? `<button type="button" class="btn gold" data-a="openFight">${IC(K.ic)}Open the ${K.w}</button>` : mine ? `<button type="button" class="btn gold" data-a="watch">${IC(K.ic)}Watch the ${K.w}</button>` : `<button type="button" class="btn" data-a="watch">Watch</button>`}</div>` : `<span class="muted" style="font-weight:600">This ${K.w} is over.</span>`}
  </div></div>`;
}
/* who is typing in the open chat (Jack, 2026-11-20): no card, just each name followed by three dots in their colour
   (their bubble's edge), "Jake . . .  Egrot . . .", on a line of its own at the bottom of the chat like a message.
   Not this tab's own seat. In Everyone and Meta they show as the person, in character as the voice they type in.
   A mark is left out once that person's message has landed (hush), so their line hands its space to the message. */
function typingHtml(v){
  const ch = v.ui.ch, T = (N.TYPING || {})[ch]; if (!T || ch === 'gm') return '';
  const now = Date.now(), hush = (v._tyHush || {})[ch] || {};
  const all = Object.entries(T).filter(([s, e]) => s !== v.role && e.until > now && hush[s] !== e && (s === 'gm' || G().P[s]));
  if (!all.length) return '';
  if (all.length > 3) return `<span class="ty1" style="--ty:var(--ink-3)"><b>Several people</b>${tyDots}</span><span class="vh"> are typing</span>`;
  const xs = all.map(([s, e]) => N.metaOnly(ch) ? N.metaPerson(s) : e.k === 'meta' ? N.personObj(s) : N.speakerObj({by:s, as:e.as}));
  return xs.map(o => `<span class="ty1" style="--ty:${o.color}"><b>${esc(o.name)}</b>${tyDots}</span>`).join('') + `<span class="vh"> ${xs.length === 1 ? 'is' : 'are'} typing</span>`;
}
const tyDots = '<span class="tydots" aria-hidden="true"><i></i><i></i><i></i></span>';
N.typingSeats = v => { const ch = v.ui.ch, T = (N.TYPING || {})[ch] || {}, now = Date.now(); return Object.entries(T).filter(([s, e]) => s !== v.role && e.until > now); };
N.typingHtml = typingHtml;
function composer(v){
  const g = G(), gm = isGM(v), meta = N.metaOnly(v.ui.ch), ooc = v.ui.mode === 'ooc' || meta;
  let chip, ph;
  if (ooc) { chip = `<span class="ooc-ic">${IC('chatL')}</span><b>Meta</b>`; ph = 'Rules talk, questions, snacks…'; }
  else if (gm) {
    const n = g.npcs.find(x => x.name === v.ui.voice);
    chip = (v.ui.voice === 'Narrator' ? N.narrAv(30) : N.av({name:v.ui.voice, portrait:n ? N.npcFace(v.ui.voice, v.ui.ch) : null, color:'var(--c-npc)'},30)) + `<b class="only-dt">${esc(v.ui.voice)}</b>`;
    ph = v.ui.voice === 'Narrator' ? 'Narrate what happens…' : `As ${v.ui.voice}…`;
  } else {
    const c = N.charOf(v.role), pa = c.built ? N.pcAs(c) : {name:c.short, pic:null};
    chip = N.av({name:pa.name, portrait:pa.pic, color:c.color},30) + `<b class="only-dt">${esc(pa.name)}</b>`;
    ph = `Speak or act as ${pa.name}. *Asterisks* for actions.`;
  }
  if (v.ui.ch === 'gm') { chip = `<span class="ooc-ic">${IC('lock')}</span><b class="only-dt">Note</b>`; ph = 'A note only you can see…'; }
  const re = v.ui.reply && g.msgs.find(x => x.id === v.ui.reply);
  /* a party chat the GM paused: players read along but can't send; the GM sees why it's quiet and can resume */
  const paused = N.chPaused(v.ui.ch), grp = paused && v.ui.ch.slice(4);
  const arch = N.chArchived(v.ui.ch);
  if (paused && !gm && N.grpOf(v.ui.ch)?.left) return `<div class="composer paused" role="status">${IC('lock')}<span><b>You’re no longer in this ${N.grpOf(v.ui.ch).was ? 'party' : 'chat'}</b><small>You can read what was said while you were here. Nothing new reaches you.</small></span></div>`;
  if (paused && !gm) return `<div class="composer paused" role="status">${IC(arch ? 'archive' : 'lock')}<span><b>${arch ? 'The GM archived this chat' : 'The GM paused this chat'}</b><small>${arch ? 'It’s kept under Archived chats. You can read it, but not send anything.' : 'You can read along. Sending opens again when they resume it.'}</small></span></div>`;
  return `${paused ? `<div class="pausebar" role="status">${IC(arch ? 'archive' : 'lock')}<span><b>${arch ? 'Chat archived' : 'Chat paused'}</b><small>${arch ? 'Hidden from the chat list, kept under Archived chats. Players can read it there.' : 'Players can read but not send.'}</small></span>${arch ? `<button type="button" class="btn sm" data-a="grpArchive" data-v="${esc(grp)}">${IC('archive')}Un-archive</button>` : N.canArchive(v.ui.ch) ? `<button type="button" class="btn sm" data-a="grpArchive" data-v="${esc(grp)}" title="Hide it from the chat list. Nothing is deleted.">${IC('archive')}Archive</button>` : ''}<button type="button" class="btn sm gold" data-a="grpPause" data-v="${esc(grp)}">${IC('play')}Resume</button></div>` : ''}<form class="composer${ooc?' ooc':''}" data-f="send" onsubmit="return false">
    ${re ? `<div class="replying">${IC('reply')}<span>Replying to <b>${esc(N.msgWho(re))}</b><small>${N.emoText(esc(N.plainText(N.msgSnip(re))))}</small></span><button type="button" class="ibtn sm" data-a="replyOff" aria-label="Stop replying">${IC('x')}</button></div>` : ''}
    <div class="box">
      ${gm && N.nlOn(v) ? `<button type="button" class="emob nlplus" data-a="sheet" data-v="actions" aria-label="Actions" title="Actions (Ctrl K)">${IC('plus')}</button>` : ''}
      ${v.ui.ch === 'gm' || meta ? `<span class="voice"${meta ? ' title="This chat is Meta only: you show by your own name"' : ''}>${chip}</span>` : gm ? `<button type="button" class="voice" data-a="pop" data-v="voice" aria-label="Who you speak as">${chip}${IC('caret','car')}</button>`
        : N.charOf(v.role)?.built && N.pcAs(N.charOf(v.role)).many ? `<button type="button" class="voice" data-a="pop" data-v="voice" aria-label="Who you speak as: name, picture or Meta">${ooc ? `<span class="ooc-ic">${IC('chatL')}</span><b>Meta</b>` : chip}${IC('caret','car')}</button>`
        : `<button type="button" class="voice flip" data-a="voice" data-v="__flip" aria-label="${ooc ? 'Speaking Meta (out of character). Tap to speak in character' : 'Speaking in character. Tap to switch to Meta'}" title="Tap to switch">${chip}${IC('swap','car')}</button>`}
      <textarea id="ta-${v.id}" rows="1" data-i="draft" data-channel="${esc(v.ui.ch)}" placeholder="${esc(ph)}" aria-label="Message" enterkeyhint="${N.enterSends() ? 'send' : 'enter'}">${esc(v.ui.draft)}</textarea>
      <button type="button" class="emob picb" data-a="picSend" aria-label="Send a picture" title="Send a picture">${IC('image')}</button>
      <button type="button" class="emob" data-a="pop" data-v="emo" aria-label="Emoji" title="Emoji">${IC('smile')}</button>
      ${isGM(v) ? `<button type="button" class="diceb" data-a="roll" aria-label="Roll the dice" title="Roll">${fateDie}</button>` : ''}
      <button type="button" class="sendb" data-a="send" aria-label="Send">${IC('send')}</button>
    </div>
    ${N.enterSends() ? '<div class="nlhint"><b>Enter</b> sends · <b>Shift + Enter</b> for a new line</div>' : ''}
  </form>`;
}

/* the party's fate points and stress, as the GM changes them (GM screen, and the Party tab of the new side panel) */
function partyRows(v){
  const pcs = N.pcs();
  return pcs.map(c => c.built ? `<div class="pcrow">${N.av(c,40)}<span><b>${esc(c.short)}</b><small>${N.emoText(N.marks(esc(N.linkPlain(N.pcTag(c)))))}</small></span>
        <span class="coins">${coinsHtml(c, true)}</span>
        <div class="tracks"><span>Phys</span><div class="boxes">${c.stressV.phys.map((x,i)=>`<button type="button" class="sbox${c.stress.phys[i]?' on':''}" data-a="stress" data-c="${c.id}" data-k="phys" data-i="${i}" aria-pressed="${c.stress.phys[i]}">${x}</button>`).join('')}</div>
        <span>Mind</span><div class="boxes">${c.stressV.ment.map((x,i)=>`<button type="button" class="sbox${c.stress.ment[i]?' on':''}" data-a="stress" data-c="${c.id}" data-k="ment" data-i="${i}" aria-pressed="${c.stress.ment[i]}">${x}</button>`).join('')}</div></div></div>`
        : `<div class="pcrow" style="background:transparent;box-shadow:inset 0 0 0 1.5px var(--line-2)">${N.av({name:pn(c),color:c.color},40)}<span><b>${esc(pn(c))}</b><small>No card yet</small></span><button type="button" class="btn sm primary" data-a="pcEdit" data-v="${c.id}">Make card</button></div>`).join('');
}
N.partyRows = partyRows;
/* ================= side panels ================= */
function gmScreen(v){
  const g = G(), ch = v.ui.ch, here = ch, fights = N.allFights();
  /* one fight per chat: every running fight gets a button, and the open chat can start one if it has none */
  const where = c => c === 'table' ? 'Everyone' : c === 'gm' ? 'GM notes' : c.startsWith('grp-') ? `${N.grpOf(c)?.party ? 'the party' : 'the group chat'} ${esc(N.chName(c,'gm'))}` : `your chat with ${esc(N.chName(c,'gm'))}`;
  const fight = Object.entries(fights).sort(([a],[b]) => (a !== 'table') - (b !== 'table') || a.localeCompare(b)).map(([c, cb]) => {
    const o = N.order(cb), cur = cb.state === 'live' && cb.phase !== 'notice' && o.length ? o[cb.turn % o.length] : null;
    const K = N.kw(cb), k = N.cbKind(cb);
    return `<button type="button" class="bigcta" data-a="openFight" data-v="${c}"><span class="ic">${IC(K.ic)}</span><span><b>${cb.state==='setup'?`${K.W} setup`:(k === 'fight' ? 'Fight on ' : K.W + ': ')+esc(cb.title)}</b><small>In ${where(c)} · ${cb.state==='setup'?'Not started yet':k === 'challenge' ? 'Working through the rolls' : `${k === 'contest' ? 'Round' : 'Exchange'} ${cb.exchange}${cur && k !== 'challenge' ? ` · ${esc(N.tokName(cur))}’s turn` : ''}`}</small></span></button>`;
  }).join('') + (fights[here] ? '' : N.metaOnly(here) ? `<p class="muted gm-nofight">${IC('swords')}No fights in Meta-only chats.</p>` : `<button type="button" class="bigcta" data-a="cbBegin"><span class="ic">${IC('swords')}</span><span><b>${Object.keys(fights).length ? 'Begin another fight' : 'Begin a fight'}</b></span></button>
      <div class="kindrow"><button type="button" class="btn sm" data-a="cbBegin" data-k="contest" title="Competing overcome rolls in rounds, with a scoreboard">${IC('flag')}Begin a contest</button><button type="button" class="btn sm" data-a="cbBegin" data-k="challenge" title="Characters work together through two or more skill rolls">${IC('overcome')}Begin a challenge</button></div>`)
    /* a fight only the GM sees: practice runs and fights the players aren't part of */
    + (here === 'gm' || fights.gm ? '' : `<button type="button" class="btn sm ghost block gm-solo" data-a="cbBegin" data-v="gm">${IC('lock')}Begin a fight in GM notes</button>`);
  /* storefronts: one per chat, like fights */
  const shopBtns = Object.entries(g.shops || {}).map(([c, s]) => `<button type="button" class="bigcta shopcta" data-a="sheet" data-v="shop" data-c="${esc(c)}"><span class="ic">${IC('coins')}</span><span><b>${s.state === 'setup' ? 'Store setup' + (s.name ? ': ' + esc(s.name) : '') : 'Shopping at ' + esc(s.name || 'the store')}</b><small>In ${where(c)} · ${s.state === 'setup' ? 'Not open yet' : `${s.items.length} item${s.items.length === 1 ? '' : 's'} for sale`}</small></span></button>`).join('')
    + ((g.shops || {})[here] || !N.shopOk(here) ? '' : `<button type="button" class="bigcta shopcta" data-a="shopBegin"><span class="ic">${IC('coins')}</span><span><b>Open a storefront</b></span></button>`);
  /* crafting sessions (Jake): one being set up per chat; the GM only, until the roll */
  const craftBtns = Object.entries(g.crafts || {}).map(([c, cr]) => { const it = N.itemById(cr.make); return `<button type="button" class="bigcta shopcta craftcta" data-a="sheet" data-v="craft" data-c="${esc(c)}"><span class="ic">${IC('gear')}</span><span><b>Crafting setup${it ? ': ' + esc(it.name) : ''}</b><small>In ${where(c)} · Not rolled yet</small></span></button>`; }).join('')
    + ((g.crafts || {})[here] || !N.craftOk(here) ? '' : `<button type="button" class="bigcta shopcta craftcta" data-a="craftBegin"><span class="ic">${IC('gear')}</span><span><b>Begin crafting</b></span></button>`);
  const pcs = N.pcs(), npc1 = g.npcs[0], waiting = N.MEMBERS.filter(m => m.role === 'pending').length;
  const tiles = [['roll', 'eyeoff', 'Secret roll', 'data-secret="1"'], ['roll', 'dice', 'Roll for an NPC', npc1 ? `data-npc="${npc1.id}"` : ''], ['npcNew', 'npc', 'New NPC', ''],
    ['writeNews', 'newsL', 'Write news', ''], ['wNew', 'quill', 'New wiki entry', ''], ['mapEditGo', 'map', 'Edit the map', ''],
    ['sheet', 'crown', 'State Affairs', 'data-v="state"'], ['sheet', 'items', 'Item catalog', 'data-v="items"'], ['picLib', 'image', 'Picture library', ''], ['fightAreas', 'swords', '3D fight areas', ''], ['sheet', 'music', 'Dramatic narration', 'data-v="dram"'], ['sheet', 'wheel', 'Encounter wheel', 'data-v="wheel"'], ['sheet', 'cards', 'Minigames', 'data-v="games"'], ['sheet', 'star', 'Level up', 'data-v="lvlGive"'],
    ['sheet', 'userplus', waiting ? `Players · ${waiting} waiting` : 'Players', 'data-v="players"'], ['sheet', 'export', 'Export logs, wiki, news', 'data-v="export"'], ['sheet', 'smile', 'Emoji and GIFs', 'data-v="emoji"'], ['sheet', 'upload', 'Import lore', 'data-v="import"'], ['sheet', 'trash', 'Wipe a chat', 'data-v="wipe"']];
  const scenes = N.channelsFor('gm').filter(c => c !== 'gm' && g.scenes[c]).length;
  return `<div class="gs">
    ${fight}${shopBtns}${craftBtns}${pcs.filter(c => c.lvl && c.lvl.st === 'sent').map(c => `<button type="button" class="bigcta lvcta" data-a="sheet" data-v="lvlRev" data-c="${esc(c.id)}"><span class="ic">${IC('star')}</span><span><b>Level up to approve: ${esc(c.short || c.name)}</b><small>${esc(c.short || c.name)} spent ${c.lvl.pts} points. Review the picks and approve.</small></span></button>`).join('')}
    <button type="button" class="bigcta scn" data-a="sheet" data-v="scene"><span class="ic">${IC('image')}</span><span><b>Scene changer</b>${scenes || (g.sdrafts || []).length ? `<small>${[scenes ? `${scenes} chat${scenes > 1 ? 's have' : ' has'} a scene now` : '', (g.sdrafts || []).length ? `${g.sdrafts.length} scene draft${g.sdrafts.length > 1 ? 's' : ''} ready` : ''].filter(Boolean).join(' · ')}</small>` : ''}</span></button>
    <section class="gs-sec gs-tools"><div class="gs-h"><h3>GM tools</h3></div>
      <div class="tools">${tiles.map(([a, ic, l, x]) => `<button type="button" data-a="${a}" ${x}>${IC(ic)}${l}</button>`).join('')}</div>
    </section>
    <section class="gs-sec"><div class="gs-h"><h3>Party</h3><button type="button" class="btn sm" data-a="tab" data-v="cast">Cast</button></div>
      ${partyRows(v)}
    </section>
    <section class="gs-sec"><div class="gs-h"><h3>Speak as</h3><button type="button" class="btn sm" data-a="castNpcs">NPCs</button></div>
      ${(() => { const vf = N.voicesFor(v.ui.ch === 'gm' ? 'table' : v.ui.ch, v.ui.voice); return `<div class="voices">${['Narrator', ...vf.here].map(n => { const npc = N.npcByName(n); return `<button type="button" data-a="voice" data-v="${esc(n)}" ${v.ui.voice===n&&v.ui.mode==='rp'?'style="background:var(--accent-soft)"':''}>${n==='Narrator'?N.narrAv(30):N.av({name:n,portrait:npc ? N.npcFace(n, v.ui.ch) : null,color:'var(--c-npc)'},30)}<span>${esc(n)}<small>${n==='Narrator'?'Story text':esc(N.npcSub(npc))}</small></span>${v.ui.voice===n&&v.ui.mode==='rp'?`<span class="go" style="color:var(--gold-tx)">${IC('check')}</span>`:''}</button>`; }).join('')}</div>${vf.rest.length ? `<p class="muted" style="margin:6px 0 0;font:600 12.5px/1.4 var(--f-ui)">${vf.here.length ? 'Only this scene’s NPCs are listed.' : 'No NPCs picked for this scene.'} The other ${vf.rest.length} are in Speak as under Everyone else.</p>` : ''}`; })()}
    </section>
    ${picShelf(v)}
  </div>`;
}
/* the GM's picture library on the GM screen: the newest few, and the whole library a tap away (sheets.js 'piclib') */
function picShelf(v){
  const g = G(), cb = g.combat, n = g.pics.length, dirs = (g.picDirs || []).length, few = g.pics.slice(0, v.dev === 'phone' ? 4 : 8);
  return `<section class="gs-sec gs-pics"><div class="gs-h"><h3>Picture library</h3>${n ? `<small class="muted">${n} picture${n === 1 ? '' : 's'}${dirs ? ` · ${dirs} folder${dirs === 1 ? '' : 's'}` : ''}</small>` : ''}</div>
      ${few.length ? `<div class="thumbs">${few.map(p => `<button type="button" class="thumb" data-a="picLib" data-v="${p.id}" aria-label="${esc(p.name || 'Picture')}">${N.bgPic(p.src)}${p.name ? `<span>${esc(p.name)}</span>` : ''}${cb.bg === p.src && cb.state !== 'off' ? '<em class="pl-tag">In the fight</em>' : ''}</button>`).join('')}</div>` : ''}
      <div class="pic-acts"><button type="button" class="btn sm primary" data-a="picUpload">${IC('upload')}Upload pictures</button>${n ? `<button type="button" class="btn sm" data-a="picLib">${IC('image')}Open the library${n > few.length ? ` (${n})` : ''}</button>` : ''}</div>
    </section>`;
}
function gmPage(v){
  const ph = v.dev === 'phone', cur = v.ui.ch;
  const chans = N.gmWorkChans();
  const top = ph ? `<div class="top ph">${meBtn(v)}<h1>GM screen</h1></div>` : `<div class="top dt" style="display:flex"><h1>GM screen</h1></div>`;
  const forRow = `<section class="gs-sec gm-for"><div class="gs-h"><h3>Working in</h3></div><div class="seg" role="group" aria-label="Chat">${chans.map(c => `<button type="button" data-a="gmFor" data-v="${c}" aria-pressed="${cur===c}">${c === 'table' ? IC('users') : c === 'gm' ? IC('lock') : ''}${esc(N.chName(c,'gm'))}</button>`).join('')}</div></section>`;
  return `<div class="scroll" data-sk="gmp" style="min-height:0">${top}<div class="gm-page">${gmScreen(v).replace('<div class="gs">', '<div class="gs">' + forRow)}</div></div>`;
}
function coinsHtml(c, edit){
  const n = Math.max(c.fp, c.refresh);
  return Array.from({length:n}, (_,i) => `<span class="coin${i<c.fp?'':' off'}"></span>`).join('') + (edit ? `<span class="mini"><button type="button" data-a="fp" data-c="${c.id}" data-d="-1" aria-label="Take a fate point">−</button><button type="button" data-a="fp" data-c="${c.id}" data-d="1" aria-label="Give a fate point">+</button></span>` : '');
}
/* one consequence slot as a small read-only card: its name when filled, Empty otherwise */
N.cqChip = sl => `<span class="cq${sl.v ? ' full' : ''}"><b>${sl.l}${sl.only ? ` · ${sl.only}` : ''} <i>${sl.lo}–${sl.hi}</i></b>${sl.v ? esc(sl.v) : 'Empty'}${sl.v && sl.st ? N.conTag(sl.st) : ''}${sl.v && sl.kd ? `<span class="ckd-tag kd-${sl.kd}">${N.conKindL(sl.kd)}</span>` : ''}</span>`;
/* a filled consequence's state (Active / Stable / Recovering): a small tag everyone sees, and the GM's three buttons.
   own says whose slot it is (data-c a player's card, data-n an NPC card, data-t a nameless fighter) */
/* Jake 2026-11-29: Physical or Mental, marked by the GM on a filled plain slot (a Physical / Mental only slot is that kind already) */
N.conKindEd = (own, sl, o) => { if (!o || !(o.cons || {})[sl.k] || sl.only) return ''; const kd = N.conKind(o, sl.k);
  return `<div class="cst ckind${kd ? '' : ' unset'}" role="group" aria-label="Physical or Mental harm" title="${kd ? '' : 'Mark it Physical or Mental so it can heal down or worsen into the right slot'}">${N.CON_KINDS.map(([k, l]) => `<button type="button" class="kd-${k}" data-a="conKind" ${own} data-k="${sl.k}" data-v="${k}" aria-pressed="${kd === k}">${l}</button>`).join('')}</div>`; };
N.kindTag = (o, k) => { const kd = (o.cons || {})[k] && !N.consSlots(o.skills || {}).find(x => x.k === k)?.only ? N.conKind(o, k) : ''; return kd ? `<span class="ckd-tag kd-${kd}">${N.conKindL(kd)}</span>` : ''; };
N.conTag = st => st ? `<span class="cst-tag st-${st}">${N.conStL(st)}</span>` : '';
N.conStEd = (own, sl, st, o) => `<div class="cst-row">${o && (o.cons || {})[sl.k] ? N.freeBtn(own, `data-k="${sl.k}"`, N.aspFree(o, o.cons[sl.k]), o.cons[sl.k]) : ''}${N.conKindEd(own, sl, o)}<div class="cst" role="group" aria-label="State of the ${sl.l.toLowerCase()}${sl.only ? ' ' + sl.only.toLowerCase() : ''} consequence">${N.CON_ST.map(([k, l]) => `<button type="button" class="st-${k}" data-a="conSt" ${own} data-k="${sl.k}" data-v="${k}" aria-pressed="${st === k}">${l}</button>`).join('')}</div></div>${N.conDfEd(own, sl, st, o)}`;
N.conDfEd = (own, sl, st, o) => { const r = N.CON_DF[st]; if (!r || !o) return ''; const n = N.conDf(o, sl.k, st);
  return `<div class="cdf st-${st}" role="group" aria-label="${r[0]}"><span>${r[0]}</span><button type="button" class="ibtn sm" data-a="conDf" ${own} data-k="${sl.k}" data-d="-1" aria-label="Lower" ${n <= r[1] ? 'disabled' : ''}>${IC('minus')}</button><input class="inp" data-i="conDfN" ${own} data-k="${sl.k}" value="${sgn(n)}" inputmode="numeric" autocomplete="off" aria-label="${r[0]}"><button type="button" class="ibtn sm" data-a="conDf" ${own} data-k="${sl.k}" data-d="1" aria-label="Raise" ${n >= r[2] ? 'disabled' : ''}>${IC('plus')}</button></div>${N.conRollBtn(own, sl, st)}`; };
/* Jake (Nov 27): a roll button by each state, an Overcome with Strength against that state's difficulty (GM only, like the rest) */
N.CON_ROLL = {recovering:'Attempt to heal', stable:'Attempt to start recovery', active:'Attempt to prevent worsening'};
N.conRollBtn = (own, sl, st) => N.CON_ROLL[st] ? `<button type="button" class="btn sm cq-roll st-${st}" data-a="conRoll" ${own} data-k="${sl.k}">${N.fateDie}${N.CON_ROLL[st]}</button>` : '';
/* Gold: a whole number next to the fate points. The GM types a new amount or steps it with − and +; everyone else only reads it.
   kind 'c' = a player's character (g.chars), 'n' = an NPC card */
function goldHtml(o, kind, edit){
  const n = Math.max(0, parseInt(o.gold, 10) || 0), who = esc(o.short || o.name || 'them');
  return `<div class="goldf"><span class="eyebrow">Gold</span>${edit
    ? `<div class="gold-ed"><button type="button" data-a="gold" data-${kind}="${o.id}" data-d="-1" aria-label="Take 1 gold from ${who}" ${n<1?'disabled':''}>−</button><input class="inp" id="gold-${kind}-${o.id}" data-i="gold" data-${kind}="${o.id}" value="${n}" inputmode="numeric" pattern="[0-9]*" enterkeyhint="done" autocomplete="off" aria-label="Gold for ${who}"><button type="button" data-a="gold" data-${kind}="${o.id}" data-d="1" aria-label="Give ${who} 1 gold">+</button></div>`
    : `<div class="gold-ro"><span class="coin"></span><b>${n.toLocaleString('en-US')}</b></div>`}</div>`;
}
N.goldHtml = goldHtml;
/* Debts (Jake 2026-12-08): like Gold, but a card can owe several, each to another character (a PC or an NPC card).
   o.debts = [{id, n:gold owed, to:card id}]. The GM adds, changes and removes them; everyone else only reads them,
   and a player can open the card owed only when they know who that is */
N.debtTo = (id, v) => { const g = G(), gm = isGM(v), c = g.chars[id], n = !c && g.npcs.find(x => x.id === id);
  if (gm) return c ? {name:c.name || pn(c), ok:true} : n ? {name:n.name, ok:true} : null;
  if (c && c.built) return {name:c.name, ok:true}; const k = (g.known || {})[id]; return k && k.name ? {name:k.name, ok:true} : id ? {name:'Someone you don’t know', ok:false} : null; };
N.debtsHtml = (o, kind, edit, v) => {
  const ds = Array.isArray(o.debts) ? o.debts : [], g = G(), who = esc(o.short || o.name || 'them');
  if (!ds.length && !edit) return '';
  const opts = cur => `<option value="">Owed to…</option><optgroup label="Player characters">${N.pcs().filter(c => c.built && c.id !== o.id).map(c => `<option value="${esc(c.id)}"${cur === c.id ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</optgroup><optgroup label="NPCs">${g.npcs.filter(n => n.id !== o.id).map(n => `<option value="${esc(n.id)}"${cur === n.id ? ' selected' : ''}>${esc(n.name)}</option>`).join('')}</optgroup>`;
  const row = d => { const n = Math.max(0, parseInt(d.n, 10) || 0), t = N.debtTo(d.to, v), at = `data-${kind}="${esc(o.id)}" data-k="${esc(d.id)}"`;
    /* Pay (Jake 2026-12-13): the GM on any card; a player on their own character's debts. A sent payment waits for the GM */
    const mine = kind === 'c' && !isGM(v) && N.charOf(v.role)?.id === o.id, sent = mine && o.debtAsk && o.debtAsk.k === d.id;
    const pay = !n || !t || !(isGM(v) || mine) ? '' : sent ? `<span class="debt-sent">${IC('clock')}Payment sent · waiting for ${esc(N.gmName())}</span>`
      : `<button type="button" class="btn sm gold debt-pay" data-a="debtPay" ${at} title="Pay ${n.toLocaleString('en-US')} gold to ${esc(t.name)}">${IC('coins')}Pay</button>`;
    if (edit) return `<div class="debt ed"><div class="gold-ed"><button type="button" data-a="debt" ${at} data-d="-1" aria-label="Lower this debt by 1" ${n < 1 ? 'disabled' : ''}>−</button><input class="inp" id="debt-${esc(d.id)}" data-i="debtN" ${at} value="${n}" inputmode="numeric" pattern="[0-9]*" enterkeyhint="done" autocomplete="off" aria-label="Gold owed"><button type="button" data-a="debt" ${at} data-d="1" aria-label="Raise this debt by 1">+</button></div>
      <select class="inp debt-to" data-i="debtTo" ${at} aria-label="Who ${who} owes">${opts(d.to)}</select>${t ? `<button type="button" class="ibtn sm" data-a="avSheet" data-v="${esc(d.to)}" aria-label="Open ${esc(t.name)}’s card" title="Open ${esc(t.name)}’s card">${IC('right')}</button>` : '<span class="ibtn sm debt-sp" aria-hidden="true"></span>'}${pay}<button type="button" class="ibtn sm" data-a="debtDel" ${at} aria-label="Remove this debt" title="Remove this debt">${IC('trash')}</button></div>`;
    return `<div class="debt"><span class="coin"></span><b>${n.toLocaleString('en-US')}</b><span class="debt-w">to</span>${t ? (t.ok ? `<button type="button" class="debt-link" data-a="avSheet" data-v="${esc(d.to)}">${esc(t.name)}</button>` : `<span class="debt-who">${esc(t.name)}</span>`) : '<span class="debt-who muted">nobody named yet</span>'}${pay}</div>`; };
  return `<div class="debtf"><span class="eyebrow">Debts${ds.length > 1 ? ` · ${ds.reduce((a, d) => a + (parseInt(d.n, 10) || 0), 0).toLocaleString('en-US')} gold in all` : ''}</span>${ds.map(row).join('')}${edit ? `<button type="button" class="btn sm ghost debt-add" data-a="debtAdd" data-${kind}="${esc(o.id)}">${IC('plus')}Add a debt</button>` : ''}</div>`;
};
/* the GM's Transfer button next to Gold and Fate points: opens the Transfer sheet with this card as the giver */
N.xferBtn = (kind, id, k) => `<button type="button" class="btn sm ghost xfer-btn" data-a="xfer" data-v="${kind}:${esc(id)}"${k ? ` data-k="${k}"` : ''} title="Give gold or fate points to another character">${IC('swap')}Transfer</button>`;
N.coinsHtml = coinsHtml; N.rRoll = rRoll; N.resCard = resCard;
/* Jack (Dec 5): fate points and gold sit small at the top right of the quick card, stacked, each with its own token
   (.fpt = a fate point, .gct = a gold coin) so the two never look alike in any style */
function heroRes(c){
  const n = Math.max(c.fp, c.refresh), gold = Math.max(0, parseInt(c.gold, 10) || 0);
  return `<span class="hq-res">
      <span class="hq-fp" title="Fate points ${c.fp}, refresh ${c.refresh}" aria-label="Fate points ${c.fp}, refresh ${c.refresh}">${Array.from({length:n}, (_,i) => `<i class="fpt${i<c.fp?'':' off'}"></i>`).join('')}</span>
      <span class="hq-gold" title="Gold" aria-label="Gold ${gold}"><i class="gct"></i><b>${gold.toLocaleString('en-US')}</b></span>
    </span>`;
}
function heroQuick(v){
  const g = G(), c = N.charOf(v.role);
  if (!c.built) return `<div class="gs"><div class="quiet"><div class="art"></div><p>${esc(N.gmName())} hasn’t made your character card yet. It shows up here as soon as it’s ready.</p></div></div>`;
  const top = Object.entries(c.skills).sort((a,b)=>b[1]-a[1]).slice(0,6);
  return `<div class="gs">
    <div class="hero-top">${N.av(c,58)}<span><b>${esc(c.name)}</b></span>${heroRes(c)}</div>
    <section class="gs-sec"><div class="gs-h"><h3>Aspects</h3></div><div class="icards">${N.pcAspects(c).map((a,i)=>`<span class="icard nk" style="--rot:${[-.8,.7,-.4][i%3]}deg"><span>${N.emoText(N.linkText(a))}</span></span>`).join('')}</div></section>
    <section class="gs-sec"><div class="gs-h"><h3>Top skills</h3></div><div class="quick-sk">${top.map(([n,x])=>`<span>${esc(n)}<i>${sgn(x)}</i></span>`).join('')}</div></section>
    <section class="gs-sec"><div class="gs-h"><h3>Stress</h3></div>
      <div class="pcrow" style="grid-template-columns:auto 1fr"><div class="tracks" style="grid-column:1/-1"><span>Phys</span><div class="boxes">${c.stressV.phys.map((x,i)=>`<span class="sbox${c.stress.phys[i]?' on':''}">${x}</span>`).join('')}</div><span>Mind</span><div class="boxes">${c.stressV.ment.map((x,i)=>`<span class="sbox${c.stress.ment[i]?' on':''}">${x}</span>`).join('')}</div></div></div>
    </section>
    <section class="gs-sec"><div class="gs-h"><h3>Consequences</h3></div><div class="cq-list">${N.consSlots(c.skills).map(sl => N.cqChip(Object.assign({v:(c.cons || {})[sl.k] || '', st:N.conSt(c, sl.k), kd:sl.only ? '' : N.conKind(c, sl.k)}, sl))).join('')}</div></section>
    <button type="button" class="btn block" data-a="tab" data-v="hero">${IC('hero')}Open my full card</button>
  </div>`;
}
N.gmScreen = gmScreen; N.heroQuick = heroQuick; N.meBtn = meBtn; N.sideBtn = sideBtn; N.fightSeg = fightSeg; N.chatView = chatView; N.fightAvail = fightAvail;

/* ================= popovers ================= */
/* GIFs: search GIPHY (once the GM has saved a key) or paste a link to any GIF */
function gifPane(v){
  const ui = v.ui, key = G().gifKey, res = ui.gifRes || [];
  const search = key ? `<div class="pop-find">${IC('search')}<input class="inp" id="gq-${v.id}" data-i="gifQ" placeholder="Search GIFs" value="${esc(ui.gifQ || '')}" autocomplete="off" enterkeyhint="search"></div>
    <div class="gif-grid">${ui.gifErr ? `<p class="muted gif-msg">${esc(ui.gifErr)}</p>` : !res.length ? `<p class="muted gif-msg">${ui.gifBusy ? 'Looking…' : 'Nothing found.'}</p>` : res.map((r, i) => `<button type="button" class="gifb" data-a="gifSend" data-i="${i}" aria-label="${esc(r.t || 'GIF')}"><img src="${esc(!N.gfx().gifs && r.s || r.p)}" alt="" loading="lazy" style="aspect-ratio:${r.w}/${r.h}"></button>`).join('')}</div>
    <p class="gif-by">Powered by GIPHY</p>`
    : `<div class="note" style="margin:4px 2px 8px">${IC('info')}${isGM(v) ? 'GIF search needs a free GIPHY key. Add it in GM tools &gt; Emoji and GIFs.' : `GIF search isn’t switched on yet. ${esc(N.gmName())} can turn it on.`} Pasting a link works already.</div>`;
  return `${search}<div class="gif-link"><input class="inp" id="gl-${v.id}" data-i="gifUrl" placeholder="…or paste a GIF link" value="${esc(ui.gifUrl || '')}" autocomplete="off" inputmode="url"><button type="button" class="btn sm primary" data-a="gifLink" ${N.gifLinkOk(ui.gifUrl) ? '' : 'disabled'}>Send</button></div>`;
}
function emoGrid(v, attrs, mine){
  const cus = G().emoji || [];
  const b = (e, label) => `<button type="button" class="emo${mine.includes(e)?' me':''}" ${attrs(e)} aria-label="${esc(label || e)}">${N.emj(e)}</button>`;
  return `<div class="emo-grid">${cus.length ? `<div class="lbl">Norne</div>${cus.map(x => b(':' + x.n + ':', x.n)).join('')}<div class="lbl">Emoji</div>` : ''}${N.EMO_ALL.map(e => b(e)).join('')}</div>${isGM(v) ? `<button type="button" class="opt" data-a="sheet" data-v="emoji">${IC('plus')}<span>${cus.length ? 'Manage custom emoji' : 'Add custom emoji'}</span></button>` : ''}`;
}
/* how to format text: what you type, and what it looks like */
function fmtGuide(chat){
  const e0 = G().emoji?.[0];
  const rows = N.FMT_GUIDE.filter(r => chat || !r[3]).map(([t, l, ex]) => {
    const look = t === ':name:' ? (e0 ? N.emj(':' + e0.n + ':') + `<small>:${esc(e0.n)}:</small>` : '<small>Your table’s own emoji</small>') : N.blocks(ex || t);
    return `<div class="fg-r"><code>${esc(t)}</code><span class="fg-l">${chat ? l.replace(', chat only', '') : l}</span><span class="fg-x">${look}</span></div>`;
  }).join('');
  /* the GM's narrator can move the scene to a map place */
  const move = chat && G().role === 'gm' ? `<div class="fg-r"><code>{{Little Eundir, Prince City}}</code><span class="fg-l">Narrator only: moves the scene's map location there. Add the city after a comma when two places share a name.</span><span class="fg-x">Little Eundir</span></div><div class="fg-r"><code>You see an &lt;&lt;Elderly goblin&gt;&gt;</code><span class="fg-l">Narrator only: adds them to the scene as a one-off NPC (or their NPC card, if they have one).</span><span class="fg-x">You see an elderly goblin</span></div><div class="fg-r"><code>You walk to the [[general store]]</code><span class="fg-l">Narrator only: the scene's location line changes to General store (the map pin stays where it is).</span><span class="fg-x">You walk to the general store</span></div><div class="fg-r"><code>$$Wind knocked out, Xira; 1$$</code><span class="fg-l">Narrator only: adds a situation aspect to the scene. After a comma, the name of someone in the scene puts it on them. After a semicolon, how many free invokes it has.</span><span class="fg-x">"Wind knocked out"</span></div><div class="fg-r"><code>$$Wind knocked out, Xira!; 1$$</code><span class="fg-l">Narrator only: a ! right after the name puts the situation aspect on their character sheet (or NPC card) instead of the scene.</span><span class="fg-x">"Wind knocked out"</span></div><div class="fg-r"><code>finds a ^^sapphire throne, Egrot^^ mushroom</code><span class="fg-l">Narrator only: gives the item to that character or NPC. It comes from your item catalog when the name matches, or as a new plain item.</span><span class="fg-x">finds a sapphire throne mushroom</span></div><div class="fg-r"><code>hands you ^^+1 coins, Xira Moonwood^^</code><span class="fg-l">Narrator only: gold up or down (coins), or Fate points with Fate, like ^^-1 Fate, Xira Moonwood^^.</span><span class="fg-x">hands you 1 gold</span></div><div class="fg-r"><code>it is now ##evening##</code><span class="fg-l">Narrator only: sets the scene's time of day (Dawn, Morning, Midday, Evening, Night...).</span><span class="fg-x">it is now evening</span></div><div class="fg-r"><code>you are --hitting the road--</code><span class="fg-l">Narrator only: renames the scene, each word starting with a capital (Hitting The Road).</span><span class="fg-x">you are hitting the road</span></div><div class="fg-r"><code>--New friends--~ You walk in</code><span class="fg-l">Narrator only: a ~ right after any of these marks does its job without showing it in the line. A line of only hidden marks sends no message.</span><span class="fg-x">You walk in</span></div>` : '';
  return `<div class="fguide"><p>Type the marks around your words. ${chat ? 'Works in every chat.' : 'Works in wiki entries, the news and character cards.'}</p>${rows}${move}</div>`;
}
function popHtml(v){
  const p = v.ui.pop, g = G();
  const pos = `left:${p.x}px;${p.up ? `bottom:${p.y}px` : `top:${p.y}px`}`;
  if (p.type === 'voice') {
    const gm = isGM(v);
    let opts = '';
    if (gm) {
      /* a chat whose scene names its NPCs lists only them (and the fight's NPCs); everyone else is one tap or a search away */
      const vch = v.ui.ch === 'gm' ? 'table' : v.ui.ch, vf = N.voicesFor(vch, v.ui.voice), vq = (v.ui.voiceQ || '').trim().toLowerCase();
      const all = ['Narrator', ...vf.here, ...(vf.rest || [])];
      const one = n => { const npc = N.npcByName(n); const sel = v.ui.mode==='rp' && v.ui.voice===n; return `<button type="button" class="opt" data-a="voice" data-v="${esc(n)}" aria-selected="${sel}">${n==='Narrator'?N.narrAv(30):N.av({name:n,portrait:npc ? N.npcFace(n, v.ui.ch) : null,color:'var(--c-npc)'},30)}<span>${esc(n)}<small>${n==='Narrator'?'Story text, shown as the book':!npc && N.extraByName(vch, n)?'One-off, only in this scene':esc(N.npcSub(npc))}</small></span>${sel?`<span class="ck">${IC('check')}</span>`:''}</button>`; };
      if (all.length > 5) opts += `<div class="pop-find">${IC('search')}<input class="inp" id="vq-${v.id}" data-i="voiceQ" placeholder="Find a voice" value="${esc(v.ui.voiceQ || '')}" autocomplete="off"></div>`;
      if (vq) opts += `<div class="lbl">In character</div>` + all.filter(n => n.toLowerCase().includes(vq)).map(one).join('');
      else if (!vf.rest) opts += `<div class="lbl">In character</div>` + all.map(one).join('');
      else opts += `<div class="lbl">In this scene</div>` + ['Narrator', ...vf.here].map(one).join('')
        + (vf.rest.length ? (v.ui.voiceAll ? `<div class="lbl">Everyone else</div>` + vf.rest.map(one).join('') + `<button type="button" class="opt more" data-a="voiceAll"><span class="av" style="--s:30px;--c:var(--line-3);box-shadow:none;background:var(--sunk);color:var(--ink-3)">${IC('undo').replace('<svg','<svg style="width:15px;height:15px"')}</span><span>Only this scene</span></button>`
          : `<button type="button" class="opt more" data-a="voiceAll"><span class="av" style="--s:30px;--c:var(--line-3);box-shadow:none;background:var(--sunk);color:var(--ink-3)">${IC('users').replace('<svg','<svg style="width:15px;height:15px"')}</span><span>Everyone else<small>${vf.rest.length} more NPC${vf.rest.length > 1 ? 's' : ''} not in this scene</small></span></button>`) : '');
      opts += `<button type="button" class="opt" data-a="newVoice"><span class="av" style="--s:30px;--c:var(--line-3);box-shadow:none;background:var(--sunk);color:var(--ink-3)">${IC('plus').replace('<svg','<svg style="width:15px;height:15px"')}</span><span>New NPC voice</span></button>`;
    } else {
      const c = N.charOf(v.role), sel = v.ui.mode === 'rp', l = N.pcLooks(c), pa = c.built ? N.pcAs(c) : {name:c.short, pic:null};
      /* a PC with aliases or other pictures (Jake, Nov 25): pick the name and the picture the next lines go out with */
      if (l.names.length > 1 || l.pics.length > 1) {
        opts += `<div class="lbl">Speak in character as</div>` + l.names.map(n => { const on = sel && n === pa.name; return `<button type="button" class="opt" data-a="pcAs" data-k="n" data-v="${esc(n)}" aria-selected="${on}">${N.av({name:n,portrait:pa.pic,color:c.color},30)}<span>${esc(n)}<small>${n === c.short ? 'Their own name' : 'An alias'}</small></span>${on?`<span class="ck">${IC('check')}</span>`:''}</button>`; }).join('');
        if (l.pics.length > 1) opts += `<div class="lbl">With the picture</div><div class="pcas-pics" role="group" aria-label="Picture to speak with">${l.pics.map((p, i) => `<button type="button" data-a="pcAs" data-k="p" data-v="${i}" aria-pressed="${p === pa.pic}" aria-label="${i ? 'Picture ' + (i + 1) : 'Main portrait'}">${N.av({name:pa.name,portrait:p,color:c.color},40)}</button>`).join('')}</div>`;
      } else opts += `<button type="button" class="opt" data-a="voice" data-v="__me" aria-selected="${sel}">${N.av({name:c.short,portrait:c.built?c.portrait:null,color:c.color},30)}<span>As ${esc(c.short)}<small>In character</small></span>${sel?`<span class="ck">${IC('check')}</span>`:''}</button>`;
    }
    opts += `<div class="sep"></div><button type="button" class="opt" data-a="voice" data-v="__ooc" aria-selected="${v.ui.mode==='ooc'}"><span class="av" style="--s:30px;--c:var(--line-3);box-shadow:none;background:var(--accent-soft);color:var(--ink-2)">${IC('chatL').replace('<svg','<svg style="width:15px;height:15px"')}</span><span>Meta<small>Questions and table talk</small></span>${v.ui.mode==='ooc'?`<span class="ck">${IC('check')}</span>`:''}</button>`;
    return `<div class="pop" style="${pos}" role="listbox" aria-label="Speak as">${opts}</div>`;
  }
  if (p.type === 'msg') {
    const m = g.msgs.find(x => x.id === p.mid); if (!m) return '';
    const social = N.msgSocial(m), mine = (m.rx || {})[v.role] || [];
    const quick = social ? `<div class="emo-quick">${N.EMO_QUICK.map(e => `<button type="button" class="emo${mine.includes(e)?' me':''}" data-a="react" data-id="${m.id}" data-v="${e}" aria-label="React ${e}">${e}</button>`).join('')}<button type="button" class="emo more" data-a="emoMore" aria-label="More emoji" aria-expanded="${!!p.all}">${IC(p.all ? 'minus' : 'plus')}</button></div>${p.all ? emoGrid(v, e => `data-a="react" data-id="${m.id}" data-v="${esc(e)}"`, mine) : ''}` : '';
    const by = {}; for (const [who, l] of Object.entries(m.rx || {})) for (const e of l || []) (by[e] = by[e] || []).push(N.metaOnly(m.ch) ? N.metaName(who) : N.personObj(who).name);
    const whoRx = Object.keys(by).length ? `<div class="rxwho">${Object.entries(by).map(([e, w]) => `<span>${N.emj(e)} ${esc(w.join(', '))}</span>`).join('')}</div>` : '';
    return `<div class="pop msgpop${p.all?' wide':''}" style="${pos}" role="menu" aria-label="Message">${quick}${whoRx}${social ? `<button type="button" class="opt" role="menuitem" data-a="reply" data-v="${m.id}">${IC('reply')}<span>Reply</span></button>` : ''}${N.msgCopyText(m) ? `<button type="button" class="opt" role="menuitem" data-a="copyMsg" data-v="${m.id}">${IC('copy')}<span>${m.kind === 'gif' ? 'Copy GIF link' : 'Copy text'}</span></button>` : ''}${isGM(v) || N.canEdit(v, m) || N.canDel(v, m) ? `${social ? '<div class="sep"></div>' : ''}${N.canEdit(v, m) ? `<button type="button" class="opt" role="menuitem" data-a="msgEdit" data-v="${m.id}">${IC('pen')}<span>Edit message</span></button>` : ''}${isGM(v) && m.kind === 'roll' ? `<button type="button" class="opt" role="menuitem" data-a="rnOpen" data-v="${m.id}">${IC('lock')}<span>${(g.rnotes || {})[m.id] ? 'Edit GM note' : 'Add GM note'}</span></button>` : ''}${N.canDel(v, m) ? `<button type="button" class="opt danger" role="menuitem" data-a="sheet" data-v="msgDel" data-c="${m.id}">${IC('trash')}<span>Delete message</span></button>` : ''}` : ''}</div>`;
  }
  /* the composer's emoji button: puts the emoji into what you're typing */
  if (p.type === 'emo') {
    const gif = v.ui.emoTab === 'gif', aa = v.ui.emoTab === 'fmt';
    const tabs = `<div class="seg emo-tabs" role="tablist"><button type="button" role="tab" data-a="emoTab" data-v="emo" aria-pressed="${!gif && !aa}">${IC('smile')}Emoji</button><button type="button" role="tab" data-a="emoTab" data-v="gif" aria-pressed="${gif}"><b class="gifw">GIF</b>GIFs</button><button type="button" role="tab" data-a="emoTab" data-v="fmt" aria-pressed="${aa}"><b class="gifw aaw">Aa</b>Format</button></div>`;
    return `<div class="pop msgpop wide${gif ? ' gifpop' : ''}" style="${pos}" role="dialog" aria-label="${gif ? 'GIFs' : aa ? 'Formatting' : 'Emoji'}">${tabs}${gif ? gifPane(v) : aa ? fmtGuide(true) : emoGrid(v, e => `data-a="emoIns" data-v="${esc(e)}"`, [])}</div>`;
  }
  /* the formatting guide over a form (wiki, news, cards): no quotes or lists there, those have their own rules */
  if (p.type === 'fmtg') return `<div class="pop msgpop wide" style="${pos}" role="dialog" aria-label="Formatting">${fmtGuide(false)}</div>`;
  /* the emoji button over a form: puts the emoji into the box typed in last */
  if (p.type === 'emof') return `<div class="pop msgpop wide" style="${pos}" role="dialog" aria-label="Emoji">${emoGrid(v, e => `data-a="emoField" data-v="${esc(e)}"`, [])}</div>`;
  /* the GM's Insert link over a form: a character, an NPC or a wiki entry goes in where they were typing (as N.linkTok) */
  if (p.type === 'linkf' || p.type === 'wlAdd') {
    const q = (v.ui.linkQ || '').trim().toLowerCase(), hit = t => !q || String(t || '').toLowerCase().includes(q), cap = q ? 20 : 6;
    const tile = ic => `<span class="av sq" style="--s:36px;box-shadow:none;background:var(--accent-soft);color:var(--gold-tx)">${IC(ic).replace('<svg','<svg style="width:18px;height:18px"')}</span>`;
    const more = (n, l) => n > cap ? `<p class="muted" style="margin:2px 10px 8px;font:600 12.5px/1.4 var(--f-ui)">${n - cap} more ${l}. Type to find them.</p>` : '';
    const ents = g.wiki.filter(e => hit(e.title) || (q && hit(e.cat))), wl = p.type === 'wlAdd' ? (g.wlinks || {})[p.card] || [] : null;
    const went = e => wl ? `<button type="button" class="opt" role="option" data-a="wlTog" data-c="${esc(p.card)}" data-v="${e.id}" aria-selected="${wl.includes(e.id)}">${tile(N.catIcon(e.cat))}<span>${esc(e.title)}<small>${esc(e.cat)}${audTag(e, 'wiki')}</small></span>${wl.includes(e.id) ? `<span class="ck">${IC('check')}</span>` : ''}</button>`
      : `<button type="button" class="opt" data-a="emoField" data-v="${esc(N.linkTok('wiki', e.id, e.title))}">${tile(N.catIcon(e.cat))}<span>${esc(e.title)}<small>${esc(e.cat)}${audTag(e, 'wiki')}</small></span></button>`;
    const wiki = `<div class="lbl">Wiki entries</div>${ents.slice(0, cap).map(went).join('') || `<p class="muted" style="margin:2px 10px 8px;font:600 12.5px/1.4 var(--f-ui)">No entry by that name.</p>`}${more(ents.length, 'entries')}`;
    const find = `<div class="pop-find">${IC('search')}<input class="inp" id="lkq-${v.id}" data-i="linkQ" placeholder="${wl ? 'Find a wiki entry' : 'Find a character or entry'}" value="${esc(v.ui.linkQ || '')}" autocomplete="off" enterkeyhint="search"></div>`;
    if (wl) return `<div class="pop charpop" style="${pos}" role="listbox" aria-label="Link a wiki page">${find}${wiki}</div>`;
    const pcs = N.pcs().filter(c => c.built && hit(c.name + ' ' + c.short)), npcs = g.npcs.filter(n => hit(n.name));
    const crow = (k, c, sub) => `<button type="button" class="opt" data-a="emoField" data-v="${esc(N.linkTok(k, c.id, k === 'pc' ? c.short || c.name : c.name))}">${N.av(k === 'pc' ? c : {name:c.name, portrait:c.portrait, color:'var(--c-npc)'}, 36)}<span>${esc(c.name)}<small>${esc(sub)}</small></span></button>`;
    const people = `${pcs.length ? `<div class="lbl">Characters</div>${pcs.map(c => crow('pc', c, 'Played by ' + (g.P[c.player]?.name || 'a former player'))).join('')}` : ''}<div class="lbl">NPCs</div>${npcs.slice(0, cap).map(n => crow('npc', n, [N.npcSub(n), N.nd.of(n) ? N.nd.name(n.dir) : ''].filter(Boolean).join(' · ') || 'NPC')).join('') || `<p class="muted" style="margin:2px 10px 8px;font:600 12.5px/1.4 var(--f-ui)">No NPC by that name.</p>`}${more(npcs.length, 'NPCs')}`;
    const tip = `<p class="muted" style="margin:2px 10px 6px;font:600 12.5px/1.4 var(--f-ui)">Players can follow it only to what they can see; anyone else reads the plain name.</p>`;
    return `<div class="pop charpop" style="${pos}" role="dialog" aria-label="Insert link">${find}${tip}${v.ui.sheet === 'wEdit' ? people + wiki : wiki + people}</div>`;
  }
  if (p.type === 'paneA' || p.type === 'paneB') {
    /* a side panel's picker: every page it can show; picking the one the other panel shows swaps the two */
    const mode = v._paneMode || 'rp', slot = p.type === 'paneA' ? 0 : 1, picks = panePicks(v, mode);
    const row = ([id, l, ic]) => `<button type="button" class="opt" role="menuitemradio" aria-checked="${picks[slot] === id}" data-a="panePick" data-v="${slot}:${id}"><span class="av" style="--s:30px;box-shadow:none;background:var(--accent-soft);color:var(--gold-tx)">${IC(ic).replace('<svg','<svg style="width:16px;height:16px"')}</span><span>${esc(l)}${picks[1 - slot] === id ? `<small>Swaps with the ${slot ? 'top' : 'bottom'} panel</small>` : ''}</span>${picks[slot] === id ? `<span class="ck">${IC('check')}</span>` : ''}</button>`;
    return `<div class="pop pane-pop" style="${pos}" role="menu" aria-label="Show in the ${slot ? 'bottom' : 'top'} panel"><div class="lbl">Show in the ${slot ? 'bottom' : 'top'} panel</div>${paneOpts(v, mode).map(row).join('')}</div>`;
  }
  if (p.type === 'wAs') {
    /* World > Preview as: pick the player whose view of the wiki to see; each row says whether they can read the open entry */
    const e = g.wiki.find(x => x.id === v.ui.wikiSel), cur = v.ui.wikiAs;
    const row = st => { const c = N.charOf(st), pl = g.P[st]?.name || 'A player', ok = !e || N.audSeats(e, 'wiki').includes(st);
      return `<button type="button" class="opt" role="menuitemradio" aria-checked="${cur === st}" data-a="wAs" data-v="${st}">${N.av(c ? {name:c.name, portrait:c.portrait, color:c.color} : {name:pl}, 30)}<span>${esc(c?.name || pl)}<small>${c ? esc(pl) + ' · ' : ''}${e ? (ok ? 'Can read this entry' : 'Can’t read this entry') : ''}</small></span>${cur === st ? `<span class="ck">${IC('check')}</span>` : ''}</button>`; };
    const seats = N.seats();
    return `<div class="pop" style="${pos}" role="menu" aria-label="Preview the wiki as"><div class="lbl">Preview the wiki as</div>${seats.map(row).join('') || '<p class="muted" style="margin:6px 10px 8px;font:600 13px/1.4 var(--f-ui)">No players yet.</p>'}${cur ? `<div class="sep"></div><button type="button" class="opt" data-a="wAs" data-v=""><span class="av" style="--s:30px;box-shadow:none;background:var(--sunk);color:var(--ink-3)">${IC('x').replace('<svg','<svg style="width:15px;height:15px"')}</span><span>Stop previewing<small>Back to the GM’s view</small></span></button>` : ''}</div>`;
  }
  if (p.type === 'wlock') {
    /* a tapped link to an entry this reader can't open */
    return `<div class="pop lockpop" style="${pos}" role="dialog" aria-label="Outside your knowledge"><div class="lk-h">${IC('lockD')}<b>${esc(p.lab || 'This entry')}</b></div><p>Outside your knowledge.</p>${isGM(v) ? `<p class="fine">${N.seeAs || v.ui.wikiAs ? 'The player sees an “Ask GM for Lore check” button here.' : ''}</p>`
      : p.sent ? `<p class="lk-sent">${IC('check')}Asked ${esc(N.gmName())} for a Lore check.</p>` : `<button type="button" class="btn sm primary lk-ask" data-a="loreAsk">${IC('scroll')}Ask GM for Lore check</button>`}</div>`;
  }
  if (p.type === 'wnew') {
    const row = (a, ic, l, sub, x='') => `<button type="button" class="opt" data-a="${a}" ${x}><span class="av" style="--s:30px;box-shadow:none;background:var(--accent-soft);color:var(--gold-tx)">${IC(ic).replace('<svg','<svg style="width:16px;height:16px"')}</span><span>${l}<small>${sub}</small></span></button>`;
    return `<div class="pop" style="${pos}" role="menu" aria-label="New">${row('wNew', 'quill', 'Wiki entry', 'A person, place or rule')}${row('writeNews', 'newsL', 'News edition', 'Players get a ping')}<div class="sep"></div>${row('sheet', 'gear', 'Categories', 'Rename, reorder, icons', 'data-v="wCats"')}</div>`;
  }
  if (p.type === 'chars') {
    /* the Character tab's dropdown: you, then every revealed character; a search box once the list gets long */
    const list = heroList(v), mine = N.charOf(v.role), q = (v.ui.charQ || '').trim().toLowerCase();
    const selId = v.ui.charSel && g.known?.[v.ui.charSel]?.name ? v.ui.charSel : mine?.id;
    /* Jake: players filter who they know by Met / Heard of, or by folders of their own (kept in their private notebook) */
    const kd = N.pn && N.pn.on(v) ? N.pn.kd(v.role) : {dirs:[], of:{}}, dirOf = c => kd.dirs.some(d => d.id === kd.of[c.id]) ? kd.of[c.id] : '';
    const all = list.filter(c => !c.me), cf = v.ui.charF || '', fd = cf.startsWith('d:') && kd.dirs.find(d => 'd:' + d.id === cf);
    const keep = c => !cf || (fd ? dirOf(c) === fd.id : cf.startsWith('d:') ? true : cf === 'none' ? !c.met : cf === 'one' ? !c.minion : cf === 'min' ? c.minion : c.met === cf);
    const me = list.filter(c => c.me), others = all.filter(keep), hit = others.filter(c => !q || c.b.toLowerCase().includes(q));
    const fchip = (k, l, n, ic) => `<button type="button" class="cchip" data-a="charF" data-v="${esc(k)}" aria-pressed="${cf === k || (!k && !cf)}">${ic ? IC(ic) : ''}${esc(l)} <small>${n}</small></button>`;
    const filt = all.length > 1 || kd.dirs.length ? `<div class="chips charf" role="group" aria-label="Show">${fchip('', 'All', all.length)}${all.some(c => c.met === 'met') || cf === 'met' ? fchip('met', 'Met', all.filter(c => c.met === 'met').length, 'hand') : ''}${all.some(c => c.met === 'heard') || cf === 'heard' ? fchip('heard', 'Heard of', all.filter(c => c.met === 'heard').length, 'chat') : ''}${all.some(c => c.minion) || cf === 'min' || cf === 'one' ? fchip('one', 'Individuals', all.filter(c => !c.minion).length, 'user') + fchip('min', 'Minions', all.filter(c => c.minion).length, 'users') : ''}${kd.dirs.map(d => fchip('d:' + d.id, d.name, all.filter(c => dirOf(c) === d.id).length, 'folder')).join('')}${N.pn && N.pn.on(v) ? `<button type="button" class="cchip" data-a="sheet" data-v="kdirs">${IC(kd.dirs.length ? 'gear' : 'plus')}${kd.dirs.length ? 'Folders' : 'Folder'}</button>` : ''}</div>` : '';
    const row = c => `<button type="button" class="opt" role="option" data-a="charSel" data-v="${esc(c.id)}" aria-selected="${c.id === selId}">${N.av(c.av, 36)}<span style="min-width:0">${esc(c.me ? c.av.name : c.b)}${c.dead ? N.deadTag(1) : ''}<small>${c.me ? 'You · ' + c.sm : c.sm}</small></span>${c.id === selId ? `<span class="ck">${IC('check')}</span>` : ''}</button>`;
    const find = all.length > 6 ? `<div class="pop-find">${IC('search')}<input class="inp" id="chq-${v.id}" data-i="charQ" placeholder="Find a character" value="${esc(v.ui.charQ || '')}" autocomplete="off" enterkeyhint="search"></div>` : '';
    return `<div class="pop charpop" style="${pos}" role="listbox" aria-label="Characters">${me.map(row).join('')}${me.length && others.length ? '<div class="sep"></div>' : ''}${all.length ? `<div class="lbl">Characters you know</div>${filt}${find}${hit.map(row).join('') || `<p class="muted" style="margin:6px 10px 8px;font:600 13px/1.4 var(--f-ui)">${q ? 'No one by that name.' : fd ? 'No one in this folder yet. Open a character and pick this folder on their card.' : 'No one here yet.'}</p>`}` : ''}</div>`;
  }
  if (p.type === 'maps') {
    /* maps sit in folders; the dropdown opens one folder at a time, players only see folders that hold a map they can see */
    const gm = isGM(v), see = m => gm || m.vis !== false, here = N.dirById(v.ui.mapDir) ? v.ui.mapDir : null;
    const dirs = N.dirKids(here).map(d => [d, N.dirCount(d.id, see)]).filter(([, n]) => gm || n);
    const maps = g.maps.filter(m => see(m) && N.mapDirOf(m) === here).map((m, i) => [m, i]).sort((a, b) => N.mapLvlRank(a[0]) - N.mapLvlRank(b[0]) || a[1] - b[1]).map(a => a[0]);
    const tile = (ic, x = '') => `<span class="av sq" style="--s:40px;box-shadow:none;background:var(--accent-soft);color:var(--gold-tx)${x}">${IC(ic).replace('<svg','<svg style="width:20px;height:20px"')}</span>`;
    const up = here ? N.dirById(here).in : null, path = N.dirPath(here);
    const head = here ? `<div class="mdhead"><button type="button" class="opt" data-a="mapDirGo" data-v="${esc(N.dirById(up) ? up : '')}" aria-label="Back to ${esc(N.dirById(up)?.name || 'all maps')}">${IC('left')}<span><small>${esc(['All maps', ...path.slice(0, -1).map(d => d.name)].join(' › '))}</small>${esc(path[path.length - 1].name)}</span></button>${gm ? `<button type="button" class="ibtn sm" data-a="mdOpen" data-v="${esc(here)}" aria-label="Rename, move or delete this folder" title="Folder settings">${IC('pen')}</button>` : ''}</div><div class="sep"></div>` : '';
    const dirRow = ([d, n]) => `<button type="button" class="opt" data-a="mapDirGo" data-v="${esc(d.id)}">${tile('folder')}<span>${esc(d.name)}<small>${n} ${n === 1 ? 'map' : 'maps'}${gm && N.dirKids(d.id).length ? ` · ${N.dirKids(d.id).length} ${N.dirKids(d.id).length === 1 ? 'folder' : 'folders'}` : ''}</small></span><span class="ck" style="color:var(--ink-3)">${IC('right')}</span></button>`;
    const mapRow = m => `<button type="button" class="opt" data-a="mapGo" data-v="${m.id}" aria-selected="${N.curMap(v)?.id===m.id}"><span class="av sq" style="--s:40px;box-shadow:none;background:${N.mapThumb(m.src)?`url(${N.mapThumb(m.src)}) center/cover`:'var(--sunk)'}"></span><span>${esc(m.name)}${m.def ? ` <span class="tag" style="height:16px" title="Players open the Maps tab here">Default</span>` : ''}<small>${N.mapLvlName(m) ? esc(N.mapLvlName(m)) + ' · ' : ''}${m.pins.filter(p=>p.type!=='party'&&(gm||p.vis)).length} places${gm&&N.audOf(m,'map')!=='*'?' · '+esc(N.audOf(m,'map')==='gm'?'hidden from players':N.audLabel(m,'map')):''}</small></span>${N.curMap(v)===m?`<span class="ck">${IC('check')}</span>`:''}</button>`;
    const empty = !dirs.length && !maps.length ? `<p class="muted" style="margin:6px 10px 8px;font:600 13px/1.4 var(--f-ui)">${gm ? 'This folder is empty. Move a map in from its settings while editing the map.' : 'No maps here yet.'}</p>` : '';
    return `<div class="pop mapspop" style="${pos}" role="listbox" aria-label="Maps">${head}${dirs.map(dirRow).join('')}${maps.map(mapRow).join('')}${empty}
      ${gm?`<div class="sep"></div><button type="button" class="opt" data-a="mdOpen" data-in="${esc(here || '')}">${tile('folder', ';background:transparent;box-shadow:inset 0 0 0 1.5px var(--line-2);color:var(--ink-3)')}<span>New folder${here ? ' here' : ''}</span></button><button type="button" class="opt" data-a="mapUpload"><span class="av sq" style="--s:40px;box-shadow:inset 0 0 0 1.5px var(--line-2);background:transparent;color:var(--ink-3)">${IC('upload').replace('<svg','<svg style="width:18px;height:18px"')}</span><span>Add a map image${here ? ' here' : ''}</span></button>`:''}</div>`;
  }
  return '';
}

/* ================= map ================= */
function mapPage(v){
  const g = G(), gm = isGM(v), m = N.curMap(v);
  if (!m) return `<div class="mapv"><div class="mapov"><div class="row1">${v.dev==='phone' ? meBtn(v) : ''}<span style="flex:1"></span></div></div>
    <div class="quiet" style="position:absolute;inset:0;align-content:center"><div class="art"></div><p>${gm ? 'No maps yet. Import the lore file to add the atlases, or upload a map picture.' : 'No maps yet. The GM hasn’t shared one.'}</p>
    ${gm ? `<div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap"><button type="button" class="btn primary" data-a="sheet" data-v="import">${IC('upload')}Import lore</button><button type="button" class="btn" data-a="mapUpload">${IC('image')}Upload a map</button></div>` : ''}</div></div>`;
  /* the map with its style's colours painted in (js/mappic.js); until that copy is ready, the picture with a CSS filter */
  const fl = N.mapFl(v, m), flId = fl ? fl.id : '', floors = (m.fl || []).length ? [null, ...m.fl] : null;
  /* the 3D map (js/map3d.js, a switch in Profile) draws the whole world in the picture's place, every map that lies on it
     as one. The bar, the chips and the place card over it stay these. Not another floor, and not while the GM edits */
  const m3 = !fl && !(gm && v.ui.mapEdit) && !!N.map3dShow && N.map3dShow(v, m);
  const bk = m3 ? '' : N.mapBaked(m.src, v.style + '/' + v.theme), src = m3 ? '' : bk || N.imgUrl(m.src);
  const pins = m.pins.filter(p => p.type !== 'party' && (p.fl || '') === flId), shown = m3 ? N.map3dPins(v) : pins;
  const types = ['all', ...Object.keys(N.PINT).filter(t => t !== 'party' && shown.some(p => p.type === t && (gm || p.vis)))];
  if (!types.includes(v.ui.mapType)) v.ui.mapType = 'all';
  const pin = pins.find(p => p.id === v.ui.pinSel);
  const party = g.party.map === m.id && !fl ? g.party : null;
  /* where the scene is: a blinking beacon on each map of the way down (country, city, neighborhood). Tap it for the next map */
  const loc = N.myLoc(gm ? 'gm' : v.role, v.ui.ch), beacons = loc && !fl && !m3 ? N.LOCB.filter(k => loc[k] && loc[k].m === m.id) : [];
  /* Jake: a map with several pictures (floors) steps through them here without leaving the map */
  const edFl = gm && v.ui.mapEdit;
  const flBar = floors ? `<div class="mapfl glass" role="group" aria-label="Pictures of this map"><button type="button" class="ibtn sm" data-a="mapFl" data-d="-1" aria-label="Previous picture">${IC('left')}</button>
    <div class="mapfl-l">${floors.map(f => `<button type="button" class="mapfl-b" data-a="mapFl" data-v="${f ? esc(f.id) : ''}" aria-pressed="${(f ? f.id : '') === flId}">${esc(N.flName(m, f))}</button>`).join('')}</div>
    <button type="button" class="ibtn sm" data-a="mapFl" data-d="1" aria-label="Next picture">${IC('right')}</button>${edFl ? `<button type="button" class="ibtn sm" data-a="sheet" data-v="mapFloor" data-c="${esc(m.id)}" aria-label="Rename or delete this picture" title="Rename or delete this picture">${IC('pen')}</button>` : ''}</div>` : '<span></span>';
  const q = v.ui.mapQ.trim().toLowerCase();
  const match = p => (v.ui.mapType === 'all' || p.type === v.ui.mapType) && (!q || p.label.toLowerCase().includes(q) || (p.sub || '').toLowerCase().includes(q) || (p.note || '').toLowerCase().includes(q));
  return `<div class="mapv" data-map="${m.id}">
    ${m3 ? `<div class="m3dhost" id="m3d-${v.id}" data-m3d="1"></div>${N.map3dReady() ? '' : '<div class="maploading">Loading the map…</div>'}` : `<div class="mapcv" data-mapcv="1"><div class="mapst" style="width:${m.w}px;height:${m.h}px">${src ? `<img${bk ? ' class="baked"' : ''} src="${src}" alt="${esc(m.name)}" width="${m.w}" height="${m.h}" draggable="false">` : ''}
      <div class="pins">${pins.filter(p => (gm || p.vis) && match(p)).map(p => {
        const t = N.PINT[p.type] || N.PINT.note, go = !(gm && v.ui.mapEdit) && N.pinTo(m, p), gm2 = go && g.maps.find(x => x.id === go && (gm || x.vis !== false)), wk = !(gm && v.ui.mapEdit) && N.pinWiki(p, gm); return `<button type="button" class="pin${gm2 || wk?' go':''}${wk?' wk':''}${m.labeled?' dotp':''}${v.ui.pinSel===p.id?' sel':''}${!gm||p.vis?'':N.audOf(p,'pin')==='gm'?' hid':' some'}${p.type==='here'?' here':''}${N.pinCap(p)?' cap':''}" data-pin="${p.id}" style="left:${p.rx*m.w}px;top:${p.ry*m.h}px;--pc:${t.col}" aria-label="${esc(p.label)}${N.pinCap(p) ? ', capital city' : ''}${p.sub ? `, ${esc(p.sub)}` : ''}${gm2 ? `. Open ${esc(gm2.name)}` : ''}${wk ? `. Article: ${esc(wk.title)}` : ''}"${gm2 || wk ? ` title="${gm2 ? `Open ${esc(gm2.name)}` : ''}${gm2 && wk ? ' or read ' : wk ? 'Read ' : ''}${wk ? esc(wk.title) : ''}"` : ''}><span class="pm">${IC(t.ic)}</span>${N.pinCap(p) ? `<span class="pcap" aria-hidden="true">${IC('star')}</span>` : ''}<span class="pl${p.sub ? ' two' : ''}"><span class="pw"><span class="plt">${esc(p.label)}</span>${p.sub ? `<small class="psub">${esc(p.sub)}</small>` : ''}</span>${wk ? IC('scroll') : ''}${gm2 ? IC('right') : ''}</span></button>`; }).join('')}
        ${beacons.map(k => { const o = loc[k], next = o.to && g.maps.find(x => x.id === o.to && (gm || x.vis !== false)); return `<button type="button" class="beacon" data-a="locGo" data-v="${k}" style="left:${o.rx*m.w}px;top:${o.ry*m.h}px" aria-label="${gm ? 'The scene is' : 'You are'} in ${esc(o.l)}${next ? `. Open ${esc(next.name)}` : ''}"><span class="bd"></span><span class="bl">${gm ? 'Scene' : 'You'} · ${esc(o.l)}${next ? IC('right') : ''}</span></button>`; }).join('')}
        ${party ? `<button type="button" class="pin party" data-pin="__party" style="left:${party.rx*m.w}px;top:${party.ry*m.h}px" aria-label="The party is here"><span class="pm">${IC('banner')}</span><span class="pl">The party</span></button>` : ''}
      </div></div>${src ? '' : '<div class="maploading">Loading the map…</div>'}</div>`}
    <div class="mapov">
      <div class="row1">
        ${v.dev==='phone' ? meBtn(v) : ''}
        <button type="button" class="mapsel glass" data-a="pop" data-v="maps"><span class="th" style="${N.mapThumb(m.src) ? `background-image:url(${N.mapThumb(m.src)})` : ''}"></span><span style="min-width:0">${(() => { const t = [N.mapDirOf(m) ? esc(N.dirName(m.dir)) : '', gm && N.audOf(m,'map') !== '*' ? (N.audOf(m,'map') === 'gm' ? 'hidden' : esc(N.audLabel(m,'map'))) : ''].filter(Boolean).join(' · '); return t ? `<small>${t}</small>` : ''; })()}<b>${esc(m.name)}</b></span>${IC('caret')}</button>
        <div class="search only-dt" style="width:240px"><svg viewBox="0 0 256 256" fill="currentColor">${(window.ICONS.search||['',''])[1]}</svg><input class="inp glass" id="mapq-${v.id}" data-i="mapQ" placeholder="Find a place" value="${esc(v.ui.mapQ)}" style="border:0"></div>
        <span style="flex:1"></span>
        ${gm && m3 ? `<button type="button" class="btn ${v.ui.fow?'primary':'glass'}" data-a="fowTool" aria-pressed="${!!v.ui.fow}">${IC('eyeoff')}<span class="only-dt">Fog of war</span><span class="only-ph">Fog</span></button>` : ''}
        ${gm ? `<button type="button" class="btn ${v.ui.mapEdit?'primary':'glass'}" data-a="mapEdit">${IC('pen')}<span class="only-dt">${v.ui.mapEdit?'Done editing':'Edit map'}</span><span class="only-ph">${v.ui.mapEdit?'Done':'Edit'}</span></button>` : ''}
      </div>
      <div class="chips" role="group" aria-label="Show">${(() => { const b = v.ui.mapBack || [], up = b.length && g.maps.find(x => x.id === b[b.length - 1]); return up ? `<button type="button" class="cchip mapup" data-a="mapBack" aria-label="Back to ${esc(up.name)}" style="padding:0 12px">${IC('left')}${esc(up.name.replace(/ \(.*\)$/, ''))}</button>` : ''; })()}${types.map(t => `<button type="button" class="cchip" data-a="mapType" data-v="${t}" aria-current="${v.ui.mapType===t}" style="padding:0 12px">${t==='all'?'Everything':IC((N.PINT[t]||N.PINT.note).ic)+esc((N.PINT[t]||N.PINT.note).name)}</button>`).join('')}${loc && !beacons.length ? `<button type="button" class="cchip here" data-a="locHere" style="padding:0 12px"><i class="bdot"></i>${gm ? 'Scene' : 'You’re'} in ${esc(m3 ? (loc.s || loc.n || loc.t || loc.r || loc.c).l : N.locText(loc))}</button>` : ''}${(party && !m3) || !g.party.map ? '' : `<button type="button" class="cchip" data-a="findParty" style="padding:0 12px">${IC('banner')}Find the party</button>`}</div>
      ${flBar}
      ${gm && v.ui.mapEdit ? `<div class="mapedit glass"><button type="button" class="btn ${v.ui.addPin?'primary':'ghost'}" data-a="addPin">${IC('pinL')}${v.ui.addPin?'Tap the map…':'Add pin'}</button><button type="button" class="btn ghost" data-a="sheet" data-v="mapSet" data-c="${esc(m.id)}">${IC(N.audOf(m,'map')==='gm'?'eyeoff':'eye')}<span class="only-dt">${esc(N.audOf(m,'map')==='gm'?'Hidden':N.audLabel(m,'map'))}</span><span class="only-ph">Who sees it</span></button><button type="button" class="btn ghost" data-a="mapReplace" data-v="${esc(m.id)}" aria-label="Replace picture" title="Swap in an edited picture of this map. Every place stays where it is.">${IC('image')}<span class="only-dt">Replace picture</span></button><button type="button" class="btn ghost" data-a="mapFlAdd" data-v="${esc(m.id)}" aria-label="Add a picture (another floor)" title="Add another picture to this map, like another floor. Players click through them.">${IC('plus')}<span class="only-dt">Add floor</span></button><button type="button" class="btn ghost" data-a="sheet" data-v="mapDel" data-c="${esc(m.id)}" aria-label="Delete this map">${IC('trash')}<span class="only-dt">Delete map</span></button><button type="button" class="btn ghost" data-a="mapUpload">${IC('upload')}<span class="only-dt">Upload map</span></button></div>` : gm && m3 && v.ui.fow ? fowBar(v) : '<span></span>'}
    </div>
    ${pin || (v.ui.pinSel === '__party' && party) ? pinCard(v, m, pin) : ''}
  </div>`;
}
/* the GM's fog of war tool on the 3D map (js/map3d.js): whose fog to show and paint, Reveal / Hide / Move, the brush size */
function fowBar(v){
  const g = G(), f = v.ui.fow, seats = N.seats().filter(st => N.charOf(st)), n = ((g.fow || {})[f.as] || []).length;
  const who = st => { const c = N.charOf(st); return esc(c.short || c.name || g.P[st]?.name || st); };
  const tool = (k, ic, l) => `<button type="button" class="cchip" data-a="fowT" data-v="${k}" aria-current="${f.tool === k}" style="padding:0 12px"${f.as ? '' : ' disabled'}>${IC(ic)}${l}</button>`;
  const size = (k, l, al) => `<button type="button" class="cchip" data-a="fowW" data-v="${k}" aria-current="${f.w === k}" aria-label="${al}" style="padding:0 12px"${f.as ? '' : ' disabled'}>${l}</button>`;
  return `<div class="mapedit glass fowbar" role="group" aria-label="Fog of war">${seats.map(st => `<button type="button" class="cchip" data-a="fowAs" data-v="${st}" aria-current="${f.as === st}" style="padding:0 12px">${who(st)}</button>`).join('')}<span class="sep"></span>${tool('show', 'eye', 'Reveal')}${tool('hide', 'eyeoff', 'Hide')}${tool('move', 'hand', 'Move')}<span class="sep"></span>${size('s', 'S', 'Small brush')}${size('m', 'M', 'Medium brush')}${size('l', 'L', 'Large brush')}<button type="button" class="ibtn sm" data-a="fowUndo" aria-label="Undo the last stroke" title="Undo the last stroke"${n ? '' : ' disabled'}>${IC('undo')}</button><button type="button" class="ibtn sm" data-a="fowTool" aria-label="Close the fog tool">${IC('x')}</button></div>`;
}
const PIN_KINDS = ['here','nation','region','city','town','hood','tavern','shop','temple','landmark','danger','note'];
function pinCard(v, m, p){
  const g = G(), gm = isGM(v);
  if (!p) return `<div class="pincard glass"><div class="hd"><span style="flex:1"><span class="eyebrow">Party</span><b>The party is here</b></span><button type="button" class="ibtn sm" data-a="pinClose" aria-label="Close">${IC('x')}</button></div><p>${gm?'Drag the banner while editing, or use “Move party here” on any place.':`${esc(N.gmName())} moves this banner as you travel.`}</p></div>`;
  const t = N.PINT[p.type]||N.PINT.note, wk = N.pinWiki(p, gm);
  if (gm && v.ui.mapEdit) return `<div class="pincard glass"><div class="hd"><span class="av sq" style="--s:42px;--c:${t.col};box-shadow:none;background:${t.col};color:#1a1208">${IC(t.ic).replace('<svg','<svg style="width:22px;height:22px"')}</span><input class="inp" id="pinl-${v.id}" data-i="pinLabel" value="${esc(p.label)}" aria-label="Place name" style="flex:1"><button type="button" class="ibtn sm" data-a="pinClose" aria-label="Close">${IC('x')}</button></div>
    <input class="inp" id="pins-${v.id}" data-i="pinSub" value="${esc(p.sub||'')}" placeholder="Subheading (optional), shown under the name" aria-label="Subheading" maxlength="60">
    <div class="chips" style="padding:0;flex-wrap:wrap">${PIN_KINDS.map(k => `<button type="button" class="cchip" data-a="pinType" data-v="${k}" aria-current="${p.type===k}" style="padding:0 11px">${IC(N.PINT[k].ic)}${N.pinOne(N.PINT[k])}</button>`).join('')}</div>
    ${p.type === 'city' ? `<button type="button" class="pincap" data-a="pinCap" aria-pressed="${!!p.cap}"><span class="rck">${IC('check')}</span><span><b>Capital</b><small>A little red star on the pin tells players this is the capital of its country or region.</small></span></button>` : ''}
    ${(() => { const auto = N.pinAutoTo(m, p), an = auto && g.maps.find(x => x.id === auto)?.name; return `<label class="field pinto"><span>Opens map · for scene locations</span><select class="inp" id="pint-${v.id}" data-i="pinTo"><option value="" ${!p.to ? 'selected' : ''}>${an ? `Same name: ${esc(an)}` : 'No map'}</option>${an ? `<option value="-" ${p.to === '-' ? 'selected' : ''}>No map</option>` : ''}${g.maps.filter(x => x.id !== m.id).map(x => `<option value="${esc(x.id)}" ${p.to === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>`; })()}
    <div class="field pinto pinart"><span>Scene picture · a {{${esc(p.label)}}} line switches the scene to it</span><div class="pinart-r">${p.art ? `<i class="pa-th" style="${N.sceneArt({art:p.art})}">${N.scenePic({art:p.art})}</i>` : ''}<button type="button" class="btn sm" data-a="sheet" data-v="pinArt">${IC('image')}${p.art ? 'Change' : 'Pick a picture'}</button>${p.art ? `<button type="button" class="btn sm ghost" data-a="pinArtX">${IC('x')}Remove</button>` : ''}</div></div>
    <label class="field pinto"><span>Wiki article · tapping the place opens it</span><select class="inp" id="pinw-${v.id}" data-i="pinWiki"><option value="" ${!p.wiki || !g.wiki.some(e => e.id === p.wiki) ? 'selected' : ''}>No article</option>${N.catNames(g.wiki).map(c => { const es = g.wiki.filter(e => e.cat === c).sort((a, b) => a.title.localeCompare(b.title)); return es.length ? `<optgroup label="${esc(c)}">${es.map(e => `<option value="${esc(e.id)}" ${p.wiki === e.id ? 'selected' : ''}>${esc(e.title)}${N.audOf(e, 'wiki') === 'gm' ? ' (GM only)' : ''}</option>`).join('')}</optgroup>` : ''; }).join('')}</select></label>
    ${(() => { const e = p.wiki && g.wiki.find(x => x.id === p.wiki); if (!e) return ''; const ea = N.audOf(e, 'wiki'), pa = N.audSeats(p, 'pin'), miss = pa.filter(st => !N.audSeats(e, 'wiki').includes(st)); return miss.length ? `<p class="pinwarn">${IC('warn')}${ea === 'gm' ? 'This article is GM only, so players see the place without it.' : `${esc(miss.map(st => N.G.P[st]?.name || st).join(', '))} can't read this article yet, so they get the place without it.`}</p>` : ''; })()}
    <textarea class="inp" id="pinn-${v.id}" data-i="pinNote" rows="2" placeholder="A short note players see" style="min-height:60px">${esc(p.note||'')}</textarea>
    <div class="row">${(() => { const a = N.audOf(p,'pin'); return `<button type="button" class="btn sm ${a==='gm'?'primary':''}" data-a="sheet" data-v="pinSet" data-c="${esc(m.id+'|'+p.id)}">${IC(a==='gm'?'eyeoff':'eye')}${a==='gm'?'Hidden · show it':a==='*'?'Everyone sees it':esc(N.audLabel(p,'pin'))}</button>`; })()}<button type="button" class="btn sm" data-a="pinParty" data-v="${p.id}">${IC('banner')}Move party here</button><span style="flex:1"></span><button type="button" class="btn sm danger" data-a="pinDel" aria-label="Delete this place">${IC('trash')}</button></div>
    <p style="font-size:12px;color:var(--ink-3)">Drag the pin on the map to move it.</p></div>`;
  const to = N.pinTo(m, p), mp = to && g.maps.find(x => x.id === to && (gm || x.vis !== false));
  return `<div class="pincard glass"><div class="hd"><span class="av sq" style="--s:42px;--c:${t.col};box-shadow:none;background:${t.col};color:#1a1208">${IC(t.ic).replace('<svg','<svg style="width:22px;height:22px"')}</span><span style="flex:1;min-width:0"><span class="eyebrow">${N.pinCap(p) ? `<i class="capst">${IC('star')}</i>Capital city` : esc(N.pinOne(t))}</span><b>${esc(p.label)}</b>${p.sub ? `<span class="pcsub">${esc(p.sub)}</span>` : ''}</span><button type="button" class="ibtn sm" data-a="pinClose" aria-label="Close">${IC('x')}</button></div>
    ${p.note?`<p>${esc(p.note)}</p>`:''}
    ${mp && wk ? `<div class="pinpick"><button type="button" class="btn primary" data-a="pinMap" data-v="${p.id}">${IC('mapL')}<span><small>Open map</small>${esc(mp.name.replace(/ \(.*\)$/, ''))}</span></button><button type="button" class="btn" data-a="wiki" data-v="${wk.id}">${IC('scroll')}<span><small>Open article</small>${esc(wk.title)}</span></button></div>` : ''}
    <div class="row">${wk && !mp?`<button type="button" class="btn sm" data-a="wiki" data-v="${wk.id}">${IC('scroll')}Read ${esc(wk.title)}</button>`:''}${gm?`<button type="button" class="btn sm primary" data-a="pinScene" data-v="${p.id}">${IC('image')}Set as scene</button><button type="button" class="btn sm" data-a="pinParty" data-v="${p.id}">${IC('banner')}Move party here</button>`:''}</div>
    ${gm?`<p style="font-size:12.5px;color:var(--ink-3);display:flex;gap:6px;align-items:center">${(() => { const a = N.audOf(p,'pin'); return `${IC(a==='gm'?'eyeoff':'eye').replace('<svg','<svg style="width:15px;height:15px"')}${a==='*'?'Players can see this place.':a==='gm'?'Hidden from players.':esc(N.audLabel(p,'pin').replace(/^Only /,''))+' can see this place.'}`; })()}</p>`:''}
  </div>`;
}

/* ================= world ================= */
/* the GM can preview the wiki as one player sees it (v.ui.wikiAs = their seat): the page is drawn with N.seeAs set, so lists,
   sections and links follow that player's permissions, and the GM's own tools step aside until the preview stops */
const wikiAs = v => isGM(v) && v.ui.wikiAs && G().P[v.ui.wikiAs] ? v.ui.wikiAs : null;
const asName = st => N.charOf(st)?.name || G().P[st]?.name || 'this player';
function worldPage(v){
  N.seeAs = wikiAs(v);
  try { return worldPage1(v); } finally { N.seeAs = null; }
}
/* the bar over a preview: whose eyes, change, stop */
function asBar(v){
  const st = N.seeAs; if (!st) return '';
  const pl = G().P[st]?.name, c = N.charOf(st);
  return `<div class="asbar" role="status">${IC('eye')}<span><small>Previewing the wiki as</small><b>${esc(asName(st))}</b>${c && pl ? `<small>${esc(pl)}’s view</small>` : ''}</span><button type="button" class="btn sm ghost" data-a="pop" data-v="wAs">Change</button><button type="button" class="btn sm" data-a="wAs" data-v="">${IC('x')}Stop</button></div>`;
}
function worldPage1(v){
  /* in a desktop side panel (v._pane) the wiki steps through one column like a phone: categories, entries, the entry */
  const g0 = G(), gm = isGM(v) && !N.seeAs, ph = v.dev === 'phone' || v._pane === 'world';
  const g = Object.assign({}, g0, {wiki: g0.wiki.filter(e => N.wikiCan(e))});
  const q = v.ui.wikiQ.trim().toLowerCase();
  /* search reads the whole entry: title, summary, the text, the facts box and every section this reader can see,
     ignoring case and accents (Norne finds Nörne). Title hits come first, then summaries, then the rest */
  const fq = N.fold(q), hits = !fq ? [] : g.wiki.map(e => { const t = N.wikiText(e); const r = N.fold(e.title).includes(fq) ? 0 : N.fold(e.summary || '').includes(fq) ? 1 : N.fold(t).includes(fq) ? 2 : -1;
    return r < 0 ? null : {e, r, sn: r === 2 ? N.snip(t, fq) : ''}; }).filter(Boolean).sort((a, b) => a.r - b.r);
  const index = `<div class="wi scroll" data-sk="wi">
    ${v._pane ? (gm ? `<div class="top ph" style="padding:0;justify-content:flex-end"><button type="button" class="btn sm primary" data-a="pop" data-v="wnew">${IC('plus')}New${IC('caret')}</button></div>` : '') : ph ? `<div class="top ph" style="padding:calc(6px + var(--safe-t,0px)) 0 0">${meBtn(v)}<h1>World</h1>${gm?`<button type="button" class="btn sm primary" data-a="pop" data-v="wnew">${IC('plus')}New${IC('caret')}</button>`:''}</div>` : `<div style="display:flex;align-items:center;gap:10px"><h1 class="ttl" style="flex:1;font-size:26px">World</h1>${gm?`<button type="button" class="btn sm ghost" data-a="sheet" data-v="wCats">${IC('gear')}Categories</button><button type="button" class="btn sm primary spark" data-a="wNew">${IC('plus')}New entry</button>`:''}</div>`}
    ${asBar(v)}
    <div class="search">${IC('search')}<input class="inp" id="wq-${v.id}" data-i="wikiQ" placeholder="Search ${g.wiki.length} entries" value="${esc(v.ui.wikiQ)}"></div>
    ${calBtn(v)}
    ${plBtn(v)}
    ${q ? `<div class="ents">${hits.slice(0,40).map(h => entBtn(v, h.e, h.sn, fq)).join('') || '<p class="muted" style="font-weight:600">Nothing matches.</p>'}</div>`
      : `<div class="cats">${N.catNames(g.wiki).map(c => { const es = g.wiki.filter(e => e.cat === c); if (!es.length) return ''; const open = v.ui.wikiCat === c; return `<button type="button" class="cat" data-a="wCat" data-v="${esc(c)}" aria-current="${open}"><span class="ci">${IC(N.catIcon(c))}</span><b>${esc(c)}</b><span class="n">${es.length}</span>${IC('right','car')}</button>${open && !ph ? `<div class="ents" style="padding:2px 0 8px 8px">${es.map(e => entBtn(v,e)).join('')}</div>` : ''}`; }).join('')}</div>`}
  </div>`;
  /* previewing an entry that player can't read: say so instead of a blank page */
  const hid = N.seeAs && v.ui.wikiSel && !g.wiki.some(e => e.id === v.ui.wikiSel) && g0.wiki.find(e => e.id === v.ui.wikiSel);
  const read = v.ui.wikiCal ? calHtml(v) : hid ? `<div class="quiet" style="align-self:center">${IC('lockD').replace('<svg','<svg style="width:46px;height:46px;color:var(--ink-3)"')}<p><b>${esc(asName(N.seeAs))} can’t read “${esc(hid.title)}”.</b><br>It isn’t in their wiki, and links to it show greyed with a lock.</p></div>`
    : v.ui.wikiSel ? articleHtml(v, g.wiki.find(e => e.id === v.ui.wikiSel)) : `<div class="quiet" style="align-self:center"><div class="art" style="width:260px;height:220px"></div><p>Pick a category, or search.</p></div>`;
  if (!ph) return `<div class="world">${index}<div class="scroll" data-sk="wr" style="min-height:0;display:grid">${read}</div></div>`;
  if (v.ui.wikiCal) return `<div class="world"><div class="scroll" data-sk="wr" style="min-height:0;padding-top:var(--safe-t,0px)"><div class="top ph"><button type="button" class="ibtn" data-a="wBack" aria-label="Back">${IC('left')}</button><h1 style="font-size:16px">Calendar</h1></div>${N.seeAs ? `<div style="padding:0 16px">${asBar(v)}</div>` : ''}${read}</div></div>`;
  if (v.ui.wikiSel) return `<div class="world"><div class="scroll" data-sk="wr" style="min-height:0;padding-top:var(--safe-t,0px)"><div class="top ph"><button type="button" class="ibtn" data-a="wBack" aria-label="Back">${IC('left')}</button><h1 style="font-size:16px">${esc(g0.wiki.find(e=>e.id===v.ui.wikiSel)?.cat||'')}</h1></div>${N.seeAs ? `<div style="padding:0 16px">${asBar(v)}</div>` : ''}${read}</div></div>`;
  if (v.ui.wikiCat) { const es = g.wiki.filter(e => e.cat === v.ui.wikiCat); return `<div class="world"><div class="wi scroll" data-sk="wc"><div class="top ph" style="padding-left:0;padding-right:0"><button type="button" class="ibtn" data-a="wBack" aria-label="Back">${IC('left')}</button><h1>${esc(v.ui.wikiCat)}</h1><span class="tag">${es.length}</span></div>${asBar(v)}<div class="ents">${es.map(e=>entBtn(v,e)).join('')}</div></div></div>`; }
  return `<div class="world">${index}</div>`;
}
/* ---------- World > Calendar (Jake): Nörne's months and weeks, today in the reader's party, and the GM's events ---------- */
function calBtn(v){
  const st = N.seeAs || (isGM(v) ? null : v.role), ch = N.calCh(v), t = ch && N.calDayOf(ch);
  return `<button type="button" class="cat calbtn" data-a="wCal" aria-current="${!!v.ui.wikiCal}"><span class="ci">${IC('calendar')}</span><span class="cb-t"><b>Calendar</b><small>${t ? esc(N.dayLine(t)) : st ? 'No date set yet' : 'Set today, add events'}</small></span>${IC('right','car')}</button>`;
}
/* Jake 2026-12-09: a player's pictures from the GM's library, under the Calendar once the GM has shown them some */
function plBtn(v){
  if (isGM(v) || N.seeAs || !N.plMineOk()) return '';
  const pm = G().plMine, n = pm.p.length, dn = (pm.d || []).length;
  return `<button type="button" class="cat calbtn plbtn" data-a="plvOpen" data-v=""><span class="ci">${IC('image')}</span><span class="cb-t"><b>Pictures</b><small>${n} picture${n === 1 ? '' : 's'}${dn ? ` · ${dn} folder${dn === 1 ? '' : 's'}` : ''}</small></span>${IC('right','car')}</button>`;
}
function calHtml(v){
  const g = G(), gm = isGM(v) && !N.seeAs, st = N.seeAs || (gm ? null : v.role), ch = N.calCh(v), today = ch && N.calDayOf(ch);
  const cv = N.calView(v), m = cv.m, y = String(cv.y || '').trim(), len = N.MONTHS[m][1], anchor = N.calAnchor(), first = N.calWd(m, 1, anchor), sel = v.ui.calSel && v.ui.calSel <= len ? v.ui.calSel : null;
  const evs = N.calEvents(st), on = d => evs.map(e => [e, N.calOn(e, m, d, y)]).filter(x => x[1]);
  const isToday = d => today && today.m === m && today.d === d && String(today.y || '').trim() === y;
  const col = e => N.calColor(e.c) || 'var(--gold-tx)';
  const cells = [...Array(first)].map(() => '<span class="cd blank"></span>').join('') + [...Array(len)].map((_, i) => { const d = i + 1, es = on(d), n = es.length;
    return `<button type="button" class="cd${isToday(d) ? ' today' : ''}" data-a="calDay" data-v="${d}" aria-pressed="${sel === d}" aria-label="${esc(N.dayLine({w:N.calWd(m, d, anchor), d, m, y}))}${isToday(d) ? ', today' : ''}${n ? `, ${n} event${n > 1 ? 's' : ''}` : ''}"><span class="n">${d}</span>${n ? `<span class="dots">${es.slice(0, 3).map(([e]) => `<i style="background:${col(e)}"></i>`).join('')}</span>` : ''}</button>`; }).join('');
  const chats = gm ? N.calChats() : [];
  const where = gm ? `<div class="cal-gm">${chats.length ? `<label class="cal-ch"><span>Today in</span><select class="inp" data-i="calCh" aria-label="Chat whose date you set">${chats.map(c => `<option value="${c}"${c === ch ? ' selected' : ''}>${esc(N.chName(c, 'gm'))}</option>`).join('')}</select></label>` : `<p class="muted cal-note">Make a party or group chat to give it a date.</p>`}
      <div class="cal-tools"><label class="cal-yr"><span>Year</span><input class="inp" type="number" inputmode="numeric" data-i="calYear" value="${esc(g.calYear || '')}" placeholder="e.g. 1204" aria-label="The calendar’s year"></label><button type="button" class="btn sm ghost" data-a="sheet" data-v="calColors">${IC('pen')}Colour labels</button></div></div>` : '';
  const todayLine = today ? `<div class="cal-today"><button type="button" class="ct-go" data-a="calNow">${IC('sun')}<span><small>Today</small><b>${esc(N.dayLine(today))}</b></span></button>${gm ? `<button type="button" class="btn sm ghost" data-a="calClear" title="Take the date off this chat">${IC('x')}Clear date</button>` : ''}</div>`
    : `<p class="muted cal-note">${gm ? (ch ? `No date in ${esc(N.chName(ch, 'gm'))}. Pick a day, then Make this today.` : '') : `${esc(N.gmName())} hasn’t set today’s date for your party yet.`}</p>`;
  const pinOf = e => { const p = e.pin, mp = p && g.maps.find(x => x.id === p.m && (gm || x.vis !== false)), pn = mp && mp.pins.find(x => x.id === p.p); return pn ? {mp, pn} : null; };
  const evRow = ([e, k]) => { const a = N.audOf(e, 'wiki'), pp = pinOf(e), L = N.calLen(e), rt = N.calRepText(e, anchor), cl = e.c ? N.calColorName(e.c) : '';
    const meta = [e.tod ? `${IC('clock')}${esc(e.tod)}` : '', L > 1 ? `Day ${k} of ${L}` : '', rt, cl].filter(Boolean).join(' · ');
    return `<div class="cal-ev" style="--ec:${col(e)}"><span class="ci">${IC('star')}</span><div><b>${N.emoText(N.marks(esc(e.title)))}${gm ? (a === 'gm' ? ' <span class="tag gold">GM only</span>' : a === '*' ? '' : ` <span class="tag">${esc(N.namesList(a))}</span>`) : ''}</b>${meta ? `<small>${meta}</small>` : ''}${e.note ? `<div class="cal-nb">${N.calNote(e.note)}</div>` : ''}${pp ? `<button type="button" class="cal-pin" data-a="calPin" data-v="${e.pin.m}:${e.pin.p}">${IC('pin')}${esc(pp.pn.label || 'Place')}<small>${esc(pp.mp.name || '')}</small></button>` : ''}</div>${gm ? `<button type="button" class="ibtn" data-a="calEvEdit" data-v="${e.id}" aria-label="Edit ${esc(e.title)}">${IC('pen')}</button>` : ''}</div>`; };
  const day = sel ? `<div class="cal-day"><h3>${esc(N.dayLine({w:N.calWd(m, sel, anchor), d:sel, m, y}))}${isToday(sel) ? ' <span class="tag gold">Today</span>' : ''}</h3>
      ${on(sel).map(evRow).join('') || `<p class="muted cal-note">Nothing on this day.</p>`}
      ${gm ? `<div class="cal-act"><button type="button" class="btn sm primary" data-a="calEvNew">${IC('plus')}Add event</button>${ch && !isToday(sel) ? `<button type="button" class="btn sm" data-a="calSet">${IC('sun')}Make this today${chats.length > 1 ? ` in ${esc(N.chName(ch, 'gm'))}` : ''}</button>` : ''}</div>` : ''}</div>`
    : `<div class="cal-day">${gm ? '<p class="muted cal-note">Tap a day to add an event or make it today.</p>' : ''}</div>`;
  /* this month's events in date order (a long one once, on its first day here), so nothing hides behind a dot */
  const seen = new Set(), month = [];
  for (let d = 1; d <= len; d++) for (const [e, k] of on(d)) { const key = e.id + ':' + (d - k); if (seen.has(key)) continue; seen.add(key); month.push([d, e, k]); }
  const used = new Set(month.map(x => x[1].c).filter(Boolean)), labs = g.calLabels || {};
  const legend = N.CAL_COLORS.filter(([k]) => used.has(k) || String(labs[k] || '').trim());
  return `<section class="cal" aria-label="Calendar">
    <div class="cal-top">${where}${todayLine}</div>
    <div class="cal-h"><button type="button" class="ibtn" data-a="calNav" data-v="-1" aria-label="Previous month">${IC('left')}</button><div><h2>${esc(N.MONTHS[m][0])}${y ? ` <span class="cal-y">${esc(y)}</span>` : ''}</h2><small>${N.SEASONS[Math.floor(m / 3)]} · ${len} days</small></div><button type="button" class="ibtn" data-a="calNav" data-v="1" aria-label="Next month">${IC('right')}</button></div>
    <div class="cal-g" role="grid">${N.WEEKDAYS.map((w, i) => `<span class="wd" title="${w}">${N.WD_SHORT[i]}</span>`).join('')}${cells}</div>
    ${legend.length ? `<div class="cal-leg">${legend.map(([k]) => `<span><i style="background:${N.calColor(k)}"></i>${esc(N.calColorName(k))}</span>`).join('')}</div>` : ''}
    ${day}
    ${month.length ? `<div class="cal-list"><span class="eyebrow">This month</span>${month.map(([d, e, k]) => { const L = N.calLen(e), end = Math.min(len, d + L - k);
      return `<button type="button" class="cal-li" data-a="calDay" data-v="${d}" style="--ec:${col(e)}"><span class="dn">${d}${end > d ? `–${end}` : ''}</span><span>${N.emoText(N.marks(esc(e.title)))}${e.tod ? `<small>${esc(e.tod)}</small>` : ''}</span></button>`; }).join('')}</div>` : ''}
  </section>`;
}
const audTag = (x, kind) => { const a = N.audOf(x, kind); return a === '*' ? '' : a === 'gm' ? ' <span class="tag gold">GM</span>' : ` <span class="tag">${esc(N.audLabel(x, kind).replace(/^Only /, ''))}</span>`; };
/* sn: a search hit inside the entry's text, shown under the summary with the searched words marked */
function entBtn(v, e, sn, fq){ return `<button type="button" class="ent" data-a="wiki" data-v="${e.id}" aria-current="${v.ui.wikiSel===e.id}"><b>${esc(e.title)}${isGM(v) && !N.seeAs?audTag(e,'wiki'):''}</b><small>${esc(e.summary)}</small>${sn ? `<small class="ent-hit">${N.markFold(sn, fq)}</small>` : ''}</button>`; }
function links(s){
  const g = G();
  /* [[Entry]] links, the GM's links to cards and entries (N.xl), and the GM's custom emoji (:name:).
     In a preview an old [[Entry]] link to an entry that player can't read shows locked, as it will for them */
  return N.emoText(N.marks(N.xl(esc(s))).replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (m, t, lab) => { const e = g.wiki.find(x => esc(x.title).toLowerCase() === t.toLowerCase()); lab = lab || t;
    return e && N.wikiCan(e) ? `<a class="wl" data-a="wiki" data-v="${e.id}">${lab}</a>` : e && (N.seeAs || g.role !== 'gm') ? N.lockLink(lab) : lab; }));
}
function block(p){
  const ls = p.split('\n');
  if (ls.length && ls.every(l => l.startsWith('- '))) return `<ul>${ls.map(l => `<li>${links(l.slice(2))}</li>`).join('')}</ul>`;
  if (p.length < 60 && p.endsWith(':') && !p.includes('\n')) return `<h3>${links(p.slice(0,-1))}</h3>`;
  if (ls.length > 1 && ls[0].endsWith(':') && ls.slice(1).every(l => l.startsWith('- '))) return `<h3>${links(ls[0].slice(0,-1))}</h3><ul>${ls.slice(1).map(l => `<li>${links(l.slice(2))}</li>`).join('')}</ul>`;
  return `<p class="b">${links(p)}</p>`;
}
/* an entry's (or a section's) pictures: side by side, or (Jake) a carousel showing one at a time, with a label over the set
   and each picture's caption as its own sublabel. Click a picture on a computer, or press and hold it on a phone, to see it big */
function wikiFigs(ps, car, alt){
  if (!ps.length) return '';
  const fig = x => `<figure class="wfig">${N.wikiImg(x.src, x.alt || x.cap || alt)}${x.cap ? `<figcaption>${N.emoText(N.marks(esc(x.cap)))}</figcaption>` : ''}</figure>`;
  const figs = l => l.length ? `<div class="wfigs${l.length > 1 ? ' many' : ''}">${l.map(fig).join('')}</div>` : '';
  /* Jake 2026-12-01: the GM can keep some pictures out of the carousel; they show on their own under it */
  const inC = car ? ps.filter(x => !x.out) : [], apart = car ? ps.filter(x => x.out) : ps;
  if (inC.length < 2) return figs(ps);
  ps = inC;
  return `<div class="wcar">${car.l ? `<div class="wcar-l">${N.emoText(N.marks(esc(car.l)))}</div>` : ''}<div class="wcar-s">${ps.map(fig).join('')}</div>
    <div class="wcar-n"><button type="button" class="ibtn sm" data-a="carGo" data-d="-1" aria-label="Previous picture">${IC('left')}</button><span class="wcar-d">${ps.map((x, i) => `<i${i ? '' : ' class="on"'}></i>`).join('')}</span><span class="wcar-c">1 / ${ps.length}</span><button type="button" class="ibtn sm" data-a="carGo" data-d="1" aria-label="Next picture">${IC('right')}</button></div></div>${figs(apart)}`;
}
function articleHtml(v, e){
  if (!e) return '';
  const g = G(), gm = isGM(v) && !N.seeAs, as = N.seeAs;
  const needle = '[[' + e.title.toLowerCase() + ']]', needle2 = '[[wiki:' + e.id.toLowerCase() + '|';
  const backs = g.wiki.filter(x => x.id !== e.id && N.wikiCan(x) && (t => t.includes(needle) || t.includes(needle2))([x.summary, ...(x.body||[]), ...(x.info||[]).map(i=>i[1]), ...(x.parts||[]).map(p => p.text)].join(' ').toLowerCase())).slice(0,8);
  return `<article class="article">
    <div style="display:flex;align-items:center;gap:8px"><span class="eyebrow" style="color:var(--gold-tx);flex:1">${IC(N.catIcon(e.cat)).replace('<svg','<svg style="width:14px;height:14px;display:inline;vertical-align:-2px;margin-right:6px"')}${esc(e.cat)}${gm && N.audOf(e,'wiki') !== '*' ? ' · ' + (e.gm ? 'GM only' : esc(N.audLabel(e,'wiki'))) : ''}</span>${gm?`<button type="button" class="btn sm ghost" data-a="pop" data-v="wAs" title="See this entry as one player does">${IC('eye')}Preview as</button><button type="button" class="btn sm" data-a="wEdit" data-v="${e.id}">${IC('pen')}Edit</button>`:''}</div>
    <h1>${esc(e.title)}</h1>
    ${e.summary ? `<p class="sum">${links(e.summary)}</p>` : ''}
    <div class="rule"><span class="star4"></span></div>
    ${wikiFigs(N.wikiPics(e), e.car, e.title)}
    ${e.info?.length ? `<dl class="facts">${e.info.map(([k,x]) => `<dt>${esc(k)}</dt><dd>${links(x)}</dd>`).join('')}</dl>` : ''}
    ${(e.body||[]).map(block).join('')}
    ${e.soon || !(e.body||[]).length ? '<p class="muted" style="font-weight:700;font-size:13px">More coming soon.</p>' : ''}
    ${N.wikiParts(e).filter(p => { const to = N.partTo(p); return !as || to === 'all' || to === 'some' && (p.see || []).includes(as); }).map(p => { const to = N.partTo(p), ps = p.imgs || [];
      const tag = to === 'all' ? '' : to === 'gm' ? `<span class="eyebrow">${IC('lock').replace('<svg','<svg style="width:13px;height:13px"')}GM only · players never see this</span>` : `<span class="eyebrow">${IC('eye').replace('<svg','<svg style="width:13px;height:13px"')}${gm ? (p.see?.length ? `Only ${esc(N.namesList(p.see))}` : 'Nobody picked yet') : 'Not every player can read this'}</span>`;
      return `<section class="wsect${to === 'all' ? ' open' : to === 'gm' ? ' gmo' : ''}">${tag}${p.h ? `<h3>${links(p.h)}</h3>` : ''}${wikiFigs(ps, p.car, p.h || e.title)}${(p.text || '').split(/\n\s*\n/).map(x => x.trim()).filter(Boolean).map(block).join('')}</section>`; }).join('')}
    ${backs.length ? `<p class="backs"><span class="eyebrow" style="margin-right:8px">Linked from</span>${backs.map(b => `<a class="wl" data-a="wiki" data-v="${b.id}" style="color:var(--link);cursor:pointer">${esc(b.title)}</a>`).join(', ')}</p>` : ''}
    ${e.src ? `<p class="src">From the lore notes: ${esc(e.src)}</p>` : ''}
  </article>`;
}
/* ================= news: every paper the GM runs, each with its issues in order ================= */
const npIcon = name => `<span class="np"><b>${esc(name.length > 12 ? name.split(/\s+/).map(w => w[0]).join('').slice(0, 4) : name)}</b><i></i><i class="s"></i><i></i><i></i><i class="s"></i></span>`;
function newsPage(v){
  const gm = isGM(v), ph = v.dev === 'phone' || v._pane === 'news', papers = N.papers();
  const seen = G().news.seen[v.role] || [], unseen = i => !gm && !seen.includes(i.id);
  const paper = papers.find(p => p.name === v.ui.paper);
  const issueBtn = i => `<button type="button" class="ent" data-a="newsSel" data-v="${i.id}" aria-current="${v.ui.newsSel===i.id}"><b>No. ${esc(i.no || '—')}${i.date ? ` <span class="nd">· ${esc(i.date)}</span>` : ''}${unseen(i) ? ' <span class="tag gold">New</span>' : ''}${gm ? audTag(i, 'news') : ''}</b><small>${N.emoText(N.marks(esc(i.headline)))}</small></button>`;
  const paperBtn = p => { const last = p.issues[p.issues.length - 1], n = p.issues.filter(unseen).length, open = paper === p;
    return `<button type="button" class="herald" data-a="newsPaper" data-v="${esc(p.name)}" aria-current="${open}">${npIcon(p.name)}<span><span class="eyebrow" style="color:var(--gold-tx)">${p.issues.length} ${p.issues.length > 1 ? 'issues' : 'issue'} ${n ? `<span class="tag gold">${n} new</span>` : ''}</span><h3>${esc(p.name)}</h3><small>Latest: No. ${esc(last.no || '—')} · ${N.emoText(N.marks(esc(last.headline)))}</small></span></button>${open && !ph ? `<div class="ents" style="padding:2px 0 8px 8px">${p.issues.map(issueBtn).join('')}</div>` : ''}`; };
  const none = `<div class="quiet"><div class="art" style="width:220px;height:180px"></div><p>${gm ? 'No papers yet. Write the first edition and give the paper a name. Players get a ping.' : 'No news yet.'}</p></div>`;
  const newBtn = gm ? (ph ? `<button type="button" class="btn sm primary" data-a="writeNews">${IC('plus')}New edition</button>` : `<button type="button" class="btn sm primary spark" data-a="writeNews">${IC('pen')}New edition</button>`) : '';
  const index = `<div class="wi scroll" data-sk="ni">
    ${v._pane ? (gm ? `<div class="top ph" style="padding:0;justify-content:flex-end">${newBtn}</div>` : '') : ph ? `<div class="top ph" style="padding:calc(6px + var(--safe-t,0px)) 0 0">${meBtn(v)}<h1>News</h1>${newBtn}</div>` : `<div style="display:flex;align-items:center;gap:10px"><h1 class="ttl" style="flex:1;font-size:26px">News</h1>${newBtn}</div>`}
    ${gm ? ndList(v) : ''}
    ${papers.length ? `<p class="muted" style="margin:0;font:600 13px/1.4 var(--f-ui)">${papers.length > 1 ? `${papers.length} papers. ` : ''}Pick a paper to see its issues, oldest first.</p><div class="papers">${papers.map(paperBtn).join('')}</div>` : none}
  </div>`;
  const issue = paper && paper.issues.find(i => i.id === v.ui.newsSel);
  const read = gm && v.ui.newsEdit ? newsForm(v, papers) : issue ? issuePane(v, paper, issue) : paper ? `<div class="quiet" style="align-self:center"><div class="art" style="width:240px;height:200px"></div><p>Pick an issue of ${esc(paper.name)}.</p></div>` : `<div class="quiet" style="align-self:center"><div class="art" style="width:260px;height:220px"></div><p>${papers.length ? 'Pick a paper to read its issues.' : gm ? 'Write the first edition with “New edition”.' : 'Nothing printed yet.'}</p></div>`;
  if (!ph) return `<div class="world">${index}<div class="scroll" data-sk="nr" style="min-height:0;display:grid">${read}</div></div>`;
  const back = t => `<div class="top ph"><button type="button" class="ibtn" data-a="nBack" aria-label="Back">${IC('left')}</button><h1 style="font-size:16px">${esc(t)}</h1></div>`;
  if (gm && v.ui.newsEdit) return `<div class="world"><div class="scroll" data-sk="nr" style="min-height:0;padding-top:var(--safe-t,0px)">${back(v.ui.newsEdit.edit ? 'Edit issue' : 'New edition')}${read}</div></div>`;
  if (issue) return `<div class="world"><div class="scroll" data-sk="nr" style="min-height:0;padding-top:var(--safe-t,0px)">${back(paper.name)}${read}</div></div>`;
  if (paper) return `<div class="world"><div class="wi scroll" data-sk="np"><div class="top ph" style="padding-left:0;padding-right:0;padding-top:var(--safe-t,0px)"><button type="button" class="ibtn" data-a="nBack" aria-label="Back">${IC('left')}</button><h1>${esc(paper.name)}</h1><span class="tag">${paper.issues.length}</span></div>
    <p class="muted" style="margin:0;font:600 13px/1.4 var(--f-ui)">Oldest first. Tap an issue to read it.</p><div class="ents">${paper.issues.map(issueBtn).join('')}</div>
    ${gm ? `<button type="button" class="btn primary" data-a="writeNews" data-v="${esc(paper.name)}">${IC('pen')}Write the next issue</button>` : ''}</div></div>`;
  return `<div class="world">${index}</div>`;
}
/* Jake: the GM's saved news drafts, newest first */
function ndList(v){
  const L = [...(G().ndrafts || [])].sort((a, b) => (b.t || 0) - (a.t || 0)); if (!L.length) return '';
  return `<div class="nddrafts"><h3>Drafts</h3><div class="ents">${L.map(x => { const d = x.d || {}, hl = String(d.headline || '').trim(), pp = String(d.paper || '').trim();
    return `<div class="ndd"><button type="button" class="ent" data-a="ndOpen" data-v="${esc(x.id)}" aria-current="${v.ui.newsEdit?.ndraft === x.id}"><b>${hl ? N.emoText(N.marks(esc(hl))) : '<i>No headline</i>'}</b><small>${esc([pp, d.no ? 'No. ' + d.no : ''].filter(Boolean).join(' · '))}</small></button><button type="button" class="ibtn sm" data-a="ndDel" data-v="${esc(x.id)}" aria-label="Delete this draft" title="Delete this draft">${IC('trash')}</button></div>`; }).join('')}</div></div>`;
}
function issuePane(v, paper, issue){
  const gm = isGM(v), at = paper.issues.indexOf(issue), prev = paper.issues[at - 1], next = paper.issues[at + 1];
  const step = (i, dir) => i ? `<button type="button" class="btn sm ghost" data-a="newsSel" data-v="${i.id}">${dir < 0 ? IC('left') : ''}No. ${esc(i.no || '—')}${dir > 0 ? IC('right') : ''}</button>` : '<span></span>';
  return `<div class="article" style="max-width:760px">
    ${gm ? `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span class="eyebrow" style="flex:1 1 160px">Who can read No. ${esc(issue.no || '—')}</span><button type="button" class="btn ghost" data-a="sheet" data-v="newsSet" data-c="${esc(issue.id)}">${IC(issue.see?.length?'eyeoff':'users')}${esc(N.audLabel(issue,'news'))}</button><button type="button" class="btn" data-a="newsEditIssue" data-v="${esc(issue.id)}">${IC('pen')}Edit</button><button type="button" class="btn primary" data-a="writeNews" data-v="${esc(paper.name)}">${IC('plus')}Next issue</button></div>` : ''}
    ${paperHtml(issue)}
    ${prev || next ? `<div style="display:flex;justify-content:space-between;gap:8px">${step(prev, -1)}${step(next, 1)}</div>` : ''}
  </div>`;
}
function newsForm(v, papers){
  const d = v.ui.newsEdit, ed = !!d.edit;
  const f = (k, l, ph, rows) => `<label class="field"><span>${l}</span>${rows ? `<textarea class="inp" id="nd-${k}-${v.id}" data-i="news" data-k="${k}" rows="${rows}" placeholder="${esc(ph)}">${esc(d[k])}</textarea>` : `<input class="inp" id="nd-${k}-${v.id}" data-i="news" data-k="${k}" value="${esc(d[k])}" placeholder="${esc(ph)}">`}</label>`;
  /* one picture slot: the lead's (n = -1) or a story's */
  const pic = (n, src, cap) => src
    ? `<div class="wpic"><button type="button" class="wpth" data-a="ndImgFrame" data-n="${n}" aria-label="Adjust framing" title="Adjust framing">${N.wikiImg(src)}<span>${IC('fit')}</span></button><input class="inp" id="nd-cap${n}-${v.id}" data-i="news" data-k="cap" data-n="${n}" value="${esc(cap || '')}" placeholder="Caption (optional)" aria-label="Caption"><button type="button" class="ibtn" data-a="ndImgDel" data-n="${n}" aria-label="Remove this picture">${IC('trash')}</button></div>`
    : `<button type="button" class="btn sm ghost" data-a="ndImgAdd" data-n="${n}" style="justify-self:start">${IC('image')}Add a picture</button>`;
  const story = (st, i, lab = `Story ${i + 2}`) => `<div class="ndst"><div style="display:flex;gap:6px;align-items:center"><span class="eyebrow" style="flex:1">${lab}</span><button type="button" class="ibtn sm" data-a="ndStoryDel" data-n="${i}" aria-label="Remove ${lab}" title="Remove this ${d.secs ? 'article' : 'story'}">${IC('trash')}</button></div>
    <input class="inp" id="nd-stt${i}-${v.id}" data-i="news" data-k="stt" data-n="${i}" value="${esc(st.title)}" placeholder="Title" aria-label="${lab} title">
    <textarea class="inp" id="nd-stb${i}-${v.id}" data-i="news" data-k="stb" data-n="${i}" rows="3" placeholder="Text. Leave a blank line between paragraphs." aria-label="${lab} text">${esc(st.body)}</textarea>
    ${pic(i, st.img, st.cap)}</div>`;
  /* Jake: International, National and Local news, each with as many articles as the GM likes. An empty section isn't printed */
  const secs = () => N.NSECS.map(([k, l]) => { const mine = d.stories.map((st, i) => [st, i]).filter(([st]) => (st.sec || 'loc') === k);
    return `<div class="ndsec"><div class="ndsec-h"><h3>${l}</h3><small>${mine.length ? `${mine.length} article${mine.length === 1 ? '' : 's'}` : 'Not printed while empty'}</small></div>
      ${mine.map(([st, i], n) => story(st, i, `${l.replace(/ news$/, '')} article ${n + 1}`)).join('')}
      <button type="button" class="btn sm" data-a="ndStoryAdd" data-s="${k}" style="justify-self:start">${IC('plus')}Add ${k === 'intl' ? 'an' : 'a'} ${l.replace(/ news$/, '').toLowerCase()} article</button></div>`; }).join('');
  return `<div class="article" style="max-width:none;grid-template-columns:1fr;gap:18px">
    ${N.textTools(v)}
    <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><h1 style="font-size:28px;flex:1">${ed ? `Edit No. ${esc(d.no || '—')}` : 'New edition'}</h1><button type="button" class="btn ghost" data-a="newsCancel">Cancel</button>${ed ? '' : `<button type="button" class="btn" data-a="ndSave">${IC('scroll')}${d.ndraft && (G().ndrafts || []).some(x => x.id === d.ndraft) ? 'Update draft' : 'Save draft'}</button>`}<button type="button" class="btn gold" data-a="newsPub">${ed ? IC('check') + 'Save changes' : IC('send') + 'Publish'}</button></div>
    ${ed ? `<div class="note">${IC('info')}Readers see the changes straight away. Nobody gets a new note in chat.</div>` : ''}
    <div style="display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(260px,1fr))">
      <div style="display:grid;gap:12px;align-content:start">
        ${f('paper','Paper name','Name of the paper')}
        ${papers.length && !ed ? `<div><span class="eyebrow" style="display:block;margin-bottom:8px">Or pick one of your papers</span><div class="chips" style="padding:0;flex-wrap:wrap">${papers.map(pp => `<button type="button" class="cchip" data-a="ndPaper" data-v="${esc(pp.name)}" aria-current="${pp.name === N.paperName(d)}" style="padding:0 12px">${esc(pp.name)}</button>`).join('')}</div></div>` : ''}
        <div style="display:grid;gap:12px;grid-template-columns:1fr 1fr">${f('no','Issue number','1')}${f('price','Price','Optional')}</div>
        ${f('date','In-world date','e.g. Restday, the 3rd of High Shine')}
        ${f('headline','Headline','What everyone is talking about')}
        ${f('sub','Under the headline','One line of detail')}
        ${f('lead','Lead story','Leave a blank line between paragraphs.',6)}
        ${pic(-1, d.limg, d.lcap)}
        ${d.secs ? secs() : `${d.stories.map((st, i) => story(st, i)).join('')}
        <button type="button" class="btn" data-a="ndStoryAdd" style="justify-self:start">${IC('plus')}Add a story</button>`}
        ${f('notices','Notices, one per line','Wanted posters, ads, announcements…',3)}
        ${ed ? '' : `<div><span class="eyebrow" style="display:block;margin-bottom:8px">Who gets this edition</span>${N.audPick('ndAud', d, 'news')}</div>`}
      </div>
      <div><span class="eyebrow" style="display:block;margin-bottom:8px">Preview</span>${paperHtml(N.draftIssue(d), true)}</div>
    </div></div>`;
}
function paperHtml(p, prev){
  /* the GM's custom emoji (:name:) work in every part of the paper */
  const tx = x => N.emoText(N.marks(esc(x)));
  const ph = (x, f) => x ? tx(x) : prev ? `<span class="ph">${f}</span>` : '';
  const paras = t => String(t||'').split(/\n\s*\n/).map(s => s.trim()).filter(Boolean).map(s => `<p style="margin:0 0 10px">${tx(s).replace(/\n/g, '<br>')}</p>`).join('');
  const fig = (src, cap) => src ? `<figure class="pfig">${N.wikiImg(src, cap || '')}${cap ? `<figcaption>${tx(cap)}</figcaption>` : ''}</figure>` : '';
  const storiesHtml = ss => `<div class="pstories">${ss.map(s => `<section>${s.title ? `<h3>${tx(s.title)}</h3>` : ''}${fig(s.img, s.cap)}${paras(s.body)}</section>`).join('')}</div>`;
  const stories = (p.stories||[]).filter(s => s.title || s.body || s.img), notices = (p.notices||[]).filter(Boolean);
  return `<div class="paper"><h1 class="mast">${ph(p.paper,'Paper name')}</h1><div class="strip"><span>No. ${esc(p.no||'—')}</span><span>${ph(p.date,'In-world date')}</span><span>${ph(p.price, prev ? 'Price' : '')}</span></div>
    <h2 class="hl">${ph(p.headline,'Your headline here')}</h2>${p.sub || prev ? `<p class="psub">${ph(p.sub,'A line under the headline')}</p>` : ''}
    ${fig(p.limg, p.lcap)}
    <div class="plead">${paras(p.lead) || (prev?'<p class="ph">The lead story goes here.</p>':'')}</div>
    ${p.secs ? N.NSECS.map(([k, l]) => { const ss = stories.filter(s => (s.sec || 'loc') === k); return ss.length ? `<div class="psec psec-${k}"><h3 class="psech"><span>${l}</span></h3>${storiesHtml(ss)}</div>` : ''; }).join('')
      : stories.length ? storiesHtml(stories) : ''}
    ${notices.length ? `<aside class="pnotices"><h3>Notices</h3><ul>${notices.map(t => `<li>${tx(t)}</li>`).join('')}</ul></aside>` : ''}</div>`;
}

/* ================= character / cast ================= */
/* who the Character tab can show: your own card first, then everyone the GM revealed a name for (PCs and NPCs alike), by name */
function heroList(v){
  const g = G(), mine = N.charOf(v.role);
  const known = Object.values(g.known || {}).filter(k => k.name).sort((a, b) => a.name.localeCompare(b.name));
  return [...(mine ? [{id:mine.id, me:true, av:{name:mine.built ? mine.short : pn(mine), portrait:mine.built ? mine.portrait : null, color:mine.color}, b:'You', sm:mine.built ? N.emoText(N.marks(esc(N.linkPlain(N.pcTag(mine))))) : 'No card yet'}] : []),
    ...known.map(k => ({id:k.id, av:{name:k.name, portrait:k.portrait, color:'var(--c-npc)'}, b:k.name, sm:(k.minion ? 'Minion · ' : '') + (N.MET[k.met] || 'Not marked'), met:k.met, dead:!!k.dead, minion:!!k.minion}))];
}
function heroPage(v){
  const g = G(), mine = N.charOf(v.role);
  /* a player sees their own card in full, and other characters (PCs and NPCs alike) only once the GM revealed their name */
  const known = Object.values(g.known || {}).filter(k => k.name).sort((a, b) => a.name.localeCompare(b.name));
  const selId = v.ui.charSel && g.known?.[v.ui.charSel]?.name ? v.ui.charSel : mine?.id;
  const sel = selId === mine?.id ? mine : null, kn = !sel ? g.known?.[selId] : null;
  if (!sel && !kn) return `<div class="scroll" data-sk="hero" style="min-height:0">${v.dev==='phone' ? `<div class="top ph">${meBtn(v)}<h1>Character</h1></div>` : ''}<div class="quiet"><div class="art"></div><p>No character yet.</p></div></div>`;
  const bag = N.heroBag(v) && !!sel;
  if (bag && v.ui.heroInv) return heroInv(v, sel, mine);
  if (sel && sel.built && !isGM(v) && sel.player === v.role && v.ui.heroStats === sel.id) return heroStats(v, sel, mine);
  const list = heroList(v), cur = list.find(c => c.id === selId) || list[0];
  return `<div class="scroll" data-sk="hero" style="min-height:0">
    ${v.dev==='phone' ? `<div class="top ph">${meBtn(v)}<h1>${sel ? 'My character' : esc(kn.name)}</h1>${bag && sel.built ? `<button type="button" class="btn sm" data-a="heroInv" data-v="1">${IC('bag')}Inventory${sel.inv?.length ? ` <span class="tag" style="height:16px">${sel.inv.length}</span>` : ''}</button>` : ''}</div>` : ''}
    <div class="sheetv">
      ${list.length > 1 ? `<div class="charbar full"><button type="button" class="pchip charsel" data-a="pop" data-v="chars" aria-haspopup="listbox" aria-expanded="${v.ui.pop?.type === 'chars'}" aria-label="Pick a character to look at">${N.av(cur.av, 36)}<span><b>${esc(cur.id === mine?.id ? cur.av.name : cur.b)}</b></span><span class="cnt">${list.length - (mine ? 1 : 0)} known</span>${IC('caret')}</button></div>` : ''}
      ${sel ? N.sheetBody(v, sel) : knownBody(v, kn)}
    </div></div>`;
}
/* Jake: a player files a character they know into one of their own folders, right on that character's card */
function kdirPick(v, k){
  if (!N.pn || !N.pn.on(v)) return '';
  const kd = N.pn.kd(v.role), cur = kd.dirs.some(d => d.id === kd.of[k.id]) ? kd.of[k.id] : '';
  return `<label class="kdir">${IC('folder')}<select class="inp" data-i="kDir" data-v="${esc(k.id)}" aria-label="Your folder for ${esc(k.name)}"><option value=""${cur ? '' : ' selected'}>No folder</option>${kd.dirs.map(d => `<option value="${esc(d.id)}"${d.id === cur ? ' selected' : ''}>${esc(d.name)}</option>`).join('')}<option value="+">New folder…</option></select></label>`;
}
/* someone else's card as a player sees it: only the parts the GM revealed. PCs and NPCs look exactly alike here */
function knownBody(v, k){
  const sub = [k.race, k.nat, k.job, k.age ? `Age ${k.age}` : '', k.gen && k.gen !== 'N/A' ? k.gen : ''].filter(Boolean).map(esc).join(' · ');
  /* the GM can show a player more than one picture of an NPC (Jake): tap one to see it big */
  const all = [k.portrait, ...(k.pics || [])].filter(Boolean), pi = Math.min(((v.ui.kPic || {})[k.id]) || 0, Math.max(all.length - 1, 0));
  const strip = all.length > 1 ? `<div class="kpics" role="group" aria-label="Pictures of ${esc(k.name)}">${all.map((p, i) => `<button type="button" data-a="kPic" data-v="${esc(k.id)}" data-n="${i}" aria-pressed="${i === pi}" aria-label="Picture ${i + 1}">${N.av({name:k.name, portrait:p, color:'var(--c-npc)'}, 40)}</button>`).join('')}</div>` : '';
  const hero = `<section class="pc-hero full" style="--who:var(--c-npc)">${N.av({name:k.name, portrait:all[pi] || null, color:'var(--c-npc)'}, 84)}<div style="min-width:0"><h2>${esc(k.name)}${k.dead ? N.deadTag() : ''}</h2>${k.aka?.length ? `<div class="aka">Also known as ${k.aka.map(x => `<b>${esc(x)}</b>`).join(', ')}</div>` : ''}${sub ? `<div class="by">${sub}</div>` : ''}
    ${k.met ? `<div class="metbadge">${IC(k.met === 'met' ? 'hand' : 'chat')}${N.MET[k.met]}</div>` : ''}${strip}${kdirPick(v, k)}</div></section>`;
  const sec = (h, body, full) => `<section class="sec${full ? ' full' : ''}"><h3>${h}</h3>${body}</section>`;
  const tx = t => N.emoText(N.linkText(t));
  const rungs = k.skills ? [...new Set(k.skills.map(x => x[1]))].sort((a, b) => b - a).map(x => [x, k.skills.filter(y => y[1] === x)]) : [];
  const body = (k.aspects ? sec('Aspects', `<div class="asps">${asps(k.aspects.map(([i, a]) => ['', a]))}</div>`) : '')
    + (k.skills ? sec('Skills', `<div class="lad">${rungs.map(([x, ns]) => `<div class="rung${x < 0 ? ' neg' : ''}"><span class="lv"><b>${sgn(x)}</b>${ladderWord(x)}</span><span class="sks">${ns.map(([n, , d]) => `<button type="button" disabled>${esc(n)}${d?.length ? `<small style="color:var(--ink-3);font-weight:600">${esc(d.join(', '))}</small>` : ''}</button>`).join('')}</span></div>`).join('')}</div>`) : '')
    + (k.cons ? sec('Consequences', `<div class="cons">${k.cons.map(([l, r, val, st]) => `<div class="con"><span class="lv"><b>${esc(l)}</b>${esc(r)} shifts</span><span class="slot${val ? ' full' : ''}">${esc(val) || 'Empty'}${val ? N.conTag(st || 'active') : ''}</span></div>`).join('')}</div>`) : '')
    + (k.gear ? sec('Weapons and armor', k.gear.map(([gk, x]) => { const [, l, ic] = N.GEARK.find(y => y[0] === gk) || [gk, gk, 'sword']; return `<p class="gearln">${IC(ic)}${l} <b>${sgn(x)}</b></p>`; }).join('')) : '')
    + (k.stunts ? sec('Stunts', k.stunts.map(([n, d]) => `<div class="stunt"><b>${tx(n)}</b><p>${tx(d)}</p></div>`).join('')) : '')
    + (k.inv ? sec('Inventory', `<div class="inv">${k.inv.map(([n, q, d, ic, cl]) => `<div class="it"><span class="ii">${IC(ic)}</span><span><b>${esc(n)}</b>${cl ? `<span class="icl">${esc(cl)}</span>` : ''}${d ? `<small>${esc(d)}</small>` : ''}</span><span class="q">×${q}</span></div>`).join('')}</div>`) : '')
    + (k.bio ? sec('Bio', `<p style="margin:0;white-space:pre-line">${tx(k.bio)}</p>`, true) : '')
    + (k.tl && N.tl ? N.tl.sec(v, k, 'k') : '')
    + (k.people ? sec('Important people', `<p style="margin:0;white-space:pre-line">${tx(k.people)}</p>`) : '');
  return hero + wikiSec(v, k.id) + (body || `<div class="quiet full"><div class="art"></div><p>That’s all you know about ${esc(k.name)} so far.</p></div>`);
}
/* A character's lifetime stats, counted from the chat history the app already keeps: nothing new is saved and the GM does
   nothing. Only chats the character's player can read count (Everyone, their DM, their group chats and parties). */
/* a player character's face for the stats lists, found by the name their line showed: their short or full name gives
   their portrait and colour; an alias stays a plain initial so the list doesn't tell who was behind it */
const pcFace = n => { const c = N.pcs().find(x => x.built && (x.short === n || x.name === n)), p = c && G().P[c.player];
  return {name:n, portrait:c?.portrait || null, color:p?.color || c?.color || 'var(--ink-3)'}; };
N.charStats = function(c){
  const g = G(), key = 'pc:' + c.id, names = new Set([c.short, c.name].filter(Boolean)), seat = c.player;
  const sees = m => m.ch === 'table' || m.ch === 'dm-' + seat || (N.grpOf(m.ch)?.seats || []).includes(seat);
  const mineRoll = r => r.whoKey ? r.whoKey === key : names.has(r.who);
  const st = {rolls:0, succ:0, style:0, tie:0, fail:0, open:0, best:null, skills:{}, invokes:0, fp:0,
    fights:0, attacks:0, hits:0, hitStyle:0, hitBy:0, defended:0, kills:0, killed:[], out:0, cons:0,
    scenes:0, ic:0, places:{c:new Map(), t:new Map(), n:new Map()}, wheres:new Set(), npcs:new Map(), pcs:new Map(), met:0, heard:0, first:null};
  const lastClash = {}, fightIds = new Set(), prevLoc = {};
  /* a test fight's messages never count (they are removed when it ends) */
  const ms = g.msgs.filter(m => !m.tf && !m.test && sees(m)).sort((a, b) => a.t - b.t);
  for (const m of ms) {
    if (m.kind === 'roll' && m.roll && mineRoll(m.roll)) {
      const r = m.roll, o = N.outcome(r), tot = N.rollTotal(r);
      st.rolls++; st.skills[r.skill] = (st.skills[r.skill] || 0) + 1;
      st.invokes += r.invokes.filter(x => !x.by).length; st.fp += r.invokes.filter(x => !x.by && x.how === 'fp').length;
      if (!o) st.open++; else if (o.k === 'style') { st.succ++; st.style++; } else { st[o.k]++; if (o.mis) st.mis = (st.mis || 0) + 1; }
      if (!st.best || tot > st.best.tot) st.best = {tot, skill:r.skill, t:m.t};
      if (r.fight && m.fc) fightIds.add(m.fc);
      st.first = st.first ?? m.t;
    }
    if (m.kind === 'sys' && m.res && m.res.k === 'clash') {
      const [a, d] = m.res.rows || [], k = m.res.out?.k; lastClash[m.ch] = m.res;
      if (a && names.has(a.n)) { st.attacks++; if (k === 'hit') { st.hits++; if (/with style/.test(m.res.out.t)) st.hitStyle++; } }
      if (d && names.has(d.n)) { if (k === 'hit') st.hitBy++; else st.defended++; }
    }
    if (m.kind === 'sys' && !m.res && m.text) {
      const t = m.text, who = [...names].find(n => t.startsWith(n + ' '));
      const outM = /^(.+?) (?:can’t soak the \d+ shifts? and )?is taken out\.$/.exec(t);
      if (outM) {
        if (names.has(outM[1])) st.out++;
        else { const cl = /can’t soak/.test(t) && lastClash[m.ch]; if (cl && names.has(cl.rows?.[0]?.n) && cl.rows?.[1]?.n === outM[1]) { st.kills++; st.killed.push(outM[1].replace(/ \d+$/, '')); } }
      }
      if (who && / consequence\./.test(t) && / soaks the /.test(t)) st.cons++;
    }
    if ((m.kind === 'combat' || m.kind === 'fight') && !m.ck) {
      /* a fight counts when the character rolled in it or was attacked in it */
      const all = N.fightMsgs(m.cid);
      if (all.some(x => (x.kind === 'roll' && x.roll && mineRoll(x.roll)) || (x.kind === 'sys' && x.res?.k === 'clash' && (x.res.rows || []).some(r => names.has(r.n))))) st.fights++;
    }
    if (m.kind === 'scene' && m.scene) {
      st.scenes++;
      /* a visit counts only on arriving: a new scene in the same city as the last one is not another visit to it (a player
         caught this). Each level compares the whole path above it, so the same neighborhood name in another city still counts. */
      const L = m.scene.loc;
      if (L) { let path = ''; for (const k of N.LOCK) { path += '|' + (L[k]?.l || ''); if (L[k]?.l && path !== prevLoc[k]) st.places[k].set(L[k].l, (st.places[k].get(L[k].l) || 0) + 1); prevLoc[k] = path; } }
      if (m.scene.where) st.wheres.add(m.scene.where.trim());
    }
    if (m.kind === 'rp' && m.by === 'gm' && m.as && m.as !== 'Narrator') st.npcs.set(m.as, (st.npcs.get(m.as) || 0) + 1);
    /* Jack: other player characters who spoke in character where this one could hear, by the name the chat showed
       (an alias stays the alias, so a disguise isn't given away). Meta-only chats (Everyone) are table talk, not in character */
    if (m.kind === 'rp' && m.by !== 'gm' && m.by !== seat && !N.metaOnly(m.ch)) { const n = m.as || g.P[m.by]?.name; if (n) st.pcs.set(n, (st.pcs.get(n) || 0) + 1); }
    if (m.kind === 'rp' && m.by === seat) st.ic++;
  }
  for (const k of Object.values(g.known || {})) { if (k.met === 'met') st.met++; else if (k.met === 'heard') st.heard++; }
  /* Jake: the GM corrects a count that was missed or recorded wrong. c.sadj keeps only the GM's +/- on top of what is
     counted, so the history keeps counting and the correction stays. Place and NPC totals use their own keys */
  st.adj = Object.assign({}, c.sadj || {}); st.raw = {};
  for (const [k, d] of Object.entries(st.adj)) if (typeof st[k] === 'number') { st.raw[k] = st[k]; st[k] = Math.max(0, st[k] + (+d || 0)); }
  /* Jake: the GM adds or removes places and NPCs by name, and changes their counts: sadj.pc / pt / pn (countries, cities,
     neighborhoods) and sadj.np (NPCs who spoke) hold {name: +/-n}; a place or NPC whose count reaches 0 drops off the list */
  const byName = (map, d) => { for (const [n, x] of Object.entries(d || {})) { const t = (map.get(n) || 0) + (+x || 0); if (t > 0) map.set(n, t); else map.delete(n); } };
  byName(st.places.c, st.adj.pc); byName(st.places.t, st.adj.pt); byName(st.places.n, st.adj.pn); byName(st.npcs, st.adj.np); byName(st.pcs, st.adj.pp);
  st.nC = st.places.c.size; st.nT = st.places.t.size; st.nN = st.places.n.size; st.nNpc = st.npcs.size; st.nPc = st.pcs.size;
  return st;
};
function heroStats(v, c, mine){
  const s = N.charStats(c), own = c === mine, nm = esc(c.short || c.name), gm = isGM(v), ed = gm && !!v.ui.statEd;
  const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '–';
  /* GM fixing mode: every count gets − and +, and shows how far it is from what the history counted */
  const fix = (k, n) => !ed || !k ? `<b>${n}</b>` : `<span class="sfix"><button type="button" class="ibtn sm" data-a="sadj" data-c="${c.id}" data-k="${k}" data-d="-1" data-n="${n}" aria-label="One less"${n <= 0 ? ' disabled' : ''}>${IC('minus')}</button><b>${n}</b><button type="button" class="ibtn sm" data-a="sadj" data-c="${c.id}" data-k="${k}" data-d="1" aria-label="One more">${IC('plus')}</button>${s.adj[k] ? `<small class="sgm">GM ${s.adj[k] > 0 ? '+' : '−'}${Math.abs(s.adj[k])}</small>` : ''}</span>`;
  const tile = (n, l, ic, tone='', k) => `<div class="stile${tone ? ' ' + tone : ''}${ed && k ? ' ed' : ''}">${IC(ic)}${fix(k, n)}<span>${l}</span></div>`;
  const row = (l, n, sub='', k) => `<div class="srow${ed && k ? ' ed' : ''}"><span>${l}${sub ? `<small>${sub}</small>` : ''}</span>${fix(k, n)}</div>`;
  const fixed = Object.values(s.adj).some(x => x && typeof x === 'object' ? Object.values(x).some(y => +y) : +x);
  /* GM fixing mode for named lists (places, NPCs): each name gets − / + and a remove, and a box to add one the app missed */
  const nfix = (k, n, x) => `<span class="sfix"><button type="button" class="ibtn sm" data-a="sadjN" data-c="${c.id}" data-k="${k}" data-v="${esc(n)}" data-d="-1" aria-label="One less">${IC('minus')}</button><b>${x}</b><button type="button" class="ibtn sm" data-a="sadjN" data-c="${c.id}" data-k="${k}" data-v="${esc(n)}" data-d="1" aria-label="One more">${IC('plus')}</button><button type="button" class="ibtn sm sdel" data-a="sadjN" data-c="${c.id}" data-k="${k}" data-v="${esc(n)}" data-d="${-x}" aria-label="Remove ${esc(n)}" title="Remove">${IC('trash')}</button>${+(s.adj[k] || {})[n] ? `<small class="sgm">GM ${s.adj[k][n] > 0 ? '+' : '−'}${Math.abs(s.adj[k][n])}</small>` : ''}</span>`;
  const nlist = (map, k, ic, what, list) => `<div class="snames">${[...map].sort((a, b) => b[1] - a[1]).map(([n, x]) => `<div class="srow ed sname">${k === 'np' ? N.av({name:n, portrait:N.npcByName(n)?.portrait || null, color:'var(--c-npc)'}, 26) : k === 'pp' ? N.av(pcFace(n), 26) : IC(ic)}<span>${esc(n)}</span>${nfix(k, n, x)}</div>`).join('')}
    <div class="sadd"><input class="inp" id="sadd-${k}-${v.id}" placeholder="Add ${what}" autocomplete="off" aria-label="Add ${what}"${list ? ` list="${list}"` : ''}><button type="button" class="btn sm" data-a="sadjAdd" data-c="${c.id}" data-k="${k}">${IC('plus')}Add</button></div></div>`;
  const npcList = ed ? `<datalist id="sadl-${v.id}">${G().npcs.map(n => `<option value="${esc(n.name)}">`).join('')}</datalist><datalist id="sadp-${v.id}">${N.pcs().filter(x => x.built && x.id !== c.id).map(x => `<option value="${esc(x.short || x.name)}">`).join('')}</datalist>` : '';
  const decided = s.succ + s.tie + s.fail;
  const bar = decided ? `<div class="sbar" role="img" aria-label="${s.succ} successes, ${s.tie} ties, ${s.fail} fails">${[['succ', s.succ], ['tie', s.tie], ['fail', s.fail]].filter(x => x[1]).map(([k, n]) => `<i class="${k}" style="flex:${n}"></i>`).join('')}</div>
    <div class="skey"><span><i class="succ"></i>Success ${s.succ}${s.style ? ` <small>(${s.style} with style)</small>` : ''}</span><span><i class="tie"></i>Tie ${s.tie}</span><span><i class="fail"></i>Fail ${s.fail}${s.mis ? ` <small>(${s.mis} miserable)</small>` : ''}</span></div>` : '<p class="muted">No rolls against a difficulty yet.</p>';
  const topSk = Object.entries(s.skills).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const chips = (map, ic) => map.size ? `<div class="schips">${[...map].sort((a, b) => b[1] - a[1]).map(([n, x]) => `<span class="schip">${IC(ic)}${esc(n)}${x > 1 ? ` <small>×${x}</small>` : ''}</span>`).join('')}</div>` : '<p class="muted">None yet.</p>';
  const npcs = [...s.npcs].sort((a, b) => b[1] - a[1]), pcs = [...s.pcs].sort((a, b) => b[1] - a[1]);
  const who = (L, face) => L.length ? `<div class="snpcs">${L.slice(0, 6).map(([n, x]) => `<div class="snpc">${N.av(face(n), 30)}<span>${esc(n)}</span><small>${x} line${x === 1 ? '' : 's'}</small></div>`).join('')}</div>` : '';
  const kills = [...s.killed.reduce((m, n) => m.set(n, (m.get(n) || 0) + 1), new Map())];
  const head = `<div class="top ph" style="display:flex"><button type="button" class="ibtn" data-a="heroStats" data-v="" aria-label="Back to the character sheet">${IC('left')}</button><h1>${own ? 'My stats' : `${nm}’s stats`}</h1>${gm ? `<button type="button" class="btn sm${ed ? ' primary' : ''}" data-a="statEd" aria-pressed="${ed}">${IC(ed ? 'check' : 'pen')}${ed ? 'Done' : 'Fix numbers'}</button>` : ''}<button type="button" class="btn sm" data-a="heroStats" data-v="">${IC('x')}Close</button></div>`;
  const gmBar = gm ? `<div class="full sgmbar">${IC('info')}<span>${ed ? 'Tap − or + to fix a number the app missed or counted wrong. New play keeps counting on top of it.' : `Only you can fix these. ${esc(pn(c))} sees the fixed numbers.`}</span>${ed && fixed ? `<button type="button" class="btn sm ghost" data-a="sadjReset" data-c="${c.id}">${IC('undo')}Undo all fixes</button>` : ''}</div>` : '';
  return `<div class="scroll" data-sk="herostats" style="min-height:0">${head}
    <div class="sheetv stats">${gmBar}
      <section class="pc-hero full stathero" style="--who:${c.color}">${N.av(c, 64)}<div style="min-width:0"><h2>${esc(c.name)}</h2><div class="by">Lifetime stats${s.first ? ` · since ${new Date(s.first).toLocaleDateString(undefined, {month:'short', day:'numeric'})}` : ''}</div></div></section>
      <div class="full stiles">${tile(s.fights, 'Fights', 'swords', '', 'fights')}${tile(s.kills, 'Foes taken out', 'skull', 'hot', 'kills')}${tile(s.rolls, 'Rolls', 'dice', '', 'rolls')}${tile(pct(s.succ, decided), 'Success rate', 'check', 'good')}</div>
      <section class="sec"><h3>Rolls</h3>${bar}
        ${row('Rolls made', s.rolls, s.open ? `${s.open} with no difficulty to beat` : '', 'rolls')}${ed ? row('Successes', s.succ, '', 'succ') + row('Ties', s.tie, '', 'tie') + row('Fails', s.fail, '', 'fail') : ''}
        ${s.best ? row('Best roll', sgn(s.best.tot), esc(s.best.skill)) : ''}
        ${topSk.length ? row('Most used skill', esc(topSk[0][0]), topSk.map(([k, n]) => `${esc(k)} ${n}`).join(' · ')) : ''}
        ${row('Aspects invoked', s.invokes, s.fp ? `${s.fp} paid with a fate point` : '', 'invokes')}</section>
      <section class="sec"><h3>Fights</h3>
        ${row('Fights joined', s.fights, '', 'fights')}
        ${row('Attacks made', s.attacks, s.attacks ? `${pct(s.hits, s.attacks)} landed` : '', 'attacks')}
        ${row('Hits landed', s.hits, s.hitStyle ? `${s.hitStyle} with style` : '', 'hits')}
        ${row('Foes taken out', s.kills, kills.map(([n, x]) => esc(n) + (x > 1 ? ` ×${x}` : '')).join(' · '), 'kills')}
        ${row('Attacks turned aside', s.defended, '', 'defended')}
        ${row('Times hit', s.hitBy, s.cons ? `${s.cons} consequence${s.cons === 1 ? '' : 's'} taken` : '', 'hitBy')}${ed ? row('Consequences taken', s.cons, '', 'cons') : ''}
        ${row('Times taken out', s.out, '', 'out')}</section>
      <section class="sec"><h3>Travels</h3>
        ${row('Scenes played', s.scenes, '', 'scenes')}
        <div class="ssub"><span class="eyebrow">Countries · ${s.nC}</span>${ed ? nlist(s.places.c, 'pc', 'flag', 'a country') : chips(s.places.c, 'flag')}</div>
        <div class="ssub"><span class="eyebrow">Cities and towns · ${s.nT}</span>${ed ? nlist(s.places.t, 'pt', 'castle', 'a city or town') : chips(s.places.t, 'castle')}</div>
        ${s.places.n.size || ed ? `<div class="ssub"><span class="eyebrow">Neighborhoods · ${s.nN}</span>${ed ? nlist(s.places.n, 'pn', 'pin', 'a neighborhood') : chips(s.places.n, 'pin')}</div>` : ''}</section>
      <section class="sec"><h3>People</h3>
        ${row(own ? 'NPCs who spoke with you' : `NPCs who spoke with ${nm}`, s.nNpc)}
        ${ed ? `<div class="ssub"><span class="eyebrow">NPCs and lines</span>${nlist(s.npcs, 'np', 'npc', 'an NPC who spoke', 'sadl-' + v.id)}${npcList}</div>` : who(npcs, n => ({name:n, portrait:N.npcByName(n)?.portrait || null, color:'var(--c-npc)'}))}
        ${row(own ? 'Player characters who spoke with you' : `Player characters who spoke with ${nm}`, s.nPc)}
        ${ed ? `<div class="ssub"><span class="eyebrow">Player characters and lines</span>${nlist(s.pcs, 'pp', 'users', 'a player character who spoke', 'sadp-' + v.id)}</div>` : who(pcs, pcFace)}
        ${row('Characters met', s.met, s.heard ? `${s.heard} more heard of` : '', 'met')}
        ${row('Lines said in character', s.ic, '', 'ic')}</section>
      <p class="full muted sfoot">${IC('info')}Counted automatically from the chat history${fixed ? `, with a few numbers fixed by ${esc(N.gmName())}` : ''}. Wins and losses aren’t counted, because the app doesn’t record who won a fight.</p>
    </div></div>`;
}
/* phone, player: the sheet's items open in their own view with a way back */
N.heroBag = v => v.dev === 'phone' && !isGM(v) && v.ui.tab === 'hero';
function heroInv(v, c, mine){
  const own = c === mine;
  return `<div class="scroll" data-sk="heroinv" style="min-height:0"><div class="top ph" style="display:flex"><button type="button" class="ibtn" data-a="heroInv" data-v="" aria-label="Back to the character sheet">${IC('left')}</button><h1>${own ? 'My inventory' : `${esc(c.built ? c.short : pn(c))}’s inventory`}</h1><button type="button" class="btn sm" data-a="heroInv" data-v="">${IC('x')}Close</button></div>
    <div class="sheetv invv">${c.built
      ? N.invTab(v, c, false)
      : `<section class="sec"><p class="muted">${own ? `${esc(N.gmName())} hasn’t made your character card yet.` : 'No card yet.'}</p></section>`}</div></div>`;
}
/* Jake: situation aspects that stay on a character whatever the scene (Poisoned, Wanted in Port Naris). The GM writes them;
   a player sees their own. They are on offer when that character rolls and invokes */
function sitAspSec(v, o, own, edit){
  const L = o.sasp || [];
  if (!edit) return L.length ? `<section class="sec"><h3>Situation aspects</h3><div class="asps">${asps(L.map(a => ['Stays on them', a, N.aspFree(o, a)]))}</div></section>` : '';
  return `<section class="sec sasp"><h3>Situation aspects <small class="muted" style="font:600 12px/1.3 var(--f-ui);text-transform:none;letter-spacing:0">stay on them in every scene</small></h3>
    <div class="sasp-l">${L.map((a, i) => `<span class="alv"><input class="inp" id="sasp-${i}-${esc(o.id)}-${v.id}" data-i="sasp" ${own} data-x="${i}" value="${esc(a)}" placeholder="e.g. Poisoned" maxlength="80" autocomplete="off">${a.trim() ? N.freeBtn(own, `data-x="${i}"`, N.aspFree(o, a), a) : ''}<button type="button" class="xb" data-a="saspDel" ${own} data-x="${i}" aria-label="Remove this aspect">${IC('x')}</button></span>`).join('')}
    <button type="button" class="btn sm ghost" data-a="saspAdd" ${own}>${IC('plus')}Add situation aspect</button></div></section>`;
}
const asps = list => list.filter(x => x[1]).map(([k,a,f],i)=>`<span class="icard${k ? '' : ' nk'}" style="--rot:${[-.6,.5,-.3][i%3]}deg">${k ? `<span class="k">${k}</span>` : ''}<span>${N.emoText(N.linkText(a))}</span>${f ? `<span class="fi" title="${f} free invoke${f > 1 ? 's' : ''}">${'<i></i>'.repeat(f)}</span>` : ''}</span>`).join('');
/* Jake 2026-11-29: the GM's free invokes button beside a situation aspect or a consequence on a card: each tap adds one, back to none after the most */
N.freeBtn = (own, at, n, what) => `<button type="button" class="afree" data-a="aspFree" ${own} ${at} aria-label="Free invokes on ${esc(what)}: ${n}. Tap to add one" title="Free invokes: tap to add one">${n ? '<i></i>'.repeat(n) : `${IC('plus')}<em>Free invoke</em>`}</button>`;
N.freeDots = n => n ? `<span class="afdots" title="${n} free invoke${n > 1 ? 's' : ''}">${'<i></i>'.repeat(n)}</span>` : '';
/* the +0 rung: "Everything else" opens to name those skills (every skill on the card at +0, plus each mundane skill the card
   doesn't list). Only the GM and the card's own player get here (others see a revealed card in knownBody), so nothing secret shows.
   Open or shut per card and per device (ui.sk0). btn draws one skill like the other rungs do. */
/* under a player character's skill: its disciplines, and (Jake 2026-12-01) under Resources the gold refresh it gives */
const pcSub = (c, n) => { const t = N.discOf(c, n).join(', '), gr = n === 'Resources' ? `Gold refresh = ${N.goldRefresh((c.skills || {}).Resources)}` : '';
  return t || gr ? `<small style="color:var(--ink-3);font-weight:600">${esc([t, gr].filter(Boolean).join(' · '))}</small>` : ''; };
function zeroRung(v, c, btn){
  const zs = N.revSkills(c).filter(([, x]) => x === 0).map(([n]) => n), open = !!(v.ui.sk0 || {})[c.id];
  return `<div class="rung r0"><span class="lv"><b>+0</b>Mediocre</span><span class="sks">${zs.length
    ? `<button type="button" class="sk0" data-a="sk0" data-v="${esc(c.id)}" aria-expanded="${open}" title="${open ? 'Hide' : 'Show'} the +0 skills">Everything else<span class="n">${zs.length}</span>${IC('caret')}</button>${open ? zs.map(btn).join('') : ''}`
    : '<span class="muted" style="font-weight:600;font-size:13px;padding:8px 0">Everything else</span>'}</span></div>`;
}
N.sheetBody = function(v, c){
  const g = G(), gm = isGM(v), mine = c.player === v.role;
  const who = `--who:${c.color}`;
  if (!c.built) return `<div class="pc-hero full" style="${who}">${N.av({name:pn(c),color:c.color},84)}<div><h2>${esc(pn(c))}’s character</h2><div class="by">${gm?'Not made yet.':mine?`${esc(N.gmName())} will make your character card.`:'Not made yet.'}</div></div></div>
    ${gm?`<div class="full" style="display:flex;justify-content:center"><button type="button" class="btn primary lg spark" data-a="pcEdit" data-v="${c.id}">${IC('pen')}Make ${esc(pn(c))}’s card</button></div>`:''}
    <div class="quiet full"><div class="art"></div><p>${gm?'Name, age, aspects, skills, stunts and fate points. The player gets a note when it’s ready.':'It shows up here as soon as it’s ready.'}</p></div>`;
  const rungs = [8,7,6,5,4,3,2,1,-1].map(x => [x, Object.entries(c.skills).filter(([,y]) => y === x).map(([n]) => n)]).filter(r => r[1].length);
  const canRoll = gm, edit = mine || gm;
  /* the GM and the character's own player see its aliases and other pictures (Jake, Nov 25); tap a picture to look at it */
  const cx = gm || mine ? N.withX(c) : c, all = N.npcPics(cx), pi = Math.min(((v.ui.kPic || {})[c.id]) || 0, Math.max(all.length - 1, 0)), face = pi ? {...c, portrait:all[pi]} : c;
  const strip = all.length > 1 ? `<div class="kpics" role="group" aria-label="Pictures of ${esc(c.name)}">${all.map((p, i) => `<button type="button" data-a="kPic" data-v="${esc(c.id)}" data-n="${i}" aria-pressed="${i === pi}" aria-label="${i ? 'Picture ' + (i + 1) : 'Main portrait'}">${N.av({name:c.name, portrait:p, color:c.color}, 40)}</button>`).join('')}</div>` : '';
  return `<section class="pc-hero full" style="${who}">
      ${mine && !gm ? `<button type="button" class="facebtn" data-a="sheet" data-v="myFace" aria-label="Change my picture">${N.av(face,84)}<span class="badge">${IC('image')}</span></button>` : N.av(face,84)}
      <div style="min-width:0"><h2>${esc(c.name)}</h2>${mine ? '' : `<div class="by">Played by ${esc(pn(c))}</div>`}${cx !== c ? N.alsLine(cx) : ''}${strip}</div>
      <div class="fp"><div class="res"><div><span class="eyebrow">Fate points · refresh ${c.refresh}</span><div class="coins">${coinsHtml(c, gm)}</div></div>${goldHtml(c, 'c', gm)}${gm ? N.xferBtn('c', c.id) : ''}</div>${N.debtsHtml(c, 'c', gm, v)}${gm?`<div class="gmbar"><button type="button" class="btn sm" data-a="pcEdit" data-v="${c.id}">${IC('pen')}Edit card</button>${revBtn(c.id)}<button type="button" class="btn sm" data-a="pcToNpc" data-v="${c.id}" title="Make a new NPC card from this sheet">${IC('npc')}Copy as NPC</button><button type="button" class="btn sm danger" data-a="sheet" data-v="pcDel" data-c="${c.id}">${IC('trash')}Delete</button></div>`:''}</div>
    </section>
    ${c.lvl && ((mine && !gm) || (gm && v.ui.tab === 'cast')) ? (() => { const lv = c.lvl, left = lv.pts - N.lvlSpent(lv), sent = lv.st === 'sent';
      return `<button type="button" class="bigcta lvcta full${sent ? ' sent' : ''}" data-a="sheet" data-v="${gm ? 'lvlRev' : 'lvlUp'}" data-c="${esc(c.id)}"><span class="ic">${IC('star')}</span><span><b>${gm ? (sent ? 'Level up to approve' : 'Level up given') : sent ? 'Level up sent' : 'Level up!'}</b><small>${gm ? (sent ? `${esc(c.short)} spent ${lv.pts} points. Review and approve.` : `${esc(c.short)} has ${left} of ${lv.pts} points left to spend.`) : sent ? `Waiting for ${esc(N.gmName())} to approve.` : `${N.LVL[lv.k]?.[0] || 'Level up'}: ${left} point${left === 1 ? '' : 's'} to spend.`}</small></span>${IC('right')}</button>`; })() : ''}
    ${gm && v.ui.tab === 'cast' && v.ui.castSel === c.id ? `<div class="full statrow"><button type="button" class="btn statbtn" data-a="heroStats" data-v="${c.id}">${IC('scroll')}Stats</button></div>` : ''}
    ${(v.ui.tab === 'hero' || v._pane === 'hero') && mine && !gm ? `<div class="full statrow"><button type="button" class="btn statbtn" data-a="heroStats" data-v="${c.id}">${IC('scroll')}Stats</button><button type="button" class="btn statbtn" data-a="makerOpen" data-v="${c.id}">${IC('hero')}Figure</button></div>` : ''}
    ${wikiSec(v, c.id)}
    <section class="sec"><h3>Aspects</h3><div class="asps">${asps(N.pcAspects(c).map(a => ['', a])) || '<p class="muted">None yet.</p>'}</div></section>
    ${sitAspSec(v, c, `data-c="${c.id}"`, gm)}
    <section class="sec"><h3>Skills</h3><div class="lad">${rungs.map(([x,ns]) => `<div class="rung${x < 0 ? ' neg' : ''}"><span class="lv"><b>${sgn(x)}</b>${ladderWord(x)}</span><span class="sks">${ns.map(n => canRoll ? `<button type="button" data-a="roll" data-skill="${esc(n)}" data-c="${c.id}">${esc(n)}${pcSub(c, n)}${fateDie.replace('<svg','<svg style="width:14px;height:14px;color:var(--ink-4)"')}</button>` : `<button type="button" disabled>${esc(n)}${pcSub(c, n)}</button>`).join('')}</span></div>`).join('')}${zeroRung(v, c, n => canRoll ? `<button type="button" data-a="roll" data-skill="${esc(n)}" data-c="${c.id}">${esc(n)}${pcSub(c, n)}${fateDie.replace('<svg','<svg style="width:14px;height:14px;color:var(--ink-4)"')}</button>` : `<button type="button" disabled>${esc(n)}${pcSub(c, n)}</button>`)}</div></section>
    <section class="sec"><h3>Stress</h3><div class="stress2">${[['phys','Physical','Strength'],['ment','Mental','Will']].map(([k,l,s]) => `<div class="trk"><span class="eyebrow">${l} <span style="letter-spacing:0;text-transform:none;font-weight:600">· from ${s}</span></span><div class="boxes">${c.stressV[k].map((x,i)=>`<button type="button" class="sbox${c.stress[k][i]?' on':''}" ${gm?`data-a="stress" data-c="${c.id}" data-k="${k}" data-i="${i}"`:'disabled'} aria-pressed="${!!c.stress[k][i]}" aria-label="${l} ${x}">${x}</button>`).join('')}</div></div>`).join('')}</div></section>
    <section class="sec"><h3>Consequences</h3><div class="cons">${N.consSlots(c.skills).map(sl => `<div class="con">${conLv(sl)}${gm?`<div class="con-v"><input class="inp" id="con-${sl.k}-${c.id}-${v.id}" data-i="con" data-c="${c.id}" data-k="${sl.k}" value="${esc(c.cons[sl.k]||'')}" placeholder="Empty">${c.cons[sl.k] ? N.conStEd(`data-c="${c.id}"`, sl, N.conSt(c, sl.k), c) : ''}</div>`:`<span class="slot${c.cons[sl.k]?' full':''}">${esc(c.cons[sl.k])||'Empty'}${N.conTag(N.conSt(c, sl.k))}${N.kindTag(c, sl.k)}${N.freeDots(N.aspFree(c, c.cons[sl.k]))}</span>`}</div>`).join('')}</div></section>
    <section class="sec"><h3>Weapons and armor</h3><p class="gearln">${IC('sword')}Melee weapon <b>${sgn(+c.gearAtk||0)}</b><span class="muted">Fighting, shifts added to a hit</span></p><p class="gearln">${IC('target')}Ranged weapon <b>${sgn(+c.gearRng||0)}</b><span class="muted">Shooting, added to the roll</span></p><p class="gearln">${IC('arrowR')}Ranged ammo <b>${sgn(+c.gearAmmo||0)}</b><span class="muted">Shooting, shifts added to a hit</span></p><p class="gearln">${IC('shieldU')}Armor <b>${sgn(+c.gearDef||0)}</b><span class="muted">shifts taken off a hit</span></p></section>
    <section class="sec"><h3>Stunts</h3>${c.stunts.map(([n,d]) => `<div class="stunt"><b>${N.emoText(N.linkText(n))}</b><p>${N.emoText(N.linkText(d))}</p></div>`).join('') || '<p class="muted">None yet.</p>'}</section>
    <section class="sec full"><h3>Bio</h3>${noteBox(v, c, 'bio', edit, 'Who they are, where they come from, what they look like…')}</section>${N.tl ? N.tl.sec(v, c, 'c') : ''}
    <section class="sec"><h3>Important people</h3>${noteBox(v, c, 'people', edit, 'Family, friends, rivals, debts… one per line')}</section>
    ${N.heroBag(v) ? '' : `<section class="sec"><h3>Inventory</h3>${gm || c.invText ? noteBox(v, c, 'invText', gm, 'What they carry. The player can read this.') : ''}${invList(v, c, gm)}</section>`}`;
};
/* the wiki pages the GM linked to a card, as a row of links. The GM links and unlinks them here; players see the ones they can read */
const wikiSec = (v, id) => { const es = N.cardWiki(id), gm = isGM(v); if (!es.length && !gm) return '';
  return `<section class="sec full"><h3>Wiki pages</h3><div class="wlinks">${es.map(e => `<span class="wlk"><a class="wl" data-a="wiki" data-v="${e.id}">${IC(N.catIcon(e.cat))}${esc(e.title)}</a>${gm ? `<button type="button" class="ibtn sm" data-a="wlTog" data-c="${esc(id)}" data-v="${e.id}" aria-label="Unlink ${esc(e.title)}" title="Unlink">${IC('x')}</button>` : ''}</span>`).join('')}${gm ? `<button type="button" class="btn sm" data-a="pop" data-v="wlAdd" data-c="${esc(id)}">${IC('link')}Link a wiki page</button>` : ''}</div>${gm && !es.length ? '<p class="muted" style="margin:8px 0 0;font:600 12.5px/1.4 var(--f-ui)">Entries about them. Players see the ones they can read.</p>' : ''}</section>`; };
/* GM: show single parts of this card to chosen players */
const revBtn = id => { const n = N.revSeats(id).length; return `<button type="button" class="btn sm" data-a="revOpen" data-v="${esc(id)}">${IC('eye')}Reveal${n ? ` <span class="tag" style="height:16px">${n}</span>` : ''}</button>`; };
const conLv = sl => `<span class="lv"><b>${sl.l}</b>${sl.lo}–${sl.hi} shifts${sl.only?`<small style="display:block;color:var(--gold-tx);margin-top:2px">${sl.only} only</small>`:''}</span>`;
N.conLv = conLv;
/* a free-text box on a card the player and GM can both write in (inventory notes: GM only) */
const noteBox = (v, c, k, edit, ph) => edit ? `<textarea class="inp" id="cn-${k}-${c.id}-${v.id}" data-i="cnote" data-c="${c.id}" data-k="${k}" rows="3" placeholder="${ph}">${esc(c[k]||'')}</textarea>`
  : c[k] ? `<p style="margin:0;white-space:pre-line">${N.emoText(N.linkText(c[k]))}</p>` : '<p class="muted">Nothing yet.</p>';
/* the items the GM hands out; only the GM changes them */
function invList(v, c, gm, owner){
  /* Jake 2026-12-02: the items sort themselves into Jake's item kinds (N.ITEMK order), a heading per kind; inside a kind,
     equipped first, then A to Z. Indexes stay the card's own, so every button still points at the right row */
  const {own, key, rowHtml} = invRows(v, c, gm, owner, true);
  const by = {}; (c.inv || []).forEach((r, i) => { const k = N.rowKind(r); (by[k] = by[k] || []).push([r, i]); });
  const eq = r => !!(N.invX(r).eq || N.invX(r).eq2), nm = r => String(r[0] || '').toLowerCase();
  const groups = N.ITEMK.filter(([k]) => by[k]).map(([k, l, ic]) => `<div class="inv-h">${IC(ic)}${esc(l)} <small class="inv-hn">${by[k].length}</small></div><div class="inv">${by[k].sort(([a], [b]) => (eq(b) - eq(a)) || nm(a).localeCompare(nm(b))).map(([r, i]) => rowHtml(r, i)).join('')}</div>`).join('');
  return `${groups || `<div class="inv"><p class="muted">${gm?'No items yet.':`No items yet. ${esc(N.gmName())} adds them here.`}</p></div>`}
      ${invAddBox(v, c, gm, own, key)}`;
}
const invAddBox = (v, c, gm, own, key) => gm?`<div class="invadd"><input class="inp" id="inv-${key}-${v.id}" placeholder="Add an item, e.g. Silver dagger" aria-label="Item name"${N.catItems().length ? ` list="itcat-${v.id}" autocomplete="off"` : ''}>${N.catItems().length ? `<datalist id="itcat-${v.id}">${N.catItems().map(it => `<option value="${esc(it.name)}">${esc(N.itemKind(it.kind)[1])}</option>`).join('')}</datalist>` : ''}<input class="inp" id="invq-${key}-${v.id}" data-i="invQ" type="number" min="1" value="${v.ui.invQ||1}" aria-label="How many"><button type="button" class="btn sm" data-a="invAdd" ${own}>${IC('plus')}Add</button><input class="inp" id="invd-${key}-${v.id}" placeholder="What it does (optional), e.g. Melee 1" aria-label="Item note" style="grid-column:1/-1"></div>${c.player?`<p class="muted" style="margin:6px 0 0;font:600 12px/1.4 var(--f-ui)">Changes post a note in ${esc(pn(c))}’s private chat.</p>`:''}`:'';
/* one inventory row, with the GM's buttons (equip, −/+, transfer, edit, remove) */
function invRows(v, c, gm, owner, inCat){
  /* owner: an NPC being made or edited keeps its items on the draft (data-nd) until it is saved */
  const own = owner || (c.player ? `data-c="${c.id}"` : `data-n="${c.id}"`), key = owner ? 'nd' : c.id;
  const ed = v.ui.invEdit;
  /* Jake's rule: weapons and armor get their own list, each with an Equipped switch (GM) and, for ammo and thrown weapons, an ammo count */
  const rowHtml = ([n,q,d,ic],i) => { const row = c.inv[i], x = N.invX(row), canEq = gm && !owner && (!!N.itemSlot(N.rowItem(row)) || N.isClothingRow(row));
    return gm && ed && ed.key === key && ed.i === i ? invEditRow(v, key, own, i, ed.n ?? n, ed.q ?? q, ed.d ?? d, ed.ic ?? ic, N.rowItem(row) ? null : ed.k ?? (x.k || '')) : `<div class="it${x.eq ? ' eq' : ''}">${N.itemPic(row)}<span><b>${N.emoText(N.marks(esc(n)))}</b>${(cl => cl && !(inCat && cl === N.itemKind(N.rowKind(row))[1]) ? `<span class="icl">${esc(cl)}</span>` : '')(N.rowClass(row))}${x.eq ? ' <span class="eqtag">Equipped</span>' : ''}${d?`<small>${N.emoText(N.marks(esc(d)))}</small>`:''}${N.bookLink(v, row, c)}${N.invGm(v, row)}${x.am != null ? `<span class="ammo"><span class="eyebrow">Ammo</span>${gm ? `<button type="button" data-a="invAmmo" ${own} data-i="${i}" data-d="-1" aria-label="One less ammo" ${x.am <= 0 ? 'disabled' : ''}>−</button>` : ''}<b>${x.am}</b><small>of ${N.AMMO_MAX}</small>${gm ? `<button type="button" data-a="invAmmo" ${own} data-i="${i}" data-d="1" aria-label="One more ammo" ${x.am >= N.AMMO_MAX ? 'disabled' : ''}>+</button>` : ''}</span>` : ''}</span><span class="q">×${q}</span>${gm?`<span class="mini">${canEq ? `<button type="button" class="eqb" data-a="invEquip" ${own} data-i="${i}" aria-pressed="${!!x.eq}" aria-label="${x.eq ? 'Unequip' : 'Equip'} ${esc(n)}" title="${x.eq ? 'Unequip' : 'Equip'}">${IC(x.eq ? 'check' : 'hand')}</button>` : ''}<button type="button" data-a="invQty" ${own} data-i="${i}" data-d="-1" aria-label="One fewer ${esc(n)}">−</button><button type="button" data-a="invQty" ${own} data-i="${i}" data-d="1" aria-label="One more ${esc(n)}">+</button>${!owner ? `<button type="button" data-a="invTransfer" ${own} data-i="${i}" aria-label="Transfer ${esc(n)}">${IC('right')}</button>` : ''}<button type="button" data-a="${owner ? 'invEdit' : 'invFull'}" ${own} data-i="${i}" aria-label="Edit ${esc(n)}" title="Edit everything about this item">${IC('pen')}</button><button type="button" data-a="invDel" ${own} data-i="${i}" aria-label="Remove ${esc(n)}">${IC('x')}</button></span>`:''}</div>`; };
  return {own, key, rowHtml};
}
/* the GM changes an item in place: name, how many, what it does and its picture */
const INV_IC = ['bag','sword','helm','potion','coins','scroll','drink','boots','knuckles','skull'];
const invEditRow = (v, key, own, i, n, q, d, ic, k) => `<div class="it ied">
  <div class="ied-ics" role="group" aria-label="Picture">${INV_IC.map(x => `<button type="button" data-a="invIc" data-v="${x}" aria-pressed="${(ic || 'bag') === x}" aria-label="${x}">${IC(x)}</button>`).join('')}</div>
  ${k != null ? `<label class="ied-k"><span class="eyebrow">Kind</span><select class="inp" id="iek-${key}-${v.id}" data-i="ie" data-k="k" aria-label="Kind"><option value="">From its picture</option>${N.ITEMK.map(([kk, l]) => `<option value="${kk}"${k === kk ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>` : ''}
  <div class="invadd" style="margin:0"><input class="inp" id="ien-${key}-${v.id}" data-i="ie" data-k="n" value="${esc(n)}" placeholder="Item name" aria-label="Item name"><input class="inp" id="ieq-${key}-${v.id}" data-i="ie" data-k="q" type="number" min="0" value="${q}" aria-label="How many"><span></span>
  <input class="inp" id="ied-${key}-${v.id}" data-i="ie" data-k="d" value="${esc(d || '')}" placeholder="What it does (optional)" aria-label="Item note" style="grid-column:1/-1"></div>
  <div class="ied-act"><button type="button" class="btn sm ghost" data-a="invEditCancel">Cancel</button><button type="button" class="btn sm primary" data-a="invSave" ${own} data-i="${i}">${IC('check')}Save</button></div></div>`;
N.invList = invList;
/* GM only (Jake): the catalog's GM notes on an inventory item, looked up live by its name and never saved on the row,
   so players' devices never get them. '' for players, items not in the catalog, and catalog items without notes */
N.invGm = (v, row) => { const it = v && isGM(v) && (N.rowItem(row) || N.shopOwnGm(row && row[0])); return (it && (it.gm || '').trim() ? `<span class="inv-gm" title="Only you see this">${IC('lock').replace('<svg', '<svg aria-hidden="true"')}<span><b>GM notes</b>${N.emoText(N.marks(esc(it.gm.trim())))}</span></span>` : '') + N.invPv(v, row && row[0]); };
/* an item made in a store (not in the catalog) keeps its GM notes there: found by name in the GM's stores and saved stores */
N.shopOwnGm = name => { const g = G(), nm = String(name || '').toLowerCase(); if (!nm) return null;
  for (const s of [...Object.values(g.shops || {}), ...(g.shopLib || [])]) { const x = (s && s.items || []).find(y => y.own && y.gm && y.name.toLowerCase() === nm); if (x) return x; } return null; };
/* the catalog's notes for some players only (N.itemPvFor), by item name. The GM sees every note with who it is for;
   a player sees only the ones sent to them (G.ivMine, from their own only/<seat>) */
N.invPv = (v, name) => {
  if (!v || !name) return '';
  const box = (who, t) => `<span class="inv-gm inv-pv" title="${esc(who)}">${IC('eye').replace('<svg', '<svg aria-hidden="true"')}<span><b>${esc(who)}</b>${N.emoText(N.marks(esc(t)))}</span></span>`;
  if (isGM(v)) { const it = N.itemByName(name); return it ? N.itemPvOk(it).map(p => { const ss = (p.see || []).filter(s => G().P[s]); return box(ss.length ? `Only ${N.namesList(ss)} ${ss.length > 1 ? 'see' : 'sees'} this` : 'Nobody picked yet · only you see it', p.text.trim()); }).join('') : ''; }
  return ((G().ivMine || {})[N.pvKey(name)] || []).map(t => box('Only you see this', t)).join('');
};
/* ---------- the Inventory tab (Jack, 2026-11-13): the character's figure, what they have equipped, then every item in
   bubbles by Jake's item kinds (N.ITEMK). Kinds with nothing in them are greyed out at the end. The rows and the GM's
   buttons are the same as on the sheet (invRows). ---------- */
/* ---------- Equipment (Jack, 2026-12-14): a classic RPG paper doll. The character's full-body figure from the 3D maker, and
   a box per place things are worn or held, each with a thin line to that spot on the body. Weapons and armor keep the
   slots the card's ratings come from (N.SLOTS); clothing goes on the head, the body or the feet.
   The figure is a still the maker saves with the look (c.figShot = {src, a: width/height, p: {spot:[x,y] 0..1}}); the
   spots are where the maker found the bones, so the lines land on the hands and feet of any race or height. ---------- */
const DOLL = {   /* slot: [label when empty, icon, spot on the body] */
  head:['Head','helm','head'], clothes:['Clothes','person','waist'], armor:['Armor','shieldU','chest'], melee:['Main hand','sword','handR'],
  off:['Off hand','defend','handL'], ranged:['Ranged','target','back'], ammo:['Ammo','arrowR','hip'], feet:['Feet','boots','foot']};
/* where each layout puts the boxes: 'both' = a column each side of the figure, 'side' = one column on the right (mirrored
   figure, so the main hand is the near one) */
const DOLL_LAY = {both:{l:['head','armor','melee','feet'], r:['ranged','clothes','off','ammo']}, side:{r:['head','ranged','armor','clothes','melee','off','ammo','feet']}};
/* a stand-in's spots when the figure has none saved */
const DOLL_SPOTS = {head:[.5,.07], chest:[.5,.27], waist:[.6,.38], handR:[.1,.5], handL:[.9,.5], back:[.78,.22], hip:[.67,.5], footR:[.29,.9], footL:[.69,.9]};
const WEAR_RX = {head:/\b(hats?|hoods?|helms?|helmets?|caps?|circlets?|crowns?|coifs?|cowls?|bandanas?|masks?|veils?|headbands?)\b/i, feet:/\b(boots?|shoes?|sandals?|slippers?|greaves|sabatons)\b/i};
/* where a worn clothing row goes: the GM's pick (x.wr), else guessed from its name */
N.wearSlot = row => { const x = N.invX(row); if (x.wr) return x.wr; return WEAR_RX.head.test(row[0]) ? 'head' : WEAR_RX.feet.test(row[0]) ? 'feet' : 'clothes'; };
N.figShot = c => (c && c.figShot && c.figShot.src) ? c.figShot : null;
function dollFill(c){
  const rows = (c.inv || []).map((r, i) => [r, i]), eq = rows.filter(([r]) => N.invX(r).eq || N.invX(r).eq2), used = new Set(), S = {};
  const put = (k, pr) => { (S[k] = S[k] || []).push(pr); used.add(pr[1]); };
  eq.forEach(pr => { const [r] = pr, sl = N.rowSlot(r), x = N.invX(r);
    if (sl === 'melee') put(x.eq2 && !x.eq ? 'off' : 'melee', pr); else if (sl === 'shield') put('off', pr);
    else if (sl) put(sl, pr); else if (N.rowKind(r) === 'clothing') put(N.wearSlot(r), pr); });
  /* two melee weapons held at once: the second goes in the off hand */
  if ((S.melee || []).length > 1 && !(S.off || []).length) S.off = S.melee.splice(1, 1);
  return {S, other:eq.filter(pr => !used.has(pr[1])).map(([r]) => r)};
}
const DOLL_RATE = {melee:'gearAtk', ranged:'gearRng', ammo:'gearAmmo', armor:'gearDef', off:'shield'};
function invDoll(v, c, gm){
  const lay = v.ui.dollLay === 'side' ? 'side' : 'both', L = DOLL_LAY[lay], ph = v.dev === 'phone';
  const shot = N.figShot(c), A = shot ? +shot.a || .47 : .47, P = {...DOLL_SPOTS, ...(shot && shot.p || {})};
  const {S, other} = dollFill(c), sel = (v.ui.dollSel || {})[c.id] || '';
  /* the panel's shape is fixed (aspect-ratio), so every box, the figure and the lines can be placed in percent at render time */
  const R = lay === 'both' ? (ph ? .8 : .9) : (ph ? .8 : 1.1);
  /* a wide figure (a centaur) gets shorter so it never runs under the boxes */
  const FH = Math.min(88, (lay === 'both' ? 46 : 50) * R / A), FY = 6.5 + (88 - FH) / 2, FW = FH * A / R;
  const E = 3, col = (lay === 'both' ? (100 - FW) / 2 - 1 : 100 - FW - 6) - E, FX = lay === 'both' ? 50 - FW / 2 : 2;
  /* one column (mirrored figure): the quiver, the bow on the back and the feet use the near side, so only the off hand's line crosses */
  const mir = lay === 'side', spot = (k, side) => { let [x, y] = P[k === 'foot' ? (side === 'l' ? 'footR' : 'footL') : k] || [.5, .5]; if (mir) { x = 1 - x; if (['hip', 'back', 'foot', 'waist'].includes(k)) x = Math.max(x, 1 - x); } return [FX + x * FW, FY + y * FH]; };
  const svg = [], dots = [];
  const box = (k, side, i, n) => {
    const [lab, ic, sp] = DOLL[k], its = S[k] || [], rk = DOLL_RATE[k], rate = rk ? +c[rk] || 0 : 0;
    const y = 9 + 82 * (i + .5) / n, [ax, ay] = spot(sp, side), x0 = side === 'l' ? E + col : 100 - E - col, st = side === 'l' ? x0 + 2.4 : x0 - 2.4;
    const on = its.length > 0, set = !on && rate;
    svg.push(`<polyline class="${on ? 'on' : set ? 'set' : 'off'}" points="${x0.toFixed(2)},${y.toFixed(2)} ${st.toFixed(2)},${y.toFixed(2)} ${ax.toFixed(2)},${ay.toFixed(2)}"/>`);
    dots.push(`<i class="${on || set ? 'on' : ''}" style="left:${ax.toFixed(2)}%;top:${ay.toFixed(2)}%"></i>`);
    const first = its[0] && its[0][0], am = first ? N.invX(first).am : null, silver = (k === 'melee' && c.silverAtk) || (k === 'ammo' && c.silverAmmo);
    const pos = `style="${side === 'l' ? 'left' : 'right'}:${E}%;width:${col.toFixed(2)}%;top:${y.toFixed(2)}%"`;
    const inner = on ? `${N.itemPic(first)}<span class="dn"><b>${N.emoText(N.marks(esc(first[0])))}</b>${its.length > 1 ? `<small>+${its.length - 1} more</small>` : ''}${am != null ? `<span class="gpips" aria-label="${am} of ${N.AMMO_MAX} ammo">${Array.from({length:N.AMMO_MAX}, (_, j) => `<i class="${j < am ? 'on' : ''}"></i>`).join('')}</span>` : ''}</span>`
      : `<span class="ipic de">${IC(ic)}</span><span class="dn"><b>${lab}</b></span>`;
    return `<button type="button" class="dbox ${side}${on ? ' on' : set ? ' set' : ''}${sel === k ? ' sel' : ''}" data-a="dollSel" data-c="${c.id}" data-v="${k}" aria-pressed="${sel === k}" aria-label="${esc(lab)}: ${on ? esc(its.map(([r]) => r[0]).join(', ')) : 'empty'}" ${pos}>${inner}${rate ? `<span class="dr">${sgn(rate)}</span>` : ''}${silver ? `<span class="dsv" title="Silver">${IC('sparkle')}</span>` : ''}</button>`;
  };
  const cols = Object.entries(L).map(([side, ks]) => ks.map((k, i) => box(k, side, i, ks.length)).join('')).join('');
  const box2 = `left:${FX.toFixed(2)}%;top:${FY.toFixed(2)}%;width:${FW.toFixed(2)}%;height:${FH.toFixed(2)}%`, sh = u => esc(N.show ? N.show(u) : u);
  /* the maker saves the colours as a JPEG and the see-through edge as a small mask (iPhones can't save WebP) */
  const fig = shot ? `<img class="dfig${mir ? ' mir' : ''}${shot.m ? ' mk' : ''}" src="${sh(shot.src)}" alt="" style="${box2}${shot.m ? `;--fm:url('${sh(shot.m)}')` : ''}">`
    : `<span class="dfig none" style="${box2}">${IC('hero')}</span>`;
  const mine = c.player === v.role && !gm;
  return `<section class="sec inv-doll"><div class="dhead"><h3>${IC('swords')}Equipment</h3>${goldHtml(c, 'c', false)}${mine ? `<button type="button" class="ibtn dmk" data-a="makerOpen" aria-label="Change my figure" title="Change my figure">${IC('pen')}</button>` : ''}</div><div class="doll ${lay}" style="aspect-ratio:${R}">
      <div class="dback" aria-hidden="true"></div>${fig}
      <svg class="dlines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${svg.join('')}</svg><div class="ddots" aria-hidden="true">${dots.join('')}</div>
      ${cols}
    </div>${sel ? dollInfo(v, c, gm, sel, S) : ''}
    ${other.length ? `<p class="gmore">${IC('check')}Also equipped: ${other.map(r => `<b>${N.emoText(N.marks(esc(r[0])))}</b>`).join(', ')}</p>` : ''}</section>`;
}
/* a tapped box: what is there and what it does */
const DOLL_HOW = {melee:'Fighting · shifts added to a hit', off:'+1 when defending', ranged:'Shooting · added to the roll', ammo:'Shooting · shifts added to a hit', armor:'Shifts taken off a hit'};
function dollInfo(v, c, gm, k, S){
  const its = S[k] || [], rk = DOLL_RATE[k], rate = rk ? +c[rk] || 0 : 0, how = k === 'off' && its[0] && N.rowSlot(its[0][0]) === 'melee' ? 'Second weapon' + (+c.gearAtk2 ? ` ${sgn(+c.gearAtk2)}` : '') : DOLL_HOW[k];
  const silver = (k === 'melee' && c.silverAtk) || (k === 'ammo' && c.silverAmmo);
  const row = ([r]) => { const cl = N.rowClass(r); return `<div class="di-it">${N.itemPic(r)}<span><b>${N.emoText(N.marks(esc(r[0])))}</b>${cl ? `<span class="icl">${esc(cl)}</span>` : ''}${r[2] ? `<small>${N.emoText(N.marks(esc(r[2])))}</small>` : ''}</span></div>`; };
  return `<div class="dinfo">${its.length ? its.map(row).join('') : `<p class="muted">${rate ? 'Set on the card' : 'Nothing here'}</p>`}
    ${how || silver ? `<p class="di-how">${how && rk ? `<span class="dr${rate ? '' : ' z'}">${sgn(rate)}</span>` : ''}${how ? esc(how) : ''}${silver ? `${how ? ' · ' : ''}Silver: bites vampires and werewolves` : ''}</p>` : ''}</div>`;
}
/* Jake 2026-12-02: filter the items by kind, or by the player's own filters (c.ifl = [{id, n, k:[item keys]}], kept on
   the card, so the player and the GM both see them). ui.invF[c.id] = '' (all), 'k:<kind>' or 'f:<filter id>' */
function invFilters(v, c, gm, by, full){
  const mine = gm || (c.player && c.player === v.role), fl = Array.isArray(c.ifl) ? c.ifl : [], f = (v.ui.invF || {})[c.id] || '';
  const ui = v.ui, ed = ui.iflEd && ui.iflEd.c === c.id ? ui.iflEd : null, cnt = x => (c.inv || []).filter(r => x.k.includes(N.pvKey(r[0]))).length;
  if (!(c.inv || []).length && !fl.length) return '';
  const chip = (val, label, ic, n) => `<button type="button" class="cchip" data-a="invF" data-c="${c.id}" data-v="${esc(val)}" aria-current="${f === val}">${ic ? IC(ic) : ''}${esc(label)}${n != null ? ` <small>${n}</small>` : ''}</button>`;
  const bar = `<div class="chips inv-fl" role="group" aria-label="Show">${chip('', 'All', 'bag', (c.inv || []).length)}${full.map(([k, l, ic]) => chip('k:' + k, l, ic, by[k].length)).join('')}${fl.map(x => chip('f:' + x.id, x.n, 'star', cnt(x))).join('')}${mine && !(ed && ed.nw) ? `<button type="button" class="cchip inv-fl-add" data-a="iflNew" data-c="${c.id}">${IC('plus')}My filter</button>` : ''}</div>`;
  const nw = ed && ed.nw ? `<div class="row inv-fl-new"><input class="inp" id="ifl-${c.id}-${v.id}" placeholder="Filter name, e.g. Quest items" maxlength="30" autocomplete="off" aria-label="Filter name"><button type="button" class="btn sm" data-a="iflSave" data-c="${c.id}">${IC('check')}Make it</button><button type="button" class="btn sm ghost" data-a="iflEd" data-c="${c.id}" data-v="">Cancel</button></div>` : '';
  return bar + nw;
}
function invCats(v, c, gm){
  const {own, key, rowHtml} = invRows(v, c, gm, null, true);
  const by = {}; (c.inv || []).forEach((r, i) => { const k = N.rowKind(r); (by[k] = by[k] || []).push([r, i]); });
  const full = N.ITEMK.filter(([k]) => by[k]), empty = N.ITEMK.filter(([k]) => !by[k]);
  const n = k => by[k].length;
  const fl = Array.isArray(c.ifl) ? c.ifl : [];
  let f = (v.ui.invF || {})[c.id] || '';
  if (f.startsWith('k:') && !by[f.slice(2)]) f = '';
  const cf = f.startsWith('f:') ? fl.find(x => x.id === f.slice(2)) : null; if (f.startsWith('f:') && !cf) f = '';
  const head = `<section class="sec full inv-cats-sec"><h3>${IC('bag')}Items</h3>${invFilters(v, c, gm, by, full)}`;
  /* one kind picked: just its rows, opened */
  if (f.startsWith('k:')) { const [, l] = N.itemKind(f.slice(2)); return `${head}<div class="inv inv-flist" aria-label="${esc(l)}">${by[f.slice(2)].map(([r, i]) => rowHtml(r, i)).join('')}</div>${invAddBox(v, c, gm, own, key)}</section>`; }
  /* one of the player's own filters: its rows, and (for the player or GM) Pick items to change what's in it */
  if (cf) {
    const mine = gm || (c.player && c.player === v.role), ed = v.ui.iflEd && v.ui.iflEd.c === c.id && v.ui.iflEd.f === cf.id && !v.ui.iflEd.nw;
    const rows = (c.inv || []).map((r, i) => [r, i]).filter(([r]) => cf.k.includes(N.pvKey(r[0])));
    const tools = mine ? `<div class="row inv-fl-tools">${ed ? `<button type="button" class="btn sm primary" data-a="iflEd" data-c="${c.id}" data-v="">${IC('check')}Done</button>` : `<button type="button" class="btn sm" data-a="iflEd" data-c="${c.id}" data-v="${cf.id}">${IC('pen')}Pick items</button>`}<button type="button" class="btn sm ghost" data-a="${v.ui.iflArm === cf.id ? 'iflDelGo' : 'iflDel'}" data-c="${c.id}" data-v="${cf.id}">${IC('trash')}${v.ui.iflArm === cf.id ? `Delete “${esc(cf.n)}”` : 'Delete filter'}</button></div>` : '';
    const body = ed ? `<p class="muted inv-fl-p">Tap the items that belong in “${esc(cf.n)}”.</p><div class="inv-fl-pick">${(c.inv || []).map(r => { const on = cf.k.includes(N.pvKey(r[0])); return `<button type="button" class="ifl-it" data-a="iflTog" data-c="${c.id}" data-v="${esc(r[0])}" aria-pressed="${on}">${N.itemPic(r)}<b>${N.emoText(N.marks(esc(r[0])))}</b><span class="ifl-ck">${IC(on ? 'check' : 'plus')}</span></button>`; }).join('') || '<p class="muted">No items yet.</p>'}</div>`
      : rows.length ? `<div class="inv inv-flist">${rows.map(([r, i]) => rowHtml(r, i)).join('')}</div>` : `<p class="muted inv-fl-p">Nothing in “${esc(cf.n)}” yet.${mine ? ' Tap Pick items to add some.' : ''}</p>`;
    return `${head}${tools}${body}${invAddBox(v, c, gm, own, key)}</section>`;
  }
  return `${head}
    ${full.length ? `<div class="inv-cats${gm ? ' gmv' : ''}">${full.map(([k, l, ic]) => { const id = c.id + ':' + k, open = !!(v.ui.invOpen || {})[id], rs = by[k];
      /* collapsed (the default): the first few names as a preview, so 30 potions stay one line until opened */
      const peek = rs.slice(0, 3).map(([r]) => esc(r[0])).join(', ') + (rs.length > 3 ? ` +${rs.length - 3} more` : '');
      return `<div class="icat${open ? ' open' : ''}" data-k="${k}"><button type="button" class="icat-h" data-a="invCat" data-v="${esc(id)}" aria-expanded="${open}"><span class="ci">${IC(ic)}</span><span class="ct"><b>${esc(l)}</b>${open ? '' : `<small>${peek}</small>`}</span><span class="cn">${n(k)}</span><span class="cv">${IC('caret')}</span></button>${open ? `<div class="inv">${rs.map(([r, i]) => rowHtml(r, i)).join('')}</div>` : ''}</div>`; }).join('')}</div>`
      : `<p class="muted">${gm ? 'No items yet.' : `No items yet. ${esc(N.gmName())} adds them here.`}</p>`}
    ${empty.length ? `<div class="inv-cats none" aria-label="Kinds with nothing in them">${empty.map(([k, l, ic]) => `<div class="icat off" data-k="${k}"><div class="icat-h"><span class="ci">${IC(ic)}</span><b>${esc(l)}</b><span class="cn">0</span></div></div>`).join('')}</div>` : ''}
    ${invAddBox(v, c, gm, own, key)}</section>`;
}
N.invTab = (v, c, gm) => `${gm ? `<h2 class="inv-name full">${esc(c.short || c.name)}</h2>` : ''}${invDoll(v, c, gm)}${invCats(v, c, gm)}${gm || c.invText ? `<section class="sec full"><h3>Notes</h3>${noteBox(v, c, 'invText', gm, 'What they carry. The player can read this.')}</section>` : ''}`;
function invBody(v){
  const gm = isGM(v);
  const list = gm ? N.pcs() : [N.charOf(v.role)].filter(Boolean);
  const body = list.length ? list.map(c => !c.built
      ? `<section class="sec"><h3>${esc(pn(c))}</h3><p class="muted">${gm?'No card yet. Make it in Cast first.':`${esc(N.gmName())} hasn’t made your character card yet.`}</p></section>`
      : N.invTab(v, c, gm)).join(gm ? '<hr class="inv-sep full">' : '')
    : `<div class="quiet full"><div class="art"></div><p>${gm?'No one has a seat yet.':'Nothing here yet.'}</p></div>`;
  return `<div class="sheetv invv">${body}</div>`;
}
function invPage(v){
  const ph = v.dev === 'phone';
  const top = v._pane ? '' : ph ? `<div class="top ph">${meBtn(v)}<h1>Inventory</h1></div>` : `<div class="top dt" style="display:flex"><h1>Inventory</h1></div>`;
  return `<div class="scroll" data-sk="inv" style="min-height:0">${top}${invBody(v)}</div>`;
}

/* Jake 2026-12-01 (desktop): GM notes beside a character sheet. The GM notes chat keeps its own state in ui.gn (which chat,
   draft, reply...); a press inside the panel swaps it in (N.gnSwap) so typing, sending, rolling and invoking work there as in
   the chat tab, and a press on the sheet swaps it back. While it is out it is drawn with its own ids (v.id + 'g') */
function gnSide(v){
  const head = `<div class="gn-h">${IC('notes')}<span><b>GM notes</b><small>Only you see these</small></span><button type="button" class="ibtn" data-a="gnSide" aria-label="Close GM notes" title="Close GM notes">${IC('x')}</button></div>`;
  const draw = () => chatView(v, true);
  let chat = v.ui.gnIn ? draw() : N.gnOther(v, draw);
  chat = chat.replace(/data-sk="([^"]+)"/g, 'data-sk="$1-gn"');
  return `<aside class="gnside${v.ui.gnIn ? ' on' : ''}" aria-label="GM notes">${head}${chat}</aside>`;
}
function castPage(v){
  const g = G(), seg = v.ui.castSeg, ph = v.dev === 'phone';
  if (v.ui.castSel) {
    const c = g.chars[v.ui.castSel], n = g.npcs.find(x => x.id === v.ui.castSel);
    if (!c && !n) { v.ui.castSel = null; return castPage(v); }
    if (c && c.built && v.ui.heroStats === c.id) return heroStats(v, c, null);
    const gnBtn = N.gnCan(v) ? `<button type="button" class="btn sm gnbtn${v.ui.gnSide ? ' gold' : ''}" data-a="gnSide" aria-pressed="${!!v.ui.gnSide}" title="${v.ui.gnSide ? 'Hide GM notes' : 'Open GM notes beside this sheet'}">${IC('notes')}GM notes</button>` : '';
    const main = `<div class="scroll" data-sk="cast2" style="min-height:0"><div class="top ${ph?'ph':'dt'}" style="display:flex"><button type="button" class="ibtn" data-a="castBack" aria-label="Back">${IC('left')}</button><h1>${esc(c ? (c.built?c.name:pn(c)+'’s card') : n.name)}</h1>${n?`<button type="button" class="btn sm" data-a="voice" data-v="${esc(n.name)}" data-go="1">${IC('chatL')}Speak as</button>`:''}${gnBtn}</div>
      <div class="sheetv">${c ? N.sheetBody(v, c) : npcBody(v, n)}</div></div>`;
    return N.gnOn(v) ? `<div class="gnwrap"><div class="gn-main">${main}</div>${gnSide(v)}</div>` : main;
  }
  const pcs = N.pcs(), pending = N.MEMBERS.filter(m => m.role === 'pending').length;
  const q = (v.ui.npcQ || '').trim().toLowerCase();
  /* NPC folders: one folder open at a time (v.ui.npcDir); a search looks through every folder */
  const here = N.nd.byId(v.ui.npcDir) ? v.ui.npcDir : null, path = N.nd.path(here), up = here ? N.nd.byId(N.nd.byId(here).in)?.id || '' : '';
  const npcs0 = g.npcs.filter(n => q ? [n.name, n.race, n.nat, n.job, n.hc].join(' ').toLowerCase().includes(q) : N.nd.of(n) === here), npcs = q ? npcs0 : N.nd.sort(npcs0);
  /* Jake 2026-12-03: Arrange: the GM moves folders and the NPCs in this folder up and down (the order shows here and in scene building) */
  const ord = !q && !!v.ui.npcOrd;
  const mv = (a, id, i, n, what) => `<span class="ordbtns"><button type="button" class="ibtn sm" data-a="${a}" data-v="${esc(id)}" data-d="-1" aria-label="Move ${esc(what)} up" title="Move up" ${i ? '' : 'disabled'}>${IC('caret').replace('<svg', '<svg style="rotate:180deg"')}</button><button type="button" class="ibtn sm" data-a="${a}" data-v="${esc(id)}" data-d="1" aria-label="Move ${esc(what)} down" title="Move down" ${i < n - 1 ? '' : 'disabled'}>${IC('caret')}</button></span>`;
  const dirs = q ? [] : N.nd.kids(here);
  const dirCard = (d, i) => { const n = N.nd.npcs(d.id).length, k = N.nd.kids(d.id).length;
    if (ord) return `<div class="ccard ndir ord" data-dk="${esc(d.id)}">${N.dndGrip('the folder ' + d.name)}<span class="av sq" style="--s:52px;box-shadow:none;background:var(--accent-soft);color:var(--gold-tx)">${IC('folder').replace('<svg','<svg style="width:24px;height:24px"')}</span><span><b>${esc(d.name)}</b><small>${n} ${n === 1 ? 'NPC' : 'NPCs'}${k ? ` · ${k} ${k === 1 ? 'folder' : 'folders'}` : ''}</small></span>${mv('ndMove', d.id, i, dirs.length, d.name)}</div>`;
    return `<button type="button" class="ccard ndir" data-a="npcDirGo" data-v="${esc(d.id)}"><span class="av sq" style="--s:52px;box-shadow:none;background:var(--accent-soft);color:var(--gold-tx)">${IC('folder').replace('<svg','<svg style="width:24px;height:24px"')}</span><span><b>${esc(d.name)}</b><small>${n} ${n === 1 ? 'NPC' : 'NPCs'}${k ? ` · ${k} ${k === 1 ? 'folder' : 'folders'}` : ''}</small></span><span class="icon-go">${IC('right')}</span></button>`; };
  const dirHead = here ? `<div class="ndhead"><button type="button" class="ibtn" data-a="npcDirGo" data-v="${esc(up)}" aria-label="Back to ${esc(N.nd.byId(up)?.name || 'all NPCs')}">${IC('left')}</button><span>${IC('folder')}<span><small>${esc(['All NPCs', ...path.slice(0, -1).map(d => d.name)].join(' › '))}</small><b>${esc(path[path.length - 1].name)}</b></span></span><button type="button" class="ibtn sm" data-a="nfOpen" data-v="${esc(here)}" aria-label="Rename, move or delete this folder" title="Folder settings">${IC('pen')}</button></div>` : '';
  return `<div class="scroll" data-sk="cast" style="min-height:0"><div class="cast">
    <div style="display:flex;align-items:center;gap:10px;padding-top:var(--safe-t,0px)">${ph?meBtn(v):''}<h1 class="ttl" style="flex:1;font-size:${ph?22:28}px">Cast</h1><button type="button" class="btn sm primary spark" data-a="npcNew">${IC('plus')}New NPC</button></div>
    <div class="seg" role="group" aria-label="Show" style="justify-self:start"><button type="button" data-a="castSeg" data-v="players" aria-pressed="${seg==='players'}">${IC('users')}Players</button><button type="button" data-a="castSeg" data-v="npcs" aria-pressed="${seg==='npcs'}">${IC('npc')}NPCs <span class="tag" style="height:16px">${g.npcs.length}</span></button><button type="button" data-a="castSeg" data-v="items" aria-pressed="${seg==='items'}">${IC('bag')}Items</button></div>
    ${seg === 'items' ? invBody(v) : seg === 'players' ? `<div class="cgrid">${pcs.map(c => c.built
      ? `<button type="button" class="ccard" data-a="castSel" data-v="${c.id}">${N.av(c,52)}<span><b>${esc(c.name)}</b><small>${N.emoText(N.marks(esc(N.linkPlain(N.pcTag(c)))))}</small><small>Played by ${esc(pn(c))}</small></span><span class="icon-go">${IC('right')}</span></button>`
      : `<div class="ccard empty">${N.av({name:pn(c),color:c.color},52)}<span><b>${esc(pn(c))}</b><small>Signed in · no card yet</small></span><button type="button" class="btn sm primary" data-a="pcEdit" data-v="${c.id}">Make card</button></div>`).join('')}
      <button type="button" class="ccard empty" data-a="sheet" data-v="players"><span class="av" style="--s:52px;--c:var(--line-3);box-shadow:none;background:var(--sunk);color:var(--ink-3)">${IC('userplus').replace('<svg','<svg style="width:24px;height:24px"')}</span><span><b>Players &amp; sign-ins</b>${pending || !pcs.length ? `<small>${pending ? `${pending} ${pending===1?'person is':'people are'} waiting to be let in` : 'Send your players the link to this page'}</small>` : ''}</span>${pending?`<span class="badge">${pending}</span>`:`<span class="icon-go">${IC('right')}</span>`}</button></div>`
    : `<div class="ndbar"><div class="search">${IC('search')}<input class="inp" id="npcq-${v.id}" placeholder="${here ? 'Find an NPC in any folder' : 'Find an NPC'}" data-i="npcQ" value="${esc(v.ui.npcQ||'')}"></div><button type="button" class="btn sm" data-a="nfOpen" data-v="">${IC('folder')}New folder</button>${!q && (dirs.length > 1 || npcs.length > 1) ? `<button type="button" class="btn sm ${ord ? 'primary' : 'ghost'}" data-a="npcOrd" aria-pressed="${ord}">${IC(ord ? 'check' : 'swap')}${ord ? 'Done' : 'Arrange'}</button>` : ''}</div>
      ${ord ? `<p class="muted ordtip">Drag ${here ? 'the folders and NPCs in this folder' : 'your folders and the NPCs not in a folder'} by their grip, or move them with the arrows. Scene building lists them in the same order.</p>` : ''}
      ${q ? '' : dirHead}
      ${dirs.length ? `<div class="cgrid"${ord ? ' data-dnd="nd"' : ''}>${dirs.map(dirCard).join('')}</div>` : ''}
      ${npcs.length ? `<div class="cgrid${ord ? ' ording' : ''}"${ord ? ' data-dnd="npc"' : ''}>${npcs.map((n, i) => `<div class="ccard${ord ? ' ord' : ''}"${ord ? ` data-dk="${esc(n.id)}"` : ''}>${ord ? N.dndGrip(n.name) + mv('npcMove', n.id, i, npcs.length, n.name) : ''}${N.av({name:n.name,portrait:n.portrait,color:'var(--c-npc)'},52)}<span><b>${esc(n.name)}${n.dead ? N.deadTag(1) : ''}</b><small>${esc(N.linkPlain(N.npcSub(n)))}</small>${q && N.nd.of(n) ? `<small class="ndwhere">${IC('folder')}${esc(N.nd.name(n.dir))}</small>` : ''}<small style="font-style:italic;font-family:var(--f-display)">${esc(N.linkPlain(n.hc))}</small></span><button type="button" class="ibtn sm" data-a="castSel" data-v="${n.id}" aria-label="Open ${esc(n.name)}">${IC('right')}</button>
        <div class="acts2"><button type="button" class="btn sm" data-a="voice" data-v="${esc(n.name)}" data-go="1">${IC('chatL')}Speak as</button>${g.combat.state!=='off'?`<button type="button" class="btn sm" data-a="npcToFight" data-v="${n.id}">${IC('swords')}Add to fight</button>`:''}<button type="button" class="btn sm ghost" data-a="npcEdit" data-v="${n.id}">${IC('pen')}Edit</button></div></div>`).join('')}</div>`
      : dirs.length ? '' : `<div class="quiet"><div class="art"></div><p>${q ? 'No NPCs match.' : here ? 'This folder is empty. Press New NPC to write one here, or move an NPC in from Edit on its card.' : g.npcs.length ? 'Every NPC is in a folder.' : 'Your NPC cards live here, for your eyes only. Press New NPC to write the first one.'}</p></div>`}`}
  </div></div>`;
}
N.knownBody = knownBody; N.heroQuick = heroQuick; N.gmScreen = gmScreen; N.picShelf = picShelf; N.paneBody = paneBody; N.paneOpts = paneOpts; N.chatView = chatView; N.meBtn = meBtn; N.worldPage = worldPage;
N.npcBody = (v, n) => npcBody(v, n);
/* the GM's reminder of an NPC's aliases, under their name (GM only: players never get n.al). A PC's own player sees theirs too */
N.alsLine = n => { const l = N.ALF.map(([f, lb]) => [lb, N.aliases(n, f).map(a => a.v)]).filter(([, x]) => x.length);
  return l.length ? `<div class="alsline">${IC('mask')} Aliases · ${l.map(([lb, x]) => `${lb}: ${x.map(esc).join(', ')}`).join(' · ')}</div>` : ''; };
function npcBody(v, n){
  const rungs = [8,7,6,5,4,3,2,1,-1].map(x => [x, Object.entries(n.skills).filter(([,y]) => y === x).map(([k]) => k)]).filter(r => r[1].length);
  const trk = (k, l) => `<div class="trk"><span class="eyebrow">${l}</span><div class="boxes">${n.stressV[k].map((x,i)=>`<button type="button" class="sbox${n.stress[k][i]?' on':''}" data-a="npcStress" data-n="${n.id}" data-k="${k}" data-i="${i}" aria-pressed="${!!n.stress[k][i]}" aria-label="${l} ${x}">${x}</button>`).join('')}</div></div>`;
  /* the GM sees the NPC's other pictures under its name, like a PC sheet (Jake, Nov 25): tap one to see it big */
  const all = N.npcPics(n), pi = Math.min(((v.ui.kPic || {})[n.id]) || 0, Math.max(all.length - 1, 0));
  const strip = all.length > 1 ? `<div class="kpics" role="group" aria-label="Pictures of ${esc(n.name)}">${all.map((p, i) => `<button type="button" data-a="kPic" data-v="${esc(n.id)}" data-n="${i}" aria-pressed="${i === pi}" aria-label="${i ? 'Picture ' + (i + 1) : 'Main portrait'}">${N.av({name:n.name, portrait:p, color:'var(--c-npc)'}, 40)}</button>`).join('')}</div>` : '';
  return `<section class="pc-hero full" style="--who:var(--c-npc)">${N.av({name:n.name,portrait:all[pi] || n.portrait,color:'var(--c-npc)'},84)}<div style="min-width:0"><h2>${esc(n.name)}${n.dead ? N.deadTag() : ''}</h2><div class="by">${esc(N.linkPlain(N.npcSub(n) || 'NPC'))}${n.nat?` · ${esc(n.nat)}`:''}${n.age?` · Age ${esc(n.age)}`:''}${N.genOf(n) && n.gen !== 'N/A' ? ` · ${esc(n.gen)}` : ''} · ${n.type==='nameless'?'Nameless NPC':'Supporting NPC'}${n.minion ? ' · Minion' : ''}${N.nd.of(n) ? ` · ${IC('folder').replace('<svg','<svg style="width:13px;height:13px;vertical-align:-2px"')} ${esc(N.nd.name(n.dir))}` : ''}</div>${N.alsLine(n)}<label class="deadck"><input type="checkbox" id="npcdead-${n.id}-${v.id}" data-i="npcDead" data-n="${n.id}" ${n.dead ? 'checked' : ''}><span>${IC('skull')}Deceased</span><small>${n.dead ? 'Players you revealed Deceased to see it' : 'Players see nothing different'}</small></label>${N.pcTag(n)?`<div class="hc">${N.emoText(N.linkText(N.pcTag(n)))}</div>`:''}${strip}</div>
    <div class="fp"><div class="res"><div><span class="eyebrow">Fate points · refresh ${n.refresh}</span><div class="coins">${Array.from({length:Math.max(n.fp, n.refresh)}, (_,i) => `<span class="coin${i<n.fp?'':' off'}"></span>`).join('')}<span class="mini"><button type="button" data-a="npcFp" data-n="${n.id}" data-d="-1" aria-label="Take a fate point from ${esc(n.name)}">−</button><button type="button" data-a="npcFp" data-n="${n.id}" data-d="1" aria-label="Give ${esc(n.name)} a fate point">+</button></span></div></div>${goldHtml(n, 'n', true)}${N.xferBtn('n', n.id)}</div>${N.debtsHtml(n, 'n', true, v)}<div class="gmbar"><button type="button" class="btn sm" data-a="npcEdit" data-v="${n.id}">${IC('pen')}Edit</button>${revBtn(n.id)}${N.figOk && N.figOk() ? `<button type="button" class="btn sm" data-a="figOpen" data-v="npc:${n.id}">${IC('hero')}${n.fig ? 'Figure' : 'Make figure'}</button>` : ''}<button type="button" class="btn sm" data-a="makerOpen" data-v="npc:${n.id}">${IC('hero')}3D figure</button>${G().combat.state!=='off'?`<button type="button" class="btn sm" data-a="npcToFight" data-v="${n.id}">${IC('swords')}Add to fight</button>`:''}<button type="button" class="btn sm ghost" data-a="npcDup" data-v="${n.id}">${IC('copy')}Duplicate</button><button type="button" class="btn sm danger" data-a="sheet" data-v="npcDel" data-c="${n.id}">${IC('trash')}Delete</button></div></div></section>
    ${wikiSec(v, n.id)}
    <section class="sec"><h3>Aspects</h3><div class="asps">${asps(N.pcAspects(n).map(a => ['', a])) || '<p class="muted">None yet.</p>'}</div></section>
    ${sitAspSec(v, n, `data-n="${n.id}"`, true)}
    <section class="sec"><h3>Skills</h3><div class="lad">${rungs.map(([x,ns]) => `<div class="rung${x < 0 ? ' neg' : ''}"><span class="lv"><b>${sgn(x)}</b>${ladderWord(x)}</span><span class="sks">${ns.map(k => `<button type="button" data-a="roll" data-skill="${esc(k)}" data-npc="${n.id}">${esc(k)}${N.discOf(n, k).length?`<small style="color:var(--ink-3);font-weight:600">${esc(N.discOf(n, k).join(', '))}</small>`:''}${fateDie.replace('<svg','<svg style="width:14px;height:14px;color:var(--ink-4)"')}</button>`).join('')}</span></div>`).join('')}${zeroRung(v, n, k => `<button type="button" data-a="roll" data-skill="${esc(k)}" data-npc="${n.id}">${esc(k)}${N.discOf(n, k).length?`<small style="color:var(--ink-3);font-weight:600">${esc(N.discOf(n, k).join(', '))}</small>`:''}${fateDie.replace('<svg','<svg style="width:14px;height:14px;color:var(--ink-4)"')}</button>`)}</div>
      ${n.magic ? `<p style="margin:10px 0 0"><b>Disciplines.</b> ${N.emoText(N.marks(esc(n.magic)))}</p>` : ''}<button type="button" class="btn sm ghost" data-a="npcEdit" data-v="${n.id}" style="justify-self:start">${IC('pen')}Change skills</button></section>
    <section class="sec"><h3>Stress</h3><div class="stress2">${trk('phys','Physical')}${trk('ment','Mental')}</div></section>
    <section class="sec"><h3>Consequences</h3><div class="cons">${N.consSlots(n.skills).map(sl => `<div class="con">${conLv(sl)}<div class="con-v"><input class="inp" id="ncon-${sl.k}-${n.id}-${v.id}" data-i="npcCon" data-n="${n.id}" data-k="${sl.k}" value="${esc(n.cons[sl.k]||'')}" placeholder="Empty">${n.cons[sl.k] ? N.conStEd(`data-n="${n.id}"`, sl, N.conSt(n, sl.k), n) : ''}</div></div>`).join('')}</div></section>
    <section class="sec"><h3>Weapons and armor</h3><p class="gearln">${IC('sword')}Melee weapon <b>${sgn(+n.gearAtk||0)}</b><span class="muted">Fighting, shifts added to a hit</span></p><p class="gearln">${IC('target')}Ranged weapon <b>${sgn(+n.gearRng||0)}</b><span class="muted">Shooting, added to the roll</span></p><p class="gearln">${IC('arrowR')}Ranged ammo <b>${sgn(+n.gearAmmo||0)}</b><span class="muted">Shooting, shifts added to a hit</span></p><p class="gearln">${IC('shieldU')}Armor <b>${sgn(+n.gearDef||0)}</b><span class="muted">shifts taken off a hit</span></p></section>
    <section class="sec"><h3>Stunts</h3>${n.stunts.map(([a,b]) => `<div class="stunt"><b>${N.emoText(N.linkText(a))}</b><p>${N.emoText(N.linkText(b))}</p></div>`).join('') || '<p class="muted">None yet.</p>'}</section>
    <section class="sec"><h3>Inventory</h3>${invList(v, n, true)}</section>
    <section class="sec full"><h3>Bio</h3><textarea class="inp" id="npcbio-${n.id}-${v.id}" data-i="npcNotes" data-n="${n.id}" data-k="bio" rows="4" placeholder="Who they are, what they look like, how they talk…">${esc(n.bio)}</textarea></section>${N.tl ? N.tl.sec(v, n, 'n') : ''}
    <section class="sec full"><h3>GM notes</h3><textarea class="inp" id="npcnotes-${n.id}-${v.id}" data-i="npcNotes" data-n="${n.id}" data-k="notes" rows="3" placeholder="Secrets, plans, who they work for. Only you see these.">${esc(n.notes)}</textarea></section>`;
}
})();
