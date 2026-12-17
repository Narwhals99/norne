"""Install Archive Scholar and Briar Mantle on the generated maker."""
from pathlib import Path
import argparse

here = Path(__file__).resolve().parent
start, end = '/*ARCHIVE SCHOLAR*/', '/*END ARCHIVE SCHOLAR*/'
hook = 'async function loadOutfit(B, id) {'
pieces = '  const pieceOf = {};'
archive = "  if (id === 'scholar') scholarTailor(B, meshes);\n"
route = archive + "  if (id === 'briar') briarTailor(B, meshes);\n"


def install(page):
    if start in page:
        if page.count(start) != 1 or page.count(end) != 1 or page.count(archive) != 1:
            raise ValueError('Unexpected scholar block')
        page = page[:page.index(start)] + page[page.index(end)+len(end)+1:]
        page = page.replace(route if route in page else archive, '')
    if page.count(hook) != 1 or page.count(pieces) != 1:
        raise ValueError('Check maker outfit hooks')
    script = '\n'.join((here / name).read_text(encoding='utf8')
                       for name in ('cloth.js','tailor.js','design.js','briar.js','mantle.js'))
    return page.replace(hook, start+'\n'+script+'\n'+end+'\n'+hook).replace(pieces, route+pieces)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('repo', type=Path)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    index = args.repo / 'maker' / 'index.html'
    original = index.read_text(encoding='utf8')
    page = install(original)
    if args.check:
        if page != original:
            raise SystemExit('Rebuild the Scholar and Briar outfits')
        print('Scholar and Briar sources match maker')
    else:
        index.write_bytes(page.encode('utf8'))
