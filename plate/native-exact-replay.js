import {PLATE_HZ,PLATE_SCALE,BASIS_SCALE,GRAVY_PHYSICS_REVISION,MOVEMENT_COMPONENTS,compileMovement,stepPlateBody,archivedWorldDrive,signedWorldDrive,continuousWorldDrive,CONTINUOUS_WORLD_DRIVE_REVISION} from './plate-movement.js';
import {sceneEnvironment} from './scene-environment.js';
import {priorEnvironments,usesWorldDriveProgram,usesSignedGround} from './world-drive-history.js';
import {replayDigest} from './replay-digest.js';
import {captureNativeWindow,nativeGeometry,nativeLayouts,readNativeGeometry,requireNativeWindow,unsupportedNativeDepth} from './native-replay-geometry.js';

const plan=compileMovement(MOVEMENT_COMPONENTS.gravy);
const abilities={groundJump:true,airJump:true,groundDash:true,airDash:true};
const planText=JSON.stringify(plan),abilityText=JSON.stringify(abilities);
const continuousText=JSON.stringify(continuousWorldDrive);
export function continuousReplayComponent(){return {id:continuousWorldDrive.id,revision:CONTINUOUS_WORLD_DRIVE_REVISION,definition:replayDigest(continuousText),abilities:structuredClone(abilities)};}
import {recordedRunner as runner,runnerScene} from './archived-runner.js';
const runnerText=JSON.stringify(runner),runnerDefinition=replayDigest(runnerText);
// An old World recording can cross the race phase in either direction.
// Its boolean Dash ability and definition must match before decoding.
export function runnerReplayComponent(dash){
  if(typeof dash==='boolean')return {id:runner.id,revision:GRAVY_PHYSICS_REVISION,definition:runnerDefinition,abilities:dash};
}
const identity={
  environment:sceneEnvironment('backup-strats'),
  component:{id:plan.id,revision:GRAVY_PHYSICS_REVISION,definition:replayDigest(planText),abilities},
  numeric:{hz:PLATE_HZ,positionScale:PLATE_SCALE,basisScale:BASIS_SCALE}
};
const priorWorlds=priorEnvironments(identity.environment);
export function nativeReplayIdentity(){return structuredClone(identity);}
export const poseKeys=Object.freeze(['x','y','z','vx','vy','vz','lookX','lookZ']);
const eyeKeys=['lookX','lookZ','facing','lookPitch','lookRoll','eyeManeuver','clutchForced'];
const rollingSeed=Symbol('rolling native seed');
const stopPrefix='Exact replay stopped at tick ';
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const integer=Number.isSafeInteger;
const time=n=>integer(n)&&n>=0;
// A surveyed uphill jump can carry one face into the next sweep. Inline
// windows store bounds first, while the admitted collider has these two
// fields first. Preserve the live body order in the existing step proof.
const surveyLip=face=>({from:{shape:face.shape,vertices:face.vertices,...face}});
function matchingFace(body,map){
  const lip=body.pendingLip,from=lip?.from;
  if(body.grounded!==false || map?.id!==identity.environment.mapId || !(map.surveyRevision>=8) ||
      from?.shape!=='triangle' || from.drifting || typeof from.owner!=='string' ||
      !from.owner.startsWith('s9-') || from.owner.length>100)return null;
  return map.space.roundSolids?.find(face=>face.shape==='triangle' && !face.drifting &&
    face.owner===from.owner && same(lip,surveyLip(face)));
}
// A normal pose passes directly. Where the next sweep depends on face
// identity, return the validated window object so the sweep can use it.
function replaySupport(body,map){
  if(!body || !poseKeys.every(key=>integer(body[key])) ||
      body.nookRide || body.nookCatch || body.voidTrail)return false;
  return body.pendingLip ? matchingFace(body,map) : true;
}

// A partial seed is missing evidence. Letting the simulator default one of
// these values could turn missing data into a misleading first difference.
function requireSeed(body){
  const boolean=value=>typeof value==='boolean';
  const check=(value,names,valid,prefix='')=>{
    for(const name of names){
      if(!value || !Object.hasOwn(value,name))throw Error('Missing authoritative seed field '+prefix+name+'.');
      if(!valid(value[name]))throw Error('Invalid authoritative seed field '+prefix+name+'.');
    }
  };
  check(body,[...poseKeys,'facing','coyote','rollRemainderX','rollRemainderZ','dashTicks'],integer);
  check(body,['grounded','clutchActive','clutchForced','airJumpSpent','airDashSpent'],boolean);
  check(body,['motion'],m=>m===null || (typeof m==='object' && !Array.isArray(m)));
  if(body.dashTicks)check(body,['dashX','dashZ'],integer);
  if(body.motion){
    check(body.motion,['speed','gainBlend','gear','retainedSpeed','retainedGear','retentionTicks',
      'dirX','dirZ','remainderX','remainderZ','scanLength','activeCode','retainUntil','nextAdmission','blendLength'],integer,'motion.');
    if(Object.hasOwn(body.motion,'gradeTarget'))check(body.motion,['gradeTarget'],n=>integer(n)&&n>=0,'motion.');
    check(body.motion,['samples','pending','followup'],Array.isArray,'motion.');
    check(body.motion,['startup','scanStartup','steering'],boolean,'motion.');
    check(body.motion,['sampleStick','activeStick'],stick=>stick===null ||
      [stick?.x,stick?.z,stick?.strength].every(integer),'motion.');
  }
}

// A pose change from a camera gesture is an admitted event. A relocation,
// velocity edit or gear change cannot silently become an input to replay.
export function applyView(body,view) {
  for(const key of eyeKeys){
    if(Object.hasOwn(view,key))body[key]=view[key];
    else delete body[key];
  }
}
function viewChange(previous,seed){
  const body=JSON.parse(previous),next=JSON.parse(seed);
  const view=Object.fromEntries(eyeKeys.filter(k=>Object.hasOwn(next,k)).map(k=>[k,next[k]]));
  applyView(body,view);
  return same(body,next)?view:null;
}

function incompatible(value){
  if(!same(value?.environment,identity.environment))
    return 'Missing courtyard environment '+(value?.environment?.mapId??'map')+' · '+(value?.environment?.revision??'revision')+'.';
  if(!same(value?.component,identity.component))
    return 'Missing native movement component '+(value?.component?.id??'identity')+' · revision '+(value?.component?.revision??'unknown')+
      ' · definition '+(value?.component?.definition??'unknown')+'.';
  if(!same(value?.numeric,identity.numeric))return 'Unsupported native timebase or fixed-point scale.';
}

// The proof covers the complete pre/post body (including pending blends and
// integer remainders), the accepted input row and the exact sweep identity.
function proof(step,row,before,after){
  const facts=[step.frame,step.worldTick,step.basis,step.nookEngage,step.collision,row,before,after];
  if(Object.hasOwn(step,'component'))facts.push(step.component);
  if(Object.hasOwn(step,'sourceScene'))facts.push(['scene',step.sourceScene]);
  return replayDigest(JSON.stringify(facts));
}
// Both paths enter the same native primitive with private data. The outcome
// is the runtime contact signal. A landing requires a transition to grounded.
export function stepNativeReplay(step,row,body,geometry,inputFromRow,component=plan,trial=false){
  if(!geometry)throw Error('Missing collision dependency '+(step.collision??'identity')+'.');
  if(Object.hasOwn(step,'sourceScene') && (!priorWorlds.length ||
      step.sourceScene!==identity.environment.revision && !priorWorlds.some(prior=>step.sourceScene===prior.revision)))
    throw Error('Unsupported native step environment.');
  let skills=abilities;
  if(Object.hasOwn(step,'component')){
    if(step.component?.id===continuousWorldDrive.id && step.component?.revision===CONTINUOUS_WORLD_DRIVE_REVISION){
      if(!same(continuousReplayComponent(),step.component) || geometry.map.id!==identity.environment.mapId)
        throw Error('Missing or changed continuous World component.');
      if(!trial)component=continuousWorldDrive;
    }else{
      const spec=runnerReplayComponent(step.component?.abilities);
      if(!spec || !same(spec,step.component) || !(geometry.map.surveyRevision>=8))
        throw Error('Missing or changed registered Runner component.');
      if(!trial)component=runner;
      if(component.id===runner.id)skills=spec.abilities;
    }
  }
  const support=replaySupport(body,geometry.map);
  if(!support)throw Error('Missing or unsupported authoritative seed.');
  if(!row)throw Error('Missing retained input.');
  if(!time(step.frame) || !time(step.worldTick) || typeof step.nookEngage!=='boolean')throw Error('Missing native admission clocks or clutch event.');
  const basis=step.basis;
  if(!basis || ![basis.rightX,basis.rightZ].every(n=>integer(n) && Math.abs(n)<=BASIS_SCALE) ||
      typeof basis.invertedPitch!=='boolean')throw Error('Missing input basis.');
  if(step.view)applyView(body,step.view);
  const before=JSON.stringify(body);
  const input=inputFromRow(row);
  input.nookEngage=step.nookEngage;
  requireNativeWindow(geometry,body,input,component,trial);
  const grounded=body.grounded,outcome={contact:false};
  // Only the retained collision window can supply a physical face.
  if(body.pendingLip)body.pendingLip={from:support};
  stepPlateBody(body,input,component,geometry.map,geometry.maxX,skills,basis,step.frame,step.worldTick,outcome);
  if(body.pendingLip?.from?.shape==='triangle')body.pendingLip=surveyLip(body.pendingLip.from);
  if(!replaySupport(body,geometry.map))throw Error('Unsupported rail, lip transfer or void transition.');
  const events={contact:outcome.contact,landing:!grounded && body.grounded};
  if(trial)return events;
  if(typeof step.proof!=='string' || !step.proof)throw Error('Missing authoritative proof.');
  const actual=proof(step,row,before,JSON.stringify(body));
  if(!poseKeys.every((key,i)=>body[key]===row[i+1]) || step.proof!==actual){
    // Keep a failed simulation outside the verified body path. A later seek
    // can repeat the dependency message but cannot present this pose as exact.
    const error=Error('Native simulation diverged from the authoritative state or accepted inputs.');
    error.divergence={tick:step.tick,pose:poseKeys.map(key=>body[key]),proof:actual,events};
    throw error;
  }
  return events;
}

export function validateNativeSteps(steps){
  if(!Array.isArray(steps))return;
  if(steps.length>PLATE_HZ*30)throw Error('Invalid native replay length.');
  let last=-1;
  for(const value of steps){
    if(!time(value?.tick) || value.tick<=last)throw Error('Invalid native replay tick.');
    last=value.tick;
  }
}

export function nativeExactReplay(saved,details,inputFromRow) {
  const steps=new Map(),collisions=new Map(),verified=new Map();
  const layouts=new Map(), encoder=new TextEncoder();
  let previous=null, lastGeometry=null, lastLayout=null;
  let geometryBytes=0,foreign=null;
  const budget=16*1024*1024;
  function prepare(actor,component,map,maxX,skills,basis,frame,worldTick){
    // The observer is read-only and cannot veto admission or alter movement.
    try{
      const clocks={frame,worldTick,basis:basis && {
        rightX:basis.rightX,rightZ:basis.rightZ,invertedPitch:Boolean(basis.invertedPitch)}};
      if(foreign && !foreign.compatible)return {...clocks,boundary:foreign.reason};
      if(map.id!==identity.environment.mapId)return {...clocks,boundary:'Unsupported native environment '+map.id+'.'};
      const program=JSON.stringify(component);
      if(program===continuousText && JSON.stringify(skills)===abilityText)
        clocks.component=continuousReplayComponent();
      else if(program===runnerText && typeof skills==='boolean' && map.worldFoundation===true &&
         map.sharedJungle?.id==='rat-001' && map.surveyRevision>=8)
        clocks.component=runnerReplayComponent(skills);
      else if(program!==planText || JSON.stringify(skills)!==abilityText)
        return {...clocks,boundary:'Unsupported movement component '+component.id+' or abilities.',
          component:{id:component.id,definition:replayDigest(program),abilities:structuredClone(skills)}};
      if(!replaySupport(actor,map) || !map.space?.plates || unsupportedNativeDepth(map,actor) || map.slopes?.length)
        return {...clocks,boundary:'Unsupported native interaction, rail, lip transfer or void history.'};
      const {layout,positions}=captureNativeWindow(map,maxX,actor,lastLayout);
      if(layout!==lastLayout?.raw){
        const size=encoder.encode(layout).length;
        if(size>65536)return {...clocks,boundary:'Native collision window exceeds the recording limit.'};
        lastLayout={digest:replayDigest(layout),data:JSON.parse(layout),size,raw:layout};
      }
      let bytes=lastLayout.size;
      if(positions.length){
        const data={layout:lastLayout.digest,positions},raw=JSON.stringify(data);
        if(raw.length+bytes>65536)return {...clocks,boundary:'Native collision window exceeds the recording limit.'};
        if(raw!==lastGeometry?.raw)lastGeometry={digest:replayDigest(raw),data,size:raw.length,raw,layout:lastLayout};
        bytes=raw.length+(layouts.has(data.layout)?0:lastLayout.size);
      }else lastGeometry=lastLayout;
      if(!collisions.has(lastGeometry.digest) && geometryBytes+bytes>budget)
        return {...clocks,boundary:'Native collision history exceeds the retention limit.'};
      return {...clocks,pre:JSON.stringify(actor),geometry:lastGeometry};
    }catch(error){return {boundary:'Native capture unavailable · '+error.message};}
  }
  function retain(step,geometry){
    if(geometry){
      let item=collisions.get(geometry.digest);
      if(!item){
        const size=geometry.size??new TextEncoder().encode(JSON.stringify(geometry.data)).length;
        const base=geometry.layout;
        if(base){
          let retained=layouts.get(base.digest);
          if(!retained){
            const bytes=base.size??encoder.encode(JSON.stringify(base.data)).length;
            const {digest,data,conflicts}=base;
            layouts.set(base.digest,retained={digest,data,conflicts,size:bytes,count:0});
            geometryBytes+=bytes;
          }
          retained.count++;
        }
        collisions.set(geometry.digest,item={digest:geometry.digest,data:geometry.data,conflicts:geometry.conflicts,size,count:0});
        geometryBytes+=size;
      }
      item.count++;
    }
    steps.set(step.tick,step);
  }
  function record(row,body,input,sample){
    const tick=row[0];
    const boundary=reason=>{
      previous=null;
      const {frame,worldTick,basis,component}=sample;
      retain({tick,boundary:reason,frame,worldTick,basis,nookEngage:Boolean(input.nookEngage),...(component?{component}:{})});
    };
    if(sample.boundary)return boundary(sample.boundary);
    let survey;
    if(body.pendingLip && sample.geometry){
      try{
        const layout=sample.geometry.layout??sample.geometry;
        survey=nativeGeometry(layout.data,identity.environment.mapId).map;
      }catch{return boundary('Unsupported recorded lip geometry.');}
    }
    if(!sample.geometry || !replaySupport(body,survey))return boundary('Unsupported rail, lip transfer or void transition.');
    const {pre,frame,worldTick,basis,geometry}=sample;
    const step={tick,frame,worldTick,basis,nookEngage:Boolean(input.nookEngage),collision:geometry.digest};
    if(sample.component)step.component=sample.component;
    // Retain the imported identity and proof bytes. During the overlap,
    // bind each fresh proof to the writing simulator, never the older key.
    if(foreign?.compatible)step.sourceScene=identity.environment.revision;
    if(!previous || previous.tick+1!==tick)step.seed=JSON.parse(pre);
    else if(previous.frame+1!==frame || previous.worldTick+1!==worldTick)return boundary('Native admission clock changed.');
    else if(previous.after!==pre){
      step.view=viewChange(previous.after,pre);
      if(!step.view)return boundary('External body change before movement.');
    }
    const after=JSON.stringify(body);
    step.proof=proof(step,row,pre,after);
    // Retain the rolling seed locally. Files only need one seed per interval.
    Object.defineProperty(step,rollingSeed,{value:pre});
    retain(step,geometry);
    previous={tick,frame,worldTick,after};
  }
  function geometryFor(step){
    const entry=collisions.get(step.collision);
    if(!entry)return null;
    if(entry.conflicts)throw Error('Ambiguous collision dependency '+entry.digest+'.');
    if(entry.data==null)return null;
    if(!entry.resolved){
      if(replayDigest(JSON.stringify(entry.data))!==entry.digest)throw Error('Changed collision dependency '+entry.digest+'.');
      entry.resolved=readNativeGeometry(entry.data,identity.environment.mapId,layouts);
    }
    return entry.resolved;
  }
  function inspect(tick){
    const target=steps.get(tick);
    if(!target)return null;
    if(verified.has(tick))return verified.get(tick);
    let start=tick;
    while(start>0 && !steps.get(start).seed && !steps.get(start).boundary && steps.has(start-1) && !verified.has(start-1))start--;
    for(let at=start;at<=tick;at++){
      const step=steps.get(at), prior=verified.get(at-1);
      try{
        if(foreign && !foreign.readable && at<=foreign.through)throw Error(foreign.reason);
        if(step.boundary)throw Error(step.boundary);
        if(!step.seed && prior?.dependency){verified.set(at,prior);continue;}
        if(!step.seed && !prior)throw Error('Missing seed or retention gap after tick '+(at-1)+'.');
        if(!step.seed && (step.frame!==steps.get(at-1).frame+1 || step.worldTick!==steps.get(at-1).worldTick+1))
          throw Error('Native admission clock gap.');
        if(step.seed)requireSeed(step.seed);
        const body=structuredClone(step.seed??prior.body);
        // Untagged steps belong to the imported identity. Resumed steps
        // carry the writer's scene in their proof, including mixed saves.
        const writer=step.sourceScene??foreign?.identity?.environment?.revision;
        const earlier=writer!==undefined && !usesWorldDriveProgram(identity.environment.revision,writer);
        const events=stepNativeReplay(step,details.get(at),body,geometryFor(step),inputFromRow,
          usesSignedGround(writer)?signedWorldDrive:earlier?archivedWorldDrive:plan);
        const componentId=Object.hasOwn(step,'component')?step.component.id:plan.id;
        verified.set(at,{body,events,componentId,start:step.seed?at:prior.start});
      }catch(error){
        // Expiration can carry a prior stop into the next retained step.
        // Keep the original tick without nesting one message per frame.
        const dependency=step.boundary===error.message && error.message.startsWith(stopPrefix)?
          error.message:stopPrefix+at+' · '+error.message;
        verified.set(at,{dependency,...(error.divergence?{divergence:error.divergence}:{})});
      }
    }
    return verified.get(tick);
  }
  function expire(cutoff){
    // Advance an imported interval to the new retention edge before deleting
    // its old prefix. A local run already has the next pre-step body in RAM.
    const next=steps.get(cutoff);
    if(foreign && cutoff>foreign.through)foreign=null;
    if((!foreign || foreign.compatible) && next && !next.seed && !next.boundary && steps.has(cutoff-1)){
      if(next[rollingSeed])next.seed=JSON.parse(next[rollingSeed]);
      else {
        const last=inspect(cutoff-1);
        if(last?.body)next.seed=structuredClone(last.body);
        else next.boundary=last?.dependency??'Retention gap.';
      }
      verified.clear();
    }
    for(const [tick,step] of steps){
      if(tick>=cutoff)break;
      const entry=collisions.get(step.collision);
      if(entry && !--entry.count){
        const base=layouts.get(entry.data?.layout);
        if(base && !--base.count){layouts.delete(base.digest);geometryBytes-=base.size;}
        collisions.delete(step.collision);geometryBytes-=entry.size;
      }
      steps.delete(tick);verified.delete(tick);
    }
    if(!steps.size){previous=lastGeometry=lastLayout=null;}
  }
  if(saved?.format==='wf-courtyard-movement-2'){
    const exact=saved.exact,problem=incompatible(exact?.identity);
    const available=new Map(),sources=nativeLayouts(structuredClone({layouts:exact?.layouts}));
    if(Array.isArray(exact?.collisions) && exact.collisions.length<=PLATE_HZ*30){
      for(const item of exact.collisions)if(typeof item?.digest==='string'){
        const prior=available.get(item.digest),data=structuredClone(item.data);
        if(prior)(prior.conflicts??=[]).push(data);
        else available.set(item.digest,{digest:item.digest,data,layout:sources.get(data?.layout)});
      }
    }
    if(Array.isArray(exact?.steps)){
      validateNativeSteps(exact.steps);
      for(const value of exact.steps){
        if(!details.has(value.tick))continue;
        const step=structuredClone(value);
        retain(step,available.get(step.collision));
      }
    }else for(const tick of details.keys())retain({tick,boundary:problem??'Missing native replay steps.'});
    if(problem && details.size){
      // A reload must not extend the old interval. Only explicitly matched
      // World builds can append tagged proofs. Other imports still stop
      // new capture at an explicit boundary until the interval expires.
      const compatible=priorWorlds.some(environment=>same(exact?.identity,{...identity,environment}));
      let through=-Infinity;
      for(const tick of details.keys()){
        const step=steps.get(tick);
        if(compatible && step?.sourceScene===identity.environment.revision)continue;
        if(step?.boundary!==problem || step.collision || step.proof || step.seed)through=tick;
      }
      // The separate R11 Runner archive remains read-only.
      const readable=compatible || same(exact?.identity,{...identity,environment:{...identity.environment,revision:runnerScene}});
      foreign={identity:structuredClone(exact?.identity),reason:problem,through,readable,compatible};
    }
  }
  function snapshot(){
    if(!steps.size)return {format:'wf-courtyard-movement-1'};
    const rows=table=>[...table.values()].flatMap(({digest,data,conflicts=[]})=>[data,...conflicts].map(value=>({digest,data:value})));
    return {format:'wf-courtyard-movement-2',exact:{identity:foreign?foreign.identity:identity,steps:[...steps.values()],
      collisions:rows(collisions),...(layouts.size?{layouts:rows(layouts)}:{})}};
  }
  // Synchronous automatic saves only need bytes. Keep every writable snapshot
  // detached and never pass the live tables through a caller's toJSON hook.
  function serializeScene(scene,timeline){
    const nativeRecording={...snapshot(),...timeline};
    const sharedPlate={...scene.sharedPlate,nativeRecording};
    const data={...scene,sharedPlate};
    for(const item of [data,sharedPlate,nativeRecording]){
      if(typeof item.toJSON==='function')throw Error('Invalid scene serializer.');
    }
    return JSON.stringify(data);
  }
  return {prepare,record,expire,save:()=>structuredClone(snapshot()),serializeScene,inspect,
    starts:()=>Array.from(steps.values()).filter(step=>step.seed && !step.boundary && inspect(step.tick)?.body).map(step=>step.tick)};
}
