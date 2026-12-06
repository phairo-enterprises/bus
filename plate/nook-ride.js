import {plateFloorAtFixed,platesAtFixed} from './tectonic-plates.js';

// Resident terrain changes at a stream boundary. Keep only the current
// segment ID on the actor and resolve it in the installed geometry.
const trackIndices=new WeakMap();
function tracksIn(plates){
  let tracks=trackIndices.get(plates);
  if(!tracks){
    tracks=new Map();
    for(const plate of plates){
      if(!plate.nookTrack)continue;
      const {from,to}=plate.nookTrack;
      const dx=to[0]-from[0],dz=to[2]-from[2],span=Math.hypot(dx,dz);
      if(span>0)tracks.set(plate.id,{plate,from,dx,dz,span,rise:to[1]-from[1]});
    }
    trackIndices.set(plates,tracks);
  }
  return tracks;
}

function nearbyNookEntry(map,body,scale,clearance=0){
  for(const plate of platesAtFixed(map,body.x,body.z,scale)){
    if(!plate.nookTrack?.entry)continue;
    const gap=plateFloorAtFixed(plate,body.x,body.z,scale)-body.y;
    if(gap>=0 && gap<=clearance)return plate;
  }
  return null;
}

const mouthContacts=new WeakMap();
export function nookMouthAt(map,body,scale){
  const plates=map.space.plates;
  let cached=mouthContacts.get(body);
  if(cached?.plates===plates && cached.x===body.x && cached.y===body.y && cached.z===body.z)return cached.mouth;
  const mouth=nearbyNookEntry(map,body,scale);
  if(!cached){cached={};mouthContacts.set(body,cached);}
  cached.plates=plates;cached.x=body.x;cached.y=body.y;cached.z=body.z;cached.mouth=mouth;
  return mouth;
}

export function catchNookEntry(map,body,support,engage,tick,scale,clearance,holdTicks){
  if(body.nookRide || (!engage && !body.nookCatch))return null;
  if(body.grounded){
    const contact=support?.nookTrack?.entry?support:nookMouthAt(map,body,scale);
    const pending=body.nookCatch;
    delete body.nookCatch;
    return engage || (pending?.until>=tick && contact?.id===pending.id)?contact:null;
  }
  // Preserve a tap during the final body-height of a drop. Another surface
  // or an explicit relocation consumes the pending contact.
  if(engage && body.vy>=0){
    const target=nearbyNookEntry(map,body,scale,clearance);
    if(target)body.nookCatch={id:target.id,until:tick+holdTicks};
  }else if(body.nookCatch?.until<tick)delete body.nookCatch;
  return null;
}

function forkExit(segment,tracks,moveX,moveZ){
  let exit,score=-Infinity;
  for(const id of segment.plate.nookTrack.next){
    const candidate=tracks.get(id);
    if(!candidate)continue;
    const alignment=(moveX*candidate.dx+moveZ*candidate.dz)/candidate.span;
    if(alignment>score){score=alignment;exit=candidate;}
  }
  return exit;
}

// Rail contact turns the rolling velocity along the bed. Each tick follows
// its actual collision surface, including below other decks and inside tubes.
export function stepNookRide(body,entry,map,scale,moveX,moveZ,gravity,place){
  const tracks=tracksIn(map.space.plates);
  let ride=body.nookRide,segment=tracks.get(ride?.id??entry?.id);
  if(!segment){delete body.nookRide;return false;}
  if(!ride){
    const {from,dx,dz,span}=segment;
    const projection=((body.x-from[0]*scale)*dx+(body.z-from[2]*scale)*dz)/span;
    const distance=Math.max(0,Math.min(Math.round(span*scale),Math.round(projection)));
    ride=body.nookRide={id:segment.plate.id,distance,speed:Math.max(0,Math.round((body.vx*dx+body.vz*dz)/span)),
      offsetX:body.x-Math.round(from[0]*scale+dx*distance/span),
      offsetZ:body.z-Math.round(from[2]*scale+dz*distance/span)};
    body.motion=null;body.pendingLip=null;body.lipJump=false;body.dashTicks=0;
    body.rollRemainderX=0;body.rollRemainderZ=0;body.airDashing=false;
    body.airJumpSpent=false;body.airJumpsUsed=0;body.airDashSpent=false;
  }
  const {rise,span}=segment;
  // A solid sphere gains 5/7 of tangential gravity. The gutter limits its
  // speed at sharp bends. Carry the residual travel through each joint.
  const acceleration=5*gravity*rise*span/(7*(span*span+rise*rise));
  ride.speed=Math.max(scale/8,Math.min(12*scale,ride.speed+Math.round(acceleration)));
  let travel=ride.speed;
  while(travel>0){
    const length=Math.round(segment.span*scale),remaining=length-ride.distance;
    if(travel<remaining){
      const center=(1-travel/remaining)*.93;
      ride.offsetX=Math.round(ride.offsetX*center);ride.offsetZ=Math.round(ride.offsetZ*center);
      ride.distance+=travel;
      break;
    }
    ride.distance=length;
    ride.offsetX=0;ride.offsetZ=0;
    travel-=remaining;
    const exit=forkExit(segment,tracks,moveX,moveZ);
    if(!exit){delete body.nookRide;break;}
    segment=exit;ride.id=exit.plate.id;ride.distance=0;
  }
  const x=Math.round(segment.from[0]*scale+segment.dx*ride.distance/segment.span)+ride.offsetX;
  const z=Math.round(segment.from[2]*scale+segment.dz*ride.distance/segment.span)+ride.offsetZ;
  body.vx=x-body.x;body.vz=z-body.z;
  place(body,x,plateFloorAtFixed(segment.plate,x,z,scale));
  body.z=z;
  body.vy=0;body.grounded=true;body.coyote=5;body.inVoid=false;body.freeDrift=false;
  body.voidTrail=null;body.clutchActive=true;
  return true;
}
