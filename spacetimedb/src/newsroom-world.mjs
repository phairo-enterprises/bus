import {PLATE_HZ} from '../../plate/plate-movement.js';
import {NEWSROOM_TABLE} from '../../plate/starting-district.js';
import {createNewsroomReaders} from '../../plate/newsroom-readers.js';
import {createCityTectonics} from '../../plate/city-tectonics.js';
import {tectonicEntries} from '../../plate/city-tectonic-entries.js';
import {publishedOutsideEdition,readNewsroomRoster} from './newsroom-roster.mjs';

const sampleTicks=PLATE_HZ/4;
const leaseTicks=30*PLATE_HZ;

function save(table,row){
  if(table.id.find(1))table.id.update(row);
  else table.insert(row);
}

// The same catalogue revision invalidates the geometry for newly arriving
// observers, running riders and clients holding a prior placement.
function changeCatalogVersion(db){
  const catalog=db.worldCatalog.id.find(1)??{id:1,version:0n,nextLink:1n,halo:3n,gears:2n,byteBudgetUsed:128};
  if(catalog.version>=BigInt(Number.MAX_SAFE_INTEGER))throw Error('World catalogue revision limit reached.');
  save(db.worldCatalog,{...catalog,version:catalog.version+1n});
}
function publishMotion(db,model){
  const previous=db.worldCityMotion.id.find(1);
  const snapshot=JSON.stringify(model.snapshot());
  if(previous?.snapshot===snapshot)return false;
  save(db.worldCityMotion,{id:1,snapshot});
  changeCatalogVersion(db);
  return true;
}

function prepareBulletin(db,catalog,tick){
  const geometry=[],places=[];
  for(const {workshopGeometry,...place} of readNewsroomRoster(db,catalog,tick)){
    if(workshopGeometry)geometry.push([place.exampleId,workshopGeometry]);
    places.push(place);
  }
  const shapes=JSON.stringify(Object.fromEntries(geometry));
  const prior=db.worldCityWorkshop?.id.find(1);
  const shapesChanged=(prior?.shapes??'{}')!==shapes;
  if(shapesChanged)save(db.worldCityWorkshop,{id:1,shapes});
  return {places,shapesChanged};
}

const citySamples=new WeakMap();
export function sharedCityPlate(catalog,plateId,tick,includeIdle=false){
  const snapshot=catalog?.cityTectonics;
  if(!snapshot||tick<snapshot.tick)return null;
  let sample=citySamples.get(snapshot);
  if(!sample){
    sample={model:createCityTectonics(snapshot)};
    citySamples.set(snapshot,sample);
  }
  if(!includeIdle&&!sample.model.running)return null;
  if(sample.tick!==tick){
    sample.byRoute=new Map();
    for(const [id,city] of sample.model.sample(tick)){
      sample.byRoute.set(city.plateId,city);
      sample.byRoute.set('example/'+encodeURIComponent(id),city);
    }
    sample.tick=tick;
  }
  return sample.byRoute.get(plateId)??null;
}

export function steerWorldCity(db,id,target,tick){
  const row=db.worldCityMotion?.id.find(1);
  if(!row)return false;
  const model=createCityTectonics(JSON.parse(row.snapshot));
  if(!model.steer(id,target,tick))return false;
  publishMotion(db,model);
  return true;
}

function residentDestinations(places,model,tick){
  if(!model.running)return places;
  const positions=model.sample(tick);
  return places.map(place=>{
    const city=positions.get(place.exampleId);
    if(!city)return place;
    const arrival={...place.arrival,x:city.x+(place.arrival.x-place.x),z:city.z+(place.arrival.z-place.z)};
    return {...place,x:city.x,z:city.z,arrival};
  });
}

// Calls from concurrent seats share one transactional clock. A slow poll may
// span several display samples; a World with no live seats resumes its readers
// at their last positions. Opening a second window never creates more trips.
export function advanceWorldNews(db,now,readCatalog,exactTick){
  if(!db.worldNewsDesk)return undefined;
  const tick=Math.floor(now*PLATE_HZ/1000);
  const boundary=exactTick??tick-tick%sampleTicks;
  const walk=db.worldNewsWalk.id.find(1);
  const priorTick=walk?Number(walk.tick):boundary;
  const prior=db.worldNewsDesk.id.find(1);
  const editorVersion=String(db.editorCatalog.id.find(1)?.version??0n)+'/'+publishedOutsideEdition.revision;
  const catalogVersion=String(db.worldCatalog.id.find(1)?.version??0n);
  const refresh=!prior||prior.dirty||prior.editorVersion!==editorVersion||prior.catalogVersion!==catalogVersion;
  if(walk&&(boundary<priorTick||boundary===priorTick&&!refresh))return JSON.parse(walk.visible);

  const saved=db.worldCityMotion.id.find(1);
  const previous=saved?JSON.parse(saved.snapshot):undefined;
  const model=createCityTectonics(previous);
  const at=Math.max(priorTick,boundary,previous?.tick??0);
  const lastPlaces=prior?JSON.parse(prior.plates):[];
  const {places,shapesChanged}=refresh?prepareBulletin(db,readCatalog(),at):{places:lastPlaces,shapesChanged:false};
  let admitted=places;
  if(prior&&refresh){
    const active=new Map(places.map(p=>[p.id,p.exampleId]));
    admitted=lastPlaces.filter(p=>active.get(p.id)===p.exampleId);
  }
  if(!prior)model.sync(tectonicEntries(places),at);
  const readers=createNewsroomReaders({seed:318,desk:NEWSROOM_TABLE,saved:walk?JSON.parse(walk.readers):undefined});
  let motionChanged=refresh;
  function step(t){
    const arrivals=[];
    readers.advance(t,residentDestinations(admitted,model,t),arrival=>arrivals.push(arrival));
    for(const event of arrivals.sort((a,b)=>a.arrivalTick-b.arrivalTick||a.readerId.localeCompare(b.readerId))){
      if(model.arrive(event))motionChanged=true;
    }
  }
  // Decisions made before a new bulletin keep their identities. Readers
  // recheck the active compilation at physical contact with the destination.
  if(walk&&at-priorTick<=leaseTicks){
    for(let t=Math.max(priorTick+sampleTicks,previous?.tick??0);t<at;t+=sampleTicks)step(t);
  }
  step(at);
  if(prior&&refresh){
    model.sync(tectonicEntries(places),at);
    admitted=places;
    step(at);
  }
  const published=motionChanged&&publishMotion(db,model);
  const encoded=refresh?JSON.stringify(places):prior.plates;
  if(!published&&(shapesChanged||encoded!==prior?.plates))changeCatalogVersion(db);
  const currentVersion=String(db.worldCatalog.id.find(1)?.version??0n);
  if(refresh||prior.catalogVersion!==currentVersion){
    save(db.worldNewsDesk,{id:1,dirty:false,editorVersion,catalogVersion:currentVersion,plates:encoded});
  }
  const visible=readers.readers(true);
  save(db.worldNewsWalk,{id:1,tick:BigInt(at),readers:JSON.stringify(readers.snapshot()),visible:JSON.stringify(visible)});
  return visible;
}

export function attachNewsReaders(db,population,rows){
  if(!population||!rows)return;
  population.newsReaders=rows;
  // Seat restoration can replay an older movement frame against today's
  // city state. The news clock remains the receipt's authoritative anchor.
  const walk=db.worldNewsWalk.id.find(1);
  if(walk)population.newsTick=Number(walk.tick);
}
