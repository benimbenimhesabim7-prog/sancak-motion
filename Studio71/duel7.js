/* Two Bozova rigs. The second performs a stopped attack; attack choice and offsets
 * are fitted to the guard plane by Tools/V71/duel.py, not frame-triggered sparks. */
import * as T from 'three';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
const V=T.Vector3,Q=T.Quaternion;
const settings={
 right:['left',48.25,-4,20,.333146,1.859110],
 left:['right',48,-4,-4,.039674,1.986081],
 up:['up',48.5,-12,12,.012492,2.008302],
 thrust:['thrust',42.75,14,0,-.008724,2.127920]
};
function interval(a,b,t){return T.MathUtils.smoothstep(t,a,b)}
export function bladeGap(A,B){
 const p=A.point(.17),q=B.point(.17),r=p.clone().sub(q);
 const u=A.point(1.19).sub(p).normalize(),v=B.point(1.19).sub(q).normalize();
 const c=u.dot(v),h=u.dot(r),k=v.dot(r);
 const clamp=x=>T.MathUtils.clamp(x,0,1.02);
 let t=clamp((c*k-h)/Math.max(1.e-9,1-c*c));
 const s=clamp(k+c*t);t=clamp(c*s-h);
 const a=p.addScaledVector(u,t),b=q.addScaledVector(v,s);
 const normal=b.clone().sub(a).normalize();
 function support(actor,span){
  const local=normal.clone().transformDirection(actor.sword.matrixWorld.clone().invert());
  // Diamond section of the authored blade, tapered to the tip.
  const r=span<=.32?.033-.004*(span-.17)/.15:span<=1.09?.029-.012*(span-.32)/.77:.017-.0166*(span-1.09)/.10;
  return r*Math.max(.28*Math.abs(local.x),Math.abs(local.z));
 }
 const distance=a.distanceTo(b);
 return {distance,normal,separation:distance-support(A,t+.17)-support(B,s+.17),point:a.lerp(b,.5),span:[t+.17,s+.17]};
}
export function partner(data,moves,samples){
 const second=samples({scene:clone(data.scene),animations:data.animations},moves.filter(m=>m.kind==='stop'&&m.tempo==='normal'));
 const pivot=new T.Group();pivot.add(second.player);pivot.visible=false;
 const back=second.player.getObjectByName('Spine1');
 const yAxis=new V(0,1,0),xAxis=new V(1,0,0);
 second.player.traverse(o=>{
  if(!o.isMesh)return;
  o.castShadow=o.receiveShadow=true;o.frustumCulled=false;
  if(!o.material.map)return;
  o.material=o.material.clone();
  // Tint only the blue-green textile.
  o.material.onBeforeCompile=shader=>{
   shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
   vec3 tex = diffuseColor.rgb;
   float mask = smoothstep(0.04,0.28,(max(tex.b,tex.g)-tex.r)/(tex.g+tex.r+tex.b+0.001));
   diffuseColor.rgb = mix(tex,vec3(1.62,0.29,0.16)*max(tex.b,tex.g),mask);`);
  };
 });
 function pose(first,m,t){
  const [attack,peak,tilt,turn,x,z]=settings[m.direction];
  const defender=t<=peak?Math.max(0,t-peak+26):26+(t-peak)*48/(100-peak);
  first.sample(m,defender);
  pivot.position.set(x,0,z);pivot.quaternion.setFromAxisAngle(yAxis,Math.PI+turn*Math.PI/180);pivot.updateMatrixWorld();
  second.sample(second.motions.get(attack+'_normal_stop'),t);
  const amplitude=interval(14,39,t)*(1-interval(56,85,t));
  const axis=xAxis.clone().applyQuaternion(pivot.quaternion).applyQuaternion(back.parent.getWorldQuaternion(new Q()).invert());
  back.quaternion.premultiply(new Q().setFromAxisAngle(axis,amplitude*tilt*Math.PI/180));
  second.player.updateMatrixWorld(true);
 }
 return {second,pivot,pose,peak:dir=>settings[dir][1]};
}


