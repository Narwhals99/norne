"""Round-trip the generator's four inline head tables through versioned Maker assets."""
from hashlib import sha256
import json

RACES = {'LIZARD': 'lizardfolk', 'KENKU': 'kenku', 'FISH': 'fishfolk', 'BUG': 'bugfolk'}
MARK = '/*HEAD URLS*/'
END = '/*END HEAD URLS*/'


def region(page, start, end):
    if page.count(start) != 1 or page.count(end) != 1:
        raise ValueError(f'Expected one {start} block')
    a = page.index(start) + len(start)
    return a, page.index(end, a)


def table(page, key):
    return region(page, f'/*{key} HEADS*/', f'/*END {key} HEADS*/')


def inline(path):
    """Accept both a standalone generator page and a shipped split page."""
    page = path.read_text('utf8')
    if MARK not in page:
        return page
    for key, race in RACES.items():
        a, b = table(page, key)
        if page[a:b] != '{}':
            raise ValueError(f'Unexpected inline {race} table')
        raw = (path.parent / 'assets' / f'heads-{race}.json').read_text('utf8')
        page = page[:a] + raw + page[b:]
    return page


def split(page, path, check):
    if MARK not in page:
        return page
    urls, files = {}, {}
    for key, race in RACES.items():
        a, b = table(page, key)
        raw = page[a:b].encode('utf8')
        heads = json.loads(raw)
        if not heads or any('title' not in h for h in heads.values()):
            raise ValueError(f'Incomplete {race} table')
        name = f'assets/heads-{race}.json'
        urls[race] = name + '?v=' + sha256(raw).hexdigest()[:16]
        files[path.parent / name] = raw
        page = page[:a] + '{}' + page[b:]
    a, b = region(page, MARK, END)
    page = page[:a] + json.dumps(urls, separators=(',', ':')) + page[b:]
    for file, raw in files.items():
        if not file.exists() or file.read_bytes() != raw:
            if check:
                raise SystemExit(f'{file.name} is out of date')
            file.write_bytes(raw)
    return page
