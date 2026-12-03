import {chatEntry} from './chat-entry.js';

const key='max.chat.device.transcript.v1';
const maxRows=50, maxCharacters=1024*1024;

function readRows(raw){
  if(!raw || raw.length>maxCharacters)return [];
  const rows=JSON.parse(raw);
  if(!Array.isArray(rows)||rows.length>maxRows)return [];
  return rows.filter(row=>typeof row?.scope==='string' && row.scope.startsWith('local/') &&
    typeof row.id==='string' && typeof row.name==='string' && Number.isSafeInteger(row.at) &&
    ['x','y','z'].every(axis=>Number.isFinite(row.point?.[axis])) && chatEntry(row.entry));
}

// Only speech composed in open device-local rooms is eligible for device storage.
// Heard shared speech and restricted rooms stay in memory for this session.
export function createLocationTranscript(browser){
  let saved=[], transient=[], version=0;
  function reload(){
    try{
      const storage=browser.localStorage;
      if(storage){saved=readRows(storage.getItem(key));version++;}
    }catch{/* Keep the current transcript when storage is unavailable. */}
  }
  reload();
  browser.addEventListener?.('storage',event=>{if(event.key===key || event.key===null)reload();});
  function append(scope,name,value,point,persist=false){
    const entry=chatEntry(value);
    if(!entry||!point)return false;
    const {x,y,z=0}=point;
    if(![x,y,z].every(Number.isFinite))return false;
    const row={id:crypto.randomUUID(),scope,name,entry,point:{x,y,z},at:Date.now()};
    transient.push(row);
    if(transient.length>maxRows)transient.shift();
    version++;
    if(!persist || !scope.startsWith('local/'))return true;
    function write(){
      try{
        const storage=browser.localStorage;
        if(!storage)return true;
        const rows=[...readRows(storage.getItem(key)),row].slice(-maxRows);
        let raw=JSON.stringify(rows);
        while(raw.length>maxCharacters && rows.length>1){rows.shift();raw=JSON.stringify(rows);}
        storage.setItem(key,raw);
        saved=rows;transient=transient.filter(item=>item.id!==row.id);
        version++;
      }catch{/* A full or restricted store still permits chat within this session. */}
      return true;
    }
    let locks;
    try{locks=browser.navigator?.locks;}catch{}
    return locks?locks.request(key,write):write();
  }
  return {
    append,version:()=>version,
    log(scope){return [...saved,...transient].filter(row=>row.scope===scope).sort((a,b)=>a.at-b.at).slice(-maxRows);},
    releaseSeat(){
      transient=transient.filter(row=>!row.scope.startsWith('shared/'));
      version++;
    }
  };
}
