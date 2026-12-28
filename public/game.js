import * as T from '/three.js';
import {WALLS,PROPS,TYPES,blocked} from '/map.js';
const $=id=>document.getElementById(id),sock=io();
const R=new T.WebGLRenderer({antialias:true});document.body.prepend(R.domElement);
R.toneMapping=T.ACESFilmicToneMapping;
const scene=new T.Scene();scene.background=new T.Color(0x07080a);scene.fog=new T.FogExp2(0x07080a,.045);
const cam=new T.PerspectiveCamera(75,1,.05,70);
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
function make(type){
 const g=new T.Group(),legs=(w,d,h)=>{for(const x of [-w,w])for(const z of [-d,d])add(g,box(.07,h,.07),metal,x,h/2,z);};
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
function person(c){const g=new T.Group(),m=mat({color:c});add(g,new T.CapsuleGeometry(.28,.7,4,10),m,0,.65,0);add(g,new T.SphereGeometry(.2,16,12),mat({color:0x9c7a65}),0,1.5,0);
 for(const x of [-.36,.36])add(g,box(.12,.65,.14),m,x,.85,0);return g;}
// map
const floor=add(scene,new T.PlaneGeometry(48,30),mat({map:tex('#4b4a42',64,16,10),roughness:.55}),0,0,0);floor.rotation.x=-Math.PI/2;
add(scene,new T.PlaneGeometry(48,30),mat({color:0x24231f}),0,3.2,0).rotation.x=Math.PI/2;
const wall=mat({map:tex('#6f7462',128,3,1)}),dado=mat({color:0x2f3b33});
for(const [x,z,w,d] of WALLS){add(scene,box(w,3.2,d),wall,x,1.6,z);add(scene,box(w+.04,1,d+.04),dado,x,.5,z);}
for(const [t,x,z] of PROPS){const p=make(t);p.position.set(x,0,z);scene.add(p);}
for(const x of [-16,0,16])for(const s of [-1,1]){add(scene,box(6,1.5,.06),mat({color:0x142a20}),x,1.7,s*14.77);
 add(scene,box(2,1.3,.05),mat({color:0x1a2b44,emissive:0x122240}),x+5.5,1.9,s*14.76);}
for(let x=-22;x<23;x+=.75)if(Math.abs(x%16)>2&&Math.abs(Math.abs(x)-16)>2)add(scene,box(.7,2,.35),metal,x,1,-2.65);
scene.add(new T.HemisphereLight(0x55607a,0x1a140e,.7));
const lamps=[-16,0,16].flatMap(x=>[-8,0,8].map(z=>{const l=new T.PointLight(0xcfe0c8,14,14);l.position.set(x,2.9,z);scene.add(l);add(scene,box(1.4,.05,.25),mat({emissive:0x8fa890}),x,3.17,z);return l;}));
const torch=new T.SpotLight(0xfff0d0,0,22,.45,.5,1.2);torch.shadow.mapSize.set(512,512);scene.add(torch,torch.target);
function quality(){const q=+$('gfx').value;R.setPixelRatio([.6,1,Math.min(devicePixelRatio,1.5)][q]);R.shadowMap.enabled=q===2;torch.castShadow=q===2;
 scene.traverse(o=>{if(o.material)o.material.needsUpdate=true;});R.setSize(innerWidth,innerHeight);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();}
$('gfx').onchange=quality;onresize=quality;quality();
// audio
let ac;function beep(f,d,v=.08,type='sine'){if(!ac)return;const o=ac.createOscillator(),g=ac.createGain();o.type=type;o.frequency.value=f;g.gain.value=v;
 g.gain.exponentialRampToValueAtTime(.001,ac.currentTime+d);o.connect(g).connect(ac.destination);o.start();o.stop(ac.currentTime+d);}
function sound(){if(ac)return;ac=new AudioContext();for(const f of [49,52.5]){const o=ac.createOscillator(),g=ac.createGain();o.frequency.value=f;g.gain.value=.04;o.connect(g).connect(ac.destination);o.start();}}
// state and network
let my,state,me,yaw=0,pitch=0,x=0,z=0,y=0,vy=0,third=true,light=false,msg='';
const keys={},bodies=new Map();let stick={x:0,y:0};
for(const b of document.querySelectorAll('[data-mode]'))b.onclick=()=>{sound();sock.emit('join',{mode:b.dataset.mode,name:$('name').value,code:$('code').value},r=>{if(r.error)alert(r.error);else my=r.id;});};
$('hunters').onchange=e=>sock.emit('hunters',+e.target.value);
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
 const text=lob?`Room code: ${s.code} · Abandoned School · ${s.players.length}/12\n${s.players.map(p=>p.name).join(', ')}`:`${s.winner} win!`;
 if($('lobby').innerText!==text)$('lobby').innerText=text;
 $('resume').hidden=lob;
 if(prev!==s.phase){if(lob||s.phase==='results'){$('menu').style.display='flex';document.exitPointerLock();}else if(s.phase==='hide'){light=false;play();}beep(220,.6,.15,'triangle');}
 for(const p of s.players){
  const kind=p.prop||p.role||'survivor';let b=bodies.get(p.id);
  if(!b||b.kind!==kind){if(b)scene.remove(b.o);const o=p.prop?make(p.prop):person(p.role==='hunter'?0x6e1210:0x2d4a63);
   o.position.set(p.x,0,p.z);o.scale.setScalar(.2);scene.add(o);bodies.set(p.id,b={o,kind});if(p.id===my&&prev)beep(600,.2);}
  b.p=p;
 }
 for(const [id,b] of bodies)if(!s.players.some(p=>p.id===id)){scene.remove(b.o);bodies.delete(id);}
});
function action(k){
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
document.onpointerlockchange=()=>{if(!document.pointerLockElement&&state&&state.phase!=='lobby')$('menu').style.display='flex';};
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
let then=0,sent=0,step=0;
R.setAnimationLoop(now=>{
 const dt=Math.min(.05,(now-then)/1000);then=now;
 lamps.forEach((l,i)=>l.intensity=i%4===1&&Math.sin(now/70+i)*Math.sin(now/310)>.5?2:14);
 if(me&&state.phase!=='lobby'){
  const frozen=state.phase==='results'||(state.phase==='hide'&&me.role==='hunter'),spec=!me.alive;
  let f=(keys.KeyW?1:0)-(keys.KeyS?1:0)-stick.y,s=(keys.KeyD?1:0)-(keys.KeyA?1:0)+stick.x;
  const l=Math.max(1,Math.hypot(f,s)),crouch=keys.KeyC||keys.ControlLeft,sp=crouch?1.8:keys.ShiftLeft?(me.role==='hunter'?5.8:5.3):3.4;
  const mx=(-Math.sin(yaw)*f+Math.cos(yaw)*s)/l*sp*dt,mz=(-Math.cos(yaw)*f-Math.sin(yaw)*s)/l*sp*dt,r=me.prop?TYPES[me.prop][0]:.3;
  if(!frozen){if(spec||!blocked(x+mx,z,r))x+=mx;if(spec||!blocked(x,z+mz,r))z+=mz;}
  vy-=12*dt;y=Math.max(0,y+vy*dt);if(!y)vy=0;
  if((mx||mz)&&!frozen&&!spec&&!me.prop&&(step+=dt*sp)>1.7){step=0;beep(70,.12,.12,'square');}
  if(now-sent>66){sent=now;sock.emit('move',{x,z,y,yaw,light});}
  const h=(me.prop?TYPES[me.prop][1]:crouch?1:1.6)+y,head=new T.Vector3(x,h,z),dir=new T.Vector3(0,0,-1).applyEuler(new T.Euler(pitch,yaw,0,'YXZ'));
  cam.position.copy(head);
  if(third||me.prop){for(let d=.2;d<=3;d+=.2){const c=head.clone().addScaledVector(dir,-d);if(blocked(c.x,c.z,.15)||c.y>3||c.y<.2)break;cam.position.copy(c);}}
  cam.rotation.set(pitch,yaw,0,'YXZ');
  torch.position.copy(head);torch.target.position.copy(head).add(dir);torch.intensity=light?60:0;
  const left=state.players.filter(p=>p.role==='survivor'&&p.alive).length;
  const hud=`${me.role==='hunter'?'HUNTER':'SURVIVOR'}${spec?' (spectating)':''} · ${state.phase==='hide'?(frozen?'Wait, survivors are hiding':'HIDE'):state.phase} ${Math.floor(state.end/60)}:${String(state.end%60).padStart(2,'0')} · Survivors: ${left} ${msg}`;
  if($('hud').textContent!==hud)$('hud').textContent=hud;
  R.domElement.style.filter=frozen&&state.phase==='hide'?'brightness(0)':'';
 }else{cam.position.set(-20,1.7,0);cam.rotation.set(0,-Math.PI/2,0);}
 for(const [id,b] of bodies){const p=b.p,own=id===my,o=b.o;
  o.visible=p.alive&&state.phase!=='lobby'&&!(own&&!third&&!p.prop);
  const tx=own?x:p.x,tz=own?z:p.z,k=own?1:Math.min(1,dt*12);
  o.position.x+=(tx-o.position.x)*k;o.position.z+=(tz-o.position.z)*k;o.position.y=own?y:p.y;
  if(!p.prop)o.rotation.y=own?yaw:p.yaw;o.scale.setScalar(Math.min(1,o.scale.x+dt*4));}
 R.render(scene,cam);
});
