"""Release checks. Run in the studio folder after Blender and the two desktop QA runs."""
import json, math, pathlib, subprocess, sys
from imageio_ffmpeg import get_ffmpeg_exe
base=pathlib.Path(__file__).resolve().parents[2]
qa=base/'Tests/V71'
def load(path):
 return json.loads(path.read_text(encoding="utf-8-sig"))
data=load(qa/'blender.json')
d=load(qa/'duels.json')
body=load(qa/'self.json')
assert len(data)==len(body)==32 and sorted(data)==sorted(body)
assert len(d)==4 and all(not t['bladeBody'] and not t['bladeOverlap'] for t in d)
assert not any(t['overlap'] for t in body.values())
assert max(row['palmSubMM'] for row in data.values())<1
assert max(row['footMM'] for row in data.values())<1
edges=[];maxSide=[];settle=[]
for version in ['V7','V71']:
 tips=load(base/('Tests/'+version+'/tips.json'))
 edges.append(load(qa/('edge-'+version+'.json'))['left_normal_cut']['peak'])
 maxSide.append(round(100*max(abs(p[0]) for p in tips['thrust_quick_cut'][42:64]),2))
 p=tips['left_normal_stop']
 settle.append(round(100*sum(math.dist(p[i],p[i-1]) for i in range(92,101)),2))
assert edges[1]<7 and maxSide[1]<2 and settle[1]>2
assert len(load(qa/'edge-V71.json'))==18 and all(x['peak']<7 for x in load(qa/'edge-V71.json').values())
for name in ['qa7101','qa7102']:
 run=(base/'Logs'/(name+'.log')).read_text(encoding='utf-8-sig').split('Başlıyor')[-1]
 assert 'PASS '+name in run and 'FAIL' not in run
 if name=='qa7101':assert 'scenarios 76' in run
 else:assert 'MP4 PASS 1920x1080 750' in run
movie=base/'Outputs/V71/Sancak-71.mp4'
proc=subprocess.run([get_ffmpeg_exe(),'-xerror','-i',str(movie),'-map','0:v:0','-map','0:a:0','-f','null','-'],capture_output=True,check=True)
desc=proc.stderr.decode(errors='replace')
for tag in ('1920x1080','30 fps','Video: h264','Audio: aac','00:00:25.00'):assert tag in desc,tag
report=dict(leftCutPeakDeg=edges,thrustMaxXcm=maxSide,leftStopExitCM=settle,maxPalmMM=max(t['palmSubMM'] for t in data.values()),maxPlantedMM=max(t['footMM'] for t in data.values()),selfFrames=sum(t['samples'] for t in body.values()),duelFrames=sum(t['last']-t['first']+1 for t in d),shots=11,frames=750)
print('PASS',report)
(qa/'release.json').write_text(json.dumps(report,indent=2))
