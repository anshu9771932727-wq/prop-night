import * as T from '/three.js';
import {WALLS,HOUSES,CARS,GENS,GARDEN,FARM,CORN,FENCES,TREES,SIZE,surface,onPath,rnd} from '/map.js';
import {car} from '/models.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
function canvas(w,h,draw,rep){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;if(rep){t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(...rep);}return t;}
export const noise=(base,rep)=>canvas(128,128,(g)=>{g.fillStyle=base;g.fillRect(0,0,128,128);for(let i=0;i<900;i++){g.fillStyle=i%2?'#0002':'#fff1';g.fillRect(Math.random()*128,Math.random()*128,2+Math.random()*4,2);}},rep);
export const cut=map=>new T.MeshLambertMaterial({map,alphaTest:.4,side:T.DoubleSide});
// join static meshes that share a material: far fewer draw calls
export function merge(scene,group){
 group.updateMatrixWorld(true);const sets=new Map();
 group.traverse(m=>{if(!m.isMesh)return;const g=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();g.applyMatrix4(m.matrixWorld);
  if(!sets.has(m.material))sets.set(m.material,[]);sets.get(m.material).push(g);});
 for(const [mat,list] of sets){const o=new T.Mesh(mergeGeometries(list),mat);o.castShadow=o.receiveShadow=true;scene.add(o);}
}
export function world(scene){
 const std=o=>new T.MeshLambertMaterial(o),fixed=new T.Group();
 const mesh=(geo,m,x,y,z,to=fixed)=>{const o=new T.Mesh(geo,m);o.position.set(x,y,z);to.add(o);return o;};
 const box=(w,h,d,m,x,y,z)=>mesh(new T.BoxGeometry(w,h,d),m,x,y,z);
 // one painted ground texture for the whole map
 const S=SIZE*2,ground=canvas(2048,2048,(g,n)=>{const k=n/S,px=v=>(v+SIZE)*k;
  g.fillStyle='#4f7030';g.fillRect(0,0,n,n);
  for(let i=0;i<60000;i++){const x=Math.random()*n,y=Math.random()*n;g.strokeStyle=`hsl(${72+Math.random()*40},${35+Math.random()*25}%,${22+Math.random()*28}%)`;g.lineWidth=2;g.beginPath();g.moveTo(x,y);g.lineTo(x+Math.random()*8-4,y-5-Math.random()*11);g.stroke();}
  const speck=(x0,z0,x1,z1,base,c)=>{g.fillStyle=base;g.fillRect(px(x0),px(z0),(x1-x0)*k,(z1-z0)*k);for(let i=0;i<(x1-x0)*(z1-z0)*14;i++){g.fillStyle=c[i%c.length];g.fillRect(px(x0+Math.random()*(x1-x0)),px(z0+Math.random()*(z1-z0)),3+Math.random()*6,3+Math.random()*5);}};
  const stones=['#9c948599','#6d655899','#b0a89666'];speck(-SIZE,-9.5,SIZE,-6.5,'#857c6c',stones);speck(-1.5,-11,1.5,SIZE,'#857c6c',stones);
  const soil=['#3b2716','#6a4a2b','#2e1f12'];speck(...CORN.slice(0,2),-1.6,CORN[3],'#4f3620',soil);speck(1.6,CORN[1],CORN[2],CORN[3],'#4f3620',soil);speck(...FARM,'#5a3f24',soil);speck(...GARDEN,'#566b2c',soil);
  for(const [a,b,c,d] of HOUSES){g.fillStyle='#7a5636';g.fillRect(px(a),px(b),(c-a)*k,(d-b)*k);g.fillStyle='#0004';for(let z=b;z<d;z+=.45)g.fillRect(px(a),px(z),(c-a)*k,2);}
 });
 mesh(new T.PlaneGeometry(S,S).rotateX(-Math.PI/2),std({map:ground}),0,0,0,scene).receiveShadow=true;
 // sky dome with clouds
 const sky=canvas(1024,512,(g,w,h)=>{const s=g.createLinearGradient(0,0,0,h*.55);for(const [p,c] of [[0,'#24386e'],[.55,'#6f86bd'],[.82,'#e7a98a'],[1,'#ffd9a0']])s.addColorStop(p,c);g.fillStyle=s;g.fillRect(0,0,w,h);
  for(let i=0;i<70;i++){const x=Math.random()*w,y=h*(.14+Math.random()*.34),r=25+Math.random()*60;for(let j=0;j<9;j++){const cx=x+(Math.random()-.5)*r*3,cy=y+(Math.random()-.5)*r*.4,c=g.createRadialGradient(cx,cy,0,cx,cy,r);
   c.addColorStop(0,i%3?'#ffd2c038':'#fff6e845');c.addColorStop(1,'#ffffff00');g.fillStyle=c;g.fillRect(cx-r,cy-r,r*2,r*2);}}});
 scene.add(new T.Mesh(new T.SphereGeometry(70,32,16),new T.MeshBasicMaterial({map:sky,side:T.BackSide,fog:false,toneMapped:false})));
 const wall=std({map:noise('#b9a78a',[3,2])}),edge=std({color:0x4a3524}),tiles=std({map:noise('#8a3526',[6,3])}),timber=std({map:noise('#7a5632',[2,2])}),iron=std({color:0x33383d}),
  pane=std({color:0x35527a,emissive:0x1c2c44}),red=std({color:0xa0342a}),gold=std({map:noise('#c9a344',[2,2])});
 for(const [x,z,w,d] of WALLS){const outer=w>=S||d>=S;box(w,outer?1.4:3.2,d,outer?timber:wall,x,outer?.7:1.6,z);}
 for(const [a,b,c,d] of HOUSES){const x=(a+c)/2,z=(b+d)/2;
  box(c-a+.6,.2,d-b+.6,edge,x,3.3,z);const roof=mesh(new T.ConeGeometry(1,3,4).rotateY(Math.PI/4),tiles,x,4.9,z);roof.scale.set((c-a+1.6)*.71,1,(d-b+1.6)*.71);
  box(5,.15,1.8,timber,x,2.9,d+.9);for(const i of [-2.3,2.3])box(.18,2.9,.18,timber,x+i,1.45,d+1.6);
  for(const wz of [b,d])for(const wx of [a+2.6,c-2.6]){box(1.5,1.3,.36,edge,wx,1.7,wz);box(1.3,1.1,.4,pane,wx,1.7,wz);box(.08,1.1,.44,edge,wx,1.7,wz);}}
 box(10.6,.2,8.6,edge,-17,3.3,-14);
 for(const [x,z] of CARS){const o=car(new T.Group());o.position.set(x,0,z);scene.add(o);}
 for(const [x,z,w,d] of FENCES){const wide=w>d,len=wide?w:d;for(const y of [.45,.85])box(wide?w:.08,.1,wide?.08:d,timber,x,y,z);for(let k=0;k<=len;k+=1.3){const o=k-len/2;box(.14,1.05,.14,timber,x+(wide?o:0),.52,z+(wide?0:o));}}
 // garden beds, farm crops, tractor-free farm with a windmill
 const green=std({color:0x4f8a2e}),orange=std({color:0xd9661f}),petal=std({color:0xd94a7a,emissive:0x40101f});
 for(const [area,fruit] of [[GARDEN,petal],[FARM,orange]]){const [a,b,c,d]=area;for(let z=b+1.5;z<d-1;z+=2.2)for(let x=a+1.4;x<c-1;x+=1.1){
  mesh(new T.IcosahedronGeometry(.2,0),green,x,.18,z);if(rnd()<.45)mesh(new T.IcosahedronGeometry(.11,0),fruit,x+.18,.3,z);}}
 box(.3,5,.3,timber,21,2.5,21);for(let i=0;i<4;i++){const blade=box(.35,2.2,.06,wall,21,5,20.8);blade.rotation.z=i*Math.PI/2+.4;blade.translateY(1.1);}
 const gens=GENS.map(([x,z])=>{box(1.3,.8,.8,red,x,.55,z);box(1.45,.12,.95,iron,x,.08,z);box(.5,.35,.6,iron,x-.25,1.1,z);box(.14,.8,.14,iron,x+.45,1.3,z);
  const bulb=new T.MeshBasicMaterial({color:0xff2010});mesh(new T.SphereGeometry(.14,8,6),bulb,x+.1,1.12,z,scene);return bulb;});
 const lights=[],glow=new T.MeshBasicMaterial({color:0xffd9a0}),lamp=(x,y,z,power,street)=>{const l=new T.PointLight(0xffc27a,power,13);l.position.set(x,y,z);l.userData={power,street};scene.add(l);lights.push(l);mesh(new T.SphereGeometry(.16,8,6),glow,x,y+.15,z,scene);};
 lamp(0,2.8,-16,12);for(const [x,z] of [[3,-9.8],[-10.5,-6.2],[2.4,11]]){box(.14,3.6,.14,iron,x,1.8,z);box(.6,.08,.12,iron,x,3.55,z);lamp(x,3.6,z,20,true);}
 // trees (instanced)
 const d=new T.Object3D(),scatter=(g,m,n,place)=>{const im=new T.InstancedMesh(g,m,n);for(let i=0;i<n;i++){d.rotation.set(0,0,0);d.scale.setScalar(1);place(i,d);d.updateMatrix();im.setMatrixAt(i,d.matrix);}scene.add(im);return im;};
 const leaves=canvas(128,128,g=>{for(let i=0;i<240;i++){g.fillStyle=`hsl(${85+Math.random()*35},45%,${20+Math.random()*26}%)`;g.beginPath();const a=Math.random()*6.3,r=Math.random()*56;g.ellipse(64+Math.cos(a)*r,64+Math.sin(a)*r,9,5,a,0,7);g.fill();}});
 scatter(new T.CylinderGeometry(.14,.28,3.6,7),std({map:noise('#5a4030',[1,3])}),TREES.length,(i,o)=>{const [x,z,s]=TREES[i];o.position.set(x,1.8*s,z);o.scale.setScalar(s);});
 scatter(new T.PlaneGeometry(2.4,2.4),cut(leaves),TREES.length*7,(i,o)=>{const [x,z,s]=TREES[i/7|0];o.position.set(x+(rnd()-.5)*1.6*s,(3+rnd()*1.6)*s,z+(rnd()-.5)*1.6*s);o.rotation.set(rnd()-.5,i*.9,rnd()-.5);o.scale.setScalar(s);});
 // green corn field
 const tint=(geo,hex)=>{const c=new T.Color(hex),g=geo.toNonIndexed(),a=[];for(let i=0;i<g.attributes.position.count;i++)a.push(c.r,c.g,c.b);g.setAttribute('color',new T.Float32BufferAttribute(a,3));return g;};
 const parts=[tint(new T.CylinderGeometry(.025,.045,1.8,5).translate(0,.9,0),0x6f9a35),tint(new T.ConeGeometry(.07,.35,5).translate(0,1.95,0),0xd8c66a),tint(new T.CylinderGeometry(.06,.05,.3,6).translate(.09,1.05,0),0xc9c84a)];
 for(let i=0;i<7;i++){const leaf=new T.PlaneGeometry(.7,.13,4,1),p=leaf.attributes.position;for(let j=0;j<p.count;j++){const x=p.getX(j)+.35;p.setXYZ(j,x,p.getY(j)*(1-x/.75)+x*.55-x*x*.85,0);}
  parts.push(tint(leaf.rotateY(i*2.4).translate(0,.35+i*.19,0),i%2?0x4f8f2a:0x63a534));}
 const spots=[];for(let z=CORN[1]+.5;z<CORN[3];z+=1.25)for(let x=CORN[0]+.5;x<CORN[2];x+=.85)if(Math.abs(x)>1.9)spots.push([x,z]);
 const corn=scatter(mergeGeometries(parts),std({vertexColors:true,side:T.DoubleSide}),spots.length,(i,o)=>{o.position.set(spots[i][0]+rnd()*.3,0,spots[i][1]+rnd()*.3);o.rotation.y=rnd()*6.3;o.scale.setScalar(.85+rnd()*.3);});
 // grass tufts with wind
 const blades=canvas(128,128,g=>{for(let i=0;i<55;i++){const x=10+Math.random()*108,h=45+Math.random()*80,b=Math.random()*30-15;g.fillStyle=`hsl(${72+Math.random()*35},50%,${28+Math.random()*26}%)`;g.beginPath();g.moveTo(x-2.5,128);g.quadraticCurveTo(x,128-h*.6,x+b,128-h);g.quadraticCurveTo(x+2,128-h*.5,x+3,128);g.fill();}});
 const clump=mergeGeometries([0,1].map(k=>new T.PlaneGeometry(.7,.45).rotateY(k*Math.PI/2))),time={value:0},gm=cut(blades);
 gm.onBeforeCompile=s=>{s.uniforms.uTime=time;s.vertexShader='uniform float uTime;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n transformed.x+=sin(uTime*1.7+instanceMatrix[3][0]*.6+instanceMatrix[3][2]*.4)*.07*uv.y;');};
 const grass=scatter(clump,gm,2600,(i,o)=>{let x,z;do{x=(rnd()*2-1)*(SIZE-1);z=(rnd()*2-1)*(SIZE-1);}while(surface(x,z)!=='grass'||[CORN,FARM].some(([a,b,c,e])=>x>a&&x<c&&z>b&&z<e));o.position.set(x,.2,z);o.rotation.y=rnd()*6.3;o.scale.setScalar(.6+rnd()*.7);});
 merge(scene,fixed);
 scene.add(new T.HemisphereLight(0xdbe6ff,0x6b5a40,2.3));
 const sun=new T.DirectionalLight(0xffd2a8,2.1);sun.position.set(-30,22,-14);sun.shadow.mapSize.set(1024,1024);
 Object.assign(sun.shadow.camera,{left:-28,right:28,top:28,bottom:-28,far:90});scene.add(sun);
 return {lights,tick(t,g){time.value=t;gens.forEach((m,i)=>m.color.setHex(g?.[i]>=60?0x20ff50:g?.[i]>0&&Math.sin(t*8)>0?0xffaa00:0xff2010));},
  quality(q){grass.count=[700,1600,2600][q];lights.forEach((l,i)=>l.visible=q>0||i>1);sun.castShadow=q===2;}};
}
