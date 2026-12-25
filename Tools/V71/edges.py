"""Measure the edge against tangential velocity. A thrust does not have a cutting plane."""
import bpy,math,json
from pathlib import Path
from mathutils import Vector as V
s=bpy.context.scene;a=s.objects['Armature'];w=s.objects['SancakLongsword']
src=Path(bpy.data.filepath).parent
root=src.parents[1]
report={}
for m in json.loads((src/'moves.json').read_text(encoding='utf8')):
 if m['kind'] not in ['cut','stop'] or m['direction']=='thrust':continue
 act=bpy.data.actions[m['id']];a.animation_data.action=act
 n=int(act.frame_range[1]-1);errors=[]
 # Same 120 Hz phase window in both versions, independent of the pad distance.
 for i in range(int(n*.45)-1,math.ceil(n*.5)+1):
  s.frame_set(i+1)
  p=w.matrix_world@V((0,0,1.19))
  if .45<=i/n<=.5:
   diff=p-prev;axis=w.matrix_world.to_3x3()
   dv=diff-axis.col[2]*axis.col[2].dot(diff)
   if dv.length*120>2.5:
    errors.append(round(math.degrees(math.asin(min(1,abs(axis.col[0].dot(dv.normalized()))))),2))
  prev=p
 report[m['id']]=dict(peak=max(errors),avg=round(sum(errors)/len(errors),2),samples=len(errors))
 print(src.name,m['id'],report[m['id']])
(root/'Tests/V71'/('edge-'+src.name+'.json')).write_text(json.dumps(report,indent=2))
