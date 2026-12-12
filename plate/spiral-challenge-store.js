import {spiralPlates} from './dev-spiral-path.js';
import {routeFromCode} from './spiral-portals.js';
import {sceneEnvironment} from './scene-environment.js';
import {replayDigest} from './replay-digest.js';

const prefix='max.spiral-challenge.v1/',format='max-spiral-challenge';
const validId=id=>typeof id==='string' && /^[a-f0-9-]{32,36}$/.test(id);
const makeId=()=>crypto.randomUUID?.() ??
  Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
const validName=name=>typeof name==='string' && name.trim() && name.length<=128;
const surfaceId=({id,minX,maxX,minZ,maxZ,floor,gradeX,gradeZ,corners,thickness,exposed})=>
  replayDigest(JSON.stringify([id,minX,maxX,minZ,maxZ,floor,gradeX,gradeZ,corners,thickness,exposed]));

export function createSpiralChallenges(storage,currentMap){
  function resolve(code,record){
    const route=routeFromCode(code),map=currentMap();
    if(!route)throw Error('Choose distinct endpoints on valid Dev Spiral surfaces.');
    if(map?.id!=='backup-strats')throw Error('Return to the local courtyard.');
    const surfaces=[route.from,route.to].map((point,i)=>{
      const original=spiralPlates[point.level-1];
      const matches=map.space?.plates?.filter(p=>p.id===original.id),slab=matches?.[0];
      if(!slab)throw Error('Missing Dev Spiral surface on level '+point.level+'.');
      const ref=surfaceId(slab);
      if(matches.length!==1 || slab.nookTrack || ref!==surfaceId(original) || (record && record.surfaces?.[i]!==ref))
        throw Error('Changed Dev Spiral surface on level '+point.level+'.');
      return ref;
    });
    return {route,surfaces};
  }
  function validate(record){
    if(record?.format!==format || record.version!==1 || !validId(record.id) ||
       !validName(record.name) || !Number.isSafeInteger(record.revision) || record.revision<1 ||
       !Array.isArray(record.surfaces) || record.surfaces.length!==2 ||
       record.environment?.mapId!=='backup-strats' || typeof record.environment.revision!=='string' ||
       !/^[0-9a-f]{64}$/.test(record.environment.revision))
      throw Error('Invalid Dev Spiral challenge.');
    // The full scene revision records provenance. Only the two actual
    // supporting slabs determine compatibility after unrelated scene edits.
    const {route,surfaces}=resolve(record.code,record);
    if(route.code!==record.code)throw Error('Invalid canonical challenge code.');
    return {format,version:1,id:record.id,name:record.name.trim(),revision:record.revision,
      code:route.code,environment:{mapId:'backup-strats',revision:record.environment.revision},surfaces};
  }
  const changed=()=>Error('Challenge changed. Reopen the saved revision.');
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  function rawFor(id){
    if(!validId(id))throw Error('Invalid challenge identity.');
    try{return storage?.getItem(prefix+id)??null;}
    catch{throw Error('Challenge storage unavailable. Draft remains session-only.');}
  }
  function parse(raw,id){
    if(raw===null)throw Error('Saved challenge unavailable.');
    const row=JSON.parse(raw);
    if(row?.id!==id)throw Error('Challenge identity changed.');
    return row;
  }
  function lookup(id){
    const raw=rawFor(id);
    return raw===null?null:validate(parse(raw,id));
  }
  function open(id,expected){
    const row=lookup(id);
    if(!row)throw Error('Saved challenge unavailable.');
    if(expected && !same(row,expected))throw changed();
    return row;
  }
  function retained(record){
    try{return Boolean(open(record.id,record));}catch{return false;}
  }
  function list(){
    const rows=[];
    for(let i=0;i<(storage?.length??0);i++){
      const key=storage.key(i);
      if(!key?.startsWith(prefix))continue;
      const id=key.slice(prefix.length);
      try{
        const row=parse(rawFor(id),id);
        if(validName(row.name))rows.push({id,name:row.name,revision:row.revision});
      }catch{} // Keep unrelated records accessible.
    }
    return rows;
  }
  function retain(row,previous){
    const key=prefix+row.id,raw=JSON.stringify(row);
    if(rawFor(row.id)!==previous)throw changed();
    try{
      storage.setItem(key,raw);
      if(storage.getItem(key)===raw)return row;
    }catch{}
    // A verification read may be stale or throw. Undo only our own bytes.
    try{
      if(storage.getItem(key)===raw){
        if(previous===null)storage.removeItem(key);
        else storage.setItem(key,previous);
      }
    }catch{}
    throw Error('Challenge save unconfirmed. Draft remains session-only.');
  }
  function save({id,revision,name,code},expected){
    const previous=id?rawFor(id):null,prior=id?validate(parse(previous,id)):null;
    if(prior && (prior.revision!==revision || expected && !same(prior,expected)))throw changed();
    const {route,surfaces}=resolve(code);
    const row=validate({format,version:1,id:id??makeId(),revision:(prior?.revision??0)+1,
      name,code:route.code,surfaces,environment:sceneEnvironment('backup-strats')});
    if(prior && row.name===prior.name && row.code===prior.code)return prior;
    return retain(row,previous);
  }
  // Selected workspace records can be checked without writing, arming a run
  // or exposing device progress. Recheck the destination at commit time.
  function stageImport(data){
    const row=validate(data),raw=rawFor(row.id);
    if(raw===null)return {status:'new',row};
    const existing=validate(parse(raw,row.id));
    return {status:same(existing,row)?'same':'conflict',row,existing};
  }
  function importDefinition(data){
    const {status,row}=stageImport(data);
    if(status==='new')return retain(row,null);
    if(status==='same')return row;
    throw Error('A different challenge revision is already saved.');
  }
  return {list,save,open,lookup,retained,stageImport,importDefinition,exportDefinition:open,
    route:(code,record)=>resolve(code,record).route};
}
