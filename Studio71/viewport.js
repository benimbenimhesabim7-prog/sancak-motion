// SPDX-License-Identifier: GPL-3.0-or-later
import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
export class Viewport {
 constructor(parent){
  const scene=this.scene=new T.Scene(),camera=this.camera=new T.PerspectiveCamera(34,1,.01,500);
  let renderer=this.renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance',preserveDrawingBuffer:true});
  renderer.setPixelRatio(Math.min(1.5,devicePixelRatio));renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.23;
  parent.append(renderer.domElement);
  const controls=this.controls=new OrbitControls(camera,renderer.domElement);
  controls.enableDamping=true;controls.dampingFactor=.18;controls.maxPolarAngle=Math.PI*.96;
  controls.minDistance=.20;controls.maxDistance=24;controls.addEventListener('change',()=>this.dirty=true);
  this.floor=new T.Group();scene.add(this.floor);
  const grid=new T.GridHelper(38,152,0x8cb4ca,0x8294a7);
  grid.material.transparent=true;grid.material.opacity=.22;grid.material.depthWrite=false;
  const ring=new T.Mesh(new T.RingGeometry(.979,.986,128),new T.MeshBasicMaterial({transparent:true,opacity:.36,color:0x63ded1,side:T.DoubleSide}));
  ring.rotation.x=-Math.PI/2;ring.position.y=.006;
  this.floor.add(grid,ring);
  const plane=new T.Mesh(new T.PlaneGeometry(38,38),new T.ShadowMaterial({opacity:.43}));
  plane.rotation.x=-Math.PI/2;plane.receiveShadow=true;plane.position.y=-.006;scene.add(plane);
  scene.fog=new T.FogExp2(0x293744,.1);
  this.fill=new T.HemisphereLight(0xeaf4ff,0xb6bbc4,1.38);scene.add(this.fill);
  this.sun=new T.DirectionalLight(0xffebd6,2.26);
  this.sun.position.set(3.7,6,4.1);this.sun.castShadow=true;this.sun.shadow.mapSize.set(1536,1536);
  Object.assign(this.sun.shadow.camera,{left:-3,right:3,top:3,bottom:-3,near:.1,far:16});
  this.sun.shadow.normalBias=.012;this.sun.shadow.bias=-.00045;
  scene.add(this.sun);
  this.edge=new T.DirectionalLight(0x9fd8ff,2.3);this.edge.position.set(-2.5,2,-3.6);scene.add(this.edge);
  this.pivot=new T.Group();scene.add(this.pivot);
  this.indicator=new T.Group();scene.add(this.indicator);
  this.diagram=new T.LineSegments(new T.BufferGeometry(),new T.LineBasicMaterial({color:0x6cefe0,transparent:true,opacity:.86,depthTest:false,depthWrite:false}));
  this.diagram.frustumCulled=false;this.diagram.renderOrder=10;scene.add(this.diagram);
  this.dot=new T.Mesh(new T.SphereGeometry(.023,16,12),new T.MeshBasicMaterial({color:0xffb254,depthTest:false,transparent:true}));
  this.dot.renderOrder=12;scene.add(this.dot);this.dot.visible=this.diagram.visible=false;
  this.gizmo=new T.AxesHelper(.16);
  this.gizmo.material.depthTest=false;this.gizmo.material.transparent=true;this.gizmo.renderOrder=11;this.gizmo.visible=false;scene.add(this.gizmo);
  new ResizeObserver(()=>{let w=Math.max(1,parent.clientWidth),h=Math.max(1,parent.clientHeight);camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false);this.dirty=true}).observe(parent);
 }
 release(root){
  const disposed=new Set();
  const free=res=>{if(res&&!disposed.has(res)){disposed.add(res);res.dispose?.()}};
  root.traverse(o=>{
   free(o.geometry);free(o.skeleton);
   if(o.material)for(const m of [o.material].flat()){
    for(const texture of Object.values(m))if(texture?.isTexture)free(texture);
    free(m);
   }
  });
 }
 setRoot(root,simulation=false){
  this.pivot.clear();this.indicator.clear();this.root=root;this.pivot.scale.setScalar(1);this.pivot.position.set(0,0,0);this.pivot.add(root);
  root.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;o.frustumCulled=false;}});
  this.pivot.updateMatrixWorld(true);
  let box=new T.Box3().setFromObject(root,true),sz=box.getSize(new T.Vector3()),ctr=box.getCenter(new T.Vector3());
  if(simulation){this.dist=5.25;this.y=.73}
  else{
   const s=1.85/Math.max(.00001,sz.y);
   this.pivot.scale.setScalar(s);this.pivot.position.set(-ctr.x*s,-box.min.y*s,-ctr.z*s);
   this.dist=Math.max(3.8,Math.max(sz.z,sz.x)*s*1.55);this.y=.92;
  }
  this.simulation=simulation;this.focus();
 }
 focus(i=0){
  const dir=[[.36,.1,1],[0,0,1],[1,0,0],[0,0,-1]][i];
  let dist=this.dist*Math.max(.99,1/Math.max(.5,this.camera.aspect)*.9);
  this.controls.target.set(0,this.y,this.simulation?-.55:0);
  this.camera.position.copy(this.controls.target).addScaledVector(new T.Vector3(...dir).normalize(),dist);
  this.controls.update();this.dirty=true;
 }
 lighting(bright){
  this.fill.intensity=bright?.74:1.38;
  this.sun.color.setHex(bright?0xffb371:0xffebd6);
  this.edge.intensity=bright?3.5:2.3;
  this.sun.position.set(...(bright?[-3,2,2]:[3.7,6,4.1]));this.dirty=true;
 }
 wireframe(on){
  this.root.traverse(o=>{if(o.isMesh)for(const m of [o.material].flat())if(m)m.wireframe=on});
  this.dirty=true;
 }
 drawBones(bones,selected){
  const visible=!!bones.length&&!this.simulation;
  this.diagram.visible=visible;
  this.gizmo.visible=this.dot.visible=!!selected&&visible;
  if(!visible)return;
  this.pivot.updateMatrixWorld(true);
  const geometry=this.diagram.geometry,pts=[];
  for(const b of bones)if(b.parent?.isBone){
   pts.push(...b.matrixWorld.elements.slice(12,15),...b.parent.matrixWorld.elements.slice(12,15));
  }
  if(geometry.attributes.position?.array.length===pts.length){
   geometry.attributes.position.array.set(pts);geometry.attributes.position.needsUpdate=true;
  }else geometry.setAttribute('position',new T.Float32BufferAttribute(pts,3));
  if(selected){selected.getWorldPosition(this.dot.position);selected.getWorldQuaternion(this.gizmo.quaternion);this.gizmo.position.copy(this.dot.position)}
 }
 com(points){
  this.release(this.indicator);this.indicator.clear();this.center=null;
  if(!points)return;
  this.pivot.updateMatrixWorld(true);
  const pts=points.map(p=>new T.Vector3(...p).applyMatrix4(this.pivot.matrixWorld));
  let mat=new T.LineBasicMaterial({color:0xffd46b,depthTest:false,transparent:true});
  const path=new T.Line(new T.BufferGeometry().setFromPoints(pts),mat);path.renderOrder=21;
  this.center=new T.Mesh(new T.SphereGeometry(.042),new T.MeshBasicMaterial({color:0xffba42,depthTest:false,transparent:true}));
  this.center.renderOrder=22;this.indicator.add(path,this.center);this.track=pts;this.dirty=true;
 }
 render(f){
  this.controls.update();
  if(this.dirty){
   if(this.center)this.center.position.copy(this.track[Math.min(Math.round(f),this.track.length-1)]);
   this.renderer.render(this.scene,this.camera);this.dirty=false;
  }
 }
}
