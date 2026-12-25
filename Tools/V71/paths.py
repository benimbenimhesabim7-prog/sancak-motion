from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from forms import *
for m,fn in clips():
 n=m['frames'];rate=100/n if m['tempo'] else 1
 gaps=[gap(fn(i/4*rate),V((0,-1.79,1.32)) if m["direction"]=="thrust" else CENTER) for i in range(n*4+1)]
 print(m['id'],round(min(gaps),3),[i/4 for i,g in enumerate(gaps) if g<(.22 if m['kind']=='stop' else .19) and (gaps[i-1]>=(.22 if m['kind']=='stop' else .19) or gaps[i+1]>=(.22 if m['kind']=='stop' else .19))])
