import {MUSEUM_PLATES,museumPoint,museumPlate,museumPosition,museumMove,validMuseumRoute} from './museum-anchors.js';
import {unitsPerMetre} from './community-geometry.js';
import {cityTargets,cityAnchor,restoreCityRoute,retargetCities,translateCity} from './community-drift.js';
import {WORLD_PLACES,createWorldLayout,worldToPlate,plateToWorld} from './world-landmarks.js?v=void-20261202-1';
import {arcadeColors,arcadeFinish,swatchCss} from './arcade-palette.js';
import {placeCityExamples,qualifiedCityExamples} from './city-example-layout.js';
import {createCityTectonics,attachCityForecast} from './city-tectonics.js';
import {tectonicEntries} from './city-tectonic-entries.js';
import {measureCityAttachments} from './browser-workshop-geometry.js';
import {sharedCityPlaces} from './shared-city-bulletin.js';

const initialSupport={halo:3,gears:2};
const byId=(a,b)=>a.id<b.id?-1:a.id>b.id?1:0;
function linkURL(value) {
  let url;
  try { url=new URL(value); } catch {}
  if (!url || !['http:','https:'].includes(url.protocol)) throw new Error('Enter an HTTP or HTTPS web address.');
  return url.href;
}

// Device copies remember only their own placements. Independent exhibit keys
// allow two tabs to save different plates without replacing a whole catalogue.
const devicePositionKey=id=>'max.museum.position.v1/'+id;
export function deviceMuseumRoutes(browser){
  const museumRoutes={};
  for(const {id} of MUSEUM_PLATES){
    try{
      const saved=JSON.parse(browser.localStorage?.getItem(devicePositionKey(id))??'null');
      if(museumPoint(saved))museumRoutes[id]={x:saved.x,z:saved.z,target:{x:saved.x,z:saved.z},tick:0};
    }catch{}
  }
  return museumRoutes;
}
export function saveDeviceMuseumTarget(browser,id,target){
  try{browser.localStorage?.setItem(devicePositionKey(id),JSON.stringify(target));}catch{}
}

export function createSharedPlates(catalog) {
  if (!catalog || !Number.isSafeInteger(catalog.version) || catalog.version<0 ||
      !Array.isArray(catalog.linkPlates) || !catalog.support) throw new Error('Invalid shared plate catalogue.');
  // Imported private scenes preserve unknown records. Every shared record
  // contributes to the same world geometry for every connected seat.
  const plates=createLocalPlates({...catalog,linkPlates:catalog.linkPlates.slice().sort(byId)},true);
  if (plates.places.filter(p=>p.url).length!==catalog.linkPlates.length ||
      !['halo','gears',...catalog.linkPlates.map(p=>p.id)].every(id=>
        Number.isSafeInteger(catalog.support[id]) && catalog.support[id]>=0)) {
    throw new Error('Incomplete shared plate catalogue.');
  }
  return plates;
}

export function createLocalPlates(app={},shared=false) {
  const links=[], ids=new Set(), urls=new Set(), support={...initialSupport};
  const records=Array.isArray(app.linkPlates)?app.linkPlates.slice():[];
  let next=1, layout=null, outerName=app.outerName, examples=null, exampleKey=null;
  let communityParts=null,partsKey=null;
  const restoredAttachments=new Map((app.cityTectonics?.cities??[]).filter(c=>c.attachments).map(c=>[c.id,c.attachments]));
  const bulletin=shared?(app.cityBulletin?.places??app.cityBulletin??null):null;
  if(bulletin!==null&&!Array.isArray(bulletin))throw Error('Invalid host city bulletin.');
  const journal=Array.isArray(app.journal)?app.journal.slice():[];
  function append(id,name,url) {
    if (typeof name!=='string' || !name.trim() || name.length>54) throw new Error('Enter a place name of 1–54 characters.');
    if (!/^link-[1-9]\d*$/.test(id) || ids.has(id)) throw new Error('The scene contains an invalid link plate ID.');
    const number=Number(id.slice(5));
    if (!Number.isSafeInteger(number) || number>=Number.MAX_SAFE_INTEGER) throw new Error('The link plate ID is out of range.');
    const href=linkURL(url);
    if (urls.has(href)) throw new Error('This link already has a plate.');
    const link={id,name:name.trim(),url:href};
    ids.add(id);urls.add(href);links.push(link);support[id]=1;next=Math.max(next,number+1);
    return link;
  }
  // Older files may carry unrecognized link records alongside playable ones.
  // Keep their original data on export; only create geometry for valid places.
  for (const link of records) {
    const n=typeof link?.id==='string' && /^link-[1-9]\d*$/.test(link.id) ? Number(link.id.slice(5)) : 0;
    if (Number.isSafeInteger(n) && n<Number.MAX_SAFE_INTEGER) next=Math.max(next,n+1);
    try {append(link?.id,link?.name,link?.url);} catch {}
  }
  for (const id of Object.keys(support)) {
    const votes=app.support?.[id];
    if (Number.isSafeInteger(votes) && votes>=0) support[id]=votes;
  }
  let targets=cityTargets(links,support),routes={},at=app.cityTick??0;
  const tectonics=createCityTectonics(app.cityTectonics);
  if(app.cityTectonics)at=Math.max(at,app.cityTectonics.tick);
  if(!Number.isSafeInteger(at)||at<0)throw Error('Invalid city travel clock.');
  for(const [id,r] of Object.entries(app.cityRoutes??{})){
    if(!targets.has(id))throw Error('Invalid city travel record.');
    routes[id]=restoreCityRoute(r,at);
  }
  const museumRoutes={};
  for(const [id,route] of Object.entries(app.museumRoutes??{})){
    if(!museumPlate(id)||!validMuseumRoute(route,at))throw Error('Invalid museum travel record.');
    museumRoutes[id]=structuredClone(route);
  }
  function arrange(tick) {
    if(tick!==undefined){
      const dest=cityTargets(links,support);
      routes=retargetCities(targets,dest,routes,tick);targets=dest;at=tick;
    }
    if (bulletin===null&&!communityParts?.length&&!tectonics.running&&!examples && !links.length && support.halo===3 && support.gears===2&&!Object.keys(routes).length&&!Object.keys(museumRoutes).length) {
      if(!shared)tectonics.sync(tectonicEntries(WORLD_PLACES),at);
      layout=null;return;
    }
    // A legacy host supplies no physical election. Its client may browse a
    // newer culture desk, but cannot install that edition's cities in host space.
    const localSelection=examples && (!shared || !examples.some(row=>row.outsideRevision));
    const entries=bulletin!==null?sharedCityPlaces(WORLD_PLACES,bulletin,examples):
      localSelection?placeCityExamples(WORLD_PLACES,examples):WORLD_PLACES;
    const places=entries.map(p=>({...p}));
    for (const link of links) places.push({...link,type:'city',color:swatchCss(arcadeFinish(arcadeColors.green).accent)});
    places.filter(p=>p.type==='city').forEach(p=>{
      const target=targets.get(p.id),a=cityAnchor(routes[p.id],target,at);
      const {x,y,z}=worldToPlate(0,0,0);
      Object.assign(p,{x:x+a.x,y,z:z+a.z});
      p.arrival={x:p.x,y,z:p.z-(p.url?1.4:3.9)*unitsPerMetre};
      if(a.x!==target.x||a.z!==target.z){
        p.driftTarget={x:x+target.x,z:z+target.z};
        const route=routes[p.id];
        if(route.stepTicks)p.driftClock={stepTicks:route.stepTicks,phase:(at-route.tick)%route.stepTicks};
      }else delete routes[p.id];
    });
    for(const place of places){
      const route=museumRoutes[place.id];
      if(!route)continue;
      place.museumPositioned=true;
      const position=museumPosition(place.id,route,at);
      place.arrival={...place.arrival,x:place.arrival.x+position.x-place.x,z:place.arrival.z+position.z-place.z};
      Object.assign(place,position);
      if(position.x!==route.target.x||position.z!==route.target.z)place.driftTarget={...route.target};
    }
    if(!shared){
      const attachments=communityParts?measureCityAttachments(communityParts,places):restoredAttachments;
      for(const p of places){
        const measured=attachments.get(p.exampleId);
        if(measured){
          p.cityAttachments={side:measured.side,boxes:measured.boxes};
          if(measured.geometry)p.workshopGeometry={side:measured.side,geometry:measured.geometry};
        }
      }
      if(examples||!app.cityTectonics)tectonics.sync(tectonicEntries(places),at);
    }
    if(tectonics.running){
      const samples=tectonics.sample(at);
      for(const p of places){
        const c=samples.get(p.exampleId);
        if(!c||c.plateId!==p.id)continue;
        p.arrival={...p.arrival,x:p.arrival.x+c.x-p.x,z:p.arrival.z+c.z-p.z};
        Object.assign(p,{x:c.x,z:c.z,cityTectonics:c,driftTarget:c.target??{x:c.x,z:c.z}});
        delete p.driftClock;
        attachCityForecast(p,tectonics,at);
      }
    }
    layout=createWorldLayout(places);
  }
  function advance(tick){
    if(tick<=at||!layout?.drifts.size)return false;
    at=tick;
    const origin=worldToPlate(0,0,0);
    const citySamples=tectonics.running?tectonics.sample(tick):null;
    let moved=false;
    for(const [id,drift] of layout.drifts){
      if(drift.place.cityTectonics){
        const c=citySamples?.get(drift.place.exampleId);
        if(!c)continue;
        const dx=c.x-drift.place.x,dz=c.z-drift.place.z;
        if(dx||dz){translateCity(drift,dx,dz);moved=true;}
        drift.place.cityTectonics=c;
        drift.place.driftTarget=c.target??{x:c.x,z:c.z};
        attachCityForecast(drift.place,tectonics,tick);
        continue;
      }
      if(museumPlate(id)){
        const route=museumRoutes[id],position=museumPosition(id,route,tick);
        translateCity(drift,position.x-drift.place.x,position.z-drift.place.z);
        moved=true;
        if(position.x===route.target.x&&position.z===route.target.z)layout.drifts.delete(id);
        continue;
      }
      const target=targets.get(id),a=cityAnchor(routes[id],target,tick);
      const dx=origin.x+a.x-drift.place.x,dz=origin.z+a.z-drift.place.z;
      if(drift.place.driftClock)drift.place.driftClock.phase=(tick-routes[id].tick)%routes[id].stepTicks;
      if(dx||dz){translateCity(drift,dx,dz);moved=true;}
      if(a.x===target.x&&a.z===target.z){layout.drifts.delete(id);delete routes[id];}
    }
    return moved;
  }
  arrange();
  function add(name,url,tick) {
    const link=append('link-'+next,name,url);
    records.push({...link});
    arrange(tick);
    journal.push({tick,kind:'create plate',data:{...link}});
    return link.id;
  }
  function vote(id,tick) {
    if (!Object.hasOwn(support,id)) throw new Error('Choose a community plate.');
    if (support[id]===Number.MAX_SAFE_INTEGER) throw new Error('This plate has reached the supported count.');
    support[id]++;
    arrange(tick);
    const positions=(layout?.places ?? WORLD_PLACES).filter(p=>p.type==='city').map(p=>{
      const {x,z}=plateToWorld(p.x,p.y,p.z);
      return [p.id,x,z];
    });
    journal.push({tick,kind:'plate support',data:{id,support:support[id],positions}});
  }
  function pushMuseum(id,x,z,actor,tick,origin){
    // The first push begins at the registered slip. Saved routes always
    // retain their absolute World positions, including the original berth.
    const current=museumRoutes[id]??(origin && {x:origin.x,z:origin.z,target:origin,tick});
    museumRoutes[id]=museumMove(id,current,tick,'push',x,z,actor);
    at=tick;arrange();return {...museumRoutes[id].target};
  }
  function visit(place,tick) {
    outerName=place.name;journal.push({tick,kind:'visit plate',data:{id:place.id,name:place.name}});
  }
  function snapshot() {
    return {linkPlates:records.slice(),support:{...app.support,...support},journal:journal.slice(),cityRoutes:structuredClone(routes),cityTick:at,...(tectonics.running?{cityTectonics:tectonics.snapshot()}:{}),...(Object.keys(museumRoutes).length?{museumRoutes:structuredClone(museumRoutes)}:{}),...(outerName?{outerName}:{})};
  }
  function setExamples(rows){
    const key=JSON.stringify(rows);
    if(key===exampleKey)return false;
    examples=rows;exampleKey=key;arrange();return true;
  }
  function setCommunityParts(parts,tick=at){
    if(shared||!Array.isArray(parts)||!Number.isSafeInteger(tick))return false;
    const selected=parts.filter(p=>p.community);
    const key=JSON.stringify(selected);
    if(key===partsKey)return false;
    const hadGeometry=Boolean(communityParts?.length||restoredAttachments.size);
    communityParts=selected;partsKey=key;
    if(!selected.length&&!hadGeometry)return false;
    at=Math.max(at,tick);arrange();return true;
  }
  function recordNewsArrival(event){
    if(shared||!event||!Number.isSafeInteger(event.arrivalTick))return false;
    const arrivalTick=Math.max(at,event.arrivalTick);
    if(!tectonics.arrive({...event,arrivalTick}))return false;
    at=arrivalTick;arrange();return true;
  }
  function steerCity(id,target,tick){
    if(shared||!Number.isSafeInteger(tick))return false;
    const when=Math.max(at,tick);
    if(!tectonics.steer(id,target,when))return false;
    at=when;arrange();return true;
  }
  return {add,vote,pushMuseum,visit,snapshot,advance,setExamples,setCommunityParts,recordNewsArrival,steerCity,get tectonicTick(){return at;},
    get drifting(){return Boolean(layout?.drifts.size);},get layout(){return layout;},get places(){return layout?.places ?? WORLD_PLACES;},
    get exampleCandidates(){
      const places=layout?.places??WORLD_PLACES;
        let directory=examples;
        if(bulletin!==null && examples){
          const byId=new Map(examples.map(row=>[row.id,row]));
          for(const place of places)if(place.exampleRow)byId.set(place.exampleId,place.exampleRow);
          directory=[...byId.values()];
        }
        const candidates=qualifiedCityExamples(places,directory);
        if(!shared)return candidates;
        const revision=bulletin?.find(place=>place.cityProfile?.outsideRevision)?.cityProfile.outsideRevision??null;
        return candidates.map(place=>({...place,hostOutsideRevision:revision}));
    },votes:id=>support[id]};
}
