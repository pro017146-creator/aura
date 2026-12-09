#!/bin/sh
B="/c/Program Files/Blender Foundation/Blender 5.3/blender.exe"
cd "$(dirname "$0")/.."
mkdir -p renders/finale-desktop renders/finale-mobile
"$B" --background --factory-startup --python blender/scene.py -- --finale --frames 32 --samples 128 --res 1600 1000 --out renders/finale-desktop/fin_#.png | grep -E "WROTE|Error"
"$B" --background --factory-startup --python blender/scene.py -- --portrait --finale --frames 32 --samples 128 --res 900 1600 --out renders/finale-mobile/fin_#.png | grep -E "WROTE|Error"
echo ALLDONE
