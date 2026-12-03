import {PLATE_MAPS} from './plate-maps.js';
import {courseHalfWidth} from './course-depth.js';
import {courseStart,creatorPaths} from './creator-district.js';

// This module is used by the spatial tile builder and the standalone simulator.
// Browsers fetch only the signed terrain tiles around the sphere.
export function creatorCourseTerrain(){
  const plates=creatorPaths(),rows=new Map();
  const trail=(id,minX,maxX,minZ,maxZ)=>plates.push({id,region:'creator-walk',color:0x557193,
    minX,maxX,minZ,maxZ,floor:430,thickness:12});
  for(const campaign of ['Subgame Zero','Rat Race']){
    const courses=PLATE_MAPS.filter(map=>map.campaign===campaign);
    for(const [index,map] of courses.entries()){
      const start=courseStart(campaign,index);
      const dx=start.x-map.spawn[0], dy=start.y-map.spawn[1];
      const region='course-'+map.id, color=campaign==='Subgame Zero'?0x63896f:0x956b55;
      function slab(id,minX,maxX,minZ,maxZ,y,gradeX=0,gradeZ=0,ink=color){
        plates.push({id:region+'-'+id,region,color:ink,minX:minX+dx,maxX:maxX+dx,
          minZ:minZ+start.z,maxZ:maxZ+start.z,floor:y+dy,thickness:12,
          ...(gradeX?{gradeX}:{}),...(gradeZ?{gradeZ}:{})});
      }
      for(const [i,[x,y,w]] of map.platforms.entries())
        slab('landing-'+i,x,x+w,-courseHalfWidth,courseHalfWidth,y);
      for(const [i,[x,y,w,end]] of (map.slopes??[]).entries())
        slab('grade-'+i,x,x+w,-courseHalfWidth,courseHalfWidth,y,end-y);
      for(const p of map.depthCourse?.plates??[])
        slab(p.id,p.minX,p.maxX,p.minZ,p.maxZ,p.floor,p.gradeX,p.gradeZ,p.color);
      if(index===0)continue;
      trail('entry-'+map.id,start.x-21,start.x+21,start.z+courseHalfWidth,start.z+380);
      rows.set(start.z,Math.max(rows.get(start.z)??0,start.x+42));
    }
  }
  const zRows=[...rows.keys()];
  trail('creator-course-walk',920,1020,Math.min(...zRows)-50,Math.max(...zRows)+430);
  trail('creator-ridge-landing',960,1290,18450,18520);
  for(const [z,end] of rows)trail('creator-course-row-'+z,990,end,z+360,z+430);
  return plates;
}
