"""Rebuild the four Bugfolk for a generated Norne maker page."""
from pathlib import Path
import argparse
import json
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from maker.headfiles import inline, split
VARIANTS = ('strider', 'spined', 'shade', 'longjaw')
START = '/*BUG HEADS*/'
END = '/*END BUG HEADS*/'
ANCHOR = 'function raceExo(B, R) {'
BODY = '// Build one editable surface from the maker'


def make_heads(blender, work):
    assets = {}
    for name in VARIANTS:
        scripts = HERE / 'models' / name
        heads = []
        for lod in ('high', 'low'):
            print(f'Building {name} ({lod})', flush=True)
            subprocess.run([blender, '-b', '-t', '5', '--factory-startup',
                            '--python-exit-code', '1', '-P', str(scripts / 'sculpt.py'),
                            '--', '--' + lod], cwd=work, check=True)
            subprocess.run([sys.executable, str(scripts / 'head.py'), '--' + lod],
                           cwd=work, check=True)
            suffix = '-low' if lod == 'low' else ''
            path = work / f'{name}-head{suffix}.json'
            heads.append(json.loads(path.read_text('utf8')))
        full, low = heads
        full['lod'] = low
        assets[name] = full
    return assets


def once(page, old, new):
    if page.count(old) != 1:
        raise ValueError(f'Maker integration point changed: {old[:80]!r}')
    return page.replace(old, new, 1)


def apply_models(page, assets):
    """Keep upstream changes outside the explicit integration points."""
    if page.count(START) != 1 or page.count(END) != 1:
        raise ValueError('Missing or ambiguous bug head table')
    a = page.index(START) + len(START)
    b = page.index(END, a)
    table = json.loads(page[a:b])
    for name in VARIANTS:
        if name not in table or 'lod' not in assets[name]:
            raise ValueError(f'Invalid head entry for {name}')
        table[name] = assets[name]
    page = page[:a] + json.dumps(table, separators=(',', ':')) + page[b:]
    body = (HERE / 'body.js').read_text('utf8')
    hooks = (HERE / 'maker.patch.txt').read_text('utf8').split('@@ original\n')[1:]
    if BODY in page:
        begin = page.index(BODY)
        page = page[:begin] + page[page.index(ANCHOR, begin):]
        for hook in hooks:
            original, replacement = hook.split('@@ replacement\n')
            page = once(page, replacement, original)
    for hook in hooks:
        original, replacement = hook.split('@@ replacement\n')
        page = once(page, original, replacement)
    page = once(page, ANCHOR, body + ANCHOR)
    return page.rstrip('\n') + '\n\n'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('repo', type=Path)
    parser.add_argument('--blender', default='blender')
    parser.add_argument('--heads-from', type=Path, help='Reuse the four previously built heads from a maker page')
    parser.add_argument('--check', action='store_true', help='Compare without writing')
    args = parser.parse_args()
    path = args.repo / 'maker' / 'index.html'
    page = inline(path)
    if args.heads_from:
        saved = inline(args.heads_from)
        heads = json.loads(saved.split(START, 1)[1].split(END, 1)[0])
    else:
        with tempfile.TemporaryDirectory() as directory:
            heads = make_heads(args.blender, Path(directory))
    # Kenku extend the same surface, clothing masks and head assembly.
    # Restore those hooks around a rebuild of the underlying Bugfolk.
    if '// Crow uses the welded maker surface' in page:
        sys.path.insert(0, str(HERE.parent))
        from kenku.build_app import attach, detach
        result = attach(apply_models(detach(page), heads))
    else:
        result = apply_models(page, heads)
    result = split(result, path, args.check)
    if args.check:
        if result != path.read_text('utf8'):
            raise SystemExit('Generated maker differs from the source build')
    else:
        path.write_bytes(result.encode('utf8'))


if __name__ == '__main__':
    main()
