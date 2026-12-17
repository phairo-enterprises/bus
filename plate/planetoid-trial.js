import {court} from './arcade-court.js';
import {ground,digest} from './planetoid-ground.js';
import {captureNativeBodySeed} from './native-exact-replay.js';
import {replayDigest} from './replay-digest.js';
import {fluidAtCrossing} from './planetoid-joins.mjs';
import {plateContains,platesAtFixed,plateFloorAtFixed} from './tectonic-plates.js';
import {createPlateGame} from './plate-runtime.js';
import {sharedJungleWorld} from './shared-jungle-world.js';
import {PLATE_SCALE as S,BASIS_SCALE,GRAVY_PHYSICS_REVISION} from './plate-movement.js';

export function trialMap(world){
  const docs=world.links.map(link=>link.document).filter(Boolean);
  if(docs.length<2)throw Error('Build the first two connections to try the crossing.');
  const layout=ground(docs),[first,...extensions]=world.plan.fluids;
  for(const f of world.plan.fluids){
    if(f.maxX-f.minX!==f.maxZ-f.minZ||f.direction.join()!=='0,1,0')
      throw Error('This MAX trial supports square regions with fixed positive Y down.');
  }
  // The native chamber and its extensions resolve overlapping depths.
  // No per-tick fluid changes. No simulated or center-directed gravity.
  const gravityFluid={bottom:court.floor+16,chamber:{...first,extensions}};
  return {id:'studio-survey',name:'Studio survey',campaign:'Studio',worldLayout:layout,
    spawn:[-62,court.floor],platforms:[[-300,court.floor,600]],exit:null,next:null,
    space:{...layout.space,spawnZ:7,radius:court.radius,floor:court.floor,gravityFluid}};
}

// Drive the stock MAX body with a single held Right across the first join.
export function trialCrossing(world){
  const map=trialMap(world),regions=[],contacts=new Set();
  const [from,to]=world.plan.paths[0].map(i=>world.plan.junctions[i]);
  const seam=[to[0]*S,(court.floor-to[1])*S,to[2]*S];
  const axis=Math.abs(to[0]-from[0])>=Math.abs(to[2]-from[2])?0:2;
  const direction=Math.sign(to[axis]-from[axis]), coord=axis===0?'x':'z';
  const other=axis===0?'z':'x';
  const firstFace=map.space.plates.find(slab=>slab.workshop==='survey-0');
  if(!firstFace||!direction)throw Error('First survey exit unavailable.');
  const min=(axis===0?firstFace.minZ:firstFace.minX)*S,max=(axis===0?firstFace.maxZ:firstFace.maxX)*S;
  const pieceRevision=digest(world.links[0].document), terrainRevision=digest(world.links.map(l=>l.document));
  const fluids=world.plan.fluids.map((f,i)=>({...f,id:'survey-fluid-'+i,down:f.direction}));
  const membership=body=>fluids.filter(f=>plateContains(f,body.x/S,body.z/S)&&body.y/S<=f.bottom);
  let fluid=null,ambiguous=null,arrival=null;
  const game=createPlateGame(null,{maps:[map],sharedJungleGround:sharedJungleWorld,
    observeMovementMap:active=>active.id===map.id,
    cameraBasis:()=>({rightX:BASIS_SCALE,rightZ:0})});
  // Save one checkpoint at the first native boundary sample. The survey still
  // uses the legacy Y-only gravity chamber: region ownership below is geometry
  // metadata for later replay, not a claim that native movement has changed.
  game.onMovementSample((tick,body,_input,pre)=>{
    if(!pre||arrival)return;
    const field=fluidAtCrossing(fluid,membership(body));
    if(field.kind==='ambiguous')ambiguous??=field.candidateIds;
    else fluid=field.id;
    if((pre.coord-seam[axis])*direction>=0||(body[coord]-seam[axis])*direction<0||
      body[other]<min||body[other]>max)return;
    const nativeCheckpoint=captureNativeBodySeed(body);
    const movementDefinition=replayDigest(JSON.stringify(pre.plan));
    arrival={exitId:'survey-0:out',crossingTick:tick,pieceRevision,terrainRevision,
      movementRevision:GRAVY_PHYSICS_REVISION+':'+movementDefinition,
      stateClass:JSON.stringify([pre.plan.id,body.grounded,fluid,ambiguous]),
      seamOffset:[body.x-seam[0],body.y-seam[1],body.z-seam[2]],positionScale:S,
      speed:Math.hypot(body.vx,body.vy,body.vz)/S,heading:Math.atan2(body.vz,body.vx),
      nativeCheckpoint,resume:{frame:pre.frame+1,worldTick:pre.worldTick+1,basis:pre.basis},
      fluid:{mode:'legacy-chamber',surveyOwner:fluid,ambiguous}};
  },(body,plan,_map,_maxX,_skills,basis,frame,worldTick)=>{
    if(fluid===null&&!ambiguous){
      const field=fluidAtCrossing(null,membership(body));
      if(field.kind==='ambiguous')ambiguous=field.candidateIds;
      else fluid=field.id;
    }
    return {coord:body[coord],plan,basis:structuredClone(basis),frame,worldTick};
  });
  try{
    game.start({mapId:map.id,mode:'play'});
    if(game.getState().mapId!==map.id)throw Error('Survey unavailable.');
    let grounded=0,ticks=0;
    game.press('right');
    while(ticks<300&&game.getState().actor.x<58){
      game.step();
      ticks++;
      const body=game.getState().actor;
      const parts=world.plan.fluids.flatMap((f,i)=>plateContains(f,body.x,body.z)&&body.y<=f.bottom?[i]:[]);
      if(regions.at(-1)?.parts.join()!==parts.join())regions.push({ticks,parts});
      if(!body.grounded)continue;
      const [x,y,z]=[body.x,body.y,body.z].map(v=>Math.round(v*S));
      for(const slab of platesAtFixed(map,x,z,S)){
        if(plateFloorAtFixed(slab,x,z,S)===y){contacts.add(slab.workshop);grounded++;break;}
      }
    }
    const {x,y,z}=game.getState().actor;
    const passed=contacts.has('survey-0')&&contacts.has('survey-1')&&grounded===ticks&&
      regions.some(f=>f.parts.length===2)&&x>=58;
    return {passed,contacts:[...contacts],grounded,ticks,regions,end:[x,y,z],arrival};
  }finally{game.destroy();}
}
