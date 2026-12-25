// SPDX-License-Identifier: GPL-3.0-or-later
// World-space weighted differential IK. Original implementation for Sancak.
// Five goals share one solve. A bounded pole-preserving two-bone pass removes
// residual errors at the extremities, with the ground taking priority.
import * as T from 'three';
import {solve} from './handles.js';
import {replaceRotations} from './lab.js';
const V=T.Vector3, Q=T.Quaternion, XYZ=[new V(1,0,0),new V(0,1,0),new V(0,0,1)];
const p=b=>new V().setFromMatrixPosition(b.matrixWorld), rot=b=>b.getWorldQuaternion(new Q());
const limbs=r=>[...r.sides.map(s=>s.arm),...r.sides.map(s=>s.leg)];
const tips=r=>[...limbs(r).map(c=>c[2]),r.head];
const controls=r=>[...new Set([r.hip,...r.spine,r.neck,r.head,...r.sides.flatMap(s=>[s.shoulder,...s.arm,...s.leg])].filter(Boolean))];
const names=['Sol el','Sağ el','Sol ayak','Sağ ayak','Baş'];
const mm=d=>(1000*d).toLocaleString('tr-TR',{maximumFractionDigits:1})+' mm';
function localDelta(b,v){
 const inv=b.parent.matrixWorld.clone().invert();
 b.position.add(v.clone().applyMatrix4(inv).sub(new V().applyMatrix4(inv)));
 b.updateWorldMatrix(false,true);
}
// Invert in task space, not joint space. Positive damping keeps the system
// solvable with straight limbs, coincident goals or unreachable targets.
function dual(columns,error){
 const n=error.length,L=Array.from({length:n},()=>new Float64Array(n)),u=error.slice();
 for(let i=0;i<n;i++)for(let j=0;j<=i;j++){
  let x=i===j?.0004:0;
  for(const c of columns)x+=c.row[i]*c.row[j];
  for(let k=0;k<j;k++)x-=L[i][k]*L[j][k];
  L[i][j]=i===j?Math.sqrt(x):x/L[j][j];
 }
 for(let i=0;i<n;i++){
  for(let j=0;j<i;j++)u[i]-=L[i][j]*u[j];
  u[i]/=L[i][i];
 }
 for(let i=n-1;i>=0;i--){
  for(let j=i+1;j<n;j++)u[i]-=L[j][i]*u[j];
  u[i]/=L[i][i];
 }
 for(const c of columns){
  let amount=0;for(let j=0;j<n;j++)amount+=u[j]*c.row[j];
  c.out.addScaledVector(c.axis,amount*c.scale);
 }
}
function ancestor(b,t){for(let a=t.parent;a;a=a.parent)if(a===b)return true;return false}
function fixLength(r,chains,goals){
 // Nearest feasible pelvis for the two planted or intentionally moved feet.
 for(let k=0;k<8;k++){
  let excess=0;
  for(const i of [2,3]){
   const [a,b,c]=chains[i],x=p(a),y=p(b),z=p(c),d=goals[i].clone().sub(x);
   const gap=d.length()-x.distanceTo(y)-y.distanceTo(z)+.00001;
   if(gap>1e-6){localDelta(r.hip,d.setLength(gap));excess=Math.max(gap,excess)}
  }
  if(!excess)break;
 }
}
export function solveBody(r,offsets){
 const chains=limbs(r),ends=tips(r),start=ends.map(p),orient=ends.map(rot);
 const targets=start.map((v,i)=>v.clone().add(offsets[i]));
 const weights=[1,1,2.4,2.4,.72];
 const joints=controls(r).filter(b=>!ends.includes(b)).map(b=>{
  const hinge=chains.find(c=>c[1]===b),base=chains.some(c=>c[0]===b);
  const scale=hinge?.95:base?.8:b===r.hip?.18:b===r.neck?.29:.23;
  const limit=(hinge?60:base?45:b===r.hip?14:b===r.neck?18:12)*Math.PI/180;
  return {b,scale,limit,hinge,initial:b.quaternion.clone(),active:ends.map(t=>ancestor(b,t))};
 });
 const hip0=p(r.hip),move=new V();
 let iterations=0;
 for(;iterations<14;iterations++){
  const pts=ends.map(p),e=new Float64Array(15),cols=[];
  let worst=0;
  targets.forEach((t,i)=>{
   const d=t.clone().sub(pts[i]);worst=Math.max(worst,d.length());
   d.clampLength(0,.085).multiplyScalar(weights[i]).toArray(e,i*3);
  });
  if(worst<.00015)break;
  function column(axis,scale,out,joint,origin){
   const row=new Float64Array(15);
   pts.forEach((point,i)=>{
    if(joint&&!joint.active[i])return;
    const v=joint?axis.clone().cross(point.clone().sub(origin)):axis.clone();
    v.multiplyScalar(scale*weights[i]).toArray(row,i*3);
   });
   cols.push({axis,scale,row,out});
  }
  move.set(0,0,0);
  for(const a of XYZ)column(a,.092,move);
  for(const j of joints){
   j.out=new V();const o=p(j.b);j.parent=rot(j.b.parent);
   if(j.hinge){
    const [a,,c]=j.hinge,axis=o.clone().sub(p(a)).cross(p(c).sub(o));
    if(axis.lengthSq()>1e-12)column(axis.normalize(),j.scale,j.out,j,o);
   }else for(const a of XYZ)column(a,j.scale,j.out,j,o);
  }
  dual(cols,e);
  const next=p(r.hip).add(move.clampLength(0,.028)).sub(hip0).clampLength(0,.15).add(hip0);
  localDelta(r.hip,next.sub(p(r.hip)));
  for(const {b,parent,out,initial,limit}of joints){
   const angle=Math.min(.095,out.length());if(angle<1e-9)continue;
   const axis=out.normalize().applyQuaternion(parent.invert());
   b.quaternion.premultiply(new Q().setFromAxisAngle(axis,angle)).normalize();
   const diff=initial.angleTo(b.quaternion);
   if(diff>limit)b.quaternion.slerp(initial,1-limit/diff);
  }
  r.hip.updateWorldMatrix(true,true);
 }
 fixLength(r,chains,targets);
 for(const i of [2,3,0,1])solve(chains[i],targets[i]);
 for(const [i,b]of ends.entries()){
  b.quaternion.copy(rot(b.parent).invert().multiply(orient[i]).normalize());
  b.updateWorldMatrix(false,true);
 }
 const errors=ends.map((b,i)=>p(b).distanceTo(targets[i]));
 if(!errors.every(Number.isFinite))throw Error('Çözüm sayısal sınırı aştı.');
 return {errors,iterations,hip:p(r.hip).distanceTo(hip0)};
}
export function fullBodyClip(take,rig,at,width,offsets){
 if(!rig)throw Error('Baş, omurga ve dört uzvu tanınan bir karakter seç.');
 if(!Number.isInteger(at)||at<0||at>take.length||!Number.isInteger(width)||width<1)throw Error('Kare aralığı geçersiz.');
 if(offsets.length!==5||offsets.some(v=>!v.toArray().every(Number.isFinite)||v.length()>.45))throw Error('Her hedefin uzaklığı en çok 45 cm olabilir.');
 if(!offsets.some(v=>v.length()>.0001))throw Error('En az bir hedef gir.');
 return fullBodyPath(take,rig,at,i=>{
  const t=T.MathUtils.smoothstep(1-Math.abs(i-at)/width,0,1);
  return t>0?offsets.map(v=>v.clone().multiplyScalar(t)):null;
 });
}
export function fullBodyPath(take,rig,at,sample){
 const bones=controls(rig),changes=new Map(bones.map(b=>[b.name+'.quaternion',[]])),times=[],roots=[],errors=[0,0,0,0,0];
 let hip=0;
 try{
  for(let i=0;i<=take.length;i++){
   take.sample(i);
   const delta=sample(i);
   if(delta){
    const result=solveBody(rig,delta);
    hip=Math.max(hip,result.hip);
    result.errors.forEach((d,j)=>errors[j]=Math.max(errors[j],d));
   }
   for(const b of bones)changes.get(b.name+'.quaternion').push(b.quaternion.clone());
   roots.push(...rig.hip.position.toArray());times.push(i/30);
  }
  const clip=replaceRotations(take,changes),key=rig.hip.name+'.position';
  clip.tracks=clip.tracks.filter(t=>t.name!==key);
  clip.tracks.push(new T.VectorKeyframeTrack(key,times,roots));
  if(!clip.tracks.every(t=>t.validate()&&t.values.every(Number.isFinite)))throw Error('Geçersiz anahtar. Klip korunuyor.');
  const foot=Math.max(errors[2],errors[3]),hand=Math.max(errors[0],errors[1]),worst=Math.max(...errors);
  if(foot>.003||hip>.16||worst>.055)throw Error('Hedeflere ulaşılamıyor. Mesafeyi azalt. En büyük fark '+mm(worst)+' · Ayak '+mm(foot));
  const msg='IK · En büyük fark · El '+mm(hand)+' · Ayak '+mm(foot)+' · Baş '+mm(errors[4]);
  return {clip,at,msg,errors,hip};
 }finally{take.sample(at)}
}

export function initFullBody({panel,get,commit}){
 panel.innerHTML=`<section class="fb6"><div class="label"><b>Hedef kaydırma</b><button type="button" data-clear>Sıfırla</button></div>
 <small>Dünya eksenlerinde cm. Sıfır, uzvun her karedeki özgün konumunu korur. Y yukarıdır.</small>
 <div data-grid style="display:grid;grid-template-columns:62px repeat(3,minmax(0,1fr));gap:4px;align-items:center;margin:8px 0"><small>Hedef</small><b>X</b><b>Y</b><b>Z</b></div>
 <div class="pair"><select data-span aria-label="IK geçişi"><option value="1">Tek kare</option><option value="4">± 4 kare</option><option value="8" selected>± 8 kare</option><option value="15">± 15 kare</option><option value="30">± 30 kare</option></select>
 <button data-apply type="button">Pozu çöz</button></div>
 <div data-msg role="status" style="line-height:1.5;margin-top:7px;font-size:12px"></div></section>`;
 const find=s=>panel.querySelector(s),grid=find('[data-grid]'),status=find('[data-msg]'),apply=find('[data-apply]');
 const inputs=names.map(name=>{
  const label=document.createElement('span');label.textContent=name;grid.append(label);
  return ['X','Y','Z'].map(axis=>{
   const el=document.createElement('input');el.type='number';el.min='-45';el.max='45';el.step='.5';el.value='0';
   el.style.cssText='min-width:0;width:100%;padding:4px;box-sizing:border-box';el.setAttribute('aria-label',name+' '+axis+' cm');grid.append(el);
   return el;
  });
 });
 let lastRig;
 function refresh(){
  const {rig}=get();apply.disabled=!rig;
  if(rig===lastRig)return;
  lastRig=rig;
  status.textContent=rig?'İki el, iki ayak ve baş birlikte çözülür.':'İnsan iskeleti gerekli.';
 }
 find('[data-clear]').onclick=()=>{inputs.flat().forEach(el=>el.value='0');refresh()};
 apply.onclick=()=>{
  const {take,rig,frame,busy}=get();
  if(busy){status.textContent='Düzenlemek için mevcut işlemi bitir.';return}
  try{
   const result=fullBodyClip(take,rig,frame,+find('[data-span]').value,inputs.map(row=>new V(...row.map(el=>el.valueAsNumber*.01))));
   commit(result);
   status.textContent=result.msg+' · Kalça hareketi '+mm(result.hip);
  }catch(e){status.textContent=e.message}
 };
 function selfTest(){
  const {take,rig,frame}=get();
  if(!rig)throw Error('IK testi için insan iskeleti gerekli.');
  const ds=[new V(-.007,.012,.004),new V(.011,.015,.006),new V(),new V(),new V(0,.005,0)];
  const result=fullBodyClip(take,rig,frame,4,ds);
  if(!result.clip.tracks.length||!Number.isFinite(result.hip))throw Error('IK anahtarları doğrulanamadı.');
  return {maxMm:Math.max(...result.errors)*1000,feetMm:Math.max(...result.errors.slice(2,4))*1000,hipMm:result.hip*1000};
 }
 return {refresh,selfTest};
}
