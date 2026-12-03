import {worldToPlate} from './world-coordinates.js';

// Only this authoring table uses trigonometry. Runners, portals and collision
// consume the same integer endpoints and shared cross-sections afterwards.
const point=(x,height,z)=>Object.fromEntries(Object.entries(worldToPlate(x,height,z)).map(([axis,n])=>[axis,Math.round(n)]));
const waypoints=[];
const approach=[[0,0],[4,0],[110,22],[420,25],[635,92],[690,93],[820,0]];
for(let i=0;i<approach.length-1;i++){
  const [a,h]=approach[i],[b,k]=approach[i+1],count=Math.ceil((b-a)/46);
  for(let j=0;j<count;j++)waypoints.push(point(a+(b-a)*j/count,h+(k-h)*j/count,0));
}
waypoints.push(point(820,0,0));
const firstBend=waypoints.length;
for(let i=1;i<=5*96;i++){
  const t=i/96,lead=Math.min(1,t/.14),angle=2*Math.PI*t*lead*(2-lead);
  const radius=820+220*t+75*t*t;
  waypoints.push(point(radius*Math.cos(angle),0,radius*Math.sin(angle)));
}

export const DEV_SPIRAL_HALF_WIDTH=58;
const joins=waypoints.map((p,i)=>{
  if(i<firstBend)return [[p.x,p.z+DEV_SPIRAL_HALF_WIDTH],[p.x,p.z-DEV_SPIRAL_HALF_WIDTH]];
  const a=waypoints[Math.max(0,i-1)],b=waypoints[Math.min(waypoints.length-1,i+1)];
  const len=Math.hypot(b.x-a.x,b.z-a.z);
  const dx=Math.round((a.z-b.z)/len*DEV_SPIRAL_HALF_WIDTH),dz=Math.round((b.x-a.x)/len*DEV_SPIRAL_HALF_WIDTH);
  return [[p.x+dx,p.z+dz],[p.x-dx,p.z-dz]];
});
export const DEV_SPIRAL_LEVELS=waypoints.slice(0,-1).map((start,i)=>({
  id:'spiral-board-'+(i+1),number:i+1,start,finish:waypoints[i+1]
}));
export const spiralPlates=DEV_SPIRAL_LEVELS.map(({id,start,finish},i)=>{
  const corners=[joins[i][0],joins[i+1][0],joins[i+1][1],joins[i][1]];
  const xs=corners.map(([x])=>x),zs=corners.map(([,z])=>z);
  return {id,region:'spiral-boards',color:0x526384,minX:Math.min(...xs),maxX:Math.max(...xs),
    minZ:Math.min(...zs),maxZ:Math.max(...zs),floor:start.y,gradeX:finish.y-start.y,
    thickness:12,corners,exposed:5|(i===0?8:0)|(i===DEV_SPIRAL_LEVELS.length-1?2:0)};
});
