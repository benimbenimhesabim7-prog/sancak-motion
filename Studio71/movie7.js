import {samples as oldSamples,Fight as OldFight,readPlayer as readOld,getForms as oldForms} from '../Studio7/fight.js';
import {partner as oldPartner} from '../Studio7/duel7.js';
import {Court as OldCourt} from '../Studio7/court.js';
// Offscreen 30 Hz replay of the same Three scene and contact solver as the live court.
export async function movie({scene,fight,send,log,cv,cue}){
 const W=1920,H=1080;
 const original=await readOld(),legacy=await oldForms(),oldActor=oldSamples(original,legacy);
 oldActor.pair=oldPartner(original,legacy,oldSamples);
 const oldCanvas=document.createElement('canvas');
 const oldScene=new OldCourt(oldCanvas,oldActor);
 const oldFight=new OldFight(oldActor,(event,state,t)=>{
  if(['Blok','İsabet','Savuşturma'].includes(event))oldScene.impact(state,t);
 });
 const list=[
  ['right','parry',1,0,1,1.03],['left','parry',1,1,1,1.02],['thrust','parry',1,0,1,1.03],
  ['right','normal','pad',1,1,1.06],['left','normal','steel',0,1,1.06],
  ['up','parry',1,1,1,1.09],['thrust','quick','pad',1,1,.93],
  ['right','normal','pad',1,.5,.87],['left','normal','steel',0,.5,.87],
  ['up','parry',1,1,.5,.92],['thrust','quick','pad',0,.5,.80]
 ];
 const note={right:'Ön ayak vuruştan önce yere basıyor',left:'Bloktan sonra bilek ve gövde sırayla toparlanıyor',
  up:'Dizler ve gövde darbeyle birlikte esniyor',thrust:'Kılıç ucu geri çekilirken hedef çizgisinde kalıyor'};
 const shots=list.map(([d,a,b,view,speed,zoom],i)=>{
  const cmd=cue([d,a,b===1?null:b]),id=cmd.mode==='parry'?d+'_parry':d+'_'+a+(b==='steel'?'_stop':'_cut');
  const m=fight.actor.motions.get(id);
  return {cmd,view,speed,zoom,frames:Math.round((m.kind==='parry'?100:m.frames)/(speed*2)),hold:i===0?12:0,tail:i===list.length-1?12:0};
 });
 const frames=shots.reduce((t,s)=>t+s.frames+s.hold+s.tail,0);
 const dest=document.createElement('canvas');dest.width=W;dest.height=H;
 const c=dest.getContext('2d',{alpha:false});
 scene.size(W,H);
 const shade=c.createLinearGradient(0,0,0,H);
 for(const [x,a] of [[0,.64],[.15,0],[.74,0],[1,.82]])shade.addColorStop(x,'rgba(5,12,20,'+a+')');
 function label(str,x,y,size,col='#fff',font=600,align='left'){
  c.textAlign=align;c.fillStyle=col;c.font=font+' '+size+'px "Segoe UI"';c.fillText(str,x,y);
 }
 let n=0;
 const events=[];
 await send('videoBegin',String(frames),'Meydan');
 try{
  for(const [index,shot] of shots.entries()){
   const {cmd,view,speed,zoom}=shot;
   scene.view=view;scene.zoom=zoom;
   fight.reset();fight.request(cmd);scene.padZ=fight.base.z;scene.burst=null;
   const m=fight.m;
   const split=speed<1;
   if(split){
    scene.size(W/2,H);oldScene.size(W/2,H);
    oldScene.view=view;oldScene.zoom=zoom;
    oldFight.reset();oldFight.request(cmd);oldScene.padZ=oldFight.base.z;oldScene.burst=null;
   }
   const base=(n+shot.hold)/30;
   if(!m.tempo)events.push(['swing',base+(m.hold-8)/(speed*60),speed===1?1:.68]);
   if(m.tempo)events.push(['swing',base+(m.active[0]-6)/(speed*60),speed===1?1:.68]);
   for(let j=-shot.hold;j<shot.frames+shot.tail;j++){
    if(j>0)fight.advance(speed/30);
    scene.draw(fight,speed/30,split?0:(j/shot.frames-.5)*.08);
    if(split){
     if(j>0)oldFight.advance(speed/30);
     oldScene.draw(oldFight,speed/30,0);
     c.drawImage(oldCanvas,0,0);c.drawImage(cv,W/2,0);
     c.fillStyle='#1a2734';c.fillRect(W/2-2,0,4,H);
    }else c.drawImage(cv,0,0);
    c.fillStyle=shade;c.fillRect(0,0,W,H);
    c.shadowColor='#0d1822c2';c.shadowBlur=6;c.shadowOffsetY=2;
    if(split){
     label('V7      /      ÖNCE',52,68,30,'#fde0ad',700);
     label('V7.1      /      YENİ',W/2+52,68,30,'#9af7dd',700);
     label('0,5×    AĞIR ÇEKİM',W-52,68,24,'#fff',600,'right');
     label(m.title,53,1007,34,'#ffffff',600);
     label(note[cmd.dir],W/2+52,1007,29,'#ffffff',600);
    }else{
     label('SANCAK   /   MOTION  7.1',68,69,26,'#92f1dd',700);
     label('ÇİFT EL TALİMİ',68,104,19,'#eae8df');
     label('1×    NORMAL HIZ',W-68,71,23,'#fff',600,'right');
     label(m.title,68,977,43);
     label(fight.phase,W-68,978,30,'#e2ebe9',500,'right');
    }
    c.shadowColor='transparent';c.shadowBlur=0;c.shadowOffsetY=0;
    c.fillStyle='#ffffff33';c.fillRect(53,1035,W-106,3);c.fillStyle='#83e2cb';c.fillRect(53,1035,(W-106)*fight.frame/m.frames,3);
    await send('videoFrame',dest.toDataURL('image/jpeg',.94).split(',')[1]);n++;
   }
   const expected=cmd.mode==='parry'?'Savuşturma':cmd.target==='steel'?'Blok':cmd.target==='far'?'Iska':'İsabet';
   if(expected!==fight.last)throw Error(m.id+' '+fight.last);
   if(fight.last!=='Iska')events.push([fight.last==='İsabet'?'leather':'ring',base+fight.contact/(speed*60),speed===1?1:.74]);
   log('Shot '+(index+1)+' '+m.id+' '+fight.last+' frames='+n);
  }
  log('MIX7 '+JSON.stringify({frames,events}));
  const result=await send('videoEnd');log('Movie '+result.name);
 }catch(e){await send('videoCancel');throw e}
}

