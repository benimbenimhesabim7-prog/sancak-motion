// SPDX-License-Identifier: GPL-3.0-or-later
import * as T from 'three';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import ease from '../Eklentiler3/bezier-easing/src/index.js';
import {pos,read} from './body.js';
const $=id=>document.getElementById(id), {clamp}=T.MathUtils;
const blue='#88bfff',amber='#ffb674',green='#65efce',warning='#ff8466';
function canvas(el){
 const w=el.clientWidth,h=el.clientHeight,dpr=Math.min(2,devicePixelRatio);
 if(!w||!h)return {};
 if(el.width!==Math.round(w*dpr)||el.height!==Math.round(h*dpr)){el.width=w*dpr;el.height=h*dpr}
 const g=el.getContext('2d');
 g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,w,h);
 return {g,w,h};
}
function line(g,points,color,width=1,fill=null){
 if(!points.length)return;
 g.beginPath();g.moveTo(...points[0]);for(let i=1;i<points.length;i++)g.lineTo(...points[i]);
 if(fill){g.closePath();g.fillStyle=fill;g.fill()}
 g.strokeStyle=color;g.lineWidth=width;g.stroke();
}
function disc(g,[x,y],r,fill,border='#12212d',width=1.2){
 g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=fill;g.fill();g.strokeStyle=border;g.lineWidth=width;g.stroke();
}
function map(state){
 const {g,w,h}=canvas($('topview'));if(!g)return;
 const {c,poly,margin,feet}=state;
 const color=margin==null?blue:margin<0?warning:green;
 $('bState').textContent=margin==null?'Yerde temas yok':margin<0?'Destek dışında':'Destek içinde';
 $('bMargin').textContent=margin==null?'Havada':Math.abs(margin*100).toFixed(1).replace('.',',')+' cm';
 $('bMargin').style.color=color;
 $('leftBoot').classList.toggle('on',feet[0].hit);$('rightBoot').classList.toggle('on',feet[1].hit);
 const all=[[c.x,c.z],...feet.map(f=>[f.foot.x,f.foot.z]),...(poly||[])];
 const [x,z]=[0,1].map(i=>all.map(p=>p[i]));
 const bounds=v=>[Math.min(...v),Math.max(...v)];
 const [l,r]=bounds(x),[a,b]=bounds(z);
 const s=Math.min((w-28)/Math.max(.43,r-l),(h-24)/Math.max(.25,b-a));
 const to=([x,z])=>[w/2+(x-(l+r)/2)*s,h/2+(z-(a+b)/2)*s];
 for(let i=-10;i<=10;i++){
  line(g,[[w*.5+i*14,4],[w*.5+i*14,h-4]],'#71869824');
  line(g,[[4,h*.5+i*14],[w-4,h*.5+i*14]],'#71869824');
 }
 if(poly)line(g,poly.map(to),green+'ba',1,green+'16');
 feet.forEach(({corners,foot,hit},i)=>{
  if(!hit){disc(g,to([foot.x,foot.z]),3,'#29323c','#8193a3');return}
  const col=i?amber:blue;
  line(g,[0,1,3,2].map(j=>to(corners[j])),col,1,col+'6a');
 });
 disc(g,to([c.x,c.z]),4.5,color,'#0d1822',1.8);
}
export class Guides{
 constructor(view){
  this.view=view;
  this.ghosts=new T.Group();view.scene.add(this.ghosts);
  this.materials=[0x5896ff,0xff9a4b].map(color=>new T.MeshBasicMaterial({
   color,transparent:true,opacity:.225,depthWrite:false,side:T.FrontSide,toneMapped:false,fog:false
  }));
 }
 invalidate(){
  this.dirty=true;this.shadowKey=null;
 }
 release(){
  this.ghosts.traverse(o=>{if(o.isSkinnedMesh)o.skeleton.dispose()});
  this.ghosts.clear();this.shadowKey=null;this.view.dirty=true;
 }
 shadow(take,f,offset,draft){
  const key=[Math.round(f),offset].join(':');
  if(this.shadowKey===key){this.ghosts.visible=true;return}
  this.release();this.ghosts.visible=true;
  try{
   for(const i of [0,1]){
    const t=Math.round(f)+(i?offset:-offset);
    if(t<0||t>take.length)continue;
    take.sample(t);
    const copy=clone(take.root);
    copy.traverse(o=>{
     if(o.isMesh){o.castShadow=o.receiveShadow=false;o.material=this.materials[i];o.frustumCulled=false;o.renderOrder=2+i}
     if(o.isLight||o.isCamera||o.isLine)o.visible=false;
    });
    this.ghosts.add(copy);
   }
   this.ghosts.matrixAutoUpdate=false;this.ghosts.matrix.copy(take.root.parent.matrixWorld);this.ghosts.matrixWorldNeedsUpdate=true;
   this.shadowKey=key;
  }finally{take.sample(f,draft)}
 }
 draw(rig,analysis,t,selected){
  const {camera}=this.view;
  const {g,w,h}=canvas($('plane3'));if(!g)return;
  const xy=p=>{const n=p.clone().project(camera);return [(n.x+1)*w/2,(1-n.y)*h/2]};
  const world=([x,z])=>xy(new T.Vector3(x,.009,z));
  const s=read(rig,$('stance').value);
  map(s);
  if($('trace3').classList.contains('selected')&&analysis){
   const range=analysis.centers.slice(Math.max(0,Math.round(t)-18),Math.round(t)+19).map(xy);
   line(g,range,amber,1.7);for(let i=0;i<range.length;i+=3)disc(g,range[i],2,amber);
  }
  const path=analysis?.trails[selected];
  const visible=!!path&&$('path3').classList.contains('selected');
  $('knots').hidden=!visible;
  if(visible){
   const anchor=Math.round(t),lo=Math.max(0,anchor-18),hi=Math.min(path.length-1,anchor+18);
   line(g,path.slice(lo,anchor+1).map(xy),blue,1.65);
   line(g,path.slice(anchor,hi+1).map(xy),amber,1.65);
   for(const [index,bt] of [...$('knots').children].entries()){
    const frame=anchor+(index<6?index-6:index-5)*3;
    bt.hidden=frame<lo||frame>hi;
    if(!bt.hidden){
     const [x,y]=xy(path[frame]);
     bt.style.left=x+'px';bt.style.top=y+'px';
     bt.classList.toggle('future',frame>anchor);
     bt.title=frame+'. kare';bt.dataset.frame=frame;
    }
   }
  }
  if($('support3').classList.contains('selected')){
   if(s.poly)line(g,s.poly.map(world),'#5ae9ccce',1.5,'#50f4ce32');
   for(const [i,{corners,hit}] of s.feet.entries()){
    const color=i?amber:blue;
    if(hit)line(g,[0,1,3,2].map(j=>world(corners[j])),color,1.45,color+'50');
   }
   const foot=world([s.c.x,s.c.z]),upper=xy(s.c),col=s.margin==null?blue:s.margin<0?warning:green;
   g.setLineDash([4,4]);line(g,[upper,foot],col,1.5);g.setLineDash([]);
   disc(g,foot,6,col+'44',col,1.5);disc(g,foot,2.3,col,col);
   disc(g,upper,4.5,col,'#14232a');disc(g,upper,7.5,'transparent',col);
  }
  for(const [i,dot] of rig.dots.entries()){
   const bt=$('points').children[i];if(!bt)continue;
   const p=pos(dot.b),[x,y]=xy(p);
   bt.hidden=Math.abs(p.project(camera).z)>1;
   bt.style.left=x+'px';bt.style.top=y+'px';
   bt.classList.toggle('active',i===selected);
   if(i===selected&&!$('points').hidden){
    const label=dot.name;
    g.font='600 11px Segoe UI';
    const w0=g.measureText(label).width+15,mx=clamp(x+19,3,w-w0-5),my=clamp(y-26,5,h-26);
    line(g,[[x+6,y-4],[mx,my+13]],'#c7e3edb0');
    g.fillStyle='#14222ee3';g.beginPath();g.roundRect(mx,my,w0,21,4);g.fill();
    g.fillStyle='#e3f8fa';g.fillText(label,mx+7,my+14);
   }
  }
 }
}
export class Timing{
 constructor(){
  this.el=$('timing');this.reset();
  $('preset').onchange=()=>this.reset();
  new ResizeObserver(()=>this.draw()).observe(this.el);
  this.el.onpointerdown=e=>{
   const raw=this.coords(e);
   const d=i=>Math.hypot(raw[0]-this.c[i],raw[1]-this.c[i+1]);
   this.drag=d(0)<d(2)?0:2;this.el.setPointerCapture(e.pointerId);this.move(e);
  };
  this.el.onpointermove=e=>this.move(e);
  this.el.onlostpointercapture=this.el.onpointercancel=()=>this.drag=null;
 }
 reset(){this.c=$('preset').value.split(',').map(Number);this.draw()}
 coords(e){
  const {left,top,width,height}=this.el.getBoundingClientRect();
  return [clamp((e.clientX-left-13)/(width-26),0,1),clamp(1-(e.clientY-top-12)/(height-24),0,1)];
 }
 move(e){
  if(this.drag==null)return;
  const [x,y]=this.coords(e),i=this.drag;
  this.c[i]=x;this.c[i+1]=i===0?Math.min(y,this.c[3]):Math.max(y,this.c[1]);
  $('preset').value='';this.draw();
 }
 draw(){
  const {g,w,h}=canvas(this.el);if(!g)return;
  const coord=(x,y)=>[13+x*(w-26),h-12-y*(h-24)];
  g.fillStyle='#171e26';g.fillRect(0,0,w,h);
  for(let i=0;i<=8;i++){
   line(g,[coord(i/8,0),coord(i/8,1)],'#303c49');line(g,[coord(0,i/8),coord(1,i/8)],'#303c49');
  }
  const fn=ease(...this.c);
  line(g,[coord(0,0),coord(1,1)],'#58646e');
  line(g,Array.from({length:121},(_,i)=>coord(i/120,fn(i/120))),green,2);
  for(const n of [0,1]){
   const target=coord(...this.c.slice(n*2)),color=n?amber:blue;
   line(g,[coord(n,n),target],color,1.35);disc(g,target,5.7,color,'#161f29',2);
  }
 }
}
