#!/bin/sh
# New hero: a dark paper room cut by one blade of sun; 24 positions of the blade (cursor + intro). ~1 h on an RTX 4060 Ti.
B="/c/Program Files/Blender Foundation/Blender 5.3/blender.exe"
cd "$(dirname "$0")/.."
mkdir -p renders/blade-desktop renders/blade-mobile
run() { "$B" --background --factory-startup --python blender/scene.py -- "$@" | grep -E "WROTE|Error"; }
run --concept A --frames 24 --samples 128 --res 1920 1200 --out renders/blade-desktop/sun_#.png
run --portrait --concept A --frames 24 --samples 128 --res 1080 1920 --out renders/blade-mobile/sun_#.png
echo ALLDONE
