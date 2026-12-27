import {replayMenu} from './traversal-scene.js';
import {phonePanelTitle,showPhonePanel} from './phone-strawmen.js';
import {itineraryMenu} from './traversal-itinerary.js';
import {inspectGpx} from './gpx-view.js';
import {parseGpx} from './route-import-panel.js';
import {hashReplay} from '../axiom-gauge/custody.mjs';
import {sha256} from './source-receipt.js';
import {maxPhoneFileBytes} from './phone-traversal.js';
import {decodePhoneSource,openPhoneTraversal} from './phone-traversal-commands.js';

import {draftKey,readRouteEntry as read,retainCapture,storeTraversal} from './traversal-catalog.js';
export {storeTraversal};

// New IDs bind the original byte digest and both local labels. Older
// content-addressed records used the source text directly.
const gpxKey=(evidence,mover,mode)=>sha256(JSON.stringify([evidence,mover,mode]));
async function verifyGpx({id,digest,mover,mode},{bytes,source}){
  const original=Boolean(bytes||digest||/^gpx:/.test(id));
  if(typeof source!=='string')throw Error('GPX source missing.');
  if(original&&(!bytes||!digest||await hashReplay(bytes)!==digest||
      new TextDecoder('utf-8',{fatal:true}).decode(bytes)!==source))
    throw Error('GPX source differs from retained file.');
  if(original||/^[a-f0-9]{64}$/.test(id)){
    const key=(original?'gpx:':'')+await gpxKey(original?digest:source,mover,mode);
    if(key!==id)throw Error('GPX source or route labels no longer match the recorded identity.');
  }
}

// XML decimals cannot use JavaScript's exponential notation. Expand the
// shortest round-tripping representation without rounding a measured fix.
function gpxDecimal(value){
  const [mantissa,power]=String(Math.abs(value)).split('e');
  if(power===undefined)return String(value);
  const digits=mantissa.replace('.',''),cut=1+Number(power),sign=value<0?'-':'';
  if(cut<=0)return sign+'0.'+'0'.repeat(-cut)+digits;
  if(cut>=digits.length)return sign+digits+'0'.repeat(cut-digits.length);
  return sign+digits.slice(0,cut)+'.'+digits.slice(cut);
}

export function traversalApp(ctx) {
  const id='vector-traversal',title='Vector Traversal';
  const item=(id,label,run)=>({id,label,run});
  let pending=null,request=0,confirmed=0,revision,failure,busy=false;
  function beginRequest(){
    const current=ctx.currentVisit?.(),serial=++request;
    return ()=>request===serial && (!current || current());
  }
  function importPhone(){
    const active=beginRequest();
    const picker=document.createElement('input');
    picker.type='file';picker.accept='.json,application/json';
    picker.onchange=async()=>{
      const file=picker.files?.[0];
      if(!file || !active())return;
      try{
        if(file.size>maxPhoneFileBytes)throw Error('Choose an Android traversal up to 32 MiB.');
        const source=await file.arrayBuffer();
        if(!active())return;
        let row;
        const recording=await decodePhoneSource(source,undefined,{current:active,
          async retain(id,points,original,combined){
            row=await storeTraversal({kind:'phone',...(combined?{combined:true}:{}),id,source:original,filename:file.name,savedAt:Date.now(),points});
          }});
        if(active())openPhoneTraversal(ctx,row,recording,home);
      }catch(error){if(active())ctx.toast(error.message);}
    };
    picker.click();
  }
  async function save(file,mover,mode,captured) {
    const active=beginRequest();
    if(!mover.trim() || !mode.trim()) throw Error('Identify the mover and travel mode.');
    if(file.size>16*1024*1024)throw Error('The GPX file exceeds 16 MiB.');
    const input=await file.arrayBuffer();
    if(!active())return;
    // Keep one snapshot for decoding, hashing, retention and immediate export.
    const bytes=input.slice(0);
    const source=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
    const parsed=parseGpx(source,{mover,mode});
    const digest=await hashReplay(bytes);
    const key='gpx:'+await gpxKey(digest,mover,mode);
    const row={id:key,digest,mover,mode,filename:file.name,savedAt:Date.now(),points:parsed.pointCount,metres:parsed.metres};
    if(!active())return;
    await storeTraversal({...row,source,bytes},captured?revision:undefined);
    if(captured){pending=null;confirmed=0;revision=undefined;failure='';}
    if(active())return detail({...row,bytes},parsed);
  }
  function identify(file,previous='',captured=false) {
    ctx.edit('Mover label',previous,mover=>ctx.edit('Observed or planned travel mode','',mode=>save(file,mover,mode,captured),
      ()=>identify(file,mover,captured)),captured?capture:home);
  }
  function importTrack() {
    const active=beginRequest();
    const picker=document.createElement('input');picker.type='file';picker.accept='.gpx,application/gpx+xml,application/xml';
    picker.onchange=()=>{const file=picker.files[0];if(file && active())identify(file);};
    picker.click();
  }
  async function resume(){
    if(!pending){
      const active=beginRequest();
      const draft=await read('sources',draftKey);
      if(!active())return;
      pending=draft?.points??[];
      confirmed=pending.length;
      revision=draft?.revision;
    }
    capture();
  }
  async function retain(){
    if(busy)return;
    const active=beginRequest();
    busy=true;
    try{
      revision=await retainCapture(pending,revision);
      confirmed=pending.length;failure='';
    }catch(error){failure=error.message;}
    finally{busy=false;if(active())capture();}
  }
  async function fix() {
    if(busy)return;
    const active=beginRequest();
    if (!navigator.geolocation) throw Error('Location capture is unavailable on this device.');
    const position=await new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(resolve,reject,{enableHighAccuracy:true,maximumAge:0,timeout:15000}));
    if(!active() || busy)return;
    const {latitude,longitude,altitude,accuracy}=position.coords;
    const last=pending.at(-1);
    if(last && position.timestamp<=last.time)throw Error('No newer position returned.');
    if(!Number.isFinite(latitude)||!Number.isFinite(longitude)||!Number.isFinite(position.timestamp))
      throw Error('Position or clock unavailable.');
    pending.push({latitude,longitude,altitude,accuracy,time:position.timestamp});
    return retain();
  }
  function saveFixes() {
    if(busy)return;
    const points=pending.map(p=>'<trkpt lat="'+gpxDecimal(p.latitude)+'" lon="'+gpxDecimal(p.longitude)+'">'+
      (Number.isFinite(p.altitude)?'<ele>'+gpxDecimal(p.altitude)+'</ele>':'')+
      '<time>'+new Date(p.time).toISOString()+'</time>'+accuracyExtension(p)+'</trkpt>').join('');
    const xml='<gpx version="1.1" creator="MAX Vector Traversal" xmlns="http://www.topografix.com/GPX/1/1" xmlns:max="https://backupstrats.com/">'+
      '<trk><name>Captured route</name><trkseg>'+points+'</trkseg></trk></gpx>';
    function accuracyExtension(p){return Number.isFinite(p.accuracy)&&p.accuracy>=0?'<extensions><max:accuracyMetres>'+gpxDecimal(p.accuracy)+'</max:accuracyMetres></extensions>':'';}
    identify(new File([xml],'captured-'+new Date(pending[0].time).toISOString().replaceAll(':','-')+'.gpx',{type:'application/gpx+xml'}),'',true);
  }
  function capture(){
    pending??=[];
    const recent=pending.at(-1);
    const desc=recent ? pending.length+' observed points · '+recent.latitude+', '+recent.longitude+' · '+(Number.isFinite(recent.accuracy)?'±'+recent.accuracy+' m':'Accuracy unknown')+' · '+new Date(recent.time).toLocaleString() : 'Record a location at each observed point.';
    ctx.show({id:'traversal-capture',title:'Record route',description:[desc,
      confirmed+' saved · '+(pending.length-confirmed)+' unsaved',failure].filter(Boolean).join('\n'),back:home,items:[
      ...(pending.length>confirmed?[item('retry-capture','Retry saving points',retain)]:[]),
      item('sample','Record position',fix),...(pending.length?[item('save','Save recorded route',saveFixes)]:[])]});
  }
  function detail(row,parsed){inspectGpx(ctx,row,parsed,home);}
  async function reopen(row) {
    const active=beginRequest();
    try{
      const entry=await read('sources',row.id);
      if(!active())return;
      if(!entry)throw Error('The saved route source could not be retrieved.');
      if(row.kind==='phone'){
        const recording=await decodePhoneSource(entry.source,row.id,{current:active});
        if(active())openPhoneTraversal(ctx,row,recording,home);
      }else{
        await verifyGpx(row,entry);
        if(active())detail({...row,bytes:entry.bytes},parseGpx(entry.source,row));
      }
    }catch(error){if(active())ctx.toast(error.message);}
  }
  function showRoutes(items,description){
    const phone=ctx.phoneVisit?.phone;
    const controls=[];
    if(phone?.active){
      if(['denied','off','busy','unavailable'].includes(phone.status))
        controls.push(item('ghost-on','Enable phone ghost',()=>phone.enable(true)));
      if(phone.status!=='off')
        controls.push(item('ghost-off','Stop phone ghost',()=>phone.enable(false)));
    }
    if(phone?.interval)controls.push(item('phone-strawmen',phonePanelTitle,()=>showPhonePanel(ctx,home)));
    const release=phone?.watch(()=>{if(ctx.isPage(id))showRoutes(items,description);});
    const motion=phone?.description ?? (ctx.phoneVisit?'Phone ghost unavailable · Requires a compatible MAX Android build.':'');
    ctx.show({id,title,items:[...controls,...items],back:ctx.back,
      description:[motion,description].filter(Boolean).join('\n'),onClose:release});
  }
  async function home() {
    // Retire playback before the read. Search or Remap can cover the page
    // during storage access, so leave a usable retry after a discarded reply.
    const retry=item('retry','Reload routes',home);
    ctx.show({id:'traversal-opening',title,items:[retry],back:ctx.back});
    const active=beginRequest();
    let rows;
    try{rows=await read('routes');}
    catch(error){
      if(active())showRoutes([retry],error.message);
      return;
    }
    if(!active())return;
    const items=[item('capture','Record or resume route',resume),item('import','Import GPX',importTrack),
      ...(ctx.openAndroidRecorder?[item('android','Android walking and running',()=>ctx.openAndroidRecorder(home))]:[]),
      item('import-phone','Import Android walk/run or Car + Foot',importPhone),
      item('itineraries','Drive and walk itineraries',()=>itineraryMenu(ctx,home))];
    if(ctx.traversalScene?.inspect())items.push(item('replay','Local traversal replay',()=>replayMenu(ctx,home)));
    rows.sort((a,b)=>b.savedAt-a.savedAt);
    for(const row of rows){
      const label=row.filename+' · '+row.points+(row.combined?' events · Car + Foot':' points');
      const identity=row.kind==='phone'?' · Android · '+row.id.slice(6,14):'';
      items.push(item(row.id,label+identity,()=>reopen(row)));
    }
    showRoutes(items,ctx.phoneVisit?.phone?'Find phone ghosts in Android walking and running.':
      rows.length ? '' : 'No saved routes on this device.');
  }
  return {...item(id,title,home),keywords:'route GPX location points traversal Android phone walk run'};
}
