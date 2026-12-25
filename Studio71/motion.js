import {evalKeys6} from './curves6.js';
// SPDX-License-Identifier: GPL-3.0-or-later
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {FBXLoader} from 'three/addons/loaders/FBXLoader.js';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {Rig} from './m2m/retarget/human-retargeting/Rig.js';
import {HumanClipRetargeter as RT} from './m2m/retarget/human-retargeting/HumanClipRetargeter.js';
import {HumanChainConfig as Chains} from './m2m/retarget/human-retargeting/HumanChainConfig.js';
import {RetargetUtils as RU} from './m2m/retarget/RetargetUtils.js';
export const paths='../Kaynak/mesh2motion-app/static/assets/';
const manager=new T.LoadingManager();
manager.setURLModifier(u=>/^(blob:|data:)/.test(u)?u:'data:,');
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
const loader=new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder);
export const decode=async b=>loader.parseAsync(b,'');
export function fbx(b){
 const scene=new FBXLoader(manager).parse(b,'');
 return {scene,animations:scene.animations};
}
export async function load(p){
 const response=await fetch(p);
 if(!response.ok)throw Error('Dosya okunamadı • '+p);
 return decode(await response.arrayBuffer());
}
export function skeleton(root){
 let sk=null;
 root.traverse(o=>{if(o.isSkinnedMesh&&(!sk||sk.bones.length<o.skeleton.bones.length))sk=o.skeleton});
 if(!sk){let bones=[];root.traverse(o=>{if(o.isBone)bones.push(o)});if(bones.length)sk=new T.Skeleton(bones)}
 return sk;
}
function detached(sk){
 const a=RU.clone_skeleton(sk);
 for(const b of a.bones)if(!b.parent?.isBone)b.updateWorldMatrix(true,true);
 return a;
}
export function retarget(src,dest,clip){
 const source=skeleton(src),target=skeleton(dest);
 if(!source||!target)throw Error('Kaynak ve hedef için birer iskelet gerekiyor.');
 const normalize=n=>n.toLowerCase().replace(/^mixamorig[:_]?/,'').replaceAll('_','');
 const names=new Map(target.bones.map(b=>[normalize(b.name),b.name]));
 const mapping=new Map();
 for(const [k,n] of Object.entries(Chains.mesh2motion_config)){
  const other=Chains.mixamo_config[k]||[];
  n.forEach((key,i)=>{
   let name=names.get(normalize(key))||names.get(normalize(other[i]||''));
   if(name)mapping.set(name,key);
  });
 }
 if(mapping.size<10||![...mapping.values()].includes('pelvis'))throw Error('Bu iskelet için eşleme bulunamadı. Araçlar sekmesinde Blender ile eşleştir.');
 const {mesh2motion_config:s,other_rig_config:t}=Chains.build_mapped_chain_configs(mapping);
 const sr=new Rig(detached(source)).fromConfig(s);
 const tr=new Rig(detached(target)).fromConfig(t);
 let out=RT.retarget(clip,sr,tr,{fps:30,clip_name:clip.name});
 if(!out.tracks.length||out.tracks.some(x=>x.values.some(y=>!Number.isFinite(y))))throw Error('Kemik dönüşümü tutarsız. Farklı bir klip seç.');
 return out;
}
const rad=Math.PI/180;
export class Take{
 constructor(root,clip,name){
  this.root=root;this.name=name;this.clip=clip;this.ease='smooth';
  this.length=clip&&clip.duration>0?Math.max(1,Math.round(clip.duration*30)):60;
  this.bones=[];this.rest=new Map();this.keys=new Map();
  root.traverse(o=>{
   if(o.isBone)this.bones.push(o);
   this.rest.set(o,[o.position.clone(),o.quaternion.clone(),o.scale.clone()]);
  });
  this.setClip(clip);
 }
 setClip(clip){
  if(this.bindings)for(const [binding] of this.bindings)binding.unbind();
  const root=this.root;
  this.clip=clip;this.length=clip?.duration>0?Math.max(1,Math.round(clip.duration*30)):60;
  // Bind each track once. Re-seeking the same frame must always overwrite any pose offset.
  this.bindings=(clip?.tracks||[]).map(track=>{
   const binding=T.PropertyBinding.create(root,track.name);
   binding.bind();
   return [binding,track.createInterpolant()];
  });
 }
 reset(update=true){
  for(const [o,[p,q,s]] of this.rest){o.position.copy(p);o.quaternion.copy(q);o.scale.copy(s)}
  if(update)this.root.updateMatrixWorld(true);
 }
 dispose(){for(const [binding] of this.bindings)binding.unbind();this.reset()}
 values(name,f){
  const curve6=this.keys.get(name);
  if(curve6?.some(k=>k.c6))return evalKeys6(curve6,f,this.ease);
  const list=this.keys.get(name);
  if(!list?.length)return [0,0,0];
  let i=list.findIndex(k=>k.f>=f);
  if(i<=0)return (i<0?list.at(-1):list[0]).v.slice();
  const a=list[i-1],b=list[i];let t=(f-a.f)/(b.f-a.f);
  if(this.ease==='smooth')t=t*t*(3-2*t);
  if(this.ease==='hold')t=t===1?1:0;
  return a.v.map((v,j)=>v+(b.v[j]-v)*t);
 }
 sample(f,draft=null){
  this.reset(false);
  for(const [binding,curve] of this.bindings)binding.setValue(curve.evaluate(Math.min(f/30,this.clip.duration)),0);
  for(const b of this.bones){
   const v=draft?.name===b.name?draft.v:this.keys.has(b.name)?this.values(b.name,f):null;
   if(v)b.quaternion.multiply(new T.Quaternion().setFromEuler(new T.Euler(...v.map(x=>x*rad))));
  }
  this.root.updateMatrixWorld(true);
 }
 bake(){
  if(!this.keys.size)return this.clip?.clone()||null;
  const modified=this.bones.filter(b=>this.keys.has(b.name));
  const frames=Array.from({length:this.length+1},(_,i)=>i);
  const tracks=(this.clip?.tracks||[]).filter(t=>!modified.some(b=>t.name===b.name+'.quaternion')).map(t=>t.clone());
  const buffers=modified.map(()=>[]);
  for(let i of frames){
   this.sample(i);
   modified.forEach((b,j)=>buffers[j].push(...b.quaternion.toArray()));
  }
  modified.forEach((b,i)=>tracks.push(new T.QuaternionKeyframeTrack(b.name+'.quaternion',frames.map(f=>f/30),buffers[i])));
  return new T.AnimationClip(this.name,this.length/30,tracks);
 }
 async binary(editable=false){
  const clip=editable?this.clip?.clone():this.bake();
  if(clip)clip.name=this.name;
  this.reset();
  return await new GLTFExporter().parseAsync(this.root,{binary:true,animations:clip?[clip]:[],onlyVisible:false,trs:true,maxTextureSize:4096});
 }
}
export async function fall(power,hit){
 const {initPhysics}=await import('../Kaynak/OpenDMS/src/core/physics.js');
 const {BiomechanicalCharacter}=await import('../Kaynak/OpenDMS/src/core/character.js');
 const {exportToBVH}=await import('../Kaynak/OpenDMS/src/export/exportBVH.js');
 const {world}=await initPhysics();
 const scene=new T.Group(),actor=new BiomechanicalCharacter(world,scene);
 try{
  actor.resetToNaturalStance();actor.setDynamicMode(true);
  actor.isPureRagdoll=true;actor.balanceControlEnabled=false;
  world.timestep=1/120;
  let samples=[];
  for(let i=0;i<=360;i++){
   if(i==2)actor.applyImpulseToBody(hit,{x:power*.34,y:power*.25,z:-power});
   actor.update(1/120);
   if(i%4===0){
    let bodies={};
    for(let [name,b] of Object.entries(actor.bodies)){
     const p=b.rigidBody.translation(),q=b.rigidBody.rotation();
     bodies[name]={position:[p.x,p.y,p.z],rotation:[q.x,q.y,q.z,q.w]};
    }
    samples.push({time:i/120,bodies});
   }
   world.step();
  }
  const bvh=exportToBVH(samples,30,{sourceFps:30});
  if(!bvh.includes('MOTION')||/NaN|Infinity/.test(bvh))throw Error('Fizik verisi geçersiz');
  const preview=new T.Group();
  const parts=Object.entries(actor.bodies).map(([name,b])=>{
   // The Rapier handles in userData form a cyclic graph. Only move the display objects.
   const obj=b.mesh;obj.removeFromParent();obj.traverse(n=>n.userData={});preview.add(obj);obj.visible=true;
   obj.traverse(v=>{if(v.isMesh){v.castShadow=true;v.receiveShadow=true}});
   return [name,obj];
  });
  return {scene:preview,bvh,samples,length:samples.length-1,show(frame){
   const data=samples[Math.round(frame)].bodies;
   for(const [name,o] of parts){o.position.fromArray(data[name].position);o.quaternion.fromArray(data[name].rotation)}
  }};
 }finally{world.free()}
}
