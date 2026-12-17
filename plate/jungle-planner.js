import {PLATE_SCALE as S,BASIS_SCALE as K,compileMovement,MOVEMENT_COMPONENTS,stepPlateBody} from './plate-movement.js';
import {feet} from './runner-forecast.js';
import {junglePilot} from './jungle-pilot.js';
import {occupiesStartingBlock} from './jungle-lineup.js';

const plan=compileMovement(MOVEMENT_COMPONENTS.gravy);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const stride=6; // Two ordinary three-scan blends before comparing lines again.

// find() can return just the first crossing. A tag needs a connection
// all the way to the marker, including every intervening deck.
function connect(ground,p,q){
  const points=[],seen=new Set();
  while(distance(p,q)){
    const leg=ground.find(p,q);
    if(!leg.length)return null;
    const end=leg.at(-1),key=end.x+' '+end.z;
    if(seen.has(key))return null;
    seen.add(key);
    points.push(...leg);
    p=end;
  }
  if(!points.length)points.push(q);
  return points;
}

export function junglePlanner(profile){
  const {map,ground,approach,coins,checkpoints,exit,seats}=profile;
  const r=map.space.radius;
  const markers=checkpoints.map((point,i)=>({point,name:'Gate '+(i+1)}));
  markers.push({point:exit,name:'Finish'});
  const unavailable=new Set(),pilot=junglePilot(profile,unavailable);

  function approachTo(p,seat){
    if(!seat&&p.z>=ground.basin.minZ&&(!p.grounded||p.y===ground.basin.floor))return [];
    const start=approach.route(p,seat);
    return start.length?start:null;
  }
  function targets(p){
    const start=approachTo(p);
    if(!start)return [];
    const from=start.at(-1)??p;
    return markers.filter(({point})=>connect(ground,from,point));
  }

  function route(p,ticket,race,tag){
    const seat=ticket.phase==='reserved'?seats[ticket.number-1]:null;
    const start=approachTo(p,seat);
    if(!start)return null;
    let name,target,rest=[];
    if(seat){
      name='Block '+seat.number;
      target=seat;
    }else{
      const from=start.at(-1)??p;
      if(tag){
        ({point:target,name}=tag);
        rest=connect(ground,from,target);
      }else{
        if(!race)return null;
        const gate=checkpoints[race.gateIndex];
        const remaining=new Set(race.pickups);
        unavailable.clear();
        for(const c of coins)if(!remaining.has(map.sharedJungle.coins[c.index]))unavailable.add(c.index);
        // The same balance and pickup choice as the field. Reject an
        // unreachable aim locally without reserving or taking the pickup.
        do{
          target=pilot.choose({bank:race.coins},from,gate);
          rest=connect(ground,from,target);
          if(rest||target.index==null)break;
          unavailable.add(target.index);
        }while(true);
        name=target.index!=null?target.value+' Globs':markers[race.gateIndex].name;
      }
      if(!rest)return null;
    }
    const points=start.concat(rest);
    // The upper graph already supplies the field's look-ahead distance.
    // Never skip a lower corner until the next segment is unobstructed.
    let i=0,jump=false;
    while(i+1<start.length&&i<4&&distance(p,points[i])<6*r){
      jump ||= !!points[i].jump;
      i++;
    }
    if(!start.length){
      while(i+1<points.length&&distance(p,points[i])<r&&ground.clear(p,points[i+1]))i++;
    }
    const aim=points[i];
    return {name,seat,target,aim,jump,points:points.slice(i)};
  }
  return {route,targets};
}

// Invert the same view axes used by stickHeading. Feed the unquantized
// pair to setAnalog. Predict with its exact fixed-point representation.
function axes(dx,dz,strength,basis){
  const {rightX=K,rightZ=0,invertedPitch}=basis;
  const side=dx*rightX+dz*rightZ,depth=(dz*rightX-dx*rightZ)*(invertedPitch?-1:1);
  const factor=strength/(Math.hypot(side,depth)||1);
  const x=side*factor,y=depth*factor,length=Math.hypot(x,y);
  const power=Math.round(Math.min(1,length)*K);
  const stick=power?{x:Math.round(x*K/length),z:Math.round(y*K/length),strength:power}:null;
  return {x,y,stick};
}

// Only speculative copies take these steps. A result contains controls
// and expected contacts for a short prefix, never a replacement body.
export function chooseLine(body,state,basis,route,recover){
  const {map,abilities,tick}=state,{aim,seat}=route,p=feet(body);
  const dx=aim.x-p.x,dz=aim.z-p.z,r=map.space.radius;
  const liningUp=seat&&aim===seat;
  const waiting=liningUp&&occupiesStartingBlock(map.space,seat,p);
  const canJump=body.grounded&&abilities.groundJump&&!waiting;
  const obstacle=route.jump||aim.y<p.y-2*r;
  const frame=body.logicTick??tick-1;
  const horizon=canJump&&(obstacle||recover)?Math.ceil(2*plan.leap/plan.gravity)+stride:3*stride;
  let best;
  function compare(x,z,strength=1,launch=-1){
    const a=structuredClone(body),control=axes(x,z,strength,basis);
    const inputs=[];
    let closest=Infinity;
    for(let i=0;i<horizon;i++){
      const jump=i===launch;
      stepPlateBody(a,{stick:control.stick,jump,jumpHeld:jump},plan,map,map.space.width*S,
        abilities,basis,frame+i,tick+i);
      if(i<stride)inputs.push({x:control.x,y:control.y,jump,
        expected:[a.x,a.y,a.z,a.vx,a.vy,a.vz,a.grounded]});
      closest=Math.min(closest,Math.hypot(a.x/S-aim.x,a.z/S-aim.z));
    }
    const q=feet(a),gap=distance(q,aim);
    // A running line can pass an aim. A reservation has to stay on it.
    let cost=liningUp?gap+Math.hypot(a.vx,a.vz)/S*stride:(gap+closest)/2;
    if(liningUp&&occupiesStartingBlock(map.space,seat,q))cost-=r*2;
    if(q.y>aim.y+2*r)cost+=q.y-aim.y;
    if(obstacle&&q.grounded&&q.y>aim.y)cost+=q.y-aim.y;
    if(recover&&distance(p,q)<r)cost+=r-distance(p,q);
    if(!best||cost<best.cost)best={cost,inputs};
  }
  compare(dx,dz);
  if(liningUp){
    compare(0,0,0);
    compare(dx,dz,Math.min(1,Math.hypot(dx,dz)/(2*r)));
  }
  if(!waiting){
    compare(dx-dz/2,dz+dx/2);
    compare(dx+dz/2,dz-dx/2);
    if(canJump&&(obstacle||recover)){
      compare(dx,dz,1,0);
      compare(dx,dz,1,stride/2);
    }
    if(recover){
      compare(-dz,dx);
      compare(dz,-dx);
      compare(-dx,-dz);
    }
  }
  return best.inputs;
}
