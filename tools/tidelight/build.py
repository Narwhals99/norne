"""Build a standalone, non-networked table from a Norne checkout.
   python3 tools/tidelight/build.py /path/to/empty/dist
   Does not modify index.html, load sign-in, or install a service worker.
"""
from pathlib import Path
import re
import shutil
import sys
import subprocess
import tempfile

here = Path(__file__).resolve().parent
root = here.parents[1]
out = Path(sys.argv[1]).resolve()
assert root not in [out, *out.parents] or out == root / 'dist'
out.mkdir(exist_ok=True, parents=True)
# Apply the small integration diff in a disposable copy, never in the checkout.
work = tempfile.TemporaryDirectory()
stage = Path(work.name)
for rel in ('index.html','js/core.js','js/app.js','js/sheets.js','js/views.js'):
    (stage / rel).parent.mkdir(parents=True,exist_ok=True)
    shutil.copyfile(root / rel, stage / rel)
subprocess.run(['git','apply','--whitespace=nowarn',str(here/'preset.patch')],cwd=stage,check=True)
for f in ('js/tidelight.js','css/tidelight.css'):
    (stage/f).parent.mkdir(exist_ok=True)
    shutil.copyfile(here/Path(f).name,stage/f)
html = (stage / 'index.html').read_text()
html = html[:html.index('  N.boot(v);')] + '  N.reviewTable(v);\n})();\n</script>\n</body></html>\n'
html = re.sub(r'<link rel="(?:manifest|modulepreload|preconnect)"[^>]*>', '', html)
html = re.sub(r'<link rel="stylesheet" href="https:.*?>', '', html)
html = html.replace('<title>Norne</title>', '''<title>Nörne · Tidelight preview</title>
<meta http-equiv="Content-Security-Policy" content="default-src 'self' blob: data:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self' blob: data:; object-src 'none'; form-action 'none'">
<link rel="icon" href="img/icon-192.png">''')
html = html.replace('<script src="js/sync.js"></script>', '<script src="table.js"></script>').replace('<script src="js/notify.js"></script>', '')
html = html.replace('role:null, dev:', "role:'p1', dev:")
for f in re.findall(r'(?:href|src)="((?:css|js)/[^"]+)"',html):
    src = ((stage / f) if (stage / f).is_file() else (root / f)).read_text()
    target = out / f
    target.parent.mkdir(parents=True,exist_ok=True)
    # Remove the existing account identifiers from the review artifact.
    src = re.sub(r'[\w.+-]+@[\w.-]+\.[a-z]+', 'account@example.invalid', src)
    target.write_text(src)
for f in ['maps/norne.jpg','img/norne-engrave.png','img/sky-sketch-phone.svg','img/sky-sketch-wide.svg',
          'img/icon-192.png','img/bf-eastfork.jpg','art/ui/vellum-night.jpg','art/ui/parchment.jpg',
          'art/ui/seal.svg','art/bg/storm-sea-night.jpg','art/bg/harbor-ship.jpg','art/bg/river-bridge.jpg',
          'js/aikit.js','js/armory.js','js/figkit.js','js/beastkit.js','vendor/three.module.min.js',
          'vendor/three-addons/*.js','art/hair/h*.bin','art/hair/h*.jpg','art/hair/LICENSE-Apache-2.0.txt',
          'art/hair/README.md','models/*.glb','art/pt/*-face.png','art/ui/gerleez/*.svg','CREDITS.md']:
    for path in root.glob(f):
        dest = out / path.relative_to(root)
        dest.parent.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(path,dest)
# Only the local file picker and resize functions. No database module or config.
sync = (root / 'js/sync.js').read_text()
pick = sync[sync.index('N.shrink ='):sync.index('N.storeImg =')]
assert not re.search(r'firebase|fetch\(|\bF\.|dref\(',pick)
(out/'table.js').write_text((here/'table.js').read_text() + '\n(function(){const N=window.N, V=null;\n' + pick + '\n})();\n')
assert all(s not in html for s in ('firebase.js','js/sync.js','N.boot(','serviceWorker.register'))
(out/'index.html').write_text(html)
