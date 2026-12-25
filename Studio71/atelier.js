// SPDX-License-Identifier: GPL-3.0-or-later
import * as T from 'three';
import {tip} from './inspect.js';
import {pos} from './body.js';
import {solve} from './handles.js';
import {replaceRotations} from './lab.js';
import {capture,between} from './capture4.js';
const rot=b=>b.getWorldQuaternion(new T.Quaternion());
function orient(b,q,k){
 const qLocal=rot(b.parent).invert().multiply(q).normalize();
 b.quaternion.slerp(qLocal,k);b.updateWorldMatrix(false,true);
}
function collect(take,bones,fn){
 const changes=new Map(bones.map(b=>[b.name+'.quaternion',[]]));
 for(let i=0;i<=take.length;i++){
  take.sample(i);fn(i);
  for(const b of bones){
   if(!Number.isFinite(b.quaternion.lengthSq()))throw Error('Dönüş hesaplanamadı.');
   changes.get(b.name+'.quaternion').push(b.quaternion.clone());
  }
 }
 return replaceRotations(take,changes);
}
function lookup(frames,t){
 const right=frames.findIndex(x=>x.t>=t);
 if(right===-1)return frames.at(-1).pose;
 if(!right)return frames[0].pose;
 const a=frames[right-1],b=frames[right];return between(a.pose,b.pose,(t-a.t)/(b.t-a.t));
}
function guards(take,rig){
 if(!rig)throw Error('İnsan iskeleti seç. İki kolu ve bacakları olan bir karakter gerekli.');
 if(take.length>3600)throw Error('Poz ve tutuş için 120 saniyeye kadar bir klip seç.');
}
export async function mocap(take,rig,[a,b],at,weight,file,progress){
 guards(take,rig);
 const data=await capture(file,progress);
 if(!data.movie){a=Math.max(0,at-10);b=Math.min(take.length,at+10)}
 const bones=[rig.chest,...rig.sides.flatMap(s=>s.arm.slice(0,2))];
 const clip=collect(take,bones,i=>{
  if(i<a||i>b)return;
  const ramp=data.movie?Math.min(1,(i-a+1)/4,(b-i+1)/4):1-Math.abs(i-at)/10;
  const k=weight*T.MathUtils.smoothstep(ramp,0,1);
  if(k===0)return;
  const src=lookup(data.frames,(i-a)/Math.max(1,b-a));
  const axis=pos(rig.sides[1].leg[0]).sub(pos(rig.sides[0].leg[0]));axis.y=0;
  const align=new T.Quaternion().setFromUnitVectors(new T.Vector3(1,0,0),axis.normalize());
  const spine=new T.Quaternion().setFromEuler(new T.Euler(0,src.yaw*k,src.bend*k));
  rig.chest.quaternion.multiply(spine);rig.chest.updateWorldMatrix(false,true);
  for(const side of rig.sides){
   const chain=side.arm;
   for(let j=0;j<2;j++){
    const bone=chain[j],dir=pos(chain[j+1]).sub(pos(bone)).normalize();
    const want=src.arms[side.i*2+j].clone().applyQuaternion(align);
    if(want.lengthSq()<.9)continue;
    const q=new T.Quaternion().setFromUnitVectors(dir,want).multiply(rot(bone));
    orient(bone,q,k);
   }
  }
 });
 return {clip,at:data.movie?Math.round((a+b)/2):at,valid:data.frames.length,total:data.n,
  msg:(data.movie?'Video':'Fotoğraf')+' · '+data.frames.length+'/'+data.n+' poz · '+a+' – '+b+'. kare'};
}
function reach(chain){
 const [a,b,c]=chain.map(pos),x=a.distanceTo(b),y=b.distanceTo(c);
 return point=>point.clone().sub(a).clampLength(Math.abs(x-y)+.00005,x+y-.00005).add(a);
}
export function grip(take,rig,[a,b],at,primary,share=true){
 guards(take,rig);
 const driver=rig.sides[primary].arm[2],chain=rig.sides[1-primary].arm,hand=chain[2];
 take.sample(at);
 const inv=rot(driver).invert();
 const offset=pos(hand).sub(pos(driver)).applyQuaternion(inv),relative=inv.clone().multiply(rot(hand));
 let before=0,after=0,miss=0,peak=0,correction=0;
 const lead=rig.sides[primary].arm;
 const clip=collect(take,share?[...chain,...lead]:chain,i=>{
  if(i<a||i>b)return;
  const q=rot(driver),target=offset.clone().applyQuaternion(q).add(pos(driver));
  const old=pos(hand).distanceTo(target);
  if(share&&i!==at){
   // Project onto the intersection of both reach volumes, with a 10 cm driver budget.
   const support=reach(chain),drive=reach(lead),start=pos(driver),delta=target.clone().sub(start);
   let aim=start.clone();
   for(let pass=0;pass<12;pass++){
    const end=support(aim.clone().add(delta)).sub(delta);
    if(end.distanceToSquared(aim)<1e-10)break;
    aim=drive(end).sub(start).clampLength(0,.10).add(start);
   }
   if(aim.distanceToSquared(start)>1e-10){
    solve(lead,aim);correction=Math.max(correction,pos(driver).distanceTo(start));
    target.copy(pos(driver)).add(delta);
   }
  }
  solve(chain,target);orient(hand,q.clone().multiply(relative),1);
  const dx=pos(hand).distanceTo(target);
  before+=old;after+=dx;peak=Math.max(peak,dx);if(dx>.01)miss++;
 });
 const cm=x=>(100*x/(b-a+1)).toFixed(2).replace('.',',');
 return {clip,before,after,miss,peak,correction,msg:'Ort. sapma '+cm(before)+' → '+cm(after)+' cm'+(miss?' · '+miss+' karede 1 cm üzeri':' · Tutuş sabit')};
}
// Validate every original key and interval midpoint, even if the WASM simplifier accepted a removal.
function accurate(track,candidate,angle,linear){
 const qa=new T.Quaternion(),qb=qa.clone();
 const src=track.createInterpolant(),dest=candidate.createInterpolant();
 for(let i=0;i<track.times.length;i++){
  for(let m=0;m<=(i?1:0);m++){
   const time=m?(track.times[i-1]+track.times[i])*.5:track.times[i];
   const a=src.evaluate(time),b=dest.evaluate(time);
   if(track.ValueTypeName==='quaternion'){
    const err=qa.fromArray(a).normalize().angleTo(qb.fromArray(b).normalize());
    if(!(err<=angle))return false;
   }else{
    for(let j=0;j<a.length;j++)if(!(Math.abs(a[j]-b[j])<=linear))return false;
   }
  }
 }
 return true;
}
// Interpolate the measured endpoints of the blade and body capsules, not the entire skin.
export async function proximity(take,rig,[a,b],send){
 guards(take,rig);
 take.sample(a);
 const sword=tip(take),hand=rig.sides[1].arm[2];
 if(!sword)throw Error('Taramak için sağ elde ayrı bir kılıç ağı gerekli.');
 const parts=[
  [rig.hip,rig.chest,.135,'Gövde'],[rig.neck||rig.chest,rig.head,.09,'Baş'],
  ...rig.sides.flatMap(s=>[[s.leg[0],s.leg[1],.074,s.name+' uyluk'],[s.leg[1],s.leg[2],.054,s.name+' baldır'],[s.arm[0],s.arm[1],.052,s.name+' üst kol']]),
  [rig.sides[0].arm[1],rig.sides[0].arm[2],.043,'Sol ön kol']
 ];
 const lines=[[b-a+1,parts.length,...parts.map(p=>p[2])].join(' ')];
 for(let i=a;i<=b;i++){
  take.sample(i);
  const end=sword(),start=pos(hand),n=start.distanceTo(end);
  if(!(n>.16))throw Error('Kılıç uzunluğu okunamadı.');
  start.lerp(end,.14/n);
  const row=[...start.toArray(),...end.toArray()];
  for(const [x,y] of parts)row.push(...pos(x).toArray(),...pos(y).toArray());
  lines.push(row.map(v=>v.toFixed(6)).join(' '));
 }
 const result=JSON.parse(await send('scan4',lines.join('\n')));
 const frames=[...new Set(result.hits.map(x=>Math.round(a+x/4)))];
 const at=a+result.step/4,dist=(Math.abs(result.gap)*100).toFixed(1).replace('.',',');
 const msg=parts[result.part][3]+' · Kare '+at.toLocaleString('tr-TR')+' · '+(result.gap<0?dist+' cm olası kesişim':dist+' cm açıklık');
 return {...result,at,frames,msg};
}
export async function thin(take){
 const {ready,resample}=await import('../Eklentiler4/resample/dist/keyframe-resample-browser.modern.js');
 await ready;
 const clip=take.bake();
 if(!clip)throw Error('Önce bir hareket klibi aç.');
 let before=0,after=0,kept=0;
 clip.tracks=clip.tracks.map(track=>{
  before+=track.times.length;after+=track.times.length;
  const quat=track.ValueTypeName==='quaternion';
  if(track.times.length<3||track.getInterpolation()!==T.InterpolateLinear||track.createInterpolant.isInterpolantFactoryMethodGLTFCubicSpline||(!quat&&track.ValueTypeName!=='vector'))return track;
  const t=track.times.slice(),v=track.values.slice(),stride=track.getValueSize();
  const n=resample(t,v,quat?'slerp':'lerp',quat?.00006:.00001);
  if(n<2||n>=track.times.length||t[0]!==track.times[0]||t[n-1]!==track.times.at(-1))return track;
  const dst=track.clone();dst.times=t.slice(0,n);dst.values=v.slice(0,n*stride);
  if(!accurate(track,dst,T.MathUtils.degToRad(.05),.00001)){kept++;return track}
  after-=track.times.length-n;return dst;
 });
 return {clip,before,after,kept,msg:before.toLocaleString('tr-TR')+' → '+after.toLocaleString('tr-TR')+' anahtar · %'+Math.round(100*(1-after/Math.max(1,before)))+' azalma'};
}
