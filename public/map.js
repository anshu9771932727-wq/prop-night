// Shared by server (validation) and browser (rendering)
export const SIZE={x:24,z:15};
export const WALLS=[[0,-15,48,.4],[0,15,48,.4],[-24,0,.4,30],[24,0,.4,30]];
for(const s of [-1,1]){ // corridor walls with doorways
  for(const [a,b] of [[-24,-17],[-15,-1],[1,15],[17,24]]) WALLS.push([(a+b)/2,3*s,b-a,.3]);
  for(const x of [-8,8]) WALLS.push([x,9*s,.3,12]);
}
export const TYPES={chair:[.3,1],table:[.7,.8],box:[.4,.8],barrel:[.4,1.1],lamp:[.25,1.6],computer:[.35,.6],pot:[.3,.7],dustbin:[.3,.9]};
export const PROPS=[];
const names=Object.keys(TYPES);
for(const x of [-16,0,16]) for(const z of [-9,9]){
  for(let i=-1;i<=1;i++) for(let j=0;j<2;j++){PROPS.push(['table',x+i*3.5,z+j*2.6-1.6]);PROPS.push(['chair',x+i*3.5,z+j*2.6-.6]);}
  names.slice(2).forEach((t,k)=>PROPS.push([t,x-6+k*2.3,z+Math.sign(z)*4.6]));
}
for(let x=-21;x<=21;x+=7) PROPS.push([names[2+((x+21)/7)%6],x,2.3]);
export function blocked(x,z,r){
  return WALLS.some(([cx,cz,w,d])=>Math.abs(x-cx)<w/2+r&&Math.abs(z-cz)<d/2+r);
}
