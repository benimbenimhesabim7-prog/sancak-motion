"""Install pinned, local-only animation tooling. No npm lifecycle scripts."""
from pathlib import Path
from urllib.request import urlopen,Request
import json,hashlib,base64,io,tarfile,time
root=Path(__file__).resolve().parents[1]
d=root/'Eklentiler4'
manifest={}
def get(url):
 for attempt in range(3):
  try:
   with urlopen(Request(url,headers={'User-Agent':'SancakMotion4'}),timeout=30) as f:return f.read()
  except Exception:
   if attempt==2:raise
   time.sleep(2)
def place(name,content,url):
 p=d/name
 assert p.resolve().is_relative_to(d.resolve())
 p.parent.mkdir(exist_ok=True,parents=True)
 if p.exists() and p.read_bytes()!=content:raise ValueError(f'Unexpected change {p}')
 if not p.exists():p.write_bytes(content)
 manifest[name]={'url':url,'bytes':len(content),'sha256':hashlib.sha256(content).hexdigest()}
def pkg(repo,ver,key,folder):
 url='https://registry.npmjs.org/'+repo+'/-/'+repo.split('/')[-1]+'-'+ver+'.tgz'
 blob=get(url)
 assert base64.b64encode(hashlib.sha512(blob).digest()).decode()==key
 for m in (t:=tarfile.open(fileobj=io.BytesIO(blob),mode='r:gz')):
  if not m.isfile():continue
  n=m.name.removeprefix('package/')
  if n.endswith('.map') or (folder=='vision' and n.endswith('.cjs')):continue
  place(folder+'/'+n,t.extractfile(m).read(),url)
 print(repo,ver,flush=True)
pkg('@mediapipe/tasks-vision','0.10.21','TuhKH+credq4zLksGbYrnvJ1aLIWMc5r0UHwzxzql4BHECJwIAoBR61ZrqwGOW6ZmSBIzU1t4VtKj8hbxFaKeA==','vision')
pkg('kalidokit','1.1.5','cLaPfCK5UB1QUesFSF12s1/ZsOz4FMcaZDqfFoIYYAzouAjzreishAKIMuoN4zhz2KLuJudGKYWVjI+VVb0W1Q==','kalidokit')
pkg('keyframe-resample','0.1.0','z1au6Q6qCWP734q44t/5SyGwNydC7MvOWo2ZETAz7ZqAgtcyb5EGO7jwgk3DEH7CaDtb0DkGec9iwVpeDWX5dA==','resample')
for file,url in {
 'vision/LICENSE-APACHE':'https://raw.githubusercontent.com/google-ai-edge/mediapipe/v0.10.21/LICENSE',
 'vision/pose_landmarker_lite.task':'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',

}.items():
 place(file,get(url),url)
sample=root/'Tests/qa4001/pose.jpg'
if not sample.exists():sample.write_bytes(get('https://storage.googleapis.com/mediapipe-assets/pose.jpg'))
(d/'sources.json').write_text(json.dumps(manifest,indent=2))
print(len(manifest),sum(x['bytes'] for x in manifest.values()))
