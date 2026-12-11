import {importDrivingFile,listDrivingSegments,readDrivingPages,exportDrivingReplay,exportDrivingObservations} from './comma-replay-client.js';
import {openPassConnection} from './pass-app-connection.js';
import {listDriveObservations,readDriveObservations} from './pass-app-observations.js';
import {createReplaySampler,forecastReplayPage} from './character-path-replay.js';
import {recentDriver} from './pass-app-driver.js';

const key=(id,label,run,disabled=false)=>({id,label,run,disabled});
const windowSize=256;
const metres=mm=>(mm/1000).toFixed(2)+' m';
const position=point=>[point.xMm,point.yMm,point.zMm].map(metres).join(' / ');
const stamp=ms=>(ms/1000).toFixed(3)+' s';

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
    const [observed,replayed]=await Promise.all([listDriveObservations(),listDrivingSegments()]);
    if(!stillHere())return;
    const groups=new Map(observed.map(row=>[row.trip+'/'+row.segment,{observed:row}]));
    for(const row of replayed){
      const id=row.trip+'/'+row.segment;
      groups.set(id,{...groups.get(id),replay:row});
    }
    const items=[...groups].map(([id,group])=>key(id,id,()=>inspect(group,0)));
    ctx.show({id:'passapp-drives',title:'Saved drives',description:items.length?'':'No driving captures or fitted replays on this device.',
      items,back:home});
  }
  async function inspect(group,start){
    const stillHere=ctx.currentVisit();
    const info=group.observed??group.replay,{trip,segment}=info;
    const end=Math.max(group.replay?.next??0,(group.observed?.lastIndex??-1)+1);
    const [observed,pages]=await Promise.all([
      readDriveObservations(trip,segment,start,windowSize),
      start<(group.replay?.next??0)?readDrivingPages(trip,segment,start,Math.min(windowSize,group.replay.next-start)):[]]);
    if(!stillHere())return;
    const fits=pages.map(p=>({page:p.artifact,sampler:createReplaySampler(p.artifact)}));
    const samples=fits.flatMap(f=>f.sampler.samples),raw=observed.map(r=>r.point);
    const times=[...new Set([...samples,...raw].map(p=>p.tMs))].sort((a,b)=>a-b);
    const nextWindow=start+windowSize<end;
    const first=times[0]??0,last=times.at(-1)??first;
    const lastFit=fits.at(-1)?.page;
    const forecast=!nextWindow && lastFit && (!raw.length || raw.at(-1).tMs<=samples.at(-1).tMs)
      ?forecastReplayPage(lastFit,recentDriver,1000):null;
    const conflicts=observed.filter(row=>row.alternatives?.length).length;
    const content=document.createElement('div'),canvas=document.createElement('canvas'),reading=document.createElement('p');
    canvas.width=640;canvas.height=220;canvas.style.maxWidth='100%';
    canvas.setAttribute('aria-label','Observed path, fitted vehicle replay and driver forecast');
    content.append(canvas,reading);
    const all=[...raw,...samples,...(forecast?[forecast.predicted]:[])];
    const gx=canvas.getContext('2d');
    const xs=all.map(p=>p.yMm),ys=all.map(p=>p.xMm);
    const left=Math.min(...xs),top=Math.max(...ys);
    const scale=Math.min(612/Math.max(1,Math.max(...xs)-left),192/Math.max(1,top-Math.min(...ys)));
    const xy=p=>[14+(p.yMm-left)*scale,14+(top-p.xMm)*scale];
    function path(points,color,dash=[]){
      if(!gx || !points.length)return;
      gx.strokeStyle=color;gx.fillStyle=color;gx.lineWidth=2;gx.setLineDash(dash);gx.beginPath();
      points.forEach((p,i)=>gx[i?'lineTo':'moveTo'](...xy(p)));gx.stroke();
      if(points.length===1){const [x,y]=xy(points[0]);gx.fillRect(x-2,y-2,4,4);}
    }
    let time=first,playing=false,raf,at;
    function paint(){
      const observedPoint=raw.findLast(p=>p.tMs<=time);
      const fit=fits.find(f=>time>=f.page.seed.time && time<=f.sampler.samples.at(-1).tMs);
      const pose=fit?.sampler.at(time);
      const index=fit?.sampler.samples.findIndex(p=>p.tMs>=time);
      const input=fit && index>=0?fit.page.inputs[index-(fit.page.parentHash===null?1:0)]:null;
      const lines=['Clock · '+stamp(time),
        observedPoint?'Observed at '+stamp(observedPoint.tMs)+' · '+position(observedPoint):'Original observation unavailable at this time.',
        pose?'Fitted vehicle · '+position(pose):'Vehicle fit unavailable at this time.'];
      if(input)lines.push('Derived input · '+input[0]+' ms · gear '+input[1]+' · throttle '+input[2]+'/1024 · steering '+input[3]+' mrad/s');
      if(forecast)lines.push('Predicted at '+stamp(forecast.predicted.tMs)+' · '+position(forecast.predicted)+' · '+forecast.provider);
      reading.textContent=lines.join('\n');reading.style.whiteSpace='pre-line';
      if(gx){
        gx.fillStyle='#101719';gx.fillRect(0,0,640,220);
        path(raw,'#66e3ac');path(samples,'#f1bd59',[4,3]);
        if(forecast)path([samples.at(-1),forecast.predicted],'#a6a3ff',[2,4]);
        if(pose || observedPoint){const [x,y]=xy(pose??observedPoint);gx.fillStyle='white';gx.fillRect(x-3,y-3,6,6);}
      }
    }
    function frame(now){
      if(!playing)return;
      if(at!==undefined)time=Math.min(last,time+now-at);
      at=now;paint();
      if(time<last)raf=requestAnimationFrame(frame);else playing=false;
    }
    function stop(){playing=false;at=undefined;cancelAnimationFrame(raf);}
    const items=[key('play','Play / pause',()=>{
      if(playing){stop();return;}
      if(time>=last)time=first;
      playing=true;at=undefined;raf=requestAnimationFrame(frame);
    },times.length<2),key('previous','Previous sample',()=>{stop();time=times.findLast(v=>v<time)??first;paint();}),
      key('next','Next sample',()=>{stop();time=times.find(v=>v>time)??last;paint();})];
    if(start)items.push(key('earlier','Earlier samples',()=>inspect(group,start-windowSize)));
    if(nextWindow)items.push(key('later','Later samples',()=>inspect(group,start+windowSize)));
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
    items.push(key('plans','Drive plans',()=>planDirectory(ctx,()=>inspect(group,start))));
    ctx.show({id:'passapp-replay',title:'Drive '+trip.slice(0,8)+' · segment '+segment,content,items,back:drives,onClose:stop,
      description:[(group.observed?.count??0)+' retained observations · '+(group.replay?.next??0)+' fitted poses',
        'Green · original observation. Amber · fitted. Violet · predicted.',
        conflicts && conflicts+' offsets contain conflicting observations in this window.',
        group.observed?.sources.join(' · ')].filter(Boolean).join('\n')});
    paint();
  }
  ctx.show({id:'passapp',title:'PassApp',description:'Comma capture and MAX vehicle replay',items:[
    key('import','Import driving file',()=>importCapture(ctx,drives)),key('drives','Saved drives',drives),
    key('source','Comma connection',()=>openPassConnection(ctx,home)),key('plans','When and where to drive',()=>planDirectory(ctx,home))
  ],back:ctx.back});
}
