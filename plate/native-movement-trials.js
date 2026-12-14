import {compileMovement,MOVEMENT_COMPONENTS,PLATE_HZ} from './plate-movement.js';
import {recordedRunner,recordedRunnerSource} from './archived-runner.js';
import {poseKeys,stepNativeReplay} from './native-exact-replay.js';
import {nativeLayouts,readNativeGeometry} from './native-replay-geometry.js';
import {acceptedInput} from './native-movement-history.js';
import {inspectNativeReplay} from './native-replay-analysis.js';
import {replayDigest} from './replay-digest.js';

const digest=value=>replayDigest(JSON.stringify(value));
const copy=value=>JSON.parse(JSON.stringify(value));
const format='wf-native-movement-trials-1';
const named=s=>typeof s==='string' && Boolean(s.trim());
const variantFormat='max-movement-variant';
const variantId=id=>named(id) && (id.startsWith('file/') || /^variant-[a-z0-9-]+$/.test(id));

// Read the library's original file and revisioned PB-01 representations.
// Matching a preset's JSON does not grant its special World drive identity.
export function nativeVariant(value){
  const known=Object.keys(MOVEMENT_COMPONENTS).find(id=>value===MOVEMENT_COMPONENTS[id]);
  if(known)value=known;
  let source=value,revision=null,preset=null;
  if(value?.format!==undefined){
    if(value.format!==variantFormat || value.version!==1 || !variantId(value.id) || !named(value.name) ||
       !named(value.origin) || !Number.isSafeInteger(value.revision) || value.revision<1 ||
       !value.source || typeof value.source!=='object' || value.sourceDigest!==digest(value.source))
      throw Error('Invalid movement variant or changed source.');
    source=value.source;
    if(value.preset!==undefined){
      if(value.preset!=='gravy' || value.origin!=='gravy@'+value.sourceDigest || digest(MOVEMENT_COMPONENTS.gravy)!==value.sourceDigest)
        throw Error('Movement preset no longer matches the original source.');
      preset=value.preset;
    }
    revision={id:value.id,name:value.name,origin:value.origin,revision:value.revision};
  }else if(typeof value==='string'){
    if(!Object.hasOwn(MOVEMENT_COMPONENTS,value))throw Error('Unknown movement preset '+value+'.');
    preset=value;
    source=MOVEMENT_COMPONENTS[value];
  }
  if(!source || typeof source!=='object')throw Error('Choose a native movement component.');
  source=copy(source);
  if(new TextEncoder().encode(JSON.stringify(source)).length>65536)throw Error('Movement source exceeds 64 KB.');
  const plan=compileMovement(preset?MOVEMENT_COMPONENTS[preset]:source);
  const component={id:plan.id,name:revision?.name??plan.name,source,sourceDigest:digest(source),
    definition:digest(plan),preset,revision};
  return {component,plan};
}

function restoreVariant(trial){
  const {revision,preset,source,sourceDigest}=trial?.component??{};
  if(!source || typeof source!=='object' || !named(sourceDigest))
    throw Error('Missing retained movement component or source.');
  if(revision)return {format:variantFormat,version:1,...revision,source,sourceDigest,...(preset?{preset}:{})};
  return preset??source;
}
function append(path,pose,events){
  path.trajectory.push(pose);
  for(const kind of ['contact','landing'])if(events[kind])path.events.push({tick:pose[0],kind});
}
function confirmed(report,first,last){
  const interval=report.intervals.find(i=>i.first===first);
  if(!interval){
    const tick=first??report.first;
    const why=report.frame(tick).dependency??'Choose a verified interval seed.';
    throw Error('No supported native seed at tick '+tick+' · '+why);
  }
  last??=interval.last;
  if(!Number.isSafeInteger(last) || last<first || last>report.last)throw Error('Choose a retained interval end.');
  if(last>interval.last){
    const tick=interval.last+1;
    throw Error('Cannot cross tick '+tick+' · '+(report.frame(tick).dependency??'A different interval starts here.'));
  }
  return last;
}

export function nativeTrialReference(scene){
  const record=scene?.sharedPlate?.nativeRecording;
  if(!record)throw Error('No retained native recording.');
  return digest(record);
}

// A trial is an independent value. No game, recorder, library or live actor
// is required. All paths use one immutable sequence of actual admissions.
export function compareNativeVariants(scene,variants,range={}){
  return compare(scene,variants,range,false);
}
function compare(scene,variants,range,archive){
  const report=inspectNativeReplay(scene);
  const first=range.first??report.starts[0],last=confirmed(report,first,range.last);
  if(!Array.isArray(variants) || !variants.length || variants.length>8)throw Error('Choose one to eight native movement variants.');
  const programs=variants.map(value=>{
    if(!archive || value!=='runner')return nativeVariant(value);
    const source=recordedRunnerSource,plan=recordedRunner;
    return {plan,component:{id:plan.id,name:plan.name,source,sourceDigest:digest(source),
      definition:digest(plan),preset:'runner',revision:null}};
  });
  const record=scene.sharedPlate.nativeRecording;
  const rows=new Map(record.details.map(row=>[row[0],row]));
  const steps=new Map(record.exact.steps.map(step=>[step.tick,step]));
  const windows=new Map(),geometry=new Map();
  // An unreadable entry outside the verified interval cannot supply a window.
  for(const item of record.exact.collisions)if(typeof item?.digest==='string')windows.set(item.digest,item.data);
  const layouts=nativeLayouts(record.exact);
  const seed=structuredClone(steps.get(first).seed),actions=[];
  const original={kind:'historical',trajectory:[],events:[]};
  const trials=programs.map(({component})=>({kind:'counterfactual',component,trajectory:[],events:[]}));
  const bodies=programs.map(()=>structuredClone(seed));
  for(let tick=first;tick<=last;tick++){
    const frame=report.frame(tick),row=rows.get(tick),step=steps.get(tick);
    if(frame.status!=='agrees')throw Error('Unverified native step at tick '+tick+'.');
    const {basis,nookEngage,view,collision,worldTick}=step;
    actions.push({tick,...frame.admitted,frame:step.frame,worldTick,basis,nookEngage,view,collision,proof:step.proof,
      ...(step.component?{component:step.component}:{})});
    append(original,[...row.slice(0,9),frame.events.grounded],frame.events);
    if(!geometry.has(collision))geometry.set(collision,readNativeGeometry(windows.get(collision),report.identity.environment.mapId,layouts));
    for(const [i,{component,plan}] of programs.entries()){
      const body=bodies[i];
      try{
        if(!plan.worldDrive && plan.gears && body.motion?.gear>plan.gears.length)
          throw Error('The seed gear is unavailable in this movement variant.');
        const events=stepNativeReplay(step,row,body,geometry.get(collision),acceptedInput,plan,true);
        append(trials[i],[tick,...poseKeys.map(key=>body[key]),body.grounded],events);
      }catch(error){
        throw Error('Movement variant '+component.name+' stopped at tick '+tick+' · '+error.message);
      }
    }
  }
  return copy({format,reference:nativeTrialReference(scene),first,last,identity:report.identity,seed,
    columns:['tick',...poseKeys,'grounded'],actions,original,trials});
}

// Reopening is bound to the actual recording and saved programs. Recomputed
// evidence must match before the retained alternatives may be displayed.
export function readNativeTrials(scene,saved){
  const item=typeof saved==='string'?JSON.parse(saved):saved;
  if(item?.format!==format || item.reference!==nativeTrialReference(scene))throw Error('Movement trials require their original recording.');
  if(!Array.isArray(item.trials) || !item.trials.length || item.trials.length>8 ||
      !Array.isArray(item.actions) || item.actions.length>PLATE_HZ*30)throw Error('Invalid native trial length.');
  const checked=compare(scene,item.trials.map(restoreVariant),item,true);
  if(digest(checked)!==digest(item))throw Error('Retained movement trial differs from its replay.');
  return checked;
}
