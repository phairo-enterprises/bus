// Service points and counter footprints use the courtyard's simulation coordinates.
// Counters face negative Z. Community restaurants move with their parent plate.
const stops = {
  city: [82, -90],
  house: [65, -65],
  gate: [52, -38],
  peer: [48, -39],
  spiral: [-72, -4]
};
const menus = {
  'backup-strats': ['Sandwich', 'Noodles', 'Fruit bowl'],
  spiral: ['Rice bowl', 'Vegetable soup', 'Flatbread'],
  halo: ['Grilled vegetables', 'Rice bowl', 'Flatbread'],
  gears: ['Bean stew', 'Roast potatoes', 'Sandwich'],
  house: ['Fruit bowl', 'Vegetable soup', 'Baked potato'],
  rat: ['Noodles', 'Bean wrap', 'Fruit bowl'],
  peer: ['Sandwich', 'Rice bowl', 'Salad'],
  city: ['Noodles', 'Vegetable soup', 'Flatbread']
};
const caches = new WeakMap();
const court = {id:'backup-strats',name:'Backup Strats',x:300,y:430,z:175,color:'#6ba9ff'};

export function restaurantServicePoint(place) {
  const [dx,dz]=stops[place.type]??[0,0];
  const city=place.type==='city';
  return {x:city?place.x+dx:Math.round(place.x+dx),y:Math.round(place.y),z:city?place.z+dz:Math.round(place.z+dz)};
}

export function restaurantSections(places) {
  if (caches.has(places)) return caches.get(places);
  const sections = [court, ...places.filter(p=>Object.hasOwn(stops,p.type))].map(place=>{
    const section={id:'restaurant-'+place.id,placeId:place.id,name:place.name+' restaurant',
      ...restaurantServicePoint(place),color:place.color,menu:Object.freeze(menus[place.id] ?? menus.city)};
    if(place.driftTarget)Object.defineProperties(section,{
      x:{enumerable:true,get:()=>place.x+stops.city[0]},
      z:{enumerable:true,get:()=>place.z+stops.city[1]}
    });
    return Object.freeze(section);
  });
  caches.set(places,sections);
  return sections;
}

export function restaurantCounter(section) {
  return {x:section.x,z:section.z+22,halfWidth:10,halfDepth:4,top:section.y-14};
}
