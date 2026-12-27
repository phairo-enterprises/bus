import {PLATE_SCALE as unit,archivedWorldDrive as gravy,spawnPlateBody,stepPlateBody,
  GRAVY_PHYSICS_REVISION,forecastWorldDrive} from './plate-movement.js';
import {feet,registeredFooting} from './runner-forecast.js';
import {sceneEnvironment} from './scene-environment.js';
import {surveyedTerrain} from './recovered-terrain.js';
import {replayDigest} from './replay-digest.js';
import {controls,commandAt,variant,waitForScan,steeringTable} from './demo-steering.js';

// The retired routes describe the measured drive, not the live slope program.
import {measuredScene} from './world-drive-history.js';
// Retain the authored spacing of the marks, independent of the drive speed.
export const stride=11*unit/4;
export const sameFoot=(a,b)=>a.x===b.x&&a.y===b.y&&a.z===b.z&&a.grounded===b.grounded;
export function registration(map){
  return {scene:measuredScene(sceneEnvironment(map.id)),map:map.id,terrain:surveyedTerrain().digest,
    revision:map.surveyRevision,component:gravy.id,physics:GRAVY_PHYSICS_REVISION,
    script:replayDigest(JSON.stringify(gravy)),steering:replayDigest(JSON.stringify(steeringTable))};
}

export function startBody(map,point){
  const body=spawnPlateBody(point.x,point.y,{...map,space:{...map.space,spawnZ:point.z}});
  if(!body.grounded||registeredFooting(map.space,feet(body))!==point.support)
    throw Error('Missing Demo footing at '+point.id);
  return body;
}
export function exactStep(map,b,mask,tick,code){
  if(mask)throw Error('Unexpected live Demo input.');
  const outcome={},turn=code&&commandAt(code);
  stepPlateBody(b,turn?{stick:turn.stick}:{},gravy,map,map.space.width*unit,false,turn?.basis??null,tick-1,tick,outcome);
  return !!outcome.contact;
}

// The forecast shares the fixed gearbox. Only the measured sweep and ground
// response are looked up. No live collision or authority at this fidelity.
export function forecastStep(body,row,tick){
  const [,dx,dy,dz,vy,coyote,grounded,,,code]=row;
  const turn=code&&commandAt(code);
  forecastWorldDrive(body,gravy,turn?.basis,turn?.stick,tick-1,dx,dz);
  // The only measured lateral sweep in the network meets the west T edge.
  if(row[8])body.motion.remainderX=0;
  body.x+=dx;body.y+=dy;body.z+=dz;
  body.vx=dx;body.vy=vy;body.vz=dz;
  if(turn){
    const {rightX,rightZ}=turn.basis;
    body.lookX=rightZ||0;body.lookZ=-rightX||0;
    if(body.lookX)body.facing=Math.sign(body.lookX);
  }
  body.logicTick=tick;body.grounded=grounded;body.coyote=coyote;
  body.flatLaunch=Boolean(row[10]&1);body.voidTrail=null;body.freeDrift=false;
  body.inVoid=false;body.lipJump=Boolean(row[10]&2);body.airJumpsUsed=0;
}

export function measureLine(map,source,mask,count,drop=false,head=0,tail=0){
  if(!Number.isInteger(count)||count<1||count>240||![1,2,4,8].includes(mask))return;
  const b=structuredClone(source),steps=[];
  let plate=registeredFooting(map.space,feet(b));
  // The opening crosses the sloped T edge and absorbs seven partial steps.
  // Ease off 62 sixteenths earlier to stop on the original numbered mark.
  const codes=controls(mask,count,head,tail,drop?62:0);
  if(!plate||!codes)return;
  const clock=b.logicTick??0;
  const delay=waitForScan(clock,codes);
  for(let k=0;k<delay;k++)exactStep(map,b,0,(b.logicTick??0)+1);
  for(const code of codes){
    const x=b.x,y=b.y,z=b.z;
    const contact=exactStep(map,b,0,(b.logicTick??0)+1,code);
    if((!drop&&(contact||!b.grounded||b.lipJump))||b.inVoid)return;
    if(b.grounded)plate=registeredFooting(map.space,feet(b));
    if(!plate)return;
    const row=[0,b.x-x,b.y-y,b.z-z,b.vy,b.coyote,b.grounded,plate,contact,code];
    if(b.flatLaunch||b.lipJump)row.push(Number(b.flatLaunch)+2*Number(b.lipJump));
    steps.push(row);
  }
  const m=b.motion;
  if(b.grounded&&!b.vx&&!b.vz&&!m.speed&&!m.remainderX&&!m.remainderZ)
    return {steps,body:b,plate,mask,count};
}

// The real player footprint must remain on the original plates and finish
// at the same signed fixed point for every accepted alternate steering arc.
export function measureBends(map,source,line,requested){
  if(line.steps.some(row=>row[8]||!row[6]))return [];
  const owners=new Set([registeredFooting(map.space,feet(source)),...line.steps.map(r=>r[7])]),arcs=[];
  for(const head of [0,1,-1])for(const tail of [0,1,-1]){
    const id=variant(head,tail);
    if(!(head||tail)||requested!==undefined&&requested!==id)continue;
    const arc=measureLine(map,source,line.mask,line.count,false,head,tail);
    if(arc&&sameFoot(arc.body,line.body)&&arc.plate===line.plate&&arc.steps.every(r=>owners.has(r[7])))
      arcs[id]=arc.steps;
  }
  return arcs;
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
    for(let i=0;i<encoded.length;){
      const page=encoded[i]==='.'?alphabet.indexOf(encoded[++i]):0;
      if(page)i++;
      const index=page*4096+64*alphabet.indexOf(encoded[i++])+alphabet.indexOf(encoded[i++]);
      steps.push(data.moves[index]);
    }
    return steps;
  }
  for(const [from,to,mask,encoded,...arcs] of data.paths)
    graph.get(from).edges.push({from,to,mask,steps:decode(encoded),arcs:arcs.map(part=>part?decode(part):null)});
  return graph;
}
