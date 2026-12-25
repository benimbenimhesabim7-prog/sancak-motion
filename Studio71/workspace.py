# SPDX-License-Identifier: GPL-3.0-or-later
"""Load the app's tools into a private Blender session before opening a working file."""
from pathlib import Path
import bpy,sys
base=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(base/'Studio71'))
import plugins
registered=list(plugins.modules())
file=Path(sys.argv[sys.argv.index('--')+1]).resolve()
if file.suffix.lower()!='.blend' or not file.is_file():raise ValueError('Çalışma dosyası bulunamadı.')
bpy.ops.wm.open_mainfile(filepath=str(file),load_ui=True,use_scripts=False)
rigs=[o for o in bpy.context.scene.objects if o.type=='ARMATURE' and o.animation_data and o.animation_data.action]
for area in bpy.context.screen.areas:
 if area.type=='VIEW_3D':
  area.spaces.active.show_region_ui=True
print('STUDIO WORKSPACE',file.name,len(registered),len(bpy.data.armatures),flush=True)


