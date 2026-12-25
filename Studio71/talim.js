import {GuardTest} from './guard-test.js';
import {partner} from './duel7.js';
import * as T from 'three';
import {Fight,readPlayer,samples,way,weight} from './fight.js';
import {Court} from './court.js';
const $=id=>document.getElementById(id);
const keyDirs={ArrowLeft:'left',ArrowRight:'right',ArrowDown:'thrust',ArrowUp:'up',KeyA:'left',KeyD:'right',KeyS:'thrust',KeyW:'up'};
const actions={Space:'attack',KeyG:'guard',KeyF:'parry'};
const reel=[
 ['right','normal','pad'],['left','quick','pad'],['up','heavy','steel'],['thrust','normal','pad'],
 ['right','guard'],['left','parry'],['up','parry'],['thrust','parry'],['right','quick','steel'],['left','normal','pad']
];
function cue([dir,tempo,target]){
 return {dir,tempo:target?tempo:'normal',target:target||'pad',mode:target?'attack':tempo};
}
export function initCourt({moves,send,log,notify,test,edit}){
 let choice={dir:'right',tempo:'normal',target:'pad'},scene,fight,actor,previous,raf=0;
 let trial=null,slow=false,sound=true,demo=null,guardHeld=false,openPromise;
 const dlg=$('court7'),cv=$('c7canvas'),screen=$('c7screen');
 const clips={},pins=new Map();
 let audio;
 function unlock(){
  if(test||!sound)return;
  if(!audio){
   audio=new AudioContext();
   for(const file of ['swing','leather','ring'])fetch('../Outputs/V71/'+file+'.wav')
    .then(r=>r.arrayBuffer()).then(d=>audio.decodeAudioData(d)).then(a=>clips[file]=a).catch(e=>log(e.message));
  }
  audio.resume().catch(()=>{});
 }
 function event(kind,state,t){
  if(['Blok','Savuşturma','İsabet'].includes(kind))scene.impact(state,t);
  if(!sound||!audio||kind==='begin'||kind==='Iska')return;
  const buffer=clips[kind==='swing'?'swing':kind==='İsabet'?'leather':'ring'];
  if(buffer){
   const node=audio.createBufferSource();node.buffer=buffer;
   node.playbackRate.value=(slow?.76:1)*(state.m.tempo==='heavy'?.89:1);
   node.connect(audio.destination);node.start();
  }
 }
 const dirButtons=[...dlg.querySelectorAll('[data-dir],[data-tempo],[data-target]')];
 function buttons(){
  $('c7signal').hidden=!trial;
  $('c7trial').classList.toggle('on',!!trial);
  $('c7trial').textContent=trial?'Sınavdan çık':'Gard sınavı  ·  4 tur';
  for(const b of dlg.querySelectorAll('[data-tempo],[data-target],#c7cut,#c7guard,#c7parry,#c7edit'))b.disabled=!!trial;

  for(const b of dirButtons){const k=Object.keys(b.dataset)[0];b.setAttribute('aria-pressed',b.dataset[k]===choice[k])}
  $('c7demo').textContent=demo?'Gösteriyi durdur':'Gösteriyi oynat';
  $('c7demo').classList.toggle('on',!!demo);
 }
 function choose(info){
  if(trial){if(info.dir)trial.choose(info.dir);return}
  if(demo)stopDemo();
  Object.assign(choice,info);buttons();
  if(info.dir&&guardHeld)command('guard',true);
  else if(info.dir&&fight.held&&fight.m.tempo)command('attack',true);
  if(!fight.active){
   const id=choice.dir+'_'+choice.tempo+(choice.target==='steel'?'_stop':'_cut');
   const reach=actor.motions.get(id).target;
   fight.last='';fight.frame=0;fight.contact=null;
   fight.base.set(0,1.32,reach+(choice.target==='far'?.72:0));fight.target=choice.target;
  }
 }
 for(const b of dirButtons)b.onclick=()=>choose({...b.dataset});
 function command(mode,held){
  if(trial)return;
  unlock();
  if(demo)stopDemo();
  if(mode==='guard')guardHeld=held;
  fight.request({...choice,mode,held:mode==='parry'?false:held});
 }
 function release(mode){
  if(mode==='guard')guardHeld=false;
  fight?.release(mode);
 }
 function stopDemo(){
  trial=null;demo=null;guardHeld=false;fight.reset();scene.burst=null;buttons();
 }
 $('c7trial').onclick=()=>{
  unlock();
  if(trial){stopDemo();choose({});return}
  stopDemo();trial=new GuardTest(fight);buttons();hud();
 };
 function nextDemo(){
  if(demo.i===reel.length){demo=null;buttons();return}
  const cmd=cue(reel[demo.i++]);
  Object.assign(choice,{dir:cmd.dir,tempo:cmd.tempo,target:cmd.target});
  buttons();fight.request(cmd);
 }
 $('c7demo').onclick=()=>{
  unlock();
  if(demo){stopDemo();choose({});return}
  stopDemo();demo={i:0};nextDemo();
 };
 function key(e){
  if(dlg.hidden)return;
  e.stopImmediatePropagation();
  if(e.type==='keydown'&&e.key==='Escape'){close();return}
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  const code=e.code;
  if(!keyDirs[code]&&!actions[code]&&!['Digit1','Digit2','Digit3'].includes(code))return;
  e.preventDefault();
  if(e.repeat)return;
  if(e.type==='keyup'){if(actions[code])release(actions[code]);return}
  if(keyDirs[code])choose({dir:keyDirs[code]});
  if(actions[code])command(actions[code],true);
  if(code.startsWith('Digit'))choose({tempo:['quick','normal','heavy'][Number(code.at(-1))-1]});
 }
 for(const event of ['keydown','keyup'])window.addEventListener(event,key,true);
 for(const [node,id] of [[cv,null],[$('c7cut'),'attack'],[$('c7guard'),'guard'],[$('c7parry'),'parry']]){
  node.oncontextmenu=e=>e.preventDefault();
  node.onpointerdown=e=>{
   if(e.button!==0&&e.button!==2)return;
   const mode=id||(e.button===2?'guard':'attack');
   node.setPointerCapture(e.pointerId);pins.set(e.pointerId,mode);
   command(mode,true);e.preventDefault();
  };
  node.onpointerup=node.onpointercancel=node.onlostpointercapture=e=>{
   const mode=pins.get(e.pointerId);if(mode){release(mode);pins.delete(e.pointerId)}
  };
  if(id)node.onclick=e=>{if(e.detail===0)command(id,false)};
 }
 window.addEventListener('blur',()=>{if(!dlg.hidden){release('guard');release('attack');pins.clear()}});
 cv.onwheel=e=>{e.preventDefault();scene.zoom=T.MathUtils.clamp(scene.zoom+Math.sign(e.deltaY)*.08,.66,1.42)};
 $('c7view').onclick=()=>{scene.view=(scene.view+1)%4;$('c7view').textContent='Kamera '+(scene.view+1)};
 $('c7slow').onclick=()=>{$('c7slow').classList.toggle('on',slow=!slow)};
 $('c7sound').onclick=()=>{sound=!sound;unlock();$('c7sound').textContent=sound?'Ses açık':'Ses kapalı'};
 $('c7back').onclick=()=>close();
 $('c7edit').onclick=async()=>{
  const id=fight.m.id;
  if(await edit(id))close();
 };
 function hud(){
  const m=fight.m;
  if(trial){
   $('c7signal').textContent=trial.text;
   $('c7signal').classList.toggle('fail',['wrong','late'].includes(trial.decision)&&!trial.done);
  }
  $('c7n').textContent=fight.hits;$('c7s').textContent=fight.streak;$('c7b').textContent=fight.blocks;
  $('c7cue').textContent=(demo?'Gösteri  /  ':'')+fight.phase;
  $('c7motion').textContent=fight.active||fight.last?m.title:way[choice.dir]+' · '+weight[choice.tempo];
  const queued=fight.next?'   /   Sırada '+way[fight.next.dir].toLowerCase():'';
  $('c7out').textContent=(fight.last||(fight.held&&fight.frame===m.hold&&m.tempo?'Yük %'+Math.round(fight.charge*100):
    fight.active?(fight.frame/60).toFixed(2).replace('.',',')+' sn':'Hazır'))+queued;
  if(trial){
   $('c7cue').textContent='Gard sınavı   /   '+(trial.index+1)+' / 4';
   $('c7motion').textContent=trial.done?'Talim bitti':way[trial.dir]+' gard';
   $('c7out').textContent=trial.done?'Serbest talime dönmek için sınavdan çık':trial.decision?trial.text:'Ok tuşuyla yön seç   ·   '+Math.max(0,1.05-trial.elapsed).toFixed(2)+' sn';
  }
  $('c7time').style.width=100*(trial&&!trial.decision?1-trial.elapsed/1.05:fight.frame/m.frames)+'%';
  $('c7win').style.left=(m.active?100*m.active[0]/m.frames:0)+'%';
  $('c7win').style.width=(m.active?100*(m.active[1]-m.active[0])/m.frames:0)+'%';
 }
 function resize(){
  if(scene&&!dlg.hidden){
   const s=Math.min(1.4,devicePixelRatio,1920/Math.max(1,screen.clientWidth));
   scene.size(Math.max(1,Math.round(screen.clientWidth*s)),Math.max(1,Math.round(screen.clientHeight*s)));
  }
 }
 new ResizeObserver(()=>{if(!test)resize()}).observe(screen);
 function loop(now){
  if(dlg.hidden)return;
  const dt=Math.max(0,Math.min(.16,(now-previous)/1000))*(slow?.5:1);previous=now;
  if(demo&&!fight.active)nextDemo();
  if(trial)trial.advance(dt);else fight.advance(dt);scene.draw(fight,dt,0,!!trial);hud();
  raf=requestAnimationFrame(loop);
 }
 function close(){
  if(!fight)return;
  dlg.hidden=true;cancelAnimationFrame(raf);stopDemo();pins.clear();
  $('openCourt').focus();
 }
 async function open(){
  try{
   if(!scene){
    openPromise??=readPlayer().then(data=>{
     actor=samples(data,moves);actor.pair=partner(data,moves,samples);scene=new Court(cv,actor);fight=new Fight(actor,event);
    });
    await openPromise;
   }
   dlg.hidden=false;dlg.focus();$('c7cut').focus();resize();buttons();
   choose({});scene.padZ=fight.base.z;scene.draw(fight,0);hud();
   previous=performance.now();cancelAnimationFrame(raf);if(!test)raf=requestAnimationFrame(loop);
  }catch(e){log(e.stack);dlg.hidden=true;openPromise=null;if(test)throw e;notify('Talim açılamadı. '+e.message,true)}
 }
 async function run(){
  await open();
  const tools={actor,moves,scene,fight,hud,send,log,cv,edit,choice,choose,command,release,close,open,cue};
  if(test==='qa7103')return (await import('./fit71.js')).fit(tools);
  if(test==='qa7102')return (await import('./movie7.js')).movie(tools);
  return (await import('./verify7.js')).verify(tools);
 }
 return {open,test:run};
}


