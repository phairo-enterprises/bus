import {normalizeMesh} from './editor-mesh.js';

// Room sources are authoring records, never a campaign save or an authority.
// The source plane keeps its own units; this scale only maps it to editor units.
export const roomPacketSchema='max.hollow-soul-room.v1';
const sourceId=value=>typeof value==='string'&&/^[A-Za-z0-9:_-]{1,128}$/.test(value);
const finite=value=>Number.isFinite(value)&&Math.abs(value)<=2**25;
const tuple=(value,n)=>Array.isArray(value)&&value.length===n&&value.every(finite);
const polygon=value=>Array.isArray(value)&&value.length>=3&&value.length<=512&&value.every(p=>tuple(p,2));
const label=value=>typeof value==='string'&&value.length>0&&value.length<=256&&!/[\u0000-\u001f\u007f]/.test(value);
function cloneJSON(value){
  let nodes=0;
  function valid(v,depth){
    if(++nodes>20000||depth>16)return false;
    if(v===null||typeof v==='boolean')return true;
    if(typeof v==='string')return v.length<=8192;
    if(typeof v==='number')return Number.isFinite(v);
    if(Array.isArray(v))return v.length<=4096&&v.every(x=>valid(x,depth+1));
    if(!v||typeof v!=='object'||![Object.prototype,null].includes(Object.getPrototypeOf(v)))return false;
    return Object.entries(v).every(([key,x])=>key.length<=128&&!['__proto__','constructor','prototype'].includes(key)&&valid(x,depth+1));
  }
  if(!valid(value,0))return null;
  const text=JSON.stringify(value);
  return text.length<=98304?JSON.parse(text):null;
}

export function normalizeRoomPacket(input){
  const packet=cloneJSON(input);
  if(packet?.schema!==roomPacketSchema||!packet.source||typeof packet.source!=='object'||Array.isArray(packet.source))return null;
  const room=packet.room,b=room?.bounds;
  if(!sourceId(room?.id)||!label(room.label)||!b||![b.minX,b.maxX,b.minY,b.maxY].every(finite)||
      b.minX>=b.maxX||b.minY>=b.maxY||!polygon(room.polygon)||!Array.isArray(room.vertices)||
      room.vertices.length<3||room.vertices.length>512||!room.vertices.every(v=>tuple(v,3))||
      !Array.isArray(room.triangles)||!room.triangles.length||room.triangles.length>1536||room.triangles.length%3||
      !room.triangles.every(i=>Number.isInteger(i)&&i>=0&&i<room.vertices.length)||
      !Array.isArray(room.landmarks)||room.landmarks.length>256||
      !room.landmarks.every(p=>sourceId(p.id)&&label(p.label)&&finite(p.x)&&finite(p.y)))return null;
  if(!Array.isArray(packet.contacts)||packet.contacts.length>256||!packet.contacts.every(c=>
      sourceId(c.id)&&Array.isArray(c.rooms)&&c.rooms.length===2&&c.rooms.every(sourceId)&&c.rooms[0]!==c.rooms[1]&&c.rooms.includes(room.id)&&
      Array.isArray(c.regions)&&c.regions.length===2&&c.regions.every(polygon)&&
      Array.isArray(c.requires)&&c.requires.length<=256&&c.requires.every(sourceId)&&typeof c.bidirectional==='boolean'))return null;
  if(!Array.isArray(packet.fixtures)||packet.fixtures.length>256||!packet.fixtures.every(p=>
      sourceId(p.id)&&label(p.label)&&finite(p.x)&&finite(p.y)&&label(p.style)))return null;
  if(!Array.isArray(packet.interactions)||packet.interactions.length>256||!packet.interactions.every(p=>
      sourceId(p.id)&&p.objectId===room.id&&label(p.label)&&finite(p.anchor?.u)&&finite(p.anchor?.v)&&
      finite(p.range)&&p.range>0&&label(p.kind)))return null;
  for(const rows of [packet.contacts,packet.fixtures,packet.interactions])if(new Set(rows.map(p=>p.id)).size!==rows.length)return null;
  return packet;
}

// The original three-record handoff is also accepted without inventing a story
// action. A full room packet supplies the original interaction descriptors.
export function roomPacketFromRecords(records,source={format:'source-records'}){
  if(!Array.isArray(records)||records.length>512)return null;
  const rooms=records.filter(p=>Array.isArray(p?.vertices)&&Array.isArray(p?.triangles));
  if(rooms.length!==1)return null;
  const contacts=records.filter(p=>Array.isArray(p?.rooms)),fixtures=records.filter(p=>typeof p?.style==='string'),
    interactions=records.filter(p=>p?.objectId&&p?.anchor);
  if(1+contacts.length+fixtures.length+interactions.length!==records.length)return null;
  return normalizeRoomPacket({schema:roomPacketSchema,source,room:rooms[0],contacts,fixtures,interactions});
}

export function normalizeRoomBinding(input){
  if(input?.schema!==1||input.gameId!=='hollow-soul'||!tuple(input.coordinates?.origin,3)||
      !Number.isInteger(input.coordinates.scale)||input.coordinates.scale<1||input.coordinates.scale>65536)return null;
  const source=normalizeRoomPacket(input.source);
  if(!source)return null;
  const binding={schema:1,gameId:'hollow-soul',coordinates:{origin:input.coordinates.origin.slice(),scale:input.coordinates.scale},source};
  try{
    for(const v of source.room.vertices)roomPointToEditor(binding,v);
    for(const p of [...source.room.landmarks,...source.fixtures])roomPointToEditor(binding,[p.x,0,p.y]);
    for(const p of source.interactions)roomPointToEditor(binding,[p.anchor.u,0,p.anchor.v]);
    for(const c of source.contacts)for(const region of c.regions)for(const [x,z] of region)roomPointToEditor(binding,[x,0,z]);
  }catch{return null;}
  return binding;
}

export function roomPointToEditor(binding,point){
  if(!tuple(point,3))throw Error('Invalid source room coordinate.');
  const result=point.map((n,i)=>(n-binding.coordinates.origin[i])*binding.coordinates.scale);
  // Subtraction against a distant origin can round a fractional source point
  // into an integer. Require the inverse transform to recover the source too.
  if(!result.every((n,i)=>Number.isInteger(n)&&Math.abs(n)<=65536&&
      n/binding.coordinates.scale+binding.coordinates.origin[i]===point[i]))
    throw Error('The selected room scale must preserve every source coordinate as an exact editor integer.');
  return result;
}

export function roomEditorDocument(input,{id,scale,pose={x:0,y:0,z:0,turn:0},source}={}){
  const packet=Array.isArray(input)?roomPacketFromRecords(input,source):normalizeRoomPacket(input);
  if(!packet)throw Error('Invalid room packet. Preserve the source room, contacts, fixtures and interaction descriptors.');
  const room=packet.room,binding=normalizeRoomBinding({schema:1,gameId:'hollow-soul',
    coordinates:{origin:[room.bounds.minX,0,room.bounds.minY],scale},source:packet});
  if(!binding)throw Error('Select an integer presentation scale that preserves every source coordinate exactly within the editor bounds.');
  const vertices=room.vertices.map(v=>roomPointToEditor(binding,v)),faces=[];
  for(let i=0;i<room.triangles.length;i+=3)faces.push(room.triangles.slice(i,i+3));
  const mesh=normalizeMesh({vertices,faces});
  if(!mesh)throw Error('The source floor must contain valid non-degenerate triangles.');
  for(const p of [...room.landmarks,...packet.fixtures])roomPointToEditor(binding,[p.x,0,p.y]);
  for(const p of packet.interactions)roomPointToEditor(binding,[p.anchor.u,0,p.anchor.v]);
  for(const contact of packet.contacts)for(const region of contact.regions)for(const [x,z] of region)roomPointToEditor(binding,[x,0,z]);
  return {schema:1,id,name:room.label,items:[{id:'room-floor',name:room.label,parts:[{asset:'shape/mesh',x:0,y:0,z:0,turn:0,mesh}]}],
    placements:[{id:'room-floor',item:'room-floor',...pose}],roomBinding:binding};
}
