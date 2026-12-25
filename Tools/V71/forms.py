"""Original longsword choreography, seconds in editor defined by the duration in frames.
Model faces -Y, right of the actor is -X. Degrees, metres, 60 Hz.
Each spline key: time, grip x/forward/height, elevation down, cutting plane, yaw,
upper body twist, pelvis twist, weight shift, knee dip, lean."""
import math
from mathutils import Vector as V,Matrix as M
from math import sin,cos,radians as rad

CENTER=V((0,-1.34,1.32))
N=(0,.378,1.206,-38,15,0,4,7,0,.076,6)
DIRS=('right','left','up','thrust')
LABELS=['Sağdan','Soldan','Tepeden','Saplama']
TEMPO={'quick':('Hızlı',84),'normal':('Normal',100),'heavy':('Ağır',120)}
def mix(a,b,u):return tuple(x+(y-x)*u for x,y in zip(a,b))
def smooth(u):
 u=min(1,max(0,u))
 return u*u*(3-2*u)

def spline(keys,t):
 # Monotone cubic interpolation. Zero endpoint velocities for holds and transitions.
 if t<=keys[0][0]:return keys[0][1:]
 if t>=keys[-1][0]:return keys[-1][1:]
 i=next(i for i,k in enumerate(keys[1:]) if t<=k[0])
 a,b=keys[i:i+2]
 dt=b[0]-a[0]
 u=(t-a[0])/dt
 def tangent(j,k):
  if k==0 or k==len(keys)-1:return 0
  l,p,r=keys[k-1:k+2]
  v=(p[j]-l[j])/(p[0]-l[0])
  w=(r[j]-p[j])/(r[0]-p[0])
  return 2*v*w/(v+w) if v*w>0 else 0
 return tuple(x+(y-x)*smooth(u)+dt*u*(1-u)*((1-u)*tangent(j,i)-u*tangent(j,i+1)) for j,(x,y) in enumerate(zip(a,b)) if j)

def frame(p):
 x,y,z,pitch,bank,az=p[:6]
 b=rad(bank);q=rad(pitch)
 r=M.Rotation(rad(az),3,'Z')
 h=r@V((cos(b),0,sin(b)))
 v=r@V((sin(b),0,-cos(b)))
 front=r@V((0,-1,0))
 return V((x,-y,z)),h,v*cos(q)-front*sin(q),front*cos(q)+v*sin(q)
def gap(p,center=CENTER):
 g,h,v,d=frame(p)
 return (center-g-d*min(1.19,max(.17,(center-g).dot(d)))).length

def cuts(direction):
 if direction=='thrust':
  # Set the point on line before extending. Withdraw axially before raising the guard.
  return [(0,*N),
  (12,-.046,.328,1.171,-26,12,-3,-5,0,-.014,.086,6),
  (24,-.079,.279,1.159,-10,7,2,-14,-8,-.043,.099,5),
  (32,-.084,.254,1.164,-8,4,4.3,-15,-4,-.047,.104,4),
  (39,-.059,.329,1.207,-5.6,4,3.2,-8,6,-.019,.121,9),
  (46,-.016,.517,1.28,-1.9,3,1.0,4,13,.016,.129,15),
  (51,.002,.588,1.312,-.4,4,0,9,16,.036,.127,17),
  (55,.003,.57,1.304,-.8,4,0,10,16,.039,.126,17),
  (63,-.011,.41,1.234,-4.2,5,.75,6,12,.021,.121,12),
  (72,-.022,.326,1.183,-9.5,6,2.0,2,7,.007,.104,8),
  (82,-.018,.335,1.173,-23,9,1.3,1,4,-.005,.093,6),
  (93,-.005,.371,1.191,-36.2,14,.3,3.6,6.5,-.002,.081,5.6),
  (100,*N)]
 if direction=='up':
  return [(0,*N),
  (12,-.01,.335,1.25,-47,12,-2,0,1,-.008,.084,6),
  (27,-.044,.327,1.62,-97,6,-3,-8,-6,-.034,.061,3),
  (34,-.032,.306,1.673,-108,3,-3,-7,1,-.029,.061,4),
  (40,-.015,.398,1.621,-86,1,-1,-2,5,-.014,.08,8),
  (46,.004,.492,1.439,-28,0,0,6,12,.01,.105,13),
  (49,.012,.514,1.32,1,0,-1,9,13,.023,.124,16),
  (54,.024,.476,1.139,34,4,-1,11,14,.037,.136,18),
  (60,.06,.425,1.075,43,9,4,14,16,.052,.135,16),
  (68,.112,.372,1.059,37,13,15,16,15,.045,.127,14),
  (80,.103,.318,1.121,8,11,24,15,12,.034,.108,10),
  (91,.037,.359,1.18,-27,13,20,8,8,.01,.084,7),
  (100,*N)]
 d=1 if direction=='right' else -1
 return [(0,*N),
  (11,-d*.05,.34,1.203,-44,20*d,-3*d,-5*d,3-4*d,-d*.019,.087,7),
  (26,-d*.172,.285,1.466,-79,46*d,-5*d,-24*d,-14*d,-d*.055,.075,5),
  (33,-d*.161,.299,1.506,-88,49*d,-6*d,-22*d,-6*d,-d*.051,.074,5),
  (39,-d*.111,.373,1.486,-75,51*d,-4*d,-11*d,7*d,-d*.025,.092,8),
  (44,-d*.052,.455,1.416,-44,51*d,-1*d,1*d,14*d,0,.108,13),
  (48,d*.006,.508,1.32,-2,50*d,0,11*d,18*d,d*.021,.121,16),
  (52,d*.085,.472,1.217,32,48*d,2*d,21*d,21*d,d*.042,.13,17),
  (60,d*.171,.389,1.101,44,38*d,5*d,27*d,22*d,d*.057,.135,16),
  (69,d*.185,.324,1.072,37,32*d,14*d,25*d,20*d,d*.058,.128,14),
  (80,d*.127,.306,1.112,6,17*d,24*d,15*d,12*d,d*.036,.107,11),
  (90,d*.049,.349,1.161,-26,14,14*d,8*d,8,d*.012,.086,7),
  (100,*N)]
def variation(direction,tempo):
 seq=[]
 for k in cuts(direction):
  t=k[0];p=list(k[1:])
  effort=smooth(t/25)*(1-smooth((t-34)/13))
  exit=smooth((t-50)/10)*(1-smooth((t-68)/23))
  if direction=='left':
   p[1]-=.082*smooth((t-32)/13)*(1-smooth((t-52)/18))
   p[6]+=7*smooth((t-37)/7)*(1-smooth((t-48)/10))
   p[4]+=32*effort
   p[0]-=.062*effort
   p[3]-=8*effort
   p[2]-=.033*effort
   p[1]-=.064*exit
   p[2]+=.05*exit
   p[3]-=9*exit
   p[0]+=.032*exit
  if tempo=='quick':
   p=list(mix(p,N,.255*effort+(.04 if direction=='right' else .14)*exit))
   if direction=='thrust':
    p[3:6]=k[4:7]
    if t>=39:p[1:3]=k[2:4]
  elif tempo=='heavy':
   p[3]-=6*effort if direction!='thrust' else 0
   p[6]*=1+.1*effort
   p[9]+=.014*(exit+effort)
   p[10]+=1.8*smooth((t-40)/9)*(1-smooth((t-63)/20))
  seq.append((t,*p))
 return seq

def guard(d):
 if d=='up':return (.01,.392,1.569,-59,50,5,-2,6,-.013,.09,7)
 if d=='thrust':return (-.065,.318,1.136,24,9,3,-12,-4,-.024,.116,10)
 z=1 if d=='right' else -1
 return (-.15*z,.372,1.26,-63,22*z,-9*z,-18*z,-6*z,-z*.028,.097,7)

def defense(direction,impact):
 pose=guard(direction)
 back=list(pose);back[1]-=.059;back[2]-=.024
 back[3]-=7;back[6]+=4 if direction!='left' else -4
 back[9]+=.023;back[10]-=4
 receive=list(mix(back,pose,.46))
 receive[0]+=.031 if direction in ('up','left') else -.024
 receive[1]-=.009;receive[2]-=.058
 receive[5]+=3.2 if direction in ('up','left') else -3.2
 receive[10]+=1.4
 hold=[(26,*pose),(34,*back),(46,*receive)] if impact else [(26,*pose),(48,*pose)]
 keys=[(0,*N),*hold,(74,*N)]
 if direction=='thrust':
  side=(-.11,.326,1.189,-6,23,-23,-11,-3,-.019,.099,8)
  keys=[keys[0],(12,*side),*hold,(62,*side),keys[-1]]
 return lambda f:spline(keys,f)
def attack(direction,tempo,blocked):
 keys=variation(direction,tempo)
 def at(t):return spline(keys,t)
 if not blocked and direction=='right':
  def release(t):
   p=list(at(t))
   u=smooth((t-49)/8)*(1-smooth((t-69)/18))
   for j,v in enumerate((-.04,.04,.02,-4,-8)):p[j]+=u*v
   return p
  return release
 if not blocked:return at
 # Stop at the forward boundary of the training buckler. No damage on rebound.
 onset=next(i/20 for i in range(0,1040) if gap(at(i/20),V((0,-1.79,1.32)) if direction=="thrust" else CENTER)<.214)
 touch=at(onset)
 rebound=list(at(onset-(2.7 if direction!='thrust' else 5.5)))
 rebound[1]-=.053;rebound[6]-=2;rebound[9]+=.009
 settle=list(mix(rebound,N,.26));settle[1]-=.047
 # Keep the return to the side of the original contact.
 if direction=='thrust':
  rebound[5]=4
  settle[5]=5
  rebound[3]-=2
 else:
  # Elliptic exit to the loading side. The point does not trace the same arc backward.
  turn=-1 if direction=='right' else 1
  settle[5]+=turn*6
  settle[2]-=.055
 exit=list(mix(settle,N,.58));exit[1]-=.022;exit[2]-=.045;exit[9]+=.008
 exit[6]+=-3 if direction=='right' else 2
 check=list(mix(exit,N,.84));check[1]+=.005;check[3]-=2;check[10]-=.75
 keys2=[(onset+1,*touch),(onset+6,*rebound),(onset+14,*settle),(76,*exit),(91,*check),(100,*N)]
 def react(t):
  if t>onset+1:
   pose=list(spline(keys2,t))
   # Hands rebound first. Hips and chest carry through, then recenter.
   lag=2.15*smooth((t-onset-1)/4)*(1-smooth((t-65)/23))
   pose[6:]=spline(keys2,t-lag)[6:]
   return pose
  if t>onset-1:
   u=(t-onset+1)/2
   t=onset-(1-u)**2
  return at(t)
 return react

def clips():
 for d,label in zip(DIRS,LABELS):
  for tempo in ('normal','quick','heavy'):
   word,duration=TEMPO[tempo]
   for blocked in (False,True):
    kind='stop' if blocked else 'cut'
    yield dict(id=f'{d}_{tempo}_{kind}',direction=d,kind=kind,tempo=tempo,
      title=label+' · '+word+(' · Blok' if blocked else ''),frames=duration,hold=round(.33*duration)),attack(d,tempo,blocked)
  for react in (False,True):
   kind='parry' if react else 'guard'
   yield dict(id=d+'_'+kind,direction=d,kind=kind,tempo='',title=['Sağ','Sol','Üst','Alt'][DIRS.index(d)]+' gard'+(' · Savuşturma' if react else ''),frames=74,hold=26),defense(d,react)

