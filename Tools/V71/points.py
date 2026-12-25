import bpy
from mathutils import Vector as V
s=bpy.context.scene
a=next(o for o in s.objects if o.type=='ARMATURE')
def vec(v):return [round(x,3) for x in v]
for di in ('right','left','up','thrust'):
 for kind,frames in [('parry',[26,36]),('normal_stop',[42,44,46,48,50])]:
  a.animation_data.action=bpy.data.actions[di+'_'+kind]
  for f in frames:
   s.frame_set(2*f+1);m=s.objects['SancakLongsword'].matrix_world
   print(di,kind,f,'grip',vec(m.translation),'axis',vec(m.to_3x3().col[2]),'point',vec(m@V((0,0,.4 if kind=='parry' else .88))))
