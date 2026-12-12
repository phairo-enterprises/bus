import {parseGpx} from './route-import-panel.js';
import {sha256} from './source-receipt.js';

let opening;
function database() {
  if (!opening) opening=new Promise((resolve,reject)=>{
    const request=indexedDB.open('max-vector-traversal',1);
    request.onupgradeneeded=()=>{
      for(const store of ['sources','routes'])request.result.createObjectStore(store,{keyPath:'id'});
    };
    request.onerror=()=>reject(request.error);
    request.onblocked=()=>reject(Error('Close the other traversal tab to open saved routes.'));
    request.onsuccess=()=>{
      const db=request.result;db.onversionchange=()=>{db.close();opening=null;};resolve(db);
    };
  }).catch(error=>{opening=null;throw error;});
  return opening;
}
export async function storeTraversal(record) {
  const db=await database();
  const {source,...summary}=record;
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(['routes','sources'],'readwrite');
    tx.objectStore('routes').put(summary);
    tx.objectStore('sources').put({id:record.id,source});
    tx.oncomplete=resolve;
    tx.onabort=()=>reject(tx.error || Error('Route storage failed.'));
  });
}
async function read(store,id) {
  const db=await database();
  return new Promise((resolve,reject)=>{
    const table=db.transaction(store).objectStore(store);
    const request=id ? table.get(id) : table.getAll();
    request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
  });
}
export function traversalApp(ctx) {
  const id='vector-traversal',title='Vector Traversal';
  const item=(id,label,run)=>({id,label,run});
  let pending=null;
  async function save(file,mover,mode) {
    if(!mover.trim() || !mode.trim()) throw Error('Identify the mover and travel mode.');
    if(file.size>16*1024*1024)throw Error('The GPX file exceeds 16 MiB.');
    const source=await file.text(), parsed=parseGpx(source,{mover,mode});
    const key=await sha256(JSON.stringify([source,mover,mode]));
    const row={id:key,source,mover,mode,filename:file.name,savedAt:Date.now(),points:parsed.pointCount,metres:parsed.metres};
    await storeTraversal(row);
    pending=null;
    return detail(row,parsed);
  }
  function identify(file,previous='') {
    ctx.edit('Mover label',previous,mover=>ctx.edit('Observed or planned travel mode','',mode=>save(file,mover,mode),
      ()=>identify(file,mover)),home);
  }
  function importTrack() {
    const picker=document.createElement('input');picker.type='file';picker.accept='.gpx,application/gpx+xml,application/xml';
    picker.onchange=()=>{const file=picker.files[0];if(file && ctx.isPage(id))identify(file);};
    picker.click();
  }
  async function fix() {
    if (!navigator.geolocation) throw Error('Location capture is unavailable on this device.');
    const position=await new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(resolve,reject,{enableHighAccuracy:true,maximumAge:0,timeout:15000}));
    if(!ctx.isPage('traversal-capture'))return;
    if(!pending)pending=[];
    const {latitude,longitude,altitude,accuracy}=position.coords;
    const last=pending.at(-1);
    if (!last || position.timestamp>last.time)pending.push({latitude,longitude,altitude,accuracy,time:position.timestamp});
    capture();
  }
  function saveFixes() {
    const points=pending.map(p=>'<trkpt lat="'+p.latitude+'" lon="'+p.longitude+'">'+(Number.isFinite(p.altitude)?'<ele>'+p.altitude+'</ele>':'')+
      '<time>'+new Date(p.time).toISOString()+'</time><extensions><max:accuracyMetres>'+p.accuracy+'</max:accuracyMetres></extensions></trkpt>').join('');
    const xml='<gpx version="1.1" creator="MAX Vector Traversal" xmlns="http://www.topografix.com/GPX/1/1" xmlns:max="https://backupstrats.com/">'+
      '<trk><name>Captured route</name><trkseg>'+points+'</trkseg></trk></gpx>';
    identify(new File([xml],'captured-'+new Date(pending[0].time).toISOString().replaceAll(':','-')+'.gpx',{type:'application/gpx+xml'}));
  }
  function capture(){
    pending??=[];
    const recent=pending.at(-1);
    const desc=recent ? pending.length+' observed points · '+recent.latitude+', '+recent.longitude+' · ±'+recent.accuracy+' m · '+new Date(recent.time).toLocaleString() : 'Record a location at each observed point.';
    ctx.show({id:'traversal-capture',title:'Record route',description:desc,back:home,items:[
      item('sample','Record position',fix),...(pending.length?[item('save','Save recorded route',saveFixes)]:[])]});
  }
  function detail(row,parsed,index=0,pointIndex=0) {
    const segment=parsed.segments[index], point=segment.route.points[pointIndex];
    const description=[row.filename,row.mover+' · '+row.mode,segment.kind+' · '+segment.label,
      'Point '+(pointIndex+1)+' of '+segment.route.points.length,point.lat+'°, '+point.lon+'°',point.sourceTime||'Time unavailable',
      'Segment distance · '+Math.round(segment.length)+' m'].join('\n');
    const items=[];
    if(index>0)items.push(item('prev-segment','Previous segment',()=>detail(row,parsed,index-1)));
    if(index+1<parsed.segments.length)items.push(item('next-segment','Next segment',()=>detail(row,parsed,index+1)));
    if(pointIndex>0)items.push(item('prev','Previous point',()=>detail(row,parsed,index,pointIndex-1)));
    if(pointIndex+1<segment.route.points.length)items.push(item('next','Next point',()=>detail(row,parsed,index,pointIndex+1)));
    items.push(item('source','View GPX evidence',()=>{
      const content=document.createElement('pre');content.textContent=parsed.source;
      ctx.show({id:'traversal-source',title:'Source GPX',content,items:[],back:()=>detail(row,parsed,index,pointIndex)});
    }));
    ctx.show({id:'traversal-record',title:'Saved traversal',description,items,back:home});
  }
  async function reopen(row) {
    const entry=await read('sources',row.id);
    if(!entry)throw Error('The GPX evidence could not be retrieved.');
    detail(row,parseGpx(entry.source,row));
  }
  async function home() {
    const rows=await read('routes');
    const items=[item('capture','Record route',capture),item('import','Import GPX',importTrack)];
    if(ctx.openAndroidRecorder)items.push(item('android','Android walking and running',()=>ctx.openAndroidRecorder(home)));
    rows.sort((a,b)=>b.savedAt-a.savedAt);
    for(const row of rows)items.push(item(row.id,row.filename+' · '+row.points+' points',()=>reopen(row)));
    ctx.show({id,title,items,back:ctx.back,description:rows.length ? '' : 'No saved routes on this device.'});
  }
  return {...item(id,title,home),keywords:'route GPX location points traversal'};
}
