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
export function createMinimapPins({storage,events,makeId=()=>crypto.randomUUID()}={}){
  const maps=new Map(),angles=new Map(),epochs=new Map(),setText=new Map();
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
  function readKey(key,value){
    if(!key?.startsWith(prefix))return;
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
  function load(){
    maps.clear();angles.clear();epochs.clear();setText.clear();
    const edits=[];
    for(let i=0;i<storage.length;i++){
      const key=storage.key(i);
      if(key?.startsWith(prefix))edits.push(key);
      if(!key?.startsWith(setPrefix))continue;
      try{
        const raw=storage.getItem(key);
        setText.set(key.slice(setPrefix.length),raw);
        const {set,epoch}=JSON.parse(raw);
        install(resolvePinSet(set,key.slice(setPrefix.length)),idText(epoch));
      }catch{/* Leave legacy pins available after unreadable storage. */}
    }
    for(const key of edits)readKey(key,storage.getItem(key));
    revision++;
  }
  if(storage)load();
  events?.addEventListener('storage',event=>{
    if(event.storageArea!==storage)return;
    if(event.key===null || event.key.startsWith(setPrefix)){load();return;}
    readKey(event.key,storage.getItem(event.key));
  });
  function confirmedWrite(key,text){
    if(text===null)storage.removeItem(key);
    else storage.setItem(key,text);
    if((storage.getItem(key)??null)!==text)throw Error('Pin save could not be confirmed. Reopen pins.');
  }
  function persist(mapId,id,value){
    if(!storage)return;
    // Storage events run later. Stale per-pin writes would otherwise
    // overwrite newer edits with a record from an inactive epoch.
    if((storage.getItem(setPrefix+mapId)??null)!==(setText.get(mapId)??null))
      throw Error('Pin set changed in another tab. Reopen pins.');
    const epoch=epochs.get(mapId);
    confirmedWrite(address(mapId,id),!epoch && value===null?null:JSON.stringify(epoch?{epoch,value}:value));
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
    if(storage){
      const latest=createMinimapPins({storage}).exportSet(mapId);
      if(JSON.stringify(latest)!==JSON.stringify(exportSet(mapId)))throw Error('Pin set changed in another tab. Reopen pins.');
    }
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
    const epoch=crypto.randomUUID();
    if(storage){
      const text=JSON.stringify({set,epoch});
      confirmedWrite(setPrefix+mapId,text);
      setText.set(mapId,text);
    }
    install(set,epoch);
    return {committed:true,unchanged:false};
  }
  return {forMap,update,exportSet,importSet,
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
