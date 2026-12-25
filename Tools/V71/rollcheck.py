import bpy,math
from mathutils import Vector as V
a=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
s=bpy.context.scene
for name in ['right_normal_cut','left_normal_cut','up_normal_cut','thrust_normal_cut','thrust_parry','up_parry','left_parry','right_parry']:
 a.animation_data.action=bpy.data.actions[name];print(name)
 for side in ['Right','Left']:
  vals=[]
  for f in range(1,int(a.animation_data.action.frame_range[1])+1,8):
   s.frame_set(f)
   def r(k):
    b=a.pose.bones[side+k];return b.matrix.to_3x3()@b.bone.matrix_local.to_3x3().inverted()
   b=a.pose.bones[side+'ForeArm']
   axis=(a.pose.bones[side+'Hand'].head-b.head).normalized()
   adj=(r('Hand')@r('ForeArm').transposed()).to_quaternion()
   vals.append(round(math.degrees(2*math.atan2(V(adj[1:]).dot(axis),adj.w))))
  print(side,vals)
