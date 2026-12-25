// SPDX-License-Identifier: GPL-3.0-or-later
import * as T from 'three';
import * as Body from './body.js';
import {Guides,Timing} from './guides.js';
import {collection} from './collection.js';
import {icons} from './icons.js';
import {library} from './library.js';
import {base,kinFiles,kinTitles,kinPath} from './kinemiq.js';
import * as Lab from './lab.js';
import * as Inspect from './inspect.js';
import {cameraPath} from './camera.js';
let pathTrace=null,hitFrames=[],bands=[],lastRange=[0,1];
import {Handles,gesture,ikChain} from './handles.js';
import {Viewport} from './viewport.js';
import {Take,decode,load,fbx,paths,retarget,fall,skeleton} from './motion.js';
const $=id=>document.getElementById(id),el=(tag,text)=>{let o=document.createElement(tag);if(text!=null)o.textContent=text;return o};
const test=new URLSearchParams(location.search).get('test');
let sequence=0,bridge=new Map();
function send(op,data='',name=''){
 const id=String(++sequence);
 return new Promise((resolve,reject)=>{
  if(!['log','done','changed'].includes(op))bridge.set(id,{resolve,reject});else resolve();
  chrome.webview.postMessage({op,id,data,name});
 });
}
chrome.webview.addEventListener('message',e=>{const {id,result,error}=e.data,p=bridge.get(id);bridge.delete(id);if(p)error?p.reject(new Error(error)):p.resolve(result)});
const log=s=>send('log',String(s).slice(0,1600));
console.error=(...args)=>log(args.join(' '));
let warningCount=0;
console.warn=(...args)=>{if(warningCount++<6)log(args.join(' '))};
function icon(key){
 const f=document.createElementNS('http://www.w3.org/2000/svg','svg');
 for(const [k,v] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-linecap':'round','stroke-linejoin':'round','class':'icon'}))f.setAttribute(k,v);
 f.innerHTML=icons[key]||icons.box;return f;
}
for(const e of document.querySelectorAll('[data-i]'))e.prepend(icon(e.dataset.i));
let view=new Viewport($('viewport'));
let model,modelId='',category='human',take,clipId='',clipTitle='',f=0,bone=null,playing=false,loop=true,sim=null,changed=false,saved='',busy=false,preview=null,undo=[],redo=[],filter='all',pathOn=false;
let toolMode='';
function selectBone(b){
 if(stageOpen)tab('pose');
 if(!b||busy||sim)return;
 bone=b;preview=null;play(false);$('boneView').classList.add('selected');
 if(toolMode==='translate'&&!ikChain(b))toolMode='rotate';
 drawTree();seek(Math.round(f));
}
function syncTools(){
 const on=!sim&&$('boneView').classList.contains('selected');
 $('rotate').classList.toggle('selected',on&&toolMode==='rotate');
 $('ik').classList.toggle('selected',on&&toolMode==='translate');
 $('rotate').disabled=sim!=null||!bone;
 $('ik').disabled=sim!=null||!take?.bones.some(b=>ikChain(b));
 handles.sync(on?take.bones:[],bone,toolMode,!busy&&!playing);
}
function startTool(mode){
 if(stageOpen)tab('pose');
 if(sim||!bone)return;
 toolMode=toolMode===mode&&$('boneView').classList.contains('selected')?'':mode;
 if(toolMode==='translate'&&!ikChain(bone)){
  const available=take.bones.filter(b=>ikChain(b));
  if(!available.length){toolMode='';return}
  const left=/left|_l$/i.test(bone.name),leg=/leg|thigh|calf|foot/i.test(bone.name);
  bone=available.find(b=>left===/left|_l$/i.test(b.name)&&leg===/foot|ankle/i.test(b.name))||available[0];
 }
 selectBone(bone);
}
const handles=new Handles(view,mode=>{
 play(false);preview=null;f=Math.round(f);take.sample(f);return gesture(take,f,bone,mode);
},changes=>{
 if(changes){
  edit();
  for(const [name,angles] of changes)writeKey(name,angles);
 }
 show();
},selectBone);
bind('rotate',()=>startTool('rotate'));bind('ik',()=>startTool('translate'));
const groups={human:'İnsan',horse:'At',bird:'Kuş',dragon:'Ejderha',fox:'Tilki',kaiju:'Dev',shark:'Köpek balığı',snake:'Yılan',spider:'Örümcek'};
const models={kilic:['Bozova • Kılıç','human','../Assets/V2/Son-Isik.sancak'],kinemiq:['KinemIQ • Manken','kinemiq',base+'KinemIQ_Mannequin.glb'],bozova:['Bozova • Okçu','human','../Assets/Bozova.glb'],jay:['Jay • Gezgin','human',paths+'human/variations/jay.glb']};
import {getForms} from './fight.js';
import {initCourt} from './talim.js';
const moves7=await getForms();
models.talim7=['Bozova • Dört yön','duo7','../Outputs/V71/Bozova71.glb'];
models.ciftel=['Bozova • Çift el','duo6','../Outputs/V6/CiftEl.glb'];
delete models.kilic;delete models.bozova;delete models.ciftel;delete models.talim7;
for(const id in library)models[id]=[groups[id],id,paths+id+'/model.glb'];
library.kinemiq=Object.keys(kinFiles);
for(const [id,[title]] of Object.entries(models))$('models').add(new Option(title,id));
const titles={...kinTitles,'fighting-idle':'Dövüş duruşu','idle-sword':'Kılıç duruşu','sword-attack':'Kılıç saldırısı','sword-regular-combo':'Kılıç kombosu','bow-pull':'Yayı ger','bow-pull-hold':'Nişan al','bow-release':'Oku bırak','idle-shield':'Kalkan duruşu','polearm-idle':'Mızrak duruşu','polearm-run':'Mızrakla koş','fighting-left-jab':'Sol yumruk','fighting-right-jab':'Sağ yumruk','shield-oneshot':'Kalkan vuruşu','sword-block':'Kılıçla savun','sword-attack-air-vertical':'Havadan saldırı','sword-regular-a':'Kılıç • Sağ','sword-regular-b':'Kılıç • Sol','idle-a':'Bekleme','jump-running':'Koşarak sıçrama','jump-2':'Yukarı sıçrama','jump-2-rm':'Sıçrama · Kök hareketi',walk:'Yürüyüş',jump:'Sıçrama',run:'Koşu',trot:'Tırıs',rear:'Şaha kalk',kick:'Tekme','rest-pose':'Referans duruşu'};
let timer;
function notify(s,bad=false){
 clearTimeout(timer);$('status').textContent=s;$('toast').hidden=false;$('toast').classList.toggle('bad',bad);$('toast').textContent=s;
 timer=setTimeout(()=>$('toast').hidden=true,bad?8200:4100);
}
function dirty(b=true){changed=b;send('changed',String(b));$('save').classList.toggle('selected',b)}
function confirmChange(){return !changed||confirm('Kaydedilmemiş pozlar var. Bu düzenlemeleri bırakmak istiyor musun?')}
function waiting(b,t=''){busy=b;$('wait').hidden=!b;$('waiting').textContent=t;document.body.classList.toggle('busy',b);if(take)syncTools()}
async function work(t,run){
 if(busy)return;
 waiting(true,t);play(false);$('toast').hidden=true;
 try{return await run()}catch(e){log(e.stack||e);notify(e.message,true);if(test)throw e}
 finally{waiting(false);if(take)syncTools()}
}
function bind(id,fn){$(id).onclick=e=>{if(!busy)fn(e)}}
let proAPI={},proTab='ik6';
function refresh6(){
 if($('pro6').hidden||!take)return;
 $('proRange').textContent=lastRange.join(' – ')+' k';
 if(proTab!=='map6'||proAPI.map6?.current!==take){proAPI[proTab]?.refresh?.();if(proTab==='map6'&&proAPI.map6)proAPI.map6.current=take}
}
function select6(key){
 proTab=key;
 for(const b of document.querySelectorAll('[data-pro]')){
  b.classList.toggle('selected',b.dataset.pro===key);
  b.setAttribute('aria-pressed',String(b.dataset.pro===key));
  $(b.dataset.pro).hidden=b.dataset.pro!==key;
 }
 $('proLabel').textContent=({ik6:'Tam vücut IK',graph6:'Dönüş eğrileri',map6:'İskelet aktarımı',draw6:'Hareket yolu'})[key];
 refresh6();
}
function tab(t){
 for(const b of document.querySelectorAll('[data-tab]'))b.classList.toggle('selected',b.dataset.tab===t);
 for(const x of ['pro6','create5','atelier','studio','lab','pose','sim','work'])$(x).hidden=x!==t;
 stageOpen=t==='studio';
 if(stageOpen){toolMode='';$('boneView').classList.remove('selected');timing.draw()}
 if(take)show();
 $('mode').textContent=({pro6:'MOTION 7.1',create5:'KİMODO',atelier:'ATÖLYE',studio:'STÜDYO',lab:'KLİP',pose:'POZ',sim:'FİZİK',work:'RİG'})[t];
}
for(const bt of document.querySelectorAll('[data-tab]'))bt.onclick=()=>tab(bt.dataset.tab);
const label=k=>(Object.hasOwn(titles,k)?titles[k]:null)||k.replaceAll('-',' ').replace(/^./,a=>a.toUpperCase());
const fight=k=>/sword|weapon|shield|polearm|bow|attack|punch|kick|fight|rifle|pistol|hit|block|dodge|death|hurt/.test(k);
function renderList(){
 const box=$('clips');box.replaceChildren();
 let defaults=library[category]||[];
 const bonus=category==='human'&&(modelId==='bozova'||modelId==='kilic'||(modelId==='local'&&!take.root.getObjectByName('spine_03')));
 const select=$('successor'),prev=select.value;select.replaceChildren();
 let items=[...Object.keys(titles).filter(x=>defaults.includes(x)),...defaults.filter(x=>!titles[x])];
 let names=model.animations.map((a,i)=>['@'+i,a.name||'Klip '+(i+1)]);
 if(!category||!items.length)names.push(['rest','Referans duruşu']);
 $('kinFilter').hidden=!bonus&&category!=='kinemiq';
 if(bonus)items.push(...library.kinemiq);
 names.push(...items.map(x=>[x,label(x)]));
 for(const [key,title] of names)if(key!=='rest')select.add(new Option((key.startsWith('k-')?'K  ·  ':'')+title,key));
 if([...select.options].some(o=>o.value===prev))select.value=prev;
 else if(items.includes('sword-attack'))select.value='sword-attack';
 else if(category==='kinemiq')select.value='k-sword-slash';
 $('append').disabled=!select.length;
 const q=$('search').value.toLocaleLowerCase('tr');
 for(let [id,title] of names){
  if(!(title+' '+id).toLocaleLowerCase('tr').includes(q))continue;
  if(filter==='kin'&&!id.startsWith('k-'))continue;
  if(filter==='fight'&&modelId!=='talim7'&&!fight(id)||filter==='walk'&&!/jump|walk|run|fly|idle|trot|swim|climb|hop|glide/.test(id))continue;
  const bt=el('button'),is=id===clipId;
  bt.classList.toggle('selected',is);bt.dataset.clip=id;bt.title=title;
  bt.append(icon((modelId==='talim7'||fight(id))?'swords':/walk|run|jump/.test(id)?'footprints':'person-standing'),el('span',title));
  if(is)bt.append(el('small',(take.length/30).toFixed(1)+' sn'));
  if(id.startsWith('k-')&&!is){const tag=el('small','K');tag.className='pack';bt.append(tag)}
  bt.onclick=()=>{if(!busy&&!sim&&!is&&confirmChange())work('Hareket aktarılıyor…',()=>choose(id))};
  if(title==='Çelik adım · V3')box.prepend(bt);else box.append(bt);
 }
 if(clipId==='generated5'&&(!q||clipTitle.toLocaleLowerCase('tr').includes(q))){
  const bt=el('button');bt.classList.add('selected');bt.title=clipTitle;bt.dataset.clip=clipId;
  bt.append(icon('person-standing'),el('span',clipTitle.replace('Kimodo · ','')),el('small',(take.length/30).toFixed(1)+' sn'));
  box.prepend(bt);
 }
 $('total').textContent=box.childElementCount+' klip';
 if(!box.childElementCount)box.append(el('p','Eşleşen hareket yok.'));
 $('assetFoot').replaceChildren(icon('hard-drive'),document.createTextNode('Yerel arşiv  ·  '+Object.values(library).flat().length+' klip'));
 displayArchive();
}
function updateStats(){
 $('title').textContent=sim?'Darbe simülasyonu':clipTitle;
 $('stats').textContent=sim?'OpenDMS  /  '+Object.keys(sim.samples[0].bodies).length+' gövde':models[modelId][0]+'   /   '+take.bones.length+' kemik';
 for(const id of ['bvh','exportBvh','return'])$(id).disabled=!sim;
 for(const id of ['curves','ease','mp4','cine','fbx','glb','save','rig','balance','ragdoll','blend','models','boneView','wire'])$(id).disabled=!!sim;
 $('lab').inert=!!sim;
 $('lab').style.opacity=sim?'.42':'1';
 $('clips').style.pointerEvents=sim?'none':'';
 $('clips').style.opacity=sim?'.45':'1';
}
let kinSource=null;
async function sourceFor(id,data){
 if(id.startsWith('@')){
  const clip=data.animations[+id.slice(1)];
  return {clip,title:clip.name||'Klip'};
 }
 if(id==='rest')return {clip:null,title:'Referans duruşu'};
 const k=Object.hasOwn(kinFiles,id),src=await load(k?kinPath(id):paths+category+'/animations/'+id+'.glb');
 let clip=src.animations[0];
 if(!clip)throw Error('Klip bulunamadı.');
 const targetMixamo=modelId==='bozova'||modelId==='kilic'||(modelId==='local'&&category==='human'&&!data.scene.getObjectByName('spine_03'));
 if(targetMixamo){
  if(data===model)take.reset();
  if(k&&!kinSource){
   kinSource=(await load(base+'KinemIQ_Mannequin.glb')).scene;
   skeleton(kinSource).pose();kinSource.updateMatrixWorld(true);
  }
  clip=retarget(k?kinSource:src.scene,data.scene,clip);
 }
 return {clip,title:label(id)};
}
async function choose(id,raw=null){
 const data=raw||model;
 let result;
 try{result=await sourceFor(id,data)}catch(e){if(take)show();throw e}
 const {clip,title}=result;
 if(take){
  take.dispose();
  if(raw&&take.root!==data.scene)view.release(take.root);
 }
 archive=false;activeFile='';model=data;
 if(raw){view.setRoot(data.scene);$('wire').classList.remove('selected')}
 toolMode='';take=new Take(data.scene,clip,id.startsWith('@')?title:id);clipTitle=title;clipId=id;
 bone=take.bones.find(b=>/^(LeftArm|upperarm_l|LeftForeArm)$/i.test(b.name))||take.bones[0]||null;
 undo=[];redo=[];preview=null;$('ease').value=take.ease;dirty(false);clearCom();drawTree();renderList();updateStats();
 init3();resetLab();autoFrame();seek(0);$('status').textContent='Hazır   /   '+title;
}
async function selectModel(id){
 const [title,cat,url]=models[id];
 let next;
 if(id==='kilic'){
  const proj=await (await fetch(url)).json();
  next=await decode(binary(proj.glb));next.animations[0].name='Son Işık · Kılıç talimi';
  for(const [file,name] of [['Bozova-Gard','Gard, blok ve savuruş'],['Bozova-Kombo','Kılıç kombosu · Düzeltilmiş']]){
   const response=await fetch('../Assets/V2/'+file+'.sancak').catch(()=>null);
   if(!response?.ok){log('Ek örnek bulunamadı '+file);continue;}
   const example=await decode(binary((await response.json()).glb));
   const clip=example.animations[0];clip.name=name;next.animations.push(clip);
   view.release(example.scene);
  }
  const demo=await fetch('../Outputs/V3/Sancak-V3-Kilic.sancak').catch(()=>null);
  if(demo?.ok)try{
   const saved=await decode(binary((await demo.json()).glb));
   const reel=saved.animations[0];reel.name='Çelik adım · V3';next.animations.push(reel);view.release(saved.scene);
  }catch(e){log('V3 örneği okunamadı '+e.message)}
 }else if(id==='talim7'){
  next=await load(url);
  next.animations=moves7.map(m=>{
   const clip=next.animations.find(c=>c.name===m.id);
   if(!clip)throw Error('Klip bulunamadı '+m.id);
   clip.userData={form:m.id};clip.name=m.title;return clip;
  });
 }else next=await load(url);
 const old=modelId,oldcat=category;
 modelId=id;category=cat;
 try{
  $('search').value='';filter='all';syncFilter();
  await choose((id==='kilic'||id==='ciftel'||id==='talim7')?'@0':cat==='kinemiq'?'k-idle-with-a-sword':cat==='human'?'fighting-idle':cat==='horse'?'trot':library[cat].includes('walk')?'walk':library[cat].find(x=>x!=='rest-pose'),next);
  $('models').value=id;
  if(id==='kilic'){seek(210);setRange(182,238);$('track').value='$blade';}
  if(id!=='local')$('models').querySelector('option[value=local]')?.remove();
 }catch(e){modelId=old;category=oldcat;$('models').value=old;throw e}
}
function syncFilter(){for(const b of document.querySelectorAll('[data-mode]'))b.classList.toggle('selected',b.dataset.mode===filter)}
for(const b of document.querySelectorAll('[data-mode]'))b.onclick=()=>{filter=b.dataset.mode;syncFilter();renderList()};
$('search').oninput=renderList;
$('models').onchange=e=>{
 if(!confirmChange()||busy||sim){$('models').value=modelId;return}
 work('Karakter yükleniyor…',()=>selectModel(e.target.value));
};
function clearCom(){view.com(null);pathOn=false;$('balance').replaceChildren(icon('scale'),document.createTextNode('Merkez izini göster'))}
function play(on){
 if(on){last=performance.now();next4=last}playing=on;if(take){syncTools();if(!on&&stageOpen&&!busy&&chosen('shadows'))show()}
 $('play').replaceChildren(icon(on?'pause':'play'));
 if(on&&f>=length())seek(0);
}
function length(){return sim?sim.length:take?.length||1}
function show(){
 if(!take)return;
 if(sim)sim.show(f);else take.sample(f,preview);
 strike6();pathTrace?.update(f);
 view.drawBones($('boneView').classList.contains('selected')?take.bones:[],bone);
 syncTools();refresh3();view.dirty=true;view.render(f);refreshOverlay();drawTimeline();updateXYZ();refresh6();
}
function seek(t){preview=null;f=T.MathUtils.clamp(t,0,length());show()}
function drawTree(){
 const box=$('bones');box.replaceChildren();
 if(!take)return;
 const q=$('filterBones').value.toLowerCase();
 for(const b of take.bones){
  if(!b.name.toLowerCase().includes(q))continue;
  let d=0;for(let p=b.parent;p?.isBone;p=p.parent)d++;
  let x=el('button');x.style.paddingLeft=(6+Math.min(d,9)*9)+'px';x.classList.toggle('selected',b===bone);x.title=b.name;
  x.append(icon('bone'),el('span',b.name));
  x.onclick=()=>selectBone(b);
  box.append(x);
 }
 if(!take.bones.length)box.append(el('p','Kemik yok. Araçlar sekmesinden T pozuna iskelet ekleyebilirsin.'));
 const row=box.querySelector('.selected');
 if(row)box.scrollTop+=row.getBoundingClientRect().top-box.getBoundingClientRect().top-box.clientHeight*.42;
}
$('filterBones').oninput=drawTree;
let fields=[];
for(let i=0;i<3;i++){
 const row=el('div'),axis=el('b','XYZ'[i]),range=el('input'),num=el('input');row.className='axisRow';axis.style.color=['#fa8684','#8edba1','#81b3ff'][i];
 range.type='range';num.type='number';
 for(const inp of [num,range]){
  inp.min=-180;inp.max=180;inp.step=1;
  inp.oninput=()=>{
   if(!bone||sim||!Number.isFinite(inp.valueAsNumber))return;
   play(false);f=Math.round(f);
   if(!preview)preview={name:bone.name,v:take.values(bone.name,f)};
   preview.v[i]=T.MathUtils.clamp(inp.valueAsNumber,-180,180);range.value=num.value=preview.v[i];
   show();
  };
  inp.onchange=()=>{if(preview)addkey()};
 }
 row.append(axis,range,num);$('xyz').append(row);fields.push([range,num]);
}
function updateXYZ(){
 $('joint').textContent=bone?.name||'Seçim yok';
 const v=preview?.v||take.values(bone?.name,f);
 fields.forEach((xs,i)=>{for(const inp of xs){inp.disabled=!bone||!!sim;if(inp!==document.activeElement)inp.value=Math.round(v[i])}});
 $('addkey').disabled=$('reset').disabled=!bone||!!sim;
 $('delkey').disabled=!!sim||!(take.keys.get(bone?.name)||[]).some(x=>x.f===Math.round(f));
 $('undo').disabled=!undo.length||!!sim;$('redo').disabled=!redo.length||!!sim;
}
function snapshot(){return structuredClone([...take.keys])}
function stateOfTake(){return {clipId,keys:snapshot(),ease:take.ease,clip:take.clip,name:take.name,title:clipTitle,at:f,range:lastRange.slice(),marks:marks.slice()}}
function edit(){
 undo.push(stateOfTake());limitHistory();invalidate3();redo=[];dirty();clearCom();clearAnalysis();
}
function addkey(val){
 if(!bone||sim)return;
 play(false);f=Math.round(f);
 let v=val||preview?.v||take.values(bone.name,f);
 edit();
 writeKey(bone.name,v);preview=null;show();
}
function writeKey(name,v){
 const list=(take.keys.get(name)||[]).filter(k=>k.f!==f);
 if(!list.length&&f>0)list.push({f:0,v:[0,0,0]});
 list.push({...take.keys.get(name)?.find(k=>k.f===f),f,v});list.sort((a,b)=>a.f-b.f);
 take.keys.set(name,list);
}
function restore(a,b){
 if(!a.length||sim)return;
 play(false);b.push(stateOfTake());
 const state=a.pop();if(take.clip!==state.clip)take.setClip(state.clip);
 take.keys=new Map(state.keys);$('ease').value=take.ease=state.ease;
 take.name=state.name;clipId=state.clipId;clipTitle=state.title;recall5(recipes5.get(take.clip));dirty();clearCom();clearAnalysis();
 invalidate3();marks=state.marks;guideHint();setRange(...state.range);renderList();updateStats();if(stageOpen)autoFrame();seek(state.at);$('status').textContent=a===undo?'Son işlem geri alındı':'Son işlem yinelendi';
}
bind('undo',()=>restore(undo,redo));bind('redo',()=>restore(redo,undo));
bind('addkey',()=>addkey());bind('reset',()=>addkey([0,0,0]));
bind('delkey',()=>{if(!bone||sim)return;edit();const list=take.keys.get(bone.name).filter(k=>k.f!==Math.round(f));if(list.length)take.keys.set(bone.name,list);else take.keys.delete(bone.name);seek(f)});
function drawTimeline(){
 const c=$('timeline'),w=c.clientWidth,h=c.clientHeight,r=Math.min(2,devicePixelRatio),l=length();
 if(!w||!take)return;
 if(c.width!==Math.round(w*r)||c.height!==Math.round(h*r)){c.width=Math.round(w*r);c.height=Math.round(h*r)}
 const g=c.getContext('2d');g.setTransform(r,0,0,r,0,0);
 const px=k=>14+(w-28)*k/l;
 const fill=(color,...v)=>{g.fillStyle=color;g.fillRect(...v)};
 fill('#1b1f25',0,0,w,h);fill('#242931',0,31,w,(h-31)/2);
 let step=1;while((w-28)/l*step<56)step=step===1?5:step*2;
 g.font='11px Consolas';g.textAlign='center';
 for(let i=0;i<=l;i+=step/5){
  const a=px(i);const major=Math.abs(Math.round(i/step)-i/step)<.01;
  fill(major?'#39434f':'#303741',a,major?19:25,1,major?h-19:6);
  if(major){g.fillStyle='#9eabba';g.fillText(Math.round(i),a,14)}
 }
 if(graph&&!sim)curves(g,w,h,px);else{
 const y=36,hh=(h-31)/2-10;
 fill('#284d65',14,y,w-28,hh);fill('#77c8f9',14,y,3,hh);fill('#77c8f9',w-17,y,3,hh);
 g.fillStyle='#c6e6fc';g.textAlign='left';g.font='12px Segoe UI';g.fillText(sim?'Darbe • BVH':clipTitle,26,y+hh/2+4,w-60);
 let count=0;
 if(!sim)for(const [name,list] of take.keys){
  for(const k of list){
   g.save();g.translate(px(k.f),h-(h-31)/4);g.rotate(.7854);fill(name===bone?.name?'#ffbd62':'#92a0ad',-4,-4,8,8);g.restore();count++;
  }
 }
 if(!count&&(!activeRig()||!analysis)){g.fillStyle='#8694a6';g.fillText(sim?'Fizik kaydı':'Poz eklemek için bir kemik seçip dönüşü ayarla',26,h-(h-31)/4+4,w-50)}
 }
 if(!sim){
  const [a,b]=lastRange;
  fill('#56cfc7',px(a),29,Math.max(2,px(b)-px(a)),3);
  for(const [u,v] of bands)fill('#91c6ff',px(u),h-6,Math.max(3,px(v)-px(u)),4);
  for(const t of hitFrames)fill('#ff884d',px(t)-1,31,Math.max(2,(w-28)/l),h-32);
 }
 $('trackname').lastChild.textContent=activeRig()&&!graph&&analysis?'Ayak teması · Sol / Sağ':'Poz anahtarları';
 if(!graph&&!sim)contacts3(g,px,h,fill);
 const x=px(f);fill('#ffb95e',x-1,21,2,h-21);
 const tx=Math.max(14,Math.min(w-14,x));fill('#ffb95e',tx-14,1,28,19);
 g.font='bold 11px Consolas';g.textAlign='center';g.fillStyle='#352714';g.fillText(Math.round(f),tx,14);
 $('time').textContent=String(Math.round(f)).padStart(3,'0')+' / '+l+'   •   '+(l/30).toFixed(2)+' sn';
}
let graph=false,drag=null,curveCache=null;
function setGraph(v){
 graph=!!v;document.body.classList.toggle('graph',graph);
 $('curves').classList.toggle('selected',graph);
 document.querySelector('.track div:last-child').lastChild.nodeValue=graph?'X     Y     Z  •  °':'Poz anahtarları';
 drawTimeline();
}
bind('curves',()=>setGraph(!graph));
$('ease').onchange=e=>{
 if(!take||busy||sim)return;
 play(false);edit();take.ease=e.target.value;show();
};
function curvePoints(){
 const list=take.keys.get(bone?.name)||[];
 if(!list.length){
  const t=take.clip?.tracks.find(q=>q.name===bone?.name+'.quaternion');
  if(!t)return [];
  if(curveCache?.track===t)return curveCache.samples;
  const it=t.createInterpolant(),samples=[],n=Math.min(900,take.length);
  let prev=null;
  for(let j=0;j<=n;j++){
   const tick=j*take.length/n;
   const q=new T.Quaternion().fromArray(it.evaluate(tick/30)).normalize();
   const e=new T.Euler().setFromQuaternion(q);
   const v=[e.x,e.y,e.z].map((v,i)=>{
    const deg=T.MathUtils.radToDeg(v);
    return prev?deg+360*Math.round((prev[i]-deg)/360):deg;
   });
   samples.push([tick,v]);prev=v;
  }
  curveCache={track:t,samples};
  return samples;
 }
 const frames=[];
 for(let i=0;i<=Math.min(take.length,500);i++)frames.push(Math.round(i*take.length/Math.min(take.length,500)));
 const times=[...new Set([...frames,...list.map(k=>k.f)])].sort((a,b)=>a-b);
 return times.map(i=>[i,take.values(bone.name,i)]);
}
function curves(g,w,h,px){
 const list=take.keys.get(bone?.name)||[];
 const values=curvePoints();
 const lim=Math.ceil(Math.max(5,...values.flatMap(k=>k[1].map(Math.abs)))/5)*5;
 const y0=31+(h-31)/2,dy=((h-31)/2-16)/lim;
 const py=v=>y0-v*dy;
 g.lineWidth=1;g.font='10px Consolas';g.textAlign='left';
 for(const i of [-1,0,1]){
  g.fillStyle='#3c4856';g.fillRect(14,py(i*lim),w-28,1);
  g.fillStyle='#9eabba';g.fillText(i*lim+'°',18,py(i*lim)-3);
 }
 if(!values.length){
  g.font='13px Segoe UI';g.fillText('Bu kemikte henüz poz anahtarı yok.',46,y0-16);return;
 }
 if(!list.length){
  g.fillStyle='#bfd1e2';g.fillText('Klip   /   '+bone.name,50,44);
 }
 for(const [j,color] of ['#f78e87','#80d793','#8dbaff'].entries()){
  g.lineWidth=1.6;g.strokeStyle=color;g.fillStyle=color;g.beginPath();
  let prev;
  for(const [f,v] of values){
   if(list.length&&prev&&take.ease==='hold'&&!list.some(k=>k.c6))g.lineTo(px(f),py(prev[j]));
   g.lineTo(px(f),py(v[j]));prev=v;
  }
  g.stroke();
  for(const k of list){g.beginPath();g.arc(px(k.f),py(k.v[j]),4,0,Math.PI*2);g.fill()}
  g.fillText('XYZ'[j],w-83+j*21,44);
 }
}
function timelineDown(e){
 if(busy||!take)return;
 const c=$('timeline'),b=c.getBoundingClientRect(),x=e.clientX-b.left,l=length();
 c.setPointerCapture(e.pointerId);drag=null;
 if(!sim&&e.clientY-b.top>(graph?31:c.clientHeight*.61)){
  const entries=[...take.keys].sort(([a],[b])=>a===bone?.name?-1:b===bone?.name?1:0);
  for(const [name,keys] of entries){
   if(graph&&name!==bone?.name)continue;
   for(const [i,k] of keys.entries())if(Math.abs(14+(c.clientWidth-28)*k.f/l-x)<7){
    bone=take.bones.find(b=>b.name===name);drawTree();play(false);
    drag={key:k,low:i?keys[i-1].f+1:0,high:i+1<keys.length?keys[i+1].f-1:l,moved:false};
    c.style.cursor='ew-resize';seek(k.f);return;
   }
  }
 }
 scrub(e);
}
function scrub(e){
 if(busy||!take)return;
 play(false);
 const c=$('timeline'),b=c.getBoundingClientRect();
 let v=Math.round((e.clientX-b.left-14)/(c.clientWidth-28)*length());
 if(drag){
  v=T.MathUtils.clamp(v,drag.low,drag.high);
  if(v!==drag.key.f&&!drag.moved){edit();drag.moved=true}
  drag.key.f=v;
 }
 seek(v);
}
$('timeline').onpointerdown=timelineDown;
$('timeline').onlostpointercapture=()=>{drag=null;$('timeline').style.cursor='crosshair'};
$('timeline').onpointermove=e=>{if(e.target.hasPointerCapture(e.pointerId))scrub(e)};
new ResizeObserver(drawTimeline).observe($('timeline'));
bind('play',()=>play(!playing));bind('start',()=>{play(false);seek(0)});
bind('end',()=>{play(false);seek(length())});
bind('prev',()=>{play(false);seek(Math.round(f)-1)});bind('next',()=>{play(false);seek(Math.round(f)+1)});
bind('loop',()=>{loop=$('loop').classList.toggle('selected')});
bind('frame',()=>{view.focus();autoFrame();show()});
bind('wide',()=>document.body.classList.toggle('wide'));
for(let [id,fn] of Object.entries({boneView:on=>{if(stageOpen&&on)tab('pose');show()},floor:on=>{view.floor.visible=on;view.dirty=true},light:on=>view.lighting(on),wire:on=>view.wireframe(on)}))bind(id,()=>fn($(id).classList.toggle('selected')));
let facing=0;
bind('view',()=>{facing=(facing+1)%4;view.focus(facing);autoFrame();show();$('view').replaceChildren(icon('box'),document.createTextNode(['Perspektif','Ön','Sağ','Arka'][facing]))});
bind('folder',()=>send('folder'));bind('help',()=>$('dialog').showModal());bind('close',()=>$('dialog').close());
bind('export',()=>{$('menu').hidden=!$('menu').hidden});
document.addEventListener('click',e=>{if(!e.target.closest('#export'))$('menu').hidden=true});
document.addEventListener('keydown',e=>{
 if(dragPoint||ab){if(e.key==='Escape'&&dragPoint)finishDot({pointerId:dragPoint.id},dragPoint.b,false);e.preventDefault();return}
 if(e.target.matches('input,select,textarea')||busy||$('dialog').open)return;
 const id=e.ctrlKey?({s:'save',z:'undo',y:'redo'})[e.key.toLowerCase()]:({' ':'play',ArrowLeft:'prev',ArrowRight:'next',Tab:'wide',b:'boneView',p:'puppet',o:'shadows',e:'rotate',w:'ik',g:'curves',f:'frame',i:'addkey'})[e.key];
 if(id){e.preventDefault();$(id).click()}
});
function encode(buf){
 const a=new Uint8Array(buf),parts=[];
 for(let i=0;i<a.length;i+=24576)parts.push(btoa(String.fromCharCode(...a.subarray(i,i+24576))));
 return parts.join('');
}
function binary(s){const a=atob(s),o=new Uint8Array(a.length);for(let i=0;i<a.length;i++)o[i]=a.charCodeAt(i);return o.buffer}
async function job(op){
 if(sim&&op!=='bvh')throw Error('Önce karaktere dön.');
 let payload;
 if(op==='bvh')payload=sim.bvh;
 else{
  // Normalization for the viewport stays out of the exported model.
  const data=await take.binary(op==='project');
  payload=encode(data);show();
  if(op==='project')payload=JSON.stringify({format:'sancak/1',name:clipTitle,category,ease:take.ease,pose:snapshot(),at:Math.round(f),studio:{marks,range:lastRange,curve:timing.c,kimodo:recipes5.get(take.clip)},glb:payload});
 }
 const result=await send(op,payload,op==='bvh'?'Darbe':take.name);
 if(op==='balance'){
  if(!result.com?.length)throw Error('Merkez hesaplanamadı.');
  view.com(result.com);pathOn=true;notify('Ağırlık izi • '+result.segments+' bölüm, '+result.com.length+' kare');
  $('balance').replaceChildren(icon('scale'),document.createTextNode('Merkez izini gizle'));
 }else{
  if(op==='project')dirty(false);
  if(['rig','blend','ragdoll'].includes(op)){
   saved=result.path;$('open').disabled=false;
   $('job').textContent=(result.controls?result.controls+' kontrol kemiği • ':result.bodies?result.bodies+' fizik gövdesi • ':'')+result.name;
  }
  notify((op==='fbx'?'FBX geri okundu ve doğrulandı':'Kaydedildi')+' • '+result.name);
 }
 return result;
}
for(const [id,mode] of Object.entries({fbx:'fbx',glb:'glb',save:'project',bvh:'bvh',exportBvh:'bvh',rig:'rig',blend:'blend',ragdoll:'ragdoll',balance:'balance'})){
 bind(id,()=>{if(mode==='balance'&&pathOn){clearCom();return}work(mode==='fbx'?'FBX oluşturuluyor ve doğrulanıyor…':'İşleniyor…',()=>job(mode))});
}
bind('open',()=>send('open',saved).catch(e=>notify(e.message,true)));
async function importData(buf,filename){
 const extension=filename.split('.').at(-1).toLowerCase();let proj=null;
 if(extension==='sancak'){
  proj=JSON.parse(new TextDecoder().decode(buf));
  if(proj.format!=='sancak/1'||!Array.isArray(proj.pose))throw Error('Geçersiz proje');
  buf=binary(proj.glb);
 }
 if(!['fbx','glb','sancak'].includes(extension))throw Error('FBX, GLB veya .sancak dosyası seç.');
 const next=extension==='fbx'?fbx(buf):await decode(buf);
 if(next.animations.some(a=>!Number.isFinite(a.duration)||a.duration>600))throw Error('Bir klip 10 dakikayı geçiyor veya zaman bilgisi geçersiz.');
 const sk=skeleton(next.scene);
 const names=sk?.bones.map(b=>b.name)||[];
 const compatible=names.includes('spine_03')&&names.includes('thigh_l')||names.some(n=>/^(mixamorig[:_]?)?Hips$/i.test(n));
 if(proj)for(const entry of proj.pose){
  if(!Array.isArray(entry)||typeof entry[0]!=='string'||!Array.isArray(entry[1])||entry[1].length>18001||entry[1].some((k,i)=>!Number.isInteger(k.f)||k.f<0||k.f>18000||i>0&&k.f<=entry[1][i-1].f||!Array.isArray(k.v)||k.v.length!==3||!k.v.every(Number.isFinite)))throw Error('Geçersiz poz');
 }
 models.local=[filename.slice(0,64),names.includes('head_leaf')&&names.includes('ball_leaf_l')?'kinemiq':compatible?'human':'',null];
 $('models').querySelector('option[value=local]')?.remove();$('models').add(new Option(models.local[0],'local'));
 modelId='local';category=proj&&Object.hasOwn(library,proj.category)?proj.category:models.local[1];
 $('models').value=modelId;$('search').value='';filter='all';syncFilter();
 await choose(next.animations.length?'@0':'rest',next);
 if(proj){
  if(['linear','hold','smooth'].includes(proj.ease))take.ease=$('ease').value=proj.ease;
  const p=proj.studio;recall5(p?.kimodo);
  if(p?.range?.length===2&&Array.isArray(p.range)&&p.range.every(Number.isInteger))setRange(...p.range);
  if(Array.isArray(p?.marks))marks=p.marks.slice(0,18001).filter(i=>Number.isInteger(i)&&i>=0&&i<=length());
  if(Array.isArray(p?.curve)&&p.curve.length===4&&p.curve.every(x=>Number.isFinite(x)&&x>=0&&x<=1)&&p.curve[1]<=p.curve[3]){timing.c=p.curve.slice();$('preset').value='';timing.draw()}
  invalidate3();take.keys=new Map(proj.pose);clipTitle=String(proj.name);seek(Number(proj.at)||0);updateStats();
 }
}
bind('import',()=>{if(sim)leaveSim();if(confirmChange())$('files').click()});
function openFile(file){
 if(!file||busy)return;
 work('Dosya açılıyor…',async()=>{
  if(file.size>128*1024*1024)throw Error('128 MB sınırı aşıldı.');
  try{await importData(await file.arrayBuffer(),file.name)}catch(err){if(take)show();throw err}
 });
}
$('files').onchange=()=>{const file=$('files').files[0];$('files').value='';openFile(file)};
window.addEventListener('dragover',e=>{e.preventDefault();e.dataTransfer.dropEffect='copy'});
window.addEventListener('drop',e=>{
 e.preventDefault();
 if(!e.dataTransfer.files.length||busy||!confirmChange())return;
 if(sim)leaveSim();
 openFile(e.dataTransfer.files[0]);
});
async function simulate(){
 const s=await fall(Number($('power').value),$('impact').value);
 if(sim)view.release(sim.scene);
 setGraph(false);clearAnalysis();sim=s;clearCom();view.setRoot(s.scene,true);updateStats();seek(0);play(true);
}
function leaveSim(){
 play(false);view.release(sim.scene);sim=null;take.reset();view.setRoot(take.root);updateStats();seek(0);
}
$('power').oninput=()=>$('powerOut').textContent=$('power').value;
bind('simStart',()=>work('Darbe simüle ediliyor…',simulate));bind('return',leaveSim);
function measure(text,warn=false){
 $('measure').textContent=text;$('measure').classList.toggle('warn',warn);
}
function clearTrail(){
 pathTrace?.dispose();pathTrace=null;
 $('trail').classList.remove('selected');$('trail').replaceChildren(icon('waypoints'),document.createTextNode('İzi göster'));
 view.dirty=true;
}
function clearAnalysis(){
 clearTrail();hitFrames=[];bands=[];$('deflect').disabled=$('jumpHit').disabled=true;$('probeState').textContent='';
 measure('Giriş ve Çıkış ile kare aralığını belirle.');
}
function setRange(start,end){
 const n=take.length;
 const a=T.MathUtils.clamp(Math.round(start)||0,0,n-1);
 const b=T.MathUtils.clamp(Math.round(end)||n,a+1,n);
 lastRange=[a,b];$('span4').textContent=a+' – '+b;$('a3').value=a;$('b3').value=b;$('a3').max=n-1;$('b3').max=n;
 $('inF').value=a;$('outF').value=b;$('inF').max=n-1;$('outF').max=n;drawTimeline();
}
function changeRange(a,b){clearAnalysis();setRange(a,b);show()}
for(const i of ['inF','outF'])$(i).onchange=()=>changeRange(+$('inF').value,+$('outF').value);
bind('markA',()=>changeRange(Math.round(f),lastRange[1]));
bind('markB',()=>changeRange(Math.min(lastRange[0],Math.round(f)-1),Math.max(1,Math.round(f))));
bind('allFrames',()=>changeRange(0,length()));
$('gain').oninput=()=>$('filterVal').textContent=$('gain').value+'%';
function autoFrame(){
 if(!sim&&take&&(rig||Inspect.weapons(take).blades.length)){view.pivot.updateMatrixWorld(true);Inspect.fit(take,view)}
}
function getTip(){return take.bones.find(b=>b.name===$('tips').value)}
function tipUI(){
 $('pin').disabled=!getTip();$('autopin').disabled=!/foot|ankle/i.test(getTip()?.name||'');
}
$('tips').onchange=tipUI;$('track').onchange=()=>{clearTrail();show()};
function resetLab(){
 clearAnalysis();setRange(0,take.length);$('stretch').value='1';
 const tips=$('tips'),track=$('track');tips.replaceChildren();track.replaceChildren();
 const hasBlade=Inspect.weapons(take).blades.length>0;
 $('cine').disabled=!hasBlade;
 $('scan').disabled=!hasBlade;$('scan').title=hasBlade?'İşaretli aralığın tüm karelerinde kesişimleri denetle':'Ayrı bıçak ağı gerekiyor';
 if(hasBlade)track.add(new Option('Kılıç ucu','$blade'));
 track.add(new Option('Seçili kemik','$joint'));
 for(const b of Lab.tips(take)){
  const side=/left|_l$/i.test(b.name)?'Sol':'Sağ',limb=/foot|ankle/i.test(b.name)?'ayak':'el';
  for(const select of [tips,track])select.add(new Option(side+' '+limb,b.name));
 }
 if(!tips.options.length)tips.add(new Option('Uygun eklem yok',''));
 tips.disabled=!getTip();tipUI();
}
function toggleTrail(){
 play(false);
 if(pathTrace){clearTrail();measure('Hareket izi kapatıldı.');show();return}
 const id=$('track').value,target=id==='$joint'?bone:take.bones.find(b=>b.name===id);
 if(!target&&id!=='$blade')throw Error('Önce bir kemik seç.');
 try{
  pathTrace=Inspect.trail(take,target,...lastRange);view.scene.add(pathTrace.group);
  $('trail').classList.add('selected');$('trail').replaceChildren(icon('eye-off'),document.createTextNode('İzi gizle'));
  measure('En yüksek hız ≈ '+pathTrace.speed.toFixed(2).replace('.',',')+' m/sn · '+pathTrace.at+'. kare');
 }finally{show()}
}
bind('trail',()=>work('Hareket izi çıkarılıyor…',toggleTrail));
function nextHit(){
 if(hitFrames.length){play(false);seek(hitFrames.find(x=>x>f)??hitFrames[0])}
}
bind('jumpHit',nextHit);
async function scan(){
 try{
  hitFrames=await Inspect.sweep(take,...lastRange,(i,n)=>$('waiting').textContent='Kılıç teması · '+i+' / '+n);
  const n=hitFrames.length,span=lastRange[1]-lastRange[0]+1;
  $('deflect').disabled=$('jumpHit').disabled=!n;$('probeState').textContent=n+' / '+span;
  measure(n?n+' karede temas · Sağ okla sıradakine git.':span+' kare tarandı · Bıçak teması bulunmadı.',n>0);
  if(n)seek(hitFrames[0]);
  return hitFrames;
 }finally{show()}
}
bind('scan',()=>work('Kılıç temasları aranıyor…',scan));
async function processLab(id){
 if(sim||!take)return;
 const [a,b]=lastRange;
 let delta,extra='';
 try{
  switch(id){
   case 'pin':case 'autopin':delta=Lab.plant(take,getTip(),a,b,id==='autopin');break;
   case 'deflect':delta=await Inspect.deflect(take,hitFrames,n=>$('waiting').textContent='Kol açısı sınanıyor · '+n);break;
   case 'ground':delta=Lab.ground(take,a,b);break;
   case 'smooth':delta=Lab.smooth(take,$('part').value==='joint'?bone:null,a,b,+$('gain').value/100);break;
   case 'reduce':delta=Lab.reduce(take,+$('tolerance').value);break;
   case 'cut':delta=Lab.cut(take,a,b,+$('stretch').value);break;
   case 'append':{
    const other=await sourceFor($('successor').value,model);
    extra=other.title;delta=Lab.append(take,other.clip,+$('overlap').value);break;
   }
   default:throw Error('Geçersiz işlem');
  }
  edit();take.keys.clear();take.setClip(delta.clip);
  if(extra){clipTitle=(clipTitle+'  +  '+extra).slice(-92);take.name='Sancak-Dizi'}
  bands=delta.blocks||[];
  if(['cut','append'].includes(id)){marks=[];setRange(0,take.length);$('stretch').value='1'}
  if(id==='append'||id==='cut')autoFrame();
  renderList();updateStats();seek(delta.at??(id==='cut'?0:f));measure(delta.msg,delta.peak>.012&&id!=='reduce');
  $('status').textContent=delta.msg+'   ·   Ctrl + Z geri alır';
  return delta;
 }finally{show()}
}
for(const id of ['pin','autopin','deflect','ground','smooth','reduce','cut','append'])bind(id,()=>work('Hareket hesaplanıyor…',async()=>{
 await pause(20);return processLab(id);
}));

let abortMovie=false,collecting=false;
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&collecting)abortMovie=true});
bind('mp4',()=>work('Video hazırlanıyor…',exportMovie));
bind('cine',()=>work('Kamera yolu hazırlanıyor…',()=>exportMovie(true)));
async function exportMovie(cinematic=false){
 if(!take||sim)throw Error('Önce karaktere dön.');
 const [a,b]=lastRange,total=b-a;
 if(total<1)throw Error('En az bir karelik aralık seç.');
 const camera=view.camera.clone(),before=f,oldAspect=camera.aspect;
 camera.aspect=16/9;
 if(oldAspect>camera.aspect)camera.fov=2*T.MathUtils.radToDeg(Math.atan(Math.tan(T.MathUtils.degToRad(camera.fov)*.5)*oldAspect/camera.aspect));
 camera.updateProjectionMatrix();
 let path;
 try{path=cinematic?cameraPath(take,camera,a,b):null}finally{take.sample(before)}
 const render=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});
 const canvas=document.createElement('canvas');canvas.width=1920;canvas.height=1080;
 const ctx=canvas.getContext('2d',{alpha:false});
 const sample=cinematic?document.createElement('canvas'):canvas;
 if(cinematic){sample.width=1920;sample.height=1080}
 const paint=sample.getContext('2d',{alpha:false});
 const sky=ctx.createRadialGradient(867,424,20,866,430,1195);
 sky.addColorStop(0,'#566574');sky.addColorStop(.7,'#26323f');sky.addColorStop(1,'#141f2c');
 render.setSize(1920,1080,false);render.shadowMap.enabled=true;render.shadowMap.type=view.renderer.shadowMap.type;
 render.toneMapping=view.renderer.toneMapping;render.toneMappingExposure=view.renderer.toneMappingExposure;
 const overlays=[guide.ghosts,view.diagram,view.dot,view.gizmo,view.indicator,pathTrace?.group,handles.control.getHelper()].filter(Boolean);
 const visible=overlays.map(x=>x.visible);overlays.forEach(x=>x.visible=false);
 let started=false;
 try{
  abortMovie=false;collecting=true;
  await send('videoBegin',String(total),take.name+(cinematic?'-Takip':''));started=true;
  for(let i=0;i<total;i++){
   if(abortMovie)throw Error('Video kaydı iptal edildi.');
   if(path){camera.position.copy(path[i].position);camera.lookAt(path[i].aim)}
   const samples=path?5:1;
   for(let j=0;j<samples;j++){
    const t=T.MathUtils.clamp(a+i+(path?(j-2)*.03:0),a,b);
    take.sample(t);render.render(view.scene,camera);
    paint.fillStyle=sky;paint.fillRect(0,0,1920,1080);paint.drawImage(render.domElement,0,0);
    if(path){ctx.globalAlpha=1/(j+1);ctx.drawImage(sample,0,0)}
   }
   const jpeg=canvas.toDataURL('image/jpeg',.975);
   await send('videoFrame',jpeg.slice(jpeg.indexOf(',')+1));
   $('waiting').textContent='1080p · '+(i+1)+' / '+total+'    ·    Esc ile iptal';
  }
  collecting=false;$('waiting').textContent='MP4 kodlanıyor ve doğrulanıyor…';
  const out=await send('videoEnd');started=false;
  notify('MP4 hazır · '+out.name);return out;
 }finally{
  collecting=false;
  if(started)await send('videoCancel').catch(()=>{});
  overlays.forEach((x,i)=>x.visible=visible[i]);
  render.dispose();render.forceContextLoss();seek(before);
 }
}
// The rig editor uses the same Take, undo stack, coordinates and export path as the clip tools.
let memory=null,rig=null,analysis=null,dragPoint=null,marks=[],ab=null,archive=false,activeFile='',stageOpen=false,toolPage='support';
const guide=new Guides(view),timing=new Timing();
for(let i=0;i<12;i++){
 const k=el('button');k.onclick=()=>{if(!busy&&!sim&&!dragPoint){play(false);seek(+k.dataset.frame)}};
 $('knots').append(k);
}
const chosen=id=>$(id).classList.contains('selected');
const select3=()=>Number($('part3').value)||0;
const activeRig=()=>stageOpen&&!sim&&!!rig;
const note3=(s,w=false)=>{$('result3').textContent=s;$('result3').classList.toggle('warn',w)};
const guideHint=()=>note3(!rig?'Nokta ile pozlama için insan iskeleti gerekiyor. Zaman eğrisi diğer kliplerde de çalışır.':
 toolPage==='support'?'Noktayı sürükle. Mavi sol, turuncu sağ tarafı gösterir. Denge tahminidir.':
 toolPage==='poses'?'Karıştır, poz panosunu bu kareye uygular. Arayı doldururken Zaman sekmesindeki eğri kullanılır.':
 toolPage==='inertia'?'Hareketi takip eden bölgeyi seç. Sönüm arttıkça salınım azalır.':
 'Mavi ve turuncu tutamaçları sürükle. Eğimin arttığı yerde hareket hızlanır.');
function init3(){
 for(const id of ['dx','dy','dz'])$(id).value=0;
 guide.release();analysis=null;marks=[];rig=Body.describe(take);
 $('report4').textContent='Hazır · Ctrl + Z ile geri alabilirsin.';$('report4').classList.remove('warn');
 $('grip4').disabled=$('load4').disabled=$('probe4').disabled=!rig;
 for(const key of ['path3','trace3','shadows'])$(key).classList.remove('selected');
 $('part3').replaceChildren();$('points').replaceChildren();
 for(const [i,dot] of (rig?.dots||[]).entries()){
  $('part3').add(new Option(dot.name,String(i)));
  const b=el('button');b.title=dot.name+' · Sürükle';b.ariaLabel=dot.name;
  b.className=dot.type==='pole'?'':'big';
  b.style.setProperty('--dot',dot.side?(dot.side.i?'#ffb674':'#87bdff'):'#87f2dc');
  b.onpointerdown=e=>startDot(i,e,b);
  b.onpointermove=e=>moveDot(e,b);
  b.onpointerup=e=>finishDot(e,b,true);
  b.onpointercancel=b.onlostpointercapture=e=>finishDot(e,b,false);
  $('points').append(b);
 }
 if(rig)$('part3').value='6';
 $('stance').value='auto';
 for(const id of ['scope','part3','nudge','puppet','support3','trace3','stance','equilibrium','ballistic','air','spring','memorize','tween','path3'])$(id).disabled=!rig;
 $('blendPose').disabled=!rig||!memory;$('balanceView').hidden=!rig;
 $('compare3').disabled=true;
 guideHint();invalidate3();
}
function invalidate3(){
 analysis=null;guide.invalidate();
}
function scan3(){
 if(rig&&!analysis&&take.length<=3600){
  try{analysis=Body.scan(take,rig)}finally{take.sample(f,preview)}
 }
 return analysis;
}
function refresh3(){
 const visible=activeRig();
 $('studio').inert=!!sim;
 $('assistTools').hidden=!visible;$('overlay').hidden=!visible;$('hint').hidden=visible;
 $('points').hidden=!visible||!chosen('puppet')||!!ab;
 $('points').style.display=$('points').hidden?'none':'';
 $('legend3').hidden=true;
 if(visible&&!ab)scan3();
 const shadow=stageOpen&&!sim&&!ab&&!playing&&!dragPoint&&chosen('shadows');
 if(shadow){
  const offset=+$('offset').value;
  guide.shadow(take,f,offset,preview);
  $('legend3').hidden=false;
  $('legend3').innerHTML='<span>−'+offset+' kare</span>　<b>+'+offset+' kare</b>';
 }else guide.ghosts.visible=false;
 if(ab){
  $('legend3').hidden=false;$('legend3').innerHTML='<b>ÖNCEKİ HÂL</b>';
  $('overlay').hidden=true;
 }
 $('compare3').disabled=!undo.length||!!sim;
 guide.dirty=true;view.dirty=true;
}
function refreshOverlay(){
 if(!activeRig()||ab||!guide.dirty||collecting)return;
 guide.draw(rig,analysis,f,select3());guide.dirty=false;
}
view.controls.addEventListener('change',()=>guide.dirty=true);
new ResizeObserver(()=>guide.dirty=true).observe($('viewport'));
function startDot(i,e,b){
 if(e.button!==0||busy||sim||ab||dragPoint||!activeRig())return;
 e.preventDefault();play(false);$('part3').value=String(i);seek(Math.round(f));
 const dot=rig.dots[i],pos=Body.pos(dot.b),camera=view.camera;
 const normal=camera.getWorldDirection(new T.Vector3());
 const rect=$('plane3').getBoundingClientRect(),plane=new T.Plane().setFromNormalAndCoplanarPoint(normal,pos);
 const ray=new T.Raycaster();
 const hit=evt=>{
  ray.setFromCamera(new T.Vector2(2*(evt.clientX-rect.left)/rect.width-1,1-2*(evt.clientY-rect.top)/rect.height),camera);
  return ray.ray.intersectPlane(plane,new T.Vector3());
 };
 const origin=hit(e);if(!origin)return;
 dragPoint={id:e.pointerId,b,hit,dot,origin,delta:new T.Vector3()};
 view.controls.enabled=false;document.body.classList.add('dragPoint');
 if(e.isTrusted)b.setPointerCapture(e.pointerId);
 refresh3();
}
function moveDot(e,b){
 const d=dragPoint;
 if(!d||d.b!==b||e.pointerId!==d.id)return;
 const p=d.hit(e);if(!p)return;
 d.delta.copy(p).sub(d.origin).clampLength(0,.65);
 take.sample(f);Body.pose(rig,d.dot,d.delta,chosen('scope'));
 guide.dirty=true;view.dirty=true;
 $('status').textContent=d.dot.name+'  ·  '+(100*d.delta.length()).toFixed(1).replace('.',',')+' cm  ·  Esc vazgeç';
}
function finishDot(e,b,save){
 const d=dragPoint;if(!d||d.b!==b||e.pointerId!==d.id)return;
 dragPoint=null;document.body.classList.remove('dragPoint');view.controls.enabled=true;
 if(b.hasPointerCapture(d.id))b.releasePointerCapture(d.id);
 if(save&&d.delta.length()>.001)apply3('pose',d.delta);else seek(f);
}
function apply3(id,delta){
 if(busy||sim||ab||dragPoint)return;
 play(false);const at=Math.round(f),[a,b]=lastRange,weight=+$('mix3').value/100;
 let result;
 try{
  if(!rig&&id!=='warp')throw Error('İnsan iskeleti seç.');
  switch(id){
   case 'pose':result=Body.brush(take,rig,rig.dots[select3()],delta,at,+$('width3').value,chosen('scope'));break;
   case 'equilibrium':result=Body.balance(take,rig,a,b,weight,$('stance').value);break;
   case 'ballistic':result=Body.ballistic(take,rig,a,b,weight);break;
   case 'spring':result=Body.follow(take,rig,a,b,weight,$('lagTarget').value,+$('stiffness').value,+$('damping').value);break;
   case 'blendPose':result=Body.blendPose(take,rig,memory,at,$('region').value,weight,+$('width3').value);break;
   case 'tween':result=Body.tween(take,rig,a,b,$('region').value,timing.c,weight);break;
   case 'warp':result=Body.retime(take,a,b,timing.c,weight);break;
   default:throw Error('İşlem bulunamadı.');
  }
  edit();take.keys.clear();take.setClip(result.clip);
  if(id==='pose'||id==='blendPose')marks=[...new Set([...marks,at])];
  if(id==='warp')marks=marks.map(x=>{
   if(x<=a||x>=b)return x;
   let n=a;while(n<b&&result.map(n)<x)n++;
   return n;
  });
  if(id==='ballistic'){$('trace3').classList.add('selected');autoFrame()}
  renderList();updateStats();note3(result.msg);$('status').textContent=result.msg+'  ·  Ctrl + Z geri alır';
  return result;
 }catch(e){
  note3(e.message,true);$('status').textContent=e.message;if(test)throw e;
 }finally{seek(result?.at??at)}
}
function before3(){
 if(!undo.length||busy||sim||ab||dragPoint)return;
 play(false);ab=stateOfTake();const prior=undo.at(-1);
 take.setClip(prior.clip);take.keys=new Map(prior.keys);take.ease=prior.ease;
 seek(Math.min(f,take.length));
}
function after3(){
 if(!ab)return;
 const previous=ab;ab=null;take.setClip(previous.clip);take.keys=new Map(previous.keys);take.ease=previous.ease;
 seek(previous.at);
}
$('compare3').onpointerdown=e=>{if(e.button===0){if(e.isTrusted)e.currentTarget.setPointerCapture(e.pointerId);before3()}};
$('compare3').onlostpointercapture=$('compare3').onpointerup=$('compare3').onpointercancel=after3;
window.addEventListener('blur',()=>{after3();if(dragPoint)finishDot({pointerId:dragPoint.id},dragPoint.b,false)});
for(const id of ['puppet','support3','trace3','path3','scope','shadows'])bind(id,()=>{
 $(id).classList.toggle('selected');if(!stageOpen)tab('studio');show();
});
bind('memorize',()=>{
 if(!rig||sim)return;
 play(false);seek(Math.round(f));
 memory=Body.remember(take,rig,f);$('memoryLabel').textContent=f+'. kare';$('blendPose').disabled=false;
 note3('Poz kopyalandı. Hedef kareye git, bölgeyi ve etkiyi seçip Karıştır düğmesine bas.');
});
for(const id of ['equilibrium','ballistic','spring','warp','tween','blendPose'])bind(id,()=>apply3(id));
bind('nudge',()=>{
 const delta=new T.Vector3(...['dx','dy','dz'].map(k=>T.MathUtils.clamp(Number($(k).value)||0,-50,50)/100));
 if(!delta.length())return note3('X, Y veya Z için santimetre cinsinden bir değer gir.',true);
 apply3('pose',delta);
});
$('stance').onchange=$('part3').onchange=$('offset').onchange=()=>{guide.invalidate();show()};
bind('air',()=>{
 const range=scan3()?.flights[0];
 if(!range){note3('Uçuş bulunamadı. Giriş ve çıkış karelerini elle seçebilirsin.',true);return}
 play(false);changeRange(...range);$('trace3').classList.add('selected');seek(Math.round((range[0]+range[1])/2));
 note3('Tahmini uçuş · '+range.join(' – ')+' · kalkış ve inişi kontrol et.');
});
bind('from3',()=>$('markA').click());bind('to3',()=>$('markB').click());bind('entire',()=>$('allFrames').click());
$('a3').onchange=$('b3').onchange=()=>changeRange(+$('a3').value,+$('b3').value);
for(const [id,out] of [['mix3','mixVal'],['stiffness','stVal'],['damping','dampVal']])$(id).oninput=()=>$(out).textContent=(id==='mix3'?'%':'')+$(id).value;
function page3(name){
 toolPage=name;
 for(const btn of document.querySelectorAll('[data-page]')){
  const on=btn.dataset.page===name;
  $(btn.dataset.page).hidden=!on;btn.classList.toggle('selected',on);
 }
 guideHint();guide.dirty=true;timing.draw();
}
for(const bt of document.querySelectorAll('[data-page]'))bt.onclick=()=>page3(bt.dataset.page);
function contacts3(g,px,h,fill){
 if(!analysis||!activeRig())return;
 const y=h-(h-31)*.25;
 for(const side of [0,1]){
  const mask=1<<side;
  let start=-1;
  for(let i=0;i<=analysis.masks.length;i++){
   if((analysis.masks[i]&mask)&&start<0)start=i;
   if(!(analysis.masks[i]&mask)&&start>=0){
    fill(side?'#ecaa67':'#75b3fb',px(start),y+(side?2:-7),Math.max(2,px(Math.min(length(),i))-px(start)),5);
    start=-1;
   }
  }
 }
 for(const i of [...marks,...[...take.keys.values()].flatMap(list=>list.map(k=>k.f))]){g.save();g.translate(px(i),y);g.rotate(Math.PI/4);fill('#fff',-4,-4,8,8);g.restore()}
}
function displayArchive(){
 $('filters').hidden=archive;
 $('listTakes').classList.toggle('selected',archive);$('listClips').classList.toggle('selected',!archive);
 if(!archive)return;
 const box=$('clips'),q=$('search').value.toLocaleLowerCase('tr');
 box.replaceChildren();let last='',n=0;
 for(const file of collection){
  if(!(file.group+' '+file.name+' '+file.id).toLocaleLowerCase('tr').includes(q))continue;
  if(last!==file.group){const head=el('div',file.group.toLocaleUpperCase('tr'));head.className='groupTitle';box.append(head);last=file.group}
  const btn=el('button');btn.title=file.name;btn.dataset.take=file.id;
  btn.classList.toggle('selected',activeFile===file.id);
  btn.append(icon(file.group==='Bozova'?'person-standing':'swords'),el('span',file.name),el('small',(file.frames/30).toFixed(1)+' sn'));
  btn.onclick=()=>{if(!sim&&!busy&&confirmChange())work('Talim açılıyor…',()=>openTake(file))};
  box.append(btn);n++;
 }
 if(!n)box.append(el('p','Eşleşen talim yok.'));
 $('total').textContent=n+' talim';
}
async function openTake(file){
 const res=await fetch('../Outputs/Seri01/'+file.file+'.sancak');
 if(!res.ok)throw Error('Talim dosyası bulunamadı.');
 const q=$('search').value;
 await importData(await res.arrayBuffer(),file.name+'.sancak');
 activeFile=file.id;archive=true;clipTitle=file.name;$('search').value=q;renderList();updateStats();seek(f);
}
for(const id of ['listClips','listTakes'])bind(id,()=>{archive=id==='listTakes';$('search').value='';renderList()});

const prefs4={eco:[24,.8],balanced:[30,1],high:[60,1.5]};
let fps4=30;
function setPreview4(mode){
 if(!Object.hasOwn(prefs4,mode))mode='balanced';
 const [fps,cap]=prefs4[mode];fps4=fps;
 $('profile4').value=mode;view.renderer.setPixelRatio(Math.min(devicePixelRatio,cap));view.dirty=true;
 if(!test)localStorage.setItem('preview4',mode);
}
setPreview4(test?'balanced':localStorage.getItem('preview4'));
$('profile4').onchange=e=>setPreview4(e.target.value);
$('mix4').oninput=e=>$('gain4').textContent='%'+e.target.value;
bind('in4',()=>changeRange(Math.round(f),lastRange[1]));
bind('out4',()=>changeRange(Math.min(lastRange[0],Math.round(f)-1),Math.max(1,Math.round(f))));
bind('all4',()=>changeRange(0,length()));
bind('load4',()=>$('source4').click());
$('source4').onchange=e=>{
 const file=e.target.files[0];e.target.value='';
 if(file)apply4('capture',file);
};
bind('grip4',()=>apply4('grip'));
bind('thin4',()=>apply4('thin'));
bind('probe4',checkProximity4);
function checkProximity4(){
 return work('Kılıç ve gövde taranıyor…',async()=>{
  let at=f;
  try{
   if(!take||sim||ab)throw Error('Önce karaktere dön.');
   const tools=await import('./atelier.js');
   const result=await tools.proximity(take,rig,lastRange,send);
   hitFrames=result.frames;at=result.at;
   $('jumpHit').disabled=!hitFrames.length;$('deflect').disabled=true;
   $('probeState').textContent='Yaklaşık temas · Kesin kontrol için ağı tara.';
   report4(result.msg,!!hitFrames.length);return result;
  }catch(e){report4(e.message,true);throw e}
  finally{if(take&&!sim)seek(at)}
 });
}
function report4(msg,warn=false){
 $('report4').textContent=msg;$('report4').classList.toggle('warn',warn);
 $('status').textContent=msg;
}
async function apply4(op,file){
 return work('Hareket işleniyor…',async()=>{
  const at=Math.round(f);
  let result;
  try{
   if(!take||sim||ab)throw Error('Önce karaktere dön.');
   const tools=await import('./atelier.js');
   if(op==='capture')result=await tools.mocap(take,rig,lastRange,at,+$('mix4').value/100,file,s=>$('waiting').textContent=s);
   else if(op==='grip')result=tools.grip(take,rig,lastRange,at,+$('lead4').value,$('share4').checked);
   else result=await tools.thin(take);
   if(op!=='thin'||result.after<result.before){
    edit();take.keys.clear();take.setClip(result.clip);
    if(op==='capture')marks=[...new Set([...marks,result.at])];
    renderList();updateStats();if(op!=='thin')autoFrame();
   }
   report4(result.msg,!!result.miss);return result;
  }catch(e){report4(e.message,true);throw e}
  finally{if(take&&!sim)seek(result?.at??at)}
 });
}
function limitHistory(){
 let bytes=0;const seen=new Set();
 for(let i=undo.length-1;i>=0;i--){
  const entry=undo[i];
  if(!seen.has(entry.clip)){
   seen.add(entry.clip);
   for(const track of entry.clip?.tracks||[])bytes+=track.values.byteLength+track.times.byteLength;
  }
  for(const [,keys] of entry.keys)bytes+=160*keys.length;
  if(i<undo.length-1&&(bytes>64*1024*1024||undo.length-i>40)){undo.splice(0,i+1);break}
 }
}
let last=performance.now(),next4=0;
function tick(t){
 if(playing&&!busy&&t<next4-.6){requestAnimationFrame(tick);return}
 const dt=Math.min((t-last)/1000,.125);last=t;
 if(playing&&take&&!busy){
  const period=1000/fps4;
  next4=next4<t-period?t+period:next4+period;
  let n=f+dt*30*Number($('speed').value);
  if(n>=length()){if(loop)n%=length();else{n=length();play(false)}}
  seek(n);
 }
 const active=playing||view.dirty||guide.dirty&&stageOpen;
 view.render(f);refreshOverlay();
 if(active&&!busy)requestAnimationFrame(tick);
 else setTimeout(()=>requestAnimationFrame(tick),document.hidden?180:42);
}
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function shot(name){
 await pause(450);view.dirty=true;view.render(f);await pause(200);await send('capture','',name);
}
import {examples,transfer,swordLayer} from './kimodo.js';
const suite5=test?.startsWith('qa55');
const recipes5=new WeakMap();
function recall5(v){
 if(!v||v.model!=='soma-rp-1.1-q8' || typeof v.prompt!=='string'||v.prompt.length>280||v.prompt.trim().length<3)return;
 if(!Number.isInteger(v.seed)||v.seed<0||v.seed>2147483647)return;
 for(const [k,id] of Object.entries({frames:'duration5',steps:'steps5',profile:'profile5',root:'root5'}))
  if(!Array.from($(id).options).some(o=>o.value===String(v[k])))return;
 const {model,prompt,frames,steps,profile,root,seed}=v;
 recipes5.set(take.clip,{model,prompt,frames,steps,profile,root,seed});
 $('example5').value=Object.keys(examples).find(k=>examples[k]===prompt)||'custom';
 for(const [id,value] of Object.entries({prompt,steps,profile,root,seed,duration:frames}))$(id+'5').value=String(value);
}
function example5(){
 const key=$('example5').value;
 $('prompt5').value=examples[key]||'';
 if(key!=='custom')$('seed5').value=key==='lift'?'115':'42';
 $('info5').classList.remove('warn');
 $('info5').textContent=key==='swing'?'Bozova • Kılıç için Kimodo adımı + V4 savuruşu':key==='lift'?'Kimodo · sağ kolu kaldırma':'Kimodo · '+(key==='custom'?'Komutunu yaz':'Hazır hareket komutu');
 if(key==='custom')$('prompt5').focus();
}
$('example5').onchange=example5;
$('prompt5').oninput=()=>{if($('prompt5').value!==examples[$('example5').value])$('example5').value='custom'};
if(!test||test==='qa7101')$('example5').value='walk';
if(test==='qa5590')$('example5').value='swing';
example5();
bind('reset5',example5);
const pretty5=v=>(v/1024).toLocaleString('tr-TR',{maximumFractionDigits:1})+' GB';
async function system5(){
 $('make5').disabled=true;
 try{
  const sys=await send('system5');sys.ready=sys.ready&&await send('engineReady');
  $('ready5').textContent=sys.ready?'YEREL · HAZIR':'KURULUM GEREKLİ';
  $('ready5').classList.toggle('warn',!sys.ready);
  const available=sys.vulkan&&sys.vram?pretty5(sys.vram)+' boş VRAM':'CPU';
  $('gpu5').textContent=available+'  /  '+pretty5(sys.ram)+' boş RAM';
  $('make5').disabled=!sys.ready;
  return sys;
 }catch(e){$('ready5').textContent='KURULUM GEREKLİ';$('gpu5').textContent=e.message}
}
bind('rescan5',system5);
const setupBox=document.createElement('details');
setupBox.style.cssText='border:1px solid #345058;background:#15252c;border-radius:7px;padding:9px;line-height:1.45';
setupBox.innerHTML='<summary style="cursor:pointer;font-weight:600;color:#83e1d7">Araçları kur ve yönet</summary><select id="package5" aria-label="Kurulacak araç" style="width:100%;margin:9px 0"></select><div id="terms5" style="font-size:12px;color:#c4d4dd"></div><div class="pair5" style="margin-top:8px"><button id="install5" class="primary">Kur</button><button id="cancelSetup5" disabled>Durdur</button></div><output id="download5" aria-live="polite" style="display:block;float:none;font-size:12px;overflow-wrap:anywhere;margin:6px 0"></output><div class="pair5"><button id="files5">İndirilenler</button><button id="termsGuide5">Lisanslar</button></div>';
$('gpu5').after(setupBox);
const packages5=[
 ['Kimodo · CPU + Vulkan','Motor pakete dahil. Modeller Hugging Face üzerinden indirilir (9,28 GB). NVIDIA ve Meta Llama 3 koşullarını Lisanslar bölümünde incele.','Kimodo doğrulandı. Kararlı yürüyüş seçip Hareket üret düğmesine bas.'],
 ['MediaPipe · Poz takibi','Google Lite modeli indirilir.','Atölye sekmesinde fotoğraf veya video seç.'],
 ['JustRigIt','Yerel rigleme sayfası GitHub üzerinden indirilir.','Aşağıdaki JustRigIt düğmesiyle aç.'],
 ['Stunt Double','Harici fizik uygulaması indirilir. Örneklerin EULA koşullarını incele.','Aşağıdaki Stunt Double düğmesiyle aç.'],
 ['FreeMoCap','CPU sürümü indirilir. Taşınabilir kurulum için 7-Zip gerekir.','FreeMoCap düğmesini kullan. 7-Zip yoksa İndirilenler klasöründen ayrıca kur.'],
 ['PoseCap · Blender','Eklenti ve MediaPipe kurulum arşivi indirilir.','İndirilenler klasörünü aç ve kılavuzdaki Blender adımlarını izle.'],
 ['FreeClipMoCap · Kaynak','Blender eklentisinin kaynak arşivi indirilir. Derleme gerekir.','İndirilenler klasöründe kaynak arşivini aç ve derleme kılavuzunu izle.'],
 ['Rigger · Blender','Yerel kaynaklardan eklenti ZIP dosyası hazırlanır.','İndirilenler içindeki rigger-sancak.zip dosyasını Blender ile kur.']
];
for(const [idx,item] of packages5.entries())$('package5').add(new Option(item[0],String(idx+1)));
const panel5=()=>{$('terms5').textContent=packages5[$('package5').selectedIndex][1];$('download5').textContent='';$('install5').textContent=$('package5').value==='1'?'Kur · 9,28 GB':$('package5').value==='8'?'Paketle':'İndir'};
$('package5').onchange=panel5;panel5();
chrome.webview.addEventListener('message',e=>{if(e.data.op==='setupProgress')$('download5').textContent=e.data.text});
$('files5').onclick=()=>send('setupFolder').catch(e=>notify(e.message,true));
$('termsGuide5').onclick=()=>send('tool5','guide').catch(e=>notify(e.message,true));
$('cancelSetup5').onclick=()=>send('setupCancel').catch(e=>notify(e.message,true));
async function install5(){
 const key=$('package5').value;
 for(const id of ['install5','package5','rescan5','make5'])$(id).disabled=true;
 $('cancelSetup5').disabled=false;$('download5').textContent='Hazırlanıyor…';
 try{
  const last=await send('setupTool',key);
  $('download5').textContent=packages5[Number(key)-1][2]+' '+last;
  return true;
 }catch(e){$('download5').textContent=e.message;return false}
 finally{
  $('cancelSetup5').disabled=true;
  for(const id of ['install5','package5','rescan5'])$(id).disabled=false;
  await system5();
 }
}
bind('install5',install5);
for(const [id,name] of Object.entries({guide5:'guide',toolStunt5:'stunt',toolRig5:'localrig',toolFree5:'freemocap'})){
 bind(id,()=>send('tool5',name).catch(e=>notify(e.message,true)));
}
async function sendRig5(fbx){
 const result=await send('rigger5',fbx.path,take.name);
 notify('Blender sahnesi hazır • '+result.name);
 return result;
}
bind('toolBlender5',()=>work('FBX ve düzenlenebilir Rigger sahnesi oluşturuluyor…',async()=>sendRig5(await job('fbx'))));
let generating5=false;
chrome.webview.addEventListener('message',e=>{
 if(e.data.op==='progress5'&&generating5)$('waiting').textContent=e.data.text;
});
function cancel5(){
 if(generating5){$('stop5').disabled=true;send('cancel5').catch(e=>log(e.message))}
}
$('stop5').onclick=cancel5;
document.addEventListener('keydown',e=>{if(e.key==='Escape')cancel5()});
let guideSword5;
async function applyWeapon5(motion,result,guided,at){
 const {blades,bodies}=Inspect.weapons(take);
 if(!blades.length||!bodies.length)return null;
 if(guided){
  if(!guideSword5){
   const r=await fetch('../Outputs/V4/Sancak-V4-Kilic.sancak');
   if(!r.ok)throw Error('V4 kılıç kaynağı bulunamadı.');
   const g=await decode(binary((await r.json()).glb));
   guideSword5=g.animations[0];view.release(g.scene);
  }
  result.clip=swordLayer(result.clip,guideSword5,motion.frames);
 }
 take.reset();
 const check=new Take(take.root,result.clip,'Denetim');
 try{
  const scan=()=>Inspect.sweep(check,0,check.length,(n,total)=>$('waiting').textContent='Bıçak ve gövde denetimi · '+n+' / '+total);
  const hits=await scan();
  let corrected=0;
  if(hits.length&&hits.length<=12){
   try{
    const changed=await Inspect.deflect(check,hits,n=>$('waiting').textContent='Kılıç açısı düzeltiliyor · '+n);
    check.setClip(changed.clip);
    if(!(await scan()).length){result.clip=changed.clip;corrected=hits.length}
   }catch(e){log('Kimodo kılıç denetimi · '+e.message)}
  }
  log('GUARD5 '+JSON.stringify({guided,total:check.length+1,contacts:hits.length,corrected}));
  return {hits:corrected?[]:hits,corrected};
 }finally{check.dispose();take.sample(at)}
}
function applyKimodo5(fixture=null){
 return work('Kimodo hazırlanıyor…',async()=>{
  const at=f;
  try{
   if(!rig||sim||ab)throw Error('Bozova gibi iki ayaklı bir insan karakteri seç.');
   const prompt=$('prompt5').value.trim(),seed=+$('seed5').value,frames=+$('duration5').value;
   if(!prompt)throw Error('Hareket açıklamasını doldur.');
   if(!Number.isInteger(seed)||seed<0||seed>2147483647)throw Error('Tohum 0 ile 2147483647 arasında olmalı.');
   if(prompt===examples.swing&&$('example5').value==='swing'&&!Inspect.weapons(take).blades.length)throw Error('Kılıç hamlesi için soldan Bozova • Kılıç seç. Silahsız karakter için diğer komutları kullanabilirsin.');
   const params={prompt,frames,steps:+$('steps5').value,seed,profile:$('profile5').value};
   generating5=true;$('stop5').hidden=false;$('stop5').disabled=false;
   const motion=fixture||await send('kimodo',JSON.stringify(params));
   const label='Kimodo · '+($('example5').value==='custom'?'Hareket':$('example5').selectedOptions[0].textContent)+' · '+motion.seed;
   $('waiting').textContent='Hareket karaktere aktarılıyor…';
   let result;
   try{result=transfer(take,rig,motion,$('root5').value==='inplace',at,label)}
   finally{take.sample(at)}
   generating5=false;$('stop5').hidden=true;
   const guided=$('example5').value==='swing'&&prompt===examples.swing;
   const report5=fixture||test==='qa5553'||test==='qa5563'?null:await applyWeapon5(motion,result,guided,at);
   edit();take.keys.clear();take.setClip(result.clip);
   recipes5.set(take.clip,{...params,root:$('root5').value,model:'soma-rp-1.1-q8'});
   clipId='generated5';take.name=clipTitle=label;marks=[];setRange(0,take.length);
   $('shadows').classList.remove('selected');$('path3').classList.remove('selected');
   updateStats();renderList();$('clips').scrollTop=0;autoFrame();seek(Math.round(take.length*.4));
   const dt=motion.metrics.reduce((a,t)=>a+t.seconds,0).toFixed(1);
   const engine=motion.metrics.at(-1)?.backend==='vk'?'Vulkan':'CPU';
   const report=engine+' · '+motion.frames+' kare · '+dt+' sn · '+result.contacts+' basış'+(motion.cache?' · Önbellek':'');
   const hitCount=report5?.hits.length||0;
   if(report5){
    hitFrames=report5.hits;
    $('deflect').disabled=$('jumpHit').disabled=!hitCount;
    $('probeState').textContent=hitCount+' / '+(take.length+1);
   }
   const note=!report5?'':hitCount?' · '+hitCount+' bıçak teması, ilk kare '+hitFrames[0]+' · Atölye’de incele':report5.corrected?' · Bıçak düzeltildi':' · Temas yok';
   $('info5').textContent=report+note;$('info5').classList.toggle('warn',!!hitCount);$('status').textContent=report+note+'   /   Ctrl + Z ile önceki klibe dön';
   log('KIMODO5 '+JSON.stringify({seed:motion.seed,frames:motion.frames,steps:motion.steps,hash:motion.motionHash,cache:motion.cache,metrics:motion.metrics,norm:motion.maxNormError,channels:result.channels,contacts:result.contacts,drift:[result.driftBefore,result.driftAfter]}));
   return {motion,result};
  }catch(e){$('info5').textContent=e.message;$('info5').classList.add('warn');throw e}
  finally{generating5=false;$('stop5').hidden=true;}
 });
}
bind('make5',()=>applyKimodo5());
tab(!test||test?.startsWith('qa7')||test?.startsWith('qa6')?'pro6':suite5?'create5':test.startsWith('qa4')?'atelier':'studio');
await work('Kılıç talimi hazırlanıyor…',async()=>{
 if(!test||test==='qa7100'||test==='qa7101'){await selectModel('jay');return}
 await selectModel('kilic');
 const i=model.animations.findIndex(clip=>clip.name==='Çelik adım · V3');
 if(i>=0){
  await choose('@'+i);setRange(63,129);$('offset').value='15';
  $('shadows').classList.add('selected');$('path3').classList.add('selected');seek(99);
 }
});
// V6 tools share V5's original project transactions. Never edit a source clip in place.
import {initFullBody} from './fullbody.js';
import {initCurves} from './curves6.js';
import {initRetarget,retarget6} from './retarget6.js';
import {initDraw} from './draw6.js';
const canEdit6=()=>!!take&&!busy&&!sim&&!ab&&!dragPoint&&!drag;
function commit6({clip,at,msg,title}){
 if(!canEdit6())throw Error('Düzenlemek için açık işlemi bitir.');
 if(!clip?.tracks.length||!Number.isFinite(clip.duration)||clip.duration<=0||clip.duration>600||clip.tracks.some(t=>!t.validate()||!t.values.every(Number.isFinite)))throw Error('Klip doğrulaması başarısız.');
 play(false);edit();take.keys.clear();take.setClip(clip);
 if(title){take.name=clipTitle=title;marks=[];setRange(0,take.length);autoFrame()}
 else marks=[...new Set([...marks,at])].sort((a,b)=>a-b);
 renderList();updateStats();seek(at);$('status').textContent=msg||'Klip aktarıldı. Ctrl + Z ile geri alabilirsin.';
}
async function setup6(){
 const common={getTake:()=>take,getBone:()=>bone,getFrame:()=>f,getRange:()=>lastRange.slice(),canEdit:canEdit6,selectBone,play,seek,edit,notify,
  get:()=>({take,rig,frame:Math.round(f),busy:!canEdit6(),camera:view.camera,range:lastRange.slice()}),commit:commit6};
 proAPI.ik6=initFullBody({...common,panel:$('ik6')});
 proAPI.graph6=initCurves({...common,panel:$('graph6')});
 proAPI.draw6=initDraw({...common,panel:$('draw6')});
 proAPI.map6=initRetarget({...common,panel:$('map6'),commit:(clip,title)=>commit6({clip,title:title||'Aktarım',at:0})});
 const bp=document.createElement('button');
 bp.textContent='Blender’da aç';
 bp.title='Etkin klibin yeni bir Blender kopyasını oluştur. Hedef iskeleti Blender’da içe aktar.';
 bp.style.cssText='width:100%;margin-top:9px;color:#8be6d9';
 bp.onclick=()=>work('Blender aktarım sahnesi hazırlanıyor…',async()=>{
  const copy=await job('blend');
  await send('open',copy.path);
 });
 $('map6').append(bp);
 for(const b of document.querySelectorAll('[data-pro]'))b.onclick=()=>{play(false);select6(b.dataset.pro)};
 $('bounds6').onclick=()=>tab('lab');
 select6('ik6');
}
await setup6();
async function qa6(){
 const assert=(v,m)=>{if(!v)throw Error(m);log('OK '+m)};
 if(test==='qa6201'){
  await selectModel('ciftel');assert(length()===60,'2 sn');
  seek(0);assert(!hit6,'Gard');seek(26);await shot('Strike');
  assert(hit6,'Temas');seek(60);assert(hit6,'Tek temas');seek(0);assert(!hit6,'Sıfırla');return;
 }
 if(test==='qa6101'){
  select6('map6');await shot('BP-Retarget');
  const copy=await job('blend');await send('open',copy.path);log(copy.name);return;
 }
 const old=take.clip;
 assert(!!rig,'İnsan iskeleti');
 for(const key of ['ik6','graph6','draw6','map6']){
  select6(key); await pause(60);
  const result=await proAPI[key].selfTest();
  log(key+' '+JSON.stringify(result));
  assert(old===take.clip,key+' kaynak klip korundu');
  await shot(key);
 }
 select6('map6');
 await proAPI.map6.open();
 const mapped=proAPI.map6.apply();
 assert(mapped.mapped>=20,'Kılıç örneği '+mapped.mapped+' kemik');await shot('Aktarim');
 restore(undo,redo);assert(take.clip===old,'Aktarım geri alındı');
 select6('ik6');
 const el=$('ik6').querySelectorAll('input[type=number]');
 el[4].value='2';$('ik6').querySelector('[data-apply]').click();
 assert(take.clip!==old,'IK arayüzden uygulandı');
 const edited=take.clip;
 restore(undo,redo);assert(take.clip===old,'IK geri al');
 restore(redo,undo);assert(take.clip===edited,'IK yinele');
 select6('draw6');proAPI.draw6.demo();
 const drawn=take.clip;
 assert(drawn!==edited,'Yol değişikliği');
 await shot('Yol');
 const avatar=await load(models.jay[2]);
 const src=new Take(avatar.scene,null,'Jay');
 const out=retarget6(take.root,take.clip,src,{mode:'scale',sourceRest:take.rest});
 assert(out.clip.tracks.length>10&&out.clip.tracks.every(t=>t.values.every(Number.isFinite)),'Bozova → Jay '+out.clip.tracks.length+' kanal');
 src.setClip(out.clip);
 for(let frame=0;frame<=src.length;frame++){
  src.sample(frame);
  if(src.bones.some(b=>!b.matrixWorld.elements.every(Number.isFinite)))throw Error('Hedef poz bozuk '+frame);
 }
 select6('graph6');selectBone(rig.sides[1].arm[2]);
 const set6=(k,v)=>{const el=$('graph6').querySelector('[data-c='+k+']');el.value=v;el.dispatchEvent(new Event('change'))};
 for(const [frame,angle] of [[64,0],[84,6],[99,-3],[120,0]]){
  set6('frame',frame);set6('angle',angle);set6('mode','auto');
 }
 set6('frame',84);set6('mode','split');set6('left',.2);set6('right',-.5);
 $('graph6').querySelector('[data-c=zoom]').click();await shot('Egriler');
 const check6=take.values(bone.name,90),bn6=bone.name;
 assert(take.keys.get(bn6)?.some(k=>k.c6),'Teğet düzenleme');
 const saved6=await job('project');
 const read6=async item=>(await fetch('../Tests/'+test+'/'+encodeURIComponent(item.name))).arrayBuffer();
 if(test==='qa6003'){
  setRange(42,162);await work('V6 video',()=>exportMovie(false));
 }
 const savedFBX=await job('fbx');
 log('FBX '+JSON.stringify(savedFBX));
 await importData(await read6(saved6),saved6.name);
 assert(take.clip.tracks.length>10,'Sancak proje geri açıldı');
 assert(take.keys.get(bn6)?.some(k=>k.c6)&&take.values(bn6,90).every((v,i)=>Math.abs(v-check6[i])<.0001),'Teğetler kayıttan döndü');
 await importData(await read6(savedFBX),savedFBX.name);
 assert(take.clip.tracks.length>10,'FBX geri açıldı');
}
var strikeTarget6,hit6=false,previous6=-1;
function strike6(){
 const active=modelId==='ciftel'&&clipId==='@0'&&!sim;
 if(strikeTarget6)strikeTarget6.visible=active;
 if(!active){previous6=-1;hit6=false;return}
 if(!strikeTarget6){
  strikeTarget6=new T.Mesh(new T.SphereGeometry(.17,32,18),new T.MeshBasicMaterial({color:0xffb451,transparent:true,opacity:.42,depthWrite:false}));
  strikeTarget6.position.set(0,1.32,1.34);view.scene.add(strikeTarget6);
 }
 if(f<=0||f<previous6)hit6=false;
 strikeTarget6.position.copy(take.root.localToWorld(new T.Vector3(0,1.32,1.34)));strikeTarget6.scale.copy(take.root.getWorldScale(new T.Vector3())); const sword=take.root.getObjectByName('SancakLongsword');
 if(!sword)return;
 const enabled=f>=24&&f<27.5;
 function contact(){
  const p=sword.worldToLocal(strikeTarget6.position.clone());
  return p.distanceTo(new T.Vector3(0,T.MathUtils.clamp(p.y,.17,1.19),0))<=.19;
 }
 if(playing&&!hit6&&previous6>=0&&previous6<27.5&&f>=24){
  for(let k=Math.max(24,previous6);k<f&&k<27.5;k+=.125){
   take.sample(k);if(contact()){hit6=true;break}
  }
  take.sample(f,preview);
 }
 if(enabled&&contact())hit6=true;
 previous6=f;
 strikeTarget6.material.color.setHex(hit6?0x4ae7bc:enabled?0xff7040:0xffb451);
 $('status').textContent='Çift el   /   '+(hit6?'İsabet':enabled?'Kesme':f<24?'Hazırlık':'Iska')+'   ·   '+(f/30).toFixed(2)+' sn';
}

const training=initCourt({moves:moves7,send,log,notify,test,
 edit:async id=>{
  if(!confirmChange())return false;
  const idx=moves7.findIndex(m=>m.id===id);
  await work('Hareket açılıyor…',async()=>{
   if(modelId!=='talim7')await selectModel('talim7');
   await choose('@'+idx);
   const m=moves7[idx];seek((m.contact?.[0]??m.hold)/2);tab('pro6');
  });return true;
 }});
bind('openCourt',async()=>{play(false);await training.open()});
requestAnimationFrame(tick);
if(!test)system5().catch(e=>log(e.message))
if(test&&!test.startsWith('qa7')&&!test.startsWith('qa6')&&!suite5&&!test.startsWith('qa31')&&!test.startsWith('qa4')){
 $('shadows').classList.remove('selected');$('path3').classList.remove('selected');
 $('offset').value='6';await choose('@0');seek(210);setRange(182,238);
}
if(test==='qa7101'){
 try{
  tab('create5');setupBox.open=true;
  if(!(await system5())?.ready)throw Error('Set up Kimodo first');
  if(!await install5()||$('make5').disabled)throw Error($('download5').textContent);
  await shot('KimodoSetup');
  $('example5').value='walk';example5();$('steps5').value='12';$('duration5').value='60';
  await applyKimodo5();
  if(clipId!=='generated5')throw Error('No generated motion');
  await job('project');
  await send('done','PASS '+test);
 }catch(e){await send('done','FAIL '+(e.stack||e))}
}else if(test==='qa7100'){
 try{
  if(!take || take.bones.length<11 || length()<=1)throw Error('Rig');
  await shot('Studio');
  await choose('walk');await shot('Walk');await job('project');
  for(let i=0;i<24;i++){seek(i*length()/24);await pause(55);await send('capture','', 'Clip'+i)}
  await send('done','PASS '+test);
 }catch(e){await send('done','FAIL '+(e.stack||e))}
}else if(test?.startsWith('qa7')){
 try{await training.test();await send('done','PASS '+test)}catch(e){await send('done','FAIL '+(e.stack||e))}
}else if(test?.startsWith('qa6')){
 try{await qa6();await send('done','PASS '+test)}catch(e){await send('done','FAIL '+(e.stack||e))}
}else if(suite5){
 try{await qaKimodo5();await send('done','PASS '+test)}
 catch(e){await send('done','FAIL '+(e.stack||e))}
}else if(test?.startsWith('qa4')){
 try{await qa4();await send('done','PASS '+test)}
 catch(e){await send('done','FAIL '+(e.stack||e))}
}else if(test==='qa3377')await testLibrary();
else if(test==='qa3390')await verify();
else if(test){
 try{await runTests();await send('done','PASS '+test)}catch(e){await send('done','FAIL '+(e.stack||e))}
}
async function qaKimodo5(){
 const check=(pass,msg)=>{if(!pass)throw Error(msg);log('OK '+msg)};
 const original=take.clip,origF=f;
 const status=await system5();
 const dry=test.startsWith('qa550');
 check(status.vulkan&&status.ram>0,'Vulkan ve bellek '+JSON.stringify(status));
 if(test==='qa5590'){
  for(const key of ['blender','stunt','localrig','freemocap','guide'])check(await send('tool5',key),'yerel araç '+key);
  check($('example5').value==='swing'&&$('seed5').value==='42'&&$('prompt5').value===examples.swing,'varsayılan hamle');
  await shot('Baslangic');
 }
 const first=test.at(-1);
 if(['2','3','4','5'].includes(first)){
  $('example5').value=({'2':'walk','3':'swing','4':'hit','5':'dodge'})[first];example5();
 }
 if(['1','2','4','5'].includes(first))await selectModel('bozova');
 if(first==='6'){$('example5').value='lift';example5();}
 const prev=take.clip;
 if(!dry)check(status.ready,'ağırlıklar hazır');
 if(!dry&&test.startsWith('qa552')){$('profile5').value='eco';$('steps5').value='40'}
 const raw=dry?await (await fetch('../Tests/qa5local/control.json')).json():null;
 if(test==='qa5563'||test.startsWith('qa558')){$('example5').value='lift';example5();}
 if(test==='qa5553')$('prompt5').value='A person steps forward with the left foot and swings a sword diagonally down with the right hand, then returns to a ready stance.';
 if(test==='qa5553'||test==='qa5563'){
  const stats=[];
  for(const seed of [42,7,43,115,318,2026,1234,284,912]){
   $('seed5').value=seed;
   const {motion}=await applyKimodo5();
   const hits=await Inspect.sweep(take,0,take.length,()=>{});
   const tip=Inspect.tip(take),hand=rig.sides[1].arm[2],u=[],v=[];
   for(let i=0;i<=take.length;i++){
    take.sample(i);
    u.push(Body.pos(hand).sub(Body.pos(rig.hip)));v.push(tip().sub(Body.pos(rig.hip)));
   }
   const span=a=>Math.max(...a.flatMap((p,i)=>a.slice(i).map(q=>p.distanceTo(q))));
   const speed=Math.max(...v.slice(1).map((p,i)=>p.distanceTo(v[i])*30));
   const at=v.slice(1).findIndex((p,i)=>p.distanceTo(v[i])*30===speed);
   const info={seed,hits:hits.length,hand:span(u),blade:span(v),speed,at};
   log('SELECT5 '+JSON.stringify(info));
   stats.push(info);restore(undo,redo);
  }
  return;
 }
 if(test.startsWith('qa557')||test.startsWith('qa558'))$('seed5').value=+test.slice(5,-1);
 const {motion,result}=await applyKimodo5(raw);
 check(take.length===motion.frames&&result.channels>=20,'SOMA aktarımı '+take.length+' kare '+result.channels+' kanal');
 const chosen=take.clip,at=f;
 const p=Body.pos(rig.sides[0].arm[2]);
 seek(1);const delta=p.distanceTo(Body.pos(rig.sides[0].arm[2]));
 check(delta>.005,'hareket değişimi '+delta);
 seek(at);restore(undo,redo);check(take.clip===prev,'geri al');restore(redo,undo);check(take.clip===chosen,'yinele');
 seek(at);await shot('Motion5');
 const samples=take.length;let below=0,top=0;
 for(let i=0;i<samples;i++){
  take.sample(i);
  for(const side of rig.sides)below=Math.min(below,Body.pos(side.toe).y,Body.pos(side.leg[2]).y);
  top=Math.max(top,Body.pos(rig.head).y);
  if(!take.bones.every(o=>o.matrixWorld.elements.every(Number.isFinite)))throw Error('İskelet sayısal hatası');
 }
 log('GROUND5 '+JSON.stringify({below,top}));
 if(Inspect.weapons(take).blades.length){
  const hits=await Inspect.sweep(take,0,take.length,()=>{});log('BLADE5 '+hits.length+' '+hits.slice(0,30).join(','));
 }
 seek(at);
 if(dry&&test!=='qa5503')return;
 take.name='Kimodo-'+$('example5').value+'-'+motion.seed;
 if(test==='qa5590'||test==='qa5596'){
  const probe=Inspect.probe(take);
  try{
   let hits=0;
   for(let i=0;i<=samples*4;i++){take.sample(i/4);if(probe.test())hits++}
   log('SUBFRAME5 '+hits+' / '+(samples*4+1));
   check(hits===0,'120 Hz kılıç taraması');
  }finally{probe.dispose();seek(at)}
 }
 const proj=await work('Proje…',()=>job('project'));
 const result5=await work('FBX…',()=>job('fbx'));
 check(result5.ufbx?.includes('bones=65'),'FBX '+result5.ufbx);
 const editable=await work('Rigger…',()=>sendRig5(result5));
 check(editable.name.endsWith('.blend'),'Rigger sahnesi '+editable.name);
 const file=await fetch('../Tests/'+test+'/'+encodeURIComponent(proj.name));
 const expected=$('prompt5').value;$('prompt5').value='';
 check(file.ok,'proje dosyası');
 await importData(await file.arrayBuffer(),proj.name);
 check(take.length===samples,'kaydı yeniden aç');
 check($('prompt5').value===expected&&recipes5.get(take.clip)?.prompt===expected,'üretim ayarlarını geri yükle');
 setRange(0,take.length);autoFrame();seek(at);take.name='Kimodo-'+$('example5').value+'-'+motion.seed;
 const film=await work('Video…',()=>exportMovie());
 check(film.frames===samples,'video '+samples);
}
async function qa4(){
 const assert=(x,s)=>{if(!x)throw Error(s);log('OK '+s)};
 const dir='../Tests/qa4001/';
 const file=async name=>{
  const r=await fetch(dir+name);
  if(!r.ok)throw Error(name+' missing');
  return new File([await r.blob()],name,{type:name.endsWith('.mp4')?'video/mp4':'image/jpeg'});
 };
 if(test.startsWith('qa41')){
  setRange(158,217);seek(189);$('mix4').value='25';$('mix4').dispatchEvent(new Event('input'));
  const motion=await apply4('capture',await file('sword_front.mp4'));
  assert(motion.valid>=16,'video aktarımı '+motion.msg);
  const slim=await apply4('thin');assert(slim.after<slim.before,slim.msg);
  setRange(0,take.length);take.name='Sancak-V4-Kilic';clipTitle='Çelik adım · Atölye 4';
  const approx=await checkProximity4();
  log('120 Hz '+approx.samples+' örnek '+approx.msg+' '+approx.hits.length+' risk');
  const hits=await Inspect.sweep(take,0,take.length,()=>{});
  assert(!hits.length,'ağ taraması 361 kare. Kesişme '+hits.length+' '+hits.slice(0,14));
  autoFrame();seek(188);updateStats();await shot('Sancak4');
  const saved=await work('Proje…',()=>job('project'));
  const fbx4=await work('FBX…',()=>job('fbx'));
  assert(fbx4.ufbx?.includes('bones=65'),'ufbx '+fbx4.ufbx);
  const project4=await fetch('../Tests/'+test+'/'+encodeURIComponent(saved.name));
  await importData(await project4.arrayBuffer(),saved.name);
  assert(take.length===360&&marks.includes(188),'dosya geri açıldı');
  take.name='Sancak-V4-Kilic';setRange(0,take.length);autoFrame();seek(188);
  const out=await work('MP4…',()=>exportMovie());
  assert(out.frames===360,'film '+out.name+' '+out.frames);return;
 }
 assert(rig&&take.length>=129,'insan '+take.length+' kare '+take.bones.length+' kemik');
 const source=take.clip;
 await shot('Atolye4');
 const {Take:V3}=await import('../Studio3/motion.js');
 take.reset();
 const old=new V3(take.root,source,'test');
 function bench(o){
  const start=performance.now();
  for(let i=0;i<720;i++)o.sample((i*1.73)%take.length);
  return performance.now()-start;
 }
 const times3=[],times4=[];
 for(let j=0;j<6;j++){
  if(j%2){times3.push(bench(old));times4.push(bench(take))}
  else{times4.push(bench(take));times3.push(bench(old))}
 }
 const median=a=>a.slice(1).sort((a,b)=>a-b)[2];
 log('BENCH 720 poses v3='+median(times3).toFixed(2)+'ms v4='+median(times4).toFixed(2)+'ms');
 let diff=0;
 for(let i=0;i<take.length;i+=.75){
  old.sample(i);const data=take.bones.map(b=>b.matrixWorld.clone());take.sample(i);
  take.bones.forEach((b,k)=>b.matrixWorld.elements.forEach((v,l)=>diff=Math.max(diff,Math.abs(v-data[k].elements[l]))));
 }
 assert(diff<.000001,'matris farkı '+diff);
 old.dispose();seek(99);
 for(const mode of ['eco','high','balanced']){setPreview4(mode);assert(fps4===prefs4[mode][0],'profil '+fps4)}
 const beforeBad=take.clip;
 let rejected=false;
 try{
  const tools=await import('./atelier.js');
  await tools.mocap(take,rig,lastRange,99,.5,await file('sword.mp4'),()=>{});
 }catch(e){if(!e.message.includes('poz bulundu'))throw e;log(e.message);rejected=true}
 assert(rejected&&beforeBad===take.clip,'örtülü çekim uygulanmadı');
 let base=rig.sides.map(s=>s.arm[0].quaternion.clone()),foot=Body.pos(rig.sides[1].leg[2]);
 const photo=await apply4('capture',await file('pose.jpg'));
 assert(photo.valid===1&&rig.sides.some((s,i)=>s.arm[0].quaternion.angleTo(base[i])>.1),'fotoğraf '+photo.msg);
 assert(Body.pos(rig.sides[1].leg[2]).distanceTo(foot)<1e-5,'ayak sabit');
 await shot('Foto4');restore(undo,redo);assert(take.clip===source,'poz geri alındı');
 const video=await apply4('capture',await file('pose.mp4'));
 assert(video.valid>=8,'video '+video.msg);restore(undo,redo);
 const action=await apply4('capture',await file('sword_front.mp4'));
 assert(action.valid>=15,'kılıç videosu '+action.msg);
 await shot('Hareket4');restore(undo,redo);
 seek(99);setRange(92,105);
 $('share4').checked=false;
 const fixed=await apply4('grip');
 assert(fixed.correction===0&&fixed.after<fixed.before,'tek kol '+fixed.msg);
 restore(undo,redo);$('share4').checked=true;
 const locked=await apply4('grip');
 assert(locked.before>locked.after&&locked.peak<.01&&locked.correction<=.1001,'tutuş '+locked.msg+' peak='+locked.peak.toFixed(5));
 restore(undo,redo);
 seek(99);setRange(63,129);
 const checkCase=JSON.parse(await send('scan4','2 1 0.05 -1 -1 0 1 -1 0 0 0 -1 0 0 1 -1 1 0 1 1 0 0 0 -1 0 0 1'));
 assert(checkCase.hits.join()==='2','ara karede kesişim · ozz + Jolt');
 const scan=await checkProximity4();
 assert(scan.samples===265&&Number.isFinite(scan.gap),'120 Hz '+scan.samples+' · '+scan.msg);
 await shot('Temas4');seek(99);
 const thinning=await apply4('thin');
 assert(thinning.after<thinning.before,'WASM '+thinning.msg+' geri korunan '+thinning.kept);
 restore(undo,redo);assert(take.clip===source,'klip geri alındı');
 restore(redo,undo);assert(take.clip===thinning.clip,'yineleme');
 await shot('Azalt4');
 take.name='Sancak-Motion-4';
 const project=await work('Proje…',()=>job('project'));
 const result=await work('FBX…',()=>job('fbx'));
 assert(result.ufbx?.includes('curves='),'fbx '+result.name+' '+result.ufbx);
 const read=await fetch('../Tests/'+test+'/'+encodeURIComponent(project.name));
 assert(read.ok,'proje '+project.name);
 await importData(await read.arrayBuffer(),project.name);
 assert(take.length===Math.round(source.duration*30)&&lastRange.join()==='63,129','proje geri açıldı');
}
async function testLibrary(){
 let count=0,failed=[],maps=0;
 for(const [kind,clips] of Object.entries(library)){
  const target=await load(kind==='kinemiq'?base+'KinemIQ_Mannequin.glb':paths+kind+'/model.glb');
  for(const id of clips){
   try{
    const obj=await load(kind==='kinemiq'?kinPath(id):paths+kind+'/animations/'+id+'.glb');
    const clip=obj.animations[0];if(!clip?.tracks.length)throw Error('empty clip');
    const data=new Take(target.scene,clip,id);
    data.sample(data.length/2);
    if(!data.bones.length||data.bones.some(b=>b.matrixWorld.elements.some(v=>!Number.isFinite(v))))throw Error('invalid bone');
    data.dispose();
    if(kind==='human'||kind==='kinemiq'){
     const mapped=kind==='kinemiq'?(await sourceFor(id,model)).clip:retarget(obj.scene,model.scene,clip);
     if(mapped.tracks.length<7)throw Error('not enough tracks');
     maps++;
    }
    count++;
   }catch(e){failed.push([kind,id,e.message]);log('Klip hatası '+kind+' '+id+' '+e.message)}
  }
  log('Kitaplık '+kind+' '+clips.length+' klip incelendi');
 }
 await send('done',(failed.length?'FAIL':'PASS')+' kütüphane '+count+' • Bozova '+maps+' • hata '+failed.length);
}

async function verify(){
 try{
 const check=(v,msg)=>{if(!v)throw Error(msg);log('OK '+msg)};
 const read=async res=>await (await fetch('../Tests/'+test+'/'+encodeURIComponent(res.name))).arrayBuffer();
 log('ready '+take.name+' '+take.bones.length+' bones '+length()+' frames '+JSON.stringify(view.pivot.scale.toArray()));
 await shot('Giris');
 const pos=o=>o.getWorldPosition(new T.Vector3());
 startTool('rotate');await shot('Donus');startTool('translate');
 const tip=bone,hip=bone.parent.parent;
 const original=pos(tip),dst=original.clone().lerp(pos(hip),.15).add(new T.Vector3(.005,-.012,.015));
 const rot=tip.getWorldQuaternion(new T.Quaternion());
 const diff=gesture(take,f,tip,'translate')(dst,rot);
 edit();for(const [n,a] of diff)writeKey(n,a);
 seek(f);await shot('IK');
 check(pos(tip).distanceTo(dst)<.002&&tip.getWorldQuaternion(new T.Quaternion()).angleTo(rot)<.001,'IK konum ve yön');
 restore(undo,redo);check(pos(tip).distanceTo(original)<.002,'IK geri al');
 toolMode='';$('boneView').classList.remove('selected');show();
 await selectModel('jay');await shot('Jay');
 await selectModel('horse');seek(7);await shot('Horse');
 await selectModel('bozova');await choose('sword-attack');seek(12);
 const name=bone.name,prior=bone.quaternion.clone();
 addkey([5,9,-13]);const wanted=bone.quaternion.clone();
 check(prior.angleTo(wanted)>.1,'poz düzenlendi');
 restore(undo,redo);check(prior.angleTo(bone.quaternion)<.001,'geri al');
 restore(redo,undo);check(wanted.angleTo(bone.quaternion)<.001,'yinele');
 seek(26);addkey([0,0,0]);seek(12);await shot('Kilic');
 startTool('rotate');setGraph(true);await shot('Egriler');setGraph(false);toolMode='';$('boneView').classList.remove('selected');show();
 tab('sim');await simulate();play(false);seek(21);await shot('Fizik');
 await job('bvh');leaveSim();seek(12);
 await job('balance');$('toast').hidden=true;await shot('Merkez');clearCom();
 tab('pose');
 const binaryFBX=await job('fbx'),project=await job('project'),glb=await job('glb');
 log(JSON.stringify(binaryFBX));
 await importData(await read(glb),glb.name);seek(12);
 check(wanted.angleTo(take.root.getObjectByName(name).quaternion)<.002,'GLB anahtarı geri okundu');
 await importData(await read(binaryFBX),binaryFBX.name);seek(12);$('toast').hidden=true;await shot('FBX');
 check(take.bones.length>=65&&take.clip?.duration>1,'FBX sahneye geri döndü');
 await choose('bow-pull');seek(14);await shot('FBXYay');
 check(take.bones.every(b=>b.matrixWorld.elements.every(Number.isFinite)),'FBX üzerinde başka klip');
 await importData(await read(project),project.name);
 check(take.keys.get(name)?.length===3&&f===12&&wanted.angleTo(take.root.getObjectByName(name).quaternion)<.002,'proje doğrulandı');
 for(const op of ['rig','ragdoll','blend']){let result=await job(op);log(JSON.stringify(result))}
 await send('done','PASS '+test);
 }catch(e){await send('done','FAIL '+e.stack)}
}

async function runTests(){
 const check=(v,msg)=>{if(!v)throw Error(msg);log('OK '+msg)};
 const read=async res=>await (await fetch('../Tests/'+test+'/'+encodeURIComponent(res.name))).arrayBuffer();
 const p=Body.pos;
 const near=(x,y,d=.0001)=>x.distanceTo(y)<d;
 const tracks=()=>take.clip.tracks.every(t=>t.validate()&&t.values.every(Number.isFinite));
 const undo3=()=>restore(undo,redo),redo3=()=>restore(redo,undo);
 const pointer=(b,type,x,y)=>b.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:28,clientX:x,clientY:y,button:0}));
 if(test.startsWith('qa31'))return demo3();
 if(test.startsWith('qa32'))return movie3();
 if(test.startsWith('qa330')){
  let valid=0;
  for(const file of collection){
   await openTake(file);
   if(!rig||take.length+(file.group==='Bozova'?0:1)!==file.frames||!take.bones.every(b=>b.matrixWorld.elements.every(Number.isFinite)))throw Error(file.id+' '+take.length+' '+file.frames);
   valid++;
  }
  check(valid===48,'Talim sayısı '+valid);return;
 }
 await shot('Giris');
 check(rig.dots.length===10&&analysis.masks.length===361&&$('trackname').textContent.includes('Ayak'),'Kontrol ve basış katmanları');
 const hand=rig.dots[6].b,initial=p(hand),prevClip=take.clip;
 const bot=$('points').children[6],bounds=bot.getBoundingClientRect(),x=bounds.left+9,y=bounds.top+9;
 pointer(bot,'pointerdown',x,y);pointer(bot,'pointermove',x-20,y-30);const dragEnd=p(hand);
 check(dragPoint&&dragEnd.distanceTo(initial)>.035,'Sağ el sürüklemesi '+dragEnd.distanceTo(initial));
 pointer(bot,'pointerup',x-20,y-30);
 check(!dragPoint&&near(dragEnd,p(hand))&&marks.includes(210)&&tracks(),'Poz klibe işlendi');
 const current=take.clip;
 before3();check(ab&&near(initial,p(hand)),'Önceki hali göster');after3();
 check(!ab&&take.clip===current&&near(p(hand),dragEnd),'Karşılaştırma bırakıldı');
 undo3();check(near(p(hand),initial)&&take.clip===prevClip,'Poz geri alındı');
 redo3();check(near(p(hand),dragEnd),'Poz yinelendi');
 undo3();
 const right=rig.sides[1].arm,mid=p(right[1]),tip=p(right[2]);
 $('part3').value='7';apply3('pose',new T.Vector3(.05,.05,-.15));
 check(p(right[1]).distanceTo(mid)>.002&&near(p(right[2]),tip),'Dirsek yönü, el sabit');undo3();
 const boots=rig.sides.map(s=>p(s.leg[2]));
 $('part3').value='0';$('dx').value='4';$('dy').value='-3';$('nudge').click();
 check(boots.every((b,i)=>near(b,p(rig.sides[i].leg[2]),.0015)),'Kalça taşınırken ayak sapması < 1,5 mm');
 undo3();seek(99);$('part3').value='6';$('offset').value='15';$('shadows').click();$('path3').click();show();
 check(guide.ghosts.children.length===2&&guide.ghosts.visible&&$('knots').children.length===12,'Silüetler ve eklem yolu');await shot('Izler');
 $('knots').children[7].click();check(f===105,'İzden kare seçimi');
 $('shadows').click();$('path3').click();seek(210);changeRange(0,length());$('mix3').value='100';$('mix3').oninput();
 const bal=apply3('equilibrium');
 check(bal.accepted>0&&bal.before>bal.after&&bal.slip<.0015&&tracks(),'Denge '+bal.msg+' en yüksek ayak hatası '+bal.slip);
 undo3();changeRange(182,238);
 const a=p(hand);
 page3('poses');$('memorize').click();$('region').value='right';seek(225);
 const lq=rig.sides[0].arm[0].quaternion.clone();
 const origQ=rig.sides[1].arm[0].quaternion.clone();
 apply3('blendPose');
 check(lq.angleTo(rig.sides[0].arm[0].quaternion)<.001&&origQ.angleTo(rig.sides[1].arm[0].quaternion)>.005,'Karışımın bölge maskesi');
 check(rig.sides[1].arm[0].quaternion.angleTo(memory.pose.get(rig.sides[1].arm[0].name))<.001,'Poz panosu aktarımı');
 undo3();
 const first=Body.remember(take,rig,182),last=Body.remember(take,rig,238);
 const qAt=first.pose.get(hand.name).slerp(last.pose.get(hand.name),.5);
 apply3('tween');check(hand.quaternion.angleTo(qAt)<.001&&f===210,'Ara poz SLERP');undo3();
 page3('clock');const can=$('timing'),rect=can.getBoundingClientRect();
 timing.drag=0;timing.move({clientX:rect.left+rect.width*.65,clientY:rect.bottom-17});timing.drag=null;
 check(timing.c[0]>.6,'Zaman eğrisi tutamacı');
 await shot('Zaman');seek(210);const warped=apply3('warp'),newP=p(hand),sourceTime=warped.map(210);
 check(newP.distanceTo(a)>.001,'Zaman eğrisi görünür etki');
 undo3();seek(sourceTime);check(near(newP,p(hand),.0003),'Kaynak kare eşleşmesi '+sourceTime);
 seek(210);page3('inertia');const spring=apply3('spring');
 check(spring.peak>.0001&&spring.peak<=.26&&tracks(),'İkincil hareket '+spring.msg);await shot('Dinamik');
 undo3();page3('support');seek(210);$('part3').value='6';
 const edited=apply3('pose',new T.Vector3(-.025,.04,.035)),wanted=p(hand);
 const project=await job('project');
 const verifyFBX=await job('fbx');log('FBX '+JSON.stringify(verifyFBX));
 await importData(await read(verifyFBX),verifyFBX.name);
 check(take.bones.length>=65&&Math.abs(length()-360)<3,'FBX geri okuma '+length());
 await importData(await read(project),project.name);
 check(near(p(rig.dots[6].b),wanted,.003)&&marks[0]===210&&lastRange.join()==='182,238'&&timing.c[0]>.6,'V3 proje geri okuma');
 $('toast').hidden=true;
 await selectModel('kinemiq');
 check(rig&&rig.dots.length===10,'KinemIQ noktaları');
 seek(23);$('part3').value='2';apply3('pose',new T.Vector3(.04,.01,.02));
 check(tracks(),'KinemIQ poz çıktı eğrileri');
 await selectModel('horse');check(!rig&&$('puppet').disabled&&$('overlay').hidden,'At için insan araçları gizli');
 await selectModel('bozova');await choose('jump-running');
 $('air').click();const [start,end]=lastRange;
 check(analysis.flights.length&&end-start>4,'Uçuş aralığı '+start+' – '+end);
 const firstCOM=analysis.centers[start].clone(),lastCOM=analysis.centers[end].clone();
 const arc=apply3('ballistic');
 let err=0;
 for(let i=start;i<=end;i++){
  const t=(i-start)/(end-start);
  const v=firstCOM.clone().lerp(lastCOM,t);
  v.y+=4.905*((end-start)/30)**2*t*(1-t);
  err=Math.max(err,v.distanceTo(analysis.centers[i]));
 }
 check(err<.0002&&tracks(),'Sıçrama eğrisi sapması '+err);
 for(let i=start;i<=end;i++){
  take.sample(i);
  const n=p(rig.head).project(view.camera);
  if(Math.abs(n.y)>.86||Math.abs(n.x)>.91)throw Error('Sıçrama kadrajı '+i+' '+n.toArray());
 }
 check(true,'Uçuş boyunca baş kadrajda');
 seek((start+end)/2);await shot('Sicrama');
 await selectModel('kilic');const index=model.animations.findIndex(c=>c.name.includes('Çelik'));
 check(index>=0,'Yeni klip menüde');await choose('@'+index);
 const hits=await Inspect.sweep(take,0,length(),()=>{});
 check(!hits.length,'V3 örnek klip yüklemesi sonrası bıçak kesişmesi yok');
 const currentV3=await fetch('../Outputs/V3/Sancak-V3-Kilic.sancak');
 await importData(await currentV3.arrayBuffer(),'Sancak-V3-Kilic.sancak');
 check(marks.includes(210)&&f===99&&length()===360,'Örnek proje yeniden açıldı');
 const more=await Inspect.sweep(take,0,length(),()=>{});
 check(!more.length,'Düzenlenebilir projede tarama temiz');
 const temp=await job('blend');log('Çalışma sahnesi '+JSON.stringify(temp));
}
async function movie3(){
 const base=t=>{changeRange(...t)};
 const setMix=v=>{$('mix3').value=v;$('mix3').oninput()};
 const setOn=(id,v)=>$(id).classList.toggle('selected',v);
 // The sample is intentionally made with the same actions as a normal edit.
 setMix(66);base([0,length()]);page3('inertia');apply3('spring');
 page3('clock');timing.c=[.44,.09,.61,.91];base([63,129]);setMix(61);apply3('warp');
 timing.c=[.39,.11,.55,.96];base([168,245]);setMix(48);apply3('warp');
 page3('support');seek(210);$('width3').value='15';$('part3').value='6';
 apply3('pose',new T.Vector3(-.025,.04,.035));
 base([0,length()]);setMix(42);apply3('equilibrium');
 autoFrame();seek(99);take.name='Sancak-V3-Kilic';clipTitle='Son Işık · Çelik adım';updateStats();show();
 let hits=await Inspect.sweep(take,0,length(),(i,n)=>{if(i%90===1)log(i+' / '+n)});
 if(hits.length){
  log('Düzeltilecek kareler '+hits.join(','));
  hitFrames=hits;await processLab('deflect');
  hits=await Inspect.sweep(take,0,length(),()=>{});
 }
 if(hits.length)throw Error('Bıçak kesişmesi '+hits);
 let peak=0,local=null;
 const blade=Inspect.weapons(take).blades[0],hand=rig.dots[6].b;
 for(let i=0;i<=length();i++){
  take.sample(i);
  const m=hand.matrixWorld.clone().invert().multiply(blade.matrixWorld);
  if(!local)local=m;
  peak=Math.max(peak,...m.elements.map((x,j)=>Math.abs(x-local.elements[j])));
 }
 log('Bıçak gövde taraması 0 / '+(length()+1)+' sapma '+peak);
 if(peak>.0001)throw Error('Kılıç konumu değişti');
 setOn('path3',true);setOn('shadows',true);$('offset').value='15';seek(99);$('toast').hidden=true;await shot('Atolye');
 const project=await job('project');log('PROJE '+project.name);
 const file=await job('fbx');log('FBX '+JSON.stringify(file));
 $('toast').hidden=true;
 if(test!=='qa3200'){
  const movie=await work('Kılıç talimi kaydediliyor…',()=>exportMovie(false));
  log('MOVIE '+JSON.stringify(movie));
  if(movie.frames!==360||!guide.ghosts.visible||f!==99)throw Error('Video kontrol hatası');
 }
}
async function demo3(){
 const quick=test==='qa3100';
 let serial=0;
 const toggle=(id,v)=>$(id).classList.toggle('selected',v);
 const phase=async(name,count,frame)=>{
  log('Bölüm '+name+' '+serial);
  for(let i=0;i<count;i++){
   if(quick&&![0,Math.floor(count/2),count-1].includes(i))continue;
   const t=i/(count-1);frame(t,i);
   if(!quick){
    await pause(i===0?110:33);view.dirty=true;view.render(f);refreshOverlay();await pause(20);
    await send('capture','','V'+String(++serial).padStart(4,'0'));
   }else{
    await shot(name+(i===0?'A':i===count-1?'C':'B'));
   }
  }
 };
 if(!clipTitle.includes('Çelik')||f!==99||!guide.ghosts.visible)throw Error('Başlangıç klibi');
 await shot('Stüdyo');
 const ref=p=>p*p*(3-2*p);
 const preset=(text)=>{$('status').textContent=text};
 const orbit=(x,y,d)=>{
  const c=view.controls.target;
  view.camera.position.copy(c).addScaledVector(new T.Vector3(x,y,1).normalize(),d);view.controls.update();guide.dirty=true;view.dirty=true;
 };
 const len=()=>view.camera.position.distanceTo(view.controls.target);
 const d=len();
 preset('Kılıç talimi   /   Sağ elin yolu ve komşu pozlar');
 await phase('Savurus',72,t=>{orbit(.54-.47*ref(t),.145,d);seek(74+49*t)});
 toggle('shadows',false);toggle('path3',false);changeRange(190,232);seek(210);
 $('part3').value='6';$('width3').value='15';show();
 const b=$('points').children[6],rect=b.getBoundingClientRect(),x=rect.left+10,y=rect.top+10;
 const pass=(type,x,y)=>b.dispatchEvent(new PointerEvent(type,{clientX:x,clientY:y,pointerId:38,button:0,bubbles:true}));
 pass('pointerdown',x,y);
 await phase('Poz',48,t=>{
  pass('pointermove',x-29*Math.sin(t*2.25),y-49*ref(t));
  refreshOverlay();
 });
 pass('pointerup',x-23,y-49);
 if(dragPoint||!marks.includes(210))throw Error('Poz kaydı');
 page3('clock');preset('Zaman   /   Vuruşa hızlanarak giriş');
 await phase('Zaman',48,t=>{
  const u=ref(t);$('preset').value='';timing.c=[.32+.31*u,.04*u,.68+.15*u,1-.48*u];timing.draw();
  seek(190+42*t);
 });
 apply3('warp');page3('inertia');apply3('spring');toggle('puppet',false);
 preset('Dinamik   /   Baş ve boyun hareketi');
 await phase('Dinamik',48,t=>{orbit(.1+.66*ref(t),.12,d*.97);seek(190+t*42)});
 page3('support');toggle('puppet',true);
 await selectModel('bozova');await choose('jump-running');$('air').click();
 $('mix3').value='100';$('mix3').oninput();apply3('ballistic');
 const dj=len();preset('Sıçrama   /   Ağırlık merkezinin uçuş yayı');
 await phase('Ucus',72,t=>{orbit(.98-.67*ref(t),.08,dj*1.02);seek(36*t)});
 $('listTakes').click();await openTake(collection[0]);seek(0);
 const ds=len();toggle('support3',true);toggle('path3',true);$('part3').value='2';
 preset('Talimler   /   Mızrak hamlesinde sol elin hareketi');
 await phase('Mizrak',72,t=>{orbit(.58+.43*ref(t),.14,ds*1.03);seek(t*length())});
 await openTake(collection[4]);seek(0);const da=len();
 $('part3').value='6';toggle('puppet',false);toggle('support3',false);
 preset('Talimler   /   Yay germe, nişan ve bırakma');
 await phase('Yay',96,t=>{orbit(.74-.78*ref(t),.13,da*1.04);seek(t*length())});
 if(!quick&&serial!==456)throw Error('Eksik kare '+serial);
 log('Stüdyo kaydı '+serial);
}



