/* Norne: sign-in and live sync with Firebase.
   Everything shared lives in Firestore. A document holds "units" (one character, one wiki entry, one map…)
   stored as JSON strings, so a change rewrites only the units that changed. The GM's device keeps the full
   copy in gm/* and writes a player-safe copy (no secrets, hidden maps, hidden entries or a fight being set up)
   to game/*. Players can only read game/*, their own chats and the pictures the GM has shared (firestore.rules).
   A fight started in a player's private chat goes to fights/<seat> instead of game/combat, so only that player sees it.
   Each chat can have its own fight at the same time: gm/combat keeps one unit per chat (table, dm-p1…). */
(function(){
const N = window.N, {esc, uid} = N;
const G = () => N.G;

const FB = {
  apiKey:'AIzaSyC-Cb6tsFEU16cwhDXwUkfM4ZJc3PSZheM',
  authDomain:'norne-93d1f.firebaseapp.com',
  projectId:'norne-93d1f',
  storageBucket:'norne-93d1f.firebasestorage.app',
  messagingSenderId:'356308704774',
  appId:'1:356308704774:web:69c28aeffc769cca482d87',
};
/* the GM's Google address; firestore.rules names the same one */
const GM_EMAIL = 'theusualsuspect41995@gmail.com'.toLowerCase();
const EMU = /[?&]emu=1\b/.test(location.search);
const isSeat = r => /^p\d+$/.test(r || '');
let F = null, db = null, auth = null, ME = null, started = false, live = false, V = null, CACHED = false;
N.me = () => ME;
N.MEMBERS = [];
const isGM = () => G().role === 'gm';

/* ---------- the gate in front of the app (sign-in, waiting, loading) ---------- */
function gate(body){
  N.gated = body || null;
  if (!V) return;
  /* (2026-12-13) Jack was left on "Opening the campaign book…" with no way out. If drawing the app throws while this
     screen is being taken away, the old screen used to stay up for good. Now the error is shown, with a way out. */
  try { N.render(V); }
  catch(e) {
    console.error(e);
    if (!body) { const at = String(e?.stack || '').split('\n').slice(0, 3).join(' ').replace(/https?:\/\/[^/]+\//g, '').slice(0, 260);
      N.gated = `<p>Norne opened the campaign but could not draw the screen.</p><p class="fine">${esc(String(e?.message || e)).slice(0, 200)}</p><p class="fine">${esc(at)}</p>${wayOut()}`;
      try { N.render(V); } catch(e2) { console.error(e2); } }
  }
}
/* the opening screen must never be a dead end: every step that can wait on the network or on this device's saved
   copy gets 12 seconds, then the screen says which step it is and offers Reload, Sign out and a clean start */
const OPENING = '<p class="fine">Opening the campaign book…</p>';
const STEPS = {code:'loading the app', account:'checking who is signed in', seat:'finding your seat at the table', campaign:'loading the campaign'};
let STEP = '', STEP_T = 0;
const wayOut = () => `<div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap"><button type="button" class="btn gold" data-a="appReload">Reload</button>${F && auth?.currentUser ? outBtn : ''}<button type="button" class="btn ghost" data-a="appWipe">Clear this device’s copy</button></div>`;
function opening(step){
  STEP = step; clearTimeout(STEP_T); if (N.gated !== OPENING) gate(OPENING);
  STEP_T = setTimeout(() => { if (STEP === step && N.gated === OPENING) gate(OPENING + `<p>This is taking longer than it should. It stopped while ${STEPS[step]}.</p>${wayOut()}`); }, 12000);
}
/* Never enumerate databases on this origin. Other apps may share the host. */
N.wipeDevice = () => leave(true);
N.gateHtml = body => `<div class="stars" aria-hidden="true"></div><div class="gate" role="dialog" aria-modal="true" aria-labelledby="gateT">
  <div class="gcard"><div class="gmark">${N.MARK}</div><h1 id="gateT">N<small>ORNE</small></h1>${body}</div></div>`;
const outBtn = '<button type="button" class="btn ghost" data-a="signOut">Sign out</button>';
const signInGate = (err='') => gate(`<p>Sign in to join the table.</p><button type="button" class="btn gold lg" data-a="signIn">Sign in with Google</button>${err?`<p class="fine" role="alert">${esc(err)}</p>`:''}<p class="fine">New players wait here until the GM lets them in.</p>`);
/* while a player switches character the old seat's listeners and saves are refused on purpose; stay quiet until the reload */
let SWITCHING = false, OUT = false;
function fail(err){
  if (SWITCHING || OUT) { console.warn('switching', err?.code); return; }
  console.error(err);
  const why = err?.code === 'resource-exhausted' ? 'The database reached its limit. Sync may be paused. Keep this tab open if you have unsaved changes.' :
    err?.code === 'permission-denied' ? 'The campaign’s database refused the request. If you set Norne up, check that the security rules are published.' : 'Something went wrong while opening the campaign. Check your connection and reload the page.';
  if (started) return syncErr(why);
  gate(`<p>${esc(why)}</p>${outBtn}`);
}
function syncErr(t){ if (SWITCHING || OUT) return; if (V) N.toast(V, t); N.renderAll(); }

/* ---------- documents made of units ---------- */
const KNOWN = new Map(), LOADED = new Set();
const dref = path => F.doc(db, ...path.split('/'));
const SAVING = new Set();
let failedWrites = 0, refused = false;
function track(pr, rejected){
  const done = pr.then(() => true, err => {
    failedWrites++; if (rejected) rejected(err);
    console.error(err);
    syncErr(err?.code === 'permission-denied' ? 'A change wasn’t saved: you don’t have permission for it.' : err?.code === 'invalid-argument' ? 'A change wasn’t saved: the database refused it as too big.' : 'A change wasn’t saved. Check your connection and try again.');
    return false;
  });
  SAVING.add(done); done.then(() => SAVING.delete(done));
  return done;
}
/* Stage changes to the GM originals and their player copies. Preflight the whole set before
   touching the comparison cache, including image visibility that goes with published pages. */
let publication = null;
const pendingUnits = new Map(), pendingCardWrites = new Map();
const payingUnits = new Map();
// An early watch of just the transaction's gold changes must not replace an
// unsent NPC or scene edit. PC documents already rebase edits in mergeChars.
function applyPayoutWatch(path, before, units){
  const row = payingUnits.get(path);
  if (!row || !before || isCardDoc(path) || Object.keys(before).length !== Object.keys(units).length ||
      Object.keys(before).some(k => units[k] !== (row.after[k] ?? before[k]))) return false;
  for (const purse of row.purses) {
    const o = purse.find();
    if (o && purse.net && balance(o) === purse.before) o.gold = purse.before + purse.net;
  }
  return true;
}
function submitUnits(rows, images = new Map()){
  if (!rows.length && !images.size) return;
  const batch = rows.length + images.size > 1 ? F.writeBatch(db) : null;
  let write;
  const put = (path, data) => {
    if (batch) batch.set(dref(path), data, {merge:true});
    else write = F.setDoc(dref(path), data, {merge:true});
  };
  try {
    for (const r of rows) put(r.path, r.ch);
    for (const [id, pic] of images) put('mapimgs/' + id, pic.fields);
    if (batch) write = batch.commit();
  } catch(e) { write = Promise.reject(e); }
  const done = track(write, () => {
    for (const {path, ch, nu, before} of rows) {
      const u = KNOWN.get(path)?.units;
      if (!u) continue;
      // Retain a newer local write or remote value. A rollback snapshot may already have arrived.
      for (const k of Object.keys(ch)) if (u[k] === nu[k]) {
        if (k in before) u[k] = before[k]; else delete u[k];
      }
    }
    for (const [id, pic] of images) if (MVIS.get(id) === pic.key) MVIS.delete(id);
  });
  for (const r of rows) {
    KNOWN.get(r.path).units = r.nu;
    pendingUnits.set(r.path, done);
    const cards = isCardDoc(r.path) ? Object.keys(r.ch).filter(id => r.nu[id]) : [];
    for (const id of cards) pendingCardWrites.set(id, done);
    done.then(ok => {
      if (pendingUnits.get(r.path) === done) pendingUnits.delete(r.path);
      for (const id of cards) if (pendingCardWrites.get(id) === done) {
        pendingCardWrites.delete(id);
        if (ok) acceptCard(r, id);
      }
    });
  }
  for (const [id, pic] of images) MVIS.set(id, pic.key);
}
function publishPicture(id, key, fields){
  if (MVIS.get(id) !== key) publication.images.set(id, {key, fields});
}
/* write the units that differ from what the server last had; partial leaves other units alone */
function writeUnits(path, units, partial){
  if (!LOADED.has(path)) return;
  const k = KNOWN.get(path), ch = {}, nu = {...k.units}; let n = 0;
  for (const [key, v] of Object.entries(units)) { const j = JSON.stringify(v); if (nu[key] !== j) { ch[key] = j; nu[key] = j; n++; } }
  if (!partial) for (const key of Object.keys(nu)) if (!(key in units)) { ch[key] = F.deleteField(); delete nu[key]; n++; }
  if (!n) return;
  // A purse is a field inside a serialized card. Don't send its previous balance
  // with a local edit while a payout transaction is waiting for confirmation.
  const held = payingUnits.get(path);
  if (held && Object.keys(ch).some(key => key in held.before)) {
    refused = true;
    if (publication) { publication.blocked = true; return; }
    for (const key of Object.keys(held.before)) if (key in ch) { delete ch[key]; nu[key] = k.units[key]; n--; }
    if (!n) return;
  }
  /* the database keeps at most 1 MiB in one document and refuses the whole save past that. Saying so (and trying again
     on the next change) beats a "check your connection" while the change quietly never arrives */
  if (tooBig(path, nu)) { refused = true; if (publication) publication.blocked = true; return; }
  const row = {path, ch, nu, before:k.units};
  if (publication) publication.rows.push(row);
  else submitUnits([row]);
}
const BIGW = new Map();
function tooBig(path, units){
  let len = 0; for (const [key, j] of Object.entries(units)) len += key.length + j.length + 2;
  if (len * 3 < 1000000) return false;
  let b = 0; const te = new TextEncoder(); for (const [key, j] of Object.entries(units)) b += te.encode(key).length + te.encode(j).length + 2;
  if (b < 1048000) return false;
  const now = Date.now(); if (now - (BIGW.get(path) || 0) > 60000) { BIGW.set(path, now);
    const what = /wiki/.test(path) ? 'The wiki' : /maps/.test(path) ? 'The maps' : /chars|parties/.test(path) ? 'The character sheets' : /npcs/.test(path) ? 'The NPC cards' : /news/.test(path) ? 'The newspapers' : 'Part of the campaign';
    syncErr(`${what} got too big to save (${Math.round(b / 1024)} KB, the most is 1024 KB). The last change wasn’t saved: make something there shorter, then change it again.`); }
  return true;
}
/* listen to a document; apply(units) runs only when it really changed.
   soft: a refusal (security rules not published yet) leaves it unloaded instead of stopping the app */
const DENIED = new Set();
/* Start-up reads the copy this device kept from last time (fast), then the server's newer copy follows.
   STALE holds what hasn't heard from the server yet since the page opened; until it is empty the app
   saves nothing but chat messages, so an old copy never overwrites a change made on another device. */
const STALE = new Set(), MD = {includeMetadataChanges:true};
function unconfirmed(key){
  if (live && !deferredBase) deferredBase = draftSnapshot();
  STALE.add(key);
}
function heard(key, fromCache){
  if (fromCache && !SERVED.has(key)) return unconfirmed(key);
  SERVED.add(key);
  if (STALE.delete(key) && !STALE.size && live) { queueSync(); changed(); warmed(); if (pendingLooks.size) setTimeout(takeHandoffs, 0); }
}
function warmed(){ if (live && !STALE.size && CACHED) try { localStorage.setItem(WKEY(), '1'); } catch(e) {} }
const SERVED = new Set();
/* WARM: this device has a copy from an earlier visit (set once everything has come from the server) */
let WARM = false;
const WKEY = () => 'norne-warm-' + ME.uid;
function listenDoc(path, apply, soft){
  return new Promise(res => {
    F.onSnapshot(dref(path), MD, snap => {
      heard(path, snap.metadata.fromCache);
      /* a device that has kept nothing yet waits for the server rather than start from nothing */
      if (snap.metadata.fromCache && !WARM && !LOADED.has(path)) return;
      const units = {}; for (const [key, j] of Object.entries(snap.data() || {})) if (typeof j === 'string') units[key] = j;
      const prev = KNOWN.get(path), same = prev && Object.keys(prev.units).length === Object.keys(units).length && Object.entries(units).every(([key, j]) => prev.units[key] === j);
      KNOWN.set(path, {units:{...units}});
      const first = !LOADED.has(path); LOADED.add(path); DENIED.delete(path);
      if (first || !same) {
        if (deferredBase) saveDeferred();
        rebasingSnapshot = !!deferredBase;
        try { if (!applyPayoutWatch(path, prev?.units, units)) apply(units); } finally { rebasingSnapshot = false; }
        if (deferredBase) rebaseDeferred();
        if (!first) changed();
      }
      res();
    }, err => {
      // A listener can stop after giving us cached data. An error is not a server
      // snapshot. Keep edits local instead of republishing an outdated campaign.
      if (!soft || err?.code === 'resource-exhausted') unconfirmed(path);
      else heard(path, false);
      /* a document that could be read and now can't (a player moved out of a party, a group chat they left): the listener is
         over, so forget it; put back in later, it is listened to afresh instead of staying blank until a reload */
      if (soft) { console.warn(path, err?.code); const had = LOADED.has(path); DENIED.add(path); LOADED.delete(path);
        if (had) { PARTY_ON.delete(path); FIGHT_ON.delete(path); ONLY_ON.delete(path); KNOWN.delete(path); } res(); } else { fail(err); res(); } });
  });
}
const vals = u => Object.values(u).map(j => JSON.parse(j));
const byO = (a,b) => (a.o ?? 0) - (b.o ?? 0);
const asUnits = (arr, pub) => Object.fromEntries(arr.map((x,i) => [x.id, pub ? pub(x,i) : {...x, o:i}]).filter(e => e[1]));

/* ---------- messages: one document each, tagged with who may read them ---------- */
const MKNOWN = new Map(), MDOCS = new Map();
const pendingGames = new Map();
function trackMessage(m, write){
  const done = track(write);
  if (!m.mg || !isGM()) return;
  pendingGames.set(m.id, done);
  done.then(() => { if (pendingGames.get(m.id) === done) pendingGames.delete(m.id); });
}
/* what each message looked like when last saved or loaded, to see which ones changed. A picture sent in a message, or the
   face on a line (pic.u, pt), can be a few hundred KB of text: those are kept aside and compared as they are (the same
   text is found equal at once) instead of being written out again for every message on every save */
const MBIG = new Map(), BIG = 1500;
const bigOf = m => { const u = m.pic && typeof m.pic.u === 'string' && m.pic.u.length > BIG ? m.pic.u : null, pt = typeof m.pt === 'string' && m.pt.length > BIG ? m.pt : null;
  return u || pt ? [u, pt] : null; };
// Independently written reaction and move fields must never mark an unsent text edit as saved.
const mKey = (m, b) => {
  if (!b && !m.rx && !m.mv) return JSON.stringify(m);
  const {rx, mv, ...c} = m;
  if (b?.[0]) c.pic = {...m.pic, u:'\u0001'};
  if (b?.[1]) c.pt = '\u0001';
  return JSON.stringify(c);
};
const mSame = (m, b, j) => { if (MKNOWN.get(m.id) !== j) return false; const k = MBIG.get(m.id); return !b ? !k : !!k && k[0] === b[0] && k[1] === b[1]; };
const mSet = (id, m, b = bigOf(m), j = mKey(m, b)) => { MKNOWN.set(id, j); if (b) MBIG.set(id, b); else MBIG.delete(id); };
const mDel = id => { MKNOWN.delete(id); MBIG.delete(id); };
/* a group chat's messages are readable by its members (the GM reads everything) */
const audOf = ch => ch === 'table' ? ['*'] : ch === 'gm' ? ['gm'] : ch.startsWith('grp-') ? ((N.grpOf(ch)?.seats || []).length ? [...N.grpOf(ch).seats] : ['gm']) : [ch.slice(3)];
function syncMsgs(messages = G().msgs){
  if (!LOADED.has('msgs')) return;
  for (const m of messages) {
    /* a player never saves the GM chat, or a line someone else wrote that is already saved (other than a roll) */
    if (!isGM() && (m.ch === 'gm' || (m.by !== G().role && MKNOWN.has(m.id) && !m.roll))) continue;
    const b = bigOf(m), j = mKey(m, b); if (mSame(m, b, j)) continue;
    const fresh = !MKNOWN.has(m.id), was = MKNOWN.get(m.id);
    /* reactions are written on their own (saveRx), so a message saved again never overwrites someone else's */
    mSet(m.id, m, b, j); const {roll, rx, mv, ...rest} = m;
    /* a message already saved keeps who may read it: a member added later without the chat's history never gets it
       back because someone invoked on an old roll or the GM fixed a typo */
    const aud = !fresh && MDOCS.get(m.id)?.aud || audOf(m.ch);
    const body = {...rest, aud, roll:roll ? JSON.stringify(roll) : null};
    /* the GM fixing a saved message replaces each field whole: a merge would keep parts the GM took out
       (an edited scene kept its old neighborhood, or a location the GM stopped sharing, on the players' maps) */
    if (!fresh && isGM()) {
      let old = {}; try { old = JSON.parse(was) || {}; } catch(e) {}
      for (const k of Object.keys(old)) if (!(k in body) && k !== 'rx' && k !== 'mv') body[k] = F.deleteField();
      trackMessage(m, F.updateDoc(dref('msgs/' + m.id), body));
      if (oldMsg(m.t)) N.histNote('i', m.id);
      continue;
    }
    trackMessage(m, F.setDoc(dref('msgs/' + m.id), {...body, ...(fresh && rx ? {rx} : {})}, {merge:true})
      .then(() => { if (fresh && N.pushOut) try { N.pushOut(m); } catch(e) { console.warn('push', e); } }));
  }
}
function applyMsgDocs(ids, removed){
  const local = new Map(G().msgs.map(m => [m.id, m]));
  for (const id of removed) { local.delete(id); mDel(id); }
  for (const id of ids) {
    const d = MDOCS.get(id); if (!d) continue;
    const {aud, roll, ...m} = d; if (roll) m.roll = JSON.parse(roll);
    for (const k of Object.keys(m)) if (m[k] === null) delete m[k];
    const j = JSON.stringify(m), old = local.get(id);
    if (old && JSON.stringify(old) === j) { mSet(id, old); continue; }
    // Reapply only unsent fields on top of the new snapshot. In particular an incoming reaction
    // can arrive during the save delay of a text edit.
    const was = MKNOWN.get(id), big = MBIG.get(id);
    let pending = null;
    if (old && was && !mSame(old, bigOf(old), mKey(old, bigOf(old)))) {
      const original = JSON.parse(was);
      if (big?.[0]) original.pic.u = big[0];
      if (big?.[1]) original.pt = big[1];
      const {rx, mv, ...body} = old;
      pending = differences(original, body);
    }
    mSet(id, m);
    if (pending) applyFields(m, pending);
    local.set(id, m);
  }
  G().msgs = [...local.values()].sort((a,b) => a.t - b.t || (a.id < b.id ? -1 : 1));
  N.invalidateScenes(); N.invalidateActions?.();
  if (!isGM() && GROUPS_DONE) setGroups();
}
let messagesCurrent = false;
/* ---------- reading the chat without re-reading all of it ----------
   The database's free plan allows 50,000 document reads a day, and it counts a listener that comes back after more than
   30 minutes away (a phone woken up, a laptop opened) as reading every document it covers again. Listening to the whole
   chat history (7,000+ messages for the GM) used the day up after a handful of wake-ups.
   So a device with a copy of the chat listens live only to messages from the last two days (WIN) or since it last heard
   from the server, whichever is earlier, and takes the older ones from its own copy. It reads the whole history from the
   server once a week, on its first visit, or when its copy is missing messages.
   Old messages that change (the GM edits or deletes one, wipes a chat, gives a player a chat's history) are announced in
   game/hist: l is a list of [time, 'i', message id] (fetch that message again) and [time, 'c', chat] (that chat was
   wiped before time), cut the time of the newest entry dropped from the list, full the time everyone must re-read
   everything, ff.<seat> the same for one seat. A device keeps in localStorage (HREC) when it last read everything (full),
   last heard from its live listener (seen), the newest game/hist entry it has applied (hx), how many messages it had (n),
   and the messages it knows are gone (gone) so its own copy can't bring them back. */
const WIN = 2 * 864e5, WEEK = 7 * 864e5, HOUR = 36e5;
let HREC = null, HIST = null, HIST_BUSY = false, MSG_CUT = 0;
const HKEY = () => 'norne-hist-' + ME.uid + '-' + G().role;
function histSave(){ if (HREC) try { localStorage.setItem(HKEY(), JSON.stringify(HREC)); } catch(e) {} }
const goneOf = () => { const ids = new Set(), chats = []; for (const x of HREC?.gone || []) { if (Array.isArray(x)) chats.push(x); else ids.add(x); } return {ids, chats}; };
function isGone(id, d, G0 = goneOf()){ return G0.ids.has(id) || G0.chats.some(([ch, t]) => d.ch === ch && (d.t || 0) < t); }
function addGone(x){ if (!HREC) return; HREC.gone = [...(HREC.gone || []).filter(y => JSON.stringify(y) !== JSON.stringify(x)), x].slice(-1000); }
function msgQueries(){
  const col = F.collection(db, 'msgs');
  return isGM() ? [col] : [F.query(col, F.where('aud', 'array-contains', '*')), F.query(col, F.where('aud', 'array-contains', G().role))];
}
/* one live query: the GM's whole list or a player's '*' or seat list, from cut on (cut 0: everything) */
function watchMsgs(q, n, cut, onFirst, onRefused){
  let first = true;
  const live = cut ? F.query(q, F.where('t', '>=', cut)) : q;
  return F.onSnapshot(live, MD, snap => {
    const key = 'msgs' + n, cached = snap.metadata.fromCache;
    if (isGM()) messagesCurrent = !cached && !snap.metadata.hasPendingWrites;
    /* messages that arrive with the server's first answer came while this device was away: no pings for them */
    const quiet = !SERVED.has(key);
    heard(key, cached);
    if (!cached && HREC) { const now = Date.now(); if (now - (HREC._w || 0) > 60000) { HREC.seen = now; HREC.n = MDOCS.size; HREC._w = now; histSave(); } }
    if (cached && !WARM && quiet) return;
    if (!first && !snap.docChanges().length) return;
    const ids = [], removed = [];
    const news = LOADED.has('msgs') && !quiet ? snap.docChanges().filter(c => c.type === 'added' && !MKNOWN.has(c.doc.id)).map(c => c.doc.id) : [];
    // A cold start can skip a cached result and then get a metadata-only confirmation.
    const changes = first ? snap.docs.map(doc => ({type:'added', doc})) : snap.docChanges();
    changes.forEach(c => { if (c.type === 'removed') { MDOCS.delete(c.doc.id); removed.push(c.doc.id); } else { MDOCS.set(c.doc.id, c.doc.data()); ids.push(c.doc.id); } });
    if (ids.length || removed.length) applyMsgDocs(ids, removed);
    if (news.length && N.notifyMsgs) N.notifyMsgs(news.map(id => G().msgs.find(m => m.id === id)).filter(Boolean));
    if (first) { first = false; onFirst(); } else if (ids.length || removed.length) changed();
  }, err => {
    /* a player's live list needs a database index (aud + t); until it exists, listen to everything as before */
    if (cut && err?.code === 'failed-precondition' && onRefused) { console.warn('msgs index', err?.message); onRefused(); return; }
    LOADED.delete('msgs'); unconfirmed('msgs' + n); fail(err); if (first) { first = false; onFirst(); }
  });
}
/* the older messages, from this device's copy or (everything) from the server; true when it worked */
async function loadHistory(server, any){
  const qs = msgQueries(), got = new Map();
  for (const q of qs) for (const d of (await (server ? F.getDocsFromServer(q) : F.getDocsFromCache(q))).docs) got.set(d.id, d.data());
  const G0 = goneOf(), ids = [], removed = [];
  if (!server) for (const [id, d] of [...got]) if (isGone(id, d, G0)) got.delete(id);
  if (!server && !any && HREC?.n && got.size < HREC.n - Math.max(1, Math.floor(HREC.n / 100))) return false; // the device's copy lost messages: read everything
  /* a full read is the truth: what this device had from before the live window and the server no longer has is gone */
  if (server) for (const [id, d] of MDOCS) if (!got.has(id) && (d.t || 0) < MSG_CUT) removed.push(id);
  for (const [id, d] of got) { MDOCS.set(id, d); ids.push(id); }
  for (const id of removed) MDOCS.delete(id);
  if (ids.length || removed.length) applyMsgDocs(ids, removed);
  if (server) { const now = Date.now(); HREC = {full:now, seen:HREC?.seen || now, hx:histTop(), n:MDOCS.size, gone:[]}; histSave(); }
  return true;
}
const histTop = () => Math.max(HIST?.cut || 0, ...(HIST?.l || []).map(e => e[0]));
async function fullRefresh(){
  if (HIST_BUSY) return; HIST_BUSY = true;
  try { await loadHistory(true); changed(); } catch(e) { console.warn('msgs history', e?.code); } finally { HIST_BUSY = false; }
}
/* game/hist changed: re-fetch the old messages it names, or read everything again when told to */
async function applyHist(){
  if (!HREC || !HIST || HIST_BUSY || !LOADED.has('msgs')) return;
  const ff = HIST.ff?.[G().role] || 0;
  if ((HIST.full || 0) > HREC.full || ff > HREC.full || (HIST.cut || 0) > HREC.hx) return fullRefresh();
  const todo = (HIST.l || []).filter(e => e[0] > HREC.hx);
  if (!todo.length) return;
  HIST_BUSY = true;
  try {
    const ids = [], removed = [];
    for (const [, kind, key] of todo) {
      if (kind === 'c') { const at = todo.find(e => e[1] === 'c' && e[2] === key)[0]; addGone([key, at]); for (const [id, d] of MDOCS) if (d.ch === key && (d.t || 0) < at) { MDOCS.delete(id); removed.push(id); } continue; }
      let d = null;
      try { const s = await F.getDoc(dref('msgs/' + key)); d = s.exists() ? s.data() : null; } catch(e) { if (e?.code !== 'permission-denied') throw e; }
      if (d) { MDOCS.set(key, d); ids.push(key); } else if (MDOCS.has(key)) { MDOCS.delete(key); removed.push(key); addGone(key); } else addGone(key);
    }
    if (ids.length || removed.length) { applyMsgDocs(ids, removed); changed(); }
    HREC.hx = Math.max(HREC.hx, ...todo.map(e => e[0])); histSave();
  } catch(e) { console.warn('msgs hist', e?.code); } finally { HIST_BUSY = false; }
}
/* the GM's devices announce changes to messages older than the live window (with a few hours to spare for clocks) */
let HNOTE = [], HFF = {}, HNOTE_T = 0;
const oldMsg = t => (t || 0) < Date.now() - WIN + 6 * HOUR;
N.histNote = (kind, key) => {
  if (!isGM() || N.TEST || !F || !CACHED) return;
  HNOTE.push([Date.now(), kind, key]);
  clearTimeout(HNOTE_T); HNOTE_T = setTimeout(histFlush, 1500);
};
N.histFull = seats => { if (!isGM() || N.TEST || !F || !CACHED) return; for (const s of seats) HFF[s] = Date.now(); clearTimeout(HNOTE_T); HNOTE_T = setTimeout(histFlush, 1500); };
function histFlush(){
  const add = HNOTE, ff = HFF; HNOTE = []; HFF = {};
  if (!add.length && !Object.keys(ff).length) return;
  let l = [...(HIST?.l || []), ...add], cut = HIST?.cut || 0;
  if (l.length > 300) { cut = Math.max(cut, l[l.length - 301][0]); l = l.slice(-300); }
  const body = {l, cut, ff:{...(HIST?.ff || {}), ...ff}};
  HIST = {...(HIST || {}), ...body};
  track(F.setDoc(dref('game/hist'), body, {merge:true}));
}
function listenHist(){
  try { F.onSnapshot(dref('game/hist'), snap => {
    if (snap.metadata.fromCache) return;
    const d = snap.exists() ? snap.data() : {};
    HIST = {l:Array.isArray(d.l) ? d.l : [], cut:d.cut || 0, full:d.full || 0, ff:d.ff || {}};
    applyHist();
  }, e => console.warn('hist', e?.code)); } catch(e) { console.warn('hist', e); }
}
function listenMsgs(){
  const qs = msgQueries();
  const delta = CACHED && !!F.getDocsFromCache && !!F.getDocsFromServer;
  /* no device copy (private browsing): listen to everything, as before */
  if (!delta) return new Promise(res => { let waiting = qs.length; qs.forEach((q, n) => watchMsgs(q, n, 0, () => { if (--waiting === 0) { LOADED.add('msgs'); res(); } else changed(); })); });
  try { HREC = JSON.parse(localStorage.getItem(HKEY()) || 'null'); } catch(e) { HREC = null; }
  const now = Date.now();
  const fresh = WARM && HREC && now - HREC.full < WEEK && now - HREC.seen < WEEK;
  MSG_CUT = Math.min(now - WIN, (fresh ? HREC.seen : now) - HOUR);
  listenHist();
  return (async () => {
    let ok = false;
    if (fresh) try { ok = await loadHistory(false); } catch(e) { console.warn('msgs copy', e?.code); }
    /* offline, or the day's reads used up: show whatever this device kept */
    if (!ok) try { await loadHistory(true); } catch(e) { console.warn('msgs history', e?.code); if (WARM) try { await loadHistory(false, true); } catch(e2) {} }
    await new Promise(res => {
      let waiting = qs.length;
      const done = () => { if (--waiting === 0) { LOADED.add('msgs'); res(); applyHist(); } else changed(); };
      qs.forEach((q, n) => { let off = null, fell = false;
        off = watchMsgs(q, n, MSG_CUT, done, () => { if (fell) return; fell = true; try { off && off(); } catch(e) {} watchMsgs(q, n, 0, done); }); });
    });
  })();
}
/* each person's reactions on a message are their own field (rx.<seat>), so two people reacting at once both count */
N.saveRx = (m, who) => {
  if (!F || !MKNOWN.has(m.id)) return;
  const l = (m.rx || {})[who];
  track(F.updateDoc(dref('msgs/' + m.id), new F.FieldPath('rx', who), l && l.length ? l : F.deleteField()));
  if (oldMsg(m.t)) N.histNote('i', m.id);
};
/* Jake 2026-12-10, minigames (js/games.js): what each player does in a game is their own field (mv.<seat>), written alone */
N.saveMv = (m, who) => {
  if (!F || !MKNOWN.has(m.id)) return;
  const x = (m.mv || {})[who];
  track(F.updateDoc(dref('msgs/' + m.id), new F.FieldPath('mv', who), x ? x : F.deleteField()));
  if (oldMsg(m.t)) N.histNote('i', m.id);
};
/* the GM can take any message back (an undone scene change); a player only their own typed words, pictures and GIFs */
N.delMsg = id => {
  const g = G(), i = g.msgs.findIndex(m => m.id === id); if (i < 0) return;
  const m = g.msgs[i], own = !isGM() && m.by === g.role && (N.ownDelKinds || []).includes(m.kind);
  g.msgs.splice(i, 1); N.invalidateScenes(); N.invalidateActions?.();
  if ((isGM() || own) && MKNOWN.has(id)) { mDel(id); MDOCS.delete(id); track(F.deleteDoc(dref('msgs/' + id))); if (oldMsg(m.t)) N.histNote('i', id); }
};

/* A bulk delete must still match the exact messages the GM reviewed. A count alone
   misses in-place edits and a deleted line replaced by a new one. */
N.chatReady = () => isGM() && N.campaignReady() && (N.TEST || (messagesCurrent && LOADED.has('msgs') && !OUT));
N.chatMatches = (ch, lines) => {
  if (!ch || !Array.isArray(lines) || !N.chatReady() || N.allFights()[ch]) return false;
  let n = 0;
  for (const m of G().msgs) if (m.ch === ch) {
    if (JSON.stringify(m) !== lines[n++] || (!N.TEST && MDOCS.get(m.id)?.ch !== ch)) return false;
  }
  return lines.length === n;
};
N.wipeChat = (ch, lines) => {
  if (!N.chatMatches(ch, lines)) return false;
  return deleteChat(ch);
};
function deleteChat(ch){
  const g = G(), gone = g.msgs.filter(m => m.ch === ch); if (!gone.length) return 0;
  g.msgs = g.msgs.filter(m => m.ch !== ch); N.invalidateScenes(); N.invalidateActions?.();
  if (!N.TEST) {
    const ids = gone.map(m => m.id); ids.forEach(id => { mDel(id); MDOCS.delete(id); });
    for (let i = 0; i < ids.length; i += 400) { const b = F.writeBatch(db); ids.slice(i, i + 400).forEach(id => b.delete(dref('msgs/' + id))); track(b.commit()); }
    if (gone.some(m => oldMsg(m.t))) N.histNote('c', ch);
  }
  return gone.length;
}

/* ---------- group chats: one document each (groups/<id>: name, seats). Players see only the groups they are in. ---------- */
let GROUPS_OK = false, GROUPS_DONE = false;
/* characters arrive from game/chars plus each party document this person can read */
/* spare (GM only): the parties/<id> documents of group chats that are not parties now (a Solo party whose player moved on,
   a party switched off). The card a player had there stays in that document, so it is never really gone */
const CH = {base:{}, party:{}, spare:{}};
const HEALED = new Set();
// Keep a normalized baseline for each editable card. A snapshot delivers an entire document
// even when a different character changed. Reapply local edits field by field, including deletions.
const CARD_BASE = new Map();
const isCardDoc = path => path === 'game/chars' || path.startsWith('parties/');
function differences(before, after){
  const changed = {};
  for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const j = JSON.stringify(after[k]);
    if (JSON.stringify(before[k]) !== j) changed[k] = j ?? null;
  }
  return changed;
}
function applyFields(obj, changes){
  for (const [key, value] of Object.entries(changes)) {
    if (value === null) delete obj[key]; else obj[key] = JSON.parse(value);
  }
}
function acceptCard({nu, path}, id){
  const c = JSON.parse(nu[id]), party = N.partyOf(c.player);
  if ((party ? 'parties/' + party.id : 'game/chars') === path) CARD_BASE.set(id, JSON.stringify(N.decorate(c)));
}
function pendingCards(){
  const result = {};
  for (const [id, before] of CARD_BASE) {
    const c = G().chars[id];
    if (c && (isGM() || c.player === G().role) && JSON.stringify(c) !== before) {
      const changes = differences(JSON.parse(before), c);
      if (Object.keys(changes).length) result[id] = changes;
    }
  }
  return result;
}
function mergeChars(){
  // The deferred replay below needs the actual incoming fields for a three-way comparison.
  const edits = rebasingSnapshot ? {} : pendingCards();
  const all = {...CH.base};
  for (const [party, cards] of Object.entries(CH.party)) for (const [key, j] of Object.entries(cards)) {
    // During a move two copies can briefly exist. Prefer the current seat's party.
    const seat = /^pc\d+$/.test(key) ? 'p' + key.slice(2) : JSON.parse(j).player;
    if (N.partyOf(seat)?.id === party) all[key] = j;
  }
  const g = G(), prev = g.chars || {}, next = Object.fromEntries(Object.entries(all).map(([k, j]) => [k, N.decorate(JSON.parse(j))]));
  /* the GM never loses a seated player's card just because its document moved (party made, changed, deleted or
     switched off): without this the card vanished here, ensureChars made a blank one and the save wrote the blank over it */
  if (isGM()) for (const s of N.seats()) { const id = g.P[s]?.char; if (id && !next[id] && prev[id]) next[id] = prev[id]; }
  /* 2026-12-03 Sylvaris: a player moved in or out of a party has their card change documents (game/chars <-> parties/<id>).
     Between the old one going and the new one arriving this device had no card at all, and Norne took that for "not let in
     yet": the whole app was replaced by the "You're in… Sign out" screen, for as long as the GM's save took (minutes when
     every message of the party was re-saved first, for good when the day's database allowance ran out halfway).
     The card this device already shows stays until the moved copy arrives. */
  else { const id = 'pc' + String(g.role).slice(1); if (isSeat(g.role) && !next[id] && prev[id]) next[id] = prev[id]; }
  /* 2026-11-28 Sylvaris: moved into a party, the copy to the new party never landed, so Norne made a blank card there
     while the real one sat in his old Solo chat's document. A seated card that is missing or blank (and not emptied on
     purpose with Delete card) comes back from any other document that still has the filled-in card; the next save puts
     it where it belongs */
  if (isGM() && charsReady()) for (const s of N.seats()) {
    const id = g.P[s]?.char, cur = id && next[id]; if (!id || (cur && (cur.built || cur.cleared))) continue;
    const found = [CH.base, ...Object.values(CH.party), ...Object.values(CH.spare)].map(u => u && u[id]).filter(Boolean)
      .map(j => { try { return JSON.parse(j); } catch(e) { return null; } }).filter(c => c && c.built && c.id === id)
      .sort((a, b) => JSON.stringify(b).length - JSON.stringify(a).length)[0];
    if (!found) continue;
    next[id] = N.decorate(found);
    if (!HEALED.has(id)) { HEALED.add(id); console.warn('card put back', id); setTimeout(() => { if (V) N.toast(V, `${found.short || found.name}’s card was missing and has been put back.`); queueSync(); }, 0); }
  }
  for (const [id, c] of Object.entries(next)) {
    if (!pendingCardWrites.has(id) || !CARD_BASE.has(id)) CARD_BASE.set(id, JSON.stringify(c));
    if (edits[id] && !c.cleared) applyFields(c, edits[id]);
  }
  g.chars = next;
  nameSeats(); keepSeatCard();
  if (pendingLooks.size) setTimeout(takeHandoffs, 0);
  if (isGM() && N.lvlNotes) setTimeout(N.lvlNotes, 0);
  if (isGM() && N.debtNotes) setTimeout(N.debtNotes, 0);
  if (isGM() && N.tl) setTimeout(N.tl.notes, 0);
  if (isGM() && N.loreNotes) setTimeout(N.loreNotes, 0);
}
/* Maker leaves each completed launch on this device. Consume only a matching card write,
   after Firestore confirms it. A blocked, rejected or oversized save remains retryable. */
const MAKER_OUT = 'norne-maker-out', pendingLooks = new Set(), activeLooks = new Map();
function takeHandoffs(){
  if (N.TEST || OUT || !ME) return;
  const keys = new Set([MAKER_OUT, ...pendingLooks]);
  try { for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i); if (key?.startsWith(MAKER_OUT + '-')) keys.add(key);
  } } catch(e) {}
  for (const key of keys) takeLook(key);
}
function takeLook(key){
  if (N.TEST || OUT || !ME) return;
  let raw, o;
  try { raw = localStorage.getItem(key); o = JSON.parse(raw || 'null'); } catch(e) { return; }
  if (!o?.look || !o.cid || (o.owner && o.owner !== ME.uid)) return;
  if (key !== MAKER_OUT && (o.owner !== ME.uid || key !== MAKER_OUT + '-' + o.launchId)) return;
  const g = G(), npc = isGM();
  if (npc !== String(o.cid).startsWith('npc:')) return;
  const c = npc ? g.npcs.find(x => x.id === o.cid.slice(4)) : N.charOf(g.role);
  const pt = !npc && N.partyOf(g.role);
  const path = npc ? 'gm/npcs' : pt ? 'parties/' + pt.id : 'game/chars';
  if (!N.campaignReady() || !LOADED.has(path) || !c || (!npc && (!c.built || c.id !== o.cid))) {
    pendingLooks.add(key); return;
  }
  pendingLooks.delete(key);
  const discard = () => { try { if (localStorage.getItem(key) === raw) localStorage.removeItem(key); } catch(e) {} };
  if (!o.t || (key === MAKER_OUT && Date.now() - o.t >= 864e5)) { discard(); return; }
  if (activeLooks.get(key) === raw) return;
  const persisted = JSON.parse(KNOWN.get(path)?.units[c.id] || 'null');
  if (!pendingUnits.has(path) && persisted?.look3dAt >= o.t) { discard(); return; }
  if (c.look3dAt > o.t) return;
  const {auto, ...look} = o.look;
  c.look3d = npc ? look : o.look; c.look3dAt = o.t;
  const sh = !npc && o.shot;
  if (sh && typeof sh.src === 'string' && sh.src.startsWith('data:image/') && sh.src.length + String(sh.m || '').length < 160000 && sh.p && +sh.a > 0)
    c.figShot = {src:sh.src, ...(typeof sh.m === 'string' && sh.m.startsWith('data:image/png') ? {m:sh.m} : {}), a:Math.round(+sh.a * 1e4) / 1e4, p:sh.p};
  syncNow(); N.renderAll();
  const ack = pendingUnits.get(path), sent = JSON.parse(KNOWN.get(path)?.units[c.id] || 'null');
  if (!ack || sent?.look3dAt !== o.t) return;
  activeLooks.set(key, raw);
  ack.then(ok => {
    if (activeLooks.get(key) === raw) activeLooks.delete(key);
    if (!ok) return;
    discard();
    if (V && !OUT && c.look3dAt === o.t) N.toast(V, (c.short || c.name) + '’s look is saved.');
  });
}
N.takeMakerLook = id => {
  const key = id ? MAKER_OUT + '-' + id : MAKER_OUT;
  takeLook(key);
  if (pendingLooks.has(key) && V) N.toast(V, 'The look is waiting on this device for the campaign to sync.');
};
N.makerHandoffVersion = 2;
/* a player's other characters can sit in a party this seat can't read, so this device remembers the name and face
   of each character it has played; the character picker shows them instead of "New character" */
const SCKEY = s => 'norne-seatcard-' + ME?.uid + '-' + s;
function keepSeatCard(){
  const g = G(), s = g.role; if (!ME || !isSeat(s) || N.seatsOf(ME).length < 2) return;
  const c = g.chars['pc' + s.slice(1)]; if (!c || !c.built) return;
  const portrait = typeof c.portrait === 'string' && c.portrait.length < 400000 ? c.portrait : null;
  try { localStorage.setItem(SCKEY(s), JSON.stringify({short:c.short, portrait})); } catch(e) {}
}
N.seatCard = s => { try { return JSON.parse(localStorage.getItem(SCKEY(s)) || 'null'); } catch(e) { return null; } };
/* A party's document is asked for only once the groups have arrived, so it can land after start-up has already
   looked for this player's card. Look again when it does: a second tab gets it straight from the first one's copy,
   with nothing left waiting on the server to trigger a fresh look, and used to stop at "You're in" for good. */
function listenParty(id){
  const path = 'parties/' + id;
  if (PARTY_ON.has(path)) return; PARTY_ON.add(path);
  listenDoc(path, u => {
    if (!G().groups.some(x => x.id === id && x.party)) { if (!isGM()) return; CH.spare[id] = u; mergeChars(); changed(); return; }
    delete CH.spare[id]; CH.party[id] = u; mergeChars(); ensureChars(); changed(); }, true).then(() => {
      // No earlier cache event means heard() has no stale marker to clear. Retry the player's draft too.
      if (LOADED.has(path)) queueSync(); else changed();
    });
}
const PARTY_ON = new Set();
/* the GM writes character cards only once it knows every party and has read every party's document,
   so a card is never written to the wrong place or made again from blank */
const charsReady = () => LOADED.has('game/chars') && GROUPS_DONE && G().groups.filter(x => x.party).every(x => LOADED.has('parties/' + x.id));
/* A player taken out of a party or group chat keeps the chat where it was, with everything said while they were in it,
   and a line saying they left; nothing new reaches them (Jack, 2026-12-03). They can no longer read groups/<id>, so the
   chat's name comes from that line (left: {s: seats taken out, n: name, p: it was a party, pic}). Such a chat is
   read-only here (paused) and is not a party any more: no party cards, no fights, no typing line. */
let REAL = [];
function setGroups(){
  const g = G(), role = g.role, left = new Map();
  if (!isGM()) for (const m of g.msgs) if (m.left && typeof m.ch === 'string' && m.ch.startsWith('grp-') && (m.left.s || []).includes(role)) left.set(m.ch.slice(4), m);
  /* the group goes a moment before its "left" line arrives: the chat this device had open stays put meanwhile */
  if (!isGM()) { for (const x of HAD.values()) if (!REAL.some(y => y.id === x.id) && !left.has(x.id) && g.msgs.some(m => m.ch === 'grp-' + x.id)) left.set(x.id, {t:x.t, left:{n:x.name, t:x.t, p:x.party ? 1 : 0, pic:x.pic}});
    for (const x of REAL) HAD.set(x.id, x); }
  g.groups = [...REAL, ...[...left].filter(([id]) => !REAL.some(x => x.id === id)).map(([id, m]) => ({id, name:m.left.n || 'Group chat', seats:[role], t:m.left.t || m.t, paused:true, left:true, ...(m.left.p ? {was:true} : {}), ...(m.left.pic ? {pic:m.left.pic} : {})}))];
}
const HAD = new Map();
function listenGroups(){
  const role = G().role, q = isGM() ? F.collection(db, 'groups') : F.query(F.collection(db, 'groups'), F.where('seats', 'array-contains', role));
  return new Promise(res => F.onSnapshot(q, MD, snap => {
    heard('groups', snap.metadata.fromCache);
    if (snap.metadata.fromCache && !WARM && !SERVED.has('groups')) return;
    if (GROUPS_OK && !snap.docChanges().length) { res(); return; }
    GROUPS_OK = GROUPS_DONE = true;
    REAL = snap.docs.map(d => ({id:d.id, name:d.data().name || 'Group chat', seats:d.data().seats || [], t:d.data().t || 0, ...(d.data().party ? {party:true} : {}), ...(d.data().meta ? {meta:true} : {}), ...(d.data().paused ? {paused:true} : {}), ...(d.data().archived ? {archived:true} : {}), ...(d.data().pic ? {pic:d.data().pic} : {})}));
    setGroups();
    /* the GM also keeps an eye on the card documents of group chats that are not parties (any card left behind there) */
    for (const gr of REAL) { listenFight(gr.id); if (gr.party || isGM()) listenParty(gr.id); }
    /* a party this person is no longer in takes its cards with it (the GM keeps them as spares, see mergeChars) */
    let gone = false; for (const id of Object.keys(CH.party)) if (!G().groups.some(x => x.id === id && x.party)) { if (isGM() && G().groups.some(x => x.id === id)) CH.spare[id] = CH.party[id]; delete CH.party[id]; gone = true; }
    if (isGM()) for (const id of Object.keys(CH.spare)) { const gr = G().groups.find(x => x.id === id); if (!gr) { delete CH.spare[id]; continue; } if (gr.party && KNOWN.get('parties/' + id)) { CH.party[id] = {...KNOWN.get('parties/' + id).units}; delete CH.spare[id]; gone = true; } }
    if (gone) mergeChars(); setCombat(); setShops(); if (live) changed(); res();
  }, err => { unconfirmed('groups'); GROUPS_OK = false; GROUPS_DONE = true; fail(err); res(); }));
}
/* the rules that guard groups/<id> have to be published before the GM can make one */
N.groupsReady = () => GROUPS_OK;
/* the GM saves a group.
   2026-12-03 (Sylvaris): this used to re-save EVERY message of the chat whenever someone was taken out or put back, one
   save per message (1,857 for the real party). Each of those is sent again to every phone and computer that has Norne
   open, so one move cost tens of thousands of reads, could use up the day's free database allowance on its own, and the
   moved player's card was saved last, behind all of them. Now a move saves the group, the cards and one line of chat,
   all in one batch, and touches no old message:
   - someone taken out keeps the messages they could already read (each message lists its readers, aud) and gets nothing
     new, because new messages list only the seats in the group when they are sent. Their card goes back to game/chars
     in the same batch, and a line in the chat (left) lets their device keep the chat, read-only.
   - someone put in reads from now on. hist 'back' (the default for someone who was in it before) also gives them the
     chat's current scene; they still have what they read while they were in it, and never get what was said while they
     were away. hist true gives every old message to them as well, in batches (the only case that re-saves messages).
   Each old message keeps its own readers, so someone let in without the history never gets it by accident later. */
const sceneMsgOf = ch => { let id = null; for (const m of G().msgs) if (m.ch === ch && m.kind === 'scene') id = m.scene ? m.id : null; return id; };
N.saveGroup = (gr, before, hist = true) => {
  if (!isGM()) return;
  const g = G(), i = g.groups.findIndex(x => x.id === gr.id), wasParty = i >= 0 && !!g.groups[i].party; if (i < 0) g.groups.push(gr); else g.groups[i] = gr;
  /* a party gets its players' cards in the same save as the seat change, so a card can never be left behind by half a save
     (the group saved, the card copy lost to a closed tab or a full daily allowance). Only filled-in cards are copied */
  const b = F.writeBatch(db), cards = {}, home = {}, ch = 'grp-' + gr.id;
  b.set(dref('groups/' + gr.id), {name:gr.name, seats:gr.seats, t:gr.t || Date.now(), party:!!gr.party, meta:!!gr.meta, paused:!!gr.paused, archived:!!gr.archived, ...(gr.pic ? {pic:gr.pic} : {})});
  const coming = gr.party ? gr.seats.filter(s => !wasParty || !before || !before.includes(s)) : [];
  /* players who stop being in this party and are in no other one: their cards go back to game/chars in this same save */
  const going = wasParty ? (before || []).filter(s => (!gr.party || !gr.seats.includes(s)) && !g.groups.some(x => x.party && x.seats.includes(s))) : [];
  for (const c of Object.values(g.chars || {})) if (c && c.built) { if (coming.includes(c.player)) cards[c.id] = JSON.stringify(c); else if (going.includes(c.player)) home[c.id] = JSON.stringify(c); }
  if (Object.keys(cards).length) {
    b.set(dref('parties/' + gr.id), cards, {merge:true});
    const k = KNOWN.get('parties/' + gr.id); if (k) { Object.assign(k.units, cards); CH.party[gr.id] = {...k.units}; }
  }
  if (Object.keys(home).length && LOADED.has('game/chars')) {
    b.set(dref('game/chars'), home, {merge:true});
    const k = KNOWN.get('game/chars'); Object.assign(k.units, home); CH.base = {...k.units};
  }
  const out = before ? before.filter(s => !gr.seats.includes(s)) : [], added = before ? gr.seats.filter(s => !before.includes(s)) : [];
  /* the line that tells everyone, and lets the ones taken out keep the chat: they are among its readers, in this same save */
  if (out.length) {
    const m = N.push({ch, kind:'sys', by:'gm', text:`${N.gmName()} took ${N.namesOf(out)} out of ${wasParty ? 'the party' : 'the chat'}. They keep what was said while they were here and get nothing new.`,
      left:{s:out, n:gr.name, t:gr.t || 0, ...(wasParty ? {p:1} : {}), ...(gr.pic ? {pic:gr.pic} : {})}});
    const aud = [...new Set([...gr.seats, ...out])], {roll, rx, ...rest} = m;
    mSet(m.id, m); MDOCS.set(m.id, {...rest, aud, roll:null});
    b.set(dref('msgs/' + m.id), {...rest, aud, roll:null});
  }
  /* someone put back sees the scene the chat is in */
  const sc = added.length && hist === 'back' ? sceneMsgOf(ch) : null, sd = sc && MKNOWN.has(sc) && MDOCS.get(sc);
  if (sd) { const aud = [...new Set([...(sd.aud || []).filter(s => s !== 'gm'), ...added])]; if (aud.join() !== (sd.aud || []).join()) { sd.aud = aud; b.update(dref('msgs/' + sc), {aud}); if (oldMsg(sd.t)) N.histNote('i', sc); } }
  track(b.commit());
  if (gr.party || isGM()) listenParty(gr.id);
  if (added.length && hist === true) {
    const ups = [];
    for (const m of g.msgs) if (m.ch === ch && MKNOWN.has(m.id)) {
      const d = MDOCS.get(m.id), was = d?.aud || before, now = [...new Set([...was.filter(s => s !== 'gm'), ...added])];
      if (now.join() === was.join()) continue;
      if (d) d.aud = now; ups.push([m.id, now]);
    }
    for (let n = 0; n < ups.length; n += 400) { const wb = F.writeBatch(db); for (const [id, aud] of ups.slice(n, n + 400)) wb.update(dref('msgs/' + id), {aud}); track(wb.commit()); }
    /* the players let in read the chat's history from the server once; nobody else re-reads anything */
    if (ups.some(([id]) => oldMsg(MDOCS.get(id)?.t))) N.histFull(added);
  }
};
/* someone who was in this chat before: they wrote in it, or can still read some of it */
N.wasInGroup = (id, seat) => G().msgs.some(m => m.ch === 'grp-' + id && (m.by === seat || (MDOCS.get(m.id)?.aud || []).includes(seat)));
/* what the players added in the group sheet get. Someone coming back gets what they read before unless the GM picks
   everything; someone new gets everything unless the GM picks from now on */
N.gdHistOf = (d, add) => { const back = !!d.id && add.some(s => N.wasInGroup(d.id, s)); return back ? (d.hist === true ? true : 'back') : d.hist === false ? false : true; };
N.msgCountOf = ch => { let n = 0; for (const m of G().msgs) if (m.ch === ch) n++; return n; };
/* deleting a group deletes its messages and its fight document too */
N.dropGroup = (id, lines) => {
  if (!id || !N.chatMatches('grp-' + id, lines)) return false;
  const g = G(), group = g.groups.find(x => x.id === id);
  if (!group) return false;
  if (!N.TEST && !GROUPS_OK) return false;
  // A disbanded party has only a historical backup. Only move current cards of seats
  // leaving an active party, using the edited card on screen, including explicit clears.
  const back = {};
  if (group.party) for (const seat of group.seats) {
    if (g.groups.some(x => x.id !== id && x.party && x.seats.includes(seat))) continue;
    const key = 'pc' + seat.slice(1), c = g.chars[key];
    if (c?.player === seat && (c.built || c.cleared)) back[key] = JSON.stringify(c);
  }
  if (Object.keys(back).length && tooBig('game/chars', {...KNOWN.get('game/chars')?.units, ...back})) return false;
  g.groups = g.groups.filter(x => x.id !== id);
  deleteChat('grp-' + id);
  if (N.TEST) return true;
  delete CH.party[id]; delete CH.spare[id];
  const b = F.writeBatch(db);
  b.delete(dref('groups/' + id)); b.delete(dref('fights/' + id)); b.delete(dref('parties/' + id));
  if (Object.keys(back).length && LOADED.has('game/chars')) { b.set(dref('game/chars'), back, {merge:true}); const k = KNOWN.get('game/chars'); Object.assign(k.units, back); CH.base = {...k.units}; }
  track(b.commit());
  return true;
};

/* ---------- push addresses: one document per phone or computer that has notifications on ---------- */
N.PUSH = [];
N.pushSave = (dev, sub) => sub
  ? F.setDoc(dref('push/' + dev), {uid:ME.uid, role:G().role, sub:JSON.stringify(sub), t:Date.now()})
  : F.deleteDoc(dref('push/' + dev));
/* when this device last had Norne open on screen (0 once it goes to the background) */
N.pushSeen = (dev, at) => F.updateDoc(dref('push/' + dev), {seen:at});
/* addresses the push service says are dead (notifications turned off, app deleted) */
N.pushDrop = gone => { for (const d of N.PUSH) if (gone.includes(d.sub.endpoint)) F.deleteDoc(dref('push/' + d.id)).catch(() => {}); };
/* The list of push addresses is read only when this device is about to send pings, not listened to all the time.
   Every device that has Norne open marks itself "seen" every 30 seconds, and a listener here was charged a read for
   each of those marks from every device: with four devices open that is about 2,000 reads an hour doing nothing,
   a big part of the free 50,000 a day. A fresh list is kept for 20 seconds, so a burst of messages reads it once. */
let PUSH_AT = 0, PUSH_P = null;
N.pushList = () => {
  if (!F || !db) return Promise.resolve(N.PUSH);
  if (Date.now() - PUSH_AT < 20000) return Promise.resolve(N.PUSH);
  if (PUSH_P) return PUSH_P;
  return PUSH_P = new Promise(res => {
    let off = null, done = false;
    const end = () => { if (done) return; done = true; PUSH_P = null; if (off) off(); res(N.PUSH); };
    const tm = setTimeout(end, 4000);
    off = F.onSnapshot(F.collection(db, 'push'), MD, snap => {
      N.PUSH = snap.docs.map(d => { try { return {id:d.id, ...d.data(), sub:JSON.parse(d.data().sub)}; } catch(e) { return null; } }).filter(Boolean);
      if (!snap.metadata.fromCache) { PUSH_AT = Date.now(); clearTimeout(tm); end(); }
    }, err => { console.warn('push', err?.code); clearTimeout(tm); end(); });
    if (done) off();
  });
};

/* ---------- typing: who is writing a message right now (Jack, 2026-11-15) ----------
   typing/<chat> holds one small entry per seat: {t, k, as}. t is the writer's clock when they last typed (0 = stopped),
   k 'rp' or 'meta', as the voice (character, NPC or Narrator). A writer marks itself when it starts typing, again every
   5 s while it keeps going, and clears the mark on a backspace, on send, or when it leaves the box; at most one write a second.
   Readers listen only to the chats on screen while the app is open, and drop an entry 8 s after its last mark,
   so a closed tab or a lost connection never leaves dots behind. Each mark costs one write, plus one read per device watching. */
const TY_ON = new Map(), TYW = {}, TYKEEP = 8000;
N.TYPING = {};
let _tyT = 0;
function tyPaint(){
  clearTimeout(_tyT); const now = Date.now(); let next = Infinity;
  for (const c of Object.values(N.TYPING)) for (const [s, e] of Object.entries(c)) { if (e.until <= now) delete c[s]; else next = Math.min(next, e.until); }
  if (next < Infinity) _tyT = setTimeout(tyPaint, next - now + 30);
  if (N.typingPaint) N.typingPaint();
}
N.typingWatch = chs => {
  if (!F || !db || !ME || !live) return false;
  const want = new Set(document.hidden ? [] : chs.filter(c => c && c !== 'gm'));
  for (const [c, off] of TY_ON) if (!want.has(c)) { off(); TY_ON.delete(c); delete N.TYPING[c]; }
  for (const c of want) if (!TY_ON.has(c)) {
    const seen = {}; let first = true;
    TY_ON.set(c, F.onSnapshot(dref('typing/' + c), MD, snap => {
      /* a copy kept on this device may be hours old: only the server's word counts */
      if (snap.metadata.fromCache || snap.metadata.hasPendingWrites) return;
      const d = snap.data() || {}, now = Date.now(), cur = N.TYPING[c] || (N.TYPING[c] = {});
      for (const [s, e] of Object.entries(d)) {
        if (!e || typeof e !== 'object') continue;
        if (!e.t) { delete cur[s]; seen[s] = 0; continue; }
        if (seen[s] === e.t) continue;
        /* on the first look a mark counts only if it is recent; after that any new mark is someone typing now */
        const fresh = !first || Math.abs(now - e.t) < TYKEEP; seen[s] = e.t;
        if (fresh) cur[s] = {k:e.k === 'meta' ? 'meta' : 'rp', as:typeof e.as === 'string' ? e.as.slice(0, 60) : '', until:now + TYKEEP};
      }
      first = false; tyPaint();
    }, err => console.warn('typing', c, err?.code)));
  }
  return true;
};
/* this device's own mark: on (typing) or off, for one chat and seat */
N.typingMark = (ch, seat, on, k = 'rp', as = '') => {
  if (!F || !db || !ME || !live || !ch || ch === 'gm' || !seat) return;
  const key = ch + '|' + seat, w = TYW[key] || (TYW[key] = {ch, seat, on:false, at:0, k:'', as:'', want:null, tm:0});
  w.want = {on, k, as};
  if (w.tm) return; /* a write is already waiting a moment; it takes the latest wish */
  const go = () => {
    w.tm = 0; const x = w.want, now = Date.now();
    const need = x.on ? (!w.on || w.k !== x.k || w.as !== x.as || now - w.at > 5000) : w.on;
    if (!need) return;
    const wait = 1000 - (now - w.at);
    if (wait > 0) { w.tm = setTimeout(go, wait); return; }
    w.on = x.on; w.k = x.k; w.as = x.as; w.at = now;
    F.setDoc(dref('typing/' + ch), {[seat]:{t:x.on ? now : 0, k:x.k, as:x.as}}, {merge:true}).catch(e => console.warn('typing', e?.code));
  };
  go();
};
/* clear every mark of this device except the chats still being typed in (chat switched, tab hidden) */
N.typingStopAll = (keep = []) => { for (const w of Object.values(TYW)) if ((w.on || w.tm) && !keep.includes(w.ch + '|' + w.seat)) N.typingMark(w.ch, w.seat, false); };

/* ---------- pictures kept in the database (maps, scene pictures, portraits) ---------- */
const MIMG = new Map(), MVIS = new Map();
/* a picture is either for everyone (vis), for some seats (aud) or for the GM only */
const visKey = (vis, aud) => (vis === true ? '*' : '') + '|' + (aud || []).join(',');
/* many pictures arriving together (every map's thumbnail when the maps dropdown opens) make one redraw, not one each */
let _imgR = 0;
const imgArrived = () => { clearTimeout(_imgR); _imgR = setTimeout(() => N.renderAll(), 50); };
N.loadImg = id => {
  let e = MIMG.get(id);
  if (!e) {
    e = {url:'', p:null}; MIMG.set(id, e);
    if (F) {
      /* the device's copy shows at once; the server's copy (who may see it) follows */
      F.getDocFromCache(dref('mapimgs/' + id)).then(s => { const d = s.data(); if (d?.data && !e.url) { e.url = d.data; imgArrived(); } }).catch(() => {});
      /* if the server can't answer (offline, or the day's free reads are used up) the device's copy stays on screen.
         Only a picture with no copy at all is asked for again later, and then only once a minute, not on every redraw */
      e.p = F.getDoc(dref('mapimgs/' + id)).then(s => { const d = s.data(); if (!d || !d.data) { if (e.url) { e.url = ''; imgArrived(); } throw new Error('no image'); } const was = e.url; e.url = d.data; MVIS.set(id, visKey(d.vis, d.aud)); if (was !== e.url) imgArrived(); })
        .catch(() => { if (!e.url) setTimeout(() => { if (MIMG.get(id) === e && !e.url) MIMG.delete(id); }, 60000); });
    }
  }
  return e.url;
};
/* The GM can explicitly download original chat pictures before wiping a chat. */
N.archiveImage = async id => {
  if (!isGM() || !id) return '';
  const cached = N.loadImg(id);
  if (cached) return cached;
  await MIMG.get(id)?.p;
  return MIMG.get(id)?.url || '';
};
/* a Firestore document holds at most 1 MB, so pictures are scaled down to fit */
N.shrink = (img, max, limit=900000) => {
  let w = img.naturalWidth, h = img.naturalHeight, k = Math.min(1, max / Math.max(w, h)), q = .85, out = '';
  for (let i = 0; i < 12; i++) {
    const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
    /* JPEG has no see-through parts, so they become white instead of black (flags, logos) */
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    x.drawImage(img, 0, 0, c.width, c.height); out = c.toDataURL('image/jpeg', q);
    if (out.length < limit) break;
    if (q > .6) q -= .1; else k *= .8;
  }
  return out;
};
/* custom emoji: the whole picture fitted in a small square, transparent edges kept */
N.shrinkEmoji = img => {
  const S = 96, c = document.createElement('canvas'), iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height; c.width = c.height = S;
  const k = S / Math.max(iw, ih), w = iw * k, h = ih * k;
  c.getContext('2d').drawImage(img, (S - w) / 2, (S - h) / 2, w, h);
  const png = c.toDataURL('image/png');
  return png.length < 24000 ? png : c.toDataURL('image/webp', .9).startsWith('data:image/webp') ? c.toDataURL('image/webp', .9) : png;
};
/* square crop for portraits */
N.shrinkFace = (img, S=256, q=.86) => {
  const s = Math.min(img.naturalWidth, img.naturalHeight), c = document.createElement('canvas'); c.width = c.height = S;
  c.getContext('2d').drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2.6, s, s, 0, 0, S, S);
  return c.toDataURL('image/jpeg', q);
};
/* opens the file picker (call it from a click) and hands back a loaded image.
   iPhone Safari loses the answer about half the time when the file box is only a loose element in memory: it can be
   thrown away while the photo picker is open, so the checkmark then does nothing. So the box sits in the page (out of
   sight) until the picture is in, both its change and input events are heard, and when the page comes back from the
   picker with a file chosen but no event, it is read anyway. */
let PICK = null;
N.pickImage = cb => {
  if (PICK) PICK.remove();
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
  inp.setAttribute('aria-hidden', 'true'); inp.tabIndex = -1;
  inp.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none';
  document.body.appendChild(inp); PICK = inp;
  let done = false;
  const end = () => { removeEventListener('focus', back); document.removeEventListener('visibilitychange', back); if (PICK === inp) PICK = null; inp.remove(); };
  const take = () => {
    const f = inp.files?.[0]; if (done || !f) return; done = true; end();
    const fail = () => V && N.toast(V, 'That file couldn’t be read as a picture.');
    const rd = new FileReader();
    rd.onload = () => { const img = new Image(); img.onload = () => cb(img, f); img.onerror = fail; img.src = rd.result; };
    rd.onerror = fail;
    rd.readAsDataURL(f);
  };
  /* back from the picker: give the change event a moment, then look for a chosen file ourselves (a box left over after Cancel goes at the next pick) */
  const back = () => { if (document.visibilityState === 'hidden') return; setTimeout(take, 500); setTimeout(take, 1500); };
  inp.addEventListener('change', take); inp.addEventListener('input', take); inp.addEventListener('cancel', () => { if (!done) end(); });
  setTimeout(() => { addEventListener('focus', back); document.addEventListener('visibilitychange', back); }, 0);
  inp.click();
};
/* the same for documents (wiki Import lore, the item list, the lore file): cb gets the chosen files, at least one */
let PICKF = null;
N.pickFiles = (accept, multiple, cb) => {
  if (PICKF) PICKF.remove();
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = accept; inp.multiple = !!multiple;
  inp.setAttribute('aria-hidden', 'true'); inp.tabIndex = -1;
  inp.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none';
  document.body.appendChild(inp); PICKF = inp;
  let done = false;
  const end = () => { removeEventListener('focus', back); document.removeEventListener('visibilitychange', back); if (PICKF === inp) PICKF = null; inp.remove(); };
  const take = () => { const fs = [...(inp.files || [])]; if (done || !fs.length) return; done = true; end(); cb(fs); };
  const back = () => { if (document.visibilityState === 'hidden') return; setTimeout(take, 500); setTimeout(take, 1500); };
  inp.addEventListener('change', take); inp.addEventListener('input', take); inp.addEventListener('cancel', () => { if (!done) end(); });
  setTimeout(() => { addEventListener('focus', back); document.addEventListener('visibilitychange', back); }, 0);
  inp.click();
};
N.storeImg = (data, vis) => {
  const id = uid('img'); MIMG.set(id, {url:data, p:null}); MVIS.set(id, visKey(vis));
  if (!N.TEST) track(F.setDoc(dref('mapimgs/' + id), {data, vis}));
  return 'fs:' + id;
};
/* Editors can retire a picture before the parent edit is even queued. Never remove
   its bytes if the save failed, the campaign is incomplete, or a reference remains. */
const retiring = new Set();
let retireTimer;
N.dropImg = src => {
  src = N.picBase(src);
  if (N.TEST || !F || !isGM() || !/^fs:img[a-z0-9]+$/i.test(src)) return;
  retiring.add(src);
  clearTimeout(retireTimer);
  retireTimer = setTimeout(retireImages, 0);
};
async function retireImages(){
  const candidates = [...retiring]; retiring.clear();
  const ready = () => N.chatReady() && !failedWrites && !refused && !hasDeferred() && !DENIED.size;
  if (!ready()) return;
  syncNow();
  if (!ready() || !(await Promise.all([...SAVING])).every(Boolean)) return;
  if (!ready() || SAVING.size) return;
  const mentions = (obj, src) => typeof obj === 'string' ? obj.startsWith(src)
    : !!obj && typeof obj === 'object' && Object.values(obj).some(x => mentions(x, src));
  for (const src of candidates) {
    if ([...KNOWN.values()].some(k => Object.values(k.units).some(j => j.includes(src)))) continue;
    if (G().msgs.some(m => mentions(m, src))) continue;
    const id = src.slice(3);
    track(F.deleteDoc(dref('mapimgs/' + id))).then(ok => {
      if (ok) { MIMG.delete(id); MVIS.delete(id); }
    });
  }
}

/* ---------- what each person writes ---------- */
const pinOut = (m, p) => ({...p, x:Math.round((p.rx ?? 0) * m.w), y:Math.round((p.ry ?? 0) * m.h)});
/* A warm start allows edits before the last server response. Save only fields touched
   on this device, scoped to the account and seat. Rebase them onto each fresh snapshot.
   Chat and personal notes have independent queues. */
let deferredBase = null, deferred = null, storedDraft = '';
let rebasingSnapshot = false, draftBefore = {}, heldEdits = [], offeredRecovery = false;
const draftKey = () => 'norne-unsynced-' + ME.uid + '-' + G().role;
const GM_FIELDS = ['quick','casts','extras','foes','recent','pics','picDirs','cats','gifKey','gmPic','mapDirs','npcDirs',
  'rev','wlinks','hlocs','rnotes','shops','shopLib','crafts','calDates','calEv','cpics','sdrafts','dndrafts','ndrafts','calYear','calLabels',
  'ofh','fow','pcx','wheels','cardPics','trialBoards'];
const GM_LISTS = ['wiki','maps','npcs','items','states','emoji','issues'];
const records = key => key === 'issues' ? G().news.issues : G()[key];
function draftRows(){
  const g = G(), rows = {};
  for (const [id,c] of Object.entries(g.chars)) if (isGM() || c.player === g.role) rows['card/' + id] = c;
  for (const [ch, fight] of Object.entries(N.allFights())) rows['fight/' + ch] = fight;
  if (isGM()) {
    rows.gm = Object.fromEntries(GM_FIELDS.map(k => [k, g[k]]));
    for (const key of GM_LISTS) for (const r of records(key) || []) if (r.id) rows[key + '/' + r.id] = r;
  }
  return rows;
}
const draftSnapshot = () => JSON.parse(JSON.stringify(draftRows()));
const hasDeferred = () => !!heldEdits.length || !!deferred && !!Object.keys(deferred).length;
function clearDeferred(){
  if (storedDraft) try { if (localStorage.getItem(draftKey()) === storedDraft) localStorage.removeItem(draftKey()); } catch(e) {}
  storedDraft = ''; deferred = null; deferredBase = null; draftBefore = {}; heldEdits = [];
}
function beginDeferred(){
  try {
    storedDraft = localStorage.getItem(draftKey()) || '';
    if (storedDraft) {
      const {$before = {}, $held = [], ...changes} = JSON.parse(storedDraft);
      draftBefore = $before; heldEdits = $held; deferred = changes;
    }
  } catch(e) {}
  if (!N.campaignReady() || hasDeferred()) rebaseDeferred();
}
function storeDeferred(){
  if (!hasDeferred() && !storedDraft) return;
  try {
    const j = JSON.stringify({...deferred, $before:draftBefore, ...(heldEdits.length ? {$held:heldEdits} : {})});
    if (j !== storedDraft) { localStorage.setItem(draftKey(), j); storedDraft = j; }
  } catch(e) { syncErr('There’s no room to keep these edits offline. Keep this tab open until it syncs.'); }
}
function holdEdits(record, fields){
  const entry = {record};
  if (fields) {
    entry.set = {}; applyFields(entry.set, fields);
    entry.remove = Object.keys(fields).filter(k => fields[k] === null);
  } else entry.removeRecord = true;
  heldEdits.push(entry);
}
// Never apply conflicting edits over a server copy or silently discard them. A download
// is optional. The drafts stay on this device until the user explicitly discards them.
function offerRecovery(){
  if (!heldEdits.length || offeredRecovery || document.hidden || SWITCHING || OUT) return;
  offeredRecovery = true;
  const msg = 'Offline edits conflict with newer campaign data. Norne kept the campaign version and held your edits on this device.';
  syncErr(msg);
  if (!window.confirm?.(msg + '\n\nDownload a private JSON copy of your offline edits for review?')) return;
  const url = URL.createObjectURL(new Blob([JSON.stringify(heldEdits, null, 2)], {type:'application/json'}));
  const a = document.createElement('a'); a.href = url; a.download = 'norne-offline-edits.json';
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000);
}
function saveDeferred(final = false){
  if (!deferredBase) return;
  const rows = draftRows(), changes = {}, before = {};
  for (const key of new Set([...Object.keys(deferredBase), ...Object.keys(rows)])) {
    const old = deferredBase[key];
    if (!rows[key]) { changes[key] = null; before[key] = old; continue; }
    const d = differences(old || {}, rows[key]);
    if (Object.keys(d).length) {
      if (key.startsWith('fight/')) d.id = JSON.stringify(rows[key].id);
      changes[key] = d;
      // Keep just the original fields needed for comparison on a later reload.
      before[key] = old ? Object.fromEntries(Object.keys(d).map(k => [k, old[k]])) : null;
    }
  }
  // A party card can be missing from both snapshots while its first read is pending.
  for (const [key, fields] of Object.entries(deferred || {})) {
    if (!fields || deferredBase[key] || rows[key]) continue;
    if (final) holdEdits(key, fields);
    else { changes[key] = fields; before[key] = draftBefore[key]; }
  }
  deferred = changes; draftBefore = before; storeDeferred();
}
const conflict = Symbol('conflict');
const equal = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const record = x => x && typeof x === 'object' && !Array.isArray(x);
// A map is a collection of independent keys. In ordered lists only a unique stable
// ID is evidence that two entries are the same. Never match pictures or sections by index.
function mergeDraft(old, local, remote){
  if (equal(local, remote) || equal(old, local)) return remote;
  if (equal(old, remote)) return local;
  if ([old,local,remote].every(record)) {
    if (old.id !== local.id || old.id !== remote.id) return conflict;
    const merged = {...remote};
    for (const k of new Set([...Object.keys(old), ...Object.keys(local)])) {
      const v = mergeDraft(old[k], local[k], remote[k]);
      if (v === conflict) return conflict;
      if (v === undefined) delete merged[k]; else merged[k] = v;
    }
    return merged;
  }
  if (![old,local,remote].every(Array.isArray)) return conflict;
  const byId = list => new Map(list.map(x => [x?.id,x]));
  const [base,here,there] = [old,local,remote].map(byId);
  if (base.size !== old.length || here.size !== local.length || there.size !== remote.length ||
      [...old,...local,...remote].some(x => !x?.id)) return conflict;
  const merged = new Map(there);
  for (const id of new Set([...base.keys(), ...here.keys()])) {
    const v = mergeDraft(base.get(id), here.get(id), there.get(id));
    if (v === conflict) return conflict;
    if (v === undefined) merged.delete(id); else merged.set(id,v);
  }
  // Keep the existing order, including a one-sided reorder. Insert new items next
  // to their nearest surviving neighbour from the other list.
  const common = list => [...list.keys()].filter(id => base.has(id) && here.has(id) && there.has(id));
  const [b,h,t] = [base,here,there].map(common);
  if (!equal(b,h) && !equal(b,t) && !equal(h,t)) return conflict;
  const [primary,other] = equal(b,h) ? [there,here] : [here,there];
  const after = new Map();
  let anchor = null;
  for (const id of other.keys()) if (merged.has(id)) {
    if (primary.has(id)) anchor = id;
    else {
      if (!after.has(anchor)) after.set(anchor, []);
      after.get(anchor).push(merged.get(id));
    }
  }
  const result = after.get(null) || [];
  for (const id of primary.keys()) if (merged.has(id)) result.push(merged.get(id), ...(after.get(id) || []));
  return result;
}
function rebaseDeferred(){
  const g = G(), previous = deferredBase;
  deferredBase = draftSnapshot();
  if (!deferred || !Object.keys(deferred).length) return;
  const rows = draftRows();
  for (const [key, fields] of Object.entries(deferred)) {
    const [kind,id] = key.split('/'), old = draftBefore[key], row = rows[key];
    const list = isGM() && GM_LISTS.includes(kind) && records(kind);
    // An unrelated snapshot leaves edited fields already present in G. They still
    // differ from the original and must survive another close before reconnection.
    if (previous && fields && deferredBase[key]) {
      if (!previous[key] && fields.id && old === null &&
          Object.entries(fields).every(([k,v]) => JSON.stringify(row[k]) === v)) delete deferredBase[key];
      else for (const [field,value] of Object.entries(fields)) {
        if ((JSON.stringify(deferredBase[key][field]) ?? null) !== value) continue;
        if (previous[key] && field in previous[key]) deferredBase[key][field] = previous[key][field];
        else delete deferredBase[key][field];
      }
    } else if (previous?.[key] && !fields && !row) deferredBase[key] = previous[key];
    if (!fields) {
      if (row && list && equal(old,row)) list.splice(list.indexOf(row),1);
      else if (row) holdEdits(key, null);
      continue;
    }
    if (!row) {
      if (list && fields.id && !old) { const r = {}; applyFields(r, fields); list.push(r); }
      continue; // Absent rows are retained by saveDeferred until the final snapshot.
    }
    if ((kind === 'card' && row.cleared) || (kind === 'fight' && row.id !== JSON.parse(fields.id || 'null'))) {
      holdEdits(key, fields); continue;
    }
    const target = kind === 'gm' ? g : row;
    for (const [field,value] of Object.entries(fields)) {
      if (kind === 'gm' && !GM_FIELDS.includes(field)) continue;
      const local = value === null ? undefined : JSON.parse(value), remote = row[field];
      // Old drafts had no baseline. Replacing an existing different value is unsafe.
      const merged = old ? mergeDraft(old[field], local, remote)
        : equal(local,remote) ? remote : conflict;
      if (merged === conflict) { holdEdits(key, {[field]:value}); continue; }
      if (merged === undefined) delete target[field]; else target[field] = merged;
    }
  }
}
function restoreDeferred(){
  if (!deferredBase) return;
  saveDeferred(true);
  deferredBase = null;
}
function finishDeferred(){
  if (heldEdits.length && !offeredRecovery) setTimeout(offerRecovery, 0);
  if (refused || !deferred) return;
  const latest = storedDraft;
  Promise.all([...SAVING]).then(done => {
    if (latest !== storedDraft || !done.every(Boolean)) return;
    if (heldEdits.length) { deferred = {}; draftBefore = {}; storeDeferred(); }
    else clearDeferred();
  });
}
let requiredDocs = [];
N.campaignReady = () => !!N.TEST || (live && !STALE.size && MEMJ && GROUPS_OK && charsReady() && requiredDocs.every(p => LOADED.has(p)));
N.flushMessages = () => { if (live && !N.TEST && !OUT) syncMsgs(); };
/* A minigame may pay PCs in different parties, named NPCs and scene extras in a
   single hand. The receipt belongs to the same commit as every changed balance.
   Store only the gold on each private source, never any card data in chat. */
const payoutState = m => JSON.stringify([m.mg, m.mv || {}], (_, x) =>
  x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(k => [k, x[k]])) : x);
const balance = o => Math.max(0, parseInt(o.gold, 10) || 0);
// Give the GM a specific reason to act on, without copying Firebase errors,
// document paths or card data into the game message.
function payoutProblem(err){
  switch (err?.code || err?.message) {
    case 'permission-denied': return 'The database denied this payout. Check the GM account and database rules.';
    case 'resource-exhausted': return 'The database reached its limit. Retry when saves resume.';
    case 'unavailable': case 'deadline-exceeded': return 'The database is unreachable. Reconnect and retry.';
    case 'Campaign is not ready': case 'Campaign changed': case 'Campaign changes are still pending':
      return 'Campaign changes are still pending. Check for save warnings before retrying.';
    case 'Missing purse': return 'A participating card is missing. Check the players and NPCs at this table.';
    case 'Purse changed': return 'A card changed during payment. Check the latest balances, then retry.';
    case 'Purse document is too large': return 'The participating cards exceed the database size limit.';
    case 'Game changed': case 'aborted': return 'The table changed during payment. Check the latest result before retrying.';
    case 'Waiting for campaign saves': return 'The last move or a card save is still pending. Wait for sync and retry.';
    case 'Missing transaction support': return 'Reload Norne to update the database code.';
    default: return 'Could not confirm the payout. Check the saved balances before retrying.';
  }
}
N.commitPayout = (m, key, changes, receipt, onFailure) => {
  async function commit(){
    if (!isGM() || N.TEST || OUT || !N.campaignReady() || !LOADED.has('msgs')) throw Error('Campaign is not ready');
    if (!F.runTransaction) throw Error('Missing transaction support');
    // A rejected map, wiki or player projection must not veto a game with
    // matching saved balances. Flush just the table, leaving the regular save
    // queue and its refusal/unsaved-edit tracking intact.
    syncMsgs([m]);
    if (!MKNOWN.has(m.id)) throw Error('Campaign changes are still pending');
    const g = G(), state = payoutState(m), game = dref('msgs/' + m.id);
    const docs = new Map(), purses = [];
    let needsSave = !!deferredBase;
    for (const [o, x] of changes) {
      const pc = g.chars[o.id] === o, npc = !pc && g.npcs.includes(o);
      const ch = !pc && !npc && Object.keys(g.extras || {}).find(c => g.extras[c].includes(o));
      const pt = pc && N.partyOf(o.player);
      const path = pc ? (pt ? 'parties/' + pt.id : 'game/chars') : npc ? 'gm/npcs' : 'gm/misc';
      const id = pc || npc ? o.id : 'extras';
      if ((!pc && !npc && !ch) || !LOADED.has(path)) throw Error('Missing purse');
      const cardOf = unit => ch ? unit?.[ch]?.find(y => y.id === o.id) : unit;
      const matches = card => card?.id === o.id && (!pc || card.player === o.player) && balance(card) === x.before;
      const saved = KNOWN.get(path).units[id];
      if (!saved || !matches(cardOf(JSON.parse(saved)))) needsSave = true;
      const find = () => pc ? N.partyOf(o.player)?.id === pt?.id && g.chars[o.id]
        : npc ? g.npcs.find(y => y.id === o.id) : g.extras[ch]?.find(y => y.id === o.id);
      if (!docs.has(path)) docs.set(path, {ref:dref(path), before:{}, after:{}, purses:[]});
      const purse = {id, cardOf, matches, find, ...x};
      purses.push(purse); docs.get(path).purses.push(purse);
    }
    // New cards and recently edited gold still go through normal campaign
    // saving. Never pay against a balance that didn't reach its source.
    if (needsSave) syncNow();
    for (const [path, row] of docs) {
      const units = KNOWN.get(path).units;
      for (const p of row.purses) {
        const id = p.id;
        if (!units[id]) throw Error('Missing purse');
        row.before[id] = units[id];
        const unit = JSON.parse(row.after[id] || row.before[id]), card = p.cardOf(unit);
        if (!p.matches(card)) throw Error('Purse changed');
        if (p.net) { card.gold = p.before + p.net; row.after[id] = JSON.stringify(unit); }
      }
      if (tooBig(path, {...KNOWN.get(path).units, ...row.after})) throw Error('Purse document is too large');
      payingUnits.set(path, row);
    }
    // Wait for this table's last GM move and participating purse documents.
    // An unrelated chat save used to put a finished hand on hold after 5s.
    // The transaction still verifies the full saved game and each source field.
    const writes = [pendingGames.get(m.id), ...Array.from(docs.keys(), path => pendingUnits.get(path))].filter(Boolean);
    const pending = await Promise.race([Promise.all(writes), timeout(20000)]);
    if (!pending || !pending.every(Boolean)) throw Error('Waiting for campaign saves');
    await F.runTransaction(db, async tx => {
      const saved = (await tx.get(game)).data();
      if (!saved?.mg || saved.mg.paid?.[key] || payoutState(saved) !== state) throw Error('Game changed');
      for (const row of docs.values()) {
        const data = (await tx.get(row.ref)).data();
        if (Object.keys(row.before).some(k => data?.[k] !== row.before[k])) throw Error('Purse changed');
      }
      if (OUT || !N.campaignReady() || !g.msgs.some(x => x.id === m.id && payoutState(x) === state) ||
          purses.some(p => !p.matches(p.find()))) throw Error('Campaign changed');
      for (const row of docs.values()) if (Object.keys(row.after).length) tx.set(row.ref, row.after, {merge:true});
      tx.update(game, receipt);
    });
    // A transaction can resolve before the watch callback. Advance both comparison
    // caches and live cards now, preserving newer snapshots and other edits.
    for (const [path, row] of docs) for (const [id, j] of Object.entries(row.after)) {
      const u = KNOWN.get(path)?.units;
      if (!u || u[id] !== row.before[id]) continue;
      u[id] = j;
      if (isCardDoc(path)) {
        const source = path === 'game/chars' ? CH.base : CH.party[path.slice(8)];
        if (source) source[id] = j;
        acceptCard({nu:u, path}, id);
      }
    }
    const current = g.msgs.find(x => x.id === m.id);
    if (current && payoutState(current) === state) { Object.assign(current, receipt); mSet(m.id, current); }
    for (const p of purses) {
      const o = p.find(); if (!o || !p.net) continue;
      if (balance(o) === p.before) o.gold = p.before + p.net;
      if (o.player && balance(o) === p.before + p.net) N.purseNote?.(o, 'gold', p.before);
    }
  }
  return track(commit(), err => onFailure?.(payoutProblem(err))).finally(() => { payingUnits.clear(); queueSync(); });
};
function syncNow(){
  clearTimeout(_sq); if (!live || N.TEST || OUT) return;
  saveLocal();
  if (!N.campaignReady()) { saveDeferred(); syncMsgs(); return; }
  restoreDeferred();
  refused = false;
  const g = G();
  if (isGM()) {
    /* characters of players in a party live in that party's document (parties/<id>), so other parties never receive them */
    /* inventory copies of catalog items carry the item's class for players (N.invTagAll) */
    if (LOADED.has('gm/items') && charsReady()) N.invTagAll();
    if (charsReady()) {
      const inParty = new Set(g.groups.filter(x => x.party).flatMap(x => x.seats));
      writeUnits('game/chars', Object.fromEntries(Object.entries(g.chars).filter(([, c]) => !inParty.has(c.player))));
      for (const pt of g.groups.filter(x => x.party)) writeUnits('parties/' + pt.id, Object.fromEntries(Object.entries(g.chars).filter(([, c]) => pt.seats.includes(c.player))));
      /* this device's own writes don't come back as changes, so keep its copies of those documents in step with what it wrote */
      if (KNOWN.get('game/chars')) CH.base = {...KNOWN.get('game/chars').units};
      for (const pt of g.groups.filter(x => x.party)) if (KNOWN.get('parties/' + pt.id)) CH.party[pt.id] = {...KNOWN.get('parties/' + pt.id).units};
    }
    /* fights being set up, fights in private chats and fights in GM notes stay in gm/combat, one unit per chat */
    const all = N.allFights(), mine = Object.fromEntries(Object.entries(all).filter(([ch, cb]) => gmKept(ch, cb)));
    writeUnits('gm/combat', Object.fromEntries(Object.entries(mine).map(([ch, cb]) => [ch, combatOut(cb)])));
    /* what this device just wrote is the newest copy (its own writes don't come back as changes) */
    SC = mine;
    const tbl = all.table?.state === 'live' ? all.table : null;
    writeUnits('game/combat', {c:combatOut(tbl || N.freshCombat())}); GC = tbl;
    /* a fight in a private chat is written only to that player's own fights/<seat> document, a group chat's to fights/<group id> */
    for (const [st, ch] of [...N.seats().map(s => [s, 'dm-' + s]), ...g.groups.map(x => [x.id, 'grp-' + x.id])]) {
      const path = 'fights/' + st, f = all[ch]?.state === 'live' ? all[ch] : null;
      if (!LOADED.has(path)) { listenFight(st); continue; }
      /* an open store in that chat rides along in the same document (unit s); until gm/shops has loaded, the one there stays */
      const sh = N.shopOpen(ch), was = KNOWN.get(path).units.s;
      writeUnits(path, {c:f ? combatOut(f) : null, ...(LOADED.has('gm/shops') ? (sh ? {s:N.shopOut(sh)} : {}) : was ? {s:JSON.parse(was)} : {})}); PF[st] = f;
    }
    for (const [ch, cb] of Object.entries(mine)) SRC[ch] = cb;
    if (tbl) SRC.table = tbl;
    /* These have no per-seat projection. A missing private document must not stop them. */
    writeUnits('gm/shops', {...(g.shops || {}), _lib:g.shopLib || []});
    writeUnits('gm/crafts', {...(g.crafts || {})});
    writeUnits('gm/states', asUnits(g.states || []));
    writeUnits('game/emoji', asUnits(g.emoji));
    /* things shared with only some players go to each of those players' own only/<seat> document */
    publication = {rows:[], images:new Map(), blocked:false};
    try {
    const only = Object.fromEntries(N.seats().map(st => [st, {}]));
    const share = (x, kind, key, pub) => { const a = N.audOf(x, kind); if (a === '*') return pub; if (a !== 'gm') for (const st of a) if (only[st]) only[st][key] = pub; return null; };
    /* the GM's links (N.xl) in what players get: a link to a hidden wiki entry goes out as its plain name; a player's own copies
       (revealed cards) keep only links to what that player can see */
    const wikiFor = (id, st) => { const e = g.wiki.find(x => x.id === id); return !!e && N.audSeats(e, 'wiki').includes(st); };
    const nameFor = (id, st) => g.chars[id]?.player === st || N.revOf(id, st).includes('name');
    /* a wiki link a player can't follow stays as a locked link (N.linkScrub 'lock'); a link to a deleted entry becomes plain words */
    const wikiHas = id => g.wiki.some(e => e.id === id);
    const pubLink = (k, id) => k !== 'wiki' || (g.wiki.some(e => e.id === id && N.audOf(e, 'wiki') !== 'gm') || (wikiHas(id) ? 'lock' : false));
    const seatLink = st => (k, id) => k === 'wiki' ? wikiFor(id, st) || (wikiHas(id) ? 'lock' : false) : nameFor(id, st);
    if (LOADED.has('gm/maps')) {
      for (const m of g.maps) for (const src of [m.src, ...(m.fl || []).map(f => f.src)]) {
        if (!src?.startsWith('fs:')) continue;
        const id = N.picBase(src).slice(3), a = N.audOf(m, 'map'), vis = a === '*', aud = Array.isArray(a) ? a : [], k = visKey(vis, aud);
        publishPicture(id, k, {vis, aud});
      }
      writeUnits('gm/maps', asUnits(g.maps, (m,i) => ({...m, pins:m.pins.map(p => pinOut(m, p)), o:i})));
      /* places shown to some players only: a map everyone sees carries the public places, and each of those players gets
         their own extra places in only/<seat> (key q:<map id>); a map for some players carries each one's own places */
      const pinPub = (m, p) => { const {see, ...o} = pinOut(m, p); if (o.wiki && pubLink('wiki', o.wiki) !== true) delete o.wiki; return {...o, vis:true}; }, forSeat = (p, st) => !p.vis && p.type !== 'party' && (p.see || []).includes(st);
      const pinsFor = (m, st) => m.pins.filter(p => p.vis || p.type === 'party' || (st && forSeat(p, st))).map(p => pinPub(m, p));
      writeUnits('game/maps', asUnits(g.maps, (m,i) => {
        const a = N.audOf(m, 'map'), {see, ...pub} = m;
        if (a === '*') { for (const st of N.seats()) { const x = m.pins.filter(p => forSeat(p, st)); if (x.length && only[st]) only[st]['q:' + m.id] = x.map(p => pinPub(m, p)); } return {...pub, pins:pinsFor(m, null), o:i}; }
        if (a !== 'gm') for (const st of a) if (only[st]) only[st]['m:' + m.id] = {...m, pins:pinsFor(m, st), o:i};
        return null;
      }));
    }
    if (LOADED.has('gm/wiki')) {
      /* pictures in a wiki entry can be read by the same people as the entry */
      /* a section's pictures can be read by whoever reads the section: everybody on the entry, its players, or only the GM */
      const picAud = (src, a) => {
        if (!src?.startsWith('fs:')) return;
        const id = N.picBase(src).slice(3), vis = a === '*', aud = Array.isArray(a) ? a : [], k = visKey(vis, aud);
        publishPicture(id, k, {vis, aud});
      };
      for (const e of g.wiki) {
        const a = N.audOf(e, 'wiki');
        for (const p of N.wikiPics(e)) picAud(p.src, a);
        for (const pt of e.parts || []) { const to = N.partTo(pt), pa = a === 'gm' || to === 'gm' ? 'gm' : to === 'all' ? a : (pt.see || []).filter(st => a === '*' || a.includes(st));
          for (const p of pt.imgs || []) picAud(p.src, Array.isArray(pa) && !pa.length ? 'gm' : pa); }
      }
      writeUnits('gm/wiki', asUnits(g.wiki));
      /* sections for everybody go out with the entry; GM-only sections never leave the GM (o = the section's place in the entry) */
      const partPub = (p, o) => ({id:p.id, h:p.h || '', text:p.text || '', o, ...(p.imgs?.length ? {imgs:p.imgs} : {}), ...(p.car ? {car:p.car} : {})});
      writeUnits('game/wiki', asUnits(g.wiki, (e,i) => { const {secret, parts, ...pub} = e, all = (parts || []).map((p, o) => N.partTo(p) === 'all' ? partPub(p, o) : null).filter(Boolean);
        return share(e, 'wiki', 'w:' + e.id, N.linkScrub({...pub, ...(all.length ? {parts:all} : {}), o:i}, pubLink)); }));
      /* sections of an entry for some players only: each of them gets just the sections picked for them, in their own only/<seat> */
      for (const e of g.wiki) if (e.parts?.length) for (const st of N.audSeats(e, 'wiki')) {
        const mine = e.parts.map((p, o) => N.partTo(p) === 'some' && (p.see || []).includes(st) ? {...partPub(p, o), to:'some'} : null).filter(Boolean);
        if (mine.length && only[st]) only[st]['p:' + e.id] = N.linkScrub(mine, pubLink);
      }
    }
    writeUnits('gm/npcs', asUnits(g.npcs.map(n => ({...n, occ:n.job || ''}))));
    writeUnits('gm/items', asUnits(g.items || [], x => x));
    /* item notes for some players only (N.itemPvFor): until gm/items has loaded, each player keeps the ones they have */
    for (const st of N.seats()) { if (!only[st]) continue;
      if (!LOADED.has('gm/items')) { const was = KNOWN.get('only/' + st)?.units.iv; if (was) only[st].iv = JSON.parse(was); continue; }
      const iv = {}; for (const it of g.items || []) { const l = N.itemPvFor(it, st); if (l.length) iv[N.pvKey(it.name)] = l; }
      if (Object.keys(iv).length) only[st].iv = iv; }
    /* Older tabs restore gm/tests as whole cards. Never publish partial boards there, or
       into the legacy in-memory slot. Only project to the owner in a visible fight. */
    writeUnits('gm/trialBoards', g.trialBoards || {});
    for (const cb of N.testLive?.() || []) {
      const test = g.trialBoards?.[cb.id];
      if (!test?.trial || cb.ch === 'gm' || (cb.ch !== 'table' && !N.chKey(cb.ch))) continue;
      for (const pc of N.pcsIn(cb.ch)) {
        const card = test.c?.[pc.id], to = only[pc.player];
        if (!to || !card || !cb.tokens.some(t => t.kind === 'pc' && t.ref === pc.id)) continue;
        const {conDf, ...board} = card;
        (to.trial = to.trial || {})[cb.id] = board;
      }
    }
    writeUnits('gm/misc', {npcs:g.quick, foes:g.foes, recent:g.recent, pics:g.pics, picdirs:g.picDirs || [], casts:g.casts, extras:g.extras, rev2:g.rev || {}, wl:g.wlinks || {}, hlocs:g.hlocs || {}, rnotes:g.rnotes || {}, npcdirs:g.npcDirs || [], cal:g.calEv || [], cpics:g.cpics || {}, sdrafts:g.sdrafts || [], dndrafts:g.dndrafts || [], ndrafts:g.ndrafts || [], pcx:g.pcx || {}, wheels:g.wheels || [], cardpics:g.cardPics || {}, fow:g.fow || {}});
    /* Jake 2026-12-09: the picture library pictures and folders the GM showed a player (N.plFor), in their only/<seat> (pl).
       Until gm/misc has loaded, each player keeps the ones they have */
    for (const st of N.seats()) { if (!only[st]) continue;
      if (!LOADED.has('gm/misc')) { const was = KNOWN.get('only/' + st)?.units.pl; if (was) only[st].pl = JSON.parse(was); continue; }
      const pl = N.plFor(st); if (pl.p.length) only[st].pl = pl; }
    /* the fog the GM painted away (or back) on the 3D map for each player (js/fow.js), in their only/<seat> (fw) */
    for (const st of N.seats()) { if (!only[st]) continue;
      if (!LOADED.has('gm/misc')) { const was = KNOWN.get('only/' + st)?.units.fw; if (was) only[st].fw = JSON.parse(was); continue; }
      const fw = (g.fow || {})[st]; if (fw && fw.length) only[st].fw = fw; }
    /* a roll's GM note goes to the players the GM picked for it: just the words, keyed by the roll's message */
    for (const st of N.seats()) { if (!only[st]) continue; const rn = {};
      for (const [id, n] of Object.entries(g.rnotes || {})) { const x = N.rnFor(n, st); if (x) rn[id] = x; }
      if (Object.keys(rn).length) only[st].rn = rn; }
    /* parts of a card the GM revealed to single players: each gets only their own parts (N.revealed) */
    for (const [id, by] of Object.entries(g.rev || {})) {
      const c = g.chars[id], n = !c && g.npcs.find(x => x.id === id), card = c && c.built ? N.withX(c) : n; if (!card) continue;
      for (const [st, keys] of Object.entries(by)) if (keys.length && only[st] && st !== c?.player) { const r = N.revealed(card, !!c, keys); if (r) only[st]['r:' + id] = N.linkScrub(r, seatLink(st)); }
    }
    /* a PC's own aliases and other pictures (GM-only in gm/misc): its player gets them in their own only/<seat> */
    for (const [id, x] of Object.entries(g.pcx || {})) { const c = g.chars[id]; if (c && c.built && only[c.player] && x && ((x.pics || []).length || Object.keys(x.al || {}).length)) (only[c.player].px = only[c.player].px || {})[id] = x; }
    /* wiki pages linked to a card (N.cardWiki): each player gets the ones they can read, for their own card and cards whose name they know */
    if (LOADED.has('gm/wiki')) for (const [id, ws] of Object.entries(g.wlinks || {})) for (const st of N.seats()) {
      if (!only[st] || !(g.chars[id] || g.npcs.some(n => n.id === id)) || !nameFor(id, st)) continue;
      const l = (ws || []).filter(w => wikiFor(w, st)); if (l.length) only[st]['l:' + id] = l;
    }
    if (LOADED.has('gm/news')) {
      /* pictures in an issue can be read by the same people as the issue */
      for (const i of g.news.issues) for (const src of N.newsPics(i)) {
        if (!src.startsWith('fs:')) continue;
        const id = N.picBase(src).slice(3), a = N.audOf(i, 'news'), vis = a === '*', aud = Array.isArray(a) ? a : [], k = visKey(vis, aud);
        publishPicture(id, k, {vis, aud});
      }
      writeUnits('gm/news', Object.fromEntries(g.news.issues.map(i => [i.id, i])));
      writeUnits('game/news', Object.fromEntries(g.news.issues.map(i => [i.id, share(i, 'news', 'n:' + i.id, i)]).filter(e => e[1])));
    }
    /* wiki categories and the GIF search key; the server copy is read back into g first, so writing it all is safe */
    { const meta = {}; if (g.cats) meta.cats = g.cats; if (g.gifKey) meta.gif = g.gifKey; if (g.gmPic) meta.gmpic = g.gmPic; if (g.mapDirs?.length) meta.mapdirs = g.mapDirs;
      /* the calendar: each chat's today, and the events every player sees; events for some players go to their only/<seat> (ce) */
      if (Object.keys(g.calDates || {}).length) meta.cald = g.calDates;
      if (g.calYear) meta.caly = g.calYear;
      if (Object.values(g.calLabels || {}).some(Boolean)) meta.call = g.calLabels;
      /* the GM's Office Hours (js/officehours.js): everyone reads them */
      if ((g.ofh || []).length) meta.ofh = g.ofh;
      const evOut = e => { const {gm, see, ...o} = e; return {...o, note:e.note || '', y:e.y || ''}; };
      const pub = (g.calEv || []).filter(e => N.audOf(e, 'wiki') === '*').map(evOut); if (pub.length) meta.cale = pub;
      for (const e of g.calEv || []) { const a = N.audOf(e, 'wiki'); if (Array.isArray(a)) for (const st of a) if (only[st]) (only[st].ce = only[st].ce || []).push(evOut(e)); }
      writeUnits('game/meta', meta); }
    for (const [st, units] of Object.entries(only)) {
      const path = 'only/' + st;
      if (!LOADED.has(path)) {
        /* An empty projection can be a revocation. Until we know the previous contents
           we cannot validate the size or stage all the required deletions. */
        listenOnly(st);
        publication.blocked = true;
        if (DENIED.has(path) && !RULES_WARNED) {
          RULES_WARNED = true;
          syncErr('Shared campaign changes are on hold. Norne couldn’t read a player’s private copy. Check the database rules and reload.');
        }
        continue;
      }
      writeUnits(path, units);
    }
    if (!publication.blocked) submitUnits(publication.rows, publication.images);
    else if (publication.rows.length || publication.images.size || hasDeferred()) refused = true;
    } finally { publication = null; }
  } else {
    const mine = g.P[g.role]?.char;
    const pt = N.partyOf(g.role);
    if (mine && g.chars[mine]) { const path = pt ? 'parties/' + pt.id : 'game/chars'; writeUnits(path, {[mine]:g.chars[mine]}, true);
      /* this device's own writes don't come back as changes, so its copy of the document has to follow what it wrote:
         otherwise the next change to game/chars rebuilt the cards from the old copy and this card jumped back (and was saved so) */
      const k = KNOWN.get(path); if (k) { if (pt) CH.party[pt.id] = {...k.units}; else CH.base = {...k.units}; } }
    /* partial: the same document can hold an open store (unit s), which only the GM writes */
    for (const [ch, cb] of Object.entries(N.allFights())) if (cb.state === 'live') { const s = N.chKey(ch); writeUnits(s ? 'fights/' + s : 'game/combat', {c:combatOut(cb)}, true); }
  }
  syncMsgs();
  finishDeferred();
}
let _sq = 0, RULES_WARNED = false;
/* the GM keeps each player's only/<seat> document in step */
function listenOnly(st){
  const path = 'only/' + st;
  if (!ONLY_ON.has(path)) ONLY_ON.set(path, listenDoc(path, () => {}, true).then(queueSync));
  return ONLY_ON.get(path);
}
const ONLY_ON = new Map();
/* the GM follows every seat's private fight document, so a player's moves in a private fight come back */
function listenFight(st){
  const path = 'fights/' + st;
  if (FIGHT_ON.has(path)) return LOADED.has(path) ? null : FIGHT_ON.get(path);
  const p = listenDoc(path, u => { PF[st] = u.c ? JSON.parse(u.c) : null; PSH[st] = u.s ? JSON.parse(u.s) : null; setCombat(); setShops(); }, true).then(() => { if (LOADED.has(path) && isGM()) queueSync(); });
  FIGHT_ON.set(path, p); return p;
}
const FIGHT_ON = new Map();
/* a private fight can't start until the rules that guard fights/<seat> are published */
N.fightBlocked = ch => { const s = N.chKey(ch); return !!s && isGM() && !LOADED.has('fights/' + s); };
const queueSync = () => { clearTimeout(_sq); _sq = setTimeout(syncNow, 250); };
N.syncNow = syncNow;
N.queueSync = queueSync;

/* ---------- applying what arrives ---------- */
let GC = null, SC = {}; const PF = {}, SRC = {}, PSH = {};
/* a player's stores: the open one in their private chat and in each group chat they are in (the GM's come from gm/shops) */
function setShops(){
  const g = G(); if (isGM()) return;
  const out = {}, mine = [[g.role, 'dm-' + g.role], ...(g.groups || []).map(x => [x.id, 'grp-' + x.id])];
  for (const [st, ch] of mine) if (PSH[st]?.state === 'open') out[ch] = PSH[st];
  g.shops = out;
}
/* what the GM keeps in gm/combat: any fight being set up, and live fights outside the table chat.
   A fight in GM notes lives only there, so players never get it */
const gmKept = (ch, cb) => cb.state === 'setup' || (cb.state === 'live' && (ch === 'gm' || !!N.chKey(ch)));
const OLDBG = {forest:'dark-forest', tavern:'town-alley', street:'town-alley', cave:'cave-temple-deep', castle:'castle-ramparts', swamp:'dark-forest', snow:'mountain-pass-raid', ship:'harbor-ship'};
/* Fights are also written in the old app's shape (bg key, scene, zone color), so rolling the site back keeps them working. */
const oldBg = src => ({'dark-forest':'forest', 'town-alley':'tavern', 'cave-temple-deep':'cave', 'castle-ramparts':'castle', 'mountain-pass-raid':'snow', 'harbor-ship':'ship'})[(String(src).match(/^art\/bg\/([\w-]+)\.jpg$/) || [])[1]] || 'forest';
const combatOut = ({_tid, _tsig, _tturn, ...c}) => ({...c, art:c.bg, bg:oldBg(c.bg), scene:c.aspects, zones:c.zones.map(z => ({...z, color:z.col})), tokens:c.tokens.map(t => figTokOut(c, npcTokOut(t, c)))});
/* the 3D fight's look for each fighter (js/figauto.js), worked out where the cards are and carried on the token, because
   players can't read NPC cards (and not always other players' cards) */
const figTokOut = (c, t) => { if (!N.fig3d || (N.cbKind && N.cbKind(c) !== 'fight')) return t;
  const sp = N.fig3d(t); return sp && sp.k ? {...t, l3:{k:sp.k, l:sp.l, w:sp.w, b:sp.b}} : t; };
/* a named NPC's token carries a copy of its card's consequences, so players (who can't read NPC cards) see them in the fight */
/* players don't get the GM's NPC cards, so a card NPC's figure goes out on its token (figures for everyone, 2026-11-11) */
const npcTokOut = (t, cb) => { if (t.kind !== 'npc') return t; const card = G().npcs.find(x => x.id === t.ref), n = t.type !== 'nameless' && (N.trialCard?.(t, cb) || card);
  return {...t, ...(t.label == null ? {label:''} : {}), ...(n ? {cons:{...(n.cons || {})}, conSt:n.conSt ? {...n.conSt} : null, conKind:n.conKind ? {...n.conKind} : null} : {}), ...(card && card.fig ? {fig:card.fig} : card && card.race && N.figRace && N.figRace(card.race) ? {frace:N.figRace(card.race)} : {})}; };
function normCombat(c){
  if (!c) return N.freshCombat();
  const f = N.freshCombat(), legacy = !c.joined;
  c = Object.assign(f, c);
  if (c.art && oldBg(c.art) === c.bg) c.bg = c.art;
  delete c.art;
  /* the old app had no invite or join step: anyone with a token was already in */
  if (legacy) { const pcs = c.tokens.filter(t => t.kind === 'pc'); c.invited = pcs.map(t => t.ref); c.joined = pcs.map(t => G().chars[t.ref]?.player || t.ref.replace(/^pc/, 'p')); }
  if (Array.isArray(c.scene)) c.aspects = c.scene;
  delete c.scene;
  /* the old app named painted backdrops (forest, tavern…); map them onto the art library */
  if (!/^(fs:|art\/|img\/|data:|https?:)/.test(c.bg || '')) c.bg = OLDBG[c.bg] ? `art/bg/${OLDBG[c.bg]}.jpg` : N.FIGHTBG;
  const n = c.zones.length, cols = Math.min(3, Math.max(1, n)), rows = Math.ceil(n / cols) || 1;
  c.zones.forEach((z, i) => {
    z.col = z.color || z.col || N.ZCOL[i % N.ZCOL.length]; delete z.color;
    if (z.x == null) { const r = Math.floor(i / cols), k = i % cols; Object.assign(z, {x:3 + k * (94 / cols), y:8 + r * (86 / rows), w:94 / cols - 3, h:86 / rows - 6}); }
    if (z.aspect == null) z.aspect = '';
  });
  const same = {}; c.tokens.forEach(t => { if (t.kind === 'npc') same[t.name] = (same[t.name] || 0) + 1; });
  c.tokens.forEach(t => { if (t.kind === 'npc') { if (t.label && t.name && !/\d$/.test(t.name) && same[t.name] > 1) t.name = `${t.name} ${t.label.replace(/^\D+/, '')}`; if (!t.side) t.side = 'foe'; } });
  return c;
}
/* the fights this screen knows, one per chat: the one at the table (game/combat) and those in private chats
   (fights/<seat>). The GM keeps fights being set up and fights in private chats in gm/combat too, and takes the
   player's copy of a private fight when it is the same fight (it has their moves). A copy that hasn't changed
   since it last arrived keeps the fight on screen as it is. */
function setCombat(){
  const g = G(), src = {}, cur = N.allFights(), out = {};
  if (isGM()) {
    for (const [ch, x] of Object.entries(SC)) {
      if (!x?.id || !gmKept(ch, x)) continue;
      const p = PF[N.chKey(ch)]; src[ch] = x.state === 'live' && p && p.id === x.id && p.state === 'live' ? p : x;
    }
    if (!src.table && GC?.state === 'live') src.table = GC;
    /* the GM's own fights stay until the GM ends them, even before they are saved */
    Object.assign(out, cur);
    /* ...but one this device had from the server, and the server no longer has, was ended or cancelled on the GM's other
       device: keeping it here wrote it back on the next tap and the fight came back for everyone */
    for (const ch of Object.keys(out)) if (!src[ch] && SRC[ch]?.id && cur[ch]?.id === SRC[ch].id) delete out[ch];
  } else {
    if (GC?.state === 'live') src.table = GC;
    if (PF[g.role]?.state === 'live') src['dm-' + g.role] = PF[g.role];
    for (const gr of g.groups || []) if (PF[gr.id]?.state === 'live') src['grp-' + gr.id] = PF[gr.id];
  }
  for (const [ch, c] of Object.entries(src)) out[ch] = SRC[ch] === c && cur[ch] ? cur[ch] : normCombat(c);
  for (const k of Object.keys(SRC)) delete SRC[k];
  Object.assign(SRC, src);
  g.fights = out;
  g.combat = out[g.fch] || Object.assign(N.freshCombat(), {ch:g.fch});
}
function normMap(m){
  m.pins = (m.pins || []).map(p => {
    if (p.x != null && m.w) { p.rx = p.x / m.w; p.ry = p.y / m.h; }
    if (p.type === 'party') p.vis = true;
    if (!N.PINT[p.type]) p.type = 'note';
    return p;
  });
  return m;
}
function setMaps(u){ G().maps = vals(u).sort(byO).map(normMap); }
/* a player's view: what everyone sees plus what the GM shared with them alone (only/<seat>, keys w: m: n:) */
const PUB = {wiki:{}, maps:{}, news:{}}, MINE = {wiki:{}, maps:{}, news:{}}, GMNEWS = {};
let MINEP = {}, MINEQ = {};
const KIND = {w:'wiki', m:'maps', n:'news'};
function mergeView(){
  const g = G(), all = k => vals({...PUB[k], ...MINE[k]});
  if (!isGM()) { g.wiki = all('wiki').sort(byO).map(e => MINEP[e.id] ? {...e, parts:[...(e.parts || []).map(p => ({...p, to:'all'})), ...JSON.parse(MINEP[e.id])].sort((a,b) => (a.o ?? 0) - (b.o ?? 0))} : e.parts ? {...e, parts:e.parts.map(p => ({...p, to:'all'}))} : e); g.maps = all('maps').sort(byO).map(m => { const x = MINEQ[m.id]; if (x) { const ids = new Set((m.pins || []).map(p => p.id)); m = {...m, pins:[...(m.pins || []), ...JSON.parse(x).filter(p => !ids.has(p.id))]}; } return normMap(m); }); }
  g.news.issues = vals(isGM() ? {...PUB.news, ...GMNEWS} : {...PUB.news, ...MINE.news}).sort((a,b) => (+a.no || 0) - (+b.no || 0));
}
function setMine(u){
  for (const k of Object.values(KIND)) MINE[k] = {};
  MINEP = {}; MINEQ = {};
  for (const [key, j] of Object.entries(u)) if (key.startsWith('p:')) MINEP[key.slice(2)] = j; else if (key.startsWith('q:')) MINEQ[key.slice(2)] = j;
  G().known = {}; for (const [key, j] of Object.entries(u)) if (key.startsWith('r:')) { try { G().known[key.slice(2)] = JSON.parse(j); } catch(e) {} }
  try { G().pcTrials = u.trial ? JSON.parse(u.trial) : {}; } catch(e) { G().pcTrials = {}; }
  try { G().ivMine = u.iv ? JSON.parse(u.iv) : {}; } catch(e) { G().ivMine = {}; }
  try { G().rnMine = u.rn ? JSON.parse(u.rn) : {}; } catch(e) { G().rnMine = {}; }
  try { G().pxMine = u.px ? JSON.parse(u.px) : {}; } catch(e) { G().pxMine = {}; }
  try { G().calMine = u.ce ? JSON.parse(u.ce) : []; } catch(e) { G().calMine = []; }
  try { G().plMine = u.pl ? JSON.parse(u.pl) : null; } catch(e) { G().plMine = null; }
  try { G().fwMine = u.fw ? JSON.parse(u.fw) : []; } catch(e) { G().fwMine = []; }
  G().wlinks = {}; for (const [key, j] of Object.entries(u)) if (key.startsWith('l:')) { try { G().wlinks[key.slice(2)] = JSON.parse(j); } catch(e) {} }
  for (const [key, j] of Object.entries(u)) { const k = KIND[key[0]]; if (k && key[1] === ':') MINE[k][key.slice(2)] = j; }
  mergeView();
}
/* reveal lists from before names were their own part: everything already revealed keeps its name and picture */
function revFrom1(j){ const r = j ? JSON.parse(j) : {}; for (const by of Object.values(r)) for (const st of Object.keys(by)) if (by[st].length) by[st] = [...new Set(['name', 'pic', ...by[st]])]; return r; }
function normNpc(n){
  const v = N.stressVals(0);
  return Object.assign({race:'', job:n.occ || '', hc:'', trouble:'', aspects:[], skills:{}, magic:'', stunts:[], refresh:3, fp:3, bio:'', notes:'', type:'supporting', portrait:null,
    stressV:{phys:v, ment:v}, stress:{phys:v.map(() => false), ment:v.map(() => false)}, cons:{mild:'', moderate:'', severe:''}}, n, {job:n.job ?? n.occ ?? ''});
}
/* a character's colour follows its seat; kept off the saved copy */
N.decorate = c => {
  if (!c) return c;
  Object.defineProperty(c, 'color', {get:() => G().P[c.player]?.color || N.seatColor(c.player || 'p1'), enumerable:false, configurable:true});
  if (!c.disc) Object.defineProperty(c, 'disc', {value:{}, enumerable:false, configurable:true, writable:true});
  if (!c.inv) c.inv = [];
  if (!c.cons) c.cons = {mild:'', moderate:'', severe:''};
  return c;
};

/* a change from someone else redraws the page, but never under someone who is typing in a form */
let _rq = 0, _late = false;
const typing = () => { const a = document.activeElement; return !!a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && !a.closest('.composer, .fc-comp') && V && V.root.contains(a); };
function changed(){ if (!live) return; clearTimeout(_rq); _rq = setTimeout(() => { if (typing()) { _late = true; return; } _late = false; if (readyCheck()) N.renderAll(); }, 40); }
document.addEventListener('focusout', () => { if (_late) setTimeout(() => { if (_late && !typing()) changed(); }, 0); });

function applyMembers(list){
  const g = G(); N.MEMBERS = list;
  const gmM = list.find(m => m.role === 'gm');
  g.P = {gm:{id:'gm', name:(gmM?.name || 'GM').trim().split(/\s+/)[0] || 'GM', color:'var(--c-gm)'}};
  /* someone with several characters has a seat for each (seats); role is the one they are playing now */
  const rows = [];
  for (const m of list.filter(m => isSeat(m.role))) for (const s of N.seatsOf(m)) rows.push([s, m]);
  for (const [s, m] of rows.sort((a, b) => a[0].slice(1) - b[0].slice(1))) {
    const who = (m.name || 'Player').trim() || 'Player';
    g.P[s] = {id:s, name:who, who, char:'pc' + s.slice(1), color:N.seatColor(s), uid:m.uid, dm:dmOpenOf(m).includes(s), ...(N.seatsOf(m).length > 1 ? {multi:true, on:m.uid === ME?.uid ? s === G().role : m.role === s} : {})};
  }
  nameSeats(); ensureChars();
}
/* The seats of an account that have a private chat with the GM (members/<uid>.dmOpen). Players let in before
   dmOpen existed have no list and keep the private chats they had (DM_LEGACY); new ones start with none. */
const DM_LEGACY = true;
const dmOpenOf = m => Array.isArray(m.dmOpen) ? m.dmOpen : DM_LEGACY ? N.seatsOf(m) : [];
N.setDm = (seat, on) => {
  if (!isGM()) return;
  const m = N.MEMBERS.find(x => isSeat(x.role) && N.seatsOf(x).includes(seat)); if (!m) return;
  const cur = dmOpenOf(m).filter(s => s !== seat), next = on ? [...cur, seat] : cur;
  m.dmOpen = next; if (G().P[seat]) G().P[seat].dm = on;
  track(F.updateDoc(dref('members/' + m.uid), {dmOpen:next}));
};
/* every seat this account holds, the one played now first */
N.seatsOf = m => [...new Set([m.role, ...(m.seats || [])])].filter(isSeat);
/* a person with several characters shows as "Jack · Brann" for each one, so their chats can be told apart */
function nameSeats(){
  const g = G();
  for (const p of Object.values(g.P)) if (p.multi) { const c = g.chars[p.char]; p.name = c?.built && c.short ? `${p.who} · ${c.short}` : `${p.who} (seat ${p.id.slice(1)})`; }
}
/* every seated player gets an empty character card, made on the GM's device */
function ensureChars(){
  const g = G();
  if (!isGM() || !charsReady()) return;
  let add = false;
  for (const s of N.seats()) { const id = g.P[s].char; if (!g.chars[id]) { g.chars[id] = N.decorate(N.blankChar(id, s)); add = true; } }
  if (add) queueSync();
}

/* ---------- this device: unread marks and appearance ---------- */
/* each character keeps its own unread marks on this device, as if it were a different person */
const LKEY = () => 'norne-seen-' + ME.uid + (ME.seats?.length > 1 && isSeat(G().role) ? '-' + G().role : '');
function loadLocal(){ const g = G(); try { const d = JSON.parse(localStorage.getItem(LKEY()) || '{}'); g.seen[g.role] = d.t || {}; g.news.seen[g.role] = d.n || []; } catch(e) { g.seen[g.role] = {}; g.news.seen[g.role] = []; } }
/* several tabs share these marks: each one keeps the newest of its own and the stored ones, so a tab
   left open on another screen never brings back the unread dots for chats read in this one */
function mergeLocal(d){
  const g = G(), t = g.seen[g.role] || (g.seen[g.role] = {}), n = g.news.seen[g.role] || (g.news.seen[g.role] = []); let more = false;
  for (const [ch, at] of Object.entries(d?.t || {})) if (typeof at === 'number' && at > (t[ch] || 0)) { t[ch] = at; more = true; }
  for (const id of d?.n || []) if (!n.includes(id)) { n.push(id); more = true; }
  return more;
}
function saveLocal(quiet){ const g = G(); try { mergeLocal(JSON.parse(localStorage.getItem(LKEY()) || '{}')); localStorage.setItem(LKEY(), JSON.stringify({t:g.seen[g.role] || {}, n:g.news.seen[g.role] || []})); } catch(e) {} if (!quiet) saveSeen(); }
/* Jake: read marks follow the person across devices. seen/<uid> holds {<key>: {t, n}}, one key per character
   (same split as LKEY). Each device merges in the newest marks and writes its own a moment after they change */
const SKEY = () => (ME.seats?.length > 1 && isSeat(G().role) ? G().role : 'me');
let SEEN_OFF = null, SEEN_T = 0, SEEN_SENT = '';
function listenSeen(){
  if (SEEN_OFF || !ME?.uid || N.TEST) return;
  try { SEEN_OFF = F.onSnapshot(dref('seen/' + ME.uid), snap => { const d = snap.exists() ? snap.data()[SKEY()] : null; if (d && mergeLocal(d)) { saveLocal(true); N.renderAll(); N.clearNotes && N.clearNotes(Object.keys(d.t || {}).filter(c => !N.unread(G().role, c))); } }, e => console.warn('seen', e?.code)); } catch(e) {}
}
function saveSeen(){
  if (!ME?.uid || !F || N.TEST || !started) return;
  const g = G(), d = {t:g.seen[g.role] || {}, n:(g.news.seen[g.role] || []).slice(-300)}, j = JSON.stringify(d);
  if (j === SEEN_SENT) return;
  clearTimeout(SEEN_T); SEEN_T = setTimeout(() => { SEEN_SENT = j; F.setDoc(dref('seen/' + ME.uid), {[SKEY()]:d}, {merge:true}).catch(e => console.warn('seen', e?.code)); }, 2500);
}
addEventListener('storage', e => { if (!started || !ME || e.key !== LKEY()) return; try { if (mergeLocal(JSON.parse(e.newValue || '{}'))) N.renderAll(); } catch(err) {} });

/* ---------- start-up ---------- */
async function boot(view){
  V = view;
  opening('code');
  try { F = await import('../vendor/firebase.js'); } catch(e) { gate('<p>Norne couldn’t load. Check your connection, then reload the page.</p>'); return; }
  const app = F.initializeApp(FB); auth = F.getAuth(app);
  /* keep a copy of the campaign on this device, so the next start shows it at once and only fetches what changed */
  try { db = F.initializeFirestore(app, {ignoreUndefinedProperties:true, localCache:F.persistentLocalCache({tabManager:F.persistentMultipleTabManager(), cacheSizeBytes:200 * 1048576})}); CACHED = true; }
  catch(e) { console.warn('no device copy', e); db = F.initializeFirestore(app, {ignoreUndefinedProperties:true}); }
  if (EMU) {
    F.connectAuthEmulator(auth, 'http://127.0.0.1:9099', {disableWarnings:true}); F.connectFirestoreEmulator(db, '127.0.0.1', 8080);
    window.__emu = {F, db};
    window.__emuSignIn = (email, name) => F.signInWithCredential(auth, F.GoogleAuthProvider.credential(JSON.stringify({sub:email, email, name, email_verified:true})));
  }
  opening('account');
  F.onAuthStateChanged(auth, u => { if (started) { if (!OUT) location.reload(); return; } if (u) enter(u).catch(fail); else signInGate(); });
}
N.boot = boot;
async function enter(u){
  const email = (u.email || '').toLowerCase(), mref = dref('members/' + u.uid), gm = email === GM_EMAIL;
  opening('seat');
  /* Jack's GM test mode: a pretend table. The real campaign is never opened, read or written while it is on */
  let test = false; try { test = localStorage.getItem('norne-gmtest') === '1'; } catch(e) {}
  if (test && email === N.JACK && u.emailVerified === true) return startTest(u, email);
  try { WARM = CACHED && localStorage.getItem('norne-warm-' + u.uid) === '1'; } catch(e) {}
  /* the member document says which seat this person plays; the device's copy of it is enough to start */
  let made = false, last = '';
  F.onSnapshot(mref, MD, s => {
    if (s.metadata.hasPendingWrites) return;
    const server = !s.metadata.fromCache;
    if (!server && !WARM) return;
    if (!s.exists()) {
      if (server && !made) { made = true; F.setDoc(mref, {name:u.displayName || email.split('@')[0], email, role:gm ? 'gm' : 'pending', t:Date.now()}).catch(fail); }
      return;
    }
    const d = s.data();
    if (gm && d.role !== 'gm') { if (server && !made) { made = true; F.updateDoc(mref, {role:'gm'}).catch(fail); } return; }
    const j = JSON.stringify(d); if (j === last) return; last = j;
    /* each tab plays its own character: the one picked in this tab, else the one the account last picked (role) */
    const play = playSeat(u.uid, d);
    ME = {uid:u.uid, email, emailVerified:u.emailVerified === true, name:d.name, role:play, seats:d.seats?.length ? N.seatsOf(d) : []};
    if (started) { if (play !== G().role) location.reload(); else N.renderAll(); return; }
    if (d.role === 'gm' || isSeat(d.role)) start(play).catch(fail);
    else if (d.role === 'removed') gate(`<p>You don’t have a seat at this table any more. Ask the GM if that’s a mistake.</p>${outBtn}`);
    else gate(`<p>Hi ${esc(d.name)}, you’re signed in.</p><p class="fine">The GM still needs to let you in. Ask them to open <b>Players and sign-ins</b> in their menu. This page opens by itself once they do.</p>${outBtn}`);
  }, fail);
}
/* which character this browser tab plays. A tab keeps its pick (sessionStorage is per tab), so switching in one tab
   leaves the others alone; a new tab starts on the account's last pick. A seat the GM took away falls back to role. */
const TKEY = uid => 'norne-tab-seat-' + uid;
function playSeat(uid, d){
  if (!isSeat(d.role)) return d.role;
  let t = null; try { t = sessionStorage.getItem(TKEY(uid)); } catch(e) {}
  return t && N.seatsOf(d).includes(t) ? t : d.role;
}
/* GM test mode (Jack only): he is the GM of a made-up table (js/testtable.js). Every way of writing to the database
   is swapped for one that does nothing, nothing is listened to, and no push is sent, so nothing that happens here is real.
   Leaving (Profile, or the bar on top) reloads into the real table, untouched. */
async function startTest(u, email){
  started = true; N.TEST = true;
  ME = {uid:u.uid, email, emailVerified:true, name:u.displayName || 'Jack', role:'gm', seats:[]};
  const none = () => Promise.resolve(), gone = () => Promise.reject(new Error('test mode'));
  F = {...F, setDoc:none, updateDoc:none, deleteDoc:none, writeBatch:() => ({set(){}, update(){}, delete(){}, commit:none}), onSnapshot:() => () => {}, getDoc:gone, getDocFromCache:gone};
  N.fightBlocked = () => false;
  await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'js/testtable.js'; s.onload = res; s.onerror = () => rej(new Error('test table')); document.head.appendChild(s); });
  N.testTable(ME);
  const g = G(); g.role = 'gm'; g.me = ME; V.role = 'gm'; V.ui = N.newUi('gm'); V.ui.ch = 'grp-road';
  /* test mode shows the Minstrel Tool card on every load, so Jack can try it */
  if (N.mtour) setTimeout(() => N.mtour.load(false), 600);
  GROUPS_OK = GROUPS_DONE = true;
  gate(null); N.renderAll();
}
const keepTabSeat = s => { try { sessionStorage.setItem(TKEY(ME.uid), s); } catch(e) {} };
let MEMJ = false;
async function start(role){
  started = true; if (N.gated === OPENING) opening('campaign');
  const g = G(); g.role = role; V.role = role; V.ui = N.newUi(role); g.me = ME;
  if (isSeat(role)) keepTabSeat(role);
  loadLocal(); listenSeen();
  const docs = isGM()
    ? ['game/chars','game/combat','gm/combat','gm/maps','gm/wiki','gm/npcs','gm/misc','gm/items','gm/shops','gm/crafts','gm/states','gm/trialBoards','game/news','gm/news','game/maps','game/wiki','game/meta','game/emoji']
    : ['game/chars','game/combat','game/maps','game/wiki','game/news','game/meta','game/emoji'];
  requiredDocs = docs;
  const APPLY = {
    'game/chars': u => { CH.base = u; mergeChars(); ensureChars(); },
    'game/combat': u => { GC = u.c ? JSON.parse(u.c) : null; setCombat(); },
    /* one unit per chat; c is where the one fight lived before there could be several */
    'gm/combat': u => { SC = {}; for (const j of Object.values(u)) { const x = JSON.parse(j); if (x) SC[x.ch || 'table'] = x; } setCombat(); },
    'gm/maps': setMaps,
    'gm/wiki': u => { g.wiki = vals(u).sort(byO); },
    'gm/npcs': u => { g.npcs = vals(u).map(normNpc).sort((a,b) => a.name.localeCompare(b.name)); },
    'gm/crafts': u => { const o = {}; for (const [ch, j] of Object.entries(u)) { const x = JSON.parse(j); if (x && x.id) o[ch] = x; } g.crafts = o; },
    'gm/shops': u => { const o = {}; for (const [ch, j] of Object.entries(u)) { if (ch === '_lib') continue; const x = JSON.parse(j); if (x && x.id) o[ch] = x; } g.shops = o; g.shopLib = u._lib ? JSON.parse(u._lib) : []; },
    'gm/trialBoards': u => { g.trialBoards = Object.fromEntries(Object.entries(u).map(([k, j]) => [k, JSON.parse(j)]).filter(e => e[1])); },
    'gm/states': u => { g.states = vals(u).sort(byO).map(({o, ...x}) => x); },
    'gm/items': u => { g.items = vals(u).map(({o, ...x}) => N.ammoFix(x)).sort((a,b) => a.name.localeCompare(b.name)); },
    'gm/misc': u => { g.quick = u.npcs ? JSON.parse(u.npcs) : []; g.foes = u.foes ? JSON.parse(u.foes) : []; g.recent = u.recent ? JSON.parse(u.recent) : []; g.pics = u.pics ? JSON.parse(u.pics) : []; g.picDirs = u.picdirs ? JSON.parse(u.picdirs) : []; g.casts = u.casts ? JSON.parse(u.casts) : {}; g.extras = u.extras ? JSON.parse(u.extras) : {}; g.rev = u.rev2 ? JSON.parse(u.rev2) : revFrom1(u.rev); g.wlinks = u.wl ? JSON.parse(u.wl) : {}; g.hlocs = u.hlocs ? JSON.parse(u.hlocs) : {}; g.rnotes = u.rnotes ? JSON.parse(u.rnotes) : {}; g.npcDirs = u.npcdirs ? JSON.parse(u.npcdirs) : []; g.calEv = u.cal ? JSON.parse(u.cal) : []; g.cpics = u.cpics ? JSON.parse(u.cpics) : {}; g.sdrafts = u.sdrafts ? JSON.parse(u.sdrafts) : []; g.dndrafts = u.dndrafts ? JSON.parse(u.dndrafts) : []; g.ndrafts = u.ndrafts ? JSON.parse(u.ndrafts) : []; g.pcx = u.pcx ? JSON.parse(u.pcx) : {}; g.wheels = u.wheels ? JSON.parse(u.wheels) : []; g.cardPics = u.cardpics ? JSON.parse(u.cardpics) : {}; g.fow = u.fow ? JSON.parse(u.fow) : {}; },
    'game/news': u => { PUB.news = u; mergeView(); },
    'gm/news': u => { for (const k of Object.keys(GMNEWS)) delete GMNEWS[k]; Object.assign(GMNEWS, u); mergeView(); },
    'game/maps': u => { PUB.maps = u; mergeView(); },
    'game/wiki': u => { PUB.wiki = u; mergeView(); },
    'game/meta': u => { g.cats = u.cats ? JSON.parse(u.cats) : null; g.gifKey = u.gif ? JSON.parse(u.gif) : ''; g.gmPic = u.gmpic ? JSON.parse(u.gmpic) : null; g.mapDirs = u.mapdirs ? JSON.parse(u.mapdirs) : []; g.calDates = u.cald ? JSON.parse(u.cald) : {}; g.calPub = u.cale ? JSON.parse(u.cale) : []; g.calYear = u.caly ? JSON.parse(u.caly) : ''; g.calLabels = u.call ? JSON.parse(u.call) : {}; g.ofh = u.ofh ? JSON.parse(u.ofh) : []; },
    'game/emoji': u => { g.emoji = vals(u).sort(byO); },
  };
  /* The GM needs the seat list before requesting private fights and per-seat projections. */
  const members = new Promise(res => F.onSnapshot(F.collection(db, 'members'), MD, snap => {
    heard('members', snap.metadata.fromCache);
    if (snap.metadata.fromCache && !WARM && !SERVED.has('members')) return;
    if (MEMJ && !snap.docChanges().length) { res(); return; }
    MEMJ = true; applyMembers(snap.docs.map(d => ({uid:d.id, ...d.data()})));
    if (isGM()) N.seats().forEach(listenOnly);
    changed(); res();
  }, err => { unconfirmed('members'); fail(err); res(); }));
  const privateDocs = members.then(() => Promise.all(isGM()
    ? N.seats().flatMap(st => [listenFight(st), listenOnly(st)]) : [listenFight(role)]));
  await Promise.all([privateDocs, ...docs.map(p => listenDoc(p, APPLY[p])), listenMsgs(), listenGroups(), isGM() ? null : listenDoc('only/' + role, setMine, true)]);
  if (!isGM()) listenNotes(role);
  listenMusic();
  ensureChars();
  for (const t of ['click','change','input','submit','keydown','pointerup']) document.addEventListener(t, queueSync);
  window.addEventListener('pagehide', syncNow);
  document.addEventListener('visibilitychange', () => { if (document.hidden) syncNow(); });
  live = true; warmed();
  beginDeferred(); queueSync(); takeHandoffs();
  if (N.notifyStart) N.notifyStart();
  if (g.maps[0]) V.ui.mapId = (N.defMap(isGM()) || g.maps[0]).id;
  if (readyCheck()) N.renderAll();
  if (isGM() && !g.wiki.length && !g.maps.length && !STALE.size) { V.ui.sheet = 'import'; N.renderAll(); }
}
/* personal notes (js/notes.js): notes/<seat> is this character's own notebook, read and written by its player alone.
   It loads beside the rest and never holds up the start. Each note is its own field, so devices only replace what they changed */
function listenNotes(seat){
  N.pnWrite = (s, fields) => { const body = {}; for (const [k, x] of Object.entries(fields)) body[k] = x == null ? F.deleteField() : x; return F.setDoc(dref('notes/' + s), body, {merge:true}); };
  window.addEventListener('pagehide', () => N.pn && N.pn.flushAll());
  document.addEventListener('visibilitychange', () => { if (document.hidden && N.pn) N.pn.flushAll(); });
  try { F.onSnapshot(dref('notes/' + seat), MD, snap => {
    if (snap.metadata.fromCache && !snap.exists()) return;
    if (N.pn) N.pn.load(seat, snap.exists() ? snap.data() : null, !snap.metadata.fromCache);
  }, e => { console.warn('notes', e?.code); if (N.pn) N.pn.denied(seat); }); } catch(e) { console.warn('notes', e); }
}
/* the 3D map's baked data (js/map3d.js): mapimgs/map3d says what there is, mapimgs/map3d_<i> hold it in pieces. It is read
   like a map picture, so the rules let the GM and the seats it is shared with (aud) load it, and no one else.
   A seat can have its own copy, mapimgs/map3d-<seat> and map3d-<seat>_<i>, without the names of places it hasn't been shown;
   a player reads that one first, then the shared one (a missing or unshared document is refused, so a refusal means try the next) */
let M3B = 'map3d';
N.map3dDocs = {meta:async () => {
    const seat = ME && ME.role !== 'gm' && /^p\d+$/.test(ME.role || '') ? ME.role : '', tries = seat ? ['map3d-' + seat, 'map3d'] : ['map3d'];
    let err = null;
    for (const b of tries) { try { const s = await F.getDoc(dref('mapimgs/' + b)); if (s.exists()) { M3B = b; return s.data(); } } catch(e) { err = e; } }
    if (err) throw err; return null; },
  part:i => F.getDoc(dref('mapimgs/' + M3B + '_' + i)).then(s => s.exists() ? s.data().d || '' : '')};
/* music (js/music.js): music/lib is the GM's song library (folders and song list), songparts/<id>_<i> the song files in
   pieces, music/all the music everyone hears and music/<seat> a player's own. A player listens to all and their seat,
   the GM to all and every seat (the list is handed over on each draw) */
const MU_ON = new Map();
function listenMusic(){
  N.muWrite = (ch, d) => d ? F.setDoc(dref('music/' + ch), d) : F.deleteDoc(dref('music/' + ch));
  N.muLibWrite = d => F.setDoc(dref('music/lib'), d);
  N.muPartWrite = (id, i, b64) => b64 == null ? F.deleteDoc(dref(`songparts/${id}_${i}`)) : F.setDoc(dref(`songparts/${id}_${i}`), {d:b64});
  N.muPart = (id, i) => F.getDoc(dref(`songparts/${id}_${i}`)).then(s => s.exists() ? s.data().d : '');
  const denied = (what, e) => { console.warn(what, e?.code); if (e?.code === 'permission-denied' && N.mu) N.mu.denied(); };
  N.muWatch = chs => {
    const want = new Set(chs.filter(c => c && c !== 'gm' && c !== 'lib'));
    for (const [c, off] of MU_ON) if (!want.has(c)) { off(); MU_ON.delete(c); N.mu && N.mu.load(c, null); }
    for (const c of want) if (!MU_ON.has(c)) MU_ON.set(c, F.onSnapshot(dref('music/' + c), snap => {
      if (N.mu) N.mu.load(c, snap.exists() ? snap.data() : null);
    }, e => denied('music ' + c, e)));
    return true;
  };
  /* "Introducing the Minstrel Tool" (js/minstrel-tour.js) shows once for the GM's account: gm/intro remembers it */
  if (isGM()) {
    N.introMark = () => F.setDoc(dref('gm/intro'), {minstrel:Date.now()}, {merge:true});
    F.getDoc(dref('gm/intro')).then(s => { if (N.mtour) N.mtour.load(s.exists() && !!s.data().minstrel); }).catch(e => console.warn('intro', e?.code));
  }
  try { F.onSnapshot(dref('music/lib'), snap => { if (N.mu) N.mu.libLoad(snap.exists() ? snap.data() : null); }, e => denied('music lib', e)); } catch(e) { console.warn('music', e); }
}
/* a new player waits for the GM's device to lay out their character card */
function readyCheck(){
  const g = G();
  if (isGM() || g.chars[g.P[g.role]?.char]) { if (N.gated) gate(null); return true; }
  const waiting = new Set(STALE), party = N.partyOf(g.role);
  if (party && !LOADED.has('parties/' + party.id)) waiting.add('parties/' + party.id);
  if (waiting.size && !SLOW_T) SLOW_T = setTimeout(() => { SLOW = true; if (N.gated === OPENING) readyCheck(); }, 15000);
  gate(waiting.size ? OPENING + (SLOW ? slowHtml(waiting) : '') : `<p>You’re in. Your character card appears as soon as the GM has Norne open.</p>${outBtn}`); return false;
}
/* a phone that waits on the server for good gets a way out: reload, or sign out (which also clears this device's
   saved copy, so the next sign-in loads everything fresh). The small line says what it is still waiting for. */
let SLOW_T = 0, SLOW = false;
const slowHtml = waiting => `<p>This is taking longer than it should. Try reloading. If it still stops here, sign out and sign in again: that clears the copy of the campaign saved on this device.</p>
  <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap"><button type="button" class="btn gold" data-a="appReload">Reload</button>${outBtn}</div>
  <p class="fine">Waiting on: ${esc([...waiting].join(', '))}</p>`;

/* ---------- account actions ---------- */
N.signIn = () => F.signInWithPopup(auth, new F.GoogleAuthProvider()).catch(e => { if (!/popup-closed|cancelled-popup/.test(e?.code || '')) signInGate(e?.code === 'auth/popup-blocked' ? 'Your browser blocked the sign-in window. Allow pop-ups for this page and try again.' : 'Sign-in didn’t work. Try again.'); });
/* Wait for the SDK queue as well as the app's debounced edits. Timing out never implies
   permission to discard them. Recovery before boot can only remove this project's database. */
const timeout = ms => new Promise(resolve => setTimeout(() => resolve(false), ms));
function removeDatabase(name){
  return new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(name);
    req.onsuccess = () => resolve(true);
    req.onerror = req.onblocked = () => reject(new Error('Close other Norne tabs and retry.'));
  });
}
let leaving = false;
async function leave(wipe){
  if (leaving || OUT) return;
  leaving = true;
  const prev = N.gated, failures = failedWrites;
  try {
    syncNow();
    const notes = N.pn?.flushAll();
    gate('<p>Finishing saves…</p>');
    const drained = Promise.all([...SAVING, notes, db && !N.TEST ? F.waitForPendingWrites?.(db) ?? false : true])
      .then(results => results.every(x => x !== false) && failedWrites === failures && !refused && !hasDeferred() && !N.pn?.unsaved?.())
      .catch(() => false);
    if (!await Promise.race([drained, timeout(5000)])) {
      if (!window.confirm?.('Some changes have not been saved. Discard unsaved changes and sign out?')) {
        gate(prev); syncErr('Still signed in. Check your connection and try saving again.'); return;
      }
      clearDeferred(); N.pn?.discard?.();
    }
    OUT = true;
    if (auth?.currentUser && N.notifyOff) await Promise.race([N.notifyOff().catch(() => {}), timeout(2000)]);
    if (auth && !await Promise.race([F.signOut(auth).then(() => true), timeout(5000)])) throw new Error('Sign out is still pending');
    try { localStorage.removeItem('norne-gmtest'); if (ME) localStorage.removeItem(WKEY()); } catch(e) {}
    const clearing = db ? F.terminate(db).then(() => F.clearIndexedDbPersistence(db)).then(() => true)
      : wipe ? removeDatabase('firestore/[DEFAULT]/' + FB.projectId + '/main') : true;
    if (!await Promise.race([clearing, timeout(4500)])) throw new Error('Local copy is still open');
    location.reload();
  } catch(e) {
    console.warn('clear copy', e);
    gate('<p>Couldn’t finish clearing Norne. Close other Norne tabs, reload and try again.</p>' + wayOut());
    OUT = false;
  } finally { leaving = false; }
}
N.signOut = () => leave(false);
/* A single GM-only counter serializes admissions and extra seats across tabs and devices.
   Bootstrap above legacy seat reservations (including removed players) and orphan cards. */
const assigning = new Set();
async function assignSeat(id, extra){
  if (!isGM() || N.TEST || assigning.has(id)) return null;
  if (!F.runTransaction) { syncErr('Reload Norne before assigning a new seat.'); return null; }
  if (!N.campaignReady()) { syncErr('Wait for the campaign to finish syncing before assigning a seat.'); return null; }
  assigning.add(id);
  const counter = dref('gm/seatCounter'), person = dref('members/' + id);
  let result = null;
  try {
    const success = await track(F.runTransaction(db, async tx => {
      const count = (await tx.get(counter)).data()?.last || 0, m = (await tx.get(person)).data();
      result = null;
      if (!m || (extra ? !isSeat(m.role) : !['pending','removed'].includes(m.role))) return;
      const used = [...N.MEMBERS.flatMap(x => [x.seat, x.role, ...(x.seats || [])]).filter(isSeat).map(s => +s.slice(1)),
        ...Object.keys(G().chars).map(k => +k.slice(2) || 0)];
      const last = Math.max(count, ...used), returning = !extra && isSeat(m.seat);
      const seat = returning ? m.seat : 'p' + (last + 1);
      tx.set(counter, {last:Math.max(last, +seat.slice(1))});
      if (extra) tx.update(person, {seats:[...N.seatsOf(m), seat], dmOpen:dmOpenOf(m)});
      else tx.update(person, {role:seat, seat, ...(Array.isArray(m.dmOpen) || returning ? {} : {dmOpen:[]})});
      result = extra ? seat : m.name;
    }));
    return success ? result : null;
  } finally { assigning.delete(id); }
}
N.admit = id => assignSeat(id, false);
N.addSeat = id => assignSeat(id, true);
/* the GM takes an extra character away (not the one being played); its card stays, like a former player's */
N.dropSeat = (id, seat) => {
  const m = N.MEMBERS.find(x => x.uid === id); if (!m || m.role === seat) return;
  track(F.updateDoc(dref('members/' + m.uid), {seats:N.seatsOf(m).filter(s => s !== seat)}));
};
/* Undo of the above: the same seat back */
N.undropSeat = (id, seat) => {
  const m = N.MEMBERS.find(x => x.uid === id); if (!m || N.seatsOf(m).includes(seat)) return;
  track(F.updateDoc(dref('members/' + m.uid), {seats:[...N.seatsOf(m), seat]}));
};
/* a player switches character: this tab reloads as that seat, with its own chats and memory. Other open tabs keep
   the character they are playing. The account's role is set too, so tabs opened later start on this one. */
N.switchSeat = seat => {
  if (!ME || !N.seatsOf(ME).includes(seat) || seat === ME.role) return;
  /* save this character's unsaved changes first, then switch; reload once the database has the new seat */
  syncNow();
  SWITCHING = true; keepTabSeat(seat);
  F.updateDoc(dref('members/' + ME.uid), {role:seat}).then(() => location.reload(), err => { SWITCHING = false; keepTabSeat(G().role); track(Promise.reject(err)); });
};
N.kick = id => { const m = N.MEMBERS.find(x => x.uid === id); if (m) track(F.updateDoc(dref('members/' + m.uid), {role:'removed'})); return m; };
N.renameMember = (id, name) => { name = name.trim(); if (name) track(F.updateDoc(dref('members/' + id), {name})); };

/* ---------- lore file ---------- */
N.importLore = file => file.text().then(txt => {
  const d = JSON.parse(txt);
  if (d.kind !== 'norne-lore' || !Array.isArray(d.wiki) || !Array.isArray(d.maps)) throw new Error('not lore');
  const g = G();
  /* pictures the GM added to an entry stay when the lore file replaces its text */
  /* so does who can read it: an entry the GM hid or gave to some players in the app keeps that (a re-import made them public) */
  for (const e of d.wiki) { const i = g.wiki.findIndex(x => x.id === e.id); if (i >= 0) { const was = g.wiki[i]; if (was.imgs && !e.imgs) { e.imgs = was.imgs; delete e.img; } if (was.parts && !e.parts) e.parts = was.parts; if (was.car && !e.car) e.car = was.car;
      if (was.gm || was.see?.length) { delete e.gm; delete e.see; if (was.gm) e.gm = true; if (was.see?.length) e.see = [...was.see]; }
      g.wiki[i] = e; } else g.wiki.push(e); }
  for (const m0 of d.maps) { const m = normMap(m0), i = g.maps.findIndex(x => x.id === m.id); if (i >= 0) { const old = g.maps[i]; if (old.dir && !m.dir) m.dir = old.dir; /* re-import keeps the GM's level and default */ if (old.lvl != null && m.lvl == null) m.lvl = old.lvl; if (old.def) m.def = true;
      /* and what the GM changed on the map in the app: its name, its picture (Replace picture) and who sees it */
      m.name = old.name || m.name; if (old.src && old.src !== m.src) { m.src = old.src; m.w = old.w; m.h = old.h; } if (old.fl) m.fl = old.fl; if (old.fln) m.fln = old.fln;
      for (const k of ['vis', 'see']) { if (old[k] === undefined) delete m[k]; else m[k] = Array.isArray(old[k]) ? [...old[k]] : old[k]; }
      /* a place keeps the map the GM linked it to, and whether it is shown (pins the GM revealed or hid during play) */
      for (const p of m.pins) { const was = old.pins.find(x => x.id === p.id); if (was && was.to && !p.to) p.to = was.to; if (was && was.sub && !p.sub) p.sub = was.sub; if (was && was.wiki && !p.wiki) p.wiki = was.wiki; if (was && was.art && !p.art) p.art = was.art; if (was && was.cap && p.cap == null) p.cap = true;
        if (was) for (const k of ['vis', 'see']) { if (was[k] === undefined) delete p[k]; else p[k] = Array.isArray(was[k]) ? [...was[k]] : was[k]; } }
      /* pins the GM added in the app (notes, You are here, the party) aren't in the file: they stay */
      for (const p of old.pins) if (!m.pins.some(x => x.id === p.id)) m.pins.push(p);
      g.maps[i] = m; } else g.maps.push(m); }
  /* a map picture the GM replaced isn't put back from the file */
  const base = m => N.picBase ? N.picBase(m.src || '') : m.src, used = new Set(g.maps.map(base));
  return Promise.all(Object.entries(d.mapimgs || {}).filter(([id]) => used.has('fs:' + id)).map(([id, data]) => { const v = g.maps.find(m => base(m) === 'fs:' + id)?.vis !== false; MIMG.set(id, {url:data, p:null}); MVIS.set(id, v); return F.setDoc(dref('mapimgs/' + id), {data, vis:v}); }))
    .then(() => { syncNow(); return d; });
});
})();
