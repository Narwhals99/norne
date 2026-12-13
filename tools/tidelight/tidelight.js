/* Tidelight is a player presentation preset. The normal theme and layout stay
   intact underneath it, including on a shared device that signs in as GM. */
(function () {
  const N = window.N, {IC, esc} = N, T = N.tide = {};
  const key = 'norne-player-tidelight';
  T.allowed = v => !!v && /^p\d+$/.test(v.role) && N.G.role === v.role &&
    !N.TEST && !N.gated && !N.nlLookOnly();
  T.on = v => !!v?.tidelight && T.allowed(v);
  T.restore = v => { try { v.tidelight = localStorage.getItem(key) === '1'; } catch {} };
  T.choose = (v, enable) => {
    if (!T.allowed(v)) return;
    v.tidelight = enable;
    v.ui.tlFocus = false;
    try { if (enable) localStorage.setItem(key, '1'); else localStorage.removeItem(key); } catch {}
  };
  T.swatch = {
    id:'tidelight', name:'Tidelight',
    night:{bg:'#091622', card:'#183141', ink:'#f7f3e7', acc:'#62dccc', hi:'#f4ce8d'},
    day:{bg:'#d8e9e7', card:'#f8fbf9', ink:'#122f3c', acc:'#136e70', hi:'#b26b29'}
  };
  T.layoutChoice = () => `<div><h4>Layout</h4><div class="seg tl-choice">
    <button type="button" data-a="lay" data-v="classic" aria-pressed="false">Classic</button>
    <button type="button" data-a="lay" data-v="new" aria-pressed="false">New</button>
    <button type="button" data-a="tidelight" data-v="tidelight" aria-pressed="true">Tidelight</button>
    </div></div>`;

  // The same mark opens the same tools in both orientations.
  const rose = `<svg class="tl-rose" viewBox="-26 -26 52 52" aria-hidden="true" fill="none">
    <g stroke="currentColor"><circle r="18" stroke-width="1.35"/><circle r="21.6" stroke-dasharray=".8 4.85"/>
      <path d="M-14-14L14 14M14-14L-14 14" stroke-width="1.3"/></g>
    <path d="M0-26L5-5L23 0L5 5L0 26L-5 5L-23 0L-5-5Z" fill="currentColor"/>
    <path d="M0-19L3-3L0 0M17 0L3 3L0 0M0 19L-3 3L0 0M-17 0L-3-3L0 0" fill="var(--tl-cut)"/>
    <circle r="3.4" fill="var(--tl-cut)" stroke="currentColor" stroke-width="1.7"/></svg>`;
  const compassButton = words => `<button type="button" class="tl-compass" data-a="sheet" data-v="compass"
      aria-label="${words ? 'Nörne shortcuts' : 'Compass'}" aria-haspopup="dialog" title="Compass">${rose}${words ? '<span>Nörne</span>' : ''}</button>`;
  const icon = (a, val, ic, label) => `<button type="button" class="ibtn" data-a="${a}" data-v="${val}" aria-label="${label}" title="${label}">${IC(ic)}</button>`;
  T.canFocus = v => T.on(v) && v.dev === 'desktop' && v.ui.tab === 'chat' &&
    !v._sw && !(N.fightAvail(v) && v.ui.fightOpen);
  T.focused = v => v.ui.tlFocus && T.canFocus(v);
  T.focusButton = v => !T.canFocus(v) ? '' : icon('tlFocus','','fit',T.focused(v) ? 'Restore panels' : 'Focus chat');
  const links = [['chat','Chat','chatL'], ['map','Map','mapL'], ['world','World','worldL'],
    ['news','News','newsL'], ['hero','Character','hero'], ['inv','Inventory','bag']];
  const link = (v, b, row, phone) => {
    const [id, label, ic] = row, cur = v.ui.tab === id ||
      (phone && id === 'world' && v.ui.tab === 'news');
    const count = id === 'hero' ? b.lvlN : id === 'news' || (phone && id === 'world') ? b.newsNew : 0;
    const atChat = phone && id === 'chat' && cur && !(N.fightAvail(v) && v.ui.fightPane === 'fight');
    const action = atChat ? (N.sideOpen(v) ? 'sidePane' : 'shelf') : 'tab';
    return `<button type="button" data-a="${action}" data-v="${action === 'sidePane' ? '0' : id}" aria-label="${atChat ? (action === 'shelf' ? 'All chats' : 'Back to chat') : label}" title="${label}" ${cur ? 'aria-current="page"' : ''}>
      ${IC(ic)}<span>${label}</span>
      ${count ? `<i class="tl-num">${count}</i>` : ''}
      ${id === 'chat' && b.otherUnread ? '<i class="tl-unread" aria-label="Unread chats"></i>' : ''}
      ${id === 'chat' && b.fightLive ? `<i class="tl-live" aria-label="Fight">${IC('swords')}</i>` : ''}</button>`;
  };
  T.mast = (v, b) => {
    if (v.dev !== 'desktop') return '';
    const me = N.personObj(v.role), day = v.theme === 'day';
    return `<header class="tl-mast">
      <div class="tl-brand">${compassButton(true)}
        ${v.ui.tab === 'chat' && v.ui.shelfOff && !T.focused(v) ? icon('shelfDt','','list','Show the chat list') : ''}</div>
      <nav class="tl-links scroll" aria-label="Sections">${links.map(r => link(v,b,r,false)).join('')}</nav>
      <div class="tl-user">
        ${icon('theme',day?'night':'day',day?'moon':'sun',day?'Night':'Day')}
        <button type="button" class="tl-profile" data-a="sheet" data-v="profile" title="You and settings" aria-label="You and settings">
          ${N.av(me,34)}<span>${esc(me.name)}</span>${IC('gear')}</button></div></header>`;
  };
  T.dock = (v,b) => v.dev !== 'phone' ? '' : `<nav class="tabbar tl-dock" aria-label="Sections">
    ${link(v,b,links[0],true)}${link(v,b,links[1],true)}${compassButton(false)}
    ${link(v,b,links[2],true)}${link(v,b,links[4],true)}</nav>`;

  T.compass = v => {
    const c = N.charOf(v.role);
    const tool = (a, val, ic, label) => `<button type="button" data-a="${a}" data-v="${val}">${IC(ic)}<span>${label}</span></button>`;
    const news = N.newsUnseen(v.role).length;
    return `<div class="tl-tools">
      ${c?.built ? `<button type="button" class="tl-person" data-a="sheet" data-v="hero">
        ${N.av(c,52)}<span><b>${esc(c.name)}</b><small>${esc(c.fp)} fate · ${esc(c.gold || 0)} gold</small></span>${IC('hero')}</button>` : ''}
      ${tool('pn','toggle','notes','My notes')}
      ${tool('tab','inv','bag','Inventory')}
      ${tool('sheet','search','search','Search chats')}
      ${tool('tab','news','newsL',news ? 'News ('+news+')' : 'News')}
      ${tool('tab','world','worldL','Wiki')}
      ${tool('sheet','profile','gear','Settings')}
      </div>`;
  };
  // Shortcuts use the same panel picker, including swapping an already open pane.
  T.pins = (v, selected) => `<div class="tl-pins" role="group" aria-label="Quick panel choices">${N.paneOpts(v,'rp')
    .filter(([k]) => ['def','inv','notes','world','map'].includes(k))
    .map(([k,label,ic]) => `<button type="button" data-a="panePick" data-v="0:${k}" aria-pressed="${selected === k}" title="${label}" aria-label="${label}">${IC(ic)}</button>`).join('')}</div>`;
  T.shelfFoot = () => `<div class="tl-foot">
    <button type="button" data-a="sheet" data-v="compass" aria-haspopup="dialog">${rose}Compass${IC('dots')}</button></div>`;
})();
