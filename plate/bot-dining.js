import {createTraversal,sampleTraversal} from './vector-traversal.js';
import {PLATE_SCALE} from './plate-movement.js';
import {plateFloorAtFixed} from './tectonic-plates.js?v=void-20261202-1';
import {createResidentNavigation,crosses,residentPathBlocked as blocked} from './resident-navigation.js';
import {rideHeight,rideDuration} from './arcade-district.js';

const radius=16;
const distance=(a,b)=>Math.max(Math.abs(a.x-b.x), Math.abs(a.y-b.y), Math.abs(a.z-b.z));
const point=(plate,x,z)=>({x,y:plateFloorAtFixed(plate,x,z,1),z});

export {blocked as residentPathBlocked};
const inside=(p,plate)=>p.x>=plate.minX && p.x<=plate.maxX && p.z>=plate.minZ && p.z<=plate.maxZ;

// Stretch only time spent travelling. Home and table pauses and completed
// meal counts retain their place in a saved or already-running world.
function stretchTransit(time,duty,travel,dwell,factor) {
  const period=duty+2*travel+dwell,phase=time%period;
  const outbound=Math.min(travel,Math.max(0,phase-duty));
  const inbound=Math.max(0,phase-duty-travel-dwell);
  return time+(2*travel*Math.floor(time/period)+outbound+inbound)*(factor-1);
}

// Ascending until clear of the highest crossed slab only requires testing
// slabs above the current ceiling. This index also serves old save clocks.
export function clearanceIndex(grounds){
  return grounds.map(p=>({left:p.minX-radius,right:p.maxX+radius,near:p.minZ-radius,far:p.maxZ+radius,
    top:p.owner?Math.min(p.floor,2*p.previewFloor-p.floor-32):p.floor+Math.min(0,p.gradeX??0)+Math.min(0,p.gradeZ??0)}))
    .sort((a,b)=>a.top-b.top);
}

// An assigned survey stays on its foundation. Build clear return legs once,
// alternate the inspected corners, and reverse the circuit after each meal.
// A narrow or obstructed deck can still use the clear outward leg in reverse.
function surveyRoutes(base,end,atHome,patrol,vector,solids,duty,pause){
  const variants=[];
  const leg=(route,back=false)=>{
    const [a,b]=route.points;
    return {route,back,ticks:Math.max(1,3*distance(a,b))};
  };
  const outward=leg(patrol);
  for(const corner of [atHome(base.x,end.z),atHome(end.x,base.z)]){
    if(distance(base,corner)<radius || distance(end,corner)<radius ||
        blocked(end,corner,solids) || blocked(corner,base,solids))continue;
    const legs=[outward,leg(vector(end,corner,'walking')),leg(vector(corner,base,'walking'))];
    const travel=legs.reduce((sum,l)=>sum+l.ticks,0);
    if(travel+3*pause<=duty)variants.push({legs,travel});
  }
  if(!variants.length)variants.push({legs:[outward,leg(patrol,true)],travel:2*outward.ticks});
  const required=Math.max(...variants.map(v=>v.travel+pause*v.legs.length));
  const laps=Math.max(1,Math.floor(duty/required)),span=Math.floor(duty/laps);
  for(const v of variants)v.pause=Math.floor((span-v.travel)/v.legs.length);
  return {variants,span,laps,walkTicks:outward.ticks,patrolTicks:span*laps};
}

function surveyPosition(d,phase,cycle){
  const lap=Math.floor(phase/d.span);
  if(lap>=d.laps)return d.patrol.points[0];
  const {legs,pause}=d.variants[(lap+cycle)%d.variants.length];
  const reverse=cycle%2===1;
  let time=phase%d.span;
  for(let i=0;i<legs.length;i++){
    const {route,back,ticks}=legs[reverse?legs.length-1-i:i];
    if(time<ticks+pause){
      const t=Math.min(ticks,time);
      return easedStep(route,reverse!==back?ticks-t:t,ticks);
    }
    time-=ticks+pause;
  }
  return d.patrol.points[0];
}

export function residentCounter(restaurants,home,base){
  return restaurants.find(r=>r.placeId===home.id) ?? restaurants.reduce((best,r)=>
    (r.x-base.x)**2+(r.z-base.z)**2 < (best.x-base.x)**2+(best.z-base.z)**2 ? r:best);
}

export function createResidentDining(entry,restaurants,solids,grounds,hash,paceChangedAt=0,flightPaceSince=paceChangedAt,
    navigate=createResidentNavigation(grounds,solids),walkSince=0,clearance=clearanceIndex(grounds)) {
  const home=entry.home;
  const minX=Math.ceil(home.minX+radius),maxX=Math.floor(home.maxX-radius);
  const minZ=Math.ceil(home.minZ+radius),maxZ=Math.floor(home.maxZ-radius);
  const atHome=(x,z)=>point(home,Math.min(maxX,Math.max(minX,Math.round(x))),Math.min(maxZ,Math.max(minZ,Math.round(z))));
  let base=atHome(entry.x,entry.z);
  // Pick an open vertical departure point even on a plate with buildings.
  if(blocked(base,base,solids)) {
    let found=false;
    for(let iz=0;iz<8 && !found;iz++)for(let ix=0;ix<8 && !found;ix++){
      const candidate=atHome(minX+Math.floor((maxX-minX)*ix/7),minZ+Math.floor((maxZ-minZ)*iz/7));
      if(!blocked(candidate,candidate,solids)){base=candidate;found=true;}
    }
    if(!found)return null;
  }
  let patrolEnd=base;
  for(const [dx,dz] of [[entry.spanX,entry.spanZ],[-entry.spanX,0],[0,-entry.spanZ],[22,22],[-22,0]]) {
    const p=atHome(base.x+dx,base.z+dz);
    if(distance(base,p)>8 && !blocked(base,p,solids)){patrolEnd=p;break;}
  }
  const section=residentCounter(restaurants,home,base);
  const target={x:Math.round(section.x),y:section.y,z:Math.round(section.z)};
  const direct=inside(target,home) && point(home,target.x,target.z).y===target.y && !blocked(base,target,solids);
  const path=direct?null:navigate?.(home,base,section.placeId,target);
  const walk=direct || Boolean(path);
  const mode=walk?'walking':'vehicle';
  const vector=(a,b,m)=>createTraversal({space:'simulated',mover:entry.id,mode:m,points:[a,b]});
  const patrol=vector(base,patrolEnd,'walking');
  let stops=[base];
  if(!direct) {
    // Only disconnected trips dispatch a vehicle. The old crossing remains
    // a timing reference when a household switches to a walkable route.
    let ceiling=Math.min(base.y,target.y);
    for(const p of clearance){
      if(p.top>=ceiling)break;
      if(crosses(base,target,p.left,p.right,p.near,p.far)){ceiling=p.top;break;}
    }
    for(const s of solids)if(crosses(base,target,s.x-s.halfWidth-radius,s.x+s.halfWidth+radius,s.z-s.halfDepth-radius,s.z+s.halfDepth+radius))
      ceiling=Math.min(ceiling,s.top);
    ceiling=Math.floor(ceiling)-64;
    stops.push({...base,y:ceiling},{...target,y:ceiling});
  }
  stops.push(target);
  // Keep the original route clock as the reference for existing worlds.
  // The replacement walk preserves the meal count and fraction of each
  // journey at migration. Subsequent trips run at normal walking speed.
  const oldTravel=stops.slice(1).reduce((ticks,p,i)=>ticks+Math.max(1,Math.ceil(distance(p,
    !i && path && home.owner?{...base,y:home.floor}:stops[i])/(direct?1:6))),0);
  if(path)stops=[base,...path.map(step=>step.point)];
  let travel=0;
  const priorScale=direct?2:3,flightScale=walk?1:2,tripScale=walk?2:6;
  const trips=stops.slice(1).map((p,i)=>{
    const duration=tripScale*Math.max(1,Math.ceil(distance(p,stops[i])/(walk?1:6)));
    const ramp=flightScale*Math.min(30,Math.floor(duration/flightScale/4));
    const leg={start:travel,duration,ramp,route:vector(stops[i],p,mode),surface:path?.[i].surface};
    travel+=duration;return leg;
  });
  const duty=2100+hash%2101,dwell=180+(hash>>>12)%181;
  const period=duty+2*travel+dwell;
  const survey=surveyRoutes(base,patrolEnd,atHome,patrol,vector,solids,duty,120+(hash>>>8)%121);
  // Compare preferences among foods that have cooled off. With three dishes,
  // a bot's last two meals cycle out of favour before either is chosen again.
  const preference=section.menu.map((name,i)=>({name,taste:(hash>>>(i*9))&511}));
  const menu=[];
  for(let meal=0;meal<preference.length;meal++){
    let best=-Infinity,choice;
    for(const {name,taste} of preference){
      const boredom=name===menu.at(-1)?1024:name===menu.at(-2)?512:0;
      if(taste-boredom>best){best=taste-boredom;choice=name;}
    }
    menu.push(choice);
  }
  const oldPeriod=duty+2*oldTravel+dwell;
  const oldTime=paceChangedAt+(entry.ordinal<6?hash%duty:hash%oldPeriod);
  const previousOffset=stretchTransit(oldTime,duty,oldTravel,dwell,priorScale)-paceChangedAt;
  let offset=stretchTransit(flightPaceSince+previousOffset,duty,oldTravel*priorScale,dwell,direct?1:2)-flightPaceSince;
  if(path){
    const before=oldTravel*6,oldTime=walkSince+offset,priorPeriod=duty+2*before+dwell;
    const leg=oldTime%priorPeriod;
    const progress=leg<duty?leg:leg<duty+before?duty+Math.floor((leg-duty)*travel/before):
      leg<duty+before+dwell?leg+travel-before:period-Math.ceil((priorPeriod-leg)*travel/before);
    offset=Math.floor(oldTime/priorPeriod)*period+progress-walkSince;
  }
  // The departure belongs to the foundation, including for surveys and funded plots.
  const localX=base.x-home.minX,localZ=base.z-home.minZ;
  const departure=home.drifting?{get x(){return home.minX+localX;},y:base.y,get z(){return home.minZ+localZ;}}:base;
  // Level transfers use a powered cockpit. Steeper trips exceeding the
  // arcade ride's full vertical stroke use its upright passenger carriage.
  const vehicle=walk?null:{id:entry.id+'/vehicle',form:Math.abs(base.y-target.y)<=rideHeight(rideDuration/2)?'cockpit':'lift'};
  return {base:departure,patrol,section,target,mode,vehicle,trips,travel,duty,dwell,offset,period,menu,
    ...survey};
}

function clockFor(d,clock) {
  const t=clock+d.offset;
  return {phase:t%d.period,cycle:Math.floor(t/d.period)};
}
function legAt(d,t,homeX,homeZ) {
  const leg=d.trips.find(l=>t<=l.start+l.duration)??d.trips.at(-1);
  let route=leg.route;
  let scale=1;
  const counterX=d.section.x-d.target.x,counterZ=d.section.z-d.target.z;
  if(homeX || homeZ || counterX || counterZ){
    // The ascent stays over home and the descent stays over the counter.
    // The walking leg or horizontal flight connects their current positions.
    const ascent=d.vehicle && leg===d.trips[0];
    const descent=d.vehicle && leg===d.trips[2];
    const [a,b]=route.points;
    route=leg.translated??=createTraversal(route);
    const [start,end]=route.points;
    // Translated dining stops can sit between authored pixels on a moving city.
    // Keep traversal interpolation integral, including its BigInt path.
    if(![homeX,homeZ,counterX,counterZ].every(Number.isInteger))scale=PLATE_SCALE;
    start.x=(a.x+(descent?counterX:homeX))*scale;start.z=(a.z+(descent?counterZ:homeZ))*scale;
    end.x=(b.x+(ascent?homeX:counterX))*scale;end.z=(b.z+(ascent?homeZ:counterZ))*scale;
    route.legs[0].dx=end.x-start.x;route.legs[0].dz=end.z-start.z;
  }
  const position=easedStep(route,t-leg.start,leg.duration,leg.ramp);
  position.x/=scale;position.z/=scale;
  if(leg.surface)return groundPoint(leg.surface,position.x,position.z);
  return position;
}
function groundPoint(surface,x,z){
  return {x,z,y:plateFloorAtFixed(surface,x*PLATE_SCALE,z*PLATE_SCALE,PLATE_SCALE)/PLATE_SCALE};
}
// Accelerate and brake on the same integer curve in either direction. Only
// the ends ease; a long flight spends most of its time at cruising speed.
function easedStep(route,t,duration,ramp=Math.min(30,Math.floor(duration/4))) {
  const total=ramp?2*ramp*(duration-ramp):duration;
  const step=!ramp?t:t<ramp?t*t:t>duration-ramp?total-(duration-t)**2:ramp*(2*t-ramp);
  if(route.mode==='walking'){
    // Whole-pixel truncation at a corner can push a clear route into a
    // cabinet. Preserve the same fixed subpixels as the player body.
    const a=route.points[0],{dx,dz}=route.legs[0];
    const offset=delta=>Math.trunc(delta*PLATE_SCALE*step/total)/PLATE_SCALE;
    return {x:a.x+offset(dx),y:a.y,z:a.z+offset(dz)};
  }
  return sampleTraversal(route,step,total);
}
// A scheduled vehicle owns the crossing. The passenger boards and alights
// at the two actual ground contacts. Return trips traverse the same legs in
// reverse. Camera distance cannot advance the vehicle or change the rider.
export function residentVehicle(d,clock){
  if(!d?.vehicle)return null;
  const phase=(clock+d.offset)%d.period;
  const returning=phase>=d.duty+d.travel+d.dwell;
  const elapsed=phase-d.duty-(returning?d.travel+d.dwell:0);
  if(elapsed<0 || elapsed>=d.travel)return null;
  const direction=returning?-1:1;
  const heading=Math.atan2(direction*(d.section.x-d.base.x),direction*(d.section.z-d.base.z));
  const [first,,last]=d.trips;
  const stage=elapsed<(returning?last:first).duration?'boarding':
    elapsed<d.travel-(returning?first:last).duration?'crossing':'landing';
  return {...d.vehicle,heading,stage,elapsed};
}
export function residentPosition(d,clock,home) {
  const phase=(clock+d.offset)%d.period;
  const origin=d.patrol.points[0],homeX=d.base.x-origin.x,homeZ=d.base.z-origin.z;
  if(phase<d.duty){
    const place=surveyPosition(d,phase,Math.floor((clock+d.offset)/d.period));
    return groundPoint(home,place.x+homeX,place.z+homeZ);
  }
  const outbound=phase-d.duty;
  const t=outbound<=d.travel?outbound:outbound<d.travel+d.dwell?d.travel:d.period-phase;
  const p=legAt(d,t,homeX,homeZ);
  if(d.mode==='walking')return d.trips[0].surface?p:groundPoint(home,p.x,p.z);
  // A streamed slope may have only a coarse floor until the player arrives.
  // Its full surface supplies both the patrol and the takeoff/landing height.
  if(t<d.trips[0].duration) {
    const exact=point(home,d.base.x,d.base.z).y;
    p.y+=Math.trunc((exact-d.base.y)*(d.trips[0].duration-t)/d.trips[0].duration);
  }
  return p;
}

export function diningStatus(d,clock) {
  const {phase,cycle}=clockFor(d,clock);
  const arrival=d.duty+d.travel,leave=arrival+d.dwell;
  const served=phase>=arrival,meals=cycle+Number(served),n=d.menu.length;
  let activity,mode=d.mode,hunger;
  if(phase<d.duty){activity='Patrolling';mode='walking';hunger=20+Math.floor(50*phase/d.duty);}
  else if(phase<arrival){activity='Going to eat';hunger=70+Math.floor(30*(phase-d.duty)/d.travel);}
  else if(phase<leave){activity='Eating';mode='at table';hunger=0;}
  else{activity='Returning to patrol';hunger=Math.floor(20*(phase-leave)/d.travel);}
  return {activity,mode,hunger,meals,restaurant:d.section.name,restaurantId:d.section.id,
    food:d.menu[cycle%n],lastFood:meals?d.menu[(meals-1)%n]:null,
    recentFoods:Array.from({length:Math.min(2,meals)},(_,i)=>d.menu[(meals-1-i)%n])};
}
