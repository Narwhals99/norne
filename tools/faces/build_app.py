"""Put the human faces into the generated maker page: python tools/faces/build_app.py <repo> [--check]
Replaces the older portrait step (tools/portraits) and can be run again on its own output."""
import argparse, json
from pathlib import Path
HERE = Path(__file__).resolve().parent
A, Z = '/*HUMAN FACES*/\n', '/*END HUMAN FACES*/\n'
END = 'async function loadFace(B, id) {'
STUBBLE_END = 'function syncBeard() {'
OLD = '// Per-preset dimensions and contours are measured in the unposed FACE_FRAME (mm).'
OLD_STUBBLE = '// Facial hair clipped close to the skin.'
SWAPS = [  # (what the maker has, what it becomes)
    ('  B.faces[id] = ms;', '  await sculptPortrait(B, ms, fd);\n  B.faces[id] = ms;'),
    ("    case 'Sclera': mt.color.set", "    case 'PortraitEye': mt.map = portraitIris(EYES[state.eye][1]); break;\n    case 'Sclera': mt.color.set"),
    ('function applyColours() {\n', 'function applyColours() {\n  portraitBrow.value.set(HAIR[state.hair][1]);\n'),
    ('const bd = beardDefs(B.tag).find', 'const bd = setPortraitStubble(B) ? null : beardDefs(B.tag).find'),
    ('  const face = shape.face || [];\n', "  const elf = m.userData.elf ? elvenFamily(shape) : null, face = elf ? [] : shape.face || [];   /*faces*/\n"),
    ('  const moved = new Uint8Array(nw);\n  let any = false;\n', '  if (elf) elvenInto(B, m, elf, dw, weld);   /*faces*/\n  const moved = new Uint8Array(nw);\n  let any = false;\n'),
    ('  if (fd && B.faces[fd.id]) return B.faces[fd.id].find((m) => /_Head$/.test(m.name)) || null;\n  return B.parts[B.headPart];',
     '  if (fd && B.faces[fd.id]) { const h = B.faces[fd.id].find((m) => /_Head$/.test(m.name)); return h ? h.userData.cage || h : null; }   /*faces*/\n  return B.parts[B.headPart];'),
    ('    const bi = m.userData.bind, g = bi && bi.head.geometry;\n', '    const bi = m.userData.bind, g = bi && bi.head.geometry;\n    if (bi && bi.head.follow) bi.head.follow();   /*faces*/\n'),
    ("'diffuseColor.rgb = mix(uSkin, bh, bcov);'].join", "'if (bcov < 0.42) discard;', 'diffuseColor.rgb = mix(uSkin * 0.8, bh, smoothstep(0.3, 0.75, bcov));'].join"),
]
HUMAN = [
    ('get cur() { return cur; }, ready: true };',
     "get cur() { return cur; }, ready: true };\n  if (params.has('faceReview') && !LOOK_IN) await startFaceReview();"),
    ('goal = shapeOf(r);', "goal = r.id === 'human' && humanPortraits ? HUMAN_SHAPE : shapeOf(r);"),
    ("if (!B.raceNow) B.raceNow = { prop: raceProp('human'), shape: null, amt: 0 };",
     "if (!B.raceNow) B.raceNow = { prop: raceProp('human'), shape: goal?.human ? goal : null, amt: goal?.human ? 1 : 0 };"),
    ('    if (g.userData.shapeKey === shapeKey) continue;',
     "    if (g.userData.shapeKey === shapeKey) continue;\n"
     "    if (R.shape?.human && !m.userData.humanProfile && (R.amt || g.userData.shapeKey === undefined)) continue;"),
    ("const fade = kind === 'head' ? seamFade(R) : null;", "const fade = face.length && kind === 'head' ? seamFade(R) : null;"),
    ('  if (elf) elvenInto(B, m, elf, dw, weld);   /*faces*/',
     '  if (elf) elvenInto(B, m, elf, dw, weld);   /*faces*/\n  if (shape.human && m.userData.humanProfile) humanSculpt(B, m, R, dw);'),
    ('    setShapeOn(B, m, R.shape, kind, R.amt, grp);',
     '    setShapeOn(B, m, R.shape, kind, R.amt, grp);\n    if (m.userData.humanProfile) humanTint(m, R.shape?.human ? R.amt : 0);'),
]
OLD_HOOKS = [
    ('  await sculptPortrait(B,ms,fd);\n', ''),
    ("    case 'PortraitEye': mt.map=portraitIris(mt.userData.eyeId,EYES[state.eye][1]); break;\n", ''),
    ('  portraitBrow.value.set(HAIR[state.hair][1]);\n', ''),
    ('  if (m.userData.portraitBind && elvenFamily(shape)) return g.userData.shapeDeltas[key] = elvenTarget(B, m, elvenFamily(shape));\n', ''),
    ('  syncBeard();\n  syncPortraitSkin();\n', '  syncBeard();\n'),
    ('  if (cur) syncPortraitSkin();\n', ''),
    ('setPortraitStubble(B) ? null : ', ''),
]
def cut(page, a, b):
    i = page.index(a); return page[:i] + page[page.index(b, i):]
def integrate(page, cage):
    def once(old, new):
        nonlocal page
        if page.count(old) != 1: raise SystemExit(f'expected once, found {page.count(old)}: {old[:80]!r}')
        page = page.replace(old, new)
    if A in page:                                    # our own earlier build
        while A in page: i = page.index(A); page = page[:i] + page[page.index(Z, i) + len(Z):]
        if HUMAN[1][1] in page:
            for old, new in HUMAN:
                once(new, old)
        for old, new in SWAPS: once(new, old)
    elif OLD in page:                                # the portrait step this one replaces
        page = cut(page, OLD, END); page = cut(page, OLD_STUBBLE, STUBBLE_END)
        for old, new in OLD_HOOKS: once(old, new)
    js = (HERE / 'face.js').read_text('utf8').replace('/*CAGE*/{}', '/*CAGE*/' + json.dumps(cage, separators=(',', ':')))
    js = (HERE / 'human.js').read_text('utf8') + '\n' + js
    for old, new in SWAPS + HUMAN: once(old, new)
    once(END, A + js + Z + END)
    once(STUBBLE_END, A + (HERE / 'stubble.js').read_text('utf8') + Z + STUBBLE_END)
    # the face lists
    mark = 'const ASSETS = /*ASSETS*/'; i = page.index(mark) + len(mark); assets, n = json.JSONDecoder().raw_decode(page[i:])
    cast = json.loads((HERE / 'cast.json').read_text('utf8'))
    assets['faces'] = {tag: [{'id': c['id'], 'title': c['title'], 'set': 'faces', **({'pitch': c['pitch']} if 'pitch' in c else {}), **({'raceNarrow': c['raceNarrow']} if 'raceNarrow' in c else {}),
                              'files': [f"assets/face-{c['id']}.glb", f"assets/face-{c['id']}-lod.glb"]} for c in cast if c['body'] == tag] for tag in ('male', 'female')}
    return page[:i] + json.dumps(assets) + page[i + n:]
if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__); p.add_argument('repo', type=Path); p.add_argument('--check', action='store_true'); a = p.parse_args()
    f = a.repo / 'maker' / 'index.html'; page = f.read_text('utf8'); out = integrate(page, json.loads((HERE / 'cage.json').read_text('utf8')))
    if a.check:
        if out != page: raise SystemExit('maker/index.html is out of date')
        print('up to date')
    else: f.write_bytes(out.encode('utf8')); print('maker page written')
