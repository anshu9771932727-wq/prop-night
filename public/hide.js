import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {character} from '/models.js';
import {audio,beep,footstep} from '/actors.js';
const $=id=>document.getElementById(id),sock=io('/hide'),V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),coarse=matchMedia('(pointer:coarse)').matches;
const R=new T.WebGLRenderer({antialias:!coarse,powerPreference:'high-performance'});document.body.prepend(R.domElement);R.toneMapping=T.ACESFilmicToneMapping;R.shadowMap.type=T.PCFSoftShadowMap;
const scene=new T.Scene();scene.background=new T.Color(0x8fa6c8);scene.fog=new T.Fog(0x8fa6c8,30,120);
const cam=new T.PerspectiveCamera(70,1,.08,300),sun=new T.DirectionalLight(0xffe2bd,2.2);
scene.add(new T.HemisphereLight(0xdde8ff,0x55483a,1.7),sun,sun.target);sun.shadow.mapSize.set(2048,2048);
// ---------- map ----------
const solids=[],doors=[],ray=new T.Raycaster();let spawns=[V()],bounds=new T.Box3(),cfg={},mixer;
function cast(from,dir,far){ray.set(from,dir);ray.far=far;return ray.intersectObjects(solids.filter(m=>!m.userData.open),false);}
async function loadMap(){
 cfg=await fetch('/assets/hidemap/map.json').then(r=>r.ok?r.json():{}).catch(()=>({}));
 let root,clips=[];const loader=new GLTFLoader();
 for(const f of ['map.glb','map.gltf'])try{const g=await loader.loadAsync('/assets/hidemap/'+f);root=g.scene;clips=g.animations;break;}catch(e){console.warn(f,e.message);}
 if(!root){ // plain test area until the real map is added
  root=new T.Group();const add=(w,h,d,x,y,z,c)=>{const m=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshStandardMaterial({color:c}));m.position.set(x,y,z);root.add(m);};
  add(40,.2,40,0,-.1,0,0x66705c);for(let i=0;i<14;i++)add(i%2?5:.5,2.4,i%2?.5:5,Math.sin(i*2.4)*(5+i),1.2,Math.cos(i*2.4)*(5+i),0x8b8174);
  $('maptext').textContent='TEST AREA: your map is missing. Add it as public/assets/hidemap/map.glb';
 }else $('maptext').textContent='Map loaded';
 root.scale.setScalar(cfg.scale||1);scene.add(root);root.updateMatrixWorld(true);
 let bvh;try{bvh=await import('/bvh.js');if(!bvh.MeshBVH)throw new Error('library missing');T.Mesh.prototype.raycast=bvh.acceleratedRaycast;}catch(e){bvh=null;console.warn('slow collisions',e.message);}
 root.traverse(m=>{if(!m.isMesh)return;m.castShadow=m.receiveShadow=true;if(bvh)m.geometry.boundsTree=new bvh.MeshBVH(m.geometry);solids.push(m);});
  bounds.setFromObject(root);
 // doors in the map: each clip swings one door open
 mixer=new T.AnimationMixer(root);
 for(const clip of clips){const track=clip.tracks.find(t=>{const n=t.getValueSize();return t.values.some((v,i)=>Math.abs(v-t.values[i%n])>.01);});if(!track)continue;
  const node=root.getObjectByName(track.name.slice(0,track.name.lastIndexOf('.')));if(!node)continue;
  const act=mixer.clipAction(new T.AnimationClip(clip.name,clip.duration,[track]));act.setLoop(T.LoopOnce);act.clampWhenFinished=true;act.play();act.paused=true;
  const meshes=[];node.traverse(m=>{if(m.isMesh)meshes.push(m);});doors.push({act,meshes,at:new T.Box3().setFromObject(node).getCenter(V()),open:0,time:clip.duration});}
 if(cfg.shadows===false)sun.intensity=.7;if(cfg.ambient)scene.add(new T.AmbientLight(0xfff2e6,cfg.ambient));
 const c=bounds.getCenter(V()),r=bounds.getSize(V()).length()/2;sun.position.copy(c).add(V(r*.5,r,r*.3));sun.target.position.copy(c);
 Object.assign(sun.shadow.camera,{left:-r,right:r,top:r,bottom:-r,far:r*3});sun.shadow.camera.updateProjectionMatrix();
 // spawn points: the lowest floor with headroom under each grid cell
 const found=[];for(let i=1;i<12;i++)for(let j=1;j<12;j++){
  const x=T.MathUtils.lerp(bounds.min.x,bounds.max.x,i/12),z=T.MathUtils.lerp(bounds.min.z,bounds.max.z,j/12);
  const hits=cast(V(x,bounds.max.y+1,z),V(0,-1,0),1e4);
  for(let k=hits.length-1;k>=0;k--){const h=hits[k],up=h.face.normal.clone().transformDirection(h.object.matrixWorld).y;
   if(up>.7&&(k===0||hits[k-1].distance<h.distance-1.9)){found.push(h.point.clone());break;}}
 }
 if(cfg.spawns)spawns=cfg.spawns.map(p=>V(...p));else if(found.length){const m=found[found.length>>1];spawns=[m,...found.filter(p=>p!==m).sort((a,b)=>b.distanceTo(m)-a.distanceTo(m))];}
}
const mapReady=loadMap().then(()=>quality());
function swing(dt){ // doors open when a visible player is close
 const near=[];for(const [,b] of bodies)if(b.g.visible)near.push(b.g.position);
 for(const d of doors){const want=near.some(p=>Math.hypot(p.x-d.at.x,p.z-d.at.z)<2.3&&Math.abs(p.y+1.1-d.at.y)<2)?1:0;if(d.open===want)continue;
  if(want&&d.open===0)beep(130,.25,Math.max(0,.12-cam.position.distanceTo(d.at)*.01),'square');
  d.open=want?Math.min(1,d.open+dt*3):Math.max(0,d.open-dt*2);d.act.time=d.open*d.time*.999;for(const m of d.meshes)m.userData.open=d.open>.15;}
 mixer?.update(0);
}
// ---------- state ----------
let my,state,me,yaw=0,pitch=-.15,air=false,vy=0,follow=0,stick={x:0,y:0};
const pos=V(),vel=V(),fly=V(0,6,8),keys={},bodies=new Map();
function note(t){const d=document.createElement('div');d.textContent=t;$('notes').append(d);beep(880,.15,.05);setTimeout(()=>d.remove(),4000);}
function big(t,ms=2500){$('big').textContent=t;clearTimeout(big.t);big.t=setTimeout(()=>$('big').textContent='',ms);}
const show=()=>{$('menu').hidden=false;document.exitPointerLock?.();},play=()=>{$('menu').hidden=true;if(!coarse)R.domElement.requestPointerLock();};
for(const k of ['name','body','tint','sens','gfx']){const v=localStorage.getItem('vanish-'+k);if(v)$(k).value=v;$(k).addEventListener('change',()=>{localStorage.setItem('vanish-'+k,$(k).value);quality();});}
function quality(){const q=+$('gfx').value;R.setPixelRatio([.65,1,Math.min(devicePixelRatio,1.5)][q]);R.shadowMap.enabled=q>0;sun.castShadow=q===2&&cfg.shadows!==false;R.setSize(innerWidth,innerHeight);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();}
if(coarse&&!localStorage.getItem('vanish-gfx'))$('gfx').value=0;quality();addEventListener('resize',quality);
for(const b of document.querySelectorAll('[data-mode]'))b.onclick=()=>{audio();sock.emit('join',{mode:b.dataset.mode,code:$('code').value,name:$('name').value,look:{body:$('body').value,tint:$('tint').value}},r=>{if(r.error)note(r.error);else my=r.id;});};
for(const k of ['ready','start','again'])$(k).onclick=()=>sock.emit(k);
$('resume').onclick=play;
const LABEL={seekers:'Starting seekers',max:'Maximum seekers',duration:'Match seconds',hide:'Hiding seconds',speed:'Hider speed',seekSpeed:'Seeker speed',radius:'Catch radius (m)',jump:'Jumping',crouch:'Crouching',convert:'Caught become seekers',private:'Private room'};
for(const k in LABEL){const l=document.createElement('label'),i=document.createElement('input'),flag=['jump','crouch','convert','private'].includes(k);
 i.type=flag?'checkbox':'number';i.step='any';i.id='set-'+k;i.onchange=()=>sock.emit('settings',{[k]:flag?i.checked:+i.value});l.append(LABEL[k],i);$('settings').append(l);}
// ---------- network ----------
sock.on('note',note);
sock.on('spawn',async s=>{await mapReady;pos.copy(spawns[s.seeker?0:1+s.i%Math.max(1,spawns.length-1)]||spawns[0]);vel.set(0,0,0);big(s.seeker?'You are a SEEKER':'You are a HIDER\nFind a hiding place');});
sock.on('pos',p=>pos.set(p.x,p.y,p.z));
sock.on('release',()=>{big('Seekers released!');beep(160,1,.25,'sawtooth');});
sock.on('caught',c=>{note(`${c.by} caught ${c.name}`+(c.became?', now a seeker':''));beep(110,.8,.25,'square');if(c.id===my){big(c.became?'CAUGHT!\nYou are now a seeker':'CAUGHT!\nSpectating: fly with WASD');fly.copy(pos).y+=3;}});
sock.on('disconnect',()=>{note('Lost connection');show();});
sock.on('state',s=>{
 const prev=state?.phase;state=s;me=s.players.find(p=>p.id===my);if(!me)return;
 const lob=s.phase==='lobby',res=s.phase==='results',host=s.host===my;
 $('home').hidden=true;$('lobby').hidden=!lob;$('results').hidden=!res;$('resume').hidden=lob||res;$('pad').hidden=$('stick').hidden=lob||res;if(!coarse)$('stick').hidden=true;
 if(lob){$('room').textContent=`Room ${s.code} · ${s.players.length}/12 players`;
  const t=s.players.map(p=>`${p.id===s.host?'★ ':''}${p.name}${p.id===my?' (you)':''}: ${p.ready?'ready':'not ready'}`).join('\n');$('players').style.whiteSpace='pre-line';if($('players').textContent!==t)$('players').textContent=t;
  for(const k in LABEL){const i=$('set-'+k);i.disabled=!host;if(document.activeElement!==i){if(i.type==='checkbox')i.checked=s.set[k];else i.value=s.set[k];}}}
 $('start').hidden=$('again').hidden=!host;
 if(prev!==s.phase){
  if(res){$('winner').textContent=s.winner+' win!';const r=s.result;$('stats').style.whiteSpace='pre-line';
   $('stats').textContent=`Match: ${r.duration}s · Caught: ${r.caught} · Seekers: ${r.seekers}\n`+r.stats.map(p=>`${p.name} (${p.first}): ${p.catches} catches, lasted ${p.survived}s`).join('\n');
   const won=(s.winner==='Seekers')===(me.role==='seeker');[0,1,2].forEach(i=>setTimeout(()=>beep((won?[440,550,660]:[330,262,196])[i],.35,.15),i*220));show();}
  else if(lob)show();else if(s.phase==='hide'){follow=0;play();}
 }
 for(const p of s.players){
  let b=bodies.get(p.id);const seeker=p.role==='seeker';
  if(b&&b.seeker!==seeker){scene.remove(b.g);bodies.delete(p.id);b=null;}
  if(!b){const g=new T.Group(),c=character(new T.Group(),false,null,p.look);g.add(c);g.visible=false;
   if(seeker){const m=new T.Mesh(new T.OctahedronGeometry(.12),new T.MeshBasicMaterial({color:0xff3020}));m.position.y=2.15;const ring=new T.Mesh(new T.TorusGeometry(.35,.03,8,24),m.material);ring.rotation.x=Math.PI/2;ring.position.y=1.15;g.add(m,ring);}
   scene.add(g);bodies.set(p.id,b={g,c,seeker,step:0});}
  b.p=p;
 }
 for(const [id,b] of bodies)if(!s.players.some(p=>p.id===id)){scene.remove(b.g);bodies.delete(id);}
});
// ---------- input ----------
function action(k){
 if(k==='KeyF'&&me?.role==='seeker')sock.emit('catch');
 if(k==='KeyV')follow++;
 if(k==='Menu')show();
 if(k==='Space'&&!air&&state?.set.jump&&me?.role!=='spectator'){vy=4.6;air=true;beep(160,.1,.08);}
}
onkeydown=e=>{if(e.target.tagName==='INPUT')return;if(e.code==='Space')e.preventDefault();keys[e.code]=true;if(!e.repeat)action(e.code);};
onkeyup=e=>keys[e.code]=false;
for(const b of document.querySelectorAll('#pad button')){const k=b.dataset.k,hold=k==='KeyC'||k==='ShiftLeft';
 b.onpointerdown=()=>{keys[k]=hold?!keys[k]:true;action(k);};if(!hold)b.onpointerup=()=>keys[k]=false;}
const look=(dx,dy)=>{const s=$('sens').value*.001;yaw-=dx*s;pitch=T.MathUtils.clamp(pitch-dy*s,-1.3,1.1);};
onmousemove=e=>{if(document.pointerLockElement)look(e.movementX,e.movementY);};
let lookId,moveId,lx,ly;
R.domElement.onpointerdown=e=>{if(e.pointerType==='touch'){lookId=e.pointerId;lx=e.clientX;ly=e.clientY;}else if(document.pointerLockElement)action('KeyF');else if(state&&state.phase!=='lobby')play();};
const joy=e=>{const r=$('stick').getBoundingClientRect(),x=(e.clientX-r.x-60)/50,y=(e.clientY-r.y-60)/50,l=Math.max(1,Math.hypot(x,y));stick={x:x/l,y:y/l};};
$('stick').onpointerdown=e=>{moveId=e.pointerId;joy(e);};
addEventListener('pointermove',e=>{if(e.pointerId===moveId)joy(e);if(e.pointerId===lookId){look((e.clientX-lx)*2,(e.clientY-ly)*2);lx=e.clientX;ly=e.clientY;}});
addEventListener('pointerup',e=>{if(e.pointerId===moveId){moveId=null;stick={x:0,y:0};}if(e.pointerId===lookId)lookId=null;});
// ---------- loop ----------
function walk(step,crouch){ // stop or slide at walls
 for(let pass=0;pass<2;pass++){const len=step.length();if(len<1e-4)return;const dir=step.clone().normalize();let hit;
  for(const h of crouch?[.45,.9]:[.45,1,1.6]){hit=cast(V(pos.x,pos.y+h,pos.z),dir,len+.3)[0];if(hit)break;}
  if(!hit){pos.add(step);return;}
  const n=hit.face.normal.clone().transformDirection(hit.object.matrixWorld).setY(0).normalize();if(n.dot(dir)>0)n.negate();step.addScaledVector(n,-step.dot(n));}
}
let then=0,sent=0,beat=0;
R.setAnimationLoop(now=>{
 const dt=Math.min(.05,(now-then)/1000);then=now;
 const playing=me&&state.phase!=='lobby';
 if(playing){
  const spec=me.role==='spectator'||!me.role,seeker=me.role==='seeker',held=state.phase==='results'||(state.phase==='hide'&&seeker);
  const f=(keys.KeyW?1:0)-(keys.KeyS?1:0)-stick.y,r=(keys.KeyD?1:0)-(keys.KeyA?1:0)+stick.x,norm=Math.max(1,Math.hypot(f,r));
  const wish=V(-Math.sin(yaw)*f+Math.cos(yaw)*r,0,-Math.cos(yaw)*f-Math.sin(yaw)*r).divideScalar(norm);
  const sprint=keys.ShiftLeft||Math.hypot(stick.x,stick.y)>.97,crouch=!spec&&state.set.crouch&&(keys.KeyC||keys.ControlLeft);
  if(spec){const s=(sprint?14:6)*dt;fly.addScaledVector(wish,s);fly.y+=((keys.Space?1:0)-(keys.KeyC||keys.ControlLeft?1:0))*s;}
  else{
   const speed=(seeker?state.set.seekSpeed:state.set.speed)*(crouch?.5:sprint?1.65:1);
   vel.lerp(wish.multiplyScalar(held?0:speed),Math.min(1,dt*10));walk(vel.clone().multiplyScalar(dt),crouch);
   vy-=13*dt;const floor=cast(V(pos.x,pos.y+.6,pos.z),V(0,-1,0),.6+Math.max(.15,-vy*dt))[0];
   if(vy<=0&&floor){if(air&&vy<-3)footstep('stone',.5,0,false);pos.y=floor.point.y;vy=0;air=false;}else{pos.y+=vy*dt;air=true;}
   if(solids.length&&pos.y<(cfg.killY??bounds.min.y-5)){pos.copy(spawns[1]||spawns[0]);vy=0;}
   if(now-sent>66){sent=now;sock.emit('move',{x:pos.x,y:pos.y,z:pos.z,yaw,crouch:!!crouch,air});}
  }
  // camera
  const back=V(0,0,1).applyEuler(new T.Euler(pitch,yaw,0,'YXZ')),others=state.players.filter(p=>p.x!==undefined&&p.id!==my);
  const target=spec&&follow%(others.length+1)?others[follow%(others.length+1)-1]:null;
  if(spec&&!target)cam.position.copy(fly);
  else{const head=target?V(target.x,target.y+1.5,target.z):V(pos.x,pos.y+(crouch?1.05:1.55),pos.z),hit=cast(head,back,3.4)[0];cam.position.copy(head).addScaledVector(back,hit?Math.max(.2,hit.distance-.2):3.4);}
  cam.rotation.set(pitch,yaw,0,'YXZ');
  const hiders=state.players.filter(p=>p.role==='hider').length,seekers=state.players.filter(p=>p.role==='seeker').length,left=`${Math.floor(state.left/60)}:${String(state.left%60).padStart(2,'0')}`;
  const goal=spec?(target?`Watching ${target.name} (${target.role})`:'Free camera · V follows a player'):seeker?'Get close and catch with F or click':'Stay hidden until time runs out';
  const hud=`${state.phase==='hide'?'HIDING':state.phase==='seek'?'SEEKING':'OVER'}  ${left}\n${(me.role||'').toUpperCase()} · Hiders ${hiders} · Seekers ${seekers}/${state.set.max}\n${goal}`;
  if($('hud').textContent!==hud)$('hud').textContent=hud;
  $('blind').hidden=!(seeker&&state.phase==='hide');if(!$('blind').hidden)$('big').textContent='Wait… '+state.left;
  // heartbeat-style music: faster once seekers are out, and countdown ticks
  if(state.phase!=='results'&&now-beat>(state.phase==='hide'?900:520)){beat=now;beep(state.left<=5?880:state.phase==='hide'?98:73,.18,state.left<=5?.12:.07,'triangle');}
 }else{const a=now*.00012;if(cfg.view){cam.position.set(...cfg.view[0]);const t=cfg.view[1];cam.lookAt(t[0]+Math.sin(a)*3,t[1],t[2]);}else{cam.position.set(Math.sin(a)*14,8,Math.cos(a)*14);cam.lookAt(0,1,0);}$('blind').hidden=true;$('hud').textContent='';}
 for(const [id,b] of bodies){const p=b.p,own=id===my,active=(p.role==='hider'||p.role==='seeker')&&(own||p.x!==undefined);
  const was=b.g.visible;b.g.visible=playing&&active;if(!b.g.visible)continue;
  const goal=own?pos:V(p.x,p.y,p.z),before=b.g.position.clone();b.g.position.lerp(goal,own||!was?1:Math.min(1,dt*12));
  const moved=was?Math.hypot(b.g.position.x-before.x,b.g.position.z-before.z):0;
  const want=own?(moved>.004?Math.atan2(-vel.x,-vel.z):b.g.rotation.y):p.yaw;
  b.g.rotation.y+=Math.atan2(Math.sin(want-b.g.rotation.y),Math.cos(want-b.g.rotation.y))*Math.min(1,dt*12);
  const crouching=own?!!(state.set.crouch&&(keys.KeyC||keys.ControlLeft)):p.crouch;
  b.c.userData.animate?.(moved/Math.max(dt,.001),crouching,own?air:p.air,dt,now/1000);
  b.step+=moved;if(b.step>1.4){b.step=0;const d=b.g.position.distanceTo(cam.position);if(!crouching)footstep(solids.length?'stone':'grass',own?.4:Math.max(0,1-d/20),0,false);}
 }
 swing(dt);R.render(scene,cam);
});
