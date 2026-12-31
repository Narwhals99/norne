/* =====================================================================
   NORNE — character timeline (Jake, 2026-12-29)
   An optional line across a character's life, on PC and NPC cards. It starts with a birth date (the year is needed, the
   month and day are not). Each entry has a title (up to 50 letters), an optional description (up to 200) and a date: a year
   alone is drawn as a stretch over that year, a year and month as a shorter stretch over that month, a full date as a dot.
   The GM writes entries on any card. A player can draft entries for their own character; the GM approves or turns down
   each one. The line opens across the whole life; zoom in on a century, a decade, a year, a season or a month (Jake 2026-12-30),
   each inside the one before it. Hover (computer) or press and hold (phone)
   an entry to read it.

   o.tl = {b:{y, m?, d?}, ev:[{id, ti, de, y, m?, d?}], ask:[{id, ti, de, y, m?, d?, t, n?}]}
     m is the month's index (0..11 in N.MONTHS), d the day. ask = the player's drafts (n: the GM was told).
   For other players the GM reveals it like any card part ('tl'): they get {b, ev}, never the drafts.
   ===================================================================== */
(function(){
const N = window.N, {esc, IC} = N;
const tl = N.tl = {};
const G = () => N.G, isGM = v => v.role === 'gm';
const TI_MAX = 50, DE_MAX = 200;
const YD = 364;

/* ---------- dates ---------- */
const yn = y => { const n = parseInt(String(y ?? '').trim(), 10); return Number.isFinite(n) ? n : null; };
const mOk = m => Number.isInteger(m) && m >= 0 && m < 12;
const dOk = (m, d) => mOk(m) && Number.isInteger(d) && d >= 1 && d <= N.MONTHS[m][1];
/* the stretch of days an entry covers, counted like the calendar does (year * 364 + day of the year): [from, to) */
const span = e => { const y = yn(e.y) || 0, a = y * YD;
  if (!mOk(e.m)) return [a, a + YD, 'y'];
  const s = a + N.yday(e.m, 1);
  if (!dOk(e.m, e.d)) return [s, s + N.MONTHS[e.m][1], 'm'];
  const p = a + N.yday(e.m, e.d); return [p, p + 1, 'd']; };
tl.span = span;
const dateTxt = e => !mOk(e.m) ? String(yn(e.y)) : !dOk(e.m, e.d) ? `${N.MONTHS[e.m][0]}, ${yn(e.y)}` : `${N.ordinal(e.d)} of ${N.MONTHS[e.m][0]}, ${yn(e.y)}`;
tl.dateTxt = dateTxt;
const ageAt = (b, e) => { if (!b) return null; const [bs] = span(b), [es] = span(e);
  const a = mOk(b.m) && mOk(e.m) ? Math.floor((es - bs) / YD) : yn(e.y) - yn(b.y); return a >= 0 ? a : null; };
/* this year in the game: the GM's calendar year, else the newest dated day */
const nowYear = () => yn(G().calYear) ?? yn(N.calAnchor && N.calAnchor()?.y);
const sorted = L => [...L].sort((a, b) => span(a)[0] - span(b)[0] || span(a)[1] - span(b)[1]);

/* ---------- whose card ---------- */
/* k: 'c' a player character, 'n' an NPC (both read by the GM and, for c, its player), 'k' a card a player knows (revealed) */
const objOf = (k, id) => { const g = G(); return k === 'c' ? g.chars[id] : k === 'n' ? g.npcs.find(x => x.id === id) : k === 'k' ? (g.known || {})[id] : null; };
const nameOf = o => (o && (o.short || o.name)) || 'them';
const mineOf = (v, k, o) => k === 'c' && !isGM(v) && o && o.player === v.role;
const canEdit = (v, k) => isGM(v) && (k === 'c' || k === 'n');
tl.has = o => !!(o && o.tl && o.tl.b && yn(o.tl.b.y) != null);
/* what one player is told when the GM reveals the timeline: the birth and the approved entries */
tl.reveal = o => tl.has(o) ? {b:{...o.tl.b}, ev:(o.tl.ev || []).map(e => ({...e}))} : null;
tl.sum = o => !tl.has(o) ? 'No timeline' : `Born ${yn(o.tl.b.y)} · ${(o.tl.ev || []).length} ${(o.tl.ev || []).length === 1 ? 'entry' : 'entries'}`;

/* ---------- the line ---------- */
/* lays the entries out over [lo, hi): each gets its place in % and a lane, so stretches and dots never sit on each other */
function lay(items, lo, hi){
  const W = hi - lo, out = [], lanes = [];
  for (const it of items) { const [a, b, kind] = span(it.e); if (b <= lo || a >= hi) continue;
    const l = (Math.max(a, lo) - lo) / W * 100, r = (Math.min(b, hi) - lo) / W * 100;
    /* a dot or a very short stretch still takes some room, so its neighbours move to the next lane */
    /* a month too short to see stays a short bar (8px) so it never looks like a day */
    const tiny = r - l < 1.2, kind2 = kind === 'd' || (tiny && kind === 'y') ? 'd' : kind;
    const x0 = kind2 === 'd' ? (l + r) / 2 - 2.2 : tiny ? l - .6 : l, x1 = kind2 === 'd' ? (l + r) / 2 + 2.2 : tiny ? l + 2.4 : r;
    let ln = lanes.findIndex(end => end <= x0); if (ln < 0) { ln = lanes.length; lanes.push(0); } lanes[ln] = x1 + .6;
    out.push({...it, l, r, kind:kind2, real:kind, ln}); }
  return {out, lanes:lanes.length};
}
const niceStep = n => { for (const s of [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000]) if (n / s <= 7) return s; return Math.ceil(n / 7 / 1000) * 1000; };
const MSHORT = ['Rain', 'Sow', 'Show', 'Heat', 'Shine', 'L. Heat', 'Fall', 'Harvest', 'Leave', 'Frost', 'Hearth', 'L. Frost'];
/* ---------- zoom levels ----------
   z = null (the whole life) or {lv, n}: lv 'c' century / 'x' decade (n = first year), 'y' year (n = the year),
   's' season (n = year * 4 + season), 'm' month (n = year * 12 + month). Each level sits inside the one before it. */
const LV = ['c', 'x', 'y', 's', 'm'], LVN = {c:'century', x:'decade', y:'year', s:'season', m:'month'};
const fl = (a, b) => Math.floor(a / b);
const zLo = z => z.lv === 'c' || z.lv === 'x' || z.lv === 'y' ? z.n * YD : z.lv === 's' ? fl(z.n, 4) * YD + N.yday((z.n % 4) * 3, 1) : fl(z.n, 12) * YD + N.yday(z.n % 12, 1);
const zHi = z => z.lv === 'c' ? (z.n + 100) * YD : z.lv === 'x' ? (z.n + 10) * YD : z.lv === 'y' ? (z.n + 1) * YD
  : z.lv === 's' ? (z.n % 4 === 3 ? (fl(z.n, 4) + 1) * YD : fl(z.n, 4) * YD + N.yday((z.n % 4) * 3 + 3, 1)) : zLo(z) + N.MONTHS[z.n % 12][1];
const zYear = z => z.lv === 's' ? fl(z.n, 4) : z.lv === 'm' ? fl(z.n, 12) : z.n;
/* the zoom of one level that holds year y (and month m) */
const zAt = (lv, y, m) => ({lv, n:lv === 'c' ? fl(y, 100) * 100 : lv === 'x' ? fl(y, 10) * 10 : lv === 'y' ? y : lv === 's' ? y * 4 + fl(m || 0, 3) : y * 12 + (m || 0)});
const zName = z => z.lv === 'c' || z.lv === 'x' ? `${z.n}–${z.n + (z.lv === 'c' ? 99 : 9)}` : z.lv === 'y' ? String(z.n)
  : z.lv === 's' ? N.SEASONS[z.n % 4] : N.MONTHS[z.n % 12][0];
const zLong = z => z.lv === 's' || z.lv === 'm' ? `${zName(z)} ${zYear(z)}` : zName(z);
/* the levels above z, from the century down, then z */
const zPath = (z, lvs = LV) => z ? lvs.slice(0, lvs.indexOf(z.lv) + 1).map(lv => lv === z.lv ? z : zAt(lv, zYear(z), z.lv === 'm' ? z.n % 12 : z.lv === 's' ? (z.n % 4) * 3 : 0)) : [];
/* the zooms one level down inside z (inside the whole life: its centuries), only those the life reaches */
/* Jake: a life under 200 years has no century level, under 30 no decade level either. lvs = the levels this timeline uses */
function zLevels(t){
  const ny = nowYear(), last = Math.max(...[t.b, ...(t.ev || []), ...(t.ask || [])].map(e => yn(e.y)).filter(y => y != null));
  const age = Math.max(ny ?? last, last) - yn(t.b.y);
  return LV.filter(lv => !(lv === 'c' && age < 200) && !(lv === 'x' && age < 30));
}
function zKids(z, R, lvs = LV){
  const lv = z ? lvs[lvs.indexOf(z.lv) + 1] : lvs[0]; if (!lv) return [];
  const out = [], lo = z ? zLo(z) : R.lo, hi = z ? zHi(z) : R.hi;
  if (lv === 'c' || lv === 'x' || lv === 'y') { const s = lv === 'c' ? 100 : lv === 'x' ? 10 : 1;
    for (let y = fl(fl(lo, YD), s) * s; y * YD < hi; y += s) out.push({lv, n:y}); }
  else if (lv === 's') for (let i = 0; i < 4; i++) out.push({lv, n:z.n * 4 + i});
  else for (let i = 0; i < 3; i++) out.push({lv, n:fl(z.n, 4) * 12 + (z.n % 4) * 3 + i});
  return out.filter(k => zHi(k) > R.lo && zLo(k) < R.hi);
}
const zStep = (z, d) => ({lv:z.lv, n:z.n + d * (z.lv === 'c' ? 100 : z.lv === 'x' ? 10 : 1)});
const zKey = z => z ? `${z.lv}${z.n}` : '';
const zParse = s => { const m = /^([cxysm])(-?\d+)$/.exec(String(s || '')); return m ? {lv:m[1], n:+m[2]} : null; };
const zAttr = z => `data-a="tl" data-v="zoom" data-z="${zKey(z)}"`;
tl.zoom = {zLo, zHi, zName, zLong, zPath, zKids, zParse, zLevels};

/* the range drawn: the whole life (birth to this year or the last entry), or one zoom (z) */
function range(t, z){
  if (z) { const lo = zLo(z), hi = zHi(z); return {lo, hi, y0:fl(lo, YD), y1:Math.ceil(hi / YD)}; }
  const all = [t.b, ...(t.ev || []), ...(t.ask || [])];
  let y0 = Math.min(...all.map(e => yn(e.y))), y1 = Math.max(...all.map(e => yn(e.y))) + 1;
  const ny = nowYear(); if (ny != null && ny >= y0 && ny + 1 > y1) y1 = ny + 1;
  if (y1 - y0 < 2) y1 = y0 + 2;
  return {lo:y0 * YD, hi:y1 * YD, y0, y1};
}
/* one entry's card, shown on hover or press and hold */
const pop = (t, x, side) => { const e = x.e, age = ageAt(t.b, e);
  return `<span class="tl-pop ${side}" role="tooltip"><b>${esc(e.ti || '')}</b><small>${esc(dateTxt(e))}${age != null && !x.birth ? ` · Age ${age}` : ''}${x.ask ? ' · Waiting for approval' : ''}</small>${e.de ? `<span>${esc(e.de)}</span>` : ''}</span>`; };
function lineHtml(v, t, z, compact){
  const R = range(t, z), items = [...(t.ev || []).map(e => ({e})), ...(compact ? [] : (t.ask || []).map(e => ({e, ask:true})))];
  const L = lay(sorted(items.map(x => x.e)).map(e => items.find(x => x.e === e)), R.lo, R.hi);
  const [bs] = span(t.b), bIn = bs >= R.lo && bs < R.hi, bx = (bs - R.lo) / (R.hi - R.lo) * 100;
  const side = x => x < 22 ? 'l' : x > 78 ? 'r' : 'c';
  const lanes = Math.max(L.lanes, 1);
  const it = x => { const mid = (x.l + x.r) / 2;
    return `<span class="tl-it ${x.kind === 'd' ? 'pt' : 'sg ' + x.real}${x.ask ? ' ask' : ''}" data-tlp="1" tabindex="0" style="--l:${x.kind === 'd' ? mid : x.l}%;--w:${x.kind === 'd' ? 0 : x.r - x.l}%;--ln:${x.ln}" aria-label="${esc((x.e.ti || '') + ', ' + dateTxt(x.e))}">${compact ? '' : pop(t, x, side(mid))}</span>`; };
  const born = bIn ? `<span class="tl-it born" data-tlp="1" tabindex="0" style="--l:${bx}%;--ln:-1" aria-label="Born ${esc(dateTxt(t.b))}">${IC('star')}${compact ? '' : pop(t, {e:{...t.b, ti:'Born'}, birth:true}, side(bx))}</span>` : '';
  /* the ticks: years across a life, decades across a century, years across a decade, months inside a year or a season,
     days inside a month. A tick that is a place one level down opens it. */
  let ticks = ''; const W = R.hi - R.lo, px = d => (d - R.lo) / W * 100;
  const yTick = (y, lv) => { const x = px(y * YD);
    return compact ? `<i class="tl-tk" style="--l:${x}%"></i>` : `<button type="button" class="tl-tk" style="--l:${x}%" ${zAttr(zAt(lv, y))} title="Zoom in on ${esc(zLong(zAt(lv, y)))}"><span>${y}</span></button>`; };
  if (!z) { const n = R.y1 - R.y0, s = niceStep(n), first = Math.ceil(R.y0 / s) * s, lvs = zLevels(t);
    let lv = s >= 100 ? 'c' : s >= 10 ? 'x' : 'y'; if (!lvs.includes(lv)) lv = lvs[0];
    for (let y = first; y < R.y1; y += s) ticks += yTick(y, lv); }
  else if (z.lv === 'c') for (let y = z.n; y < z.n + 100; y += 10) ticks += yTick(y, 'x');
  else if (z.lv === 'x') for (let y = z.n; y < z.n + 10; y++) ticks += yTick(y, 'y');
  else if (z.lv === 'y' || z.lv === 's') { const y = zYear(z), m0 = z.lv === 's' ? (z.n % 4) * 3 : 0;
    for (let m = m0; m < m0 + (z.lv === 's' ? 3 : 12); m++) { const mz = zAt('m', y, m);
      ticks += `<button type="button" class="tl-tk mo" style="--l:${px(zLo(mz))}%" ${zAttr(mz)} title="Zoom in on ${esc(zLong(mz))}"><span>${z.lv === 's' ? esc(N.MONTHS[m][0]) : MSHORT[m]}</span></button>`; } }
  else { const len = N.MONTHS[z.n % 12][1];
    for (const d of [1, 5, 10, 15, 20, 25, len]) ticks += `<span class="tl-tk dy" style="--l:${px(zLo(z) + d - 1 + .5)}%"><span>${d}</span></span>`; }
  const nowY = nowYear(), nx = nowY != null && (!z || z.lv === 'c' || z.lv === 'x') ? px((nowY + .5) * YD) : null;
  return `<div class="tl-line${compact ? ' mini' : ''}${z ? ' zoomed z-' + z.lv : ''}" style="--lanes:${lanes}">
    <div class="tl-track">${L.out.map(it).join('')}${born}${nx != null && nx > 0 && nx < 100 ? `<i class="tl-now" style="--l:${nx}%" title="This year (${nowY})"></i>` : ''}</div>
    <div class="tl-axis">${ticks}</div></div>`;
}

/* ---------- on a card ---------- */
tl.sec = (v, o, k) => {
  if (!o) return '';
  const has = tl.has(o), mine = mineOf(v, k, o), ed = canEdit(v, k);
  if (!has && !(ed || mine)) return '';
  const open = `data-a="tl" data-v="open" data-k="${k}" data-id="${esc(o.id)}"`;
  if (!has) return `<section class="sec full tlsec"><h3>Timeline</h3><button type="button" class="btn sm ghost" ${open}>${IC('plus')}Start a timeline</button></section>`;
  const asks = (o.tl.ask || []).length && (ed || mine) ? `<span class="tag">${(o.tl.ask || []).length} waiting</span>` : '';
  return `<section class="sec full tlsec"><h3>Timeline${asks}</h3><button type="button" class="tl-open" ${open} aria-label="Open ${esc(nameOf(o))}’s timeline">${lineHtml(v, o.tl, null, true)}<span class="tl-sum">${esc(tl.sum(o))}${IC('right')}</span></button></section>`;
};

/* ---------- the sheet ---------- */
const U = v => v.ui.tl || (v.ui.tl = {});
const blank = () => ({ti:'', de:'', y:'', m:'', d:''});
const fromE = e => ({ti:e.ti || '', de:e.de || '', y:String(yn(e.y) ?? ''), m:mOk(e.m) ? String(e.m) : '', d:dOk(e.m, e.d) ? String(e.d) : ''});
tl.title = v => { const u = U(v), o = objOf(u.k, u.id); return `${esc(nameOf(o))}’s timeline`; };
function formHtml(v, u, o){
  const f = u.f, birth = f.mode === 'birth', mi = f.m === '' ? -1 : +f.m;
  const days = mi >= 0 ? Array.from({length:N.MONTHS[mi][1]}, (_, i) => i + 1) : [];
  const head = birth ? (tl.has(o) ? 'Birth date' : 'When were they born?') : f.mode === 'edit' ? 'Edit entry' : f.mode === 'draft' ? 'Draft from the player' : 'New entry';
  return `<div class="tl-form${u.err ? ' bad' : ''}"><h4>${head}</h4>
    ${birth ? '' : `<label class="field"><span>Title <small>${f.ti.length}/${TI_MAX}</small></span><input class="inp" id="tlti-${v.id}" data-i="tlF" data-k="ti" value="${esc(f.ti)}" maxlength="${TI_MAX}" autocomplete="off" placeholder="e.g. Joined the City Watch"></label>
    <label class="field"><span>Description <small>${f.de.length}/${DE_MAX}</small></span><textarea class="inp" id="tlde-${v.id}" data-i="tlF" data-k="de" maxlength="${DE_MAX}" rows="3" placeholder="Optional">${esc(f.de)}</textarea></label>`}
    <div class="tl-date">
      <label class="field"><span>Year</span><input class="inp" id="tly-${v.id}" data-i="tlF" data-k="y" value="${esc(f.y)}" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off" placeholder="e.g. 1204"></label>
      <label class="field"><span>Month</span><select class="inp" data-i="tlF" data-k="m"><option value="">No month</option>${N.MONTHS.map((x, i) => `<option value="${i}"${i === mi ? ' selected' : ''}>${esc(x[0])}</option>`).join('')}</select></label>
      <label class="field"><span>Day</span><select class="inp" data-i="tlF" data-k="d"${mi < 0 ? ' disabled' : ''}><option value="">No day</option>${days.map(n => `<option value="${n}"${String(n) === f.d ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
    </div>
    ${u.err ? `<p class="tl-err">${esc(u.err)}</p>` : ''}
    <div class="tl-fbtns"><button type="button" class="btn ghost" data-a="tl" data-v="cancel">Cancel</button><button type="button" class="btn primary" data-a="tl" data-v="save">${IC('check')}${birth ? (tl.has(o) ? 'Save' : 'Start the timeline') : f.mode === 'draft' ? 'Approve' : mineOf(v, u.k, o) ? `Send to ${esc(N.gmName())}` : 'Save'}</button></div></div>`;
}
tl.html = v => {
  const u = U(v), o = objOf(u.k, u.id); if (!o) return '';
  const ed = canEdit(v, u.k), mine = mineOf(v, u.k, o), t = o.tl;
  if (!tl.has(o)) {
    if (!(ed || mine)) return '';
    if (!u.f) u.f = {...blank(), mode:'birth'};
    return formHtml(v, u, o);
  }
  const lvs = zLevels(t);
  if (u.z && (typeof u.z !== 'object' || !lvs.includes(u.z.lv))) u.z = null;
  const z = u.z || null, R = range(t, null);
  /* the levels above where you are (each a button back to it), the next and previous place at this level, and a pick of the places one level down */
  const kids = zKids(z, R, lvs), klv = kids.length ? kids[0].lv : null;
  const pick = kids.length ? `<label class="tl-pick">${IC('search')}<select class="inp" data-i="tlZoom" aria-label="Zoom in on a ${LVN[klv]}"><option value="">Zoom in on a ${LVN[klv]}…</option>${kids.map(k => `<option value="${zKey(k)}">${esc(zLong(k))}</option>`).join('')}</select></label>` : '';
  const crumbs = z ? `<nav class="tl-crumbs" aria-label="Zoom"><button type="button" class="tl-cr" ${zAttr(null)}>${IC('fit')}Whole life</button>${zPath(z, lvs).slice(0, -1).map(p => `<button type="button" class="tl-cr" ${zAttr(p)}>${esc(zName(p))}</button>`).join('')}</nav>` : '';
  const pv = z && zStep(z, -1), nx = z && zStep(z, 1);
  const arrows = z ? `<span class="tl-y"><button type="button" class="ibtn sm" ${zAttr(pv)} aria-label="${esc(zLong(pv))}" title="${esc(zLong(pv))}" ${zHi(pv) <= R.lo ? 'disabled' : ''}>${IC('left')}</button><b>${esc(zLong(z))}</b><button type="button" class="ibtn sm" ${zAttr(nx)} aria-label="${esc(zLong(nx))}" title="${esc(zLong(nx))}" ${zLo(nx) >= R.hi ? 'disabled' : ''}>${IC('right')}</button></span>` : '';
  const nav = `${crumbs}<div class="tl-nav">${pick}${arrows}</div>`;
  const inZ = e => { if (!z) return true; const [a, b] = span(e); return b > zLo(z) && a < zHi(z); };
  const row = (e, ask) => { const age = ageAt(t.b, e);
    const btns = ask ? (ed ? `<button type="button" class="btn sm primary" data-a="tl" data-v="ok" data-id="${esc(e.id)}">${IC('check')}Approve</button><button type="button" class="ibtn sm" data-a="tl" data-v="askEd" data-id="${esc(e.id)}" aria-label="Edit before approving" title="Edit before approving">${IC('pen')}</button><button type="button" class="ibtn sm" data-a="tl" data-v="no" data-id="${esc(e.id)}" aria-label="Turn it down" title="Turn it down">${IC('x')}</button>`
        : mine ? `<button type="button" class="btn sm ghost" data-a="tl" data-v="withdraw" data-id="${esc(e.id)}">Withdraw</button>` : '')
      : ed ? `<button type="button" class="ibtn sm" data-a="tl" data-v="edit" data-id="${esc(e.id)}" aria-label="Edit ${esc(e.ti)}" title="Edit">${IC('pen')}</button><button type="button" class="ibtn sm" data-a="tl" data-v="del" data-id="${esc(e.id)}" aria-label="Delete ${esc(e.ti)}" title="Delete">${IC('trash')}</button>` : '';
    return `<div class="tl-row${ask ? ' ask' : ''}"><i class="tl-k ${span(e)[2]}"></i><span class="tl-rt"><small>${esc(dateTxt(e))}${age != null ? ` · Age ${age}` : ''}${ask ? ` · Waiting for ${esc(isGM(v) ? 'you' : N.gmName())}` : ''}</small><b>${esc(e.ti)}</b>${e.de ? `<span>${esc(e.de)}</span>` : ''}</span>${btns ? `<span class="tl-rb">${btns}</span>` : ''}</div>`; };
  const ev = sorted(t.ev || []).filter(inZ), ask = (ed || mine) ? sorted(t.ask || []).filter(inZ) : [];
  const born = `<div class="tl-row born"><i class="tl-k b">${IC('star')}</i><span class="tl-rt"><small>${esc(dateTxt(t.b))}</small><b>Born</b></span>${ed ? `<span class="tl-rb"><button type="button" class="ibtn sm" data-a="tl" data-v="birth" aria-label="Edit the birth date" title="Edit the birth date">${IC('pen')}</button></span>` : ''}</div>`;
  const list = `${ask.length ? `<h4 class="tl-h">Waiting for approval</h4>${ask.map(e => row(e, true)).join('')}` : ''}
    ${!z || inZ(t.b) ? born : ''}${ev.map(e => row(e)).join('')}${!ev.length && z ? `<p class="muted tl-none">Nothing in ${esc(zLong(z))}.</p>` : ''}`;
  return `<div class="tl-sheet">${nav}${lineHtml(v, t, z)}
    ${u.f ? formHtml(v, u, o) : ((ed || mine) ? `<button type="button" class="btn sm tl-add" data-a="tl" data-v="new">${IC('plus')}${mine ? 'Draft an entry' : 'Add an entry'}</button>` : '')}
    <div class="tl-list">${list}</div></div>`;
};
tl.foot = v => `<button type="button" class="btn primary lg" data-a="closeSheet">${IC('check')}Done</button>`;

/* ---------- actions ---------- */
const nid = () => 'tl' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
/* checks the form; returns the entry or puts the problem in u.err */
function readForm(u, birth){
  const f = u.f, y = yn(f.y), m = f.m === '' ? null : +f.m, d = f.d === '' ? null : +f.d;
  if (!birth && !f.ti.trim()) return u.err = 'Give it a title.', null;
  if (y == null || !/^-?\d+$/.test(String(f.y).trim()) || y < 0) return u.err = 'Write the year as a number.', null;
  const e = {y}; if (mOk(m)) { e.m = m; if (dOk(m, d)) e.d = d; }
  if (!birth) { e.ti = f.ti.trim().slice(0, TI_MAX); const de = f.de.trim().slice(0, DE_MAX); if (de) e.de = de; }
  return e;
}
const tellPlayer = (o, text) => { if (o && o.player && N.dmOn && N.dmOn(o.player)) N.sys(text, 'dm-' + o.player); };
tl.act = (v, el) => {
  const c = el.dataset.v, u = U(v), id = el.dataset.id;
  if (c === 'open') { v.ui.pop = null; v.ui.tl = {k:el.dataset.k, id, z:null, f:null}; v.ui.sheet = 'tline'; N.render(v); return; }
  const o = objOf(u.k, u.id); if (!o) return;
  const ed = canEdit(v, u.k), mine = mineOf(v, u.k, o), t = o.tl;
  switch (c) {
    case 'zoom': u.z = zParse(el.dataset.z); break;
    case 'cancel': u.f = null; u.err = ''; if (!tl.has(o)) { v.ui.sheet = null; } break;
    case 'new': if (ed || mine) { const z = u.z, zy = z && (z.lv === 'y' || z.lv === 's' || z.lv === 'm');
      u.f = {...blank(), mode:'new', y:zy ? String(zYear(z)) : '', m:z && z.lv === 'm' ? String(z.n % 12) : ''}; u.err = ''; setTimeout(() => v.root.querySelector(`#tlti-${v.id}`)?.focus(), 30); } break;
    case 'birth': if (ed) { u.f = {...fromE(t.b), mode:'birth'}; u.err = ''; } break;
    case 'edit': if (ed) { const e = (t.ev || []).find(x => x.id === id); if (e) { u.f = {...fromE(e), mode:'edit', id}; u.err = ''; } } break;
    case 'askEd': if (ed) { const e = (t.ask || []).find(x => x.id === id); if (e) { u.f = {...fromE(e), mode:'draft', id}; u.err = ''; } } break;
    case 'del': if (ed) { const L = t.ev || [], i = L.findIndex(x => x.id === id); if (i < 0) break; const [x] = L.splice(i, 1);
      N.toast(v, 'Entry deleted.', () => { (t.ev = t.ev || []).splice(i, 0, x); N.renderAll(); }); N.renderAll(); return; }
    case 'withdraw': if (mine) { t.ask = (t.ask || []).filter(x => x.id !== id); if (!t.ask.length) delete t.ask; N.toast(v, 'Draft withdrawn.'); N.renderAll(); return; } break;
    case 'ok': case 'no': if (ed) { const L = t.ask || [], i = L.findIndex(x => x.id === id); if (i < 0) break; const [x] = L.splice(i, 1); if (!L.length) delete t.ask;
      if (c === 'ok') { const {t:_, n:__, ...e} = x; (t.ev = t.ev || []).push(e); tellPlayer(o, `${N.gmName()} added “${e.ti}” to ${nameOf(o)}’s timeline.`); N.toast(v, 'Added to the timeline.'); }
      else { tellPlayer(o, `${N.gmName()} didn’t add “${x.ti}” to ${nameOf(o)}’s timeline.`); N.toast(v, 'Turned down.'); }
      N.renderAll(); return; } break;
    case 'save': {
      const f = u.f; if (!f) break; const birth = f.mode === 'birth', e = readForm(u, birth); if (!e) break;
      u.err = '';
      if (birth) { if (!(ed || (mine && !tl.has(o)))) break;
        if (!o.tl) o.tl = {b:e, ev:[]}; else o.tl.b = e;
        u.f = null; N.toast(v, 'Saved.'); N.renderAll(); return; }
      if (f.mode === 'edit' && ed) { const x = (t.ev || []).find(y => y.id === f.id); if (x) { for (const k of ['m', 'd', 'de']) delete x[k]; Object.assign(x, e); } }
      else if (f.mode === 'draft' && ed) { t.ask = (t.ask || []).filter(y => y.id !== f.id); if (!t.ask.length) delete t.ask;
        (t.ev = t.ev || []).push({id:f.id, ...e}); tellPlayer(o, `${N.gmName()} added “${e.ti}” to ${nameOf(o)}’s timeline.`); }
      else if (ed) (t.ev = t.ev || []).push({id:nid(), ...e});
      else if (mine) { (t.ask = t.ask || []).push({id:nid(), ...e, t:N.now()}); N.toast(v, `Sent to ${N.gmName()} for approval.`); }
      else break;
      u.f = null; N.renderAll(); return; }
  }
  N.render(v);
};
tl.input = (v, el) => { const u = U(v); if (!u.f) return; const k = el.dataset.k, val = el.value;
  if (k === 'ti') u.f.ti = val.slice(0, TI_MAX); else if (k === 'de') u.f.de = val.slice(0, DE_MAX); else if (k === 'y') u.f.y = val.replace(/[^\d]/g, '').slice(0, 6);
  else if (k === 'm') { u.f.m = val; if (val === '' || (u.f.d && +u.f.d > N.MONTHS[+val][1])) u.f.d = ''; } else if (k === 'd') u.f.d = val;
  /* the letter counts follow the typing without a redraw (which would move the caret) */
  const lab = el.closest('.field')?.querySelector('small'); if (lab && (k === 'ti' || k === 'de')) lab.textContent = `${val.length}/${k === 'ti' ? TI_MAX : DE_MAX}`; };
tl.change = (v, el, i) => { const u = U(v);
  if (i === 'tlZoom') { if (el.value !== '') u.z = zParse(el.value); N.render(v); return; }
  if (el.dataset.k === 'm' || el.dataset.k === 'd') { tl.input(v, el); N.render(v); } };

/* ---------- the GM hears about drafts: a note in GM notes, once per draft ---------- */
tl.notes = () => { const g = G(); if (g.role !== 'gm') return; let any = false;
  for (const c of Object.values(g.chars || {})) for (const x of (c.tl && c.tl.ask) || []) { if (x.n) continue;
    N.sys(`${nameOf(c)} drafted a timeline entry: “${x.ti}” (${dateTxt(x)}). Open their card > Timeline to approve it.`, 'gm'); x.n = 1; any = true; }
  if (any) N.renderAll(); };

/* ---------- reading an entry: hover with a mouse, press and hold on a phone ---------- */
let HOLD = null, HX = 0, HY = 0;
const shut = keep => { for (const e of document.querySelectorAll('.tl-it.show')) if (e !== keep) e.classList.remove('show'); };
document.addEventListener('pointerdown', ev => {
  const it = ev.target.closest && ev.target.closest('.tl-line:not(.mini) [data-tlp]'); shut(it);
  if (!it || ev.pointerType === 'mouse') return;
  HX = ev.clientX; HY = ev.clientY; clearTimeout(HOLD); HOLD = setTimeout(() => { it.classList.add('show'); HOLD = null; }, 320);
}, true);
document.addEventListener('pointermove', ev => { if (HOLD && Math.hypot(ev.clientX - HX, ev.clientY - HY) > 10) { clearTimeout(HOLD); HOLD = null; } }, true);
for (const t of ['pointerup', 'pointercancel']) document.addEventListener(t, () => { clearTimeout(HOLD); HOLD = null; }, true);
document.addEventListener('contextmenu', ev => { if (ev.target.closest && ev.target.closest('[data-tlp]')) ev.preventDefault(); }, true);
document.addEventListener('focusin', ev => { const it = ev.target.closest && ev.target.closest('.tl-line:not(.mini) [data-tlp]'); shut(it); if (it) it.classList.add('show'); });
})();
