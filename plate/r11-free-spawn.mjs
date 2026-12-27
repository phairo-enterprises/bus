import {createCourtyardMap} from './plate-runtime.js';
import {sharedJungleWorld} from './shared-jungle-world.js';
import {survey} from './recovered-blocks.js';
import {feet,registeredFooting} from './runner-forecast.js';
import {PLATE_SCALE,MOVEMENT_COMPONENTS,compileMovement,spawnPlateBody} from './plate-movement.js';

const plan=compileMovement(MOVEMENT_COMPONENTS.gravy);

// Owner-internal, fresh branch only. The existing transaction authenticates
// the sender, excludes redelivery and issues both values in its own database.
// This binds a new origin, never the running browser body at join time.
export function freshR11Origin(serial,seatId,priorProfile){
  if(arguments.length!==3 || priorProfile!==null ||
     typeof serial!=='bigint' || serial<=0n || serial>0xffffffffffffffffn ||
     seatId!==serial.toString(16).padStart(16,'0'))
    throw TypeError('Fresh admission and matching seat required.');
  return Object.freeze({seatId,...initialState(sharedJungleWorld(createCourtyardMap(null,true)))});
}

// A local observation has no admission or profile authority. Check the
// actual pre-step body on its installed map before copying any values.
export function localR11Origin(actor,component,map,limit){
  const initial=initialState(map);
  if(limit!==initial.limit || JSON.stringify(component)!==JSON.stringify(plan) ||
     Object.keys(actor).length!==Object.keys(initial.body).length ||
     !Object.keys(initial.body).every(key=>Object.hasOwn(actor,key) && Object.is(actor[key],initial.body[key])))
    throw TypeError('Expected the original native Free Spawn.');
  return Object.freeze({...initial,body:Object.freeze({...actor})});
}

function initialState(map){
  const {space,sharedJungle}=map;
  if(map.id!=='backup-strats' || map.worldFoundation!==true ||
     map.surveyRevision!==11 || survey.revision!==11 || space.terrainRevision!==survey.sha256 ||
     sharedJungle?.raceRecordId!=='rat-001/super-s9-r11-1' || sharedJungle.lineup!==survey.lineup)
    throw TypeError('Registered R11 World required.');
  const body=spawnPlateBody(...map.spawn,map);
  const support=registeredFooting(space,feet(body));
  if(!body.grounded || support!==survey.anchors.stem[0])
    throw TypeError('Registered spawn support required.');
  const limit=Math.max(1,...map.platforms.map(([x,,w])=>x+w),map.exit?.[0]??0)*PLATE_SCALE;
  return Object.freeze({world:map.id,surveyRevision:map.surveyRevision,
    terrainRevision:space.terrainRevision,support,plan,limit,tick:0,frame:0,body:Object.freeze(body)});
}
