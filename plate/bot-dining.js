import {createTraversal,sampleTraversal} from './vector-traversal.js';
import {PLATE_SCALE} from './plate-movement.js';
import {plateFloorAtFixed} from './tectonic-plates.js?v=void-20261202-1';

const radius=16;
const distance=(a,b)=>Math.max(Math.abs(a.x-b.x), Math.abs(a.y-b.y), Math.abs(a.z-b.z));
const point=(plate,x,z)=>({x,y:plateFloorAtFixed(plate,x,z,1),z});

// Clip the complete center line against the solid expanded by the sphere radius.
function crosses(a,b,left,right,near,far) {
  let start=0,end=1;
  for(const [origin,delta,lo,hi] of [[a.x,b.x-a.x,left,right],[a.z,b.z-a.z,near,far]]) {
    if(delta===0){if(origin<lo || origin>hi)return false;continue;}
    const u=(lo-origin)/delta,v=(hi-origin)/delta;
    start=Math.max(start,Math.min(u,v));end=Math.min(end,Math.max(u,v));
    if(start>end)return false;
  }
  return true;
}
function blocked(a,b,solids) {
  return solids.some(s=>s.top<=Math.max(a.y,b.y) &&
    crosses(a,b,s.x-s.halfWidth-radius,s.x+s.halfWidth+radius,s.z-s.halfDepth-radius,s.z+s.halfDepth+radius));
}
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

export function createResidentDining(entry,restaurants,solids,grounds,hash,paceChangedAt=0,flightPaceSince=paceChangedAt) {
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
  const section=restaurants.find(r=>r.placeId===home.id) ?? restaurants.reduce((best,r)=>
    (r.x-base.x)**2+(r.z-base.z)**2 < (best.x-base.x)**2+(best.z-base.z)**2 ? r:best);
  const target={x:Math.round(section.x),y:section.y,z:Math.round(section.z)};
  const walk=inside(target,home) && point(home,target.x,target.z).y===target.y && !blocked(base,target,solids);
  const mode=walk?'walking':'flying';
  const vector=(a,b,m)=>createTraversal({space:'simulated',mover:entry.id,mode:m,points:[a,b]});
  const patrol=vector(base,patrolEnd,'walking');
  const stops=[base];
  if(!walk) {
    // Disconnected slabs have no walkable shortcut. Rise vertically, clear
    // any crossed slab/building, then descend at the open service point.
    let ceiling=Math.min(base.y,target.y);
    for(const p of grounds)if(crosses(base,target,p.minX-radius,p.maxX+radius,p.minZ-radius,p.maxZ+radius)){
      const top=p.owner?Math.min(p.floor,2*p.previewFloor-p.floor-32):p.floor+Math.min(0,p.gradeX??0)+Math.min(0,p.gradeZ??0);
      ceiling=Math.min(ceiling,top);
    }
    for(const s of solids)if(crosses(base,target,s.x-s.halfWidth-radius,s.x+s.halfWidth+radius,s.z-s.halfDepth-radius,s.z+s.halfDepth+radius))
      ceiling=Math.min(ceiling,s.top);
    ceiling=Math.floor(ceiling)-64;
    stops.push({...base,y:ceiling},{...target,y:ceiling});
  }
  stops.push(target);
  let travel=0;
  const priorScale=walk?2:3,flightScale=walk?1:2,tripScale=priorScale*flightScale;
  const trips=stops.slice(1).map((p,i)=>{
    const duration=tripScale*Math.max(1,Math.ceil(distance(p,stops[i])/(walk?1:6)));
    const ramp=flightScale*Math.min(30,Math.floor(duration/flightScale/4));
    const leg={start:travel,duration,ramp,route:vector(stops[i],p,mode)};
    travel+=duration;return leg;
  });
  const duty=2100+hash%2101,dwell=180+(hash>>>12)%181;
  const period=duty+2*travel+dwell;
  const walkTicks=Math.max(1,3*distance(base,patrolEnd)),pause=120+(hash>>>8)%121;
  const laps=Math.max(1,Math.floor(duty/(2*(walkTicks+pause))));
  const halfLap=Math.floor(duty/(2*laps));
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
  const oldTravel=travel/tripScale,oldPeriod=duty+2*oldTravel+dwell;
  const oldTime=paceChangedAt+(entry.ordinal<6?hash%duty:hash%oldPeriod);
  const previousOffset=stretchTransit(oldTime,duty,oldTravel,dwell,priorScale)-paceChangedAt;
  const offset=stretchTransit(flightPaceSince+previousOffset,duty,oldTravel*priorScale,dwell,flightScale)-flightPaceSince;
  // The departure belongs to the foundation, including for surveys and funded plots.
  const localX=base.x-home.minX,localZ=base.z-home.minZ;
  const departure=home.drifting?{get x(){return home.minX+localX;},y:base.y,get z(){return home.minZ+localZ;}}:base;
  return {base:departure,patrol,section,target,mode,trips,travel,duty,dwell,offset,period,menu,
    halfLap,walkTicks,patrolTicks:halfLap*2*laps};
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
    const ascent=d.mode==='flying' && leg===d.trips[0];
    const descent=d.mode==='flying' && leg===d.trips[2];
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
  return position;
}
// Accelerate and brake on the same integer curve in either direction. Only
// the ends ease; a long flight spends most of its time at cruising speed.
function easedStep(route,t,duration,ramp=Math.min(30,Math.floor(duration/4))) {
  if(!ramp)return sampleTraversal(route,t,duration);
  const total=2*ramp*(duration-ramp);
  const step=t<ramp?t*t:t>duration-ramp?total-(duration-t)**2:ramp*(2*t-ramp);
  return sampleTraversal(route,step,total);
}
export function residentPosition(d,clock,home) {
  const phase=(clock+d.offset)%d.period;
  const origin=d.patrol.points[0],homeX=d.base.x-origin.x,homeZ=d.base.z-origin.z;
  if(phase<d.duty){
    const tick=Math.min(phase,d.patrolTicks);
    const half=Math.floor(tick/d.halfLap),time=Math.min(tick%d.halfLap,d.walkTicks);
    const place=easedStep(d.patrol,half%2?d.walkTicks-time:time,d.walkTicks);
    return point(home,place.x+homeX,place.z+homeZ);
  }
  const outbound=phase-d.duty;
  const t=outbound<=d.travel?outbound:outbound<d.travel+d.dwell?d.travel:d.period-phase;
  const p=legAt(d,t,homeX,homeZ);
  if(d.mode==='walking')return point(home,p.x,p.z);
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
