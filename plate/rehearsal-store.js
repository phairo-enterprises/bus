import {PLATE_HZ} from './plate-movement.js?v=void-20261202-1';
import {readRehearsal,rehearsalId,rehearsalRun,RehearsalLayoutUnavailable} from './rehearsal-actor.js';

const prefix='max.rehearsal.definition.v1/';
const position='max.rehearsal.body.v1';
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const stale=()=>Error('Rehearsal changed. Reopen the saved definition.');
const storageIssue=()=>Error('Rehearsal save unconfirmed. Check device storage.');
function key(id){
  if(!rehearsalId(id))throw Error('Invalid rehearsal identity.');
  return prefix+id;
}

// The writer is the existing local housing owner. A definition is data only.
// Only an explicit start can create a body record. It never enters the
// population, economy, player scene, attract bot save or network payload.
export function createRehearsals({storage,map,checkpointMap,canWrite,available,report=()=>{}}){
  let active=null,reloadPending=true,waitingMap=null,issue='',rawBody=null;
  function writer(){
    if(!canWrite())throw Error('The local courtyard writer is paused or open in another tab.');
  }
  function local(){
    writer();
    if(!available())throw Error('Resume local courtyard play before controlling a rehearsal.');
    return map();
  }
  function read(k){
    if(!storage)throw storageIssue();
    return storage.getItem(k)??null;
  }
  function commit(k,prior,text){
    writer();
    if(read(k)!==prior)throw stale();
    if(text===prior)return;
    const put=value=>value===null?storage.removeItem(k):storage.setItem(k,value);
    put(text);
    let confirmed;
    try{confirmed=read(k);}catch{}
    if(confirmed===text)return;
    // A transient read error can follow a completed write. Never undo a
    // subsequent edit, including a write after losing the local lease.
    const current=read(k);
    if(current===text){
      writer();
      put(prior);
    }else if(current!==prior)throw stale();
    throw storageIssue();
  }
  function decode(id,text,live=map()){
    if(!text)throw Error('Saved rehearsal unavailable.');
    const row=readRehearsal(JSON.parse(text),live);
    if(row.id!==id)throw stale();
    return row;
  }
  function open(id){
    return decode(id,read(key(id)));
  }
  function list(){
    const rows=[];
    if(!storage)throw storageIssue();
    for(let i=0;i<storage.length;i++){
      const k=storage.key(i);
      if(!k?.startsWith(prefix))continue;
      const id=k.slice(prefix.length);
      try{
        const {name,revision}=open(id);
        rows.push({id,name,revision});
      }catch(error){rows.push({id,error:error.message});}
    }
    return rows;
  }
  function retain(row,prior){
    const k=key(row.id),live=map();
    const next=readRehearsal(row,live);
    commit(k,prior,JSON.stringify(next));
    if(active?.run.id===next.id){
      active=null;
      issue='Definition changed. Start from the new seed.';
    }
    return next;
  }
  function save(draft,expected=null){
    const live=local(),prior=read(key(draft.id));
    if(expected?(!prior||!same(decode(draft.id,prior,live),expected)||draft.revision!==expected.revision):
      (prior!==null||draft.revision!==0))throw stale();
    const next=readRehearsal({...draft,revision:draft.revision+1},live);
    rehearsalRun(next,live); // Require the current physical seed before replacing prior work.
    return retain(next,prior);
  }
  function write(next,live){
    const {run,paused,row}=next;
    if(!same(decode(row.id,read(key(row.id)),live),row))throw stale();
    const text=JSON.stringify({version:1,paused,checkpoint:run.checkpoint()});
    commit(position,rawBody,text);
    rawBody=text;
    next.dirty=false;
    issue='';
  }
  function warn(error){
    if(active)active.paused=true;
    const note=error?.name==='QuotaExceededError'?'Rehearsal paused. Device storage needs space.':error.message;
    if(note!==issue){issue=note;report(note);}
  }
  function reload(){
    active=null;reloadPending=true;waitingMap=null;rawBody=null;issue='';
  }
  function load(live){
    // The community roster and workshop may install after local play starts.
    // Retry an initial layout miss only on a new map. A route or source
    // mismatch is final, and a live run never silently rolls back in time.
    if(!reloadPending||live===waitingMap)return;
    waitingMap=null;issue='';
    try{
      rawBody=read(position);
      reloadPending=false;
      if(!rawBody)return;
      const record=JSON.parse(rawBody);
      if(record?.version!==1||typeof record.paused!=='boolean')throw Error('Invalid rehearsal checkpoint.');
      const saved=record.checkpoint;
      const row=decode(saved.id,read(key(saved.id)),live);
      active={run:rehearsalRun(row,live,saved),row,paused:record.paused,dirty:false};
    }catch(error){
      if(error instanceof RehearsalLayoutUnavailable){
        waitingMap=live;issue=error.message;reloadPending=true;
      }else{reloadPending=false;warn(error);}
    }
  }
  function start(row){
    const live=local();
    load(live);
    if(!same(row,open(row.id)))throw stale();
    const next={run:rehearsalRun(row,live),row:structuredClone(row),paused:false};
    write(next);active=next;reloadPending=false;waitingMap=null;
  }
  function selected(row){
    const live=local();
    load(live);
    if(!active||!same(active.row,row)||!same(open(row.id),row))throw stale();
    active.run.validate(live);
    return active;
  }
  function pause(row,value){
    const current=selected(row);
    if(typeof value!=='boolean')throw Error('Invalid rehearsal state.');
    const next={...current,paused:value};
    write(next);active=next;
  }
  function remove(row){
    selected(row);
    commit(position,rawBody,null);
    active=null;rawBody=null;issue='';
  }
  function checkpoint(){
    if(!active?.dirty||!canWrite())return false;
    try{write(active,checkpointMap?.());return true;}catch(error){warn(error);return false;}
  }
  function step(live){
    if((!reloadPending&&!active)||!canWrite()||!available())return;
    load(live);
    if(!active)return;
    try{
      if(active.paused){active.run.checkMap(live);return;}
      if(!active.run.step(live))return;
      active.dirty=true;
      if(active.run.ticks%PLATE_HZ===0)checkpoint();
    }catch(error){active=null;warn(error);}
  }
  function status(){
    if(reloadPending&&available()&&canWrite())load(map());
    if(!active)return {issue};
    const {run,paused,row}=active;
    return {id:row.id,revision:row.revision,name:row.name,paused,issue,waiting:run.waiting,
      ticks:run.ticks,waypoint:run.waypoint,blocked:run.blocked,actor:run.pose()};
  }
  function sample(state,admit){
    if(!active||state.mapId!=='backup-strats'||state.mode!=='play'||state.demoSource||
       !canWrite()||!available()||(admit&&!admit(state)))return null;
    try{
      active.run.checkMap(state.map);
      const {id,x,y,z}=active.run.pose();
      return {id,ghost:true,x,y,z};
    }catch(error){active=null;warn(error);return null;}
  }
  function inspect(id){
    const prior=read(key(id));
    if(prior!==null)return decode(id,prior);
    const raw=read(position);
    if(raw!==null && JSON.parse(raw)?.checkpoint?.id===id)return {occupied:id};
    return null;
  }
  const transfer={
    read:inspect,validate:row=>readRehearsal(row,map()),
    add(row){
      local();
      if(inspect(row.id)!==null)throw stale();
      retain(row,null);
    }
  };
  return {list,open,save,start,pause,remove,status,step,checkpoint,reload,sample,transfer};
}
