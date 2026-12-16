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
import {chart} from './atlas.js';

const maps=new WeakMap(),terrains=new WeakMap();
function extend(core){
 if(terrains.has(core))return terrains.get(core);
 const ctx=build(),level=ctx.blocks.get(1),low=ctx.blocks.get(99);
 // Only the bearings use the repaired bank. Keep the historical route
 // distinct from the three gates in live practice.
 for(const [name,x,y,z]of [['board-3',229,249.77294921875,-4494],['board-2',160,98,-4200]])
  Object.assign(level.axis(name),{x,y,z,placement:'repaired-r11'});
 for(const r of level.routes)if(r.role==='primary')r.role='survey';
 level.source='R11 survey with an adapted bank and historical film landmarks';
 level.open='Route joins, coin placement and cliff homes are adaptations. Film does not number the gates.';
 const layout=connectJungle(ctx),race=core.race;
 // Both views resolve to the same registration. The wider walk may add
 // approaches, but a drift in gates, coins or exit must fail at assembly.
 if(JSON.stringify(layout)!==JSON.stringify(race))throw Error('Different Jungle course registration');
 cliffHomes(ctx);
 const chamber=undercroft(ctx);
 low.entry=low.axis('drain').id;low.terminal=low.axis('jungle').id;
 low.link('lower-exchange',1,'jungle','lower-exit','proposed');
 low.open='The lower walk leads up to the Jungle. A match finish remains open.';
 const stops=thoroughfare(ctx);
 publicApproaches(ctx);
 metropolitan(ctx);
 enduranceRoad(ctx);
 chaosSpiral(ctx);
 entryShelves(ctx);
 const pieces=Array.from(ctx.pieces.values()),extent=bounds(pieces.map(boxOf));
 const courses=Array.from(ctx.blocks.values(),b=>b.serialize()).sort((a,b)=>a.number-b.number);
 const model={ctx,courses,pieces,extent,race,chamber,stops,geometry:core.geometry,lineup:core.lineup};
 model.atlas=chart(model);
 terrains.set(core,model);return model;
}

export function connectedGround(ground){
 if(ground.ratWorld?.atlas)return ground;
 if(maps.has(ground))return maps.get(ground);
 const core=ground.ratWorld;
 if(!core?.geometry||core.lineup?.seats?.length!==100)throw Error('The map needs the Jungle cabinet');
 const model=extend(core),{extent,pieces}=model;
 const outer=ground.space;
 // Retire the six short crossing faces in the local view. The very same
 // bearings continue as part of the long road through all 99 districts.
 const plates=[...outer.plates.filter(p=>!core.ctx.pieces.has(p.id)),...pieces];
 const residentSupport=new Map(plates.map(p=>[p.id,p]));
 const terrainRevision=outer.terrainRevision+'/atlas-1';
 const space={...outer,plates,residentSupport,terrainRevision,
  minX:Math.min(outer.minX,extent.minX),width:Math.max(outer.width,extent.maxX),
  minZ:Math.min(outer.minZ,extent.minZ),maxZ:Math.max(outer.maxZ,extent.maxZ)};
 // The renderers cache the course object. Entering the expanded walk
 // must mount the additional ground even after a practice view.
 const map={...ground,sharedJungle:{...ground.sharedJungle},ratWorld:model,space,
  worldLayout:{...ground.worldLayout,signature:ground.worldLayout.signature+';'+terrainRevision}};
 maps.set(ground,map);return map;
}
