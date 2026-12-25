// SPDX-License-Identifier: GPL-3.0-or-later
// Sancak Motion 6 • source and target are never posed by this module.
// Background: upf-gti/retargeting-threejs docs/Algorithm.md (world reference
// frames), BabylonJS animationRetargeting.md (motion scale). No external runtime.
import * as T from '../Runtime/three/build/three.module.js';
const V=T.Vector3,Q=T.Quaternion;
const fail=s=>{throw Error(s)};
function role(name){
 let n=name.toLowerCase().split(/[:|]/).pop().replace(/^(mixamorig\d*|bip0*1|def[-_]|j_bip_)/,'').replace(/[^a-z0-9]/g,'');
 let side='';
 if(n.startsWith('left')||n.startsWith('right')){side=n[0];n=n.replace(/^(left|right)/,'')}
 else if(n.endsWith('l')||n.endsWith('r')){side=n.slice(-1);n=n.slice(0,-1)}
 else if(/^[lr](arm|forearm|upperarm|hand|foot|upleg|leg|thigh|calf|shin|shoulder|lowerleg|upperleg)/.test(n)){side=n[0];n=n.slice(1)}
 if(side){
  const finger=n.match(/^(?:hand)?(thumb|index|middle|ring|pinky|little)0*([1-4])(?:leaf)?$/);
  if(finger)return side+finger[1].replace('little','pinky')+finger[2];
  const map={clavicle:'clavicle',shoulder:'clavicle',arm:'arm',upperarm:'arm',humerus:'arm',lowerarm:'fore',forearm:'fore',elbow:'fore',wrist:'hand',hand:'hand',upleg:'thigh',upperleg:'thigh',thigh:'thigh',leg:'shin',calf:'shin',shin:'shin',lowerleg:'shin',knee:'shin',foot:'foot',ankle:'foot',ball:'toe',toebase:'toe',toe:'toe',toeend:'toeend',ballleaf:'toeend'};
  if(Object.hasOwn(map,n))return side+map[n];
 }
 const central={lowerspine:'spine1',upperspine:'spine3',hip:'hips',pelvis:'hips',hips:'hips',spine:'spine1',spine01:'spine1',spine1:'spine2',spine02:'spine2',spine2:'spine3',spine03:'spine3',chest:'spine2',upperchest:'spine3',neck:'neck',neck01:'neck',head:'head',headleaf:'headtop',headtopend:'headtop'};
 return Object.hasOwn(central,n)?central[n]:'';
}
function collect(scene){
 const names=[];
 scene.traverse(b=>{if(b.isBone&&b.name)names.push(b.name)});
 if(!names.length)fail('İskelet bulunamadı.');
 if(new Set(names).size!==names.length)fail('Aynı adla birden fazla kemik var. Tek iskeletli bir dosya seç.');
 return names;
}
function automatic(src,tgt){
 const names=new Set(src),byRole=new Map(),result=new Map(),used=new Set();
 for(const n of src){
  const r=role(n);
  if(r)byRole.set(r,byRole.has(r)?null:n);
 }
 for(const t of tgt){
  const s=names.has(t)?t:byRole.get(role(t));
  if(s&&!used.has(s)){result.set(t,s);used.add(s)}
 }
 return result;
}
function copyTree(scene,rest){
 const map=new Map(),bones=new Map(),dupes=new Set();
 function visit(o){
  const n=new T.Object3D(),[p,q,s]=rest?.get(o)||[o.position,o.quaternion,o.scale];
  n.position.copy(p);n.quaternion.copy(q);n.scale.copy(s);n.name=o.name;
  if(o.name){
   if(map.has(o.name))dupes.add(o.name);
   map.set(o.name,n);
   if(o.isBone)bones.set(o.name,n);
  }
  map.set(o.uuid,n);
  for(const child of o.children)n.add(visit(child));
  return n;
 }
 const root=visit(scene);root.updateMatrixWorld(true);
 return {root,map,bones,dupes};
}
const pos=b=>new V().setFromMatrixPosition(b.matrixWorld);
const rot=b=>b?new Q().setFromRotationMatrix(new T.Matrix4().extractRotation(b.matrixWorld)).normalize():new Q();
function frame(rig){
 const origin=pos(rig.hips);
 const side=(a,b)=>pos(rig[a]).sub(pos(rig[b]));
 const up=rig.head?pos(rig.head).sub(origin):origin.clone().sub(pos(rig.lfoot).lerp(pos(rig.rfoot),.5));
 const x=rig.larm&&rig.rarm?side('larm','rarm'):side('lthigh','rthigh');
 const z=x.clone().cross(up).normalize();x.normalize();
 if(!x.lengthSq()||!z.lengthSq())fail('Omuz veya kalça referans eksenleri geçersiz.');
 const y=z.clone().cross(x).normalize();
 const scale=['l','r'].reduce((s,k)=>s+side(k+'thigh',k+'shin').length()+side(k+'shin',k+'foot').length(),0)/2;
 if(!(scale>1e-7))fail('Bacak boyu ölçülemedi.');
 return {origin,scale,y,q:new Q().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z)).normalize()};
}
function sampleTracks(tree,clip){
 const curves=[];
 for(const tr of clip.tracks){
  const {nodeName,objectName,objectIndex,propertyName:k}=T.PropertyBinding.parseTrackName(tr.name);
  const name=objectName==='bones'?objectIndex:nodeName;
  const node=tree.map.get(name);
  if(!node||!['quaternion','position','scale'].includes(k))continue;
  if(tree.dupes.has(name))fail('Belirsiz kaynak adı • '+name);
  if(!tr.validate()||!tr.values.every(Number.isFinite))fail('Bozuk klip kanalı • '+tr.name);
  curves.push({obj:node[k],curve:tr.createInterpolant()});
 }
 if(!curves.length)fail('Kaynakta okunabilir hareket kanalı bulunamadı.');
 return t=>{for(const {obj,curve} of curves)obj.fromArray(curve.evaluate(t));tree.root.updateMatrixWorld(true)};
}
const required='hips lthigh lshin lfoot rthigh rshin rfoot'.split(' ');
export function retarget6(sourceScene,clip,take,options={}){
 if(!take?.root||!sourceScene)fail('Önce kaynak ve hedef karakteri seç.');
 if(!clip||!Number.isFinite(clip.duration)||clip.duration<=0||clip.duration>600)fail('Klip süresi geçersiz veya 10 dakikadan uzun.');
 const src=collect(sourceScene),dst=collect(take.root),pairs=options.map??automatic(src,dst);
 const input=copyTree(sourceScene,options.sourceRest),output=copyTree(take.root,take.rest);
 const seen=new Set(),s={},d={},rows=[];
 for(const [name,target] of output.bones){
  const match=pairs.get(name);if(!match)continue;
  const source=input.bones.get(match);
  if(!source||seen.has(match))fail('Kaynak adı geçersiz veya tekrarlı • '+match);
  if(output.dupes.has(name))fail('Belirsiz hedef adı • '+name);
  seen.add(match);
  const key=role(name)||role(match);
  if(key){if(s[key])fail('Çakışan kemik rolü • '+key);s[key]=source;d[key]=target}
  rows.push({name,key,target,source});
 }
 const missing=required.filter(k=>!d[k]);
 if(missing.length)fail('Kalça ve iki bacak gerekli. Eksik roller • '+missing.join(', '));
 const a=frame(s),b=frame(d),ratio=b.scale/a.scale,align=b.q.clone().multiply(a.q.clone().invert());
 const mode=options.mode||'scale';
 const scale=mode==='keep'?1:ratio;
 const frames=Math.max(1,Math.round(clip.duration*30)),count=frames+1;
 if(count*rows.length>2000000)fail('Bu iskelet için klibi daha kısa bölümlere ayır.');
 const times=Float32Array.from({length:count},(_,i)=>i===frames?clip.duration:Math.min(i/30,clip.duration));
 const coords=new Float32Array(3*count);
 const apply=sampleTracks(input,clip);
 const offsets={};
 if(options.matchArms!==false)for(const side of ['l','r']){
  for(const [part,next]of [['arm','fore'],['fore','hand']]){
   const n=side+part,j=side+next;
   if(!d[n]||!d[j])continue;
   const u=pos(d[j]).sub(pos(d[n])).normalize(),v=pos(s[j]).sub(pos(s[n])).normalize().applyQuaternion(align);
   if(u.lengthSq()&&v.lengthSq())offsets[n]=new Q().setFromUnitVectors(u,v);
  }
 }
 for(const row of rows){
  const {target,source,key}=row;
  const correction=offsets[key]||(/^[lr](hand|thumb|index|middle|ring|pinky)/.test(key)?offsets[key[0]+'fore']:null);
  const base=rot(target);
  if(correction)base.premultiply(correction);
  row.post=rot(source).invert().multiply(align.clone().invert()).multiply(base);
  row.values=new Float32Array(4*count);
 }
 // Process parent before child. World rotation deltas absorb unmapped intermediate joints.
 for(let i=0;i<count;i++){
  apply(times[i]);
  for(const row of rows){
   const {target,source,values,post}=row;
   if(target.parent)target.parent.updateWorldMatrix(true,false);
   const q=rot(target.parent).invert().multiply(align).multiply(rot(source)).multiply(post).normalize();
   if(i&&q.dot(target.quaternion)<0)q.set(-q.x,-q.y,-q.z,-q.w);
   if(!Number.isFinite(q.lengthSq()))fail('Dönüş açıları geçersiz • '+row.name);
   target.quaternion.copy(q);q.toArray(values,i*4);
   if(target===d.hips){
    const v=pos(source).sub(a.origin).applyQuaternion(align).multiplyScalar(scale);
    if(mode==='inplace')v.set(0,v.y,0);  // Three.js viewport and GLTF use world Y-up.
    v.add(b.origin);if(target.parent)v.applyMatrix4(target.parent.matrixWorld.clone().invert());
    target.position.copy(v);v.toArray(coords,i*3);
   }
  }
 }
 const tracks=rows.map(r=>new T.QuaternionKeyframeTrack(r.name+'.quaternion',times,r.values));
 tracks.push(new T.VectorKeyframeTrack(d.hips.name+'.position',times,coords));
 if(!tracks.every(t=>t.validate()&&t.values.every(Number.isFinite)))fail('Dönüşüm sonlu olmayan değer üretti.');
 const out=new T.AnimationClip('Aktarım • '+(clip.name||'Klip'),clip.duration,tracks);
 return {clip:out,scale,mapped:rows.length,skipped:dst.length-rows.length};
}

export function selfTestRetarget(){
 function model(mix,unit){
  const root=new T.Group();
  const bone=(parent,name,x,y)=>{const b=new T.Bone();b.name=name;parent.add(b);b.position.set(x*unit,y*unit,0);return b};
  const h=bone(root,mix?'mixamorigHips':'pelvis',0,2);
  for(const [k,n,dx]of [['l','Left',1],['r','Right',-1]]){
   const u=bone(h,mix?n+'UpLeg':'thigh_'+k,dx*.2,0);
   const l=bone(u,mix?n+'Leg':'calf_'+k,0,-1);
   bone(l,mix?n+'Foot':'foot_'+k,0,-1);
  }
  return root;
 }
 const a=model(false,1),b=model(true,2);
 const clip=new T.AnimationClip('Test',1,[new T.VectorKeyframeTrack('pelvis.position',[0,1],[0,2,0,1,2,0]),new T.QuaternionKeyframeTrack('calf_r.quaternion',[0,1],[0,0,0,1,.6,0,0,.8])]);
 const t={root:b},test=retarget6(a,clip,t);
 const result=test.clip.tracks.at(-1).values.at(-3),stay=retarget6(a,clip,t,{mode:'inplace'}).clip.tracks.at(-1).values.at(-3);
 const turn=test.clip.tracks.find(k=>k.name==='RightLeg.quaternion').values.at(-4);
 if(test.mapped!==7||Math.abs(turn-.6)>1e-5||result!==2||stay!==0||b.children[0].position.x!==0)fail('İskelet aktarım testi başarısız.');
 return {mapped:test.mapped,scale:test.scale,travel:result,inPlace:stay,rotation:turn};
}
export async function loadSource6(file){
 if(file?.size>256*1024*1024)fail('Kaynak 256 MB sınırını aşıyor.');
 const M=await import('./motion.js');
 if(!file)return M.load(M.paths+'human/animations/sword-attack.glb');
 const data=await file.arrayBuffer(),ext=file.name.toLowerCase().split('.').pop();
 if(ext==='fbx')return M.fbx(data);
 if(ext==='glb')return M.decode(data);
 if(ext==='bvh'){
  const {BVHLoader}=await import('three/addons/loaders/BVHLoader.js');
  const {skeleton,clip}=new BVHLoader().parse(new TextDecoder().decode(data));
  const scene=new T.Group();scene.add(skeleton.bones[0]);
  let k=0;scene.traverse(b=>{if(b.isBone&&b.name==='ENDSITE')b.name='EndSite_'+(++k)});
  clip.name=file.name;return {scene,animations:[clip]};
 }
 fail('FBX, GLB veya BVH dosyası seç.');
}
export function initRetarget(context){
 const {panel,getTake,commit}=context;
 panel.innerHTML=`
 <style>
 #map6 .map6row{display:flex;gap:5px;margin:6px 0;align-items:center}
 #map6 .map6row>*{min-width:0;flex:1}
 #map6 select{width:100%;min-width:0}
 #map6 .map6note{font-size:11px;line-height:1.5;white-space:normal;overflow-wrap:anywhere;padding:4px 0;color:#b7c9d7}
 #map6 .map6note.bad{color:#f6ac73}
 #map6 details{margin:7px 0}
 #map6 summary{cursor:pointer;line-height:1.5}
 #map6 [data-map="apply"]{width:100%;margin-top:7px}
 #map6 [data-map="src"]{display:none}
 #map6 input[type=checkbox]{width:auto;vertical-align:middle}
 </style>
 <div class="map6note">Hedef, sahnedeki karakter. Hareketi başka bir iskeletten al.</div>
 <input data-map="src" type="file" accept=".glb,.fbx,.bvh">
 <div class="map6row"><button data-map="file">Kaynak aç</button><button data-map="demo">Kılıç örneği</button></div>
 <div class="map6note" data-map="name">FBX · GLB · BVH</div>
 <select data-map="clip" aria-label="Kaynak klip"></select>
 <div class="map6note" data-map="stats"></div>
 <details><summary>Kemikleri eşleştir</summary>
 <div class="map6note">Hedef kemik</div><select data-map="dst" aria-label="Hedef kemiği seç"></select>
 <div class="map6note">Karşılık gelen kaynak</div><select data-map="bone" aria-label="Kaynak kemiği seç"></select>
 <div class="map6row"><button data-map="auto">Otomatik</button><button data-map="save">Profili sakla</button></div>
 <button data-map="read">Profili yükle</button></details>
 <div class="map6note">Kalça hareketi</div>
 <select data-map="mode" aria-label="Kalça hareketi"><option value="scale">Bacak boyuna uyarla</option><option value="keep">Kaynak mesafesini koru</option><option value="inplace">Yerinde · yalnız dikey</option></select>
 <label><input data-map="arms" type="checkbox" checked> A / T kol açılarını uyarla</label>
 <button data-map="apply">Hareketi aktar</button>
 <div class="map6note" data-map="note" role="status">Aktarım etkin klibi değiştirir. Ctrl + Z ile geri alabilirsin.</div>`;
 const el=n=>panel.querySelector('[data-map="'+n+'"]');
 let source=null,chars=[],dest=[],pairs=new Map(),target=null,loading=false;
 const note=(text,bad=false)=>{el('note').textContent=text;el('note').classList.toggle('bad',bad)};
 const fill=(name,items)=>el(name).replaceChildren(...items.map(([text,v])=>new Option(text,v)));
 function sync(){
  el('bone').value=pairs.get(el('dst').value)||'';
 }
 function show(){
  const selected=el('dst').value;
  fill('dst',dest.map(n=>[(pairs.has(n)?'✓ ':'– ')+n,n]));
  if(dest.includes(selected))el('dst').value=selected;
  el('stats').textContent=dest.length?pairs.size+' / '+dest.length+' kemik eşleşti':'';
  el('apply').disabled=!source||!dest.length||loading;
  for(const name of ['save','read','auto','dst','bone'])el(name).disabled=el('apply').disabled;
  sync();
 }
 function refresh(){
  const t=getTake();
  if(target!==t){
   target=t;dest=t?.bones?.map(b=>b.name).filter(Boolean)||[];
   pairs=automatic(chars,dest);
  }
  show();
 }
 function ready(){
  if(context.canEdit&&!context.canEdit())fail('Önce düzenleme moduna dön.');
  if(loading)fail('Kaynak yükleniyor.');
  if(!source||!target||getTake()!==target){refresh();fail('Kaynağı ve hedefi kontrol et.')}
 }
 async function open(file){
  if(loading)return;
  loading=true;show();note('Kaynak okunuyor…');
  try{
   const data=await loadSource6(file);
   const names=collect(data.scene);
   if(!data.animations?.length)fail('Bu dosyada hareket klibi yok.');
   source=data;chars=names;target=null;
   el('name').textContent=file?.name||'Mesh2Motion · Kılıç saldırısı';
   fill('clip',source.animations.map((c,i)=>[c.name||'Klip '+(i+1),i]));
   fill('bone',[['Eşleme yok',''],...chars.map(n=>[n,n])]);
   note('Eşleşmeleri kontrol et. Aktarım Ctrl + Z ile geri alınır.');
  }catch(e){note(e.message,true);throw e}
  finally{loading=false;refresh()}
 }
 function apply(){
  ready();
  const result=retarget6(source.scene,source.animations[+el('clip').value],target,{map:pairs,mode:el('mode').value,matchArms:el('arms').checked});
  commit(result.clip,result.clip.name);
  note(result.mapped+' kemik aktarıldı · '+result.skipped+' atlandı · '+result.scale.toFixed(3)+'×. Ayak basışı ve kavramayı denetle.');
  return result;
 }
 const profile=()=> 'sancak.map.v6.'+JSON.stringify([chars,dest]);
 function click(key,fn){el(key).onclick=()=>{try{ready();fn()}catch(e){note(e.message,true)}}}
 el('file').onclick=()=>el('src').click();
 el('src').onchange=()=>{const f=el('src').files[0];el('src').value='';if(f)open(f).catch(()=>{})};
 el('demo').onclick=()=>open().catch(()=>{});
 el('dst').onchange=sync;
 el('bone').onchange=()=>{
  const from=el('bone').value,to=el('dst').value;
  if(from&&[...pairs].some(([a,b])=>a!==to&&b===from)){note('Bu kaynak zaten eşlenmiş. Önce diğer bağı kaldır.',true);sync();return}
  if(from)pairs.set(to,from);else pairs.delete(to);
  note('Eşleme değiştirildi.');show();
 };
 click('auto',()=>{pairs=automatic(chars,dest);show();note('Otomatik eşleme yenilendi.')});
 click('save',()=>{localStorage.setItem(profile(),JSON.stringify([...pairs]));note('Bu iki iskeletin eşlemesi bu bilgisayara kaydedildi.')});
 click('read',()=>{
  const data=localStorage.getItem(profile());if(!data)fail('Bu iskelet çifti için kayıt bulunamadı.');
  const p=new Map(JSON.parse(data));for(const [a,b] of p)if(!dest.includes(a)||!chars.includes(b))fail('Geçersiz profil.');
  pairs=p;show();note('Eşleme yüklendi.');
 });
 click('apply',apply);refresh();
 return {refresh,selfTest:selfTestRetarget,open,apply};
}

