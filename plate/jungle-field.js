import {PLATE_SCALE as unit,spawnPlateBody,compileMovement,MOVEMENT_COMPONENTS} from './plate-movement.js';
import {standingOn} from './survey-support.js';
import {steerBot,stepBot} from './native-bot-controller.js';

const plan=compileMovement(MOVEMENT_COMPONENTS.runner);
const paths=[
  [[-33,-99],[-88,-99],[-88,-55],[-33,-55]],
  [[33,-88],[66,-88],[66,-55],[33,-55]]
];

function bodyAt(map,{x,y,z}){
  return spawnPlateBody(x,y,{...map,space:{...map.space,spawnZ:z}});
}
function ball(id,p){
  return {id,kind:'strawman',strawman:true,x:p.x,y:p.y,z:p.z};
}
function observed(id,b){
  return ball(id,{x:b.x/unit,y:b.y/unit,z:b.z/unit});
}

// These are synthetic runners on the occupied T, separate from the numbered
// competitors. A lap changes the steering target, never the pose or the clock.
export function stageRunners(map){
  if(map.entryPlate?.id!=='s9-tee-01-005')return [];
  const pivot=spawnPlateBody(...map.spawn,map);
  const runners=[];
  for(const [i,path] of paths.entries()){
    const points=path.map(([dx,dz])=>{
      const x=pivot.x/unit+dx,z=pivot.z/unit+dz;
      const contact=standingOn(map.space,x,z,map.entryPlate.id);
      return contact && {x,y:contact[1],z};
    });
    if(!points.every(Boolean))continue;
    const body=bodyAt(map,points[0]);
    let next=1,blocked=0,tick=0;
    runners.push({
      view:()=>observed('stage-runner-'+(i+1),body),
      step(hub){
        const goal=points[next];
        const input=steerBot(hub,body,goal,blocked,plan,false);
        blocked=stepBot(body,input,plan,hub,hub.space.width*unit,false,tick++,blocked);
        if(body.x===goal.x*unit && body.z===goal.z*unit && body.y===goal.y*unit)
          next=(next+1)%points.length;
      }
    });
  }
  return runners;
}
