"""tools/gfx/build_app.py <repo> [--check]: the character maker follows the app's graphics levels (Jack, 2026-12-16).

Norne opens the maker in a frame as maker/?gfx=<level>&gq=sharp:3,aa:1,shadow:2,models:1,hair:2 (js/app.js N.makerFrame, the
levers from Settings > Graphics, js/gfx.js). This step makes the maker read them:
  - /*GFX*/ (after the address is read): the level's own levers, with the ones in gq laid over them. Without gfx in the
    address (the preview, the fighters' bake) the maker is as it was: 2x sharpness, smooth edges, soft shadows, full models,
  - Sharpness Low..Max (1..5) caps the picture's pixels per CSS pixel at 1x, 2x, 2x, 2x, 3x (the app's N.GFX_SHARP.maker:
    2x on Medium and High, as before levels), Smooth edges switches antialiasing,
  - Shadows under the key light: off, or soft with a 2048 map (Hard and Soft: one figure, so soft costs next to nothing and
    is what the maker always drew), or soft and fine with a 4096 map,
  - Character models Light loads the light model files (the same as the Phone LOD testing tool, which still flips it).
  - Hair detail Coarse..Full (0..3) is read by the procedural hair (tools/hair/women.js portraitHairDetail, GFX.hair).
The register of what each level turns on is in docs/graphics-levels.md.

It patches the checked-in maker/index.html in place and can be re-run (it swaps its own blocks). Run it before tools/maker/build_app.py, after the
maker generator and the Bugfolk, portrait, Kenku, figshot and figbake steps:
    python3 tools/gfx/build_app.py .          # patch maker/index.html
    python3 tools/gfx/build_app.py . --check  # say whether it is up to date
"""
import sys, os, re
repo = sys.argv[1]
check = '--check' in sys.argv
path = os.path.join(repo, 'maker', 'index.html')
s = open(path, encoding='utf-8').read()
orig = s

GFX = r'''/*GFX*/
// graphics levels (the app's Settings > Graphics; tools/gfx/build_app.py): maker/?gfx=<level>&gq=sharp:3,aa:1,shadow:2,models:1,hair:2.
// Without them (the preview, the fighters' bake) it is as it always was
const GFX = (() => {
  const AT = { low: { sharp: 1, aa: 0, shadow: 0, models: 0, hair: 0, outfit: 0 }, medium: { sharp: 2, aa: 1, shadow: 1, models: 1, hair: 1, outfit: 1 },
    high: { sharp: 3, aa: 1, shadow: 2, models: 1, hair: 2, outfit: 2 }, extra: { sharp: 4, aa: 1, shadow: 2, models: 1, hair: 3, outfit: 3 },
    max: { sharp: 5, aa: 1, shadow: 3, models: 1, hair: 3, outfit: 3 } };
  const g = { ...(AT[params.get('gfx')] || AT.high) };
  for (const kv of (params.get('gq') || '').split(',')) { const [k, v] = kv.split(':'); if (k in g && v !== '' && Number.isFinite(+v)) g[k] = +v; }
  g.ratio = [1, 2, 2, 2, 3][Math.max(1, Math.min(5, Math.round(g.sharp) || 3)) - 1]; g.shadow = Math.max(0, Math.min(3, Math.round(g.shadow)));
  return g;
})();
/*END GFX*/
'''
ANCHOR = 'const params = new URLSearchParams(location.search);\n'
if '/*GFX*/' in s:
    s = re.sub(r'/\*GFX\*/.*?/\*END GFX\*/\n', lambda m: GFX, s, count=1, flags=re.S)
else:
    assert s.count(ANCHOR) == 1, 'address line not found'
    s = s.replace(ANCHOR, ANCHOR + GFX, 1)

def swap(old, new):
    global s
    if new in s:
        return
    assert s.count(old) == 1, 'not found: ' + old[:70]
    s = s.replace(old, new, 1)

swap("const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });\n"
     "renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));\n",
     "const renderer = new THREE.WebGLRenderer({ canvas, antialias: !!GFX.aa, alpha: true, preserveDrawingBuffer: true });   /*GFX aa*/\n"
     "renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, GFX.ratio));   /*GFX sharp*/\n")
swap("renderer.shadowMap.enabled = true;\nrenderer.shadowMap.type = THREE.PCFSoftShadowMap;\n",
     "renderer.shadowMap.enabled = GFX.shadow > 0;   /*GFX shadow*/\nrenderer.shadowMap.type = THREE.PCFSoftShadowMap;\n")
swap("key.shadow.mapSize.set(2048, 2048);\n",
     "key.shadow.mapSize.setScalar(GFX.shadow >= 3 ? 4096 : 2048);   /*GFX shadow map*/\n")
swap("lod: params.has('lod'),", "lod: params.has('lod') || GFX.models === 0,")

if check:
    print('maker/index.html is', 'up to date' if s == orig else 'NOT up to date: run tools/gfx/build_app.py')
    sys.exit(0 if s == orig else 1)
if s != orig:
    open(path, 'w', encoding='utf-8').write(s)
print('maker/index.html', 'patched' if s != orig else 'already up to date', len(s), 'bytes')
