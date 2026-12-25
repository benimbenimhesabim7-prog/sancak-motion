import {GuardTest} from './guard-test.js';
import {bladeGap} from './duel7.js';
import {Fight} from './fight.js';
import * as T from 'three';
export async function verify({actor,moves,scene,fight,hud,send,log,choose,command,release,edit,close,open}){
 const check=(v,m)=>{if(!v)throw Error(m)};
 const shot=async name=>{await new Promise(r=>setTimeout(r,250));await send('capture','',name)};
 check(moves.length===32,'32 klip');
 const reference=await (await fetch('../Tests/V71/tips.json')).json();
 const v=new T.Vector3();
 let diff=0,n=0,sweeps=0,peak=0;
 const anchors=new Map();
 // Independent GLB playback check with the actual desktop renderer and bindings.
 for(const m of actor.motions.values()){
  const tips=reference[m.id];
  for(let i=0;i<=m.frames;i++){
   actor.sample(m,i);
   diff=Math.max(diff,actor.point(1.19).distanceTo(v.set(tips[i][0],tips[i][2],-tips[i][1])));
   if(!Number.isFinite(diff))throw Error('NaN '+m.id);
   n++;
  }
  const cmd={dir:m.direction,mode:m.tempo?'attack':m.kind,tempo:m.tempo,target:m.kind==='stop'?'steel':'pad'};
  for(const dt of [1/12,1/60]){
   const results=[];
   const f=new Fight(actor,(name,s,t)=>{if(!['begin','swing'].includes(name))results.push([name,t])});
   f.request(cmd);
   for(let k=0;k<200&&f.active;k++)f.advance(dt);
   check(!f.active,m.id+' finish');
   const expected={parry:'Savuşturma',cut:'İsabet',stop:'Blok',guard:''}[m.kind];
   check(f.last===expected&&results.length===Number(!!expected),m.id+' '+JSON.stringify(results));
   if(m.tempo)peak=Math.max(peak,Math.abs(f.contact-m.contact[0]));
   sweeps++;
  }
  if(m.kind==='cut'){
   const f=new Fight(actor);f.request({...cmd,target:'far'});
   for(let k=0;k<32&&f.active;k++)f.advance(.1);
   check(f.last==='Iska'&&!f.hits,'Far '+m.id);sweeps++;
  }
 }
 log('GLB '+n+' tip samples max mm '+(diff*1000).toFixed(4)+' time diff ticks '+peak+' scenarios '+sweeps);
 check(diff<.001&&peak<.51,'GLB timing / offset');
 // Paired scene: continuous blade separation and two-way checks of body proxies.
 const pair=actor.pair;
 const landmarks=['Head','Neck','Spine2','Spine1','Hips','RightForeArm','LeftForeArm','RightHand','LeftHand','RightArm','LeftArm'];
 const points=who=>landmarks.map(k=>who.player.getObjectByName(k));
 const A=points(actor),B=points(pair.second);
 for(const dir of ['right','left','up','thrust']){
  fight.reset();fight.request({mode:'parry',dir,target:'pad'});
  let surface=9,shift=[],min=2,runs=0,near=false,margin=10,tag='';
  for(let i=0;i<=400;i++){
   pair.pose(actor,fight.m,i/4);
   const sample=bladeGap(actor,pair.second),d=sample.distance;
   if(sample.separation<surface){
    surface=sample.separation;const n=sample.normal;
    shift=[n.x,n.z].map(w=>(-surface*w/(n.x*n.x+n.z*n.z)).toFixed(5));
   }
   if(!near&&sample.separation<=.003)runs++;
   near=sample.separation<=.003;min=Math.min(min,d);
   for(const [bones,blade] of [[A,pair.second],[B,actor]])for(const bone of bones){
    const clearance=blade.distance(bone.getWorldPosition(v))-(bone.name.includes('Hand')?.086:bone.name.includes('Arm')?.064:.16);
    if(clearance<margin){margin=clearance;tag=bone.name+'@'+(i/4)}
   }
  }
  log('Pair '+dir+' surf='+surface.toFixed(5)+' shift '+shift.join(',')+' gap='+min.toFixed(4)+' runs='+runs+' margin='+margin.toFixed(4)+' '+tag);
  check(margin>0.01&&min>.01&&runs===1&&surface>-.002,'sword overlap '+dir);
  fight.advance(fight.m.hold/60);scene.draw(fight,1);hud();await shot('Pair-'+dir);
 }
 fight.reset();
 command('guard',true);fight.advance(.6);check(fight.frame===26,'held guard');
 choose({dir:'left'});for(let i=0;i<60;i++)fight.advance(1/60);
 check(fight.m.id==='left_guard'&&fight.frame===26,'direction change');
 release('guard');fight.advance(1);
 choose({dir:'right',tempo:'heavy'});command('attack',true);
 for(let i=0;i<120;i++)fight.advance(1/60);
 check(fight.frame===40&&fight.charge>.99,'charge');release('attack');
 for(let i=0;i<18;i++)fight.advance(1/60);
 scene.draw(fight,.2);hud();await shot('Court');
 choose({dir:'up',tempo:'normal'});command('attack',false);
 for(let i=0;i<181;i++)fight.advance(1/60);
 check(!fight.active&&fight.streak===2,'links '+fight.streak);
 log('PASS guard change, charge, 2x combo');
 const trial=new GuardTest(fight,['up','thrust','right','left']);
 const tried=new Set();
 for(let i=0;i<720&&!trial.done;i++){
  if(trial.elapsed>=.42&&!tried.has(trial.index)){
   tried.add(trial.index);
   if(trial.index!==2)trial.choose(trial.index===1?'left':trial.dir);
  }
  trial.advance(1/60);
 }
 check(trial.done&&fight.blocks===2,'trial score '+fight.blocks);
 log('PASS guard test / correct, wrong, timeout, correct');
 document.getElementById('c7trial').click();
 scene.draw(fight,0);hud();await shot('Trial');
 document.getElementById('c7trial').click();
 close();await edit('left_quick_stop');await shot('Editor');
 check(document.getElementById('title').textContent.includes('Soldan'),'clip edit');
 await open();
 const key=(type,code)=>window.dispatchEvent(new KeyboardEvent(type,{key:code,code,bubbles:true,cancelable:true}));
 key('keydown','ArrowDown');key('keydown','Digit1');
 document.querySelector('#court7 [data-target=steel]').click();
 key('keydown','Space');fight.advance(.7);
 check(fight.m.id==='thrust_quick_stop'&&fight.frame===fight.m.hold,'key hold');
 key('keyup','Space');for(let j=0;j<90;j++)fight.advance(.016);
 check(fight.blocks===1&&fight.hits===0,'key block');
 key('keydown','Escape');check(document.getElementById('court7').hidden,'escape');
 log('PASS reopen, direction, weight, block, hold, release, Esc');
}


