/* Original practice court. One stage for the interactive view and the recorded run. */
import * as T from 'three';
const V=T.Vector3,TAU=2*Math.PI;
const sat=x=>Math.max(0,Math.min(x,1));
const ease=x=>sat(x)**2*(3-2*sat(x));
function texture(n,paint){
 const c=document.createElement('canvas');c.width=c.height=n;
 paint(c.getContext('2d'),n);
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;
 t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;return t;
}
function steel(color,metalness=.1,roughness=.62,opt={}){
 return new T.MeshStandardMaterial({color,metalness,roughness,...opt});
}
function group(parent){
 const g=new T.Group();parent.add(g);return g;
}
function mesh(p,geo,mat,x=0,y=0,z=0,shadows=false){
 const a=new T.Mesh(geo,mat);p.add(a);a.position.set(x,y,z);
 a.receiveShadow=true;a.castShadow=shadows;
 return a;
}
function cylinder(g,material,y,r,len,x=0,z=0,n=32){
 return mesh(g,new T.CylinderGeometry(r,r,len,n),material,x,y,z);
}
export class Court{
 constructor(canvas,actor){
  const scene=this.scene=new T.Scene();
  const renderer=this.renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',preserveDrawingBuffer:true});
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
  renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.11;
  const camera=this.camera=new T.PerspectiveCamera(34,16/9,.04,122);
  this.view=0;this.zoom=1;this.actor=actor;
  scene.background=new T.Color(0xc2d4d7);scene.fog=new T.FogExp2(0xbac7ca,.065);
  scene.add(new T.HemisphereLight(0xd4e4ff,0xd2b194,1.53));
  const key=new T.DirectionalLight(0xffdfb0,3.25);
  key.position.set(4,6.5,3.6);key.castShadow=true;
  key.shadow.mapSize.set(1536,1536);
  Object.assign(key.shadow.camera,{left:-3.55,right:3.55,top:3.55,bottom:-3.55,near:.1,far:17});
  key.shadow.normalBias=.006;key.shadow.bias=-.00024;key.shadow.radius=3;scene.add(key);
  const edge=new T.DirectionalLight(0xbee5ff,2.04);edge.position.set(-4,3,-2);scene.add(edge);
  let seed=70217;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const oak=texture(1024,(c,n)=>{
   for(let i=0;i<16;i++){
    let y=64*i;
    c.fillStyle=['#87654a','#a67e5a','#956f50','#805d44'][i%4];c.fillRect(0,y,n,64);
    for(let j=0;j<520;j++){
     const x=rand()*n,v=y+rand()*64;
     c.strokeStyle=rand()>.5?'#241b1440':'#ffdeaf24';c.lineWidth=rand()*1.2;
     c.beginPath();c.moveTo(x,v);c.lineTo(x+rand()*158,v+rand()*1.5);c.stroke();
    }
    c.fillStyle='#302720';c.fillRect(0,y,n,2);
    c.fillStyle='#d6b996';c.fillRect(0,y+2,n,.8);
    const k=[27,437,752][i%3];c.fillStyle='#362518';c.fillRect(k,y,2,64);
    for(let y1 of [y+11,y+52])for(let x1 of [k-10,k+11]){
     c.fillStyle='#41352e';c.beginPath();c.arc(x1,y1,2.7,0,TAU);c.fill();
    }
   }
  });
  oak.repeat.set(6,6);
  const floor=steel(0xb2aaa4,0,.8,{map:oak,bumpMap:oak,bumpScale:.007});
  mesh(scene,new T.PlaneGeometry(19,19),floor,0,-.007,0).rotation.x=-Math.PI/2;
  const brass=steel(0xd89946,.54,.31),iron=steel(0x374657,.56,.34);
  const ivory=steel(0xdcc394,.1,.56),red=steel(0x873327,.16,.53);
  for(const [r,w,mat] of [[2.25,.02,ivory],[2.33,.048,iron],[2.405,.012,brass],[.91,.009,ivory]]){
   const ring=mesh(scene,new T.RingGeometry(r,r+w,128),mat,0,-.004,.58);
   ring.rotation.x=-Math.PI/2;
  }
  const ticks=new T.InstancedMesh(new T.BoxGeometry(.024,.003,.088),ivory,64);
  for(let i=0;i<64;i++){
   let k=TAU*i/64;ticks.setMatrixAt(i,new T.Matrix4().makeRotationY(k).setPosition(Math.sin(k)*2.16,-.003,.58+Math.cos(k)*2.16));
  }
  scene.add(ticks);
  const stoneTex=texture(512,(c,n)=>{
   c.fillStyle='#554f46';c.fillRect(0,0,n,n);
   for(let i=0;i<8;i++)for(let j=-1;j<4;j++){
    let x=j*128+(i%2)*64+1,y=i*64+1;
    c.fillStyle=['#877f70','#918c7e','#a49a88','#847c74'][Math.floor(rand()*4)];
    c.fillRect(x,y,126,62);c.fillStyle='#b7aa95';c.fillRect(x,y,126,2);
   }
   for(let i=0;i<20000;i++){
    c.fillStyle=rand()<.45?'#cfbca73e':'#3c353033';c.fillRect(rand()*n,rand()*n,rand()*5,rand()*3);
   }
  });
  stoneTex.repeat.set(3,1);
  const stone=steel(0xbdb6aa,0,.9,{map:stoneTex,bumpMap:stoneTex,bumpScale:.016});
  const dark=steel(0x554842,.02,.74);
  const flag=texture(256,(c,n)=>{
   c.fillStyle='#12434a';c.fillRect(0,0,n,n);c.strokeStyle='#f2c985';c.lineWidth=4;
   c.strokeRect(13,0,n-26,n-12);c.lineWidth=9;
   for(let i=0;i<2;i++){
    c.beginPath();c.moveTo(65,100+i*24);c.lineTo(128,56+i*24);c.lineTo(191,100+i*24);
    c.lineTo(128,146+i*24);c.closePath();c.stroke();
   }
   c.fillStyle='#e9c48b';c.beginPath();c.arc(128,200,7,0,TAU);c.fill();
  });
  const cloth=steel(0xffffff,0,.88,{map:flag,side:T.DoubleSide});
  this.flags=[];
  for(let j=0;j<12;j++){
   const side=group(scene);side.rotation.y=TAU*j/12+.06;
   mesh(side,new T.BoxGeometry(3.72,2.15,.62),stone,0,-.46,-6.58);
   mesh(side,new T.BoxGeometry(3.72,.085,.71),dark,0,.642,-6.58);
   for(const x of [-1.65,-.69,.69,1.65])mesh(side,new T.BoxGeometry(.45,.38,.52),stone,x,.873,-6.58);
   if(j%2===0){
    cylinder(side,dark,1.71,.055,3.6,0,-5.95,10);
    cylinder(side,brass,3.55,.08,.17,0,-5.95);
    let cross=cylinder(side,dark,3.27,.04,1.21,0,-5.95);cross.rotation.z=Math.PI/2;
    const clothGeo=new T.PlaneGeometry(.98,1.82,12,14);
    const banner=mesh(side,clothGeo,cloth,0,2.35,-5.857);
    this.flags.push(banner);
   }
  }
  // Distant ridge silhouettes and crenellated towers stay outside the shadow pass.
  for(let layer=0;layer<3;layer++){
   const radius=13+layer*7,points=[],indices=[];
   for(let i=0;i<=256;i++){
    const k=i/256*TAU;let x=Math.cos(k)*radius,z=Math.sin(k)*radius;
    const y=2+layer*2.25+Math.sin(k*7+layer*8)*1.31+Math.cos(k*13+layer)*.45+rand()*.8;
    points.push(x,-4,z,x,y,z);
    let j=2*i;if(i)indices.push(j-2,j-1,j,j,j-1,j+1);
   }
   const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(points,3));geo.setIndex(indices);
   mesh(scene,geo,new T.MeshBasicMaterial({color:[0x506967,0x4f5d6e,0x687c89][layer],side:T.DoubleSide}));
  }
  for(let i=0;i<8;i++){
   const t=group(scene);t.rotation.y=.44+TAU*i/8;
   const h=3+rand()*3;
   cylinder(t,stone,h*.5-1,1.18,h+1,0,-11.4,12);
   cylinder(t,dark,h-.4,1.25,.21,0,-11.4,12);
   mesh(t,new T.ConeGeometry(1.42,2.67,12),steel(0x374951),0,h+.99,-11.4);
  }
  const actorRoot=actor.player;
  scene.add(actorRoot);
  actorRoot.traverse(obj=>{
   if(!obj.isMesh)return;
   obj.castShadow=obj.receiveShadow=true;obj.frustumCulled=false;
   if(obj.material.map){obj.material.map.anisotropy=4;obj.material.roughness=.83;obj.material.metalness=0}
  });
  actor.sword.traverse(obj=>{
   if(!obj.isMesh)return;
   if(obj.material.name.includes('Çelik')){
    obj.material=steel(0xc4d6dd,.42,.22);obj.material.emissive.setHex(0x202327);
   }
  });
  const shadow=texture(128,(c,n)=>{
   let grad=c.createRadialGradient(64,64,1,64,64,64);grad.addColorStop(0,'#161015cb');grad.addColorStop(1,'#16101500');c.fillStyle=grad;c.fillRect(0,0,n,n);
  });
  this.feet=[];
  for(const rig of [actor,actor.pair.second])for(const side of ['Right','Left']){
   const contact=mesh(scene,new T.PlaneGeometry(.36,.57),new T.MeshBasicMaterial({map:shadow,transparent:true,depthWrite:false}));
   contact.rotation.x=-Math.PI/2;
   const ankle=rig.player.getObjectByName(side+'Foot'),toe=rig.player.getObjectByName(side+'ToeBase');
   this.feet.push({contact,ankle,toe,rig,a:new V(),b:new V()});
  }
  this.pad=group(scene);
  this.leather=red;this.iron=iron;
  this.shell=mesh(this.pad,new T.SphereGeometry(1,40,24),red,0,0,0,true);
  for(let i=0;i<6;i++){
   const rim=mesh(this.pad,new T.TorusGeometry(.996,.017,6,48),brass);
   rim.rotation.y=i*Math.PI/6;
  }
  for(const y of [-.71,-.18,.18,.71]){
   const ring=mesh(this.pad,new T.TorusGeometry(Math.sqrt(1-y*y),.034,8,48),brass,0,y,0);
   ring.rotation.x=Math.PI/2;
  }
  cylinder(this.pad,iron,.997,.16,.14);
  this.cord=cylinder(scene,dark,2,.006,1,0,0,8);
  scene.add(actor.pair.pivot);
  this.sparks=new T.InstancedMesh(new T.BoxGeometry(.007,.035,.007),new T.MeshBasicMaterial({color:0xffcf85}),16);
  this.sparks.frustumCulled=false;
  scene.add(this.sparks);
  this.burst=null;this.padZ=1.34;
 }
 size(w,h){
  this.renderer.setSize(w,h,false);this.camera.aspect=w/h;this.camera.updateProjectionMatrix();
 }
 focus(idx,pan=0){
  const pos=[[4.6,1.77,3.95],[-5.2,1.91,2.31],[1.95,1.6,-4.9],[4.9,4.2,-.6]][idx];
  const p=this.actor.pair.pivot.visible?new V(.08,1.23,1):new V(0,1.23,.62);
  this.camera.position.set(...pos).sub(p).applyAxisAngle(new V(0,1,0),pan)
   .normalize().multiplyScalar(5.18*this.zoom*Math.max(1,1.20/this.camera.aspect)).add(p);
  this.camera.lookAt(p);
 }
 impact(state,t){
  const parry=state.m.kind==='parry';
  if(!parry&&state.target!=='steel'){this.burst=null;return}
  const a=this.actor.point(.17),d=this.actor.point(1.19).sub(a).normalize();
  const point=parry?state.parryPoint.clone():a.addScaledVector(d,T.MathUtils.clamp(state.base.clone().sub(a).dot(d),0,1.02));
  this.burst={time:state.time-Math.max(0,state.frame-t)/60,point};
 }
 draw(state,dt,pan=0,trial=false){
  const {time,m,frame:t,contact}=state;
  const defense=!m.tempo&&(state.active||trial);
  const since=contact==null?-1:(t-contact)/60;
  const touch=state.active&&state.last!=='Iska'&&since>=0;
  this.pad.visible=this.cord.visible=!defense;
  this.actor.pair.pivot.visible=m.kind==='parry'&&(state.active||trial);
  for(const {contact,ankle,toe,rig,a,b} of this.feet){
   contact.visible=rig===this.actor||this.actor.pair.pivot.visible;
   if(!contact.visible)continue;
   ankle.getWorldPosition(a);toe.getWorldPosition(b);
   contact.position.lerpVectors(a,b,.52);contact.position.y=-.001;
   contact.rotation.z=Math.atan2(b.x-a.x,b.z-a.z);
   contact.material.opacity=1-.65*sat((b.y-.035)*14);
  }
  if(!defense){
   this.shell.material=state.target==='steel'?this.iron:this.leather;
   const amount=touch?(state.target==='steel'?.092:.47)*(1+state.charge*.25)*(m.tempo==='heavy'?1.27:m.tempo==='quick'?.82:1):0;
   const swing=amount*Math.sin(since*8.8)*Math.exp(-Math.max(since,0)*4.45)*(1-ease((t/m.frames-.82)/.18));
   const side=m.direction==='right'?1:m.direction==='left'?-1:0;
   this.padZ+=(state.base.z-this.padZ)*(1-Math.exp(-dt*16));
   if(t>=m.hold)this.padZ=state.base.z;
   this.pad.position.set(side*swing,1.32+swing*swing*.29,this.padZ+swing*(side?.84:1.13));
   this.pad.rotation.set(swing,.24+side*swing,-swing*.6*side);
   this.pad.scale.setScalar(state.target==='steel'?.200:.17);
   const end=new V(0,4.8,this.padZ+.52),delta=end.clone().sub(this.pad.position);
   this.cord.position.copy(this.pad.position).lerp(end,.5);this.cord.scale.y=delta.length();
   this.cord.quaternion.setFromUnitVectors(new V(0,1,0),delta.normalize());
  }
  const age=this.burst?time-this.burst.time:1;
  this.sparks.visible=age>=0&&age<.145;
  if(this.sparks.visible){
   for(let i=0;i<16;i++){
    const q=i*2.4,off=new V(Math.cos(q)*1.68,Math.sin(q)*1.7+.38,Math.cos(i*.8)*1.55);
    const loc=this.burst.point.clone().addScaledVector(off,age);loc.y-=age*age*4.9;
    const a=new T.Quaternion().setFromUnitVectors(new V(0,1,0),off.normalize());
    this.sparks.setMatrixAt(i,new T.Matrix4().compose(loc,a,new V().setScalar(1-age/.145)));
   }
   this.sparks.instanceMatrix.needsUpdate=true;
  }
  for(let j=0;j<this.flags.length;j++){
   const pos=this.flags[j].geometry.attributes.position;
   for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i);
    pos.setZ(i,(.92-y)*(.067+.04*Math.sin(8*x+y*3+time*2+j)+.014*Math.cos(18*x+y*4-time*2)));
   }
   pos.needsUpdate=true;
  }
  this.focus(this.view,pan);
  this.renderer.render(this.scene,this.camera);
 }
}


