import {prepareWorkshopContacts} from './plate-workshop.js';
import {workshopKeyWriter} from './workshop-history.js';
import {prepareWorkshopMeshes} from './workshop-geometry.js';

function expensive(parts){
  if(parts.length>=128)return true;
  let cost=0;
  for(const p of parts){
    cost+=(p.mesh?.vertices.length??0)+(p.mesh?.faces.length??0)+(p.detail?.vertices.length??0)+(p.detail?.faces.length??0);
    if(cost>=4096)return true;
  }
  return false;
}

// Workshop edits replace their normalized documents. The fresh expanded parts
// are private to one request. Compare the complete JSON strings, never just
// the compact layout key. Feed the same bytes to the existing key in pieces.
function* build(parts,active,staged,T,devices,doc,views){
  const fingerprint=[],key=workshopKeyWriter();
  let changed=parts.length!==active.length;
  key.append('[');
  for(const part of parts){
    const text=JSON.stringify(part);
    if(active[fingerprint.length]!==text)changed=true;
    if(fingerprint.length)key.append(',');
    key.append(text);fingerprint.push(text);yield;
  }
  if(!changed)return null;
  key.append(']');
  if(staged){
    yield* prepareWorkshopContacts(parts,devices);
    // A graphics setting may have changed while the detached stage was built.
    while((yield* prepareWorkshopMeshes(T,parts,devices,doc,views))===false)yield;
  }
  return {parts,serial:key.value(),fingerprint};
}

export function createWorkshopBuilds({T,devices,doc,install,error,settled=()=>{},views=()=>1,
  hasTerrain=()=>false,loadTerrain=async()=>false,
  now=()=>performance.now(),defer=run=>setTimeout(run,0),unschedule=id=>clearTimeout(id)}){
  let active=[],activeTerrain=[],pending=null,retiring=null;
  function releaseTerrain(){
    // Loading an already resident set only retires unused templates and
    // invalidates older terrain requests. Keep the active scene intact.
    const request=retiring=loadTerrain(activeTerrain);
    void request.catch(()=>{}).finally(()=>{if(retiring===request)retiring=null;});
  }
  function cancel(){
    const job=pending;pending=null;
    if(!job)return;
    if(job.timer!=null)unschedule(job.timer);
    job.steps.return();
    if(job.loading)releaseTerrain();
  }
  function replace(parts){
    cancel();
    const staged=expensive(parts);
    // A request owns its placements even if a caller resubmits an array.
    if(staged)parts=parts.map(part=>({...part}));
    const job=pending={steps:build(parts,active,staged,T,devices,doc,views),timer:null};
    function fail(message){
      if(job!==pending)return;
      cancel();error(message);
    }
    function advance(){
      if(job!==pending)return;
      job.timer=null;
      try{
        const until=staged?now()+4:0;
        let count=0;
        do{
          const step=job.steps.next();
          if(job!==pending)return;
          if(step.done){
            if(step.value){
              const {parts,serial,fingerprint}=step.value;
              const retire=activeTerrain.length || job.loading;
              install(parts,serial);
              active=fingerprint;activeTerrain=terrain;
              if(job!==pending)return;
              pending=null;
              if(retire)releaseTerrain();
            }else pending=null;
            settled();
            return;
          }
        }while(!staged || (++count<64 && now()<until));
        job.timer=defer(advance);
      }catch(e){
        if(job!==pending)throw e;
        fail('Workshop geometry could not be prepared. '+e.message);
      }
    }
    function start(){
      if(job!==pending)return;
      if(staged)job.timer=defer(advance);
      else advance();
    }
    const terrain=parts.filter(p=>p.asset.startsWith('terrain/')).map(p=>p.asset.slice(8));
    // A canceled job may still have a retirement queued for its own
    // templates. Pin the next selection before that request can drop it.
    const ready=terrain.every(hasTerrain);
    const retained=retiring && ready?new Set(activeTerrain):null;
    if(ready && (!retained || terrain.every(id=>retained.has(id))))start();
    else{
      job.loading=true;
      const missing=()=>fail('Connect to load the workshop terrain.');
      void loadTerrain([...new Set([...activeTerrain,...terrain])]).then(
        loaded=>loaded!==false && terrain.every(hasTerrain)?start():missing(),missing);
    }
  }
  return {replace,cancel};
}
