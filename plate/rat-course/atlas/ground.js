// Expand the cabinet's resident Jungle district into the entire walk.
// Keep one survey, a single support index and real street intersections.
import {chaosSpiral} from './chaos.js';
import {enduranceRoad} from './gauntlet.js';
import {metropolitan} from './metropolis.js';
import {publicApproaches} from './returns.js';
import {entryShelves} from './aprons.js';
import {cliffHomes} from '../cliff.js';
import {thoroughfare} from './thoroughfare.js';
import {build} from './build.js';
import {bounds,boxOf} from '../block.js';
import {connectJungle} from '../safe-side.js';
import {undercroft} from '../undercroft.js';
import {residentExterior} from '../july-housing.js';
import {mountCourseHall} from './miniatures.js';
import {hallPassages,extendBasement} from './hall-passages.js';
import {chart} from './atlas.js';
import {levelOneFormation,bindLevelOne} from '../level-one.js';
import {levelOneLines} from '../level-one-lines.js';
import {standingOn} from '../../survey-support.js';

// This is a route through existing faces. Do not stamp a second version of
// the historical bank or a bridge over the jumps onto the connected map.
function startLine(level,core){
 const seat=core.lineup.seats[0];
 const from=level.site('starting-line',seat,seat.support,'start',{placement:'assigned'});
 const approach=[from.id];
 for(const [name,x,z,support] of [
  ['board-3',166,-4544,'s9-basin-04-003'],['turn-4',56,-4432,'s9-basin-04-004'],
  ['board-2',121,-4040,'s9-basin-04-002'],['pair-3',-20,-3812,'s9-basin-05-007'],
  ['green-out',-420,-3290,'s9-basin-05-004'],['bank-foot',-548,-2878,'s9-basin-03-001']]){
  const p=standingOn(core.geometry.space,x,z,support);
  if(!p)throw Error('Missing native approach '+name);
  const base=level.sites[name]??level.site(name,{x,y:p[1],z},support,'approach');
  Object.assign(base,{x,y:p[1],z,support,placement:'native-contact'});
  approach.push(base.id);
 }
 const {bank,canopy,final}=levelOneLines;
 level.entry=from.id;
 return approach.concat([...bank,...canopy,...final].map(k=>level.axis(k).id));
}

const maps=new WeakMap(),terrains=new WeakMap();
function extend(core,edit){
 if(!edit && terrains.has(core))return terrains.get(core);
 const ctx=build(),level=ctx.blocks.get(1),low=ctx.blocks.get(99);
 const {passage,geometry,lineup}=core;
 const race=edit?structuredClone(core.race):core.race;
 let layout,raceLine,surveyLine;
 if(passage){
  layout=passage(level,geometry,lineup,{...race,id:level.id});
  surveyLine=level.routes.find(r=>r.id===level.id+'/july-opening').sites;
 }else{
  // Only the bearings use the repaired bank. Keep the historical route
  // distinct from the three gates in live practice.
  for(const [name,x,y,z]of [['board-3',229,249.77294921875,-4494],['board-2',160,98,-4200]])
   Object.assign(level.axis(name),{x,y,z,placement:'repaired-r11'});
  for(const r of level.routes)if(r.role==='primary')r.role='survey';
  level.source='R11 survey with an adapted bank and historical film landmarks';
  level.open='Route joins, coin placement and cliff homes are adaptations. Film does not number the gates.';
  layout=connectJungle(ctx);
  if(core.lineup.formation===levelOneFormation){
   bindLevelOne(level,layout,race);
   raceLine=startLine(level,core);
   level.source='R11, green audience line and Super Jump Ball, paragraphs 274–306';
   level.open='The gallery, gate elevations, transfer to the lower road and race line are design placements.';
  }
  cliffHomes(ctx);
 }
 if(JSON.stringify(layout)!==JSON.stringify(race))throw Error('Different Jungle course registration');
 const chamber=undercroft(ctx,!!passage);
 low.entry=low.axis('drain').id;low.terminal=low.axis('jungle').id;
 low.link('lower-exchange',1,'jungle','lower-exit','proposed');
 low.open='The lower walk leads up to the Jungle. A match finish remains open.';
 const stops=thoroughfare(ctx);
 publicApproaches(ctx);
 metropolitan(ctx);
 enduranceRoad(ctx);
 chaosSpiral(ctx);
 entryShelves(ctx);
 const passages=surveyLine?hallPassages(ctx,geometry):null;
 // Apply workshop deltas to a fresh native context before any indexes or bounds.
 if(edit)edit(ctx,race);
 const pieces=Array.from(ctx.pieces.values()),extent=bounds(pieces.map(boxOf));
 const courses=Array.from(ctx.blocks.values(),b=>b.serialize()).sort((a,b)=>a.number-b.number);
 const model={ctx,courses,pieces,extent,race,chamber,stops,geometry:core.geometry,lineup:core.lineup,raceLine,surveyLine,passages};
 model.atlas=chart(model);
 if(surveyLine)model.gallery=mountCourseHall;
 if(!edit)terrains.set(core,model);
 return model;
}

export function connectedGround(ground,edit){
 if(ground.ratWorld?.atlas)return ground;
 if(!edit && maps.has(ground))return maps.get(ground);
 const core=ground.ratWorld;
 if(!core?.geometry||core.lineup?.seats?.length!==100)throw Error('The map needs the Jungle cabinet');
 const model=extend(core,edit),{extent,pieces}=model;
 const outer=ground.space;
 // Retire the six short crossing faces in the local view. The very same
 // bearings continue as part of the long road through all 99 districts.
 const plates=[...outer.plates.filter(p=>!core.ctx.pieces.has(p.id)),...pieces];
 const residentSupport=new Map(plates.map(p=>[p.id,p]));
 const terrainRevision=outer.terrainRevision+(model.passages?'/atlas-hall-1':'/atlas-1');
 const space={...outer,plates,residentSupport,terrainRevision,
  minX:Math.min(outer.minX,extent.minX),width:Math.max(outer.width,extent.maxX),
  minZ:Math.min(outer.minZ,extent.minZ),maxZ:Math.max(outer.maxZ,extent.maxZ)};
 // The renderers cache the course object. Entering the expanded walk
 // must mount the additional ground even after a practice view.
 if(model.passages){extendBasement(space,model.passages);residentExterior(space,outer);}
 const sharedJungle=edit?{...ground.sharedJungle,...model.race}:{...ground.sharedJungle};
 const map={...ground,sharedJungle,ratWorld:model,space,
  worldLayout:{...ground.worldLayout,signature:ground.worldLayout.signature+';'+terrainRevision}};
 if(!edit)maps.set(ground,map);
 return map;
}
