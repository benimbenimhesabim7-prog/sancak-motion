# SPDX-License-Identifier: GPL-3.0-or-later
"""Two separate Kimodo inference processes. UTF-8 JSON on stdin, result on stdout.
No cloud services or model downloads are used by this runner.
"""
from pathlib import Path
import argparse,base64,ctypes as c,hashlib,json,math,os,random,sys,tempfile,threading,time,subprocess
from array import array
from contextlib import contextmanager

ROOT=Path(os.environ['LOCALAPPDATA'])/'SancakMotion'/'V5'
MODEL=ROOT/'weights/kimodo-soma-rp-v1.1-f32.gguf'
TEXT=ROOT/'weights/Llama-3-Kimodo-Q8_0.gguf'
TOKEN=ROOT/'weights/tokenizer.gguf'
CACHE=ROOT/'cache-q8-v1'
CACHE.mkdir(exist_ok=True,parents=True)
STOP=threading.Event()
MB=1024**2
METRICS=[]
def progress(t):
 print(t,file=sys.stderr,flush=True)
def digest(b):return hashlib.sha256(b).digest()

class Mem(c.Structure):
 _fields_=[('length',c.c_uint32),('percent',c.c_uint32)]+[(n,c.c_uint64) for n in ('total','available','commit','freecommit','virtual','availableVirtual','ext')]
def ram():
 m=Mem();m.length=c.sizeof(m)
 if not c.windll.kernel32.GlobalMemoryStatusEx(c.byref(m)):raise OSError('Bellek bilgisi alınamadı.')
 return m.available//MB,m.freecommit//MB
class GpuMem(c.Structure):
 _fields_=[('total',c.c_uint64),('available',c.c_uint64),('used',c.c_uint64)]
def gpu_init():
 try:
  nv=c.CDLL(str(Path(os.environ['SystemRoot'])/'System32/nvml.dll'))
  dev=c.c_void_p()
  if nv.nvmlInit_v2() or nv.nvmlDeviceGetHandleByIndex_v2(0,c.byref(dev)):return None
  return nv,dev
 except (OSError,AttributeError):return None
GPU=gpu_init()
def free_vram():
 if GPU:
  m=GpuMem()
  if not GPU[0].nvmlDeviceGetMemoryInfo(GPU[1],c.byref(m)):return m.available//MB
 return 0
class Working(c.Structure):
 _fields_=[('size',c.c_uint32),('faults',c.c_uint32)]+[(n,c.c_size_t) for n in ('peak','ws','pp','p','np','n','file','peakfile')]
def peak(p):
 m=Working();m.size=c.sizeof(m)
 if c.windll.psapi.GetProcessMemoryInfo(c.c_void_p(int(p._handle)),c.byref(m),m.size):return m.peak//MB
 return 0
def sizes():
 return all(p.exists() and p.stat().st_size==n for p,n in ((MODEL,1133166784),(TEXT,8142058752),(TOKEN,7295054)))
def validate(data,n):
 if len(data)!=n*4:raise ValueError('Klip verisi eksik.')
 a=array('f');a.frombytes(data)
 if not all(math.isfinite(x) for x in a):raise ValueError('Sonuçta geçersiz sayılar bulundu.')
 return a
def run_step(name,params,work,profile,seconds=540):
 cpu=name=='kmd-encode'
 label='Metin' if cpu else 'Hareket'
 mem,commit=ram()
 if mem<850 or commit<2250:raise RuntimeError('Yeterli bellek kalmadı. Büyük uygulamaları kapatıp tekrar dene.')
 free=free_vram()
 options=[]
 if profile!='cpu' and free>=(2100 if cpu else 2550) and (ROOT/'bin/vk'/f'{name}.exe').exists():
  count=2 if profile=='eco' or free<3100 else 4 if free<4550 else 8
  options.append(('vk',count))
  if count>2:options.append(('vk',2))
 options.append(('cpu',2))
 for mode,chunk in options:
  if STOP.is_set():raise InterruptedError('Üretim iptal edildi.')
  if mode=='cpu' and not cpu and ram()[0]<1500:raise RuntimeError('İşlemciye geçiş için en az 1,5 GB boş RAM gerekiyor.')
  msg='RTX · Vulkan' if mode=='vk' else 'İşlemci'
  progress(f'{label} · {msg}'+(f' · {chunk} katman' if cpu else ''))
  env={**os.environ,'KIMODO_THREADS':'4' if profile=='eco' or mem<2500 else '7',
       'OMP_NUM_THREADS':'1','KIMODO_BACKEND':'cpu' if mode=='cpu' else 'vulkan',
       'KIMODO_TEXT_LAYER_CHUNK':str(chunk),'KIMODO_TEXT_RESIDENT_LIMIT_MIB':'1024',
       'KIMODO_MOTION_LAYER_CHUNK':'2' if profile=='eco' else '4','KIMODO_PROFILE':'1'}
  logfile=work/(name+mode+'.log');t0=time.perf_counter();initial=free_vram();low=initial
  with logfile.open('wb') as out:
   with subprocess.Popen([str(ROOT/'bin'/mode/(name+'.exe'))]+[str(p) for p in params],
          cwd=work,env=env,stdout=out,stderr=out,stdin=subprocess.DEVNULL,creationflags=subprocess.CREATE_NO_WINDOW) as p:
    try:
     while p.poll() is None:
      if STOP.wait(.11):raise InterruptedError('Üretim iptal edildi.')
      if time.perf_counter()-t0>seconds:raise TimeoutError('İşlem zaman sınırına ulaştı.')
      low=min(low,free_vram())
     high=peak(p)
    finally:
     if p.poll() is None:p.terminate();p.wait()
  elapsed=round(time.perf_counter()-t0,2)
  log=logfile.read_text(encoding='utf8',errors='replace')
  used='vk' if mode=='vk' and 'using Vulkan device' in log else 'cpu'
  METRICS.append(dict(stage=name,requested=mode,backend=used,chunk=chunk,threads=env['KIMODO_THREADS'],
        peakWorkMiB=high,freeGpuStartMiB=initial,gpuChangeMiB=initial-low,seconds=elapsed,code=p.returncode))
  if p.returncode==0:return
  (ROOT/'logs'/('last-'+name+'-'+mode+'.txt')).write_text(log[-5000:],encoding='utf-8')
  progress(f'{msg} işlemi tamamlanamadı ({p.returncode}).')
 raise RuntimeError('Yerel üretici hatası. SancakMotion/V5/logs klasörüne bak.')
@contextmanager
def single_job():
 import msvcrt
 with (ROOT/'generation.lock').open('a+b') as f:
  f.seek(0)
  try:msvcrt.locking(f.fileno(),msvcrt.LK_NBLCK,1)
  except OSError:raise RuntimeError('Başka bir Kimodo üretimi sürüyor.')
  try:yield
  finally:
   f.seek(0);msvcrt.locking(f.fileno(),msvcrt.LK_UNLCK,1)
def generate(req):
 if not sizes():raise ValueError('Model dosyaları henüz tamamlanmadı.')
 prompt=' '.join(str(req['prompt']).strip().split())
 if not 3<=len(prompt)<=280 or len(prompt.split())>50:raise ValueError('3–280 karakter ve en fazla 50 sözcük kullan.')
 seed=int(req.get('seed',42));steps=int(req.get('steps',25));frames=int(req.get('frames',90))
 if not 0<=seed<=2147483647 or not 30<=frames<=240 or not 8<=steps<=60:raise ValueError('Kare, adım veya tohum değeri sınır dışında.')
 profile=req.get('profile','auto')
 if profile not in ('eco','auto','cpu'):raise ValueError('Profil tanınmadı.')
 source=prompt.encode('utf8')
 key=digest(b'k5-Q8-1c2a8614-81614aca-b26d0e74\0'+source).hex()
 cache=CACHE/(key+'.bin')
 with single_job(),tempfile.TemporaryDirectory(dir=ROOT,prefix='run-') as stage:
  work=Path(stage)
  q=work/'input.txt';embedding=work/'embedding.f32';n=work/'noise.f32';dest=work/'capture'
  hit=False
  if req.get('cache',True) and cache.exists() and cache.stat().st_size==16416:
   b=cache.read_bytes()
   if digest(b[32:])==b[:32]:
    validate(b[32:],4096);embedding.write_bytes(b[32:]);hit=True
  if not hit:
   q.write_bytes(source)
   run_step('kmd-encode',[TEXT,q,embedding],work,profile)
   b=embedding.read_bytes()
   if max(map(abs,validate(b,4096)))<1e-8:raise RuntimeError('Metin vektörü boş.')
   if req.get('cache',True):
    tmp=work/'cache.tmp';tmp.write_bytes(digest(b)+b);tmp.replace(cache)
    for p in sorted(CACHE.glob('*.bin'),key=lambda p:p.stat().st_mtime,reverse=True)[128:]:
     if len(p.stem)==64 and p.stat().st_size==16416:p.unlink(missing_ok=True)
  else:progress('Metin önbellekten okundu.')
  rng=random.Random(seed)
  n.write_bytes(array('f',(rng.gauss(0.,1.) for _ in range(frames*369))).tobytes())
  run_step('kmd-sample-embedding',[MODEL,embedding,n,frames,steps,dest],work,profile)
  info=json.loads((dest/'skeleton.json').read_text())
  if info['frames']!=frames or len(info['names'])!=30 or info['fps']!=30:raise RuntimeError('SOMA iskeleti beklenen biçimde değil.')
  buf=(dest/'local_rotations_xyzw.f32').read_bytes()
  pos=(dest/'root_positions.f32').read_bytes()
  quats=validate(buf,frames*30*4)
  vec=validate(pos,frames*3)
  err=max(abs(sum(x*x for x in quats[i:i+4])-1.) for i in range(0,len(quats),4))
  if err>.015 or max(map(abs,vec))>80:raise ValueError('Hareket doğrulamayı geçemedi.')
  info.update(rot=base64.b64encode(buf).decode(),pos=base64.b64encode(pos).decode(),profile=profile,steps=steps,seed=seed,
        cache=hit,metrics=METRICS,maxNormError=err,motionHash=hashlib.sha256(buf+pos).hexdigest())
  return info
def watch():
 try:
  ch=os.read(0,32)
  if not ch or ch.strip()==b'STOP':STOP.set()
 except OSError:pass
if __name__=='__main__':
 sys.stdout.reconfigure(encoding='utf-8');sys.stderr.reconfigure(encoding='utf-8')
 parser=argparse.ArgumentParser()
 parser.add_argument('--command',choices=('generate','status','host'),default='generate')
 args=parser.parse_args()
 try:
  if args.command=='status':
   result=dict(ready=sizes(),ram=ram()[0],vram=free_vram(),vulkan=(ROOT/'bin/vk/kmd-encode.exe').exists(),entries=len(list(CACHE.glob('*.bin'))))
  else:
   data=json.loads(sys.stdin.buffer.readline().decode('utf-8-sig'))
   if args.command=='host':threading.Thread(target=watch,daemon=True).start()
   result=generate(data)
  print(json.dumps(result,separators=(',',':')),flush=True)
 except Exception as exc:
  progress(str(exc));sys.exit(1)
