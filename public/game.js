import * as T from '/three.js';
import {swap,character} from '/models.js';
import {PROPS,TYPES,blocked,ground,surface} from '/map.js';
import {world,cut} from '/world.js';
import {GENS} from '/map.js';
import {shot} from '/actors.js';
import {person,audio,beep,footstep} from '/actors.js';
const $=id=>document.getElementById(id),sock=io();
const R=new T.WebGLRenderer({antialias:true});document.body.prepend(R.domElement);
R.toneMapping=T.ACESFilmicToneMapping;
const scene=new T.Scene();scene.background=new T.Color(0x3d3a55);scene.fog=new T.FogExp2(0x3d3a55,.02);
const cam=new T.PerspectiveCamera(75,1,.05,130);
function tex(base,grid,rx,ry){
 const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');
 g.fillStyle=base;g.fillRect(0,0,256,256);
 for(let i=0;i<2500;i++){g.fillStyle=`rgba(${i%2?0:255},${i%2?0:240},${i%2?0:210},.07)`;g.fillRect(Math.random()*256,Math.random()*256,1+Math.random()*7,1+Math.random()*3);}
 g.strokeStyle='#0007';g.lineWidth=3;for(let i=0;i<=256;i+=grid){g.strokeRect(i,-4,0,264);g.strokeRect(-4,i,264,0);}
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(rx,ry);return t;
}
const mat=(o)=>new T.MeshStandardMaterial({roughness:.85,...o});
const wood=mat({map:tex('#5a3d24',64,1,1),roughness:.6}),metal=mat({color:0x56636b,metalness:.6,roughness:.45}),
 card=mat({map:tex('#8a6a42',128,1,1)}),clay=mat({color:0x8a3f28}),leaf=mat({color:0x33502a}),
 glow=mat({color:0x223322,emissive:0x3a7a55}),shade=mat({color:0xb59b6a,emissive:0x3a2a10});
function add(g,geo,m,x,y,z){const o=new T.Mesh(geo,m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;g.add(o);return o;}
const box=(w,h,d)=>new T.BoxGeometry(w,h,d),cyl=(a,b,h)=>new T.CylinderGeometry(a,b,h,14);
const GLB={barrel:'wine_barrel_01',drum:'Barrel_02',box:'plastic_crate_02',lantern:'wooden_lantern_01',bottles:'wine_bottles_01'};
function make(type){
 if(type==='drum')return swap(shape('barrel'),GLB.drum);
 if(type==='lantern'||type==='bottles')return swap(new T.Group(),GLB[type]);
 return GLB[type]?swap(shape(type),GLB[type]):shape(type);
}
function shape(type){
 const g=new T.Group(),legs=(w,d,h)=>{for(const x of [-w,w])for(const z of [-d,d])add(g,box(.07,h,.07),metal,x,h/2,z);};
 if(type==='cabinet'){add(g,box(.9,1.7,.5),wood,0,.85,0);for(const i of [-.06,.06])add(g,box(.03,.25,.04),metal,i,.95,.27);add(g,box(.02,1.55,.01),metal,0,.85,.256);}
 if(type==='rock'){const r=add(g,new T.DodecahedronGeometry(.55,1),mat({color:0x67665f,flatShading:true}),0,.3,0);r.scale.set(1.1,.7,.9);}
 if(type==='bush')for(let i=0;i<9;i++)add(g,new T.IcosahedronGeometry(.27,1),leaf,Math.cos(i*2.4)*.3,.25+(i%3)*.2,Math.sin(i*2.4)*.3);
 if(type==='chair'){legs(.22,.22,.5);add(g,box(.55,.08,.55),wood,0,.52,0);add(g,box(.55,.45,.07),wood,0,.85,.24);}
 if(type==='table'){legs(.6,.35,.75);add(g,box(1.4,.08,.85),wood,0,.78,0);}
 if(type==='box'){add(g,box(.8,.75,.8),card,0,.38,0);add(g,box(.84,.06,.2),wood,0,.77,0);}
 if(type==='barrel'){add(g,cyl(.38,.38,1.1),wood,0,.55,0);for(const y of [.2,.9])add(g,cyl(.4,.4,.07),metal,0,y,0);}
 if(type==='lamp'){add(g,cyl(.22,.25,.06),metal,0,.03,0);add(g,cyl(.03,.03,1.4),metal,0,.72,0);add(g,cyl(.16,.3,.3),shade,0,1.45,0);}
 if(type==='computer'){add(g,box(.6,.42,.08),metal,0,.38,0);add(g,box(.52,.34,.02),glow,0,.38,.05);add(g,box(.1,.18,.1),metal,0,.09,0);add(g,box(.55,.04,.2),metal,0,.02,.28);}
 if(type==='pot'){add(g,cyl(.28,.18,.4),clay,0,.2,0);for(let i=0;i<5;i++)add(g,new T.ConeGeometry(.08,.45,6),leaf,Math.cos(i*1.3)*.1,.55,Math.sin(i*1.3)*.1).rotation.z=Math.cos(i*1.3)*-.4;}
 if(type==='dustbin'){add(g,cyl(.3,.24,.8),metal,0,.4,0);add(g,cyl(.32,.32,.07),metal,0,.85,0);}
 return g;
}
const env=world(scene),lamps=env.lights;
for(const [t,x,z,a] of PROPS){const o=make(t);o.position.set(x,ground(x,z),z);o.rotation.y=a;scene.add(o);}
const torch=new T.SpotLight(0xfff0d0,0,30,.52,.65,1);torch.shadow.mapSize.set(512,512);scene.add(torch,torch.target);
if(matchMedia('(pointer:coarse)').matches)$('gfx').value=0;
function quality(){const q=+$('gfx').value;R.setPixelRatio([.7,Math.min(devicePixelRatio,1.25),Math.min(devicePixelRatio,1.75)][q]);R.shadowMap.enabled=q===2;env.quality(q);torch.castShadow=q===2;
 scene.traverse(o=>{if(o.material)o.material.needsUpdate=true;});R.setSize(innerWidth,innerHeight);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();}
$('gfx').onchange=quality;onresize=quality;quality();
// state and network
let my,state,me,yaw=0,pitch=0,x=0,z=0,y=0,vy=0,third=true,light=false,msg='';
const keys={},bodies=new Map();let stick={x:0,y:0};
for(const b of document.querySelectorAll('[data-mode]'))b.onclick=()=>{audio();sock.emit('join',{mode:b.dataset.mode,name:$('name').value,code:$('code').value},r=>{if(r.error)alert(r.error);else my=r.id;});};
$('hunters').onchange=e=>sock.emit('hunters',+e.target.value);
$('weapon').onchange=e=>sock.emit('weapon',e.target.value);
$('go').onclick=()=>sock.emit('start');
const play=()=>{$('menu').style.display='none';if(matchMedia('(pointer:fine)').matches)R.domElement.requestPointerLock();};
$('resume').onclick=play;
sock.on('pos',p=>{x=p.x;z=p.z;});
sock.on('caught',n=>{msg=n+' was caught!';beep(90,1,.3,'sawtooth');setTimeout(()=>msg='',3000);});
sock.on('disconnect',()=>{alert('Disconnected from server');location.reload();});
sock.on('state',s=>{
 const prev=state?.phase;state=s;me=s.players.find(p=>p.id===my);if(!me)return;
 $('home').hidden=true;const lob=s.phase==='lobby';
 $('lobby').hidden=!lob&&s.phase!=='results';$('hostbar').hidden=!(lob&&s.host===my);
 const text=lob?`Room code: ${s.code} · Blackwood Grounds · ${s.players.length}/12\n${s.players.map(p=>p.name).join(', ')}`:`${s.winner} win!`;
 if($('lobby').innerText!==text)$('lobby').innerText=text;
 $('resume').hidden=lob;
 $('pad').style.display=lob?'none':'grid';
 document.querySelector('[data-k=KeyF]').textContent=me.role==='survivor'?'Repair (hold F)':(s.weapon==='pistol'?'Shoot (F)':'Strike (F)');
 if(prev!==s.phase){if(lob||s.phase==='results'){$('menu').style.display='flex';document.exitPointerLock();}else if(s.phase==='hide'){light=false;play();}beep(220,.6,.15,'triangle');}
 for(const p of s.players){
  const kind=p.prop||(p.role==='hunter'?'hunter'+s.weapon:'survivor');let b=bodies.get(p.id);
  if(!b||b.kind!==kind){if(b)scene.remove(b.o);const o=p.prop?make(p.prop):character(person(p.role==='hunter'),p.role==='hunter',s.weapon);
   o.position.set(p.x,0,p.z);o.scale.setScalar(.2);scene.add(o);bodies.set(p.id,b={o,kind});if(p.id===my&&prev)beep(600,.2);}
  b.p=p;
 }
 for(const [id,b] of bodies)if(!s.players.some(p=>p.id===id)){scene.remove(b.o);bodies.delete(id);}
});
const hand=swap(new T.Group(),'vintage_flashlight'),view=new T.Group();view.add(hand);view.position.set(.24,-.27,-.45);view.rotation.y=Math.PI;cam.add(view);scene.add(cam);
const near=p=>{const dx=p.x-x,dz=p.z-z,d=Math.hypot(dx,dz);return [Math.max(0,1-d/30),(dx*Math.cos(yaw)-dz*Math.sin(yaw))/(d+1)];};
function scream(vol,pan){for(const [f,l] of [[620,.9],[910,.6],[1340,.4]])beep(f+Math.random()*120,l,vol*.12,'sawtooth',pan);footstep('grass',vol,pan,false);}
sock.on('taunt',id=>{const p=state?.players.find(q=>q.id===id);if(!p)return;const [v,pan]=near(p);[700,950,700].forEach((f,i)=>setTimeout(()=>beep(f,.18,v*.3,'square',pan),i*170));});
sock.on('attack',id=>{const p=state?.players.find(q=>q.id===id);if(!p)return;const [v,pan]=near(p);if(state.weapon==='pistol')shot(id===my?.9:v,id===my?0:pan);else beep(200,.15,v*.3,'triangle',pan);});
function action(k){
 if(k==='Menu'){$('menu').style.display='flex';document.exitPointerLock?.();}
 if(k==='KeyT')sock.emit('taunt');
 if(k==='KeyV')third=!third;
 if(k==='KeyG'){light=!light;beep(1200,.05);}
 if(k==='KeyF')sock.emit('catch');
 if(k==='Space'&&y===0)vy=4;
 if(k==='KeyE'){ // nearest prop in front
  let best=null,bd=3;const fx=-Math.sin(yaw),fz=-Math.cos(yaw);
  for(const [t,px,pz] of PROPS){const dx=px-x,dz=pz-z,d=Math.hypot(dx,dz);if(d<bd&&(dx*fx+dz*fz)/d>.6){bd=d;best=t;}}
  if(best||me?.prop)sock.emit('transform',best);
 }
}
onkeydown=e=>{if(e.target.tagName==='INPUT')return;if(e.code==='Space')e.preventDefault();keys[e.code]=true;if(!e.repeat)action(e.code);};
onkeyup=e=>keys[e.code]=false;
for(const b of document.querySelectorAll('#pad button')){const k=b.dataset.k;
 b.onpointerdown=()=>{keys[k]=k==='ShiftLeft'||k==='KeyC'?!keys[k]:true;action(k);};
 if(k!=='ShiftLeft'&&k!=='KeyC')b.onpointerup=b.onpointercancel=()=>keys[k]=false;}
const look=(dx,dy)=>{yaw-=dx*.003;pitch=Math.max(-1.2,Math.min(1.2,pitch-dy*.003));};
onmousemove=e=>{if(document.pointerLockElement)look(e.movementX,e.movementY);};
onmousedown=e=>{if(document.pointerLockElement)action('KeyF');else if(e.target===R.domElement&&state&&state.phase!=='lobby')play();};
let lookId,lx,ly,moveId;
function joy(e){const r=$('stick').getBoundingClientRect(),dx=(e.clientX-r.x-60)/50,dy=(e.clientY-r.y-60)/50,l=Math.max(1,Math.hypot(dx,dy));stick={x:dx/l,y:dy/l};}
$('stick').onpointerdown=e=>{moveId=e.pointerId;joy(e);};
R.domElement.onpointerdown=e=>{if(e.pointerType==='touch'){lookId=e.pointerId;lx=e.clientX;ly=e.clientY;}};
addEventListener('pointermove',e=>{if(e.pointerId===moveId)joy(e);if(e.pointerId===lookId){look((e.clientX-lx)*2,(e.clientY-ly)*2);lx=e.clientX;ly=e.clientY;}});
for(const ev of ['pointerup','pointercancel'])addEventListener(ev,e=>{if(e.pointerId===moveId){moveId=null;stick={x:0,y:0};}if(e.pointerId===lookId)lookId=null;});
let then=0,sent=0,step=0,vx=0,vz=0;
R.setAnimationLoop(now=>{
 const dt=Math.min(.05,(now-then)/1000);then=now;
 env.tick(now/1000,state?.gens);lamps.forEach((l,i)=>l.intensity=l.userData.power*(l.userData.street&&Math.sin(now/47+i*9)*Math.sin(now/230+i*4)*Math.sin(now/900+i)>.25?.08:1));
 if(me&&state.phase!=='lobby'){
  const frozen=state.phase==='results'||(state.phase==='hide'&&me.role==='hunter'),spec=!me.alive;
  let f=(keys.KeyW?1:0)-(keys.KeyS?1:0)-stick.y,s=(keys.KeyD?1:0)-(keys.KeyA?1:0)+stick.x;
  const l=Math.max(1,Math.hypot(f,s)),crouch=keys.KeyC||keys.ControlLeft,sp=crouch?1.6:keys.ShiftLeft||Math.hypot(stick.x,stick.y)>.97?(me.role==='hunter'?5.8:5.3):2.9;
  let mx=(-Math.sin(yaw)*f+Math.cos(yaw)*s)/l*sp*dt,mz=(-Math.cos(yaw)*f-Math.sin(yaw)*s)/l*sp*dt,r=me.prop?TYPES[me.prop][0]:.3;
  const ease=Math.min(1,dt*12);vx+=(mx/dt-vx)*ease||0;vz+=(mz/dt-vz)*ease||0;mx=vx*dt;mz=vz*dt;
  const stuck=spec||blocked(x,z,r*.9);
  if(!frozen){if(stuck||!blocked(x+mx,z,r))x+=mx;if(stuck||!blocked(x,z+mz,r))z+=mz;}
  vy-=12*dt;y=Math.max(0,y+vy*dt);if(!y)vy=0;
  if(now-sent>66){sent=now;sock.emit('move',{x,z,y,yaw,light,crouch:!!crouch,repair:!!keys.KeyF&&me.role==='survivor'});}
  const h=(me.prop?TYPES[me.prop][1]:crouch?1:1.6)+y+ground(x,z),head=new T.Vector3(x,h,z),dir=new T.Vector3(0,0,-1).applyEuler(new T.Euler(pitch,yaw,0,'YXZ'));
  cam.position.copy(head);
  if(third||me.prop){for(let d=.2;d<=3;d+=.2){const c=head.clone().addScaledVector(dir,-d);if(blocked(c.x,c.z,.15)||c.y>ground(c.x,c.z)+(surface(c.x,c.z)==='wood'?3.1:4)||c.y<ground(c.x,c.z)+.2)break;cam.position.copy(c);}}
  cam.rotation.set(pitch,yaw,0,'YXZ');
  torch.position.copy(head);torch.target.position.copy(head).add(dir);torch.intensity=light?60:0;
  const left=state.players.filter(p=>p.role==='survivor'&&p.alive).length;
  const hud=`${me.role==='hunter'?'HUNTER':'SURVIVOR'}${spec?' (spectating)':''} · ${state.phase==='hide'?(frozen?'Wait, survivors are hiding':'HIDE'):state.phase} ${Math.floor(state.end/60)}:${String(state.end%60).padStart(2,'0')} · Survivors: ${left} ${msg}`;
  if($('hud').textContent!==hud)$('hud').textContent=hud;
  const g=GENS.findIndex(([a,b])=>Math.hypot(a-x,b-z)<2),done=state.gens.filter(v=>v>=60).length;
  const tip=`Generators ${done}/5. `+(!spec&&me.role==='survivor'&&g>=0&&!me.prop?(state.gens[g]>=60?'This one is fixed.':`Hold Repair: ${Math.floor(state.gens[g]/.6)}%`):spec?'You are caught. Watch until the match ends.':me.role==='hunter'?(state.phase==='hide'?'Wait while survivors hide.':(state.weapon==='pistol'?'Aim the + at a suspicious object and press Shoot.':'Get within 2 metres and press Strike.')):me.prop?`Disguised: ${me.left}s left. Then pick a different object.`:'Fix all 5 generators to win. Face an object and press Prop to hide.');
  if($('tip').textContent!==tip)$('tip').textContent=tip;
  R.domElement.style.filter=frozen&&state.phase==='hide'?'brightness(0)':'';
 }else{cam.position.set(-20,1.7,0);cam.rotation.set(0,-Math.PI/2,0);}
 for(const [id,b] of bodies){const p=b.p,own=id===my,o=b.o;
  o.visible=p.alive&&state.phase!=='lobby'&&!(own&&!third&&!p.prop);
  const tx=own?x:p.x,tz=own?z:p.z,k=own?1:Math.min(1,dt*12);
  o.position.x+=(tx-o.position.x)*k;o.position.z+=(tz-o.position.z)*k;const gy=ground(o.position.x,o.position.z);o.position.y=gy+(own?y:p.y);
  const moved=b.last?Math.hypot(o.position.x-b.last[0],o.position.z-b.last[1]):0;b.last=[o.position.x,o.position.z];
  b.speed=(b.speed||0)+(Math.min(7,moved/Math.max(dt,.001))-(b.speed||0))*Math.min(1,dt*10);
  o.userData.animate?.(b.speed,own?(keys.KeyC||keys.ControlLeft):p.crouch,(own?y:p.y)>.05,dt,now/1000);
  if(!p.prop&&o.visible!==undefined&&p.alive&&(b.step=(b.step||0)+moved)>1.4){b.step=0;const dx=tx-x,dz=tz-z,dist=Math.hypot(dx,dz);
   footstep(surface(tx,tz),own?.5:Math.max(0,1-dist/18),own?0:(dx*Math.cos(yaw)-dz*Math.sin(yaw))/(dist+1),p.role==='hunter');}
  if(p.role==='hunter'&&b.speed>.5&&now>(b.scream??=now+5000)){b.scream=now+6000+Math.random()*9000;scream(own?.6:near(p)[0],own?0:near(p)[1]);}
  if(!own&&p.role==='hunter'&&me?.role==='survivor'&&Math.hypot(tx-x,tz-z)<12&&now-(b.heart||0)>900){b.heart=now;beep(48,.18,.35);}
  if(!p.prop){const want=own&&(third&&moved>.005&&me.role!=='hunter')?Math.atan2(-(o.position.x-(b.px??o.position.x)),-(o.position.z-(b.pz??o.position.z))):own?(third&&me.role!=='hunter'?o.rotation.y:yaw):p.yaw;
   o.rotation.y+=Math.atan2(Math.sin(want-o.rotation.y),Math.cos(want-o.rotation.y))*Math.min(1,dt*12);}b.px=o.position.x;b.pz=o.position.z;o.scale.setScalar(Math.min(1,o.scale.x+dt*4));}
 view.visible=light&&!third&&!me?.prop&&state?.phase!=='lobby';
 R.render(scene,cam);
});
