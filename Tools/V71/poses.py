# Small editorial contact sheet. Output is for internal inspection only.
from pathlib import Path
import bpy
from mathutils import Vector
s=bpy.context.scene
a=next(o for o in s.objects if o.type=='ARMATURE')
r=s.render;r.engine='BLENDER_WORKBENCH'
sh=s.display.shading;sh.light='STUDIO';sh.color_type='TEXTURE';sh.show_cavity=True;sh.cavity_type='WORLD';sh.show_shadows=True
s.display.render_aa='8'
s.world=bpy.data.worlds.new('Studio');s.world.color=(.135,.168,.197)
bpy.ops.object.camera_add();cam=s.camera=bpy.context.object;cam.data.type='ORTHO'
r.resolution_x=392;r.resolution_y=348;r.resolution_percentage=100
r.image_settings.file_format='JPEG';r.image_settings.quality=92
idx=0
for direction in ['right','left','up','thrust']:
 for kind,f,loc,target,w in [('normal_cut',33,(3,-5,2.1),(0,-.28,1.28),3.2),('normal_cut',48,(4,-3,2.1),(0,-.58,1.18),3.1),('normal_cut',64,(-5,-4,1.89),(0,-.52,.99),2.7),('parry',31,(1,-4,2),(0,-.4,1.24),3)]:
  a.animation_data.action=bpy.data.actions[direction+'_'+kind]
  s.frame_set(f*2+1)
  cam.location=loc;cam.rotation_euler=(Vector(target)-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.ortho_scale=w
  r.filepath=str(Path(f'Tests/V71/pose{idx:02}.jpg').resolve());bpy.ops.render.render(write_still=True)
  idx+=1
