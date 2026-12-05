import {validExtraJumps,collectMovePickup} from '../../plate/zero-jumps.js';
import {ZERO_MAPS} from '../../plate/zero-maps.js';
import {jungleStory} from '../../plate/shared-jungle.js';
import {advanceGravyGlobs,gravyGlobs,gravyTerrainRevision,CLUTCH_REPLAY_BIT,CLUTCH_REPLAY_REVISION} from '../../plate/gravy-run.js';
import {networkTariff} from '../../plate/network-tariff.js';
import {recordWorldObjective} from './creator-currency.mjs';
import {DIRECTIONAL_DASH_REVISION,GRAVY_PHYSICS_REVISION,PLATE_SCALE,PLATE_HZ,gravyReplayPlan,spawnPlateBody,stepPlateBody} from '../../plate/plate-movement.js';

const maps=new Map(ZERO_MAPS.map(map=>[map.id,map]));
const originalMaps=new Map(ZERO_MAPS.map(map=>[map.id,map.depthCourse?{...map,depthCourse:null}:map]));
const motionPlans=new Map();
for(let revision=1;revision<=GRAVY_PHYSICS_REVISION;revision++)motionPlans.set(revision,gravyReplayPlan(revision));
// This proof revision changes Safeside collision and keeps the existing movement program.
motionPlans.set(jungleStory.terrainRevision,gravyReplayPlan(DIRECTIONAL_DASH_REVISION));
// The four original move flags occupy the low four bits in globPlayer.abilities.
// Extra jumps have their own table. This bit certifies a replayed shield pickup.
const shieldBit=16;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const evidence=/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/;
const skillNames=['groundJump','groundDash','airJump','airDash'];
const u64max=(1n<<64n)-1n;
const fail=(status,code,error,extra={})=>({status,code,error,...extra});
const missing=()=>fail(401,'seat_expired','An active World seat is required.');
const amount=s=>typeof s==='string'&&/^[1-9]\d{0,19}$/.test(s)&&BigInt(s)<=u64max?BigInt(s):null;
const ownerOf=tx=>tx.sender.toHexString();
const nowOf=tx=>tx.timestamp.microsSinceUnixEpoch/1000n;
function json(raw,max) {if(typeof raw!=='string'||raw.length>max)return null;try{return JSON.parse(raw);}catch{return null;}}
export function meteringPolicy(tx){
  return networkTariff(json(tx.env.NETWORK_COST_POLICY,8192));
}
function live(tx,session){
  if(!uuid.test(session))return false;
  const admission=tx.db.worldAdmission.sessionKey.find(ownerOf(tx)+'/'+session.toLowerCase());
  if(!admission)return false;
  const row=tx.db.worldSeat.id.find(admission.serial.toString(16).padStart(16,'0'));
  return row&&Number(nowOf(tx))-JSON.parse(row.body).lastSeen<30000;
}
function account(db,owner){
  return db.globPlayer.owner.find(owner)??{owner,balance:0n,sets:0n,mined:0n,latest:'',abilities:0};
}
function saveAccount(db,row){
  if(db.globPlayer.owner.find(row.owner))db.globPlayer.owner.update(row);else db.globPlayer.insert(row);
}
function performanceOf(evidence){
  if(!evidence)return null;
  const startingAbilities=Object.fromEntries(skillNames.map((key,i)=>[key,Boolean(evidence.initialSkills&(1<<i))]));
  startingAbilities.extraJumps=evidence.initialSkills>>4;
  return {objective:evidence.objective,rulesVersion:evidence.rulesVersion,levelId:evidence.levelId,
    terrainRevision:evidence.terrainRevision,physicsRevision:evidence.physicsRevision,
    startTick:evidence.startTick.toString(),elapsedTicks:evidence.elapsedTicks.toString(),ticksPerSecond:evidence.ticksPerSecond,
    startingAbilities,startingMagnetShield:evidence.initialMagnet};
}
function receipt(db,row){
  const miningTransfer=row.minedUnits>0n?{id:'mining/'+row.id,unit:'gravy-globs',units:row.minedUnits.toString(),
    fundingRef:row.fundingRef,creditedOwner:row.owner}:null;
  return {performance:performanceOf(db.globTrialEvidence.completionId.find(row.id)),miningTransfer,
    completionId:row.id,runId:row.nonce,levelId:row.level,complete:true,found:row.count,total:row.count,
    steps:row.steps.toString(),proof:'server_replayed',humanProof:row.humanEvidence?'verified':'pending',
    startingAbilitiesCorroborated:row.skillsCorroborated,minedUnits:row.minedUnits.toString(),
    status:row.minedUnits?'mined':row.humanEvidence?'awaiting_reserve':'awaiting_human_proof'};
}
function parseSkills(value,revision){
  if(!value||typeof value!=='object' || !skillNames.every(k=>typeof value[k]==='boolean'))return null;
  const extended=Object.hasOwn(value,'extraJumps');
  if(Object.keys(value).length!==skillNames.length+Number(extended) ||
     (extended && (revision<3 || !validExtraJumps(value.extraJumps))))return null;
  const base=skillNames.reduce((mask,name,i)=>mask|(Number(value[name])<<i),0);
  return base|((value.extraJumps??0)<<4);
}
function near(actor,x,y,rx=18,ry=20,z=0){
  return Math.abs(actor.x-x*PLATE_SCALE)<=rx*PLATE_SCALE && Math.abs(actor.y-y*PLATE_SCALE)<=ry*PLATE_SCALE &&
    Math.abs((actor.z??0)-z*PLATE_SCALE)<=20*PLATE_SCALE;
}
function hitHazard(map,actor,mapTick){
  if(actor.y>650*PLATE_SCALE)return true;
  if(!map.sweeper)return false;
  const h=map.sweeper,period=Math.max(2,h.periodTicks||180),phase=mapTick%period;
  const t=2*Math.min(phase,period-phase);
  return near(actor,...h.from.map((v,i)=>v+Math.trunc((h.to[i]-v)*t/period)),9,22);
}
export function beginRun(tx,session,nonce,level){
  if(!live(tx,session))return missing();
  if(!uuid.test(nonce)||!maps.has(level))return fail(400,'invalid_run','Unknown Subgame Zero level or run identifier.');
  const db=tx.db,owner=ownerOf(tx),existing=db.globCompletion.id.find(owner+'/'+nonce);
  if(existing)return existing.level===level?receipt(db,existing):fail(409,'run_conflict','Run belongs to another level.');
  const row=db.globRun.owner.find(owner);
  if(row?.nonce===nonce)return row.level===level?{runId:nonce,levelId:level,accepted:JSON.parse(row.state).steps}:fail(409,'run_conflict','Run belongs to another level.');
  const state={steps:0,clock:0,found:[],actor:null};
  const next={owner,nonce,level,began:nowOf(tx),state:JSON.stringify(state)};
  if(row)db.globRun.owner.update(next);else db.globRun.insert(next);
  return {runId:nonce,levelId:level,accepted:0};
}
export function submitRun(tx,session,nonce,text){
  if(!live(tx,session))return missing();
  if(!uuid.test(nonce))return fail(400,'invalid_run','Invalid run identifier.');
  const db=tx.db,owner=ownerOf(tx),id=owner+'/'+nonce;
  const finished=db.globCompletion.id.find(id);if(finished)return receipt(db,finished);
  const row=db.globRun.owner.find(owner);
  if(!row||row.nonce!==nonce)return fail(409,'run_superseded','This run has ended or another level was entered.');
  const msg=json(text,16384),state=JSON.parse(row.state);
  if(!msg||!Number.isSafeInteger(msg.offset)||msg.offset<0||!Array.isArray(msg.runs)||!msg.runs.length||
     msg.runs.length>256||!Number.isSafeInteger(msg.startTick)||msg.startTick<0||parseSkills(msg.abilities,msg.physicsRevision??1)===null){
    return fail(400,'invalid_proof','Invalid replay input.');
  }
  const revision=msg.physicsRevision??1,plan=motionPlans.get(revision);
  if(!plan)return fail(400,'invalid_proof','Unknown movement revision.');
  if(revision>=4 ? typeof msg.magnetShield!=='boolean' : msg.magnetShield!==undefined)
    return fail(400,'invalid_proof','Invalid starting shield.');
  const initialMagnet=msg.magnetShield===true;
  if(state.actor && revision!==(state.physicsRevision??1))return fail(409,'proof_conflict','The replay movement revision changed.');
  if(msg.offset!==state.steps){
    if(msg.offset===state.lastOffset&&text===state.lastPacket)return {runId:nonce,accepted:state.steps,found:state.found.length};
    return fail(409,'proof_sequence','Replay offset mismatch.',{expected:state.steps});
  }
  let steps=0,clock=state.clock;
  const maxMask=revision===1?15:revision<CLUTCH_REPLAY_REVISION?255:511;
  for(const group of msg.runs){
    if(!Array.isArray(group)||group.length!==3)return fail(400,'invalid_proof','Invalid movement group.');
    const [mask,delta,count]=group;
    if(!Number.isSafeInteger(mask)||mask<0||mask>maxMask||!Number.isSafeInteger(delta)||delta<1||
       !Number.isSafeInteger(count)||count<1||count>960||!Number.isSafeInteger(clock+count*delta))return fail(400,'invalid_proof','Invalid movement group.');
    steps+=count;clock+=count*delta;
  }
  if(steps>960||!Number.isSafeInteger(msg.startTick+state.steps+steps))return fail(400,'proof_size','Replay packet is too large.');
  const due=row.began+BigInt(Math.ceil(clock*1000/PLATE_HZ)),now=nowOf(tx);
  if(now<due)return fail(425,'proof_clock','Replay is ahead of the server clock.',{retryAfterMs:Number(due-now)});
  // Older Safeside tapes replay against their original central strip or
  // canopy. Only the shared-jungle revision includes Jungle Cliffside.
  const current=row.level===jungleStory.id && revision>=jungleStory.terrainRevision
    ? jungleStory : maps.get(row.level);
  const map=revision<gravyTerrainRevision(current)?originalMaps.get(row.level):current,globs=gravyGlobs(map);
  if(!globs.length)return fail(409,'level_unavailable','No authored collection set is available for this level.');
  if(!state.actor){
    state.physicsRevision=revision;
    state.initialMagnet=initialMagnet;state.magnetShield=initialMagnet;
    state.actor=spawnPlateBody(...map.spawn,map);
    state.startTick=msg.startTick;state.initialSkills=parseSkills(msg.abilities,revision);state.skills={...msg.abilities};
  }else if(msg.startTick!==state.startTick||parseSkills(msg.abilities,revision)!==state.initialSkills||
            initialMagnet!==(state.initialMagnet??false)){
    return fail(409,'proof_conflict','The replay starting state changed.');
  }
  const maxX=Math.max(1,...map.platforms.map(([x,,w])=>x+w),map.exit?.[0]??0)*PLATE_SCALE;
  let remaining=state.remaining??globs.filter(g=>!state.found.includes(g.id));
  for(const [mask,delta,count] of msg.runs){
    const input={left:!!(mask&1),right:!!(mask&2),jump:!!(mask&4),dash:!!(mask&8),shoot:!!(mask&16),switchMode:!!(mask&32),
      forward:!!(mask&64),backward:!!(mask&128),clutch:!!(mask&CLUTCH_REPLAY_BIT)};
    for(let i=0;i<count;i++){
      state.clock+=delta;
      stepPlateBody(state.actor,input,plan,map,maxX,state.skills,null,state.startTick+state.steps,state.clock);
      state.steps++;
      if(hitHazard(map,state.actor,state.clock))return fail(409,'run_reset','The recorded body left this level or hit its sweeper.');
      if(map.pickup && (!map.pickup.tier || revision>=3) && near(state.actor,...map.pickup.position))collectMovePickup(state.skills,map.pickup);
      remaining=advanceGravyGlobs(remaining,state.actor.x/PLATE_SCALE,state.actor.y/PLATE_SCALE,
        (state.actor.z??0)/PLATE_SCALE,state.magnetShield===true);
      if(revision>=4 && map.magnetShield && near(state.actor,...map.magnetShield))state.magnetShield=true;
      if(!remaining.length){
        const p=account(db,owner),newSkills=parseSkills(state.skills,revision);
        const initialExtra=state.initialSkills>>4,earnedExtra=newSkills>>4;
        const jumps=(initialExtra || earnedExtra)?db.globJumpUnlock.owner.find(owner):null;
        const known=(p.abilities&15)|((jumps?.pickups??0)<<4);
        const corroborated=(known&state.initialSkills)===state.initialSkills &&
          (!initialMagnet || (p.abilities&shieldBit)!==0);
        const completion=db.globCompletion.insert({id,owner,nonce,level:row.level,at:now,count:globs.length,
          steps:BigInt(state.steps),initialSkills:(state.initialSkills&15)|(initialMagnet?shieldBit:0),skillsCorroborated:corroborated,
          humanEvidence:'',fundingRef:'',minedUnits:0n,pendingOwner:''});
        db.globTrialEvidence.insert({completionId:id,objective:'subgame-zero.all-globs',rulesVersion:1,levelId:row.level,
          terrainRevision:gravyTerrainRevision(map),physicsRevision:revision,startTick:BigInt(state.startTick),
          elapsedTicks:BigInt(state.clock),ticksPerSecond:PLATE_HZ,initialSkills:state.initialSkills,initialMagnet});
        if(corroborated){
          p.abilities|=(newSkills&15)|(state.magnetShield?shieldBit:0);
          if(earnedExtra && (earnedExtra&(jumps?.pickups??0))!==earnedExtra){
            const entry={owner,pickups:(jumps?.pickups??0)|earnedExtra};
            if(jumps)db.globJumpUnlock.owner.update(entry);else db.globJumpUnlock.insert(entry);
          }
        }
        p.sets++;p.latest=id;saveAccount(db,p);db.globRun.owner.delete(owner);
        return receipt(db,completion);
      }
      if(map.exit&&near(state.actor,...map.exit,32,60)){
        return fail(409,'run_reset','The recorded body left the level before collecting every Glob.');
      }
    }
  }
  const left=new Set(remaining.map(g=>g.id));
  state.found=globs.filter(g=>!left.has(g.id)).map(g=>g.id);
  if(revision>=4)state.remaining=remaining;
  state.lastOffset=msg.offset;state.lastPacket=text;
  db.globRun.owner.update({...row,state:JSON.stringify(state)});
  return {runId:nonce,accepted:state.steps,found:state.found.length,total:globs.length};
}

export function globEconomy(tx,session){
  if(!live(tx,session))return missing();
  const db=tx.db,p=account(db,ownerOf(tx));
  const latest=p.latest&&db.globCompletion.id.find(p.latest);
  const pending=[];
  for(const row of db.globCompletion.pendingOwner.filter(p.owner)){
    pending.push(receipt(db,row));if(pending.length===24)break;
  }
  const reserve=(db.globReserve.key.find(1)?.remaining??0n).toString();
  return {balance:p.balance.toString(),completedSets:p.sets.toString(),minedSets:p.mined.toString(),pending,
    unminedPrintedUnits:reserve,unminedFundedUnits:reserve,
    latest:latest?receipt(db,latest):null,tariff:meteringPolicy(tx)};
}

function authorized(tx,key){
  const authority=tx.env[key];
  return typeof authority==='string'&&authority.toLowerCase()===ownerOf(tx).toLowerCase();
}
const denied=()=>fail(403,'issuer_required','This operation requires the configured independent issuer.');

// Legacy funding callers may still send allocation fields. A server donation
// records cash only and cannot alter any player's balance or mining reserve.
export function recordGlobFunding(tx,text){
  if(!authorized(tx,'GLOB_FUNDING_ISSUER'))return denied();
  const record=json(text,2048);
  if(!record||typeof record.reference!=='string'||!evidence.test(record.reference)||
     typeof record.currency!=='string'||!/^[A-Z]{3}$/.test(record.currency))return fail(400,'invalid_funding','Invalid settled-cash reference.');
  const cashMinor=amount(record.cashMinor),db=tx.db;
  if(!cashMinor)return fail(400,'invalid_funding','A positive settled donation is required.');
  const prior=db.serverDonation.reference.find(record.reference)??db.globFunding.reference.find(record.reference);
  if(prior&&(prior.currency!==record.currency||prior.cashMinor!==cashMinor))return fail(409,'funding_conflict','This donation reference already exists.');
  if(!prior)db.serverDonation.insert({reference:record.reference,currency:record.currency,cashMinor,issuer:ownerOf(tx)});
  return {reference:record.reference,donation:true};
}

export function printGravyGlobs(tx,text){
  if(!authorized(tx,'GLOB_PRINT_ISSUER'))return denied();
  const record=json(text,2048);
  const funded=amount(record?.units),unitsPerSet=amount(record?.unitsPerSet);
  if(!record||typeof record.reference!=='string'||!evidence.test(record.reference)||!funded||!unitsPerSet||unitsPerSet>funded)
    return fail(400,'invalid_print','Provide a print reference, whole reserve units and reward per set.');
  const db=tx.db,reference='print/'+record.reference,prior=db.globFunding.reference.find(reference);
  if(prior)return prior.issuer===ownerOf(tx)&&prior.funded===funded&&prior.unitsPerSet===unitsPerSet?
    {ok:true,reference,unmined:String(prior.remaining)}:fail(409,'print_conflict','This print reference has different terms.');
  const reserve=db.globReserve.key.find(1);
  const remaining=(reserve?.remaining??0n)+funded;
  if(remaining>u64max)return fail(409,'reserve_capacity','Funded reserve exceeds the supported integer range.');
  db.globFunding.insert({reference,issuer:ownerOf(tx),currency:'',cashMinor:0n,funded,
    remaining:funded,unitsPerSet,opened:nowOf(tx),available:true});
  if(reserve)db.globReserve.key.update({key:1,remaining});else db.globReserve.insert({key:1,remaining});
  return {ok:true,reference,unmined:funded.toString()};
}

function firstEligibleLot(db){
  let first=null;
  for(const lot of db.globFunding.available.filter(true)){
    if(!first||lot.opened<first.opened||(lot.opened===first.opened&&lot.reference<first.reference))first=lot;
  }
  return first;
}
function award(db,row,lot){
  if(row.minedUnits||!row.humanEvidence)return receipt(db,row);
  const next={...row,pendingOwner:row.owner};
  if(lot&&lot.remaining>=lot.unitsPerSet){
    const p=account(db,row.owner),reserve=db.globReserve.key.find(1);
    if(!reserve||reserve.remaining<lot.unitsPerSet||p.balance+lot.unitsPerSet>u64max)return fail(409,'reserve_conflict','Funded reserve or player balance cannot support this allocation.');
    next.fundingRef=lot.reference;next.minedUnits=lot.unitsPerSet;next.pendingOwner='';
    const remaining=lot.remaining-lot.unitsPerSet;
    db.globFunding.reference.update({...lot,remaining,available:remaining>=lot.unitsPerSet});
    db.globReserve.key.update({...reserve,remaining:reserve.remaining-lot.unitsPerSet});
    p.balance+=lot.unitsPerSet;p.mined++;saveAccount(db,p);
  }
  db.globCompletion.id.update(next);
  return receipt(db,next);
}
export function collectGlobSet(tx,session,id){
  if(!live(tx,session))return missing();
  if(typeof id!=='string'||id.length>128)return fail(400,'invalid_completion','Invalid completion identifier.');
  const db=tx.db,row=db.globCompletion.id.find(id);
  if(!row||row.owner!==ownerOf(tx))return fail(404,'completion_missing','No matching complete set exists for this player.');
  return row.minedUnits||!row.humanEvidence?receipt(db,row):award(db,row,firstEligibleLot(db));
}

// A deterministic replay proves the route and contact set. The trusted
// independent attestation must cover genuine human play and starting inventory
// for this particular completion. A player identity alone cannot certify either.
export function attestGlobPlay(tx,text){
  if(!authorized(tx,'GLOB_PLAY_VERIFIER'))return denied();
  const proof=json(text,2048);
  if(!proof||typeof proof.completionId!=='string'||proof.completionId.length>128||
     typeof proof.evidence!=='string'||!evidence.test(proof.evidence)||
     (proof.fundingRef!=null&&(typeof proof.fundingRef!=='string'||!evidence.test(proof.fundingRef))))return fail(400,'invalid_attestation','Invalid verified-play reference.');
  const db=tx.db,row=db.globCompletion.id.find(proof.completionId);
  if(!row)return fail(404,'completion_missing','No server-replayed complete set exists.');
  const prior=db.globHumanProof.evidence.find(proof.evidence);
  if((prior&&prior.completion!==row.id)||(row.humanEvidence&&row.humanEvidence!==proof.evidence)){
    return fail(409,'evidence_conflict','This proof or completion already has another attestation.');
  }
  if(row.minedUnits){
    if(proof.fundingRef&&row.fundingRef!==proof.fundingRef)return fail(409,'already_mined','This set already drew from another funded allocation.');
    return receipt(db,row);
  }
  const lot=proof.fundingRef?db.globFunding.reference.find(proof.fundingRef):firstEligibleLot(db);
  if(proof.fundingRef&&!lot)return fail(404,'funding_missing','The specified reserve allocation does not exist.');
  const next={...row,humanEvidence:proof.evidence};
  const result=award(db,next,lot);
  if(!result.error&&!prior){
    db.globHumanProof.insert({evidence:proof.evidence,completion:row.id,issuer:ownerOf(tx)});
    for(const objective of ['subgame-zero.all-globs','subgame-zero.level:'+row.level]){
      const recorded=recordWorldObjective(db,row.owner,objective,row.id,1);
      if(!recorded.ok)throw Error(recorded.error);
    }
  }
  return result;
}
