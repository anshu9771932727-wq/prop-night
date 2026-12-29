// Shared by server (validation) and browser (rendering)
export const SIZE=42;
export const HOUSES=[[-32,-30,-8,-10],[9,-28,31,-9],[10,11,30,29],[-28,13,-18,23]];
export const TYPES={chair:[.3,1],table:[.7,.8],box:[.4,.8],barrel:[.4,1.1],lamp:[.25,1.6],computer:[.35,.6],pot:[.3,.7],dustbin:[.3,.9],cabinet:[.5,1.7],drum:[.3,.9],lantern:[.2,.5],bottles:[.2,.45],rock:[.5,.7],bush:[.5,1]};
export const WALLS=[[0,-SIZE,84,.6],[0,SIZE,84,.6],[-SIZE,0,.6,84],[SIZE,0,.6,84]];
for(const [a,b,c,d] of HOUSES){
 const m=(a+c)/2,w=(c-a)/2-1.3,n=(b+d)/2,h=(d-b)/2-1.3;
 for(const z of [b,d])WALLS.push([a+w/2,z,w,.3],[c-w/2,z,w,.3]);
 for(const x of [a,c])WALLS.push([x,b+h/2,.3,h],[x,d-h/2,.3,h]);
 if(c-a>15)WALLS.push([m,b+h/2,.3,h],[m,d-h/2,.3,h]);
}
let seed=7;export const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
const inHouse=(x,z,p=0)=>HOUSES.some(([a,b,c,d])=>x>a-p&&x<c+p&&z>b-p&&z<d+p);
const onPath=(x,z,p=0)=>Math.abs(x)<2.5+p||Math.abs(z)<2.5+p;
export const surface=(x,z)=>inHouse(x,z)?'wood':onPath(x,z)?'stone':'grass';
export const ground=(x,z)=>[[-30,32,9,2.2],[-5,34,7,1.4],[36,0,6,1.5],[-37,8,6,1.8]].reduce((s,[a,b,r,h])=>{const q=((x-a)**2+(z-b)**2)/(r*r);return q<1?s+h*(1-q)**2:s;},0);
export const TREES=[];
while(TREES.length<230){const x=rnd()*80-40,z=rnd()*80-40;
 if(!inHouse(x,z,2.5)&&!onPath(x,z,1.5)&&(Math.max(Math.abs(x),Math.abs(z))>27||rnd()<.2))TREES.push([x,z,.7+rnd()*.8]);}
export const PROPS=[];
const indoor=['table','chair','computer','cabinet','box','lamp','chair','table','dustbin','pot','lantern','bottles','drum'];
for(const [a,b,c,d] of HOUSES)for(let x=a+1.5,i=0;x<c-1;x+=2.6)for(const z of [b+1.3,d-1.3,(b+d)/2+(rnd()-.5)*5]){
 const px=x+rnd()*.5;if(Math.abs(px-(a+c)/2)>1.6&&!((px<a+2.2||px>c-2.2)&&Math.abs(z-(b+d)/2)<2))PROPS.push([indoor[i++%indoor.length],px,z,rnd()*6.3]);}
const out=['rock','bush','barrel','box','bush','rock','dustbin','pot','drum','barrel','box','lantern'];
for(let n=0;n<150;){const x=rnd()*76-38,z=rnd()*76-38;
 if(!inHouse(x,z,1.5)&&!onPath(x,z)&&!TREES.some(t=>Math.hypot(t[0]-x,t[1]-z)<1.2))PROPS.push([out[n++%out.length],x,z,rnd()*6.3]);}
export const CARS=[[-1.2,-33],[34,1.2],[-18,1]];
export function blocked(x,z,r){
 return CARS.some(([a,b])=>Math.abs(x-a)<2.2+r&&Math.abs(z-b)<1+r)||PROPS.some(([t,a,b])=>Math.hypot(x-a,z-b)<TYPES[t][0]*.85+r)||WALLS.some(([cx,cz,w,d])=>Math.abs(x-cx)<w/2+r&&Math.abs(z-cz)<d/2+r)||TREES.some(([tx,tz,s])=>Math.hypot(x-tx,z-tz)<.25*s+r);
}
