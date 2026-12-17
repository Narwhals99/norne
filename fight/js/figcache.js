// Figures made for the app's fighters (Jack, 2026-12-15: "if they don't have a figure designed by Jake, make them one
// based on their stats"). The app sends each fighter's maker look (Jake's own 3D figure for the NPC, a player's saved
// character, or one the app works out from race, weapon, gear and job: js/figauto.js) as {k, l, w}. The figure is
// recorded by the character maker itself, opened hidden in a frame (maker/?bake=1, tools/figbake/build_app.py), and kept
// on this device (IndexedDB), so each look is made once per device and per maker version. Until it is ready the fighter
// stands as one of the four ready-made fighters.
const DBN = 'norne-fig3d', ST = 'figs', KEEP = 80;
let dbP = null;
const db = () => dbP || (dbP = new Promise((res) => {
  try { const r = indexedDB.open(DBN, 2);
    // version 2: an index by age, so the oldest figures can be found without reading every figure in
    r.onupgradeneeded = (e) => { const s = e.oldVersion < 1 ? r.result.createObjectStore(ST, { keyPath: 'k' }) : r.transaction.objectStore(ST);
      if (!s.indexNames.contains('at')) s.createIndex('at', 'at'); };
    r.onsuccess = () => { const d = r.result; d.onversionchange = () => { d.close(); dbP = null; }; res(d); };
    r.onerror = () => res(null); r.onblocked = () => res(null);
  } catch (e) { res(null); } }));
const tx = async (mode, fn) => { const d = await db(); if (!d) return null;
  return new Promise((res) => { try { const t = d.transaction(ST, mode), s = t.objectStore(ST); const r = fn(s); t.oncomplete = () => res(r && r.result); t.onerror = () => res(null); t.onabort = () => res(null); } catch (e) { res(null); } }); };
const getRec = (k) => tx('readonly', (s) => s.get(k));
async function putRec(rec) {
  await tx('readwrite', (s) => s.put(rec));
  // keep the newest KEEP figures (each is ~0.5 MB): count them, and only past KEEP walk the age index (keys only, oldest
  // first) to delete the oldest, so no figure is read in
  const n = await tx('readonly', (s) => s.count()); if (!(n > KEEP)) return;
  await tx('readwrite', (s) => { let left = n - KEEP; const c = s.index('at').openKeyCursor();
    c.onsuccess = () => { const k = c.result; if (!k || left <= 0) return; s.delete(k.primaryKey); left--; k.continue(); }; });
}

// the maker's version: a figure made by an older maker is made again (its models or moves may have changed)
async function makerVersion(url) {
  try { const r = await fetch(url, { method: 'HEAD', cache: 'no-cache' }); return r.headers.get('etag') || r.headers.get('last-modified') || String(r.headers.get('content-length') || ''); }
  catch (e) { return ''; }
}

export function makeFigCache({ makerUrl, onReady, onFail }) {
  const ver = makerVersion(makerUrl);
  const asked = new Map();   // key -> 'look' | 'queue' | 'bake' | 'done' | 'fail'
  const queue = [];
  let busy = false, frame = null;
  async function look(spec) {
    const v = await ver, rec = await getRec(spec.k);
    if (rec && rec.data && (rec.v === v || !v)) { asked.set(spec.k, 'done'); onReady(spec.k, rec.data, false); return; }
    asked.set(spec.k, 'queue'); queue.push(spec); next();
  }
  function bakeOne(spec) {
    return new Promise((res) => {
      const f = document.createElement('iframe'); f.title = 'Making a figure'; f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1;
      f.style.cssText = 'position:fixed;left:0;bottom:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none;z-index:-1';
      let done = false;
      const end = (o) => { if (done) return; done = true; removeEventListener('message', on); clearTimeout(tm); f.remove(); frame = null; res(o); };
      const on = (e) => { if (e.source !== f.contentWindow || !e.data || e.data.type !== 'norne-figbake' || e.data.id !== spec.k) return; end(e.data); };
      const tm = setTimeout(() => end({ error: 'took too long' }), 180000);
      addEventListener('message', on);
      const hash = encodeURIComponent(JSON.stringify({ id: spec.k, look: spec.l, weapon: spec.w || 'sword', title: spec.t || '' }));
      // the same address every time, so the browser keeps one copy of the maker page (6 MB) instead of fetching it again
      // for every figure; each figure is a new frame, so the page still starts afresh and reads its own #look
      f.src = `${makerUrl}?bake=1&lod#${hash}`;
      frame = f; document.body.appendChild(f);
    });
  }
  async function next() {
    if (busy || !queue.length) return;
    busy = true;
    const spec = queue.shift(); asked.set(spec.k, 'bake');
    const r = await bakeOne(spec);
    if (r && r.data) { asked.set(spec.k, 'done'); putRec({ k: spec.k, v: await ver, at: Date.now(), data: r.data }); onReady(spec.k, r.data, true); }
    else { asked.set(spec.k, 'fail'); console.warn('figure not made', spec.k, r && r.error); if (onFail) onFail(spec.k, r && r.error); }
    busy = false; next();
  }
  return {
    // ask for a fighter's figure; onReady(k, data) comes once it is there (straight away from this device's store)
    want(spec) { if (!spec || !spec.k || !spec.l || asked.has(spec.k)) return; asked.set(spec.k, 'look'); look(spec); },
    // fighters no longer in the fight are not made
    keepOnly(keys) { for (let i = queue.length - 1; i >= 0; i--) if (!keys.has(queue[i].k)) { asked.delete(queue[i].k); queue.splice(i, 1); } },
    state: (k) => asked.get(k) || '',
    get making() { return busy; },
  };
}
