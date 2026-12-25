"""Body mechanics authored on top of the sword path. Time 0..100, defence 0..74."""
from math import sin,pi
from mathutils import Vector as V,Matrix as M
from forms import smooth

def interval(t,a,b):return smooth((t-a)/(b-a))
def hill(t,a,b,c,d):return interval(t,a,b)-interval(t,c,d)
def lift(t,a,b):return sin(pi*min(1,max(0,(t-a)/(b-a))))**2
def balance(meta,t):
 d=meta['direction'];defend=not meta['tempo']
 if defend:
  load=hill(t,2,23,28,55)
  absorb=hill(t,26,34,37,65) if meta['kind']=='parry' else 0
  return (-.006*load+.011*absorb,.013*load-.044*absorb,.004*load+.014*absorb,
          -2.4*absorb,2*load+1.5*absorb,0,0,0,0)
 stride=meta['step']
 # The heel does not release until the player commits. Front contact leads the cut.
 start,land,leave,back=meta['supports']
 lead=hill(t,start,land,leave,back)
 flight=lift(t,start,land)+.76*lift(t,leave,back)
 unload=hill(t,11,32,34,49)
 press=hill(t,31,51,54,80)
 recover=hill(t,57,74,79,99)
 stop=meta['kind']=='stop'
 check=hill(t,48,55,58,77) if stop else 0
 sway=hill(t,40,54,58,77)
 # Pelvis loads the rear leg, crosses forward, then lets the lead foot recover.
 x=-.037*unload+.024*press-.033*recover
 advance=-.022*unload+(.099 if d=='thrust' else .074)*press-.023*check-.004*recover
 lower=.011*unload+.006*recover+.009*check
 roll=-2.1*unload+1.65*press-1.25*recover
 reach=2.2*interval(t,29,43)*(1-interval(t,51,65))-1.6*recover
 # Heel travel about a fixed toe support. The front shoe stays level in stance.
 heel=(9.8 if d=='thrust' else 6.8)*hill(t,34,49,55,72)
 footpitch=5*lift(t,start,land-3)-3.5*lift(t,leave+1,back)
 return x,advance,lower,roll,reach,lead,flight,heel,footpitch

def step_spec(m):
 if not m['tempo']:return
 amount={'quick':.82,'normal':1,'heavy':1.10}[m['tempo']]
 m['step']=round(amount*{'up':.098,'left':.094,'right':.11,'thrust':.165}[m['direction']],5)
 m['supports']=[34,43 if m['direction']=='thrust' else 45,72 if m['kind']=='stop' else 75,94]

def foot_target(side,sign,ankle,params,meta):
 x,fwd,lower,roll,reach,lead,flight,heel,pitch=params
 p=ankle+V((sign*.074,-sign*.174,0))
 R=M.Rotation(-sign*pi/20,3,'Z')
 if sign<0:
  pivot=p+V((-.04,-.249,-ankle.z))
  T=M.Rotation(heel*pi/180,3,'X')
  return pivot+T@(p-pivot),T@R
 else:
  p+=V((-.016*lead,-meta.get('step',0)*lead,.052*flight))
  return p,M.Rotation(pitch*pi/180,3,'X')@R
