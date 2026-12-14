import {BASIS_SCALE,PLATE_SCALE as unit,MOVEMENT_COMPONENTS,compileMovement,spawnPlateBody,stepPlateBody,
  GRAVY_PHYSICS_REVISION} from './plate-movement.js';
import {digitalCommand,feet,registeredFooting} from './runner-forecast.js';
import {sceneEnvironment} from './scene-environment.js';
import {surveyedTerrain} from './recovered-terrain.js';
import {replayDigest} from './replay-digest.js';
import {bendCodes,commandAt,span,steeringTable} from './demo-steering.js';

const runner=compileMovement(MOVEMENT_COMPONENTS.runner);
export const stride=runner.stride*unit/16;
export const sameFoot=(a,b)=>a.x===b.x&&a.y===b.y&&a.z===b.z&&a.grounded===b.grounded;
export function registration(map){
  return {scene:sceneEnvironment(map.id).revision,map:map.id,terrain:surveyedTerrain().digest,
    revision:map.surveyRevision,component:runner.id,physics:GRAVY_PHYSICS_REVISION,
    script:replayDigest(JSON.stringify(runner)),steering:replayDigest(JSON.stringify(steeringTable))};
}

export function startBody(map,point){
  const body=spawnPlateBody(point.x,point.y,{...map,space:{...map.space,spawnZ:point.z}});
  if(!body.grounded||registeredFooting(map.space,feet(body))!==point.support)
    throw Error('Missing Demo footing at '+point.id);
  return body;
}
export function exactStep(map,b,mask,tick,code){
  const outcome={},input=digitalCommand(mask),turn=code&&commandAt(code);
  if(code>0)input.stick=turn.stick;
  stepPlateBody(b,input,runner,map,map.space.width*unit,false,turn?.basis??null,tick-1,tick,outcome);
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
  if(row[9]){
    const {rightX,rightZ}=commandAt(row[9]).basis;
    body.lookX=rightZ||0;body.lookZ=-rightX||0;
    if(body.lookX)body.facing=Math.sign(body.lookX);
  }else if(mask){
    body.lookX=Math.sign(dx)*BASIS_SCALE;body.lookZ=Math.sign(dz)*BASIS_SCALE;
    if(dx)body.facing=Math.sign(dx);
  }
  body.logicTick=tick;body.grounded=grounded;body.coyote=coyote;
  body.flatLaunch=false;body.voidTrail=null;body.freeDrift=false;
  body.inVoid=false;body.lipJump=false;body.airJumpsUsed=0;
}

// Bake both approaches to a junction from the same registered body.
// A curved command is usable only when the whole half-turn is supported
// and arrives at the exact original foot with no new impact.
export function measureBends(map,source,steps){
  if(steps.length<span || steps.some(row=>row[8]||!row[6]))return [];
  const mask=steps[0][0],start=registeredFooting(map.space,feet(source));
  if(!start)return [];
  const bends=[];
  for(const leaving of [true,false]){
    const n=leaving?0:steps.length-span;
    const seed={...source};
    for(let i=0;i<n;i++)forecastStep(seed,steps[i],(seed.logicTick??0)+1);
    const end={...seed};
    for(let i=n;i<n+span;i++)forecastStep(end,steps[i],(end.logicTick??0)+1);
    const owners=new Set([n?steps[n-1][7]:start,...steps.slice(n,n+span).map(r=>r[7])]);
    for(const side of [-1,1]){
      const b={...seed},path=[];
      for(const code of bendCodes(mask,side,leaving)){
        const {x,y,z}=b,tick=(b.logicTick??0)+1;
        if(exactStep(map,b,0,tick,code)||!b.grounded||b.inVoid||b.lipJump)break;
        const plate=registeredFooting(map.space,feet(b));
        if(!owners.has(plate))break;
        path.push([0,b.x-x,b.y-y,b.z-z,b.vy,b.coyote,true,plate,false,code]);
      }
      bends.push(sameFoot(b,end)&&path.length&&path.at(-1)[7]===steps[n+span-1][7]?path:null);
    }
  }
  return bends;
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
  function decode(encoded){
    const steps=[];
    for(let i=0;i<encoded.length;i+=2){
      const index=64*alphabet.indexOf(encoded[i])+alphabet.indexOf(encoded[i+1]);
      steps.push(data.moves[index]);
    }
    return steps;
  }
  for(const [from,to,encoded,...bends] of data.paths)
    graph.get(from).edges.push({from,to,steps:decode(encoded),bends:bends.map(part=>part?decode(part):null)});
  return graph;
}
