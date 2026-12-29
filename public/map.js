// Shared by server (validation) and browser (rendering). Flat map, one house.
export const SIZE=24;
export const HOUSES=[[-8,-21,8,-11]];
export const CARS=[[-17,-14]];
export const GENS=[[-18,-3],[18,-16],[0,18],[20,0],[-17,21]];
export const GARAGE=[-22,-18,-12,-10];
export const CORN=[-9,-5,9,8];
export const FARM=[11,4,22,20];
export const GARDEN=[-22,4,-11,18];
export const FENCES=[];
for(const [a,b,c,d] of [GARDEN,FARM]){const m=(a+c)/2,w=(c-a)/2-1.2;
 for(const z of [b,d])FENCES.push([a+w/2,z,w,.2],[c-w/2,z,w,.2]);
 FENCES.push([a,(b+d)/2,.2,d-b],[c,(b+d)/2,.2,d-b]);}
export const TYPES={chair:[.3,1],table:[.7,.8],box:[.4,.8],barrel:[.4,1.1],lamp:[.25,1.6],computer:[.35,.6],pot:[.3,.7],dustbin:[.3,.9],cabinet:[.5,1.7],drum:[.3,.9],lantern:[.2,.5],bottles:[.2,.45],rock:[.5,.7],bush:[.5,1],hay:[.55,.8]};
export const WALLS=[[0,-SIZE,SIZE*2,.6],[0,SIZE,SIZE*2,.6],[-SIZE,0,.6,SIZE*2],[SIZE,0,.6,SIZE*2]];
for(const [a,b,c,d] of HOUSES){const m=(a+c)/2,n=(b+d)/2,w=(c-a)/2-1.3,h=(d-b)/2-1.3;
 for(const z of [b,d])WALLS.push([a+w/2,z,w,.3],[c-w/2,z,w,.3]);
 for(const x of [a,c,m])WALLS.push([x,b+h/2,.3,h],[x,d-h/2,.3,h]);}
{const [a,b,c,d]=GARAGE;WALLS.push([(a+c)/2,b,c-a,.3],[(a+c)/2,d,c-a,.3],[a,(b+d)/2,.3,d-b]);}
export const PROPS=[
 ['table',-5,-18],['chair',-5,-16.8],['computer',-6.8,-19.8],['cabinet',-2,-20],['lamp',-7,-12.2],['chair',-2.5,-12.3],
 ['table',4,-18],['chair',4,-16.8],['box',7,-20],['cabinet',2,-20],['pot',6.8,-12.2],['dustbin',2,-12.2],
 ['drum',-21,-17],['barrel',-21,-11.2],['box',-19,-11],['lantern',-13,-17],
 ['hay',13,6],['hay',14.4,6.2],['hay',20,18],['barrel',13,18],['box',20,6],['hay',16,12],
 ['pot',-20,6],['pot',-13,16],['bush',-20,16],['bush',-13,6],['rock',-16,12],
 ['barrel',10,-10],['box',-10,-9],['drum',11,-19],['rock',-12,1],['rock',13,-3],['bush',-10,13],['bush',9.8,14],
 ['dustbin',9,-9.5],['bottles',3,-9.6],['rock',-6,13],['bush',6,21],['box',21,-7],['barrel',-21,1]
].map(([t,x,z],i)=>[t,x,z,i*1.7]);
let seed=7;export const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
const inside=([a,b,c,d],x,z,p=0)=>x>a-p&&x<c+p&&z>b-p&&z<d+p;
export const onPath=(x,z)=>(Math.abs(x)<1.5&&z>-11)||Math.abs(z+8)<1.5;
export const surface=(x,z)=>HOUSES.some(h=>inside(h,x,z))?'wood':onPath(x,z)?'stone':'grass';
export const ground=()=>0;
export const TREES=[];
while(TREES.length<34){const x=rnd()*45-22.5,z=rnd()*45-22.5;
 if(Math.max(Math.abs(x),Math.abs(z))>19&&!onPath(x,z)&&![...HOUSES,GARAGE,FARM,GARDEN].some(r=>inside(r,x,z,1.5))&&![...GENS,...PROPS.map(p=>[p[1],p[2]])].some(([a,b])=>Math.hypot(x-a,z-b)<2.2)&&!(z>19&&Math.abs(x)<10))TREES.push([x,z,.7+rnd()*.5]);}
const near=(x,z,r)=>([a,b,w,d])=>Math.abs(x-a)<w/2+r&&Math.abs(z-b)<d/2+r;
export function blocked(x,z,r){
 return WALLS.some(near(x,z,r))||FENCES.some(near(x,z,r))||CARS.some(([a,b])=>Math.abs(x-a)<2.2+r&&Math.abs(z-b)<1+r)||
  GENS.some(([a,b])=>Math.hypot(x-a,z-b)<.8+r)||TREES.some(([a,b,s])=>Math.hypot(x-a,z-b)<.25*s+r)||PROPS.some(([t,a,b])=>Math.hypot(x-a,z-b)<TYPES[t][0]*.85+r);
}
