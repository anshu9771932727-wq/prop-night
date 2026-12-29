import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {FBXLoader} from 'three/addons/loaders/FBXLoader.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
const gltf=new GLTFLoader(),fbx=new FBXLoader(),cache={},V=()=>new T.Vector3();
const shadows=o=>o.traverse(m=>{if(m.isMesh)m.castShadow=m.receiveShadow=true;});
const load=name=>cache[name]??=gltf.loadAsync(`/assets/${name}/model.gltf`).then(g=>{shadows(g.scene);return g.scene;});
// scale longest side to len and turn it to face dir
function fit(src,len,dir){
 const s=src.clone(),size=new T.Box3().setFromObject(s).getSize(V()),a=size.x>size.y&&size.x>size.z?'x':size.y>size.z?'y':'z';
 const inner=new T.Group(),out=new T.Group();s.position.sub(new T.Box3().setFromObject(s).getCenter(V()));inner.add(s);
 inner.scale.setScalar(len/size[a]);const from=V();from[a]=1;inner.quaternion.setFromUnitVectors(from,dir);out.add(inner);return out;
}
export function swap(group,name){
 load(name).then(src=>{const s=src.clone();if(name==='wine_bottles_01')s.scale.setScalar(1.4);
  s.position.y=-new T.Box3().setFromObject(s).min.y;group.clear();group.add(s);}).catch(e=>console.warn(name,e));
 return group;
}
export function car(group){
 load('car').then(src=>{const s=fit(src,4.4,new T.Vector3(1,0,0));s.position.y=-new T.Box3().setFromObject(s).min.y;group.add(s);}).catch(e=>console.warn(e));
 return group;
}
const files={},file=n=>files[n]??=fbx.loadAsync(`/assets/anim/${n}.fbx`);
const hips=o=>{let h;o.traverse(b=>{if(!h&&/Hips$/.test(b.name))h=b;});return h;};
// retarget a Mixamo clip onto another Mixamo body and keep it in place
function retarget(src,base){
 const c=src.animations[0].clone(),prefix=hips(base).name.replace(/Hips$/,''),k=hips(base).position.y/(hips(src).position.y||1);
 for(const t of c.tracks){t.name=t.name.replace(/^mixamorig\d*:?/,prefix);
  if(/Hips\.position$/.test(t.name)){const v=t.values,x=v[0]*k,z=v[2]*k;for(let i=0;i<v.length;i+=3){v[i]=x;v[i+1]*=k;v[i+2]=z;}}}
 c.tracks=c.tracks.filter(t=>!t.name.endsWith('.position')||/Hips\./.test(t.name));return c;
}
const bodies={};
function body(model){
 return bodies[model]??=file(model).then(base=>{base.scale.multiplyScalar(1.75/new T.Box3().setFromObject(base).getSize(V()).y);shadows(base);return base;});
}
export function character(root,hunter,weapon){
 const gun=hunter&&weapon==='pistol',names=gun?['pIdle','pWalk','pRun','Jump','Crouched_Walking']:['Walking','Walking','Running','Jump','Crouched_Walking'];
 Promise.all([body(hunter?'Walking':'Female'),Promise.all(names.map(file)),hunter?load(weapon).catch(()=>null):null]).then(([base,src,arm])=>{
  const model=clone(base),holder=new T.Group();holder.add(model);holder.rotation.y=Math.PI;
  const keep=root.children.filter(c=>c.isPoints||c.isLight);root.clear();root.add(holder,...keep);
  const mixer=new T.AnimationMixer(model),acts=src.map((s,i)=>{const a=mixer.clipAction(i===1&&!gun?retarget(s,base).clone():retarget(s,base));a.play();a.setEffectiveWeight(i?0:1);return a;});
  mixer.update(.01);
  if(hunter){
   model.traverse(m=>{if(!m.isMesh)return;const ghost=x=>{const g=x.clone();g.color.set(0x8fc4b8);g.emissive?.set(0x12382f);return g;};m.material=Array.isArray(m.material)?m.material.map(ghost):ghost(m.material);});
   holder.scale.setScalar(1.15);
   let hand;model.traverse(b=>{if(!hand&&/RightHand$/.test(b.name))hand=b;});
   if(arm&&hand){const w=fit(arm,gun?.3:1,gun?new T.Vector3(0,0,-1):new T.Vector3(0,.8,-.6).normalize());
    root.updateMatrixWorld(true);w.position.copy(root.worldToLocal(hand.getWorldPosition(V())));if(!gun)w.position.add(new T.Vector3(0,.28,-.2));root.add(w);root.updateMatrixWorld(true);hand.attach(w);}
  }
  const weight=[1,0,0,0,0];
  root.userData.animate=(speed,crouch,air,dt,t)=>{
   const state=crouch?4:air?3:speed>4.2?2:speed>.2?1:0;
   acts.forEach((a,i)=>{weight[i]+=((i===state?1:0)-weight[i])*Math.min(1,dt*9);a.setEffectiveWeight(weight[i]);});
   if(!gun){acts[0].timeScale=0;}
   acts[1].timeScale=speed/1.7;acts[2].timeScale=speed/4.8;acts[4].timeScale=speed/1.6;mixer.update(dt);
   holder.position.y=hunter?.05+Math.sin(t*2)*.04:0;for(const p of keep)if(p.isPoints)p.rotation.y=t*.5;
  };
 }).catch(e=>console.warn('character',e));
 return root;
}
