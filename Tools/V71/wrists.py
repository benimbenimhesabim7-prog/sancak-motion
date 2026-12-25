"""Fit palm roll and elbow swivel jointly, then smooth the two angles before analytical IK.
No arm stretching. Both palm anchors live in the sword coordinate system.
"""
import numpy as np
from mathutils import Vector
def dot(a,b):
 return np.sum(a*b,axis=-1,keepdims=True)
def unit(a):
 return a/np.sqrt(np.maximum(1.e-15,dot(a,a)))
EDGE=90
def fit(shoulders,sign,axes,lengths,meta):
 l,m=lengths
 p=np.array(shoulders)[:,None,:]
 g,H,F,D=[np.array(v)[:,None,:] for v in zip(*axes)]
 alpha=np.radians(np.arange(-42.,154.,4.0))[None,:,None]
 angle=np.radians(26 if sign>0 else 19)
 normal=F*np.cos(alpha)-sign*H*np.sin(alpha)
 direction=normal*np.cos(angle)+D*np.sin(angle)
 center=g-sign*.067*D
 wrist=center-.073*direction+.035*sign*np.cross(normal,D)
 w=unit(wrist-p)
 dist=np.sqrt(dot(wrist-p,wrist-p))
 h=(l*l-m*m+dist*dist)/(2*dist)
 radius=np.sqrt(np.maximum(0,l*l-h*h))
 # Rest-relative reference. Avoid an undefined pole when wrist points at a pole.
 ref=np.array([.78*sign,.1,-.78])
 tangent=unit(np.cross(w,ref))
 radial=np.cross(tangent,w)
 beta=np.radians(np.arange(-96.,97.,6.0))[None,None,:,None]
 elbow_axis=radial[:,:,None,:]*np.cos(beta)+tangent[:,:,None,:]*np.sin(beta)
 v=(w*(dist-h))[:,:,None,:]-radius[:,:,None,:]*elbow_axis
 alignment=dot(v,direction[:,:,None,:])/m
 offset=dist-.001-l-m
 phi=(alpha-np.radians(53))[:,:,None,:]
 cost=(2*(1-alignment)+.065*phi**2+.11*beta**2+
       1800*np.maximum(0,offset[:,:,None,:]+.011)**2+
       16*np.maximum(0,elbow_axis[:,:,:,2:3]-.5)**2)
 # Hold the cutting edge along the swing plane through the release.
 if sign<0 and meta['tempo'] and meta['direction']!='thrust':
  time=np.linspace(0.,100.,len(axes))[:,None,None]
  start=38.5 if meta["direction"]=="up" else 30.
  fade=np.clip(np.minimum((time-start)/(46-start),(68-time)/16),0,1)
  cost[...,0]+=3.5*fade**2*(3-2*fade)*(alpha-np.radians(EDGE))**2
  cost+=70*np.maximum(0,.84-alignment)**2
 # Continuous weighted fit instead of crossing between neighbouring grid entries.
 cost=cost[...,0]
 weights=np.exp((cost.min((1,2),keepdims=True)-cost)*95)
 weights/=weights.sum((1,2),keepdims=True)
 angles=np.stack([(weights*a[:,:,:,0]).sum((1,2)) for a in (alpha[:,:,None,:],beta)],axis=1)
 for _ in range(15):
  data=angles.copy()
  angles[1:-1]=.25*data[:-2]+.5*data[1:-1]+.25*data[2:]
 return angles


