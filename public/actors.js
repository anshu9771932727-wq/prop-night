import * as T from '/three.js';
import {noise} from '/world.js';
// articulated figures: hips, knees, shoulders, elbows
export function person(hunter){
 const std=o=>new T.MeshStandardMaterial({roughness:.8,...o});
 const skin=std({color:hunter?0xc4cfca:0xb08268,emissive:hunter?0x18322c:0}),top=std({map:noise(hunter?'#242a2a':['#35506b','#6b3a35','#465a3a'][Math.random()*3|0],[2,2])}),
  legs=std({map:noise(hunter?'#161a1a':'#2c2f3a',[2,2])}),dark=std({color:hunter?0x050505:0x241610}),shoe=std({color:0x141110});
 const part=(p,g,m,x,y,z)=>{const o=new T.Mesh(g,m);o.position.set(x,y,z);o.castShadow=true;p.add(o);return o;};
 const joint=(p,x,y,z)=>{const g=new T.Group();g.position.set(x,y,z);p.add(g);return g;};
 const cap=(r,l)=>new T.CapsuleGeometry(r,l,6,12),ball=r=>new T.SphereGeometry(r,20,16);
 const root=new T.Group(),body=joint(root,0,0,0),hips=joint(body,0,.92,0),chest=joint(hips,0,0,0);
 part(chest,cap(.17,.34),top,0,.3,0).scale.set(1.15,1,.7);part(hips,ball(.16),legs,0,0,0).scale.set(1.1,.8,.8);
 part(chest,cap(.055,.08),skin,0,.66,0);
 const head=joint(chest,0,.82,0);part(head,ball(.125),skin,0,0,0).scale.set(.92,1.12,1);
 part(head,ball(.133),dark,0,.035,.025).scale.set(.96,1.05,1);
 part(head,new T.ConeGeometry(.022,.06,8),skin,0,-.015,-.128).rotation.x=-.4;
 part(head,new T.BoxGeometry(.065,hunter?.05:.012,.02),dark,0,-.075,-.11);
 for(const x of [-.043,.043]){part(head,ball(hunter?.033:.018),hunter?dark:std({color:0xeeeeee}),x,.022,-.108);
  part(head,ball(hunter?.008:.008),hunter?new T.MeshBasicMaterial({color:0xff2a1a}):dark,x,.022,hunter?-.14:-.126);
  part(head,ball(.028),skin,x*2.7,0,0).scale.set(.5,1,.8);}
 const limb=(p,x,y,r,len,m1,m2,end)=>{const a=joint(p,x,y,0);part(a,cap(r,len),m1,0,-len/2,0);const b=joint(a,0,-len-.02,0);part(b,cap(r*.82,len),m2,0,-len/2,0);end(b,-len-.05);return [a,b];};
 const hand=(b,y)=>{part(b,ball(.045),skin,0,y,0).scale.set(.8,1.2,.55);for(let i=-1.5;i<2;i++)part(b,cap(.01,hunter?.16:.05),skin,i*.018,y-(hunter?.13:.07),0);};
 const foot=(b,y)=>part(b,cap(.06,.14),shoe,0,y,-.06).rotation.x=Math.PI/2;
 const L=[-.1,.1].map(x=>limb(hips,x,0,.08,.4,legs,legs,foot));
 const A=[-.26,.26].map(x=>limb(chest,x,.52,.058,hunter?.4:.28,top,hunter?skin:top,hand));
 let mist;
 if(hunter){
  const rag=std({color:0x1b2220,side:T.DoubleSide,transparent:true,opacity:.9});
  for(let i=0;i<11;i++){const a=i/11*6.3,o=part(hips,new T.ConeGeometry(.08,.5+Math.random()*.4,4,1,true),rag,Math.cos(a)*.17,-.3,Math.sin(a)*.13);o.rotation.x=Math.PI;}
  const pts=new Float32Array(240).map((v,i)=>i%3===1?Math.random()*2:(Math.random()-.5)*1.1),g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pts,3));
  mist=new T.Points(g,new T.PointsMaterial({color:0x6fffd0,size:.04,transparent:true,opacity:.6,depthWrite:false}));root.add(mist);
  const glow=new T.PointLight(0x4affc0,2.5,5);glow.position.y=1.4;root.add(glow);body.scale.setScalar(1.18);
 }
 let phase=0,amp=0;
 root.userData.animate=(speed,crouch,air,dt,t)=>{
  amp+=(Math.min(1,speed/4)-amp)*Math.min(1,dt*8);phase+=dt*(speed*2.1);
  const s=Math.sin(phase),c=crouch?1:0;
  L.forEach(([a,b],i)=>{const k=i?-s:s;a.rotation.x=k*.75*amp+c*.9+(air?.5:0);b.rotation.x=-Math.max(0,(i?1:-1)*Math.cos(phase))*1.1*amp-c*1.5-(air?.9:0);});
  A.forEach(([a,b],i)=>{a.rotation.x=hunter?1+Math.sin(t*2+i*2)*.15:(i?s:-s)*.6*amp;a.rotation.z=(i?1:-1)*.09;b.rotation.x=hunter?.4:.2+amp*.6;});
  hips.position.y=.92-c*.3+Math.abs(Math.cos(phase))*.05*amp;chest.rotation.x=-.1*amp-c*.5;chest.scale.y=1+Math.sin(t*1.8)*.012;
  head.rotation.z=hunter?Math.sin(t*.9)*.3:0;
  if(hunter){body.position.y=.08+Math.sin(t*2)*.06;mist.rotation.y=t*.5;}
 };
 return root;
}
let ac,buf,gunshot;
export function shot(vol,pan){if(!ac||!gunshot||vol<.02)return;const s=ac.createBufferSource(),g=ac.createGain(),p=ac.createStereoPanner();s.buffer=gunshot;g.gain.value=vol;p.pan.value=pan;s.connect(g).connect(p).connect(ac.destination);s.start();}
export function audio(){
 if(ac)return;ac=new AudioContext();fetch('/assets/shot.mp3').then(r=>r.arrayBuffer()).then(b=>ac.decodeAudioData(b)).then(b=>gunshot=b).catch(()=>{});buf=ac.createBuffer(1,ac.sampleRate*2,ac.sampleRate);
 const d=buf.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
 const wind=noiseAt(300,'lowpass',.05,0),lfo=ac.createOscillator(),depth=ac.createGain();wind.src.loop=true;lfo.frequency.value=.09;depth.gain.value=180;lfo.connect(depth).connect(wind.f.frequency);lfo.start();wind.src.start();
}
function noiseAt(freq,type,vol,pan){const src=ac.createBufferSource(),f=ac.createBiquadFilter(),g=ac.createGain(),p=ac.createStereoPanner();
 src.buffer=buf;f.type=type;f.frequency.value=freq;g.gain.value=vol;p.pan.value=pan;src.connect(f).connect(g).connect(p).connect(ac.destination);return {src,f,g};}
export function beep(freq,len,vol=.08,type='sine',pan=0){if(!ac||vol<.003)return;const o=ac.createOscillator(),g=ac.createGain(),p=ac.createStereoPanner();o.type=type;o.frequency.value=freq;p.pan.value=pan;
 g.gain.setValueAtTime(vol,ac.currentTime);g.gain.exponentialRampToValueAtTime(.001,ac.currentTime+len);o.connect(g).connect(p).connect(ac.destination);o.start();o.stop(ac.currentTime+len);}
export function footstep(surface,vol,pan,hunter){if(!ac||vol<.005)return;
 const [freq,type,len,v]=hunter?[180,'bandpass',.45,.8]:{grass:[2600,'bandpass',.16,.25],stone:[1100,'bandpass',.07,.5],wood:[350,'lowpass',.11,.8]}[surface];
 const n=noiseAt(freq*(.9+Math.random()*.2),type,vol*v,pan),t=ac.currentTime;n.g.gain.setValueAtTime(vol*v,t);n.g.gain.exponentialRampToValueAtTime(.001,t+len);
 n.src.start(t,Math.random());n.src.stop(t+len);if(hunter)beep(52,.4,vol*.5,'sine',pan);else if(surface==='wood')beep(90,.08,vol*.3,'triangle',pan);
}
