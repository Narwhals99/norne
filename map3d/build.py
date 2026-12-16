#!/usr/bin/env python3
"""Put a runnable copy of the 3D map together: this folder's page, three.js from the repo's vendor/ folder and the
baked data, which is kept outside this public repo.

Usage: python3 map3d/build.py <data dir> <out dir>"""
import pathlib
import shutil
import sys

DATA = ['world.json', 'height.png', 'ground.jpg', 'mask1.png', 'mask2.png', 'canopy.jpg', 'regions.png', 'light.jpg']
OPTIONAL = ['flags.jpg']                    # flags at the city gates; an older bake has none


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    here = pathlib.Path(__file__).resolve().parent
    data, out = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
    missing = [f for f in DATA if not (data / f).is_file()]
    if missing:
        sys.exit('missing in %s: %s' % (data, ', '.join(missing)))
    for sub in ('js', 'fonts', 'vendor', 'data'):
        (out / sub).mkdir(parents=True, exist_ok=True)
    shutil.copy2(here / 'index.html', out / 'index.html')
    for sub in ('js', 'fonts'):
        for f in sorted((here / sub).iterdir()):
            if f.is_file():
                shutil.copy2(f, out / sub / f.name)
    shutil.copy2(here.parent / 'vendor' / 'three.module.min.js', out / 'vendor' / 'three.module.min.js')
    for f in DATA + [f for f in OPTIONAL if (data / f).is_file()]:
        shutil.copy2(data / f, out / 'data' / f)
    files = [p for p in out.rglob('*') if p.is_file()]
    print('%d files, %.1f MB in %s' % (len(files), sum(p.stat().st_size for p in files) / 1e6, out))


if __name__ == '__main__':
    main()
