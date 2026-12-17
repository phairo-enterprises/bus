import {steer} from './rat-race-steering.js';
import {feet} from './runner-forecast.js';

const distance=(p,q)=>Math.hypot(q.x-p.x,q.z-p.z);

// Only a goal and a short connection to it belong to the driver. Replan
// from the current body if a pickup disappears or movement misses a turn.
export function junglePilot(profile,taken){
  const {approach,ground,coins,checkpoints,exit,map}=profile;
  const r=map.space.radius,heading=new Map();
  function choose(driver,p,gate){
    if(!gate)return exit;
    const need=gate.requiredCoins-driver.bank;
    if(need<=0)return gate;
    let best=Infinity,choice;
    for(const c of coins){
      if(taken.has(c.index))continue;
      const others=heading.get(c)??0;
      // Prefer money that covers the shortfall, weighing the distance
      // still owed to this gate and rivals aiming at the same pickup.
      const cost=distance(p,c)+distance(c,gate)*.35+
        r*(Math.max(0,need-c.value)+others*14);
      if(cost<best){best=cost;choice=c;}
    }
    return choice??gate;
  }
  function release(driver){
    const q=driver.goal;
    if(q?.index!=null)heading.set(q,heading.get(q)-1);
    driver.goal=null;
    driver.path=null;
  }
  function target(driver,p){
    const gate=checkpoints[driver.gate];
    if(driver.gate!==driver.plannedGate||driver.bank!==driver.plannedBank||
      (driver.goal?.index!=null&&taken.has(driver.goal.index))){
      release(driver);
    }
    if(!driver.goal){
      const q=choose(driver,p,gate);
      driver.plannedGate=driver.gate;
      driver.plannedBank=driver.bank;
      driver.goal=q;
      if(q.index!=null)heading.set(q,(heading.get(q)??0)+1);
    }
    const q=driver.goal;
    if(driver.stuck>=6||!driver.path?.length)driver.path=ground.find(p,q);
    const path=driver.path;
    if(path.length&&path[0]!==q&&distance(p,path[0])<r*.8)path.shift();
    return path[0]??q;
  }
  function input(driver,tick){
    const p=feet(driver.body);
    if(driver.denied&&driver.bank<checkpoints[driver.gate].requiredCoins&&taken.size===coins.length)return {};
    let decision;
    if(!driver.landed){
      decision=approach(driver,p);
      if(!decision)driver.landed=true;
    }
    const aim=decision?.aim??target(driver,p);
    const control=steer(aim.x-p.x,aim.z-p.z);
    if(p.grounded&&tick>18&&(driver.stuck>=6||decision?.jump)){
      control.jump=true;
      driver.stuck=0;
    }
    return control;
  }
  return {input,release,choose};
}
