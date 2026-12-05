import {ZERO_MAPS} from './zero-maps.js';
import {RAT_MAPS} from './rat-maps.js';

// Both modes use this one coordinate system. The source courses supply their
// own gates and pickups. The connecting shelves and their dimensions are blockout.
const story=ZERO_MAPS.find(map=>map.id==='safeside-jungle');
const race=RAT_MAPS.find(map=>map.id==='rat-001');
const cliffX=1800;
const intoCliff=([x,...rest])=>[x+cliffX,...rest];
const intoCliffMarker=point=>({...point,x:point.x+cliffX});
const shelf=(id,minX,maxX,minZ,maxZ,floor,gradeX=0)=>({
  id,minX,maxX,minZ,maxZ,floor,gradeX,color:gradeX?0x687c5b:0x78946c
});
const clearingY=story.exit[1],cliffY=race.spawn[1];
const lowY=race.coins.find(coin=>coin.value===25).y;
const shelves=[
  // Walk around the story exit to reach the race course without advancing Zero.
  shelf('jungle-east-turn',1624,1668,24,116,clearingY),
  shelf('jungle-east-shelf',1668,1776,72,116,clearingY),
  shelf('cliff-approach-grade',1776,1858,72,116,clearingY,cliffY-clearingY),
  shelf('cliff-approach',1858,1918,24,116,cliffY),
  // The northern fork descends to the first optional, higher-value coin shelf.
  shelf('cliff-lower-fork',cliffX+95,cliffX+148,-118,-24,cliffY),
  shelf('cliff-lower-grade',cliffX+148,cliffX+224,-118,-67,cliffY,lowY-cliffY),
  shelf('cliff-lower-turn',cliffX+224,cliffX+304,-118,-24,lowY),
  shelf('jungle-tree-roots',1888,1998,-272,-118,cliffY),
  shelf('jungle-tree-branch-low',1900,1960,-181,-125,cliffY-40),
  shelf('jungle-tree-branch-middle',1910,1986,-226,-181,cliffY-80),
  shelf('jungle-tree-branch-high',1878,1954,-270,-227,cliffY-120),
  shelf('jungle-tree-crown',1888,1970,-223,-181,cliffY-160)
];
const terrain={
  // Preserve the story platform order, which also fixes its nine Glob identities.
  platforms:[...story.platforms,...race.platforms.map(intoCliff)],
  slopes:story.slopes,
  depthCourse:{...story.depthCourse,minZ:Math.min(story.depthCourse.minZ,-272),
    plates:[...story.depthCourse.plates,...shelves]},
  jungleTree:{x:1930,z:-202,base:cliffY,crown:cliffY-160}
};

export const jungleStory={...story,...terrain,terrainRevision:15};
export const jungleRace={
  ...race,...terrain,spawn:intoCliff(race.spawn),exit:intoCliff(race.exit),
  coins:race.coins.map(intoCliffMarker),checkpoints:race.checkpoints.map(intoCliffMarker),
  monkey:[1918,cliffY,-58],raceRecordId:'rat-001/shared-jungle-1'
};
