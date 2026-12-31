/* Norne: the controller. The screen is one "view" (who is looking, on what device); actions change N.G
   and sync.js writes the changed parts to Firestore a moment later. */
(function(){
const N = window.N, {clamp, uid, sgn, ladderWord, IC} = N;
const G = () => N.G;
const isGM = v => v.role === 'gm';
const views = N.views = [];

N.now = () => { const ms = G().msgs; const last = ms.length ? ms[ms.length - 1].t : 0; return Math.max(Date.now(), last + 1); };
/* messages the GM can rewrite: anything typed, not rolls, scenes or cards */
N.msgEditable = m => ['rp','ooc','meta','note','dev'].includes(m.kind) && typeof m.text === 'string';
/* the GM can edit any typed message, a player only their own */
N.canEdit = (v, m) => N.msgEditable(m) && (isGM(v) || m.by === v.role);
/* the GM can delete any message; a player only what they typed or sent themselves (words, pictures, GIFs),
   never a roll or a card the game made, so a fight or a scene can't lose its record */
N.ownDelKinds = ['rp','ooc','meta','pic','gif'];
N.canDel = (v, m) => !!m && (isGM(v) || (m.by === v.role && N.ownDelKinds.includes(m.kind)));
/* the voice a typed message went out in can be changed afterwards (sent as Meta by mistake, or as the wrong NPC):
   not in GM notes, fight talk or Meta-only chats, where there is only one voice */
N.voiceFixable = m => ['rp','ooc','meta'].includes(m.kind) && typeof m.text === 'string' && m.ch !== 'gm' && !m.fc && !N.metaOnly(m.ch);
/* the voice as one value: 'meta', or for the GM's lines who spoke (Narrator or an NPC), or for a player's 'char' */
N.msgVoice = m => m.kind !== 'rp' ? 'meta' : m.by === 'gm' ? (m.as || 'Narrator') : 'char';
function messageFields(m){
  const pc = m.by !== 'gm' && m.kind === 'rp';
  return {text:m.text, as:N.msgVoice(m), an:pc ? m.as : null, ap:pc ? (m.pt || N.charOf(m.by)?.portrait || null) : null};
}
N.charVoiceName = seat => { const c = N.charOf(seat); return c && c.built ? c.short : G().P[seat]?.name || 'Your character'; };
N.msgWho = m => m.kind === 'roll' ? (m.by !== 'gm' && N.metaOnly(m.ch) ? N.metaName(m.by) : m.roll.who) : m.kind === 'rp' && !N.metaRp(m) ? N.speakerObj(m).name : N.msgPerson(m).name;
/* messages anyone can react to or reply to: not scene changes, fight cards or small grey lines */
/* a pasted GIF link: any https picture address */
N.gifLinkOk = u => /^https:\/\/\S+$/i.test(String(u || '').trim());
/* a GIPHY page link (copied from GIPHY's Share button) is a web page, not a picture, so it shows broken.
   Its id is the last part of the address, and GIPHY serves that GIF as a file at i.giphy.com/<id>.gif */
N.gifSrc = u => {
  const x = String(u || '').trim(), m = /^https:\/\/(?:www\.)?giphy\.com\/(?:gifs|embed|stickers|clips)\/(?:[^/?#]*-)?([A-Za-z0-9]{6,})\/?(?:[?#].*)?$/i.exec(x)
    || /^https:\/\/media\d*\.giphy\.com\/media\/(?:v1\.[^/]+\/)?([A-Za-z0-9]{6,})\/?(?:[?#].*)?$/i.exec(x);
  return m ? `https://i.giphy.com/${m[1]}.gif` : x;
};
/* GIFs that failed to load this visit show a small "didn't load" card instead of an empty box */
N.gifBad = new Set();
N.msgSocial = m => !['scene','fight','combat'].includes(m.kind) && !(m.kind === 'sys' && !m.res);
N.emoName = s => String(s || '').trim().toLowerCase().replace(/^:+|:+$/g, '').replace(/\s+/g, '_').replace(/[^\w-]/g, '').slice(0, 32);
N.msgColor = m => (m.kind === 'rp' && !N.metaRp(m) ? N.speakerObj(m).color : m.kind === 'roll' ? 'var(--ink-2)' : N.msgPerson(m).color) || 'var(--ink-2)';
/* a one-line taste of a message, for the line above a reply */
N.msgSnip = m => {
  if (m.kind === 'roll') return `${m.roll.skill} roll · ${sgn(N.rollTotal(m.roll))} ${ladderWord(N.rollTotal(m.roll))}`;
  if (m.kind === 'sys' && m.res) return m.res.title || 'Turn order';
  if (m.kind === 'news') return 'News: ' + m.text;
  if (m.kind === 'gif') return 'GIF';
  if (m.kind === 'dram') return 'Dramatic narration';
  if (m.kind === 'game') return m.text || 'Minigame';
  if (m.kind === 'pic') return m.text ? 'Picture: ' + m.text : 'Picture';
  const x = N.plainText(m.text || '').replace(/\s+/g, ' ').trim();
  return x.length > 90 ? x.slice(0, 90) + '…' : x;
};
/* what Copy puts on the clipboard: typed text as written, a GIF's link, otherwise the one-line summary */
N.msgCopyText = m => m.kind === 'gif' ? (m.gif?.u || '') : m.kind === 'pic' ? (m.text || '') : (m.text && m.kind !== 'roll' && m.kind !== 'sys' ? String(m.text) : N.msgSnip(m));
/* on a computer Enter sends and Shift+Enter starts a new line; on a phone Return starts a new line and the arrow sends */
const TOUCH = matchMedia('(hover: none) and (pointer: coarse)');
N.enterSends = () => !TOUCH.matches;
const push = N.push = o => { const m = Object.assign({id:uid('m'), t:N.now(), as:''}, o);
  /* automatic notes (new card, inventory, news, shared wiki) skip a private chat the GM hasn't opened */
  if (typeof m.ch === 'string' && m.ch.startsWith('dm-') && !N.dmOn(m.ch.slice(3))) return m;
  /* a message made during a test fight is tagged with it, so it goes when the test ends */
  const tf = !m.tf && N.testOf && N.testOf(m); if (tf) m.tf = tf;
  G().msgs.push(m); return m; };
/* a small grey line in the chat; players write their own (the rules only let them post as themselves) */
const sys = N.sys = (text, ch='table') => push({ch, kind:'sys', by:G().role, text});
/* Fate point and gold changes of a player character are noted only in their solo GM chat.
   Taps close together (−/+ several times) fold into one line: the first value stays on the line (purse.from) and only its
   words change, which is all a player may change on their own message. A GM's line that ends back where it began is removed */
const PURSE_MS = 120000;
/* xf: a transfer between two cards (N.xferGo). Its line says who gave and who got ("Brann gave 5 gold to Isolde (140 → 135)"),
   names the other side when xf.other is set, and stands alone: it never folds into an earlier line, and later taps don't fold into it */
N.purseNote = (c, k, before, xf) => {
  if (!c || !c.player || !c.built) return null;
  const ch = 'dm-' + c.player, now = k === 'fp' ? (c.fp || 0) : (parseInt(c.gold, 10) || 0), g = G();
  let last = null; for (let i = g.msgs.length - 1; i >= 0; i--) if (g.msgs[i].ch === ch) { last = g.msgs[i]; break; }
  const join = !xf && last && last.purse && !last.purse.xf && last.purse.c === c.id && last.purse.k === k && last.by === g.role && N.now() - last.t < PURSE_MS;
  const from = join ? last.purse.from : before;
  if (!join && from === now) return null;
  const d = now - from, unit = k === 'fp' ? (Math.abs(d) === 1 ? 'fate point' : 'fate points') : 'gold';
  const n = k === 'fp' ? String(Math.abs(d)) : Math.abs(d).toLocaleString('en-US'), fmt = x => k === 'fp' ? x : x.toLocaleString('en-US');
  const text = xf && d ? `${c.short} ${d < 0 ? 'gave' : 'got'} ${n} ${unit}${xf.other ? (d < 0 ? ' to ' : ' from ') + xf.other : ''} (${fmt(from)} → ${fmt(now)})`
    : d ? `${c.short}: ${d > 0 ? '+' : '−'}${n} ${unit} (${fmt(from)} → ${fmt(now)})` : `${c.short}: ${unit === 'gold' ? 'gold' : 'fate points'} back to ${fmt(now)}`;
  if (join) { if (!d && g.role === 'gm') { N.delMsg(last.id); return null; } last.text = text; return last; }
  return push({ch, kind:'sys', by:g.role, purse:xf ? {c:c.id, k, from, xf:1} : {c:c.id, k, from}, text});
};
/* Jake: the GM moves gold or fate points from one card to another (player characters and NPC cards).
   x = {from, to, k, q}: from and to are 'c:<char id>' or 'n:<npc id>' (as N.itemTo reads them), k 'gold' or 'fp', q how many.
   Gives both sides, their balances now and after, the most that can move and what is wrong (err), if anything */
N.XFER_MAX = {gold:N.GOLD_MAX, fp:10};
N.xferBal = (o, k) => k === 'fp' ? (+o.fp || 0) : Math.max(0, parseInt(o.gold, 10) || 0);
N.xferInfo = x => {
  const a = N.itemTo(x.from), b = N.itemTo(x.to), k = x.k === 'fp' ? 'fp' : 'gold', q = Math.max(1, parseInt(x.q, 10) || 1);
  const unit = n => k === 'fp' ? (n === 1 ? 'fate point' : 'fate points') : 'gold', amt = n => `${k === 'fp' ? n : n.toLocaleString('en-US')} ${unit(n)}`;
  const r = {a, b, k, q, max:0, err:''}; if (!a || !b) return r;
  const ha = N.xferBal(a.o, k), hb = N.xferBal(b.o, k), room = Math.max(0, N.XFER_MAX[k] - hb);
  Object.assign(r, {ha, hb, max:Math.min(ha, room)});
  if (a.o === b.o) r.err = 'Pick two different characters.';
  else if (!ha) r.err = `${a.label} has no ${k === 'fp' ? 'fate points' : 'gold'} to give.`;
  else if (!room) r.err = `${b.label} already has ${amt(hb)}, the most a card can hold.`;
  else if (q > ha) r.err = `${a.label} has only ${amt(ha)}.`;
  else if (q > room) r.err = `${b.label} can take only ${amt(room)} more (${k === 'fp' ? 10 : N.GOLD_MAX.toLocaleString('en-US')} at most).`;
  return r;
};
/* a line about the fight goes to the chat the fight lives in */
const fsys = text => push({ch:N.fightCh(), kind:'sys', by:G().role, text, fight:true});
/* tell the players who can see something: in Everyone when it's for all, otherwise in each one's chat with the GM */
const tell = (x, kind, text, only) => { const a = N.audOf(x, kind); if (a === 'gm') return; if (a === '*' && !only) { sys(text); return; } for (const s of only || a) if (G().P[s]) sys(text, 'dm-' + s); };

/* the new layout's side panel: which tab it shows and whether it is folded, per device */
const nlUi = () => { try { return {nlSide:localStorage.getItem('norne-nlside') || '', nlSide2:localStorage.getItem('norne-nlside2') || '', nlTwo:localStorage.getItem('norne-nltwo') === '1', nlSideOff:localStorage.getItem('norne-nlsideoff') === '1', gnSide:localStorage.getItem('norne-gnside') === '1'}; } catch(e) { return {}; } };
/* the desktop panels: the sizes their edges were dragged to, which ones are folded and which page each side panel shows, per device.
   Part of every fresh ui, so they survive signing in (start() in sync.js makes a new ui) and not only the first draw */
const deskUi = () => { const u = {}; try {
  const r = localStorage.getItem('norne-rail'); if (r) u.rail = r === '1';
  for (const k of ['railW','railWc','rcH','rcHc','shelfW','sceneH','navW','nlH']) { const n = +localStorage.getItem('norne-' + k.toLowerCase()); if (n) u[k] = n; }
  u.recentOff = localStorage.getItem('norne-recent') === '0';
  for (const k of ['railOff','railOffc','shelfOff']) u[k] = localStorage.getItem('norne-' + k.toLowerCase()) === '1';
  for (const k of ['paneA','paneB','paneAc','paneBc']) { const p = localStorage.getItem('norne-' + k.toLowerCase()); if (p) u[k] = p; } } catch(e) {}
  return u; };
/* Composers live only for this signed-in view and seat. All navigation paths (including
   notifications and temporary column swaps) select them by channel before reading any text. */
function composer(ui) {
  if (!ui.composers.has(ui.ch)) ui.composers.set(ui.ch, {draft:'', reply:null, mode:'ooc', voice:'Narrator'});
  return ui.composers.get(ui.ch);
}
const newUi = N.newUi = role => ({...nlUi(), ...deskUi(), tab:'chat', ch:'table', sheet:null, sheetArg:null, pop:null, toast:null, sceneMin:false, folded:new Map(), fresh:null,
  composers:new Map(), fcDrafts:new Map(),
  get draft(){ return composer(this).draft; }, set draft(x){ composer(this).draft = x; },
  get reply(){ return composer(this).reply; }, set reply(x){ composer(this).reply = x; },
  get mode(){ return composer(this).mode; }, set mode(x){ composer(this).mode = x; },
  get voice(){ return composer(this).voice; }, set voice(x){ composer(this).voice = x; },
  fightPane:'fight', fightOpen:true, watching:false, cbTool:'move', tokSel:null, targeting:null, placing:null, zoneSel:null,
  mapId:null, mapType:'all', mapQ:'', pinSel:null, mapEdit:false, addPin:false, mapT:null,
  wikiQ:'', wikiCat:null, wikiSel:null, paper:null, newsEdit:null, newsSel:null, charSel:null, castSeg:'players', castSel:null, npcQ:'', npcDir:null,
  roll:null, sd:null, pd:null, nd:null, wd:null, exp:null, cbAsp:'', cbAspFree:0, cbAspOn:null});

/* ---------------- two chats side by side (desktop, Jake 2026-11-23) ----------------
   ui.s2 holds the other column's navigation state. ui.side says which column ('L' or 'R') the
   active chat (ui.ch) sits in. Everything works on the active chat as before. Pressing anywhere in the other column first
   swaps the two (N.splitSwap), so that column's chat becomes ui.ch, and then the tap goes ahead as usual. */
const SPLIT_K = ['ch', 'historyAt', 'sceneBig', 'sceneMin', 'stick', 'fresh'];
N.splitSwap = v => { const ui = v.ui, o = ui.s2 || {}, cur = {}; for (const k of SPLIT_K) { cur[k] = ui[k]; ui[k] = o[k]; } ui.s2 = cur; };
/* iPhone Duo (Jack, 2026-12-09): a foldable whose cover screen is a short, wide phone (466x678 points) and whose inner
   screen opened sideways is a small tablet (951x669). Judged by size and touch, not by name, so any screen like them
   gets the same help. 'open' = desktop layout on a short touch screen: chat list slides over the chat, one side panel,
   scene folded, finger-sized buttons, fight controls that fit (css/app.css "iPhone Duo"). 'cover' = phone layout on a
   short wide phone: scene folded, scene hidden while typing. '' everywhere else.
   Real sizes (WebKit, Safari 27.1): cover 382x580 in Safari (its controls take a column on the right), inner 669x867
   upright and 951x585 sideways; a normal iPhone in Safari is about 393x660 (taller than 1.6x its width). */
const duoOf = N.duoOf = v => {
  if (!TOUCH.matches) return '';
  const W = innerWidth, H = innerHeight;
  if (v.dev === 'desktop') return H < 760 && W < 1200 ? 'open' : '';
  return W >= 360 && H < W * 1.6 ? 'cover' : '';
};
/* iPhone Duo: iOS keeps an 84pt column on the right for the clock and battery (safe-area-inset-right). Jack (2026-12-14):
   no empty bar and no buttons in it; the app fills the whole width and runs under the clock. html.duo-full drops the
   right inset from .device (index.html). Only with a real inset of 60+ (a sideways regular iPhone's notch is smaller),
   measured on every draw because iOS can report it late (launch, coming back to the app); sarWatch redraws on a change. */
let sarProbe = null, sarSeen = -1;
const sarOf = () => {
  if (!sarProbe || !sarProbe.isConnected) { sarProbe = document.createElement('div'); sarProbe.setAttribute('aria-hidden', 'true');
    sarProbe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding-right:var(--sar,0px)';
    document.documentElement.appendChild(sarProbe); }
  return parseFloat(getComputedStyle(sarProbe).paddingRight) || 0;
};
/* sarSeen = what the last draw used (set in duoSide) */
const sarWatch = () => { if (sarSeen >= 0 && sarOf() !== sarSeen && N.renderAll) N.renderAll(); };
{ const soon = () => [0, 250, 700, 1500, 3000].forEach(t => setTimeout(sarWatch, t));
  addEventListener('resize', soon); addEventListener('pageshow', soon); addEventListener('orientationchange', soon);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) soon(); });
  soon(); setInterval(() => { if (!document.hidden) sarWatch(); }, 2000); }
const duoSide = v => { if (v !== views[0]) return; sarSeen = sarOf();
  document.documentElement.classList.toggle('duo-full', !!v._duo && sarSeen >= 60); };
/* first time a view lands on one of those screens: the defaults that fit it, unless the person already chose */
const duoSet = v => {
  const d = duoOf(v); v._duo = d; if (!d) return;
  if (!v._duoScene) { v._duoScene = true; v.ui.sceneMin = true; v.ui.sceneBig = false; }
  if (d === 'open' && !v._duoOpen) { v._duoOpen = true;
    /* (2026-12-13) Jack: the open Duo shows two side panels in the new layout, unless he chose one himself */
    try { if (localStorage.getItem('norne-nltwo') === null) v.ui.nlTwo = true; } catch(e) {}
    /* (2026-12-13) Jack asked for both side panels here, like desktop (#337). Minutes later his Duo stopped at the opening
       screen. Nothing ties the two together, but until that is understood the earlier default is back: second panel folded. */
    try { if (localStorage.getItem('norne-shelfoff') === null) v.ui.shelfOff = true; if (localStorage.getItem('norne-recent') === null) v.ui.recentOff = true; } catch(e) {} }
};
addEventListener('resize', () => { for (const v of views) if (v.root.isConnected && duoOf(v) !== (v._duo || '')) render(v); });
/* Keep desktop preferences intact when the chat list becomes a tablet drawer. */
N.chatDrawer = v => v.dev === 'desktop' && (innerWidth < 1160 || v._duo === 'open');
function updateDrawer(){
  for (const v of views) if (v.root.isConnected && v._drawer !== N.chatDrawer(v)) render(v);
}
addEventListener('resize', updateDrawer);
addEventListener('pageshow', updateDrawer);
N.splitOn = v => { const s2 = v.ui.s2; return v.dev !== 'phone' && !!s2 && s2.ch !== v.ui.ch && v.ui.ch !== 'gm' && N.channelsFor(v.role).includes(s2.ch); };
/* draws the other column: its chat is ui.ch for the moment, with its own ids (v.id + 's') so nothing clashes */
/* GM notes beside a character sheet (desktop, Jake 2026-12-01): ui.gn is the GM notes chat's own state, ui.gnIn says it is
   swapped into ui for the moment (after a press inside the panel). Drawn swapped out with ids ending in 'g' */
N.gnCan = v => isGM(v) && v.dev === 'desktop' && !v._pane;
N.gnOn = v => N.gnCan(v) && !!v.ui.gnSide && v.ui.tab === 'cast' && !!v.ui.castSel;
const gnState = () => splitNew('gm');
N.gnSwap = v => { const ui = v.ui, o = ui.gn || gnState(), cur = {}; for (const k of SPLIT_K) { cur[k] = ui[k]; ui[k] = o[k]; } ui.gn = cur; ui.gnIn = !ui.gnIn; };
N.gnOther = (v, fn) => { const id = v.id; N.gnSwap(v); v.id = id + 'g'; v._sw = true; try { return fn(); } finally { v._sw = false; v.id = id; N.gnSwap(v); } };
N.splitOther = (v, fn) => { const id = v.id; N.splitSwap(v); v.id = id + 's'; v._sw = true; try { return fn(); } finally { v._sw = false; v.id = id; N.splitSwap(v); } };
const splitNew = ch => ({ch, sceneBig:false, sceneMin:false, stick:true, fresh:null});

/* ---------------- mount + render ---------------- */
N.mount = function(root, o){
  const v = {id:'v' + Math.random().toString(36).slice(2,6), root, role:o.role, dev:o.dev, theme:o.theme || 'night', style:N.styleOk(o.style), fz:N.fzOk(o.fz), ui:newUi(o.role)};
  try { v.pal = localStorage.getItem('norne-pal') || ''; } catch(e) { v.pal = ''; }
  try { v.tod = localStorage.getItem('norne-tod') !== '0'; } catch(e) { v.tod = true; }
  /* Smooth mode and the Depth switch are gone (2026-12-16): Settings > Graphics has a level and each lever (js/gfx.js) */
  /* switches that are gone (2026-12-14): Edge shading (always on), Frame counter, Figures in fights (always on), Earth zoom */
  try { for (const k of ['norne-vg', 'norne-fps', 'norne-figs', 'norne-earth', 'norne-earth-live']) localStorage.removeItem(k); } catch(e) {}
  try { v.lay = localStorage.getItem('norne-lay') === 'new' ? 'new' : 'classic';
    /* the first version was one switch for both: carry it over to the theme and the layout it stood for */
    if (localStorage.getItem('norne-nl') === '1') { v.style = 'plain'; v.lay = 'new'; localStorage.setItem('norne-style', 'plain'); localStorage.setItem('norne-lay', 'new');
      const p = localStorage.getItem('norne-nlp'); if (p) { v.pal = p; localStorage.setItem('norne-pal', p); } }
    localStorage.removeItem('norne-nl'); localStorage.removeItem('norne-nlp'); } catch(e) { v.lay = v.lay || 'classic'; }
  views.push(v); bind(v); render(v);
  return v;
};

/* ---------------- text size ----------------
   The stylesheets and the inline styles give font sizes in px. Every px font size and line height in the app's own
   stylesheets is rewritten once to calc(<px> * var(--fz,1)), so a size only ever changes through --fz.
   --fz differs per area (Jack, 2026-11-28, see "text size per area" in app.css): Profile > Text size sets --fzu on the
   app, the chat and pages that fill the screen grow by the whole step, side panels, chat list, menus and banners by half.
   Font sizes under 10.5px are raised to 10.5px (line heights are left alone).
   A rule that mixes a font: shorthand using var() with a later font-* longhand loses its sizes in the browser's copy
   (they read back empty), so write those as longhands; docs/THEMES.md has the note. */
const FZ_MIN = 10.5, FZ_PX = /(\/\s*)?(\d*\.?\d+)px/g;
const fzCalc = (s, size) => s.replace(FZ_PX, (m, sl, n) => `${sl || ''}calc(${size && !sl && +n > 0 && +n < FZ_MIN ? FZ_MIN : n}px * var(--fz,1))`);
function fzDecl(st){
  for (const k of ['font', 'font-size', 'line-height']) {
    const val = st.getPropertyValue(k);
    if (!val || !val.includes('px') || val.includes('--fz')) continue;
    st.setProperty(k, fzCalc(val, k !== 'line-height'), st.getPropertyPriority(k));
    if (k === 'font') break;
  }
}
/* each stylesheet is rewritten once, as soon as it has loaded (one still loading is picked up on a later draw) */
const fzDone = new WeakSet();
let fzSheets = false;
function fzSet(v){
  fzSheets = true;
  const walk = rules => { for (const r of rules) { if (r.cssRules) walk(r.cssRules); if (r.style) fzDecl(r.style); } };
  for (const sh of document.styleSheets) {
    if (fzDone.has(sh)) continue;
    let rs; try { rs = sh.cssRules; } catch(e) { continue; }
    if (!rs || (!rs.length && sh.ownerNode && sh.ownerNode.tagName === 'LINK')) continue;
    fzDone.add(sh); walk(rs);
  }
  v.root.dataset.fz = v.fz;
  v.root.style.setProperty('--fzu', N.fzK(v.fz));
}
const fzInline = v => { if (fzSheets) v.root.querySelectorAll('[style*="px"]').forEach(e => fzDecl(e.style)); };

/* A redraw changes only what really changed on screen.
   Every redraw used to throw the whole page away and build it again from the new markup. On an iPhone that makes
   every picture decode again (a quick white flash or a jump while it does), restarts GIFs and redraws the styles'
   textures, so anything that redraws the page while nothing on screen changed (a Firestore update about something
   this person can't see, a picture arriving, a status write from another device) showed as a little "refresh" every
   few seconds (Jack, 2026-11-08). Now the new markup is laid over the page that is there: an element that is the same
   stays the very same element (its picture stays decoded), changed attributes and text are set in place, and only
   new or different elements are added or removed. Elements with an id or a data-mid (chat messages) are matched by
   it, so a line added above the others doesn't shift every message after it. The end result is the same page the
   markup describes, attribute for attribute, as before. */
const keyOf = n => n.nodeType === 1 ? (n.id || n.getAttribute('data-mid') || null) : null;
function morphAttrs(a, b){
  const aa = a.attributes, ba = b.attributes;
  for (let i = aa.length - 1; i >= 0; i--) { const nm = aa[i].name; if (!b.hasAttribute(nm)) a.removeAttribute(nm); }
  for (let i = 0; i < ba.length; i++) { const at = ba[i]; if (a.getAttribute(at.name) !== at.value) a.setAttribute(at.name, at.value); }
}
function morphEl(a, b){
  morphAttrs(a, b);
  const tag = a.tagName;
  /* what a form field shows lives in its value, not in its markup, so it is set the way a freshly built one would start */
  if (tag === 'TEXTAREA') { const nv = b.value; if (a.value !== nv) a.value = nv; if (a.defaultValue !== nv) a.defaultValue = nv; return; }
  if (tag === 'INPUT') {
    const t = (b.getAttribute('type') || '').toLowerCase();
    if (t === 'checkbox' || t === 'radio') { const c = b.hasAttribute('checked'); if (a.checked !== c) a.checked = c; }
    else if (t !== 'file') { const nv = b.getAttribute('value') ?? ''; if (a.value !== nv) a.value = nv; }
    return;
  }
  morphKids(a, b);
  if (tag === 'SELECT' && !a.multiple) {
    const os = [...b.querySelectorAll('option')]; let i = -1;
    os.forEach((o, n) => { if (o.hasAttribute('selected')) i = n; });
    if (i < 0) i = os.length ? 0 : -1;
    if (a.selectedIndex !== i) a.selectedIndex = i;
  }
}
/* a picture element showing a different picture is replaced, so the old picture never shows in the new place while the new one loads */
const sameKind = (a, b) => a.nodeType === b.nodeType && (a.nodeType !== 1 || (a.tagName === b.tagName && (a.tagName !== 'IMG' || a.getAttribute('src') === b.getAttribute('src'))));
function morphKids(p, np){
  const keyed = new Map();
  for (let c = p.firstChild; c; c = c.nextSibling) { const k = keyOf(c); if (k && !keyed.has(k)) keyed.set(k, c); }
  /* Remove expired rows before walking the live window. Otherwise the stale first key
     makes every surviving row look out of order, moving it and restarting media. */
  if (keyed.size && p.classList?.contains('msgs')) {
    const keep = new Set(Array.from(np.children, keyOf));
    for (const [k, row] of keyed) if (row.hasAttribute('data-mid') && !keep.has(k)) {
      row.remove(); keyed.delete(k);
    }
  }
  const used = new Set();
  let cur = p.firstChild;
  const skip = () => { while (cur && used.has(cur)) cur = cur.nextSibling; };
  for (const n of [...np.childNodes]) {
    skip();
    const k = keyOf(n);
    let m = null;
    if (k) { const o = keyed.get(k); if (o && !used.has(o) && sameKind(o, n)) m = o; }
    else if (cur && !keyOf(cur) && sameKind(cur, n)) m = cur;
    if (m) {
      if (m !== cur) p.insertBefore(m, cur);
      else cur = cur.nextSibling;
      used.add(m);
      /* a chat message that is already exactly what the new markup says is left alone, without walking through it:
         in a long chat that is nearly every element on the page (the browser's own compare is far quicker than ours).
         Not one holding a form field, whose shown value isn't in its markup. */
      if (m.nodeType === 1) { if (!(k && m.hasAttribute('data-mid') && m.isEqualNode(n) && !m.querySelector('input,textarea,select'))) morphEl(m, n); }
      else if (m.nodeValue !== n.nodeValue) m.nodeValue = n.nodeValue;
    } else {
      p.insertBefore(n, cur);
      used.add(n);
    }
  }
  /* data-keep: something a module put there itself and keeps across redraws (the fight board's 3D figures canvas) */
  for (let c = p.firstChild; c;) { const nx = c.nextSibling; if (!used.has(c) && !(c.nodeType === 1 && c.hasAttribute('data-keep'))) p.removeChild(c); c = nx; }
}
function morphHtml(v, html){
  const root = v.root, tpl = document.createElement('template'); tpl.innerHTML = html;
  if (fzSheets) tpl.content.querySelectorAll('[style*="px"]').forEach(e => fzDecl(e.style));
  /* the first draw (or one after the sign-in gate) has nothing worth keeping */
  if (!root.querySelector(':scope > .shell')) { root.textContent = ''; root.appendChild(tpl.content); return; }
  morphKids(root, tpl.content);
}
N.morphHtml = morphHtml; N.morphEl = morphEl;

const HS = '.hscroll,.who-row,.fight-order,.chips,.ladder-chips,.party-row,.thumbs';
/* desktop: a sideways row that doesn't fit (the character chips) gets ‹ › arrows at its ends, shown only while there is more that way */
function hsArrows(root){
  root.querySelectorAll('.hsw').forEach(w => {
    const r = w.querySelector(HS); if (!r) return;
    const max = r.scrollWidth - r.clientWidth;
    w.classList.toggle('can-l', r.scrollLeft > 2);
    w.classList.toggle('can-r', r.scrollLeft < max - 2);
  });
}
const hsEl = t => { const r = t.closest?.(HS); return r && r.scrollWidth > r.clientWidth + 1 ? r : null; };
/* a wiki carousel's dots, count and arrows say which picture it is scrolled to. A redraw sets them back to the markup
   (picture 1) while the strip stays where it was, so render() runs this on every carousel afterwards */
/* this view's own message box: in two chats side by side the first box on the page is the left one, not always the active one */
const myBox = N.myBox = v => v.root.querySelector('#ta-' + v.id) || v.root.querySelector('.composer textarea');
function carSync(s){
  const n = s.children.length, i = Math.max(0, Math.min(n - 1, Math.round(s.scrollLeft / Math.max(1, s.clientWidth)))), c = s.closest('.wcar'); if (!c) return;
  c.querySelectorAll('.wcar-d i').forEach((d, k) => d.classList.toggle('on', k === i)); const cc = c.querySelector('.wcar-c'); if (cc) cc.textContent = `${i + 1} / ${n}`;
}
function render(v){
  const root = v.root;
  if (v._archive && (v.ui.sheet !== 'wipe' || v._archive !== v.ui.wipe)) { releaseArchive(v._archive); v._archive = null; }
  if (!root.isConnected) return;
  if (swBusy(v) || N.dragging) { v._later = true; return; }
  if (v._sw) return;
  /* left the sheet with GM notes still pressed: the chat that was active comes back */
  if (v.ui.gnIn && !N.gnOn(v)) N.gnSwap(v);
  const nl = N.nlLook(v);
  root.dataset.theme = v.theme; const st = N.styleOf(v); root.dataset.style = st; if (nl) { root.dataset.nl = '1'; root.dataset.nlp = N.palOk('plain', v.pal); } else { delete root.dataset.nl; delete root.dataset.nlp; }
  if (N.nlOn(v)) root.dataset.lay = 'new'; else delete root.dataset.lay;
  if (N.TEST) root.dataset.test = '1'; root.dataset.pal = N.palOk(st, v.pal); root.dataset.dev = v.dev; root.dataset.role = v.role || ''; duoSet(v); duoSide(v); if (v._duo) root.dataset.duo = v._duo; else delete root.dataset.duo;
  /* graphics levers (Settings > Graphics, js/gfx.js) as attributes for the stylesheets: glass (css/gfx.css), edge shading and
     raised shadows (strong at night, soft by day: css/vignette.css, css/depth.css), night sky doodles, idle movement, dice */
  { const gx = N.gfx(), k = v.theme === 'day' ? 'soft' : 'strong';
    if (!gx.shade || nl) delete root.dataset.vg; else root.dataset.vg = k;
    if (!gx.depth || nl) delete root.dataset.depth; else root.dataset.depth = k;
    root.dataset.glass = gx.glass; root.dataset.sky = gx.sky; root.dataset.tavern = gx.tavern; root.dataset.idle = gx.idle; root.dataset.dice = gx.dice; }
  if (v._drawer !== N.chatDrawer(v)) { v._drawer = N.chatDrawer(v); v.ui.drawerOpen = false; }
  fzSet(v);
  if (N.gated || !v.role) { root.innerHTML = N.gateHtml(N.gated || '<p>Opening the campaign…</p>'); N.mg?.syncSalon?.(v); fzInline(v); return; }
  /* a chat this person can't see (a deleted group, Everyone for someone in a party) falls back to their first chat */
  { const chs = N.channelsFor(v.role); if (v.ui.ch !== 'gm' && !chs.includes(v.ui.ch) && !(v.role === 'gm' && v.ui.ch === N.fightCh())) v.ui.ch = chs[0]; }
  if (v.ui.historyAt && v.ui.historyAt.ch !== v.ui.ch) v.ui.historyAt = null;
  const sk = {};
  /* a list that sat on its newest line counts as there even if a picture above it has since grown and pushed it up
     (iPhone Safari doesn't hold the scroll still when content above grows), so the next redraw can't freeze the jump in */
  const sb = v._sb || (v._sb = {});
  root.querySelectorAll('[data-sk]').forEach(e => { const k = e.dataset.sk; sk[k] = {t:e.scrollTop, l:e.scrollLeft, bottom:e.scrollHeight - e.scrollTop - e.clientHeight < 60 || !!(e.dataset.bottom && sb[k])}; });
  const hs = [...root.querySelectorAll(HS)].map(e => e.scrollLeft);
  const ae = document.activeElement; let focus = null;
  if (ae && root.contains(ae) && ae.id) focus = {id:ae.id, s:ae.selectionStart, e:ae.selectionEnd};
  const checkingHistory = !!v.ui.historyAt;
  if (!checkingHistory) markSeen(v);
  focusFight(v);
  /* a sheet that was already open stays put instead of sliding in again on every redraw */
  const still = v.ui.sheet && v._sheet === v.ui.sheet + ':' + v.ui.sheetArg;
  /* a different sheet, dropdown or fighter card is a new one: it is built afresh so it slides or pops in as before */
  const pk = v.ui.pop ? [v.ui.pop.type, v.ui.pop.mid || '', v.ui.pop.x, v.ui.pop.y, !!v.ui.pop.up].join(':') : null;
  if (!still) root.querySelectorAll('.sheet,.scrim[data-a="closeSheet"]').forEach(e => e.remove());
  if (!(pk && v._pop === pk)) root.querySelectorAll('.pop,.scrim[data-a="closePop"]').forEach(e => e.remove());
  if (!(v.ui.tokSel && v._tokSel === v.ui.tokSel)) root.querySelectorAll('.tokpanel').forEach(e => e.remove());
  morphHtml(v, N.appHtml(v));
  if (v.ui.sheet === 'game') N.mg?.syncMotion?.(root);
  N.mg?.syncSalon?.(v);
  if (checkingHistory) markSeen(v);
  v._rn = (v._rn || 0) + 1;
  if (still) root.querySelectorAll('.sheet,.scrim').forEach(e => e.classList.add('still'));
  v._sheet = v.ui.sheet ? v.ui.sheet + ':' + v.ui.sheetArg : null;
  /* so does the phone's chat list (and one pulled out by a swipe is already in place) */
  if (v.ui.shelf && v._shelf) root.querySelectorAll('.shelf.drawer,.shelf-scrim').forEach(e => e.classList.add('still'));
  v._shelf = !!(v.ui.shelf && root.querySelector('.shelf.drawer'));
  /* the same goes for a fighter's card on the desktop board: new chat lines must not make it slide in again */
  if (v.ui.tokSel && v._tokSel === v.ui.tokSel) root.querySelectorAll('.tokpanel').forEach(e => e.classList.add('still'));
  v._tokSel = root.querySelector('.tokpanel') ? v.ui.tokSel : null;
  /* and an open dropdown (maps, Speak as, emoji, a message's menu): pictures loading in it redraw the page, which must not pop it in again */
  if (pk && v._pop === pk) root.querySelectorAll('.pop').forEach(e => e.classList.add('still'));
  v._pop = pk && root.querySelector('.pop') ? pk : null;
  root.querySelectorAll('[data-sk]').forEach(e => {
    const s = sk[e.dataset.sk];
    if (e.dataset.bottom && (!s || s.bottom || v.ui.stick)) { e.scrollTop = e.scrollHeight; sb[e.dataset.sk] = true; }
    else if (s) { e.scrollTop = s.t; e.scrollLeft = s.l; if (e.dataset.bottom) sb[e.dataset.sk] = false; }
  });
  [...root.querySelectorAll(HS)].forEach((e,i) => { if (hs[i]) e.scrollLeft = hs[i]; });
  v.ui.stick = false;
  { const ml = root.querySelector('.chat > .msgs[data-sk="msgs"]'); if (ml) pastCheck(v, ml); else if (v.ui.past && v.ui.tab !== 'chat') v.ui.past = null; }
  root.querySelectorAll('.chat > .msgs[data-sk]').forEach(downBtn);
  if (focus) { const f = root.querySelector('#' + CSS.escape(focus.id)); if (f) { f.focus({preventScroll:true}); try { if (focus.s != null) f.setSelectionRange(focus.s, focus.e); } catch(e){} } }
  root.querySelectorAll('.composer textarea').forEach(grow);
  hsArrows(root);
  root.querySelectorAll('.wcar-s').forEach(s => { if (s.scrollLeft > 2) carSync(s); });
  /* a redraw keeps the map element but sets its pins back to the markup, so their size is put on again */
  if (v.ui.tab === 'map' || paneShows(v, 'map')) { root.querySelectorAll('.mapst').forEach(e => { e._k = null; }); applyMap(v); }
  /* the 3D map (js/map3d.js): its canvas is put back in its box, or stopped when the Map tab is not on screen */
  if (N.map3dSync) N.map3dSync(v);
  if (v.ui.fresh) setTimeout(() => { v.ui.fresh = null; }, 900);
  if (N.onRender) N.onRender(v);
  tyPaintV(v);
  typingWatch();
  syncBack();
}
N.render = render;
/* is this page open in one of the desktop side panels right now (deskPage notes them on every draw) */
const paneShows = N.paneShows = (v, id) => (v.dev === 'desktop' ? v.ui.tab === 'chat' : N.sideOpen(v)) && !!v._panes?.includes(id);
/* an Attempt to heal roll whose result an invoke or the GM's shifts changed afterwards is settled again (the GM's device) */
function healCheck(){
  const g = G(); if (!g || !g.msgs || !views.some(v => isGM(v)) || (N.campaignReady && !N.campaignReady())) return;
  const heals = N.actionMessages().heals;
  for (let i = heals.length - 1; i >= 0; i--) { const m = heals[i], h = m.roll.heal; if (!h || !h.res || m.roll.unused || m.roll.due) continue;
    const oc = N.outcome(m.roll), was = h.ok || {tie:'tie', easier:'fail'}[h.res] || 'ok'; if (N.healKind(oc, h.st) === was) continue;
    const o = conOwner(h); if (!o) continue; conUnsettle(o, h); if ((o.cons || {})[h.k] === h.v) conSettle(o, h, oc);
    N.queueSync?.(); }
}
/* settle a consequence roll (core.js N.healDo) and put its line in GM notes when it has one; undone the same way */
/* Jake 2026-12-01: Next day's three boxes, for every player character in the chat.
   Refresh Fate: Fate points below the card's refresh go up to it. Refresh gold: gold below the Resources gold refresh goes up to it.
   Check Consequences: each filled consequence gets its Strength roll (Attempt to heal / to start recovery / to prevent worsening)
   in GM notes, settled the usual way. Returns a line for the GM's toast */
/* Jake 2026-12-02: giving a Unique item. Nobody has it: go ahead. The one getting it has it already: nothing to do.
   Someone else has it: ask the GM first (sheet uniqAsk); on Yes (ok) it leaves their inventory and the give goes on */
function uniqMove(v, it, who, ok){
  const ui = v.ui, h = N.uniqHolder(it); if (!h) return true;
  if (h.o === who.o) { toast(v, `${who.label} already has ${it.name}. It’s unique.`); ui.uniqBack = null; return false; }
  if (!ok) { ui.uniqAsk = {id:it.id, from:h.label, to:who.label}; ui.sheet = 'uniqAsk'; render(v); return false; }
  const [row] = h.o.inv.splice(h.i, 1); if (N.invX(row).eq || N.invX(row).eq2) N.applyGear(h.o);
  if (h.pc) sys(`${N.gmName()} took ${row[0]} from ${h.o.short}. It went to ${who.label}.`, 'dm-' + h.o.player);
  ui.uniqAsk = null; return true;
}
function nextDayRefresh(d, ch){
  if (!d.rf && !d.rg && !d.cc) return '';
  const pcs = N.pcsIn(ch).filter(c => c.built), out = []; let nf = 0, ng = 0, nr = 0, pick = 0;
  for (const c of pcs) {
    if (d.rf) { const before = +c.fp || 0, to = clamp(+c.refresh || 0, 0, 10); if (before < to) { c.fp = to; N.purseNote(c, 'fp', before); nf++; } }
    if (d.rg) { const before = parseInt(c.gold, 10) || 0, to = N.goldRefresh((c.skills || {}).Resources); if (before < to) { c.gold = to; N.purseNote(c, 'gold', before); ng++; } }
    if (d.cc) {
      /* the slots as they are now: a consequence that heals down into another slot isn't rolled twice */
      const list = N.consSlots(c.skills || {}).map(sl => [sl, (c.cons || {})[sl.k]]).filter(([, w]) => String(w || '').trim());
      for (const [sl, w] of list) {
        if ((c.cons || {})[sl.k] !== w) continue; const st = N.conSt(c, sl.k); if (!N.CON_ROLL[st]) continue;
        const sk = +(c.skills || {}).Strength || 0, roll = {who:c.short, whoKey:'pc:' + c.id, skill:'Strength', bonus:sk, action:(N.ACTIONS.find(a => a[1] === 'overcome') || ['Overcome'])[0],
          opp:N.conDf(c, sl.k, st), dice:N.rollDice(), invokes:[], why:`${N.CON_ROLL[st]} · ${w} (${sl.l.toLowerCase()} consequence) · Next day`,
          heal:{c:c.id, k:sl.k, v:w, st, who:c.short}};
        const m = push({ch:'gm', kind:'roll', by:'gm', roll}); if (m && c.portrait) m.pt = c.portrait;
        conSettle(c, roll.heal, N.outcome(roll)); nr++; if (roll.heal.res === 'pick') pick++;
      }
    }
  }
  if (d.rf) out.push(nf ? `Fate points refreshed for ${nf}.` : 'Fate points: nobody was below their refresh.');
  if (d.rg) out.push(ng ? `Gold refreshed for ${ng}.` : 'Gold: nobody was below their gold refresh.');
  if (d.cc) out.push(nr ? `${nr} consequence roll${nr === 1 ? '' : 's'} in GM notes.${pick ? ` ${pick} need${pick === 1 ? 's' : ''} you to pick a slot.` : ''}` : 'No consequences to roll.');
  return out.join(' ');
}
function conSettle(o, h, oc){ N.healDo(o, h, oc); N.autoAspTidy(o); if (h.gn) { const m = h.trial ? push({ch:'gm', kind:'sys', by:'gm', text:h.gn, trial:h.trial}) : sys(h.gn, 'gm'); if (m) h.gnId = m.id; } }
function conUnsettle(o, h){ if (h.gnId && N.delMsg) N.delMsg(h.gnId); delete h.gnId; N.healUndo(o, h); }
const renderAll = N.renderAll = () => { try { healCheck(); } catch(e) { console.warn(e); } try { askCheck(); views.forEach(askPop); } catch(e) { console.warn(e); } try { N.mg && N.mg.check(); } catch(e) { console.warn(e); } views.forEach(render); };
/* Jake 2026-12-04: a drag and drop (js/dnd.js) puts these in the new order: NPC folders (d.o), NPCs in one folder (n.ord),
   custom emoji (their place in g.emoji). Music folders and songs go to js/music.js. GM only, like the up/down buttons */
N.dndDrop = (v, kind, keys) => {
  const g = G(); if (!isGM(v)) return;
  if (kind === 'nd') keys.forEach((k, i) => { const d = N.nd.byId(k); if (d) d.o = i; });
  else if (kind === 'npc') keys.forEach((k, i) => { const n = g.npcs.find(x => x.id === k); if (n) n.ord = i; });
  else if (kind === 'emo') { const at = k => { const i = keys.indexOf(k); return i < 0 ? 1e9 : i; }; const l = g.emoji.map((x, i) => [x, i]).sort((a, b) => at(a[0].n) - at(b[0].n) || a[1] - b[1]).map(a => a[0]); g.emoji.splice(0, l.length, ...l); }
  else if (kind.startsWith('mu') && N.mu?.drop) { N.mu.drop(v, kind, keys); return; }
  renderAll();
};
/* ---------------- typing dots (Jack, 2026-11-15) ----------------
   Typing marks this seat in the open chat; a backspace or delete takes the mark off at once, and typing again puts it back.
   The dots in each chat are painted in place (no full redraw), and the chats on screen are the only ones listened to. */
function typed(v, ev){
  const ch = v.ui.ch; if (ch === 'gm' || (!isGM(v) && N.chPaused(ch))) return;
  const del = /^delete/.test(ev?.inputType || ''), on = !del && !!v.ui.draft.trim();
  const meta = v.ui.mode === 'ooc' || N.metaOnly(ch), c = N.charOf(v.role);
  N.typingMark(ch, v.role, on, meta ? 'meta' : 'rp', meta ? '' : isGM(v) ? v.ui.voice || 'Narrator' : (c && c.built ? c.short : G().P[v.role]?.name || ''));
}
let _tyw = '';
function typingWatch(){
  if (!N.typingWatch) return;
  const chs = [...new Set(views.filter(v => v.root.isConnected).map(v => v.ui.ch))], k = chs.join(',') + (document.hidden ? '|h' : '');
  if (k === _tyw || N.typingWatch(chs) === false) return; _tyw = k;
  N.typingStopAll(document.hidden ? [] : views.map(v => v.ui.ch + '|' + v.role));
}
/* The typing line sits at the bottom of the chat list like a message (Jack, 2026-11-20). Jake 2026-11-28: it used to open
   and close its own space, so every keystroke-and-backspace shoved the messages up and down and made them hard to tap,
   hold, react to or reply to. Now its space at the bottom of the list is always there (one short line, .tyrow in
   app.css), and only the name and dots fade in and out inside it: nothing above it ever moves.
   It is a data-keep element: redraws leave it alone, and it is only ever changed here. */
const TY_FADE = 340;
const tyCalm = matchMedia('(prefers-reduced-motion: reduce)');
function tyRow(v){
  const l = v.root.querySelector('.chat > .msgs[data-sk="msgs"]'); if (!l) return null;
  let r = l.querySelector(':scope > .tyrow');
  if (!r) {
    r = document.createElement('div'); r.className = 'tyrow'; r.id = 'tyr-' + v.id; r.setAttribute('data-keep', '');
    r.setAttribute('role', 'status'); r.setAttribute('aria-live', 'polite');
    r.innerHTML = '<div class="tyin"></div>'; r._h = '';
  }
  if (r.parentNode !== l || r !== l.lastElementChild) {
    /* the slot is added once per list: a list sitting on its newest line stays there */
    const pin = l.scrollHeight - l.scrollTop - l.clientHeight < 60;
    l.appendChild(r); if (pin) l.scrollTop = l.scrollHeight;
  }
  return r;
}
function tyPaintV(v){
  const r = tyRow(v); if (!r) return;
  const ch = v.ui.ch, g = G();
  /* a message from someone shown typing: their mark is passed over until they type again */
  const last = g.msgs.findLast(m => m.ch === ch), lk = (v._tyLast || (v._tyLast = {}));
  let landed = false;
  if (last && lk[ch] && lk[ch] !== last.id) {
    const T = (N.TYPING || {})[ch] || {}, e = T[last.by];
    if (e && r._seats && r._seats.includes(last.by)) { ((v._tyHush || (v._tyHush = {}))[ch] || (v._tyHush[ch] = {}))[last.by] = e; landed = true; }
  }
  if (last) lk[ch] = last.id;
  const h = ch === 'gm' ? '' : N.typingHtml(v), moved = r._ch !== ch; r._ch = ch;
  r._seats = N.typingSeats(v).map(([s]) => s);
  const inn = r.firstChild;
  if (moved) { clearTimeout(r._tm); r._h = ''; r.classList.remove('on'); inn.innerHTML = ''; }
  if (h === r._h) return;
  r._h = h; clearTimeout(r._tm);
  if (h) {
    const was = r.classList.contains('on') && inn.innerHTML; inn.innerHTML = h;
    if (!was) requestAnimationFrame(() => { if (r._h) r.classList.add('on'); });
  } else {
    r.classList.remove('on');
    if (landed || moved || tyCalm.matches) inn.innerHTML = '';
    else r._tm = setTimeout(() => { if (!r._h) inn.innerHTML = ''; }, TY_FADE);
  }
}
N.typingPaint = () => views.forEach(v => { if (v.root.isConnected) tyPaintV(v); });
document.addEventListener('visibilitychange', typingWatch);
function grow(ta){ ta.style.height = 'auto'; if (ta.value) ta.style.height = Math.min(ta.scrollHeight, 140) + 'px'; }

function chatVisible(v){
  if (v.ui.tab !== 'chat' || document.hidden) return false;
  if (N.fightAvail(v)) { if (v.dev === 'phone' && v.ui.fightPane === 'fight') return false; if (v.dev === 'desktop' && v.ui.fightOpen && G().combat.state === 'setup') return false; }
  return true;
}
function markSeen(v){
  const g = G(), seen = g.seen[v.role];
  if (!seen || !chatVisible(v) || (v.ui.historyAt && !v.ui.historyAt.latest)) return;
  let t = 0; for (const m of g.msgs) if (m.ch === v.ui.ch && m.t > t) t = m.t;
  if (t > (seen[v.ui.ch] || 0)) { seen[v.ui.ch] = t; N.clearNotes && N.clearNotes([v.ui.ch]); }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) renderAll(); });
/* a page the browser brings back from its back/forward memory counts as a fresh load: talk starts out of character again */
window.addEventListener('pageshow', e => { if (!e.persisted) return; for (const v of views) v.ui.mode = 'ooc'; renderAll(); });

/* ---------------- toasts ---------------- */
function toast(v, text, undo){
  v.ui.toast = {text, undo};
  clearTimeout(v._tt);
  v._tt = setTimeout(() => { v.ui.toast = null; render(v); }, undo ? 5000 : 3200);
}
N.toast = toast;
N.newFog = v => { if (!isGM(v) || !N.map3dOk || !N.map3dOk()) return false; try { return !localStorage.getItem('norne-new-fog'); } catch(e) { return false; } };

const local = (v, cx, cy) => { const r = v.root.getBoundingClientRect(); return {x:cx - r.left, y:cy - r.top, s:1}; };

/* ---------------- the scene at the time ----------------
   Scrolled back through a chat (or jumped to an old message), the banner shows the scene those messages were said in.
   The message on a line 40% down the list decides; back at the bottom the live scene returns. Only the banner is swapped,
   so a phone's flick keeps gliding.
   Jack (2026-11-14): scrolling past a scene's start or end stuttered and froze on his iPhone. A banner coming or going (or a
   taller one replacing a shorter one) changed the list's height in the middle of the flick, which stops an iPhone's glide
   dead and jolted every line on screen by a banner's height. So a swap from scrolling waits until the finger is up and the
   list has come to rest (see bind), and the lines are then held where they were on screen while the banner changes above. */
function pastCheck(v, el){
  const ui = v.ui, ch = ui.ch, g = G();
  let ref = null;
  if (v._jump && performance.now() - v._jump.t < 1400 && v._jump.ch === ch) ref = v._jump.id;
  else if (el.scrollHeight - el.scrollTop - el.clientHeight >= 60) {
    /* the line sits a set distance up from the list's bottom edge (the composer), measured while live. The banner changes
       above the list, so the line stays on the same message when it does and can't flip it back and forth */
    if (!ui.past || ui.past.ch !== ch || !v._line) v._line = Math.max(40, el.clientHeight * .6);
    const at = el.getBoundingClientRect().bottom - v._line;
    /* this runs on every frame of a scroll: the lines are listed once per redraw and the one on the mark is found by
       halving (they are in order down the list), instead of measuring every message each frame */
    let c = v._pl;
    if (!c || c.el !== el || c.n !== v._rn) c = v._pl = {el, n:v._rn, a:[...el.querySelectorAll(':scope > [data-mid], :scope > [data-scn], :scope > .mw > [data-scn]')]};
    let lo = 0, hi = c.a.length - 1, hit = -1;
    while (lo <= hi) { const mid = (lo + hi) >> 1; if (c.a[mid].getBoundingClientRect().top > at) hi = mid - 1; else { hit = mid; lo = mid + 1; } }
    if (hit >= 0) ref = c.a[hit].dataset.mid || c.a[hit].dataset.scn;
  }
  const live = g.scenes[ch], key = s => s ? s.msg : '';
  let next = null;
  if (ref) { const sc = N.sceneAt(ch, ref); if (sc !== undefined && key(sc) !== key(live)) next = {ch, ref, key:key(sc)}; }
  const was = ui.past && ui.past.ch === ch ? ui.past.key : null;
  if (next && ui.past && ui.past.ch === ch) ui.past.ref = next.ref;
  if ((next ? next.key : null) === was) { if (!next && ui.past && ui.past.ch !== ch) ui.past = null; return; }
  ui.past = next;
  /* swap only the banner (the New layout's one-line banner is .nl-scene: it used to be missed here, so banners piled up) */
  const box = el.parentElement, old = box && box.querySelector(':scope > .scene, :scope > .nl-scene'), html = N.sceneNow(v);
  const t = document.createElement('div'); t.innerHTML = html;
  const neu = t.firstElementChild;
  if (neu) neu.classList.add('swap');
  /* the list's top edge moves by however much taller or shorter the new banner is; the scroll moves with it, so the lines
     stay put on screen (not during a jump, which is gliding to its own message) */
  /* Jack (2026-11-28, desktop): the scroll is set from where it was before the swap, never "+=" after it. Taking a banner
     away at the very bottom makes the list taller, so the browser has already pulled the scroll back by the banner's height
     to fit; adding the difference again pushed the list a banner's height up from the bottom, the old scene's lines came
     back under the 60% line and their banner returned, so the chat bounced back up every time he scrolled down */
  const hold = !ref || ref !== v._jump?.id, y0 = hold ? el.getBoundingClientRect().top : 0, s0 = el.scrollTop;
  if (old && neu) old.replaceWith(neu); else if (old) old.remove();
  else if (neu && box) box.insertBefore(neu, box.querySelector(':scope > .fightbar') || el);
  if (hold) { const d = el.getBoundingClientRect().top - y0; if (Math.abs(d) >= 1) el.scrollTop = s0 + d; }
}
N.pastCheck = pastCheck;

/* Jack 2026-12-13: once someone has scrolled a chat a fair way up, a round arrow floats over its bottom corner and takes
   them back to the newest line; it goes away again near the bottom. Shown past about one screen up, hidden under 160px
   (two marks, so it can't flicker on the edge). It is a data-keep element of the .chat box, put there and changed only here */
function downBtn(el){
  const box = el.parentElement; if (!box || !box.classList.contains('chat')) return;
  let b = box.querySelector(':scope > .tobot');
  const gap = el.scrollHeight - el.scrollTop - el.clientHeight, on = b && b.classList.contains('on');
  const want = !!el.querySelector('[data-a="latestMsgs"]') || (on ? gap > 160 : gap > Math.max(320, el.clientHeight * .9));
  if (!want && !b) return;
  if (!b) {
    b = document.createElement('button'); b.type = 'button'; b.className = 'tobot'; b.id = 'tobot-' + (++downBtn.n); b.setAttribute('data-keep', '');
    b.setAttribute('aria-label', 'Newest messages'); b.tabIndex = -1; b.innerHTML = IC('caret');
    /* a straight jump, not a glide: a tap redraws the screen, and a redraw puts a list's scroll back, which stopped a glide dead */
    b.addEventListener('click', () => { const c = b.parentElement, l = c && c.querySelector(':scope > .msgs[data-sk]'); if (!l) return;
      const v = views.find(x => x.root.contains(c)); if (v) { v._jump = null; (v._sb || (v._sb = {}))[l.dataset.sk] = true; }
      if (v && v.ui.historyAt) { v.ui.historyAt = null; v.ui.stick = true; render(v); }
      l.scrollTop = l.scrollHeight; downBtn(l); });
    box.appendChild(b);
  }
  if (want) { const r = el.getBoundingClientRect(), br = box.getBoundingClientRect();
    b.style.bottom = Math.round(br.bottom - r.bottom + 14) + 'px'; b.style.right = Math.round(br.right - r.right + 14) + 'px'; }
  if (want !== on) { b.classList.toggle('on', want); b.tabIndex = want ? 0 : -1; }
}
downBtn.n = 0;
N.downBtn = downBtn;

/* ---------------- binding ---------------- */
function bind(v){
  const root = v.root;
  /* bottom-pinned lists (chats): remember whether the person sits on the newest line. Only a real scroll changes that;
     a picture or GIF growing above moves the content without a scroll event, so the list is pinned back down then */
  const sb = v._sb || (v._sb = {});
  /* measured once per frame, not once per scroll event: asking a list for its height makes the browser work out the page's styles on the spot */
  { const due = new Set(); let raf = 0;
    root.addEventListener('scroll', e => { const el = e.target; if (!el.dataset?.bottom || !el.dataset.sk) return; due.add(el);
      if (!raf) raf = requestAnimationFrame(() => { raf = 0; for (const l of due) if (l.isConnected) { sb[l.dataset.sk] = l.scrollHeight - l.scrollTop - l.clientHeight < 60; if (l.matches('.chat > .msgs')) downBtn(l); } due.clear(); }); }, true); }
  /* Storybook Night's glinting stars hold still while a finger is down or a list is moving: a running animation makes the
     browser work the page's styles out again on every frame of the scroll, right when it should be doing nothing but scrolling */
  { let tm = 0; const de = document.documentElement;
    const rest = () => { if (!tm) de.classList.add('sky-rest'); else clearTimeout(tm); tm = setTimeout(() => { tm = 0; de.classList.remove('sky-rest'); }, 350); };
    root.addEventListener('touchstart', rest, {passive:true, capture:true}); root.addEventListener('touchmove', rest, {passive:true, capture:true});
    root.addEventListener('wheel', rest, {passive:true, capture:true}); root.addEventListener('scroll', rest, true); }
  const repin = e => { const t = e.target; if (!t || t.tagName !== 'IMG') return;
    const l = t.closest('[data-sk][data-bottom]'); if (!l || !sb[l.dataset.sk] || (v._jump && performance.now() - v._jump.t < 1500)) return;
    if (l.scrollHeight - l.scrollTop - l.clientHeight > 1) l.scrollTop = l.scrollHeight; };
  root.addEventListener('load', repin, true); root.addEventListener('error', repin, true);
  root.addEventListener('error', e => { const t = e.target; if (!t || t.tagName !== 'IMG' || !t.matches('.m.gifm:not(.picm) img.gif')) return;
    const u = t.getAttribute('src'); if (!u || N.gifBad.has(u)) return; N.gifBad.add(u); renderAll(); }, true);
  /* the scene banner follows the scroll once the list is at rest: no finger on the screen and no scroll for a moment
     (an iPhone keeps sending scroll events while a flick glides). Changing it mid-flick stuttered, see pastCheck */
  { let tm = 0, tgt = null, down = 0;
    const later = () => { clearTimeout(tm); tm = setTimeout(() => { tm = 0; if (!down && tgt && tgt.isConnected) pastCheck(v, tgt); }, 160); };
    root.addEventListener('scroll', e => { const el = e.target; if (!el.matches || !el.matches('.chat > .msgs[data-sk="msgs"]')) return; tgt = el; later(); }, true);
    root.addEventListener('touchstart', e => { down = e.touches.length; }, {passive:true, capture:true});
    const up = e => { down = e.touches.length; if (!down && tgt) later(); };
    root.addEventListener('touchend', up, {passive:true, capture:true}); root.addEventListener('touchcancel', up, {passive:true, capture:true});
    /* a finger or wheel on the chat takes over from a jump that is still gliding */
    const mine = e => { if (v._jump && e.target.closest && e.target.closest('.chat > .msgs')) v._jump = null; };
    root.addEventListener('wheel', mine, {passive:true}); root.addEventListener('touchstart', mine, {passive:true}); }
  /* the speak-as picker must not close the phone keyboard: taps on it never take focus from the message box */
  const KB = '.composer .voice,.composer .emob,.composer .replying button,.pop .opt[data-a="voice"],.pop .emo,.scrim[data-a="closePop"]';
  const typing = () => document.activeElement && document.activeElement.matches('.composer textarea');
  root.addEventListener('pointerdown', e => { v.kb = typing() && !!e.target.closest(KB); });
  root.addEventListener('mousedown', e => { if (e.target.closest(KB) && typing()) e.preventDefault(); });
  /* iPhone Safari moves focus after touchend, so a plain tap there is turned into the click by hand (a drag still scrolls the list) */
  let kt = null;
  root.addEventListener('touchstart', e => { const t = e.touches[0]; kt = e.touches.length === 1 && e.target.closest(KB) ? {x:t.clientX, y:t.clientY} : null; }, {passive:true});
  root.addEventListener('touchend', e => {
    const k = kt, t = e.changedTouches[0], el = e.target.closest(KB); kt = null;
    if (!k || !el || !typing() || !e.cancelable || Math.hypot(t.clientX - k.x, t.clientY - k.y) > 10) return;
    e.preventDefault(); v.kb = true; el.click();
  });
  /* desktop: drag a line between panels to share the room (chat list | page, main panel | side panel, top | bottom of the side panel);
     double-click a line puts it back */
  let gripLive = null;
  const GRIPS = {
    /* the new layout's labelled nav | the chat (Jack, 2026-12-09, iPhone Duo) */
    navgrip:{box:g => g.closest('.nav'), key:() => 'navW', css:'--navw', host:b => b.closest('.shell'), size:(r, ev) => Math.min(340, Math.max(170, ev.clientX - r.left))},
    railgrip:{box:g => g.closest('.page'), key:b => b.dataset.wk || 'railW', css:'--railw', size:(r, ev) => Math.min(r.width - (v._duo ? 300 : 380), Math.max(v._duo ? 200 : 260, r.right - ev.clientX))},
    rowgrip:{box:g => g.closest('.rail'), key:b => b.closest('.page').dataset.hk || 'rcH', css:'--rch', size:(r, ev) => Math.min(r.height - 140, Math.max(120, r.bottom - ev.clientY))},
    shelfgrip:{box:g => g.closest('.shelf'), key:() => 'shelfW', css:'--shelfw', host:b => b.closest('.shell'), size:(r, ev) => Math.min(420, Math.max(190, ev.clientX - r.left))},
    /* the scene banner's bottom edge: from a slim strip up to two thirds of the chat */
    scenegrip:{box:g => g.closest('.scene'), key:() => 'sceneH', css:'--sceneh', size:(r, ev, box) => Math.max(120, Math.min(ev.clientY - r.top, Math.max(160, (box.parentElement?.clientHeight || 600) * .66)))}
  };
  const gripOf = t => { for (const c in GRIPS) { const g = t.closest('.' + c); if (g) return [g, GRIPS[c]]; } return []; };
  root.addEventListener('pointerdown', e => {
    const [grip, G2] = gripOf(e.target), box = grip && G2.box(grip);
    if (!box || e.button !== 0) return;
    if (gripLive) gripLive();
    e.preventDefault(); try { grip.setPointerCapture(e.pointerId); } catch(err) {}
    const page = grip.closest('.page') || grip.closest('.shell'); page.classList.add('resizing'); grip.classList.add('on');
    const r = box.getBoundingClientRect(), k = G2.key(box), host = G2.host ? G2.host(box) : box;
    /* a chat read at its newest line stays at its newest line while the scene above it grows or shrinks */
    const ml = grip.classList.contains('scenegrip') && box.parentElement?.querySelector(':scope > .msgs'), low = ml && ml.scrollHeight - ml.scrollTop - ml.clientHeight < 60;
    const move = ev => { v.ui[k] = Math.round(G2.size(r, ev, box)); host.style.setProperty(G2.css, v.ui[k] + 'px'); if (low) ml.scrollTop = ml.scrollHeight; if (paneShows(v, 'map')) mapFrame(v); };
    /* The drag always ends, whatever the phone does with the finger (Jack, 2026-12-10, iPhone Duo: "half the buttons don't
       react"). While a line is held the page under it takes no taps (.resizing), so a drag whose end never arrived left
       that part of the screen dead. The end is now taken from the line, from the window, and from the finger itself;
       gripFree below also clears a held line the next time anything is touched. (The page-wide touch block added
       earlier the same day is gone: it could outlive the drag and swallow taps everywhere.) */
    let done = false;
    const up = () => { if (done) return; done = true; gripLive = null;
      grip.removeEventListener('pointermove', move); page.classList.remove('resizing'); grip.classList.remove('on');
      for (const t of ['pointerup', 'pointercancel', 'touchend', 'touchcancel', 'blur']) window.removeEventListener(t, up, true);
      grip.removeEventListener('lostpointercapture', up);
      if (window.scrollY || window.scrollX) window.scrollTo(0, 0);
      if (v.ui[k] != null) try { localStorage.setItem('norne-' + k.toLowerCase(), v.ui[k]); } catch(err) {} };
    gripLive = up;
    grip.addEventListener('pointermove', move); grip.addEventListener('lostpointercapture', up);
    for (const t of ['pointerup', 'pointercancel', 'touchend', 'touchcancel', 'blur']) window.addEventListener(t, up, true);
  });
  /* nothing is being dragged, yet a line is still marked as held: let go of it before this touch is handled */
  const gripFree = e => {
    if (gripLive && !gripOf(e.target)[0]) gripLive();
    if (!gripLive) root.querySelectorAll('.resizing').forEach(x => x.classList.remove('resizing')), root.querySelectorAll('.railgrip.on,.navgrip.on,.rowgrip.on,.shelfgrip.on,.scenegrip.on').forEach(x => x.classList.remove('on'));
  };
  root.addEventListener('pointerdown', gripFree, true); root.addEventListener('touchstart', gripFree, {capture:true, passive:true});
  document.addEventListener('visibilitychange', () => { if (gripLive) gripLive(); });
  root.addEventListener('dblclick', e => {
    const [grip, G2] = gripOf(e.target), box = grip && G2.box(grip); if (!box) return;
    const k = G2.key(box); v.ui[k] = null; try { localStorage.removeItem('norne-' + k.toLowerCase()); } catch(err) {} render(v);
  });
  /* Jake: a chat portrait seen bigger. Phone: press and hold the little picture, it shows while the finger stays down.
     Computer: click it, it stays until a click anywhere else. Only pictures, not the letter circles. The big one sits in the
     .app root (data-keep, so redraws leave it alone), fixed on the screen next to the little one. */
  /* Jake (Nov 24): the big portrait on a character sheet (PC, NPC or a card you know) opens the same way */
  const PEEK = '.msgs .m > .av, .pc-hero > .av';
  const peekAv = t => { const a = t?.closest?.(PEEK); return a && a.querySelector('img') ? a : null; };
  let pk = null, pkTouch = 0;
  const peekHide = () => { if (!pk) return; clearTimeout(pk.tm); pk.el?.remove(); document.removeEventListener('touchmove', pkHold, {passive:false}); pk = null; };
  const pkHold = e => { if (pk?.el && e.cancelable) e.preventDefault(); };
  const peekShow = a => {
    const r = a.getBoundingClientRect(), W = innerWidth, H = innerHeight, S = Math.min(TOUCH.matches ? 220 : 260, W - 32);
    const who = a.parentElement.querySelector('.who')?.firstChild, name = (who && who.nodeType === 3 ? who.nodeValue : a.parentElement.querySelector('.who, h2')?.textContent || '').trim();
    /* an id of its own: a redraw matches elements without one by their place, and could turn this into the toast that follows it */
    const el = document.createElement('div'); el.className = 'avpeek'; el.id = 'avpeek-' + v.id; el.setAttribute('data-keep', ''); el.setAttribute('aria-hidden', 'true');
    const big = a.cloneNode(true); big.classList.add('big'); big.style.setProperty('--s', S + 'px'); el.appendChild(big);
    if (name) { const b = document.createElement('b'); b.textContent = name; el.appendChild(b); }
    /* Jake: a link to that character's sheet on the Character tab, when some of it is revealed to this player */
    const mid = a.closest('[data-mid]')?.dataset.mid, card = mid && N.msgCard(G().msgs.find(x => x.id === mid), v.role);
    if (card) { const l = document.createElement('button'); l.type = 'button'; l.className = 'avsheet'; l.dataset.a = 'avSheet'; l.dataset.v = card;
      l.innerHTML = IC('scroll') + '<span>Character sheet</span>' + IC('right'); el.appendChild(l); el.classList.add('link'); el.removeAttribute('aria-hidden'); }
    /* phone: above the finger (the finger covers the little one), centred; computer: beside it, kept on the screen */
    let x, y;
    const ex = card ? 46 : 0;
    if (TOUCH.matches) { x = Math.max(16, Math.min(W - S - 16, r.left + r.width / 2 - S / 2)); y = r.top - S - 44 - ex; if (y < 12) y = Math.min(H - S - 40 - ex, r.bottom + 16); }
    else { x = Math.min(W - S - 16, r.right + 12); y = Math.max(12, Math.min(H - S - 40 - ex, r.top - S / 2)); }
    el.style.left = Math.round(x) + 'px'; el.style.top = Math.round(y) + 'px';
    v.root.appendChild(el); pk.el = el; pk.av = a;
  };
  N.peekHide = () => peekHide();
  /* Jake: wiki (and newspaper) pictures seen big. Computer: click one. Phone: press and hold it (a plain tap still scrolls).
     It fills the screen over everything (data-keep, so redraws leave it); arrows step through the pictures beside it */
  const BIGP = '.article .wfig img, .paper .pfig img';
  let bx = null;
  const bigHide = () => { if (!bx) return; bx.el.remove(); bx = null; };
  const bigShow = img => {
    bigHide();
    const set = [...(img.closest('.wcar-s, .wfigs, .paper') || img.parentElement).querySelectorAll('.wfig img, .pfig img')], el = document.createElement('div');
    el.className = 'picbox'; el.id = 'picbox-' + v.id; el.setAttribute('data-keep', ''); el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Picture');
    const lab = img.closest('.wcar')?.querySelector('.wcar-l')?.textContent || '';
    const draw = i => { const im = set[i], cap = im.closest('figure')?.querySelector('figcaption')?.innerHTML || '';
      el.innerHTML = `<button type="button" class="ibtn pbx" aria-label="Close">${IC('x')}</button><figure><img src="${N.esc(im.currentSrc || im.src)}" alt="${N.esc(im.alt || '')}">${lab || cap ? `<figcaption>${lab ? `<small>${N.esc(lab)}</small>` : ''}${cap}</figcaption>` : ''}</figure>${set.length > 1 ? `<button type="button" class="ibtn pbp" aria-label="Previous picture">${IC('left')}</button><button type="button" class="ibtn pbn" aria-label="Next picture">${IC('right')}</button><span class="pbc">${i + 1} / ${set.length}</span>` : ''}`;
      bx.i = i; };
    bx = {el, i:0, t:Date.now()}; draw(Math.max(0, set.indexOf(img)));
    el.addEventListener('click', e => { e.stopPropagation(); if (Date.now() - bx.t < 450) return;
      if (e.target.closest('.pbp')) return draw((bx.i + set.length - 1) % set.length); if (e.target.closest('.pbn')) return draw((bx.i + 1) % set.length);
      if (!e.target.closest('img')) bigHide(); });
    v.root.appendChild(el);
  };
  N.bigHide = bigHide;
  let bh = null;
  root.addEventListener('touchstart', e => { clearTimeout(bh?.tm); bh = null; const im = e.touches.length === 1 && e.target.closest?.(BIGP); if (!im) return;
    const t = e.touches[0]; bh = {x:t.clientX, y:t.clientY, tm:setTimeout(() => { bh = null; bigShow(im); try { navigator.vibrate?.(8); } catch(err) {} }, 380)}; }, {passive:true});
  root.addEventListener('touchmove', e => { if (!bh) return; const t = e.touches[0]; if (Math.hypot(t.clientX - bh.x, t.clientY - bh.y) > 8) { clearTimeout(bh.tm); bh = null; } }, {passive:true});
  root.addEventListener('touchend', () => { if (bh) { clearTimeout(bh.tm); bh = null; } }, {passive:true});
  root.addEventListener('contextmenu', e => { if ((e.target.closest?.(BIGP) || e.target.closest?.(PEEK) || e.target.closest?.('.avpeek')) && TOUCH.matches) e.preventDefault(); });
  root.addEventListener('click', e => { if (TOUCH.matches || Date.now() - pkTouch < 700) return; const im = e.target.closest?.(BIGP); if (im && !e.target.closest('a,button')) bigShow(im); });
  addEventListener('keydown', e => { if (e.key === 'Escape') bigHide(); });
  /* a carousel's dots and count follow its scrolling (and render() puts them back after a redraw, see carSync) */
  root.addEventListener('scroll', e => { const s = e.target; if (s.classList?.contains('wcar-s')) carSync(s); }, true);
  root.addEventListener('touchstart', e => {
    if (pk?.stay && e.target.closest?.('.avpeek')) return;
    peekHide(); pkTouch = Date.now();
    const a = e.touches.length === 1 && peekAv(e.target); if (!a) return;
    const t = e.touches[0]; pk = {x:t.clientX, y:t.clientY, tm:setTimeout(() => { if (!pk) return; peekShow(a); try { navigator.vibrate?.(8); } catch(err) {} document.addEventListener('touchmove', pkHold, {passive:false}); }, 170)};
  }, {passive:true});
  root.addEventListener('touchmove', e => { if (!pk || pk.el) return; const t = e.touches[0]; if (Math.hypot(t.clientX - pk.x, t.clientY - pk.y) > 8) peekHide(); }, {passive:true});
  /* a big picture with a sheet link stays up after the finger lifts, so the link can be tapped; the next tap elsewhere closes it */
  root.addEventListener('touchend', e => { if (pk?.stay && e.target.closest?.('.avpeek')) return; pkTouch = Date.now();
    if (pk?.el?.classList.contains('link') && !pk.stay) { pk.stay = true; clearTimeout(pk.tm); document.removeEventListener('touchmove', pkHold, {passive:false}); return; }
    peekHide(); });
  root.addEventListener('touchcancel', peekHide);
  root.addEventListener('click', e => { if (Date.now() - pkTouch < 700) return; const a = peekAv(e.target); if (!a) return;
    const same = pk?.av === a; peekHide(); if (!same) { pk = {}; peekShow(a); } }, true);
  document.addEventListener('pointerdown', e => { if (pk?.el && !TOUCH.matches && !peekAv(e.target) && !e.target.closest?.('.avpeek')) peekHide(); }, true);
  root.addEventListener('scroll', e => { if (pk?.el && e.target.matches?.('.msgs, .scroll, .page, .sheet-b')) peekHide(); }, true);
  addEventListener('keydown', e => { if (e.key === 'Escape') peekHide(); });
  addEventListener('resize', peekHide);
  /* Jack, 2026-12-14: on a phone, press and hold your picture (the round one that opens Settings) to switch character. A
     ring of your characters opens beside it; slide the finger onto one and let go to switch, let go anywhere else to
     close it. A plain tap still opens Settings. On a computer it is a right-click on the picture, then a click on a
     character (a click anywhere else closes it). */
  /* the wheel's helpers are wh*: a local swEnd here once hid the swipe code's own swEnd (below), so every swipe stuck
     where the finger let go (Jack, 2026-12-14) */
  const WHEELB = '.me-btn, .who, [data-a="sheet"][data-v="profile"]';
  let sWh = null;
  const whSeats = () => { const my = N.me && N.me(); return my && !isGM(v) ? N.seatsOf(my) : []; };
  const whClose = () => { if (!sWh) return; clearTimeout(sWh.tm); sWh.el?.remove(); document.removeEventListener('touchmove', whHold, {capture:true, passive:false}); sWh = null; };
  const whHold = e => { if (!sWh?.el) return; e.stopPropagation(); if (e.cancelable) e.preventDefault(); };
  const whOpen = () => {
    const ss = whSeats(), g = G(), R0 = v.root.getBoundingClientRect(), r = sWh.btn.getBoundingClientRect();
    const bx = r.left + r.width / 2 - R0.left, by = r.top + r.height / 2 - R0.top, W = R0.width, H = R0.height, n = ss.length;
    /* a ring of your characters round a point near the picture, pulled in from the screen's edges so every one fits */
    const R = Math.max(96, n * 84 / (Math.PI * 2)), cx = Math.max(R + 46, Math.min(W - R - 46, bx)), cy = Math.max(R + 56, Math.min(H - R - 56, by));
    const a0 = Math.atan2(by - cy, bx - cx) + (Math.hypot(by - cy, bx - cx) > 8 ? Math.PI / n : -Math.PI / 2);
    const el = document.createElement('div'); el.className = 'seatwheel'; el.id = 'seatwheel-' + v.id; el.setAttribute('data-keep', ''); el.setAttribute('role', 'listbox'); el.setAttribute('aria-label', 'Switch character');
    sWh.items = ss.map((s, i) => {
      const c = g.chars[g.P[s]?.char || 'pc' + s.slice(1)], k = c?.built ? {short:c.short, portrait:c.portrait} : N.seatCard(s);
      const a = a0 + Math.PI * 2 * i / n, x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R;
      const d = document.createElement('div'); d.className = 'sw-i' + (s === v.role ? ' cur' : ''); d.style.left = x + 'px'; d.style.top = y + 'px'; d.setAttribute('role', 'option');
      d.innerHTML = N.av({name:k?.short || '?', portrait:k?.portrait || null, color:g.P[s]?.color}, 58) + `<b>${N.esc(k?.short || 'New character')}</b>`;
      el.appendChild(d); return {s, x, y, d};
    });
    const ring = document.createElement('div'); ring.className = 'sw-ring'; ring.style.cssText = `left:${cx}px;top:${cy}px;width:${R * 2}px;height:${R * 2}px`; el.prepend(ring);
    v.root.appendChild(el); sWh.el = el; sWh.R0 = R0;
    document.addEventListener('touchmove', whHold, {capture:true, passive:false});
    try { navigator.vibrate?.(10); } catch(err) {}
  };
  const whPick = (cx, cy) => {
    if (!sWh?.el) return null; const x = cx - sWh.R0.left, y = cy - sWh.R0.top;
    let best = null, bd = 62; for (const it of sWh.items) { const d = Math.hypot(it.x - x, it.y - y); if (d < bd) { bd = d; best = it; } }
    for (const it of sWh.items) it.d.classList.toggle('on', it === best);
    return best;
  };
  root.addEventListener('pointerdown', e => {
    if (sWh?.click) return;        /* a right-click opened it: the next click picks or closes (pointerup below) */
    whClose(); if (e.button || e.pointerType === 'mouse') return;
    const b = e.target.closest?.(WHEELB); if (!b || whSeats().length < 2) return;
    sWh = {btn:b, x:e.clientX, y:e.clientY, tm:setTimeout(() => { if (sWh) whOpen(); }, 380)};
  });
  document.addEventListener('pointermove', e => {
    if (!sWh) return;
    if (!sWh.el) { if (Math.hypot(e.clientX - sWh.x, e.clientY - sWh.y) > 10) whClose(); return; }
    sWh.cur = whPick(e.clientX, e.clientY);
  }, true);
  const whEnd = e => {
    if (!sWh) return; if (!sWh.el) { whClose(); return; }
    if (sWh.click && e && e.button !== 0) return;
    const it = e && e.type === 'pointerup' ? whPick(e.clientX, e.clientY) : null, click = sWh.click; whClose();
    /* the lift must not also tap the picture (that would open Settings) */
    if (!click) { v.suppress = true; setTimeout(() => { v.suppress = false; }, 450); }
    if (it && it.s !== v.role) act(v, 'seatGo', {dataset:{v:it.s}});
  };
  document.addEventListener('pointerup', whEnd, true);
  document.addEventListener('pointercancel', e => { if (sWh && !sWh.el) whClose(); }, true);
  root.addEventListener('contextmenu', e => {
    const b = e.target.closest?.(WHEELB); if (!b) return;
    if (sWh || TOUCH.matches) { e.preventDefault(); return; }
    if (whSeats().length < 2) return;
    e.preventDefault(); sWh = {btn:b, click:true}; whOpen(); sWh.cur = whPick(e.clientX, e.clientY);
  });
  addEventListener('keydown', e => { if (e.key === 'Escape') whClose(); });
  /* Jack, 2026-12-14: a sheet that rises from the bottom (Settings, Search, notes...) is pulled down to close it, like the
     grab bar on top suggests. From its header anywhere; from its list only while the list is scrolled to the top. Past a
     third of its height, or a quick flick, it closes; otherwise it springs back. */
  let shPull = null;
  const shScrolled = (el, sh) => { for (let x = el; x && x !== sh; x = x.parentElement) if (x.scrollTop > 0 && x.scrollHeight > x.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(x).overflowY)) return true; return false; };
  root.addEventListener('touchstart', e => {
    shPull = null;
    if (!v.ui.sheet || e.touches.length !== 1 || !TOUCH.matches) return;
    const sh = e.target.closest('.sheet'); if (!sh || !sh.parentElement || sh.closest('.framer') || e.target.closest('input,textarea,select,[data-rs],[data-mapcv],[data-m3d],.fr-stage')) return;
    /* only sheets that sit on the bottom edge (a phone, the folded Duo); the computer's centred windows don't pull */
    if (Math.abs(sh.getBoundingClientRect().bottom - root.getBoundingClientRect().bottom) > 2) return;
    const t = e.touches[0];
    shPull = {sh, t:e.target, head:!e.target.closest('.sh-b,.sh-f'), x:t.clientX, y:t.clientY, dy:0, vel:0, last:[t.clientY, e.timeStamp]};
  }, {passive:true});
  root.addEventListener('touchmove', e => {
    const p = shPull; if (!p) return; const t = e.touches[0], dx = t.clientX - p.x, dy = t.clientY - p.y;
    if (!p.on) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (dy <= 0 || Math.abs(dx) > dy || (!p.head && shScrolled(p.t, p.sh))) { shPull = null; return; }
      p.on = true; p.y0 = t.clientY; p.sh.style.animation = 'none'; p.sh.style.transition = 'none';
      p.scrim = p.sh.parentElement.querySelector('.scrim[data-a="closeSheet"]');
    }
    if (e.cancelable) e.preventDefault();
    p.dy = Math.max(0, t.clientY - p.y0); p.sh.style.transform = `translateY(${p.dy}px)`;
    if (p.scrim) p.scrim.style.opacity = String(Math.max(0, 1 - p.dy / Math.max(1, p.sh.offsetHeight)));
    p.vel = (t.clientY - p.last[0]) / Math.max(1, e.timeStamp - p.last[1]); p.last = [t.clientY, e.timeStamp];
  }, {passive:false});
  const shPullEnd = () => {
    const p = shPull; shPull = null; if (!p?.on) return;
    const h = p.sh.offsetHeight, go = p.dy > Math.min(160, h / 3) || (p.vel > .35 && p.dy > 24);
    p.sh.style.transition = 'transform .2s cubic-bezier(.2,.8,.2,1)'; if (p.scrim) p.scrim.style.transition = 'opacity .2s';
    if (!go) { p.sh.style.transform = ''; if (p.scrim) p.scrim.style.opacity = ''; setTimeout(() => { p.sh.style.transition = ''; if (p.scrim) p.scrim.style.transition = ''; }, 220); return; }
    p.sh.style.transform = `translateY(${h + 24}px)`; if (p.scrim) p.scrim.style.opacity = '0';
    setTimeout(() => { act(v, 'closeSheet', {dataset:{}}); render(v);
      /* if the sheet had to stay (an unanswered question), put it back */
      const still = v.root.querySelector('.sheet'); if (still) { still.style.transform = ''; still.style.transition = ''; }
      const sc = v.root.querySelector('.scrim[data-a="closeSheet"]'); if (sc) { sc.style.opacity = ''; sc.style.transition = ''; } }, 190);
  };
  root.addEventListener('touchend', shPullEnd);
  root.addEventListener('touchcancel', () => { if (shPull?.on) { shPull.dy = 0; shPull.vel = 0; } shPullEnd(); });
  /* long-press a message on a phone to react, reply or (GM) edit it; a right-click does the same on a computer */
  let lp = null;
  /* a new finger down is a new tap: the 'swallow the lift' guard below is only for the press that opened the menu.
     iPhone sends no click after a long-press, and its touchend never reaches us (the pressed message was redrawn),
     so lp and the guard would otherwise linger and eat the first tap on Reply, Copy text or Edit message */
  root.addEventListener('pointerdown', () => { v.lpHold = false; if (lp?.fired) { clearTimeout(lp.tm); lp = null; } }, true);
  const lpOpen = id => { if (v.ui.pop?.mid === id || !v.root.querySelector(`[data-mid="${CSS.escape(id)}"]`)) return; v.ui.sheet = null; act(v, 'msgMenu', {dataset:{v:id, lp:1}}); render(v); };
  root.addEventListener('touchstart', e => {
    clearTimeout(lp?.tm); lp = null;
    const w = e.touches.length === 1 && e.target.closest('.msgs [data-mid]');
    if (!w || e.target.closest('button,a,input,textarea,.roll .rh') || peekAv(e.target)) return;
    const t = e.touches[0], id = w.dataset.mid;
    lp = {x:t.clientX, y:t.clientY, id, tm:setTimeout(() => { lp.fired = true; v.lpHold = true; try { getSelection()?.removeAllRanges(); } catch(err) {} try { navigator.vibrate?.(12); } catch(err) {} lpOpen(id); }, 480)};
  }, {passive:true});
  root.addEventListener('touchmove', e => { if (!lp || lp.fired) return; const t = e.touches[0]; if (Math.hypot(t.clientX - lp.x, t.clientY - lp.y) > 10) { clearTimeout(lp.tm); lp = null; } }, {passive:true});
  root.addEventListener('touchend', e => { if (!lp) return; clearTimeout(lp.tm); if (lp.fired && e.cancelable) e.preventDefault(); lp = null; });
  root.addEventListener('touchcancel', () => { if (lp) { clearTimeout(lp.tm); lp = null; } });
  root.addEventListener('selectstart', e => { const t = e.target.nodeType === 1 ? e.target : e.target.parentElement; if (TOUCH.matches && !t?.closest('input,textarea,[contenteditable]')) e.preventDefault(); });
  root.addEventListener('contextmenu', e => {
    const w = e.target.closest('.msgs [data-mid]'); if (!w || e.target.closest('textarea,input')) return;
    if (TOUCH.matches && peekAv(e.target)) { e.preventDefault(); return; }
    e.preventDefault(); if (lp?.fired || v.ui.pop?.mid === w.dataset.mid) return; lpOpen(w.dataset.mid);
  });
  root.addEventListener('click', e => {
    if (v.suppress) { v.suppress = false; e.preventDefault(); e.stopPropagation(); return; }
    /* lifting the finger after a long-press must not also tap the menu that opened under it
       (the pressed message was redrawn, so its touchend never reaches us) */
    if (v.lpHold) { v.lpHold = false; e.preventDefault(); return; }
    // Keep the browser's native download gesture. The GM must still confirm the file opened.
    const archive = e.target.closest('a[download]');
    if (archive && v.ui.sheet === 'wipe' && archive.href === v.ui.wipe?.url) {
      v.ui.wipe.requested = true;
      const ok = root.querySelector('[data-a="wipeOk"]');
      if (ok) ok.disabled = false;
      return;
    }
    /* a web link typed in text opens in a new tab by itself, even inside something tappable */
    if (e.target.closest('a.ul[href]')) { e.stopPropagation(); return; }
    const ha = e.target.closest('[data-hs]');
    if (ha) { const r = ha.parentElement.querySelector(HS); if (r) r.scrollBy({left:+ha.dataset.hs * Math.max(120, r.clientWidth * .7), behavior:'smooth'}); return; }
    const a = e.target.closest('[data-a]');
    if (a && root.contains(a)) {
      if (a.disabled) return; e.preventDefault();
      /* phones, GM: picking anything in the pulled-up fight controls drops them back down to the board and results */
      if (v.ui.sheet === 'gmFight' && a.closest('.gmfs')) v.ui.sheet = null;
      if (a.closest('.composer, .fc-comp, .msgs')) activateColumn(e);
      if (a.isConnected) act(v, a.dataset.a, a, e);
      if (v.kb) { v.kb = false; const ta = myBox(v); if (ta && !typing()) ta.focus({preventScroll:true}); }
      return;
    }
    const tok = e.target.closest('[data-tok]'); if (tok) { tokClick(v, tok.dataset.tok); return; }
    const pin = e.target.closest('[data-pin]'); if (pin && !(isGM(v) && v.ui.mapEdit) && pinGo(v, pin.dataset.pin)) return;
    if (pin) { v.ui.pinSel = v.ui.pinSel === pin.dataset.pin ? null : pin.dataset.pin; render(v); return; }
    const zone = e.target.closest('[data-zone]'); if (zone) { zoneClick(v, zone.dataset.zone); return; }
    if (e.target.closest('[data-mapcv]') && v.ui.addPin) { addPinAt(v, e); return; }
    if (e.target.closest('[data-board]') && (v.ui.tokSel || v.ui.zoneSel)) { v.ui.tokSel = null; v.ui.zoneSel = null; render(v); }
  });
  root.addEventListener('input', e => { const el = e.target; if (el.dataset.i) input(v, el, e); });
  root.addEventListener('focusout', e => { if (e.target.dataset?.i === 'draft') N.typingMark(e.target.dataset.channel || v.ui.ch, v.role, false); });
  root.addEventListener('focusin', e => { if (e.target.closest('.composer, .fc-comp')) activateColumn(e); });
  root.addEventListener('focusin', e => { const el = e.target; if (el.id && el.matches('textarea, input.inp:not([type]), input.inp[type=text]') && el.dataset.i !== 'draft' && !el.closest('.pop')) v._fld = el.id; });
  root.addEventListener('change', e => { const el = e.target; if (el.dataset.i) change(v, el); });
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && N.nlOn(v) && isGM(v)) { e.preventDefault(); v.ui.pop = null; v.ui.actSub = null; v.ui.actQ = ''; openSheet(v, 'actions', {}); render(v); const f = v.root.querySelector(`#actq-${v.id}`); if (f) f.focus({preventScroll:true}); return; }
  });
  root.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.target.dataset.i === 'draft' && N.enterSends()) {
      e.preventDefault(); activateColumn(e);
      if (e.target.dataset.channel === v.ui.ch && e.target.isConnected) send(v);
    }
    if (e.key === 'Enter' && !e.isComposing && e.target.dataset.i === 'fcDraft') {
      e.preventDefault(); activateColumn(e);
      if (e.target.isConnected) fcSend(v, e.target.dataset);
    }
    if (e.key === 'Enter' && !e.isComposing && e.target.dataset.i === 'dOth') { e.preventDefault(); e.target.parentElement.querySelector('button')?.click(); }
    if (e.key === 'Enter' && !e.isComposing && e.target.dataset.enter) { e.preventDefault(); e.target.parentElement.querySelector(`[data-a="${e.target.dataset.enter}"]`)?.click(); }
    if (e.key === 'Enter' && e.target.dataset.i === 'gold') { e.preventDefault(); e.target.blur(); }
    if (e.key === 'Enter' && !e.isComposing && N.pn && N.pn.enter(v, e.target)) e.preventDefault();
    if (e.key === 'Escape') { if (v.ui.drawerOpen) v.ui.drawerOpen = false; else if (v.ui.shelf) v.ui.shelf = false; else if (v.ui.pop) v.ui.pop = null; else if (v.ui.sheet) v.ui.sheet = v.ui.sheet === 'scenePics' ? 'scene' : null; else if (v.ui.reply) v.ui.reply = null; else { v.ui.targeting = null; v.ui.placing = null; v.ui.tokSel = null; } render(v); }
  });
  root.addEventListener('pointerdown', e => { hsDrag(v, e); down(v, e); });
  /* two chats side by side: a press in the other column makes that chat the active one before the tap is handled */
  root.addEventListener('pointerdown', activateColumn, true);
  function activateColumn(e) {
    if (v._choosingColumn) return;
    v._choosingColumn = true;
    try { activateSplit(e); activateNotes(e); } finally { v._choosingColumn = false; }
  }
  function activateSplit(e) {
    const col = e.target.closest && e.target.closest('.pcol'); if (!col || col.classList.contains('on') || !N.splitOn(v)) return;
    const typed = e.type === 'pointerdown' && e.target.closest('textarea, input');
    /* the pressed column becomes the active one, whose ids and scroll keys are the plain ones (the other's end in "s" and "-2").
       Rename them on the page first, so the redraw keeps every element (the press lands where it was aimed, not on a new list)
       and each column keeps its own scroll place instead of taking the other's */
    const oth = [...v.root.querySelectorAll('.chatpair > .pcol')].find(c => c !== col), sid = v.id + 's';
    col.querySelectorAll('[id]').forEach(x => { if (x.id.includes(sid)) x.id = x.id.replace(sid, v.id); });
    col.querySelectorAll('[data-sk]').forEach(x => { x.dataset.sk = x.dataset.sk.replace(/-2$/, ''); });
    if (oth) { oth.querySelectorAll('[id]').forEach(x => { if (x.id.includes(v.id) && !x.id.includes(sid)) x.id = x.id.replace(v.id, sid); });
      oth.querySelectorAll('[data-sk]').forEach(x => { if (!/-2$/.test(x.dataset.sk)) x.dataset.sk += '-2'; }); }
    N.splitSwap(v); v.ui.side = col.dataset.col; v.ui.pop = null; if (v.ui.sheet === 'split2') v.ui.sheet = null; render(v);
    /* the redraw gave the box new ids, so the press would land on a box that's gone: put the cursor in the new one */
    if (typed) { e.preventDefault(); const t = v.root.querySelector('.pcol.on .composer textarea'); if (t) setTimeout(() => t.focus(), 0); }
  }
  /* GM notes beside a sheet: a press in the panel makes GM notes the active chat, a press on the sheet gives the old one back.
     Ids are renamed on the page first (like the two chats above) so the redraw keeps every element */
  function activateNotes(e) { if (!N.gnOn(v) || !e.target.closest) return;
    const side = e.target.closest('.gnside'), main = e.target.closest('.gn-main'); if (side ? v.ui.gnIn : !(main && v.ui.gnIn)) return;
    const box = v.root.querySelector('.gnside'), sid = v.id + 'g', typed = side && e.target.closest('textarea, input'); if (!box) return;
    box.querySelectorAll('[id]').forEach(x => { if (side) { if (x.id.includes(sid)) x.id = x.id.replace(sid, v.id); } else if (x.id.includes(v.id) && !x.id.includes(sid)) x.id = x.id.replace(v.id, sid); });
    N.gnSwap(v); v.ui.pop = null; render(v);
    /* the box is normally the same element after the redraw, so the press focuses it as usual; if not, put the cursor in the new one */
    if (typed && !typed.isConnected) { e.preventDefault(); const t = v.root.querySelector('.gnside .composer textarea'); if (t) setTimeout(() => t.focus(), 0); }
  }
  /* mouse wheel over a sideways row that doesn't fit scrolls it sideways (until its end, then the page scrolls as usual) */
  root.addEventListener('wheel', e => {
    if (e.ctrlKey || TOUCH.matches) return;
    const r = hsEl(e.target); if (!r || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    const d = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY, max = r.scrollWidth - r.clientWidth;
    if ((d < 0 && r.scrollLeft <= 0) || (d > 0 && r.scrollLeft >= max - 1)) return;
    e.preventDefault(); r.scrollLeft += d;
  }, {passive:false});
  root.addEventListener('scroll', e => { if (e.target.matches?.(HS) && e.target.parentElement?.classList.contains('hsw')) hsArrows(root); }, true);
  /* iPhone Safari zooms the whole page on a pinch unless its own gesture events are stopped over the map */
  root.addEventListener('gesturestart', e => { if (e.target.closest('[data-mapcv]')) e.preventDefault(); });
  root.addEventListener('wheel', e => { const cv = e.target.closest('[data-mapcv]'); if (cv) { e.preventDefault(); const r = cv.getBoundingClientRect(); mapWheel(v, Math.exp(-clamp(e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY, -120, 120) * (e.ctrlKey ? .01 : .0018)), e.clientX - r.left, e.clientY - r.top); } }, {passive:false});
  /* phones: swipes that follow the finger (see "swipes" below).
     In from the left edge, or across a page that has its own back arrow: one step back. At the top of a chat: the chat list,
     and pushing the list left puts it away. With a fight in this chat, swipe left for combat and right for roleplay. */
  /* things that are dragged themselves (the map, the fight board, the picture framer) never start a swipe, not even at the edge */
  const DRAGS = 'input,textarea,select,.tok,[data-rs],[data-zl],[data-mapcv],[data-m3d],.fr-stage';
  const NOSWIPE = HS + ',' + DRAGS + ',.pop,.sheet';
  let sw = null;
  /* a swipe that never took hold gives back the page it had already built underneath */
  const drop = () => { const s = sw; sw = null; if (s?.built && !s.on) { s.back(); v.swiping = 0; if (v._later) { v._later = false; render(v); } } };
  root.addEventListener('touchstart', e => {
    drop();
    if (swBusy(v)) return;
    const ui = v.ui, t = e.touches[0];
    if (v.dev !== 'phone' || e.touches.length > 1) return;
    const fa = ui.tab === 'chat' && N.fightAvail(v), inFight = fa && ui.fightPane === 'fight', side = N.sideOpen(v);
    const s = {x:t.clientX, y:t.clientY, pts:[[t.clientX, e.timeStamp]]};
    if (ui.shelf) { if (e.target.closest('.shelf,.shelf-scrim')) sw = Object.assign(s, {k:'shelf'}); return; }
    /* in a chat, in from the right edge opens the side panels (the same two as the desktop's right side) */
    if (ui.tab === 'chat' && !side && !inFight && !ui.sheet && !ui.pop && t.clientX > root.clientWidth - SW_EDGE_R && !e.target.closest(DRAGS)) {
      sw = Object.assign(s, {k:'side', edge:true});
      /* build the side panels now, while the finger is still crossing the first few pixels, so the swipe doesn't stall when it starts */
      setTimeout(() => { if (sw === s && !s.on && !s.built && (s.built = swStart(v, s, -1))) v.swiping = performance.now(); }, 0);
      return;
    }
    if (t.clientX < SW_EDGE && !inFight && !e.target.closest(DRAGS)) { sw = Object.assign(s, {k:'back', edge:true}); return; }
    if (ui.sheet || ui.pop || e.target.closest(NOSWIPE)) return;
    /* with the side panels open a swipe to the right anywhere goes back a step (a page's own back arrow first) */
    /* new layout (Jack, 2026-11-14): in the side panel a swipe left or right moves between its tabs (Sheet, Rolls, Inventory).
       Only a swipe in from the far left edge (above), the arrow, or Android's back button returns to the chat */
    if (side && N.nlOn(v)) { if (!hScroll(e.target, root)) sw = Object.assign(s, {k:'nltab'}); return; }
    /* new layout: the switch at the top of World (Wiki | News) and Character (Sheet | Inventory) also follows a swipe left or right.
       Inside an entry or the inventory the page's own back arrow keeps the swipe, as everywhere else */
    if (N.nlOn(v) && !side && !pageBack(v) && nlSegTo(v, 1, -1) && !hScroll(e.target, root)) { sw = Object.assign(s, {k:'nlseg'}); return; }
    if (!fa || side) { if (ui.tab !== 'map' && (side || pageBack(v)) && !hScroll(e.target, root)) sw = Object.assign(s, {k:'back'}); return; }
    /* the GM drawing zones drags on the board, so the board doesn't swipe then */
    if (inFight && isGM(v) && ui.cbTool === 'zone' && e.target.closest('[data-board]')) return;
    sw = Object.assign(s, {k:'pane'});
  }, {passive:true});
  /* the first few pixels decide: mostly sideways takes the swipe (and stops the list scrolling), otherwise it's a scroll */
  root.addEventListener('touchmove', e => {
    if (!sw) return;
    const t = e.touches[0], dx = t.clientX - sw.x, dy = t.clientY - sw.y;
    if (!sw.on) {
      const dead = sw.edge ? 6 : 10;
      if (Math.abs(dx) < dead && Math.abs(dy) < dead) return;
      if (e.touches.length > 1 || Math.abs(dx) < Math.abs(dy) * (sw.edge ? .9 : 1.5) || v.suppress || (sw.built ? dx > 0 : !swStart(v, sw, dx))) { drop(); return; }
      sw.on = true; v.swiping = performance.now();
    }
    if (e.cancelable) e.preventDefault();
    sw.pts.push([t.clientX, e.timeStamp]); if (sw.pts.length > 6) sw.pts.shift();
    sw.draw(sw.g = sw.at(dx));
  }, {passive:false});
  root.addEventListener('touchend', e => {
    const s = sw; sw = null;
    if (!s?.on) { if (s?.built) { sw = s; drop(); } return; }
    const t = e.changedTouches[0]; s.pts.push([t.clientX, e.timeStamp]);
    /* how fast the finger was going at the end, in px per ms, towards the goal */
    const a = s.pts.find(p => e.timeStamp - p[1] < 90) || s.pts[0], dt = Math.max(1, e.timeStamp - a[1]);
    const vel = (t.clientX - a[0]) / dt * s.dir, g = s.g = s.at(t.clientX - s.x);
    swEnd(v, s, vel > -.2 && (g > .4 || (vel > .3 && g > .04)), vel);
  });
  root.addEventListener('touchcancel', () => { const s = sw; sw = null; if (s?.on) swEnd(v, s, false, 0); else if (s?.built) { sw = s; drop(); } });
  /* iPhone Duo open screen (Jack, 2026-12-10): the desktop layout on a touch screen swipes like the phone does. In the side
     panel a swipe left or right moves between its tabs (Sheet, Rolls, Inventory); on World and Character it moves the
     switch at the top (Wiki | News, Sheet | Inventory). The panel follows the finger a little and slides in from the side
     it came from. Things that scroll sideways or are dragged themselves keep their own gesture. */
  let dsw = null;
  /* the top switch on World and Character; from the Character tab's Inventory a swipe right returns to the Sheet */
  const dseg = d => v.ui.tab === 'hero' && v.ui.heroInv && !isGM(v) ? (d < 0 ? u => { u.heroInv = false; } : null) : pageBack(v) ? null : nlSegTo(v, d);
  const dswBody = n => root.querySelector(`.rail.nlr .pane.${n === 2 ? 'pb' : 'pa'} > :last-child`);
  const dswEl = (k, n) => k === 'side' ? dswBody(n) : root.querySelector('main.page');
  root.addEventListener('touchstart', e => {
    dsw = null;
    if (v.dev !== 'desktop' || !v._duo || !N.nlOn(v) || e.touches.length !== 1 || v.ui.sheet || v.ui.pop) return;
    if (e.target.closest(NOSWIPE + ',.railgrip,.rowgrip,.navgrip,.shelfgrip,.scenegrip,.nl-tabs,.nl-more,[data-board],.nav') || hScroll(e.target, root)) return;
    const t = e.touches[0], k = e.target.closest('.rail.nlr') ? 'side' : e.target.closest('main.page') && (dseg(1) || dseg(-1)) ? 'seg' : '';
    if (k) dsw = {k, n:e.target.closest('.nl-p2') ? 2 : 1, x:t.clientX, y:t.clientY, on:false, dx:0};
  }, {passive:true});
  root.addEventListener('touchmove', e => {
    if (!dsw) return;
    const t = e.touches[0], dx = t.clientX - dsw.x, dy = t.clientY - dsw.y;
    if (!dsw.on) {
      if (Math.abs(dx) < 18 && Math.abs(dy) < 18) return;
      if (e.touches.length > 1 || Math.abs(dx) < Math.abs(dy) * 1.5) { dsw = null; return; }
      dsw.on = true; const n = dsw.n; dsw.can = dsw.k === 'side' ? d => N.nl.sideStep(v, d, n) : dseg;
    }
    if (e.cancelable) e.preventDefault();
    dsw.dx = dx;
    /* nothing that way: the panel barely gives */
    const el = dswEl(dsw.k, dsw.n); if (el) el.style.transform = `translateX(${(dx * (dsw.can(dx < 0 ? 1 : -1) ? .45 : .12)).toFixed(1)}px)`;
  }, {passive:false});
  const dswEnd = take => {
    const s = dsw; dsw = null; if (!s?.on) return;
    const el = dswEl(s.k, s.n); if (el) el.style.transform = '';
    const d = s.dx < 0 ? 1 : -1, to = take && Math.abs(s.dx) > 48 && s.can(d);
    if (!to) return;
    if (s.k === 'side') { N.nl.setSide(v, s.n, to); if (s.n !== 2) v.ui.nlMore = false; } else to(v.ui);
    render(v);
    const n = dswEl(s.k, s.n);
    if (n && n.animate && !tyCalm.matches) n.animate([{transform:`translateX(${d * 36}px)`, opacity:.35}, {transform:'none', opacity:1}], {duration:190, easing:'cubic-bezier(.2,.8,.2,1)'});
  };
  root.addEventListener('touchend', () => dswEnd(true));
  root.addEventListener('touchcancel', () => dswEnd(false));
}

/* ---------------- swipes ----------------
   A swipe drags something with the finger and, when let go, glides on to the end (or back) from the speed it had.
   Going back: the page slides off to the right and the page it goes back to shows underneath, a little behind, the way
   an iPhone app does it. Popups and sheets slide away alone; the chat list slides in and out by its edge. */
const SW_EDGE = 32, SW_EDGE_R = 44; /* the right edge is a little wider: thumbs start a swipe in from there further from the glass edge */
/* while a swipe is under way, redraws wait for it to end (a stuck one stops counting after a few seconds) */
const swBusy = v => !!v.swiping && performance.now() - v.swiping < 3000;
/* a wide table or picture row that scrolls sideways keeps its own swipe */
const hScroll = (el, root) => { for (let e = el; e && e !== root; e = e.parentElement) if (e.scrollWidth > e.clientWidth + 1 && /(auto|scroll)/.test(getComputedStyle(e).overflowX)) return true; return false; };
/* the page a swipe goes to from a new-layout top switch (d 1 = the one to the right, -1 = to the left), as a change to a ui; null when there is none */
function nlSegTo(v, d, d2){
  const ui = v.ui, one = d => {
    if (ui.tab === 'world' && d > 0) return u => { u.tab = 'news'; };
    if (ui.tab === 'news' && d < 0) return u => { u.tab = 'world'; u.wikiSel = null; u.wikiPrev = []; };
    if (ui.tab === 'hero' && d > 0 && !isGM(v) && !ui.charSel && !ui.heroInv && !ui.heroStats && N.charOf(v.role)?.built) return u => { u.heroInv = true; };
    return null; };
  return one(d) || (d2 ? one(d2) : null);
}
const pageBack = v => v.root.querySelector('.page [data-a][aria-label^="Back"]');
function swStart(v, s, dx){
  const ui = v.ui, root = v.root;
  /* over a picture seen big a swipe back only closes the picture; the page under it stays */
  if (root.querySelector('.picbox')) { if (dx > 0 && N.bigHide) N.bigHide(); return false; }
  s.W = root.clientWidth; s.dir = dx < 0 ? -1 : 1;
  if (s.k === 'shelf') {
    const d = root.querySelector('.shelf.drawer'); if (dx > 0 || !d) return false;
    return swDrawer(v, s, d, root.querySelector('.shelf-scrim'), true);
  }
  if (s.k === 'side') {
    if (dx > 0) return false;
    s.go = () => { ui.sidePane = true; render(v); };
    return swPage(v, s, fv => { fv.ui.sidePane = true; });
  }
  if (s.k === 'nlseg') {
    const to = nlSegTo(v, dx < 0 ? 1 : -1); if (!to) return false;
    s.go = () => { to(ui); if (ui.tab === 'news') newsTab(v); render(v); };
    return swPage(v, s, fv => to(fv.ui));
  }
  if (s.k === 'nltab') {
    /* on a page from More a swipe to the right backs up a step (below); there is nothing to its left or right */
    if (N.nl.sideMoreOn(v)) { if (dx < 0) return false; s.go = () => { nlMoreBack(v)(); render(v); }; return swPage(v, s, fv => { const f = nlMoreBack(fv); fv.root = document.createElement('div'); f(); }); }
    const to = N.nl.sideStep(v, dx < 0 ? 1 : -1); if (!to) return false;
    s.go = () => { ui.nlSide = to; ui.nlMore = false; try { localStorage.setItem('norne-nlside', to); } catch(e) {} render(v); };
    return swPage(v, s, fv => { fv.ui.nlSide = to; fv.ui.nlMore = false; });
  }
  if (s.k === 'pane') {
    const to = dx < 0 ? 'fight' : 'chat'; if (ui.fightPane === to) return false;
    s.go = () => { ui.fightPane = to; ui.targeting = null; ui.stick = to === 'chat'; render(v); };
    return swPage(v, s, fv => { fv.ui.fightPane = to; fv.ui.targeting = null; });
  }
  if (dx < 0) return false;
  const lay = ui.pop ? '.pop' : ui.sheet ? '.sheet' : ui.tab === 'map' && ui.pinSel ? '.pincard' : null;
  if (lay) {
    const el = root.querySelector(lay); if (!el) return false;
    s.go = () => goBack(v);
    return swLayer(v, s, el, ui.pop || ui.sheet ? root.querySelector('.scrim:not(.shelf-scrim)') : null);
  }
  if (!backStep(v)) {
    /* nothing to go back to: at the top of a chat this pulls out the chat list */
    if (ui.tab !== 'chat' || !N.shelfHtml) return false;
    root.insertAdjacentHTML('beforeend', `<div class="scrim shelf-scrim still swtmp" data-a="shelf"></div>${N.shelfHtml(v)}`);
    const d = root.lastElementChild; d.classList.add('swtmp'); fzInline(v);
    return swDrawer(v, s, d, d.previousElementSibling, false);
  }
  s.go = () => goBack(v);
  return swPage(v, s, fv => { const f = backStep(fv); fv.root = document.createElement('div'); if (f) f(); });
}
/* the page underneath: the app drawn for a copy of this view with the step already taken */
function swPage(v, s, take){
  const shell = v.root.querySelector('.shell'), pg = shell && shell.querySelector(':scope > .page'); if (!pg) return false;
  const peek = document.createElement('div'); peek.className = 'swpeek'; peek.setAttribute('aria-hidden', 'true'); peek.inert = true;
  peek.style.cssText = `left:${pg.offsetLeft}px;top:${pg.offsetTop}px;width:${pg.offsetWidth}px;height:${pg.offsetHeight}px`;
  try {
    const fv = Object.assign({}, v, {ui:Object.assign({}, v.ui, {folded:new Map(v.ui.folded), wikiPrev:[...(v.ui.wikiPrev || [])], mapBack:[...(v.ui.mapBack || [])], cardBack:[...(v.ui.cardBack || [])], toast:null})});
    fv.peek = true; take(fv);
    const tpl = document.createElement('template'); tpl.innerHTML = N.appHtml(fv);
    const np = tpl.content.querySelector('.shell > .page'); if (np) peek.appendChild(np);
  } catch(err) { console.warn('swipe preview', err); }
  peek.insertAdjacentHTML('beforeend', '<i class="swdim"></i>');
  shell.insertBefore(peek, pg);
  if (fzSheets) peek.querySelectorAll('[style*="px"]').forEach(e => fzDecl(e.style));
  /* lists start where the redraw will put them: chats on their newest line, the rest where they are now */
  peek.querySelectorAll('[data-sk]').forEach(e => { const o = pg.querySelector(`[data-sk="${CSS.escape(e.dataset.sk)}"]`); if (e.dataset.bottom) e.scrollTop = e.scrollHeight; else if (o) e.scrollTop = o.scrollTop; });
  /* the moving page carries the sky behind it, so the page underneath doesn't show through */
  const app = getComputedStyle(v.root), stars = v.root.querySelector('.stars'), ss = stars && getComputedStyle(stars), lit = ss && ss.display !== 'none' && ss.backgroundImage !== 'none' && +ss.opacity > .05;
  const n = app.backgroundSize.split(',').length, wh = `${v.root.clientWidth}px ${v.root.clientHeight}px`;
  Object.assign(pg.style, {backgroundImage:(lit ? getComputedStyle(document.documentElement).getPropertyValue('--stars') + ',' : '') + app.backgroundImage,
    backgroundSize:(lit ? '520px 520px,' : '') + Array(n).fill(wh).join(','), backgroundRepeat:'repeat', backgroundPosition:`${-pg.offsetLeft}px ${-pg.offsetTop}px`, backgroundColor:app.backgroundColor});
  pg.classList.add('swfront');
  const dim = peek.lastElementChild;
  s.at = dx => clamp(dx * s.dir / s.W, 0, 1);
  s.draw = g => {
    pg.style.transform = `translate3d(${(g * s.W * s.dir).toFixed(1)}px,0,0)`;
    peek.style.transform = `translate3d(${((1 - g) * -s.dir * .3 * s.W).toFixed(1)}px,0,0)`;
    dim.style.opacity = (1 - g).toFixed(3);
  };
  s.back = () => { peek.remove(); pg.classList.remove('swfront'); for (const k of ['transform', 'backgroundImage', 'backgroundSize', 'backgroundRepeat', 'backgroundPosition', 'backgroundColor']) pg.style[k] = ''; };
  return true;
}
/* a popup, a sheet or a map place card slides off to the right on its own, its dimmed backdrop clearing as it goes */
function swLayer(v, s, el, scrim){
  el.classList.add('swdrag'); if (scrim) scrim.classList.add('swdrag');
  s.at = dx => clamp(dx / s.W, 0, 1);
  s.draw = g => { el.style.transform = `translate3d(${(g * s.W).toFixed(1)}px,0,0)`; el.style.opacity = (1 - g * .4).toFixed(3); if (scrim) scrim.style.opacity = (1 - g).toFixed(3); };
  s.back = () => { el.classList.remove('swdrag'); el.style.transform = el.style.opacity = ''; if (scrim) { scrim.classList.remove('swdrag'); scrim.style.opacity = ''; } };
  return true;
}
/* the chat list: pulled out by its edge from the left (open=false), or pushed back in (open=true) */
function swDrawer(v, s, d, scrim, open){
  const w = d.offsetWidth || s.W * .86;
  d.classList.add('swdrag'); if (scrim) scrim.classList.add('swdrag');
  s.dir = open ? -1 : 1;
  s.at = dx => clamp(open ? -dx / w : dx / w, 0, 1);
  s.draw = g => { const shown = open ? 1 - g : g; d.style.transform = `translate3d(${((shown - 1) * w).toFixed(1)}px,0,0)`; if (scrim) scrim.style.opacity = shown.toFixed(3); };
  s.span = w;
  if (open) { s.go = () => { v.ui.shelf = false; render(v); }; s.back = () => { d.classList.remove('swdrag'); d.style.transform = ''; if (scrim) { scrim.classList.remove('swdrag'); scrim.style.opacity = ''; } }; }
  else { s.go = () => { v.ui.shelf = true; v._shelf = true; render(v); }; s.back = () => v.root.querySelectorAll('.swtmp').forEach(e => e.remove()); }
  s.draw(0);
  return true;
}
/* let go: glide the rest of the way (or back) from the finger's speed, then make the change for real */
function swEnd(v, s, go, vel){
  v.swiping = performance.now();
  const g0 = s.g ?? 0, g1 = go ? 1 : 0, span = s.span || s.W;
  const px = Math.abs(g1 - g0) * span, speed = Math.max(Math.abs(vel), 1.1);
  const dur = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : clamp(px / speed * 1.6, 120, 300), t0 = performance.now();
  const ease = t => 1 - Math.pow(1 - t, 3);
  const fin = () => { const later = v._later; v.swiping = 0; v._later = false; if (go) s.go(); else { s.back(); if (later) render(v); } };
  if (!dur) { fin(); return; }
  const tick = now => {
    const k = Math.min(1, (now - t0) / dur);
    s.draw(g0 + (g1 - g0) * ease(k));
    if (k < 1) requestAnimationFrame(tick); else fin();
  };
  requestAnimationFrame(tick);
}

/* ---------------- going back ----------------
   Phones step back one level at a time with a swipe in from the left edge or the Android back button:
   the chat list, a popup or sheet, a pick in the fight, the open page (wiki entry, category, news issue, cast card…),
   the fight pane, a map place. The back button alone then returns any other tab to Chat. */
/* closing the Reveal or Map settings sheet after revealing something asks the GM whether to send notes (and so pings).
   Returns true when it opened that question instead of closing. */
function askTell(v){
  const ui = v.ui, g = G(), gm = N.gmName(), items = [];
  const add = (to, text) => items.push({to, text, on:true, ok:to === '*' || (!!g.P[to] && N.dmOn(to))});
  if (ui.sheet === 'reveal' && ui.askRev?.id === ui.sheetArg) {
    const id = ui.askRev.id, c = g.chars[id], card = c ? N.withX(c) : g.npcs.find(x => x.id === id), base = ui.askRev.base; ui.askRev = null;
    if (card) {
      for (const [st, l] of Object.entries((g.rev || {})[id] || {})) {
        const now = N.revKeys(card, l), was = N.revKeys(card, base[st] || []);
        if (!now.includes('name') || !now.some(k => !k.startsWith('met:') && !was.includes(k))) continue;
        /* the name this player knows them by: an alias when the GM picked one (a PC's true name goes by its short name) */
        const fid = N.nameIds(now)[0], name = c && (!fid || fid === '~') ? c.short || c.name : N.revealed(card, !!c, now)?.name; if (!name) continue;
        add(st, was.includes('name') ? `${gm} revealed more about ${name}. Open Character to see it.` : `${gm} revealed ${name} to you. Open Character to see them.`);
      }
    }
  } else if (ui.sheet === 'mapSet' && ui.askMap?.id === ui.sheetArg) {
    const m = g.maps.find(x => x.id === ui.askMap.id), q = ui.askMap; ui.askMap = null;
    if (m) {
      const all = N.audOf(m, 'map') === '*';
      if (all && !q.wasAll) add('*', `${gm} shared the ${m.name} map.`);
      else if (!all) for (const st of N.audSeats(m, 'map').filter(s => !q.before.includes(s))) add(st, `${gm} shared the ${m.name} map with you.`);
    }
  } else if (ui.sheet === 'pinSet' && ui.askPin?.key === ui.sheetArg) {
    const [mi, pi] = ui.askPin.key.split('|'), m = g.maps.find(x => x.id === mi), p = m && m.pins.find(x => x.id === pi), q = ui.askPin; ui.askPin = null;
    if (p) {
      const mapName = m.name.replace(/ \(.*\)$/, ''), now = N.audSeats(p, 'pin').filter(s => N.audSeats(m, 'map').includes(s)), fresh = now.filter(s => !q.before.includes(s));
      const text = `${gm} revealed ${p.label} on the ${mapName} map.`;
      /* a place shown to every player of a map everyone sees goes to Everyone; otherwise each new player gets a private note */
      if (fresh.length && N.audOf(p, 'pin') === '*' && N.audOf(m, 'map') === '*' && !q.before.length) add('*', text);
      else for (const st of fresh) add(st, `${gm} revealed ${p.label} to you on the ${mapName} map.`);
    }
  }
  if (!items.length) return false;
  for (const it of items) if (!it.ok) it.on = false;
  ui.tellAsk = {items}; ui.sheet = 'tellAsk'; ui.sheetArg = null;
  return true;
}
/* new layout, phone side panel, a swipe to the right in the middle of a page picked under More (Wiki, Map...): it backs up
   through that page first, then lands on the last main tab that was open (Sheet, Rolls or Inventory) (Jack, 2026-11-14) */
function nlMoreBack(v){
  const ui = v.ui, ib = v.root.querySelector('.nl-pane [data-a][aria-label^="Back"]');
  if (ib) return () => act(v, ib.dataset.a, ib);
  return () => { ui.nlSide = N.nl.sideHome(v); ui.nlMore = false; };
}
function backStep(v, home){
  const ui = v.ui;
  /* a wiki or newspaper picture seen big closes first (Android's back button; a swipe is caught in swStart) */
  if (!v.peek && v.root.querySelector('.picbox')) return () => { N.bigHide && N.bigHide(); };
  if (ui.figs) return () => { ui.figs = false; if (N.figClose) N.figClose(); };
  if (ui.shelf) return () => { ui.shelf = false; };
  if (ui.pop) return () => { ui.pop = null; };
  if (ui.sheet === 'itemEd' || ui.sheet === 'itemGive') return () => { ui.sheet = 'items'; ui.itd = null; };
  if (ui.sheet === 'uniqAsk') return () => { const b = ui.uniqBack; ui.uniqBack = null; ui.uniqAsk = null; ui.sheet = b ? b.s : 'itemGive'; if (b) ui.sheetArg = b.a; };
  if (ui.sheet === 'scenePics') return () => { ui.sheet = 'scene'; };
  if (ui.sheet === 'card' && ui.cardBack?.length) return () => { ui.sheetArg = ui.cardBack.pop(); };
  if (ui.sheet) return () => { if (!askTell(v)) ui.sheet = null; };
  if (ui.tab === 'chat' && (ui.targeting || ui.placing)) return () => { ui.targeting = null; ui.placing = null; };
  /* new layout, phone side panel: the far-left swipe, the arrow and Android's back button go straight back to the chat */
  if (N.sideOpen(v) && N.nlOn(v)) return () => { ui.sidePane = false; ui.stick = true; };
  /* any page with its own back arrow (wiki, news, cast card, inventory) goes back the way that arrow does */
  const b = v.root.querySelector('.page [data-a][aria-label^="Back"]');
  if (b) return () => act(v, b.dataset.a, b);
  if (N.sideOpen(v)) return () => { ui.sidePane = false; ui.stick = true; };
  if (ui.tab === 'chat' && N.fightAvail(v) && ui.fightPane === 'fight') return () => { ui.fightPane = 'chat'; ui.targeting = null; ui.slide = 'r'; ui.stick = true; };
  if (ui.tab === 'map' && ui.pinSel) return () => { ui.pinSel = null; };
  if (home && ui.tab !== 'chat') return () => { ui.tab = 'chat'; ui.stick = true; };
  return null;
}
/* iPhones have their own swipe back from the edge, which uses up the history entry below as well as firing our own swipe,
   so the second of the two within a moment is ignored (otherwise one swipe went back two steps) */
let lastBack = 0;
const backTwice = () => Date.now() - lastBack < 1000;
function goBack(v, home){
  const f = backStep(v, home); if (!f) return false;
  lastBack = Date.now();
  f(); render(v); v.ui.slide = null;
  return true;
}
/* the browser and Android's back button walk the same steps: while there is a step to go back, one extra
   history entry is kept for them to use up; when there is none it is dropped, so back leaves the app as usual */
const phoneView = () => views.find(x => x.dev === 'phone' && x.root.isConnected);
let backEntry = false, dropping = false;
/* 2026-12-05 Jack: after Save in the maker his phone stayed on "Opening the campaign book…". The maker used to replace
   Norne in the tab (maker/ and back to ./), so every return restarted Norne and its database from scratch, and a phone
   could hang there. Now the maker opens on top of Norne in a frame: Norne keeps running underneath, and Save / Back only
   close the frame (the maker posts {maker:'close'}). The look the maker saved goes on the card right away. */
/* Each frame owns its input. Keep it out of shared storage so another tab can't
   replace a card while its models are still loading. */
N.makerFrame = card => {
  if (document.getElementById('makerfr')) return;
  const w = document.createElement('div'); w.id = 'makerfr';
  w.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:inherit;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);box-sizing:border-box';
  const f = document.createElement('iframe'); f.src = 'maker/index.html?frame=2&' + N.gfxQuery(N.GFX_MAKER); f.title = 'Character maker'; f.allow = 'fullscreen';
  const launchId = crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
  w._launch = {launchId, cid:card?.cid, owner:N.me?.()?.uid, test:!!N.TEST};
  if (N.TEST || N.makerHandoffVersion === 2) f.norneMaker = JSON.stringify({...card, launchId});
  /* Don't expose a stale editor that still uses a shared card slot. The new
     maker announces its Back control before starting the 3D module. */
  f.style.cssText = 'visibility:hidden;display:block;width:100%;height:100%;border:0;background:transparent';
  const escape = document.createElement('button'); escape.type = 'button'; escape.textContent = 'Back'; escape.hidden = true;
  escape.style.cssText = 'position:absolute;top:calc(10px + env(safe-area-inset-top));right:16px;padding:10px 16px;border-radius:12px';
  escape.onclick = () => N.makerClose();
  const note = document.createElement('p'); note.setAttribute('role', 'status');
  note.textContent = 'Opening the maker…';
  note.style.cssText = 'position:absolute;top:45%;left:10%;right:10%;text-align:center';
  const checkBack = () => {
    try { if (f.contentWindow.__makerBackReady) {
      clearTimeout(w._timer); escape.hidden = note.hidden = true;
      if (f.style.visibility === 'hidden') { f.style.visibility = 'visible'; f.focus(); }
      return;
    } } catch(e) {}
    f.style.visibility = 'hidden';
    note.textContent = 'Couldn’t open the maker. Go back and reload Norne.';
    note.hidden = false;
    escape.hidden = false;
  };
  w._checkBack = checkBack;
  w._timer = setTimeout(checkBack, 12000);
  f.addEventListener('load', checkBack);
  w.append(f, note, escape); document.body.appendChild(w);
};
N.makerClose = () => {
  const w = document.getElementById('makerfr'); if (!w) return;
  clearTimeout(w._timer); w.remove();
};
window.addEventListener('message', e => {
  if (e.origin !== location.origin || !['ready','close','save'].includes(e.data?.maker)) return;
  const w = document.getElementById('makerfr'); if (!w || e.source !== w.firstChild?.contentWindow) return;
  if (e.data.maker === 'ready') { w._checkBack(); return; }
  if (e.data.maker === 'close') { N.makerClose(); return; }
  const {launchId, cid, owner, test} = w._launch, {look, shot} = e.data;
  const fail = message => e.source.postMessage({maker:'error', launchId, message}, location.origin);
  if (!cid || e.data.launchId !== launchId || e.data.cid !== cid || !look || typeof look !== 'object' ||
      test !== !!N.TEST || owner !== N.me?.()?.uid || (!test && !owner)) return fail('This character changed. Reopen the maker.');
  const npc = cid.startsWith('npc:'), card = npc ? N.G.npcs.find(n => n.id === cid.slice(4)) : N.G.chars[cid];
  if (!card) return fail('This character is no longer available.');
  if (test) {
    card.look3d = look; card.look3dAt = Date.now();
    if (!npc && shot) card.figShot = shot;
    N.makerClose(); N.renderAll(); return;
  }
  try {
    localStorage.setItem('norne-maker-out-' + launchId, JSON.stringify({launchId, cid, owner, look, shot:npc ? null : shot, t:Date.now()}));
  } catch(e) { return fail('Couldn’t save on this device. Free some space and try again.'); }
  N.makerClose(); N.takeMakerLook(launchId);
});
/* iPhones and iPads have no back button, and their own edge swipe treats a kept entry as a page to leave
   (Jack's swipe in a wiki entry reloaded Norne into Everyone), so they get no history entries: the edge swipe above does it all */
const APPLE = /iP(hone|od|ad)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function syncBack(){
  const v = phoneView(); if (APPLE || !v || dropping || !v.role || N.gated) return;
  const need = !!backStep(v, true);
  if (need && !backEntry) { history.pushState({norne:'back'}, ''); backEntry = true; }
  else if (!need && backEntry && history.state?.norne === 'back') { backEntry = false; dropping = true; history.back(); }
}
window.addEventListener('popstate', () => {
  if (dropping) { dropping = false; syncBack(); return; }
  backEntry = false;
  const v = phoneView(); if (!v) return;
  if (backTwice() || !goBack(v, true)) syncBack();
});

/* ---------------- inputs ---------------- */
function input(v, el, ev){
  if (N.testSnap) N.testSnap();
  const g = G(), i = el.dataset.i, k = el.dataset.k, val = el.value;
  switch (i) {
    case 'draft': {
      const ch = el.dataset.channel;
      if (ch === v.ui.ch) { v.ui.draft = val; typed(v, ev); }
      else if (ch && v.ui.composers.has(ch)) v.ui.composers.get(ch).draft = val;
      grow(el); return;
    }
    case 'fcDraft': {
      const {channel, fight} = el.dataset;
      if (fight && N.fightIn(channel)?.id === fight) v.ui.fcDrafts.set(channel, {fight, text:val});
      return;
    }
    case 'plName': { if (!isGM(v)) return; const p = g.pics.find(x => x.id === k); if (p) { const n = val.trim().slice(0, 40); if (n) p.name = n; else delete p.name; } return; }
    case 'plDirName': { if (!isGM(v)) return; const d2 = N.plDir(k); if (d2 && val.trim()) d2.name = val.trim().slice(0, 30); return; }
    case 'plQ': v.ui.plQ = val; render(v); return;
    case 'sasp': { if (!isGM(v)) return; const o = conOwner(el.dataset); if (o && o.sasp) o.sasp[+el.dataset.x] = val; return; }
    case 'kdName': { if (!N.pn || !N.pn.on(v)) return; const d2 = N.pn.kd(v.role).dirs.find(x => x.id === el.dataset.k); if (d2) { d2.name = val.slice(0, 30) || d2.name; N.pn.kdSave(v.role); } return; }
    case 'sa': N.sa.input(v, el); return;
    case 'pnQ': case 'pnDirName': case 'pnRenName': case 'pnTitle': case 'pnText': N.pn.input(v, el, i); return;
    case 'muDir': case 'muRen': case 'muVol': case 'muMyVol': case 'muSeek': N.mu.input(v, el, i); return;
    case 'dnX': case 'dnT': case 'dnSeek': N.dn.input(v, el, i); return;
    case 'tlF': N.tl.input(v, el); return;
    case 'ohF': N.oh.input(v, el); return;
    case 'mgAnte': case 'mgNpc': N.mg.input(v, el); return;
    case 'ndLead': if (v.ui.nd) v.ui.nd.lead = val; return;
    case 'cr': if (v.ui.crowd) { const c = v.ui.crowd; if (k === 'name') { c.name = val; const b = v.root.querySelector('[data-a="crowdAdd"]'); if (b) { b.disabled = !val.trim(); } } else c[k] = +val || 0; } return;
    case 'lv': if (v.ui.lv) v.ui.lv[k] = val; return;
    case 'lvBack': v.ui.lvBack = val; return;
    case 'lvSt': { const c = isGM(v) && g.chars[v.ui.sheetArg], p = c && c.lvl && c.lvl.picks[+k]; if (p) p[el.dataset.f] = val; return; }
    case 'ndayY': if (v.ui.nday) { v.ui.nday.y = val.slice(0, 24); const p = v.root.querySelector(`#ndp-${v.id}`); if (p) p.innerHTML = N.nextDayPrev(v.ui.nday); } return;
    case 'ie': if (v.ui.invEdit) v.ui.invEdit[k] = val; return;
    case 'cePinQ': if (v.ui.ced) { v.ui.ced.pb = {...(v.ui.ced.pb || {}), q:val}; render(v); } return;
    case 'ced': if (v.ui.ced) { if (k === 'repN') { v.ui.ced.rep = {...(v.ui.ced.rep || {k:'none'}), n:val}; return; } v.ui.ced[k] = val; if (k === 'title') { const b = v.root.querySelector('[data-a="ceSave"]'); if (b) b.disabled = !val.trim(); } } return;
    case 'invTransferQ': if (v.ui.invTransfer) { v.ui.invTransfer.q = val; render(v); } return;
    case 'invTransferQty': if (v.ui.invTransfer) v.ui.invTransfer.qty = val; return;
    case 'itQ': v.ui.itQ = val; render(v); return;
    case 'shopQ': v.ui.shopQ = val; render(v); return;
    case 'sellPrice': { const t = val.replace(/[^0-9]/g, '').slice(0, 7); if (t !== val) el.value = t; v.ui.sellPrice = t; return; }
    case 'craftQs': v.ui.craftQs = val; render(v); return;
    case 'shopName': { const s = isGM(v) && N.shopOf(el.dataset.c); if (s) s.name = val; return; }
    case 'shopNew': { const f = v.ui.shopNew; if (!f) return; if (k === 'price') { const t = val.replace(/[^0-9]/g, '').slice(0, 7); if (t !== val) el.value = t; f.price = t; return; }
      f[k] = val; if (k === 'name') { const b = v.root.querySelector('[data-a="shopNewAdd"]'); if (b) b.disabled = !val.trim(); }
      /* a kind with subcategories brings up their dropdown (Jake 2026-11-29) */
      if (k === 'kind') { f.cls = ''; render(v); } return; }
    case 'shopPrice': { const s = isGM(v) && N.shopOf(el.dataset.c), x = s && s.items.find(y => y.k === k); if (!x) return;
      const t = val.replace(/[^0-9]/g, '').slice(0, 7); if (t !== val) el.value = t; x.price = Math.min(N.GOLD_MAX, parseInt(t, 10) || 0); return; }
    case 'itd': { const d = v.ui.itd; if (!d) return; d[k] = N.ITEM_RATE.some(([x]) => x === k) ? +val || 0 : val;
      if (k === 'name') { const b = v.root.querySelector('[data-a="itSave"]'); if (b) b.disabled = !val.trim(); } return; }
    case 'itdPv': { const p = (v.ui.itd?.pv || []).find(x => x.id === k); if (p) p.text = val; return; }
    case 'itdQ': if (v.ui.itd?.row) v.ui.itd.row.q = val; return;
    case 'itg': { const t = v.ui.itg; if (!t) return;
      if (k === 'q') { const n = val.replace(/[^0-9]/g, '').slice(0, 4); if (n !== val) el.value = n; t.q = Math.max(1, parseInt(n, 10) || 1); return; }
      t.to = val; render(v); return; }
    case 'mapQ': v.ui.mapQ = val; render(v); return;
    case 'whName': { const w = isGM(v) && curWheel(v); if (w) w.name = val.slice(0, 40); return; }
    case 'whC': return; /* the colour is taken in change(), so dragging in the picker doesn't redraw under it */
    case 'whT': { const w = isGM(v) && curWheel(v), x = w && w.items.find(y => y.id === k); if (x) x.t = val.slice(0, 60); return; }
    case 'mapFlName': { const m = isGM(v) && G().maps.find(x => x.id === el.dataset.c); if (!m) return; const f = (m.fl || []).find(x => x.id === el.dataset.f), t = val.trim().slice(0, 40);
      if (t) { if (f) f.name = t; else m.fln = t; } else if (f) delete f.name; else delete m.fln; return; }
    case 'wikiQ': v.ui.wikiQ = val; render(v); return;
    case 'npcQ': v.ui.npcQ = val; render(v); return;
    case 'voiceQ': v.ui.voiceQ = val; render(v); return;
    case 'actQ': v.ui.actQ = val; render(v); return;
    case 'charQ': v.ui.charQ = val; render(v); return;
    case 'linkQ': v.ui.linkQ = val; render(v); return;
    case 'castQ': v.ui.sd.castQ = val; render(v); return;
    case 'expFrom': case 'expTo': { const ex = v.ui.exp; if (!ex) return; ex[i === 'expFrom' ? 'from' : 'to'] = val; ex.when = !ex.from && !ex.to ? 'all' : null;
      const o = v.root.querySelector('#exOut'), w = v.root.querySelector('#exWhen'); if (o) o.value = N.buildExport(ex); if (w) w.textContent = N.cap1(N.expRangeWords(ex)) + '. Leave a box empty for no limit on that side.';
      v.root.querySelectorAll('[data-a="expWhen"]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === ex.when)); return; }
    case 'chatQ': { v.ui.cq = val; clearTimeout(v._cqT); v._cqT = setTimeout(() => { const r = v.root.querySelector(`#cqr-${v.id}`); if (r) r.innerHTML = N.chatSearchHtml(v); }, 120); return; }
    case 'gdName': { v.ui.gd.name = val; const b = v.root.querySelector('[data-a="gdSave"]'); if (b) b.disabled = !val.trim() || !v.ui.gd.seats.length || !N.groupsReady(); return; }
    case 'news': { const d = v.ui.newsEdit, n = +el.dataset.n; if (k === 'stt' || k === 'stb') d.stories[n][k === 'stt' ? 'title' : 'body'] = val; else if (k === 'cap') { if (n < 0) d.lcap = val; else d.stories[n].cap = val; } else d[k] = val; render(v); return; }
    case 'con': g.chars[el.dataset.c].cons[k] = val; return;
    case 'gold': { const t = val.replace(/[^0-9]/g, '').slice(0, 7); if (t !== val) el.value = t; return; }
    case 'xf': { const x = v.ui.xf; if (!x) return;
      if (k === 'q') { const t = val.replace(/[^0-9]/g, '').slice(0, 7); if (t !== val) el.value = t; x.q = Math.max(1, parseInt(t, 10) || 1); x.qs = t; }
      else if (k === 'from' || k === 'to') x[k] = val;
      render(v); return; }
    case 'cnote': { const c = g.chars[el.dataset.c]; if (c && (isGM(v) || (c.player === v.role && k !== 'invText'))) c[k] = val; return; }
    case 'cbTitle': g.combat.title = val; return;
    case 'chalLabel': { const x = (g.combat.tasks || []).find(t => t.id === k); if (x) x.label = val; return; }
    case 'chalSkill': { const x = (g.combat.tasks || []).find(t => t.id === k); if (x) { x.skill = val; renderAll(); } return; }
    case 'teamName': { const cb = g.combat; if (k === 'ally' || k === 'foe') { cb.tn = cb.tn || {}; cb.tn[k] = val; } else { const x = (cb.teams || []).find(t => t.id === k); if (x) x.name = val; } return; }
    case 'zone': { const z = g.combat.zones.find(x => x.id === el.dataset.z); if (!z) return; z[k] = val; if (k === 'name') { const l = v.root.querySelector(`[data-zl="${z.id}"]`); if (l && l.firstChild) l.firstChild.textContent = val; } return; }
    case 'rollAsp': v.ui.roll.aspect = val; return;
    case 'rollEv': v.ui.roll.evText = val; return;
    case 'rollNote': v.ui.roll.gmNote = val; return;
    case 'rnText': if (v.ui.rn) v.ui.rn.t = val; return;
    case 'rollONote': case 'rnOText': { const o = i === 'rnOText' ? v.ui.rn?.o : (v.ui.roll.oNotes || (v.ui.roll.oNotes = {})); if (!o) return; const x = o[k] || (o[k] = {t:'', see:[]}), had = !!(x.t || '').trim(); x.t = val;
      /* the Show to row appears once there's something written, so draw again then (keeping the caret) */
      if (had !== !!val.trim()) { const pos = el.selectionStart; render(v); const e2 = v.root.querySelector('#' + el.id); if (e2) { e2.focus(); try { e2.setSelectionRange(pos, pos); } catch(e) {} } } return; }
    case 'invName': v.ui.invName = val; return;
    case 'rollOther': v.ui.roll.otherName = val; return;
    /* picking a country clears the city under it, and so on down */
    case 'sdLoc': { const L = v.ui.sd.loc; L[k] = val; if (k === 'c') { L.t = ''; L.n = ''; } if (k === 't') L.n = ''; v.ui.sd.touched = true;
      if (k === 't' && val && !v.ui.sd.where.trim()) v.ui.sd.where = N.locText(N.locBuild(L)); render(v); return; }
    case 'pinTo': { const pin = N.curMap(v)?.pins.find(x => x.id === v.ui.pinSel); if (!pin) return; if (val) pin.to = val; else delete pin.to; N.renderAll(); return; }
    case 'sd': v.ui.sd[k] = val; if (k === 'title' || k === 'where') { v.ui.sd.autoTitle = false; v.ui.sd.touched = true; } if (k === 'title') render(v); return;
    case 'cbAsp': v.ui.cbAsp = val; return;
    case 'emn': if (v.ui.emoNew) { v.ui.emoNew.n = val; const n = N.emoName(val), b = v.root.querySelector('[data-a="emoSave"]'), t = v.root.querySelector('.emo-new small');
      const dup = !!n && G().emoji.some(x => x.n === n); if (b) b.disabled = !n || dup; if (t) t.textContent = !n ? 'Letters, numbers and _ only.' : dup ? `:${n}: is already taken.` : `Type :${n}: in a message, or pick it from the emoji button.`; } return;
    case 'gifQ': v.ui.gifQ = val; clearTimeout(v._gq); v._gq = setTimeout(() => gifSearch(v), 700); return;
    case 'gifUrl': { v.ui.gifUrl = val; const b = v.root.querySelector('[data-a="gifLink"]'); if (b) b.disabled = !N.gifLinkOk(val); return; }
    case 'gifKey': v.ui.gifKeyD = val; return;
    case 'boostName': v.ui.boostName = val; return;
    case 'cbBoName': v.ui.cbBoName = val; return;
    case 'wipeType': if (v.ui.wipe) { v.ui.wipe.typed = val; const b = v.root.querySelector('[data-a="wipeGo"]'); if (b) b.disabled = !N.wipeMatch(v.ui.wipe); } return;
    case 'medAs': if (v.ui.med) v.ui.med.as = val; return;
    case 'med': if (v.ui.med) v.ui.med.text = val; { const b = v.root.querySelector('[data-a="msgSave"]'); if (b) b.disabled = !val.trim(); } return;
    case 'pinLabel': { const pin = N.curMap(v)?.pins.find(x => x.id === v.ui.pinSel); if (!pin) return; pin.label = val; const lab = v.root.querySelector(`[data-pin="${pin.id}"] .plt`); if (lab) lab.textContent = val; return; }
    case 'pinSub': { const pin = N.curMap(v)?.pins.find(x => x.id === v.ui.pinSel); if (!pin) return; const t = val.trim(); if (t) pin.sub = val; else delete pin.sub; const el = v.root.querySelector(`[data-pin="${pin.id}"]`), pl = el && el.querySelector('.pl'), pw = el && el.querySelector('.pw'); if (pw) { let sm = pw.querySelector('.psub'); if (t && !sm) { sm = document.createElement('small'); sm.className = 'psub'; pw.appendChild(sm); } if (sm) { if (t) sm.textContent = val; else sm.remove(); } pl.classList.toggle('two', !!t); } return; }
    case 'pinWiki': { const pin = N.curMap(v)?.pins.find(x => x.id === v.ui.pinSel); if (!pin) return; if (val) pin.wiki = val; else delete pin.wiki; N.renderAll(); return; }
    case 'pinNote': { const pin = N.curMap(v)?.pins.find(x => x.id === v.ui.pinSel); if (pin) pin.note = val; return; }
    case 'dOth': { (v.ui.dOth = v.ui.dOth || {})[el.dataset.act + '|' + el.dataset.s] = val; const b = el.parentElement.querySelector('button'); if (b) b.disabled = !val.trim(); return; }
    case 'pd': {
      const d = v.ui.pd, n = +el.dataset.n;
      if (k === 'jobn') { const L = d.jobs || (d.jobs = N.jobsOf(d)); L[n] = val; d.job = L.map(t => t.trim()).filter(Boolean).join(' · '); return; }
      if (k === 'al') { const a = (d.al?.[el.dataset.f] || [])[n]; if (a) a.v = val; return; }
      if (k === 'asp') d.aspects[n] = val; else if (k === 'stn') d.stunts[n][0] = val; else if (k === 'std') d.stunts[n][1] = val; else d[k] = val;
      if (k === 'name' || k === 'hc') render(v); return;
    }
    case 'nd': {
      const d = v.ui.nd, n = +el.dataset.n;
      if (k === 'jobn') { const L = d.jobs || (d.jobs = N.jobsOf(d)); L[n] = val; d.job = L.map(t => t.trim()).filter(Boolean).join(' · '); return; }
      if (k === 'al') { const a = (d.al?.[el.dataset.f] || [])[n]; if (a) a.v = val; return; }
      if (k === 'asp') d.aspects[n] = val; else if (k === 'stn') d.stunts[n][0] = val; else if (k === 'std') d.stunts[n][1] = val; else d[k] = val;
      if (k === 'name') render(v); return;
    }
    case 'wd': if (k === 'carl') { const n = +el.dataset.n, o = n < 0 ? v.ui.wd : v.ui.wd.parts[n]; if (o?.car) o.car.l = val; return; } if (k === 'cap') { v.ui.wd.imgs[+el.dataset.n].cap = val; return; } if (k === 'ph' || k === 'pt') { v.ui.wd.parts[+el.dataset.n][k === 'ph' ? 'h' : 'text'] = val; return; } if (k === 'pcap') { const x = v.ui.wd.parts[+el.dataset.n]?.imgs?.[+el.dataset.x]; if (x) x.cap = val; return; } v.ui.wd[k] = val; if (k === 'title') render(v); return;
    case 'cd': v.ui.cd[+el.dataset.n].name = val; return;
    case 'mapName': { const m = G().maps.find(x => x.id === el.dataset.v); if (m) m.name = val; return; }
    case 'mapLvl': { const m = G().maps.find(x => x.id === el.dataset.v); if (!m) return; m.lvl = val; N.renderAll(); return; }
    case 'mapFolder': { const m = G().maps.find(x => x.id === el.dataset.v); if (!m) return; if (val) m.dir = val; else delete m.dir; N.renderAll(); return; }
    case 'nf': if (v.ui.nf) { v.ui.nf[k] = val; if (k === 'name') { const b = v.root.querySelector('[data-a="nfSave"]'); if (b) b.disabled = !val.trim(); } else render(v); } return;
    case 'md': if (v.ui.md) { v.ui.md[k] = val; if (k === 'name') { const b = v.root.querySelector('[data-a="mdSave"]'); if (b) b.disabled = !val.trim(); } else render(v); } return;
    case 'npcNotes': { const n = g.npcs.find(x => x.id === el.dataset.n); if (n) n[k || 'notes'] = val; return; }
    case 'npcCon': { const n = g.npcs.find(x => x.id === el.dataset.n); if (n) n.cons[k] = val; return; }
    case 'tokCon': { const t = conOwner(el.dataset); if (t) { t.cons = t.cons || {mild:t.mild || ''}; t.cons[k] = val; } return; }
    case 'tokGear': { const t = N.tokById(el.dataset.t); if (!t) return; const o = t.kind === 'pc' ? N.trialCard(t) || g.chars[t.ref] : t; if (o) { o[k] = +val || 0; renderAll(); } return; }
  }
}
function change(v, el){
  if (N.testSnap) N.testSnap();
  const i = el.dataset.i, val = el.value;
  if (i === 'mgAnte') { N.mg.input(v, el); render(v); return; }
  if (i === 'pnMove') { N.pn.change(v, el, i); return; }
  if (i === 'sa') { N.sa.change(v, el); return; }
  if (i === 'itdWkSel') { if (v.ui.itd) v.ui.itd.wk = val || null; render(v); return; }
  if (i === 'whC') { const w = isGM(v) && curWheel(v), x = w && w.items.find(y => y.id === el.dataset.k), c = N.wheelCol(val); if (x && c) { x.c = c; v.ui.whCol = null; renderAll(); } return; }
  if (i === 'sasp' && isGM(v)) { const o = conOwner(el.dataset); if (o && o.sasp) { o.sasp = o.sasp.map(x => x.trim()).filter(Boolean); if (!o.sasp.length) delete o.sasp; } N.aspFreeTidy(o); renderAll(); return; }
  if (i === 'conDfN' && isGM(v)) { const o = conOwner(el.dataset), st = o && N.conSt(o, el.dataset.k); if (o && N.CON_DF[st]) { const n = parseInt(String(val).replace(/[−–]/g, '-'), 10); if (!isNaN(n)) N.setConDf(o, el.dataset.k, st, n); } renderAll(); return; }
  if (i === 'kDir' && N.pn && N.pn.on(v)) { const id = el.dataset.v;
    if (val === '+') { v.ui.kdAssign = id; v.ui.sheet = 'kdirs'; render(v); setTimeout(() => v.root.querySelector(`#kdn-${v.id}`)?.focus(), 30); return; }
    const k = N.pn.kd(v.role); if (val) k.of[id] = val; else delete k.of[id]; N.pn.kdSave(v.role); renderAll(); return; }
  if (i === 'kdName' && N.pn && N.pn.on(v)) { renderAll(); return; }
  if ((i === 'plName' || i === 'plDirName') && isGM(v)) { renderAll(); return; }
  if (i === 'plMove' && isGM(v)) { const p = G().pics.find(x => x.id === el.dataset.k); if (!p) return;
    if (val === '+') { v.ui.plNew = true; v.ui.plFile = true; render(v); setTimeout(() => v.root.querySelector(`#pldn-${v.id}`)?.focus(), 30); return; }
    if (val) p.dir = val; else delete p.dir; toast(v, `Moved to ${val ? (N.plDir(val) || {}).name : 'Unsorted'}.`); renderAll(); return; }
  if (i === 'muVol' || i === 'muMyVol' || i === 'muMove' || i === 'muSeek') { N.mu.change(v, el, i); return; }
  if (i === 'dnSong' || i === 'dnT') { N.dn.change(v, el, i); return; }
  if (i === 'tlF' || i === 'tlZoom') { N.tl.change(v, el, i); return; }
  if (i === 'ohF') { N.oh.change(v, el); return; }
  if (i === 'pdSkill' && val) { v.ui.pd.skills[val] = +el.dataset.x; render(v); }
  if (i === 'ndSkill' && val) { v.ui.nd.skills[val] = +el.dataset.x; render(v); }
  if (i === 'crSkill' && val && v.ui.crowd) { v.ui.crowd.skills[val] = +el.dataset.x; render(v); }
  if (i === 'cr' && v.ui.crowd && el.dataset.k === 'name') render(v);
  if (i === 'crFrom' && v.ui.crowd) { const c = v.ui.crowd, g = G(), [kind, id] = val.split(':'); c.from = val;
    const o = kind === 'npc' ? g.npcs.find(x => x.id === id) : kind === 'once' ? N.extrasOf(N.fightCh()).find(x => x.id === id) : kind === 'foe' ? g.foes[+id] : null;
    if (o) { c.skills = {...(o.skills || {})}; for (const [gk] of N.GEARS) c[gk] = +o[gk] || 0; c.name = c.name.trim() ? c.name : o.name; c.ref = kind === 'npc' ? o.id : null; c.portrait = o.portrait || null; c.aspects = kind === 'npc' ? [o.hc, ...(o.aspects || [])].filter(Boolean) : o.aspects || []; }
    else { c.ref = null; c.portrait = null; c.aspects = []; }
    render(v); }
  if (i === 'wd' && el.dataset.k !== 'cap') v.ui.wd[el.dataset.k] = val;
  if (i === 'cd') render(v);
  if (i === 'cedM' && v.ui.ced) { v.ui.ced.m = +val; v.ui.ced.d = Math.min(v.ui.ced.d, N.MONTHS[+val][1]); render(v); }
  if (i === 'cedD' && v.ui.ced) { v.ui.ced.d = +val; render(v); }
  if (i === 'cedPin' && v.ui.ced) { const [m, p] = val.split(':'); v.ui.ced.pin = val ? {m, p} : null; }
  if (i === 'ced' && v.ui.ced && (el.dataset.k === 'y' || el.dataset.k === 'n')) render(v);
  if (i === 'calLab' && isGM(v)) { G().calLabels = {...(G().calLabels || {}), [el.dataset.k]:val.trim().slice(0, 30)}; renderAll(); }
  /* the GM sets the year: it shows on days posted without one, new events start in it, and the calendar jumps there */
  if (i === 'calYear' && isGM(v)) { const y = String(parseInt(val, 10) || '').slice(0, 6); G().calYear = y; v.ui.calV = {m:calView(v).m, y}; renderAll(); }
  if (i === 'slLoc' && v.ui.slEd) { const L = v.ui.slEd.sel; L[el.dataset.k] = val; if (el.dataset.k === 'c') { L.t = ''; L.n = ''; } if (el.dataset.k === 't') L.n = ''; render(v); }
  if (i === 'calCh') { v.ui.calCh = val; v.ui.calV = null; v.ui.calSel = null; render(v); }
  if (i === 'cdTo') v.ui.cd[+el.dataset.n].to = val;
  if (i === 'mapName' || i === 'mapFlName' || i === 'whName' || i === 'whT') renderAll();
  if ((i === 'debtN' || i === 'debtTo') && isGM(v)) { const g = G(), o = el.dataset.c ? g.chars[el.dataset.c] : g.npcs.find(x => x.id === el.dataset.n), x = o && (o.debts || []).find(y => y.id === el.dataset.k);
    if (x) { if (i === 'debtN') x.n = clamp(parseInt(val, 10) || 0, 0, N.GOLD_MAX); else x.to = val; renderAll(); } }
  if (i === 'gold' && isGM(v)) { const g = G(), o = el.dataset.c ? g.chars[el.dataset.c] : g.npcs.find(x => x.id === el.dataset.n);
    if (o) { const before = parseInt(o.gold, 10) || 0; o.gold = clamp(parseInt(val, 10) || 0, 0, N.GOLD_MAX); if (el.dataset.c) N.purseNote(o, 'gold', before); renderAll(); } }
  if (i === 'shopName' || i === 'shopPrice') renderAll();
  /* Deceased (Jake, Nov 25): on the NPC sheet itself (saves at once) and in the NPC editor */
  if (i === 'npcDead' && isGM(v)) { const n = G().npcs.find(x => x.id === el.dataset.n); if (n) { if (el.checked) n.dead = true; else delete n.dead; toast(v, el.checked ? `${n.name} marked deceased.` : `${n.name} is no longer marked deceased.`); renderAll(); } }
  if (i === 'ndDead' && v.ui.nd) { v.ui.nd.dead = el.checked; render(v); }
  if (i === 'ndMinion' && v.ui.nd) { v.ui.nd.minion = el.checked; render(v); }
  if (i === 'memName') { N.renameMember(el.dataset.v, val); toast(v, 'Name saved.'); render(v); }
  if (i === 'sdAspOn') { const a = v.ui.sd.aspects[+el.dataset.n]; if (a) { if (val) a.on = val; else delete a.on; } render(v); }
  if (/^nday(U|W|D|M|RF|RG|CC)$/.test(i) && v.ui.nday) { const d = v.ui.nday, k = i.slice(4);
    if (k === 'RF' || k === 'RG' || k === 'CC') d[k.toLowerCase()] = el.checked; else if (k === 'U') d.u = el.checked; else d[k.toLowerCase()] = parseInt(val, 10) || 0; render(v); }
  if (i === 'invQ') { const n = parseInt(val, 10); v.ui.invQ = n > 0 ? n : 1; }
  /* a consequence typed in or cleared: its state buttons come and go, an emptied slot forgets its state */
  if ((i === 'con' || i === 'npcCon' || i === 'tokCon') && isGM(v)) { const o = conOwner(el.dataset); if (o && !val.trim()) N.setConSt(o, el.dataset.k, ''); N.aspFreeTidy(o); N.autoAspTidy(o); renderAll(); }
}
/* whose consequences a control points at: data-c a player's card, data-n an NPC card, data-t a nameless fighter */
function conOwner(d){
  const g = G();
  if (d.trial) {
    const cb = N.testLive().find(c => c.id === d.trial), t = cb?.tokens.find(x => x.id === d.t);
    return t && (N.trialCard(t, cb) || t);
  }
  if (d.t) { const t = N.tokById(d.t); return t && (N.trialCard(t) || t); }
  return d.c ? g.chars[d.c] : d.n ? g.npcs.find(x => x.id === d.n) : null;
}
N.conOwnerOf = conOwner;

/* ---------------- chat ---------------- */
/* a paused party or group chat (Jake) takes nothing from its players: no messages, pictures, GIFs or rolls */
function hushed(v, ch){ if (isGM(v) || !N.chPaused(ch)) return false; toast(v, N.grpOf(ch)?.left ? 'You’re no longer in this chat. You can read it, but not send anything.' : 'The GM paused this chat. You can read it, but not send anything until they resume it.'); render(v); return true; }
/* [[Location]] marks in a Narrator line; links made with the Link button ([[wiki:id|…]], [[npc:…]]) are not marks */
const WHERE_RE = /\[\[(?!(?:pc|npc|wiki):)([^\[\]|\n]+)\]\]/g;
/* the place a {{Little Eundir, Prince City}} mark names, or null after telling the GM what went wrong */
function placeOf(v, mark){
  const [name, ...rest] = mark.split(','), hits = N.placeFind(name, rest.join(',').trim());
  if (!hits.length) { toast(v, `No place called “${mark.trim()}” on the maps. Check the spelling.`); render(v); return null; }
  if (hits.length > 1) { const ins = [...new Set(hits.map(h => (h.n ? h.t : h.t ? h.c : null)?.l).filter(Boolean))];
    toast(v, `More than one “${name.trim()}”. Add a comma and where it is: ${ins.map(x => `{{${name.trim()}, ${x}}}`).join(' or ')}`); render(v); return null; }
  return hits[0];
}
/* $$Wind knocked out, Xira$$ (Jake): a situation aspect for the scene. After the last ", " the name of someone in the scene
   (a player character, an NPC in the cast or a one-off) puts it on them; the line shows it as "Wind knocked out" */
const ASP_RE = /\$\$([^$\n]+)\$\$/g;
/* ^^Item, Character^^ (Jake): who gets it is the name after the last comma: a player character (full or short name) or an NPC card */
/* the words sit right inside the marks: "grins ^^ and bows ^^" is a smiley, not an item */
const ITEM_RE = /\^\^(?=\S)([^\^\n]*\S)\^\^/g;
function itemMarks(text){
  const g = G(), low = x => String(x || '').trim().toLowerCase();
  return [...text.matchAll(ITEM_RE)].map(x => { const raw = x[1].trim().replace(/\s+/g, ' '), i = raw.lastIndexOf(',');
    const name = i > 0 ? raw.slice(0, i).trim() : '', to = i > 0 ? raw.slice(i + 1).trim() : '';
    /* no item or nobody after the comma ("^^rope,^^") is a mistake, not the first character without a short name */
    if (!name || !to) return {name:'', who:null};
    /* Jake: ^^+1 coins, Xira^^ and ^^-1 Fate, Xira^^ change gold or Fate points instead (the line reads "1 gold", "1 Fate point") */
    const pm = name.match(/^([+\-−–]?)\s*(\d{1,4})\s*(coins?|gold|fate(?:\s*points?)?)$/i);
    if (pm) { const pc = Object.values(g.chars).find(c => c.built && (low(c.short) === low(to) || low(c.name) === low(to))), npc = !pc && g.npcs.find(n => low(n.name) === low(to)), n = +pm[2] * (pm[1] && pm[1] !== '+' ? -1 : 1), fp = /^f/i.test(pm[3]);
      return {name, to, purse:fp ? 'fp' : 'gold', n, show:fp ? `${Math.abs(n)} Fate point${Math.abs(n) === 1 ? '' : 's'}` : `${Math.abs(n)} gold`, who:pc || npc ? {o:pc || npc, pc:!!pc} : null}; }
    const pc = Object.values(g.chars).find(c => c.built && (low(c.short) === low(to) || low(c.name) === low(to))), npc = !pc && g.npcs.find(n => low(n.name) === low(to));
    return {name, to, who:pc || npc ? {o:pc || npc, pc:!!pc} : null}; });
}
/* ^^+2 coins, Name^^ / ^^-1 Fate, Name^^: gold (0 up) or Fate points (0 to 10) go up or down; the player gets the usual purse note */
N.givePurse = (who, k, n) => {
  const o = who.o, label = who.pc ? o.short || o.name : o.name, before = k === 'fp' ? (+o.fp || 0) : (parseInt(o.gold, 10) || 0);
  const now = k === 'fp' ? clamp(before + n, 0, 10) : clamp(before + n, 0, N.GOLD_MAX); if (k === 'fp') o.fp = now; else o.gold = now;
  if (who.pc && now !== before) N.purseNote(o, k, before);
  const what = k === 'fp' ? 'Fate points' : 'gold';
  return {txt:`${label}’s ${what}: ${before} → ${now}${now - before !== n ? ` (${k === 'fp' ? 'Fate points stop at 0 and 10' : 'gold can’t go below 0'})` : ''}`};
};
/* put one of an item in o's inventory (who = {o, pc}): the catalog item of that name, or a new plain one. A player gets a note */
N.giveItem = (who, name, ch) => {
  const g = G(), o = who.o, it = N.catItems().find(x => N.pvKey(x.name) === N.pvKey(name)), label = who.pc ? o.short || o.name : o.name;
  /* a Unique item someone else holds is never moved by a chat line: the GM moves it from the Item catalog, which asks first */
  if (it && it.uniq) { const h = N.uniqHolder(it); if (h && h.o === o) return {txt:`${label} already has ${it.name} (unique)`};
    if (h) return {txt:`${it.name} is unique and ${h.label} has it. Give it from the Item catalog to move it`}; }
  if (!o.inv) o.inv = [];
  const nm = it ? it.name : name[0].toUpperCase() + name.slice(1), ex = o.inv.find(x => Array.isArray(x) && N.pvKey(x[0]) === N.pvKey(nm));
  let row = ex;
  if (it) { const note = N.invNote(it), ic = it.ic || N.itemKind(it.kind)[2];
    if (ex) { ex[1] = (+ex[1] || 0) + 1; if (note) ex[2] = note; if (ic !== 'bag') ex[3] = ic; } else { row = ic !== 'bag' ? [nm, 1, note, ic] : [nm, 1, note]; o.inv.push(row); }
    N.invSetX(row, {it:it.id, cl:N.itemClass(it), ...(N.itemSlot(it) ? {w:1} : {}), ...(it.ammo && N.invX(row).am == null ? {am:N.AMMO_MAX} : {})}); }
  else if (ex) ex[1] = (+ex[1] || 0) + 1; else o.inv.push([nm, 1, '']);
  /* a player hears about it in their chat with the GM (unless the line itself was there): it's in their inventory now */
  if (who.pc && ch !== 'dm-' + o.player) sys(`${label} got ${nm}. It’s in the inventory.`, 'dm-' + o.player);
  return {item:nm, to:label};
};
function aspMarks(text, ch, cast, extras){
  const who = [...N.chPcs(ch).flatMap(c => [[c.short || c.name, c.short || c.name], [c.name, c.short || c.name]]), ...(cast || []).map(n => [n, n]), ...(extras || []).map(x => [x.name, x.name])].filter(([n]) => n);
  /* Jake: "; 2" at the end gives the aspect that many free invokes ($$Slippery floors; 1$$, $$Off Balance, Golem; 2$$) */
  return [...text.matchAll(ASP_RE)].map(x => { let raw = x[1].trim().replace(/\s+/g, ' '), free = 0;
    const fm = raw.match(/\s*;\s*(\d+)\s*$/); if (fm) { free = Math.min(9, +fm[1]); raw = raw.slice(0, fm.index).trim(); }
    const i = raw.lastIndexOf(', ');
    /* Jake 2026-12-02: a ! right after the name ($$Wind Knocked Out, Blarg!; 1$$) puts it on their card instead of the scene */
    let nm = i > 0 ? raw.slice(i + 2).trim() : '', bang = false; if (/!$/.test(nm)) { bang = true; nm = nm.replace(/\s*!+$/, ''); }
    const hit = i > 0 && nm && who.find(([n]) => n.toLowerCase() === nm.toLowerCase());
    return {raw, t:(hit ? raw.slice(0, i) : raw).trim().slice(0, 80), on:hit ? hit[1] : '', free, card:!!(hit && bang)}; }).filter(a => a.t);
}
const aspText = (text, ch, cast, extras) => { const l = aspMarks(text, ch, cast, extras); let i = 0; return text.replace(ASP_RE, () => { const a = l[i++]; return a ? `"${a.t}"` : ''; }); };
/* the people << >> names: the one-off NPC it makes always starts with a capital (<<barkeeper>> -> "Barkeeper", Jake), the line keeps the words as typed */
const meetNames = text => [...new Set([...text.matchAll(/<<([^<>]+)>>/g)].map(x => x[1].trim().replace(/\s+/g, ' ').slice(0, 60)).filter(Boolean).map(w => w[0].toUpperCase() + w.slice(1)))];
/* ##Time of day## and --Scene name-- (Jake): the words sit right inside the marks, so "wait -- no --" stays a dash */
const TOD_RE = /##(?=\S)([^#\n]*\S)##/g, NAME_RE = /--(?=[^\s-])([^\n]*?[^\s-])--/g;
/* any Narrator mark with ~ right after it: done quietly, not shown in the line (Jake, Nov 27) */
const END_RE = /--endscene--/;
const QUIET_RE = /(\[\[(?!(?:pc|npc|wiki):)[^\[\]|\n]+\]\]|\{\{[^{}]+\}\}|\$\$[^$\n]+\$\$|<<[^<>]+>>|\^\^(?=\S)[^\^\n]*\S\^\^|--(?=[^\s-])(?:(?!--)[^\n])*?[^\s-]--|##(?=\S)[^#\n]*\S##)~/g;
const todFind = w => { const k = String(w || '').toLowerCase().replace(/[^a-z]/g, ''); return k ? N.TODS.find(t => t[0] === k || t[1].toLowerCase().replace(/[^a-z]/g, '') === k) || null : null; };
const titleCase = w => String(w || '').trim().replace(/\s+/g, ' ').slice(0, 80).replace(/(^|[\s(\-"“'])(\p{L})/gu, (x, a, b) => a + b.toUpperCase());
/* Jake: a Narrator line with scene marks (<<NPC>>, [[Location]], {{Map pin}}) in a chat with no scene yet opens the scene
   window filled in from the marks. The line waits in the box and is sent once the GM starts the scene (sd.pend). */
function sceneFirst(v, ch, text){
  const g = G(), pl = [...text.matchAll(/\{\{([^{}]+)\}\}/g)].map(x => x[1]);
  const loc = pl.length ? placeOf(v, pl[pl.length - 1]) : null; if (pl.length && !loc) return;
  const wh = [...text.matchAll(WHERE_RE)].map(x => x[1].trim().replace(/\s+/g, ' ')).filter(Boolean), w = wh[wh.length - 1];
  openSheet(v, 'scene');
  const sd = v.ui.sd; sd.ch = ch; sdLoad(sd, 'new');
  if (w) sd.where = (w[0].toUpperCase() + w.slice(1)).slice(0, 80);
  const td = [...text.matchAll(TOD_RE)].map(x => todFind(x[1])).filter(Boolean).pop(); if (td) sd.tod = td[0];
  const tn = [...text.matchAll(NAME_RE)].map(x => titleCase(x[1])).filter(Boolean).pop(); if (tn) { sd.title = tn; sd.autoTitle = false; }
  if (loc) { sd.loc = N.locKeys(loc); sd.share = true; if (!w) sd.where = N.locText(loc);
    const spot = loc.n || loc.t || loc.c, art = locArt(loc); if (art) { sd.art = art; sd.place = null; } else if (spot) sd.place = {map:spot.m, rx:spot.rx, ry:spot.ry}; }
  for (const name of meetNames(text)) { const n = g.npcs.find(x => x.name.toLowerCase() === name.toLowerCase());
    if (n) { if (!sd.cast.includes(n.name)) sd.cast = N.withSidekicks(ch, [...sd.cast, n.name]); }
    else if (!sd.extras.some(e => e.name.toLowerCase() === name.toLowerCase())) sd.extras.push({id:uid('o'), name, skills:{}}); }
  for (const a of aspMarks(text, ch, sd.cast, sd.extras)) if (!sd.aspects.some(x => x.t.toLowerCase() === a.t.toLowerCase() && (x.on || '') === a.on)) sd.aspects.push({t:a.t, free:0, k:uid('a'), ...(a.on ? {on:a.on} : {})});
  sd.touched = true; sd.pend = {ch, text:v.ui.draft};
  render(v);
}
function send(v, opt = {}){
  let text = v.ui.draft.trim(); if (!text) return;
  const devCommand = /^\/dev(?:\s|$)/i.test(text);
  if (devCommand && !(['jackhelling10@gmail.com', 'theusualsuspect41995@gmail.com'].includes(N.me()?.email) && N.me()?.emailVerified)) {
    toast(v, 'Only the developers can send a Dev Note.'); return;
  }
  if (devCommand) {
    text = text.replace(/^\/dev(?:\s+|$)/i, '').trim();
    if (!text) { toast(v, 'Write a message after /dev.'); return; }
  }
  const ch = devCommand ? 'table' : v.ui.ch;
  if (hushed(v, ch)) return;
  const gm = isGM(v), g = G(), c = N.charOf(v.role);
  let m;
  if (devCommand) m = {kind:'dev'};
  else if (ch === 'gm') m = {kind:'note'};
  /* emoji on their own are table talk, never part of the story */
  /* Everyone is Meta only: whatever the toggle says, it goes out as the person, not their character */
  else if (v.ui.mode === 'ooc' || N.metaOnly(ch) || N.emojiOnly(text)) m = {kind:'meta'};
  else if (gm) { const pt = N.npcFace(v.ui.voice, ch); m = {kind:'rp', as:v.ui.voice}; if (pt) m.pt = pt; }
  else if (c && c.built) { const pa = N.pcAs(c); m = {kind:'rp', as:pa.name}; if (pa.pic && pa.pic !== c.portrait) m.pt = pa.pic; }
  else m = {kind:'rp', as:g.P[v.role].name};
  if (!devCommand && v.ui.reply && g.msgs.some(x => x.id === v.ui.reply && x.ch === ch)) m.re = v.ui.reply;
  const narr = gm && m.kind === 'rp' && m.as === 'Narrator';
  /* Jake, Dec 2: --endscene-- in a Narrator line ends the scene. It reads "The scene has ended." in the line; --endscene--~ ends it silently */
  if (narr && END_RE.test(text) && !g.scenes[ch]) { toast(v, 'There’s no scene to end in this chat.'); render(v); return; }
  if (narr && !g.scenes[ch] && !opt.again && (/\{\{[^{}]+\}\}|<<[^<>]+>>|\$\$[^$\n]+\$\$/.test(text) || [...text.matchAll(WHERE_RE)].length || [...text.matchAll(TOD_RE)].length || [...text.matchAll(NAME_RE)].length)) { sceneFirst(v, ch, text); return; }
  /* Jake (Nov 27): a Narrator mark ending in ~ ($$Drunk, Sylvaris$$~, --New friends--~) does its job but leaves no words in the
     line. The mark is fenced with \u0002…\u0003 here, every mark below is read as usual, and the fenced bits are cut before
     sending. A line that was only hidden marks sends no message at all */
  const hid = narr && /~/.test(text);
  if (hid) text = text.replace(QUIET_RE, (x, w) => '\u0002' + w + '\u0003');
  /* sent again after the scene window started the scene: the marks only read as words, the scene already holds what they said */
  if (opt.again) {
    text = aspText(text, ch, N.castOf(ch) || [], N.extrasOf(ch)).replace(TOD_RE, (x, w) => w.trim()).replace(NAME_RE, (x, w) => w.trim());
    text = text.replace(/\{\{([^{}]+)\}\}/g, (x, w) => w.split(',')[0].trim()).replace(WHERE_RE, (x, t) => { t = t.trim().replace(/\s+/g, ' '); const e = g.wiki.find(y => y.title.toLowerCase() === t.toLowerCase()); return e ? `[[wiki:${e.id}|${t}]]` : t; });
    text = text.replace(/<<([^<>]+)>>/g, (x, w, at, all) => { w = w.trim().replace(/\s+/g, ' '); const start = !all.slice(0, at).trim() || /[.!?:"“]\s*$/.test(all.slice(0, at));
      const words = w.split(' '); const card = g.npcs.some(x => x.name.toLowerCase() === w.toLowerCase()); return !start && !card && !N.properWord(words[0], w) && words.length > 1 && words.slice(1).every(y => y === y.toLowerCase()) ? w[0].toLowerCase() + w.slice(1) : w; });
  }
  /* Jake: ^^sapphire throne, Egrot^^ in a Narrator line gives that character the item. The line reads "sapphire throne";
     the catalog item of that name goes in their inventory (a new plain item, first letter capitalised, when the catalog has none) */
  let gifts = [];
  if (narr && /\^\^(?=\S)[^\^\n]*\S\^\^/.test(text)) {
    gifts = itemMarks(text);
    const bad = gifts.find(x => !x.who); if (bad) { toast(v, bad.name ? `No character called “${bad.to}”. Write ^^${bad.name}, Name^^ with the name of a character or NPC.` : 'Write ^^Item, Name^^: the item, a comma, then who gets it.'); render(v); return; }
    let gi = 0; text = text.replace(ITEM_RE, (x, w) => { const gx = gifts[gi++]; if (gx && gx.purse) return gx.show; const i = w.lastIndexOf(','); return (i > 0 ? w.slice(0, i) : w).trim().replace(/\s+/g, ' '); });
  }
  /* Jake: ##evening## sets the scene's time of day, --hitting the road-- renames the scene ("Hitting The Road"); the line keeps the words */
  let tod = null, sname = null, endSc = null;
  if (narr && g.scenes[ch] && END_RE.test(text)) { endSc = {quiet:!text.replace(/\u0002[^\u0003]*\u0003/g, '').includes('--endscene--')}; text = text.replace(/--endscene--/g, 'The scene has ended.'); }
  if (narr && g.scenes[ch] && text.search(TOD_RE) >= 0) { const ws = [...text.matchAll(TOD_RE)].map(x => x[1]), t = todFind(ws[ws.length - 1]);
    if (!t) { toast(v, `“${ws[ws.length - 1].trim()}” isn’t a time of day. Use one of: ${N.TODS.map(x => x[1]).join(', ')}.`); render(v); return; }
    tod = t[0]; text = text.replace(TOD_RE, (x, w) => w.trim()); }
  if (narr && g.scenes[ch] && text.search(NAME_RE) >= 0) { const ws = [...text.matchAll(NAME_RE)].map(x => x[1]); sname = titleCase(ws[ws.length - 1]); text = text.replace(NAME_RE, (x, w) => w.trim()); }
  /* the GM's narrator can move the scene: {{Little Eundir, Prince City}} reads "Little Eundir" and the scene's map location goes there */
  let move = null;
  if (gm && m.kind === 'rp' && m.as === 'Narrator' && /\{\{[^{}]+\}\}/.test(text)) {
    const wants = [...text.matchAll(/\{\{([^{}]+)\}\}/g)].map(x => x[1]);
    move = placeOf(v, wants[wants.length - 1]); if (!move) return;
    text = text.replace(/\{\{([^{}]+)\}\}/g, (x, w) => w.split(',')[0].trim());
  }
  /* Jake: [[General store]] in a Narrator line changes the scene's shown location (its "where" line, not the map pin).
     The line reads without the marks; a wiki title in it stays a link to that article. Links the Link button makes
     ([[wiki:id|…]], [[npc:…]]) and lines outside a scene are left as they were. */
  let where = null, asps = [];
  /* $$Situation aspect, Name$$ (Jake): added to the scene, on that person when they're named */
  if (narr && (g.scenes[ch] || /!\s*(;\s*\d+\s*)?\$\$/.test(text)) && !opt.again && /\$\$[^$\n]+\$\$/.test(text)) {
    const cast = [...(N.castOf(ch) || []), ...meetNames(text).filter(n => g.npcs.some(x => x.name.toLowerCase() === n.toLowerCase())).map(n => g.npcs.find(x => x.name.toLowerCase() === n.toLowerCase()).name)];
    const extras = [...N.extrasOf(ch), ...meetNames(text).filter(n => !g.npcs.some(x => x.name.toLowerCase() === n.toLowerCase())).map(name => ({name}))];
    asps = aspMarks(text, ch, cast, extras); text = aspText(text, ch, cast, extras);
  }
  const wheres = gm && m.kind === 'rp' && m.as === 'Narrator' && g.scenes[ch] ? [...text.matchAll(WHERE_RE)] : [];
  if (wheres.length) {
    const all = wheres.map(x => x[1].trim().replace(/\s+/g, ' ')).filter(Boolean), w = all[all.length - 1];
    if (w) where = (w[0].toUpperCase() + w.slice(1)).slice(0, 80);
    text = text.replace(WHERE_RE, (x, t) => { t = t.trim().replace(/\s+/g, ' '); const e = g.wiki.find(y => y.title.toLowerCase() === t.toLowerCase()); return e ? `[[wiki:${e.id}|${t}]]` : t; });
  }
  /* Jake: <<Elderly goblin>> in a Narrator line puts them in the scene as a one-off NPC (an NPC with a card joins the scene's
     cast instead). The line reads without the marks; a several-word phrase that starts mid-sentence with one capital reads in
     lower case ("an elderly goblin"), names like Gorm or Captain Vel, NPCs with a card, and a first word that is a race, nation, place or other
     proper noun from the game's data (N.properWord: "Daroese merchant") keep theirs */
  let meet = [];
  if (gm && m.kind === 'rp' && m.as === 'Narrator' && /<<[^<>]+>>/.test(text)) {
    if (!g.scenes[ch]) { toast(v, 'Set a scene in this chat first: << >> adds someone to the scene.'); render(v); return; }
    meet = meetNames(text);
    text = text.replace(/<<([^<>]+)>>/g, (x, w, at, all) => { w = w.trim().replace(/\s+/g, ' ');
      const start = !all.slice(0, at).trim() || /[.!?:"“]\s*$/.test(all.slice(0, at));
      const words = w.split(' '); const card = g.npcs.some(x => x.name.toLowerCase() === w.toLowerCase()); return !start && !card && !N.properWord(words[0], w) && words.length > 1 && words.slice(1).every(y => y === y.toLowerCase()) ? w[0].toLowerCase() + w.slice(1) : w; });
  }
  if (hid) text = text.replace(/\u0002[^\u0003]*\u0003/g, '').replace(/[\u0002\u0003]/g, '').replace(/[ \t]{2,}/g, ' ').replace(/ +([,.!?;:])/g, '$1').replace(/^[ \t]+|[ \t]+$/gm, '').trim();
  if (text) push(Object.assign(m, {ch, by:v.role, text}));
  if (gifts.length) { const got = gifts.map(x => x.purse ? N.givePurse(x.who, x.purse, x.n) : N.giveItem(x.who, x.name, ch)); toast(v, got.map(x => x.txt || `Gave ${x.item} to ${x.to}`).join('. ') + '.'); }
  if (tod) sceneTod(v, ch, tod);
  if (sname) sceneTitle(v, ch, sname);
  if (move) sceneMove(v, ch, move);
  if (where) sceneWhere(v, ch, where);
  if (asps.length) { const cards = asps.filter(a => a.card && cardAsp(v, ch, a)); if (asps.length > cards.length) sceneAsp(v, ch, asps.filter(a => !cards.includes(a))); }
  if (endSc && g.scenes[ch]) endScene(v, ch, endSc.quiet);
  if (meet.length) {
    const added = [];
    for (const name of meet) { const n = g.npcs.find(x => x.name.toLowerCase() === name.toLowerCase());
      if (n) { const cast = g.casts[ch] = Array.isArray(g.casts[ch]) ? g.casts[ch] : []; if (!cast.includes(n.name)) { cast.push(n.name); added.push(n.name); for (const x of N.withSidekicks(null, cast, [n.name])) if (!cast.includes(x)) { cast.push(x); added.push(x); } } continue; }
      const ex = g.extras[ch] = Array.isArray(g.extras[ch]) ? g.extras[ch] : [];
      if (!ex.some(e => e.name.toLowerCase() === name.toLowerCase())) { ex.push({id:uid('o'), name, skills:{}}); added.push(name); } }
    if (added.length) toast(v, `${added.join(', ')} ${added.length === 1 ? 'is' : 'are'} in the scene now.`);
  }
  v.ui.draft = ''; v.ui.stick = true; v.ui.historyAt = null; v.ui.reply = null; N.typingMark(ch, v.role, false); N.typingMark(v.ui.ch, v.role, false);
  N.flushMessages?.();
  if (devCommand && v.ui.ch !== 'table') { v.ui.ch = 'table'; toast(v, 'Dev Note sent to Everyone.'); }
  renderAll();
  const ta = myBox(v); if (ta) ta.focus({preventScroll:true});
}
N.send = send;
/* the fight's own chat: table talk that stays with the fight (fc = the fight's id) and out of the roleplay chat and exports */
function fcSend(v, {channel:ch, fight}){
  const cb = N.fightIn(ch), draft = v.ui.fcDrafts.get(ch);
  if (ch !== v.ui.ch || !fight || cb?.id !== fight || cb.state !== 'live' || draft?.fight !== fight ||
      !N.channelsFor(v.role).includes(ch) || hushed(v, ch)) return;
  const text = draft.text.trim(); if (!text) return;
  push({ch, kind:'meta', by:v.role, text, fc:fight});
  v.ui.fcDrafts.delete(ch); v.ui.stick = true; N.flushMessages?.(); renderAll();
  const el = v.root.querySelector(`#fc-${v.id}`); if (el) el.focus({preventScroll:true});
}
/* a picture from the device, kept in the message itself (players can't write the picture store), so it is scaled to
   at most 1280px and about 260 KB. Whatever is typed in the box goes with it as a caption. Posted as the person, like a GIF. */
function sendPic(v){
  const {ui, role} = v, {ch, draft, reply} = ui;
  if (hushed(v, ch)) return;
  N.pickImage(img => {
    if (v.ui !== ui || v.role !== role || N.gated) return;
    if (ui.ch !== ch || !N.channelsFor(role).includes(ch) || ui.draft !== draft || ui.reply !== reply) {
      toast(v, 'Picture cancelled because the chat or draft changed.'); render(v); return;
    }
    if (hushed(v, ch)) return;
    const u = N.shrink(img, 1280, 260000), k = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
    const m = {kind:'pic', ch, by:role, text:(draft || '').trim(), pic:{u, w:Math.round(img.naturalWidth * k), h:Math.round(img.naturalHeight * k)}};
    if (reply && G().msgs.some(x => x.id === reply && x.ch === ch)) m.re = reply;
    push(m); ui.draft = ''; ui.reply = null; ui.pop = null; ui.historyAt = null; ui.stick = true;
    if (N.flushMessages) N.flushMessages(); else N.syncNow?.();
    renderAll();
  });
}
function sendGif(v, gif){
  if (hushed(v, v.ui.ch)) return;
  gif = {...gif, u:N.gifSrc(gif.u)};
  const ch = v.ui.ch, m = {kind:'gif', ch, by:v.role, text:'', gif};
  if (v.ui.reply && G().msgs.some(x => x.id === v.ui.reply && x.ch === ch)) m.re = v.ui.reply;
  push(m); v.ui.pop = null; v.ui.reply = null; v.ui.stick = true; renderAll();
}
/* GIPHY's GIF search (Tenor's API closed in 2026); with nothing typed it shows what's trending.
   A free GIPHY key allows 100 searches an hour, so answers are kept for the session and a search waits for a pause in typing.
   GIPHY can answer a bad key or a spent quota with an empty list, so the status is checked before "nothing found". */
const gifCache = new Map();
function gifSearch(v){
  const ui = v.ui, key = G().gifKey; if (!key) return;
  const q = (ui.gifQ || '').trim().toLowerCase(), n = (v._gn = (v._gn || 0) + 1), ck = key + '|' + q;
  if (gifCache.has(ck)) { ui.gifRes = gifCache.get(ck); ui.gifErr = ''; ui.gifBusy = false; if (ui.pop?.type === 'emo') render(v); return; }
  const url = `https://api.giphy.com/v1/gifs/${q ? 'search' : 'trending'}?api_key=${encodeURIComponent(key.trim())}&limit=24&rating=pg-13${q ? '&q=' + encodeURIComponent(q) : ''}`;
  ui.gifBusy = true; ui.gifErr = '';
  fetch(url).then(r => r.json().catch(() => ({})).then(d => {
    if (n !== v._gn) return;
    const st = +(d.meta?.status || r.status);
    if (!r.ok || st >= 400 || !Array.isArray(d.data)) { const e = new Error(d.meta?.msg || d.message || 'refused'); e.st = st; throw e; }
    ui.gifRes = d.data.map(x => { const f = x.images || {}, big = f.downsized || f.fixed_width || f.original, sm = f.fixed_width_downsampled || f.fixed_width || big, st = f.fixed_width_still; return big?.url && sm?.url ? {u:big.url, p:sm.url, s:st?.url || '', w:+big.width || 1, h:+big.height || 1, t:x.title || ''} : null; }).filter(Boolean);
    gifCache.set(ck, ui.gifRes);
  })).catch(err => { if (n === v._gn) { ui.gifRes = []; const st = err?.st;
    ui.gifErr = st === 429 ? 'GIPHY’s free key is out of searches for this hour. Try again later, or paste a GIF link below.'
      : st === 401 || st === 403 ? 'GIPHY refused the key. The GM can check it in GM tools > Emoji and GIFs (it must be the API key, not an SDK key).'
      : st ? `GIPHY said no (${st}${err.message && err.message !== 'refused' ? ': ' + err.message : ''}).` : 'GIF search didn’t answer. Check your connection.'; } })
    .finally(() => { if (n !== v._gn) return; ui.gifBusy = false; if (ui.pop?.type === 'emo') render(v); });
}

/* the skill the GM last rolled each skill against, so Provoke comes back already set against Will (say) */
const vsSkillMem = (() => { try { return JSON.parse(localStorage.getItem('norne-vsskill')) || {}; } catch(e) { return {}; } })();
const vsSkillSave = () => { try { localStorage.setItem('norne-vsskill', JSON.stringify(vsSkillMem)); } catch(e) {} };
function openRoll(v, o={}){
  if (!isGM(v)) return; /* the GM rolls everything, in a fight and out of one */
  const g = G();
  let who = o.who;
  if (!who) {
    if (!isGM(v)) who = 'pc:' + g.P[v.role].char;
    else { const n = N.npcByName(v.ui.voice), x = !n && N.extraByName(v.ui.ch === 'gm' ? 'table' : v.ui.ch, v.ui.voice); who = n ? 'npc:' + n.id : x ? 'one:' + x.id : (N.rollers(v)[0] || {}).key; }
  }
  const r = N.rollerOf(v, who);
  const best = r ? Object.entries(r.skills).sort((a,b)=>b[1]-a[1])[0]?.[0] : 'Notice';
  v.ui.roll = {who:r ? r.key : who, skill:o.skill || best || 'Notice', action:o.action || 'overcome', opp:o.opp ?? null, target:o.target || null, secret:!!o.secret || v.ui.ch === 'gm', all:false, ctx:o.ctx || null, aspect:'', otherName:'', otherBonus:2, vsNpc:null, vsSkill:null, passive:true, event:!!o.event, evText:'', dist:g.combat.distLast ?? 0, mod:0, buf:0, deb:0, contest:!!o.contest, chal:o.chal || null, why:o.why || '', heal:o.heal || null, con:!!o.con};
  { const r = v.ui.roll; if (r.skill in vsSkillMem) r.vsSkill = vsSkillMem[r.skill]; }
  v.ui.sheet = 'roll'; v.ui.pop = null;
}
N.openRoll = openRoll;
function doRoll(v){
  const g = G(), r = v.ui.roll, who = N.rollerOf(v, r.who); if (!who) return;
  if (!isGM(v) && hushed(v, v.ui.ch === 'gm' ? 'table' : v.ui.ch)) return;
  const other = who.key === 'other';
  const tgt = r.target && N.tokById(r.target);
  const skill = other ? 'Bonus' : r.skill, bonus = other ? clamp(+r.otherBonus || 0, -4, 10) : (who.skills[r.skill] || 0);
  const label = (N.ACTIONS.find(a => a[1] === r.action) || ['Roll'])[0];
  const name = other ? (r.otherName.trim() || 'Someone') : who.name;
  /* a GM attack on someone in a live fight always goes to the fight's chat and asks for a defense, wherever it was rolled from.
     Players' own rolls never move the fight: the GM rolls for everyone in it. */
  const fight = isGM(v) && g.combat.state === 'live' && (r.ctx === 'cb' || (r.action === 'attack' && !!tgt));
  const roll = {who:name, whoKey:who.key, skill, bonus, action:label, target:tgt ? N.tokName(tgt) : null, opp:fight && r.action === 'attack' && tgt ? null : fight && r.contest && r.action === 'overcome' && !r.event ? null : r.opp, dice:N.rollDice(), invokes:[]};
  if (fight) {
    if (N.awaitingFightRoll(g.combat)) { toast(v, 'Finish the requested roll first.'); render(v); return; }
    if (r.action === 'attack' && g.combat.pending) { toast(v, 'Settle the current hit before rolling another attack.'); render(v); return; }
    roll.fight = true; roll.cid = g.combat.id;
  }
  if (r.why && r.who === who.key && r.skill === skill) roll.why = r.why;
  /* the GM can roll it with any skill (2026-11-30: a heal rolled with another skill used to skip the automatic part) */
  if (r.heal && r.why && r.who === who.key && !fight && isGM(v)) roll.heal = {...r.heal};
  /* a contest roll competes with the others this round; a challenge roll is one part of the challenge */
  if (fight && r.contest && r.action === 'overcome' && !r.event) roll.contest = g.combat.id;
  if (fight && r.chal && !r.event) { const k = (g.combat.tasks || []).find(x => x.id === r.chal); if (k) { roll.chal = k.id; if (k.label) roll.chalL = k.label; } }
  /* a ranged weapon helps the Shooting attack itself: its rating goes on the roll (shown as its own part of the total) */
  const rg = fight && r.action === 'attack' && tgt && !other ? N.atkGear(N.tokOfKey(who.key), skill) : null;
  if (rg && rg.roll) { roll.bonus += rg.roll; roll.gear = rg.roll; roll.gearL = rg.rollL; }
  /* Jake's distance debuff: an attack or a custom event aimed at someone in another zone loses what the GM picked (r.dist)
     off the roll, shown as its own part of the total. The pick is remembered for the rest of the fight. */
  const far = N.farOf(v, r);
  if (fight && far) { g.combat.distLast = +r.dist || 0; if (r.dist > 0) { roll.bonus -= r.dist; roll.dist = +r.dist; roll.distZ = N.zoneOf(far)?.name || ''; } }
  /* Jake's buff or debuff: the GM's own +1..+6 or −1..−6 on the roll, shown as its own part of the total. Not remembered */
  /* Jake 2026-12-05: a buff and a debuff are picked apart (one thing helps, another hinders); the roll adds both */
  const buf = isGM(v) ? clamp(+r.buf || 0, 0, 6) : 0, deb = isGM(v) ? clamp(+r.deb || 0, 0, 6) : 0, mod = buf - deb;
  if (buf) roll.buf = buf; if (deb) roll.deb = deb;
  if (mod) { roll.bonus += mod; roll.mod = mod; }
  /* a custom event (mind magic, a spell, anything the four actions don't cover) is a fight roll built like a roleplay roll:
     a skill against a skill and/or someone, a difficulty, passive or not, and it can be secret */
  const ev = fight && r.event, rp = isGM(v) && !roll.contest && (ev || (!fight && r.ctx !== 'cb') || (fight && r.ctx === 'cb' && r.action !== 'attack'));
  if (ev) roll.event = (r.evText || '').trim() || true;
  if (rp && (r.vsSkill || r.vsNpc)) { const n = N.vsFind(v, r, r.vsNpc); roll.vs = {name:n ? n.name : null, skill:r.vsSkill || null}; }
  /* not passive: the other side rolls 4dF on top of the difficulty / the NPC's skill, and that total is what you beat */
  if (rp && r.passive === false && r.opp != null) { roll.oppBase = r.opp; roll.oppDice = N.rollDice(); roll.opp = r.opp + roll.oppDice.reduce((a, b) => a + b, 0); }
  /* a secret event stays in GM notes, marked with the fight so the GM's fight log and its record still show it */
  const secret = isGM(v) && (ev ? !!r.secret : !fight && (r.secret || v.ui.ch === 'gm'));
  if (ev && secret) roll.cid = g.combat.id;
  const ch = secret ? 'gm' : fight ? N.fightCh() : v.ui.ch === 'gm' ? 'table' : v.ui.ch;
  /* Jake 2026-12-02: a roll that isn't secret, for a player's character, goes to that player to roll (N.askSeat) */
  const seat = isGM(v) && !secret ? N.askSeat(who.key, ch) : null;
  if (seat) { sendAsk(v, r, roll, ch, seat); return; }
  const m = push({ch, kind:'roll', by:v.role, roll});
  if (roll.heal) { const o = conOwner(roll.heal); if (o && (o.cons || {})[roll.heal.k] === roll.heal.v) conSettle(o, roll.heal, N.outcome(roll)); else delete roll.heal; }
  if (roll.heal && roll.heal.res === 'pick' && isGM(v)) { v.ui.conPick = m.id; setTimeout(() => { if (v.ui.conPick === m.id) { v.ui.sheet = 'conPick'; v.ui.sheetArg = m.id; render(v); } }, 60); }
  if (isGM(v) && who.portrait) m.pt = who.key && who.key.startsWith('npc:') ? N.npcFace(who.name, ch) || who.portrait : who.portrait;
  /* the GM's note stays in the GM's own data (gm/misc rnotes); players picked for it get only the words, in their only/<seat> */
  if (isGM(v)) { const rn = N.rnEntry(r.gmNote, r.noteSee, r.oNotes); if (rn) { g.rnotes = g.rnotes || {}; g.rnotes[m.id] = rn; } }
  if (v.dev === 'phone' && !fight) { v._rfx = {id:m.id, at:Date.now(), own:true}; setTimeout(() => render(v), N.RFX_MS + 60); }
  v.ui.fresh = m.id; v.ui.sheet = null; v.ui.targeting = null; v.ui.stick = true;
  if (fight) { if (secret) g.combat.acted = true; else afterFightRoll(v, r, m); }
  else if (r.action === 'advantage' && isGM(v) && !ev) sceneAdvantage(v, r, m);
  /* a consequence roll says plainly what was rolled (the dice, the skill, the total against the difficulty) and what it did */
  if (r.con && isGM(v) && !fight) { const tot = N.rollTotal(roll), dc = roll.dice.map(x => x > 0 ? '+' : x < 0 ? '−' : '0').join(' ');
    toast(v, `${name} rolled ${dc} with ${skill} ${sgn(bonus)}: ${sgn(tot)} ${ladderWord(tot)}${roll.opp != null ? ` against ${sgn(roll.opp)}` : ''}.${roll.heal ? ' ' + N.healLine(roll) : ''}${secret ? ' In GM notes.' : ''}`); }
  else if (ev && secret) toast(v, 'Secret roll saved in your fight log. Players don’t see it.');
  else if (secret && v.ui.ch !== 'gm') toast(v, 'Secret roll saved in GM notes.');
  else if (ch !== v.ui.ch || v.ui.tab !== 'chat') toast(v, `${name} rolled ${sgn(N.rollTotal(roll))} ${ladderWord(N.rollTotal(roll))}.`);
  renderAll();
}
/* ---------- Jake 2026-12-02: the player rolls their own dice ----------
   The GM sets the roll up as always (skill, difficulty, buffs, notes), but for a player's character, when it isn't secret,
   the button is Send to player. That posts an ask (kind 'ask', the roll without its dice, roll.ask = the seat) in the chat
   the roll would have gone to. The player gets a pop-up with the conditions and presses Roll: their device rolls the dice and
   posts the roll as their own message (roll.due = the ask's id), and marks the ask done (roll.done, a roll-only change the
   rules already allow). The GM's device then does what doRoll does after a roll (fight steps, scene aspects, heals, the GM
   note) in askCheck. Nothing new in firestore.rules. */
const ASK_KEEP = ['action', 'target', 'aspect', 'aspOn', 'vsNpc', 'event', 'contest', 'chal', 'ctx', 'con'];
N.askSeat = (key, ch) => {
  const g = G(); if (!key || !key.startsWith('pc:') || !ch || ch === 'gm') return null;
  const seat = Object.keys(g.P).find(s => s !== 'gm' && g.P[s] && g.P[s].char === key.slice(3)); if (!seat) return null;
  /* the player has to be able to post in that chat; Meta-only chats (Everyone) have no character rolls */
  if (N.metaOnly(ch)) return null;
  if (ch === 'table') return seat;
  if (ch.startsWith('dm-')) return ch === 'dm-' + seat ? seat : null;
  if (ch.startsWith('grp-')) return (N.grpOf(ch)?.seats || []).includes(seat) ? seat : null;
  return null;
};
/* the roll sheet's button: whose seat a roll set up like this would go to (the same test as doRoll) */
N.rollAskTo = v => {
  const g = G(), r = v.ui.roll; if (!r || !isGM(v)) return null; const who = N.rollerOf(v, r.who); if (!who) return null;
  const tgt = r.target && N.tokById(r.target), fight = g.combat.state === 'live' && (r.ctx === 'cb' || (r.action === 'attack' && !!tgt)), ev = fight && r.event;
  const secret = ev ? !!r.secret : !fight && (r.secret || v.ui.ch === 'gm');
  if (secret) return null;
  return N.askSeat(who.key, fight ? N.fightCh() : v.ui.ch === 'gm' ? 'table' : v.ui.ch);
};
function sendAsk(v, r, roll, ch, seat){
  const g = G(), x = {...roll}; delete x.dice;
  if (roll.fight) {
    const cb = g.combat;
    x.round = cb.exchange; x.turnToken = N.curTok()?.id || null;
    x.actorToken = N.tokOfKey(x.whoKey)?.id || null;
  } else if (r.action === 'advantage') x.sceneId = g.scenes[ch]?.msg || null;
  if (x.oppDice) { x.opp = x.oppBase; delete x.oppDice; x.oppRoll = 1; }
  x.ask = seat; x.askR = Object.fromEntries(ASK_KEEP.filter(k => r[k] != null && r[k] !== '' && r[k] !== false).map(k => [k, r[k]]));
  const m = push({ch, kind:'ask', by:'gm', roll:x, text:`${x.who} is asked to roll ${x.skill}.`});
  if (who0(x)) m.pt = who0(x);
  { const rn = N.rnEntry(r.gmNote, r.noteSee, r.oNotes); if (rn) { g.rnotes = g.rnotes || {}; g.rnotes[m.id] = rn; } }
  v.ui.sheet = null; v.ui.targeting = null; v.ui.stick = true;
  toast(v, `Sent to ${N.personObj(seat).name || 'the player'} to roll.`);
  renderAll();
}
const who0 = x => { const c = x.whoKey && G().chars[x.whoKey.slice(3)]; return c && c.built ? c.portrait : null; };
/* the player (or the GM, for a player who's away) rolls an ask */
function askRoll(v, id){
  const g = G(), a = g.msgs.find(x => x.id === id); if (!a || a.kind !== 'ask' || !a.roll || a.answerId || a.roll.done) return;
  if (!isGM(v) && a.roll.ask !== v.role) return;
  const {ask, askR, oppRoll, done, ...base} = a.roll;
  const roll = {...base, dice:N.rollDice(), invokes:[], due:a.id};
  if (oppRoll && roll.oppBase != null) { roll.oppDice = N.rollDice(); roll.opp = roll.oppBase + roll.oppDice.reduce((p, q) => p + q, 0); }
  const m = push({ch:a.ch, kind:'roll', by:isGM(v) ? 'gm' : v.role, roll, ...(a.tf ? {tf:a.tf} : {})});
  a.roll = {...a.roll, done:m.id};
  if (v.dev === 'phone' && !roll.fight) { v._rfx = {id:m.id, at:Date.now(), own:true}; setTimeout(() => render(v), N.RFX_MS + 60); }
  v.ui.fresh = m.id; v.ui.sheet = null; v.ui.stick = true;
  if (isGM(v)) askCheck();
  renderAll();
}
/* Use the issuing board, even while the GM is reading a different chat.
   Only a legacy attack can be matched by its unique target token. */
function applyAskedFight(a, m, gv){
  const g = G(), prev = g.fch, x = a.roll, r = x.askR || {}, cb = N.fightIn(a.ch);
  if (!cb || cb.state !== 'live') return g.msgs.some(y => y.fightEnd && y.fightEnd === x.cid) ? 'expired' : 'wait';
  if (x.cid ? x.cid !== cb.id : !r.target || r.action !== 'attack') return 'expired';
  try {
    N.focusFight(a.ch);
    const actor = N.tokOfKey(x.whoKey), target = r.target && N.tokById(r.target);
    if ((x.round != null && x.round !== cb.exchange) || (x.turnToken && x.turnToken !== N.curTok()?.id) ||
        (x.actorToken && x.actorToken !== actor?.id) || actor?.out ||
        (r.action === 'attack' && (!actor || !target || target.out || !target.zone)) ||
        (x.chal && !cb.tasks?.some(t => t.id === x.chal))) return 'expired';
    if (r.action === 'attack' && cb.pending) return cb.pending.msgId === m.id ? 'ok' : 'wait';
    afterFightRoll(gv, r, m); return 'ok';
  } finally { N.focusFight(prev); }
}
/* A late player write to the request itself must not overrule an already applied reply. */
function askCheck(){
  const g = G(); if (!g?.msgs || (N.campaignReady && !N.campaignReady())) return;
  const gv = views.find(v => isGM(v)); if (!gv) return;
  const idx = N.actionMessages(); let did = false;
  for (const m of idx.replies) {
    const a = idx.asks.get(m.roll.due); if (!a) continue;
    const x = a.roll, r = x.askR || {}, receipt = a.answerId || idx.accepted.get(a.id), accepted = receipt || x.done;
    // A stale client can replace the roll field, even on the original reply. Its GM receipt
    // lives outside that field, so re-delivery cannot apply the same effect again.
    if (receipt && receipt === m.id) {
      x.done = receipt; m.roll.replyTo = a.id; delete m.roll.due; idx.replies.delete(m);
      did = true; continue;
    }
    const valid = a.ch === m.ch && (m.by === x.ask || m.by === 'gm') && m.roll.whoKey === x.whoKey;
    const status = !valid || (accepted && accepted !== m.id) ? 'duplicate'
      : x.fight ? applyAskedFight(a, m, gv)
      : 'sceneId' in x && x.sceneId !== (g.scenes[a.ch]?.msg || null) ? 'expired' : 'ok';
    if (status === 'wait') continue;
    did = true; idx.replies.delete(m); delete m.roll.due;
    if (status === 'duplicate') {
      if (accepted) x.done = accepted;
      m.roll.unused = true; continue;
    }
    a.answerId = x.done = m.id; m.roll.replyTo = a.id; idx.accepted.set(a.id, m.id);
    if (status === 'expired') { m.roll.unused = true; toast(gv, 'The scene or fight changed. The roll is in chat for review.'); continue; }
    if (a.pt && !m.pt) m.pt = a.pt;
    if (g.rnotes && g.rnotes[a.id]) { g.rnotes[m.id] = g.rnotes[a.id]; delete g.rnotes[a.id]; }
    if (m.roll.heal) { const o = conOwner(m.roll.heal); if (o && (o.cons || {})[m.roll.heal.k] === m.roll.heal.v) conSettle(o, m.roll.heal, N.outcome(m.roll)); else delete m.roll.heal; }
    if (m.roll.heal && m.roll.heal.res === 'pick') { gv.ui.conPick = m.id; gv.ui.sheet = 'conPick'; gv.ui.sheetArg = m.id; }
    if (!m.roll.fight && r.action === 'advantage' && !m.roll.event) sceneAdvantage({...gv, ui:{...gv.ui, ch:m.ch}}, r, m);
    if (gv.ui.tab !== 'chat' || gv.ui.ch !== m.ch) toast(gv, `${m.roll.who} rolled ${sgn(N.rollTotal(m.roll))} ${ladderWord(N.rollTotal(m.roll))}.`);
  }
  /* saves usually follow a tap; this came from someone else's device, so save it now */
  if (did && N.queueSync) N.queueSync();
}
/* a player with an ask waiting gets its pop-up once (again after a reload), unless another window is open */
function askPop(v){
  if (isGM(v) || v.ui.sheet || v.ui.pop) return;
  const seen = v._askSeen || (v._askSeen = new Set());
  const a = Array.from(N.actionMessages().asks.values()).find(m => !m.answerId && !m.roll.done && m.roll.ask === v.role && !seen.has(m.id)); if (!a) return;
  seen.add(a.id); v.ui.sheet = 'askRoll'; v.ui.sheetArg = a.id;
}
/* Jake: Create an advantage out of a fight makes the aspect in the chat's scene when it works (on someone, if the GM picked
   them): a success gives 1 free invoke, 3 shifts or more 2. A tie gives it 1 free invoke too (Fate's boost). With no
   difficulty set it's against Fair (+2), as in a fight. Without a scene nothing is added. */
function sceneAdvantage(v, r, m){
  const g = G(), ch = v.ui.ch === 'gm' ? 'table' : v.ui.ch; if (!g.scenes[ch]) return;
  if (m.roll.opp == null) m.roll.opp = 2;
  const sh = N.rollTotal(m.roll) - m.roll.opp, t = (r.aspect || '').trim().replace(/\s+/g, ' ').slice(0, 80) || 'An Opening';
  const on = r.aspOn && !r.aspOn.startsWith('tok:') ? r.aspOn : '', where = on ? ` on ${on}` : '', who = m.roll.who, out = m.ch;
  if (sh < 0) { sys(`${who} tries to create “${t}”${where}, but it doesn’t come together.`, out); return; }
  const free = sh >= 3 ? 2 : 1;
  sceneAsp(v, ch, [{t, on, free}]);
  sys(sh === 0 ? `${who} ties: “${t}”${where} is added to the scene as a boost, with 1 free invoke.` : `${who} creates “${t}”${where} with ${free} free invoke${free > 1 ? 's' : ''}. It’s in the scene’s situation aspects.`, out);
}
function afterFightRoll(v, r, m){
  const cb = G().combat, a = N.tokOfKey(m.roll.whoKey), tot = N.rollTotal(m.roll);
  /* a challenge part: this roll is now its result (rolling it again replaces it) */
  if (m.roll.chal && cb.state === 'live') { const k = (cb.tasks || []).find(x => x.id === m.roll.chal); if (k) k.msg = m.id; if (r.action === 'overcome' && m.roll.opp == null) m.roll.opp = 2; if (r.action !== 'advantage') return; }
  if (!a || cb.state !== 'live') return;
  /* a contest roll: the best one on each side this round wins it when the round is scored (N.ctScore) */
  if (m.roll.contest) { cb.rnd = cb.rnd || {rolls:{}}; (cb.rnd.rolls = cb.rnd.rolls || {})[a.id] = m.id; cb.cskill = m.roll.skill; cb.acted = true; return; }
  if (r.action === 'attack' && r.target) {
    const d = N.tokById(r.target);
    N.boostTick(a);
    cb.pending = {att:a.id, def:r.target, total:tot, skill:m.roll.skill, msgId:m.id, stage:'defend'}; cb.last = null; cb.acted = true;
    if (m.roll.skill === 'Shooting' && !(cb.shot || []).includes(a.id)) (cb.shot = cb.shot || []).push(a.id);
    fsys(`${N.tokName(a)} attacks ${d ? N.tokName(d) : 'someone'} with ${m.roll.skill}: ${sgn(tot)} ${ladderWord(tot)}. ${d ? N.tokName(d) : 'They'} rolls to defend next.`);
    return;
  }
  /* m.roll.opp, not r.opp: when the other side rolled too (not passive) it holds their total */
  if (r.action === 'advantage') {
    const opp = m.roll.opp ?? 2; m.roll.opp = opp;
    const sh = tot - opp, name = (r.aspect || '').trim() || 'An Opening';
    /* made against someone on the board: the aspect (or the boost) is put on them */
    const pick = r.aspOn && r.aspOn.startsWith('tok:') ? r.aspOn : r.vsNpc;
    const on = pick && pick.startsWith('tok:') ? N.tokById(pick.slice(4)) : null;
    if (sh === 0) {
      N.addBoost(a, on, name);
      fsys(`${N.tokName(a)} ties: not a lasting aspect, but they get a boost, “${name}”${on ? ` on ${N.tokName(on)}` : ''}, good for one free invoke.`);
    } else if (sh > 0) {
      const z = N.zoneOf(a), free = sh >= 3 ? 2 : 1;
      if (on) cb.aspects.push({t:name, free, onTok:on.id, on:N.tokName(on)});
      else if (z && !z.aspect) { z.aspect = name; z.free = free; } else cb.aspects.push({t:name, free});
      fsys(`${N.tokName(a)} creates “${name}”${on ? ` on ${N.tokName(on)}` : ''} with ${free} free invoke${free>1?'s':''}.`);
    } else fsys(`${N.tokName(a)} tries to create “${name}”${on ? ` on ${N.tokName(on)}` : ''}, but it doesn’t come together.`);
  }
  if (r.action === 'overcome' && !r.event) { const opp = m.roll.opp ?? 2; m.roll.opp = opp; }
  cb.acted = true;
}
function cbDefend(v, other){
  const g = G(), cb = g.combat, p = cb.pending; if (!p || p.stage !== 'defend') return;
  if (other && !isGM(v)) other = null;
  v.ui.defOther = null; v.ui.defAll = false;
  const d = N.tokById(p.def), a = N.tokById(p.att); if (!d || !a) { cb.pending = null; renderAll(); return; }
  N.boostTick(d);
  const [skill, x] = N.defSkill(d, other);
  const key = d.kind === 'pc' ? 'pc:' + d.ref : 'tok:' + d.id;
  const roll = {who:N.tokName(d), whoKey:key, skill, bonus:x, action:'Defend', target:N.tokName(a), opp:p.total, dice:N.rollDice(), invokes:[], fight:true, cid:cb.id};
  /* Jake's rule: any shield adds +1 to a Defend roll, whatever its rating */
  if (N.tokGear(d, 'shield')) { roll.bonus += 1; roll.gear = 1; roll.gearL = 'shield'; }
  const m = push({ch:N.fightCh(), kind:'roll', by:v.role, roll});
  if (d.kind === 'npc' && d.portrait) m.pt = d.portrait;
  /* defending counts as joining the fight */
  if (!isGM(v) && N.isMine(d, v.role) && !cb.joined.includes(v.role)) cb.joined.push(v.role);
  v.ui.fresh = m.id; v.ui.stick = true;
  p.defMsg = m.id;
  N.cbResolve();
  renderAll();
}
function cbAbsorb(v, k, i){ if (N.cbAbsorb(k, i)) renderAll(); }

/* ---------------- tokens and zones ---------------- */
N.tokClick = (v, id) => tokClick(v, id); N.zoneClick = (v, zid) => zoneClick(v, zid);
function tokClick(v, id){
  const g = G(), cb = g.combat, t = N.tokById(id); if (!t) return;
  if (v.ui.targeting === 'attack') {
    const a = N.actorTok(v) || (isGM(v) ? N.curTok() : null);
    if (!a || t === a) return;
    if (t.out) return;
    /* across zones Shooting is the usual reach (Fighting needs a stunt, the GM's call), so it is picked first there */
    const far = t.zone !== a.zone, best = far ? 'Shooting' : ['Fighting','Shooting'].map(s => [s, N.tokSkills(a)[s]||0]).sort((x,y)=>y[1]-x[1])[0][0];
    openRoll(v, {who: a.kind === 'pc' ? 'pc:' + a.ref : 'tok:' + a.id, action:'attack', target:t.id, skill:best, ctx:'cb'});
    render(v); return;
  }
  if (cb.state === 'setup' && !t.zone && isGM(v)) { v.ui.placing = v.ui.placing === id ? null : id; render(v); return; }
  if (v.ui.placing) { v.ui.placing = null; }
  if (v.dev === 'phone') { v.ui.sheet = 'tok'; v.ui.sheetArg = id; }
  else v.ui.tokSel = v.ui.tokSel === id ? null : id;
  render(v);
}
function zoneClick(v, zid){
  const g = G(), cb = g.combat;
  if (v.ui.placing) { const t = N.tokById(v.ui.placing); if (t) t.zone = zid; v.ui.placing = null; renderAll(); return; }
  if (v.ui.targeting === 'move') {
    const a = N.actorTok(v) || (isGM(v) ? N.curTok() : null);
    if (a && N.cbMove(a, zid)) { cb.moved = true; }
    v.ui.targeting = null; renderAll(); return;
  }
  if (isGM(v) && v.ui.cbTool === 'zone') {
    v.ui.zoneSel = zid;
    if (v.dev === 'phone' || cb.state === 'live') { v.ui.sheet = 'zone'; v.ui.sheetArg = zid; }
    render(v); return;
  }
  if (v.ui.tokSel) { v.ui.tokSel = null; render(v); }
}
const zoneAt = (px, py, v) => { const zs = G().combat.zones, edit = isGM(v) && v.ui.cbTool === 'zone'; for (let i = zs.length - 1; i >= 0; i--) { const z = N.zoneBox(zs[i], edit), zz = zs[i]; if (px >= z.x && px <= z.x + z.w && py >= z.y && py <= z.y + z.h) return zz; } return null; };

/* ---------------- pointer: drag tokens, draw zones, pan the map ---------------- */
/* desktop: grab a sideways row with the mouse and drag it; a real drag doesn't also click the chip under the mouse */
function hsDrag(v, e){
  if (e.pointerType !== 'mouse' || e.button !== 0) return;
  const r = hsEl(e.target); if (!r || e.target.closest('input,textarea,select,.tok,[data-hs]')) return;
  const x0 = e.clientX, l0 = r.scrollLeft; let moved = false;
  const move = ev => { const dx = ev.clientX - x0; if (!moved && Math.abs(dx) < 6) return; if (!moved) { moved = true; r.classList.add('grabbing'); } r.scrollLeft = l0 - dx; };
  const up = () => {
    window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
    r.classList.remove('grabbing');
    if (moved) { v.suppress = true; setTimeout(() => { v.suppress = false; }, 0); }
  };
  window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
}
function down(v, e){
  if (e.button && e.button !== 0) return;
  const g = G(), cb = g.combat, gm = isGM(v);
  const board = e.target.closest('[data-board]');
  const tokEl = e.target.closest('.tok[data-tok]');
  const mapcv = e.target.closest('[data-mapcv]');
  if (tokEl && !e.target.closest('.fight-order')) {
    const t = N.tokById(tokEl.dataset.tok); if (!t) return;
    const mine = N.isMine(t, v.role) && cb.state === 'live' && N.curTok() === t && !cb.moved;
    const can = (gm && (cb.state === 'setup' || (v.ui.cbTool || 'move') === 'move') && !v.ui.targeting) || (mine && !v.ui.targeting);
    if (!can) return;
    track(v, e, {kind:'tok', t, el:tokEl});
    return;
  }
  if (board && gm && v.ui.cbTool === 'zone') {
    const rs = e.target.closest('[data-rs]'), zl = e.target.closest('[data-zl]');
    const br = board.getBoundingClientRect();
    const pt = ev => ({x:(ev.clientX - br.left) / br.width * 100, y:(ev.clientY - br.top) / br.height * 100});
    if (rs) { const z = cb.zones.find(x => x.id === rs.dataset.rs); track(v, e, {kind:'rs', z, pt, z0:{...z}, p0:pt(e)}); return; }
    if (zl) { const z = cb.zones.find(x => x.id === zl.dataset.zl); track(v, e, {kind:'zmove', z, pt, z0:{...z}, p0:pt(e)}); return; }
    if (!e.target.closest('.fight-tools,.hint-chip,.tokpanel,button')) { track(v, e, {kind:'draw', pt, p0:pt(e), board}); return; }
  }
  if (mapcv) {
    const pinEl = e.target.closest('[data-pin]');
    if (pinEl && isGM(v) && v.ui.mapEdit) { track(v, e, {kind:'pin', id:pinEl.dataset.pin, el:pinEl}); return; }
    mapDown(v, e);
  }
}
function track(v, e, d){
  const sx = e.clientX, sy = e.clientY; let started = false, ghost = null, drop = null;
  const move = ev => {
    if (!started && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
    if (!started) { started = true; startDrag(); }
    ev.preventDefault();
    if (d.kind === 'tok') {
      const p = local(v, ev.clientX, ev.clientY);
      ghost.style.left = p.x + 'px'; ghost.style.top = p.y + 'px';
      const board = v.root.querySelector('[data-board]');
      if (drop) drop.classList.remove('drop'); drop = null;
      if (board) { const br = board.getBoundingClientRect(); const z = zoneAt((ev.clientX - br.left)/br.width*100, (ev.clientY - br.top)/br.height*100, v); if (z) { drop = board.querySelector(`[data-zone="${z.id}"]`); drop && drop.classList.add('drop'); } d.zone = z; }
    } else if (d.kind === 'rs' || d.kind === 'zmove') {
      const p = d.pt(ev), dx = p.x - d.p0.x, dy = p.y - d.p0.y, z = d.z;
      if (d.kind === 'rs') { z.w = clamp(d.z0.w + dx, 8, 100 - z.x); z.h = clamp(d.z0.h + dy, 10, 100 - z.y); }
      else { z.x = clamp(d.z0.x + dx, 0, 100 - z.w); z.y = clamp(d.z0.y + dy, 0, 100 - z.h); }
      const el = v.root.querySelector(`[data-zone="${z.id}"]`); if (el) Object.assign(el.style, {left:z.x+'%', top:z.y+'%', width:z.w+'%', height:z.h+'%'});
    } else if (d.kind === 'draw') {
      const p = d.pt(ev), x = clamp(Math.min(p.x, d.p0.x), 0, 100), y = clamp(Math.min(p.y, d.p0.y), 0, 100);
      d.r = {x, y, w:Math.min(Math.abs(p.x - d.p0.x), 100 - x), h:Math.min(Math.abs(p.y - d.p0.y), 100 - y)};
      Object.assign(ghost.style, {left:d.r.x+'%', top:d.r.y+'%', width:d.r.w+'%', height:d.r.h+'%'});
    } else if (d.kind === 'pin') {
      const m = curMap(v), T = v.ui.mapT, cv = v.root.querySelector('[data-mapcv]').getBoundingClientRect();
      d.rx = clamp(((ev.clientX - cv.left) - T.x) / T.k / m.w, 0, 1); d.ry = clamp(((ev.clientY - cv.top) - T.y) / T.k / m.h, 0, 1);
      d.el.style.left = d.rx * m.w + 'px'; d.el.style.top = d.ry * m.h + 'px';
    }
  };
  const startDrag = () => {
    if (d.kind === 'tok') {
      ghost = document.createElement('div'); ghost.className = 'tok ghost'; ghost.innerHTML = d.el.innerHTML;
      ghost.style.position = 'absolute'; v.root.appendChild(ghost); d.el.classList.add('dragging');
    }
    if (d.kind === 'draw') { ghost = document.createElement('div'); ghost.className = 'zone ghost'; d.board.appendChild(ghost); }
  };
  const up = () => {
    window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
    if (!started) return;
    v.suppress = true; setTimeout(() => { v.suppress = false; }, 0);
    const cb = G().combat;
    if (d.kind === 'tok') {
      ghost && ghost.remove();
      const t = d.t;
      if (d.zone) {
        if (cb.state === 'live') { if (N.cbMove(t, d.zone.id) && !isGM(v)) cb.moved = true; }
        else t.zone = d.zone.id;
      } else if (cb.state === 'setup') t.zone = null;
      v.ui.placing = null;
    }
    if (d.kind === 'draw') {
      ghost && ghost.remove();
      if (d.r && d.r.w > 6 && d.r.h > 8) {
        const z = {id:uid('z'), name:`Zone ${cb.zones.length + 1}`, ...d.r, col:N.ZCOL[cb.zones.length % N.ZCOL.length], aspect:''};
        cb.zones.push(z); v.ui.zoneSel = z.id;
        if (cb.zones.length === 1) N.cbPlacePcs();
        if (v.dev === 'phone') { v.ui.sheet = 'zone'; v.ui.sheetArg = z.id; }
        setTimeout(() => { const f = v.root.querySelector(`#zn-${z.id}-${v.id}`); if (f) { f.focus(); f.select(); } }, 30);
      }
    }
    if (d.kind === 'pin' && d.rx != null) {
      const m = curMap(v);
      if (d.id === '__party') moveParty(m, d.rx, d.ry);
      else { const p = m.pins.find(x => x.id === d.id); if (p) { p.rx = d.rx; p.ry = d.ry; } }
    }
    renderAll();
  };
  window.addEventListener('pointermove', move, {passive:false}); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
}

/* ---------------- map ---------------- */
const seeMap = (v, m) => isGM(v) || m.vis !== false;
/* Jake: a map can have several pictures (floors of a building): m.fl = [{id, name, src, w, h}] after the map's own picture
   (named m.fln, "Floor 1" when not set). Each pin sits on one (p.fl, none = the map's own picture). Which one a viewer looks
   at is theirs (v.ui.mapFl[map id]). On another floor the current map is a stand-in whose src, w and h are that floor's,
   so the map code (zoom, pins, Replace picture) works on it unchanged; every other field is the map's own */
N.mapFl = (v, m) => { const L = m && m.fl, id = (v.ui.mapFl || {})[m && m.id]; return L && L.length && id ? L.find(f => f.id === id) || null : null; };
N.flName = (m, f) => f ? f.name || `Floor ${m.fl.indexOf(f) + 2}` : m.fln || 'Floor 1';
const FLV = new WeakMap(), FLK = new Set(['src', 'w', 'h']);
const curMap = v => { const ms = G().maps.filter(m => seeMap(v, m)), m = ms.find(m => m.id === v.ui.mapId) || ms[0], f = N.mapFl(v, m); if (!f) return m;
  let c = FLV.get(f); if (!c || c.m !== m) { c = {m, p:new Proxy(m, {get:(t, k) => k === '__fl' ? f : FLK.has(k) ? f[k] : t[k], set:(t, k, x) => { (FLK.has(k) ? f : t)[k] = x; return true; }})}; FLV.set(f, c); }
  return c.p; };
function moveParty(m, rx, ry){
  const g = G(); let p = null, was = null;
  for (const x of g.maps) { const i = x.pins.findIndex(q => q.type === 'party'); if (i >= 0) { if (!p) { p = x.pins[i]; was = x; } x.pins.splice(i, 1); } }
  /* where the banner stood, and who was in the party then: the 3D map's fog of war clears there for them (js/map3d.js) */
  if (p && was && (was.id !== m.id || Math.hypot((p.rx - rx) * was.w, (p.ry - ry) * was.h) > 12)) {
    const s = g.groups.filter(x => x.party).flatMap(x => x.seats || []);
    if (s.length) p.tr = [...(p.tr || []), {m:was.id, x:+(+p.rx).toFixed(4), y:+(+p.ry).toFixed(4), s}].slice(-300);
  }
  p = Object.assign(p || {id:'party', type:'party', label:'Your party', note:''}, {rx, ry, vis:true});
  m.pins.push(p);
}
function mapBox(v){ const cv = v.root.querySelector('[data-mapcv]'); return cv ? {cv, w:cv.clientWidth, h:cv.clientHeight} : null; }
/* any map, whatever its shape: zooming out stops at the whole map in view (centred), and it opens filling the screen,
   or for a long, thin map (a wide one on a phone) a little bigger than the whole map so it isn't a thin strip */
function kMin(v){ const m = curMap(v), b = mapBox(v); return Math.min(b.w / m.w, b.h / m.h); }
function kOpen(v){ const m = curMap(v), b = mapBox(v); return Math.min(Math.max(b.w / m.w, b.h / m.h) * 1.05, kMin(v) * 2.2); }
const kFit = (m, b) => Math.min(b.w / m.w, b.h / m.h);
/* how far out and in a map zooms: from the whole map in view to 10 times closer */
function kLim(v, m = curMap(v)){ const k0 = kFit(m, mapBox(v)); return [k0, Math.max(k0 * 10, 1.6)]; }
/* keep a view {k, x, y} of map m inside its limits */
function clampView(v, m, T){
  const b = mapBox(v), [lo, hi] = kLim(v, m);
  T.k = clamp(T.k, lo, hi);
  const W = m.w * T.k, H = m.h * T.k;
  T.x = W <= b.w ? (b.w - W) / 2 : clamp(T.x, b.w - W, 0);
  T.y = H <= b.h ? (b.h - H) / 2 : clamp(T.y, b.h - H, 0);
}
function clampT(v){ clampView(v, curMap(v), v.ui.mapT); }
function centerOn(v, rx, ry, k){
  const m = curMap(v), b = mapBox(v); const T = v.ui.mapT = {id:m.id, k:k || v.ui.mapT?.k || kMin(v), x:0, y:0};
  T.x = b.w / 2 - rx * m.w * T.k; T.y = b.h / 2 - ry * m.h * T.k; clampT(v);
}
function applyMap(v){
  const b = mapBox(v); if (!b || !b.w) return;
  if (v.ui.mapT && v.ui.mapT.m3) v.ui.mapT = null;      /* left by the 3D map: the flat map opens afresh */
  const m = curMap(v), g = G(); if (!m || !m.w) return;
  if (!v.ui.mapT || v.ui.mapT.id !== m.id || v.ui.mapT.bw !== b.w || v.ui.mapT.bh !== b.h) {
    const keep = v.ui.mapT && v.ui.mapT.id === m.id;
    /* a map with your location beacon opens on the beacon */
    const loc = keep ? null : N.myLoc(isGM(v) ? 'gm' : v.role, v.ui.ch), bk = loc && N.LOCB.find(k => loc[k] && loc[k].m === m.id);
    /* on desktop a map opens fully zoomed out, the whole map in view (Jack, 2026-11-06); a phone opens it filling the
       screen and closer in on your beacon or party */
    const desk = v.dev !== 'phone';
    if (keep) clampT(v);
    else if (desk) centerOn(v, .5, .5, kMin(v));
    else if (bk) centerOn(v, loc[bk].rx, loc[bk].ry, kOpen(v) * 1.5);
    else if (g.party.map === m.id) centerOn(v, g.party.rx, g.party.ry, kOpen(v) * 1.5);
    else centerOn(v, .5, .5, kOpen(v));
    v.ui.mapT.bw = b.w; v.ui.mapT.bh = b.h;
  }
  clampT(v);
  const st = b.cv.querySelector('.mapst'), T = v.ui.mapT;
  b.cv.classList.toggle('moving', !!(v._mapG || v._mapWheel));
  st.style.transform = `translate(${T.x}px,${T.y}px) scale(${T.k})`;
  /* pins and beacons keep their size on screen. Set on each one (not as a --k variable on the map, which restyled every
     element inside every pin on every frame) */
  /* first time this map shows in this style: make its copy with the colours painted in (js/mappic.js), so the big
     picture needs no CSS filter, which on a phone took a full-size extra copy in memory and crashed the page */
  const im = st.querySelector('img');
  if (im && im._bk !== m.src && !im.classList.contains('baked')) { im._bk = m.src; const f = getComputedStyle(im).filter; N.mapBake(m.src, v.style + '/' + v.theme, f, im); }
  if (st._k !== T.k) { st._k = T.k; const s = `scale(${1 / T.k})`; for (const el of st.querySelectorAll('.pin,.beacon')) el.style.transform = s; }
}
/* smooth zooming: a pinch or wheel sends many moves per frame. Each one used to restyle every pin and redraw the whole
   map picture (with its colour filter) at the new size, so phones managed only a few frames a second. Now moves only
   change the numbers and the map is drawn once per frame. (It also made the picture and pins GPU layers while moving; that
   made iPhones run out of memory and reload the page, so it was taken out on 2026-11-06, see .mapcv.moving in app.css.) */
function mapFrame(v){
  if (v._mapRaf) return;
  v._mapRaf = requestAnimationFrame(() => { v._mapRaf = 0; applyMap(v); });
}
function mapStill(v){
  if (v._mapRaf) { cancelAnimationFrame(v._mapRaf); v._mapRaf = 0; }
  applyMap(v);
}
function zoomAt(v, f, px, py){
  const T = v.ui.mapT; if (!T) return;
  const k1 = T.k, [lo, hi] = kLim(v); T.k = clamp(T.k * f, lo, hi); const r = T.k / k1;
  T.x = px - (px - T.x) * r; T.y = py - (py - T.y) * r; mapFrame(v);
}
function mapWheel(v, f, px, py){
  clearTimeout(v._mapWheel); v._mapWheel = setTimeout(() => { v._mapWheel = 0; mapStill(v); }, 200);
  zoomAt(v, f, px, py);
}
/* one gesture at a time. A finger whose "up" never arrives (iPhone drops it when the map is redrawn under the finger,
   e.g. by live sync) used to stay in the list for good, so the next one-finger drag was read as a pinch against
   that ghost finger and zoomed. A new first finger (isPrimary) now always starts a fresh gesture. */
function mapDown(v, e){
  let g = v._mapG;
  if (e.isPrimary || !g) { if (g) g.end(); g = null; }
  if (g) { g.pts.set(e.pointerId, {x:e.clientX, y:e.clientY}); g.pinch = null; return; }
  const pts = new Map([[e.pointerId, {x:e.clientX, y:e.clientY}]]);
  const cvr = () => v.root.querySelector('[data-mapcv]').getBoundingClientRect();
  let moved = 0, last = {x:e.clientX, y:e.clientY};
  const move = ev => {
    if (!pts.has(ev.pointerId)) return;
    pts.set(ev.pointerId, {x:ev.clientX, y:ev.clientY});
    const T = v.ui.mapT; if (!T) return;
    if (pts.size >= 2) {
      const [a, b] = [...pts.values()], dist = Math.hypot(a.x - b.x, a.y - b.y), mid = {x:(a.x + b.x)/2, y:(a.y + b.y)/2};
      const p = g.pinch;
      if (p && p.d > 0) { const r = cvr(); zoomAt(v, dist / p.d, mid.x - r.left, mid.y - r.top); T.x += mid.x - p.mx; T.y += mid.y - p.my; mapFrame(v); }
      g.pinch = {d:dist, mx:mid.x, my:mid.y}; moved += 10; return;
    }
    g.pinch = null;
    const dx = ev.clientX - last.x, dy = ev.clientY - last.y; last = {x:ev.clientX, y:ev.clientY};
    moved += Math.abs(dx) + Math.abs(dy);
    T.x += dx; T.y += dy; mapFrame(v);
  };
  const end = () => {
    window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
    if (v._mapG === g) { v._mapG = null; mapStill(v); }
  };
  const up = ev => {
    if (!pts.delete(ev.pointerId)) return;
    g.pinch = null;
    if (pts.size) { const [q] = [...pts.values()]; last = {x:q.x, y:q.y}; return; }
    end();
    if (moved > 6) { v.suppress = true; setTimeout(() => { v.suppress = false; }, 0); }
  };
  g = v._mapG = {pts, pinch:null, end};
  v.root.querySelector('[data-mapcv]')?.classList.add('moving');
  window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
}
/* a place that opens a map (a country, a city, a neighborhood) goes straight to it; Back returns to the map it was on */
function openMapFrom(v, id){ const cur = curMap(v); if (cur && cur.id !== id) (v.ui.mapBack = v.ui.mapBack || []).push(cur.id); v.ui.mapId = id; }
/* tapping a place: one with a map and a wiki article asks which to open (the place card), one with only a map opens it,
   one with only an article opens that article for players (the GM gets the place card, which keeps Set as scene) */
function pinGo(v, pid, force){
  const m = curMap(v), p = m && m.pins.find(x => x.id === pid), to = p && N.pinTo(m, p), mp = to && G().maps.find(x => x.id === to && seeMap(v, x));
  const wk = !force && p && N.pinWiki(p, isGM(v));
  if (wk && mp) return false;
  if (wk && !isGM(v)) { act(v, 'wiki', {dataset:{v:wk.id}}); return true; }
  if (!mp) return false;
  openMapFrom(v, mp.id); Object.assign(v.ui, {pinSel:null, mapT:null, mapType:'all', pop:null}); render(v); return true;
}
/* ---- the 3D map (js/map3d.js) ----
   The map its view is over becomes the open map, without moving the view: its name on the picker, Back to the maps above
   it, the GM's Edit map */
N.map3dOpen = (v, id) => {
  const cur = curMap(v); if (cur && cur.id === id && !cur.__fl) return;
  Object.assign(v.ui, {mapId:id, mapBack:N.map3dUps(v, id), mapT:{id, m3:1}}); if (v.ui.mapFl) delete v.ui.mapFl[id];
};
/* a tap on a name there is a tap on that place's pin, on the map the pin belongs to: its own map or article opens, or its
   card. No pin (open map) closes the card. true: the 3D view stays where it is; false: it flies to the name */
N.map3dTap = (v, mid, pid) => {
  const ui = v.ui;
  if (!pid) { if (!ui.pinSel) return false; ui.pinSel = null; render(v); return true; }
  const m = G().maps.find(x => x.id === mid && seeMap(v, x)), p = m && (m.pins || []).find(x => x.id === pid && (isGM(v) || x.vis)); if (!p) return false;
  N.map3dOpen(v, m.id);
  if (pinGo(v, pid)) return true;
  ui.pinSel = ui.pinSel === pid ? null : pid; render(v); return false;
};
function addPinAt(v, e){
  const m = curMap(v), T = v.ui.mapT, cv = v.root.querySelector('[data-mapcv]').getBoundingClientRect();
  const rx = ((e.clientX - cv.left) - T.x) / T.k / m.w, ry = ((e.clientY - cv.top) - T.y) / T.k / m.h;
  const p = {id:uid('pin'), type:'note', label:'New place', note:'', rx, ry, vis:false, ...(m.__fl ? {fl:m.__fl.id} : {})};
  m.pins.push(p); v.ui.pinSel = p.id; v.ui.addPin = false;
  renderAll();
  setTimeout(() => { const f = v.root.querySelector(`#pinl-${v.id}`); if (f) { f.focus(); f.select(); } }, 30);
}
N.curMap = curMap;
const curWheel = v => { const L = G().wheels || []; return L.find(x => x.id === v.ui.whSel) || L[0] || null; };
window.addEventListener('resize', () => { clearTimeout(window._mr); window._mr = setTimeout(() => views.forEach(v => { hsArrows(v.root); if (v.ui.tab === 'map' || paneShows(v, 'map')) applyMap(v); }), 120); });

/* ---------------- popovers ---------------- */
function openPop(v, type, el){
  const r = el.getBoundingClientRect(), R = v.root.getBoundingClientRect();
  const W = v.root.offsetWidth, H = v.root.offsetHeight;
  const x = clamp(r.left - R.left, 8, Math.max(8, W - 330));
  const top = r.top - R.top, bot = r.bottom - R.top;
  v.ui.pop = top > H / 2 ? {type, x, y:H - top + 8, up:true} : {type, x, y:bot + 8};
}

/* ---------------- pictures ---------------- */
/* portraits and scene pictures are shared with players, so they are stored as visible */
/* every upload opens the framing editor first; the picture is kept whole and its frame rides on its name (core.js) */
function pickFramed(v, kind, cb){ N.pickImage((img, file) => N.frameEdit(v, {url:img.src, kind, save:'Use this picture', onSave:f => cb(img, f, file)})); }
/* Adjust: reframe a picture that is already in place */
function reframe(v, kind, src, cb){ const url = N.faceUrl(src); if (url) N.frameEdit(v, {url, kind, frame:N.picFrame(src), onSave:f => cb(N.withFrame(src, f))}); }
const samePic = (a, b) => N.picBase(a) === N.picBase(b);
function uploadFace(v, cb){ pickFramed(v, 'face', (img, f) => { cb(N.withFrame(N.storeImg(N.shrink(img, 720, 300000), true), f)); render(v); }); }
/* every background the GM uploads is kept on the GM screen shelf until it is deleted */
/* a player's own picture lives on their card (players can't save pictures elsewhere), so it is kept small */
function myFace(v, c, p){ c.portrait = p; v.ui.sheet = null; toast(v, p ? 'Picture changed.' : 'Picture removed.'); renderAll(); N.syncNow && N.syncNow(); }
/* a Meta picture: the person out of character. A player's sits on their card (the one thing they may write), the GM's on game/meta */
function metaPic(v, p){
  const g = G();
  if (isGM(v)) g.gmPic = p || null; else { const c = N.charOf(v.role); if (!c) return; if (p) c.mpic = p; else delete c.mpic; }
  toast(v, p ? 'Meta picture saved.' : 'Meta picture removed.'); renderAll(); N.syncNow && N.syncNow();
}
/* a background still on a scene, a fight or a saved scene draft keeps its picture when it leaves the shelf */
function picInUse(src){
  const g = G(), same = x => x && samePic(x, src);
  return g.msgs.some(m => m.kind === 'scene' && same(m.scene?.art)) || Object.values(N.allFights()).some(f => same(f?.bg))
    || (g.sdrafts || []).some(d => same(d.art)) || (g.recent || []).some(r => same(r.art))
    || g.msgs.some(m => m.kind === 'pic' && same(m.pic?.u)) || g.maps.some(mp => (mp.pins || []).some(p => same(p.art)));
}
function keepPic(src, o){ const p = {id:uid('pic'), src, ...(o || {})}; G().pics = [p, ...G().pics]; return p; }
/* the GM's picture library (Jack): many pictures picked at once, each kept whole and named after its file (camera and
   ChatGPT names like "IMG_2041" or "ChatGPT Image Nov 27" are left blank to name later). Framing can be set later */
const PL_MAX = 40;
const plName = f => { const n = String(f.name || '').replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
  return /^(chatgpt|dall|img|image|photo|screenshot|screen shot|pxl|dsc|mvimg|whatsapp|unnamed|download|generated)\b/i.test(n) || /^[\d\s-]+$/.test(n) ? '' : n.slice(0, 40); };
const readImg = f => new Promise(res => { const rd = new FileReader(); rd.onload = () => { const img = new Image(); img.onload = () => res(img); img.onerror = () => res(null); img.src = rd.result; }; rd.onerror = () => res(null); rd.readAsDataURL(f); });
function uploadMany(v, dir, done){
  N.pickFiles('image/*', true, async fs => {
    const take = fs.filter(f => !f.type || f.type.startsWith('image/')).slice(0, PL_MAX), got = []; let bad = 0;
    if (!take.length) { toast(v, 'Those files aren’t pictures.'); return; }
    if (take.length > 1) toast(v, `Adding ${take.length} pictures…`);
    for (const f of take) {
      const img = await readImg(f); if (!img || !img.naturalWidth) { bad++; continue; }
      const src = N.storeImg(N.shrink(img, 1600, 700000), true), name = plName(f);
      got.push({id:uid('pic'), src, ...(name ? {name} : {}), ...(dir ? {dir} : {}), w:img.naturalWidth, h:img.naturalHeight});
    }
    const g = G(); g.pics = [...got, ...g.pics];
    const more = fs.length - take.length;
    toast(v, `${got.length ? `Added ${got.length} picture${got.length === 1 ? '' : 's'}${dir ? ` to ${(N.plDir(dir) || {}).name || 'the folder'}` : ''}.` : 'No pictures were added.'}${bad ? ` ${bad} couldn’t be read.` : ''}${more > 0 ? ` Only ${PL_MAX} go in at once, so add the other ${more} next.` : ''}`);
    if (done) done(got);
    renderAll();
  });
}
N.plDir = id => (G().picDirs || []).find(d => d.id === id);
/* a library picture sent into the open chat: the message points at the stored picture (players may read it), so it
   costs nothing to send again. Typed text in the chat box goes with it as a caption when it was sent from the chat */
function plSend(v, p, cap){
  const g = G(), ui = v.ui, ch = ui.ch; if (!ch || hushed(v, ch)) return false;
  const m = {kind:'pic', ch, by:v.role, text:cap ? (ui.draft || '').trim() : '', pic:{u:N.picBase(p.src), ...(p.w && p.h ? {w:p.w, h:p.h} : {})}};
  if (cap && ui.reply && g.msgs.some(x => x.id === ui.reply && x.ch === ch)) m.re = ui.reply;
  push(m); if (cap) { ui.draft = ''; ui.reply = null; } ui.stick = true;
  return true;
}
function uploadPicture(v, cb){ pickFramed(v, 'bg', (img, f) => { const src = N.withFrame(N.storeImg(N.shrink(img, 1600, 700000), true), f); keepPic(src); cb(src); render(v); }); }
/* a reframed background changes everywhere it is in use right now */
function reframePic(v, src){ reframe(v, 'bg', src, nu => {
  const g = G(); g.pics.forEach(p => { if (samePic(p.src, src)) p.src = nu; }); g.recent.forEach(r => { if (r.art && samePic(r.art, src)) r.art = nu; });
  if (g.combat.bg && samePic(g.combat.bg, src)) g.combat.bg = nu;
  if (v.ui.sd?.art && samePic(v.ui.sd.art, src)) v.ui.sd.art = nu;
  toast(v, 'Framing saved.'); renderAll();
}); }

/* ---------------- actions ---------------- */
/* the fight on screen is the one in the open chat; picks made in another chat's fight don't carry over */
function focusFight(v){
  const was = G().fch; N.focusFight(v.ui.ch);
  if (G().fch !== was) Object.assign(v.ui, {tokSel:null, targeting:null, placing:null, zoneSel:null});
}
function act(v, a, el, e){
  focusFight(v); if (N.testSnap) N.testSnap();
  const g = G(), ui = v.ui, d = el.dataset, val = d.v, cb = g.combat, gm = isGM(v);
  const close = () => { ui.sheet = null; ui.pop = null; };
  if (gm && ['cbNext','tokTurn','tokRemove','tokOut','ordSave','ordNotice'].includes(a)) {
    const wait = N.awaitingFightRoll(cb);
    if (wait) {
      ui.sheet = 'askRoll'; ui.sheetArg = wait.id;
      toast(v, 'Finish or cancel the requested roll first.'); render(v); return;
    }
  }
  /* anything tapped in the phone's chat drawer closes it */
  if (ui.shelf && a !== 'shelf' && a !== 'shFold') ui.shelf = false;
  /* the 3D fight's GM tools pop-up closes once one of them is used */
  if (ui.f3xPane === 'tools' && a !== 'f3xPane') ui.f3xPane = null;
  switch (a) {
  /* account */
  case 'signIn': N.signIn(); return;
  case 'signOut': N.signOut(); return;
  /* navigation */
  /* players always land on the default map when they come to the Maps tab (the GM keeps the map they were on) */
  case 'tab': close(); if (val === 'map' && ui.tab !== 'map' && !gm) { const dm = N.defMap(false); if (dm) Object.assign(ui, {mapId:dm.id, mapBack:[], mapDir:null, pinSel:null, mapT:null, mapType:'all'}); } /* the GM page works only in roleplay chats or GM notes: coming from a Meta-only chat it switches to one, and puts the chat back on the way out */
    if (gm && val === 'gm' && ui.tab !== 'gm' && !N.gmWorkChans().includes(ui.ch)) { const to = N.gmWorkChans()[0]; ui.gmBack = {from:ui.ch, to}; ui.ch = to; }
    else if (val !== 'gm' && ui.gmBack) { if (ui.ch === ui.gmBack.to) ui.ch = ui.gmBack.from; ui.gmBack = null; }
    ui.tab = val; if (val === 'cast') ui.castSel = null; if (val === 'hero') { ui.charSel = null; ui.heroInv = false; ui.heroStats = null; } if (val === 'world' && v.dev === 'phone') { ui.wikiSel = null; ui.wikiPrev = []; } if (val === 'news') newsTab(v); break;
  case 'heroInv': ui.heroInv = !!val; break;
  case 'sk0': ui.sk0 = {...(ui.sk0 || {}), [val]:!(ui.sk0 || {})[val]}; break;
  /* the Equipment doll: tap a box to see what is there, again to close it */
  case 'dollSel': ui.dollSel = {...(ui.dollSel || {}), [d.c]:(ui.dollSel || {})[d.c] === val ? '' : val}; break;
  case 'invCat': ui.invOpen = {...(ui.invOpen || {}), [val]:!(ui.invOpen || {})[val]}; break;
  /* Jake 2026-12-02: the inventory's filters: a kind, or the player's own (c.ifl). Only the card's player or the GM changes them */
  case 'invF': ui.invF = {...(ui.invF || {}), [d.c]:val}; ui.iflEd = null; ui.iflArm = null; break;
  case 'iflNew': case 'iflSave': case 'iflEd': case 'iflTog': case 'iflDel': case 'iflDelGo': {
    const c = G().chars[d.c]; if (!c || !(gm || c.player === v.role)) return;
    const fl = Array.isArray(c.ifl) ? c.ifl : [];
    if (a === 'iflNew') { ui.iflEd = {c:c.id, nw:true}; render(v); setTimeout(() => v.root.querySelector(`#ifl-${c.id}-${v.id}`)?.focus(), 30); return; }
    if (a === 'iflEd') { ui.iflEd = val ? {c:c.id, f:val} : null; ui.iflArm = null; break; }
    if (a === 'iflSave') { const n = (v.root.querySelector(`#ifl-${c.id}-${v.id}`)?.value || '').trim().replace(/\s+/g, ' ').slice(0, 30); if (!n) { toast(v, 'Give the filter a name first.'); return; }
      if (fl.some(x => x.n.toLowerCase() === n.toLowerCase())) { toast(v, `There’s already a filter called ${n}.`); return; }
      const id = uid('f'); c.ifl = [...fl, {id, n, k:[]}]; ui.invF = {...(ui.invF || {}), [c.id]:'f:' + id}; ui.iflEd = {c:c.id, f:id}; renderAll(); return; }
    const x = fl.find(y => y.id === (a === 'iflTog' ? (ui.iflEd || {}).f : val)); if (!x) return;
    if (a === 'iflTog') { const k = N.pvKey(val); x.k = x.k.includes(k) ? x.k.filter(y => y !== k) : [...x.k, k]; c.ifl = [...fl]; renderAll(); return; }
    if (a === 'iflDel') { ui.iflArm = x.id; break; }
    if (a === 'iflDelGo') { c.ifl = fl.filter(y => y !== x); if (!c.ifl.length) delete c.ifl; ui.iflArm = null; ui.iflEd = null; ui.invF = {...(ui.invF || {}), [c.id]:''}; toast(v, `Filter ${x.n} deleted.`, () => { c.ifl = [...(c.ifl || []), x]; renderAll(); }); renderAll(); return; }
    return; }
  /* the 3D character maker, its own page (maker/, built from the character maker preview, 2026-12-03); My character's Figure button */
  case 'makerOpen': { /* the character's saved look goes with it, so the maker opens on it (maker: look_save.py) */
    /* the GM's 3D figure for an NPC (2026-12-15): it opens on the NPC's own, else on the one the 3D fights make for it
       (js/figauto.js), and Save puts it on the NPC card as look3d (js/sync.js takeNpcLook) */
    if (gm && String(val).startsWith('npc:')) { const n = g.npcs.find(x => x.id === val.slice(4)); if (!n) return;
      const look = n.look3d || (N.fig3dAuto && N.fig3dAuto(n, null, n.id)) || null;
      N.makerFrame({cid:'npc:' + n.id, name:n.name || '', look}); return; }
    const c = (val && G().chars[val]) || N.charOf(v.role);
    N.makerFrame(c ? {cid:c.id, name:c.short || c.name || '', look:c.look3d || null} : null); return; }
  /* the 3D fight areas, their own page (fight/, built from the fight areas preview, 2026-12-03); GM tools > 3D fight areas */
  /* the 3D fight areas open in the light of this chat's scene: its time of day rides along, and the page's Time row can still change it */
  case 'fightAreas': { const sc = g.scenes[ui.ch === 'gm' ? 'table' : ui.ch], tod = sc && N.todOf(sc.tod) ? sc.tod : ''; location.href = 'fight/?' + (tod ? 'tod=' + encodeURIComponent(tod) + '&' : '') + N.gfxQuery(N.GFX_FIGHT); return; }
  /* the toy figure maker test (js/figures.js): one player account, and the GM for NPC cards and fighters (val npc:<id> / tok:<id>) */
  case 'figOpen': close(); if (N.figOk && N.figOk()) { ui.figs = true; N.figOpen(v, val); } break;
  /* a random look for a fighter in the fight being set up (js/figures.js) */
  case 'figRand': if (gm && N.figRand) N.figRand(val); return;
  case 'statEd': if (gm) ui.statEd = !ui.statEd; break;
  /* ---------------- Level Up (Jake, 2026-11-15) ---------------- */
  case 'lvgPc': if (gm) (ui.lvg = ui.lvg || {k:'major'}).c = val; break;
  case 'lvgK': if (gm) (ui.lvg = ui.lvg || {}).k = val; break;
  case 'lvgGo': { const lg = ui.lvg, c = gm && lg && g.chars[lg.c]; if (!c) break;
    const [lab, n] = N.LVL[lg.k] || N.LVL.major;
    if (c.lvl) { c.lvl.pts += n; c.lvl.st = 'open'; } else c.lvl = {k:lg.k, pts:n, picks:[], st:'open'};
    sys(`${N.gmName()} gave ${c.short || c.name} a ${lab}: ${n} points to spend. Open Character and tap Level up to spend them.`, 'dm-' + c.player);
    ui.sheet = null; ui.lvg = null; toast(v, `${c.short || c.name} got a ${lab.toLowerCase()}.`); renderAll(); return; }
  case 'lvOpt': if (val === 'ref') { ui.lv = {t:'ref'}; lvAdd(v, {}); return; } ui.lv = ui.lv?.t === val ? null : {t:val}; break;
  case 'lvK': if (ui.lv) { ui.lv.k = d.k; ui.lv.oth = ''; } break;
  case 'lvI': if (ui.lv) ui.lv.i = +d.v; break;
  case 'lvAdd': lvAdd(v, d); return;
  case 'lvDel': { const c = g.chars[ui.sheetArg], lv = c && c.lvl; if (!lv || lv.st === 'sent') break; lv.picks.splice(+val, 1); lvReplay(c); renderAll(); return; }
  case 'lvSend': { const c = g.chars[ui.sheetArg], lv = c && c.lvl; if (!lv || lv.st === 'sent') break;
    if (lv.pts - N.lvlSpent(lv) > 0) { toast(v, 'Spend all your points first.'); break; }
    const bad = N.pyrCheck(c.skills, N.lvlResult(c, lv.picks).skills);
    if (bad) { ui.alertBox = {title:'Your skills break the Pyramid rule', body:`With these picks you’d have ${bad.text} From +2 up, a level can’t have more skills than the level below it. Change your picks so it fits.`, btns:[['Fix my picks', 'alertClose', 'primary']]}; break; }
    lv.st = 'sent'; delete lv.back; delete lv.noted; ui.lv = null; ui.sheet = null;
    sys(`${c.short || c.name} sent their level up to ${N.gmName()}: ${lv.picks.map(p => N.lvlLine(c, p)).join(', ')}.`, 'dm-' + c.player);
    toast(v, `Sent to ${N.gmName()}.`); renderAll(); if (isGM(v)) N.lvlNotes(); return; }
  case 'lvBackGo': { const c = gm && g.chars[ui.sheetArg], lv = c && c.lvl; if (!lv) break;
    lv.st = 'open'; delete lv.noted; lv.back = (ui.lvBack || '').trim() || 'Have another look at your picks.'; ui.lvBack = ''; ui.sheet = null;
    sys(`${N.gmName()} sent ${c.short || c.name}’s level up back: ${lv.back}`, 'dm-' + c.player); toast(v, 'Sent back.'); renderAll(); return; }
  case 'lvCancel': { const c = gm && g.chars[ui.sheetArg]; if (!c || !c.lvl) break; delete c.lvl; ui.sheet = null; sys(`${N.gmName()} cancelled ${c.short || c.name}’s level up.`, 'dm-' + c.player); toast(v, `${c.short || c.name}’s level up was cancelled.`); renderAll(); return; }
  case 'lvApprove': { const c = gm && g.chars[ui.sheetArg], lv = c && c.lvl; if (!lv) break;
    const r = N.lvlResult(c, lv.picks), lines = lv.picks.map(p => N.lvlLine(c, p));
    c.skills = r.skills; c.disc = r.disc; c.stunts = r.stunts; c.refresh = r.refresh;
    const sv = N.stressVals, pv = [...sv(c.skills.Strength || 0), ...(c.gearBox || [])], mv = sv(c.skills.Will || 0);
    c.stress = {phys:pv.map((x, i) => !!c.stress?.phys?.[i]), ment:mv.map((x, i) => !!c.stress?.ment?.[i])}; c.stressV = {phys:pv, ment:mv};
    delete c.lvl; ui.sheet = null;
    sys(`${N.gmName()} approved ${c.short || c.name}’s level up: ${lines.join(', ')}.`, 'dm-' + c.player);
    toast(v, 'Level up approved and on the card.'); renderAll(); return; }
  case 'alertClose': ui.alertBox = null; break;
  case 'pyrOverride': if (gm) { ui.alertBox = null; ui.pyrOk = true; if (ui.sheet === 'npcNew') saveNpc(v); else savePc(v); } return;
  case 'sadj': { const c = g.chars[d.c]; if (!gm || !c) break; if (+d.d < 0 && +d.n <= 0) break;
    const a2 = c.sadj = c.sadj || {}; a2[d.k] = (+a2[d.k] || 0) + (+d.d); if (!a2[d.k]) delete a2[d.k]; if (!Object.keys(a2).length) delete c.sadj; renderAll(); return; }
  /* places and NPCs by name: d.k pc|pt|pn|np, d.v the name, d.d how much (a remove passes minus the whole count) */
  case 'sadjN': case 'sadjAdd': { const c = g.chars[d.c]; if (!gm || !c || !['pc', 'pt', 'pn', 'np', 'pp'].includes(d.k)) break;
    let name = val, dd = +d.d;
    if (a === 'sadjAdd') { const inp = v.root.querySelector(`#sadd-${d.k}-${v.id}`); name = (inp?.value || '').trim().slice(0, 80); dd = 1;
      if (!name) { toast(v, 'Type a name first.'); break; }
      /* a name already on the list (any capitals) gets one more instead of a second entry */
      const cur = N.charStats(c), map = d.k === 'np' ? cur.npcs : d.k === 'pp' ? cur.pcs : cur.places[d.k[1]]; name = [...map.keys()].find(n => n.toLowerCase() === name.toLowerCase()) || name; }
    if (!name || !dd) break;
    const a2 = c.sadj = c.sadj || {}, m2 = a2[d.k] = a2[d.k] || {}; m2[name] = (+m2[name] || 0) + dd;
    if (!m2[name]) delete m2[name]; if (!Object.keys(m2).length) delete a2[d.k]; if (!Object.keys(a2).length) delete c.sadj;
    renderAll(); return; }
  case 'sadjReset': { const c = g.chars[d.c]; if (!gm || !c || !c.sadj) break; const old = c.sadj; delete c.sadj; toast(v, 'Fixes undone.', () => { c.sadj = old; }); renderAll(); return; }
  case 'heroStats': ui.heroStats = val || null; if (!val) ui.statEd = false; v.root.querySelector('[data-sk=hero],[data-sk=herostats]')?.scrollTo?.(0, 0); break;
  /* the chat already open in the other column: just make that column the active one */
  case 'ch': ui.drawerOpen = false;
    if (N.splitOn(v) && ui.s2.ch === val) { close(); ui.tab = 'chat'; N.splitSwap(v); ui.side = ui.side === 'R' ? 'L' : 'R'; break; }
    close(); ui.tab = 'chat'; ui.ch = val; ui.historyAt = null; ui.stick = true; focusFight(v); if (v.dev === 'phone' && N.fightAvail(v)) ui.fightPane = 'chat'; break;
  case 'shelf': ui.shelf = !ui.shelf; ui.pop = null; break;
  case 'mode': if (val === 'cb') { ui.fightOpen = true; ui.fightPane = 'fight'; } else { ui.fightOpen = false; ui.fightPane = 'chat'; ui.tokSel = null; ui.targeting = null; ui.stick = true; } break;
  case 'railFold': ui[d.v] = !ui[d.v]; try { localStorage.setItem('norne-' + d.v.toLowerCase(), ui[d.v] ? '1' : '0'); } catch(e) {} break;
  case 'shFold': { const f = N.shFolds(); f.has(val) ? f.delete(val) : f.add(val); try { localStorage.setItem('norne-shfold', JSON.stringify([...f])); } catch(e) {} break; }
  case 'shelfDt': if (N.chatDrawer(v)) { ui.drawerOpen = !ui.drawerOpen; break; } ui.shelfOff = !ui.shelfOff; ui.shelfSplit = false; try { localStorage.setItem('norne-shelfoff', ui.shelfOff ? '1' : '0'); } catch(e) {} break;
  case 'recentFold': ui.recentOff = !ui.recentOff; try { localStorage.setItem('norne-recent', ui.recentOff ? '0' : '1'); } catch(e) {} break;
  /* desktop side panels: show another page in the top (0) or bottom (1) panel; the page the other panel shows swaps over.
     Remembered on this device, roleplay and combat each their own */
  case 'sidePane': ui.sidePane = val === '1'; ui.pop = null; if (!ui.sidePane) ui.stick = true; break;
  /* (its own name: 'pane' is the phone's Roleplay | Combat switch further down, and a second case with the same name never ran) */
  case 'panePick': { close(); const mode = v._paneMode || 'rp', [i, id] = [+val[0], val.slice(2)], keys = N.PANE_KEYS[mode], picks = N.panePicks(v, mode);
    if (picks[1 - i] === id) picks[1 - i] = picks[i]; picks[i] = id;
    keys.forEach((k, j) => { ui[k] = picks[j]; try { localStorage.setItem('norne-' + k.toLowerCase(), picks[j]); } catch(e) {} });
    if (i === 1 && ui.recentOff) { ui.recentOff = false; try { localStorage.setItem('norne-recent', '1'); } catch(e) {} }
    if (id === 'map' && !gm && !ui.mapId) { const dm = N.defMap(false); if (dm) Object.assign(ui, {mapId:dm.id, mapBack:[], mapDir:null, pinSel:null, mapT:null, mapType:'all'}); }
    break; }
  case 'rail': ui.rail = !v.root.querySelector('.page .rail'); try { localStorage.setItem('norne-rail', ui.rail ? '1' : '0'); } catch(e) {} break;
  case 'sheet': ui.pop = null; ui.invBack = null; ui.mgPanel = null; openSheet(v, val, d); if (val === 'search') { render(v); const f = v.root.querySelector(`#cq-${v.id}`); if (f) { f.focus({preventScroll:true}); f.select(); } return; } break;
  case 'pn': N.pn.act(v, el); return;
  case 'sa': N.sa.act(v, el); return;
  case 'mu': N.mu.act(v, el); return;
  case 'dn': N.dn.act(v, el); return;
  case 'tl': N.tl.act(v, el); return;
  case 'oh': N.oh.act(v, el); return;
  case 'mg': N.mg.act(v, el); return;
  case 'closeSheet': if (ui.sheet === 'scenePics') { ui.sheet = 'scene'; break; } if (!askTell(v)) { ui.sheet = null; ui.tellAsk = null; } break;
  /* the GM's answer to "Send notifications?" after revealing something */
  case 'tellTog': { const it = ui.tellAsk?.items[+val]; if (it) it.on = !it.on; break; }
  case 'tellGo': case 'tellSkip': {
    const t = ui.tellAsk; ui.tellAsk = null; ui.sheet = null; if (!t) break;
    const go = a === 'tellGo' ? t.items.filter(it => it.on && it.ok) : [];
    for (const it of go) sys(it.text, it.to === '*' ? 'table' : 'dm-' + it.to);
    toast(v, go.length ? `Sent a note to ${go.some(it => it.to === '*') ? 'Everyone' : N.namesOf(go.map(it => it.to))}.` : 'Saved. Nobody got a note.');
    renderAll(); return;
  }
  case 'closePop': ui.pop = null; break;
  case 'pop': if (ui.pop && ui.pop.type === val) ui.pop = null; else { if (val === 'maps') ui.mapDir = N.mapDirOf(curMap(v)); if (val === 'chars') ui.charQ = ''; if (val === 'linkf' || val === 'wlAdd') ui.linkQ = ''; openPop(v, val, el);
    if (val === 'wlAdd') ui.pop.card = d.c;
    /* the emoji button over a form remembers which box to fill: the last one typed in there, else its first text box (Insert link too) */
    if (val === 'emof' || val === 'linkf') { const box = el.closest('.sheet, .page') || v.root, last = v._fld && box.querySelector('#' + CSS.escape(v._fld)); const f = last || box.querySelector('textarea[id], input.inp[id]:not([type]), input.inp[id][type=text]');
      /* where the caret was: the box is drawn again before the emoji is picked, which would lose it */
      ui.pop.fld = f?.id; ui.pop.sel = f && last ? [f.selectionStart ?? f.value.length, f.selectionEnd ?? f.value.length] : f ? [f.value.length, f.value.length] : null; } if (val === 'emo' && ui.emoTab === 'gif' && !ui.gifRes?.length && g.gifKey) gifSearch(v); } break;
  case 'toast': toast(v, val); break;
  case 'appReload': location.reload(); return;
  case 'appWipe': N.wipeDevice(); return;
  case 'appLater': N.updReady = false; N.updSeen = N.updNew; renderAll(); return;
  /* a one-time note for the GM about the fog of war (Jack 2026-12-17), once per device */
  case 'newFog': try { localStorage.setItem('norne-new-fog', '1'); } catch(e) {} if (val === 'go') { ui.tab = 'map'; ui.pop = null; ui.sheet = null; } renderAll(); return;
  case 'undo': if (ui.toast && ui.toast.undo) { ui.toast.undo(); ui.toast = null; renderAll(); return; } break;
  case 'notify': N.toggleNotify(v); return;
  case 'theme': v.theme = val; try { localStorage.setItem('norne-theme', val); } catch(e) {} if (N.onTheme) N.onTheme(v); break;
  case 'fz': v.fz = N.fzOk(val); try { localStorage.setItem('norne-fz', v.fz); } catch(e) {} break;
  case 'todTint': v.tod = val === 'on'; try { localStorage.setItem('norne-tod', v.tod ? '1' : '0'); } catch(e) {} break;
  /* the GM moves the scene's time of day on (or clears it): the scene's own message changes, like an edit, so nobody is pinged */
  case 'todSet': { if (!gm) break; const ch = ui.ch === 'gm' ? 'table' : ui.ch, cur = g.scenes[ch], m = cur && g.msgs.find(x => x.id === cur.msg && x.kind === 'scene'); if (!m || !m.scene) { ui.sheet = null; break; }
    const sc = {...m.scene}; if (val && N.todOf(val)) sc.tod = val; else delete sc.tod;
    m.scene = sc; N.invalidateScenes(); ui.sheet = null;
    toast(v, sc.tod ? `Time of day: ${N.todName(sc.tod)}.` : 'Time of day cleared.'); renderAll(); return; }
  case 'profSec': ui.profSec = val; break;
  /* Settings > Graphics (js/gfx.js): a level, or one lever (which starts Custom from the level in use). Every screen on this
     device follows; the 3D map, the fight board's figures and the 3D fight areas pick the change up on their next draw */
  case 'gfx': N.gfxSet(val); ui.mapT = null; renderAll(); return;
  case 'gfxLever': N.gfxLever(el.dataset.k, val); ui.mapT = null; renderAll(); return;
  case 'gfxOpen': ui.gfxOpen = !N.gfxOpenNow(v); break;
  case 'pal': v.pal = val; try { localStorage.setItem('norne-pal', val); } catch(e) {} break;
  case 'style': v.style = N.styleOk(val); try { localStorage.setItem('norne-style', v.style); } catch(e) {}
    /* Jake's tour: the first time he picks Black & White, on a phone and on a computer each. Finishing or skipping it ends it for good there */
    if (N.nlLook(v) && !N.nlOn(v) && N.nlTourOk() && !N.nl.tourDone(v)) { ui.tourStep = 0; openSheet(v, 'nlTour', {}); }
    break;
  /* chat */
  case 'sceneMin': { const flip = () => { ui.sceneMin = !ui.sceneMin; ui.sceneBig = !ui.sceneBig; };
    flip(); break; }
  /* the new layout (Jack only for now) */
  /* the layout picker. The new layout has no GM tab */
  case 'lay': v.lay = val === 'new' ? 'new' : 'classic'; try { localStorage.setItem('norne-lay', v.lay); } catch(e) {} if (N.nlOn(v) && ui.tab === 'gm') ui.tab = 'chat';
    break;
  case 'nlTip': N.nl.tipDone(v, val); break;
  case 'tipKeep': if (!N.nl.tipKeepOk()) break; try { if (val === 'on') localStorage.setItem('norne-tipkeep', '1'); else localStorage.removeItem('norne-tipkeep'); } catch(e) {} v.tips = null; break;
  case 'nlTour': { const n = N.nl.tourSteps(v).length;
    if (val === 'end' || (val === 'next' && (ui.tourStep || 0) >= n - 1)) { N.nl.tourEnd(v); close(); break; }
    ui.tourStep = clamp((ui.tourStep || 0) + (val === 'back' ? -1 : 1), 0, n - 1); break; }
  case 'nlSide': N.nl.setSide(v, el.dataset.k === '2' ? 2 : 1, val); ui.pop = null; break;
  case 'nlTwo': ui.nlTwo = !N.nl.two(v); ui.nlMore2 = false; try { localStorage.setItem('norne-nltwo', ui.nlTwo ? '1' : '0'); } catch(e) {} break;
  case 'nlSideOff': ui.nlSideOff = !ui.nlSideOff; try { localStorage.setItem('norne-nlsideoff', ui.nlSideOff ? '1' : '0'); } catch(e) {} break;
  case 'nlSub': ui.actSub = val || null; ui.actQ = ''; break;
  case 'nlParty': ui.nlParty = ui.nlParty === val ? null : val; break;
  case 'nlMore': if (el.dataset.k === '2') ui.nlMore2 = !ui.nlMore2; else ui.nlMore = !ui.nlMore; break;
  /* a row of the Actions menu: close the menu, then do what the old button did */
  case 'nlDo': { close(); ui.actSub = null; ui.actQ = ''; N.nl.used(d.id);
    if (d.go === 'party') { ui.nlSide = 'party'; ui.tab = 'chat'; if (v.dev === 'phone') ui.sidePane = true; else ui.nlSideOff = false; break; }
    const fake = document.createElement('button'); for (const [k, x] of Object.entries(d)) if (k !== 'a' && k !== 'go' && k !== 'id' && k !== 'act') fake.dataset[k] = x;
    if (d.go) fake.dataset.v = d.go; else delete fake.dataset.v;
    if (d.tabto) ui.tab = d.tabto;
    return act(v, d.act, fake, e); }
  /* Jack's GM test mode: a pretend table where nothing is saved. The page reloads into it and out of it */
  case 'dtop': if (!N.dtopOk(v)) break; try { localStorage.setItem('norne-dtop', val === 'on' ? '1' : '0'); } catch(e) {} renderAll(); break;
  case 'map3d': if (!N.map3dOk()) break; N.map3dSet(val === 'on'); ui.mapT = null; break;
  case 'gmTest': if (!N.isJack()) break; try { if (val === 'on') localStorage.setItem('norne-gmtest', '1'); else localStorage.removeItem('norne-gmtest'); } catch(e) {} location.reload(); return;
  case 'latestMsgs':
  case 'sceneLive': { v._jump = null; if (ui.historyAt) { ui.historyAt = null; ui.stick = true; render(v); return; } const ml = v.root.querySelector('.chat > .msgs[data-sk="msgs"]'); if (ml) ml.scrollTo({top:ml.scrollHeight, behavior:'smooth'}); return; }
  case 'fold': ui.folded.set(d.id, !d.f); break;
  case 'send': send(v); return;
  case 'fcSend': fcSend(v, d); return;
  case 'roll': {
    const trial = cb.test && d.who?.startsWith('tok:');
    if (trial && cb.state === 'setup') { toast(v, 'Start the test before rolling.'); return; }
    openRoll(v, {skill:d.skill, who: d.who || (d.c ? 'pc:' + d.c : d.npc ? 'npc:' + d.npc : null), secret:!!d.secret, ctx:trial ? 'cb' : null}); break;
  }
  case 'voiceAll': ui.voiceAll = !ui.voiceAll; return render(v);
  /* a player picking the name or picture their character speaks with (it stays open so they can pick both) */
  case 'pcAs': { const c = N.charOf(v.role); if (!c || !c.built) break; const l = N.pcLooks(c);
    if (d.k === 'n' && l.names.includes(val)) { N.pcAsSet(c, 'n', val); ui.mode = 'rp'; ui.pop = null; setTimeout(() => { const t = myBox(v); t && t.focus(); }, 20); }
    else if (d.k === 'p' && l.pics[+val]) { N.pcAsSet(c, 'p', l.pics[+val]); ui.mode = 'rp'; }
    renderAll(); return; }
  case 'voice': { ui.voiceQ = ''; ui.voiceAll = false;
    if (d.go && ui.ch === 'gm') ui.ch = 'table';
    if (val === '__ooc') ui.mode = 'ooc';
    else if (val === '__me') ui.mode = 'rp';
    else if (val === '__flip') ui.mode = ui.mode === 'ooc' ? 'rp' : 'ooc';
    else { ui.mode = 'rp'; ui.voice = val; }
    ui.pop = null;
    if (d.go) { ui.sheet = null; ui.tab = 'chat'; if (d.go === 'side') { ui.tokSel = null; if (v.dev === 'phone') ui.fightPane = 'chat'; } toast(v, `Speaking as ${val}`); setTimeout(() => { const t = myBox(v); t && t.focus(); }, 20); }
    if (ui.sheet === 'gm') ui.sheet = null;
    break;
  }
  case 'newVoice': ui.pop = null; openSheet(v, 'npcNew', {from:'voice'}); break;
  case 'invoke': if (!N.rollEditable(v, g.msgs.find(m => m.id === d.id))) return;
    ui.sheet = 'invoke'; ui.sheetArg = d.id; ui.invBy = null; ui.invName = ''; ui.invFree = false; break;
  case 'invFree': if (gm) ui.invFree = d.v === '1'; break;
  case 'invMod': invMod(v, +d.d, d.k); return;
  case 'shifts': ui.pop = null; ui.sheet = 'shifts'; ui.sheetArg = d.id; ui.shDraft = null; break;
  case 'shAdj': { const was = shiftOf(v); ui.shDraft = clamp((ui.shDraft ?? was) + (+d.d), -6, 6); break; }
  case 'shApply': shApply(v); return;
  case 'invBy': ui.invBy = val; break;
  /* add a situation aspect from the invoke sheet, then come back to it */
  case 'invAsp': ui.invBack = ui.sheetArg; ui.sheet = 'cbAspect'; break;
  case 'invBoost': { const back = ui.sheetArg; openSheet(v, 'cbBoost'); ui.invBack = back; break; }
  case 'doInvoke': doInvoke(v, +d.i, d.how === 'reroll'); return;
  case 'readNews': case 'herald': { close(); ui.tab = 'news'; ui.newsEdit = null; const i = g.news.issues.find(x => x.id === d.id); if (i) openIssue(v, i); else newsTab(v); break; }
  case 'newsSel': { const i = g.news.issues.find(x => x.id === val); if (i) openIssue(v, i); const r = v.root.querySelector('[data-sk="nr"]'); if (r) r.scrollTop = 0; break; }
  case 'newsPaper': {
    ui.newsEdit = null;
    if (v.dev === 'phone') { ui.paper = val; ui.newsSel = null; break; }
    if (ui.paper === val) { ui.paper = null; ui.newsSel = null; break; }
    const p = N.papers().find(x => x.name === val); if (!p) break;
    const s = g.news.seen[v.role] || [];
    openIssue(v, p.issues.find(i => !s.includes(i.id)) || p.issues[p.issues.length - 1]); break;
  }
  case 'nBack': if (ui.newsEdit) ui.newsEdit = null; else if (ui.newsSel) ui.newsSel = null; else ui.paper = null; break;
  case 'writeNews': {
    close(); ui.tab = 'news';
    const ps = N.papers(), p = ps.find(x => x.name === (d.v || ui.paper)) || ps[0];
    dropDraftPics(ui.newsEdit);
    ui.newsEdit = Object.assign(blankIssue(), p ? nextIssue(p) : {});
    break;
  }
  /* a published issue opens in the same form; saving changes it in place */
  case 'newsEditIssue': { const i = g.news.issues.find(x => x.id === val); if (!gm || !i) break; close(); ui.tab = 'news';
    ui.newsEdit = Object.assign(blankIssue(), JSON.parse(JSON.stringify({paper:i.paper || '', no:String(i.no || ''), date:i.date || '', price:i.price || '', headline:i.headline || '', sub:i.sub || '', lead:i.lead || '', limg:i.limg || '', lcap:i.lcap || '', secs:!!i.secs,
      stories:(i.stories || []).map(st => ({title:st.title || '', body:st.body || '', img:st.img || '', cap:st.cap || '', ...(i.secs ? {sec:N.NSECS.some(x => x[0] === st.sec) ? st.sec : 'loc'} : {})})), notices:(i.notices || []).join('\n')})), {edit:i.id});
    const r = v.root.querySelector('[data-sk="nr"]'); if (r) r.scrollTop = 0; break; }
  case 'ndStoryAdd': { const ne = ui.newsEdit, st = {title:'', body:'', img:'', cap:''};
    /* Jake: new editions put their articles in International, National or Local news; the article joins the end of its section */
    if (ne.secs) { st.sec = N.NSECS.some(x => x[0] === d.s) ? d.s : 'loc'; let at = -1; ne.stories.forEach((x, i) => { if (x.sec === st.sec) at = i; });
      if (at < 0) ne.stories.push(st); else ne.stories.splice(at + 1, 0, st); } else ne.stories.push(st);
    break; }
  case 'ndStoryDel': { const [st] = ui.newsEdit.stories.splice(+d.n, 1); if (st?.img) dropDraftPic(ui.newsEdit, st.img); break; }
  /* pictures start as GM only; publishing shares them with whoever can read the issue */
  case 'ndImgAdd': { const n = +d.n; pickFramed(v, 'wiki', (img, f) => { const ne = ui.newsEdit; if (!ne) return; const src = N.withFrame(N.storeImg(N.shrink(img, 1400, 600000), false), f);
    if (n < 0) ne.limg = src; else if (ne.stories[n]) ne.stories[n].img = src; render(v); }); return; }
  case 'ndImgFrame': { const ne = ui.newsEdit, n = +d.n, src = n < 0 ? ne.limg : ne.stories[n]?.img; if (src) reframe(v, 'wiki', src, nu => { if (n < 0) ne.limg = nu; else ne.stories[n].img = nu; render(v); }); return; }
  case 'ndImgDel': { const ne = ui.newsEdit, n = +d.n; if (n < 0) { dropDraftPic(ne, ne.limg); ne.limg = ''; ne.lcap = ''; } else if (ne.stories[n]) { dropDraftPic(ne, ne.stories[n].img); ne.stories[n].img = ''; ne.stories[n].cap = ''; } break; }
  case 'ndPaper': { const p = N.papers().find(x => x.name === val); if (p) Object.assign(ui.newsEdit, nextIssue(p)); break; }
  case 'newsCancel': dropDraftPics(ui.newsEdit); ui.newsEdit = null; break;
  /* Jake: news drafts. A new edition can be kept as a draft (GM-only, gm/misc ndrafts) and opened again later from the News page */
  case 'ndSave': { const n = ui.newsEdit; if (!gm || !n || n.edit) break;
    const body = ndBody(n), x = N.draftIssue(body);
    if (!x.headline && !x.sub && !x.lead.trim() && !x.stories.length && !x.notices.length && !x.limg) { toast(v, 'Write something first.'); break; }
    const L = g.ndrafts || (g.ndrafts = []), old = n.ndraft && L.find(y => y.id === n.ndraft);
    if (old) { const was = ndPics(old); old.d = body; old.t = N.now(); was.forEach(src => dropDraftPic(n, src)); }
    else L.push({id:uid('nd'), t:N.now(), d:body});
    ui.newsEdit = null; toast(v, old ? 'Draft updated.' : 'Saved as a draft.'); renderAll(); return; }
  case 'ndOpen': { const x = (g.ndrafts || []).find(y => y.id === val); if (!gm || !x) break; close(); ui.tab = 'news';
    if (ui.newsEdit?.ndraft !== x.id) dropDraftPics(ui.newsEdit);
    ui.newsEdit = Object.assign(blankIssue(), JSON.parse(JSON.stringify(x.d)), {ndraft:x.id});
    const r = v.root.querySelector('[data-sk="nr"]'); if (r) r.scrollTop = 0; break; }
  case 'ndDel': { const L = g.ndrafts || [], i = L.findIndex(y => y.id === val); if (!gm || i < 0) break;
    const [x] = L.splice(i, 1), open = ui.newsEdit?.ndraft === x.id; if (open) ui.newsEdit.ndraft = null;
    /* its pictures go once the undo has passed, unless the draft came back or is still open in the form */
    setTimeout(() => { if (!(g.ndrafts || []).includes(x) && !(open && ui.newsEdit)) ndPics(x).forEach(src => dropDraftPic({}, src)); }, 5600);
    toast(v, 'Draft deleted.', () => { (g.ndrafts || (g.ndrafts = [])).splice(i, 0, x); N.renderAll(); }); renderAll(); return; }
  case 'newsPub': {
    const n = ui.newsEdit; if (!n.headline.trim()) { toast(v, 'Add a headline first.'); break; }
    if (n.edit) {
      const i = g.news.issues.find(x => x.id === n.edit); if (!i) { ui.newsEdit = null; break; }
      const nu = N.draftIssue(n), gone = N.newsPics(i).filter(a => !N.newsPics(nu).some(b => samePic(a, b)));
      for (const k of ['limg', 'lcap']) delete i[k];
      Object.assign(i, nu, {ed:N.now()}); gone.forEach(N.dropImg);
      g.news.issues.sort((a, b) => (+a.no || 0) - (+b.no || 0));
      ui.newsEdit = null; ui.paper = N.paperName(i); ui.newsSel = i.id; toast(v, 'Saved. Readers see the new version.'); renderAll(); return;
    }
    const issue = Object.assign({id:uid('ed'), t:N.now()}, N.draftIssue(n));
    if (n.see?.length) issue.see = [...n.see];
    g.news.issues.push(issue); (g.news.seen.gm = g.news.seen.gm || []).push(issue.id);
    /* published from a draft: the draft is used up */
    if (n.ndraft) { const L = g.ndrafts || [], k = L.findIndex(y => y.id === n.ndraft); if (k >= 0) { const [x] = L.splice(k, 1); ndPics(x).filter(a => !N.newsPics(issue).some(b => samePic(a, b))).forEach(src => dropDraftPic({}, src)); } }
    const to = N.audOf(issue, 'news');
    /* who has had the "issue delivered" note: later edits or reader changes never ping them again */
    issue.told = N.audSeats(issue, 'news');
    for (const ch of to === '*' ? ['table'] : to.map(s => 'dm-' + s)) push({ch, kind:'news', by:'gm', text:issue.headline, nid:issue.id});
    ui.newsEdit = null; ui.paper = N.paperName(issue); ui.newsSel = issue.id; toast(v, to === '*' ? 'Published. Everyone got a note in chat.' : `Published for ${N.audLabel(issue, 'news').replace(/^Only /, '')}. They got a note.`); renderAll(); return;
  }
  case 'ndAud': { const cur = N.audOf(ui.newsEdit, 'news'); if (Array.isArray(cur) && cur.length === 1 && cur[0] === val) { toast(v, 'Someone has to read it. Tick another player (or Everyone) first, then untick this one.'); break; } N.audSet(ui.newsEdit, 'news', val); break; }
  case 'newsAud': {
    const i = g.news.issues.find(x => x.id === ui.sheetArg); if (!i) break;
    /* only a reader who has never had this issue gets a note; ticking someone off and on again, or
       switching between readers and Everyone, never sends the same issue twice */
    /* an edition can't be for nobody: unticking its last reader made it everyone's (and pinged every other player) */
    { const cur = N.audOf(i, 'news'); if (Array.isArray(cur) && cur.length === 1 && cur[0] === val) { toast(v, 'Someone has to read it. Tick another player (or Everyone) first, then untick this one.'); break; } }
    const told = new Set(i.told || N.audSeats(i, 'news')); N.audSet(i, 'news', val);
    const added = N.audSeats(i, 'news').filter(s => !told.has(s));
    for (const s of added) { push({ch:'dm-' + s, kind:'news', by:'gm', text:i.headline, nid:i.id}); told.add(s); }
    i.told = [...told].sort((a, b) => a.slice(1) - b.slice(1));
    renderAll(); return;
  }
  /* a message's menu: reactions and reply for everyone, edit and delete for the GM */
  case 'msgMenu': { const w = v.root.querySelector(`[data-mid="${CSS.escape(val)}"]`); if (ui.pop?.mid === val) ui.pop = null; else if (w) { openPop(v, 'msg', d.lp ? (w.querySelector('.m,.narr,.resm,.roll') || w) : el); ui.pop.mid = val; } break; }
  case 'emoMore': if (ui.pop) ui.pop.all = !ui.pop.all; break;
  case 'emoTab': ui.emoTab = val; if (val === 'gif' && !ui.gifRes && g.gifKey) gifSearch(v); break;
  /* group chats: the GM makes, renames, fills and deletes them */
  case 'dmSet': {
    if (!gm || !g.P[val]) break; const on = !N.dmOn(val); N.setDm(val, on);
    if (on) sys(`${N.gmName()} opened this private chat. Only the two of you can read it.`, 'dm-' + val);
    else if (ui.ch === 'dm-' + val) ui.ch = 'table';
    toast(v, on ? `Private chat with ${g.P[val].name} is open.` : `Private chat with ${g.P[val].name} is closed. Its messages are kept.`); renderAll(); return;
  }
  case 'grpNew': if (!gm) break; openSheet(v, 'grpEdit', {party:d.party === '1'}); break;
  case 'grpEdit': if (!gm) break; openSheet(v, 'grpEdit', {v:val}); break;
  case 'gdParty': ui.gd.party = val === '1'; break;
  /* Jake: the GM pauses a party's chat; its players can read but not send until the GM lets them talk again */
  case 'ndayGo': { const d = ui.nday, ch = ui.ch; if (!gm || !d || !N.grpOf(ch) || N.metaOnly(ch)) break;
    const day = d.u ? {u:true} : {w:clamp(d.w, 0, 6), d:clamp(d.d, 1, 31), m:clamp(d.m, 0, 11), y:String(d.y || '').trim()};
    const a = push({ch, kind:'rp', by:'gm', as:'Narrator', text:N.dayLine(day), day});
    /* the calendar's today in this chat follows (World > Calendar) */
    if (!day.u) g.calDates = {...g.calDates, [ch]:{...day, t:a.t}};
    push({ch, kind:'meta', by:'gm', text:N.NEXT_DAY_META, t:a.t + 1});
    const done = nextDayRefresh(d, ch);
    /* Jake 2026-12-03: a scene still running in this chat moves to the new day (its When), like the GM editing it by hand */
    const sc = g.scenes[ch] && g.msgs.find(x => x.id === g.scenes[ch].msg && x.kind === 'scene' && x.scene), sy = day.u ? null : (String(day.y || '').trim() || !g.calYear ? day : {...day, y:g.calYear});
    if (sc) { sc.scene = {...sc.scene, date:sy ? N.dayLine(sy) : ''}; N.invalidateScenes(); }
    ui.nday = null; ui.sheet = null; ui.stick = true; toast(v, `Next day posted.${sc ? ' The scene’s date moved to the new day.' : ''}${done ? ' ' + done : ''}`); renderAll(); return; }
  case 'grpPause': { const gr = gm && N.grpOf('grp-' + val); if (!gr) break; const on = !gr.paused;
    /* resuming an archived chat brings it back to the chat list too: only a paused chat stays archived */
    N.saveGroup(on ? {...gr, paused:true} : (({paused, archived, ...x}) => x)(gr), null);
    sys(on ? `${N.gmName()} paused this chat. Players can read but not send until it’s resumed.` : `${N.gmName()} resumed the chat. Everyone can talk again.`, 'grp-' + gr.id);
    toast(v, on ? 'Chat paused. Players can’t send messages.' : gr.archived ? 'Chat resumed and back in the chat list.' : 'Chat resumed.'); renderAll(); return; }
  /* Jake: the GM archives a paused roleplay group chat (not a party or a Meta-only one). It stays readable from
     "Archived chats" at the bottom of the chat list, for the GM and its players, and can be brought back any time */
  case 'grpArchive': { const gr = gm && N.grpOf('grp-' + val); if (!gr || !N.canArchive('grp-' + gr.id)) break;
    if (!gr.archived && !gr.paused) { toast(v, 'Pause the chat first. Only a paused chat can be archived.'); break; }
    const on = !gr.archived;
    N.saveGroup(on ? {...gr, archived:true} : (({archived, ...x}) => x)(gr), null);
    if (on) ui.shArch = true;
    toast(v, on ? `${gr.name} is archived. Find it under Archived chats at the bottom of the chat list.` : `${gr.name} is back in the chat list. It is still paused.`); renderAll(); return; }
  case 'shArch': ui.shArch = !ui.shArch; break;
  case 'gdMeta': ui.gd.meta = val === '1'; break;
  case 'gdHist': ui.gd.hist = val === 'b' ? 'back' : val === '1'; break;
  /* a group chat's picture in the chat list: small and kept in the group's own document, like a Meta picture */
  case 'gdPic': if (!gm) break; pickFramed(v, 'face', (img, f) => { if (ui.gd) { ui.gd.pic = N.withFrame(N.shrink(img, 360, 60000), f); render(v); } }); return;
  case 'gdPicFrame': if (gm && ui.gd?.pic) reframe(v, 'face', ui.gd.pic, nu => { if (ui.gd) { ui.gd.pic = nu; render(v); } }); return;
  case 'gdPicNone': ui.gd.pic = null; break;
  case 'gdSeat': { const ss = ui.gd.seats, i = ss.indexOf(val); if (i < 0) ss.push(val); else ss.splice(i, 1); break; }
  case 'gdSave': {
    const d = ui.gd, name = d.name.trim(); if (!gm || !name || !d.seats.length) break;
    const old = d.id && g.groups.find(x => x.id === d.id), seats = N.seats().filter(s => d.seats.includes(s));
    const gr = {id:d.id || uid('g'), name, seats, t:old?.t || N.now(), ...(d.party ? {party:true} : {}), ...(d.meta ? {meta:true} : {}), ...(old?.paused ? {paused:true} : {}), ...(old?.archived && !d.party && !d.meta ? {archived:true} : {}), ...(d.pic ? {pic:d.pic} : {})};
    /* a player is in one party at a time: putting them in this one takes them out of any other. A party whose
       players all come along (a Solo party) stays as their group chat with all its history, so the 1-on-1
       roleplay with the GM is never lost; from a bigger party only the players who move leave. */
    const added = old ? seats.filter(s => !old.seats.includes(s)) : [], hist = N.gdHistOf(d, added);
    /* the new party is saved first, with its players' cards in the same save (N.saveGroup), and only then do the old
       parties let go of them: a save cut off halfway leaves a card in two places, never in none */
    const others = gr.party ? g.groups.filter(x => x.party && x.id !== gr.id && x.seats.some(s => seats.includes(s))) : [];
    N.saveGroup(gr, old ? old.seats : null, hist);
    for (const o of others) {
      const was = [...o.seats], left = o.seats.filter(s => !seats.includes(s));
      if (left.length) { N.saveGroup({...o, seats:left}, was); continue; }
      const {party, ...chat} = o; N.saveGroup(chat, was);
      sys(`${N.namesOf(was)} joined the party ${name}. This chat stays open as a group chat.`, 'grp-' + o.id);
    }
    if (!old) sys(`${N.gmName()} made this group chat for ${N.namesOf(seats)}.`, 'grp-' + gr.id);
    else if (added.length) sys(`${N.gmName()} added ${N.namesOf(added)} to ${gr.party ? 'the party' : 'the chat'}${hist === 'back' ? '. They see what they read here before, the scene and what is said from here on' : hist ? '' : '. They see only what is said from here on'}.`, 'grp-' + gr.id);
    if (!old ? gr.meta : !!old.meta !== !!gr.meta) sys(gr.meta ? `${N.gmName()} made this chat Meta only: everyone shows as themselves, no characters and no fights.` : `${N.gmName()} turned Meta only off: characters can speak here again.`, 'grp-' + gr.id);
    close(); ui.tab = 'chat'; ui.ch = 'grp-' + gr.id; ui.shelf = false; toast(v, old ? 'Saved.' : `Made ${name}. Only ${N.namesOf(seats)} and you can read it.`); renderAll(); return;
  }
  /* several characters per player: the GM adds or removes seats, the player switches (a reload, like signing in as someone else) */
  case 'seatAdd': { if (!gm) break; const m = N.MEMBERS.find(x => x.uid === val);
    N.addSeat(val).then(s => { if (s) toast(v, `${m?.name || 'They'} got another character (seat ${s.slice(1)}). Fill in its card in Cast.`); render(v); }); break; }
  case 'seatDrop': if (gm) { const id = val, seat = d.s; N.dropSeat(id, seat); toast(v, 'Character taken away. Its card stays in Cast.', () => N.undropSeat(id, seat)); } break;
  case 'seatGo': { const c = g.chars[g.P[val]?.char || 'pc' + String(val).slice(1)], k = c?.built ? c : N.seatCard(val); toast(v, `Switching to ${k?.short || 'your other character'}…`); N.switchSeat(val); return; }
  case 'picSend': if (gm) { ui.pop = null; ui.plDir = ui.plDir || ''; openSheet(v, 'piclib', {v:'chat'}); break; } sendPic(v); return;
  case 'picView': openSheet(v, 'picView', {v:val}); break;
  case 'gifSend': { const r = (ui.gifRes || [])[+d.i]; if (r) sendGif(v, {u:r.u, w:r.w, h:r.h}); return; }
  case 'gifLink': { const u = (ui.gifUrl || '').trim(); if (!N.gifLinkOk(u)) break; ui.gifUrl = ''; sendGif(v, {u}); return; }
  case 'gifKeySave': if (!gm) break; g.gifKey = (ui.gifKeyD ?? g.gifKey ?? '').trim(); ui.gifKeyD = undefined; ui.gifRes = null; toast(v, g.gifKey ? 'GIF search is on.' : 'GIF search is off.'); renderAll(); return;
  case 'react': { const m = g.msgs.find(x => x.id === d.id); if (!m || !val || !N.msgSocial(m)) break;
    const rx = m.rx || (m.rx = {}), l = (rx[v.role] || []).slice(), at = l.indexOf(val);
    if (at >= 0) l.splice(at, 1); else if (l.length < 12) l.push(val);
    if (l.length) rx[v.role] = l; else delete rx[v.role];
    if (!Object.keys(rx).length) delete m.rx;
    ui.pop = null; if (N.saveRx) N.saveRx(m, v.role); renderAll(); return; }
  case 'reply': { const m = g.msgs.find(x => x.id === val); ui.pop = null; if (!m) break; ui.reply = m.id; if (v.dev === 'phone' && N.fightAvail(v)) ui.fightPane = 'chat'; render(v); const ta = myBox(v); if (ta) ta.focus({preventScroll:true}); return; }
  case 'replyOff': ui.reply = null; break;
  case 'moreMsgs': case 'newerMsgs': {
    /* The pages overlap. Hold the adjacent old line in place while paging either way. */
    const box = el.closest('.msgs'), rows = box.querySelectorAll('[data-mid]');
    const edge = a === 'moreMsgs' ? rows[0] : rows[rows.length - 1], y = edge?.getBoundingClientRect().top;
    ui.historyAt = val ? {ch:ui.ch, id:val} : null; v._jump = null; render(v);
    if (edge?.isConnected) box.scrollTop += edge.getBoundingClientRect().top - y;
    else box.scrollTop = a === 'moreMsgs' ? box.scrollHeight : 0;
    downBtn(box); return; }
  case 'cqAll': ui.cqAll = val === '1'; render(v); { const f = v.root.querySelector(`#cq-${v.id}`); if (f && v.dev !== 'phone') f.focus({preventScroll:true}); } return;
  case 'cqGo': {
    /* a search result: open its chat, close the search and land on the message */
    const ch = el.dataset.c; if (!N.channelsFor(v.role).includes(ch)) return;
    ui.ch = ch; ui.historyAt = {ch, id:val, center:true};
    close(); ui.tab = 'chat'; ui.shelf = false; focusFight(v); if (v.dev === 'phone' && N.fightAvail(v)) ui.fightPane = 'chat'; renderAll();
    setTimeout(() => { if (v.ui === ui && ui.ch === ch && ui.historyAt?.id === val) act(v, 'jumpMsg', {dataset:{v:val}}); }, 60); return;
  }
  case 'nearMsg': {
    /* a roll or note in Recent actions: land the chat on what was said closest to when it happened */
    const a = g.msgs.find(m => m.id === val); if (!a) break;
    const said = g.msgs.filter(m => m.ch === a.ch && !N.isAction(m) && !m.fc && !(m.kind === 'scene' && (m.quiet || !m.scene)));
    let best = null; for (const m of said) if (!best || Math.abs(m.t - a.t) < Math.abs(best.t - a.t)) best = m;
    if (!best) { toast(v, 'Nothing was said in this chat around then.'); break; }
    act(v, 'jumpMsg', {dataset:{v:best.id}}); return; }
  case 'jumpMsg': { let w = v.root.querySelector(`.msgs [data-mid="${CSS.escape(val)}"]`);
    /* phones: the side panel is a page of its own, so the chat is not drawn under it. Tapping a roll there goes back to the chat first */
    if (!w && v.dev === 'phone' && ui.sidePane && ui.tab === 'chat') { ui.sidePane = false; render(v); w = v.root.querySelector(`.msgs [data-mid="${CSS.escape(val)}"]`); }
    /* Replies and search both open a bounded page around the requested line. */
    if (!w && g.msgs.some(m => m.id === val && m.ch === ui.ch)) {
      ui.historyAt = {ch:ui.ch, id:val, center:true}; render(v);
      w = v.root.querySelector(`.msgs [data-mid="${CSS.escape(val)}"]`);
    }
    if (!w) { toast(v, 'That message isn’t in this chat any more.'); break; }
    w.scrollIntoView({block:'center', behavior:'smooth'});
    { const ml = w.closest('.msgs'); v._jump = {id:val, ch:ui.ch, t:performance.now()}; if (ml) pastCheck(v, ml); setTimeout(() => { if (v._jump && v._jump.id === val) { v._jump = null; if (ml && ml.isConnected) pastCheck(v, ml); } }, 1500); }
    w.classList.remove('flash'); void w.offsetWidth; w.classList.add('flash'); setTimeout(() => w.classList.remove('flash'), 2400); return; }
  case 'emoIns': { const ta = myBox(v), t = val.startsWith(':') ? val + ' ' : val;
    const a = ta ? ta.selectionStart ?? ui.draft.length : ui.draft.length, b = ta ? ta.selectionEnd ?? a : a;
    ui.draft = ui.draft.slice(0, a) + t + ui.draft.slice(b); ui.pop = null; render(v);
    const f = myBox(v); if (f) { f.focus({preventScroll:true}); f.setSelectionRange(a + t.length, a + t.length); } return; }
  /* the GM's own emoji pictures */
  case 'emoField': { const id = ui.pop?.fld, sel = ui.pop?.sel, t = val.startsWith(':') || val.startsWith('[[') ? val + ' ' : val; ui.pop = null;
    const f = id && v.root.querySelector('#' + CSS.escape(id)); if (!f) { render(v); return; }
    const a = Math.min(sel ? sel[0] : f.value.length, f.value.length), b = Math.min(sel ? sel[1] : a, f.value.length);
    f.value = f.value.slice(0, a) + t + f.value.slice(b);
    /* the form keeps its own copy of each box, so it hears about the change the way it hears typing */
    f.dispatchEvent(new Event('input', {bubbles:true})); f.dispatchEvent(new Event('change', {bubbles:true}));
    render(v);
    const g2 = v.root.querySelector('#' + CSS.escape(id)); if (g2) { g2.focus({preventScroll:true}); try { g2.setSelectionRange(a + t.length, a + t.length); } catch(e) {} } return; }
  case 'emoAdd': if (!gm) break; {
    const named = () => { render(v); setTimeout(() => v.root.querySelector(`#emn-${v.id}`)?.focus(), 30); };
    /* a moving GIF/WebP/PNG is kept exactly as it came (redrawing it would freeze it), so it skips the framer */
    N.pickImage((img, file) => {
      if (N.isAnimated(img.src)) {
        if (img.src.length > 900000) { toast(v, 'That animated emoji is too big. Use one under 650 KB (Discord’s are under 256 KB).'); return; }
        ui.emoNew = {d:img.src, n:N.emoName((file?.name || '').replace(/\.\w+$/, '')) || '', anim:true}; named(); return;
      }
      N.frameEdit(v, {url:img.src, kind:'emoji', save:'Use this picture', onSave:f => { ui.emoNew = {d:N.shrinkEmoji(N.cropToFrame(img, f)), n:''}; named(); }});
    }); return; }
  case 'emoCancel': ui.emoNew = null; break;
  /* Jake 2026-12-03: the GM puts his emoji in the order the emoji button shows them */
  case 'emoOrd': ui.emoOrd = !ui.emoOrd; break;
  case 'emoMove': { if (!gm) break; const i = g.emoji.findIndex(x => x.n === val), j = i + (+d.d || 0); if (i < 0 || j < 0 || j >= g.emoji.length) break;
    [g.emoji[i], g.emoji[j]] = [g.emoji[j], g.emoji[i]]; renderAll(); return; }
  case 'emoSave': { const e = ui.emoNew, n = N.emoName(e?.n); if (!gm || !e || !n || g.emoji.some(x => x.n === n)) break;
    /* animated ones are too big to share one document with the rest, so each goes in the picture store, readable by everyone */
    g.emoji.push({id:n, n, d:e.anim ? N.storeImg(e.d, true) : e.d, ...(e.anim ? {a:1} : {})}); ui.emoNew = null; toast(v, `Added :${n}:. Everyone can use it now.`); renderAll(); return; }
  case 'emoDel': { const at = g.emoji.findIndex(x => x.n === val); if (!gm || at < 0) break; const x = g.emoji.splice(at, 1)[0];
    /* an animated one's picture goes once the undo has passed */
    let undone = false; if (x.a) setTimeout(() => { if (!undone && !g.emoji.some(y => y.d === x.d)) N.dropImg(x.d); }, 9000);
    toast(v, `Removed :${x.n}:.`, () => { undone = true; if (!g.emoji.some(y => y.n === x.n)) g.emoji.splice(at, 0, x); }); renderAll(); return; }
  /* the GM editing or deleting a chat message */
  case 'msgEdit': {
    const m = g.msgs.find(x => x.id === val); ui.pop = null; if (!m || !N.canEdit(v, m)) break;
    const original = messageFields(m);
    ui.med = {id:m.id, original, ...original};
    openSheet(v, 'msgEdit', {v:m.id});
    setTimeout(() => { const f = v.root.querySelector(`#med-${v.id}`); if (f) { f.focus(); f.setSelectionRange(f.value.length, f.value.length); } }, 30); break;
  }
  case 'msgSave': {
    const m = g.msgs.find(x => x.id === ui.med?.id), t = (ui.med?.text || '').trim(); if (!m || !t || !N.canEdit(v, m)) break;
    // Only write what this editor changed. The author or another GM window may
    // have revised the words, voice or appearance while the sheet was open.
    const {original, as, an, ap} = ui.med, now = messageFields(m);
    const newText = t !== original.text.trim() && t !== now.text;
    const newVoice = N.voiceFixable(m) && as !== original.as && as !== now.as;
    const nameEdit = gm && as === 'char' && an !== original.an && an !== now.an;
    const picEdit = gm && as === 'char' && ap !== original.ap && ap !== now.ap;
    if ((newText && now.text !== original.text) ||
        (newVoice && (now.as !== original.as || now.an !== original.an || now.ap !== original.ap)) ||
        (nameEdit && (now.as !== original.as || now.an !== original.an)) ||
        (picEdit && (now.as !== original.as || now.ap !== original.ap))) {
      toast(v, 'This message changed elsewhere. Copy your edit and reopen it to compare.'); break;
    }
    if (newText) { m.text = t; m.ed = 1; }
    /* a null is written to the saved message (so the old speaker goes) and dropped again when it comes back */
    if (newVoice) {
      /* a player can't take a picture off their own line (the rules let them change only its words and voice) */
      if (as === 'meta') { m.kind = 'meta'; m.as = null; if (m.pt && gm) m.pt = null; }
      else if (m.by === 'gm') { const n = N.npcByName(as) || N.extraByName(m.ch, as); m.kind = 'rp'; m.as = as; m.pt = as !== 'Narrator' && (N.npcByName(as) ? N.npcFace(as, m.ch) : n?.portrait) || null; }
      else { m.kind = 'rp'; m.as = N.charVoiceName(m.by); }
      m.ed = 1;
    }
    /* the GM changing which of a PC's names and pictures a line went out with */
    let newLook = false;
    if (gm && m.by !== 'gm' && m.kind === 'rp' && !N.metaRp(m)) { const c = N.charOf(m.by), l = N.pcLooks(c);
      if (nameEdit && an && l.names.includes(an)) { m.as = an; newLook = true; }
      if (picEdit && ap && l.pics.includes(ap)) { const pt = ap === c.portrait ? null : ap; if ((m.pt || null) !== pt) { if (pt) m.pt = pt; else delete m.pt; newLook = true; } }
      if (newLook) m.ed = 1; }
    ui.sheet = null; ui.med = null; toast(v, (newVoice || newLook) && !newText ? (newLook && !newVoice ? 'Name and picture changed.' : 'Voice changed.') : 'Message edited.'); renderAll(); return;
  }
  case 'medAs': if (ui.med) ui.med.as = val; break;
  case 'medLook': if (ui.med) { if (d.k === 'n') ui.med.an = val; else { const m = g.msgs.find(x => x.id === ui.med.id), p = N.pcLooks(N.charOf(m?.by)).pics[+val]; if (p) ui.med.ap = p; } } break;

  case 'msgDelGo': {
    const m = g.msgs.find(x => x.id === val); ui.sheet = null; if (!m || !N.canDel(v, m)) break;
    N.delMsg(m.id);
    toast(v, 'Message deleted.', () => { if (!g.msgs.some(x => x.id === m.id)) { g.msgs.push(m); g.msgs.sort((a,b) => a.t - b.t || (a.id < b.id ? -1 : 1)); N.invalidateScenes(); } });
    renderAll(); return;
  }
  /* the GM wiping a whole chat's history: pick, warning + tick, type the name, then gone for good */
  case 'wipePick': if (gm && ui.wipe && !ui.wipe.drop && ui.wipe.step === 1) { releaseArchive(ui.wipe); ui.wipe.report = ''; ui.wipe.busy = false; ui.wipe.ch = val; ui.wipe.ok = false; ui.wipe.typed = ''; } break;
  case 'wipeStep': if (gm && ui.wipe && ui.wipe.ch && !ui.wipe.busy) {
    if (+val === 3) {
      const w = ui.wipe;
      if (w.step !== 2 || !w.ok || (w.url && !w.requested)) break;
      if (w.drop && !N.msgCountOf(w.ch) && !w.lines) w.lines = [];
      if (!archiveCurrent(w)) break;
    }
    ui.wipe.step = +val; if (+val < 3) ui.wipe.typed = ''; if (+val === 3) setTimeout(() => { const f = v.root.querySelector(`#wipe-${v.id}`); f && f.focus(); }, 30); } break;
  case 'wipeOk': if (gm && ui.wipe?.step === 2 && !ui.wipe.busy && ((ui.wipe.url && ui.wipe.requested) || (ui.wipe.drop && !N.msgCountOf(ui.wipe.ch)))) ui.wipe.ok = !ui.wipe.ok; break;
  case 'wipeExp': { const w = ui.wipe; if (!gm || !w?.ch || w.busy) break; v._archive = w; prepareArchive(v, w); return; }
  case 'wipeGo': {
    const w = ui.wipe;
    if (!gm || ui.sheet !== 'wipe' || !w?.ok || (w.url && !w.requested) || w.step !== 3 || !N.wipeMatch(w) || !archiveCurrent(w)) break;
    const name = N.chName(w.ch, 'gm');
    if (w.drop) {
      if (w.ch !== 'grp-' + w.drop || !N.dropGroup(w.drop, w.lines)) break;
      close(); ui.wipe = null; ui.composers.delete(w.ch);
      if (ui.ch === w.ch) ui.ch = 'table';
      toast(v, `${name} deleted.`); renderAll(); return;
    }
    const n = N.wipeChat(w.ch, w.lines);
    if (!n) break;
    ui.sheet = null; ui.wipe = null;
    if (w.ch !== 'gm') sys(`${N.gmName()} wiped this chat’s history.`, w.ch);
    toast(v, `Wiped ${name}: ${n} message${n === 1 ? '' : 's'} deleted for good.`); renderAll(); return;
  }
  case 'newsDelGo': {
    const at = g.news.issues.findIndex(x => x.id === val), i = g.news.issues[at]; if (!i) break;
    g.news.issues.splice(at, 1); ui.sheet = null; if (ui.newsSel === val) ui.newsSel = null;
    toast(v, `Deleted No. ${i.no}.`, () => g.news.issues.splice(at, 0, i)); renderAll(); return;
  }
  /* GM screen */
  case 'applyScene': { const r = g.recent.find(x => x.id === val); if (!r) break; setScene(v, ui.ch === 'gm' ? 'table' : ui.ch, {title:r.title, where:r.where, art:r.art, place:r.place, aspects:[]}, true); if (ui.sheet === 'gm') ui.sheet = null; renderAll(); return; }
  case 'saspAdd': { if (!gm) break; const o = conOwner(d); if (!o) break; o.sasp = [...(o.sasp || []), '']; renderAll(); setTimeout(() => v.root.querySelector(`#sasp-${o.sasp.length - 1}-${o.id}-${v.id}`)?.focus(), 30); return; }
  case 'saspDel': { if (!gm) break; const o = conOwner(d); if (!o || !o.sasp) break; const [x] = o.sasp.splice(+d.x, 1), f = N.aspFree(o, x); if (!o.sasp.length) delete o.sasp; N.aspFreeTidy(o); renderAll(); if (x && x.trim()) toast(v, `Removed ${x.trim()}.`, () => { o.sasp = o.sasp || []; o.sasp.splice(+d.x, 0, x); if (f) N.setAspFree(o, x, f); renderAll(); }); return; }
  /* Jake 2026-11-29: the GM adds free invokes to a situation aspect or a consequence on a card: each tap one more, back to none after the most */
  case 'aspFree': { if (!gm) break; const o = conOwner(d), t = d.k != null ? (o?.cons || {})[d.k] : (o?.sasp || [])[+d.x]; if (!o || !t) break;
    const n = (N.aspFree(o, t) + 1) % (N.AFREE_MAX + 1); N.setAspFree(o, t, n); renderAll(); return; }
  /* Jake: Attempt to heal / start recovery / prevent worsening: the roll window opens as an Overcome with Strength,
     the difficulty taken from the one set on that consequence for its state */
  case 'conRoll': { if (!gm) break; const o = conOwner(d); if (!o) break; const st = N.conSt(o, d.k); if (!N.CON_ROLL[st]) break;
    if (d.t && cb.test && cb.state === 'setup') { toast(v, 'Start the test before rolling.'); return; }
    const t = d.t && N.tokById(d.t), pcId = d.c || (t?.kind === 'pc' && t.ref);
    const sl = N.consSlots(o.skills || {}).find(x => x.k === d.k), who = pcId ? 'pc:' + pcId : d.n ? 'npc:' + d.n : 'tok:' + d.t;
    /* Jake 2026-11-29: these rolls are the GM's business: they go to GM notes (the Secret switch can still send one to the chat) */
    openRoll(v, {who, skill:'Strength', action:'overcome', secret:true, con:true, opp:N.conDf(o, d.k, st), heal:{...(d.c ? {c:d.c} : d.n ? {n:d.n} : {t:d.t, ...(cb.test ? {trial:cb.id} : {})}), k:d.k, v:(o.cons || {})[d.k], st, who:o.short || o.name || N.tokName(o) || 'They'}, why:`${N.CON_ROLL[st]} · ${(o.cons || {})[d.k]}${sl ? ` (${sl.l.toLowerCase()} consequence)` : ''}`}); break; }
  case 'conDf': { if (!gm) break; const o = conOwner(d); if (!o) break; const st = N.conSt(o, d.k); if (!N.CON_DF[st]) break; N.setConDf(o, d.k, st, N.conDf(o, d.k, st) + (+d.d || 0)); renderAll(); return; }
  /* Jake 2026-11-29: the GM marks a filled consequence as Physical or Mental harm (tap again to unmark) */
  case 'conKind': { if (!gm) break; const o = conOwner(d); if (!o) break; N.setConKind(o, d.k, N.conKind(o, d.k) === val ? '' : val); renderAll(); return; }
  /* more than one slot fits a consequence that heals down or worsens: the GM picks it */
  case 'conPick': { if (!gm) break; const m = g.msgs.find(x => x.id === d.id), h = m && m.roll && m.roll.heal; if (!h) break; const o = conOwner(h);
    if (!o || !N.healPick(o, h, val)) { toast(v, 'That slot isn’t free any more.'); break; } ui.sheet = null; ui.conPick = null; toast(v, N.healLine(m.roll)); renderAll(); return; }
  case 'conSt': { if (!gm) break; const o = conOwner(d); if (!o) break; N.setConSt(o, d.k, val); renderAll(); return; }
  case 'stress': { const c = g.chars[d.c], on = c.stress[d.k][+d.i] = !c.stress[d.k][+d.i];
    /* a box the GM ticks by hand goes in the open chat's actions, so the table can see what happened */
    sys(`${N.gmName()} ${on ? 'checked' : 'cleared'} ${c.short}’s ${c.stressV[d.k][+d.i]}-point ${d.k === 'phys' ? 'physical' : 'mental'} stress box.`, ui.ch === 'gm' ? 'table' : ui.ch).act = 'stress';
    renderAll(); return; }
  case 'fp': { const c = g.chars[d.c], before = c.fp; c.fp = clamp(c.fp + (+d.d), 0, 10); if (c.fp !== before) N.purseNote(c, 'fp', before); renderAll(); return; }
  case 'gmFor': ui.ch = val; break;
  case 'mapEditGo': close(); ui.tab = 'map'; ui.mapEdit = true; ui.addPin = false; break;
  case 'castNpcs': close(); ui.tab = 'cast'; ui.castSeg = 'npcs'; ui.castSel = null; break;
  /* map */
  case 'mapBack': { const b = ui.mapBack || [], top = b[b.length - 1]; const to = b.pop(); if (!to) break; ui.mapId = to; ui.pinSel = null; ui.mapT = null; ui.mapType = 'all'; break; }
  /* on the 3D map every map lies inside the ones above it, so Back leads out through them wherever the pick came from */
  case 'mapGo': ui.mapBack = N.map3dOn && N.map3dOn() ? N.map3dUps(v, val) : []; ui.mapId = val; ui.pop = null; ui.pinSel = null; ui.mapT = null; ui.mapType = 'all'; break;
  case 'mapEdit': ui.mapEdit = !ui.mapEdit; ui.addPin = false; ui.fow = null; break;
  /* map folders: open one in the maps dropdown, make, rename, move or delete one (GM) */
  case 'mapDirGo': ui.mapDir = N.dirById(val) ? val : null; break;
  case 'mdOpen': { const dir = N.dirById(val); ui.pop = null; ui.md = dir ? {id:dir.id, name:dir.name, in:N.dirById(dir.in) ? dir.in : ''} : {id:null, name:'', in:d.in || '', map:d.map || ''}; ui.sheet = 'mapDir'; ui.sheetArg = null; break; }
  case 'mdSave': {
    const md = ui.md, name = (md?.name || '').trim(); if (!name) break;
    g.mapDirs = g.mapDirs || [];
    let dir = md.id && N.dirById(md.id);
    if (!dir) { dir = {id:uid('dir'), name, in:null}; g.mapDirs.push(dir); }
    dir.name = name; dir.in = md.in && md.in !== dir.id && !N.dirTree(dir.id).includes(md.in) ? md.in : null;
    const m = md.map && g.maps.find(x => x.id === md.map);
    if (m) { m.dir = dir.id; ui.md = null; ui.sheet = 'mapSet'; ui.sheetArg = m.id; }
    else { ui.md = null; ui.sheet = null; ui.mapDir = dir.id; openPop(v, 'maps', v.root.querySelector('.mapsel') || el); }
    toast(v, md.id ? `Saved the ${name} folder.` : `Made the ${name} folder.`); renderAll(); return;
  }
  case 'mdDel': {
    /* a deleted folder's maps and folders move up into the folder it sat in */
    const dir = N.dirById(val); if (!dir) break;
    const up = N.dirById(dir.in) ? dir.in : null, at = g.mapDirs.indexOf(dir);
    const maps = g.maps.filter(m => m.dir === dir.id), kids = g.mapDirs.filter(x => x.in === dir.id);
    maps.forEach(m => { if (up) m.dir = up; else delete m.dir; }); kids.forEach(x => { x.in = up; });
    g.mapDirs.splice(at, 1); ui.md = null; ui.sheet = null; if (ui.mapDir === dir.id) ui.mapDir = up;
    toast(v, `Deleted the ${dir.name} folder. What was in it moved up a level.`, () => { g.mapDirs.splice(at, 0, dir); maps.forEach(m => { m.dir = dir.id; }); kids.forEach(x => { x.in = dir.id; }); });
    renderAll(); return;
  }
  /* NPC folders on the Cast page: open one, make, rename, move or delete one (GM only, like the NPCs) */
  case 'npcDirGo': ui.npcDir = N.nd.byId(val) ? val : null; ui.npcQ = ''; break;
  /* Jake 2026-12-03: Arrange on the Cast page: NPC folders (d.o among their siblings) and the NPCs in one folder (n.ord) */
  case 'npcOrd': ui.npcOrd = !ui.npcOrd; break;
  case 'ndMove': { if (!gm) break; const x = N.nd.byId(val); if (!x) break; const l = N.nd.kids(N.nd.byId(x.in) ? x.in : null), i = l.indexOf(x), j = i + (+d.d || 0); if (j < 0 || j >= l.length) break;
    [l[i], l[j]] = [l[j], l[i]]; l.forEach((y, k) => { y.o = k; }); renderAll(); return; }
  case 'npcMove': { if (!gm) break; const x = g.npcs.find(n => n.id === val); if (!x) break; const l = N.nd.sort(g.npcs.filter(n => N.nd.of(n) === N.nd.of(x))), i = l.indexOf(x), j = i + (+d.d || 0); if (j < 0 || j >= l.length) break;
    [l[i], l[j]] = [l[j], l[i]]; l.forEach((y, k) => { y.ord = k; }); renderAll(); return; }
  case 'nfOpen': { const dir = N.nd.byId(val); ui.nf = dir ? {id:dir.id, name:dir.name, in:N.nd.byId(dir.in) ? dir.in : ''} : {id:null, name:'', in:N.nd.byId(ui.npcDir) ? ui.npcDir : ''}; ui.sheet = 'npcDir'; ui.sheetArg = null; break; }
  case 'nfSave': {
    const nf = ui.nf, name = (nf?.name || '').trim(); if (!name) break;
    g.npcDirs = g.npcDirs || [];
    let dir = nf.id && N.nd.byId(nf.id);
    if (!dir) { dir = {id:uid('nd'), name, in:null}; g.npcDirs.push(dir); }
    dir.name = name; dir.in = nf.in && nf.in !== dir.id && !N.nd.tree(dir.id).includes(nf.in) ? nf.in : null;
    ui.nf = null; ui.sheet = null; ui.npcDir = dir.id; ui.npcQ = '';
    toast(v, nf.id ? `Saved the ${name} folder.` : `Made the ${name} folder.`); renderAll(); return;
  }
  case 'nfDel': {
    /* a deleted folder's NPCs and folders move up into the folder it sat in */
    const dir = N.nd.byId(val); if (!dir) break;
    const up = N.nd.byId(dir.in) ? dir.in : null, at = g.npcDirs.indexOf(dir);
    const npcs = g.npcs.filter(n => n.dir === dir.id), kids = g.npcDirs.filter(x => x.in === dir.id);
    npcs.forEach(n => { n.dir = up; }); kids.forEach(x => { x.in = up; });
    g.npcDirs.splice(at, 1); ui.nf = null; ui.sheet = null; if (ui.npcDir === dir.id) ui.npcDir = up;
    toast(v, `Deleted the ${dir.name} folder. What was in it moved up a level.`, () => { g.npcDirs.splice(at, 0, dir); npcs.forEach(n => { n.dir = dir.id; }); kids.forEach(x => { x.in = dir.id; }); });
    renderAll(); return;
  }
  case 'mapType': ui.mapType = val; break;
  case 'addPin': ui.addPin = !ui.addPin; if (ui.addPin) toast(v, 'Tap the map where the new place goes.'); break;
  case 'mapDef': { const m = g.maps.find(x => x.id === d.m); if (!m) break; const on = !m.def; for (const x of g.maps) delete x.def; if (on) m.def = true; toast(v, on ? `Players now open the Maps tab on ${m.name}.` : `No default map. Players open the Maps tab on ${N.defMap(false)?.name || 'the first map'}.`); renderAll(); return; }
  case 'mapAud': {
    const m = g.maps.find(x => x.id === ui.sheetArg); if (!m) break;
    /* who saw it before the first change; the GM is asked on Done whether to tell the new ones */
    if (ui.askMap?.id !== m.id) ui.askMap = {id:m.id, before:N.audSeats(m, 'map'), wasAll:N.audOf(m, 'map') === '*'};
    N.audSet(m, 'map', val);
    renderAll(); return;
  }
  case 'mapDelGo': {
    const at = g.maps.findIndex(x => x.id === val), m = g.maps[at]; if (!m) break;
    g.maps.splice(at, 1); ui.sheet = null; ui.pinSel = null; ui.mapT = null; ui.mapEdit = false;
    if (ui.mapId === m.id) ui.mapId = g.maps[0]?.id || null;
    const drop = setTimeout(() => [m.src, ...(m.fl || []).map(f => f.src)].forEach(N.dropImg), 6000);
    toast(v, `Deleted the ${m.name} map.`, () => { clearTimeout(drop); g.maps.splice(at, 0, m); ui.mapId = m.id; ui.mapT = null; });
    renderAll(); return;
  }
  /* floors (Jake): step through a map's pictures, add one (an uploaded picture), rename one, delete one with its pins */
  case 'mapFl': { const m = curMap(v); if (!m) break; const L = m.fl || [], ids = ['', ...L.map(f => f.id)], cur = m.__fl ? m.__fl.id : '';
    const to = d.d ? ids[(ids.indexOf(cur) + (+d.d) + ids.length) % ids.length] : val || '';
    ui.mapFl = {...(ui.mapFl || {}), [m.id]:to}; if (!to) delete ui.mapFl[m.id]; ui.mapT = null; ui.pinSel = null; break; }
  case 'mapFlAdd': { const m = g.maps.find(x => x.id === val); if (!gm || !m) break; N.pickImage((img, f) => {
      const fl = {id:uid('fl'), name:`Floor ${(m.fl || []).length + 2}`, src:N.storeImg(N.shrink(img, 2400), false), w:img.naturalWidth, h:img.naturalHeight};
      m.fl = [...(m.fl || []), fl]; ui.mapFl = {...(ui.mapFl || {}), [m.id]:fl.id}; ui.mapT = null; ui.pinSel = null;
      toast(v, `${fl.name} added to ${m.name}. Pins you add now go on this picture. Rename it with the pen.`); renderAll(); }); return; }
  case 'mapFlDel': { const m = g.maps.find(x => x.id === d.c), at = m ? (m.fl || []).findIndex(x => x.id === d.f) : -1; if (!gm || at < 0) break;
    const f = m.fl[at], pins = m.pins.filter(p => p.fl === f.id), nm = N.flName(m, f);
    m.fl.splice(at, 1); m.pins = m.pins.filter(p => p.fl !== f.id); if (ui.mapFl) delete ui.mapFl[m.id]; ui.mapT = null; ui.sheet = null; ui.pinSel = null;
    const drop = setTimeout(() => N.dropImg(f.src), 6000);
    toast(v, `Deleted ${nm}${pins.length ? ` and its ${pins.length} pin${pins.length > 1 ? 's' : ''}` : ''}.`, () => { clearTimeout(drop); m.fl.splice(at, 0, f); m.pins.push(...pins); renderAll(); });
    renderAll(); return; }
  case 'mapUpload': ui.pop = null; N.pickImage((img, f) => {
      const id = uid('map'), src = N.storeImg(N.shrink(img, 2400), false);
      g.maps.push({id, name:f.name.replace(/\.[^.]+$/, ''), src, w:img.naturalWidth, h:img.naturalHeight, vis:false, pins:[], ...(N.dirById(ui.mapDir) ? {dir:ui.mapDir} : {})});
      ui.mapId = id; ui.mapT = null; ui.mapEdit = true; ui.sheet = 'mapSet'; ui.sheetArg = id; toast(v, 'Map added. It stays hidden until you pick who sees it.'); renderAll();
    }); return;
  /* Jake: swap a map's picture for an edited one. Pins are kept as fractions of the picture (rx, ry), so they stay put;
     a picture of another shape stretches them with it, so the GM is told to check */
  case 'mapReplace': { const m0 = curMap(v), m = m0 && m0.id === val ? m0 : g.maps.find(x => x.id === val); if (!m) break; N.pickImage(img => {
      const w = img.naturalWidth, h = img.naturalHeight, was = {src:m.src, w:m.w, h:m.h};
      m.src = N.storeImg(N.shrink(img, 2400), false); m.w = w; m.h = h; ui.mapT = null;
      const same = w === was.w && h === was.h, shape = Math.abs(w / h - was.w / was.h) < .01, n = m.pins.length;
      const drop = setTimeout(() => N.dropImg(was.src), 6000);
      toast(v, same || shape ? `Picture replaced. ${n ? `All ${n} place${n === 1 ? '' : 's'} stayed where they were.` : ''}`.trim()
        : `Picture replaced, but it’s a different shape (${w} × ${h}, was ${was.w} × ${was.h}). The places moved with it, so check them.`,
        () => { clearTimeout(drop); const nu = m.src; Object.assign(m, was); if (nu !== was.src) N.dropImg(nu); ui.mapT = null; renderAll(); });
      renderAll(); }); return; }
  case 'findParty': ui.mapId = g.party.map; if (ui.mapFl) delete ui.mapFl[g.party.map]; ui.mapT = null; ui.pinSel = '__party'; render(v); return;
  case 'pinClose': ui.pinSel = null; break;
  case 'pinMap': pinGo(v, val, true); return;
  case 'pinScene': { const m = curMap(v), p = m.pins.find(x => x.id === val); setScene(v, ui.ch === 'gm' ? 'table' : ui.ch, {title:p.label, where:m.name, place:{map:m.id, rx:p.rx, ry:p.ry}, aspects:[]}, true); renderAll(); return; }
  case 'pinParty': { const m = curMap(v), p = m.pins.find(x => x.id === val); moveParty(m, p.rx, p.ry + .002); sys(`The party heads to ${p.label}.`); toast(v, `The party is now at ${p.label}. A note went to Everyone.`); renderAll(); return; }
  case 'pinType': { const p = curMap(v).pins.find(x => x.id === ui.pinSel); if (p) { if (val === 'here' && p.label === 'New place') p.label = 'You are here'; else if (p.type === 'here' && val !== 'here' && p.label === 'You are here') p.label = 'New place'; p.type = val; } renderAll(); return; }
  case 'pinAud': {
    const [mi, pi] = String(ui.sheetArg || '').split('|'), m = g.maps.find(x => x.id === mi), p = m && m.pins.find(x => x.id === pi); if (!p) break;
    /* who could see the place before the first change; the GM is asked on Done whether to tell the new ones */
    const sees = () => N.audSeats(p, 'pin').filter(s => N.audSeats(m, 'map').includes(s));
    if (ui.askPin?.key !== ui.sheetArg) ui.askPin = {key:ui.sheetArg, before:sees()};
    N.audSet(p, 'pin', val);
    renderAll(); return;
  }
  case 'pinCap': { const p = curMap(v).pins.find(x => x.id === ui.pinSel); if (p) { if (p.cap) delete p.cap; else p.cap = true; } renderAll(); return; }
  case 'pinDel': { const m = curMap(v), i = m.pins.findIndex(x => x.id === ui.pinSel), p = m.pins[i]; if (!p) break; m.pins.splice(i, 1); ui.pinSel = null; toast(v, `Removed ${p.label}.`, () => m.pins.splice(i, 0, p)); renderAll(); return; }
  /* world */
  case 'wiki': { const en = g.wiki.find(x => x.id === val); if (!en || (!gm && en.gm)) break; close();
    /* phones remember the entries a link was followed from, so back returns to them one by one */
    /* a desktop side panel showing the wiki opens the entry there and the chat stays put */
    const inPane = paneShows(v, 'world');
    ui.wikiPrev = (v.dev === 'phone' && ui.tab === 'world' || inPane) && ui.wikiSel && ui.wikiSel !== val ? [...(ui.wikiPrev || []), ui.wikiSel] : [];
    if (!inPane) ui.tab = 'world'; ui.wikiCal = false; ui.wikiSel = val; if (v.dev === 'desktop') ui.wikiCat = en.cat; ui.wikiQ = ui.wikiQ && v.dev === 'desktop' ? ui.wikiQ : ''; const r = v.root.querySelector('[data-sk="wr"]'); if (r) r.scrollTop = 0; break; }
  /* a locked link (N.lockLink): a little note by the link, nothing opens */
  case 'wLocked': if (ui.pop?.type === 'wlock' && ui.pop.lab === el.textContent) ui.pop = null; else { openPop(v, 'wlock', el); ui.pop.lab = el.textContent; } break;
  /* the GM previews the wiki as one player (views.js worldPage); empty stops it */
  case 'wAs': if (!gm) break; ui.pop = null; ui.wikiAs = val || null; if (!paneShows(v, 'world')) ui.tab = 'world'; break;
  /* Jake: a player asks the GM for a Lore check on an entry they can't open. The request rides on their own card (c.lore);
     the GM's device posts it in GM notes as that player's Meta message (N.loreNotes), since players can't write there */
  case 'loreAsk': { const p = ui.pop; if (!p || p.type !== 'wlock' || gm || N.seeAs) break; const c = N.charOf(v.role); if (!c) break;
    const a = String(p.lab || '').replace(/\s+/g, ' ').trim().slice(0, 120) || 'an entry';
    c.lore = [...(c.lore || []), {id:uid('lr'), a, t:Date.now()}].slice(-20); p.sent = true;
    toast(v, `Asked ${N.gmName()} for a Lore check on ${a}.`); renderAll(); return; }
  /* ---------- World > Calendar ---------- */
  case 'wCal': ui.pop = null; ui.wikiCal = true; ui.wikiSel = null; ui.wikiPrev = []; ui.calSel = null; ui.calV = null; if (!paneShows(v, 'world')) ui.tab = 'world'; break;
  case 'calNav': { const cv = calView(v); let m = cv.m + (+val || 0), y = cv.y; const num = /^\d+$/.test(String(y || '').trim());
    if (m > 11) { m = 0; if (num) y = String(+y + 1); } if (m < 0) { m = 11; if (num) y = String(Math.max(0, +y - 1)); }
    ui.calV = {m, y}; ui.calSel = null; break; }
  case 'calDay': ui.calSel = ui.calSel === +val ? null : +val; break;
  case 'calNow': ui.calV = null; ui.calSel = null; break;
  /* the GM makes the picked day "today" in the chat picked on the calendar */
  case 'calSet': { if (!gm) break; const ch = calCh(v), cv = calView(v), dd = ui.calSel; if (!ch || !dd) break;
    const was = g.calDates[ch]; g.calDates = {...g.calDates, [ch]:{w:N.calWd(cv.m, dd), d:dd, m:cv.m, y:String(cv.y || '').trim(), t:Date.now()}};
    toast(v, `Today in ${N.chName(ch, 'gm')} is now ${N.dayLine(g.calDates[ch])}.`, () => { const o = {...g.calDates}; if (was) o[ch] = was; else delete o[ch]; g.calDates = o; N.renderAll(); }); renderAll(); return; }
  case 'calEvNew': if (!gm) break; { const cv = calView(v); openSheet(v, 'calEv', {}); ui.ced = {id:null, title:'', note:'', m:cv.m, d:ui.calSel || 1, y:String(cv.y || g.calYear || '').trim(), n:1, rep:{k:'none', n:1}, c:'', tod:'', pin:null, gm:true}; } break;
  case 'calEvEdit': { const e = gm && (g.calEv || []).find(x => x.id === val); if (!e) break; openSheet(v, 'calEv', {});
    ui.ced = {id:e.id, title:e.title, note:e.note || '', m:e.m, d:e.d, y:String(e.y || '').trim(), n:N.calLen(e), rep:N.calRep(e), c:e.c || '', tod:e.tod || '', pin:e.pin || null, pb:{at:e.pin ? 'm:' + e.pin.m : null, q:''},
      ...(e.gm ? {gm:true} : {}), ...(e.see ? {see:[...e.see]} : {})}; } break;
  case 'ceAud': if (ui.ced) N.audSet(ui.ced, 'wiki', val); break;
  case 'ceRep': if (ui.ced) ui.ced.rep = {k:val, n:ui.ced.rep?.n || 1, by:ui.ced.rep?.by || 'date'}; break;
  case 'ceBy': if (ui.ced) ui.ced.rep = {...(ui.ced.rep || {k:'month', n:1}), by:val === 'nth' ? 'nth' : 'date'}; break;
  case 'ceColor': if (ui.ced) ui.ced.c = ui.ced.c === val ? '' : val; break;
  case 'ceSave': { const d = ui.ced; if (!gm || !d || !d.title.trim()) break;
    const m = clamp(+d.m || 0, 0, 11), y = String(d.y || '').trim().slice(0, 24), r = d.rep && d.rep.k && d.rep.k !== 'none' ? {k:d.rep.k, n:clamp(parseInt(d.rep.n, 10) || 1, 1, 99), ...((d.rep.k === 'month' || d.rep.k === 'year') && d.rep.by === 'nth' ? {by:'nth'} : {})} : {k:'none', n:1};
    /* a yearly event without a year comes back every year, before and after; any other repeat starts from its first day */
    const e = {id:d.id || uid('ev'), title:d.title.trim().slice(0, 80), note:String(d.note || '').trim().slice(0, 600), m, d:clamp(+d.d || 1, 1, N.MONTHS[m][1]), y,
      rep:r, n:clamp(parseInt(d.n, 10) || 1, 1, 60), ...(d.c ? {c:d.c} : {}), ...(String(d.tod || '').trim() ? {tod:String(d.tod).trim().slice(0, 40)} : {}), ...(d.pin ? {pin:d.pin} : {}),
      ...(d.gm ? {gm:true} : {}), ...(Array.isArray(d.see) && d.see.length ? {see:[...d.see]} : {})};
    if (r.k === 'none' && !y && g.calYear) e.y = g.calYear;
    const l = [...(g.calEv || [])], i = l.findIndex(x => x.id === e.id); if (i >= 0) l[i] = e; else l.push(e); g.calEv = l;
    ui.ced = null; ui.sheet = null; if (calView(v).m === e.m) ui.calSel = e.d; toast(v, `${d.id ? 'Saved' : 'Added'} ${e.title}.`); renderAll(); return; }
  /* Jake: the GM takes the date off a chat ("no date"); Next day or Make this today give it one again */
  case 'calClear': { if (!gm) break; const ch = calCh(v); if (!ch || !N.calDayOf(ch)) break; const was = g.calDates[ch];
    g.calDates = {...g.calDates, [ch]:{u:true, t:Date.now()}};
    toast(v, `${N.chName(ch, 'gm')} has no date now.`, () => { const o = {...g.calDates}; if (was) o[ch] = was; else delete o[ch]; g.calDates = o; N.renderAll(); }); renderAll(); return; }
  /* an event's map pin: open that map with the place picked */
  /* the calendar event's pin picker: walk folders and maps (cePb), pick a place or none (cePin) */
  case 'cePb': if (ui.ced) ui.ced.pb = {...(ui.ced.pb || {}), at:val || null, q:''}; break;
  case 'cePin': if (ui.ced) { const [m, p] = String(val || '').split(':'); ui.ced.pin = val ? {m, p} : null; } break;
  case 'calPin': { const [mid, pid] = String(val).split(':'), m = g.maps.find(x => x.id === mid && seeMap(v, x)); if (!m || !m.pins.some(p => p.id === pid)) { toast(v, 'That place isn’t on your maps.'); return; }
    openMapFrom(v, m.id); ui.tab = 'map'; ui.pop = null; ui.pinSel = pid; ui.mapT = null; ui.mapType = 'all'; break; }
  case 'ceDel': { const l = g.calEv || [], i = l.findIndex(x => x.id === ui.ced?.id); if (!gm || i < 0) break; const e = l[i];
    g.calEv = l.filter(x => x !== e); ui.ced = null; ui.sheet = null;
    toast(v, `Deleted ${e.title}.`, () => { g.calEv = [...g.calEv.slice(0, i), e, ...g.calEv.slice(i)]; N.renderAll(); }); renderAll(); return; }
  case 'wCat': ui.wikiCat = ui.wikiCat === val ? null : val; if (v.dev === 'phone') ui.wikiSel = null; break;
  case 'wBack': if (ui.wikiCal) { ui.wikiCal = false; break; } if (ui.wikiSel && ui.wikiPrev?.length) { ui.wikiSel = ui.wikiPrev.pop(); const r = v.root.querySelector('[data-sk="wr"]'); if (r) r.scrollTop = 0; } else if (ui.wikiSel) ui.wikiSel = null; else ui.wikiCat = null; break;
  /* a link to a PC or NPC card (N.xl) opens it over the page, as this screen may see it; closing it goes back to where it was
     followed from (a card opened from another card goes back to that one) */
  case 'cardView': if (!N.linkSees('pc', val)) break; ui.pop = null; { const was = ui.sheet === 'card' && ui.sheetArg !== val ? ui.sheetArg : null;
    ui.cardBack = was ? [...(ui.cardBack || []), was] : ui.sheet === 'card' ? ui.cardBack || [] : []; openSheet(v, 'card', {c:val}); }
    v.root.querySelector('[data-sk="sheet"]')?.scrollTo?.(0, 0); break;
  /* the GM links a wiki entry to a card, or unlinks it (Wiki pages on the sheet) */
  case 'wlTog': { if (!gm || !d.c) break; const all = g.wlinks = g.wlinks || {}, l = all[d.c] = all[d.c] || [], i = l.indexOf(val);
    if (i >= 0) l.splice(i, 1); else if (g.wiki.some(e => e.id === val)) l.push(val);
    if (!l.length) delete all[d.c]; renderAll(); return; }
  case 'wNew': openSheet(v, 'wEdit', {}); break;
  case 'wEdit': openSheet(v, 'wEdit', {v:val}); break;
  case 'wdAud': N.audSet(ui.wd, 'wiki', val); break;
  /* sections only some players read */
  /* Jake: lore documents for just this entry. Their text comes in as GM-only sections, one per heading in the file */
  case 'wdImport': {
    /* the file box stays in the page while the picker is open (N.pickFiles): an iPhone can lose a loose one and then nothing happens */
    const wd = ui.wd;
    N.pickFiles('.docx,.txt,.md,text/plain,text/markdown,application/vnd.openxmlformats-officedocument.wordprocessingml.document', true, async fs => { if (!wd || ui.wd !== wd) return; let n = 0; const bad = [];
      for (const f of fs) { try { const secs = await N.readDoc(f), base = f.name.replace(/\.[^.]+$/, '');
          for (const x of secs) { wd.parts.push({id:uid('s'), h:x.h || base, text:x.text, to:'gm', see:[], imgs:[]}); n++; } } catch(err) { console.error(err); bad.push(f.name); } }
      if (ui.wd !== wd) return;
      toast(v, `${n ? `Added ${n} section${n === 1 ? '' : 's'} as GM only. Check them, then Save.` : 'Nothing to add.'}${bad.length ? ` Couldn’t read ${bad.join(', ')}.` : ''}`); render(v); });
    return;
  }
  case 'wdPartAdd': ui.wd.parts.push({id:uid('s'), h:'', text:'', to:'all', see:[], imgs:[]}); break;
  /* Jake: a set of pictures shown as a carousel, one at a time, with a label over all of them; each picture's caption is its sublabel */
  case 'wdImgOut': { const n = +d.n, o = n < 0 ? ui.wd : ui.wd.parts[n], x = o?.imgs?.[+val]; if (x) { if (x.out) delete x.out; else x.out = true; } break; }
  case 'wdCar': { const n = +d.n, o = n < 0 ? ui.wd : ui.wd.parts[n]; if (o) o.car = o.car ? null : {l:''}; break; }
  /* the arrows loop (Jake, Nov 25): Next on the last picture goes back to the first, Previous on the first goes to the last */
  case 'carGo': { const s = el.closest('.wcar')?.querySelector('.wcar-s'); if (!s) return; const n = s.children.length, w = Math.max(1, s.clientWidth), i = Math.round(s.scrollLeft / w);
    s.scrollTo({left:(((i + (+d.d || 1)) % n) + n) % n * w, behavior:'smooth'}); return; }
  case 'wdPartTo': { const p = ui.wd.parts[+d.n]; if (p && ['all','some','gm'].includes(val)) p.to = val; break; }
  case 'wdPartUp': { const i = +d.n, ps = ui.wd.parts; if (i > 0 && ps[i]) [ps[i - 1], ps[i]] = [ps[i], ps[i - 1]]; break; }
  case 'wdPartImgAdd': { const n = +d.n; pickFramed(v, 'wiki', (img, f) => { const p = ui.wd?.parts[n]; if (!p) return; (p.imgs = p.imgs || []).push({src:N.withFrame(N.storeImg(N.shrink(img, 1400, 600000), false), f), cap:''}); render(v); }); return; }
  case 'wdPartImgFrame': { const p = ui.wd?.parts[+d.n]?.imgs?.[+val]; if (p) reframe(v, 'wiki', p.src, nu => { p.src = nu; render(v); }); return; }
  case 'wdPartImgDel': {
    const pt = ui.wd.parts[+d.n], old = ui.wd.id && g.wiki.find(x => x.id === ui.wd.id); if (!pt?.imgs) break;
    const [p] = pt.imgs.splice(+val, 1);
    if (p && !(old && N.wikiAllPics(old).some(x => samePic(x.src, p.src)))) N.dropImg(p.src);
    break;
  }
  case 'wdPartDel': { const [p] = ui.wd.parts.splice(+val, 1), old = ui.wd.id && g.wiki.find(x => x.id === ui.wd.id); for (const x of p?.imgs || []) if (!(old && N.wikiAllPics(old).some(y => samePic(y.src, x.src)))) N.dropImg(x.src); break; }
  case 'wdPartWho': { const p = ui.wd.parts[+d.n]; if (!p) break; const i = p.see.indexOf(val); if (i >= 0) p.see.splice(i, 1); else p.see.push(val); p.see.sort((a,b) => a.slice(1) - b.slice(1)); break; }
  /* pictures start as GM only; saving the entry shares them with whoever can read it */
  case 'wdImgAdd': pickFramed(v, 'wiki', (img, f) => { if (!ui.wd) return; ui.wd.imgs.push({src:N.withFrame(N.storeImg(N.shrink(img, 1400, 600000), false), f), cap:''}); render(v); }); return;
  case 'wdImgFrame': { const p = ui.wd?.imgs[+val]; if (p) reframe(v, 'wiki', p.src, nu => { p.src = nu; render(v); }); return; }
  case 'wdImgDel': {
    /* a picture added in this edit and removed again is deleted now; saved ones go when the entry is saved */
    const [p] = ui.wd.imgs.splice(+val, 1), old = ui.wd.id && g.wiki.find(x => x.id === ui.wd.id);
    if (p && !(old && N.wikiPics(old).some(x => samePic(x.src, p.src)))) N.dropImg(p.src);
    break;
  }
  case 'wDelGo': {
    const at = g.wiki.findIndex(x => x.id === val), en = g.wiki[at]; if (!en) break;
    g.wiki.splice(at, 1); ui.sheet = null; if (ui.wikiSel === val) ui.wikiSel = null;
    toast(v, `Deleted ${en.title}.`, () => g.wiki.splice(at, 0, en)); renderAll(); return;
  }
  case 'wCats': openSheet(v, 'wCats'); break;
  case 'cdIcon': ui.cdIc = ui.cdIc === +d.i ? null : +d.i; break;
  case 'cdIc': ui.cd[+d.i].ic = val; ui.cdIc = null; break;
  case 'cdMove': { const i = +d.i, j = i + (+d.d), r = ui.cd; if (j < 0 || j >= r.length) break; [r[i], r[j]] = [r[j], r[i]]; ui.cdIc = null; break; }
  case 'cdAdd': ui.cd.push({from:null, name:'', ic:'globe'}); ui.cdIc = null; setTimeout(() => { const f = v.root.querySelector(`#cdn${ui.cd.length - 1}-${v.id}`); if (f) f.focus(); }, 30); break;
  case 'cdDel': { const r = ui.cd[+d.i]; if (!r.from) { ui.cd.splice(+d.i, 1); break; } r.del = !r.del; if (r.del) r.to = (ui.cd.find(x => !x.del && x.name.trim()) || {}).name?.trim() || ''; ui.cdIc = null; break; }
  case 'cdSave': {
    const keep = ui.cd.filter(r => !r.del), names = keep.map(r => r.name.trim());
    if (!names.length || names.some((n, i) => !n || names.indexOf(n) !== i)) break;
    const move = {};
    for (const r of ui.cd) if (r.from) move[r.from] = r.del ? (r.to && names.includes(r.to) ? r.to : names[0]) : r.name.trim();
    for (const e of g.wiki) if (move[e.cat] && move[e.cat] !== e.cat) e.cat = move[e.cat];
    g.cats = keep.map(r => ({name:r.name.trim(), ic:r.ic}));
    if (ui.wikiCat && move[ui.wikiCat]) ui.wikiCat = move[ui.wikiCat];
    ui.sheet = null; toast(v, 'Categories saved.'); renderAll(); return;
  }
  case 'wSave': {
    const w = ui.wd, old = w.id && g.wiki.find(x => x.id === w.id);
    const en = {id:w.id || uid('w'), cat:w.cat, title:w.title.trim(), summary:w.summary.trim(),
      info:w.info.split('\n').map(l => l.trim()).filter(Boolean).map(l => { const i = l.indexOf(':'); return i > 0 ? [l.slice(0,i).trim(), l.slice(i+1).trim()] : [l, '']; }),
      body:w.body.split(/\n\s*\n/).map(s => s.trim()).filter(Boolean)};
    if (w.gm) en.gm = true;
    if (!w.gm && w.see?.length) en.see = [...w.see];
    if (old) for (const k of ['src','soon']) if (old[k]) en[k] = old[k];
    /* the lore's own picture joins the list, so it can be captioned or removed like the others */
    /* the old GM notes now live as a GM-only section (sec:1), so the entry's secret goes; a section with only pictures stays */
    const parts = (w.parts || []).map(p => { const o = {id:p.id, h:(p.h || '').trim(), text:(p.text || '').trim(), to:p.to || 'all'};
      if (o.to === 'some') o.see = [...(p.see || [])]; if (p.sec) o.sec = 1;
      const im = (p.imgs || []).map(x => { const y = {src:x.src}; if (x.cap?.trim()) y.cap = x.cap.trim(); if (x.out && p.car) y.out = true; return y; }); if (im.length) o.imgs = im; if (p.car && im.length > 1) o.car = {l:(p.car.l || '').trim()}; return o; }).filter(p => p.h || p.text || p.imgs);
    if (parts.length) en.parts = parts;
    en.imgs = w.imgs.map(p => { const o = {src:p.src}; if (p.alt) o.alt = p.alt; if (p.cap?.trim()) o.cap = p.cap.trim(); if (p.out && w.car) o.out = true; return o; });
    if (w.car && en.imgs.length > 1) en.car = {l:(w.car.l || '').trim()};
    if (old) for (const p of N.wikiAllPics(old)) if (!N.wikiAllPics(en).some(x => samePic(x.src, p.src))) N.dropImg(p.src);
    const i = g.wiki.findIndex(x => x.id === en.id); if (i >= 0) g.wiki[i] = en; else g.wiki.push(en);
    ui.sheet = null; ui.tab = 'world'; ui.wikiSel = en.id; ui.wikiCat = en.cat; const aud = N.audOf(en, 'wiki'); toast(v, aud === 'gm' ? 'Saved. Only you can see it.' : aud === '*' ? 'Saved. Players can read it.' : `Saved. ${N.audLabel(en, 'wiki')} can read it.`); renderAll(); return;
  }
  /* character + cast */
  case 'avSheet': N.peekHide?.(); close();
    if (gm) { ui.tab = 'cast'; ui.castSeg = g.chars[val] ? 'players' : 'npcs'; ui.castSel = val; break; }
    if (ui.gmBack) { if (ui.ch === ui.gmBack.to) ui.ch = ui.gmBack.from; ui.gmBack = null; }
    ui.tab = 'hero'; ui.charSel = val === N.charOf(v.role)?.id ? null : val; ui.heroInv = false; ui.heroStats = null; break;
  case 'charSel': ui.charSel = val; ui.heroStats = null; ui.pop = null; ui.heroInv = false; v.root.querySelector('[data-sk="hero"]')?.scrollTo?.(0, 0); break;
  /* sheet reveals (GM) */
  case 'revOpen': ui.pop = null; ui.sheet = 'reveal'; ui.sheetArg = val; ui.askRev = {id:val, base:JSON.parse(JSON.stringify((g.rev || {})[val] || {}))}; break;
  case 'revSeat': ui.revSeat = val; break;
  case 'revTog': case 'revAll': case 'revMet': case 'revAs': case 'revPic': {
    const id = ui.sheetArg, st = ui.revSeat; if (!id || !st) break;
    g.rev = g.rev || {}; const by = g.rev[id] = g.rev[id] || {};
    const c = g.chars[id], card = c ? N.withX(c) : g.npcs.find(x => x.id === id); if (!card) break;
    let keys = N.revKeys(card, by[st] || []);
    let mt = keys.filter(k => N.notPart(k)); keys = keys.filter(k => !N.notPart(k));
    /* Met / Heard of: the GM decides how this player's character knows them (tap again to clear) */
    if (a === 'revMet') { const was = mt.find(k => k.startsWith('met:')); mt = mt.filter(k => !k.startsWith('met:')); if (val && was !== 'met:' + val) mt.push('met:' + val); }
    /* an NPC's alias or other picture (Jake): this player is told the truth (no id) or one alias for that field; picking either reveals the field */
    /* names (Jake, Nov 25): tick as many as this player knows (the truth and/or aliases); at least one stays ticked */
    else if (a === 'revAs' && val === 'name') { const ok = x => x === '~' || N.aliases(card, 'name').some(al => al.id === x), id = d.n || '~';
      let on = N.nameIds(mt).filter(ok); if (!on.length && keys.includes('name')) on = ['~'];
      on = on.includes(id) ? (on.length > 1 ? on.filter(x => x !== id) : on) : [...on, id];
      mt = mt.filter(k => !k.startsWith('as:name:')); if (!(on.length === 1 && on[0] === '~')) mt.push(...on.map(x => 'as:name:' + x));
      if (!keys.includes('name')) keys.push('name'); }
    else if (a === 'revAs') { const f = val; mt = mt.filter(k => !k.startsWith('as:' + f + ':')); if (d.n) mt.push('as:' + f + ':' + d.n); if (!keys.includes(f)) keys.push(f); }
    /* NPC pictures (Jake): tick or untick one; at least one stays ticked (untick Picture to hide them all).
       Just the main portrait is stored as no as:pic: key, like before */
    else if (a === 'revPic') { const all = N.npcPics(card).map(N.picKey), main = card.portrait ? N.picKey(card.portrait) : '';
      let on = N.picIds(mt).filter(x => all.includes(x)); if (!on.length && main && keys.includes('pic')) on = [main];
      on = on.includes(val) ? (on.length > 1 ? on.filter(x => x !== val) : on) : [...on, val];
      mt = mt.filter(k => !k.startsWith('as:pic:')); if (!(on.length === 1 && on[0] === main)) mt.push(...on.map(x => 'as:pic:' + x));
      if (!keys.includes('pic')) keys.push('pic'); }
    else if (a === 'revAll') keys = val ? N.revParts(card, !!c).map(p => p.k) : [];
    else keys = keys.includes(val) ? keys.filter(k => k !== val) : [...keys, val];
    keys = [...keys, ...mt];
    if (keys.length) by[st] = keys; else delete by[st];
    if (!Object.keys(by).length) delete g.rev[id];
    renderAll(); return;
  }
  case 'split2': ui.pop = null; ui.sheet = 'split2'; break;
  case 'split2Go': { if (!N.channelsFor(v.role).includes(val) || val === ui.ch) break; ui.sheet = null;
    /* the new chat opens on the right; the one you were in stays on the left and stays active */
    ui.s2 = splitNew(val); ui.side = 'L';
    /* Jake: two chats were crowded. The chat list folds away while both are open (only on this screen, not saved) and comes back on close */
    if (!N.chatDrawer(v) && !ui.shelfOff) { ui.shelfOff = true; ui.shelfSplit = true; } break; }
  /* close the column the button is in (a press there already made it the active one): the other chat is left */
  case 'split2Off': if (ui.s2) { N.splitSwap(v); ui.s2 = null; ui.side = 'L'; if (ui.shelfSplit) { ui.shelfOff = false; ui.shelfSplit = false; } } break;
  case 'pinArt': case 'pinArtX': { const m = gm && curMap(v), p = m && m.pins.find(x => x.id === ui.pinSel); if (!p) break; if (a === 'pinArt') p.art = val; else delete p.art; if (ui.sheet === 'pinArt') ui.sheet = null; renderAll(); return; }
  case 'pinArtUp': { const m = gm && curMap(v), p = m && m.pins.find(x => x.id === ui.pinSel); if (!p) break; uploadPicture(v, src => { p.art = src; ui.sheet = null; renderAll(); }); return; }
  case 'charF': ui.charF = ui.charF === val ? '' : val; break;
  case 'kdAdd': { if (!N.pn || !N.pn.on(v)) break; const el2 = v.root.querySelector(`#kdn-${v.id}`), nm = (el2 && el2.value || '').trim(); if (!nm) { el2 && el2.focus(); return; }
    const d2 = N.pn.kdNew(v.role, nm); if (ui.kdAssign) { N.pn.kd(v.role).of[ui.kdAssign] = d2.id; N.pn.kdSave(v.role); ui.kdAssign = null; ui.sheet = null; toast(v, `Filed in ${d2.name}.`); }
    renderAll(); setTimeout(() => v.root.querySelector(`#kdn-${v.id}`)?.focus(), 30); return; }
  case 'kdDel': { if (!N.pn || !N.pn.on(v)) break; const k = N.pn.kd(v.role), at = k.dirs.findIndex(x => x.id === val); if (at < 0) break; const [x] = k.dirs.splice(at, 1);
    const had = Object.entries(k.of).filter(([, y]) => y === x.id).map(([c]) => c); had.forEach(c => delete k.of[c]); if (ui.charF === 'd:' + x.id) ui.charF = ''; N.pn.kdSave(v.role);
    toast(v, `Deleted the ${x.name} folder. The characters in it stay known.`, () => { k.dirs.splice(at, 0, x); had.forEach(c => { k.of[c] = x.id; }); N.pn.kdSave(v.role); renderAll(); }); renderAll(); return; }
  case 'kPic': ui.kPic = {...(ui.kPic || {}), [val]:+d.n || 0}; break;
  case 'castSeg': ui.castSeg = val; ui.castSel = null; break;
  case 'castSel': ui.castSel = val; ui.heroStats = null; ui.statEd = false; break;
  case 'gnSide': if (!N.gnCan(v)) break; if (ui.gnIn) N.gnSwap(v); ui.gnSide = !ui.gnSide; try { localStorage.setItem('norne-gnside', ui.gnSide ? '1' : '0'); } catch(e) {} break;
  case 'castBack': ui.castSel = null; ui.heroStats = null; ui.statEd = false; break;
  case 'pcEdit': openSheet(v, 'pcEdit', {v:val}); break;
  case 'pdPortrait': ui.pd.portrait = val; break;
  case 'pdUpload': uploadFace(v, src => { ui.pd.portrait = src; }); return;
  /* a PC's aliases and other pictures (Jake, Nov 25): same as an NPC's, kept GM-only in g.pcx */
  case 'pdAltAdd': if ((ui.pd.pics || []).length >= 8) { toast(v, 'Eight other pictures at most.'); break; } uploadFace(v, src => { ui.pd.pics = [...(ui.pd.pics || []), src]; }); return;
  case 'pdAltDel': ui.pd.pics = (ui.pd.pics || []).filter((_, i) => i !== +val); break;
  case 'pdAltMain': { const ps = ui.pd.pics || [], p = ps[+val]; if (!p) break; ps[+val] = ui.pd.portrait; ui.pd.pics = ps.filter(Boolean); ui.pd.portrait = p; break; }
  case 'pdJobAdd': { const d2 = ui.pd, L = d2.jobs || (d2.jobs = N.jobsOf(d2)); L.push(''); renderAll(); setTimeout(() => v.root.querySelector(`#pdj-${L.length - 1}-${v.id}`)?.focus(), 30); return; }
  case 'pdJobDel': { const d2 = ui.pd, L = d2.jobs || (d2.jobs = N.jobsOf(d2)); L.splice(+d.n, 1); d2.job = L.map(t => t.trim()).filter(Boolean).join(' · '); break; }
  case 'pdAlAdd': { const al = ui.pd.al = ui.pd.al || {}; (al[val] = al[val] || []).push({id:Date.now().toString(36) + Math.random().toString(36).slice(2, 5), v:''}); break; }
  case 'pdAlDel': if (ui.pd.al?.[val]) ui.pd.al[val].splice(+d.n, 1); break;
  case 'pdFrame': if (ui.pd?.portrait) reframe(v, 'face', ui.pd.portrait, nu => { ui.pd.portrait = nu; render(v); }); return;
  case 'pdSkillDel': delete ui.pd.skills[val]; break;
  case 'pdSkillMv': ui.pd.skills[val] = N.skillStep(ui.pd.skills[val], +d.d); break;
  case 'pdStuntAdd': ui.pd.stunts.push(['','']); break;
  case 'pdStuntDel': ui.pd.stunts.splice(+d.i, 1); break;
  case 'pdDisc': pickDisc(ui.pd, d.s, val); break;
  case 'pdDiscOther': otherDisc(v, ui.pd, 'pdDisc', d.s); break;
  case 'pdStep': ui.pd[d.k] = clamp(ui.pd[d.k] + (+d.d), 0, 10); break;
  case 'pcSave': savePc(v); return;
  case 'pcDelete': {
    /* cleared: emptied on purpose, so Norne doesn't bring back an older filled-in copy of this card (sync.js mergeChars) */
    const old = g.chars[val]; g.chars[val] = N.decorate({...N.blankChar(val, old.player), cleared:true});
    if (old.mpic) g.chars[val].mpic = old.mpic; /* the player's Meta picture is theirs, not the card's */
    const ox = (g.pcx || {})[val]; if (ox) delete g.pcx[val];
    ui.sheet = null; toast(v, `${old.short}’s card is empty again.`, () => { g.chars[val] = old; if (ox) g.pcx[val] = ox; }); renderAll(); return;
  }
  case 'invAdd': {
    const c = invOwner(d, v), key = d.nd ? 'nd' : c.id, inp = v.root.querySelector(`#inv-${key}-${v.id}`), n = (inp?.value || '').trim(); let q = ui.invQ || 1;
    let note = (v.root.querySelector(`#invd-${key}-${v.id}`)?.value || '').trim();
    if (!n) { toast(v, 'Type an item name first.'); break; }
    if (!c.inv) c.inv = [];
    /* a name from the GM's item catalog brings its description and picture along */
    const cat = N.itemByName(n), ic = cat ? (cat.ic || N.itemKind(cat.kind)[2]) : null, icx = ic && ic !== 'bag' ? ic : null; /* same default picture the catalog shows (its kind's) */
    /* Jake 2026-12-02: a Unique item goes through the catalog's give, which asks before taking it from whoever has it */
    if (cat && cat.uniq && gm && !d.nd) { ui.itg = {id:cat.id, to:(d.c ? 'c:' : 'n:') + c.id, q:1, gear:false}; ui.uniqBack = {s:ui.sheet || null, a:ui.sheetArg};
      const who = N.itemTo(ui.itg.to); if (!who || !uniqMove(v, cat, who, false)) return; ui.uniqBack = null; q = 1; }
    if (cat && !note) note = N.invNote(cat);
    const ex = c.inv.find(x => x[0].toLowerCase() === n.toLowerCase()); if (ex) { ex[1] += q; if (note) ex[2] = note; if (icx) ex[3] = icx; } else c.inv.push(icx ? [cat.name, q, note, icx] : note ? [cat ? cat.name : n, q, note] : [cat ? cat.name : n, q]);
    const nr = ex || c.inv[c.inv.length - 1]; if (cat) N.invSetX(nr, {it:cat.id, cl:N.itemClass(cat), k:N.itemKind(cat.kind)[0], sl:N.itemSlot(cat) || null, ...(N.itemSlot(cat) ? {w:1} : {}), ...(cat.ammo && N.invX(nr).am == null ? {am:N.AMMO_MAX} : {})});
    if (d.nd) { ui.invQ = 1; renderAll(); return; }
    if (!d.c) { ui.invQ = 1; toast(v, `Added to ${c.name}’s inventory.`); renderAll(); return; }
    sys(`${N.gmName()} added ${n} ×${q} to ${c.short}’s inventory.`, 'dm-' + c.player); ui.invQ = 1;
    toast(v, `Added to ${c.short}’s inventory. They got a note.`); renderAll(); return;
  }
  case 'invTransfer': {
    if (!gm || d.nd) break;
    const from = invOwner(d, v), row = from?.inv?.[+d.i]; if (!row) break;
    ui.invTransfer = {from:from.id, npc:!from.player, i:+d.i, qty:1, q:''};
    openSheet(v, 'invTransfer'); return;
  }
  case 'invTransferTo': if (gm && ui.invTransfer) { ui.invTransfer.to = val; render(v); } return;
  case 'invTransferGo': {
    const t = ui.invTransfer; if (!gm || !t) break;
    const from = t.npc ? g.npcs.find(n => n.id === t.from) : g.chars[t.from];
    const row = from?.inv?.[t.i], to = val.startsWith('npc:') ? g.npcs.find(n => n.id === val.slice(4)) : g.chars[val.slice(3)];
    const qty = Math.floor(+t.qty);
    if (!row || !to || to.id === from.id || !Number.isSafeInteger(qty) || qty < 1 || qty > row[1]) { toast(v, 'Choose a recipient and a valid quantity.'); return; }
    const moved = JSON.parse(JSON.stringify(row)); moved[1] = qty;
    if (N.invX(moved).eq || N.invX(moved).eq2) N.invSetX(moved, {eq:0, eq2:0});
    to.inv = to.inv || []; to.inv.push(moved);
    if (qty === row[1]) { from.inv.splice(t.i, 1); if (N.invX(row).eq) N.applyGear(from); }
    else row[1] -= qty;
    if (from.player) sys(`${N.gmName()} transferred ${moved[0]} ×${qty} from ${from.short} to ${to.short || to.name}.`, 'dm-' + from.player);
    if (to.player && to.player !== from.player) sys(`${N.gmName()} transferred ${moved[0]} ×${qty} from ${from.short || from.name} to ${to.short}.`, 'dm-' + to.player);
    ui.invTransfer = null; ui.sheet = null; toast(v, `Transferred ${moved[0]} ×${qty} to ${to.short || to.name}.`); renderAll(); return;
  }
  case 'invQty': { const c = invOwner(d, v), it = c?.inv?.[+d.i]; if (!it) break; it[1] += +d.d; if (it[1] <= 0) { c.inv.splice(+d.i, 1); if (N.invX(it).eq && !d.nd) N.applyGear(c); if (d.c) sys(`${N.gmName()} removed ${it[0]} from ${c.short}’s inventory.`, 'dm-' + c.player); } renderAll(); return; }
  case 'invEdit': ui.invEdit = {key:d.nd ? 'nd' : invOwner(d, v)?.id, i:+d.i}; break;
  case 'invEditCancel': ui.invEdit = null; break;
  case 'invIc': if (ui.invEdit) ui.invEdit.ic = val; break;
  case 'invSave': {
    const c = invOwner(d, v), it = c?.inv?.[+d.i], key = d.nd ? 'nd' : c?.id; if (!it) { ui.invEdit = null; break; }
    const get = k => (v.root.querySelector(`#ie${k}-${key}-${v.id}`)?.value || '').trim();
    const n = get('n'), q = parseInt(get('q'), 10), note = get('d'), ic = ui.invEdit?.ic ?? it[3];
    if (!n) { toast(v, 'An item needs a name.'); break; }
    ui.invEdit = null;
    if (q === 0) { c.inv.splice(+d.i, 1); if (N.invX(it).eq && !d.nd) N.applyGear(c); if (d.c) sys(`${N.gmName()} removed ${it[0]} from ${c.short}’s inventory.`, 'dm-' + c.player); renderAll(); return; }
    const was = it[0], x0 = it[4], x1 = x0 && was.toLowerCase() !== n.toLowerCase() ? (({it:_i, cl:_c, k:_k, sl:_s, ...r}) => Object.keys(r).length ? r : null)(x0) : x0;
    /* a hand-made row (not from the catalog) can be filed under one of the catalog's kinds for the Inventory tab ('' = guess from its picture) */
    const kSel = v.root.querySelector(`#iek-${key}-${v.id}`), x = kSel && !N.rowItem([n]) ? (({k:_k, ...r}) => kSel.value ? {...r, k:kSel.value} : Object.keys(r).length ? r : null)(x1 || {}) : x1;
    c.inv[+d.i] = [n, q > 0 ? q : it[1], note, ...(ic && ic !== 'bag' || x ? [ic || 'bag'] : []), ...(x ? [x] : [])];
    if (d.c) sys(`${N.gmName()} changed ${was === n ? n : `${was} to ${n}`} in ${c.short}’s inventory.`, 'dm-' + c.player);
    renderAll(); return;
  }
  /* Jake's weapon rules: equip a weapon or armor (fills the card's ratings), and step an ammo count */
  case 'invEquip': { const c = invOwner(d, v); if (!c) break; const r = N.equipRow(c, +d.i); if (!r) break;
    if (r.no) { toast(v, r.no); break; }
    if (d.c) sys(`${N.gmName()}: ${c.short} ${N.invX(c.inv[+d.i]).eq ? 'equipped' : 'put away'} ${c.inv[+d.i][0]}.`, 'dm-' + c.player);
    toast(v, r.ok); renderAll(); return; }
  case 'invAmmo': { const c = invOwner(d, v), row = c?.inv?.[+d.i]; if (!row) break; const x = N.invX(row);
    N.invSetX(row, {am:Math.max(0, Math.min(N.AMMO_MAX, (x.am || 0) + +d.d))}); renderAll(); return; }
  case 'invDel': { ui.invEdit = null; const c = invOwner(d, v), it = c?.inv?.splice(+d.i, 1)[0]; if (it && N.invX(it).eq && !d.nd) N.applyGear(c); if (it && d.c) sys(`${N.gmName()} removed ${it[0]} from ${c.short}’s inventory.`, 'dm-' + c.player); renderAll(); return; }
  /* the GM's item catalog (GM tools > Item catalog): add, edit, delete, and give an item to a character or NPC */
  case 'itKind': ui.itK = val || ''; ui.itC = ''; break;
  case 'itCls': ui.itC = val || ''; break;
  case 'itdSilver': if (ui.itd) ui.itd.silver = ui.itd.silver ? 0 : 1; break;
  case 'itdUniq': if (ui.itd) ui.itd.uniq = ui.itd.uniq ? 0 : 1; break;
  case 'itImport': {
    N.pickFiles('.json,application/json', false, ([f]) => {
      f.text().then(t => { const j = JSON.parse(t), list = Array.isArray(j) ? j : j.items; if (!Array.isArray(list)) throw new Error('no items');
        const r = N.importItems(list); toast(v, `Imported ${r.add} new item${r.add === 1 ? '' : 's'}${r.rep ? `, updated ${r.rep}` : ''}.`); renderAll(); })
        .catch(err => { console.error(err); toast(v, 'That isn’t a Norne items file.'); }); });
    return;
  }
  case 'itNew': ui.itd = {id:null, name:'', kind:ui.itK || 'weapon', ic:'', d:'', gm:'', gearAtk:0, gearRng:0, gearAmmo:0, gearDef:0}; ui.sheet = 'itemEd'; break;
  case 'itEdit': { const it = N.itemById(val); if (!it) break; ui.itd = {ic:'', d:'', gm:'', ...JSON.parse(JSON.stringify(it))}; ui.itd.wkOn = !!ui.itd.wk; ui.sheet = 'itemEd'; break; }
  /* Jake, Dec 2: Edit on an inventory row opens the catalog's full item sheet for that row. A row from the catalog can change
     every copy (the catalog item) or only this one (a solo item kept off the catalog); a hand-made row becomes a solo item */
  case 'invFull': { if (!gm) break; const c = invOwner(d, v), row = c?.inv?.[+d.i]; if (!row) break;
    const x = N.invX(row), it = N.rowItem(row), k = N.rowKind(row);
    const base = it ? JSON.parse(JSON.stringify(it)) : {id:null, name:row[0], kind:k, ic:row[3] && row[3] !== 'bag' && row[3] !== N.itemKind(k)[2] ? row[3] : '', d:row[2] || '', gm:'', ...(x.pic ? {pic:x.pic} : {})};
    ui.itd = {ic:'', d:'', gm:'', ...base, wkOn:!!base.wk, from:it && !it.solo ? it.id : null, scope:it && !it.solo ? 'all' : 'one',
      row:{c:d.c || null, n:d.n || null, i:+d.i, q:row[1], who:c.short || c.name, back:ui.sheet ? {s:ui.sheet, a:ui.sheetArg} : null}};
    ui.pop = null; ui.sheet = 'itemEd'; break; }
  case 'itdScope': if (ui.itd?.row && ui.itd.from) ui.itd.scope = val === 'one' ? 'one' : 'all'; break;
  case 'itRowBack': { const b = ui.itd?.row?.back; ui.itd = null; ui.sheet = b ? b.s : null; if (b) ui.sheetArg = b.a; break; }
  case 'itdWk': if (ui.itd) ui.itd.wkOn = !ui.itd.wkOn; break;
  /* a player taps a Book's locked wiki link on their own card: the GM gets "<name> wants to read <book>" in GM notes (as Lore checks do) */
  case 'bookAsk': { if (gm || N.seeAs) break; const c = N.charOf(v.role), nm = String(val || '').trim().slice(0, 120); if (!c || !nm || !(c.inv || []).some(r => r[0] === nm)) break;
    c.lore = [...(c.lore || []), {id:uid('lr'), a:nm, book:1, t:Date.now()}].slice(-20); ui.bookSent = {...(ui.bookSent || {}), [N.pvKey(nm)]:1};
    toast(v, `Asked ${N.gmName()} to read ${nm}.`); renderAll(); return; }
  case 'itdKind': if (ui.itd) ui.itd.kind = val; break;
  /* notes on the item for some players only (Jake): add one, pick its players, remove it */
  case 'itdPvAdd': if (ui.itd) { if (!ui.itd.pv) ui.itd.pv = []; ui.itd.pv.push({id:uid('pv'), text:'', see:[]}); } break;
  case 'itdPvSee': { const p = (ui.itd?.pv || []).find(x => x.id === d.k); if (!p) break; const s2 = new Set(p.see || []); s2.has(val) ? s2.delete(val) : s2.add(val); p.see = [...s2].sort((a, b) => a.slice(1) - b.slice(1)); break; }
  case 'itdPvDel': if (ui.itd?.pv) ui.itd.pv = ui.itd.pv.filter(x => x.id !== val); break;
  case 'itdIc': if (ui.itd) ui.itd.ic = val; break;
  /* the item's picture (Jack): uploaded from the device, framed square, stored where every player may load it (stores and
     inventories show it); Adjust reframes it, Remove goes back to the placeholder made from its name */
  case 'itdPic': if (!gm) break; pickFramed(v, 'item', (img, f) => { if (!ui.itd) return; ui.itd.pic = N.withFrame(N.storeImg(N.shrink(img, 512, 160000), true), f); render(v); }); return;
  case 'itdPicAdj': if (!gm || !ui.itd?.pic) break; reframe(v, 'item', ui.itd.pic, nu => { if (ui.itd) { ui.itd.pic = nu; render(v); } }); return;
  case 'itdPicDel': if (ui.itd) delete ui.itd.pic; break;
  /* Jake: the made-up picture looks wrong, so step to the next shape the item's words point to (saved with the item) */
  case 'itdPh': if (!gm || !ui.itd) break; ui.itd.phx = N.itemPhNext(ui.itd); break;
  case 'itSave': {
    const d = ui.itd, name = (d?.name || '').trim(); if (!name) break;
    if (!g.items) g.items = [];
    const rw = d.row, solo = !!rw && d.scope === 'one';
    const dup = !solo && N.catItems().find(x => x.id !== d.id && x.name.toLowerCase() === name.toLowerCase());
    if (dup) { toast(v, `There is already an item called ${dup.name}.`); break; }
    /* fields this sheet doesn't show (Jake's rule flags from an items file) are kept as they were */
    const it = {...d, id:solo ? (d.id && N.itemById(d.id)?.solo ? d.id : uid('it')) : d.id || uid('it'), name, kind:N.itemKind(d.kind)[0], ic:d.ic && d.ic !== N.itemKind(d.kind)[2] ? d.ic : '', d:(d.d || '').trim(), gm:(d.gm || '').trim(), cls:(d.cls || '').trim(), disc:(d.disc || '').trim()};
    for (const k of ['row', 'scope', 'from', 'wkOn']) delete it[k];
    if (solo) it.solo = 1; else delete it.solo;
    if (!(it.kind === 'book' && d.wkOn && it.wk && g.wiki.some(e => e.id === it.wk))) delete it.wk;
    for (const k of ['cls', 'disc', 'silver', 'pic', 'phx', 'uniq']) if (!it[k]) delete it[k];
    it.pv = (d.pv || []).map(p => ({id:p.id || uid('pv'), text:String(p.text || '').trim(), see:[...(p.see || [])]})).filter(p => p.text); if (!it.pv.length) delete it.pv;
    for (const [k] of N.ITEM_RATE) if (+d[k] > 0) it[k] = +d[k]; else delete it[k];
    N.ammoFix(it);
    const at = g.items.findIndex(x => x.id === it.id), was = at >= 0 ? g.items[at].name : null; if (at >= 0) g.items[at] = it; else g.items.push(it);
    g.items.sort((a, b) => a.name.localeCompare(b.name));
    /* Jake: the copies already in inventories follow the edit */
    const synced = at >= 0 && !solo ? N.itemSync(it, was) : 0;
    if (rw) { itRowSave(v, it, rw, solo); return; }
    ui.itd = null; ui.sheet = 'items'; if (ui.itK && ui.itK !== it.kind) ui.itK = it.kind;
    toast(v, at >= 0 ? `Saved ${name}.${synced ? ` Updated it in ${synced} inventor${synced === 1 ? 'y' : 'ies'}.` : ''}` : `Added ${name} to the catalog.`); renderAll(); return;
  }
  case 'itDel': {
    const at = (g.items || []).findIndex(x => x.id === val); if (at < 0) break;
    const [it] = g.items.splice(at, 1); ui.itd = null; ui.sheet = 'items';
    toast(v, `Deleted ${it.name} from the catalog. Inventories that have it keep it.`, () => { g.items.splice(at, 0, it); });
    renderAll(); return;
  }
  case 'itGive': { const it = N.itemById(val); if (!it) break; ui.itg = {id:it.id, to:ui.itg?.to && N.itemTo(ui.itg.to) ? ui.itg.to : '', q:1, gear:N.itemCardGears(it).length > 0}; ui.sheet = 'itemGive'; break; }
  case 'itgQ': if (ui.itg) ui.itg.q = Math.max(1, Math.min(9999, ui.itg.q + +d.d)); break;
  case 'itgGear': if (ui.itg) ui.itg.gear = !ui.itg.gear; break;
  case 'itGiveGo': {
    const t = ui.itg, it = t && N.itemById(t.id), who = t && N.itemTo(t.to); if (!it || !who) break;
    if (it.uniq && !uniqMove(v, it, who, d.ok === '1')) return;
    const o = who.o, q = it.uniq ? 1 : Math.max(1, t.q || 1), note = N.invNote(it), ic = it.ic || N.itemKind(it.kind)[2];
    if (!o.inv) o.inv = [];
    const ex = o.inv.find(x => x[0].toLowerCase() === it.name.toLowerCase());
    let row = ex;
    if (ex) { ex[1] += q; if (note) ex[2] = note; if (ic !== 'bag') ex[3] = ic; } else { row = ic !== 'bag' ? [it.name, q, note, ic] : [it.name, q, note]; o.inv.push(row); }
    /* weapons and armor go on the weapons list; ammo and thrown weapons start full */
    N.invSetX(row, {it:it.id, cl:N.itemClass(it), ...(N.itemSlot(it) ? {w:1} : {}), ...(it.ammo && N.invX(row).am == null ? {am:N.AMMO_MAX} : {})});
    const gs = t.gear ? N.itemCardGears(it) : [];
    for (const [k] of gs) o[k] = +it[k];
    if (who.pc) sys(`${N.gmName()} gave ${o.short} ${it.name} ×${q}.${gs.length ? ` ${gs.map(([k, l]) => `${l} rating is now +${+it[k]}`).join(', ').replace(/^./, c => c.toUpperCase())}.` : ''}`, 'dm-' + o.player);
    const back = ui.uniqBack; ui.uniqBack = null; ui.sheet = back ? back.s : 'items'; if (back) ui.sheetArg = back.a;
    toast(v, `Gave ${it.name}${it.uniq ? '' : ` ×${q}`} to ${who.label}.${who.pc ? ' They got a note.' : ''}`); renderAll(); return;
  }
  case 'uniqNo': { const back = ui.uniqBack; ui.uniqBack = null; ui.uniqAsk = null; ui.sheet = back ? back.s : 'itemGive'; if (back) ui.sheetArg = back.a; toast(v, 'Nothing changed.'); break; }
  case 'npcNew': openSheet(v, 'npcNew', d); break;
  /* crowds in a fight (Jake): one member's stats + how many (js/core.js N.tokFromCrowd) */
  case 'crowdNew': if (!gm) break; ui.crowd = {name:'', n:5, from:'', skills:{Fighting:1, Athletics:1}, gearAtk:0, gearRng:0, gearAmmo:0, gearDef:0, side:'foe', place:d.place === '1'}; openSheet(v, 'cbCrowd'); break;
  case 'crN': if (ui.crowd) ui.crowd.n = clamp((ui.crowd.n | 0) + (+d.d || 0), 2, N.CROWD_MAX); break;
  case 'crSide': if (ui.crowd) ui.crowd.side = val; break;
  case 'crSkillDel': if (ui.crowd) delete ui.crowd.skills[val]; break;
  case 'crSkillMv': if (ui.crowd) ui.crowd.skills[val] = N.skillStep(ui.crowd.skills[val], +d.d); break;
  case 'crowdAdd': { const c = ui.crowd; if (!gm || !c || !c.name.trim()) break;
    const t = N.tokFromCrowd({...c, name:c.name.trim()}, c.side || 'foe');
    t.zone = c.place ? cb.zones[0]?.id || null : null; cb.tokens.push(t); N.cbLateInit(t);
    if (cb.state === 'live') fsys(`A crowd of ${t.crowd} ${N.tokName(t)} joins the fight.`);
    ui.crowd = null; ui.sheet = null; toast(v, `${t.crowd} ${N.tokName(t)} added as one crowd${t.zone ? ' to ' + N.zoneOf(t).name : ''}.`); renderAll(); return; }
  /* the GM changes a crowd's size by hand (someone flees, more arrive) */
  case 'tokCrowd': { const t = gm && N.tokById(d.t); if (!N.isCrowd(t)) break; const was = t.crowd | 0;
    t.crowd = clamp(was + (+d.d || 0), 0, N.CROWD_MAX); if (t.crowd > t.crowd0) t.crowd0 = t.crowd;
    if (!t.crowd && !t.out) { t.out = true; if (cb.state === 'live') fsys(`The last of ${N.tokName(t)} is gone. The crowd is taken out.`); }
    else if (t.crowd && t.out && !was) t.out = false;
    renderAll(); return; }
  case 'pcToNpc': if (gm && g.chars[val]) { ui.pop = null; openSheet(v, 'npcNew', {pc:val}); } break;
  case 'npcEdit': openSheet(v, 'npcNew', {edit:val}); break;
  case 'myFace': { const c = N.charOf(v.role); if (c) myFace(v, c, val); return; }
  case 'myFaceNone': { const c = N.charOf(v.role); if (c) myFace(v, c, null); return; }
  case 'myFaceUp': pickFramed(v, 'face', (img, f) => { const c = N.charOf(v.role); if (c) myFace(v, c, N.withFrame(N.shrink(img, 360, 60000), f)); }); return;
  case 'metaUp': pickFramed(v, 'face', (img, f) => metaPic(v, N.withFrame(N.shrink(img, 360, 60000), f))); return;
  case 'metaFrame': { const p = N.metaPic(v.role); if (p) reframe(v, 'face', p, nu => metaPic(v, nu)); return; }
  case 'metaNone': metaPic(v, null); return;
  case 'myFaceFrame': { const c = N.charOf(v.role); if (c?.portrait) reframe(v, 'face', c.portrait, nu => myFace(v, c, nu)); return; }
  case 'ndPortrait': ui.nd.portrait = val; break;
  case 'ndUpload': uploadFace(v, src => { ui.nd.portrait = src; }); return;
  /* other pictures on an NPC card, picked per scene (Jake) */
  case 'ndAltAdd': if ((ui.nd.pics || []).length >= 8) { toast(v, 'Eight other pictures at most.'); break; } uploadFace(v, src => { ui.nd.pics = [...(ui.nd.pics || []), src]; }); return;
  /* aliases on an NPC (Jake): false names and stories, picked per player in Reveal */
  case 'ndJobAdd': { const d2 = ui.nd, L = d2.jobs || (d2.jobs = N.jobsOf(d2)); L.push(''); renderAll(); setTimeout(() => v.root.querySelector(`#ndj-${L.length - 1}-${v.id}`)?.focus(), 30); return; }
  case 'ndJobDel': { const d2 = ui.nd, L = d2.jobs || (d2.jobs = N.jobsOf(d2)); L.splice(+d.n, 1); d2.job = L.map(t => t.trim()).filter(Boolean).join(' · '); break; }
  case 'ndAlAdd': { const al = ui.nd.al = ui.nd.al || {}; (al[val] = al[val] || []).push({id:Date.now().toString(36) + Math.random().toString(36).slice(2, 5), v:''}); break; }
  case 'ndAlDel': if (ui.nd.al?.[val]) ui.nd.al[val].splice(+d.n, 1); break;
  case 'ndAltDel': ui.nd.pics = (ui.nd.pics || []).filter((_, i) => i !== +val); break;
  case 'ndAltMain': { const ps = ui.nd.pics || [], p = ps[+val]; if (!p) break; ps[+val] = ui.nd.portrait; ui.nd.pics = ps.filter(Boolean); ui.nd.portrait = p; break; }
  case 'ndFrame': if (ui.nd?.portrait) reframe(v, 'face', ui.nd.portrait, nu => { ui.nd.portrait = nu; render(v); }); return;
  case 'ndType': ui.nd.type = val; break;
  case 'ndSide': ui.nd.side = !!val; if (!val) ui.nd.lead = ''; break;
  case 'ndSkillDel': delete ui.nd.skills[val]; break;
  case 'ndSkillMv': ui.nd.skills[val] = N.skillStep(ui.nd.skills[val], +d.d); break;
  case 'ndDisc': pickDisc(ui.nd, d.s, val); break;
  case 'ndDiscOther': otherDisc(v, ui.nd, 'ndDisc', d.s); break;
  case 'ndStuntAdd': ui.nd.stunts.push(['','']); break;
  case 'ndStuntDel': ui.nd.stunts.splice(+d.i, 1); break;
  case 'ndStep': ui.nd[d.k] = clamp(ui.nd[d.k] + (+d.d), 0, 10); break;
  case 'npcSave': saveNpc(v); return;
  case 'npcDup': { const n = g.npcs.find(x => x.id === val); if (!n) break; const c = JSON.parse(JSON.stringify(n)); c.id = uid('n'); c.name = n.name + ' (copy)'; g.npcs.push(c); ui.castSel = c.id; toast(v, 'Duplicated.'); renderAll(); return; }
  case 'npcDelGo': { const i = g.npcs.findIndex(x => x.id === val), n = g.npcs[i]; if (!n) break; g.npcs.splice(i, 1); ui.sheet = null; ui.castSel = null; toast(v, `${n.name} deleted.`, () => g.npcs.splice(i, 0, n)); renderAll(); return; }
  /* an NPC's fate points change right on its card, without opening Edit. Secret, so nothing is posted */
  case 'npcFp': { const n = g.npcs.find(x => x.id === d.n); if (!n || !gm) break; n.fp = clamp((+n.fp || 0) + (+d.d), 0, 10); renderAll(); return; }
  /* Gold on a character (data-c) or NPC (data-n) card, whole numbers only, GM only */
  /* Debts (Jake 2026-12-08): several per card, each gold owed to another character */
  /* Pay a debt (Jake 2026-12-13): the GM's Pay goes through at once; the player's Pay asks the GM in GM notes (N.debtNotes),
     who approves or denies it there. Either way it is turned down at once when the debt is more gold than the card holds */
  case 'debtPay': { const o = d.c ? g.chars[d.c] : g.npcs.find(x => x.id === d.n); if (!o) break;
    const x = (o.debts || []).find(y => y.id === d.k); if (!x) break;
    if (gm) { const r = N.debtPay(o, !!d.c, x.id); toast(v, r.err || `${N.debtWho(o)} paid ${N.goldTxt(r.n)} to ${r.to}. Debt cleared.`); renderAll(); return; }
    const me = N.charOf(v.role); if (!me || me.id !== o.id) break;
    const ck = N.debtCheck(o, x); if (ck.err) { toast(v, ck.err); break; }
    if (o.debtAsk && o.debtAsk.k === x.id) { toast(v, 'Already sent. The GM still has to answer.'); break; }
    if (o.debtAsk) { toast(v, 'One payment at a time. The GM still has to answer the last one.'); break; }
    o.debtAsk = {k:x.id, n:ck.n, to:x.to, t:N.now()};
    toast(v, `Sent to ${N.gmName()}. The gold goes to ${N.debtTo(x.to, v)?.name || 'them'} once they approve.`); renderAll(); return; }
  case 'debtOk': case 'debtNo': { const m = gm && g.msgs.find(x => x.id === val), p = m && m.dpay; if (!p || p.st !== 'ask') break;
    const c = g.chars[p.c];
    const q = c?.debtAsk, current = q && q.m === m.id && q.k === p.k && q.to === p.to && q.n === p.n;
    if (current) delete c.debtAsk;
    if (a === 'debtOk') { const r = !c ? {err:'That character card is gone.'} : !current ? {err:'This request is no longer current.'} : N.debtPay(c, true, p.k, p.n, p.to);
      if (r.err) { p.st = 'no'; p.why = r.err; m.text = `${p.who}’s payment to ${p.toName} was turned down: ${r.err}`;
        if (c) sys(`${N.gmName()} couldn’t take ${p.who}’s payment of ${N.goldTxt(p.n)} to ${p.toName}: ${r.err}`, 'dm-' + c.player);
        toast(v, `Turned down: ${r.err}`); renderAll(); return; }
      p.st = 'ok'; m.text = `${p.who} paid ${N.goldTxt(r.n)} to ${r.to}.`;
      toast(v, `${p.who} paid ${N.goldTxt(r.n)} to ${r.to}. Debt cleared.`); renderAll(); return; }
    p.st = 'no'; m.text = `${N.gmName()} turned down ${p.who}’s payment of ${N.goldTxt(p.n)} to ${p.toName}.`;
    if (c) sys(`${N.gmName()} turned down ${p.who}’s payment of ${N.goldTxt(p.n)} to ${p.toName}. The debt stays.`, 'dm-' + c.player);
    renderAll(); return; }
  case 'debtAdd': case 'debt': case 'debtDel': { if (!gm) break; const o = d.c ? g.chars[d.c] : g.npcs.find(x => x.id === d.n); if (!o) break;
    const l = Array.isArray(o.debts) ? o.debts : (o.debts = []);
    if (a === 'debtAdd') { l.push({id:uid('db'), n:0, to:''}); renderAll(); setTimeout(() => v.root.querySelector(`#debt-${CSS.escape(l[l.length - 1].id)}`)?.focus?.(), 30); return; }
    const i = l.findIndex(x => x.id === d.k); if (i < 0) break;
    if (a === 'debtDel') { const x = l[i]; l.splice(i, 1); if (!l.length) delete o.debts; toast(v, 'Debt removed.', () => { (o.debts = o.debts || []).splice(i, 0, x); }); renderAll(); return; }
    l[i].n = clamp((parseInt(l[i].n, 10) || 0) + (+d.d), 0, N.GOLD_MAX); renderAll(); return; }
  case 'gold': { if (!gm) break; const o = d.c ? g.chars[d.c] : g.npcs.find(x => x.id === d.n); if (!o) break; const before = parseInt(o.gold, 10) || 0; o.gold = clamp(before + (+d.d), 0, N.GOLD_MAX); if (d.c) N.purseNote(o, 'gold', before); renderAll(); return; }
  /* Transfer (GM): gold or fate points from one card to another. data-v is who gives ('c:<id>' or 'n:<id>'), data-k what */
  case 'xfer': if (!gm || !N.itemTo(val)) break; ui.pop = null; ui.sheet = 'xfer'; ui.sheetArg = null; ui.xf = {from:val, to:'', k:d.k === 'fp' ? 'fp' : 'gold', q:1}; break;
  case 'xfK': if (ui.xf) { ui.xf.k = val === 'fp' ? 'fp' : 'gold'; ui.xf.q = 1; ui.xf.qs = null; } break;
  case 'xfQ': if (ui.xf) { const r = N.xferInfo(ui.xf); ui.xf.q = Math.max(1, Math.min(r.max || 1, r.q + (+d.d))); ui.xf.qs = null; } break;
  case 'xfAll': if (ui.xf) { ui.xf.q = Math.max(1, N.xferInfo(ui.xf).max); ui.xf.qs = null; } break;
  case 'xfSwap': if (ui.xf) [ui.xf.from, ui.xf.to] = [ui.xf.to, ui.xf.from]; break;
  case 'xfGo': { if (!gm || !ui.xf) break; const r = N.xferInfo(ui.xf); if (!r.a || !r.b || r.err) break;
    const {a, b, k, q, ha, hb} = r, set = (o, n) => { if (k === 'fp') o.fp = n; else o.gold = n; };
    set(a.o, ha - q); set(b.o, hb + q);
    /* Each player character's solo chat gets its line; an NPC's fate points stay unnamed. */
    const other = w => k === 'gold' || w.pc ? w.label : '';
    const na = a.pc ? N.purseNote(a.o, k, ha, {other:other(b)}) : null, nb = b.pc ? N.purseNote(b.o, k, hb, {other:other(a)}) : null;
    const amt = k === 'fp' ? `${q} ${q === 1 ? 'fate point' : 'fate points'}` : N.goldTxt(q);
    ui.xf = null; close();
    toast(v, `${a.label} gave ${amt} to ${b.label}.`, () => {
      if (N.xferBal(a.o, k) !== ha - q || N.xferBal(b.o, k) !== hb + q) return; /* changed again since: leave it */
      set(a.o, ha); set(b.o, hb); [na, nb].forEach(m => m && N.delMsg(m.id)); });
    renderAll(); return; }
  case 'npcStress': { const n = g.npcs.find(x => x.id === d.n); n.stress[d.k][+d.i] = !n.stress[d.k][+d.i]; renderAll(); return; }
  case 'npcToFight': { if (cb.state === 'off') { toast(v, 'Begin a fight first.'); break; } const t = N.cbAddNpc(val, 'foe', cb.zones[0]?.id); toast(v, `${t.name} joins the fight${cb.zones[0] ? ' in ' + cb.zones[0].name : ''}.`); renderAll(); return; }
  /* players and sign-ins */
  case 'admit': { if (gm) N.admit(val).then(n => { if (n) toast(v, `${n} is in. Their seat has an empty card for you to fill.`); render(v); }); break; }
  case 'reject': { const m = N.kick(val); if (m) toast(v, /^p\d+$/.test(m.role) ? `${m.name} no longer has a seat. You can let them back in any time.` : `Turned ${m.name} away.`); ui.sheet = 'players'; break; }
  case 'importLore': {
    N.pickFiles('.json,application/json', false, ([f]) => { toast(v, 'Importing…');
      N.importLore(f).then(dd => { ui.sheet = null; toast(v, `Imported ${dd.wiki.length} wiki entries and ${dd.maps.length} maps.`); if (!ui.mapId) ui.mapId = (g.maps.find(m => m.id === 'norne') || g.maps[0])?.id; renderAll(); })
        .catch(err => { console.error(err); toast(v, 'That isn’t the Norne lore file.'); }); });
    return;
  }
  /* export */
  case 'expCh': { const s = ui.exp.ch; s.has(val) ? s.delete(val) : s.add(val); break; }
  case 'expKind': ui.exp[val] = !ui.exp[val]; break;
  case 'expWhat': ui.exp.what = val; break;
  case 'expCat': { const s = ui.exp.cats; s.has(val) ? s.delete(val) : s.add(val); break; }
  case 'expPaper': { const s = ui.exp.papers; s.has(val) ? s.delete(val) : s.add(val); break; }
  case 'expWhen': {
    const ex = ui.exp, now = Date.now(); ex.when = val; ex.to = '';
    if (val === 'all') ex.from = '';
    else if (val === 'day') ex.from = N.expStamp(now - 864e5);
    else if (val === 'week') ex.from = N.expStamp(now - 7 * 864e5);
    else { const sc = [...g.msgs].reverse().find(m => m.kind === 'scene' && m.scene && !m.quiet && ex.ch.has(m.ch)); ex.from = sc ? N.expStamp(sc.t) : ''; if (!sc) toast(v, 'No scene in the picked chats yet, so this is everything.'); }
    break;
  }
  case 'copyMsg': {
    const m = g.msgs.find(x => x.id === val); ui.pop = null; render(v); if (!m) return;
    const t = N.msgCopyText(m), old = () => { const ta = document.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0'; document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch(err) {} ta.remove(); toast(v, ok ? 'Copied.' : 'Could not copy on this device.'); };
    try { navigator.clipboard.writeText(t).then(() => toast(v, 'Copied.'), old); } catch(err) { old(); }
    return;
  }
  case 'expCopy': {
    const t = v.root.querySelector('#exOut'); if (!t) return;
    const sel = () => { t.select(); toast(v, 'Text selected. Copy it with your keyboard.'); };
    try { navigator.clipboard.writeText(t.value).then(() => toast(v, 'Copied. Paste it wherever you keep notes.'), sel); } catch(err) { sel(); }
    return;
  }
  case 'expDl': {
    const t = v.root.querySelector('#exOut'); if (!t) return;
    const dt = new Date(), p = n => String(n).padStart(2, '0');
    const js = !!ui.exp.json, url = URL.createObjectURL(new Blob([t.value], {type:js ? 'application/json' : 'text/markdown'})), aEl = document.createElement('a');
    aEl.href = url; aEl.download = `norne-${{wiki:'wiki', news:'newspapers'}[ui.exp.what] || 'log'}-${dt.getFullYear()}-${p(dt.getMonth()+1)}-${p(dt.getDate())}.${js ? 'json' : 'md'}`; document.body.appendChild(aEl); aEl.click(); aEl.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000); return;
  }
  /* roll sheet */
  case 'rollWho': { ui.roll.who = val; if (ui.roll.vsNpc && 'npc:' + ui.roll.vsNpc === val) ui.roll.vsNpc = null; const r = N.rollerOf(v, val); ui.roll.skill = Object.entries(r.skills).sort((a,b)=>b[1]-a[1])[0]?.[0] || 'Notice'; ui.roll.target = null; break; }
  case 'rollAct': ui.roll.action = val; if (val === 'defend') { ui.roll.skill = 'Athletics'; } if (val === 'attack') { const r = N.rollerOf(v, ui.roll.who); ui.roll.skill = (r.skills.Shooting||0) > (r.skills.Fighting||0) ? 'Shooting' : 'Fighting'; } break;
  case 'rollTgt': ui.roll.target = val; ui.roll.ctx = 'cb'; break;
  case 'rollDist': ui.roll.dist = +val || 0; break;
  case 'rollBuf': ui.roll.buf = clamp(+val || 0, 0, 6); break;
  case 'rollDeb': ui.roll.deb = clamp(+val || 0, 0, 6); break;
  case 'rollSkill': { const r = ui.roll; r.skill = val; if (val in vsSkillMem) { r.vsSkill = vsSkillMem[val]; const n = N.vsFind(v, r, r.vsNpc); if (n && r.vsSkill) r.opp = (n.skills || {})[r.vsSkill] || 0; } break; }
  case 'rollAll': ui.roll.all = true; break;
  case 'rollOpp': ui.roll.opp = val === 'null' ? null : +val; break;
  case 'rollVsSkill': { const r = ui.roll; r.vsSkill = r.vsSkill === val ? null : val; vsSkillMem[r.skill] = r.vsSkill; vsSkillSave(); const n = N.vsFind(v, r, r.vsNpc); if (n && r.vsSkill) r.opp = n.skills[r.vsSkill] || 0; break; }
  case 'rollAllWho': ui.roll.allWho = !ui.roll.allWho; break;
  case 'rollAllVs': ui.roll.allVs = !ui.roll.allVs; break;
  case 'rollAspOn': ui.roll.aspOn = val || null; break;
  case 'rollVsNpc': { const r = ui.roll; r.vsNpc = val || null; const n = N.vsFind(v, r, r.vsNpc); if (n && r.vsSkill) r.opp = n.skills[r.vsSkill] || 0; break; }
  case 'rollPassive': ui.roll.passive = ui.roll.passive === false; break;
  case 'rollSecret': ui.roll.secret = !ui.roll.secret; break;
  /* Jake 2026-12-03: the outcome notes (tie, miserable fail, with style) and who each is shown to */
  case 'rollONoteSee': case 'rnOSee': { const o = a === 'rnOSee' ? ui.rn?.o : (ui.roll.oNotes || (ui.roll.oNotes = {})); if (!o) break; const x = o[d.k] || (o[d.k] = {t:'', see:[]}), l = x.see || (x.see = []), i = l.indexOf(val); if (i < 0) l.push(val); else l.splice(i, 1); break; }
  case 'rollNoteSee': { const l = ui.roll.noteSee || (ui.roll.noteSee = []), i = l.indexOf(val); if (i < 0) l.push(val); else l.splice(i, 1); break; }
  case 'rnOpen': { if (!gm) break; const n = (g.rnotes || {})[val]; ui.pop = null; ui.rn = {id:val, t:n?.t || '', see:[...(n?.see || [])], o:JSON.parse(JSON.stringify(n?.o || {}))}; ui.sheet = 'rnote'; break; }
  case 'rnSee': { const l = ui.rn?.see; if (!l) break; const i = l.indexOf(val); if (i < 0) l.push(val); else l.splice(i, 1); break; }
  case 'rnSave': { const d = ui.rn; if (!gm || !d) break; g.rnotes = g.rnotes || {};
    const rn = N.rnEntry(d.t, d.see, d.o); if (rn) g.rnotes[d.id] = rn; else delete g.rnotes[d.id];
    const shown = rn && ((rn.t && rn.see.length) || Object.values(rn.o || {}).some(y => y.see.length));
    ui.sheet = null; ui.rn = null; toast(v, rn ? (shown ? 'Notes saved. The players you picked see theirs.' : 'Notes saved. Only you see them.') : 'Notes removed.'); renderAll(); return; }
  case 'rnDel': if (gm && ui.rn) { delete (g.rnotes || {})[ui.rn.id]; ui.sheet = null; ui.rn = null; toast(v, 'Note removed.'); renderAll(); return; } break;
  case 'rollBonus': ui.roll.otherBonus = clamp((+ui.roll.otherBonus || 0) + (+d.d), -4, 10); break;
  case 'doRoll': doRoll(v); return;
  case 'askRoll': askRoll(v, d.id || ui.sheetArg); return;
  case 'askCancel': {
    const wait = gm && N.awaitingFightRoll(cb);
    if (wait && wait.id === d.id) { N.cancelFightRoll(wait); ui.sheet = null; renderAll(); return; }
    break;
  }
  case 'askOpen': ui.sheet = 'askRoll'; ui.sheetArg = d.id; break;
  /* scene sheet */
  case 'sdFor': { const sd = ui.sd, autoDay = sd.date === N.sceneDay(sd.ch); sd.ch = val;
    /* another chat: open its scene to edit, unless the GM is already building a new one */
    if (g.scenes[val] && !(sd.mode === 'new' && sd.touched)) sdLoad(sd, 'edit');
    else { const keep = {title:sd.title, where:sd.where, date:sd.date, tod:sd.tod, art:sd.art, place:sd.place, aspects:sd.aspects, loc:sd.loc, share:sd.share, touched:sd.touched, ...(sd.draft ? {draft:sd.draft, cast:N.withSidekicks(val, sd.cast), extras:sd.extras, cpics:sd.cpics} : {})}; if (autoDay) delete keep.date; /* the day filled in for the old chat follows the new chat's day */ sdLoad(sd, 'new'); if (keep.touched) Object.assign(sd, keep); }
    break; }
  case 'sdMode': sdLoad(ui.sd, val); break;
  case 'sdOneAdd': { const sd = ui.sd, name = (sd.oneName || '').trim(); if (!name) { toast(v, 'Give them a name first.'); break; }
    let x = sd.extras.find(e => e.name.toLowerCase() === name.toLowerCase());
    if (!x) { if (N.npcByName(name)) { toast(v, `${name} already has an NPC card. Pick them under NPCs in this scene.`); break; } x = {id:uid('o'), name, skills:{}}; sd.extras.push(x); }
    if (sd.oneSkill) x.skills[sd.oneSkill] = +sd.oneRate || 0;
    /* a gold balance for the one-off (Jake 2026-12-11): they can pay and win at the minigames with it */
    if (sd.oneGold != null && String(sd.oneGold).trim() !== '') x.gold = Math.min(N.GOLD_MAX, Math.max(0, parseInt(sd.oneGold, 10) || 0));
    sd.oneName = ''; sd.oneSkill = ''; sd.oneGold = ''; break; }
  case 'sdOneDel': ui.sd.extras.splice(+val, 1); break;
  case 'sdSave': { const s = ui.sd; sdKeep(s); if (!editScene(v, s)) { toast(v, 'That scene has ended. Start a new one instead.'); sdLoad(s, 'new'); break; } ui.sheet = null; renderAll(); return; }
  case 'sdTab': ui.sd.tab = val; break;
  case 'sdFold': if (ui.sd) { ui.sheet = 'scenePics'; ui.sheetArg = val === 'up' ? 'up' : 'app'; } break;
  case 'sdPick': {
    let p = null;
    if (val.startsWith('pl:')) { const [, map, pid] = val.split(':'); const mp = g.maps.find(m => m.id === map), pin = mp && mp.pins.find(x => x.id === pid); if (pin) p = {title:pin.label, where:mp.name, place:{map, rx:pin.rx, ry:pin.ry}}; }
    else { const r = g.recent.find(x => x.id === val); if (r) p = {title:r.title, where:r.where, art:r.art, place:r.place}; else { const al = N.ARTLIB.find(x => x.id === val); if (al) p = {title:'', where:'', art:al.art, place:null}; } }
    if (!p) break;
    ui.sd.art = p.art || null; ui.sd.place = p.place || null; ui.sd.touched = true;
    if (p.title && (!ui.sd.title || ui.sd.autoTitle)) { ui.sd.title = p.title; ui.sd.where = p.where || ui.sd.where; ui.sd.autoTitle = true; }
    if (ui.sheet === 'scenePics') ui.sheet = 'scene';
    break;
  }
  case 'sdPickUp': ui.sd.art = val; ui.sd.place = null; ui.sd.touched = true; if (ui.sheet === 'scenePics') ui.sheet = 'scene'; break;
  case 'sdFrame': if (ui.sd?.art) reframePic(v, ui.sd.art); return;
  case 'sdUpload': uploadPicture(v, src => { ui.sd.art = src; ui.sd.place = null; ui.sd.touched = true; ui.sd.tab = 'pics'; if (ui.sheet === 'scenePics') ui.sheet = 'scene'; }); return;
  case 'sdAspAdd': { const t = (ui.sd.newAsp || '').trim(); if (t) { ui.sd.aspects.push({t, free:0, k:uid('a')}); ui.sd.newAsp = ''; } break; }
  case 'sdAspFree': { const a = ui.sd.aspects[+d.i]; a.free = ((a.free || 0) + 1) % 3; break; }
  case 'sdAspDel': ui.sd.aspects.splice(+d.i, 1); break;
  case 'sdCast': { const c = ui.sd.cast, i = c.indexOf(val); if (i >= 0) { c.splice(i, 1); if (ui.sd.picFor === val) ui.sd.picFor = null; break; }
    /* an NPC with other pictures: the GM picks which one first (sdPic adds them) */
    if (N.npcPics(N.npcByName(val)).length > 1) { ui.sd.picFor = ui.sd.picFor === val ? null : val; break; }
    c.push(val); ui.sd.cast = N.withSidekicks(null, c, [val]); break; }
  case 'sdPic': { const sd = ui.sd, name = d.n, n = N.npcByName(name), p = N.npcPics(n)[+val]; if (!p) break;
    sd.cpics = {...(sd.cpics || {}), [name]:p};
    if (!sd.cast.includes(name)) { sd.cast.push(name); sd.cast = N.withSidekicks(null, sd.cast, [name]); }
    if (sd.picFor === name) sd.picFor = null; break; }
  /* Clear all NPCs (Jake 2026-12-13): the NPC cards and the one-off NPCs of this scene; nothing changes until the scene is saved */
  case 'sdCastNone': ui.sd.cast = []; ui.sd.extras = []; ui.sd.picFor = null; break;
  /* NPC folders in the scene's cast picker: open or close one, or pick everyone in it (and the folders inside it) */
  case 'sdDirTog': { const o = ui.sd.dirOpen = ui.sd.dirOpen || {}; o[val] = !o[val]; break; }
  case 'sdCastDir': {
    const names = N.nd.npcs(val).map(n => n.name.trim()).filter(Boolean), c = ui.sd.cast, all = names.every(n => c.includes(n));
    ui.sd.cast = all ? c.filter(n => !names.includes(n)) : [...c, ...names.filter(n => !c.includes(n))];
    if (!all) ui.sd.cast = N.withSidekicks(null, ui.sd.cast, names);
    (ui.sd.dirOpen = ui.sd.dirOpen || {})[val] = true; break;
  }
  case 'sdPost': ui.sd.post = !ui.sd.post; break;
  case 'sdCopyOpen': ui.sd.copy = !ui.sd.copy; break;
  case 'sdCopy': { const s = ui.sd, to = val, g = G(); if (!s.title.trim() || !(s.art || s.place) || !to || to === s.ch) break; const back = castSnap(to);
    if (s.cast.length) g.casts[to] = [...s.cast]; else delete g.casts[to];
    g.cpics = {...(g.cpics || {})}; if (Object.keys(s.cpics || {}).length) g.cpics[to] = {...s.cpics}; else delete g.cpics[to];
    if (s.extras.length) g.extras[to] = s.extras.map(x => ({id:x.id, name:x.name, skills:{...x.skills}, ...(x.gold != null ? {gold:x.gold} : {})})); else delete g.extras[to];
    setScene(v, to, {title:s.title.trim(), where:s.where.trim(), date:s.date.trim(), tod:s.tod || '', art:s.art, place:s.place, aspects:s.aspects.map(a => ({t:a.t, free:a.free || 0, ...(a.on ? {on:a.on} : {})})), loc:s.loc, share:s.share}, true, back);
    const kit = copyKit(s.ch, to), more = [kit.done.length ? 'Also copied: ' + kit.done.join(', ') + '.' : '', kit.kept.length ? `${N.chName(to, 'gm')} already had ${kit.kept.join(' and ')}, so that stays.` : ''].filter(Boolean).join(' ');
    toast(v, `Scene copied to ${N.chName(to, 'gm')}: ${s.title.trim()}${more ? '. ' + more : ''}`);
    ui.sheet = null; renderAll(); return; }
  case 'sdShare': ui.sd.share = !ui.sd.share; break;
  case 'sdLocClear': ui.sd.loc = {c:'', t:'', n:''}; break;
  /* the fog of war tool on the 3D map (js/views.js fowBar): pick a player to see and paint their fog */
  case 'fowTool': ui.fow = ui.fow ? null : {as:'', tool:'show', w:'m'}; break;
  case 'fowAs': if (ui.fow) ui.fow.as = ui.fow.as === val ? '' : val; break;
  case 'fowT': if (ui.fow) ui.fow.tool = val; break;
  case 'fowW': if (ui.fow) { ui.fow.w = val; if (ui.fow.tool === 'move') ui.fow.tool = 'show'; } break;
  case 'fowUndo': { const L = ui.fow && (g.fow || {})[ui.fow.as]; if (L && L.length) { L.pop(); if (N.queueSync) N.queueSync(); } break; }
  case 'sdLocSpot': { const L = ui.sd.loc || (ui.sd.loc = {c:'', t:'', n:''}), pt = g.party; if (L.s) delete L.s; else if (pt.map) L.s = {m:pt.map, rx:pt.rx, ry:pt.ry, l:'Off the road'}; ui.sd.touched = true; break; }
  /* Jake: scene drafts. The GM builds a scene ahead of time, keeps it as a draft (GM-only, not tied to a chat),
     and later loads it here and starts it in whichever chat, party or group they pick. A draft stays until deleted, so it can be used again */
  case 'sdDraftSave': { const s = ui.sd, title = (s.title || '').trim(); if (!title) { toast(v, 'Give the scene a name first.'); break; }
    const L = g.sdrafts || (g.sdrafts = []), old = s.draft && L.find(x => x.id === s.draft);
    const x = {id:old ? old.id : uid('sdr'), title, where:(s.where || '').trim(), date:(s.date || '').trim(), tod:s.tod || '', art:s.art || null, place:s.place || null,
      aspects:s.aspects.map(a => ({t:a.t, free:a.free || 0, ...(a.on ? {on:a.on} : {})})), loc:{...(s.loc || {c:'', t:'', n:''})}, share:s.share !== false,
      cast:[...s.cast], extras:s.extras.map(e => ({id:e.id, name:e.name, skills:{...e.skills}, ...(e.gold != null ? {gold:e.gold} : {})})), cpics:Object.fromEntries(Object.entries(s.cpics || {}).filter(([n]) => s.cast.includes(n))), t:N.now()};
    if (old) Object.assign(old, x); else L.unshift(x);
    ui.sheet = null; toast(v, `${old ? 'Draft updated' : 'Saved as a draft'}: ${title}. Open the scene changer to start it in any chat.`); renderAll(); return; }
  case 'sdDraftLoad': { const s = ui.sd, x = (g.sdrafts || []).find(y => y.id === val); if (!x) break;
    if (g.scenes[s.ch]) s.mode = 'new';
    Object.assign(s, {draft:x.id, msg:null, title:x.title, where:x.where || '', date:x.date || '', tod:x.tod || '', art:x.art || null, place:x.place || null,
      aspects:(x.aspects || []).map(a => ({...a, k:uid('a')})), share:x.share !== false,
      cast:N.withSidekicks(s.ch, [...(x.cast || [])]), extras:(x.extras || []).map(e => ({...e, skills:{...e.skills}})), cpics:{...(x.cpics || {})}, picFor:null, touched:true, autoTitle:false, drafts:false});
    s.loc = {...(x.loc || {c:'', t:'', n:''})};
    toast(v, `Draft loaded: ${x.title}. Pick who it’s for, then start it.`); break; }
  case 'sdDraftDel': { const L = g.sdrafts || [], i = L.findIndex(y => y.id === val); if (i < 0) break;
    const [x] = L.splice(i, 1); if (ui.sd && ui.sd.draft === x.id) { ui.sd.draft = null; if (ui.sd.drafts === false) ui.sd.drafts = true; }
    toast(v, `Draft deleted: ${x.title}`, () => { (g.sdrafts || (g.sdrafts = [])).splice(i, 0, x); N.renderAll(); }); renderAll(); return; }
  case 'sdDrafts': ui.sd.drafts = !ui.sd.drafts; break;
  case 'sdDraftNew': sdLoad(ui.sd, 'new'); break;
  /* the beacon: tap it to open the next map down */
  case 'locGo': { const loc = N.myLoc(v.role, ui.ch), o = loc && loc[val]; if (!o) break;
    const to = o.to && g.maps.find(m => m.id === o.to && seeMap(v, m));
    if (to) { openMapFrom(v, to.id); ui.pop = null; ui.pinSel = null; ui.mapT = null; ui.mapType = 'all'; break; }
    toast(v, val === 's' ? `${o.l}.` : o.to ? `You’re in ${o.l}. ${N.gmName()} hasn’t shared that map yet.` : `You’re in ${o.l}.`); return; }
  case 'locHere': { const loc = N.myLoc(v.role, ui.ch); if (!loc) break;
    if (N.map3dHere && N.map3dHere(v)) { ui.pop = null; if (ui.pinSel) { ui.pinSel = null; render(v); } return; }
    const k = N.LOCK.find(k => loc[k] && g.maps.some(m => m.id === loc[k].m && seeMap(v, m))); if (!k) { toast(v, `You’re in ${N.locText(loc)}.`); return; }
    ui.mapId = loc[k].m; if (ui.mapFl) delete ui.mapFl[loc[k].m]; ui.pop = null; ui.pinSel = null; ui.mapT = null; ui.mapType = 'all'; break; }
  case 'sdApply': { const s = ui.sd, back = castSnap(s.ch); sdKeep(s); setScene(v, s.ch, {title:s.title.trim(), where:s.where.trim(), date:s.date.trim(), tod:s.tod || '', art:s.art, place:s.place, aspects:s.aspects, loc:s.loc, share:s.share}, s.post, back); ui.sheet = null;
    /* the Narrator line that opened this window goes out now, in the chat it was written for */
    if (s.pend && s.pend.ch === s.ch && ui.ch === s.ch && ui.draft.trim() === s.pend.text.trim()) { s.pend = null; send(v, {again:true}); return; }
    renderAll(); return; }
  /* ending a scene takes its banner down and lets its one-off NPCs and NPC list go (Undo brings them back) */
  case 'sdEnd': { const ch = val || ui.sd?.ch; if (!ch || !g.scenes[ch]) { ui.sheet = null; break; }
    ui.sheet = null; endScene(v, ch, false); renderAll(); return; }
  /* fight */
  case 'cbBegin': if (N.metaOnly(val || ui.ch)) { toast(v, `No ${d.k ? d.k + 's' : 'fights'} in ${ (val || ui.ch) === 'table' ? 'Everyone' : N.chName(val || ui.ch, 'gm')}, it’s Meta only. Open a chat that isn’t Meta only to begin one.`); break; } N.cbBegin(val || ui.ch, d.k); close(); ui.tab = 'chat'; ui.ch = N.fightCh(); ui.fightOpen = true; ui.fightPane = 'fight'; ui.cbTool = 'zone'; ui.tokSel = null; renderAll(); return;
  case 'openFight': close(); ui.tab = 'chat'; ui.ch = val || N.fightCh(); focusFight(v); ui.fightOpen = true; ui.fightPane = 'fight'; break;
  case 'closeFight': ui.fightOpen = false; ui.fightPane = 'chat'; ui.tokSel = null; ui.targeting = null; break;
  case 'pane': ui.fightPane = val; ui.targeting = null; break;
  case 'fightTools': ui.fightTools = !ui.fightTools; break;
  case 'watch': ui.watching = true; ui.fightOpen = true; ui.fightPane = 'fight'; ui.tab = 'chat'; ui.ch = N.fightCh(); close(); break;
  case 'join': {
    const c = N.charOf(v.role); if (!c || cb.state !== 'live') break;
    if (!cb.joined.includes(v.role)) cb.joined.push(v.role);
    let t = cb.tokens.find(x => x.kind === 'pc' && x.ref === c.id);
    if (!t) { t = N.tokFromPc(c); cb.tokens.push(t); }
    N.cbLateInit(t);
    if (!t.zone) t.zone = cb.zones[0]?.id;
    if (!cb.invited.includes(c.id)) cb.invited.push(c.id);
    fsys(`${c.short} joins the ${N.kw().w}.`);
    close(); ui.tab = 'chat'; ui.ch = N.fightCh(); ui.fightOpen = true; ui.fightPane = 'fight'; renderAll(); return;
  }
  case 'cbTool': ui.cbTool = val; ui.targeting = null; ui.placing = null; if (val !== 'zone') ui.zoneSel = null; break;
  case 'cbNext': N.cbNext(); ui.targeting = null; renderAll(); return;
  case 'cbNotice': N.cbNotice(); renderAll(); return;
  case 'cbFirst': N.cbFirst(d.t); renderAll(); return;
  case 'cbGo': N.cbGo(); ui.targeting = null; renderAll(); return;
  /* turn order by hand: a draft in the sheet, saved in one go */
  case 'cbOrderOpen': ui.ordDraft = N.order().map(t => t.id); if (!ui.ordDraft.length) ui.ordDraft = cb.tokens.filter(t => t.zone && !t.out).map(t => t.id); ui.sheet = 'cbOrder'; ui.pop = null; break;
  case 'ordMove': { const a = ui.ordDraft || [], i = a.indexOf(val), j = i + (+d.d); if (i < 0 || j < 0 || j >= a.length) break; [a[i], a[j]] = [a[j], a[i]]; break; }
  case 'ordSave': N.cbSetOrder(ui.ordDraft || []); ui.sheet = null; ui.ordDraft = null; renderAll(); return;
  case 'ordNotice': cb.ord = null; cb.lead = null; if (cb.phase === 'pick') cb.turn = 0; ui.sheet = null; fsys(`${N.gmName()} goes back to the Notice roll order.`); renderAll(); return;
  /* teams: the GM adds, renames and removes extra teams and moves people between them */
  case 'teamAdd': { cb.teams = cb.teams || []; const i = cb.teams.length; cb.teams.push({id:N.uid('tm'), name:`Team ${i + 3}`, col:N.TEAMCOL[i % N.TEAMCOL.length]}); renderAll(); return; }
  case 'teamDel': { cb.teams = (cb.teams || []).filter(x => x.id !== val); cb.tokens.forEach(t => { if (t.side === val) t.side = t.kind === 'pc' ? 'ally' : 'foe'; }); if (cb.score) delete cb.score[val]; renderAll(); return; }
  case 'tokTeam': { const t = N.tokById(d.t); if (!t) break; const was = N.teamOf(t).name; t.side = val; if (cb.state === 'live' && was !== N.teamOf(t).name) fsys(`${N.tokName(t)} is now with ${N.teamOf(t).name}.`); renderAll(); return; }
  /* contests */
  case 'ctGoal': cb.goal = +val || 3; renderAll(); return;
  case 'ctBy': cb.scoreBy = val === 'each' ? 'each' : 'team'; cb.score = {}; renderAll(); return;
  case 'ctPt': { cb.score = cb.score || {}; const k = d.k, p = Math.max(0, (cb.score[k] || 0) + (+d.d)); cb.score[k] = p;
    fsys(`${N.gmName()} ${+d.d > 0 ? 'gives' : 'takes'} a point ${+d.d > 0 ? 'to' : 'from'} ${N.ctName(k)}. Score: ${N.ctKeys().map(x => `${N.ctName(x)} ${cb.score[x] || 0}`).join(', ')}.`);
    if (cb.won === k && p < (cb.goal || 3)) cb.won = null; if (!cb.won && p >= (cb.goal || 3)) { cb.won = k; fsys(`${N.ctName(k)} wins the contest!`); }
    renderAll(); return; }
  /* challenges */
  case 'chalAdd': { cb.tasks = cb.tasks || []; const k = {id:N.uid('k'), skill:'Athletics', label:''}; cb.tasks.push(k); if (cb.state === 'live') ui.chalEdit = k.id; renderAll(); return; }
  case 'chalDel': cb.tasks = (cb.tasks || []).filter(x => x.id !== val); ui.chalEdit = null; renderAll(); return;
  case 'chalDone': ui.chalEdit = null; break;
  case 'chalRoll': { const k = (cb.tasks || []).find(x => x.id === val); if (!k) break;
    /* who rolls first: whoever rolled this part before, else the first player character in the challenge */
    const prev = N.chalMsg(k), t = (prev && N.tokOfKey(prev.roll.whoKey)) || cb.tokens.find(x => x.zone && !x.out && x.kind === 'pc') || cb.tokens.find(x => x.zone && !x.out);
    openRoll(v, {who:t ? (t.kind === 'pc' ? 'pc:' + t.ref : 'tok:' + t.id) : null, action:'overcome', ctx:'cb', opp:prev?.roll.oppBase ?? prev?.roll.opp ?? 2, skill:k.skill, chal:k.id}); break; }
  case 'cbCancel': ui.targeting = null; ui.placing = null; break;
  case 'cbAct': {
    const a2 = N.actorTok(v) || (gm ? N.curTok() : null); if (!a2) break;
    const key = a2.kind === 'pc' ? 'pc:' + a2.ref : 'tok:' + a2.id;
    if (val === 'attack' || val === 'move') { ui.targeting = ui.targeting === val ? null : val; ui.tokSel = null; break; }
    if (val === 'event') { openRoll(v, {who:key, action:'overcome', ctx:'cb', event:true}); break; }
    if (val === 'contest') { const sk = N.tokSkills(a2), best = Object.entries(sk).sort((x,y) => y[1]-x[1])[0]?.[0]; openRoll(v, {who:key, action:'overcome', ctx:'cb', contest:true, skill:cb.cskill || best || 'Athletics'}); break; }
    const sk = N.tokSkills(a2), pick = list => list.map(s => [s, sk[s]||0]).sort((x,y) => y[1]-x[1])[0][0];
    openRoll(v, {who:key, action:val, ctx:'cb', opp:2, skill: val === 'advantage' ? pick(['Notice','Provoke','Athletics','Deception','Fighting']) : pick(['Athletics','Strength','Will','Notice'])});
    break;
  }
  case 'cbDefend': cbDefend(v, d.k); return;
  case 'defOther': if (gm) ui.defOther = ui.defOther === d.t ? null : d.t; ui.defAll = false; break;
  case 'defAll': if (gm) ui.defAll = !ui.defAll; break;
  case 'cbStyle': N.cbStyle(val); renderAll(); return;
  case 'cbBoostName': { const b = cb.aspects.find(x => x.boost && !x.t), t = (ui.boostName || '').trim(); if (!b) break; if (!t) { toast(v, 'Give the boost a short name first.'); break; } b.t = t; ui.boostName = ''; fsys(`${b.by}’s boost${b.on ? ` on ${b.on}` : ''}: “${t}”.`); renderAll(); return; }
  case 'cbDrop': if (cb.pending) { const t = N.tokById(cb.pending.def); cb.pending = null; fsys(`${N.gmName()} settles the hit on ${t ? N.tokName(t) : 'them'} by hand.`); } renderAll(); return;
  case 'cbAbsorb': cbAbsorb(v, d.k, +d.i); return;
  case 'tokClose': ui.tokSel = null; break;
  case 'tokFp': { const t = N.tokById(d.t), pool = t && N.tokFpPool(t); if (!pool) return; const o = pool.o, before = o.fp || 0; o.fp = clamp(before + (+d.d), 0, 10);
    /* PC balance notices belong in that character's solo chat; NPC pools stay secret. */
    if (o.fp !== before && pool.pc && !pool.trial) N.purseNote(o, 'fp', before);
    renderAll(); return; }
  case 'tokStress': { const t = N.tokById(d.t), s = N.tokStress(t); s.s[+d.i] = !s.s[+d.i]; renderAll(); return; }
  case 'tokTurn': { if (cb.pending) { const t = N.tokById(cb.pending.def); toast(v, `Settle the hit on ${t ? N.tokName(t) : 'them'} first, or drop it.`); return; } const o = N.order(), i = o.findIndex(t => t.id === d.t); if (i >= 0) { cb.turn = i; cb.acted = false; cb.moved = false; } ui.tokSel = null; ui.sheet = null; renderAll(); return; }
  case 'tokOut': { const t = N.tokById(d.t); t.out = !t.out; if (t.out && cb.state === 'live') fsys(`${N.tokName(t)} is taken out.`); ui.sheet = null; renderAll(); return; }
  case 'tokRemove': { const t = N.cbRemove(d.t); ui.tokSel = null; ui.sheet = null; if (t) toast(v, `${N.tokName(t)} removed from the fight.`); renderAll(); return; }
  case 'cbBg': cb.bg = val; renderAll(); return;
  /* picture shelf on the GM screen */
  case 'picSel': ui.picSel = ui.picSel === val ? null : val; break;
  case 'picUpload': { if (!gm) break; const dir = ui.sheet === 'piclib' && N.plDir(ui.plDir) ? ui.plDir : '';
    uploadMany(v, dir, got => { if (got.length === 1) ui.picSel = got[0].id; if (ui.sheet !== 'piclib' && got.length) openSheet(v, 'piclib', {}); }); return; }
  case 'picLib': if (!gm) break; ui.pop = null; ui.plDir = ui.plDir || ''; if (val) ui.picSel = val; openSheet(v, 'piclib', {v:d.m || ''}); break;
  case 'plDir': ui.plDir = val || ''; ui.plDirEd = false; ui.plDirSee = false; if (ui.picSel && !N.plIn(g.pics.find(x => x.id === ui.picSel), ui.plDir)) ui.picSel = null; break;
  case 'plDirNew': { if (!gm) break; const el2 = v.root.querySelector(`#pldn-${v.id}`), nm = (el2 && el2.value || '').trim().slice(0, 30);
    if (!nm) { ui.plNew = true; render(v); setTimeout(() => v.root.querySelector(`#pldn-${v.id}`)?.focus(), 30); return; }
    const dd = {id:uid('pd'), name:nm}; g.picDirs = [...(g.picDirs || []), dd]; ui.plNew = false;
    const sel = g.pics.find(x => x.id === ui.picSel); if (sel && ui.plFile) { sel.dir = dd.id; toast(v, `Moved to ${nm}.`); } ui.plFile = false;
    ui.plDir = dd.id; renderAll(); return; }
  case 'plDirCancel': ui.plNew = false; ui.plFile = false; break;
  case 'plDirEd': ui.plDirEd = !ui.plDirEd; if (ui.plDirEd) { render(v); setTimeout(() => v.root.querySelector(`#plde-${v.id}`)?.focus(), 30); return; } renderAll(); return;
  case 'plDirDel': { if (!gm) break; const at = (g.picDirs || []).findIndex(x => x.id === val); if (at < 0) break; const [x] = g.picDirs.splice(at, 1);
    const had = g.pics.filter(p => p.dir === x.id); had.forEach(p => delete p.dir); ui.plDir = ''; ui.plDirEd = false;
    toast(v, `Deleted the ${x.name} folder. Its ${had.length} picture${had.length === 1 ? '' : 's'} moved to Unsorted.`, () => { g.picDirs.splice(at, 0, x); had.forEach(p => { p.dir = x.id; }); renderAll(); }); renderAll(); return; }
  /* Jake 2026-12-09: show a library picture (data-k) or a whole folder (data-f) to some players; '*' = all of them or none */
  case 'plSee': { if (!gm) break; const x = d.f ? N.plDir(d.f) : g.pics.find(p => p.id === d.k); if (!x) break; const st = N.seats(), cur = (x.see || []).filter(s => st.includes(s));
    const nu = val === '*' ? (st.every(s => cur.includes(s)) ? [] : [...st]) : cur.includes(val) ? cur.filter(s => s !== val) : [...cur, val];
    if (nu.length) x.see = nu.sort((a2, b) => a2.slice(1) - b.slice(1)); else delete x.see; renderAll(); return; }
  case 'plDirSee': ui.plDirSee = !ui.plDirSee; break;
  case 'plvOpen': ui.sheet = 'plView'; ui.sheetArg = val || ''; break;
  case 'plvDir': ui.plvDir = val || ''; break;
  case 'picChat': { const p = gm && g.pics.find(x => x.id === val); if (!p) break; const fromChat = ui.sheet === 'piclib' && ui.sheetArg === 'chat';
    if (!plSend(v, p, fromChat)) break; toast(v, `Sent to ${N.chName(ui.ch, v.role)}.`); if (fromChat) { ui.sheet = null; ui.picSel = null; } renderAll(); return; }
  case 'picDevice': ui.sheet = null; sendPic(v); return;
  case 'picFight': { const p = g.pics.find(x => x.id === val); if (!p || cb.state === 'off') break; cb.bg = p.src; ui.picSel = null; toast(v, `Fight background changed for ${cb.title}.`); renderAll(); return; }
  case 'picScene': { const p = g.pics.find(x => x.id === val); if (!p) break; ui.picSel = null; openSheet(v, 'scene', {}); Object.assign(ui.sd, {art:p.src, place:null, touched:true, tab:'pics'}); render(v); return; }
  case 'picDel': {
    const i = g.pics.findIndex(x => x.id === val); if (i < 0) break;
    const p = g.pics[i]; let kept = false;
    g.pics.splice(i, 1); ui.picSel = null;
    /* the picture itself is only removed once the Undo has run out */
    toast(v, 'Picture deleted.', () => { kept = true; g.pics.splice(Math.min(i, g.pics.length), 0, p); });
    setTimeout(() => { if (!kept && !g.pics.some(x => samePic(x.src, p.src)) && !picInUse(p.src) && N.dropImg) N.dropImg(p.src); }, 5500);
    renderAll(); return;
  }
  case 'cbBgUpload': uploadPicture(v, src => { cb.bg = src; }); return;
  case 'picFrame': { const p = g.pics.find(x => x.id === val); if (p) reframePic(v, p.src); else if (val === 'fight' && cb.bg) reframePic(v, cb.bg); return; }
  case 'zoneEdit': ui.zoneSel = ui.zoneSel === val && v.dev === 'desktop' ? null : val; ui.cbTool = 'zone'; if (v.dev === 'phone') { ui.sheet = 'zone'; ui.sheetArg = val; } break;
  case 'zoneCol': cb.zones.find(z => z.id === d.z).col = val; renderAll(); return;
  case 'zoneDel': { const i = cb.zones.findIndex(z => z.id === d.z), z = cb.zones[i]; if (!z) return; if (cb.state === 'live' && cb.tokens.some(t => t.zone === z.id)) { toast(v, `Move everyone out of ${z.name} before deleting it.`); return; } cb.zones.splice(i, 1); const moved = cb.tokens.filter(t => t.zone === z.id); moved.forEach(t => t.zone = null); ui.zoneSel = null; ui.sheet = null; toast(v, `Deleted ${z.name}.`, () => { cb.zones.splice(i, 0, z); moved.forEach(t => t.zone = z.id); }); renderAll(); return; }
  /* the 3D fight screen (Test mode fights) */
  case 'f3xPane': ui.f3xPane = ui.f3xPane === val ? null : val; break;
  case 'f3xRail': ui.f3xRail = val; break;
  case 'f3xBig': ui.f3xBig = !ui.f3xBig; break;
  case 'f3xZones': if (!gm || cb.state !== 'setup') break; N.f3xZones(+val); renderAll(); return;
  case 'f3xSeed': if (!gm || cb.state !== 'setup') break; cb.seed3d = Math.floor(Math.random() * 100000); renderAll(); return;
  case 'f3xPlace': { if (!gm) break; const t = N.tokById(d.t); if (!t || !cb.zones.some(z => z.id === d.z)) break; if (cb.state === 'live') N.cbMove(t, d.z); else t.zone = d.z; if (ui.placing === t.id) ui.placing = null; renderAll(); return; }
  case 'cbArea': if (!gm || cb.state !== 'setup') break; cb.area = val; renderAll(); return;
  case 'cbTest': if (!gm || cb.state !== 'setup') break; cb.test = !cb.test;
    if (!cb.test) { delete cb.test; if (g.trialBoards) delete g.trialBoards[cb.id]; } else N.f3xPrep();
    ui.cbTool = 'move'; ui.zoneSel = null; ui.placing = null; renderAll(); return;
  case 'cbFlat': if (!gm || cb.state !== 'setup') break; N.cbFlat(!N.noBoard()); ui.cbTool = 'move'; ui.zoneSel = null; ui.placing = null; renderAll(); return;
  case 'cbQuickZones': N.cbQuickZones(); ui.cbTool = 'move'; renderAll(); return;
  case 'cbInvite': { const i = cb.invited.indexOf(val); if (i >= 0) { cb.invited.splice(i, 1); cb.tokens = cb.tokens.filter(t => !(t.kind === 'pc' && t.ref === val)); if (ui.placing && !N.tokById(ui.placing)) ui.placing = null; if (ui.tokSel && !N.tokById(ui.tokSel)) { ui.tokSel = null; ui.sheet = null; } } else { cb.invited.push(val); cb.tokens.push(N.tokFromPc(g.chars[val])); N.cbPlacePcs(); } renderAll(); return; }
  case 'cbAddNpc': { const t = N.cbAddNpc(val, d.side, d.place ? cb.zones[0]?.id : null); if (!t) break; if (d.place) { ui.sheet = null; toast(v, `${t.name} added${t.zone ? ' to ' + N.zoneOf(t).name : ''}.`); } renderAll(); return; }
  case 'cbAddOnce': { const t = N.cbAddOnce(val, d.side, d.place ? cb.zones[0]?.id : null); if (!t) break; if (d.place) { ui.sheet = null; toast(v, `${t.name} added${t.zone ? ' to ' + N.zoneOf(t).name : ''}.`); } renderAll(); return; }
  case 'foeAll': ui.foeAll = !ui.foeAll; break;
  case 'cbAddFoe': { const t = N.cbAddFoe(+val, d.side, d.place ? cb.zones[0]?.id : null); if (!t) break; if (d.place) { ui.sheet = null; toast(v, `${t.name} added${t.zone ? ' to ' + N.zoneOf(t).name : ''}.`); } renderAll(); return; }
  case 'cbStart': if (N.fightBlocked && N.fightBlocked(cb.ch)) { toast(v, 'To run a fight in a private chat, publish the new security rules first: paste firestore.rules into Firebase > Firestore > Rules, press Publish, then reload.'); break; } N.cbStart(); ui.cbTool = 'move'; ui.zoneSel = null; ui.placing = null; toast(v, N.cbKind() === 'challenge' ? 'The challenge is on. Roll each part when it comes up.' : `The ${N.kw().w} is on. Roll Notice to see who goes first, or set the order by hand.`); renderAll(); return;
  case 'cbCancelSetup': if (cb.test && g.trialBoards) delete g.trialBoards[cb.id]; g.combat = N.freshCombat(); ui.fightPane = 'chat'; ui.fightOpen = true; ui.zoneSel = null; toast(v, `${N.kw().W} setup thrown away.`); renderAll(); return;
  case 'cbEndGo': N.cbEnd(); ui.sheet = null; ui.tokSel = null; ui.targeting = null; ui.watching = false; renderAll(); return;
  case 'cbAspAdd': { const t = (ui.cbAsp || '').trim(); if (t) { const on = ui.cbAspOn && N.tokById(ui.cbAspOn);
    cb.aspects.push(Object.assign({t, free:+ui.cbAspFree || 0}, on ? {onTok:on.id, on:N.tokName(on)} : {}));
    fsys(`${N.gmName()} adds a situation aspect${on ? ` on ${N.tokName(on)}` : ''}: “${t}”${ui.cbAspFree ? `, ${ui.cbAspFree} free invoke${ui.cbAspFree > 1 ? 's' : ''}` : ''}.`); ui.cbAsp = ''; ui.cbAspFree = 0; ui.cbAspOn = null; if (ui.invBack) { ui.sheet = 'invoke'; ui.sheetArg = ui.invBack; ui.invBack = null; } else ui.sheet = null; renderAll(); return; } break; }
  case 'cbAspDel': cb.aspects.splice(+d.i, 1); renderAll(); return;
  case 'cbAspFree': ui.cbAspFree = +val; break;
  case 'cbAspOn': ui.cbAspOn = val || null; break;
  /* the GM's hand-made boost (sheet cbBoost) */
  case 'cbBoPick': ui.cbBo = val || null; if (ui.cbBoOn === ui.cbBo) ui.cbBoOn = null; break;
  case 'cbBoOn': ui.cbBoOn = val || null; break;
  case 'cbBoLast': ui.cbBoLast = +val; break;
  case 'cbBoDel': { const a = cb.aspects[+d.i]; if (!a || !a.boost) break; cb.aspects.splice(+d.i, 1); fsys(`${N.gmName()} takes away ${a.by}’s boost “${a.t}”.`); renderAll(); return; }
  case 'cbBoGive': { const own = ui.cbBo && N.tokById(ui.cbBo), t = (ui.cbBoName || '').trim(); if (!own) break;
    if (!t) { toast(v, 'Give the boost a short name first.'); break; }
    const on = ui.cbBoOn && ui.cbBoOn !== own.id ? N.tokById(ui.cbBoOn) : null, b = N.addBoost(own, on, t);
    if (ui.cbBoLast === 0) { b.keep = true; delete b.left; }
    fsys(`${N.gmName()} gives ${N.tokName(own)} a boost${on ? ` on ${N.tokName(on)}` : ''}: “${t}”, good for one free invoke${b.keep ? '' : ' in their next two rolls'}.`);
    ui.cbBoName = ''; ui.cbBoOn = null; if (ui.invBack) { ui.sheet = 'invoke'; ui.sheetArg = ui.invBack; ui.invBack = null; } else ui.sheet = null; renderAll(); return; }
  /* storefronts (Jake): the GM sets up a store in a chat like a fight; players see it only once it is open */
  case 'shopBegin': { const ch = ui.ch; if (!gm) break;
    if (!N.shopOk(ch)) { toast(v, 'Stores open in a private chat, a group chat or a party that isn’t Meta only, or in GM notes. Open one of those first.'); break; }
    if (!g.shops[ch]) g.shops[ch] = {id:uid('shop'), ch, state:'setup', name:'', pcs:N.chPcs(ch).map(c => c.id), npcs:[], items:[], t:N.now()};
    openSheet(v, 'shop', {c:ch}); renderAll(); return; }
  case 'shopWho': { const s = gm && N.shopOf(d.c); if (!s) break; const [k, id] = String(val).split(/:(.*)/s);
    if (k === 'pc') s.pcs = s.pcs.includes(id) ? s.pcs.filter(x => x !== id) : [...s.pcs, id];
    else { const at = s.npcs.findIndex(n => n.name === id); if (at >= 0) s.npcs.splice(at, 1); else { const n = N.npcByName(id); s.npcs.push({name:id, ...(n?.portrait ? {portrait:n.portrait} : {})}); } }
    renderAll(); return; }
  case 'shopAdd': { const s = gm && N.shopOf(d.c), it = N.itemById(val); if (!s || !it) break;
    const at = s.items.findIndex(x => x.it === it.id);
    if (at >= 0) s.items.splice(at, 1); else s.items.push(N.shopItem(it));
    renderAll(); return; }
  /* the Encounter Wheel (js/wheel.js, sheet 'wheel') */
  case 'whPick': ui.whSel = val; ui.whRes = null; break;
  case 'whNew': { if (!gm) break; const w = {id:uid('wh'), name:'', items:[{id:uid('we'), t:'', w:1}, {id:uid('we'), t:'', w:1}]}; g.wheels = [...(g.wheels || []), w]; ui.whSel = w.id; ui.whRes = null; ui.sheet = 'wheel'; renderAll();
    setTimeout(() => v.root.querySelector(`#whn-${v.id}`)?.focus(), 30); return; }
  case 'whCopy': { const L = g.wheels || [], at = L.findIndex(y => y.id === val); if (!gm || at < 0) break; const src = L[at], nm = (src.name || '').trim() || 'Encounters';
    const w = {id:uid('wh'), name:`${nm} (copy)`.slice(0, 40), items:src.items.map(x => ({id:uid('we'), t:x.t, w:x.w || 1, ...(x.c ? {c:x.c} : {})}))}; L.splice(at + 1, 0, w); g.wheels = L; ui.whSel = w.id; ui.whRes = null; renderAll();
    toast(v, `Copied ${nm}. Change what you need.`); setTimeout(() => { const e = v.root.querySelector(`#whn-${v.id}`); e && (e.focus(), e.select()); }, 30); return; }
  case 'whAdd': { const w = gm && curWheel(v); if (!w) break; const x = {id:uid('we'), t:'', w:1}; w.items.push(x); renderAll(); setTimeout(() => v.root.querySelector(`#wht-${x.id}-${v.id}`)?.focus(), 30); return; }
  case 'whW': { const w = gm && curWheel(v), x = w && w.items.find(y => y.id === val); if (!x) break; x.w = clamp((x.w || 1) + (+d.d || 0), 1, 5); renderAll(); return; }
  /* Jake 2026-12-01: a slice's own colour. whCol opens the palette under that encounter, whColSet picks one ('' = automatic) */
  case 'whCol': ui.whCol = ui.whCol === val ? null : val; break;
  case 'whColSet': { const w = gm && curWheel(v), x = w && w.items.find(y => y.id === val); if (!x) break; const c = N.wheelCol(d.c);
    if (c) x.c = c; else delete x.c; ui.whCol = null; renderAll(); return; }
  case 'whDel': { const w = gm && curWheel(v), at = w ? w.items.findIndex(y => y.id === val) : -1; if (at < 0) break; const [x] = w.items.splice(at, 1);
    if (x.t.trim()) toast(v, `Removed ${x.t.trim()}.`, () => { w.items.splice(at, 0, x); renderAll(); }); renderAll(); return; }
  case 'whRm': { const L = g.wheels || [], at = L.findIndex(y => y.id === val); if (!gm || at < 0) break; const [w] = L.splice(at, 1); ui.whSel = null; ui.whRes = null;
    toast(v, `Deleted the ${w.name || 'encounter'} wheel.`, () => { L.splice(at, 0, w); ui.whSel = w.id; renderAll(); }); renderAll(); return; }
  case 'whSpin': { const w = gm && curWheel(v); if (!w) break; const sp = N.wheelSpin(w.items.map(x => [x.t.trim().replace(/\s+/g, ' '), x.w || 1, N.wheelCol(x.c)]));
    if (!sp || sp.it.length < 2) { toast(v, 'Add at least two encounters first.'); break; }
    const secret = val === 'secret' || ui.ch === 'gm', ch = secret ? 'gm' : ui.ch, nm = (w.name || '').trim() || 'Encounters', won = sp.it[sp.i][0];
    const m = push({ch, kind:'sys', by:'gm', wheel:{n:nm, it:sp.it.map(([t, w, c]) => c ? {t, w, c} : {t, w}), i:sp.i, r:sp.r}, text:`The encounter wheel (${nm}) lands on: ${won}.`});
    ui.whRes = m.id; renderAll(); setTimeout(() => { if (ui.whRes === m.id) renderAll(); }, N.WHEEL_MS + 80); return; }
  /* Jake 2026-11-28: a new item made in the store setup, not taken from the catalog (v.ui.shopNew is the form) */
  case 'shopNew': if (!gm) break; ui.shopNew = {name:'', kind:'other', cls:'', d:'', gm:'', price:'', cat:false}; render(v); setTimeout(() => v.root.querySelector(`#snn-${v.id}`)?.focus(), 30); return;
  case 'shopNewX': ui.shopNew = null; break;
  case 'shopNewCat': if (ui.shopNew) ui.shopNew.cat = !ui.shopNew.cat; return;
  case 'shopNewAdd': { const s = gm && N.shopOf(d.c), f = ui.shopNew, name = (f?.name || '').trim().replace(/\s+/g, ' ').slice(0, 60); if (!s || !name) break;
    if (s.items.some(x => x.name.toLowerCase() === name.toLowerCase())) { toast(v, `${name} is already in the store.`); break; }
    const kind = N.itemKind(f.kind)[0], dd = String(f.d || '').trim().slice(0, 300), gn = String(f.gm || '').trim().slice(0, 600), price = Math.min(N.GOLD_MAX, parseInt(f.price, 10) || 0), cls = N.kindClasses(kind).includes(f.cls) ? f.cls : '';
    let x;
    if (f.cat) { if (!g.items) g.items = [];
      const dup = N.catItems().find(y => y.name.toLowerCase() === name.toLowerCase()); if (dup) { toast(v, `There is already an item called ${dup.name} in the catalog. Add it from the catalog instead.`); break; }
      const it = N.ammoFix({id:uid('it'), name, kind, ic:'', d:dd, ...(gn ? {gm:gn} : {}), ...(cls ? {cls} : {})}); g.items.push(it); x = N.shopItem(it); if (cls && dd) x.d = dd; }
    /* Jake 2026-11-29: GM notes on a store-only item stay on the GM's copy of the store (gm/shops); N.shopOut leaves them out */
    else { const look = {name, kind, d:dd, ...(cls ? {cls} : {})}; x = {k:uid('si'), it:'', name, kind, ic:'', ...(N.itemLook ? {ph:N.itemLook(look)} : {}), d:dd, ...(gn ? {gm:gn} : {}), path:cls, ...(cls ? {cls} : {}), gears:[], price:0, n:1, own:1}; }
    x.price = price; s.items.push(x); ui.shopNew = null;
    toast(v, `${name} is for sale${f.cat ? ' and in the item catalog' : ''}.`); renderAll(); return; }
  case 'shopN': { const s = gm && N.shopOf(d.c), x = s && s.items.find(y => y.k === val); if (!x) break; x.n = clamp(N.shopN(x) + (+d.d || 0), Math.max(1, x.sold | 0), 999); renderAll(); return; }
  case 'shopRm': { const s = gm && N.shopOf(d.c); if (!s) break; const at = s.items.findIndex(x => x.k === val); if (at < 0) break;
    const [x] = s.items.splice(at, 1); toast(v, `${x.name} taken off the shelf.`, () => { s.items.splice(at, 0, x); renderAll(); }); renderAll(); return; }
  case 'shopKind': ui.shopK = val || ''; break;
  case 'storeKind': ui.storeK = val || '';
    /* Jack: a scrolled-down store jumps back up to the top of the picked section, under the tabs */
    requestAnimationFrame(() => { const sb = document.querySelector('.sheet .sh-b'), sec = sb && sb.querySelector('.shop-sec'), tabs = sb && sb.querySelector('.shop-tabs-w');
      if (!sec || !tabs) return; const gap = sec.getBoundingClientRect().top - tabs.getBoundingClientRect().bottom - 8;
      if (gap < 0) sb.scrollTop = Math.max(0, sb.scrollTop + gap); });
    break;
  /* saved storefronts: start from one used here before (or a traveling merchant), mark this one as traveling, forget one */
  case 'shopUse': { const s = gm && N.shopOf(d.c), x = (g.shopLib || []).find(y => y.id === val); if (!s || !x || s.state === 'open') break;
    Object.assign(s, {name:x.name, items:JSON.parse(JSON.stringify(x.items || [])), npcs:JSON.parse(JSON.stringify(x.npcs || [])), travel:!!x.travel, lib:x.id});
    toast(v, `${x.name} is set up again. Change anything before you open it.`); renderAll(); return; }
  /* Jake: change where a saved store is kept (v.ui.slEd = {id, sel}); All saved stores lists stores from every place */
  case 'shopAll': ui.shopAll = !ui.shopAll; ui.slEd = null; break;
  case 'shopLocEd': { const x = val && (g.shopLib || []).find(y => y.id === val); ui.slEd = gm && x && ui.slEd?.id !== x.id ? {id:x.id, sel:{c:'', t:'', n:'', ...(x.sel || N.shopSel(x))}} : null; break; }
  case 'shopLocSave': { const e = ui.slEd, x = gm && e && (g.shopLib || []).find(y => y.id === e.id); if (!x) break;
    const was = {loc:x.loc, locL:x.locL, sel:x.sel}, loc = N.locBuild(e.sel), o = loc && (loc.n || loc.t || loc.c);
    Object.assign(x, {loc:o ? N.locKey(o) : '', locL:loc ? N.locText(loc) : '', sel:loc ? N.locKeys(loc) : {c:'', t:'', n:''}}); ui.slEd = null;
    toast(v, loc ? `${x.name} is now kept in ${x.locL}.` : `${x.name} has no place now.`, () => { Object.assign(x, was); renderAll(); }); renderAll(); return; }
  case 'shopTravel': { const s = gm && N.shopOf(d.c); if (!s) break; s.travel = !s.travel; renderAll(); return; }
  case 'shopForget': { const L = g.shopLib || [], at = L.findIndex(y => y.id === val); if (!gm || at < 0) break;
    const [x] = L.splice(at, 1); toast(v, `${x.name} won’t be offered again.`, () => { L.splice(at, 0, x); renderAll(); }); renderAll(); return; }
  case 'shopGo': { const s = gm && N.shopOf(d.c); if (!s) break; s.name = (s.name || '').trim();
    if (!s.name) { toast(v, 'Give the store a name first.'); break; }
    if (!s.items.length) { toast(v, 'Put at least one item up for sale first.'); break; }
    s.state = 'open'; s.t = N.now(); shopKeep(s);
    push({ch:s.ch, kind:'sys', by:'gm', text:`${s.name} is open for shopping.`, shop:'open', shopName:s.name, shopId:s.id});
    ui.sheet = null; toast(v, s.ch === 'gm' ? `${s.name} is open in GM notes. Only you see it.` : `${s.name} is open. ${s.ch.startsWith('dm-') ? N.chName(s.ch, 'gm') + ' sees' : 'Everyone in ' + N.chName(s.ch, 'gm') + ' sees'} it now.`); renderAll(); return; }
  /* Jake: a player asks to buy an item; nothing is paid until the GM confirms the request in the chat */
  case 'shopBuy': { const s = N.shopOpen(d.c), x = s && s.items.find(y => y.k === val), me = N.charOf(v.role); if (!x || gm || !me || !me.built || hushed(v, s.ch)) break;
    if (!N.shopLeft(x)) { toast(v, `${x.name} is sold out.`); break; }
    const price = +x.price || 0;
    if ((parseInt(me.gold, 10) || 0) < price) { toast(v, `${me.short} doesn’t have enough gold for ${x.name}.`); break; }
    if (N.shopAsk(s.ch, me.id, x.k, 'buy')) { toast(v, 'Already asked. The GM still has to answer.'); break; }
    push({ch:s.ch, kind:'sys', by:v.role, buy:{shop:s.id, k:x.k, it:x.it || '', name:x.name, price, c:me.id, who:me.short, st:'ask'}, text:`${me.short} wants to buy ${x.name} for ${N.goldTxt(price)}.`});
    toast(v, `Sent to the GM. ${x.name} is ${me.short}’s once they confirm, and the gold is paid then.`); renderAll(); return; }
  /* Bargain: tells the GM the character wants to roll a skill to bring the price down */
  case 'shopHaggle': { const s = N.shopOpen(d.c), x = s && s.items.find(y => y.k === val), me = N.charOf(v.role); if (!x || gm || !me || !me.built || hushed(v, s.ch)) break;
    if (N.shopAsk(s.ch, me.id, x.k, 'haggle')) { toast(v, 'Already asked. The GM still has to answer.'); break; }
    push({ch:s.ch, kind:'sys', by:v.role, haggle:{shop:s.id, k:x.k, name:x.name, price:+x.price || 0, c:me.id, who:me.short, st:'ask'}, text:`${me.short} wants to bargain for ${x.name} (${N.goldTxt(+x.price || 0)}).`});
    toast(v, 'The GM got your bargain. They’ll ask for a roll.'); renderAll(); return; }
  /* Jake: a player offers an item from their inventory to the store at a price they name. Nothing changes hands until the
     GM answers in the chat: Buy (gold in, item out) or Bargain (the shopkeeper doesn't like the price; offer again) */
  case 'sellPick': if (gm) break; ui.sellRow = ui.sellRow === val ? null : val; ui.sellPrice = ''; break;
  case 'sellGo': { const s = N.shopOpen(d.c), me = N.charOf(v.role); if (!s || gm || !me || !me.built || hushed(v, s.ch)) break;
    const row = (me.inv || []).find(r => Array.isArray(r) && r[0] === val && r[1] > 0); if (!row) { toast(v, 'That item isn’t in your inventory anymore.'); break; }
    const price = parseInt(v.root.querySelector(`#sellp-${v.id}`)?.value ?? ui.sellPrice, 10);
    if (!Number.isSafeInteger(price) || price < 1) { toast(v, 'Name your price in gold first.'); break; }
    if (N.shopAsk(s.ch, me.id, row[0], 'sell')) { toast(v, 'Already offered. The GM still has to answer.'); break; }
    push({ch:s.ch, kind:'sys', by:v.role, sell:{shop:s.id, k:row[0], name:row[0], price, c:me.id, who:me.short, st:'ask'}, text:`${me.short} offers to sell ${row[0]} to ${s.name || 'the store'} for ${N.goldTxt(price)}.`});
    ui.sellRow = null; ui.sellPrice = '';
    toast(v, `Offer sent. You get ${N.goldTxt(price)} once the GM buys it.`); renderAll(); return; }
  case 'sellOk': { const m = gm && g.msgs.find(x => x.id === val), b = m && m.sell, c = b && g.chars[b.c]; if (!b || b.st !== 'ask') break;
    if (!c) { toast(v, 'That character card is gone.'); break; }
    const i = (c.inv || []).findIndex(r => Array.isArray(r) && r[0].toLowerCase() === b.name.toLowerCase() && r[1] > 0);
    if (i < 0) { toast(v, `${c.short} doesn’t have ${b.name} anymore. Press Bargain to turn the offer down.`); break; }
    const row = c.inv[i], wasEq = N.invX(row).eq || N.invX(row).eq2;
    row[1] -= 1; if (row[1] <= 0) { c.inv.splice(i, 1); if (wasEq) N.applyGear(c); }
    const before = parseInt(c.gold, 10) || 0; c.gold = clamp(before + b.price, 0, N.GOLD_MAX);
    b.st = 'ok'; m.text = `${b.who} sold ${b.name} for ${N.goldTxt(b.price)}.`;
    N.purseNote(c, 'gold', before);
    toast(v, `${c.short} got ${N.goldTxt(b.price)}. ${b.name} left their inventory.`); renderAll(); return; }
  case 'sellNo': { const m = gm && g.msgs.find(x => x.id === val), b = m && m.sell; if (!b || b.st !== 'ask') break;
    b.st = 'no'; m.text = `${N.shopOf(m.ch)?.name || 'The shopkeeper'} doesn’t like the price ${b.who} asked for ${b.name}: Bargain.`;
    renderAll(); return; }
  case 'sellAgain': { const m = g.msgs.find(x => x.id === val), b = m && m.sell, me = N.charOf(v.role); if (!b || gm || !me || me.id !== b.c) break;
    if (!N.shopOpen(m.ch)) { toast(v, 'The store is closed now.'); break; }
    openSheet(v, 'store', {c:m.ch}); ui.sellRow = b.name; ui.sellPrice = ''; renderAll(); return; }
  case 'buyOk': { const m = gm && g.msgs.find(x => x.id === val), b = m && m.buy, c = b && g.chars[b.c]; if (!b || b.st !== 'ask') break;
    if (!c) { toast(v, 'That character card is gone.'); break; }
    const before = parseInt(c.gold, 10) || 0;
    if (before < b.price) { toast(v, `${c.short} has only ${N.goldTxt(before)} now. Decline it, or give them gold first.`); break; }
    const sx = Object.values(g.shops || {}).find(y => y.id === b.shop)?.items.find(y => y.k === b.k);
    if (sx && !N.shopLeft(sx)) { toast(v, `${b.name} is sold out. Add more in the store setup, or decline it.`); break; }
    c.gold = before - b.price; if (sx) sx.sold = (sx.sold | 0) + 1;
    /* an item made in the store setup (not in the catalog) brings its own description and kind along */
    const it = N.itemById(b.it) || N.itemByName(b.name), mk = !it && sx && sx.own, note = it ? N.invNote(it) : mk ? sx.d || '' : '', ic = it ? it.ic || N.itemKind(it.kind)[2] : mk ? N.itemKind(sx.kind)[2] : 'bag';
    if (!c.inv) c.inv = [];
    let row = c.inv.find(x => x[0].toLowerCase() === b.name.toLowerCase());
    if (row) { row[1] += 1; if (note) row[2] = note; if (ic !== 'bag') row[3] = ic; } else { row = ic !== 'bag' ? [b.name, 1, note, ic] : note ? [b.name, 1, note] : [b.name, 1]; c.inv.push(row); }
    if (it) N.invSetX(row, {it:it.id, cl:N.itemClass(it), ...(N.itemSlot(it) ? {w:1} : {}), ...(it.ammo && N.invX(row).am == null ? {am:N.AMMO_MAX} : {})});
    /* a store-only item with a subcategory: its class, kind and slot go on the row (players' devices and sorting read them) */
    else if (mk && sx.cls) { const fk = {cls:sx.cls, kind:sx.kind}, sl = N.itemSlot(fk); N.invSetX(row, {cl:sx.cls, k:N.itemKind(sx.kind)[0], ...(sl ? {sl, w:1} : {}), ...(N.ammoFix({...fk}).ammo && N.invX(row).am == null ? {am:N.AMMO_MAX} : {})}); }
    b.st = 'ok'; m.text = `${b.who} bought ${b.name} for ${N.goldTxt(b.price)}.`;
    N.purseNote(c, 'gold', before);
    toast(v, `${c.short} paid ${N.goldTxt(b.price)}. ${b.name} is in their inventory.`); renderAll(); return; }
  case 'buyNo': { const m = gm && g.msgs.find(x => x.id === val), b = m && (m.buy || m.haggle); if (!b || (m.buy ? b.st !== 'ask' : b.st === 'done')) break;
    if (m.buy) { b.st = 'no'; m.text = `${N.gmName()} turned down ${b.who}’s purchase of ${b.name}.`; } else b.st = 'done';
    renderAll(); return; }
  case 'haggleRoll': { const m = gm && g.msgs.find(x => x.id === val), b = m && m.haggle; if (!b) break;
    if (b.st === 'ask') b.st = 'roll';
    openRoll(v, {who:'pc:' + b.c, action:'overcome', skill:'Rapport'}); return; }
  /* ---------- crafting sessions (Jake) ---------- */
  case 'craftBegin': { const ch = ui.ch; if (!gm) break;
    if (!N.craftOk(ch)) { toast(v, 'Crafting happens in a private chat, a group chat or a party that isn’t Meta only, or in GM notes. Open one of those first.'); break; }
    if (!g.crafts[ch]) { const f = N.sceneFolk(ch), pcs = N.chPcs(ch).map(c => c.id);
      g.crafts[ch] = {id:uid('craft'), ch, pcs, npcs:f.npcs.map(n => n.id), by:pcs.length === 1 ? 'pc:' + pcs[0] : '', use:{}, make:'', q:1, diff:2, mod:0, t:N.now()}; }
    openSheet(v, 'craft', {c:ch}); renderAll(); return; }
  case 'craftWho': { const cr = gm && N.craftOf(d.c); if (!cr) break; const [k, id] = String(val).split(/:(.*)/s), l = k === 'pc' ? 'pcs' : 'npcs';
    cr[l] = cr[l].includes(id) ? cr[l].filter(x => x !== id) : [...cr[l], id];
    if (!cr[l].includes(id)) { if (cr.by === val) cr.by = ''; const o = (k === 'pc' ? 'c:' : 'n:') + id + '|'; for (const u of Object.keys(cr.use)) if (u.startsWith(o)) delete cr.use[u]; }
    renderAll(); return; }
  case 'craftBy': { const cr = gm && N.craftOf(d.c); if (!cr) break; cr.by = val; renderAll(); return; }
  case 'craftUse': { const cr = gm && N.craftOf(d.c), x = cr && N.craftPool(cr).find(y => y.key === val); if (!x) break;
    const n = clamp(x.use + (+d.d || 0), 0, +x.row[1] || 0); if (n) cr.use[x.key] = n; else delete cr.use[x.key]; renderAll(); return; }
  case 'craftAll': { const cr = gm && N.craftOf(d.c), x = cr && N.craftPool(cr).find(y => y.key === val); if (!x) break;
    if (x.use >= (+x.row[1] || 0)) delete cr.use[x.key]; else cr.use[x.key] = +x.row[1] || 0; renderAll(); return; }
  case 'craftMake': { const cr = gm && N.craftOf(d.c); if (!cr || !N.itemById(val)) break; cr.make = val; openSheet(v, 'craft', {c:cr.ch}); renderAll(); return; }
  case 'craftKind': ui.craftK = val || ''; break;
  case 'craftQ': { const cr = gm && N.craftOf(d.c); if (!cr) break; cr.q = clamp((+cr.q || 1) + (+d.d || 0), 1, 999); renderAll(); return; }
  case 'craftDiff': { const cr = gm && N.craftOf(d.c); if (!cr) break; cr.diff = val === 'none' ? null : clamp(+val || 0, -1, 12); renderAll(); return; }
  case 'craftMod': case 'craftBuf': case 'craftDeb': { const cr = gm && N.craftOf(d.c); if (!cr) break;
    let [b, e] = N.bufDeb(cr); if (a === 'craftDeb') e = clamp(+val || 0, 0, 6); else b = clamp(+val || 0, 0, 6);
    cr.buf = b; cr.deb = e; cr.mod = b - e; renderAll(); return; }
  case 'craftEnd': { const ch = d.c, cr = gm && N.craftOf(ch); if (!cr) break; delete g.crafts[ch]; ui.sheet = null;
    toast(v, 'Crafting setup deleted.', () => { g.crafts[ch] = cr; renderAll(); }); renderAll(); return; }
  /* Roll Crafting: the roll goes in the chat, the ingredients are used up whatever it shows, and a success puts the product
     straight into the crafter's inventory. A tie waits for the GM's pick; with style the GM settles the extra by hand */
  case 'craftGo': { const cr = gm && N.craftOf(d.c); if (!cr) break;
    const who = N.craftOwners(cr).find(w => w.roller === cr.by), it = N.itemById(cr.make);
    if (!who) { toast(v, 'Pick who does the crafting first.'); break; }
    if (!it) { toast(v, 'Pick what they are making from the item catalog first.'); break; }
    const sk = +(who.o.skills || {}).Crafting || 0, mod = clamp(+cr.mod || 0, -6, 6), q = clamp(+cr.q || 1, 1, 999);
    const roll = {who:who.name, whoKey:who.roller, skill:'Crafting', bonus:sk + mod, action:'Overcome', target:null, opp:cr.diff == null ? null : clamp(+cr.diff || 0, -1, 12), dice:N.rollDice(), invokes:[], craft:cr.id};
    if (mod) roll.mod = mod; { const [b, e] = N.bufDeb(cr); if (b) roll.buf = b; if (e) roll.deb = e; }
    const ch = cr.ch === 'gm' ? 'gm' : cr.ch, rm = push({ch, kind:'roll', by:v.role, roll});
    if (who.o.portrait) rm.pt = who.o.portrait;
    /* the ingredients go whatever the roll shows */
    const used = [];
    for (const x of N.craftUsed(cr)) { const row = x.row; row[1] -= x.use; used.push([row[0], x.use, x.w.name]);
      if (row[1] <= 0) { const at = x.w.o.inv.indexOf(row); if (at >= 0) x.w.o.inv.splice(at, 1); if (N.invX(row).eq) N.applyGear(x.w.o); } }
    /* no difficulty: nothing to beat, so it waits for the GM's pick like a tie */
    const o = N.outcome(roll) || {k:'tie'}, st = o.k === 'fail' ? 'fail' : o.k === 'tie' ? 'tie' : 'ok';
    const card = {id:cr.id, roll:rm.id, who:who.name, by:who.k, it:it.id, name:it.name, ic:it.ic || N.itemKind(it.kind)[2], q, used, st, style:o.k === 'style', given:false, ...(roll.opp == null ? {nod:1} : {})};
    const m = push({ch, kind:'sys', by:'gm', craft:card, text:''});
    if (st === 'ok') craftGive(m);
    m.text = craftText(card);
    delete g.crafts[cr.ch]; ui.sheet = null; v.ui.fresh = rm.id; v.ui.stick = true;
    toast(v, st === 'ok' ? `${who.name} made ${it.name} ×${q}. It’s in their inventory.${card.style ? ' With style: grant more, or give some ingredients back.' : ''}` : st === 'tie' ? (card.nod ? `${who.name} rolled ${sgn(N.rollTotal(roll))}. Pick how it ends on the crafting card.` : 'A tie. Pick how it ends on the crafting card.') : `${who.name} failed. The ingredients are used up.`);
    renderAll(); return; }
  case 'craftTie': { const m = gm && g.msgs.find(x => x.id === d.m), c = m && m.craft; if (!c) break;
    if (val === 'ok' && !c.given) craftGive(m); if (val !== 'ok' && c.given) craftTake(m);
    c.st = val === 'ok' ? 'ok' : val === 'hand' ? 'hand' : 'fail'; c.pick = true; m.text = craftText(c);
    if (val === 'hand') toast(v, `Settle it by hand: give ${c.who} what they made from the Item catalog or their inventory.`);
    renderAll(); return; }
  /* an invoke or shifts after the roll changed its result: the GM brings the crafting card in line with it */
  case 'craftRe': { const m = gm && g.msgs.find(x => x.id === d.m), c = m && m.craft, r = c && g.msgs.find(x => x.id === c.roll); if (!c || !r || c.pick) break;
    const o = N.outcome(r.roll); if (!o) break; const st = o.k === 'fail' ? 'fail' : o.k === 'tie' ? 'tie' : 'ok';
    if (st === 'ok' && !c.given) craftGive(m); if (st !== 'ok' && c.given) craftTake(m);
    c.st = st; c.style = o.k === 'style'; m.text = craftText(c); renderAll(); return; }
  /* End shopping takes the store down for the players (Undo puts it back); a store still being set up is just deleted */
  case 'shopEnd': { const ch = d.c, s = gm && N.shopOf(ch); if (!s) break; delete g.shops[ch]; ui.sheet = null;
    const note = s.state === 'open' ? push({ch, kind:'sys', by:'gm', text:`Shopping at ${s.name} is over.`, shop:'end', shopName:s.name, shopId:s.id}) : null;
    toast(v, note ? `Shopping at ${s.name} ended.` : 'Store deleted.', () => { if (note) N.delMsg(note.id); g.shops[ch] = s; renderAll(); }); renderAll(); return; }
  }
  render(v);
}

/* crafting: the line a crafting card leaves in exports and notifications, and putting the product in (or back out of) the crafter's inventory */
function craftText(c){
  const what = `${c.name} ×${c.q}`;
  return c.st === 'ok' ? `${c.who} crafted ${what}${c.style ? ' with style' : ''}.` : c.st === 'tie' ? `${c.who}’s crafting of ${what} ${c.nod ? 'has no difficulty' : 'is a tie'}. The GM decides.`
    : c.st === 'hand' ? `${c.who}’s crafting of ${what}: the GM settles it by hand.` : `${c.who} failed to craft ${what}. The ingredients are used up.`;
}
function craftGive(m){
  const c = m.craft, o = N.craftOwner(c.by), it = N.itemById(c.it); if (!o) return;
  const note = it ? N.invNote(it) : '', ic = it ? it.ic || N.itemKind(it.kind)[2] : c.ic || 'bag';
  if (!o.inv) o.inv = [];
  let row = o.inv.find(x => it && N.invX(x).it === it.id) || o.inv.find(x => x[0].toLowerCase() === c.name.toLowerCase());
  if (row) { row[1] += c.q; if (note) row[2] = note; if (ic !== 'bag') row[3] = ic; } else { row = ic !== 'bag' ? [c.name, c.q, note, ic] : note ? [c.name, c.q, note] : [c.name, c.q]; o.inv.push(row); }
  if (it) N.invSetX(row, {it:it.id, cl:N.itemClass(it)});
  if (it && N.itemSlot(it)) N.invSetX(row, {w:1, ...(it.ammo && N.invX(row).am == null ? {am:N.AMMO_MAX} : {})});
  c.given = true;
}
function craftTake(m){
  const c = m.craft, o = N.craftOwner(c.by), at = o && (o.inv || []).findIndex(x => x[0].toLowerCase() === c.name.toLowerCase());
  if (o && at >= 0) { const row = o.inv[at]; row[1] -= c.q; if (row[1] <= 0) { o.inv.splice(at, 1); if (N.invX(row).eq) N.applyGear(o); } }
  c.given = false;
}
function openSheet(v, s, d={}){
  const g = G(), ui = v.ui;
  ui.sheet = s; ui.sheetArg = d.c || d.v || null;
  /* Next day starts on the day after the last one posted in this chat (or, failing that, in any chat) */
  if (s === 'nextDay') { const last = [...g.msgs].reverse(), here = last.find(m => m.day && m.ch === ui.ch) || last.find(m => m.day);
    const nx = here && N.dayAfter(here.day); ui.nday = nx ? {...nx, u:false, from:true} : {w:0, d:1, m:0, y:here?.day?.y || '', u:!!here?.day?.u}; }
  if (s === 'cbBoost') { ui.cbBo = d.c || null; ui.cbBoOn = null; ui.cbBoName = ''; ui.cbBoLast = 2; }
  if (s === 'grpEdit') { const gr = d.v && g.groups.find(x => x.id === d.v); ui.gd = gr ? {id:gr.id, name:gr.name, seats:[...gr.seats], party:!!gr.party, meta:!!gr.meta, pic:gr.pic || null} : {id:null, name:'', seats:[], party:!!d.party, meta:false, pic:null}; }
  if (s === 'scene') {
    const ch = ui.ch === 'gm' ? 'table' : ui.ch;
    ui.sd = {ch, post:true, tab:g.recent.length ? 'recent' : 'pics', newAsp:'', castQ:'', oneName:'', oneSkill:'', oneRate:'2'};
    sdLoad(ui.sd, g.scenes[ch] ? 'edit' : 'new');
  }
  if (s === 'pcEdit') {
    const c = g.chars[d.v];
    ui.pd = JSON.parse(JSON.stringify(c));
    ui.pd.isNew = !c.built;
    { const x = (g.pcx || {})[d.v] || {}; ui.pd.al = JSON.parse(JSON.stringify(x.al || {})); ui.pd.pics = [...(x.pics || [])]; }
    if (!c.built) Object.assign(ui.pd, {name:'', short:'', portrait:null, hc:'', trouble:''});
    /* older cards had a high concept and trouble; they become Aspect 1 and 2 */
    ui.pd.aspects = N.pcAspects(ui.pd); ui.pd.hc = ''; ui.pd.trouble = '';
    ui.pd.disc = JSON.parse(JSON.stringify(c.disc || {}));
    while (ui.pd.aspects.length < 3) ui.pd.aspects.push('');
    ui.sheetArg = d.v;
  }
  if (s === 'npcNew') {
    const n = d.edit && g.npcs.find(x => x.id === d.edit);
    ui.nd = n ? Object.assign(JSON.parse(JSON.stringify(n)), {edit:n.id}) : {name:'', race:'', nat:'', job:'', age:'', disc:{}, hc:'', trouble:'', aspects:[], type:'supporting', skills:{}, stunts:[], magic:'', bio:'', notes:'', refresh:3, fp:3, portrait:null, from:d.from || null, dir:ui.tab === 'cast' && N.nd.byId(ui.npcDir) ? ui.npcDir : null};
    /* "Copy as NPC" on a PC's card: a new NPC card filled from the PC's sheet, saved only when the GM presses Save */
    const pc = !n && d.pc && g.chars[d.pc];
    if (pc) { const c = JSON.parse(JSON.stringify(pc)), extra = [c.people ? `Important people: ${c.people}` : '', c.invText ? `Inventory notes: ${c.invText}` : ''].filter(Boolean).join('\n\n');
      Object.assign(ui.nd, {name:`${c.name || c.short} (copy)`, race:c.race || '', nat:c.nat || '', age:c.age || '', gen:N.genOf(c), hc:c.hc || '', trouble:c.trouble || '', aspects:c.aspects || [], skills:c.skills || {}, disc:c.disc || {},
        stunts:c.stunts || [], magic:c.magic || '', bio:c.bio || '', notes:extra, refresh:c.refresh ?? 3, fp:c.fp ?? 3, portrait:c.portrait || null, type:'supporting',
        gearAtk:c.gearAtk || 0, gearDef:c.gearDef || 0, gearRng:c.gearRng || 0, gearAmmo:c.gearAmmo || 0, inv:c.inv || [], gold:c.gold || 0, copyOf:c.id});
      { const x = (g.pcx || {})[c.id]; if (x) { ui.nd.al = JSON.parse(JSON.stringify(x.al || {})); ui.nd.pics = [...(x.pics || [])]; } } }
    ui.nd.from = d.from || null;
    /* NPC aspects are Aspect 1, 2, 3 too; an old high concept and trouble become the first two */
    ui.nd.aspects = N.pcAspects(ui.nd); ui.nd.hc = ''; ui.nd.trouble = '';
    while (ui.nd.aspects.length < 3) ui.nd.aspects.push('');
  }
  if (s === 'wEdit') {
    const e = d.v && g.wiki.find(x => x.id === d.v);
    ui.wd = e ? {id:e.id, title:e.title, cat:e.cat, summary:e.summary || '', info:(e.info||[]).map(i => i.join(': ')).join('\n'), body:(e.body||[]).join('\n\n'), gm:!!e.gm, see:[...(e.see || [])], imgs:N.wikiPics(e).map(p => ({...p})), car:e.car ? {...e.car} : null, parts:N.wikiParts(e).map(p => ({...p, id:p.id === 'sec' ? uid('s') : p.id, to:N.partTo(p), see:[...(p.see || [])], imgs:(p.imgs || []).map(x => ({...x})), car:p.car ? {...p.car} : null}))}
              : {id:null, title:'', cat:ui.wikiCat || (N.cats().find(c => c.name === 'People') || N.cats()[0] || {name:'People'}).name, summary:'', info:'', body:'', gm:false, imgs:[], parts:[]};
  }
  if (s === 'wCats') { ui.cd = N.catNames(g.wiki).map(name => ({from:name, name, ic:N.catIcon(name)})); ui.cdIc = null; }
  if (s === 'wipe') ui.wipe = {ch:null, step:1, ok:false, typed:''};
  if (s === 'grpDel') {
    const gr = g.groups.find(x => x.id === d.c);
    if (!isGM(v) || !gr) { ui.sheet = null; return; }
    ui.sheet = 'wipe';
    ui.wipe = {ch:'grp-' + gr.id, drop:gr.id, step:2, ok:false, typed:''};
  }
  if (s === 'export') ui.exp = {ch:new Set(N.channelsFor('gm').filter(c => c !== 'gm')), rp:true, roll:true, meta:false, when:'all', from:'', to:'',
    what:'log', cats:new Set(N.cats().map(c => c.name)), wgm:true, papers:new Set(N.papers().map(p => p.name))};
}
N.openSheet = openSheet;
/* The log's text filters must never hide records from a pre-wipe download. Capture
   the selected channel only, serialize each line before any asynchronous reads,
   and require a fresh confirmation if the chat changes during download. */
function releaseArchive(w){
  if (w?.url) { URL.revokeObjectURL(w.url); w.url = null; }
  if (w) { w.lines = null; w.requested = false; }
}
function archiveCurrent(w) {
  if ((w.url || (w.drop && w.lines?.length === 0)) && N.chatMatches(w.ch, w.lines)) return true;
  w.step = 2; w.ok = false; w.typed = ''; releaseArchive(w);
  w.report = N.allFights()[w.ch] ? 'End the fight before deleting this chat.' :
    'The chat changed or is still syncing. Check it and save a fresh copy.';
  return false;
}
async function prepareArchive(v, w) {
  const ch = w.ch, rows = G().msgs.filter(m => m.ch === ch);
  if (!isGM(v) || !N.chatReady() || !rows.length) {
    w.report = 'Wait for the chat to finish loading before saving it.'; render(v); return;
  }
  const current = () => v.ui.sheet === 'wipe' && v.ui.wipe === w && w.ch === ch && isGM(v);
  releaseArchive(w); w.busy = true; w.ok = false; w.report = ''; render(v);
  try {
    const files = new Set(), header = {format:'norne-chat', version:1, exported:new Date().toISOString(),
      channel:ch, name:N.chName(ch,'gm'), count:rows.length};
    const parts = [JSON.stringify(header).slice(0,-1), ',"messages":['];
    const lines = [];
    let inline = 0, linked = 0;
    rows.forEach((m, i) => {
      if (i) parts.push(',');
      lines.push(JSON.stringify(m)); parts.push(lines[i]);
      if (m.kind === 'gif') linked++;
      if (m.kind !== 'pic') return;
      const src = N.picBase(m.pic?.u);
      if (src.startsWith('fs:')) files.add(src);
      else if (src.startsWith('data:image/')) inline++;
      else if (src) linked++;
      else throw new Error('Missing picture');
    });
    parts.push('],"pictures":{');
    let saved = 0;
    for (const src of files) {
      const image = await N.archiveImage(src.slice(3));
      if (!current()) return;
      if (!image.startsWith('data:image/')) throw new Error('Missing stored image');
      if (saved++) parts.push(',');
      parts.push(JSON.stringify(src), ':', JSON.stringify(image));
    }
    parts.push('}}');
    if (!current()) return;
    w.lines = lines;
    w.url = URL.createObjectURL(new Blob(parts, {type:'application/json'}));
    if (!archiveCurrent(w)) return;
    w.report = `${rows.length} messages · ${inline + saved} embedded pictures · ${linked} media links.`;
  } catch (error) {
    if (current()) w.report = 'Archive incomplete. Check your connection and try again before wiping.';
  } finally {
    if (current()) { w.busy = false; render(v); }
  }
}
/* the typed name has to match the chat's name exactly (any capitals) before a wipe is allowed */
N.wipeMatch = w => !!(w && w.ch) && (w.typed || '').trim().toLowerCase() === N.chName(w.ch, 'gm').trim().toLowerCase();

/* the scene sheet edits the chat's scene in place (edit) or starts a fresh one (new) */
function sdLoad(sd, mode){
  const g = G(), cur = g.scenes[sd.ch];
  sd.mode = cur ? mode : 'new'; sd.touched = false; sd.autoTitle = false; sd.draft = null;
  /* the location: an edit shows the scene's own; a new scene starts where the last one was */
  const curLoc = cur ? cur.loc || g.hlocs[cur.msg] || null : null;
  sd.loc = N.locKeys(curLoc); sd.share = cur ? !!cur.loc || !curLoc : true;
  if (sd.mode === 'edit') Object.assign(sd, {msg:cur.msg, title:cur.title, where:cur.where || '', date:cur.date || '', tod:cur.tod || '', art:cur.art || null, place:cur.place || null,
    aspects:(cur.aspects || []).map((a, i) => ({...a, k:a.k ?? String(i)})), cast:[...(N.castOf(sd.ch) || [])], extras:N.extrasOf(sd.ch).map(x => ({...x, skills:{...x.skills}})), cpics:{...((g.cpics || {})[sd.ch] || {})}});
  else Object.assign(sd, {msg:null, title:'', where:'', date:N.sceneDay(sd.ch), tod:'', art:null, place:null, aspects:[], cast:cur ? [] : [...(N.castOf(sd.ch) || [])], extras:cur ? [] : N.extrasOf(sd.ch).map(x => ({...x, skills:{...x.skills}})), cpics:cur ? {} : {...((g.cpics || {})[sd.ch] || {})}});
  sd.picFor = null;
  /* Jake's sidekicks: a new scene starts with the sidekicks of the characters in it (the GM can untick them) */
  if (sd.mode === 'new') sd.cast = N.withSidekicks(sd.ch, sd.cast);
}
function sdKeep(s){
  const g = G();
  if (s.cast.length) g.casts[s.ch] = [...s.cast]; else delete g.casts[s.ch];
  if (s.extras.length) g.extras[s.ch] = s.extras.map(x => ({id:x.id, name:x.name, skills:{...x.skills}, ...(x.gold != null ? {gold:x.gold} : {})})); else delete g.extras[s.ch];
  /* the picture picked for each NPC in this scene (only those still in it, and only real choices) */
  const pk = {}; for (const [nm, p] of Object.entries(s.cpics || {})) if (s.cast.includes(nm) && N.npcPics(N.npcByName(nm)).includes(p) && p !== N.npcByName(nm)?.portrait) pk[nm] = p;
  g.cpics = {...(g.cpics || {})}; if (Object.keys(pk).length) g.cpics[s.ch] = pk; else delete g.cpics[s.ch];
}
function sceneRecent(sc){
  const g = G(); if (!sc.title) return;
  const key = sc.title.toLowerCase();
  g.recent = [{id:uid('r'), title:sc.title, where:sc.where, art:sc.art, place:sc.place}, ...g.recent.filter(r => r.title.toLowerCase() !== key)].slice(0, 6);
}
/* fixing up a scene changes its own message: no new scene line, nobody is pinged, and spent free invokes stay spent */
function editScene(v, s){
  const g = G(), m = g.msgs.find(x => x.id === s.msg && x.kind === 'scene'); if (!m) return false;
  const loc = N.locBuild(s.loc || {});
  if (loc && !s.share) G().hlocs[m.id] = loc; else delete G().hlocs[m.id];
  m.scene = {title:s.title.trim(), where:s.where.trim(), date:s.date.trim(), ...(N.todOf(s.tod) ? {tod:s.tod} : {}), art:s.art || null, place:s.place || null, ...(loc && s.share ? {loc} : {}), aspects:s.aspects.map(a => ({t:a.t, free:a.free || 0, k:a.k ?? uid('a'), ...(a.on ? {on:a.on} : {})}))};
  N.invalidateScenes(); sceneRecent(m.scene);
  toast(v, `Scene updated: ${m.scene.title}`);
  return true;
}
/* a narrator line moved the scene: same scene message, new place (kept from the players if the scene's place was) */
/* [[Location]] from the Narrator (Jake): the scene's shown location becomes this, the map pin stays */
function sceneWhere(v, ch, w){
  const g = G(), cur = g.scenes[ch], m = cur && g.msgs.find(x => x.id === cur.msg && x.kind === 'scene'); if (!m || !m.scene || m.scene.where === w) return;
  m.scene = {...m.scene, where:w}; N.invalidateScenes();
  toast(v, `Scene location is now ${w}.`);
}
function sceneTod(v, ch, tod){
  const g = G(), cur = g.scenes[ch], m = cur && g.msgs.find(x => x.id === cur.msg && x.kind === 'scene'); if (!m || !m.scene || m.scene.tod === tod) return;
  m.scene = {...m.scene, tod}; N.invalidateScenes(); toast(v, `Time of day is now ${N.todName(tod)}.`);
}
function sceneTitle(v, ch, t){
  const g = G(), cur = g.scenes[ch], m = cur && g.msgs.find(x => x.id === cur.msg && x.kind === 'scene'); if (!m || !m.scene || !t || m.scene.title === t) return;
  m.scene = {...m.scene, title:t}; N.invalidateScenes(); toast(v, `Scene renamed: ${t}.`);
}
/* $$Aspect, Name!; 1$$ (Jake 2026-12-02): the situation aspect goes on that player character's or NPC's card, with its free
   invokes, instead of the scene. A one-off NPC has no card, so theirs stays in the scene (returns false) */
function cardAsp(v, ch, a){
  const g = G(), low = x => String(x || '').trim().toLowerCase();
  const pc = N.chPcs(ch).find(c => low(c.short) === low(a.on) || low(c.name) === low(a.on)), o = pc || g.npcs.find(n => low(n.name) === low(a.on));
  if (!o) return false;
  const have = (o.sasp || []).find(x => low(x) === low(a.t)), t = have || a.t;
  if (!have) o.sasp = [...(o.sasp || []), t];
  if (a.free) N.setAspFree(o, t, N.aspFree(o, t) + a.free);
  const label = pc ? pc.short || pc.name : o.name;
  toast(v, `${have ? 'Already on' : 'Added to'} ${label}’s card: ${t}${a.free ? ` (${a.free} free invoke${a.free > 1 ? 's' : ''})` : ''}.`);
  return true;
}
/* $$Aspect, Name$$ from the Narrator: new situation aspects on the scene (one already there with the same words and person is kept) */
function sceneAsp(v, ch, list){
  const g = G(), cur = g.scenes[ch], m = cur && g.msgs.find(x => x.id === cur.msg && x.kind === 'scene'); if (!m || !m.scene) return;
  const have = m.scene.aspects || [], add = list.filter((a, i) => !have.some(x => x.t.toLowerCase() === a.t.toLowerCase() && (x.on || '') === a.on) && list.findIndex(y => y.t === a.t && y.on === a.on) === i);
  if (!add.length) return;
  m.scene = {...m.scene, aspects:[...have, ...add.map(a => ({t:a.t, free:a.free || 0, k:uid('a'), ...(a.on ? {on:a.on} : {})}))]}; N.invalidateScenes();
  const fr = a => a.free ? `, ${a.free} free invoke${a.free > 1 ? 's' : ''}` : '';
  toast(v, add.length === 1 ? `Situation aspect added: ${add[0].t}${add[0].on || add[0].free ? ` (${[add[0].on ? 'on ' + add[0].on : '', fr(add[0]).slice(2)].filter(Boolean).join(', ')})` : ''}.` : `${add.length} situation aspects added to the scene.`);
}
/* Jake: the picture the place the scene moves to carries (pin.art), the deepest place first (Downtown before Port Naris) */
function locArt(loc){ const g = G(); for (const k of ['n', 't', 'r', 'c']) { const o = loc && loc[k], mp = o && g.maps.find(x => x.id === o.m), p = mp && mp.pins.find(x => x.id === o.p); if (p && p.art) return p.art; } return null; }
function sceneMove(v, ch, loc){
  const g = G(), cur = g.scenes[ch], m = cur && g.msgs.find(x => x.id === cur.msg && x.kind === 'scene'); if (!m || !m.scene) return;
  const old = m.scene.loc || g.hlocs[m.id] || null, hidden = !m.scene.loc && !!g.hlocs[m.id];
  const sc = {...m.scene}; delete sc.loc;
  if (!sc.where || (old && sc.where === N.locText(old))) sc.where = N.locText(loc);
  if (hidden) g.hlocs[m.id] = loc; else { delete g.hlocs[m.id]; sc.loc = loc; }
  const art = locArt(loc); if (art) { sc.art = art; delete sc.place; }
  m.scene = sc; N.invalidateScenes();
  toast(v, `Scene moved to ${N.locText(loc).split(', ').slice(0, 2).join(', ')}${hidden ? ' (not shown to players)' : ''}.`);
}
/* copying a scene also copies what is set up in that chat (Jake): its fight, contest or challenge, its store and its crafting setup.
   The players are the target chat's: a player who is in both keeps their place, the others join in the first zone.
   A fight comes over ready to start (as it was set up, nobody hurt or taken out, no turn order rolled yet);
   a store comes over open if it was open. Something the target chat already has is left alone. */
function copyKit(from, to){
  const g = G(), done = [], kept = [], clone = o => JSON.parse(JSON.stringify(o)), pcs = N.chPcs(to).map(c => c.id);
  const f = N.fightIn(from);
  if (f && f.state !== 'off') { const K = N.kw(f);
    if (N.fightIn(to)) kept.push('a ' + N.kw(N.fightIn(to)).w);
    else {
      const cb = Object.assign(clone(f), {id:uid('f'), ch:to, state:'setup', phase:null, turn:0, exchange:1, joined:[], pending:null, last:null, acted:false, moved:false, lead:null, won:null});
      cb.tokens = cb.tokens.filter(t => t.kind !== 'pc' || pcs.includes(t.ref));
      for (const t of cb.tokens) { delete t.init; delete t.initDice; t.out = false; if (t.stress) t.stress = t.stress.map(() => false); }
      for (const id of pcs) if (!cb.tokens.some(t => t.kind === 'pc' && t.ref === id)) cb.tokens.push(N.tokFromPc(g.chars[id]));
      for (const t of cb.tokens) if (t.kind === 'pc' && !t.zone) t.zone = cb.zones[0]?.id || null;
      const ids = new Set(cb.tokens.map(t => t.id));
      cb.invited = [...pcs];
      cb.aspects = (cb.aspects || []).filter(a => !a.boost && (!a.onTok || ids.has(a.onTok)));
      if (Array.isArray(cb.ord)) cb.ord = cb.ord.filter(id => ids.has(id)).concat(cb.tokens.filter(t => !cb.ord.includes(t.id)).map(t => t.id));
      if (cb.kind === 'contest') { cb.score = {}; cb.rnd = {rolls:{}}; }
      if (to === g.fch) g.combat = cb; else g.fights[to] = cb;
      done.push(`the ${K.w}${f.title ? ` “${f.title}”` : ''} (ready to start)`);
    } }
  const sh = N.shopOf(from);
  if (sh) {
    if (N.shopOf(to)) kept.push('a store');
    else { const c = Object.assign(clone(sh), {id:uid('shop'), ch:to, pcs:[...pcs], t:N.now()});
      g.shops[to] = c;
      if (c.state === 'open') push({ch:to, kind:'sys', by:'gm', text:`${c.name} is open for shopping.`, shop:'open', shopName:c.name, shopId:c.id});
      done.push(`the store${c.name ? ` “${c.name}”` : ''}${c.state === 'open' ? ' (open)' : ' (still being set up)'}`); } }
  const cr = N.craftOf(from);
  if (cr) {
    if (N.craftOf(to)) kept.push('a crafting setup');
    else { const c = Object.assign(clone(cr), {id:uid('craft'), ch:to, pcs:[...pcs], t:N.now()}), own = new Set([...pcs.map(id => 'c:' + id), ...(c.npcs || []).map(id => 'n:' + id)]);
      if (c.by && c.by.startsWith('pc:') && !pcs.includes(c.by.slice(3))) c.by = pcs.length === 1 ? 'pc:' + pcs[0] : '';
      c.use = Object.fromEntries(Object.entries(c.use || {}).filter(([k]) => own.has(k.split('|')[0])));
      g.crafts[to] = c; done.push('the crafting setup'); } }
  return {done, kept};
}
N.copyKit = copyKit;
/* Jake: starting a new scene or ending one clears the stress boxes of everyone in it (the chat's player characters and
   the scene's NPC cards); editing a scene leaves them. Returns an undo */
function clearStress(ch){
  const f = N.sceneFolk(ch), was = [];
  for (const o of [...f.pcs, ...f.npcs]) { if (!o.stress) continue; was.push([o, JSON.parse(JSON.stringify(o.stress))]);
    o.stress = {phys:(o.stress.phys || []).map(() => false), ment:(o.stress.ment || []).map(() => false)}; }
  return () => was.forEach(([o, st]) => { o.stress = st; });
}
/* a store being opened goes into the saved storefronts (the same entry again when it started from one) */
function shopKeep(s){
  const g = G(), L = g.shopLib || (g.shopLib = []), here = N.shopHere(s.ch);
  const x = {id:s.lib || uid('sl'), name:s.name, items:JSON.parse(JSON.stringify(s.items)), npcs:JSON.parse(JSON.stringify(s.npcs || [])), travel:!!s.travel, loc:here ? here.k : '', locL:here ? here.l : '', ...(here ? {sel:N.locKeys(N.myLoc('gm', s.ch))} : {}), t:N.now()};
  const old = L.find(y => y.id === x.id) || (!s.lib && L.find(y => y.name.toLowerCase() === x.name.toLowerCase() && (y.travel || y.loc === x.loc)));
  if (old) { if (!here && old.loc) { x.loc = old.loc; x.locL = old.locL; if (old.sel) x.sel = old.sel; } x.id = old.id; Object.assign(old, x); } else L.push(x);
  s.lib = x.id;
}
/* a chat's scene cast, one-off NPCs and picked pictures as they were, so a scene's Undo can put them back */
function castSnap(ch){
  const g = G(), c = g.casts[ch], x = g.extras[ch], p = g.cpics && g.cpics[ch];
  return () => { const set = (o, v) => { if (v) o[ch] = v; else delete o[ch]; };
    set(g.casts, c && [...c]); set(g.extras, x && x.map(e => ({...e, skills:{...e.skills}}))); g.cpics = {...(g.cpics || {})}; set(g.cpics, p && {...p}); };
}
function setScene(v, ch, s, post, back){
  const g = G();
  /* a location the players aren't told stays in the GM's own data, so it never reaches their devices */
  const loc = s.loc ? N.locBuild(s.loc) : null, share = s.share !== false;
  const sc = {title:s.title, where:s.where || '', date:s.date || '', ...(N.todOf(s.tod) ? {tod:s.tod} : {}), art:s.art || null, place:s.place || null, ...(loc && share ? {loc} : {}), aspects:(s.aspects || []).map(a => ({t:a.t, free:a.free || 0, ...(a.on ? {on:a.on} : {})}))};
  const m = push({ch, kind:'scene', by:'gm', scene:sc, quiet:!post});
  if (loc && !share) g.hlocs[m.id] = loc;
  sceneRecent(sc);
  const undoStress = clearStress(ch);
  const who = ch === 'table' ? 'everyone' : (g.P[ch.slice(3)]?.name || 'them');
  toast(v, `Scene set for ${who}: ${sc.title}. Stress boxes cleared.`, () => { N.delMsg(m.id); undoStress(); if (back) back(); if (loc && !share) delete g.hlocs[m.id]; N.renderAll(); });
}
/* Debts (Jake 2026-12-13): paying one off. N.debtCheck says whether a card can pay a debt now ({n, t} or {err});
   N.debtPay moves the gold to the card owed, clears the debt and notes it in the player characters' solo chats.
   n (optional): the amount the player asked to pay; a debt changed since then is not paid */
N.debtWho = o => o.short || o.name || 'They';
N.debtCheck = (o, x, n0) => {
  if (!x) return {err:'That debt is gone.'};
  const n = Math.max(0, parseInt(x.n, 10) || 0); if (!n) return {err:'Nothing is owed on that debt.'};
  if (n0 != null && n0 !== n) return {err:`the debt is now ${N.goldTxt(n)}, not ${N.goldTxt(n0)}.`};
  const t = N.itemTo((G().chars[x.to] ? 'c:' : 'n:') + x.to); if (!t) return {err:'Nobody is named as owed yet.'};
  if (t.o === o) return {err:'A card can’t pay a debt to itself.'};
  const ha = Math.max(0, parseInt(o.gold, 10) || 0); if (n > ha) return {err:`${N.debtWho(o)} has only ${N.goldTxt(ha)}, less than the ${N.goldTxt(n)} owed.`};
  const hb = Math.max(0, parseInt(t.o.gold, 10) || 0); if (hb + n > N.GOLD_MAX) return {err:`${t.label} can’t hold that much gold.`};
  return {n, t, ha, hb};
};
N.debtPay = (o, pc, k, n0, recipient) => {
  const l = Array.isArray(o.debts) ? o.debts : [], i = l.findIndex(y => y.id === k), r = N.debtCheck(o, l[i], n0); if (r.err) return r;
  if (recipient != null && l[i].to !== recipient) return {err:'The creditor changed. Request payment again.'};
  const {n, t, ha, hb} = r;
  o.gold = ha - n; t.o.gold = hb + n; l.splice(i, 1); if (!l.length) delete o.debts;
  if (o.debtAsk && o.debtAsk.k === k) delete o.debtAsk;
  if (pc) N.purseNote(o, 'gold', ha, {other:t.label});
  if (t.pc) N.purseNote(t.o, 'gold', hb, {other:N.debtWho(o)});
  return {n, to:t.label};
};
/* a player's Pay: the GM's device posts the request in GM notes (players can't write there), once (debtAsk.m) */
N.debtNotes = () => {
  const g = G(); if (g.role !== 'gm') return;
  let any = false;
  for (const c of Object.values(g.chars || {})) {
    const q = c.debtAsk; if (!q || q.m) continue;
    const t = N.itemTo((g.chars[q.to] ? 'c:' : 'n:') + q.to), toName = t ? t.label : 'someone', who = N.debtWho(c);
    const m = push({ch:'gm', kind:'sys', by:'gm', dpay:{c:c.id, k:q.k, n:q.n, to:q.to, who, toName, st:'ask'}, text:`${who} wants to pay their debt of ${N.goldTxt(q.n)} to ${toName}.`});
    q.m = m.id; any = true;
  }
  if (any) renderAll();
};
/* Level Up (Jake's follow-up): when a player sends their level up, the GM's device posts a summary in GM notes
   (players can't write there). lvl.noted marks it done, so it's posted once even if the GM was away */
N.lvlNotes = () => {
  const g = G(); if (g.role !== 'gm') return;
  let any = false;
  for (const c of Object.values(g.chars || {})) {
    const lv = c.lvl; if (!lv || lv.st !== 'sent' || lv.noted) continue;
    const lines = lv.picks.map(p => (p.t === 'swap' || p.t === 'buy') ? `${N.lvlLine(c, p)} (needs your approval${p.d ? `: ${p.d}` : ''})` : N.lvlLine(c, p));
    sys(`${c.short || c.name} finished their ${(N.LVL[lv.k]?.[0] || 'level up').toLowerCase()} (${lv.pts} points): ${lines.join('; ')}. Open Cast > ${c.short || c.name} > Level up to approve it.`, 'gm');
    lv.noted = true; any = true;
  }
  if (any) renderAll();
};
/* Lore checks (Jake): a player's request (c.lore, set by loreAsk) becomes their Meta message in GM notes, posted by the GM's device.
   Each request is posted once (m.lore = its id), then taken off the card */
N.loreNotes = () => {
  const g = G(); if (g.role !== 'gm') return;
  let any = false;
  for (const c of Object.values(g.chars || {})) {
    if (!Array.isArray(c.lore) || !c.lore.length) continue;
    for (const r of c.lore) if (r && r.id && !g.msgs.some(m => m.lore === r.id))
      push({ch:'gm', kind:'meta', by:c.player || 'gm', text:r.book ? `${c.name || c.short || 'A player'} wants to read ${r.a || 'a book'}.` : `${c.name || c.short || 'A player'} is requesting a Lore check on ${r.a || 'an entry'}.`, lore:r.id});
    delete c.lore; any = true;
  }
  if (any) renderAll();
};
/* the calendar's month on screen (v.ui.calV), else the month of today */
function calCh(v){ const g = G(); if (!isGM(v) || N.seeAs) return N.calChFor(N.seeAs || v.role);
  const l = N.calChats(); return l.includes(v.ui.calCh) ? v.ui.calCh : l.find(c => N.calDayOf(c)) || l[0] || null; }
function calView(v){ if (v.ui.calV) return v.ui.calV; const t = calCh(v) && N.calDayOf(calCh(v)); return t ? {m:t.m, y:String(t.y || '')} : {m:0, y:String(G().calYear || '')}; }
N.calCh = calCh; N.calView = calView;
/* Level Up: add the pick the player built in v.ui.lv (see the lvlUp sheet) */
function lvAdd(v, d){
  const g = G(), c = g.chars[v.ui.sheetArg], lv = c && c.lvl, f = v.ui.lv; if (!lv || lv.st === 'sent' || !f) return;
  const o = N.lvlOpt(f.t), res = N.lvlResult(c, lv.picks); if (!o) return;
  if (o.c > lv.pts - N.lvlSpent(lv)) { toast(v, 'Not enough points left.'); return; }
  let p = null;
  if (f.t === 'up' && d.k && (+res.skills[d.k] || 0) >= 1) p = {t:'up', k:d.k, from:+res.skills[d.k]};
  if (f.t === 'new' && d.k && !(+res.skills[d.k])) p = {t:'new', k:d.k};
  if ((f.t === 'disc' || f.t === 'magic') && f.k) { const x = (d.oth ? f.oth || '' : d.x || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    if (!x) { toast(v, 'Pick or type a discipline.'); return; }
    if (N.discOf({disc:res.disc}, f.k).some(y => y.toLowerCase() === x.toLowerCase())) { toast(v, `${f.k} already has ${x}.`); return; }
    p = f.t === 'disc' ? {t:'disc', k:f.k, x} : {t:'magic', k:f.k, x, was:N.discOf({disc:res.disc}, f.k)[0] || ''}; }
  if (f.t === 'drop' && d.v != null) p = {t:'drop', i:+d.v};
  if (f.t === 'swap' || f.t === 'buy') { const n = (f.n || '').trim(), ds = (f.d || '').trim();
    if (!n) { toast(v, 'Give the stunt a name.'); return; }
    if (f.t === 'swap' && f.i == null) { toast(v, 'Pick the stunt it replaces.'); return; }
    p = f.t === 'swap' ? {t:'swap', i:f.i, n, d:ds} : {t:'buy', n, d:ds}; }
  if (f.t === 'ref') p = {t:'ref'};
  if (!p) return;
  lv.picks.push(p); v.ui.lv = null; renderAll();
}
/* after a pick is removed: raises re-read their starting rating, and ones that no longer make sense go */
function lvReplay(c){
  const sk = {...(c.skills || {})}, used = new Set();
  c.lvl.picks = c.lvl.picks.filter(p => {
    if (p.t === 'up') { if ((+sk[p.k] || 0) < 1) return false; p.from = +sk[p.k]; sk[p.k]++; }
    if (p.t === 'new') { if (+sk[p.k]) return false; sk[p.k] = 1; }
    if (p.t === 'swap' || p.t === 'drop') { if (used.has(p.i)) return false; used.add(p.i); }
    return true;
  });
}
function savePc(v){
  const g = G(), d = v.ui.pd, c = g.chars[d.id], first = !c.built;
  /* Jake's Pyramid rule: warn the GM when this edit makes a level outnumber the one below (cards that already broke it are left alone) */
  const bad = !v.ui.pyrOk && N.pyrCheck(c.skills, d.skills); v.ui.pyrOk = false;
  if (bad) { v.ui.alertBox = {title:'WARNING: Character skills break Pyramid rule', body:`${d.name.trim() || 'This character'} would have ${bad.text} From +2 up, a level can’t have more skills than the level below it.`, btns:[['Continue editing', 'alertClose', ''], ['GM override', 'pyrOverride', 'primary']]}; render(v); return; }
  const sv = N.stressVals;
  const pv = [...sv(d.skills.Strength || 0), ...(c.gearBox || [])], mv = sv(d.skills.Will || 0);
  Object.assign(c, {name:d.name.trim(), short:(d.short.trim() || d.name.trim().split(' ')[0]), portrait:d.portrait || null, hc:'', trouble:'',
    aspects:d.aspects.map(a => (a||'').trim()).filter(Boolean), race:(d.race || '').trim(), nat:(d.nat || '').trim(), job:(d.job || '').trim(), age:(d.age || '').trim(), gen:N.genOf(d), bio:d.bio || '', people:d.people || '', invText:d.invText || '', skills:{...d.skills}, stunts:d.stunts.filter(s => s[0].trim()), refresh:d.refresh, fp:d.fp, built:true,
    stressV:{phys:pv, ment:mv}, stress:{phys:pv.map((x,i) => !!c.stress.phys[i]), ment:mv.map((x,i) => !!c.stress.ment[i])}, gearAtk:+d.gearAtk || 0, gearDef:+d.gearDef || 0, gearRng:+d.gearRng || 0, gearAmmo:+d.gearAmmo || 0});
  delete c.disc; c.disc = keepDisc(d);
  /* aliases + other pictures stay off the card (game/chars is readable by every player): GM-only g.pcx */
  { const x = {al:N.alClean(d.al, N.PCALF), pics:(d.pics || []).filter(p => p && p !== c.portrait).slice(0, 8)};
    g.pcx = g.pcx || {}; if (x.pics.length || Object.keys(x.al).length) g.pcx[c.id] = x; else delete g.pcx[c.id]; }
  v.ui.sheet = null;
  if (first) { sys(`${N.gmName()} made your character card: ${c.name}. Open Character to see it.`, 'dm-' + c.player); toast(v, `Saved. ${g.P[c.player]?.name || 'They'} got a note.`); }
  else toast(v, 'Card saved.');
  renderAll();
}
/* items belong to a player's character (data-c) or an NPC (data-n) */
/* the full item sheet saved from an inventory row (Jake, Dec 2): write the row from the item, its count, re-rate the card */
function itRowSave(v, it, rw, solo){
  const g = G(), ui = v.ui, c = invOwner(rw, v), row = c?.inv?.[rw.i];
  if (row) {
    const q = parseInt(rw.q, 10), x = N.invX(row), sl = N.itemSlot(it);
    if (q > 0) row[1] = q;
    if (solo || x.it !== it.id) { row[0] = it.name; while (row.length < 3) row.push(''); row[2] = N.invNote(it); row[3] = it.ic || N.itemKind(it.kind)[2];
      N.invSetX(row, {it:it.id, cl:N.itemClass(it), k:N.itemKind(it.kind)[0], sl:sl || null, pic:it.pic || null, ph:N.itemLook ? N.itemLook(it) : null, wk:N.itemWk(it), w:sl ? 1 : 0,
        ...(sl ? {} : it.kind === 'clothing' ? {eq2:0} : {eq:0, eq2:0}), ...(it.ammo ? (x.am == null ? {am:N.AMMO_MAX} : {}) : {am:null})}); }
    if (x.eq || x.eq2) N.applyGear(c);
    if (c.player) sys(`${N.gmName()} changed ${it.name} in ${c.short}’s inventory.`, 'dm-' + c.player);
  }
  /* solo items nobody holds any more are dropped */
  const held = new Set(N.invOwners().flatMap(o => (o.inv || []).map(r => N.invX(r).it)).filter(Boolean));
  g.items = g.items.filter(x => !x.solo || held.has(x.id));
  const b = rw.back; ui.itd = null; ui.sheet = b ? b.s : null; if (b) ui.sheetArg = b.a;
  toast(v, `Saved ${it.name}${solo ? ` for ${rw.who} only` : ''}.`); renderAll();
}
/* end the scene in chat ch: its banner, one-off NPCs, NPC list and stress go (Undo brings them back).
   quiet (--endscene--~, Jake Dec 2): no "Scene ended" line in the log either */
function endScene(v, ch, quiet){
  const g = G(), undoStress = clearStress(ch);
  const cast = g.casts[ch], once = g.extras[ch], pk = g.cpics && g.cpics[ch]; delete g.casts[ch]; delete g.extras[ch]; if (pk) delete g.cpics[ch];
  const title = g.scenes[ch].title, m = push({ch, kind:'scene', by:'gm', scene:null, quiet:true});
  /* Jake: the log shows where a scene ended, like it shows where one started */
  const note = quiet ? null : push({ch, kind:'sys', by:'gm', text:title ? `Scene ended: ${title}.` : 'Scene ended.', sceneEnd:true, sceneTitle:title || ''});
  toast(v, 'Scene ended. Stress boxes cleared.', () => { if (note) N.delMsg(note.id); N.delMsg(m.id); if (cast) g.casts[ch] = cast; if (once) g.extras[ch] = once; if (pk) g.cpics[ch] = pk; undoStress(); N.renderAll(); });
}
const invOwner = (d, v) => d.nd ? v.ui.nd : d.c ? G().chars[d.c] : G().npcs.find(x => x.id === d.n);
/* disciplines only for skills still on the card */
const keepDisc = d => Object.fromEntries(Object.keys(d.skills).map(k => [k, N.discOf(d, k)]).filter(([k, x]) => x.length && (N.DISC[k] || []).length));
function pickDisc(d, k, x){
  const have = N.discOf(d, k);
  d.disc = d.disc || {};
  d.disc[k] = have.includes(x) ? have.filter(y => y !== x) : N.MAGIC.includes(k) ? [x] : [...have, x];
}
/* the "Other" box under a skill's disciplines: adds what the GM typed (a magic swaps its one discipline for it) */
function otherDisc(v, d, act, k){
  const o = v.ui.dOth = v.ui.dOth || {}, key = act + '|' + k, x = (o[key] || '').replace(/\s+/g, ' ').trim().slice(0, 40);
  delete o[key];
  if (!x) return;
  const same = (N.DISC[k] || []).concat(N.discOf(d, k)).find(y => y.toLowerCase() === x.toLowerCase()) || x;
  if (!N.discOf(d, k).includes(same)) pickDisc(d, k, same);
}
function saveNpc(v){
  const g = G(), d = v.ui.nd, old = d.edit && g.npcs.find(x => x.id === d.edit);
  /* the Pyramid rule covers NPC cards too (Jake's follow-up): same warning, same override */
  const bad = !v.ui.pyrOk && N.pyrCheck(old ? old.skills : (d.copyOf ? g.chars[d.copyOf]?.skills : {}) || {}, d.skills); v.ui.pyrOk = false;
  if (bad) { v.ui.alertBox = {title:'WARNING: Character skills break Pyramid rule', body:`${d.name.trim() || 'This NPC'} would have ${bad.text} From +2 up, a level can’t have more skills than the level below it.`, btns:[['Continue editing', 'alertClose', ''], ['GM override', 'pyrOverride', 'primary']]}; render(v); return; }
  const base = {name:d.name.trim(), race:d.race.trim(), nat:(d.nat || '').trim(), job:d.job.trim(), hc:'', trouble:'', aspects:d.aspects.map(a => (a||'').trim()).filter(Boolean), type:d.type, portrait:d.portrait || null, age:(d.age || '').trim(), gen:N.genOf(d),
    skills:{...d.skills}, disc:keepDisc(d), stunts:d.stunts.filter(s => s[0].trim()), magic:d.magic || '', bio:d.bio || '', notes:d.notes || '', refresh:d.refresh, fp:d.fp, gearAtk:+d.gearAtk || 0, gearDef:+d.gearDef || 0, gearRng:+d.gearRng || 0, gearAmmo:+d.gearAmmo || 0,
    inv:(d.inv || []).map(x => [...x]), dir:N.nd.byId(d.dir) ? d.dir : null, side:!!(d.side && d.lead), lead:d.side && d.lead ? d.lead : '', pics:(d.pics || []).filter(p => p && p !== d.portrait).slice(0, 8),
    al:N.alClean(d.al), dead:!!d.dead, minion:!!d.minion};
  if (d.copyOf && !old) base.gold = +d.gold || 0;
  let n; const was = old ? old.name : null;
  if (old) {
    n = Object.assign(old, base);
    if (was !== n.name) npcRenamed(was, n.name);
    for (const [tr, sk] of [['phys','Strength'],['ment','Will']]) { const sv = [...N.stressVals(n.skills[sk] || 0), ...(tr === 'phys' ? n.gearBox || [] : [])]; if (sv.join() !== (n.stressV[tr] || []).join()) { n.stressV[tr] = sv; n.stress[tr] = sv.map(() => false); } }
  } else { n = N.npcCard(base); g.npcs.push(n); }
  g.npcs.sort((a,b) => a.name.localeCompare(b.name));
  v.ui.sheet = null;
  /* a copied PC opens as its new NPC card on the Cast page */
  if (d.copyOf && !old) { v.ui.tab = 'cast'; v.ui.castSel = n.id; }
  if (d.from === 'voice') { v.ui.voice = n.name; v.ui.mode = 'rp'; const ch = v.ui.ch === 'gm' ? 'table' : v.ui.ch, cast = N.castOf(ch) || []; if (!cast.includes(n.name)) g.casts[ch] = N.withSidekicks(null, [...cast, n.name], [n.name]); }
  toast(v, old ? 'NPC saved.' : d.copyOf ? `${n.name} saved as an NPC.` : `${n.name} saved. Pick them in “Speak as”.`); renderAll();
}
/* scene casts, picked scene pictures, scene drafts, storefronts and Speak as go by the NPC's name, so a renamed card stays in all of them */
function npcRenamed(a, b){
  const g = G(), sw = L => Array.isArray(L) ? L.map(x => x === a ? b : x) : L;
  const pk = o => { if (o && a in o) { if (!(b in o)) o[b] = o[a]; delete o[a]; } };
  for (const ch of Object.keys(g.casts || {})) g.casts[ch] = sw(g.casts[ch]);
  for (const o of Object.values(g.cpics || {})) pk(o);
  for (const d of g.sdrafts || []) { d.cast = sw(d.cast); pk(d.cpics); }
  for (const sh of Object.values(g.shops || {})) for (const x of sh.npcs || []) if (x.name === a) x.name = b;
  for (const w of views) { if (w.ui.voice === a) w.ui.voice = b; if (w.ui.sd) { w.ui.sd.cast = sw(w.ui.sd.cast); pk(w.ui.sd.cpics); } }
}
/* the GM's buff or debuff on a roll that's already made (a defense, a Notice roll, or one rolled without it): −6..+6,
   the total and any fight result follow it */
function invMod(v, d, k){
  const g = G(), m = g.msgs.find(x => x.id === v.ui.sheetArg); if (!isGM(v) || !N.rollEditable(v, m) || m.kind !== 'roll') return;
  /* k 'buf' or 'deb': each goes 0..6 on its own (Jake 2026-12-05); the total takes the sum */
  const r = m.roll, was = r.mod || 0; let [b, e] = N.bufDeb(r);
  if (k === 'deb') e = clamp(e + d, 0, 6); else b = clamp(b + d, 0, 6);
  const now = b - e; if (b === (r.buf || Math.max(0, was)) && e === (r.deb || Math.max(0, -was)) && (r.buf || r.deb || !was)) return;
  r.bonus += now - was; if (now) r.mod = now; else delete r.mod;
  if (b) r.buf = b; else delete r.buf; if (e) r.deb = e; else delete r.deb;
  const p = g.combat.pending; if (p && p.msgId === m.id) p.total = N.rollTotal(r);
  N.cbReresolve(m);
  renderAll();
}
/* the GM's shifts on a result, after the roll (sheet 'shifts'): on a roll with a difficulty, or on the open attack's result */
function shiftOf(v){
  const g = G(), a = v.ui.sheetArg;
  if (a === 'fight') { const q = N.cbOpen(); return q ? q.shift || 0 : 0; }
  const m = g.msgs.find(x => x.id === a); return m && m.kind === 'roll' ? m.roll.shift || 0 : 0;
}
function shApply(v){
  const g = G(), ui = v.ui, n = clamp(ui.shDraft ?? shiftOf(v), -6, 6); if (!isGM(v)) return;
  if (ui.sheetArg === 'fight') { if (!N.cbShift(n)) return; }
  else {
    const m = g.msgs.find(x => x.id === ui.sheetArg); if (!m || m.kind !== 'roll' || m.roll.opp == null) return;
    if (n) m.roll.shift = n; else delete m.roll.shift;
  }
  ui.sheet = null; ui.shDraft = null;
  toast(v, n ? `${n > 0 ? 'Added' : 'Took away'} ${Math.abs(n)} shift${Math.abs(n) === 1 ? '' : 's'} on the result.` : 'Shifts back to the roll.');
  renderAll();
}
function doInvoke(v, i, reroll){
  const g = G(), m = g.msgs.find(x => x.id === v.ui.sheetArg), x = m && N.invokeCtx(v, m), o = x && N.invokeOptions(v, m, x)[i];
  if (!o || !N.rollEditable(v, m) || (reroll && x.against)) return;
  let how = 'gm';
  /* Jake: the GM can make an Unnamed aspect invoke free instead of paying a fate point */
  if (o.unnamed && isGM(v) && v.ui.invFree) how = 'free';
  else if (o.free) {
    how = 'free';
    if (o.kind === 'cb') { const asp = g.combat.aspects[o.i]; asp.free--; if (asp.boost && asp.free <= 0) g.combat.aspects.splice(o.i, 1); }
    if (o.kind === 'zone') g.combat.zones.find(z => z.id === o.z).free--;
    if (o.kind === 'card') { const ow = o.own && conOwner(o.own); if (ow && (!N.trialRoll(m) || o.own.t)) { N.setAspFree(ow, o.t, N.aspFree(ow, o.t) - 1); N.autoAspTidy(ow, true); } }
  } else if (x.pay) { if ((x.pay.o.fp || 0) < 1) { toast(v, x.pay.o === N.charOf(v.role) ? 'No fate points left.' : `${x.pay.name} has no fate points left.`); return; } x.pay.o.fp--; how = 'fp'; if (!x.pay.trial) N.purseNote(x.pay.o, 'fp', x.pay.o.fp + 1); }
  else if (!isGM(v)) { toast(v, 'No fate points left.'); return; }
  /* the invoke goes on the invoker's own roll (see N.invokeSides); by names them when that roll isn't theirs */
  const t = x.onto, iv = Object.assign({aspect:o.t, how}, o.ref ? {ref:o.ref} : {}, x.by && N.tokName(x.by) !== t.roll.who ? {by:N.tokName(x.by)} : {});
  if (x.against) { iv.opp = true; t.roll.opp += 2; }
  else if (reroll) { iv.reroll = true; iv.was = t.roll.dice; t.roll.dice = N.rollDice(); v.ui.fresh = t.id; }
  t.roll.invokes.push(iv);
  const p = g.combat.pending; if (p && p.msgId === t.id) p.total = N.rollTotal(t.roll);
  N.cbReresolve(t);
  v.ui.sheet = null; v.ui.invBy = null;
  const cost = o.free || how === 'free' ? ' (free)' : how === 'fp' ? `, 1 fate point spent${x.pay.o === N.charOf(v.role) ? '' : ` from ${x.pay.name}`}` : '';
  const who = x.by && x.by !== x.sides.me ? `${N.tokName(x.by)}: ` : '';
  toast(v, x.against ? `${who}+2 to beat from “${o.t}”${cost}. ${N.tokName(x.sides.me)} now needs ${sgn(t.roll.opp)}.`
    : reroll ? `${who}Rerolled with “${o.t}”${cost}: now ${sgn(N.rollTotal(t.roll))} ${ladderWord(N.rollTotal(t.roll))}.` : `${who}+2 from “${o.t}”${cost}.`);
  renderAll();
}
/* news: open one issue (and mark it read), or land on the paper with the newest issue */
function openIssue(v, i){ const g = G(), s = g.news.seen[v.role] || (g.news.seen[v.role] = []); v.ui.paper = N.paperName(i); v.ui.newsSel = i.id; if (!s.includes(i.id)) s.push(i.id); }
function newsTab(v){
  if (v.dev === 'phone') { v.ui.paper = null; v.ui.newsSel = null; return; }
  const ps = N.papers(), p = ps.find(x => x.name === v.ui.paper) || ps[0]; if (!p) return;
  const s = G().news.seen[v.role] || [];
  openIssue(v, p.issues.find(i => i.id === v.ui.newsSel) || p.issues.find(i => !s.includes(i.id)) || p.issues[p.issues.length - 1]);
}
/* the next issue of a paper: its name, number and price carried over */
const nextIssue = p => { const last = p.issues[p.issues.length - 1]; return {paper:p.name, no:String(Math.max(0, ...p.issues.map(i => +i.no || 0)) + 1), price:last.price || ''}; };
/* new editions use sections (secs): International, National and Local news, each with as many articles as the GM adds.
   Editions made before that have no secs and keep their old single list of stories, in the reader and in the form */
const blankIssue = () => ({paper:'', no:'1', date:'', price:'', headline:'', sub:'', lead:'', limg:'', lcap:'', secs:true, stories:[], notices:''});
/* the form as an issue: as many stories as the GM wrote, each with an optional picture, and an optional picture over the lead */
N.draftIssue = d => { const o = {paper:d.paper.trim(), no:parseInt(d.no, 10) || 0, date:d.date.trim(), price:d.price.trim(), headline:d.headline.trim(), sub:d.sub.trim(), lead:d.lead,
  stories:d.stories.map(st => { const x = {title:st.title.trim(), body:st.body}; if (d.secs) x.sec = st.sec || 'loc'; if (st.img) { x.img = st.img; if (st.cap?.trim()) x.cap = st.cap.trim(); } return x; }).filter(st => st.title || st.body.trim() || st.img),
  notices:d.notices.split('\n').map(s => s.trim()).filter(Boolean)};
  if (d.limg) { o.limg = d.limg; if (d.lcap?.trim()) o.lcap = d.lcap.trim(); }
  if (d.secs) { o.secs = true; o.stories.sort((a, b) => N.NSECS.findIndex(x => x[0] === a.sec) - N.NSECS.findIndex(x => x[0] === b.sec)); }
  return o; };
/* uploads in a draft that never got saved are deleted; pictures the saved issue still uses stay */
function dropDraftPic(d, src){ if (!d || !src) return; const old = d.edit && G().news.issues.find(x => x.id === d.edit);
  if (old && N.newsPics(old).some(x => samePic(x, src))) return;
  /* a picture a saved news draft or an issue still uses stays */
  if ((G().ndrafts || []).some(x => ndPics(x).some(y => samePic(y, src))) || G().news.issues.some(i => N.newsPics(i).some(y => samePic(y, src)))) return;
  N.dropImg(src); }
/* a news draft keeps the form as it was (no edit or draft id); ndPics = the pictures it holds */
const ndBody = n => { const {edit, ndraft, ...rest} = n; return JSON.parse(JSON.stringify(rest)); };
const ndPics = x => N.newsPics(N.draftIssue(Object.assign(blankIssue(), x.d)));
function dropDraftPics(d){ if (d) N.newsPics(N.draftIssue(d)).forEach(src => dropDraftPic(d, src)); }

/* ---------------- phones: keep the composer on top of the keyboard ----------------
   The app is sized to the part of the screen above the keyboard (visualViewport). When that size changes, the height glides
   to the new one over about a quarter of a second, the way the keyboard itself slides, while the tab bar tucks away under it
   and the chat stays on its newest line. (The app used to jump to the new size in one frame, and the tab bar vanished at once.)
   iPhones also scrolled the whole page up to show a typing box and the app then snapped back down: a box that is being focused
   is lifted out of sight for that one moment (see focus below), so Safari finds nothing to scroll. */
const KB_FIELD = el => !!el && (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || (el.tagName === 'INPUT' && !/^(button|checkbox|radio|range|file|color|submit|reset|image|hidden)$/i.test(el.type)));
N.kbInit = function(){
  const vv = window.visualViewport, dev = document.querySelector('.device');
  if (!vv || !dev) return;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const ease = t => 1 - Math.pow(1 - t, 3);
  /* cur: the app's height now; tuck: how far the tab bar is tucked away (0 shown, 1 gone); tb: its height and bottom padding when shown */
  let raf = 0, base = window.innerHeight, wide = window.innerWidth, cur = 0, kbOn = false, tuck = 0, tb = {h:0, pad:0}, tw = null;
  const setH = h => { cur = h; dev.style.height = h + 'px'; };
  /* only the phone layout has a tab bar on screen. The wide layout keeps one in the page, hidden; sliding it here made it
     flash in beside the menu strip for a moment each time the keyboard opened on the unfolded iPhone Duo (Jack, 2026-12-13) */
  const bars = () => views.filter(v => v.dev !== 'desktop').map(v => v.root.querySelector('.tabbar')).filter(Boolean);
  const tuckBars = () => bars().forEach(b => {
    if (tuck <= 0 || tuck >= 1 && kbOn) { b.style.display = b.style.paddingBottom = b.style.marginBottom = ''; return; }
    b.style.display = 'grid'; b.style.paddingBottom = tb.pad + 'px'; b.style.marginBottom = -(tuck * tb.h).toFixed(1) + 'px';
  });
  /* chats that sat on their newest line stay there while the height changes */
  const pinned = new Set();
  const pin = () => views.forEach(v => pinned.forEach(k => { const e = v.root.querySelector(`[data-sk="${k}"]`); if (e) e.scrollTop = e.scrollHeight; }));
  /* a typing box away from the composer (a search, a sheet) is scrolled into view inside its own list, never by moving the page */
  const reveal = el => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      if (!/(auto|scroll)/.test(getComputedStyle(p).overflowY) || p.scrollHeight <= p.clientHeight) continue;
      const r = el.getBoundingClientRect(), b = p.getBoundingClientRect();
      if (r.bottom > b.bottom - 12) p.scrollTop += r.bottom - b.bottom + 12; else if (r.top < b.top + 12) p.scrollTop -= b.top + 12 - r.top;
      return;
    }
  };
  const settle = () => {
    tw = null; pinned.clear(); tuckBars();
    /* Keyboard away: the frame carries no measured height at all and simply fills the screen (index.html, .device inset 0).
       A height measured once could go stale: after the app was left and reopened, or the iPhone Duo was folded or opened,
       the old number stayed and left black bars or a black screen (Jack, 2026-12-10). */
    if (!kbOn) dev.style.height = '';
    const a = document.activeElement;
    if (kbOn && KB_FIELD(a) && a.closest('.app') && !a.closest('.composer')) reveal(a);
    if (window.scrollY) window.scrollTo(0, 0);
  };
  const step = now => {
    const k = Math.min(1, (now - tw.t0) / tw.dur), e = ease(k);
    setH(Math.round(tw.h0 + (tw.h1 - tw.h0) * e));
    tuck = tw.u0 + (tw.u1 - tw.u0) * e; tuckBars(); pin();
    if (k < 1) tw.raf = requestAnimationFrame(step); else settle();
  };
  const glide = (h, kb) => {
    if (tw) cancelAnimationFrame(tw.raf);
    const flip = kb !== kbOn;
    views.forEach(v => v.root.querySelectorAll('[data-sk][data-bottom]').forEach(e => { if (flip || e.scrollHeight - e.scrollTop - e.clientHeight < 60) pinned.add(e.dataset.sk); }));
    if (flip) {
      /* measure the tab bar while it shows, before .kb hides it */
      if (!kb) views.forEach(v => v.root.classList.remove('kb'));
      const b = bars()[0]; if (b && !b.style.display) { tb = {h:b.offsetHeight, pad:parseFloat(getComputedStyle(b).paddingBottom) || 0}; }
      kbOn = kb; views.forEach(v => v.root.classList.toggle('kb', kb));
    }
    const snap = !cur || calm.matches || !TOUCH.matches || window.innerWidth !== wide;
    wide = window.innerWidth;
    if (snap) { setH(h); tuck = kb ? 1 : 0; pin(); settle(); return; }
    /* a small change (Android can resize in several steps while its keyboard slides) glides for less time */
    tw = {h0:cur, h1:h, u0:tuck, u1:kb ? 1 : 0, t0:performance.now(), dur:clamp(Math.abs(h - cur) * .85, 100, kb ? 260 : 240)};
    tuckBars(); tw.raf = requestAnimationFrame(step);
  };
  /* Jack 2026-12-05 (iPhone): after the keyboard went away the app sometimes stayed squeezed into the top half until it was
     closed: iPhones can leave visualViewport measured at the keyboard-up size, or skip the resize event. So with no typing
     box focused (no keyboard), a reading a whole keyboard shorter than the window is not trusted and the window's height is
     used instead; any smaller gap is real (Safari's own bars, the home-screen app's edges) and visualViewport is kept, as
     before. A first try took the tallest height ever seen and made the app taller than the screen, pushing the tab bar
     off the bottom (Jack, same day). The app also checks again a few times while the keyboard slides away and whenever it
     comes back to the screen. */
  const apply = () => { raf = 0;
    if (window.innerWidth !== wide) base = 0;
    let h = Math.round(vv.height);
    if (vv.offsetTop || window.scrollY) window.scrollTo(0, 0);
    base = Math.max(base, window.innerHeight);
    const typing = KB_FIELD(document.activeElement);
    if (!typing && window.innerHeight - h > 120) h = Math.round(window.innerHeight);
    const kb = base - h > 120 && typing;
    if (h === (tw ? tw.h1 : cur) && kb === kbOn) return;
    glide(h, kb);
  };
  const sched = () => { if (!raf) raf = requestAnimationFrame(apply); };
  vv.addEventListener('resize', sched); vv.addEventListener('scroll', sched);
  window.addEventListener('resize', sched); window.addEventListener('pageshow', sched); window.addEventListener('focus', sched);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { sched(); setTimeout(sched, 400); } });
  window.addEventListener('orientationchange', () => { base = 0; setTimeout(() => { base = window.innerHeight; sched(); }, 300); });
  apply();
  /* iPhone: lift a box out of sight while it takes focus, so Safari doesn't scroll the page up to it; it is back before the next paint */
  if (APPLE) document.addEventListener('focus', e => {
    const el = e.target;
    if (!KB_FIELD(el) || el.tagName === 'SELECT' || !el.closest('.app')) return;
    el.style.transform = 'translateY(-2000px)';
    requestAnimationFrame(() => { el.style.transform = ''; });
  }, true);
  /* Safari's prev/next bar shows while other fields can take focus: park them while typing in the chat */
  const isDraft = el => el && el.dataset && el.dataset.i === 'draft';
  const park = on => document.querySelectorAll('.app input,.app select,.app textarea,.app button').forEach(el => {
    if (isDraft(el) || el.closest('.composer')) return;
    if (on) { if (el.tabIndex !== -1 && !el.dataset.ti) { el.dataset.ti = '1'; el.tabIndex = -1; } }
    else if (el.dataset.ti) { delete el.dataset.ti; el.removeAttribute('tabindex'); }
  });
  document.addEventListener('focusin', e => { if (isDraft(e.target)) { park(true); sched(); setTimeout(sched, 300); } else sched(); });
  document.addEventListener('focusout', e => {
    if (isDraft(e.target)) park(false);
    /* the keyboard takes about a third of a second to slide away; look again while it does and once it is gone */
    [50, 350, 700, 1200].forEach(ms => setTimeout(sched, ms));
    /* iPhone home-screen app: the first keyboard can leave the screen measured short after it closes (a dark band at the bottom);
       hiding and showing the app in one go makes Safari measure it again */
    if (APPLE && navigator.standalone) setTimeout(() => {
      if (KB_FIELD(document.activeElement) || Math.min(vv.height, window.innerHeight) >= base - 4) return;
      dev.style.display = 'none'; void dev.offsetHeight; dev.style.display = ''; sched();
    }, 450);
  });
};

/* iPhone Duo cover screen (Jack, 2026-12-09): the app was laid out wider than the screen and its right side ran off the
   edge. If the browser's layout is wider than what is actually visible (the visual viewport), the app is sized to the
   visible width instead. On every normal screen both match and this does nothing. */
N.fitInit = function(){
  /* (2026-12-10) This used to size the app to the visual viewport's width. That was a guess that fixed nothing (the cover's
     cut-off was the side safe area, see index.html) and a number read in the middle of a fold could stick. Now the frame is
     laid out by CSS alone. */
  const dev = document.querySelector('.device'); if (!dev) return;
  dev.style.width = ''; dev.style.right = '';

  /* iPhone Duo, home-screen app (Jack, 2026-12-10, three screenshots): after the app is left and reopened on the open
     screen, iOS gives it a shorter area, about 82 points less, pushed down from the top. The page itself still covers the
     whole screen (the empty band is the page's own background colour), so the page can see it happen: the frame is shorter
     than it was when the app was left, at the same width, with no keyboard. Nobody can run a Duo here, so this tries the
     known ways to make iOS measure again, one after the other, and stops at the first that works:
       1. write the viewport setting again   2. hide and show the frame   3. load the app again (only with nothing typed,
     at most once every two minutes).
     Only on a Duo-sized touch screen as a home-screen app. */
  const home = () => navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  const box = () => { const r = dev.getBoundingClientRect(); return {w:innerWidth, h:Math.round(r.height)}; };
  let was = null, run = 0, tried = [];
  /* Jack's numbers (2026-12-11): whole = window 951x669, outer 669; short = window 951x587, outer still 669, safe areas
     unchanged, nothing scrolled. So iOS hands the whole page a window 82 points shorter and parks it lower; the page is
     not laid out wrong inside it. The sure sign is the window being shorter than the outer height. */
  /* only after the window has been whole at this width since the app was opened: a screen that always has such a gap is not this bug */
  const whole = {};
  const gap = () => { const o = outerHeight - innerHeight; return home() && o >= 40 && o <= 170 ? o : 0; };
  const lost = () => {
    if (KB_FIELD(document.activeElement)) return 0;
    const o = gap(); if (o && whole[innerWidth]) return o;
    if (!was) return 0; const b = box(), d = was.h - b.h; return b.w === was.w && d >= 40 && d <= 170 ? d : 0; };
  /* (2026-12-12) Found on the phone with a bare test page (since removed): the short window is iOS's own bug (a page with
     nothing but our head tags shrinks the same way; Jack's Apple report is filed), a reload does not cure it, but switching the viewport setting to
     viewport-fit=contain and back to cover does: iOS measures the window again and hands back the full height (587 -> 669
     in Jack's log). Writing the SAME setting again, which is what the first attempt did, changes nothing. The app is
     narrower for the moment in between (the side safe area), so it is covered for that long. Two misses in a row and it
     is left alone until the app is next left and reopened. */
  let vFail = 0;
  const refit = force => {
    const m = document.querySelector('meta[name="viewport"]'); if (!m) return false;
    if (!force && vFail >= 2) return false;
    const c = m.content; if (/viewport-fit=contain/.test(c)) return false;
    document.documentElement.classList.add('duo-refit');
    m.content = 'width=device-width,initial-scale=1,viewport-fit=contain';
    setTimeout(() => { m.content = c; }, 400);
    setTimeout(() => document.documentElement.classList.remove('duo-refit'), 650);
    setTimeout(() => { const d = gap(); vFail = d ? vFail + 1 : 0; if (!d) quiet = 0; }, 1100);
  };
  const steps = [['refit', () => refit(false)]];
  const check = (id, i) => {
    if (id !== run || document.hidden) return;
    const d = lost();
    if (!d) return;
    if (i >= steps.length) return;
    const [name, fn] = steps[i];
    if (fn() !== false) tried.push(name);
    setTimeout(() => check(id, i + 1), 1300);
  };
  /* (2026-12-11) The first version only compared with the size at the moment the app was left, and never fired on Jack's
     phone: iOS seems to have shrunk the app before telling it that it was being left, or told it nothing. Now the
     yardstick is the tallest the frame has been at this width since the app was opened, and the check runs after every
     sign of life (shown, focused, resized), not only after a "you were away". It is only a yardstick for noticing:
     nothing is ever sized from it. */
  const tall = {};
  const learn = () => { if (document.hidden || KB_FIELD(document.activeElement)) return; if (home() && Math.abs(outerHeight - innerHeight) < 40) whole[innerWidth] = true; const b = box(); if (b.h > (tall[b.w] || 0)) tall[b.w] = b.h; if (tall[b.w] && (!was || was.w !== b.w || was.h < tall[b.w])) was = {w:b.w, h:tall[b.w]}; };
  let wait = 0, quiet = 0;
  const back = () => {
    learn();
    if (!home() || !views[0]?._duo || !was || !lost() || Date.now() < quiet) return;
    clearTimeout(wait); const id = ++run; tried = [];
    /* one round of tries, then leave it alone for a while: a short frame that nothing cures must not loop */
    wait = setTimeout(() => { if (lost()) { quiet = Date.now() + 15000; check(id, 0); } }, 400);
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) { run++; vFail = 0; quiet = 0; } else [0, 500, 1500].forEach(ms => setTimeout(back, ms)); });
  for (const t of ['pageshow', 'focus', 'resize', 'orientationchange']) addEventListener(t, () => [0, 500, 1500].forEach(ms => setTimeout(back, ms)));
  window.visualViewport?.addEventListener('resize', () => setTimeout(back, 300));
  /* (2026-12-12) Jack: it fixed itself only every other time. The 15 second rest after a round was also swallowing the
     next return to the app. The rest now ends when the fix worked or the app is left, and the check also runs on a
     slow tick, in case iOS brings the app back without telling it. */
  setInterval(() => { if (!document.hidden) back(); }, 1500); setTimeout(back, 2500);
};
})();
