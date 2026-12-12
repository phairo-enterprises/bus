import {createQStarPeer} from './qstar-peer.js';
import {createQStarLinks} from './qstar-links.js';

let opening,active,changing=false;
function database(){
  if(!opening)opening=new Promise((resolve,reject)=>{
    const request=indexedDB.open('max.qstar.venues',2);
    let blocked=false;
    request.onupgradeneeded=event=>{
      const db=request.result;
      if(event.oldVersion===0)db.createObjectStore('venues',{keyPath:'id'});
      // Leave legacy journals intact until the venue lock and signature checks succeed.
      db.createObjectStore('heads',{keyPath:'id'});
      db.createObjectStore('events',{keyPath:['id','position']})
        .createIndex('eventId',['id','entry.body.id'],{unique:true});
    };
    request.onblocked=()=>{blocked=true;reject(Error('Close the older Q-Star window before opening pickup groups.'));};
    request.onsuccess=()=>{
      const db=request.result;
      if(blocked){db.close();return;}
      db.onversionchange=()=>{db.close();opening=null;};
      db.onclose=()=>{opening=null;};
      resolve(db);
    };
    request.onerror=()=>reject(request.error);
  }).catch(error=>{opening=null;throw error;});
  return opening;
}
// A successful request can still be rolled back. Publish changes only on complete.
function stored(db,stores,mode,operation){
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(stores,mode,mode==='readwrite'?{durability:'strict'}:undefined);
    let failure;
    function guard(run){
      try{run();}catch(error){failure=error;tx.abort();}
    }
    function read(request,receive){
      request.onsuccess=()=>guard(()=>receive(request.result));
    }
    tx.oncomplete=()=>resolve();
    tx.onabort=()=>reject(failure||tx.error||Error('The pickup group storage transaction failed.'));
    guard(()=>operation(tx,read));
  });
}
export const currentPickupGroup=()=>active;
export async function savedPickupGroups(){
  let groups;
  await stored(await database(),'venues','readonly',(tx,read)=>{
    read(tx.objectStore('venues').getAll(),rows=>{groups=rows.map(({id,label,name})=>({id,label,name}));});
  });
  return groups;
}

const tables=['venues','heads','events'];
async function loadVenue(db,id){
  let record,head,events;
  await stored(db,tables,'readonly',(tx,read)=>{
    read(tx.objectStore('venues').get(id),value=>{record=value;});
    read(tx.objectStore('heads').get(id),value=>{head=value;});
    const range=IDBKeyRange.bound([id,0],[id,Number.MAX_SAFE_INTEGER]);
    read(tx.objectStore('events').getAll(range),rows=>{events=rows;});
  });
  if(record && (!record.identity?.privateKey || !record.identity.publicKey))throw Error('Saved pickup identity unavailable.');
  if(head){
    if(!record || 'journal' in record || head.length!==events.length || events.some((row,i)=>row.position!==i))
      throw Error('The stored Q-Star journal is incomplete.');
    return {record,head,journal:events.map(row=>row.entry)};
  }
  if(events.length || record && !Array.isArray(record.journal))throw Error('The stored Q-Star journal is missing a valid header.');
  return {record,journal:record?.journal??[]};
}

function appendEntry(db,id,participant,entry,position){
  return stored(db,['heads','events'],'readwrite',(tx,read)=>{
    const heads=tx.objectStore('heads');
    read(heads.get(id),head=>{
      if(head?.participant!==participant || head.length!==position)throw Error('Pickup history changed. Reopen the group.');
      tx.objectStore('events').add({id,position,entry});
      heads.put({id,participant,length:position+1});
    });
  });
}

// An origin-wide lock prevents two tabs from acting as the same requester.
async function claimVenue(id){
  if(!navigator.locks)throw Error('Open the group from a secure browser with Web Locks support.');
  return new Promise((resolve,reject)=>{
    const held=navigator.locks.request('max.qstar.'+id,{ifAvailable:true},lock=>{
      if(!lock)throw Error('The pickup group is already open in another tab.');
      return new Promise(release=>resolve(()=>{release();return held;}));
    });
    held.catch(reject);
  });
}
export async function openPickupGroup(id,label,name){
  if(active?.id===id)return active;
  if(active || changing)throw Error('Leave the active pickup group before opening another.');
  if(!id || !label.trim() || label.length>80 || !name.trim() || name.length>40)throw Error('Enter a group name and participant name.');
  changing=true;
  let release;
  try{
    release=await claimVenue(id);
    const db=await database();
    const {record:previous,head,journal}=await loadVenue(db,id);
    const record=previous??{id,label:label.trim(),name:name.trim()};
    let revision=0;
    const peer=await createQStarPeer({venueId:id,name:record.name,identity:record.identity,journal,
      append:(entry,position)=>appendEntry(db,id,peer.id,entry,position),onChange:()=>{revision++;}});
    if(head && head.participant!==peer.id)throw Error('Pickup group identity changed.');
    if(!head){
      // Move the verified v1 array and identity together, once, under the venue lock.
      await stored(db,tables,'readwrite',tx=>{
        const venues=tx.objectStore('venues'),events=tx.objectStore('events');
        const metadata={id,label:record.label,name:record.name,identity:peer.identity};
        if(previous)venues.put(metadata);else venues.add(metadata);
        tx.objectStore('heads').add({id,participant:peer.id,length:journal.length});
        journal.forEach((entry,position)=>events.add({id,position,entry}));
      });
    }
    const links=createQStarLinks(peer,globalThis,{venueLabel:record.label});
    let busy=false,error='';
    const timer=setInterval(async()=>{
      if(busy)return;
      busy=true;
      try{await peer.tick();}catch(failure){error=failure.message;}
      finally{busy=false;}
    },1000);
    let leaving;
    async function leave(){
      changing=true;active=null;
      clearInterval(timer);
      try{
        links.close();
        await peer.close();
      }finally{
        try{await release();}finally{changing=false;}
      }
    }
    active={id,label:record.label,peer,links,get revision(){return revision;},get error(){return error;},
      leave:()=>leaving??=leave()};
    return active;
  }catch(error){await release?.();throw error;}
  finally{changing=false;}
}
