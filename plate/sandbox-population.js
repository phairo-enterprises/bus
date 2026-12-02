import {plateFloorAt} from './tectonic-plates.js?v=void-20261202-1';
import {readPopulationSupport} from './courtyard-stream.js';

const prefix='max.sandbox.v1.', humans=100, bots=1000, nearbyLimit=8;
const regionSize=1024, vicinity=880, clearance=100;
const mix=n=>{n=Math.imul(n^n>>>16,0x21f0aaad);n=Math.imul(n^n>>>15,0x735a2d97);return (n^n>>>15)>>>0;};
const humanName=n=>'H'+String(n+1).padStart(3,'0');
const botName=n=>'B'+String(n+1).padStart(4,'0');
const cell=(x,z)=>Math.floor(x/regionSize)+','+Math.floor(z/regionSize);
const triangle=(t,span)=>{const p=t%(2*span);return p<span?p:span*2-p;};
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));

function makeRegister(seed){
  // Shuffle 1,000 slots once. Ten belong to each human irrespective of where
  // a bot travels. Public IDs and physical neighbours do not reveal ownership.
  const owners=Array.from({length:bots},(_,i)=>Math.floor(i/10));
  for(let i=bots-1;i>0;i--){const j=mix(seed+i)%(i+1);[owners[i],owners[j]]=[owners[j],owners[i]];}
  return owners;
}

export function createSandboxPopulation(browser=globalThis){
  let storage;try{storage=browser.localStorage;}catch{}
  const read=(key,defaultValue)=>{try{return JSON.parse(storage.getItem(prefix+key))??defaultValue;}catch{return defaultValue;}};
  const write=(key,value)=>{try{storage.setItem(prefix+key,JSON.stringify(value));return true;}catch{return false;}};
  const random=()=>{const buffer=new Uint32Array(1);return (browser.crypto??globalThis.crypto).getRandomValues(buffer)[0];};
  let seed=read('seed',null);if(!Number.isInteger(seed)){seed=random();if(!write('seed',seed))storage=null;}
  const owners=makeRegister(seed);
  let state=read('economy',null)??{credits:10,reserve:10000,locked:0,reveals:{},misses:{},observed:{},receipts:[],sequence:0};
  let activeClock=Number(read('clock',0))||0,lastFlush=activeClock,source=null,index=new Map(),entries=[];
  let nearest=[],previousCell,previousFrame=-Infinity,lastSeen=new Set(),onlineHumans=1,knownBots=0;
  const witnessed=new Map(),regions=new Map();
  let coveredHumans=new Set(),coveredBots=new Set(),lastNetwork='';
  function checkpoint(){
    if(activeClock>lastFlush){write('clock',Math.max(activeClock,Number(read('clock',0))||0));lastFlush=activeClock;}
  }
  browser.addEventListener?.('pagehide',checkpoint);
  let db;
  function serial(fn){
    if(browser.navigator?.locks)return browser.navigator.locks.request(prefix+'economy',fn);
    if(!storage || !browser.indexedDB)return fn();
    // Browsers without Web Locks still serialize purchases across tabs.
    db??=new Promise((resolve,reject)=>{
      const req=browser.indexedDB.open('max-sandbox-writer',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('turn');
      req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
    });
    return db.then(store=>new Promise((resolve,reject)=>{
      const tx=store.transaction('turn','readwrite');let result;
      const req=tx.objectStore('turn').get(0);
      req.onsuccess=()=>{try{result=fn();}catch(error){tx.abort();reject(error);}};
      tx.oncomplete=()=>resolve(result);tx.onabort=()=>reject(tx.error);
    }));
  }
  let settlement=null,supportSpace;
  function elapsed(steps=1){
    const previous=activeClock;activeClock+=steps;
    if(activeClock-lastFlush>=1800)checkpoint();
    // One clearance per ten active seconds. A distant bot looks up the actual
    // authored support under its route and sells the survey to a second bot.
    // No off-screen entity needs a per-frame movement or pathfinding call.
    if(entries.length && !settlement && Math.floor(activeClock/1200)>Math.floor(previous/1200)){
      const epoch=Math.floor(activeClock/1200),seller=mix(seed+epoch)%bots,buyer=(seller+1+mix(seed^epoch)%999)%bots;
      const bot=entries[humans-1+seller];
      const support=supportSpace?.residentSupport?.get(bot.home.id) ??
        (bot.home.owner?readPopulationSupport(bot.home):bot.home);
      const settle=ground=>serial(()=>{
        state=read('economy',state);
        if(!ground || (state.workEpoch??0)>=epoch)return;
        const p=position(bot,null,ground);
        const firm=state.firms??={},from=firm[buyer]??10,to=firm[seller]??10;
        state.workEpoch=epoch;
        if(from>0 && !coveredBots.has(seller) && !coveredBots.has(buyer)){
          firm[buyer]=from-1;firm[seller]=to+1;state.tasks=(state.tasks??0)+1;
          state.survey={from:botName(buyer),to:botName(seller),plate:bot.home.id,
            x:p.x,y:Math.round(p.y),z:p.z,price:1};
        }
        write('economy',state);
      });
      settlement=Promise.resolve(support?.then?support.then(settle):settle(support)).catch(()=>{}).finally(()=>{settlement=null;});
    }
  }
  function arrange(map){
    source=map.space.populationSites??map.space.plates;index=new Map();entries=[];regions.clear();
    const grounds=source.filter(p=>p.maxX-p.minX>=70 && p.maxZ-p.minZ>=70 &&
      p.maxX-p.minX<=2900 && p.maxZ-p.minZ<=2900 && !p.workshop);
    if(!grounds.length)return;
    for(let i=0;i<humans-1+bots;i++){
      const isHuman=i<humans-1, ordinal=isHuman?i+1:i-(humans-1);
      const hash=mix(seed+i), home=grounds[i<4 || i>=99 && i<105?0:hash%grounds.length];
      const spanX=Math.min(180,Math.floor((home.maxX-home.minX-28)/2));
      const spanZ=Math.min(140,Math.floor((home.maxZ-home.minZ-28)/2));
      const x=home.minX+14+hash%Math.max(1,Math.floor(home.maxX-home.minX-28-spanX));
      const z=home.minZ+14+mix(hash)%Math.max(1,Math.floor(home.maxZ-home.minZ-28-spanZ));
      const entry={id:'sandbox-'+(isHuman?humanName(ordinal):botName(ordinal)),ordinal,isHuman,home,x,z,spanX,spanZ,phase:hash%65536};
      entries.push(entry);
      const region=home.region??home.id;
      let group=regions.get(region);
      if(!group){group={id:'sandbox-area-'+region,region,home,people:[],bots:[]};regions.set(region,group);}
      (isHuman?group.people:group.bots).push(ordinal);
      const key=cell(x,z);if(!index.has(key))index.set(key,[]);index.get(key).push(entry);
    }
    previousFrame=-Infinity;
  }
  function coveredSlots(peers){
    const records=peers.filter(p=>p.kind==='player' || p.kind==='strawman' || p.kind==='bot');
    const key=records.map(p=>p.kind+':'+p.id).sort().join('|');
    if(key===lastNetwork)return;
    lastNetwork=key;coveredHumans=new Set();coveredBots=new Set();
    for(const p of records.sort((a,b)=>String(a.id).localeCompare(String(b.id)))){
      const bot=p.kind==='bot', pool=bot?coveredBots:coveredHumans, n=bot?bots:humans-1;
      if(pool.size===n)continue;
      const h=Array.from(String(p.id)).reduce((h,c)=>Math.imul(h,31)+c.charCodeAt(0)|0,0);
      let idx=mix(h)%n+(bot?0:1);
      while(pool.has(idx))idx=bot?(idx+1)%n:idx%n+1;
      pool.add(idx);
    }
    onlineHumans=1+coveredHumans.size;knownBots=coveredBots.size;
  }
  function position(e,actor,ground=supportSpace?.residentSupport?.get(e.home.id)??e.home){
    const t=e.phase+Math.floor(activeClock/2);
    let x=e.x+triangle(t,e.spanX),z=e.z+triangle(Math.floor(t/2),e.spanZ);
    const dx=actor?x-actor.x:0,dz=actor?z-actor.z:0,len=Math.max(Math.abs(dx),Math.abs(dz),1);
    if(actor && len<clearance*2){
      const distance=clearance*2-len;
      x=clamp(x+Math.round((dx||1)*distance/len),e.home.minX+12,e.home.maxX-12);
      z=clamp(z+Math.round(dz*distance/len),e.home.minZ+12,e.home.maxZ-12);
    }
    return {x,y:plateFloorAt(ground,x,z),z};
  }
  function view(map,actor,peers=[]){
    supportSpace=map.space;
    if((map.space.populationSites??map.space.plates)!==source)arrange(map);
    coveredSlots(peers);
    const key=cell(actor.x,actor.z);
    if(key!==previousCell || activeClock-previousFrame>=24){
      previousCell=key;previousFrame=activeClock;nearest=[];
      const bx=Math.floor(actor.x/regionSize),bz=Math.floor(actor.z/regionSize);
      for(let ix=bx-2;ix<=bx+2;ix++)for(let iz=bz-2;iz<=bz+2;iz++)
        for(const e of index.get(ix+','+iz)??[]){
          const d=(e.x-actor.x)**2+(e.z-actor.z)**2;
          if(d<=(vicinity+250)**2)nearest.push({e,d});
        }
      nearest.sort((a,b)=>a.d-b.d);
    }
    const radius2=vicinity**2, realNearby=peers.filter(p=>(p.x-actor.x)**2+(p.z-actor.z)**2+(p.y-actor.y)**2<=radius2);
    const local=[],limit=Math.max(0,nearbyLimit-realNearby.length);
    lastSeen=new Set();
    for(const {e} of nearest){
      if(local.length>=limit)break;
      if(e.isHuman?coveredHumans.has(e.ordinal):coveredBots.has(e.ordinal))continue;
      const p=position(e,actor),d=(p.x-actor.x)**2+(p.z-actor.z)**2+(p.y-actor.y)**2;
      if(d>radius2 || d<clearance**2 || realNearby.some(r=>(r.x-p.x)**2+(r.z-p.z)**2+(r.y-p.y)**2<200**2))continue;
      const name=e.isHuman?humanName(e.ordinal):botName(e.ordinal);
      local.push({...p,id:e.id,kind:'approximation',approximate:true,bot:!e.isHuman,name:name+' · Local approximation',ordinal:e.ordinal});
      if(!e.isHuman){lastSeen.add(e.ordinal);witnessed.set(e.ordinal,{tick:activeClock,x:p.x,y:Math.round(p.y),z:p.z});}
    }
    return local;
  }
  function far(actor,peers){
    const summary=[];
    for(const group of regions.values()){
      const p=group.home,x=Math.round((p.minX+p.maxX)/2),z=Math.round((p.minZ+p.maxZ)/2),
        y=plateFloorAt(supportSpace?.residentSupport?.get(p.id)??p,x,z);
      const distance=(actor.x-x)**2+(actor.y-y)**2+(actor.z-z)**2;
      if(distance<(vicinity+250)**2 || peers.some(peer=>(peer.x-x)**2+(peer.z-z)**2+(peer.y-y)**2<vicinity**2))continue;
      const people=group.people.length-(coveredHumans.size?group.people.filter(id=>coveredHumans.has(id)).length:0);
      const botCount=group.bots.length-(coveredBots.size?group.bots.filter(id=>coveredBots.has(id)).length:0);
      if(people+botCount)summary.push({id:group.id,kind:'localRegion',name:group.region,x,y,z,people,bots:botCount,distance});
    }
    return summary.sort((a,b)=>a.distance-b.distance).slice(0,8);
  }
  function counts(){return {people:humans,bots,networkPeople:onlineHumans-1,localPeople:humans-onlineHumans,
    networkBots:knownBots,localBots:bots-knownBots,renderLimit:nearbyLimit,nearbyBots:[...lastSeen],clock:activeClock};}
  function clue(bot){return {group:Math.floor(owners[bot]/10),lane:owners[bot]%10};}
  function briefing(bot){
    const e=state.observed[bot],c=clue(bot),owner=state.reveals[bot];
    return {bot:botName(bot),recorded:!!e,clue:'Assignment register '+(c.group+1)+' of 10',
      trace:e?'Assignment signature '+(c.lane+1)+' of 10':'',owner:owner==null?'':humanName(owner),
      fee:1+Math.min(3,state.misses[bot]??0)};
  }
  async function transact(bot,human,observe){
    const perform=()=>{
      const previous=read('economy',state);
      state={...previous,reveals:{...previous.reveals},misses:{...previous.misses},observed:{...previous.observed},receipts:[...previous.receipts]};
      if(!Number.isSafeInteger(bot)||bot<0||bot>=bots||coveredBots.has(bot))return 'Local bot unavailable.';
      const balance=state.credits,prior=state.locked;
      let event;
      if(observe){
        const witness=witnessed.get(bot);
        if(!witness || activeClock-witness.tick>1200)return 'Approach this bot to record its assignment signature.';
        if(state.observed[bot])return 'Signature already recorded.';
        if(state.reserve<1)return 'The local investigation reserve is empty.';
        state.observed[bot]=witness;state.reserve--;state.credits++;event='Field observation';
      } else {
        if(!Number.isInteger(human)||human<0||human>=humans || state.reveals[bot]!=null)return 'No unresolved assignment selected.';
        const fee=briefing(bot).fee;if(state.credits<fee)return 'Insufficient sandbox credits.';
        state.credits-=fee;state.reserve+=fee;
        if(owners[bot]===human){
          state.reveals[bot]=human;
          const bounty=Math.min(10,state.reserve);state.locked+=bounty;state.reserve-=bounty;
          event='Confirmed '+humanName(human);
        } else {state.misses[bot]=(state.misses[bot]??0)+1;event='Unconfirmed '+humanName(human);}
      }
      const receipt={n:++state.sequence,bot:botName(bot),event,credits:state.credits-balance,locked:state.locked-prior};
      state.receipts.push(receipt);
      if(storage&&!write('economy',state)){state=previous;return 'Device storage is full. No credits were transferred.';}
      return receipt.bot+' · '+event;
    };
    try{return await serial(perform);}catch{return 'The local register is busy. No receipt was confirmed.';}
  }
  function economy(){state=read('economy',state);return {credits:state.credits,locked:state.locked,reserve:state.reserve,
    persistent:!!storage,revealed:Object.keys(state.reveals).length,receipts:state.receipts.slice(-12).reverse(),tasks:state.tasks??0,survey:state.survey};}
  return {elapsed,view,far,counts,briefing,economy,transact,seed,checkpoint};
}
