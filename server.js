import http from 'node:http';
import fs from 'node:fs';
import {Server} from 'socket.io';
import hide from './hide-server.js';
import {TYPES,PROPS,GENS,blocked} from './public/map.js';
const FILES={'/hide':['public/hide.html','text/html'],'/hide.js':['public/hide.js','text/javascript'],'/bvh.js':['node_modules/three-mesh-bvh/build/index.module.js','text/javascript'],
 '/':['public/index.html','text/html'],'/game.js':['public/game.js','text/javascript'],
 '/map.js':['public/map.js','text/javascript'],'/models.js':['public/models.js','text/javascript'],'/world.js':['public/world.js','text/javascript'],'/actors.js':['public/actors.js','text/javascript'],'/three.js':['node_modules/three/build/three.module.js','text/javascript']};
const DIRS={'/assets/':'public/assets/','/addons/':'node_modules/three/examples/jsm/'};
const MIME={js:'text/javascript',gltf:'model/gltf+json',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',mp3:'audio/mpeg',glb:'model/gltf-binary',json:'application/json'};
function find(url){
 let u=url.split('?')[0];try{u=decodeURIComponent(u);}catch{return;}if(FILES[u])return FILES[u];
 const d=Object.keys(DIRS).find(k=>u.startsWith(k));if(!d||u.includes('..'))return;
 const file=DIRS[d]+u.slice(d.length);
 if(fs.statSync(new URL(file,import.meta.url),{throwIfNoEntry:false})?.isFile())return [file,MIME[file.split('.').pop()]||'application/octet-stream'];
}
const web=http.createServer((q,r)=>{const f=find(q.url);if(!f){r.writeHead(404);return r.end();}
 r.writeHead(200,{'Content-Type':f[1]+';charset=utf-8'});fs.createReadStream(new URL(f[0],import.meta.url)).on('error',()=>r.end()).pipe(r);});
const io=new Server(web,{maxHttpBufferSize:2000});
const rooms=new Map(), HIDE=15, MATCH=480;
const view=r=>({code:r.code,phase:r.phase,host:r.host,hunters:r.hunters,weapon:r.weapon,gens:r.gens,end:Math.max(0,Math.ceil((r.until-Date.now())/1000)),winner:r.winner,
 players:[...r.players.values()].map(({id,name,role,alive,x,z,y,yaw,prop,light,crouch,until})=>({id,name,role,alive,x,z,y,yaw,prop,light,crouch,left:prop?Math.ceil((until-Date.now())/1000):0}))});
const send=r=>io.to(r.code).emit('state',view(r));
function phase(r,p,sec){r.phase=p;r.until=Date.now()+sec*1000;send(r);}
function start(r){
 const l=[...r.players.values()];if(l.length<2)return;
 for(let i=l.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[l[i],l[j]]=[l[j],l[i]];}
 const n=Math.min(r.hunters,l.length-1);
 l.forEach((p,i)=>{Object.assign(p,{role:i<n?'hunter':'survivor',alive:true,prop:null,banned:null,crouch:false,light:false,y:0,yaw:0,x:i<n?-3+i*3:-8.4+i*1.5,z:i<n?22:-8,t:Date.now(),budget:1});
  io.to(p.id).emit('pos',{x:p.x,z:p.z});});
 r.winner=null;r.gens=[0,0,0,0,0];phase(r,'hide',HIDE);
}
function check(r){
 if(r.phase!=='hide'&&r.phase!=='hunt')return;
 const l=[...r.players.values()];
 if(!l.some(p=>p.role==='survivor'&&p.alive)){r.winner='Hunters';phase(r,'results',10);}
 else if(!l.some(p=>p.role==='hunter')){r.winner='Survivors';phase(r,'results',10);}
}
let last=Date.now();
function repair(r,dt){
 if(r.phase!=='hide'&&r.phase!=='hunt')return;
 for(const p of r.players.values())if(p.prop&&p.repair&&GENS.some(([x,z],i)=>r.gens[i]<60&&Math.hypot(p.x-x,p.z-z)<2))p.prop=null;
 GENS.forEach(([x,z],i)=>{if(r.gens[i]<60&&[...r.players.values()].some(p=>p.repair&&p.alive&&p.role==='survivor'&&!p.prop&&Math.hypot(p.x-x,p.z-z)<2))r.gens[i]=Math.min(60,r.gens[i]+dt);});
 if(r.gens.every(g=>g>=60)){r.winner='Survivors';phase(r,'results',10);}
}
setInterval(()=>{const dt=Math.min(1,(Date.now()-last)/1000);last=Date.now();for(const r of rooms.values()){repair(r,dt);
 if(r.phase!=='lobby'&&Date.now()>=r.until){
  if(r.phase==='hide')phase(r,'hunt',MATCH);
  else if(r.phase==='hunt'){r.winner='Hunters';phase(r,'results',10);}
  else {r.players.forEach(p=>Object.assign(p,{role:null,alive:true,prop:null}));phase(r,'lobby',0);}
 } else {r.players.forEach(p=>{if(p.prop&&Date.now()>=p.until){p.banned=p.prop;p.prop=null;}});send(r);}
}},66);
const num=v=>Number.isFinite(v);
io.on('connection',s=>{
 let room,me,last={};
 const limit=(k,ms)=>{const n=Date.now();if(n-(last[k]||0)<ms)return true;last[k]=n;return false;};
 s.on('join',(m,reply)=>{
  if(room||typeof reply!=='function'||limit('join',500))return;
  const name=String(m?.name||'Player').replace(/[<>&]/g,'').slice(0,14);
  let r;
  if(m?.mode==='join')r=rooms.get(String(m.code).toUpperCase());
  else if(m?.mode==='public')r=[...rooms.values()].find(r=>r.public&&r.phase==='lobby'&&r.players.size<12);
  if(!r&&m?.mode!=='join'){const code=Math.random().toString(36).slice(2,7).toUpperCase();
   r={code,public:m?.mode==='public',players:new Map(),phase:'lobby',host:s.id,hunters:1,weapon:'claws',gens:[0,0,0,0,0],until:0};rooms.set(code,r);}
  if(!r)return reply({error:'Room not found'});
  if(r.players.size>=12)return reply({error:'Room is full'});
  if(r.phase!=='lobby')return reply({error:'Match in progress, try again shortly'});
  room=r;me={id:s.id,name,role:null,alive:true,x:0,z:0,y:0,yaw:0,prop:null,light:false};
  r.players.set(s.id,me);s.join(r.code);reply({id:s.id});send(r);
 });
 s.on('hunters',n=>{if(room?.host===s.id&&room.phase==='lobby'&&(n===1||n===2))room.hunters=n;});
 s.on('weapon',w=>{if(room?.host===s.id&&room.phase==='lobby'&&(w==='claws'||w==='pistol'))room.weapon=w;});
 s.on('taunt',()=>{if(me?.alive&&me.role==='survivor'&&['hide','hunt'].includes(room.phase)&&!limit('taunt',4000))io.to(room.code).emit('taunt',me.id);});
 s.on('start',()=>{if(room?.host===s.id&&room.phase==='lobby')start(room);});
 s.on('move',m=>{
  if(!me||!m||![m.x,m.z,m.y,m.yaw].every(num))return;
  if(!me.alive||room.phase==='lobby'||room.phase==='results')return;
  if(room.phase==='hide'&&me.role==='hunter')return;
  const now=Date.now(),max=me.role==='hunter'?6:5.5;
  me.budget=Math.min(2,me.budget+(now-me.t)/1000*max*1.2);me.t=now;
  const d=Math.hypot(m.x-me.x,m.z-me.z),r=me.prop?TYPES[me.prop][0]:.3;
  let ok=d<=me.budget;const stuck=blocked(me.x,me.z,r*.9);
  for(let i=1;ok&&i<=8;i++)ok=stuck||!blocked(me.x+(m.x-me.x)*i/8,me.z+(m.z-me.z)*i/8,r*.9);
  if(ok){me.budget-=d;me.x=m.x;me.z=m.z;}else s.emit('pos',{x:me.x,z:me.z});
  me.y=Math.max(0,Math.min(1.2,m.y));me.yaw=m.yaw;me.light=!!m.light;me.crouch=!!m.crouch;me.repair=!!m.repair;
 });
 s.on('transform',type=>{
  if(!me||me.role!=='survivor'||!me.alive||!['hide','hunt'].includes(room.phase)||limit('tf',3000))return;
  if(type===null){me.prop=null;return;}
  if(!Object.hasOwn(TYPES,type)||type===me.banned||(me.repair&&GENS.some(([x,z],i)=>room.gens[i]<60&&Math.hypot(me.x-x,me.z-z)<2)))return;
  if(PROPS.some(([t,x,z])=>t===type&&Math.hypot(x-me.x,z-me.z)<3)){me.prop=type;me.until=Date.now()+90000;}
 });
 s.on('catch',()=>{
  if(!me||me.role!=='hunter'||room.phase!=='hunt'||limit('catch',room.weapon==='pistol'?1800:1200))return;
  const gun=room.weapon==='pistol';io.to(room.code).emit('attack',me.id);
  const fx=-Math.sin(me.yaw),fz=-Math.cos(me.yaw);
  for(const p of room.players.values()){
   if(p.role!=='survivor'||!p.alive)continue;
   const dx=p.x-me.x,dz=p.z-me.z,d=Math.hypot(dx,dz);
   const ahead=dx*fx+dz*fz;
   if(gun?d>20||ahead<0||Math.abs(dx*fz-dz*fx)>.6:d>2||(d>.6&&ahead/d<.75))continue;
   if(Array.from({length:40},(_,i)=>i/40).some(k=>k*d>.5&&(1-k)*d>.8&&blocked(me.x+dx*k,me.z+dz*k,0)))continue;
   p.alive=false;p.prop=null;io.to(room.code).emit('caught',p.name,p.id);check(room);break;
  }
 });
 s.on('disconnect',()=>{if(!room)return;room.players.delete(s.id);
  if(!room.players.size)return rooms.delete(room.code);
  if(room.host===s.id)room.host=room.players.keys().next().value;check(room);send(room);});
});
hide(io);
web.listen(process.env.PORT||3000,()=>console.log('Prop Night: http://localhost:'+(process.env.PORT||3000)));
