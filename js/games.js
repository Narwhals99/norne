/* =====================================================================
   NORNE — minigames (Jake, 2026-12-10). GM tools > Minigames.
   The GM picks a game, the chat, and who plays: the player characters and NPCs of that chat's scene. The game goes into
   the chat as one card; anyone in it opens the table from there. Players play for themselves, the GM plays the NPCs.

   Fanik    roulette: 0 (Oasis) and 1-36 in Dune (yellow) and Moon (black), columns, quarters, splits and corners.
   Firzhbal blackjack to 15, no dealer: 4 suits (Gold, Silver, Meteorite, Obsidian) of Miner (1 or 8) .. King (7).
            Miner + King is a Diamond. Best hand takes the pot; ties split it. The GM can give the cards pictures.
   Gorfog   Fate dice: peace (blank), victory (+), defeat (−). Six dice each, four rounds, antes between rounds.

   The message: {kind:'game', ch, by:'gm', text, mg:{g:'fanik'|'firz'|'gorfog', pl:[{k, n, c?, npc?}], gold, ante, ...}}
   pl[].k is a seat ('p1') for a player character, 'n:<name>' for an NPC.
   What each player does is their own field, mv.<seat> (a JSON string), written alone like reactions (sync.js N.saveMv),
   so two players acting at once never overwrite each other; the GM's NPCs keep theirs in mg.np['n:<name>'].
   Everything else (who has which card, which dice, whose turn, the pot) is worked out the same on every screen from
   the cards and dice dealt at the start (mg) and what everyone has done since. Only the GM changes mg.
   ===================================================================== */
(function(){
const N = window.N, {esc, IC} = N;
const G = () => N.G, isGM = v => v.role === 'gm';
const mg = N.mg = {};
const rnd = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 4294967296; };
const shuffle = l => { l = l.slice(); for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
const J = s => { if (!s) return null; if (typeof s !== 'string') return s; try { return JSON.parse(s); } catch(e) { return null; } };
const uid = p => p + Date.now().toString(36) + Math.floor(rnd() * 1e6).toString(36);
const gold = n => `${(+n || 0).toLocaleString('en-US')} gold`;
const sg = n => n > 0 ? '+' + n.toLocaleString('en-US') : n < 0 ? '−' + (-n).toLocaleString('en-US') : '0';

mg.GAMES = {
  fanik:{n:'Fanik', ic:'wheel', sub:'Bet on the wheel: Dune or Moon, columns, quarters, numbers', max:0},
  firz:{n:'Firzhbal', ic:'cards', sub:'Cards: get closest to 15 without going over', max:6},
  gorfog:{n:'Gorfog', ic:'dice', sub:'Fate dice: most victories after four rounds takes the pot', max:6}};

/* ---------- who plays ---------- */
const plName = p => p.n || '?';
const plObj = p => { if (!p.k.startsWith('n:')) { const c = holder(p), P = G().P[p.k] || {}; return {name:p.n, portrait:c && c.built ? c.portrait : null, color:P.color || 'var(--accent)'}; } const n = N.npcByName(p.n); return {name:p.n, portrait:n && n.portrait, color:'var(--c-npc)'}; };
const plAv = (p, s = 28) => N.av(plObj(p), s);
/* the card whose gold pays: a player character's card or an NPC's card (one-off NPCs have none and play without gold) */
const holder = p => { const g = G(); if (p.guest) return null;
  if (!p.k.startsWith('n:')) return p.c ? g.chars[p.c] : N.charOf(p.k);
  if (p.npc) return g.npcs.find(x => x.id === p.npc);
  const n = !p.x && N.npcByName(p.n); if (n) return n;
  /* a one-off NPC of the scene plays with the gold the GM gave them in the scene (Jake 2026-12-11) */
  const x = p.x && ((g.extras || {})[p.xc] || []).find(e => e.id === p.x); return x && x.gold != null ? x : null; };
const goldOf = p => { const o = holder(p); return o ? Math.max(0, parseInt(o.gold, 10) || 0) : null; };
/* A guest with no purse can play a hand but contributes no real gold.
   A tie distributes whole coins in seating order. No funded winner returns all stakes. */
function splitPot(st, win, pot){
  const winners = win.filter(s => !s.p.guest);
  st.forEach(s => {
    const i = winners.indexOf(s);
    s.net = !winners.length ? 0 : (i < 0 ? 0 : Math.floor(pot / winners.length) + (i < pot % winners.length ? 1 : 0)) - s.stake;
  });
}
/* what each one has chosen: a player's own field, the GM's NPCs in the game itself */
const intent = (m, k) => k.startsWith('n:') ? J((m.mg.np || {})[k]) : J((m.mv || {})[k]);
const me = (v, m) => { const L = m.mg.pl; if (!isGM(v)) return L.find(p => p.k === v.role) || null;
  const npcs = L.filter(p => p.k.startsWith('n:')), tk = turnKeys(m).filter(k => k.startsWith('n:'));
  /* the GM plays every NPC: when it is an NPC's turn, the table is theirs without picking them first */
  if (tk.length) return npcs.find(p => p.k === (tk.includes(v.ui.mgAs) ? v.ui.mgAs : tk[0])) || null;
  return npcs.find(p => p.k === v.ui.mgAs) || npcs[0] || null; };
const turnKeys = m => { const g = m.mg; if (g.over) return []; if (g.g === 'firz') { const S = fzState(m); return S && S.turn && !S.over ? [S.turn.p.k] : []; }
  if (g.g === 'gorfog') { const S = gfState(m); return S.over ? [] : S.turn.map(s => s.p.k); } return []; };
/* one redraw when an animation on the table ends (cards turned over, dice set aside) */
let _anim = 0, _animAt = 0;
const redrawAt = ms => { const at = Date.now() + ms; if (_anim && _animAt <= at && _animAt > Date.now()) return; clearTimeout(_anim); _animAt = at; _anim = setTimeout(() => { _anim = 0; N.renderAll(); }, ms + 30); };
function setIntent(v, m, k, o){
  if (k.startsWith('n:')) { if (!isGM(v)) return; m.mg.np = {...(m.mg.np || {}), [k]:JSON.stringify(o)}; }
  else { if (v.role !== k) return; m.mv = {...(m.mv || {}), [k]:JSON.stringify(o)}; N.saveMv && N.saveMv(m, k); }
  N.renderAll();
}

/* ======================= Fanik (roulette) ======================= */
const DUNE = [1,3,5,7,8,12,14,15,16,19,23,24,27,28,29,32,34,36], MOON = [2,4,6,9,10,11,13,17,18,20,21,22,25,26,30,31,33,35];
const WHEEL = [0,1,2,3,4,5,6,7,9,8,10,12,11,14,13,15,17,16,18,19,20,23,21,24,22,27,25,28,26,29,30,32,31,34,33,36,35];
const colOf = n => n === 0 ? 'oasis' : DUNE.includes(n) ? 'dune' : 'moon';
/* a spot: n:<num> (a number, or 0 for the Oasis), s:a-b (two side by side), c:a-b-c-d (four in a square), col:1..3, q:1..4, dune, moon */
const SPOT = {
  n:{mult:35, w:'Number'}, s:{mult:17, w:'Split'}, c:{mult:8, w:'Corner'}, r:{mult:11, w:'Row'}, col:{mult:2, w:'Column'}, q:{mult:3, w:'Quarter'}, dune:{mult:1, w:'Dune'}, moon:{mult:1, w:'Moon'}};
const spotKind = s => s.split(':')[0];
const spotNums = s => { const [k, x] = s.split(':'); return k === 'n' || k === 's' || k === 'c' ? x.split('-').map(Number) : k === 'r' ? [3 * x - 2, 3 * x - 1, 3 * x] : []; };
const spotWins = (s, n) => { const k = spotKind(s), x = +(s.split(':')[1] || 0);
  if (k === 'n' || k === 's' || k === 'c' || k === 'r') return spotNums(s).includes(n);
  if (n === 0) return false;
  if (k === 'col') return (n - 1) % 3 === x - 1; if (k === 'q') return Math.ceil(n / 9) === x;
  if (k === 'dune') return DUNE.includes(n); if (k === 'moon') return MOON.includes(n); return false; };
const spotName = s => { const k = spotKind(s), x = s.split(':')[1];
  return k === 'n' ? (x === '0' ? 'Oasis' : 'Number ' + x) : k === 's' ? 'Split ' + x.replace(/-/g, ' & ') : k === 'c' ? 'Corner ' + x.replace(/-/g, ', ') : k === 'r' ? `Row ${3 * x - 2}, ${3 * x - 1}, ${3 * x}` : k === 'col' ? 'Column ' + x : k === 'q' ? 'Quarter ' + x : k === 'dune' ? 'Dune' : 'Moon'; };
const rowCol = n => [Math.ceil(n / 3), (n - 1) % 3];
/* two numbers picked: side by side makes a split, corner to corner a square of four */
function pairSpot(a, b){
  if (!a || !b || a === b) return null; const [ra, ca] = rowCol(a), [rb, cb] = rowCol(b);
  if ((ra === rb && Math.abs(ca - cb) === 1) || (ca === cb && Math.abs(ra - rb) === 1)) return 's:' + [a, b].sort((x, y) => x - y).join('-');
  if (Math.abs(ra - rb) === 1 && Math.abs(ca - cb) === 1) { const r = Math.min(ra, rb), c = Math.min(ca, cb), tl = (r - 1) * 3 + c + 1; return 'c:' + [tl, tl + 1, tl + 3, tl + 4].join('-'); }
  return null;
}
const fkBets = (m, k) => { const it = intent(m, k); return it && it.r === m.mg.r ? (it.b || []) : []; };
const fkStake = (m, k) => fkBets(m, k).reduce((a, b) => a + b[1], 0);
const fkNet = (bets, n) => bets.reduce((a, [s, amt]) => a + (spotWins(s, n) ? amt * SPOT[spotKind(s)].mult : -amt), 0);
const FK_MS = 2700, FK_SEEN = new Map();
/* how far into its spin the wheel is on this screen. The spin starts when this screen first sees it, so a player whose
   copy arrives a second late, or whose phone clock runs ahead of the GM's, still watches the whole spin. A spin first
   seen long after it happened (opening Norne later) just shows where the ball landed. */
function fkAge(m, sp){
  if (!sp) return 0;
  const key = m.id + ':' + m.mg.r + ':' + sp.n + ':' + sp.t, now = Date.now();
  let at = FK_SEEN.get(key);
  if (at == null) { at = Math.abs(now - (+sp.t || 0)) < 30000 ? now : -Infinity; FK_SEEN.set(key, at); }
  return now - at;
}
function fkWheel(rot, spin, age){
  const R = 100, step = 360 / WHEEL.length, pt = (r, deg) => { const a = (deg - 90) * Math.PI / 180; return [(r * Math.cos(a)).toFixed(2), (r * Math.sin(a)).toFixed(2)]; };
  const parts = WHEEL.map((n, i) => { const s = i * step, e = s + step, [x0, y0] = pt(R, s), [x1, y1] = pt(R, e), mid = s + step / 2, [tx, ty] = pt(84, mid);
    return `<g class="fk-p ${colOf(n)}"><path d="M0 0L${x0} ${y0}A${R} ${R} 0 0 1 ${x1} ${y1}Z"/><text x="${tx}" y="${ty}" transform="rotate(${mid.toFixed(1)} ${tx} ${ty})" text-anchor="middle" dominant-baseline="middle">${n}</text></g>`; }).join('');
  const sty = rot != null ? `--r:${rot}deg${spin ? `;animation-delay:-${Math.max(0, age)}ms` : ''}` : '';
  return `<div class="fk-wheel${spin ? ' spin' : ''}"><span class="fk-ptr"></span><div class="fk-rot"${sty ? ` style="${sty}"` : ''}><svg viewBox="-104 -104 208 208" aria-hidden="true">${parts}<circle class="fk-ring" r="68"/><circle class="fk-hub" r="66"/><circle class="fk-rim" r="101"/></svg></div></div>`;
}
function fkSpin(){ const i = Math.floor(rnd() * WHEEL.length), step = 360 / WHEEL.length, at = i * step + step * (.2 + rnd() * .6);
  return {n:WHEEL[i], rot:Math.round((6 * 360 + 360 - at) * 10) / 10}; }
/* The game stays in Norne's sheet stack. Keep decisions separate from session management. */
/* Wheel spins, card deals and dice throws are the game itself, so they play at every graphics level (they spun on Low before
   the windowed tables); only the device's reduced-motion setting skips them. Gorfog's dice also follow the Dice rolls lever. */
const motion = () => !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const resultMotion = () => motion() && N.gfx?.().tableFx !== 0;

/* Align newly mounted animations with the round clock. Rewriting a negative
   CSS delay during a sync advances the same animation twice. */
mg.syncMotion = root => {
  const now=Date.now(), frame=document.timeline?.currentTime;
  if (frame == null) return;
  for (const el of root.querySelectorAll('.mg-sheet [data-fx-at]')) {
    const at=+el.dataset.fxAt;
    if (el._fxAt===at) continue;
    el._fxAt=at;
    for (const anim of el.getAnimations?.() || []) anim.startTime=frame+(at-now);
  }
};
const action = (id, label, hint = '', style = '', extra = '') =>
  `<button type="button" class="mg-action ${style}" data-a="mg" data-v="${id}" ${extra}><b>${label}</b>${hint ? `<small>${hint}</small>` : ''}</button>`;
const stakeText = (g, amount) => g.gold ? gold(amount) : `${amount} ${amount === 1 ? 'chip' : 'chips'}`;
const stakes = (g, round, amount, name = 'Pot', status = '') =>
  `<div class="mg-pot"><span>${round}</span><strong>${IC('coins')}${name} ${stakeText(g,amount)}</strong><span>${g.gold ? `Ante ${gold(g.ante || 0)}` : 'Practice'}</span>${status ? `<small>${status}</small>` : ''}</div>`;
const nameplate = (p, label = '') => `<div class="mg-person">${plAv(p,28)}<b>${esc(plName(p))}</b>${label ? `<span>${label}</span>` : ''}</div>`;
const notice = (text, cls = '') => `<p class="mg-you ${cls}" role="status">${text}</p>`;
const delta = (g,n) => n === 0 ? 'Even' : `${sg(n)} ${g.gold ? 'gold' : 'chips'}`;

const cues = new WeakMap();
function roundCues(v,m) {
  const g=m.mg, key=m.id+'|'+(g.h ?? 0);
  let cue=cues.get(v);
  if (cue?.key!==key) {
    cue={key, cards:new Map(), rolls:new Map(), seen:false, outcomes:new Map()};
    cues.set(v,cue);
  }
  return cue;
}
function outcome(v,m,title,detail,net,tone) {
  const g=m.mg, cue=roundCues(v,m);
  if (g.voided || holdOf(m) || paying===m.id || awaitingPayout(m)) return '';
  const type=tone || (net>0?'win':net<0?'loss':'even');
  if (!cue.outcomes.has(type)) cue.outcomes.set(type, cue.seen && resultMotion()?Date.now():0);
  const play=resultMotion() && Date.now()-cue.outcomes.get(type)<1600;
  const amount=net==null?'':`<strong>${net?IC('coins'):''}${delta(g,net)}</strong>`;
  const glyph=type==='win' ? '<path d="M4 23 1 7l9 7 6-12 6 12 9-7-3 16H4Zm1 3h22v4H5Z"/>' :
    type==='bust' || type==='loss' ? '<path d="M4 2h15l-8 13 6 2-9 13H4Zm24 0v28H12l11-15-6-2 7-11Z"/>' :
    '<path d="M16 1 29 16 16 31 3 16Zm0 6-8 9 8 9 8-9Z" fill-rule="evenodd"/>';
  const sparks=type==='win' && play && N.gfx?.().tableFx===2 ? '<i class="mg-rays"></i><i class="mg-stars"></i>' : '';
  return `<div class="mg-result ${type}${play?' enter':''}" role="status" aria-atomic="true">
    <div class="mg-medal" aria-hidden="true">${sparks}<svg viewBox="0 0 32 32" fill="currentColor">${glyph}</svg></div>
    <div class="mg-verdict"><b>${esc(title)}</b><span>${detail}</span></div>${amount}</div>`;
}
function fkHtml(v,m,p){
  const g=m.mg, ui=v.ui, sp=g.sp?.[g.r], can=!!p && !sp && !g.over;
  const age=fkAge(m,sp), spin=!!sp && age<FK_MS && motion();
  if(sp && age<FK_MS)redrawAt(FK_MS-age);
  const mode=['one','row','two'].includes(ui.mgMode)?ui.mgMode:'one', chip=ui.mgChip||5, first=ui.mgSel?.[0];
  const all=g.pl.map(x=>[x,sp?.bets?.[x.k]?J(sp.bets[x.k])||[]:fkBets(m,x.k)]);
  const mine=all.find(([x])=>x===p)?.[1]||[];
  const total=b=>b.reduce((n,[,a])=>n+a,0);
  const left=p && g.gold && goldOf(p)!=null?goldOf(p)-total(mine):null;
  const choice=(id,k,text,on)=>`<button type="button" data-a="mg" data-v="${id}" data-k="${k}" aria-pressed="${on}">${text}</button>`;
  /* Jake's table (2026-12-10): the Oasis on top, the numbers in three columns, each Quarter to the right of its nine numbers,
     Dune and Moon to the right of those, and the Columns underneath. Every player's chips show on the board; the spots
     that won light up once the ball lands. The board stays in view for the GM and after the spin, just not tappable. */
  const tot=s=>all.reduce((n,[,b])=>n+b.filter(x=>x[0]===s).reduce((q,x)=>q+x[1],0),0);
  const pairTot=n=>all.reduce((q,[,b])=>q+b.filter(([s])=>['s','c'].includes(spotKind(s)) && spotNums(s).includes(n)).reduce((r,x)=>r+x[1],0),0);
  const settled=sp && !spin;
  const cell=(key,label,cls,pos)=>{
    const nums=spotNums(key), n=nums.length===1?nums[0]:null, row=n>0?'r:'+Math.ceil(n/3):null;
    const t=tot(key), rt=row && (n-1)%3===0 ? tot(row) : 0, pt=n>0 ? pairTot(n) : 0;
    const on=mine.some(([s])=>s===key), won=settled && spotWins(key,sp.n);
    const marked=can && mode==='two' && first && n>0 ? (n===first?' pick':pairSpot(first,n)?' possible':'') : '';
    const desc=spotName(key)+' pays '+SPOT[spotKind(key)].mult+' to 1'+(t?`, ${stakeText(g,t)} on it`:'');
    return `<button class="fk-c ${cls}${on?' mine':''}${won?' won'+(resultMotion()?' pulse':''):''}${marked}" type="button" style="${pos}" data-a="mg" data-v="fkTap" data-k="${key}" title="${esc(desc)}" aria-label="${esc(desc)}" ${can?'':'disabled'}><span>${label}</span>${t?`<i class="fk-chip">${t}</i>`:''}${rt?`<i class="fk-chip row${mine.some(([s])=>s===row)?' mine':''}" title="${esc(stakeText(g,rt)+' on '+spotName(row))}">${rt}</i>`:''}${pt?`<i class="fk-chip pair">${pt}</i>`:''}</button>`;
  };
  let board=cell('n:0','Oasis','oasis','grid-column:1/4;grid-row:1');
  for(let n=1;n<=36;n++){const [r,c]=rowCol(n); board+=cell('n:'+n,n,colOf(n)+(r%3===0&&r<12?' qe':'')+(c<2?' ce':''),`grid-column:${c+1};grid-row:${r+1}`);}
  for(let q=1;q<=4;q++)board+=cell('q:'+q,`Quarter ${q}`,'side q'+q,`grid-column:4;grid-row:${(q-1)*3+2}/span 3`);
  board+=cell('dune','Dune','side dune big','grid-column:5;grid-row:2/span 6')+cell('moon','Moon','side moon big','grid-column:5;grid-row:8/span 6');
  for(let c=1;c<=3;c++)board+=cell('col:'+c,`Column ${c}`,'bot c'+c,`grid-column:${c};grid-row:14`);
  const hint={one:'Tap any spot to put a chip on it. Tap again to add another.',row:'Tap a number to bet on its row of three (11 to 1).',
    two:first?`Picked ${first}. Tap a lit number next to it for a split (17 to 1), or corner to corner for four (8 to 1).`:'Tap two numbers side by side for a split (17 to 1), or corner to corner for the four between them (8 to 1).'}[mode];
  const controls=can ? `<div class="fk-controls">
    <div class="fk-balance"><b>${isGM(v)?'Betting for ':''}${esc(plName(p))}</b><span>${stakeText(g,total(mine))} bet</span>${left==null?'':`<span>${gold(left)} left</span>`}</div>
    <div class="fk-chips" role="group" aria-label="Chip value">${[1,5,10,25,50,100].map(n=>choice('chip',n,n,n===chip)).join('')}</div>
    <div class="fk-modes" role="group" aria-label="Bet type">${[['one','Single spots'],['row','Rows'],['two','Split / corner']].map(([id,l])=>choice('mode',id,l,id===mode)).join('')}</div>
    <p class="fk-hint">${hint}</p></div>`:'';
  const table=`<div class="fk-board"><div class="fk-tab mode-${mode}">${board}</div></div>`;
  const bets=all.filter(([,b])=>b.length).map(([x,b])=>{
    const sums=new Map(); for(const [s,a] of b)sums.set(s,(sums.get(s)||0)+a);
    const net=sp && !spin && !holdOf(m) && !g.voided && !g.pendingSpin?fkNet(b,sp.n):null;
    return `<div class="fk-line">${nameplate(x,net===null?stakeText(g,total(b)):delta(g,net))}<span>${[...sums].map(([s,a])=>`<i class="${net===null?'':spotWins(s,sp.n)?'w':'l'}">${esc(spotName(s))} × ${a}</i>`).join(' · ')}</span></div>`;
  }).join('');
  const result=sp&&!spin?`<div class="fk-result"><span class="fk-ball ${colOf(sp.n)}">${sp.n}</span>${sp.n===0?'Oasis':colOf(sp.n)==='dune'?'Dune':'Moon'}</div>`:'';
  const wheel=`<div class="fk-host">${fkWheel(sp?sp.rot:null,spin,age)}${result}${controls}</div>`;
  const amount=all.reduce((n,[,b])=>n+total(b),0);
  const undo=can && mine.length?action('fkUndo','Undo','Last chip')+action('fkClear','Clear','My bets'):'';
  const book=`<div class="fk-book"><h3>${sp && !spin?'Round results':'Bets on the table'}</h3>${bets||'<p>No bets placed</p>'}</div>`;
  return {body:`<div class="fk"><div class="mg-pot"><span>Round ${g.r+1}</span><strong>${IC('coins')}${stakeText(g,amount)} bet</strong><span>${g.over?'Ended':sp?'Bets closed':'Bets open'}</span></div>
    <div class="fk-layout">${wheel}${table}</div>${book}</div>`,actions:undo, busy:spin?'Spinning…':''};
}

function fkTap(v, m, s){
  const g = m.mg, p = me(v, m); if (!p || (g.sp || [])[g.r] || g.over) return;
  const ui = v.ui, chip = ui.mgChip || 5;
  if (ui.mgMode === 'row') { const nums = spotNums(s); if (spotKind(s) !== 'n' || nums[0] === 0) { N.toast(v, 'Tap a number from 1 to 36 for its row.'); return; } s = 'r:' + Math.ceil(nums[0] / 3); }
  else if (ui.mgMode === 'two') { const nums = spotNums(s); if (nums.length !== 1 || nums[0] === 0) { N.toast(v, 'Pick numbers from 1 to 36 for a split or corner.'); return; }
    const sel = ui.mgSel || []; if (!sel.length || sel[0] === nums[0]) { ui.mgSel = sel[0] === nums[0] ? [] : [nums[0]]; N.render(v); return; }
    const sp2 = pairSpot(sel[0], nums[0]); if (!sp2) { ui.mgSel = [nums[0]]; N.toast(v, 'Those two aren’t side by side or corner to corner. Picked the new one instead.'); N.render(v); return; }
    ui.mgSel = []; s = sp2; }
  const left = g.gold && goldOf(p) != null ? goldOf(p) - fkStake(m, p.k) : Infinity;
  if (chip > left) { N.toast(v, left > 0 ? `Only ${gold(left)} left to bet.` : 'No gold left to bet.'); return; }
  setIntent(v, m, p.k, {r:g.r, b:[...fkBets(m, p.k), [s, chip]]});
}

/* ======================= Firzhbal (cards to 15) ======================= */
mg.SUITS = [['G', 'Gold'], ['S', 'Silver'], ['M', 'Meteorite'], ['O', 'Obsidian']];
mg.RANKS = ['Miner', 'Soldier', 'Captain', 'Commander', 'Prince', 'Queen', 'King'];
const DECK = mg.SUITS.flatMap(([s]) => [1,2,3,4,5,6,7].map(r => s + r));
const cardsOf = str => (str.match(/../g) || []);
const rankOf = c => +c[1];
const cardName = c => `${mg.RANKS[rankOf(c) - 1]} of ${(mg.SUITS.find(s => s[0] === c[0]) || [, ''])[1]}`;
const handVal = cs => { let s = cs.reduce((a, c) => a + rankOf(c), 0); if (cs.some(c => rankOf(c) === 1) && s + 7 <= 15) s += 7; return s; };
const isDiamond = cs => cs.length === 2 && cs.some(c => rankOf(c) === 1) && cs.some(c => rankOf(c) === 7);
/* Firzhbal comes in two kinds (Jake 2026-12-13); games from before that (no g.v) play as they did, every card face up.
   bluff  Bluffer's: no dealer, best hand takes the pot. Each player's second card is face down, seen only by that player.
   gamb   Gambler's: everyone plays the dealer, like blackjack. The dealer's second card is face down until the players are done
          (a dealer Diamond shows at once: Diamonds push, every other hand loses); then the dealer takes cards until 12 or more. */
const FZ_NAME = {bluff:'Bluffer’s Firzhbal', gamb:'Gambler’s Firzhbal'};
const gName = g => g.g === 'firz' ? FZ_NAME[g.v] || 'Firzhbal' : (mg.GAMES[g.g] || {}).n || 'Minigame';
mg.gName = gName;
const DEALER = {k:'dealer', n:'Dealer'}, DEALER_STOP = 12;
/* the most a hand could be worth when one of its cards is unseen (it isn't bust, so it is 15 at most) */
const maxWith = up => { let b = -1; for (let r = 1; r <= 7; r++) { const x = handVal([...up, 'X' + r]); if (x <= 15 && x > b) b = x; } return b < 0 ? handVal(up) : b; };


/* the hand as it stands: each player in order takes their two cards, then on their turn hits, stands or doubles */
function fzState(m){
  const g = m.mg, h = (g.hands || [])[g.h]; if (!h) return null;
  const gamb = g.v === 'gamb', deck = cardsOf(h.deck), L = g.pl, n = L.length; let ptr = 2 * n, turn = null;
  const st = L.map((p, i) => ({p, cards:[deck[i], deck[n + i]].filter(Boolean), done:false, dbl:false, stood:false}));
  const D = gamb ? {p:DEALER, cards:[deck[2 * n], deck[2 * n + 1]].filter(Boolean), done:false} : null;
  if (D) { ptr += 2; D.dia = isDiamond(D.cards); }
  for (const s of st) {
    if (D && D.dia) { s.done = true; continue; }
    if (isDiamond(s.cards)) { s.done = true; continue; }
    if (turn) continue;
    const it = intent(m, s.p.k), ok = it && it.h === g.h ? it : {}, forced = (g.fs || {})[s.p.k + ':' + g.h];
    if (ok.d) { if (deck[ptr]) s.cards.push(deck[ptr++]); s.dbl = true; s.done = true; continue; }
    for (let x = 0; x < (ok.x || 0) && handVal(s.cards) < 15 && deck[ptr]; x++) s.cards.push(deck[ptr++]);
    if (handVal(s.cards) >= 15 || !deck[ptr] || ok.s || forced) { s.done = true; s.stood = !!(ok.s || forced) && handVal(s.cards) <= 15; continue; }
    turn = s;
  }
  st.forEach(s => { s.v = handVal(s.cards); s.bust = s.v > 15; s.dia = isDiamond(s.cards); s.stake = s.p.guest ? 0 : (g.ante || 0) * (s.dbl ? 2 : 1); });
  const over = st.every(s => s.done), pot = st.reduce((a, s) => a + s.stake, 0);
  let win = [];
  if (D) {
    /* the dealer turns the hidden card once every player is done, and takes cards only while someone is left to beat */
    D.open = over || D.dia;
    if (over && !D.dia && st.some(s => !s.bust && !s.dia)) while (handVal(D.cards) < DEALER_STOP && deck[ptr]) D.cards.push(deck[ptr++]);
    D.v = handVal(D.cards); D.bust = D.v > 15;
    st.forEach(s => { s.net = !over ? 0 : D.dia ? (s.dia ? 0 : -s.stake) : s.bust ? -s.stake : s.dia ? Math.floor(s.stake * 1.5) : D.bust || s.v > D.v ? s.stake : s.v === D.v ? 0 : -s.stake; });
    if (over) win = st.filter(s => s.net > 0);
  } else {
    if (over) { const d = st.filter(s => s.dia); if (d.length) win = d; else { const ok = st.filter(s => !s.bust), best = Math.max(-1, ...ok.map(s => s.v)); win = ok.filter(s => s.v === best); } }
    splitPot(st, win, pot);
  }
  /* Bluffer's: the second card stays face down until the hand ends (or the hand is out in the open: bust or a Diamond) */
  st.forEach(s => { s.hid = g.v === 'bluff' && !over && !s.bust && !s.dia && s.cards.length > 1 ? 1 : -1; });
  const potWinners = win.filter(s => !s.p.guest);
  const unpaid = over && g.gold && !g.paid?.['h' + g.h];
  return {st, turn, over, pot, win, potWinners, unpaid, D, gamb, ptr};
}
/* a card picture as its own layer (not the app's shared .pic layer, which sits behind its box).
   The card takes the picture's own shape, so the whole picture shows, top to bottom (Jake 2026-12-13); a picture of an
   odd shape (square, wide) keeps the usual card shape and fits inside it. Shapes are measured once per picture. */
const AR = new Map();
const arOf = u => { if (AR.has(u)) return AR.get(u); AR.set(u, null);
  const im = new Image(); im.onload = () => { const r = im.naturalWidth / im.naturalHeight; AR.set(u, r >= .5 && r <= .9 ? +r.toFixed(4) : 0); redrawAt(0); }; im.src = u; return null; };
const picUrl = src => src && N.show(N.imgUrl(src));
const arStyle = src => { const u = picUrl(src), r = u && arOf(u); return r ? ` style="--ar:${r}"` : ''; };
const cardPic = src => { const u = picUrl(src); if (!u) return ''; const r = arOf(u); return `<i class="fz-img${r ? '' : ' fit'}" style="background-image:url(${esc(u)})"></i>`; };
/* a card's face: its picture when the GM gave it one (with its value in the corner, so the face always reads), else its name and value.
   A picture still on its way shows the drawn face meanwhile. */
const drawnFace = (c, sm, cls = '') => `<span class="fz-card ${c ? 'fz-' + c[0] : ''}${sm ? ' sm' : ''}${cls}" data-rank="${c ? rankOf(c) : 0}" title="${c ? esc(cardName(c)) : ''}"><b>${c ? rankOf(c) === 1 ? '1/8' : rankOf(c) : ''}</b><span>${c ? mg.RANKS[rankOf(c) - 1] : ''}</span><small>${c ? (mg.SUITS.find(s => s[0] === c[0]) || [, ''])[1] : ''}</small></span>`;
const cardHtml = (g, c, sm, cls = '') => { const pic = c && (g.pics || {})[c], bg = pic ? cardPic(pic) : '';
  if (bg) return `<span class="fz-card hasimg fz-${c[0]}${sm ? ' sm' : ''}${cls}" title="${esc(cardName(c))}"${arStyle(pic)}>${bg}<b class="fz-val">${rankOf(c) === 1 ? '1/8' : rankOf(c)}</b></span>`;
  return drawnFace(c, sm, cls); };
const backHtml = (g, sm, cls = '') => { const pic = (g.pics || {}).back, bg = pic ? cardPic(pic) : ''; return bg ? `<span class="fz-card hasimg back${sm ? ' sm' : ''}${cls}" title="Card back"${arStyle(pic)}>${bg}</span>` : `<span class="fz-card back none${sm ? ' sm' : ''}${cls}" title="No card back yet"></span>`; };
/* the back a dealt card shows before it turns over, or while it stays face down: the GM's picture, or a plain patterned back */
const dealtBack = (g, cls = '') => { const pic = (g.pics || {}).back, bg = pic ? cardPic(pic) : ''; return bg ? `<span class="fz-card hasimg back${cls}"${arStyle(pic)}>${bg}</span>` : `<span class="fz-card back deal${cls}"></span>`; };
/* Deal one card to each seat in turn, then repeat. A later draw or reveal
   gets its own start time so syncing a move never restarts the whole deal. */
const FLIP_MS=620, DEAL_GAP=125, REVEAL_GAP=390;
function dealTimes(v,m,S,now) {
  const cue=roundCues(v,m), g=m.mg, t=g.hands[g.h].t;
  const seats=S.D?[...S.st,S.D]:S.st;
  const old=!cue.seen && (S.over || (t && now-t>45000));
  // Deal the opening cards, then any new draws, then turn over the
  // opponents' hidden cards. The dealer takes extra cards last.
  let at=now+45;
  const queue=(id,gap)=>{
    if (cue.cards.has(id)) return;
    cue.cards.set(id,old?0:at);
    at+=gap;
  };
  const gap=S.gamb?FLIP_MS+100:REVEAL_GAP;
  for (let j=0;j<2;j++) seats.forEach((s,i)=>queue(i+':'+j,S.gamb?190:DEAL_GAP));
  S.st.forEach((s,i)=>{for(let j=2;j<s.cards.length;j++)queue(i+':'+j,gap);});
  seats.forEach((s,i)=>{
    const show=s===S.D ? s.open && !s.dia : g.v==='bluff' && !s.dia && !sees(v,s) && (S.over || s.bust);
    if(show){
      if(s===S.D && !cue.cards.has(i+':show'))at=Math.max(at+450,...[...cue.cards.values()].map(t=>t+gap));
      queue(i+':show',gap);
    }
  });
  if(S.D) for(let j=2;j<S.D.cards.length;j++)queue(S.st.length+':'+j,gap);
  return cue.cards;
}
/* who may look at a face-down card: its own player; the GM for the NPCs they play; no one for the dealer's */
const sees = (v, s) => s.p.k !== 'dealer' && (v.role === s.p.k || (isGM(v) && s.p.k.startsWith('n:')));
function fzHtml(v,m,p) {
  const g=m.mg, S=fzState(m);
  if (!S) return {body:notice('Waiting for the deal.')};
  const now=Date.now(), animate=motion(), my = S.st.find(s=>s.p===p), turn=my && my===S.turn;
  const times=dealTimes(v,m,S,now);
  let delay=0;
  const draw = (s,i) => {
    const dealer = s === S.D, hole = dealer ? (s.open ? -1 : 1) : s.hid;
    const privateCard = hole >= 0 && sees(v,s), hidden = hole >= 0 && !privateCard;
    let moving=false;
    const cards=s.cards.map((c,j)=>{
      const reveal=j===1 && times.has(i+':show');
      const at=times.get(i+':'+(reveal?'show':j));
      const ms=at-now;
      const inFlight = animate && ms+FLIP_MS>0;
      if (inFlight) {
        moving=true;
        delay=Math.max(delay,ms+FLIP_MS);
      }
      if (j===hole && hidden) {
        const back=dealtBack(g,' down');
        return inFlight ? `<span class="fz-slide" data-fx-at="${at}" style="--flip-ms:${FLIP_MS}ms">${back}</span>` : back;
      }
      const front=cardHtml(g,c);
      const card=inFlight ? `<span class="fz-flip${reveal?' showing':''}" data-fx-at="${at}" style="--flip-ms:${FLIP_MS}ms"><span class="fz-fb">${dealtBack(g)}</span><span class="fz-ff">${front}</span></span>` : front;
      return j===hole && privateCard ? `<span class="fz-mine" title="Hidden from other players">${card}<small>${IC('eye')}Private</small></span>` : card;
    }).join('');
    const visible=hidden ? s.cards.filter((_,j)=>j!==hole) : s.cards;
    const up=visible.reduce((n,c)=>n+rankOf(c),0), soft=visible.some(c=>rankOf(c)===1)&&up+7<=15;
    /* Bluffer's: the others see the most the hand could be from its face-up cards (Jake 2026-12-13); the dealer shows its face-up card */
    const total=moving?'…':hidden?(dealer?`${soft?up+'/'+(up+7):up} + ?`:`Up to ${maxWith(visible)}`):s.dia?'Diamond':String(s.v);
    return {s,cards,total,hidden};
  };
  const rows = S.st.map(draw), dealer = S.D && draw(S.D,rows.length);
  if (delay) redrawAt(delay);
  const finished=S.over && !delay;
  const seat = ({s,cards,total,hidden})=>{
    const own=s===my, house=s===S.D;
    const result = finished && !house && !S.unpaid && !s.p.guest;
    const status = g.over && !S.over ? 'Ended' : delay ? '' : s.bust ? 'Bust' : s.dia ? 'Diamond' : house ? (hidden?'Dealer':'Stood') :
      s===S.turn ? (own?'Your turn':'Deciding') : s.dbl?'Doubled':s.done?'Stood':'Waiting';
    const label = result ? delta(g,s.net) : status;
    const who = house ? `<div class="mg-person">${IC('cards')}<b>Dealer</b></div>` : nameplate(s.p,'');
    const value = `<strong class="fz-v">${total}</strong>`;
    const hand = `<div class="fz-hand">${cards}</div>`;
    const note = `<em class="${result ? (s.net>0?'up':s.net<0?'dn':'') : s===S.turn?'turn':''}">${label}${s.p.guest?' · Guest':''}</em>`;
    const content = own ? `<div class="fz-owner">${who}${note}</div>${hand}<div class="fz-total">${value}<span>${delay?'Target 15':s.bust?'Bust':s.dia?'Best hand':'Target 15'}</span></div>`
      : `${who}${hand}<div class="fz-caption">${value}${house && hidden?'':note}</div>`;
    return `<div class="fz-seat${own?' me':''}${s===S.turn?' turn':''}${house?' fz-dealer':''}${s.bust&&!delay?' bust':''}${s.dia&&!delay?' dia':''}">${content}</div>`;
  };
  const left = p && g.gold && !p.guest ? (goldOf(p) ?? 0)-(g.ante||0) : Infinity;
  const extra = g.ante || 0;
  const guard = S.gamb && S.turn ? `data-id="${esc(m.id)}" data-h="${g.h}" data-seat="${esc(S.turn.p.k)}" data-count="${S.turn.cards.length}" data-ante="${g.ante}"` : '';
  const acts = turn ? action('fzHit','Draw','One more card','main',guard) +
    action('fzStand','Stand',`Keep ${my.v}`,'',guard) +
    (my.cards.length===2 ? action('fzDbl','Double',left<extra?'Low balance':my.p.guest?'Draw once':`+${stakeText(g,extra)} · 1 card`,'',guard+(left<extra?' disabled':'')) : '') : '';
  const manage = isGM(v) && S.turn && !S.turn.p.k.startsWith('n:') ? action('fzForce','Stand for '+esc(plName(S.turn.p)),S.gamb?'Keep '+S.turn.v:'','',`data-k="${esc(S.turn.p.k)}" ${guard}`) : '';
  let end='';
  if (finished && S.unpaid && !holdOf(m) && !g.over) end=notice('Waiting for payout…');
  if (!delay && my?.bust && !S.over && !g.over) end=outcome(v,m,'Bust!',`${my.v} is over 15`,null,'bust');
  if (finished && !S.unpaid) {
    const names = list=>list.map(s=>esc(plName(s.p))).join(' & ');
    const w=S.potWinners, d=S.D;
    const detail=S.gamb ? (d.bust?`Dealer busts on ${d.v}`:d.dia?'Dealer has a Diamond':`Dealer stands on ${d.v}`) :
      w.length ? `${names(w)} ${w.length>1?'split':'wins'} ${stakeText(g,S.pot)} with ${w[0].dia?'a Diamond':w[0].v}` :
      S.win.length?'A guest won. Stakes returned.':'Everyone went bust. Stakes returned.';
    if (my && !my.p.guest) {
      const title=S.gamb && isGM(v) ? plName(my.p)+(my.bust?' busts':my.net>0?' wins':my.net<0?' loses':' pushes') :
        my.bust?'Bust!':my.net>0?(my.dia?'Diamond!':w.length>1?'Split pot!':'You won!'):my.net<0?'You lost':S.gamb?'Push':'Stakes returned';
      end=outcome(v,m,title,my.bust?`${my.v} is over 15. ${detail}`:detail,my.net,my.bust?'bust':'');
    } else {
      const headline=S.gamb?(S.win.length?`${S.win.map(s=>plName(s.p)).join(' & ')} ${S.win.length>1?'win':'wins'}`:S.st.some(s=>s.net<0)?'Dealer wins':'Push'):'Hand complete';
      end=outcome(v,m,headline,detail,null,'even');
    }
  }
  const paid=finished && g.gold && !S.unpaid ? (S.st.some(s=>s.net)?'Gold transferred':'No gold changed hands') : '';
  const wait=S.turn && !turn ? notice(`Waiting for ${esc(plName(S.turn.p))} to draw or stand.`) : '';
  const pot=stakes(g,`Hand ${g.h+1}`,S.pot,S.gamb?'Bets':'Pot',paid);
  /* the deck shows the GM's card back and how many cards are left in it (Jake 2026-12-11) */
  const inDeck=cardsOf(g.hands[g.h].deck).length-S.ptr;
  const deck=(g.pics||{}).back?`<div class="fz-deck" title="${inDeck} cards left in the deck">${backHtml(g,true)}<small>${inDeck} left</small></div>`:'';
  if(S.gamb) return {salon:{S,rows,dealer,my,delay,times,inDeck,deck,pot,end,acts,manage,wait,finished}};
  const opponents = `<div class="fz-seats">${rows.filter(r=>r.s!==my).map(seat).join('')}</div>`;
  const player = my ? seat(rows.find(r=>r.s===my)) : '';
  return {body:`<div class="fz">${deck}${pot}${end}${opponents}${player}</div>`, actions:acts||wait, manage,
    busy:delay?(S.over?'Revealing hands…':'Dealing…'):''};
}

/* Gambler's only. The same resolver, receipts and masked card markup drive the
   accessible table at every level. The optional renderer never receives a deck. */
const salonViews = new WeakMap(), salonRuns = new WeakMap(), sounds = new WeakMap(), rosters = new WeakMap();
function salonAngles(n,own){
  const angles=n===1?[0]:n===2?[-1.08,1.08]:Array.from({length:n},(_,i)=>(i-(n-1)/2)*2*Math.PI/(n+1));
  const offset=Math.floor((n-1)/2)-Math.max(0,own);
  return [...angles.map((_,i)=>angles[(i+offset+n)%n]),Math.PI];
}
// The overhead view shares the seat order, masked card markup and absolute
// timestamps with the full scene. It works without images, modules or WebGL.
function overhead(angles,rows,turn,own,note){
  const spots=rows.map((row,i)=>{
    const {s,cards,total}=row;
    const x=50+33*Math.sin(angles[i]),y=50+32*Math.cos(angles[i]);
    const name=esc(plName(s.p)), caption=note(row);
    const score=total==='Diamond'?'♦15':total.replace(' + ?','+?');
    return `<div class="sal-spot${s===turn?' current':''}${s===own?' local':''}${caption?' caption':''}" data-chair="${i}" style="left:${x}%;top:${y}%">
      <span><b>${name}</b><i> · </i><strong>${score}</strong>${caption?`<small>${caption}</small>`:''}</span><div>${cards}</div><i class="sal-stem"></i></div>`;
  });
  return `<div class="sal-flat"><div class="sal-felt"><i>15</i>${spots.join('')}</div></div>`;
}
function salonSheet(v,m,view,ui){
  const {S,rows,dealer,my,delay,times,inDeck,deck,pot,end,acts,manage,wait,finished}=view;
  const {title,close,picker,locked,hold,rules}=ui, g=m.mg, gm=isGM(v), gfx=N.gfx();
  const turn=S.turn, local=gm?null:my, active=turn && !g.over && !delay && !locked;
  const paid=finished && !S.unpaid && !hold && !g.voided;
  const own=rows.find(r=>r.s===local), other=rows.filter(r=>r!==own);
  const angles=salonAngles(rows.length,S.st.indexOf(local));
  const chair=s=>s===S.D?rows.length:S.st.indexOf(s);
  const recorded=s=>paid && s!==S.D && !s.p.guest;
  const statusOf=({s,hidden})=>{
    if(recorded(s))return s.net===0?'Push':delta(g,s.net);
    return g.over&&!S.over?'Ended':delay?'…':s.bust?'Bust':s.dia?'Diamond':
      s===S.D?(hidden?'Automatic':'Stood'):active && s===turn?(s===local?'Your turn':'Deciding'):s.dbl?'Doubled':s.done?'Stood':'Waiting';
  };
  const note=row=>{
    if(gm||row.s===local||delay)return '';
    const status=statusOf(row);
    return status==='Waiting'||status==='Automatic'?'':status;
  };
  const seat=row=>{
    const {s,cards,total}=row;
    const house=s===S.D, player=s===local, on=active && s===turn;
    const result=recorded(s), status=statusOf(row);
    const desc=house?'':s.p.guest?'Guest':stakeText(g,s.stake);
    const kind=house?'':s.p.k.startsWith('n:')?'NPC':'PC';
    const who=house?IC('cards'):plAv(s.p,player?46:32);
    return `<div class="sal-seat${player?' me':''}${house?' fz-dealer':''}${on?' current':''}" data-chair="${chair(s)}" ${gm&&gfx.salon?'tabindex="0"':''} ${on?'aria-current="true"':''}>
      <div class="sal-name">${who}<div><b>${esc(plName(s.p))}</b><small>${gm&&kind?kind+' · ':''}${desc}</small></div></div>
      <div class="fz-hand">${cards}</div>
      <div class="sal-value"><strong${total==='Diamond'&&result?' class="sal-diamond"':''}>${total==='Diamond'&&!result?'15':total}</strong><em class="${result?(s.net>0?'up':s.net<0?'dn':''):on?'turn':''}">${status}</em></div>
    </div>`;
  };
  const line=delay?notice(S.over?'Revealing hands…':'Dealing…'):g.over?notice('Session ended'):
    turn===my && gm && turn?notice('Playing as '+esc(plName(turn.p))):gm&&turn?notice(esc(plName(turn.p))+' is deciding'):wait;
  const foot=mg.foot(v,m);
  const play=g.over || delay?'':locked||S.over?foot:acts||manage;
  const stop=gm&&!locked&&!g.over?action('end','End session','','danger small',`data-id="${esc(m.id)}" data-h="${g.h}"`):'';
  const actionLine=hold || (locked && !delay ? (foot?'':end||notice('Waiting for payout…')) :
    end || (S.over&&!delay?'':line));
  // The GM keeps the original turn order. The player's fallback follows the
  // table from left to right, independently of turn order and local seat.
  const seats=gm?[dealer,...rows]:[...other,dealer].sort((a,b)=>
    Math.sin(angles[chair(a.s)])-Math.sin(angles[chair(b.s)]));
  const cue=roundCues(v,m), animate=motion();
  if(paid && cue.settled==null)cue.settled=animate && [...times.values()].some(t=>t>0) ? Date.now():0;
  const sources={};
  const picture=id=>{
    const src=g.pics?.[id];
    if(src && !(id in sources))sources[id]=picUrl(src);
  };
  if(gfx.salon)picture('back');
  const cast=[...rows,dealer].map(({s,hidden},i)=>{
    const house=s===S.D;
    // The house's second card is a back for the GM as well. Don't resolve
    // or download a custom face until it is public.
    const cards=s.cards.map((c,j)=>{
      const id=hidden && j===1?'back':c;
      if(gfx.salon)picture(id);
      return {id,at:animate?times.get(i+':'+j):0,show:animate&&j===1?times.get(i+':show')||0:0};
    });
    let look=null;
    if(gfx.salon && !house){
      const p=s.p, npc=p.k.startsWith('n:');
      const ref=npc?p.npc:p.c||N.charOf(p.k)?.id;
      // Use only locally visible cards. No look, notes or purse is copied to the game message.
      const card=npc?G().npcs?.find(o=>o.id===ref):G().chars?.[ref];
      if(card && (!npc || card.look3d || card.race || card.fig)) try {
        look=N.fig3d?.({id:ref,kind:npc?'npc':'pc',ref,name:p.n})?.l || null;
      }catch{} // A retired maker option cannot prevent a player from acting.
    }
    return {cards,look,name:plName(s.p),npc:!house&&s.p.k.startsWith('n:'),guest:!!s.p.guest,
      double:!!s.dbl,net:paid && !house?s.net:0};
  });
  salonViews.set(v,{id:m.id,hand:g.h,gm,angles,own:S.st.indexOf(local),turn:active?S.st.indexOf(turn):-1,
    cast,sources,paid,settled:cue.settled||0,animate,left:inDeck,gfx,query:gfx.salon?N.gfxQuery(N.GFX_MAKER):''});
  const mode=['2D','Fixed','3D'][gfx.salon], next=['moving 3D','2D','fixed 3D'][gfx.salon];
  const sound=sounds.has(v);
  return `<div class="sheet wide mg-sheet mg-firz mg-salon${animate?'':' no-fx'}" role="dialog" aria-modal="true" aria-label="${title}">
    <div class="mg-sheet-in sal-layout ${gm?'sal-gm':'sal-player'}" data-mg="${esc(m.id)}">
      <div class="sal-stage" aria-hidden="true">${overhead(angles,[...rows,dealer],active?turn:null,local,note)}</div>
      <div class="sh-h"><h2>${IC('cards')}${title}</h2>
        <button class="sal-tool" data-a="mg" data-v="salonSound" aria-label="Card and coin sounds" aria-pressed="${sound}">${IC(sound?'speaker':'mute')}</button>
        <button class="sal-tool" data-a="mg" data-v="salonMode" title="Switch to ${next}" aria-label="${mode}. Switch to ${next}">${['3D','2D','Fix view'][gfx.salon]}</button>
        ${rules}${close}</div>
      <div class="sal-meta">${gm?'':'<span class="sal-left">Target 15</span>'}${pot}${deck||`<span class="sal-left">${IC('cards')}${inDeck} left</span>`}</div>
      <div class="sal-panel">
        ${gm?`<div class="sal-title"><b>GM panel</b><span>Target 15</span></div>${!locked&&!g.over?picker:''}`:''}
        <div class="sh-b scroll sal-list" data-sk="sheet">${seats.map(seat).join('')}</div>
        <div class="sal-dock">
          ${own?seat(own):''}
          <div class="sal-decide">
            ${actionLine}
            ${play?`<div class="sh-f">${play}</div>`:''}
          </div>
          ${stop?`<div class="mg-gm">${stop}<span>Hand ${g.h+1}</span></div>`:''}
        </div>
      </div>
    </div></div>`;
}

// Optional local card and coin sounds. Don't start music over the GM's soundtrack.
function toggleSalonSound(v){
  const old=sounds.get(v);
  if(old){old.close();sounds.delete(v);return;}
  if(!window.AudioContext)return;
  try {
    const ctx=new AudioContext(), seen=new Set(), buffers={};
    ctx.resume().catch(()=>{});
    const state={close:()=>ctx.close().catch(()=>{}),sync(data){
      const play=(id,at)=>{
        if(!at || seen.has(at) || !buffers[id] || document.hidden)return;
        seen.add(at);
        const dt=(at-Date.now())/1000;
        if(dt<-.09)return;
        const source=ctx.createBufferSource();source.buffer=buffers[id];source.connect(ctx.destination);
        source.start(ctx.currentTime+Math.max(0,dt));
      };
      if(this.hand!==data.hand){seen.clear();this.hand=data.hand;}
      for(const s of data.cast)for(const c of s.cards)if(c.at||c.show)play('card',(c.show||c.at)+490);
      if(data.settled&&data.cast.some(s=>s.net))play('coins',data.settled+190);
    }};
    sounds.set(v,state);
    for(const id of ['card','coins'])fetch('art/ui/tavern/'+id+'.mp3').then(r=>r.arrayBuffer())
      .then(a=>ctx.decodeAudioData(a)).then(buffer=>{buffers[id]=buffer;}).catch(()=>{});
  } catch {}
}

// A redraw updates a snapshot, never recreates the canvas or restarts a deal.
// Closing the sheet cancels late imports, bakes and animation frames.
mg.syncSalon=v=>{
  const run=salonRuns.get(v);
  if(!run && !salonViews.has(v))return;
  const host=v.root.querySelector('.mg-salon .sal-stage'), data=salonViews.get(v);
  if(!host || !data){
    run?.abort.abort();salonRuns.delete(v);salonViews.delete(v);
    rosters.get(v)?.observer?.disconnect();rosters.delete(v);
    if(sounds.has(v))toggleSalonSound(v);
    return;
  }
  // Follow a new decision or orientation change after scroll restoration.
  // Leave the list alone when a GM scrolls back to inspect another player.
  const list=host.parentElement.querySelector('.sal-list');
  const focus=data.hand+'|'+data.turn;
  let roster=rosters.get(v);
  if(list && list!==roster?.list){
    roster?.observer?.disconnect();
    const follow=()=>{
      if(!list.isConnected)return;
      const row=list.querySelector('.current') || list.querySelector('.fz-dealer');
      if(!row)return;
      const a=list.getBoundingClientRect(),b=row.getBoundingClientRect();
      if(b.top<a.top)list.scrollTop+=b.top-a.top;
      else if(b.bottom>a.bottom)list.scrollTop+=b.bottom-a.bottom;
    };
    const observer=window.ResizeObserver && new ResizeObserver(follow);
    observer?.observe(list);
    roster={list,observer,follow};rosters.set(v,roster);
  }
  if(roster && roster.focus!==focus){
    roster.focus=focus;requestAnimationFrame(roster.follow);
  }
  sounds.get(v)?.sync(data);
  // A camera change keeps the same scene, figures and in-flight cards.
  const {salon,idle,fps,sharp,aa,smoke,crowd,tavern}=data.gfx;
  const key=JSON.stringify([data.id,data.gm,data.own,!!salon,idle,fps,sharp,aa,smoke,crowd,tavern,
    data.query,data.cast.map(s=>[s.name,s.npc,s.look])]);
  if(run?.host===host && run.key===key){
    run.data=data;
    if(!run.abort.signal.aborted)try{run.stage?.update(data)}catch{run.fallback()}
    return;
  }
  run?.abort.abort();salonRuns.delete(v);
  if(!data.gfx.salon)return;
  const abort=new AbortController(), slot={abort,host,key,data};
  salonRuns.set(v,slot);
  const fallback=slot.fallback=()=>{
    if(abort.signal.aborted)return;
    abort.abort();
    N.toast(v,'3D unavailable. Playing in 2D.');
  };
  import('./salon/stage.js').then(async module=>{
    if(abort.signal.aborted||!host.isConnected)return;
    slot.stage=await module.mount(host,slot.data,abort.signal,fallback);
    if(!abort.signal.aborted)slot.stage.update(slot.data);
  }).catch(fallback);
};
/* ======================= Gorfog (Fate dice) ======================= */
const FACES = '+-0';
const ICO = {
  '+':IC('swords'), '-':IC('skull'),
  '0':'<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M12 21c-.4-2.6-1-5.3-2.4-7.6C8.2 11 6.3 9.3 5 7.2 7.4 8.6 9.7 10.4 11.2 12.8c.3.5.6 1 .8 1.5.2-.5.5-1 .8-1.5 1.5-2.4 3.8-4.2 6.2-5.6-1.3 2.1-3.2 3.8-4.6 6.2C13 15.7 12.4 18.4 12 21z"/><ellipse cx="6.3" cy="12.6" rx="1.4" ry="2.6" transform="rotate(-38 6.3 12.6)"/><ellipse cx="17.7" cy="12.6" rx="1.4" ry="2.6" transform="rotate(38 17.7 12.6)"/><ellipse cx="4.4" cy="8.8" rx="1.2" ry="2.3" transform="rotate(-20 4.4 8.8)"/><ellipse cx="19.6" cy="8.8" rx="1.2" ry="2.3" transform="rotate(20 19.6 8.8)"/><ellipse cx="8.4" cy="16.2" rx="1.3" ry="2.4" transform="rotate(-58 8.4 16.2)"/><ellipse cx="15.6" cy="16.2" rx="1.3" ry="2.4" transform="rotate(58 15.6 16.2)"/><ellipse cx="4.6" cy="4.8" rx="1" ry="2" transform="rotate(8 4.6 4.8)"/><ellipse cx="19.4" cy="4.8" rx="1" ry="2" transform="rotate(-8 19.4 4.8)"/></svg>'};
const FACE_W = {'+':'victory', '-':'defeat', '0':'peace'};
function gfState(m){
  const g = m.mg, A = g.ante || 0, L = g.pl;
  const st = L.map((p, i) => ({p, i, left:6, vic:0, def:0, out:false, drop:false, stake:A, rolls:[], ptr:0}));
  let pot = A * st.length, turn = [], phase = 'over', round = 0, bet = null;
  const active = () => st.filter(s => !s.out && !s.drop);
  /* games started from 2026-12-11 on (seq) roll one player at a time, left to right: each taps Roll on their turn (Jake) */
  const rolled = (s, r) => (g.fs || {})[s.p.k + ':r' + r] || !!((intent(m, s.p.k) || {}).rl || {})[r];
  rounds: for (let r = 1; r <= 4; r++) {
    round = r;
    for (const s of active()) { if (!s.left) { s.rolls.push(''); continue; }
      if (g.seq && !rolled(s, r)) { turn = [s]; phase = 'roll'; break rounds; }
      const f = (g.dice[s.p.k] || '').slice(s.ptr, s.ptr + s.left); s.ptr += s.left; s.rolls.push(f);
      s.vic += (f.match(/\+/g) || []).length; s.def += (f.match(/-/g) || []).length; s.left = (f.match(/0/g) || []).length;
      if (s.def >= 6) s.out = true; }
    const act = active(), withDice = act.filter(s => s.left > 0);
    if (act.length <= 1 || withDice.length <= 1 || r === 4) break;
    /* the antes after this round: fewest dice left first (ties: the one further left), each antes, doubles or drops out */
    const order = act.slice().sort((a, b) => a.left - b.left || a.i - b.i);
    let dbl = -1; const ch = new Map(); bet = {r, order, ch, dbl:null};
    for (let j = 0; j < order.length; j++) { const s = order[j], it = intent(m, s.p.k), b = it && it.b && it.b[r], forced = (g.fs || {})[s.p.k + ':' + r];
      const c = forced ? 'x' : b && b.c; if (!c) { turn = [s]; phase = 'ante'; break; }
      ch.set(s, c);
      if (c === 'x') { s.drop = true; continue; }
      if (c === 'd' || dbl >= 0) { s.stake += 2 * A; pot += 2 * A; if (dbl < 0) { dbl = j; bet.dbl = s; } }
      else { s.stake += A; pot += A; } }
    if (phase === 'ante') break;
    if (dbl >= 0) { const need = order.slice(0, dbl).filter(s => ch.get(s) === 'a');
      for (const s of need) { const it = intent(m, s.p.k), b = it && it.b && it.b[r], forced = (g.fs || {})[s.p.k + ':' + r], c = forced ? 'x' : b && b.m;
        if (!c) { turn.push(s); continue; } if (c === 'x') s.drop = true; else { s.stake += A; pot += A; } }
      if (turn.length) { phase = 'match'; break; } }
    if (active().length <= 1) break;
  }
  const over = phase === 'over', act = active(), best = Math.max(-1, ...act.map(s => s.vic)), win = over ? act.filter(s => s.vic === best) : [];
  if (g.gold) for (const s of st) if (s.p.guest) { pot -= s.stake; s.stake = 0; }
  splitPot(st, win, pot);
  return {st, pot, over, round, phase, turn, win, bet};
}
/* dice that came up since this screen last looked roll in, once: they tumble (GF_ROLL), then the victories and defeats
   slide off to the set-aside pile, leaving the peace dice in play (Jake 2026-12-11) */
const GF_ROLL=920, GF_DONE=1480;
function gfHtml(v,m,p) {
  const g=m.mg, S=gfState(m), gm=isGM(v), A=g.ante||0, unpaid=g.gold && S.over && !g.paid?.end;
  const my=S.st.find(s=>s.p===p), active=my && S.turn.includes(my);
  const animate=motion() && N.gfx?.().dice!==0;
  const cue=roundCues(v,m), now=Date.now();
  let delay=0;
  const seat=s=>{
    const own=s===my, vis=S.over || sees(v,s), turn=S.turn.includes(s);
    const last=s.rolls[S.round-1], key=s.i+':'+S.round;
    if (last && !cue.rolls.has(key)) cue.rolls.set(key,animate && (cue.seen || !S.over) ? now : 0);
    const start=cue.rolls.get(key) || 0;
    const age=last && !holdOf(m) && !g.voided ? now-start : Infinity;
    const rolling=animate && age<GF_DONE;
    if(rolling) delay=Math.max(delay,GF_DONE-age);
    const face=(f,mini=false,i=0)=>{
      const kind=!vis?'back':f==='+'?'fv':f==='-'?'fd':f==='0'?'fp':'idle';
      const alt=!vis?'Hidden':FACE_W[f] || 'Ready to roll';
      const moving=rolling && !mini, out=moving && (f==='+' || f==='-'), land=mini && i>=0 && animate && age<GF_DONE+500;
      const at=moving?start+i*64:land?start+GF_DONE+i*50:0;
      return `<span class="${mini?'gf-mini':'gf-die'} ${kind}${moving?' roll':''}${out?' out':''}${land?' land':''}" title="${alt}" role="img" aria-label="${alt}"${at?` data-fx-at="${at}"`:''}>${!vis?'?':ICO[f]||IC('dice')}</span>`;
    };
    const freshDice=rolling?[...last]:Array(s.left).fill(last?'0':'');
    const tray=freshDice.map((f,i)=>face(f,false,i)).join('');
    const won=s.vic-(rolling?[...last].filter(f=>f==='+').length:0);
    const lost=s.def-(rolling?[...last].filter(f=>f==='-').length:0);
    /* the dice set aside by this round's roll land on the pile once they slide off */
    const fresh=last && !rolling ? [...last].filter(f=>f==='+').length : 0, freshD=last && !rolling ? [...last].filter(f=>f==='-').length : 0;
    const saved=Array(won).fill('+').map((f,i)=>face(f,true,i>=won-fresh?i-(won-fresh):-1)).join('')+Array(lost).fill('-').map((f,i)=>face(f,true,i>=lost-freshD?fresh+i-(lost-freshD):-1)).join('');
    const result = g.over && !S.over?'Ended':s.out?'Out':s.drop?'Folded':S.over?(unpaid?(S.win.includes(s)?'Winner':'Finished'):delta(g,s.net)):turn?(own?'Your turn':S.phase==='roll'?'To roll':'To bet'):'';
    const who=nameplate(s.p,rolling?'Rolling…':result);
    const count=`${freshDice.length} ${freshDice.length===1?'die':'dice'} left`;
    const details=vis?`<div class="gf-tally"><span class="fv">${ICO['+']}${won} ${won===1?'victory':'victories'}</span><span class="fd">${ICO['-']}${lost} ${lost===1?'defeat':'defeats'}</span></div>`:'';
    return `<div class="gf-seat${own?' me':''}${turn?' turn':''}${s.drop||s.out?' gone':''}">${who}
      <div class="gf-table"><div class="gf-dice">${tray || '<small>No dice left</small>'}</div>
      ${saved?`<div class="gf-aside" aria-label="Set aside">${saved}</div>`:''}</div>
      ${details || `<span>${count}</span>`}<small>${stakeText(g,s.stake)} in pot</small></div>`;
  };
  const seats=S.st.map(seat);
  if(delay)redrawAt(delay);
  const table=`<div class="gf-seats">${seats.filter((_,i)=>S.st[i]!==my).join('')}</div>${my?seats[my.i]:''}`;
  const names=list=>list.map(s=>esc(plName(s.p))).join(' & ');
  let actions='', message='', manage='';
  if(S.over && !unpaid && !delay) {
    const winners=S.win.filter(s=>!s.p.guest);
    const returned=S.win.length?'A guest won. Stakes returned.':'No one left. Stakes returned.';
    const summary=winners.length?`${names(winners)} ${winners.length===1?'wins':'split'} ${stakeText(g,S.pot)} with ${winners[0].vic} ${winners[0].vic===1?'victory':'victories'}.`:returned;
    const personal=my&&!my.p.guest;
    const title=!personal?'Game over':my.out?'Knocked out!':my.drop?'You folded':my.net>0?(winners.length>1?'Split pot!':'You won!'):my.net<0?'You lost':'Stakes returned';
    message=outcome(v,m,title,summary,personal?my.net:null,my?.out?'bust':'');
  }
  else if(unpaid && !holdOf(m) && !g.over)message=notice('Waiting for payout…');
  else if(active && S.phase==='roll') {
    actions=action('gfRoll',`Roll ${my.left} ${my.left===1?'die':'dice'}`, S.round===1?'Collect victories':'Roll peace dice again','main');
  } else if(active) {
    const left=g.gold && !p.guest?(goldOf(p) ?? 0)-my.stake:Infinity;
    const match=S.phase==='match', dbl=S.bet?.dbl;
    const wager=(key,word,cost,style='')=>action(match?'gfMatch':'gfBet',word,left<cost?'Low balance':p.guest?'Guest · Free':stakeText(g,cost),style,`data-k="${key}" ${left<cost?'disabled':''}`);
    if(dbl)message=notice(`${esc(plName(dbl.p))} doubled. Match to stay in.`);
    actions=(match?wager('m','Match',A,'main'):dbl?wager('d','Match',2*A,'main'):wager('a','Ante',A,'main')+wager('d','Double',2*A))+
      action(match?'gfMatch':'gfBet','Fold','Leave this game','', 'data-k="x"');
  } else if(S.turn.length)actions=notice(`Waiting for ${names(S.turn)} to ${S.phase==='roll'?'roll':'bet'}.`);
  if(!S.over && !delay && my?.out && !g.over)message=outcome(v,m,'Knocked out!','Six defeats',null,'bust');
  if(gm && !S.over)manage=S.turn.filter(s=>!s.p.k.startsWith('n:')).map(s=>action(S.phase==='roll'?'gfForceRoll':'gfForce',(S.phase==='roll'?'Roll for ':'Fold for ')+esc(plName(s.p)),'','',`data-k="${esc(s.p.k)}"`)).join('');
  const key=`<div class="gf-key"><span>${ICO['+']}Keep victories</span><span>${ICO['-']}Six defeats eliminate you</span><span>${ICO['0']}Reroll peace</span></div>`;
  return {body:`<div class="gf">${stakes(g,`Round ${S.round} of 4`,S.pot)}${message}${table}${key}</div>`,actions,manage,busy:delay?'Rolling dice…':''};
}

/* ======================= the card in the chat ======================= */
function summary(m){
  const g = m.mg;
  if (g.voided) return 'Game ended without payout.';
  if (holdOf(m)) return 'Payout on hold. No gold moved.';
  if (g.g === 'fanik') { const sp = (g.sp || [])[g.r]; return g.over ? 'Game over' : sp ? `Round ${g.r + 1}: the ball landed on ${sp.n}` : `Round ${g.r + 1}: bets are open`; }
  if (g.g === 'firz') { const S = fzState(m); if (!S) return '';
    if (g.over && !S.over) return 'Hand ended early.';
    if (S.unpaid) return g.over ? 'Game ended without payout.' : 'Payout pending';
    if (S.gamb) return S.over ? (S.win.length ? `${S.win.map(s => plName(s.p)).join(' and ')} beat the dealer` : S.st.some(s => s.net < 0) ? 'The dealer won' : 'Every bet went back') : S.turn ? `Hand ${g.h + 1}: ${plName(S.turn.p)}’s turn` : `Hand ${g.h + 1}`;
    return S.over ? (S.potWinners.length ? `${S.potWinners.map(s => plName(s.p)).join(' and ')} won ${stakeText(g,S.pot)}` : S.win.length ? 'Guest won. Bets returned.' : 'Everyone bust') : S.turn ? `Hand ${g.h + 1}: ${plName(S.turn.p)}’s turn` : `Hand ${g.h + 1}`; }
  const S = gfState(m);
  if (g.over && !S.over) return 'Game ended early.';
  if (S.over && g.gold && !g.paid?.end) return g.over ? 'Game ended without payout.' : 'Payout pending';
  return S.over ? (S.win.length ? `${S.win.map(s => plName(s.p)).join(' and ')} won ${stakeText(g,S.pot)}` : 'No winner') : `Round ${S.round} of 4: ${S.phase === 'roll' ? `${S.turn.map(s => plName(s.p)).join(', ')} to roll` : `waiting for ${S.turn.map(s => plName(s.p)).join(', ')}`}`;
}
mg.summary = summary;
mg.card = (v, m) => { const g = m.mg; if (!g || !mg.GAMES[g.g]) return ''; const G0 = {...mg.GAMES[g.g], n:gName(g)}, p = me(v, m), inIt = !isGM(v) && p;
  const firz = g.g === 'firz', ended = g.over;
  const label = ended ? 'Session ended' : firz && g.paid?.['h' + g.h] ? `Hand ${g.h + 1}` : 'Minigame';
  const action = ended ? 'View table' : inIt ? 'Play' : firz ? 'Resume table' : 'Open the table';
  return `<div class="mgm g-${g.g}"><span class="th">${IC(G0.ic)}</span><span class="tx"><span>${label}${g.gold ? ' · for gold' : ''}</span><b>${G0.n}</b><small>${esc(summary(m))}</small>
    <span class="mg-avs">${g.pl.map(x => plAv(x, 22)).join('')}</span></span><button type="button" class="btn sm ${inIt && !ended ? 'gold' : ''}" data-a="sheet" data-v="game" data-c="${m.id}">${IC('play')}${action}</button></div>`; };

/* ======================= the table (sheet 'game') ======================= */
mg.title = (v,m) => m?.mg ? gName(m.mg) : 'Minigame';
mg.foot = (v,m) => {
  if (!m?.mg) return '';
  const g = m.mg, gm = isGM(v);
  if (g.over) return '';
  if (gm && paying === m.id) return notice('Saving the payout…');
  const hand=g.g==='firz' && g.v==='gamb'?`data-id="${esc(m.id)}" data-h="${g.h}"`:'';
  if (gm && holdOf(m)) return action('retry',held.get(m.id)?.late ? 'Pay out now' : 'Retry payout','','main',hand) + action('void','End without payout','','danger',hand);
  if (awaitingPayout(m)) return '';
  if (g.g === 'fanik' && gm) {
    const spin = g.sp?.[g.r];
    if (spin && motion() && fkAge(m,spin) < FK_MS) return '';
    return spin ? action('fkNext','Open next round','','main') : action('fkSpin','Spin the wheel','Close betting','main');
  }
  if (g.g === 'firz' && fzState(m)?.over)
    return gm ? action('fzNext',`Deal hand ${g.h+2}`,'','main',hand||`data-h="${g.h}"`) : notice('Waiting for the GM to deal.');
  return '';
};
mg.html = (v,m) => {
  const g = m?.mg, title = esc(mg.title(v,m)), gm = isGM(v);
  const close = `<button class="mg-icon" type="button" data-a="closeSheet" aria-label="Close table" title="Return to chat">${IC('x')}</button>`;
  if (!g) return `<div class="sheet mg-sheet" role="dialog"><div class="sh-h">Table unavailable${close}</div></div>`;
  const p = me(v,m), npcs = g.pl.filter(x=>x.k.startsWith('n:'));
  const picker = gm && npcs.length > 1 ? `<div class="mg-as"><span>Play as</span>${npcs.map(x=>`<button type="button" data-a="mg" data-v="as" data-k="${esc(x.k)}" aria-pressed="${p === x}">${plAv(x,22)}${esc(x.n)}</button>`).join('')}</div>` : '';
  const hold = g.voided ? '<p class="mg-warn">Game ended without payout. No gold moved.</p>'
    : holdOf(m) ? `<p class="mg-warn">Payout on hold. No gold moved.${gm ? ' ' + esc(holdOf(m)) : ''}</p>` : '';
  const view = g.g === 'fanik' ? fkHtml(v,m,p) : g.g === 'firz' ? fzHtml(v,m,p) : gfHtml(v,m,p);
  const revealTable=g.g==='firz' || g.g==='gorfog';
  if (revealTable) roundCues(v,m).seen=true;
  const locked = !!hold || paying === m.id || awaitingPayout(m);
  const panel = (label,contents)=>{
    const open = v.ui.mgPanel?.id===m.id && v.ui.mgPanel.label===label;
    return `<div class="mg-help"><button type="button" data-a="mg" data-v="panel" data-k="${label}" aria-expanded="${open}">${label}</button>${open?`<section>${contents}</section>`:''}</div>`;
  };
  if(view.salon)return salonSheet(v,m,view.salon,{title,close,picker,locked,hold,rules:panel('Rules',rulesHtml('gamb'))});
  /* The GM's own controls stay in view, as they were before the windowed tables (Jack 2026-12-31): who the GM is playing
     as, moving a player along who is taking too long, and ending the game. */
  const gmRow = gm && !g.over && !locked ? `<div class="mg-gm">${view.manage||''}${action('end',g.g==='firz' ? 'End session' : 'End game','','danger small')}</div>` : '';
  const foot=mg.foot(v,m);
  const footer = g.over ? '' : locked ? foot : view.busy ? notice(view.busy) : (view.actions || '')+foot;
  return `<div class="sheet wide mg-sheet mg-${g.g}${revealTable&&!motion()?' no-fx':''}" role="dialog" aria-modal="true" aria-label="${title}">
    <div class="sh-h"><h2>${IC(mg.GAMES[g.g]?.ic || 'cards')}${title}</h2>${panel('Rules',rulesHtml(g.g==='firz' && g.v ? g.v : g.g))}${close}</div>
    <div class="sh-b scroll" data-sk="sheet"><div class="mg-sheet-in" data-mg="${esc(m.id)}">${hold}${picker && !locked && !g.over ? picker : ''}${view.body}</div></div>
    ${footer || gmRow ? `<div class="sh-f">${footer}${gmRow}</div>` : ''}</div>`;
};
function rulesHtml(k) {
  const ranks = 'A miner counts as 1 or 8. Soldier 2, captain 3, commander 4, prince 5, queen 6, king 7.';
  const card = ['Get as close to 15 as you can. Go over and you’re out.', 'Draw another card or stand to keep your total. Double adds one more ante, draws exactly one card and ends your turn.',ranks];
  const rules = {
    bluff:[card[0],'The best hand takes the pot. Ties split it. Only you can see your second card until the reveal. A miner and king on the deal make a Diamond, which beats any other hand.',...card.slice(1)],
    gamb:[card[0],'Beat the dealer to win your stake again. A tie returns it. The dealer draws below 12. An opening miner and king make a Diamond and pay 3 to 2. A dealer Diamond beats all hands except another Diamond, which ties.',...card.slice(1),'The suits are Gold (G), Silver (S), Meteorite (M) and Obsidian (O).'],
    firz:[...card,'The best hand takes the pot. Ties split it. A miner and king on the deal make a Diamond.'],
    gorfog:['Win the pot by collecting the most victories. Six defeats knock you out. Other players see how many dice you kept, but not the faces.', 'Set victories and defeats aside. Roll only peace dice again. Between rounds the fewest dice bet first. Pay the ante, double it, or fold. Everyone must match a double to stay in.', 'Play ends after four rounds, when one player remains or when fewer than two players have dice left.'],
    fanik:['Pick a chip, then tap a bet. Tap again to add another chip. The GM spins once everyone is ready.', 'A number or Oasis pays 35 to 1. Dune and Moon pay even money. Columns pay 2 to 1, quarters 3 to 1, rows 11 to 1.', 'Choose two neighbouring numbers for a split (17 to 1). Choose opposite corners of a block of four for a corner (8 to 1). Only Oasis wins on zero.']
  };
  return (rules[k] || rules.firz).map(t=>`<p>${esc(t)}</p>`).join('');
}

/* ======================= the GM's setup (sheet 'games') ======================= */
const chats = () => N.channelsFor('gm').filter(c => c !== 'gm' && !(N.metaOnly && N.metaOnly(c)));
/* GM notes ('gm') is a table only the GM sees: NPCs play each other, or the GM tries a game out (Jake 2026-12-11) */
const allChats = () => [...chats(), 'gm'];
/* the setup's tiles: Firzhbal comes as Bluffer's and Gambler's (Jake 2026-12-13) */
const TILES = [{k:'fanik', n:'Fanik', sub:mg.GAMES.fanik.sub}, {k:'firz', fv:'bluff', n:FZ_NAME.bluff, sub:'Cards to 15 against each other: your second card is hidden'},
  {k:'firz', fv:'gamb', n:FZ_NAME.gamb, sub:'Cards to 15 against the dealer, who stops at 12'}, {k:'gorfog', n:'Gorfog', sub:mg.GAMES.gorfog.sub}];
const fv = u => u.fv === 'gamb' ? 'gamb' : 'bluff';
const minPl = u => u.g === 'fanik' || (u.g === 'firz' && fv(u) === 'gamb') ? 1 : 2;
const setupName = u => u.g === 'firz' ? FZ_NAME[fv(u)] : mg.GAMES[u.g].n;
const su = v => v.ui.mgs || (v.ui.mgs = {g:'fanik', ch:null, pcs:null, npcs:[], ante:10, gold:true, tab:'new'});
const chOf = (v, u) => { const l = allChats(); return l.includes(u.ch) ? u.ch : l.includes(v.ui.ch) ? v.ui.ch : l.find(c => c.startsWith('grp-')) || l[0]; };
/* the scene's people: the chat's player characters, and the NPCs (and one-offs) of its scene */
const scenePcs = ch => N.pcsIn(ch).filter(c => c.built !== false);
const sceneNpcs = ch => { if (ch === 'gm') return []; const out = [...(N.castOf(ch) || []), ...N.extrasOf(ch).map(x => x.name)]; return [...new Set(out.filter(Boolean))]; };
/* seats in the order the GM set them, left to right (Jake 2026-12-11): player characters are c:<card id>, NPCs n:<name> */
const seatList = (u, ch) => { const pcs = ch === 'gm' ? [] : scenePcs(ch), pick = u.pcs || pcs.map(c => c.id);
  const L = [...pcs.filter(c => pick.includes(c.id)).map(c => ({key:'c:' + c.id, c})), ...u.npcs.map(nm => ({key:'n:' + nm, nm}))], o = u.order || [];
  const at = x => { const i = o.indexOf(x.key); return i < 0 ? 1e6 + L.indexOf(x) : i; };
  return L.sort((a, b) => at(a) - at(b)); };
/* Show which seats have a purse before the GM deals. */
const setupGold = (ch, x) => { const n = o => Math.max(0, parseInt(o.gold, 10) || 0); if (x.c) return n(x.c);
  const npc = N.npcByName(x.nm); if (npc) return n(npc); const e = ch !== 'gm' && N.extraByName(ch, x.nm); return e && e.gold != null ? n(e) : null; };
const nmGold = (nm, n, showGuest) => `<span class="mg-pn"><span>${esc(nm)}</span>${n != null ? `<small>${IC('coins')}${gold(n)}</small>` : showGuest ? '<small>Guest · no stake</small>' : ''}</span>`;
mg.setupTitle = () => 'Minigames';
mg.setupHtml = v => {
  const u = su(v), g = G(), ch = chOf(v, u); if (!ch) return '<p class="muted">Make a chat first.</p>';
  const solo = ch === 'gm', pcs = solo ? [] : scenePcs(ch), npcs = [...new Set([...sceneNpcs(ch), ...u.npcs])], pick = u.pcs || pcs.map(c => c.id), G0 = mg.GAMES[u.g];
  const live = g.msgs.filter(m => m.kind === 'game' && m.mg && !m.mg.over).slice(-6).reverse();
  const tiles = TILES.map(x => `<button type="button" class="mg-tile" data-a="mg" data-v="sg" data-k="${x.k}" data-fv="${x.fv || ''}" aria-pressed="${u.g === x.k && (!x.fv || fv(u) === x.fv)}"><span class="ic">${IC(mg.GAMES[x.k].ic)}</span><b>${x.n}</b><small>${x.sub}</small></button>`).join('');
  const n = seatList(u, ch).length, tooMany = G0.max && n > G0.max;
  const pics = u.g === 'firz' ? picsHtml(v) : '';
  return `${live.length ? `<div class="mg-live"><h4>Games still going</h4>${live.map(m => `<button type="button" class="mg-lv" data-a="sheet" data-v="game" data-c="${m.id}">${IC(mg.GAMES[m.mg.g].ic)}<span><b>${esc(gName(m.mg))} · ${esc(N.chName(m.ch, 'gm'))}</b><small>${esc(summary(m))}</small></span>${IC('right')}</button>`).join('')}</div>` : ''}
    <div class="mg-tiles">${tiles}</div>
    <div><h4>In which chat</h4><div class="forwho">${allChats().map(c => `<button type="button" data-a="mg" data-v="sch" data-k="${esc(c)}" aria-pressed="${c === ch}">${c === 'gm' ? `${IC('lock')}Only me` : esc(N.chName(c, 'gm'))}</button>`).join('')}</div>
      ${solo ? '<p class="mg-hint">Only you see this table, in GM notes. You play every seat: let NPCs play each other, or try a game out.</p>' : ''}</div>
    <div><h4>Players<small>${G0.max ? `Up to ${G0.max}` : 'As many as you like'}${solo ? '' : ' · from this chat’s scene'}</small></h4>
      ${solo ? '' : pcs.length ? `<div class="forwho">${pcs.map(c => `<button type="button" data-a="mg" data-v="spc" data-k="${esc(c.id)}" aria-pressed="${pick.includes(c.id)}">${N.av(N.personObj(c.player), 24)}${nmGold(c.short || c.name, setupGold(ch, {c}))}</button>`).join('')}</div>` : '<p class="muted mg-none">No player characters in this chat.</p>'}
      ${npcs.length ? `<div class="forwho mg-npcs">${npcs.map(nm => `<button type="button" data-a="mg" data-v="snpc" data-k="${esc(nm)}" aria-pressed="${u.npcs.includes(nm)}">${N.av({name:nm, portrait:(N.npcByName(nm) || {}).portrait, color:'var(--c-npc)'}, 24)}${nmGold(nm, setupGold(ch, {nm}), u.gold && u.g === 'firz')}<span class="tag">NPC</span></button>`).join('')}</div>` : solo ? '' : '<p class="muted mg-none">No NPCs in this chat’s scene. Add some with the Scene changer, or add any NPC below.</p>'}
      <div class="row mg-add"><input class="inp" list="mg-npcl" data-i="mgNpc" value="${esc(u.npcName || '')}" placeholder="${solo ? 'Any NPC, or a test name' : 'Any other NPC'}" aria-label="Add an NPC to the game"><datalist id="mg-npcl">${G().npcs.filter(x => !x.dead).map(x => `<option value="${esc(x.name)}">`).join('')}</datalist><button type="button" class="btn sm" data-a="mg" data-v="addNpc">${IC('plus')}Add</button></div>
      ${tooMany ? `<p class="mg-warn">${IC('warn')}${esc(setupName(u))} seats ${G0.max} at most. Take ${n - G0.max} out.</p>` : ''}</div>
    ${u.g !== 'fanik' && n > 1 ? `<div><h4>Seating<small>Left to right · ${u.g === 'firz' ? 'the order cards are dealt and turns are played' : 'the order of rolling, and who antes first on a tie'}</small></h4>
      <ol class="mg-seats">${seatList(u, ch).map((x, i, L) => { const nm = x.c ? x.c.short || x.c.name : x.nm, av = x.c ? N.av(N.personObj(x.c.player), 24) : N.av({name:nm, portrait:(N.npcByName(nm) || {}).portrait, color:'var(--c-npc)'}, 24);
        return `<li><span class="mg-sn">${i + 1}</span>${av}<b>${nmGold(nm, setupGold(ch, x), u.gold && u.g === 'firz')}</b><button type="button" class="ibtn sm" data-a="mg" data-v="seat" data-k="${esc(x.key)}" data-d="-1" ${i ? '' : 'disabled'} aria-label="Move ${esc(nm)} left">${IC('left')}</button><button type="button" class="ibtn sm" data-a="mg" data-v="seat" data-k="${esc(x.key)}" data-d="1" ${i < L.length - 1 ? '' : 'disabled'} aria-label="Move ${esc(nm)} right">${IC('right')}</button></li>`; }).join('')}</ol></div>` : ''}
    ${u.g !== 'fanik' ? `<div><h4>Ante</h4><div class="row mg-ante"><button type="button" class="ibtn" data-a="mg" data-v="ante" data-k="-5" aria-label="Less">${IC('minus')}</button><input class="inp" type="number" inputmode="numeric" min="1" data-i="mgAnte" value="${u.ante}" aria-label="Ante in gold"><button type="button" class="ibtn" data-a="mg" data-v="ante" data-k="5" aria-label="More">${IC('plus')}</button><span>gold</span></div></div>` : ''}
    <button type="button" class="revrow" data-a="mg" data-v="sgold" aria-pressed="${u.gold}"><span class="rck">${IC('check')}</span><span><b>Play for the characters’ gold</b><small>${u.gold ? 'Bets come out of each card’s gold and winnings go onto it. One-off NPCs use the gold given to them in the scene; without any they play without gold.' : 'Just for fun: nothing changes on the cards.'}</small></span></button>
    ${pics}`;
};
const anteIssue = (u, ch) => {
  if (!u.gold || u.g === 'fanik') return '';
  const a = Math.max(1, parseInt(u.ante, 10) || 1);
  if (!Number.isSafeInteger(a) || a > N.GOLD_MAX) return 'Set a smaller ante.';
  const low = seatList(u, ch).find(x => { const bal = setupGold(ch, x); return bal != null && bal < a; });
  return low ? (low.c?.short || low.nm || 'A player') + ' cannot cover this ante.' : '';
};
function playersFor(u, ch){
  return seatList(u, ch).map(x => {
    if (x.c) return {k:x.c.player, n:x.c.short || x.c.name, c:x.c.id};
    const nm = x.nm, n = N.npcByName(nm), one = !n && ch !== 'gm' && N.extraByName(ch, nm);
    const p = {k:'n:' + nm, n:nm, ...(n ? {npc:n.id} : one ? {x:one.id, xc:ch} : {})};
    if (u.gold && !holder(p)) p.guest = true;
    return p;
  });
}
// Starting the same table again resumes its original chat message. A different
// variant, wager, seating order or cast is a separate session.
function existingTable(u, ch, seats){
  if (u.g !== 'firz') return null;
  const ante = Math.max(1, parseInt(u.ante, 10) || 1);
  return N.actionMessages().games.findLast(m => {
    const g = m.mg;
    return !g.over && m.ch === ch && g.g === 'firz' && g.v === fv(u) && g.gold === !!u.gold &&
      g.ante === ante && g.pl.length === seats.length && g.pl.every((p,i) => {
        const seat = seats[i];
        return p.k === seat.k && p.c === seat.c && p.npc === seat.npc && p.x === seat.x && !!p.guest === !!seat.guest;
      });
  });
}
mg.setupFoot = v => { const u = su(v), ch = chOf(v, u), seats = ch ? playersFor(u, ch) : [], n = seats.length, G0 = mg.GAMES[u.g];
  const ok = ch && n >= minPl(u) && !(G0.max && n > G0.max);
  if (ok && existingTable(u, ch, seats)) return `<button type="button" class="btn primary" data-a="mg" data-v="start">${IC('cards')}Resume ${esc(setupName(u))}</button>`;
  const issue = ok && anteIssue(u, ch);
  return `${issue ? '<span class="mg-warn">' + esc(issue) + '</span>' : ''}<button type="button" class="btn primary" data-a="mg" data-v="start" ${ok && !issue ? '' : 'disabled'}>${IC('play')}Start ${esc(setupName(u))}${ch ? ` in ${esc(N.chName(ch, 'gm'))}` : ''}</button>`; };
/* Firzhbal card pictures: the GM's own (gm/misc cardpics: {G1:'fs:..', ..., back}), copied onto each game when it starts */
function picsHtml(v){
  const P = G().cardPics || {}, n = DECK.filter(c => P[c]).length + (P.back ? 1 : 0);
  const open = !!v.ui.mgPics;
  return `<div class="mg-pics"><button type="button" class="revrow" data-a="mg" data-v="pics" aria-expanded="${open}"><span class="rck">${IC('image')}</span><span><b>Card pictures · ${n} of 29</b><small>The 28 faces and the back. Cards without a picture show their name and value.</small></span></button>
    ${open ? `<div class="mg-suit"><h5>Card back</h5><div class="mg-cards"><div class="mg-pc">${backHtml({pics:P}, true)}<span class="mg-pcn">Back</span><span class="mg-pcb"><button type="button" class="ibtn sm" data-a="mg" data-v="picUp" data-k="back" aria-label="Upload the card back" title="Upload">${IC('upload')}</button>${P.back ? `<button type="button" class="ibtn sm" data-a="mg" data-v="picDel" data-k="back" aria-label="Remove the card back" title="Remove">${IC('trash')}</button>` : ''}</span></div></div></div>` : ''}${open ? mg.SUITS.map(([s, sn]) => `<div class="mg-suit"><h5>${sn}</h5><div class="mg-cards">${[1,2,3,4,5,6,7].map(r => { const c = s + r;
      return `<div class="mg-pc">${cardHtml({pics:P}, c, true)}<span class="mg-pcn">${mg.RANKS[r - 1]}</span><span class="mg-pcb"><button type="button" class="ibtn sm" data-a="mg" data-v="picUp" data-k="${c}" aria-label="Upload a picture for the ${esc(cardName(c))}" title="Upload">${IC('upload')}</button>${P[c] ? `<button type="button" class="ibtn sm" data-a="mg" data-v="picDel" data-k="${c}" aria-label="Remove the picture of the ${esc(cardName(c))}" title="Remove">${IC('trash')}</button>` : ''}</span></div>`; }).join('')}</div></div>`).join('') : ''}</div>`;
}
function openTable(v, m){
  v.ui.mgs = null; v.ui.sheet = 'game'; v.ui.sheetArg = m.id; v.ui.mgAs = null; v.ui.mgSel = []; v.ui.mgPanel = null;
  N.renderAll();
}
function start(v){
  const u = su(v), g = G(), ch = chOf(v, u); if (!ch) return;
  const pl = playersFor(u, ch), table = existingTable(u, ch, pl);
  if (table) return openTable(v, table);
  const issue = anteIssue(u, ch);
  if (issue) { N.toast(v, issue); N.render(v); return; }
  const G0 = {...mg.GAMES[u.g], n:setupName(u)}; if (pl.length < minPl(u) || (G0.max && pl.length > G0.max)) return;
  const ante = Math.max(1, parseInt(u.ante, 10) || 1), o = {g:u.g, id:uid('mg'), pl, gold:!!u.gold, np:{}, fs:{}};
  if (u.g === 'fanik') Object.assign(o, {r:0, sp:[]});
  if (u.g === 'firz') { Object.assign(o, {v:fv(u), ante, h:0, hands:[{deck:shuffle(DECK).join(''), t:N.now()}], paid:{}});
    const P = g.cardPics || {}, pics = {}; [...DECK, 'back'].forEach(c => { if (P[c]) pics[c] = P[c]; }); o.pics = pics; }
  if (u.g === 'gorfog') { o.ante = ante; o.seq = 1; o.dice = Object.fromEntries(pl.map(p => [p.k, Array.from({length:24}, () => FACES[Math.floor(rnd() * 3)]).join('')])); o.paid = {}; }
  const m = N.push({ch, kind:'game', by:'gm', text:`Minigame: ${G0.n} (${pl.map(p => p.n).join(', ')})`, mg:o});
  N.toast(v, `${G0.n} is on the table in ${N.chName(ch, 'gm')}.`);
  openTable(v, m);
}

/* ======================= gold, settled on the GM's screen ======================= */
/* In a real campaign the receipt and every purse must commit together. Process
   one result at a time so two tables cannot spend the same starting balance.
   A failed transaction is a local hold, never a stale copy of the whole game
   written back over another GM tab's successful receipt. */
let paying = null;
const held = new Map();
function holdOf(m){
  const g = m.mg, failure = held.get(m.id);
  return g.hold || (failure && !g.paid?.[failure.key] && !g.over ? failure.reason : '');
}
function awaitingPayout(m){
  const g = m.mg;
  if (!g.gold) return false;
  if (g.g === 'firz') return !g.paid?.['h' + g.h] && fzState(m)?.over;
  if (g.g === 'gorfog') return !g.paid?.end && gfState(m).over;
  return g.pendingSpin && !g.paid?.['r' + g.r];
}
function receipt(m, key){
  const g = {...m.mg, paid:{...m.mg.paid, [key]:true}};
  delete g.hold;
  if (g.g === 'gorfog') g.done = g.over = true;
  if (g.g === 'fanik') delete g.pendingSpin;
  const line = {...m, mg:g};
  const text = g.g === 'firz' ? `${gName(g)}, hand ${g.h + 1}: ${summary(line)}`
    : g.g === 'gorfog' ? `Gorfog: ${summary(line)}` : m.text;
  return {mg:g, text};
}
function pay(m, seats, key){
  const g = m.mg; if (g.paid?.[key]) return true;
  const changes = new Map();
  if (g.gold) for (const {p, net, stake} of seats) {
    if (p.guest) continue;
    const o = holder(p);
    if (!o) { g.hold = `${plName(p)}’s card is unavailable.`; return false; }
    const x = changes.get(o) || {before:goldOf(p), net:0, stake:0, name:plName(p)};
    x.net += net; x.stake += stake; changes.set(o, x);
  }
  for (const {before, net, stake, name} of changes.values()) {
    if (!Number.isSafeInteger(stake) || stake < 0 || !Number.isSafeInteger(net) || net < -stake) {
      g.hold = 'Check the stakes for this game.'; return false;
    }
    if (before < stake) { g.hold = `${name} cannot cover the ${gold(stake)} stake.`; return false; }
    if (before + net > N.GOLD_MAX) { g.hold = `${name} would exceed the gold limit.`; return false; }
  }
  if (g.gold && !N.TEST && N.syncNow && !N.commitPayout) { g.hold = 'Reload Norne to pay this game.'; return false; }
  if (g.gold && !N.TEST && N.commitPayout && changes.size) {
    paying = m.id;
    let reason = 'Check your connection, campaign saves and card balances, then retry.';
    N.commitPayout(m, key, changes, receipt(m, key), message => { reason = message; }).then(ok => {
      if (!ok) held.set(m.id, {key, reason});
      paying = null;
      N.renderAll();
    });
    return null;
  }
  g.paid = {...(g.paid || {}), [key]:true}; delete g.hold;
  for (const [o, x] of changes) if (x.net) o.gold = x.before + x.net;
  for (const [o, x] of changes) if (x.net && o.player) N.purseNote(o, 'gold', x.before);
  return true;
}
/* A result pays out by itself only when this GM screen watched it being played and pays it within a couple of minutes. One found already finished on opening Norne, or left waiting (the database at its daily
   limit), may have been settled by hand since, so it goes on hold and the GM chooses Pay out now or End without payout. */
const watched = new Set(), doneAt = new Map(), LATE_MS = 120000;
const payKey = x => x.g === 'firz' ? 'h' + x.h : x.g === 'gorfog' ? 'end' : 'r' + x.r;
const LATE = 'It was not paid while it was played. If the gold was already fixed by hand, end it without payout.';
function lateHold(m){
  const id = m.id + '|' + payKey(m.mg), at = doneAt.get(id);
  if (watched.has(id) && at != null && Date.now() - at <= LATE_MS) return false;
  held.set(m.id, {key:payKey(m.mg), reason:LATE, late:true}); return true;
}
/* run on the GM's screen with every redraw: a hand or game that has just ended pays out once, and its card says who won */
mg.check = () => {
  const g = G(); if (paying || !g?.msgs || g.role !== 'gm') return;
  const ready = !N.campaignReady || N.campaignReady();
  for (const m of N.actionMessages().games) {
    const x = m.mg; if (!x || x.over || x.done) continue;
    const id = m.id + '|' + payKey(x);
    if (!awaitingPayout(m)) { watched.add(id); doneAt.delete(id); }
    else if (!doneAt.has(id)) doneAt.set(id, Date.now());
  }
  if (!ready) return;
  let any = false;
  for (const m of N.actionMessages().games) {
    const x = m.mg; if (x.over || x.done || holdOf(m)) continue;
    if (awaitingPayout(m) && lateHold(m)) { any = true; continue; }
    if (x.g === 'firz' && !x.paid?.['h' + x.h]) {
      const S = fzState(m); if (!S?.over) continue;
      if (pay(m, S.st, 'h' + x.h) == null) return;
      m.text = `${gName(x)}, hand ${x.h + 1}: ${summary(m)}`; any = true;
    }
    if (x.g === 'gorfog') {
      const S = gfState(m); if (!S.over) continue;
      const paid = pay(m, S.st, 'end'); if (paid == null) return;
      if (paid) x.done = x.over = true;
      m.text = `Gorfog: ${summary(m)}`; any = true;
    }
    if (x.g === 'fanik' && x.sp?.[x.r] && !x.paid?.['r' + x.r] && x.gold && x.pendingSpin) {
      const spin = x.sp[x.r];
      const seats = x.pl.map(p => { const bets = J(spin.bets[p.k]) || [];
        return {p, stake:bets.reduce((n, b) => n + b[1], 0), net:fkNet(bets, spin.n)}; });
      const paid = pay(m, seats, 'r' + x.r); if (paid == null) return;
      if (paid) delete x.pendingSpin;
      any = true;
    }
  }
  if (any && N.queueSync) N.queueSync();
};

/* ======================= taps ======================= */
mg.act = (v, el) => {
  const c = el.dataset.v, k = el.dataset.k, ui = v.ui, gm = isGM(v);
  const m = G().msgs.find(x => x.id === (el.dataset.id || ui.sheetArg)) || null;
  if (['sg', 'sch', 'spc', 'snpc', 'ante', 'sgold', 'pics', 'picUp', 'picDel', 'start', 'seat', 'addNpc'].includes(c)) {
    if (!gm) return; const u = su(v);
    switch (c) {
      case 'sg': u.g = k; if (el.dataset.fv) u.fv = el.dataset.fv; break;
      case 'sch': u.ch = k; u.pcs = null; u.npcs = []; break;
      case 'spc': { const ch = chOf(v, u), l = u.pcs || scenePcs(ch).map(x => x.id); u.pcs = l.includes(k) ? l.filter(x => x !== k) : [...l, k]; break; }
      case 'snpc': u.npcs = u.npcs.includes(k) ? u.npcs.filter(x => x !== k) : [...u.npcs, k]; break;
      case 'seat': { const ch = chOf(v, u), L = seatList(u, ch).map(x => x.key), i = L.indexOf(k), j = i + (+el.dataset.d || 0);
        if (i < 0 || j < 0 || j >= L.length) break; [L[i], L[j]] = [L[j], L[i]]; u.order = L; break; }
      case 'addNpc': { const nm = (u.npcName || '').trim(); if (!nm) { N.toast(v, 'Type a name first.'); return; }
        const real = N.npcByName(nm), name = real ? real.name : nm; if (!u.npcs.includes(name)) u.npcs = [...u.npcs, name]; u.npcName = ''; break; }
      case 'ante': u.ante = Math.max(1, (parseInt(u.ante, 10) || 0) + (+k || 0)); break;
      case 'sgold': u.gold = !u.gold; break;
      case 'pics': ui.mgPics = !ui.mgPics; break;
      case 'picUp': N.pickImage(img => { const g = G(); g.cardPics = {...(g.cardPics || {}), [k]:N.storeImg(N.shrink(img, 420, 140000), true)}; N.toast(v, k === 'back' ? 'Card back set.' : `Picture set for the ${cardName(k)}.`); N.renderAll(); }); return;
      case 'picDel': { const g = G(), P = {...(g.cardPics || {})}; delete P[k]; g.cardPics = P; break; }
      case 'start': start(v); return;
    }
    N.render(v); return;
  }
  if (!m || !m.mg) return;
  if (m.mg.g==='firz' && m.mg.v==='gamb') {
    if (el.nodeType===1 && (ui.sheet!=='game' || ui.sheetArg!==m.id || !v.root.contains(el)))return;
    if (c==='salonMode') {
      const mode=N.gfx().salon;
      N.gfxLever('salon',mode===0?2:mode===2?1:0);
      N.renderAll(); return;
    }
    if (c==='salonSound') { toggleSalonSound(v); N.render(v); return; }
    if (el.dataset.h!=null && +el.dataset.h!==m.mg.h) return;
    if (el.dataset.seat!=null) {
      const turn=fzState(m)?.turn;
      if (!turn || turn.p.k!==el.dataset.seat || turn.cards.length!==+el.dataset.count ||
          +el.dataset.ante!==m.mg.ante) return;
    }
  }
  if (c === 'panel') {
    ui.mgPanel = ui.mgPanel?.id === m.id && ui.mgPanel.label === k ? null : {id:m.id, label:k};
    N.render(v); return;
  }
  ui.mgPanel = null;
  const g = m.mg, p = me(v, m);
  if (paying === m.id || g.over || (holdOf(m) && c !== 'retry' && c !== 'void')) return;
  // A stale End tap must never turn into a decision to skip payment.
  if (c === 'end' && awaitingPayout(m)) { N.renderAll(); return; }
  switch (c) {
    case 'retry':
      if (!gm || !holdOf(m)) return;
      if (N.campaignReady && !N.campaignReady()) { N.toast(v, 'Wait for campaign sync before retrying.'); N.render(v); return; }
      { const id = m.id + '|' + payKey(g); watched.add(id); doneAt.set(id, Date.now()); }
      held.delete(m.id); delete g.hold; break;
    case 'as': ui.mgAs = k; ui.mgSel = []; break;
    case 'chip': ui.mgChip = +k || 5; break;
    case 'mode': ui.mgMode = k; ui.mgSel = []; break;
    case 'fkTap': fkTap(v, m, k); return;
    case 'fkUndo': if (p && !g.sp?.[g.r]) { const b = fkBets(m, p.k).slice(0, -1); setIntent(v, m, p.k, {r:g.r, b}); } return;
    case 'fkClear': if (p && !g.sp?.[g.r]) setIntent(v, m, p.k, {r:g.r, b:[]}); return;
    case 'fkSpin': { if (!gm || (g.sp || [])[g.r] || g.over) return; const s = fkSpin();
      const sp = [...(g.sp || [])]; sp[g.r] = {...s, t:N.now(), bets:Object.fromEntries(g.pl.map(x => [x.k, JSON.stringify(fkBets(m, x.k))]))}; g.sp = sp;
      if (g.gold) g.pendingSpin = true;
      m.text = `Fanik, round ${g.r + 1}: the ball landed on ${s.n}.`; N.renderAll(); setTimeout(N.renderAll, FK_MS + 80); return; }
    case 'fkNext': if (gm && !g.pendingSpin && (g.sp || [])[g.r]) { g.r++; ui.mgSel = []; ui.mgMode = 'one'; } break;
    case 'fzHit': case 'fzStand': case 'fzDbl': { const S = fzState(m); if (!p || !S || S.turn?.p.k !== p.k) return; const it = intent(m, p.k), cur = it && it.h === g.h ? it : {h:g.h, x:0};
      if (c === 'fzDbl' && (S.turn.cards.length !== 2 || (g.gold && !p.guest && (goldOf(p) ?? -1) < 2 * g.ante))) return;
      setIntent(v, m, p.k, c === 'fzHit' ? {...cur, h:g.h, x:(cur.x || 0) + 1} : c === 'fzStand' ? {...cur, h:g.h, s:true} : {...cur, h:g.h, d:true}); return; }
    case 'fzForce': {
      if (!gm || g.g!=='firz')return;
      if(g.v==='gamb'){
        const turn=fzState(m)?.turn;
        if(!k || k.startsWith('n:') || turn?.p.k!==k)return;
        if(!window.confirm(`Stand for ${plName(turn.p)} at ${turn.v}? This ends their turn.`))return;
      }
      g.fs = {...(g.fs || {}), [k + ':' + g.h]:true}; break;
    }
    case 'fzNext': { if (!gm || (el.dataset.h != null && +el.dataset.h !== g.h) || !g.paid?.['h' + g.h] || !fzState(m)?.over) return;
      if (g.gold && g.pl.some(x => !x.guest && (goldOf(x) ?? -1) < g.ante)) { N.toast(v, 'Everyone needs enough gold to ante again.'); N.render(v); return; }
      g.h++; g.hands = [...g.hands, {deck:shuffle(DECK).join(''), t:N.now()}];
      g.np = {}; g.fs = {}; ui.mgAs = null;
      m.text = `${gName(g)}, hand ${g.h + 1}`;
      N.flushMessages?.(); break; }
    case 'gfBet': case 'gfMatch': { const S = gfState(m); if (!p || S.phase === 'roll' || !S.turn.some(s => s.p.k === p.k)) return; const it = intent(m, p.k) || {b:{}}, b = {...(it.b || {})};
      if (c === 'gfBet' ? S.phase !== 'ante' : S.phase !== 'match') return;
      const more = k === 'd' || (c === 'gfBet' && S.bet.dbl) ? 2 * g.ante : g.ante;
      if (k !== 'x' && g.gold && !p.guest && (goldOf(p) ?? -1) < S.turn.find(s => s.p.k === p.k).stake + more) return;
      b[S.round] = {...(b[S.round] || {}), [c === 'gfBet' ? 'c' : 'm']:k}; setIntent(v, m, p.k, {...it, b}); return; }
    case 'gfRoll': { const S = gfState(m); if (!p || S.phase !== 'roll' || !S.turn.some(s => s.p.k === p.k)) return; const it = intent(m, p.k) || {};
      setIntent(v, m, p.k, {...it, rl:{...(it.rl || {}), [S.round]:1}}); return; }
    case 'gfForceRoll': if (gm) { const S = gfState(m); if (S.phase === 'roll') g.fs = {...(g.fs || {}), [k + ':r' + S.round]:true}; } break;
    case 'gfForce': if (gm) { const S = gfState(m); g.fs = {...(g.fs || {}), [k + ':' + S.round]:true}; } break;
    case 'void': case 'end': {
      if (!gm) return;
      if (c==='end' && g.g==='firz' && g.v==='gamb' && !fzState(m)?.over &&
          !window.confirm('End this session? The unfinished hand will be cancelled.'))return;
      if (c === 'void' && (!holdOf(m) || !window.confirm?.('End without payout? You won’t be able to retry this payout. Choose Cancel to keep it on hold.'))) return;
      g.voided = c === 'void'; held.delete(m.id); g.over = true;
      if (g.g === 'gorfog') g.done = true;
      delete g.hold; m.text = `Minigame: ${gName(g)} ended${g.voided ? ' without payout' : ''}.`; break;
    }
    default: return;
  }
  N.renderAll();
};
mg.input = (v, el) => { const u = su(v); if (el.dataset.i === 'mgNpc') { u.npcName = el.value; return; } u.ante = Math.max(1, parseInt(el.value, 10) || 1); };
/* the GM's NPCs and the table's own state are saved with the message; the export reads its words */
mg.exportLine = m => m.text || 'Minigame';
})();
