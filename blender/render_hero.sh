#!/bin/sh
# Hero A "Cinematic": the flacon on black stone, lit through the liquid; 24 positions of one light strip
# gliding across the glass (cursor + intro). ~1 h on an RTX 4060 Ti.
B="/c/Program Files/Blender Foundation/Blender 5.3/blender.exe"
cd "$(dirname "$0")/.."
mkdir -p renders/hero-desktop renders/hero-mobile
run() { "$B" --background --factory-startup --python blender/scene.py -- "$@" | grep -E "WROTE|Error"; }
run --hero A --frames 24 --samples 128 --res 1920 1200 --out renders/hero-desktop/sun_#.png
run --portrait --hero A --frames 24 --samples 128 --res 1080 1920 --out renders/hero-mobile/sun_#.png
echo ALLDONE
