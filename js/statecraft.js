/* =====================================================================
   NORNE — State Affairs (Jack for Jake, 2026-12-02)
   The GM's tool for political and nation roleplay: a city or realm a player rules (first: Mateo's Eundir City).
   One button in GM tools opens its own window, with tabs:
     Overview   ruler, today's date (the ruler's own, from the calendar), treasury, tax income, expenditures, tax day,
                officials, boroughs and other holdings, GM notes
     Skills     the state's skills, starting with Jake's 10; the GM adds, renames, deletes and sets any level (no pyramid)
     Resources  In-house, From holdings and From trade, each a list the GM keeps, and trade deals
   (Jake's rework, Dec 2: no Resource stat, no typed date, no skill pyramid. States saved before it are moved over by norm())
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
const LO = -3, HI = 12;
/* Jake's three kinds of resources (Dec 2) */
const BANK = [['in', 'In-house', 'What the state produces by itself', 'e.g. Grain, Salt, Timber', ''],
  ['hold', 'From holdings', 'Gathered from its dependencies, tributaries, protectorates', 'e.g. Iron ore', 'Which holding'],
  ['trd', 'From trade', 'Got from other independent states by trade', 'e.g. Rift crystal', 'Which state']];
const TERR = ['Held', 'Contested', 'Claimed', 'Lost'];
const TGRP = [['bor', 'Boroughs', 'The city’s own districts', 'e.g. Old Harbour', 'Add a borough'], ['oth', 'Other holdings', 'Towns, lands, dependencies, tributaries, protectorates', 'e.g. Pal Nor', 'Add a holding']];
const STANCE = ['Holding', 'Ally', 'Friendly', 'Cooperative', 'Neutral', 'Wary', 'Hostile', 'At war'];
const LINE = ['Domestic', 'International'];
const FORCE = ['Army', 'Watch', 'Guard', 'Navy', 'Militia', 'Mercenaries', 'Spies', 'Other'];
const TABS = [['ov', 'Overview', 'castle'], ['sk', 'Skills', 'star'], ['rs', 'Resources', 'coins'], ['dp', 'Diplomacy', 'wax'], ['mil', 'Military', 'swords'], ['act', 'Actions', 'scroll'], ['ev', 'Events', 'herald']];

function blank(name){
  return {id:uid('st'), name:name || 'New state', title:'', ruler:'', taxDay:'',
    money:{tr:0, inc:0, up:0},
    off:[{id:uid('o'), r:'Chief Administrator', n:''}, {id:uid('o'), r:'Captain of the Watch', n:''}],
    terr:[{id:uid('t'), g:'bor', n:'', st:'Held', note:'The seat'}],
    skl:SK.map(([id, n, desc]) => ({id, n, desc, l:0, d:''})),
    banks:[], deals:[], lines:[], forces:[], acts:[], evs:[], notes:''};
}
/* a state saved before Jake's rework: skills become a list (same ids, so actions keep their skill), natural and exotic banks
   become In-house, every place a borough, the Resource stat goes. Run on every draw; changes nothing the second time */
function norm(s){
  if (!Array.isArray(s.skl)) { s.skl = SK.map(([id, n, desc]) => ({id, n, desc, l:s.sk?.[id]?.l || 0, d:s.sk?.[id]?.d || ''})); delete s.sk; }
  for (const b of s.banks || []) if (b.k === 'nat' || b.k === 'exo') b.k = 'in';
  for (const t of s.terr || []) if (!t.g) t.g = 'bor';
  if ('res' in s) delete s.res;
  if ('date' in s) delete s.date;
  for (const k of ['off', 'terr', 'banks', 'deals', 'lines', 'forces', 'acts', 'evs']) if (!Array.isArray(s[k])) s[k] = [];
  if (!s.money) s.money = {tr:0, inc:0, up:0};
  return s;
}
const skOf = (s, id) => (s.skl || []).find(x => x.id === id) || null;
const lvlOf = (s, id) => skOf(s, id)?.l || 0;
/* today's date for the state: the ruler's own, from the calendar (their party's or group chat's day) */
const stDate = s => { const c = s.ruler && G().chars[s.ruler], ch = c && c.player && N.calChFor(c.player), d = ch && N.calDayOf(ch); return d ? N.dayLine(d) : ''; };
/* the starting copy of Eundir City, from what Jake told Mateo when it was all done by hand (2024-11-20) */
function eundir(){
  const s = blank('Eundir City');
  const mateo = N.pcs().find(c => /mateo/i.test(c.name || ''));
  Object.assign(s, {title:'Disputed King of Daro, King of Eundir City', ruler:mateo ? mateo.id : ''});
  s.off = [['Chief Administrator', 'Indio Pazaro'], ['Captain of the Eundir City Watch', 'Envos Ultani'], ['Public Relations Officer', 'Dominik Pazaro']].map(([r, n]) => ({id:uid('o'), r, n}));
  s.lines = [['Pal Shee', ''], ['Fairskies', ''], ['Dagger Haven', 'Teogu Kenda'], ['Pal Nor', 'Gor-Moz the Bear'], ['Oesteno', 'Orkos the Defiler']]
    .map(([p, r]) => ({id:uid('l'), p, r, k:'Domestic', st:'Neutral', note:''}))
    .concat([{id:uid('l'), p:'Every international capital', r:'', k:'International', st:'Neutral', note:''}]);
  s.acts = [['Provide food and provisions to civilians', 1], ['Build checkpoints', 1], ['Invest in infrastructure', 3], ['Incentivize labor migration to Daro', 2], ['Begin staffing a Eundir military', 2]]
    .map(([t, d]) => ({id:uid('a'), t, d, sk:'', st:'plan'}));
  s.evs = [{id:uid('e'), t:'Orkos the Defiler has signaled his intent to build a navy.', w:'Oesteno', dt:stDate(s), sec:false}];
  return s;
}
const all = () => G().states || (G().states = []);
const cur = v => { const L = all(), s = L.find(x => x.id === v.ui.saSel) || L[0] || null; return s && norm(s); };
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
  const pcs = N.pcs(), m = s.money, net = (m.inc || 0) - (m.up || 0), dt = stDate(s), rc = s.ruler && G().chars[s.ruler];
  const today = (() => { const c = rc && rc.player && N.calChFor(rc.player), d = c && N.calDayOf(c); return d ? N.WEEKDAYS[d.w] : ''; })();
  const who = sec('The state', '', `<div class="sa-form">
    <label class="field"><span>Name</span>${inp(v, 'name', s.name, 'e.g. Eundir City', 'Name', 40)}</label>
    <label class="field"><span>Ruler</span>${sel('ruler', s.ruler, [['', 'No player character'], ...pcs.map(c => [c.id, c.name])], 'Ruler')}</label>
    <label class="field sa-wide"><span>Title</span>${inp(v, 'title', s.title, 'e.g. King of Eundir City', 'Title')}</label>
    <div class="field sa-wide"><span>${IC('calendar')}Date</span><p class="sa-date">${dt ? esc(dt) : `<span class="muted">${rc ? `No date yet for ${esc(rc.short || rc.name)}. It follows their party’s calendar day (World › Calendar or Next day).` : 'Pick a ruler: the date follows their calendar day.'}</span>`}</p></div>
  </div>
  <div class="sa-stats">
    <label class="sa-stat"><small>Treasury (gold)</small>${num('money.tr', m.tr, 'Treasury')}</label>
    <label class="sa-stat"><small>Tax income</small>${num('money.inc', m.inc, 'Tax income')}</label>
    <label class="sa-stat"><small>Expenditures</small>${num('money.up', m.up, 'Expenditures')}</label>
    <label class="sa-stat"><small>Tax day</small>${sel('taxDay', s.taxDay || '', [['', 'Not set'], ...N.WEEKDAYS], 'Tax day')}</label>
  </div>
  <div class="shop-acts"><button type="button" class="btn sm${s.taxDay && today === s.taxDay ? ' primary' : ''}" data-a="sa" data-op="turnPay" ${net ? '' : 'disabled'}>${IC('coins')}Collect taxes (${net >= 0 ? '+' : '−'}${Math.abs(net).toLocaleString()})</button><span class="muted sa-tip">${s.taxDay && today === s.taxDay ? `Today is ${esc(s.taxDay)}, tax day. ` : ''}Adds tax income and takes expenditures from the treasury.</span></div>`);
  const offs = sec('Officials', `${s.off.length}`, s.off.length ? `<div class="sa-list">${s.off.map(o => `<div class="sa-row">${inp(v, `off.${o.id}.r`, o.r, 'Office', 'Office', 50)}${inp(v, `off.${o.id}.n`, o.n, 'Who holds it', 'Who holds it', 50)}${del('off', o.id, o.r || 'office')}</div>`).join('')}</div>` : empty('No officials yet.'),
    opBtn('add', 'data-k="off"', 'plus', 'Add an office'));
  const terr = TGRP.map(([g, h, sub, ph, add]) => { const L = s.terr.filter(t => t.g === g);
    return sec(h, `${sub} · ${L.length}`, L.length ? `<div class="sa-list">${L.map(t => `<div class="sa-row">${inp(v, `terr.${t.id}.n`, t.n, ph, 'Name', 50)}${sel(`terr.${t.id}.st`, t.st, TERR, 'Status')}${inp(v, `terr.${t.id}.note`, t.note, 'Note', 'Note')}${del('terr', t.id, t.n || 'place')}</div>`).join('')}</div>` : empty(`No ${h.toLowerCase()} yet.`),
      `<button type="button" class="btn sm" data-a="sa" data-op="add" data-k="terr" data-v="${g}">${IC('plus')}${add}</button>`); }).join('');
  const notes = sec(`${IC('lock')}GM notes`, 'Only you see these', `<textarea class="inp" data-i="sa" data-k="notes" rows="3" placeholder="Anything to remember about this state">${esc(s.notes || '')}</textarea>`);
  return who + offs + terr + notes;
}
function skTab(v, s){
  /* Jake, Dec 2: no pyramid; any skill at any level, and the GM makes and deletes skills */
  const rows = s.skl.map(x => `<div class="sa-sk${x.l ? '' : ' zero'}">
    <div class="sa-skh"><span class="sa-skn">${inp(v, `skl.${x.id}.n`, x.n, 'Skill name', 'Skill name', 40)}${inp(v, `skl.${x.id}.desc`, x.desc, 'What it covers (optional)', `${x.n || 'Skill'} description`, 160)}</span>${step(`skl.${x.id}.l`, x.l || 0, LO, HI, x.n || 'Skill', x.l ? sgn(x.l) : '0')}${del('skl', x.id, x.n || 'skill')}</div>
    ${inp(v, `skl.${x.id}.d`, x.d, 'Disciplines, e.g. Naval, Siegecraft', `${x.n || 'Skill'} disciplines`, 120)}</div>`).join('');
  return sec('Skills', `${s.skl.length} · set any skill to any level`, s.skl.length ? `<div class="sa-sks">${rows}</div>` : empty('No skills yet.'), opBtn('add', 'data-k="skl"', 'plus', 'Add a skill'));
}
function rsTab(v, s){
  const kinds = BANK.map(([k, l, d, ph, fr]) => { const L = s.banks.filter(b => b.k === k);
    return sec(l, `${d} · ${L.length}`, L.length ? `<div class="sa-list">${L.map(b => `<div class="sa-row sa-res-r">${inp(v, `banks.${b.id}.n`, b.n, ph, 'Resource', 40)}${fr ? inp(v, `banks.${b.id}.from`, b.from, fr, fr, 50) : ''}<label class="sa-mini"><small>Amount</small>${step(`banks.${b.id}.a`, b.a || 0, 0, 999, 'Amount')}</label>${inp(v, `banks.${b.id}.note`, b.note, 'Note', 'Note')}${del('banks', b.id, b.n || 'resource')}</div>`).join('')}</div>` : empty('None yet.'),
      `<button type="button" class="btn sm" data-a="sa" data-op="add" data-k="banks" data-v="${k}">${IC('plus')}Add a resource</button>`); }).join('');
  const deals = s.deals.length ? `<div class="sa-list">${s.deals.map(d => `<div class="sa-row sa-deal">${inp(v, `deals.${d.id}.p`, d.p, 'With whom', 'Trade partner', 40)}${inp(v, `deals.${d.id}.give`, d.give, 'We give', 'We give', 60)}${inp(v, `deals.${d.id}.get`, d.get, 'We get', 'We get', 60)}${del('deals', d.id, 'deal')}</div>`).join('')}</div>` : empty('No trade deals yet. New ones can be struck any time.');
  return kinds
    + sec('Trade deals', `${s.deals.length}`, deals, opBtn('add', 'data-k="deals"', 'plus', 'Add a trade deal'));
}
function dpTab(v, s){
  const row = l => `<div class="sa-row sa-line">${inp(v, `lines.${l.id}.p`, l.p, 'City or nation', 'Place', 50)}${inp(v, `lines.${l.id}.r`, l.r, 'Ruled by', 'Ruler', 50)}${sel(`lines.${l.id}.k`, l.k, LINE, 'Kind')}${sel(`lines.${l.id}.st`, l.st, STANCE, 'Stance')}${inp(v, `lines.${l.id}.note`, l.note, 'Note', 'Note')}${del('lines', l.id, l.p || 'line')}</div>`;
  return sec('Pigeon lines', `${s.lines.length}`, s.lines.length ? `<div class="sa-list">${s.lines.map(row).join('')}</div>` : empty('No pigeon lines yet.'), opBtn('add', 'data-k="lines"', 'plus', 'Add a pigeon line'))
    + sec('Diplomacy', '', `<p class="muted sa-tip">${esc(s.name)}’s ${['dip', 'pre', 'esp'].map(k => skOf(s, k)).filter(Boolean).map(x => `${esc(x.n)} is ${lvlWord(x.l || 0)}`).join(', ') || 'skills are on the Skills tab'}.</p>`);
}
function milTab(v, s){
  const tot = s.forces.reduce((a, f) => a + (f.sz || 0), 0);
  const row = f => `<div class="sa-row sa-force">${inp(v, `forces.${f.id}.n`, f.n, 'e.g. Eundir City Watch', 'Name', 50)}${sel(`forces.${f.id}.k`, f.k, FORCE, 'Kind')}<label class="sa-mini"><small>Size</small>${num(`forces.${f.id}.sz`, f.sz, 'Size', 999999)}</label><label class="sa-mini"><small>Quality</small>${step(`forces.${f.id}.q`, f.q || 0, 0, 6, 'Quality', sgn(f.q || 0))}</label>${inp(v, `forces.${f.id}.note`, f.note, 'Note: where, who leads it', 'Note')}${del('forces', f.id, f.n || 'force')}</div>`;
  return sec('Strength', '', `<div class="sa-stats">${['frc', 'sec'].map(k => skOf(s, k)).filter(Boolean).map(x => `<div class="sa-stat"><small>${esc(x.n)}</small><b>${lvlWord(x.l || 0)}</b></div>`).join('')}<div class="sa-stat"><small>Troops in all</small><b>${tot.toLocaleString()}</b></div></div>
      <p class="muted sa-tip">Quality is a bonus you can add to the state’s Force or Security when these troops fight. A starting idea; change it as you like.</p>`)
    + sec('Forces', `${s.forces.length}`, s.forces.length ? `<div class="sa-list">${s.forces.map(row).join('')}</div>` : empty('No forces yet.'), opBtn('add', 'data-k="forces"', 'plus', 'Add a force'));
}
const OUT = {plan:['Planned', ''], ok:['Success', 'ok'], sty:['With style', 'ok'], tie:['Tie', 'tie'], fail:['Failed', 'fail']};
function actTab(v, s){
  const to = v.ui.saTo === 'chat' && v.ui.ch !== 'gm' ? 'chat' : 'gm';
  const skOpts = [['', 'Pick a skill to roll'], ...s.skl.map(x => [x.id, `${x.n || 'Unnamed skill'} (${sgn(x.l || 0)})`])];
  const row = a => { const o = OUT[a.st] || OUT.plan, r = a.roll; return `<div class="sa-act ${o[1]}">
    <div class="sa-row">${inp(v, `acts.${a.id}.t`, a.t, 'What the ruler wants to do', 'Action', 120)}<label class="sa-mini"><small>Difficulty</small>${step(`acts.${a.id}.d`, a.d || 0, -2, 8, 'Difficulty', sgn(a.d || 0))}</label>${del('acts', a.id, a.t || 'action')}</div>
    <div class="sa-row sa-actb">${sel(`acts.${a.id}.sk`, a.sk || '', skOpts, 'Skill')}<button type="button" class="btn sm primary" data-a="sa" data-op="roll" data-id="${esc(a.id)}" ${a.sk ? '' : 'disabled'}>${IC('dice')}Roll</button>
      ${sel(`acts.${a.id}.st`, a.st || 'plan', Object.entries(OUT).map(([k, x]) => [k, x[0]]), 'Result')}
      ${r ? `<span class="sa-res">${esc(r.sk)} ${r.dice.map(x => x > 0 ? '+' : x < 0 ? '−' : '0').join(' ')} = <b>${sgn(r.tot)}</b> vs ${sgn(r.d)}</span>` : ''}</div></div>`; };
  const done = s.acts.filter(a => a.st !== 'plan').length;
  return sec('This turn’s actions', esc(stDate(s)), `${s.acts.length ? `<div class="sa-acts">${s.acts.map(row).join('')}</div>` : empty('No actions yet. Add what the ruler wants to do, each with a difficulty.')}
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
    <span class="sa-chips"><em>${IC('coins')}${(s.money.tr || 0).toLocaleString()}</em>${s.taxDay ? `<em title="Tax day">${IC('items')}Taxes on ${esc(s.taxDay)}</em>` : ''}${stDate(s) ? `<em>${IC('calendar')}${esc(stDate(s))}</em>` : ''}</span></div>`;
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
  r[0][r[1]] = el.value; if (el.tagName === 'SELECT' || el.dataset.k === 'name' || el.dataset.k === 'title' || /^skl\.[^.]+\.n$/.test(el.dataset.k)) N.renderAll(); };
const NEW = {
  off:() => ({id:uid('o'), r:'', n:''}), terr:g => ({id:uid('t'), g:g === 'oth' ? 'oth' : 'bor', n:'', st:'Held', note:''}),
  banks:k => ({id:uid('b'), k:BANK.some(b => b[0] === k) ? k : 'in', n:'', from:'', a:0, note:''}), skl:() => ({id:uid('k'), n:'', desc:'', l:0, d:''}), deals:() => ({id:uid('d'), p:'', give:'', get:''}),
  lines:() => ({id:uid('l'), p:'', r:'', k:'Domestic', st:'Neutral', note:''}), forces:() => ({id:uid('f'), n:'', k:'Army', sz:0, q:0, note:''}),
  acts:() => ({id:uid('a'), t:'', d:1, sk:'', st:'plan'}), evs:s => ({id:uid('e'), t:'', w:'', dt:stDate(s), sec:true}),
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
      const sk = skOf(s, a.sk); if (!sk) { N.toast(v, 'That skill was deleted. Pick another one.'); break; }
      const k = [sk.id, sk.n || 'Unnamed skill'], lvl = sk.l || 0, dice = N.rollDice(), tot = lvl + dice.reduce((x, y) => x + y, 0), sh = tot - (a.d || 0);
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
