import {worldToPlate} from './world-coordinates.js';

const berths=['halo','gears'];
export const exampleRouteId=id=>'example/'+encodeURIComponent(id);

// Only the two original berths have saved plate bodies and host vote IDs.
// A game's public route follows its compilation, even after the roster changes.
export function placeCityExamples(places,examples) {
  const result=places.filter(place=>!place.exampleOnly).map(place=>{
    const index=berths.indexOf(place.id);
    if(index<0)return place;
    const {exampleId,exampleRouteId,exampleBasis,exampleDestination,exampleVisits,exampleScope,exampleRow,...base}=place;
    return {...base,name:index===0?'West community dock':'East community dock'};
  });
  const displays=result.filter(place=>berths.includes(place.id));
  for(const [index,row] of examples.entries()){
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
    Object.assign(place,{name:row.title,exampleId:row.id,exampleRouteId:route,exampleBasis:row.basis,
      exampleDestination:row.destination,exampleScope:row.scope,exampleVisits:row.visits??[],exampleRow:row});
  }
  return result;
}
