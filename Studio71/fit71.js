import {bladeGap} from './duel7.js';
export function fit({actor,fight,log}){
 const pair=actor.pair;
 for (const dir of ['right','left','up','thrust']){
  fight.reset();fight.request({mode:'parry',dir,target:'pad'});
  let dx=0,dz=0;
  for(let pass=0;pass<6;pass++){
   let best=null,moment=null;
   for(let i=0;i<=400;i++){
    pair.pose(actor,fight.m,i/4);
    pair.pivot.position.x+=dx;pair.pivot.position.z+=dz;pair.pivot.updateMatrixWorld(true);
    const sample=bladeGap(actor,pair.second);
    if(!best||best.separation>sample.separation){best=sample;moment=i/4}
   }
   let {x,z}=best.normal,ratio=(.00155-best.separation)/(x*x+z*z);
   log('FIT '+[dir,pass,moment,best.separation.toFixed(6),dx.toFixed(6),dz.toFixed(6),x.toFixed(3),z.toFixed(3),...best.span.map(n=>n.toFixed(2))].join(' '));
   dx+=x*ratio;dz+=z*ratio;
   if(Math.abs(ratio)<.000005)break;
  }
 }
}
