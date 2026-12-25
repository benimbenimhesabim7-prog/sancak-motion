"""Deterministic foley for both the court and its recorded sequence. No external samples."""
import json,math,sys,wave
from pathlib import Path
import numpy as np
base=Path(__file__).resolve().parents[2]
out=base/'Outputs/V71'
rate=48000
rand=np.random.default_rng(717)
def noise(t,lo,hi):
 spec=np.fft.rfft(rand.normal(size=t.size))
 freq=np.fft.rfftfreq(t.size,1/rate)
 spec*=1/((1+(lo/np.maximum(.01,freq))**6)*(1+(freq/hi)**6))
 band=np.fft.irfft(spec,n=t.size)
 return band/band.std()
def save(file,x):
 with wave.open(str(file),'wb') as w:
  w.setnchannels(1);w.setsampwidth(2);w.setframerate(rate)
  w.writeframes((np.clip(x,-.985,.985)*32767).astype('<i2').tobytes())
def sound(kind):
 t=np.arange(int(rate*(1.27 if kind=='ring' else .52)))/rate
 if kind=='swing':
  x=(noise(t,65,380)*.64+noise(t,440,1900)*.31+noise(t,3000,8400)*.12)*np.exp(-((t-.14)/.064)**2)
  x+=.23*np.sin(2*np.pi*t*(180-144*t))*np.exp(-((t-.15)/.062)**2)
 elif kind=='ring':
  x=noise(t,1400,14500)*.69*np.exp(-t*102)+noise(t,200,1000)*.41*np.exp(-t*26)
  for i,hz in enumerate([506,1178,1651,2604,3612,4944,7013,8390]):
   x+=np.sin(2*np.pi*t*hz+2*i)*np.exp(-t*(8+i*.48))*.29
   x+=np.sin(2*np.pi*t*(hz+8.5)+i)*np.exp(-t*(12+i))*.15
 else:
  x=1.34*np.sin(2*np.pi*(72*t-1.4*np.exp(-t*103)))*np.exp(-t*23)
  x+=noise(t,92,820)*np.exp(-t*35)*.63+noise(t,1600,7100)*np.exp(-t*120)*.71
  x+=.47*np.sin(2*np.pi*149*t)*np.exp(-t*21)
 for ms,gain in [(38,.085),(87,.06),(126,.033)]:
  x+=np.roll(x,int(ms*.001*rate))*gain
 x*=np.minimum(t*1400,1)*np.minimum((t[-1]-t)*40,1)
 return x/np.max(np.abs(x))*dict(swing=.39,ring=.72,leather=.86)[kind]
samples={k:sound(k) for k in ('swing','leather','ring')}
for k,x in samples.items():save(out/(k+'.wav'),x)
if '--mix' in sys.argv:
 lines=(base/'Logs/qa7102.log').read_text(encoding='utf-8-sig').splitlines()
 track=json.loads(next(s.split('MIX7 ')[1] for s in reversed(lines) if 'MIX7 ' in s))
 t=np.arange(track['frames']*1600)/rate
 a=noise(t,75,670)*(.007+.002*np.sin(t*2.45))
 for k,sec,speed in track['events']:
  x=samples[k];off=round(sec*rate)
  y=np.interp(np.arange(0,len(x)-1,speed),np.arange(len(x)),x)
  a[off:off+len(y)]+=y[:len(a)-off]
 a*=np.minimum(t*7,1)*np.minimum((t[-1]-t)*4,1)
 save(base/'Tests/V71/talim.wav',a)
 print('MIX',len(track['events']),len(t)/rate,'seconds')
