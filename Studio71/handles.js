// SPDX-License-Identifier: GPL-3.0-or-later
import * as T from 'three';
import {TransformControls} from 'three/addons/controls/TransformControls.js';
const wpos=b=>b.getWorldPosition(new T.Vector3());
const wrot=b=>b.getWorldQuaternion(new T.Quaternion());
const local=(b,q)=>wrot(b.parent).invert().multiply(q).normalize();
const offset=(v)=>new T.Quaternion().setFromEuler(new T.Euler(...v.map(T.MathUtils.degToRad)));
function fit(pivot,end,tip){
 const start=wpos(pivot);
 const now=wpos(end).sub(start).normalize();
 const next=tip.clone().sub(start).normalize();
 const target=new T.Quaternion().setFromUnitVectors(now,next).multiply(wrot(pivot));
 pivot.quaternion.copy(local(pivot,target));
 pivot.updateWorldMatrix(false,true);
}
export function ikChain(tip){
 const mid=tip?.parent,base=mid?.parent;
 if(!tip?.isBone||!mid?.isBone||!base?.isBone||!/(hand|foot|wrist|ankle)(?:_[rl]|[rl])?$/i.test(tip.name))return null;
 if(!/(forearm|lowerarm|leftleg|rightleg|calf|shin)/i.test(mid.name))return null;
 return [base,mid,tip];
}
// Solve in world space, preserving the current elbow/knee plane and tip orientation.
export function solve([a,b,c],target){
 const p=wpos(a),j=wpos(b),e=wpos(c),q=wrot(c);
 const x=j.distanceTo(p),y=e.distanceTo(j),line=target.clone().sub(p);
 if(Math.min(x,y,line.length())<.00001)return;
 const d=T.MathUtils.clamp(line.length(),Math.abs(x-y)+.000001,x+y-.000001);
 line.normalize();
 const oldAxis=e.clone().sub(p).normalize();
 const pole=j.sub(p);pole.addScaledVector(oldAxis,-pole.dot(oldAxis));
 if(pole.length()<.00002){
  pole.set(0,0,/hand/i.test(c.name)?-1:1);
  if(Math.abs(pole.dot(oldAxis))>.98)pole.set(0,1,0);
  pole.addScaledVector(oldAxis,-pole.dot(oldAxis));
 }
 pole.normalize().applyQuaternion(new T.Quaternion().setFromUnitVectors(oldAxis,line));
 const adj=(x*x-y*y+d*d)/(2*d);
 const bend=p.clone().addScaledVector(line,adj).addScaledVector(pole,Math.sqrt(Math.max(0,x*x-adj*adj)));
 fit(a,b,bend);fit(b,c,p.clone().addScaledVector(line,d));
 c.quaternion.copy(local(c,q));c.updateWorldMatrix(false,true);
}
export function gesture(take,frame,bone,mode){
 const chain=mode==='translate'?ikChain(bone):[bone];
 const initial=chain.map(b=>b.quaternion.clone());
 const reference=chain.map((b,i)=>initial[i].clone().multiply(offset(take.values(b.name,frame)).invert()));
 return function apply(position,quaternion){
  chain.forEach((b,i)=>b.quaternion.copy(initial[i]));chain[0].updateWorldMatrix(true,true);
  if(mode==='translate')solve(chain,position);
  else bone.quaternion.copy(local(bone,quaternion));
  return chain.map((b,i)=>{
   const q=reference[i].clone().invert().multiply(b.quaternion).normalize();
   const euler=new T.Euler().setFromQuaternion(q);
   return [b.name,[euler.x,euler.y,euler.z].map(T.MathUtils.radToDeg)];
  });
 };
}
export class Handles{
 constructor(view,start,commit,pick){
  this.view=view;const canvas=view.renderer.domElement;
  const control=this.control=new TransformControls(view.camera,canvas);
  this.handle=new T.Object3D();
  control.setSize(.76);view.scene.add(this.handle,control.getHelper());control.enabled=false;
  control.addEventListener('change',()=>view.dirty=true);
  control.addEventListener('dragging-changed',e=>{view.controls.enabled=!e.value});
  control.addEventListener('mouseDown',()=>{
   this.result=null;this.last=null;
   this.apply=start(control.mode);
  });
  control.addEventListener('objectChange',()=>{
   if(!this.apply)return;
   this.result=this.apply(this.handle.position,this.handle.quaternion);
   view.drawBones(this.bones,this.bone);view.dirty=true;
  });
  control.addEventListener('mouseUp',()=>{
   let saved=this.result;this.apply=null;this.result=null;
   queueMicrotask(()=>commit(saved));
  });
  canvas.addEventListener('pointerdown',e=>{
   if(e.button!==0)return;
   this.last=(control.dragging||control.axis&&control.enabled)?null:[e.clientX,e.clientY];
  });
  canvas.addEventListener('pointerup',e=>{
   if(e.button!==0||!this.last||!this.bones?.length)return;
   if(Math.hypot(e.clientX-this.last[0],e.clientY-this.last[1])>4)return;
   let best=16,target;
   const bounds=canvas.getBoundingClientRect();
   for(const b of this.bones){
    const screen=wpos(b).project(view.camera);
    if(Math.abs(screen.z)>1)continue;
    const dx=(1+screen.x)*.5*bounds.width+bounds.left-e.clientX;
    const dy=(1-screen.y)*.5*bounds.height+bounds.top-e.clientY;
    const dist=Math.hypot(dx,dy);
    if(dist<best){best=dist;target=b}
   }
   if(target)pick(target);
  });
 }
 sync(bones,bone,mode,enabled){
  const c=this.control;
  if(c.dragging)return;
  this.bones=bones;this.bone=bone;
  if(!enabled||!mode||!bone||!bones.length){
   if(c.object)c.detach();
   c.enabled=false;return;
  }
  this.handle.position.copy(wpos(bone));this.handle.quaternion.copy(wrot(bone));
  c.enabled=true;c.setMode(mode);c.setSpace(mode==='translate'?'world':'local');
  if(!c.object)c.attach(this.handle);
 }
}
