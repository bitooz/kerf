#!/bin/sh
# Kerf · tool models: the whole pass, on the rented GPU machine (ssh alias vast-kerf): build every tool from every tools_*.py,
# render each from four sides (models/review/tiles/<id>_<0-3>.jpg, for the contact sheet), bake the shade into the vertices,
# write models/tools.glb, and pack it into public/toolpack.js.   ./final.sh [norender]
set -e
cd "$(dirname "$0")"
B=/opt/blender-5.1.2-linux-x64/blender
quiet() { grep -v 'vast.ai\|Have fun\|AI agents' || true; }
FILES=$(ls tools_*.py | sed 's/\.py$//' | paste -sd, -)
R="--render out/final"; [ "$1" = norender ] && R=""
scp -q lib.py marks.py build.py tools_*.py vast-kerf:job/ 2>&1 | quiet
rsync -aq -e ssh tex/ vast-kerf:job/tex/ 2>&1 | quiet
ssh vast-kerf "cd ~/job && rm -rf out/final && $B -b --factory-startup --python-exit-code 1 --python build.py -- --files $FILES $R --glb out/tools.glb > out/final.log 2>&1; rc=\$?; \
  grep -E '^TOOL|^BUILT|^GLB|^AO|^RENDERED|Error|error:|Traceback|^  File|assert' out/final.log | tail -90; exit \$rc" 2>&1 | quiet
ssh vast-kerf "grep -q '^GLB' ~/job/out/final.log" 2>/dev/null || { echo 'the build failed: nothing was packed'; exit 1; }
scp -q vast-kerf:job/out/tools.glb vast-kerf:job/out/tools.json . 2>&1 | quiet
if [ -n "$R" ]; then mkdir -p review/tiles && rsync -aq -e ssh --include='*.jpg' --exclude='*' vast-kerf:job/out/final/ review/tiles/ 2>&1 | quiet; fi
node pack.mjs
