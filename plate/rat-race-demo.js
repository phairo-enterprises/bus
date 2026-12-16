// Speed Lobby is a local Demo on the registered Jungle course. All balances,
// tickets, rivals and input belong to this heat. No journal or network writes.
import {focusSeat,startTicks,loadStart,compatible} from './rat-race-start.js';
import {PLATE_SCALE as S,PLATE_HZ as Hz,spawnPlateBody} from './plate-movement.js';
import {raceMap,courseKey} from './rat-race-registration.js';
import {raceDriver,steer} from './rat-race-steering.js';
import {racePack} from './rat-race-pack.js';
import {occupiesStartingBlock} from './jungle-lineup.js';
import {standingOn} from './survey-support.js';
import {feet} from './runner-forecast.js';
import {shuntAmount,reachBody} from './rat-course/challenges/programs.js';
import {raceWindow} from './rat-race-window.js';
import {surveyWindow} from './rat-course/survey-window.js';
import {crossed,cell,coinCells} from './rat-course/race.js';
const paint=[0xff3333,0x00ffff,0xff00ff,0xffff00,0x00ff00,0xff8000,0x2244ff,0x00ffbf,0xff0080,0xccff33];
const carriedCoins=100;
function point(a,b,t){
  return {x:(a.x+(b.x-a.x)*t)/S,y:(a.y+(b.y-a.y)*t)/S-16,z:(a.z+(b.z-a.z)*t)/S};
}
function driver(b,seat,entryFee){
  return {body:b,seat,number:seat.number,id:'race-'+seat.number,owner:seat.number,age:0,flight:0,stage:0,air:-5000,last:-5000,bank:carriedCoins+entryFee,gate:0,carrying:true,stuck:0};
}
function pose({body:b,id,number,seat}){
  return {...feet(b),vx:b.vx/S,vy:b.vy/S,vz:b.vz/S,
    lookX:b.lookX,lookZ:b.lookZ,lookPitch:0,lookRoll:0,facing:b.facing,id,ordinal:number,bot:true,kind:'bot',
    synthetic:true,color:paint[(number-1)%paint.length],plateId:seat.support,strawman:false};
}
// Only test the next unpaid line. The western cut reaches the second
// gate from behind. An early finish and a reverse finish earn nothing.
export function nextRaceLine(course,paid,p,q){
  const g=course.checkpoints[paid],end=course.exit;
  if(!g&&paid!==course.checkpoints.length)return;
  const hit=g?crossed(p,q,g):crossed(p,q,{x:end[0],y:end[1],z:end[2]},32,60);
  if(hit&&(hit.direction===1||paid===1&&g?.reverse===true))return hit;
}
export function createRaceDemo(resident,saved,{native=false,field=null}={}){
 const map=raceMap(resident);
 if(!map)return;
 const course=map.sharedJungle,entryFee=course.entryFee;
 if(!compatible(field,map))field=null;
 let available=field,recording=null,waiting=false;
 const loading=!native&&!field?loadStart(map):null;
 const cells=coinCells(course.coins),taken=new Map(),contacts=[],lines=[];
 const thresholds=course.checkpoints.map(g=>g.requiredCoins);
 const survey=native?surveyWindow(map):raceWindow(map),at=(x,y,z)=>spawnPlateBody(x,y,{...map,space:{...map.space,spawnZ:z}});
 const players=course.lineup.seats.map(seat=>driver(at(seat.x,seat.y,seat.z),seat,entryFee));
 const hero=players[focusSeat-1],start=standingOn(map.space,287,-5360,hero.seat.support);
 if(!start||players.some(p=>!occupiesStartingBlock(map.space,p.seat,feet(p.body))))return;
 hero.body=at(...start);
 const controls=raceDriver(map,survey);
 for(const r of players)r.route=controls.route(r.seat);
 const advance=racePack(players,controls,item,run);
 let phase='lobby',time=0,clock=0,items=[],events=[],yaw=0,place=0,arrived=null;
 const change=p=>{phase=p;time=0;events.push([clock,p])};
 // Contact is resolved on the moving spheres, before the blocked step
 // rolls back. One use can shunt any direction. No target is selected by
 // a forecast, a screen position or the camera.
 function item(p,endP,q,endQ,t,field){
   if(time<42||!p.carrying&&!q.carrying)return;
   // Find the first representable pair of touching centers. The exact
   // root may round just outside the boundary at large map coordinates.
   // Never add a tolerance to the item's reach.
   const radius=reachBody(p)+reachBody(q);
   let a=point(p.body,endP,t),b=point(q.body,endQ,t);
   const distance=(u,v)=>Math.hypot(u.x-v.x,u.y-v.y,u.z-v.z);
   if(distance(a,b)>radius){
     const u=point(p.body,endP,1),v=point(q.body,endQ,1);
     if(distance(u,v)>radius)return;
     let low=t,high=1;
     for(let j=0;j<48;j++){
       const mid=(low+high)/2;
       if(distance(point(p.body,endP,mid),point(q.body,endQ,mid))<=radius)high=mid;
       else low=mid;
     }
     t=high;a=point(p.body,endP,t);b=point(q.body,endQ,t);
   }
   const r=p.carrying?p:q,at=r===p?a:b,hits=[];
   for(const peer of field){
     const v=peer.r;
     if(v===r||v.place||!v.bank)continue;
     const target=v===p?a:v===q?b:point(v.body,peer.move?peer.next:v.body,t);
     if(distance(at,target)>reachBody(r)+reachBody(v))continue;
     const value=Math.min(shuntAmount(r,v),v.bank);
     if(!value)continue;
     v.bank-=value;r.bank+=value;
     hits.push({...target,value,number:v.number});
   }
   if(!hits.length)return;
   r.carrying=false;
   items.push({age:0,at,hits,radius,number:r.number,tick:time,fraction:t});
   events.push([clock,r.number,'Banana Split',hits.map(h=>h.number)]);
 }
 function run(r,previous){
   const p=feet(previous),q=feet(r.body),g=course.checkpoints[r.gate];
   for(const coin of cells.get(cell(q.x,q.z))??[]){
     if(!taken.has(coin) && Math.abs(coin.x-q.x)<=22 && Math.abs(coin.y-q.y)<=22 && Math.abs(coin.z-q.z)<=20)
       contacts.push({r,coin,d:Math.hypot(q.x-coin.x,q.z-coin.z)});
   }
   const hit=nextRaceLine(course,r.gate,p,q);
   if(hit)lines.push({r,g,hit});
 }
 function step(){
   clock++;time++;
   if(phase==='lobby'){
     const {body:b,seat}=hero,p=feet(b),dx=seat.x-p.x,dz=seat.z-p.z;
     controls.move(hero,Math.hypot(dx,dz)>13?steer(dx,dz,.76):{},time);
     if(occupiesStartingBlock(map.space,seat,feet(b))&& !b.vx&&!b.vz)change('countdown');
   }else if(phase==='countdown'){
     if(time===3*Hz){
       if(!players.every(r=>occupiesStartingBlock(map.space,r.seat,feet(r.body))))throw Error('Unoccupied block');
       recording=available;
       for(const r of players)r.bank-=entryFee;
       change('running');
     }
   }else if(phase==='running'){
     items=items.filter(i=>++i.age<Hz*.55);
     advance(recording);
     const {vx,vz}=hero.body;
     if(Math.hypot(vx,vz)>S*.15) {
       const a=Math.atan2(vx,vz)-yaw;yaw+=Math.atan2(Math.sin(a),Math.cos(a))*.03;
     }
     // Resolve same-tick contenders by distance, then by starting seat.
     contacts.sort((a,b)=>a.d-b.d||a.r.number-b.r.number);
     for(const {r,coin} of contacts){
       if(taken.has(coin))continue;
       taken.set(coin,r.number);r.bank+=coin.value;events.push([clock,r.number,'coin',coin.value,course.coins.indexOf(coin)]);
     }
     contacts.length=0;
     lines.sort((a,b)=>a.hit.fraction-b.hit.fraction||a.r.number-b.r.number);
     for(const {r,g} of lines)if(g){
       if(r.bank>=g.requiredCoins){r.gate++;events.push([clock,r.number,'gate',r.gate]);}
     }else{
       r.place=++place;if(r===hero)arrived=clock;events.push([clock,r.number,'finish',r.place]);
     }
     lines.length=0;
     if(recording&&players.every(r=>r===hero||r.age>=startTicks))recording=null;
     if(place===players.length)change('finished');
   }
 }
 function frame(state){
   const actor=pose(hero),peers=players.filter(p=>p!==hero&&!p.place).map(pose);
   // Hold the real placing, then face the other finishers while the
   // remaining field is still racing. Do not grant a live award or ticket.
   const elapsed=arrived===null?0:clock-arrived;
   const heading=arrived===null?yaw:yaw+Math.PI*Math.min(1,elapsed/Hz);
   const next=course.checkpoints[hero.gate];
   const nearGate=phase==='running'&&next&&Math.hypot(actor.x-next.x,actor.y-next.y,actor.z-next.z)<650;
   const raceDisplay={phase:arrived===null?phase:'finished',phaseTick:arrived===null?time:elapsed,
     nearGate:nearGate?{x:next.x,y:next.y,z:next.z}:null,
     heading,coins:hero.bank,gate:hero.gate,thresholds,place:hero.place,entries:players.length,
     item:hero.carrying?'Banana Split':null,items};
   return {...state,map,mode:'demo',mapTick:clock,tick:clock,arrival:0,actor,movement:'gravy',peers,
     peerSpace:'local-demo',peerExits:undefined,race:{gateIndex:hero.gate,coins:hero.bank,pickups:course.coins.filter(p=>!taken.has(p))},openingActivity:null,drivingBodies:undefined,nearDeviceId:null,
     ratRaceActive:true,raceExteriorVisible:true,peaksReservation:undefined,raceDisplay};
 }
 // Store only local state. An untrusted or older checkpoint never supplies
 // a course, steering instructions or a writable reference to a live player.
 function snapshot(){
   return {version:3,level:courseKey,formation:course.lineup.formation,terrain:map.space.terrainRevision,phase,time,clock,yaw,arrived,place,
     clips:!!recording||waiting,taken:[...taken.keys()].map(p=>course.coins.indexOf(p)),
     items:structuredClone(items),rows:players.map(r=>[r.stage,r.bank,r.gate,r.carrying,r.stuck,r.place||0,structuredClone(r.body),r.age,r.last,r.air,r.flight])};
 }
 function restore(s){
   const count=(x,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=0&&x<=max;
   const coords=p=>p&&[p.x,p.y,p.z].every(Number.isFinite);
   if(s?.level!==courseKey||s.version!==3||s.formation!==course.lineup.formation||s.terrain!==map.space.terrainRevision||
       !['lobby','countdown','running','finished'].includes(s.phase)||!count(s.clock)||!count(s.time,s.clock)||
       !Number.isFinite(s.yaw)||!count(s.place,100)||!(s.arrived===null||count(s.arrived,s.clock))||
       !Array.isArray(s.rows)||s.rows.length!==players.length||!Array.isArray(s.taken)||
       new Set(s.taken).size!==s.taken.length||s.taken.some(i=>!count(i,course.coins.length-1))||
       typeof s.clips!=='boolean'||s.clips&&(s.phase!=='running'||!available&&!loading)||
       !Array.isArray(s.items)||s.items.length>100||s.items.some(e=>!e||!count(e.age,Hz)||
          !coords(e.at)||!Array.isArray(e.hits)||e.hits.some(h=>!coords(h))))return false;
   const waitingToRace=s.phase==='lobby'||s.phase==='countdown';
   if(waitingToRace&&(s.taken.length||s.items.length||s.place) ||
      s.phase==='lobby'&&s.time!==s.clock ||
      s.phase==='countdown'&&s.time>=3*Hz ||
      (s.phase==='finished')!==(s.place===players.length))return false;
   const places=new Set();
   let wallet=0;
   for(const [i,row] of s.rows.entries()){
     if(!Array.isArray(row)||row.length!==11)return false;
     const [stage,bank,gate,has,stuck,rank,b,age,last,air,flight]=row;
     if(!count(stage,players[i].route.targets.length)||!count(age,waitingToRace?0:s.phase==='running'?s.time:s.clock)||
        !count(flight,waitingToRace?0:259)||![last,air].every(v=>v===-5000||count(v,age))||!count(bank,11000)||!count(gate,3)||typeof has!=='boolean'||
        !count(stuck)||!count(rank,s.place)||rank&&(gate!==3||places.has(rank))||
        waitingToRace&&(gate||stage||!has||bank!==carriedCoins+entryFee)||
        !b||typeof b.grounded!=='boolean'||![b.x,b.y,b.z,b.vx,b.vy,b.vz].every(Number.isSafeInteger)||
        Math.max(Math.abs(b.x),Math.abs(b.y),Math.abs(b.z))>map.space.width*S||
        b.motion&&![b.motion.samples,b.motion.pending,b.motion.followup].every(Array.isArray))return false;
     if(rank)places.add(rank);
     wallet+=bank;
   }
   if(s.clips&&s.rows.every((v,i)=>i===focusSeat-1||v[7]>=startTicks))return false;
   if(places.size!==s.place||!!s.rows[focusSeat-1][5]!== (s.arrived!==null)||
      wallet!==players.length*(carriedCoins+(waitingToRace?entryFee:0))+s.taken.reduce((a,i)=>a+course.coins[i].value,0))return false;
   if(s.phase==='countdown'&&s.rows.some((v,i)=>!occupiesStartingBlock(map.space,players[i].seat,feet(v[6]))))return false;
   for(const [i,row] of s.rows.entries()){
     const [stage,bank,gate,carrying,stuck,rank,body,age,last,air,flight]=row;
     Object.assign(players[i],{stage,bank,gate,carrying,stuck,age,last,air,flight,place:rank||undefined,body:structuredClone(body)});
   }
   ({phase,time,clock,yaw,arrived,place}=s);items=structuredClone(s.items);
   for(const i of s.taken)taken.set(course.coins[i],true);
   if(s.clips){
     recording=available;waiting=!recording;
   }
   return true;
 }
 let restart=false;
 if(saved&&saved!==true)restore(saved);
 if(loading)loading.then(value=>{
   available=value;
   if(waiting&&available){recording=available;waiting=false;}
   // A return to a browser without decompression starts a fresh native
   // heat instead of trying to integrate a partial rival recording.
   else if(waiting)restart=true;
 });
 return {frame,snapshot,tick:n=>{if(!waiting)for(let j=0;j<n;j++)step()},get clock(){return clock},get phase(){return phase},
   get complete(){return restart||phase==='finished'&&time>=2*Hz;},
   get phaseTick(){return time},get place(){return place},players,events};
}
