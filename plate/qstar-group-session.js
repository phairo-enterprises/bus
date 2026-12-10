import {createQStarPeer} from './qstar-peer.js';
import {createQStarLinks} from './qstar-links.js';

let opening,active,starting=false;
function database(){
  if(!opening)opening=new Promise((resolve,reject)=>{
    const request=indexedDB.open('max.qstar.venues',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('venues',{keyPath:'id'});
    request.onsuccess=()=>{
      request.result.onversionchange=()=>{request.result.close();opening=null;};
      resolve(request.result);
    };
    request.onerror=()=>reject(request.error);
  }).catch(error=>{opening=null;throw error;});
  return opening;
}
async function stored(mode,operation){
  const db=await database();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('venues',mode),request=operation(tx.objectStore('venues'));
    tx.oncomplete=()=>resolve(request.result);
    tx.onabort=()=>reject(tx.error||Error('The pickup group could not be saved.'));
  });
}
export const currentPickupGroup=()=>active;
export const savedPickupGroups=()=>stored('readonly',s=>s.getAll());

// An origin-wide lock prevents two tabs from acting as the same requester.
async function claimVenue(id){
  if(!navigator.locks)throw Error('Open the group from a secure browser with Web Locks support.');
  return new Promise((resolve,reject)=>{
    navigator.locks.request('max.qstar.'+id,{ifAvailable:true},lock=>{
      if(!lock)throw Error('The pickup group is already open in another tab.');
      return new Promise(release=>resolve(release));
    }).catch(reject);
  });
}
export async function openPickupGroup(id,label,name){
  if(active?.id===id)return active;
  if(active || starting)throw Error('Leave the active pickup group before opening another.');
  if(!id || !label.trim() || label.length>80 || !name.trim() || name.length>40)throw Error('Enter a group name and participant name.');
  starting=true;
  let release;
  try{
    release=await claimVenue(id);
    const previous=await stored('readonly',s=>s.get(id));
    const record=previous??{id,label:label.trim(),name:name.trim()};
    let revision=0;
    async function persist(journal){
      record.journal=journal;
      if(record.identity)await stored('readwrite',s=>s.put(record));
    }
    const peer=await createQStarPeer({venueId:id,name:record.name,identity:record.identity,journal:record.journal,
      persist,onChange:()=>{revision++;}});
    record.identity=peer.identity;
    await persist(peer.snapshot());
    const links=createQStarLinks(peer,globalThis,{venueLabel:record.label});
    let busy=false,error='';
    const timer=setInterval(async()=>{
      if(busy)return;
      busy=true;
      try{await peer.tick();}catch(failure){error=failure.message;}
      finally{busy=false;}
    },1000);
    active={id,label:record.label,peer,links,get revision(){return revision;},get error(){return error;},
      async leave(){
        clearInterval(timer);
        try{links.close();await peer.close();}
        finally{active=null;release();}
      }};
    return active;
  }catch(error){release?.();throw error;}
  finally{starting=false;}
}
