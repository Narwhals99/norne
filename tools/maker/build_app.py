"""Final Maker step. Generate the frame protocol, asset recovery and on-demand heads."""
import argparse
from pathlib import Path
from headfiles import inline, region, split

HERE = Path(__file__).resolve().parent


def read(name):
    return (HERE / name).read_text('utf8').strip()


def patch(page):
    def swap(old, new):
        nonlocal page
        if new in page:
            return
        if page.count(old) != 1:
            raise ValueError(f'Missing or ambiguous Maker hook: {old[:70]}')
        page = page.replace(old, new, 1)

    def block(start, end, content):
        nonlocal page
        a, b = region(page, start, end)
        page = page[:a] + '\n' + content + '\n' + page[b:]

    def insert(anchor, name, filename):
        start, end = f'/*{name}*/', f'/*END {name}*/'
        if start not in page:
            swap(anchor, start + '\n' + end + '\n' + anchor)
        block(start, end, read(filename))

    # Keep the Back button available before the module and its dependencies.
    start, end = '<!--MAKER BACK-->', '<!--END MAKER BACK-->'
    if start not in page:
        swap('<script type="module">', start + '\n' + end + '\n<script type="module">')
    block(start, end, read('back.html'))
    swap('<div id="status">Loading model…</div>',
         '<div id="status" role="status">Loading model…</div>\n'
         '<div class="row back-wrap" style="top:calc(54px + env(safe-area-inset-top))">'
         '<button type="button" id="mk-retry" hidden>Retry</button></div>')
    insert('const lzData = {};', 'MAKER HEAD LOADING', 'heads.js')
    insert('let showing = 0;', 'MAKER ASSET LOADING', 'loading.js')
    swap('async function showBody(tag, lod) {\n  const token = ++showing;',
         "function showBody(tag, lod) {\n"
         "  return changing('model', () => prepareBody(tag, lod), () => showBody(tag, lod));\n"
         "}\nasync function prepareBody(tag, lod) {\n  const token = ++showing;")
    swap('  const B = await loadBody(tag, lod);',
         '  await ensureHeads(state.race);\n  const B = await loadBody(tag, lod);')
    for kind, sel in [('Face', 'face[tag]'), ('Hair', 'hairStyle[tag]'), ('Outfit', 'outfit')]:
        swap(f"    try {{ await load{kind}(B, state.{sel}); }} catch (e) {{ console.error(e); state.{sel} = 'none'; }}",
             f"    await load{kind}(B, state.{sel});")
        swap(f"async function set{kind}(id) {{",
             f"function set{kind}(id) {{\n"
             f"  return changing('{kind.lower()}', () => choose{kind}(id), () => set{kind}(id));\n"
             f"}}\nasync function choose{kind}(id) {{")
        swap(f"    try {{ await load{kind}(B, id); }} catch (e) {{ console.error(e); setStatus('Could not load the {kind.lower()}: ' + e.message); return; }}",
             f"    await load{kind}(B, id);")
    swap('function setRace(id) {\n  state.race = raceDef(id).id;',
         "function setRace(id) {\n"
         "  return changing('race', async current => {\n"
         "    if (HEAD_URLS[id]) { setStatus('Loading head…'); await ensureHeads(id); }\n"
         "    if (current()) chooseRace(id);\n"
         "  }, () => setRace(id));\n"
         "}\nfunction chooseRace(id) {\n  state.race = raceDef(id).id;")
    swap('  fitCamera(); snapCamera();\n  window.__viewer =',
         "  fitCamera(); snapCamera();\n  document.querySelector('.hud').inert = false;\n  window.__viewer =")
    swap("main().catch((e) => { console.error(e); setStatus('Could not load the model: ' + e.message); });",
         'window.__makerStarted = true;\nmain().catch(loadError);')
    swap('async function main() {\n', 'async function main() {\n  if (window.__makerMismatch) return;\n')
    swap('function tick() {\n', 'function tick() {\n  if (window.__makerMismatch) return;\n')
    block('/*LOOK SAVE*/', 'const colName = (list, i) =>',
          "// The input belongs to this iframe. Hidden recordings use their own URL payload.\n"
          "const LOOK_IN = BAKE_IN || (() => { try { return JSON.parse(window.frameElement?.norneMaker || 'null'); } catch (e) { return null; } })();")
    block('function lookDirty() {', '/*END LOOK SAVE*/',
          '  return lookSaved === undefined || lookSaved === null || JSON.stringify(lookGet()) !== lookSaved;\n}\n' + read('save.js'))
    block('/*APP SAVE BUTTONS*/', '/*END APP SAVE BUTTONS*/', read('buttons.js'))
    return page


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('repo', type=Path)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    path = args.repo / 'maker' / 'index.html'
    result = split(patch(inline(path)), path, args.check)
    guide = path.with_name('README.md')
    docs = read('README.md') + '\n'
    if args.check:
        if result != path.read_text('utf8') or not guide.exists() or docs != guide.read_text('utf8'):
            raise SystemExit('Run tools/maker/build_app.py to regenerate the Maker')
        print('Maker frame and head assets match')
    else:
        path.write_bytes(result.encode('utf8'))
        guide.write_bytes(docs.encode('utf8'))
