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
const FK_MS = 5200;
function fkWheel(rot, spin, age){
  const R = 100, step = 360 / WHEEL.length, pt = (r, deg) => { const a = (deg - 90) * Math.PI / 180; return [(r * Math.cos(a)).toFixed(2), (r * Math.sin(a)).toFixed(2)]; };
  const parts = WHEEL.map((n, i) => { const s = i * step, e = s + step, [x0, y0] = pt(R, s), [x1, y1] = pt(R, e), mid = s + step / 2, [tx, ty] = pt(84, mid);
    return `<g class="fk-p ${colOf(n)}"><path d="M0 0L${x0} ${y0}A${R} ${R} 0 0 1 ${x1} ${y1}Z"/><text x="${tx}" y="${ty}" transform="rotate(${mid.toFixed(1)} ${tx} ${ty})" text-anchor="middle" dominant-baseline="middle">${n}</text></g>`; }).join('');
  const sty = rot != null ? `--r:${rot}deg${spin ? `;animation-delay:-${Math.max(0, age)}ms` : ''}` : '';
  return `<div class="fk-wheel${spin ? ' spin' : ''}"><span class="fk-ptr"></span><div class="fk-rot"${sty ? ` style="${sty}"` : ''}><svg viewBox="-104 -104 208 208" aria-hidden="true">${parts}<circle class="fk-ring" r="68"/><circle class="fk-hub" r="66"/><circle class="fk-rim" r="101"/></svg></div></div>`;
}
function fkSpin(){ const i = Math.floor(rnd() * WHEEL.length), step = 360 / WHEEL.length, at = i * step + step * (.2 + rnd() * .6);
  return {n:WHEEL[i], rot:Math.round((6 * 360 + 360 - at) * 10) / 10}; }
function fkHtml(v, m, p){
  const g = m.mg, ui = v.ui, sp = (g.sp || [])[g.r], open = !sp && !g.over, all = g.pl.map(x => [x, fkBets(m, x.k)]);
  const age = sp ? Date.now() - sp.t : 0, spin = sp && age < FK_MS;
  const sel = ui.mgSel || [], mine = p ? fkBets(m, p.k) : [], mode = ui.mgMode || 'one', chip = ui.mgChip || 5;
  const tot = s => all.reduce((a, [, b]) => a + b.filter(x => x[0] === s).reduce((q, x) => q + x[1], 0), 0);
  const myOn = s => mine.some(x => x[0] === s), won = s => sp && !spin && spotWins(s, sp.n);
  const can = open && !!p;
  const rowOf = s => { const nums = spotNums(s); return spotKind(s) === 'n' && nums[0] > 0 && nums[0] % 3 === 1 ? 'r:' + Math.ceil(nums[0] / 3) : null; };
  const cell = (s, label, cls, extra = '') => { const rs = rowOf(s), rt = rs ? tot(rs) : 0, t = tot(s), nums = spotNums(s), pk = nums.length === 1 && sel.includes(nums[0]);
    return `<button type="button" class="fk-c ${cls}${myOn(s) ? ' mine' : ''}${won(s) ? ' won' : ''}${pk ? ' pick' : ''}"${extra} data-a="mg" data-v="fkTap" data-k="${s}" ${can ? '' : 'disabled'} aria-label="${esc(spotName(s))}${t ? `, ${t} gold on it` : ''}"><span>${label}</span>${t ? `<i class="fk-chip">${t}</i>` : ''}${rt ? `<i class="fk-chip row${myOn(rs) ? ' mine' : ''}" title="${rt} gold on ${esc(spotName(rs))}">${rt}</i>` : ''}</button>`; };
  let grid = cell('n:0', 'Oasis', 'oasis', ' style="grid-column:1/4;grid-row:1"');
  for (let n = 1; n <= 36; n++) { const [r, c] = rowCol(n); grid += cell('n:' + n, n, colOf(n) + (r % 3 === 0 && r < 12 ? ' qe' : '') + (c < 2 ? ' ce' : ''), ` style="grid-column:${c + 1};grid-row:${r + 1}"`); }
  const QC = ['q1', 'q2', 'q3', 'q4'], CC = ['c1', 'c2', 'c3'];
  for (let q = 1; q <= 4; q++) grid += cell('q:' + q, `Quarter ${q}`, 'side ' + QC[q - 1], ` style="grid-column:4;grid-row:${(q - 1) * 3 + 2}/span 3"`);
  grid += cell('dune', 'Dune', 'side dune big', ' style="grid-column:5;grid-row:2/span 6"') + cell('moon', 'Moon', 'side moon big', ' style="grid-column:5;grid-row:8/span 6"');
  for (let c = 1; c <= 3; c++) grid += cell('col:' + c, `Column ${c}`, 'bot ' + CC[c - 1], ` style="grid-column:${c};grid-row:14"`);
  const res = sp ? `<div class="fk-res${spin ? ' wait' : ''}" style="${spin ? `animation-delay:${FK_MS - age}ms` : ''}"><span class="fk-ball ${colOf(sp.n)}">${sp.n}</span><span><small>${sp.n === 0 ? 'The Oasis' : colOf(sp.n) === 'dune' ? 'Dune' : 'Moon'}</small><b>${sp.n === 0 ? 'Oasis' : 'Lands on ' + sp.n}</b></span></div>` : '';
  const chips = [1, 5, 10, 25, 50, 100];
  const ctrl = can ? `<div class="mg-ctl"><div class="mg-row"><small>Chip</small><div class="seg fk-chips" role="group" aria-label="Chip size">${chips.map(x => `<button type="button" data-a="mg" data-v="chip" data-k="${x}" aria-pressed="${chip === x}">${x}</button>`).join('')}</div></div>
      <div class="mg-row"><small>Bet on</small><div class="seg" role="group" aria-label="Kind of bet">${[['one', 'One spot'], ['row', 'Row'], ['two', 'Split or corner']].map(([k, l]) => `<button type="button" data-a="mg" data-v="mode" data-k="${k}" aria-pressed="${mode === k}">${l}</button>`).join('')}</div></div>
      ${mode === 'row' ? `<p class="mg-hint">Tap any number to bet on its row of three (11 to 1).</p>` : ''}${mode === 'two' ? `<p class="mg-hint">${sel.length ? `Picked ${sel[0]}. Now tap a number next to it for a split, or corner to corner for four.` : 'Tap two numbers side by side for a split (17 to 1), or two corner to corner for the four between them (8 to 1).'}</p>` : ''}</div>` : '';
  const goldLeft = p && g.gold && goldOf(p) != null ? goldOf(p) - fkStake(m, p.k) : null;
  /* several chips on one spot read as one bet: Dune · 1 and Dune · 5 show as Dune · 6 (Jake 2026-12-11) */
  const sumUp = b => { const o = new Map(); for (const [s, a] of b) o.set(s, (o.get(s) || 0) + a); return [...o]; };
  const betList = all.filter(([, b]) => b.length).map(([x, b0]) => { const b = sumUp(b0), net = sp && !spin ? fkNet(b, sp.n) : null;
    return `<div class="mg-bl">${plAv(x, 24)}<span class="mg-bt"><b>${esc(plName(x))}</b><small>${b.map(([s, a]) => `<span class="${sp && !spin ? (spotWins(s, sp.n) ? 'w' : 'l') : ''}">${esc(spotName(s))} · ${a}</span>`).join('')}</small></span>${net != null ? `<em class="${net > 0 ? 'up' : net < 0 ? 'dn' : ''}">${sg(net)}</em>` : `<em>${fkStake(m, x.k)}</em>`}</div>`; }).join('');
  const mineBtns = can && mine.length ? `<div class="mg-acts"><button type="button" class="btn sm ghost" data-a="mg" data-v="fkUndo">${IC('undo')}Take back the last chip</button><button type="button" class="btn sm ghost" data-a="mg" data-v="fkClear">${IC('x')}Clear my bets</button></div>` : '';
  return `<div class="fk">${fkWheel(sp ? sp.rot : null, spin, age)}${res}
    ${p && can ? `<p class="mg-you">${IC('coins')}<span>${isGM(v) ? `Betting for <b>${esc(plName(p))}</b>` : 'Your bets'}: ${fkStake(m, p.k)} gold on the table${goldLeft != null ? ` · ${gold(goldLeft)} left` : ''}</span></p>` : ''}
    ${ctrl}<div class="fk-tab">${grid}</div>${mineBtns}
    <div class="mg-bets"><h4>Bets${sp ? ` · round ${g.r + 1}` : ''}</h4>${betList || `<p class="muted mg-none">No bets yet.</p>`}</div></div>`;
}
function fkTap(v, m, s){
  const g = m.mg, p = me(v, m); if (!p || (g.sp || [])[g.r] || g.over) return;
  const ui = v.ui, chip = ui.mgChip || 5;
  if (ui.mgMode === 'row') { const nums = spotNums(s); if (nums.length !== 1 || nums[0] === 0) { N.toast(v, 'Tap a number from 1 to 36 for its row.'); return; } s = 'r:' + Math.ceil(nums[0] / 3); }
  else if ((ui.mgMode || 'one') === 'two') { const nums = spotNums(s); if (nums.length !== 1 || nums[0] === 0) { N.toast(v, 'Pick numbers from 1 to 36 for a split or corner.'); return; }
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
/* dealing: at the start of a hand each player's two cards land face down and turn over one at a time, one player at a time,
   left to right; a card taken later lands face down and turns over. Each screen times this from when it first saw the card,
   so it plays once; a hand already old when the table opens isn't dealt again. A face-down card turns over when it is shown
   (ci 'r1'), and the dealer's cards turn one after another (gap). */
const FZ_SEEN = new Map(), FLIP_MS = 620, DEAL_GAP = 560;
function flipAt(m, s, ci, i, gap = 0){
  const g = m.mg, h = (g.hands || [])[g.h] || {}, key = m.id + ':' + g.h, now = Date.now();
  let base = FZ_SEEN.get(key);
  if (base == null) { const age = h.t ? now - (+h.t || now) : 0; base = {t:now, old:age > 45000}; FZ_SEEN.set(key, base); }
  if (typeof ci === 'number' && ci < 2) return base.old ? 0 : base.t + 250 + (i * 2 + ci) * DEAL_GAP;
  const ck = key + ':' + s.p.k + ':' + ci; let t = FZ_SEEN.get(ck);
  if (t == null) { t = base.old && now - base.t < 400 ? 0 : now + 200 + gap; FZ_SEEN.set(ck, t); }
  return t;
}
/* who may look at a face-down card: its own player; the GM for the NPCs they play; no one for the dealer's */
const sees = (v, s) => s.p.k !== 'dealer' && (v.role === s.p.k || (isGM(v) && s.p.k.startsWith('n:')));
function fzHtml(v, m, p){
  const g = m.mg, S = fzState(m); if (!S) return '';
  const now = Date.now(); let pend = 0;
  /* one hand's cards: dealt and turned over in order; a face-down card stays down (its owner sees it, marked as theirs alone) */
  const handOf = (s, i, hole, late) => { const at = s.cards.map((c, ci) => ci === hole ? -1 : late && ci === 1 ? flipAt(m, s, 'r1', i) : flipAt(m, s, ci, i));
    const html = s.cards.map((c, ci) => { if (ci === hole) { const mine = sees(v, s); return mine ? `<span class="fz-mine" title="Only you see this card">${cardHtml(g, c)}${IC('eye')}</span>` : dealtBack(g, ' down'); }
      const d = at[ci] - now; if (d + FLIP_MS <= 0) return cardHtml(g, c);
      pend = Math.max(pend, d + FLIP_MS);
      return `<span class="fz-flip" style="animation-delay:${d}ms"><span class="fz-fb">${dealtBack(g)}</span><span class="fz-ff">${cardHtml(g, c)}</span></span>`; }).join('');
    const shown = s.cards.filter((c, ci) => ci !== hole && at[ci] + FLIP_MS <= now);
    return {html, all:shown.length === s.cards.length - (hole >= 0 ? 1 : 0), shown}; };
  /* Gambler's: the dealer sits above the players */
  let dealer = '', dealerDone = true;
  if (S.D) { const D = S.D, hole = D.open ? -1 : 1;
    /* the hidden card and the dealer's own cards turn over one after another once the players are done */
    const late = D.open && !D.dia, H = late ? (() => { let k = 0; const at = D.cards.map((c, ci) => ci === 0 ? flipAt(m, D, 0, g.pl.length) : flipAt(m, D, 'r' + ci, g.pl.length, (k++) * DEAL_GAP));
      const html = D.cards.map((c, ci) => { const d = at[ci] - now; if (d + FLIP_MS <= 0) return cardHtml(g, c); pend = Math.max(pend, d + FLIP_MS);
        return `<span class="fz-flip" style="animation-delay:${d}ms"><span class="fz-fb">${dealtBack(g)}</span><span class="fz-ff">${cardHtml(g, c)}</span></span>`; }).join('');
      const shown = D.cards.filter((c, ci) => at[ci] + FLIP_MS <= now); return {html, all:shown.length === D.cards.length, shown}; })() : handOf(D, g.pl.length, hole, false);
    dealerDone = H.all || !D.open;
    const lab = !H.shown.length ? '…' : !D.open ? `${handVal(H.shown)} + ?` : !H.all ? `${handVal(H.shown)}…` : D.dia ? 'Diamond!' : D.bust ? `Bust · ${D.v}` : `${D.v}`;
    const tag = !D.open ? '<em class="muted">Second card face down</em>' : !H.all ? '<em class="turn">Dealer’s turn</em>' : D.dia ? '<em>Diamond</em>' : D.bust ? '<em>Bust</em>' : D.cards.length > 2 ? `<em>Stands on ${D.v}</em>` : `<em>Stands</em>`;
    dealer = `<div class="fz-seat fz-dealer${D.bust && H.all ? ' bust' : ''}${D.dia ? ' dia' : ''}"><div class="fz-who"><span class="fz-dav">${IC('cards')}</span><b>Dealer</b><span class="fz-v">${lab}</span></div><div class="fz-hand">${H.html}</div>${tag}</div>`; }
  const settled = S.over && dealerDone;
  const seats = S.st.map((s, i) => { const tn = S.turn === s;
    const H = handOf(s, i, s.hid, g.v === 'bluff' && !s.dia && (S.over || s.bust));
    const mine = s.hid >= 0 && sees(v, s), up = s.cards.filter((c, ci) => ci !== s.hid);
    const lab = !H.all ? (H.shown.length ? `${handVal(H.shown)}…` : '…') : s.hid >= 0 ? (mine ? `${s.v}` : `Up to ${maxWith(up)}`) : s.dia ? 'Diamond!' : s.bust ? `Bust · ${s.v}` : `${s.v}`;
    const tag = settled ? (s.p.guest ? '<em class="muted">Guest · no stake</em>'
      : S.unpaid ? `<em>${S.win.includes(s) ? 'Winning hand' : s.bust ? 'Bust' : 'Stands'}</em>`
      : s.net > 0 ? `<em class="up">Wins ${sg(s.net)}</em>` : s.net < 0 ? `<em class="dn">${sg(s.net)}</em>` : '<em>Push</em>')
      : tn ? (p === s.p ? '<em class="turn">Your turn</em>' : '<em class="turn">Their turn</em>') : s.done ? `<em>${s.dbl ? 'Doubled' : s.bust ? 'Bust' : s.dia ? 'Diamond' : 'Stands'}</em>` : '<em class="muted">Waiting</em>';
    return `<div class="fz-seat${tn ? ' turn' : ''}${p && p.k === s.p.k ? ' me' : ''}${s.bust ? ' bust' : ''}${s.dia ? ' dia' : ''}"><div class="fz-who">${plAv(s.p, 26)}<b>${esc(plName(s.p))}</b><span class="fz-v">${lab}</span></div>
      <div class="fz-hand">${H.html}</div>${tag}${!settled && s.p.guest ? '<em class="muted">Guest · no stake</em>' : ''}</div>`; }).join('');
  if (pend > 0) redrawAt(pend);
  const mine = p && S.st.find(s => s.p.k === p.k), my = mine && S.turn === mine && !g.over;
  const left = p && g.gold && goldOf(p) != null ? goldOf(p) - (g.ante || 0) : Infinity;
  const acts = my ? `<div class="mg-acts big"><button type="button" class="btn primary" data-a="mg" data-v="fzHit">${IC('plus')}Hit</button><button type="button" class="btn" data-a="mg" data-v="fzStand">${IC('hand')}Stand</button>${mine.cards.length === 2 ? `<button type="button" class="btn gold" data-a="mg" data-v="fzDbl" ${left >= (g.ante || 0) ? '' : 'disabled'} title="Ante again and take exactly one more card">${IC('coins')}Double</button>` : ''}</div>` : '';
  const who = S.turn && !S.over && !my ? `<p class="mg-you">${IC('cards')}<span>Waiting for <b>${esc(plName(S.turn.p))}</b>.</span></p>` : '';
  const gmSkip = isGM(v) && S.turn && !S.over && !S.turn.p.k.startsWith('n:') ? `<button type="button" class="btn sm ghost" data-a="mg" data-v="fzForce" data-k="${esc(S.turn.p.k)}">${IC('next')}Stand for ${esc(plName(S.turn.p))}</button>` : '';
  let end = '';
  if (settled && S.unpaid) {
    if (!holdOf(m) && !g.over) end = `<p class="mg-you">${IC('coins')}<span>${isGM(v) ? paying === m.id ? 'Saving payout…' : 'Waiting for campaign sync to pay out…' : 'Waiting for the GM’s payout…'}</span></p>`;
  } else if (settled && S.gamb) { const D = S.D, w = S.win, lost = S.st.filter(s => s.net < 0);
    end = `<p class="mg-you won">${IC('crown')}<span>${D.dia ? 'The dealer has a Diamond.' : D.bust ? `The dealer went bust with ${D.v}.` : `The dealer stands on ${D.v}.`} ${w.length ? `${w.map(s => `<b>${esc(plName(s.p))}</b>`).join(' and ')} ${w.length > 1 ? 'win' : 'wins'}.` : lost.length ? 'The house takes every bet.' : 'Every bet goes back.'}</span></p>`; }
  else if (settled) {
    const w = S.potWinners;
    const result = w.length ? `${w.map(s => `<b>${esc(plName(s.p))}</b>`).join(' and ')} ${w.length > 1 ? 'split' : 'takes'} the pot of ${gold(S.pot)}${w[0].dia ? ' with a Diamond' : ` with ${w[0].v}`}.`
      : S.win.length ? 'A guest won without a stake. All bets go back.' : `Everyone went bust. The pot of ${gold(S.pot)} goes back.`;
    end = `<p class="mg-you won">${IC('crown')}<span>${result}</span></p>`;
  }
  const inDeck = cardsOf(((g.hands || [])[g.h] || {}).deck || '').length - S.ptr;
  const status = !g.gold ? ' · Just for fun' : settled && !S.unpaid ? (S.st.some(s => s.net) ? ' · Gold transferred' : ' · No gold changed hands') : '';
  return `<div class="fz"><div class="fz-top">${(g.pics || {}).back ? `<span class="fz-deck">${backHtml(g, true)}<small>${inDeck} left</small></span>` : ''}<div class="mg-pot">${IC('coins')}<span>${S.gamb ? 'Bets' : 'Pot'} <b>${gold(S.pot)}</b> · hand ${g.h + 1} · ante ${gold(g.ante || 0)}${status}</span></div></div>${end}${dealer}<div class="fz-seats">${seats}</div>${who}${acts}${gmSkip ? `<div class="mg-acts">${gmSkip}</div>` : ''}</div>`;
}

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
/* dice that came up since this screen last looked roll in, once */
const SEEN = new Map();
const fresh = key => { const t = SEEN.get(key); if (t == null) { SEEN.set(key, Date.now()); return 0; } return Date.now() - t; };
const GF_ASIDE = 1150, GF_DONE = 1900;
const die = (f, k, i, age) => `<span class="gf-die f${f === '+' ? 'v' : f === '-' ? 'd' : 'p'}${age < 900 ? ' roll' : ''}" style="${age < 900 ? `animation-delay:-${age + i * 40}ms` : ''}" title="${FACE_W[f]}">${ICO[f]}</span>`;
function gfHtml(v, m, p){
  const g = m.mg, S = gfState(m), gm = isGM(v), A = g.ante || 0;
  const unpaid = g.gold && S.over && !g.paid?.end;
  /* what this screen may see: your own dice and tallies; the GM sees his NPCs'; everyone sees all once it is over */
  const sees = s => S.over || (p && s.p.k === p.k) || (gm && s.p.k.startsWith('n:'));
  /* each seat: the dice still in play, and the ones set aside. A fresh roll tumbles in, then its victories and defeats slide off to
     the side, leaving the peace dice. Other players' dice stay face down: you see how many are left in play, not what went aside. */
  const now = Date.now(); let pend = 0;
  const rows = S.st.map(s => { const vis = sees(s), rolledNow = s.rolls.length >= S.round && !(S.phase === 'roll' && S.turn.includes(s)), last = rolledNow ? s.rolls[S.round - 1] || '' : '';
    const key = m.id + s.p.k + S.round, age = last ? fresh(key) : 9999, anim = age < GF_DONE;
    if (anim) pend = Math.max(pend, GF_DONE - age);
    const gone = anim ? [...last].filter(f => f !== '0').length : 0, vic = s.vic - (anim ? (last.match(/\+/g) || []).length : 0), def = s.def - (anim ? (last.match(/-/g) || []).length : 0);
    let play = '';
    if (last && anim) play = [...last].map((f, i) => { const out = f !== '0', st = `animation-delay:${-age + i * 60}ms${out ? `,${GF_ASIDE - age}ms` : ''}`;
      return vis ? `<span class="gf-die f${f === '+' ? 'v' : f === '-' ? 'd' : 'p'} roll${out ? ' out' : ''}" style="${st}" title="${FACE_W[f]}">${ICO[f]}</span>`
        : `<span class="gf-die back roll${i >= s.left ? ' out' : ''}" style="animation-delay:${-age + i * 60}ms${i >= s.left ? `,${GF_ASIDE - age}ms` : ''}"></span>`; }).join('');
    else if (last) play = vis ? [...last].filter(f => f === '0').map(f => `<span class="gf-die fp" title="peace, rolled again next round">${ICO[f]}</span>`).join('') : '<span class="gf-die back"></span>'.repeat(s.left);
    else play = `<span class="gf-die ${vis ? 'idle' : 'back'}"></span>`.repeat(s.left);
    const aside = 6 - s.left - gone, side = !aside ? '' : vis ? `<span class="gf-aside">${Array.from({length:vic}, () => `<span class="gf-mini fv">${ICO['+']}</span>`).join('')}${Array.from({length:def}, () => `<span class="gf-mini fd">${ICO['-']}</span>`).join('')}</span>`
      : `<span class="gf-aside">${'<span class="gf-mini back"></span>'.repeat(aside)}</span>`;
    const tn = S.turn.includes(s), st = s.out ? '<em class="dn">Out · six defeats</em>' : s.drop ? '<em class="dn">Dropped out</em>'
      : unpaid ? (S.win.includes(s) ? '<em>Winner</em>' : '')
      : S.over ? (S.win.includes(s) ? `<em class="up">Wins ${sg(s.net)}</em>` : `<em class="dn">${sg(s.net)}</em>`) : tn ? `<em class="turn">${S.phase === 'roll' ? 'Rolling' : p === s.p ? 'Your turn' : 'Their turn'}</em>` : '';
    return `<div class="gf-seat${p && p.k === s.p.k ? ' me' : ''}${tn ? ' turn' : ''}${s.out || s.drop ? ' gone' : ''}"><div class="fz-who">${plAv(s.p, 26)}<b>${esc(plName(s.p))}</b><span class="fz-v">${s.left + gone} in play</span></div>
      ${vis ? `<div class="gf-tally"><span class="fv">${ICO['+']}${vic}</span><span class="fd">${ICO['-']}${def}</span><span class="fp">${ICO['0']}${s.left + gone}</span></div>` : ''}
      <div class="gf-table"><div class="gf-dice${vis ? '' : ' hid'}" aria-label="Dice in play">${play || '<small class="muted">No dice in play</small>'}</div>${side ? `<div class="gf-side" aria-label="Set aside"><small>Set aside</small>${side}</div>` : ''}</div>
      <div class="gf-foot"><small>In the pot: ${gold(s.stake)}</small>${st}</div></div>`; }).join('');
  if (pend > 0) redrawAt(pend);
  const my = p && S.turn.find(s => s.p.k === p.k), lvl = S.bet && S.bet.dbl ? 2 : 1;
  const left = p && g.gold && goldOf(p) != null ? goldOf(p) - S.st.find(s => s.p.k === p.k).stake : Infinity;
  let acts = '';
  if (my && S.phase === 'ante') acts = lvl === 1
    ? `<button type="button" class="btn primary" data-a="mg" data-v="gfBet" data-k="a" ${left >= A ? '' : 'disabled'}>${IC('coins')}Ante ${gold(A)}</button><button type="button" class="btn gold" data-a="mg" data-v="gfBet" data-k="d" ${left >= 2 * A ? '' : 'disabled'}>${IC('coins')}Double · ${gold(2 * A)}</button><button type="button" class="btn ghost" data-a="mg" data-v="gfBet" data-k="x">${IC('x')}Drop out</button>`
    : `<button type="button" class="btn gold" data-a="mg" data-v="gfBet" data-k="d" ${left >= 2 * A ? '' : 'disabled'}>${IC('coins')}Match the double · ${gold(2 * A)}</button><button type="button" class="btn ghost" data-a="mg" data-v="gfBet" data-k="x">${IC('x')}Drop out</button>`;
  if (my && S.phase === 'roll') acts = `<button type="button" class="btn primary" data-a="mg" data-v="gfRoll">${IC('dice')}Roll ${my.left} ${my.left === 1 ? 'die' : 'dice'}</button>`;
  if (my && S.phase === 'match') acts = `<button type="button" class="btn gold" data-a="mg" data-v="gfMatch" data-k="m" ${left >= A ? '' : 'disabled'}>${IC('coins')}Match · ${gold(A)} more</button><button type="button" class="btn ghost" data-a="mg" data-v="gfMatch" data-k="x">${IC('x')}Drop out</button>`;
  const names = l => l.map(s => `<b>${esc(plName(s.p))}</b>`).join(', ');
  const line = unpaid ? (g.over || holdOf(m) ? '' : `<p class="mg-you">${IC('coins')}<span>${gm ? paying === m.id ? 'Saving payout…' : 'Waiting for campaign sync to pay out…' : 'Waiting for the GM’s payout…'}</span></p>`)
    : S.over ? `<p class="mg-you won">${IC('crown')}<span>${S.win.length ? `${names(S.win)} ${S.win.length > 1 ? 'split' : 'takes'} the pot of ${gold(S.pot)} with ${S.win[0].vic} ${S.win[0].vic === 1 ? 'victory' : 'victories'}.` : `No one is left. The pot goes back.`}</span></p>`
    : my && S.phase === 'roll' ? `<p class="mg-you">${IC('dice')}<span>${gm ? `<b>${esc(plName(p))}</b> rolls next.` : '<b>Your turn to roll.</b>'}</span></p>`
    : my ? `<p class="mg-you">${IC('dice')}<span>${S.phase === 'match' ? `${esc(plName(S.bet.dbl.p))} doubled. Match it, or drop out.` : lvl === 2 ? `${esc(plName(S.bet.dbl.p))} doubled. Match the double, or drop out.` : gm ? `<b>${esc(plName(p))}</b> bets next.` : '<b>Your turn to bet.</b>'}</span></p>`
    : S.turn.length ? `<p class="mg-you">${IC('clock')}<span>Waiting for ${names(S.turn)}${S.phase === 'match' ? ' to match the double' : S.phase === 'roll' ? ' to roll' : ''}.</span></p>` : '';
  const gmSkip = gm && !S.over ? S.turn.filter(s => !s.p.k.startsWith('n:')).map(s => S.phase === 'roll' ? `<button type="button" class="btn sm ghost" data-a="mg" data-v="gfForceRoll" data-k="${esc(s.p.k)}">${IC('dice')}Roll for ${esc(plName(s.p))}</button>`
    : `<button type="button" class="btn sm ghost" data-a="mg" data-v="gfForce" data-k="${esc(s.p.k)}">${IC('x')}Drop ${esc(plName(s.p))} out</button>`).join('') : '';
  return `<div class="gf"><div class="mg-pot">${IC('coins')}<span>Pot <b>${gold(S.pot)}</b> · round ${S.round} of 4 · ante ${gold(A)}</span></div>${line}${acts ? `<div class="mg-acts big">${acts}</div>` : ''}
    <div class="gf-key"><span class="fv">${ICO['+']}Victory</span><span class="fd">${ICO['-']}Defeat</span><span class="fp">${ICO['0']}Peace, rolled again</span></div>
    <div class="gf-seats">${rows}</div>${gmSkip ? `<div class="mg-acts">${gmSkip}</div>` : ''}</div>`;
}

/* ======================= the card in the chat ======================= */
function summary(m){
  const g = m.mg;
  if (g.voided) return 'Game ended without payout.';
  if (holdOf(m)) return 'Payout on hold. No gold moved.';
  if (g.g === 'fanik') { const sp = (g.sp || [])[g.r]; return g.over ? 'Game over' : sp ? `Round ${g.r + 1}: the ball landed on ${sp.n}` : `Round ${g.r + 1}: bets are open`; }
  if (g.g === 'firz') { const S = fzState(m); if (!S) return '';
    if (S.unpaid) return g.over ? 'Game ended without payout.' : 'Payout pending';
    if (S.gamb) return S.over ? (S.win.length ? `${S.win.map(s => plName(s.p)).join(' and ')} beat the dealer` : S.st.some(s => s.net < 0) ? 'The dealer won' : 'Every bet went back') : S.turn ? `Hand ${g.h + 1}: ${plName(S.turn.p)}’s turn` : `Hand ${g.h + 1}`;
    return S.over ? (S.potWinners.length ? `${S.potWinners.map(s => plName(s.p)).join(' and ')} won ${gold(S.pot)}` : S.win.length ? 'Guest won. Bets returned.' : 'Everyone bust') : S.turn ? `Hand ${g.h + 1}: ${plName(S.turn.p)}’s turn` : `Hand ${g.h + 1}`; }
  const S = gfState(m);
  if (S.over && g.gold && !g.paid?.end) return g.over ? 'Game ended without payout.' : 'Payout pending';
  return S.over ? (S.win.length ? `${S.win.map(s => plName(s.p)).join(' and ')} won ${gold(S.pot)}` : 'No winner') : `Round ${S.round} of 4: ${S.phase === 'roll' ? `${S.turn.map(s => plName(s.p)).join(', ')} to roll` : `waiting for ${S.turn.map(s => plName(s.p)).join(', ')}`}`;
}
mg.summary = summary;
mg.card = (v, m) => { const g = m.mg; if (!g || !mg.GAMES[g.g]) return ''; const G0 = {...mg.GAMES[g.g], n:gName(g)}, p = me(v, m), inIt = !isGM(v) && p;
  const firz = g.g === 'firz', ended = firz && g.over;
  const label = ended ? 'Session ended' : firz && g.paid?.['h' + g.h] ? `Hand ${g.h + 1}` : 'Minigame';
  const action = ended ? 'View table' : inIt ? 'Play' : firz ? 'Resume table' : 'Open the table';
  return `<div class="mgm g-${g.g}"><span class="th">${IC(G0.ic)}</span><span class="tx"><span>${label}${g.gold ? ' · for gold' : ''}</span><b>${G0.n}</b><small>${esc(summary(m))}</small>
    <span class="mg-avs">${g.pl.map(x => plAv(x, 22)).join('')}</span></span><button type="button" class="btn sm ${inIt && !ended ? 'gold' : ''}" data-a="sheet" data-v="game" data-c="${m.id}">${IC('play')}${action}</button></div>`; };

/* ======================= the table (sheet 'game') ======================= */
mg.title = (v, m) => m && m.mg ? gName(m.mg) : 'Minigame';
mg.html = (v, m) => {
  if (!m || !m.mg) return '<p class="muted">This game is gone.</p>';
  const g = m.mg, gm = isGM(v), npcs = g.pl.filter(p => p.k.startsWith('n:')), p = me(v, m);
  const as = gm && npcs.length > 1 ? `<div class="mg-row mg-as"><small>Playing as</small><div class="forwho">${npcs.map(x => `<button type="button" data-a="mg" data-v="as" data-k="${esc(x.k)}" aria-pressed="${p === x}">${plAv(x, 24)}${esc(x.n)}</button>`).join('')}</div></div>` : '';
  const body = g.g === 'fanik' ? fkHtml(v, m, p) : g.g === 'firz' ? fzHtml(v, m, p) : gfHtml(v, m, p);
  const hold = g.voided ? '<p class="mg-warn">Game ended without payout. The results below are for reference.</p>'
    : holdOf(m) ? `<p class="mg-warn">Payout on hold. No gold moved.${gm ? ' ' + esc(holdOf(m)) : ''}</p>` : '';
  return `<div class="mg-sheet-in" data-mg="${m.id}">${hold}${as}${body}${rulesHtml(g.g === 'firz' && g.v ? g.v : g.g)}</div>`;
};
mg.foot = (v, m) => {
  if (!isGM(v) && m?.mg?.g === 'firz' && !m.mg.over) {
    const g = m.mg;
    return `${g.paid?.['h' + g.h] ? `<span class="mg-hint">Waiting for the GM to deal hand ${g.h + 2}</span>` : ''}<button type="button" class="btn" data-a="closeSheet">Close</button>`;
  }
  if (!m || !m.mg || !isGM(v)) return `<button type="button" class="btn primary" data-a="closeSheet">Done</button>`;
  const g = m.mg; let b = '';
  if (paying === m.id) return '<button type="button" class="btn" disabled>Saving payout…</button>';
  if (!g.over) {
    if (holdOf(m)) return `<button type="button" class="btn primary" data-a="mg" data-v="retry" data-id="${m.id}">${held.get(m.id)?.late ? 'Pay out now' : 'Retry payout'}</button>
      <button type="button" class="btn ghost" data-a="mg" data-v="void" data-id="${m.id}">End without payout</button>`;
    if (awaitingPayout(m)) return '<button type="button" class="btn" data-a="closeSheet">Close</button>';
    if (g.g === 'fanik') b = (g.sp || [])[g.r] ? `<button type="button" class="btn primary" data-a="mg" data-v="fkNext" data-id="${m.id}">${IC('next')}Next round</button>` : `<button type="button" class="btn primary" data-a="mg" data-v="fkSpin" data-id="${m.id}">${IC('wheel')}Spin the wheel</button>`;
    if (g.g === 'firz' && fzState(m)?.over) {
      b = `<button type="button" class="btn primary" data-a="mg" data-v="fzNext" data-id="${m.id}" data-h="${g.h}">${IC('cards')}Deal hand ${g.h + 2}</button>`;
    }
    b += `<button type="button" class="btn ghost" data-a="mg" data-v="end" data-id="${m.id}">${IC('stop')}${g.g === 'firz' ? 'End session' : 'End the game'}</button>`;
  }
  return b || `<button type="button" class="btn" data-a="closeSheet">Close</button>`;
};
function rulesHtml(k){
  const R = {
    fanik:['Bet chips on spots, then the GM spins. A winning bet gets the chips back plus:', 'Dune or Moon: 1 to 1 · Column: 2 to 1 · Quarter: 3 to 1 · Corner of four: 8 to 1 · Row of three: 11 to 1 · Split of two: 17 to 1 · One number or the Oasis: 35 to 1.', 'On the Oasis (0) only bets on the Oasis win.'],
    bluff:['Get as close to 15 as you can without going over. There is no dealer: the best hand takes the pot, ties split it.', 'Your first card is dealt face up and your second face down: only you see it. The others see your face-up cards and the most your hand could be. Cards you take later are face up.', 'Miner 1 or 8 · Soldier 2 · Captain 3 · Commander 4 · Prince 5 · Queen 6 · King 7.', 'Miner and King as your first two cards is a Diamond: it shows at once and wins unless someone else has one too.', 'Double: ante again and take exactly one more card.'],
    gamb:['Everyone plays the dealer, not each other. Finish closer to 15 than the dealer without going over and you win your ante back plus the same again. A tie gets your ante back.', 'The dealer’s first card is face up and the second face down. A dealer Diamond shows at once: a player with a Diamond gets their ante back, everyone else loses.', 'When everyone has played, the dealer turns the hidden card and takes cards until they have 12 or more.', 'Miner 1 or 8 · Soldier 2 · Captain 3 · Commander 4 · Prince 5 · Queen 6 · King 7.', 'Miner and King as your first two cards is a Diamond: it pays 3 to 2.', 'Double: ante again and take exactly one more card.'],
    firz:['Get as close to 15 as you can without going over. The dealer doesn’t play: the best hand takes the pot, ties split it.', 'Miner 1 or 8 · Soldier 2 · Captain 3 · Commander 4 · Prince 5 · Queen 6 · King 7.', 'Miner and King as your first two cards is a Diamond: it wins unless someone else has one too.', 'Double: ante again and take exactly one more card.'],
    gorfog:['Everyone antes, then rolls in turn, left to right, unseen by the others. Victories and defeats are counted and set aside; peace dice stay in play and are rolled again next round.', 'Six defeats and you are out. Between rounds, fewest dice left antes first: ante, double (the rest must match or drop out), or drop out.', 'The game ends after round 4, or when one player or no one has dice left. Most victories takes the pot.']};
  return `<details class="mg-rules"><summary>${IC('info')}How to play</summary>${(R[k] || []).map(x => `<p>${esc(x)}</p>`).join('')}</details>`;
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
  v.ui.mgs = null; v.ui.sheet = 'game'; v.ui.sheetArg = m.id; v.ui.mgAs = null; v.ui.mgSel = [];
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
    case 'fkUndo': if (p) { const b = fkBets(m, p.k).slice(0, -1); setIntent(v, m, p.k, {r:g.r, b}); } return;
    case 'fkClear': if (p) setIntent(v, m, p.k, {r:g.r, b:[]}); return;
    case 'fkSpin': { if (!gm || (g.sp || [])[g.r] || g.over) return; const s = fkSpin();
      const sp = [...(g.sp || [])]; sp[g.r] = {...s, t:N.now(), bets:Object.fromEntries(g.pl.map(x => [x.k, JSON.stringify(fkBets(m, x.k))]))}; g.sp = sp;
      if (g.gold) g.pendingSpin = true;
      m.text = `Fanik, round ${g.r + 1}: the ball landed on ${s.n}.`; N.renderAll(); setTimeout(N.renderAll, FK_MS + 80); return; }
    case 'fkNext': if (gm && !g.pendingSpin && (g.sp || [])[g.r]) { g.r++; ui.mgSel = []; } break;
    case 'fzHit': case 'fzStand': case 'fzDbl': { const S = fzState(m); if (!p || !S || S.turn?.p.k !== p.k) return; const it = intent(m, p.k), cur = it && it.h === g.h ? it : {h:g.h, x:0};
      if (c === 'fzDbl' && (S.turn.cards.length !== 2 || (g.gold && !p.guest && (goldOf(p) ?? -1) < 2 * g.ante))) return;
      setIntent(v, m, p.k, c === 'fzHit' ? {...cur, h:g.h, x:(cur.x || 0) + 1} : c === 'fzStand' ? {...cur, h:g.h, s:true} : {...cur, h:g.h, d:true}); return; }
    case 'fzForce': if (gm) g.fs = {...(g.fs || {}), [k + ':' + g.h]:true}; break;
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
