B="/c/Program Files/Blender Foundation/Blender 5.3/blender.exe"
cd /c/Users/pro01/Documents/aura
for c in A B C; do
  "$B" --background --factory-startup --python blender/scene.py -- --hero $c --samples 256 --res 1920 1200 --out research/hero/$c-desk.png > /dev/null 2>&1
  "$B" --background --factory-startup --python blender/scene.py -- --hero $c --portrait --samples 256 --res 1080 1920 --out research/hero/$c-mob.png > /dev/null 2>&1
  echo done $c
done
