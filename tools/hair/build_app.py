"""Install the procedural cuts in a generated Norne maker."""
from pathlib import Path
import argparse

here = Path(__file__).resolve().parent
start, end = '/*HAIR GUIDES*/', '/*END HAIR GUIDES*/'
load = 'async function loadHair(B, id) {'
anchor = "  const gltf = await loadGLB(hd.files[B.lod ? 1 : 0]);"
route = "  if (hd.groom) return B.hairs[id] = createGroom(B,hd);\n"


def integrate(page):
    if start in page:
        if page.count(start) != 1 or page.count(end) != 1 or page.count(route) != 1:
            raise ValueError('Ambiguous hair hooks')
        page = page[:page.index(start)] + page[page.index(end)+len(end)+1:]
        page = page.replace(route, '')
    if page.count(load) != 1 or page.count(anchor) != 1:
        raise ValueError('Check maker hair loader')
    script = '\n'.join((here / f).read_text(encoding='utf8') for f in
                       ('fiber.js','groom.js','styles.js','fade.js','women.js'))
    return page.replace(load, start+'\n'+script+'\n'+end+'\n'+load).replace(anchor,route+anchor)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('repo', type=Path)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    index = args.repo / 'maker' / 'index.html'
    page = index.read_text(encoding='utf8')
    result = integrate(page)
    if args.check:
        if page != result:
            raise SystemExit('Rebuild the hair step')
        print('Hair code matches the maker')
    else:
        index.write_bytes(result.encode('utf8'))
        print('Installed procedural hair')
