// Hide and Seek rooms, on the same server under the /hide namespace
import fs from 'node:fs';
let WALLS=[];try{WALLS=JSON.parse(fs.readFileSync(new URL('./public/assets/hidemap/walls.json',import.meta.url)));}catch{}
const side=(ax,az,bx,bz,x,z)=>(bx-ax)*(z-az)-(bz-az)*(x-ax);
export const walled=(a,b)=>Math.abs(a.y)<1.5&&WALLS.some(([x1,z1,x2,z2])=>side(a.x,a.z,b.x,b.z,x1,z1)*side(a.x,a.z,b.x,b.z,x2,z2)<0&&side(x1,z1,x2,z2,a.x,a.z)*side(x1,z1,x2,z2,b.x,b.z)<0);
const DEF={seekers:1,max:4,duration:300,hide:30,speed:3,seekSpeed:3.3,radius:1.8,jump:true,crouch:true,convert:true,private:true};
const RANGE={seekers:[1,6],max:[1,11],duration:[60,900],hide:[5,90],speed:[2,5],seekSpeed:[2,5.5],radius:[1,3]};
export default function hide(io){
 const ns=io.of('/hide'),rooms=new Map();
 const list=r=>[...r.players.values()], count=(r,role)=>list(r).filter(p=>p.role===role).length;
 const view=r=>({code:r.code,host:r.host,phase:r.phase,set:r.set,winner:r.winner,left:Math.max(0,Math.ceil((r.until-Date.now())/1000)),result:r.result,
  players:list(r).map(p=>{const o={id:p.id,name:p.name,look:p.look,ready:p.ready,role:p.role,catches:p.catches};
   if((p.role==='seeker'||p.role==='hider')&&!p.fresh)Object.assign(o,{x:p.x,y:p.y,z:p.z,yaw:p.yaw,crouch:p.crouch,air:p.air});return o;})}); // spectators are never positioned
 const send=r=>ns.to(r.code).emit('state',view(r));
 const phase=(r,name,sec)=>{r.phase=name;r.until=Date.now()+sec*1000;send(r);};
 function end(r,winner){
  const now=Date.now();r.winner=winner;
  r.result={duration:Math.round((now-r.began)/1000),caught:r.caught,seekers:count(r,'seeker'),stats:list(r).map(p=>({name:p.name,catches:p.catches,survived:Math.round(((p.caughtAt||now)-r.began)/1000),first:p.first}))};
  phase(r,'results',30);
 }
 function check(r){if(r.phase!=='hide'&&r.phase!=='seek')return;if(!count(r,'hider'))end(r,'Seekers');else if(!count(r,'seeker'))end(r,'Hiders');}
 function lobby(r){r.players.forEach(p=>Object.assign(p,{role:null,ready:false}));phase(r,'lobby',0);}
 function start(r){
  const l=list(r);if(l.length<2)return;
  for(let i=l.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[l[i],l[j]]=[l[j],l[i]];}
  const n=Math.min(r.set.seekers,r.set.max,l.length-1);r.caught=0;r.winner=r.result=null;r.began=Date.now();
  l.forEach((p,i)=>{Object.assign(p,{role:i<n?'seeker':'hider',first:i<n?'seeker':'hider',fresh:true,catches:0,caughtAt:0,readyAt:0,budget:1,t:Date.now()});ns.to(p.id).emit('spawn',{i,seeker:i<n});});
  ns.to(r.code).emit('note','Seekers: '+l.slice(0,n).map(p=>p.name).join(', '));phase(r,'hide',r.set.hide);
 }
 setInterval(()=>{for(const r of rooms.values()){
  if(r.phase!=='lobby'&&Date.now()>=r.until){
   if(r.phase==='hide'){ns.to(r.code).emit('release');phase(r,'seek',r.set.duration);}
   else if(r.phase==='seek')end(r,'Hiders'); else lobby(r);
  }else if(r.phase!=='lobby')send(r);
 }},66);
 ns.on('connection',s=>{
  let r,me,last={};
  const limit=(k,ms)=>{const n=Date.now();if(n-(last[k]||0)<ms)return true;last[k]=n;return false;};
  const hostLobby=()=>r&&r.host===s.id&&r.phase==='lobby';
  s.on('join',(m,reply)=>{
   if(r||typeof reply!=='function'||limit('join',500))return;
   let room=m?.mode==='join'?rooms.get(String(m.code).toUpperCase()):m?.mode==='quick'?[...rooms.values()].find(q=>!q.set.private&&q.phase==='lobby'&&q.players.size<12):null;
   if(!room&&m?.mode!=='join'){const code=Math.random().toString(36).slice(2,7).toUpperCase();
    room={code,host:s.id,players:new Map(),phase:'lobby',until:0,set:{...DEF,private:m?.mode!=='quick'}};rooms.set(code,room);}
   if(!room)return reply({error:'Room not found'});
   if(room.players.size>=12)return reply({error:'Room is full'});
   if(room.phase!=='lobby')return reply({error:'Match in progress, try again soon'});
   r=room;me={id:s.id,name:String(m.name||'Player').replace(/[<>&]/g,'').slice(0,14),ready:false,role:null,catches:0,
    look:{body:m.look?.body==='Walking'?'Walking':'Survivor',tint:/^#[0-9a-f]{6}$/i.test(m.look?.tint)?m.look.tint:'#ffffff'}};
   r.players.set(s.id,me);s.join(r.code);reply({id:s.id});ns.to(r.code).emit('note',me.name+' joined');send(r);
  });
  s.on('ready',()=>{if(r?.phase==='lobby'){me.ready=!me.ready;send(r);}});
  s.on('settings',m=>{if(!hostLobby()||!m)return;for(const k in DEF){const v=m[k];
   if(RANGE[k]){if(Number.isFinite(v))r.set[k]=Math.min(RANGE[k][1],Math.max(RANGE[k][0],v));}else if(typeof v==='boolean')r.set[k]=v;}
   r.set.seekers=Math.min(r.set.seekers,r.set.max);send(r);});
  s.on('start',()=>{if(hostLobby())start(r);});
  s.on('again',()=>{if(r?.host===s.id&&r.phase==='results')lobby(r);});
  s.on('move',m=>{
   if(!me||!m||![m.x,m.y,m.z,m.yaw].every(Number.isFinite)||(me.role!=='seeker'&&me.role!=='hider')||(r.phase!=='hide'&&r.phase!=='seek'))return;
   const now=Date.now(),max=(me.role==='seeker'?r.set.seekSpeed:r.set.speed)*1.7;
   me.budget=Math.min(2,me.budget+(now-me.t)/1000*max*1.2);me.t=now;
   const d=me.fresh?0:Math.hypot(m.x-me.x,m.z-me.z),held=r.phase==='hide'&&me.role==='seeker'&&!me.fresh;
   if(d>me.budget||(held&&d>.1))return s.emit('pos',{x:me.x,y:me.y,z:me.z});
   me.budget-=d;Object.assign(me,{x:m.x,y:m.y,z:m.z,yaw:m.yaw,crouch:r.set.crouch&&!!m.crouch,air:r.set.jump&&!!m.air,fresh:false});
  });
  s.on('catch',()=>{
   if(!me||me.role!=='seeker'||r.phase!=='seek'||me.fresh||Date.now()<me.readyAt||limit('catch',1000))return;
   const fx=-Math.sin(me.yaw),fz=-Math.cos(me.yaw);
   const p=list(r).find(p=>{if(p.role!=='hider'||p.fresh)return false;const dx=p.x-me.x,dz=p.z-me.z,d=Math.hypot(dx,dz);return d<=r.set.radius&&!walled(me,p)&&Math.abs(p.y-me.y)<1.5&&(d<.5||(dx*fx+dz*fz)/d>.5);});
   if(!p)return;
   const became=r.set.convert&&count(r,'seeker')<r.set.max;
   me.catches++;r.caught++;p.caughtAt=Date.now();p.role=became?'seeker':'spectator';p.readyAt=Date.now()+3000;
   ns.to(r.code).emit('caught',{id:p.id,name:p.name,by:me.name,became});check(r);send(r);
  });
  s.on('disconnect',()=>{if(!r)return;r.players.delete(s.id);if(!r.players.size)return rooms.delete(r.code);
   if(r.host===s.id)r.host=r.players.keys().next().value;ns.to(r.code).emit('note',me.name+' disconnected');check(r);send(r);});
 });
}
