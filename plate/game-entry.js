// Only new guest entry uses the narrower alphabet. Older profiles and device
// saves still go through the original reader and the host's ownership check.
import {guestDisplayName} from './online-profile.js?v=courtyard-20261202-1';

export const entryNameHint='Enter a player name of 1–20 letters.';
export function entryName(raw) {
  if(typeof raw!=='string'||!/^\p{L}+$/u.test(raw.normalize('NFC')))return null;
  const name=guestDisplayName(raw);
  return name&&/^\p{L}+$/u.test(name)?name:null;
}
export function sameGuest(a,b) {
  const key=entryName(a)?.toLowerCase();
  return !!key&&key===entryName(b)?.toLowerCase();
}

export function entryDestinations(state,{shared,practice,race}){
  if(!state?.map?.worldFoundation || state.mapId!=='backup-strats' || state.mode!=='play')return [];
  const has=id=>state.devices.some(d=>d.id===id && d.availability==='playable');
  const items=[{id:'free',label:'World’s Fastest · Free spawn',short:'Free spawn'}];
  if(has('subgame-2') && (shared?race:practice&&has('drive-rat-race')))
    items.push({id:'rat',label:shared?'Rat Race cabinet':'Rat Race cabinet · Practice',short:'Rat Race'});
  return items;
}

// The keyboard owns Back and the text field. The live World owns admission.
// Cancelled pages must never open a cabinet from a late host reply.
export function openGameEntry(ctx,{world,shared,destinations,initialDestination,initialName,prepare,enter,back,phoneControl,report}){
  let pending=null;
  function select(){
    const items=destinations().map(item=>({...item,run:()=>ask(item)}));
    ctx.show({id:'entry-destinations',title:'Enter Game',back,
      description:shared?'Choose a destination on the shared host.':'Choose a destination for local play.',
      items:[...(items.length?items:[{id:'refresh',label:'Check destinations again',run:select}]),
        ...(phoneControl?[{id:'phone-control',code:'KeyP',label:'Connect to Phone',run:phoneControl}]:[])]});
  }
  function ask(item,initial=initialName){
    ctx.edit('Player name · Letters only · Enter to play',entryName(initial)??'',raw=>{
      const name=entryName(raw);
      if(!name)return report(entryNameHint);
      return start(item,name);
    },select);
  }
  function cancel(request){
    if(pending!==request)return;
    pending=null;
    if(shared)world.disconnect();
  }
  function failed(request,reason,resume=false){
    if(pending!==request)return;
    cancel(request);
    const {item,name}=request;
    ctx.show({id:'entry-declined',title:item.label,description:reason,back:()=>ask(item,name),
      items:[...(resume?[{id:'resume',label:'Resume saved position',short:'Resume',run:()=>start(item,name,true)}]:[]),
        {id:'name',label:'Edit player name',short:'Name',run:()=>ask(item,name)},
        {id:'destinations',label:'Choose destination',short:'Destinations',run:select}]});
  }
  async function open(request){
    if(pending!==request||request.opening)return;
    request.opening=true;
    let ready;
    try{
      ready=await prepare(request.item.id,request.name,shared);
      if(pending!==request || !request.current()){ready?.discard?.();cancel(request);return;}
      if(shared && !admitted(request,world.status()))throw Error('The shared connection changed. Join again.');
      // Closing the keyboard on success no longer owns a pending request.
      pending=null;
      enter(request.item.id,request.name,ready,shared);
    }catch(error){
      ready?.discard?.();
      if(request.current()){
        pending=request;
        failed(request,error.message);
      }else cancel(request);
    }
  }
  function admitted(request,status){
    return status.mode==='live' && status.connection==='connected' && sameGuest(request.name,status.name);
  }
  function refresh(){
    if(!pending || !shared || pending.joining || pending.opening)return;
    const status=world.status();
    if(admitted(pending,status))return open(pending);
    if(status.mode!=='joining')failed(pending,status.message||'The shared host could not confirm this seat.',status.canResume);
  }
  async function start(item,name,resume=false){
    if(pending)return;
    const request=pending={item,name,joining:shared};
    ctx.show({id:'entry-arrival',title:item.label,items:[],back:()=>ask(item,name),
      description:shared?'Waiting for the shared host to confirm the seat…':'Opening…',onClose:()=>cancel(request)});
    request.current=ctx.currentVisit();
    if(!request.current() || pending!==request)return cancel(request);
    if(!shared)return open(request);
    try{
      const reply=await world.join(name,{manual:true,resume});
      if(pending!==request)return;
      request.joining=false;
      if(reply.mode==='error')return failed(request,reply.message);
      return refresh();
    }catch(error){failed(request,error.message);}
  }
  const item=initialDestination && destinations().find(d=>d.id===initialDestination);
  if(item)ask(item);
  else select();
  return {refresh};
}
