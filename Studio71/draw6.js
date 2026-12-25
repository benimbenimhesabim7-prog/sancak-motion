// SPDX-License-Identifier: GPL-3.0-or-later
// A stroke is a correction in the camera plane. Keep the base trajectory in depth.
import * as T from 'three';
import {fullBodyPath} from './fullbody.js';
import {solve} from './handles.js';
import {pos} from './body.js';
import {replaceRotations} from './lab.js';
const V=T.Vector3;
function sampleStroke(points){
 const list=[];
 for(const p of points){
  if(!list.length||p.distanceTo(list.at(-1))>.012)list.push(p);
 }
 if(list.length<2)throw Error('Biraz daha uzun bir yol çiz.');
 const spline=new T.CatmullRomCurve3(list,false,'centripetal');
 spline.arcLengthDivisions=Math.max(200,list.length*3);
 return t=>spline.getPointAt(t).sub(list[0]);
}
function action(state,points,index,cm,soft,body){
 const {take,rig,frame,camera,range:[lo,hi]}=state;
 if(!rig)throw Error('Önce bir insan karakteri seç.');
 if(hi-lo<4)throw Error('En az beş karelik aralık seç.');
 const read=sampleStroke(points),chain=rig.sides[index].arm;
 const tracks=new Map(chain.map(b=>[b.name+'.quaternion',[]]));
 const orientation=camera.getWorldQuaternion(new T.Quaternion());
 const path=i=>{
  const t=(i-lo)/(hi-lo);
  const w=T.MathUtils.smoothstep(Math.min(t,1-t),0,.19);
  return read(soft?t*t*(3-2*t):t).multiplyScalar(.01*cm*w).applyQuaternion(orientation);
 };
 if(body){
  let peak=0;
  const result=fullBodyPath(take,rig,frame,i=>{
   if(i<=lo||i>=hi)return null;
   const delta=[new V(),new V(),new V(),new V(),new V()];
   delta[index]=path(i);peak=Math.max(peak,delta[index].length());
   return delta;
  });
  const maxError=result.errors[index],foot=Math.max(...result.errors.slice(2,4));
  if(maxError>.015)throw Error('El hedefi '+(maxError*100).toFixed(1)+' cm uzakta kaldı. Genişliği azalt.');
  return {...result,peak,maxError,at:Math.round((lo+hi)/2),msg:'En büyük fark · Bilek '+(maxError*1000).toFixed(2)+' mm · Ayak '+(foot*1000).toFixed(2)+' mm'};
 }
 let peak=0,maxError=0;
 try{
  for(let i=0;i<=take.length;i++){
   take.sample(i);
   if(i>lo&&i<hi){
    const offset=path(i);
    const old=pos(chain[2]),target=old.clone().add(offset);
    solve(chain,target);
    peak=Math.max(peak,pos(chain[2]).distanceTo(old));
    maxError=Math.max(maxError,pos(chain[2]).distanceTo(target));
   }
   for(const b of chain)tracks.get(b.name+'.quaternion').push(b.quaternion.clone());
  }
  if(peak<.0001)throw Error('Yol eklemin erişebildiği alanın dışında.');
  return {clip:replaceRotations(take,tracks),peak,maxError,at:Math.round((lo+hi)/2),
   msg:'Bilek hareketi '+(peak*100).toFixed(1)+' cm · En büyük hedef farkı '+(maxError*100).toFixed(1)+' cm'};
 }finally{take.sample(frame)}
}
export function initDraw({panel,get,commit,notify}){
 panel.innerHTML=`<p>Kamera açısına göre bileğin izleyeceği ek yolu çiz. İlk nokta başlangıçtır. Aralık sonunda el eski hareketine döner.</p>
 <div class="drow"><select aria-label="Bilek"><option value="1">Sağ bilek</option><option value="0">Sol bilek</option></select>
 <select aria-label="Ritim"><option>Yumuşak</option><option>Eşit hız</option></select></div>
 <canvas width="640" height="400" aria-label="Hareket yolu çizim alanı"></canvas>
 <div class="drow"><span>Genişlik</span><input aria-label="Genişlik" type="range" min="1" max="45" value="16"><b>16 cm</b></div>
 <div class="drow"><button>Yay</button><button>Ters yay</button><button>Temizle</button></div>
 <label><input type="checkbox" checked> Gövde ile destekle</label>
 <button class="primary">Yolu uygula</button><output></output>
 <p>Destek açıkken diğer el, ayaklar ve baş özgün yollarını izler. Kapalıyken yalnızca seçili kol değişir.</p>`;
 const canvas=panel.querySelector('canvas'),g=canvas.getContext('2d'),[hand,timing]=panel.querySelectorAll('select'),
  width=panel.querySelector('input'),[arc,flip,clear,go]=panel.querySelectorAll('button'),out=panel.querySelector('output');
 let points=[],ptr=null;
 function draw(){
  g.clearRect(0,0,640,400);g.lineWidth=1;g.strokeStyle='#2e3943';g.beginPath();
  for(let x=0;x<=640;x+=64){g.moveTo(x,0);g.lineTo(x,400)}
  for(let y=8;y<400;y+=64){g.moveTo(0,y);g.lineTo(640,y)}g.stroke();
  if(!points.length)return;
  const xy=p=>[p.x*640,-p.y*640];g.strokeStyle='#68dfce';g.lineWidth=5;g.beginPath();
  if(points.length>1&&points.some(p=>p.distanceTo(points[0])>.012)){
   const read=sampleStroke(points);for(let i=0;i<=100;i++)g.lineTo(...xy(read(i/100).add(points[0])));
  }
  g.stroke();
  for(const p of [points[0],points.at(-1)]){g.fillStyle=p===points[0]?'#ffd18b':'#84eae0';g.beginPath();g.arc(...xy(p),10,0,7);g.fill()}
 }
 function add(e){
  const r=canvas.getBoundingClientRect();
  const p=new V(T.MathUtils.clamp((e.clientX-r.left)/r.width,0,1),-T.MathUtils.clamp((e.clientY-r.top)/r.height,0,1)*.625,0);
  if(points.length<1000&&(!points.length||p.distanceTo(points.at(-1))>.012)){points.push(p);draw()}
 }
 canvas.onpointerdown=e=>{if(ptr!==null)return;ptr=e.pointerId;canvas.setPointerCapture(ptr);points=[];out.textContent='';add(e)};
 canvas.onpointermove=e=>{if(ptr===e.pointerId)add(e)};
 canvas.onlostpointercapture=()=>{ptr=null};
 function preset(sign){points=Array.from({length:26},(_,i)=>{const t=i/25;return new V(sign>0?.09+.82*t:.91-.82*t,-.29+.21*Math.sin(t*Math.PI)-.15*t,0)});draw()}
 arc.onclick=()=>preset(1);flip.onclick=()=>preset(-1);clear.onclick=()=>{points=[];draw();out.textContent=''};
 width.oninput=()=>panel.querySelector('b').textContent=width.value+' cm';
 function build(){
  const state=get();if(state.busy)throw Error('Açık işlemi tamamla.');
  return action(state,points,+hand.value,+width.value,timing.selectedIndex===0,panel.querySelector('[type=checkbox]').checked);
 }
 function demo(){const x=build();commit(x);out.textContent=x.msg;return x}
 go.onclick=()=>{try{demo()}catch(e){notify(e.message,true)}};
 preset(1);
 return {demo,selfTest(){
  const x=build();
  if(!Number.isFinite(x.maxError)||!x.clip.tracks.length)throw Error('Yol testi');
  const state=get(),c=state.rig.sides[1].arm;
  for(const frame of state.range){
   state.take.sample(frame);
   for(const bone of c){
    const track=x.clip.tracks.find(t=>t.name===bone.name+'.quaternion');
    if(new T.Quaternion().fromArray(track.values,4*frame).angleTo(bone.quaternion.clone().normalize())>.002)throw Error('Aralık dışında değişiklik');
   }
  }
  state.take.sample(state.frame);
  return {peak:x.peak,error:x.maxError};
 }};
}
