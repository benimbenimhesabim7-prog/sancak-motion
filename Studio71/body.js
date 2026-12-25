// SPDX-License-Identifier: GPL-3.0-or-later
import * as T from 'three';
import hull from '../Eklentiler3/d3-polygon/src/hull.js';
import inside from '../Eklentiler3/d3-polygon/src/contains.js';
import ease from '../Eklentiler3/bezier-easing/src/index.js';
import step from '../Eklentiler3/react-motion/stepper.esm.js';
import {ikChain,solve} from './handles.js';
import {replaceRotations} from './lab.js';
const V=T.Vector3,Q=T.Quaternion, clamp=T.MathUtils.clamp, fade=t=>T.MathUtils.smoothstep(t,0,1);
export const pos=b=>new V().setFromMatrixPosition(b.matrixWorld);
const rot=b=>b.getWorldQuaternion(new Q());
const setRot=(b,q)=>{b.quaternion.copy(rot(b.parent).invert().multiply(q).normalize());b.updateWorldMatrix(false,true)};
const cm=n=>(n*100).toLocaleString('tr-TR',{maximumFractionDigits:1});
export function describe(take){
 const dict=new Map(take.bones.map(b=>[b.name.toLowerCase().replace(/^mixamorig[:_]?/,''),b]));
 const get=(...names)=>names.map(n=>dict.get(n)).find(Boolean);
 const hip=get('hips','pelvis'),head=get('head'),neck=get('neck','neck_01');
 const spine=[get('spine','spine_01'),get('spine1','spine_02'),get('spine2','spine_03')].filter(Boolean);
 const chest=spine.at(-1),sides=['left','right'].map((s,i)=>{
  const suffix=i?'_r':'_l';
  return {arm:ikChain(get(s+'hand','hand'+suffix)),leg:ikChain(get(s+'foot','foot'+suffix)),
          toe:get(s+'toebase','ball'+suffix),shoulder:get(s+'shoulder','clavicle'+suffix),name:i?'Sağ':'Sol',i};
 });
 if(!hip||!head||!chest||sides.some(s=>!s.arm||!s.leg||!s.toe))return null;
 const dots=[{name:'Kalça',b:hip,type:'hip'},{name:'Baş',b:head,type:'head'}];
 const parts=[[hip,chest,.33,.46],[chest,neck||head,.16,.41],[head,head,.08,0]];
 for(const side of sides){
  for(const [kind,chain,tip,pole] of [['arm',side.arm,'el','dirsek'],['leg',side.leg,'ayak','diz']]){
   const [a,b,c]=chain,leg=kind==='leg';
   dots.push({name:side.name+' '+tip,b:c,type:kind,side,chain},{name:side.name+' '+pole,b,type:'pole',side,chain});
   parts.push([a,b,leg?.101:.028,.44],[b,c,leg?.046:.016,.43],[c,leg?side.toe:c,leg?.014:.010,.54]);
  }
 }
 return {hip,head,neck,chest,spine,sides,dots,parts};
}
// Display space is scaled to a 1.85 m character. This is an anthropometric
// estimate, excluding carried objects. Never write this scale to animation data.
export function center(r){
 const out=new V();let weight=0;
 for(const [a,b,w,t] of r.parts){out.addScaledVector(pos(a).lerp(pos(b),t),w);weight+=w}
 return out.multiplyScalar(1/weight);
}
function sole(s,mode){
 const foot=pos(s.leg[2]),toe=pos(s.toe),dir=toe.clone().sub(foot);dir.y=0;
 const length=clamp(dir.length(),.10,.19);
 if(dir.length()<.001)dir.set(0,0,1);else dir.normalize();
 const across=new V(dir.z,0,-dir.x),all=mode==='both'||mode===String(s.i);
 const ankleLow=foot.y<=.138, toeLow=toe.y<=.066;
 const hit=all||mode==='auto'&&(ankleLow||toeLow);
 const corners=[];
 if(hit){
  // A heel lift shrinks the patch to the ball of the foot.
  for(const d of [all||ankleLow?-.062:length-.036, all||toeLow?length+.049:.051]){
   for(const w of [-.051,.051]){
    const p=foot.clone().addScaledVector(dir,d).addScaledVector(across,w);
    corners.push([p.x,p.z]);
   }
  }
 }
 return {foot,toe,hit,corners};
}
function distance(poly,c){
 const p=[c.x,c.z];let best=Infinity,near;
 for(let i=0;i<poly.length;i++){
  const a=poly[i],b=poly[(i+1)%poly.length],x=b[0]-a[0],z=b[1]-a[1];
  const t=clamp(((p[0]-a[0])*x+(p[1]-a[1])*z)/Math.max(1e-10,x*x+z*z),0,1);
  const q=new V(a[0]+x*t,0,a[1]+z*t),d=Math.hypot(p[0]-q.x,p[1]-q.z);
  if(d<best){best=d;near=q}
 }
 return {margin:inside(poly,p)?best:-best,near};
}
export function read(r,mode='auto'){
 const c=center(r),feet=r.sides.map(s=>sole(s,mode));
 const poly=hull(feet.flatMap(f=>f.corners));
 if(!poly)return {c,feet,poly:null,margin:null};
 const middle=new V();
 for(const [x,z] of poly)middle.add(new V(x,0,z));
 middle.divideScalar(poly.length);
 return {c,feet,poly,middle,...distance(poly,c)};
}
export function scan(take,r){
 let masks=[],centers=[],flights=[],start=-1;
 const trails=r.dots.map(()=>[]);
 for(let i=0;i<=take.length;i++){
  take.sample(i);
  const mask=r.sides.reduce((m,s)=>m|(sole(s,'auto').hit?1<<s.i:0),0);
  masks.push(mask);centers.push(center(r));
  r.dots.forEach((dot,j)=>trails[j].push(pos(dot.b)));
  if(!mask&&start<0)start=i;
  if((mask||i===take.length)&&start>=0){
   const a=Math.max(0,start-1);
   if(i-a>=5)flights.push([a,i]);
   start=-1;
  }
 }
 return {masks,centers,trails,flights:flights.sort((a,b)=>b[1]-b[0]-a[1]+a[0])};
}
// Move the pelvis in world metres. Project the displacement onto the reachable
// length spheres first so no foot needs to slide or change orientation.
function shift(r,delta,locked=[]){
 const hip=r.hip,base=pos(hip);
 const pins=locked.map(i=>{
  const chain=r.sides[i].leg,[a,b,c]=chain.map(pos);
  return {chain,c,origin:c.clone().sub(a),radius:Math.max(a.distanceTo(c),a.distanceTo(b)+b.distanceTo(c)-.0002)};
 });
 const move=delta.clone();
 for(let i=0;i<9;i++)for(const {origin,radius} of pins){
  const v=move.clone().sub(origin);
  if(v.lengthSq()>radius*radius)move.copy(origin).add(v.setLength(radius));
 }
 hip.position.copy(hip.parent.worldToLocal(base.add(move)));hip.updateWorldMatrix(false,true);
 let slip=0;
 for(const {chain,c} of pins){solve(chain,c);slip=Math.max(slip,c.distanceTo(pos(chain[2])))}
 return {move,slip};
}
function steer(b,tip,goal,ratio,limit){
 const pivot=pos(b),from=pos(tip).sub(pivot),to=goal.clone().sub(pivot);
 if(Math.min(from.length(),to.length())<.00001)return;
 const q=new Q().setFromUnitVectors(from.normalize(),to.normalize());
 const d=new Q().slerp(q,Math.min(ratio,limit/Math.max(.00001,new Q().angleTo(q))));
 setRot(b,d.multiply(rot(b)));
}
function twist([a,b,c],goal){
 const start=pos(a),axis=pos(c).sub(start).normalize(),q=rot(c);
 const v=pos(b).sub(start).projectOnPlane(axis),w=goal.clone().sub(start).projectOnPlane(axis);
 if(v.length()<.0001||w.length()<.001)return;
 const angle=Math.atan2(axis.dot(v.clone().cross(w)),v.dot(w));
 setRot(a,new Q().setFromAxisAngle(axis,clamp(angle,-1.25,1.25)).multiply(rot(a)));
 setRot(c,q);
}
export function pose(r,dot,offset,assist){
 const target=pos(dot.b).add(offset);
 if(dot.type==='hip')return shift(r,offset,assist?[0,1]:[]);
 if(dot.type==='pole')twist(dot.chain,target);
 else if(dot.type==='head'){
  for(const b of r.spine)steer(b,r.head,target,.36,.17);
  if(r.neck)steer(r.neck,r.head,target,.86,.38);
 }else{
  const q=rot(dot.b);
  if(assist&&dot.type==='arm'){
   for(const b of r.spine)steer(b,dot.b,target,.14,.07);
   if(dot.side.shoulder)steer(dot.side.shoulder,dot.b,target,.35,.21);
  }
  solve(dot.chain,target);
  setRot(dot.b,q);
 }
 return {slip:0,error:target.distanceTo(pos(dot.b))};
}
function build(take,r,bones,root,op){
 if(take.length>3600)throw Error('Önce klibi 120 saniye veya daha kısa bir bölüme kırp.');
 const boneset=new Set(bones.filter(Boolean));
 const rotations=new Map([...boneset].map(b=>[b.name+'.quaternion',[]]));
 const values=[],times=[];
 for(let i=0;i<=take.length;i++){
  take.sample(i);op(i);
  for(const b of boneset)rotations.get(b.name+'.quaternion').push(b.quaternion.clone());
  if(root){values.push(...r.hip.position.toArray());times.push(i/30)}
 }
 const clip=rotations.size?replaceRotations(take,rotations):take.bake()||new T.AnimationClip(take.name,take.length/30,[]);
 if(root){
  const key=r.hip.name+'.position';
  clip.tracks=clip.tracks.filter(t=>t.name!==key);
  clip.tracks.push(new T.VectorKeyframeTrack(key,times,values));
  clip.duration=take.length/30;
 }
 return validate(clip);
}
function validate(clip){
 if(!clip?.tracks.length||clip.tracks.some(t=>!t.validate()||!t.values.every(Number.isFinite)))throw Error('Geçersiz örnek saptandı, klip korunuyor.');
 return clip;
}
const legs=r=>r.sides.flatMap(s=>s.leg);
export function brush(take,r,dot,delta,at,span,assist){
 const root=dot.type==='hip';
 const touched=root?legs(r):dot.type==='head'?[...r.spine,r.neck]:dot.type==='arm'&&assist?[...r.spine,dot.side.shoulder,...dot.chain]:dot.chain;
 let worst=0;
 const clip=build(take,r,touched,root,i=>{
  const amt=fade(1-Math.abs(i-at)/Math.max(1,span));
  if(amt<=0)return;
  const result=pose(r,dot,delta.clone().multiplyScalar(amt),assist);
  worst=Math.max(worst,result.slip);
 });
 return {clip,at,worst,msg:dot.name+' · '+at+'. kare · ±'+span+' kare geçiş'};
}
export function balance(take,r,a,b,strength,mode){
 if(b-a<2)throw Error('En az 3 kare seç.');
 const aim=[];let before=0,after=0,accepted=0,peak=0,slip=0;
 for(let i=a;i<=b;i++){
  take.sample(i);const state=read(r,mode);
  const d=new V();
  if(state.poly&&state.margin<.018){
   const target=state.near.clone().lerp(state.middle,.28);
   d.set(target.x-state.c.x,0,target.z-state.c.z).clampLength(0,.155).multiplyScalar(strength);
  }
  aim.push(d);
 }
 const clip=build(take,r,legs(r),true,i=>{
  if(i<=a||i>=b)return;
  const s=read(r,mode);
  if(!s.poly||s.margin>=.018)return;
  const shiftBy=new V();
  for(let j=-2;j<=2;j++)shiftBy.addScaledVector(aim[clamp(i-a+j,0,b-a)],(3-Math.abs(j))/9);
  const width=Math.min(4,(b-a)/2);
  shiftBy.multiplyScalar(fade(Math.min(i-a,b-i)/width));
  if(shiftBy.length()<.0001)return;
  const res=shift(r,shiftBy,s.feet.flatMap((foot,j)=>foot.hit?[j]:[]));
  const margin=distance(s.poly,center(r)).margin;
  if(res.slip>.0015||margin<=s.margin){take.sample(i);return}
  peak=Math.max(peak,res.move.length());slip=Math.max(slip,res.slip);
  before+=Math.max(0,-s.margin);after+=Math.max(0,-margin);accepted++;
 });
 if(!accepted)throw Error('Seçili aralıkta iyileştirilebilen dengesiz basış bulunamadı.');
 return {clip,before,after,accepted,slip,peak,msg:accepted+' kare · dışarıda kalan ortalama mesafe '+cm(before/accepted)+' → '+cm(after/accepted)+' cm'};
}
export function ballistic(take,r,a,b,strength,gravity=9.81){
 if(b-a<4||b-a>36)throw Error('Kalkış ve iniş arasında 4–36 kare seç.');
 take.sample(a);const start=center(r);
 take.sample(b);const end=center(r);
 const seconds=(b-a)/30,curve=[];let peak=0;
 const clip=build(take,r,[],true,i=>{
  if(i<a||i>b)return;
  const u=(i-a)/(b-a);
  const goal=start.clone().lerp(end,u);
  goal.y+=gravity*.5*seconds*seconds*u*(1-u);
  const amount=goal.sub(center(r)).multiplyScalar(strength);
  peak=Math.max(peak,amount.length());
  if(i>a&&i<b)shift(r,amount);
  curve.push(center(r));
 });
 return {clip,curve,peak,at:Math.round((a+b)/2),msg:'Uçuş · '+(seconds.toFixed(2).replace('.',','))+' sn · en büyük düzeltme '+cm(peak)+' cm'};
}
// Track angular lag in the tangent space of each joint. Shortest-arc increments
// avoid wrapping at +/-180 degrees. Four integration steps per 30 Hz sample.
function angularLag(){
 let prev,offset=new V(),velocity=new V();
 return (q,k,d)=>{
  if(prev){
   const rel=prev.clone().invert().multiply(q).normalize();
   if(rel.w<0)rel.set(-rel.x,-rel.y,-rel.z,-rel.w);
   const axis=new V(rel.x,rel.y,rel.z);
   const angle=2*Math.atan2(axis.length(),rel.w);
   const part=axis.setLength(angle/4);
   for(let n=0;n<4;n++){
    offset.sub(part);
    for(const ax of ['x','y','z']){
     const [x,v]=step(1/120,offset[ax],velocity[ax],0,k,d,.000001);
     offset[ax]=x;velocity[ax]=v;
    }
   }
   offset.clampLength(0,.26);
  }
  prev=q.clone();
  return offset;
 };
}
export function follow(take,r,a,b,strength,part,k,d){
 if(b-a<5)throw Error('Gecikme için en az 6 kare seç.');
 const bones=(part==='head'?[r.neck,r.head]:part==='spine'?r.spine:r.sides.map(s=>s.arm[0])).filter(Boolean);
 const sims=bones.map(angularLag);let peak=0;
 const clip=build(take,r,bones,false,i=>{
  if(i<a||i>b)return;
  const weight=fade(Math.min(i-a,b-i)/Math.min(5,(b-a)/2))*strength;
  bones.forEach((bone,j)=>{
   const lag=sims[j](rot(bone),k,d),angle=lag.length()*weight*(part==='arm'?1:1/Math.sqrt(bones.length));
   if(angle<.00001)return;
   peak=Math.max(peak,angle);
   bone.quaternion.multiply(new Q().setFromAxisAngle(lag.clone().normalize(),angle)).normalize();
  });
 });
 if(!peak)throw Error('Seçili bölge hareket etmiyor. Başka bir bölge seç.');
 return {clip,peak,msg:'İkincil hareket · en fazla '+T.MathUtils.radToDeg(peak).toFixed(1).replace('.',',')+'° gecikme'};
}
export function retime(take,a,b,controls,strength){
 const curve=ease(...controls);
 if(b-a<3)throw Error('Zaman eğrisi için en az 4 kare seç.');
 if(take.length>3600)throw Error('Önce klibi 120 saniyeye kırp.');
 const clip=validate(take.bake());
 if(clip.tracks.length*(b-a)>1500000)throw Error('Daha kısa bir zaman aralığı seç.');
 const map=i=>{
  if(i<=a||i>=b)return i;
  const u=(i-a)/(b-a);
  return T.MathUtils.lerp(i,a+curve(u)*(b-a),strength);
 };
 clip.tracks=clip.tracks.map(track=>{
  if(track.createInterpolant.isInterpolantFactoryMethodGLTFCubicSpline)throw Error('Önce kübik GLB klibini doğrusal örneklerle kaydet.');
  const times=[],values=[],sampler=track.createInterpolant(),size=track.getValueSize();
  const keep=i=>{times.push(track.times[i]);for(let j=0;j<size;j++)values.push(track.values[i*size+j])};
  for(let i=0;i<track.times.length;i++)if(track.times[i]*30<a-.002)keep(i);
  for(let i=a;i<=b;i++){
   times.push(Math.min(clip.duration,i/30));
   values.push(...sampler.evaluate(map(i)/30));
  }
  for(let i=0;i<track.times.length;i++)if(track.times[i]*30>b+.002)keep(i);
  return new track.constructor(track.name,times,values,track.getInterpolation());
 });
 return {clip:validate(clip),map,msg:a+' – '+b+' · '+(b-a+1)+' kare yeniden zamanlandı'};
}
// Copy joint rotations only. Never copy the world-space root or its scale.
// A buffer can be reused on another clip as long as its rest axes match.
function subset(r,mask){
 const upper=[...r.spine,r.neck,r.head,...r.sides.flatMap(s=>[s.shoulder,...s.arm])];
 return (mask==='full'?[r.hip,...upper,...legs(r),...r.sides.map(s=>s.toe)]:
         mask==='left'||mask==='right'?r.sides[mask==='left'?0:1].arm:upper).filter(Boolean);
}
export function remember(take,r,frame){
 take.sample(frame);
 const list=subset(r,'full');
 return {frame,pose:new Map(list.map(b=>[b.name,b.quaternion.clone().normalize()])),
  rest:new Map(list.map(b=>[b.name,take.rest.get(b)[1].clone().normalize()]))};
}
export function blendPose(take,r,source,frame,mask,amount,span){
 const bones=subset(r,mask);
 if(!source||bones.some(b=>!source.pose.has(b.name)||take.rest.get(b)[1].clone().normalize().angleTo(source.rest.get(b.name))>.015))throw Error('Bu iskelet için yeniden bir poz kopyala.');
 const deltas=bones.map(b=>[b,take.rest.get(b)[1]]);
 take.sample(frame);
 for(const item of deltas)item[1]=item[0].quaternion.clone().normalize().invert().multiply(source.pose.get(item[0].name));
 const clip=build(take,r,bones,false,i=>{
  const gain=amount*fade(1-Math.abs(i-frame)/span);
  if(gain<=0)return;
  for(const [b,q] of deltas)b.quaternion.multiply(new Q().slerp(q,gain)).normalize();
 });
 return {clip,at:frame,msg:source.frame+'. kareden '+frame+'. kareye · %'+Math.round(amount*100)+' poz aktarımı'};
}
export function tween(take,r,a,b,mask,controls,gain){
 if(b-a<3)throw Error('Geçiş için en az dört kare seç.');
 const bones=subset(r,mask);
 const first=remember(take,r,a),last=remember(take,r,b),curve=ease(...controls);
 const clip=build(take,r,bones,false,i=>{
  if(i<=a||i>=b)return;
  const weight=curve((i-a)/(b-a));
  for(const bone of bones){
   const q=first.pose.get(bone.name).clone().slerp(last.pose.get(bone.name),weight);
   bone.quaternion.slerp(q,gain).normalize();
  }
 });
 return {clip,at:Math.round((a+b)*.5),msg:a+' – '+b+' · iki poz arasına '+(b-a-1)+' ara poz hesaplandı'};
}
