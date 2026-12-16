import {ZERO_MAPS} from './zero-maps.js';
import {RAT_MAPS} from './rat-maps.js';
import {courseHalfWidth} from './course-depth.js';
import {gameSupercuts,creatorPaths} from './creator-district.js';

// The courtyard contains walkable pieces of the source courses. Full game
// collision, pickups and finish gates belong to the map opened at its cabinet.
export function creatorCourseTerrain(){
  const plates=creatorPaths();
  for(const cut of gameSupercuts){
    const {x,y,z}=cut.arrival;
    if(cut.mapId==='revive:solo'){
      // These two courtyard landings remain part of existing saved maps.
      const first={x:0,z:0,halfWidth:26,halfDepth:17},last={...first,z:65};
      for(const [index,pad] of [first,last].entries()){
        const cx=x+pad.x-first.x,cz=z+pad.z-first.z;
        plates.push({id:cut.id+'-pad-'+index,region:cut.id,color:0x52adad,
          minX:cx-pad.halfWidth,maxX:cx+pad.halfWidth,minZ:cz-pad.halfDepth,maxZ:cz+pad.halfDepth,
          floor:y,thickness:12});
      }
      plates.push({id:cut.id+'-apron',region:cut.id,color:0x526770,
        minX:x-8,maxX:x+8,minZ:z+first.halfDepth,maxZ:z+last.z-first.z-last.halfDepth,
        floor:y,thickness:12});
      continue;
    }
    const source=cut.campaign==='Rat Race'?RAT_MAPS:ZERO_MAPS;
    const map=source.find(m=>m.id===cut.mapId);
    const dx=x-map.spawn[0],dy=y-map.spawn[1];
    const paint=cut.campaign==='Rat Race'?0x956b55:0x63896f;
    function slab(id,minX,maxX,minZ,maxZ,top,gradeX,gradeZ,color=paint){
      if(maxX>cut.endX)return;
      plates.push({id:cut.id+'-'+id,region:cut.id,color,minX:minX+dx,maxX:maxX+dx,
        minZ:minZ+z,maxZ:maxZ+z,floor:top+dy,thickness:12,
        ...(gradeX?{gradeX}:{}),...(gradeZ?{gradeZ}:{})});
    }
    for(const [i,[left,top,width]] of map.platforms.entries())
      slab('landing-'+i,left,left+width,-courseHalfWidth,courseHalfWidth,top);
    for(const [i,[left,top,width,end]] of (map.slopes??[]).entries())
      slab('grade-'+i,left,left+width,-courseHalfWidth,courseHalfWidth,top,end-top);
    for(const p of map.depthCourse?.plates??[])
      slab(p.id,p.minX,p.maxX,p.minZ,p.maxZ,p.floor,p.gradeX,p.gradeZ,p.color);
  }
  return plates;
}
