"""Generate the humanoid faces for a Norne maker build, including portrait maps."""
import argparse
import json
from pathlib import Path
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
START = '// Per-preset dimensions and contours are measured in the unposed FACE_FRAME (mm).'
END = 'async function loadFace(B, id) {'
STUBBLE_START = '// Facial hair clipped close to the skin.'
STUBBLE_END = 'function syncBeard() {'
STUBBLE_SWITCH = 'setPortraitStubble(B) ? null : '
ELVEN_HOOKS = (
    ('  if (g.userData.shapeDeltas[key]) return g.userData.shapeDeltas[key];\n',
     '  if (m.userData.portraitBind && elvenFamily(shape)) return g.userData.shapeDeltas[key] = elvenTarget(B, m, elvenFamily(shape));\n'),
    ('  syncBeard();\n', '  syncPortraitSkin();\n'),
    ('  for (const mt of faceMats) tint(mt);\n', '  if (cur) syncPortraitSkin();\n'),
)
HOOKS = (
    ('  B.faces[id] = ms;', '  await sculptPortrait(B,ms,fd);\n'),
    ("    case 'Sclera': mt.color.set",
     "    case 'PortraitEye': mt.map=portraitIris(mt.userData.eyeId,EYES[state.eye][1]); break;\n"),
    ("function applyColours() {\n", '  portraitBrow.value.set(HAIR[state.hair][1]);\n'),
)


def integrate(page, profiles):
    def once(old, new):
        nonlocal page
        if page.count(old) != 1:
            raise ValueError(f'Expected one maker hook matching {old[:75]!r}')
        page = page.replace(old, new, 1)

    # Remove only our own prior block and hooks when regenerating in place.
    if START in page:
        if page.count(START) != 1 or page.count(END) != 1:
            raise ValueError('Ambiguous portrait section')
        a = page.index(START)
        b = page.index(END, a)
        if not page[a:b].rstrip().endswith('g.setIndex(faces);\n}'):
            raise ValueError('Unexpected code before loadFace. Check the template.')
        page = page[:a] + page[b:]
        if ELVEN_HOOKS[0][1] in page:
            for anchor, extra in ELVEN_HOOKS:
                once(anchor + extra, anchor)
        for anchor, extra in HOOKS:
            once(extra, '')
        if STUBBLE_START in page:
            if page.count(STUBBLE_START) != 1 or page.count(STUBBLE_END) != 1:
                raise ValueError('Ambiguous stubble section')
            a = page.index(STUBBLE_START)
            b = page.index(STUBBLE_END, a)
            if not page[a:b].rstrip().endswith('return !!map;\n}'):
                raise ValueError('Unexpected code before syncBeard. Check the template.')
            page = page[:a] + page[b:]
            once(STUBBLE_SWITCH, '')

    script = '\n'.join((HERE / name).read_text('utf8')
                       for name in ('portrait-face.js', 'elven.js', 'surface.js', 'refine.js'))
    if script.count('/*FACES_DATA*/') != 1:
        raise ValueError('Missing face definition marker')
    script = script.replace('/*FACES_DATA*/', json.dumps(profiles, separators=(',', ':')))
    for anchor, extra in HOOKS:
        once(anchor, anchor + extra if anchor.startswith('function ') else extra + anchor)
    for anchor, extra in ELVEN_HOOKS:
        once(anchor, anchor + extra)
    once(END, script + '\n' + END)
    beard = 'beardDefs(B.tag).find'
    once('const bd = ' + beard, 'const bd = ' + STUBBLE_SWITCH + beard)
    once(STUBBLE_END, (HERE / 'stubble.js').read_text('utf8') + '\n' + STUBBLE_END)
    return page


def build(args):
    from PIL import Image

    maker = args.repo / 'maker'
    index = maker / 'index.html'
    page = index.read_text('utf8')
    start = page.index('const ASSETS = /*ASSETS*/') + len('const ASSETS = /*ASSETS*/')
    assets, _ = json.JSONDecoder().raw_decode(page[start:])
    ids = {f['id'] for entries in assets['faces'].values() for f in entries}
    landmarks = json.loads((HERE / 'landmarks.json').read_text('utf8'))
    styles = json.loads((HERE / 'styles.json').read_text('utf8'))
    if ids != set(landmarks) or ids != set(styles):
        raise ValueError('Check the profile and landmark lists against the maker face presets')
    for name, data in landmarks.items():
        data['profile'] = styles[name]
    result = integrate(page, landmarks)
    outputs = {}
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run([args.numpy_python, str(HERE / 'paint.py'), tmp], check=True)
        for name in (prefix + key for prefix in ('', 'elf-', 'half-elf-') for key in landmarks):
            path = maker / 'assets' / f'portrait-{name}.webp'
            raw = (Path(tmp) / f'{name}.rgba').read_bytes()
            im = Image.frombytes('RGBA', (768, 832), raw)
            out = Path(tmp) / path.name
            im.save(out, 'WEBP', method=5, quality=91)
            outputs[path] = out.read_bytes()
    if args.check:
        mismatches = [p for p, v in outputs.items() if not p.exists() or p.read_bytes() != v]
        if page != result:
            mismatches.append(index)
        if mismatches:
            raise SystemExit('Out of date: ' + ', '.join(str(p) for p in mismatches))
    else:
        for path, content in outputs.items():
            path.write_bytes(content)
        index.write_bytes(result.encode('utf8'))
    print(f'{"Verified" if args.check else "Generated"} maker and {len(outputs)} face textures')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('repo', type=Path)
    parser.add_argument('--numpy-python', default=sys.executable, help='Python interpreter with NumPy')
    parser.add_argument('--check', action='store_true', help='Test reproducibility without writing to the repo')
    build(parser.parse_args())

