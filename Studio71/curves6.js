// SPDX-License-Identifier: GPL-3.0-or-later
// Local Euler offsets in degrees. Slopes in degrees per source frame.
// Hermite shape and independent derivatives: Khronos glTF 2.0 Appendix C.
// Interior auto slope: Fritsch–Butland weighted harmonic mean (PCHIP).
// Pure evaluator, shared by graph, studio sampling, undo and exporters.
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const modes=['auto','flat','line','hold','linked','split'];
function rule(key,axis){
 const c=key?.c6?.[axis];
 return modes.includes(c?.m)?c:null;
}
function slope(keys,i,axis,side,ease){
 const key=keys[i], prev=keys[i-1], next=keys[i+1], other=keys[i+side];
 if(!other)return 0;
 const c=rule(key,axis);
 const mode=c?.m??(ease==='smooth'?'flat':ease==='hold'?'hold':'line');
 if(mode==='flat'||mode==='hold')return 0;
 if(mode==='linked'||mode==='split'){
  const v=side<0?c.l:c.r;
  return Number.isFinite(v)?clamp(v,-360,360):0;
 }
 const sec=(other.v[axis]-key.v[axis])/(other.f-key.f);
 if(mode==='line'||!prev||!next)return sec;
 const h=key.f-prev.f,k=next.f-key.f;
 const a=(key.v[axis]-prev.v[axis])/h, b=(next.v[axis]-key.v[axis])/k;
 return a*b<=0?0:3*(h+k)/((2*k+h)/a+(k+2*h)/b);
}
export function evalKeys6(keys,f,ease='smooth'){
 if(!keys?.length)return [0,0,0];
 if(f<=keys[0].f)return keys[0].v.slice();
 if(f>=keys.at(-1).f)return keys.at(-1).v.slice();
 let i=0,j=keys.length-1;
 while(j-i>1){let m=(i+j)>>1;if(keys[m].f<=f)i=m;else j=m}
 const a=keys[i],b=keys[j],span=b.f-a.f,t=(f-a.f)/span;
 if(t===0)return a.v.slice();
 return a.v.map((v,d)=>{
  const ca=rule(a,d),cb=rule(b,d);
  if(ca?.m==='hold'||(!ca&&ease==='hold'))return v;
  if(!ca&&!cb)return v+(b.v[d]-v)*(ease==='smooth'?t*t*(3-2*t):t);
  const left=slope(keys,i,d,1,ease),right=slope(keys,j,d,-1,ease);
  const out=v+(b.v[d]-v)*t*t*(3-2*t)+span*t*(1-t)*((1-t)*left-t*right);
  return Number.isFinite(out)?out:v;
 });
}
function setRule(k,axis,m,l=0,r=0){
 const c=Array.from({length:3},(_,d)=>rule(k,d));
 c[axis]=m==='inherit'?null:{m,l,r};
 if(c.some(Boolean))k.c6=c;else delete k.c6;
}
const fmt=x=>String(+x.toFixed(3));
const color=['#ff968b','#83dfad','#8abfff'];
const template=`
<style>
.c6{display:grid;gap:8px;min-width:0;flex:none;border-top:1px solid var(--line);padding-top:11px}
.c6 .c6bar{display:flex;align-items:center;gap:5px;min-width:0}
.c6 label{flex:1;display:grid;gap:4px;min-width:0;color:var(--lo);font-size:11px}
.c6 input,.c6 select{min-width:0;width:100%;height:29px;font-size:12px}
.c6 button{font-size:12px;padding:4px 7px;min-width:0;flex:1;border:1px solid var(--line);white-space:nowrap}
.c6 canvas{width:100%;height:178px;touch-action:none;cursor:crosshair;background:#15191e;border-radius:6px}
.c6 .c6bar strong{flex:1;font-size:13px}
.c6 small{color:var(--lo);line-height:1.45;font-size:11px}
.c6 .c6bar output{font-variant-numeric:tabular-nums;font-size:12px}
</style>
<div class="c6bar"><strong>Dönüş eğrisi</strong><output data-c="read"></output></div>
<select aria-label="Eğri kemiği" data-c="bone"></select>
<div class="c6bar"><button data-c="x">X</button><button data-c="y">Y</button><button data-c="z">Z</button><button data-c="zoom" style="flex:2">Aralık</button></div>
<canvas data-c="plot" aria-label="Yerel dönüş farkı, derece ve kare" title="Boş alana tıklayıp zamanı seç. Anahtarları veya teğet uçlarını sürükle."></canvas>
<div class="c6bar"><button data-c="prev" title="Önceki anahtar">◀</button><button data-c="add" style="flex:3">Anahtar ekle</button><button data-c="del" style="flex:1.5">Sil</button><button data-c="next" title="Sonraki anahtar">▶</button></div>
<div class="c6bar"><label>Kare<input data-c="frame" type="number" step="1" min="0"></label><label>Fark · °<input data-c="angle" type="number" step="0.1" min="-180" max="180"></label></div>
<select data-c="mode" aria-label="Etkin anahtarın teğet türü">
<option value="inherit">Klip geçişini kullan</option><option value="auto">Otomatik · taşmayı sınırla</option>
<option value="flat">Yatay teğet</option><option value="line">Doğrusal teğet</option>
<option value="hold">Sonrakine dek tut</option><option value="linked">Bağlı teğetler</option><option value="split">Bağımsız teğetler</option>
</select>
<div class="c6bar"><label>Giriş · °/kare<input data-c="left" type="number" step="0.1" min="-360" max="360"></label><label>Çıkış · °/kare<input data-c="right" type="number" step="0.1" min="-360" max="360"></label></div>
<small data-c="help"></small>
<small>Yerel düzeltme klibin üzerine eklenir. Anahtar üç ekseni birlikte taşır ve siler. Teğetler seçili eksene aittir. Projede düzenlenebilir, aktarımda harekete işlenir.</small>`;
export function initCurves(ctx){
 const p=ctx.panel;p.classList.add('c6');p.innerHTML=template;
 const ui=Object.fromEntries([...p.querySelectorAll('[data-c]')].map(e=>[e.dataset.c,e]));
 const canvas=ui.plot,g=canvas.getContext('2d');
 let axis=0,zoom=false,rig=null,drag=null,hits=[],map=null;
 function current(){
  const take=ctx.getTake(),bone=ctx.getBone(),f=Math.round(ctx.getFrame()||0);
  const list=take?.keys.get(bone?.name)||[];
  const idx=list.findIndex(k=>k.f===f);
  return {take,bone,f,list,idx,key:list[idx]};
 }
 function write(el,value){if(document.activeElement!==el)el.value=value}
 function refresh(){
  const {take,bone,f,list,idx,key}=current();
  if(rig!==take){
   rig=take;ui.bone.replaceChildren(...(take?.bones||[]).map((b,i)=>new Option(b.name,String(i))));
  }
  ui.bone.value=String(take?.bones.indexOf(bone)??-1);
  const ready=!!take&&!!bone&&ctx.canEdit();
  const ease=take?.ease;
  for(const e of p.querySelectorAll('select,input,button'))e.disabled=!ready;
  ui.bone.disabled=!take?.bones.length||!ctx.canEdit();
  ['x','y','z'].forEach((k,i)=>{ui[k].classList.toggle('selected',axis===i);ui[k].style.color=color[i]});
  ui.zoom.classList.toggle('selected',zoom);
  const v=evalKeys6(list,f,ease)[axis];
  ui.read.textContent=ready?f+' k  ·  '+fmt(v)+'°':'—';
  ui.frame.max=take?.length||0;
  write(ui.frame,f);write(ui.angle,fmt(v));
  ui.del.disabled=ui.mode.disabled=!ready||!key;
  ui.add.disabled=!ready||!!key;
  ui.prev.disabled=!ready||!list.some(k=>k.f<f);
  ui.next.disabled=!ready||!list.some(k=>k.f>f);
  ui.mode.value=rule(key,axis)?.m||'inherit';
  for(const [el,side] of [[ui.left,-1],[ui.right,1]]){
   el.disabled=!ready||!key||!list[idx+side];
   write(el,el.disabled?'':fmt(slope(list,idx,axis,side,ease)));
  }
  ui.help.textContent=!ready?'Bir karakter ve kemik seç.':!list.length?'Çizgi taban harekete göre farkı gösterir. Fark alanına bir açı girerek başla.':key?'Noktayı sürükle. Altın uçları hareket ettirerek eğimi ayarla.':'Grafiğe tıklayarak kare seç. Açıyı değiştirmek anahtar ekler.';
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h||!take)return;
  const ratio=Math.min(2,window.devicePixelRatio||1);
  if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio)}
  g.setTransform(ratio,0,0,ratio,0,0);g.clearRect(0,0,w,h);
  let [a,b]=zoom?ctx.getRange():[0,take.length];
  if(!(b>a)){a=0;b=take.length}
  const points=[];
  let peak=5;
  for(let j=0;j<=w;j++){
   const t=a+(b-a)*j/w,y=evalKeys6(list,t,ease)[axis];points.push([t,y]);peak=Math.max(peak,Math.abs(y));
  }
  for(const k of list)if(k.f>=a&&k.f<=b)peak=Math.max(peak,Math.abs(k.v[axis]));
  const max=drag?.scale??Math.ceil(peak*1.28/5)*5;
  const X=t=>12+(w-24)*(t-a)/(b-a),Y=y=>h/2-(h/2-18)*y/max;
  map={x:xp=>a+(xp-12)/(w-24)*(b-a),y:yp=>(h/2-yp)*max/(h/2-18),a,b,max};
  const line=(x,y,u,v,c)=>{g.strokeStyle=c;g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke()};
  const dot=(x,y,r,c)=>{g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()};
  g.lineWidth=1;g.font='10px Consolas';g.fillStyle='#a2afbf';g.textAlign='left';
  for(let j=-2;j<=2;j++){const y=Y(j*max/2);line(0,y,w,y,j?'#29313b':'#4d5869')}
  for(let j=0;j<5;j++){const x=X(a+j*(b-a)/4);line(x,18,x,h-18,'#2e3842')}
  g.fillText('±'+max+'°',6,12);g.fillText(a,7,h-4);g.textAlign='right';g.fillText(b,w-7,h-4);
  if(f>=a&&f<=b)line(X(f),16,X(f),h-16,'#e5b77a');
  g.strokeStyle=color[axis];g.lineWidth=2;g.beginPath();
  for(const [t,y] of points)g.lineTo(X(t),Y(y));
  g.stroke();g.lineWidth=1;hits=[];
  for(const k of list){
   if(k.f<a||k.f>b)continue;
   const x=X(k.f),y=Y(k.v[axis]);dot(x,y,k===key?5:3.5,k===key?'#fff':color[axis]);
   hits.push({x,y,k,side:0});
  }
  if(key&&f>=a&&f<=b)for(const s of [-1,1]){
   if(!list[idx+s])continue;
   const m=slope(list,idx,axis,s,ease);
   const dt=s*Math.min(Math.abs(list[idx+s].f-f)/3,(b-a)*.20,max*.65/Math.max(.0001,Math.abs(m)));
   const x=X(f+dt),y=Y(v+dt*m);
   if(x<3||x>w-3||y<3||y>h-3||Math.abs(x-X(f))<6&&Math.abs(y-Y(v))<6)continue;
   line(X(f),Y(v),x,y,'#ffc177');dot(x,y,4,'#ffc177');hits.push({x,y,k:key,side:s});
  }
 }

 function jump(f){
  const t=ctx.getTake();if(!t||!ctx.canEdit())return;
  ctx.play(false);ctx.seek(clamp(Math.round(f),0,t.length));refresh();
 }
 const value=x=>clamp(x,-180,180);
 function add(deg=null){
  const {take,bone,f,list,key}=current();
  if(!take||!bone||!ctx.canEdit()||key&&deg===null)return;
  ctx.play(false);ctx.edit();
  const v=evalKeys6(list,f,take.ease);
  if(deg!==null)v[axis]=value(deg);
  if(key)key.v=v;
  else {
   if(!list.length&&f>0)list.push({f:0,v:[0,0,0]});
   list.push({f,v});list.sort((a,b)=>a.f-b.f);take.keys.set(bone.name,list);
  }
  jump(f);
 }
 function setTangent(list,i,side,s,ease){
  const k=list[i], m=rule(k,axis)?.m, linked=m==='linked';
  s=clamp(s,-360,360);
  const l=side===-1||linked?s:slope(list,i,axis,-1,ease);
  const r=side===1||linked?s:slope(list,i,axis,1,ease);
  setRule(k,axis,linked?'linked':'split',l,r);
 }
 ui.bone.onchange=()=>{
  const b=ctx.getTake()?.bones[+ui.bone.value];
  if(b&&ctx.canEdit()){ctx.selectBone(b);refresh()}
 };
 ['x','y','z'].forEach((name,i)=>ui[name].onclick=()=>{axis=i;refresh()});
 ui.zoom.onclick=()=>{zoom=!zoom;refresh()};
 ui.add.onclick=()=>add();
 ui.del.onclick=()=>{
  const {take,bone,f,list,idx}=current();
  if(idx<0||!ctx.canEdit())return;
  ctx.play(false);ctx.edit();list.splice(idx,1);if(!list.length)take.keys.delete(bone.name);jump(f);
 };
 ui.mode.onchange=()=>{
  const {take,list,idx,key,f}=current();
  if(!key||!ctx.canEdit())return;
  const m=ui.mode.value;
  const l=slope(list,idx,axis,-1,take.ease),r=slope(list,idx,axis,1,take.ease);
  const both=list[idx-1]&&list[idx+1]?(l+r)/2:list[idx+1]?r:l;
  ctx.play(false);ctx.edit();setRule(key,axis,m,m==='linked'?both:l,m==='linked'?both:r);jump(f);
 };
 for(const [el,side] of [[ui.left,-1],[ui.right,1]]){
  el.onchange=()=>{
   const {take,list,idx,key,f}=current(),v=el.valueAsNumber;
   if(!Number.isFinite(v)||!key||!ctx.canEdit()){el.blur();refresh();return}
   ctx.play(false);ctx.edit();setTangent(list,idx,side,v,take.ease);el.blur();jump(f);
  }
 }
 ui.angle.onchange=()=>{const n=ui.angle.valueAsNumber;ui.angle.blur();if(Number.isFinite(n))add(n);else refresh()};
 ui.frame.onchange=()=>{const n=ui.frame.valueAsNumber;ui.frame.blur();if(Number.isFinite(n))jump(n);else refresh()};
 for(const [el,side] of [[ui.prev,-1],[ui.next,1]])el.onclick=()=>{
  const {list,f}=current(),dest=side>0?list.find(k=>k.f>f):list.findLast(k=>k.f<f);
  if(dest)jump(dest.f);
 };
 const pos=e=>{const r=canvas.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]};
 canvas.onpointerdown=e=>{
  const {take,bone,list}=current();
  if(!take||!bone||!map||!ctx.canEdit()||drag||e.button!==0)return;
  e.preventDefault();
  const [x,y]=pos(e);
  const hit=hits.map(h=>({...h,dist:Math.hypot(x-h.x,y-h.y)})).sort((a,b)=>a.dist-b.dist)[0];
  if(!hit||hit.dist>9){jump(map.x(x));return}
  drag={...hit,id:e.pointerId,scale:map.max,take,bone,list,axis,sx:x,sy:y,started:false};
  if(e.isTrusted)canvas.setPointerCapture(e.pointerId);
  jump(hit.k.f);
 };
 canvas.onpointermove=e=>{
  if(!drag||e.pointerId!==drag.id)return;
  const {k,list,side}=drag,idx=list.indexOf(k);
  if(idx<0||!ctx.canEdit()||drag.take!==ctx.getTake()||drag.bone!==ctx.getBone()||
     drag.take.keys.get(drag.bone.name)!==list||drag.axis!==axis){drag=null;return}
  const [x,y]=pos(e);
  if(!drag.started){
   if(Math.hypot(x-drag.sx,y-drag.sy)<2)return;
   ctx.edit();drag.started=true;
  }
  if(side){
   const delta=side*Math.max(.01,(map.x(x)-k.f)*side);
   setTangent(list,idx,side,(map.y(y)-k.v[axis])/delta,drag.take.ease);
  }else{
   const lo=Math.max(map.a,(list[idx-1]?.f??-1)+1),hi=Math.min(map.b,(list[idx+1]?.f??Infinity)-1);
   k.f=clamp(Math.round(map.x(drag.x+x-drag.sx)),lo,hi);
   k.v[axis]=value(Math.round(map.y(drag.y+y-drag.sy)*10)/10);
  }
  jump(k.f);
 };
 canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
  if(drag?.id===e.pointerId){drag=null;refresh()}
 };
 const observer=new ResizeObserver(()=>{if(canvas.clientWidth)refresh()});observer.observe(canvas);
 refresh();
 function selfTest(){
  const fixture=document.createElement('div');
  fixture.style.cssText='width:280px;position:fixed;left:-999px;top:0';
  document.body.append(fixture);
  let f=0,edits=0;
  const bone={name:'Wrist'},take={bones:[bone],keys:new Map(),length:40,ease:'smooth'};
  const probe=initCurves({panel:fixture,getBone:()=>bone,getTake:()=>take,getFrame:()=>f,getRange:()=>[0,25],canEdit:()=>true,seek:x=>{f=x},edit:()=>edits++,play:()=>{},selectBone:()=>{}});
  const get=k=>fixture.querySelector('[data-c="'+k+'"]');
  function change(k,n){get(k).value=n;get(k).dispatchEvent(new Event('change'))}
  try{
   change('frame',10);change('angle',20);change('frame',25);change('angle',5);
   change('frame',10);change('mode','split');change('left',2);change('right',-1);
   const keys=take.keys.get('Wrist'),copy=JSON.parse(JSON.stringify(keys));
   const left=evalKeys6(copy,5)[0],right=evalKeys6(copy,17.5)[0];
   if(left!==7.5||right!==10.625||edits!==5||copy[1].c6[0].l!==2)throw Error('Eğri örnekleme');
   change('mode','linked');change('right',3);
   if(keys[1].c6[0].l!==3)throw Error('Bağlı teğet');
   get('del').click();if(keys.length!==2)throw Error('Anahtar silme');
   return {hermite:true,split:[left,right],linked:true,edits};
  }finally{probe.dispose();fixture.remove()}
 }
 return {refresh,selfTest,dispose(){observer.disconnect();p.replaceChildren()}};
}

