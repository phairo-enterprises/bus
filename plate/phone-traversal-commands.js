import {readVectorHistory,vectorHistoryPanel,vectorSchema} from './vector-history.js';
import {placeTraversal} from './traversal-scene.js';
import {hashReplay} from '../axiom-gauge/custody.mjs';
import {lookupDriveAnchor,maxPhoneFileBytes,preparePhoneTraversal,readPhoneTraversal} from './phone-traversal.js';
import {fitRetainedPhone} from './phone-fit-checkpoints.js';
import {drawCourse} from './phone-traversal-panel.js';
import {listTrailSegments,readTrailSamples} from './comma-trail-store.js';

const item=(id,label,run)=>({id,label,run});
const metres=mm=>mm/1000+' m';
const errorSize=mm=>Number(mm.toPrecision(4))+' mm';

// Hash and export the supplied bytes, including a possible BOM.
// Inspection by other features remains read-only. Only the traversal keyboard
// retains originals and resumes derived work.
export async function decodePhoneSource(input,expectedId,{current,retain}={}){
  if(!(input instanceof ArrayBuffer) || input.byteLength>maxPhoneFileBytes)
    throw Error('Choose an Android traversal up to 32 MiB.');
  // Web Crypto reads its input before the first await. Retain, decode and
  // fit that same snapshot even if the caller reuses its buffer.
  const source=input.slice(0);
  const id='phone:'+await hashReplay(source);
  if(expectedId && id!==expectedId)throw Error('Saved Android file does not match the recording SHA-256.');
  const text=new TextDecoder('utf-8',{fatal:true}).decode(source);
  const data=JSON.parse(text);
  if(data?.schema===vectorSchema){
    const combined=readVectorHistory(data,text);
    if(retain && current?.())await retain(id,data.observations.length,source,true);
    return {id,source,combined};
  }
  if(typeof data?.schema==='string' && data.schema.startsWith('wf.max.vector-traversal.'))
    throw Error('Unsupported Vector Traversal export version.');
  if(!current)return {id,source,observations:data.segments,fit:readPhoneTraversal(data)};
  const fit=preparePhoneTraversal(data);
  if(retain && current())await retain(id,fit.count,source);
  await fitRetainedPhone(data.segments,fit,id,current);
  return {id,source,observations:data.segments,fit};
}

// The ending observation supplies the interval mode and uncertainty.
// Keep the exact endpoint visible even immediately before a vehicle gap.
function endpoint(samples,time){
  let lo=0,hi=samples.length-1;
  while(lo<hi){
    const mid=(lo+hi)>>>1;
    if(samples[mid].t<time)lo=mid+1;
    else hi=mid;
  }
  return lo;
}

export function openPhoneTraversal(ctx,row,{source,observations,fit,combined},home){
  const win=document.defaultView;
  const panel=combined && vectorHistoryPanel(combined,row.filename);
  const content=panel?.content??document.createElement('div'),canvas=document.createElement('canvas');
  const reading=document.createElement('p'),summary=document.createElement('p');
  const drive=document.createElement('p');
  const {segments=[],handoff,phoneAnchor}=fit??{};
  canvas.width=580;canvas.height=210;
  canvas.style.cssText='display:block;width:min(100%, 52vh);height:auto;margin:auto';
  canvas.setAttribute('aria-label','Historical input fit on isolated level ground, north up. Gaps omit unsupported movement.');
  if(!panel)content.append(reading,canvas,summary);
  if(handoff)content.append(drive);
  let index,time,segment,samples,render,frame=null;
  let closed=false,pageVersion=0,driveRequest=0,driveChecked=false;
  const release=ctx.parkSavedScenePlayback?.();

  function timed(){return panel?segment.lastT>0:segment.legs.length>0;}
  function paint(){
    if(panel)return panel.paint(time,frame!==null);
    const n=endpoint(samples,time),point=samples[n],leg=segment.legs[n-1];
    const active=leg??segment.legs[0];
    render(active,time-(active?.t??time));
    const status=[frame===null?'Paused':'Playing','Segment '+(index+1)+'/'+segments.length,
      time+' ms',point.mode+' · '+(point.t===time?'sample ':'toward sample ')+(n+1)+'/'+samples.length];
    if(point.uncertaintyMm!=null)status.push('uncertainty '+metres(point.uncertaintyMm));
    if(!leg)status.push(samples.length===1?'Single observation · no travel':'Start');
    else if(leg.skip)status.push('Gap · '+leg.skip);
    else{
      status.push('observed '+(leg.lengthMm/(leg.end-leg.t)).toFixed(2)+' m/s',
        'endpoint error '+errorSize(leg.errorMm));
      if(leg.breakAfter)status.push('Speed limit exceeded · fit breaks here');
    }
    reading.textContent=status.join(' · ');
  }
  function stop(){
    if(frame!==null)win.cancelAnimationFrame(frame);
    frame=null;
  }
  function pause(){stop();paint();}
  function play(){
    if(closed || frame!==null || !timed() || document.hidden)return;
    if(time===segment.lastT)time=segment.firstT;
    const current=ctx.currentVisit(),origin=win.performance.now()-time;
    function advance(now){
      if(closed || frame===null)return;
      if(!current() || document.hidden)return pause();
      time=Math.min(segment.lastT,Math.max(time,Math.round(now-origin)));
      frame=time===segment.lastT?null:win.requestAnimationFrame(advance);
      paint();
    }
    frame=win.requestAnimationFrame(advance);
    paint();
  }
  function step(delta){
    const n=endpoint(samples,time);
    const next=delta<0?n-1:n+Number(samples[n].t===time);
    time=samples[Math.max(0,Math.min(samples.length-1,next))].t;
    pause();
  }
  function visibility(){if(document.hidden)pause();}
  function hide(event){if(event.persisted)pause();else close();}
  function close(){
    if(closed)return;
    closed=true;
    stop();
    document.removeEventListener('visibilitychange',visibility);
    win.removeEventListener('pagehide',hide);
    release?.();
  }
  // Internal pages share the parked visit. A keyboard dismissal or an
  // unrelated page replacement must release the current owner immediately.
  function onClose(){
    const version=++pageVersion;
    return ()=>{if(pageVersion===version)close();};
  }
  function editNumber(label,value,min,max,accept,cancel){
    stop();
    ctx.edit(label+' · '+min+'–'+max,String(value),text=>{
      const number=Number(text);
      if(!/^\d+$/.test(text.trim()) || !Number.isSafeInteger(number) || number<min || number>max)
        throw Error('Enter a whole number from '+min+' to '+max+'.');
      accept(number);
    },cancel,onClose());
  }
  function download(){
    const link=document.createElement('a');
    const url=URL.createObjectURL(new Blob([source],{type:'application/json'}));
    try{link.href=url;link.download=row.filename;link.click();}
    finally{win.setTimeout(()=>URL.revokeObjectURL(url),10000);}
  }
  function inspect(page=1){
    stop();
    const size=4096,pages=Math.ceil(source.byteLength/size);
    const pre=document.createElement('pre');
    pre.textContent=new TextDecoder().decode(source.slice((page-1)*size,page*size));
    const items=[item('export','Export original',download)];
    if(page>1)items.push(item('previous','Previous page',()=>inspect(page-1)));
    if(page<pages)items.push(item('next','Next page',()=>inspect(page+1)));
    if(pages>1)items.push(item('page','Go to page',()=>editNumber('Source page',page,1,pages,inspect,()=>inspect(page))));
    ctx.show({id:'phone-traversal-source',title:'Derived Android JSON',content:pre,items,
      description:row.filename+' · '+source.byteLength+' bytes · Page '+page+'/'+pages+'\nSHA-256 '+row.id.slice(6),
      back:show,onClose:onClose()});
  }
  async function checkDrive(){
    const live=ctx.currentVisit(),request=++driveRequest;
    const h=handoff,p=phoneAnchor;
    const reference=['Drive '+h.trip+' · segment '+h.segment+' · '+h.sampleMs+' ms',
      p?'Phone segment '+(p.segmentIndex+1)+' · '+p.t+' ms · '+p.mode+' · east '+metres(p.east)+' · south '+metres(p.south):
        'No unique phone observation at '+h.phoneT+' ms',
      'Coordinate alignment unknown.'].join('\n');
    driveChecked=false;
    drive.textContent=reference+'\nChecking local drive…';
    let result;
    try{
      const match=await lookupDriveAnchor(h,listTrailSegments,readTrailSamples);
      if(match.state==='match')result='Drive reference matched · sample '+(match.index+1)+'/'+match.count+
        ' · forward '+metres(match.forward)+' · right '+metres(match.right)+' · up '+metres(match.up);
      else result=match.state==='legacy'?'Legacy drive · reference only':'Drive unavailable · reference only';
    }catch(error){result='Drive unavailable · reference only · '+error.message;}
    if(!closed && request===driveRequest && live()){
      driveChecked=true;
      drive.textContent=reference+'\n'+result;
    }
  }
  function select(i,at=segments[i].firstT){
    stop();
    index=i;segment=segments[i];time=at;samples=observations[i].samples;
    render=drawCourse(segment.legs,canvas);
    let gaps=0,breaks=0;
    for(const leg of segment.legs){
      if(leg.skip)gaps++;
      if(leg.breakAfter)breaks++;
    }
    summary.textContent=row.filename+' · Saved locally · Derived Android observations\n'+
      'Historical input fit · isolated level ground · north up · '+
      (gaps<segment.legs.length?'maximum endpoint error '+errorSize(segment.maxError):'no fitted travel')+
      (gaps?' · Skipped intervals '+gaps:'')+(breaks?' · Speed-limit breaks '+breaks:'');
    show();
  }
  function show(){
    if(closed)return;
    paint();
    const items=[];
    if(timed())items.push(
      item('play','Play',play),item('pause','Pause',pause),
      item('seek','Seek to ms',()=>editNumber(panel?'Session time (ms)':'Phone time (ms)',time,segment.firstT,segment.lastT,
        value=>{time=value;show();},show)));
    if(panel)items.push(...panel.actions(ms=>{time=ms;pause();}));
    else if(segment.legs.length)items.push(
      item('prev-point','Previous sample',()=>step(-1)),item('next-point','Next sample',()=>step(1)));
    if(index>0)items.push(item('prev-segment','Previous segment',()=>select(index-1)));
    if(index+1<segments.length)items.push(item('next-segment','Next segment',()=>select(index+1)));
    if(segments.length>1)items.push(item('segment','Choose segment',()=>
      editNumber('Segment',index+1,1,segments.length,n=>select(n-1),show)));
    if(!panel && ctx.traversalScene && segment.legs.some(leg=>!leg.skip))items.push(
      item('place','Place replay in local scene',()=>{stop();placeTraversal(ctx,row,segment,index,show,onClose);}));
    if(phoneAnchor)items.push(item('handoff','Seek handoff',()=>select(phoneAnchor.segmentIndex,phoneAnchor.t)));
    if(handoff)items.push(item('check-drive','Check drive',checkDrive));
    items.push(item('source','Inspect source',()=>inspect()),item('export','Export original',download),
      item('exit','Exit playback',home));
    ctx.show({id:'phone-traversal',title:panel?'Vector Traversal · Car + Human on Foot':'Android walk/run',content,items,back:home,onClose:onClose()});
    if(handoff && !driveChecked && !closed)void checkDrive();
  }
  try{
    document.addEventListener('visibilitychange',visibility);
    win.addEventListener('pagehide',hide);
    if(panel){
      segment={firstT:0,lastT:combined.data.durationMs};time=0;index=0;
      show();
    }else select(0);
  }catch(error){close();throw error;}
}
