import {importDrivingFile,listDrivingSegments,exportDrivingReplay,exportDrivingObservations} from './comma-replay-client.js';
import {openPassConnection} from './pass-app-connection.js';
import {listDriveObservations} from './pass-app-observations.js';
import {openSavedDrivePage} from './pass-app-trail-page.js';

const key=(id,label,run,disabled=false)=>({id,label,run,disabled});

function importCapture(ctx,done){
  const stillHere=ctx.currentVisit();
  const input=document.createElement('input');
  input.type='file';input.accept='.json,application/json';
  input.onchange=async()=>{
    const file=input.files[0];if(!file || !stillHere())return;
    try{
      const result=await importDrivingFile(file);
      if(!stillHere())return;
      if(result.observations!==undefined)ctx.toast('Imported raw observations · '+result.observations+' offsets · '+result.added+' newly saved');
      else ctx.toast(result.driveHash?'Verified fitted replay · '+result.driveHash.slice(0,12):'Imported capture · '+result.trip);
    }catch(error){if(stillHere())ctx.toast(error.message);}
    // Fitting may fail after original observations have committed.
    if(stillHere()){
      try{await done();}catch(error){if(stillHere())ctx.toast(error.message);}
    }
  };
  input.click();
}

function planDirectory(ctx,back){
  const send=packet=>ctx.world.workRecord({...packet,category:'drive'});
  async function detail(id){
    const {record}=await send({op:'open',id});
    const refresh=()=>detail(id);
    function update(op,note=''){
      const requestId=crypto.randomUUID();
      return send({op,id,revision:record.revision,requestId,note}).then(refresh);
    }
    const items=[key('refresh','Refresh plan',refresh)];
    if(record.status==='open')items.push(key('accept','Accept drive',()=>update('accept')));
    if(record.owner && record.status!=='complete'){
      items.push(key('progress','Report progress',()=>ctx.edit('Actual driving progress','',s=>update('progress',s),refresh)),
        key('complete','Record arrival',()=>ctx.edit('Observed arrival or outcome','',s=>update('complete',s),refresh)));
    }
    ctx.show({id:'passapp-plan',title:record.title,items,back:list,description:[
      record.location,new Date(record.scheduledAt).toLocaleString(),record.status,
      'Requested by '+record.creatorName,record.ownerName && 'Driver · '+record.ownerName,
      ...record.history.map(e=>e.name+' · '+(e.note||e.op))].filter(Boolean).join('\n')});
  }
  function create(){
    const id=crypto.randomUUID();
    const title=()=>ctx.edit('Drive plan','',name=>{
      if(!name.trim()||name.trim().length>120)throw Error('Enter a drive title of 1–120 characters.');
      const place=()=>ctx.edit('Drive destination','',location=>{
        if(!location.trim()||location.trim().length>120)throw Error('Enter a destination of 1–120 characters.');
        ctx.edit('Departure · YYYY-MM-DD HH:MM local time','',async value=>{
          const match=/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})$/.exec(value.trim());
          if(!match)throw Error('Enter local departure as YYYY-MM-DD HH:MM.');
          const [year,month,day,hour,min]=match.slice(1).map(Number);
          const date=new Date(year,month-1,day,hour,min);
          if(date.getFullYear()!==year||date.getMonth()!==month-1||date.getDate()!==day||date.getHours()!==hour||date.getMinutes()!==min)
            throw Error('Enter a valid local departure time.');
          await send({op:'create',id,title:name.trim(),location:location.trim(),scheduledAt:date.toISOString()});
          await detail(id);
        },place);
      },title);
      place();
    },list);
    title();
  }
  async function list(after=null){
    if(!ctx.world.live()){
      ctx.show({id:'passapp-plans',title:'Drive plans',description:'Connect to a shared World to coordinate a drive.',
        items:[key('connect','Shared connection',()=>ctx.openConnection(()=>list()))],back});return;
    }
    const page=await send({op:'list',after});
    const items=[key('create','Plan a drive',create),key('refresh','Refresh plans',()=>list(after))];
    for(const r of page.records)items.push(key(r.id,r.title+' · '+r.status,()=>detail(r.id)));
    if(page.after)items.push(key('more','Next plans',()=>list(page.after)));
    ctx.show({id:'passapp-plans',title:'Drive plans',description:page.records.length?'':'No shared plans at this place.',items,back:after?()=>list():back});
  }
  return list();
}

export function openPassAppCommands(ctx){
  const home=()=>openPassAppCommands(ctx);
  async function drives(){
    const stillHere=ctx.currentVisit();
    const [raw,fit]=await Promise.allSettled([listDriveObservations(),listDrivingSegments()]);
    if(!stillHere())return;
    const observed=raw.value??[],replayed=fit.value??[];
    const unavailable=[raw.status==='rejected' && 'Observation store · '+raw.reason.message,
      fit.status==='rejected' && 'Fitted replay store · '+fit.reason.message].filter(Boolean).join('\n');
    const groups=new Map(observed.map(row=>[row.trip+'/'+row.segment,{observed:row}]));
    for(const row of replayed){
      const id=row.trip+'/'+row.segment;
      groups.set(id,{...groups.get(id),replay:row});
    }
    const items=[...groups].map(([id,group])=>key(id,id,()=>inspect(group)));
    ctx.show({id:'passapp-drives',title:'Saved drives',description:unavailable || (items.length?'':'No driving captures or fitted replays on this device.'),
      items,back:home});
  }
  function inspect(group){
    const {trip}=group.observed??group.replay;
    const items=[];
    if(group.observed)items.push(key('export-observations','Export original observations',async()=>{
      const {blob}=await exportDrivingObservations(trip),url=URL.createObjectURL(blob);
      const link=document.createElement('a');link.href=url;link.download='max-observations-'+trip+'.json';link.click();
      setTimeout(()=>URL.revokeObjectURL(url),60000);
      ctx.toast('Exported original observations · '+trip);
    }));
    if(group.replay)items.push(key('export','Export fitted drive',async()=>{
      const rows=(await listDrivingSegments()).filter(r=>r.trip===trip);
      const {blob,hash}=await exportDrivingReplay(rows),url=URL.createObjectURL(blob);
      const link=document.createElement('a');link.href=url;link.download='max-replay-'+hash.slice(0,12)+'.json';link.click();
      setTimeout(()=>URL.revokeObjectURL(url),60000);
      ctx.toast('Exported fitted drive · SHA-256 '+hash);
    }));
    items.push(key('plans','Drive plans',()=>planDirectory(ctx,()=>inspect(group))));
    return openSavedDrivePage(ctx,group,drives,items);
  }
  ctx.show({id:'passapp',title:'PassApp',description:'Comma capture and MAX vehicle replay',items:[
    key('import','Import driving file',()=>importCapture(ctx,drives)),key('drives','Saved drives',drives),
    key('source','Comma connection',()=>openPassConnection(ctx,home)),key('plans','When and where to drive',()=>planDirectory(ctx,home))
  ],back:ctx.back});
}
