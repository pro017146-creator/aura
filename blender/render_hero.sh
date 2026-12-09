#!/bin/sh
# Renders both hero sequences (24 sun positions each). ~40 min on an RTX 4060 Ti.
B="/c/Program Files/Blender Foundation/Blender 5.3/blender.exe"
cd "$(dirname "$0")/.."
"$B" --background --factory-startup --python blender/scene.py -- --frames 24 --samples 200 --res 1920 1200 --out renders/desktop/sun_#.png
"$B" --background --factory-startup --python blender/scene.py -- --portrait --frames 24 --samples 200 --res 1080 1920 --out renders/mobile/sun_#.png
echo ALLDONE
