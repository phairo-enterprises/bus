import {readPopulationSupport} from './courtyard-stream.js';
import {WORLD_PLACES} from './world-landmarks.js?v=void-20261202-1';
import {restaurantSections,restaurantCounter} from './restaurant-sections.js';
import {clearanceIndex,createResidentDining,residentPosition,residentVehicle,diningStatus,residentCounter} from './bot-dining.js';
import {court as arcadeCourt} from './arcade-court.js';
import {createResidentNavigation,crosses} from './resident-navigation.js';
import {createHollowVisit} from './hollow-soul-visitors.js';
import {HOUSING_DEMO_RULES} from './housing-demo.js';
import {surveyPaymentReceipt} from './dire-custody.js';
import {createResidentMarket} from './resident-market.js';
import {unitsPerMetre} from './community-geometry.js';
import {distantObservation,observationTicks} from './distant-actor-view.js';

const prefix='max.sandbox.v1.', humans=100, bots=1000, nearbyLimit=4;
const regionSize=1024, vicinity=880, clearance=100, arrivalInterval=240;
// The v1 population boundary stays fixed as the display preferences change.
const distantStart=16*unitsPerMetre;
const mix=n=>{n=Math.imul(n^n>>>16,0x21f0aaad);n=Math.imul(n^n>>>15,0x735a2d97);return (n^n>>>15)>>>0;};
const humanName=n=>'H'+String(n+1).padStart(3,'0');
const botName=n=>'B'+String(n+1).padStart(4,'0');
const cell=(x,z)=>Math.floor(x/regionSize)+','+Math.floor(z/regionSize);

// The published v1 seed selects a home by its slot in this list. Keep the
// original order, even when geometry is inserted or streamed in a different
// order. City foundations precede these slots in the saved city layout.
const residentHomeSlots = `
spiral-walk city-spine
north-approach north-climb north-crest north-launch north-landing upper-traverse upper-mesa
north-return north-return-bend north-return-grade court-west-return
east-approach east-climb east-mesa east-switchback east-return-grade east-return-deck east-runway
east-runway-landing east-balcony
quarry-approach quarry-descent quarry-basin quarry-channel quarry-bench quarry-rise quarry-rim
quarry-spur quarry-spur-grade quarry-overlook quarry-low-spur
south-approach south-climb south-deck south-ledge-one south-ledge-two south-ledge-three
south-high-bank south-east-ramp south-low-bank south-grade-return south-return-corner
ridge-step-one ridge-step-two ridge-step-three ridge-spine ridge-summit ridge-horn
eastern-sill eastern-backstep eastern-shelf shelf-ramp shelf-lip shelf-split
mountain-footslope mountain-lower-traverse west-face-ramp west-face-bend west-face-climb
west-face-terrace west-face-rim west-saddle east-face-ramp east-face-balcony east-face-traverse
east-face-bend east-face-final mountain-saddle summit-ramp split-mountain-summit split-mountain-horn
mountain-window-floor mountain-window-exit mountain-window-chamber mountain-window-west-wall
mountain-window-east-wall mountain-window-roof window-stair window-stair-bend window-stair-top
grotto-shelf grotto-spur
basin-southern-rise basin-fork basin-east-bridge basin-east-turn basin-east-cliff basin-crown
basin-rim-grade basin-west-turn basin-west-grade basin-to-north-ridge basin-to-north-landing
basin-tunnel-approach basin-tunnel-turn basin-tunnel-floor basin-tunnel-west-wall
basin-tunnel-east-wall basin-tunnel-roof basin-dry-wash basin-inner-shelf basin-escape-ramp
basin-lookout basin-outward-spur
viaduct-bypass-west viaduct-bypass-corner viaduct-bypass-ridge viaduct-bypass-bank
escarpment-approach escarpment-first-bench escarpment-short-face escarpment-west-shoulder
escarpment-hilltop-ramp escarpment-hilltop escarpment-long-shelf escarpment-long-bend
escarpment-east-rise escarpment-east-shoulder escarpment-bridge-landing escarpment-sky-bridge
escarpment-top-gully escarpment-ledge-steps escarpment-return-chute escarpment-return-to-bridge
headland-link headland-fork headland-inner-fork headland-cliff-road headland-window-bench
headland-west-steps headland-south-crown headland-final-grade headland-nose headland-curved-descent
headland-middle-turn headland-inner-grade headland-inner-balcony headland-last-cut
basin-court-descent basin-south-bend basin-south-descent basin-east-lower-turn basin-inner-descent
undercourt-north-floor undercourt-floor undercourt-west-bank undercourt-east-bank
undercourt-back-bank basin-north-grade basin-north-turn basin-east-cut basin-east-notch
basin-east-return-grade basin-east-return-shelf basin-east-court-ascent basin-east-court-door
basin-west-cut basin-west-bend basin-quarry-ascent basin-quarry-turn
rim-northwest-wall rim-northwest-stair rim-northwest-peak rim-north-saddle rim-north-peak
rim-northeast-saddle rim-northeast-peak rim-east-north-saddle rim-east-crown rim-east-south-saddle
rim-southeast-peak rim-south-east-saddle rim-south-crown rim-south-saddle rim-southwest-crown
rim-southwest-traverse rim-southwest-turn rim-west-crown rim-west-saddle rim-west-upper-bend
rim-west-upper-face rim-north-summit-ascent rim-north-summit-bench rim-south-approach
rim-south-switchback rim-south-switchback-bend rim-south-switchback-return rim-south-saddle-entry
rim-west-entry-bench rim-west-first-grade rim-west-switchback rim-west-final-grade
rim-east-basin-step rim-east-basin-bench rim-east-balcony-link rim-east-approach rim-east-lower-bench
rim-east-high-bench rim-north-inner-buttress rim-north-inner-bench rim-northeast-spur
rim-east-north-spur rim-east-south-spur rim-south-peak-foot rim-southwest-peak-foot
rim-west-upper-spur rim-west-peak-foot
arcade-motor-hall arcade-gallery-ramp arcade-flight-gallery
`.trim().split(/\s+/);

function makeRegister(seed){
  // Shuffle 1,000 slots once. Ten belong to each human irrespective of where
  // a bot travels. Public IDs and physical neighbours do not reveal ownership.
  const owners=Array.from({length:bots},(_,i)=>Math.floor(i/10));
  for(let i=bots-1;i>0;i--){const j=mix(seed+i)%(i+1);[owners[i],owners[j]]=[owners[j],owners[i]];}
  return owners;
}

export function createSandboxPopulation(browser=globalThis,canWrite=()=>true,sharedSeed=null){
  let storage;try{if(sharedSeed===null)storage=browser.localStorage;}catch{}
  const read=(key,defaultValue)=>{try{return JSON.parse(storage.getItem(prefix+key))??defaultValue;}catch{return defaultValue;}};
  const write=(key,value)=>{try{storage.setItem(prefix+key,JSON.stringify(value));return true;}catch{return false;}};
  const random=()=>{const buffer=new Uint32Array(1);return (browser.crypto??globalThis.crypto).getRandomValues(buffer)[0];};
  let seed=sharedSeed??read('seed',null);if(!Number.isInteger(seed)){seed=random();if(!write('seed',seed))storage=null;}
  const owners=makeRegister(seed);
  let state=read('economy',null)??{credits:10,reserve:10000,locked:0,reveals:{},misses:{},observed:{},receipts:[],sequence:0};
  const savedMarket=read('residentMarket',null);
  let market=createResidentMarket(seed,mix,savedMarket??{},state.firms);
  let activeClock=savedMarket?.tick??(Number(read('clock',0))||0),lastFlush=activeClock,source=null,index=new Map(),entries=[];
  const walkSince=sharedSeed===null?(savedMarket?.walkSince??activeClock):0;
  let paceChangedAt=read('residentPaceSince',null);
  if(!Number.isSafeInteger(paceChangedAt)){paceChangedAt=activeClock;write('residentPaceSince',paceChangedAt);}
  let flightPaceSince=read('flightPaceSince',null);
  if(!Number.isSafeInteger(flightPaceSince)){flightPaceSince=activeClock;write('flightPaceSince',flightPaceSince);}
  let nearest=[],previousCell,previousX,previousY,previousZ,previousFrame=-Infinity,lastSeen=new Set(),onlineHumans=1,knownBots=0;
  let visibleEntries=[],lastArrival=-Infinity,arrivalX,arrivalY,arrivalZ;
  // Reserve the direction in which a local was last seen. A second route
  // entering that direction cannot replace the first at a distant crossing.
  const crossings=new Map();
  const bearing=(dx,dz)=>Math.floor((Math.atan2(dz,dx)+Math.PI)*4/Math.PI)%8;
  const returning=e=>crossings.get(e.lastBearing)===e;
  const witnessed=new Map();
  let writerGeneration=0;
  function reload(){
    writerGeneration++;
    state=read('economy',state);
    const saved=read('residentMarket',null);
    if(saved){market=createResidentMarket(seed,mix,saved);activeClock=lastFlush=saved.tick;}
    else activeClock=lastFlush=Math.max(activeClock,Number(read('clock',0))||0);
    market.routes(entries,activeClock);
    previousFrame=farAt=-Infinity;
  }
  let residents=new Map(),visitors=[],newsReaders=new Map();
  // Saved households supply physical positions independently of legacy
  // dining decks. Keep their identities out of the market route table.
  const housed=new Map();
  function householdEntries(map){
    if(entries.length || !map.worldFoundation){
      if(housed.size){housed.clear();farAt=-Infinity;}
      return;
    }
    for(const id of housed.keys())if(!residents.has(id)){housed.delete(id);farAt=-Infinity;}
    for(const {id,ordinal} of residents.values()){
      if(housed.has(id) || !Number.isInteger(ordinal) || ordinal<0 || ordinal>=bots ||
          id!=='sandbox-'+botName(ordinal))continue;
      housed.set(id,{id,ordinal,isHuman:false,phase:mix(seed+humans-1+ordinal)%65536});
      farAt=lastArrival=-Infinity;
    }
  }
  const readerOrdinal=id=>typeof id==='string'&&/^sandbox-B(0998|0999|1000)$/.test(id)?Number(id.slice(-4))-1:null;
  function newsReaderAvailable(id){
    const ordinal=readerOrdinal(id);
    return ordinal!==null&&!residents.has(id)&&!coveredBots.has(ordinal);
  }
  function setNewsReaders(rows){
    newsReaders=new Map((Array.isArray(rows)?rows:[]).filter(row=>newsReaderAvailable(row?.readerId)&&
      ['reading','visiting','arrived','returning'].includes(row.phase)&&row.position&&
      [row.position.x,row.position.y,row.position.z].every(Number.isFinite)).map(row=>[row.readerId,row]));
  }
  function setResidents(rows){
    residents=new Map(rows.map(r=>[r.id,r]));
  }
  function hollowVisits(exhibit){
    return visitors.filter(e=>!residents.has(e.id) && !coveredBots.has(e.ordinal))
      .map(e=>e.hollow.sample(activeClock,exhibit)).filter(Boolean);
  }
  function exhibitVisitors(exhibit){
    if(exhibit.device!=='hollow-soul')return [];
    return hollowVisits(exhibit).filter(v=>v.space==='chamber').map(v=>({...v.position,
      id:v.residentId,name:botName(v.ordinal)+' · Hollow Soul',kind:'approximation',approximate:true,bot:true,ordinal:v.ordinal}));
  }
  let farAt=-Infinity,distantRoster=[],sampleX,sampleY,sampleZ;
  let coveredHumans=new Set(),coveredBots=new Set(),lastNetwork='';
  function checkpoint(){
    if(storage && canWrite() && activeClock>lastFlush){
      if(write('residentMarket',{...market.snapshot(),tick:activeClock,walkSince})){
        write('clock',activeClock);
      }
      lastFlush=activeClock;
    }
  }
  if(sharedSeed===null)browser.addEventListener?.('pagehide',checkpoint);
  function sampleTick(tick){
    if(sharedSeed===null)return;
    if(tick<activeClock){previousFrame=farAt=lastArrival=-Infinity;visibleEntries=[];}
    activeClock=tick;
  }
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
    if(!canWrite())return;
    const previous=activeClock;activeClock+=steps;
    market.advance(previous,activeClock,e=>!residents.has(e.id) && !newsReaders.has(e.id) && !coveredBots.has(e.ordinal));
    if(activeClock-lastFlush>=1800)checkpoint();
    // One clearance per ten active seconds. A distant bot looks up the actual
    // authored support under its route and sells the survey to a second bot.
    // No off-screen entity needs a per-frame movement or pathfinding call.
    if(entries.length && !settlement && Math.floor(activeClock/1200)>Math.floor(previous/1200)){
      const epoch=Math.floor(activeClock/1200),first=mix(seed+epoch)%bots;
      // A survey can be sold by a bot working on its home plate. A bot in
      // transit or eating cannot simultaneously survey its home terrain.
      let bot;
      for(let i=0;i<bots;i++){
        const candidate=entries[humans-1+(first+i)%bots];
        const visit=candidate.hollow?.sample(activeClock);
        if((!visit || visit.atHome) && !residents.has(candidate.id) && !newsReaders.has(candidate.id) && !coveredBots.has(candidate.ordinal) && (!candidate.dining ||
          (activeClock+candidate.dining.offset)%candidate.dining.period<candidate.dining.duty)){bot=candidate;break;}
      }
      if(!bot)return;
      const seller=bot.ordinal,buyer=(seller+1+mix(seed^epoch)%999)%bots;
      const surveyClock=activeClock,generation=writerGeneration;
      const support=supportSpace?.residentSupport?.get(bot.home.id) ??
        (bot.home.owner?readPopulationSupport(bot.home):bot.home);
      const settle=ground=>serial(()=>{
        if(!canWrite() || generation!==writerGeneration)return;
        state=read('economy',state);
        if(!ground || (state.workEpoch??0)>=epoch)return;
        const p=position(bot,ground,surveyClock);
        state.workEpoch=epoch;
        if(p && !coveredBots.has(seller) && !coveredBots.has(buyer) && market.transfer(buyer,seller)){
          state.tasks=(state.tasks??0)+1;
          state.survey={from:botName(buyer),to:botName(seller),plate:bot.home.id,
            x:p.x,y:Math.round(p.y),z:p.z,price:1,
            custody:surveyPaymentReceipt({epoch,buyer:botName(buyer),seller:botName(seller)})};
        }
        write('economy',state);
        lastFlush=-1;checkpoint();
      });
      settlement=Promise.resolve(support?.then?support.then(settle):settle(support)).catch(()=>{}).finally(()=>{settlement=null;});
    }
  }
  let lastSeries,lastCounters,lastGraph;
  // Route membership stays fixed between arrangements. Keep only the current
  // cells for each lens. Reader, household and route positions remain live.
  let viewCells,scopeCells;
  function cellGroup(bx,bz,radius,extras){
    let group=radius===1?scopeCells:viewCells;
    if(!group || group.bx!==bx || group.bz!==bz){
      // Preserve traversal order for equidistant residents.
      const set=new Set(radius===1?index.get('drifting'):undefined);
      for(let ix=bx-radius;ix<=bx+radius;ix++)for(let iz=bz-radius;iz<=bz+radius;iz++)
        for(const e of index.get(ix+','+iz)??[])set.add(e);
      if(radius===2)for(const e of index.get('drifting')??[])set.add(e);
      group={bx,bz,set};
      if(radius===1)scopeCells=group;else viewCells=group;
    }
    return extras?new Set(group.set):group.set;
  }
  function arrange(map){
    viewCells=scopeCells=null;
    const previous=entries;
    source=map.space.populationSites??map.space.plates;index=new Map();entries=[];farAt=-Infinity;
    visitors=[];
    visibleEntries=[];lastArrival=-Infinity;
    // The stream overview already carries exact signed grades. Use the same
    // walkable geometry for a distant household and the resident collision tile.
    const surfaces=source.map(p=>p.owner && (p.previewGradeX || p.previewGradeZ)?
      {...p,gradeX:p.previewGradeX,gradeZ:p.previewGradeZ}:p);
    const eligible=surfaces.filter(p=>!p.corners && p.region!=='basin-skin' && p.maxX-p.minX>=70 && p.maxZ-p.minZ>=70 &&
      p.maxX-p.minX<=2900 && p.maxZ-p.minZ<=2900 && !p.workshop);
    const byId=new Map(eligible.map(plate=>[plate.id,plate])),court=byId.get('backup-strats');
    // Retired homes fall back to the court in their own slot. Other identities
    // retain their homes, including when a new tower is added next to a route.
    const places=map.worldLayout?.places??WORLD_PLACES;
    const grounds=court?[court,...places.filter(p=>p.type!=='district').map(p=>byId.get(p.id)).filter(Boolean),
      ...residentHomeSlots.map(id=>byId.get(id)??court)]:eligible;
    previousFrame=-Infinity;
    if(!grounds.length){nearest=[];market.routes(entries,activeClock);return;}
    const restaurants=restaurantSections(map.worldLayout?.places??WORLD_PLACES);
    const obstacles=[...(map.space.solids??[]),...restaurants.map(restaurantCounter)];
    const clearance=clearanceIndex(source);
    // A visit grows only the drifting city foundations. Keep the other
    // households' routes if the same departure, counter and flight path
    // remain valid. Record counter positions by value before the next drift.
    const series=map.space.courtyardResidency?.citySeries;
    const drifts=map.worldLayout?.drifts;
    const cities=places.filter(p=>p.exampleId);
    const counters=restaurants.filter(s=>cities.some(p=>p.id===s.placeId)).map(section=>{
      const {x,z,halfWidth,halfDepth}=restaurantCounter(section);
      const w=halfWidth+arcadeCourt.radius,d=halfDepth+arcadeCourt.radius;
      return {left:x-w,right:x+w,near:z-d,far:z+d};
    });
    const retain=series && series===lastSeries && lastCounters && counters.length===lastCounters.length;
    const priorCounters=lastCounters;
    lastSeries=series;
    lastCounters=series && drifts?.size===cities.length && cities.every(p=>drifts.get(p.id)?.place.cityTectonics && p.y===arcadeCourt.floor)
      ?counters:null;
    // Drifting foundations never enter the fixed walking graph. Across
    // compatible visits only their counters can change its connections.
    const sameGraph=retain && lastCounters && lastGraph?.refreshWalls(obstacles);
    let graph=sameGraph?lastGraph:null;
    const navigate=(...args)=>(graph??=createResidentNavigation(surfaces,obstacles,{trackWalls:Boolean(lastCounters)}))(...args);
    const swept=retain?[...priorCounters,...counters]:[];
    function retained(entry,old){
      const d=old?.dining,h=entry.home;
      if(!retain || !lastCounters || !d || h.drifting || old.home.drifting ||
         h.id!==old.home.id || entry.x!==old.x || entry.z!==old.z || entry.spanX!==old.spanX || entry.spanZ!==old.spanZ)return;
      const a=d.base,b=d.target;
      // A moving foundation cannot lower the vehicle's ceiling when the
      // destination is at or above the courtyard floor.
      if(b.y>arcadeCourt.floor)return;
      for(const s of swept){
        if(s.right>=h.minX && s.left<=h.maxX && s.far>=h.minZ && s.near<=h.maxZ)return;
      }
      const section=residentCounter(restaurants,h,a);
      if(section.id!==d.section.id || Math.round(section.x)!==b.x || Math.round(section.z)!==b.z || section.y!==b.y)return;
      if(d.mode==='vehicle' || d.trips[0].surface){
        // Even a walk uses the old flight clearance to preserve saved meal clocks.
        const over=s=>crosses(a,b,s.left,s.right,s.near,s.far);
        if(counters.some((s,i)=>over(s)!==over(priorCounters[i])))return;
        if(sameGraph)return {...d,section};
        // A moving counter can block a corner or open a shorter walk. Check
        // the current path before reusing its schedule and occupied cells.
        const path=drifts.has(section.placeId)?null:navigate(h,a,section.placeId,b);
        if(d.mode==='vehicle'){
          if(path)return;
        }else{
          if(path?.length!==d.trips.length)return;
          for(let i=0;i<path.length;i++){
            const {point:p,surface}=path[i],leg=d.trips[i],q=leg.route.points[1];
            if(surface.id!==leg.surface.id || p.x!==q.x || p.y!==q.y || p.z!==q.z)return;
          }
        }
      }
      return {...d,section};
    }
    const schedule=(entry,hash)=>createResidentDining(entry,restaurants,obstacles,source,hash,paceChangedAt,flightPaceSince,navigate,walkSince,clearance);
    const hollowCabinet=map.devices?.find(d=>d.id==='hollow-soul');
    for(let i=0;i<humans-1+bots;i++){
      const isHuman=i<humans-1, ordinal=isHuman?i+1:i-(humans-1);
      const hash=mix(seed+i), home=grounds[i<4 || i>=99 && i<105?0:hash%grounds.length];
      const spanX=Math.min(180,Math.floor((home.maxX-home.minX-28)/2));
      const spanZ=Math.min(140,Math.floor((home.maxZ-home.minZ-28)/2));
      const x=home.minX+14+hash%Math.max(1,Math.floor(home.maxX-home.minX-28-spanX));
      const z=home.minZ+14+mix(hash)%Math.max(1,Math.floor(home.maxZ-home.minZ-28-spanZ));
      const entry={id:'sandbox-'+(isHuman?humanName(ordinal):botName(ordinal)),ordinal,isHuman,home,x,z,spanX,spanZ,phase:hash%65536};
      entries.push(entry);
      const cached=retained(entry,previous[i]);
      entry.dining=cached??schedule(entry,hash);
      if(!entry.dining){
        // A completely occupied slab has no departure lane. This resident
        // starts from the public arcade aisle instead of passing through walls.
        entry.home=grounds[0];entry.x=390;entry.z=116;
        entry.dining=schedule(entry,hash);
      }
      if(!isHuman && readerOrdinal(entry.id)===null && visitors.length<2 && ordinal>=HOUSING_DEMO_RULES.firstWave && entry.home.id==='backup-strats'){
        entry.hollow=createHollowVisit(entry,hollowCabinet,obstacles,seed);
        if(entry.hollow)visitors.push(entry);
      }
      const end=entry.dining?.section??entry;
      // A reranked city can carry either endpoint well outside the old corridor.
      if(entry.home.drifting || map.worldLayout?.drifts?.has(end.placeId)){
        if(!index.has('drifting'))index.set('drifting',[]);
        index.get('drifting').push(entry);
      }
      // Include every bend, even when a bridge doubles back outside the
      // direct corridor. Index each household once per occupied grid cell.
      const occupied=entry.cells=cached?previous[i].cells:new Set();
      if(!cached)for(const leg of entry.dining?.trips??[]){
        const [a,b]=leg.route.points;
        const steps=Math.max(1,Math.ceil(Math.max(Math.abs(a.x-b.x),Math.abs(a.z-b.z))/(regionSize/2)));
        for(let k=0;k<=steps;k++)occupied.add(cell(a.x+(b.x-a.x)*k/steps,a.z+(b.z-a.z)*k/steps));
      }
      for(const key of occupied){if(!index.has(key))index.set(key,[]);index.get(key).push(entry);}
    }
    lastGraph=lastCounters?graph:null;
    if(sharedSeed===null)market.routes(entries,activeClock);
  }
  // Pose updates replace records. Only the admitted IDs and kinds cover slots.
  // Retain scalar values so in-place roster edits still invalidate coverage.
  let lastSlots=[];
  function coveredSlots(peers){
    if(lastSlots && lastSlots.length===peers.length){
      let i=0;
      for(;i<peers.length;i++){
        const p=peers[i],prior=lastSlots[i];
        if(!p || p.kind!==prior.kind || p.id!==prior.id)break;
      }
      if(i===peers.length)return;
    }
    const records=peers.filter(p=>p.kind==='player' || p.kind==='strawman' || p.kind==='bot');
    const key=records.map(p=>p.kind+':'+p.id).sort().join('|');
    lastSlots=records.length===peers.length && records.every(p=>typeof p.id==='string')?
      records.map(({kind,id})=>({kind,id})):null;
    if(key===lastNetwork)return;
    lastNetwork=key;farAt=-Infinity;coveredHumans=new Set();coveredBots=new Set();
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
  function position(e,ground=supportSpace?.residentSupport?.get(e.home?.id)??e.home,clock=activeClock){
    const resident=residents.get(e.id);
    if(resident)return {x:resident.x,y:resident.y,z:resident.z};
    if(!e.home)return null;
    const reader=newsReaders.get(e.id);
    if(reader){
      const p={...reader.position};
      // Older shared desks publish the committed position without leg labels.
      // Their two authored streets stay at court elevation.
      if(reader.vehicle || (p.y!==430 && ['visiting','returning'].includes(reader.phase))){
        p.vehicle={id:e.id+'/vehicle',form:'lift',heading:reader.vehicle?.heading??0,elapsed:clock,stage:'crossing'};
      }
      return p;
    }
    const visit=e.hollow?.sample(clock);
    if(visit)return visit.space==='courtyard'?visit.position:null;
    if(!e.dining)return null;
    const p=residentPosition(e.dining,clock,ground),vehicle=residentVehicle(e.dining,clock);
    if(vehicle)p.vehicle=vehicle;
    return p;
  }
  function view(map,actor,peers=[]){
    supportSpace=map.space;
    if((map.space.populationSites??map.space.plates)!==source)arrange(map);
    householdEntries(map);
    coveredSlots(peers);
    const key=cell(actor.x,actor.z);
    const travelled=Math.max(Math.abs(actor.x-previousX),Math.abs(actor.y-previousY),Math.abs(actor.z-previousZ));
    if(key!==previousCell || activeClock-previousFrame>=24 ||
      travelled>=64){
      previousCell=key;previousX=actor.x;previousY=actor.y;previousZ=actor.z;
      previousFrame=activeClock;nearest=[];
      const bx=Math.floor(actor.x/regionSize),bz=Math.floor(actor.z/regionSize);
      const candidates=cellGroup(bx,bz,2,newsReaders.size);
      for(const id of newsReaders.keys())candidates.add(entries[humans-1+readerOrdinal(id)]);
      for(const e of candidates){
        if(!e)continue;
        const p=position(e);
        if(!p)continue;
        const d=(p.x-actor.x)**2+(p.z-actor.z)**2+(p.y-actor.y)**2;
        if(d<=(vicinity+250)**2)nearest.push({e,distance:Math.sqrt(d)});
      }
      nearest.sort((a,b)=>a.distance-b.distance);
    }
    const radius2=vicinity**2, realNearby=peers.filter(p=>(p.x-actor.x)**2+(p.z-actor.z)**2+(p.y-actor.y)**2<=radius2);
    const local=[],next=[],limit=Math.max(0,nearbyLimit-realNearby.length);
    lastSeen=new Set();
    function include(e,retained){
      if(e.isHuman?coveredHumans.has(e.ordinal):coveredBots.has(e.ordinal))return false;
      const p=position(e);
      if(!p)return false;
      const d=(p.x-actor.x)**2+(p.z-actor.z)**2+(p.y-actor.y)**2;
      const reader=newsReaders.get(e.id);
      const atTable=reader?reader.phase==='reading'||reader.phase==='arrived':
        e.dining && p.x===e.dining.section.x && p.y===e.dining.section.y && p.z===e.dining.section.z;
      const resident=residents.get(e.id);
      // Space newly visible residents apart. Those already on screen finish their
      // route even when the player walks past or two residents cross paths.
      if(d>radius2){
        // Hand off on this frame, even between the one-second sector samples.
        if(retained && crossings.size<nearbyLimit && !crossings.has(e.lastBearing)){
          crossings.set(e.lastBearing,e);farAt=-Infinity;
        }
        return false;
      }
      if((!retained && !resident && d<(atTable?32:clearance)**2) ||
        realNearby.some(r=>(r.x-p.x)**2+(r.z-p.z)**2+(r.y-p.y)**2<200**2))return false;
      if(!retained && local.some(a=>(a.x-p.x)**2+(a.y-p.y)**2+(a.z-p.z)**2<64**2))return false;
      const name=e.isHuman?humanName(e.ordinal):botName(e.ordinal);
      const dining=!resident && e.dining && residentDining(e.isHuman?'human':'bot',e.ordinal);
      const label=sharedSeed===null?'Local approximation':e.isHuman?'Open human slot':'Shared route';
      local.push({...p,id:e.id,kind:'approximation',approximate:true,bot:!e.isHuman,name:name+' · '+label,ordinal:e.ordinal,
        ...(reader?{newsVisit:reader}:{}),
        ...(dining?{dining}:{})});
      if(!e.isHuman){lastSeen.add(e.ordinal);if(sharedSeed===null)witnessed.set(e.ordinal,{tick:activeClock,x:p.x,y:Math.round(p.y),z:p.z});}
      if(returning(e))crossings.delete(e.lastBearing);
      e.lastBearing=bearing(p.x-actor.x,p.z-actor.z);
      next.push(e);return true;
    }
    // Finish a visible journey even when another traveller cuts across it.
    // Re-evaluate immediately on relocation and always give admitted seats priority.
    const arriving=lastArrival===-Infinity || travelled>=vicinity;
    if(arriving)crossings.clear();
    else for(const e of visibleEntries){
      if(local.length>=limit)break;
      include(e,true);
    }
    // Follow a bend into an unclaimed direction. A covered seat or actual
    // departure from the world ends the handoff.
    for(const [previous,e] of crossings){
      const covered=(e.isHuman?coveredHumans:coveredBots).has(e.ordinal);
      const p=covered?null:position(e);
      const sector=p && bearing(p.x-actor.x,p.z-actor.z);
      if(sector===previous)continue;
      crossings.delete(previous);
      if(p && !crossings.has(sector)){
        e.lastBearing=sector;crossings.set(sector,e);
      }
    }
    const movedSinceArrival=Math.max(Math.abs(actor.x-arrivalX),Math.abs(actor.y-arrivalY),Math.abs(actor.z-arrivalZ));
    if(local.length<limit && (arriving || activeClock-lastArrival>=arrivalInterval || movedSinceArrival>=200)){
      // Household carriers can travel beyond their original indexed district.
      const candidates=nearest.filter(c=>!residents.has(c.e.id));
      for(const r of residents.values()){
        const e=entries[humans-1+r.ordinal]??housed.get(r.id);
        if(e?.id===r.id)candidates.push({e,distance:Math.hypot(r.x-actor.x,r.z-actor.z,r.y-actor.y)});
      }
      // Give a returning route the next normal vacancy. Keep the arrival
      // clock, clearance checks and priority of real seats unchanged.
      if(residents.size || crossings.size)candidates.sort((a,b)=>
        Number(returning(b.e))-Number(returning(a.e)) || a.distance-b.distance);
      for(const {e} of candidates){
        if(next.includes(e) || !include(e,false))continue;
        lastArrival=activeClock;arrivalX=actor.x;arrivalY=actor.y;arrivalZ=actor.z;
        if(!arriving || local.length>=limit)break;
      }
    }
    visibleEntries=next;
    return local;
  }
  function sampleRegions(actor){
    // Sample actual occupied positions once a second for far sector selection.
    if(activeClock-farAt>=120 || Math.hypot(actor.x-sampleX,actor.y-sampleY,actor.z-sampleZ)>=distantStart/2){
      const bodies=new Map();
      farAt=activeClock;sampleX=actor.x;sampleY=actor.y;sampleZ=actor.z;
      for(const e of entries.length?entries:housed.values()){
        if(e.isHuman?coveredHumans.has(e.ordinal):coveredBots.has(e.ordinal))continue;
        const p=position(e);
        if(!p)continue;
        // Select actual residents across bearings and distance bands. A
        // distant body never takes an interaction slot or creates a witness.
        const dx=p.x-actor.x,dy=p.y-actor.y,dz=p.z-actor.z;
        const distance=Math.hypot(dx,dy,dz);
        if(distance>=distantStart){
          const sector=bearing(dx,dz);
          const band=Math.floor(Math.log2(distance/distantStart));
          const cell=band*8+sector,prior=bodies.get(cell);
          // Keep one body per cell. Elsewhere retain the stable phase order.
          const incumbent=crossings.get(sector);
          if(!prior || e===incumbent || (prior!==incumbent && e.phase<prior.phase))bodies.set(cell,e);
        }
      }
      distantRoster=[...bodies.values()];
    }
  }
  function distant(actor){
    sampleRegions(actor);
    const local=new Set(visibleEntries);
    const bodies=[];
    for(const e of distantRoster){
      if(local.has(e))continue;
      const p=position(e);
      if(!p || Math.hypot(p.x-actor.x,p.y-actor.y,p.z-actor.z)<distantStart)continue;
      const body={...p,id:e.id,kind:'approximation',approximate:true,bot:!e.isHuman,ordinal:e.ordinal};
      if(residents.has(e.id) || newsReaders.has(e.id)){
        // These positions arrive from the housing or newsroom systems.
        // Use their real successive receipts, just as for a network seat.
        e.farMotion=null;bodies.push(body);continue;
      }
      // Publish a coarse section of the scheduled route. The precision pose
      // remains available to the scope. Standing periods have no drift.
      if(!e.farMotion || activeClock<e.farMotion.tick || activeClock>=e.farMotion.tick+e.farMotion.duration){
        let duration=observationTicks,end=position(e,undefined,activeClock+duration),exit=null;
        if(!end){
          // The route crosses a known entrance during this interval. Keep
          // its last courtyard step for the short on-screen departure.
          let lo=0,hi=duration;
          while(hi-lo>1){
            const mid=Math.floor((lo+hi)/2);
            if(position(e,undefined,activeClock+mid))lo=mid;else hi=mid;
          }
          duration=Math.max(1,lo);end=position(e,undefined,activeClock+lo);exit=end;
        }
        e.farMotion=distantObservation(p,end,activeClock,duration,exit);
        // Grid rounding can move a resident off a narrow ramp. Use the
        // measured route endpoints and retain quarter-second sampling.
        e.farMotion.x=p.x;e.farMotion.z=p.z;
      }
      bodies.push({...body,farMotion:e.farMotion,farClock:activeClock});
    }
    return bodies;
  }
  // A remote lens can see residents omitted by the world's sparse sectors.
  // Sample the same active routes without claiming seats, clearing witnesses,
  // or moving the player's encounter window.
  function scoped(eye,peers=[]){
    if(!eye || (!entries.length && !housed.size))return peers;
    const known=new Set(peers.map(p=>p.id)),candidates=[];
    const aperture=Math.tan(eye.fov*Math.PI/360);
    const bx=Math.floor(eye.x/regionSize),bz=Math.floor(eye.z/regionSize);
    const nearby=cellGroup(bx,bz,1,residents.size || newsReaders.size);
    for(const r of residents.values())nearby.add(entries[humans-1+r.ordinal]??housed.get(r.id));
    for(const id of newsReaders.keys())nearby.add(entries[humans-1+readerOrdinal(id)]);
    for(const e of nearby){
      if(!e || known.has(e.id) || (e.isHuman?coveredHumans:coveredBots).has(e.ordinal))continue;
      const p=position(e);
      if(!p)continue;
      const dx=p.x-eye.x,dy=eye.y-p.y,dz=p.z-eye.z;
      const depth=dx*eye.lookX+dy*eye.lookY+dz*eye.lookZ,d2=dx*dx+dy*dy+dz*dz;
      if(depth<=0 || d2>vicinity**2 || d2-depth*depth>(depth*aperture+16)**2)continue;
      candidates.push({e,p,d2});
    }
    if(!candidates.length)return peers;
    candidates.sort((a,b)=>a.d2-b.d2);
    const result=peers.slice();
    for(const {e,p} of candidates){
      if(result.some(q=>(q.x-p.x)**2+(q.y-p.y)**2+(q.z-p.z)**2<32**2))continue;
      result.push({...p,id:e.id,kind:'approximation',approximate:true,bot:!e.isHuman,ordinal:e.ordinal});
      if(result.length-peers.length>=nearbyLimit)break;
    }
    return result;
  }
  function counts(){return {people:humans,bots,networkPeople:onlineHumans-1,localPeople:humans-onlineHumans,
    networkBots:sharedSeed===null?knownBots:bots,localBots:sharedSeed===null?bots-knownBots:0,
    renderLimit:nearbyLimit,nearbyBots:[...lastSeen],clock:activeClock};}
  function clue(bot){return {group:Math.floor(owners[bot]/10),lane:owners[bot]%10};}
  function residentDining(kind,ordinal){
    const human=kind==='human';
    if(!human && kind!=='bot')return null;
    if(!Number.isInteger(ordinal) || (human?ordinal<1 || ordinal>=humans:ordinal<0 || ordinal>=bots))return null;
    if((human?coveredHumans:coveredBots).has(ordinal))return null;
    const entry=entries[human?ordinal-1:humans-1+ordinal];
    if(entry&&newsReaders.has(entry.id))return null;
    const d=entry && !residents.has(entry.id) && entry.dining;
    if(!d)return null;
    const status=diningStatus(d,activeClock),visit=entry.hollow?.sample(activeClock);
    return visit?{...status,activity:visit.phase,hollowVisit:visit}:status;
  }
  function briefing(bot){
    const e=state.observed[bot],c=clue(bot),owner=state.reveals[bot];
    return {bot:botName(bot),dining:residentDining('bot',bot),recorded:!!e,clue:'Assignment register '+(c.group+1)+' of 10',
      trace:e?'Assignment signature '+(c.lane+1)+' of 10':'',owner:owner==null?'':humanName(owner),
      fee:1+Math.min(3,state.misses[bot]??0)};
  }
  async function transact(bot,human,observe){
    const perform=()=>{
      if(!canWrite())return 'Local play is paused in this tab.';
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
  return {elapsed,view,distant,scoped,counts,briefing,residentDining,hollowVisits,exhibitVisitors,economy,transact,seed,checkpoint,reload,setResidents,
    newsReaderAvailable,setNewsReaders,newsVisit:id=>newsReaders.get(id),sampleTick,market:()=>market.summary(),get fundedPlots(){return market.plots;}};
}
