import {spiralStrip} from './dev-spiral-strip.js';
export {DEV_SPIRAL_HALF_WIDTH} from './dev-spiral-strip.js';

// Movement, portals and rendering read the same published strip vertices.
const waypoints=spiralStrip.map(([x,y,z])=>({x,y,z}));
const joins=spiralStrip.map(([x,y,z,dx,dz])=>[[x+dx,z+dz],[x-dx,z-dz]]);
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
