from pathlib import Path
source=Path('Tools/V71/bake.py').read_text().split('# Standardize')[0]
exec(source)
from forms import smooth
for index,offset in enumerate([(0,.04,.03,0,0),(-.025,.06,.038,-4,-3),(-.04,.04,.02,-4,-8),(-.02,.015,0,-6,-10),(-.015,.012,.014,-5,-7),(-.02,.036,.04,-6,-7),(-.07,.035,.025,-5,0)]):
 for meta,path in clips():
  if meta['id']!='right_normal_cut':continue
  def adjusted(t):
   p=list(path(t));u=smooth((t-49)/8)*(1-smooth((t-69)/18))
   for j,v in enumerate(offset):p[j]+=v*u
   return p
  meta['id']=str(index)
  generate(meta,adjusted)
