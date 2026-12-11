#!/usr/bin/env bash
# Iteration 7: light portrait style 6 (no glass-block rectangle, refracted edge) and a narrow cursor strip on the glass.
# beside the flacon (desktop) / behind it (phone). No dip tube in the hero: it read as a seam through the liquid.
set -e
cd "$(dirname "$0")/.."
B="${BLENDER:-/c/Program Files/Blender Foundation/Blender 5.3/blender.exe}"
run() { NO_TUBE=1 ARCH_STYLE=6 SWEEP_E=5 "$B" --background --factory-startup --python blender/scene.py -- "$@" > /dev/null; }
for d in hero-desktop hero-mobile; do rm -rf renders/$d; mkdir -p renders/$d; done
run --hero A --wide --frames 24 --samples 128 --res 2400 1200 --out renders/hero-desktop/sun_#.png
run --portrait --hero A --frames 24 --samples 128 --res 1080 1920 --out renders/hero-mobile/sun_#.png
echo done
