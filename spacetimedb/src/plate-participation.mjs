import {restaurantServicePoint,restaurantCounter} from '../../plate/restaurant-sections.js';
import {PLATE_SCALE,PLATE_HZ,compileMovement,MOVEMENT_COMPONENTS,spawnPlateBody,stepPlateBody,restsOnSurface,wireSlopeContact} from '../../plate/plate-movement.js';
import {unitsPerMetre,landmarkPlate,landmarkSolids} from '../../plate/community-geometry.js';
import {cityAnchor,cityTargets} from '../../plate/community-drift.js';
import {court} from '../../plate/arcade-court.js';
import {WORLD_CONTROL_HOLD_TICKS} from './world/world-movement.mjs';
import {sharedCityPlate} from './newsroom-world.mjs';
import {worldToPlate} from '../../plate/world-coordinates.js';

const plan=compileMovement(MOVEMENT_COMPONENTS.gravy);
const abilities={groundJump:true,airJump:true,groundDash:true,airDash:true};
const scale=PLATE_SCALE, unit=unitsPerMetre;
const origin=worldToPlate(0,0,0);
const maps=new Map();
function shiftedShape(row,dx){
  const result={...row};
  for(const key of ['minX','maxX','x'])if(typeof row[key]==='number')result[key]+=dx;
  if(row.corners)result.corners=row.corners.map(([x,z])=>[x+dx,z]);
  if(row.vertices)result.vertices=row.vertices.map(([x,y,z])=>[x+dx,y,z]);
  return result;
}
function plateMap(id,city,workshop) {
  const custom=id.startsWith('link-');
  const district=id.startsWith('example/');
  const shape=city ? [district,city.halfWidth,city.halfDepth].join('/') : String(custom);
  // Each active berth retains only its latest geometry as visits grow the slab.
  const cacheId=city?id:custom;
  const previous=maps.get(cacheId);
  if (previous?.shape!==shape || previous.workshop!==workshop) {
    const place={id:'city',exampleId:city?.id,type:district?'district':'city',x:0,y:0,z:0,
      arrival:{x:0,z:-(district?.75:custom?1.4:3.9)*unit},cityTectonics:city};
    const foundation=landmarkPlate(place);
    const solids=landmarkSolids(place);
    if(!district)solids.push(restaurantCounter(restaurantServicePoint(place)));
    const space={...court,floor:0,gravityFluid:{bottom:0},spawnZ:place.arrival.z,plates:[foundation],solids};
    let deck;
    const bounds={minX:foundation.minX,maxX:foundation.maxX,minZ:foundation.minZ,maxZ:foundation.maxZ};
    if(workshop){
      const dx=workshop.side*city.halfWidth,extra={};
      for(const key of ['plates','solids','roundSolids']){
        extra[key]=workshop.geometry[key].map(row=>shiftedShape(row,dx));
        space[key]=[...(space[key]??[]),...extra[key]];
        for(const row of extra[key]){
          bounds.minX=Math.min(bounds.minX,row.minX??row.x-row.halfWidth);
          bounds.maxX=Math.max(bounds.maxX,row.maxX??row.x+row.halfWidth);
          bounds.minZ=Math.min(bounds.minZ,row.minZ??row.z-row.halfDepth);
          bounds.maxZ=Math.max(bounds.maxZ,row.maxZ??row.z+row.halfDepth);
        }
      }
      deck={space:{...space,...extra},platforms:[]};
    }
    // The bounded city plate uses the same World drive as the local courtyard.
    maps.set(cacheId,{id:'backup-strats',shape,workshop,deck,bounds,foundation,space,platforms:[],spawn:[0,0]});
  }
  return maps.get(cacheId);
}
function locate(catalog,id,tick) {
  const city=sharedCityPlate(catalog,id,tick);
  if(city)return {city,version:catalog.version};
  if(id.startsWith('example/'))return null;
  const target=cityTargets(catalog.linkPlates,catalog.support).get(id);
  return target?{target,route:catalog.cityRoutes?.[id],version:catalog.version}:null;
}
function riderWorkshop(catalog,run){
  const city=run.anchor.city,all=catalog?.cityWorkshopGeometry;
  return city && all && Object.hasOwn(all,city.id)?all[city.id]:undefined;
}
export function onSharedWorkshop(catalog,city,pose){
  const workshop=riderWorkshop(catalog,{anchor:{city}});
  if(!workshop)return false;
  const {bounds,deck}=plateMap(city.plateId,city,workshop);
  const x=pose.x-city.x,z=pose.z-city.z,y=pose.y-court.floor;
  if(x<bounds.minX || x>bounds.maxX || z<bounds.minZ || z>bounds.maxZ)return false;
  const pitch=unit/1000;
  if(wireSlopeContact(deck,{x,y,z},pitch))return true;
  // Flat editor tops lie on whole or half units. Recover their plane inside
  // the half-millimetre rounding interval of the shared sphere.
  const top=Math.round(y*2)/2;
  return Math.abs(top-y)<=pitch/2 && restsOnSurface(deck,{x:Math.round(x*scale),y:top*scale,z:Math.round(z*scale)});
}
function publishPose(seat) {
  const {body,anchor}=seat.plateRun;
  const mm=n=>Math.round(n*1000/(scale*unit));
  const at=anchor.city?{x:anchor.city.x-origin.x,z:anchor.city.z-origin.z}:
    anchor.target?cityAnchor(anchor.route,anchor.target,seat.plateRun.tick):{x:anchor.x*unit,z:anchor.z*unit};
  Object.assign(seat.actor,{x:mm(at.x*scale+body.x),y:mm(-body.y)||0,z:mm(at.z*scale+body.z),vy:0});
}
function advance(seat,now,onTravel,workshop) {
  const run=seat.plateRun, map=plateMap(run.id,run.anchor.city,workshop), slab=map.bounds;
  const next=Math.floor(now*PLATE_HZ/1000);
  for (;run.tick<next;run.tick++) {
    const held=run.tick<run.holdUntil;
    // Several input packets can arrive before one fixed tick. Keep the
    // direction from the dash packet, independent of a subsequent release.
    const moveX=run.dash?.x??(held?run.x:0),moveZ=run.dash?.z??(held?run.z:0);
    const input={left:moveX<0,right:moveX>0,forward:moveZ<0,backward:moveZ>0,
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
        run.body.z<slab.minZ*scale || run.body.z>slab.maxZ*scale ||
        (map.deck && run.body.inVoid && run.body.y>map.space.radius*scale)) {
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
  if(map.deck && run.body.grounded && restsOnSurface(map.deck,run.body))run.dockSide=workshop.side;
  else delete run.dockSide;
  publishPose(seat);
}
// Between a rider's own requests the host still owns the simulation. A
// witness reads that same tick without consuming anyone else's queued input.
function refreshAnchor(seat,catalog,tick) {
  const run=seat.plateRun,previous=run.anchor.city;
  if(previous && tick<catalog.cityTectonics?.tick)return true;
  const id=previous?'example/'+encodeURIComponent(previous.id):run.id;
  const anchor=locate(catalog,id,tick);
  if(!anchor){
    // An archived compilation leaves its rider at the last known world position.
    delete seat.plateRun;
    seat.warp=(seat.warp??0)+1;
    return false;
  }
  run.anchor=anchor;
  if(previous && anchor.city && run.dockSide)
    run.body.x+=run.dockSide*(anchor.city.halfWidth-previous.halfWidth)*scale;
  if(anchor.city)run.id=anchor.city.plateId;
  return true;
}

export function projectedPlateSeat(seat,now,readCatalog) {
  const run=seat.plateRun;
  const tick=Math.floor(now*PLATE_HZ/1000);
  if(!run || !readCatalog && run.tick>=tick)return seat;
  const projected={...seat,actor:{...seat.actor},
    plateRun:{...run,body:JSON.parse(JSON.stringify(run.body))}};
  const catalog=readCatalog?.();
  if(catalog && !refreshAnchor(projected,catalog,tick))return projected;
  advance(projected,now,undefined,riderWorkshop(catalog,projected.plateRun));
  return projected;
}
// Only this host's simulation can create or advance participation. Free coordinates,
// activities and teleports leave the component before they move the public sphere.
export function applyPlateParticipation(seat,command,now,replay,version,readCatalog,onTravel) {
  const starting=command.action.startsWith('platePlay:');
  const id=starting?command.action.slice(10):null;
  if ((starting || command.action==='plateLeave') && (!seat.admissionPose || seat.app.room!=='world'))
    return {status:409,code:'plate_room',error:'Return to the shared courtyard to play on a plate.'};
  const tick=Math.floor(now*PLATE_HZ/1000);
  let catalog;
  const read=()=>catalog??=readCatalog();
  const anchor=starting && !replay?locate(read(),id,tick):null;
  if (starting && !replay && !anchor) return {status:404,code:'plate_not_found',error:'Choose a shared community plate.'};
  if (seat.plateRun) {
    if (seat.plateRun.anchor.city || version!==seat.plateRun.anchor.version)refreshAnchor(seat,read(),tick);
    if(seat.plateRun)advance(seat,now,onTravel,riderWorkshop(catalog,seat.plateRun));
  }
  if (replay) return;
  if (starting) {
    const plateId=anchor.city?.plateId??id,map=plateMap(plateId,anchor.city);
    const body=spawnPlateBody(0,0,map);
    body.z=Math.round(map.space.spawnZ*scale);
    seat.plateRun={id:plateId,anchor,start:tick,tick,body,holdUntil:tick,x:0,z:0};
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
    if(command.plateMove==='dash' && (command.x || command.z))run.dash={x:command.x,z:command.z};
    run.dive=Boolean(run.dive || command.plateMove==='dive');
    run.holdUntil=run.tick+WORLD_CONTROL_HOLD_TICKS;
  }
}
