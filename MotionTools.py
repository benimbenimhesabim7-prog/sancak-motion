"""Verified, resumable local-only Kimodo Q8_0 and SOMA RP motion downloads."""
from pathlib import Path
import os,time,concurrent.futures as futures,hashlib,json,urllib.request as u,random,threading,shutil
base=Path(os.environ['LOCALAPPDATA'])/'SancakMotion'/'V5'/'weights'
base.mkdir(exist_ok=True,parents=True)
spec=[
 ('LocalAI-io/Kimodo-SOMA-RP-v1.1-GGML','65f8b8ab34ee7524161cc87b20ae4cb4f5d3a12d','models/kimodo-soma-rp-v1.1-f32.gguf','3bf1229f4c1eff1d28f5196a854113da2df9a11a5e21c60694630903bf948ee4'),
 ('LocalAI-io/Llama-3-Kimodo-GGML','f583f3ee2b093f6d9ec524463b4152622abf11a6','Llama-3-Kimodo-Q8_0.gguf','b26d0e74b115b33a7f2df5aca04426548365e99217cd590986f8abc4172e4c5c')]
def req(url,headers=None):
 return u.urlopen(u.Request(url,headers={'User-Agent':'SancakMotion-local/5',**(headers or {})}),timeout=65)
def filehash(file):
 with file.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def large(url,file,n,digest):
 if file.exists():
  if filehash(file)!=digest: raise ValueError('Unexpected model hash '+file.name)
  return
 start=time.monotonic()
 part=file.with_suffix('.partial');state=file.with_suffix('.progress')
 if not part.exists():
  if shutil.disk_usage(base).free<n+3*2**30:raise RuntimeError('Disk space')
  with part.open('xb') as fd:fd.truncate(n)
 block=32*2**20
 count=(n+block-1)//block
 done=set(map(int,state.read_text().split())) if state.exists() and part.stat().st_size==n else set()
 lock=threading.Lock()
 def piece(i):
  a=i*block;b=min(n,a+block)-1
  for retry in range(9):
   try:
    with req(url,{'Range':f'bytes={a}-{b}'}) as r,part.open('r+b') as fd:
     if r.status!=206 or r.headers.get('Content-Range')!=f'bytes {a}-{b}/{n}':raise ValueError('Range '+str(r.status)+' '+str(r.headers.get('Content-Range')))
     fd.seek(a)
     while fd.tell()<=b:
      buf=r.read(min(1024*1024,b+1-fd.tell()))
      if not buf:raise IOError('Incomplete')
      fd.write(buf)
    with lock:
     done.add(i)
     with state.open('a') as w:w.write(str(i)+'\n')
     if len(done)%4==0 or len(done)==count or len(done)<3: print(file.name,len(done),count,'blocks',round(time.monotonic()-start),'s',flush=True)
    return
   except Exception as exc:
    print('retry',i,retry,type(exc).__name__,str(exc)[:105],flush=True)
    if retry>=8:raise
    time.sleep(min(2**retry,20)+random.random())
 with futures.ThreadPoolExecutor(5) as pool:list(pool.map(piece,[i for i in range(count) if i not in done]))
 if filehash(part)!=digest:raise ValueError('Failed model SHA-256')
 part.rename(file);state.unlink(missing_ok=True)
 print('verified',file.name,digest,flush=True)
def main():
 expected={Path(name).name:sha for _,_,name,sha in spec}
 expected['tokenizer.gguf']='81614aca62a98846c02b72cc2e5378e5bdce8b4d507b88f96eb1faa90dae607e'
 if all((base/name).is_file() for name in expected):
  for name,sha in expected.items():
   print('SHA-256 • '+name,flush=True)
   if filehash(base/name)!=sha:raise ValueError('Unexpected model hash '+name)
  return
 for repo,rev,name,wanted in spec:
  folder=base/repo.split('/')[-1];folder.mkdir(exist_ok=True)
  url='https://huggingface.co/'+repo+'/resolve/'+rev+'/'
  meta=json.loads(req('https://huggingface.co/api/models/'+repo+'/revision/'+rev+'?blobs=true').read())
  files={x['rfilename']:x for x in meta['siblings']}
  for label in ['README.md','NOTICE','SHA256SUMS','LICENSE-META-LLAMA-3.txt']:
   if label in files and not (folder/label).exists():
    data=req(url+label).read()
    if hashlib.sha1(b'blob '+str(len(data)).encode()+b'\0'+data).hexdigest()!=files[label]['blobId']:raise ValueError(label)
    (folder/label).write_bytes(data)
  for key in ['tokenizer.gguf',name]:
   if key not in files:continue
   info=files[key];sha=info['lfs']['sha256']
   if key=='tokenizer.gguf' and sha!='81614aca62a98846c02b72cc2e5378e5bdce8b4d507b88f96eb1faa90dae607e':raise ValueError(key)
   if key==name and sha!=wanted:raise ValueError('Unexpected hash')
   large(url+key,base/Path(key).name,info['size'],sha)


# Sancak Motion setup. SPDX-License-Identifier: GPL-3.0-or-later
import zipfile, subprocess, tempfile, sys
here=Path(__file__).resolve().parent
home=base.parent
downloads=home/'downloads'
engine=here/'Kimodo-Engine.zip'
arch='94e89f76d9d18bddce565adaa539cc431bf692d2f01217078fd83781093e4e8c'
gh='https://github.com/'
def fetch(dest,url,sha):
 dest.parent.mkdir(parents=True,exist_ok=True)
 if not dest.exists():
  print('Downloading',dest.name,flush=True)
  with tempfile.TemporaryDirectory(dir=dest.parent) as folder:
   temp=Path(folder)/dest.name
   with req(url) as r,temp.open('wb') as w:
    while chunk:=r.read(1048576):
     w.write(chunk)
     if w.tell()%(8*1048576)==0:print(dest.name,w.tell()//1048576,'MiB',flush=True)
   if filehash(temp)!=sha:raise ValueError('SHA256 '+dest.name)
   temp.rename(dest)
 if filehash(dest)!=sha:raise ValueError('Existing file differs: '+str(dest))
 print('Verified',dest)
 return dest

def extract(archive,target):
 # Never replace an existing installation.
 if target.exists():raise FileExistsError(str(target))
 target.parent.mkdir(parents=True,exist_ok=True)
 with tempfile.TemporaryDirectory(dir=target.parent) as folder:
  temp=Path(folder)/'new'
  with zipfile.ZipFile(archive) as z:
   for name in z.namelist():
    if not (temp/name).resolve().is_relative_to(temp.resolve()):raise ValueError(name)
   z.extractall(temp)
  temp.rename(target)

def install_engine():
 if filehash(engine)!=arch:raise ValueError('Kimodo engine SHA256 mismatch')
 (home/'logs').mkdir(exist_ok=True)
 with zipfile.ZipFile(engine) as z:
  for name in z.namelist():
   dest=home/name
   data=z.read(name)
   if dest.exists():
    if dest.read_bytes()!=data:raise ValueError('Different engine already installed: '+str(dest))
   else:
    dest.parent.mkdir(parents=True,exist_ok=True)
    with dest.open('xb') as w:w.write(data)
 print('Kimodo CPU + Vulkan OK')

def setup(key):
 if key=='1':
  install_engine()
  print('Built with Meta Llama 3. Review both model licenses before downloading 9.28 GB:')
  for repo,*_ in spec:print('https://huggingface.co/'+repo)
  if '--models' in sys.argv or input('Download models? / Modeller indirilsin mi? [YES] ').strip()=='YES':
   main()
   for p,n in [('kimodo-soma-rp-v1.1-f32.gguf',1133166784),('Llama-3-Kimodo-Q8_0.gguf',8142058752),('tokenizer.gguf',7295054)]:
    if (base/p).stat().st_size!=n:raise ValueError(p)
   print('Kimodo OK')
 elif key=='2':
  fetch(here/'Eklentiler4/vision/pose_landmarker_lite.task','https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task','59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a')
 elif key=='3':
  fetch(home/'src/justrigit-main/dist/justrigit.html','https://raw.githubusercontent.com/SuddleMercury/justrigit/144ff20a1f6163812c6cc2cd7042a8b1eebdc732/dist/justrigit.html','65196e71e05297c70a1100570d8ff19778c98694be60413818704b332bd62479')
 elif key=='4':
  if (home/'stunt/Stunt Double/bin64/dance.exe').is_file():return print('Already installed')
  name='StuntDouble-4.296-win64.zip'
  extract(fetch(downloads/name,gh+'arishapiro/StuntDouble/releases/download/v4.296/'+name,'3dab6a1512665822d7dff58ec6b9cafc05b2f60c38ac0b0fee234aa8a62cba88'),home/'stunt')
  print('Read the Stunt Double EULA before using sample motions.')
 elif key=='5':
  name='freemocap_2.0.0-alpha.26_windows-x64-cpu.exe'
  installer=fetch(downloads/name,gh+'freemocap/freemocap/releases/download/v2.0.0-alpha.26/'+name,'d18544c6c70e938f434db37038457a1969e8e0b559074c9b1d01bcb5ab29224e')
  seven=Path(os.environ['ProgramFiles'])/'7-Zip/7z.exe'
  if not seven.exists():return print('Run the verified installer separately or install 7-Zip and retry.')
  if (home/'freemocap/FreeMoCap.exe').is_file():return print('Already installed')
  with tempfile.TemporaryDirectory(dir=home) as folder:
   tmp=Path(folder)
   subprocess.run([str(seven),'x',str(installer),'-o'+folder,'$PLUGINSDIR/app-64.7z'],check=True)
   subprocess.run([str(seven),'x',str(tmp/'$PLUGINSDIR/app-64.7z'),'-o'+str(tmp/'app')],check=True)
   if not (tmp/'app/FreeMoCap.exe').is_file():raise ValueError('FreeMoCap layout')
   if (home/'freemocap').exists():raise FileExistsError('freemocap')
   (tmp/'app').rename(home/'freemocap')
 elif key=='6':
  root=gh+'CorridorTech/PoseCap/releases/download/v1.0.8-win.2/'
  for name,sha in [('posecap-1.0.8.zip','c7f82ddba3a91463e8aa8b6b66b585bd9e7bb9345a8be165e56bba97d601a78f'),('posecap-mediapipe-bootstrap-1.0.8-win.2.zip','ba10554a218a4042243473a4a09d28e2c9dc10c164bb606819b1187f6edea806')]:
   fetch(downloads/name,root+name,sha)
 elif key=='7':
  fetch(downloads/'FreeClipMoCap-source.zip','https://codeload.github.com/rnsfh/FreeClipMoCap/zip/ba7bf9d24a609a029e5435003518ae06c09e731c','c88e035d0e591e570a0394ae2ea04235eb1d7b9f0eb9686d70bc5441229b49f4')
 elif key=='8':
  downloads.mkdir(exist_ok=True)
  if (downloads/'rigger-sancak.zip').exists():return print('Already packaged')
  with zipfile.ZipFile(downloads/'rigger-sancak.zip','x',zipfile.ZIP_DEFLATED) as z:
   root=here/'Kaynak/Rigger/rigger'
   for p in root.rglob('*'):
    if p.is_file() and '__pycache__' not in p.parts:z.write(p,p.relative_to(root))
  print(downloads/'rigger-sancak.zip')
 else:print('Unknown selection')

if __name__=='__main__' and len(sys.argv)==3 and sys.argv[1]=='--setup' and sys.argv[2] in list('12345678'):
 sys.stdout.reconfigure(encoding='utf-8')
 key=sys.argv[2]
 if key=='1':sys.argv.append('--models')
 try:setup(key)
 except Exception as ex:
  print('ERROR:',str(ex)[:250])
  sys.exit(1)
 sys.exit(0)

if __name__=='__main__':
 print('Sancak Motion | See MOTION-TOOLS.md for terms, requirements and Blender setup.')
 while True:
  print('1 Kimodo   2 MediaPipe   3 JustRigIt   4 Stunt Double   5 FreeMoCap')
  print('6 PoseCap packages   7 FreeClipMoCap source   8 Rigger package   0 Exit')
  choice=input('Select / Secim: ').strip()
  if choice=='0':break
  try:setup(choice)
  except Exception as ex:print('ERROR:',ex)
