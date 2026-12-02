// Rectangles are authored in the same metres as the existing World landmarks.
// Entries give X and Z bounds, the elevation at the minimum corner and the
// elevation gained across each axis. Terrain names identify stable ground
// geometry in the renderer and its cached far-field snapshots.
const regions=[
  ['concourse',0x485d60,[
    ['court-link',-1.6,1.6,-2.5,-1.4,0],
    ['spiral-walk',-1.3,1.3,1.8,9.7,0],
    ['peer-walk',1.3,7.6,3.2,5.5,0],
    ['house-walk',-9.8,-1.3,7.6,9.4,0],
    ['city-spine',-1.9,1.9,10.5,37,0],
    ['halo-walk',-12.5,-1.9,15.6,17.4,0],
    ['gears-walk',1.9,15,24.3,26.3,0]
  ]],
  ['north-ridge',0x536c79,[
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
  ['east-ridge',0x79624c,[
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
  ['west-quarry',0x5c705e,[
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
  ['south-viaduct',0x5b637a,[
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
  ['outer-ridge',0x6f6980,[
    ['ridge-step-one',29,54,-206,-177,24],
    ['ridge-step-two',45,74,-272,-228,29,0,-5],
    ['ridge-step-three',74,110,-315,-277,29],
    ['ridge-spine',84,94,-405,-315,42,0,-13],
    ['ridge-summit',67,120,-441,-405,42],
    ['ridge-horn',111,130,-478,-441,48,0,-6]
  ]],
  ['outer-shelf',0x596f70,[
    ['eastern-sill',203,239,-26,2,10],
    ['eastern-backstep',288,339,-49,-13,5,-4],
    ['eastern-shelf',399,458,-68,-28,-6],
    ['shelf-ramp',458,503,-53,-43,-6,13],
    ['shelf-lip',503,542,-62,-36,7],
    ['shelf-split',545,592,-58,-39,7]
  ]]
];

export function createWorldTerrain(project){
  return regions.flatMap(([region,color,entries])=>entries.map(([id,x0,x1,z0,z1,h,dx=0,dz=0])=>{
    const a=project(x0,h,z0),b=project(x1,h,z1);
    // Authored extents are snapped once to simulation pixels. Sloped motion
    // samples an exact integer quotient at the body's finer lattice position.
    const plate={id,region,color,minX:Math.round(a.x),maxX:Math.round(b.x),minZ:Math.round(a.z),maxZ:Math.round(b.z),floor:a.y,thickness:12};
    if(dx)plate.gradeX=project(x0,h+dx,z0).y-a.y;
    if(dz)plate.gradeZ=project(x0,h+dz,z0).y-a.y;
    return Object.freeze(plate);
  }));
}
