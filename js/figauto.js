/* A figure for every fighter in the 3D fights (Jack, 2026-12-15: "when Jake puts NPCs in combat, if they don't have a
   figure designed by Jake, make them one based on their stats. Largely that would be race and weapon only, but you can
   improvise with clothing unless their gear specifies").

   N.fig3d(token) gives the look the 3D fight page dresses the fighter in: {k, l, w, b}
     l  a character maker look (the maker's saved-look format, maker/index.html lookGet): the NPC's own 3D figure if Jake
        made one (n.look3d, the 3D figure button on the NPC card), a player character's saved look (c.look3d), else one
        worked out here from the card: race (and the race's head shapes, skins and build), weapon, armor and clothes in
        the inventory, job, age, Strength, and the old toy figure's body if Jake made one. Seeded by the card's id, so the
        same NPC looks the same in every fight.
     w  the weapon the figure holds and attacks with (the maker's weapon ids, the same as js/armory.js)
     b  the ready-made fighter it stands as until its own figure is made (N.f3dLook)
     k  a key for the look and weapon: the fight page makes each figure once per device (fight/js/figcache.js)
   Creatures the maker can't make (horses, apes, wolves...) get null: they keep a ready-made fighter.
   Players can't read NPC cards, so the GM's device puts the result on the fighter's token (t.l3, js/sync.js). */
(() => {
const N = window.N, G = () => N.G;
const hashS = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const rngOf = seed => { let a = hashS(String(seed)) || 1; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const pick = (r, a) => a[Math.floor(r() * a.length) % a.length];
const wpick = (r, list) => { const tot = list.reduce((s, x) => s + x[1], 0); let u = r() * tot; for (const x of list) { u -= x[1]; if (u <= 0) return x[0]; } return list[list.length - 1][0]; };
const range = (r, a, b) => a + (b - a) * r();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const r2 = v => Math.round(v * 100) / 100;

/* what the character maker has (maker/index.html: RACES, ASSETS, SKINS, HAIR, EYES). A name the maker no longer has
   falls back to its own default there, so an old list here never breaks a figure */
const RACE = {
  human:      {h:[69, 65]},
  elf:        {h:[74, 71]},
  'half-elf': {h:[73, 70]},
  dwarf:      {h:[54, 52]},
  gnome:      {h:[42, 40]},
  goblin:     {h:[46, 44], own:1},
  ogre:       {h:[90, 86]},
  vampire:    {h:[74, 70], own:1, eye:1},
  satyr:      {h:[68, 64]},
  gorgon:     {h:[70, 66], eye:1},
  centaur:    {h:[87, 81]},
  lizardfolk: {h:[73, 69], eye:1, bald:1, build:[-.15, .35], heads:['monitor', 'croc', 'raptor', 'komodo'],
               skins:['Marsh olive', 'Croc green', 'Sand & olive', 'Copper', 'Desert gold', 'Moss & rust', 'Komodo brown'],
               hairs:['Scarlet', 'Macaw blue', 'Flame orange', 'Jungle green', 'Sun gold', 'Jet black']},
  kenku:      {h:[65, 62], eye:1, bald:1, build:[-.35, -.6], heads:['raven', 'crow', 'rook', 'jay'],
               skins:['Raven black', 'Rook purple', 'Hooded crow', 'Jackdaw grey', 'Magpie', 'Rust brown']},
  fishfolk:   {h:[63, 62], eye:1, bald:1, build:[.85, 0], heads:['catfish', 'bullhead', 'trout', 'tuna'],
               skins:['Catfish mud', 'Rainbow trout', 'Tuna blue', 'Pale bullhead', 'Bullhead olive', 'Brook trout', 'Gar silver'],
               hairs:['Rose fin', 'Trout fin', 'Tuna fin', 'Amber fin', 'Dusky fin', 'Blood fin']},
  bugfolk:    {h:[70, 67], eye:1, bald:1, build:[-.55, -.85], heads:['strider', 'spined', 'shade', 'longjaw'],
               skins:['Sand bronze', 'Copper', 'Rust brown', 'Bone & rust', 'Black & gold', 'Plum']}
};
/* a head the race text names ("Crow kenku", "Catfish fishfolk") */
const HEAD_RX = {raven:/raven/, crow:/crow/, rook:/rook/, jay:/\bjay/, monitor:/monitor/, croc:/croc|gator/, raptor:/raptor/, komodo:/komodo/,
  catfish:/catfish/, bullhead:/bullhead/, trout:/trout/, tuna:/tuna/, strider:/strider/, spined:/spine|spiny/, shade:/shade/, longjaw:/long ?jaw|mandible/};
/* the race text Jake writes on a card -> the maker's race. Most specific first */
const RACE_RX = [
  ['half-elf', /\bhalf[- ]?elf|\bhalf[- ]?elven/],
  ['kenku', /kenku|bird ?folk|crow ?folk|raven ?folk|aarakocra|tengu|avian/],
  ['bugfolk', /bug ?folk|insect ?folk|beetle ?folk|mantis ?folk|ant ?folk|thri-?kreen|chitin|weevil ?folk/],
  ['fishfolk', /fish ?folk|merfolk|\bmer(man|men|maid|maids)?\b|sahuagin|locath|triton|deep ?one/],
  ['lizardfolk', /lizard|kobold|saurian|reptil|dragonborn|serpent ?folk|yuan-?ti|croc ?folk/],
  ['gorgon', /gorgon|medusa|\bnagas?\b|lamia/],
  ['centaur', /centaur/],
  ['satyr', /satyr|\bfauns?\b/],
  ['vampire', /vampir|vampyr|dhampir/],
  ['ogre', /\bogres?\b|\btrolls?\b|half-?giant|\bgiants?\b|firbolg/],
  ['goblin', /goblin|hobgoblin|\bimps?\b|gremlin/],
  ['gnome', /gnome|halfling|hobbit/],
  ['dwarf', /dwarf|dwarves|dwarven|duergar/],
  ['elf', /\belf|\belves|\belven|eladrin|\bdrow/],
  ['orc', /\borcs?\b|half-?orc|\borcish/]
];
/* creatures: the maker makes people, so these keep a ready-made fighter */
const CREATURE = /horse|pony|mule|donkey|camel|\bapes?\b|gorilla|monkey|baboon|wolf|wolves|werewolf|\bfox|\bbears?\b|\bdogs?\b|hound|\bcats?\b|lion|tiger|panther|leopard|spider|\brats?\b|boar|\bpigs?\b|\bdragons?\b|wyvern|drake|beast|monster|animal|\bsnakes?\b|serpent|slime|ooze|golem|elemental|\bbirds?\b|eagle|\bowls?\b|hawk|griff?[oi]n|gryphon|shark|whale|\bcrabs?\b|swarm|\bdeer\b|\bstag\b|\belk\b|\bbull\b|\bcow\b|\bgoat\b|\bsheep\b|owlbear|basilisk|hydra|manticore|chimera|wyrm/;

N.fig3dRace = (text, fig) => {
  const s = String(text || '').toLowerCase().trim();
  for (const [id, rx] of RACE_RX) if (rx.test(s)) return id;
  if (s && CREATURE.test(s)) return null;
  if (fig && fig.beast) return null;
  /* nothing written: the old toy figure's race, if Jake made one */
  const fr = fig && String(fig.race || '').toLowerCase();
  if (!s && fr) for (const [id, rx] of RACE_RX) if (rx.test(fr)) return id;
  return 'human';
};

const FEM = /\b(she|her|hers|herself|woman|women|girl|lady|ladies|queen|princess|mother|daughter|sister|wife|matron|priestess|duchess|countess|empress|baroness|witch|mistress|grandmother|aunt|niece|madam|dame|heiress|maiden|widow)\b/gi;
const MAS = /\b(he|him|his|himself|man|men|boy|lord|king|prince|father|son|brother|husband|priest|duke|count|emperor|baron|wizard|grandfather|uncle|nephew|sir|heir|widower)\b/gi;
const bodyOf = (o, r) => {
  const f = o.fig; if (f && /^f/i.test(String(f.body || ''))) return 'female'; if (f && /^m/i.test(String(f.body || ''))) return 'male';
  /* the card's Gender, when set, decides it */
  if (o.gen === 'Female') return 'female'; if (o.gen === 'Male') return 'male';
  const txt = [o.bio, o.job, o.hc, o.trouble, ...(o.aspects || []), o.notes].filter(x => typeof x === 'string').join(' ');
  const fe = (txt.match(FEM) || []).length, ma = (txt.match(MAS) || []).length;
  if (fe > ma) return 'female'; if (ma > fe) return 'male';
  return r() < .55 ? 'male' : 'female';
};
/* all of a card's words that say what they do and wear */
const wordsOf = o => [o.job, o.hc, o.trouble, ...(o.aspects || []), o.bio, o.magic].filter(x => typeof x === 'string').join(' ').toLowerCase();
const rowsOf = (o, t) => [...(o.inv || []), ...((t && t.inv) || [])].filter(r => Array.isArray(r) && r[0]);
const eqFirst = rows => [...rows].sort((a, b) => (N.invX(b).eq ? 1 : 0) - (N.invX(a).eq ? 1 : 0));

const ARMOR_RX = /armou?r|\bmail\b|chainmail|plate|cuirass|breastplate|brigandine|gambeson|hauberk|lamellar|harness/;
const armorOf = rows => eqFirst(rows).map(r => { const it = N.rowItem ? N.rowItem(r) : null, x = N.invX(r), nm = String(r[0]).toLowerCase();
  const isA = (it && N.itemSlot(it) === 'armor') || x.sl === 'armor' || (!it && ARMOR_RX.test(nm) && !/shield|helm/.test(nm));
  return isA ? nm : null; }).find(Boolean) || '';
const clothesOf = rows => rows.filter(r => N.isClothingRow ? N.isClothingRow(r) : false).map(r => String(r[0]).toLowerCase()).join(' ');

/* the outfit and its colour style: the armor or clothes they carry say it; else their job; else something ordinary */
function outfitOf(o, t, r, race){
  const rows = rowsOf(o, t), arm = armorOf(rows), cl = clothesOf(rows), w = wordsOf(o) + ' ' + cl;
  const styles = {traveller:5, rogue:4, fancy:4, 'steel-armor':3, farmer:4, mage:5};
  const sty = (id, i) => ({outfit:id, style:i == null ? Math.floor(r() * styles[id]) : i});
  if (arm) {
    if (/leather|hide|\bfur\b|padded|quilt|gambeson|cloth|silk|wood|bark|bone|ivory/.test(arm) && !/plate|steel|iron/.test(arm)) return sty('rogue', /black|dark|shadow/.test(arm) ? 0 : null);
    return sty('steel-armor', /black|dark|obsidian|shadow|night|death|grim|onyx|\biron\b/.test(arm) ? 1 : /dwarven|bronze|copper|green|warden|ranger|moonstone|scale|chitin|weevil|dragon/.test(arm) ? 2 : 0);
  }
  if (/\brobes?\b/.test(cl)) return sty('mage');
  if (/pirate|corsair|buccaneer/.test(w)) return sty('rogue', 2);
  if (/\bgowns?\b|\bdress\b|doublet|finery|silks?\b/.test(cl)) return sty('fancy');
  if (/\bcloaks?\b|\bhoods?\b|\bmasks?\b/.test(cl) && !/\bking|queen|noble/.test(w)) return sty('rogue', /black|dark|shadow/.test(cl) ? 0 : null);
  if (/\bmage|wizard|witch|sorcer|warlock|magic|arcan|college of|scholar|librar|priest|monk|cleric|shaman|druid|seer|oracle|alchem|enchant|necroman|transfigur|\bspirits?\b/.test(w))
    return sty('mage', /fire|flame|ember|burn/.test(w) ? 1 : /grove|nature|druid|plant|forest|green|growth/.test(w) ? 2 : /frost|ice|cold|snow|water|wave/.test(w) ? 3 : /shadow|dark|necro|death|blood|curse/.test(w) ? 4 : null);
  if (/\bking|queen|prince|noble|\blord\b|\blady\b|duke|duchess|count(ess)?\b|baron|senator|council|president|minister|praetor|ruler|chancellor|aristocrat|courtier|ambassador|governor|merchant prince|heir|senate|speaker of/.test(w)) return sty('fancy');
  if (/chief|warlord|rebel|leader of/.test(w)) return sty('rogue', /dwarf/.test(race) ? 1 : null);
  if (/knight|soldier|\bguard|watchman|sergeant|commander|\bcaptain of the guard|warrior|mercenar|paladin|legion|militia|sentinel|warden|marshal|general\b/.test(w)) return sty('steel-armor', /dwarf/.test(race) ? 2 : null);
  if (/thief|\bspy\b|assassin|rogue|bandit|criminal|broker|smuggl|pirate|cutpurse|\bhunter|ranger|scout|detective|agent|\bmob\b|henchman|outlaw|poacher|burglar|fence\b/.test(w)) return sty('rogue', /thief|spy|assassin|burglar/.test(w) ? 0 : null);
  if (/farm|peasant|crew|sailor|fisher|net-?minder|deck|miner|smith|labou?r|worker|innkeeper|barkeep|tavern|cook|servant|stable|helmsman|\bmate\b|porter|herder|shepherd/.test(w)) return sty('farmer');
  return sty(wpick(r, [['traveller', 4], ['farmer', 2], ['rogue', 2], ['fancy', .5]]));
}

/* the weapon: what they carry (the same pick as the 2D board's figures, N.tokWeapon), the one for their better skill */
const MAKER_W = new Set(['sword', 'shortsword', 'dagger', 'hatchet', 'battleaxe', 'club', 'mace', 'spear', 'staff', 'greatsword', 'waraxe', 'warhammer', 'glaive',
  'knuckles', 'shortbow', 'longbow', 'crossbow', 'sling', 'tknife', 'tstar', 'taxe', 'javelin', 'twodaggers', 'twoswords', 'magicstaff']);
const makerW = a => { if (!a || !a.w) return null;
  if (a.o) { if (a.w === 'dagger' && a.o.w === 'dagger') return 'twodaggers'; if (/sword/.test(a.w) && /sword/.test(a.o.w)) return 'twoswords'; }
  return MAKER_W.has(a.w) ? a.w : null; };
function weaponOf(o, t, r){
  const sk = o.skills || {}, shoot = (sk.Shooting || 0) > (sk.Fighting || 0);
  const tw = (s) => { try { return t && N.tokWeapon ? makerW(N.tokWeapon(t, s)) : null; } catch (e) { return null; } };
  const mel = tw('Fighting'), rng = tw('Shooting');
  if (shoot ? rng : mel) return shoot ? rng : mel;
  if (mel || rng) return mel || rng;
  /* nothing in the inventory: what their job suggests */
  const w = wordsOf(o);
  if (o.magic && (sk.Fighting || 0) < 2) return 'magicstaff';
  if (/\bguard|watch|militia|pike|sentinel|soldier|legion/.test(w)) return 'spear';
  if (/hunter|ranger|scout|archer|poacher|bowman/.test(w)) return 'shortbow';
  if (/thief|\bspy\b|assassin|criminal|rogue|broker|cutpurse|burglar|smuggl/.test(w)) return 'dagger';
  if (/brawler|boxer|pugilist|\bthug|bouncer|fist/.test(w)) return 'knuckles';
  if (/knight|captain|commander|noble|\blord|king|prince|duel/.test(w)) return 'sword';
  if (/farm|peasant|crew|sailor|smith|miner|labou?r|woodcut|lumber/.test(w)) return pick(r, ['club', 'hatchet']);
  if (shoot) return 'shortbow';
  return wpick(r, [['sword', 3], ['shortsword', 3], ['hatchet', 2], ['club', 2], ['spear', 2], ['dagger', 2], ['mace', 1], ['battleaxe', 1]]);
}

const FACES = {
  male: {all:['hero', 'lad', 'sunny', 'noble', 'stern-veteran', 'brawler', 'hawk-noble', 'md-scoundrel'], old:['grizzled-elder', 'stern-veteran'], young:['lad', 'sunny', 'hero'], rough:['md-scoundrel', 'brawler', 'stern-veteran']},
  female: {all:['fc-rose', 'fc-bright', 'fc-heroine', 'fc-gentle', 'fc-spark', 'fc-warden', 'fc-veteran', 'fc-inquisitor'], old:['fc-matron', 'fc-veteran', 'fc-inquisitor'], young:['fc-spark', 'fc-bright', 'fc-rose', 'fc-warden'], rough:['fc-veteran', 'fc-inquisitor', 'fc-warden']}
};
const HAIRS = {male:['short-crop', 'buzz-cut', 'undercut', 'warrior-tail', 'tousled-curls', 'side-swept', 'shaggy', 'short-curly'], female:['wavy-shoulder', 'pixie-crop', 'long-straight', 'ponytail-high', 'braid-long', 'bun-updo']};
const BEARDS = ['stubble', 'short', 'goatee', 'trimmed', 'full', 'van-dyke', 'braided'];
const SKIN_W = {
  human: [['Porcelain', 1], ['Fair', 3], ['Light', 3], ['Olive', 3], ['Tan', 2], ['Brown', 2], ['Deep', 1.5]],
  elf: [['Porcelain', 2], ['Fair', 3], ['Light', 2], ['Olive', 1], ['Tan', .5]],
  dwarf: [['Fair', 2], ['Light', 3], ['Olive', 2], ['Tan', 2], ['Brown', 1]],
  ogre: [['Olive', 1], ['Tan', 1], ['Brown', 1], ['Ash grey', 1.2], ['Moss', 1.2], ['Dusk blue', .6]],
  orc: [['Moss', 3], ['Ash grey', 1], ['Olive', .5]]
};
const HAIRCOL_W = {
  human: [['Black', 3], ['Dark brown', 4], ['Brown', 4], ['Auburn', 1.5], ['Blond', 2]],
  elf: [['Black', 2], ['Dark brown', 1], ['Brown', 1], ['Auburn', 1], ['Blond', 3], ['Silver', 1.5]],
  dwarf: [['Black', 2], ['Dark brown', 3], ['Brown', 3], ['Auburn', 3], ['Blond', 1]]
};
const EYE_W = [['Brown', 4], ['Hazel', 2], ['Green', 2], ['Blue', 2.5], ['Grey', 1.5], ['Grey-green', 1], ['Amber', .5]];

/* a look for the maker from a card (an NPC card, a player's card or a token with no card) */
N.fig3dAuto = (o, t, seed) => {
  const race0 = N.fig3dRace(o.race, o.fig); if (!race0) return null;
  const orc = race0 === 'orc', race = orc ? 'human' : race0, R = RACE[race] || RACE.human;
  const r = rngOf('fig3d:' + (seed || o.id || o.name || ''));
  const body = bodyOf(o, r), male = body === 'male', w = wordsOf(o);
  const age = parseInt(o.age, 10), old = age >= 55 || /\b(old|elder|aged|ancient|grey-?haired|grizzled|veteran)\b/.test(w), young = age > 0 && age <= 20;
  const rough = /bandit|thug|brawler|pirate|criminal|mob|henchman|outlaw|mercenar|scar/.test(w);
  const F = FACES[body], face = pick(r, old ? F.old : young ? F.young : rough && r() < .6 ? F.rough : F.all);
  const L = {v:1, body, race, ropt:{}, head3:null, face, hair:'none', beard:'none', mood:'', ...outfitOf(o, t, r, race), wear:{},
    skin:null, eye:null, hairCol:null, under:'Linen', weight:0, muscle:0, height:null, headSize:115, stance:null, auto:1};
  L.style = {[L.outfit]:L.style};
  /* head shape for the races that have several: the one the race text names, else any */
  if (R.heads) { const s = String(o.race || '').toLowerCase(); L.head3 = R.heads.find(h => HEAD_RX[h] && HEAD_RX[h].test(s)) || pick(r, R.heads); }
  if (!R.bald) {
    L.hair = male ? (old && r() < .35 || race === 'dwarf' && r() < .25 ? 'none' : pick(r, HAIRS.male)) : pick(r, HAIRS.female);
    const bp = {dwarf:.95, gnome:.45, satyr:.5, ogre:.4, human:.45, centaur:.45, vampire:.2, goblin:.1, elf:.05, 'half-elf':.25}[race] ?? .3;
    if (male && r() < (old ? Math.max(bp, .7) : bp)) L.beard = race === 'dwarf' ? wpick(r, [['braided', 3], ['full', 3], ['trimmed', 1], ['short', 1]]) : pick(r, BEARDS);
    L.hairCol = old && r() < .75 ? 'Silver' : wpick(r, HAIRCOL_W[race] || HAIRCOL_W[race === 'half-elf' ? 'elf' : race === 'gnome' ? 'dwarf' : 'human'] || HAIRCOL_W.human);
  } else if (R.hairs) L.hairCol = pick(r, R.hairs);
  if (R.skins) L.skin = pick(r, R.skins);
  else if (!R.own) L.skin = wpick(r, SKIN_W[orc ? 'orc' : race] || SKIN_W[race === 'half-elf' ? 'elf' : race === 'gnome' ? 'dwarf' : 'human'] || SKIN_W.human);
  if (!R.eye) L.eye = race === 'elf' && r() < .3 ? pick(r, ['Violet', 'Green', 'Amber']) : wpick(r, EYE_W);
  /* build: the race's own, then Strength (Jake's stress skill) makes them bulkier */
  const str = +((o.skills || {}).Strength || (o.skills || {}).Physique || 0), b0 = R.build || [0, 0], k = R.build ? .5 : 1;
  L.muscle = r2(clamp(b0[1] + k * (-.3 + .15 * str) + range(r, -.15, .15) + (orc ? .35 : 0), -1, 1));
  L.weight = r2(clamp(b0[0] + k * range(r, -.45, .55) + (old ? .12 : 0), -1, 1));
  L.height = Math.round(R.h[male ? 0 : 1] + range(r, -1, 1) * (race === 'human' ? 3.5 : 2) + (orc ? 3 : 0));
  L.mood = wpick(r, [['', 6], ['Cocky', 1.5], ['Sly', 1.5], ['Happy', .5], ['Sad', .5]]);
  return L;
};

const G3 = () => G();
const cardOf = t => { const g = G3(); return t.kind === 'pc' ? g.chars[t.ref] : (g.npcs || []).find(n => n.id === t.ref); };
/* the fighter's look in the 3D fight (see the top of this file) */
N.fig3d = t => {
  if (!t) return null;
  const card = cardOf(t);
  if (!card) { if (t.l3 && t.l3.k && t.l3.l) return t.l3;   /* a player's device: what the GM's device worked out */
    return G3().role === 'gm' ? N.fig3dLoose(t) : null; }   /* the GM's extra with no card: from its name and race */
  const o = t.kind === 'pc' || t.type !== 'nameless' || !t.name || t.name === card.name ? card : {...card, name:t.name};
  const own = card.look3d && typeof card.look3d === 'object' ? card.look3d : null;
  const l = own || N.fig3dAuto(o, t, t.kind === 'npc' && t.type === 'nameless' && t.name !== card.name ? card.id + ':' + t.name : card.id);
  if (!l) return null;
  const w = weaponOf(o, t, rngOf('fig3dw:' + card.id)) || 'sword';
  return {k:'v1-' + hashS(JSON.stringify([l, w])).toString(36) + '-' + hashS(JSON.stringify([w, l])).toString(36), l, w, b:N.f3dLook ? N.f3dLook(t) : 'rogue'};
};
/* a token with no card (an extra the GM typed in for one fight): its name and race say it all */
N.fig3dLoose = t => { if (!t || cardOf(t)) return null;
  const o = {id:t.id, name:t.name, race:t.race || t.frace || '', inv:t.inv || [], skills:t.skills || {}, fig:t.fig};
  const l = N.fig3dAuto(o, t, t.id); if (!l) return null; const w = weaponOf(o, t, rngOf('fig3dw:' + t.id)) || 'sword';
  return {k:'v1-' + hashS(JSON.stringify([l, w])).toString(36) + '-' + hashS(JSON.stringify([w, l])).toString(36), l, w, b:N.f3dLook ? N.f3dLook(t) : 'rogue'}; };
})();
