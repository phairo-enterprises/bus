// Safe Side Jungle is mounted on the active World, in its native coordinates.
// The original terrain arrays remain registered for the scheduled race.
import {survey} from '../recovered-blocks.js';
import {practiceSurvey,mountPractice} from './adaptation.js';
import {sharedJungleGround} from '../shared-jungle-ground.js';
import {registerSurvey} from '../survey-stage.js';
import {occupiesStartingBlock} from '../jungle-lineup.js';
import {residentExterior} from './july-housing.js';
import {Block,bounds,boxOf} from './block.js';
import {openingId,openingGrid} from './stage.js';
import {connectJungle} from './safe-side.js';
import {undercroft} from './undercroft.js';
import {cliffHomes} from './cliff.js';

const worlds=new WeakMap();
let terrain;
export function jungleModel(original,geometry,lineup,extend,passage){
 const ctx={blocks:new Map(),pieces:new Map(),sites:new Map()};
 const jungle=new Block(1,ctx,'moss','leaf'),lower=new Block(99,ctx,'stone','sun');
 const [x,y]=original.spawn,z=original.space.spawnZ;
 jungle.site('stage',{x,y,z},'s9-tee-01-005','start');
 const race=passage?passage(jungle,geometry,lineup,original):connectJungle(ctx);
 if(extend)extend(jungle,race);
 if(!passage)cliffHomes(ctx);
 const chamber=undercroft(ctx,!!passage);
 if(passage)chamber.push(...geometry.depth);
 // The 87 crossing shares the upper lip of the recovery road. Its incline
 // materially changes a westbound landing. Keep the actual junction and the
 // two overlooks. Do not turn this connection into a separate playable event.
 const street=new Block(87,ctx,'steel','sand');
 street.borrow('via-99',99,'apron','junction');
 street.path('apron-crossing',[
  ['south-apron',11320,-430,27800,812,812,'sand',82],'via-99',
  ['bank-39b-knee',14313,-70,23473,384,384,'steel',82],
  ['pier-exit',15100,-430,24260,556,556,'oak',82]
 ],{role:'crossing',width:i=>[[0],[536,628],[628,253],[253,367]][i]});
 const pieces=Array.from(ctx.pieces.values()),extent=bounds(pieces.map(boxOf));
 for(const b of [jungle,lower,street])b.extent=bounds(b.plates.map(boxOf));
 const model={ctx,geometry,race,lineup,pieces,extent,chamber,courses:[jungle,lower,street]};
 if(passage){
  model.passage=passage;
  jungle.extent=bounds(geometry.parts.map(p=>p.box));
 }
 // The native course's own plate array identifies its registered drawing.
 registerSurvey(geometry.space.plates,geometry.draw??((T,group,own)=>mountPractice(T,group,own,geometry)),{survey,terrain:geometry});
 return model;
}
function check(original,{lineup,race}){
 if(original.surveyRevision!==11||lineup.seats.length!==100||original.checkpoints.length!==3||
    original.coins.length!==27||race.checkpoints.length!==3)throw Error('Unknown Jungle survey');
 for(const [i,g] of original.checkpoints.entries()){
  const n=race.checkpoints[i];
  if(g.x!==n.x||g.z!==n.z||g.requiredCoins!==n.requiredCoins||
    original.coins.slice(i*9,i*9+9).reduce((a,p)=>a+p.value,0)!==
    race.coins.filter(p=>p.area===i+1).reduce((a,p)=>a+p.value,0))
   throw Error('Unknown Jungle registration '+(i+1));
 }
 if(original.exit[0]!==race.exit[0]||original.exit[2]!==race.exit[2]||race.exit[2]<=race.checkpoints.at(-1).z)
  throw Error('Unknown finish bearing');
}
export function practiceGround(hub){
 if(worlds.has(hub))return worlds.get(hub);
 const original=hub.sharedJungle;
 if(!hub.worldFoundation||!hub.jungleGround||!original||hub.ratWorld)
  throw Error('Safe Side Jungle requires local play');
 if(!terrain){
  const geometry=practiceSurvey();
  terrain=jungleModel(original,geometry,openingGrid(survey,geometry));
 }
 const world=mountJungleWorld(hub,terrain,openingId);
 worlds.set(hub,world);
 return world;
}
export function mountJungleWorld(hub,model,registration){
 const original=hub.sharedJungle;
 check(original,model);
 const {chamber,race,geometry,lineup,pieces,extent}=model;
 const course={...original,...race,space:{...geometry.space,spawnZ:original.space.spawnZ},
  lineup,raceRecordId:registration,areaName:'Safe Side Jungle',geometrySource:geometry.registration??'R11 with Safe Side Jungle adaptation'};
 if(model.passage){
  const at=model.courses[0].axis('stage');
  course.spawn=[at.x,at.y];course.space.spawnZ=at.z;
  course.platforms=geometry.space.plates.map(p=>[p.minX,p.floor,p.maxX-p.minX]);
 }
 const joined=sharedJungleGround(hub,course),s=joined.space;
 const fluid=hub.space.gravityFluid,shaft=fluid?.chamber;
 const gravityFluid={...fluid,chamber:{...(shaft??chamber[0]),extensions:[...(shaft?.extensions??[]),...chamber]}};
 const branches=course.depthCourse.plates.filter(p=>p.id.startsWith('jungle-tree-')&&
  !s.plates.some(v=>v.id===p.id)).map(p=>({...p,thickness:14}));
 const origin=s.plates.find(p=>p.id==='s9-basin-03-001');
 const plates=[origin,...s.plates.filter(p=>p!==origin),...pieces,...branches];
 const space={...s,plates,gravityFluid,minX:Math.min(s.minX,extent.minX),width:Math.max(s.width,extent.maxX),
  minZ:Math.min(s.minZ,extent.minZ),maxZ:Math.max(s.maxZ,extent.maxZ),terrainRevision:registration,
  residentSupport:new Map(plates.map(p=>[p.id,p]))};
 for(const [i,p]of lineup.seats.entries()){
  if(p.number!==i+1||!occupiesStartingBlock(space,p,{...p,grounded:true}))
   throw Error('Unsupported practice seat '+(i+1));
 }
 if(model.passage){
  residentExterior(space,hub.space);
  space.populationSites=hub.space.populationSites??hub.space.plates;
 }
 const world={...joined,ratWorld:model,space,
  worldLayout:{...hub.worldLayout,signature:hub.worldLayout.signature+';'+registration}};
 return world;
}
