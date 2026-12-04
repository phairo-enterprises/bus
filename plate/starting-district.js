import {court} from './arcade-court.js';
import {TUTORIAL_GATE} from './tutorial-rooms.js';

// The east street and west motor hall already touch the original arcade.
// New floors dock at their open edges; the northern basin entrance stays clear.
const deck=(id,minX,maxX,minZ,maxZ,color,rise=0,thickness=12)=>Object.freeze({
  id,region:'starting-district',minX,maxX,minZ,maxZ,floor:court.floor-rise,thickness,color
});
export const AXIOM_FLOOR=deck('axiom-hall',1780,2190,-406,-74,0x40566c);
export const startingDistrictFloors=Object.freeze([
  deck('west-cabinet-gallery',-1690,-484,-55,110,0x405269),
  deck('east-street-turn',962,1086,-92,59,0x4a6170),
  deck('tutorial-terrace',1086,1280,-176,3,0x4b616b),
  deck('newsroom-walk',1280,1380,-90,-10,0x4a6170),
  deck('newsroom-floor',1380,1700,-336,-10,0x384f61),
  // Two picture windows behind the table frame the skyline. Each piece is a
  // finite slab, so the window openings remain open in the collision model.
  deck('newsroom-window-sill',1398,1682,-331,-311,0x526a7e,17,17),
  ...[1404,1540,1676].map((x,i)=>deck('newsroom-mullion-'+i,x-6,x+6,-329,-313,0x38485b,75,58)),
  deck('newsroom-canopy',1394,1686,-334,-281,0x476a83,83,8),
  deck('axiom-hall-walk',1700,1780,-160,-76,0x4a6170),
  AXIOM_FLOOR
]);
export const NEWSROOM_TABLE=Object.freeze({
  id:'tectonic-newsroom',name:'Tectonic newsroom',x:1540,y:court.floor,z:-195,
  halfWidth:48,halfDepth:26,height:30
});
export const newsroomArrival=Object.freeze({
  x:NEWSROOM_TABLE.x,y:court.floor,z:NEWSROOM_TABLE.z+62,lookX:0,lookZ:-1024
});
export const axiomWorldArrival=Object.freeze({
  x:(AXIOM_FLOOR.minX+AXIOM_FLOOR.maxX)/2,y:court.floor,z:AXIOM_FLOOR.maxZ-26,lookX:0,lookZ:-1024
});
export const startingDistrictNames=Object.freeze({
  'west-cabinet-gallery':'West cabinet gallery',
  'east-street-turn':'East Street',
  'tutorial-terrace':'Tutorial terrace',
  'newsroom-walk':'Newsroom walk',
  'newsroom-floor':NEWSROOM_TABLE.name,
  'axiom-hall-walk':'Axiom Gauge hall approach',
  'axiom-hall':'Axiom Gauge hall'
});

// These entrances point into the existing buildings. No additional slab or
// landmark mesh belongs at a cabinet aisle, tutorial gate or Gauge station.
export const startingDistrictEntrances=Object.freeze([
  {id:'west-cabinet-gallery',districtFloor:'west-cabinet-gallery',name:startingDistrictNames['west-cabinet-gallery'],
    arrival:{x:-525,y:court.floor,z:65,lookX:-1024,lookZ:0}},
  {id:TUTORIAL_GATE.id,districtFloor:'tutorial-terrace',name:'Engine tutorial entrance',
    arrival:{x:TUTORIAL_GATE.x,y:TUTORIAL_GATE.y,z:TUTORIAL_GATE.z+32,lookX:0,lookZ:-1024}},
  {id:'axiom-hall',districtFloor:'axiom-hall',name:startingDistrictNames['axiom-hall'],arrival:axiomWorldArrival}
]);
export const newsroomPedestal=Object.freeze({
  x:NEWSROOM_TABLE.x,z:NEWSROOM_TABLE.z,halfWidth:34,halfDepth:15,top:court.floor-12
});
// Each turn points along the walkable approach. A straight line between the
// original signs crossed the open undercourt on either side of East Street.
export const newsroomSigns=Object.freeze([
  {name:'Newsroom',x:575,z:46,height:69,plateId:'backup-strats'},
  {name:'Newsroom',x:1024,z:138,plateId:'east-approach'},
  {name:'Newsroom',x:1024,z:-50,plateId:'east-street-turn'},
  {name:'Forecast table',x:NEWSROOM_TABLE.x,z:-50,plateId:'newsroom-floor'}
].map((sign,i,signs)=>Object.freeze({...sign,toward:signs[i+1]??newsroomArrival})));
export const districtSigns=Object.freeze([
  ...newsroomSigns,
  {name:'Tectonic newsroom',x:1540,z:-281,height:81,plateId:'newsroom-canopy'},
  {name:'Axiom Gauge',x:1630,z:-118,plateId:'newsroom-floor',toward:{x:AXIOM_FLOOR.minX,z:-118}},
  {name:'Cabinet gallery',x:-420,z:65,plateId:'arcade-motor-hall',toward:{x:-580,z:65}}
]);
