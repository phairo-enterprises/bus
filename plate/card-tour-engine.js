import rules from '../local-world/cards/rules/tour.mjs';
import opening from '../local-world/cards/rules/tour-opening.json' with {type:'json'};
import firstReplay from '../local-world/cards/nested/original-28.json' with {type:'json'};
import laterReplay from '../local-world/cards/nested/original-32.json' with {type:'json'};
import courtyard from '../local-world/cards/nested/tour-courtyard.json' with {type:'json'};
import {canonicalJson} from '../local-world/cards/referee/state/canonical-json.js';
import {createArcadeWalk} from '../local-world/cards/nested/public/arcade-fixed.mjs';
import {SMB_REFERENCE_PLATFORMER_PROFILE as profile} from '../local-world/cards/nested/public/platformer-reference-profile.mjs';
import {createPlatformerState,stepPlatformer,replayPlatformer,serializePlatformerState,validatePlatformerState,NEUTRAL_PLATFORMER_INPUT} from '../local-world/cards/nested/public/platformer-simulation.mjs';

const starts={
  a:[[-5250,3000],[-5250,-6200],[-6000,-6200]],b:[[3500,3000],[3500,-4850]]
};
const toCards=[[5250,-4850],[5250,-6200],[6500,-6200]];
const toPlatformer=[[5250,-6200],[5250,0],[3500,0],[3500,-4850]];
const seats=['a','b'],schema='original-card-courtyard-tour.v1';
const tourRules=Object.freeze({...rules,bundleHash:opening.initial.ruleset.bundleHash});
const numeric=['tick','x','z','yaw','pitch'];
const validSource=id=>['fresh','original-28','continued-32'].includes(id);
const originalCardHashes={1:'sha256:d66f6960e7e780a16dfcee5bdb51c9d769124f0a00ad8ebc35c00cc96fa389ce',
  3:'sha256:7b637e1ffd3343a73271e554cceddea3917f1d80bd49943b20de3d2201baa695'};
async function digest(text){
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
  return 'sha256:'+Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');
}
function actor(state,seat){
  return {protocolId:state.protocolId,protocolVersion:state.protocolVersion,matchId:state.matchId,
    rulesetId:state.ruleset.id,rulesetVersion:state.ruleset.version,seatId:seat,accountId:'fixture-account-'+seat,
    characterId:'fixture-character-'+seat,operatorId:'fixture-local-operator',executionHostId:'fixture-local-host'};
}
// Apply exactly the action offered by the original 0.21 rules to the demo's
// private copy. The demo has no card-table lease, player credentials or network.
async function apply(state,action){
  const handler=tourRules.actions[action.type];
  const result=handler(state,action,{refereeProfile:'current-local-referee',ruleset:tourRules});
  const next={...result.state,revision:state.revision+1,logicalTime:action.logicalTime,
    previousStateHash:await digest(canonicalJson(state)),lastActionId:action.actionId};
  rules.assertInvariants(next);return next;
}
function initialEntity(seat){
  return {id:seat==='a'?'arcade-card-demo-a':'arcade-roaming-demo-b',seat,game:seat==='a'?'backup-strats':'platformer',
    status:'moving',cabinetId:null,route:structuredClone(starts[seat]),accepted:0,visits:0,error:null,walk:createArcadeWalk()};
}
function loadEntity(value,seat){
  if(value.seat!==seat || value.id!==initialIds[seat] || !['backup-strats','platformer'].includes(value.game) ||
      !['moving','playing','waiting','stopped'].includes(value.status) || !Number.isSafeInteger(value.accepted) ||
      value.accepted<0 || !Array.isArray(value.route)||value.route.length>4)throw Error('Invalid tour participant.');
  const route=value.route.map(pair=>{
    if(!Array.isArray(pair)||pair.length!==2)throw Error('Invalid tour route.');
    return pair.map(v=>{const n=Number(v);if(!Number.isSafeInteger(n)||Math.abs(n)>10000)throw Error('Invalid tour coordinate.');return n;});
  });
  const walk=createArcadeWalk({...value.walk,...Object.fromEntries(numeric.map(k=>[k,BigInt(value.walk[k])]))});
  return {...structuredClone(value),route,walk};
}
const initialIds={a:'arcade-card-demo-a',b:'arcade-roaming-demo-b'};
function copyEntity(entity,complete){
  const {walk,route,...fields}=entity,state=walk.snapshot();
  const pose=Object.fromEntries(numeric.map(k=>[k,String(state[k])]));
  return complete?{...fields,route:route.map(pair=>pair.map(String)),walk:{mode:state.mode,cabinetId:state.cabinetId,...pose}}:
    {id:entity.id,seat:entity.seat,game:entity.game,status:entity.status,cabinetId:entity.cabinetId,pose};
}

export async function createArcadeTourSimulation(source='fresh',saved=null){
  if(!validSource(source))throw Error('Unknown original tour save.');
  let card=structuredClone(opening.initial),platform=createPlatformerState(profile);
  let entities=seats.map(initialEntity),elapsed=0;
  if(saved){
    if(saved.schema!==schema || saved.source!==source || !Array.isArray(saved.entities)||saved.entities.length!==2 ||
       !Number.isSafeInteger(saved.elapsed)||saved.elapsed<0 || saved.card?.ruleset?.bundleHash!==opening.initial.ruleset.bundleHash ||
       saved.card.matchId!==opening.initial.matchId || !Number.isSafeInteger(saved.card.revision) || saved.card.revision<0)throw Error('Invalid local tour save.');
    rules.assertInvariants(saved.card);card=structuredClone(saved.card);
    platform=validatePlatformerState(saved.platform,profile);entities=saved.entities.map((e,i)=>loadEntity(e,seats[i]));elapsed=saved.elapsed;
  }else if(source!=='fresh'){
    const outer=courtyard[source],capture=source==='original-28'?firstReplay:laterReplay;
    for(const {action} of opening.actions.slice(0,outer.logical))card=await apply(card,action);
    platform=replayPlatformer(profile,platform,capture.frames);
    if(await digest(canonicalJson(card))!==originalCardHashes[outer.logical] ||
        await digest(serializePlatformerState(platform,profile))!==capture.stateHash)throw Error('The paired original tour save did not match.');
    entities=outer.entities.map((e,i)=>loadEntity(e,seats[i]));
  }
  const menu=new Map();
  function moveTo(e,game){
    e.walk.exit();e.game=game;e.status='moving';e.cabinetId=null;e.accepted=0;
    e.route=structuredClone(game==='backup-strats'?toCards:toPlatformer);
  }
  function walk(e){
    const {x,z,nearCabinetId}=e.walk.snapshot();
    while(e.route.length){
      const [targetX,targetZ]=e.route[0],dx=targetX-Number(x),dz=targetZ-Number(z);
      if(Math.abs(dx)<=70 && Math.abs(dz)<=70){e.route.shift();continue;}
      e.walk.step(Math.abs(dx)>70?{strafe:BigInt(Math.sign(dx))}:{forward:BigInt(-Math.sign(dz))});return;
    }
    const target=e.game==='platformer'?'platformer-cabinet-bot':e.seat==='a'?'backup-strats-cabinet-west':'backup-strats-cabinet';
    if(nearCabinetId!==target || !e.walk.enter()){e.status='stopped';e.error='TOUR_CABINET_UNREACHABLE';return;}
    e.cabinetId=target;e.status='playing';
  }
  async function tick(e){
    if(e.status==='stopped')return;
    if(e.status==='moving'){walk(e);return;}
    if(e.game==='platformer'){
      // The original platformer operator first observes the committed frame,
      // then submits its controls. Give each operation one local 20 ms turn.
      if(elapsed%2===1)return;
      if(Number(platform.tick)>=65536){e.status='stopped';return;}
      const b={left:false,right:true,jump:BigInt(platform.tick)%64n<20n,run:true};
      platform=stepPlatformer(profile,platform,{a:NEUTRAL_PLATFORMER_INPUT,b});e.accepted++;
      if(e.accepted>=32)moveTo(e,'backup-strats');
      return;
    }
    const identity=actor(card,e.seat);
    if(!menu.has(e.seat))menu.set(e.seat,tourRules.choicesForState({state:card,actor:identity,binding:{seatId:e.seat}})[0]);
    const choice=menu.get(e.seat);
    if(!choice){e.status='waiting';return;}
    const recorded=opening.actions[card.revision]?.action;
    const actionId=recorded?.type===choice.type && recorded.seatId===e.seat && canonicalJson(recorded.payload)===canonicalJson(choice.payload)
      ? recorded.actionId : 'local-courtyard-tour-'+(card.revision+1);
    const action={...identity,type:choice.type,payload:choice.payload,actionId,expectedRevision:card.revision,logicalTime:card.logicalTime+1};
    card=await apply(card,action);menu.clear();e.status='playing';e.accepted++;
    if(e.seat==='b' && e.accepted>=8)moveTo(e,'platformer');
  }
  // A close or visibility change can happen while a card digest is pending.
  // Only expose the last fully settled turn of both games and both walkers.
  let checkpoint,display;
  function retain(){
    checkpoint={schema,source,elapsed,entities:entities.map(e=>copyEntity(e,true)),card,platform};
    display={status:entities.every(e=>e.status==='waiting'||e.status==='stopped')?'ended':'playing',
      entities:entities.map(e=>copyEntity(e,false)),cardRevision:card.revision,platformerTick:Number(platform.tick)};
  }
  retain();
  return {read:()=>structuredClone(display),async step(){
    await tick(entities[0]);await tick(entities[1]);elapsed++;retain();return structuredClone(display);
  },save:()=>structuredClone(checkpoint)};
}
