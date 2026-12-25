# SPDX-License-Identifier: GPL-3.0-or-later
"""Open a private copy of a Studio FBX; add editable Rigger controls without renaming the deform rig."""
import bpy,sys,math,json
from pathlib import Path
from mathutils import Quaternion,Vector
from bl_ext.user_default.rigger import utils
src,dst=map(Path,sys.argv[sys.argv.index('--')+1:])
if src.suffix.lower()!='.fbx' or dst.suffix.lower()!='.blend' or dst.exists():raise RuntimeError('Unexpected rig file')
bpy.ops.wm.read_factory_settings(use_empty=True)
if not hasattr(bpy.types.Scene, "rigger_quick"):
 from bl_ext.user_default import rigger
 rigger.register()
scene=bpy.context.scene
scene.render.fps=30
bpy.ops.import_scene.fbx(filepath=str(src),use_anim=True,ignore_leaf_bones=False)
arm=max((o for o in scene.objects if o.type=='ARMATURE'), key=lambda a:len(a.data.bones))
source_count=len(arm.data.bones)
action=arm.animation_data.action if arm.animation_data else None
if not action:raise RuntimeError('An animated skeleton is required.')
a,b=(round(x) for x in action.frame_range)
if not 1<=b-a<=3600:raise RuntimeError('Expected a clip with at most 3600 frames.')
scene.frame_start=a;scene.frame_end=b
probe=[bone for bone in arm.pose.bones if any(k in bone.name.lower() for k in ('hand','head','foot','pelvis','hips')) and 'thumb' not in bone.name.lower()]
frames=sorted(set([a,b,*range(a,b+1,max(1,(b-a)//8))]))
def eval_rig():
 out=[]
 for frame in frames:
  scene.frame_set(frame)
  out.extend(arm.matrix_world@bone.head for bone in probe)
 return out
before=eval_rig()
scene.frame_set(a)
settings=scene.rigger_quick
settings.armature=arm;settings.mode='PRESERVE'
assert bpy.ops.rigger.quick_rig_guess()=={'FINISHED'}
kinds=[l.kind for l in settings.limbs]
if kinds.count('ARM')!=2 or kinds.count('LEG')!=2:
 raise ValueError('Expected two arms and legs for this tool.')
assert bpy.ops.rigger.quick_rig()=={'FINISHED'}
rig=next(o for o in bpy.data.objects if o.get('rigger_quick_source')==arm.name)
if not rig.animation_data or not rig.animation_data.action:raise RuntimeError('No animation on control rig.')
curves=len(utils.action_fcurves(rig.animation_data.action))
assert curves>20 and source_count==len(arm.data.bones)
after=eval_rig();err=max((v-w).length for v,w in zip(before,after))
print('RIGGER5',json.dumps(dict(bones=source_count,controls=len(rig.pose.bones),frames=b-a+1,curves=curves,sampled_error=err)))
assert math.isfinite(err) and err<.025,'Rig position error too high'
scene.frame_set((a+b)//2)
if bpy.context.object and bpy.context.object.mode!='OBJECT':bpy.ops.object.mode_set(mode='OBJECT')
bpy.ops.object.select_all(action='DESELECT')
arm.hide_set(True);rig.hide_set(False);rig.select_set(True);bpy.context.view_layer.objects.active=rig
rig.show_in_front=True
bpy.ops.object.mode_set(mode='POSE')
bpy.ops.pose.select_all(action='DESELECT')
for screen in bpy.data.screens:
 for area in screen.areas:
  if area.type=='VIEW_3D':
   space=area.spaces.active
   space.shading.type='SOLID';space.shading.color_type='TEXTURE'
   space.region_3d.view_distance=3.4
   space.region_3d.view_location=Vector((0,0,.97))
   space.region_3d.view_rotation=Quaternion((.7455,.644,-.097,-.143)).normalized()
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(dst),compress=True)
assert dst.stat().st_size>20000
print('RIGGER5 PASS',dst.name)
