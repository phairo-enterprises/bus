import {PIN_REACH_MIN, PIN_REACH_DEFAULT, PIN_REACH_MAX} from './pin-range.js';

const prefix='max.minimap-pin.v1/';
const empty=Object.freeze([]);
const tau=2*Math.PI;
const wrap=value=>((value%tau)+tau)%tau;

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

// Each pin occupies its own storage key, so edits to different pins in separate tabs coexist.
// Positions use absolute, Y-up plate geometry units. All angles are radians.
export function createMinimapPins({storage,events,makeId=()=>crypto.randomUUID()}={}){
  const maps=new Map(),angles=new Map();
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
      if(id===null){
        if(value===null)angles.delete(mapId);
        else {const angle=JSON.parse(value);if(!Number.isFinite(angle))return;angles.set(mapId,wrap(angle));}
        revision++;
      }else{
        idText(id);
        const pin=value===null?null:normalized(JSON.parse(value));
        if(pin && (pin.id!==id || pin.mapId!==mapId))return;
        apply(mapId,id,pin);
      }
    }catch{/* Ignore malformed entries from older or interrupted writes. */}
  }
  if(storage)for(let i=0;i<storage.length;i++){
    const key=storage.key(i);
    if(key?.startsWith(prefix))readKey(key,storage.getItem(key));
  }
  events?.addEventListener('storage',event=>{
    if(event.storageArea!==storage)return;
    if(event.key===null){maps.clear();angles.clear();revision++;return;}
    readKey(event.key,storage.getItem(event.key));
  });
  function put(record){
    const pin=normalized(record);
    storage?.setItem(address(pin.mapId,pin.id),JSON.stringify(pin));
    return apply(pin.mapId,pin.id,pin);
  }
  function update(mapId,id,changes){
    const pin=forMap(mapId).find(item=>item.id===id);
    if(!pin)throw new Error('Pin no longer exists.');
    return put({...pin,...changes,id,mapId});
  }
  return {forMap,update,
    get revision(){return revision;},
    angle:mapId=>angles.get(mapId)??0,
    setAngle(mapId,value){
      idText(mapId);if(!Number.isFinite(value))throw new TypeError('Invalid minimap angle.');
      const angle=wrap(value);
      storage?.setItem(address(mapId,null),JSON.stringify(angle));
      angles.set(mapId,angle);revision++;return angle;
    },
    create(mapId,config){
      const names=new Set(forMap(mapId).map(pin=>pin.name));
      let number=1;while(names.has('Pin '+number))number++;
      return put({...config,name:config.name??'Pin '+number,id:makeId(),mapId});
    },
    remove(mapId,id){
      if(!forMap(mapId).some(pin=>pin.id===id))return false;
      storage?.removeItem(address(mapId,id));apply(mapId,id,null);return true;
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
