# SPDX-License-Identifier: GPL-3.0-or-later
"""One isolated Blender transaction. The only input is a GLB produced by the viewport."""
from pathlib import Path
import bpy,sys,traceback,math,json,re
from mathutils import Vector
from types import SimpleNamespace
here=Path(__file__).resolve().parent
sys.path.insert(0,str(here))
import plugins

def active(o):
 if bpy.context.object and bpy.context.object.mode!='OBJECT':bpy.ops.object.mode_set(mode='OBJECT')
 bpy.ops.object.select_all(action='DESELECT')
 o.hide_set(False);o.hide_viewport=False;o.select_set(True)
 bpy.context.view_layer.objects.active=o

def physics(rig):
 active(rig)
 bpy.ops.rigidbody.world_add_custom()
 scene=bpy.context.scene
 if not scene.rigidbody_world.constraints:
  scene.rigidbody_world.constraints=bpy.data.collections.new("JointLinks")
 bpy.ops.object.mode_set(mode='POSE')
 bpy.ops.pose.select_all(action='SELECT')
 # Kitten needs the connected bone hierarchy, including terminal bones.
 assert bpy.ops.armature.ragdoll_add()=={'FINISHED'}
 n=sum(o.rigid_body is not None for o in scene.objects)
 joints=sum(o.rigid_body_constraint is not None for o in scene.objects)
 assert n and joints
 return dict(bodies=n,joints=joints)

def quick(rig,meshes,r):
 if rig:
  active(rig)
  settings=bpy.context.scene.rigger_quick
  settings.armature=rig;settings.mode='PRESERVE'
  bpy.ops.rigger.quick_rig_guess()
  if not any(l.kind=='SPINE' for l in settings.limbs):raise ValueError('İnsan gövdesi tanınmadı. Blender çalışma modunda kemikleri eşleştir.')
  assert bpy.ops.rigger.quick_rig()=={'FINISHED'}
 else:
  points=[o.matrix_world@Vector(v) for o in meshes for v in o.bound_box]
  lo=Vector([min(p[j] for p in points) for j in range(3)])
  hi=Vector([max(p[j] for p in points) for j in range(3)])
  size=hi-lo
  if size.z<.01 or size.x<.64*size.z or size.y>.65*size.z:raise ValueError('İskeletsiz model dik, T duruşunda ve öne dönük olmalı.')
  # Average human proportions fitted to height and arm span, for neutral T-poses only.
  for key,*_ in r.templates.MARKERS:
   v=r.templates.DEFAULT_POINTS[key].copy()*(size.z/1.8)
   if key=='wrist':v.x=size.x*.415
   v+=Vector(((hi.x+lo.x)/2,(hi.y+lo.y)/2,lo.z))
   r.markers.set_marker(bpy.context,key,v)
  assert bpy.ops.rigger.fit_markers()=={'FINISHED'}
  assert bpy.ops.rigger.generate()=={'FINISHED'}
  target=bpy.context.object
  active(target)
  for o in meshes:o.select_set(True)
  assert bpy.ops.rigger.bind(method='PROXIMITY')=={'FINISHED'}
 controls=[o for o in bpy.context.scene.objects if o.type=='ARMATURE' and r.utils.is_rig(o)]
 if not controls:raise ValueError('Kontrol iskeleti oluşturulamadı.')
 active(controls[0]);controls[0].show_in_front=True
 return dict(controls=len(controls[0].data.bones))

def mass_track(rig,scene,b):
 # Anthropometric approximation, normalized by get_com. Ignore extras such as fingers and leaf nodes.
 proxy=[]
 for pb in rig.pose.bones:
  label=re.sub('[^a-z0-9]','',pb.name.lower()).replace('mixamorig','')
  if any(s in label for s in ('twist','end','leaf','finger','thumb','index','ring','pinky','middle','ik','helper')):continue
  w=0
  for names,mass in [(('pelvis','hips'),14),(('thigh','upleg'),10),(('calf','leg'),4.6),(('foot',),1.4),(('forearm','lowerarm'),1.6),(('upperarm','arm'),2.8),(('hand',),.6),(('head',),8),(('spine','chest'),12)]:
   if any(label.startswith(k) or label in ('left'+k,'right'+k) for k in names):
    w=mass;break
  if w:proxy.append((pb,w))
 if len(proxy)<8:raise ValueError('Denge analizi için insan iskeletindeki gövde ve uzuv adlarını kontrol et.')
 class Segment(dict):pass
 objects=[]
 for pb,w in proxy:
  v=Segment(active=True,density=w,volume=1)
  v.matrix_world=SimpleNamespace()
  objects.append(v)
 group=SimpleNamespace(mass_collections=[SimpleNamespace(mass_object_collection=SimpleNamespace(all_objects=objects),influence=1.)])
 samples=[]
 for f in range(scene.frame_start,scene.frame_end+1):
  scene.frame_set(f)
  for (pb,w),segment in zip(proxy,objects):
   segment.matrix_world.translation=rig.matrix_world@((pb.head+pb.tail)*.5)
  x,y,z=b.utils.get_com(group)
  samples.append([x,z,-y])
 return dict(com=samples,segments=len(proxy))

def bind_bozova(rig,meshes,result):
 # A single skin avoids duplicate skeletons in interchange readers. Only the bundled
 # rigid prop has this contract. Other people's props must retain their own hierarchy.
 if not rig:return
 grip=next((x for x in rig.children if x.type=='EMPTY' and x.name.startswith('Bozova_|_Kılıç') and x.parent_type=='BONE' and x.parent_bone=='RightHand'),None)
 if not grip:return
 body=[m for m in meshes if m.name.startswith('SK_KS_Bozova_LOD0') and m.find_armature()==rig]
 props=[m for m in grip.children_recursive if m.type=='MESH']
 if not body or not props or set(body+props)!=set(meshes):return
 if any(o.animation_data or (o.type=='MESH' and o.data.shape_keys) for o in [grip,*grip.children_recursive,*body]):return
 pose=rig.data.pose_position
 try:
  rig.data.pose_position='REST';bpy.context.view_layer.update()
  world={p:p.matrix_world.copy() for p in props}
  for p in props:
   p.parent=None;p.matrix_world=world[p]
   group=p.vertex_groups.new(name='RightHand')
   group.add(list(range(len(p.data.vertices))),1.0,'REPLACE')
  bpy.context.view_layer.update()
  active(body[0])
  for m in body+props:m.select_set(True)
  assert bpy.ops.object.join()=={'FINISHED'}
  bpy.context.object.name='SK_KS_Bozova_Gard'
  result.update(meshes=1,rigid_parts=len(props))
 finally:
  rig.data.pose_position=pose;bpy.context.view_layer.update()

def run(mode,src,out):
 bpy.ops.wm.read_factory_settings(use_empty=True)
 scene=bpy.context.scene;scene.render.fps=30;scene.render.fps_base=1.
 assert bpy.ops.import_scene.gltf(filepath=str(src),bone_heuristic='BLENDER',disable_bone_shape=True)=={'FINISHED'}
 meshes=[o for o in scene.objects if o.type=='MESH']
 rigs=[o for o in scene.objects if o.type=='ARMATURE']
 if not meshes:raise ValueError('Modelde ağ bulunamadı.')
 if len(rigs)>1 and mode in ('ragdoll','rig','balance'):raise ValueError('Tek iskeletli bir karakter seç.')
 rig=rigs[0] if rigs else None
 frames=[a.frame_range for a in bpy.data.actions]
 scene.frame_start=int(min([i[0] for i in frames] or [0]))
 scene.frame_end=max(1,round(max([i[1] for i in frames] or [60])))
 if scene.frame_end>18000:raise ValueError('Klip on dakikayı geçiyor. Kısaltıp tekrar dene.')
 scene.frame_set(scene.frame_start)
 result=dict(mode=mode,meshes=len(meshes),bones=len(rig.data.bones) if rig else 0,frames=scene.frame_end-scene.frame_start+1,actions=len(frames))
 if rig:active(rig)
 if mode=='fbx':
  for i in bpy.data.images:
   if i.packed_file:
    suffix={'JPEG':'.jpg','PNG':'.png','WEBP':'.webp'}.get(i.file_format)
    if suffix:i.filepath_raw='//'+bpy.path.clean_name(i.name)+suffix
  # Three splits one glTF skin into a mesh per material. Preserve the material slots on a single FBX skin.
  bind_bozova(rig,meshes,result)
  meshes=[o for o in scene.objects if o.type=='MESH']
  if rig and len(meshes)>1 and len({re.sub('_\\d+$','',m.name) for m in meshes})==1 and all(m.find_armature()==rig and not m.data.shape_keys and not m.animation_data for m in meshes):
   active(meshes[0])
   for m in meshes:m.select_set(True)
   bpy.ops.object.join()
   result['meshes']=1
   if bpy.context.object.name.startswith('SK_KS_Bozova_LOD0'):bpy.context.object.name='SK_KS_Bozova'
  # The GLB root inserted by the viewport is an identity transform, not a joint.
  # Excluding its empty ancestors keeps Unreal's bind pose hierarchy complete.
  if rig and all(m.find_armature()==rig for m in bpy.context.scene.objects if m.type=='MESH'):
   while rig.parent and rig.parent.type=='EMPTY' and not rig.parent.animation_data and rig.parent.matrix_basis.is_identity:
    parent=rig.parent
    rig.parent=parent.parent
  # No helper ends, no animation stacks from other shots. Preserve root transforms.
  from fbx_precision import relative_matrices
  with relative_matrices():
   bpy.ops.export_scene.fbx(filepath=str(out),object_types={'ARMATURE','MESH'} if rig and not rig.parent else {'ARMATURE','MESH','EMPTY'},mesh_smooth_type='FACE',apply_unit_scale=True,
   apply_scale_options='FBX_SCALE_UNITS',axis_forward='Y',axis_up='Z',use_mesh_modifiers=True,
   add_leaf_bones=False,use_armature_deform_only=False,bake_anim=bool(frames),
   bake_anim_use_nla_strips=False,bake_anim_use_all_actions=False,bake_anim_simplify_factor=0.,
   bake_anim_step=1.,path_mode='COPY',embed_textures=True)
  names=set(rig.data.bones.keys()) if rig else set()
  bpy.ops.wm.read_factory_settings(use_empty=True)
  bpy.ops.import_scene.fbx(filepath=str(out))
  restored=next((o for o in bpy.data.objects if o.type=='ARMATURE'),None)
  assert len([o for o in bpy.data.objects if o.type=='MESH'])==result['meshes'],'FBX ağ sayısı değişti'
  if names:
   assert restored and names.issubset(restored.data.bones.keys()),'FBX kemik denetimi başarısız'
  if frames:
   assert len(bpy.data.actions)>0,'FBX hareket izi bulunamadı'
  result['checked']=True
 else:
  r,b,k=plugins.modules()
  if mode in ('balance','ragdoll') and not rig:raise ValueError('Önce iskeletli bir karakter aç.')
  if mode=='balance':result.update(mass_track(rig,scene,b));return result
  if mode=='rig':result.update(quick(rig,meshes,r))
  if mode=='ragdoll':result.update(physics(rig))
  for area in bpy.context.screen.areas:
   if area.type=='VIEW_3D':
    a=area.spaces.active;a.shading.type='SOLID';a.shading.color_type='TEXTURE'
    a.show_region_ui=True;a.region_3d.view_distance=3.65;a.region_3d.view_location=(0,0,1.)
  bpy.ops.file.pack_all()
  bpy.ops.wm.save_as_mainfile(filepath=str(out),compress=True)
 assert out.stat().st_size>500
 return result
if __name__=='__main__':
 mode,src,out,proof=sys.argv[sys.argv.index('--')+1:]
 try:
  data=run(mode,Path(src),Path(out))
  Path(proof).write_text(json.dumps(data,ensure_ascii=False,allow_nan=False),'utf8')
  print('STUDIO OK',mode,{k:v for k,v in data.items() if k!='com'})
 except Exception as err:
  Path(proof).write_text(json.dumps({'error':str(err)[:200]},ensure_ascii=False),'utf8')
  raise
