// Apply the measured Jungle Cliffside ground to the existing Rat Race entry only.
import {surveyedTerrain,modelPoint,surveyPoint,mountSurvey} from './recovered-terrain.js';
import {survey} from './recovered-blocks.js';
import {registerSurvey} from './survey-stage.js';
import {standingOn} from './survey-support.js';

const sources=new WeakMap();
let shared;
const terrain=surveyedTerrain();
function anchor(id){
  const [support,sx,sy,sz]=survey.anchors[id], [x,,z]=surveyPoint([sx,sy,sz]);
  const hit=standingOn(terrain.space,x,z,support);
  if(!hit)throw Error('No support on '+id);
  return hit;
}
// Authored locations are provisional. Floor and headroom come from the same
// native geometry as movement. A new survey requires rechecking the placements.
function surface(x,z,height=32,radius=16){
  const [px,,pz]=modelPoint([x,0,z]);
  for(const name of ['floor-open','floor-turns','floor-upright']){
    const hit=standingOn(terrain.space,px,pz,survey.sites[name][0],height,radius);
    if(hit)return hit;
  }
  throw Error('Unverified ground at '+x+', '+z);
}
const object=([x,y,z])=>({x,y,z});
function landscape(){
  if(shared)return shared;
  const {space}=terrain;
  if(terrain.revision!==10)throw Error('Recheck the opening before enabling a new survey.');
  const root=object(surface(70,-169,192,46));
  const tree={x:root.x,z:root.z,base:root.y,crown:root.y-160};
  // Carry over the original branch heights, widths and spacing.
  const ledge=(id,x1,x2,z1,z2,height)=>({id,minX:root.x+x1,maxX:root.x+x2,minZ:root.z+z1,maxZ:root.z+z2,
    floor:root.y-height,gradeX:0,color:0x78946c,region:'jungle-tree'});
  const branches=[ledge('jungle-tree-branch-low',-30,30,21,77,40),
    ledge('jungle-tree-branch-middle',-20,56,-24,21,80),
    ledge('jungle-tree-branch-high',-52,24,-68,-25,120),
    ledge('jungle-tree-crown',-42,40,-21,21,160)];
  const plates=space.plates;
  const platforms=plates.map(p=>[p.minX,p.floor,p.maxX-p.minX]);
  const depthCourse={style:'canopy',plates:branches,minZ:space.minZ,maxZ:space.maxZ};
  registerSurvey(plates,mountSurvey,{survey,terrain});
  shared={platforms,space:{...space,plates},depthCourse,slopes:[],jungleTree:tree,
    surveyRevision:terrain.revision,geometrySource:'Super S9 / R10'};
  return shared;
}
const lines=[
  [[-201,-195,-189,-183,-177].map(z=>[90,z]),[-201,-193,-185,-177].map(z=>[96,z]),[90,-175]],
  [[[90,-168],[90,-162],[90,-156],[96,-148],[96,-134]],[-171,-165,-157,-150].map(z=>[84,z]),[96,-121]],
  [[[96,-110],[96,-98],[83,-94],[67,-94],[58,-81]],[89,81,73,65].map(x=>[x,-102]),[58,-67]]
];
function race(base,ground){
  if(base.coins?.length!==27||base.checkpoints?.length!==3)throw Error('Original Jungle Cliffside markers required.');
  const coins=[],checkpoints=[];
  for(const [i,[direct,optional,gate]] of lines.entries()){
    const old=base.coins.slice(i*9,i*9+9);
    if(old.reduce((n,p)=>n+p.value,0)!==[250,350,400][i] ||
       old.slice(0,5).some(p=>p.value!==5)||base.checkpoints[i].requiredCoins!==25*(i+1))
      throw Error('Unexpected Jungle Cliffside coin or gate schedule.');
    for(const [j,p] of [...direct,...optional].entries())coins.push({...old[j],...object(surface(...p))});
    checkpoints.push({...base.checkpoints[i],...object(surface(...gate,64,23))});
  }
  const tree=ground.jungleTree;
  const [x,y,z]=anchor('stem');
  return {...base,...ground,lineup:survey.lineup,space:{...ground.space,spawnZ:z},coins,checkpoints,spawn:[x,y],exit:surface(58,-47,64,23),
    monkey:[tree.x-12,tree.base,tree.z+144],raceRecordId:'rat-001/super-s9-r10-1'};
}
export function recoveredJungle(base){
  if(base.id!=='rat-001' || base.surveyRevision)return base;
  if(!sources.has(base))sources.set(base,race(base,landscape()));
  return sources.get(base);
}
