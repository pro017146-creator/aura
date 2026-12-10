#!/bin/sh
# The last light in the hero's studio: dusk through the flacon gathers into AURA on the stone (32 frames x 2). ~40 min.
B="/c/Program Files/Blender Foundation/Blender 5.3/blender.exe"
cd "$(dirname "$0")/.."
rm -rf renders/finale-desktop renders/finale-mobile; mkdir -p renders/finale-desktop renders/finale-mobile
run() { "$B" --background --factory-startup --python blender/scene.py -- "$@" | grep -E "Error"; }
run --hero A --finale --frames 32 --samples 128 --res 1600 1000 --out renders/finale-desktop/fin_#.png
run --portrait --hero A --finale --frames 32 --samples 128 --res 900 1600 --out renders/finale-mobile/fin_#.png
echo ALLDONE
