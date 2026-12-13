import {MAP_CATALOG} from './map-catalog.js';
import {PIN_REACH_MIN, PIN_REACH_DEFAULT, PIN_REACH_MAX} from './pin-range.js';

const prefix='max.minimap-pin.v1/';
const setPrefix='max.minimap-set.v1/';
const empty=Object.freeze([]);
const tau=2*Math.PI;
const wrap=value=>value>=0 && value<tau?value:((value%tau)+tau)%tau;

function idText(value){
  if(typeof value!=='string' || !value.trim())throw new TypeError('A map and pin ID are required.');
  return value;
}
function normalized(pin){
  const {x,y,z}=pin.position??{};
  const {yaw=0,pitch=0,roll=0,reach=PIN_REACH_DEFAULT,enabled=true}=pin;
  if(![x,y,z,yaw,pitch,roll,reach].every(Number.isFinite) || typeof enabled!=='boolean' ||
     !['directional','point'].includes(pin.type))throw new TypeError('Invalid minimap pin.');
  return Object.freeze({id:idText(pin.id),mapId:idText(pin.mapId),name:idText(pin.name),
    type:pin.type,position:Object.freeze({x,y,z}),yaw:wrap(yaw),pitch,roll,
    reach:Math.max(PIN_REACH_MIN,Math.min(PIN_REACH_MAX,reach)),enabled});
}
const address=(mapId,id)=>prefix+JSON.stringify([mapId,id]);

// The packaged Android game could restore a generated pin only under
// a published course ID or a built-in map, never a private pin address.
function legacyAddress(mapId,id){
  return /^[0-9a-f]{8}-(?:[0-9a-f]{4}-)4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id) &&
    (/^(?:backup-strats|world-(?:rat|house|cloud|proof-course)|engine-tutorial|component-fork(?:-cooldown)?|bonus-(?:painting|dragon|battlezone|gran-turismo|quake|shenmue))$/.test(mapId) ||
     MAP_CATALOG.some(map=>map.id===mapId));
}

// A player can remove a pin before Android offers its port. Only the
// deletion marker uses this platform hint. No bridge access follows from it.
function androidDeletion(events){
  try{
    if(events?.maxAndroid)return true;
    return events?.isSecureContext===true && events===events.top &&
      events.location.href==='https://backupstrats.com/' &&
      /\bAndroid \d[^)]*; wv\) .+\bVersion\/4\.0 Chrome\/[\d.]+(?: Mobile)? Safari\/[\d.]+$/.test(events.navigator?.userAgent);
  }catch{return false;}
}

export function resolvePinSet(packet,mapId){
  if(packet?.format!=='max-minimap-pins' || packet.version!==1 || !Array.isArray(packet.pins) ||
     !Number.isFinite(packet.angle) || packet.angle<0 || packet.angle>=tau)throw Error('Invalid minimap pin set.');
  if(idText(packet.mapId)!==idText(mapId))throw Error('Pin set belongs to '+packet.mapId+' · current map '+mapId+'.');
  const ids=new Set();
  const pins=packet.pins.map(value=>{
    if(value?.mapId!==mapId)throw Error('Wrong map on pin '+value?.id+'.');
    if(ids.has(value.id))throw Error('Duplicate pin ID '+value.id+'.');
    if(![value.yaw,value.pitch,value.roll,value.reach].every(Number.isFinite) ||
       value.reach<PIN_REACH_MIN || value.reach>PIN_REACH_MAX || typeof value.enabled!=='boolean')
      throw Error('Invalid direction, range or state on pin '+value.id+'.');
    ids.add(value.id);
    return normalized(value);
  });
  return {format:'max-minimap-pins',version:1,mapId,angle:packet.angle,pins};
}

// Each pin occupies its own storage key, so edits to different pins in separate tabs coexist.
// Positions use absolute, Y-up plate geometry units. All angles are radians.
export function createMinimapPins(options){return openPins(options);}
function openPins({storage,events,makeId=()=>crypto.randomUUID()}={},selectedMap){
  const maps=new Map(),angles=new Map(),epochs=new Map(),setText=new Map(),editText=new Map();
  let revision=0;
  function forMap(mapId){return maps.get(mapId)??empty;}
  function apply(mapId,id,pin){
    const pins=forMap(mapId),next=pins.filter(item=>item.id!==id);
    if(pin){
      const index=pins.findIndex(item=>item.id===id);
      next.splice(index<0?next.length:index,0,pin);
    }
    if(next.length)maps.set(mapId,Object.freeze(next));else maps.delete(mapId);
    revision++;
    return pin;
  }
  function remember(key,text){
    if(text==null)editText.delete(key);else editText.set(key,text);
  }
  function readKey(key,value){
    if(!key?.startsWith(prefix))return;
    remember(key,value);
    try{
      const [mapId,id]=JSON.parse(key.slice(prefix.length));
      idText(mapId);
      let data=JSON.parse(value);
      if(epochs.has(mapId)){
        if(data?.epoch!==epochs.get(mapId))return;
        data=data.value;
      }
      if(id===null){
        if(data===null)angles.delete(mapId);
        else {if(!Number.isFinite(data))return;angles.set(mapId,wrap(data));}
        revision++;
      }else{
        idText(id);
        const pin=data===null?null:normalized(data);
        if(pin && (pin.id!==id || pin.mapId!==mapId))return;
        apply(mapId,id,pin);
      }
    }catch{/* Ignore malformed entries from older or interrupted writes. */}
  }
  function install(set,epoch){
    maps.set(set.mapId,Object.freeze(set.pins));angles.set(set.mapId,set.angle);
    epochs.set(set.mapId,epoch);revision++;
  }
  // A replacement set and display angle commit in one write. Per-pin edits
  // stay independent across tabs. Ignore edits made before the last import.
  function load(only){
    // Read first. A failed storage event must leave the last usable map in
    // place. JSON quoting plus the comma keeps map prefixes independent.
    const scoped=only!==undefined,edits=[],sets=[];
    const rows=scoped?prefix+'['+JSON.stringify(only)+',':prefix;
    for(let i=0;i<storage.length;i++){
      const key=storage.key(i);
      if(key?.startsWith(rows))edits.push([key,storage.getItem(key)]);
      if(scoped?key!==setPrefix+only:!key?.startsWith(setPrefix))continue;
      try{
        const raw=storage.getItem(key);
        if(raw==null)continue;
        const {set,epoch}=JSON.parse(raw);
        sets.push([resolvePinSet(set,key.slice(setPrefix.length)),idText(epoch),raw]);
      }catch(error){
        if(scoped)throw error;
        // Leave legacy pins available on first open after unreadable storage.
      }
    }
    if(scoped){
      maps.delete(only);angles.delete(only);epochs.delete(only);setText.delete(only);
      for(const key of editText.keys())if(key.startsWith(rows))editText.delete(key);
    }else{
      maps.clear();angles.clear();epochs.clear();setText.clear();editText.clear();
    }
    for(const [set,epoch,raw] of sets){install(set,epoch);setText.set(set.mapId,raw);}
    for(const [key,value] of edits)readKey(key,value);
    revision++;
  }
  if(storage)load(selectedMap);
  const opening=events && maps.size ? new Set() : null;
  if(opening)for(const [mapId,pins] of maps){
    if(epochs.has(mapId))continue;
    for(const {id,name} of pins)if(/^Pin [1-9]\d*$/.test(name) && legacyAddress(mapId,id))
      opening.add(address(mapId,id));
  }
  events?.addEventListener('storage',event=>{
    if(event.storageArea!==storage)return;
    try{
      if(event.key===null)load();
      else if(event.key.startsWith(setPrefix))load(event.key.slice(setPrefix.length));
      else if(event.key.startsWith(prefix))readKey(event.key,storage.getItem(event.key));
    }catch{/* An unavailable update leaves the last confirmed view intact. */}
  });
  function confirmedWrite(key,text){
    if(text===null)storage.removeItem(key);
    else storage.setItem(key,text);
    if((storage.getItem(key)??null)!==text)throw Error('Pin save could not be confirmed. Reopen pins.');
  }
  function checkRecord(key,expected){
    if((storage.getItem(key)??null)!==(expected??null))throw Error('Pin set changed in another tab. Reopen pins.');
  }
  function checkMap(mapId,set,text){
    // A newer tab can edit one pin under the same imported epoch. Compare
    // the effective set as well as the replacement record on readback.
    checkRecord(setPrefix+mapId,text);
    const latest=openPins({storage},mapId);
    if(JSON.stringify(latest.exportSet(mapId))!==JSON.stringify(set))throw Error('Pin set changed in another tab. Reopen pins.');
    checkRecord(setPrefix+mapId,text);
    return latest.hasStoredSet(mapId);
  }
  function persist(mapId,id,value){
    if(!storage)return;
    // Events arrive later. Only guard this pin (or angle) and its enclosing
    // replacement, so simultaneous edits to different pins still coexist.
    const key=address(mapId,id),epoch=epochs.get(mapId),base=setText.get(mapId);
    // Android confirms a legacy copy in a later process. A missing key
    // permits replay. Retain only a null, as already understood by readKey.
    const removed=!epoch && value===null;
    const mark=removed && opening?.has(key) && androidDeletion(events);
    const text=removed && !mark?null:JSON.stringify(epoch?{epoch,value}:value);
    checkRecord(key,editText.get(key));
    checkRecord(setPrefix+mapId,base);
    confirmedWrite(key,text);
    checkRecord(setPrefix+mapId,base);
    remember(key,text);
  }
  function put(record){
    const pin=normalized(record);
    persist(pin.mapId,pin.id,pin);
    return apply(pin.mapId,pin.id,pin);
  }
  function update(mapId,id,changes){
    const pin=forMap(mapId).find(item=>item.id===id);
    if(!pin)throw new Error('Pin no longer exists.');
    return put({...pin,...changes,id,mapId});
  }
  function exportSet(mapId){
    return {format:'max-minimap-pins',version:1,mapId:idText(mapId),angle:angles.get(mapId)??0,
      pins:structuredClone(forMap(mapId))};
  }
  function importSet(mapId,value,choice){
    const source=resolvePinSet(value,mapId);
    if(storage)checkMap(mapId,exportSet(mapId),setText.get(mapId));
    const merged=new Map(forMap(mapId).map(p=>[p.id,p])),conflicts=[];
    for(const pin of source.pins){
      const prior=merged.get(pin.id);
      if(prior && JSON.stringify(prior)!==JSON.stringify(pin)){
        conflicts.push(pin.id);
        if(choice!=='replace')continue;
      }
      merged.set(pin.id,pin);
    }
    if(conflicts.length && !['keep','replace'].includes(choice))return {conflicts,committed:false};
    const set={...source,pins:[...merged.values()]};
    if(JSON.stringify(set)===JSON.stringify(exportSet(mapId)))return {committed:true,unchanged:true};
    return writeSet(mapId,set);
  }
  function writeSet(mapId,set){
    const epoch=crypto.randomUUID();
    if(storage){
      const text=JSON.stringify({set,epoch});
      confirmedWrite(setPrefix+mapId,text);
      checkMap(mapId,set,text);
      setText.set(mapId,text);
    }
    install(set,epoch);
    return {committed:true,unchanged:false};
  }
  // A saved zero angle is a real record. A never-edited map projects the
  // same default export, but must not appear in a workspace selection.
  function hasStoredSet(mapId){
    return Boolean(storage && (angles.has(mapId) || maps.has(mapId) || epochs.has(mapId)));
  }
  function readStoredSet(mapId){
    if(!storage)throw Error('Stored minimap pins are unavailable.');
    const set=exportSet(mapId),present=checkMap(mapId,set,setText.get(mapId));
    if(present!==hasStoredSet(mapId))throw Error('Pin set changed in another tab. Reopen pins.');
    return present?set:null;
  }
  // Workspace Replace addresses the entire reviewed set, including order
  // and angle. Ordinary file imports continue to merge individual pin IDs.
  function restoreStoredSet(mapId,value,expected){
    const set=resolvePinSet(value,mapId),current=readStoredSet(mapId);
    if(JSON.stringify(current)!==JSON.stringify(expected))throw Error('Pins changed. Review workspace conflicts again.');
    if(JSON.stringify(current)===JSON.stringify(set))return {committed:true,unchanged:true};
    return writeSet(mapId,set);
  }
  return {forMap,update,exportSet,importSet,hasStoredSet,readStoredSet,restoreStoredSet,
    get revision(){return revision;},
    angle:mapId=>angles.get(mapId)??0,
    setAngle(mapId,value){
      idText(mapId);if(!Number.isFinite(value))throw new TypeError('Invalid minimap angle.');
      const angle=wrap(value);
      persist(mapId,null,angle);
      angles.set(mapId,angle);revision++;return angle;
    },
    create(mapId,config){
      const names=new Set(forMap(mapId).map(pin=>pin.name));
      let number=1;while(names.has('Pin '+number))number++;
      return put({...config,name:config.name??'Pin '+number,id:makeId(),mapId});
    },
    remove(mapId,id){
      if(!forMap(mapId).some(pin=>pin.id===id))return false;
      persist(mapId,id,null);apply(mapId,id,null);return true;
    },
    // A mission or editor can round-trip a JSON pin, retaining its identity.
    importPin:put,
    exportPin(mapId,id){
      const pin=forMap(mapId).find(item=>item.id===id);
      return pin?{...pin,position:{...pin.position}}:null;
    }
  };
}

let storage;
try{storage=globalThis.localStorage;}catch{/* Private or embedded storage may be unavailable. */}
export const minimapPins=createMinimapPins({storage,events:globalThis.window});
