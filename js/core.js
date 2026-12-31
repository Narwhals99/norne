/* Norne: shared game state, Fate rules and the helpers every screen uses.
   N.G holds what came from Firestore (see sync.js); screens only read it and actions change it,
   then N.save() writes the changed parts back. */
(function(){
const N = window.N = {};

/* ---------- helpers ---------- */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/* text marks, Discord style (see N.FMT_GUIDE): **bold**, *italics* or _italics_, __underline__, ~~strike~~, ||spoiler||.
   marks() works on text that is already escaped; inl() escapes, marks and keeps line breaks */
/* web links people type (a Spotify jam, a YouTube video): http(s):// or www., on already escaped text.
   They open in a new tab. Marks never reach inside one (an _ in a link stays an _), and a link's last . , ) ! ? or
   a closing mark (**, __, ~~, ||) stays outside it, so "**https://x.com**" is a bold link */
const URL_RE = /\b(?:https?:\/\/|www\.)(?:[^\s<>"&\u0002\u0003]|&amp;)+/gi;
const urlLink = u => {
  let tail = '';
  for (;;) {
    const m = u.match(/(?:[.,;:!?'*_~|\]}]|&amp;)$/) || (u.endsWith(')') && (u.match(/\(/g) || []).length < (u.match(/\)/g) || []).length ? [')'] : null);
    if (!m) break; tail = m[0] + tail; u = u.slice(0, -m[0].length);
  }
  if (!/^(?:https?:\/\/|www\.)[^/?#]*[a-z0-9]/i.test(u) || /^(?:https?:\/\/)$/i.test(u)) return null;
  const href = /^www\./i.test(u) ? 'https://' + u : u;
  return [`<a class="ul" href="${href}" target="_blank" rel="noopener noreferrer nofollow">${u}</a>`, tail];
};
const marks = h => { const ls = [];
  h = String(h).replace(URL_RE, all => { const r = urlLink(all); if (!r) return all; ls.push(r[0]); return '\u0002' + (ls.length - 1) + '\u0003' + r[1]; });
  h = marks0(h);
  return ls.length ? h.replace(/\u0002(\d+)\u0003/g, (m, i) => ls[+i]) : h; };
const marks0 = h => h
  .replace(/\|\|([^|\n]+)\|\|/g, '<span class="spoil" tabindex="0" title="Spoiler, tap to see">$1</span>')
  .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
  .replace(/__([^_\n]+)__/g, '<u>$1</u>')
  .replace(/~~([^~\n]+)~~/g, '<s>$1</s>')
  .replace(/\*([^*\n]+)\*/g, '<em>$1</em>')
  .replace(/(^|[^\w:])_([^_\n]+)_(?![\w:])/g, '$1<em>$2</em>');
/* links the app wrote into the text ([[wiki:id|Nörne]] from a Narrator's [[Nörne]]) are drawn as links (xl), not as their code */
const inl = s => marks(xl(esc(s))).replace(/\n/g,'<br>');
const LI = /^\s*(?:[-•*]|(\d{1,3})[.)])\s+(.*)$/;
/* splits text into plain runs, lists and > quotes; each plain run, list item and quote line goes through inline() */
const blocks = (s, inline = inl) => {
  const ls = String(s ?? '').split('\n'), out = [];
  let run = [], list = null, quote = null;
  const flushRun = () => { if (run.length) { out.push(inline(run.join('\n'))); run = []; } };
  const flushList = () => { if (list) { out.push(`<${list.tag} class="fl"${list.tag === 'ol' && list.start !== 1 ? ` start="${list.start}"` : ''}>${list.items.map(t => `<li>${inline(t)}</li>`).join('')}</${list.tag}>`); list = null; } };
  const flushQuote = () => { if (quote) { out.push(`<blockquote class="fq">${inline(quote.join('\n'))}</blockquote>`); quote = null; } };
  for (const l of ls) {
    const q = l.match(/^\s*>(?:\s(.*))?$/);
    if (q) { flushRun(); flushList(); (quote = quote || []).push(q[1] || ''); continue; }
    flushQuote();
    const m = l.match(LI);
    if (!m) { flushList(); run.push(l); continue; }
    const tag = m[1] ? 'ol' : 'ul';
    flushRun(); if (list && list.tag !== tag) flushList();
    if (!list) list = {tag, start:m[1] ? +m[1] : 1, items:[]};
    list.items.push(m[2]);
  }
  flushQuote(); flushList(); flushRun();
  return out.join('');
};
/* links the GM puts in wiki text and on cards with Insert link: [[pc:<id>|Name]], [[npc:<id>|Name]], [[wiki:<id>|Title]].
   A link keeps only the id and the name the GM typed. Whoever can't see what it points to reads the plain name, no link.
   xl() works on text that is already escaped, before marks() */
const LINK_RE = /\[\[(pc|npc|wiki):([\w-]+)\|([^\]\n]+)\]\]/g;
/* can this screen open it: a wiki entry it can read, a card the GM has, or (players) their own card or one whose name was revealed */
/* N.seeAs: while the GM previews the wiki as a player (World > Preview as), the seat whose eyes the page is drawn with */
N.seeAs = null;
/* can this screen read the entry: the GM all of it, a player what they were sent, a preview what that player can read */
N.wikiCan = e => !!e && (N.seeAs ? N.audSeats(e, 'wiki').includes(N.seeAs) : N.G.role === 'gm' || !e.gm);
N.linkSees = (k, id) => { const g = N.G, gm = g.role === 'gm' && !N.seeAs;
  if (k === 'wiki') return g.wiki.some(e => e.id === id && N.wikiCan(e));
  if (N.seeAs) return g.chars[id]?.player === N.seeAs || N.revOf(id, N.seeAs).includes('name');
  return gm ? !!(g.chars[id] || g.npcs.some(n => n.id === id)) : N.charOf(g.role)?.id === id || !!g.known?.[id]?.name; };
/* a link to a wiki entry this reader can't open still shows, greyed with a lock; tapping it says it is outside their knowledge.
   (the GM sees these only in a preview; the GM's links to a deleted entry stay plain words) */
N.lockLink = lab => `<a class="wl lk" data-a="wLocked" role="button" tabindex="0" title="Outside your knowledge">${IC('lock')}${lab}</a>`;
const xl = h => h.replace(LINK_RE, (m, k, id, lab) => N.linkSees(k, id) ? `<a class="wl" data-a="${k === 'wiki' ? 'wiki' : 'cardView'}" data-v="${id}">${lab}</a>`
  : k === 'wiki' && (N.G.role !== 'gm' || N.seeAs) ? N.lockLink(lab) : lab);
/* card text with its marks and links (aspects, stunts, bio as text) */
N.linkText = s => marks(xl(esc(s)));
/* the same text with its links as plain names, for lists and cards that are buttons themselves */
N.linkPlain = s => String(s ?? '').replace(LINK_RE, (m, k, id, lab) => lab);
/* the copy a player gets: links they can't follow become the plain name (seeOk(kind, id) says which they can).
   seeOk answering 'lock' keeps a wiki link as a locked one with no id ([[wiki:-|Title]]), so the player sees a link they can't open
   and learns nothing about the entry. Old [[Title]] links to an entry turn into [[wiki:<id>|Title]] first, so they lock the same way */
const OLD_RE = /\[\[([^\]|\n]+)(?:\|([^\]\n]+))?\]\]/g;
N.linkScrub = (x, seeOk) => x == null ? x : JSON.parse(JSON.stringify(x)
  .replace(OLD_RE, (m, t, lab) => { if (/^(pc|npc|wiki):[\w-]+$/.test(t)) return m; const e = (N.G.wiki || []).find(w => w.title.toLowerCase() === t.trim().toLowerCase());
    return e ? N.linkTok('wiki', e.id, lab || t) : m; })
  .replace(LINK_RE, (m, k, id, lab) => { const ok = seeOk(k, id); return ok === 'lock' ? `[[wiki:-|${lab}]]` : ok ? m : lab; }));
/* the link to put in text: the name loses anything that would end the link early */
N.linkTok = (k, id, name) => `[[${k}:${id}|${String(name || '').replace(/[[\]\n|]+/g, ' ').replace(/\s+/g, ' ').trim() || '…'}]]`;
/* the wiki pages the GM linked to a PC or NPC card (Wiki pages on the sheet): G.wlinks = {cardId:[entry ids]}.
   The GM keeps them in gm/misc; each player gets only the ones they can read, for cards they can see (only/<seat> l:<card>) */
N.cardWiki = id => { const g = N.G, gm = g.role === 'gm'; return ((g.wlinks || {})[id] || []).map(w => g.wiki.find(e => e.id === w && (gm || !e.gm))).filter(Boolean); };
/* the words without the marks, for notifications (a spoiler stays hidden there) */
N.plainText = t => String(t ?? '').replace(LINK_RE, '$3').replace(/\|\|[^|\n]+\|\|/g, '(spoiler)').replace(/\*\*([^*\n]+)\*\*/g, '$1').replace(/__([^_\n]+)__/g, '$1').replace(/~~([^~\n]+)~~/g, '$1').replace(/\*([^*\n]+)\*/g, '$1').replace(/(^|[^\w:])_([^_\n]+)_(?![\w:])/g, '$1$2').replace(/^\s*>\s/gm, '');
/* the formatting guide (chat's smiley button > Formatting, and the Formatting button over long forms) */
N.FMT_GUIDE = [['**bold**','Bold'],['*italics*  or  _italics_','Italics','*italics*'],['__underline__','Underline'],['~~strike~~','Strike'],['||spoiler||','Spoiler, hidden until tapped'],
  ['> a quote','Quote, chat only','> a quote',1],['- item','List, chat only','- item\n- item',1],['1. first','Numbered list, chat only','1. first\n2. second',1],[':name:','Custom emoji']];
const fmt = s => blocks(s);
let _n = 0; const uid = p => p + Date.now().toString(36) + (++_n).toString(36) + Math.random().toString(36).slice(2,6);
const clamp = (v,a,b) => Math.max(a, Math.min(b, v));
const sgn = n => (n < 0 ? '−' : '+') + Math.abs(n);
const IC = (k, cls='') => { const i = (window.ICONS||{})[k]; return i ? `<svg viewBox="${i[0]}" class="${cls}" aria-hidden="true" fill="currentColor">${i[1]}</svg>` : ''; };
const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M12 0c.9 6.6 4.6 10.6 12 12-7.4 1.4-11.1 5.4-12 12-.9-6.6-4.6-10.6-12-12 7.4-1.4 11.1-5.4 12-12z"/></svg>';
const MARK = '<svg viewBox="0 0 48 48" aria-hidden="true"><defs><linearGradient id="mk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe9b0"/><stop offset="1" stop-color="#d9973f"/></linearGradient></defs><path fill="url(#mk)" d="M24 2c1.6 11 7.6 18 20 22-12.4 4-18.4 11-20 22-1.6-11-7.6-18-20-22C16.4 20 22.4 13 24 2z"/><path fill="none" stroke="url(#mk)" stroke-width="1.2" opacity=".7" d="M24 12c.8 5.4 3.8 9 10 12-6.2 3-9.2 6.6-10 12-.8-5.4-3.8-9-10-12 6.2-3 9.2-6.6 10-12z"/></svg>';
Object.assign(N, {esc, fmt, blocks, inl, marks, xl, uid, clamp, sgn, IC, STAR, MARK});

/* ---------- styles: whole looks picked under Profile > Style, each with a Night and a Day ----------
   A new style is one entry here plus its own stylesheet scoped to .app[data-style="<id>"] (see css/gerleez.css).
   docs/THEMES.md has the rules and checks a style needs.
   The swatches only draw the little preview card in the picker. */
const STYLES = [
  {id:'storybook', name:'Storybook', sub:'Starry indigo by night, green and gold by day',
    night:{bg:'#0b0e2a', card:'#232864', ink:'#efecff', acc:'#8c7cff', hi:'#f4c46e'},
    day:{bg:'#f1e9d0', card:'#fffcf2', ink:'#27301b', acc:'#5e8a2e', hi:'#d29b2a'}},
  /* Black & White (css/plain.css) */
  {id:'plain', name:'Black & White', sub:'Plain black or white pages, colour only in spots. Pick a colour pair',
    night:{bg:'#000', card:'#1c1c1e', ink:'#fff', acc:'#0a84ff', hi:'#30d158'},
    day:{bg:'#fff', card:'#f2f2f7', ink:'#000', acc:'#007aff', hi:'#248a3d'},
    /* the first colour means tap here, the second means happening now */
    pals:[{id:'bg', name:'Blue & green', a:'#007aff', b:'#34c759'}, {id:'op', name:'Purple & orange', a:'#8944e6', b:'#ff9500'}, {id:'pt', name:'Pink & teal', a:'#e6245c', b:'#1aa5b8'}]},
  {id:'horizon', name:'Red Horizon', sub:'Black sky over a red horizon, rose and steel, with a halftone screen',
    night:{bg:'linear-gradient(180deg,#0b0b0b 25%,#7A2621 75%,#D7585E)', card:'#1d1a1b', ink:'#f1eef0', acc:'#D7585E', hi:'#EEB0BD'},
    day:{bg:'linear-gradient(180deg,#f2f2f4,#d3d5da 70%,#EEB0BD)', card:'#f8f7f8', ink:'#0b0b0b', acc:'#7A2621', hi:'#D7585E'}},
  {id:'gerleez', name:'4-the-gerleez', sub:'Blush, peach and rose with plum ink. Flowers, sparkles and hearts',
    night:{bg:'#292241', card:'#483b62', ink:'#fff0f0', acc:'#FF677D', hi:'#FFC3A0'},
    day:{bg:'#ffe6e0', card:'#fff6f1', ink:'#392F5A', acc:'#a64e6d', hi:'#FFABAB'}},
  {id:'parchment', name:'Parchment & Wax', sub:'Papyrus, old ink and red sealing wax',
    night:{bg:'#1b130c url(art/ui/vellum-night.jpg) 0 0/180px', card:'#3b2d1f', ink:'#f0e2c4', acc:'#b8322b', hi:'#e0b263'},
    day:{bg:'#dcc79d url(art/ui/parchment.jpg) 0 0/180px', card:'#fbf4e1', ink:'#2a1c0f', acc:'#9b2320', hi:'#9a6a1c'}}
];
N.STYLES = STYLES;
/* Parked styles (Jack, 2026-12-02): only Storybook, Black & White, 4-the-gerleez and Parchment & Wax
   (back 2026-12-03) are in use. These four are locked away, not deleted. They are out of the picker, their stylesheets are not loaded,
   and anyone who had one falls back to Storybook (styleOk). Leave them out of new work.
   To bring one back: move its entry up into STYLES, and follow css/parked/README.md. */
const PARKED_STYLES = [
  {id:'oak', name:'Oak & Iron', sub:'Wooden frames, iron corners and red ribbons',
    night:{bg:'#1e2733 url(art/ui/oak/stripes-night.svg) 0 0/24px', card:'#3a2919', ink:'#fff1d2', acc:'#b5483f', hi:'#f0bd55'},
    day:{bg:'#aabdcc url(art/ui/oak/stripes-day.svg) 0 0/24px', card:'#fff1d2', ink:'#3a2513', acc:'#c6594f', hi:'#d9a03a'}},
  {id:'sketch', name:'Sketchbook', sub:'Pencil, charcoal and pastel. Black and white only',
    night:{bg:'#141414 url(art/ui/sketch/paper-night.jpg) 0 0/180px', card:'#2a2a2a', ink:'#f3f3f3', acc:'#f0f0f0', hi:'#8c8c8c'},
    day:{bg:'#e9e9e9 url(art/ui/sketch/paper-day.jpg) 0 0/180px', card:'#ffffff', ink:'#141414', acc:'#1a1a1a', hi:'#8c8c8c'}},
  {id:'gloss', name:'Liquid', sub:'Glossy glass over satin and light. Pick a colour scheme',
    night:{bg:'#0b0b0d url(art/ui/gloss/gold-night.jpg) center/cover', card:'#2c2c31', ink:'#f7f6f3', acc:'#e2c078', hi:'#d5dbe1'},
    day:{bg:'#e6e7ea url(art/ui/gloss/gold-day.jpg) center/cover', card:'#ffffff', ink:'#131316', acc:'#c9a352', hi:'#9a9da3'},
    /* colour schemes of the style: the first is the default; css/gloss.css has one [data-pal] block per scheme */
    pals:[{id:'gold', name:'Onyx & Gold', a:'#101013', b:'#e2c078'}, {id:'platinum', name:'Onyx & Platinum', a:'#101013', b:'#dfe3e8'},
      {id:'midnight', name:'Midnight & Champagne', a:'#0c1730', b:'#dbcb91'}, {id:'forest', name:'Evergreen & Gold', a:'#0c221b', b:'#e2c078'},
      {id:'garnet', name:'Garnet & Rose gold', a:'#2c0e14', b:'#e6a28c'}, {id:'ice', name:'Graphite & Ice', a:'#161e24', b:'#93cfe3'}]},
  {id:'lux', name:'Onyx & Gold', sub:'Smoked glass, brushed metal and black wood, with gold',
    night:{bg:'#0b0b0c url(art/ui/lux/ebony.jpg) 0 0/120px', card:'#2a2b2e', ink:'#f3f1ec', acc:'#d6b25e', hi:'#c9ccd0'},
    day:{bg:'#e6e5e1 url(art/ui/lux/ash.jpg) 0 0/120px', card:'#ffffff', ink:'#141414', acc:'#a8802f', hi:'#8d9096'}}
];
N.PARKED_STYLES = PARKED_STYLES;
N.styleOk = id => STYLES.some(s => s.id === id) ? id : 'storybook';
/* The new layout (2026-11-14): one Actions menu for the GM, a tabbed side panel (js/newlayout.js, css/layout.css),
   and the Black & White theme that came with it (css/plain.css). Both are per device (localStorage norne-lay, norne-style).
   NL_WHO is who tested them first; its second entry (Jake) still decides nlTourOk and nlLookOnly below. */
N.JACK = 'jackhelling10@gmail.com';
N.isJack = () => { const m = N.me && N.me(); return !!m && m.email === N.JACK && m.emailVerified === true; };
/* who may try the new layout: Jack, and Jake the GM (Jack, 2026-11-14). GM test mode stays Jack's alone */
N.NL_WHO = [N.JACK, 'theusualsuspect41995@gmail.com'];
N.nlOk = () => { const m = N.me && N.me(); return !!m && N.NL_WHO.includes(m.email) && m.emailVerified === true; };
/* the short tour of the new layout is Jake's alone (Jack, 2026-11-14): once on his phone, once on his computer */
N.nlTourOk = () => { const m = N.me && N.me(); return !!N.TOUR_ALL || (!!m && m.email === N.NL_WHO[1] && m.emailVerified === true); };
/* A theme and a layout are two settings (Jack, 2026-11-14): any theme goes with either layout.
   The theme is v.style (Profile > Theme). The layout is v.lay: 'classic', or 'new' (js/newlayout.js, css/layout.css).
   Both are open to every player. Jake prefers the layout he knows for his GM controls,
   so he gets the Black & White theme but no layout picker (nlLookOnly). */
/* open to everyone since 2026-11-14 (Jack). nlAny stays as the one place to close it again; a style with gate:true would hide behind it */
N.nlAny = () => true;
N.styleOf = v => { const s = N.STYLES.find(x => x.id === v.style); return s && s.gate && !N.nlAny() ? 'storybook' : v.style; };
N.stylesFor = () => N.STYLES.filter(s => !s.gate || N.nlAny());
N.nlLook = v => !!v && N.styleOf(v) === 'plain';
N.nlLookOnly = () => { const m = N.me && N.me(); return !!N.NL_LOOK || (!!m && m.email === N.NL_WHO[1]); };
N.nlOn = v => !!v && v.lay === 'new' && N.nlAny() && !N.nlLookOnly();
/* desktop top bar (Jack, 2026-12-14, PREVIEW): the chats are round pictures in the left rail and Map, World, News,
   Character and Inventory sit in a slim bar along the top. Desktop only: never phones, sideways phones or the iPhone Duo.
   Off by default: Jack and Jake turn it on per device with Profile > Screen real estate test (localStorage norne-dtop).
   N.DTOP turns it on in the preview harness */
N.dtopSaved = () => { try { return localStorage.getItem('norne-dtop') === '1'; } catch(e) { return false; } };
N.dtopOk = v => !!v && v.dev === 'desktop' && !v._duo && !N.nlOn(v) && (N.nlOk() || !!N.DTOP);
N.dtopOn = v => { if (!v || v.dev !== 'desktop' || v._duo || N.nlOn(v)) return false;
  return !!N.DTOP || (N.nlOk() && N.dtopSaved()); };
/* the colour scheme in use for a style: the saved one if that style has it, else its first, '' for a style without schemes */
N.palOk = (style, id) => { const p = (STYLES.find(s => s.id === style) || {}).pals; return !p ? '' : p.some(x => x.id === id) ? id : p[0].id; };
/* text sizes under Profile > Text size, saved per device like the style; k multiplies every font size */
const FONT_SIZES = [{id:'s', name:'Small', k:.9}, {id:'m', name:'Normal', k:1}, {id:'l', name:'Large', k:1.12}, {id:'xl', name:'Larger', k:1.25}, {id:'xxl', name:'Largest', k:1.4}];
N.FONT_SIZES = FONT_SIZES;
N.fzOk = id => FONT_SIZES.some(f => f.id === id) ? id : 'm';
N.fzK = id => (FONT_SIZES.find(f => f.id === id) || FONT_SIZES[1]).k;

/* ---------- Fate on the Nörne ladder ---------- */
const LADDER = {9:'Beyond Mythic',8:'Mythic',7:'Legendary',6:'Renowned',5:'Expert',4:'Great',3:'Good',2:'Fair',1:'Average',0:'Mediocre','-1':'Poor','-2':'Terrible'};
/* past Mythic the ladder has no more words: +9 to +12 all read Beyond Mythic */
const ladderWord = v => LADDER[clamp(v,-2,9)];
/* one step up or down a card's skill: +0 means "not on the card", so a skill goes from Average (+1) straight to Poor (−1) */
N.skillStep = (x, d) => { let y = (+x || 0) + d; if (y === 0) y += d; return clamp(y, -1, 8); };
const MUNDANE = ['Athletics','Riding','Stealth','Fighting','Shooting','Strength','Will','Crafting','Crime','Resources','Contact','Search','Empathy','Notice','Deception','Provoke','Rapport','Lore'];
/* skills that need a discipline (Skills.docx). A magic gives exactly one; the others can gather more. */
const DISC = {
  Fighting:['Hand-to-Hand','Swords & Blades','Hatchets & Axes','Maces & Hammers','Spears & Staffs'],
  Shooting:['Throwing','Bows','Crossbows','Slings','Magnetic Projectors'],
  Crafting:['Survival','Alchemy','Smithing','Leather Working','Fletching'],
  Lore:['Medicine','History','Nature','Navigation','Underworld'],
  'Elemental Magic':['Flame Casting','Earth Casting','Water Casting','Air Casting','Thunder Casting','Light Casting'],
  'Ward Magic':['Guard Warding','Cover Warding'],
  'Healing Magic':['Heal Casting'],
  'Conjuring Magic':['Necromancy','Manifestation','Summoning'],
  'Alteration Magic':['Transfiguration','Transmutation','Duplication'],
  'Illusion Magic':['Obfuscation','Hallucination'],
  'Spatial Magic':['Phase Casting','Teleportation','Portal Casting'],
  'Mind Magic':['Telepathy','Mindslaving'],
  'Divination Magic':['Omnipresence','Clairvoyance','Retrosight'],
  'Enchantment Magic':[],
};
/* magical skills can only be rolled by someone who has them */
/* the peoples of Nörne (Attributes.xlsx), offered when typing a race */
/* nationalities offered when typing one: the nation pins on the maps and the wiki's Nations entries (GM's device) */
N.nations = () => [...new Set([...(N.G.maps || []).flatMap(m => (m.pins || []).filter(p => p.type === 'nation').map(p => p.label)), ...(N.G.wiki || []).filter(e => e.cat === 'Nations').map(e => e.title || e.name)].filter(Boolean).map(x => String(x).trim()))].sort();
N.RACES = ['Human','Half-Elf','Elf','Dwarf','Goblin','Centaur','Werewolf','Vampire','Gorgon','Bugfolk','Kenku','Gnome','Fishfolk','Satyr','Lizardfolk','Ogre'];
const MAGIC = ['Elemental Magic','Ward Magic','Healing Magic','Conjuring Magic','Alteration Magic','Illusion Magic','Spatial Magic','Mind Magic','Divination Magic','Enchantment Magic'];
const discOf = (o, k) => { const x = (o.disc || {})[k]; return Array.isArray(x) ? x : x ? [x] : []; };
const stressVals = r => r <= -1 ? [2] : r === 0 ? [1,2] : r <= 2 ? [1,2,2] : [1,2,2,3];
const ACTIONS = [['Overcome','overcome'],['Create an advantage','advantage'],['Attack','attack'],['Defend','defend']];
const diceSum = r => r.dice.reduce((a,b)=>a+b,0);
/* an invoke is +2, or a reroll of all four dice (marked reroll:true, adds nothing). One made by the other side
   against a roll with nothing rolled on their side (opp:true) went onto r.opp, so it doesn't count here either */
const plusInvokes = r => (r.invokes||[]).filter(i => !i.reroll && !i.opp).length;
const rollTotal = r => diceSum(r) + r.bonus + 2*plusInvokes(r);
/* the skill's own share of r.bonus: gear, the distance debuff and the GM's buff or debuff are shown as their own parts */
N.skillPart = r => r.bonus - (r.gear||0) + (r.dist||0) - (r.mod||0);
/* Jake 2026-12-05: a buff and a debuff are two separate picks, both on the same roll (r.buf 0..6, r.deb 0..6); r.mod stays
   their sum, so every total still adds r.mod. A roll from before keeps only r.mod: its sign says which one it was */
N.bufDeb = r => r && (r.buf || r.deb) ? [r.buf || 0, r.deb || 0] : [Math.max(0, (r && r.mod) || 0), Math.max(0, -((r && r.mod) || 0))];
/* the buff and debuff as words: sep between the parts, f(word, signed number, 'buf'|'deb') for each */
N.bufDebTxt = (r, f, sep = ' · ') => { const [b, d] = N.bufDeb(r); return [b ? f('buff', '+' + b, 'buf') : '', d ? f('debuff', '−' + d, 'deb') : ''].filter(Boolean).join(sep); };
function outcome(r){
  if (r.opp == null) return null;
  /* r.shift: the GM's shifts added to or taken off the result afterwards (−6..+6); the roll itself stays as rolled */
  const sh = rollTotal(r) - r.opp + (r.shift || 0);
  /* Jake 2026-11-28: failing by 3 or more is a miserable fail, the mirror of with style. It stays a fail (k) everywhere */
  if (sh <= -3) return {k:'fail', t:'Miserable fail', sh, mis:true};
  if (sh < 0) return {k:'fail', t:'Fail', sh};
  if (sh === 0) return {k:'tie', t:'Tie', sh};
  if (sh < 3) return {k:'succ', t:'Success', sh};
  return {k:'style', t:'With style', sh};
}
/* Jake 2026-12-03: a roll's GM notes. Besides the main note, one for each of three outcomes, each shown to whoever the GM picks.
   G.rnotes[roll msg id] = {t, see, o:{tie|mf|sws:{t, see}}}; a player gets only what was picked for them (sync.js rnFor) */
N.RN_OUT = [['tie', 'On tie', 'e.g. The guard hesitates and asks for a second paper'], ['mf', 'On miserable fail', 'e.g. The seal cracks in his hand'], ['sws', 'On success with style', 'e.g. He waves you through and points out the captain']];
/* the entry to keep, or null when everything is empty */
N.rnEntry = (t, see, o) => { const x = {t:(t || '').trim(), see:[...(see || [])]}, oo = {};
  for (const [k] of N.RN_OUT) { const y = o && o[k]; if (y && (y.t || '').trim()) oo[k] = {t:y.t.trim(), see:[...(y.see || [])]}; }
  if (Object.keys(oo).length) x.o = oo; return x.t || x.o ? x : null; };
/* what one player sees of an entry: a plain string when it's only the main note (as before), else {t?, tie?, mf?, sws?} */
N.rnFor = (n, st) => { if (!n) return null; const out = {};
  if (n.t && (n.see || []).includes(st)) out.t = n.t;
  for (const [k, y] of Object.entries(n.o || {})) if (y && y.t && (y.see || []).includes(st)) out[k] = y.t;
  const ks = Object.keys(out); return !ks.length ? null : ks.length === 1 && out.t ? out.t : out; };
/* the outcome key a roll landed on, for lighting up its note */
N.rnHit = r => { const o = r && outcome(r); return !o ? null : o.k === 'tie' ? 'tie' : o.mis ? 'mf' : o.k === 'style' ? 'sws' : null; };
/* Fate dice from the browser's secure random source (crypto.getRandomValues), not Math.random.
   A byte is 0..255; 255 is thrown away so the 255 left split evenly into three faces (85 each).
   getRandomValues is captured at load, so swapping it out later from the console changes nothing. */
const getRandom = crypto.getRandomValues.bind(crypto), rbuf = new Uint8Array(64);
let rpos = rbuf.length;
const fateDie = () => { let b; do { if (rpos >= rbuf.length) { getRandom(rbuf); rpos = 0; } b = rbuf[rpos++]; } while (b === 255); return b % 3 - 1; };
const rollDice = () => [fateDie(), fateDie(), fateDie(), fateDie()];
/* consequence slots: everyone has mild, moderate and severe; Strength and Will at Expert (+5) add a
   second mild for that kind of harm only, and at Legendary (+7) a second moderate too */
const consSlots = sk => {
  sk = sk || {}; const str = sk.Strength || 0, wil = sk.Will || 0, out = [];
  const add = (k, l, lo, hi, only) => out.push({k, l, lo, hi, only});
  add('mild', 'Mild', 1, 2);
  if (str >= 5) add('mildP', 'Mild', 1, 2, 'Physical');
  if (wil >= 5) add('mildM', 'Mild', 1, 2, 'Mental');
  add('moderate', 'Moderate', 3, 4);
  if (str >= 7) add('moderateP', 'Moderate', 3, 4, 'Physical');
  if (wil >= 7) add('moderateM', 'Moderate', 3, 4, 'Mental');
  add('severe', 'Severe', 5, 6);
  return out;
};
Object.assign(N, {DISC, MAGIC, discOf, consSlots});
/* a filled consequence slot has a state (Jake): Active when it is taken, then Stable or Recovering as the GM decides.
   Kept beside the slots as o.conSt = {<slot key>: 'stable'|'recovering'}; no entry means Active, so old cards need nothing */
N.CON_ST = [['active','Active'],['stable','Stable'],['recovering','Recovering']];
N.conSt = (o, k) => o && (o.cons || {})[k] ? ((o.conSt || {})[k] || 'active') : '';
N.conStL = st => (N.CON_ST.find(x => x[0] === st) || N.CON_ST[0])[1];
N.setConSt = (o, k, st) => { if (!o) return; const m = o.conSt = {...(o.conSt || {})};
  if (st && st !== 'active' && (o.cons || {})[k]) m[k] = st; else delete m[k];
  if (!Object.keys(m).length) delete o.conSt;
  if (!(o.cons || {})[k] && o.conDf) { delete o.conDf[k]; if (!Object.keys(o.conDf).length) delete o.conDf; }
  if (!(o.cons || {})[k] && o.conKind) { delete o.conKind[k]; if (!Object.keys(o.conKind).length) delete o.conKind; } };
/* Jake: GM-only difficulties beside a consequence, one per state: Heal (Recovering, -1..+7), Recover (Stable, filled in from
   how bad it is: Mild +2, Moderate +3, Severe +4, still editable) and Worsening (Active, +1..+12). o.conDf = {<slot>:{<state>:n}},
   so going back to a state brings back the number it had */
N.CON_DF = {recovering:['Heal difficulty', -1, 7], stable:['Recover difficulty', -1, 7], active:['Worsening difficulty', 1, 12]};
/* Jake 2026-11-29: a consequence first set as Recovering starts at Heal difficulty Mild +5, Moderate +6, Severe +7 */
/* Jake 2026-11-29: an Active one starts at Worsening difficulty Mild +1, Moderate +2, Severe +3 */
N.conDfBase = (k, st) => { const i = /^severe/.test(k) ? 2 : /^moderate/.test(k) ? 1 : 0; return (st === 'recovering' ? [5, 6, 7] : st === 'active' ? [1, 2, 3] : [2, 3, 4])[i]; };
N.conDf = (o, k, st) => { const r = N.CON_DF[st]; if (!r) return null; const x = o && o.conDf && o.conDf[k] ? o.conDf[k][st] : null; return clamp(x == null ? N.conDfBase(k, st) : +x, r[1], r[2]); };
/* Jake 2026-11-29: free invokes on what sits on a card (its situation aspects and consequences), like a scene aspect's.
   Kept by the aspect's words in o.afree = {<words>:n}, so a consequence that heals down a slot keeps them */
N.AFREE_MAX = 5;
N.aspFree = (o, t) => { const n = o && o.afree && t ? +o.afree[t] || 0 : 0; return n > 0 ? n : 0; };
N.setAspFree = (o, t, n) => { if (!o || !t) return; const f = o.afree = {...(o.afree || {})}; n = clamp(Math.round(+n || 0), 0, N.AFREE_MAX);
  if (n) f[t] = n; else delete f[t]; if (!Object.keys(f).length) delete o.afree; };
/* free invokes whose aspect is no longer on the card are dropped */
N.aspFreeTidy = o => { if (!o || !o.afree) return; const on = new Set([...(o.sasp || []), ...Object.values(o.cons || {})].filter(Boolean));
  for (const t of Object.keys(o.afree)) if (!on.has(t)) delete o.afree[t]; if (!Object.keys(o.afree).length) delete o.afree; };
N.ALMOST = 'Almost there';
/* Jake 2026-12-01: the gold a character's Resources skill refreshes to (on the card under Resources, and Next day's Refresh gold) */
N.GOLD_REFRESH = [0, 2, 5, 8, 12, 16, 21, 26, 32];
N.goldRefresh = lv => N.GOLD_REFRESH[clamp(Math.round(+lv || 0), 0, N.GOLD_REFRESH.length - 1)];
N.setConDf = (o, k, st, n) => { const r = N.CON_DF[st]; if (!o || !r) return; const d = o.conDf = {...(o.conDf || {})}; d[k] = {...(d[k] || {}), [st]:clamp(Math.round(+n || 0), r[1], r[2])}; };
/* Jake 2026-11-29: a filled plain slot is marked by the GM as Physical or Mental harm (o.conKind = {<slot>:'P'|'M'}).
   A slot meant for one kind only is that kind already. A consequence only moves into a slot that takes its kind:
   a plain slot takes any, a Physical / Mental only slot takes only that kind (an unmarked one never goes there) */
N.CON_KINDS = [['P','Physical'],['M','Mental']];
N.CON_LV = ['Mild','Moderate','Severe'];
N.conKind = (o, k) => { const sl = consSlots((o && o.skills) || {}).find(x => x.k === k); if (sl && sl.only) return sl.only[0]; return (o && o.conKind || {})[k] || ''; };
N.conKindL = x => (N.CON_KINDS.find(y => y[0] === x) || [0, ''])[1];
N.setConKind = (o, k, x) => { if (!o) return; const m = o.conKind = {...(o.conKind || {})}; if (x && (o.cons || {})[k]) m[k] = x; else delete m[k]; if (!Object.keys(m).length) delete o.conKind; };
/* the free slots one step down (dir −1) or up (+1) that take this consequence: [''] when a Mild one simply heals,
   null when a Severe one can't get worse, [] when every fitting slot is taken */
N.conMoves = (o, k, dir) => { const S = consSlots((o && o.skills) || {}), sl = S.find(x => x.k === k); if (!sl) return [];
  const i = N.CON_LV.indexOf(sl.l) + dir; if (i < 0) return ['']; if (i >= N.CON_LV.length) return null; const kd = N.conKind(o, k);
  return S.filter(x => x.l === N.CON_LV[i] && !((o.cons || {})[x.k]) && (!x.only || x.only[0] === kd)).map(x => x.k); };
N.conSlotL = (o, k) => { const sl = consSlots((o && o.skills) || {}).find(x => x.k === k); return sl ? sl.l + (sl.only ? ` (${sl.only})` : '') : 'Mild'; };
/* what one slot holds (words, state, difficulties, kind), to put it back on an undo */
const conGet = (o, k) => [(o.cons || {})[k] || '', (o.conSt || {})[k] || '', o.conDf && o.conDf[k] ? {...o.conDf[k]} : null, (o.conKind || {})[k] || ''];
const conPut = (o, k, [w, st, df, kd]) => { o.cons = {...(o.cons || {}), [k]:w}; N.setConSt(o, k, st); N.setConKind(o, k, kd);
  if (df && w) o.conDf = {...(o.conDf || {}), [k]:{...df}}; else if (o.conDf) { const d = o.conDf = {...o.conDf}; delete d[k]; if (!Object.keys(d).length) delete o.conDf; } };
const conTouch = (o, h, k) => { const u = h.u = h.u || {s:{}, a:{}}; if (!(k in u.s)) u.s[k] = conGet(o, k); };
/* move the consequence in slot k to slot to (its kind goes with it), in state st, at that slot's own difficulty */
const conMove = (o, h, k, to, st) => { conTouch(o, h, k); conTouch(o, h, to); const w = (o.cons || {})[k], kd = N.conKind(o, k);
  conPut(o, k, ['', '', null, '']); conPut(o, to, [w, st, null, consSlots(o.skills || {}).find(x => x.k === to)?.only ? '' : kd]); h.to = to; h.tl = N.conSlotL(o, to).toLowerCase(); };
const conAsp = (o, h, t) => { const u = h.u = h.u || {s:{}, a:{}}, had = (o.sasp || []).includes(t); if (!(t in u.a)) u.a[t] = [had ? 1 : 0, N.aspFree(o, t)];
  if (!had) o.sasp = [...(o.sasp || []), t]; N.setAspFree(o, t, N.aspFree(o, t) + 1); h.asp = t; };
const conDfAdd = (o, h, k, st, n) => { conTouch(o, h, k); const was = N.conDf(o, k, st); N.setConDf(o, k, st, was + n); return N.conDf(o, k, st) - was; };
const conDfReset = (o, h, k, st) => { conTouch(o, h, k); N.setConDf(o, k, st, N.conDfBase(k, st)); };
N.ALMOST_REC = 'Almost recovering'; N.HOLDING = 'Holding on';
/* Jake 2026-12-01: the situation aspects a consequence roll gives (Almost there, Almost recovering, Holding on) go away on
   their own once their free invokes are used up (spent = an invoke just used one), or once every consequence slot is empty.
   "Almost healing" is how Jake wrote Almost recovering, so a card with that name typed on it goes the same way */
N.AUTO_ASP = [N.ALMOST, N.ALMOST_REC, N.HOLDING, 'Almost healing'];
N.autoAspTidy = (o, spent) => { if (!o || !o.sasp) return []; const empty = !Object.values(o.cons || {}).some(x => String(x || '').trim());
  const gone = o.sasp.filter(t => N.AUTO_ASP.includes(t) && (empty || (spent && !N.aspFree(o, t)))); if (!gone.length) return [];
  o.sasp = o.sasp.filter(t => !gone.includes(t)); for (const t of gone) N.setAspFree(o, t, 0); if (!o.sasp.length) delete o.sasp; return gone; };
/* the kind of result a consequence roll was settled for, to see when an invoke or the GM's shifts changed it */
N.healKind = (oc, st) => { const k = !oc || oc.k === 'tie' ? 'tie' : oc.k === 'fail' ? (st === 'stable' && oc.mis ? 'mis' : 'fail') : st === 'active' ? oc.k : 'ok'; return k; };
/* Jake 2026-11-27/29: a consequence roll settles itself. h = the roll's record {c|n|t, k, v, st}; what it did is kept on h
   (res, to, u = the slots and aspects as they were) so it can be undone when the result changes.
   Recovering (Attempt to heal): success moves it one slot down (a Mild one is gone), fail makes it 1 easier, tie makes it 1 easier and gives Almost there.
   Stable (Attempt to start recovery): success makes it Recovering at its first heal difficulty, tie gives Almost recovering,
   a miserable fail makes it Active again, a plain fail does nothing.
   Active (Attempt to prevent worsening): success +1 difficulty, with style +1 and Holding on, tie +2, fail moves it one slot up
   (a Severe one can't: the GM gets a note). No fitting slot: nothing moves and the GM gets a note; more than one: the GM picks.
   h.gn is a line for GM notes (the caller posts it). */
N.healDo = (o, h, oc) => { const k = h.k, st = h.st || 'recovering', kd = N.healKind(oc, st), name = h.who || 'They';
  for (const x of ['res','to','d','tl','df','al','u','asp','opts','gn','dir']) delete h[x]; h.ok = kd;
  const stuck = w => { h.res = 'stuck'; h.gn = `${name}’s consequence could not ${w} due to no available slot.`; };
  const moveOr = (dir, nst, res) => { const to = N.conMoves(o, k, dir);
    if (to == null) { h.res = 'sevw'; h.gn = `${name}’s Severe Consequence has worsened.`; }
    else if (!to.length) stuck(dir < 0 ? 'recover' : 'worsen');
    else if (to.length > 1) { h.res = 'pick'; h.opts = to; h.dir = dir; }
    else if (to[0] === '') { conTouch(o, h, k); conPut(o, k, ['', '', null, '']); h.res = 'healed'; }
    else { conMove(o, h, k, to[0], nst); h.res = res; } };
  if (st === 'recovering') {
    /* Jake 2026-12-01: a tie also makes the next attempt 1 easier, like a fail, on top of Almost there */
    if (kd === 'tie') { conAsp(o, h, N.ALMOST); h.d = -conDfAdd(o, h, k, 'recovering', -1); h.res = 'tie'; }
    else if (kd === 'fail') { h.d = -conDfAdd(o, h, k, 'recovering', -1); h.res = 'easier'; }
    else moveOr(-1, 'recovering', 'down');
  } else if (st === 'stable') {
    if (kd === 'ok') { conTouch(o, h, k); N.setConSt(o, k, 'recovering'); conDfReset(o, h, k, 'recovering'); h.res = 'recover'; }
    else if (kd === 'tie') { conAsp(o, h, N.ALMOST_REC); h.res = 'tie'; }
    else if (kd === 'mis') { conTouch(o, h, k); N.setConSt(o, k, 'active'); conDfReset(o, h, k, 'active'); h.res = 'active'; }
    else h.res = 'none';
  } else {
    if (kd === 'succ' || kd === 'style') { h.d = conDfAdd(o, h, k, 'active', 1); h.res = 'harder'; if (kd === 'style') { conAsp(o, h, N.HOLDING); h.res = 'hold'; } }
    else if (kd === 'tie') { h.d = conDfAdd(o, h, k, 'active', 2); h.res = 'harder'; }
    else moveOr(1, 'active', 'worse');
  }
  if (h.u) h.u.z = Object.fromEntries(Object.keys(h.u.s).map(x => [x, conGet(o, x)])); };
/* the GM picks the slot when more than one fits */
N.healPick = (o, h, to) => { if (h.res !== 'pick' || !(h.opts || []).includes(to) || (o.cons || {})[h.k] !== h.v || (o.cons || {})[to]) return false;
  conMove(o, h, h.k, to, (h.st || 'recovering') === 'active' ? 'active' : 'recovering'); h.res = h.dir > 0 ? 'worse' : 'down'; delete h.opts;
  h.u.z = Object.fromEntries(Object.keys(h.u.s).map(x => [x, conGet(o, x)])); return true; };
N.healUndo = (o, h) => {
  if (h.u) { const u = h.u, z = u.z || {}, same = Object.keys(u.s).every(x => JSON.stringify(conGet(o, x)) === JSON.stringify(z[x]));
    /* the slots go back only when nobody changed them since */
    if (same) for (const x of Object.keys(u.s)) conPut(o, x, u.s[x]);
    for (const [t, [had, f]] of Object.entries(u.a || {})) { N.setAspFree(o, t, Math.min(N.aspFree(o, t), f));
      if (!had && !N.aspFree(o, t) && o.sasp) { o.sasp = o.sasp.filter(x => x !== t); if (!o.sasp.length) delete o.sasp; } }
  } else { /* a heal roll settled before 2026-11-30 */
    const k = h.k, c = o.cons = {...(o.cons || {})}, back = () => { if (h.df) o.conDf = {...(o.conDf || {}), [k]:{...h.df}}; };
    if (h.res === 'healed' && !c[k]) { c[k] = h.v; N.setConSt(o, k, 'recovering'); back(); }
    else if (h.res === 'down' && h.to && c[h.to] === h.v && !c[k]) { c[k] = h.v; c[h.to] = ''; N.setConSt(o, h.to, ''); N.setConSt(o, k, 'recovering'); back(); }
    else if (h.res === 'easier' && h.d) N.setConDf(o, k, 'recovering', N.conDf(o, k, 'recovering') + 1);
    else if (h.res === 'tie' && h.al) { N.setAspFree(o, N.ALMOST, Math.min(N.aspFree(o, N.ALMOST), h.al.f));
      if (h.al.s && !N.aspFree(o, N.ALMOST) && o.sasp) { o.sasp = o.sasp.filter(x => x !== N.ALMOST); if (!o.sasp.length) delete o.sasp; } }
  }
  for (const x of ['res','to','d','tl','df','al','u','asp','opts','gn','dir','ok']) delete h[x]; };
N.healLine = r => { const h = r.heal || {}, v = h.v || 'The consequence', who = r.who || 'They', st = h.st || 'recovering';
  return {healed:`${v} is healed and gone.`, down:`${v} heals down to ${h.tl || 'a lighter slot'}.`,
    full:`${v} can’t move down: there is no free slot below it.`, easier:`Not healed yet. The next attempt is ${h.d ? '1 easier' : 'as easy as it gets'}.`,
    tie:st === 'recovering' && h.u ? `A tie: ${v} is not healed yet, the next attempt is ${h.d ? '1 easier' : 'as easy as it gets'}. ${who} gets “${h.asp || N.ALMOST}” with 1 free invoke.`
      : `A tie: ${v} stays as it is. ${who} gets “${h.asp || N.ALMOST}” with 1 free invoke.`,
    recover:`${v} is now Recovering, heal difficulty ${(n => n >= 0 ? '+' + n : '−' + -n)(N.conDfBase(h.k, 'recovering'))}.`,
    none:`${v} stays Stable. The difficulty stays the same.`,
    active:`A miserable fail: ${v} is Active again.`,
    harder:`${v} holds for now. Preventing it from worsening gets ${h.d || 0} harder.`,
    hold:`${v} holds for now, 1 harder next time. ${who} gets “${N.HOLDING}” with 1 free invoke.`,
    worse:`${v} worsens to ${h.tl || 'a worse slot'}.`,
    sevw:`${v} is Severe and has worsened. The GM decides what happens.`,
    stuck:`${v} could not ${st === 'active' ? 'worsen' : 'recover'}: no free slot takes it.`,
    pick:`${v} can move to more than one slot. The GM picks which.`}[h.res] || ''; };
Object.assign(N, {LADDER, ladderWord, MUNDANE, stressVals, ACTIONS, diceSum, plusInvokes, rollTotal, outcome});
/* locked so N.rollDice can't be replaced from the console to load the dice */
Object.defineProperty(N, 'rollDice', {value:rollDice, enumerable:true});

/* ---------- art ---------- */
const FACE = n => `art/pt/${n}-face.png`, BG = n => `art/bg/${n}.jpg`;
N.FACE = FACE; N.BG = BG;
N.ARTLIB = [
  ['town-alley','Back alley'],['river-bridge','River crossing'],['court-intrigue','A lord’s court'],['castle-ramparts','Castle walls'],
  ['plains-great-tree','Open plains'],['dark-forest','Dark forest'],['mountain-valley','Mountain valley'],['mountain-pass-raid','Mountain pass'],
  ['dwarven-hall','Dwarven hall'],['cave-temple-deep','Deep cave'],['city-gate','City gate'],['harbor-ship','Harbor'],['storm-sea-night','Storm at sea'],['castle-hill','Hill fort'],
].map(([k,l]) => ({id:'art-'+k, art:BG(k), label:l}));
N.FIGHTBG = 'art/bg/river-bridge.jpg';

/* Images kept in Firestore (uploaded maps, scene pictures, portraits) are named "fs:<id>". sync.js loads them. */
N.imgUrl = src => {
  if (!src) return '';
  src = N.picBase(src);
  if (!src.startsWith('fs:')) return src;
  return N.loadImg ? N.loadImg(src.slice(3)) : '';
};
/* A picture kept in the database (a portrait, a sent picture, an emoji) is a data: address: the whole file as text, tens
   or hundreds of thousands of letters long. Written into the page as it is, a chat of 150 lines with a face on each put
   megabytes of text through the browser on EVERY redraw, and each copy on screen could be decoded on its own.
   N.show(address) gives the same picture, byte for byte, under a short blob: address made once and shared by every
   place that shows it. Only for showing: anything saved or edited keeps using the real address.
   A blob: address can die while the page lives on (an iPhone clearing memory in the background): one that fails to
   load, or no longer reads back when the app returns to the front, is made again; a picture that keeps failing goes
   back to being shown from its data: address. */
const SHOWN = new Map(), SHOW_BAD = new Map();
N.show = u => {
  if (typeof u !== 'string' || u.length < 3000 || !u.startsWith('data:')) return u;
  const have = SHOWN.get(u); if (have) { have.t = Date.now(); return have.b; }
  if ((SHOW_BAD.get(u) || 0) >= 3 || !window.URL || !URL.createObjectURL || !window.Blob) return u;
  try {
    const c = u.indexOf(','), head = u.slice(5, c); if (c < 0 || !/;base64$/i.test(head)) return u;
    const bin = atob(u.slice(c + 1)), n = bin.length, a = new Uint8Array(n);
    for (let i = 0; i < n; i++) a[i] = bin.charCodeAt(i);
    const b = URL.createObjectURL(new Blob([a], {type:head.slice(0, -7) || 'image/jpeg'}));
    SHOWN.set(u, {b, t:Date.now()});
    /* pictures nothing has shown for ten minutes are let go once there are a lot of them */
    if (SHOWN.size > 400) { const old = Date.now() - 600000; for (const [k, e] of SHOWN) if (e.t < old) { SHOWN.delete(k); URL.revokeObjectURL(e.b); } }
    return b;
  } catch(e) { SHOW_BAD.set(u, 3); return u; }
};
let _showR = 0;
const showDrop = b => { for (const [k, e] of SHOWN) if (e.b === b) { SHOWN.delete(k); SHOW_BAD.set(k, (SHOW_BAD.get(k) || 0) + 1); try { URL.revokeObjectURL(b); } catch(err) {}
  clearTimeout(_showR); _showR = setTimeout(() => N.renderAll && N.renderAll(), 60); return true; } return false; };
if (typeof document !== 'undefined') {
  document.addEventListener('error', e => { const t = e.target, u = t && t.tagName === 'IMG' ? String(t.getAttribute('src') || '') : ''; if (u.startsWith('blob:')) showDrop(u); }, true);
  const check = () => { if (document.hidden) return; for (const e of [...SHOWN.values()]) fetch(e.b).then(r => r.blob()).then(b => { if (!b || !b.size) throw 0; }).catch(() => showDrop(e.b)); };
  document.addEventListener('visibilitychange', check);
  addEventListener('pageshow', e => { if (e.persisted) check(); });
}
/* a picture's framing rides on its name: "<src>#f=x,y,zoom[,shape]". x and y (0-100) say which part stays in view
   (like background-position), zoom is 1 or more, shape is width/height for wiki pictures. Unframed pictures show as before. */
N.picBase = src => String(src || '').split('#f=')[0];
N.picFrame = src => { const m = /#f=([\d.]+),([\d.]+),([\d.]+)(?:,([\d.]+))?$/.exec(src || ''); return m ? {x:+m[1], y:+m[2], z:+m[3], r:m[4] ? +m[4] : 0} : null; };
N.withFrame = (src, f) => N.picBase(src) + (f ? `#f=${+f.x.toFixed(1)},${+f.y.toFixed(1)},${+f.z.toFixed(2)}${f.r ? ',' + (+f.r.toFixed(3)) : ''}` : '');
const frameRule = f => f ? `;transform:scale(${f.z});transform-origin:${f.x}% ${f.y}%` : '';
/* style for an <img> that fills its box (object-fit:cover) */
N.frameCss = src => { const f = N.picFrame(src); return f ? `object-position:${f.x}% ${f.y}%` + frameRule(f) : ''; };
/* a background picture as its own layer, so it can be zoomed without zooming what sits on it */
N.bgPic = src => { const u = N.show(N.imgUrl(src)); if (!u) return ''; const f = N.picFrame(src);
  return `<i class="pic" style="background-image:url(${esc(u)})${f ? `;background-position:${f.x}% ${f.y}%` + frameRule(f) : ''}"></i>`; };
/* a wiki picture: shown whole, or through its frame in the shape picked for it */
/* every picture in a news issue: the one over the lead, then one per story */
/* the sections of a newer news edition, in the order they are printed (Jake) */
N.NSECS = [['intl', 'International news'], ['nat', 'National news'], ['loc', 'Local news']];
N.newsPics = i => [i.limg, ...(i.stories || []).map(st => st.img)].filter(Boolean);
N.wikiImg = (src, alt='') => { const u = esc(N.show(N.imgUrl(src))), f = N.picFrame(src);
  return f && f.r ? `<span class="wfr" style="--r:${f.r}"><img src="${u}" alt="${esc(alt)}" loading="lazy" style="${N.frameCss(src)}"></span>` : `<img src="${u}" alt="${esc(alt)}" loading="lazy">`; };
/* a portrait is a built-in key (art/pt/<key>-face.png), an "fs:" upload or nothing */
N.faceUrl = p => !p ? null : /^(fs:|data:|https?:|art\/|img\/)/.test(p) ? (N.imgUrl(p) || null) : FACE(N.picBase(p));

/* ---------- wiki and map vocab ---------- */
N.WCATS = ['World','Nations','Places','People','Races','Religions','Magic','Factions','History','Prophecies','Food & Drink','Items','Rules','Storylines'];
N.CATICON = {'World':'globe','Nations':'flag','Places':'places','People':'person','Races':'races','Religions':'religion','Magic':'magic','Factions':'faction','History':'history','Prophecies':'prophecy','Food & Drink':'drink','Items':'items','Rules':'rules','Storylines':'story'};
N.CATICONS = ['globe','flag','places','person','races','religion','magic','faction','history','prophecy','drink','items','rules','story','castle','tavern','crown','sword','helm','dwarf','potion','spellbook','skull','coins','scroll','mask','herald','campfire','star','heart'];
/* the GM can rename, add, remove and reorder categories (game/meta); until then the built-in list is used */
/* ---------- map folders: the GM sorts maps into folders (folders can sit in folders) ---------- */
/* G.mapDirs = [{id, name, in}] (in = the folder it sits in, null at the top); a map's folder is m.dir */
N.dirById = id => (N.G.mapDirs || []).find(d => d.id === id) || null;
N.mapDirOf = m => (m && N.dirById(m.dir)) ? m.dir : null;
N.dirKids = id => (N.G.mapDirs || []).filter(d => (N.dirById(d.in) ? d.in : null) === (id || null)).sort((a, b) => a.name.localeCompare(b.name));
N.dirPath = id => { const out = []; for (let d = N.dirById(id), n = 0; d && n < 20; d = N.dirById(d.in), n++) out.unshift(d); return out; };
N.dirName = id => N.dirPath(id).map(d => d.name).join(' › ');
/* the folder and every folder inside it */
N.dirTree = id => [id, ...N.dirKids(id).flatMap(d => N.dirTree(d.id))];
/* how many of the maps this person can see sit in the folder or below it */
N.dirCount = (id, see) => { const ids = new Set(N.dirTree(id)); return N.G.maps.filter(m => see(m) && ids.has(N.mapDirOf(m))).length; };
/* every folder as [id, "Riverlands › Drinkhold"], for pickers */
N.dirList = (skip) => { const out = [], walk = (id, d) => { for (const k of N.dirKids(id)) { if (k.id === skip) continue; out.push([k.id, N.dirName(k.id), d]); walk(k.id, d + 1); } }; walk(null, 0); return out; };
/* ---------- map levels and the default map ---------- */
/* the GM tags each map World, Nation, Region or City/Town (m.lvl); the lore's Nörne map counts as World until the GM says otherwise */
N.MLVLS = [['world', 'World'], ['nation', 'Nation'], ['region', 'Region'], ['city', 'City/Town']];
N.mapLvl = m => (m && m.lvl != null ? m.lvl : m && m.id === 'norne' ? 'world' : '') || '';
N.mapLvlName = m => (N.MLVLS.find(([k]) => k === N.mapLvl(m)) || [, ''])[1];
N.mapLvlRank = m => { const i = N.MLVLS.findIndex(([k]) => k === N.mapLvl(m)); return i < 0 ? 9 : i; };
/* the map someone lands on when they open the Maps tab: the GM's default (m.def) if they can see it, else a World map, else the first one */
N.defMap = gm => { const ms = N.G.maps.filter(m => gm || m.vis !== false); return ms.find(m => m.def) || ms.find(m => N.mapLvl(m) === 'world') || ms[0] || null; };
/* ---------- NPC folders: the GM sorts NPC cards into folders on the Cast page (folders can sit in folders) ----------
   G.npcDirs = [{id, name, in}] (GM-only, gm/misc); an NPC's folder is n.dir. Same shape as the map folders above */
N.nd = {
  byId: id => (N.G.npcDirs || []).find(d => d.id === id) || null,
  of: n => (n && N.nd.byId(n.dir)) ? n.dir : null,
  /* Jake 2026-12-03: the GM's own order (d.o, set by Arrange on the Cast page), else A-Z */
  kids: id => (N.G.npcDirs || []).filter(d => (N.nd.byId(d.in) ? d.in : null) === (id || null)).sort((a, b) => ((a.o ?? 1e9) - (b.o ?? 1e9)) || a.name.localeCompare(b.name)),
  path: id => { const out = []; for (let d = N.nd.byId(id), n = 0; d && n < 20; d = N.nd.byId(d.in), n++) out.unshift(d); return out; },
  name: id => N.nd.path(id).map(d => d.name).join(' › '),
  tree: id => [id, ...N.nd.kids(id).flatMap(d => N.nd.tree(d.id))],
  /* the NPC cards in the folder or any folder inside it */
  npcs: id => { const ids = new Set(N.nd.tree(id)); return N.G.npcs.filter(n => ids.has(N.nd.of(n))); },
  /* the NPCs in one folder's own list in the GM's order (n.ord, set by Arrange), else A-Z */
  sort: l => [...l].sort((a, b) => ((a.ord ?? 1e9) - (b.ord ?? 1e9)) || a.name.localeCompare(b.name)),
  /* every folder as [id, "Drinkhold › The Copper Tankard", depth], for pickers */
  list: skip => { const out = [], walk = (id, d) => { for (const k of N.nd.kids(id)) { if (k.id === skip) continue; out.push([k.id, N.nd.name(k.id), d]); walk(k.id, d + 1); } }; walk(null, 0); return out; },
};
N.cats = () => N.G.cats || N.WCATS.map(name => ({name, ic:N.CATICON[name] || 'globe'}));
N.catIcon = name => (N.cats().find(c => c.name === name) || {}).ic || N.CATICON[name] || 'globe';
/* every category with entries in it: the GM's list in order, then any an entry still names */
N.catNames = wiki => { const names = N.cats().map(c => c.name); for (const e of wiki) if (e.cat && !names.includes(e.cat)) names.push(e.cat); return names; };

/* ---------- who sees a wiki entry, a map or a news edition ----------
   Hidden (wiki gm:true, map vis:false) is GM only. Otherwise see:['p1',…] limits it to those seats; no see is everyone.
   A place on a map (kind 'pin') is hidden unless vis is true; see:['p1',…] with vis false shows it to those seats only. */
const hiddenOf = (x, kind) => kind === 'wiki' ? !!x.gm : kind === 'map' ? x.vis === false : kind === 'pin' ? x.type !== 'party' && !x.vis && !(Array.isArray(x.see) && x.see.length) : false;
/* a wiki entry's pictures: the lore's own picture (img) and any the GM added (imgs) */
N.wikiPics = e => { const seen = new Set(); return [...(e.img ? [e.img] : []), ...(e.imgs || [])].filter(p => p?.src && !seen.has(p.src) && seen.add(p.src)); };
/* wiki sections: each one is for everybody who can read the entry ('all'), some players ('some', see:[seats]) or the GM only ('gm').
   Old sections had no `to`: picked players made them 'some', nobody picked meant only the GM saw them */
N.partTo = p => p.to || (p.see?.length ? 'some' : 'gm');
/* the entry's sections in order. The lore's old GM notes (e.secret) show as a GM-only section until the GM saves the entry
   (sec:1 marks the section they became, so a lore re-import doesn't show them twice) */
N.wikiParts = e => { const ps = e.parts || []; return e.secret && !ps.some(p => p.sec) ? [...ps, {id:'sec', h:'GM notes', text:e.secret, to:'gm', sec:1}] : ps; };
/* ---------- wiki search ----------
   N.fold: lower case without accents, one character for one so positions in the folded text match the original */
N.fold = s => { let o = ''; for (const c of String(s || '')) { const f = c.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); o += f.length === c.length ? f : c.toLowerCase().length === c.length ? c.toLowerCase() : c; } return o; };
/* an entry's searchable words as the reader sees them: links show their names, marks drop, sections follow the same
   audience rule as the article (a GM preview as a player searches only that player's sections) */
N.wikiText = e => { const as = N.seeAs, ps = N.wikiParts(e).filter(p => { const to = N.partTo(p); return !as || to === 'all' || to === 'some' && (p.see || []).includes(as); });
  return [...(e.body || []), ...(e.info || []).map(i => (i || []).join(': ')), ...ps.flatMap(p => [p.h ? p.h + ':' : '', p.text || ''])].filter(Boolean).join('\n')
    .replace(/\[\[(?:(?:pc|npc|wiki):[\w-]+\|)?([^\]|\n]+)(?:\|([^\]\n]+))?\]\]/g, (m, a, b) => b || a).replace(/[*_~`|]+/g, '').replace(/\s+/g, ' '); };
/* about 120 characters around the first hit, cut at word edges */
N.snip = (t, fq) => { const i = N.fold(t).indexOf(fq); if (i < 0) return ''; let a = Math.max(0, i - 50), b = Math.min(t.length, i + fq.length + 70);
  if (a > 0) { const s = t.indexOf(' ', a); if (s > -1 && s < i) a = s + 1; } if (b < t.length) { const s = t.lastIndexOf(' ', b); if (s > i + fq.length) b = s; }
  return (a > 0 ? '…' : '') + t.slice(a, b) + (b < t.length ? '…' : ''); };
/* escaped text with every hit wrapped in <mark> */
N.markFold = (t, fq) => { const f = N.fold(t); let o = '', at = 0, i; if (!fq) return esc(t);
  while ((i = f.indexOf(fq, at)) > -1) { o += esc(t.slice(at, i)) + '<mark>' + esc(t.slice(i, i + fq.length)) + '</mark>'; at = i + fq.length; }
  return o + esc(t.slice(at)); };
/* every picture in an entry: its own, then each section's */
N.wikiAllPics = e => [...N.wikiPics(e), ...(e.parts || []).flatMap(p => p.imgs || [])];
N.audOf = (x, kind) => hiddenOf(x, kind) ? 'gm' : kind === 'pin' && (x.vis || x.type === 'party') ? '*' : (Array.isArray(x.see) && x.see.length ? x.see : '*');
N.audSet = (x, kind, val) => {
  const hide = h => { if (kind === 'wiki') { if (h) x.gm = true; else delete x.gm; } else if (kind === 'map') x.vis = !h; else if (kind === 'pin') x.vis = !h; };
  const cur = N.audOf(x, kind);
  if (val === '*' || val === 'gm') { hide(val === 'gm'); delete x.see; return; }
  const s = new Set(Array.isArray(cur) ? cur : []);
  s.has(val) ? s.delete(val) : s.add(val);
  if (s.size) { hide(false); x.see = [...s].sort((a,b) => a.slice(1) - b.slice(1)); if (kind === 'pin') x.vis = false; }
  else { delete x.see; hide(kind !== 'news'); }
};
/* the seats that can see it right now */
N.audSeats = (x, kind) => { const a = N.audOf(x, kind); return a === 'gm' ? [] : a === '*' ? N.seats() : a.filter(s => N.G.P[s]); };
/* "Mara", "Mara and Bryn", "Mara, Bryn and Tor" from seats */
N.namesList = seats => { const names = seats.map(s => N.G.P[s]?.name || 'a former player'); return names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0] || ''; };
N.audLabel = (x, kind) => {
  const a = N.audOf(x, kind);
  if (a === 'gm') return 'Only you';
  if (a === '*') return 'Everyone';
  const names = a.map(s => N.G.P[s]?.name || 'a former player');
  return 'Only ' + (names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0]);
};
/* ---------- the GM's papers: issues grouped by paper name, each paper's issues oldest first ---------- */
N.paperName = i => String(i.paper || '').trim() || 'The paper';
N.papers = () => {
  const by = {};
  for (const i of N.G.news.issues) (by[N.paperName(i)] = by[N.paperName(i)] || {name:N.paperName(i), issues:[]}).issues.push(i);
  const ps = Object.values(by);
  for (const p of ps) p.issues.sort((a, b) => ((+a.no || 0) - (+b.no || 0)) || ((a.t || 0) - (b.t || 0)));
  /* the paper with the newest issue first */
  const newest = p => Math.max(...p.issues.map(i => i.t || 0));
  return ps.sort((a, b) => (newest(b) - newest(a)) || a.name.localeCompare(b.name));
};
N.newsUnseen = role => { const s = N.G.news.seen[role] || []; return N.G.news.issues.filter(i => !s.includes(i.id)); };
N.PINT = {
  here:{name:'You are here',one:'You are here',col:'#ff6b5a',ic:'crosshair'},
  nation:{name:'Nations',col:'#f4c46e',ic:'flag'}, region:{name:'Regions',col:'#e8c9a0',ic:'mapL'}, city:{name:'Cities',one:'City',col:'#ffd27a',ic:'castle'},
  town:{name:'Towns',col:'#efd9a0',ic:'house'}, hood:{name:'Neighborhoods',col:'#d9c3f0',ic:'houses'}, landmark:{name:'Landmarks',col:'#c9bdff',ic:'star'},
  tavern:{name:'Taverns',col:'#f2b25c',ic:'tavern'}, shop:{name:'Shops',col:'#a3d6b4',ic:'bag'}, temple:{name:'Temples',col:'#f4e38d',ic:'religion'},
  danger:{name:'Danger',col:'#ff8a6e',ic:'warn'}, note:{name:'Notes',col:'#cfd8d3',ic:'pen'}, party:{name:'Party',col:'#8c7cff',ic:'banner'},
};

/* one place of a kind: "City", "Town", "You are here" */
N.pinOne = t => t.one || t.name.replace(/s$/, '');
/* Jake: a city pin can be marked Capital (p.cap), which adds a little red star to it on the map */
N.pinCap = p => !!(p && p.cap && p.type === 'city');

/* ---------- the shared game (filled in by sync.js) ---------- */
const SEATCOL = 8;
N.G = {
  me:null, role:'gm',
  P:{gm:{id:'gm', name:'GM', color:'var(--c-gm)'}},
  chars:{}, npcs:[], quick:[], casts:{}, extras:{}, foes:[], recent:[], pics:[], picDirs:[], msgs:[], combat:null, maps:[], wiki:[], cats:null, news:{issues:[], seen:{}}, seen:{}, emoji:[], groups:[], gifKey:'', gmPic:null, mapDirs:[], npcDirs:[], items:[], states:[], rev:{}, known:{}, wlinks:{}, hlocs:{}, rnotes:{}, rnMine:{}, shops:{}, crafts:{}, calDates:{}, calEv:[], cpics:{}, sdrafts:[], dndrafts:[], ndrafts:[], calPub:[], calMine:[], calYear:'', calLabels:{}, ofh:[], fow:{}, fwMine:[],
};
/* ---------- emoji: reactions on messages, and the GM's own pictures (custom emoji, written :name:) ---------- */
N.EMO_QUICK = ['👍','❤️','😂','😮','😢','🔥'];
N.EMO_ALL = ['👍','👎','❤️','😂','🤣','😮','😢','😡','🔥','🎉','👏','🙏','💀','😱','🤔','😏','😎','🥲','😬','🙄','🤯','😴','🤝','✨','⚔️','🛡️','🏹','🗡️','🪓','🍺','🎲','🐉','👑','🕯️','🌙','☀️','💰','🧪','📜','🗺️','✅','❌','❓','❗'];
N.emoById = n => (N.G.emoji || []).find(e => e.n === n);
/* one reaction or emoji as html: a custom one is :name:, anything else is a plain emoji character */
/* an emoji's picture: a still one is kept inline (d is a data URL), an animated one in the picture store (d is "fs:<id>") */
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEAAAAALAAAAAABAAEAAAIBAAA=';
N.emoSrc = x => (x && N.imgUrl(x.d)) || BLANK;
/* an animated one shows still when GIFs and emoji is on Still (Settings > Graphics, js/gfx.js) */
const emoShow = x => { const s = N.show(N.emoSrc(x)); return String(x.d || '').startsWith('fs:') && N.gfxStill ? N.gfxStill(s) : s; };
N.emj = (e, cls='cemo') => { const c = /^:([\w-]+):$/.exec(e || ''); if (!c) return esc(e); const x = N.emoById(c[1]); return x ? `<img class="${cls}" src="${esc(emoShow(x))}" alt=":${esc(x.n)}:" title=":${esc(x.n)}:" draggable="false">` : esc(e); };
/* a row over a long form (wiki entry, news edition, character card): the emoji go into whichever box was typed in last */
/* link: the GM's Insert link button too, for a wiki entry, a character, an NPC or another entry */
N.textTools = (v, link) => `<div class="ttools${link ? ' lk' : ''}"><span>Emoji${link ? ' and links' : ''} go where you were typing.</span><button type="button" class="btn sm ghost" data-a="pop" data-v="fmtg"><b class="aaw">Aa</b>Formatting</button><button type="button" class="btn sm" data-a="pop" data-v="emof">${IC('smile')}Emoji</button>${link && v.role === 'gm' ? `<button type="button" class="btn sm" data-a="pop" data-v="linkf">${IC('link')}Link</button>` : ''}</div>`;
/* does this picture file move? GIF with more than one frame, WebP with an ANIM chunk, PNG with acTL (APNG) */
N.isAnimated = dataUrl => {
  const m = /^data:image\/(gif|webp|png|apng);base64,(.*)$/.exec(dataUrl || ''); if (!m) return false;
  let b; try { b = atob(m[2]); } catch(e){ return false; }
  if (m[1] === 'gif') { let n = 0, i = -1; while ((i = b.indexOf('\x21\xF9\x04', i + 1)) >= 0) if (++n > 1) return true; return false; }
  if (m[1] === 'webp') return b.slice(0, 4) === 'RIFF' && b.indexOf('ANIM') > 0 && b.indexOf('ANIM') < 200;
  const at = b.indexOf('acTL'), dat = b.indexOf('IDAT'); return at > 0 && (dat < 0 || at < dat);
};
/* custom emoji typed into a message, after fmt() */
N.emoText = h => (N.G.emoji || []).length ? h.replace(/:([\w-]{1,32}):/g, (all, n) => N.emoById(n) ? N.emj(all) : all) : h;
/* a message that is nothing but emoji (up to 12, custom :name: ones included) shows big, without a bubble */
N.emojiOnly = t => {
  t = String(t || '').trim(); if (!t || t.length > 200) return false;
  let n = 0;
  const rest = t.replace(/:([\w-]{1,32}):/g, (all, id) => N.emoById(id) ? (n++, ' ') : all).replace(/\s+/g, '');
  if (rest && !/^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator}|[‍️⃣#*0-9])+$/u.test(rest)) return false;
  if (rest && !/\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(rest)) return false;
  n += rest ? (typeof Intl !== 'undefined' && Intl.Segmenter ? [...new Intl.Segmenter().segment(rest)].length : [...rest.matchAll(/\p{Extended_Pictographic}/gu)].length) : 0;
  return n > 0 && n <= 12;
};
N.seatColor = seat => `var(--c-p${((+seat.slice(1) - 1) % SEATCOL) + 1})`;

function blankChar(id, player){
  const P = N.G.P[player] || {name:'Player'};
  return {id, player, name:`${P.name}’s character`, short:P.name, built:false, portrait:null,
    hc:'', trouble:'', aspects:[], race:'', age:'', people:'', invText:'', skills:{}, disc:{}, stunts:[], refresh:3, fp:3,
    stressV:{phys:stressVals(0), ment:stressVals(0)}, stress:{phys:[false,false], ment:[false,false]}, cons:{mild:'',moderate:'',severe:''}, inv:[]};
}
function npcCard(o){
  const str = (o.skills||{}).Strength||0, wil = (o.skills||{}).Will||0, pv = stressVals(str), mv = stressVals(wil);
  return Object.assign({id:uid('n'), name:'', race:'', job:'', age:'', hc:'', trouble:'', aspects:[], skills:{}, disc:{}, magic:'', stunts:[], refresh:3, fp:3, bio:'', notes:'', type:'supporting', portrait:null,
    stressV:{phys:pv, ment:mv}, stress:{phys:pv.map(()=>false), ment:mv.map(()=>false)}, cons:{mild:'',moderate:'',severe:''}, gearAtk:0, gearDef:0, gearRng:0, gearAmmo:0}, o);
}
function freshCombat(){
  return {state:'off', id:null, ch:'table', title:'', bg:N.FIGHTBG, zones:[], tokens:[], turn:0, exchange:1, aspects:[], invited:[], joined:[], pending:null, last:null, acted:false, moved:false, phase:null, lead:null, kind:'fight', teams:[], tn:{}, ord:null};
}
N.freshCombat = freshCombat; N.npcCard = npcCard; N.blankChar = blankChar;
N.G.combat = freshCombat();

/* A reply, revised heal or minigame move can arrive well after its message left the visible chat.
   Build once per history, extend on append, invalidate when sync replaces or removes messages. */
let actionIndex;
N.invalidateActions = () => { actionIndex = null; };
N.actionMessages = () => {
  const ms = N.G.msgs;
  if (!actionIndex || actionIndex.ms !== ms || actionIndex.n > ms.length ||
      (actionIndex.n && actionIndex.last !== ms[actionIndex.n - 1]))
    actionIndex = {ms, n:0, asks:new Map(), accepted:new Map(), replies:new Set(), games:[], heals:[]};
  const a = actionIndex;
  for (; a.n < ms.length; a.n++) {
    const m = ms[a.n], r = m.roll;
    if (m.kind === 'ask' && r) a.asks.set(m.id, m);
    if (m.kind === 'roll' && r) {
      if (r.replyTo) a.accepted.set(r.replyTo, m.id);
      if (r.due) a.replies.add(m);
      if (r.heal) a.heals.push(m);
    }
    if (m.kind === 'game' && m.mg && !m.mg.over) a.games.push(m);
    a.last = m;
  }
  return a;
};

/* scenes live in the chat as "scene" messages; the newest one in a chat is its scene */
let _scV = null, _scC = {};
Object.defineProperty(N.G, 'scenes', {get(){
  const ms = N.G.msgs, key = ms.length + ':' + (ms.length ? ms[ms.length-1].id : '');
  if (key !== _scV) { _scC = {}; _scV = key; for (const m of ms) if (m.kind === 'scene') _scC[m.ch] = m.scene ? Object.assign({msg:m.id}, m.scene) : null; }
  return _scC;
}});
N.invalidateScenes = () => { _scV = null; };
/* the party banner is a "party" pin on one of the maps */
Object.defineProperty(N.G, 'party', {get(){
  for (const m of N.G.maps) { const p = (m.pins||[]).find(x => x.type === 'party'); if (p && (N.G.role === 'gm' || m.vis !== false)) return {map:m.id, rx:p.rx, ry:p.ry, pin:p}; }
  return {map:null};
}});

/* ---------- where a scene is: country > city > neighborhood, each one a place pinned on a map ----------
   A place opens the next map down: the GM can pick it on the pin (p.to, '-' = none), else a map with the same name opens */
const placeName = s => (s || '').toLowerCase().replace(/\(.*?\)/g, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/^the /, '');
N.pinAutoTo = (m, p) => {
  const a = placeName(p.label); if (!a) return null;
  const has = (x, y) => ` ${x} `.includes(` ${y} `);
  let best = null, bl = 0;
  for (const x of N.G.maps) { if (x.id === m.id) continue; const b = placeName(x.name); if (!b) continue;
    const sc = a === b ? 999 : (has(a, b) || has(b, a)) ? Math.min(a.length, b.length) : 0;
    if (sc > bl) { best = x.id; bl = sc; } }
  return best;
};
/* the wiki article a place opens (p.wiki), if this viewer can read it (a player's G.wiki only holds what they may read) */
N.pinWiki = (p, gm) => (p && p.wiki && N.G.wiki.find(e => e.id === p.wiki && (gm || !e.gm))) || null;
N.pinTo = (m, p) => { if (!m || !p) return null; if (p.to === '-') return null; if (p.to && N.G.maps.some(x => x.id === p.to)) return p.to; return N.pinAutoTo(m, p); };
N.LOCK = ['c', 't', 'n'];
N.LOCNAME = {c:'Country', t:'City or town', n:'Neighborhood'};
const locPins = m => m ? m.pins.filter(p => p.type !== 'party').map(p => ({m:m.id, p:p.id, l:p.label, rx:p.rx, ry:p.ry, to:N.pinTo(m, p)})).sort((a, b) => a.l.localeCompare(b.l)) : [];
/* the places the GM can pick at each step: countries are the Nation pins, then the pins on the map the step above opens */
N.locOpts = (k, sel) => {
  const g = N.G, at = key => { const [mi, pi] = (key || '').split('|'), m = g.maps.find(x => x.id === mi), p = m && m.pins.find(x => x.id === pi); return p ? {m, p} : null; };
  if (k === 'c') return g.maps.flatMap(m => locPins(m).filter(o => m.pins.find(p => p.id === o.p).type === 'nation'));
  const up = at(sel[k === 't' ? 'c' : 't']); if (!up) return [];
  const m = g.maps.find(x => x.id === N.pinTo(up.m, up.p)); if (k === 'n' || !m) return locPins(m);
  /* Jake: a country can be cut into regions (Nation > Region > City), so its cities sit one map further down: the city step
     lists the country map's own places plus the places on each Region pin's map */
  const out = locPins(m), seen = new Set(out.map(N.locKey));
  for (const p of m.pins.filter(x => x.type === 'region')) { const rm = g.maps.find(x => x.id === N.pinTo(m, p)); if (rm && rm.id !== m.id) for (const o of locPins(rm)) if (!seen.has(N.locKey(o))) { seen.add(N.locKey(o)); out.push(o); } }
  return out.sort((a, b) => a.l.localeCompare(b.l));
};
N.locKey = o => o ? o.m + '|' + o.p : '';
/* picked keys -> what the scene keeps: each step's map, spot and name, and the map it opens (players may not have the pins) */
N.locBuild = sel => {
  const out = {};
  for (const k of N.LOCK) { const o = N.locOpts(k, sel).find(x => N.locKey(x) === sel[k]); if (!o) break; out[k] = o; }
  /* the 3D map's fog of war (js/map3d.js): s, a spot off the road where the party banner stood; by, how they came here
     from the last place (road, the default, sea, land or tp) */
  if (sel.s && sel.s.m) out.s = {m:sel.s.m, rx:sel.s.rx, ry:sel.s.ry, l:sel.s.l || 'Off the road'};
  if (sel.by && sel.by !== 'road') out.by = sel.by;
  return out.c ? N.locFull(out) : out.s ? out : null;
};
/* Jake: regions are an optional step. When the city sits on a Region's map (Port Naris on the Commonhold), the country's map
   also gets a beacon, on the Region pin, so the way down never skips a map. Kept as loc.r (players may not have the pins);
   older scenes without it work it out from the maps this viewer has */
N.LOCB = ['c', 'r', 't', 'n'];
N.locFull = loc => {
  if (!loc || loc.r || !loc.c || !loc.t || !loc.c.to || loc.t.m === loc.c.to) return loc;
  const cm = N.G.maps.find(x => x.id === loc.c.to), rp = cm && (cm.pins || []).find(p => p.type === 'region' && N.pinTo(cm, p) === loc.t.m);
  return rp ? {...loc, r:{m:cm.id, p:rp.id, l:rp.label, rx:rp.rx, ry:rp.ry, to:loc.t.m}} : loc;
};
/* a place by name (the GM's {{Little Eundir, Prince City}} in a narrator line): every pin with that name that sits in a
   country > city > neighborhood chain, narrowed by the place after the comma (the city or country it is in) */
N.placeFind = (name, inside) => {
  const g = N.G, low = x => (x || '').trim().toLowerCase(), want = low(name), up = low(inside);
  const parent = mid => { for (const m of g.maps) for (const p of m.pins || []) if (p.type !== 'party' && N.pinTo(m, p) === mid) return {m, p}; return null; };
  const seen = new Map();
  for (const m of g.maps) for (const p of m.pins || []) {
    if (p.type === 'party' || low(p.label) !== want) continue;
    let chain = [{m, p}];
    while (chain[0].p.type !== 'nation' && chain.length < 5) { const a = parent(chain[0].m.id); if (!a || chain.some(x => x.p === a.p)) break; chain.unshift(a); }
    /* a Region pin between the country and the city (Port Naris on the Commonhold's map) is not a step of its own */
    chain = chain.filter((x, i) => i === 0 || i === chain.length - 1 || x.p.type !== 'region');
    if (chain[0].p.type !== 'nation' || chain.length > 3) continue;
    const sel = {c:'', t:'', n:''}; chain.forEach((x, i) => { sel[N.LOCK[i]] = x.m.id + '|' + x.p.id; });
    const loc = N.locBuild(sel); if (!loc || !loc[N.LOCK[chain.length - 1]]) continue;
    if (up && !N.LOCK.some(k => loc[k] && k !== N.LOCK[chain.length - 1] && low(loc[k].l) === up)) continue;
    seen.set(N.LOCK.map(k => N.locKey(loc[k])).join('/'), loc);
  }
  return [...seen.values()];
};
/* the character card behind a roleplay line, if this player may open it on the Character tab: their own, or one whose name the GM revealed */
N.msgCard = (m, role) => {
  const g = N.G; if (!m || m.kind !== 'rp') return null;
  /* Jake: the GM opens any card behind a line on the Cast tab: the player's character, or the NPC (or PC) the GM spoke as */
  if (role === 'gm') {
    if (m.by !== 'gm') { const c = N.charOf(m.by); return c && c.built ? c.id : null; }
    if (!m.as || m.as === 'Narrator') return null; const n = m.as.trim().toLowerCase(), same = x => x.name && (x.name.trim().toLowerCase() === n || (x.short || '').trim().toLowerCase() === n);
    const npc = (g.npcs || []).find(same); if (npc) return npc.id;
    const pc = Object.values(g.chars || {}).find(x => x.built && same(x)); return pc ? pc.id : null;
  }
  if (m.by === 'gm') { if (!m.as || m.as === 'Narrator') return null; const n = m.as.trim().toLowerCase();
    const k = Object.values(g.known || {}).find(x => x.name && [x.name, x.short, ...(x.aka || [])].some(y => (y || '').trim().toLowerCase() === n)); return k ? k.id : null; }
  const c = N.charOf(m.by); if (!c) return null;
  if (m.by === role || N.charOf(role)?.id === c.id) return c.built ? c.id : null;
  return g.known?.[c.id]?.name ? c.id : null;
};
N.locKeys = loc => ({c:N.locKey(loc?.c), t:N.locKey(loc?.t), n:N.locKey(loc?.n), ...(loc?.s ? {s:{...loc.s}} : {}), ...(loc?.by ? {by:loc.by} : {})});
N.LOCBY = [['road', 'Road'], ['sea', 'Sea'], ['land', 'Overland'], ['tp', 'Teleport']];
N.locText = loc => loc ? [loc.s?.l, ...N.LOCK.map(k => loc[k]?.l).reverse()].filter(Boolean).join(', ') : '';
/* where you are: a player sees the newest shared location of a scene in their chats; the GM sees the open chat's (shared or not) */
N.myLoc = (role, ch) => N.locFull(myLoc0(role, ch));
const myLoc0 = (role, ch) => {
  const g = N.G, sc = g.scenes;
  if (role === 'gm') { const c = !ch || ch === 'gm' ? 'table' : ch, s = sc[c]; return s ? s.loc || g.hlocs[s.msg] || null : null; }
  let best = null, bt = -1;
  for (const c of N.channelsFor(role)) { const s = sc[c]; if (!s || !s.loc) continue; const m = g.msgs.find(x => x.id === s.msg), t = m ? m.t : 0; if (t > bt) { bt = t; best = s.loc; } }
  return best;
};

/* free invokes on a scene aspect are spent by the rolls that used them. An aspect keeps its key (k) when the scene is edited,
   so its spent invokes stay spent; older aspects without one are known by their place in the list */
N.sceneRef = (sc, i) => `scene:${sc.msg}:${sc.aspects[i]?.k ?? i}`;
N.sceneFreeLeft = (sc, i, testId) => {
  const a = sc.aspects[i]; if (!a || !a.free) return 0;
  const ref = N.sceneRef(sc, i);
  let used = 0; for (const m of N.G.msgs) if (m.kind === 'roll' && (!m.tf || m.tf === testId)) for (const iv of (m.roll.invokes||[])) if (iv.ref === ref) used++;
  return Math.max(0, a.free - used);
};

/* ---------- people and chats ---------- */
N.seats = () => Object.keys(N.G.P).filter(k => k !== 'gm').sort((a,b) => a.slice(1) - b.slice(1));
N.gmName = () => N.G.P.gm.name;
/* ---------- group chats: the GM puts several players in one chat (groups/<id>, chat id "grp-<id>") ---------- */
N.grpOf = ch => /^grp-/.test(ch || '') ? (N.G.groups || []).find(x => x.id === ch.slice(4)) || null : null;
/* a party is a group chat marked party: its players see only each other's characters, and its chat stands in for Everyone */
N.partyOf = seat => (N.G.groups || []).find(x => x.party && (x.seats || []).includes(seat)) || null;
/* where table-wide notes about a player's character go: their party's chat, or Everyone */
N.homeCh = seat => { const pt = N.partyOf(seat); return pt ? 'grp-' + pt.id : 'table'; };
N.grpsFor = role => (N.G.groups || []).filter(x => role === 'gm' || (x.seats || []).includes(role)).sort((a, b) => (a.t || 0) - (b.t || 0));
/* "Mia and Theo", "Jack, Mia and Theo" */
N.namesOf = (seats, skip) => { const ns = seats.filter(s => s !== skip).map(s => N.G.P[s]?.name || 'a former player'); return ns.length > 1 ? ns.slice(0, -1).join(', ') + ' and ' + ns[ns.length - 1] : ns[0] || 'nobody yet'; };
const andList = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0];
const grpSub = (ss, role) => { const nm = x => N.G.P[x]?.name || 'a former player';
  return role === 'gm' ? `Only ${andList(['you', ...ss.map(nm)])} see this` : `Only ${andList(['you', ...ss.filter(x => x !== role).map(nm), 'the GM'])} see this`; };
N.chName = (id, role) => {
  if (id === 'table') return 'Everyone';
  if (id === 'gm') return 'GM notes';
  if (id.startsWith('grp-')) return N.grpOf(id)?.name || 'Group chat';
  const pr = id.slice(3);
  return role === 'gm' ? (N.G.P[pr]?.name || 'A former player') : `${N.gmName()} · GM`;
};
N.chSub = (id, role) => id.startsWith('grp-') ? N.grpOf(id)?.left ? 'You’re no longer in it' : grpSub(N.grpOf(id)?.seats || [], role) + (N.grpOf(id)?.meta ? ', Meta only' : '') : id === 'table' ? 'Everyone at the table, Meta only' : id === 'gm' ? 'Only you see this. Secret rolls land here.' : role === 'gm' ? `Only you and ${N.G.P[id.slice(3)]?.name || 'them'} see this` : 'Only you and the GM see this';
/* A player has a private chat with the GM only once the GM opens one (new players start with just Everyone).
   A closed one keeps its messages; shut = true also lists closed ones that have messages (export, wipe). */
N.dmOn = s => N.G.P[s]?.dm !== false;
N.channelsFor = (role, shut) => {
  const grs = N.grpsFor(role), pts = grs.filter(x => x.party || x.was).map(x => 'grp-' + x.id), gs = grs.filter(x => !x.party && !x.was).map(x => 'grp-' + x.id);
  const dmOk = s => N.dmOn(s) || (shut && N.G.msgs.some(m => m.ch === 'dm-' + s));
  if (role === 'gm') return ['table', ...pts, ...N.seats().filter(dmOk).map(s => 'dm-' + s), ...gs, 'gm'];
  /* Everyone is the Meta chat: every player has it on every character, party or not */
  return ['table', ...pts, ...(N.dmOn(role) ? ['dm-' + role] : []), ...gs];
};
/* Everyone is table talk only: no speaking in character and no fights there. The GM can make a group chat or party Meta only too */
N.metaOnly = ch => ch === 'table' || !!N.grpOf(ch)?.meta;
/* Jake: the GM screen's "Working in" row lists only chats where roleplay happens (group chats, parties and private chats that aren't Meta only), then GM notes */
N.gmWorkChans = () => N.channelsFor('gm').filter(c => c === 'gm' || !N.metaOnly(c));
/* a party or group chat the GM paused: players read it but can't send (Jake) */
N.chPaused = ch => { const gr = N.grpOf(ch); return !!(gr && gr.paused); };
/* Jake (2026-11-19): the GM archives a paused roleplay group chat. Nothing is deleted: it only leaves the chat list
   and waits under "Archived chats" at the bottom of it, for the GM and its players, until the GM brings it back.
   Parties and Meta-only group chats can't be archived. */
N.canArchive = ch => { const gr = N.grpOf(ch); return !!(gr && !gr.party && !gr.meta); };
N.chArchived = ch => { const gr = N.grpOf(ch); return !!(gr && gr.archived && !gr.party && !gr.meta); };
/* Jake's calendar (Calendar_Seasons_Weather): the week's days and the months with their lengths, for the GM's Next day line */
N.WEEKDAYS = ['First Market', 'Second Market', 'Third Market', 'Fourth Market', 'Freeday', 'Restday', 'Readyday'];
N.MONTHS = [['First Rain', 30], ['Seed Sow', 29], ['Sun’s Show', 30], ['First Heat', 31], ['High Shine', 31], ['Last Heat', 31],
  ['First Fall', 30], ['Harvest Hour', 29], ['Sun’s Leave', 30], ['First Frost', 31], ['Hearth Fire', 31], ['Last Frost', 31]];
N.ordinal = n => { const t = n % 100, e = n % 10; return n + (t > 10 && t < 14 ? 'th' : e === 1 ? 'st' : e === 2 ? 'nd' : e === 3 ? 'rd' : 'th'); };
/* d: {w, d, m, y} (indexes into the lists, the date, the year as typed) or {u:true}. "Freeday, 3rd of Seed Sow, 1204" */
N.dayLine = d => d.u ? 'Date unknown' : `${N.WEEKDAYS[d.w]}, ${N.ordinal(d.d)} of ${N.MONTHS[d.m][0]}${String(d.y || '').trim() ? ', ' + String(d.y).trim() : ''}`;
/* the day after d, by Jake's month lengths; a year that is a plain number goes up after Last Frost */
N.dayAfter = d => { if (!d || d.u) return null; let {w, d:n, m, y} = d; w = (w + 1) % 7; n++;
  if (n > N.MONTHS[m][1]) { n = 1; m++; if (m > 11) { m = 0; const t = String(y || '').trim(); if (/^\d+$/.test(t)) y = String(+t + 1); } }
  return {w, d:n, m, y:y || ''}; };
/* ---------- Calendar (World > Calendar, Jake) ----------
   G.calDates = {<chat>: {w, d, m, y, t}}: "today" in a party or group chat, set by the GM on the calendar or by Next day.
   G.calEv (GM) = [{id, title, note, m, d, y, gm?, see?}]: y '' means every year; who sees it works like a wiki entry
   (gm:true only the GM, see:[seats] those players). Players get G.calPub (everyone's) and G.calMine (picked for them). */
N.SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
N.WD_SHORT = ['1st Mkt', '2nd Mkt', '3rd Mkt', '4th Mkt', 'Free', 'Rest', 'Ready'];
/* the day of the year, from 0 (1st of First Rain). The year has 364 days, exactly 52 weeks, so a date falls on the same day of the week every year */
N.yday = (m, d) => { let n = 0; for (let i = 0; i < m; i++) n += N.MONTHS[i][1]; return n + d - 1; };
/* the newest dated day known in a chat: the calendar's own date or the last Next day line there, whichever came later */
N.calDayOf = ch => { const g = N.G, a = (g.calDates || {})[ch] || null;
  let b = null; for (let i = g.msgs.length - 1; i >= 0; i--) { const m = g.msgs[i]; if (m.ch === ch && m.day) { b = {...m.day, t:m.t}; break; } }
  const x = !a ? b : !b ? a : (b.t || 0) > (a.t || 0) ? b : a;
  /* a day posted without a year takes the calendar's year (G.calYear, set by the GM) */
  return x && !x.u && N.MONTHS[x.m] ? (String(x.y || '').trim() || !N.G.calYear ? x : {...x, y:N.G.calYear}) : null; };
/* a new scene's When starts as the day of the last Next day (or calendar date) in that chat, else the newest one anywhere (Jake) */
N.sceneDay = ch => { const g = N.G, here = (g.calDates || {})[ch] || g.msgs.some(m => m.ch === ch && m.day);
  /* a chat whose last day is "Date unknown" stays empty instead of borrowing another chat's date */
  const x = here ? N.calDayOf(ch) : N.calAnchor(); return x ? N.dayLine(x) : ''; };
/* which day of the week dates fall on: taken from any known date (the newest), else the year starts on First Market */
N.calAnchor = () => { let best = null; const chs = new Set([...Object.keys(N.G.calDates || {}), ...N.G.msgs.filter(m => m.day).map(m => m.ch)]);
  for (const ch of chs) { const x = N.calDayOf(ch); if (x && (!best || (x.t || 0) > (best.t || 0))) best = x; } return best; };
N.calWd = (m, d, a = N.calAnchor()) => { const off = a ? a.w - N.yday(a.m, a.d) : 0; return (((off + N.yday(m, d)) % 7) + 7) % 7; };
/* the chat whose "today" a player's calendar shows: their party, else a roleplay group chat they are in that has a date */
N.calChFor = seat => { const pt = N.partyOf(seat); if (pt) return 'grp-' + pt.id;
  const gs = (N.G.groups || []).filter(x => (x.seats || []).includes(seat) && !x.meta).map(x => 'grp-' + x.id);
  return gs.find(c => N.calDayOf(c)) || gs[0] || null; };
/* the chats the GM can set a date for: parties and group chats where people roleplay */
N.calChats = () => N.channelsFor('gm').filter(c => c.startsWith('grp-') && !N.metaOnly(c));
/* the events one person sees: the GM all of them, a player (or the GM previewing as one) theirs */
N.calEvents = seat => { const g = N.G;
  if (g.role === 'gm') return seat ? (g.calEv || []).filter(e => N.audSeats(e, 'wiki').includes(seat)) : (g.calEv || []);
  return [...(g.calPub || []), ...(g.calMine || [])]; };
/* Jake's 8 colours for events; the GM can write a label for each (G.calLabels = {red:'Holidays', ...}) */
N.CAL_COLORS = [['red', 'Red', '#e5484d'], ['blue', 'Blue', '#3e8ef7'], ['green', 'Green', '#30a46c'], ['yellow', 'Yellow', '#e9b400'],
  ['purple', 'Purple', '#8e4ec6'], ['cyan', 'Cyan', '#05a2c2'], ['orange', 'Orange', '#f76b15'], ['pink', 'Pink', '#f78fc4']];
N.calColor = k => (N.CAL_COLORS.find(c => c[0] === k) || [])[2] || '';
N.calColorName = k => { const c = N.CAL_COLORS.find(x => x[0] === k); return c ? ((N.G.calLabels || {})[k] || '').trim() || c[1] : ''; };
/* days are counted on one line across years: year * 364 + day of the year. A year that isn't a number counts as 0 */
N.calYnum = y => parseInt(String(y || '').trim(), 10) || 0;
N.calAbs = (y, m, d) => N.calYnum(y) * 364 + N.yday(m, d);
N.calFromAbs = a => { const y = Math.floor(a / 364); let r = a - y * 364, m = 0; while (m < 11 && r >= N.MONTHS[m][1]) { r -= N.MONTHS[m][1]; m++; } return {y, m, d:r + 1}; };
/* how an event repeats: {k:'none'|'day'|'week'|'month'|'year', n:every n}. Events from before repeats: a year means once, no year every year */
N.CAL_REP = [['none', 'Never'], ['day', 'Days'], ['week', 'Weeks'], ['month', 'Months'], ['year', 'Years']];
N.calRep = e => e.rep && e.rep.k ? {k:e.rep.k, n:Math.max(1, +e.rep.n || 1), by:e.rep.by === 'nth' ? 'nth' : 'date'} : {k:String(e.y || '').trim() ? 'none' : 'year', n:1, by:'date'};
/* Jake: a monthly or yearly event can fall on the same date, or on the nth weekday of the month ("3rd Readyday"); a start in the
   last week of its month means the last such weekday (5 = last) */
N.calNth = (m, d) => d + 7 > N.MONTHS[m][1] ? 5 : Math.ceil(d / 7);
N.calNthText = (m, d, anchor) => `${N.calNth(m, d) === 5 ? 'last' : N.ordinal(N.calNth(m, d))} ${N.WEEKDAYS[N.calWd(m, d, anchor)]}`;
/* Both days share one weekday offset. It cancels out when comparing them. */
const nthHit = (e, at) => N.yday(at.m, at.d) % 7 === N.yday(e.m, e.d) % 7 && (N.calNth(e.m, e.d) === 5 ? at.d + 7 > N.MONTHS[at.m][1] : Math.ceil(at.d / 7) === N.calNth(e.m, e.d));
N.calLen = e => Math.min(60, Math.max(1, +e.n || 1));
/* does an occurrence of e begin on day z (an absolute day) */
const calStarts = (e, z) => {
  const r = N.calRep(e), S = N.calAbs(e.y, e.m, e.d), at = N.calFromAbs(z), mod = (a, b) => ((a % b) + b) % b;
  if (r.k === 'year' && !String(e.y || '').trim()) return at.m === e.m && at.d === e.d;
  if (z < S) return false;
  if (r.k === 'none') return z === S;
  if (r.k === 'day') return mod(z - S, r.n) === 0;
  if (r.k === 'week') return mod(z - S, 7 * r.n) === 0;
  const ys = N.calYnum(e.y);
  if (r.k === 'month') return mod((at.y * 12 + at.m) - (ys * 12 + e.m), r.n) === 0 && (r.by === 'nth' ? nthHit(e, at) : at.d === Math.min(e.d, N.MONTHS[at.m][1]));
  return at.m === e.m && (r.by === 'nth' ? nthHit(e, at) : at.d === e.d) && mod(at.y - ys, r.n) === 0;
};
/* is e on that day: 0 if not, else which of its days it is (1 = the first) */
N.calOn = (e, m, d, y) => { const Z = N.calAbs(y, m, d); for (let k = 0; k < N.calLen(e); k++) if (calStarts(e, Z - k)) return k + 1; return 0; };
/* "Every 2 weeks", "Every year", '' for a one-off */
N.calRepText = (e, anchor) => { const r = N.calRep(e); if (r.k === 'none') return ''; const u = r.k, t = r.n > 1 ? `Every ${r.n} ${u}s` : `Every ${u}`;
  return r.k === 'month' || r.k === 'year' ? `${t} on the ${r.by === 'nth' ? N.calNthText(e.m, e.d, anchor) + (r.k === 'year' ? ' of ' + N.MONTHS[e.m][0] : '') : N.ordinal(e.d) + (r.k === 'year' ? ' of ' + N.MONTHS[e.m][0] : '')}` : t; };
/* event notes: a blank line starts a new paragraph, lines starting with - or * or • are bullet points, other line breaks stay */
N.calNote = s => String(s || '').replace(/\r/g, '').split(/\n\s*\n/).map(x => x.trim()).filter(Boolean).map(par => {
  const out = []; let ul = null;
  for (const ln of par.split('\n')) { const b = /^\s*(?:[-*•])\s+(.*)$/.exec(ln), h = t => N.emoText(N.marks(N.esc(t)));
    if (b) { if (!ul) out.push(ul = []); ul.push(h(b[1])); } else { ul = null; out.push(h(ln)); } }
  return out.map((x, i) => Array.isArray(x) ? `<ul>${x.map(t => `<li>${t}</li>`).join('')}</ul>` : `<p>${x}</p>`).join('').replace(/<\/p><p>/g, '<br>'); }).join('');
N.NEXT_DAY_META = 'GM will now refresh Fate points and Gold, and will run Strength checks on Consequences.';
/* in a Meta-only chat a person shows by their own name, not "Jack · Brann" */
N.metaName = by => N.metaPerson(by).name;
/* the same person on another of their characters counts as "you" in Everyone */
N.sameUser = (a, b) => a === b || (a !== 'gm' && b !== 'gm' && !!N.G.P[a]?.uid && N.G.P[a]?.uid === N.G.P[b]?.uid);
N.unread = (role, ch) => { const s = (N.G.seen[role] || {})[ch] || 0; let n = 0; for (const m of N.G.msgs) if (m.ch === ch && m.by !== role && m.t > s && !(m.kind === 'scene' && m.quiet)) n++; return n; };

/* the characters of the people seated now, in seat order */
N.pcs = () => N.seats().map(s => N.G.chars[N.G.P[s].char]).filter(Boolean);
/* names the GM can speak as: NPC cards first, then quick voices without a card */
/* the NPCs the GM said are in a chat's scene (GM only, kept in gm/misc): Speak as lists them first. null = no list for that chat */
N.castOf = ch => { const c = N.G.casts && N.G.casts[ch]; return Array.isArray(c) && c.length ? c : null; };
/* Speak as for a chat: the scene's NPCs, the NPCs on the board of a fight in that chat, and whoever is picked now.
   rest: everyone else (null when the chat has no scene list, so every voice is shown as before) */
/* one-off NPCs: made in the scene sheet for one chat's scene only, never a card; gone when that scene ends. {ch:[{id,name,skills}]} in gm/misc */
N.extrasOf = ch => { const x = N.G.extras && N.G.extras[ch]; return Array.isArray(x) ? x : []; };
N.extraByName = (ch, name) => N.extrasOf(ch).find(x => x.name === name) || null;
/* Speak as for a chat lists only who is in its scene: the NPCs the GM picked, its one-off NPCs, the NPCs on the board of a fight
   in that chat, and whoever is picked now. None picked lists none of them. rest: every other NPC, one tap away */
N.voicesFor = (ch, cur) => {
  const all = N.voices(), cast = N.castOf(ch) || [], once = N.extrasOf(ch).map(x => x.name);
  const cb = N.G.combat, fight = cb && cb.state === 'live' && N.fightCh() === ch ? cb.tokens.filter(t => t.kind === 'npc' && !t.out).map(t => t.name.replace(/ \d+$/, '')) : [];
  const here = [...new Set([...all.filter(n => cast.includes(n) || fight.includes(n) || n === cur), ...once])];
  return {here, rest:all.filter(n => !here.includes(n))};
};
/* the player characters in a chat: a player's own chat has theirs, a group chat or party its players', Everyone and GM notes every one */
N.chPcs = ch => (ch === 'gm' ? N.pcs() : N.pcsIn(ch)).filter(c => c.built);
/* who is in a chat's scene: its player characters, plus (while a scene is up) the NPC cards the GM picked for it and its one-off NPCs.
   With no scene up, only the player characters */
N.sceneFolk = ch => {
  const g = N.G, up = !!g.scenes[ch], cast = up ? N.castOf(ch) || [] : [];
  return {pcs:N.chPcs(ch), npcs:g.npcs.filter(n => cast.includes(n.name)), once:up ? N.extrasOf(ch) : []};
};
/* Jake's sidekicks: an NPC card with side:true and lead 'pc:<id>' or 'npc:<id>' joins every scene its leader is in.
   withSidekicks(ch, cast, from): the cast plus the sidekicks of its NPCs (only those named in from, when given) and, with ch,
   of that chat's player characters. Sidekicks of sidekicks come along too. Returns a new list of NPC names */
N.sidekicksOf = key => N.G.npcs.filter(n => n.side && n.lead === key && n.name.trim());
N.leadName = key => { const [k, id] = String(key || '').split(':'); const o = k === 'pc' ? N.G.chars[id] : k === 'npc' ? N.G.npcs.find(n => n.id === id) : null; return o ? (k === 'pc' ? o.short || o.name : o.name) : ''; };
N.withSidekicks = (ch, cast, from) => {
  const out = [...(cast || [])], todo = from ? [...from] : [...out];
  const add = n => { if (!out.includes(n.name)) { out.push(n.name); todo.push(n.name); } };
  if (ch) N.chPcs(ch).forEach(c => N.sidekicksOf('pc:' + c.id).forEach(add));
  while (todo.length) { const nm = todo.shift(), n = N.G.npcs.find(x => x.name === nm); if (n) N.sidekicksOf('npc:' + n.id).forEach(add); }
  return out;
};
N.voices = () => { const names = N.G.npcs.map(n => n.name.trim()).filter(Boolean); return [...new Set([...names, ...N.G.quick.filter(Boolean)])]; };
N.jobsOf = x => String((x && x.job) || '').split(/\s*·\s*/).map(t => t.trim()).filter(Boolean);
N.npcSub = n => n ? [n.race, n.job].filter(Boolean).join(' · ') : 'Quick voice';

/* who can roll / be shown */
N.charOf = role => role === 'gm' ? null : N.G.chars[N.G.P[role]?.char];
N.av = (o, s, extra='') => {
  /* o: {name, portrait|face, color} */
  const face = o.face || N.faceUrl(o.portrait);
  const style = `${s ? `--s:${s}px;` : ''}--c:${o.color || 'var(--accent)'}`;
  return `<span class="av ${extra}" style="${style}">${face ? `<img src="${esc(N.show(face))}" alt="" loading="lazy" draggable="false" style="${N.frameCss(o.portrait)}">` : esc(((o.short||o.name||'?').trim()[0]||'?'))}</span>`;
};
N.narrAv = s => `<span class="av narrav" style="--s:${s||32}px">${STAR}</span>`;
N.npcByName = name => N.G.npcs.find(x => x.name === name);
/* Jake (2026-11-19): an NPC card can hold other pictures (n.pics) besides its portrait. When the GM puts the NPC in a
   scene they pick which one is theirs there (G.cpics[chat][name], GM-only data); what they say in that chat, their rolls
   and their fight token use it. Messages carry the picture they were sent with (m.pt), so older lines keep theirs. */
N.npcPics = n => n ? [...new Set([n.portrait, ...(n.pics || [])].filter(Boolean))] : [];
N.npcFace = (name, ch) => { const n = N.npcByName(name); if (!n) return null; const c = ch === 'gm' ? 'table' : ch, pk = N.G.cpics && N.G.cpics[c] && N.G.cpics[c][name];
  return pk && N.npcPics(n).includes(pk) ? pk : n.portrait || null; };
N.speakerObj = (m) => {
  const G = N.G;
  if (m.by === 'gm') {
    if (m.as === 'Narrator' || !m.as) return {name:'Narrator', narr:true, color:'var(--c-gm)'};
    const n = N.npcByName(m.as);
    return {name:m.as, portrait:m.pt || n?.portrait, color:'var(--c-npc)', npc:true};
  }
  const p = G.P[m.by], c = p && G.chars[p.char];
  /* m.pt: the other picture the player picked to speak with (or the GM set on the line later) */
  return {name:m.as || p?.name || 'A former player', portrait:m.pt || (c?.built ? c.portrait : null), color:p?.color || 'var(--ink-3)'};
};
/* a person out of character: their own Meta picture, else their character's portrait.
   A player's Meta picture rides on their card (mpic), the GM's on game/meta (gmPic), so no new security rules are needed */
N.personObj = by => {
  const G = N.G, p = G.P[by];
  if (by === 'gm') return {name:N.gmName(), portrait:G.gmPic || null, color:'var(--c-gm)'};
  if (!p) return {name:'A former player', color:'var(--ink-3)'};
  const c = G.chars[p.char]; return {name:p.name, portrait:c?.mpic || (c?.built ? c.portrait : null), color:p.color};
};
/* in Everyone (Meta only) a person is just themselves: their own name and their Meta picture, never their character's
   name or portrait, so players whose characters haven't met learn nothing from it. No Meta picture = their initial */
N.metaPerson = by => {
  if (by === 'gm') return N.personObj('gm');
  const p = N.G.P[by]; if (!p) return {name:'A former player', color:'var(--ink-3)'};
  const c = N.G.chars[p.char]; return {name:p.who || (p.multi ? 'Player' : p.name), portrait:c?.mpic || null, color:p.color};
};
/* who wrote a message, as that chat shows them. Older Everyone messages said in character still show as the person */
N.msgPerson = m => N.metaOnly(m.ch) ? N.metaPerson(m.by) : N.personObj(m.by);
/* Everyone (Jake): an old roll there shows the player's own name, never their character's */
N.metaRoll = m => m && m.kind === 'roll' && m.by !== 'gm' && N.metaOnly(m.ch) && m.roll.who !== N.metaName(m.by) ? {...m, roll:{...m.roll, who:N.metaName(m.by)}} : m;
N.metaRp = m => m.kind === 'rp' && m.by !== 'gm' && N.metaOnly(m.ch);
N.metaPic = role => role === 'gm' ? N.G.gmPic || null : N.charOf(role)?.mpic || null;

/* a player card's aspects: older cards kept a high concept and trouble, newer ones just Aspect 1, 2, 3 */
N.pcAspects = c => [c.hc, c.trouble, ...(c.aspects || [])].filter(Boolean);
/* ---------- sheet reveals: the GM shows single parts of a PC's or NPC's card to chosen players ----------
   G.rev = {cardId: {seat: [part keys]}} (GM only, gm/misc unit rev2). Each player gets just what was revealed to them,
   in their own only/<seat> as unit r:<cardId> (N.revealed), read back into G.known. A player sees a character only once
   its name is revealed. Keys: name, pic, race, nat (nationality), age, a:<n> aspect n, sk:<skill> (also +0 skills), st:<stunt name>,
   cn:<slot> one consequence, g:<gear key> one rating, it:<item name> one inventory item, bio, people.
   PCs and NPCs reach players in the same shape, so their cards look alike.
   How the player's character knows them is set by the GM too, as one more key: met:met (Met) or met:heard (Heard of). */
N.GEARK = [['gearAtk','Melee weapon','sword'],['gearRng','Ranged weapon','target'],['gearAmmo','Ranged ammo','arrowR'],['gearDef','Armor','shieldU']];
/* ---------- the GM's item catalog: the weapons, armor and magical things that exist in the world ----------
   G.items = [{id, name, kind, ic, d, gm, gearAtk, gearRng, gearAmmo, gearDef}] (GM only, its own doc gm/items, one unit per item).
   d is what it does (copied into an inventory when the GM gives it), gm is the GM's own notes (never copied).
   The ratings match the ones on a card (N.GEARK); giving the item can set them on the card too. */
/* item kinds, in the order the catalog lists them. Ids are kept forever (old items keep theirs): potion was "Potions and food" */
N.ITEMK = [['weapon','Weapons','sword'],['armor','Armor','shieldU'],['clothing','Clothing','boots'],['magic','Magical','magic'],['potion','Potions','potion'],
  ['ingredient','Potion ingredients','forage'],['craft','Crafting ingredients','gear'],['food','Food & drink','drink'],['book','Books','spellbook'],['trinket','Trinkets','coins'],['illicit','Illicit goods','mask'],['gear','Gear and tools','bag'],['other','Other','items']];
N.ITEM_IC = ['bag','sword','target','arrowR','shieldU','helm','boots','knuckles','magic','sparkle','spellbook','potion','drink','scroll','coins','skull','gear','mask','forage','items'];
/* Jake: words that keep their capital in a <<Name>> narrator line: races, nations, places on the maps, wiki titles, NPC and
   character names, and any word the wiki writes with a capital in the middle of a sentence (Daroese, Altarian...). Built
   from the game's own data, cached until the wiki or maps change */
let _proper = null, _properKey = '';
N.properWord = (w, phrase) => {
  const g = N.G, key = (g.wiki || []).length + ':' + (g.maps || []).length + ':' + (g.npcs || []).length;
  if (!_proper || _properKey !== key) {
    /* one = single proper words; many = whole multi-word names (Prince City, the Old Gods), so their first word alone
       (Old, Prince) doesn't count */
    const one = new Set(), many = new Set(), clean = x => x.replace(/[^\p{L}' ]/gu, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
    const add = t => { const c = clean(String(t || '')); if (!c) return; if (c.includes(' ')) many.add(c); else one.add(c); };
    N.RACES.forEach(add); N.nations().forEach(add); ['Dwarven', 'Dwarvish', 'Elven', 'Elvish', 'Gnomish'].forEach(add);
    (g.maps || []).forEach(m => { add(m.name); (m.pins || []).forEach(p => add(p.label)); });
    (g.npcs || []).forEach(n => { add(n.name); N.aliases(n, 'name').forEach(a => add(a.v)); }); Object.values(g.chars || {}).forEach(c => { add(c.name); add(c.short); N.aliases(N.withX(c), 'name').forEach(a => add(a.v)); });
    /* a capitalised word in the middle of a wiki sentence, not followed by another capitalised word: Daroese, Altarian */
    /* (no look-behind: iPhones before iOS 16.4 can't read one, and a regex they can't read stops all of core.js from loading) */
    const walk = o => { if (typeof o === 'string') { for (const mm of o.matchAll(/[\p{Ll},)'’]\s+(\p{Lu}[\p{L}'’]+)(?!\s+\p{Lu})/gu)) one.add(mm[1].replace(/['’]s$/, '').toLowerCase()); }
      else if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === 'object') Object.values(o).forEach(walk); };
    (g.wiki || []).forEach(e => { add(e.title); walk(e); });
    _proper = {one, many}; _properKey = key;
  }
  const b = String(w || '').replace(/[^\p{L}']/gu, '').toLowerCase(), ph = String(phrase || '').toLowerCase();
  return !!b && (_proper.one.has(b) || _proper.one.has(b.replace(/s$/, '')) || (!!ph && [..._proper.many].some(n => ph === n || ph.startsWith(n + ' '))));
};
N.itemKind = k => N.ITEMK.find(x => x[0] === k) || N.ITEMK[N.ITEMK.length - 1];
N.itemById = id => (N.G.items || []).find(x => x.id === id) || null;
N.itemByName = n => { const k = String(n || '').trim().toLowerCase(); return k ? N.catItems().find(x => x.name.toLowerCase() === k) || null : null; };
/* the catalog proper. An item the GM changed for one inventory only (Jake, Dec 2: "Only this one" on an inventory row's Edit)
   is kept with the items as solo:1, so the row keeps its ratings, picture and notes, but it never shows in the catalog,
   stores, crafting or the Add box, and is never found by name */
N.catItems = () => (N.G.items || []).filter(x => !x.solo);
/* a Book connected to a wiki entry (Jake, Dec 2): the entry's id, written on every inventory copy (x.wk) for players' devices */
N.itemWk = it => it && N.itemKind(it.kind)[0] === 'book' && it.wk ? it.wk : null;
/* the book's link on an inventory row: the entry when this screen can read it, otherwise greyed with a lock. A player tapping
   the locked one on their own card asks the GM (a line in GM notes); the title of an entry they can't read never shows */
N.bookLink = (v, row, c) => { const wk = N.invX(row).wk; if (!wk) return '';
  const g = N.G, e = (g.wiki || []).find(x => x.id === wk), b = IC('spellbook').replace('<svg', '<svg aria-hidden="true"');
  if (e && N.wikiCan(e)) return `<a class="wl inv-book" data-a="wiki" data-v="${esc(e.id)}">${b}Read: ${esc(e.title)}</a>`;
  if (g.role === 'gm') return '';
  const mine = c && c.player && c.player === v.role, sent = mine && (v.ui.bookSent || {})[N.pvKey(row[0])];
  return `<a class="wl lk inv-book" ${mine && !sent ? `data-a="bookAsk" data-v="${esc(row[0])}"` : ''} role="button" tabindex="0" title="Outside your knowledge">${IC('lock')}${sent ? `Asked ${esc(N.gmName())} to read it` : `Read ${esc(row[0])}`}</a>`; };
/* ---------- equipped gear (Jake's weapon and armor rules) ----------
   An inventory row is [name, qty, note, icon, x]; x = {eq:1 equipped, eq2:1 second dual-wield weapon, am:ammo 0..4, w:1 weapon or armor}.
   Players' devices have no catalog, so what they need to see (equipped, ammo, weapon) lives on the row itself.
   Equipping (GM only) fills the card from the equipped items' catalog entries, one slot each:
   melee -> gearAtk (two dual-wield weapons: gearAtk + gearAtk2), ranged -> gearRng, ammo/thrown -> gearAmmo, armor -> gearDef,
   shield -> shield. Silver melee/ammo -> silverAtk/silverAmmo, a crossbow -> reload, two-handed weapon and shield ->
   extra stress boxes of (rating - 1) in gearBox. */
N.AMMO_MAX = 4;
/* Jake: an item the GM makes in an ammo class counts 0..4 like the imported ones (the items file sets ammo:4 on those) */
N.AMMO_CLS = ['Standard ranged ammo', 'Thrown weapons'];
N.ammoFix = it => { if (it && !it.ammo && N.AMMO_CLS.some(c => c.toLowerCase() === String(it.cls || '').trim().toLowerCase())) it.ammo = N.AMMO_MAX; return it; };
N.invX = row => (row && row[4] && typeof row[4] === 'object') ? row[4] : {};
N.invSetX = (row, patch) => { const x = {...N.invX(row), ...patch}; for (const k of Object.keys(x)) if (x[k] == null || x[k] === 0 && k !== 'am') delete x[k];
  while (row.length < 4) row.push(row.length === 2 ? '' : 'bag'); if (!row[3]) row[3] = 'bag'; if (Object.keys(x).length) row[4] = x; else row.length = 4; };
const SLOT_OF = {gearAtk:'melee', gearRng:'ranged', gearAmmo:'ammo', gearDef:'armor', shield:'shield'};
N.SLOTS = {melee:['gearAtk','Melee weapon'], ranged:['gearRng','Ranged weapon'], ammo:['gearAmmo','Ranged ammo'], armor:['gearDef','Armor'], shield:['shield','Shield']};
/* which slot a catalog item takes when equipped: its class first, else its first rating */
N.itemSlot = it => { if (!it) return null;
  const c = it.cls || '';
  if (c === 'Thrown weapons' || c === 'Standard ranged ammo') return 'ammo';
  if (c === 'Standard ranged weapons' || c === 'Crossbows') return 'ranged';
  if (c === 'Worn armor') return 'armor'; if (c === 'Shields') return 'shield';
  if (it.grp === 'Fighting') return 'melee';
  const k = N.ITEM_RATE.map(([k]) => k).find(k => k in it); return k ? SLOT_OF[k] : null; };
N.itemRating = it => { const sl = N.itemSlot(it); return sl ? (+it[N.SLOTS[sl][0]] || +it.r || 0) : 0; };
/* the catalog item behind an inventory row (GM device only) */
N.rowItem = row => { const id = N.invX(row).it; return (id && N.itemById(id)) || N.itemByName(row && row[0]); };
N.isWeaponRow = row => !!(N.invX(row).w || N.itemSlot(N.rowItem(row)));
/* recompute the card from what is equipped */
/* o's equipped catalog items in one slot, best rating first (GM device only) */
N.eqOf = (o, sl) => (o.inv || []).filter(r => N.invX(r).eq).map(r => N.rowItem(r)).filter(it => it && N.itemSlot(it) === sl).sort((a, b) => N.itemRating(b) - N.itemRating(a));
N.applyGear = o => {
  const of = sl => N.eqOf(o, sl);
  const mel = of('melee'), rng = of('ranged')[0], am = of('ammo')[0], arm = of('armor')[0], sh = of('shield')[0];
  o.gearAtk = mel[0] ? N.itemRating(mel[0]) : 0;
  o.gearAtk2 = mel[1] && mel[0].dual && mel[1].dual ? N.itemRating(mel[1]) : 0;
  o.gearRng = rng ? N.itemRating(rng) : 0; o.gearAmmo = am ? N.itemRating(am) : 0; o.gearDef = arm ? N.itemRating(arm) : 0; o.shield = sh ? N.itemRating(sh) : 0;
  o.silverAtk = mel.some(it => it.silver) ? 1 : 0; o.silverAmmo = am && am.silver ? 1 : 0; o.reload = rng && rng.reload ? 1 : 0;
  o.gearBox = [...mel.filter(it => it.twoHand).slice(0, 1).map(it => N.itemRating(it) - 1), ...(sh ? [N.itemRating(sh) - 1] : [])].filter(x => x > 0);
  for (const k of ['gearAtk2','shield','silverAtk','silverAmmo','reload']) if (!o[k]) delete o[k];
  if (!o.gearBox.length) delete o.gearBox;
  N.fitBoxes(o);
  /* NPC fighters on the board carry their own copy of the card's gear */
  if (!o.player) for (const t of (N.G.combat?.tokens || [])) if (t.kind === 'npc' && t.ref === o.id) { Object.assign(t, N.tokGearOf(o)); const v = N.physBoxes(o, t.type === 'nameless'); t.stress = v.map((x, i) => !!t.stress[i]); t.stressV = v; }
};
N.TOK_GEAR = ['gearAtk','gearDef','gearRng','gearAmmo','gearAtk2','shield','silverAtk','silverAmmo','reload'];
N.tokGearOf = n => { const o = {}; for (const k of N.TOK_GEAR) o[k] = +n[k] || 0; o.gearBox = [...(n.gearBox || [])]; return o; };
/* physical stress: from Strength, plus the extra boxes gear gives */
N.physBoxes = (o, nameless) => [...(nameless ? [1] : N.stressVals((o.skills || {}).Strength || 0)), ...(o.gearBox || [])];
N.fitBoxes = o => { if (!o.stressV) return; const v = N.physBoxes(o); if (v.join() === (o.stressV.phys || []).join()) return;
  o.stress.phys = v.map((x, i) => !!(o.stress.phys || [])[i]); o.stressV.phys = v; };
/* equip or unequip inventory row i of o. Returns a message for the GM, or null when it can't be done */
/* clothing (Jack, 2026-12-14): worn on the head, the body or the feet (N.wearSlot), shown on the Equipment doll. One hat
   and one pair of boots at a time; any number of clothes on the body. No rating, so the card's gear stays as it is */
N.isClothingRow = row => !!row && !N.itemSlot(N.rowItem(row)) && N.rowKind(row) === 'clothing';
N.equipRow = (o, i) => {
  const row = (o.inv || [])[i], it = N.rowItem(row), sl = N.itemSlot(it); if (!row) return null;
  if (!sl && N.isClothingRow(row)) {
    if (N.invX(row).eq) { N.invSetX(row, {eq:0}); return {ok:`${row[0]} taken off.`}; }
    const w = N.wearSlot ? N.wearSlot(row) : 'clothes';
    if (w !== 'clothes') (o.inv || []).forEach((r, j) => { if (j !== i && N.invX(r).eq && N.isClothingRow(r) && N.wearSlot(r) === w) N.invSetX(r, {eq:0}); });
    N.invSetX(row, {eq:1}); return {ok:`${row[0]} worn.`}; }
  if (!sl) return null;
  const x = N.invX(row);
  if (x.eq) { N.invSetX(row, {eq:0}); N.applyGear(o); return {ok:`${row[0]} unequipped.`}; }
  const eqd = () => (o.inv || []).map((r, j) => ({r, j, it:N.rowItem(r)})).filter(e => e.j !== i && N.invX(e.r).eq && e.it);
  /* arrows need a bow or crossbow, shot needs a sling (Jake's rule) */
  if (it.needs) { const rng = eqd().find(e => N.itemSlot(e.it) === 'ranged')?.it, d = rng ? rng.disc || '' : '';
    const ok = /sling/i.test(it.needs) ? d === 'Slings' : (d === 'Bows' || d === 'Crossbows');
    if (!ok) return {no:`${row[0]} needs a ${it.needs.toLowerCase()} equipped first.`}; }
  /* one item per slot, except two small one-handed weapons to dual-wield */
  const same = eqd().filter(e => N.itemSlot(e.it) === sl);
  const keep = sl === 'melee' && it.dual && same.length === 1 && same[0].it.dual ? same : [];
  for (const e of same) if (!keep.includes(e)) N.invSetX(e.r, {eq:0});
  N.invSetX(row, {eq:1, w:1});
  const warn = [];
  const all = eqd().map(e => e.it).concat(it);
  if (all.some(y => N.itemSlot(y) === 'shield') && all.some(y => y.noShield)) warn.push('Jake’s note: that weapon isn’t meant to go with a shield.');
  N.applyGear(o);
  return {ok:`${row[0]} equipped${keep.length ? ', dual-wielding' : ''}.${warn.length ? ' ' + warn.join(' ') : ''}`};
};
/* a fighter's race, for silver against vampires and werewolves */
N.tokRace = t => { if (!t) return ''; if (t.kind === 'pc') return N.G.chars[t.ref]?.race || ''; return (N.G.npcs.find(n => n.id === t.ref) || {}).race || t.race || ''; };
N.silverFoe = t => /vampire|werewolf|lycan/i.test(N.tokRace(t));
/* who an item is given to: 'c:<char id>' (a player character) or 'n:<npc id>' */
N.itemTo = to => { const [t, id] = String(to || '').split(/:(.*)/s); const o = t === 'c' ? N.G.chars[id] : t === 'n' ? N.G.npcs.find(x => x.id === id) : null;
  return o && (t === 'n' || o.built) ? {o, pc:t === 'c', label:t === 'c' ? o.short : o.name} : null; };
/* Jake 2026-12-02: a Unique item (it.uniq) exists once. Who holds it now: {o, pc, label, i} for the first inventory row that is
   that catalog item, on a player character or an NPC (null when nobody has it) */
N.uniqHolder = it => { if (!it) return null; const g = N.G, is = r => Array.isArray(r) && N.rowItem(r)?.id === it.id;
  for (const c of N.pcs()) { const i = (c.inv || []).findIndex(is); if (i >= 0) return {o:c, pc:true, label:c.short || c.name, i}; }
  for (const n of g.npcs || []) { const i = (n.inv || []).findIndex(is); if (i >= 0) return {o:n, pc:false, label:n.name, i}; }
  return null; };
/* an item's ratings: the four a card has, plus Shield (a shield's rating; no card field yet) */
N.ITEM_RATE = [...N.GEARK, ['shield','Shield','shieldU']];
N.itemGears = it => N.ITEM_RATE.filter(([k]) => +it[k] > 0);
N.itemCardGears = it => N.GEARK.filter(([k]) => +it[k] > 0);
/* where an item sits in Jake's lists: class (e.g. Small one-handed weapons), then sub-type and discipline */
N.itemPath = it => [it.cls, it.sub, it.disc].filter(Boolean).join(' · ');
/* notes on a catalog item for some players only (Jake): it.pv = [{id, text, see:[seats]}]. Each player gets just the notes
   picked for them, by item name, in their own only/<seat> (unit iv = {lowercase item name: [texts]}), and reads them wherever
   the item shows up: their inventory, a store, a fighter card. A note with nobody picked stays with the GM */
N.pvKey = n => String(n || '').trim().toLowerCase();
N.itemPvOk = it => (it?.pv || []).filter(p => String(p.text || '').trim());
N.itemPvFor = (it, st) => N.itemPvOk(it).filter(p => (p.see || []).includes(st)).map(p => String(p.text).trim());
/* merge an items file (norne-gm-items.json) into the catalog: same name = replaced, keeping its id */
N.importItems = list => {
  const g = N.G; if (!g.items) g.items = []; let add = 0, rep = 0;
  for (const raw of list) {
    const name = String(raw?.name || '').trim(); if (!name) continue;
    const it = {...raw, name, kind:N.itemKind(raw.kind)[0]}; delete it.o;
    const at = g.items.findIndex(x => !x.solo && x.name.toLowerCase() === name.toLowerCase());
    if (at >= 0) { const was = g.items[at].name; it.id = g.items[at].id; g.items[at] = it; rep++; N.itemSync(it, was); } else { it.id = N.uid('it'); g.items.push(it); add++; }
  }
  g.items.sort((a, b) => a.name.localeCompare(b.name)); return {add, rep};
};
/* the line an inventory gets: its ratings, then what it does */
N.itemNote = it => [N.itemGears(it).map(([k, l]) => `${l} +${+it[k]}`).join(', '), (it.d || '').trim()].filter(Boolean).join(' · ');
/* ---------- inventory copies of catalog items (Jake, 2026-11-12) ----------
   A row given from the catalog keeps the catalog id (x.it) and the item's class line (x.cl) on itself, since players' devices
   have no catalog: the player reads the class from the row. When the GM edits a catalog item, every copy in a character's or
   NPC's inventory takes the new name, note, picture, class and weapon/ammo flags (N.itemSync); equipped copies re-rate the card. */
/* the note an inventory row gets: like the catalog list and stores, items from Jake's lists show their class instead of the
   description (which repeats the class) */
N.invNote = it => [N.itemGears(it).map(([k, l]) => `${l} +${+it[k]}`).join(', '), it.cls ? '' : (it.d || '').trim()].filter(Boolean).join(' · ');
/* an item's class: Jake's class, sub-type and discipline, or else its kind (Potions, Books...) */
N.itemClass = it => it ? ([...new Set([it.cls, it.sub, it.disc].filter(Boolean))].join(' · ') || N.itemKind(it.kind)[1]) : '';
/* the class shown on a row: live from the catalog on the GM's device, from the row on a player's */
N.rowClass = row => { const it = N.rowItem(row); return it ? N.itemClass(it) : String(N.invX(row).cl || ''); };
/* ---------- the Inventory tab's sorting (Jack, 2026-11-13): rows grouped by Jake's item kinds (N.ITEMK), equipped gear by slot ----------
   Players' devices have no catalog, so the GM's device writes the kind (x.k) and slot (x.sl) on each catalog row too (N.invTagAll).
   A row the GM typed by hand has neither: its picture or class line picks the kind, and weapons/armor fall back to the card's own ratings. */
const KIND_IC = {sword:'weapon', target:'weapon', arrowR:'weapon', knuckles:'weapon', shieldU:'armor', helm:'armor', boots:'clothing', magic:'magic', sparkle:'magic',
  potion:'potion', drink:'food', spellbook:'book', scroll:'book', coins:'trinket', skull:'trinket'};
N.rowSlot = row => { const it = N.rowItem(row); if (it) return N.itemSlot(it); return N.invX(row).sl || null; };
N.rowKind = row => {
  const it = N.rowItem(row), x = N.invX(row); if (it) return N.itemKind(it.kind)[0];
  if (x.k && N.ITEMK.some(k => k[0] === x.k)) return x.k;
  const sl = x.sl; if (sl) return sl === 'armor' || sl === 'shield' ? 'armor' : 'weapon';
  const cl = String(x.cl || '').toLowerCase(), byCl = cl && N.ITEMK.find(k => k[1].toLowerCase() === cl); if (byCl) return byCl[0];
  if (/armou?r|shield|helm|mail/.test(cl)) return 'armor'; if (/weapon|sword|bow|axe|dagger|spear|mace|ammo|arrow|bolt/.test(cl)) return 'weapon';
  return KIND_IC[row && row[3]] || (x.w ? 'weapon' : 'other');
};
N.invOwners = () => [...Object.values(N.G.chars || {}), ...(N.G.npcs || [])];
/* GM device, before saving: tag rows that match a catalog item with its id and class (only writes when something differs) */
N.invTagAll = () => {
  const items = N.G.items || []; if (!items.length) return;
  const byId = new Map(items.map(x => [x.id, x])), byName = new Map(N.catItems().map(x => [N.pvKey(x.name), x]));
  for (const o of N.invOwners()) for (const row of o.inv || []) {
    if (!Array.isArray(row)) continue;
    const x = N.invX(row), it = (x.it && byId.get(x.it)) || byName.get(N.pvKey(row[0])); if (!it) continue;
    const cl = N.itemClass(it), k = N.itemKind(it.kind)[0], sl = N.itemSlot(it) || null, pic = it.pic || null, ph = N.itemLook ? N.itemLook(it) : null, wk = N.itemWk(it);
    if (x.it !== it.id || x.cl !== cl || x.k !== k || (x.sl || null) !== sl || (x.pic || null) !== pic || (x.ph || null) !== ph || (x.wk || null) !== wk) N.invSetX(row, {it:it.id, cl, k, sl, pic, ph, wk});
    /* an ammo item made before its 0..4 count existed (Jake): its copies start full */
    if (it.ammo && N.invX(row).am == null) N.invSetX(row, {am:N.AMMO_MAX});
  }
};
/* the GM saved catalog item it (oldName: its name before the edit): bring every inventory copy up to date. Returns how many
   characters and NPCs had it */
N.itemSync = (it, oldName) => {
  const keys = new Set([it.name, oldName].filter(Boolean).map(N.pvKey)), sl = N.itemSlot(it), ic = it.ic || N.itemKind(it.kind)[2];
  let n = 0;
  for (const o of N.invOwners()) {
    let hit = false, eq = false;
    for (const row of o.inv || []) {
      if (!Array.isArray(row)) continue;
      const x = N.invX(row), linked = x.it && N.itemById(x.it);
      if (linked ? x.it !== it.id : !keys.has(N.pvKey(row[0]))) continue;
      hit = true; if (x.eq || x.eq2) eq = true;
      row[0] = it.name; while (row.length < 3) row.push(''); row[2] = N.invNote(it); row[3] = ic;
      N.invSetX(row, {it:it.id, cl:N.itemClass(it), k:N.itemKind(it.kind)[0], sl:sl || null, pic:it.pic || null, ph:N.itemLook ? N.itemLook(it) : null, wk:N.itemWk(it), w:sl ? 1 : 0, ...(sl ? {} : it.kind === 'clothing' ? {eq2:0} : {eq:0, eq2:0}), ...(it.ammo ? (x.am == null ? {am:N.AMMO_MAX} : {}) : {am:null})});
    }
    if (hit) { n++; if (eq) N.applyGear(o); }
  }
  return n;
};
/* ---------- storefronts (Jake): a store the GM sets up in a chat, like a fight ----------
   G.shops = {<chat>: {id, ch, state:'setup'|'open', name, pcs:[char ids], npcs:[{name, portrait}], items:[shop item], t}}
   One store per chat, only in a player's private chat, a group chat / party that isn't Meta only, or GM notes (Jake: a store only the GM sees).
   The GM keeps every store in gm/shops; an open one is also written to that chat's fights/<seat or group> document (unit s),
   so only the players of that chat receive it. A store being set up never leaves the GM's device.
   A shop item is a copy of the catalog item's player-safe parts (never the GM's notes) plus its price in gold:
   {k, it:catalog id, name, kind, ic, d, path, gears:[[rating key, value]], silver, price} */
/* Jake: saved storefronts, like newspapers. Every store the GM opens is kept in g.shopLib (gm/shops, unit _lib) with the
   place of the scene it opened in (the most exact level: neighborhood, else city, else country). A store set up where one
   was before can start from it. A Traveling merchant (travel:true) is offered everywhere */
N.shopHere = ch => { const loc = N.myLoc('gm', ch); if (!loc) return null; const o = loc.n || loc.t || loc.c; return o ? {k:N.locKey(o), l:N.locText(loc)} : null; };
N.shopLibFor = ch => { const here = N.shopHere(ch); return (N.G.shopLib || []).filter(x => x.travel || (here && x.loc === here.k)).sort((a, b) => (b.travel ? 0 : 1) - (a.travel ? 0 : 1) || (b.t || 0) - (a.t || 0)); };
/* the country > city > neighborhood picks behind a saved store's place, for stores saved before they were kept (x.sel) */
N.shopSel = x => { const [mi, pi] = String(x.loc || '').split('|'), m = N.G.maps.find(y => y.id === mi), p = m && m.pins.find(y => y.id === pi);
  const hit = p ? N.placeFind(p.label).find(l => N.LOCK.some(k => N.locKey(l[k]) === x.loc)) : null; return hit ? N.locKeys(hit) : {c:'', t:'', n:''}; };
N.shopOf = ch => (N.G.shops || {})[ch] || null;
N.shopOpen = ch => { const s = N.shopOf(ch); return s && s.state === 'open' ? s : null; };
N.shopOk = ch => ch === 'gm' || (!!N.chKey(ch) && !N.metaOnly(ch));
/* a player's open request in a store chat: kind 'buy' (Purchase, waits for the GM to confirm) or 'haggle' (Bargain) */
N.shopAsk = (ch, cid, k, kind) => N.G.msgs.find(m => m.ch === ch && m[kind] && m[kind].c === cid && m[kind].k === k && m[kind].st === 'ask') || null;
/* Jake: how many of an item the store has (x.n, 1 when not set) and how many are left after confirmed purchases (x.sold) */
N.shopN = x => Math.max(1, x.n | 0 || 1);
N.shopLeft = x => Math.max(0, N.shopN(x) - (x.sold | 0));
N.shopItem = it => ({k:N.uid('si'), it:it.id, name:it.name, kind:N.itemKind(it.kind)[0], ic:it.ic || '', ...(it.pic ? {pic:it.pic} : {}), ...(N.itemLook ? {ph:N.itemLook(it)} : {}),
  /* items from Jake's lists carry their class as the description, so like the catalog they show only the class line */
  d:it.cls ? '' : String(it.d || '').trim(), path:[...new Set([it.cls, it.sub, it.disc].filter(Boolean))].join(' · '), ...(it.cls ? {cls:it.cls} : {}),
  gears:N.itemGears(it).map(([k]) => [k, +it[k]]), ...(it.silver ? {silver:1} : {}), price:0, n:1});
/* what the players of the chat receive: names and pictures instead of card ids */
N.shopOut = s => ({id:s.id, ch:s.ch, state:s.state, name:s.name || '', t:s.t || 0,
  pcs:(s.pcs || []).map(id => { const c = N.G.chars[id]; return c && c.built ? {id, name:c.short || c.name, portrait:c.portrait || null, color:c.color || ''} : null; }).filter(Boolean),
  npcs:(s.npcs || []).map(n => ({name:n.name, portrait:n.portrait || null})), items:(s.items || []).map(x => { const {it, gm, ...o} = x, cat = it && N.itemById(it);
    /* the item's picture as the catalog has it now (Jack: the GM can add or change one after the store was set up) */
    if (cat) { if (cat.pic) o.pic = cat.pic; else delete o.pic; if (N.itemLook) o.ph = N.itemLook(cat); } return o; })});
/* the people of a store as {name, portrait, color}: on the GM's device from the cards, on a player's from the copy */
N.shopPcs = s => (s.pcs || []).map(x => typeof x === 'string' ? (c => c && c.built ? {id:x, name:c.short || c.name, portrait:c.portrait, color:c.color} : null)(N.G.chars[x]) : x).filter(Boolean);
/* ---------- crafting sessions (Jake): the GM sets up one crafting roll in a chat, like a store ----------
   G.crafts = {<chat>: {id, ch, pcs:[char ids], npcs:[npc card ids], by:'pc:<id>'|'npc:<id>' (the crafter), use:{'<owner>|<row name>': qty},
   make:<catalog item id>, q:how many, diff, mod:-6..+6, t}}. <owner> is 'c:<char id>' or 'n:<npc id>'.
   GM only, kept in gm/crafts: players see nothing until the GM rolls. The roll is an ordinary roll card (roll.craft = session id),
   followed by a crafting card (sys message, m.craft) that says what was used up and what was made. */
N.craftOf = ch => (N.G.crafts || {})[ch] || null;
N.craftOk = ch => N.shopOk(ch);
N.craftOwner = k => { const [t, id] = String(k || '').split(/:(.*)/s); return t === 'c' || t === 'pc' ? N.G.chars[id] || null : t === 'n' || t === 'npc' ? N.G.npcs.find(n => n.id === id) || null : null; };
N.craftOwners = cr => [...(cr.pcs || []).map(id => ['c:' + id, N.G.chars[id]]).filter(([, c]) => c && c.built), ...(cr.npcs || []).map(id => ['n:' + id, N.G.npcs.find(n => n.id === id)]).filter(([, n]) => n)]
  .map(([k, o]) => ({k, o, name:o.short || o.name, roller:(k[0] === 'c' ? 'pc:' : 'npc:') + o.id}));
/* the pooled inventory: every row of everyone involved, with how many of it the GM put in */
N.craftPool = cr => N.craftOwners(cr).flatMap(w => (w.o.inv || []).map((row, i) => ({w, row, i, key:w.k + '|' + row[0], use:Math.min(+(cr.use || {})[w.k + '|' + row[0]] || 0, +row[1] || 0)})));
N.craftUsed = cr => N.craftPool(cr).filter(x => x.use > 0);
N.goldTxt = n => `${Math.max(0, parseInt(n, 10) || 0).toLocaleString('en-US')} gold`;
N.GOLD_MAX = 9999999; /* Gold on a card: whole numbers 0 to this, 7 digits like the box allows */
/* ---------- aliases (Jake, 2026-11-23): an NPC can tell a false story about themselves ----------
   n.al = {name:[{id, v}], race:[…], nat:[…], age:[…], job:[…]} (NPC cards only, GM only in gm/npcs).
   In Reveal the GM picks, per player and per field, the truth or one alias: reveal key as:<field>:<alias id>.
   Like met:, an as: key is not a card part. The player is sent the alias in place of the truth and can't tell it apart.
   If that alias is deleted later the player is sent nothing for that field (never the truth by accident). */
N.GENDERS = ['Male', 'Female', 'Nonbinary', 'N/A'];
N.genOf = o => N.GENDERS.includes(o && o.gen) ? o.gen : '';
N.ALF = [['name','Name'],['race','Race'],['nat','Nationality'],['age','Age'],['job','Job or faction']];
N.aliases = (c, f) => (c && c.al && c.al[f]) || [];
N.notPart = k => /^(met|as):/.test(k);
N.asOf = (keys, f) => { const k = (keys || []).find(x => x.startsWith('as:' + f + ':')); return k ? k.slice(4 + f.length) : ''; };
/* the value a player is told for one field: the truth, the alias the GM picked, or null when that alias is gone */
/* Jake: an NPC with other pictures (N.npcPics) can show each player a different one: reveal key as:pic:<picture key>.
   The key is a short hash of the picture (pictures can be long data). A picture that was removed later sends no picture */
N.picKey = s => { let h = 5381; s = String(s || ''); for (let i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) >>> 0; return h.toString(36) + s.length.toString(36); };
/* Jake (Nov 23): a player can be shown several of them, one as:pic:<key> each. The first (in the NPC's own order) is the
   portrait they see; the rest show as other pictures on the card. No as:pic: key at all means the main portrait */
N.picIds = keys => (keys || []).filter(k => k.startsWith('as:pic:')).map(k => k.slice(7));
N.picVals = (c, keys) => { const ids = N.picIds(keys); if (!ids.length) return c.portrait ? [c.portrait] : []; return N.npcPics(c).filter(p => ids.includes(N.picKey(p))); };
N.picVal = (c, keys) => N.picVals(c, keys)[0] || null;
/* PCs too (Jake, Nov 25): a PC's aliases and other pictures live GM-only in gm/misc as g.pcx[<card id>] = {al, pics},
   never on game/chars (every player can read that). The owner gets their own copy in only/<seat> (g.pxMine).
   N.withX(c) gives the card with them added, for Reveal, the GM's card and the owner's card. A PC has no Job alias */
/* Jake (Nov 25): PCs have a Job or faction too, so every alias field works for them */
N.PCALF = N.ALF;
/* several names (Jake, Nov 25): a player can know an NPC or PC by more than one name, one reveal key as:name:<id> each,
   with ~ for the true name. The first in the list (the first the GM ticked) is the name they know them by; the rest show
   as “Also known as”. No as:name: key means just the true name, like before */
N.nameIds = keys => (keys || []).filter(k => k.startsWith('as:name:')).map(k => k.slice(8));
N.nameVals = (c, keys) => { const ids = N.nameIds(keys), tv = c.name || c.short || ''; if (!ids.length) return tv ? [tv] : [];
  return [...new Set(ids.map(id => id === '~' ? tv : (N.aliases(c, 'name').find(a => a.id === id) || {}).v).filter(Boolean))]; };
N.pcX = c => (c && c.player && ((N.G.pcx || {})[c.id] || (N.G.pxMine || {})[c.id])) || null;
N.withX = c => { const x = N.pcX(c); return x ? {...c, al:x.al || {}, pics:x.pics || []} : c; };
/* the names and pictures a PC can speak with in chat (Jake, Nov 25): their short name and their name aliases, their portrait
   and their other pictures. The player picks on their device (N.pcAs); the GM can change a sent line's name and picture */
N.pcLooks = c => { if (!c || !c.built) return {names:[], pics:[]}; const x = N.withX(c);
  return {names:[...new Set([c.short, ...N.aliases(x, 'name').map(a => a.v)].filter(Boolean))], pics:N.npcPics(x)}; };
const PCAS_K = 'norne-pcas';
let pcAsMem = null;
const pcAsAll = () => { if (pcAsMem) return pcAsMem; try { pcAsMem = JSON.parse(localStorage.getItem(PCAS_K) || '{}') || {}; } catch(e) { pcAsMem = {}; } return pcAsMem; };
/* what this device speaks as for a PC: {name, pic, alt} where alt says the player picked something other than the default */
N.pcAs = c => { const l = N.pcLooks(c), o = pcAsAll()[c?.id] || {};
  const name = l.names.includes(o.n) ? o.n : c?.short, pic = l.pics.includes(o.p) ? o.p : c?.portrait || null;
  return {name, pic, alt:name !== c?.short || pic !== (c?.portrait || null), many:l.names.length > 1 || l.pics.length > 1}; };
N.pcAsSet = (c, k, val) => { if (!c) return; const all = pcAsAll(), o = {...(all[c.id] || {})}; o[k] = val; all[c.id] = o; pcAsMem = all; try { localStorage.setItem(PCAS_K, JSON.stringify(all)); } catch(e) {} };
N.alClean = (al, fs) => Object.fromEntries((fs || N.ALF).map(([f]) => [f, ((al || {})[f] || []).map(a => ({id:a.id, v:String(a.v || '').trim()})).filter(a => a.v)]).filter(([, l]) => l.length));
N.alVal = (c, keys, f) => { const id = N.asOf(keys, f); if (!id) return c[f]; const a = N.aliases(c, f).find(x => x.id === id); return a ? a.v : null; };
N.revSkills = c => { const sk = Object.entries(c.skills || {}); for (const k of MUNDANE) if (!(k in (c.skills || {}))) sk.push([k, 0]); return sk.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])); };
N.revParts = (c, pc) => {
  const out = [], add = (k, grp, l, v) => out.push({k, g:grp, l, v});
  add('name', 'Who they are', 'Name', (c.name || c.short || '') + ' · needed before they see anything');
  add('pic', 'Who they are', 'Picture', c.portrait ? 'Their portrait' : 'No picture yet');
  add('race', 'Who they are', 'Race', c.race || 'Not set');
  add('nat', 'Who they are', 'Nationality', c.nat || 'Not set');
  /* several jobs (Jake, Nov 27): each one is its own part jb:<job>, and each job alias too (jb~:<alias id>), so revealing
     one never reveals the others. One job (or none) stays the single part job, with the truth-or-alias picker like before */
  const jobs = N.jobsOf(c);
  if (jobs.length > 1) { jobs.forEach((j, i) => add('jb:' + j, 'Who they are', `Job or faction ${i + 1}`, j));
    N.aliases(c, 'job').forEach(a => add('jb~:' + a.id, 'Who they are', 'Job or faction (alias)', a.v)); }
  else add('job', 'Who they are', 'Job or faction', c.job || 'Not set');
  /* Deceased (Jake, Nov 25): ticked here, the player sees “Deceased” and a skull by the name, but only while the card is marked dead */
  if (!pc) add('dead', 'Who they are', 'Deceased', c.dead ? 'Marked deceased · they see it with a skull' : 'Alive · nothing shows until you tick Deceased on the card');
  add('age', 'Who they are', 'Age', c.age ? 'Age ' + c.age : 'Not set');
  add('gen', 'Who they are', 'Gender', N.genOf(c) || 'Not set');
  N.pcAspects(c).forEach((a, i) => add('a:' + i, 'Aspects', `Aspect ${i + 1}`, a));
  N.revSkills(c).forEach(([n, x]) => add('sk:' + n, 'Skills', n, sgn(x) + ' ' + ladderWord(x)));
  (c.stunts || []).filter(([n, d]) => n || d).forEach(([n, d]) => add('st:' + (n || d), 'Stunts', n || 'Unnamed stunt', d));
  consSlots(c.skills || {}).forEach(sl => add('cn:' + sl.k, 'Consequences', `${sl.l} (${sl.lo}–${sl.hi} shifts)`, (c.cons || {})[sl.k] ? `${c.cons[sl.k]} · ${N.conStL(N.conSt(c, sl.k))}` : 'Empty right now'));
  N.GEARK.forEach(([k, l]) => add('g:' + k, 'Weapons and armor', l, sgn(+c[k] || 0)));
  (c.inv || []).forEach(([n, q, d]) => add('it:' + n, 'Inventory', n, ['×' + q, d].filter(Boolean).join(' · ')));
  add('bio', 'More', 'Bio', c.bio || 'Empty');
  /* Jake 2026-12-29: the character's timeline (js/timeline.js), only once the card has one; players never get the drafts */
  if (N.tl && N.tl.has(c)) add('tl', 'More', 'Timeline', N.tl.sum(c));
  if (pc) add('people', 'More', 'Important people', c.people || 'Empty');
  return out;
};
/* older reveal lists (before names were their own part) used about, cons and gear for whole groups */
N.revKeys = (c, keys) => { const many = N.jobsOf(c).length > 1, ja = many && N.asOf(keys, 'job');
  /* a card that now has several jobs: an older single job part becomes every job (or the alias the GM had picked) */
  const jobK = k => !many ? [k] : k === 'job' ? (ja ? ['jb~:' + ja] : N.jobsOf(c).map(j => 'jb:' + j)) : k.startsWith('as:job:') ? [] : [k];
  return [...new Set(keys.flatMap(k => k === 'about' ? ['race', 'nat', 'age'] : k === 'cons' ? consSlots(c.skills || {}).map(sl => 'cn:' + sl.k) : k === 'gear' ? N.GEARK.map(g => 'g:' + g[0]) : jobK(k)))]; };
/* what one player is told about a card: only the parts in keys, nothing at all without the name */
N.revealed = (c, pc, keys0) => {
  const keys = N.revKeys(c, keys0), has = k => keys.includes(k), val = f => N.alVal(c, keys, f);
  if (!has('name')) return null;
  const ns = N.nameVals(c, keys); if (!ns.length) return null;
  const r = {id:c.id, name:ns[0]}; if (ns.length > 1) r.aka = ns.slice(1);
  if (has('pic')) { const ps = N.picVals(c, keys); if (ps[0]) r.portrait = ps[0]; if (ps.length > 1) r.pics = ps.slice(1); }
  for (const f of ['race', 'nat', 'job', 'age']) { const x = has(f) && val(f); if (x) r[f] = x; }
  if (has('gen') && N.genOf(c)) r.gen = N.genOf(c);
  if (N.jobsOf(c).length > 1) { const js = [...N.jobsOf(c).filter(j => has('jb:' + j)), ...N.aliases(c, 'job').filter(a => has('jb~:' + a.id)).map(a => a.v)];
    if (js.length) r.job = js.join(' · '); }
  const asp = N.pcAspects(c).map((a, i) => [i, a]).filter(([i]) => has('a:' + i)); if (asp.length) r.aspects = asp;
  const sk = N.revSkills(c).filter(([n]) => has('sk:' + n)).map(([n, x]) => [n, x, discOf(c, n)]); if (sk.length) r.skills = sk;
  const st = (c.stunts || []).filter(([n, d]) => has('st:' + (n || d))); if (st.length) r.stunts = st;
  const cn = consSlots(c.skills || {}).filter(sl => has('cn:' + sl.k)).map(sl => [sl.l, sl.lo + '–' + sl.hi, (c.cons || {})[sl.k] || '', N.conSt(c, sl.k)]); if (cn.length) r.cons = cn;
  const gr = N.GEARK.filter(([k]) => has('g:' + k)).map(([k]) => [k, +c[k] || 0]); if (gr.length) r.gear = gr;
  const it = (c.inv || []).filter(([n]) => has('it:' + n)).map(row => { const [n, q, d, ic] = row, cl = N.rowClass(row); return [n, q, d || '', ic || 'bag', ...(cl ? [cl] : [])]; }); if (it.length) r.inv = it;
  if (!pc && has('dead') && c.dead) r.dead = 1;
  /* Minion (Jake, Dec 2): a kind of character, not a secret, so it travels with the name */
  if (!pc && c.minion) r.minion = 1;
  if (has('bio') && c.bio) r.bio = c.bio;
  if (has('tl') && N.tl && N.tl.has(c)) r.tl = N.tl.reveal(c);
  if (pc && has('people') && c.people) r.people = c.people;
  const mt = N.metOf(keys); if (mt) r.met = mt;
  return r;
};
/* the “Deceased” mark next to a name: a skull and the word (or only the skull, sm) */
N.deadTag = sm => `<span class="deadtag${sm ? ' sm' : ''}" title="Deceased">${IC('skull')}${sm ? '' : 'Deceased'}</span>`;
N.revOf = (id, seat) => ((N.G.rev || {})[id] || {})[seat] || [];
/* Met / Heard of lives in the same list; it is not a card part, so counts and Reveal everything leave it alone */
N.MET = {met:'Met', heard:'Heard of'};
N.metOf = keys => { const k = (keys || []).find(x => x.startsWith('met:')); return k ? k.slice(4) : ''; };
N.revCount = (id, seat) => N.revOf(id, seat).filter(k => !N.notPart(k)).length;
N.revSeats = id => Object.entries((N.G.rev || {})[id] || {}).filter(([, l]) => l.some(k => !N.notPart(k))).map(([s]) => s);
N.pcTag = c => N.pcAspects(c)[0] || '';

/* ---------- combat helpers ---------- */
N.cb = () => N.G.combat;
/* a fight lives in the chat it was started in: Everyone, a private or group chat, or GM notes (only the GM ever sees that one) */
N.fightCh = () => N.G.combat.state === 'off' ? N.G.fch : N.G.combat.ch || 'table';
/* several fights can run at once, one per chat. N.G.combat is always the fight in the chat on screen (N.G.fch),
   so the fight code only ever deals with one; the others wait in N.G.fights until their chat is opened. */
N.G.fights = {}; N.G.fch = 'table';
N.allFights = () => { const g = N.G, all = {...g.fights}; delete all[g.fch]; if (g.combat.state !== 'off') all[g.fch] = g.combat; return all; };
N.fightIn = ch => N.allFights()[ch] || null;
N.focusFight = ch => {
  const g = N.G; if (!ch || ch === g.fch) return;
  g.fights = N.allFights(); g.fch = ch;
  g.combat = g.fights[ch] || Object.assign(freshCombat(), {ch});
};
N.chSeat = ch => /^dm-p\d+$/.test(ch || '') ? ch.slice(3) : null;
/* a fight outside the table chat has its own document fights/<key>: the seat for a private chat, the group's id for a group chat */
N.chKey = ch => N.chSeat(ch) || (N.grpOf(ch) ? ch.slice(4) : null);
/* the seats that can read a chat, or null for the whole table */
N.chSeats = ch => { const s = N.chSeat(ch); if (s) return [s]; const gr = N.grpOf(ch); return gr ? (gr.seats || []) : null; };
/* the characters whose players can see a chat (none for GM notes: a fight there is the GM's own, players are never in it) */
N.pcsIn = ch => { if (ch === 'gm') return []; const ss = N.chSeats(ch); return N.pcs().filter(c => !ss || ss.includes(c.player)); };
N.tokById = id => N.G.combat.tokens.find(t => t.id === id);
/* the fighter behind a roll's whoKey ('tok:<id>' or 'pc:<char id>'), if they are in this fight */
N.tokOfKey = (key = '') => key.startsWith('tok:') ? N.tokById(key.slice(4)) : key.startsWith('pc:') ? N.G.combat.tokens.find(t => t.kind === 'pc' && t.ref === key.slice(3)) : null;
N.zoneOf = t => N.G.combat.zones.find(z => z.id === t.zone);
/* teams: every fighter is on one. 'ally' (the players' side) and 'foe' are always there; the GM can add more for a
   three-way (or bigger) fight or contest (combat.teams, Jake). A token's side holds its team; player characters start on 'ally'
   and the GM can move anyone, players too. A team that was deleted puts its people back on their usual side. */
N.sideOf = t => { const s = t.side, def = t.kind === 'pc' ? 'ally' : 'foe';
  return !s ? def : s === 'ally' || s === 'foe' ? s : (N.G.combat.teams || []).some(x => x.id === s) ? s : def; };
N.TEAMCOL = ['#9cd36b','#f4c46e','#f39ad0','#6fd6c0','#a99bff'];
/* a fight, a contest (competing overcome rolls scored by rounds) or a challenge (people working together through set skill rolls) */
N.cbKind = (cb = N.G.combat) => cb && (cb.kind === 'contest' || cb.kind === 'challenge') ? cb.kind : 'fight';
N.KIND = {fight:{w:'fight', W:'Fight', ic:'swords', ppl:'fighters'}, contest:{w:'contest', W:'Contest', ic:'flag', ppl:'people in the contest'}, challenge:{w:'challenge', W:'Challenge', ic:'overcome', ppl:'people in the challenge'}};
N.kw = (cb = N.G.combat) => N.KIND[N.cbKind(cb)];
N.teams = (cb = N.G.combat) => {
  const k = N.cbKind(cb), tn = cb.tn || {};
  return [{id:'ally', name:tn.ally || (k === 'fight' ? 'Players and allies' : 'Players’ side'), col:'var(--accent)'}, {id:'foe', name:tn.foe || (k === 'fight' ? 'Foes' : 'Rivals'), col:'var(--c-foe)'},
    ...(cb.teams || []).map((x, i) => ({id:x.id, name:x.name || `Team ${i + 3}`, col:x.col || N.TEAMCOL[i % N.TEAMCOL.length], extra:true}))];
};
N.teamOf = (t, cb = N.G.combat) => N.teams(cb).find(x => x.id === N.sideOf(t)) || N.teams(cb)[0];
N.sameZone = t => N.G.combat.tokens.filter(o => o !== t && !o.out && t.zone && o.zone === t.zone);
N.foesOf = t => N.sameZone(t).filter(o => N.sideOf(o) !== N.sideOf(t));
/* who an attack can hit: anyone on the board, own side too (friendly fire for plot twists, mind control), and in any zone
   (Jake's rule: it's the GM who keeps Fighting to the same zone, unless a stunt says otherwise).
   Same zone first (foes, then own side), then the other zones (foes, then own side). */
N.targetsOf = t => { if (!t.zone) return []; const all = N.G.combat.tokens.filter(o => o !== t && !o.out && o.zone), near = all.filter(o => o.zone === t.zone), far = all.filter(o => o.zone !== t.zone);
  const foe = o => N.sideOf(o) !== N.sideOf(t); return [...near.filter(foe), ...near.filter(o => !foe(o)), ...far.filter(foe), ...far.filter(o => !foe(o))]; };
/* true when a fight roll from a aims at d standing in another zone: the GM can put a distance debuff on it */
N.isFar = (a, d) => !!(a && d && a.zone && d.zone && a.zone !== d.zone);
N.tokSkills = t => t.kind === 'pc' ? (N.G.chars[t.ref]?.skills || {}) : t.crowd > 1 ? N.crowdSkills(t) : (t.skills || {});
/* ---------------- crowds (Jake, 2026-11-19) ----------------
   A crowd is one fighter made of mechanically identical people. t.skills hold ONE member's skills and t.crowd how many
   are left: each member past the first adds +1 to every skill, so a crowd of 1 is just the base stats. Weapons and
   armor stay one member's (a hit lands as one of them). Unsoaked shifts on a crowd are members killed (N.crowdHit). */
N.crowdSkills = t => { const n = Math.max(0, (t.crowd | 0) - 1), b = t.skills || {}, out = {};
  for (const k of new Set([...MUNDANE, ...Object.keys(b)])) out[k] = (+b[k] || 0) + n; return out; };
N.isCrowd = t => !!(t && t.kind === 'npc' && t.crowd0);
N.CROWD_MAX = 40;
/* d = {name, n, skills, gear..., ref, portrait}: the crowd token, ready to drop into the fight */
N.tokFromCrowd = (d, side) => {
  const n = Math.max(1, Math.min(N.CROWD_MAX, d.n | 0));
  const t = N.tokFromNpc({id:d.ref || 'crowd:' + uid('c'), name:d.name || 'Crowd', portrait:d.portrait || null, type:'nameless', skills:{...(d.skills || {})}, aspects:d.aspects || [],
    gearAtk:d.gearAtk, gearRng:d.gearRng, gearAmmo:d.gearAmmo, gearDef:d.gearDef}, side);
  return Object.assign(t, {crowd:n, crowd0:n, stressV:[], stress:[]});
};
N.tokNotice = t => N.tokSkills(t).Notice || 0;
/* turn order: the Notice roll made when the fight started (t.init), Notice itself breaks ties.
   Fights saved before Notice was rolled have no t.init and fall back to plain Notice.
   If the GM picked someone else to go first (combat.lead), they head the order. */
const initOf = t => t.init ?? N.tokNotice(t);
/* the GM can set the order by hand instead (combat.ord, Jake): those ids go in that order, anyone added later after them by Notice */
N.order = (cb = N.G.combat) => {
  const ord = Array.isArray(cb.ord) && cb.ord.length ? cb.ord : null, pos = t => { const i = ord ? ord.indexOf(t.id) : -1; return i < 0 ? 1e6 : i; };
  const o = cb.tokens.filter(t => !t.out && t.zone).map((t,i)=>({t,i})).sort((a,b)=>pos(a.t)-pos(b.t)||initOf(b.t)-initOf(a.t)||N.tokNotice(b.t)-N.tokNotice(a.t)||a.i-b.i).map(x=>x.t);
  const i = cb.lead ? o.findIndex(t => t.id === cb.lead) : -1;
  if (i > 0) o.unshift(o.splice(i, 1)[0]);
  return o;
};
/* gear ratings (0 to 9). gearAtk is the melee weapon (the field kept its old name so every card's rating carries over),
   gearDef the armor, gearAmmo the ranged ammo, gearRng the ranged weapon.
   Melee weapon (Fighting attacks) and ammo (Shooting attacks) add shifts to a hit, armor takes shifts off it
   (see N.cbResolve). The ranged weapon is the only one that changes a roll: it is added to a Shooting attack roll.
   NPC tokens carry their own; a player's character card holds theirs. */
N.tokGear = (t, k) => !t ? 0 : t.kind === 'npc' ? (+t[k] || 0) : (+(N.trialCard?.(t) || N.G.chars[t.ref] || {})[k] || 0);
/* what an attacker's gear does for an attack with this skill: roll = added to the attack roll, hit = shifts added to a hit */
N.atkGear = (t, sk) => sk === 'Fighting' ? {roll:0, hit:N.tokGear(t, 'gearAtk'), hitL:'melee weapon'}
  : sk === 'Shooting' ? {roll:N.tokGear(t, 'gearRng'), rollL:'ranged weapon', hit:N.tokGear(t, 'gearAmmo'), hitL:'ammo'} : {roll:0, hit:0};
/* the catalog items behind an attacker's gear for an attack with this skill (GM device only: players have no catalog):
   the melee weapon(s) for Fighting, the ranged weapon and ammo for Shooting. [{l, it}], it.gm is the GM's note.
   A rating set by hand with nothing equipped behind it gives nothing. Looked up live, so an edited note shows at once. */
N.atkItems = (t, sk) => {
  if (!t || !(N.G.items || []).length) return [];
  const o = t.kind === 'pc' ? N.G.chars[t.ref] : (N.G.npcs || []).find(n => n.id === t.ref);
  if (!o) return [];
  const out = [], add = (l, it) => { if (it) out.push({l, it}); };
  if (sk === 'Fighting') { const mel = N.eqOf(o, 'melee'), two = mel[1] && mel[0].dual && mel[1].dual;
    add(two ? 'Melee weapon 1' : 'Melee weapon', mel[0]); if (two) add('Melee weapon 2', mel[1]); }
  if (sk === 'Shooting') { add('Ranged weapon', N.eqOf(o, 'ranged')[0]); add('Ammo', N.eqOf(o, 'ammo')[0]); }
  return out;
};
/* the fighter whose turn it is. cb.turn is a place in the turn order, and the order changes under it mid-fight (someone
   taken out or back in, a late joiner rolling Notice, a zone deleted): the turn then went to whoever slid into that place.
   So this device remembers whose turn it was (_tid) for the order it saw (_tsig): when the order has changed but nobody moved
   the turn on purpose (cb.turn is what it was, _tturn), the turn stays with that fighter. Never saved (combatOut drops them) */
N.curTok = () => { const cb = N.G.combat; if (cb.phase === 'notice' || N.cbKind() === 'challenge') return null; const o = N.order(); if (!o.length) return null;
  const sig = o.map(t => t.id).join(',');
  if (cb.phase !== 'pick' && cb._tid && cb._tsig !== sig && cb._tturn === cb.turn) { const i = o.findIndex(t => t.id === cb._tid); if (i >= 0) cb.turn = i; }
  const t = o[cb.turn % o.length]; cb._tid = t.id; cb._tsig = sig; cb._tturn = cb.turn; return t; };
N.tokObj = t => { if (t.kind === 'pc') { const c = N.G.chars[t.ref] || {}; const p = N.G.P[c.player]; return {name:c.short || '?', portrait:c.built ? c.portrait : null, color:p?.color || 'var(--accent)'}; }
  const s = N.sideOf(t), tm = s !== 'ally' && s !== 'foe' && N.teams().find(x => x.id === s);
  return {name:t.name, portrait:t.portrait, color:tm ? tm.col : s === 'ally' ? 'var(--c-npc)' : 'var(--c-foe)'}; };
N.tokName = t => t.kind === 'pc' ? (N.G.chars[t.ref]?.short || 'Someone') : t.name;
N.tokStress = t => { if (t.kind === 'pc') { const c = N.trialCard?.(t) || N.G.chars[t.ref]; return c ? {v:c.stressV.phys, s:c.stress.phys} : {v:[], s:[]}; } return {v:t.stressV || [], s:t.stress || []}; };
N.isMine = (t, role) => !!t && t.kind === 'pc' && role !== 'gm' && N.G.P[role]?.char === t.ref;
N.ZCOL = ['#f4c46e','#6fd6c0','#ff9a7e','#a99bff','#9cd36b','#f39ad0'];
N.tokFromNpc = (n, side, label) => {
  const nameless = n.type === 'nameless', v = N.physBoxes(n, nameless);
  return {id:uid('t'), kind:'npc', ref:n.id, name:label || n.name, portrait:n.portrait || null, side, type:n.type || 'supporting', skills:{...(n.skills||{})},
    aspects:[n.hc, ...(n.aspects||[])].filter(Boolean), stressV:v, stress:v.map(()=>false), cons:{...(n.cons||{})}, zone:null, out:false, ...N.tokGearOf(n)};
};
N.tokFromPc = c => ({id:uid('t'), kind:'pc', ref:c.id, zone:null, out:false});

/* ---------------- the Pyramid rule (Jake, 2026-11-15) ----------------
   From +2 up, a level may hold no more skills than the level below it. +1 may outnumber +0, and +0 may outnumber −1.
   Cards that already break it are grandfathered: only a change that makes a level worse than it was counts. */
N.pyrCount = (sk, L) => Object.values(sk || {}).filter(x => +x === L).length;
N.pyrExcess = (sk, L) => Math.max(0, N.pyrCount(sk, L) - N.pyrCount(sk, L - 1));
/* the first level that got worse going from `was` to `now`, or null */
N.pyrCheck = (was, now) => {
  for (let L = 8; L >= 2; L--) if (N.pyrExcess(now, L) > N.pyrExcess(was, L))
    return {L, n:N.pyrCount(now, L), below:N.pyrCount(now, L - 1),
      text:`${N.pyrCount(now, L)} skill${N.pyrCount(now, L) > 1 ? 's' : ''} at ${sgn(L)} ${ladderWord(L)} but only ${N.pyrCount(now, L - 1)} at ${sgn(L - 1)} ${ladderWord(L - 1)}.`};
  return null;
};

/* ---------------- Level Up (Jake, 2026-11-15) ----------------
   The GM gives a PC a Major (4 points) or Minor (2 points) level up: c.lvl = {k, pts, picks, st:'open'|'sent', back?}.
   The player spends the points, sends it to the GM, the GM can edit new stunts, then approves it onto the card. */
N.LVL = {major:['Major level up', 4], minor:['Minor level up', 2]};
N.LVL_OPTS = [
  {t:'up', c:1, l:'Raise a skill by 1', s:'Any skill at +1 or more.'},
  {t:'disc', c:1, l:'Add a discipline', s:'To Fighting, Shooting, Lore or Crafting, if you have the skill.'},
  {t:'swap', c:1, l:'Replace a stunt', s:'Write the new stunt. The GM approves it.'},
  {t:'drop', c:1, l:'Discard a stunt', s:'Gives +1 refresh.'},
  {t:'buy', c:1, l:'New stunt for −1 refresh', s:'Write the stunt. The GM approves it.'},
  {t:'new', c:2, l:'Raise a +0 skill to +1', s:'A skill that isn’t on your card yet.'},
  {t:'ref', c:2, l:'+1 refresh', s:''},
  {t:'magic', c:2, l:'Change a magic’s discipline', s:'A magical skill at +2 or lower.'},
];
N.LVL_DISC = ['Fighting','Shooting','Lore','Crafting'];
N.lvlOpt = t => N.LVL_OPTS.find(o => o.t === t);
N.lvlSpent = lv => (lv.picks || []).reduce((a, p) => a + (N.lvlOpt(p.t)?.c || 0), 0);
/* the card after the picks: skills, disciplines, stunts and refresh */
N.lvlResult = (c, picks) => {
  const skills = {...(c.skills || {})}, disc = JSON.parse(JSON.stringify(c.disc || {})), st = (c.stunts || []).map(x => [...x]);
  let refresh = +c.refresh || 0;
  for (const p of picks || []) {
    if (p.t === 'up') skills[p.k] = Math.min(8, (+skills[p.k] || 0) + 1);
    if (p.t === 'new') skills[p.k] = 1;
    if (p.t === 'disc') disc[p.k] = [...discOf({disc}, p.k).filter(x => x !== p.x), p.x];
    if (p.t === 'magic') disc[p.k] = [p.x];
    if (p.t === 'swap' && st[p.i]) st[p.i] = [p.n || '', p.d || ''];
    if (p.t === 'drop' && st[p.i]) { st[p.i] = null; refresh++; }
    if (p.t === 'buy') { st.push([p.n || '', p.d || '']); refresh--; }
    if (p.t === 'ref') refresh++;
  }
  return {skills, disc, stunts:st.filter(Boolean), refresh};
};
/* stunts already used by a pick (each one can be replaced or discarded once) */
N.lvlStuntUsed = lv => new Set((lv.picks || []).filter(p => p.t === 'swap' || p.t === 'drop').map(p => p.i));
N.lvlLine = (c, p) => {
  const st = i => (c.stunts || [])[i]?.[0] || 'a stunt';
  switch (p.t) {
    case 'up': return `${p.k} ${sgn(p.from)} → ${sgn(p.from + 1)}`;
    case 'new': return `${p.k} +0 → +1`;
    case 'disc': return `${p.k}: new discipline ${p.x}`;
    case 'magic': return `${p.k}: discipline ${p.was || 'none'} → ${p.x}`;
    case 'swap': return `Replace “${st(p.i)}” with “${p.n}”`;
    case 'drop': return `Discard “${st(p.i)}”, +1 refresh`;
    case 'buy': return `New stunt “${p.n}”, −1 refresh`;
    case 'ref': return '+1 refresh';
  }
  return '';
};
/* Scene time of day (Jack, 2026-11-24): the GM can pick one for a scene and change it while it runs.
   It shows under the scene name and tints the screen of that chat (css/tod.css). A scene without one looks as before */
N.TODS = [['dawn','Dawn','sun'],['morning','Morning','sun'],['latemorning','Late morning','sun'],['midday','Midday','sun'],['afternoon','Afternoon','sun'],
  ['lateafternoon','Late afternoon','sun'],['earlyevening','Early evening','sun'],['evening','Evening','moon'],['night','Night','moon'],['latenight','Late night','moon']];
N.todOf = k => N.TODS.find(t => t[0] === k) || null;
N.todName = k => (N.todOf(k) || [])[1] || '';
})();
