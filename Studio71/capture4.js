// SPDX-License-Identifier: GPL-3.0-or-later
import * as T from 'three';
const urlFor=p=>new URL('../Eklentiler4/vision/'+p,import.meta.url).href;
const waitMedia=(v,event,action)=>new Promise((resolve,reject)=>{
 const done=ok=>{
  clearTimeout(timeout);v.removeEventListener(event,onload);v.removeEventListener('error',fail);
  if(ok)resolve();else reject(Error('Video açılamadı. MP4 (H.264) veya WebM kullan.'));
 };
 const onload=()=>done(true),fail=()=>done(false),timeout=setTimeout(fail,12000);
 v.addEventListener(event,onload);v.addEventListener('error',fail);
 action();
});
const asV=p=>new T.Vector3(p.x,-p.y,-p.z);
function extract(result,Pose){
 const pts=result.worldLandmarks[0],screen=result.landmarks[0];
 if(!pts||!screen||[11,12,13,14,15,16,23,24].some(i=>screen[i].visibility<.4))return null;
 const p=pts.map(asV),axis=p[24].clone().sub(p[23]);axis.y=0;
 if(axis.length()<.04)return null;
 const rot=new T.Quaternion().setFromUnitVectors(axis.normalize(),new T.Vector3(1,0,0));
 const arms=[[11,13],[13,15],[12,14],[14,16]].map(([a,b])=>p[b].clone().sub(p[a]).normalize().applyQuaternion(rot));
 if(arms.some(v=>!(v.lengthSq()>.95)))return null;
 const k=Pose.solve(pts,screen,{runtime:'mediapipe',enableLegs:false});
 const lean=x=>Number.isFinite(x)?T.MathUtils.clamp(x,-.4,.4):0;
 return {arms,yaw:lean(k?.Spine.y),bend:lean(k?.Spine.z)};
}
export function between(a,b,t){
 const mix=(x,y)=>T.MathUtils.lerp(x,y,t);
 return {arms:a.arms.map((v,i)=>v.clone().lerp(b.arms[i],t).normalize()),yaw:mix(a.yaw,b.yaw),bend:mix(a.bend,b.bend)};
}
export async function capture(file,progress){
 const movie=file.type.startsWith('video/')||/\.(mp4|webm|mov|m4v)$/i.test(file.name);
 const src=URL.createObjectURL(file),el=movie?document.createElement('video'):new Image();
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
 let detector;
 try{
  if(movie){
   el.muted=true;el.playsInline=true;el.preload='auto';
   await waitMedia(el,'loadeddata',()=>{el.src=src});
   if(!Number.isFinite(el.duration)||el.duration<=0)throw Error('Video süresi okunamadı.');
  }else{el.src=src;await el.decode()}
  const w=movie?el.videoWidth:el.naturalWidth,h=movie?el.videoHeight:el.naturalHeight;
  const scale=Math.min(1,720/Math.max(w,h));
  canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
  progress('Yerel poz modeli hazırlanıyor…');
  const {PoseLandmarker,FilesetResolver}=await import('../Eklentiler4/vision/vision_bundle.mjs');
  const {Pose}=await import('../Eklentiler4/kalidokit/dist/kalidokit.es.js');
  const files=await FilesetResolver.forVisionTasks(urlFor('wasm'));
  detector=await PoseLandmarker.createFromOptions(files,{
   baseOptions:{modelAssetPath:urlFor('pose_landmarker_lite.task'),delegate:'CPU'},
   runningMode:movie?'VIDEO':'IMAGE',numPoses:1,minPoseDetectionConfidence:.45,minPosePresenceConfidence:.45
  });
  const duration=movie?Math.min(6,el.duration):0,n=movie?Math.max(2,Math.ceil(duration*12)):1;
  const frames=[];
  for(let i=0;i<n;i++){
   const t=i*duration/n;
   if(i)await waitMedia(el,'seeked',()=>{el.currentTime=t});
   ctx.drawImage(el,0,0,canvas.width,canvas.height);
   const result=movie?detector.detectForVideo(canvas,Math.round(t*1000)):detector.detect(canvas);
   const pose=extract(result,Pose);
   if(pose)frames.push({t:i/Math.max(1,n-1),pose});
   progress('Poz okunuyor · '+(i+1)+' / '+n);
   if(i%4===0)await new Promise(r=>setTimeout(r,0));
  }
  if(frames.length<Math.ceil(n*.6))throw Error(frames.length+'/'+n+' poz bulundu. Omuz, dirsek ve iki bilek görünmeli.');
  if(movie){
   const raw=frames.map(x=>x.pose);
   for(let i=1;i<frames.length-1;i++)frames[i].pose=between(raw[i],between(raw[i-1],raw[i+1],.5),.42);
  }
  return {frames,n,movie};
 }finally{
  detector?.close();el.removeAttribute('src');if(movie)el.load();
  canvas.width=canvas.height=1;URL.revokeObjectURL(src);
 }
}
