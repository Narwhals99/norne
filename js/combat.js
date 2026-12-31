/* Norne: the fight. One board, two ends: the GM rolls for everyone, players watch it play out. */
(function(){
const N = window.N, {esc, IC, sgn, ladderWord} = N;
const G = () => N.G;
const isGM = v => v.role === 'gm';

/* who is acting from this screen right now: the GM acts for whoever's turn it is, players only watch */
N.actorTok = v => {
  const cb = G().combat, cur = N.curTok();
  if (cb.state !== 'live' || cb.phase || !cur) return null;
  return isGM(v) ? cur : null;
};
N.myTok = v => isGM(v) ? null : G().combat.tokens.find(t => N.isMine(t, v.role));

function tokHtml(v, t, size){
  const g = G(), cb = g.combat, o = N.tokObj(t), st = N.tokStress(t), cur = N.curTok(), name = N.tokName(t);
  /* while an attack on them plays (js/fx.js) they stand as they were until the blow lands */
  const hold = N.fxHold && N.fxHold(v, t), out = t.out && !(hold && hold.up), on = i => st.s[i] && !(hold && hold.off === i);
  const cls = ['tok'];
  if (cb.state === 'live' && cur === t) cls.push('now');
  if (v.ui.tokSel === t.id || v.ui.placing === t.id) cls.push('sel');
  if (out) cls.push('out');
  const actor = N.actorTok(v) || (isGM(v) && v.ui.targeting ? cur : null);
  if (v.ui.targeting === 'attack' && actor && t !== actor && !t.out) cls.push('target', ...(N.sideOf(t) === N.sideOf(actor) ? ['ff'] : []), ...(actor.zone !== t.zone ? ['far'] : []));
  const p = cb.pending;
  const hit = p && (p.def === t.id) ? ' style="--ring:var(--ember)"' : '';
  const mine = N.isMine(t, v.role);
  if (mine) cls.push('me');
  /* standing as a 3D figure (js/figboard.js): the circle hides, the name and stress boxes stay */
  if (N.figHas && !N.noBoard() && N.figHas(v, t)) cls.push('fig');
  return `<button type="button" class="${cls.join(' ')}" data-tok="${t.id}" aria-label="${esc(name)}${out?' (taken out)':''}"${hit}>${N.av(o, size)}<span class="nm">${mine?'You':esc(name)}</span>${out?'':`<span class="st">${st.v.map((x,i)=>`<i class="${on(i)?'on':''}"></i>`).join('')}</span>`}${t.kind==='npc'&&N.sideOf(t)==='ally'?`<span class="ji" title="Ally">${IC('heart')}</span>`:''}${N.isCrowd(t) && !out ? `<span class="crowdn" title="${t.crowd} in the crowd">×${t.crowd}</span>` : ''}</button>`;
}
N.tokHtml = tokHtml;

/* Jack: a fight with only one zone (Jake tends to draw a small square) fills the whole board, so nobody is squeezed
   into a corner. The zone's drawn size is kept and comes back while the GM is drawing zones or once a second zone is added */
N.zoneBox = (z, edit) => (!edit && !z.flat && G().combat.zones.length === 1) ? {x:2, y:4, w:96, h:92} : z;
/* Jack: figures (and token circles) are sized to the zone they stand in: small in a board of six zones, big in a
   one-zone 3 v 2. The size is the biggest that fits everyone in the zone, as CSS so it follows the board's width (cqw,
   the board is 3:2, so a zone is h * 2/3 cqw tall), held between --tkmin and --tkmax (set per device in app.css).
   teams: how many stand on each side (one entry when the zone holds one team). figs: they stand as tall 3D figures.
   fill: a one-zone fight filling the board, whose figures stand lower (app.css .zone.fill) */
function zoneTk(b, teams, figs, fill){
  const W = b.w, H = b.h * 2 / 3, n = teams.reduce((a, x) => a + x, 0);
  if (!n) return 'var(--tkmin)';
  /* every layout to try: [columns, rows]. Sides keep their fixed columns; one team can wrap into any number */
  const lay = teams.length > 1
    ? [[teams.reduce((a, x) => a + (x > 6 ? 3 : x > 2 ? 2 : 1), 0) + (teams.length - 1) * .6, Math.max(...teams.map(x => Math.ceil(x / (x > 6 ? 3 : x > 2 ? 2 : 1))))]]
    : Array.from({length:n}, (_, i) => [i + 1, Math.ceil(n / (i + 1))]);
  /* each token needs about its size plus 18px across; a figure row needs 1.45x its size down, plus head room (and the name and stress boxes)
     over the top row; a circle row needs its size plus its name */
  const fits = lay.map(([c, r]) => {
    const w = `(${W.toFixed(2)}cqw - ${Math.round(c * 18 + 16)}px) / ${c.toFixed(2)}`;
    const h = figs ? `(${H.toFixed(2)}cqw - ${Math.round((fill ? 50 : 34) + (r - 1) * 2)}px) / ${((fill ? 1.15 : 1.05) + 1.45 * r).toFixed(2)}`
                   : `(${H.toFixed(2)}cqw - ${Math.round(30 + r * 16)}px) / ${r}`;
    return `min(${w}, ${h})`;
  });
  return `clamp(var(--tkmin), max(${fits.join(', ')}), var(--tkmax))`;
}

function boardHtml(v){
  if (N.noBoard()) return flatHtml(v);
  const g = G(), cb = g.combat, gm = isGM(v);
  const tool = gm ? (v.ui.cbTool || 'move') : 'move';
  const actor = N.actorTok(v) || (gm && v.ui.targeting ? N.curTok() : null);
  const edit = gm && tool === 'zone';
  if (N.fxTrack) N.fxTrack(v);
  /* in a zone with both sides in it, players and allies line up on the left edge and foes on the right */
  const colsOf = n => n > 6 ? 3 : n > 2 ? 2 : 1;
  const grp = (arr, c) => `<div class="zs ${c}" style="--cols:${colsOf(arr.length)}">${arr.map(t => tokHtml(v, t)).join('')}</div>`;
  const figs = !!(N.figOn && N.figOn(v));
  const zones = cb.zones.map(z => {
    const b = N.zoneBox(z, edit);
    const cls = ['zone'];
    if (b !== z) cls.push('fill');
    if (v.ui.targeting === 'attack' && actor) cls.push(z.id === actor.zone ? 'reach' : 'far');
    if (v.ui.targeting === 'move' && actor) cls.push(z.id === actor.zone ? 'sel' : 'reach');
    if (v.ui.placing) cls.push('reach');
    if (gm && v.ui.zoneSel === z.id && edit) cls.push('sel');
    /* in a zone with more than one team in it, each team stands together: players' side on the left, foes on the right, any
       extra teams (Jake's three-way fights) in between */
    const toks = cb.tokens.filter(t => t.zone === z.id), tms = N.teams(), byTeam = [tms[0], ...tms.slice(2), tms[1]].map(tm => toks.filter(t => N.sideOf(t) === tm.id)).filter(a => a.length);
    return `<div class="${cls.join(' ')}" data-zone="${z.id}" style="left:${b.x}%;top:${b.y}%;width:${b.w}%;height:${b.h}%;--zc:${z.col};--tk:${zoneTk(b, byTeam.map(a => a.length), figs, b !== z)}">
      <span class="zl" data-zl="${z.id}">${esc(z.name)}${toks.length?` <i>${toks.filter(t=>!t.out || N.fxHold?.(v, t)?.up).length}</i>`:''}</span>
      ${byTeam.length > 1 ? `<div class="ztoks sides">${byTeam.map((a, i) => grp(a, i === 0 ? 'l' : i === byTeam.length - 1 ? 'r' : 'm')).join('')}</div>` : `<div class="ztoks">${toks.map(t => tokHtml(v, t)).join('')}</div>`}
      ${z.aspect ? `<div class="za"><span class="icard" style="--rot:-1deg"><span>${N.emoText(N.marks(esc(z.aspect)))}</span>${z.free?`<span class="fi">${'<i></i>'.repeat(z.free)}</span>`:''}</span></div>` : ''}
      ${edit ? `<span class="rs" data-rs="${z.id}" aria-label="Resize ${esc(z.name)}"></span>` : ''}
    </div>`;
  }).join('');
  let hint = '';
  if (v.ui.targeting === 'attack') hint = `<div class="hint-chip">${IC('crosshair')}Pick who to attack, in any zone<button type="button" class="btn sm ghost" data-a="cbCancel" style="--h:26px">Cancel</button></div>`;
  else if (v.ui.targeting === 'move') hint = `<div class="hint-chip">${IC('boots')}Tap the zone to move to<button type="button" class="btn sm ghost" data-a="cbCancel" style="--h:26px">Cancel</button></div>`;
  else if (v.ui.placing) hint = `<div class="hint-chip">${IC('pinL')}Tap a zone to place ${esc(N.tokName(N.tokById(v.ui.placing)))}<button type="button" class="btn sm ghost" data-a="cbCancel" style="--h:26px">Cancel</button></div>`;
  else if (edit && !cb.zones.length) hint = `<div class="hint-chip" style="padding-right:14px">${IC('zone')}Drag on the map to draw a zone</div>`;
  else if (edit) hint = `<div class="hint-chip" style="padding-right:14px">${IC('zone')}Drag to draw · drag a name to move · corner to resize</div>`;
  const sasp = saspHtml();
  return `<div class="boardwrap"><div class="board${edit?' edit drawing':''}${N.figOn && N.figOn(v)?' figs':''}" data-board="1" aria-label="Battlefield: ${esc(cb.title)}">
    <div class="bg">${N.bgPic(N.imgUrl(cb.bg) ? cb.bg : N.FIGHTBG)}</div>
    <div class="cam">${zones}</div>${sasp}${hint}${diceFx(v)}
  </div></div>`;
}
/* the situation aspects and boosts, as little cards over the battlefield */
function saspHtml(){
  const cb = G().combat;
  return cb.aspects.length ? `<div class="sasp">${cb.aspects.map((a,i) => `<span class="icard${a.boost?' boost':''}" style="--rot:${i%2?.8:-.8}deg">${a.boost?`<span class="k">Boost · ${esc(a.by)}${a.keep?' · until used':''}${a.left!=null?` · ${a.left>0?`for ${a.left} roll${a.left>1?'s':''}`:'last roll'}`:''}</span>`:a.on?`<span class="k">On ${esc(a.on)}</span>`:''}<span>${N.emoText(N.marks(esc(a.t || 'Unnamed boost')))}</span>${a.free?`<span class="fi">${'<i></i>'.repeat(a.free)}</span>`:''}</span>`).join('')}</div>` : '';
}

/* no board (Jake): everyone in it as a row of cards, one row per team, with the situation aspects under them */
function flatHtml(v){
  const cb = G().combat, K = N.kw(), toks = cb.tokens.filter(t => t.zone);
  const rows = N.teams().map(tm => ({tm, l:toks.filter(t => N.sideOf(t) === tm.id)})).filter(x => x.l.length);
  const asp = a => `<span class="icard${a.boost?' boost':''}">${a.boost?`<span class="k">Boost · ${esc(a.by)}</span>`:a.on?`<span class="k">On ${esc(a.on)}</span>`:''}<span>${N.emoText(N.marks(esc(a.t || 'Unnamed boost')))}</span>${a.free?`<span class="fi">${'<i></i>'.repeat(a.free)}</span>`:''}</span>`;
  const za = cb.zones.filter(z => z.aspect).map(z => ({t:z.aspect, free:z.free}));
  return `<div class="boardwrap flatwrap"><div class="flatb" aria-label="Who’s in the ${esc(K.w)}">
    ${rows.length ? rows.map(({tm, l}) => `<div class="flt" style="--tc:${tm.col}"><span class="flh"><i></i>${esc(tm.name)}</span><div class="flr">${l.map(t => tokHtml(v, t)).join('')}</div></div>`).join('') : `<p class="muted">Nobody is in it yet.</p>`}
    ${za.length || cb.aspects.length ? `<div class="sasp flsasp">${[...za, ...cb.aspects].map(asp).join('')}</div>` : ''}
  </div>${diceFx(v)}</div>`;
}

/* the newest roll in the fight tumbles across the board on every screen, once, as it arrives.
   Each redraw restarts the animation with a negative delay, so it carries on where it was. */
const FX_MS = N.FX_MS = 2600;
function diceFx(v){
  const g = G(), cb = g.combat, ch = N.fightCh();
  if (cb.state !== 'live') return '';
  const m = g.msgs.findLast(x => x.ch === ch && x.kind === 'roll'), id = m ? m.id : null;
  if (!v._fx) { v._fx = {id, at:0}; return ''; }
  if (id && id !== v._fx.id) v._fx = {id, at:Date.now()};
  const el = Date.now() - v._fx.at;
  if (!id || el > FX_MS) return '';
  const r = m.roll, tot = N.rollTotal(r);
  return `<div class="dicefx" style="--el:-${el}ms" aria-hidden="true"><div class="dice">${r.dice.map(d => `<span class="die ${d>0?'p':d<0?'m':'z'}">${d>0?'+':d<0?'−':'·'}</span>`).join('')}</div>
    <div class="dfx-t"><small>${esc(r.who)} · ${esc(r.skill)} ${esc(r.action.toLowerCase())}</small><b>${sgn(tot)} <span>${ladderWord(tot)}</span></b></div></div>`;
}

/* turn order: one line of faces, the one acting is named and lit gold */
function orderStrip(v, ph){
  const cb = G().combat, ord = N.order(), cur = N.curTok(), outs = cb.tokens.filter(t => t.out);
  if (N.cbKind() === 'challenge') return '';
  const nm = t => N.isMine(t, v.role) ? 'You' : esc(N.tokName(t));
  return `<div class="fight-order" aria-label="Turn order">${ph ? N.testTag(cb) : ''}<span class="ex">${N.cbKind() === 'contest' ? 'Round' : 'Exch.'}<b>${cb.exchange}</b></span>
    ${ord.map((t,i) => `<button type="button" class="ot${t===cur?' now':''}" data-tok="${t.id}" aria-label="${esc(N.tokName(t))}${t===cur?', acting now':''}">${N.av(N.tokObj(t), t===cur ? (ph?40:44) : (ph?28:30))}${t===cur || !ph ? `<span>${nm(t)}</span>` : ''}</button>${i < ord.length-1 ? '<i class="ar"></i>' : ''}`).join('')}
    ${outs.map(t => `<button type="button" class="ot out" data-tok="${t.id}" aria-label="${esc(N.tokName(t))} (taken out)">${N.av(N.tokObj(t), ph?24:26)}</button>`).join('')}
  </div>`;
}

/* GM tools: a rail beside the board on desktop, one button on the board on phones that opens them */
function toolList(v){
  const cb = G().combat, tool = v.ui.cbTool || 'move', k = N.cbKind();
  return [...(N.noBoard() ? [] : [[`data-a="cbTool" data-v="move" aria-pressed="${tool==='move'}"`, 'hand', 'Move'], [`data-a="cbTool" data-v="zone" aria-pressed="${tool==='zone'}"`, 'zone', 'Zones']]),
    [`data-a="sheet" data-v="addFoe"`, 'person-plus', 'Add'], [`data-a="sheet" data-v="cbAspect"`, 'cards', 'Situation aspect'], [`data-a="sheet" data-v="cbBoost"`, 'sparkle', 'Boost'],
    k !== 'challenge' && cb.state === 'live' ? [`data-a="sheet" data-v="cbTeams"`, 'users', 'Teams'] : null, k !== 'challenge' && cb.state === 'live' && cb.phase !== 'notice' ? [`data-a="cbOrderOpen"`, 'list', 'Turn order'] : null,
    cb.state === 'live' ? [`data-a="sheet" data-v="cbEnd"`, 'stop', `End ${N.kw().w}`, 1] : null].filter(Boolean)
    .map(([a, ic, l, end]) => `${end ? '<span class="sep"></span>' : ''}<button type="button" ${a}${end ? ' class="end"' : ''}>${IC(ic)}<span class="lab">${l}</span></button>`).join('');
}
function toolsHtml(v, ph){
  if (!isGM(v)) return '';
  if (ph) return `<div class="fight-tools ph${v.ui.fightTools?' open':''}" role="toolbar" aria-label="GM tools"><button type="button" class="tg" data-a="fightTools" aria-pressed="${!!v.ui.fightTools}" aria-label="${v.ui.fightTools?'Close the GM tools':'GM tools'}">${IC(v.ui.fightTools ? 'x' : 'crown')}<span class="lab">GM tools</span></button>${v.ui.fightTools ? toolList(v) : ''}</div>`;
  return `<div class="fight-tools" role="toolbar" aria-label="GM tools">${toolList(v)}</div>`;
}

/* ---------- the command bar under the board: whose turn it is and what this screen can do now ----------
   tone: turn (gold, you act), alert (ember, you must defend or soak), wait (quiet) */
const pl = n => n > 1 ? 's' : '';
/* how a fighter can soak a hit: a physical stress box big enough, the first free consequence that fits, or taken out.
   Player characters and NPCs get the same choice (Fate: anyone with boxes or consequence slots can absorb shifts) */
function soakBtns(t, p){
  const st = N.tokStress(t);
  const opts = st.v.map((x,i) => (!st.s[i] && x >= p.shifts) ? `<button type="button" class="btn sm" data-a="cbAbsorb" data-k="box" data-i="${i}"><span class="sbox" style="width:20px;height:20px">${x}</span>Stress box</button>` : '').join('');
  const cons = N.tokCons(t).filter(sl => sl.only !== 'Mental' && !sl.v && sl.hi >= p.shifts).slice(0,1).map(sl => `<button type="button" class="btn sm" data-a="cbAbsorb" data-k="${sl.k}">${IC('cards')}${sl.l} consequence</button>`).join('');
  return `${opts}${cons}<button type="button" class="btn sm danger" data-a="cbAbsorb" data-k="out">Taken out</button>`;
}
/* right after Start: everyone's Notice roll, highest first. The GM taps whoever should go first. */
function noticeChips(){
  const cb = G().combat, lead = N.order()[0];
  const ord = cb.ord ? N.order() : cb.tokens.filter(t => !t.out && t.zone).sort((a,b) => (b.init ?? 0) - (a.init ?? 0) || N.tokNotice(b) - N.tokNotice(a));
  return `<div class="nchips" role="group" aria-label="${cb.ord ? 'Turn order' : 'Notice rolls'}">${ord.map((t, i) => `<button type="button" data-a="cbFirst" data-t="${t.id}" aria-pressed="${t === lead}">${N.av(N.tokObj(t), 26)}<span>${esc(N.tokName(t))}</span><b>${cb.ord ? i + 1 : sgn(t.init ?? 0)}</b></button>`).join('')}</div>`;
}
function nowState(v){
  const g = G(), cb = g.combat, gm = isGM(v), cur = N.curTok(), p = cb.pending, me = N.myTok(v), c = N.charOf(v.role), gmN = N.gmName();
  const pa = p && N.tokById(p.att), pd = p && N.tokById(p.def);
  const nextBtn = (lab, primary) => `<button type="button" class="btn${primary?' primary':''}" data-a="cbNext">${lab}${IC('next')}</button>`;
  const K = N.kw(), kind = N.cbKind();
  /* a contest's round is scored when its last turn ends: Next turn says so */
  const lastTurn = kind === 'contest' && N.order().length && (cb.turn % N.order().length) === N.order().length - 1 && Object.keys((cb.rnd || {}).rolls || {}).length;
  if (gm && kind === 'challenge') { const ch = N.chalCount(); return {tone:'turn', eye:'Challenge', title:cb.title || 'The challenge', sub:`${ch.done} of ${ch.all} rolls made${ch.done ? ` · ${ch.ok} succeeded` : ''}. Roll each part below; pick who rolls, the difficulty and the skill.`}; }
  if (gm && kind === 'contest' && cb.won && !cb.phase) { const w = N.ctName(cb.won); return {tone:'turn', eye:'Contest won', title:`${w} won the contest`, sub:'End the contest when you’re ready, or keep going.', acts:`<button type="button" class="btn gold" data-a="sheet" data-v="cbEnd">${IC('flag')}End the contest</button>`, end:nextBtn('Keep going', false)}; }
  if (gm) {
    if (cb.phase === 'notice') return {tone:'turn', eye:`The ${K.w} is on`, title:'Notice roll', sub:`Rolls Notice for everyone in the ${K.w} to see who goes first, or set the order yourself.`, acts:`<button type="button" class="btn gold" data-a="cbNotice">${N.fateDie}Notice roll</button><button type="button" class="btn" data-a="cbOrderOpen">${IC('list')}Set the order by hand</button>`};
    if (cb.phase === 'pick') return {tone:'turn', eye:cb.ord ? 'Turn order' : 'Notice roll', title:'Who goes first?', sub:cb.ord ? 'You set this order. Tap someone to start with them, or change it.' : 'Highest roll goes first. Tap someone else to start with them, or set the whole order.', acts:noticeChips() + `<button type="button" class="btn sm" data-a="cbOrderOpen">${IC('list')}${cb.ord ? 'Change the order' : 'Set the order by hand'}</button>`, cls:'pick', end:`<button type="button" class="btn primary" data-a="cbGo">Start${IC('next')}</button>`};
    if (p && p.stage === 'defend' && pa && pd)
      return {tok:pd, tone:'alert', eye:'Defend', title:`${N.tokName(pa)} attacks ${N.tokName(pd)}`, sub:`${p.skill} for ${sgn(p.total)} ${ladderWord(p.total)}. Roll ${N.tokName(pd)}’s defense.`, acts:defBtn(pd, v)};
    if (p && p.stage === 'style' && pa && pd) {
      const less = Math.max(0, p.dmg - 2);
      return {tok:pa, tone:'alert', eye:'Succeeded with style', title:`${N.tokName(pa)} hits ${N.tokName(pd)} with style`, sub:`Do the full ${p.dmg} shift${pl(p.dmg)}, or ${less} and put a boost on ${N.tokName(pd)}.`,
        acts:`<button type="button" class="btn gold" data-a="cbStyle" data-v="full">${IC('attack')}Full damage · ${p.dmg}</button><button type="button" class="btn" data-a="cbStyle" data-v="boost">${IC('sparkle')}${less} shift${less===1?'':'s'} + boost</button>`};
    }
    const nb = cb.aspects.find(a => a.boost && !a.t);
    if (nb && !(p && p.stage === 'defend'))
      return {tone:'turn', eye:'Name the boost', title:`${nb.by}’s boost${nb.on ? ` on ${nb.on}` : ''}`, sub:'A boost is gone once it’s invoked, or after its owner’s next two attacks or defenses.',
        acts:`<input class="inp" id="bname-${v.id}" data-i="boostName" value="${esc(v.ui.boostName||'')}" placeholder="e.g. Off Balance" style="flex:1;min-width:160px"><button type="button" class="btn gold" data-a="cbBoostName">${IC('check')}Name it</button>`};
    if (p && p.stage === 'absorb' && pd && (pd.kind !== 'pc' || g.chars[pd.ref]))
      return {tok:pd, tone:'alert', eye:'Soak the hit', title:`${N.tokName(pd)} takes ${p.shifts} shift${pl(p.shifts)}`, sub:`Pick how ${N.tokName(pd)} soaks it. An invoke on the defense roll can still lower it.`,
        acts:soakBtns(pd, p) + `<button type="button" class="btn sm ghost" data-a="cbDrop">Settle it by hand</button>`};
    if (cur) return {tok:cur, tone:'turn', eye:cb.acted ? 'You act for · action done' : 'You act for', title:N.tokName(cur),
      acts:cb.acted ? moveBtn(v) + evBtn('btn sm') : kind === 'contest' ? ctBar(v, cur) : actBar(v, cur), end:nextBtn(lastTurn ? `Score round ${cb.exchange}` : 'Next turn', cb.acted)};
    return {tone:'wait', eye:'Waiting', title:'Nobody on the board', sub:'Add someone and place them in a zone.'};
  }
  if (kind === 'challenge') { const ch = N.chalCount(); return {tone:'wait', eye:'Challenge', title:cb.title || 'The challenge', sub:`${ch.done} of ${ch.all} rolls made${ch.done ? ` · ${ch.ok} succeeded` : ''}. ${gmN} rolls for everyone.`}; }
  if (kind === 'contest' && cb.won && !cb.phase) { const w = N.ctName(cb.won, v); return {tone:'turn', eye:'Contest won', title:`${w} won the contest`, sub:`Waiting for ${gmN} to end it.`}; }
  if (cb.phase) return {tone:'wait', eye:`The ${K.w} is on`, title:'Rolling for turn order', sub:`${gmN} ${cb.phase === 'pick' && cb.ord ? 'sets the turn order.' : 'rolls Notice for everyone.'}`};
  if (p && me && p.def === me.id && p.stage === 'defend' && pa)
    return {tok:pa, tone:'alert', eye:'You’re attacked', title:`${N.tokName(pa)} attacks you!`, sub:`${p.skill} for ${sgn(p.total)} ${ladderWord(p.total)}. ${gmN} rolls your defense.`};
  if (p && me && p.def === me.id && p.stage === 'absorb')
    return {tok:me, tone:'alert', eye:'You’re hit', title:`You take ${p.shifts} shift${pl(p.shifts)}`, sub:`${gmN} picks how ${c ? c.short : 'you'} soak${c ? 's' : ''} it.`};
  if (cur && N.isMine(cur, v.role)) return {tok:cur, tone:'turn', eye:'Your turn', title:N.tokName(cur), sub:`${gmN} rolls for you. Say what ${c ? c.short : 'you'} do${c ? 'es' : ''} in the chat.`};
  const pw = p && p.stage === 'defend' && pa && pd ? `${N.tokName(pa)} attacks ${N.tokName(pd)}, ${gmN} rolls the defense.` : p && p.stage === 'style' && pa && pd ? `${N.tokName(pa)} hit ${N.tokName(pd)} with style. ${gmN} picks full damage or a boost.` : p && p.stage === 'absorb' && pd ? `${N.tokName(pd)} is soaking ${p.shifts} shift${pl(p.shifts)}.` : null;
  return {tok:cur, tone:'wait', eye:'Watching', title:cur ? `${N.tokName(cur)}’s turn` : 'Waiting', sub:pw || `${gmN} rolls for everyone. Watch the board.`};
}
const smallStress = t => { const st = N.tokStress(t); return `<span class="nb-st">${st.v.map((x,i) => `<i class="${st.s[i]?'on':''}"></i>`).join('')}</span>`; };
/* a fighter's consequence slots with what is in them. A player character and a named NPC use the slots on their card
   (src says where to write); nameless copies like "Bandit 2" keep their own on the token, starting from the card's */
N.tokConsSrc = t => {
  const trial = N.trialCard(t);
  if (trial) return {o:trial, i:`data-i="tokCon" data-t="${t.id}"`, own:`data-t="${t.id}"`};
  if (t.kind === 'pc') { const c = G().chars[t.ref]; return c ? {o:c, i:`data-i="con" data-c="${c.id}"`, own:`data-c="${c.id}"`} : null; }
  const n = t.type !== 'nameless' && G().npcs.find(x => x.id === t.ref);
  if (n) return {o:n, i:`data-i="npcCon" data-n="${n.id}"`, own:`data-n="${n.id}"`};
  return {o:{skills:t.skills, cons:t.cons || {mild:t.mild || ''}, conSt:t.conSt, conDf:t.conDf}, i:`data-i="tokCon" data-t="${t.id}"`, own:`data-t="${t.id}"`};
};
/* the object that keeps a fighter's consequences and their states (o.conSt): the card, or the nameless token itself */
N.tokConsOwner = t => { const s = N.tokConsSrc(t); return !s ? null : s.own.startsWith('data-t') ? N.trialCard(t) || t : s.o; };
N.tokCons = t => { const s = N.tokConsSrc(t); return s ? N.consSlots(s.o.skills).map(sl => Object.assign({v:(s.o.cons || {})[sl.k] || '', st:N.conSt(s.o, sl.k)}, sl)) : []; };
const smallCons = t => { const cs = N.tokCons(t).filter(x => x.v); return cs.length ? `<small class="cq-ln">${IC('cards')}${cs.map(x => `${esc(x.v)}${x.st && x.st !== 'active' ? ` (${N.conStL(x.st).toLowerCase()})` : ''}`).join(' · ')}</small>` : ''; };
const zoneTag = t => { const z = N.zoneOf(t); return z ? `<span class="nb-zt" style="--zc:${z.col}">${esc(z.name)}</span>` : ''; };
/* the gear ratings in the order cards show them: [key, label, icon] */
N.GEARS = [['gearAtk','Melee weapon','sword'],['gearRng','Ranged weapon','target'],['gearAmmo','Ranged ammo','arrowR'],['gearDef','Armor','shieldU']];
const gearTag = t => N.GEARS.some(([k]) => N.tokGear(t, k)) ? `<span class="nb-gear" title="Gear">${N.GEARS.filter(([k]) => N.tokGear(t, k) || k === 'gearAtk' || k === 'gearDef').map(([k,,ic]) => `${IC(ic)}${sgn(N.tokGear(t, k))}`).join(' ')}</span>` : '';
function myStress(v){
  const c = boardPc(v); if (!c || !c.built) return '';
  return `<div class="mine"><span class="lab">Phys</span>${c.stressV.phys.map((x,i)=>`<span class="sbox${c.stress.phys[i]?' on':''}">${x}</span>`).join('')}${(() => { const f = N.consSlots(c.skills).filter(sl => (c.cons || {})[sl.k]); return f.length ? `<span class="lab">Hurt</span>${f.map(sl => `<span class="cqt" title="${sl.l} consequence, ${N.conStL(N.conSt(c, sl.k)).toLowerCase()}">${esc(c.cons[sl.k])}</span>`).join('')}` : ''; })()}<span class="lab">Fate</span><span class="coins">${N.coinsHtml(c,false)}</span></div>`;
}
function nowBar(v, ph){
  const n = nowState(v), t = n.tok, gm = isGM(v), c = N.charOf(v.role), s = ph ? 42 : 50;
  const who = t ? N.av(N.tokObj(t), s) : `<span class="av" style="--s:${s}px;--c:var(--ink-3)">${IC('eye')}</span>`;
  const line = t && n.tone === 'turn' && !n.sub ? `<span class="ln">${zoneTag(t)}${smallStress(t)}${gearTag(t)}${!gm && c ? `<span class="fp">${N.coinsHtml(c, false)}</span>` : ''}</span>` : `<small>${esc(n.sub || '')}</small>`;
  const eye = (n.tone === 'turn' ? N.STAR : n.tone === 'alert' ? IC('attack') : '') + esc(n.eye);
  return `<div class="nowbar ${n.tone}${n.cls ? ' ' + n.cls : ''}">
    <div class="who">${who}<div class="txt"><span class="eyebrow">${eye}</span><b>${esc(n.title)}</b>${line}</div>${ph && n.end ? `<div class="end">${n.end}</div>` : ''}</div>
    ${n.acts ? `<div class="acts">${n.acts}</div>` : ''}
    ${!ph && n.end ? `<div class="end">${n.end}</div>` : ''}
    ${!gm ? myStress(v) : ''}
  </div>`;
}
/* phones: the last result card and the last roll (open, with its Invoke button) under the board */
function latestHtml(v){
  const g = G(), ch = N.fightCh(), cb = g.combat, start = g.msgs.find(m => (m.kind === 'combat' || m.kind === 'fight') && m.cid === cb.id);
  const ms = g.msgs.filter(m => m.ch === ch && (!start || m.t >= start.t));
  const res = ms.findLast(m => m.kind === 'sys' && m.res && m.res.k === 'clash'), roll = ms.findLast(m => m.kind === 'roll');
  if (!res && !roll) return '';
  const keep = v._lastRoll; if (roll) v._lastRoll = roll.id;
  const rh = roll ? N.rRoll(v, roll) : ''; v._lastRoll = keep;
  return `<div class="fight-latest"><span class="eyebrow">Last in the fight<button type="button" class="lnk" data-a="pane" data-v="chat">Whole chat${IC('right')}</button></span>${res && (!roll || res.t > roll.t) ? N.resCard(res.res, v) + rh : rh + (res ? N.resCard(res.res, v) : '')}</div>`;
}
/* a GM's secret custom event in this fight: it lives in GM notes (players never get it) but shows in the GM's fight log */
/* a roll in GM notes is a secret one, unless the fight itself is in GM notes */
const secretM = m => m.ch === 'gm' && N.fightCh() !== 'gm';
const secretEv = (m, cid) => m.ch === 'gm' && m.kind === 'roll' && !!m.roll.cid && m.roll.cid === cid;
/* GM, phones: everything that happened in this fight as small lines in their own scroll, newest at the bottom */
function feedHtml(v, tail = ''){
  const g = G(), ch = N.fightCh(), cb = g.combat, start = g.msgs.find(m => (m.kind === 'combat' || m.kind === 'fight') && m.cid === cb.id);
  const ms = g.msgs.filter(m => (m.ch === ch || secretEv(m, cb.id)) && (!start || m.t >= start.t));
  const last = ms.findLast(m => m.kind === 'roll'), p = cb.pending;
  const live = m => isGM(v) && (!m.roll || N.rollEditable(v, m)) && (m === last || (p && (m.id === p.msgId || m.id === p.defMsg)));
  /* only the fight: its rolls, results, notices and fight chat. Roleplay talk stays in the roleplay chat */
  const rows = ms.filter(m => (m === start || N.isFightAct(m)) && (!m.fc || m.fc === cb.id)).map(m => feedRow(m, live(m))).filter(Boolean).join('');
  return `<div class="ffeed"><span class="eyebrow">Fight log and chat<button type="button" class="lnk" data-a="pane" data-v="chat">Roleplay${IC('right')}</button>${tail}</span>
    <div class="ff-list scroll" data-sk="ffeed" data-bottom="1">${rows || '<p class="muted">Rolls, results and fight chat show up here.</p>'}</div>${N.fightComposer(v)}</div>`;
}
/* desktop: the actions panel (B). Roleplay shows the chat's rolls and notices outside fights; combat shows this fight's
   rolls, results and notices. They are left out of the chat, so they show here as full cards (the newest roll open, with Invoke) */
function recentHtml(v, mode){
  const g = G(), cb = g.combat, start = mode === 'cb' && g.msgs.find(m => (m.kind === 'combat' || m.kind === 'fight') && m.cid === cb.id);
  const ms = g.msgs.filter(m => (m.ch === v.ui.ch || (mode === 'cb' && secretEv(m, cb.id))) && (mode === 'cb' ? N.isFightAct(m) && (!m.fc || m.fc === cb.id) && (!start || m.t >= start.t) : N.isAction(m) && !N.isFightAct(m))).slice(-60);
  const rows = actRows(v, ms, false, mode !== 'cb');
  return `<div class="ff-list scroll" data-sk="recent-${mode}" data-bottom="1">${rows || `<p class="muted">${mode === 'cb' ? 'Rolls and results in this fight show up here.' : 'Rolls, stress, inventory and other notes from this chat show up here.'}</p>`}</div>`;
}
/* one action as it shows in the side panel or a fight's record: rolls and results as cards, fight chat as small bubbles, the rest as lines */
/* near: roleplay's Recent actions, where tapping a roll or a note takes the chat to what was said around then (nearMsg) */
function actRows(v, ms, past, near){
  ms = ms.map(N.metaRoll);
  const g = G(), cb = g.combat, keep = v._lastRoll; v._lastRoll = past ? null : (ms.findLast(m => m.kind === 'roll') || {}).id;
  const live = m => (m.kind === 'fight' || m.kind === 'combat') && cb.state !== 'off' && m.cid === cb.id;
  const go = m => near ? ` data-a="nearMsg" data-v="${m.id}" title="Show this moment in the chat"` : '';
  const rows = ms.map(m => m.kind === 'roll' ? `<div class="rc-roll${near ? ' near' : ''}" data-mid="${m.id}"${go(m)}><div class="who">${esc(m.roll.who)}${secretM(m) ? '<span class="tag gold">Secret</span>' : ''}${N.timeTag(m.t)}${near ? `<span class="inchat">${IC('chatL')}In chat</span>` : ''}</div>${past ? N.rRoll(v, m).replace(/<button type="button" class="btn sm" data-a="invoke"[\s\S]*?<\/button>/, '').replace(/<button type="button" class="btn sm shbtn"[\s\S]*?<\/button>/, '') : N.rRoll(v, m)}</div>`
    : m.kind === 'sys' && m.res ? N.resCard(m.res, past ? null : v, v).replace('<div class="resm', `<div data-mid="${m.id}" class="resm`)
    : m.fc ? `<div class="fcm${m.by === v.role ? ' mine' : ''}"><b>${esc(N.personObj(m.by).name)}</b><span>${N.emoText(N.marks(esc(m.text)))}</span>${N.timeTag(m.t)}</div>`
    : m.fightEnd ? `<div data-a="sheet" data-v="fightRec" data-c="${m.fightEnd}" title="See what happened" class="go ff end"><span class="ffi">${IC('swords')}</span><span class="fft">${esc(m.text)} <b>See what happened</b></span></div>`
    : live(m) ? feedRow(m, false).replace('<div class="ff', `<div data-a="mode" data-v="cb" title="Open the fight" class="go ff`)
    : near ? feedRow(m, false).replace('<div class="ff', `<div${go(m)} class="go near ff`)
    : feedRow(m, false)).join('');
  v._lastRoll = keep;
  return rows;
}
/* everything that belonged to one fight, from its start card to the note that it ended: rolls, results, notices and its chat */
N.fightMsgs = cid => {
  const g = G(), st = g.msgs.find(m => (m.kind === 'combat' || m.kind === 'fight') && m.cid === cid); if (!st) return [];
  const end = g.msgs.find(m => m.fightEnd === cid);
  return g.msgs.filter(m => (m.ch === st.ch || secretEv(m, cid)) && m.t >= st.t && (!end || m.t <= end.t) && (m === st || (N.isFightAct(m) && (!m.fc || m.fc === cid))));
};
N.fightRecHtml = (v, cid) => `<div class="ff-list fight-rec">${actRows(v, N.fightMsgs(cid), true) || '<p class="muted">Nothing was rolled in this fight.</p>'}</div>`;
N.recentHtml = recentHtml;
function feedRow(m, live){
  const line = (ic, body, cls='', end='') => `<div class="ff${cls}"><span class="ffi">${ic}</span><span class="fft">${body}</span>${end}</div>`;
  if (m.kind === 'roll') {
    const r = m.roll, tot = N.rollTotal(r), dice = r.dice.map(d => `<i class="${d>0?'p':d<0?'m':'z'}">${d>0?'+':d<0?'−':''}</i>`).join('');
    const inv = r.invokes.length ? ` · ${r.invokes.length} invoke${pl(r.invokes.length)}` : '';
    if (r.event) return line(`<span class="ffd">${dice}</span>`, `<b>${esc(r.who)}</b> ${esc(r.skill)} event${N.evText(r) ? `: ${esc(N.evText(r))}` : ''}${r.vs ? ` against ${esc(r.vs.name || r.vs.skill)}` : ''}${secretM(m) ? ' · secret' : ''}${inv}`, ' roll ev',
      `<b class="ffv">${sgn(tot)}${r.opp != null ? `<small> vs ${sgn(r.opp)}</small>` : ''}</b>${live && r.opp != null && G().role === 'gm' ? `<button type="button" class="ffb" data-a="shifts" data-id="${m.id}" title="Add or take away shifts from the result">${IC('swap')}Shifts</button>` : ''}${live && !secretM(m) ? `<button type="button" class="ffb" data-a="invoke" data-id="${m.id}">${IC('cards')}Invoke</button>` : ''}`);
    return line(`<span class="ffd">${dice}</span>`, `<b>${esc(r.who)}</b> ${esc(r.skill)} ${esc(r.action.toLowerCase())}${r.target ? ` ${r.action === 'Defend' ? 'against' : 'on'} ${esc(r.target)}` : ''}${inv}`, ' roll',
      `<b class="ffv">${sgn(tot)}</b>${live && !secretM(m) ? `<button type="button" class="ffb" data-a="invoke" data-id="${m.id}">${IC('cards')}Invoke</button>` : ''}`);
  }
  if (m.kind === 'sys' && m.res && m.res.k === 'clash') return line(IC('swords'), `<b>${esc(m.res.out?.t || '')}</b>${m.res.shift ? ` <span class="gsh">${esc(N.gmName())} ${sgn(m.res.shift)} shift${Math.abs(m.res.shift) === 1 ? '' : 's'}</span>` : ''} ${esc(m.res.after || '')}`, ` res ${m.res.out?.k || ''}`,
    G().role === 'gm' && m.res.rid && N.cbOpen()?.resId === m.res.rid ? `<button type="button" class="ffb" data-a="shifts" data-id="fight" title="Add or take away shifts from this result">${IC('swap')}Shifts</button>` : '');
  if (m.kind === 'sys' && m.res && m.res.k === 'order') return line(IC('clock'), `<b>Turn order${m.res.hand ? ' · set by hand' : ''}</b> ${(m.res.rows || []).map((x, i) => m.res.hand ? `${i + 1}. ${esc(x.n)}` : `${esc(x.n)} ${sgn(x.tot)}`).join(' · ')}`);
  if (m.kind === 'sys' && m.res && m.res.k === 'round') return line(IC('flag'), `<b>Round ${m.res.n}</b> ${esc(m.res.out?.k === 'tie' ? `${m.res.out.t}. ${m.res.after || ''}` : m.res.after || m.res.out?.t || '')} ${(m.res.score || []).map(x => `${esc(x.n)} ${x.p}`).join(' · ')}`, ` res${m.res.out?.k === 'tie' ? ' tie' : ''}`);
  if (m.kind === 'sys') return line(IC('info'), esc(m.text || ''));
  if (m.kind === 'combat' || m.kind === 'fight') return line(IC(N.KIND[m.ck || 'fight'].ic), `<b>The ${N.KIND[m.ck || 'fight'].w} begins</b> ${esc(m.text || '')}`);
  if ((m.kind === 'rp' || m.kind === 'ooc' || m.kind === 'meta') && m.text) {
    const s = m.kind === 'rp' && !N.metaRp(m) ? N.speakerObj(m) : N.msgPerson(m), x = m.text.replace(/[*_]/g, ''), t = x.length > 90 ? x.slice(0, 90) + '…' : x;
    return line(IC('chatL'), `<b>${esc(s.name || '')}</b> ${esc(t)}`, ' talk');
  }
  return '';
}

function moveBtn(v){
  return G().combat.moved ? '' : `<button type="button" class="btn sm" data-a="cbAct" data-v="move" aria-pressed="${v.ui.targeting==='move'}">${IC('boots')}Move</button>`;
}
/* GM only: a roll the four actions don't cover, like mind magic. Built like a roleplay roll, it lands in the fight log */
const evBtn = cls => `<button type="button" class="${cls} ev" data-a="cbAct" data-v="event" title="Custom event: a skill roll like mind magic">${IC('magic')}${cls === 'abtn' ? 'Event' : 'Custom event'}</button>`;
function actBar(v, t){
  const cb = G().combat, inZone = N.targetsOf(t).length, owed = cb.pending;
  const tg = v.ui.targeting;
  return `<div class="actbar">
    <button type="button" class="abtn atk" data-a="cbAct" data-v="attack" aria-pressed="${tg==='attack'}" ${owed?'disabled title="Finish the last attack first"':inZone?'':'disabled title="Nobody to attack"'}>${IC('attack')}Attack</button>
    <button type="button" class="abtn" data-a="cbAct" data-v="advantage">${IC('advantage')}Advantage</button>
    <button type="button" class="abtn" data-a="cbAct" data-v="overcome">${IC('overcome')}Overcome</button>
    <button type="button" class="abtn" data-a="cbAct" data-v="move" aria-pressed="${tg==='move'}" ${cb.moved?'disabled title="Already moved this turn"':''}>${IC('boots')}Move</button>
    ${evBtn('abtn')}
  </div>`;
}
/* a contest turn: the contest roll (an overcome that competes with everyone else's this round), an advantage, a move, an event */
function ctBar(v, t){
  const cb = G().combat, tg = v.ui.targeting, done = ((cb.rnd || {}).rolls || {})[t.id];
  return `<div class="actbar">
    <button type="button" class="abtn atk" data-a="cbAct" data-v="contest" title="Overcome roll that competes with the others this round">${IC('overcome')}${done ? 'Roll again' : 'Contest roll'}</button>
    <button type="button" class="abtn" data-a="cbAct" data-v="advantage">${IC('advantage')}Advantage</button>
    <button type="button" class="abtn" data-a="cbAct" data-v="move" aria-pressed="${tg==='move'}" ${cb.moved?'disabled title="Already moved this turn"':''}>${IC('boots')}Move</button>
    ${evBtn('abtn')}
  </div>`;
}
function gmRow(v){
  return `<div class="gmrow" role="toolbar" aria-label="GM tools">${toolList(v).replace(/<span class="sep"><\/span>/g, '').replace(/<span class="lab">([^<]*)<\/span>/g, '$1')}</div>`;
}
/* the defense skill: [skill, skill value]. Every defense is Athletics (Jake's rule), whatever the attack was.
   Armor doesn't change the roll. */
function defSkill(t, other){ const sk = other || 'Athletics'; return [sk, N.tokSkills(t)[sk] || 0]; }
N.defSkill = defSkill;
/* Athletics stays the default. The GM can also defend with another of the defender's skills (Jake, 2026-11-15). */
const defBtn = (t, v) => { const [sk, x] = defSkill(t);
  const main = `<button type="button" class="btn gold" data-a="cbDefend">${N.fateDie}Defend: ${esc(sk)} ${sgn(x)}</button>`;
  if (!v || !isGM(v)) return main;
  const open = v.ui.defOther != null && String(v.ui.defOther) === String(t.id);
  const others = Object.entries(N.tokSkills(t)).filter(([k, n]) => k !== 'Athletics' && typeof n === 'number').sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  /* All others (Jake's follow-up): the skills at +0 or −1, so the GM can defend with any skill at all */
  const skl = N.tokSkills(t), low = N.MUNDANE.filter(k => k !== 'Athletics' && !((+skl[k] || 0) >= 1)).map(k => [k, +skl[k] || 0]).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const chip = ([k, n]) => `<button type="button" class="cchip" data-a="cbDefend" data-k="${esc(k)}" style="padding:0 11px">${esc(k)} ${sgn(n)}</button>`;
  const pick = open ? `<div class="defpick" role="group" aria-label="Defend with another skill">${others.filter(([, n]) => n >= 1).map(chip).join('')}<button type="button" class="cchip defall" data-a="defAll" aria-pressed="${!!v.ui.defAll}" style="padding:0 11px">All others</button>${v.ui.defAll ? `<div class="defpick deflow">${low.map(chip).join('')}</div>` : ''}</div>` : '';
  return `${main}<button type="button" class="btn" data-a="defOther" data-t="${t.id}" aria-expanded="${open}">Defend with other skill</button>${pick}`; };
N.defBtn = defBtn;
/* the token the GM has to defend or soak for right now (players never roll in a fight) */
N.owedTok = v => {
  const cb = G().combat, p = cb.pending; if (cb.state !== 'live' || !p) return null;
  const d = N.tokById(p.def); if (!d) return null;
  return isGM(v) ? d : null;
};
N.GEAR = [0,1,2,3,4,5,6,7,8,9];
N.gearSelect = (id, attrs, val) => `<select class="inp" id="${id}" ${attrs}>${N.GEAR.map(x => `<option value="${x}" ${(+val||0)===x?'selected':''}>${x?'+'+x:'None'}</option>`).join('')}</select>`;

/* whose fate points a fighter has: the PC's character card or a named NPC's card; nameless foes keep none */
N.tokFpPool = t => {
  const g = G(), trial = N.trialCard(t);
  if (trial) return {o:trial, name:trial.short || trial.name, pc:t.kind === 'pc', trial:true};
  if (t.kind === 'pc') { const c = g.chars[t.ref]; return c ? {o:c, name:c.short, pc:true} : null; }
  if (t.type === 'nameless') return null;
  const n = g.npcs.find(x => x.id === t.ref); return n ? {o:n, name:n.name} : null;
};
/* the card a fighter's stunts and inventory come from: the PC's character card, or the NPC card a token was made from
   (nameless copies too). Built-earlier foes and one-off scene NPCs have none. The GM sees every fighter's;
   a player sees only their own character's (other sheets stay hidden, as on the Character tab). */
N.tokKitSrc = (v, t) => {
  const g = G();
  if (t.kind === 'pc') { const c = g.chars[t.ref]; return c && (isGM(v) || N.isMine(t, v.role)) ? c : null; }
  return isGM(v) ? g.npcs.find(n => n.id === t.ref) || null : null;
};
N.tokKit = (v, t) => {
  const c = N.tokKitSrc(v, t); if (!c) return '';
  const st = (c.stunts || []).filter(x => x && (x[0] || '').trim()), inv = c.inv || [], note = (c.invText || '').trim();
  const fmt = x => N.emoText(N.marks(esc(x)));
  const stHtml = st.length ? st.map(([n, d]) => `<div class="tk-st"><b>${fmt(n)}</b>${d ? `<p>${fmt(d)}</p>` : ''}</div>`).join('') : '<p class="muted tk-none">No stunts.</p>';
  const invHtml = inv.length || note ? `${inv.map(row => { const [n, q, d, ic] = row; return `<div class="tk-it">${N.itemPic(row, 'sm')}<span><b>${fmt(n)}</b>${(cl => cl ? `<span class="icl">${esc(cl)}</span>` : '')(N.rowClass(row))}${d ? `<small>${fmt(d)}</small>` : ''}${N.invGm(v, row)}</span><span class="q">×${q}</span></div>`; }).join('')}${note ? `<p class="tk-note">${fmt(note)}</p>` : ''}` : '<p class="muted tk-none">Nothing carried.</p>';
  return `<div class="tok-kit"><section><h4>Stunts${st.length ? ` <span class="tag">${st.length}</span>` : ''}</h4>${stHtml}</section><section><h4>Inventory${inv.length ? ` <span class="tag">${inv.length}</span>` : ''}</h4>${invHtml}</section></div>`;
};
/* token detail: side panel on desktop, sheet on phone */
N.tokCard = function(v, t){
  const g = G(), gm = isGM(v), o = N.tokObj(t), z = N.zoneOf(t), st = N.tokStress(t);
  const sk = Object.entries(N.tokSkills(t)).sort((a,b)=>b[1]-a[1]).slice(0,5);
  const asp = t.kind === 'pc' ? (() => { const c = g.chars[t.ref] || {aspects:[]}; return [c.hc, c.trouble, ...c.aspects]; })() : (t.aspects || []);
  const sd = N.sideOf(t), role = t.kind === 'pc' ? `Played by ${esc(g.P[g.chars[t.ref]?.player]?.name || 'a former player')}` : sd === 'ally' ? 'Ally' : sd !== 'foe' ? esc(N.teamOf(t).name) : (t.type === 'nameless' ? 'Nameless foe' : 'Foe');
  const crowdRow = N.isCrowd(t) ? `<span>Crowd</span><span class="tk-crowd"><b>${t.crowd} of ${t.crowd0}</b><small>${t.crowd > 1 ? `skills ${sgn(t.crowd - 1)} over one alone` : 'one alone: base skills'}</small>${gm ? `<span class="mini"><button type="button" data-a="tokCrowd" data-t="${t.id}" data-d="-1" aria-label="One fewer in the crowd" ${t.crowd < 1 ? 'disabled' : ''}>−</button><button type="button" data-a="tokCrowd" data-t="${t.id}" data-d="1" aria-label="One more in the crowd" ${t.crowd >= N.CROWD_MAX ? 'disabled' : ''}>+</button></span>` : ''}</span>` : '';
  /* the GM moves anyone to another team (Jake: three-way fights and contests) */
  const teamRow = gm && N.cbKind() !== 'challenge' ? `<span>Team</span><span class="tk-teams">${N.teams().map(tm => `<button type="button" class="tchip" style="--tc:${tm.col}" data-a="tokTeam" data-t="${t.id}" data-v="${tm.id}" aria-pressed="${sd === tm.id}"><i></i>${esc(tm.name)}</button>`).join('')}</span>` : '';
  return `<div class="tokcard">
    <div class="hd">${N.av(o,54)}<span style="flex:1;min-width:0"><b>${esc(N.tokName(t))}${N.isCrowd(t) ? ` <span class="tag ember">×${t.crowd}</span>` : ''}</b><small>${N.isCrowd(t) ? 'Crowd · ' : ''}${role} · ${z?esc(z.name):'Not placed'}${t.out?' · taken out':''}</small></span>${gm?`<button type="button" class="btn sm ghost tok-rm" data-a="sheet" data-v="tokRm" data-c="${t.id}" title="Take ${esc(N.tokName(t))} out of this fight">${IC('trash')}Remove</button>`:''}${v.dev==='desktop'?`<button type="button" class="ibtn sm" data-a="tokClose" aria-label="Close">${IC('x')}</button>`:''}</div>
    ${asp.filter(Boolean).length ? `<div class="icards">${asp.filter(Boolean).map((a,i)=>`<span class="icard" style="--rot:${i%2?.6:-.6}deg"><span>${N.emoText(N.marks(esc(a)))}</span></span>`).join('')}</div>` : ''}
    ${(() => { /* situation aspects the GM pinned on this fighter, and boosts others put on them */
      const on = g.combat.aspects.filter(a => a.onTok === t.id || (a.boost && a.on && a.on === N.tokName(t)));
      return on.length ? `<div class="icards tok-on"><span class="tok-on-l">On them</span>${on.map((a,i)=>`<span class="icard${a.boost?' boost':''}" style="--rot:${i%2?.6:-.6}deg"><span class="k">${a.boost ? `Boost · ${esc(a.by)}` : 'Situation'}</span><span>${N.emoText(N.marks(esc(a.t || 'Unnamed boost')))}</span>${a.free?`<span class="fi">${'<i></i>'.repeat(a.free)}</span>`:''}</span>`).join('')}</div>` : ''; })()}
    ${(() => { /* boosts this fighter holds: their own free invokes */
      const mine = g.combat.aspects.filter(a => a.boost && a.tok === t.id && a.t && a.free);
      return mine.length ? `<div class="icards tok-on"><span class="tok-on-l">Their boosts</span>${mine.map((a,i)=>`<span class="icard boost" style="--rot:${i%2?.6:-.6}deg"><span class="k">Boost${a.on ? ` · on ${esc(a.on)}` : ''}${a.keep ? ' · until used' : a.left != null ? ` · ${a.left > 0 ? `for ${a.left} roll${a.left > 1 ? 's' : ''}` : 'last roll'}` : ''}</span><span>${N.emoText(N.marks(esc(a.t)))}</span><span class="fi"><i></i></span></span>`).join('')}</div>` : ''; })()}
    <div class="kv">${teamRow}${crowdRow}${N.isCrowd(t) ? '<span hidden></span><span hidden>' : '<span>Stress</span><span class="boxes">'}${st.v.map((x,i)=>`<button type="button" class="sbox${st.s[i]?' on':''}" ${gm?`data-a="tokStress" data-t="${t.id}" data-i="${i}"`:'disabled'} aria-pressed="${st.s[i]}">${x}</button>`).join('')}</span>
      ${(() => {
        /* the same pool an invoke spends (N.invokePayer): the PC's character card or the named NPC's card */
        const pool = N.tokFpPool(t); if (!pool || (!gm && t.kind !== 'pc')) return '';
        const o = pool.o, fp = o.fp || 0, n = Math.max(fp, o.refresh || 0);
        return `<span>Fate points</span><span class="coins tok-fp">${Array.from({length:n}, (_,i) => `<span class="coin${i<fp?'':' off'}"></span>`).join('')}<b class="fp-n">${fp}</b>${gm ? `<span class="mini"><button type="button" data-a="tokFp" data-t="${t.id}" data-d="-1" aria-label="Take a fate point from ${esc(pool.name)}" ${fp<1?'disabled':''}>−</button><button type="button" data-a="tokFp" data-t="${t.id}" data-d="1" aria-label="Give ${esc(pool.name)} a fate point" ${fp>=10?'disabled':''}>+</button>${pool.trial ? '' : `<button type="button" class="xf-mini" data-a="xfer" data-v="${pool.pc ? 'c' : 'n'}:${esc(t.ref)}" data-k="fp" aria-label="Transfer fate points from ${esc(pool.name)}" title="Transfer to another character">${IC('swap')}</button>`}</span>` : ''}</span>`;
      })()}
      ${(() => {
        const cs = N.tokCons(t); if (N.isCrowd(t) || (!gm && t.kind !== 'pc' && !cs.some(x => x.v))) return '';
        const src = N.tokConsSrc(t), ed = sl => `<div class="cq-ed"><label><small>${sl.l}${sl.only ? ` · ${sl.only}` : ''}<i>${sl.lo}–${sl.hi}</i></small><input class="inp" id="tcon-${sl.k}-${t.id}-${v.id}" ${src.i} data-k="${sl.k}" value="${esc(sl.v)}" placeholder="Empty"></label>${sl.v ? N.conStEd(src.own, sl, sl.st, src.o) : ''}</div>`;
        return `<span class="kv-w">Consequences</span><span class="kv-w cq-list${gm ? ' ed' : ''}">${cs.map(sl => gm ? ed(sl) : N.cqChip(sl)).join('')}</span>`;
      })()}
      ${(() => { /* players see another character's skill levels only once the GM revealed them (Jake) */
        const shown = gm ? sk : t.kind === 'pc' ? sk.filter(([n]) => N.skSeen(v, n, 'pc:' + t.ref, N.tokName(t))) : [];
        return shown.length ? `<span>Skills</span><span>${shown.map(([n,x])=>`${esc(n)} ${sgn(x)}`).join(' · ')}</span>` : ''; })()}
      ${t.init != null ? `<span>Turn roll</span><span>Notice ${sgn(N.tokNotice(t))}, rolled ${sgn(t.init)} ${ladderWord(t.init)}</span>` : ''}
      ${gm ? `<span>Gear</span><span style="display:flex;gap:8px;flex-wrap:wrap">${N.GEARS.map(([k,l]) => `<label class="field" style="flex:1;min-width:110px"><span>${l}</span>${N.gearSelect(`tg${k}-${t.id}-${v.id}`, `data-i="tokGear" data-k="${k}" data-t="${t.id}" style="min-height:32px;padding:4px 10px"`, N.tokGear(t, k))}</label>`).join('')}</span>` : N.GEARS.some(([k]) => N.tokGear(t, k)) ? `<span>Gear</span><span>${N.GEARS.map(([k,l]) => `${l} ${sgn(N.tokGear(t, k))}`).join(' · ')}</span>` : ''}
    </div>
    ${N.tokKit(v, t)}
    ${gm ? `<div style="display:flex;gap:8px;flex-wrap:wrap">
      ${t.kind==='npc'?`<button type="button" class="btn sm" data-a="voice" data-v="${esc(t.name.replace(/ \d+$/,''))}" data-go="side">${IC('chatL')}Speak as</button><button type="button" class="btn sm" data-a="roll" data-who="tok:${t.id}">${N.fateDie}Roll</button>`:''}
      ${t.zone && !t.out ? `<button type="button" class="btn sm" data-a="sheet" data-v="cbBoost" data-c="${t.id}">${IC('sparkle')}Give a boost</button>` : ''}
      ${G().combat.state==='live' && !t.out && N.cbKind() !== 'challenge' ? `<button type="button" class="btn sm" data-a="tokTurn" data-t="${t.id}">${IC('play')}Give them the turn</button>`:''}
      <button type="button" class="btn sm ${t.out?'':'danger'}" data-a="tokOut" data-t="${t.id}">${t.out?IC('undo')+'Back in':IC('skull')+'Taken out'}</button>
    </div>` : ''}
  </div>`;
};

/* ---------- the whole fight view ---------- */
N.fightView = function(v){
  const g = G(), cb = g.combat, gm = isGM(v), ph = v.dev === 'phone', K = N.kw();
  if (cb.state === 'setup') {
    const top = ph ? `<div class="top ph">${N.meBtn(v)}<h1>${K.W} setup</h1><button type="button" class="btn sm" data-a="pane" data-v="chat">${IC('chatL')}Chat</button></div>` : '';
    return `<section class="fight setup-mode" aria-label="Fight setup">${top}<div class="setup-head">${!ph?`<div><span class="eyebrow" style="color:var(--ember)">${IC('lock').replace('<svg','<svg style="width:12px;height:12px;display:inline;vertical-align:-1px;margin-right:5px"')}${cb.ch === 'gm' ? `GM notes ${K.w} · only you see it` : 'Only you see this until you start'}</span><h1 class="ttl" style="font-size:24px">${esc(cb.title)}</h1></div><span style="flex:1"></span>${gmRow(v)}<button type="button" class="btn sm ghost" data-a="closeFight">${IC('chatL')}Back to chat</button>`:''}</div>${boardHtml(v)}${ph ? `<div class="dock scroll setup-dock" data-sk="setupph"><div style="padding:0 12px">${gmRow(v)}</div>${N.setupPanel(v)}</div>` : ''}</section>`;
  }
  const sel = v.ui.tokSel && N.tokById(v.ui.tokSel);
  if (ph) {
    const board = boardHtml(v);
    return `<section class="fight cmd ph" aria-label="Fight on ${esc(cb.title)}">
      <div class="top ph">${N.meBtn(v)}<div style="flex:1;display:flex;justify-content:center">${N.fightSeg(v)}</div>${N.sideBtn(v)}</div>
      ${orderStrip(v, true)}
      <div class="fight-scroll scroll" data-sk="fightph">${board}${N.kindPanel(v)}${feedHtml(v)}</div>
      ${isGM(v) ? gmBanner(v) : pcMini(v)}
    </section>`;
  }
  return `<section class="fight cmd dt" aria-label="Fight on ${esc(cb.title)}">
    <header class="fight-h"><div class="tt"><span class="eyebrow">${IC(K.ic)}${N.kindEye(cb)}</span><h1 class="ttl">${esc(cb.title)}</h1></div>
      ${orderStrip(v, false)}
      <button type="button" class="btn sm ghost" data-a="closeFight">${IC('chatL')}${gm?'Chat only':'Hide the board'}</button></header>
    <div class="fight-mid">${toolsHtml(v, false)}${boardHtml(v)}</div>
    ${N.cbKind() === 'challenge' ? '' : nowBar(v, false)}${N.kindPanel(v)}
    ${sel ? `<div class="tokpanel glass" data-sk="tokpanel">${N.tokCard(v, sel)}</div>` : ''}
  </section>`;
};
N.kindEye = cb => (N.cbKind(cb) === 'challenge' ? 'Challenge' : `${N.kw(cb).W} · ${N.cbKind(cb) === 'contest' ? 'Round' : 'Exchange'} ${cb.exchange}`) + N.testTag(cb);

/* phones, players: just what matters in a fight, your picture and name, stress, consequences and fate points */
function pcMini(v){
  const c = boardPc(v); if (!c || !c.built) return '';
  const boxes = (k, l) => `<span class="pm-st"><small>${l}</small>${c.stressV[k].map((x,i) => `<span class="sbox${c.stress[k][i]?' on':''}">${x}</span>`).join('')}</span>`;
  const cs = N.consSlots(c.skills).map(sl => Object.assign({v:(c.cons || {})[sl.k] || '', st:N.conSt(c, sl.k)}, sl)), full = cs.filter(x => x.v);
  const marks = `<span class="pm-st"><small>Cons</small>${cs.map(sl => `<span class="cqb${sl.v ? ' on' : ''}" title="${sl.l}${sl.v ? ': ' + esc(sl.v) : ', empty'}">${sl.hi}</span>`).join('')}</span>`;
  return `<div class="pcmini">${N.av(c, 38)}<b>${esc(c.short)}</b>${boxes('phys', 'Phys')}${boxes('ment', 'Mind')}${marks}<span class="coins">${N.coinsHtml(c, false)}</span>${full.length ? `<span class="pm-cq">${full.map(N.cqChip).join('')}</span>` : ''}</div>`;
}
/* phones, GM: a slim banner says what is up now; tapping it pulls up the fight controls */
function gmBanner(v){
  const n = nowState(v), t = n.tok;
  return `<button type="button" class="gmban ${n.tone}" data-a="sheet" data-v="gmFight">${t ? N.av(N.tokObj(t), 32) : `<span class="av" style="--s:32px;--c:var(--ink-3)">${IC('crown')}</span>`}<span class="t"><small>${esc(n.eye)}</small><b>${esc(n.title)}</b></span><span class="go">Controls${IC('caret').replace('<svg', '<svg style="rotate:180deg"')}</span></button>`;
}
/* the controls the banner pulls up: the turn's actions, then the GM tools. Any of them closes the sheet again */
N.gmFightBody = v => `<div class="gmfs">${nowBar(v, true)}${gmRow(v)}</div>`;

/* ---------- desktop combat screen ----------
   players: the battlefield big (C), their card (A), the fight results (B).
   GM: the fight controls big (C), the battlefield (A), the fight results (B). */
N.combatDesk = function(v){
  const g = G(), cb = g.combat, gm = isGM(v), sel = v.ui.tokSel && N.tokById(v.ui.tokSel), K = N.kw();
  const head = `<header class="fight-h"><div class="tt"><span class="eyebrow">${IC(K.ic)}${N.kindEye(cb)}</span><h1 class="ttl">${esc(cb.title)}</h1></div>${gm ? '<span style="flex:1"></span>' : orderStrip(v, false)}${N.modeSeg(v)}</header>`;
  const board = `<div class="fight-mid">${boardHtml(v)}</div>`;
  if (!gm) return N.deskPage(v, `<section class="fight cmd dt" aria-label="${K.W}: ${esc(cb.title)}">${head}${board}${N.cbKind() === 'challenge' ? '' : nowBar(v, false)}${N.kindPanel(v)}${sel ? `<div class="tokpanel glass" data-sk="tokpanel">${N.tokCard(v, sel)}</div>` : ''}</section>`,
    `<div class="rail-a scroll" data-sk="rail">${N.heroQuick(v)}</div>`, 'cb');
  const tix = t => { const s = N.sideOf(t), i = N.teams().findIndex(x => x.id === s); return (s === 'foe' ? 90 : i) * 2 + (t.kind === 'pc' ? 0 : 1); };
  const toks = cb.tokens.filter(t => t.zone).sort((a, b) => tix(a) - tix(b));
  const many = N.teams().length > 2 || cb.tokens.some(t => t.kind === 'pc' && N.sideOf(t) !== 'ally');
  const fighters = toks.map(t => `<button type="button" class="cm-f${t.out ? ' out' : ''}${sel === t ? ' on' : ''}" data-tok="${t.id}">${N.av(N.tokObj(t), 34)}<span class="nm"><b>${esc(N.tokName(t))}</b><small>${t.kind === 'pc' ? 'Player' : N.sideOf(t) === 'ally' ? 'Ally' : N.sideOf(t) === 'foe' ? (N.cbKind() === 'fight' ? 'Foe' : 'Rival') : 'NPC'}${many && N.cbKind() !== 'challenge' && (!['ally','foe'].includes(N.sideOf(t)) || (t.kind === 'pc' && N.sideOf(t) !== 'ally')) ? ` · ${esc(N.teamOf(t).name)}` : ''}${t.out ? ' · taken out' : ''}</small>${smallCons(t)}</span>${zoneTag(t)}${smallStress(t)}</button>`).join('');
  const ctl = `<section class="fight cmd dt cm-gm" aria-label="${K.W} controls">${head}
    <div class="cm-ctl scroll" data-sk="cmctl">
      ${orderStrip(v, false)}
      ${N.cbKind() === 'challenge' ? '' : nowBar(v, false)}${N.kindPanel(v)}
      <div class="cm-cols">
        <section class="gs-sec"><div class="gs-h"><h3>GM tools</h3></div><div class="fight-tools cm-tools">${toolList(v)}</div>
          ${sel ? `<div class="cm-tok">${N.tokCard(v, sel)}</div>` : '<p class="muted cm-hint">Click someone on the battlefield or in the list to see their card here.</p>'}</section>
        <section class="gs-sec"><div class="gs-h"><h3>${N.cbKind() === 'fight' ? 'Fighters' : 'Who’s in it'}</h3></div><div class="cm-fl">${fighters}</div></section>
      </div>
    </div></section>`;
  return N.deskPage(v, ctl, `<div class="rail-a"><section class="fight cmd dt cm-bf" aria-label="Battlefield">${board}</section></div>`, 'cb', 'cm-gmpage');
};

/* ---------- GM setup panel ---------- */
N.setupPanel = function(v){
  const g = G(), cb = g.combat, tray = cb.tokens.filter(t => !t.zone), placed = cb.tokens.filter(t => t.zone);
  const pcs = N.pcsIn(cb.ch);
  const sc = g.scenes[N.fightCh()];
  const bgs = [...(sc && sc.art ? [{src:sc.art, label:sc.title, sub:'Current scene'}] : []), ...(cb.bg && cb.bg.startsWith('fs:') ? [{src:cb.bg, label:'Your picture', sub:'Uploaded'}] : []), ...g.pics.map(p => ({src:p.src, label:'Your picture', sub:'Uploaded'})),
    {src:'img/bf-eastfork.jpg', label:'East Fork Road', sub:'Drinkhold map'}, ...N.ARTLIB.map(a => ({src:a.art, label:a.label, sub:'Picture'}))].filter((x,i,arr) => arr.findIndex(y => y.src === x.src) === i);
  const step = (n, done, title, body) => `<div class="step${done?' done':''}"><span class="n">${done?IC('check'):n}</span><b>${title}</b><div class="c">${body}</div></div>`;
  const zs = v.ui.zoneSel && cb.zones.find(z => z.id === v.ui.zoneSel), K = N.kw(), kind = N.cbKind();
  const tasks = cb.tasks || [], n0 = 5;
  /* contests: how many round wins take it, and whether teams or each person score */
  const goal = cb.goal || 3;
  const scoring = kind === 'contest' ? step(n0 + 1, true, 'Scoring', `<div class="ct-goal"><small>First to</small><div class="seg" role="group" aria-label="Points to win">${[2,3,4,5].map(x => `<button type="button" data-a="ctGoal" data-v="${x}" aria-pressed="${goal === x}">${x}</button>`).join('')}</div></div>
      <div class="seg" role="group" aria-label="Who scores"><button type="button" data-a="ctBy" data-v="team" aria-pressed="${cb.scoreBy !== 'each'}">${IC('users')}Each team</button><button type="button" data-a="ctBy" data-v="each" aria-pressed="${cb.scoreBy === 'each'}">${IC('user')}Each person</button></div>
      <small>Every round the highest contest roll wins: 1 point, 2 if it beats the next best by 3 or more. A tie for the top scores nothing.${cb.scoreBy === 'each' ? '' : ' Each team’s best roll counts.'}</small>`) : '';
  const rolls = kind === 'challenge' ? step(n0 + 1, tasks.length >= 2, 'Rolls in the challenge', `<small>Two or more skill rolls everyone works through together. When each comes up you pick who rolls, the difficulty and passive or not, and can swap the skill.</small>${N.chalSetup(v)}`) : '';
  const flat = N.noBoard();
  const startOk = flat ? cb.tokens.length && (kind !== 'challenge' || tasks.length >= 2) : cb.zones.length && placed.length && (kind !== 'challenge' || tasks.length >= 2);
  const boardTog = kind === 'fight' ? '' : `<button type="button" class="toggle" data-a="cbFlat" aria-pressed="${!flat}">${IC('zone')}<span>Board with zones and figures<small>${flat ? `Off: no zones or figures, just a list of who’s in it. Turn it on if where people stand matters.` : `On: draw zones and place everyone, as in a fight. Turn it off if this ${K.w} doesn’t need it.`}</small></span><span class="sw"></span></button>`;
  return `<div class="setup">
    ${v.dev==='phone' ? `<p class="muted" style="margin:0;font:600 12.5px/1.4 var(--f-ui);display:flex;gap:6px;align-items:center">${IC('lock').replace('<svg','<svg style="width:14px;height:14px;flex:none"')}${cb.ch === 'gm' ? `A GM notes ${K.w}: only you ever see it.` : 'Players see nothing until you press Start.'}</p>` : ''}
    <div class="steps">
      ${cb.ch === 'gm' ? step(1, true, 'Only you', `<small>This ${K.w} stays in GM notes from start to finish. No player is in it and nobody else sees the board, the rolls or the results. Put NPCs on both sides in step 4.</small>`) : step(1, cb.invited.length > 0, 'Players', `<div class="inv-chips">${pcs.map(c => c.built
          ? `<button type="button" data-a="cbInvite" data-v="${c.id}" aria-pressed="${cb.invited.includes(c.id)}">${N.av(c,30)}${esc(c.short)}${cb.invited.includes(c.id)?IC('check'):''}</button>`
          : `<button type="button" disabled style="opacity:.55">${N.av({name:g.P[c.player]?.name||'?',color:c.color},30)}${esc(g.P[c.player]?.name||'?')} · no card</button>`).join('') || '<span class="muted" style="font:600 13px/1.4 var(--f-ui)">Nobody has a seat yet.</span>'}</div>
          <small>${N.noBoard() ? 'They’re in it as soon as they’re picked.' : 'They stand in the first zone you draw.'} You roll for everyone; players watch.</small>`)}
      ${step(2, true, kind === 'fight' ? 'Battlefield' : 'Name and backdrop', `<label class="field"><span class="vh">Name of the ${K.w}</span><input class="inp" id="cbt-${v.id}" data-i="cbTitle" value="${esc(cb.title)}" placeholder="${kind === 'fight' ? 'Where the fight happens' : kind === 'contest' ? 'e.g. Race to the bell tower' : 'e.g. Get the cart over the pass'}"></label>${boardTog}
        <div class="hscroll"><button type="button" class="thumb up" data-a="cbBgUpload" style="width:128px"><span>${IC('upload')}Upload</span></button>${bgs.map(b => `<button type="button" class="thumb${cb.bg===b.src?' on':''}" data-a="cbBg" data-v="${esc(b.src)}" style="width:128px">${N.bgPic(b.src)}<span>${esc(b.label)}<small>${esc(b.sub)}</small></span>${cb.bg===b.src?`<span class="ck">${IC('check')}</span>`:''}</button>`).join('')}</div>${cb.bg ? `<div><button type="button" class="btn sm ghost fr-adj" data-a="picFrame" data-v="fight">${IC('fit')}Adjust framing</button></div>` : ''}`)}
      ${flat ? '' : step(3, cb.zones.length > 0, 'Zones', `<small>${(v.ui.cbTool||'move')==='zone' ? 'Drag on the map to draw a zone. Drag a name to move it, the corner to resize.' : kind === 'fight' ? 'Zones are what matter: people can only attack inside their own zone.' : 'Zones are where everyone stands. One zone is enough.'}</small>
        ${cb.zones.length ? `<div class="zlist">${cb.zones.map(z => `<div class="zi" style="--zc:${z.col}${v.ui.zoneSel===z.id?';box-shadow:inset 0 0 0 1.5px var(--gold)':''}"><i></i><span>${esc(z.name)}${z.aspect?`<small>${esc(z.aspect)}</small>`:''}</span><button type="button" class="ibtn sm" data-a="zoneEdit" data-v="${z.id}" aria-label="Edit ${esc(z.name)}">${IC('pen')}</button></div>`).join('')}</div>` : ''}
        ${zs && v.dev==='desktop' ? zoneForm(v, zs) : ''}
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn sm ${(v.ui.cbTool||'move')==='zone'?'primary':''}" data-a="cbTool" data-v="${(v.ui.cbTool||'move')==='zone'?'move':'zone'}">${IC('zone')}${(v.ui.cbTool||'move')==='zone'?'Done drawing':'Draw zones'}</button>${cb.zones.length?'':`<button type="button" class="btn sm ghost" data-a="cbQuickZones">${IC('sparkle')}Quick: 3 zones</button>`}</div>`)}
      ${step(4, cb.tokens.some(t => t.kind === 'npc'), kind === 'fight' ? 'Enemies and allies' : kind === 'contest' ? 'Rivals and others' : 'NPCs who help (optional)', `${kind !== 'challenge' ? N.teamLine(v) : ''}${N.foeList(false, v)}<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn sm ghost" data-a="npcNew">${IC('plus')}Make a new NPC</button>${kind !== 'challenge' ? `<button type="button" class="btn sm" data-a="crowdNew">${IC('users')}Add a crowd</button>` : ''}</div>${N.figRows ? N.figRows(v) : ''}`)}
      ${flat ? '' : step(5, tray.length === 0 && placed.length > 0, 'Place everyone', `<small>${tray.length ? 'Drag onto a zone, or tap a token and then a zone.' : placed.length ? 'Everyone is on the board. Drag tokens to rearrange.' : (cb.ch === 'gm' ? 'Add NPCs first.' : 'Invite players or add foes first.')}</small>
        <div class="tray" data-tray="1">${tray.length ? tray.map(t => tokHtml(v, t)).join('') : '<span class="empty">Nobody waiting</span>'}</div>`)}
      ${scoring}${rolls}
    </div>
    <div style="display:grid;gap:8px;position:sticky;bottom:0;padding:12px 0 2px;background:linear-gradient(0deg,var(--page-solid) 70%,transparent)">
      <button type="button" class="toggle testtog" data-a="cbTest" aria-pressed="${!!cb.test}">${IC('potion')}<span>Test mode<small>${cb.test ? 'The board and its rolls are temporary. Transfers and changes on campaign cards still count.' : `What happens in this ${K.w} counts.`}</small></span><span class="sw"></span></button>
      <button type="button" class="btn gold lg block" data-a="cbStart" ${startOk ? '' : 'disabled'}>${IC(K.ic)}Start the ${cb.test ? 'test ' : ''}${K.w}</button>
      <button type="button" class="btn sm ghost block" data-a="cbCancelSetup">Cancel this ${K.w}</button>
    </div>
  </div>`;
};
function zoneForm(v, z){
  return `<div class="zform" style="display:grid;gap:8px;padding:10px;border-radius:14px;background:var(--sunk);box-shadow:inset 0 0 0 1px var(--line)">
    <label class="field"><span>Zone name</span><input class="inp" id="zn-${z.id}-${v.id}" data-i="zone" data-k="name" data-z="${z.id}" value="${esc(z.name)}"></label>
    <label class="field"><span>Zone aspect (optional)</span><input class="inp" id="za-${z.id}-${v.id}" data-i="zone" data-k="aspect" data-z="${z.id}" value="${esc(z.aspect||'')}" placeholder="e.g. Slick Wet Planks"></label>
    <div style="display:flex;gap:6px;align-items:center">${N.ZCOL.map(c => `<button type="button" data-a="zoneCol" data-z="${z.id}" data-v="${c}" aria-label="Colour" style="width:26px;height:26px;border-radius:8px;background:${c};box-shadow:${z.col===c?'0 0 0 2px var(--page-solid),0 0 0 4px '+c:'none'}"></button>`).join('')}<span style="flex:1"></span><button type="button" class="btn sm danger" data-a="zoneDel" data-z="${z.id}">${IC('trash')}Delete</button></div>
  </div>`;
}
N.zoneForm = zoneForm;


/* ---------- contests (Jake): competing overcome rolls, one round per exchange, a scoreboard everyone sees ----------
   Every turn the GM rolls the acting character's contest roll (an overcome). When the round's last turn ends the highest roll
   wins it: 1 point, 2 if it beat the next best by 3 or more (with style, as in Fate). A tie for the top scores nothing and the
   GM adds a twist. Scored by team (the best roll on each team counts) or by each person. First to combat.goal wins. */
N.ctKey = t => G().combat.scoreBy === 'each' ? t.id : N.sideOf(t);
N.ctName = (k, v) => { const t = N.tokById(k); if (t) return v && N.isMine(t, v.role) ? 'You' : N.tokName(t); const tm = N.teams().find(x => x.id === k); return tm ? tm.name : 'Someone'; };
/* who is on the scoreboard: every team with someone on the board, or every person */
N.ctKeys = () => {
  const cb = G().combat, toks = cb.tokens.filter(t => t.zone);
  if (cb.scoreBy === 'each') return toks.map(t => t.id);
  const on = new Set(toks.map(N.sideOf)); return N.teams().map(x => x.id).filter(k => on.has(k));
};
/* the best roll on each side so far this round (rolls can still change with invokes until the round is scored) */
N.ctBest = () => {
  const g = G(), cb = g.combat, rolls = (cb.rnd || {}).rolls || {}, best = {};
  for (const [tid, mid] of Object.entries(rolls)) {
    const t = N.tokById(tid), m = g.msgs.find(x => x.id === mid); if (!t || !m) continue;
    const k = N.ctKey(t), tot = N.rollTotal(m.roll);
    if (!best[k] || tot > best[k].tot) best[k] = {k, tot, who:N.tokName(t), sk:m.roll.skill};
  }
  return Object.values(best).sort((a, b) => b.tot - a.tot);
};
N.ctScore = function(){
  if (N.awaitingFightRoll(G().combat)) return false;
  const g = G(), cb = g.combat, rows = N.ctBest(), n = cb.exchange, goal = cb.goal || 3;
  cb.rnd = {rolls:{}}; cb.score = cb.score || {};
  if (!rows.length) return;
  const [a, b] = rows; let out, after, win = null, pts = 0;
  if (b && a.tot === b.tot) { out = {k:'tie', t:'Tie · nobody scores'}; after = `${N.gmName()} adds a twist.`; }
  else {
    pts = b && a.tot - b.tot >= 3 ? 2 : 1; win = a.k; cb.score[win] = (cb.score[win] || 0) + pts;
    out = {k:'win', t:`${pts === 2 ? 'With style' : 'Won'} · +${pts}`};
    after = `${N.ctName(win)} wins the round${pts === 2 ? ' with style' : ''}.` + (cb.score[win] >= goal && !cb.won ? ` ${N.ctName(win)} reaches ${goal} and wins the contest!` : '');
    if (cb.score[win] >= goal && !cb.won) cb.won = win;
  }
  const score = N.ctKeys().map(k => ({n:N.ctName(k), p:cb.score[k] || 0}));
  const res = {k:'round', n, rows:rows.map(x => ({n:N.ctName(x.k), who:x.who, sk:x.sk, tot:x.tot, win:x.k === win})), out, after, score, goal};
  N.push({ch:N.fightCh(), kind:'sys', by:G().role, text:`Round ${n}: ${rows.map(x => `${x.who} ${sgn(x.tot)}`).join(', ')}. ${out.t}.${after ? ' ' + after : ''} Score: ${score.map(x => `${x.n} ${x.p}`).join(', ')}.`, res});
};
/* the scoreboard over the fight log: everyone sees it, the GM can put points on or take them off by hand */
function ctBoard(v){
  const cb = G().combat, gm = isGM(v), goal = cb.goal || 3, best = N.ctBest(), keys = N.ctKeys();
  if (!keys.length) return '';
  const avs = k => { const t = N.tokById(k); return (t ? [t] : cb.tokens.filter(x => x.zone && N.sideOf(x) === k)).slice(0, 4).map(x => N.av(N.tokObj(x), 24)).join(''); };
  const rows = keys.map(k => { const p = cb.score?.[k] || 0, now = best.find(x => x.k === k), tm = N.teams().find(x => x.id === k);
    return `<div class="ct-row${cb.won === k ? ' won' : ''}"${tm ? ` style="--tc:${tm.col}"` : ''}><span class="ct-av">${avs(k)}</span><span class="ct-n"><b>${esc(N.ctName(k, v))}</b>${now ? `<small>This round ${esc(now.who)} ${sgn(now.tot)}</small>` : ''}</span>
      <span class="ct-pips" aria-label="${p} of ${goal}">${Array.from({length:Math.max(goal, p)}, (_, i) => `<i class="${i < p ? 'on' : ''}"></i>`).join('')}</span><b class="ct-p">${p}</b>
      ${gm ? `<span class="mini"><button type="button" data-a="ctPt" data-k="${esc(k)}" data-d="-1" aria-label="Take a point from ${esc(N.ctName(k))}" ${p ? '' : 'disabled'}>−</button><button type="button" data-a="ctPt" data-k="${esc(k)}" data-d="1" aria-label="Give ${esc(N.ctName(k))} a point">+</button></span>` : ''}</div>`; }).join('');
  return `<section class="ctboard" aria-label="Scoreboard"><span class="eyebrow">${IC('flag')}Scoreboard · first to ${goal}${cb.phase ? '' : ` · round ${cb.exchange}`}</span>${rows}</section>`;
}
/* ---------- challenges (Jake): the people in it work together through two or more skill rolls the GM set up ----------
   combat.tasks: [{id, skill, label, msg}]. Each roll is a normal roll: the GM picks who rolls, the difficulty, passive or not,
   a buff or debuff, can swap the skill (a stunt, say), invoke and add shifts afterwards. msg is the newest roll made for it. */
N.chalMsg = k => k.msg ? G().msgs.find(m => m.id === k.msg) || null : null;
N.chalCount = () => { const ts = G().combat.tasks || [], ms = ts.map(N.chalMsg); return {all:ts.length, done:ms.filter(Boolean).length, ok:ms.filter(m => m && ['succ', 'style'].includes((N.outcome(m.roll) || {}).k)).length}; };
N.chalSkills = () => [...new Set([...N.MUNDANE, ...G().combat.tokens.flatMap(t => Object.keys(N.tokSkills(t)))])];
function chalRow(v, k, i, edit){
  const gm = isGM(v), m = N.chalMsg(k), r = m && m.roll, o = r && N.outcome(r);
  const sel = `<select class="inp" id="chs-${k.id}-${v.id}" data-i="chalSkill" data-k="${k.id}" aria-label="Skill for this roll">${N.chalSkills().map(x => `<option ${x === k.skill ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>`;
  const lab = `<input class="inp" id="chl-${k.id}-${v.id}" data-i="chalLabel" data-k="${k.id}" value="${esc(k.label || '')}" placeholder="What it’s for, e.g. Climb the wall" aria-label="What this roll is for">`;
  if (edit) return `<div class="chal-row ed"><span class="n">${i + 1}</span><span class="f">${sel}${lab}</span>${G().combat.state === 'live' ? `<button type="button" class="ibtn sm" data-a="chalDone" aria-label="Done">${IC('check')}</button>` : ''}<button type="button" class="ibtn sm" data-a="chalDel" data-v="${k.id}" aria-label="Remove this roll">${IC('trash')}</button></div>`;
  const swap = r && r.skill !== k.skill ? ` <small class="sw">swapped from ${esc(k.skill)}</small>` : '';
  const res = r ? `<span class="ch-res"><span class="out ${o ? o.k : ''}">${o ? o.t : 'Rolled'}</span><b>${sgn(N.rollTotal(r))}${r.opp != null ? `<small> vs ${sgn(r.opp)}</small>` : ''}</b></span>` : '<span class="ch-res muted">Not rolled yet</span>';
  return `<div class="chal-row${r ? ' done' : ''}${o ? ' ' + o.k : ''}"><span class="n">${r && o && ['succ','style'].includes(o.k) ? IC('check') : i + 1}</span>
    <span class="f"><b>${esc(k.label || k.skill)}</b><small>${esc(r ? r.skill : k.skill)}${swap}${r ? ` · ${esc(r.who)}` : ''}</small></span>${res}
    ${gm ? `<button type="button" class="btn sm${r ? '' : ' gold'}" data-a="chalRoll" data-v="${k.id}">${N.fateDie}${r ? 'Again' : 'Roll'}</button>` : ''}</div>`;
}
function chalHtml(v){
  const cb = G().combat, gm = isGM(v), ts = cb.tasks || [], c = N.chalCount();
  return `<section class="chal" aria-label="Challenge rolls"><span class="eyebrow">${IC('overcome')}Challenge · ${c.done} of ${c.all} rolled${c.done ? ` · ${c.ok} succeeded` : ''}</span>
    ${ts.map((k, i) => chalRow(v, k, i, gm && !k.msg && v.ui.chalEdit === k.id)).join('') || '<p class="muted">No rolls set up.</p>'}
    ${gm ? `<div class="chal-ft"><button type="button" class="btn sm ghost" data-a="chalAdd">${IC('plus')}Add a roll</button><span style="flex:1"></span><button type="button" class="btn sm" data-a="sheet" data-v="cbEnd">${IC('flag')}End the challenge</button></div>` : ''}</section>`;
}
N.chalSetup = v => { const ts = G().combat.tasks || [];
  return `<div class="chal ed">${ts.map((k, i) => chalRow(v, k, i, true)).join('')}<button type="button" class="btn sm ghost" data-a="chalAdd" style="justify-self:start">${IC('plus')}Add a roll</button></div>`; };
N.kindPanel = v => { const k = N.cbKind(); return G().combat.state !== 'live' ? '' : k === 'contest' ? ctBoard(v) : k === 'challenge' ? chalHtml(v) : ''; };
/* the GM sets the turn order by hand (Jake): instead of the Notice roll, or to change it later in the fight.
   Whoever is acting keeps the turn. */
N.cbSetOrder = function(ids){
  const cb = G().combat, live = cb.state === 'live', cur = live && !cb.phase ? N.curTok() : null;
  cb.ord = ids.filter(id => N.tokById(id)); cb.lead = null;
  if (cb.phase === 'notice') { cb.phase = 'pick'; cb.turn = 0; }
  else if (cb.phase === 'pick') cb.turn = 0;
  else if (cur) { const i = N.order().indexOf(cur); if (i >= 0) cb.turn = i; }
  const ord = N.order();
  if (live && ord.length) N.push({ch:cb.ch, kind:'sys', by:'gm', text:`${N.gmName()} sets the turn order: ` + ord.map((t,i) => `${i+1}. ${N.tokName(t)}`).join(', ') + '.', res:{k:'order', hand:true, rows:ord.map(t => ({n:N.tokName(t)}))}});
};
/* ---------- state changes ---------- */
const sys = text => N.push({ch:N.fightCh(), kind:'sys', by:G().role, text, fight:true});
/* NPC cards and the enemies built in the old "Add enemies" form, ready to drop into a fight */
/* While the fight's chat has a scene up, only the NPCs the GM put in that scene (and its one-off NPCs) are listed;
   "Everyone else" opens the rest. No scene up lists every NPC card, as before. */
N.foeList = (place, v) => {
  const g = G(), ch = N.fightCh(), up = !!g.scenes[ch], cast = up ? N.castOf(ch) || [] : [], all = !up || !!(v && v.ui.foeAll);
  /* one button per team: foes first, then the players' side, then any extra teams. A challenge has only the one side */
  const kind = N.cbKind(), cb = g.combat, tn = cb.tn || {};
  const sides = kind === 'challenge' ? [['ally', 'Add', 1]] : [['foe', tn.foe || (kind === 'fight' ? 'Foe' : 'Rival'), 1], ['ally', tn.ally || 'Ally'], ...N.teams().filter(x => x.extra).map(x => [x.id, x.name])];
  const row = (av, name, sub, a, id) => `<div class="zi${sides.length > 2 ? ' many' : ''}" style="padding:5px 5px 5px 6px">${av}<span>${esc(name)}<small style="font-style:normal;font-family:var(--f-ui)">${esc(sub)}</small></span><span class="zi-b">${sides.map(([sd, l, first]) => `<button type="button" class="btn sm${first ? '' : ' ghost'}" data-a="${a}" data-v="${esc(id)}" data-side="${esc(sd)}"${place?' data-place="1"':''} style="--h:30px">${first ? IC('plus') : ''}${esc(l)}</button>`).join('')}</span></div>`;
  const npcRow = n => row(N.av({name:n.name,portrait:n.portrait,color:'var(--c-npc)'},30), n.name, n.type==='nameless'?'Nameless':(N.pcTag(n) || 'Supporting'), 'cbAddNpc', n.id);
  const inScene = g.npcs.filter(n => cast.includes(n.name)), rest = g.npcs.filter(n => !cast.includes(n.name));
  const once = up ? N.extrasOf(ch).map(x => row(N.av({name:x.name,color:'var(--c-npc)'},30), x.name, 'One-off · this scene', 'cbAddOnce', x.id)) : [];
  const foes = g.foes.map((f,i) => row(N.av({name:f.name,color:'var(--c-foe)'},30), f.name, `${f.type==='nameless'?'Nameless':'Supporting'} · built earlier`, 'cbAddFoe', i));
  const list = (up ? [...inScene.map(npcRow), ...once] : []).concat(all ? [...(up ? rest : g.npcs).map(npcRow), ...foes] : []);
  const hid = rest.length + foes.length;
  const more = up && hid ? `<button type="button" class="btn sm ghost morewho" data-a="foeAll" aria-pressed="${all}">${IC(all ? 'minus' : 'users')}${all ? 'Only who’s in the scene' : `Everyone else (${hid})`}</button>` : '';
  const head = up ? `<small class="foe-sc">${IC('flag')}From the scene${g.scenes[ch].title ? `: ${esc(g.scenes[ch].title)}` : ''}</small>` : '';
  const empty = up ? 'Nobody is in this scene yet. Add NPCs in the scene sheet, or open everyone else.' : 'No NPC cards yet.';
  return `${head}${list.length ? `<div class="zlist">${list.join('')}</div>` : `<p class="muted" style="margin:0;font:600 13px/1.4 var(--f-ui)">${empty}</p>`}${more}`;
};
/* the teams in this fight or contest, with how many are on each, and the button to change them (Jake: three-way fights) */
N.teamLine = v => { const cb = G().combat;
  return `<div class="teamline">${N.teams().map(tm => { const n = cb.tokens.filter(t => N.sideOf(t) === tm.id).length; return `<span class="tchip" style="--tc:${tm.col}"><i></i>${esc(tm.name)}<b>${n}</b></span>`; }).join('')}<button type="button" class="btn sm ghost" data-a="sheet" data-v="cbTeams">${IC('users')}Teams</button></div>`; };
/* a one-off scene NPC (name + skills, no card) dropped into the fight */
N.cbAddOnce = function(id, side, zone){
  const g = G(), cb = g.combat, x = N.extrasOf(N.fightCh()).find(e => e.id === id); if (!x) return null;
  const same = cb.tokens.filter(t => t.ref === 'once:' + id).length;
  const t = N.tokFromNpc({id:'once:' + id, name:x.name, type:'supporting', skills:x.skills || {}}, side, same ? `${x.name} ${same + 1}` : null);
  t.zone = zone || null; cb.tokens.push(t); N.cbLateInit(t); return t;
};
N.cbBegin = function(ch, kind){
  ch = ch || 'table'; N.focusFight(ch);
  const g = G(), cb = g.combat = N.freshCombat();
  cb.state = 'setup'; cb.id = N.uid('f'); cb.ch = ch;
  if (kind === 'contest') Object.assign(cb, {kind, goal:3, scoreBy:'team', score:{}, rnd:{rolls:{}}});
  if (kind === 'challenge') Object.assign(cb, {kind, tasks:[{id:N.uid('k'), skill:'Athletics', label:''}, {id:N.uid('k'), skill:'Notice', label:''}]});
  const built = N.pcsIn(cb.ch).filter(c => c.built);
  cb.invited = built.map(c => c.id);
  built.forEach(c => cb.tokens.push(N.tokFromPc(c)));
};
N.cbQuickZones = function(){
  const cb = G().combat;
  [['West bank',3,18,31,48],['The bridge',36,24,24,50],['East bank',62,14,35,58]].forEach(([name,x,y,w,h],i) => cb.zones.push({id:N.uid('z'), name, x, y, w, h, col:N.ZCOL[i], aspect:''}));
  N.cbPlacePcs();
};
/* Jake: a contest or challenge can run without the board (cb.noBoard): no zones to draw and no figures, just who's in it.
   Underneath everyone stands in one zone, so turns, teams and rolls work the same; switching the board back on in setup
   takes that zone away and everyone waits to be placed again */
N.cbFlat = on => {
  const cb = G().combat; if (cb.state !== 'setup' && cb.state !== 'live') return;
  if (on) { cb.noBoard = true; if (!cb.zones.length) cb.zones.push({id:N.uid('z'), name:'Everyone', x:2, y:4, w:96, h:92, col:N.ZCOL[0], aspect:'', flat:true});
    const z = cb.zones[0]; cb.tokens.forEach(t => { if (!t.zone) t.zone = z.id; }); return; }
  delete cb.noBoard; const fz = cb.zones.filter(z => z.flat).map(z => z.id);
  if (fz.length) { cb.zones = cb.zones.filter(z => !z.flat); cb.tokens.forEach(t => { if (fz.includes(t.zone)) t.zone = null; }); }
};
N.noBoard = (cb = G().combat) => !!cb.noBoard && N.cbKind(cb) !== 'fight';
/* the players picked for a fight stand in the first zone as soon as there is one */
N.cbPlacePcs = () => { const cb = G().combat, z = cb.zones[0]; if (z) cb.tokens.forEach(t => { if (t.kind === 'pc' && !t.zone) t.zone = z.id; }); };
N.cbAddNpc = function(nid, side, zone){
  const g = G(), cb = g.combat, n = g.npcs.find(x => x.id === nid); if (!n) return null;
  const same = cb.tokens.filter(t => t.ref === nid).length;
  const t = N.tokFromNpc(n, side, same ? `${n.name} ${same+1}` : null);
  if (same === 1) { const first = cb.tokens.find(x => x.ref === nid); if (first && first.name === n.name) first.name = n.name + ' 1'; }
  /* the picture the GM picked for them in this chat's scene (Jake) */
  t.portrait = N.npcFace(n.name, N.fightCh()) || t.portrait;
  t.zone = zone || null;
  cb.tokens.push(t); N.cbLateInit(t); return t;
};
N.cbAddFoe = function(i, side, zone){
  const g = G(), cb = g.combat, f = g.foes[i]; if (!f) return null;
  const same = cb.tokens.filter(t => t.ref === 'foe:' + f.name).length;
  const t = N.tokFromNpc({id:'foe:' + f.name, name:f.name, type:f.type, skills:f.skills, aspects:f.aspects || [], gearAtk:f.gearAtk, gearDef:f.gearDef, gearRng:f.gearRng, gearAmmo:f.gearAmmo}, side, `${f.name} ${same + 1}`);
  t.zone = zone || null; cb.tokens.push(t); N.cbLateInit(t); return t;
};
/* the GM takes someone out of the fight (a copy added by mistake, say). Only the fight's token goes: an NPC card stays
   on the GM's cards. The turn stays with whoever had it; if it was the removed one's, it passes to the next in line. */
N.cbRemove = function(id){
  if (N.awaitingFightRoll(G().combat)) return null;
  const cb = G().combat, i = cb.tokens.findIndex(t => t.id === id); if (i < 0) return null;
  if (cb.state === 'live') N.curTok();
  const ord = N.order(), n = ord.length, oi = ord.findIndex(t => t.id === id), cur = cb.state === 'live' && n ? cb.turn % n : -1; let wrap = false;
  const t = cb.tokens.splice(i, 1)[0];
  if (cb.lead === id) cb.lead = null;
  if (oi >= 0 && cur >= 0) {
    if (oi < cur) cb.turn = cur - 1;
    else if (oi > cur) cb.turn = cur;
    /* the one acting is removed: the next in the order goes. Only removing the last one ends the exchange (or the contest round,
       which is scored first); removing the first one used to start a new exchange while the rest hadn't acted yet */
    else { cb.acted = false; cb.moved = false; wrap = cur >= n - 1; cb.turn = wrap ? 0 : cur;
      if (wrap && n > 1 && cb.phase !== 'notice' && cb.phase !== 'pick') { if (N.cbKind() === 'contest') N.ctScore(); cb.exchange++; } }
  }
  const p = cb.pending; if (p && (p.att === id || p.def === id)) cb.pending = null;
  const l = cb.last; if (l && (l.att === id || l.def === id)) cb.last = null;
  cb.aspects = cb.aspects.filter(a => !(a.boost && a.tok === id) && a.onTok !== id);
  if (t.kind === 'pc') cb.invited = (cb.invited || []).filter(r => r !== t.ref);
  if (cb.state === 'live') {
    sys(`${N.tokName(t)} is removed from the fight.`);
    const nx = oi === cur && N.curTok(); if (nx && cb.phase !== 'pick') sys(wrap && n > 1 ? `${N.cbKind() === 'contest' ? 'Round' : 'Exchange'} ${cb.exchange} begins. ${N.tokName(nx)}’s turn.` : `${N.tokName(nx)}’s turn.`);
  }
  return t;
};
/* turn order comes from a Notice roll: 4 Fate dice + Notice. The fight starts in the 'notice' phase, the GM
   presses Notice roll ('pick' phase: everyone's result shows and he can choose who goes first), then Start. */
N.rollInit = t => { const dice = N.rollDice(); t.initDice = dice; t.init = dice.reduce((a,b) => a+b, 0) + N.tokNotice(t); return t; };
N.cbStart = function(){
  const g = G(), cb = g.combat;
  const k = N.cbKind();
  if (!cb.title.trim()) cb.title = k === 'fight' ? 'A fight' : k === 'contest' ? 'A contest' : 'A challenge';
  /* a challenge has no turns: the people in it work together, the GM rolls each part when it comes up */
  cb.state = 'live'; cb.phase = k === 'challenge' ? null : 'notice'; cb.lead = null; cb.turn = 0; cb.exchange = 1; cb.joined = []; cb.acted = false; cb.moved = false;
  if (k === 'contest') { cb.score = {}; cb.rnd = {rolls:{}}; cb.won = null; }
  N.push({ch:cb.ch, kind:'combat', by:'gm', cid:cb.id, text:cb.title, bg:cb.bg, ...(k !== 'fight' ? {ck:k} : {}), ...(cb.test ? {test:1} : {})});
  if (cb.test) N.testSnap();
};
N.cbNotice = function(){
  const cb = G().combat; if (cb.state !== 'live' || cb.phase !== 'notice') return;
  cb.tokens.forEach(N.rollInit);
  cb.phase = 'pick'; cb.lead = null; cb.turn = 0;
  const ord = N.order();
  if (ord.length) N.push({ch:cb.ch, kind:'sys', by:'gm', text:'Turn order by Notice roll: ' + ord.map((t,i) => `${i+1}. ${N.tokName(t)} ${sgn(t.init)}`).join(', ') + '.',
    res:{k:'order', rows:ord.map(t => ({n:N.tokName(t), sk:N.tokNotice(t), d:t.initDice, tot:t.init}))}});
};
/* the GM picks who goes first: they lead the turn order for the rest of the fight */
N.cbFirst = id => { const cb = G().combat; if (cb.ord) { cb.ord = [id, ...N.order().map(t => t.id).filter(x => x !== id)]; cb.lead = null; } else cb.lead = id; cb.turn = 0; };
N.cbGo = function(){
  const cb = G().combat; if (cb.phase !== 'pick') return;
  cb.phase = null; cb.turn = 0; cb.acted = false; cb.moved = false;
  const cur = N.curTok(); if (cur) sys(`${N.tokName(cur)} goes first.`);
};
/* someone added once the turn order is rolled rolls Notice right away */
N.cbLateInit = t => { const cb = G().combat; if (cb.noBoard && !t.zone && cb.zones[0]) t.zone = cb.zones[0].id; if (cb.state !== 'live' || cb.phase === 'notice' || t.init != null || N.cbKind() === 'challenge') return; N.rollInit(t); sys(`${N.tokName(t)} rolls Notice for their turn: ${sgn(t.init)} ${ladderWord(t.init)}.`); };
N.awaitingFightRoll = cb => {
  if (cb.state !== 'live') return null;
  const idx = N.actionMessages();
  for (const a of idx.asks.values()) {
    const x = a.roll;
    if (a.ch !== cb.ch || !x.fight || x.cid !== cb.id || x.round !== cb.exchange ||
        a.answerId || idx.accepted.has(a.id) || x.cancelled) continue;
    // An older GM client cleared due without writing a receipt.
    if (x.done && G().msgs.some(m => m.id === x.done && m.kind === 'roll' && !m.roll?.due)) continue;
    return a;
  }
  return null;
};
N.cancelFightRoll = a => {
  a.answerId = a.roll.done = 'cancelled'; a.roll.cancelled = true;
};
N.cbNext = function(){
  if (N.awaitingFightRoll(G().combat)) return false;
  N.curTok();   /* first settle whose turn it is in the order as it is now */
  const cb = G().combat, n = N.order().length, contest = N.cbKind() === 'contest';
  /* the last turn of a contest round ends it: the round is scored before the next one starts */
  if (contest && n && (cb.turn + 1) % n === 0) N.ctScore();
  cb.turn++; if (n && cb.turn % n === 0) { cb.exchange++; cb.turn = 0; }
  cb.acted = false; cb.moved = false;
  /* an attack still waiting on its defense or its soak stays open into the next turn */
  if (n && cb.turn === 0) sys(`${contest ? 'Round' : 'Exchange'} ${cb.exchange} begins.`);
};
N.cbEnd = function(){
  const g = G();
  for (const a of N.actionMessages().asks.values()) if (a.roll.fight && a.roll.cid === g.combat.id && !a.roll.done) {
    N.cancelFightRoll(a);
  }
  if (g.combat.test) return N.testEnd(g.combat);
  /* the end note stays in the roleplay actions; tapping it opens everything that happened in the fight */
  const cb = g.combat, k = N.cbKind(), c = k === 'challenge' && N.chalCount(), sc = k === 'contest' ? N.ctKeys().map(x => `${N.ctName(x)} ${cb.score?.[x] || 0}`).join(', ') : '';
  const txt = k === 'contest' ? `The contest ${cb.title || ''} is over.${cb.won ? ` ${N.ctName(cb.won)} won.` : ''}${sc ? ` Final score: ${sc}.` : ''}`
    : k === 'challenge' ? `The challenge ${cb.title || ''} is over: ${c.ok} of ${c.all} roll${c.all === 1 ? '' : 's'} succeeded.`
    : `The fight on ${cb.title || 'the field'} is over. Stress stays on your cards until the scene ends.`;
  Object.assign(N.sys(txt.replace(/  +/g, ' '), N.fightCh()), {fightEnd:cb.id});
  /* Jake's ammo rule: everyone who took a Shooting action loses 1 ammo from their equipped ammo or thrown weapons */
  const used = [];
  for (const id of cb.shot || []) {
    const t = cb.tokens.find(x => x.id === id); if (!t) continue;
    const o = t.kind === 'pc' ? g.chars[t.ref] : t.type !== 'nameless' && g.npcs.find(n => n.id === t.ref); if (!o || used.includes(o)) continue; used.push(o);
    for (const row of o.inv || []) { const x = N.invX(row); if (x.eq && x.am != null && x.am > 0) { N.invSetX(row, {am:x.am - 1}); N.sys(`${o.short || o.name}’s ${row[0]}: ammo ${x.am - 1} of ${N.AMMO_MAX}.`, o.player ? 'dm-' + o.player : 'gm'); } }
  }
  g.combat = N.freshCombat();
};
/* A test board owns a private copy of just the combat fields. Campaign edits and transfers
   stay on the real cards even if another chat is using the very same fighters. Keep these
   partial cards separate from legacy snapshots, which older GMs restore as whole cards. */
N.testLive = () => Object.values(N.allFights()).filter(cb => cb.test && cb.state === 'live');
const boardFields = ['id','short','name','skills','fp','refresh','cons','conSt','conKind','conDf','afree','sasp','stress','stressV', ...N.TOK_GEAR];
N.trialCard = (t, cb = G().combat) => {
  if (!t || !cb?.test || (cb.state !== 'live' && cb.state !== 'setup') || !cb.tokens.includes(t) || t.type === 'nameless') return null;
  const g = G(), pc = t.kind === 'pc';
  if (g.role !== 'gm') {
    const mine = g.pcTrials?.[cb.id];
    return pc && mine?.id === t.ref ? mine : null;
  }
  const c = pc ? g.chars[t.ref] : g.npcs.find(x => x.id === t.ref);
  if (!c) return null;
  const tests = g.trialBoards = g.trialBoards || {};
  if (!tests[cb.id]?.trial) tests[cb.id] = {trial:true, ch:cb.ch, c:{}, n:{}};
  const cards = tests[cb.id][pc ? 'c' : 'n'];
  if (!cards[c.id]) {
    const o = {cons:{}};
    for (const k of boardFields) if (c[k] != null) o[k] = c[k];
    cards[c.id] = JSON.parse(JSON.stringify(o));
  }
  return cards[c.id];
};
N.testSnap = () => {
  if (G().role !== 'gm') return;
  for (const cb of N.testLive()) for (const t of cb.tokens) N.trialCard(t, cb);
};
const boardPc = v => {
  const c = N.charOf(v.role), trial = c && N.trialCard(N.myTok(v));
  return trial ? {...c, ...trial} : c;
};
/* Older clients marked every message in this chat and in the participants' DMs.
   Require an actual board action even for messages that already have that tag. */
const fromBoard = (m, cb) => {
  const id = m.fc || m.cid || m.roll?.cid || m.roll?.heal?.trial || m.trial;
  if (id) return id === cb.id;
  return m.ch === cb.ch && (m.fight || m.roll?.fight || (m.kind === 'sys' && m.res));
};
N.testOf = m => m && N.testLive().find(cb => fromBoard(m, cb))?.id;
N.trialRoll = m => m?.roll?.heal?.trial || (m?.roll?.fight && (m.tf || N.testOf(m)));
N.rollEditable = (v, m) => {
  if (!m?.roll || m.roll.unused || m.roll.due) return false;
  const trial = N.trialRoll(m);
  return !trial || (isGM(v) && G().combat.test && G().combat.id === trial);
};
N.testEnd = cb => {
  const g = G();
  if (g.trialBoards) delete g.trialBoards[cb.id];
  for (const m of g.msgs.filter(x => fromBoard(x, cb) && (x.tf === cb.id || x.cid === cb.id || x.fc === cb.id))) {
    if (g.rnotes) delete g.rnotes[m.id];
    N.delMsg(m.id);
  }
  const K = N.kw(cb), ch = cb.ch;
  g.combat = N.freshCombat();
  N.sys(`The test ${K.w} ${cb.title || ''} is over. Board changes were discarded.`.replace(/  +/g, ' '), ch);
};
N.testTag = cb => cb && cb.test ? `<span class="testtag">${IC('potion')}Test</span>` : '';

/* ---------- the 3D fight screen (Jack, 2026-12-09: "the new combat method ... should REPLACE the old one. The test mode
   should BE that replacement until I decide to merge it") ----------
   A fight with Test mode on gets its own screen, from setup to the end: the 3D fight area page (fight/?live=1) fills it, and
   the controls lie over it in glass panels. Setup: where (the area kit and its layout), how many zones (the page grows them
   round the furniture, nothing to draw), who's in it and which zone each stands in. Live: the turn order on top, the
   "you act for" dock at the bottom (the same nowBar as the 2D fight, so every step is still there: Notice, who goes first,
   defend, style, boosts, soaking), targets and zones picked by tapping them in 3D or from a list, and the fighter sheet.
   Desktop adds a rail with the fighters and the fight log and chat. The fight itself runs exactly as before: this screen
   sends the page who is in it, their zones, each attack result and whose turn it is (N.f3dState); the page plays them
   with its baked fighters and turn camera and sends taps back. Contests and challenges keep the 2D screens. */
const AREAS = [['forest', 'Wilderness'], ['tavern', 'Tavern'], ['street', 'Streets']];
N.F3D_AREAS = AREAS;
const Z3COL = ['#f2c35a', '#6cb4ff', '#86dd78', '#ee7fb6'];   /* the page's own zone colours, in order */
const hashS = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
N.f3x = (cb = G().combat) => !!cb.test && N.cbKind(cb) === 'fight' && (cb.state === 'setup' || cb.state === 'live');
N.f3dArea = (cb = G().combat) => {
  if (cb.area) return cb.area;
  const sc = G().scenes[N.fightCh()] || {}, t = `${cb.title} ${sc.title || ''} ${(sc.scene && sc.scene.title) || ''} ${cb.bg || ''}`.toLowerCase();
  return /tavern|inn\b|alehouse|pub\b|bar\b|hall/.test(t) ? 'tavern' : /street|city|town|alley|market|square|dock|harbo/.test(t) ? 'street' : 'forest';
};
N.f3dLook = t => {
  const g = G(), o = t.kind === 'pc' ? g.chars[t.ref] || {} : g.npcs.find(n => n.id === t.ref) || t, sk = o.skills || t.skills || {};
  if ((sk.Shooting || 0) > (sk.Fighting || 0)) return 'elf';
  if (/dwarf/i.test(o.race || t.frace || '')) return 'dwarf';
  return ['rogue', 'knight', 'dwarf'][hashS(t.id) % 3];
};
/* zones in a 3D fight: only how many (1 to 4). Kept as ordinary zones so the rules, the log and the 2D screens all still work */
N.f3xZones = n => {
  const cb = G().combat; n = Math.max(1, Math.min(4, n | 0));
  while (cb.zones.length > n) { const z = cb.zones.pop(), to = cb.zones[cb.zones.length - 1]; cb.tokens.forEach(t => { if (t.zone === z.id) t.zone = to.id; }); }
  while (cb.zones.length < n) { const i = cb.zones.length; cb.zones.push({id:N.uid('z'), name:`Zone ${i + 1}`, x:2 + i * 24, y:8, w:22, h:84, col:Z3COL[i], aspect:''}); }
  cb.zones.forEach((z, i) => { z.col = Z3COL[i]; });
  N.cbPlacePcs();
};
/* Test mode switched on in a fight's setup: 3 zones if none yet, never more than the page can grow */
N.f3xPrep = () => { const cb = G().combat; if (N.cbKind(cb) !== 'fight') return; N.f3xZones(cb.zones.length ? Math.min(4, cb.zones.length) : 3); };
N.f3dState = (cb = G().combat) => {
  const zi = t => cb.zones.findIndex(z => z.id === t.zone);
  /* look: the fighter's own figure (js/figauto.js: Jake's 3D figure for the NPC, the player's saved look, or one made from
     the card), or a ready-made fighter for a creature the maker can't make */
  const fighters = cb.tokens.filter(t => zi(t) >= 0).map(t => ({id:t.id, name:N.tokName(t), look:(N.fig3d && N.fig3d(t)) || N.f3dLook(t), team:t.kind === 'pc' || N.sideOf(t) === 'ally' ? 0 : 1, zone:zi(t), out:!!t.out}));
  const O = {hit:'hit', style:'hit', armor:'block', tie:'block'};
  const events = N.fightMsgs(cb.id).filter(m => m.kind === 'sys' && m.res && m.res.k === 'clash' && m.res.anim).map(m => { const a = m.res.anim;
    return {id:m.id, a:a.att, t:a.def, o:O[a.out] || (a.sh ? 'block' : 'dodge'), ranged:!!a.wpn && a.wpn !== 'sword'}; });
  const cur = cb.state === 'live' && !cb.phase ? N.curTok() : null;
  /* an attack rolled and waiting on its defence, its style pick or its soak: the camera holds the two of them (Jack, 2026-12-16) */
  const p = cb.state === 'live' && cb.pending, duel = p && p.att && p.def && p.att !== p.def ? {a:p.att, t:p.def} : null;
  return {type:'norne3d', zones:cb.zones.length, fighters, events, cur:cur ? cur.id : null, duel};
};
const f3dSrc = v => { const cb = G().combat, sc = G().scenes[N.fightCh()], tod = sc && N.todOf(sc.tod) ? sc.tod : '';
  return `fight/?live=1&theme=${N.f3dArea(cb)}&seed=${cb.seed3d ?? hashS(cb.id) % 100000}${tod ? '&tod=' + tod : ''}${v.dev === 'phone' ? '&phone=1' : ''}&${N.gfxQuery(N.GFX_FIGHT)}`; };
const actorOf = v => N.actorTok(v) || (isGM(v) ? N.curTok() : null);
/* who gets a ring in 3D right now: everyone the actor can attack while an attack is being aimed */
const f3dPick = v => { const a = actorOf(v); return v.ui.targeting === 'attack' && a ? G().combat.tokens.filter(t => t !== a && !t.out && t.zone).map(t => t.id) : []; };
const zNum = (z, i) => `<span class="z3" style="--zc:${z.col}">${i + 1}</span>`;
const zOf = t => { const zs = G().combat.zones, i = zs.findIndex(z => z.id === t.zone); return i < 0 ? '' : zNum(zs[i], i); };
const sideL = t => t.kind === 'pc' ? 'Player' : N.sideOf(t) === 'ally' ? 'Ally' : N.sideOf(t) === 'foe' ? 'Foe' : esc(N.teamOf(t).name);

/* the GM tools without the 2D board's Move and Zones */
const f3xTools = v => toolList(v).replace(/<span class="sep"><\/span>/g, '').replace(/<button type="button" data-a="cbTool"[\s\S]*?<\/button>/g, '');
function f3xTop(v){
  const cb = G().combat, ph = v.dev === 'phone', gm = isGM(v), live = cb.state === 'live', K = N.kw(), p = v.ui.f3xPane;
  /* phones show the Test pill in the turn order strip under it */
  const eye = live ? (ph ? N.kindEye({...cb, test:false}) : N.kindEye(cb)) : `${K.W} setup${N.testTag(cb)}`;
  return `<header class="f3x-top glass">
    <button type="button" class="ibtn" data-a="${ph ? 'pane' : 'closeFight'}" data-v="chat" aria-label="Back to the chat">${IC('left')}</button>
    <div class="tt"><span class="eyebrow">${IC(K.ic)}${eye}</span><h1 class="ttl">${esc(cb.title || 'The fight')}</h1></div>
    ${!ph && gm && live ? `<div class="f3x-tools" role="toolbar" aria-label="GM tools">${f3xTools(v)}</div>` : ''}
    ${ph && live ? `<button type="button" class="btn sm" data-a="f3xPane" data-v="log" aria-pressed="${p === 'log'}">${IC('chatL')}Log</button>` : ''}
    ${ph && live && gm ? `<button type="button" class="ibtn" data-a="f3xPane" data-v="tools" aria-pressed="${p === 'tools'}" aria-label="GM tools">${IC(p === 'tools' ? 'x' : 'crown')}</button>` : ''}
  </header>`;
}
/* aiming: the people the actor can attack, or the zones they can move to, in a list (or tap them in 3D) */
function f3xPickDock(v){
  const cb = G().combat, a = actorOf(v), tg = v.ui.targeting; if (!a) return '';
  let rows;
  if (tg === 'attack') {
    const zi = t => cb.zones.findIndex(z => z.id === t.zone), ai = zi(a);
    const ts = cb.tokens.filter(t => t !== a && !t.out && t.zone).sort((x, y) => (zi(x) !== ai) - (zi(y) !== ai) || (N.sideOf(x) === N.sideOf(a)) - (N.sideOf(y) === N.sideOf(a)) || Math.abs(zi(x) - ai) - Math.abs(zi(y) - ai));
    rows = ts.map(t => { const d = Math.abs(zi(t) - ai);
      return `<button type="button" class="f3x-row" data-tok="${t.id}">${N.av(N.tokObj(t), 34)}<span class="nm"><b>${esc(N.tokName(t))}</b><small>${sideL(t)} · ${d ? `${esc(N.zoneOf(t).name)}, ${d} zone${d > 1 ? 's' : ''} away` : 'Same zone'}</small></span>${zOf(t)}</button>`; }).join('');
  } else {
    rows = cb.zones.map((z, i) => z.id === a.zone ? '' : `<button type="button" class="f3x-row" data-zone="${z.id}">${zNum(z, i)}<span class="nm"><b>${esc(z.name)}</b><small>${cb.tokens.filter(t => t.zone === z.id && !t.out).map(t => esc(N.tokName(t))).join(', ') || 'Nobody there'}</small></span></button>`).join('');
  }
  return `<div class="f3x-dock glass pick"><div class="f3x-ph"><span class="eyebrow">${IC(tg === 'attack' ? 'crosshair' : 'boots')}${esc(N.tokName(a))} ${tg === 'attack' ? 'attacks' : 'moves'}</span><b>${tg === 'attack' ? 'Tap who to attack, in 3D or here' : 'Tap the zone to move to'}</b><button type="button" class="btn sm" data-a="cbCancel">Cancel</button></div>
    <div class="f3x-list scroll" data-sk="f3xpick">${rows || '<p class="muted">Nobody to pick.</p>'}</div></div>`;
}
function f3xFighters(v){
  const cb = G().combat, sel = v.ui.tokSel;
  const tix = t => { const s = N.sideOf(t), i = N.teams().findIndex(x => x.id === s); return (s === 'foe' ? 90 : i) * 2 + (t.kind === 'pc' ? 0 : 1); };
  return cb.tokens.filter(t => t.zone).sort((a, b) => tix(a) - tix(b)).map(t => `<button type="button" class="f3x-row${t.out ? ' out' : ''}${sel === t.id ? ' on' : ''}" data-tok="${t.id}">${N.av(N.tokObj(t), 34)}<span class="nm"><b>${esc(N.tokName(t))}</b><small>${sideL(t)}${t.out ? ' · taken out' : ''}</small>${smallCons(t)}</span>${zOf(t)}${smallStress(t)}</button>`).join('');
}
function f3xLive(v){
  const cb = G().combat, ph = v.dev === 'phone', gm = isGM(v), p = v.ui.f3xPane, sel = !ph && v.ui.tokSel && N.tokById(v.ui.tokSel);
  const aim = v.ui.targeting === 'attack' || v.ui.targeting === 'move';
  const dock = aim ? f3xPickDock(v) : `<div class="f3x-dock glass">${nowBar(v, ph)}</div>`;
  const rt = v.ui.f3xRail || 'f';
  const rail = ph ? '' : `<aside class="f3x-rail glass"><div class="seg" role="group" aria-label="Side panel"><button type="button" data-a="f3xRail" data-v="f" aria-pressed="${rt === 'f'}">${IC('users')}Fighters</button><button type="button" data-a="f3xRail" data-v="log" aria-pressed="${rt === 'log'}">${IC('chatL')}Log and chat</button></div>
    ${sel ? `<div class="f3x-card scroll" data-sk="f3xtok">${N.tokCard(v, sel)}</div>` : rt === 'log' ? feedHtml(v) : `<div class="f3x-list scroll" data-sk="f3xf">${f3xFighters(v)}</div>`}</aside>`;
  return `${f3xTop(v)}<div class="f3x-under">${cb.phase === 'notice' ? '' : `<div class="f3x-order glass">${orderStrip(v, ph)}</div>`}${saspHtml()}</div>
    ${ph && p === 'tools' && gm ? `<div class="f3x-pop glass"><div class="gmrow">${f3xTools(v).replace(/<span class="lab">([^<]*)<\/span>/g, '$1')}</div></div>` : ''}
    ${dock}${rail}
    ${ph && p === 'log' ? f3xChat(v) : ''}
    ${diceFx(v)}`;
}
/* phones: the fight log and chat as a small window in the top right over the 3D (Jack, 2026-12-15: it covered the whole
   fight), made bigger or smaller with its corner button, closed with Log or its x */
function f3xChat(v){
  const big = !!v.ui.f3xBig;
  const btns = `<span class="f3x-wb"><button type="button" class="ibtn" data-a="f3xBig" aria-pressed="${big}" aria-label="${big ? 'Smaller chat' : 'Bigger chat'}">${IC(big ? 'shrink' : 'expand')}</button><button type="button" class="ibtn" data-a="f3xPane" data-v="log" aria-label="Close the chat">${IC('x')}</button></span>`;
  return `<div class="f3x-log glass${big ? ' big' : ''}" role="dialog" aria-label="Fight log and chat">${feedHtml(v, btns)}</div>`;
}
function f3xSetup(v){
  const g = G(), cb = g.combat, ph = v.dev === 'phone', K = N.kw(), area = N.f3dArea(cb);
  const step = (n, title, body) => `<div class="f3x-step"><span class="n">${n}</span><div><b>${title}</b>${body}</div></div>`;
  const sc = g.scenes[N.fightCh()], tod = sc && N.todOf(sc.tod);
  const pcs = cb.ch === 'gm' ? [] : N.pcsIn(cb.ch).filter(c => c.built);
  const rows = cb.tokens.map(t => `<div class="f3x-who"><button type="button" class="f3x-av" data-tok="${t.id}" aria-label="${esc(N.tokName(t))}’s card">${N.av(N.tokObj(t), 34)}</button><span class="nm"><b>${esc(N.tokName(t))}</b><small>${sideL(t)}</small></span>
    <span class="f3x-zs" role="group" aria-label="Zone for ${esc(N.tokName(t))}">${cb.zones.map((z, i) => `<button type="button" data-a="f3xPlace" data-t="${t.id}" data-z="${z.id}" aria-pressed="${t.zone === z.id}" style="--zc:${z.col}" aria-label="${esc(z.name)}">${i + 1}</button>`).join('')}</span></div>`).join('');
  const placed = cb.tokens.filter(t => t.zone).length, ok = cb.zones.length && placed;
  return `${f3xTop(v)}<div class="f3x-setup glass${ph ? '' : ' dt'}">${ph ? '<div class="grab"></div>' : ''}
    <div class="f3x-steps scroll" data-sk="f3xsetup">
    ${step(1, 'Where', `<div class="seg" role="group" aria-label="Area">${AREAS.map(([k, l]) => `<button type="button" data-a="cbArea" data-v="${k}" aria-pressed="${area === k}">${l}</button>`).join('')}</div>
      <div class="f3x-r"><button type="button" class="btn sm" data-a="f3xSeed">${IC('sparkle')}Another layout</button>${tod ? `<span class="chip">${IC(tod[2] || 'sun')}${esc(tod[1])} · from the scene</span>` : ''}</div>`)}
    ${step(2, 'Zones', `<div class="f3x-r"><div class="seg f3x-n" role="group" aria-label="How many zones">${[1, 2, 3, 4].map(n => `<button type="button" data-a="f3xZones" data-v="${n}" aria-pressed="${cb.zones.length === n}">${n}</button>`).join('')}</div><small>They grow round the furniture.</small></div>
      <div class="f3x-r">${cb.zones.map((z, i) => `<button type="button" class="chip" data-a="zoneEdit" data-v="${z.id}" title="Rename, add a zone aspect">${zNum(z, i)}${esc(z.name)}${z.aspect ? ` · <i>${esc(z.aspect)}</i>` : ''}</button>`).join('')}</div>`)}
    ${step(3, 'Who’s in it, and where they stand', `${pcs.length ? `<div class="inv-chips">${pcs.map(c => `<button type="button" data-a="cbInvite" data-v="${c.id}" aria-pressed="${cb.invited.includes(c.id)}">${N.av(c, 28)}${esc(c.short)}${cb.invited.includes(c.id) ? IC('check') : ''}</button>`).join('')}</div>` : ''}
      <div class="f3x-whos">${rows || '<p class="muted">Nobody yet.</p>'}</div>
      <div class="f3x-r"><button type="button" class="btn sm" data-a="sheet" data-v="addFoe">${IC('person-plus')}Enemy or ally</button><button type="button" class="btn sm ghost" data-a="npcNew">${IC('plus')}New NPC</button><button type="button" class="btn sm ghost" data-a="crowdNew" data-place="1">${IC('users')}Crowd</button><button type="button" class="btn sm ghost" data-a="sheet" data-v="cbTeams">${IC('users')}Teams</button></div>`)}
    ${step(4, 'Name', `<label class="field"><span class="vh">Name of the ${K.w}</span><input class="inp" id="cbt-${v.id}" data-i="cbTitle" value="${esc(cb.title)}" placeholder="Where the fight happens"></label>`)}
    ${step(5, 'Before you start', `<div class="f3x-r"><button type="button" class="btn sm ghost" data-a="sheet" data-v="cbAspect">${IC('cards')}Situation aspect</button></div>
      <button type="button" class="toggle testtog" data-a="cbTest" aria-pressed="true">${IC('potion')}<span>Test mode<small>Board changes are temporary. Transfers and edits on campaign cards still count.</small></span><span class="sw"></span></button>`)}
    </div>
    <div class="f3x-go"><button type="button" class="btn gold lg block" data-a="cbStart" ${ok ? '' : 'disabled'}>${IC(K.ic)}Start the test ${K.w}</button><button type="button" class="btn sm ghost" data-a="cbCancelSetup">Cancel</button></div>
  </div>
  ${!ph && v.ui.tokSel && N.tokById(v.ui.tokSel) ? `<div class="f3x-tok glass scroll" data-sk="f3xtok">${N.tokCard(v, N.tokById(v.ui.tokSel))}</div>` : ''}`;
}
/* the whole screen. The page's iframe comes first and keeps its id, so setup -> live and every redraw leave it loaded */
N.f3xView = v => {
  const cb = G().combat, ph = v.dev === 'phone', setup = cb.state === 'setup';
  const stage = `<div class="f3x-stage" id="f3xs-${v.id}">${v._sw ? '' : `<iframe id="f3d-${v.id}" class="f3d-if" src="${esc(f3dSrc(v))}" title="3D fight area"></iframe>`}</div>`;
  return `<section class="f3x ${ph ? 'ph' : 'dt'}${setup ? ' setup' : ''}${v.ui.targeting ? ' aim' : ''}" id="f3x-${v.id}" aria-label="${esc(cb.title || 'Fight')}">${stage}${setup ? f3xSetup(v) : f3xLive(v)}</section>`;
};
/* the page says it is ready, then gets the fight now and every time it changes (after each redraw), with this screen's
   rings (pick) and how much of it the glass panels cover (pad) */
const f3dPad = el => { const sec = el.closest('.f3x'); if (!sec) return null; const R = sec.getBoundingClientRect(), r = q => { const e = sec.querySelector(q); return e && e.offsetParent ? e.getBoundingClientRect() : null; };
  const top = r('.f3x-under') || r('.f3x-top'), dock = r('.f3x-dock') || (sec.classList.contains('ph') ? r('.f3x-setup') : null), rail = r('.f3x-rail'), side = sec.classList.contains('ph') ? null : r('.f3x-setup');
  return {t:top ? Math.round(top.bottom - R.top) : 0, b:dock ? Math.round(R.bottom - dock.top) : 0, l:side ? Math.round(side.right - R.left) : 0, r:rail ? Math.round(R.right - rail.left) : 0}; };
/* the GM has picked who to attack and is rolling it: the camera already holds the two of them (the duel) */
const f3dDuel = v => { const r = v && v.ui.sheet === 'roll' && v.ui.roll, a = r && r.action === 'attack' && r.target && N.tokOfKey(r.who); return a && a.id !== r.target ? {a:a.id, t:r.target} : null; };
const f3dPost = (el, v) => { if (!el._ready || !el.contentWindow) return; const st = Object.assign(N.f3dState(), {pick:v ? f3dPick(v) : [], aim:v && v.ui.targeting || '', pad:f3dPad(el)}); if (!st.duel) st.duel = f3dDuel(v);
  const j = JSON.stringify(st); if (el._last === j) return; el._last = j; el.contentWindow.postMessage(st, location.origin); };
const viewOfEl = el => (N.views || []).find(v => v.root && v.root.contains(el));
addEventListener('message', e => {
  if (e.origin !== location.origin || !e.data) return;
  const t = e.data.type; if (t !== 'norne3d-ready' && t !== 'norne3d-tap') return;
  for (const el of document.querySelectorAll('iframe.f3d-if')) if (el.contentWindow === e.source) {
    const v = viewOfEl(el);
    if (t === 'norne3d-ready') { el._ready = true; el._last = null; f3dPost(el, v); continue; }
    if (!v || !N.f3x()) continue;
    const cb = G().combat;
    if (e.data.id && N.tokById(e.data.id) && N.tokClick) N.tokClick(v, e.data.id);
    else if (e.data.zone != null && cb.zones[e.data.zone] && N.zoneClick && (v.ui.targeting === 'move' || v.ui.placing)) N.zoneClick(v, cb.zones[e.data.zone].id);
  }
});
{ const prev = N.onRender; N.onRender = v => { if (prev) prev(v); if (N.f3x()) v.root.querySelectorAll('iframe.f3d-if').forEach(el => f3dPost(el, v)); }; }
addEventListener('resize', () => { if (N.f3x()) (N.views || []).forEach(v => v.root && v.root.querySelectorAll('iframe.f3d-if').forEach(el => f3dPost(el, v))); });

N.cbMove = function(t, zid){
  const z = G().combat.zones.find(x => x.id === zid);
  if (!z || t.zone === zid) return false;
  t.zone = zid;
  if (G().combat.state === 'live') sys(`${N.tokName(t)} moves to ${z.name}.`);
  return true;
};
/* A boost: a very short-lived fight aspect. Its owner (tok) can invoke it once for free; then it is gone.
   The GM names it (t is '' until then). It lasts for its owner's next two attacks or defenses (left counts
   down at the start of each one) and fades if it isn't invoked by then. on = who it was put on. */
N.addBoost = (owner, on, t) => { const b = {id:N.uid('b'), t:t || '', free:1, boost:true, by:N.tokName(owner), tok:owner.id, on:on ? N.tokName(on) : '', left:2}; G().combat.aspects.push(b); return b; };
N.boostTick = t => {
  const cb = G().combat; if (!t) return;
  cb.aspects = cb.aspects.filter(a => {
    if (!a.boost || a.tok !== t.id) return true;
    if (a.keep) return true; /* a GM-made boost that lasts until it's used */
    if ((a.left ?? 2) <= 0) { sys(`${a.by}’s boost${a.t ? ` “${a.t}”` : ''} fades unused.`); return false; }
    a.left = (a.left ?? 2) - 1; return true;
  });
};

/* After both rolls: compare them, post one clear result line, and hit the defender.
   The rolls decide hit, tie or miss. On a hit the attacker's weapon adds its rating to the shifts and the
   defender's armor takes its rating off (never below 0). A tie does no harm (gear doesn't count) and gives the
   attacker a boost on the defender; defending with style (3+) gives the defender one.
   Attacking with style (3+ on the rolls, with damage left after armor) lets the GM pick full damage or 2 less
   plus a boost on the defender (pending.stage 'style', then N.cbStyle).
   Then the GM picks how the defender soaks it: a stress box, a consequence or taken out (pending.stage 'absorb',
   N.cbAbsorb), for player characters and NPCs alike. */
const rollLine = (name, r) => ({n:name, sk:r.skill, b:r.bonus, g:r.gear || 0, ...(r.gearL ? {gl:r.gearL} : {}), ...(r.dist ? {dist:r.dist} : {}), ...(r.mod ? {mod:r.mod} : {}), ...(r.buf ? {buf:r.buf} : {}), ...(r.deb ? {deb:r.deb} : {}), tot:N.rollTotal(r)});
N.cbResolve = function(again){
  const g = G(), cb = g.combat, p = cb.pending; if (!p || !p.defMsg) return;
  const a = N.tokById(p.att), d = N.tokById(p.def), am = g.msgs.find(m => m.id === p.msgId), dm = g.msgs.find(m => m.id === p.defMsg);
  if (!a || !d || !dm) { cb.pending = null; return; }
  /* p.shift: the GM's shifts added to or taken off this result after the rolls (N.cbShift), −6..+6 */
  const an = N.tokName(a), dn = N.tokName(d), dt = N.rollTotal(dm.roll), sh0 = p.total - dt, gs = p.shift || 0, sh = sh0 + gs;
  const gsL = gs ? `Rolls ${sgn(sh0)} · ${N.gmName()} ${sgn(gs)} shift${Math.abs(gs) === 1 ? '' : 's'}` : '';
  let wpn = sh > 0 ? N.atkGear(a, p.skill).hit : 0, wpnL = N.atkGear(a, p.skill).hitL;
  const arm = sh > 0 ? N.tokGear(d, 'gearDef') : 0;
  /* Jake's weapon rules: two dual-wielded weapons both count on a hit with style (3+ on the rolls), and silver adds one shift
     against a vampire or werewolf (a melee weapon on Fighting, the ammo on Shooting; only ever +1, dual-wielding or not) */
  const dual = p.skill === 'Fighting' && sh >= 3 ? N.tokGear(a, 'gearAtk2') : 0;
  const silver = sh > 0 && N.tokGear(a, p.skill === 'Shooting' ? 'silverAmmo' : p.skill === 'Fighting' ? 'silverAtk' : '_') && N.silverFoe(d) ? 1 : 0;
  if (dual) { wpn += dual; wpnL = 'both weapons'; }
  const dmg = Math.max(0, sh + wpn + silver - arm - (p.boosted ? 2 : 0)), fx = p.fx = p.fx || {};
  const boost = (o, on) => { (fx.boosts = fx.boosts || []).push(N.addBoost(o, on).id); };
  let out, after, calc = null, fo;
  if (sh > 0) {
    if (wpn || arm || silver || p.boosted || gs) calc = `${gs ? gsL + ' → hit' : 'Hit'} by ${sh}${wpn ? ` · ${wpnL} +${wpn}` : ''}${silver ? ' · silver +1' : ''}${arm ? ` · armor −${arm}` : ''}${p.boosted ? ' · traded −2 for a boost' : ''} = ${dmg} shift${dmg===1?'':'s'}`;
    const style = sh >= 3 && dmg > 0 && !p.boosted;
    out = {k:'hit', t:dmg ? `Hit${style ? ' with style' : ''} · ${dmg} shift${dmg>1?'s':''}` : 'Hit · armor holds'};
    if (!dmg) { after = `${dn}’s armor takes the whole blow. No harm done.`; N.cbSettled(p); fo = 'armor'; }
    else if (style) { p.stage = 'style'; p.dmg = dmg; after = `${N.gmName()} picks: the full ${dmg} shift${dmg>1?'s':''}, or ${Math.max(0, dmg - 2)} and a boost on ${dn}.`; fo = 'style'; }
    else if (N.isCrowd(d)) { after = N.crowdHit(p, d, dmg); fo = 'hit'; }
    else { p.stage = 'absorb'; p.shifts = dmg; after = `${dn} must soak ${dmg} shift${dmg>1?'s':''}: check a stress box or take a consequence.`; fo = 'hit'; }
  } else if (sh === 0) { out = {k:'tie', t:'Tie'}; after = `No harm done. ${an} gets a boost on ${dn}.`; N.cbSettled(p); boost(a, d); fo = 'tie'; }
  else { out = {k:'miss', t:sh <= -3 ? 'Defended with style' : 'Defended'}; after = `${dn} turns the attack aside${sh <= -3 ? ` and gets a boost on ${an}` : ''}. No harm done.`; N.cbSettled(p); if (sh <= -3) boost(d, a); fo = sh <= -3 ? 'bstyle' : 'block'; }
  /* a crossbow leaves its wielder with the negative Reloading boost after every attack, hit or miss: the defender can invoke it */
  if (p.skill === 'Shooting' && N.tokGear(a, 'reload')) { (fx.boosts = fx.boosts || []).push(N.addBoost(d, a, 'Reloading').id); if (after) after += ` ${an} is Reloading.`; }
  if (gs && sh <= 0) calc = `${gsL} = ${sh ? sgn(sh) : 'a tie'}`;
  const att = am ? rollLine(an, am.roll) : {n:an, sk:p.skill, b:0, g:0, tot:p.total}; att.tot = p.total;
  const title = `${an} attacks ${dn}${again === 'shift' ? `, after ${N.gmName()}’s shifts` : again ? ', after invokes' : ''}`;
  const res = {k:'clash', title, rows:[att, rollLine(dn, dm.roll)], out, after};
  if (calc) res.calc = calc;
  /* only the newest card of an attack offers the GM's shifts button */
  res.rid = p.resId = N.uid('r'); if (gs) res.shift = gs;
  /* what every screen's board plays (js/fx.js): the weapon from the attack skill, the outcome, and the box the hit checked */
  res.anim = {att:a.id, def:d.id, wpn:N.fxWeapon ? N.fxWeapon(p.skill) : 'sword', out:fo, dmg};
  if (fx.box != null) res.anim.box = fx.box;
  /* a defended attack shows a shield block only if the defender carries a shield; otherwise they dodge */
  if ((fo === 'block' || fo === 'bstyle') && N.tokHasShield(d)) res.anim.sh = 1;
  /* the weapon the attacker's figure uses, from their gear */
  const held = N.tokWeapon(a, p.skill); if (held) res.anim.arm = held;
  N.push({ch:N.fightCh(), kind:'sys', by:g.role, text:`${title}: ${sgn(p.total)} against ${sgn(dt)}. ${calc ? calc + '. ' : ''}${out.t}. ${after}`, res});
};
/* does this fighter carry a shield (Jack, 2026-11-11)? An equipped catalog shield, an inventory item from the Shields
   class, or one whose name clearly says shield, buckler, targe or pavise. Anything else, or no card to look at: no. */
const SHIELD_RX = /\b(shields?|bucklers?|targes?|pavises?)\b/i;
N.tokHasShield = t => {
  if (!t) return false;
  if (N.tokGear(t, 'shield')) return true;
  const g = G(), c = t.kind === 'pc' ? g.chars[t.ref] : g.npcs.find(n => n.id === t.ref);
  const rows = [...(c && c.inv || []), ...(t.inv || [])];
  return rows.some(r => r && (SHIELD_RX.test(r[0] || '') || (N.rowItem && N.itemSlot(N.rowItem(r)) === 'shield')));
};
/* what a fighter attacks with, for the figures (Jack, 2026-11-11): {w:<shape>, m:<metal>, wd:<wood>, sp:1 spiked, o:{the off hand's}}, or
   null for the plain sword or bow. Nobody sets it: it is read from the fighter's gear when the attack is rolled.
   In order: a weapon the GM has equipped, else the best-rated one in the inventory, else the first thing in the
   inventory whose name says what it is ("Grandfather's halberd"). Only weapons that fit the attack count: close
   weapons for Fighting (and anything else that plays as a blow), bows, crossbows, slings and thrown ones for Shooting.
   The shape comes from the kind of weapon in the name, the colours from what it is made of. The shapes the figures
   have are in js/armory.js; a kind without a shape of its own borrows the nearest one (a rapier is a sword, a
   halberd a glaive), so a new kind in the catalog still looks sensible until it gets its own. Magic keeps the staff. */
const WPN_SHAPES = [
  /* [shape, where it is used from, what the name says]: the first that fits wins, so the narrow ones come first */
  ['tknife', 'thrown', /\bthrowing (kni(fe|ves)|daggers?|darts?|needles?|spikes?)\b|\bdarts?\b|\bkunai\b/],
  ['tstar', 'thrown', /\bthrowing (stars?|discs?|disks?)\b|\bshurikens?\b|\bchakrams?\b/],
  ['taxe', 'thrown', /\bthrowing (axes?|hatchets?)\b|\btomahawks?\b|\bfranciscas?\b/],
  ['javelin', 'thrown', /\bjavelins?\b|\bthrowing spears?\b|\bpilum\b|\bharpoons?\b/],
  ['crossbow', 'shot', /\bcrossbows?\b|\barbalests?\b/],
  ['longbow', 'shot', /\blong ?bows?\b|\bwar ?bows?\b|\bgreat ?bows?\b/],
  ['shortbow', 'shot', /\bbows?\b/],
  ['sling', 'shot', /\bslings?\b|\bslingshots?\b/],
  ['knuckles', 'melee', /\bknuckles?\b|\bknuckle ?dusters?\b|\bcest(us|i)\b|\bfist/],
  ['greatsword', 'melee', /\bgreat ?swords?\b|\bclaymores?\b|\bzweih[aä]nders?\b|\btwo-?handed swords?\b/],
  ['waraxe', 'melee', /\bwar ?axes?\b|\bgreat ?axes?\b|\btwo-?handed axes?\b|\bpole ?axes?\b|\bbardiches?\b/],
  ['warhammer', 'melee', /\bwar ?hammers?\b|\bmauls?\b|\bsledge ?hammers?\b|\bgreat ?hammers?\b/],
  ['glaive', 'melee', /\bglaives?\b|\bhalberds?\b|\bnaginatas?\b|\bscythes?\b|\bpolearms?\b|\bvoulges?\b/],
  ['staff', 'melee', /\bstaffs?\b|\bstaves\b|\bquarterstaffs?\b/],
  ['spear', 'melee', /\bspears?\b|\bpikes?\b|\blances?\b|\btridents?\b|\bpitchforks?\b/],
  ['dagger', 'melee', /\bdaggers?\b|\bkni(fe|ves)\b|\bdirks?\b|\bstilettos?\b|\bshivs?\b|\bsickles?\b|\bkukris?\b/],
  ['hatchet', 'melee', /\bhatchets?\b|\bhand ?axes?\b/],
  ['battleaxe', 'melee', /\bbattle ?-?axes?\b|\baxes?\b/],
  ['mace', 'melee', /\bmaces?\b|\bmorning ?stars?\b|\bflails?\b|\bhammers?\b/],
  ['club', 'melee', /\bclubs?\b|\bcudgels?\b|\bbatons?\b|\btruncheons?\b|\bbludgeons?\b/],
  ['shortsword', 'melee', /\bshort ?swords?\b|\bgladius\b|\bwakizashis?\b/],
  ['sword', 'melee', /\bswords?\b|\bsab(re|er)s?\b|\brapiers?\b|\bscimitars?\b|\bkatanas?\b|\bfalchions?\b|\bcutlass(es)?\b|\bblades?\b|\bmachetes?\b/]
];
const WPN_METALS = [['dwarven', /\bdwarven\b|\bdwarf/], ['steel', /\bsteel\b/], ['iron', /\biron\b(?!wood)/], ['silver', /\bsilver/], ['obsidian', /\bobsidian\b/], ['meteorite', /\bmeteor/],
  ['dragontooth', /\bdragon('s)? ?(tooth|teeth|fang|bone)/], ['unicorn', /\bunicorn/], ['manticore', /\bman[ti]{1,2}core/], ['brass', /\bbrass\b|\bbronze\b|\bcopper\b|\bgold/], ['stone', /\bstone\b|\bflint\b/]];
const WPN_WOODS = ['oak', 'willow', 'whitewood', 'redwood', 'ironwood', 'kapok', 'bamboo', 'pine', 'palm'];
/* things that only sound like a weapon: what goes with one, not the weapon itself */
const WPN_NOT = /\b(arrows?|bolts?|quarrels?|quivers?|sheaths?|scabbards?|holsters?|polish|whetstones?|oil|strings?|straps?|belts?|cases?|kits?|racks?|handles?|hilts?|shards?|pieces?|broken|toy|paintings?|books?|notes?|letters?|maps?|keys?)\b/i;
const WPN_PAIR = /\b(twin|twinned|paired|pair of|two(?!-? ?hand)|dual|akimbo|matched|matching)\b/i;
N.weaponLook = name => {
  const s = String(name || '').toLowerCase(); if (!s || WPN_NOT.test(s)) return null;
  const sh = WPN_SHAPES.find(x => x[2].test(s)); if (!sh) return null;
  const o = {w:sh[0]}, m = WPN_METALS.find(x => x[1].test(s)), wd = WPN_WOODS.find(x => s.includes(x));
  /* a bow or a sling is wood or leather: what else its name mentions is not what it is made of */
  if (m && !/bow$|^sling$/.test(sh[0]) || m && sh[0] === 'crossbow') o.m = m[0]; if (wd) o.wd = wd; if (/\bspike|\bstudded\b/.test(s)) o.sp = 1;
  return {look:o, cat:sh[1]};
};
N.tokWeapon = (t, skill) => {
  if (!t) return null;
  const kind = N.fxWeapon ? N.fxWeapon(skill) : 'sword'; if (kind === 'bolt') return null;
  const g = G(), c = t.kind === 'pc' ? g.chars[t.ref] : g.npcs.find(n => n.id === t.ref);
  const rows = [...(c && c.inv || []), ...(t.inv || [])];
  let best = null;
  rows.forEach((r, i) => { if (!r || !r[0]) return;
    const it = N.rowItem ? N.rowItem(r) : null; if (it && it.kind && it.kind !== 'weapon') return;
    const f = N.weaponLook(r[0]); if (!f || (kind === 'sword') !== (f.cat === 'melee')) return;
    /* equipped first, then a bow before something thrown, then the better rating, then the higher in the list */
    const score = (N.invX(r).eq ? 1e6 : 0) + (f.cat === 'shot' ? 1e4 : 0) + (it ? 1e3 + 10 * (N.itemRating(it) || 0) : 0) - i * .001;
    if (!best || score > best.score) best = {score, look:f.look, name:String(r[0]), q:+r[1] || 1}; });
  if (!best) return null;
  /* a weapon in each hand: the two the GM equipped to dual-wield, or one item that says it is a pair ("Twin daggers"), */
  const look = best.look;
  if (kind === 'sword') {
    const mel = c && N.eqOf ? N.eqOf(c, 'melee') : [], two = mel[1] && mel[0].dual && mel[1].dual ? mel.slice(0, 2).map(it => N.weaponLook(it.name)) : null;
    if (two && two[0] && two[1] && two[0].cat === 'melee' && two[1].cat === 'melee') return {...two[0].look, o:two[1].look};
    /* or two of a small weapon (daggers, hatchets) carried together */
    if (WPN_PAIR.test(best.name) || best.q >= 2 && /^(dagger|hatchet)$/.test(look.w)) return {...look, o:{...look}};
  }
  return look;
};
/* the GM's pick after an attack with style: the full damage, or 2 less and a boost on the defender */
N.cbStyle = function(choice){
  const cb = G().combat, p = cb.pending; if (!p || p.stage !== 'style') return;
  const a = N.tokById(p.att), d = N.tokById(p.def); if (!a || !d) { cb.pending = null; return; }
  const an = N.tokName(a), dn = N.tokName(d);
  let dmg = p.dmg;
  const fx = p.fx = p.fx || {};
  if (choice === 'boost') { dmg = Math.max(0, dmg - 2); p.boosted = true; (fx.boosts = fx.boosts || []).push(N.addBoost(a, d).id); }
  const how = choice === 'boost' ? `${an} takes 2 off the damage and puts a boost on ${dn}.` : `${an} goes for the full damage.`;
  if (!dmg) { N.cbSettled(p); sys(`${how} No harm done.`); return; }
  if (N.isCrowd(d)) { sys(`${how} ${N.crowdHit(p, d, dmg)}`); return; }
  p.stage = 'absorb'; p.shifts = dmg; sys(`${how} ${dn} must soak ${dmg} shift${dmg>1?'s':''}.`);
};
/* Jake's crowd rule: every unsoaked shift on a crowd is one member killed, and each one lost takes 1 off all its skills.
   Settled at once (no soak step); N.cbUndo puts them back if an invoke or the GM's shifts change the result */
N.crowdHit = function(p, d, dmg){
  const fx = p.fx = p.fx || {}, was = d.crowd | 0, kill = Math.min(was, dmg), left = was - kill, dn = N.tokName(d);
  fx.crowd = {was, out:!!d.out}; d.crowd = left; N.cbSettled(p);
  if (!left) { d.crowd = 0; d.out = true; return `${kill === 1 ? 'The last of' : `All ${kill} of`} ${dn} ${kill === 1 ? 'falls' : 'fall'}. The crowd is taken out.`; }
  return `${kill} of ${dn} ${kill === 1 ? 'falls' : 'fall'}. ${left} left${left > 1 ? `, skills ${sgn(left - 1)} over one alone` : ', down to one alone'}.`;
};
/* An attack is settled once its harm is on the cards. It stays as combat.last until the next attack, so an invoke
   on either of its rolls can still change the outcome: N.cbReresolve takes back what it did (stress box, taken out,
   consequence, boosts, the style pick) and settles it again with the new totals. */
N.cbSettled = p => { const cb = G().combat; cb.pending = null; cb.last = p; };
N.cbUndo = function(p){
  const g = G(), cb = g.combat, fx = p.fx || {}, d = N.tokById(p.def);
  /* fx.box / fx.out: NPC hits settled automatically before NPCs got the soak step */
  if (d && d.kind === 'npc') { if (fx.box != null) d.stress[fx.box] = false; if (fx.out) d.out = false; }
  if (d && fx.crowd) { d.crowd = fx.crowd.was; d.out = fx.crowd.out; }
  const sk = fx.soak || fx.pc;
  if (d && sk) {
    if (sk.k === 'box') { const st = N.tokStress(d); if (st.s[sk.i] != null) st.s[sk.i] = false; }
    else if (sk.k === 'out') d.out = false;
    else { const src = N.tokSrcCons(d); if (src && src[sk.k] === 'Hurt in the fight') src[sk.k] = ''; }
  }
  if (fx.boosts) cb.aspects = cb.aspects.filter(a => !fx.boosts.includes(a.id));
  p.fx = {}; p.boosted = false; delete p.shifts; delete p.dmg; p.stage = 'defend';
};
/* the consequences a fighter's soak writes to: the player's card, a named NPC's card, or a nameless copy's own */
N.tokSrcCons = t => {
  const trial = N.trialCard(t); if (trial) return trial.cons;
  if (t.kind === 'pc') { const c = G().chars[t.ref]; return c ? c.cons : null; }
  const n = t.type !== 'nameless' && G().npcs.find(x => x.id === t.ref);
  if (n) return n.cons = n.cons || {};
  return t.cons = t.cons || {mild:t.mild || ''};
};
/* the GM's soak pick for whoever was hit: k is 'box' (with i), 'out', or a consequence slot key */
N.cbAbsorb = function(k, i){
  const g = G(), cb = g.combat, p = cb.pending; if (!p || p.stage !== 'absorb') return false;
  const t = N.tokById(p.def); if (!t) return false;
  const c = t.kind === 'pc' && g.chars[t.ref]; if (t.kind === 'pc' && !c) return false;
  const nm = c ? c.short : N.tokName(t), sh = `${p.shifts} shift${p.shifts>1?'s':''}`, fx = p.fx = p.fx || {};
  fx.soak = {k, i};
  if (k === 'box') { const st = N.tokStress(t); st.s[i] = true; sys(`${nm} soaks the ${sh} with their ${st.v[i]}-stress box.`); }
  else if (k === 'out') { t.out = true; sys(`${nm} can’t soak the ${sh} and is taken out.`); }
  else { N.tokSrcCons(t)[k] = 'Hurt in the fight'; N.setConSt(N.tokConsOwner(t), k, ''); const sl = N.tokCons(t).find(x => x.k === k); sys(`${nm} soaks the ${sh} with a ${(sl ? sl.l : k).toLowerCase()} consequence. ${N.gmName()} will name it.`); }
  N.cbSettled(p); return true;
};
/* the attack the GM can still change: the one waiting on its soak or style pick, or the last one settled */
N.cbOpen = () => { const cb = G().combat, p = cb.pending; return p && p.defMsg ? p : !p && cb.last ? cb.last : null; };
/* the GM adds shifts to or takes them off the result of the open attack (−6..+6): the rolls stay as rolled, the outcome
   (hit, tie, miss, with style, damage) is worked out again like after an invoke */
N.cbShift = function(n){
  const g = G(), cb = g.combat, q = N.cbOpen(); if (!q) return false;
  n = Math.max(-6, Math.min(6, n | 0)); if (n === (q.shift || 0)) return false;
  if (n) q.shift = n; else delete q.shift;
  /* the defense roll's own card follows: what the attacker gains, the defender loses */
  const dm = g.msgs.find(x => x.id === q.defMsg); if (dm) { if (n) dm.roll.shift = -n; else delete dm.roll.shift; }
  N.cbUndo(q); cb.pending = q; cb.last = null;
  N.cbResolve('shift');
  return true;
};
N.cbReresolve = function(m){
  const g = G(), cb = g.combat, p = cb.pending, l = cb.last;
  let q = null;
  if (p && p.defMsg && (m.id === p.msgId || m.id === p.defMsg)) q = p;
  else if (!p && l && (m.id === l.msgId || m.id === l.defMsg)) q = l;
  if (!q) return;
  /* the defense roll's card shows the attack it faced: keep it in step */
  if (m.id === q.msgId) { q.total = N.rollTotal(m.roll); const dm = g.msgs.find(x => x.id === q.defMsg); if (dm) dm.roll.opp = q.total; }
  N.cbUndo(q); cb.pending = q; cb.last = null;
  N.cbResolve(true);
};
})();
