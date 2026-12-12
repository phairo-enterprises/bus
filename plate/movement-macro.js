import {nativeVariant} from './native-movement-trials.js';
import {nativeReplayIdentity} from './native-exact-replay.js';
import {replayDigest} from './replay-digest.js';
import {recordTutorialMacro,tutorialMacroRules,validateTutorialMacro} from './tutorial-macro.js';

const prefix='max.movement-macro.v1/',format='max-movement-macro';
const digest=value=>replayDigest(JSON.stringify(value));
const {component,numeric}=nativeReplayIdentity();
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
export function newMovementMacro(name,source){
  requireGravy(source);
  return structuredClone({format,version:1,id:freshId(),name:macroName(name),component:gravy,environment,sequence:[]});
}
export function readMovementMacro(data){
  if(typeof data==='string')data=JSON.parse(data.replace(/^\uFEFF/,''));
  if(data?.format!==format || data.version!==1 || !validId(data.id))
    throw Error('Unsupported movement macro.');
  if(!same(data.component,gravy))throw Error('Missing or incompatible Gravy Guy component revision.');
  if(!same(data.environment,environment))throw Error('Missing or incompatible Gravy practice environment revision.');
  validateTutorialMacro(data.sequence);
  return structuredClone({format,version:1,id:data.id,name:macroName(data.name),component:gravy,environment,
    sequence:data.sequence.map(({action,ticks})=>({action,ticks}))});
}
export function playMovementMacro(data,source){
  requireGravy(source);
  const row=readMovementMacro(data);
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
    const row=readMovementMacro(data);
    if(choice!==undefined && choice!=='fork' && choice!=='replace')throw Error('Choose replace or fork.');
    if(choice==='fork')row.id=freshId();
    const key=prefix+row.id,next=JSON.stringify(row);
    function review(raw){
      if(raw==null){
        if(choice==='replace')throw Error('The selected revision is no longer available.');
        return;
      }
      const prior=readSaved(row.id,raw);
      if(choice==='fork')throw Error('New macro identity already in use. Try again.');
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
