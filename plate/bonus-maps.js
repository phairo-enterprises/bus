import {bonusRoute} from './bonus-route.js';
import {galleryLanding} from './bonus-gallery.js';
import {DEV_SPIRAL_LEVELS} from './dev-spiral-path.js';
import {unitsPerMetre} from './community-geometry.js';
import {physicalWorkshopPart} from './community-workshop-geometry.js';
import {plateCost} from './editor-mesh.js';
import {bonusMeshOwner} from './bonus-inventory.js';
import {bonusCourses} from './bonus-courses.js';

// Authoring uses the workshop axes: X, height above the board anchor, Z.
// Rendering, walking, recovery and portal contacts use absolute plate units.
function buildChapter(chapter,index,author,nextId) {
  const id='bonus-'+chapter.id;
  const start=DEV_SPIRAL_LEVELS[chapter.board-1].start;
  const anchor={x:start.x,y:start.y-chapter.heightMetres*unitsPerMetre,z:start.z};
  const points={},plates=[],solids=[],ribbonPlates=[],parts=[];

  function point(name,x,height,z) {
    points[name]={x:anchor.x+x,y:anchor.y-height,z:anchor.z+z};
  }
  function surface(role,part,collection=plates) {
    const serial=parts.length;
    parts.push(part);
    const placed={...part,plateId:id,placement:'course',serial,x:anchor.x+part.x,z:anchor.z+part.z};
    const [slab]=physicalWorkshopPart(placed,anchor.y).plates;
    collection.push({...slab,id:id+'-'+role,region:id,role,color:part.color});
  }
  function floor(role,x,z,width,depth,height,color,riseX=0,riseZ=0,thickness=16) {
    const ramp=Boolean(riseX||riseZ);
    surface(role,{asset:ramp?'shape/ramp':'shape/box',x,y:height,z,turn:0,size:[width,thickness,depth],
      color,...(ramp?{rise:[riseX,riseZ]}:{})},role==='ribbon'?ribbonPlates:plates);
  }
  function block(role,name,x,z,width,depth,elevation,height,color) {
    parts.push({asset:'shape/box',x:x-width/2,y:elevation+height,z:z-depth/2,turn:0,size:[width,height,depth],color});
    solids.push({id:id+'-'+name,role,x:anchor.x+x,z:anchor.z+z,halfWidth:width/2,halfDepth:depth/2,
      top:anchor.y-elevation-height,base:anchor.y-elevation,color});
  }
  author({point,floor,block,surface});
  const {spawn}=points;
  Object.assign(spawn,{lookX:1024,lookZ:0});
  const minX=Math.min(...plates.map(p=>p.minX)),maxX=Math.max(...plates.map(p=>p.maxX));
  const minZ=Math.min(...plates.map(p=>p.minZ)),maxZ=Math.max(...plates.map(p=>p.maxZ));
  const fallY=anchor.y+105;
  // The workshop counts a ramp and a box by their authored faces. Include
  // the sleeping ribbon in the static geometry budget before it unfurls.
  const terrainBudget=plateCost({items:[{id:'course',parts}],placements:[{item:'course'}]});
  const map={id,name:chapter.title,campaign:'Subgame Zero Bonus',description:chapter.beats[0].action,
    ...(chapter.sourceScenario?{sourceScenario:chapter.sourceScenario}:{}),
    next:nextId?'bonus-'+nextId:null,
    exit:null,spawn:[spawn.x,spawn.y],platforms:[[minX,anchor.y,maxX-minX]],
    space:{floor:anchor.y,width:maxX,minX,minZ,maxZ,spawnZ:spawn.z,radius:12,plates,solids,
      gravityFluid:{bottom:fallY+90,traction:1024}},
    bonus:{chapter:index,chapterId:chapter.id,board:chapter.board,anchor,points,fallY,ribbonPlates,terrainBudget}};
  for(const shape of [...plates,...ribbonPlates,...solids])Object.assign(shape,bonusMeshOwner(map,shape.id));
  return map;
}

function painting({point,floor,block,surface}) {
  // This is also the decompilable starter available in the map's workshop.
  galleryLanding.parts.forEach((part,i)=>surface(['gallery-landing','gallery-ramp','gallery-upper'][i],part));
  point('spawn',40,0,58);
  point('frame',327,29,58);
  point('mark',409,29,58);
  block('gallery-wall','portrait-wall',366,4,162,8,29,48,0xb48a74);
  block('gallery-wall','entry-wall',63,4,114,8,0,38,0xb48a74);
  block('turret','entry-turret',20,105,20,20,0,56,0xc2aa8a);
  // Leave the frame, turn south, climb back west, then take the upper path
  // south again. The lower court and both elbows are visible from the summit.
  floor('foothill',362,116,82,166,29,0x758e50,0,43,24);
  floor('first-turn',214,282,230,86,72,0x93a865);
  floor('switchback',120,282,94,86,104,0x826b56,-32,0,24);
  floor('second-turn',36,282,84,86,104,0xb5ac79);
  floor('summit-approach',36,368,84,118,104,0x7fa478,0,30,20);
  floor('summit',36,486,168,90,134,0xc1bb84);
  floor('hinged-slab',204,486,58,90,134,0xd69b5d,-16);
  floor('stamp-landing',262,486,108,90,118,0x99859c);
  point('high',172,134,531);
  point('hinge',233,126,531);
  point('portal',325,118,531);
}

function dragon({point,floor,block}) {
  floor('court',0,0,230,166,0,0x749d81,0,0,28);
  floor('ribbon',230,72,206,68,0,0xe1a342,45,0,6);
  floor('far-ledge',436,24,178,144,45,0x829590,0,0,30);
  block('courtyard-wall','west-wall',6,40,12,80,0,35,0x8899aa);
  block('courtyard-wall','north-wall',150,5,146,10,0,29,0xa3b5a6);
  block('plinth','dragon-pedestal',131,28,40,28,0,14,0xa9b5a4);
  point('spawn',38,0,91);
  point('plinth',131,0,62);
  point('ribbonStart',212,0,106);
  point('ribbonEnd',456,45,106);
  point('bell',514,45,106);
  point('portal',575,45,65);
}

const layouts={painting,dragon,...Object.fromEntries(Object.entries(bonusCourses).map(([id,course])=>[id,course.layout]))};
export function buildBonusMaps(chapters=bonusRoute.chapters) {
  const mounted=new Set(chapters.filter(ch=>Object.hasOwn(layouts,ch.id)).map(ch=>ch.id));
  return chapters.flatMap((chapter,index)=>{
    if(!mounted.has(chapter.id))return [];
    const successor=Object.hasOwn(chapter,'next')?chapter.next:chapters[index+1]?.id;
    return [buildChapter(chapter,index,layouts[chapter.id],mounted.has(successor)?successor:null)];
  });
}
export const BONUS_MAPS=buildBonusMaps();
