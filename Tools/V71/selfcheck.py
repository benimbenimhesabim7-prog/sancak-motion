"""Check the skinned body against steel, omitting the grip and quillons.
Broad phase in sword space, exact triangles on the surviving faces.
"""
import bpy,json,numpy as np
from pathlib import Path
from mathutils.bvhtree import BVHTree
s=bpy.context.scene
a=s.objects['Armature'];body=s.objects['SK_KS_Bozova_LOD0'];w=s.objects['SancakLongsword']
dg=bpy.context.evaluated_depsgraph_get()
blade=[p.vertices[:] for p in w.data.polygons if w.data.materials[p.material_index].name.startswith("Çelik")]
assert len(blade)==12,len(blade)
bt=BVHTree.FromPolygons([v.co for v in w.data.vertices],blade)
tris=np.array([t.vertices[:] for t in body.data.loop_triangles],dtype=np.int32)
assert len(tris)>100
xyz=np.empty((len(body.data.vertices),3),np.float32)
out=Path(__file__).resolve().parents[2]/'Tests/V71'
log={}
for act in bpy.data.actions:
 a.animation_data.action=act
 errors=[];floor=10.;ceil=-5
 n=int(act.frame_range[1])
 for f in range(1,n+1):
  s.frame_set(f)
  e=body.evaluated_get(dg);e.data.vertices.foreach_get("co",xyz.reshape(-1))
  z=float(xyz[:,2].min())+float(e.matrix_world.translation.z)
  floor=min(floor,z);ceil=max(ceil,z)
  M=np.array(w.matrix_world.inverted()@e.matrix_world,dtype=np.float32)
  q=xyz@M[:3,:3].T+M[:3,3]
  who=((q[:,2]>=.17).astype(np.uint8))
  near=tris[who[tris].max(axis=1)>0]
  if not len(near):continue
  v=q[near]
  selected=near[((v.min(1)<=[.0093,.0331,1.1901])&(v.max(1)>=[-.0093,-.0331,.1699])).all(1)]
  if not len(selected):continue
  va=q[selected].reshape(-1,3)
  temp=BVHTree.FromPolygons(va,np.arange(len(va)).reshape(-1,3),all_triangles=True)
  if temp.overlap(bt):errors.append(f)
 log[act.name]=dict(samples=n,overlap=errors,z=[round(floor,5),round(ceil,5)])
 print('SELF',act.name,'overlap',len(errors),errors[:6],'z',log[act.name]['z'],flush=True)
(out/'self.json').write_text(json.dumps(log,indent=2))
print('TOTAL',sum(v['samples'] for v in log.values()),'OVERLAPS',sum(len(v['overlap']) for v in log.values()))
assert all(not v['overlap'] for v in log.values())
