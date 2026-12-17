// Drivers choose inputs. The cabinet's one live heat is the sole writer of
// motion, pickups, fees, gate receipts and places for everyone on the field.
import {raceDriver} from '../rat-race-steering.js';
import {feet} from '../runner-forecast.js';
import {levelOneFormation,levelOneId} from './level-one-stage.js';
import {levelOneLines} from './level-one-lines.js';
import {surveyWindow} from './survey-window.js';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

// Search the links on the mounted course. Keep the actual contact IDs
// so a driver can rejoin midway along a grade, including below a bridge.
function network(map,rules){
  const {sites,routes}=map.ratWorld.courses[0],points=map.ratWorld.ctx.sites;
  const out=new Map(),back=new Map(),on=new Map(),coins=new Map();
  const hub=sites[levelOneLines.bank[0]];
  const add=(table,k,v)=>{
    if(!table.has(k))table.set(k,new Set());
    table.get(k).add(v);
  };
  const connect=(a,b,edge)=>{
    if(!out.has(a))out.set(a,new Map());
    out.get(a).set(b,edge);
    add(back,b,a);
    add(on,a.support,a);add(on,b.support,b);
    if(edge.via&&edge.mode==='walk'){add(on,edge.via,a);add(on,edge.via,b);}
  };
  for(const route of routes){
    if(route.role==='survey')continue;
    for(const edge of route.transitions){
      const a=points.get(edge.from),b=points.get(edge.to);
      connect(a,b,edge);
      if(edge.mode!=='drop'&&route.role!=='recovery')connect(b,a,edge);
    }
  }
  // The three race entrances share one open floor. No jump or ramp
  // between unrelated surfaces can be inferred from proximity.
  for(const line of [levelOneLines.fern,levelOneLines.inside]){
    const p=sites[line[1]];
    if(hub.support===p.support){
      connect(hub,p,{mode:'shared'});connect(p,hub,{mode:'shared'});
    }
  }
  for(const coin of rules.coins)coins.set(points.get(coin.id),coin);
  const resolve=g=>Object.values(sites).find(p=>p.x===g.x&&p.z===g.z&&p.y===g.y&&back.has(p));
  const goals=[...rules.checkpoints,rules.exit].map(resolve);

  // Distances to fixed goals are shared. The start, wallet and pickup
  // competition come from the current heat at every decision.
  function search(starts,p,reverse=false){
    const open=new Set(starts),cost=new Map(),via=new Map();
    for(const s of starts)cost.set(s,distance(p,s));
    while(open.size){
      let a;
      for(const v of open)if(!a||cost.get(v)<cost.get(a))a=v;
      open.delete(a);
      const links=reverse?back.get(a):out.get(a)?.keys();
      for(const b of links??[]){
        const d=cost.get(a)+distance(a,b);
        if(d>=(cost.get(b)??Infinity))continue;
        cost.set(b,d);via.set(b,a);open.add(b);
      }
    }
    return via;
  }
  const home=goals.map(g=>search([g],g,true));
  for(const [support,starts] of on){
    for(const p of starts)if(!home[0].has(p)&&p!==goals[0])starts.delete(p);
    if(!starts.size)on.delete(support);
  }

  function choose(q,starts,arrivals,taken){
    const {r,previous:p}=q,goal=goals[r.gate];
    const need=(rules.checkpoints[r.gate]?.requiredCoins??0)-r.bank;
    const from=search(starts,p),toward=home[r.gate];
    let best=null;
    function consider(v){
      const path=[v];
      while(from.has(path[0]))path.unshift(from.get(path[0]));
      if(!starts.has(path[0]))return;
      while(toward.has(path.at(-1)))path.push(toward.get(path.at(-1)));
      if(path.at(-1)!==goal)return;
      let d=0,value=0,a=p;
      const seen=new Set();
      for(const b of path){
        d+=distance(a,b);a=b;
        const coin=coins.get(b);
        if(!coin||seen.has(b)||taken.has(coin.id)||d>=(arrivals.get(b)??Infinity))continue;
        seen.add(b);value+=coin.value;
      }
      // Prefer a line that pays the gate without stripping the field of
      // high-value pickups. These estimates never reserve or award coins.
      const shortage=Math.max(0,need-value);
      const cost=d+(need>0?Math.max(0,value-need)*map.space.radius:0);
      if(!best||shortage<best.shortage||shortage===best.shortage&&cost<best.cost)
        best={path,cost,shortage};
    }
    consider(goal);
    if(need>0)for(const [v,c] of coins)if(!taken.has(c.id))consider(v);
    return best?.path??[];
  }
  return {hub,on,out,goals,coins,choose};
}

export function liveField(heat,driver,size,control){
  const {map,rules}=heat;
  if(rules.id!==levelOneId || map.sharedJungle.lineup.formation!==levelOneFormation ||
     ![1,5,100].includes(size) || heat.players.get(driver.owner)!==driver)throw Error('Incompatible opening field.');
  const racers=size===1?[]:size===5?[26,51,75,100,1].filter(n=>n!==driver.number).slice(0,4):
    rules.seats.map(s=>s.number).filter(n=>n!==driver.number);
  const roster=racers.map(number=>{
    const r=heat.enroll({owner:'Seat '+number,number,carry:driver.carry});
    if(!r)throw Error('Practice seat unavailable.');
    return r;
  });
  const navigation=raceDriver(map,surveyWindow(map)),net=network(map,rules);
  const steering=[driver,...roster].map(r=>({r,body:r.body,path:navigation.route(r.seat),
    stage:0,air:-5000,last:-5000,stuck:0,previous:null,line:[]}));

  function arrivals(q){
    const first=new Map();
    for(const other of steering){
      if(q===other||other.manual||other.r.phase!=='running')continue;
      let p=feet(other.body),d=0;
      for(const b of other.line){
        d+=distance(p,b);p=b;
        if(d<(first.get(b)??Infinity))first.set(b,d);
      }
    }
    return first;
  }

  function leg(q,from,to){
    const {x,z}=to,gate=net.goals.indexOf(to),targets=[];
    const reverse=q.previous.z>=z;
    const jump=net.out.get(from)?.get(to)?.mode==='jump';
    if(gate>=0&&q.line[1]){
      // This window is on the way to another point. Cross it once in
      // the outgoing direction, even on a return for a missed pickup.
      const dir=q.line[1].z<z?-1:1;
      const lane=rules.checkpoints[gate]?.reverse?22*dir:0;
      if((z-q.previous.z)*dir>124)targets.push([x+lane,z-dir*124]);
      targets.push([x+lane,z+dir*76]);
    }else if(gate===rules.checkpoints.length){
      // Cross from behind the line even after climbing up from below.
      if(reverse)targets.push([x,z-124]);
      targets.push([x,z],[x,z+88]);
    }else if(gate>=0&&rules.checkpoints[gate].reverse){
      // Keep returning racers on their side until clear of the wicket.
      if(reverse)targets.push([x-22,z+120],[x-22,z-85],[x-12,z-140],[x+22,z-118]);
      else targets.push([x+22,z-174]);
      targets.push([x+22,z+36]);
    }else if(gate>=0){
      if(reverse)targets.push([x,z-124]);
      targets.push([x,z],[x,z+76]);
    }else if(to===map.ratWorld.courses[0].sites.south){
      targets.push([x+(q.line[1]===net.goals[1]?-20:20),z]);
    }else targets.push([x,z]);
    q.path={from,to,targets,jump,first:0,board:0};
    q.stage=0;q.newLeg=true;
  }

  function plan(q,starts,from){
    const {r}=q;
    const line=net.choose(q,starts,arrivals(q),heat.taken);
    if(!line.length)return false;
    const [a,b]=line;
    if(b&&a===from)line.shift();
    else if(b&&a.support===r.support){
      // A takeover may carry the ball past the middle of a pad. Continue
      // onto its outgoing edge without turning back to the old center.
      const {x,z}=q.previous,passed=(x-a.x)*(b.x-a.x)+(z-a.z)*(b.z-a.z);
      const gate=net.goals.indexOf(a);
      const onward=gate>=0?gate<r.gate&&(z-a.z)*(b.z-a.z)>=0:
        passed>=0&&(!net.coins.has(a)||heat.taken.has(a.id));
      if(onward){
        line.shift();from=a;
      }
    }
    q.line=line;
    q.pickup=r.bank<rules.checkpoints[r.gate]?.requiredCoins?
      line.find(p=>net.coins.has(p)&&!heat.taken.has(p.id)):null;
    leg(q,from,q.line[0]);
    return true;
  }

  // Rejoin the measured opening on the nearest segment, preserving
  // the original takeoff cues if the driver is still on the boards.
  function opening(q){
    const path=q.path.targets;
    let a=q.r.seat,best=Infinity;
    for(const [i,[x,z]] of path.entries()){
      const dx=x-a.x,dz=z-a.z,u=q.previous.x-a.x,v=q.previous.z-a.z;
      const t=Math.max(0,Math.min(1,(u*dx+v*dz)/(dx*dx+dz*dz||1)));
      const d=Math.hypot(u-t*dx,v-t*dz);
      if(d<best){best=d;q.stage=i;}
      a={x,z};
    }
  }

  function direct(q){
    const {r,path,previous:p}=q;
    if(p.grounded){
      const here=net.on.get(r.support);
      const slipped=path.to&&here&&!here.has(path.from)&&!here.has(path.to)&&
        net.out.get(path.from)?.get(path.to)?.mode!=='measured';
      const lost=q.pickup&&heat.taken.has(q.pickup.id)&&heat.taken.get(q.pickup.id)!==r.owner;
      if(q.manual||slipped||lost&&here){
        q.manual=false;q.resume=true;q.pickup=null;
        if(here&&plan(q,here,null))return true;
        if(!path.to)opening(q);
      }
    }
    if(q.stage<path.targets.length)return true;
    if(!path.to){
      q.line=[net.hub];leg(q,null,net.hub);
      return true;
    }
    // A crossing can be refused. Never spin on it or grant a receipt
    // from an estimated balance. Reconsider only real, available pickups.
    const at=path.to;
    if(at===net.goals[r.gate]&&q.line.length===1){
      if(q.waiting===r.bank)return false;
      q.waiting=r.bank;
    }else q.waiting=null;
    if(!plan(q,new Set([at]),at))return false;
    if(q.line.length===1&&q.line[0]===at&&r.bank<rules.checkpoints[r.gate]?.requiredCoins){
      q.stage=q.path.targets.length;return false;
    }
    return true;
  }

  function fill(inputs,ticks,bases){
    for(const q of steering){
      const {r}=q;
      if(r.phase!=='running'){inputs.delete(r.owner);continue;}
      if(r===driver&&!control)continue;
      const controlled=r===driver;
      const act=controlled?control.read(inputs.get(r.owner)):null;
      if(act?.manual){
        q.manual=true;q.previous=q.choice=q.waiting=null;q.stuck=0;
        inputs.set(r.owner,act.input);continue;
      }
      if(q.previous)navigation.observe(q,q.previous);
      q.previous=feet(r.body);
      const basis=bases?.get(r.owner);
      if(q.manual&&!q.previous.grounded){
        // The last support is the takeoff point. Keep the current heading
        // until the landing identifies the new route.
        inputs.set(r.owner,navigation.aim(r.body.vx,r.body.vz,basis));continue;
      }
      if(!direct(q)){
        if(controlled&&r.gate<rules.checkpoints.length)control.recover(r.gate);
        inputs.set(r.owner,act?.input??{});continue;
      }
      const input=navigation.intent(q,q.path,ticks+1,basis);
      if(act?.input)Object.assign(input,act.input);
      inputs.set(r.owner,input);
    }
  }
  return {roster,fill};
}
