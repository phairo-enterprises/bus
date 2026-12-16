import {importDrivingFile,listDrivingSegments,exportDrivingReplay,exportDrivingObservations} from './comma-replay-client.js';
import {openPassConnection} from './pass-app-connection.js';
import {listDriveObservations} from './pass-app-observations.js';
import {openSavedDrivePage} from './pass-app-trail-page.js';
import {reclaimDriveFit} from './comma-trail-store.js';

import {coverage,labelDrive,library,matchDrive} from './pass-app-library.js';

const key=(id,label,run,disabled=false)=>({id,label,run,disabled});

// The operating system owns the destination. Neither a browser download
// request nor a resolved share promise proves that a file was saved.
async function offerOriginalFile(blob,trip){
  const name='max-observations-'+trip+'.json';
  const nav=document.defaultView?.navigator;
  if(typeof nav?.share==='function' && typeof nav.canShare==='function' && nav.userActivation?.isActive!==false){
    let data;
    try{
      const proposal={files:[new File([blob],name,{type:blob.type})]};
      if(nav.canShare(proposal)===true)data=proposal;
    }catch{/* A file probe can fail even when text sharing is available. */}
    if(data){
      try{await nav.share(data);return 'Share requested.';}
      catch(error){return error?.name==='AbortError'?'Share canceled or unavailable.':'Share failed.';}
    }
  }
  try{
    const url=URL.createObjectURL(blob);
    try{
      const link=document.createElement('a');link.href=url;link.download=name;link.click();
      return 'Download requested.';
    }finally{setTimeout(()=>URL.revokeObjectURL(url),60000);}
  }catch{return 'Download unavailable.';}
}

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

export function openPassAppCommands(ctx,{savedDrives=false}={}){
  const home=()=>openPassAppCommands(ctx);
  let query='';
  async function drives(){
    const stillHere=ctx.currentVisit();
    const [raw,fit,labels]=await Promise.allSettled([listDriveObservations(),listDrivingSegments(),library('labels',null)]);
    if(!stillHere())return;
    const observed=raw.value??[],replayed=fit.value??[];
    const unavailable=[raw.status==='rejected' && 'Observation store · '+raw.reason.message,
      labels.status==='rejected' && 'Local notes · '+labels.reason.message,
      fit.status==='rejected' && 'Fitted replay store · '+fit.reason.message].filter(Boolean).join('\n');
    const groups=new Map(observed.map(row=>[row.trip+'/'+row.segment,{observed:row}]));
    for(const row of replayed){
      const id=row.trip+'/'+row.segment;
      groups.set(id,{...groups.get(id),replay:row});
    }
    for(const label of labels.value??[]){
      const group=groups.get(label.trip+'/'+label.segment);
      if(group)group.label=label;
    }
    const matches=matchDrive(query);
    const items=[];
    for(const [id,group] of groups){
      if(!matches(group))continue;
      const name=group.label?.name;
      items.push(key(id,(name?name+' · ':'')+id+' · '+coverage(group).join('–')+' ms'+
        (group.replay?.reclaimed?' · fit rebuilds on use':''),()=>inspect(group)));
    }
    const result=items.length+' / '+groups.size+' segments · local clock ranges can contain gaps';
    items.unshift(key('search','Search drives',()=>ctx.edit('Name, notes, metadata, source:fitted, segment:1 or at:100..250 ms',query,value=>{
      matchDrive(value);
      query=value.trim();
      return drives();
    },drives)));
    if(query)items.unshift(key('clear-search','Clear search',()=>{query='';return drives();}));
    ctx.show({id:'passapp-drives',title:'Saved drives',description:[unavailable,query && 'Search · '+query,
      observed.length>0 && 'Select a segment → Export original observations for the full trip.',
      groups.size?result:'No driving captures or fitted replays on this device.'].filter(Boolean).join('\n'),
      items,back:savedDrives?ctx.back:home});
  }
  function inspect(group){
    const {trip}=group.observed??group.replay;
    const source=group.observed??group.replay;
    const annotate=(field,label)=>ctx.edit(label,group.label?.[field]??'',async value=>{
      const current=ctx.currentVisit();
      const saved=await labelDrive(source,field,value,current);
      if(current() && saved){group.label=saved;return inspect(group);}
    },()=>inspect(group));
    const items=[key('rename','Name drive segment',()=>annotate('name','Device name · up to 80 characters')),
      key('notes','Edit local notes',()=>annotate('notes','Private notes · up to 1200 characters'))];
    if(group.observed)items.push(key('export-observations','Export original observations',async(active,report)=>{
      const current=ctx.currentVisit(),present=()=>active() && current();
      function result(notice){
        if(!present())return;
        report(notice+'\nIf linked, Comma Trails → Recorded drive → Download seed. Separate log. No MAX-only data.');
        ctx.toast(notice);
      }
      if(!present())return;
      let archive;
      try{archive=await exportDrivingObservations(trip);}
      catch{return result('Archive preparation failed. No file requested.');}
      if(!present())return;
      if(document.hidden)return result('Export interrupted. No file requested.');
      result(await offerOriginalFile(archive.blob,trip)+' Save unconfirmed.');
    }));
    if(group.replay)items.push(key('export','Export fitted drive',async()=>{
      const rows=(await listDrivingSegments()).filter(r=>r.trip===trip);
      const {blob,hash}=await exportDrivingReplay(rows),url=URL.createObjectURL(blob);
      const link=document.createElement('a');link.href=url;link.download='max-replay-'+hash.slice(0,12)+'.json';link.click();
      setTimeout(()=>URL.revokeObjectURL(url),60000);
      ctx.toast('Download requested · Fitted drive · SHA-256 '+hash);
    }));
    if(group.replay)items.push(key('fit-storage','Fit storage',()=>{
      const removable=group.observed && group.replay.replayNext===group.replay.next;
      const actions=removable?[key('reclaim-fit','Remove verified fit pages',async()=>{
        const current=ctx.currentVisit();
        const count=await reclaimDriveFit(group.replay,current);
        if(!current())return;
        ctx.toast(count+' local fit pages removed.');
        await drives();
      })]:[];
      ctx.show({id:'passapp-fit-storage',title:'Fit storage · '+trip+' / '+source.segment,
        description:[removable?'Only local fit pages with matching original receipts can be removed.':
          'Fit protected. Complete original observations and a completed local fit are required.',
          'Imported fits without receipts are protected. Original observations, marks, consumed predictions and comparisons stay on this device.',
          'Display resources are released when the viewer closes. The next fitted read rebuilds from the exact source and component revision.'].join('\n'),
        items:actions,back:()=>inspect(group)});
    }));
    items.push(key('plans','Drive plans',()=>planDirectory(ctx,()=>inspect(group))));
    return openSavedDrivePage(ctx,group,drives,items);
  }
  if(savedDrives)return drives();
  ctx.show({id:'passapp',title:'PassApp',description:'Comma capture and MAX vehicle replay',items:[
    key('import','Import driving file',()=>importCapture(ctx,drives)),key('drives','Saved drives',drives),
    key('source','Comma connection',()=>openPassConnection(ctx,home)),key('plans','When and where to drive',()=>planDirectory(ctx,home))
  ],back:ctx.back});
}
