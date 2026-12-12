import {addCourseSlope,addDepthCourse,finishCoursePlatform} from './course-slope.js';
import {stageColors} from './arcade-palette.js';
import {addJungleTree} from './jungle-monkey.js';

export function buildCourseTerrain(T,stage,own,map,block,material,checkpointFace) {
  const colors=stageColors(map.depthCourse?.style);
  for(const slope of map.slopes??[])addCourseSlope(T,stage,own,slope,material(colors.slope));
  addDepthCourse(T,stage,own,map.depthCourse);
  addJungleTree(T,stage,own,map);
  const profiles=new Map();
  for(const [x,y,w] of map.platforms){
    const tile=block(stage,x+w/2,-y-6,0,w,12,48,colors.platform);
    const glass=finishCoursePlatform(T,tile,own,profiles,3,colors.slope);
    if(glass){
      // A landing is a top-level ray target. Give the cover the same
      // transform so a single-level pick hits the deck above the recess.
      glass.position.copy(tile.position);
      glass.scale.copy(tile.scale);
      stage.add(glass);
    }
  }
  for(const p of [...(map.checkpoints??[]),...(map.passages??[]),...(map.exit?[{x:map.exit[0],y:map.exit[1]}]:[])]) {
    for(const dx of [-19,19])block(stage,p.x+dx,-p.y+26,-6,3,52,6,colors.gate);
    const beam=block(stage,p.x,-p.y+54,-6,42,6,6,colors.gate);
    if(p.label && map.checkpoints?.includes(p))checkpointFace?.(beam,p.label);
  }
}
