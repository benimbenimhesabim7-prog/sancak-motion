"""Read only Blender scene analysis. No imports from the pose solver."""
import bpy,math,json
from pathlib import Path
from mathutils import Vector as V
s=bpy.context.scene
a=next(o for o in s.objects if o.type=='ARMATURE')
blade=s.objects['SancakLongsword']
B=a.pose.bones
out=Path(bpy.data.filepath).parent
qa=out.parents[1]/'Tests/V71'
meta=json.loads((out/'source.json').read_text(encoding='utf8'))
report={}
def windows(hits):
 ranges=[]
 for i in hits:
  if not ranges or i>ranges[-1][1]+1:ranges.append([i,i])
  else:ranges[-1][1]=i
 return [[x*.25,y*.25] for x,y in ranges]
def distance(p,x,z):
 return (p-x-z*max(.17,min((p-x).dot(z),1.19))).length
def inspect(m):
 act=bpy.data.actions[m['id']]
 a.animation_data.action=act
 assert act.frame_range[:]==(1,m['frames']*2+1)
 # Put leather at the distal reach of each swing. Steel receives the middle of the edge.
 reach={'right':1.842,'left':1.76,'up':1.85,'thrust':1.91}
 depth=reach[m['direction']] if m['kind']=='cut' else 1.79 if m['direction']=='thrust' else 1.34
 target=V((0,-depth,1.32))
 threshold=.222 if m['kind']=='stop' else .176
 hits=[];feet={};grip=plant=angle=velocity=integerGrip=0;minZ=clear=aim=dist=10
 tips=[];tvel=0;head=10;travel=lift=0;rear=0
 for i in range(m['frames']*4+1):
  s.frame_set(1+i//2,subframe=.5*(i%2))
  mat=blade.matrix_world;g=mat.translation
  d=mat.to_3x3().col[2].normalized()
  tip=g+1.19*d
  minZ=min(minZ,tip.z)
  if i:
   v=(tip-prev).length*240
   if v>velocity:velocity=v;tvel=i/4
  prev=tip
  diff=distance(target,g,d);dist=min(dist,diff)
  head=min(head,distance(B['Head'].head+V((0,-.047,.077)),g,d))
  if diff<=threshold:hits.append(i)
  if i%4==0:tips.append([round(c,7) for c in tip])
  for side,sign in [('Right',-1),('Left',1)]:
   k=side+'Hand'
   b=B[k];r=b.matrix.to_3x3()@b.bone.matrix_local.to_3x3().inverted()
   diff=(b.head+r@V((sign*.073,0,-.035))-(g-sign*.067*d)).length
   if i%2==0:integerGrip=max(integerGrip,diff)
   grip=max(grip,diff)
   angle=max(angle,math.degrees((b.head-b.parent.head).angle(r@V((sign,0,0)))))
   aim=min(aim,d.dot(B[k+'Index1'].head-B[k+'Pinky1'].head))
   t=i*25/m['frames']
   ankle=B[side+'Foot']
   if side=='Left':
    if not i:first=ankle.head.copy()
    travel=max(travel,first.y-ankle.head.y)
    lift=max(lift,ankle.head.z-first.z)
   if side=='Right':
    # Toe-end constraint in the sole plane. Heel lift is intentional.
    if i==0:
     support=ankle.head+V((-.04,-.249,-ankle.head.z))
     toe=ankle.matrix.inverted()@support
    rear=max(rear,(ankle.matrix@toe-support).length)
   grounded=True;offset=V((0,0,0))
   if m['tempo']:
    start,land,leave,back=m['supports']
    if side=='Left':
     grounded=t<=start or land<=t<=leave or t>=back
     if land<=t<=leave:offset=V((-.016,-m['step'],0))
    else:grounded=t<=34 or t>=72
   if grounded:
    for n in ('Foot','ToeBase','Toe_End'):
     p=B[side+n].head.copy()
     plant=max(plant,(feet.setdefault(side+n,p)+offset-p).length)
   fore=B[side+'ForeArm'].head
   for j in range(6):clear=min(clear,distance(fore.lerp(b.head,j/5),g,d))
 ranges=windows(hits)
 m.update(target=round(-target.y,3),radius=threshold,contact=ranges[0] if ranges else None)
 if ranges:
  m['active']=[max(0,ranges[0][0]-2),min(m['frames'],ranges[0][1]+2)]
 return dict(contacts=ranges,stepCM=round(100*travel,2),liftCM=round(lift*100,2),rearMM=round(rear*1000,4),minGap=round(dist,5),palmKeyMM=round(integerGrip*1000,5),palmSubMM=round(grip*1000,4),footMM=round(plant*1000,5),
      angle=round(angle,3),clearArm=round(clear,4),clearHead=round(head,4),tipHeight=round(minZ,4),indexLead=round(aim,4),
      peakMps=round(velocity,3),peakAt=tvel),tips
paths={}
for m in meta:
 row,pts=inspect(m)
 report[m['id']]=row;paths[m['id']]=pts
 print(m['id'],row,flush=True)
(qa/'blender.json').write_text(json.dumps(report,indent=2))
(qa/'tips.json').write_text(json.dumps(paths))
(out/'moves.json').write_text(json.dumps(meta,indent=2,ensure_ascii=False),encoding='utf8')
for k in ['rearMM','stepCM','palmSubMM','palmKeyMM','angle','footMM','peakMps','clearArm','clearHead','indexLead','tipHeight']:
 print(k,(min if k in ('clearArm','clearHead','indexLead','tipHeight') else max)((r[k],name) for name,r in report.items()))
for m in meta:
 r=report[m['id']]
 assert len(r['contacts'])==int(bool(m['tempo'])),m
 assert r['angle']<40 and r['footMM']<1 and r['rearMM']<1 and r['palmSubMM']<1 and r['palmKeyMM']<1 and r['tipHeight']>.05 and r['indexLead']>0,m
 if m['kind']=='stop':assert r['minGap']>.19,m
print('PASS',len(meta),'clips')

