"""Apply the Blender review layout after audit and export. No animation keys are changed."""
from pathlib import Path
import bpy,json
from mathutils import Vector
s=bpy.context.scene
root=Path(bpy.data.filepath).parent
assert root.name=='V71' and Path(bpy.data.filepath).name=='Bozova71.blend'
a=s.objects['Armature']
meta=json.loads((root/'moves.json').read_text(encoding='utf8'))
for m in meta:
 act=bpy.data.actions[m['id']]
 def mark(label,frame):
  note=act.pose_markers.get(label) or act.pose_markers.new(label)
  note.frame=1+round(frame*2)
 if m['tempo']:
  mark('Ön ayak basar',m['frames']*m['supports'][1]*.01)
  mark('Ön ayak kalkar',m['frames']*m['supports'][2]*.01)
  mark('Temas',m['contact'][0])
# Use the selected action length. The old preview range left 40 extra frames at rest.
a.animation_data.action=bpy.data.actions['left_normal_stop']
s.frame_start=1;s.frame_end=round(a.animation_data.action.frame_range[1]);s.frame_set(1)
if s.camera is None:
 cam=bpy.data.objects.new('Talim kamerası',bpy.data.cameras.new('Talim kamerası'))
 s.collection.objects.link(cam);s.camera=cam
cam=s.camera
cam.location=(-5.15,-3.74,2.04)
cam.rotation_euler=(Vector((0,-.47,1.28))-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.lens=39
if s.world is None:s.world=bpy.data.worlds.new('Avlu')
s.world.color=(.082,.113,.151)
s.render.engine='BLENDER_WORKBENCH'
s.display.shading.light='STUDIO';s.display.shading.color_type='TEXTURE'
s.display.shading.show_cavity=True
s.render.resolution_x=1920;s.render.resolution_y=1080;s.render.resolution_percentage=100
for screen in bpy.data.screens:
 for area in screen.areas:
  if area.type=='VIEW_3D':
   v=area.spaces.active;v.overlay.show_overlays=False;v.shading.type='SOLID';v.shading.color_type='TEXTURE'
   v.region_3d.view_perspective='CAMERA'
a.data.display_type='STICK'
a.select_set(True);bpy.context.view_layer.objects.active=a
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(root/'Bozova71.blend'),compress=True)
print('LAYOUT',s.frame_end,len(bpy.data.actions))
