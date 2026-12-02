/* =====================================================================
   NORNE — State Affairs (Jack for Jake, 2026-12-02)
   The GM's tool for political and nation roleplay: a city or realm a player rules (first: Mateo's Eundir City).
   One button in GM tools opens its own window, with tabs:
     Overview   ruler, in-world date, Resource stat, finances, officials, territory, GM notes
     Skills     the 10 state skills on a pyramid (four at 1, three at 2, two at 3, one at 4), disciplines inside them
     Resources  resource banks (3 natural, 1 exotic from the nearest rift, 1 from trade) and trade deals
     Diplomacy  pigeon lines to other cities and their rulers
     Military   forces (armies, watch, navy...) with size and quality
     Actions    what the ruler wants to do this turn, each with a difficulty; roll it with a state skill
     Events     what rivals and the world are doing (Oesteno builds a navy), secret or not
   Everything is a starting template: every list can be added to, renamed or emptied, so Jake can reshape it.
   Stored GM-only in gm/states, one unit per state (sync.js). G.states = [{id, name, ...}] (see blank()).
   ===================================================================== */
(function(){
const N = window.N, {esc, IC, sgn} = N;
const G = () => N.G, isGM = v => v.role === 'gm';
const sa = N.sa = {};
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/* the ten skills, as Jake wrote them (2025-07-20) */
const SK = sa.SK = [
  ['leg', 'Legitimacy', 'How accepting the populace is of your current political and economic systems'],
  ['adm', 'Administrative Capacity', 'How wide you’re able to spread your efforts and engage in new projects'],
  ['uni', 'Unity', 'How united your people feel with each other'],
  ['edu', 'Education', 'How likely you are to be able to develop new technologies and whatnot'],
  ['frc', 'Force', 'How powerful your military is'],
  ['sec', 'Security', 'How powerful your city defenses are'],
  ['pre', 'Prestige', 'How respected and/or feared you are by other nearby cities'],
  ['dip', 'Diplomacy', 'How good you are at negotiating with other cities'],
  ['esp', 'Espionage', 'How good you are at infiltrating other cities'],
  ['tec', 'Technology', 'How technologically advanced your city is'],
];
/* the pyramid: how many skills sit at each level */
const PYR = {1:4, 2:3, 3:2, 4:1}, MAXL = 4;
const BANK = [['nat', 'Natural', 'Occurs naturally near the city'], ['exo', 'Exotic', 'Gathered from the nearest rift'], ['trd', 'Trade', 'Got from trade with another city']];
const TERR = ['Held', 'Contested', 'Claimed', 'Lost'];
const STANCE = ['Ally', 'Friendly', 'Neutral', 'Wary', 'Hostile', 'At war'];
const LINE = ['Domestic', 'International'];
const FORCE = ['Army', 'Watch', 'Guard', 'Navy', 'Militia', 'Mercenaries', 'Spies', 'Other'];
const TABS = [['ov', 'Overview', 'castle'], ['sk', 'Skills', 'star'], ['rs', 'Resources', 'coins'], ['dp', 'Diplomacy', 'wax'], ['mil', 'Military', 'swords'], ['act', 'Actions', 'scroll'], ['ev', 'Events', 'herald']];

function blank(name){
  return {id:uid('st'), name:name || 'New state', title:'', ruler:'', date:'', res:0,
    money:{tr:0, inc:0, up:0},
    off:[{id:uid('o'), r:'Chief Administrator', n:''}, {id:uid('o'), r:'Captain of the Watch', n:''}],
    terr:[{id:uid('t'), n:name || '', st:'Held', note:'The seat'}],
    sk:Object.fromEntries(SK.map(([k]) => [k, {l:0, d:''}])),
    banks:[...[1, 2, 3].map(i => ({id:uid('b'), k:'nat', n:'', a:0, note:''})), {id:uid('b'), k:'exo', n:'', a:0, note:''}, {id:uid('b'), k:'trd', n:'', a:0, note:''}],
    deals:[], lines:[], forces:[], acts:[], evs:[], notes:''};
}
/* the starting copy of Eundir City, from what Jake told Mateo when it was all done by hand (2024-11-20) */
function eundir(){
  const s = blank('Eundir City');
  const mateo = N.pcs().find(c => /mateo/i.test(c.name || ''));
  Object.assign(s, {title:'Disputed King of Daro, King of Eundir City', ruler:mateo ? mateo.id : '', date:'Fourth Market, the 25th of First Heat, 876 AE', res:3});
  s.off = [['Chief Administrator', 'Indio Pazaro'], ['Captain of the Eundir City Watch', 'Envos Ultani'], ['Public Relations Officer', 'Dominik Pazaro']].map(([r, n]) => ({id:uid('o'), r, n}));
  s.lines = [['Pal Shee', ''], ['Fairskies', ''], ['Dagger Haven', 'Teogu Kenda'], ['Pal Nor', 'Gor-Moz the Bear'], ['Oesteno', 'Orkos the Defiler']]
    .map(([p, r]) => ({id:uid('l'), p, r, k:'Domestic', st:'Neutral', note:''}))
    .concat([{id:uid('l'), p:'Every international capital', r:'', k:'International', st:'Neutral', note:''}]);
  s.acts = [['Provide food and provisions to civilians', 1], ['Build checkpoints', 1], ['Invest in infrastructure', 3], ['Incentivize labor migration to Daro', 2], ['Begin staffing a Eundir military', 2]]
    .map(([t, d]) => ({id:uid('a'), t, d, sk:'', st:'plan'}));
  s.evs = [{id:uid('e'), t:'Orkos the Defiler has signaled his intent to build a navy.', w:'Oesteno', dt:s.date, sec:false}];
  return s;
}
const all = () => G().states || (G().states = []);
const cur = v => { const L = all(); return L.find(x => x.id === v.ui.saSel) || L[0] || null; };
const byId = (s, list, id) => (s[list] || []).find(x => x.id === id);
const lvlWord = l => l > 0 ? `${sgn(l)} ${N.ladderWord(l)}` : 'Untrained';
const rulerName = s => { const c = s.ruler && G().chars[s.ruler]; return c ? c.name || c.short || '' : ''; };

/* ---------- small pieces ---------- */
const opBtn = (op, x, ic, label, cls = 'btn sm') => `<button type="button" class="${cls}" data-a="sa" data-op="${op}" ${x || ''}>${IC(ic)}${label}</button>`;
const step = (k, val, lo, hi, label, show) => `<span class="sa-step" role="group" aria-label="${esc(label)}"><button type="button" class="ibtn sm" data-a="sa" data-op="num" data-k="${k}" data-d="-1" data-lo="${lo}" data-hi="${hi}" aria-label="Lower ${esc(label)}" ${val <= lo ? 'disabled' : ''}>${IC('minus')}</button><b>${show != null ? show : val}</b><button type="button" class="ibtn sm" data-a="sa" data-op="num" data-k="${k}" data-d="1" data-lo="${lo}" data-hi="${hi}" aria-label="Raise ${esc(label)}" ${val >= hi ? 'disabled' : ''}>${IC('plus')}</button></span>`;
const inp = (v, k, val, ph, label, max = 80) => `<input class="inp" data-i="sa" data-k="${k}" value="${esc(val || '')}" placeholder="${esc(ph)}" maxlength="${max}" autocomplete="off" aria-label="${esc(label)}">`;
const sel = (k, val, opts, label) => `<select class="inp sa-sel" data-i="sa" data-k="${k}" aria-label="${esc(label)}">${opts.map(o => { const [v2, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v2)}" ${v2 === val ? 'selected' : ''}>${esc(l)}</option>`; }).join('')}</select>`;
const num = (k, val, label, max = 9999999) => `<input class="inp sa-num" type="text" inputmode="numeric" data-i="sa" data-k="${k}" data-n="${max}" value="${val || 0}" aria-label="${esc(label)}">`;
const del = (list, id, what) => `<button type="button" class="ibtn sm sa-del" data-a="sa" data-op="del" data-k="${list}" data-id="${esc(id)}" aria-label="Remove ${esc(what)}">${IC('trash')}</button>`;
const sec = (h, sub, body, acts = '') => `<section class="sa-sec"><div class="sa-h"><h4>${h}</h4>${sub ? `<small class="muted">${sub}</small>` : ''}</div>${body}${acts ? `<div class="shop-acts">${acts}</div>` : ''}</section>`;
const empty = t => `<p class="muted sa-empty">${t}</p>`;

/* ---------- the tabs ---------- */
function ovTab(v, s){
  const pcs = N.pcs(), m = s.money, net = (m.inc || 0) - (m.up || 0);
  const who = sec('The state', '', `<div class="sa-form">
    <label class="field"><span>Name</span>${inp(v, 'name', s.name, 'e.g. Eundir City', 'Name', 40)}</label>
    <label class="field"><span>Ruler</span>${sel('ruler', s.ruler, [['', 'No player character'], ...pcs.map(c => [c.id, c.name])], 'Ruler')}</label>
    <label class="field sa-wide"><span>Title</span>${inp(v, 'title', s.title, 'e.g. King of Eundir City', 'Title')}</label>
    <label class="field sa-wide"><span>${IC('calendar')}In-world date</span>${inp(v, 'date', s.date, 'e.g. Fourth Market, the 25th of First Heat, 876 AE', 'In-world date')}</label>
  </div>
  <div class="sa-stats">
    <div class="sa-stat"><small>Resource stat</small>${step('res', s.res || 0, 0, 10, 'Resource stat')}</div>
    <label class="sa-stat"><small>Treasury (gold)</small>${num('money.tr', m.tr, 'Treasury')}</label>
    <label class="sa-stat"><small>Income each turn</small>${num('money.inc', m.inc, 'Income')}</label>
    <label class="sa-stat"><small>Upkeep each turn</small>${num('money.up', m.up, 'Upkeep')}</label>
  </div>
  <div class="shop-acts"><button type="button" class="btn sm" data-a="sa" data-op="turnPay" ${net ? '' : 'disabled'}>${IC('coins')}Collect a turn (${net >= 0 ? '+' : '−'}${Math.abs(net).toLocaleString()})</button><span class="muted sa-tip">Adds income and takes upkeep from the treasury.</span></div>`);
  const offs = sec('Officials', `${s.off.length}`, s.off.length ? `<div class="sa-list">${s.off.map(o => `<div class="sa-row">${inp(v, `off.${o.id}.r`, o.r, 'Office', 'Office', 50)}${inp(v, `off.${o.id}.n`, o.n, 'Who holds it', 'Who holds it', 50)}${del('off', o.id, o.r || 'office')}</div>`).join('')}</div>` : empty('No officials yet.'),
    opBtn('add', 'data-k="off"', 'plus', 'Add an office'));
  const terr = sec('Territory', `${s.terr.filter(t => t.st === 'Held').length} held`, s.terr.length ? `<div class="sa-list">${s.terr.map(t => `<div class="sa-row">${inp(v, `terr.${t.id}.n`, t.n, 'City, town or land', 'Place', 50)}${sel(`terr.${t.id}.st`, t.st, TERR, 'Status')}${inp(v, `terr.${t.id}.note`, t.note, 'Note', 'Note')}${del('terr', t.id, t.n || 'place')}</div>`).join('')}</div>` : empty('No territory yet.'),
    opBtn('add', 'data-k="terr"', 'plus', 'Add a place'));
  const notes = sec(`${IC('lock')}GM notes`, 'Only you see these', `<textarea class="inp" data-i="sa" data-k="notes" rows="3" placeholder="Anything to remember about this state">${esc(s.notes || '')}</textarea>`);
  return who + offs + terr + notes;
}
function skTab(v, s){
  const n = l => SK.filter(([k]) => (s.sk[k]?.l || 0) === l).length;
  const pyr = `<div class="sa-pyr" aria-label="Skill pyramid">${[4, 3, 2, 1].map(l => { const have = n(l), want = PYR[l]; return `<div class="sa-pl${have > want ? ' over' : have === want ? ' ok' : ''}" style="--w:${want}"><b>Level ${l}</b><span>${have} of ${want}</span></div>`; }).join('')}</div>
    <p class="muted sa-tip">Four skills at Level 1, three at 2, two at 3 and one at 4. The pyramid turns red when a level has too many; it doesn’t stop you.</p>`;
  const rows = SK.map(([k, name, desc]) => { const x = s.sk[k] || {l:0, d:''}; return `<div class="sa-sk${x.l ? '' : ' zero'}">
    <div class="sa-skh"><span><b>${name}</b><small>${desc}</small></span>${step(`sk.${k}.l`, x.l || 0, 0, MAXL, name, x.l ? `${x.l}` : '–')}</div>
    ${inp(v, `sk.${k}.d`, x.d, 'Disciplines, e.g. Naval, Siegecraft', `${name} disciplines`, 120)}</div>`; }).join('');
  return sec('Skill pyramid', '', pyr) + sec('Skills', 'Disciplines go under the skill they belong to', `<div class="sa-sks">${rows}</div>`);
}
function rsTab(v, s){
  const kinds = BANK.map(([k, l, d]) => { const L = s.banks.filter(b => b.k === k); return `<div class="sa-bk"><h5>${l} <small class="muted">${d}</small></h5>${L.length ? L.map(b => `<div class="sa-row">${inp(v, `banks.${b.id}.n`, b.n, k === 'exo' ? 'e.g. Rift crystal' : 'e.g. Salt, Grain, Timber', 'Resource', 40)}${step(`banks.${b.id}.a`, b.a || 0, 0, 999, 'Amount')}${inp(v, `banks.${b.id}.note`, b.note, 'Note', 'Note')}${del('banks', b.id, b.n || 'resource')}</div>`).join('') : empty('None.')}
    <button type="button" class="btn sm ghost" data-a="sa" data-op="add" data-k="banks" data-v="${k}">${IC('plus')}Add ${l.toLowerCase()}</button></div>`; }).join('');
  const deals = s.deals.length ? `<div class="sa-list">${s.deals.map(d => `<div class="sa-row sa-deal">${inp(v, `deals.${d.id}.p`, d.p, 'With whom', 'Trade partner', 40)}${inp(v, `deals.${d.id}.give`, d.give, 'We give', 'We give', 60)}${inp(v, `deals.${d.id}.get`, d.get, 'We get', 'We get', 60)}${del('deals', d.id, 'deal')}</div>`).join('')}</div>` : empty('No trade deals yet. New ones can be struck any time.');
  return sec('Resource banks', 'Starting condition: 3 natural, 1 exotic, 1 from trade', `<div class="sa-bks">${kinds}</div>`)
    + sec('Trade deals', `${s.deals.length}`, deals, opBtn('add', 'data-k="deals"', 'plus', 'Add a trade deal'));
}
function dpTab(v, s){
  const row = l => `<div class="sa-row sa-line">${inp(v, `lines.${l.id}.p`, l.p, 'City or nation', 'Place', 50)}${inp(v, `lines.${l.id}.r`, l.r, 'Ruled by', 'Ruler', 50)}${sel(`lines.${l.id}.k`, l.k, LINE, 'Kind')}${sel(`lines.${l.id}.st`, l.st, STANCE, 'Stance')}${inp(v, `lines.${l.id}.note`, l.note, 'Note', 'Note')}${del('lines', l.id, l.p || 'line')}</div>`;
  return sec('Pigeon lines', `${s.lines.length}`, s.lines.length ? `<div class="sa-list">${s.lines.map(row).join('')}</div>` : empty('No pigeon lines yet.'), opBtn('add', 'data-k="lines"', 'plus', 'Add a pigeon line'))
    + sec('Diplomacy', '', `<p class="muted sa-tip">${esc(s.name)}’s Diplomacy is ${lvlWord(s.sk.dip?.l || 0)}, Prestige ${lvlWord(s.sk.pre?.l || 0)}, Espionage ${lvlWord(s.sk.esp?.l || 0)}.</p>`);
}
function milTab(v, s){
  const tot = s.forces.reduce((a, f) => a + (f.sz || 0), 0);
  const row = f => `<div class="sa-row sa-force">${inp(v, `forces.${f.id}.n`, f.n, 'e.g. Eundir City Watch', 'Name', 50)}${sel(`forces.${f.id}.k`, f.k, FORCE, 'Kind')}<label class="sa-mini"><small>Size</small>${num(`forces.${f.id}.sz`, f.sz, 'Size', 999999)}</label><label class="sa-mini"><small>Quality</small>${step(`forces.${f.id}.q`, f.q || 0, 0, 6, 'Quality', sgn(f.q || 0))}</label>${inp(v, `forces.${f.id}.note`, f.note, 'Note: where, who leads it', 'Note')}${del('forces', f.id, f.n || 'force')}</div>`;
  return sec('Strength', '', `<div class="sa-stats"><div class="sa-stat"><small>Force (military)</small><b>${lvlWord(s.sk.frc?.l || 0)}</b></div><div class="sa-stat"><small>Security (defenses)</small><b>${lvlWord(s.sk.sec?.l || 0)}</b></div><div class="sa-stat"><small>Troops in all</small><b>${tot.toLocaleString()}</b></div></div>
      <p class="muted sa-tip">Quality is a bonus you can add to the state’s Force or Security when these troops fight. A starting idea; change it as you like.</p>`)
    + sec('Forces', `${s.forces.length}`, s.forces.length ? `<div class="sa-list">${s.forces.map(row).join('')}</div>` : empty('No forces yet.'), opBtn('add', 'data-k="forces"', 'plus', 'Add a force'));
}
const OUT = {plan:['Planned', ''], ok:['Success', 'ok'], sty:['With style', 'ok'], tie:['Tie', 'tie'], fail:['Failed', 'fail']};
function actTab(v, s){
  const to = v.ui.saTo === 'chat' && v.ui.ch !== 'gm' ? 'chat' : 'gm';
  const skOpts = [['', 'Pick a skill to roll'], ...SK.map(([k, n]) => [k, `${n} (${sgn(s.sk[k]?.l || 0)})`])];
  const row = a => { const o = OUT[a.st] || OUT.plan, r = a.roll; return `<div class="sa-act ${o[1]}">
    <div class="sa-row">${inp(v, `acts.${a.id}.t`, a.t, 'What the ruler wants to do', 'Action', 120)}<label class="sa-mini"><small>Difficulty</small>${step(`acts.${a.id}.d`, a.d || 0, -2, 8, 'Difficulty', sgn(a.d || 0))}</label>${del('acts', a.id, a.t || 'action')}</div>
    <div class="sa-row sa-actb">${sel(`acts.${a.id}.sk`, a.sk || '', skOpts, 'Skill')}<button type="button" class="btn sm primary" data-a="sa" data-op="roll" data-id="${esc(a.id)}" ${a.sk ? '' : 'disabled'}>${IC('dice')}Roll</button>
      ${sel(`acts.${a.id}.st`, a.st || 'plan', Object.entries(OUT).map(([k, x]) => [k, x[0]]), 'Result')}
      ${r ? `<span class="sa-res">${esc(r.sk)} ${r.dice.map(x => x > 0 ? '+' : x < 0 ? '−' : '0').join(' ')} = <b>${sgn(r.tot)}</b> vs ${sgn(r.d)}</span>` : ''}</div></div>`; };
  const done = s.acts.filter(a => a.st !== 'plan').length;
  return sec('This turn’s actions', s.date ? esc(s.date) : '', `${s.acts.length ? `<div class="sa-acts">${s.acts.map(row).join('')}</div>` : empty('No actions yet. Add what the ruler wants to do, each with a difficulty.')}
      <div class="sa-to"><span class="muted">Rolls go to</span><div class="seg"><button type="button" data-a="sa" data-op="to" data-v="gm" aria-pressed="${to === 'gm'}">${IC('lock')}GM notes</button><button type="button" data-a="sa" data-op="to" data-v="chat" aria-pressed="${to === 'chat'}" ${v.ui.ch === 'gm' ? 'disabled' : ''}>${IC('chat')}${v.ui.ch === 'gm' ? 'The open chat' : esc(N.chName(v.ui.ch, 'gm'))}</button></div></div>
      <p class="muted sa-tip">A roll is the skill’s level plus four Fate dice against the difficulty. You can set the result by hand too.</p>`,
    opBtn('add', 'data-k="acts"', 'plus', 'Add an action') + (done ? opBtn('clearActs', '', 'check', `Clear ${done} finished`, 'btn sm ghost') : ''));
}
function evTab(v, s){
  const row = e => `<div class="sa-ev${e.sec ? ' secret' : ''}"><div class="sa-row">${inp(v, `evs.${e.id}.w`, e.w, 'Where or who', 'Where', 40)}${inp(v, `evs.${e.id}.dt`, e.dt, 'In-world date', 'Date', 60)}<button type="button" class="ibtn sm" data-a="sa" data-op="evSec" data-id="${esc(e.id)}" aria-pressed="${!!e.sec}" title="${e.sec ? 'Secret: only you know' : 'Known to the ruler'}" aria-label="Secret">${IC(e.sec ? 'eyeoff' : 'eye')}</button>${del('evs', e.id, 'event')}</div>
    <textarea class="inp" data-i="sa" data-k="evs.${e.id}.t" rows="2" placeholder="e.g. Orkos the Defiler has signaled his intent to build a navy.">${esc(e.t || '')}</textarea></div>`;
  return sec('Rival and world events', `${s.evs.length}`, s.evs.length ? `<div class="sa-evs">${s.evs.map(row).join('')}</div>` : empty('Nothing happening yet.'),
    opBtn('add', 'data-k="evs"', 'plus', 'Add an event'));
}
const TAB_FN = {ov:ovTab, sk:skTab, rs:rsTab, dp:dpTab, mil:milTab, act:actTab, ev:evTab};

sa.title = v => { const s = cur(v); return s ? `State Affairs · ${esc(s.name || 'State')}` : 'State Affairs'; };
sa.html = v => {
  if (!isGM(v)) return '';
  const L = all(), s = cur(v);
  if (!s) return `<div class="quiet sa-start"><span class="sa-big">${IC('crown')}</span><p>Run a city or realm a player rules: its officials, skills, resources, money, pigeon lines, army, the ruler’s actions each turn and what rivals are up to.</p>
    <div class="shop-acts"><button type="button" class="btn primary" data-a="sa" data-op="seed">${IC('castle')}Start with Eundir City</button><button type="button" class="btn" data-a="sa" data-op="new">${IC('plus')}A blank state</button></div></div>`;
  const tab = TAB_FN[v.ui.saTab] ? v.ui.saTab : 'ov';
  const pick = `<div class="chips sa-pick" role="group" aria-label="States">${L.map(x => `<button type="button" class="cchip" data-a="sa" data-op="pick" data-v="${esc(x.id)}" aria-current="${x === s}"><span class="cic">${IC('crown')}</span>${esc(x.name || 'State')}${rulerName(x) ? ` <small class="muted">${esc(rulerName(x))}</small>` : ''}</button>`).join('')}<button type="button" class="cchip" data-a="sa" data-op="new"><span class="cic">${IC('plus')}</span>New state</button></div>`;
  const tabs = `<div class="chips sa-tabs" role="tablist">${TABS.map(([k, l, ic]) => `<button type="button" class="cchip" role="tab" data-a="sa" data-op="tab" data-v="${k}" aria-selected="${k === tab}" aria-current="${k === tab}"><span class="cic">${IC(ic)}</span>${l}</button>`).join('')}</div>`;
  const head = `<div class="sa-head"><span class="sa-crest">${IC('crown')}</span><span><b>${esc(s.name || 'State')}</b><small>${[s.title, rulerName(s) ? 'Ruled by ' + rulerName(s) : ''].filter(Boolean).map(esc).join(' · ') || 'No ruler set'}</small></span>
    <span class="sa-chips"><em>${IC('coins')}${(s.money.tr || 0).toLocaleString()}</em><em title="Resource stat">${IC('items')}Resource ${s.res || 0}</em>${s.date ? `<em>${IC('calendar')}${esc(s.date)}</em>` : ''}</span></div>`;
  return `<div class="sa">${pick}${head}${tabs}<div class="sa-body">${TAB_FN[tab](v, s)}</div>
    <div class="shop-acts sa-foot"><button type="button" class="btn sm ghost" data-a="sa" data-op="rm" data-v="${esc(s.id)}">${IC('trash')}Delete ${esc(s.name || 'this state')}</button></div></div>`;
};

/* ---------- editing ---------- */
/* a key is a path: name, money.tr, sk.leg.d, or <list>.<id>.<field> */
function at(s, k){
  const p = k.split('.');
  if (Array.isArray(s[p[0]])) { const x = byId(s, p[0], p[1]); return x ? [x, p[2]] : null; }
  let o = s; for (const q of p.slice(0, -1)) { o[q] = o[q] || {}; o = o[q]; }
  return [o, p[p.length - 1]];
}
const MAXLEN = {notes:4000, t:400};
sa.input = (v, el) => { const s = isGM(v) && cur(v); if (!s) return; const r = at(s, el.dataset.k); if (!r) return;
  if (el.dataset.n) { const t = el.value.replace(/[^0-9]/g, '').slice(0, 7); if (t !== el.value) el.value = t; r[0][r[1]] = Math.min(+el.dataset.n, parseInt(t, 10) || 0); return; }
  r[0][r[1]] = el.value.slice(0, MAXLEN[r[1]] || 200); };
/* drop-downs change what's shown (ruler name, results, skill bonus), so they redraw */
sa.change = (v, el) => { const s = isGM(v) && cur(v); if (!s) return; const r = at(s, el.dataset.k); if (!r) return;
  if (el.dataset.n) { N.renderAll(); return; }
  r[0][r[1]] = el.value; if (el.tagName === 'SELECT' || el.dataset.k === 'name' || el.dataset.k === 'date' || el.dataset.k === 'title') N.renderAll(); };
const NEW = {
  off:() => ({id:uid('o'), r:'', n:''}), terr:() => ({id:uid('t'), n:'', st:'Held', note:''}),
  banks:k => ({id:uid('b'), k:k || 'nat', n:'', a:0, note:''}), deals:() => ({id:uid('d'), p:'', give:'', get:''}),
  lines:() => ({id:uid('l'), p:'', r:'', k:'Domestic', st:'Neutral', note:''}), forces:() => ({id:uid('f'), n:'', k:'Army', sz:0, q:0, note:''}),
  acts:() => ({id:uid('a'), t:'', d:1, sk:'', st:'plan'}), evs:s => ({id:uid('e'), t:'', w:'', dt:s.date || '', sec:true}),
};
sa.act = (v, el) => {
  if (!isGM(v)) return;
  const d = el.dataset, op = d.op, ui = v.ui, L = all(), s = cur(v);
  const focus = sel2 => setTimeout(() => { const e = v.root.querySelector(sel2); e && e.focus(); }, 30);
  switch (op) {
    case 'tab': ui.saTab = d.v; break;
    case 'pick': ui.saSel = d.v; break;
    case 'to': ui.saTo = d.v; break;
    case 'seed': case 'new': { const x = op === 'seed' ? eundir() : blank(''); if (op === 'new') x.name = ''; L.push(x); ui.saSel = x.id; ui.saTab = 'ov'; N.renderAll(); if (op === 'new') focus('.sa [data-k="name"]'); return; }
    case 'rm': { const i = L.findIndex(x => x.id === d.v); if (i < 0) break; const [x] = L.splice(i, 1); ui.saSel = null;
      N.toast(v, `Deleted ${x.name || 'the state'}.`, () => { L.splice(i, 0, x); ui.saSel = x.id; N.renderAll(); }); break; }
    case 'num': { if (!s) break; const r = at(s, d.k); if (!r) break; r[0][r[1]] = Math.min(+d.hi, Math.max(+d.lo, (r[0][r[1]] || 0) + (+d.d))); break; }
    case 'add': { if (!s) break; const x = NEW[d.k](d.k === 'evs' ? s : d.v); s[d.k].push(x); N.renderAll(); focus(`.sa [data-k^="${d.k}.${x.id}."]`); return; }
    case 'del': { if (!s) break; const list = s[d.k], i = list.findIndex(x => x.id === d.id); if (i < 0) break; const [x] = list.splice(i, 1);
      N.toast(v, 'Removed.', () => { list.splice(i, 0, x); N.renderAll(); }); break; }
    case 'evSec': { const e = s && byId(s, 'evs', d.id); if (e) e.sec = !e.sec; break; }
    case 'turnPay': { if (!s) break; const was = s.money.tr || 0; s.money.tr = Math.max(0, was + (s.money.inc || 0) - (s.money.up || 0));
      N.toast(v, `Treasury ${was.toLocaleString()} → ${s.money.tr.toLocaleString()}.`, () => { s.money.tr = was; N.renderAll(); }); break; }
    case 'clearActs': { if (!s) break; const was = s.acts.slice(); s.acts = s.acts.filter(a => a.st === 'plan');
      N.toast(v, `Cleared ${was.length - s.acts.length} finished action${was.length - s.acts.length === 1 ? '' : 's'}.`, () => { s.acts = was; N.renderAll(); }); break; }
    case 'roll': { const a = s && byId(s, 'acts', d.id); if (!a || !a.sk) break;
      const k = SK.find(x => x[0] === a.sk), lvl = s.sk[a.sk]?.l || 0, dice = N.rollDice(), tot = lvl + dice.reduce((x, y) => x + y, 0), sh = tot - (a.d || 0);
      a.st = sh < 0 ? 'fail' : sh === 0 ? 'tie' : sh >= 3 ? 'sty' : 'ok';
      a.roll = {sk:k[1], lvl, dice, tot, d:a.d || 0, t:Date.now()};
      const ch = ui.saTo === 'chat' && ui.ch !== 'gm' ? ui.ch : 'gm';
      const res = {fail:'Fails', tie:'Ties', ok:'Succeeds', sty:'Succeeds with style'}[a.st];
      N.push({ch, kind:'sys', by:'gm', text:`State Affairs · ${s.name}: ${a.t || 'an action'}. ${k[1]} ${sgn(lvl)}, dice ${dice.map(x => x > 0 ? '+' : x < 0 ? '−' : '0').join(' ')}, total ${sgn(tot)} against difficulty ${sgn(a.d || 0)}. ${res} (${sh >= 0 ? '+' : '−'}${Math.abs(sh)} shift${Math.abs(sh) === 1 ? '' : 's'}).`});
      N.toast(v, `${res}: ${sgn(tot)} against ${sgn(a.d || 0)}${ch === 'gm' ? ', in GM notes' : ''}.`); break; }
  }
  N.renderAll();
};
})();
