// SPDX-License-Identifier: GPL-3.0-or-later
// SOMA-30 uses a Y-up canonical T-pose. All fitting happens in world space.
// Store only local rotations and a pelvis translation in the character clip.
import * as T from 'three';
import {pos} from './body.js';
import {solve} from './handles.js';
const V=T.Vector3,Q=T.Quaternion;
const rotation=o=>o.getWorldQuaternion(new Q()).normalize();
const xz=v=>v.clone().setY(0);
const lerp=T.MathUtils.lerp;
function values(b64,n){
 const bin=atob(b64);
 if(bin.length!==n*4)throw Error('Kimodo veri uzunluğu beklenenden farklı.');
 const out=new Float32Array(Uint8Array.from(bin,c=>c.charCodeAt(0)).buffer);
 if(!out.every(Number.isFinite))throw Error('Geçersiz poz değeri.');
 return out;
}
export const examples={
 guard:'A person in a fighting stance raises both fists in front of the face, takes two short steps backward and settles into a guard.',
 walk:'A person walks forward at a steady pace with relaxed arms, then comes to a stop.',
 hit:'A standing person recoils from a push to the chest, stumbles two steps backward and regains balance.',
 dodge:'A person in a low fighting stance takes a quick sidestep to the left and returns to the starting position.',
 swing:'A fighter steps forward with the left foot, bends both knees, lunges forward and steps back into a fighting stance.',
 lift:'A person raises the right arm high above the head, takes a step forward and swings the right arm down forcefully.',
 thrust:'A person holding a long staff in both hands takes a step forward, thrusts it straight ahead and pulls it back.',
 jump:'A person bends both knees, jumps straight up with both arms raised, lands on both feet and stands up.'
};
// Preserve the generated pelvis and both legs. The user's checked V4 take guides
// the grip and upper body. The head and spine keep a portion of the new acting.
export function swordLayer(clip,guide,n){
 const byName=new Map(guide.tracks.map(t=>[t.name,t]));
 let arms=0;
 const tracks=clip.tracks.map(t=>{
  const ref=byName.get(t.name);
  if(!ref||!t.name.endsWith('.quaternion'))return t;
  let weight=0;
  if(/^(Left|Right)(Shoulder|Arm|ForeArm|Hand)/.test(t.name)){weight=1;arms++}
  if(/^Spine/.test(t.name))weight=.75;
  if(/^(Neck|Head)\./.test(t.name))weight=.46;
  if(!weight)return t;
  const a=t.createInterpolant(),b=ref.createInterpolant();
  const times=[],values=[];let prev=null;
  for(let i=0;i<=n;i++){
   const u=Math.min(i,n-1)/(n-1);
   // The contact phase retains its speed even when the lead-in is longer.
   const width=Math.min(.96,86/(n-1)),x=T.MathUtils.clamp((u-.5)/width+.5,0,1);
   const at=(52+85*x)/30,sec=i/30;
   const q=new Q().fromArray(a.evaluate(sec)).slerp(new Q().fromArray(b.evaluate(at)),weight).normalize();
   if(prev&&q.dot(prev)<0)q.set(-q.x,-q.y,-q.z,-q.w);
   times.push(sec);values.push(...q.toArray());prev=q;
  }
  return new T.QuaternionKeyframeTrack(t.name,times,values);
 });
 if(arms<8)throw Error('V4 kılıç katmanı Bozova iskeletini gerektiriyor.');
 return new T.AnimationClip(clip.name,n/30,tracks);
}
export function transfer(take,r,input,inPlace,frame,title){
 if(input.key!=='soma30'||input.names?.length!==30||input.fps!==30||input.frames<30||input.frames>240)throw Error('Kimodo SOMA 30 klibi bekleniyor.');
 if(!r||r.spine.length<2)throw Error('Bir insan iskeleti seç.');
 const n=input.frames,raw=values(input.rot,n*120),root=values(input.pos,n*3);
 const off=input.offsets.map(v=>new V(...v)),parents=input.parents;
 const tracks=[],pairs=[],saved=new Map();
 take.sample(frame);
 for(const bone of take.bones){
  if(/thumb|index|middle|ring|pinky|finger/i.test(bone.name))saved.set(bone,bone.quaternion.clone());
 }
 take.reset();
 function pair(b,i,child=-1,end=null){
  if(!b)return;
  pairs.push({b,i,rest:rotation(b),child,end,correction:new Q(),keys:[]});
 }
 pair(r.hip,0);
 for(let i=0;i<r.spine.length;i++)pair(r.spine[i],Math.round(1+2*i/(r.spine.length-1)));
 pair(r.neck,4);pair(r.head,6);
 for(const s of r.sides){
  const arm=s.i?16:10,leg=s.i?26:22;
  pair(s.shoulder,arm);
  pair(s.arm[0],arm+1,arm+2,s.arm[1]);pair(s.arm[1],arm+2,arm+3,s.arm[2]);pair(s.arm[2],arm+3);
  pair(s.leg[0],leg,leg+1,s.leg[1]);pair(s.leg[1],leg+1,leg+2,s.leg[2]);
  pair(s.leg[2],leg+2,leg+3,s.toe);pair(s.toe,leg+3);
 }
 const legs=r.sides.map(s=>s.leg),restHip=pos(r.hip),base=restHip.clone();
 const localUp=new V(0,1,0);
 const axis=xz(pos(legs[0][0]).sub(pos(legs[1][0]))).normalize();
 const alignment=new Q().setFromUnitVectors(new V(1,0,0),axis);
 const inv=alignment.clone().invert();
 for(const p of pairs)if(p.end){
  const bind=pos(p.end).sub(pos(p.b)).normalize(),want=off[p.child].clone().applyQuaternion(alignment).normalize();
  p.correction.setFromUnitVectors(bind,want);
 }
 const feet=r.sides.map(s=>[pos(s.leg[2]).y,pos(s.toe).y]);
 const factor=legs.reduce((sum,l)=>sum+pos(l[0]).distanceTo(pos(l[1]))+pos(l[1]).distanceTo(pos(l[2])),0)/(off[23].length()+off[24].length()+off[27].length()+off[28].length());
 const facing=new V(0,0,1).applyQuaternion(new Q().fromArray(raw));
 const yaw=new Q().setFromAxisAngle(localUp,-Math.atan2(facing.x,facing.z));
 const reference=new V().fromArray(root,0).setY(0);
 const world=off.map(()=>new Q());
 const moveTo=v=>{r.hip.position.copy(r.hip.parent.worldToLocal(v.clone()));r.hip.updateWorldMatrix(false,true)};
 function pose(i){
  for(let j=0;j<30;j++){
   world[j].fromArray(raw,(i*30+j)*4).normalize();
   world[j].premultiply(j===0?yaw:world[parents[j]]);
  }
  for(const p of pairs){
   const q=alignment.clone().multiply(world[p.i]).multiply(inv).multiply(p.correction).multiply(p.rest);
   p.b.quaternion.copy(rotation(p.b.parent).invert().multiply(q)).normalize();
   p.b.updateWorldMatrix(false,false);
  }
  const d=new V().fromArray(root,i*3).sub(reference).applyQuaternion(yaw).applyQuaternion(alignment).multiplyScalar(factor);
  moveTo(base.clone().setY(0).add(d));
 }
 const heights=[],ankles=[[],[]],vertical=[[],[]];
 for(let i=0;i<n;i++){
  pose(i);
  for(const s of r.sides){
   const a=pos(s.leg[2]);ankles[s.i].push(a);
   vertical[s.i].push(Math.min(a.y-feet[s.i][0],pos(s.toe).y-feet[s.i][1]));
  }
  heights.push(Math.min(vertical[0][i],vertical[1][i]));
 }
 const floor=heights.slice().sort((a,b)=>a-b)[Math.floor(n*.12)];
 const locks=[new Map(),new Map()];let contacts=0;
 for(let s=0;s<2;s++){
  const l=ankles[s];let start=-1;
  for(let i=0;i<=n;i++){
   const stable=i<n&&vertical[s][i]-floor<.06&&xz(l[Math.min(i+1,n-1)]).distanceTo(xz(l[Math.max(i-1,0)]))<.041;
   if(stable&&start<0)start=i;
   if(!stable&&start>=0){
    if(i-start>=4){
     contacts++;
     const anchor=xz(l[Math.floor((i+start-1)/2)]);
     for(let j=start;j<i;j++)locks[s].set(j,{anchor,w:Math.min(1,(j-start+1)/3,(i-j)/3)});
    }
    start=-1;
   }
  }
 }
 const hipKeys=[],times=Array.from({length:n+1},(_,i)=>i/30);
 let before=0,after=0,count=0;
 for(let i=0;i<n;i++){
  pose(i);
  const grounded=pos(r.hip);
  grounded.y-=floor+Math.min(0,heights[i]-floor);
  moveTo(grounded);
  for(const s of r.sides){
   const lock=locks[s.i].get(i);if(!lock)continue;
   const a=pos(s.leg[2]),goal=lock.anchor.clone().setY(a.y);
   const adj=goal.clone().sub(a).clampLength(0,.075).multiplyScalar(lock.w);
   before+=goal.distanceTo(a);count++;solve(s.leg,a.clone().add(adj));after+=goal.distanceTo(pos(s.leg[2]));
  }
  if(inPlace)moveTo(base.clone().setY(grounded.y));
  hipKeys.push(...r.hip.position.toArray());
  for(const p of pairs){
   const q=p.b.quaternion.clone().normalize();
   if(p.prev&&p.prev.dot(q)<0)q.set(-q.x,-q.y,-q.z,-q.w);
   p.keys.push(...q.toArray());p.prev=q;
  }
 }
 tracks.push(new T.VectorKeyframeTrack(r.hip.name+'.position',times,[...hipKeys,...hipKeys.slice(-3)]));
 for(const p of pairs)tracks.push(new T.QuaternionKeyframeTrack(p.b.name+'.quaternion',times,[...p.keys,...p.keys.slice(-4)]));
 for(const [b,q] of saved)tracks.push(new T.QuaternionKeyframeTrack(b.name+'.quaternion',[0,n/30],[...q.toArray(),...q.toArray()]));
 const clip=new T.AnimationClip(title,n/30,tracks);
 if(tracks.some(t=>!t.validate()||!t.values.every(Number.isFinite)))throw Error('Üretilen klibin kemik değerleri geçersiz.');
 return {clip,contacts,channels:pairs.length,driftBefore:before/Math.max(count,1),driftAfter:after/Math.max(count,1)};
}
