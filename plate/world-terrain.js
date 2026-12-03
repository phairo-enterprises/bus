import {roofWards} from './roof-wards.js';
import {authoredTerrainColor} from './arcade-palette.js';
import {creatorCourseTerrain} from './creator-course-terrain.js';
import {hollowSoulWorldPlates} from './hollow-soul-world.js';
import {hollowSoulAnchor} from './creator-district.js';

// Rectangles are authored in the same metres as the existing World landmarks.
// Entries give X and Z bounds, the elevation at the minimum corner and the
// elevation gained across each axis, and optionally slab depth in metres.
// Terrain names identify stable ground
// geometry in the renderer and its cached far-field snapshots.
const regions=[
  ['concourse',[
    ['court-link',-1.6,1.6,-2.5,-1.4,0],
    ['spiral-walk',-1.3,1.3,1.8,9.7,0],
    ['peer-walk',1.3,7.6,3.2,5.5,0],
    ['house-walk',-9.8,-1.3,7.6,9.4,0],
    ['city-spine',-1.9,1.9,10.5,37,0],
    ['halo-walk',-12.5,-1.9,15.6,17.4,0],
    ['gears-walk',1.9,15,24.3,26.3,0]
  ]],
  ['north-ridge',[
    ['north-approach',-11,-3,-35,-18,0],
    ['north-climb',-11,-3,-75,-35,8,0,-8],
    ['north-crest',-28,12,-90,-75,8],
    ['north-launch',12,30,-86,-80,8,5],
    ['north-landing',31.5,54,-88,-78,13],
    ['upper-traverse',44,52,-136,-88,24,0,-11],
    ['upper-mesa',22,63,-160,-136,24],
    ['north-return',-50,-28,-84,-77,4,4],
    ['north-return-bend',-50,-44,-77,-44,4],
    ['north-return-grade',-50,-44,-44,-17,4,0,-4],
    ['court-west-return',-56,-21,-17,-13,0]
  ]],
  ['east-ridge',[
    ['east-approach',6.9,19,-9,-4,0],
    ['east-climb',19,55,-9,-4,0,7],
    ['east-mesa',55,93,-15,7,7],
    ['east-switchback',66,72,7,43,7],
    ['east-return-grade',35,66,37,43,0,7],
    ['east-return-deck',28,35,34,44,0],
    ['east-return-walk',1.9,28,34.5,36.5,0],
    ['east-runway',93,126,-8,-1,7,8],
    ['east-runway-landing',127.35,149,-10,1,15],
    ['east-balcony',149,163,-17,6,15]
  ]],
  ['west-quarry',[
    ['quarry-approach',-35,-21.2,-7,-2,0],
    ['quarry-descent',-63,-35,-7,-2,-6,6],
    ['quarry-basin',-89,-63,-16,5,-6],
    ['quarry-channel',-88,-81,5,54,-6],
    ['quarry-bench',-113,-81,54,65,-6],
    ['quarry-rise',-145,-113,56,63,0,-6],
    ['quarry-rim',-170,-145,43,68,0],
    ['quarry-spur',-84,-50,16,22,6,-6],
    ['quarry-spur-grade',-56,-50,-13,22,0],
    ['quarry-overlook',-96,-84,12,26,6],
    ['quarry-low-spur',-81,-60,28,35,-6]
  ]],
  ['south-viaduct',[
    ['south-approach',-3,3,37,54,0],
    ['south-climb',-3,3,54,100,0,0,10],
    ['south-deck',-19,12,100,117,10],
    ['south-ledge-one',-16,-9,117,125,10],
    ['south-ledge-two',-16,-9,126,133,10.5],
    ['south-ledge-three',-16,-9,134.3,143,11],
    ['south-high-bank',-22,-3,144.4,162,11],
    ['south-east-ramp',12,37,104,111,10,-6],
    ['south-low-bank',37,47,92,116,4],
    ['south-grade-return',39,45,44,92,0,0,4],
    ['south-return-corner',28,45,41,44,0]
  ]],
  ['outer-ridge',[
    ['ridge-step-one',29,54,-206,-177,24],
    ['ridge-step-two',45,74,-272,-228,29,0,-5],
    ['ridge-step-three',74,110,-315,-277,29],
    ['ridge-spine',84,94,-405,-315,42,0,-13],
    ['ridge-summit',67,120,-441,-405,42],
    ['ridge-horn',111,130,-478,-441,48,0,-6]
  ]],
  ['outer-shelf',[
    ['eastern-sill',203,239,-26,2,10],
    ['eastern-backstep',288,339,-49,-13,5,-4],
    ['eastern-shelf',399,458,-68,-28,-6],
    ['shelf-ramp',458,503,-53,-43,-6,13],
    ['shelf-lip',503,542,-62,-36,7],
    ['shelf-split',545,592,-58,-39,7]
  ]],
  // From the north crest, both switchbacks meet at the same high saddle.
  // A third route stays low and passes through the rock below the east path.
  ['split-mountain',[
    ['mountain-footslope',-24,-13,-115,-90,14,0,-6,3],
    ['mountain-lower-traverse',-80,-12,-127,-115,14,0,0,7],
    ['west-face-ramp',-113,-80,-126,-117,22,-8,0,5],
    ['west-face-bend',-125,-113,-128,-111,22,0,0,9],
    ['west-face-climb',-124,-115,-170,-128,34,0,-12,6],
    ['west-face-terrace',-128,-99,-180,-170,34,0,0,12],
    ['west-face-rim',-112,-102,-200,-180,36,0,-2,6],
    ['west-saddle',-122,-100,-210,-200,36,0,0,13],
    ['east-face-ramp',-26,-16,-161,-127,22,0,-8,4],
    ['east-face-balcony',-32,-12,-173,-161,22,0,0,8],
    ['east-face-traverse',-69,-32,-171,-163,30,-8,0,4],
    ['east-face-bend',-79,-69,-175,-161,30,0,0,8],
    ['east-face-final',-78,-70,-200,-175,36,0,-6,7],
    ['mountain-saddle',-100,-58,-210,-200,36,0,0,12],
    ['summit-ramp',-92,-78,-246,-210,46,0,-10,9],
    ['split-mountain-summit',-102,-70,-261,-246,46,0,0,19],
    ['split-mountain-horn',-119,-102,-259,-251,50,-4,0,9],
    ['mountain-window-floor',-57,-48,-164,-127,14,0,0,4],
    ['mountain-window-exit',-57,-48,-175,-164,14,0,0,5],
    ['mountain-window-chamber',-65,-45,-188,-175,14,0,0,6],
    ['mountain-window-west-wall',-63,-57,-155,-140,22,0,0,10],
    ['mountain-window-east-wall',-48,-44,-155,-140,22,0,0,10],
    ['mountain-window-roof',-57,-48,-155,-140,22,0,0,3.25],
    ['window-stair',-35,-29,-140,-127,19,0,-5,3],
    ['window-stair-bend',-35,-29,-155,-140,19,0,0,5],
    ['window-stair-top',-44,-35,-153,-144,22,-3,0,4],
    ['grotto-shelf',-45,-30,-186,-179,14,0,0,3],
    ['grotto-spur',-60,-51,-213,-188,18,0,-4,3]
  ]],
  ['ochre-basin',[
    ['basin-southern-rise',63,75,-45,-15,12,0,-5,3],
    ['basin-fork',57,86,-57,-45,12,0,0,5],
    ['basin-east-bridge',86,125,-53,-46,12,6,0,3],
    ['basin-east-turn',125,148,-61,-43,18,0,0,6],
    ['basin-east-cliff',133,142,-104,-61,30,0,-12,6],
    ['basin-crown',117,156,-118,-104,30,0,0,12],
    ['basin-rim-grade',84,117,-116,-108,18,12,0,7],
    ['basin-west-turn',73,84,-120,-103,18,0,0,7],
    ['basin-west-grade',75,82,-103,-57,18,0,-6,4],
    ['basin-to-north-ridge',75,82,-142,-120,24,0,-6,3],
    ['basin-to-north-landing',63,87,-152,-142,24,0,0,5],
    ['basin-tunnel-approach',79,91,-40,-15,7,0,0,3],
    ['basin-tunnel-turn',86,110,-46,-40,7,0,0,3],
    ['basin-tunnel-floor',102,110,-74,-46,7,0,0,5],
    ['basin-tunnel-west-wall',97,102,-67,-54,16,0,0,11],
    ['basin-tunnel-east-wall',110,115,-67,-54,16,0,0,11],
    ['basin-tunnel-roof',102,110,-66,-54,16,0,0,3],
    ['basin-dry-wash',102,110,-95,-74,10,0,-3,3],
    ['basin-inner-shelf',97,114,-103,-95,10,0,0,5],
    ['basin-escape-ramp',114,160,-102,-96,10,7,0,3],
    ['basin-lookout',160,174,-111,-90,17,0,0,7],
    ['basin-outward-spur',166,172,-90,-67,17,0,-2,4]
  ]],
  // A low continuous approach from the viaduct meets the bank beyond its
  // three jumping ledges. Above it the ridge splits into long and short climbs.
  ['southern-escarpment',[
    ['viaduct-bypass-west',-46,-19,105,113,8,2,0,3],
    ['viaduct-bypass-corner',-55,-46,102,117,8,0,0,4],
    ['viaduct-bypass-ridge',-54,-47,117,150,8,0,3,4],
    ['viaduct-bypass-bank',-54,-22,150,158,11,0,0,5],
    ['escarpment-approach',-20,-9,162,203,11,0,7,4],
    ['escarpment-first-bench',-45,3,203,217,18,0,0,9],
    ['escarpment-short-face',-42,-33,217,255,18,0,13,6],
    ['escarpment-west-shoulder',-56,-28,255,271,31,0,0,12],
    ['escarpment-hilltop-ramp',-53,-43,271,306,31,0,10,6],
    ['escarpment-hilltop',-63,-32,306,325,41,0,0,16],
    ['escarpment-long-shelf',3,44,206,214,18,5,0,4],
    ['escarpment-long-bend',44,56,201,218,23,0,0,8],
    ['escarpment-east-rise',45,53,218,269,23,0,8,5],
    ['escarpment-east-shoulder',32,59,269,280,31,0,0,9],
    ['escarpment-bridge-landing',-40,-28,271,276,31,0,0,8],
    ['escarpment-sky-bridge',-28,32,269,276,31,0,0,2],
    ['escarpment-top-gully',-32,-12,312,320,41,-4,0,8],
    ['escarpment-ledge-steps',-12,8,305,321,37,0,0,9],
    ['escarpment-return-chute',0,8,280,305,31,0,6,4],
    ['escarpment-return-to-bridge',-1,10,276,280,31,0,0,5]
  ]],
  ['quarry-headland',[
    ['headland-link',-207,-170,53,64,4,-4,0,3],
    ['headland-fork',-225,-207,45,64,4,0,0,5],
    ['headland-inner-fork',-215,-207,64,73,4,0,0,5],
    ['headland-cliff-road',-271,-225,47,55,13,-9,0,6],
    ['headland-window-bench',-293,-271,37,60,13,0,0,9],
    ['headland-west-steps',-289,-278,60,94,13,0,8,4],
    ['headland-south-crown',-296,-267,94,108,21,0,0,10],
    ['headland-final-grade',-329,-296,98,105,28,-7,0,6],
    ['headland-nose',-352,-329,89,112,28,0,0,14],
    ['headland-curved-descent',-267,-241,99,106,21,-6,0,5],
    ['headland-middle-turn',-241,-230,95,108,15,0,0,7],
    ['headland-inner-grade',-240,-232,73,95,7,0,8,4],
    ['headland-inner-balcony',-242,-227,64,73,7,0,0,5],
    ['headland-last-cut',-227,-215,66,72,7,-3,0,4]
  ]],
  // A walkable lower bowl catches departures around the cabinet court.
  // The separated southern benches leave a drain all the way into the void.
  ['undercourt-basin',[
    ['basin-court-descent',-18,-12,-2.2,18,0,0,-6,1.5],
    ['basin-south-bend',-24,-10,18,28,-6,0,0,2],
    ['basin-south-descent',-10,24,20,26,-6,-7,0,2],
    ['basin-east-lower-turn',24,36,15,30,-13,0,0,2],
    ['basin-inner-descent',26,33,-8,15,-19,0,6,2],
    ['undercourt-north-floor',-32,38,-27,-8,-19,0,0,3],
    ['undercourt-floor',-32,26,-8,4,-19,0,0,3],
    ['undercourt-west-bank',-32,-5,4,25,-19,0,0,3],
    ['undercourt-east-bank',10,26,4,14,-19,0,0,3],
    ['undercourt-back-bank',-5,30,16,24,-19,0,0,3],
    ['basin-north-grade',-4,4,-50,-27,-13,0,-6,2],
    ['basin-north-turn',-6,6,-59,-50,-13,0,0,2],
    ['basin-east-cut',6,20,-58,-51,-13,5,0,2],
    ['basin-east-notch',20,32,-60,-51,-8,0,0,3],
    ['basin-east-return-grade',20,29,-51,-24,-8,0,6,2],
    ['basin-east-return-shelf',18,31,-24,-14,-2,0,0,2],
    ['basin-east-court-ascent',11,18,-23,-17,0,-2,0,1.5],
    ['basin-east-court-door',7.1,11,-24,-15,0,0,0,1.5],
    ['basin-west-cut',-60,-32,-4,4,-11,-8,0,2],
    ['basin-west-bend',-70,-60,-5,7,-11,0,0,2],
    ['basin-quarry-ascent',-69,-62,7,25,-11,0,5,2],
    ['basin-quarry-turn',-72,-60,25,28,-6,0,0,2]
  ]],
  // The rim is a single traversable circuit. Each grade meets a genuine
  // saddle or shoulder at its endpoint. Four long approaches connect it to
  // existing routes without a jump, boundary teleport, or world transition.
  ['mountain-rim',[
    ['rim-northwest-wall',-388,-330,-479,-420,92,0,0,53],
    ['rim-northwest-stair',-365,-338,-513,-479,112,0,-20,60],
    ['rim-northwest-peak',-380,-328,-541,-513,112,0,0,74],
    ['rim-northwest-descent',-328,-130,-535,-505,112,-34,0,56],
    ['rim-north-saddle',-130,-65,-541,-491,78,0,0,54],
    ['rim-north-ridge',-65,170,-528,-501,78,32,0,56],
    ['rim-north-peak',170,224,-544,-489,110,0,0,80],
    ['rim-northeast-grade',224,375,-531,-507,110,-32,0,61],
    ['rim-northeast-saddle',375,435,-540,-484,78,0,0,49],
    ['rim-northeast-ridge',435,613,-521,-491,78,22,0,56],
    ['rim-northeast-peak',613,646,-531,-477,100,0,0,72],
    ['rim-east-north-face',617,641,-477,-249,100,0,-36,55],
    ['rim-east-north-saddle',608,651,-249,-191,64,0,0,44],
    ['rim-east-climb',616,642,-191,-56,64,0,18,47],
    ['rim-east-crown',609,661,-56,-15,82,0,0,54],
    ['rim-east-descent',617,643,-15,121,82,0,-20,49],
    ['rim-east-south-saddle',606,654,121,163,62,0,0,40],
    ['rim-southeast-rise',615,642,163,354,62,0,33,51],
    ['rim-southeast-peak',599,650,354,399,95,0,0,63],
    ['rim-south-east-face',392,599,361,385,70,25,0,47],
    ['rim-south-east-saddle',354,392,351,402,70,0,0,44],
    ['rim-south-central-rise',117,354,362,390,95,-25,0,47],
    ['rim-south-crown',60,117,345,407,95,0,0,65],
    ['rim-south-descent',-48,60,360,384,66,29,0,45],
    ['rim-south-saddle',-83,-48,353,401,66,0,0,40],
    ['rim-southwest-face',-255,-83,363,382,95,-29,0,52],
    ['rim-southwest-crown',-297,-255,350,405,95,0,0,68],
    ['rim-southwest-traverse',-371,-297,362,386,72,23,0,48],
    ['rim-southwest-turn',-391,-371,344,402,72,0,0,50],
    ['rim-west-south-face',-388,-373,111,344,94,0,-22,55],
    ['rim-west-crown',-402,-361,76,111,94,0,0,58],
    ['rim-west-descent',-390,-368,-68,76,64,0,30,45],
    ['rim-west-saddle',-401,-359,-118,-68,64,0,0,39],
    ['rim-west-ridge',-386,-367,-298,-118,88,0,-24,48],
    ['rim-west-upper-bend',-399,-352,-338,-298,88,0,0,55],
    ['rim-west-upper-face',-383,-357,-420,-338,92,0,-4,56],
    ['rim-north-summit-ascent',-95,-78,-351,-261,64,0,-18,8],
    ['rim-north-summit-bench',-106,-72,-368,-351,64,0,0,12],
    ['rim-north-summit-return',-97,-80,-491,-368,78,0,-14,9],
    ['rim-south-approach',-67,-52,325,337,41,0,0,7],
    ['rim-south-switchback',-116,-67,329,337,54,-13,0,7],
    ['rim-south-switchback-bend',-132,-116,325,351,54,0,0,10],
    ['rim-south-switchback-return',-116,-83,342,351,54,12,0,8],
    ['rim-south-saddle-entry',-83,-63,341,353,66,0,0,9],
    ['rim-west-entry-bench',-363,-352,86,112,28,0,0,6],
    ['rim-west-first-grade',-362,-354,-5,86,48,0,-20,7],
    ['rim-west-switchback',-369,-348,-19,-5,48,0,0,8],
    ['rim-west-final-grade',-366,-356,-68,-19,64,0,-16,7],
    ['rim-east-basin-step',165,173,-67,-55,15,0,0,4],
    ['rim-east-basin-bench',154,173,-55,-47,15,0,0,5],
    ['rim-east-balcony-link',151,161,-36,-17,15,0,0,5],
    ['rim-east-approach',147,177,-47,-36,15,0,0,7],
    ['rim-east-lower-grade',177,303,-45,-38,15,18,0,8],
    ['rim-east-lower-bench',303,326,-50,-34,33,0,0,12],
    ['rim-east-upper-grade',326,467,-46,-37,33,23,0,9],
    ['rim-east-high-bench',467,491,-53,-33,56,0,0,14],
    ['rim-east-crown-grade',491,609,-47,-36,56,26,0,9],
    // Inner rock faces descend from the crests into layered foothills. Their
    // tops can all carry Gravy and their lower edges leave open void below.
    ['rim-north-inner-buttress',174,215,-489,-401,110,0,-37,26],
    ['rim-north-inner-bench',162,228,-401,-377,73,0,0,24],
    ['rim-northeast-spur',386,412,-484,-419,78,0,-29,21],
    ['rim-east-north-spur',541,608,-232,-212,38,26,0,18],
    ['rim-east-south-spur',538,606,131,155,34,28,0,19],
    ['rim-south-peak-foot',76,103,280,345,62,0,33,25],
    ['rim-southwest-peak-foot',-289,-266,276,350,61,0,34,22],
    ['rim-west-upper-spur',-352,-298,-327,-312,88,-25,0,22],
    ['rim-west-peak-foot',-361,-319,77,86,94,-16,0,18]
  ]]
];

export function createWorldTerrain(project){
  return [...regions,...roofWards].flatMap(([region,entries])=>entries.map(([id,x0,x1,z0,z1,h,dx=0,dz=0,depth])=>{
    const a=project(x0,h,z0),b=project(x1,h,z1);
    // Authored extents are snapped once to simulation pixels. Sloped motion
    // samples an exact integer quotient at the body's finer lattice position.
    const thickness=depth===undefined?12:Math.round(project(x0,h-depth,z0).y-a.y);
    const plate={id,region,color:authoredTerrainColor(region),minX:Math.round(a.x),maxX:Math.round(b.x),minZ:Math.round(a.z),maxZ:Math.round(b.z),floor:a.y,thickness};
    if(dx)plate.gradeX=project(x0,h+dx,z0).y-a.y;
    if(dz)plate.gradeZ=project(x0,h+dz,z0).y-a.y;
    return Object.freeze(plate);
  })).concat(creatorCourseTerrain(),hollowSoulWorldPlates(hollowSoulAnchor));
}
