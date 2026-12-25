import {bladeGap} from './duel7.js';
/* SPDX-License-Identifier: GPL-3.0-or-later
 * Source clips are 120 Hz, logical clock 60 ticks/s. Only blade samples decide a hit.
 * A new motion starts at the previous motion's common stance, never at a cut point. */
import * as T from 'three';
import {load,Take} from './motion.js';
const url='../Outputs/V71/';
const V=T.Vector3;
export const directions=['right','left','up','thrust'];
export const way={right:'Sağ',left:'Sol',up:'Üst',thrust:'Alt'};
export const weight={quick:'Hızlı',normal:'Normal',heavy:'Ağır'};
export const getForms=async()=>await (await fetch(url+'moves.json')).json();
export const readPlayer=async()=>load(url+'Bozova71.glb');
export function samples(data,moves){
 const player=data.scene;
 const sword=player.getObjectByName('SancakLongsword');
 if(!sword)throw Error('Kılıç bulunamadı');
 const motions=new Map();
 for(const m of moves){
  const clip=data.animations.find(c=>c.name===m.id);
  if(!clip||Math.abs(clip.duration*60-m.frames)>.001)throw Error('Klip süresi hatalı '+m.id);
  const take=new Take(player,clip,m.title);
  motions.set(m.id,{...m,take});
 }
 const inverse=new T.Matrix4(),near=new V();
 return {
  motions,player,sword,
  sample(m,t){m.take.sample(t/2)},
  point(z){return new V(0,z,0).applyMatrix4(sword.matrixWorld)},
  distance(target){
   near.copy(target).applyMatrix4(inverse.copy(sword.matrixWorld).invert());
   return Math.hypot(near.x,near.y-T.MathUtils.clamp(near.y,.17,1.19),near.z);
  }
 };
}
export class Fight{
 constructor(actor,emit=()=>{}){
  this.actor=actor;this.emit=emit;this.reset();
 }
 reset(){
  this.next=null;this.time=0;this.streak=0;this.hits=0;this.blocks=0;this.swings=0;
  this.active=false;this.m=this.actor.motions.get('right_normal_cut');
  this.last='';this.frame=0;this.held=false;this.contact=null;this.cancel=false;
  this.base=new V(0,1.32,this.m.target);this.target='pad';this.charge=0;this.actor.sample(this.m,0);
 }
 get phase(){
  if(!this.active)return 'Gard';
  const {frame:t,m}=this;
  if(this.cancel)return 'Yön değişimi';
  if(t<m.hold)return m.tempo?'Hazırlık':'Gard al';
  if(!m.tempo)return t>m.hold+22?'Toparlanma':m.kind==='parry'?'Savuşturma':'Savunma';
  if(this.held&&t===m.hold)return 'Kurulu';
  if(t<m.active[0])return m.direction==='thrust'?'İleri itiş':'Savuruş';
  if(t<=m.active[1])return 'Temas aralığı';
  return m.kind==='stop'?'Geri tepme':'Toparlanma';
 }
 // One input buffer. Before release a guard may be changed, after release we commit.
 request(cmd){
  if(this.active){
   this.next=cmd;
   if((this.m.kind==='guard'||this.held)&&this.frame<=this.m.hold)this.cancel=true;
   this.held=false;return;
  }
  this.begin(cmd);
 }
 begin(cmd){
  const {dir,tempo,mode,target}=cmd;
  const suffix=mode==='attack'?tempo+'_'+(target==='steel'?'stop':'cut'):mode;
  this.m=this.actor.motions.get(dir+'_'+suffix);
  if(!this.m)throw Error('Hareket bulunamadı '+suffix);
  const m=this.m;
  this.next=null;this.active=true;this.cancel=false;this.held=!!cmd.held;
  this.contact=null;this.frame=0;this.charge=0;this.whoosh=false;this.last='';
  this.target=target;this.base.set(0,1.32,m.target+(target==='far'?.72:0));
  if(m.kind==='parry'){
   this.m={...m,frames:100,hold:this.actor.pair.peak(dir)};
   this.actor.pair.pose(this.actor,this.m,0);
  }else this.actor.sample(m,0);
  this.emit('begin',this);
 }
 release(mode){
  if(this.next&&this.next.mode===mode)this.next.held=false;
  if(mode===(this.m.tempo?'attack':this.m.kind))this.held=false;
 }
 resolve(result,t){
  this.last=result;this.contact=t;
  if(result==='İsabet')this.hits++;
  if(result==='Blok'||result==='Savuşturma')this.blocks++;
  this.streak=result==='İsabet'?this.streak+1:0;
  this.emit(result,this,t);
 }
 scan(from,to){
  const m=this.m;
  if(!m.tempo||this.contact!==null)return;
  if(!this.whoosh&&to>=m.active[0]-6){
   this.whoosh=true;this.swings++;this.emit('swing',this,m.active[0]-6);
  }
  // Scan crossed quarter ticks even when the renderer skipped the entire impact.
  const lo=Math.max(Math.ceil(from*4),Math.round(4*m.active[0]));
  const hi=Math.min(Math.floor(to*4),Math.round(4*m.active[1]));
  for(let i=lo;i<=hi;i++){
   this.actor.sample(m,i/4);
   if(this.actor.distance(this.base)<=m.radius){
    this.resolve(m.kind==='stop'?'Blok':'İsabet',i/4);return;
   }
  }
  if(to>m.active[1])this.resolve('Iska',m.active[1]);
 }
 advance(dt){
  this.time+=dt;
  if(!this.active)return;
  const m=this.m,old=this.frame;
  if(this.cancel){
   this.frame=Math.max(0,old-135*dt);this.actor.sample(m,this.frame);
   if(this.frame===0)this.finish();
   return;
  }
  if(this.held&&old>=m.hold){
   this.charge=Math.min(1,this.charge+dt*1.6);return;
  }
  // Accelerate only the return once another command is queued.
  const recovery=this.next&&old>(m.tempo?m.active[1]+4:m.hold+22);
  const step=dt*60*(recovery?1.65:1);
  this.frame=Math.min(this.held?m.hold:m.frames,old+step);
  this.scan(old,this.frame);
  if(m.kind==='parry'){
   const pair=this.actor.pair;
   if(!this.whoosh&&this.frame>=m.hold-8){this.whoosh=true;this.emit('swing',this,m.hold-8)}
   if(this.contact===null){
    for(let i=Math.ceil(Math.max(old,m.hold-6)*4);i<=Math.min(this.frame,m.hold+6)*4;i++){
     pair.pose(this.actor,m,i/4);
     const result=bladeGap(this.actor,pair.second);
     if(result.separation<=.003){this.parryPoint=result.point;this.resolve('Savuşturma',i/4);break}
    }
    if(this.contact===null&&this.frame>m.hold+6)this.resolve('Iska',m.hold+6);
   }
   pair.pose(this.actor,m,this.frame);
  }else this.actor.sample(m,this.frame);
  if(this.frame>=m.frames)this.finish();
 }
 finish(){
  this.active=false;this.held=false;this.cancel=false;
  if(this.next)this.begin(this.next);
 }
}

