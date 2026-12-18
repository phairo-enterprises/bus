// Deterministic native controls. All positions, inventory, gates and placements
// come from the entered heat. The controller issues no body or score writes.
import {pathToFileURL} from 'node:url';
import {createCourtyardMap} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {levelOneMap} from '../plate/rat-course/level-one.js';
import {galleryTurns,stageShortcut,levelOneLines as lines} from '../plate/rat-course/level-one-lines.js';
import {connectedGround} from '../plate/rat-course/atlas/ground.js';
import {createHeat} from '../plate/rat-course/challenges/race.js';
import {traffic} from '../plate/rat-course/challenges/traffic.js';
import {raceDriver,steer} from '../plate/rat-race-steering.js';
import {raceWindow} from '../plate/rat-race-window.js';
import {feet} from '../plate/runner-forecast.js';
import {PLATE_HZ as Hz,GRAVY_PHYSICS_REVISION} from '../plate/plate-movement.js';
import {controlsAt} from '../plate/rat-course/field.js';
import {routes} from '../tests/jungle-practice-inputs.mjs';

export function courseWorld(){
 return connectedGround(levelOneMap(sharedJungleWorld(createCourtyardMap(null,true))));
}
const reverse=[...lines.return,[-3629,17038]];
const exit=[-12086,33680];
const variants={
 ordinary:[...lines.bank,...lines.canopy,...lines.final,exit],
 outside:[...lines.fern,...lines.canopy,...lines.outer,exit],
 inner:[...lines.inside,...lines.canopy,...lines.final,exit],
 reverse:[...lines.bank,...lines.cut,...reverse,...lines.final,exit],
 bypass:[...lines.bank,...lines.cut,...lines.bypass,exit],
 debt:[...lines.fern.slice(0,-2),...lines.debt,...lines.cut.slice(1),...reverse,...lines.final,exit],
 miss:[...lines.bank,...lines.cut.slice(0,4),[-5400,11700],...lines.catch,...lines.cut.slice(3),...reverse,...lines.final,exit],
};
// The trial has its own coin fans and the long chicane. Follow the live
// landings, including the same opening used by the named five-rider heat.
function trialLine(map,variant){
 const course=map.ratWorld.courses[0],sites=course.sites;
 const side=(name,dx,dz=0)=>[sites[name].x+dx,sites[name].z+dz];
 const road=course.routes.find(p=>p.id==='rat-001/long-way');
 switch(variant){
  case 'trial-forward':
   return [...lines.bank,...road.sites.slice(1).map(id=>id.slice(8)),...lines.final,exit];
  case 'trial-reverse':
   return variants.reverse;
  case 'trial-bypass':
   // Collect the west group on the stone before cutting across to the
   // sprint. Approach the next group from below its two side pickups.
   return [...lines.bank,...lines.cut,...lines.bypass.slice(0,3),side('stone-under',-65),
    side('high-sprint',62,-56),...lines.bypass.slice(3),exit];
  case 'trial-poor':
   // Four early groups. Denial at one, collect the high fin and recross.
   return [...lines.inside,'high-fin','flare','first-gold','doorstep'];
  case 'trial-thin':
   // Miss the two rails and both bends. The second window requires a
   // return to the wicket before the climb to three can count.
   return [...lines.bank,...lines.cut.slice(0,5),side('outer-rail',54),side('overlook',54),
    side('cut-return',54),side('opposite',0,-54),'south','second-gold','wicket',
    side('wicket',65),side('wicket',-65),side('deep-hook',-65),'wicket','second-gold',...lines.final,exit];
 }
}
function* plank(name){
 for(const row of routes[name])for(let i=0;i<row[0];i++)yield controlsAt(row,i);
}
function approach(map,seat,choice){
 const controller=raceDriver(map,raceWindow(map));
 const original=controller.route(seat).targets;
 const start=original.findIndex(t=>t[1]===-4640),end=original.findIndex(t=>t[1]===-2878);
 if(start<0||end<=start)throw Error('Missing board approach');
 const chain=seat.number<=12?original.slice(0,start):[...galleryTurns(map.sharedJungle.lineup,seat.number),[267,-4734]];
 const turns=choice?stageShortcut(map.sharedJungle.lineup,seat.number,choice):
  chain.map(([x,z])=>({x,z,near:seat.number<=12?18:15}));
 return [...turns,
  ...original.slice(start,end+1).map(([x,z])=>({x,z,near:z===-3925?6:18,board:true}))];
}
export function aims(map,seat,variant='ordinary',choice){
 const sites=map.ratWorld.courses[0].sites;
 const line=variants[variant]??trialLine(map,variant);
 if(!line)throw Error('Unknown line '+variant);
 return [...approach(map,seat,choice),...line.map(t=>typeof t==='string'?sites[t]:{x:t[0],z:t[1]})];
}
export function* trialInputs(map,r,key='reverse'){
 const variant=key==='no-return-51'?'bypass':key;
 const moves=steerLine(map,r,variant.startsWith('plank-')?variant:'trial-'+variant,[]);
 const runout=variant==='reverse'&&map.ratWorld.courses[0].sites['last-run'];
 while(r.phase==='running'){
  // The road to the tree starts with the momentum left at the line.
  // Release on the runout, then use the recorded final dash from rest.
  if(runout&&r.gate===3&&feet(r.body).z>=runout.z-18.5){
   for(let j=0;j<20;j++)yield {};
   const finish=routes.reverse.at(-1);
   for(let j=0;j<finish[0]&&r.phase==='running';j++)yield controlsAt(finish,j);
   for(let j=0;j<40&&r.phase==='running';j++)yield steer(0,1);
   return;
  }
  const item=moves.next();
  if(item.done)return;
  yield item.value;
 }
}
export function* steerLine(map,r,variant,log,fast=false,choice){
 let route;
 if(variant.startsWith('plank-')){
  for(const a of plank(variant==='plank-recover'?'plank-late':variant)){
   yield a;
   if(variant==='plank-recover'&&r.gate===2&&r.bank<75){
    // The first riders have stripped the wall line. Turn onto the
    // outer ledges under native control to earn the remaining balance.
    route=lines.outer.map(name=>map.ratWorld.courses[0].sites[name]);
    route.push({x:exit[0],z:exit[1]});
    break;
   }
  }
  if(!route)return;
 }else route=aims(map,r.seat,variant,choice);
 const dashed=new Set();
 let tick=0,last=-5000,air=-5000,lip=-5000;
 for(const t of route){
  let best=Infinity,idle=0;
  for(;;){
   const p=feet(r.body),dx=t.x-p.x,dz=t.z-p.z,d=Math.hypot(dx,dz);
   if(d<(t.near??8)){
    if(t.id)log.push({tick,site:t.id,on:p.grounded?r.support:null,expected:t.support});
    break;
   }
   if(d<best-.12){best=d;idle=0;}else if(++idle>160)throw Error('Stalled on '+variant+' at '+[p.x,p.y,p.z]+' toward '+[t.x,t.z]);
   const a=steer(dx,dz);
   tick++;
   if(t.launch!==undefined&&p.z>t.launch&&p.grounded&&tick>last+155){
    last=tick;a.jump=true;
   }
   if(t.again&&tick===last+t.again)a.jump=true;
   if(t.board){
    if(t.z===-4450&&p.z>-4502&&p.grounded&&tick>last+160){last=tick;a.jump=true;}
    if((t.z===-4330&&p.z>=-4355||t.z===-4040&&p.z>=-4340)&&p.grounded&&tick>air+180){
     air=tick;a.jump=true;
    }
    if(tick-air===8)a.jump=true;
    if(t.z===-3290&&p.z>=-3360&&p.grounded&&tick>last+120){last=tick;a.jump=true;}
   }
   if(t.id==='rat-001/cut-land'&&p.z>=11400&&p.grounded&&tick>lip+180){lip=tick;a.jump=true;}
   if(tick-lip===8)a.jump=true;
   if(fast&&p.grounded&&!r.body.dashTicks&&r.bank>=3){
    const burst=p.z>29260&&p.z<29900?'runout':
     t.id==='rat-001/outer-rail'&&p.z>11860?'rail':null;
    if(burst&&!dashed.has(burst)){dashed.add(burst);a.dash=true;}
   }
   yield a;
  }
 }
}
const round=n=>Math.round(n*1000)/1000;
export function traceHeat(map,entries,id='measured-course',{nearby=false}={}){
 const heat=createHeat(map,{id,level:1,host:'Safe Side Jungle',practiceOnly:true});
 const runners=entries.map(({number,variant,carry=1,fast=false,choice})=>{
  const owner='seat-'+number,r=heat.enroll({number,owner,carry});
  if(!r)throw Error('Not enrolled '+number);
  const visits=[],moves=steerLine(map,r,variant,visits,fast,choice);
  return {r,number,variant,choice,visits,moves,carry,body:r.body,start:feet(r.body),xz:0,xyz:0,air:0,
   horizontalPeak:0,peakTick:0,physical:[],last:null,initial:undefined,turns:0,dx:0,dz:0,flights:[],done:false};
 });
 heat.begin();
 const crossing=nearby?traffic(heat,-3870):null;
 const neighbor=crossing&&{id:crossing.other.id,closest:null,contacts:[]};
 const input=new Map();
 const coord=p=>[round(p.x),round(p.y),round(p.z)];
 while(heat.clock<150000){
  input.clear();
  const rows=[];
  for(const e of runners){
   if(e.r.phase!=='running'||e.done)continue;
   const a=e.moves.next();
   if(a.done){e.done=true;continue;}
   input.set(e.r.owner,a.value);
   e.prior=feet(e.body);rows.push(e);
  }
  if(!rows.length)break;
  heat.advance(input);
  if(crossing){
   crossing.advance();
   if(crossing.driver.phase==='running'&&crossing.other.clock>0)for(const e of rows){
    if(e.r.physical!==99)continue;
    const a=feet(e.body),b=feet(crossing.driver.body),gap=Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
    if(!neighbor.closest||gap<neighbor.closest.gap)neighbor.closest={gap:round(gap),tick:heat.clock,
     local:coord(a),passing:coord(b),ours:e.r.support,theirs:crossing.driver.support};
    if(a.grounded)for(const coin of crossing.other.rules.coins){
     if(e.r.support!==coin.support||Math.abs(a.x-coin.x)>22||Math.abs(a.y-coin.y)>22||Math.abs(a.z-coin.z)>20||
       neighbor.contacts.some(q=>q.id===coin.id))continue;
     neighbor.contacts.push({tick:heat.clock,id:coin.id,racer:e.number,bank:e.r.bank,
      here:heat.taken.get(coin.id)??null,there:crossing.other.taken.get(coin.id)??null});
    }
   }
  }
  for(const e of rows){
   const {r,body:b,prior:p}=e,q=feet(b);
   if(b!==r.body||b.warpSequence||r.id!==id||r.level!==1)throw Error('Registration or body lost');
   const dx=q.x-p.x,dz=q.z-p.z,d=Math.hypot(dx,dz),spd=d*Hz;
   e.xz+=d;e.xyz+=Math.hypot(d,q.y-p.y);e.ticks=heat.clock;
   if(e.initial===undefined&&q.z>=map.sharedJungle.lineup.start[2])e.initial=p.z>=map.sharedJungle.lineup.start[2]?0:heat.clock;
   if(spd>e.horizontalPeak){e.horizontalPeak=spd;e.peakTick=e.ticks;}
   if(d>.01){
    e.turns+=Math.abs(Math.atan2(e.dx*dz-e.dz*dx,e.dx*dx+e.dz*dz));
    e.dx=dx;e.dz=dz;
   }
   if(!q.grounded){
    e.air++;
    if(p.grounded)e.flights.push({tick:e.ticks,from:e.last,edge:coord(p)});
   }else if(!p.grounded&&e.flights.length){
    Object.assign(e.flights.at(-1),{landed:e.ticks,on:r.support,at:coord(q)});
   }
   if(q.grounded&&r.support!==e.last){
    e.last=r.support;
    e.physical.push({tick:e.ticks,on:r.support,at:coord(q),area:r.physical,bank:r.bank,distance:round(e.xz)});
   }
  }
 }
 if(crossing){
  neighbor.taken=Array.from(crossing.other.taken);
  crossing.close();
 }
 return {id,neighbor,revision:map.space.terrainRevision,hz:Hz,physics:GRAVY_PHYSICS_REVISION,order:heat.order,
  riders:runners.map(e=>{
   const {r,variant,carry,number,visits,air,physical,flights}=e;
   return {number,variant,choice:e.choice,carry,start:coord(e.start),line:e.initial,phase:r.phase,gate:r.gate,bank:r.bank,coins:r.count,
    place:r.place,ticks:e.ticks,seconds:round(e.ticks/Hz),xz:round(e.xz),xyz:round(e.xyz),air,
    peak:round(e.horizontalPeak),peakTick:e.peakTick,turnDegrees:round(e.turns*180/Math.PI),
    events:heat.journal.filter(q=>q.racer===r.owner),visits,physical,flights};
  })};
}
export function concise(v){
 const {variant,number,ticks,xz,air,peak,place,phase,coins}=v;
 return {variant,number,ticks,xz,air,peak,place,phase,coins,
  missed:v.visits.filter(q=>q.expected!==q.on).map(q=>q.site),
  checkpoints:v.events.filter(q=>q.kind==='gate'||q.kind==='cut'||q.kind==='exit-denied'||q.kind==='arrival')
   .map(q=>[q.tick,q.number??q.kind,q.direction??q.area,q.reason])};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const map=courseWorld();
 for(const label of process.argv.slice(2)){
  const [variant,seat,carry,pace,choice]=label.split('/');
  const result=traceHeat(map,[{number:+seat||(variant.startsWith('plank-')?100:7),variant,carry:+carry||1,fast:pace==='fast',choice}]);
  console.log(JSON.stringify(concise(result.riders[0])));
 }
}
