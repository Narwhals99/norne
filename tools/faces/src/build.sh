#!/bin/bash
# Makes the faces and puts them in the maker: tools/faces/src/build.sh [id ...]   (no id: all 18, about a minute)
# Needs Python with requirements.txt and, once, `npm install` in this folder.
set -e
cd "$(dirname "$0")"
export FACES_WORK="${FACES_WORK:-/tmp/norne-faces}"
python3 face.py "$@"
python3 paint.py "$@"
for f in ${@:-$(python3 -c "from characters import C; print(*[c['id'] for c in C])")}; do echo "$FACES_WORK/faces/$f.json"; done | xargs -P4 -n5 sh -c 'node export.mjs "$@" ../../../maker/assets' _
[ $# -gt 0 ] || python3 cage.py        # how beards sit: needs every male face
python3 cast.py
python3 ../build_app.py ../../..
python3 ../../gfx/build_app.py ../../..
