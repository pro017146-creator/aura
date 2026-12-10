#!/bin/sh
# Iteration 4: every sequence in the new light (set-up 1), chapters with three cameras, finale push-in, shop still. ~4 h.
B="/c/Program Files/Blender Foundation/Blender 5.3/blender.exe"
cd "$(dirname "$0")/.."
run() { "$B" --background --factory-startup --python blender/scene.py -- "$@" | grep -E "Error"; }
for d in hero-desktop hero-mobile day-desktop day-mobile turn finale-desktop finale-mobile macro shop; do rm -rf renders/$d; mkdir -p renders/$d; done
run --hero A --frames 24 --samples 128 --res 1920 1200 --out renders/hero-desktop/sun_#.png
run --portrait --hero A --frames 24 --samples 128 --res 1080 1920 --out renders/hero-mobile/sun_#.png
run --hero A --day --frames 40 --samples 128 --res 1600 1000 --out renders/day-desktop/day_#.png
run --portrait --hero A --day --frames 40 --samples 128 --res 900 1600 --out renders/day-mobile/day_#.png
run --hero A --finale --frames 32 --samples 128 --res 1600 1000 --out renders/finale-desktop/fin_#.png
run --portrait --hero A --finale --frames 32 --samples 128 --res 900 1600 --out renders/finale-mobile/fin_#.png
for m in cap base; do run --hero A --macro $m --samples 256 --res 1200 1500 --out renders/macro/$m.png; done
run --hero A --acquire --samples 256 --res 1200 1500 --out renders/shop/shop.png
run --hero A --turn --frames 48 --samples 128 --res 1200 1200 --out renders/turn/turn_#.png
echo ALLDONE
