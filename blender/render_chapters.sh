#!/bin/sh
# Chapter sequences: one day (morning -> noon -> dusk) for desktop and phone, and a 360 turn of the flacon. ~1.5 h.
B="/c/Program Files/Blender Foundation/Blender 5.3/blender.exe"
cd "$(dirname "$0")/.."
mkdir -p renders/day-desktop renders/day-mobile renders/turn
"$B" --background --factory-startup --python blender/scene.py -- --day --frames 40 --samples 160 --res 1600 1000 --out renders/day-desktop/day_#.png
"$B" --background --factory-startup --python blender/scene.py -- --portrait --day --frames 40 --samples 160 --res 900 1600 --out renders/day-mobile/day_#.png
"$B" --background --factory-startup --python blender/scene.py -- --turntable --frames 48 --samples 160 --res 1200 1200 --out renders/turn/turn_#.png
echo ALLDONE
