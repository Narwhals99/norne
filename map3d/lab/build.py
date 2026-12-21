"""Builds the style comparison page: python3 map3d/lab/build.py <site-data dir> <out dir>"""
import pathlib, re, shutil, subprocess, sys
here = pathlib.Path(__file__).resolve().parent; out = pathlib.Path(sys.argv[2])
subprocess.run([sys.executable, str(here.parent / 'build.py'), sys.argv[1], str(out)], check=True)
shutil.copy(here / 'lab.js', out / 'js' / 'main.js')
p = out / 'index.html'; s = p.read_text(encoding='utf-8')
s = re.sub(r'<button id="title".*?</button>\n', '', s, flags=re.S)
s = re.sub(r'<label id="gfxw">.*?</label>\n', lambda m: (here / 'panel.html').read_text(encoding='utf-8'), s, flags=re.S)
s = s.replace('<title>Nörne in 3D</title>', '<title>Nörne map: style test</title>')
p.write_text(s, encoding='utf-8')
