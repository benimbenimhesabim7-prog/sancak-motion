import bpy,math
from mathutils import Vector as V,Matrix as M
bpy.ops.wm.read_factory_settings(use_empty=True)
s=bpy.context.scene
s.render.fps=120
bpy.ops.import_scene.gltf(filepath=bpy.path.abspath('Assets/Bozova.glb'),bone_heuristic='BLENDER',disable_bone_shape=True)
a=next(o for o in s.objects if o.type=='ARMATURE')
B=a.pose.bones
from math import radians as rad,cos,sin,sqrt
from pathlib import Path
out=Path('Outputs/V71').resolve()
a.animation_data_clear()
bpy.context.preferences.edit.keyframe_new_interpolation_type='LINEAR'
for b in B:b.matrix_basis=M.Identity(4)
rest={b.name:b.bone.matrix_local.copy() for b in B}
def pos(k):return rest[k].translation
def rot(axis,d):return M.Rotation(rad(d),3,axis)
def basis(*cols):return M(cols).transposed()
def key(k,R,p=None):
 if planning:
  world[k]=R
  points[k]=p if p is not None else child(k)
  return
 b=B[k];parent=b.parent
 P=world[parent.name] if parent else M.Identity(3)
 Q=rest[k].to_3x3()
 q=(Q.inverted()@P.inverted()@R@Q).to_quaternion()
 if f>1:q.make_compatible(b.rotation_quaternion)
 b.rotation_quaternion=q;b.keyframe_insert('rotation_quaternion',frame=f)
 world[k]=R
 if p is not None:
  b.location=Q.inverted()@(p-pos(k));b.keyframe_insert('location',frame=f)
  points[k]=p
 else:points[k]=child(k)
def child(k):
 n=B[k].parent.name
 return points[n]+world[n]@(pos(k)-pos(n))
def solve(i,j,k,t,pole,hand=None):
 p=child(i);u=pos(j)-pos(i);v=pos(k)-pos(j)
 w=t-p;d=w.length;w.normalize()
 err.append((d-u.length-v.length,f,i))
 h=(u.length_squared-v.length_squared+d*d)/(2*d)
 e=p+w*h+(pole-w*w.dot(pole)).normalized()*sqrt(max(0,u.length_squared-h*h))
 if k.endswith('Hand'):
  # Carry the elbow flexion plane through the swing, including when an arm crosses the torso.
  def align(edge,normal):
   axis=edge.normalized();pole=normal.normalized()
   return basis(axis,pole.cross(axis),pole)
  base=align(t-e,(e-p).cross(t-e))@align(v,u.cross(v)).transposed()
  rel=(hand@base.transposed()).to_quaternion()
  roll=2*math.atan2(V(rel[1:]).dot((t-e).normalized()),rel.w)
  if k.startswith('Right') and roll<-1:roll+=math.tau
  if k.startswith('Left') and roll>1:roll-=math.tau
  # Distribute axial rotation instead of collapsing skinned rings at the wrist.
  for n,r,z,fraction in [(i,u,e-p,.33),(j,v,t-e,.68)]:
   key(n,M.Rotation(roll*fraction,3,z.normalized())@align(z,(e-p).cross(t-e))@align(r,u.cross(v)).transposed())
 else:
  for n,r,z in [(i,u,e-p),(j,v,t-e)]:key(n,r.rotation_difference(z).to_matrix())
def material(name,c,metal):
 m=bpy.data.materials.new(name);m.diffuse_color=(*c,1);m.metallic=metal;m.roughness=.32
 m.use_nodes=True
 shader=m.node_tree.nodes.get("Principled BSDF")
 shader.inputs['Base Color'].default_value=(*c,1)
 shader.inputs['Metallic'].default_value=metal
 shader.inputs['Roughness'].default_value=.32
 return m
steel=material('Çelik',(.58,.71,.82),.45);gold=material('Tunç',(.65,.33,.075),.43);hide=material('Deri',(.084,.025,.014),0)
parts=[]
def piece(o,m):
 o.data.materials.append(m);parts.append(o)
def cyl(z,r,h,m):
 bpy.ops.mesh.primitive_cylinder_add(vertices=16,radius=r,depth=h,location=(0,0,z));piece(bpy.context.object,m)
cyl(0,.017,.334,hide)
for z in [-.166,-.144,.143,.162]:cyl(z,.021,.012,gold)
cyl(-.193,.033,.045,gold)
for y in [-.13,.13]:
 bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2,radius=.019,location=(0,y,.165));piece(bpy.context.object,gold)
bpy.ops.mesh.primitive_cube_add(location=(0,0,.165),scale=(.014,.132,.012))
guard=bpy.context.object
bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
edge=guard.modifiers.new('Pah','BEVEL');edge.width=.005;edge.segments=3
bpy.ops.object.modifier_apply(modifier=edge.name)
piece(guard,gold)
verts=[(x,y,z) for z,r in [(.17,.033),(.32,.029),(1.09,.017),(1.19,.0004)] for x,y in [(0,r),(r*.28,0),(0,-r),(-r*.28,0)]]
me=bpy.data.meshes.new('Kılıç');me.from_pydata(verts,[],[(i+j,i+j+4,i+(j+1)%4+4,i+(j+1)%4) for i in (0,4,8) for j in range(4)])
o=bpy.data.objects.new('SancakLongsword',me);s.collection.objects.link(o);piece(o,steel)
bpy.ops.object.select_all(action='DESELECT')
for ob in parts:ob.select_set(True)
bpy.context.view_layer.objects.active=o;bpy.ops.object.join()
err=[];world={};points={}

import sys,json
sys.path.insert(0,str(Path(__file__).resolve().parent))
from forms import clips,frame,gap
from wrists import fit,EDGE
from grip import grasp
fingers={s+'Hand':grasp(s+'Hand',sign,pos) for s,sign in [('Right',-1),('Left',1)]}
from steps import step_spec, balance, foot_target
def pose(p,meta,t):
 global f
 x,y,z,pitch,bank,az,yaw,hip,shift,dip,lean=p
 g,H,F,D=frame(p)
 params=balance(meta,t)
 dx,advance,lower,lateral,reach,*_=params
 root=pos('Hips')+V((shift+dx,-.16*shift-advance,-dip-lower))
 pelvis=rot('Z',hip)@rot('Y',lateral*.75)
 feet={}
 for side,sign in [('Right',-1),('Left',1)]:
  k=side+'Foot'
  feet[side]=foot_target(side,sign,pos(k),params,meta)
  # Lower the pelvis inside both leg reach spheres; never lengthen the shin.
  hipOffset=pelvis@(pos(side+'UpLeg')-pos('Hips'))
  dist=(pos(side+'UpLeg')-pos(side+'Leg')).length+(pos(side+'Leg')-pos(k)).length-.013
  delta=root+hipOffset-feet[side][0]
  cap=feet[side][0].z-hipOffset.z+sqrt(max(.01,dist*dist-delta.xy.length_squared))
  root.z=min(root.z,cap)
 key('Hips',pelvis,root)
 for k,r in [('Spine',.32),('Spine1',.68),('Spine2',1),('Neck',.5),('Head',.14)]:
  key(k,rot('Y',lateral*(.9-r*.6))@rot('X',lean*r)@rot('Z',hip+(yaw-hip)*r if k.startswith('Spine') else yaw*r))
 for side,sign in [('Right',-1),('Left',1)]:
  foot=side+'Foot'
  goal,T=feet[side]
  solve(side+'UpLeg',side+'Leg',foot,goal,V((sign*.42,-1,0)))
  key(foot,T)
  key(side+'Shoulder',world['Spine2']@rot('Z',-sign*(26+reach)))
  k=side+'Hand'
  k0=side+'Arm';shoulder=child(k0)
  if planning:
   shoulders[sign].append(tuple(shoulder))
   continue
  alpha,beta=rolls[sign][f-1]
  normal=F*cos(alpha)-sign*H*sin(alpha)
  tilt=rad(26 if sign>0 else 19)
  axis=(normal*cos(tilt)+D*sin(tilt))*sign
  R=basis(axis,normal*sin(tilt)-D*cos(tilt),(normal*sign).cross(-D))
  wrist=g-D*(sign*.067)-R@V((sign*.073,0,-.035))
  pole=M.Rotation(beta,3,(wrist-shoulder).normalized())@V((sign*.78,.1,-.78))
  solve(k0,side+'ForeArm',k,wrist,pole,R)
  key(k,R)
  for bone,local in fingers[k].items():key(bone,R@local)
 # Axis is fixed relative to the dominant palm. Edge alignment follows the wrist.
 if not planning and o.parent is None:
  o.parent=a;o.parent_type='BONE';o.parent_bone='RightHand'
  s.frame_set(1)
  bpy.context.view_layer.update()
  o.matrix_world=M.LocRotScale(g,(basis(-H,F,D)@rot("Z",math.degrees(rolls[-1][0][0])-EDGE)).to_quaternion(),V((1,1,1)))
def generate(meta,fn):
 global f,planning,shoulders,rolls
 n=2*meta['frames'];rate=100/n if meta['tempo'] else .5
 step_spec(meta)
 planning=True
 shoulders={1:[],-1:[]};rolls={}
 path=[fn(t*rate) for t in range(n+1)]
 axes=[frame(p) for p in path]
 for f,p in enumerate(path):pose(p,meta,f*rate)
 for side,sgn in [('Right',-1),('Left',1)]:
  lengths=[(pos(side+j)-pos(side+k)).length for j,k in [('Arm','ForeArm'),('ForeArm','Hand')]]
  rolls[sgn]=fit(shoulders[sgn],sgn,axes,lengths,meta)
 if '--probe' in sys.argv:
  print('ROLL',meta['id'], [[round(math.degrees(rolls[sg][round(i*n/100)][0])) for i in (0,32,39,44,47,49,51,56,62,70)] for sg in [-1,1]],flush=True)
 planning=False
 err.clear()
 a.animation_data_create()
 act=bpy.data.actions.new(meta['id'])
 act.use_fake_user=True;a.animation_data.action=act
 peak=(0,);twist=(0,);height=4;last={}
 for f in range(1,n+2):
  p=fn((f-1)*rate)
  pose(p,meta,(f-1)*rate)
  for side,sgn in [('Right',-1),('Left',1)]:
   k=side+'Hand'
   peak=max(peak,(round(math.degrees((points[k]-points[side+'ForeArm']).angle(world[k]@V((sgn,0,0)))),1),f-1,side))
   for bone in (k,side+'ForeArm',side+'Arm'):
    q=world[bone].to_quaternion()
    if f>1:
     deg=math.degrees(q.rotation_difference(last[bone]).angle)
     twist=max(twist,(round(min(deg,360-deg),1),f-1,bone))
    last[bone]=q
  g,h,v,d=frame(p);height=min(height,(g+d*1.19).z)
 print('ARM',meta['id'],peak,'reach',round(max(err)[0],4),max(err)[1:],'twist',twist,'minZ',round(height,3),flush=True)
 for name,i in [('Gard',0),('Hazır',2*meta['hold']),('Dönüş',n)]:act.pose_markers.new(name).frame=i+1
 return act
# Standardize default binding before cycling actions.
selected=list(clips())
if '--probe' in sys.argv:selected=[(m,fn) for m,fn in selected if m['tempo']=='normal' or m['id']=='thrust_quick_cut']
if '--short' in sys.argv:selected=[(m,fn) for m,fn in selected if (m['tempo']=='normal' and m['kind']=='cut') or m['kind']=='parry']
actions=[generate(m,fn) for m,fn in selected]
s.frame_start=1;s.frame_end=2*max(m['frames'] for m,fn in selected)+1
a.animation_data.action=actions[0]
s.frame_set(1)
bpy.context.preferences.filepaths.save_version=0
bpy.context.view_layer.objects.active=a
a.select_set(True)
o.select_set(False)
if '--probe' in sys.argv:pass
elif '--short' in sys.argv:exec(Path('Tools/V71/palms.py').read_text())
else:
 bpy.ops.file.pack_all()
 bpy.ops.wm.save_as_mainfile(filepath=str(out/'Bozova71.blend'),compress=True)
 (out/'source.json').write_text(json.dumps([m for m,fn in selected],indent=2,ensure_ascii=False),encoding='utf8')

