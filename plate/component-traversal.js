import {replayDigest} from './replay-digest.js';
import {compileMovement,MOVEMENT_COMPONENTS,PLATE_HZ} from './plate-movement.js';

const pickups=[
  {x:96,y:400,value:0,component:'janky'},
  {x:544,y:400,value:0,component:'dicey'}
];
const course={
  campaign:'World’s Fastest',spawn:[320,400],exit:[320,332],next:null,
  platforms:[[8,400,624],[272,332,96]],coins:pickups,checkpoints:[],
  description:'Start as Gravy Guy. Take Janky Jai on the left or Dicey Dive on the right. Return to the middle and land on the upper finish platform.'
};
export const componentTraversals=[
  {...course,id:'component-fork',name:'Component fork',componentRoute:{start:'gravy',cooldownTicks:0}},
  {...course,id:'component-fork-cooldown',name:'Component fork · timed switches',componentRoute:{start:'gravy',cooldownTicks:2*PLATE_HZ}}
];

const libraryPrefix='wf.movement-library.v1/';
const variantPrefix='wf.movement-variant.v1/';
const format='max-movement-variant';
const fileId=id=>'file/'+encodeURIComponent(id);
const freshId=()=>'variant-'+(crypto.randomUUID?.() ??
  Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join(''));
const variantKey=id=>variantPrefix+encodeURIComponent(id);
const fingerprint=source=>replayDigest(JSON.stringify(source));
const named=s=>typeof s==='string' && Boolean(s.trim());
const identity=s=>named(s) && (s.startsWith('file/') || /^variant-[a-z0-9-]+$/.test(s));
const validRevision=n=>Number.isSafeInteger(n) && n>0;
const failed=()=>Object.assign(Error('Movement library write could not be confirmed.'),{code:'storage'});
const stale=()=>Object.assign(Error('Movement variant changed. Reopen the retained version.'),{code:'stale'});

function rowFor({id,name,source,origin,revision,preset}){
  if(!identity(id)||!validRevision(revision)||!named(name)||!named(origin)||typeof source!=='object')
    throw Error('Invalid movement variant.');
  compileMovement(source);
  // The native scene reader hashes the exact ordered component JSON.
  const copy=JSON.parse(JSON.stringify(source));
  compileMovement(copy);
  const row={format,version:1,id,name:name.trim(),revision,origin,source:copy,sourceDigest:fingerprint(copy)};
  if(preset!==undefined){
    if(preset!=='gravy'||origin!=='gravy@'+row.sourceDigest||
       JSON.stringify(copy)!==JSON.stringify(MOVEMENT_COMPONENTS.gravy))
      throw Error('Movement preset no longer matches the original source.');
    row.preset=preset;
  }
  if(new Blob([JSON.stringify(copy)]).size>65536 || new Blob([JSON.stringify(row)]).size>2*65536)
    throw Error('Movement source or variant exceeds the import limit.');
  return row;
}
export function readVariant(data){
  if(data?.format!==format || data.version!==1)throw Error('Unsupported movement variant.');
  const row=rowFor(data);
  if(row.sourceDigest!==data.sourceDigest)throw Error('Movement source changed.');
  return row;
}
function legacy(source){
  const plan=compileMovement(source);
  return rowFor({id:fileId(plan.id),name:plan.name,revision:1,
    origin:plan.id+'/'+fingerprint(source),source});
}

// The original file loader both installs and equips. An expired picker or an
// identity collision must never disturb the component already in use.
export async function loadMovementFile(file,game,library,current){
  if(!file||!current())return;
  if(file.size>65536)throw Error('The script exceeds 64 KB.');
  const text=await file.text();
  if(!current())return;
  const component=JSON.parse(text.replace(/^\uFEFF/,''));
  compileMovement(component);
  const preset=Object.hasOwn(MOVEMENT_COMPONENTS,component.id)?MOVEMENT_COMPONENTS[component.id]:null;
  const source=preset&&Object.keys(component).length===Object.keys(preset).length&&
    Object.keys(preset).every(key=>JSON.stringify(component[key])===JSON.stringify(preset[key]))?preset.id:component;
  const state=game.getState();
  if(state.bonus||state.map.componentRoute||state.map.campaign==='Subgame Zero')
    throw Error('The script could not be loaded.');
  const saved=library.install(source);
  if(!game.setMovement(source))throw Error('The script could not be loaded.');
  return {saved};
}

export function createMovementLibrary(storage) {
  const session=new Map();
  function read(key){
    try{return storage.getItem(key)??null;}catch{throw failed();}
  }
  function write(key,value,expected){
    const old=read(key),raw=JSON.stringify(value);
    if(raw===old)return;
    // Check the bytes just read for this write, including a legacy file
    // underneath a missing variant. Another tab may have filled the slot.
    if(expected!==undefined && JSON.stringify(find(value.id,old))!==JSON.stringify(expected))throw stale();
    try{storage.setItem(key,raw);}catch{throw failed();}
    let confirmed;
    try{confirmed=read(key);}catch{}
    if(confirmed===raw)return;
    // Missing or stale confirmation can follow a completed write. Restore
    // bytes only while the exact failed proposal still owns the key.
    const current=read(key);
    if(current===raw){
      try{if(old===null)storage.removeItem(key);else storage.setItem(key,old);}catch{}
    }else if(current!==old)throw stale();
    throw failed();
  }
  function find(id,data){
    if(!identity(id))throw Error('Invalid movement variant identity.');
    if(data===undefined)data=read(variantKey(id));
    if(data!==null){
      const row=readVariant(JSON.parse(data));
      if(row.id!==id)throw Error('Movement identity changed.');
      return row;
    }
    if(id.startsWith('file/')){
      const old=read(libraryPrefix+id);
      if(old!==null){
        const row=legacy(JSON.parse(old));
        if(row.id!==id)throw Error('Movement file identity changed.');
        return row;
      }
    }
    return null;
  }
  function list(variantsOnly=false){
    const entries=new Map(variantsOnly?[]:session);
    let keys;
    try{keys=Array.from({length:storage.length},(_,i)=>storage.key(i));}catch{return [...entries.values()];}
    for(const key of keys){
      try{
        if(!variantsOnly && key?.startsWith(libraryPrefix+'preset/')){
          const source=JSON.parse(read(key));
          if(typeof source==='string' && Object.hasOwn(MOVEMENT_COMPONENTS,source))
            entries.set(key,{name:MOVEMENT_COMPONENTS[source].name,source});
        }else if(key?.startsWith(variantPrefix) || key?.startsWith(libraryPrefix+'file/')){
          const id=key.startsWith(variantPrefix)?decodeURIComponent(key.slice(variantPrefix.length)):key.slice(libraryPrefix.length);
          const row=find(id);
          if(row)entries.set(variantKey(id),row);
        }
      }catch{} // Isolate unreadable records without deleting source files.
    }
    return structuredClone([...entries.values()]);
  }
  function retain(data,choice,expectedRevision,packaged=false){
    if(choice!=null && !['replace','fork'].includes(choice))throw Error('Choose Replace or Fork.');
    const existing=data.id?find(data.id):null;
    if(choice==='replace' && (!existing || (expectedRevision!=null && expectedRevision!==existing.revision)))throw stale();
    const fresh=choice==='fork' || !data.id;
    const id=fresh?freshId():data.id;
    if(fresh && find(id))throw stale();
    const revision=fresh?1:existing?.revision??data.revision??1;
    const row=rowFor({...data,id,revision});
    if(existing && !fresh){
      if((!packaged || data.revision===existing.revision) && row.sourceDigest===existing.sourceDigest &&
          row.name===existing.name && row.origin===existing.origin && row.preset===existing.preset)
        return existing;
      if(choice!=='replace')throw Object.assign(Error('Movement variant already exists. Choose Replace or Fork.'),
        {code:'conflict',existing});
      if(!validRevision(++row.revision))throw Error('Movement revision exceeds the safe range.');
    }
    write(variantKey(row.id),row,fresh?null:existing);
    return row;
  }
  function saveVariant(data,choice){
    if(choice==='replace' && !validRevision(data.revision))throw stale();
    return retain(data,choice,data.revision);
  }
  function importVariant(data,choice,expectedRevision){
    if(typeof data==='string')data=JSON.parse(data.replace(/^\uFEFF/,''));
    const packaged=data?.format===format;
    return retain(packaged?readVariant(data):legacy(data),choice,expectedRevision,packaged);
  }
  function exportVariant(id){
    const row=find(id);
    if(!row)throw Error('Movement variant unavailable.');
    return row;
  }
  function install(source){
    if(typeof source!=='string'){
      try{importVariant(source);return true;}
      catch(error){if(error.code==='storage')return false;throw error;}
    }
    if(!Object.hasOwn(MOVEMENT_COMPONENTS,source))throw Error('Unknown movement preset.');
    const key=libraryPrefix+'preset/'+encodeURIComponent(source);
    try{write(key,source);session.delete(key);return true;}
    catch{
      // A collected preset still works during the current session.
      session.set(key,{name:MOVEMENT_COMPONENTS[source].name,source,sessionOnly:true});
      return false;
    }
  }
  return {install,list:()=>list(),variants:()=>list(true),openVariant:id=>find(id),saveVariant,importVariant,exportVariant};
}
