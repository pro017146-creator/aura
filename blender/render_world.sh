#!/bin/sh
# The chapters and the object in the hero's studio: one day of blinds light on the stone (40 frames, desktop and phone)
# and the flacon turning once (48 frames). ~1.5 h on an RTX 4060 Ti.
B="/c/Program Files/Blender Foundation/Blender 5.3/blender.exe"
cd "$(dirname "$0")/.."
rm -rf renders/day-desktop renders/day-mobile renders/turn
mkdir -p renders/day-desktop renders/day-mobile renders/turn
run() { "$B" --background --factory-startup --python blender/scene.py -- "$@" | grep -E "Error"; }
run --hero A --day --frames 40 --samples 128 --res 1600 1000 --out renders/day-desktop/day_#.png
run --portrait --hero A --day --frames 40 --samples 128 --res 900 1600 --out renders/day-mobile/day_#.png
run --hero A --turn --frames 48 --samples 128 --res 1200 1200 --out renders/turn/turn_#.png
echo ALLDONE
