from pathlib import Path
import bpy,struct,json
out=Path(bpy.data.filepath).parent
s=bpy.context.scene
s.frame_set(1)
dst=out/'Bozova71.glb'
bpy.ops.export_scene.gltf(filepath=str(dst),export_format='GLB',export_animations=True,export_animation_mode='ACTIONS',
  export_frame_range=False,export_anim_slide_to_zero=True,export_force_sampling=True,export_optimize_animation_size=True)
with dst.open('rb') as file:
 file.seek(12)
 size=struct.unpack('<I',file.read(4))[0]
 file.read(4)
 tree=json.loads(file.read(size))
anims=tree['animations']
print('EXPORT',len(anims),dst.stat().st_size)
for clip in anims[:8]:
 print('CHECK',clip['name'],len(clip['channels']),max(tree['accessors'][c['input']]['max'][0] for c in clip['samplers']))
