import {PLATE_HZ,PLATE_SCALE as scale,BASIS_SCALE,GRAVY_PHYSICS_REVISION,MOVEMENT_COMPONENTS,
  spawnPlateBody,compileMovement,restsOnSurface} from './plate-movement.js?v=void-20261202-1';
import {sceneEnvironment} from './scene-environment.js';
import {priorEnvironments} from './world-drive-history.js';
import {movementReference,sceneDigest} from './scene-dependencies.js';
import {TERRAIN_CELL_SIZE,TERRAIN_CELLS,TERRAIN_OVERVIEW} from './courtyard-catalog.js';
import {workshopVerticalSpan} from './workshop-contacts.js';
import {WORLD_PLACES} from './world-landmarks.js?v=void-20261202-1';
import {restaurantCounter,restaurantServicePoint} from './restaurant-sections.js';
import {readBotBody,writeBotBody} from './attract-bot-state.js';
import {steerBot,stepBot} from './native-bot-controller.js';

const environment=sceneEnvironment('backup-strats');
const abilityNames=['groundJump','airJump','groundDash','airDash'];
const natural=n=>Number.isSafeInteger(n)&&n>=0;
const bounded=n=>Number.isSafeInteger(n)&&Math.abs(n)<2**48;
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const terrainIds=new Set(TERRAIN_OVERVIEW.map(p=>p.id));
export const rehearsalId=id=>typeof id==='string'&&/^rehearsal-(?:[a-f0-9]{32}|[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})$/.test(id);
export const newRehearsalId=()=>'rehearsal-'+(crypto.randomUUID?.()??
  Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join(''));

// News arrivals move and resize community foundations during editing. Keep
// their authored identities, not a momentary sample of the city's motion.
// Hash the installed fixed contacts and city-relative workshop geometry.
// Native steering still collides with the current surfaces on every step.
export function rehearsalLayout(map,legacy=false){
  const space=map?.space;
  if(map?.id!==environment.mapId || !space?.plates)throw Error('Return to the local courtyard.');
  const places=map.worldLayout?.places??WORLD_PLACES;
  const cities=new Map(),counters=[];
  const landmarks=places.map(p=>{
    if(p.exampleId||p.driftTarget){
      cities.set(p.id,p);
      if(p.type==='city')counters.push([p.id,restaurantCounter(restaurantServicePoint(p))]);
    }
    return [p.id,p.type,p.exampleId,p.y,p.museumCut,cities.has(p.id)?null:[p.x,p.z]];
  });
  // The workshop dock moves by the signed news growth in city-tectonics.
  // Remove only that displacement, keeping the authored berth and contacts.
  const edgeShift=city=>!legacy&&city?.cityAttachments&&city.cityTectonics?.visits?
    city.cityAttachments.side*Math.floor(Math.sqrt(city.cityTectonics.visits*16)):0;
  const parts=map.worldLayout?.workshopParts?.map(({travel,...part})=>travel?
    {...part,x:part.x-travel.x-edgeShift(travel.city),z:part.z-travel.z,city:travel.city.id}:part);
  const authored=space.plates.filter(p=>!terrainIds.has(p.id)).map(p=>{
    const anchor=cities.get(p.cityId),city=cities.get(p.id);
    const x=(anchor?.x??0)+(p.workshop?edgeShift(anchor):0),z=anchor?.z??0;
    const bounds=city?null:[p.minX-x,p.maxX-x,p.minZ-z,p.maxZ-z];
    const corners=anchor&&p.corners?p.corners.map(([u,v])=>[u-x,v-z]):p.corners;
    return [p.id,p.cityId,bounds,p.floor,p.thickness,p.gradeX,p.gradeZ,corners,p.contact,p.nookTrack];
  });
  function blocker(s){
    const anchor=cities.get(s.cityId),x=(anchor?.x??0)+(s.workshop?edgeShift(anchor):0),z=anchor?.z??0;
    const counter=counters.find(([,c])=>s.x===c.x&&s.z===c.z&&s.halfWidth===c.halfWidth&&
      s.halfDepth===c.halfDepth&&s.top===c.top);
    const vertices=anchor&&s.vertices?s.vertices.map(([u,y,v])=>[u-x,y,v-z]):s.vertices;
    return [counter?.[0]??[s.x-x,s.z-z],s.cityId,s.top,s.bottom,s.halfWidth,s.halfDepth,s.shape,vertices];
  }
  return sceneDigest([map.revision,landmarks,parts??[],
    space.terrainRevision,space.floor,space.radius,space.minX,space.width,space.minZ,space.maxZ,
    space.gravityFluid,space.contact,authored,space.solids?.map(blocker),space.roundSolids?.map(blocker)]);
}

function matchesLayout(map,digest){
  if(rehearsalLayout(map)===digest)return true;
  // Earlier checkpoints used center-relative coordinates. Preserve an
  // exact match on the original grown dock without rewriting the save.
  return map.worldLayout?.workshopParts?.some(p=>p.travel?.city.cityTectonics?.visits)&&
    rehearsalLayout(map,true)===digest;
}

// Never load or evict live terrain on behalf of a rehearsal. The local player
// owns streaming. A missing native movement apron cannot count as a step.
function ready(map,body,plan){
  const owners=map.space.installedTerrainOwners;
  if(!owners)return true;
  const r=Math.max(960,Math.max(Math.abs(body.vx),Math.abs(body.vz))/scale+plan.blink+176);
  const x=body.x/scale,z=body.z/scale,cell=v=>Math.floor(v/TERRAIN_CELL_SIZE);
  for(let i=cell(x-r);i<=cell(x+r);i++)for(let j=cell(z-r);j<=cell(z+r);j++)
    for(const owner of TERRAIN_CELLS[i+','+j]??[])if(!owners.has(owner))return false;
  return true;
}

function componentPlan(source){
  const preset=typeof source==='string';
  if(preset&&!Object.hasOwn(MOVEMENT_COMPONENTS,source))throw Error('Unavailable rehearsal component.');
  const plan=compileMovement(preset?MOVEMENT_COMPONENTS[source]:source);
  if(!plan.stride&&!plan.gears)throw Error('Choose a movement component with ground steering.');
  return plan;
}
export function rehearsalComponent(source){
  const plan=componentPlan(source);
  const copy=JSON.parse(JSON.stringify(source));
  if(new Blob([JSON.stringify(copy)]).size>65536)throw Error('Rehearsal movement source exceeds 64 KiB.');
  return {source:copy,reference:movementReference(copy),compiled:sceneDigest(plan),physics:GRAVY_PHYSICS_REVISION};
}
function fixed(value){
  if(!Number.isFinite(value)||!bounded(value*scale))throw Error('Use exact native coordinates in plate units.');
  return value*scale;
}
function checkPoint(point,space){
  if(!bounded(point?.x)||!bounded(point.z))throw Error('Invalid rehearsal waypoint.');
  const {minX=0,width,minZ,maxZ,radius}=space;
  if(point.x<(minX+radius)*scale||point.x>(width-radius)*scale||
     point.z<(minZ+radius)*scale||point.z>(maxZ-radius)*scale)
    throw Error('Waypoint outside the courtyard.');
  return {x:point.x,z:point.z};
}
export function rehearsalPoint(map,x,z){
  return checkPoint({x:fixed(x),z:fixed(z)},map.space);
}
function checkSeed(seed,map){
  const {x,z}=checkPoint(seed,map.space);
  if(!bounded(seed.y)||![-1,1].includes(seed.facing)||
    ![seed.lookX,seed.lookZ].every(n=>Number.isSafeInteger(n)&&Math.abs(n)<=BASIS_SCALE)||
    (!seed.lookX&&!seed.lookZ))throw Error('Invalid start pose.');
  return {x,y:seed.y,z,lookX:seed.lookX,lookZ:seed.lookZ,facing:seed.facing};
}
function freshBody(map,seed){
  const body=Object.assign(spawnPlateBody(...map.spawn,map),seed);
  const r=map.space.radius,x=body.x/scale,y=body.y/scale,z=body.z/scale;
  const inside=y<=map.space.floor&&(map.space.solids??[]).some(s=>y>s.top&&Math.abs(x-s.x)<s.halfWidth+r&&Math.abs(z-s.z)<s.halfDepth+r);
  const overlaps=(map.space.roundSolids??[]).some(s=>{
    const span=workshopVerticalSpan(s,body.x,body.z,r*scale,scale);
    return span&&body.y>span.top&&body.y-2*r*scale<span.bottom;
  });
  if(inside||overlaps||!restsOnSurface(map,body))throw Error('Choose a clear start on a loaded courtyard surface.');
  body.grounded=true;
  return body;
}
export function rehearsalSeed(map,pose){
  const seed=checkSeed({x:fixed(pose.x),y:fixed(pose.y),z:fixed(pose.z),lookX:pose.lookX,lookZ:pose.lookZ,facing:pose.facing},map);
  freshBody(map,seed);
  return seed;
}
export function rehearsalDraft(state,source){
  const {map,actor,abilities}=state;
  const layout=rehearsalLayout(map);
  const seed=rehearsalSeed(map,actor);
  return {format:'max-rehearsal-actor',version:1,id:newRehearsalId(),name:'',revision:0,environment:{...environment},layout,
    component:source===null?null:rehearsalComponent(source),abilities:{...Object.fromEntries(abilityNames.map(k=>[k,abilities[k]===true])),
      extraJumps:abilities.extraJumps??0},seed,route:[]};
}

export class RehearsalLayoutUnavailable extends Error {}

export function readRehearsal(row,map){
  if(row?.format!=='max-rehearsal-actor'||row.version!==1||!rehearsalId(row.id)||
    typeof row.name!=='string'||!row.name.trim()||row.name.length>80||/[\x00-\x1f]/.test(row.name)||
    !natural(row.revision)||!row.revision)throw Error('Choose a valid rehearsal name and saved revision.');
  const supported=equal(row.environment,environment) ||
    (row.environment && priorEnvironments(environment).some(prior=>equal(row.environment,prior)));
  if(!supported || typeof row.layout!=='string'||!/^[a-f0-9]{64}$/.test(row.layout))
    throw Error('Rehearsal environment changed. Reopen the original courtyard.');
  if(!matchesLayout(map,row.layout))
    throw new RehearsalLayoutUnavailable('Rehearsal geometry changed. Reopen the original courtyard layout.');
  if(!row.component)throw Error('Choose a movement component before saving.');
  const component=rehearsalComponent(row.component.source);
  if(!equal(row.component,component))throw Error('Rehearsal movement source or physics revision changed.');
  const a=row.abilities;
  if(!a||!abilityNames.every(k=>typeof a[k]==='boolean')||!natural(a.extraJumps)||a.extraJumps>31)
    throw Error('Invalid rehearsal abilities.');
  const abilities={...Object.fromEntries(abilityNames.map(k=>[k,a[k]])),extraJumps:a.extraJumps};
  const seed=checkSeed(row.seed,map);
  if(!Array.isArray(row.route)||!row.route.length)throw Error('Add waypoints before saving the rehearsal.');
  if(row.route.length>65536||JSON.stringify(row.route).length>65536)throw Error('Rehearsal route exceeds 64 KiB.');
  const route=Array.from(row.route,p=>checkPoint(p,map.space));
  return {format:row.format,version:1,id:row.id,name:row.name.trim(),revision:row.revision,
    environment:{...row.environment},layout:row.layout,component,abilities,seed,route};
}

// A single body owns its simulation clock. Neither wall time, the main
// player's tick nor elapsed spectator time is an input to this controller.
export function rehearsalRun(definition,map,saved){
  const row=readRehearsal(definition,map),reference=sceneDigest(row);
  const plan=componentPlan(row.component.source),{abilities,route}=row;
  let body,waypoint=0,blocked=0,ticks=0,waiting=false,lastMap=map;
  if(saved!==undefined){
    if(saved?.id!==row.id||saved.reference!==reference||!natural(saved.ticks)||!natural(saved.waypoint)||
        saved.waypoint>=route.length||!natural(saved.blocked)||saved.blocked>saved.ticks||
        saved.proof!==sceneDigest([reference,saved.ticks,saved.waypoint,saved.blocked,saved.body]))
      throw Error('Rehearsal checkpoint changed. Restart from the saved seed.');
    body=readBotBody(saved.body,plan,map);
    // A zero-tick checkpoint rechecks its physical seed. Let the existing
    // layout retry do that when the player's terrain window returns.
    if(body&&!saved.ticks&&!ready(map,body,plan)&&!restsOnSurface(map,body))
      throw new RehearsalLayoutUnavailable('Waiting for rehearsal start terrain.');
    if(!body||saved.body.nookRide||saved.body.nookCatch||
        [body.lookX,body.lookZ].some(n=>Math.abs(n)>BASIS_SCALE)||
        (saved.ticks?body.logicTick!==saved.ticks:!equal(saved.body,writeBotBody(freshBody(map,row.seed)))))
      throw Error('Rehearsal body unavailable. Restart from the saved seed.');
    ({ticks,waypoint,blocked}=saved);
  }else body=freshBody(map,row.seed);

  function validate(live){
    if(!matchesLayout(live,row.layout))
      throw Error('Rehearsal geometry changed. Return to the saved layout.');
    lastMap=live;
  }
  function checkMap(live){
    if(live!==lastMap)validate(live);
  }
  function step(live){
    if(!waiting&&ticks%PLATE_HZ===0)validate(live);
    else checkMap(live);
    waiting=!ready(live,body,plan);
    if(waiting)return false;
    if(ticks>=Number.MAX_SAFE_INTEGER)throw Error('Rehearsal tick limit reached.');
    const x=body.x/scale,z=body.z/scale;
    let target=route[waypoint];
    if(body.grounded&&Math.hypot(target.x/scale-x,target.z/scale-z)<12){
      waypoint=(waypoint+1)%route.length;
      target=route[waypoint];
      blocked=0;
    }
    const input=steerBot(live,body,{x:target.x/scale,z:target.z/scale},blocked,plan,abilities);
    blocked=stepBot(body,input,plan,live,live.space.width*scale,abilities,ticks,blocked);
    ticks++;
    return true;
  }
  function checkpoint(){
    const copy=structuredClone(writeBotBody(body));
    return {id:row.id,reference,ticks,waypoint,blocked,body:copy,
      proof:sceneDigest([reference,ticks,waypoint,blocked,copy])};
  }
  function pose(){
    return {id:row.id,name:row.name,x:body.x/scale,y:body.y/scale,z:body.z/scale,
      vx:body.vx/scale,vy:body.vy/scale,vz:body.vz/scale,lookX:body.lookX,lookZ:body.lookZ,
      facing:body.facing,grounded:body.grounded,...(plan.color?{color:plan.color}:{})};
  }
  return {step,validate,checkMap,pose,checkpoint,id:row.id,reference,
    get ticks(){return ticks;},get waypoint(){return waypoint;},get blocked(){return blocked;},get waiting(){return waiting;}};
}
