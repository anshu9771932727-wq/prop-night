import * as T from '/three.js';
import {car} from '/models.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {WALLS,HOUSES,TREES,SIZE,ground,surface,rnd,CARS,GENS,GARDEN,FENCES} from '/map.js';
function canvas(n,draw,rep){const c=document.createElement('canvas');c.width=c.height=n;draw(c.getContext('2d'),n);
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;if(rep){t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(...rep);}return t;}
export const noise=(base,rep)=>canvas(256,(g,n)=>{g.fillStyle=base;g.fillRect(0,0,n,n);for(let i=0;i<5000;i++){g.fillStyle=i%2?'#0002':'#fff1';g.fillRect(Math.random()*n,Math.random()*n,2+Math.random()*5,2);}},rep);
const bricks=canvas(256,(g,n)=>{g.fillStyle='#3a332e';g.fillRect(0,0,n,n);for(let y=0;y<n;y+=22)for(let x=-(y%44);x<n;x+=44){g.fillStyle=`hsl(14,28%,${22+Math.random()*13}%)`;g.fillRect(x+2,y+2,40,18);}},[3,1.5]);
const foliage=(color,blade)=>canvas(128,(g)=>{for(let i=0;i<(blade?40:260);i++){g.strokeStyle=g.fillStyle=`hsl(${color},35%,${14+Math.random()*24}%)`;g.beginPath();
 if(blade){const x=20+Math.random()*88;g.lineWidth=3;g.moveTo(x,128);g.quadraticCurveTo(x,70,x+Math.random()*40-20,10+Math.random()*50);g.stroke();}
 else{const a=Math.random()*6.3,r=Math.random()*56;g.ellipse(64+Math.cos(a)*r,64+Math.sin(a)*r,9,4,Math.random()*3,0,7);g.fill();}}});
export const cut=map=>new T.MeshStandardMaterial({map,alphaTest:.5,side:T.DoubleSide,roughness:1});
export function world(scene){
 const std=o=>new T.MeshStandardMaterial({roughness:.9,...o});
 const mesh=(geo,m,x,y,z)=>{const o=new T.Mesh(geo,m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;scene.add(o);return o;};
 const box=(w,h,d,m,x,y,z)=>mesh(new T.BoxGeometry(w,h,d),m,x,y,z);
 const geo=new T.PlaneGeometry(SIZE*2,SIZE*2,128,128);geo.rotateX(-Math.PI/2);
 const p=geo.attributes.position,col=[],c=new T.Color();
 for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i),s=surface(x,z);p.setY(i,ground(x,z));
  c.set(s==='stone'?0x8a8478:s==='wood'?0x7a5638:rnd()<.12?0x6b5436:0x4c6b35).multiplyScalar(.85+rnd()*.3);col.push(c.r,c.g,c.b);}
 geo.setAttribute('color',new T.Float32BufferAttribute(col,3));geo.computeVertexNormals();
 mesh(geo,std({vertexColors:true,map:noise('#bbb',[30,30])}),0,0,0);
 const wall=std({map:bricks,bumpMap:bricks,bumpScale:2});
 for(const [x,z,w,d] of WALLS)if(w<SIZE&&d<SIZE)box(w,3.2,d,wall,x,1.6,z);else box(w,2,d,std({color:0x1d1a16}),x,1,z);
 const roof=std({map:noise('#2b2220',[6,6]),side:T.DoubleSide}),pane=std({color:0x0a1220,emissive:0x1c2c44,metalness:.8,roughness:.15}),frame=std({color:0x2a1c12});
 const lights=[],lamp=(x,y,z,color,power)=>{const l=new T.PointLight(color,power,16);l.position.set(x,y,z);l.userData.power=power;scene.add(l);lights.push(l);
  mesh(new T.SphereGeometry(.15),std({emissive:color}),x,y+.15,z);};
 for(const [a,b,cc,d] of HOUSES){const x=(a+cc)/2,z=(b+d)/2;
  box(cc-a+.6,.2,d-b+.6,roof,x,3.3,z);lamp(x,2.8,z,0xffc98a,14);
  for(const wz of [b,d])for(const wx of [a+2.5,cc-2.5]){box(1.5,1.3,.36,frame,wx,1.7,wz);box(1.3,1.1,.4,pane,wx,1.7,wz);box(.08,1.1,.44,frame,wx,1.7,wz);}}
 const iron=std({color:0x22262a,metalness:.7,roughness:.4});
 for(const [x,z] of [[3,-20],[-3,18],[20,3],[-21,3],[-3,-8],[3,8]]){box(.15,3.6,.15,iron,x,1.8,z);box(.7,.08,.12,iron,x,3.55,z);lamp(x,3.6,z,0xffb060,26);lights.at(-1).userData.street=true;}
 // farm house roof, porch and garden
 const tiles=std({map:noise('#7a2e22',[6,3])}),timber=std({map:noise('#6b4a2c',[2,2])}),soil=std({map:noise('#3e2a1a',[4,4])});
 const gable=mesh(new T.ConeGeometry(1,3,4),tiles,-20,4.9,-21);gable.rotation.y=Math.PI/4;gable.scale.set(12.2,1,10.8);
 box(6,.15,2,timber,-20,2.9,-13);for(const i of [-2.8,2.8])box(.18,2.9,.18,timber,-20+i,1.45,-12.1);
 for(const [x,z,w,d] of FENCES){for(const y of [.45,.85])box(w>d?w:.1,.1,w>d?.1:d,timber,x,y,z);for(let k=-.5;k<=.51;k+=.2)box(.16,1.1,.16,timber,x+(w>d?k*w:0),.55,z+(w>d?0:k*d));}
 const [ga,gb,gc,gd]=GARDEN,green=std({color:0x3f6b28}),veg=std({color:0xc75a1e});
 for(let z=gb+1;z<gd;z+=1.6){box(gc-ga-2,.12,.8,soil,(ga+gc)/2,.06,z);for(let x=ga+1.5;x<gc-1;x+=.9){mesh(new T.IcosahedronGeometry(.2,0),green,x,.3,z);if(rnd()<.3)mesh(new T.SphereGeometry(.13,8,6),veg,x+.2,.2,z);}}
 const red=std({color:0x8c2b22,metalness:.5,roughness:.5}),gens=GENS.map(([x,z])=>{box(1.3,.8,.8,red,x,.55,z);box(1.45,.12,.95,iron,x,.08,z);box(.5,.35,.6,iron,x-.25,1.1,z);
  mesh(new T.CylinderGeometry(.08,.08,.8,8),iron,x+.45,1.3,z);const bulb=new T.MeshStandardMaterial({color:0x220000,emissive:0xff2010});mesh(new T.SphereGeometry(.12),bulb,x+.1,1.08,z);return bulb;});
 for(const [x,z] of CARS){const g=car(new T.Group());g.position.set(x,0,z);scene.add(g);}
 for(const [x,z] of [[-3.2,-7],[3.2,8],[-10,3.2],[13,-3.2]]){box(1.8,.12,.5,frame,x,.5,z);box(1.8,.5,.1,frame,x,.85,z+.25);for(const i of [-.7,.7])box(.1,.5,.4,iron,x+i,.25,z);}
 // instanced nature
 const d=new T.Object3D();
 const scatter=(g,m,n,place)=>{const im=new T.InstancedMesh(g,m,n);for(let i=0;i<n;i++){d.rotation.set(0,0,0);d.scale.setScalar(1);place(i,d);d.updateMatrix();im.setMatrixAt(i,d.matrix);}scene.add(im);return im;};
 const bark=std({map:noise('#4a3526',[1,3])}),N=TREES.length;
 scatter(new T.CylinderGeometry(.12,.28,4,8),bark,N,(i,o)=>{const [x,z,s]=TREES[i];o.position.set(x,ground(x,z)+2*s,z);o.scale.setScalar(s);}).castShadow=true;
 scatter(new T.CylinderGeometry(.03,.08,1.6,5),bark,N*4,(i,o)=>{const [x,z,s]=TREES[i/4|0],a=i*1.9;o.position.set(x+Math.cos(a)*.5*s,ground(x,z)+(2.6+i%4*.35)*s,z+Math.sin(a)*.5*s);o.rotation.set(Math.sin(a)*.9,0,-Math.cos(a)*.9);o.scale.setScalar(s);});
 scatter(new T.PlaneGeometry(2,2),cut(foliage(105)),N*14,(i,o)=>{const [x,z,s]=TREES[i/14|0];o.position.set(x+(rnd()-.5)*2.4*s,ground(x,z)+(3.2+rnd()*2)*s,z+(rnd()-.5)*2.4*s);o.rotation.set(rnd()*2-1,rnd()*6.3,rnd());o.scale.setScalar(s*(.6+rnd()*.5));});
 const spot=(o,h)=>{let x,z;do{x=(rnd()*2-1)*SIZE;z=(rnd()*2-1)*SIZE;}while(surface(x,z)!=='grass');o.position.set(x,ground(x,z)+h,z);o.rotation.y=rnd()*6.3;o.scale.setScalar(.6+rnd()*.8);};
 const blades=canvas(256,g=>{for(let i=0;i<110;i++){const x=20+Math.random()*216,h=80+Math.random()*165,bend=Math.random()*60-30,grad=g.createLinearGradient(0,256,0,256-h);
  grad.addColorStop(0,'#24360f');grad.addColorStop(1,`hsl(${70+Math.random()*35},45%,${32+Math.random()*22}%)`);g.fillStyle=grad;g.beginPath();g.moveTo(x-3.5,256);g.quadraticCurveTo(x,256-h*.6,x+bend,256-h);g.quadraticCurveTo(x+3,256-h*.55,x+4,256);g.fill();}});
 const clump=mergeGeometries([0,1,2].map(k=>new T.PlaneGeometry(.8,.6).rotateY(k*Math.PI/3))),time={value:0},gm=cut(blades);gm.alphaTest=.35;
 gm.onBeforeCompile=s=>{s.uniforms.uTime=time;s.vertexShader='uniform float uTime;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n transformed.x+=sin(uTime*1.7+instanceMatrix[3][0]*.6+instanceMatrix[3][2]*.4)*.09*uv.y;');};
 const grass=scatter(clump,gm,9000,(i,o)=>spot(o,.24)),tint=new T.Color();for(let i=0;i<9000;i++)grass.setColorAt(i,tint.setHSL(.22+rnd()*.08,.25,.6+rnd()*.3));
 const petals=[0xd8d0e8,0xe0b83a,0xa8324a].map(color=>scatter(new T.IcosahedronGeometry(.055),std({color,emissive:color,emissiveIntensity:.12}),170,(i,o)=>spot(o,.28)));
 scatter(new T.BoxGeometry(1.1,.08,.1),bark,120,(i,o)=>spot(o,.05));
 const stars=new Float32Array(1500);for(let i=0;i<1500;i+=3){const a=rnd()*6.3,h=rnd();stars.set([Math.cos(a)*90*(1-h*h/2),10+h*60,Math.sin(a)*90*(1-h*h/2)],i);}
 const sg=new T.BufferGeometry();sg.setAttribute('position',new T.BufferAttribute(stars,3));
 scene.add(new T.Points(sg,new T.PointsMaterial({color:0xbfd0ff,size:.15,fog:false})));
 mesh(new T.SphereGeometry(3),new T.MeshBasicMaterial({color:0xdfe8ff,fog:false}),-50,45,-60);
 scene.add(new T.HemisphereLight(0x9fb0d8,0x4a3a2c,1.5));
 const moon=new T.DirectionalLight(0xffb48a,1.5);moon.position.set(-40,14,-20);moon.shadow.mapSize.set(2048,2048);
 Object.assign(moon.shadow.camera,{left:-45,right:45,top:45,bottom:-45,far:100});scene.add(moon);
 return {moon,lights,tick(t,g){time.value=t;gens.forEach((m,i)=>m.emissive.setHex(g?.[i]>=60?0x20ff50:g?.[i]>0&&Math.sin(t*8)>0?0xffaa00:0xff2010));},quality(q){grass.count=[1500,5000,9000][q];lights.forEach((l,i)=>l.visible=q>0||i%2===0);petals.forEach(m=>m.visible=q>0);moon.castShadow=q===2;}};
}
