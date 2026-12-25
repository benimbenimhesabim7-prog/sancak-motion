// SPDX-License-Identifier: GPL-3.0-or-later
// Lab operations produce a fresh clip. The previous clip stays intact for undo.
import * as T from 'three';
import {OneEuroFilter} from '../Eklentiler2/OneEuroFilter/javascript/OneEuroFilter.js';
import {ikChain,solve} from './handles.js';
const pos=b=>b.getWorldPosition(new T.Vector3());
const rot=b=>b.getWorldQuaternion(new T.Quaternion());
const qread=(arr,j=0)=>new T.Quaternion().fromArray(arr,j).normalize();
const sequence=(last,fn)=>Array.from({length:last+1},(_,i)=>fn(i));
const time=i=>i/30;
const fade=t=>T.MathUtils.smoothstep(t,0,1);
const cm=v=>(100*v).toFixed(2).replace('.',',');
const number=n=>n.toLocaleString('tr-TR');
const valid=clip=>{
 if(!clip?.tracks.length||!Number.isFinite(clip.duration)||!(clip.duration>0)||clip.duration>600||clip.tracks.some(t=>!t.validate()||!t.values.every(Number.isFinite)))throw Error('Hareket verisi uygun değil. İşlem uygulanmadı.');
 return clip;
};
const baked=take=>valid(take.bake());
const flip=(q,prev)=>{if(prev&&q.dot(prev)<0)q.set(-q.x,-q.y,-q.z,-q.w);return q};
export function replaceRotations(take,changes){
 const tracks=(take.bake()?.tracks||[]).filter(t=>!changes.has(t.name));
 const times=sequence(take.length,time);
 for(const [name,frames] of changes){
  const values=new Float32Array(frames.length*4);
  for(let i=0;i<frames.length;i++)flip(frames[i].normalize(),frames[i-1]).toArray(values,i*4);
  tracks.push(new T.QuaternionKeyframeTrack(name,times,values));
 }
 return valid(new T.AnimationClip(take.name,take.length/30,tracks));
}
function poses(take,bones){
 const out=bones.map(()=>[]);
 for(let i=0;i<=take.length;i++){
  take.sample(i);bones.forEach((b,j)=>out[j].push(flip(b.quaternion.clone().normalize(),out[j].at(-1))));
 }
 return out;
}
function filtered(src,strength){
 // Average causal passes from both ends to limit visible lag at impacts.
 const pass=qs=>{
  const channels=sequence(3,()=>new OneEuroFilter(30,5-4.1*strength,3.2-2.5*strength,1.4));
  return qs.map(q=>qread(q.toArray().map((v,j)=>channels[j].filter(v))));
 };
 const left=pass(src),right=pass(src.slice().reverse()).reverse();
 return left.map((q,i)=>q.slerp(right[i],.5).normalize());
}
export function smooth(take,bone,start,end,strength){
 if(end-start<3)throw Error('Filtre için en az dört kare seç.');
 const bones=bone?[bone]:take.bones.filter(b=>/(spine|chest|shoulder|clavicle|neck|head|forearm|upperarm|lowerarm|leftarm|rightarm|hand(?:_[lr])?$)/i.test(b.name)&&!/digit|finger|thumb|pinky|index|ring|middle|leaf/i.test(b.name));
 if(!bones.length)throw Error('İskelet sekmesinden bir kemik seç.');
 const original=poses(take,bones),changes=new Map();
 bones.forEach((b,j)=>{
  const frames=original[j],sub=frames.slice(start,end+1),clean=filtered(sub,strength);
  clean.forEach((q,k)=>frames[start+k].slerp(q,fade(Math.min(k,end-start-k)/3)*strength));
  changes.set(b.name+'.quaternion',frames);
 });
 return {clip:replaceRotations(take,changes),msg:bones.length+' kemik yumuşatıldı · '+start+' – '+end};
}
export function tips(take){
 return take.bones.filter(b=>ikChain(b)).sort((a,b)=>Number(/hand|wrist/i.test(a.name))-Number(/hand|wrist/i.test(b.name)));
}
function contacts(frames,start,end){
 const sorted=frames.slice(start,end+1).map(p=>p.y).sort((a,b)=>a-b);
 const floor=sorted[Math.floor(sorted.length*.09)],out=[];
 let first=-1;
 for(let f=start;f<=end+1;f++){
  const p=frames[f];
  if(f<=end&&p.y<=floor+.034&&(f===start||p.distanceTo(frames[f-1])<.019)&&(first<0||p.distanceTo(frames[first])<.106)){
   if(first<0)first=f;
  }else if(first>=0){
   if(f-first>=5)out.push([first,f-1]);
   first=-1;
  }
 }
 return out;
}
export function plant(take,tip,start,end,auto=false){
 const chain=ikChain(tip);
 if(!chain)throw Error('İki kemikli kol veya bacak zinciri bulunamadı.');
 const frames=[],orientations=[],orig=chain.map(()=>[]);
 for(let i=0;i<=take.length;i++){
  take.sample(i);
  frames.push(pos(tip));orientations.push(rot(tip));
  chain.forEach((b,j)=>orig[j].push(b.quaternion.clone()));
 }
 const blocks=auto?contacts(frames,start,end):[[start,end]];
 if(!blocks.length)throw Error('Sabit basış bulunamadı. Temas karelerini elle seçebilirsin.');
 const changed=new Map(chain.map((b,i)=>[b.name+'.quaternion',orig[i]]));
 let before=0,after=0,peak=0,samples=0;
 for(let k=0;k<blocks.length;k++){
  const [a,b]=blocks[k];
  const ref=auto?Math.round((a+b)*.5):a;
  const target=frames[ref],face=orientations[ref];
  const lo=Math.max(0,a-3,k?Math.floor((blocks[k-1][1]+a)/2)+1:0);
  const hi=Math.min(take.length,b+3,k+1<blocks.length?Math.floor((blocks[k+1][0]+b)/2):take.length);
  for(let i=lo;i<=hi;i++){
   take.sample(i);
   const gain=fade((4-Math.max(a-i,i-b,0))/4);
   const d=frames[i].distanceTo(target);
   if(!auto&&i>=a&&i<=b&&d>.42)throw Error('Bu aralıkta uzuv 42 cm’den fazla ilerliyor. Daha kısa bir temas seç.');
   solve(chain,frames[i].clone().lerp(target,gain));
   tip.quaternion.copy(rot(tip.parent).invert().multiply(orientations[i].clone().slerp(face,gain))).normalize();
   tip.updateWorldMatrix(false,true);
   if(i>=a&&i<=b){
    before+=d*d;const err=pos(tip).distanceTo(target);
    after+=err*err;peak=Math.max(peak,err);samples++;
   }
   chain.forEach((joint,j)=>orig[j][i]=joint.quaternion.clone());
  }
 }
 const base=Math.sqrt(before/samples),residual=Math.sqrt(after/samples);
 if(!Number.isFinite(residual)||residual>base+.0002)throw Error('Hedef erişim dışında. Aralığı kısalt.');
 return {clip:replaceRotations(take,changed),blocks,base,residual,peak,msg:blocks.length+' temas · Sapma '+cm(base)+' → '+cm(residual)+' cm'+(peak>.012?' · Erişim sınırı':'')};
}

// Douglas-Peucker candidates are checked again on SO(3) with actual spherical interpolation.
function reduceTrack(track,tol){
 if(!track.name.endsWith('.quaternion')||track.getInterpolation()!==T.InterpolateLinear||track.createInterpolant.isInterpolantFactoryMethodGLTFCubicSpline||track.times.length<3)return;
 const qs=[],times=track.times,keep=new Set([0,times.length-1]);
 for(let i=0;i<times.length;i++)qs.push(flip(qread(track.values,4*i),qs.at(-1)));
 for(const channel of ['x','y','z','w']){
  const pts=qs.map((q,i)=>({x:times[i]*30,y:q[channel],i}));
  for(const p of window.simplify(pts,tol*.23,true))keep.add(p.i);
 }
 const ids=[...keep].sort((a,b)=>a-b),pending=[];
 for(let i=1;i<ids.length;i++)pending.push([ids[i-1],ids[i]]);
 let peak=0;
 while(pending.length){
  const [a,b]=pending.pop();let worst=0,idx=-1;
  for(let j=a+1;j<b;j++){
   const u=(times[j]-times[a])/(times[b]-times[a]);
   const error=qs[a].clone().slerp(qs[b],u).angleTo(qs[j]);
   if(error>worst){worst=error;idx=j}
  }
  if(worst>tol){keep.add(idx);pending.push([a,idx],[idx,b])}else peak=Math.max(peak,worst);
 }
 const sorted=[...keep].sort((a,b)=>a-b);
 return [new T.QuaternionKeyframeTrack(track.name,sorted.map(i=>times[i]),sorted.flatMap(i=>qs[i].toArray())),peak];
}
export function reduce(take,deg){
 const clip=baked(take);let count=0,total=0,peak=0;
 clip.tracks=clip.tracks.map(t=>{
  const small=reduceTrack(t,deg*Math.PI/180);
  if(!small)return t;
  total+=t.times.length;count+=small[0].times.length;peak=Math.max(peak,small[1]);
  return small[0];
 });
 if(!total||count===total)throw Error('Bu toleransla azaltılabilecek dönüş anahtarı yok.');
 return {clip:valid(clip),count,total,peak:T.MathUtils.radToDeg(peak),msg:number(total)+' → '+number(count)+' dönüş anahtarı · ≤ '+deg+'°'};
}
function sampleTrack(track,clock){
 if(track.createInterpolant.isInterpolantFactoryMethodGLTFCubicSpline)throw Error('Önce kübik eğrileri Blender’da karelere dönüştür.');
 const interpolant=track.createInterpolant();
 return f=>Array.from(interpolant.evaluate(clock(f)));
}
function limit(n,channels){
 if(n<1||n>18000||n*channels>3600000)throw Error('Dizi fazla uzun. Önce klibi kısalt.');
}
export function cut(take,a,b,speed){
 const clip=baked(take),n=Math.max(1,Math.round((b-a)/speed));
 limit(n,clip.tracks.length);
 const times=sequence(n,time);
 clip.tracks=clip.tracks.map(t=>{
  const read=sampleTrack(t,i=>time(a+i*(b-a)/n));
  return new t.constructor(t.name,times,sequence(n,read).flat(),t.getInterpolation());
 });
 clip.duration=time(n);
 return {clip:valid(clip),msg:(a+' – '+b)+' · '+n+' kare · '+speed+'×'};
}
export function append(take,next,frames){
 const a=baked(take),b=valid(next);
 const left=new Map(a.tracks.map(t=>[t.name,t])),right=new Map(b.tracks.map(t=>[t.name,t]));
 const names=[...new Set([...left.keys(),...right.keys()])];
 const lengthA=take.length,lengthB=Math.round(b.duration*30);
 const overlap=Math.min(frames,lengthA-1,lengthB-1),join=lengthA-overlap,n=join+lengthB;
 if(overlap<1||!names.some(key=>key.endsWith('.quaternion')&&left.has(key)&&right.has(key)))throw Error('Bu iki klip için ortak dönüş kanalı ve yeterli süre gerekiyor.');
 limit(n,names.length);
 const times=sequence(n,time);
 const tracks=names.map(name=>{
  const x=left.get(name),y=right.get(name),proto=x||y;
  const type=name.slice(name.lastIndexOf('.')+1),quat=type==='quaternion';
  if(!['quaternion','position','scale'].includes(type))throw Error('Bu kanal birleştirmeye uygun değil • '+type);
  const obj=take.root.getObjectByName(name.slice(0,name.lastIndexOf('.')));
  const rest=take.rest.get(obj)?.[{position:0,quaternion:1,scale:2}[type]]?.toArray();
  if(!rest)throw Error('Hedefte eşleşmeyen kanal • '+name);
  const readX=x?sampleTrack(x,time):()=>rest;
  const readY=y?sampleTrack(y,f=>time(f-join)):()=>rest;
  const values=new Float32Array((n+1)*rest.length);let prev;
  for(let f=0;f<=n;f++){
   const w=fade((f-join)/overlap),vx=w<1?readX(f):null,vy=w>0?readY(f):null;
   if(quat){
    const q=w===0?qread(vx):w===1?qread(vy):qread(vx).slerp(qread(vy),w);
    prev=flip(q,prev);prev.toArray(values,4*f);
   }else values.set(w===0?vx:w===1?vy:vx.map((v,j)=>T.MathUtils.lerp(v,vy[j],w)),3*f);
  }
  return new proto.constructor(name,times,values);
 });
 return {clip:valid(new T.AnimationClip(take.name,time(n),tracks)),blocks:[[join,lengthA]],msg:overlap+' kare geçiş · '+(n/30).toFixed(2)+' sn',at:join};
}

// Resolve only the skinned soles. A foot in flight must not be pulled back to the floor.
export function soleReader(take){
 const feet=new Set(tips(take).filter(b=>/foot|ankle/i.test(b.name)));
 if(!feet.size)throw Error('Ayak kemikleri bulunamadı.');
 const sources=[];
 take.root.traverse(m=>{
  if(!m.isSkinnedMesh)return;
  const {skinIndex,skinWeight}=m.geometry.attributes;
  const interested=m.skeleton.bones.map(b=>{
   for(let n=b;n?.isBone;n=n.parent)if(feet.has(n))return true;
   return false;
  });
  const ids=[];
  for(let i=0;i<skinIndex.count;i++){
   let w=0;
   for(let j=0;j<4;j++)if(interested[skinIndex.getComponent(i,j)])w+=skinWeight.getComponent(i,j);
   if(w>.43)ids.push(i);
  }
  if(ids.length)sources.push([m,ids]);
 });
 if(!sources.length)throw Error('Tabanda iskelete bağlı ağ noktası bulunamadı.');
 const v=new T.Vector3();
 return ()=>{
  let low=Infinity;
  for(const [mesh,ids] of sources){
   for(const i of ids){
    mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld);
    low=Math.min(low,v.y);
   }
  }
  return low;
 };
}
export function ground(take,start,end){
 const hip=take.bones.find(b=>/^(?:mixamorig[:_]?)?(hips|pelvis)$/i.test(b.name));
 if(!hip)throw Error('Kalça kemiği bulunamadı.');
 const minY=soleReader(take),values=[],times=sequence(take.length,time);
 let depth=0,adjusted=0;
 for(let i=0;i<=take.length;i++){
  take.sample(i);
  if(i>=start&&i<=end){
   const y=minY(),gap=.001-y;
   if(y<-.18)throw Error('Taban zeminin 18 cm altında. Önce ölçeği ve sahne başlangıcını kontrol et.');
   // Gentle release when both feet have left the ground.
   const dy=gap*(1-fade((y-.016)/.03));
   depth=Math.max(depth,-y);
   if(Math.abs(dy)>.00001){
    const p=pos(hip);p.y+=dy;
    hip.position.copy(hip.parent.worldToLocal(p));adjusted++;
   }
  }
  values.push(...hip.position.toArray());
 }
 if(!adjusted)throw Error('Bu aralıkta zemin düzeltmesi gerekmiyor.');
 const name=hip.name+'.position';
 const tracks=(take.bake()?.tracks||[]).filter(t=>t.name!==name);
 tracks.push(new T.VectorKeyframeTrack(name,times,values));
 return {clip:valid(new T.AnimationClip(take.name,take.length/30,tracks)),adjusted,depth,msg:adjusted+' kare düzeltildi · En derin batma '+cm(depth)+' cm'};
}
