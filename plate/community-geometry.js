import {court,courtPlate} from './arcade-court.js';
import {restaurantCounter,restaurantServicePoint} from './restaurant-sections.js';
export const unitsPerMetre=29;
const unit=unitsPerMetre;

export function communitySlot(i) {
  return {x:i<2?[-12,14][i]:Math.round(Math.cos(i*2.4)*(13+i*1.4)),
    z:i<2?[20,29][i]:Math.round(26+Math.sin(i*2.4)*(11+i*1.2))};
}
export function rankedCities(cities,support) {
  return cities.sort((a,b)=>support[b.id]-support[a.id] || (a.id<b.id?-1:a.id>b.id?1:0));
}

// These are the six asymmetric towers and central spire drawn by the existing
// city renderer. Retain its corner counts, rotation, taper and .15 radian twist.
const tau = 2*Math.PI;
export const cityTowers = Array.from({length:6},(_,j) => ({
  x:2*Math.cos(tau*j/6), z:1.4*Math.sin(tau*j/6), r:.55+j*.08,
  h:2+(j*3)%5, sides:4+j%2, rotation:j*.33, taper:.56
}));
cityTowers.push({x:0,z:0,r:.9,h:5.4,sides:5,rotation:.16,taper:.26});

export function landmarkSolids(place) {
  const solids=[];
  function box(x,z,halfWidth,halfDepth,height) {
    // Quantize authored polar geometry once so physics stays on the integer grid.
    solids.push({x:place.type==='city'?place.x+Math.round(x*unit):Math.round(place.x+x*unit),
      z:place.type==='city'?place.z+Math.round(z*unit):Math.round(place.z+z*unit),
      halfWidth:Math.round(halfWidth*unit),halfDepth:Math.round(halfDepth*unit),
      top:Math.round(place.y-height*unit)});
  }
  if (place.type==='city') {
    if(!place.exampleId)for (const t of cityTowers) box(t.x,t.z,t.r*.76,t.r*.76,t.h);
  } else if (place.type==='gate') {
    for (const x of [-1.15,1.15]) box(x,.14,.045,.14,2.1);
  } else if (place.type==='house') {
    box(0,0,Math.SQRT2,Math.SQRT2,1.8);
  } else if (place.type==='peer') {
    box(0,0,.55,.55,2.05);
  }
  return solids;
}
// Extents of the authored rings, roofs and towers, in metres. Each foundation
// also carries the full body at its arrival and service points. The side
// patio keeps the counter off the normal visit-to-enter path.
const footprint={spiral:[1.92,1.92],gate:[1.4,.6],house:[2.1,2.1],peer:[.75,.75],city:[4,3.3],district:[1.4,1.4]};
export function landmarkPlate(place) {
  const [w,d]=footprint[place.type];
  const arrival=place.arrival ?? place;
  const service=restaurantServicePoint(place),counter=restaurantCounter(service);
  // Round the authored city footprint once in plate-local coordinates. A late
  // reader at a fractional anchor must get the same slab as a carried rider.
  const ox=place.type==='city'?place.x:0,oz=place.type==='city'?place.z:0;
  const foundation={id:place.id,floor:place.y,thickness:courtPlate.thickness,
    minX:ox+Math.floor(Math.min(place.x-w*unit,arrival.x-court.radius,service.x-court.radius,counter.x-counter.halfWidth)-ox),
    maxX:ox+Math.ceil(Math.max(place.x+w*unit,arrival.x+court.radius,service.x+court.radius,counter.x+counter.halfWidth)-ox),
    minZ:oz+Math.floor(Math.min(place.z-d*unit,arrival.z-court.radius,service.z-court.radius,counter.z-counter.halfDepth)-oz),
    maxZ:oz+Math.ceil(Math.max(place.z+d*unit,arrival.z+court.radius,service.z+court.radius,counter.z+counter.halfDepth)-oz)};
  if(place.cityTectonics){
    const {halfWidth,halfDepth}=place.cityTectonics;
    foundation.minX=Math.min(foundation.minX,place.x-halfWidth);
    foundation.maxX=Math.max(foundation.maxX,place.x+halfWidth);
    foundation.minZ=Math.min(foundation.minZ,place.z-halfDepth);
    foundation.maxZ=Math.max(foundation.maxZ,place.z+halfDepth);
  }
  return foundation;
}
