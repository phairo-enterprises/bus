import {nativeVariant} from './native-movement-trials.js';
import {nativeReplayIdentity} from './native-exact-replay.js';
import {replayDigest} from './replay-digest.js';
import {recordTutorialMacro,tutorialMacroRules,validateTutorialMacro} from './tutorial-macro.js';

const prefix='max.movement-macro.v1/',format='max-movement-macro';
const digest=value=>replayDigest(JSON.stringify(value));
const {component,numeric,environment:world}=nativeReplayIdentity();
const gravy={...component,sourceDigest:nativeVariant('gravy').component.sourceDigest};
const environment={id:'gravy-practice',version:1,...numeric,definition:digest(tutorialMacroRules())};
const freshId=()=>crypto.randomUUID?.()??Array.from(crypto.getRandomValues(new Uint8Array(16)),
  byte=>byte.toString(16).padStart(2,'0')).join('');
const validId=id=>typeof id==='string' && /^(?:[a-f0-9]{32}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/.test(id);
function same(record,expected){
  const keys=Object.keys(expected);
  return record && typeof record==='object' && !Array.isArray(record) && Object.keys(record).length===keys.length &&
    keys.every(k=>Object.hasOwn(record,k) && (typeof expected[k]==='object'?same(record[k],expected[k]):record[k]===expected[k]));
}

export function macroName(name){
  if(typeof name!=='string'||!name.trim()||name.trim().length>80||/[\x00-\x1f]/.test(name.trim()))
    throw Error('Enter a macro name of 1–80 characters.');
  return name.trim();
}
function requireGravy(source){
  // A PB-01 preset reference can point at the unchanged built-in. An authored
  // file with the same id or even the same source is a different component.
  const {component:chosen}=nativeVariant(source);
  if(chosen.preset!=='gravy' || chosen.sourceDigest!==gravy.sourceDigest || chosen.definition!==gravy.definition)
    throw Error('Gravy Guy practice requires the built-in Gravy Guy component. Select Gravy Guy before continuing.');
}
// Flight keeps the existing macro identity, device book and workspace owner.
// Practice v1 stays bound to Gravy. A v2 file never selects its own runtime.
export const flightActions=Object.freeze({forward:'Forward',backward:'Backward',left:'Left',right:'Right',
  jump:'Rise',dive:'Dive',wait:'Wait'});
export const flightLimits=Object.freeze({steps:16,ticks:numeric.hz});
const hash=value=>typeof value==='string' && /^[a-f0-9]{64}$/.test(value);
function flightComponent(source){
  const {id,definition,sourceDigest}=nativeVariant(source).component;
  if(id!=='world-flight')throw Error('Open a native World flight first.');
  return {id,definition,sourceDigest};
}
function flightEnvironment(layout){
  if(!hash(layout))throw Error('Missing flight layout revision.');
  return {...world,...numeric,layout};
}
function flightName(value){
  const name=macroName(value);
  if(/[\x7f-\x9f\u2028-\u202e\u2066-\u2069]/.test(name))throw Error('Choose a plain flight name.');
  return name;
}
function readFlight(data){
  const {sequence,...header}=data,{definition,sourceDigest}=data.component??{};
  const row={format,version:2,id:data.id,name:flightName(data.name),
    component:{id:'world-flight',definition,sourceDigest},environment:flightEnvironment(data.environment?.layout)};
  if(data.trace!==undefined){
    if(!hash(data.trace))throw Error('Invalid flight trace.');
    row.trace=data.trace;
  }
  if(data.parent!==undefined){
    if(!validId(data.parent?.id)||data.parent.id===data.id||!hash(data.parent.revision))
      throw Error('Invalid source macro reference.');
    row.parent={id:data.parent.id,revision:data.parent.revision};
  }
  if(!hash(definition)||!hash(sourceDigest)||!same(header,row))
    throw Error('Unsupported flight record or scene revision.');
  if(!Array.isArray(sequence)||!sequence.length||sequence.length>flightLimits.steps)
    throw Error('Use 1–16 flight steps.');
  row.sequence=Array.from(sequence,(step,i)=>{
    const {action,ticks}=step??{};
    if(typeof action!=='string'||!Object.hasOwn(flightActions,action)||!Number.isSafeInteger(ticks)||
       ticks<1||ticks>flightLimits.ticks||!same(step,{action,ticks}))
      throw Error('Step '+(i+1)+' needs a flight control and 1–'+flightLimits.ticks+' ticks.');
    return {action,ticks};
  });
  return row;
}
export function newMovementMacro(name,source,flight){
  if(flight)return {format,version:2,id:freshId(),name:flightName(name),component:flightComponent(source),
    environment:flightEnvironment(flight.layout),sequence:[]};
  requireGravy(source);
  return structuredClone({format,version:1,id:freshId(),name:macroName(name),component:gravy,environment,sequence:[]});
}
export function readMovementMacro(data){
  if(typeof data==='string')data=JSON.parse(data.replace(/^\uFEFF/,''));
  if(data?.format!==format || ![1,2].includes(data.version) || !validId(data.id))
    throw Error('Unsupported movement macro.');
  if(data.version===2)return readFlight(data);
  if(!same(data.component,gravy))throw Error('Missing or incompatible Gravy Guy component revision.');
  if(!same(data.environment,environment))throw Error('Missing or incompatible Gravy practice environment revision.');
  validateTutorialMacro(data.sequence);
  return structuredClone({format,version:1,id:data.id,name:macroName(data.name),component:gravy,environment,
    sequence:data.sequence.map(({action,ticks})=>({action,ticks}))});
}
export function macroReference(data){
  const row=readMovementMacro(data);
  return {id:row.id,revision:digest(row)};
}
export function forkFlightMacro(data,sequence){
  const row=readMovementMacro(data);
  if(row.version!==2)throw Error('Choose a flight macro.');
  row.parent=macroReference(row);
  row.id=freshId();
  if(sequence){row.sequence=sequence;delete row.trace;}
  return readMovementMacro(row);
}
export function validateFlightMacro(data,source,layout){
  const row=readMovementMacro(data);
  if(row.version!==2)throw Error('Use Gravy Guy macros for practice files.');
  if(!layout || !same(row.environment,flightEnvironment(layout)) || !same(row.component,flightComponent(source)))
    throw Error('Flight component or World layout changed.');
  return row;
}
export function playMovementMacro(data,source,flight){
  const row=readMovementMacro(data);
  if(row.version===2){
    const checked=validateFlightMacro(row,source,flight?.layout);
    if(typeof flight.run!=='function')throw Error('Choose an active Studio flight.');
    return flight.run(checked.sequence);
  }
  requireGravy(source);
  return recordTutorialMacro(row.sequence,'gravy');
}

export function movementMacros(storage){
  function readSaved(id,raw){
    if(raw==null)return null;
    const row=readMovementMacro(raw);
    if(row.id!==id)throw Error('Saved macro identity changed.');
    return row;
  }
  function open(id){
    if(!validId(id))throw Error('Unsupported movement macro identity.');
    return readSaved(id,storage.getItem(prefix+id));
  }
  // A package preview must never scan or implicitly include other records.
  function stage(ids){
    if(!Array.isArray(ids) || new Set(ids).size!==ids.length)throw Error('Choose distinct saved macro identities.');
    return Array.from(ids,id=>{
      const row=open(id);
      if(!row)throw Error('Selected macro unavailable.');
      return row;
    });
  }
  function list(){
    const rows=[];
    for(let i=0;i<storage.length;i++){
      const key=storage.key(i);
      if(!key?.startsWith(prefix))continue;
      const id=key.slice(prefix.length);
      try{const row=open(id);if(row)rows.push(row);}
      catch(error){rows.push({id,name:error.message});}
    }
    return rows;
  }
  function save(data,choice,expected){
    let row=readMovementMacro(data);
    if(choice!==undefined && choice!=='fork' && choice!=='replace')throw Error('Choose replace or fork.');
    if(choice==='fork'){
      if(row.version===2)row=forkFlightMacro(row);
      else row.id=freshId();
    }
    const key=prefix+row.id,next=JSON.stringify(row);
    function review(raw){
      if(raw==null){
        if(choice==='replace')throw Error('The selected revision is no longer available.');
        return;
      }
      const prior=readSaved(row.id,raw);
      if(choice==='fork')throw Error('New macro identity already in use. Try again.');
      if(prior.version!==row.version)throw Error('This identity belongs to a different macro environment. Save a fork.');
      if(JSON.stringify(prior)===next)return prior;
      if(choice!=='replace'||JSON.stringify(expected)!==JSON.stringify(prior))
        throw Object.assign(Error('A different macro already uses the same identity.'),{conflict:prior});
    }
    const initial=storage.getItem(key),existing=review(initial);
    if(existing)return existing;
    // A competing edit during validation requires a fresh comparison.
    const raw=storage.getItem(key);
    if(raw!==initial){
      const current=review(raw);
      if(current)return current;
    }
    try{storage.setItem(key,next);}catch{throw Error('Macro save failed. Draft preserved.');}
    let stored;
    try{stored=storage.getItem(key);}catch{}
    if(stored!==next){
      // A different tab may already own the key. Undo only our own write.
      try{
        if(storage.getItem(key)===next){
          if(raw==null)storage.removeItem(key);else storage.setItem(key,raw);
        }
      }catch{}
      throw Error('Macro save could not be confirmed. Draft preserved.');
    }
    return row;
  }
  return {open,list,stage,save};
}
