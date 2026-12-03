import {restaurantServicePoint,restaurantCounter} from '../../plate/restaurant-sections.js';
import {PLATE_SCALE,PLATE_HZ,compileMovement,MOVEMENT_COMPONENTS,spawnPlateBody,stepPlateBody} from '../../plate/plate-movement.js';
import {unitsPerMetre,landmarkPlate,landmarkSolids} from '../../plate/community-geometry.js';
import {cityAnchor,cityTargets} from '../../plate/community-drift.js';
import {court} from '../../plate/arcade-court.js';
import {WORLD_CONTROL_HOLD_TICKS} from './world/world-movement.mjs';

const plan=compileMovement(MOVEMENT_COMPONENTS.gravy);
const abilities={groundJump:true,airJump:true,groundDash:true,airDash:true};
const scale=PLATE_SCALE, unit=unitsPerMetre;
const maps=new Map();
function plateMap(id) {
  const custom=id.startsWith('link-');
  if (!maps.has(custom)) {
    const place={id:'city',type:'city',x:0,y:0,z:0,arrival:{x:0,z:-(custom?1.4:3.9)*unit}};
    const foundation=landmarkPlate(place);
    maps.set(custom,{foundation,space:{...court,floor:0,gravityFluid:{bottom:0},spawnZ:place.arrival.z,
      plates:[foundation],solids:[...landmarkSolids(place),restaurantCounter(restaurantServicePoint(place))]},platforms:[],spawn:[0,0]});
  }
  return maps.get(custom);
}
function locate(catalog,id) {
  const target=cityTargets(catalog.linkPlates,catalog.support).get(id);
  return target?{target,route:catalog.cityRoutes?.[id],version:catalog.version}:null;
}
function publishPose(seat) {
  const {body,anchor}=seat.plateRun;
  const mm=n=>Math.round(n*1000/(scale*unit));
  const at=anchor.target?cityAnchor(anchor.route,anchor.target,seat.plateRun.tick):{x:anchor.x*unit,z:anchor.z*unit};
  Object.assign(seat.actor,{x:mm(at.x*scale+body.x),y:mm(-body.y)||0,z:mm(at.z*scale+body.z),vy:0});
}
function advance(seat,now,onTravel) {
  const run=seat.plateRun, map=plateMap(run.id), slab=map.foundation;
  const next=Math.floor(now*PLATE_HZ/1000);
  for (;run.tick<next;run.tick++) {
    const held=run.tick<run.holdUntil;
    const input={left:held&&run.x<0,right:held&&run.x>0,forward:held&&run.z<0,backward:held&&run.z>0,
      jump:run.jump,dash:run.dash,dive:run.dive,clutch:held && run.clutch===true};
    run.jump=run.dash=run.dive=false;
    const {x,z,grounded,dashTicks}=run.body;
    stepPlateBody(run.body,input,plan,map,slab.maxX*scale,abilities,null,run.tick-run.start,run.tick);
    const stepping=input.left||input.right||input.forward||input.backward||dashTicks||run.body.dashTicks;
    if(onTravel && grounded && stepping && !run.body.clutchActive){
      // Fixed-point distance in tile metres along the dominant horizontal axis.
      // Measure the simulated body relative to its plate, excluding plate drift.
      const distance=Math.max(Math.abs(run.body.x-x),Math.abs(run.body.z-z));
      if(distance){
        const mode=run.body.dashTicks||dashTicks?'running':'walking';
        const full=(run[mode]??0)+distance,metres=Math.floor(full/(scale*unit));
        run[mode]=full%(scale*unit);
        if(metres)onTravel(mode,metres,run.tick);
      }
    }
    if (run.body.x<slab.minX*scale || run.body.x>slab.maxX*scale ||
        run.body.z<slab.minZ*scale || run.body.z>slab.maxZ*scale) {
      publishPose(seat);
      delete seat.plateRun;
      seat.warp=(seat.warp??0)+1;
      return;
    }
    // With no held or buffered movement a grounded body stays put until the next input.
    const motion=run.body.motion;
    const idle=!motion || (motion.startup && !motion.speed && !motion.activeCode && !motion.retentionTicks &&
      !motion.scanLength && !motion.pending.length && !motion.followup.length);
    if ((!held || !run.x && !run.z && !run.clutch) && run.body.grounded && !run.body.vx && !run.body.vz && !run.body.dashTicks && idle) {
      run.tick=next;
      run.body.logicTick=next-run.start;
      break;
    }
  }
  publishPose(seat);
}
// Between a rider's own requests the host still owns the simulation. A
// witness reads that same tick without consuming anyone else's queued input.
export function projectedPlateSeat(seat,now) {
  const run=seat.plateRun;
  if(!run || run.tick>=Math.floor(now*PLATE_HZ/1000))return seat;
  const projected={...seat,actor:{...seat.actor},
    plateRun:{...run,body:JSON.parse(JSON.stringify(run.body))}};
  advance(projected,now);
  return projected;
}
// Only this host's simulation can create or advance participation. Free coordinates,
// activities and teleports leave the component before they move the public sphere.
export function applyPlateParticipation(seat,command,now,replay,version,readCatalog,onTravel) {
  const starting=command.action.startsWith('platePlay:');
  const id=starting?command.action.slice(10):null;
  if ((starting || command.action==='plateLeave') && (!seat.admissionPose || seat.app.room!=='world'))
    return {status:409,code:'plate_room',error:'Return to the shared courtyard to play on a plate.'};
  const anchor=starting && !replay?locate(readCatalog(),id):null;
  if (starting && !replay && !anchor) return {status:404,code:'plate_not_found',error:'Choose a shared community plate.'};
  if (seat.plateRun) {
    if (version!==seat.plateRun.anchor.version) seat.plateRun.anchor=locate(readCatalog(),seat.plateRun.id);
    advance(seat,now,onTravel);
  }
  if (replay) return;
  if (starting) {
    const tick=Math.floor(now*PLATE_HZ/1000), map=plateMap(id);
    const body=spawnPlateBody(0,0,map);
    body.z=Math.round(map.space.spawnZ*scale);
    seat.plateRun={id,anchor,start:tick,tick,body,holdUntil:tick,x:0,z:0};
    seat.warp=(seat.warp??0)+1;
    publishPose(seat);
  } else if (seat.plateRun && (command.pose || command.action)) {
    delete seat.plateRun;
    seat.warp=(seat.warp??0)+1;
  } else if (seat.plateRun) {
    const run=seat.plateRun;
    run.x=command.x;run.z=command.z;
    run.clutch=command.clutch===true;
    run.jump=Boolean(run.jump || command.jump && !run.jumpHeld);
    run.jumpHeld=command.jump;
    run.dash=Boolean(run.dash || command.plateMove==='dash');
    run.dive=Boolean(run.dive || command.plateMove==='dive');
    run.holdUntil=run.tick+WORLD_CONTROL_HOLD_TICKS;
  }
}
