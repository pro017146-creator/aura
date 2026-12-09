#!/bin/sh
# Every sequence the site uses: hero (cursor = sun), one day for the chapters, 360 turn of the flacon. ~2 h on an RTX 4060 Ti.
B="/c/Program Files/Blender Foundation/Blender 5.3/blender.exe"
cd "$(dirname "$0")/.."
rm -rf renders/desktop renders/mobile renders/day-desktop renders/day-mobile renders/turn
mkdir -p renders/desktop renders/mobile renders/day-desktop renders/day-mobile renders/turn
run() { "$B" --background --factory-startup --python blender/scene.py -- "$@" | grep -E "WROTE|Error"; }
run --frames 24 --samples 128 --res 1920 1200 --out renders/desktop/sun_#.png
run --portrait --frames 24 --samples 128 --res 1080 1920 --out renders/mobile/sun_#.png
run --day --frames 40 --samples 128 --res 1600 1000 --out renders/day-desktop/day_#.png
run --portrait --day --frames 40 --samples 128 --res 900 1600 --out renders/day-mobile/day_#.png
run --turntable --frames 48 --samples 128 --res 1200 1200 --out renders/turn/turn_#.png
echo ALLDONE
