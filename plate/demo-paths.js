import {BASIS_SCALE,PLATE_SCALE as unit,MOVEMENT_COMPONENTS,compileMovement,spawnPlateBody,stepPlateBody,
  GRAVY_PHYSICS_REVISION} from './plate-movement.js';
import {digitalCommand,feet,registeredFooting} from './runner-forecast.js';
import {sceneEnvironment} from './scene-environment.js';
import {surveyedTerrain} from './recovered-terrain.js';
import {replayDigest} from './replay-digest.js';

const runner=compileMovement(MOVEMENT_COMPONENTS.runner);
export const stride=runner.stride*unit/16;
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export const sameFoot=(a,b)=>a.x===b.x&&a.y===b.y&&a.z===b.z&&a.grounded===b.grounded;
export function registration(map){
  return {scene:sceneEnvironment(map.id).revision,map:map.id,terrain:surveyedTerrain().digest,
    revision:map.surveyRevision,component:runner.id,physics:GRAVY_PHYSICS_REVISION,
    script:replayDigest(JSON.stringify(runner))};
}

export function startBody(map,point){
  const body=spawnPlateBody(point.x,point.y,{...map,space:{...map.space,spawnZ:point.z}});
  if(!body.grounded||registeredFooting(map.space,feet(body))!==point.support)
    throw Error('Missing Demo footing at '+point.id);
  return body;
}
export function exactStep(map,b,mask,tick){
  const outcome={};
  stepPlateBody(b,digitalCommand(mask),runner,map,map.space.width*unit,false,null,tick-1,tick,outcome);
  return !!outcome.contact;
}

// Sample a static walk with real inputs. Tap detours must be reversible:
// both directions have to stay on clear ground and reach the exact lattice
// endpoint. The only one-way airborne approach is the authored opening.
export function measureLine(map,source,mask,count,drop=false){
  const b={...source},steps=[];
  let plate=registeredFooting(map.space,feet(b));
  if(!plate||!Number.isInteger(count)||count<1||count>240||![1,2,4,8].includes(mask))return;
  for(let i=0;i<count;i++){
    const x=b.x,y=b.y,z=b.z,contact=exactStep(map,b,mask,(b.logicTick??0)+1);
    if(!drop&&(contact||!b.grounded)||b.inVoid||b.lipJump)return;
    if(b.grounded)plate=registeredFooting(map.space,feet(b));
    if(!plate)return;
    steps.push([mask,b.x-x,b.y-y,b.z-z,b.vy,b.coyote,b.grounded,plate,contact]);
  }
  if(b.grounded)return {steps,body:b,plate};
}

// The cached step is a proposal. Only the complete native replay can turn
// a traversal into an audited cycle. No writes to the live player clock.
export function forecastStep(body,row,tick){
  const [mask,dx,dy,dz,vy,coyote,grounded]=row;
  body.x+=dx;body.y+=dy;body.z+=dz;
  body.vx=dx;body.vy=vy;body.vz=dz;
  if(mask){
    body.lookX=Math.sign(dx)*BASIS_SCALE;body.lookZ=Math.sign(dz)*BASIS_SCALE;
    if(dx)body.facing=Math.sign(dx);
  }
  body.logicTick=tick;body.grounded=grounded;body.coyote=coyote;
  body.flatLaunch=false;body.voidTrail=null;body.freeDrift=false;
  body.inVoid=false;body.lipJump=false;body.airJumpsUsed=0;
}

export function straight(a,b){
  const x=(b.x-a.x)*unit/stride,z=(b.z-a.z)*unit/stride;
  if(x&&z||!Number.isInteger(x+z))return;
  return {mask:x<0?1:x>0?2:z<0?4:8,count:Math.abs(x+z)};
}

export function findPath(graph,from,to){
  if(!graph.has(from)||!graph.has(to))return null;
  const costs=new Map([[from,0]]),prior=new Map(),open=new Set([from]);
  while(open.size){
    let id;
    for(const key of open)if(!id||costs.get(key)<costs.get(id))id=key;
    if(id===to){
      const path=[];
      while(id!==from){
        const edge=prior.get(id);
        path.unshift(edge);id=edge.from;
      }
      return path;
    }
    open.delete(id);
    for(const edge of graph.get(id).edges){
      const cost=costs.get(id)+edge.steps.length;
      if(cost>=(costs.get(edge.to)??Infinity))continue;
      costs.set(edge.to,cost);prior.set(edge.to,edge);open.add(edge.to);
    }
  }
  return null;
}

export const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
export function decodeRoutes(map,data){
  if(!map.worldFoundation || JSON.stringify(registration(map))!==JSON.stringify(data.source))
    throw Error('Demo requires the registered route revision.');
  const graph=new Map(data.points.map(([id,x,y,z,support,label])=>[id,{id,x,y,z,support,label,edges:[]}]));
  for(const [from,to,encoded] of data.paths){
    const steps=[];
    for(let i=0;i<encoded.length;i+=2){
      const index=64*alphabet.indexOf(encoded[i])+alphabet.indexOf(encoded[i+1]);
      steps.push(data.moves[index]);
    }
    graph.get(from).edges.push({from,to,steps});
  }
  return graph;
}
