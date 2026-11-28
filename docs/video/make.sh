#!/bin/sh
# Kerf · cuts the frames docs/video/record.mjs filmed into docs/media/kerf-demo.mp4 (1280 x 720, about 30 s) and the README's GIF.
#   sh docs/video/make.sh /path/to/frames
# The clip opens on the finished dragon-house front turning (a sweep across its front at 1.5 x), then the agent's whole build
# squeezed into 12 s, then the lesson (a board sawn to a pencil line with the mouse) at 2.5 x, and the closing card at its own pace.
set -e
F=${1:?frames dir}; cd "$(dirname "$0")/../.."; OUT=docs/media; mkdir -p $OUT
L0=${L0:-75}; L1=${L1:-705}                      # the lesson frames used (30 a second as filmed)
NA=$(ls "$F/agent" | wc -l | tr -d ' ')
# the agent take holds the build (6 a second) and then the orbit and the card (30 a second): agent.json gives where each frame was taken
read NB NE <<EOF2
$(python3 -c "
import json,sys; t=json.load(open('$F/agent.json'))['times']
b=next(i for i in range(1,len(t)-30) if all(t[j+1]-t[j]<0.08 for j in range(i,i+30)))      # where frames start coming 30 a second: the orbit
print(b, len(t)-105)                                             # the last 3.5 s are the card
")
EOF2
AF=$(python3 -c "print(round($NB/12, 3))")
echo "orbit $NB-$NE · build 0-$NB at $AF fps · lesson $L0-$L1 · card $NE-$NA"
ffmpeg -loglevel error -y \
  -framerate 75 -start_number $L0 -i "$F/lesson/%05d.jpg" \
  -framerate $AF -i "$F/agent/%05d.jpg" \
  -framerate 45 -start_number $NB -i "$F/agent/%05d.jpg" \
  -framerate 30 -start_number $NE -i "$F/agent/%05d.jpg" \
  -filter_complex "
    [0]trim=end_frame=$((L1 - L0)),fps=30,setpts=PTS-STARTPTS,fade=in:d=0.4,fade=out:st=$(python3 -c "print(($L1-$L0)/75-0.3)"):d=0.3[a];
    [1]trim=end_frame=$NB,fps=30,setpts=PTS-STARTPTS,fade=in:d=0.3,fade=out:st=$(python3 -c "print($NB/$AF-0.3)"):d=0.3[b];
    [2]trim=end_frame=$((NE - NB)),fps=30,setpts=PTS-STARTPTS,fade=in:d=0.5,fade=out:st=$(python3 -c "print(($NE-$NB)/45-0.3)"):d=0.3[c];
    [3]fps=30,setpts=PTS-STARTPTS,fade=in:d=0.4[d];
    [c][b][a][d]concat=n=4:v=1,format=yuv420p[v]" \
  -map "[v]" -c:v libx264 -preset slow -crf 21 -movflags +faststart -r 30 $OUT/kerf-demo.mp4
ffmpeg -loglevel error -y -i $OUT/kerf-demo.mp4 -vf "fps=${GIF_FPS:-8},scale=${GIF_W:-520}:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=${GIF_COLORS:-128}:stats_mode=diff[p];[s1][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle" $OUT/kerf-demo.gif
ls -l $OUT/kerf-demo.mp4 $OUT/kerf-demo.gif; ffprobe -v error -show_entries format=duration -of csv=p=0 $OUT/kerf-demo.mp4
