/* =====================================================================
   NORNE — dramatic narration (Jake, 2026-12-05)
   GM tools > Dramatic narration. The GM picks one of the Minstrel songs and writes lines (two or more; a line can be a
   sentence or whole paragraphs), each pegged to a moment of the song. It goes into a chat as one card: the lines are
   veiled, and tapping them does nothing. Each person presses Play on their own device: the song starts from the top and
   every line unveils at its moment. After the last line the song plays out, and then the Minstrel music stops for that
   person (js/music.js: mu.hush) until the GM plays something new for them. One person playing it plays nothing for anyone
   else: nothing is saved but a mark on this device that they heard it all.

   The message: {kind:'dram', ch, by:'gm', text:'Dramatic narration', dram:{song, name, n, type, dur, lines:[{t:ms, x:text}]}}
   Veiled lines are not in the page at all (only bars of about their length), so nothing can be read before its moment.
   ===================================================================== */
(function(){
const N = window.N, {esc, IC} = N;
const dn = N.dn = {};
const G = () => N.G, isGM = v => v.role === 'gm';
const ls = {get(k){ try { return localStorage.getItem(k); } catch(e) { return null; } },
  set(k, x){ try { x == null ? localStorage.removeItem(k) : localStorage.setItem(k, x); } catch(e) {} }};
const mmss = ms => { ms = Math.max(0, ms || 0); const s = ms / 1000, m = Math.floor(s / 60), r = s - m * 60; return m + ':' + (r < 10 ? '0' : '') + r.toFixed(1).replace(/\.0$/, ''); };
/* "1:23", "1:23.5", "83" or "83.5" -> ms; anything else -> null */
const parseT = x => { x = String(x ?? '').trim().replace(',', '.'); if (!x) return null; let m = x.match(/^(\d+):(\d{1,2}(?:\.\d+)?)$/);
  if (m) return Math.round((+m[1] * 60 + +m[2]) * 1000); m = x.match(/^\d+(?:\.\d+)?$/); return m ? Math.round(+x * 1000) : null; };
dn.parseT = parseT; dn.mmss = mmss;

/* ---------- on this device: which narrations were heard to the end ---------- */
const DONE = new Set((ls.get('norne-dram-done') || '').split(',').filter(Boolean));
const markDone = id => { if (id === 'pv') return; DONE.add(id); ls.set('norne-dram-done', [...DONE].slice(-200).join(',')); };

/* ---------- the player: one narration at a time ---------- */
const A = new Audio(); A.preload = 'auto';
/* P: the narration playing {id, d (the dram), shown: lines unveiled, st: 'load'|'play'} */
let P = null, TICK = null, RAF = 0;
const linesOf = d => (d.lines || []).slice().sort((a, b) => a.t - b.t);
const shownAt = (d, ms) => linesOf(d).filter(l => l.t <= ms).length;
function stop(done){
  const was = P; P = null; clearInterval(TICK); TICK = null; cancelAnimationFrame(RAF); RAF = 0;
  try { A.pause(); } catch(e) {}
  /* marked heard before the music's redraw of the page, which would otherwise draw the card veiled for a moment, shrink the chat and pull it up */
  if (was && done) markDone(was.id);
  if (N.mu) { N.mu.quiet(false); if (done && was && was.id !== 'pv') N.mu.hush(true); }
  if (was) redraw(was.id);
}
async function play(id, d, v){
  if (P) stop(false);
  P = {id, d, shown:0, st:'load'}; redraw(id);
  if (N.mu) N.mu.quiet(true);
  try {
    const u = N.mu ? await N.mu.blob(d.song, {n:d.n, type:d.type, dur:d.dur}) : null;
    if (!P || P.id !== id) return;
    if (!u) throw new Error('no song');
    A.src = u; A.currentTime = 0;
    await A.play();
    P.st = 'play'; redraw(id);
    TICK = setInterval(tick, 120); RAF = requestAnimationFrame(write);
  } catch(e) {
    console.warn('dramatic narration', e);
    if (P && P.id === id) { P = null; if (N.mu) N.mu.quiet(false); redraw(id); }
    if (v && N.toast) N.toast(v, 'The song for this narration didn’t load. Try again in a moment.');
  }
}
function tick(){
  if (!P || P.st !== 'play') return;
  const n = shownAt(P.d, A.currentTime * 1000);
  if (n !== P.shown) { const grew = n > P.shown; P.shown = n; redraw(P.id, grew); }
  else bar(P.id);
}
/* ---------- each line writes itself out, letter by letter ----------
   Jack 2026-12-05: a line that comes in is written out as it plays, paced so it is finished just before the GM's next line is
   due (the gap Jake set), never slower than about a word a second. The last line writes at an easy reading pace, inside what
   is left of the song. Letters not written yet already hold their place (they are see-through), so the card is its full height
   at once and nothing below it moves while the words come.
   Jack 2026-12-06: word by word looked choppy ("WORD WORD WORD"). Now the writing is a flowing edge: letters fade in one after
   another over a soft trail of several letters (fresh ink gold, settling to the text colour), moved every frame from a smooth
   clock (iPhone Safari only updates the song's time about four times a second, which made the steps). */
const SLOW = 150, READ = 60, TRAIL = 7;   /* ms per letter at most / for the last line; letters in the fading edge */
const songMs = d => (A.duration && isFinite(A.duration) ? A.duration * 1000 : d.dur) || 0;
/* the letters of a line's markup wrapped one by one (entities and emoji pictures count as one), the first k of them written */
const WC = new Map();
function inked(html, k){
  let n = 0;
  const c = x => `<span class="c${n++ < k ? ' on' : ''}">${x}</span>`;
  /* each word stays one unit for line wrapping */
  const h = html.split(/(<[^>]*>)/).map(x => {
    if (!x) return x;
    if (x[0] === '<') return /^<img\b/i.test(x) ? c(x) : x;
    return x.replace(/\S+/g, w => `<span class="w">${w.replace(/&#?\w+;|[\s\S]/gu, c)}</span>`);
  }).join('');
  return {h, n};
}
const lettersIn = x => { if (!WC.has(x)) WC.set(x, inked(words(x), 0).n); return WC.get(x); };
/* how far line i's writing edge is at song time ms (in letters, with a fraction) */
function edgeAt(d, i, ms){
  const L = linesOf(d), l = L[i], n = lettersIn(l.x); if (!n) return 0;
  const nx = L[i + 1], room = nx ? (nx.t - l.t) * 0.9 : Math.max(0, songMs(d) - l.t) * 0.9;
  const per = Math.max(1, Math.min(nx ? SLOW : READ, room / (n + TRAIL)));
  return Math.max(0, (ms - l.t) / per);
}
/* the song's time, smoothed between the audio's own (coarse) updates */
let CK = null, LAST = 0;
function now(){
  const t = A.currentTime * 1000, p = performance.now();
  if (!CK || t !== CK.t) CK = {t, p};
  const est = A.paused ? t : CK.t + Math.min(400, p - CK.p);
  /* never steps back a little when the audio's own time catches up */
  LAST = est < LAST && LAST - est < 400 ? LAST : est;
  return LAST;
}
/* every frame while it plays: the writing edge moves on */
function write(){
  RAF = 0; if (!P || P.st !== 'play') return;
  RAF = requestAnimationFrame(write);
  const i = P.shown - 1; if (i < 0) return;
  const e = edgeAt(P.d, i, now());
  document.querySelectorAll(`[data-dn="${CSS.escape(P.id)}"]`).forEach(card => {
    const ln = card.querySelector('.dn-ln.writing'); if (!ln) return;
    const cs = ln.querySelectorAll('.c'); let last = null;
    const to = Math.min(cs.length, Math.ceil(e) + 1), from = Math.min(to, Math.max(0, Math.floor(e) - TRAIL - 2));
    for (let j = ln._done || 0; j < from; j++) { cs[j].classList.add('on'); cs[j].classList.remove('ink'); cs[j].style.opacity = ''; }
    ln._done = Math.max(ln._done || 0, from);
    for (let j = from; j < to; j++) {
      const o = Math.max(0, Math.min(1, (e - j) / TRAIL)), el = cs[j];
      if (o >= 1) { if (!el.classList.contains('on')) { el.classList.add('on'); el.classList.remove('ink'); el.style.opacity = ''; } }
      else { el.classList.remove('on'); el.classList.add('ink'); el.style.opacity = o.toFixed(3); }
      if (o > 0) last = el;
    }
    if (last && last !== ln._last) { ln._last = last; const sc = scroller(card); if (sc) follow(card, sc, last); }
  });
}
A.addEventListener('ended', () => { if (P) { P.shown = linesOf(P.d).length; stop(true); } });
/* put away (another app, locked phone): it stops, like the music */
document.addEventListener('visibilitychange', () => { if (document.hidden && P) stop(false); });

/* redraw only the narration's own card(s), so the chat around it stays still.
   Jack 2026-12-05 (iPhone): the chat jumped each time a line unveiled and he had to scroll back down to read it. Each line's
   words stand much taller than its bars, so the card grew past the bottom of the screen, and swapping the whole card could
   move the list. Now the card is changed in place, the list's scroll is held exactly where it was across the swap, and then, if the card is on screen, the list glides
   just far enough that the line that came in can be read (never so far that its first words go off the top). */
const scroller = el => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
  const o = getComputedStyle(p).overflowY; if (/(auto|scroll)/.test(o) && p.scrollHeight > p.clientHeight) return p; } return null; };
function follow(card, sc, ln){
  ln = ln || [...card.querySelectorAll('.dn-ln.shown')].pop(); if (!ln) return;
  const b = sc.getBoundingClientRect(), c = card.getBoundingClientRect();
  if (c.bottom < b.top || c.top > b.bottom) return;   /* the reader is elsewhere in the chat: leave them there */
  /* the composer or a tab bar can sit over the list's bottom edge */
  const pad = 20, r = ln.getBoundingClientRect(), d = Math.min(r.bottom - (b.bottom - pad), r.top - (b.top + pad));
  if (d <= 1) return;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  try { sc.scrollBy({top:d, behavior:calm ? 'auto' : 'smooth'}); } catch(e) { sc.scrollTop += d; }
}
function redraw(id, grew){
  document.querySelectorAll(`[data-dn="${CSS.escape(id)}"]`).forEach(el => {
    const d = id === 'pv' ? pvDram() : (G().msgs.find(m => m.id === id) || {}).dram; if (!d) return;
    const sc = scroller(el), top = sc ? sc.scrollTop : 0;
    const t = document.createElement('div'); t.innerHTML = cardHtml(id, d, el.dataset.gm === '1');
    /* the card is changed in place, not swapped for a new one: on iPhone a finger scrolling the chat over the card would lose
       its grip (and the scroll stop dead) if the element under it left the page */
    let nu = t.firstElementChild;
    if (N.morphEl) N.morphEl(el, nu), nu = el; else el.replaceWith(nu);
    if (!sc) return;
    if (Math.abs(sc.scrollTop - top) > 0.5) sc.scrollTop = top;
    if (grew) follow(nu, sc);
  });
}
function bar(id){
  if (!P || P.id !== id) return;
  const len = (A.duration && isFinite(A.duration) ? A.duration * 1000 : P.d.dur) || 1, pc = Math.min(100, A.currentTime * 1000 / len * 100);
  document.querySelectorAll(`[data-dn="${CSS.escape(id)}"] .dn-prog i`).forEach(i => { i.style.width = pc + '%'; });
}

/* ---------- the card in the chat (and in the GM's preview) ---------- */
/* a veiled line: bars about as long as its words, never the words themselves */
const veil = x => { const n = Math.max(1, Math.min(14, Math.ceil(String(x || '').length / 46))), w = String(x || '').length;
  return Array.from({length:n}, (_, i) => `<i style="width:${i === n - 1 && n > 1 ? Math.max(25, Math.round((w % 46 || 46) / 46 * 100)) : n === 1 ? Math.max(25, Math.min(100, Math.round(w / 46 * 100))) : 100}%"></i>`).join(''); };
const words = x => String(x || '').split(/\n{2,}/).map(p => `<p>${N.emoText ? N.emoText(N.marks(esc(p))) : esc(p)}</p>`).join('').replace(/\n/g, '<br>');
function cardHtml(id, d, gm){
  const L = linesOf(d), live = P && P.id === id, done = !live && DONE.has(id);
  const shown = live ? P.shown : done ? L.length : 0, loading = live && P.st === 'load';
  const btn = live ? `<button type="button" class="dn-play on" data-a="dn" data-v="stop" data-id="${esc(id)}" aria-label="Stop the narration">${IC(loading ? 'clock' : 'mstop')}</button>`
    : `<button type="button" class="dn-play" data-a="dn" data-v="play" data-id="${esc(id)}" aria-label="${done ? 'Play the narration again' : 'Play the narration'}">${IC('play')}</button>`;
  const sub = loading ? 'Getting the song ready…' : live ? (P.shown >= L.length ? 'The song plays out…' : 'Listen…') : done ? 'Heard to the end · press play to hear it again' : 'Press play. The words come with the music.';
  return `<div class="dnm${live ? ' live' : ''}${done ? ' done' : ''}" data-dn="${esc(id)}"${gm ? ' data-gm="1"' : ''}>
    <div class="dn-h">${btn}<span class="dn-t"><span class="eyebrow">${IC('music')}Dramatic narration</span><b>${esc(d.name || 'A song')}</b><small>${sub}</small></span></div>
    ${live || done ? `<span class="dn-prog"><i style="width:${done ? 100 : 0}%"></i></span>` : ''}
    <div class="dn-lines">${L.map((l, i) => i >= shown ? `<div class="dn-ln veil" aria-label="Hidden until the music reaches it">${veil(l.x)}</div>`
      /* the newest line, while it plays, is written out as it goes */
      : live && !loading && i === shown - 1 ? `<div class="dn-ln shown writing">${inked(words(l.x), Math.floor(edgeAt(d, i, A.currentTime * 1000)) - TRAIL).h}</div>`
      : `<div class="dn-ln shown">${words(l.x)}</div>`).join('')}</div>
  </div>`;
}
dn.card = (v, m) => m.dram ? cardHtml(m.id, m.dram, isGM(v)) : '';

/* ---------- the GM's tool (sheet 'dram') ---------- */
/* ui.dn = {ch, song, lines:[{t:'0:00', x:''}], pv} ; the GM listens to the song here with E (his own, not the narration's player) */
const E = new Audio(); E.preload = 'auto';
let EID = null, ETICK = null;
const ed = v => v.ui.dn || (v.ui.dn = {ch:null, song:'', lines:[{t:'0:00', x:''}, {t:'', x:''}], pv:false});
const chats = () => N.channelsFor('gm').filter(c => c !== 'gm');
const chOf = (v, u) => { const l = chats(); return l.includes(u.ch) ? u.ch : l.includes(v.ui.ch) && v.ui.ch !== 'table' ? v.ui.ch : l.find(c => c.startsWith('grp-')) || l[0]; };
const songs = () => { const lib = N.mu ? N.mu.lib() : {dirs:[], songs:[]}; return [...lib.dirs, {id:'', name:'No folder'}].map(x => [x, N.mu.inDir(x.id)]).filter(([, l]) => l.length); };
let PV = null;
const pvDram = () => PV;
function draft(v){
  const u = ed(v), s = N.mu && N.mu.song(u.song);
  return s ? {song:s.id, name:s.name, n:s.n, type:s.type || 'audio/mpeg', dur:s.dur, lines:u.lines.map(l => ({t:parseT(l.t), x:String(l.x || '').trim()})).filter(l => l.x && l.t != null)} : null;
}
/* what's still missing before it can go out */
function problems(v){
  const u = ed(v), s = N.mu && N.mu.song(u.song), out = [];
  if (!s) out.push('Pick a song.');
  const full = u.lines.filter(l => String(l.x || '').trim());
  if (full.length < 2) out.push('Write at least two lines.');
  u.lines.forEach((l, i) => { if (!String(l.x || '').trim()) return; const t = parseT(l.t);
    if (t == null) out.push(`Line ${i + 1} needs a time in the song (like 0:42).`);
    else if (s && s.dur && t > s.dur) out.push(`Line ${i + 1} comes at ${mmss(t)}, after the song ends (${mmss(s.dur)}).`); });
  return out;
}
function edTick(){
  const at = E.currentTime * 1000;
  document.querySelectorAll('.dn-ed-now b').forEach(b => { b.textContent = mmss(at); });
  document.querySelectorAll('.dn-ed-seek').forEach(r => { if (document.activeElement !== r) r.value = Math.round(at / 100) / 10; });
}
function edStop(){ E.pause(); clearInterval(ETICK); ETICK = null; if (N.mu) N.mu.quiet(!!P); }
async function edPlay(v){
  const u = ed(v), s = N.mu && N.mu.song(u.song); if (!s) return;
  if (P) stop(false);
  try {
    const url = await N.mu.blob(s.id);
    if (EID !== s.id) { E.src = url; EID = s.id; E.currentTime = 0; }
    if (N.mu) N.mu.quiet(true);
    await E.play(); clearInterval(ETICK); ETICK = setInterval(edTick, 100);
  } catch(e) { console.warn('dramatic narration', e); N.toast && N.toast(v, 'That song didn’t load.'); }
  N.render(v);
}
E.addEventListener('ended', () => { edStop(); N.renderAll(); });

/* ---------- drafts (Jake 2026-12-13): written now, sent later ----------
   G.dndrafts = [{id, ch, song, lines:[{t:'0:42', x:'…'}], t}] (GM-only, gm/misc). Use loads one into the tool; sending it
   sends a copy and the draft stays until Delete */
const drafts = () => G().dndrafts || (G().dndrafts = []);
const dTitle = x => { const l = (x.lines || []).map(y => String(y.x || '').trim()).find(Boolean) || 'No words yet'; return l.length > 60 ? l.slice(0, 58).trimEnd() + '…' : l; };
const hasWork = u => !!u.song || u.lines.some(l => String(l.x || '').trim());
function draftsHtml(v){
  const u = ed(v), L = drafts(); if (!L.length) return '';
  const open = u.dr != null ? u.dr : !u.draft && !hasWork(u);
  const row = x => { const s = N.mu && N.mu.song(x.song), n = (x.lines || []).filter(l => String(l.x || '').trim()).length, on = u.draft === x.id;
    const bits = [s ? s.name : 'No song', `${n} line${n === 1 ? '' : 's'}`, x.ch && chats().includes(x.ch) ? N.chName(x.ch, 'gm') : ''].filter(Boolean).join(' · ');
    return `<div class="sddraft dn-draft${on ? ' on' : ''}"><span><b>${esc(dTitle(x))}</b><small>${esc(bits)}</small></span>
      <button type="button" class="btn sm${on ? '' : ' primary'}" data-a="dn" data-v="dUse" data-id="${esc(x.id)}"${on ? ' disabled' : ''}>${on ? 'Loaded' : 'Use'}</button><button type="button" class="btn sm ghost sddel" data-a="dn" data-v="dDel" data-id="${esc(x.id)}" aria-label="Delete this draft" title="Delete this draft">${IC('trash')}<span class="only-dt">Delete</span></button></div>`; };
  return `<div class="sddrafts dn-drafts"><button type="button" class="sddrafts-h" data-a="dn" data-v="dFold" aria-expanded="${open}">${IC('scroll')}<span><b>Drafts · ${L.length}</b></span>${IC(open ? 'caret' : 'right')}</button>
    ${open ? `<div class="sddraft-list">${L.map(row).join('')}</div>` : ''}</div>`;
}
dn.title = () => 'Dramatic narration';
dn.html = v => {
  const u = ed(v), ch = chOf(v, u), s = N.mu && N.mu.song(u.song), lis = s && EID === s.id, playing = lis && !E.paused;
  const lib = songs();
  if (!lib.length) return `<div class="quiet"><div class="art"></div><p>No songs yet. Add some in the Music window (the music button at the top), then come back.</p></div>`;
  const where = `<section class="dn-sec"><h4>Where it goes</h4><div class="forwho">${chats().map(c => `<button type="button" data-a="dn" data-v="ch" data-k="${esc(c)}" aria-pressed="${c === ch}">${IC(c === 'table' ? 'users' : c.startsWith('dm-') ? 'chatL' : 'flag')}${esc(N.chName(c, 'gm'))}</button>`).join('')}</div></section>`;
  const pick = `<section class="dn-sec"><h4>1 · The song</h4>
    <select class="inp" data-i="dnSong" aria-label="The song"><option value="">Pick a Minstrel song…</option>${lib.map(([x, l]) => `<optgroup label="${esc(x.name)}">${l.map(y => `<option value="${y.id}"${y.id === u.song ? ' selected' : ''}>${esc(y.name)} · ${N.mu.mmss(y.dur)}</option>`).join('')}</optgroup>`).join('')}</select>
    ${s ? `<div class="dn-ed-lis"><button type="button" class="ibtn" data-a="dn" data-v="${playing ? 'edPause' : 'edPlay'}" aria-label="${playing ? 'Pause' : 'Listen'}">${IC(playing ? 'pause' : 'play')}</button>
      <input type="range" class="dn-ed-seek" min="0" max="${Math.max(1, Math.round(s.dur / 100) / 10)}" step="0.1" value="${lis ? Math.round(E.currentTime * 10) / 10 : 0}" data-i="dnSeek" aria-label="Where in the song"${lis ? '' : ' disabled'}>
      <span class="dn-ed-now"><b>${mmss(lis ? E.currentTime * 1000 : 0)}</b> / ${mmss(s.dur)}</span></div>
      <p class="muted dn-tip">Listen here, and press <b>Now</b> on a line to peg it to where the song is. Only you hear this.</p>` : ''}</section>`;
  const lines = `<section class="dn-sec"><h4>2 · The lines <small>${u.lines.length} · at least two</small></h4>
    ${u.lines.map((l, i) => { const t = parseT(l.t), bad = String(l.x || '').trim() && (t == null || (s && s.dur && t > s.dur));
      return `<div class="dn-edl${bad ? ' bad' : ''}"><div class="dn-edl-h"><b>Line ${i + 1}</b>
        <label class="dn-at"><span>at</span><input class="inp" inputmode="decimal" data-i="dnT" data-k="${i}" value="${esc(l.t ?? '')}" placeholder="0:00" aria-label="Line ${i + 1}: when in the song"></label>
        <button type="button" class="btn sm" data-a="dn" data-v="now" data-k="${i}"${lis ? '' : ' disabled title="Listen to the song first"'}>${IC('clock')}Now</button>
        ${u.lines.length > 2 ? `<button type="button" class="ibtn sm" data-a="dn" data-v="del" data-k="${i}" aria-label="Remove line ${i + 1}">${IC('trash')}</button>` : ''}</div>
        <textarea class="inp" rows="2" data-i="dnX" data-k="${i}" placeholder="${i ? 'And then…' : 'The first words, a sentence or whole paragraphs'}" aria-label="Line ${i + 1}: the words">${esc(l.x || '')}</textarea></div>`; }).join('')}
    <button type="button" class="btn ghost" data-a="dn" data-v="add">${IC('plus')}Add a line</button>
    <p class="muted dn-tip">Times like 0:42 or 1:05.5. The lines go out in the order of their times. After the last one the song plays out, then the music stops for that player.</p></section>`;
  const errs = problems(v);
  PV = u.pv && !errs.length ? draft(v) : null;
  const pv = u.pv ? `<section class="dn-sec dn-pv"><h4>Preview <small>what the players see</small></h4>${PV ? cardHtml('pv', PV, true) : `<div class="note">${IC('info')}<span>${esc(errs[0])}</span></div>`}</section>` : '';
  return `${draftsHtml(v)}${where}${pick}${lines}${pv}${errs.length && !u.pv && u.tried ? `<div class="note">${IC('warn')}<span>${esc(errs.join(' '))}</span></div>` : ''}`;
};
dn.foot = v => { const u = ed(v), cur = u.draft && drafts().some(x => x.id === u.draft);
  return `<button type="button" class="btn" data-a="dn" data-v="dSave" style="flex:0 0 auto" aria-label="${cur ? 'Update draft' : 'Save as draft'}" title="${cur ? 'Update draft' : 'Save as draft'}"${hasWork(u) ? '' : ' disabled'}>${IC('scroll')}<span class="only-dt">${cur ? 'Update draft' : 'Save as draft'}</span></button><button type="button" class="btn ghost" data-a="dn" data-v="pv" aria-pressed="${!!u.pv}" style="flex:0 0 auto">${IC('eye')}${u.pv ? 'Hide preview' : 'Preview'}</button><button type="button" class="btn gold lg" data-a="dn" data-v="send">${IC('send')}Send to ${esc(N.chName(chOf(v, u), 'gm'))}</button>`; };

/* ---------- taps and typing ---------- */
dn.act = (v, el) => {
  const c = el.dataset.v, k = +el.dataset.k, id = el.dataset.id;
  if (c === 'play') { const d = id === 'pv' ? PV : (G().msgs.find(m => m.id === id) || {}).dram; if (d) { edStop(); play(id, d, v); } return; }
  if (c === 'stop') { stop(false); return; }
  if (!isGM(v)) return;
  const u = ed(v);
  switch (c) {
    case 'open': v.ui.pop = null; v.ui.sheet = 'dram'; break;
    case 'ch': u.ch = el.dataset.k; break;
    case 'edPlay': edPlay(v); return;
    case 'edPause': edStop(); break;
    case 'now': if (u.lines[k]) u.lines[k].t = mmss(E.currentTime * 1000); break;
    case 'add': { const last = u.lines[u.lines.length - 1], t = EID === u.song && E.currentTime ? mmss(E.currentTime * 1000) : ''; u.lines.push({t, x:''});
      setTimeout(() => { const ts = v.root.querySelectorAll('[data-i="dnX"]'); ts[ts.length - 1]?.focus(); }, 30); void last; break; }
    case 'del': if (u.lines.length > 2) u.lines.splice(k, 1); break;
    case 'dFold': u.dr = !(u.dr != null ? u.dr : !u.draft && !hasWork(u)); break;
    case 'dSave': { if (!hasWork(u)) break; const L = drafts(), old = u.draft && L.find(x => x.id === u.draft);
      const x = {id:old ? old.id : 'dnd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), ch:chOf(v, u), song:u.song || '', lines:u.lines.map(l => ({t:String(l.t ?? ''), x:String(l.x || '')})), t:N.now()};
      if (old) Object.assign(old, x); else L.unshift(x);
      if (P && P.id === 'pv') stop(false); edStop(); EID = null;
      v.ui.dn = null; v.ui.sheet = null;
      N.toast(v, old ? 'Draft updated.' : 'Saved as a draft. Open Dramatic narration to send it later.');
      N.renderAll(); return; }
    case 'dUse': { const x = drafts().find(y => y.id === id); if (!x) break;
      if (P && P.id === 'pv') stop(false); edStop(); EID = null;
      v.ui.dn = {ch:x.ch || null, song:x.song || '', lines:(x.lines || []).map(l => ({t:l.t, x:l.x})), pv:false, draft:x.id, dr:false};
      while (v.ui.dn.lines.length < 2) v.ui.dn.lines.push({t:'', x:''});
      break; }
    case 'dDel': { const L = drafts(), i = L.findIndex(y => y.id === id); if (i < 0) break;
      const [x] = L.splice(i, 1); if (u.draft === x.id) u.draft = null;
      N.toast(v, 'Draft deleted.', () => { drafts().splice(i, 0, x); N.renderAll(); });
      N.renderAll(); return; }
    case 'pv': u.pv = !u.pv; if (!u.pv && P && P.id === 'pv') stop(false); break;
    case 'send': {
      const errs = problems(v); if (errs.length) { u.tried = true; N.toast(v, errs[0]); break; }
      const d = draft(v), ch = chOf(v, u);
      if (P && P.id === 'pv') stop(false); edStop(); EID = null;
      N.push({ch, kind:'dram', by:'gm', text:'Dramatic narration', dram:d});
      v.ui.dn = null; v.ui.sheet = null;
      N.toast(v, `Dramatic narration sent to ${N.chName(ch, 'gm')}.${u.draft && drafts().some(x => x.id === u.draft) ? ' The draft stays until you delete it.' : ''}`);
      N.renderAll(); return; }
  }
  N.render(v);
};
dn.input = (v, el, i) => {
  const u = ed(v), k = +el.dataset.k;
  if (i === 'dnX' && u.lines[k]) u.lines[k].x = el.value;
  else if (i === 'dnT' && u.lines[k]) u.lines[k].t = el.value;
  else if (i === 'dnSeek') { E.currentTime = +el.value || 0; edTick(); }
};
dn.change = (v, el, i) => {
  const u = ed(v);
  if (i === 'dnSong') { u.song = el.value; edStop(); EID = null; N.render(v); }
  else if (i === 'dnT') N.render(v);
};
/* leaving the tool stops the GM's listening and the preview */
const prevRender = N.onRender;
N.onRender = v => { if (prevRender) prevRender(v);
  if (isGM(v) && v.ui.sheet !== 'dram') { if (!E.paused) edStop(); if (P && P.id === 'pv') stop(false); } };
})();
