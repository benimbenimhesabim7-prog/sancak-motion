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

r.resolution_x=604;r.resolution_y=392
for idx,(name,f,loc) in enumerate([("right_normal_cut",0,(3,-3,2)),("left_normal_cut",35,(1,-3,2)),("up_normal_cut",49,(-4,-2,1.7)),("right_normal_cut",63,(4,-3,2.15)),("thrust_normal_cut",32,(4,-3,2.6)),("right_normal_cut",46,(0,-3,2))]):
 a.animation_data.action=bpy.data.actions[name];s.frame_set(f*2+1)
 target=s.objects["SancakLongsword"].matrix_world.translation
 cam.location=loc;cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.ortho_scale=.735
 r.filepath=str(Path(f'Tests/V71/palm{idx:02}.jpg').resolve());bpy.ops.render.render(write_still=True)
