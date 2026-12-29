/* =====================================================================
   NORNE — Office Hours (Jake, 2026-12-29)
   The GM's real-life hours for the chats: a day (or a day that repeats), a time window, and roughly how often he answers
   in it. The button sits at the top of every chat for the GM. Players get the same button there once any hours are set:
   it lists the windows, in their own time zone, with the one going on now marked.

   G.ofh = [{id, d:'YYYY-MM-DD', a:'HH:MM', b:'HH:MM', f:<how often key>, rep:'none'|'day'|'weekdays'|'week'|'2week',
             end:'YYYY-MM-DD'|'', tz:<the GM's time zone>}]  in game/meta unit 'ofh' (everyone reads it, only the GM writes).
   Times are the GM's wall clock in his time zone (tz). A window whose end is earlier than its start runs past midnight.
   ===================================================================== */
(function(){
const N = window.N, {esc, IC} = N;
const oh = N.oh = {};
const G = () => N.G, isGM = v => v.role === 'gm';
oh.FREQ = [['5', 'Every few minutes'], ['15', 'About every 15 minutes'], ['30', 'About every 30 minutes'], ['60', 'About once an hour'], ['120', 'Every couple of hours'], ['few', 'A few times in the window']];
oh.REP = [['none', 'Just this day'], ['week', 'Every week'], ['2week', 'Every other week'], ['weekdays', 'Every weekday (Mon–Fri)'], ['day', 'Every day']];
const DAY = 86400000;
const myTz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch(e) { return 'UTC'; } };

/* ---------- real dates and time zones ---------- */
const ymd = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? [+m[1], +m[2] - 1, +m[3]] : null; };
const dstr = (y, m, d) => { const t = new Date(Date.UTC(y, m, d)); return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`; };
const addDays = (s, n) => { const [y, m, d] = ymd(s); return dstr(y, m, d + n); };
const wdOf = s => { const [y, m, d] = ymd(s); return new Date(Date.UTC(y, m, d)).getUTCDay(); };
const hm = s => { const m = /^(\d{1,2}):(\d{2})$/.exec(s || ''); return m ? [+m[1], +m[2]] : null; };
/* how far tz is ahead of UTC at instant t, in ms */
const offAt = (t, tz) => { try {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {timeZone:tz, hourCycle:'h23', year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', second:'2-digit'}).formatToParts(new Date(t)).map(x => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second) - Math.floor(t / 1000) * 1000; } catch(e) { return 0; } };
/* the instant of a wall-clock time on a date in tz */
const at = (s, time, tz) => { const [y, m, d] = ymd(s), [h, mi] = hm(time), w = Date.UTC(y, m, d, h, mi);
  let t = w - offAt(w, tz); const o2 = offAt(t, tz); if (w - o2 !== t) t = w - o2; return t; };
oh.at = at;

/* ---------- windows ---------- */
const okW = w => w && ymd(w.d) && hm(w.a) && hm(w.b);
const occOn = (w, s) => { const tz = w.tz || 'UTC', a = at(s, w.a, tz), over = hm(w.b)[0] * 60 + hm(w.b)[1] <= hm(w.a)[0] * 60 + hm(w.a)[1];
  return {s, a, b:at(over ? addDays(s, 1) : s, w.b, tz)}; };
/* the next times a window is on (or on now), from time t: up to n of them */
oh.next = (w, t, n = 1) => {
  if (!okW(w)) return []; const out = [], rep = w.rep || 'none';
  const step = rep === 'week' ? 7 : rep === '2week' ? 14 : 1;
  let s = w.d;
  /* repeating windows jump close to now first, so a window set long ago doesn't walk every day since */
  if (rep !== 'none') { const [y, m, d] = ymd(w.d), back = Math.floor((t - Date.UTC(y, m, d)) / DAY) - 2; if (back > step) s = addDays(s, Math.floor(back / step) * step); }
  for (let i = 0; i < 800 && out.length < n; i++) {
    if (w.end && rep !== 'none' && s > w.end) break;
    if (rep !== 'weekdays' || (wdOf(s) > 0 && wdOf(s) < 6)) { const o = occOn(w, s); if (o.b > t) out.push(o); }
    if (rep === 'none') break; s = addDays(s, step); }
  return out; };
/* the windows still to come (or on now), soonest first */
oh.live = (t = Date.now()) => (G().ofh || []).map(w => ({w, n:oh.next(w, t, 1)[0]})).filter(x => x.n).sort((x, y) => x.n.a - y.n.a);
oh.onNow = (t = Date.now()) => oh.live(t).find(x => x.n.a <= t && x.n.b > t);

/* ---------- words ---------- */
const WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const fmt = (t, o) => { try { return new Date(t).toLocaleString(undefined, o); } catch(e) { return new Date(t).toString(); } };
const tm = t => fmt(t, {hour:'numeric', minute:'2-digit'});
const dayLbl = (t, now) => { const a = new Date(t), b = new Date(now), same = (x, y) => x.toDateString() === y.toDateString();
  if (same(a, b)) return 'Today'; if (same(a, new Date(now + DAY))) return 'Tomorrow';
  return fmt(t, {weekday:'short', month:'short', day:'numeric', ...(a.getFullYear() !== b.getFullYear() ? {year:'numeric'} : {})}); };
/* how a window repeats, by the GM's own day of the week */
const repTxt = w => { const r = w.rep || 'none', wd = WD[wdOf(w.d)];
  const until = w.end && r !== 'none' ? ` until ${fmt(Date.UTC(...ymd(w.end), 12), {month:'short', day:'numeric', timeZone:'UTC'})}` : '';
  return (r === 'week' ? `Every ${wd}` : r === '2week' ? `Every other ${wd}` : r === 'weekdays' ? 'Every weekday' : r === 'day' ? 'Every day' : '') + until; };
const freqTxt = f => (oh.FREQ.find(x => x[0] === f) || oh.FREQ[1])[1];
oh.repTxt = repTxt; oh.freqTxt = freqTxt;

/* ---------- the chat's button ---------- */
oh.has = () => oh.live().length > 0;
oh.topBtn = (v, big) => {
  if (!isGM(v) && !oh.has()) return '';
  const on = !!oh.onNow(), lab = on ? 'Office Hours · on now' : 'Office Hours';
  return big && isGM(v) ? `<button type="button" class="btn sm ohbtn${on ? ' live' : ''}" data-a="oh" data-v="open" style="--h:36px" title="${lab}">${IC('clock')}Office Hours${on ? '<i class="ohdot"></i>' : ''}</button>`
    : `<button type="button" class="ibtn ohbtn${on ? ' live' : ''}" data-a="oh" data-v="open" aria-label="${lab}" title="${lab}">${IC('clock')}${on ? '<i class="ohdot"></i>' : ''}</button>`;
};

/* ---------- the sheet ---------- */
const U = v => v.ui.oh || (v.ui.oh = {});
const today = () => { const n = new Date(); return dstr(n.getFullYear(), n.getMonth(), n.getDate()); };
oh.title = () => 'Office Hours';
function formHtml(v, f, err){
  const opt = (L, cur) => L.map(([k, l]) => `<option value="${k}"${k === cur ? ' selected' : ''}>${esc(l)}</option>`).join('');
  return `<div class="oh-form${err ? ' bad' : ''}"><h4>${f.id ? 'Edit window' : 'New window'}</h4>
    <div class="oh-grid">
      <label class="field oh-d"><span>Day</span><input class="inp" type="date" id="ohd-${v.id}" data-i="ohF" data-k="d" value="${esc(f.d)}"></label>
      <label class="field"><span>From</span><input class="inp" type="time" data-i="ohF" data-k="a" value="${esc(f.a)}"></label>
      <label class="field"><span>To</span><input class="inp" type="time" data-i="ohF" data-k="b" value="${esc(f.b)}"></label>
    </div>
    <label class="field"><span>You answer</span><select class="inp" data-i="ohF" data-k="f">${opt(oh.FREQ, f.f)}</select></label>
    <div class="oh-grid r2">
      <label class="field"><span>Repeats</span><select class="inp" data-i="ohF" data-k="rep">${opt(oh.REP, f.rep)}</select></label>
      ${f.rep !== 'none' ? `<label class="field"><span>Until <small>optional</small></span><input class="inp" type="date" data-i="ohF" data-k="end" value="${esc(f.end || '')}" min="${esc(f.d)}"></label>` : ''}
    </div>
    ${err ? `<p class="tl-err">${esc(err)}</p>` : ''}
    <div class="tl-fbtns"><button type="button" class="btn ghost" data-a="oh" data-v="cancel">Cancel</button><button type="button" class="btn primary" data-a="oh" data-v="save">${IC('check')}Save</button></div></div>`;
}
oh.html = v => {
  const u = U(v), gm = isGM(v), now = Date.now(), L = oh.live(now);
  const card = ({w, n}) => { const on = n.a <= now && n.b > now, more = oh.next(w, n.b, 3), r = repTxt(w);
    return `<div class="oh-w${on ? ' live' : ''}"><div class="oh-wt">
        ${on ? `<span class="oh-now"><i class="ohdot"></i>On now · until ${esc(tm(n.b))}</span>` : `<small>${esc(dayLbl(n.a, now))}</small>`}
        <b>${esc(tm(n.a))} – ${esc(tm(n.b))}</b>
        <span>${esc(freqTxt(w.f))}</span>
        ${r ? `<small class="oh-rep">${IC('undo')}${esc(r)}${more.length ? ` · next ${more.map(o => esc(dayLbl(o.a, now))).join(', ')}` : ''}</small>` : ''}
      </div>${gm ? `<span class="tl-rb"><button type="button" class="ibtn sm" data-a="oh" data-v="edit" data-id="${esc(w.id)}" aria-label="Edit this window" title="Edit">${IC('pen')}</button><button type="button" class="ibtn sm" data-a="oh" data-v="del" data-id="${esc(w.id)}" aria-label="Delete this window" title="Delete">${IC('trash')}</button></span>` : ''}</div>`; };
  const tzNote = gm ? '' : (() => { const ws = (G().ofh || []).map(w => w.tz).filter(Boolean); return ws.length && ws.some(z => z !== myTz()) ? `<p class="muted oh-tz">Times are in your time zone.</p>` : ''; })();
  return `<div class="oh-sheet">
    ${u.f ? formHtml(v, u.f, u.err) : gm ? `<button type="button" class="btn sm tl-add" data-a="oh" data-v="new">${IC('plus')}Add a window</button>` : ''}
    ${L.length ? `<div class="oh-list">${L.map(card).join('')}</div>${tzNote}` : u.f ? '' : `<p class="muted tl-none">${gm ? 'No Office Hours set.' : 'No Office Hours right now.'}</p>`}</div>`;
};
oh.foot = () => `<button type="button" class="btn primary lg" data-a="closeSheet">${IC('check')}Done</button>`;

oh.act = (v, el) => {
  const c = el.dataset.v, u = U(v), g = G(), id = el.dataset.id;
  if (c === 'open') { v.ui.pop = null; v.ui.oh = {}; v.ui.sheet = 'ofh';
    /* the GM's device drops windows that are over for good */
    if (isGM(v) && g.ofh && g.ofh.length) { const keep = g.ofh.filter(w => oh.next(w, Date.now(), 1).length); if (keep.length !== g.ofh.length) { g.ofh = keep; N.renderAll(); return; } }
    N.render(v); return; }
  if (!isGM(v)) return;
  const L = g.ofh || (g.ofh = []);
  switch (c) {
    case 'new': u.f = {d:today(), a:'18:00', b:'21:00', f:'15', rep:'none', end:''}; u.err = ''; break;
    case 'edit': { const w = L.find(x => x.id === id); if (w) { u.f = {id:w.id, d:w.d, a:w.a, b:w.b, f:w.f || '15', rep:w.rep || 'none', end:w.end || ''}; u.err = ''; } break; }
    case 'cancel': u.f = null; u.err = ''; break;
    case 'del': { const i = L.findIndex(x => x.id === id); if (i < 0) break; const [x] = L.splice(i, 1);
      N.toast(v, 'Window deleted.', () => { (g.ofh = g.ofh || []).splice(i, 0, x); N.renderAll(); }); N.renderAll(); return; }
    case 'save': { const f = u.f; if (!f) break;
      if (!ymd(f.d)) { u.err = 'Pick a day.'; break; } if (!hm(f.a) || !hm(f.b)) { u.err = 'Pick when it starts and ends.'; break; }
      if (f.a === f.b) { u.err = 'The window needs to end at another time than it starts.'; break; }
      if (f.rep !== 'none' && f.end && f.end < f.d) { u.err = 'Until is before the first day.'; break; }
      const w = {id:f.id || 'oh' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), d:f.d, a:f.a, b:f.b, f:f.f, rep:f.rep, end:f.rep !== 'none' ? f.end || '' : '', tz:myTz()};
      if (!oh.next(w, Date.now(), 1).length) { u.err = 'That window is already over.'; break; }
      const i = L.findIndex(x => x.id === w.id); if (i >= 0) L[i] = w; else L.push(w);
      u.f = null; u.err = ''; N.toast(v, 'Office Hours saved.'); N.renderAll(); return; }
  }
  N.render(v);
};
oh.input = (v, el) => { const u = U(v); if (u.f) u.f[el.dataset.k] = el.value; };
oh.change = (v, el) => { const u = U(v); if (!u.f) return; u.f[el.dataset.k] = el.value; if (el.dataset.k === 'rep' || el.dataset.k === 'd') N.render(v); };

/* the button's "on now" dot follows the clock: redraw when a window opens or closes */
let LAST = null;
setInterval(() => { if (!N.G || !N.renderAll) return; const k = (oh.onNow() || {}).w?.id || '' ; const k2 = k + '|' + oh.live().length; if (LAST !== null && k2 !== LAST) N.renderAll(); LAST = k2; }, 30000);
})();
