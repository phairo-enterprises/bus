import {worldDatabaseTarget} from './spacetime-world.js';
import {addLightVote,decodeLightVotes,lightInk} from './light-votes.js';
import {recordNetworkReceipt} from './network-receipts.js';
import {playBudget} from './play-budget.js';

const batch=24,capacity=256,full=0xffffffff;
const inkOf=colors=>colors.reduce((ink,value,i)=>ink|(value<<(4*i)),0);
const colorsOf=ink=>[0,4,8,12].map(shift=>(ink>>shift)&15);
const validInk=ink=>Number.isInteger(ink)&&ink>=0&&ink<=65535&&colorsOf(ink).every(v=>v<=11);
function address(browser){
  const db=browser.location?worldDatabaseTarget(browser):null;
  return db?db.base+'/call/world_lighting':'/api/world/lighting';
}
async function requestLighting(browser,path,packet,signal){
  const direct=path.endsWith('/call/world_lighting'),data=JSON.stringify(packet);
  const body=direct?JSON.stringify([data]):data;
  const measurement={id:browser.crypto.randomUUID(),at:Date.now(),transport:direct?'spacetimedb':'http',
    operation:'world_lighting',requestBytes:new TextEncoder().encode(body).length,responseBytes:null,status:null};
  const started=recordNetworkReceipt(browser,{...measurement,outcome:'pending'}).catch(()=>{});
  let outcome='failed';
  try{
    const reply=await browser.fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},
      credentials:'omit',redirect:'error',cache:'no-store',signal,body});
    measurement.status=reply.status;
    const bytes=await reply.arrayBuffer();
    measurement.responseBytes=bytes.byteLength;
    if(!reply.ok)throw Error('Lighting service returned HTTP '+reply.status+'.');
    const encoded=JSON.parse(new TextDecoder().decode(bytes)),result=typeof encoded==='string'?JSON.parse(encoded):encoded;
    if(!result || !Array.isArray(result.tiles) || !Array.isArray(result.missing))throw Error(result?.error||'Invalid lighting receipt.');
    outcome='ok';return result;
  }finally{
    void started.then(()=>recordNetworkReceipt(browser,{...measurement,outcome})).catch(()=>{});
  }
}

export function createLightExchange({browser=globalThis,now=Date.now,endpoint=()=>address(browser),
    send=(path,packet,signal)=>requestLighting(browser,path,packet,signal),defer=(fn,ms)=>browser.setTimeout(fn,ms),
    cancel=id=>browser.clearTimeout(id)}={}){
  let path=endpoint(),mode='receive',timer=null,flight=null,retry=0,epoch=0;
  let cache=new Map(),pending=new Map(),reads=new Set(),checked=new Map(),local=new Map();
  let ticket=null,completed=null,assignment=null;
  const storeKey=()=> 'max.bounce.exchange.v1:'+path;
  const idOf=o=>o.id+'|'+o.revision+'|'+o.cycle+'|'+o.direction;
  function restore(){
    try{
      const data=JSON.parse(browser.localStorage.getItem(storeKey())||'null');
      if(!data)return;
      for(const row of data.tiles.slice(-capacity))if(typeof row.id==='string'&&validInk(row.ink))cache.set(row.id,row);
      for(const o of data.pending.slice(-capacity))if(typeof o.id==='string'&&validInk(o.ink))pending.set(idOf(o),o);
      ticket=data.ticket??null;completed=data.completed??null;assignment=data.assignment??null;
    }catch{}
  }
  function checkpoint(){
    try{browser.localStorage.setItem(storeKey(),JSON.stringify({tiles:[...cache.values()].slice(-capacity),
      pending:[...pending.values()],ticket,completed,assignment}));}catch{}
  }
  restore();
  browser.addEventListener?.('pagehide',checkpoint);
  function switchHost(){
    const next=endpoint();
    if(next===path)return;
    checkpoint();epoch++;flight?.controller.abort();flight=null;
    path=next;cache=new Map();pending=new Map();reads=new Set();checked=new Map();local=new Map();
    ticket=completed=assignment=null;retry=0;restore();
  }
  function schedule(){
    if(timer!==null || flight || mode==='off')return;
    if(!reads.size && !(mode==='contribute'&&pending.size))return;
    timer=defer(()=>{timer=null;void flush().catch(()=>{});},retry||400);
  }
  function lookup(id,revision){
    switchHost();
    const cached=local.get(id);
    if(cached && cached.revision===revision)return cached;
    const row=cache.get(id);
    const base=row?.revision===revision?row:null;
    const cycle=base?.cycle??0,additional=[];
    let directions=base?.directions??0;
    for(const o of pending.values())if(o.id===id && o.revision===revision && o.cycle===cycle && !(directions&(1<<o.direction))){
      directions=(directions|(1<<o.direction))>>>0;additional.push(o);
    }
    let ink=base?.ink??0;
    if(additional.length){
      let votes=base?.samples?decodeLightVotes(base.evidence):new Uint8Array(48);
      // Older hosts sent only the winning inks. One direction is recoverable
      // exactly; for larger legacy totals keep displaying the confirmed ink.
      if(!votes && base?.samples===1){
        votes=new Uint8Array(48);addLightVote(votes,base.ink);
      }
      if(votes){
        for(const o of additional)addLightVote(votes,o.ink);
        ink=lightInk(votes);
      }
    }
    if(!base&&!additional.length)return null;
    const tile={revision,cycle,quadrants:colorsOf(ink),directions,samples:(base?.samples??0)+additional.length,
      saturated:directions===full};
    if(local.size>=capacity)local.delete(local.keys().next().value);
    local.set(id,tile);return tile;
  }
  function see({plateId:id,revision,dynamic=false}){
    switchHost();
    if(mode==='off'||dynamic || typeof id!=='string')return;
    const last=checked.get(id);
    if(last?.until>now() && last.revision===revision)return;
    if(reads.size<capacity)reads.add(id);
    checked.set(id,{revision,until:last?.revision===revision?last.until:0});
    schedule();
  }
  function observe({plateId:id,revision,quadrants,direction,dynamic=false}){
    if(mode!=='contribute'||dynamic||typeof id!=='string'||typeof revision!=='string'||!Number.isInteger(direction)||
        direction<0||direction>31||!Array.isArray(quadrants)||quadrants.length!==4||
        !quadrants.every(v=>Number.isInteger(v)&&v>=0&&v<=11))return false;
    const row=lookup(id,revision);
    if((row?.directions??0)&(1<<direction) || pending.size>=capacity)return false;
    const o={id,revision,cycle:row?.cycle??0,direction,ink:inkOf(quadrants)};
    pending.set(idOf(o),o);local.delete(id);schedule();return true;
  }
  async function flush(quest=null){
    switchHost();
    if(mode==='off')return null;
    if(!quest && lightingTrafficHeld()){
      schedule();return null;
    }
    if(flight){
      await flight.promise;
      return quest?flush(quest):null;
    }
    const read=[...reads].slice(0,batch),observations=mode==='contribute'?[...pending.values()].slice(0,batch):[];
    if(!read.length&&!observations.length&&!quest)return null;
    if(timer!==null){cancel(timer);timer=null;}
    const serial=epoch,controller=new AbortController(),request={read,observations,evidence:true};
    if(ticket)request.ticket=ticket;
    if(quest)request.quest=quest;
    const timeout=defer(()=>controller.abort(),8000);
    const active={controller,promise:null};
    flight=active;
    active.promise=(async()=>{
      try{
        const receipt=await send(path,request,controller.signal);
        if(serial!==epoch)return null;
        for(const o of observations){pending.delete(idOf(o));local.delete(o.id);}
        for(const id of read){
          reads.delete(id);const revision=checked.get(id)?.revision;
          checked.delete(id);checked.set(id,{revision,until:now()+60000});
          if(checked.size>capacity)checked.delete(checked.keys().next().value);
        }
        for(const row of receipt.tiles){
          cache.delete(row.id);cache.set(row.id,row);local.delete(row.id);
          if(cache.size>capacity)cache.delete(cache.keys().next().value);
        }
        for(const id of receipt.missing){cache.delete(id);local.delete(id);}
        if(quest)assignment=receipt.assignment??null;
        if(receipt.completed){completed=receipt.completed;assignment=null;}
        retry=0;checkpoint();return receipt;
      }catch(error){
        if(serial===epoch){retry=Math.min(60000,Math.max(2000,retry*2));checkpoint();}
        throw error;
      }finally{
        cancel(timeout);
        if(flight===active){flight=null;schedule();}
      }
    })();
    return active.promise;
  }
  function setMode(value){
    if(!['off','receive','contribute'].includes(value)||value===mode)return;
    epoch++;mode=value;flight?.controller.abort();flight=null;
    if(timer!==null){cancel(timer);timer=null;}
    if(mode==='off')reads.clear();
    checkpoint();schedule();
  }
  function dispose(){setMode('off');checkpoint();browser.removeEventListener?.('pagehide',checkpoint);}
  return {see,lookup,observe,flush,setMode,dispose,get mode(){return mode;},
    get completed(){return completed;},get assignment(){return assignment;},
    async quest(position){
      switchHost();
      if(mode!=='contribute')throw Error('Select “Use and improve lighting” in Graphics settings to take a survey.');
      ticket??=browser.crypto.randomUUID();
      const result=await flush({x:Math.round(position.x),z:Math.round(position.z)});
      return result?.assignment??null;
    }};
}
let shared;
export function getLightExchange(){return shared??=createLightExchange();}
let holdUntil=-Infinity;
export function holdLightingTraffic(now){
  holdUntil=Math.max(holdUntil,now+500);
}
export function lightingTrafficHeld(){
  return performance.now()<holdUntil || playBudget().network;
}
