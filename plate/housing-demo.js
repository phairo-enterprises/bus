import {compileMovement,PLATE_HZ,PLATE_SCALE,spawnPlateBody} from './plate-movement.js?v=void-20261202-1';
import {plateAt,plateFloorAtFixed} from './tectonic-plates.js';
import {createFurnitureEconomy} from './furniture-economy.js';
import {FURNITURE_MOVEMENT_RULES,carryFurnitureRider,furnitureFoundation,furnitureRoute,moveFurniture,stepFurnitureCarrier} from './furniture-movement.js';

// All durations are local simulation ticks. Closing the game or joining a live
// world never earns sales or transport distance while nobody runs the demo.
export const HOUSING_DEMO_RULES=Object.freeze({
  firstWave:4, homeWidth:52, homeDepth:44, buildDelay:30, deliveryInterval:PLATE_HZ*8,
  editionInterval:PLATE_HZ*40, checkpointInterval:PLATE_HZ*2, maxCatchupTicks:PLATE_HZ*2,
  piecesPerResident:2, licensePrice:0, salePrice:1, cause:'Courtyard workshops'
});
const saveKey='max.sandbox.housing.v1', admission=saveKey+'.online.', writerKey=saveKey+'.writer';
const player='local-player', courier=compileMovement({id:'courier',name:'Walking courier',
  script:[['stride',12],['gravity',3]]});
const botId=n=>'sandbox-B'+String(n+1).padStart(4,'0');
const integer=n=>Number.isSafeInteger(n);
const validId=id=>typeof id==='string' && /^[A-Za-z0-9_.:-]{1,100}$/.test(id);
const homeId=id=>'home-'+id;
const pixels=body=>({x:Math.floor(body.x/PLATE_SCALE),y:Math.floor(body.y/PLATE_SCALE),z:Math.floor(body.z/PLATE_SCALE)});

// Older browsers serialize lease acquisition in one IndexedDB read/write
// transaction. A suspended writer checks its deadline before every tick and
// checkpoint. Its expired lease cannot overwrite the successor's save.
function fallbackLocks(browser,storage,owner,onLost){
  const ttl=120000,held=new Map();
  let connection,stopped=false,databaseUnavailable=false;
  const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  function reserve(name,release=false){
    const now=Date.now(),next={owner,until:now+ttl},key='max.housing.lease.'+name;
    function claim(previous,write){
      if(release){if(previous?.owner===owner)write(null);return 0;}
      if(previous && previous.owner!==owner && previous.until>now &&
        storage.getItem(key+'.retired')!==previous.owner)return 0;
      write(next);return next.until;
    }
    if(!browser.indexedDB || databaseUnavailable){
      // Storage-only environments use a fenced lease as the last available
      // coordination mechanism. Recheck its owner before every save.
      let prior;try{prior=JSON.parse(storage.getItem(key));}catch{}
      return Promise.resolve(claim(prior,row=>row?storage.setItem(key,JSON.stringify(row)):storage.removeItem(key)));
    }
    connection??=new Promise((resolve,reject)=>{
      const open=browser.indexedDB.open('max-housing-leases',1);
      open.onupgradeneeded=()=>open.result.createObjectStore('leases');
      open.onsuccess=()=>resolve(open.result);open.onerror=()=>reject(open.error);
    });
    return connection.catch(()=>{databaseUnavailable=true;return null;}).then(db=>!db?reserve(name,release):new Promise((resolve,reject)=>{
      const tx=db.transaction('leases','readwrite'),store=tx.objectStore('leases'),get=store.get(name);let until=0;
      get.onsuccess=()=>{until=claim(get.result,row=>row?store.put(row,name):store.delete(name));};
      tx.oncomplete=()=>resolve(until);tx.onabort=()=>reject(tx.error);
    }));
  }
  function owns(name){
    if(!held.has(name) || held.get(name)<=Date.now())return false;
    if(browser.indexedDB && !databaseUnavailable)return true;
    try{return JSON.parse(storage.getItem('max.housing.lease.'+name))?.owner===owner;}catch{return false;}
  }
  async function request(name,options,task){
    if(typeof options==='function'){task=options;options={};}
    let until;
    while(!stopped){
      until=await reserve(name);
      if(until)break;
      if(options.ifAvailable)return task(null);
      await pause(350);
    }
    if(!until)return;
    const retiredKey='max.housing.lease.'+name+'.retired';
    if(storage.getItem(retiredKey)===owner)storage.removeItem(retiredKey);
    held.set(name,until);
    const renew=setInterval(async()=>{
      if(!held.has(name))return;
      try{
        const expires=await reserve(name);
        if(expires && held.has(name))held.set(name,expires);
        else if(!expires && held.delete(name))onLost(name);
      }catch{if(held.delete(name))onLost(name);}
    },ttl/4);
    try{return await task({name});}
    finally{clearInterval(renew);held.delete(name);await reserve(name,true);}
  }
  function retire(name){
    // Synchronous handoff survives navigation before the final IndexedDB
    // transaction can run. A successor still acquires the actual lease in IDB.
    if(held.delete(name))try{storage.setItem('max.housing.lease.'+name+'.retired',owner);}catch{}
  }
  return {request,owns,retire,destroy(){stopped=true;}};
}

export function createHousingDemo(browser=globalThis,options={}){
  const rules={...HOUSING_DEMO_RULES,...options.rules};
  for(const key of ['firstWave','homeWidth','homeDepth','buildDelay','deliveryInterval','editionInterval',
    'checkpointInterval','maxCatchupTicks','piecesPerResident']){
    if(!integer(rules[key]) || rules[key]<1)throw new RangeError('Invalid housing rule '+key);
  }
  for(const key of ['licensePrice','salePrice']){
    if(!integer(rules[key]) || rules[key]<0)throw new RangeError('Invalid housing price '+key);
  }
  const token=browser.crypto?.randomUUID?.()??Math.random().toString(36).slice(2);
  const presence=admission+token;
  let storage,readOnly=false;
  try{
    storage=browser.localStorage;
    const prior=storage?.getItem(saveKey);
    if(storage)try{
      const probe=saveKey+'.probe.'+token;storage.setItem(probe,'1');storage.removeItem?.(probe);
    }catch{if(prior)readOnly=true;else storage=null;}
  }catch{storage=null;}
  function legacyLocks(){
    return storage && browser.addEventListener?fallbackLocks(browser,storage,token,name=>{
      if(name===writerKey){yieldWriter();requestWriter();}
      if(name===presence){releasePresence?.();markPresent();}
    }):null;
  }
  let locks=storage?(browser.navigator?.locks??legacyLocks()):null;
  let map,ground,terrain,baseFloor=0,model,economy,itemIds=[],playerJob,cache,dirty=false,broken=false,disposed=false;
  let writer=!locks,online=false,hidden=false,remoteFrozen=false,lastAudit=0,ticket=0;
  let leaveAdmission,resuming=false,resumeId=0;
  let releaseWriter,releasePresence,unwritable=readOnly;
  let byCarrier=new Map();
  let fundedPlots=[],installedPlots=[];
  const frozen=()=>online || remoteFrozen || resuming;
  const ownsWriter=()=>writer && (!locks?.owns || locks.owns(writerKey));
  const canAdvance=()=>Boolean(ownsWriter() && !hidden && !disposed && !frozen() && !broken && !unwritable);

  function refreshOrders(){
    const items=economy.snapshot().items;
    itemIds=items.map(i=>i.id);byCarrier=new Map();playerJob=null;
    for(const i of items)if(i.delivery && !byCarrier.has(i.delivery.carrierId)){
      byCarrier.set(i.delivery.carrierId,i.id);
      if(i.delivery.carrierId===player)playerJob=i.id;
    }
  }
  function load(){
    let saved;
    try{const text=storage?.getItem(saveKey);if(text) saved=JSON.parse(text);}catch{broken=true;return;}
    if(saved && (saved.version!==1 || !integer(saved.clock) || saved.clock<0 ||
        !Array.isArray(saved.homes) || !Array.isArray(saved.residents) || !saved.economy)){
      broken=true;return;
    }
    if(saved?.residents.some(r=>!r || !validId(r.id) || !integer(r.ordinal) || !r.body ||
      ![r.body.x,r.body.y,r.body.z].every(integer)) ||
      saved?.homes.some(h=>!h || !validId(h.ownerId) || h.id!==homeId(h.ownerId) ||
      ![h.x,h.y,h.z,h.width,h.depth].every(integer) || typeof h.subscriptionId!=='string')){
      broken=true;return;
    }
    model=saved??{version:1,clock:0,homes:[],residents:[],issuedAt:0,offer:0};
    try{economy=createFurnitureEconomy(saved?.economy,options.economyRules);}catch{broken=true;return;}
    delete model.economy;
    if(!integer(model.issuedAt) || !integer(model.offer) ||
      new Set(model.homes.map(h=>h.id)).size!==model.homes.length ||
      new Set(model.residents.map(r=>r.id)).size!==model.residents.length ||
      model.residents.some(r=>r.id!==botId(r.ordinal) || !integer(r.deliveries) || r.deliveries<0 ||
        r.homeId!==floorHome(r.id)?.id || !economy.account(r.id)) ||
      model.homes.some(h=>!economy.account(h.ownerId) || h.width<=0 || h.depth<=0)){
      broken=true;return;
    }
    refreshOrders();cache=null;dirty=false;
    if(ground)install();
  }
  function checkpoint(){
    if(!storage || !ownsWriter() || !model || !dirty || broken || unwritable)return;
    try{storage.setItem(saveKey,JSON.stringify({...model,economy:economy.snapshot()}));dirty=false;}
    catch{unwritable=true;cache=null;}
  }
  function groundAt(x,z){
    const p=terrain && plateAt(terrain,x,z);
    return p?plateFloorAtFixed(p,x,z,1):null;
  }
  function geometry(){
    if(!map || !model)return;
    const rows=model.homes.map(h=>({id:h.id,x:h.x,z:h.z,minX:h.x-h.width/2,maxX:h.x+h.width/2,
      minZ:h.z-h.depth/2,maxZ:h.z+h.depth/2,floor:h.y,thickness:2,hp:1}));
    installedPlots=[];
    const grounds=map.space.plates;
    for(const plot of fundedPlots){
      const parent=grounds.find(p=>p.id===plot.site);if(!parent)continue;
      const x=parent.minX+plot.offsetX,z=parent.minZ+plot.offsetZ;
      const floor=plateFloorAtFixed(parent,x,z,1)-4;
      installedPlots.push({...plot,x,z,floor,minX:x-plot.width/2,maxX:x+plot.width/2,
        minZ:z-plot.depth/2,maxZ:z+plot.depth/2,thickness:4,hp:1});
    }
    const housingPlates=rows.concat(installedPlots,itemIds.map(id=>furnitureFoundation(economy.item(id),map)).filter(Boolean));
    Object.defineProperty(map.space,'housingPlates',{value:housingPlates,configurable:true,enumerable:false});
  }
  function setHome(id,slot){
    const width=ground.maxX-ground.minX,depth=ground.maxZ-ground.minZ;
    // One open aisle on the founder plate gives all first-wave deliveries a
    // connected physical route. Further claims occupy the next row.
    const cols=rules.firstWave+1;
    const x=Math.round(ground.minX+width*(0.28+0.46*((slot%cols)/Math.max(1,cols-1))));
    const z=Math.round(ground.minZ+depth*0.77-Math.floor(slot/cols)*(rules.homeDepth+10));
    const y=groundAt(x,z);
    if(y===null || z-rules.homeDepth/2<=ground.minZ || x+rules.homeWidth/2>ground.maxX)return null;
    const h={id:homeId(id),ownerId:id,subscriptionId:homeId(id),x,y,z,width:rules.homeWidth,depth:rules.homeDepth};
    model.homes.push(h);economy.enroll(id);dirty=true;return h;
  }
  function install(){
    if(!model || broken || !ground)return;
    if(!model.homes.length && canAdvance()){
      for(let n=0;n<rules.firstWave;n++){
        const id=botId(n),h=setHome(id,n);
        if(!h)break;
        if(n)h.subscriptionId=n%2?homeId(botId(0)):rules.cause;
        const body=spawnPlateBody(h.x,h.y,map);
        body.z=h.z*PLATE_SCALE;body.grounded=true;
        model.residents.push({id,ordinal:n,body,homeId:h.id,activity:'At home',deliveries:0});
      }
      checkpoint();
    }
    geometry();cache=null;
  }
  function attach(next){
    if(!next?.space?.plates?.length)return;
    if(map===next && terrain?.space.plates===next.space.plates)return;
    if(map?.space && map!==next)delete map.space.housingPlates;
    map=next;terrain={space:{plates:next.space.plates}};
    ground=map.space.plates.find(p=>p.id==='backup-strats')??map.space.plates[0];baseFloor=ground.floor;install();
  }
  function detach(){
    if(map?.space)delete map.space.housingPlates;
    map=null;ground=null;cache=null;
  }
  function setFundedPlots(plots){
    if(plots===fundedPlots)return;
    fundedPlots=plots;geometry();cache=null;
  }
  function floorHome(id){return model.homes.find(h=>h.ownerId===id);}
  function claimHome(id){
    if(!canAdvance() || !validId(id) || !ground)return null;
    const h=floorHome(id)??setHome(id,model.homes.length);
    if(h){geometry();checkpoint();cache=null;}
    return h?.id??null;
  }
  function subscribe(id,target){
    if(!canAdvance() || !model || typeof target!=='string' || !target.trim() || target.trim().length>128)return false;
    const h=floorHome(id);if(!h)return false;
    h.subscriptionId=target.trim();dirty=true;checkpoint();cache=null;return true;
  }
  function transact(callback){
    if(!canAdvance() || !ground)throw Error('The local housing save is paused or open in another tab.');
    try{return callback(economy);}
    finally{dirty=true;refreshOrders();geometry();checkpoint();cache=null;}
  }
  function licenseWave(){
    const pieces=economy.snapshot().items;
    for(const r of model.residents){
      const a=economy.account(r.id);
      if(a.license!==economy.edition)economy.license(r.id,rules.licensePrice);
      if(model.clock%rules.editionInterval<rules.buildDelay)continue;
      if(pieces.filter(p=>p.id.startsWith('made-'+r.id+'-')).length>=rules.piecesPerResident)continue;
      const id='made-'+r.id+'-'+economy.edition,h=floorHome(r.id);
      if(h && !economy.item(id)){
        const offset=pieces.some(p=>p.id.startsWith('made-'+r.id+'-'))?9:-9;
        const kind=['chair','table','bench','chair'][r.ordinal%4];
        economy.build(r.id,{id,kind,plateId:'plate-'+id,x:h.x+offset,z:h.z});
      }
    }
    refreshOrders();geometry();
  }
  function offerSales(){
    const residents=model.residents;
    if(residents.length<2)return;
    const all=economy.snapshot().items;
    for(const [n,r] of residents.entries()){
      if(byCarrier.has(r.id))continue;
      const owned=all.filter(i=>i.ownerId===r.id && i.holderId===r.id && !i.delivery && i.id.startsWith('made-'));
      if(!owned.length)continue;
      const buyer=residents[(n+1)%residents.length],home=floorHome(buyer.id);
      const item=owned[(model.offer??0)%owned.length];
      const offset=8*((n%3)-1);
      economy.order(item.id,r.id,{buyerId:buyer.id,carrierId:r.id,price:rules.salePrice,x:home.x+offset,z:home.z});
    }
    model.offer=(model.offer??0)+1;refreshOrders();
  }
  function pushItem(item,carrierId,sample,rider){
    const plates=map.space.housingPlates,index=plates?.findIndex(p=>p.furnitureId===item.id)??-1;
    const before=plates?.[index];
    if(!moveFurniture(economy,item.id,carrierId,sample))return false;
    const moved=economy.item(item.id);
    if(before && before.x===moved.plateX && before.z===moved.plateZ)return true;
    const after=furnitureFoundation(moved,map);
    if(index<0 || !after){geometry();return true;}
    plates[index]=after;
    if(before && after && (before.x!==after.x || before.z!==after.z)){
      carryFurnitureRider(map,rider,before,after);
      for(const resident of model.residents)if(resident.id!==carrierId)carryFurnitureRider(map,resident.body,before,after);
    }
    return true;
  }
  function moveResident(resident,itemId,rider){
    const body=resident.body,item=itemId?economy.item(itemId):null,route=furnitureRoute(item);
    if(item && !route && economy.settle(item.id)){
      resident.deliveries++;resident.activity='Delivered';refreshOrders();dirty=true;checkpoint();return;
    }
    const p=pixels(body),home=floorHome(resident.id),from=route?.from??home;
    const inReach=route && (p.x-from.x)**2+(p.z-from.z)**2<=(FURNITURE_MOVEMENT_RULES.contactDistance-3)**2;
    const dx=inReach?route.target.x-from.x:from.x-p.x,dz=inReach?route.target.z-from.z:from.z-p.z;
    resident.activity=route?(inReach?(route.leg==='plate'?'Moving the furniture plate':'Carrying furniture'):'Walking to pickup'):
      (Math.abs(dx)>2 || Math.abs(dz)>2?'Returning home':'At home');
    if(!route && resident.activity==='At home')return;
    const input={right:dx>0,left:dx<0,forward:dz<0,backward:dz>0};
    const sample=stepFurnitureCarrier(body,input,courier,map,map.space.width*PLATE_SCALE,false,null,model.clock,model.clock);
    if(inReach && sample)pushItem(item,resident.id,sample,rider);
  }
  function haulStep(sample){
    if(!canAdvance() || !playerJob || !sample)return false;
    if(!pushItem(economy.item(playerJob),player,sample,null))return false;
    if(!furnitureRoute(economy.item(playerJob)) && economy.settle(playerJob))refreshOrders();
    dirty=true;cache=null;return true;
  }
  function advance(count=1,rider=null){
    if(remoteFrozen && !online && Date.now()>lastAudit+4000)auditAdmissions();
    if(!ground || !canAdvance() || !integer(count) || count<=0)return;
    if(!model.homes.length)install();
    for(let n=0;n<Math.min(count,rules.maxCatchupTicks);n++){
      model.clock++;dirty=true;
      if(model.clock-model.issuedAt>=rules.editionInterval){economy.issue();model.issuedAt=model.clock;}
      const phase=model.clock%rules.editionInterval;
      if(phase===1 || phase===rules.buildDelay)licenseWave();
      if(model.clock===rules.buildDelay+1 || model.clock%rules.deliveryInterval===0)offerSales();
      for(const r of model.residents)moveResident(r,byCarrier.get(r.id),rider);
      if(model.clock%rules.checkpointInterval===0)checkpoint();
    }
    cache=null;
  }
  function view(){
    if(cache)return cache;
    const state=economy?.snapshot()??{accounts:[],items:[],edition:1,sales:0,treasury:0};
    return cache={clock:model?.clock??0,frozen:frozen(),writable:canAdvance(),persistent:Boolean(storage)&&!unwritable,fundedPlots:installedPlots,
      storageStatus:broken?'The saved household could not be read. Its previous data is preserved.':
        unwritable?'The housing save is read-only.':!storage?'Session-only housing.':'',
      homes:model?.homes.map(h=>({...h}))??[], residents:model?.residents.map(r=>({...pixels(r.body),
        id:r.id,ordinal:r.ordinal,name:r.id.slice(8),kind:'approximation',approximate:true,bot:true,
        homeId:r.homeId,activity:r.activity,deliveries:r.deliveries}))??[],
      furniture:state.items.map(i=>({...i,y:groundAt(i.x,i.z)??baseFloor,
        plateY:groundAt(i.plateX,i.plateZ)??baseFloor,secondhand:economy.isSecondhand(i.id)})),
      deliveries:state.sales,economy:state};
  }
  function markers(){
    const active=[];
    if(locks && storage)try{for(let i=0;i<storage.length;i++){
      const k=storage.key(i);if(k?.startsWith(admission) && k!==presence)active.push(k);
    }}catch{}
    return active;
  }
  function syncAdmissions(){
    const next=markers().length>0;
    if(next && !remoteFrozen && !online && ownsWriter()){options.onYield?.();checkpoint();}
    const reopened=!next && remoteFrozen && !online;
    remoteFrozen=next;cache=null;
    if(reopened)resumeAfterAdmissions();
  }
  const admissionGate=saveKey+'.admission-gate';
  function enterAdmission(){
    if(!locks || locks!==browser.navigator?.locks)return;
    const untilLogout=new Promise(resolve=>{leaveAdmission=resolve;});
    locks.request(admissionGate,{mode:'shared'},()=>untilLogout).catch(()=>{});
  }
  function resumeAfterAdmissions(){
    // Storage events can lag a login in another renderer. The exclusive turn
    // runs only after every previously requested live seat's shared turn ends.
    if(!locks || locks!==browser.navigator?.locks)return;
    const generation=++resumeId;
    resuming=true;cache=null;
    const resumed=()=>{
      if(generation!==resumeId || disposed)return;
      remoteFrozen=markers().length>0;resuming=false;cache=null;
    };
    locks.request(admissionGate,resumed).catch(resumed);
  }
  function auditAdmissions(){
    lastAudit=Date.now();syncAdmissions();
    // The presence lock dies with its browser context, even after a crashed
    // renderer that could not clear its admission marker on pagehide.
    for(const key of markers())locks.request(key,{ifAvailable:true},lock=>{
      if(lock){try{storage.removeItem(key);}catch{}syncAdmissions();}
    }).catch(()=>{});
  }
  function setOnline(value){
    value=Boolean(value);if(online===value)return;
    if(value && ownsWriter()){options.onYield?.();checkpoint();}
    online=value;cache=null;
    if(online)enterAdmission();
    try{if(locks && storage){
      if(online)storage.setItem(presence,'1');else storage.removeItem(presence);
    }}catch{}
    if(!online){leaveAdmission?.();leaveAdmission=null;resumeAfterAdmissions();}
    syncAdmissions();
  }
  function requestWriter(){
    const generation=++ticket;
    if(hidden || disposed)return;
    if(!locks){writer=true;load();options.onAcquire?.();return;}
    const coordinator=locks;
    coordinator.request(writerKey,async()=>{
      if(generation!==ticket || disposed || hidden)return;
      writer=true;load();cache=null;options.onAcquire?.();
      await new Promise(resolve=>{releaseWriter=resolve;});
      writer=false;releaseWriter=null;cache=null;
    }).catch(()=>{
      if(disposed || coordinator!==locks)return;
      releasePresence?.();releasePresence=null;
      if(coordinator===browser.navigator?.locks)locks=legacyLocks();
      else{locks=null;storage=null;}
      markPresent();requestWriter();
    });
  }
  function markPresent(){
    if(!locks)return;
    locks.request(presence,()=>disposed?undefined:new Promise(resolve=>{releasePresence=resolve;})).catch(()=>{});
  }
  function yieldWriter(){
    ticket++;if(ownsWriter()){options.onYield?.();checkpoint();}
    writer=false;locks?.retire?.(writerKey);releaseWriter?.();cache=null;
  }
  function visibility(){
    const next=browser.document?.visibilityState==='hidden';
    if(hidden===next)return;
    if(next)yieldWriter();
    hidden=next;if(!hidden)requestWriter();
  }
  function storageChanged(e){
    if(e.key===saveKey && !writer){load();return;}
    if(e.key===null || e.key?.startsWith(admission))syncAdmissions();
  }
  function pagehide(){
    yieldWriter();hidden=true;
    // A page in the back/forward cache has paused its local engine. Its own
    // online flag is restored to the shared admission barrier on pageshow.
    try{if(storage && locks)storage.removeItem(presence);}catch{}
    leaveAdmission?.();leaveAdmission=null;
    locks?.retire?.(presence);releasePresence?.();releasePresence=null;
  }
  function pageshow(e){
    if(!e.persisted || disposed)return;
    hidden=browser.document?.visibilityState==='hidden';markPresent();
    if(online){enterAdmission();try{storage?.setItem(presence,'1');}catch{}}
    auditAdmissions();requestWriter();
  }
  function destroy(){
    if(disposed)return;pagehide();disposed=true;locks?.destroy?.();detach();
    browser.removeEventListener?.('storage',storageChanged);browser.removeEventListener?.('pagehide',pagehide);
    browser.removeEventListener?.('pageshow',pageshow);browser.document?.removeEventListener?.('visibilitychange',visibility);
  }
  hidden=browser.document?.visibilityState==='hidden';markPresent();auditAdmissions();load();requestWriter();
  browser.addEventListener?.('storage',storageChanged);browser.addEventListener?.('pagehide',pagehide);
  browser.addEventListener?.('pageshow',pageshow);browser.document?.addEventListener?.('visibilitychange',visibility);
  return {attach,detach,advance,checkpoint,view,setOnline,setFundedPlots,subscribe,claimHome,transact,haulStep,destroy,
    canHaul:()=>canAdvance() && Boolean(playerJob),get frozen(){return frozen();},get canAdvance(){return canAdvance();}};
}
