import {worldToPlate} from './world-coordinates.js';
import {cityGenreProfile} from './gauge-city-roster.js';

const berths=['halo','gears'];
export const exampleRouteId=id=>'example/'+encodeURIComponent(id);

function exampleFields(row) {
  return {name:row.title,exampleId:row.id,exampleRouteId:exampleRouteId(row.id),exampleBasis:row.basis,
    exampleDestination:row.destination,exampleScope:row.scope,exampleVisits:row.visits??[],exampleRow:row,
    cityProfile:cityGenreProfile(row)};
}

function circulating(rows) {
  const engaged=rows.some(row=>row.subscribers>0||row.residentSubscribers>0||row.usage>0);
  return rows.filter(row=>{
    if(row.residentSubscribers>0)return true;
    if(!row.destination && row.qualifiedBy?.every(reason=>reason.kind==='outside-catalog'))return row.subscribers>0;
    return !engaged||row.subscribers!==0||row.usage!==0;
  });
}

// A retired entrance stays eligible in the directory. Its directory entry has
// no physical coordinates and cannot be mistaken for a currently placed dock.
export function qualifiedCityExamples(places,rows) {
  const active=new Map(places.filter(p=>p.exampleId).map(p=>[p.exampleId,p]));
  if(!rows)return [...active.values()].map(p=>({...p,exampleActive:true}));
  return rows.map(row=>{
    const place=active.get(row.id);
    return place?{...place,exampleActive:true}:{id:exampleRouteId(row.id),...exampleFields(row),exampleActive:false};
  });
}

// Only the two original berths have saved plate bodies and host vote IDs.
// A game's public route follows its compilation, even after the roster changes.
export function placeCityExamples(places,examples) {
  const result=places.filter(place=>!place.exampleOnly).map(place=>{
    const index=berths.indexOf(place.id);
    if(index<0)return place;
    const {exampleId,exampleRouteId,exampleBasis,exampleDestination,exampleVisits,exampleScope,exampleRow,cityProfile,...base}=place;
    return {...base,name:index===0?'West community dock':'East community dock'};
  });
  const displays=result.filter(place=>berths.includes(place.id));
  for(const [index,row] of circulating(examples).entries()){
    const route=exampleRouteId(row.id);
    let place=index<berths.length?displays.find(p=>p.id===berths[index]):null;
    if(!place){
      // Extend the gallery south in parallel aisles, leaving a walkable
      // gap between entrances. The index is a display position, never its ID.
      const extra=index-berths.length;
      const x=-12+(extra%5)*12,z=45+Math.floor(extra/5)*12;
      place={id:route,type:'district',color:'#78d4bf',exampleOnly:true,
        ...worldToPlate(x,0,z),arrival:worldToPlate(x,0,z-.75)};
      result.push(place);
    }
    Object.assign(place,exampleFields(row));
  }
  return result;
}
