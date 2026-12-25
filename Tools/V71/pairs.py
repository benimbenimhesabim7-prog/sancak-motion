"""Rebake the four court encounters as two editable armatures with explicit shot cuts."""
import bpy,math,re,json
from mathutils import Matrix as M, Vector as V
from pathlib import Path
base=Path(__file__).resolve().parents[2]
out=base/'Outputs/V71'
source=(base/'Studio71/duel7.js').read_text(encoding='utf8')
cfg={}
for name,params in re.findall(r"^ (right|left|thrust|up):\[([^\]]+)\]",source,re.M):
 attack,*nums=params.split(',')
 cfg[name]=(attack.strip("'"),*map(float,nums))
assert len(cfg)==4
s=bpy.context.scene
a=s.objects['Armature'];mesh=s.objects['SK_KS_Bozova_LOD0'];sword=s.objects['SancakLongsword']
s.frame_start=1;s.frame_end=804
ghost=a.copy();ghost.data=a.data.copy();s.collection.objects.link(ghost)
b=a.copy();b.data=a.data.copy();s.collection.objects.link(b)
for obj in (mesh,sword):
 dup=obj.copy();s.collection.objects.link(dup);dup.parent=b
 if obj==mesh:
  dup.data=obj.data.copy()
  dup.modifiers[0].object=b;dup.name='RedBody'
  for slot in dup.material_slots:
   slot.material=slot.material.copy()
   mat=slot.material;mat.diffuse_color=(.34,.055,.024,1)
   nt=mat.node_tree;shader=nt.nodes.get('Principled BSDF')
   socket=shader.inputs['Base Color']
   if not socket.links:continue
   hue=nt.nodes.new('ShaderNodeHueSaturation');hue.inputs['Hue'].default_value=.02
   rgb=socket.links[0].from_socket
   nt.links.new(rgb,hue.inputs['Color'])
   # Isolate blue fabric with B-R, keep skin tones unmodified.
   sep=nt.nodes.new('ShaderNodeSeparateColor');nt.links.new(rgb,sep.inputs[0])
   sub=nt.nodes.new('ShaderNodeMath');sub.operation='SUBTRACT'
   nt.links.new(sep.outputs[2],sub.inputs[0]);nt.links.new(sep.outputs[0],sub.inputs[1])
   gain=nt.nodes.new('ShaderNodeMath');gain.operation='MULTIPLY';gain.inputs[1].default_value=48;gain.use_clamp=True
   nt.links.new(sub.outputs[0],gain.inputs[0]);nt.links.new(gain.outputs[0],hue.inputs['Fac']);nt.links.new(hue.outputs[0],socket)
 else:dup.name='RedSword'
a.name='Bozova';b.name='Konuk';mesh.name='BlueBody';sword.name='BlueSword'
for obj in (a,b):
 obj.animation_data_clear();obj.animation_data_create()
 obj.animation_data.action=bpy.data.actions.new('Dört gard • '+obj.name)
 obj.hide_set(True)
# Keep action locals. Derive only the attacking spine pose in parent space.
bpy.context.preferences.edit.keyframe_new_interpolation_type='LINEAR'
def smooth(v):
 v=min(1,max(0,v));return v*v*(3-2*v)
def bake(obj,action,frames,start,tilt=0):
 ghost.animation_data.action=bpy.data.actions[action]
 for j,f in enumerate(frames):
  s.frame_set(1+int(2*f),subframe=(2*f)%1)
  k=start+j
  for bone in ghost.pose.bones:
   q=bone.rotation_quaternion.copy()
   if tilt and bone.name=='Spine1':
    base=bone.parent.matrix@bone.parent.bone.matrix_local.inverted()@bone.bone.matrix_local
    weight=smooth((f-14)/25)*smooth((85-f)/29)
    q=(base.inverted().to_3x3()@M.Rotation(math.radians(tilt)*weight,3,'X')@bone.matrix.to_3x3()).to_quaternion()
    if q.w<0:q.negate()
   dst=obj.pose.bones[bone.name]
   dst.rotation_quaternion=q;dst.keyframe_insert('rotation_quaternion',frame=k)
   if bone.name=='Hips':
    dst.location=bone.location;dst.keyframe_insert('location',frame=k)
for j,(name,(attack,peak,tilt,turn,x,z)) in enumerate(cfg.items()):
 start=201*j+1
 label=['Sağ','Sol','Üst','Alt'][j]
 s.timeline_markers.new(label+' gard',frame=start)
 s.timeline_markers.new(label+' temas',frame=start+round(peak*2))
 frames=[i*.5 for i in range(201)]
 bake(a,name+'_parry',[max(0,t-peak+26) if t<=peak else 26+(t-peak)*48/(100-peak) for t in frames],start)
 bake(b,attack+'_normal_stop',frames,start,tilt)
 b.location=(x,-z,0);b.rotation_mode='XYZ';b.rotation_euler=(0,0,math.radians(turn+180))
 for path in ('location','rotation_euler'):b.keyframe_insert(data_path=path,frame=start)
 print('BAKED',name,flush=True)
for ch in b.animation_data.action.layers[0].strips[0].channelbags[0].fcurves:
 if ch.data_path in ('location','rotation_euler'):
  for k in ch.keyframe_points:k.interpolation='CONSTANT'
bpy.data.objects.remove(ghost,do_unlink=True)
for act in list(bpy.data.actions):
 if act not in (a.animation_data.action,b.animation_data.action):bpy.data.actions.remove(act)
for obj in (a,b):
 obj.hide_set(False);obj.data.display_type='STICK';obj.show_in_front=False
bpy.ops.mesh.primitive_plane_add(size=16,location=(0,0,-.006))
floor=bpy.context.object
floor.data.materials.append(bpy.data.materials.new('Talim alanı'));floor.data.materials[0].diffuse_color=(.115,.14,.16,1)
bpy.ops.object.camera_add();cam=s.camera=bpy.context.object
cam.location=(6.64,-3.92,2.43);cam.rotation_euler=(V((.05,-1,1.21))-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.lens=42
s.world=bpy.data.worlds.new('Avlu');s.world.color=(.079,.11,.16)
s.render.engine='BLENDER_WORKBENCH';s.display.shading.light='STUDIO';s.display.shading.color_type='TEXTURE';s.display.shading.show_cavity=True
s.render.resolution_x=1920;s.render.resolution_y=1080;s.render.resolution_percentage=100
for screen in bpy.data.screens:
 for area in screen.areas:
  if area.type=='VIEW_3D':
   v=area.spaces.active;v.overlay.show_overlays=False;v.shading.type='SOLID';v.shading.color_type='TEXTURE'
   v.region_3d.view_perspective='CAMERA'
s.frame_set(1);bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(out/'Dort-Gard71.blend'),compress=True)
