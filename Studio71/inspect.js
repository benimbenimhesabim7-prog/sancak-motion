// SPDX-License-Identifier: GPL-3.0-or-later
import * as T from 'three';
import {replaceRotations} from './lab.js';
import {solve,ikChain} from './handles.js';
import {MeshBVH} from '../Eklentiler2/three-mesh-bvh/src/core/MeshBVH.js';
import {StaticGeometryGenerator} from '../Eklentiler2/three-mesh-bvh/src/utils/StaticGeometryGenerator.js';
const world=b=>b.getWorldPosition(new T.Vector3());
export function weapons(take){
 const blades=[],bodies=[];
 take.root.traverse(o=>{
  if(o.isSkinnedMesh)bodies.push(o);
  else if(o.isMesh&&o.geometry?.attributes.position){
   const n=(o.name+' '+(o.parent?.name||'')).toLowerCase();
   if(/blade|[çc]ift[_ ]?a[ğg][ıi]z|namlu/.test(n))blades.push(o);
  }
 });
 return {blades,bodies};
}
export function probe(take){
 const {blades,bodies}=weapons(take);
 if(!blades.length||!bodies.length)throw Error('Ayrı bir “Blade” veya “Çift ağız” ağı ve iskeletli gövde gerekiyor.');
 const gen=new StaticGeometryGenerator(bodies);
 gen.attributes=['position'];gen.applyWorldTransforms=true;gen.useGroups=false;
 const body=new T.BufferGeometry();
 const skeletons=new Set(bodies.map(m=>m.skeleton));
 let tree;
 return {
  test(){
   take.root.updateWorldMatrix(true,true);
   for(const sk of skeletons)sk.update();
   gen.generate(body);
   if(!tree)tree=new MeshBVH(body,{indirect:true,setBoundingBox:false});else tree.refit();
   return blades.some(o=>tree.intersectsGeometry(o.geometry,o.matrixWorld));
  },
  dispose(){body.dispose();tree=null}
 };
}
export async function sweep(take,start,end,progress){
 const sensor=probe(take),hits=[];
 try{
  for(let i=start;i<=end;i++){
   take.sample(i);
   if(sensor.test())hits.push(i);
   if((i-start)%18===0){
    progress(i-start+1,end-start+1);
    await new Promise(r=>setTimeout(r,0));
   }
  }
 }finally{sensor.dispose()}
 return hits;
}
export function tip(take){
 const {blades}=weapons(take);
 const hand=take.bones.find(b=>/righthand$|^hand_r$/i.test(b.name));
 if(!hand||!blades.length)return null;
 const grip=world(hand);
 let best=0,point,obj;
 for(const mesh of blades){
  const a=mesh.geometry.attributes.position;
  for(let i=0;i<a.count;i++){
   const v=new T.Vector3().fromBufferAttribute(a,i);
   const d=v.clone().applyMatrix4(mesh.matrixWorld).distanceToSquared(grip);
   if(d>best){best=d;point=v;obj=mesh}
  }
 }
 return obj?()=>point.clone().applyMatrix4(obj.matrixWorld):null;
}
export function trail(take,bone,a,b){
 take.sample(a);
 const read=bone?()=>world(bone):tip(take);
 if(!read)throw Error('Hareket izi için bir kemik seç.');
 const pts=[],colors=[],ticks=[];
 let speed=0,at=a;
 for(let i=a;i<=b;i++){
  take.sample(i);const p=read(),v=i>a?30*p.distanceTo(pts.at(-1)):0;
  if(v>speed){speed=v;at=i}
  pts.push(p);
  colors.push(...new T.Color(0x55dccc).lerp(new T.Color(0xffb56a),(i-a)/(b-a)).toArray());
  if((i-a)%5===0||i===b)ticks.push(p);
 }
 const group=new T.Group();
 const g=new T.BufferGeometry().setFromPoints(pts);
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 const line=new T.Line(g,new T.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.95}));
 const marks=new T.Points(new T.BufferGeometry().setFromPoints(ticks),new T.PointsMaterial({color:0xeffffb,size:.012}));
 group.add(line,marks);
 const ball=new T.Mesh(new T.SphereGeometry(.018,12,8),new T.MeshBasicMaterial({color:0xffbd6d}));
 group.add(ball);
 return {group,at,speed,update(f){
  ball.visible=f>=a&&f<=b;
  if(ball.visible)ball.position.copy(pts[Math.floor(f-a)]).lerp(pts[Math.ceil(f-a)],f-Math.floor(f));
 },dispose(){group.removeFromParent();for(const o of group.children){o.geometry.dispose();o.material.dispose()}}};
}

// Fit a single stable perspective camera to the weapon and articulated silhouette.
export function fit(take,view){
 const {blades}=weapons(take);
 const extras=[];
 take.root.traverse(o=>{if(o.isMesh&&!o.isSkinnedMesh&&o.geometry?.attributes.position&&!blades.includes(o)&&/bow|yay|spear|mizra|mizrak|mızrak|sopa|shaft|haft/i.test(o.name+' '+o.parent?.name))extras.push(o)});
 blades.push(...extras);
 const cam=view.camera,center=view.controls.target;
 cam.updateMatrixWorld(true);
 const x=new T.Vector3().setFromMatrixColumn(cam.matrixWorld,0);
 const y=new T.Vector3().setFromMatrixColumn(cam.matrixWorld,1);
 const z=new T.Vector3().setFromMatrixColumn(cam.matrixWorld,2);
 const sy=Math.tan(cam.fov*Math.PI/360)*.83,sx=sy*cam.aspect;
 let l=Infinity,r=-Infinity,t=-Infinity,b=Infinity;
 function grow(v,pad){
  const u=x.dot(v),h=y.dot(v),d=z.dot(v);
  l=Math.min(l,u-d*sx-pad);r=Math.max(r,u+d*sx+pad);
  b=Math.min(b,h-d*sy-pad);t=Math.max(t,h+d*sy+pad);
 }
 const point=new T.Vector3(),bones=take.bones.filter(o=>/head|hand(_[lr])?$|leg|foot|hip|toe|spine|forearm|calf|thigh|ball_|pelvis|lowerarm/i.test(o.name));
 const step=Math.max(1,Math.ceil(take.length/480));
 for(let i=0;i<take.length+step;i+=step){
  take.sample(Math.min(i,take.length));
  for(const o of bones)grow(point.setFromMatrixPosition(o.matrixWorld),/head/i.test(o.name)?.155:.086);
  for(const mesh of blades){
   const a=mesh.geometry.attributes.position;
   for(let j=0;j<a.count;j+=Math.max(1,Math.floor(a.count/120)))grow(point.fromBufferAttribute(a,j).applyMatrix4(mesh.matrixWorld),.026);
  }
 }
 if(!Number.isFinite(l+r+b+t))return;
 const d0=center.dot(z);
 center.copy(x).multiplyScalar((l+r)*.5).addScaledVector(y,(b+t)*.5).addScaledVector(z,d0);
 cam.position.copy(center).addScaledVector(z,Math.max(3.67,(r-l)/(2*sx)-d0,(t-b)/(2*sy)-d0));
 view.controls.update();view.dirty=true;
}

// Search a bounded, feathered correction in world space. Keep the hilt parented to
// the hand and reject the whole edit if any neighboring sample gains a collision.
export async function deflect(take,hits,progress){
 if(!hits.length)throw Error('Önce kılıç temasını tara.');
 const hand=take.bones.find(b=>/righthand$|^hand_r$/i.test(b.name));
 const chain=ikChain(hand);
 if(!chain)throw Error('Sağ kol için IK zinciri gerekiyor.');
 const {blades}=weapons(take);
 if(!blades.length||!blades.every(mesh=>hand.getObjectById(mesh.id)))throw Error('Bu araç sağ ele bağlı ayrı bıçak içindir.');
 const ranges=[];
 for(const f of hits){
  if(!ranges.length||f-ranges.at(-1)[1]>11)ranges.push([f,f]);
  else ranges.at(-1)[1]=f;
 }
 if(hits.length>64||ranges.length>8)throw Error('Daha kısa bir aralık seç. En fazla 64 temas ve sekiz bölüm işlenebilir.');
 const sensor=probe(take);
 const changes=new Map(chain.map(b=>[b.name+'.quaternion',[]]));
 const dirs=[[0,1,0],[0,0,1],[-1,0,0],[1,0,0],[0,-1,0],[0,0,-1],[0,1,1],[-1,1,0],[1,1,0],[-1,0,1],[1,0,1]].map(a=>new T.Vector3(...a).normalize());
 let trials=0,peak=0;
 try{
  for(let i=0;i<=take.length;i++){
   take.sample(i);
   for(const b of chain)changes.get(b.name+'.quaternion').push(b.quaternion.clone());
  }
  for(const [a,b] of ranges){
   const lo=Math.max(0,a-5),hi=Math.min(b+5,take.length);
   const middle=Math.round((a+b)*.5);
   take.sample(middle);
   const blade=tip(take)().sub(world(hand)).normalize();
   const check=Array.from({length:hi-lo+1},(_,k)=>k+lo).sort((i,j)=>Math.abs(i-middle)-Math.abs(j-middle));
   let solution=null;
   outer:for(const deg of [3,6,9,12,15,18,22,26]){
    for(const dir of dirs){
     if(++trials%6===0){progress(trials);await new Promise(r=>setTimeout(r,0))}
     const axis=new T.Vector3().crossVectors(blade,dir);
     if(axis.lengthSq()<.08)continue;
     axis.normalize();
     const frames=new Map();
     for(const i of check){
      take.sample(i);
      const w=T.MathUtils.smoothstep(1-Math.max(a-i,i-b,0)/6,0,1);
      const desired=hand.getWorldQuaternion(new T.Quaternion()).premultiply(new T.Quaternion().setFromAxisAngle(axis,T.MathUtils.degToRad(deg*w)));
      const target=world(hand).addScaledVector(dir,.004*deg*w);
      solve(chain,target);
      hand.quaternion.copy(hand.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(desired)).normalize();
      hand.updateWorldMatrix(false,true);
      if(sensor.test())break;
      frames.set(i,chain.map(j=>j.quaternion.clone()));
     }
     if(frames.size===check.length){solution=frames;peak=Math.max(deg,peak);break outer}
    }
   }
   if(!solution)throw Error('Güvenli kol açısı bulunamadı. Pozu IK ile değiştirip yeniden tara.');
   for(const [f,vals] of solution)chain.forEach((o,i)=>changes.get(o.name+'.quaternion')[f]=vals[i]);
  }
 }finally{sensor.dispose()}
 return {clip:replaceRotations(take,changes),blocks:ranges,at:hits[0],msg:hits.length+' temas düzeltildi · En fazla '+peak+'°'};
}
