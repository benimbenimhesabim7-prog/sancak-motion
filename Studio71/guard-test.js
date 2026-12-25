// Direction-reading exercise. A wrong or missing answer calls off the practice blow.
// Only a measured blade crossing can award a point.
import {directions,way} from './fight.js';
export class GuardTest{
 constructor(fight,rounds){
  this.fight=fight;this.rounds=rounds||[...directions];
  if(!rounds)for(let i=3;i>0;i--){
   const j=Math.floor(Math.random()*(i+1));
   [this.rounds[i],this.rounds[j]]=[this.rounds[j],this.rounds[i]];
  }
  fight.reset();this.index=-1;this.start();
 }
 start(){
  this.index++;this.elapsed=0;this.wait=0;this.decision='';this.done=false;
  this.dir=this.rounds[this.index];
  this.fight.request({dir:this.dir,mode:'parry',target:'pad'});
 }
 choose(dir){
  if(!this.done&&!this.decision&&this.elapsed<=1.05)
   this.decision=this.dir===dir?'correct':'wrong';
 }
 advance(dt){
  if(this.done)return;
  const f=this.fight;
  this.elapsed+=dt;
  if(!this.decision&&this.elapsed>=1.05)this.decision='late';
  if(!f.active){
   this.wait+=dt;
   if(this.wait>.60){
    if(this.index===this.rounds.length-1)this.done=true;
    else this.start();
   }
   return;
  }
  if(!this.decision){
   f.advance(Math.min(dt,Math.max(0,18-f.frame)/60));return;
  }
  if(this.decision==='correct'){f.advance(dt);return}
  f.frame=Math.max(0,f.frame-dt*45);
  f.actor.pair.pose(f.actor,f.m,f.frame);
  if(f.frame===0)f.finish();
 }
 get text(){
  if(this.done)return 'Sonuç   ·   '+this.fight.blocks+' / '+this.rounds.length;
  if(this.decision==='wrong')return 'Yanlış yön';
  if(this.decision==='late')return 'Geç kaldın';
  if(this.decision==='correct')return this.fight.last||'Doğru gard';
  return {up:'↑',left:'←',right:'→',thrust:'↓'}[this.dir]+'   '+way[this.dir]+' gard';
 }
}
