/* =====================================================================
   NORNE — music (Jack, 2026-11-20)
   The GM (or Jack) uploads songs (mp3) into folders. The GM sets the music everyone hears: one song on a loop, or a
   whole folder one song after another (round again at the end). When the party splits up he can give any player their
   own music instead, and later send them back to everyone's. Everyone hears the same song at the same spot, inside
   Norne: no accounts, nothing to install, and it stops when Norne is closed or put away.

   Where things live:
   - music/lib: the library. dirs = JSON [{id,name}], songs = JSON [{id,name,dir,dur,n,size,t}].
   - songparts/<song id>_<i>: the song file in pieces of 700 KB (base64 text), since one database document holds at most 1 MB.
     A device downloads a song once and keeps it in its own cache (Cache Storage 'norne-music').
   - music/all: the music everyone hears. music/<seat> (p1, p2…): a player's own music, which they hear instead of
     everyone's until the GM sends them back. Each holds: {list:[song ids], durs:[ms], mode:'song'|'dir', dir, t0, pos, on, vol}.
     No device has to stay open to keep it going: where the music is comes from the clock. While playing, the spot is
     (now - t0) run through the list's lengths, round and round. Paused, it is pos. Only the GM writes it (firestore.rules).
   Jake 2026-12-03:
   - Everyone's music (or a group's) takes over from the players' own: playing it for everyone clears every player's own music.
   - Stop for one player or a group: music/<seat> = {silent:true, list:[]}. They hear nothing (not everyone's) until the GM plays
     something for them or sends them back to everyone's.
   - Only the GM: music/gmonly, which no player can read (firestore.rules lets players read lib, all and their own seat only).
     While it plays the GM hears it, whatever he has picked in the Music window.
   - Minstrel for players: the GM shows a folder to some players (dir.pcs = [seats]). They play its songs for themselves alone,
     on their own device ('me', never saved). Music the GM plays for them (everyone's, a group's or their own) takes over and
     locks their Minstrel until the GM stops it.
   - The GM puts the folders in his own order (Arrange folders): the order of S.lib.dirs.
   Browsers only let a page make sound after the person has touched it once, so the first tap anywhere in Norne
   turns sound on; if that hasn't happened yet the music strip shows "Tap to hear the music".
   ===================================================================== */
(function(){
const N = window.N, {esc, IC} = N;
const G = () => N.G, isGM = v => v.role === 'gm', GMO = 'gmonly';
const mu = N.mu = {};
const PART = 700000, MAXB = 20 * 1024 * 1024;
const ls = {get(k){ try { return localStorage.getItem(k); } catch(e) { return null; } },
  set(k, x){ try { x == null ? localStorage.removeItem(k) : localStorage.setItem(k, x); } catch(e) {} }};
const rerender = () => N.renderAll && N.renderAll();
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/* ---------- state on this device ---------- */
const S = mu.S = {
  lib:{dirs:[], songs:[]}, libReady:false,
  docs:{},                     // 'all' or a seat -> music/<that>
  hear:null,                   // whose music this device plays ('all' or a seat)
  muted:ls.get('norne-music-mute') === '1',
  myVol:+(ls.get('norne-music-vol') || 100),
  locked:true,                 // no tap yet: the browser won't let sound start
  up:null,                     // upload in progress {done, all, name}
  denied:false, note:'',
};
mu.canLib = v => isGM(v) || !!(N.isJack && N.isJack());
/* whose music: 'all' (everyone's) or a seat (that player's own) */
const tgtName = t => t === 'all' ? 'Everyone' : t === GMO ? 'Only you' : t === 'me' ? 'Just you' : t.startsWith('g:') ? N.namesList ? N.namesList(grpOf(t)) : grpOf(t).map(tgtName).join(' & ') : (G().P[t] && G().P[t].name) || 'A player';
/* Jake 2026-12-02: music for two or more players together, not everyone. 'g:p1,p3' is that group. Each of them gets the same
   music/<seat> (with grp:[their seats]): the music comes from the clock, so the same document plays the same spot for all of them */
const grpOf = t => t && t.startsWith('g:') ? N.seats().filter(x => t.slice(2).split(',').includes(x)) : [t];
const grpKey = l => { l = N.seats().filter(x => l.includes(x)); return l.length > 1 ? 'g:' + l.join(',') : l[0] || 'all'; };
/* the music a target has now: a group's only when its players really share it */
const docOf = t => { if (!t || !t.startsWith('g:')) return S.docs[t]; const l = grpOf(t), d = S.docs[l[0]];
  return d && Array.isArray(d.grp) && d.grp.length === l.length && l.every(x => d.grp.includes(x)) ? d : null; };
const hearKey = t => grpOf(t)[0];
/* the groups playing now, from the players' own music */
const groups = () => [...new Set(N.seats().map(x => S.docs[x]).filter(d => d && Array.isArray(d.grp) && d.grp.length > 1).map(d => grpKey(d.grp)))].filter(k => k.startsWith('g:'));
/* what this screen hears and controls: a player hears their own music when the GM set one, else everyone's.
   The GM hears whichever he has picked in the Music window (everyone's to start with) */
mu.tgt = v => { if (!isGM(v)) return mu.locked(v) ? (S.docs[v.role] ? v.role : 'all') : S.docs.me ? 'me' : S.docs[v.role] ? v.role : 'all'; const t = v.ui.muT;
  if (t && t.startsWith('g:')) return grpKey(grpOf(t)); return t && (t === 'all' || t === GMO || N.seats().includes(t)) ? t : 'all'; };
/* music the GM set for this player (everyone's, a group's or their own), stopped or not yet: their Minstrel waits until it's gone */
const hasMusic = d => !!(d && !d.silent && d.list && d.list.length);
mu.locked = v => { if (isGM(v)) return false; const d = S.docs[v.role]; return d ? hasMusic(d) : hasMusic(S.docs.all); };
/* the folders a player was given (dir.pcs) */
const pcDirs = seat => S.lib.dirs.filter(d => Array.isArray(d.pcs) && d.pcs.includes(seat));
mu.minstrel = v => !isGM(v) && /^p\d+$/.test(v.role || '') && pcDirs(v.role).some(d => inDir(d.id).length);
const song = id => S.lib.songs.find(s => s.id === id);
const dirName = id => (S.lib.dirs.find(d => d.id === id) || {}).name || 'No folder';
/* a folder's songs in the GM's order (Jake 2026-11-29: s.o, set when he moves one up or down), else by name */
const inDir = id => S.lib.songs.filter(s => (s.dir || '') === (id || '')).sort((a, b) => ((a.o ?? 1e9) - (b.o ?? 1e9)) || a.name.localeCompare(b.name, undefined, {numeric:true}));
const shuffled = l => { l = [...l]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
const mmss = ms => { const s = Math.round((ms || 0) / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

/* ---------- where the music is, from the clock ---------- */
const elapsed = d => d.on ? Date.now() - d.t0 : (d.pos || 0);
/* -> {i, off}: which song of the list and how far into it */
function spot(d, el = elapsed(d)){
  const durs = d.durs || [], tot = durs.reduce((a, b) => a + (b || 0), 0);
  if (!tot) return {i:0, off:0};
  let x = ((el % tot) + tot) % tot, i = 0;
  while (i < durs.length - 1 && x >= durs[i]) { x -= durs[i]; i++; }
  return {i, off:x};
}
const startOf = (d, i) => (d.durs || []).slice(0, i).reduce((a, b) => a + (b || 0), 0);
mu.now = ch => { const d = docOf(ch); if (!d || !d.list || !d.list.length) return null; const p = spot(d); return {d, ...p, song:song(d.list[p.i]) || {name:'A song', dur:d.durs[p.i]}}; };

/* ---------- the player: one audio element for the whole page ---------- */
const A = new Audio(); A.preload = 'auto';
let CUR = null;           // song id loaded in A
const URLS = new Map();   // song id -> object URL
const LOADING = new Map();
/* songs known from elsewhere (a dramatic narration names its song: {n, type}), for when the library has lost it */
const META = new Map();
mu.blob = (id, meta) => { if (meta && meta.n) META.set(id, meta); return blobOf(id); };
mu.song = id => song(id);
mu.lib = () => S.lib;
mu.inDir = id => inDir(id);
mu.mmss = ms => mmss(ms);
/* Jake 2026-12-05, dramatic narration (js/dramatic.js): while one plays on this device the music here is quiet (mu.busy).
   When it ends, the music on this device stays stopped (hush) until the GM plays something new for this player
   (a music document saved after it: d.at), or the player turns it back on in the Music window */
mu.busy = false;
S.hush = +(ls.get('norne-music-hush') || 0);
const hushed = d => !!(d && S.hush && (d.at || 0) <= S.hush);
mu.hushed = () => hushed(S.hear && S.docs[S.hear]);
mu.quiet = on => { mu.busy = !!on; sync(); rerender(); };
mu.hush = on => { S.hush = on ? Date.now() : 0; ls.set('norne-music-hush', on ? String(S.hush) : null); sync(); rerender(); };
/* a fraction of a second of silence: played inside the first tap so the browser lets this element make sound later */
const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
function unlock(){
  if (!S.locked) return;
  if (!A.src || A.src === SILENT || A.paused) {
    const was = A.src;
    if (!was) A.src = SILENT;
    A.play().then(() => { S.locked = false; if (!was || was === SILENT) A.pause(); rerender(); sync(); }).catch(() => {});
  } else { S.locked = false; }
}
document.addEventListener('pointerdown', unlock, true);
document.addEventListener('keydown', unlock, true);

async function blobOf(id){
  if (URLS.has(id)) return URLS.get(id);
  if (LOADING.has(id)) return LOADING.get(id);
  const p = (async () => {
    const key = location.pathname + '_song/' + id;
    let blob = null, cache = null;
    try { cache = await caches.open('norne-music'); const r = await cache.match(key); if (r) blob = await r.blob(); } catch(e) {}
    if (!blob) {
      const s = song(id) || META.get(id); if (!s || !N.muPart) throw new Error('no song');
      const parts = await Promise.all(Array.from({length:s.n}, (_, i) => N.muPart(id, i)));
      const bytes = parts.map(b64 => { const bin = atob(b64 || ''); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; });
      blob = new Blob(bytes, {type:s.type || 'audio/mpeg'});
      try { if (cache) await cache.put(key, new Response(blob, {headers:{'Content-Type':blob.type}})); } catch(e) {}
    }
    const u = URL.createObjectURL(blob); URLS.set(id, u);
    /* keep a handful of songs ready on this page */
    if (URLS.size > 6) { const [k, old] = URLS.entries().next().value; if (k !== CUR) { URL.revokeObjectURL(old); URLS.delete(k); } }
    return u;
  })().finally(() => LOADING.delete(id));
  LOADING.set(id, p);
  return p;
}

/* make the audio match the music this device hears: the right song, the right spot, playing or not */
let SYNCING = false, AGAIN = false;
async function sync(){
  if (SYNCING) { AGAIN = true; return; }
  SYNCING = true;
  try {
    const d = S.hear && S.docs[S.hear];
    const want = d && d.on && !document.hidden && !S.muted && !mu.busy && !hushed(d) && d.list && d.list.length;
    if (!want) { if (!A.paused) A.pause(); return; }
    const p = spot(d), id = d.list[p.i];
    A.volume = Math.max(0, Math.min(1, (d.vol == null ? 80 : d.vol) / 100 * S.myVol / 100));
    if (CUR !== id) {
      const u = await blobOf(id);
      /* the music may have moved on while the song came down */
      const d2 = S.hear && S.docs[S.hear]; if (!d2 || !d2.on || d2.list[spot(d2).i] !== id) { AGAIN = true; return; }
      CUR = id; A.src = u;
      await new Promise(r => { if (A.readyState >= 1) r(); else { A.addEventListener('loadedmetadata', r, {once:true}); setTimeout(r, 4000); } });
      A.currentTime = spot(d2).off / 1000;
    } else if (Math.abs(A.currentTime * 1000 - p.off) > 1500) A.currentTime = p.off / 1000;
    if (A.paused) await A.play().then(() => { if (S.locked) { S.locked = false; rerender(); } }).catch(e => { if (e && e.name === 'NotAllowedError') { S.locked = true; rerender(); } });
    /* fetch the next song in the folder ahead of time */
    if (d.list.length > 1) blobOf(d.list[(p.i + 1) % d.list.length]).catch(() => {});
  } catch(e) { console.warn('music', e); }
  finally { SYNCING = false; if (AGAIN) { AGAIN = false; setTimeout(sync, 50); } }
}
mu.sync = sync; mu.A = A;
/* a song that ends: the same one again (loop) or the next one, both worked out from the clock */
A.addEventListener('ended', () => sync());
setInterval(() => { if (!document.hidden && S.hear) sync(); }, 5000);
/* put away (another app, locked phone, closed tab): silence. Back on screen: pick up where the music is now */
document.addEventListener('visibilitychange', () => { if (document.hidden) A.pause(); else sync(); });
window.addEventListener('pagehide', () => A.pause());

function pickHear(v){
  /* the GM's own music plays for him while it's on; a player's own Minstrel music ends when the GM's music takes over */
  if (!isGM(v) && S.docs.me && mu.locked(v)) { delete S.docs.me; S.note = ''; }
  const t = isGM(v) && S.docs[GMO] && S.docs[GMO].on && hasMusic(S.docs[GMO]) ? GMO : mu.tgt(v), h = docOf(t) ? hearKey(t) : 'all'; if (h !== S.hear) { S.hear = h; sync(); } }

/* ---------- the GM's controls: each writes music/all or music/<seat> ---------- */
/* a group's music goes to each of its players (grp: who shares it). A player who shared music with them before and isn't in
   this group keeps theirs, without these players in its grp */
const W = (ch, d) => {
  /* a player's own Minstrel music lives only on their device */
  if (ch === 'me') { if (d) S.docs.me = d; else delete S.docs.me; rerender(); sync(); return Promise.resolve(); }
  const ms = grpOf(ch), grp = ms.length > 1 ? ms : null, out = [];
  for (const m of ms) { let x = null; if (d) { x = {...d}; if (grp) x.grp = grp; else delete x.grp; } out.push([m, x]); }
  if (ch !== 'all' && ch !== GMO) for (const [k, od] of Object.entries(S.docs)) if (k !== 'all' && k !== GMO && k !== 'me' && !ms.includes(k) && od && Array.isArray(od.grp) && od.grp.some(x => ms.includes(x))) {
    const nd = {...od}, left = od.grp.filter(x => !ms.includes(x)); if (left.length > 1) nd.grp = left; else delete nd.grp; out.push([k, nd]); }
  for (const [k, x] of out) { if (x) S.docs[k] = x; else delete S.docs[k]; }
  rerender(); sync();
  return N.muWrite ? Promise.all(out.map(([k, x]) => N.muWrite(k, x))).catch(e => { S.note = 'Norne couldn’t save the music (' + (e.code || e.message) + ').'; rerender(); }) : Promise.resolve();
};
const at = (d, el) => ({...d, t0:Date.now() - el, pos:el, at:Date.now()});
/* Jake 2026-12-03: music for everyone takes over from every player's own (and from stopped ones): all of them hear it, in step */
const takeOver = ch => { if (ch !== 'all') return; for (const x of N.seats()) if (S.docs[x]) { delete S.docs[x]; if (N.muWrite) N.muWrite(x, null).catch(() => {}); } };
mu.playSong = (ch, id) => { const s = song(id); if (!s) return; const old0 = docOf(ch) || S.docs[hearKey(ch)], old = old0 && !old0.silent ? old0 : null; takeOver(ch); W(ch, {mode:'song', dir:s.dir || '', list:[id], durs:[s.dur], on:true, t0:Date.now(), pos:0, vol:old ? old.vol : 80, at:Date.now()}); S.hear = hearKey(ch); };
/* shuf: the folder in a random order (Jake 2026-11-29), round and round in that order */
/* pick (Jake 2026-12-09, Select loop): only these songs of the folder, in the folder's order, round and round */
const pickL = d => d.pick ? inDir(d.dir).filter(s => d.pick.includes(s.id)) : inDir(d.dir);
mu.playDir = (ch, dir, first, shuf, pick) => {
  const all = pickL({dir, pick}), l = shuf ? shuffled(all) : all; if (!l.length) return; const old0 = docOf(ch) || S.docs[hearKey(ch)], old = old0 && !old0.silent ? old0 : null; takeOver(ch);
  const d = {mode:'dir', dir:dir || '', list:l.map(s => s.id), durs:l.map(s => s.dur), on:true, vol:old ? old.vol : 80, ...(shuf ? {shuf:true} : {}), ...(pick ? {pick:l.map(s => s.id)} : {})};
  const i = Math.max(0, d.list.indexOf(first));
  W(ch, at(d, startOf(d, i))); S.hear = hearKey(ch);
};
function cmd(ch, c, x){
  /* stop for one player or a group: they hear nothing, not everyone's (Jake 2026-12-03) */
  if (c === 'silence') { if (ch === 'all' || ch === GMO || ch === 'me') return cmd(ch, 'stop'); W(ch, {silent:true, list:[], durs:[], on:false, t0:0, pos:0, vol:80, at:Date.now()}); return; }
  const d = docOf(ch); if (!d) return;
  if (d.silent) { if (c === 'stop') W(ch, null); return; }
  const el = elapsed(d), p = spot(d, el), n = d.list.length;
  if (c === 'pause') W(ch, {...d, on:false, pos:el, at:Date.now()});
  else if (c === 'play') { W(ch, {...at(d, d.pos || 0), on:true}); }
  else if (c === 'next') W(ch, at(d, startOf(d, (p.i + 1) % n)));
  /* back: to the start of this song, or the one before when it only just began */
  else if (c === 'prev') W(ch, at(d, p.off > 4000 ? startOf(d, p.i) : startOf(d, (p.i - 1 + n) % n)));
  else if (c === 'vol') W(ch, {...d, vol:x});
  else if (c === 'loop') { const id = d.list[p.i], s = song(id), nd = {...d, mode:'song', list:[id], durs:[s ? s.dur : d.durs[p.i]]}; delete nd.shuf; W(ch, at(nd, p.off)); }
  /* Jake 2026-11-29: jump to a spot in the song playing now (x = ms into it), or 10 seconds back / on */
  else if (c === 'seek' || c === 'skip') { const len = d.durs[p.i] || 0, to = Math.max(0, Math.min(len - 500, c === 'seek' ? x : p.off + x)); W(ch, {...at(d, startOf(d, p.i) + to), on:d.on}); }
  else if (c === 'shuffle') { const l = pickL(d); if (!l.length) return; const id = d.list[p.i], rest = shuffled(l.filter(s => s.id !== id)), first = l.find(s => s.id === id), ls2 = first ? [first, ...rest] : rest;
    W(ch, at({...d, mode:'dir', shuf:true, list:ls2.map(s => s.id), durs:ls2.map(s => s.dur)}, first ? p.off : 0)); }
  else if (c === 'through') { const l = pickL(d); if (!l.length) return; const nd = {...d, mode:'dir', list:l.map(s => s.id), durs:l.map(s => s.dur)}; delete nd.shuf; const i = Math.max(0, nd.list.indexOf(d.list[p.i])); W(ch, at(nd, startOf(nd, i) + p.off)); }
  else if (c === 'stop') W(ch, null);
}

/* ---------- the library: folders and uploads ---------- */
const saveLib = () => N.muLibWrite ? N.muLibWrite({dirs:JSON.stringify(S.lib.dirs), songs:JSON.stringify(S.lib.songs)}).catch(e => { S.note = 'Couldn’t save the music library (' + (e.code || e.message) + ').'; rerender(); }) : Promise.resolve();
let PICK = null;
/* the file box stays in the page until the files are in (iPhone can lose a loose one while its picker is open) */
function pickSongs(cb){
  if (PICK) PICK.remove();
  const inp = document.createElement('input'); inp.type = 'file'; inp.multiple = true;
  inp.accept = '.mp3,.m4a,.aac,.wav,audio/mpeg,audio/mp4,audio/aac,audio/wav,audio/x-m4a';
  inp.setAttribute('aria-hidden', 'true'); inp.tabIndex = -1;
  inp.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none';
  document.body.appendChild(inp); PICK = inp;
  let done = false;
  const end = () => { removeEventListener('focus', back); document.removeEventListener('visibilitychange', back); if (PICK === inp) PICK = null; inp.remove(); };
  const take = () => { const fs = [...(inp.files || [])]; if (done || !fs.length) return; done = true; end(); cb(fs); };
  const back = () => { if (document.visibilityState === 'hidden') return; setTimeout(take, 500); setTimeout(take, 1500); };
  inp.addEventListener('change', take); inp.addEventListener('input', take);
  addEventListener('focus', back); document.addEventListener('visibilitychange', back);
  inp.click();
}
const lenOf = f => new Promise(res => { const a = new Audio(), u = URL.createObjectURL(f); const fin = x => { URL.revokeObjectURL(u); res(x); };
  a.preload = 'metadata'; a.onloadedmetadata = () => fin(isFinite(a.duration) ? Math.round(a.duration * 1000) : 0); a.onerror = () => fin(0); setTimeout(() => fin(0), 8000); a.src = u; });
const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
async function upload(files, dir){
  const ok = files.filter(f => f.size <= MAXB), big = files.length - ok.length;
  S.up = {done:0, all:ok.length, name:''}; S.note = big ? `${big} file${big > 1 ? 's were' : ' was'} over 20 MB and left out.` : ''; rerender();
  for (const f of ok) {
    S.up.name = f.name; rerender();
    try {
      const dur = await lenOf(f);
      if (!dur) { S.note = `“${f.name}” couldn’t be read as music.`; S.up.done++; continue; }
      const buf = new Uint8Array(await f.arrayBuffer()), id = uid(), n = Math.ceil(buf.length / PART);
      for (let i = 0; i < n; i++) { if (N.muPartWrite) await N.muPartWrite(id, i, b64(buf.subarray(i * PART, (i + 1) * PART))); S.up.part = (i + 1) / n; rerender(); }
      const name = f.name.replace(/\.[a-z0-9]{2,4}$/i, '').replace(/[_]+/g, ' ').trim().slice(0, 80) || 'Song';
      S.lib.songs.push({id, name, dir:dir || '', dur, n, size:buf.length, type:f.type || 'audio/mpeg', t:Date.now()});
      await saveLib();
    } catch(e) { S.note = `“${f.name}” didn’t upload (${e.code || e.message}).`; }
    S.up.done++; S.up.part = 0; rerender();
  }
  S.up = null; rerender();
}
function delSong(id){
  const s = song(id); if (!s) return;
  S.lib.songs = S.lib.songs.filter(x => x.id !== id); saveLib();
  if (N.muPartWrite) for (let i = 0; i < s.n; i++) N.muPartWrite(id, i, null).catch(() => {});
  try { caches.open('norne-music').then(c => c.delete(location.pathname + '_song/' + id)); } catch(e) {}
}

/* ---------- from sync.js ---------- */
mu.libLoad = d => {
  const j = (x, f) => { try { return x ? JSON.parse(x) : f; } catch(e) { return f; } };
  S.lib = {dirs:j(d && d.dirs, []), songs:j(d && d.songs, [])}; S.libReady = true; rerender(); sync();
};
mu.load = (ch, d) => { if (d) S.docs[ch] = d; else delete S.docs[ch]; rerender(); if (ch === S.hear || !S.hear) sync(); };
mu.denied = () => { S.denied = true; rerender(); };
let WKEY = '';
const prevRender = N.onRender;
N.onRender = v => {
  if (prevRender) prevRender(v);
  try {
    /* the GM listens to everyone's music and each player's own; a player to everyone's and their own */
    if (N.muWatch) { const ts = ['all', ...(isGM(v) ? [...N.seats(), GMO] : /^p\d+$/.test(v.role || '') ? [v.role] : [])], k = ts.join(','); if (k !== WKEY && N.muWatch(ts) !== false) WKEY = k; }
    pickHear(v);
  } catch(e) { console.warn('music', e); }
};

/* ---------- drawing ---------- */
const B = (c, label, ic, extra = '') => `<button type="button" class="ibtn mu-c" data-a="mu" data-v="${c}" aria-label="${label}" title="${label}"${extra}>${IC(ic)}</button>`;
mu.topBtn = v => {
  const d = S.docs[mu.tgt(v)]; if (!isGM(v) && !hasMusic(d) && !mu.minstrel(v)) return '';
  return `<button type="button" class="ibtn mu-btn${d && d.on ? ' playing' : ''}" data-a="mu" data-v="toggle" aria-pressed="${v.ui.sheet === 'music'}" aria-label="Music" title="Music">${IC('music')}</button>`;
};
/* Jake 2026-11-29: how far into the song: a bar everyone sees, and for the GM a slider to jump back or on (kept moving by tick()) */
const lenNow = n => n.d.durs[n.i] || n.song.dur || 0;
const prog = (v, t) => { const n = mu.now(t); if (!n) return ''; const len = lenNow(n), gm = isGM(v) || t === 'me', pc = len ? Math.min(100, n.off / len * 100) : 0;
  return `<div class="mu-prog" data-mupt="${t}">${gm ? `<input type="range" class="mu-seek" min="0" max="${Math.max(1, Math.round(len / 1000))}" step="1" value="${Math.round(n.off / 1000)}" data-i="muSeek" aria-label="Where in the song" style="--p:${pc}%">` : `<span class="mu-pb"><i style="width:${pc}%"></i></span>`}
    <span class="mu-tm"><b>${mmss(n.off)}</b><span>${mmss(len)}</span></span>
    ${gm ? `<span class="mu-skip"><button type="button" class="btn sm mu-sk" data-a="mu" data-v="back10" data-sk="-10000" aria-label="Back 10 seconds" title="Back 10 seconds">−10s</button><button type="button" class="btn sm mu-sk" data-a="mu" data-v="fwd10" data-sk="10000" aria-label="On 10 seconds" title="On 10 seconds">+10s</button></span>` : ''}</div>`; };
let SEEKING = false;
function tick(){
  if (document.hidden) return;
  document.querySelectorAll('[data-mupt]').forEach(el => { const n = mu.now(el.dataset.mupt); if (!n) return; const len = lenNow(n), pc = len ? Math.min(100, n.off / len * 100) : 0;
    if (el.classList.contains('mu-line')) { el.style.setProperty('--p', pc + '%'); return; }
    const r = el.querySelector('.mu-seek'), b = el.querySelector('.mu-tm b'), i = el.querySelector('.mu-pb i');
    if (r && SEEKING && document.activeElement === r) return;
    if (r) { r.max = Math.max(1, Math.round(len / 1000)); r.value = Math.round(n.off / 1000); r.style.setProperty('--p', pc + '%'); }
    if (i) i.style.width = pc + '%'; if (b) b.textContent = mmss(n.off); const e = el.querySelector('.mu-tm span'); if (e) e.textContent = mmss(len); });
}
setInterval(tick, 1000);
const muteBtn = () => B('mute', S.muted ? 'Turn the music on' : 'Mute the music', S.muted ? 'mute' : 'speaker', ` aria-pressed="${S.muted}"`);
/* the strip above the chat while music plays for this person */
mu.bar = v => {
  const t = isGM(v) && S.hear === GMO ? GMO : mu.tgt(v), n = mu.now(t); if (!n) return '';
  const {d, song:s} = n, gm = isGM(v) || t === 'me', who = isGM(v) ? (t === 'all' ? 'Everyone' : t === GMO ? 'Only you hear this' : esc(tgtName(t)) + ' only') + ' · ' : t === 'me' ? 'Your Minstrel · ' : t !== 'all' ? (Array.isArray(d.grp) && d.grp.length > 1 ? `With ${esc(N.namesList ? N.namesList(d.grp.filter(x => x !== t)) : d.grp.filter(x => x !== t).map(tgtName).join(' & '))} · ` : 'Just for you · ') : '';
  const where = d.mode === 'dir' ? `${esc(dirName(d.dir))}${d.pick ? ' · your loop' : ''} · song ${n.i + 1} of ${d.list.length}${d.shuf ? ' · shuffled' : ''}` : 'On a loop';
  const tap = S.locked && d.on && !S.muted && S.hear === t;
  const sub = who + (!d.on ? 'Paused' : S.muted ? 'Muted on this device' : mu.busy ? 'Quiet for the dramatic narration' : hushed(d) ? 'Stopped after the dramatic narration' : where);
  const dt = ` data-t="${t}"`, ctl = gm ? `${B('prev', 'Back', 'prev', dt)}${d.on ? B('pause', 'Pause', 'pause', dt) : B('play', 'Play', 'play', dt)}${B('next', 'Next song', 'next', dt)}` : '';
  /* before the first tap the whole strip is the button that turns the sound on */
  if (tap) return `<button type="button" class="fightbar mubar on tap" data-a="mu" data-v="tap"><span class="mu-art">${IC('speaker')}</span><span class="t mu-t"><b>${esc(s.name)}</b><span>Tap here to hear the music</span></span></button>`;
  const len = lenNow(n), pc = len ? Math.min(100, n.off / len * 100) : 0;
  return `<div class="fightbar mubar${d.on ? ' on' : ''}"><span class="mu-art">${IC('music')}</span><button type="button" class="t mu-t" data-a="mu" data-v="toggle"><b>${esc(s.name)}</b><span>${sub}</span></button>${ctl}${muteBtn()}<i class="mu-line" data-mupt="${t}" style="--p:${pc}%" aria-hidden="true"></i></div>`;
};
function libHtml(v, pc){
  /* pc: a player's Minstrel: only the folders the GM gave them, play buttons only, nothing to change */
  const gm = isGM(v), t = pc ? 'me' : mu.tgt(v), lock = pc && mu.locked(v), canPlay = gm || (pc && !lock), d = docOf(t), open = v.ui.muOpen || {};
  const cur = d && d.on && d.list.length ? d.list[spot(d).i] : null, arr = gm && v.ui.muDOrd;
  const dirs = pc ? pcDirs(v.role).filter(x => inDir(x.id).length) : [...S.lib.dirs, {id:'', name:'No folder'}].filter(x => x.id || inDir('').length || !S.lib.dirs.length);
  const seats = N.seats();
  const pk = v.ui.muPick, picking = s => pk && pk.k === (s.dir || '_');
  const row = (s, i, l) => { const ordg = !pc && v.ui.muOrd === (s.dir || '_'), pkd = picking(s) && pk.ids.includes(s.id); if (picking(s)) return `<div class="mu-song mu-pk${pkd ? ' on' : ''}"><button type="button" class="mu-pkb" data-a="mu" data-v="pickTog" data-k="${s.id}" aria-pressed="${pkd}" aria-label="${pkd ? 'Take' : 'Put'} “${esc(s.name)}” ${pkd ? 'out of' : 'in'} the loop"><span class="mu-ck">${pkd ? IC('check') : ''}</span><span class="mu-sn"><b>${esc(s.name)}</b><small>${mmss(s.dur)}</small></span></button></div>`;
    return `<div class="mu-song${s.id === cur ? ' on' : ''}${ordg ? ' ordg' : ''}"${ordg ? ` data-dk="${s.id}"` : ''}>${ordg ? N.dndGrip('“' + s.name + '”') : ''}${canPlay ? `<button type="button" class="ibtn mu-c" data-a="mu" data-v="playSong" data-k="${s.id}" aria-label="Loop “${esc(s.name)}”" title="${pc ? 'Loop this song, just for you' : `Loop this song for ${esc(tgtName(t))}`}"${lock ? ' disabled' : ''}>${IC(s.id === cur ? 'speaker' : 'play')}</button>` : `<span class="mu-c">${IC('music')}</span>`}
    <span class="mu-sn"><b>${esc(s.name)}</b><small>${mmss(s.dur)}</small></span>
    ${pc ? '' : v.ui.muOrd === (s.dir || '_') ? `<span class="mu-ord"><button type="button" class="ibtn mu-c sm" data-a="mu" data-v="ordUp" data-k="${s.id}" aria-label="Move “${esc(s.name)}” up" title="Move up" ${i ? '' : 'disabled'}>${IC('caret').replace('<svg', '<svg style="rotate:180deg"')}</button><button type="button" class="ibtn mu-c sm" data-a="mu" data-v="ordDown" data-k="${s.id}" aria-label="Move “${esc(s.name)}” down" title="Move down" ${i < l.length - 1 ? '' : 'disabled'}>${IC('caret')}</button></span>` : v.ui.muEdit === s.id ? `<select class="inp mu-move" data-i="muMove" data-k="${s.id}" aria-label="Move to folder"><option value="">No folder</option>${S.lib.dirs.map(x => `<option value="${x.id}"${x.id === (s.dir || '') ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
      <button type="button" class="btn sm ghost" data-a="mu" data-v="${v.ui.muArm === s.id ? 'delSongGo' : 'delSong'}" data-k="${s.id}">${IC('trash')}${v.ui.muArm === s.id ? 'Delete it' : ''}</button>`
      : `<button type="button" class="ibtn mu-c sm" data-a="mu" data-v="edit" data-k="${s.id}" aria-label="Move or delete" title="Move or delete">${IC('dots')}</button>`}</div>`; };
  return `<div class="mu-lib"><div class="mu-dirs"${arr ? ' data-dnd="mudir"' : ''}>
    ${dirs.map((x, di) => { const l = inDir(x.id), op = !arr && (open[x.id || '_'] === true || dirs.length === 1), shown = gm && x.id && Array.isArray(x.pcs) ? seats.filter(st => x.pcs.includes(st)) : [];
      const real = S.lib.dirs.length;
      /* Jake 2026-12-04: the players who may play the folder go on their own line under its name, which they used to squeeze out */
      return `<div class="mu-dir${arr ? ' arr' : ''}"${arr && x.id ? ` data-dk="${x.id}"` : ''}><div class="mu-dh">${arr && x.id ? N.dndGrip('the folder ' + x.name) : ''}<button type="button" class="mu-dt" data-a="mu" data-v="fold" data-k="${x.id || '_'}" aria-expanded="${op}">${IC('folder')}<span class="mu-dn"><span class="mu-dn1"><b>${esc(x.name)}</b><small>${l.length} song${l.length === 1 ? '' : 's'}</small></span>${shown.length ? `<small class="mu-seen" title="Players who can play this folder themselves">${IC('eye')}<span>${esc(N.namesList ? N.namesList(shown) : shown.map(tgtName).join(', '))}</span></small>` : ''}</span>${arr ? '' : IC('caret')}</button>
        ${arr ? (x.id ? `<span class="mu-ord"><button type="button" class="ibtn mu-c sm" data-a="mu" data-v="dirUp" data-k="${x.id}" aria-label="Move the folder ${esc(x.name)} up" title="Move up" ${di ? '' : 'disabled'}>${IC('caret').replace('<svg', '<svg style="rotate:180deg"')}</button><button type="button" class="ibtn mu-c sm" data-a="mu" data-v="dirDown" data-k="${x.id}" aria-label="Move the folder ${esc(x.name)} down" title="Move down" ${di < real - 1 ? '' : 'disabled'}>${IC('caret')}</button></span>` : '<small class="muted mu-last">Always last</small>')
          : canPlay && l.length ? `<span class="mu-dplay"><button type="button" class="btn sm" data-a="mu" data-v="playDir" data-k="${x.id}" title="${pc ? 'Play the whole folder, just for you' : `Play the whole folder for ${esc(tgtName(t))}, one song after another`}">${IC('play')}Play folder</button>${l.length > 1 ? `<button type="button" class="btn sm" data-a="mu" data-v="shufDir" data-k="${x.id}" title="${pc ? 'Play the folder in a random order' : `Play the folder for ${esc(tgtName(t))} in a random order`}">${IC('swap')}Shuffle</button><button type="button" class="btn sm${pk && pk.k === (x.id || '_') ? ' primary' : ''}" data-a="mu" data-v="pick" data-k="${x.id || '_'}" aria-pressed="${!!(pk && pk.k === (x.id || '_'))}" title="Pick some songs of this folder to play on a loop">${IC('check')}Select loop</button>` : ''}</span>` : ''}</div>
        ${op ? `<div class="mu-songs">${pk && pk.k === (x.id || '_') ? `<p class="mu-pkh">Tap the songs for the loop. Only those play, one after another, round and round.</p>` : ''}<div class="mu-sl"${!pc && v.ui.muOrd === (x.id || '_') ? ` data-dnd="musong"` : ''}>${l.map((s2, i) => row(s2, i, l)).join('') || '<p class="muted mu-p">Empty folder.</p>'}</div>
          ${pk && pk.k === (x.id || '_') ? `<div class="row mu-pkbar"><button type="button" class="btn sm primary" data-a="mu" data-v="pickGo" data-k="${x.id}" ${pk.ids.length ? '' : 'disabled'}>${IC('play')}Play loop${pk.ids.length ? ` (${pk.ids.length})` : ''}</button>${pk.ids.length > 1 ? `<button type="button" class="btn sm" data-a="mu" data-v="pickShuf" data-k="${x.id}">${IC('swap')}Shuffle loop</button>` : ''}<button type="button" class="btn sm ghost" data-a="mu" data-v="pickAll" data-k="${x.id || '_'}">${pk.ids.length === l.length ? 'Clear all' : 'Pick all'}</button><button type="button" class="btn sm ghost" data-a="mu" data-v="pick" data-k="${x.id || '_'}">Cancel</button></div>` : ''}
          ${pc ? '' : `${gm && x.id && v.ui.muPcs === x.id && seats.length ? `<div class="mu-pcs"><small>Players who can play this folder with Minstrel, for themselves only</small><div class="forwho">${seats.map(st => `<button type="button" data-a="mu" data-v="dirPc" data-k="${x.id}" data-s="${st}" aria-pressed="${shown.includes(st)}">${N.av(N.personObj(st), 24)}${esc(tgtName(st))}</button>`).join('')}</div></div>` : ''}
          ${v.ui.muRen === x.id && x.id ? `<div class="row mu-new"><input class="inp" id="muren-${v.id}" data-i="muRen" value="${esc(v.ui.muRenName ?? x.name)}" aria-label="Folder name"><button type="button" class="btn sm" data-a="mu" data-v="renGo" data-k="${x.id}">Save</button></div>` : ''}
          <div class="row mu-dirbtns"><button type="button" class="btn sm ghost" data-a="mu" data-v="up" data-k="${x.id}"${S.up ? ' disabled' : ''}>${IC('upload')}Add songs</button>${l.length > 1 ? `<button type="button" class="btn sm ${v.ui.muOrd === (x.id || '_') ? 'primary' : 'ghost'}" data-a="mu" data-v="ord" data-k="${x.id || '_'}" aria-pressed="${v.ui.muOrd === (x.id || '_')}">${IC('swap')}${v.ui.muOrd === (x.id || '_') ? 'Done' : 'Change the order'}</button>` : ''}
          ${x.id ? `${gm && seats.length ? `<button type="button" class="btn sm ${v.ui.muPcs === x.id ? 'primary' : 'ghost'}" data-a="mu" data-v="pcs" data-k="${x.id}" aria-pressed="${v.ui.muPcs === x.id}">${IC('eye')}${v.ui.muPcs === x.id ? 'Done' : 'Players'}</button>` : ''}<button type="button" class="btn sm ghost" data-a="mu" data-v="ren" data-k="${x.id}">${IC('pen')}Rename</button><button type="button" class="btn sm ghost" data-a="mu" data-v="${v.ui.muArm === 'd' + x.id ? 'delDirGo' : 'delDir'}" data-k="${x.id}">${IC('trash')}${v.ui.muArm === 'd' + x.id ? (l.length ? `Delete folder and its ${l.length} song${l.length === 1 ? '' : 's'}` : 'Delete folder') : ''}</button>` : ''}</div>`}</div>` : ''}</div>`; }).join('')}</div>
    ${pc ? '' : `${S.lib.dirs.length > 1 ? `<div class="row mu-arr"><button type="button" class="btn sm ${arr ? 'primary' : 'ghost'}" data-a="mu" data-v="dirOrd" aria-pressed="${!!arr}">${IC(arr ? 'check' : 'swap')}${arr ? 'Done' : 'Arrange folders'}</button>${arr ? '<small class="muted">Drag a folder by its grip, or use the arrows. Everyone’s lists follow this order.</small>' : ''}</div>` : ''}
    <div class="row mu-new"><input class="inp" id="mudir-${v.id}" data-i="muDir" placeholder="New folder name (Tavern, Battle, Forest…)" value="${esc(v.ui.muDir || '')}" autocomplete="off"><button type="button" class="btn sm" data-a="mu" data-v="newDir">${IC('plus')}New folder</button></div>
    <p class="muted mu-p">mp3, m4a or wav, up to 20 MB each. Room for roughly 150 songs in all. Players see only the folders you show them (Players), and play them just for themselves.</p>`}</div>`;
}
/* Jake 2026-12-04: drag and drop (js/dnd.js): folders in the new order, or the songs of one folder */
mu.drop = (v, kind, keys) => {
  if (!isGM(v)) return;
  if (kind === 'mudir') { const at = d => { const i = keys.indexOf(d.id); return i < 0 ? 1e9 : i; }; S.lib.dirs.sort((a, b) => at(a) - at(b)); saveLib(); }
  else if (kind === 'musong') { const l = keys.map(song).filter(Boolean); if (!l.length) return; l.forEach((x, n) => { x.o = n; }); saveLib();
    for (const [who, d] of Object.entries(S.docs)) if (d && d.mode === 'dir' && !d.shuf && (d.dir || '') === (l[0].dir || '')) cmd(who, 'through'); }
  rerender();
};
mu.title = () => 'Music';
mu.html = v => {
  const gm = isGM(v), t = mu.tgt(v), n = mu.now(t);
  if (S.denied) return `<div class="note">${IC('warn')}<span>Music needs the new Firebase rules. Jack: paste the new firestore.rules into Firebase and press Publish.</span></div>`;
  const note = S.note ? `<div class="note mu-note">${IC('info')}<span>${esc(S.note)}</span></div>` : '';
  const up = S.up ? `<div class="mu-up"><span>Uploading ${S.up.done + 1} of ${S.up.all}: ${esc(S.up.name)}</span><i style="--p:${Math.round(((S.up.done + (S.up.part || 0)) / Math.max(1, S.up.all)) * 100)}%"></i></div>` : '';
  /* the GM picks whose music he is setting: everyone's, or one player's own (a dot marks players who have their own) */
  /* the GM picks whose music he is setting: everyone's, one player's own, or (Several players) a group of them who hear it
     together. A dot marks players who have their own; a group playing now has its own button */
  const multi = gm && v.ui.muMulti, inT = grpOf(t), seatsOwn = N.seats().filter(x => S.docs[x]);
  const grpOfSeat = x => { const d = S.docs[x]; return d && Array.isArray(d.grp) && d.grp.length > 1 ? d.grp.filter(y => y !== x) : null; };
  const seatBtn = x => `<button type="button" data-a="mu" data-v="tgt" data-k="${x}" aria-pressed="${multi ? inT.includes(x) : x === t}">${N.av(N.personObj(x), 24)}${esc(tgtName(x))}${S.docs[x] ? `<span class="mu-own" title="${grpOfSeat(x) ? 'Shares music with others' : 'Has their own music'}"></span>` : ''}</button>`;
  const grpBtn = k => `<button type="button" class="mu-grp" data-a="mu" data-v="tgt" data-k="${k}" aria-pressed="${!multi && k === t}"><span class="cic">${IC('users')}</span>${esc(tgtName(k))}<span class="mu-own" title="Hear the same music together"></span></button>`;
  const sil = d0 => d0 && d0.silent, dT = docOf(t);
  const lead = t === GMO ? 'Only you hear this, no player does. While it plays you hear it instead of the players’ music.'
    : t !== 'all' && sil(dT) ? `${esc(tgtName(t))}’s music is stopped. ${t.startsWith('g:') ? 'They hear' : 'They hear'} nothing until you play something for them or send them back to everyone’s.`
    : t === 'all' ? `Everyone hears this${seatsOwn.length ? `, except ${seatsOwn.map(tgtName).map(esc).join(', ')}, who ${seatsOwn.length > 1 ? 'have' : 'has'} their own` : ''}.`
    : t.startsWith('g:') ? (docOf(t) ? `${esc(tgtName(t))} hear this together, instead of everyone’s music.` : `Pick a song or folder and ${esc(tgtName(t))} hear it together, in step.`)
    : docOf(t) ? (grpOfSeat(t) ? `${esc(tgtName(t))} hears this with ${esc(N.namesList ? N.namesList(grpOfSeat(t)) : grpOfSeat(t).map(tgtName).join(' & '))}. A change here gives ${esc(tgtName(t))} their own.` : `${esc(tgtName(t))} hears this instead of everyone’s music.`)
    : `${esc(tgtName(t))} hears everyone’s music. Pick a song or folder to give them their own.`;
  const who = gm ? `<div class="mu-who"><h4>Whose music</h4><div class="forwho"><button type="button" data-a="mu" data-v="tgt" data-k="all" aria-pressed="${!multi && t === 'all'}">${IC('users')}Everyone</button><button type="button" data-a="mu" data-v="tgt" data-k="${GMO}" aria-pressed="${!multi && t === GMO}">${IC('lock')}Only me${hasMusic(S.docs[GMO]) ? '<span class="mu-own" title="Your own music is set"></span>' : ''}</button>${groups().map(grpBtn).join('')}${N.seats().map(seatBtn).join('')}${N.seats().length > 2 ? `<button type="button" class="mu-multi" data-a="mu" data-v="multi" aria-pressed="${!!multi}">${IC(multi ? 'check' : 'plus')}${multi ? 'Done picking' : 'Several players'}</button>` : ''}</div>
    <p class="muted mu-p">${multi ? (inT.length > 1 && t !== 'all' ? `Together: ${esc(tgtName(t))}. ` : 'Tap the players who should hear the same music. ') + lead : lead}</p></div>` : '';
  let now = '';
  const own = !gm && t === 'me', ctl = gm || own, lock = mu.locked(v);
  if (n) {
    const {d, song:s} = n;
    now = `<div class="mu-now"><span class="mu-art big">${IC('music')}</span><span><b>${esc(s.name)}</b><small>${d.on ? 'Playing' : 'Paused'} · ${d.mode === 'dir' ? `${esc(dirName(d.dir))}${d.pick ? ' (your loop)' : ''}, song ${n.i + 1} of ${d.list.length}${d.shuf ? ', shuffled' : ''}` : 'on a loop'}</small></span></div>
      ${prog(v, t)}
      ${ctl ? `<div class="mu-ctl">${B('prev', 'Back', 'prev')}${d.on ? B('pause', own ? 'Pause' : 'Pause for everyone', 'pause', ' style="--s:52px"') : B('play', own ? 'Play' : 'Play for everyone', 'play', ' style="--s:52px"')}${B('next', 'Next song', 'next')}</div>
        ${pickL(d).length > 1 ? `<div class="seg" role="group" aria-label="Repeat"><button type="button" data-a="mu" data-v="loop" aria-pressed="${d.mode === 'song'}">Loop this song</button><button type="button" data-a="mu" data-v="through" aria-pressed="${d.mode === 'dir' && !d.shuf}">${d.pick ? 'Play the loop' : 'Play the folder'}</button><button type="button" data-a="mu" data-v="shuffle" aria-pressed="${d.mode === 'dir' && !!d.shuf}">Shuffle</button></div>` : ''}
        <label class="mu-vol"><span>Volume</span><input type="range" min="0" max="100" step="5" value="${d.vol ?? 80}" data-i="muVol" aria-label="Volume"><b>${d.vol ?? 80}</b></label>
        ${own ? `<button type="button" class="btn sm ghost" data-a="mu" data-v="stop">${IC('mstop')}Stop my music</button>`
          : t === 'all' ? `<button type="button" class="btn sm ghost" data-a="mu" data-v="stop">${IC('mstop')}Stop everyone’s music</button>`
          : t === GMO ? `<button type="button" class="btn sm ghost" data-a="mu" data-v="stop">${IC('mstop')}Stop your music</button>`
          : `<div class="row mu-stops"><button type="button" class="btn sm ghost" data-a="mu" data-v="silence">${IC('mstop')}Stop ${t.startsWith('g:') ? 'their' : esc(tgtName(t)) + '’s'} music</button><button type="button" class="btn sm ghost" data-a="mu" data-v="stop">${IC('users')}${t.startsWith('g:') ? 'All back' : 'Back'} to everyone’s music</button></div>`}` : ''}`;
  } else if (gm) now = t === 'all' ? `<p class="mu-lead">No music playing. Pick a song to loop, or play a whole folder.</p>`
    : t === GMO ? `<p class="mu-lead">Nothing playing just for you. Pick a song or a folder below.</p>`
    : sil(dT) ? `<div class="row mu-stops"><button type="button" class="btn sm ghost" data-a="mu" data-v="stop">${IC('users')}${t.startsWith('g:') ? 'All back' : 'Back'} to everyone’s music</button></div>` : '';
  else now = lock ? `<p class="mu-lead">No music right now.</p>` : mu.minstrel(v) ? `<p class="mu-lead">No music right now. Play something from your Minstrel folders below, just for you.</p>` : `<p class="mu-lead">No music right now.</p>`;
  const mine = `<div class="mu-mine"><h4>On this device</h4><div class="mu-mrow"><button type="button" class="btn sm${S.muted ? ' gold' : ''}" data-a="mu" data-v="mute" aria-pressed="${S.muted}">${IC(S.muted ? 'mute' : 'speaker')}${S.muted ? 'Muted' : 'Mute'}</button><label class="mu-vol" style="flex:1"><span>My volume</span><input type="range" min="0" max="100" step="5" value="${S.myVol}" data-i="muMyVol" aria-label="My volume"><b>${S.myVol}</b></label></div>
    ${hushed(S.hear && S.docs[S.hear]) ? `<div class="row"><button type="button" class="btn sm gold" data-a="mu" data-v="unhush">${IC('play')}Hear the music again</button><small class="muted">Stopped after a dramatic narration.</small></div>` : ''}
    <p class="muted mu-p">${N.mu.IOS ? 'iPhones set the loudness with their side buttons; mute works here.' : 'Only changes it for you.'} The music stops when you leave Norne.</p></div>`;
  /* Jake 2026-12-03: a player's Minstrel: the folders the GM showed them, played for themselves alone */
  const minst = !gm && mu.minstrel(v) ? `<div class="mu-minst"><h4>Your Minstrel<small>Folders ${esc(N.gmName ? N.gmName() : 'the GM')} shared with you. Only you hear what you play.</small></h4>
    ${lock ? `<div class="note mu-lockn">${IC('lock')}<span>${esc(N.gmName ? N.gmName() : 'The GM')} is playing music for you. Your Minstrel opens again when that music stops.</span></div>` : ''}${libHtml(v, true)}</div>` : '';
  return `${note}${up}${who}${now}${minst}${mine}${mu.canLib(v) ? `<div><h4>Music library<small>${gm ? 'Your songs, in folders' : 'Only you and the GM can change it'}</small></h4>${S.libReady || !N.muWatch ? libHtml(v) : '<p class="muted mu-p">Loading…</p>'}</div>` : ''}`;
};
mu.IOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/* ---------- taps and typing ---------- */
mu.act = (v, el) => {
  const ui = v.ui, c = el.dataset.v, k = el.dataset.k, gm = isGM(v);
  /* a player's own controls work their Minstrel ('me'), and only while the GM isn't playing music for them */
  const ch = gm ? (el.dataset.t || mu.tgt(v)) : 'me';
  if (!gm && ['play', 'pause', 'next', 'prev', 'stop', 'loop', 'through', 'playSong', 'playDir', 'shufDir', 'shuffle', 'back10', 'fwd10', 'pickGo', 'pickShuf'].includes(c) && (mu.locked(v) || (c !== 'playSong' && c !== 'playDir' && c !== 'shufDir' && c !== 'pickGo' && c !== 'pickShuf' && !S.docs.me))) return;
  if (c === 'unhush') { mu.hush(false); return; }
  if (!gm && !['toggle', 'tap', 'mute', 'fold', 'play', 'pause', 'next', 'prev', 'stop', 'loop', 'through', 'playSong', 'playDir', 'shufDir', 'shuffle', 'back10', 'fwd10', 'pick', 'pickTog', 'pickAll', 'pickGo', 'pickShuf'].includes(c)) return;
  switch (c) {
    case 'toggle': ui.pop = null; ui.sheet = ui.sheet === 'music' ? null : 'music'; S.note = ''; break;
    case 'tap': unlock(); sync(); return;
    /* Several players: each tap adds or takes out a player; two or more make a group that hears the same music */
    case 'tgt': if (ui.muMulti && /^p\d+$/.test(k)) { const l = grpOf(ch).filter(x => x !== 'all'); ui.muT = grpKey(l.includes(k) ? l.filter(x => x !== k) : [...l, k]); }
      else { ui.muT = k; ui.muMulti = false; } S.hear = null; break;
    case 'multi': ui.muMulti = !ui.muMulti; break;
    case 'mute': S.muted = !S.muted; ls.set('norne-music-mute', S.muted ? '1' : null); sync(); break;
    case 'play': case 'pause': case 'next': case 'prev': case 'stop': case 'loop': case 'through': case 'silence': cmd(ch, c); return;
    /* Jake 2026-12-03: the folders in the GM's order, and which players may play a folder themselves */
    case 'dirOrd': ui.muDOrd = !ui.muDOrd; ui.muOrd = null; break;
    case 'dirUp': case 'dirDown': { const L = S.lib.dirs, i = L.findIndex(d => d.id === k), j = i + (c === 'dirUp' ? -1 : 1); if (i < 0 || j < 0 || j >= L.length) return; [L[i], L[j]] = [L[j], L[i]]; saveLib(); break; }
    case 'pcs': ui.muPcs = ui.muPcs === k ? null : k; break;
    case 'dirPc': { const x = S.lib.dirs.find(d => d.id === k), st = el.dataset.s; if (!x || !st) return; const l = Array.isArray(x.pcs) ? x.pcs : (x.pcs = []), i = l.indexOf(st); if (i < 0) l.push(st); else l.splice(i, 1); if (!l.length) delete x.pcs; saveLib(); break; }
    case 'playSong': mu.playSong(ch, k); return;
    case 'playDir': mu.playDir(ch, k); return;
    case 'shufDir': mu.playDir(ch, k, null, true); return;
    /* Jake 2026-12-09, Select loop: tick some songs of a folder, then play only those on a loop (in order or shuffled).
       The last picks of each folder are kept on this device for next time */
    case 'pick': { if (ui.muPick && ui.muPick.k === k) { ui.muPick = null; break; } const was = (() => { try { return JSON.parse(ls.get('norne-music-pick') || '{}')[k] || []; } catch(e) { return []; } })();
      const there = inDir(k === '_' ? '' : k).map(s => s.id); ui.muPick = {k, ids:was.filter(id => there.includes(id))}; (ui.muOpen = ui.muOpen || {})[k] = true; ui.muOrd = null; break; }
    case 'pickTog': { const p = ui.muPick; if (!p) return; const i = p.ids.indexOf(k); if (i < 0) p.ids.push(k); else p.ids.splice(i, 1); break; }
    case 'pickAll': { const p = ui.muPick; if (!p) return; const l = inDir(k === '_' ? '' : k).map(s => s.id); p.ids = p.ids.length === l.length ? [] : l; break; }
    case 'pickGo': case 'pickShuf': { const p = ui.muPick; if (!p || !p.ids.length) return;
      try { const m = JSON.parse(ls.get('norne-music-pick') || '{}'); m[p.k] = p.ids; ls.set('norne-music-pick', JSON.stringify(m)); } catch(e) {}
      ui.muPick = null; mu.playDir(ch, k, null, c === 'pickShuf', p.ids); return; }
    case 'shuffle': cmd(ch, 'shuffle'); return;
    case 'back10': case 'fwd10': cmd(ch, 'skip', +el.dataset.sk || 0); return;
    case 'ord': ui.muOrd = ui.muOrd === k ? null : k; ui.muEdit = null; break;
    case 'ordUp': case 'ordDown': { const s0 = song(k); if (!s0) return; const l = inDir(s0.dir), i = l.indexOf(s0), j = i + (c === 'ordUp' ? -1 : 1); if (j < 0 || j >= l.length) return;
      [l[i], l[j]] = [l[j], l[i]]; l.forEach((x, n) => { x.o = n; }); saveLib();
      /* the folder playing in order right now follows the new order from the song it is on */
      if (isGM(v)) for (const [who, d] of Object.entries(S.docs)) if (d && d.mode === 'dir' && !d.shuf && (d.dir || '') === (s0.dir || '')) cmd(who, 'through');
      break; }
    /* Jake 2026-12-09: every folder starts folded; a tap opens it (kept open until folded again on this screen) */
    case 'fold': { const o = ui.muOpen = ui.muOpen || {}; o[k] = o[k] !== true; break; }
    
    case 'up': (ui.muOpen = ui.muOpen || {})[k || '_'] = true; pickSongs(fs => upload(fs, k)); return;
    case 'newDir': { const name = String(ui.muDir || '').trim(); if (!name) return; S.lib.dirs.push({id:'d' + uid(), name:name.slice(0, 40)}); ui.muDir = ''; saveLib(); break; }
    case 'ren': ui.muRen = ui.muRen === k ? null : k; ui.muRenName = null; break;
    case 'renGo': { const x = S.lib.dirs.find(d => d.id === k), name = String(ui.muRenName ?? '').trim(); if (x && name) { x.name = name.slice(0, 40); saveLib(); } ui.muRen = null; break; }
    case 'delDir': ui.muArm = 'd' + k; break;
    case 'delDirGo': { inDir(k).forEach(s => delSong(s.id)); S.lib.dirs = S.lib.dirs.filter(d => d.id !== k); ui.muArm = null; saveLib(); break; }
    case 'edit': ui.muEdit = ui.muEdit === k ? null : k; ui.muArm = null; break;
    case 'delSong': ui.muArm = k; break;
    case 'delSongGo': delSong(k); ui.muArm = null; ui.muEdit = null; break;
  }
  N.render(v);
};
mu.input = (v, el, i) => {
  if (i === 'muDir') v.ui.muDir = el.value;
  else if (i === 'muRen') v.ui.muRenName = el.value;
  else if (i === 'muSeek') { SEEKING = true; const r = el.closest('.mu-prog'), b = r && r.querySelector('.mu-tm b'); if (b) b.textContent = mmss(+el.value * 1000); el.style.setProperty('--p', (+el.value / Math.max(1, +el.max) * 100) + '%'); }
  else if (i === 'muVol' || i === 'muMyVol') { const b = el.parentNode.querySelector('b'); if (b) b.textContent = el.value; if (i === 'muMyVol') { S.myVol = +el.value; const d = S.hear && S.docs[S.hear]; if (d) A.volume = Math.max(0, Math.min(1, (d.vol ?? 80) / 100 * S.myVol / 100)); } }
};
mu.change = (v, el, i) => {
  const ch = isGM(v) ? mu.tgt(v) : mu.locked(v) ? null : 'me';
  if (i === 'muVol') { if (ch) cmd(ch, 'vol', +el.value); }
  else if (i === 'muSeek') { SEEKING = false; if (ch) cmd(ch, 'seek', +el.value * 1000); }
  else if (i === 'muMyVol') { S.myVol = +el.value; ls.set('norne-music-vol', String(S.myVol)); sync(); }
  else if (i === 'muMove') { const s = song(el.dataset.k); if (s) { s.dir = el.value; saveLib(); v.ui.muEdit = null; N.render(v); } }
};
})();
