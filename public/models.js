import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {FBXLoader} from 'three/addons/loaders/FBXLoader.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
const gltf=new GLTFLoader(),cache={};
const shadows=o=>o.traverse(m=>{if(m.isMesh)m.castShadow=m.receiveShadow=true;});
// Fills the group when the model arrives; the old shape stays if loading fails
export function swap(group,name){
 cache[name]??=gltf.loadAsync(`/assets/${name}/model.gltf`).then(g=>{const s=g.scene;
  if(name==='wine_bottles_01')s.scale.setScalar(1.4);s.position.y=-new T.Box3().setFromObject(s).min.y;shadows(s);return s;});
 cache[name].then(s=>{group.clear();group.add(s.clone());}).catch(e=>console.warn(name,e));
 return group;
}
let rig;
function loadRig(){
 const fbx=new FBXLoader();
 return rig??=Promise.all(['Walking','Running','Jump'].map(n=>fbx.loadAsync(`/assets/anim/${n}.fbx`))).then(files=>{
  const clips=files.map(f=>{const c=f.animations[0];for(const t of c.tracks)if(/Hips\.position$/.test(t.name)){
   const v=t.values;for(let i=3;i<v.length;i+=3){v[i]=v[0];v[i+2]=v[2];}}return c;}); // keep animations in place
  const base=files[0];base.scale.multiplyScalar(1.75/new T.Box3().setFromObject(base).getSize(new T.Vector3()).y);shadows(base);
  return {base,clips};
 });
}
export function character(root,hunter){
 loadRig().then(({base,clips})=>{
  const model=clone(base),holder=new T.Group();holder.add(model);holder.rotation.y=Math.PI;
  const keep=root.children.filter(c=>c.isPoints||c.isLight);root.clear();root.add(holder,...keep);
  if(hunter){
   model.traverse(m=>{if(!m.isMesh)return;const ghost=x=>{const g=x.clone();g.color.set(0x8fc4b8);g.emissive?.set(0x12382f);g.transparent=true;g.opacity=.82;return g;};
    m.material=Array.isArray(m.material)?m.material.map(ghost):ghost(m.material);});
   holder.scale.setScalar(1.18);
  }
  const mixer=new T.AnimationMixer(model),[walk,run,jump]=clips.map(c=>mixer.clipAction(c));
  for(const a of [walk,run,jump]){a.play();a.setEffectiveWeight(0);}
  let w=1,r=0,j=0;
  root.userData.animate=(speed,crouch,air,dt,t)=>{
   const k=Math.min(1,dt*8),running=speed>4.2;
   j+=((air?1:0)-j)*k;r+=((running?1:0)-r)*k;w=1-r;
   walk.setEffectiveWeight(w*(1-j));run.setEffectiveWeight(r*(1-j));jump.setEffectiveWeight(j);
   walk.timeScale=speed<.2?0:speed/1.7;run.timeScale=speed/4.8;
   mixer.update(dt);
   model.visible=true;holder.scale.y=(hunter?1.18:1)*(crouch?.75:1);
   holder.position.y=hunter?.08+Math.sin(t*2)*.06:0;
   for(const p of keep)if(p.isPoints)p.rotation.y=t*.5;
  };
 }).catch(e=>console.warn('character',e));
 return root;
}
