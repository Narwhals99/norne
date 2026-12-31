/* Norne: sheets (bottom sheets on phones, dialogs on desktop). */
(function(){
const N = window.N, {esc, IC, sgn, ladderWord} = N;
const G = () => N.G;
const isGM = v => v.role === 'gm';
/* Jake: the GM's note on a roll, to remember what it was for. Only the GM sees it, unless they pick players to show it to */
function rnoteFields(v, t, see, ch, ti, sa, o, oi, osa){
  const seats = N.chSeats(ch === 'gm' ? 'table' : ch) || N.seats(), all = seats.length ? seats : N.seats();
  const picks = (l, a, k) => all.length ? `<div class="forwho rnsee">${all.map(st => `<button type="button" data-a="${a}" data-v="${st}"${k ? ` data-k="${k}"` : ''} aria-pressed="${l.includes(st)}">${N.av(N.personObj(st), 28)}${esc(N.personObj(st).name)}</button>`).join('')}</div>` : '';
  const whoLine = l => `<p class="muted rnwho">${l.length ? 'Only the players you picked see it, under the roll.' : 'No one picked: only you see it.'}</p>`;
  /* Jake 2026-12-03: what happens on a tie, a miserable fail or a success with style. Each is its own note, shown to whoever
     the GM picks (or only him). Left empty, it doesn't show on the roll at all */
  const outs = o ? `<div class="rnouts"><h4>What happens on…<small>Optional. Empty ones don’t show on the roll.</small></h4>${N.RN_OUT.map(([k, l, ph]) => { const x = o[k] || {t:'', see:[]};
    return `<div class="rnout${(x.t || '').trim() ? ' set' : ''}"><label class="field"><span>${IC(k === 'mf' ? 'warn' : k === 'sws' ? 'star' : 'swap')}${l}</span><textarea class="inp" id="${oi}-${k}-${v.id}" data-i="${oi}" data-k="${k}" rows="2" placeholder="${ph}">${esc(x.t || '')}</textarea></label>
      ${(x.t || '').trim() && all.length ? `<div class="rnout-see"><small>Show to</small>${picks(x.see || [], osa, k)}</div>` : ''}</div>`; }).join('')}</div>` : '';
  return `<div class="rnbox"><label class="field"><span>${IC('lock')}GM note (optional)</span><textarea class="inp" id="${ti}-${v.id}" data-i="${ti}" rows="2" placeholder="e.g. Checking if the guard spots the forged seal">${esc(t)}</textarea></label>
    ${all.length ? `<h4>Show the note to</h4>${picks(see, sa)}${whoLine(see)}` : ''}${outs}</div>`;
}
N.rnoteFields = rnoteFields;
/* editing a scene can copy it, as it stands in the window, to another roleplay chat (Jake): a party, group or solo chat */
/* what is set up in a chat that copying its scene brings along */
const sdKit = ch => { const f = N.fightIn(ch), sh = N.shopOf(ch), out = [];
  if (f && f.state !== 'off') out.push(`the ${N.kw(f).w}${f.title ? ` “${esc(f.title)}”` : ''} (ready to start)`);
  if (sh) out.push(`the store${sh.name ? ` “${esc(sh.name)}”` : ''}${sh.state === 'open' ? ' (open)' : ''}`);
  if (N.craftOf(ch)) out.push('the crafting setup');
  return out; };
/* Jake: scene drafts, built ahead of time and started later in any chat. A fold at the top of the scene window lists them */
function sdDraftsHtml(d){
  const L = G().sdrafts || [], cur = d.draft && L.find(x => x.id === d.draft);
  const from = cur ? `<div class="sddraft-on">${IC('scroll')}<span><b>From the draft “${esc(cur.title)}”</b><small>Pick who it’s for below, then start it. Update draft saves changes back to the draft. The draft stays until you delete it.</small></span><span class="sddraft-btns"><button type="button" class="btn sm ghost" data-a="sdDraftNew">Start blank</button><button type="button" class="btn sm ghost sddel" data-a="sdDraftDel" data-v="${esc(cur.id)}" aria-label="Delete the draft ${esc(cur.title)}" title="Delete this draft">${IC('trash')}<span class="only-dt">Delete draft</span></button></span></div>` : '';
  if (!L.length) return from;
  const open = !!d.drafts || (!cur && !d.touched && !G().scenes[d.ch]);
  const row = x => { const n = (x.cast || []).length + (x.extras || []).length, a = (x.aspects || []).length, bits = [x.where, a ? `${a} aspect${a === 1 ? '' : 's'}` : '', n ? `${n} NPC${n === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ');
    return `<div class="sddraft${d.draft === x.id ? ' on' : ''}"><i class="fpic" style="${x.place || x.art ? N.sceneArt(x) : ''};${x.place ? 'background-size:420% auto' : ''}">${x.art || x.place ? N.scenePic(x) : IC('image')}</i><span><b>${esc(x.title)}</b><small>${esc(bits || 'No picture or aspects yet')}${x.art || x.place ? '' : ' · needs a picture'}</small></span>
      <button type="button" class="btn sm${d.draft === x.id ? '' : ' primary'}" data-a="sdDraftLoad" data-v="${esc(x.id)}" ${d.draft === x.id ? 'disabled' : ''}>${d.draft === x.id ? 'Loaded' : 'Use'}</button><button type="button" class="btn sm ghost sddel" data-a="sdDraftDel" data-v="${esc(x.id)}" aria-label="Delete the draft ${esc(x.title)}" title="Delete this draft">${IC('trash')}<span class="only-dt">Delete</span></button></div>`; };
  return `${from}<div class="sddrafts"><button type="button" class="sddrafts-h" data-a="sdDrafts" aria-expanded="${open}">${IC('scroll')}<span><b>Scene drafts · ${L.length}</b><small>Scenes you built ahead of time. Use one, pick the chat, start it.</small></span>${IC(open ? 'caret' : 'right')}</button>
    ${open ? `<div class="sddraft-list">${L.map(row).join('')}</div>` : ''}</div>`;
}
function sdCopyHtml(d, forwho){
  const to = forwho.filter(c => c !== d.ch && !N.metaOnly(c));
  if (!to.length) return '';
  const name = c => c.startsWith('grp-') ? `<span class="cic">${IC('whisper')}</span>${esc(N.chName(c, 'gm'))}` : N.av(N.personObj(c.slice(3)), 28) + esc(N.chName(c, 'gm'));
  return `<div class="sdcopy"><button type="button" class="btn" data-a="sdCopyOpen" aria-expanded="${!!d.copy}">${IC('plus')}Copy to other roleplay chat</button>
    ${d.copy ? `<p class="muted" style="margin:8px 0;font:600 12.5px/1.4 var(--f-ui)">Starts this same scene (picture, place, aspects, NPCs and one-offs, as set here) in the chat you pick. This chat's scene stays as it is.${(k => k.length ? ` It also copies ${k.join(', ')}, with the players of the chat you pick.` : '')(sdKit(d.ch))}</p>
    <div class="forwho">${to.map(c => `<button type="button" data-a="sdCopy" data-v="${c}">${name(c)}</button>`).join('')}</div>` : ''}</div>`;
}
const sheet = (title, body, foot, o={}) => `<div class="sheet${o.wide?' wide':''}${o.cls?' '+o.cls:''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
  <div class="sh-h">${o.lead||''}<h2 class="ttl">${title}</h2><button type="button" class="ibtn" data-a="closeSheet" aria-label="Close">${IC('x')}</button></div>
  <div class="sh-b scroll" data-sk="sheet">${body}</div>${foot ? `<div class="sh-f">${foot}</div>` : ''}</div>`;
const PORTRAITS = ['human-fighter','rogue-woman','elf-archer','dwarf-warrior','mage-woman','soldier-woman','noble-duelist','priest','bandit-woman','thug','innkeeper','town-guard','noble-queen','goblin-spearman','wizard-old','vampire-lady'];
N.PORTRAITS = PORTRAITS;
/* Jake 2026-12-05: the GM's buff and debuff as two rows of chips, 0..+6 and 0..−6, both on the same roll; the sum is what it adds */
N.bufDebHtml = (r, aB, aD, extra = '', bare) => {
  const b = r.buf || 0, d = r.deb || 0, sg = x => x > 0 ? '+' + x : x < 0 ? '−' + -x : '0';
  const row = (a, n, k, lab, sign) => `<div class="bdrow"><span class="bdlab ${k}">${lab}</span><div class="ladder-chips modchips bdchips">${[0,1,2,3,4,5,6].map(x => `<button type="button" class="lchip${x ? ' ' + k : ''}" data-a="${a}" data-v="${x}"${extra} aria-pressed="${n === x}" aria-label="${lab} ${x}"><b>${x ? sign + x : '0'}</b>${x ? lab : 'None'}</button>`).join('')}</div></div>`;
  return `<div class="modbox"><h4>Buff and debuff${b && d ? `<small class="bdnet">${sg(b - d)} in all</small>` : ''}</h4>${row(aB, b, 'buf', 'Buff', '+')}${row(aD, d, 'deb', 'Debuff', '−')}</div>`;
};
const pName = s => G().P[s]?.name || 'A former player';
/* the classes in Jake's weapon and armor list, in his order */
const CLS_ORDER = ['Hand-to-hand enhancers','Small one-handed weapons','Standard one-handed weapons','Two-handed weapons','Thrown weapons','Standard ranged weapons','Crossbows','Standard ranged ammo','Worn armor','Shields'];
/* Jake 2026-11-29: the subcategories (classes) of one item kind, as the catalog has them, in Jake's order */
N.kindClasses = kind => { const k = N.itemKind(kind)[0]; return [...new Set(N.catItems().filter(it => N.itemKind(it.kind)[0] === k && it.cls).map(it => String(it.cls).trim()).filter(Boolean))]
  .sort((a, b) => (CLS_ORDER.indexOf(a) + 1 || 99) - (CLS_ORDER.indexOf(b) + 1 || 99) || a.localeCompare(b)); };
const lockIc = IC('lock').replace('<svg','<svg style="width:13px;height:13px;display:inline;vertical-align:-2px;margin-right:4px"');
/* who sees a wiki entry, map or edition: Everyone, single players, or (wiki and maps) only the GM */
N.audPick = (act, x, kind) => {
  const a = N.audOf(x, kind), on = s => Array.isArray(a) && a.includes(s);
  return `<div class="forwho" role="group" aria-label="Who sees it">
    <button type="button" data-a="${act}" data-v="*" aria-pressed="${a==='*'}"><span class="cic">${IC('users')}</span>Everyone</button>
    ${N.seats().map(s => `<button type="button" data-a="${act}" data-v="${s}" aria-pressed="${on(s)}">${N.av(N.personObj(s),28)}${esc(pName(s))}</button>`).join('')}
    ${kind === 'news' ? '' : `<button type="button" data-a="${act}" data-v="gm" aria-pressed="${a==='gm'}"><span class="cic">${IC('eyeoff')}</span>Only me</button>`}</div>
    <p class="muted" style="margin:6px 0 0;font:600 12.5px/1.4 var(--f-ui)">${a === '*' ? 'Every player sees it.' : a === 'gm' ? 'Hidden from every player until you share it.' : `${esc(N.audLabel(x, kind).replace(/^Only /, ''))} ${a.length > 1 ? 'see' : 'sees'} it. Tap more players to add them.`}</p>`;
};

/* who can this screen roll for: everyone the GM could pick */
N.allRollers = v => {
  const g = G();
  if (!isGM(v)) { const c = N.charOf(v.role); return c && c.built ? [{key:'pc:'+c.id, name:c.short, portrait:c.portrait, color:c.color, skills:c.skills}] : []; }
  const out = [];
  if (g.combat.state === 'live') g.combat.tokens.filter(t => t.kind === 'npc' && !t.out).forEach(t => out.push({key:'tok:'+t.id, name:t.name, portrait:t.portrait, color:N.tokObj(t).color, skills:N.tokSkills(t)}));
  g.npcs.forEach(n => out.push({key:'npc:'+n.id, name:n.name, portrait:n.portrait, color:'var(--c-npc)', skills:n.skills}));
  N.extrasOf(v.ui.ch === 'gm' ? 'table' : v.ui.ch).forEach(x => out.push({key:'one:'+x.id, name:x.name, color:'var(--c-npc)', skills:x.skills || {}}));
  N.pcs().filter(c => c.built).forEach(c => out.push({key:'pc:'+c.id, name:c.short, portrait:c.portrait, color:c.color, skills:c.skills}));
  out.push({key:'other', name:'Someone else', color:'var(--line-3)', skills:{}, other:true});
  return out;
};
/* Who rolls lists only who is in this chat's scene (Jake): the fighters on the board, the scene's NPCs and one-offs, the chat's
   player characters, and whoever is picked now. No scene up lists only the player characters. ui.roll.allWho shows everyone */
N.rollers = v => {
  const all = N.allRollers(v), r = v.ui.roll || {};
  if (!isGM(v) || r.allWho) return all;
  const f = N.sceneFolk(v.ui.ch === 'gm' ? 'table' : v.ui.ch), keys = new Set([...f.pcs.map(c => 'pc:' + c.id), ...f.npcs.map(n => 'npc:' + n.id), ...f.once.map(x => 'one:' + x.id)]);
  return all.filter(o => o.other || o.key.startsWith('tok:') || keys.has(o.key) || o.key === r.who);
};
/* who a roll can be against. In a live fight, anything rolled from the fight (overcome, advantage, custom event) lists only the
   others on the board. Anywhere else, only who is in the chat's scene: its player characters, its NPCs and one-offs (no scene up:
   the player characters). r.allVs lists every character and NPC card instead.
   Ids are 'tok:<token>' for the board, 'pc:<id>' for a player character and the NPC card's own id otherwise */
/* who a created advantage can go on: in a live fight, everyone still on the board (id tok:<id>); otherwise the scene's
   player characters, NPCs and one-offs (id = the name the scene's aspect list uses) */
N.aspOnCands = (v, r) => {
  const g = G(), cb = g.combat;
  if (r.ctx === 'cb' && cb.state === 'live') return cb.tokens.filter(t => !t.out).map(t => ({...N.tokObj(t), id:'tok:' + t.id, name:N.tokName(t)}));
  const ch = v.ui.ch === 'gm' ? 'table' : v.ui.ch; if (!g.scenes[ch]) return [];
  const f = N.sceneFolk(ch);
  return [...f.pcs.map(c => ({id:c.short || c.name, name:c.short || c.name, portrait:c.portrait, color:c.color})), ...f.npcs.map(n => ({id:n.name, name:n.name, portrait:n.portrait, color:'var(--c-npc)'})), ...f.once.map(x => ({id:x.name, name:x.name, color:'var(--c-npc)'}))];
};
N.vsCands = (v, r) => {
  const g = G(), cb = g.combat, cast = N.castOf(v.ui.ch === 'gm' ? 'table' : v.ui.ch) || [];
  const pcs = N.pcs().filter(c => c.built).map(c => ({id:'pc:' + c.id, name:c.short, portrait:c.portrait, color:c.color, skills:c.skills || {}, pc:true}));
  const cards = g.npcs.map(n => ({id:n.id, name:n.name, portrait:n.portrait, color:'var(--c-npc)', skills:n.skills || {}}))
    .sort((a, b) => cast.includes(b.name) - cast.includes(a.name));
  const once = N.extrasOf(v.ui.ch === 'gm' ? 'table' : v.ui.ch).map(x => ({id:'one:' + x.id, name:x.name, color:'var(--c-npc)', skills:x.skills || {}}));
  if (!(r.ctx === 'cb' && cb.state === 'live')) {
    const f = r.allVs ? null : N.sceneFolk(v.ui.ch === 'gm' ? 'table' : v.ui.ch), inPc = c => !f || f.pcs.some(x => 'pc:' + x.id === c.id) || c.id === r.vsNpc,
      inCard = n => !f || f.npcs.some(x => x.id === n.id) || n.id === r.vsNpc;
    return [...pcs.filter(c => c.id !== r.who && inPc(c)), ...once.filter(n => n.id !== r.who), ...cards.filter(n => 'npc:' + n.id !== r.who && inCard(n))];
  }
  /* anything rolled in the fight, custom events too, is only ever against someone in that fight */
  const onlyBoard = true;
  const self = r.who.startsWith('tok:') ? r.who.slice(4) : r.who.startsWith('pc:') ? (cb.tokens.find(t => t.kind === 'pc' && t.ref === r.who.slice(3)) || {}).id : null;
  const toks = cb.tokens.filter(t => t.zone && !t.out && t.id !== self);
  const board = toks.map(t => ({id:'tok:' + t.id, ...N.tokObj(t), name:N.tokName(t), skills:N.tokSkills(t), board:true}));
  if (onlyBoard) return board;
  return [...board,
    ...pcs.filter(c => c.id !== r.who && !cb.tokens.some(t => t.kind === 'pc' && 'pc:' + t.ref === c.id)),
    ...cards.filter(n => 'npc:' + n.id !== r.who && !cb.tokens.some(t => t.zone && !t.out && t.kind === 'npc' && t.ref === n.id))];
};
/* the fighter in another zone that an attack or a custom event in a live fight is aimed at (they take the distance debuff), or null */
N.farOf = (v, r) => {
  const cb = G().combat; if (cb.state !== 'live' || r.ctx !== 'cb' && !(r.action === 'attack' && r.target)) return null;
  const a = N.tokOfKey(r.who), d = r.event ? (r.vsNpc && r.vsNpc.startsWith('tok:') ? N.tokById(r.vsNpc.slice(4)) : null) : r.action === 'attack' && r.target ? N.tokById(r.target) : null;
  return N.isFar(a, d) ? d : null;
};
N.vsFind = (v, r, id) => id ? N.vsCands(v, r).find(n => n.id === id) || null : null;
N.rollerOf = (v, key) => N.allRollers(v).find(r => r.key === key) || N.rollers(v)[0];

N.nextDayPrev = d => `<div class="ndl n">${IC('sun')}<span><small>Narrator</small>${esc(N.dayLine(d))}</span></div><div class="ndl mt">${IC('chatL')}<span><small>Meta · ${esc(N.gmName())}</small>${esc(N.NEXT_DAY_META)}</span></div>`;
N.sheetHtml = function(v){
  const g = G(), gm = isGM(v), s = v.ui.sheet, arg = v.ui.sheetArg;
  switch (s) {
  /* the GM's Actions menu in the new layout (js/newlayout.js) */
  case 'actions': return sheet('Actions', N.nl.actions(v));
  case 'nlTour': { const t = N.nl.tour(v); return sheet(N.nl.tourTitle(v), t.body, t.foot); }
  /* ---------------- roll ---------------- */
  case 'roll': {
    const r = v.ui.roll, who = N.rollerOf(v, r.who);
    if (!who) return sheet('Roll the dice', `<div class="quiet"><div class="art"></div><p>You can roll once ${esc(N.gmName())} has made your character card.</p></div>`);
    const other = who.key === 'other';
    const skills = Object.entries(who.skills).sort((a,b) => b[1]-a[1]);
    const rest = N.MUNDANE.filter(k => !(k in who.skills));
    const cb = g.combat, tokOfWho = r.who.startsWith('tok:') ? N.tokById(r.who.slice(4)) : r.who.startsWith('pc:') ? cb.tokens.find(t => t.kind==='pc' && t.ref === r.who.slice(3)) : null;
    const inFight = isGM(v) && cb.state === 'live' && tokOfWho && tokOfWho.zone && !tokOfWho.out;
    const targets = inFight ? N.targetsOf(tokOfWho) : [];
    const bonus = other ? (+r.otherBonus || 0) : (who.skills[r.skill] ?? 0);
    const fightAtk = r.action === 'attack' && inFight;
    const fg = fightAtk && !other ? N.atkGear(tokOfWho, r.skill) : {roll:0, hit:0};
    /* Jake's distance debuff: aimed at someone in another zone, the GM picks how much the distance takes off the roll */
    const far = gm ? N.farOf(v, r) : null, dist = far ? (+r.dist || 0) : 0;
    const distHtml = far ? `<div class="distbox"><h4>Distance debuff</h4><p class="vsnote">${esc(N.tokName(far))} is in ${esc(N.zoneOf(far)?.name || 'another zone')}, ${esc(N.zoneOf(tokOfWho)?.name ? 'not ' + N.zoneOf(tokOfWho).name : 'another zone')}. Pick how much the distance takes off the roll.</p>
        <div class="ladder-chips">${[0,1,2,3,4,5,6].map(x => `<button type="button" class="lchip" data-a="rollDist" data-v="${x}" aria-pressed="${dist===x}"><b>${x ? '−' + x : '0'}</b>${x ? 'off the roll' : 'No drop-off'}</button>`).join('')}</div>
        ${fightAtk && r.skill === 'Fighting' ? `<p class="vsnote">${IC('info')}Fighting doesn’t reach another zone unless a stunt says so. Your call.</p>` : ''}</div>` : '';
    /* Jake's buff or debuff: the GM can put up to +6 or −6 on any roll, for whatever the moment calls for (r.mod) */
    /* Jake 2026-12-05: buff and debuff are two picks, so one roll can have both (something helps, something else hinders) */
    const rb = gm ? Math.max(0, Math.min(6, +r.buf || 0)) : 0, rd = gm ? Math.max(0, Math.min(6, +r.deb || 0)) : 0, mod = rb - rd;
    const modHtml = gm ? N.bufDebHtml({buf:+r.buf || 0, deb:+r.deb || 0}, 'rollBuf', 'rollDeb') : '';
    /* out of a fight the GM can roll against one of their NPC cards: pick the skill it's rolled against, then the NPC,
       and the difficulty becomes that NPC's rating in it (still changeable). No NPC means the GM sets the difficulty. */
    const ev = gm && r.event && r.ctx === 'cb' && cb.state === 'live';
    /* an overcome or advantage rolled in the fight can be against someone too: another fighter's skill, like a custom event */
    const cbVs = gm && r.ctx === 'cb' && cb.state === 'live' && r.action !== 'attack';
    /* a contest roll has no difficulty: it is up against everyone else's this round */
    const contest = gm && r.contest && r.action === 'overcome' && !ev && r.ctx === 'cb' && cb.state === 'live';
    const chal = gm && r.chal && r.ctx === 'cb' && cb.state === 'live' ? (cb.tasks || []).find(x => x.id === r.chal) : null;
    const rp = gm && !fightAtk && !contest && (r.ctx !== 'cb' || ev || cbVs);
    const vsN = rp ? N.vsFind(v, r, r.vsNpc) : null, vsVal = vsN && r.vsSkill ? (vsN.skills[r.vsSkill] || 0) : null;
    const oppList = [null,-1,0,1,2,3,4,5,6,7,8,9,10,11,12]; if (r.opp != null && !oppList.includes(r.opp)) oppList.push(r.opp);
    const oppChips = `<div class="ladder-chips">${oppList.map(x => `<button type="button" class="lchip" data-a="rollOpp" data-v="${x}" aria-pressed="${r.opp===x}"><b>${x==null?'—':sgn(x)}</b>${x==null?'No target':ladderWord(x)}</button>`).join('')}</div>`;
    /* Who rolls and Against someone list only the scene; one tap shows everyone else */
    const sceneUp = !!g.scenes[v.ui.ch === 'gm' ? 'table' : v.ui.ch];
    const moreBtn = (a, on, n) => `<button type="button" class="btn sm ghost morewho" data-a="${a}" aria-pressed="${on}">${IC(on ? 'minus' : 'users')}${on ? (sceneUp ? 'Only who’s in the scene' : 'Only the player characters') : `Everyone else (${n})`}</button>`;
    const hidWho = gm ? N.allRollers(v).length - N.rollers({...v, ui:{...v.ui, roll:{...r, allWho:false}}}).length : 0;
    const moreWho = gm && (r.allWho || hidWho > 0) ? moreBtn('rollAllWho', !!r.allWho, hidWho) : '';
    const vsNpcs = rp ? N.vsCands(v, r) : [], outOfFight = !(r.ctx === 'cb' && cb.state === 'live');
    const hidVs = rp && outOfFight ? N.vsCands(v, {...r, allVs:true}).length - N.vsCands(v, {...r, allVs:false}).length : 0;
    const moreVs = rp && outOfFight && (r.allVs || hidVs > 0) ? `<div style="margin-top:6px">${moreBtn('rollAllVs', !!r.allVs, hidVs)}</div>` : '';
    const vsHtml = rp ? `<div class="vsbox"><h4>Rolled against</h4>
        <div class="vssk">${N.MUNDANE.map(k => `<button type="button" data-a="rollVsSkill" data-v="${k}" aria-pressed="${r.vsSkill===k}">${k}${vsN ? `<b>${sgn(vsN.skills[k] || 0)}</b>` : ''}</button>`).join('')}</div>
        ${vsNpcs.length || moreVs ? `<h4>Against someone (optional)</h4><div class="who-row vsnpc"><button type="button" data-a="rollVsNpc" data-v="" aria-pressed="${!vsN}"><span class="av" style="--s:44px;--c:var(--line-3);box-shadow:none;background:var(--sunk);color:var(--ink-3)">${IC('x').replace('<svg','<svg style="width:18px;height:18px"')}</span><span>No one</span></button>${vsNpcs.map(n => `<button type="button" data-a="rollVsNpc" data-v="${n.id}" aria-pressed="${!!vsN && vsN.id===n.id}">${N.av(n,44)}<span>${esc(n.name)}</span></button>`).join('')}</div>${moreVs}` : ''}
        ${r.action === 'advantage' && vsN && vsN.board ? `<p class="vsnote">If it works, the aspect goes on ${esc(vsN.name)}.</p>` : ''}
        <h4>${vsN ? 'Difficulty' : 'Set a difficulty'}</h4>${oppChips}
        <button type="button" class="toggle" data-a="rollPassive" aria-pressed="${r.passive !== false}">${IC('defend')}<span>Passive<small>${r.opp == null ? `Pick a difficulty above. On, ${vsN ? esc(vsN.name) : 'the other side'} doesn’t roll; off, they roll 4 Fate dice on top of it.` : r.passive !== false ? `${vsN ? esc(vsN.name) : 'The other side'} doesn’t roll. You roll against ${sgn(r.opp)}.` : `${vsN ? esc(vsN.name) : 'The other side'} rolls 4 Fate dice ${sgn(r.opp)} too, and you roll against their total.`}</small></span><span class="sw"></span></button>
        ${vsN ? `<p class="vsnote">${!r.vsSkill ? `Pick the skill ${esc(vsN.name)} rolls against and the difficulty follows it.` : r.opp === vsVal ? `${esc(vsN.name)}’s ${esc(r.vsSkill)} is ${sgn(vsVal)}, so that’s ${r.passive !== false ? 'the difficulty' : 'what they roll'}.` : `Set by hand. ${esc(vsN.name)}’s ${esc(r.vsSkill)} is ${sgn(vsVal)}.`}</p>` : ''}</div>` : '';
    /* Jake: Create an advantage can put the aspect on someone in the scene (or on the board in a fight); none = on the scene */
    const aspOnHtml = () => { if (!gm || ev || contest) return ''; const L = N.aspOnCands(v, r); if (!L.length) return '';
      return `<div><h4>Put it on (optional)</h4><div class="who-row asp-on"><button type="button" data-a="rollAspOn" data-v="" aria-pressed="${!r.aspOn}"><span class="av" style="--s:44px;--c:var(--line-3);box-shadow:none;background:var(--sunk);color:var(--ink-3)">${IC('flag').replace('<svg','<svg style="width:18px;height:18px"')}</span><span>${r.ctx === 'cb' && cb.state === 'live' ? 'Their zone' : 'The scene'}</span></button>${L.map(o => `<button type="button" data-a="rollAspOn" data-v="${esc(o.id)}" aria-pressed="${r.aspOn === o.id}">${N.av(o,44)}<span>${esc(o.name)}</span></button>`).join('')}</div></div>`; };
    const whoAv = o => o.other ? `<span class="av" style="--s:44px;--c:var(--line-3);box-shadow:none;background:var(--sunk);color:var(--ink-3)">${IC('person-plus').replace('<svg','<svg style="width:20px;height:20px"')}</span>` : N.av(o,44);
    const body = `
      ${r.why && r.who === who.key ? `<div class="note why">${IC('heart')}${esc(r.why)}</div>` : ''}
      ${gm ? `<div><h4>Who rolls</h4><div class="who-row">${N.rollers(v).map(o => `<button type="button" data-a="rollWho" data-v="${o.key}" aria-pressed="${o.key===who.key}">${whoAv(o)}<span>${esc(o.name)}</span></button>`).join('')}</div>${moreWho}</div>` : ''}
      ${other ? `<div style="display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(180px,1fr))"><label class="field"><span>Name</span><input class="inp" id="rother-${v.id}" data-i="rollOther" value="${esc(r.otherName)}" placeholder="e.g. City watch guard"></label>
        <div class="field"><span>Bonus</span><div class="seg" style="justify-content:space-between;width:100%"><button type="button" data-a="rollBonus" data-d="-1" aria-label="Less">${IC('minus')}</button><b style="align-self:center;font:700 18px/1 var(--f-display)">${sgn(bonus)}</b><button type="button" data-a="rollBonus" data-d="1" aria-label="More">${IC('plus')}</button></div></div></div>` : ''}
      ${chal ? `<div class="note chal-note">${IC('overcome')}<span>Part ${(cb.tasks || []).indexOf(chal) + 1} of the challenge${chal.label ? `: <b>${esc(chal.label)}</b>` : ''}. Set to roll <b>${esc(chal.skill)}</b>${r.skill !== chal.skill ? `, swapped for <b>${esc(r.skill)}</b>` : ''}. Pick another skill below to swap it (a stunt, say).</span></div>` : ''}
      ${ev ? `<label class="field"><span>What’s happening</span><input class="inp" id="rev-${v.id}" data-i="rollEv" value="${esc(r.evText||'')}" placeholder="e.g. Mind magic: reaches into the guard’s thoughts"></label>` : ''}
      <div><h4>What are you doing?</h4><div class="acts">${N.ACTIONS.filter(a => !(ev || ((r.ctx === 'cb' && cb.state === 'live') && N.cbKind() !== 'fight')) || (a[1] !== 'attack' && (ev || a[1] !== 'defend'))).map(([l,k]) => `<button type="button" class="act" data-a="rollAct" data-v="${k}" aria-pressed="${r.action===k}">${IC(k)}${l.replace('Create an advantage','Advantage')}</button>`).join('')}</div></div>
      ${r.action === 'attack' && inFight ? `<div><h4>Target</h4>${targets.length ? `<div class="tgts">${targets.map(t => { const z = t.zone !== tokOfWho.zone && N.zoneOf(t); return `<button type="button" class="tgt" data-a="rollTgt" data-v="${t.id}" aria-pressed="${r.target===t.id}">${N.av(N.tokObj(t),32)}${esc(N.tokName(t))}${N.sideOf(t) === N.sideOf(tokOfWho) ? '<small class="ff">Own side</small>' : ''}${z ? `<small class="ff fz" style="--zc:${z.col}">${esc(z.name)}</small>` : ''}</button>`; }).join('')}</div>` : `<div class="note">${IC('info')}Nobody else is on the board.</div>`}</div>` : ''}
      ${r.action === 'advantage' ? `<label class="field"><span>Aspect you’re creating</span><input class="inp" id="rasp-${v.id}" data-i="rollAsp" value="${esc(r.aspect||'')}" placeholder="e.g. Blinded by Spilled Ale"></label>${aspOnHtml()}` : ''}
      ${other ? '' : `<div><h4>Skill</h4><div class="skills">${skills.map(([n,x]) => `<button type="button" class="sk" data-a="rollSkill" data-v="${esc(n)}" aria-pressed="${r.skill===n}"><span><b>${esc(n)}</b><small>${ladderWord(x)}</small></span><span class="v">${sgn(x)}</span></button>`).join('')}
        ${r.all || !skills.length ? rest.map(n => `<button type="button" class="sk" data-a="rollSkill" data-v="${n}" aria-pressed="${r.skill===n}"><span><b>${n}</b><small>Mediocre</small></span><span class="v">+0</span></button>`).join('') : ''}</div>
        ${r.all || !skills.length ? '' : `<button type="button" class="btn sm ghost" data-a="rollAll" style="margin-top:8px">Show every skill (${rest.length} more at +0)</button>`}</div>`}
      ${contest ? `<div class="note">${IC('flag')}A contest roll: the highest roll this round wins it when the round is scored. Invokes still count until then.</div>` : fightAtk ? `<div class="note">${IC('defend')}Your target rolls to defend right after you. The result shows in the chat once both rolls are in.</div>` : rp ? vsHtml : `<div><h4>Against ${r.action==='attack'||r.action==='defend'?'(the other side rolls)':'(optional)'}</h4>${oppChips}</div>`}
      ${fightAtk && !other ? N.atkNotes(v, tokOfWho, r.skill) : ''}
      ${distHtml}
      ${modHtml}
      ${gm ? rnoteFields(v, r.gmNote || '', r.noteSee || [], v.ui.ch, 'rollNote', 'rollNoteSee', r.oNotes || {}, 'rollONote', 'rollONoteSee') : ''}
      ${gm ? `<button type="button" class="toggle" data-a="rollSecret" aria-pressed="${!!r.secret}">${IC('eyeoff')}<span>Secret roll<small>${ev ? 'Only you see it, in your fight log. Players don’t.' : 'Only you see it, in GM notes.'}</small></span><span class="sw"></span></button>` : ''}
      <p class="rollsum">4 Fate dice + ${other ? 'bonus' : esc(r.skill)} ${sgn(bonus)}.${fg.roll ? ` Ranged weapon +${fg.roll} goes on the roll.` : ''}${fg.hit ? ` A hit gets +${fg.hit} shifts from the ${fg.hitL}.` : ''}${dist ? ` Distance −${dist} comes off the roll.` : ''}${rb && rd ? ` Buff +${rb} and debuff −${rd}: ${sgn(mod)} on the roll.` : rb ? ` Buff +${rb} goes on the roll.` : rd ? ` Debuff −${rd} comes off the roll.` : ''} After you see the roll you can invoke aspects for +2 or a reroll.</p>`;
    const dis = r.action === 'attack' && inFight && !r.target;
    /* Jake 2026-12-02: not secret and for a player's character: the player rolls it, from a pop-up (N.rollAskTo) */
    const askTo = N.rollAskTo(v);
    const btn = askTo ? `<button type="button" class="btn gold lg" data-a="doRoll" ${dis?'disabled':''}>${IC('send')}Send to player<small class="ask-to">${esc(N.personObj(askTo).name)} rolls ${esc(r.skill)} ${sgn(bonus + fg.roll - dist + mod)}</small></button>`
      : `<button type="button" class="btn gold lg" data-a="doRoll" ${dis?'disabled':''}>${N.fateDie}Roll ${other ? '' : esc(r.skill) + ' '}${sgn(bonus + fg.roll - dist + mod)}</button>`;
    return sheet(ev ? 'Custom event' : 'Roll the dice', body, btn, {lead:other ? '' : N.av(who,36)});
  }
  /* the GM's note on a roll already in the chat: add, change or take it off */
  case 'rnote': {
    const d = v.ui.rn, m = d && g.msgs.find(x => x.id === d.id); if (!m || !isGM(v)) return '';
    return sheet('GM note on the roll', `<p class="muted" style="margin:0;font:600 13px/1.4 var(--f-ui)">${esc(m.roll.who)} · ${esc(m.roll.skill)} · ${esc(m.roll.action)}</p>${rnoteFields(v, d.t, d.see, m.ch, 'rnText', 'rnSee', d.o || (d.o = {}), 'rnOText', 'rnOSee')}`,
      `${g.rnotes?.[m.id] ? `<button type="button" class="btn danger" data-a="rnDel" style="flex:0 0 auto">${IC('trash')}Remove</button>` : ''}<button type="button" class="btn primary lg" data-a="rnSave">${IC('check')}Save note</button>`);
  }
  /* ---------------- invoke ---------------- */
  case 'invoke': {
    const m = g.msgs.find(x => x.id === arg); if (!m) return '';
    const x = N.invokeCtx(v, m), opts = N.invokeOptions(v, m, x), sd = x.sides, pay = x.pay;
    const r = x.onto.roll, tot = N.rollTotal(r), mine = !sd || x.by === sd.me;
    const fpOf = t => { const p = N.invokePayer(v, m.roll, t); return p ? `<small class="ifp">${p.o.fp || 0} FP</small>` : ''; };
    const pick = sd && sd.opp ? `<div><h4>Who is invoking</h4><div class="forwho invwho" role="group" aria-label="Who is invoking">${[sd.me, sd.opp].map(t =>
        `<button type="button" data-a="invBy" data-v="${t.id}" aria-pressed="${x.by === t}" ${t === sd.opp && sd.wait ? 'disabled' : ''}>${N.av(N.tokObj(t), 28)}${esc(N.tokName(t))}${fpOf(t)}</button>`).join('')}</div>
      <p class="muted invwhere">${sd.wait ? `${esc(N.tokName(sd.opp))} can invoke once they have rolled to defend. ` : ''}${mine ? `Goes on ${esc(N.tokName(sd.me))}’s ${esc(r.action.toLowerCase())} roll.` : x.against ? `Adds +2 to what ${esc(N.tokName(sd.me))} has to beat. A reroll isn’t possible, ${esc(N.tokName(x.by))} has no roll of their own here.` : `Goes on ${esc(N.tokName(x.by))}’s ${esc(r.action.toLowerCase())} roll, against ${esc(N.tokName(sd.me))}.`}</p></div>` : '';
    const who = pay ? (pay.o === N.charOf(v.role) ? 'your' : `${esc(pay.name)}’s`) : '';
    const cost = pay ? `the rest cost one of ${who} fate points (${pay.o.fp || 0} left)` : gm ? `${x.by ? esc(N.tokName(x.by)) + ' keeps' : 'this roll keeps'} no fate points, so the rest are free too` : 'the rest cost a fate point (you have none)';
    const sum = x.against ? `${esc(N.tokName(sd.me))} has to beat ${sgn(r.opp)} ${ladderWord(r.opp)}. +2 makes it ${sgn(r.opp + 2)} ${ladderWord(r.opp + 2)}.`
      : `Now ${sgn(tot)} ${ladderWord(tot)}. +2 makes it ${sgn(tot + 2)} ${ladderWord(tot + 2)}. A reroll keeps ${esc(r.skill)} ${sgn(N.skillPart(r))}${r.mod || r.buf ? `, the ${N.bufDebTxt(r, (w, x) => w + ' ' + x, ' and ')}` : ''}${N.plusInvokes(r)?` and the +${2*N.plusInvokes(r)} already invoked`:''} and rolls the dice again (they show ${sgn(N.diceSum(r))} now).`;
    const body = `${pick}<div class="note">${IC('cards')}Pick an aspect that helps, then take +2${x.against ? '' : ' or reroll all four dice'}. Free invokes cost nothing, ${cost}.</div>
      <p class="rollsum" style="margin:0">${sum}</p>
      <div style="display:grid;gap:8px">${opts.map((o,i) => { const ufree = o.unnamed && gm && v.ui.invFree; const dis = (!o.free && !ufree && (pay ? (pay.o.fp || 0) < 1 : !gm)) ? 'disabled' : ''; return `<div class="invopt${o.unnamed ? ' unnamed' : ''}">${o.unnamed ? `<label class="field unasp"><span>Unnamed aspect</span><input class="inp" id="invn-${v.id}" data-i="invName" value="${esc(v.ui.invName || '')}" placeholder="Not listed? Name it if you like"></label>` : `<span class="icard" style="--rot:${i%2?.6:-.6}deg"><span>${N.emoText(N.marks(esc(o.t)))}</span></span>`}<span class="cost">${o.free ? `<b style="color:var(--gold-tx)">Free</b><small>${o.free} left · ${esc(o.from)}</small>` : ufree ? `<b style="color:var(--gold-tx)">Free</b><small>${esc(o.from)}</small>` : `<b>${pay || !gm ? '1 fate point' : 'No cost'}</b><small>${esc(o.from)}</small>`}${o.unnamed && gm && pay ? `<span class="seg unfree" role="group" aria-label="Unnamed aspect cost"><button type="button" data-a="invFree" data-v="0" aria-pressed="${!ufree}">Pay 1 FP</button><button type="button" data-a="invFree" data-v="1" aria-pressed="${!!ufree}">Free</button></span>` : ''}</span><span class="how"><button type="button" class="btn sm gold" data-a="doInvoke" data-i="${i}" data-how="plus" ${dis}>+2</button>${x.against ? '' : `<button type="button" class="btn sm" data-a="doInvoke" data-i="${i}" data-how="reroll" ${dis}>${N.fateDie}Reroll</button>`}</span></div>`; }).join('') || '<p class="muted">No aspects to invoke here yet.</p>'}</div>`;
    const addAsp = gm && g.combat.state === 'live' && m.ch === N.fightCh() ? `<button type="button" class="btn ghost" data-a="invAsp">${IC('plus')}Add situation aspect</button>` : '';
    /* the GM's buff or debuff on this roll, after the fact (defense and Notice rolls never pass the roll sheet) */
    const mr = m.roll, [mb, me] = N.bufDeb(mr);
    const step = (k, n, lab) => `<span class="invmod-k"><small>${lab}</small><span class="seg"><button type="button" data-a="invMod" data-k="${k}" data-d="-1" aria-label="${lab} 1 less" ${n <= 0 ? 'disabled' : ''}>${IC('minus')}</button><b class="${n ? k === 'buf' ? 'buf' : 'deb' : ''}">${n ? (k === 'buf' ? '+' : '−') + n : '0'}</b><button type="button" data-a="invMod" data-k="${k}" data-d="1" aria-label="${lab} 1 more" ${n >= 6 ? 'disabled' : ''}>${IC('plus')}</button></span></span>`;
    const modRow = gm ? `<div class="invmod"><span class="grow"><b>Buff and debuff on this roll</b><small>${mb || me ? `${esc(mr.who)}’s roll: ${N.bufDebTxt(mr, (w, x) => w + ' ' + x, ', ')}${mb && me ? `, so ${sgn(mb - me)} in all` : ''}. ` : ''}Each up to 6, the total follows.</small></span>${step('buf', mb, 'Buff')}${step('deb', me, 'Debuff')}</div>` : '';
    const addBoost = addAsp && `<button type="button" class="btn ghost" data-a="invBoost">${IC('sparkle')}Give a boost</button>`;
    return sheet('Invoke an aspect', body + modRow, addAsp + addBoost);
  }
  /* ---------------- Jake 2026-11-29: a consequence that heals down or worsens and fits more than one slot: the GM picks ---------------- */
  /* ---------------- Jake 2026-12-02: the GM sent this roll to the player: everything the GM set up, and Roll ---------------- */
  case 'askRoll': {
    const a = g.msgs.find(x => x.id === arg), x = a && a.kind === 'ask' && a.roll;
    if (!x || x.cancelled) return sheet('Roll the dice', '<div class="quiet"><div class="art"></div><p>This roll is gone.</p></div>');
    const pc = (x.whoKey || '').startsWith('pc:') && g.chars[x.whoKey.slice(3)], gmName = esc(N.gmName());
    const mineAsk = x.ask === v.role, me = gm ? esc(x.who) : 'You';
    const cancel = gm && x.fight && N.awaitingFightRoll(g.combat)?.id === a.id
      ? `<button type="button" class="btn ghost" data-a="askCancel" data-id="${a.id}">Cancel request</button>` : '';
    if (cancel && x.done) return sheet('Roll pending', '<p>Waiting for the reply to arrive or the current hit to be settled.</p>', cancel);
    if (x.done) return sheet('Roll the dice', `<div class="quiet"><div class="art"></div><p>${gm ? `${esc(x.who)} has rolled it.` : 'You rolled this one.'} The roll is in the chat.</p></div>`);
    if (!gm && !mineAsk) return sheet('Roll the dice', `<div class="quiet"><div class="art"></div><p>This roll is for ${esc(x.who)}.</p></div>`);
    const R = x.askR || {}, sk = N.skillPart ? N.skillPart(x) : x.bonus;
    const line = (ic, label, val, cls) => `<div class="ask-ln${cls ? ' ' + cls : ''}">${IC(ic)}<span>${label}</span><b>${val}</b></div>`;
    const vsSeen = !x.vs || !x.vs.skill || !x.vs.name || gm || N.skSeen(v, x.vs.skill, null, x.vs.name);
    const against = x.contest ? line('flag', 'Contest', 'Highest roll this round wins')
      : x.opp != null ? line('target', `Against${x.vs && x.vs.name ? ` ${esc(x.vs.name)}’s` : ''}${x.vs && x.vs.skill ? ` ${esc(x.vs.skill)}` : ' a difficulty of'}`, `${vsSeen || !x.vs?.name ? sgn(x.opp) + ' ' + esc(ladderWord(x.opp)) : '?'}`)
      + (x.oppRoll ? `<p class="ask-sub">${x.vs && x.vs.name ? esc(x.vs.name) : 'The other side'} rolls 4 Fate dice on top of that when you roll.</p>` : '')
      : x.action === 'Attack' && x.target ? line('defend', 'Against', `${esc(x.target)}’s defense roll`) : line('target', 'Against', 'No difficulty set');
    const body = `
      <p class="ask-lead">${gm ? `Waiting for ${esc(x.who)}’s player to roll this. You can roll it for them if they’re away.` : `${gmName} wants you to roll. Everything is set up; you just roll the dice.`}</p>
      <div class="ask-card">
        ${line(N.ACTIONS.find(y => y[0] === x.action)?.[1] || 'dice', 'Action', esc(x.action || 'Roll'))}
        ${x.target && x.action !== 'Attack' ? line('target', 'At', esc(x.target)) : x.target ? line('attack', 'Target', esc(x.target)) : ''}
        ${line('star', 'Skill', `${esc(x.skill)} ${sgn(sk)}`)}
        ${against}
        ${x.gear ? line('sword', esc(x.gearL || 'Gear'), sgn(x.gear), 'buf') : ''}
        ${x.dist ? line('run', `Distance${x.distZ ? ` (${esc(x.distZ)})` : ''}`, '−' + x.dist, 'deb') : ''}
        ${N.bufDeb(x)[0] ? line('plus', 'Buff', '+' + N.bufDeb(x)[0], 'buf') : ''}${N.bufDeb(x)[1] ? line('minus', 'Debuff', '−' + N.bufDeb(x)[1], 'deb') : ''}
      </div>
      ${x.event && x.event !== true ? `<div class="note">${IC('magic')}<span>${esc(x.event)}</span></div>` : ''}
      ${x.why ? `<div class="note why">${IC('heart')}<span>${esc(x.why)}</span></div>` : ''}
      ${R.aspect ? `<div class="note">${IC('advantage')}<span>Creating “${esc(R.aspect)}”${R.aspOn && !R.aspOn.startsWith('tok:') ? ` on ${esc(R.aspOn)}` : ''}</span></div>` : ''}
      ${N.rnoteRow(v, a, true)}
      <p class="rollsum">4 Fate dice + ${esc(x.skill)} ${sgn(sk)}${x.bonus !== sk ? `, ${sgn(x.bonus)} with everything above` : ''}. ${N.trialRoll(a) ? 'The GM handles invokes on the test board.' : 'Once the roll settles you can invoke aspects for +2 or a reroll.'}</p>`;
    return sheet('Roll the dice', body, `${cancel}<button type="button" class="btn gold lg" data-a="askRoll" data-id="${a.id}">${N.fateDie}${gm ? 'Roll for them' : 'Roll'} ${esc(x.skill)} ${sgn(x.bonus)}</button>`, {lead:pc ? N.av(pc, 36) : '', cls:'asksheet'});
  }
  case 'conPick': {
    if (!gm) return ''; const m = g.msgs.find(x => x.id === arg), h = m && m.roll && m.roll.heal; if (!h || h.res !== 'pick') return '';
    const o = N.conOwnerOf(h), up = h.dir > 0;
    const body = `<p class="rollsum" style="margin:0">${esc(h.who || 'They')}’s “${esc(h.v)}” ${up ? 'worsens' : 'heals down'}${o && N.conKind(o, h.k) ? ` (${N.conKindL(N.conKind(o, h.k)).toLowerCase()} harm)` : ''}. More than one free slot takes it. Which one?</p>
      <div class="cq-pick big">${(h.opts || []).map(k => `<button type="button" class="btn" data-a="conPick" data-id="${m.id}" data-v="${k}">${IC(up ? 'plus' : 'check')}${esc(N.conSlotL(o, k))} consequence</button>`).join('')}</div>`;
    return sheet(up ? 'Where does it worsen to?' : 'Where does it heal to?', body, `<button type="button" class="btn ghost" data-a="closeSheet">Later</button>`);
  }
  /* ---------------- the GM's shifts on a result (after the roll) ---------------- */
  case 'shifts': {
    if (!gm) return '';
    /* arg is a roll's id, or 'fight' for the open attack's result card */
    const fight = arg === 'fight', q = fight && N.cbOpen(), m = !fight && g.msgs.find(x => x.id === arg);
    if (fight ? !q : !m || m.kind !== 'roll' || m.roll.opp == null) return '';
    const was = (fight ? q.shift : m.roll.shift) || 0, n = v.ui.shDraft ?? was;
    let base, who, what;
    if (fight) {
      const dm = g.msgs.find(x => x.id === q.defMsg), dt = dm ? N.rollTotal(dm.roll) : 0;
      who = `${N.tokName(N.tokById(q.att)) || 'The attacker'}`; base = q.total - dt;
      what = `${esc(who)} rolled ${sgn(q.total)} against ${esc(N.tokName(N.tokById(q.def)) || 'the defense')}’s ${sgn(dt)}`;
    } else {
      const r = m.roll; who = r.who; base = N.rollTotal(r) - r.opp;
      what = `${esc(who)} rolled ${sgn(N.rollTotal(r))} against ${sgn(r.opp)}`;
    }
    const sh = base + n;
    const word = fight ? (sh > 0 ? `Hit by ${sh}` : sh === 0 ? 'Tie' : sh <= -3 ? 'Defended with style' : 'Defended')
      : N.outcome({dice:[0], bonus:sh, opp:0, invokes:[]}).t + (sh ? ` · ${sh > 0 ? '+' : '−'}${Math.abs(sh)}` : '');
    const k = fight ? (sh > 0 ? 'fail' : sh === 0 ? 'tie' : 'succ') : (sh <= -3 ? 'fail mis' : sh < 0 ? 'fail' : sh === 0 ? 'tie' : sh < 3 ? 'succ' : 'style');
    const body = `<div class="note">${IC('swap')}Change the outcome after the dice. The roll stays as rolled, the shifts move. ${fight ? 'Hit, tie or miss, damage and boosts follow, like after an invoke.' : ''}</div>
      <p class="rollsum" style="margin:0">${what}: ${base > 0 ? `${base} shift${base === 1 ? '' : 's'} up` : base < 0 ? `${-base} shift${base === -1 ? '' : 's'} short` : 'a tie'}.</p>
      <div class="invmod shmod"><span class="grow"><b>${n > 0 ? 'Add shifts' : n < 0 ? 'Take away shifts' : 'No change'}</b><small>Up to +6 or −6. Everyone sees it on the result.</small></span><span class="seg"><button type="button" data-a="shAdj" data-d="-1" aria-label="One shift less" ${n <= -6 ? 'disabled' : ''}>${IC('minus')}</button><b class="${n > 0 ? 'buf' : n < 0 ? 'deb' : ''}">${n ? sgn(n) : '0'}</b><button type="button" data-a="shAdj" data-d="1" aria-label="One shift more" ${n >= 6 ? 'disabled' : ''}>${IC('plus')}</button></span></div>
      <div class="shnow"><span>Result</span><span class="out ${k}">${esc(word)}</span></div>`;
    return sheet('Shifts on the result', body, `<button type="button" class="btn ghost" data-a="closeSheet">Cancel</button><button type="button" class="btn gold" data-a="shApply" ${n === was ? 'disabled' : ''}>${IC('check')}Apply ${n ? sgn(n) : 'no'} shift${Math.abs(n) === 1 ? '' : 's'}</button>`);
  }
  /* ---------------- one picture folder of the scene window (GM): pick a picture and go back ---------------- */
  /* Jake: the picture a map place brings with it. A {{Place}} line that moves the scene there also changes the scene's picture */
  case 'pinArt': {
    const m = gm && N.curMap(v), p = m && m.pins.find(x => x.id === v.ui.pinSel); if (!p) return '';
    const th = (src, title, sub) => `<button type="button" class="thumb${p.art === src ? ' on' : ''}" data-a="pinArt" data-v="${esc(src)}" style="${N.sceneArt({art:src})}">${N.scenePic({art:src})}<span>${esc(title)}<small>${esc(sub)}</small></span>${p.art === src ? `<span class="ck">${IC('check')}</span>` : ''}</button>`;
    return sheet(`Scene picture · ${esc(p.label)}`, `<p class="muted" style="margin:0;font:600 12.5px/1.4 var(--f-ui)">When a Narrator line moves the scene here with {{${esc(p.label)}}}, the scene picture changes to this one.</p>
      <h4 style="margin:4px 0 0">Your picture library</h4>${N.plBar(v)}<div class="thumbs">${N.plList(v).map(u => th(u.src, u.name || '', u.dir && !v.ui.plDir ? (N.plDir(u.dir) || {}).name || '' : '')).join('')}<button type="button" class="thumb up" data-a="pinArtUp"><span>${IC('upload')}Upload a picture</span></button></div>
      <h4 style="margin:4px 0 0">Norne art</h4><div class="thumbs">${N.ARTLIB.map(a => th(a.art, a.label, 'Norne art')).join('')}</div>`,
      `${p.art ? `<button type="button" class="btn ghost" data-a="pinArtX">${IC('x')}No picture</button>` : ''}<button type="button" class="btn primary" data-a="closeSheet">Done</button>`, {wide:true});
  }
  case 'scenePics': {
    const d = v.ui.sd; if (!d) return '';
    const up = arg === 'up', pics = up ? N.plList(v).map(u => ({id:u.id, title:u.name || '', art:u.src, sub:u.dir && !v.ui.plDir ? (N.plDir(u.dir) || {}).name || '' : '', up:true})) : N.ARTLIB.map(a => ({id:a.id, title:a.label, art:a.art, sub:'Norne art'}));
    return sheet(up ? 'Your picture library' : 'Norne art', `<p class="muted" style="margin:0;font:600 12.5px/1.4 var(--f-ui)">Tap a picture to use it for the scene.</p>${up ? N.plBar(v) : ''}
      <div class="thumbs">${pics.map(p => sdThumb(d, p)).join('')}
        ${up ? `<button type="button" class="thumb up" data-a="sdUpload"><span>${IC('upload')}Upload a picture</span></button>` : ''}
        ${up && !pics.length ? `<p class="muted" style="margin:0;font:600 13px/1.4 var(--f-ui);align-self:center">${g.pics.length ? 'No pictures here.' : 'Pictures you upload land here, and in your picture library on the GM screen.'}</p>` : ''}</div>`,
      `<button type="button" class="btn ghost" data-a="closeSheet">${IC("left")}Back to the scene</button>`, {wide:true});
  }
  /* ---------------- scene picker (GM) ---------------- */
  case 'scene': {
    const d = v.ui.sd, tab = d.tab;
    /* the Pictures tab has two folders: the art that comes with Norne, and the GM's own uploads (opens on the one holding the current picture) */
    /* the Pictures tab shows only its two folders (the art that comes with Norne, the GM's own uploads); tapping one opens
       it in its own window, and picking a picture there brings you back here. The folder holding the current picture shows it */
    const pf = d.art && !d.place ? (g.pics.some(u => u.src === d.art) ? 'up' : N.ARTLIB.some(a => a.art === d.art) ? 'app' : null) : null;
    const fold = (k, name, n) => `<button type="button" data-a="sdFold" data-v="${k}" class="${pf === k ? 'has' : ''}">${pf === k ? `<i class="fpic">${N.scenePic({art:d.art})}</i>` : IC('folder')}<span>${name}<small>${pf === k ? 'In use · ' : ''}${n} ${n === 1 ? 'picture' : 'pictures'}</small></span>${IC("right")}</button>`;
    const pins = g.maps.flatMap(mp => mp.pins.filter(p => ['city','town','hood','region','tavern','landmark','shop','temple','nation'].includes(p.type)).map(p => ({map:mp.id, id:p.id, rx:p.rx, ry:p.ry, label:p.label, sub:p.sub ? `${p.sub} · ${mp.name}` : mp.name})));
    const pics = tab === 'recent' ? g.recent.map(r => ({...r, sub:r.where}))
      : tab === 'maps' ? pins.map(p => ({id:`pl:${p.map}:${p.id}`, title:p.label, sub:p.sub, place:{map:p.map, rx:p.rx, ry:p.ry}}))
      : [];
    const forwho = N.channelsFor('gm').filter(c => c !== 'gm'), has = g.scenes[d.ch], edit = has && d.mode === 'edit';
    /* a scene aspect can sit on someone in the scene (like a fight's situation aspect): the chat's player characters, its NPCs and one-offs */
    const onNames = [...new Set([...N.chPcs(d.ch).map(c => c.short), ...d.cast, ...d.extras.map(x => x.name), ...d.aspects.map(a => a.on).filter(Boolean)])];
    const aspOn = (a, i) => onNames.length ? `<select class="aspon-sel" id="sdao-${v.id}-${i}" data-i="sdAspOn" data-n="${i}" aria-label="Who “${esc(a.t)}” is on"><option value="">Whole scene</option>${onNames.map(n => `<option value="${esc(n)}" ${a.on === n ? 'selected' : ''}>On ${esc(n)}</option>`).join('')}</select>` : '';
    const body = `
      ${d.pend && d.pend.ch === d.ch && !has ? `<div class="note sdpend">${IC('scroll')}<span><b>This chat has no scene yet.</b> We filled in what your Narrator line says. Give the scene a name${d.art || d.place ? '' : ' and a picture'}, then start it: your line is sent right after.</span></div>` : ''}
      ${sdDraftsHtml(d)}
      ${has ? `<div class="seg sdmode" role="group" aria-label="Edit or start new"><button type="button" data-a="sdMode" data-v="edit" aria-pressed="${edit}">${IC('pen')}Edit this scene</button><button type="button" data-a="sdMode" data-v="new" aria-pressed="${!edit}">${IC('plus')}Start a new scene</button></div>
        <p class="muted" style="margin:-6px 0 0;font:600 12.5px/1.4 var(--f-ui)">${edit ? `Changes fix up “${esc(has.title)}” in place. No new scene line in the chat, and free invokes already spent stay spent.` : `“${esc(has.title)}” ends and a fresh scene starts in this chat.`}</p>` : ''}
      <div><h4>Who it’s for</h4><div class="forwho">${forwho.map(c => `<button type="button" data-a="sdFor" data-v="${c}" aria-pressed="${d.ch===c}">${c==='table'?`<span class="cic">${IC('users')}</span>Everyone`:c.startsWith('grp-')?`<span class="cic">${IC('whisper')}</span>${esc(N.chName(c,'gm'))}`:N.av(N.personObj(c.slice(3)),28)+esc(pName(c.slice(3)))+' only'}</button>`).join('')}</div></div>
      <div><div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;flex-wrap:wrap"><h4 style="margin:0">Picture</h4><div class="seg"><button type="button" data-a="sdTab" data-v="recent" aria-pressed="${tab==='recent'}">Recent</button><button type="button" data-a="sdTab" data-v="pics" aria-pressed="${tab==='pics'}">Pictures</button><button type="button" data-a="sdTab" data-v="maps" aria-pressed="${tab==='maps'}">Map places</button></div></div>
        ${tab==='pics' ? `<div class="sdfold" role="group" aria-label="Picture folders">${fold('app', 'Norne art', N.ARTLIB.length)}${fold('up', 'Your picture library', g.pics.length)}</div>` : ''}
        ${tab==='pics' ? '' : `<div class="thumbs">${pics.map(p => sdThumb(d, p)).join('')}
          ${tab==='recent' && !pics.length ? '<p class="muted" style="margin:0;font:600 13px/1.4 var(--f-ui)">Scenes you set show up here for one-tap reuse.</p>' : ''}
          ${tab==='maps' && !pics.length ? '<p class="muted" style="margin:0;font:600 13px/1.4 var(--f-ui)">No places on the maps yet.</p>' : ''}</div>`}
          ${d.art && !d.place ? `<div style="margin-top:10px"><button type="button" class="btn sm ghost fr-adj" data-a="sdFrame">${IC('fit')}Adjust framing</button></div>` : ''}</div>
      <div style="display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(180px,1fr))">
        <label class="field"><span>Scene name</span><input class="inp" id="sdt-${v.id}" data-i="sd" data-k="title" value="${esc(d.title)}" placeholder="e.g. A quiet back room"></label>
        <label class="field"><span>Where</span><input class="inp" id="sdw-${v.id}" data-i="sd" data-k="where" value="${esc(d.where)}" placeholder="Town or region"></label>
        <label class="field"><span>When (optional)</span><input class="inp" id="sdd-${v.id}" data-i="sd" data-k="date" value="${esc(d.date)}" placeholder="In-world day or time"></label>
        <label class="field"><span>Time of day (optional)</span><select class="inp" id="sdtod-${v.id}" data-i="sd" data-k="tod"><option value="">Not set</option>${N.TODS.map(([k, l]) => `<option value="${k}" ${d.tod === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      </div>
      ${(() => { /* where the scene is: players who are told see a beacon on their maps that opens country, city, then neighborhood */
        const L = d.loc || (d.loc = {c:'', t:'', n:''}), sel = (k, opts, none) => `<label class="field"><span>${N.LOCNAME[k]}${k === 'n' ? ' (optional)' : ''}</span><select class="inp" id="sdl${k}-${v.id}" data-i="sdLoc" data-k="${k}" ${opts.length ? '' : 'disabled'}><option value="">${none}</option>${opts.map(o => `<option value="${esc(N.locKey(o))}" ${L[k] === N.locKey(o) ? 'selected' : ''}>${esc(o.l)}</option>`).join('')}</select></label>`;
        const cs = N.locOpts('c', L), ts = N.locOpts('t', L), ns = N.locOpts('n', L), built = N.locBuild(L);
        const cName = cs.find(o => N.locKey(o) === L.c)?.l, tName = ts.find(o => N.locKey(o) === L.t)?.l;
        const why = !cs.length ? 'Mark the countries on a map as Nation pins to pick them here.'
          : L.c && !ts.length ? `${esc(cName)} doesn’t open a map yet. Edit the map, tap its pin and pick “Opens map”.`
          : L.t && !ns.length ? `${esc(tName)} has no neighborhood map, so it stops at the city. That’s fine.` : '';
        return `<div class="sdloc"><div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;flex-wrap:wrap"><h4 style="margin:0">Location</h4>${built ? `<button type="button" class="btn sm ghost" data-a="sdLocClear">Clear</button>` : ''}</div>
          <div style="display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(160px,1fr))">${sel('c', cs, 'Not set')}${sel('t', ts, L.c ? 'Pick a city' : '—')}${sel('n', ns, L.t ? 'None' : '—')}</div>
          ${why ? `<p class="muted" style="margin:6px 0 0;font:600 12.5px/1.4 var(--f-ui)">${why}</p>` : ''}
          ${built || N.G.party.map ? `<div style="display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));margin-top:10px">${built ? `<label class="field"><span>Came by</span><select class="inp" id="sdlby-${v.id}" data-i="sdLoc" data-k="by">${N.LOCBY.map(([k, l]) => `<option value="${k}" ${(L.by || 'road') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>` : ''}${N.G.party.map ? `<button type="button" class="toggle" data-a="sdLocSpot" aria-pressed="${!!L.s}" style="align-self:end">${IC('banner')}<span>Off the road, at the party banner</span><span class="sw"></span></button>` : ''}</div>` : ''}
          ${built ? `<button type="button" class="toggle" data-a="sdShare" aria-pressed="${d.share !== false}" style="margin-top:10px">${IC('pinL')}<span>Share location with players<small>${d.share !== false ? `They see a blinking beacon on their map at ${esc(N.locText(built))}.` : 'They don’t know where they are. No beacon on their map.'}</small></span><span class="sw"></span></button>` : ''}</div>`; })()}
      <div><h4>Scene aspects · tap the dots for free invokes</h4><div class="icards">${d.aspects.map((a,i) => `<span class="icard sdasp" style="--rot:${i%2?.7:-.7}deg;display:inline-flex;align-items:center;gap:6px">${esc(a.t)}${aspOn(a, i)}<button type="button" class="fi fib" data-a="sdAspFree" data-i="${i}" aria-label="Free invokes: ${a.free||0}" title="Free invokes">${a.free?'<i></i>'.repeat(a.free):'<em>0</em>'}</button><button type="button" class="xb" data-a="sdAspDel" data-i="${i}" aria-label="Remove ${esc(a.t)}">${IC('x')}</button></span>`).join('')}
        <span style="display:flex;gap:6px;flex:1;min-width:200px"><input class="inp" id="sda-${v.id}" data-i="sd" data-k="newAsp" value="${esc(d.newAsp||'')}" placeholder="Add an aspect" style="min-height:36px;padding:6px 12px"><button type="button" class="btn sm" data-a="sdAspAdd">${IC('plus')}Add</button></span></div></div>
      ${(() => { /* who's here: Speak as in this chat then lists only these NPCs (the rest stay one tap away). Kept in GM-only data */
        const all = N.voices(), q = (d.castQ || '').trim().toLowerCase(), shown = all.filter(n => !q || n.toLowerCase().includes(q) || d.cast.includes(n));
        if (!all.length) return '';
        return `<div><div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;flex-wrap:wrap"><h4 style="margin:0">NPCs in this scene${d.cast.length ? ` · ${d.cast.length}` : ''}</h4>${d.cast.length || d.extras.length ? `<button type="button" class="btn sm" data-a="sdCastNone">${IC('x')}Clear all NPCs</button>` : ''}</div>
          ${all.length > 10 ? `<div class="pop-find sd-find">${IC('search')}<input class="inp" id="sdcq-${v.id}" data-i="castQ" placeholder="Find an NPC" value="${esc(d.castQ || '')}" autocomplete="off"></div>` : ''}
          ${(() => { /* the GM's NPC folders from the Cast page: loose NPCs first, then each folder, closed until opened (or while searching) */
            const chip = n => { const npc = N.npcByName(n), many = N.npcPics(npc).length > 1, pk = d.cpics && d.cpics[n] && N.npcPics(npc).includes(d.cpics[n]) ? d.cpics[n] : npc?.portrait; return `<button type="button" data-a="sdCast" data-v="${esc(n)}" aria-pressed="${d.cast.includes(n)}"${d.picFor === n ? ' class="picking"' : ''}>${N.av({name:n, portrait:pk, color:'var(--c-npc)'}, 28)}${esc(n)}${many ? `<span class="manypics" title="Has ${N.npcPics(npc).length} pictures">${IC('image')}${N.npcPics(npc).length}</span>` : ''}${npc && npc.side && N.leadName(npc.lead) ? `<small>Sidekick of ${esc(N.leadName(npc.lead))}</small>` : ''}</button>`; };
            const dirOf = n => N.nd.of(N.npcByName(n)), dirs = N.nd.list().filter(([id]) => shown.some(n => N.nd.tree(id).includes(dirOf(n))));
            if (!dirs.length) return `<div class="forwho sdcast" role="group" aria-label="NPCs in this scene">${shown.map(chip).join('') || '<p class="muted" style="margin:0;font:600 13px/1.4 var(--f-ui)">No NPC by that name.</p>'}</div>`;
            const loose = shown.filter(n => !dirOf(n)), open = d.dirOpen || {};
            return `${loose.length ? `<div class="forwho sdcast" role="group" aria-label="NPCs not in a folder">${loose.map(chip).join('')}</div>` : ''}<div class="sddirs">${dirs.map(([id, , depth]) => {
              const dir = N.nd.byId(id), here = (() => { const l = shown.filter(n => dirOf(n) === id), o = N.nd.sort(l.map(N.npcByName).filter(Boolean)); return l.sort((a, b) => o.indexOf(N.npcByName(a)) - o.indexOf(N.npcByName(b))); })(), all = N.nd.npcs(id).map(n => n.name.trim()).filter(Boolean), on = all.filter(n => d.cast.includes(n)).length, isOpen = q || open[id];
              return `<div class="sddir" style="--dd:${depth}"><div class="sddir-h"><button type="button" class="sddir-t" data-a="sdDirTog" data-v="${esc(id)}" aria-expanded="${!!isOpen}">${IC('folder')}<span><b>${esc(dir.name)}</b><small>${on ? `${on} of ${all.length} here` : `${all.length} ${all.length === 1 ? 'NPC' : 'NPCs'}`}</small></span>${IC(isOpen ? 'caret' : 'right')}</button><button type="button" class="btn sm ghost" data-a="sdCastDir" data-v="${esc(id)}">${on === all.length ? 'Unpick all' : `Pick all ${all.length}`}</button></div>
                ${isOpen && here.length ? `<div class="forwho sdcast" role="group" aria-label="NPCs in ${esc(dir.name)}">${here.map(chip).join('')}</div>` : ''}</div>`; }).join('')}</div>`; })()}
          ${sdPicsHtml(d)}
          <p class="muted" style="margin:6px 0 0;font:600 12.5px/1.4 var(--f-ui)">${d.cast.length ? `Speak as in this chat lists only ${d.cast.length === 1 ? 'this NPC' : `these ${d.cast.length}`} and the Narrator. Everyone else is one tap away. Players don’t see this list.` : 'Pick who is here and Speak as lists only them. None picked lists no NPC cards; everyone else is still one tap away.'}</p></div>`; })()}
      <div><h4>One-off NPCs · only for this scene${d.extras.length ? ` · ${d.extras.length}` : ''}</h4>
        ${d.extras.length ? `<div class="sdones">${d.extras.map((x, i) => `<span class="sdone">${N.av({name:x.name, color:'var(--c-npc)'}, 28)}<span><b>${esc(x.name)}</b><small>${[Object.entries(x.skills || {}).map(([k, n]) => `${esc(k)} ${sgn(n)}`).join(' · ') || 'No skills', x.gold != null ? `${(+x.gold || 0).toLocaleString('en-US')} gold` : ''].filter(Boolean).join(' · ')}</small></span><button type="button" class="xb" data-a="sdOneDel" data-v="${i}" aria-label="Remove ${esc(x.name)}">${IC('x')}</button></span>`).join('')}</div>` : ''}
        <div class="sdone-add"><input class="inp" id="sdon-${v.id}" data-i="sd" data-k="oneName" value="${esc(d.oneName || '')}" placeholder="Name, e.g. The innkeeper" aria-label="One-off NPC name">
          <select class="inp" id="sdos-${v.id}" data-i="sd" data-k="oneSkill" aria-label="Skill"><option value="">No skill</option>${N.MUNDANE.map(k => `<option ${d.oneSkill === k ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select>
          <select class="inp" id="sdor-${v.id}" data-i="sd" data-k="oneRate" aria-label="Rating">${[-1,0,1,2,3,4,5,6,7,8].map(n => `<option value="${n}" ${(+d.oneRate || 0) === n ? 'selected' : ''}>${sgn(n)} ${ladderWord(n)}</option>`).join('')}</select>
          <input class="inp" id="sdog-${v.id}" type="number" inputmode="numeric" min="0" data-i="sd" data-k="oneGold" value="${esc(d.oneGold ?? '')}" placeholder="Gold" aria-label="Gold">
          <button type="button" class="btn sm" data-a="sdOneAdd">${IC('plus')}Add</button></div>
        <p class="muted" style="margin:6px 0 0;font:600 12.5px/1.4 var(--f-ui)">They show in Speak as and can roll or be rolled against in this chat. No NPC card is made, and they’re gone when the scene ends. Add the same name again to give them another skill or change their gold.</p></div>
      ${edit ? sdCopyHtml(d, forwho) : ''}
      ${edit ? '' : `<button type="button" class="toggle" data-a="sdPost" aria-pressed="${d.post}">${IC('scroll')}<span>Mark it in the chat<small>Adds a small “New scene” line so the log reads like chapters.</small></span><span class="sw"></span></button>`}`;
    const ok = d.title.trim() && (d.art || d.place), forName = d.ch === 'table' ? 'everyone' : esc(N.chName(d.ch, 'gm'));
    return sheet(edit ? 'Edit the scene' : has ? 'Start a new scene' : 'Set the scene', body,
      edit ? `<button type="button" class="btn danger" data-a="sheet" data-v="sceneEnd" style="flex:0 0 auto">${IC('stop')}End scene</button><button type="button" class="btn primary lg" data-a="sdSave" ${ok ? '' : 'disabled'}>${IC('check')}Save changes</button>`
           : `<button type="button" class="btn" data-a="sdDraftSave" ${d.title.trim() ? '' : 'disabled'} style="flex:0 0 auto">${IC('scroll')}${d.draft && (g.sdrafts || []).some(x => x.id === d.draft) ? '<span class="only-dt">Update draft</span><span class="only-ph">Update</span>' : '<span class="only-dt">Save as draft</span><span class="only-ph">Draft</span>'}</button><button type="button" class="btn primary lg sdgo" data-a="sdApply" ${ok ? '' : 'disabled'}>${IC('image')}<span>Start scene for ${forName}</span></button>`, {wide:true});
  }
  /* the time of day of the scene in this chat, changed in one tap while the scene runs (Jack, 2026-11-24) */
  case 'tod': {
    const ch = v.ui.ch === 'gm' ? 'table' : v.ui.ch, sc = g.scenes[ch]; if (!sc) return '';
    const cur = N.todOf(sc.tod) ? sc.tod : '';
    const btn = ([k, l, ic]) => `<button type="button" class="todpick" data-tod="${k}" data-a="todSet" data-v="${k}" aria-pressed="${cur === k}"><span class="todsw" style="background:var(--todbg)" aria-hidden="true"></span>${IC(ic)}<span>${l}</span></button>`;
    return sheet('Time of day', `<p class="muted" style="margin:0;font:600 13px/1.45 var(--f-ui)">For “${esc(sc.title)}” in ${ch === 'table' ? 'Everyone' : esc(N.chName(ch, 'gm'))}. It shows under the scene name and tints the screen for everyone in this chat. Change it whenever time moves on.</p>
      <div class="todgrid" role="group" aria-label="Time of day">${N.TODS.map(btn).join('')}</div>`,
      `<button type="button" class="btn ghost" data-a="todSet" data-v="" ${cur ? '' : 'disabled'}>${IC('x')}No time of day</button><button type="button" class="btn" data-a="closeSheet">Done</button>`);
  }
  case 'sceneEnd': {
    const ch = v.ui.sd?.ch || (v.ui.ch === 'gm' ? 'table' : v.ui.ch), sc = g.scenes[ch]; if (!sc) return '';
    const n = N.extrasOf(ch).length;
    return sheet(`End “${esc(sc.title)}”?`, `<p style="margin:0;font:500 15px/1.5 var(--f-ui);color:var(--ink-2)">The scene banner comes down in ${ch === 'table' ? 'Everyone' : esc(N.chName(ch, 'gm'))} and its aspects go with it.${n ? ` Its ${n === 1 ? 'one-off NPC is' : `${n} one-off NPCs are`} removed.` : ''} The chat itself stays. You can undo it for a few seconds.</p>`,
      `<button type="button" class="btn ghost" data-a="sheet" data-v="scene">Keep it</button><button type="button" class="btn danger" data-a="sdEnd" data-v="${esc(ch)}">${IC('stop')}End scene</button>`);
  }
  /* ---------------- GM screen / my hero on phones ---------------- */
  case 'gm': return sheet('GM screen', N.gmScreen(v).replace('<div class="gs">','<div class="gs" style="padding:0">'), '', {lead:`<span class="av narrav" style="--s:34px">${N.STAR}</span>`});
  case 'hero': return sheet('My character', N.heroQuick(v).replace('<div class="gs">','<div class="gs" style="padding:0">'));
  case 'tokRm': { const t = N.tokById(arg); if (!t) return ''; const nm = esc(N.tokName(t)), npc = t.kind === 'npc' && G().npcs.some(n => n.id === t.ref);
    return sheet(`Remove ${nm}?`, `<p style="margin:0;font:500 15px/1.5 var(--f-ui);color:var(--ink-2)">${nm} leaves the battlefield and the turn order for everyone.${npc ? ' Their NPC card stays in your cards.' : t.kind === 'pc' ? ' Their character card is not touched.' : ''}</p>`,
      `<button type="button" class="btn ghost" ${v.dev === 'phone' ? `data-a="sheet" data-v="tok" data-c="${t.id}"` : 'data-a="closeSheet"'}>Keep them</button><button type="button" class="btn danger" data-a="tokRemove" data-t="${t.id}">${IC('trash')}Remove from fight</button>`); }
  case 'tok': { const t = N.tokById(arg); return t ? sheet(esc(N.tokName(t)), N.tokCard(v, t)) : ''; }
  case 'zone': { const z = g.combat.zones.find(x => x.id === arg); return z ? sheet('Edit zone', N.zoneForm(v, z), `<button type="button" class="btn primary" data-a="closeSheet">Done</button>`) : ''; }
  /* ---------------- profile ---------------- */
  case 'profile': return profSheet(v);
  case 'players': {
    const rank = m => m.role === 'pending' ? 0 : /^p\d+$/.test(m.role) ? 1 : 2;
    const list = N.MEMBERS.filter(m => m.role !== 'gm').sort((a,b) => rank(a) - rank(b) || (a.t||0) - (b.t||0));
    const st = m => m.role === 'pending' ? 'Waiting to be let in' : m.role === 'removed' ? 'Removed' : N.seatsOf(m).length > 1 ? `${N.seatsOf(m).length} characters` : `Seat ${m.role.slice(1)}`;
    /* each of a player's characters is a seat of its own; the GM can add another or take an extra one away */
    const memSeats = m => { const ss = N.seatsOf(m);
      return `<div class="memseats">${ss.map(s => { const c = g.chars[g.P[s]?.char || 'pc' + s.slice(1)]; return `<span class="ms">${N.av({name:c?.built ? c.short : '?', portrait:c?.built ? c.portrait : null, color:g.P[s]?.color}, 24)}<b>${esc(c?.built ? c.short : 'No card yet')}</b><small>Seat ${s.slice(1)}${ss.length > 1 && s === m.role ? ' · playing now' : ''}</small>${ss.length > 1 && s !== m.role ? `<button type="button" class="ibtn sm" data-a="seatDrop" data-v="${m.uid}" data-s="${s}" aria-label="Take this character away" title="Take this character away">${IC('x')}</button>` : ''}</span>`; }).join('')}
        <button type="button" class="btn sm ghost" data-a="seatAdd" data-v="${m.uid}">${IC('plus')}Add a character</button></div>`; };
    const body = `<div class="members">${list.map(m => {
      const seated = /^p\d+$/.test(m.role), p = g.P[m.role];
      return `<div class="mem">${N.av({name:m.name,color:p?p.color:'var(--line-3)'},38)}<span style="min-width:0">${seated ? `<input class="inp" id="mem-${m.uid}-${v.id}" data-i="memName" data-v="${m.uid}" value="${esc(m.name)}" aria-label="Name the table sees" style="min-height:34px;padding:4px 10px;font-weight:800">` : `<b>${esc(m.name)}</b>`}<small>${esc(m.email || '')} · ${st(m)}</small></span>
        <div class="row">${seated ? `<button type="button" class="btn sm danger" data-a="reject" data-v="${m.uid}">${IC('trash')}Remove</button>`
          : `<button type="button" class="btn sm primary" data-a="admit" data-v="${m.uid}">${m.role==='removed'?'Let back in':'Let in'}</button>${m.role==='pending'?`<button type="button" class="btn sm ghost" data-a="reject" data-v="${m.uid}">Turn away</button>`:''}`}</div>${seated ? memSeats(m) : ''}</div>`; }).join('') || '<p class="muted" style="margin:0;font:600 14px/1.5 var(--f-ui)">No one else has signed in yet. Send your players the link to this page.</p>'}</div>
      <div class="note">${IC('info')}<span>Anyone with the link can sign in with Google, but only people you let in can see the campaign. Each gets a seat, an empty character card for you to fill, and a private chat with you. <b>Add a character</b> gives a player another one with its own card, chats and party; they switch between them from their profile.</span></div>`;
    return sheet('Players and sign-ins', body);
  }
  case 'import': return sheet('Import lore', `<div class="note">${IC('info')}Pick <b>norne-gm-lore.json</b>. It fills the World wiki and the maps, GM secrets included, and saves them for the whole table. Players only ever receive the parts they’re allowed to see.</div>
      <button type="button" class="thumb up" style="aspect-ratio:auto;min-height:120px;width:100%" data-a="importLore"><span>${IC('upload')}Choose the lore file</span></button>
      <p class="muted" style="margin:0;font:600 12.5px/1.4 var(--f-ui)">Entries and maps with the same name are replaced by the file’s version. Anything you made yourself stays. Loaded now: ${g.wiki.length} entries, ${g.maps.length} maps, ${g.maps.reduce((a,m)=>a+m.pins.filter(p=>p.type!=='party').length,0)} places.</p>`);
  case 'dms': {
    const ss = N.seats();
    const body = `<p class="muted" style="margin:0;font:600 13px/1.45 var(--f-ui)">New players start with only Everyone. Open a private chat with a player here when you need one. Closing it hides it from both of you; its messages are kept and come back if you open it again.</p>
      <div class="forwho">${ss.map(s => `<button type="button" data-a="dmSet" data-v="${s}" aria-pressed="${N.dmOn(s)}">${N.av(N.personObj(s), 28)}${esc(pName(s))}${N.dmOn(s) ? '' : `<small style="color:var(--ink-3);font-weight:600">· closed</small>`}</button>`).join('') || '<p class="muted" style="margin:0">No players yet.</p>'}</div>
      <p class="muted" style="margin:0;font:600 12.5px/1.45 var(--f-ui)">Highlighted players have a private chat with you. Automatic notes (a new character card, inventory changes, news) only go to an open one.</p>`;
    return sheet('Private chats', body, `<button type="button" class="btn primary lg" data-a="closeSheet">${IC('check')}Done</button>`);
  }
  /* personal notes (js/notes.js): the player's own folders and notes, private to them */
  /* music the GM plays in a chat (js/music.js) */
  /* Jake 2026-12-05: dramatic narration, a Minstrel song with lines that unveil on its moments (js/dramatic.js) */
  /* Jake 2026-12-29: a character's timeline (js/timeline.js) and the GM's Office Hours (js/officehours.js) */
  case 'tline': return N.tl ? sheet(N.tl.title(v), N.tl.html(v), N.tl.foot(v), {cls:'tl-sh', wide:true}) : '';
  case 'ofh': return N.oh ? sheet(N.oh.title(v), N.oh.html(v), N.oh.foot(v), {cls:'oh-sh'}) : '';
  case 'dram': return N.dn ? sheet(N.dn.title(v), N.dn.html(v), N.dn.foot(v), {cls:'dn-sheet', wide:true}) : '';
  /* Jake 2026-12-10: minigames (js/games.js): the GM's setup, and the table of one game (arg = its message) */
  case 'games': return N.mg && gm ? sheet(N.mg.setupTitle(v), N.mg.setupHtml(v), N.mg.setupFoot(v), {wide:true, cls:'mg-setup'}) : '';
  case 'game': { const m = N.mg && g.msgs.find(x => x.id === arg && x.kind === 'game'); return N.mg ? sheet(N.mg.title(v, m), N.mg.html(v, m), N.mg.foot(v, m), {wide:true, cls:'mg-sheet'}) : ''; }
  case 'music': return N.mu ? sheet(N.mu.title(v), N.mu.html(v), '', {cls:'mu-sheet'}) : '';
  /* State Affairs (js/statecraft.js): the GM's political and nation tool */
  case 'state': return N.sa && gm ? sheet(N.sa.title(v), N.sa.html(v), `<button type="button" class="btn primary" data-a="closeSheet">Done</button>`, {wide:true, cls:'sa-sheet'}) : '';
  case 'notes': return N.pn ? sheet(N.pn.title(v), N.pn.html(v, v.dev === 'desktop'), '', {wide:true, cls:'pn-sheet'}) : '';
  case 'search': {
    const q = v.ui.cq || '', all = v.ui.cqAll !== false;
    const body = `<div class="srch-top"><label class="search srch-q"><span class="vh">Search for</span>${IC('search')}<input class="inp" type="search" id="cq-${v.id}" data-i="chatQ" value="${esc(q)}" placeholder="Words, a name, a skill…" autocomplete="off" enterkeyhint="search"></label>
        <div class="seg"><button type="button" data-a="cqAll" data-v="1" aria-pressed="${all}">All chats</button><button type="button" data-a="cqAll" data-v="0" aria-pressed="${!all}">${esc(N.chName(v.ui.ch, v.role))}</button></div></div>
      <div class="srch-res" id="cqr-${v.id}">${N.chatSearchHtml(v)}</div>`;
    return sheet('Search the chats', body, '', {wide:true});
  }
  case 'export': {
    const ex = v.ui.exp;
    const out = N.buildExport(ex);
    const what = ex.what || 'log', ps = N.papers();
    const whatRow = `<div><h4>What to export</h4><div class="forwho">${[['log','Chat logs'],['wiki','Wiki'],['news','Newspapers']].map(([k,l]) => `<button type="button" data-a="expWhat" data-v="${k}" aria-pressed="${what === k}">${l}</button>`).join('')}</div></div>`;
    const fmt = `<div><h4>Format</h4><div class="forwho"><button type="button" data-a="expKind" data-v="json" aria-pressed="${!ex.json}" ${ex.json ? '' : 'disabled'}>Text (.md)</button><button type="button" data-a="expKind" data-v="json" aria-pressed="${!!ex.json}" ${ex.json ? 'disabled' : ''}>Data for an AI (.json)</button></div></div>`;
    const prev = `<div><h4>Preview</h4><textarea id="exOut" class="inp" readonly rows="10" style="font:500 12.5px/1.5 ui-monospace,Menlo,monospace;color:var(--ink-2)">${esc(out)}</textarea></div>`;
    const foot = `<button type="button" class="btn ghost" data-a="expCopy">${IC('copy')}Copy</button><button type="button" class="btn primary lg" data-a="expDl">${IC('download')}Download ${ex.json ? '.json' : '.md'}</button>`;
    if (what === 'wiki') return sheet('Export the wiki', `${whatRow}
      <div><h4>Categories</h4><div class="forwho">${N.cats().map(c => `<button type="button" data-a="expCat" data-v="${esc(c.name)}" aria-pressed="${ex.cats.has(c.name)}">${esc(c.name)} <small>${G().wiki.filter(e => e.cat === c.name).length}</small></button>`).join('')}</div></div>
      <div><h4>Include</h4><div class="forwho"><button type="button" data-a="expKind" data-v="wgm" aria-pressed="${!!ex.wgm}">GM-only entries and sections</button></div><small class="muted">Every entry says who can read it, and every section who it is for.</small></div>
      ${fmt}${prev}`, foot, {wide:true});
    if (what === 'news') return sheet('Export the newspapers', `${whatRow}
      <div><h4>Papers</h4><div class="forwho">${ps.map(p => `<button type="button" data-a="expPaper" data-v="${esc(p.name)}" aria-pressed="${ex.papers.has(p.name)}">${esc(p.name)} <small>${p.issues.length}</small></button>`).join('') || '<span class="muted">No papers yet.</span>'}</div><small class="muted">Every edition, oldest first, with who could read it.</small></div>
      ${fmt}${prev}`, foot, {wide:true});
    const body = `${whatRow}<div><h4>Chats</h4><div class="forwho">${N.channelsFor('gm', true).map(c => `<button type="button" data-a="expCh" data-v="${c}" aria-pressed="${ex.ch.has(c)}">${esc(N.chName(c,'gm'))}</button>`).join('')}</div></div>
      <div><h4>When</h4><div class="forwho">${[['all','Everything'],['day','Last 24 hours'],['week','Last 7 days'],['last','Since the last scene']].map(([k,l]) => `<button type="button" data-a="expWhen" data-v="${k}" aria-pressed="${ex.when === k}">${l}</button>`).join('')}</div>
        <div class="exrange"><label class="field"><span>From</span><input class="inp" type="datetime-local" data-i="expFrom" value="${esc(ex.from || '')}"></label><label class="field"><span>To</span><input class="inp" type="datetime-local" data-i="expTo" value="${esc(ex.to || '')}"></label></div>
        <small class="muted" id="exWhen">${esc(N.cap1(N.expRangeWords(ex)))}. Leave a box empty for no limit on that side.</small></div>
      <div><h4>Include</h4><div class="forwho">${[['rp','Roleplay'],['roll','Rolls'],['meta','Meta']].map(([k,l]) => `<button type="button" data-a="expKind" data-v="${k}" aria-pressed="${!!ex[k]}">${l}</button>`).join('')}</div></div>
      <div><h4>Format</h4><div class="forwho"><button type="button" data-a="expKind" data-v="json" aria-pressed="${!ex.json}" ${ex.json ? '' : 'disabled'}>Text (.md)</button><button type="button" data-a="expKind" data-v="json" aria-pressed="${!!ex.json}" ${ex.json ? 'disabled' : ''}>Data for an AI (.json)</button></div><small class="muted">The JSON keeps every fight as its own block with its rolls and results. Meta includes pictures, GIF links and Dev Notes. Logs omit picture files and typed fight chat. Use the chat archive before wiping.</small></div>
      <div><h4>Preview · for your notes, or to paste into an AI for a session summary</h4><textarea id="exOut" class="inp" readonly rows="10" style="font:500 12.5px/1.5 ui-monospace,Menlo,monospace;color:var(--ink-2)">${esc(out)}</textarea></div>`;
    return sheet('Export the log', body, `<button type="button" class="btn ghost" data-a="expCopy">${IC('copy')}Copy</button><button type="button" class="btn primary lg" data-a="expDl">${IC('download')}Download ${ex.json ? '.json' : '.md'}</button>`, {wide:true});
  }
  case 'rollCard': {
    const m = G().msgs.find(x => x.id === arg); if (!m || m.kind !== 'roll') return '';
    const keep = v._lastRoll; v._lastRoll = m.id; const had = v.ui.folded.has(m.id), was = v.ui.folded.get(m.id); v.ui.folded.delete(m.id);
    const card = N.rRoll(v, m).replace(/<button type="button" class="ibtn sm" data-a="fold"[\s\S]*?<\/button>/, '');
    v._lastRoll = keep; if (had) v.ui.folded.set(m.id, was);
    return sheet(`${esc(m.roll.who)}’s roll`, `<div class="rollcard">${card}</div>`, `<button type="button" class="btn primary" data-a="closeSheet">Done</button>`);
  }
  case 'gmFight': return sheet(`${N.kw().W} controls`, N.gmFightBody(v), '');
  case 'fightRec': {
    const st = G().msgs.find(m => (m.kind === 'combat' || m.kind === 'fight') && m.cid === arg);
    return sheet(st ? `The fight: ${esc(st.text || '')}` : 'The fight', N.fightRecHtml(v, arg), `<button type="button" class="btn primary" data-a="closeSheet">Done</button>`, {wide:true});
  }
  case 'credits': return sheet('Art credits', N.creditsHtml(), '', {wide:true});
  case 'myFace': {
    const c = N.charOf(v.role); if (!c) return '';
    const cur = c.portrait, own = cur && !PORTRAITS.includes(cur) ? N.faceUrl(cur) : null;
    const face = (src, on, attrs, label, css='') => `<button type="button" ${attrs} aria-pressed="${on}"${label ? ` aria-label="${label}"` : ''}><span class="av" style="--c:var(--gold)"><img src="${esc(src)}" alt="" loading="lazy" style="${css}"></span></button>`;
    return sheet('Your picture', `<p class="muted" style="margin:0;font:600 13px/1.4 var(--f-ui)">Shown next to everything ${esc(c.short)} says and on your card. Pick one or upload your own.</p>
      <div class="facegrid">${own ? face(own, true, 'data-a="closeSheet"', 'Your current picture', N.frameCss(cur)) : ''}${PORTRAITS.map(p => face(N.FACE(p), cur === p, `data-a="myFace" data-v="${p}"`, '')).join('')}<button type="button" data-a="myFaceUp" class="up"><span class="av">${IC('upload')}</span><span>Upload</span></button></div>`,
      `${cur ? `<button type="button" class="btn ghost" data-a="myFaceNone">${IC('trash')}No picture</button>` : ''}${own ? `<button type="button" class="btn ghost" data-a="myFaceFrame">${IC('fit')}Adjust</button>` : ''}<button type="button" class="btn primary" data-a="closeSheet">Done</button>`);
  }
  case 'pcDel': {
    const c = g.chars[arg];
    return sheet(`Delete ${esc(c.short)}’s card?`, `<p style="margin:0;font:500 15px/1.5 var(--f-ui);color:var(--ink-2)">The card goes back to empty. ${esc(pName(c.player))} keeps their seat and you can make a new card any time.</p>`,
      `<button type="button" class="btn ghost" data-a="closeSheet">Keep it</button><button type="button" class="btn danger" data-a="pcDelete" data-v="${c.id}">${IC('trash')}Delete card</button>`);
  }
  case 'npcDel': {
    const n = g.npcs.find(x => x.id === arg); if (!n) return '';
    return sheet(`Delete ${esc(n.name)}?`, `<p style="margin:0;font:500 15px/1.5 var(--f-ui);color:var(--ink-2)">The card is removed. Tokens already in a fight stay.</p>`,
      `<button type="button" class="btn ghost" data-a="closeSheet">Keep it</button><button type="button" class="btn danger" data-a="npcDelGo" data-v="${n.id}">${IC('trash')}Delete</button>`);
  }
  case 'cbEnd': { const K = N.kw(), k = N.cbKind(), c = k === 'challenge' && N.chalCount();
    if (g.combat.test) return sheet(`End the test ${K.w}?`, '<p>The board and its rolls will be cleared. Campaign card edits, transfers and regular chat will stay.</p>',
      '<button type="button" class="btn ghost" data-a="closeSheet">Keep going</button><button type="button" class="btn danger" data-a="cbEndGo">End test</button>');
    return sheet(`End the ${K.w}?`, `<p style="margin:0;font:500 15px/1.5 var(--f-ui);color:var(--ink-2)">${k === 'challenge' ? `${c.ok} of ${c.all} roll${c.all === 1 ? '' : 's'} succeeded${c.done < c.all ? `, ${c.all - c.done} not rolled` : ''}. That goes in the chat. ` : k === 'contest' ? `The final score goes in the chat. ` : ''}Zones and tokens are cleared for everyone. Stress and consequences stay on the character cards.</p>`,
      `<button type="button" class="btn ghost" data-a="closeSheet">${k === 'fight' ? 'Keep fighting' : 'Keep going'}</button><button type="button" class="btn danger" data-a="cbEndGo">${IC('stop')}End the ${K.w}</button>`); }
  /* the GM sets the turn order by hand: move people up and down, then save (Jake) */
  case 'cbOrder': {
    const cb = g.combat, ids = (v.ui.ordDraft || []).filter(id => N.tokById(id)), notice = cb.tokens.some(t => t.init != null);
    const row = (id, i) => { const t = N.tokById(id); return `<div class="ord-row"><span class="n">${i + 1}</span>${N.av(N.tokObj(t), 30)}<span class="nm"><b>${esc(N.tokName(t))}</b>${t.init != null ? `<small>Notice roll ${sgn(t.init)}</small>` : ''}</span>
      <button type="button" class="ibtn sm" data-a="ordMove" data-v="${id}" data-d="-1" aria-label="Move ${esc(N.tokName(t))} up" ${i ? '' : 'disabled'}>${IC('caret').replace('<svg', '<svg style="rotate:180deg"')}</button><button type="button" class="ibtn sm" data-a="ordMove" data-v="${id}" data-d="1" aria-label="Move ${esc(N.tokName(t))} down" ${i < ids.length - 1 ? '' : 'disabled'}>${IC('caret')}</button></div>`; };
    return sheet('Turn order', `<p class="muted" style="margin:0;font:600 13px/1.4 var(--f-ui)">${cb.phase === 'notice' ? 'Skip the Notice roll and put everyone in order yourself.' : 'Move people up and down. Whoever is acting now keeps the turn.'} Anyone added later goes at the end.</p>
      <div class="ord-list">${ids.map(row).join('') || '<p class="muted">Put someone on the board first.</p>'}</div>
      ${cb.ord && notice ? `<button type="button" class="btn sm ghost" data-a="ordNotice" style="justify-self:start">${IC('undo')}Back to the Notice roll order</button>` : ''}`,
      `<button type="button" class="btn ghost" data-a="closeSheet">Cancel</button><button type="button" class="btn primary" data-a="ordSave" ${ids.length ? '' : 'disabled'}>${IC('check')}Save the order</button>`);
  }
  /* teams: the two sides every fight has plus any extra the GM adds (three-way fights and contests), and who is on which */
  case 'cbTeams': {
    const cb = g.combat, tms = N.teams(), toks = cb.tokens;
    const head = tm => `<div class="team-h" style="--tc:${tm.col}"><i></i><input class="inp" id="tmn-${tm.id}-${v.id}" data-i="teamName" data-k="${tm.id}" value="${esc(tm.name)}" aria-label="Team name">${tm.extra ? `<button type="button" class="ibtn sm" data-a="teamDel" data-v="${tm.id}" aria-label="Remove ${esc(tm.name)}" title="Remove this team (its people go back to their usual side)">${IC('trash')}</button>` : ''}</div>`;
    const who = t => `<div class="team-p">${N.av(N.tokObj(t), 28)}<b>${esc(N.tokName(t))}</b><span class="tk-teams">${tms.map(tm => `<button type="button" class="tchip" style="--tc:${tm.col}" data-a="tokTeam" data-t="${t.id}" data-v="${tm.id}" aria-pressed="${N.sideOf(t) === tm.id}" aria-label="${esc(N.tokName(t))}: ${esc(tm.name)}"><i></i>${esc(tm.name)}</button>`).join('')}</span></div>`;
    return sheet('Teams', `<p class="muted" style="margin:0;font:600 13px/1.4 var(--f-ui)">Every ${N.kw().w} has the players’ side and ${N.cbKind() === 'fight' ? 'the foes' : 'the rivals'}. Add a team for a three-way ${N.kw().w} or more. Tap a name to rename it.</p>
      <div class="team-list">${tms.map(head).join('')}<button type="button" class="btn sm ghost" data-a="teamAdd" style="justify-self:start">${IC('plus')}Add a team</button></div>
      ${toks.length ? `<div><h4>Who is on which team</h4><div class="team-ps">${toks.map(who).join('')}</div></div>` : ''}`, `<button type="button" class="btn primary" data-a="closeSheet">${IC('check')}Done</button>`);
  }
  case 'addFoe': return sheet(`Add to the ${N.kw().w}`, `<p class="muted" style="margin:0;font:600 13px/1.4 var(--f-ui)">${N.f3x() && N.gfx().f3d ? 'They start in zone 1. Pick their zone in the list.' : g.combat.zones.length?'They appear in the first zone. Drag them where they belong.':'Draw a zone first, then place them.'}</p>${N.foeList(true, v)}
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn ghost" data-a="npcNew" style="flex:1">${IC('plus')}Make a new NPC</button>${N.cbKind() !== 'challenge' ? `<button type="button" class="btn" data-a="crowdNew" data-place="1" style="flex:1">${IC('users')}Add a crowd</button>` : ''}</div>`);
  /* Jake (2026-11-19): a crowd, many identical people fighting as one NPC. The GM sets one member's skills and gear
     (or copies them from an NPC card) and how many there are; each member past the first adds +1 to every skill */
  case 'cbCrowd': {
    const d = v.ui.crowd; if (!d || !gm) return '';
    const g2 = G(), ch = N.fightCh(), n = Math.max(1, d.n | 0), kind = N.cbKind(), tn = g2.combat.tn || {};
    const srcs = [...(g2.scenes[ch] ? N.extrasOf(ch).map(x => [`once:${x.id}`, x.name, 'One-off · this scene']) : []), ...g2.npcs.map(x => [`npc:${x.id}`, x.name, x.type === 'nameless' ? 'Nameless' : 'NPC card']), ...g2.foes.map((x, i) => [`foe:${i}`, x.name, 'Built earlier'])];
    const sides = [['foe', tn.foe || (kind === 'fight' ? 'Foe' : 'Rival')], ['ally', tn.ally || 'Ally'], ...N.teams().filter(x => x.extra).map(x => [x.id, x.name])];
    const top = Object.entries(d.skills).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const prev = top.length ? `With ${n}: ${top.map(([k, x]) => `${esc(k)} ${sgn(x + n - 1)}`).join(' · ')}${n > 1 ? ` · every other skill ${sgn(n - 1)}` : ''}.` : `With ${n}: every skill ${sgn(n - 1)}.`;
    const body = `<p class="muted" style="margin:0;font:600 13px/1.45 var(--f-ui)">Many people who fight as one. Set up <b>one</b> of them, then say how many. Each one past the first adds +1 to every skill. A hit from the crowd uses one member’s weapon. Shifts that land on the crowd kill that many of them, and each one lost takes 1 off its skills.</p>
      ${srcs.length ? `<label class="field"><span>Start from (optional) · copies skills and gear</span><select class="inp" id="crf-${v.id}" data-i="crFrom"><option value="">Nobody, I’ll set them</option>${srcs.map(([k, l, sub]) => `<option value="${esc(k)}" ${d.from === k ? 'selected' : ''}>${esc(l)} · ${esc(sub)}</option>`).join('')}</select></label>` : ''}
      <div class="cr-top"><label class="field"><span>Name</span><input class="inp" id="crn-${v.id}" data-i="cr" data-k="name" value="${esc(d.name)}" placeholder="e.g. Town guards" maxlength="40" autocomplete="off"></label>
        <div class="field"><span>How many</span><div class="cr-n"><button type="button" class="btn sm" data-a="crN" data-d="-1" aria-label="One fewer" ${n <= 2 ? 'disabled' : ''}>${IC('minus')}</button><b>${n}</b><button type="button" class="btn sm" data-a="crN" data-d="1" aria-label="One more" ${n >= N.CROWD_MAX ? 'disabled' : ''}>${IC('plus')}</button></div></div></div>
      <div><h4>Skills of one member</h4>${skillLadder(v, d, 'crSkill', 'crSkillDel', RUNGS)}<p class="muted cr-prev">${prev}</p></div>
      <div><h4>Gear of one member</h4><div style="display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(150px,1fr))">${N.GEARS.map(([k, l]) => `<label class="field"><span>${l}</span>${N.gearSelect(`cr${k}-${v.id}`, `data-i="cr" data-k="${k}"`, d[k])}</label>`).join('')}</div></div>
      ${kind !== 'challenge' ? `<div><h4>Team</h4><div class="seg" role="group" aria-label="Team">${sides.map(([k, l]) => `<button type="button" data-a="crSide" data-v="${esc(k)}" aria-pressed="${d.side === k}">${esc(l)}</button>`).join('')}</div></div>` : ''}`;
    return sheet('Add a crowd', body, `<button type="button" class="btn ghost" data-a="closeSheet" style="flex:0 0 auto">Cancel</button><button type="button" class="btn primary lg" data-a="crowdAdd" ${d.name.trim() ? '' : 'disabled'}>${IC('users')}Add ${n} ${esc(d.name.trim() || 'to the fight')}</button>`);
  }
  case 'cbAspect': return sheet('Situation aspects', `<p class="muted" style="margin:0;font:600 13px/1.4 var(--f-ui)">Something true about this fight, like the weather, the ground or a fire. Shown on the board for everyone, and anyone can invoke it.${g.combat.aspects.some(a => !a.boost) ? ' Tap one to remove it.' : ''}</p>
      <div class="icards">${g.combat.aspects.map((a,i)=>a.boost ? '' : `<button type="button" class="icard" data-a="cbAspDel" data-i="${i}" title="Tap to remove">${a.on ? `<span class="k">On ${esc(a.on)}</span>` : ''}${esc(a.t)}${a.free?`<span class="fi">${'<i></i>'.repeat(a.free)}</span>`:''}</button>`).join('')}</div>
      <label class="field"><span>New aspect</span><input class="inp" id="cba-${v.id}" data-i="cbAsp" value="${esc(v.ui.cbAsp||'')}" placeholder="e.g. Fog Off the River"></label>
      ${(() => { const toks = g.combat.tokens.filter(t => t.zone && !t.out), on = v.ui.cbAspOn && toks.find(t => t.id === v.ui.cbAspOn);
        return toks.length ? `<div><h4>On someone (optional)</h4><div class="forwho aspon" role="group" aria-label="Put it on someone"><button type="button" data-a="cbAspOn" data-v="" aria-pressed="${!on}"><span class="cic">${IC('cards')}</span>The whole fight</button>${toks.map(t => `<button type="button" data-a="cbAspOn" data-v="${t.id}" aria-pressed="${on === t}">${N.av(N.tokObj(t), 28)}${esc(N.tokName(t))}</button>`).join('')}</div>
          <p class="muted" style="margin:6px 0 0;font:600 12.5px/1.4 var(--f-ui)">${on ? `Pinned to ${esc(N.tokName(on))}, like <i>On Fire</i> or <i>Pinned Under the Cart</i>. It shows on their card, and anyone can still invoke it.` : 'Leave it on the whole fight, or pin it to one fighter.'}</p></div>` : ''; })()}
      <div class="seg"><button type="button" data-a="cbAspFree" data-v="0" aria-pressed="${!v.ui.cbAspFree}">No free invoke</button><button type="button" data-a="cbAspFree" data-v="1" aria-pressed="${v.ui.cbAspFree==1}">1 free</button><button type="button" data-a="cbAspFree" data-v="2" aria-pressed="${v.ui.cbAspFree==2}">2 free</button></div>`,
      `<button type="button" class="btn primary" data-a="cbAspAdd">${IC('plus')}Add situation aspect</button>`);
  /* the GM gives a fighter a boost by hand: a free invoke for its owner that fades after their next two rolls (or lasts until used) */
  case 'cbBoost': {
    const cb = g.combat, toks = cb.tokens.filter(t => t.zone && !t.out), own = v.ui.cbBo && toks.find(t => t.id === v.ui.cbBo), on = v.ui.cbBoOn && toks.find(t => t.id === v.ui.cbBoOn);
    const bs = cb.aspects.map((a,i) => [a,i]).filter(([a]) => a.boost && a.t);
    const pick = (act, sel, list, none) => `<div class="forwho aspon" role="group">${none ? `<button type="button" data-a="${act}" data-v="" aria-pressed="${!sel}"><span class="cic">${IC('cards')}</span>${none}</button>` : ''}${list.map(t => `<button type="button" data-a="${act}" data-v="${t.id}" aria-pressed="${sel === t}">${N.av(N.tokObj(t), 28)}${esc(N.tokName(t))}</button>`).join('')}</div>`;
    return sheet('Give a boost', `<p class="muted" style="margin:0;font:600 13px/1.4 var(--f-ui)">A boost is one free invoke for one fighter. Only they can use it, and it’s gone once they do.${bs.length ? ' Tap a boost below to take it away.' : ''}</p>
      ${bs.length ? `<div class="icards">${bs.map(([a,i]) => `<button type="button" class="icard boost" data-a="cbBoDel" data-i="${i}" title="Tap to take it away"><span class="k">Boost · ${esc(a.by)}${a.on ? ` · on ${esc(a.on)}` : ''}</span><span>${N.emoText(N.marks(esc(a.t)))}</span><span class="fi"><i></i></span></button>`).join('')}</div>` : ''}
      ${toks.length ? `<div><h4>Who gets it</h4>${pick('cbBoPick', own, toks)}</div>
      <label class="field"><span>Name the boost</span><input class="inp" id="cbbn-${v.id}" data-i="cbBoName" value="${esc(v.ui.cbBoName||'')}" placeholder="e.g. Off Balance, Higher Ground"></label>
      <div><h4>On someone (optional)</h4>${pick('cbBoOn', on, toks.filter(t => t !== own), 'Nobody in particular')}
        <p class="muted" style="margin:6px 0 0;font:600 12.5px/1.4 var(--f-ui)">${on ? `It shows on ${esc(N.tokName(on))}’s card, like <i>Off Balance</i> after a shove.` : 'Pin it to the fighter it works against, or leave it loose.'}</p></div>
      <div><h4>How long it lasts</h4><div class="seg"><button type="button" data-a="cbBoLast" data-v="2" aria-pressed="${v.ui.cbBoLast !== 0}">Their next 2 rolls</button><button type="button" data-a="cbBoLast" data-v="0" aria-pressed="${v.ui.cbBoLast === 0}">Until they use it</button></div></div>`
        : `<p class="muted" style="margin:0">Put someone in a zone first.</p>`}`,
      toks.length ? `<button type="button" class="btn primary" data-a="cbBoGive" ${own ? '' : 'disabled'}>${IC('sparkle')}${own ? `Give ${esc(N.tokName(own))} the boost` : 'Pick who gets it'}</button>` : '');
  }
  /* ---------------- character editor (GM) ---------------- */
  case 'pcEdit': return sheet(v.ui.pd.isNew ? `Make ${esc(pName(v.ui.pd.player))}’s card` : `Edit ${esc(v.ui.pd.short)}’s card`, N.textTools(v, true) + pcEditor(v), `<button type="button" class="btn ghost" data-a="closeSheet" style="flex:0 0 auto">Cancel</button><button type="button" class="btn primary lg" data-a="pcSave" ${v.ui.pd.name.trim()?'':'disabled'}>${IC('check')}${v.ui.pd.isNew?'Save and send to '+esc(pName(v.ui.pd.player)):'Save card'}</button>`, {wide:true});
  case 'npcNew': return sheet(v.ui.nd.edit ? `Edit ${esc(v.ui.nd.name || 'NPC')}` : v.ui.nd.copyOf ? 'Copy as NPC' : 'New NPC', N.textTools(v, true) + (v.ui.nd.copyOf && !v.ui.nd.edit ? `<div class="note">${IC('info')}Everything from ${esc(N.G.chars[v.ui.nd.copyOf]?.short || 'the character')}’s sheet is filled in. Change anything, then Save NPC. The character’s own sheet doesn’t change.</div>` : '') + npcEditor(v), `<button type="button" class="btn ghost" data-a="closeSheet" style="flex:0 0 auto">Cancel</button><button type="button" class="btn primary lg" data-a="npcSave" ${v.ui.nd.name.trim()?'':'disabled'}>${IC('check')}Save NPC</button>`, {wide:true});
  case 'wEdit': {
    const d = v.ui.wd;
    return sheet(d.id ? 'Edit entry' : 'New wiki entry', `${N.textTools(v, true)}<div style="display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(220px,1fr))">
        <label class="field"><span>Title</span><input class="inp" id="wdt-${v.id}" data-i="wd" data-k="title" value="${esc(d.title)}" placeholder="Name of the person, place or thing"></label>
        <label class="field"><span>Category</span><select class="inp" id="wdc-${v.id}" data-i="wd" data-k="cat">${[...new Set([...N.catNames(g.wiki), d.cat])].filter(Boolean).map(c => `<option ${d.cat===c?'selected':''}>${esc(c)}</option>`).join('')}</select></label></div>
      <label class="field"><span>One-line summary</span><input class="inp" id="wds-${v.id}" data-i="wd" data-k="summary" value="${esc(d.summary)}" placeholder="Shown in lists and at the top"></label>
      <label class="field"><span>Facts box, one per line as “Label: value”</span><textarea class="inp" id="wdi-${v.id}" data-i="wd" data-k="info" rows="3" placeholder="Ruler: …">${esc(d.info)}</textarea></label>
      <div><h4>Pictures · a flag, a portrait, a sketch</h4><div class="wpics">${d.imgs.map((p, i) => `<div class="wpic"><button type="button" class="wpth" data-a="wdImgFrame" data-v="${i}" aria-label="Adjust framing" title="Adjust framing">${N.wikiImg(p.src)}<span>${IC('fit')}</span></button><input class="inp" id="wdp${i}-${v.id}" data-i="wd" data-k="cap" data-n="${i}" value="${esc(p.cap || '')}" placeholder="Caption (optional)" aria-label="Caption"><span class="wpic-b">${carOut(d, p, -1, i)}<button type="button" class="ibtn" data-a="wdImgDel" data-v="${i}" aria-label="Remove this picture">${IC('trash')}</button></span></div>`).join('')}
        <button type="button" class="btn" data-a="wdImgAdd" style="justify-self:start">${IC('upload')}Add a picture from your device</button>${carEd(v, d, -1)}</div></div>
      <label class="field"><span>Text · blank line between paragraphs · link entries with [[Title]]</span><textarea class="inp" id="wdb-${v.id}" data-i="wd" data-k="body" rows="8">${esc(d.body)}</textarea></label>
      <div class="wparts"><h4>Sections</h4>${(d.parts || []).map((p, i) => { const to = p.to || 'all', seg = (val, ic, l) => `<button type="button" data-a="wdPartTo" data-n="${i}" data-v="${val}" aria-pressed="${to === val}">${IC(ic)}${l}</button>`;
        return `<div class="wpart${to === 'gm' ? ' gmo' : ''}">
          <div class="wpart-h"><input class="inp" id="wdph${i}-${v.id}" data-i="wd" data-k="ph" data-n="${i}" value="${esc(p.h)}" placeholder="Heading, e.g. History" aria-label="Section heading">${i ? `<button type="button" class="ibtn" data-a="wdPartUp" data-n="${i}" aria-label="Move this section up" title="Move up">${IC('caret').replace('<svg', '<svg style="transform:rotate(180deg)"')}</button>` : ''}<button type="button" class="ibtn" data-a="wdPartDel" data-v="${i}" aria-label="Remove this section">${IC('trash')}</button></div>
          <textarea class="inp" id="wdpt${i}-${v.id}" data-i="wd" data-k="pt" data-n="${i}" rows="4" placeholder="${to === 'gm' ? 'Only you will ever see this' : 'Section text · link entries with [[Title]]'}" aria-label="Section text">${esc(p.text)}</textarea>
          <div class="wpics">${(p.imgs || []).map((x, j) => `<div class="wpic"><button type="button" class="wpth" data-a="wdPartImgFrame" data-n="${i}" data-v="${j}" aria-label="Adjust framing" title="Adjust framing">${N.wikiImg(x.src)}<span>${IC('fit')}</span></button><input class="inp" id="wdpc${i}-${j}-${v.id}" data-i="wd" data-k="pcap" data-n="${i}" data-x="${j}" value="${esc(x.cap || '')}" placeholder="Caption (optional)" aria-label="Caption"><span class="wpic-b">${carOut(p, x, i, j)}<button type="button" class="ibtn" data-a="wdPartImgDel" data-n="${i}" data-v="${j}" aria-label="Remove this picture">${IC('trash')}</button></span></div>`).join('')}
            <button type="button" class="btn sm" data-a="wdPartImgAdd" data-n="${i}" style="justify-self:start">${IC('upload')}Add a picture to this section</button>${carEd(v, p, i)}</div>
          <div class="wpart-to"><span class="lbl">Who reads it</span><div class="seg" role="group" aria-label="Who reads this section">${seg('all', 'users', 'Everybody')}${seg('some', 'eye', 'Some players')}${seg('gm', 'lock', 'GM only')}</div></div>
          ${to === 'some' ? `<div class="forwho" role="group" aria-label="Which players">${N.seats().map(st => `<button type="button" data-a="wdPartWho" data-n="${i}" data-v="${st}" aria-pressed="${p.see.includes(st)}">${N.av(N.personObj(st),28)}${esc(pName(st))}</button>`).join('')}</div>` : ''}
          <p class="muted" style="margin:0;font:600 12.5px/1.4 var(--f-ui)">${to === 'all' ? 'Everybody who can read the entry reads this section.' : to === 'gm' ? 'Only you see this section. Players never get it.' : p.see.length ? `Only ${esc(N.namesList(p.see))} ${p.see.length > 1 ? 'see' : 'sees'} this section. Everyone else reading the entry never gets it.` : 'Nobody picked yet, so only you see it.'}</p></div>`; }).join('')}
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn" data-a="wdPartAdd">${IC('plus')}Add a section</button><button type="button" class="btn" data-a="wdImport">${IC('upload')}Import lore into this entry</button></div>
        <p class="muted" style="margin:0;font:600 12.5px/1.4 var(--f-ui)">Import lore reads Word (.docx), .txt or .md files from your device. Each heading in the file becomes a section here, starting as GM only so nothing slips out. Check them, pick who reads each, then Save.</p></div>
      <div><h4>Who can read the entry</h4>${N.audPick('wdAud', d, 'wiki')}</div>`,
      `${d.id ? `<button type="button" class="btn danger" data-a="sheet" data-v="wDel" data-c="${esc(d.id)}" style="flex:0 0 auto" aria-label="Delete this entry">${IC('trash')}<span class="only-dt">Delete</span></button>` : ''}<button type="button" class="btn ghost" data-a="closeSheet" style="flex:0 0 auto">Cancel</button><button type="button" class="btn primary lg" data-a="wSave" ${d.title.trim()?'':'disabled'}>${IC('check')}Save entry</button>`, {wide:true});
  }
  /* a PC or NPC card opened from a link (N.xl): the GM sees the whole card, a player their own card or what was revealed to them */
  case 'card': {
    const c = g.chars[arg], n = !c && gm && g.npcs.find(x => x.id === arg), mine = N.charOf(v.role), k = !gm && !(c && c.id === mine?.id) && g.known?.[arg];
    const body = gm ? (c ? N.sheetBody(v, c) : n ? N.npcBody(v, n) : '') : c && c.id === mine?.id ? N.sheetBody(v, c) : k?.name ? N.knownBody(v, k) : '';
    if (!body) return '';
    return sheet(esc(c ? (c.built ? c.name : pName(c.player) + '’s card') : n ? n.name : k.name), `<div class="sheetv cardv">${body}</div>`, '', {wide:true});
  }
  case 'wDel': {
    const e = g.wiki.find(x => x.id === arg); if (!e) return '';
    return sheet(`Delete “${esc(e.title)}”?`, `<p style="margin:0;font:500 15px/1.5 var(--f-ui);color:var(--ink-2)">The entry is removed for everyone, secret notes included. Links to it turn back into plain text. You can undo it for a few seconds.</p>`,
      `<button type="button" class="btn ghost" data-a="closeSheet">Keep it</button><button type="button" class="btn danger" data-a="wDelGo" data-v="${esc(e.id)}">${IC('trash')}Delete entry</button>`);
  }
  /* ---------------- wiki categories (GM) ---------------- */
  case 'wCats': {
    const rows = v.ui.cd, names = rows.filter(r => !r.del).map(r => r.name.trim());
    const dup = names.some((n, i) => !n || names.indexOf(n) !== i);
    const body = `<p class="muted" style="margin:0;font:600 13px/1.4 var(--f-ui)">Rename, reorder or remove categories, and pick an icon for each. Renaming moves its entries along with it.</p>
      <div class="catsed">${rows.map((r, i) => {
        const n = r.from ? g.wiki.filter(e => e.cat === r.from).length : 0;
        if (r.del) return `<div class="catrow del"><span class="ci">${IC(r.ic)}</span><span style="flex:1;min-width:0"><b>${esc(r.from || r.name)}</b><small>${n ? `Removed. Its ${n} ${n>1?'entries move':'entry moves'} to` : 'Removed'}</small>${n ? `<select class="inp" id="cdto${i}-${v.id}" data-i="cdTo" data-n="${i}" style="min-height:34px;padding:4px 10px;margin-top:6px">${rows.filter(x => !x.del && x.name.trim()).map(x => `<option ${r.to===x.name.trim()?'selected':''}>${esc(x.name.trim())}</option>`).join('')}</select>` : ''}</span><button type="button" class="btn sm ghost" data-a="cdDel" data-i="${i}">${IC('undo')}Keep</button></div>`;
        return `<div class="catrow"><button type="button" class="ci" data-a="cdIcon" data-i="${i}" aria-label="Change icon" aria-expanded="${v.ui.cdIc===i}">${IC(r.ic)}</button>
          <span style="flex:1;min-width:0"><input class="inp" id="cdn${i}-${v.id}" data-i="cd" data-n="${i}" value="${esc(r.name)}" aria-label="Category name" placeholder="Category name" style="min-height:38px;padding:6px 12px"><small>${n ? `${n} ${n>1?'entries':'entry'}` : 'No entries yet'}</small></span>
          <button type="button" class="ibtn sm" data-a="cdMove" data-i="${i}" data-d="-1" aria-label="Move up" ${i?'':'disabled'}>${IC('caret').replace('<svg','<svg style="rotate:180deg"')}</button><button type="button" class="ibtn sm" data-a="cdMove" data-i="${i}" data-d="1" aria-label="Move down" ${i<rows.length-1?'':'disabled'}>${IC('caret')}</button><button type="button" class="ibtn sm" data-a="cdDel" data-i="${i}" aria-label="Remove category">${IC('trash')}</button>
          ${v.ui.cdIc===i ? `<div class="icgrid">${N.CATICONS.map(k => `<button type="button" data-a="cdIc" data-i="${i}" data-v="${k}" aria-pressed="${r.ic===k}" aria-label="${k}">${IC(k)}</button>`).join('')}</div>` : ''}</div>`;
      }).join('')}</div>
      <button type="button" class="btn sm ghost" data-a="cdAdd" style="justify-self:start">${IC('plus')}Add a category</button>
      ${dup ? `<div class="note">${IC('info')}Every category needs its own name.</div>` : ''}`;
    return sheet('Wiki categories', body, `<button type="button" class="btn ghost" data-a="closeSheet" style="flex:0 0 auto">Cancel</button><button type="button" class="btn primary lg" data-a="cdSave" ${dup||!names.length?'disabled':''}>${IC('check')}Save categories</button>`);
  }
  /* ---------------- map settings (GM) ---------------- */
  /* ---------------- open a second chat beside this one (desktop) ---------------- */
  case 'split2': {
    const chs = N.channelsFor(v.role).filter(c => c !== v.ui.ch && c !== 'gm');
    return sheet('Open another chat beside this one', `<p class="muted" style="margin:0;font:600 13px/1.45 var(--f-ui)">Both chats stay open side by side. Click in either one to talk there; the x at the top of a chat closes it.</p>
      <div class="split-list">${chs.map(c => `<button type="button" class="opt" data-a="split2Go" data-v="${esc(c)}">${N.chanIcon(v, c)}<span><b>${esc(N.chName(c, v.role))}</b><small>${esc(N.chSub(c, v.role))}</small></span></button>`).join('') || '<p class="muted">No other chats yet.</p>'}</div>`,
      `<button type="button" class="btn ghost" data-a="closeSheet">Cancel</button>`);
  }
  case 'mapSet': {
    const m = g.maps.find(x => x.id === arg); if (!m) return '';
    return sheet('Map settings', `<label class="field"><span>Map name</span><input class="inp" id="mpn-${v.id}" data-i="mapName" data-v="${esc(m.id)}" value="${esc(m.name)}"></label>
      <label class="field"><span>Folder</span><div style="display:flex;gap:8px"><select class="inp" id="mpf-${v.id}" data-i="mapFolder" data-v="${esc(m.id)}" style="flex:1;min-width:0"><option value="">No folder (top of the list)</option>${N.dirList().map(([id, name]) => `<option value="${esc(id)}" ${N.mapDirOf(m) === id ? 'selected' : ''}>${esc(name)}</option>`).join('')}</select><button type="button" class="btn ghost" data-a="mdOpen" data-map="${esc(m.id)}" data-in="${esc(N.mapDirOf(m) || '')}" style="flex:0 0 auto">${IC('plus')}New folder</button></div></label>
      <label class="field"><span>Map level</span><select class="inp" id="mpl-${v.id}" data-i="mapLvl" data-v="${esc(m.id)}"><option value="" ${N.mapLvl(m) ? '' : 'selected'}>No level</option>${N.MLVLS.map(([k, l]) => `<option value="${k}" ${N.mapLvl(m) === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <div class="mprep"><h4>Map picture<small>Swap in an edited picture. Every place on the map stays where it is.</small></h4><div class="mprep-r">${N.mapThumb(m.src) ? `<img src="${N.mapThumb(m.src)}" alt="">` : `<span class="mprep-ph">${IC('mapL')}</span>`}<span class="mprep-t"><b>${m.w} × ${m.h}</b><small>${m.pins.length} place${m.pins.length === 1 ? '' : 's'} on it</small></span><button type="button" class="btn sm" data-a="mapReplace" data-v="${esc(m.id)}">${IC('image')}Replace picture</button></div></div>
      <div class="revgrp"><button type="button" class="revrow" data-a="mapDef" data-m="${esc(m.id)}" aria-pressed="${!!m.def}"><span class="rck">${IC('check')}</span><span><b>Default map</b><small>${m.def ? 'Players open the Maps tab on this map.' + (N.audOf(m, 'map') === '*' ? '' : ` Anyone who can’t see it gets ${esc(N.G.maps.find(x => x !== m && N.audOf(x, 'map') === '*' && N.mapLvl(x) === 'world')?.name || 'the first map they can see')} instead.`) : `Players open the Maps tab on ${esc(N.defMap(false)?.name || 'the first map')}. Tick to make it this one.`}</small></span></button></div>
      <div><h4>Who sees this map</h4>${N.audPick('mapAud', m, 'map')}</div>
      <div class="note">${IC('info')}When you press Done you can choose whether to tell the players you shared it with. Places on the map have their own setting: tap a place while editing to pick who sees it.</div>`,
      `<button type="button" class="btn danger" data-a="sheet" data-v="mapDel" data-c="${esc(m.id)}" style="flex:0 0 auto">${IC('trash')}Delete map</button><button type="button" class="btn primary" data-a="closeSheet">Done</button>`);
  }
  /* ---------------- who sees one place on a map (GM) ---------------- */
  case 'pinSet': {
    const [mi, pi] = String(arg || '').split('|'), m = g.maps.find(x => x.id === mi), p = m && m.pins.find(x => x.id === pi); if (!p) return '';
    const ma = N.audOf(m, 'map'), out = N.audSeats(p, 'pin').filter(s => !N.audSeats(m, 'map').includes(s));
    return sheet(`Who sees ${esc(p.label)}`, `<div><h4>Who sees this place</h4>${N.audPick('pinAud', p, 'pin')}</div>
      ${out.length ? `<div class="note">${IC('warn')}${esc(N.namesList(out))} can’t see the ${esc(m.name)} map yet. Share the map with them too, or they won’t see this place.</div>` : ''}
      <div class="note">${IC('info')}${ma === '*' ? 'Every player sees this map.' : ma === 'gm' ? 'This map is hidden from every player.' : `This map is shared with ${esc(N.audLabel(m, 'map').replace(/^Only /, ''))}.`} When you press Done you can choose whether to tell the players who can now see this place.</div>`,
      `<button type="button" class="btn primary" data-a="closeSheet">Done</button>`);
  }
  /* ---------------- reveal parts of a card to single players (GM) ---------------- */
  case 'reveal': {
    const c = g.chars[arg], n = !c && g.npcs.find(x => x.id === arg), card = c ? N.withX(c) : n; if (!card) return '';
    const seats = N.seats().filter(st => !c || st !== c.player);
    if (!seats.includes(v.ui.revSeat)) v.ui.revSeat = seats[0];
    const st = v.ui.revSeat, keys = N.revKeys(card, N.revOf(arg, st)), parts = N.revParts(card, !!c), name = c ? c.short || c.name : n.name;
    if (!st) return sheet(`Reveal ${esc(name)}`, `<div class="quiet"><div class="art"></div><p>No other players yet.</p></div>`);
    const groups = [...new Set(parts.map(p => p.g))];
    /* a field with aliases (NPCs, and PCs since Nov 25): the GM also picks what this player is told, the truth or one alias */
    const als = p => N.aliases(card, p.k), asId = p => N.asOf(keys, p.k), asV = p => als(p).find(a => a.id === asId(p));
    /* an NPC with other pictures: which one this player is shown */
    /* several can be ticked (Jake): the first ticked is their portrait, the others show on the card as other pictures */
    const pics = N.npcPics(card), picOn = N.picVals(card, keys), picN = picOn.length;
    const picRow = p => `<div class="revas">${row0({...p, v:!picN ? 'No picture' : picN > 1 ? `${picN} pictures` : picOn[0] === card.portrait ? p.v : 'Another picture'})}<div class="revpics" role="group" aria-label="Which pictures ${esc(pName(st))} sees">${pics.map((x, i) => `<button type="button" data-a="revPic" data-v="${esc(N.picKey(x))}" aria-pressed="${picOn.includes(x)}" aria-label="${i ? 'Picture ' + (i + 1) : 'Main portrait'}">${N.av({name:card.name, portrait:x, color:c ? c.color : 'var(--c-npc)'}, 48)}${picN > 1 && x === picOn[0] ? `<span class="pfirst">${IC('star')}</span>` : ''}<small>${x === card.portrait ? 'Main' : 'Picture ' + (i + 1)}</small></button>`).join('')}</div><small class="revpics-n">Tick more than one to show them several. The first ticked in this row${picN > 1 ? ' (star)' : ''} is the portrait they see.</small></div>`;
    const row0 = (p, raw) => `<button type="button" class="revrow" data-a="revTog" data-v="${esc(p.k)}" aria-pressed="${keys.includes(p.k)}"><span class="rck">${IC('check')}</span><span><b>${esc(p.l)}</b><small>${!raw && asV(p) ? `Alias: ${esc(p.k === 'age' ? 'Age ' + asV(p).v : asV(p).v)}` : esc(p.v)}</small></span></button>`;
    /* names (Jake): several can be ticked; the first ticked is the name they know them by, the rest are “also known as” */
    const nmIds = N.nameIds(keys).filter(x => x === '~' || als({k:'name'}).some(a => a.id === x)), nmOn = !keys.includes('name') ? [] : nmIds.length ? nmIds : ['~'];
    const nmV = N.nameVals(card, keys.includes('name') ? keys : []);
    const nameRow = p => `<div class="revas">${row0({...p, v:keys.includes('name') ? (nmV.length > 1 ? `Known as ${nmV[0]} · also ${nmV.slice(1).join(', ')}` : nmOn[0] === '~' ? p.v : 'Known as ' + (nmV[0] || '…')) : p.v}, 1)}<div class="seg asseg multi" role="group" aria-label="Names ${esc(pName(st))} knows">${[{id:'~', v:card.name || card.short || 'Their name', t:1}, ...als(p)].map(a => `<button type="button" data-a="revAs" data-v="name" data-n="${a.t ? '' : esc(a.id)}" aria-pressed="${nmOn.includes(a.id)}">${nmOn.length > 1 && nmOn[0] === a.id ? IC('star') : IC(a.t ? 'check' : 'mask')}${a.t ? 'The truth · ' : ''}${esc(a.v)}</button>`).join('')}</div><small class="revpics-n">Tick more than one if they know several names. The first ticked${nmOn.length > 1 ? ' (star)' : ''} is the name they know them by; the others show as “Also known as”.</small></div>`;
    const row = p => p.k === 'pic' && pics.length > 1 ? picRow(p) : p.k === 'name' && als(p).length ? nameRow(p) : !als(p).length ? row0(p) : `<div class="revas">${row0(p)}<div class="seg asseg" role="group" aria-label="What ${esc(pName(st))} is told"><button type="button" data-a="revAs" data-v="${p.k}" data-n="" aria-pressed="${!asV(p)}">${IC('check')}The truth</button>${als(p).map(a => `<button type="button" data-a="revAs" data-v="${p.k}" data-n="${esc(a.id)}" aria-pressed="${asId(p) === a.id}">${IC('mask')}${esc(a.v)}</button>`).join('')}</div></div>`;
    const body = `<div><h4>To</h4><div class="forwho" role="group" aria-label="Player">${seats.map(s2 => `<button type="button" data-a="revSeat" data-v="${s2}" aria-pressed="${s2 === st}">${N.av(N.personObj(s2),28)}${esc(pName(s2))}${N.revCount(arg, s2) ? ` <span class="tag" style="height:16px">${N.revCount(arg, s2)}</span>` : ''}</button>`).join('')}</div></div>
      <div class="revgrp"><h4>How ${esc(pName(st))} knows them</h4><div class="seg metseg" role="group" aria-label="How they know them">${Object.entries(N.MET).map(([x, l]) => `<button type="button" data-a="revMet" data-v="${x}" aria-pressed="${N.metOf(keys) === x}">${IC(x === 'met' ? 'hand' : 'chat')}${l}</button>`).join('')}</div><small class="metnote">${N.metOf(keys) ? 'Tap it again to clear it.' : 'Not marked yet. The player sees what you pick here and can’t change it.'}</small></div>
      ${groups.map(gr => `<div class="revgrp${gr === 'Skills' || gr === 'Weapons and armor' ? ' tight' : ''}"><h4>${gr}</h4>${parts.filter(p => p.g === gr).map(row).join('')}</div>`).join('')}
      <div class="note">${IC('info')}${keys.includes('name') ? `${esc(pName(st))} sees the parts ticked here under Character.` : `${esc(pName(st))} sees nothing about ${esc(name)} until you tick Name.`} When you press Done you can choose whether to send them a note. Adding someone to a scene never reveals them. Untick a part to hide it again.</div>`;
    const all = parts.length && parts.every(p => keys.includes(p.k));
    return sheet(`Reveal ${esc(name)}`, body, `<button type="button" class="btn ghost" data-a="revAll" data-v="${all ? '' : '1'}" style="flex:0 0 auto">${all ? 'Hide everything' : 'Reveal everything'}</button><button type="button" class="btn primary" data-a="closeSheet">${IC('check')}Done</button>`);
  }
  /* ---------------- after a reveal: send the players a note (and a ping)? (GM) ---------------- */
  case 'tellAsk': {
    const t = v.ui.tellAsk; if (!t) return '';
    const n = t.items.filter(it => it.on).length;
    const row = (it, i) => `<button type="button" class="revrow" data-a="tellTog" data-v="${i}" aria-pressed="${it.on}" ${it.ok ? '' : 'disabled'}><span class="rck">${IC('check')}</span>${it.to === '*' ? '' : N.av(N.personObj(it.to), 28)}<span><b>${it.to === '*' ? 'Everyone' : esc(pName(it.to))}</b><small>${it.ok ? esc(it.text) : 'Your private chat with them is closed, so they can’t get a note.'}</small></span></button>`;
    return sheet('Send notifications?', `<p class="muted" style="margin:0;font:600 13.5px/1.45 var(--f-ui)">Saved. Should the players get a note in chat about it? Their phones ping if they have notifications on.</p>
      <div class="revgrp">${t.items.map(row).join('')}</div>`,
      `<button type="button" class="btn ghost" data-a="tellSkip">Don’t send</button><button type="button" class="btn primary" data-a="tellGo" ${n ? '' : 'disabled'}>${IC('send')}Send${n > 1 ? ` ${n} notes` : ''}</button>`);
  }
  case 'mapDir': {
    const md = v.ui.md; if (!md) return '';
    const dir = md.id && N.dirById(md.id), n = dir ? N.dirCount(dir.id, () => true) : 0;
    const body = `<label class="field"><span>Folder name</span><input class="inp" id="mdn-${v.id}" data-i="md" data-k="name" value="${esc(md.name)}" placeholder="e.g. Riverlands" autocomplete="off"></label>
      <label class="field"><span>Inside</span><select class="inp" id="mdi-${v.id}" data-i="md" data-k="in"><option value="">Nothing (top of the maps list)</option>${N.dirList(md.id).map(([id, name]) => `<option value="${esc(id)}" ${md.in === id ? 'selected' : ''}>${esc(name)}</option>`).join('')}</select></label>
      <div class="note">${IC('info')}${md.map ? 'The map goes into the new folder.' : 'Players see a folder only when it holds a map they can see.'}</div>`;
    return sheet(dir ? `The ${esc(dir.name)} folder` : 'New map folder', body,
      `${dir ? `<button type="button" class="btn danger" data-a="mdDel" data-v="${esc(dir.id)}" style="flex:0 0 auto" title="${n ? `Its ${n} ${n === 1 ? 'map moves' : 'maps move'} up a level` : ''}">${IC('trash')}Delete</button>` : ''}<button type="button" class="btn ghost" data-a="${md.map ? 'sheet' : 'closeSheet'}" ${md.map ? `data-v="mapSet" data-c="${esc(md.map)}"` : ''}>Cancel</button><button type="button" class="btn primary" data-a="mdSave" ${md.name.trim() ? '' : 'disabled'}>${IC('check')}${dir ? 'Save' : 'Make folder'}</button>`);
  }
  case 'npcDir': {
    const nf = v.ui.nf; if (!nf) return '';
    const dir = nf.id && N.nd.byId(nf.id), n = dir ? N.nd.npcs(dir.id).length : 0;
    const body = `<label class="field"><span>Folder name</span><input class="inp" id="nfn-${v.id}" data-i="nf" data-k="name" value="${esc(nf.name)}" placeholder="e.g. Drinkhold" autocomplete="off"></label>
      <label class="field"><span>Inside</span><select class="inp" id="nfi-${v.id}" data-i="nf" data-k="in"><option value="">Nothing (top of the NPC list)</option>${N.nd.list(nf.id).map(([id, name]) => `<option value="${esc(id)}" ${nf.in === id ? 'selected' : ''}>${esc(name)}</option>`).join('')}</select></label>
      <div class="note">${IC('info')}Only you see NPC folders. They show up when you pick who is in a scene, too. Move an NPC into a folder from Edit on its card.</div>`;
    return sheet(dir ? `The ${esc(dir.name)} folder` : 'New NPC folder', body,
      `${dir ? `<button type="button" class="btn danger" data-a="nfDel" data-v="${esc(dir.id)}" style="flex:0 0 auto" title="${n ? `Its ${n} ${n === 1 ? 'NPC moves' : 'NPCs move'} up a level` : ''}">${IC('trash')}Delete</button>` : ''}<button type="button" class="btn ghost" data-a="closeSheet">Cancel</button><button type="button" class="btn primary" data-a="nfSave" ${nf.name.trim() ? '' : 'disabled'}>${IC('check')}${dir ? 'Save' : 'Make folder'}</button>`);
  }
  /* Jake: the Encounter Wheel. The GM fills one or more wheels with possible encounters, then spins one secretly or for the players */
  case 'wheel': {
    if (!gm) return '';
    const L = g.wheels || [], w = L.find(x => x.id === v.ui.whSel) || L[0], ch = v.ui.ch === 'gm' ? 'gm' : v.ui.ch;
    const pick = L.length > 1 || w ? `<div class="chips itc-chips wh-pick" role="group" aria-label="Wheels">${L.map(x => `<button type="button" class="cchip" data-a="whPick" data-v="${esc(x.id)}" aria-current="${x === w}">${IC('wheel')}${esc(x.name || 'Encounters')} <small>${x.items.length}</small></button>`).join('')}<button type="button" class="cchip" data-a="whNew">${IC('plus')}New wheel</button></div>` : '';
    if (!w) return sheet('Encounter wheel', `<div class="quiet wh-empty"><span class="wh-big">${IC('wheel')}</span><p>Fill a wheel with the encounters that could happen, like Bandits on the road, A lost merchant or Wolves at night. Then spin it, secretly or for the players to watch.</p><button type="button" class="btn primary" data-a="whNew">${IC('plus')}Make a wheel</button></div>`, `<button type="button" class="btn" data-a="closeSheet">Close</button>`);
    const items = w.items.map(x => [x.t.trim(), x.w || 1, N.wheelCol(x.c)]).filter(x => x[0]);
    const last = v.ui.whRes && g.msgs.find(x => x.id === v.ui.whRes);
    /* a slice's colour: the swatch opens a palette under the row (Jake 2026-12-01). Its automatic hue follows its place among the filled ones */
    let at = 0;
    const row = (x) => { const on = !!x.t.trim(), i = on ? at++ : at, c = N.wheelCol(x.c), open = v.ui.whCol === x.id;
      const sw = `<button type="button" class="wh-sw${c ? ' set' : ''}" data-a="whCol" data-v="${esc(x.id)}" aria-expanded="${open}" aria-label="Slice colour${c ? '' : ' (automatic)'}" title="Pick this slice’s colour"></button>`;
      const pal = open ? `<div class="wh-pal" role="group" aria-label="Slice colour"><button type="button" class="wh-c auto" data-a="whColSet" data-v="${esc(x.id)}" data-c="" aria-pressed="${!c}" title="Automatic">Auto</button>${N.WHEEL_COLS.map(([h, nm]) => `<button type="button" class="wh-c" style="--fill:${h}" data-a="whColSet" data-v="${esc(x.id)}" data-c="${h}" aria-pressed="${c === h}" aria-label="${nm}" title="${nm}"></button>`).join('')}<label class="wh-c own" title="Any colour"><input type="color" data-i="whC" data-k="${esc(x.id)}" value="${c || '#888888'}" aria-label="Any colour">${IC('plus')}</label></div>` : '';
      return `<div class="wh-item"><div class="wh-row" style="--h:${N.wheelHue(i, items.length)}${c ? `;--fill:${c}` : ''}">${sw}<input class="inp" id="wht-${esc(x.id)}-${v.id}" data-i="whT" data-k="${esc(x.id)}" value="${esc(x.t)}" placeholder="e.g. Bandits block the road" maxlength="60" autocomplete="off" aria-label="Encounter ${i + 1}">
      <span class="wh-wt" role="group" aria-label="How likely"><button type="button" class="ibtn sm" data-a="whW" data-v="${esc(x.id)}" data-d="-1" aria-label="Less likely" ${(x.w || 1) <= 1 ? 'disabled' : ''}>${IC('minus')}</button><b title="Slices on the wheel">×${x.w || 1}</b><button type="button" class="ibtn sm" data-a="whW" data-v="${esc(x.id)}" data-d="1" aria-label="More likely" ${(x.w || 1) >= 5 ? 'disabled' : ''}>${IC('plus')}</button></span>
      <button type="button" class="ibtn sm" data-a="whDel" data-v="${esc(x.id)}" aria-label="Remove this encounter">${IC('trash')}</button></div>${pal}</div>`; };
    const body = `${pick}
      <div class="wh-grid"><div class="wh-left">
        <label class="field"><span>Wheel name</span><input class="inp" id="whn-${v.id}" data-i="whName" value="${esc(w.name || '')}" placeholder="e.g. Forest road at night" maxlength="40" autocomplete="off"></label>
        <div><h4>Encounters <small>${items.length}</small></h4><div class="wh-list">${w.items.map(x => row(x)).join('')}</div>
          <div class="shop-acts"><button type="button" class="btn sm" data-a="whAdd">${IC('plus')}Add an encounter</button><button type="button" class="btn sm" data-a="whCopy" data-v="${esc(w.id)}">${IC('copy')}Copy this wheel</button><button type="button" class="btn sm ghost" data-a="whRm" data-v="${esc(w.id)}">${IC('trash')}Delete this wheel</button></div>
          <p class="muted wh-tip">× is how many slices it gets: ×3 comes up three times as often as ×1. Tap a colour square to colour that slice.</p></div>
      </div><div class="wh-right">
        ${last && last.wheel ? N.wheelCard(last, true) : items.length ? `<div class="wheelm idle"><div class="wh-w"><span class="wh-ptr"></span><div class="wh-rot">${N.wheelSvg(items, 200)}</div></div></div>` : `<div class="note">${IC('info')}Add at least two encounters to spin.</div>`}
      </div></div>`;
    const ok = items.length >= 2;
    const foot = `<button type="button" class="btn" data-a="whSpin" data-v="secret" ${ok ? '' : 'disabled'}>${IC('eyeoff')}Spin secretly</button><button type="button" class="btn primary" data-a="whSpin" data-v="show" ${ok && ch !== 'gm' ? '' : 'disabled'} title="${ch === 'gm' ? 'Open a players’ chat to spin it for them' : ''}">${IC('wheel')}Spin for ${ch === 'gm' ? 'the players' : esc(N.chName(ch, 'gm'))}</button>`;
    return sheet('Encounter wheel', body, foot, {wide:true});
  }
  /* Jake: one picture (floor) of a map with several: rename it, or delete it with the pins on it (the first picture is the map's own) */
  /* Jake: a player's own folders for the characters they know (only they see them) */
  case 'kdirs': {
    if (!N.pn || !N.pn.on(v)) return '';
    const kd = N.pn.kd(v.role), who = v.ui.kdAssign && g.known?.[v.ui.kdAssign], n = id => Object.values(kd.of).filter(x => x === id).length;
    const rows = kd.dirs.map(d => `<div class="kd-row">${IC('folder')}<input class="inp" data-i="kdName" data-k="${esc(d.id)}" value="${esc(d.name)}" maxlength="30" autocomplete="off" aria-label="Folder name"><small>${n(d.id)}</small><button type="button" class="ibtn sm" data-a="kdDel" data-v="${esc(d.id)}" aria-label="Delete the ${esc(d.name)} folder">${IC('trash')}</button></div>`).join('');
    const body = `${who ? `<p class="muted" style="margin:0;font:600 14px/1.45 var(--f-ui)">Make a folder for ${esc(who.name)}.</p>` : `<p class="muted" style="margin:0;font:600 14px/1.45 var(--f-ui)">Sort the characters you know into folders, like Allies, Suspects or Port Naris. Only you see them. Pick a folder on a character’s card.</p>`}
      ${rows ? `<div class="kd-list">${rows}</div>` : ''}
      <div class="kd-new"><input class="inp" id="kdn-${v.id}" placeholder="New folder name" maxlength="30" autocomplete="off" enterkeyhint="done" data-enter="kdAdd"><button type="button" class="btn${who || !rows ? ' primary' : ''}" data-a="kdAdd">${IC('plus')}${who ? 'Make and file' : 'Add folder'}</button></div>`;
    return sheet(who ? 'New folder' : 'My folders', body, `<button type="button" class="btn${who ? '' : ' primary'}" data-a="closeSheet">${who ? 'Cancel' : 'Done'}</button>`);
  }
  case 'mapFloor': {
    const m = gm && g.maps.find(x => x.id === arg); if (!m) return '';
    const f = N.mapFl(v, m), n = m.pins.filter(p => (p.fl || '') === (f ? f.id : '')).length;
    const body = `<label class="field"><span>Name of this picture</span><input class="inp" id="mfl-${v.id}" data-i="mapFlName" data-c="${esc(m.id)}" data-f="${f ? esc(f.id) : ''}" value="${esc(N.flName(m, f))}" placeholder="e.g. Ground floor, Cellar, Upstairs" maxlength="40" autocomplete="off"></label>
      <p class="muted" style="margin:0;font:600 13px/1.45 var(--f-ui)">${n} pin${n === 1 ? '' : 's'} on this picture. Pins you add go on the picture you’re looking at. Players with this map see every picture and step through them with the arrows.</p>
      ${f ? '' : `<div class="note">${IC('info')}This is the map’s own picture, so it can’t be deleted here. Use Replace picture to change it.</div>`}`;
    return sheet(`${esc(m.name)} · ${esc(N.flName(m, f))}`, body, `${f ? `<button type="button" class="btn danger" data-a="mapFlDel" data-c="${esc(m.id)}" data-f="${esc(f.id)}" style="flex:0 0 auto">${IC('trash')}Delete picture</button>` : ''}<button type="button" class="btn primary" data-a="closeSheet">Done</button>`);
  }
  case 'mapDel': {
    const m = g.maps.find(x => x.id === arg); if (!m) return '';
    const n = m.pins.filter(p => p.type !== 'party').length, party = m.pins.some(p => p.type === 'party');
    return sheet(`Delete the ${esc(m.name)} map?`, `<p style="margin:0;font:500 15px/1.5 var(--f-ui);color:var(--ink-2)">The map${n ? ` and its ${n} ${n>1?'places':'place'}` : ''} are removed for everyone.${party ? ' The party banner is on this map, so it goes too.' : ''} ${String(m.src||'').startsWith('fs:') ? 'Its picture is deleted after a few seconds, so you can still undo.' : ''} Importing the lore file again brings back the atlas maps.</p>`,
      `<button type="button" class="btn ghost" data-a="closeSheet">Keep it</button><button type="button" class="btn danger" data-a="mapDelGo" data-v="${esc(m.id)}">${IC('trash')}Delete map</button>`);
  }
  /* ---------------- the GM's item catalog: everything that exists in the world, ready to hand out ---------------- */
  case 'items': {
    if (!gm) return '';
    const all = N.catItems(), q = (v.ui.itQ || '').trim().toLowerCase(), k = v.ui.itK || '', cl = v.ui.itC || '';
    const hit = it => !q || [it.name, it.d, it.gm, N.itemKind(it.kind)[1], N.itemPath(it)].some(x => String(x || '').toLowerCase().includes(q));
    const inK = it => !k || N.itemKind(it.kind)[0] === k;
    const list = all.filter(it => inK(it) && (!cl || (it.cls || '') === cl) && hit(it));
    const count = kk => all.filter(it => N.itemKind(it.kind)[0] === kk && hit(it)).length;
    const kinds = N.ITEMK.filter(([kk]) => count(kk) || kk === k);
    /* a kind with classes (Jake's lists) gets a second row to narrow it to one class */
    const classes = k ? [...new Set(all.filter(it => inK(it) && it.cls).map(it => it.cls))] : [];
    const row = it => { const [, kl] = N.itemKind(it.kind), gs = N.itemGears(it);
      return `<div class="itc-row">${N.itemPic(it)}
        <span class="itc-t"><b>${N.emoText(N.marks(esc(it.name)))}</b><small>${esc(it.cls ? [it.sub, it.disc].filter(Boolean).join(' · ') || kl : kl)}${gs.map(([kk, l, ic]) => ` <span class="itc-g" title="${l}">${IC(ic)}+${+it[kk]}</span>`).join('')}${it.silver ? ' <span class="itc-tag">Silver</span>' : ''}</small>${it.d && !it.cls ? `<span class="itc-d">${N.emoText(N.marks(esc(it.d)))}</span>` : ''}${it.gm ? `<span class="itc-gm">${lockIc}${N.emoText(N.marks(esc(it.gm)))}</span>` : ''}${N.invPv(v, it.name)}</span>
        <span class="itc-a"><button type="button" class="btn sm" data-a="itGive" data-v="${esc(it.id)}">${IC('hand')}Give</button><button type="button" class="ibtn sm" data-a="itEdit" data-v="${esc(it.id)}" aria-label="Edit ${esc(it.name)}">${IC('pen')}</button></span></div>`; };
    /* grouped by class (then rating, then name); items without a class come last under their kind */
    const groups = new Map();
    for (const it of list) { const key = it.cls || N.itemKind(it.kind)[1]; if (!groups.has(key)) groups.set(key, []); groups.get(key).push(it); }
    const order = [...groups.keys()].sort((a, b) => { const ia = all.findIndex(x => (x.cls || N.itemKind(x.kind)[1]) === a), fa = list.find(x => (x.cls || N.itemKind(x.kind)[1]) === a), fb = list.find(x => (x.cls || N.itemKind(x.kind)[1]) === b);
      return (N.ITEMK.findIndex(x => x[0] === N.itemKind(fa.kind)[0]) - N.ITEMK.findIndex(x => x[0] === N.itemKind(fb.kind)[0])) || (!fa.cls - !fb.cls) || (CLS_ORDER.indexOf(a) + 1 || 99) - (CLS_ORDER.indexOf(b) + 1 || 99) || a.localeCompare(b) || ia; });
    const lists = order.map(key => { const its = groups.get(key).sort((a, b) => (+a.r || 0) - (+b.r || 0) || a.name.localeCompare(b.name));
      return `<section class="itc-grp"><h4>${esc(key)} <small>${its.length}</small></h4><div class="itc-list">${its.map(row).join('')}</div></section>`; }).join('');
    const body = `<p class="muted" style="margin:0;font:600 13px/1.45 var(--f-ui)">The weapons, armor, magical things and gear that exist in your world. Only you see this list. Give an item to a character or NPC and it lands in their inventory.</p>
      <div class="itc-bar"><label class="itc-q">${IC('search')}<input class="inp" id="itq-${v.id}" data-i="itQ" value="${esc(v.ui.itQ || '')}" placeholder="Search items" autocomplete="off" aria-label="Search items"></label><button type="button" class="btn sm" data-a="itImport" title="Load norne-gm-items.json">${IC('upload')}<span class="only-dt">Import</span></button><button type="button" class="btn primary sm" data-a="itNew">${IC('plus')}New item</button></div>
      ${all.length ? `<div class="chips itc-chips" role="group" aria-label="Show"><button type="button" class="cchip" data-a="itKind" data-v="" aria-current="${!k}">All <small>${all.filter(hit).length}</small></button>${kinds.map(([kk, l, ic]) => `<button type="button" class="cchip" data-a="itKind" data-v="${kk}" aria-current="${k === kk}">${IC(ic)}${l} <small>${count(kk)}</small></button>`).join('')}</div>` : ''}
      ${classes.length > 1 ? `<div class="chips itc-chips sub" role="group" aria-label="Class"><button type="button" class="cchip" data-a="itCls" data-v="" aria-current="${!cl}">Every kind</button>${classes.sort((a, b) => (CLS_ORDER.indexOf(a) + 1 || 99) - (CLS_ORDER.indexOf(b) + 1 || 99)).map(c => `<button type="button" class="cchip" data-a="itCls" data-v="${esc(c)}" aria-current="${cl === c}">${esc(c)}</button>`).join('')}</div>` : ''}
      ${list.length ? lists : `<div class="note">${IC('info')}${all.length ? 'No items match.' : 'No items yet. Press New item to add one, or Import to load an items file.'}</div>`}`;
    return sheet('Item catalog', body, `<button type="button" class="btn primary" data-a="closeSheet">Done</button>`, {wide:true});
  }
  case 'invTransfer': {
    const t = v.ui.invTransfer, from = t && (t.npc ? g.npcs.find(n => n.id === t.from) : g.chars[t.from]), row = from?.inv?.[t.i];
    if (!gm || !row) return '';
    const scenes = Object.keys(g.scenes || {}).filter(ch => g.scenes[ch]);
    const inScene = ch => { const f = N.sceneFolk(ch); return from.player ? f.pcs.some(x => x.id === from.id) : f.npcs.some(x => x.id === from.id); };
    const scene = scenes.find(ch => ch === v.ui.ch && inScene(ch)) || scenes.find(inScene);
    const f = scene && N.sceneFolk(scene);
    const pcs = (f ? f.pcs : N.pcs().filter(x => x.built)).filter(x => x.id !== from.id);
    const npcs = (f ? f.npcs : g.npcs).filter(x => x.id !== from.id);
    const q = (t.q || '').trim().toLowerCase();
    const people = [...pcs.map(x => ({id:'pc:' + x.id, name:x.short || x.name, type:'PC'})), ...npcs.map(x => ({id:'npc:' + x.id, name:x.name, type:'NPC'}))].filter(x => x.name.toLowerCase().includes(q));
    const body = `<p class="muted">Move ${esc(row[0])} from ${esc(from.short || from.name)}. ${scene ? 'Showing characters in the current scene.' : 'Showing all existing characters.'}</p>
      <label class="field"><span>Quantity</span><input class="inp" type="number" min="1" max="${row[1]}" value="${esc(t.qty)}" data-i="invTransferQty"></label>
      <label class="field"><span>Find recipient</span><input class="inp" value="${esc(t.q)}" data-i="invTransferQ" placeholder="Search PCs and NPCs"></label>
      <div class="itc-list">${people.map(x => `<button type="button" class="itc-row" data-a="invTransferTo" data-v="${esc(x.id)}" aria-pressed="${t.to === x.id}"><span class="itc-t"><b>${esc(x.name)}</b><small>${x.type}</small></span></button>`).join('') || '<p class="muted">No matching characters.</p>'}</div>`;
    return sheet('Transfer item', body, `<button type="button" class="btn primary" data-a="invTransferGo" data-v="${esc(t.to || '')}" ${t.to ? '' : 'disabled'}>Transfer</button>`, {wide:true});
  }
  /* ---------------- crafting sessions (Jake): who's involved, the crafter, the ingredients, the product, the roll ---------------- */
  /* ---------------- Level Up (Jake, 2026-11-15) ---------------- */
  case 'lvlGive': {
    if (!gm) return '';
    const lg = v.ui.lvg || (v.ui.lvg = {c:null, k:'major'}), pcs = N.pcs().filter(c => c.built), sel = lg.c && g.chars[lg.c];
    const body = `<p class="muted lv-tip">Pick a character and the kind of level up. Their player spends the points on the Character tab and sends it to you to approve.</p>
      <div class="forwho" role="group" aria-label="Character">${pcs.map(c => `<button type="button" data-a="lvgPc" data-v="${esc(c.id)}" aria-pressed="${lg.c === c.id}">${N.av(c, 28)}${esc(c.short || c.name)}</button>`).join('') || '<span class="muted">No character cards yet.</span>'}</div>
      <div class="seg lv-kind" role="group" aria-label="Kind">${Object.entries(N.LVL).map(([k, [l, n]]) => `<button type="button" data-a="lvgK" data-v="${k}" aria-pressed="${lg.k === k}">${l.replace(' level up', '')} · ${n} points</button>`).join('')}</div>
      ${sel && sel.lvl ? `<div class="note">${IC('info')}${esc(sel.short)} already has a level up${sel.lvl.st === 'sent' ? ' waiting for you to approve' : ''}. These points are added to it.</div>` : ''}`;
    return sheet('Level up', body, `<button type="button" class="btn ghost" data-a="closeSheet">Cancel</button><button type="button" class="btn primary" data-a="lvgGo" ${sel ? '' : 'disabled'}>${IC('star')}Give ${sel ? esc(sel.short) + ' ' : ''}${N.LVL[lg.k][1]} points</button>`);
  }
  case 'lvlUp': case 'lvlRev': {
    const c = g.chars[arg], lv = c && c.lvl; if (!lv) return '';
    const rev = s === 'lvlRev' && gm, sent = lv.st === 'sent', left = lv.pts - N.lvlSpent(lv), res = N.lvlResult(c, lv.picks), f = v.ui.lv || {};
    const used = N.lvlStuntUsed(lv), stunts = (c.stunts || []).map((x, i) => [x, i]).filter(([x, i]) => !used.has(i) && (x[0] || x[1]));
    const can = {
      up: Object.entries(res.skills).filter(([, x]) => x >= 1 && x < 8),
      new: N.MUNDANE.filter(k => !(+res.skills[k])),
      disc: N.LVL_DISC.filter(k => (+res.skills[k] || 0) >= 1),
      magic: N.MAGIC.filter(k => (+res.skills[k] || 0) >= 1 && res.skills[k] <= 2 && (N.DISC[k] || []).length),
      swap: stunts, drop: stunts, buy: res.refresh > 1 ? [1] : [], ref: [1]};
    const pickRow = (p, i) => {
      const o = N.lvlOpt(p.t), stunt = p.t === 'swap' || p.t === 'buy';
      const ed = rev && stunt ? `<div class="lv-sted"><label class="field"><span>Stunt name</span><input class="inp" id="lvsn-${i}-${v.id}" data-i="lvSt" data-k="${i}" data-f="n" value="${esc(p.n || '')}"></label><label class="field"><span>What it does</span><textarea class="inp" id="lvsd-${i}-${v.id}" data-i="lvSt" data-k="${i}" data-f="d" rows="2">${esc(p.d || '')}</textarea></label></div>`
        : stunt && p.d ? `<small class="lv-d">${N.emoText(N.marks(esc(p.d)))}</small>` : '';
      return `<div class="lv-pick"><div class="lv-l"><b>${N.emoText(N.marks(esc(N.lvlLine(c, p))))}</b>${ed}</div><span class="lv-c">${o.c} pt${o.c > 1 ? 's' : ''}</span>${sent || rev ? '' : `<button type="button" class="btn sm ghost" data-a="lvDel" data-v="${i}" aria-label="Remove">${IC('x')}</button>`}</div>`;
    };
    const chip = (a, label, ds, on) => `<button type="button" class="cchip" data-a="${a}" ${ds} aria-current="${!!on}" style="padding:0 11px">${label}</button>`;
    const stF = () => `<label class="field"><span>Stunt name</span><input class="inp" id="lvn-${v.id}" data-i="lv" data-k="n" value="${esc(f.n || '')}" placeholder="e.g. Shield wall"></label>
      <label class="field"><span>What it does</span><textarea class="inp" id="lvd-${v.id}" data-i="lv" data-k="d" rows="3" placeholder="Because I…, I get +2 when I…">${esc(f.d || '')}</textarea></label>`;
    const discF = () => { if (!f.k) return '';
      const have = N.discOf({disc:res.disc}, f.k), opts = (N.DISC[f.k] || []).filter(x => !have.includes(x));
      return `<h4>${f.t === 'magic' ? `New discipline for ${esc(f.k)}${have[0] ? ` (now ${esc(have[0])})` : ''}` : `New discipline for ${esc(f.k)}`}</h4>
        <div class="chips lv-chips">${opts.map(x => chip('lvAdd', esc(x), `data-x="${esc(x)}"`)).join('')}</div>
        <div class="lv-oth"><input class="inp" id="lvo-${v.id}" data-i="lv" data-k="oth" value="${esc(f.oth || '')}" placeholder="Other discipline"><button type="button" class="btn sm" data-a="lvAdd" data-oth="1">Add</button></div>`; };
    const form = !f.t || sent || rev ? '' : `<div class="lv-form">${
      f.t === 'up' ? `<h4>Which skill?</h4><div class="chips lv-chips">${can.up.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([k, x]) => chip('lvAdd', `${esc(k)} ${sgn(x)} → ${sgn(x + 1)}`, `data-k="${esc(k)}"`)).join('')}</div>`
      : f.t === 'new' ? `<h4>Which skill?</h4><div class="chips lv-chips">${can.new.map(k => chip('lvAdd', esc(k), `data-k="${esc(k)}"`)).join('')}</div>`
      : f.t === 'disc' || f.t === 'magic' ? `<h4>Which skill?</h4><div class="chips lv-chips">${can[f.t].map(k => chip('lvK', `${esc(k)} ${sgn(res.skills[k])}`, `data-k="${esc(k)}"`, f.k === k)).join('')}</div>${discF()}`
      : f.t === 'drop' ? `<h4>Which stunt?</h4><div class="chips lv-chips">${stunts.map(([x, i]) => chip('lvAdd', esc(x[0] || 'Unnamed stunt'), `data-v="${i}"`)).join('')}</div>`
      : f.t === 'swap' ? `<h4>Which stunt goes?</h4><div class="chips lv-chips">${stunts.map(([x, i]) => chip('lvI', esc(x[0] || 'Unnamed stunt'), `data-v="${i}"`, f.i === i)).join('')}</div>${f.i != null ? `<h4>The new stunt</h4>${stF()}<button type="button" class="btn primary" data-a="lvAdd">${IC('plus')}Add</button>` : ''}`
      : f.t === 'buy' ? `<h4>The new stunt</h4>${stF()}<button type="button" class="btn primary" data-a="lvAdd">${IC('plus')}Add</button>` : ''}</div>`;
    const opts = sent || rev ? '' : `<h4>Spend points${left ? '' : ' · all spent'}</h4><div class="lv-opts">${N.LVL_OPTS.map(o => {
      const ok = o.c <= left && can[o.t].length;
      return `<button type="button" class="lv-opt" data-a="lvOpt" data-v="${o.t}" aria-pressed="${f.t === o.t}" ${ok ? '' : 'disabled'}><b>${o.l}</b><small>${o.c} point${o.c > 1 ? 's' : ''}${o.s ? ' · ' + o.s : ''}</small></button>`; }).join('')}</div>${form}`;
    const changes = [res.refresh !== +c.refresh ? `Refresh ${c.refresh} → ${res.refresh}` : ''].filter(Boolean);
    const body = `<div class="lv-head"><span class="ic">${IC('star')}</span><span><b>${N.LVL[lv.k]?.[0] || 'Level up'} · ${lv.pts} points</b><small>${rev ? `${esc(c.short || c.name)} ${sent ? 'sent this to you.' : `is still spending (${left} left).`}` : sent ? `Sent to ${esc(N.gmName())}. You’ll get a note when it’s approved.` : left ? `${left} point${left > 1 ? 's' : ''} left to spend.` : 'All points spent. Send it to the GM.'}</small></span></div>
      ${lv.back && !sent && !rev ? `<div class="note">${IC('info')}${esc(N.gmName())} sent it back: ${esc(lv.back)}</div>` : ''}
      ${lv.picks.length ? `<div class="lv-picks">${lv.picks.map(pickRow).join('')}</div>${changes.length ? `<p class="muted lv-tip">${changes.join(' · ')}</p>` : ''}` : rev ? '<p class="muted lv-tip">Nothing picked yet.</p>' : ''}
      ${opts}
      ${rev ? `<label class="field"><span>Note if you send it back</span><input class="inp" id="lvb-${v.id}" data-i="lvBack" value="${esc(v.ui.lvBack || '')}" placeholder="e.g. That stunt is too strong, try +2 instead"></label>` : ''}`;
    const foot = rev ? `<button type="button" class="btn ghost" data-a="lvCancel">Cancel</button>${sent ? `<button type="button" class="btn" data-a="lvBackGo">Send back</button><button type="button" class="btn primary" data-a="lvApprove">${IC('check')}Approve</button>` : `<button type="button" class="btn" data-a="closeSheet">Close</button>`}`
      : sent ? `<button type="button" class="btn" data-a="closeSheet">Close</button>`
      : `<button type="button" class="btn ghost" data-a="closeSheet">Later</button><button type="button" class="btn primary" data-a="lvSend" ${left || !lv.picks.length ? 'disabled' : ''}>${IC('send')}${left ? `Spend ${left} more to send` : 'Send to GM'}</button>`;
    return sheet(rev ? `Level up · ${esc(c.short || c.name)}` : 'Level up', body, foot);
  }
  case 'craft': {
    const cr = gm && N.craftOf(arg); if (!cr) return '';
    const ch = cr.ch, c = esc(ch), folk = N.sceneFolk(ch), solo = ch === 'gm';
    const pcs = [...new Set([...folk.pcs.map(p => p.id), ...cr.pcs, ...(solo ? N.pcs().filter(p => p.built).map(p => p.id) : [])])].map(id => g.chars[id]).filter(p => p && p.built);
    const npcs = [...new Set([...folk.npcs.map(n => n.id), ...cr.npcs, ...(solo && !folk.npcs.length ? g.npcs.map(n => n.id) : [])])].map(id => g.npcs.find(n => n.id === id)).filter(Boolean);
    const who = `<div class="forwho shop-who" role="group" aria-label="Who is involved">
      ${pcs.map(p => `<button type="button" data-a="craftWho" data-c="${c}" data-v="pc:${esc(p.id)}" aria-pressed="${cr.pcs.includes(p.id)}">${N.av(p, 28)}${esc(p.short)}</button>`).join('')}
      ${npcs.map(n => `<button type="button" data-a="craftWho" data-c="${c}" data-v="npc:${esc(n.id)}" aria-pressed="${cr.npcs.includes(n.id)}">${N.av({name:n.name, portrait:n.portrait, color:'var(--c-npc)'}, 28)}${esc(n.name)}<small>NPC</small></button>`).join('')}</div>
      ${pcs.length || npcs.length ? '' : `<p class="muted shop-tip">No one is in this chat’s scene yet. Add characters or NPCs to the scene in the Scene changer and they show up here.</p>`}`;
    const owners = N.craftOwners(cr), by = owners.find(w => w.roller === cr.by);
    const skOf = w => +(w.o.skills || {}).Crafting || 0;
    const crafter = owners.length ? `<div class="forwho shop-who craft-by" role="radiogroup" aria-label="Who rolls Crafting">${owners.map(w => `<button type="button" role="radio" data-a="craftBy" data-c="${c}" data-v="${esc(w.roller)}" aria-checked="${cr.by === w.roller}" aria-pressed="${cr.by === w.roller}">${N.av(w.k[0] === 'c' ? w.o : {name:w.o.name, portrait:w.o.portrait, color:'var(--c-npc)'}, 28)}${esc(w.name)}<small>Crafting ${sgn(skOf(w))}</small></button>`).join('')}</div>
      ${by && N.discOf(by.o, 'Crafting').length ? `<p class="muted shop-tip">${esc(by.name)}’s Crafting disciplines: ${esc(N.discOf(by.o, 'Crafting').join(', '))}.</p>` : ''}` : `<p class="muted shop-tip">Pick who is involved first.</p>`;
    const pool = N.craftPool(cr), used = pool.filter(x => x.use > 0);
    const row = x => { const [n, q, note, ic] = x.row;
      return `<div class="itc-row craft-row${x.use ? ' on' : ''}">${N.itemPic(x.row)}<span class="itc-t"><b>${N.emoText(N.marks(esc(n)))}</b><small>${esc(x.w.name)} has ${q}${note ? ' · ' + esc(note) : ''}</small></span>
        <span class="itc-a craft-q"><span class="seg"><button type="button" data-a="craftUse" data-c="${c}" data-v="${esc(x.key)}" data-d="-1" aria-label="Use one less ${esc(n)}" ${x.use ? '' : 'disabled'}>${IC('minus')}</button><b aria-live="polite">${x.use}</b><button type="button" data-a="craftUse" data-c="${c}" data-v="${esc(x.key)}" data-d="1" aria-label="Use one more ${esc(n)}" ${x.use >= q ? 'disabled' : ''}>${IC('plus')}</button></span>${q > 1 ? `<button type="button" class="btn sm ghost" data-a="craftAll" data-c="${c}" data-v="${esc(x.key)}">${x.use >= q ? 'None' : 'All'}</button>` : ''}</span></div>`; };
    const groups = owners.map(w => { const rows = pool.filter(x => x.w.k === w.k); return `<div class="craft-own"><h5>${esc(w.name)}</h5>${rows.length ? `<div class="itc-list">${rows.map(row).join('')}</div>` : `<p class="muted shop-tip">Nothing in their inventory.</p>`}</div>`; }).join('');
    const it = N.itemById(cr.make);
    const make = it ? `<div class="itc-row craft-make">${N.itemPic(it)}<span class="itc-t"><b>${N.emoText(N.marks(esc(it.name)))}</b><small>${esc(N.itemPath(it) || N.itemKind(it.kind)[1])}</small></span>
        <span class="itc-a craft-q"><span class="seg"><button type="button" data-a="craftQ" data-c="${c}" data-d="-1" aria-label="Make one less" ${cr.q > 1 ? '' : 'disabled'}>${IC('minus')}</button><b aria-live="polite">×${cr.q}</b><button type="button" data-a="craftQ" data-c="${c}" data-d="1" aria-label="Make one more">${IC('plus')}</button></span><button type="button" class="btn sm" data-a="sheet" data-v="craftMake" data-c="${c}">Change</button></span></div>`
      : `<button type="button" class="btn sm primary" data-a="sheet" data-v="craftMake" data-c="${c}">${IC('plus')}Pick from the item catalog</button>`;
    /* Jake (Nov 27): No difficulty (cr.diff null) rolls with nothing to beat; the GM then picks how it went on the card */
    const nod = cr.diff == null, diff = nod ? null : N.clamp(+cr.diff || 0, -1, 12), mod = N.clamp(+cr.mod || 0, -12, 12);
    const diffs = `<div class="ladder-chips"><button type="button" class="lchip nodiff" data-a="craftDiff" data-c="${c}" data-v="none" aria-pressed="${nod}"><b>${IC('x')}</b>No difficulty</button>${[-1,0,1,2,3,4,5,6,7,8,9].map(x => `<button type="button" class="lchip" data-a="craftDiff" data-c="${c}" data-v="${x}" aria-pressed="${diff === x}"><b>${sgn(x)}</b>${ladderWord(x)}</button>`).join('')}</div>`;
    const [cb0, cd0] = N.bufDeb(cr), mods = N.bufDebHtml({buf:cb0, deb:cd0}, 'craftBuf', 'craftDeb', ` data-c="${c}"`, true);
    const tot = by ? skOf(by) + mod : null;
    const body = `<section class="shop-sec"><h4>Who’s involved <small>${solo ? 'any character' : 'from the scene'}</small></h4>${who}<p class="muted shop-tip">Their inventories are pooled, so they can put in items together.</p></section>
      <section class="shop-sec"><h4>Who crafts <small>rolls Crafting</small></h4>${crafter}</section>
      <section class="shop-sec"><h4>Ingredients <small>${used.length ? `${used.reduce((a, x) => a + x.use, 0)} used` : 'none picked'}</small></h4>${owners.length ? groups : ''}<p class="muted shop-tip">Everything picked here is used up, whatever the roll shows.</p></section>
      <section class="shop-sec"><h4>What they make</h4>${make}<p class="muted shop-tip">On a success it goes straight into ${by ? esc(by.name) + '’s' : 'the crafter’s'} inventory.</p></section>
      <section class="shop-sec"><h4>Difficulty</h4>${diffs}</section>
      <section class="shop-sec">${mods}</section>
      ${by ? `<p class="rollsum">4 Fate dice + Crafting ${sgn(skOf(by))}${cb0 ? ` + ${cb0} buff` : ''}${cd0 ? ` − ${cd0} debuff` : ''}${nod ? ' with no difficulty. After the roll you pick Success, Failure or Settle by hand.' : ` against ${sgn(diff)} ${ladderWord(diff)}. A tie lets you pick Success, Failure or Settle by hand.`}</p>` : ''}`;
    const ok = by && it;
    const foot = `<button type="button" class="btn ghost" data-a="craftEnd" data-c="${c}" style="flex:0 0 auto">${IC('trash')}Delete</button><button type="button" class="btn gold lg" data-a="craftGo" data-c="${c}" ${ok ? '' : 'disabled'}>${N.fateDie}Roll Crafting${tot != null ? ' ' + sgn(tot) : ''}</button>`;
    return sheet('Crafting', body, foot, {wide:true, lead:`<span class="shop-lead">${IC('gear')}</span>`});
  }
  case 'craftMake': {
    const cr = gm && N.craftOf(arg); if (!cr) return '';
    const c = esc(cr.ch), all = N.catItems(), q = (v.ui.craftQs || '').trim().toLowerCase(), k = v.ui.craftK || '';
    const hit = it => !q || [it.name, it.d, N.itemKind(it.kind)[1], N.itemPath(it)].some(x => String(x || '').toLowerCase().includes(q));
    const list = all.filter(it => (!k || N.itemKind(it.kind)[0] === k) && hit(it));
    const count = kk => all.filter(it => N.itemKind(it.kind)[0] === kk && hit(it)).length;
    const row = it => { const on = cr.make === it.id;
      return `<div class="itc-row">${N.itemPic(it)}<span class="itc-t"><b>${N.emoText(N.marks(esc(it.name)))}</b><small>${esc(N.itemPath(it) || N.itemKind(it.kind)[1])}</small></span>
        <span class="itc-a"><button type="button" class="btn sm${on ? ' gold' : ''}" data-a="craftMake" data-c="${c}" data-v="${esc(it.id)}" aria-pressed="${on}">${on ? `${IC('check')}Picked` : 'Pick'}</button></span></div>`; };
    const body = `<div class="itc-bar"><label class="itc-q">${IC('search')}<input class="inp" id="cmq-${v.id}" data-i="craftQs" value="${esc(v.ui.craftQs || '')}" placeholder="Search the catalog" autocomplete="off" aria-label="Search the item catalog"></label></div>
      ${all.length ? `<div class="chips itc-chips" role="group" aria-label="Show"><button type="button" class="cchip" data-a="craftKind" data-v="" aria-current="${!k}">All <small>${all.filter(hit).length}</small></button>${N.ITEMK.filter(([kk]) => count(kk) || kk === k).map(([kk, l, ic]) => `<button type="button" class="cchip" data-a="craftKind" data-v="${kk}" aria-current="${k === kk}">${IC(ic)}${l} <small>${count(kk)}</small></button>`).join('')}</div>` : ''}
      ${list.length ? `<div class="itc-list">${list.map(row).join('')}</div>` : `<div class="note">${IC('info')}${all.length ? 'No items match.' : 'The item catalog is empty. Add items in GM tools > Item catalog first.'}</div>`}`;
    return sheet('What are they making?', body, `<button type="button" class="btn" data-a="sheet" data-v="craft" data-c="${c}">${IC('left')}Back to crafting</button>`, {wide:true});
  }
  /* ---------------- storefronts (Jake): the GM's setup, the catalog picker, and the store players browse ---------------- */
  case 'shop': {
    const sh = gm && N.shopOf(arg); if (!sh) return '';
    const ch = sh.ch, open = sh.state === 'open', c = esc(ch), folk = N.sceneFolk(ch);
    const where = ch.startsWith('dm-') ? `your chat with ${esc(N.chName(ch, 'gm'))}` : esc(N.chName(ch, 'gm')), solo = ch === 'gm';
    /* a store in GM notes (only the GM sees it) has no players' scene to pull from, so every NPC card can be its shopkeeper */
    const npcNames = [...new Set([...folk.npcs.map(n => n.name), ...folk.once.map(x => x.name), ...sh.npcs.map(n => n.name), ...(solo && !folk.npcs.length && !folk.once.length ? g.npcs.map(n => n.name) : [])])];
    const who = `<div class="forwho shop-who" role="group" aria-label="Who is there">
      ${folk.pcs.map(p => `<button type="button" data-a="shopWho" data-c="${c}" data-v="pc:${esc(p.id)}" aria-pressed="${sh.pcs.includes(p.id)}">${N.av(p, 28)}${esc(p.short)}</button>`).join('')}
      ${npcNames.map(nm => { const n = N.npcByName(nm); return `<button type="button" data-a="shopWho" data-c="${c}" data-v="npc:${esc(nm)}" aria-pressed="${sh.npcs.some(x => x.name === nm)}">${N.av({name:nm, portrait:n?.portrait, color:'var(--c-npc)'}, 28)}${esc(nm)}<small>${n ? 'NPC' : 'One-off'}</small></button>`; }).join('')}</div>
      ${npcNames.length ? '' : solo ? `<p class="muted shop-tip">No NPC cards yet. Make the shopkeeper in Cast and they show up here.</p>` : `<p class="muted shop-tip">No NPCs in this chat’s scene. Add the shopkeeper to the scene in the Scene changer and they show up here.</p>`}`;
    const row = x => `<div class="itc-row shop-row">${N.itemPic(x)}
      <span class="itc-t"><b>${N.emoText(N.marks(esc(x.name)))}</b><small>${esc(x.path || N.itemKind(x.kind)[1])}${(x.gears || []).map(([k, r]) => { const gk = N.ITEM_RATE.find(y => y[0] === k); return gk ? ` <span class="itc-g" title="${gk[1]}">${IC(gk[2])}+${r}</span>` : ''; }).join('')}${x.silver ? ' <span class="itc-tag">Silver</span>' : ''}</small>${x.d ? `<span class="itc-d">${N.emoText(N.marks(esc(x.d)))}</span>` : ''}${N.invGm(v, [x.name])}</span>
      <span class="itc-a shop-price"><label><span class="coin"></span><input class="inp" id="sp-${esc(x.k)}-${v.id}" data-i="shopPrice" data-c="${c}" data-k="${esc(x.k)}" value="${x.price ? x.price : ''}" placeholder="0" inputmode="numeric" pattern="[0-9]*" enterkeyhint="done" autocomplete="off" aria-label="Price of ${esc(x.name)} in gold"></label><button type="button" class="ibtn sm" data-a="shopRm" data-c="${c}" data-v="${esc(x.k)}" aria-label="Take ${esc(x.name)} off the shelf" title="Take it off the shelf">${IC('x')}</button>
        <span class="shop-n" role="group" aria-label="How many for sale"><small>For sale</small><button type="button" class="ibtn sm" data-a="shopN" data-c="${c}" data-v="${esc(x.k)}" data-d="-1" aria-label="One fewer" ${N.shopN(x) <= 1 ? 'disabled' : ''}>${IC('minus')}</button><b>${N.shopN(x)}</b><button type="button" class="ibtn sm" data-a="shopN" data-c="${c}" data-v="${esc(x.k)}" data-d="1" aria-label="One more">${IC('plus')}</button></span>${x.sold ? `<small class="shop-sold">${N.shopLeft(x) ? `${x.sold} sold · ${N.shopLeft(x)} left` : `Sold out (${x.sold} sold)`}</small>` : ''}</span></div>`;
    const travel = `<label class="shop-travel"><input type="checkbox" data-a="shopTravel" data-c="${c}" ${sh.travel ? 'checked' : ''}><span><b>Traveling merchant</b><small>Offered in every place, not just where it opened</small></span></label>`;
    const body = `<div class="note">${IC(open ? 'users' : 'lock')}${solo ? `${open ? 'Open' : 'Set up'} in GM notes. Only you see this store, even once it’s open. Use it to plan a store or try one out.` : open ? `Open in ${where}. Changes reach the players right away.` : `Only you see this until you open the store. Then everyone in ${where} sees it.`}</div>
      <label class="shop-f"><span class="eyebrow">Store name</span><input class="inp" id="sn-${v.id}" data-i="shopName" data-c="${c}" value="${esc(sh.name || '')}" placeholder="Like The Rusty Anvil" autocomplete="off" maxlength="60"></label>
      ${(() => { if (open) return ''; const all = !!v.ui.shopAll, here = N.shopHere(ch), lib = all ? [...(g.shopLib || [])].sort((x, y) => (y.t || 0) - (x.t || 0)) : N.shopLibFor(ch), ed = v.ui.slEd;
        /* Jake: the GM moves a saved store to another place (or to no place): country, city, neighborhood like a scene's location */
        const locEd = x => { const L = ed.sel, sl = (k, opts, none) => `<label class="field"><span>${N.LOCNAME[k]}${k === 'n' ? ' (optional)' : ''}</span><select class="inp" id="sll${k}-${v.id}" data-i="slLoc" data-k="${k}" ${opts.length ? '' : 'disabled'}><option value="">${none}</option>${opts.map(o => `<option value="${esc(N.locKey(o))}" ${L[k] === N.locKey(o) ? 'selected' : ''}>${esc(o.l)}</option>`).join('')}</select></label>`;
          const built = N.locBuild(L);
          return `<div class="shop-loced"><b>Where ${esc(x.name)} is kept</b><div class="shop-locg">${sl('c', N.locOpts('c', L), 'No place')}${sl('t', N.locOpts('t', L), L.c ? 'Whole country' : '—')}${sl('n', N.locOpts('n', L), L.t ? 'Whole city' : '—')}</div>
            <p class="muted shop-tip">${built ? `Offered when a scene is set in ${esc(N.locText(built))}.` : x.travel ? 'A traveling merchant is offered everywhere anyway.' : 'With no place, it’s only listed under All saved stores.'}</p>
            <div class="shop-acts"><button type="button" class="btn sm ghost" data-a="shopLocEd" data-v="">Cancel</button><button type="button" class="btn sm primary" data-a="shopLocSave">${IC('check')}Save place</button></div></div>`; };
        return `<section class="shop-sec shop-lib"><h4>${all ? 'All saved stores' : `Stores ${here ? `seen in ${esc(here.l)}` : 'you saved'}`} <small>${all ? (g.shopLib || []).length : here ? 'and traveling merchants' : 'traveling merchants'}</small><button type="button" class="btn sm ghost shop-allb" data-a="shopAll">${all ? 'Only here' : 'All saved stores'}</button></h4>${lib.length ? `<div class="shop-libs">${lib.map(x => `<span class="shop-libr${sh.lib === x.id ? ' on' : ''}"><button type="button" class="shop-libb" data-a="shopUse" data-c="${c}" data-v="${esc(x.id)}">${IC(x.travel ? 'run' : 'coins')}<span><b>${esc(x.name)}</b><small>${x.travel ? 'Traveling merchant' + (x.locL ? ' · from ' + esc(x.locL) : '') : esc(x.locL || 'No place')} · ${x.items.length} item${x.items.length === 1 ? '' : 's'}</small></span></button><button type="button" class="shop-libx" data-a="shopLocEd" data-v="${esc(x.id)}" aria-label="Change where ${esc(x.name)} is kept" title="Change its place">${IC('pin')}</button><button type="button" class="shop-libx" data-a="shopForget" data-v="${esc(x.id)}" aria-label="Forget ${esc(x.name)}">${IC('x')}</button></span>${ed && ed.id === x.id ? locEd(x) : ''}`).join('')}</div>` : `<p class="muted shop-tip">${here ? 'No store has opened here yet.' : 'This chat’s scene has no location, so only traveling merchants show here.'} Every store you open is saved for next time.</p>`}</section>${travel}`; })()}
      <section class="shop-sec"><h4>Who’s there <small>${solo ? 'any character' : 'from the scene'}</small></h4>${who}</section>
      <section class="shop-sec"><h4>For sale <small>${sh.items.length}</small></h4>
        <div class="shop-acts"><button type="button" class="btn sm primary" data-a="sheet" data-v="shopAdd" data-c="${c}">${IC('plus')}Add from the item catalog</button>${sh.items.length ? `<button type="button" class="btn sm" data-a="sheet" data-v="store" data-c="${c}">${IC('eye')}See what players see</button>` : ''}${v.ui.shopNew ? '' : `<button type="button" class="btn sm" data-a="shopNew" data-c="${c}">${IC('pen')}Make a new item</button>`}</div>
        ${(() => { const f = v.ui.shopNew; if (!f) return '';
          /* Jake 2026-11-28: an item that isn't in the catalog, made right here for this store (and kept in the catalog if the GM ticks it) */
          return `<div class="shop-new" role="group" aria-label="New item"><b>${IC('pen')}New item for this store</b>
            <label class="field"><span>Name</span><input class="inp" id="snn-${v.id}" data-i="shopNew" data-k="name" value="${esc(f.name || '')}" placeholder="Like Moonleaf tea" maxlength="60" autocomplete="off"></label>
            <div class="shop-new-g"><label class="field"><span>Kind</span><select class="inp" id="snk-${v.id}" data-i="shopNew" data-k="kind">${N.ITEMK.map(([kk, l]) => `<option value="${kk}" ${(f.kind || 'other') === kk ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
            <label class="field"><span>Price in gold</span><input class="inp" id="snp-${v.id}" data-i="shopNew" data-k="price" value="${esc(f.price || '')}" placeholder="0" inputmode="numeric" pattern="[0-9]*" autocomplete="off"></label></div>
            ${(() => { const cl = N.kindClasses(f.kind || 'other'); return cl.length ? `<label class="field"><span>Subcategory <small>(optional: weapons, armor and ammo classes change how it works when equipped)</small></span><select class="inp" id="snc-${v.id}" data-i="shopNew" data-k="cls"><option value="">None</option>${cl.map(x => `<option value="${esc(x)}" ${f.cls === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label>` : ''; })()}
            <label class="field"><span>Description <small>(optional, players see it)</small></span><textarea class="inp" id="snd-${v.id}" data-i="shopNew" data-k="d" rows="2" maxlength="300" placeholder="What it is, what it does">${esc(f.d || '')}</textarea></label>
            <label class="field"><span>GM notes <small>(optional, only you see them)</small></span><textarea class="inp" id="sng-${v.id}" data-i="shopNew" data-k="gm" rows="2" maxlength="600" placeholder="Secrets, effects, where it really came from">${esc(f.gm || '')}</textarea></label>
            <label class="shop-travel"><input type="checkbox" data-a="shopNewCat" ${f.cat ? 'checked' : ''}><span><b>Also keep it in the item catalog</b><small>Off: it exists only in this store (and in the inventory of whoever buys it)</small></span></label>
            <div class="shop-acts"><button type="button" class="btn sm ghost" data-a="shopNewX">Cancel</button><button type="button" class="btn sm primary" data-a="shopNewAdd" data-c="${c}" ${(f.name || '').trim() ? '' : 'disabled'}>${IC('plus')}Put it up for sale</button></div></div>`; })()}
        ${sh.items.length ? `<div class="itc-list">${sh.items.map(row).join('')}</div><p class="muted shop-tip">Prices are in gold. An empty price shows as Free.</p>` : `<div class="note">${IC('info')}Nothing for sale yet. Add items from the item catalog or make a new one, then set their prices.</div>`}</section>`;
    const foot = open ? `<button type="button" class="btn danger" data-a="shopEnd" data-c="${c}" style="flex:0 0 auto">${IC('stop')}End shopping</button><button type="button" class="btn primary" data-a="closeSheet">Done</button>`
      : `<button type="button" class="btn ghost" data-a="shopEnd" data-c="${c}" style="flex:0 0 auto">${IC('trash')}Delete</button><button type="button" class="btn primary lg" data-a="shopGo" data-c="${c}">${IC('coins')}Open the store</button>`;
    return sheet(open ? `Manage ${esc(sh.name || 'the store')}` : 'Set up a store', body, foot, {wide:true, lead:`<span class="shop-lead">${IC('coins')}</span>`});
  }
  case 'shopAdd': {
    const sh = gm && N.shopOf(arg); if (!sh) return '';
    const c = esc(sh.ch), all = N.catItems(), q = (v.ui.shopQ || '').trim().toLowerCase(), k = v.ui.shopK || '';
    const hit = it => !q || [it.name, it.d, N.itemKind(it.kind)[1], N.itemPath(it)].some(x => String(x || '').toLowerCase().includes(q));
    const list = all.filter(it => (!k || N.itemKind(it.kind)[0] === k) && hit(it));
    const count = kk => all.filter(it => N.itemKind(it.kind)[0] === kk && hit(it)).length;
    const row = it => { const on = sh.items.some(x => x.it === it.id), gs = N.itemGears(it);
      return `<div class="itc-row">${N.itemPic(it)}<span class="itc-t"><b>${N.emoText(N.marks(esc(it.name)))}</b><small>${esc(N.itemPath(it) || N.itemKind(it.kind)[1])}${gs.map(([kk, l, ic]) => ` <span class="itc-g" title="${l}">${IC(ic)}+${+it[kk]}</span>`).join('')}</small>${N.invGm(v, [it.name])}</span>
        <span class="itc-a"><button type="button" class="btn sm${on ? ' gold' : ''}" data-a="shopAdd" data-c="${c}" data-v="${esc(it.id)}" aria-pressed="${on}">${on ? `${IC('check')}In the store` : `${IC('plus')}Add`}</button></span></div>`; };
    const body = `<div class="itc-bar"><label class="itc-q">${IC('search')}<input class="inp" id="saq-${v.id}" data-i="shopQ" value="${esc(v.ui.shopQ || '')}" placeholder="Search the catalog" autocomplete="off" aria-label="Search the item catalog"></label></div>
      ${all.length ? `<div class="chips itc-chips" role="group" aria-label="Show"><button type="button" class="cchip" data-a="shopKind" data-v="" aria-current="${!k}">All <small>${all.filter(hit).length}</small></button>${N.ITEMK.filter(([kk]) => count(kk) || kk === k).map(([kk, l, ic]) => `<button type="button" class="cchip" data-a="shopKind" data-v="${kk}" aria-current="${k === kk}">${IC(ic)}${l} <small>${count(kk)}</small></button>`).join('')}</div>` : ''}
      ${list.length ? `<div class="itc-list">${list.map(row).join('')}</div>` : `<div class="note">${IC('info')}${all.length ? 'No items match.' : 'The item catalog is empty. Add items in GM tools > Item catalog first.'}</div>`}`;
    return sheet(`Add to ${esc(sh.name || 'the store')}`, body, `<button type="button" class="btn primary" data-a="sheet" data-v="shop" data-c="${c}">${IC('check')}Done · ${sh.items.length} for sale</button>`, {wide:true});
  }
  case 'store': {
    const sh = N.shopOf(arg); if (!sh || (!gm && sh.state !== 'open')) return '';
    /* Jack: the store is sorted into its item kinds (the catalog's N.ITEMK), with tabs at the top and a heading per kind */
    const items = sh.items || [], kOf = x => N.itemKind(x.kind)[0], kinds = N.ITEMK.filter(([kk]) => items.some(x => kOf(x) === kk));
    const k = kinds.some(([kk]) => kk === v.ui.storeK) ? v.ui.storeK : '', inK = kk => items.filter(x => kOf(x) === kk), me = !gm && N.charOf(v.role), pcs = N.shopPcs(sh), keep = sh.npcs || [];
    /* Jake: Purchase sends the GM a request (paid only once they confirm), greyed out without enough gold; Bargain asks for a roll */
    const purse = me && me.built ? parseInt(me.gold, 10) || 0 : 0, open = sh.state === 'open';
    const buyBtns = x => { if (!me || !me.built || !open || !N.shopLeft(x)) return '';
      const asked = N.shopAsk(sh.ch, me.id, x.k, 'buy'), haggled = N.shopAsk(sh.ch, me.id, x.k, 'haggle'), short = purse < (+x.price || 0);
      return `<span class="shop-buy"><button type="button" class="btn sm gold" data-a="shopBuy" data-c="${esc(sh.ch)}" data-v="${esc(x.k)}" ${asked || short ? 'disabled' : ''}>${IC(asked ? 'clock' : 'coins')}${asked ? 'Waiting for the GM' : 'Purchase'}</button>${short && !asked ? `<small>Not enough gold</small>` : ''}<button type="button" class="btn sm" data-a="shopHaggle" data-c="${esc(sh.ch)}" data-v="${esc(x.k)}" ${haggled ? 'disabled' : ''}>${IC('hand')}${haggled ? 'Bargain sent' : 'Bargain'}</button></span>`; };
    /* Jake: sell to the shop. The player names a price for one of an item; the GM answers Buy or Bargain in the chat */
    const sellBox = () => { if (!me || !me.built || !open) return '';
      const rows = (me.inv || []).filter(r => Array.isArray(r) && r[0] && r[1] > 0);
      const one = r => { const asked = N.shopAsk(sh.ch, me.id, r[0], 'sell'), pick = v.ui.sellRow === r[0] && !asked, x = N.invX(r);
        return `<div class="sell-row${pick ? ' on' : ''}">${N.itemPic(r)}<span class="sell-t"><b>${N.emoText(N.marks(esc(r[0])))}</b><small>×${r[1]}${x.eq || x.eq2 ? ' · equipped' : ''}</small></span>
          ${asked ? `<span class="sell-wait">${IC('clock')}Offered ${N.goldTxt(asked.sell.price)}</span>` : `<button type="button" class="btn sm${pick ? ' primary' : ''}" data-a="sellPick" data-v="${esc(r[0])}" aria-expanded="${pick}">${IC('coins')}${pick ? 'Selling' : 'Sell'}</button>`}
          ${pick ? `<span class="sell-form"><label class="sell-p"><span class="coin"></span><input class="inp" id="sellp-${v.id}" data-i="sellPrice" inputmode="numeric" value="${esc(v.ui.sellPrice || '')}" placeholder="Your price" aria-label="Your price in gold" autocomplete="off"><small>gold for one</small></label><button type="button" class="btn sm gold" data-a="sellGo" data-c="${esc(sh.ch)}" data-v="${esc(r[0])}">${IC('check')}Offer</button></span>` : ''}</div>`; };
      return `<section class="shop-sell"><h4>${IC('coins')}Sell to ${esc(sh.name || 'the store')}</h4><p class="muted">Pick an item and name your price. The GM buys it or bargains.</p>
        ${rows.length ? `<div class="sell-list">${rows.map(one).join('')}</div>` : `<div class="note">${IC('info')}Nothing in your inventory to sell.</div>`}</section>`; };
    const card = (x, under) => { const path = String(x.path || '').split(' · ').filter(p => p && p !== under).join(' · ');
      return `<article class="shop-it${N.shopLeft(x) ? '' : ' gone'}">${N.itemPic(x, 'shop')}
      <div class="shop-it-t"><b>${N.emoText(N.marks(esc(x.name)))}</b>${path ? `<small>${esc(path)}</small>` : ''}
        ${(x.gears || []).length || x.silver ? `<span class="shop-rates">${(x.gears || []).map(([kk, r]) => { const gk = N.ITEM_RATE.find(y => y[0] === kk); return gk ? `<span class="itc-g">${IC(gk[2])}${gk[1]} +${r}</span>` : ''; }).join('')}${x.silver ? '<span class="itc-tag">Silver</span>' : ''}</span>` : ''}
        ${x.d ? `<p>${N.emoText(N.marks(esc(x.d)))}</p>` : ''}${N.invPv(v, x.name)}</div>
      <span class="shop-tag${x.price ? '' : ' free'}">${x.price ? `<span class="coin"></span>${N.goldTxt(x.price)}` : 'Free'}</span><span class="shop-left${N.shopLeft(x) ? '' : ' out'}">${N.shopLeft(x) ? `${N.shopLeft(x)} left` : 'Sold out'}</span>${buyBtns(x)}</article>`; };
    const people = keep.length || pcs.length ? `<div class="shop-folk">${keep.length ? `<span><span class="avs">${keep.map(n => N.av({name:n.name, portrait:n.portrait, color:'var(--c-npc)'}, 32)).join('')}</span><span class="tx"><small>${keep.length > 1 ? 'Shopkeepers' : 'Shopkeeper'}</small><b>${esc(keep.map(n => n.name).join(', '))}</b></span></span>` : ''}${pcs.length ? `<span><span class="avs">${pcs.map(p => N.av(p, 32)).join('')}</span><span class="tx"><small>Shopping</small><b>${esc(pcs.map(p => p.name).join(', '))}</b></span></span>` : ''}</div>` : '';
    const body = `${gm ? `<div class="note">${IC('eye')}${sh.state === 'open' ? 'This is what the players see.' : 'This is what the players will see once you open the store.'}</div>` : ''}
      ${people}${me && me.built ? `<div class="shop-purse"><span class="coin"></span>${esc(me.short)} has <b>${N.goldTxt(me.gold)}</b></div>` : ''}
      ${items.length ? `<div class="shop-tabs-w"><nav class="shop-tabs" aria-label="Store sections">${kinds.length > 1 ? `<button type="button" data-a="storeKind" data-v="" aria-current="${!k}"><span class="st-ic">${IC('items')}</span><span>All</span><small>${items.length}</small></button>` : ''}${kinds.map(([kk, l, ic]) => `<button type="button" data-a="storeKind" data-v="${kk}" aria-current="${k === kk || kinds.length === 1}"><span class="st-ic">${IC(ic)}</span><span>${l}</span><small>${inK(kk).length}</small></button>`).join('')}</nav></div>
        ${(k ? kinds.filter(([kk]) => kk === k) : kinds).map(([kk, l, ic]) => { const xs = inK(kk), clsOf = x => x.cls || String(x.path || '').split(' · ')[0], cls = [...new Set(xs.map(clsOf))];
          /* inside one kind, Jake's item classes (Small one-handed weapons...) get their own small headings */
          const groups = cls.length > 1 ? cls.map(c => [c, xs.filter(x => clsOf(x) === c)]) : [['', xs]];
          return `<section class="shop-sec"><h4 class="shop-h">${IC(ic)}${l}<small>${xs.length}</small></h4>${groups.map(([c, ys]) => `${cls.length > 1 ? `<h5 class="shop-sub">${esc(c || 'Other')}</h5>` : ''}<div class="shop-grid">${ys.map(x => card(x, c)).join('')}</div>`).join('')}</section>`; }).join('')}`
      : `<div class="note">${IC('info')}Nothing on the shelves right now.</div>`}
      ${sellBox()}`;
    return sheet(esc(sh.name || 'The store'), body, gm ? `<button type="button" class="btn" data-a="sheet" data-v="shop" data-c="${esc(sh.ch)}">${IC('left')}Back to setup</button>` : `<button type="button" class="btn primary" data-a="closeSheet">Done</button>`, {wide:true, lead:`<span class="shop-lead">${IC('coins')}</span>`});
  }
  case 'itemEd': {
    const d = v.ui.itd; if (!gm || !d) return '';
    const all = N.catItems();
    const opts = key => [...new Set(all.map(x => x[key]).filter(Boolean))].sort().map(x => `<option value="${esc(x)}">`).join('');
    /* Jake, Dec 2: Edit on an inventory row opens this same sheet (d.row). A catalog item can change every copy or only this one */
    const rw = d.row, wiki = [...(g.wiki || [])].sort((a, b) => a.title.localeCompare(b.title)), isBook = N.itemKind(d.kind)[0] === 'book';
    const rowTop = rw ? `<div class="itc-row"><p class="itc-in">${IC('bag')}<span>In ${esc(rw.who)}’s inventory.${d.from ? '' : d.id ? ' Only this copy has these changes; the catalog doesn’t list it.' : ' Saving keeps everything here on this one item; the catalog doesn’t list it.'}</span></p>
      ${d.from ? `<div><h4>Change</h4><div class="seg itc-scope"><button type="button" data-a="itdScope" data-v="all" aria-pressed="${d.scope === 'all'}">Every copy</button><button type="button" data-a="itdScope" data-v="one" aria-pressed="${d.scope === 'one'}">Only this one</button></div>
        <small class="muted itc-scope-t">${d.scope === 'all' ? 'Changes the catalog item and every inventory that has it.' : `Changes only ${esc(rw.who)}’s. The catalog item and other copies stay as they are.`}</small></div>` : ''}
      <label class="field itc-q"><span>How many</span><input class="inp" id="itq-${v.id}" data-i="itdQ" type="number" min="1" value="${esc(rw.q)}" inputmode="numeric"></label></div>` : '';
    const book = isBook ? `<button type="button" class="wipe-ok itc-ok" data-a="itdWk" aria-pressed="${!!d.wkOn}"><span class="bx">${d.wkOn ? IC('check') : ''}</span><span><b>Connect to wiki</b> · players with the book get a link to the entry. Players who can’t read it see the link locked, and tapping it tells you in GM notes</span></button>
      ${d.wkOn ? `<label class="field"><span>Wiki entry</span><select class="inp" id="itwk-${v.id}" data-i="itdWkSel"><option value="">Pick an entry</option>${wiki.map(e => `<option value="${esc(e.id)}"${d.wk === e.id ? ' selected' : ''}>${esc(e.title)}${e.gm ? ' (GM only)' : ''}</option>`).join('')}</select></label>` : ''}` : '';
    const body = `${rowTop}<label class="field"><span>Name</span><input class="inp" id="itn-${v.id}" data-i="itd" data-k="name" value="${esc(d.name)}" placeholder="e.g. Silver dagger" autocomplete="off"></label>
      <div><h4>Kind</h4><div class="chips itc-chips" role="group" aria-label="Kind">${N.ITEMK.map(([kk, l, i2]) => `<button type="button" class="cchip" data-a="itdKind" data-v="${kk}" aria-current="${N.itemKind(d.kind)[0] === kk}">${IC(i2)}${l}</button>`).join('')}</div></div>
      <div class="itc-two"><label class="field"><span>Class · optional</span><input class="inp" id="itc-${v.id}" data-i="itd" data-k="cls" value="${esc(d.cls || '')}" list="itcl-${v.id}" placeholder="e.g. Small one-handed weapons" autocomplete="off"><datalist id="itcl-${v.id}">${opts('cls')}</datalist></label>
        <label class="field"><span>Discipline · optional</span><input class="inp" id="itdi-${v.id}" data-i="itd" data-k="disc" value="${esc(d.disc || '')}" list="itdl-${v.id}" placeholder="e.g. Swords & Blades" autocomplete="off"><datalist id="itdl-${v.id}">${opts('disc')}</datalist></label></div>
      <button type="button" class="wipe-ok itc-ok" data-a="itdSilver" aria-pressed="${!!d.silver}"><span class="bx">${d.silver ? IC('check') : ''}</span><span><b>Silver</b> · +1 shift on hits against vampires and werewolves</span></button>
      <button type="button" class="wipe-ok itc-ok" data-a="itdUniq" aria-pressed="${!!d.uniq}"><span class="bx">${d.uniq ? IC('check') : ''}</span><span><b>Unique</b> · there is only one. Giving it to someone while another inventory has it asks you first</span></button>
      ${book}
      <div class="itc-picbox"><h4>Picture<small>${d.pic ? 'Players see it in stores and inventories' : 'Made from its name, what it does and its notes until you upload one'}</small></h4>
        <div class="itc-pic">${N.itemPic(d, 'big')}<div class="itc-pic-b"><button type="button" class="btn sm ${d.pic ? '' : 'primary'}" data-a="itdPic">${IC('upload')}${d.pic ? 'Change picture' : 'Upload a picture'}</button>
          ${d.pic ? `<button type="button" class="btn sm ghost" data-a="itdPicAdj">${IC('fit')}Adjust</button><button type="button" class="btn sm ghost" data-a="itdPicDel">${IC('trash')}Use the placeholder</button>` : `<button type="button" class="btn sm ghost" data-a="itdPh" title="The picture is made from the name, what it does and the notes. This picks the next shape those words point to">${IC('swap')}Try another picture</button>`}</div></div></div>
      <label class="field"><span>What it does · players read this when they get it</span><textarea class="inp" id="itdd-${v.id}" data-i="itd" data-k="d" rows="3" placeholder="e.g. A light blade that is easy to hide">${esc(d.d || '')}</textarea></label>
      <div class="itc-pv"><h4>${IC('eye').replace('<svg','<svg style="width:13px;height:13px;display:inline;vertical-align:-2px;margin-right:4px"')}For some players · optional</h4><p class="muted" style="margin:0 0 8px;font:600 12.5px/1.4 var(--f-ui)">Text only the players you pick can read, wherever they see this item: their inventory, a store, a fighter card. Everyone else sees the item without it.</p>
        ${(d.pv || []).map((p, i) => `<div class="pv-ed"><div class="pv-top"><span class="eyebrow">Note ${i + 1}</span><button type="button" class="ibtn sm" data-a="itdPvDel" data-v="${esc(p.id)}" aria-label="Remove note ${i + 1}" title="Remove this note">${IC('trash')}</button></div>
          <textarea class="inp" id="itpv-${esc(p.id)}-${v.id}" data-i="itdPv" data-k="${esc(p.id)}" rows="2" placeholder="e.g. You notice runes under the grip that only an Eundir scholar could read">${esc(p.text || '')}</textarea>
          ${N.seats().length ? `<div class="forwho" role="group" aria-label="Who can read note ${i + 1}">${N.seats().map(st => `<button type="button" data-a="itdPvSee" data-k="${esc(p.id)}" data-v="${st}" aria-pressed="${(p.see || []).includes(st)}">${N.av(N.personObj(st), 28)}${esc(pName(st))}</button>`).join('')}</div>
          <small class="pv-who">${(p.see || []).filter(st => G().P[st]).length ? `${esc(N.namesList((p.see || []).filter(st => G().P[st])))} can read this. Tap a player to add or remove them.` : 'Nobody picked yet, so only you see it.'}</small>` : `<small class="pv-who">No players yet.</small>`}</div>`).join('')}
        <button type="button" class="btn sm" data-a="itdPvAdd">${IC('plus')}Add a note for some players</button></div>
      <div><h4>Ratings</h4><p class="muted" style="margin:0 0 8px;font:600 12.5px/1.4 var(--f-ui)">Optional. The same ratings as on a card. When you give the item you can set them on the card too.</p>
        <div class="itc-gear">${N.ITEM_RATE.map(([kk, l]) => `<label class="field"><span>${l}</span>${N.gearSelect(`itg${kk}-${v.id}`, `data-i="itd" data-k="${kk}"`, d[kk])}</label>`).join('')}</div></div>
      <label class="field"><span>${lockIc}Your notes · only you see these</span><textarea class="inp" id="itdg-${v.id}" data-i="itd" data-k="gm" rows="3" placeholder="Where it is, who made it, rules for it…">${esc(d.gm || '')}</textarea></label>`;
    return sheet(d.id || rw ? `Edit ${esc(d.name || 'item')}` : 'New item', body,
      `${d.id && !rw ? `<button type="button" class="btn danger" data-a="itDel" data-v="${esc(d.id)}" style="flex:0 0 auto">${IC('trash')}Delete</button>` : ''}<button type="button" class="btn ghost" data-a="${rw ? 'itRowBack' : 'sheet'}" data-v="items">Cancel</button><button type="button" class="btn primary" data-a="itSave" ${d.name.trim() ? '' : 'disabled'}>${IC('check')}${d.id || rw ? 'Save' : 'Add item'}</button>`);
  }
  case 'itemGive': {
    const t = v.ui.itg, it = t && N.itemById(t.id); if (!gm || !it) return '';
    const pcs = N.pcs().filter(c => c.built), npcs = g.npcs, gs = N.itemCardGears(it);
    const who = t.to ? N.itemTo(t.to) : null;
    const body = `<div class="itc-row one">${N.itemPic(it)}<span class="itc-t"><b>${N.emoText(N.marks(esc(it.name)))}</b><small>${esc(N.itemKind(it.kind)[1])}</small>${N.itemNote(it) ? `<span class="itc-d">${N.emoText(N.marks(esc(N.itemNote(it))))}</span>` : ''}</span></div>
      <label class="field"><span>Give it to</span><select class="inp" id="itgt-${v.id}" data-i="itg" data-k="to"><option value="">Pick someone…</option>
        ${pcs.length ? `<optgroup label="Player characters">${pcs.map(c => `<option value="c:${esc(c.id)}" ${t.to === 'c:' + c.id ? 'selected' : ''}>${esc(c.short)} (${esc(G().P[c.player]?.name || 'player')})</option>`).join('')}</optgroup>` : ''}
        ${npcs.length ? `<optgroup label="NPCs">${npcs.map(n => `<option value="n:${esc(n.id)}" ${t.to === 'n:' + n.id ? 'selected' : ''}>${esc(n.name)}</option>`).join('')}</optgroup>` : ''}</select></label>
      ${it.uniq ? `<p class="muted" style="margin:0;font:600 12.5px/1.4 var(--f-ui)">Unique: there is only one.${(h => h ? ` ${esc(h.label)} has it now.` : ' Nobody has it yet.')(N.uniqHolder(it))}</p>` : `<div class="field"><span>How many</span><div class="gold-ed itc-q2"><button type="button" data-a="itgQ" data-d="-1" aria-label="One fewer" ${t.q <= 1 ? 'disabled' : ''}>−</button><input class="inp" id="itgq-${v.id}" data-i="itg" data-k="q" value="${t.q}" inputmode="numeric" pattern="[0-9]*" aria-label="How many"><button type="button" data-a="itgQ" data-d="1" aria-label="One more">+</button></div></div>`}
      ${gs.length ? `<button type="button" class="wipe-ok itc-ok" data-a="itgGear" aria-pressed="${!!t.gear}"><span class="bx">${t.gear ? IC('check') : ''}</span><span>Also set ${who ? `${esc(who.label)}’s` : 'their'} ratings on the card: ${gs.map(([kk, l]) => `<b>${l} ${who ? `${sgn(+who.o[kk] || 0)} → ` : ''}+${+it[kk]}</b>`).join(', ')}</span></button>` : ''}
      ${who && who.pc ? `<p class="muted" style="margin:0;font:600 12.5px/1.4 var(--f-ui)">${esc(G().P[who.o.player]?.name || 'The player')} gets a note in your private chat.</p>` : ''}`;
    return sheet(`Give ${esc(it.name)}`, body, `<button type="button" class="btn ghost" data-a="sheet" data-v="items">${IC('left')}Back</button><button type="button" class="btn primary" data-a="itGiveGo" ${who ? '' : 'disabled'}>${IC('hand')}Give</button>`);
  }
  case 'uniqAsk': {
    const a = v.ui.uniqAsk, it = a && N.itemById(a.id); if (!gm || !it) return '';
    return sheet('Move a unique item?', `<p style="margin:0;font:500 15px/1.5 var(--f-ui);color:var(--ink-2)">Are you sure you want to transfer <b>${esc(it.name)}</b> from <b>${esc(a.from)}</b> to <b>${esc(a.to)}</b>?</p>`,
      `<button type="button" class="btn ghost" data-a="uniqNo">No</button><button type="button" class="btn primary" data-a="itGiveGo" data-ok="1">${IC('check')}Yes, transfer it</button>`);
  }
  /* ---------------- Transfer gold or fate points (GM) ---------------- */
  case 'xfer': {
    const x = v.ui.xf; if (!gm || !x) return '';
    const r = N.xferInfo(x), k = r.k, fp = k === 'fp', pcs = N.pcs().filter(c => c.built), npcs = g.npcs;
    const num = n => fp ? String(n) : n.toLocaleString('en-US'), bal = o => `${num(N.xferBal(o, k))} ${fp ? 'FP' : 'gold'}`;
    const pick = (key, label) => `<label class="field"><span>${label}</span><select class="inp" id="xf${key}-${v.id}" data-i="xf" data-k="${key}"><option value="">Pick someone…</option>
        ${pcs.length ? `<optgroup label="Player characters">${pcs.map(c => `<option value="c:${esc(c.id)}" ${x[key] === 'c:' + c.id ? 'selected' : ''}>${esc(c.short)} · ${bal(c)}</option>`).join('')}</optgroup>` : ''}
        ${npcs.length ? `<optgroup label="NPCs">${npcs.map(n => `<option value="n:${esc(n.id)}" ${x[key] === 'n:' + n.id ? 'selected' : ''}>${esc(n.name)} · ${bal(n)}</option>`).join('')}</optgroup>` : ''}</select></label>`;
    const face = w => N.av(w.pc ? w.o : {name:w.o.name, portrait:w.o.portrait, color:'var(--c-npc)'}, 28);
    const ok = r.a && r.b && !r.err, unit = fp ? (r.q === 1 ? 'fate point' : 'fate points') : 'gold';
    const line = (w, h, d) => `<div class="shop-purse xf-row">${face(w)}<span class="xf-n">${esc(w.label)}</span><b>${num(h)}${ok ? ` → ${num(h + d)}` : ''}</b></div>`;
    const tells = [r.a, r.b].filter(w => w && w.pc && N.partyOf(w.o.player)).map(w => esc(w.label));
    const body = `<div class="seg" role="group" aria-label="What to transfer"><button type="button" data-a="xfK" data-v="gold" aria-pressed="${!fp}">${IC('coins')}Gold</button><button type="button" data-a="xfK" data-v="fp" aria-pressed="${fp}">${IC('star')}Fate points</button></div>
      ${pick('from', 'From')}
      <div class="xf-sw"><button type="button" class="btn sm ghost" data-a="xfSwap" ${x.from || x.to ? '' : 'disabled'}>${IC('swap')}Swap From and To</button></div>
      ${pick('to', 'To')}
      <div class="field"><span>How much</span><div class="gold-ed"><button type="button" data-a="xfQ" data-d="-1" aria-label="Less" ${r.q <= 1 ? 'disabled' : ''}>−</button><input class="inp" id="xfq-${v.id}" data-i="xf" data-k="q" value="${esc(x.qs != null ? x.qs : String(r.q))}" inputmode="numeric" pattern="[0-9]*" enterkeyhint="done" autocomplete="off" aria-label="How much ${fp ? 'fate points' : 'gold'}"><button type="button" data-a="xfQ" data-d="1" aria-label="More" ${r.q >= r.max ? 'disabled' : ''}>+</button><button type="button" class="btn sm ghost xf-all" data-a="xfAll" ${r.max > 1 && r.q !== r.max ? '' : 'disabled'}>All${r.max > 1 ? ` · ${num(r.max)}` : ''}</button></div></div>
      ${r.a && r.b && r.a.o !== r.b.o ? `<div class="xf-prev">${line(r.a, r.ha, -r.q)}${line(r.b, r.hb, r.q)}</div>` : ''}
      ${r.err ? `<div class="note">${IC('warn')}${esc(r.err)}</div>` : ''}
      ${ok ? `<p class="muted" style="margin:0;font:600 12.5px/1.4 var(--f-ui)">${tells.length ? `A line goes in the party chat for ${tells.join(' and ')}.` : 'No player gets a note.'}</p>` : ''}`;
    return sheet(fp ? 'Transfer fate points' : 'Transfer gold', body, `<button type="button" class="btn ghost" data-a="closeSheet">Cancel</button><button type="button" class="btn primary" data-a="xfGo" ${ok ? '' : 'disabled'}>${IC('swap')}${ok ? `Give ${num(r.q)} ${unit}` : 'Transfer'}</button>`);
  }
  /* ---------------- custom emoji (GM) ---------------- */
  case 'emoji': {
    const list = g.emoji, e = v.ui.emoNew, n = e ? N.emoName(e.n) : '', dup = !!n && list.some(x => x.n === n), full = list.length >= 80;
    const add = e ? `<div class="emo-new"><img src="${esc(e.d)}" alt=""><label class="field" style="flex:1;min-width:0"><span>Name</span><input class="inp" id="emn-${v.id}" data-i="emn" value="${esc(e.n)}" placeholder="e.g. dragon" autocomplete="off" autocapitalize="off"><small>${!n ? 'Letters, numbers and _ only.' : dup ? `:${esc(n)}: is already taken.` : `Type :${esc(n)}: in a message, or pick it from the emoji button.`}</small></label>
        <div class="row"><button type="button" class="btn ghost sm" data-a="emoCancel">Cancel</button><button type="button" class="btn primary sm" data-a="emoSave" ${n && !dup ? '' : 'disabled'}>${IC('check')}Add</button></div></div>`
      : `<button type="button" class="btn sm" data-a="emoAdd" style="justify-self:start" ${full ? 'disabled' : ''}>${IC('upload')}Upload a picture</button>`;
    const gifKey = `<div><h4>GIF search</h4><p class="muted" style="margin:0 0 8px;font:600 13px/1.4 var(--f-ui)">${g.gifKey ? 'On. Everyone can search GIFs from the smiley button in the chat.' : 'Off. Paste a free GIPHY key here to let everyone search GIFs. Pasting GIF links works without it.'}</p>
      <div class="gif-link"><input class="inp" id="gk-${v.id}" data-i="gifKey" value="${esc(v.ui.gifKeyD ?? g.gifKey ?? '')}" placeholder="GIPHY API key" autocomplete="off" autocapitalize="off" spellcheck="false"><button type="button" class="btn sm primary" data-a="gifKeySave">${IC('check')}Save</button></div></div>`;
    return sheet('Emoji and GIFs', `${gifKey}<h4 style="margin:6px 0 -6px">Custom emoji</h4><p class="muted" style="margin:0;font:600 13px/1.4 var(--f-ui)">Your own little pictures for reactions and messages. Everyone at the table can use them. A small square picture with a clear background works best. Animated GIF or WebP emoji (like Discord’s) keep moving.</p>
      ${add}
      ${list.length > 1 ? `<div class="row emo-ordrow"><button type="button" class="btn sm ${v.ui.emoOrd ? 'primary' : 'ghost'}" data-a="emoOrd" aria-pressed="${!!v.ui.emoOrd}">${IC(v.ui.emoOrd ? 'check' : 'swap')}${v.ui.emoOrd ? 'Done' : 'Change the order'}</button>${v.ui.emoOrd ? '<small class="muted">Drag one by its grip, or use the arrows. The emoji button lists them in this order.</small>' : ''}</div>` : ''}
      ${list.length ? `<div class="emo-list${v.ui.emoOrd ? ' ord' : ''}"${v.ui.emoOrd ? ' data-dnd="emo"' : ''}>${list.map((x, i) => `<div class="emo-it"${v.ui.emoOrd ? ` data-dk="${esc(x.n)}"` : ''}>${v.ui.emoOrd ? N.dndGrip(':' + x.n + ':') : ''}<img src="${esc(N.emoSrc(x))}" alt=""><b>:${esc(x.n)}:</b>${x.a ? '<small class="emo-mv" title="Animated">GIF</small>' : ''}${v.ui.emoOrd
        ? `<span class="emo-mvbtn"><button type="button" class="ibtn sm" data-a="emoMove" data-v="${esc(x.n)}" data-d="-1" aria-label="Move :${esc(x.n)}: earlier" title="Earlier" ${i ? '' : 'disabled'}>${IC('left')}</button><button type="button" class="ibtn sm" data-a="emoMove" data-v="${esc(x.n)}" data-d="1" aria-label="Move :${esc(x.n)}: later" title="Later" ${i < list.length - 1 ? '' : 'disabled'}>${IC('right')}</button></span>`
        : `<button type="button" class="ibtn sm" data-a="emoDel" data-v="${esc(x.n)}" aria-label="Remove :${esc(x.n)}:">${IC('trash')}</button>`}</div>`).join('')}</div>` : '<div class="note">' + IC('info') + 'No custom emoji yet.</div>'}
      ${full ? `<div class="note">${IC('info')}That’s the most Norne can keep (80). Remove one to add another.</div>` : ''}`,
      `<button type="button" class="btn primary" data-a="closeSheet">Done</button>`);
  }
  /* ---------------- a chat message (GM) ---------------- */
  case 'msgEdit': {
    const m = g.msgs.find(x => x.id === arg), d = v.ui.med; if (!m || !d) return '';
    return sheet('Edit message', `<p class="muted" style="margin:0;font:600 12.5px/1.4 var(--f-ui)">${esc(N.msgWho(m))} · ${esc(N.chName(m.ch, 'gm'))}. Everyone who can see it sees the new words, marked “edited”.</p>
      <textarea class="inp" id="med-${v.id}" data-i="med" rows="5" style="font:500 15.5px/1.45 var(--f-ui)">${esc(d.text)}</textarea>${medVoice(v, m, d)}`,
      `<button type="button" class="btn ghost" data-a="closeSheet">Cancel</button><button type="button" class="btn primary" data-a="msgSave" ${d.text.trim()?'':'disabled'}>${IC('check')}Save</button>`);
  }
  /* ---------------- group chats (GM) ---------------- */
  case 'grpEdit': {
    const d = v.ui.gd, seats = N.seats(), ready = N.groupsReady();
    const body = `${ready ? '' : `<div class="note">${IC('warn')}Group chats need the new Firebase security rules. Paste firestore.rules into Firebase &gt; Firestore &gt; Rules, press Publish, then reload.</div>`}
      <div><h4>Kind</h4><div class="seg"><button type="button" data-a="gdParty" data-v="0" aria-pressed="${!d.party}">${IC('whisper')}Group chat</button><button type="button" data-a="gdParty" data-v="1" aria-pressed="${!!d.party}">${IC('banner')}Party</button></div>
        <p class="muted" style="margin:8px 0 0;font:600 12.5px/1.4 var(--f-ui)">${d.party ? 'A party’s players only see each other’s characters, and this chat replaces Everyone for them. A player can be in one party at a time.' : 'An extra chat for a few players, like two characters running into each other. Everything else stays the same.'}</p></div>
      <div><h4>Speaking</h4><div class="seg"><button type="button" data-a="gdMeta" data-v="0" aria-pressed="${!d.meta}">${IC('mask')}In character</button><button type="button" data-a="gdMeta" data-v="1" aria-pressed="${!!d.meta}">${IC('chatL')}Meta only</button></div>
        <p class="muted" style="margin:8px 0 0;font:600 12.5px/1.4 var(--f-ui)">${d.meta ? 'Like Everyone: players show by their own name and Meta picture, never their character. Nobody speaks in character and no fights start here.' : 'Players can speak as their characters and switch to Meta, and you can narrate and start fights here.'}</p></div>
      <label class="field"><span>Name</span><input class="inp" id="gdn-${v.id}" data-i="gdName" value="${esc(d.name)}" placeholder="${d.party ? 'e.g. The river company' : 'e.g. Jack and Rachel'}" autocomplete="off"></label>
      <div><h4>Picture<small>${d.pic ? 'Shown beside the chat in the list' : 'None yet. The chat shows a ' + (d.party ? 'banner' : 'speech bubble')}</small></h4><div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">
        <button type="button" class="facebtn gdpic" data-a="gdPic" aria-label="${d.pic ? 'Change the picture' : 'Upload a picture'}">${d.pic ? N.av({name:d.name || '?', portrait:d.pic}, 52) : `<span class="av" style="--s:52px;--c:var(--line-3);background:var(--sunk);color:var(--ink-3);box-shadow:inset 0 0 0 1.5px var(--line-2)">${IC(d.party ? 'banner' : 'whisper')}</span>`}<span class="badge">${IC('image')}</span></button>
        <button type="button" class="btn sm ${d.pic ? 'ghost' : 'primary'}" data-a="gdPic">${IC('upload')}${d.pic ? 'Change' : 'Upload a picture'}</button>
        ${d.pic ? `<button type="button" class="btn sm ghost" data-a="gdPicFrame">${IC('fit')}Adjust</button><button type="button" class="btn sm ghost" data-a="gdPicNone">${IC('trash')}Remove</button>` : ''}</div></div>
      <div><h4>Who’s in it</h4><div class="forwho">${seats.map(s => { const other = d.party && (g.groups || []).find(x => x.party && x.id !== d.id && x.seats.includes(s)); return `<button type="button" data-a="gdSeat" data-v="${s}" aria-pressed="${d.seats.includes(s)}">${N.av(N.personObj(s), 28)}${esc(G().P[s]?.name || s)}${other ? `<small style="color:var(--ink-3);font-weight:600">· in ${esc(other.name)}</small>` : ''}</button>`; }).join('') || '<p class="muted" style="margin:0">No players yet.</p>'}</div>
      <p class="muted" style="margin:8px 0 0;font:600 12.5px/1.4 var(--f-ui)">Only these players and you can read the chat. Someone taken out keeps what was said while they were in it, and gets nothing new.${d.party ? ' Picking someone who is in another party moves them here.' : ''}</p></div>
      ${(() => { const was = d.id && (g.groups || []).find(x => x.id === d.id), add = was ? d.seats.filter(s => !was.seats.includes(s)) : []; if (!add.length) return '';
        const back = add.some(s => N.wasInGroup(d.id, s)), h = N.gdHistOf(d, add), n = N.msgCountOf('grp-' + d.id);
        const say = h === 'back' ? 'They get back what they read while they were here, plus the current scene and everything from now on. Nothing that was said while they were away.' : h === false ? 'They won’t see anything said here before you add them, only what comes after.' : `They can scroll back through the whole chat, from the first message.${n > 400 ? ` This chat has ${n} messages, and every one is saved again and sent to everybody’s device, which uses a big part of the day’s free database allowance.` : ''}`;
        return `<div><h4>${esc(N.namesOf(add))} can read</h4><div class="seg">${back ? `<button type="button" data-a="gdHist" data-v="b" aria-pressed="${h === 'back'}">${IC('clock')}What they saw before</button>` : ''}<button type="button" data-a="gdHist" data-v="1" aria-pressed="${h === true}">${IC('scroll')}Everything so far</button>${back ? '' : `<button type="button" data-a="gdHist" data-v="0" aria-pressed="${h === false}">${IC('clock')}From now on</button>`}</div>
        <p class="muted" style="margin:8px 0 0;font:600 12.5px/1.4 var(--f-ui)">${say}</p></div>`; })()}
      ${d.id ? `<button type="button" class="btn sm danger" data-a="sheet" data-v="grpDel" data-c="${esc(d.id)}" style="justify-self:start">${IC('trash')}Delete this group chat</button>` : ''}`;
    return sheet(d.id ? (d.party ? 'Edit party' : 'Edit group chat') : (d.party ? 'New party' : 'New group chat'), body, `<button type="button" class="btn ghost" data-a="closeSheet" style="flex:0 0 auto">Cancel</button><button type="button" class="btn primary lg" data-a="gdSave" ${d.name.trim() && d.seats.length && ready ? '' : 'disabled'}>${IC('check')}${d.id ? 'Save' : d.party ? 'Make the party' : 'Make the chat'}</button>`);
  }
  /* Jake: the GM ends the day in a roleplay party or group chat. A Narrator line with the new date (or "Date unknown"),
     then a Meta line saying the GM refreshes Fate points and Gold and runs Strength checks on Consequences */
  /* World > Calendar: the GM adds or edits an event on a day (Jake) */
  case 'calEv': {
    const d = v.ui.ced; if (!d || !gm) return '';
    const opt = (l, cur) => l.map((x, i) => `<option value="${i}"${i === cur ? ' selected' : ''}>${esc(x)}</option>`).join('');
    const days = [...Array(N.MONTHS[d.m][1])].map((_, i) => `<option value="${i + 1}"${i + 1 === +d.d ? ' selected' : ''}>${i + 1}</option>`).join('');
    const y = String(d.y || '').trim(), r = d.rep || {k:'none', n:1}, L = Math.max(1, parseInt(d.n, 10) || 1);
    const unit = {day:'days', week:'weeks', month:'months', year:'years'}[r.k];
    const end = L > 1 ? N.calFromAbs(N.calAbs(y, +d.m, +d.d) + L - 1) : null;
    const body = `${N.textTools(v)}<label class="field"><span>Event</span><input class="inp" id="cet-${v.id}" data-i="ced" data-k="title" value="${esc(d.title)}" placeholder="e.g. The duke’s wedding" maxlength="80" autocomplete="off"></label>
      <div class="ndgrid cegrid"><label class="field ndd"><span>Day</span><select class="inp" data-i="cedD">${days}</select></label>
        <label class="field ndm"><span>Month</span><select class="inp" data-i="cedM">${opt(N.MONTHS.map(x => x[0]), +d.m)}</select></label>
        <label class="field ndy"><span>Year</span><input class="inp" type="number" inputmode="numeric" data-i="ced" data-k="y" value="${esc(y)}" placeholder="Any"></label></div>
      <p class="muted" style="margin:-4px 0 0;font:600 12.5px/1.4 var(--f-ui)">Starts on a ${esc(N.WEEKDAYS[N.calWd(+d.m, +d.d)])}.${end ? ` Ends ${esc(N.dayLine({w:N.calWd(end.m, end.d), d:end.d, m:end.m, y:y ? String(end.y) : ''}))}.` : ''}</p>
      <div class="ndgrid cegrid2"><label class="field"><span>Lasts (days)</span><input class="inp" type="number" min="1" max="60" inputmode="numeric" data-i="ced" data-k="n" value="${L}"></label>
        <label class="field"><span>Time of day (optional)</span><input class="inp" id="cetod-${v.id}" data-i="ced" data-k="tod" value="${esc(d.tod || '')}" placeholder="e.g. Dusk, Third bell" maxlength="40" autocomplete="off"></label></div>
      <div><h4>Repeats</h4><div class="cepills cerep" role="group" aria-label="Repeats">${N.CAL_REP.map(([k, l]) => `<button type="button" data-a="ceRep" data-v="${k}" aria-pressed="${r.k === k}">${k === 'none' ? 'Never' : 'Every ' + l.toLowerCase().replace(/s$/, '')}</button>`).join('')}</div>
        ${unit ? `<label class="cevery"><span>Every</span><input class="inp" type="number" min="1" max="99" inputmode="numeric" data-i="ced" data-k="repN" value="${Math.max(1, parseInt(r.n, 10) || 1)}" aria-label="How many ${unit} apart"><span>${unit}${r.k === 'year' && !y ? ', in every year' : y ? `, from ${esc(N.MONTHS[d.m][0])} ${esc(y)} on` : ''}</span></label>` : ''}
        ${r.k === 'month' || r.k === 'year' ? `<div class="cepills ceby" role="group" aria-label="Falls on"><button type="button" data-a="ceBy" data-v="date" aria-pressed="${r.by !== 'nth'}">On the ${N.ordinal(+d.d)}${r.k === 'year' ? ' of ' + esc(N.MONTHS[d.m][0]) : ''}</button><button type="button" data-a="ceBy" data-v="nth" aria-pressed="${r.by === 'nth'}">On the ${esc(N.calNthText(+d.m, +d.d))}${r.k === 'year' ? ' of ' + esc(N.MONTHS[d.m][0]) : ''}</button></div>` : ''}</div>
      <div><h4>Colour</h4><div class="cecols" role="group" aria-label="Colour">${N.CAL_COLORS.map(([k]) => `<button type="button" data-a="ceColor" data-v="${k}" aria-pressed="${d.c === k}" style="--ec:${N.calColor(k)}"><i></i>${esc(N.calColorName(k))}</button>`).join('')}</div></div>
      ${calPinPick(v, d)}
      <label class="field"><span>Notes (optional)</span><textarea class="inp" id="cen-${v.id}" data-i="ced" data-k="note" rows="3" placeholder="What happens, where, who is there. A blank line starts a new paragraph; start a line with - for a bullet point.">${esc(d.note || '')}</textarea></label>
      <div><h4>Who sees it</h4>${N.audPick('ceAud', d, 'wiki')}</div>`;
    return sheet(d.id ? 'Edit event' : 'New event', body, `${d.id ? `<button type="button" class="btn danger" data-a="ceDel" style="flex:0 0 auto" aria-label="Delete this event">${IC('trash')}<span class="only-dt">Delete</span></button>` : ''}<button type="button" class="btn ghost" data-a="closeSheet" style="flex:0 0 auto">Cancel</button><button type="button" class="btn primary lg" data-a="ceSave" ${d.title.trim() ? '' : 'disabled'}>${IC('check')}${d.id ? 'Save event' : 'Add event'}</button>`);
  }
  /* World > Calendar: the GM writes a label for each event colour (everyone sees them in the legend) */
  case 'calColors': {
    if (!gm) return '';
    const labs = g.calLabels || {};
    return sheet('Colour labels', `<p class="muted" style="margin:0;font:600 13px/1.45 var(--f-ui)">Write what each colour means, e.g. Holidays or Markets. Players see the labels under the calendar.</p>
      <div class="celabs">${N.CAL_COLORS.map(([k, l]) => `<label class="field" style="--ec:${N.calColor(k)}"><span><i></i>${l}</span><input class="inp" id="cel-${k}-${v.id}" data-i="calLab" data-k="${k}" value="${esc(labs[k] || '')}" placeholder="${l}" maxlength="30" autocomplete="off"></label>`).join('')}</div>`,
      `<button type="button" class="btn primary lg" data-a="closeSheet">${IC('check')}Done</button>`);
  }
  case 'nextDay': {
    const d = v.ui.nday; if (!d || !gm) return '';
    const opt = (list, cur) => list.map((t, i) => `<option value="${i}"${i === cur ? ' selected' : ''}>${esc(t)}</option>`).join('');
    const days = Array.from({length:31}, (_, i) => i + 1).map(n => `<option value="${n}"${n === d.d ? ' selected' : ''}>${n}</option>`).join('');
    const dis = d.u ? ' disabled' : '';
    const body = `<p class="muted" style="margin:0;font:600 13px/1.45 var(--f-ui)">Ends the day in <b>${esc(N.chName(v.ui.ch, 'gm'))}</b>. ${d.from ? 'Filled in with the day after the last one you posted.' : 'Pick the new date.'}</p>
      <label class="ndunk"><input type="checkbox" data-i="ndayU"${d.u ? ' checked' : ''}><span><b>Unknown</b><small>Leave the date blank. The line reads “Date unknown”.</small></span></label>
      <div class="ndgrid${d.u ? ' off' : ''}">
        <label class="field ndw"><span>Day of the week</span><select class="inp" data-i="ndayW"${dis}>${opt(N.WEEKDAYS, d.w)}</select></label>
        <label class="field ndd"><span>Date</span><select class="inp" data-i="ndayD"${dis}>${days}</select></label>
        <label class="field ndm"><span>Month</span><select class="inp" data-i="ndayM"${dis}>${opt(N.MONTHS.map(x => x[0]), d.m)}</select></label>
        <label class="field ndy"><span>Year</span><input class="inp" id="ndy-${v.id}" data-i="ndayY" value="${esc(d.y || '')}" placeholder="e.g. 1204" autocomplete="off"${dis}></label>
      </div>
      ${!d.u && d.d > N.MONTHS[d.m][1] ? `<div class="note">${IC('warn')}${esc(N.MONTHS[d.m][0])} has ${N.MONTHS[d.m][1]} days in the calendar.</div>` : ''}
      <div class="ndchk"><h4>Also, for every player character here</h4>
        <label class="ndunk"><input type="checkbox" data-i="ndayRF"${d.rf ? ' checked' : ''}><span><b>Refresh Fate</b><small>Anyone below their Fate refresh goes up to it.</small></span></label>
        <label class="ndunk"><input type="checkbox" data-i="ndayRG"${d.rg ? ' checked' : ''}><span><b>Refresh gold</b><small>Anyone below their gold refresh (from Resources) goes up to it.</small></span></label>
        <label class="ndunk"><input type="checkbox" data-i="ndayCC"${d.cc ? ' checked' : ''}><span><b>Check Consequences</b><small>Rolls Strength for each consequence (heal, start recovery or prevent worsening) in GM notes, with the usual results.</small></span></label></div>
      <div><h4>What the chat gets</h4><div class="ndprev" id="ndp-${v.id}">${N.nextDayPrev(d)}</div></div>`;
    return sheet('Next day', body, `<button type="button" class="btn ghost" data-a="closeSheet" style="flex:0 0 auto">Cancel</button><button type="button" class="btn primary lg" data-a="ndayGo">${IC('sun')}Post the next day</button>`);
  }
  /* the GM's picture library (Jack): every picture Jake uploaded, in folders, to use for scenes, fights and map
     places, or to send in a chat. Opened from the chat's picture button it sends there */
  case 'piclib': {
    if (!gm) return '';
    const ui = v.ui, chat = arg === 'chat', list = N.plList(v), sel = g.pics.find(p => p.id === ui.picSel), cb = g.combat, dirs = g.picDirs || [];
    const chn = esc(N.chName(ui.ch, v.role));
    const th = p => `<button type="button" class="thumb plth${sel === p ? ' on' : ''}" data-a="picSel" data-v="${p.id}" aria-pressed="${sel === p}" aria-label="${esc(p.name || 'Picture')}">${N.bgPic(p.src)}${p.name || (p.dir && !ui.plDir) ? `<span>${esc(p.name || '')}${p.dir && !ui.plDir ? `<small>${esc((N.plDir(p.dir) || {}).name || '')}</small>` : ''}</span>` : ''}${cb.bg === p.src && cb.state !== 'off' ? '<em class="pl-tag">In the fight</em>' : ''}${N.seats().some(st => N.plSees(p, st)) ? `<em class="pl-eye" title="Players can see it">${IC('eye')}</em>` : ''}${sel === p ? `<span class="ck">${IC('check')}</span>` : ''}</button>`;
    const selCard = sel ? `<div class="pl-sel" aria-label="Picked picture"><div class="pl-prev">${N.bgPic(sel.src)}</div><div class="pl-ed">
        <label class="field"><span>Name</span><input class="inp" id="pln-${v.id}" data-i="plName" data-k="${sel.id}" value="${esc(sel.name || '')}" placeholder="e.g. The Drowned Lantern, back room" maxlength="40" autocomplete="off"></label>
        <label class="field"><span>Folder</span><select class="inp" data-i="plMove" data-k="${sel.id}"><option value="">Unsorted</option>${dirs.map(d2 => `<option value="${d2.id}" ${sel.dir === d2.id ? 'selected' : ''}>${esc(d2.name)}</option>`).join('')}<option value="+">New folder…</option></select></label>
        ${N.plSeePick(sel)}
      </div><div class="pl-acts">
        <button type="button" class="btn sm primary" data-a="picChat" data-v="${sel.id}">${IC('send')}Send in ${chn}</button>
        <button type="button" class="btn sm" data-a="picScene" data-v="${sel.id}">${IC('image')}Use as scene</button>
        ${cb.state !== 'off' ? `<button type="button" class="btn sm" data-a="picFight" data-v="${sel.id}">${IC('swords')}Use for the fight</button>` : ''}
        <button type="button" class="btn sm" data-a="picFrame" data-v="${sel.id}">${IC('fit')}Adjust framing</button>
        <button type="button" class="btn sm danger" data-a="picDel" data-v="${sel.id}">${IC('trash')}Delete</button>
      </div></div>` : '';
    const body = `<p class="muted" style="margin:0;font:600 12.5px/1.45 var(--f-ui)">${chat ? `Tap a picture, then Send. It goes in ${chn}${(ui.draft || '').trim() ? ', with what you typed under it' : ''}.` : `Upload as many as you like. Use them as a scene or fight picture or for a map place, or send one in a chat as a look at where everyone is.`} Only you see the library, until you show a picture or a folder to players.</p>
      <div class="pl-top"><button type="button" class="btn primary" data-a="picUpload">${IC('upload')}Upload pictures</button>${chat ? `<button type="button" class="btn" data-a="picDevice">${IC('image')}Send one from this device</button>` : ''}</div>
      ${N.plBar(v, true)}${selCard}
      <div class="thumbs pl-grid">${list.map(th).join('')}</div>
      ${!list.length ? `<p class="muted" style="margin:0;font:600 13px/1.4 var(--f-ui)">${g.pics.length ? (ui.plQ ? 'No picture has that name.' : 'This folder is empty. Pick a picture and choose this folder for it.') : 'No pictures yet. Upload a few places, people or moments you made, then use them whenever you like.'}</p>` : ''}`;
    return sheet(`Picture library${g.pics.length ? ` <small class="muted">${g.pics.length}</small>` : ''}`, body, `<button type="button" class="btn primary" data-a="closeSheet">Done</button>`, {wide:true, cls:'pl-sheet'});
  }
  /* Jake 2026-12-09: a player's pictures from the GM's library (the ones shown to them), in the GM's folders */
  case 'plView': {
    const pm = g.plMine || {d:[], p:[]}, ui = v.ui, ds = (pm.d || []).filter(d => (pm.p || []).some(p => p.dir === d.id)), f = ds.some(d => d.id === ui.plvDir) ? ui.plvDir : '';
    const list = (pm.p || []).filter(p => !f || p.dir === f), big = (pm.p || []).find(p => p.id === arg && arg);
    if (big) { const u = N.imgUrl(big.src); return sheet(esc(big.name || 'Picture'), `<img class="picbig" src="${esc(N.show(u))}" alt="${esc(big.name || 'Picture')}">`,
      `<button type="button" class="btn ghost" data-a="plvOpen" data-v="">${IC('left')}All pictures</button><a class="btn ghost" href="${esc(u)}" download="${esc((big.name || 'norne-picture').replace(/[^\w -]+/g, ''))}.jpg">${IC('download')}Save</a>`, {wide:true}); }
    const chip = (k, l, n, ic) => `<button type="button" class="cchip" data-a="plvDir" data-v="${esc(k)}" aria-pressed="${f === k}">${ic ? IC(ic) : ''}${esc(l)} <small>${n}</small></button>`;
    const body = `${ds.length ? `<div class="chips pl-dirs" role="group" aria-label="Folders">${chip('', 'All', (pm.p || []).length)}${ds.map(d => chip(d.id, d.name, pm.p.filter(p => p.dir === d.id).length, 'folder')).join('')}</div>` : ''}
      <div class="thumbs pl-grid">${list.map(p => `<button type="button" class="thumb plth" data-a="plvOpen" data-v="${esc(p.id)}" aria-label="${esc(p.name || 'Picture')}">${N.bgPic(p.src)}${p.name ? `<span>${esc(p.name)}</span>` : ''}</button>`).join('')}</div>
      ${!list.length ? `<p class="muted" style="margin:0;font:600 13px/1.4 var(--f-ui)">${esc(N.gmName())} hasn’t shown you any pictures yet.</p>` : ''}`;
    return sheet(`Pictures${(pm.p || []).length ? ` <small class="muted">${pm.p.length}</small>` : ''}`, body, `<button type="button" class="btn primary" data-a="closeSheet">Done</button>`, {wide:true, cls:'pl-sheet'});
  }
  /* a picture sent in chat, as big as the screen allows */
  case 'picView': {
    const m = g.msgs.find(x => x.id === arg); if (!m || !m.pic) return '';
    const pu = N.imgUrl(m.pic.u);
    return sheet(`${esc(N.msgPerson(m).name)}’s picture`, `<img class="picbig" src="${esc(N.show(pu))}" alt="${esc(m.text || 'Picture')}">${m.text ? `<p style="margin:0;font:500 15px/1.5 var(--f-ui);color:var(--ink-2)">${N.emoText(N.fmt(m.text))}</p>` : ''}`,
      `<a class="btn ghost" href="${esc(pu)}" download="norne-picture.jpg">${IC('download')}Save</a><button type="button" class="btn primary" data-a="closeSheet">Close</button>`, {wide:true});
  }
  case 'msgDel': {
    const m = g.msgs.find(x => x.id === arg); if (!m) return '';
    const what = m.text ? `“${esc(m.text.length > 140 ? m.text.slice(0, 140) + '…' : m.text)}”` : m.kind === 'roll' ? `the ${esc(m.roll.skill)} roll` : m.kind === 'scene' ? 'this scene change' : 'this card';
    return sheet('Delete this message?', `<p style="margin:0;font:500 15px/1.5 var(--f-ui);color:var(--ink-2)">${esc(N.msgWho(m))}: ${what} is removed for everyone. You can undo it for a few seconds.</p>`,
      `<button type="button" class="btn ghost" data-a="closeSheet">Keep it</button><button type="button" class="btn danger" data-a="msgDelGo" data-v="${esc(m.id)}">${IC('trash')}Delete</button>`);
  }
  /* ---------------- wiping a whole chat (GM): pick it, read the warning, then type its name ---------------- */
  case 'wipe': {
    const w = v.ui.wipe; if (!w) return '';
    const count = c => g.msgs.filter(m => m.ch === c).length, fights = N.allFights();
    const ic = c => N.chanIcon ? N.chanIcon(v, c) : '';
    if (w.step === 1 || !w.ch) {
      const rows = N.channelsFor('gm', true).map(c => {
        const n = count(c), fight = !!fights[c], off = fight || !n;
        return `<button type="button" class="wipe-ch" data-a="wipePick" data-v="${esc(c)}" aria-pressed="${w.ch === c}" ${off ? 'disabled' : ''}>${ic(c)}<span><b>${esc(N.chName(c, 'gm'))}</b><small>${esc(N.chSub(c, 'gm'))}</small></span><span class="n">${fight ? 'Fight on: end it first' : n ? `${n} message${n > 1 ? 's' : ''}` : 'Already empty'}</span></button>`;
      }).join('');
      return sheet('Wipe a chat', `<p class="muted" style="margin:0;font:600 13.5px/1.45 var(--f-ui)">Pick the one chat whose history you want to erase. Nothing is erased yet: two more checks come after this.</p>
        <div class="wipe-list" role="group" aria-label="Chat to wipe">${rows}</div>`,
        `<button type="button" class="btn ghost" data-a="closeSheet">Cancel</button><button type="button" class="btn danger" data-a="wipeStep" data-v="2" ${w.ch ? '' : 'disabled'}>Next${IC('right')}</button>`);
    }
    const name = esc(N.chName(w.ch, 'gm')), n = count(w.ch), who = w.ch === 'table' ? 'you and every player' : w.ch === 'gm' ? 'you' : N.grpOf(w.ch) ? `you and ${esc(N.namesOf(N.grpOf(w.ch).seats))}` : `you and ${name}`;
    const action = w.drop ? 'Delete group' : 'Wipe';
    const banner = `<div class="wipe-who">${ic(w.ch)}<span><small>${w.drop ? 'Group to delete' : 'Chat to wipe'}</small><b>${name}</b><small>${n} message${n > 1 ? 's' : ''} · ${esc(N.chSub(w.ch, 'gm'))}</small></span></div>`;
    if (w.step === 2) {
      const ready = !w.busy && !fights[w.ch] && ((w.url && w.requested) || (w.drop && !n));
      return sheet('This is permanent', `${banner}
        <div class="wipe-warn">${IC('warn')}<div><b>${w.drop ? 'Deleting this group removes ' + name + ' and its history' : 'Wiping ' + name + ' erases its history'} for ${who}.</b>
          <p>There’s no undo in Norne.${w.drop ? ' This also deletes the group’s saved party and fight records. The chat file does not contain them.' : ' Other chats stay intact.'}</p></div></div>
        ${fights[w.ch] ? '<p role="status">End the fight first.</p>' : n ? `<button type="button" class="btn" data-a="wipeExp" style="align-self:flex-start" ${w.busy ? 'disabled' : ''}>${IC('export')}${w.busy ? 'Preparing archive…' : w.url ? 'Refresh archive' : 'Prepare chat archive'}</button>
        ${w.url ? `<a class="btn primary" href="${esc(w.url)}" download="norne-chat-${new Date().toISOString().slice(0,10)}.json">${IC('download')}Download chat archive (.json)</a>` : ''}
        <small class="muted">All ${n} messages, including fight chat, developer notes and picture captions. Uploaded chat pictures are embedded. GIFs, external pictures and other linked media keep their references. Save those files separately. There is no automatic restore.</small>` : ''}
        ${w.report ? `<p class="wipe-warn" role="status">${esc(w.report)}</p>` : ''}
        <button type="button" class="wipe-ok" data-a="wipeOk" aria-pressed="${!!w.ok}" ${ready ? '' : 'disabled'}><span class="bx">${w.ok ? IC('check') : ''}</span><span>${n ? 'I’ve downloaded and checked the archive. ' : ''}I understand this deletion is permanent.</span></button>`,
        `<button type="button" class="btn ghost" data-a="${w.drop ? 'closeSheet' : 'wipeStep'}" data-v="1" ${w.busy ? 'disabled' : ''}>${IC('left')}${w.drop ? 'Cancel' : 'Back'}</button><button type="button" class="btn danger" data-a="wipeStep" data-v="3" ${w.ok && ready ? '' : 'disabled'}>Continue</button>`);
    }
    const match = N.wipeMatch(w);
    return sheet('Last chance', `${banner}
      <div class="wipe-warn">${IC('warn')}<div><b>Are you absolutely sure?</b> This is permanent. Type the chat’s name, <b class="nm">${name}</b>, to ${w.drop ? 'delete the group' : 'wipe it'}.</div></div>
      <input class="inp" id="wipe-${v.id}" data-i="wipeType" value="${esc(w.typed || '')}" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${name}" aria-label="Type ${name} to confirm">`,
      `<button type="button" class="btn ghost" data-a="wipeStep" data-v="2">${IC('left')}Back</button><button type="button" class="btn danger solid" data-a="wipeGo" ${match ? '' : 'disabled'}>${IC('trash')}${action} ${name} forever</button>`);
  }
  /* ---------------- a news edition (GM) ---------------- */
  case 'newsSet': {
    const i = g.news.issues.find(x => x.id === arg); if (!i) return '';
    return sheet(`No. ${esc(i.no)} · ${esc(i.headline)}`, `<div><h4>Who can read this edition</h4>${N.audPick('newsAud', i, 'news')}</div>
      <p class="muted" style="margin:0;font:600 12.5px/1.4 var(--f-ui)">Players you add get a note in their chat with you, only the first time. Edits never send a new note.</p>`,
      `<button type="button" class="btn danger" data-a="sheet" data-v="newsDel" data-c="${esc(i.id)}" style="flex:0 0 auto">${IC('trash')}Delete edition</button><button type="button" class="btn primary" data-a="closeSheet">Done</button>`);
  }
  case 'newsDel': {
    const i = g.news.issues.find(x => x.id === arg); if (!i) return '';
    return sheet('Delete this edition?', `<p style="margin:0;font:500 15px/1.5 var(--f-ui);color:var(--ink-2)">No. ${esc(i.no)}, “${esc(i.headline)}”, is removed for everyone. You can undo it for a few seconds.</p>`,
      `<button type="button" class="btn ghost" data-a="closeSheet">Keep it</button><button type="button" class="btn danger" data-a="newsDelGo" data-v="${esc(i.id)}">${IC('trash')}Delete edition</button>`);
  }
  }
  return '';
};

/* one picture tile in the scene window or one of its folders, ticked when it is the scene's picture */
/* Jake 2026-12-09: library pictures and folders are the GM's alone until he shows them to players (see: seats).
   A folder shown to a player shows every picture in it. N.plFor(seat) = what that player gets: {d:[folders], p:[pictures]} */
N.plSees = (p, st) => (p.see || []).includes(st) || (N.plDir(p.dir)?.see || []).includes(st);
N.plFor = st => { const g = G(), ps = (g.pics || []).filter(p => N.plSees(p, st) && String(p.src || '').length < 3000);
  const ds = (g.picDirs || []).filter(d => ps.some(p => p.dir === d.id) && (d.see || []).includes(st));
  return {d:ds.map(d => ({id:d.id, name:d.name})), p:ps.map(p => ({id:p.id, src:p.src, ...(p.name ? {name:p.name} : {}), ...(p.dir && ds.some(d => d.id === p.dir) ? {dir:p.dir} : {}), ...(p.w && p.h ? {w:p.w, h:p.h} : {})}))}; };
/* the GM's row of players for a picture (k = picture id) or a folder (f = folder id) */
N.plSeePick = (x, f) => { const st = N.seats(); if (!st.length) return ''; const on = s => (x.see || []).includes(s), all = st.every(on), fromDir = !f && N.plDir(x.dir);
  const at = f ? `data-f="${esc(x.id)}"` : `data-k="${esc(x.id)}"`;
  return `<div class="pl-see"><small>${f ? 'Players who can see this folder and every picture in it' : 'Players who can see this picture'}</small><div class="forwho" role="group" aria-label="Who sees it">
    <button type="button" data-a="plSee" ${at} data-v="*" aria-pressed="${all}"><span class="cic">${IC('users')}</span>All players</button>
    ${st.map(s => `<button type="button" data-a="plSee" ${at} data-v="${s}" aria-pressed="${on(s)}">${N.av(N.personObj(s), 24)}${esc(pName(s))}</button>`).join('')}</div>
    ${!f && fromDir && (fromDir.see || []).length ? `<small class="muted">Also seen through its folder, ${esc(fromDir.name)}: ${esc(N.namesList(fromDir.see.filter(s => G().P[s])))}.</small>` : !(x.see || []).length ? `<small class="muted">Only you see it.</small>` : ''}</div>`; };
/* a player's own copy (g.plMine) */
N.plMineOk = () => !!(G().plMine && (G().plMine.p || []).length);
N.plIn = (p, f) => !!p && (!f || (f === '-' ? !p.dir || !N.plDir(p.dir) : p.dir === f));
N.plList = v => { const f = v.ui.plDir || '', q = (v.ui.plQ || '').trim().toLowerCase();
  return G().pics.filter(p => N.plIn(p, f) && (!q || (p.name || '').toLowerCase().includes(q) || ((N.plDir(p.dir) || {}).name || '').toLowerCase().includes(q))); };
N.plBar = (v, edit) => {
  const g = G(), ui = v.ui, dirs = g.picDirs || [], f = ui.plDir || '', cur = N.plDir(f), loose = g.pics.filter(p => N.plIn(p, '-')).length;
  const chip = (k, l, n, ic) => `<button type="button" class="cchip" data-a="plDir" data-v="${esc(k)}" aria-pressed="${f === k}">${ic ? IC(ic) : ''}${esc(l)} <small>${n}</small></button>`;
  const chips = `<div class="chips pl-dirs" role="group" aria-label="Folders">${chip('', 'All', g.pics.length)}${dirs.length ? chip('-', 'Unsorted', loose) : ''}${dirs.map(d2 => chip(d2.id, d2.name, g.pics.filter(p => p.dir === d2.id).length, 'folder')).join('')}${edit ? `<button type="button" class="cchip" data-a="plDirNew">${IC('plus')}New folder</button>` : ''}</div>`;
  const nu = edit && ui.plNew ? `<div class="pl-row"><input class="inp" id="pldn-${v.id}" placeholder="${ui.plFile ? 'Folder for this picture' : 'Folder name, e.g. Taverns'}" maxlength="30" autocomplete="off" data-enter="plDirNew"><button type="button" class="btn sm primary" data-a="plDirNew">${IC('plus')}Add</button><button type="button" class="btn sm ghost" data-a="plDirCancel">Cancel</button></div>` : '';
  const ed = edit && cur ? (ui.plDirEd ? `<div class="pl-row"><input class="inp" id="plde-${v.id}" data-i="plDirName" data-k="${cur.id}" value="${esc(cur.name)}" maxlength="30" aria-label="Folder name"><button type="button" class="btn sm primary" data-a="plDirEd">${IC('check')}Done</button><button type="button" class="btn sm danger" data-a="plDirDel" data-v="${cur.id}">${IC('trash')}Delete folder</button></div>`
    : `<div class="pl-row pl-fold"><span>${IC('folder')}<b>${esc(cur.name)}</b>${(cur.see || []).length ? `<small class="pl-fsee">${IC('eye')}${esc(N.namesList(cur.see.filter(s => g.P[s])))}</small>` : ''}</span><button type="button" class="btn sm ${ui.plDirSee ? 'primary' : 'ghost'}" data-a="plDirSee" aria-pressed="${!!ui.plDirSee}">${IC('eye')}${ui.plDirSee ? 'Done' : 'Players'}</button><button type="button" class="btn sm ghost" data-a="plDirEd">${IC('pen')}Rename or delete</button></div>${ui.plDirSee ? N.plSeePick(cur, true) : ''}`) : '';
  const q = g.pics.length > 8 ? `<label class="itc-q pl-q">${IC('search')}<input class="inp" id="plq-${v.id}" data-i="plQ" value="${esc(ui.plQ || '')}" placeholder="Search by name or folder" autocomplete="off" aria-label="Search pictures"></label>` : '';
  return (g.pics.length || dirs.length || edit ? chips : '') + nu + ed + q;
};
function sdThumb(d, p){
  const on = p.place ? (d.place && d.place.map === p.place.map && d.place.rx === p.place.rx && d.place.ry === p.place.ry) : (d.art && d.art === p.art);
  return `<button type="button" class="thumb${on?' on':''}" ${p.up ? `data-a="sdPickUp" data-v="${esc(p.art)}"` : `data-a="sdPick" data-v="${esc(p.id)}"`} style="${N.sceneArt(p)};${p.place?'background-size:420% auto':''}">${N.scenePic(p)}<span>${esc(p.title)}<small>${esc(p.sub||'')}</small></span>${on?`<span class="ck">${IC('check')}</span>`:''}</button>`;
}
/* change the voice a message went out in: a player's line is their character or Meta, the GM's is Meta, the Narrator or an NPC */
function medVoice(v, m, d){
  if (!N.voiceFixable(m)) return '';
  const cur = d.as || N.msgVoice(m), row = inner => `<div class="field medv"><span>Sent as</span>${inner}<small class="muted">Pick the voice it should have gone out in.</small></div>`;
  if (m.by !== 'gm') {
    const nm = N.charVoiceName(m.by), b = (val, ic, label) => `<button type="button" data-a="medAs" data-v="${val}" aria-pressed="${cur === val}">${IC(ic)}${esc(label)}</button>`;
    return row(`<div class="seg medseg" role="group" aria-label="Sent as">${b('char', 'mask', nm)}${b('meta', 'chatL', 'Meta')}</div>`) + medLook(v, m, d, cur);
  }
  const vf = N.voicesFor(m.ch, m.as), o = n => `<option value="${esc(n)}" ${cur === n ? 'selected' : ''}>${esc(n)}</option>`;
  return row(`<select class="inp" id="medv-${v.id}" data-i="medAs" aria-label="Sent as"><option value="meta" ${cur === 'meta' ? 'selected' : ''}>Meta (you, out of character)</option>${o('Narrator')}${vf.here.length ? `<optgroup label="In this scene">${vf.here.map(o).join('')}</optgroup>` : ''}${vf.rest.length ? `<optgroup label="Everyone else">${vf.rest.map(o).join('')}</optgroup>` : ''}</select>`);
}
/* the GM picking which of a PC's names (aliases) and pictures a line shows (Jake, Nov 25), like changing its voice */
function medLook(v, m, d, cur){
  if (!isGM(v) || cur !== 'char') return '';
  const c = N.charOf(m.by), l = N.pcLooks(c); if (l.names.length < 2 && l.pics.length < 2) return '';
  const an = d.an && l.names.includes(d.an) ? d.an : c.short, ap = d.ap && l.pics.includes(d.ap) ? d.ap : c.portrait;
  return `${l.names.length > 1 ? `<div class="field medv"><span>Name</span><div class="seg medseg wrap" role="group" aria-label="Name it shows">${l.names.map(n => `<button type="button" data-a="medLook" data-k="n" data-v="${esc(n)}" aria-pressed="${n === an}">${esc(n)}</button>`).join('')}</div><small class="muted">${esc(c.short)}’s own name or one of their aliases.</small></div>` : ''}
    ${l.pics.length > 1 ? `<div class="field medv"><span>Picture</span><div class="pcas-pics" role="group" aria-label="Picture it shows">${l.pics.map((p, i) => `<button type="button" data-a="medLook" data-k="p" data-v="${i}" aria-pressed="${p === ap}" aria-label="${i ? 'Picture ' + (i + 1) : 'Main portrait'}">${N.av({name:an, portrait:p, color:c.color}, 40)}</button>`).join('')}</div></div>` : ''}`;
}
/* Profile (Jack, 2026-12-14: "organize the settings"): the same groups on every screen. A phone gets one scrolling list of
   cards; a computer gets a wider window with the groups down the left and the open group on the right (ui.profSec).
   Two-way settings are switches (a tap flips them: data-v is the value it turns to). Switching character is not here:
   press and hold your picture (js/app.js seatWheel). */
const swRow = (a, on, label, ic, sub = '') => `<button type="button" class="toggle setrow" data-a="${a}" data-v="${on ? 'off' : 'on'}" aria-pressed="${!!on}">${ic ? IC(ic) : ''}<span>${label}${sub ? `<small>${sub}</small>` : ''}</span><span class="sw"></span></button>`;
const linkRow = (attrs, ic, label, end = IC('right')) => `<button type="button" class="setlink" ${attrs}>${IC(ic)}<span>${label}</span><span class="end">${end}</span></button>`;
function profSecs(v){
  const g = G(), gm = isGM(v), me = N.personObj(v.role), mp = N.metaPic(v.role), my = N.me(), c = !gm && N.charOf(v.role);
  const pending = N.MEMBERS.filter(m => m.role === 'pending').length, nl = N.nlLook(v);
  const S = [];
  S.push({id:'you', ic:'user', name:'You', body:`<div class="prof"><button type="button" class="facebtn" data-a="metaUp" aria-label="Change my Meta picture">${N.av(me,56)}<span class="badge">${IC('image')}</span></button><span><b>${esc(my?.name || me.name)}</b><small>${gm?'Game master':'Player'} · ${esc(my?.email || 'signed in with Google')}</small></span></div>
    <div class="setcard">
      <div class="setrow2"><span>${IC('image')}Meta picture</span><span class="row" style="gap:6px">${mp ? `<button type="button" class="btn sm ghost" data-a="metaFrame">${IC('fit')}Adjust</button><button type="button" class="btn sm ghost" data-a="metaNone" aria-label="Remove my Meta picture">${IC('trash')}</button>` : ''}<button type="button" class="btn sm${mp ? ' ghost' : ' primary'}" data-a="metaUp">${IC('upload')}${mp ? 'Change' : 'Upload'}</button></span></div>
      ${gm ? '' : linkRow('data-a="tab" data-v="hero"', 'hero', `My character${c && c.built ? '' : '<small>Not made yet</small>'}`)}
      ${!gm && N.figOk && N.figOk() ? linkRow('data-a="figOpen"', 'helm', 'Toy figure maker') : ''}
    </div>
    <div class="setcard">${linkRow('data-a="sheet" data-v="credits"', 'heart', 'Art credits')}${linkRow('data-a="signOut"', 'signout', 'Sign out', '')}</div>`});
  if (gm) S.push({id:'table', ic:'crown', name:'Table', body:`<div class="setcard">
    ${linkRow('data-a="sheet" data-v="players"', 'userplus', 'Players and sign-ins', pending ? `<span class="badge">${pending}</span>` : IC('right'))}
    ${linkRow('data-a="sheet" data-v="import"', 'upload', 'Import lore')}
    ${linkRow('data-a="sheet" data-v="export"', 'export', 'Export')}</div>`});
  S.push({id:'look', ic:'sun', name:'Look', body:`<div class="setcard">
      <div class="setrow2"><span>${IC(v.theme === 'day' ? 'sun' : 'moon')}Appearance</span><div class="seg" role="group" aria-label="Appearance"><button type="button" data-a="theme" data-v="night" aria-pressed="${v.theme==='night'}">${IC('moon')}Night</button><button type="button" data-a="theme" data-v="day" aria-pressed="${v.theme==='day'}">${IC('sun')}Day</button></div></div>
      ${swRow('todTint', v.tod !== false, 'Time of day tint', 'clock')}
    </div>
    <div><h4>Theme</h4>${stylePick(v)}</div>
    <div><h4>Text size</h4>${fzPick(v)}</div>`});
  /* the 3D map is everyone's Map tab; a device that can't run it well turns it off here and gets the flat maps */
  const m3d = N.map3dOk && N.map3dOk() ? `<div class="setcard">${swRow('map3d', N.map3dSaved(), '3D map', 'globe', [N.map3dNote() ? `<b>${esc(N.map3dNote())}</b>` : '', N.map3dGpu ? esc(N.map3dGpu()) : ''].filter(Boolean).join('<br>'))}</div>` : '';
  S.push({id:'gfx', ic:'sparkle', name:'Graphics', body:gfxPick(v) + m3d});
  S.push({id:'device', ic:'gear', name:'This device', body:`<div class="setcard">
      ${notifyToggle()}</div>`});
  const T = [
    N.isJack() ? swRow('gmTest', !!N.TEST, 'GM test mode', 'potion') : '',
    N.dtopOk && N.dtopOk(v) ? swRow('dtop', N.dtopSaved(), 'Screen real estate test', 'split') : '',
    N.nlAny() && !N.nlLookOnly() ? `<div class="setrow2"><span>${IC('rows2')}Layout</span><div class="seg" role="group" aria-label="Layout"><button type="button" data-a="lay" data-v="classic" aria-pressed="${v.lay !== 'new'}">Classic</button><button type="button" data-a="lay" data-v="new" aria-pressed="${v.lay === 'new'}">New</button></div></div>` : '',
    N.nl.tipKeepOk() ? swRow('tipKeep', N.nl.tipKeep(), 'Keep showing tips', 'info') : ''].filter(Boolean);
  if (T.length) S.push({id:'tests', ic:'potion', name:'Tests', body:`<div class="setcard">${T.join('')}</div>`});
  return S;
}
function profSheet(v){
  const S = profSecs(v);
  if (v.dev === 'phone') return sheet('Settings', S.map((x, i) => i ? `<section class="setsec"><h4>${x.name}</h4>${x.body}</section>` : `<section class="setsec">${x.body}</section>`).join(''), '', {cls:'setsh'});
  const cur = S.find(x => x.id === v.ui.profSec) || S[0];
  return sheet('Settings', `<div class="setdt"><nav class="setnav" aria-label="Settings">${S.map(x => `<button type="button" data-a="profSec" data-v="${x.id}" aria-current="${x === cur ? 'page' : 'false'}">${IC(x.ic)}<span>${x.name}</span></button>`).join('')}</nav>
    <div class="setpane scroll" data-sk="setpane"><h3>${cur.name}</h3>${cur.body}</div></div>`, '', {wide:true, cls:'setsh dt'});
}
/* Settings > Graphics (Jack, 2026-12-16; js/gfx.js): the five levels and Custom, then every lever with what it costs to run
   and how much it shows. A lever changed while on a level starts Custom from that level. The levers stay folded until
   opened, and show by themselves on Custom */
N.gfxOpenNow = v => v.ui.gfxOpen ?? N.gfx().custom;
function gfxPick(v){
  const gx = N.gfx(), X = N.GFX, mode = gx.custom ? 'custom' : gx.level, base = gx.custom ? N.gfxPreset(gx.level) : null, open = N.gfxOpenNow(v);
  const lv = (id, name, who) => `<button type="button" class="gx-lv" role="radio" data-a="gfx" data-v="${id}" aria-checked="${mode === id}"><i aria-hidden="true"></i><b>${name}</b><span>${who}</span>${id === 'custom' && gx.custom ? `<em>From ${X.LEVEL_INFO[gx.level].name}</em>` : ''}</button>`;
  const dots = n => `<span class="gx-dots" aria-hidden="true">${[1, 2, 3].map(i => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span>`;
  const lever = L => { const cur = gx[L.id], moved = base && base[L.id] !== cur;
    return `<div class="gx-row${moved ? ' moved' : ''}"><div class="gx-h"><b>${L.name}</b><span class="gx-tags"><span class="gx-cost ${L.cost}" title="What it costs to run">${X.COST_NAME[L.cost]}</span><span class="gx-look" title="How much it shows">${dots(L.looks)}</span></span></div>
      <div class="seg gx-seg" role="group" aria-label="${esc(L.name)}">${L.opts.map(([x, t]) => `<button type="button" data-a="gfxLever" data-k="${L.id}" data-v="${x}" aria-pressed="${cur === x}">${t}</button>`).join('')}</div></div>`; };
  return `<div class="setcard gx-lvs" role="radiogroup" aria-label="Graphics level">${X.LEVELS.map(id => lv(id, X.LEVEL_INFO[id].name, X.LEVEL_INFO[id].who)).join('')}${lv('custom', 'Custom', 'Your own mix')}</div>
    <div class="setcard">${linkRow('data-a="gfxOpen" aria-expanded="' + open + '"', 'list', 'Each setting', IC(open ? 'minus' : 'plus'))}</div>
    ${open ? `<div class="gx-levers">${X.GROUPS.map(G => `<section class="gx-grp"><h4>${G.name}</h4><div class="setcard">${X.LEVERS.filter(L => L.g === G.id).map(lever).join('')}</div></section>`).join('')}</div>` : ''}`;
}
function notifyToggle(){
  const st = N.notifyState ? N.notifyState() : 'none';
  const sub = {on:N.notifyPush && N.notifyPush() ? 'You get a ping for new messages, rolls and news, even with Norne closed.' : 'You get a ping for new messages, rolls and news while Norne is open but not in front.', off:'Get a ping for new messages, rolls and news on this device.',
    blocked:'Your browser blocks them for this site. Allow notifications in its site settings, then try again.', install:'On iPhone, add Norne to your home screen first (Share > Add to Home Screen), then turn this on there.', none:'This browser can’t show notifications.'}[st];
  return `<button type="button" class="toggle" data-a="notify" aria-pressed="${st==='on'}">${IC(st==='on'?'herald':'clock')}<span>Notifications on this device<small>${sub}</small></span><span class="sw"></span></button>`;
}
/* every style as a card: a little Night and Day picture of it, its name, and a tick on the one in use */
function stylePick(v){
  const sw = t => `<i style="--sw-bg:${t.bg};--sw-card:${t.card};--sw-ink:${t.ink};--sw-acc:${t.acc};--sw-hi:${t.hi}"><b></b><b></b><em></em></i>`;
  return `<div class="stylepick">${N.stylesFor().map(s => `<button type="button" class="stc" data-a="style" data-v="${s.id}" aria-pressed="${v.style===s.id}">
    <span class="sw" aria-hidden="true">${sw(s.night)}${sw(s.day)}</span><span class="t"><b>${esc(s.name)}</b></span>${v.style===s.id?`<span class="ck">${IC('check')}</span>`:''}</button>${v.style===s.id && s.pals ? palPick(v, s) : ''}`).join('')}</div>`;
}
/* the colour schemes of the style in use, right under its card */
function palPick(v, s){
  const cur = N.palOk(s.id, v.pal);
  return `<div class="palpick" role="group" aria-label="Colour scheme">${s.pals.map(p => `<button type="button" data-a="pal" data-v="${p.id}" aria-pressed="${cur===p.id}"><i style="--pa:${p.a};--pb:${p.b}"></i><span>${esc(p.name)}</span></button>`).join('')}</div>`;
}
/* five sizes as a row of growing A's, with a line of sample text at the picked size underneath */
function fzPick(v){
  return `<div class="fzpick"><div class="seg" role="group" aria-label="Text size">${N.FONT_SIZES.map(f => `<button type="button" data-a="fz" data-v="${f.id}" aria-pressed="${v.fz===f.id}" aria-label="${f.name}" title="${f.name}"><span style="--a:${Math.round(15*f.k)}px">A</span></button>`).join('')}</div>
    <p class="fzs"><b>${esc((N.FONT_SIZES.find(f => f.id === v.fz) || {}).name || '')}</b> · The lantern gutters as the rain comes in over the river.</p></div>`;
}
function portraitPick(sel, act, up){
  const custom = sel && !PORTRAITS.includes(sel) ? N.faceUrl(sel) : null;
  /* Upload and your own picture come first, so the new picture is in view right after the framing editor closes;
     tapping your own picture opens the framing editor again */
  return `<div class="who-row"><button type="button" data-a="${up}"><span class="av" style="--s:52px;--c:var(--line-3);background:var(--sunk);color:var(--ink-3);box-shadow:inset 0 0 0 1.5px var(--line-2)">${IC('upload').replace('<svg','<svg style="width:20px;height:20px"')}</span><span>Upload</span></button>${custom ? `<button type="button" aria-pressed="true" data-a="${up.replace('Upload', 'Frame')}" title="Adjust framing"><span class="av" style="--s:52px;--c:var(--gold)"><img src="${esc(custom)}" alt="" style="${N.frameCss(sel)}"></span><span>Adjust</span></button>` : ''}${PORTRAITS.map(p => `<button type="button" data-a="${act}" data-v="${p}" aria-pressed="${sel===p}"><span class="av" style="--s:52px;--c:var(--gold)"><img src="${N.FACE(p)}" alt="" loading="lazy"></span></button>`).join('')}</div>`;
}
/* a skill ladder editor: rungs from top to bottom, each with a cap (or none) */
function skillLadder(v, d, sel, del, rungs){
  const used = Object.keys(d.skills);
  const free = N.MUNDANE.filter(k => !used.includes(k)), freeM = N.MAGIC.filter(k => !used.includes(k));
  const opts = free.map(k => `<option>${k}</option>`).join('') + (freeM.length ? `<optgroup label="Magic">${freeM.map(k => `<option value="${k}">${k}${k==='Enchantment Magic'?' (elves only)':''}</option>`).join('')}</optgroup>` : '');
  const mv = del.replace('Del', 'Mv'), top = rungs[0][0], low = rungs[rungs.length-1][0];
  return `<div class="lad">${rungs.map(([x,w,n]) => { const here = used.filter(k => d.skills[k] === x); return `<div class="rung"><span class="lv"><b>${sgn(x)}</b>${w}${n?` · ${here.length}/${n}`:''}</span><span class="sks">${here.map(k => `<span class="skc"><b>${esc(k)}</b><button type="button" data-a="${mv}" data-v="${esc(k)}" data-d="-1" aria-label="Lower ${esc(k)}" title="Lower" ${x<=low?'disabled':''}>${IC('minus')}</button><button type="button" data-a="${mv}" data-v="${esc(k)}" data-d="1" aria-label="Raise ${esc(k)}" title="Raise" ${x>=top?'disabled':''}>${IC('plus')}</button><button type="button" data-a="${del}" data-v="${esc(k)}" aria-label="Remove ${esc(k)}" title="Remove">${IC('x')}</button></span>`).join('')}${!n || here.length < n ? `<select class="inp" data-i="${sel}" data-x="${x}" id="${sel}${x}-${v.id}" style="width:auto;min-height:34px;padding:4px 10px;border-radius:999px;font-size:14px"><option value="">+ Add</option>${opts}</select>` : ''}</span></div>`; }).join('')}</div>`;
}
/* Jake (2026-11-19): a calendar event's map pin is picked by walking the map folders (folder › map › its places)
   instead of one long list, with a search over every place. d.pb = {at:'d:<folder>'|'m:<map>'|null, q} */
const evPins = m => (m.pins || []).filter(p => p.type !== 'party').sort((a, b) => (a.label || '').localeCompare(b.label || ''));
function calPinPick(v, d){
  const g = G(), pb = d.pb = d.pb || {at:null, q:''}, cur = d.pin && g.maps.find(m => m.id === d.pin.m), cp = cur && cur.pins.find(p => p.id === d.pin.p);
  const head = `<div class="cepin-h"><span class="cepin-l">Map pin (optional)</span>${cp ? `<span class="cepin-cur">${IC('pinL')}<span><b>${esc(cp.label || 'Place')}</b><small>${esc([N.dirName(N.mapDirOf(cur)), cur.name || 'Map'].filter(Boolean).join(' › '))}</small></span><button type="button" class="xb" data-a="cePin" data-v="" aria-label="No pin">${IC('x')}</button></span>` : '<span class="cepin-none">No pin</span>'}</div>`;
  const withPins = g.maps.filter(m => evPins(m).length);
  if (!withPins.length) return `<div class="cepin">${head}<p class="muted cepin-empty">No places on the maps yet.</p></div>`;
  const pinBtn = (m, p, where) => `<button type="button" class="cepin-r pin-r" data-a="cePin" data-v="${m.id}:${p.id}" aria-pressed="${!!(d.pin && d.pin.m === m.id && d.pin.p === p.id)}">${IC('pinL')}<span><b>${esc(p.label || 'Place')}</b>${where || p.sub ? `<small>${esc([p.sub, where].filter(Boolean).join(' · '))}</small>` : ''}</span></button>`;
  const q = (pb.q || '').trim().toLowerCase();
  let body;
  if (q) {
    const hits = withPins.flatMap(m => evPins(m).filter(p => `${p.label || ''} ${p.sub || ''}`.toLowerCase().includes(q)).map(p => [m, p]));
    body = hits.length ? hits.slice(0, 60).map(([m, p]) => pinBtn(m, p, [N.dirName(N.mapDirOf(m)), m.name || 'Map'].filter(Boolean).join(' › '))).join('') : '<p class="muted cepin-empty">No place by that name.</p>';
  } else {
    const at = String(pb.at || ''), map = at.startsWith('m:') && g.maps.find(m => m.id === at.slice(2)), dir = map ? N.mapDirOf(map) : at.startsWith('d:') && N.dirById(at.slice(2)) ? at.slice(2) : null;
    const crumbs = [['', 'All maps'], ...N.dirPath(dir).map(x => ['d:' + x.id, x.name]), ...(map ? [['m:' + map.id, map.name || 'Map']] : [])];
    const nav = `<div class="cepin-crumbs">${crumbs.map(([k, l], i) => i === crumbs.length - 1 ? `<b>${esc(l)}</b>` : `<button type="button" data-a="cePb" data-v="${esc(k)}">${esc(l)}</button>${IC('right')}`).join('')}</div>`;
    if (map) body = nav + evPins(map).map(p => pinBtn(map, p)).join('');
    else {
      const ids = id => new Set(N.dirTree(id)), nPins = id => { const s = ids(id); return withPins.filter(m => s.has(N.mapDirOf(m))).reduce((a, m) => a + evPins(m).length, 0); };
      const dirs = N.dirKids(dir).filter(x => nPins(x.id)), maps = withPins.filter(m => N.mapDirOf(m) === dir).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
      body = nav + dirs.map(x => `<button type="button" class="cepin-r" data-a="cePb" data-v="d:${esc(x.id)}">${IC('folder')}<span><b>${esc(x.name)}</b><small>${nPins(x.id)} places</small></span>${IC('right')}</button>`).join('')
        + maps.map(m => `<button type="button" class="cepin-r" data-a="cePb" data-v="m:${esc(m.id)}">${IC('mapL')}<span><b>${esc(m.name || 'Map')}</b><small>${evPins(m).length} ${evPins(m).length === 1 ? 'place' : 'places'}</small></span>${IC('right')}</button>`).join('');
    }
  }
  return `<div class="cepin">${head}<div class="pop-find cepin-find">${IC('search')}<input class="inp" id="cepq-${v.id}" data-i="cePinQ" value="${esc(pb.q || '')}" placeholder="Find a place on any map" autocomplete="off"></div><div class="cepin-list scroll">${body}</div></div>`;
}
/* the scene sheet: for each NPC with several pictures, which one they use in this scene (Jake, 2026-11-19).
   One the GM just tapped (d.picFor) asks first and joins the scene with the picture picked. */
function sdPicsHtml(d){
  const names = [...new Set([...(d.picFor ? [d.picFor] : []), ...d.cast])].filter(nm => N.npcPics(N.npcByName(nm)).length > 1);
  if (!names.length) return '';
  return `<div class="sdpics">${names.map(nm => { const n = N.npcByName(nm), ps = N.npcPics(n), ask = d.picFor === nm, cur = ask ? null : d.cpics && ps.includes(d.cpics[nm]) ? d.cpics[nm] : n.portrait;
    return `<div class="sdpic${ask ? ' ask' : ''}"><span class="sdpic-l"><b>${esc(nm)}</b><small>${ask ? 'Pick their picture for this scene to add them' : 'Picture in this scene'}</small></span><span class="sdpic-o" role="radiogroup" aria-label="${esc(nm)}’s picture">${ps.map((p, i) => `<button type="button" role="radio" data-a="sdPic" data-n="${esc(nm)}" data-v="${i}" aria-checked="${p === cur}" title="${i ? `Picture ${i + 1}` : 'Main portrait'}">${N.av({name:nm, portrait:p, color:'var(--c-npc)'}, 44)}</button>`).join('')}</span></div>`; }).join('')}</div>`;
}
/* disciplines for the skills that need one: a magic takes exactly one, the others can take several.
   "Other" lets the GM write in a discipline that isn't on the list; ones already written in elsewhere are suggested */
function discPick(v, d, act){
  const ks = Object.keys(d.skills).filter(k => (N.DISC[k] || []).length).sort((a,b) => d.skills[b] - d.skills[a]);
  if (!ks.length) return '';
  const g = G(), all = [...Object.values(g.chars || {}), ...(g.npcs || [])], oth = v.ui.dOth || {};
  return `<div style="display:grid;gap:10px;margin-top:12px">${ks.map((k, ki) => { const mag = N.MAGIC.includes(k), have = N.discOf(d, k), list = N.DISC[k];
    const own = have.filter(x => !list.includes(x)), seen = [...new Set(all.flatMap(o => N.discOf(o, k)))].filter(x => !list.includes(x) && !have.includes(x));
    const chip = (x, on, ic) => `<button type="button" class="cchip" data-a="${act}" data-s="${esc(k)}" data-v="${esc(x)}" aria-current="${on}" style="padding:0 12px"${ic ? ` aria-label="Remove ${esc(x)}"` : ''}>${esc(x)}${ic ? IC('x') : ''}</button>`;
    const id = `dot${ki}-${act}-${v.id}`, txt = oth[act + '|' + k] || '';
    return `<div class="field"><span>${esc(k)} · ${mag ? 'pick its one discipline' : 'disciplines'}${have.length ? '' : ' <b style="color:var(--ember)">· none picked</b>'}</span><div class="dchips">${list.map(x => chip(x, have.includes(x))).join('')}${own.map(x => chip(x, true, 1)).join('')}</div>
      <div class="dother"><input class="inp" id="${id}" data-i="dOth" data-s="${esc(k)}" data-act="${act}" value="${esc(txt)}" placeholder="Other discipline" list="${id}l" autocomplete="off" maxlength="40"><datalist id="${id}l">${seen.map(x => `<option value="${esc(x)}">`).join('')}</datalist><button type="button" class="btn sm ghost" data-a="${act}Other" data-s="${esc(k)}" ${txt.trim() ? '' : 'disabled'}>${IC('plus')}Add</button></div></div>`; }).join('')}</div>`;
}
/* Gender (Jake 2026-12-13): optional, one of N.GENDERS, kept as gen on the card */
const genPick = (v, d, pre) => `<label class="field"><span>Gender</span><select class="inp" id="${pre}gn-${v.id}" data-i="${pre}" data-k="gen"><option value=""${d.gen ? '' : ' selected'}>Not set</option>${N.GENDERS.map(x => `<option${d.gen === x ? ' selected' : ''}>${x}</option>`).join('')}</select></label>`;
const raceList = v => `<datalist id="races-${v.id}">${N.RACES.map(r => `<option value="${r}">`).join('')}</datalist><datalist id="nats-${v.id}">${N.nations().map(r => `<option value="${esc(r)}">`).join('')}</datalist>`;
const stunts = (v, d, pre) => `<div style="display:grid;gap:8px">${d.stunts.map(([n,t],i) => `<div style="display:grid;gap:6px;padding:10px;border-radius:14px;background:var(--raise);box-shadow:inset 0 0 0 1px var(--line)"><div style="display:flex;gap:6px"><input class="inp" id="${pre}sn${i}-${v.id}" data-i="${pre}" data-k="stn" data-n="${i}" value="${esc(n)}" placeholder="Stunt name"><button type="button" class="ibtn sm" data-a="${pre}StuntDel" data-i="${i}" aria-label="Remove stunt">${IC('trash')}</button></div><textarea class="inp" id="${pre}sd${i}-${v.id}" data-i="${pre}" data-k="std" data-n="${i}" rows="2" placeholder="What it does" style="min-height:60px">${esc(t)}</textarea></div>`).join('')}
  <button type="button" class="btn sm ghost" data-a="${pre}StuntAdd" style="justify-self:start">${IC('plus')}Add a stunt</button></div>`;
const steppers = (d, pre) => `<div style="display:flex;gap:12px;flex-wrap:wrap">${[['refresh','Refresh'],['fp','Fate points now']].map(([k,l]) => `<div class="field" style="flex:1;min-width:150px"><span>${l}</span><div class="seg" style="justify-content:space-between;width:100%"><button type="button" data-a="${pre}Step" data-k="${k}" data-d="-1" aria-label="Less">${IC('minus')}</button><b style="align-self:center;font:700 18px/1 var(--f-display)">${d[k]}</b><button type="button" data-a="${pre}Step" data-k="${k}" data-d="1" aria-label="More">${IC('plus')}</button></div></div>`).join('')}</div>`;
/* any spread is allowed, up to Mythic, so the GM can build unusual characters */
/* +0 is any skill left off the card, so the ladder skips it: lowering an Average skill makes it Poor (−1) */
const RUNGS = [8,7,6,5,4,3,2,1,-1].map(x => [x, ladderWord(x), 0]);
function pcEditor(v){
  const d = v.ui.pd;
  const extra = Object.entries(d.skills).filter(([,x]) => x > 8 || x < -1 || x === 0);
  return `${raceList(v)}<div><h4>Portrait</h4>${portraitPick(d.portrait, 'pdPortrait', 'pdUpload')}</div>
    ${altPics(d, 'pd')}
    <div style="display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(200px,1fr))">
      <label class="field"><span>Character name</span><input class="inp" id="pdn-${v.id}" data-i="pd" data-k="name" value="${esc(d.name)}" placeholder="Full name"></label>
      <label class="field"><span>Short name (chat and tokens)</span><input class="inp" id="pds-${v.id}" data-i="pd" data-k="short" value="${esc(d.short)}" placeholder="What the table calls them"></label>
      <label class="field"><span>Race</span><input class="inp" id="pdr-${v.id}" data-i="pd" data-k="race" list="races-${v.id}" value="${esc(d.race||'')}" placeholder="e.g. Dwarf"></label>
      <label class="field"><span>Nationality</span><input class="inp" id="pdt-${v.id}" data-i="pd" data-k="nat" list="nats-${v.id}" value="${esc(d.nat||'')}" placeholder="Optional" autocomplete="off"></label>
      ${jobEditor(v, d, 'pd')}
      <label class="field"><span>Age</span><input class="inp" id="pdg-${v.id}" data-i="pd" data-k="age" value="${esc(d.age||'')}" placeholder="Optional"></label>
      ${genPick(v, d, 'pd')}
    </div>
    ${aliasEditor(v, d, 'pd')}
    <div><h4>Aspects</h4><div style="display:grid;gap:8px">
      ${d.aspects.map((a,i) => `<label class="field"><span>Aspect ${i+1}</span><input class="inp" id="pda${i}-${v.id}" data-i="pd" data-k="asp" data-n="${i}" value="${esc(a||'')}" placeholder="Optional"></label>`).join('')}
    </div></div>
    <div><h4>Skills · a starting character usually has one Great, two Good, three Fair and four Average</h4>${skillLadder(v, d, 'pdSkill', 'pdSkillDel', RUNGS)}
      ${extra.length ? `<p class="muted" style="margin:8px 0 0;font:600 12.5px/1.4 var(--f-ui)">Also: ${extra.map(([k,x]) => `<button type="button" class="btn sm ghost" data-a="pdSkillDel" data-v="${esc(k)}" style="--h:28px">${esc(k)} ${sgn(x)} ${IC('x')}</button>`).join(' ')}</p>` : ''}
      ${discPick(v, d, 'pdDisc')}</div>
    <div style="display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(180px,1fr))">
      <label class="field"><span>Melee weapon rating · Fighting, shifts added to a hit</span>${N.gearSelect(`pdga-${v.id}`, 'data-i="pd" data-k="gearAtk"', d.gearAtk)}</label>
      <label class="field"><span>Ranged weapon rating · Shooting, added to the attack roll</span>${N.gearSelect(`pdgr-${v.id}`, 'data-i="pd" data-k="gearRng"', d.gearRng)}</label>
      <label class="field"><span>Ranged ammo rating · Shooting, shifts added to a hit</span>${N.gearSelect(`pdgm-${v.id}`, 'data-i="pd" data-k="gearAmmo"', d.gearAmmo)}</label>
      <label class="field"><span>Armor rating · shifts taken off a hit</span>${N.gearSelect(`pdgd-${v.id}`, 'data-i="pd" data-k="gearDef"', d.gearDef)}</label>
    </div>
    <div><h4>Stunts</h4>${stunts(v, d, 'pd')}</div>
    ${steppers(d, 'pd')}
    <p class="muted" style="margin:0;font:600 12.5px/1.4 var(--f-ui)">Stress boxes and extra consequence slots come from Strength and Will automatically.</p>
    <label class="field"><span>Bio</span><textarea class="inp" id="pdb-${v.id}" data-i="pd" data-k="bio" rows="3" placeholder="Who they are, where they come from, what they look like…">${esc(d.bio||'')}</textarea></label>
    <label class="field"><span>Important people</span><textarea class="inp" id="pdp-${v.id}" data-i="pd" data-k="people" rows="3" placeholder="Family, friends, rivals, debts… one per line">${esc(d.people||'')}</textarea></label>
    <label class="field"><span>Inventory notes</span><textarea class="inp" id="pdv-${v.id}" data-i="pd" data-k="invText" rows="3" placeholder="What they carry. Items you hand out go in the Inventory menu.">${esc(d.invText||'')}</textarea></label>`;
}
/* aliases (Jake): false names and stories the NPC tells. In Reveal the GM picks, per player, the truth or one of these */
/* Jake: a character can have several real jobs and factions (Blacksmith, Iron Guild). Each is its own box; they are kept
   joined with " · " in job, so cards, Reveal and aliases read them as before */
function jobEditor(v, d, pre){
  const L = d.jobs || (d.jobs = N.jobsOf(d)); if (!L.length) L.push('');
  return `<div class="field jobs-f"><span>Job or faction</span><div class="jobs-l">${L.map((x, i) => `<span class="alv"><input class="inp" id="${pre}j-${i}-${v.id}" data-i="${pre}" data-k="jobn" data-n="${i}" value="${esc(x)}" placeholder="${i ? 'Another job or faction' : 'Optional'}" autocomplete="off">${L.length > 1 ? `<button type="button" class="xb" data-a="${pre}JobDel" data-n="${i}" aria-label="Remove this job or faction">${IC('x')}</button>` : ''}</span>`).join('')}<button type="button" class="btn sm ghost" data-a="${pre}JobAdd">${IC('plus')}Another</button></div></div>`;
}
function aliasEditor(v, d, pre){
  pre = pre || 'nd'; const pc = pre === 'pd', fs = pc ? N.PCALF : N.ALF;
  const al = d.al || {}, n = fs.reduce((x, [f]) => x + (al[f] || []).length, 0);
  return `<div class="alias-w"><h4>Aliases${n ? ` <span class="tag" style="height:16px">${n}</span>` : ''}<small>False names or stories this ${pc ? 'character' : 'NPC'} tells about themselves. In Reveal you choose, for each ${pc ? 'other ' : ''}player, whether they learn the truth or one of these (for names, they can know several). Players can’t tell an alias from the truth.${pc ? ' The character’s own player sees them on their card.' : ''}</small></h4>
    <div class="alias-l">${fs.map(([f, l]) => `<div class="alrow"><span class="alf">${l}<small>${esc(f === 'age' ? (d.age ? 'Age ' + d.age : 'Not set') : d[f] || 'Not set')}</small></span><div class="alvals">${(al[f] || []).map((a, i) => `<span class="alv"><input class="inp" id="${pre}al-${f}-${esc(a.id)}-${v.id}" data-i="${pre}" data-k="al" data-f="${f}" data-n="${i}" value="${esc(a.v)}" placeholder="${f === 'name' ? 'A false name' : f === 'age' ? 'A false age' : 'What they claim'}" autocomplete="off"${f === 'race' ? ` list="races-${v.id}"` : f === 'nat' ? ` list="nats-${v.id}"` : ''}><button type="button" class="xb" data-a="${pre}AlDel" data-v="${f}" data-n="${i}" aria-label="Remove this alias">${IC('x')}</button></span>`).join('')}<button type="button" class="btn sm ghost" data-a="${pre}AlAdd" data-v="${f}">${IC('plus')}Alias</button></div></div>`).join('')}</div></div>`;
}
/* other pictures: an NPC's (or, since Nov 25, a PC's) other looks. In Reveal the GM picks which ones each player sees */
function altPics(d, pre){
  const pc = pre === 'pd';
  return `<div class="altpics-w"><h4>Other pictures<small>${pc ? 'A different look, mood or disguise. In Reveal you pick which of them each other player sees. Only you and their player see the list.' : 'A different look, mood or disguise. When you put them in a scene, you pick which picture they use there.'}</small></h4><div class="altpics">${(d.pics || []).map((p, i) => `<span class="altpic">${N.av({name:d.name || '?', portrait:p, color:pc ? d.color : 'var(--c-npc)'}, 56)}<button type="button" class="xb" data-a="${pre}AltDel" data-v="${i}" aria-label="Remove this picture">${IC('x')}</button><button type="button" class="btn sm ghost" data-a="${pre}AltMain" data-v="${i}" title="Make this the main portrait">${IC('star')}Main</button></span>`).join('')}${(d.pics || []).length < 8 ? `<button type="button" class="altpic add" data-a="${pre}AltAdd"><span class="av" style="--s:56px;--c:var(--line-3);background:var(--sunk);color:var(--ink-3);box-shadow:inset 0 0 0 1.5px var(--line-2)">${IC('plus').replace('<svg','<svg style="width:20px;height:20px"')}</span><span>Add a picture</span></button>` : ''}</div></div>`;
}
function npcEditor(v){
  const d = v.ui.nd;
  return `${raceList(v)}<div><h4>Portrait</h4>${portraitPick(d.portrait, 'ndPortrait', 'ndUpload')}</div>
    ${altPics(d, 'nd')}
    <div style="display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(180px,1fr))">
      <label class="field"><span>Name</span><input class="inp" id="ndn-${v.id}" data-i="nd" data-k="name" value="${esc(d.name)}" placeholder="Name or role"></label>
      <label class="field"><span>Race</span><input class="inp" id="ndr-${v.id}" data-i="nd" data-k="race" list="races-${v.id}" value="${esc(d.race)}" placeholder="Optional"></label>
      <label class="field"><span>Nationality</span><input class="inp" id="ndt-${v.id}" data-i="nd" data-k="nat" list="nats-${v.id}" value="${esc(d.nat||'')}" placeholder="Optional" autocomplete="off"></label>
      ${jobEditor(v, d, 'nd')}
      <label class="field"><span>Age</span><input class="inp" id="ndg-${v.id}" data-i="nd" data-k="age" value="${esc(d.age||'')}" placeholder="Optional"></label>
      ${genPick(v, d, 'nd')}
      ${N.nd.list().length ? `<label class="field"><span>Folder</span><select class="inp" id="ndf-${v.id}" data-i="nd" data-k="dir"><option value="">No folder</option>${N.nd.list().map(([id, name]) => `<option value="${esc(id)}" ${d.dir === id ? 'selected' : ''}>${esc(name)}</option>`).join('')}</select></label>` : ''}
    </div>
    <label class="deadck"><input type="checkbox" id="nddead-${v.id}" data-i="ndDead" ${d.dead ? 'checked' : ''}><span>${IC('skull')}Deceased</span><small>Off: players see nothing different. On: “Deceased” and a skull show by the name, for players you reveal Deceased to.</small></label>
    <label class="deadck"><input type="checkbox" id="ndmin-${v.id}" data-i="ndMinion" ${d.minion ? 'checked' : ''}><span>${IC('users')}Minion</span><small>A repeated character (a guard, a cultist), not one unique person. Players who know the name find it under Minions in their Character list.</small></label>
    ${aliasEditor(v, d)}
    <div><h4>Kind</h4><div class="seg"><button type="button" data-a="ndType" data-v="supporting" aria-pressed="${d.type!=='nameless'}">Supporting</button><button type="button" data-a="ndType" data-v="nameless" aria-pressed="${d.type==='nameless'}">Nameless (one hit)</button></div></div>
    <div class="nd-side"><h4>Sidekick</h4><div class="seg"><button type="button" data-a="ndSide" data-v="" aria-pressed="${!d.side}">No</button><button type="button" data-a="ndSide" data-v="1" aria-pressed="${!!d.side}">Yes</button></div>
      ${d.side ? `<label class="field"><span>Leader · the sidekick joins every scene they’re in</span><select class="inp" id="ndlead-${v.id}" data-i="ndLead"><option value="">Pick the leader</option><optgroup label="Player characters">${N.pcs().filter(c => c.built).map(c => `<option value="pc:${esc(c.id)}" ${d.lead === 'pc:' + c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</optgroup><optgroup label="NPCs">${N.G.npcs.filter(n => n.id !== d.edit).map(n => `<option value="npc:${esc(n.id)}" ${d.lead === 'npc:' + n.id ? 'selected' : ''}>${esc(n.name)}</option>`).join('')}</optgroup></select></label>` : ''}</div>
    <div><h4>Aspects</h4><div style="display:grid;gap:8px">
      ${d.aspects.map((a,i) => `<label class="field"><span>Aspect ${i+1}</span><input class="inp" id="nda${i}-${v.id}" data-i="nd" data-k="asp" data-n="${i}" value="${esc(a||'')}" placeholder="Optional"></label>`).join('')}
    </div></div>
    <div><h4>Skills</h4>${skillLadder(v, d, 'ndSkill', 'ndSkillDel', RUNGS)}${discPick(v, d, 'ndDisc')}</div>
    <div style="display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(180px,1fr))">
      <label class="field"><span>Melee weapon rating · Fighting, shifts added to a hit</span>${N.gearSelect(`ndga-${v.id}`, 'data-i="nd" data-k="gearAtk"', d.gearAtk)}</label>
      <label class="field"><span>Ranged weapon rating · Shooting, added to the attack roll</span>${N.gearSelect(`ndgr-${v.id}`, 'data-i="nd" data-k="gearRng"', d.gearRng)}</label>
      <label class="field"><span>Ranged ammo rating · Shooting, shifts added to a hit</span>${N.gearSelect(`ndgm-${v.id}`, 'data-i="nd" data-k="gearAmmo"', d.gearAmmo)}</label>
      <label class="field"><span>Armor rating · shifts taken off a hit</span>${N.gearSelect(`ndgd-${v.id}`, 'data-i="nd" data-k="gearDef"', d.gearDef)}</label>
    </div>
    <label class="field"><span>Disciplines</span><textarea class="inp" id="ndm-${v.id}" data-i="nd" data-k="magic" rows="2" placeholder="Notes on their disciplines and anything else they can do">${esc(d.magic||'')}</textarea></label>
    <div><h4>Stunts</h4>${stunts(v, d, 'nd')}</div>
    ${steppers(d, 'nd')}
    <div><h4>Inventory</h4>${N.invList(v, d, true, 'data-nd="1"')}</div>
    <label class="field"><span>Bio</span><textarea class="inp" id="ndb-${v.id}" data-i="nd" data-k="bio" rows="3" placeholder="Who they are, what they look like, how they talk…">${esc(d.bio||'')}</textarea></label>
    <label class="field"><span>${lockIc}GM notes</span><textarea class="inp" id="ndx-${v.id}" data-i="nd" data-k="notes" rows="2" placeholder="Only you see these">${esc(d.notes||'')}</textarea></label>`;
}

/* Who invokes on a fight roll. The GM picks (v.ui.invBy) the fighter who rolled or the one they face, and each side's
   invoke lands on its own roll: the defender's on the defense roll, the attacker's on the attack roll. Facing a roll
   with nothing rolled on the other side (a difficulty, an NPC's passive skill), the other side's invoke adds +2 to what
   has to be beaten (iv.opp) and can't reroll. Before the defense is rolled only the attacker can invoke.
   null outside a live fight or for players (they only invoke on their own rolls). */
N.invokeSides = function(v, m){
  const g = G(), cb = g.combat, r = m.roll;
  if (!isGM(v) || cb.state !== 'live' || m.ch !== N.fightCh() || (cb.test && !N.trialRoll(m))) return null;
  const me = N.tokOfKey(r.whoKey); if (!me) return null;
  let opp = null, link = null, wait = false;
  const q = [cb.pending, cb.last].find(p => p && (p.msgId === m.id || p.defMsg === m.id));
  if (q && q.msgId === m.id) { opp = N.tokById(q.def); link = q.defMsg && g.msgs.find(x => x.id === q.defMsg); wait = !link; }
  else if (q) { opp = N.tokById(q.att); link = g.msgs.find(x => x.id === q.msgId); }
  else if (r.opp != null) { const nm = r.target || r.vs?.name; opp = nm ? cb.tokens.find(t => t !== me && N.tokName(t) === nm) : null; }
  return {me, opp:opp || null, link:link || null, wait};
};
/* by: who invokes; faces: who they are up against; onto: the roll message the invoke changes; pay: whose fate points */
N.invokeCtx = function(v, m){
  const sd = N.invokeSides(v, m);
  const by = !sd ? null : sd.opp && !sd.wait && v.ui.invBy === sd.opp.id ? sd.opp : sd.me;
  const theirs = !!sd && by !== sd.me;
  return {sides:sd, by, faces:!sd ? null : theirs ? sd.me : sd.opp, onto:theirs && sd.link ? sd.link : m, against:theirs && !sd.link, pay:N.invokePayer(v, m.roll, by)};
};
/* whose fate point a paid invoke costs: a player's own; in the GM's hands, the invoker's character card or named NPC card.
   null when nobody's pool is kept (nameless NPCs, someone typed in by hand) */
N.invokePayer = function(v, r, by){
  if (G().combat.test && (r.fight || r.heal?.trial)) {
    const t = by || N.tokOfKey(r.whoKey);
    return t && N.tokFpPool(t);
  }
  const g = G(), pc = id => { const c = g.chars[id]; return c ? {o:c, name:c.short} : null; }, npc = id => { const n = g.npcs.find(x => x.id === id); return n ? {o:n, name:n.name} : null; };
  if (!isGM(v)) { const c = N.charOf(v.role); return c ? {o:c, name:c.short} : null; }
  if (by) return by.kind === 'pc' ? pc(by.ref) : by.type !== 'nameless' ? npc(by.ref) : null;
  const k = r.whoKey || '';
  if (k.startsWith('pc:')) return pc(k.slice(3));
  if (k.startsWith('npc:')) return npc(k.slice(4));
  const t = N.tokOfKey(k); return t ? N.invokePayer(v, r, t) : null;
};
/* what can be invoked on a roll: scene and situation aspects, the invoker's own boosts, both fighters' aspects, and consequences
   (they are aspects too) on the invoker and on whoever they face */
N.invokeOptions = function(v, m, x = N.invokeCtx(v, m)){
  const g = G(), out = [], gm = isGM(v), r = m.roll;
  const sc = g.scenes[m.ch], trial = N.trialRoll(m);
  if (sc) (sc.aspects || []).forEach((a,i) => out.push({t:a.t, free:N.sceneFreeLeft(sc, i, trial), from:`Scene${a.on ? ` · on ${a.on}` : ''}`, ref:N.sceneRef(sc, i)}));
  const cb = g.combat, board = cb.state === 'live' && m.ch === N.fightCh() && (!cb.test || trial === cb.id);
  const me = x.by || (board ? N.tokOfKey(r.whoKey) : null);
  if (board) {
    /* a boost is its owner's free invoke. A player only sees their own; the GM sees every boost on the board, because
       they may let someone else use one (a friend's opening, say). It's still free, and gone once used */
    const own = a => me && a.tok === me.id;
    cb.aspects.map((a,i) => [a,i]).sort(([a],[b]) => own(b) - own(a)).forEach(([a,i]) => { if (a.boost && (!a.free || !(own(a) || gm))) return;
      out.push({t:a.t || 'Unnamed boost', free:a.free || 0, from:a.boost ? `${a.by}’s boost${own(a) || !me ? '' : ', if you allow it'}` : `Situation${a.on ? ` · on ${a.on}` : ''}`, kind:'cb', i}); });
    cb.zones.filter(z => z.aspect).forEach(z => out.push({t:z.aspect, free:z.free || 0, from:z.name, kind:'zone', z:z.id}));
  }
  /* Jake 2026-11-29: situation aspects and consequences on a card carry their own free invokes (o.afree); a consequence on a
     card is on offer here once it has one (in a fight every consequence of the two fighters is anyway, below) */
  const cardAsp = (o, own, who) => {
    if (trial) {
      const t = cb.tokens.find(y => y.ref === o.id && y.kind === (own.c ? 'pc' : 'npc'));
      o = t && N.trialCard(t); if (!o) return;
      own = {t:t.id};
    }
    (o.sasp || []).filter(Boolean).forEach(a => out.push({t:a, free:N.aspFree(o, a), from:`Situation · on ${who}`, kind:'card', own}));
    N.consSlots(o.skills || {}).forEach(sl => { const a = (o.cons || {})[sl.k]; if (a && N.aspFree(o, a)) out.push({t:a, free:N.aspFree(o, a), from:`${who}’s ${sl.l.toLowerCase()} consequence`, kind:'card', own}); }); };
  const pcAsp = c => { [c.hc, c.trouble, ...c.aspects].filter(Boolean).forEach(a => out.push({t:a, free:0, from:gm ? `${c.short}’s aspect` : 'Your aspect'}));
    cardAsp(c, {c:c.id}, c.short || c.name); };
  const npcSasp = n => n && cardAsp(n, {n:n.id}, n.name);
  const pcSasp = c => c && cardAsp(c, {c:c.id}, c.short || c.name);
  const k = r.whoKey || '';
  /* in the GM's hands both fighters' aspects are on offer: the invoker's own, and the other side's (a weakness to play on).
     A named NPC's come from its card, so edits made mid-fight show */
  const tokAsp = t => { if (t.kind === 'pc') { const c = g.chars[t.ref]; if (c) pcAsp(c); return; }
    const n = t.type !== 'nameless' && g.npcs.find(y => y.id === t.ref);
    (n ? [n.hc, n.trouble, ...(n.aspects || [])] : t.aspects || []).filter(Boolean).forEach(a => out.push({t:a, free:0, from:`${t.name}’s aspect`})); npcSasp(n); };
  if (x.by) { tokAsp(x.by); if (x.faces) tokAsp(x.faces); }
  else if (k.startsWith('pc:')) { const c = g.chars[k.slice(3)]; if (c) pcAsp(c); }
  else if (gm && k.startsWith('tok:')) { const t = N.tokById(k.slice(4)); (t?.aspects || []).filter(Boolean).forEach(a => out.push({t:a, free:0, from:'NPC aspect'})); }
  else if (gm && k.startsWith('npc:')) { const n = g.npcs.find(x => x.id === k.slice(4)); if (n) { [n.hc, n.trouble, ...n.aspects].filter(Boolean).forEach(a => out.push({t:a, free:0, from:'NPC aspect'})); npcSasp(n); } }
  /* Jake 2026-11-27: situation aspects on a character sheet can be invoked by anyone they touch, not only by the roller.
     For the GM: the one rolled against (vs / target), everyone in this chat (its players' characters and its cast) and,
     in a fight, everyone on the board. Players keep seeing only their own, as on the cards */
  if (gm) {
    const ch = m.ch === 'gm' ? 'table' : m.ch, nm = new Set([r.vs?.name, r.target].filter(Boolean));
    const npcOf = name => g.npcs.find(n => n.name === name);
    nm.forEach(name => { const c = N.pcs().find(c => c.short === name || c.name === name); if (c) pcSasp(c); else npcSasp(npcOf(name)); });
    if (board) cb.tokens.forEach(t => t.kind === 'pc' ? pcSasp(g.chars[t.ref]) : t.type !== 'nameless' && npcSasp(g.npcs.find(y => y.id === t.ref)));
    N.pcsIn(ch).forEach(pcSasp); (N.castOf(ch) || []).forEach(name => npcSasp(npcOf(name)));
  }
  if (me) [me, x.faces].forEach(t => { const ow = t && N.tokConsOwner(t), own = !ow ? null : trial || ow === t ? {t:t.id} : g.chars[ow.id] === ow ? {c:ow.id} : {n:ow.id};
    t && N.tokCons(t).filter(c => c.v).forEach(c => out.push({t:c.v, free:N.aspFree(ow, c.v), from:`${N.tokName(t)}’s ${c.l.toLowerCase()} consequence`, ...(own ? {kind:'card', own} : {})})); });
  /* the same aspect offered twice keeps the entry with free invokes left */
  const seen = new Set(x.onto.roll.invokes.map(i => i.aspect)), best = new Map();
  out.forEach(o => { const b = best.get(o.t); if (!b || (o.free || 0) > (b.free || 0)) best.set(o.t, o); });
  const list = out.filter(o => best.get(o.t) === o && !seen.has(o.t) && (seen.add(o.t), true));
  /* Jake's Unnamed aspect: the GM can invoke something that isn't on the list (named or not), as often as they like.
     It costs like any other aspect */
  if (gm) list.push({t:(v.ui.invName || '').trim() || 'Unnamed aspect', free:0, from:'Not on the list', unnamed:true});
  return list;
};

/* ---------------- the log as text ---------------- */
const hhmm = t => new Date(t).toLocaleTimeString([], {hour:'numeric', minute:'2-digit'});
function rollText(r){
  const tot = N.rollTotal(r), o = N.outcome(r);
  const pl = N.plusInvokes(r), rr = r.invokes.filter(i => i.reroll), ag = r.invokes.filter(i => i.opp), by = i => i.by ? ` by ${i.by}` : '';
  return `${r.who}, ${r.skill} ${sgn(r.bonus)}${r.gear?` incl. gear ${sgn(r.gear)}`:''}${r.dist?` incl. distance −${r.dist}`:''}${r.mod || r.buf ? ` incl. ${N.bufDebTxt(r, (w, x) => w + ' ' + x, ' and ')}` : ''} (${r.event ? `event${typeof r.event === 'string' ? ` “${r.event}”` : ''}, ` : ''}${r.action}${r.target?` on ${r.target}`:''}${r.oppDice?`, opposed roll ${r.oppDice.map(d => d > 0 ? '+' : d < 0 ? '−' : '0').join(' ')} ${sgn(r.oppBase)}`:''}${r.vs?` against ${r.vs.name ? r.vs.name + (r.vs.skill ? `’s ${r.vs.skill}` : '') : r.vs.skill}`:''}). Dice ${r.dice.map(d => d > 0 ? '+' : d < 0 ? '−' : '0').join(' ')}${pl?`, invoked ${r.invokes.filter(i => !i.reroll && !i.opp).map(i => '“' + i.aspect + '”' + by(i)).join(', ')} (+${2*pl})`:''}${rr.length?`, rerolled with ${rr.map(i => '“' + i.aspect + '”' + by(i)).join(', ')}`:''}${ag.length?`, the other side invoked ${ag.map(i => '“' + i.aspect + '”' + by(i)).join(', ')} (+${2*ag.length} to beat)`:''} → ${sgn(tot)} (${ladderWord(tot)})${o?` vs ${sgn(r.opp)} (${ladderWord(r.opp)}): ${o.t}${o.sh?`, ${Math.abs(o.sh)} shift${Math.abs(o.sh)===1?'':'s'}`:''}${r.shift?` (GM ${sgn(r.shift)} shift${Math.abs(r.shift)===1?'':'s'} after the roll)`:''}`:''}.`;
}
/* Jake 2026-12-09: a dramatic narration in the export reads as its lines, in the order they unveil, with the song named */
const dramLines = m => ((m.dram && m.dram.lines) || []).filter(l => String(l.x || '').trim()).slice().sort((a, b) => (a.t || 0) - (b.t || 0)).map(l => ({t:l.t || 0, x:N.plainText ? N.plainText(String(l.x)).trim() : String(l.x).trim()}));
const dramSong = m => m.dram && m.dram.name ? ` (to the song “${m.dram.name}”)` : '';
function exLine(m){
  const t = `[${hhmm(m.t)}]`;
  if (m.kind === 'dev') return `${t} Dev Note — ${m.text || ''}`;
  if (m.kind === 'gif') return `${t} ${N.personObj(m.by).name} (GIF) ${m.gif?.u || ''} ${m.text || ''}`.trim();
  if (m.kind === 'pic') return `${t} ${N.personObj(m.by).name} (picture) ${m.text || ''}`.trim();
  if (m.kind === 'sys') return `${t} — ${m.text}`;
  if (m.kind === 'meta' || m.kind === 'ooc') return `${t} (meta) ${N.personObj(m.by).name}: ${m.text}`;
  if (m.kind === 'roll') return `${t} ROLL: ${rollText(m.roll)}`;
  if (m.kind === 'combat' || m.kind === 'fight') return `${t} — A fight begins: ${m.text}`;
  if (m.kind === 'scene') return `\n### ${m.scene.title}${m.scene.where ? ` · ${m.scene.where}` : ''}${m.scene.date ? ` · ${m.scene.date}` : ''}\n`;
  if (m.kind === 'news') return `${t} — New edition of the paper: ${m.text}`;
  if (m.kind === 'note') return `${t} NOTE: ${m.text}`;
  if (m.kind === 'game') return `${t} — ${m.text || 'Minigame'}`;
  if (m.kind === 'dram') return `${t} DRAMATIC NARRATION${dramSong(m)}:\n${dramLines(m).map(l => `> ${l.x.replace(/\n+/g, '\n> ')}`).join('\n>\n')}`;
  const sp = N.speakerObj(m);
  return sp.narr ? `${t} NARRATOR: ${m.text}` : `${t} ${sp.name}${m.by === 'gm' ? ' (NPC)' : ''}: ${m.text}`;
}
/* the same log as data another AI can read: chats in order, and every fight as its own block holding its rolls,
   results and notices. A fight's own chat (fc) is never exported. */
function exEntry(m){
  const t = new Date(m.t).toISOString();
  if (m.kind === 'dev') return {t, type:'developer_note', text:m.text || ''};
  if (m.kind === 'gif' || m.kind === 'pic') return {t, type:m.kind === 'pic' ? 'picture' : 'gif', who:N.personObj(m.by).name, text:m.text || '', id:m.id, ...(m.gif?.u ? {link:m.gif.u} : {})};
  if (m.kind === 'roll') { const r = m.roll, o = N.outcome(r); return {t, type:'roll', who:r.who, action:r.action, skill:r.skill, skillBonus:N.skillPart(r), gear:r.gear || 0, ...(r.dist ? {distance:-r.dist} : {}), ...(r.mod || r.buf ? {buff:r.mod || 0, ...(N.bufDeb(r)[0] ? {buffUp:N.bufDeb(r)[0]} : {}), ...(N.bufDeb(r)[1] ? {debuff:-N.bufDeb(r)[1]} : {})} : {}), target:r.target || null, vs:r.vs || null, opposedDice:r.oppDice || null, opposedBonus:r.oppDice ? r.oppBase : null, dice:r.dice, invokes:r.invokes.map(i => ({aspect:i.aspect, reroll:!!i.reroll, ...(i.opp ? {againstRoll:true} : {}), ...(i.by ? {by:i.by} : {})})), total:N.rollTotal(r), ladder:ladderWord(N.rollTotal(r)), against:r.opp ?? null, outcome:o ? o.t : null, shifts:o ? o.sh : null, ...(r.shift ? {gmShifts:r.shift} : {}), secret:m.ch === 'gm'}; }
  if (m.kind === 'sys' && m.res && m.res.k === 'order') return {t, type:'turn_order', order:(m.res.rows || []).map(x => ({name:x.n, notice:x.sk, total:x.tot}))};
  if (m.kind === 'sys' && m.res) { const [a, d] = m.res.rows || [], side = x => x && {name:x.n, skill:x.sk, skillBonus:x.b - (x.g||0), gear:x.g || 0, total:x.tot}; return {t, type:'attack_result', title:m.res.title, attack:side(a), defense:side(d), damage:m.res.calc || null, outcome:m.res.out?.t || null, after:m.res.after || null}; }
  if (m.kind === 'sys') return {t, type:'note', text:m.text};
  if (m.kind === 'meta' || m.kind === 'ooc') return {t, type:'out_of_character', who:N.personObj(m.by).name, text:m.text};
  if (m.kind === 'scene') return {t, type:'scene', title:m.scene.title, where:m.scene.where || null, date:m.scene.date || null};
  if (m.kind === 'news') return {t, type:'news', title:m.text};
  if (m.kind === 'note') return {t, type:'gm_note', text:m.text};
  if (m.kind === 'game') return {t, type:'minigame', text:m.text || 'Minigame'};
  if (m.kind === 'dram') return {t, type:'dramatic_narration', song:(m.dram && m.dram.name) || null, lines:dramLines(m).map(l => ({at:`${Math.floor(l.t / 60000)}:${String(Math.floor(l.t / 1000) % 60).padStart(2, '0')}`, text:l.x}))};
  const sp = N.speakerObj(m);
  return sp.narr ? {t, type:'narration', text:m.text} : {t, type:'speech', speaker:sp.name, npc:m.by === 'gm', text:m.text};
}
/* the export's date range: from and to are datetime-local strings ("2026-11-04T19:30") or empty for no limit; to takes its whole minute */
const expMs = (x, end) => { if (!x) return end ? Infinity : -Infinity; const t = new Date(x).getTime(); return isNaN(t) ? (end ? Infinity : -Infinity) : t + (end ? 59999 : 0); };
const inRange = (m, sel) => m.t >= expMs(sel.from) && m.t <= expMs(sel.to, true);
const rangeWords = sel => { const f = d => new Date(d).toLocaleString([], {dateStyle:'medium', timeStyle:'short'});
  return sel.from && sel.to ? `from ${f(sel.from)} to ${f(sel.to)}` : sel.from ? `from ${f(sel.from)} on` : sel.to ? `up to ${f(sel.to)}` : 'from the first message to the last'; };
N.expRangeWords = rangeWords;
N.cap1 = x => x.charAt(0).toUpperCase() + x.slice(1);
/* "2026-11-04T19:30" for a datetime-local field, in this device's time */
N.expStamp = t => { const d = new Date(t), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
/* Session logs summarize messages. A chat archive preserves every record, including fight chat. */
const includeLog = (sel, m) => !m.fc && inRange(m, sel) && !(m.kind === 'scene' && (m.quiet || !m.scene))
  && ((sel.rp && (['rp','sys','scene','combat','fight','news','note'].includes(m.kind) || (m.kind === 'dram' && m.dram) || (m.kind === 'game' && m.mg)))
    || (sel.roll && m.kind === 'roll') || (sel.meta && ['meta','ooc','pic','gif','dev'].includes(m.kind)));
function buildJson(sel){
  const keep = m => includeLog(sel, m);
  const chats = [];
  for (const c of N.channelsFor('gm', true)) {
    if (!sel.ch.has(c)) continue;
    const entries = []; let fight = null;
    for (const m of G().msgs.filter(x => x.ch === c && keep(x))) {
      if (m.kind === 'combat' || m.kind === 'fight') { fight = {t:new Date(m.t).toISOString(), type:'fight', title:m.text || '', ended:null, entries:[]}; entries.push(fight); continue; }
      if (m.fightEnd && fight) { fight.ended = new Date(m.t).toISOString(); fight = null; continue; }
      (fight && N.isFightAct(m) ? fight.entries : entries).push(exEntry(m));
    }
    if (entries.length) chats.push({chat:N.chName(c, 'gm'), entries});
  }
  return JSON.stringify({format:'norne-log', version:1, campaign:'Nörne', exported:new Date().toISOString(),
    ...(sel.from || sel.to ? {range:{from:sel.from ? new Date(expMs(sel.from)).toISOString() : null, to:sel.to ? new Date(expMs(sel.to, true)).toISOString() : null}} : {}),
    about:'A Fate Core campaign log. Chats are in time order. type "fight" blocks hold that fight\'s rolls (4 Fate dice, -1/0/+1 each, total = dice + skillBonus + gear + 2 per invoke that is neither a reroll nor againstRoll; an againstRoll invoke is already in "against"), attack results and notices. Typed fight chat is left out.',
    includes:{roleplay:!!sel.rp, rolls:!!sel.roll, outOfCharacter:!!sel.meta}, chats}, null, 2);
}
/* Jake 2026-12-01: with the carousel on, each picture says whether it is in the carousel or shown on its own under it */
function carOut(o, x, n, j){
  if (!o.car || (o.imgs || []).length < 2) return '';
  return `<button type="button" class="wpout${x.out ? '' : ' on'}" data-a="wdImgOut" data-n="${n}" data-v="${j}" aria-pressed="${!x.out}" title="${x.out ? 'Shown on its own, under the carousel. Tap to put it in the carousel' : 'In the carousel. Tap to show it on its own'}">${IC(x.out ? 'x' : 'check')}${x.out ? 'On its own' : 'In carousel'}</button>`;
}
/* the carousel switch under a set of wiki pictures (n = -1: the entry's own pictures, else section n). Shown from 2 pictures */
function carEd(v, o, n){
  if ((o.imgs || []).length < 2) return '';
  return `<div class="wcared"><button type="button" class="revrow" data-a="wdCar" data-n="${n}" aria-pressed="${!!o.car}"><span class="rck">${IC('check')}</span><span><b>Show as a carousel</b><small>One picture at a time with arrows. ${o.car ? 'Each caption above is that picture’s sublabel. Tap In carousel on a picture to show it on its own instead.' : 'The captions become each picture’s sublabel.'}</small></span></button>
    ${o.car ? `<input class="inp" id="wdcl${n}-${v.id}" data-i="wd" data-k="carl" data-n="${n}" value="${esc(o.car.l || '')}" placeholder="Carousel label, e.g. Flags of the Riverlands" aria-label="Carousel label">` : ''}</div>`;
}
/* Jake: besides the chat logs, the GM can export the whole wiki or the newspapers (text for notes, or JSON) */
const plainLinks = t => String(t || '').replace(/\[\[(?:[a-z]+:[^|\]]+\|)?([^\]]+)\]\]/g, '$1');
const whoWiki = (x, k) => { const a = N.audOf(x, k); return a === '*' ? 'Everyone' : a === 'gm' ? 'GM only' : N.audLabel(x, k).replace(/^Only /, ''); };
function wikiExport(sel){
  /* without GM-only parts, entries only the GM can read stay out too (they were in the file, marked "Seen by: GM only") */
  const g = G(), es = g.wiki.filter(e => sel.cats.has(e.cat) && (sel.wgm || N.audOf(e, 'wiki') !== 'gm')).sort((a, b) => a.title.localeCompare(b.title));
  if (sel.json) return JSON.stringify({kind:'norne-wiki', exported:new Date().toISOString(), entries:es.map(e => ({title:e.title, category:e.cat, seenBy:whoWiki(e, 'wiki'), summary:plainLinks(e.summary),
    facts:(e.info || []).map(([k, x]) => ({[k]:plainLinks(x)})), text:(e.body || []).map(plainLinks),
    sections:N.wikiParts(e).filter(p => sel.wgm || N.partTo(p) !== 'gm').map(p => ({heading:plainLinks(p.h), seenBy:N.partTo(p) === 'all' ? 'Everyone' : N.partTo(p) === 'gm' ? 'GM only' : N.namesList(p.see || []), text:plainLinks(p.text)}))}))}, null, 2);
  const out = ['# Nörne: wiki', `Exported ${new Date().toLocaleString()} · ${es.length} entr${es.length === 1 ? 'y' : 'ies'}${sel.wgm ? ' · includes GM-only parts' : ''}`];
  for (const c of N.cats().map(x => x.name)) {
    const ce = es.filter(e => e.cat === c); if (!ce.length) continue;
    out.push('', `## ${c}`);
    for (const e of ce) {
      out.push('', `### ${e.title}`, `_Seen by: ${whoWiki(e, 'wiki')}_`);
      if (e.summary) out.push('', `*${plainLinks(e.summary)}*`);
      if (e.info?.length) out.push('', ...e.info.map(([k, x]) => `- **${k}:** ${plainLinks(x)}`));
      for (const b of e.body || []) out.push('', plainLinks(b));
      for (const p of N.wikiParts(e)) { const to = N.partTo(p); if (to === 'gm' && !sel.wgm) continue;
        out.push('', `#### ${plainLinks(p.h) || 'Section'} (${to === 'all' ? 'everyone' : to === 'gm' ? 'GM only' : 'only ' + N.namesList(p.see || [])})`);
        if (p.text) out.push('', plainLinks(p.text)); }
    }
  }
  return out.join('\n');
}
function newsExport(sel){
  const ps = N.papers().filter(p => sel.papers.has(p.name));
  const story = st => ({title:st.title || '', text:st.body || '', ...(st.cap ? {caption:st.cap} : {})});
  if (sel.json) return JSON.stringify({kind:'norne-news', exported:new Date().toISOString(), papers:ps.map(p => ({name:p.name, issues:p.issues.map(i => ({number:i.no, date:i.date || '', price:i.price || '',
    readers:whoWiki(i, 'news'), headline:i.headline, underHeadline:i.sub || '', lead:i.lead || '',
    ...(i.secs ? Object.fromEntries(N.NSECS.map(([k, l]) => [l, (i.stories || []).filter(st => (st.sec || 'loc') === k).map(story)]).filter(([, a]) => a.length)) : {stories:(i.stories || []).map(story)}),
    notices:i.notices || []}))}))}, null, 2);
  const out = ['# Nörne: newspapers', `Exported ${new Date().toLocaleString()}`];
  const st = s => { const o = ['', `#### ${s.title || 'Untitled'}`]; if (s.body) o.push('', s.body.trim()); if (s.cap) o.push('', `_Picture: ${s.cap}_`); return o; };
  for (const p of ps) {
    out.push('', `## ${p.name}`);
    for (const i of p.issues) {
      out.push('', `### No. ${i.no || '—'}${i.date ? ' · ' + i.date : ''}${i.price ? ' · ' + i.price : ''}`, `_Readers: ${whoWiki(i, 'news')}_`, '', `**${i.headline}**`);
      if (i.sub) out.push(`*${i.sub}*`);
      if (i.lead) out.push('', i.lead.trim());
      if (i.lcap) out.push('', `_Picture: ${i.lcap}_`);
      if (i.secs) for (const [k, l] of N.NSECS) { const ss = (i.stories || []).filter(s => (s.sec || 'loc') === k); if (ss.length) out.push('', `#### — ${l} —`, ...ss.flatMap(st)); }
      else for (const s of i.stories || []) out.push(...st(s));
      if (i.notices?.length) out.push('', '#### Notices', ...i.notices.map(n => `- ${n}`));
    }
  }
  return out.join('\n');
}
N.buildExport = sel => {
  if (sel.what === 'wiki') return wikiExport(sel);
  if (sel.what === 'news') return newsExport(sel);
  if (sel.json) return buildJson(sel);
  const kinds = [sel.rp && 'roleplay', sel.roll && 'rolls', sel.meta && 'meta talk'].filter(Boolean);
  const out = ['# Nörne: session log', `Exported ${new Date().toLocaleString()} · includes ${kinds.join(', ') || 'nothing'} · ${rangeWords(sel)}`];
  for (const c of N.channelsFor('gm', true)) {
    if (!sel.ch.has(c)) continue;
    const ms = G().msgs.filter(m => m.ch === c && includeLog(sel, m));
    if (!ms.length) continue;
    /* each real-world day the chat was used starts with its date, since the lines only carry the time */
    let lastDay = '';
    out.push('', `## ${N.chName(c, 'gm')}`, '', ms.map(m => { const dd = new Date(m.t).toLocaleDateString([], {weekday:'long', month:'long', day:'numeric', year:'numeric'}), head = m.t && dd !== lastDay ? `— ${dd} —\n\n` : ''; if (head) lastDay = dd; return head + exLine(m); }).join('\n\n'));
  }
  return out.join('\n');
};

/* ---------- chat search: every message this person can read, newest first ---------- */
const srchText = m => { const t = N.msgCopyText(m); return m.kind === 'roll' ? `${m.roll.who || ''} ${m.roll.skill} ${m.roll.action || ''} ${m.roll.target || ''} ${t}` : m.kind === 'scene' ? `${m.scene?.title || ''} ${m.scene?.where || ''}` : t; };
const srchWho = m => m.kind === 'roll' ? (m.roll.who || 'Roll') : m.kind === 'scene' ? 'New scene' : m.kind === 'sys' || m.kind === 'news' ? '' : m.kind === 'rp' && !N.metaRp(m) ? N.speakerObj(m).name || 'Narrator' : N.msgPerson(m).name;
const fold = x => String(x).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/* every word found is marked on the plain text first (accents folded like the search), then escaped, so a later word never lands inside an earlier <mark> or an &amp; */
const mark = (txt, words) => {
  const f = N.fold(txt), on = new Uint8Array(txt.length);
  if (f.length !== txt.length) return esc(txt);
  for (const w of words.map(x => N.fold(x)).filter(Boolean)) for (let i = f.indexOf(w); i > -1; i = f.indexOf(w, i + w.length)) on.fill(1, i, i + w.length);
  let h = '', i = 0; while (i < txt.length) { let j = i; while (j < txt.length && on[j] === on[i]) j++; h += on[i] ? `<mark>${esc(txt.slice(i, j))}</mark>` : esc(txt.slice(i, j)); i = j; }
  return h;
};
N.chatSearch = (v, q, all) => {
  const words = fold(q).split(/\s+/).filter(Boolean); if (!words.length) return [];
  const chs = new Set(all ? N.channelsFor(v.role) : [v.ui.ch]);
  const hits = [];
  for (let i = G().msgs.length - 1; i >= 0 && hits.length < 200; i--) {
    const m = G().msgs[i];
    if (!chs.has(m.ch) || m.fc || (m.kind === 'scene' && (m.quiet || !m.scene))) continue;
    const hay = fold(srchText(m) + ' ' + srchWho(m));
    if (words.every(w => hay.includes(w))) hits.push(m);
  }
  return hits;
};
N.chatSearchHtml = v => {
  const q = (v.ui.cq || '').trim(), all = v.ui.cqAll !== false;
  if (!q) return `<p class="muted srch-none">Type to search ${all ? 'every chat you’re in' : 'this chat'}: words someone said, a character’s name, a skill. Tap a result to jump to it.</p>`;
  const hits = N.chatSearch(v, q, all), words = q.split(/\s+/).filter(Boolean);
  if (!hits.length) return `<p class="muted srch-none">Nothing found for “${esc(q)}”.</p>`;
  const day = t => new Date(t).toLocaleDateString([], {month:'short', day:'numeric', year:new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric'});
  return `<p class="muted srch-n">${hits.length >= 200 ? 'The newest 200 matches' : `${hits.length} match${hits.length > 1 ? 'es' : ''}`}</p><ul class="srch-list">${hits.map(m => {
    const t = srchText(m).replace(/\s+/g, ' ').trim(), lo = fold(t), first = Math.min(...words.map(w => { const k = lo.indexOf(fold(w)); return k < 0 ? Infinity : k; }));
    /* start the snippet a few words before the first match, on a word boundary */
    let at = first === Infinity || first < 50 ? 0 : t.indexOf(' ', first - 45) + 1; if (at <= 0 || at > first) at = first === Infinity ? 0 : Math.min(first, at);
    const snip = (at > 0 ? '…' : '') + t.slice(at, at + 180) + (t.length > at + 180 ? '…' : ''), who = srchWho(m);
    return `<li><button type="button" data-a="cqGo" data-v="${m.id}" data-c="${esc(m.ch)}"><span class="srch-h">${all ? `<b>${esc(N.chName(m.ch, v.role))}</b>` : ''}${who ? `<span style="color:${N.msgColor(m)}">${esc(who)}</span>` : ''}<time>${day(m.t)} · ${hhmm(m.t)}</time></span><span class="srch-t">${mark(snip, words)}</span></button></li>`; }).join('')}</ul>`;
};

N.creditsHtml = () => `<div class="note">${IC('heart')}Everything here is free to use. Some licenses ask for credit, so here it is.</div>
  <div class="menu" style="background:transparent;box-shadow:none;padding:0;gap:8px">${[
    ['Battle for Wesnoth art','Portraits and scene backdrops','GNU GPL 2.0 or later · wesnoth.org'],
    ['WTactics card art','Scene backdrops · by Santiago Iborra and others (edges trimmed)','CC BY-SA 4.0 · wtactics.org'],
    ['Flare game art','Backdrops','CC BY-SA 3.0 · flarerpg.org'],
    ['game-icons.net','Combat, item and category icons, and the triquetra on the Parchment & Wax seal · by Lorc, Delapouite and others','CC BY 3.0'],
    ['Phosphor Icons','Interface icons','MIT'],
    ['Nörne maps and lore','Maps and wiki text','The GM’s own campaign notes'],
    ['Kenney UI Pack: Adventure','Frames, buttons, the ribbon, rings and the star of the Oak & Iron style, some recoloured · by Kenney','CC0 (public domain) · kenney.nl'],
    ['Fonts','Cinzel, Fraunces, Nunito Sans, Nunito, IM Fell English, IM Fell DW Pica, Alegreya, UnifrakturMaguntia, Vollkorn, Grenze, Grenze Gotisch, Kalam, Caveat, Fredericka the Great, Noto Emoji, Fredoka, Cherry Bomb One, Playpen Sans, Marcellus, Hanken Grotesk, Newsreader, Outfit','SIL Open Font License · Google Fonts'],
    ['Parchment & Wax textures','Papyrus, vellum and the wax seal were drawn for Norne','Free to use'],
    ['Sketchbook art','Drawing paper, black pastel paper, pencil frames, charcoal blocks and hatching were drawn for Norne','Free to use'],
    ['Twemoji','Flowers, sparkles, hearts and the bow in the 4-the-gerleez style · by Twitter and contributors (recoloured)','CC BY 4.0 · github.com/jdecked/twemoji'],
    ['MakeHuman','The base head behind the human faces in the 3D character maker (sculpted, painted and refitted) · by the MakeHuman team and Mika Suominen','CC0 (public domain) · makehumancommunity.org'],
    ['Quaternius models','Base bodies, the centaur’s horse, some hair and the Traveller clothes in the 3D character maker (reshaped and refitted) · by Quaternius','CC0 (public domain) · quaternius.com'],
  ].map(([a,b,c]) => `<div class="mem" style="grid-template-columns:1fr"><span><b>${a}</b><small>${b}</small><small style="display:block;color:var(--gold-tx)">${c}</small></span></div>`).join('')}</div>`;
})();
