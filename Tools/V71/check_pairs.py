from pathlib import Path
import bpy,math,json
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree
s=bpy.context.scene
out=Path(bpy.data.filepath).parents[2]/'Tests/V71'
b,r=s.objects['BlueSword'],s.objects['RedSword']
dg=bpy.context.evaluated_depsgraph_get()
def surface(o):
 ev=o.evaluated_get(dg);mat=ev.matrix_world
 mesh=ev.data
 return BVHTree.FromPolygons([mat@v.co for v in mesh.vertices],[p.vertices[:] for p in mesh.polygons])
def gap():
 p,q=[o.matrix_world@V((0,0,.17)) for o in (b,r)]
 u,v=[o.matrix_world.to_3x3().col[2].normalized() for o in (b,r)]
 a,beta=u.dot(p-q),v.dot(p-q);c=u.dot(v)
 clamp=lambda x:max(0,min(1.02,x))
 t=clamp((c*beta-a)/max(1-c*c,1e-10));h=clamp(beta+c*t);t=clamp(c*h-a)
 return ((p+t*u)-(q+h*v)).length
records=[]
for i,start in enumerate([1,202,403,604]):
 distances=[];errors=[];touch=[];palm=0
 for f in range(start,start+201):
  s.frame_set(f)
  for who,blade in [('Bozova',b),('Konuk',r)]:
   for hand,sign in [('RightHand',-1),('LeftHand',1)]:
    obj=s.objects[who];bone=obj.pose.bones[hand]
    rot=bone.matrix.to_3x3()@bone.bone.matrix_local.to_3x3().inverted()
    point=obj.matrix_world@(bone.head+rot@V((sign*.073,0,-.035)))
    palm=max(palm,(point-blade.matrix_world@V((0,0,-sign*.067))).length)
  d=gap();distances.append((d,f))
  sb=surface(b);sr=surface(r)
  if sb.overlap(sr):touch.append(f)
  # Check against the deformed opponent, not the rest mesh.
  for blade,body in [(sb,'RedBody'),(sr,'BlueBody')]:
   if blade.overlap(surface(s.objects[body])):errors.append([f,body])
 d,f=min(distances)
 for j in range(-32,33):
  t=f+j/8
  if t%1==0:continue
  s.frame_set(int(t),subframe=t%1)
  if surface(b).overlap(surface(r)):touch.append(t)
 s.frame_set(f)
 s.render.resolution_percentage=35;s.render.filepath=str(out/f'duel{i}.jpg');s.render.image_settings.file_format='JPEG'
 bpy.ops.render.render(write_still=True)
 row={'first':start,'last':start+200,'nearest':f,'axisGapMM':round(1000*d,3),'palmMM':round(1000*palm,4),'bladeBody':errors,'bladeOverlap':touch}
 records.append(row);print('DUEL',row,flush=True)
(out/'duels.json').write_text(json.dumps(records,indent=2))
assert all(not r['bladeOverlap'] and not r['bladeBody'] and r['palmMM']<1 and .5<r['axisGapMM']<45 for r in records)
print('PASS 804 frames')
