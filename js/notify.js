/* Norne: notifications on this device. Each person turns them on in You > Notifications.
   With push (iPhone home-screen app, Android, computers): the device gives Norne a push address, kept in
   Firestore push/<device>. Whoever writes a message asks the push Worker (push/worker.js, on Cloudflare)
   to ping everyone else who can read it, so the ping arrives even with Norne closed.
   Without push (the Worker isn't set up yet, or an old browser), Norne pings itself for new messages,
   rolls and news while it is open but not in front. */
(function(){
const N = window.N;
const G = () => N.G;
const KEY = 'norne-notify';
/* the push Worker's address on Cloudflare, and the public half of its key (the private half lives only there) */
const PUSH_URL = 'https://norne-push.jackhelling10.workers.dev/';
const PUSH_KEY = 'BPBQEPocVuzUeY2Gg4qvIO4lHIHL01dm3k6y8Q66WXHywkVi0emkNE6XL5xB1TO4ncJAssCUg2B1HDTA_6mep_Y';
const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const canPush = () => !!PUSH_URL && 'serviceWorker' in navigator && 'PushManager' in window;
let reg = null, pushed = false;

const pref = () => { try { return localStorage.getItem(KEY) === '1'; } catch(e) { return false; } };
const setPref = on => { try { on ? localStorage.setItem(KEY, '1') : localStorage.removeItem(KEY); } catch(e) {} };
/* one id per browser, so each phone or computer keeps its own push address */
function devId(){
  let id = ''; try { id = localStorage.getItem('norne-dev') || ''; } catch(e) {}
  if (!id) { id = N.uid(); try { localStorage.setItem('norne-dev', id); } catch(e) {} }
  return id;
}
/* off, on, blocked (the browser said no), install (iPhone: add to the home screen first) or none (not supported) */
N.notifyState = () => {
  if (!('Notification' in window)) return ios && !standalone() ? 'install' : 'none';
  if (Notification.permission === 'denied') return 'blocked';
  return pref() && Notification.permission === 'granted' ? 'on' : 'off';
};
/* true once this device gets pings through push, even with Norne closed */
N.notifyPush = () => pushed;
function worker(){
  if (reg || !('serviceWorker' in navigator)) return Promise.resolve(reg);
  return navigator.serviceWorker.register('sw.js').then(r => (reg = r)).catch(() => null);
}
if (pref()) worker();

/* ask the browser for this device's push address and keep it where the others can find it */
async function subscribe(){
  if (!canPush() || !N.pushSave) return false;
  try {
    await worker(); const r = await navigator.serviceWorker.ready;
    const sub = await r.pushManager.getSubscription() || await r.pushManager.subscribe({userVisibleOnly:true, applicationServerKey:PUSH_KEY});
    await N.pushSave(devId(), sub.toJSON());
    pushed = true; seen();
    return true;
  } catch(e) { console.warn('push', e); return (pushed = false); }
}
/* while Norne is on screen here, tell the others' devices so they don't push to this one.
   A fresh mark every 30 seconds: one older than 45 seconds means the app was closed without saying so. */
const SEEN_EVERY = 30000, SEEN_FOR = 45000;
let seenT = 0;
function seen(){
  clearTimeout(seenT);
  if (!pushed || !N.pushSeen) return;
  const on = !document.hidden;
  N.pushSeen(devId(), on ? Date.now() : 0).catch(() => {});
  if (on) seenT = setTimeout(seen, SEEN_EVERY);
}
/* Norne can be open in several tabs or windows of one browser (the chat on one screen, the map on another).
   They share one push address, so they tell each other when they come and go: a tab that goes to the
   background or closes says so, and any tab still on screen marks the device as seen again at once. */
const TAB = N.uid('tab'), TABS = new Map();
const bc = 'BroadcastChannel' in window ? new BroadcastChannel('norne-tabs') : null;
const here = () => ({id:TAB, vis:!document.hidden, focus:!document.hidden && document.hasFocus()});
const tell = (gone) => { if (bc) try { bc.postMessage(gone ? {id:TAB, gone:true} : here()); } catch(e) {} };
if (bc) bc.onmessage = e => {
  const d = e.data || {}; if (!d.id || d.id === TAB) return;
  if (d.ask) { tell(); return; }
  if (d.gone) TABS.delete(d.id); else TABS.set(d.id, {vis:!!d.vis, focus:!!d.focus});
  if (!document.hidden && (d.gone || !d.vis)) seen();
};
/* true while another Norne tab in this browser is on screen and being used */
const otherInFront = () => [...TABS.values()].some(t => t.focus);
const changed = () => { seen(); tell(); };
document.addEventListener('visibilitychange', changed);
addEventListener('focus', () => tell()); addEventListener('blur', () => tell());
addEventListener('pagehide', () => { if (pushed && N.pushSeen) N.pushSeen(devId(), 0).catch(() => {}); tell(true); });
addEventListener('pageshow', e => { if (e.persisted) tell(); });
if (bc) try { tell(); bc.postMessage({id:TAB, ask:true}); } catch(e) {}
async function unsubscribe(){
  pushed = false;
  try { const r = reg && await navigator.serviceWorker.ready, sub = r && await r.pushManager.getSubscription(); if (sub) await sub.unsubscribe(); } catch(e) {}
  if (N.pushSave) N.pushSave(devId(), null).catch(() => {});
}
/* signing out: this device stops getting the pings of the person who was signed in (their private and party lines on a
   shared iPad's lock screen). The address is deleted while still signed in; the choice to have notifications stays */
N.notifyOff = async () => {
  pushed = false;
  try { const r = reg && await navigator.serviceWorker.ready, sub = r && await r.pushManager.getSubscription(); if (sub) await sub.unsubscribe(); } catch(e) {}
  try { if (N.pushSave) await N.pushSave(devId(), null); } catch(e) {}
};
/* once signed in: renew this device's push address, and open the chat a tapped notification pointed at */
N.notifyStart = () => {
  if (N.notifyState() === 'on') subscribe().then(() => N.renderAll());
  const ch = new URLSearchParams(location.search).get('open');
  if (ch) { openCh(ch); history.replaceState(null, '', location.pathname + location.search.replace(/[?&]open=[^&]*/, '').replace(/^&/, '?') + location.hash); }
};

function show(title, body, ch){
  const o = {body, tag:'norne-' + ch, icon:'img/icon-192.png', badge:'img/icon-192.png', data:{ch}};
  return worker().then(r => {
    if (r && r.showNotification) return r.showNotification(title, o);
    const n = new Notification(title, o); n.onclick = () => { window.focus(); openCh(ch); n.close(); };
  }).catch(() => {});
}
function openCh(ch){
  const v = N.views[0]; if (!v || !v.role || !ch) return;
  if (!N.channelsFor(v.role).includes(ch)) return;
  v.ui.tab = 'chat'; v.ui.ch = ch; v.ui.historyAt = null; v.ui.sheet = null; v.ui.stick = true; N.renderAll();
}
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => { if (e.data?.open) openCh(e.data.open); });

N.toggleNotify = v => {
  const st = N.notifyState();
  if (st === 'on') { setPref(false); unsubscribe(); N.toast(v, 'Notifications are off on this device.'); N.render(v); return; }
  if (st === 'install') { N.toast(v, 'On iPhone, tap Share > Add to Home Screen, open Norne from there, then turn this on.'); N.render(v); return; }
  if (st === 'none') { N.toast(v, 'This browser can’t show notifications.'); N.render(v); return; }
  if (st === 'blocked') { N.toast(v, 'Notifications are blocked for this site. Allow them in your browser’s site settings.'); N.render(v); return; }
  Notification.requestPermission().then(async p => {
    if (p !== 'granted') { N.toast(v, 'Notifications weren’t allowed.'); N.render(v); return; }
    setPref(true);
    const push = await subscribe();
    show('Norne', push ? 'Notifications are on. You’ll get a ping when something happens at the table, even with Norne closed.' : 'Notifications are on. You’ll get a ping when something happens at the table.', 'table');
    N.toast(v, 'Notifications are on for this device.'); N.render(v);
  });
};

/* what a new message says in a notification: short, with the name of whoever sent it */
function line(m){
  const who = N.msgPerson(m).name;
  if (m.kind === 'roll') { const r = m.roll || {}; return `${(N.metaOnly(m.ch) && m.by !== 'gm' ? who : r.who) || who} rolled ${N.sgn(N.rollTotal(r))}${r.skill ? ' on ' + r.skill : ''}`; }
  if (m.kind === 'ask') { const r = m.roll || {}; return `${N.gmName()} asks ${r.who || 'you'} to roll ${r.skill || 'the dice'}`; }
  if (m.kind === 'news') { const i = G().news?.issues?.find(i => i.id === m.nid) || {}; return `${i.paper || 'The paper'}${i.no ? ' issue #' + i.no : ''} has been delivered!`; }
  if (m.kind === 'combat') return `${who} just started a combat!`;
  if (m.kind === 'scene') return m.scene?.title ? `New scene: ${m.scene.title}` : '';
  if (m.kind === 'sys') return m.text || '';
  if (m.kind === 'gif') return `${who} sent a GIF`;
  if (m.kind === 'dram') return `${N.gmName()} sent a dramatic narration. Press play to hear it.`;
  if (m.kind === 'pic') return `${who} sent a picture${m.text ? ': ' + N.plainText(m.text) : ''}`;
  return m.text ? `${who}: ${N.plainText(m.text)}` : '';
}
const pings = ms => ms.length > 1 ? `${ms[ms.length - 1]} (+${ms.length - 1} more)` : ms[0];
const worth = m => !(m.kind === 'scene' && m.quiet);
/* without push: ping this device for messages from others while Norne is open but not in front */
N.notifyMsgs = list => {
  if (pushed || N.notifyState() !== 'on' || (!document.hidden && document.hasFocus()) || otherInFront()) return;
  const role = G().role, me = N.me?.(), own = new Set([role, ...(me ? N.seatsOf(me) : [])]);
  /* never ping for something this person wrote, under any of their characters */
  const mine = list.filter(m => !own.has(m.by) && worth(m) && N.channelsFor(role).includes(m.ch));
  const byCh = {};
  for (const m of mine) { const t = line(m); if (t) (byCh[m.ch] = byCh[m.ch] || []).push(t); }
  for (const [ch, ts] of Object.entries(byCh)) show('Norne', pings(ts), ch);
};

/* with push: messages written on this device ping every other person who can read them.
   A roll and the line after it go out together, a moment after they are saved. */
let out = [], outT = 0;
N.pushOut = m => {
  if (!PUSH_URL || !worth(m)) return;
  out.push(m); clearTimeout(outT); outT = setTimeout(flush, 700);
};
function flush(now){
  clearTimeout(outT);
  const list = out; out = []; if (!list.length) return;
  /* leaving Norne (phone locked, app switched): send at once with the list already read, since the page is
     about to be frozen and a wait for a fresh list would never finish */
  if (now && N.PUSH?.length) { send(list, true); return; }
  (N.pushList ? N.pushList() : Promise.resolve()).then(() => send(list));
}
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(true); });
addEventListener('pagehide', () => flush(true));
/* the device's person still plays the seat it was saved for. The GM's seat is 'gm', which N.seatsOf leaves out
   (it lists only player seats), so checking that alone silently skipped every GM device from 2026-11-12 on */
/* (a removed player keeps their old seats list, so their role has to be a seat too) */
const holds = (who, seat) => seat === 'gm' ? who.role === 'gm' : /^p\d+$/.test(who.role || '') && N.seatsOf(who).includes(seat);
function send(list, leaving){
  const role = G().role, uid = N.me?.()?.uid, pushes = [], now = Date.now();
  for (const d of N.PUSH || []) {
    const who = N.MEMBERS.find(x => x.uid === d.uid);
    /* none of the sender's own devices, whichever character each one was saved as */
    if (d.uid === uid || d.role === role || !who || !holds(who, d.role)) continue;
    /* Norne is open on that device right now, so they'll see it there */
    if (d.seen && now - d.seen < SEEN_FOR) continue;
    const byCh = {};
    for (const m of list) { if (!N.channelsFor(d.role).includes(m.ch)) continue; const t = line(m); if (t) (byCh[m.ch] = byCh[m.ch] || []).push(t); }
    for (const [ch, ts] of Object.entries(byCh)) pushes.push({sub:d.sub, title:'Norne', body:pings(ts), ch});
  }
  if (!pushes.length || N.TEST) return;
  fetch(PUSH_URL, {method:'POST', /* plain text needs no CORS check first, so it is quicker and can still leave while the page closes */
    headers:{'Content-Type':'text/plain;charset=UTF-8'}, body:JSON.stringify({pushes}), keepalive:!!leaving})
    .then(r => r.json()).then(r => { if (r.gone?.length && N.pushDrop) N.pushDrop(r.gone); })
    .catch(e => console.warn('push', e));
}
})();

/* Jake: a chat read here, or on another device (its read marks arrive through seen/<uid>), takes its notifications
   off this device's notification list too */
N.clearNotes = chs => {
  if (!('serviceWorker' in navigator) || !chs.length) return;
  navigator.serviceWorker.getRegistration().then(r => r && r.getNotifications ? r.getNotifications() : [])
    .then(ns => ns.forEach(n => { if (chs.includes(n.data?.ch)) n.close(); })).catch(() => {});
};
