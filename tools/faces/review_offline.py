"""Pack the isolated full-detail human turntable for file:// use."""
import base64
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[2]
MAKER = ROOT / 'maker'


def pack():
    html = (MAKER / 'index.html').read_text(encoding='utf8')
    assets, _ = json.JSONDecoder().raw_decode(html.split('const ASSETS = /*ASSETS*/')[1])
    files = set()
    for rig in ('male', 'female'):
        files.add(assets['body'][rig][0])
        files.add(assets['underwear'][rig][0])
        for head in assets['faces'][rig]:
            files.add(head['files'][0])
            for suffix in ['.webp', '-relief.webp']:
                files.add('assets/face-' + head['id'] + suffix)
        for hair in assets['hair'][rig]:
            if hair['id'] not in {'side-swept', 'shaggy', 'tousled-curls', 'warrior-tail',
                                  'short-curly', 'wavy-shoulder', 'ponytail-high',
                                  'braid-long', 'bun-updo', 'pixie-crop', 'long-straight'}:
                continue
            files.add(hair['files'][0])
            for name in ('map', 'normal', 'fadeMap'):
                if hair.get(name):
                    files.add(hair[name])
    data = {url: base64.b64encode((MAKER / url).read_bytes()).decode() for url in sorted(files)}
    imports = {}
    for name, path in {
        'three': ROOT / 'vendor/three.module.min.js',
        'three/addons/controls/OrbitControls.js': MAKER / 'lib/controls/OrbitControls.js',
        'three/addons/loaders/GLTFLoader.js': MAKER / 'lib/loaders/GLTFLoader.js',
        'three/addons/utils/BufferGeometryUtils.js': MAKER / 'lib/utils/BufferGeometryUtils.js',
        'three/addons/libs/meshopt_decoder.module.js': MAKER / 'lib/libs/meshopt_decoder.module.js',
        'study': ROOT / 'tools/faces/review.js',
    }.items():
        js = path.read_text(encoding='utf8').replace('../utils/BufferGeometryUtils.js',
                                                    'three/addons/utils/BufferGeometryUtils.js')
        imports[name] = 'data:text/javascript;base64,' + base64.b64encode(js.encode()).decode()
    html = html[:html.index('<!--APP FONTS-->')] + html[html.index('<!--END APP FONTS-->'):]
    html = html[:html.index('<script type="importmap">')] + '<script type="importmap">' + json.dumps(
        {'imports': imports}) + html[html.index('</script>', html.index('<script type="importmap">')):]
    for needle, replacement in [
        ("import('../tools/faces/review.js')", "import('study')"),
        ('<title>Norne Character Maker</title>', '<title>Norne · Human faces 01</title>'),
        ('const params = new URLSearchParams(location.search);',
         "const params = new URLSearchParams('faceReview&pose=arms_down&hair=side-swept&view=front&gfx=high');"),
        ('const B64 = false;', 'const packed = ' + json.dumps(data) + ';\nconst B64 = true;'),
        ("(await (await fetch(url + '.b64.txt')).text()).trim()", 'packed[url]'),
        (html[html.index("  const r = await fetch(url + '.b64.txt');"):html.index('  const buf = new Uint8Array(s.length);',html.index('async function loadGLB'))],
         '  const s = atob(packed[url]);\n'),
    ]:
        if not needle or html.count(needle) != 1:
            raise ValueError(f'Unexpected Maker hook {needle[:75]}')
        html = html.replace(needle, replacement, 1)
    return html


if __name__ == '__main__':
    Path(sys.argv[1]).write_bytes(pack().encode())
