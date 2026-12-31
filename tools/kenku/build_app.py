"""Build both levels of the fitted Kenku models in a generated Norne maker."""
import argparse
import json
from pathlib import Path
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from maker.headfiles import inline, split
VARIANTS = ('crow', 'rook', 'jay')
SOURCES = ('body.js', 'feathers.js', 'rook.js', 'jay.js')
START = '/*KENKU HEADS*/'
END = '/*END KENKU HEADS*/'
BODY = '// Crow uses the welded maker surface'
ANCHOR = 'function raceExo(B, R) {'


def make_heads(blender, work):
    heads = {}
    for name in VARIANTS:
        model = HERE / 'models' / name
        levels = []
        for detail in ('high', 'low'):
            print(f'Building {name} ({detail})', flush=True)
            flag = '--' + detail
            subprocess.run([blender, '-b', '--factory-startup', '-t', '5',
                            '--python-exit-code', '1', '-P', str(model / 'sculpt.py'),
                            '--', flag], cwd=work, check=True)
            subprocess.run([sys.executable, str(model / 'bill.py'), flag],
                           cwd=work, check=True)
            suffix = '-low' if detail == 'low' else ''
            path = work / f'{name}-head{suffix}.json'
            levels.append(json.loads(path.read_text('utf8')))
        full, low = levels
        full['lod'] = low
        heads[name] = full
    return heads


def head_table(page):
    if page.count(START) != 1 or page.count(END) != 1:
        raise ValueError('Expected one Kenku head table')
    return json.loads(page.split(START)[1].split(END)[0])


def once(page, old, new):
    if page.count(old) != 1:
        raise ValueError(f'Maker integration point changed: {old[:80]!r}')
    return page.replace(old, new, 1)


def hooks():
    text = (HERE / 'maker.patch.txt').read_text('utf8')
    for edit in text.split('@@ original\n')[1:]:
        original, replacement = edit.split('@@ replacement\n')
        yield original, replacement


def detach(page):
    """Restore the shared Bugfolk hooks before regenerating either layer."""
    if BODY not in page:
        return page
    start = page.index(BODY)
    page = page[:start] + page[page.index(ANCHOR, start):]
    for original, replacement in hooks():
        page = once(page, replacement, original)
    return page


def attach(page):
    for original, replacement in hooks():
        page = once(page, original, replacement)
    code = '\n'.join((HERE / name).read_text('utf8') for name in SOURCES)
    if not code.startswith(BODY):
        raise ValueError('Missing Kenku source marker')
    return once(page, ANCHOR, code + '\n' + ANCHOR)


def apply_models(page, heads):
    table = head_table(page)
    for name in VARIANTS:
        if name not in table or 'lod' not in heads[name]:
            raise ValueError(f'Expected both detail levels for {name}')
        table[name] = heads[name]
    a = page.index(START) + len(START)
    b = page.index(END, a)
    page = page[:a] + json.dumps(table, separators=(',', ':')) + page[b:]
    return attach(detach(page))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('repo', type=Path)
    parser.add_argument('--blender', default='blender')
    parser.add_argument('--heads-from', type=Path, help='Reuse the heads from a previous build')
    parser.add_argument('--check', action='store_true', help='Compare without writing')
    args = parser.parse_args()
    path = args.repo / 'maker' / 'index.html'
    page = inline(path)
    if args.heads_from:
        heads = head_table(inline(args.heads_from))
    else:
        with tempfile.TemporaryDirectory() as directory:
            heads = make_heads(args.blender, Path(directory))
    result = apply_models(page, heads)
    result = split(result, path, args.check)
    if args.check:
        if result != path.read_text('utf8'):
            raise SystemExit('Generated maker differs from the Kenku source build')
        print('Kenku build matches')
    else:
        path.write_bytes(result.encode('utf8'))


if __name__ == '__main__':
    main()
