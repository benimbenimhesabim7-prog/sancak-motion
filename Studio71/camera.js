// SPDX-License-Identifier: GPL-3.0-or-later
import * as T from 'three';
import {weapons} from './inspect.js';

// Compute the entire move before rendering. Soft margins and a look-ahead envelope
// keep fast sword strokes in the shot without a frame-to-frame zoom response.
export function cameraPath(take,camera,first,last){
 const {blades}=weapons(take);
 const body=take.bones.filter(b=>/head|neck|toe|foot|hand|calf|leg|thigh|upperarm|forearm|spine|pelvis|hips|ball_/i.test(b.name));
 const center=body.find(b=>/hips$|pelvis$/i.test(b.name));
 if(!center||!body.length||!blades.length)throw Error('Takip kamerası için kılıçlı Bozova sahnesi veya benzer bir iskelet gerekiyor.');
 const n=last-first;
 camera.fov=29;camera.updateProjectionMatrix();
 const v=new T.Vector3(),worldUp=new T.Vector3(0,1,0);
 const sy=Math.tan(camera.fov*Math.PI/360)*.90,sx=sy*camera.aspect*.95,keys=[];
 for(let i=0;i<n;i++){
  take.sample(first+i);
  const u=i/Math.max(1,n-1),a=.04+.58*T.MathUtils.smoothstep(u,0,1);
  const z=new T.Vector3(Math.sin(a),.055+.055*Math.cos(u*Math.PI),Math.cos(a)).normalize();
  const x=new T.Vector3().crossVectors(worldUp,z).normalize(),y=new T.Vector3().crossVectors(z,x);
  const ref=new T.Vector3().setFromMatrixPosition(center.matrixWorld);
  ref.y=.9;
  let l=Infinity,r=-Infinity,t=-Infinity,b=Infinity;
  function grow(p,pad){
   const dx=x.dot(p),dy=y.dot(p),dz=z.dot(p);
   l=Math.min(l,dx-dz*sx-pad);r=Math.max(r,dx+dz*sx+pad);
   b=Math.min(b,dy-dz*sy-pad);t=Math.max(t,dy+dz*sy+pad);
  }
  for(const node of body)grow(v.setFromMatrixPosition(node.matrixWorld),/head/i.test(node.name)?.156:/spine|hand|pelvis|hips/i.test(node.name)?.14:.09);
  for(const mesh of blades){
   const p=mesh.geometry.attributes.position;
   for(let j=0;j<p.count;j+=Math.max(1,Math.floor(p.count/160)))grow(v.fromBufferAttribute(p,j).applyMatrix4(mesh.matrixWorld),.053);
  }
  const aX=T.MathUtils.lerp(x.dot(ref),(l+r)*.5,.46);
  const aim=x.clone().multiplyScalar(aX).addScaledVector(y,(b+t)*.5).addScaledVector(z,z.dot(ref));
  keys.push({x,y,z,l,r,b,t,aim});
 }
 const avg=(i,rad,fn)=>{
  let sum=new T.Vector3(),w=0;
  for(let j=Math.max(0,i-rad);j<=Math.min(n-1,i+rad);j++){
   const k=.5+.5*Math.cos(Math.PI*(i-j)/(rad+1));
   sum.addScaledVector(fn(keys[j]),k);w+=k;
  }
  return sum.multiplyScalar(1/w);
 };
 const path=keys.map((o,i)=>{
  const aim=avg(i,15,k=>k.aim),a=o.x.dot(aim),b=o.y.dot(aim);
  const d=Math.max((o.r-a)/sx,(a-o.l)/sx,(o.t-b)/sy,(b-o.b)/sy)-o.z.dot(aim);
  return {aim,z:o.z,d:Math.max(d,3.74)};
 });
 // Limit dolly velocity in both directions, then soften its acceleration.
 for(let i=1;i<n;i++)path[i].d=Math.max(path[i].d,path[i-1].d-.027);
 for(let i=n-2;i>=0;i--)path[i].d=Math.max(path[i].d,path[i+1].d-.027);
 return path.map((p,i)=>{
  let sum=0;
  for(let k=-9;k<=9;k++)sum+=path[T.MathUtils.clamp(i+k,0,n-1)].d;
  return {aim:p.aim,position:p.aim.clone().addScaledVector(p.z,sum/19+.115)};
 });
}
