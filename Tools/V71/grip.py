"""Bozova hand-specific FK. The grip is a cylinder of radius 17 mm.
Search each finger in its plane normal to the grip, favouring tangential contact."""
import math,numpy as np
from mathutils import Vector as V
def grasp(k,sign,pos):
 res={}
 tilt=math.radians(26 if sign>0 else 19)
 n=V((sign*math.cos(tilt),math.sin(tilt),0))
 d=V((sign*math.sin(tilt),-math.cos(tilt),0))
 z=V((0,0,1))
 origin=pos(k)+V((sign*.073,0,-.035))
 angles=np.meshgrid(np.arange(29,127,2),np.arange(30,106,3),np.arange(18,86,3),indexing='ij')
 a,b,c=[np.radians(v.reshape(-1)) for v in angles]
 for name in ['Index','Middle','Ring','Pinky','Thumb']:
  root=k+name
  p=pos(root+'1')-origin
  bones=[pos(root+str(j+1))-pos(root+str(j)) for j in [1,2,3]]
  if name=='Thumb':
   extend=.018 if sign>0 else 0
   targets=[(-.033,.035+extend*.45,-.013),(-.007,.04+extend,-.032),(.017,.027+extend,-.025)]
   for j,(x,y,h) in enumerate(targets):
    v=n*x+d*y+z*h-p
    v=v.normalized()*bones[j].length
    res[root+str(j+1)]=bones[j].rotation_difference(v).to_matrix()
    p+=v
   continue
  cost=.0014*((np.degrees(b)-61)**2+(np.degrees(c)-46)**2)
  x=p.dot(n)*1000;y=p.z*1000
  for idx,t in enumerate((a,a+b,a+b+c)):
   length=bones[idx].length*1000
   dx=length*np.cos(t);dy=-length*np.sin(t)
   u=np.clip(-(x*dx+y*dy)/length**2,0,1)
   r=np.hypot(x+u*dx,y+u*dy)
   cost+=np.square(r-[26,25,24][idx])+15*np.square(np.minimum(0,r-23))
   x=x+dx;y=y+dy
  index=np.argmin(cost)
  for j,t in enumerate((a,a+b,a+b+c)):
   direction=n*math.cos(t[index])-z*math.sin(t[index])
   # Use each previous phalanx to avoid a roll flip as the fingertip curls back.
   if j==0:q=bones[j].rotation_difference(direction)
   else:q=(q@bones[j]).rotation_difference(direction)@q
   res[root+str(j+1)]=q.to_matrix()
 return res
