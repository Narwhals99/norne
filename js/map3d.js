/* The 3D map: the Map tab as one zoomable 3D world (the map3d/ folder) in place of the flat map pictures.
   It is everyone's map: on unless this device turned it off (Settings > Graphics, the 3D map switch, kept on the device).

   What stays the app's own: the maps, their pins and who sees them. The 3D picture is baked ahead of time from the maps
   (map3d/README.md), and every name on it is tied to its pin by "map id|pin id". So a tap on a name is a tap on that pin:
   the same card, the same Open map, the same Set as scene (N.map3dTap in js/app.js). A pin the bake has never heard of
   shows as a dot with its name. Each map lies somewhere on the world (frames, in the baked data), and the map the view is
   over is the open map: its name is on the picker, Back goes up from it, the GM's Edit map opens it.

   What keeps the flat picture: a map with no place on the world, another floor of a map, and the GM's Edit map. And if
   the baked data or WebGL 2 is missing, every map does, with a line under the switch saying why.

   The baked data (heights, ground, names) stays out of this public repo, like the map pictures: it is in the database
   beside them, in pieces (mapimgs/map3d says what there is, mapimgs/map3d_<i> hold it), shared with the seats it was
   baked for. A copy stays on the device (Cache storage) until a newer bake arrives. */
(function(){
  const N = window.N, {esc, IC, clamp} = N;
  const KEY = 'norne-map3d', LIVE = 'norne-map3d-live', FMT = 1, STORE = 'norne-map3d', KEPT = '/_norne-map3d/pack';
  /* on by default: KEY holds '0' once this device turned it off */
  let pref = true; try { pref = localStorage.getItem(KEY) !== '0'; } catch(e) {}
  const off = () => { pref = false; try { localStorage.setItem(KEY, '0'); } catch(e) {} };
  /* a safety catch: a phone that runs out of memory kills the page without a word, so a
     mark sits on the device while the 3D map is on screen. Finding it at start means the page died there: the switch
     turns itself off and Settings says so */
  /* The mark holds the graphics setting and the level the map was drawing at. A page that died there comes back one level
     lower on this device (CAP: {from: the setting, at: the level}), for as long as the setting stays as it was; one that died
     on Low turns the switch off. A graphics card that drops the map (a driver reset) does the same at once (lost below) */
  const CAP = 'norne-map3d-cap', LV = ['low', 'medium', 'high', 'extra', 'max'];
  const lower = l => LV[LV.indexOf(l) - 1] || null;
  const readCap = () => { try { return JSON.parse(localStorage.getItem(CAP) || 'null'); } catch(e) { return null; } };
  const putCap = (from, at) => { try { localStorage.setItem(CAP, JSON.stringify({from, at})); } catch(e) {} };
  let live = false;
  try { const was = localStorage.getItem(LIVE); if (was) { localStorage.removeItem(LIVE);
    if (pref) { let m = null; try { m = JSON.parse(was); } catch(e) {}
      const at = m && m.l ? lower(m.l) : null;
      if (at) { putCap(m.g, at); N.map3dCrashed = 'down'; } else { off(); N.map3dCrashed = true; } } } } catch(e) {}
  const mark = on => { if (live === !!on) return; live = !!on; try { if (live) localStorage.setItem(LIVE, JSON.stringify({g:S.gsig, l:S.eng ? S.eng.level : ''})); else localStorage.removeItem(LIVE); } catch(e) {} };
  if (/[?#&]safe\b/.test(location.search + location.hash)) { off(); try { localStorage.removeItem(LIVE); } catch(e) {} }
  /* the same address typed into a page that is already open only changes the hash, which does not reload it */
  addEventListener('hashchange', () => { if (pref && /[#&]safe\b/.test(location.hash)) { N.map3dSet(false); N.renderAll(); } });

  /* S.data {v, file(name), world}: the baked data. S.eng: the running map (map3d/js/engine.js). S.stage: the element that
     holds its canvases, kept across redraws and moved into whichever [data-m3d] box the Map tab draws. S.view: the view
     showing it. S.fail: why the 3D map cannot show ('' while it can) */
  const S = {data:null, dataP:null, eng:null, engP:null, stage:null, view:null, fail:'', bye:0, rest:0, marks:[], pinSig:'', markSig:''};
  N.map3dOk = () => true;
  N.map3dSaved = () => pref;
  N.map3dOn = () => pref && N.map3dOk();
  N.map3dSet = on => {
    pref = !!on; N.map3dCrashed = false; S.fail = '';
    try { localStorage.setItem(KEY, pref ? '1' : '0'); } catch(e) {}
    if (!pref) drop();
  };
  /* what Settings says when the switch is on but the flat maps are showing */
  const capNow = () => { const c = readCap(); return c && c.from === gsig() ? c.at : null; };
  const LVN = l => l[0].toUpperCase() + l.slice(1);
  N.map3dNote = () => N.map3dCrashed === true ? 'It turned itself off because the page ran out of memory with it on.'
    : capNow() ? `It crashed on this device, so it draws at ${LVN(capNow())} here now.`
    : !pref ? '' : S.fail === 'gl' ? 'This device can’t draw it, so the flat maps are showing.'
    : S.fail === 'lost' ? 'The graphics card dropped it even on Low, so the flat maps are showing.'
    : S.fail === 'step' ? 'Reload Norne to get the newest map.' : S.fail ? 'The 3D map isn’t loaded for you yet, so the flat maps are showing.' : '';

  /* the graphics card the browser drew it with (Settings > Tests): a laptop's browser on the small chip beside its real card,
     or drawing without any card, explains a slow or crashing map */
  N.map3dGpu = () => !S.gpu ? '' : S.soft ? `Drawn without the graphics card (${S.gpu}). Turn on hardware acceleration in the browser.` : `Drawn with ${S.gpu}`;
  const frames = () => (S.data && S.data.world.frames) || {};
  /* does the 3D map draw this map? Before the data is in, it can't tell which maps lie on the world, so it says yes */
  N.map3dShow = (v, m) => !!m && N.map3dOn() && !S.fail && (!S.view || S.view === v || !S.view.root.isConnected) && (!S.data || !!frames()[m.id]);
  N.map3dReady = () => !!S.eng;
  N.map3dState = () => S;                 /* for the checks (map3d/README.md) */
  const sees = (v, m) => v.role === 'gm' || m.vis !== false;
  /* every place the 3D map shows this viewer: the pins of each map that lies on the world, first picture only */
  const pinsOf = v => {
    const gm = v.role === 'gm', F = frames(), out = [];
    for (const m of N.G.maps) { const f = F[m.id]; if (!f || !sees(v, m)) continue;
      for (const p of m.pins || []) if (p.type !== 'party' && !p.fl && (gm || p.vis)) out.push({m, p, f, key:m.id + '|' + p.id}); }
    return out;
  };
  N.map3dPins = v => pinsOf(v).map(o => o.p);

  /* ---- the fog of war: what one player has come to know (map3d/js/fow.js draws it) ----
     Where they have been: every shared scene location in their chats (the neighbourhood, else the city or town, else the spot
     off the road), in time order, and between two stops the way the GM says they came (loc.by: road, the default, takes the
     shortest way by road or ferry; sea by ferry; overland and teleport clear only where they arrive). The places the party
     banner stood while they were in the party (pin.tr). What the GM painted away or back for them (g.fow, theirs in
     only/<seat> fw). Known as if from a chart: city maps the GM shared with them by name. Everything else lies in fog.
     Nations, seas and the land's shape show through it, so the fog changes looks, never what a map tells them */
  const msgSees = (m, st) => m.ch === 'table' || m.ch === 'dm-' + st || (N.grpOf(m.ch)?.seats || []).includes(st);
  const SEEN_R = {n:1, t:2.2, s:1.4};
  const stopsOf = st => {
    const out = [];
    for (const m of N.G.msgs.filter(m => m.kind === 'scene' && m.scene && m.scene.loc && !m.tf && !m.test && msgSees(m, st)).sort((a, b) => a.t - b.t)) {
      const l = m.scene.loc, k = l.s ? 's' : l.n ? 'n' : l.t ? 't' : null; if (!k) continue;
      const o = l[k], at = {key:k === 's' ? '' : N.locKey(o), m:o.m, rx:o.rx, ry:o.ry};
      const town = l.s ? at : l.t ? {key:N.locKey(l.t), m:l.t.m, rx:l.t.rx, ry:l.t.ry} : at;
      out.push({k, at, town, id:l.s ? 's' + o.m + o.rx + o.ry : town.key, by:l.by || 'road', t:l.t ? N.locKey(l.t) : '', n:l.n ? N.locKey(l.n) : ''});
    }
    return out;
  };
  const strokesOf = (v, st) => (v.role === 'gm' ? (N.G.fow || {})[st] : N.G.fwMine) || [];
  N.map3dFowOf = (v, st) => {
    const g = N.G, seen = [], known = [], F = frames(), stops = stopsOf(st);
    let prev = null;
    for (const s of stops) {
      if (s.k === 'n') seen.push({zone:s.n});
      seen.push({at:s.at, r:SEEN_R[s.k]});
      if (s.k === 'n' && s.t) seen.push({at:s.town, r:1.2});
      if (prev && prev.id !== s.id && (s.by === 'road' || s.by === 'sea')) seen.push({trip:[prev.town, s.town], by:s.by});
      prev = s;
    }
    const pp = g.party.pin, inPt = !!N.partyOf(st);
    for (const e of (pp && pp.tr) || []) if ((e.s || []).includes(st)) seen.push({at:{m:e.m, rx:e.x, ry:e.y}, r:1.4});
    if (pp && inPt) seen.push({at:{m:g.party.map, rx:pp.rx, ry:pp.ry}, r:1.4});
    for (const m of g.maps) { const f = F[m.id], a = N.audOf(m, 'map'); if (f && Array.isArray(a) && a.includes(st) && f[2] <= 12) known.push({box:[f[0], f[1], f[0] + f[2], f[1] + f[3]]}); }
    for (const k of strokesOf(v, st)) { const sh = {line:k.l, w:k.w, erase:!!k.e}; seen.push(sh); if (k.e) known.push(sh); }
    return {seen, known, stops};
  };
  /* the designed cities (D.cities) this player has been to: a stop in the city or one of its boroughs, a stop off the road,
     a banner or a stroke of the GM's brush within its walls. The rest draw as ordinary towns (map3d/README.md, V1) */
  const at3 = a => { const f = frames()[a.m]; return f && a.rx != null ? {x:f[0] + a.rx * f[2], z:f[1] + a.ry * f[3]} : null; };
  N.map3dBeen = (v, st) => {
    const W = S.data && S.data.world, out = new Set(); if (!W) return out;
    const fw = N.map3dFowOf(v, st), keys = new Set(), pts = [];
    for (const s of fw.stops) { if (s.t) keys.add(s.t); if (s.n) keys.add(s.n); if (s.k === 's') { const p = at3(s.at); if (p) pts.push([p.x, p.z]); } }
    for (const sh of fw.seen) { if (sh.at && !sh.at.key) { const p = at3(sh.at); if (p) pts.push([p.x, p.z]); } if (sh.line && !sh.erase) for (let i = 0; i + 1 < sh.line.length; i += 2) pts.push([sh.line[i], sh.line[i + 1]]); }
    for (const c of W.cities || []) { if (!c.key) continue;
      if (keys.has(c.key) || c.zones.some(z => keys.has(z.key))) { out.add(c.key); continue; }
      const cx = c.zones.reduce((a, z) => a + z.x, 0) / c.zones.length, cz = c.zones.reduce((a, z) => a + z.z, 0) / c.zones.length;
      if (pts.some(([x, z]) => Math.hypot(x - cx, z - cz) < 1.2)) out.add(c.key); }
    return out;
  };
  /* whose fog this view shows: a player their own; the GM none, or the player picked in the fog tool */
  const fowSeat = v => v.role === 'gm' ? (v.ui.fow && v.ui.fow.as) || null : v.role;

  /* ---- the maps as a tree: the map above a map is the one with a pin that opens it ---- */
  let upSig = '', upOf = new Map();
  const ups = (v, id) => {
    const ms = N.G.maps.filter(m => sees(v, m)), gm = v.role === 'gm', sig = v.role + ':' + ms.map(m => m.id + '.' + (m.pins || []).length).join(',');
    if (sig !== upSig) { upSig = sig; upOf = new Map();
      for (const m of ms) for (const p of m.pins || []) { if (p.type === 'party' || !(gm || p.vis)) continue; const to = N.pinTo(m, p); if (to && to !== m.id && !upOf.has(to) && ms.some(x => x.id === to)) upOf.set(to, m.id); } }
    const out = []; let at = id;
    while (upOf.has(at) && out.length < 5 && !out.includes(upOf.get(at))) { at = upOf.get(at); out.unshift(at); }
    return out;
  };
  N.map3dUps = ups;
  /* the map the view is over: the deepest map that is in view (half of it on screen, or half of the screen once it is
     larger than the screen) and is not just a detail there (at least 0.7 of the view across, one way or the other).
     Maps overlap, and a nation's map is a rectangle round a ragged country, so among equals the land in the middle of
     the screen says whose map it is, then the open map keeps its hold, then a map above the open one. Those three also
     hold on with less in view (0.3) */
  const over = v => {
    const e = S.eng; if (!e) return null;
    const V = e.view(), F = frames(), W = e.W, cur = N.curMap(v), above = cur ? ups(v, cur.id) : [];
    const x0 = V.x - V.w / 2, x1 = V.x + V.w / 2, z0 = V.z - V.h / 2, z1 = V.z + V.h / 2;
    const nat = W.data.nations.find(n => n.reg === W.data.regions[W.regionAt(V.x, V.z)]), np = nat && S.vis.get(nat.key), land = np ? N.pinTo(np.m, np.p) : null;
    let best = null;
    for (const m of N.G.maps) { const f = F[m.id]; if (!f || !sees(v, m)) continue;
      const ow = Math.min(x1, f[0] + f[2]) - Math.max(x0, f[0]), oh = Math.min(z1, f[1] + f[3]) - Math.max(z0, f[1]);
      const on = ow > 0 && oh > 0 ? ow * oh / (V.w * V.h) : 0, fill = Math.max(f[2] / V.w, f[3] / V.h);
      /* seen: how much of the map is on screen while it is smaller than the screen, how much of the screen it covers once it
         is larger. A wide city on an upright phone never covers half the screen, yet all of it is in view */
      const seen = on * V.w * V.h / Math.min(f[2] * f[3], V.w * V.h);
      const open = !!cur && m.id === cur.id, up = above.includes(m.id), here = m.id === land;
      if (seen < (open || up || here ? .3 : .5) || fill < (open || up ? .45 : .7)) continue;
      const c = {m, deep:ups(v, m.id).length, rank:(here ? 4 : 0) + (open ? 2 : 0) + (up ? 1 : 0) + on};
      if (!best || c.deep > best.deep || (c.deep === best.deep && c.rank > best.rank)) best = c; }
    return best ? best.m : null;
  };
  const follow = () => {
    const v = S.view; if (!v || !S.eng || !S.stage || !S.stage.isConnected) return;
    if (v.ui.pinSel || v.ui.pop || v.ui.sheet || !v.ui.mapT) return;          /* a card or a list is open, or a flight is about to start */
    if (!S.eng.settled) { clearTimeout(S.rest); S.rest = setTimeout(follow, 320); return; }   /* still flying (a slow device draws few frames): ask again */
    const m = over(v), cur = N.curMap(v); if (!m || !cur || m.id === cur.id) return;
    N.map3dOpen(v, m.id); N.render(v);
  };

  /* ---- the baked data ---- */
  const TYPES = {json:'application/json', png:'image/png', jpg:'image/jpeg'};
  const b64 = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
  const store = async () => { try { return window.caches ? await caches.open(STORE) : null; } catch(e) { return null; } };
  /* the pieces from the database, or the copy on this device when it is still the newest (or the database can't be asked) */
  async function pack(){
    const docs = N.map3dDocs; if (!docs) throw new Error('data');
    let meta; try { meta = await docs.meta(); } catch(e) { meta = undefined; }
    if (meta && meta.fmt !== FMT) throw new Error('step');
    const st = await store(); let kept = null, buf = null;
    try { const r = st && await st.match(KEPT); if (r) { kept = JSON.parse(r.headers.get('x-map3d') || 'null'); if (kept && kept.fmt === FMT && (!meta || kept.v === meta.v)) buf = new Uint8Array(await r.arrayBuffer()); } } catch(e) { kept = null; buf = null; }
    if (buf && buf.length === kept.size) meta = kept;
    else {
      if (!meta) throw new Error('data');
      const parts = (await Promise.all(Array.from({length:meta.n}, (_, i) => docs.part(i)))).map(b64);
      const size = parts.reduce((n, p) => n + p.length, 0); if (size !== meta.size) throw new Error('data');
      buf = new Uint8Array(size); let o = 0; for (const p of parts) { buf.set(p, o); o += p.length; }
      meta = {fmt:meta.fmt, v:meta.v, size:meta.size, files:meta.files};
      try { if (st) await st.put(KEPT, new Response(new Blob([buf]), {headers:{'x-map3d':JSON.stringify(meta)}})); } catch(e) {}
    }
    const files = new Map(); let o = 0;
    for (const f of meta.files) { files.set(f.n, new Blob([buf.subarray(o, o + f.s)], {type:TYPES[f.n.split('.').pop()] || ''})); o += f.s; }
    return {v:meta.v, file:n => files.get(n)};
  }
  const load = () => S.dataP || (S.dataP = (async () => {
    /* N.map3dSource: a test page's own copy of the files, in place of the database */
    const src = N.map3dSource ? await N.map3dSource() : await pack();
    const w = src.file('world.json'); if (!w) throw new Error('data');
    const world = JSON.parse(await (w instanceof Blob ? w : await (await fetch(w)).blob()).text());
    if (!world.frames) throw new Error('step');
    S.data = {v:src.v, file:src.file, world};
  })().then(() => { N.renderAll(); }, e => { fail(e); }));
  const fail = e => { console.warn('3D map', e); S.fail = /WebGL/.test(String(e && e.message)) ? 'gl' : e && e.message === 'step' ? 'step' : 'data'; S.dataP = null; drop(); N.renderAll(); };

  /* ---- the map on the page ---- */
  const liveName = key => S.names.get(key);
  S.names = new Map(); S.vis = new Map();
  /* the graphics levers the map reads (Settings > Graphics, js/gfx.js; the map's own values: map3d/js/levels.js tuned).
     Idle movement off keeps the water and clouds still. A change makes the map again */
  const MAP_LEVERS = ['sharp', 'aa', 'fps', 'shadow', 'scenery', 'trees', 'build', 'smoke', 'plants', 'ink'];
  const gsig = () => { const gx = N.gfx(); return [gx.level, gx.idle, ...MAP_LEVERS.map(k => gx[k])].join(','); };
  /* the designed cities a player has been to: a new one makes the map again (the GM sees them all) */
  const psig = v => v.role === 'gm' || !S.data ? '' : [...N.map3dBeen(v, v.role)].sort().join(',');
  const fowNow = v => { const st = fowSeat(v); if (!st) return null; const f = N.map3dFowOf(v, st); return {seen:f.seen, known:f.known}; };
  async function build(v){
    if (S.engP) return;
    const gx = N.gfx(); S.gsig = gsig(); S.psig = psig(v); const cap = capNow();
    const been = v.role === 'gm' ? null : new Set(S.psig.split(',')), fow = fowNow(v); S.fowSig = JSON.stringify(fow);
    const stage = document.createElement('div'); stage.className = 'm3d-stage'; stage.id = 'm3d-stage'; stage.setAttribute('data-keep', '');
    stage.innerHTML = `<canvas class="m3d-gl" tabindex="0" role="img" aria-label="3D map. Drag to move, scroll or pinch to zoom."></canvas><canvas class="m3d-lab" aria-hidden="true"></canvas><div class="m3d-marks"></div><div class="m3d-paint" hidden><i></i></div>
      <button type="button" class="m3d-rose glass" aria-label="Turn the map north up" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5 16.5 13H7.500z" fill="currentColor"/><path d="M12 21.500 7.500 13H16.500z" fill="none" stroke="currentColor" stroke-width="1.500" stroke-linejoin="round"/></svg></button>`;
    const host = v.root.querySelector('[data-m3d]'); if (!host) return;
    host.appendChild(stage);
    const vis = new Map(pinsOf(v).map(o => [o.key, o]));
    const see = key => key.includes('|') ? vis.has(key) : N.G.maps.some(m => m.id === key && sees(v, m));
    S.engP = import(new URL('map3d/js/engine.js', document.baseURI).href).then(E => E.createMap({
      gl:stage.querySelector('.m3d-gl'), lab:stage.querySelector('.m3d-lab'), data:S.data.file, phone:v.dev === 'phone', calm:!gx.idle,
      level:cap || gx.level, levers:cap ? null : Object.fromEntries(MAP_LEVERS.map(k => [k, gx[k]])),
      see, live:liveName, onPick:pick, onDraw:drawn, onLost:() => lost(cap || gx.level), fow, plain:been ? key => !been.has(key) : null,
    })).then(eng => {
      S.engP = null;
      if (!N.map3dOn() || S.fail) { eng.dispose(); stage.remove(); return; }
      if (S.keepCam) { eng.rig.set(S.keepCam); S.keepCam = null; }
      S.eng = eng; S.stage = stage; S.gpu = eng.gpu; S.soft = eng.soft; S.baked = eng.labels.list.filter(l => l.key); S.pinSig = S.markSig = S.hoodSig = S.refSig = ''; S.fresh = true;
      stage.querySelector('.m3d-rose').addEventListener('click', () => eng.rig.north());
      /* the wheel over a marker or the compass still zooms the map under it */
      stage.addEventListener('wheel', ev => { if (ev.target.tagName === 'CANVAS') return; ev.preventDefault(); stage.querySelector('.m3d-gl').dispatchEvent(new WheelEvent('wheel', ev)); }, {passive:false});
      if (window.ResizeObserver) { S.ro = new ResizeObserver(() => { if (S.eng && S.eng.resize()) place(); }); S.ro.observe(stage); }
      brush(stage.querySelector('.m3d-paint'));
      N.renderAll();
    }, e => { S.engP = null; stage.remove(); fail(e); });
  }
  /* the GM's fog brush: a drag over the map paints the fog away (Reveal) or back (Hide) for the player picked in the fog bar
     (v.ui.fow = {as, tool, w}). Each stroke is kept in g.fow[seat] as {l:[x, z, ...], w, e} in world units */
  const BRUSH = {s:.8, m:2, l:5};
  N.map3dBrush = BRUSH;
  function brush(el){
    const ring = el.firstElementChild; let pts = null, id = null, due = 0;
    const live = () => { const v = S.view, e = S.eng; if (!v || !e || !pts) return; const f = fowNow(v), sh = {line:pts, w:BRUSH[v.ui.fow.w] || 2, erase:v.ui.fow.tool === 'hide'};
      f.seen.push(sh); if (sh.erase) f.known.push(sh); e.setFow(f); S.fowSig = ''; };
    const ringAt = ev => { const v = S.view, e = S.eng; if (!v || !e || !v.ui.fow) return;
      const r = el.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top, gp = e.ground(x, y);
      if (!gp) { ring.style.display = 'none'; return null; }
      /* the ring shows the brush at its size on the ground under the pointer */
      const a = e.project(gp.x - (BRUSH[v.ui.fow.w] || 2) / 2, gp.z), b = e.project(gp.x + (BRUSH[v.ui.fow.w] || 2) / 2, gp.z), d = a && b ? Math.max(6, Math.hypot(b.x - a.x, b.y - a.y)) : 20;
      ring.style.display = 'block'; ring.style.width = ring.style.height = d.toFixed(1) + 'px'; ring.style.transform = `translate(${(x - d / 2).toFixed(1)}px,${(y - d / 2).toFixed(1)}px)`;
      return gp; };
    el.addEventListener('pointerdown', ev => { if (id !== null || !ev.isPrimary) { pts = null; id = null; return; }
      const gp = ringAt(ev); if (!gp) return; id = ev.pointerId; el.setPointerCapture(id); pts = [+gp.x.toFixed(2), +gp.z.toFixed(2)]; live(); ev.preventDefault(); });
    el.addEventListener('pointermove', ev => { const gp = ringAt(ev); if (ev.pointerId !== id || !pts || !gp) return;
      const v = S.view, w = BRUSH[v.ui.fow.w] || 2, n = pts.length;
      if (Math.hypot(gp.x - pts[n - 2], gp.z - pts[n - 1]) < w * .25) return;
      pts.push(+gp.x.toFixed(2), +gp.z.toFixed(2));
      const now = performance.now(); if (now > due) { due = now + 90; live(); } });
    const end = ev => { if (ev.pointerId !== id) return; id = null; const v = S.view, st = v && v.ui.fow && v.ui.fow.as;
      if (pts && st) { const g = N.G; g.fow = g.fow || {}; (g.fow[st] = g.fow[st] || []).push({l:pts, w:BRUSH[v.ui.fow.w] || 2, ...(v.ui.fow.tool === 'hide' ? {e:1} : {})});
        if (g.fow[st].length > 400) g.fow[st].splice(0, g.fow[st].length - 400);
        if (N.queueSync) N.queueSync(); }
      pts = null; N.renderAll(); };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    el.addEventListener('pointerleave', () => { if (id === null) ring.style.display = 'none'; });
  }
  /* the graphics card dropped the map: start again one level lower on this device, or show the flat maps after Low */
  function lost(level){
    console.warn('3D map: the graphics card dropped it at', level);
    const at = lower(level); mark(false); drop();
    if (at) putCap(S.gsig, at); else S.fail = 'lost';
    N.renderAll();
  }
  /* the map leaves the page: the drawing stops at once, and a minute later the graphics memory is given back */
  /* the minute counts from leaving: later redraws while away (any chat line, any tap) don't start it again */
  function away(){ if (!S.eng) return; S.eng.stop(); mark(false); if (!S.bye) S.bye = setTimeout(drop, 60000); }
  function drop(){
    clearTimeout(S.bye); S.bye = 0; clearTimeout(S.rest); mark(false);
    if (S.ro) { S.ro.disconnect(); S.ro = null; }
    if (S.eng) S.eng.dispose(); if (S.stage) S.stage.remove();
    S.eng = S.stage = S.view = null; S.marks = [];
  }
  addEventListener('pagehide', () => mark(false));
  document.addEventListener('visibilitychange', () => { if (!S.eng) return; if (document.hidden) { S.eng.stop(); mark(false); } else if (S.stage && S.stage.isConnected) { S.eng.start(); mark(true); } });
  addEventListener('resize', () => { if (S.eng && S.eng.resize()) place(); });

  /* a tap on a name is a tap on its pin; a tap on open map closes the card. true: the app took it, the map stays put */
  function pick(l){
    const v = S.view; if (!v) return false;
    if (!l) return N.map3dTap(v, null, null);
    if (!l.key) return false;
    const [mid, pid] = l.key.split('|');
    return N.map3dTap(v, mid, pid);
  }
  /* after every drawn frame that moved: the markers ride along, the compass turns, and once the view rests the map it is
     over becomes the open map */
  const P = {};
  function place(){
    const e = S.eng; if (!e) return;
    for (const k of S.marks) { const p = e.project(k.x, k.z, P); k.el.style.display = p ? '' : 'none'; if (p) k.el.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`; }
  }
  function drawn(s){
    place();
    const rose = S.stage && S.stage.querySelector('.m3d-rose');
    if (rose) { const on = Math.abs(s.turn) > .03; if (rose.hidden === on) rose.hidden = !on; if (on) rose.firstElementChild.style.rotate = (-s.turn).toFixed(3) + 'rad'; }
    if (s.moving) { clearTimeout(S.rest); S.rest = setTimeout(follow, 320); }
  }

  /* where a pin stands on the world: where the bake put its name, else by its place on its map */
  const spot = o => { const l = S.eng && S.eng.labels.byKey(o.key); return l ? {x:l.x, z:l.z} : {x:o.f[0] + o.p.rx * o.f[2], z:o.f[1] + o.p.ry * o.f[3]}; };
  const ZMAX = {nation:9, region:.13, city:.33, town:.09, landmark:.06, hood:.0185}, PR = {nation:.5, region:6, city:3, town:7, landmark:8, hood:9.5};
  /* the app's own state onto the map: who sees what, the names as they read now, the filter, the chosen place, the party
     banner and the "you are here" beacon */
  function refresh(v){
    const e = S.eng, g = N.G, ui = v.ui, gm = v.role === 'gm', L = e.labels, cur = N.curMap(v);
    const list = pinsOf(v); S.vis = new Map(list.map(o => [o.key, o]));
    /* a name the bake knows: hidden when its pin is no longer shown to this viewer, reworded when the pin was renamed */
    S.names.clear();
    for (const l of S.baked) {
      const o = S.vis.get(l.key); if (!o) { S.names.set(l.key, null); continue; }
      const was = l.t === 'nation' && l.sub ? `${l.text} (${l.sub})` : l.text, sub = l.t === 'nation' ? '' : l.sub || '';
      if (o.p.label === was && (o.p.sub || '') === sub) continue;
      const mm = l.t === 'nation' && /^(.*?)\s*\((.*)\)\s*$/.exec(o.p.label);
      S.names.set(l.key, mm ? {text:mm[1], sub:mm[2]} : {text:o.p.label, sub:o.p.sub || undefined});
    }
    /* a borough Jake has not shown this viewer keeps its streets but has no name or border, and gets them the moment he does */
    const hoods = S.baked.filter(l => l.t === 'hood' && !S.vis.has(l.key)).map(l => l.key).join(',');
    if (hoods !== S.hoodSig) { S.hoodSig = hoods; e.seeBoroughs(key => S.vis.has(key)); }
    /* the fog: redrawn in place when a scene moves, the banner moves, the GM paints or picks another player */
    const fow = fowNow(v), fs = JSON.stringify(fow); if (fs !== S.fowSig) { S.fowSig = fs; if (e.setFow(fow) && v.role !== 'gm') S.grow = true; }
    const known = new Set(S.baked.map(l => l.key)), extra = list.filter(o => !known.has(o.key));
    const sig = extra.map(o => [o.key, o.p.label, o.p.sub || '', o.p.type, o.p.rx, o.p.ry, o.p.vis ? 1 : 0].join('~')).join('|');
    if (sig !== S.pinSig) { S.pinSig = sig;
      L.setPins(extra.map(o => ({key:o.key, text:o.p.label, sub:o.p.sub || undefined, x:o.f[0] + o.p.rx * o.f[2], z:o.f[1] + o.p.ry * o.f[3], col:(N.PINT[o.p.type] || N.PINT.note).col,
        zmax:ZMAX[o.p.type] || clamp(o.f[2] / 900, .012, .05), pr:PR[o.p.type] || 8.5, dim:!o.p.vis, d:clamp(o.f[2] * .12, 3.6, 14)}))); }
    const q = (ui.mapQ || '').trim().toLowerCase(), type = ui.mapType || 'all';
    const hit = p => (type === 'all' || p.type === type) && (!q || p.label.toLowerCase().includes(q) || (p.sub || '').toLowerCase().includes(q) || (p.note || '').toLowerCase().includes(q));
    L.setFilter(type === 'all' && !q ? null : key => { const o = S.vis.get(key); return !!o && hit(o.p); });
    L.setSel(cur && ui.pinSel && ui.pinSel !== '__party' ? cur.id + '|' + ui.pinSel : null);
    /* the markers: the app's own beacon and party pin (css/app.css), set over the 3D picture */
    const F = frames(), marks = [];
    const loc = N.myLoc(gm ? 'gm' : v.role, ui.ch), bk = loc && ['s', 'n', 't', 'r', 'c'].find(k => loc[k] && F[loc[k].m] && g.maps.some(m => m.id === loc[k].m && sees(v, m)));
    if (bk) { const o = loc[bk], f = F[o.m], at = spot({key:N.locKey(o), f, p:o}), next = o.to && g.maps.find(x => x.id === o.to && sees(v, x));
      marks.push({k:'b', x:at.x, z:at.z, html:`<button type="button" class="beacon" data-a="locGo" data-v="${bk}" aria-label="${gm ? 'The scene is' : 'You are'} in ${esc(o.l)}${next ? `. Open ${esc(next.name)}` : ''}"><span class="bd"></span><span class="bl">${gm ? 'Scene' : 'You'} · ${esc(o.l)}${next ? IC('right') : ''}</span></button>`}); }
    const pf = g.party.map && F[g.party.map];
    if (pf) marks.push({k:'p', x:pf[0] + g.party.rx * pf[2], z:pf[1] + g.party.ry * pf[3], html:`<button type="button" class="pin party" data-a="findParty" aria-label="The party is here"><span class="pm">${IC('banner')}</span><span class="pl">The party</span></button>`});
    const ms = marks.map(k => k.k + k.x.toFixed(2) + ',' + k.z.toFixed(2) + k.html).join('\n');
    if (ms !== S.markSig) { S.markSig = ms; const box = S.stage.querySelector('.m3d-marks'); box.innerHTML = marks.map(k => k.html).join(''); S.marks = marks.map((k, i) => ({x:k.x, z:k.z, kind:k.k, el:box.children[i]})); }
    S.loc = bk ? S.marks.find(k => k.kind === 'b') : null; S.party = pf ? S.marks.find(k => k.kind === 'p') : null;
    /* the bar and chips lie over the top of the map: names keep out from under them, and a map is fitted below them */
    const sb = S.stage.getBoundingClientRect(), taken = []; S.top = 0;
    for (const row of v.root.querySelectorAll('.mapov .row1, .mapov .chips')) { const ks = [...row.children].map(c => c.getBoundingClientRect()).filter(r => r.width && r.height); if (!ks.length) continue;
      const t = {x0:Math.max(0, Math.min(...ks.map(r => r.left)) - sb.left - 6), x1:Math.min(sb.width, Math.max(...ks.map(r => r.right)) - sb.left + 6), y0:Math.min(...ks.map(r => r.top)) - sb.top - 6, y1:Math.max(...ks.map(r => r.bottom)) - sb.top + 4};
      taken.push(t); S.top = Math.max(S.top, t.y1); }
    L.setTaken(taken);
    let nSig = ''; for (const [k, o] of S.names) nSig += k + '=' + (o ? o.text + '~' + (o.sub || '') : '0') + ';';
    const selKey = cur && ui.pinSel && ui.pinSel !== '__party' ? cur.id + '|' + ui.pinSel : '';
    const rSig = [nSig, S.hoodSig, S.fowSig, S.pinSig, q, type, selKey, taken.map(t => `${t.x0|0},${t.y0|0},${t.x1|0},${t.y1|0}`).join(';')].join('#');
    if (rSig !== S.refSig) { S.refSig = rSig; e.redraw(); }
  }
  /* the app asked for a map, a place or the party (v.ui.mapT is empty): the view goes there. first: no flight, it opens there */
  function go(v, first){
    const e = S.eng, ui = v.ui, m = N.curMap(v), f = m && frames()[m.id]; if (!m || !f) return;
    const o = ui.pinSel && ui.pinSel !== '__party' && S.vis.get(m.id + '|' + ui.pinSel);
    if (ui.pinSel === '__party' && S.party) { if (first) e.rig.set({x:S.party.x, z:S.party.z, dist:11, yaw:0, tilt:0}); else e.flyTo(S.party.x, S.party.z, 11); return; }
    if (o) { const at = spot(o); if (first) e.fit(f[0], f[1], f[0] + f[2], f[1] + f[3], true, null, S.top); if (!e.flyToKey(o.key)) e.flyTo(at.x, at.z, 8); return; }
    /* like the flat map, a phone opens a wide map closer in, on your beacon or the party */
    const inF = k => k && k.x >= f[0] && k.x <= f[0] + f[2] && k.z >= f[1] && k.z <= f[1] + f[3], near = v.dev === 'phone' && f[2] > 40 ? (inF(S.loc) ? S.loc : inF(S.party) ? S.party : null) : null;
    e.fit(f[0], f[1], f[0] + f[2], f[1] + f[3], first, near ? {x:near.x, z:near.z, k:.42} : null, S.top);
  }
  /* the view goes to where the scene is (the "You're in ..." chip) */
  N.map3dHere = v => { if (!S.eng || !S.loc || S.view !== v || !S.stage.isConnected) return false; S.eng.flyTo(S.loc.x, S.loc.z, 9); return true; };

  /* called after every redraw of a view (js/app.js) */
  N.map3dSync = v => {
    if (!S.stage && !S.engP && !N.map3dOn()) return;
    if (S.view && S.view !== v && S.view.root.isConnected) return;
    const host = N.map3dOn() && !S.fail ? v.root.querySelector('[data-m3d]') : null;
    if (!host) { if (S.view === v) away(); return; }
    S.view = v; clearTimeout(S.bye); S.bye = 0;
    if (!S.data) { load(); return; }
    if (!S.eng) { build(v); return; }
    if (S.gsig !== gsig() || S.psig !== psig(v)) { drop(); v.ui.mapT = null; build(v); return; }
    if (S.stage.parentNode !== host) host.appendChild(S.stage);
    const pe = S.stage.querySelector('.m3d-paint'), paint = v.role === 'gm' && !!(v.ui.fow && v.ui.fow.as && v.ui.fow.tool !== 'move'); if (pe.hidden === paint) pe.hidden = !paint;
    const night = v.theme === 'night'; if (S.stage.classList.contains('night') !== night) S.stage.classList.toggle('night', night);
    S.eng.resize(); if (!document.hidden) { S.eng.start(); mark(true); }
    refresh(v);
    /* the fog drew back from towns that were never built (nothing is built under it): make the map again, from the same view */
    if (S.grow) { S.grow = false; const c = S.eng.rig.cur; S.keepCam = {x:c.x, z:c.z, dist:c.dist, yaw:c.yaw, tilt:c.tilt}; drop(); build(v); return; }
    if (!v.ui.mapT) { const m = N.curMap(v); go(v, S.fresh); S.fresh = false; if (m) v.ui.mapT = {id:m.id, m3:1}; }
    place();
  };
})();
