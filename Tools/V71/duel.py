import bpy,numpy as np, math
from mathutils import Vector as V,Matrix as M,geometry
s=bpy.context.scene
a=next(o for o in s.objects if o.type=='ARMATURE')
def sample(name,frames):
 a.animation_data.action=bpy.data.actions[name]
 out=[]
 for f in frames:
  f=max(0,f)
  s.frame_set(1+int(f*2),subframe=(f*2)%1)
  m=s.objects['SancakLongsword'].matrix_world
  out.append([m.translation.copy(),m.to_3x3().col[2].copy(),a.pose.bones['Spine1'].head.copy()])
 return np.array(out)
def dot(a,b):return (a*b).sum(-1)
def gap(p,u,q,v):
 # Closest points on two blade segments
 w=p-q
 c=dot(u,v);d=dot(u,w);e=dot(v,w)
 a=np.clip((c*e-d)/np.maximum(1e-8,1-c*c),.17,1.19)
 b=np.clip(e+c*a,.17,1.19);a=np.clip(c*b-d,.17,1.19)
 return np.linalg.norm(w+a[...,None]*u-b[...,None]*v,axis=-1),a,b
for di,opp,at,tilt in [('right','left',48.25,-6),('left','right',48,0),('up','up',48.5,-8),('thrust','thrust',42.75,14)]:
 ff=np.arange(401)/4
 p,u,_=sample(di+'_parry',np.where(ff<at,ff-at+26,26+48*(ff-at)/(100-at))).transpose(1,0,2)
 q,v,h=sample(opp+'_normal_stop',ff).transpose(1,0,2)
 i=int(at*4)
 best=[]
 for degrees in range(tilt-4,tilt+5,2):
  ang=np.clip((ff-14)/25,0,1)*np.clip((85-ff)/29,0,1)
  mat=np.array([M.Rotation(math.radians(degrees)*x*x*(3-2*x),3,'X') for x in ang])
  t=np.einsum('nij,nj->ni',mat,q-h)+h;r=np.einsum('nij,nj->ni',mat,v)
  for turn in (-20,-16,-12,-8,-4,0,4,8,12,16,20):
   Y=np.array(M.Rotation(math.radians(180+turn),3,'Z'))
   Q=t@Y.T;D=r@Y.T
   normal=np.cross(u[i],D[i]);normal/=np.linalg.norm(normal)
   for direct in (-1,1):
    for along in np.arange(.74,1.17,.04):
     pos=Q[i]+along*D[i]+direct*.038*normal
     length=(pos[2]-p[i,2])/u[i,2]
     if not .26<length<.9:continue
     delta=p[i]+length*u[i]-pos
     if abs(delta[0])>.68 or not -2.4<delta[1]<-1.68:continue
     dist,aa,bb=gap(p,u,Q+delta,D)
     near=np.where(dist<.053)[0]
     if dist.min()<.027 or not len(near) or (np.diff(near)>1).any() or len(near)>25:continue
     cost=abs(delta[0])*.6+abs(delta[1]+2)*.5+abs(length-.48)+abs(along-.99)*.5+abs(turn)*.005+abs(degrees-tilt)*.008+abs(near[0]-i)*.009
     best.append((round(cost,5),degrees,turn,round(float(delta[0]),5),round(float(-delta[1]),5),round(length,3),round(along,3),round(dist.min(),4),near[0]/4,near[-1]/4))
 print(di,str(sorted(best)[:3]).replace('np.float64',''))

