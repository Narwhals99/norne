/* Jake 2026-12-04: drag and drop to put things in order (NPC folders and NPCs on the Cast page, music folders and the
   songs in a folder, custom emoji). In an Arrange / Change the order mode every item has a grip (.dnd-h). Press the
   grip and drag: the other items make room as the finger or mouse passes them, and the list scrolls when the pointer
   nears its top or bottom edge. On release the new order of keys goes to N.dndDrop(v, kind, keys, key).
   Markup: a list element with data-dnd="<kind>" whose movable children carry data-dk="<key>". Children without
   data-dk (like "No folder", which is always last) stay where they are. The up/down buttons still work as before. */
(() => {
let D = null;
const scrollerOf = el => { for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) { const s = getComputedStyle(e); if (/(auto|scroll)/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 1) return e; } return document.scrollingElement; };
const items = () => [...D.box.children].filter(e => e.dataset.dk != null);
/* where the dragged item sits in the layout, without the shift we draw on it */
/* (k: a scaled parent, like a sheet still popping in, scales the shift we draw too) */
const home = () => { const r = D.it.getBoundingClientRect(), k = D.it.offsetWidth ? r.width / D.it.offsetWidth : 1; return {l:r.left - D.tx * k, t:r.top - D.ty * k, w:r.width, h:r.height, k:k || 1}; };
function place(){
  const h = home(), x = D.x, y = D.y, l = items();
  for (const s of l) { if (s === D.it) continue; const r = s.getBoundingClientRect();
    if (x < r.left || x > r.right || y < r.top || y > r.bottom) continue;
    const after = l.indexOf(s) > l.indexOf(D.it), row = Math.abs(r.top - h.t) < Math.min(r.height, h.h) / 2;
    /* past the middle of the one under the pointer (across in a row, down in a column): swap with it */
    const past = row ? (after ? x > r.left + r.width / 2 : x < r.left + r.width / 2) : (after ? y > r.top + r.height / 2 : y < r.top + r.height / 2);
    if (!past) break;
    D.box.insertBefore(D.it, after ? s.nextSibling : s); break; }
  const n = home(); D.tx = (x - D.gx - n.l) / n.k; D.ty = (y - D.gy - n.t) / n.k;
  D.it.style.transform = `translate(${D.tx}px,${D.ty}px)`;
}
function tick(){
  if (!D) return;
  const sc = D.sc, r = sc === document.scrollingElement ? {top:0, bottom:innerHeight} : sc.getBoundingClientRect(), edge = 56;
  const sp = D.y < r.top + edge ? -Math.ceil((r.top + edge - D.y) / 4) : D.y > r.bottom - edge ? Math.ceil((D.y - r.bottom + edge) / 4) : 0;
  if (sp) { const b = sc.scrollTop; sc.scrollTop += Math.max(-18, Math.min(18, sp)); if (sc.scrollTop !== b) place(); }
  D.raf = requestAnimationFrame(tick);
}
function end(ok){
  const d = D; if (!d) return; D = null; N.dragging = false;
  cancelAnimationFrame(d.raf);
  d.it.classList.remove('dnd-on'); d.box.classList.remove('dnd-box'); d.it.style.transform = ''; document.documentElement.classList.remove('dnd-doc');
  const keys = [...d.box.children].filter(e => e.dataset.dk != null).map(e => e.dataset.dk);
  if (ok && keys.join('\n') !== d.was.join('\n') && N.dndDrop) N.dndDrop(d.v, d.box.dataset.dnd, keys, d.it.dataset.dk);
  else { if (!ok) d.was.forEach(k => { const e = [...d.box.children].find(c => c.dataset.dk === k); if (e) d.box.appendChild(e); }); N.render(d.v); }
  if (d.v._later) { d.v._later = false; N.render(d.v); }
}
document.addEventListener('pointerdown', e => {
  const h = e.target.closest?.('.dnd-h'); if (!h || D || (e.pointerType === 'mouse' && e.button)) return;
  const it = h.closest('[data-dk]'), box = it?.parentElement; if (!box?.dataset.dnd) return;
  const v = (N.views || []).find(x => x.root.contains(box)); if (!v) return;
  e.preventDefault(); e.stopPropagation();
  const r = it.getBoundingClientRect();
  D = {v, it, box, id:e.pointerId, x:e.clientX, y:e.clientY, gx:e.clientX - r.left, gy:e.clientY - r.top, tx:0, ty:0, sc:scrollerOf(box), was:[...box.children].filter(c => c.dataset.dk != null).map(c => c.dataset.dk)};
  N.dragging = true; it.classList.add('dnd-on'); box.classList.add('dnd-box'); document.documentElement.classList.add('dnd-doc');
  try { h.setPointerCapture(e.pointerId); } catch(_) {}
  D.raf = requestAnimationFrame(tick);
}, true);
document.addEventListener('pointermove', e => { if (!D || e.pointerId !== D.id) return; e.preventDefault(); D.x = e.clientX; D.y = e.clientY; place(); }, true);
document.addEventListener('pointerup', e => { if (D && e.pointerId === D.id) { e.stopPropagation(); end(true); } }, true);
document.addEventListener('pointercancel', e => { if (D && e.pointerId === D.id) end(false); }, true);
/* iPhone Safari: no page scroll or rubber band while an item is being dragged */
document.addEventListener('touchmove', e => { if (D) e.preventDefault(); }, {passive:false, capture:true});
document.addEventListener('keydown', e => { if (D && e.key === 'Escape') end(false); }, true);
/* the grip itself, for the lists to put in front of each item */
N.dndGrip = what => `<span class="dnd-h" title="Drag to move${what ? ' ' + what : ''}" aria-hidden="true">${N.IC ? N.IC('grip') : ''}</span>`;
})();
