#!/bin/sh
# Kerf · tool models: run Blender on the rented GPU machine (ssh alias vast-kerf) and bring the results back.
#   ./run.sh review tools_saws saw,ryoba     build those tools from that file, render them, write review/<id>.jpg (photo beside four renders)
#   ./run.sh glb [tools_a,tools_b]           build every tool from every tools_*.py (or from the files named) and write tools.glb + tools.json here
#   ./run.sh tex                             draw the shared maps (textures.py) on the machine and bring them back to tex/
set -e
cd "$(dirname "$0")"
B=/opt/blender-5.1.2-linux-x64/blender
quiet() { grep -v 'vast.ai\|Have fun\|AI agents' || true; }
MODE=$1
if [ "$MODE" = review ]; then
  F=$2; IDS=$3; R=r_${F}_$$
  scp -q lib.py marks.py build.py sheet.py "$F.py" vast-kerf:job/ 2>&1 | quiet
  rsync -aq -e ssh tex/ vast-kerf:job/tex/ 2>&1 | quiet
  [ -d refs ] && rsync -aq -e ssh --exclude='_*' --include='*.jpg' --exclude='*' refs/ vast-kerf:job/refs/ 2>&1 | quiet
  ssh vast-kerf "cd ~/job && flock /tmp/kerf-gpu.lock $B -b --factory-startup --python-exit-code 1 --python build.py -- --files $F --tools $IDS --render out/$R > out/$R.log 2>&1; rc=\$?; \
    grep -E '^TOOL|^BUILT|Error|error:|Traceback|^  File|assert|RENDERED' out/$R.log | tail -40; [ \$rc = 0 ] && python3 sheet.py out/$R refs out/$R/sheets $IDS > /dev/null; exit \$rc" 2>&1 | quiet
  mkdir -p review
  scp -q "vast-kerf:job/out/$R/sheets/*.jpg" review/ 2>&1 | quiet
  ssh vast-kerf "rm -rf ~/job/out/$R" 2>&1 | quiet
  echo "review sheets: $(pwd)/review/{$IDS}.jpg"
elif [ "$MODE" = glb ]; then
  FILES=${2:-$(ls tools_*.py | sed 's/\.py$//' | paste -sd, -)}
  scp -q lib.py marks.py build.py tools_*.py vast-kerf:job/ 2>&1 | quiet
  rsync -aq -e ssh tex/ vast-kerf:job/tex/ 2>&1 | quiet
  ssh vast-kerf "cd ~/job && $B -b --factory-startup --python-exit-code 1 --python build.py -- --files $FILES --glb out/tools.glb > out/glb.log 2>&1; rc=\$?; \
    grep -E '^TOOL|^BUILT|^GLB|^AO|Error|error:|Traceback|^  File|assert' out/glb.log | tail -80; exit \$rc" 2>&1 | quiet
  scp -q vast-kerf:job/out/tools.glb vast-kerf:job/out/tools.json . 2>&1 | quiet
  ls -l tools.glb
elif [ "$MODE" = tex ]; then
  scp -q textures.py marks.py vast-kerf:job/ 2>&1 | quiet
  ssh vast-kerf "cd ~/job && python3 textures.py tex | tail -1" 2>&1 | quiet
  mkdir -p tex && rsync -aq -e ssh --include='*.jpg' --include='*.png' --exclude='*' vast-kerf:job/tex/ tex/ 2>&1 | quiet
else
  echo "usage: ./run.sh review <tools_file> <id,id> | ./run.sh glb [files] | ./run.sh tex"; exit 2
fi
