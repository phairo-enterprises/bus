// Speed Lobby is a local Demo on the registered Jungle course. All balances,
// tickets, rivals and input belong to this heat. No journal or network writes.
import {focusSeat,startTicks,loadStart,followStart} from './rat-race-start.js';
import {PLATE_SCALE as S,BASIS_SCALE as K,PLATE_HZ as Hz,compileMovement,MOVEMENT_COMPONENTS,spawnPlateBody,stepPlateBody} from './plate-movement.js';
import {occupiesStartingBlock} from './jungle-lineup.js';
import {standingOn} from './survey-support.js';
import {feet} from './runner-forecast.js';
import {shuntAmount,reachBody} from './rat-course/challenges/programs.js';
import {raceWindow} from './rat-race-window.js';
import {surveyWindow} from './rat-course/survey-window.js';
import {crossed,cell,coinCells} from './rat-course/race.js';
const plan=compileMovement(MOVEMENT_COMPONENTS.gravy);
const skill={groundJump:true,airJump:true,groundDash:true,airDash:true};
const base={rightX:K,rightZ:0,invertedPitch:false};
const paint=[0xff3333,0x00ffff,0xff00ff,0xffff00,0x00ff00,0xff8000,0x2244ff,0x00ffbf,0xff0080,0xccff33];
const entryFee=1,carriedCoins=100;
const courseKey='rat-001/super-s9-r11-1';
const terrain='7ae4a028f3ea3c7b8dcf7b786540cdd1672d01a04af97f92d37c1268e0073048';
function steer(dx,dz,strength=1){
  const n=K/(Math.hypot(dx,dz)||1);
  return {stick:{x:Math.round(dx*n),z:Math.round(dz*n),strength:Math.round(strength*K)}};
}
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const point=b=>({x:b.x/S,y:b.y/S-16,z:b.z/S});
function driver(b,seat){
  return {body:b,seat,number:seat.number,id:'race-'+seat.number,owner:seat.number,stage:0,bank:carriedCoins+entryFee,gate:0,carrying:true,stuck:0};
}
function pose({body:b,id,number,seat}){
  return {...feet(b),vx:b.vx/S,vy:b.vy/S,vz:b.vz/S,
    lookX:b.lookX,lookZ:b.lookZ,lookPitch:0,lookRoll:0,facing:b.facing,id,ordinal:number,bot:true,kind:'bot',
    synthetic:true,color:paint[(number-1)%paint.length],plateId:seat.support,strawman:false};
}
export function createRaceDemo(map,saved,{native=false,field=null}={}){
 const course=map?.sharedJungle;
 if(course?.raceRecordId!==courseKey || map.space?.terrainRevision!==terrain ||
    course.lineup?.seats?.length!==100 || course.coins?.length!==27 || course.checkpoints?.length!==3)return;
 let available=field,recording=null,waiting=false;
 const loading=!native&&!field?loadStart(map):null;
 const cells=coinCells(course.coins),taken=new Map(),contacts=[],lines=[];
 const thresholds=course.checkpoints.map(g=>g.requiredCoins);
 const survey=native?surveyWindow(map):raceWindow(map),at=(x,y,z)=>spawnPlateBody(x,y,{...map,space:{...map.space,spawnZ:z}});
 const players=course.lineup.seats.map(seat=>driver(at(seat.x,seat.y,seat.z),seat));
 const hero=players[focusSeat-1],start=standingOn(map.space,287,-5360,hero.seat.support);
 if(!start||players.some(p=>!occupiesStartingBlock(map.space,p.seat,feet(p.body))))return;
 hero.body=at(...start);
 for(const r of players){
   const {x,z,number}=r.seat;
   r.route=[];
   // Only steering targets. Moving, jumping and the downhill turn use
   // native contacts on the unchanged R11 faces, never assigned positions.
   if(z<-5670&&x<97)r.route.push([220,z]);
   if(z<-5600)r.route.push([Math.max(112,x<97?220:x),-5200]);
   else if(z<-5190)r.route.push([255,-5174]);
   if(number>=93)r.route.push([26,-4836],[263,-4805]);
   if(z<-4800)r.route.push([number===85?322:328,-4730]);
   r.route.push([407,-4656],[100,-3900],[-154,-3641],[-420,-3290],[-515,-3090],[-548,-2878]);
   const lane=((number+3)%9-4)*56;
   const flag=(n,dx=0,dz=0)=>[course.coins[n].x+dx,course.coins[n].z+dz];
   const gate=i=>[course.checkpoints[i].x,course.checkpoints[i].z+56];
   const approach=Math.max(-130,lane);
   r.route.push([-1950,-1495+approach]);
   if(number%3===1)r.route.push(flag(5),flag(6),flag(7),flag(8));
   else{
     r.route.push([-3600,-1495+approach],[-4440,-680+approach],flag(0));
     if(number%3===2)r.route.push(flag(1),flag(2),flag(3));
     else r.route.push(flag(2,lane));
     r.route.push(flag(4));
   }
   r.route.push([course.checkpoints[0].x,course.checkpoints[0].z-230],gate(0));
   if(number%3===0)r.route.push(flag(14),flag(15),flag(16),flag(17));
   else r.route.push(flag(9),flag(11));
   r.route.push(flag(12),flag(13,lane),gate(1));
   if(number%2)r.route.push(flag(18),flag(19),flag(20),flag(21));
   else r.route.push(flag(23),flag(24),flag(25),flag(26));
   r.route.push(flag(22),gate(2),[course.exit[0],course.exit[2]+88]);
 }
 const move=(r,input,tick)=>stepPlateBody(r.body,input,plan,survey(r.body),map.space.width*S,skill,base,tick-1,tick);
 let phase='lobby',time=0,clock=0,items=[],events=[],yaw=0,place=0,arrived=null;
 const change=p=>{phase=p;time=0;events.push([clock,p])};
 // A Banana Split shunts once, in place, through a full circle. Use the
 // same reach and transfer for each touching pair as the course shunts.
 function item(r){
   if(!r.carrying||r.place||time<42)return;
   const at=point(r.body),hits=[];
   for(const v of players){
     if(r===v||v.place||!v.bank||distance(at,point(v.body))>reachBody(r)+reachBody(v))continue;
     const value=Math.min(shuntAmount(r,v),v.bank);
     v.bank-=value;r.bank+=value;hits.push({...point(v.body),value,number:v.number});
   }
   if(!hits.length)return;
   r.carrying=false;
   const event={age:0,at,hits,radius:reachBody(r)+16,number:r.number,tick:time};
   items.push(event);events.push([clock,r.number,'Banana Split',hits.map(p=>p.number)]);
 }
 function run(r){
   if(r.place)return;
   if(recording && r!==hero && time<=startTicks){
     followStart(r,recording[r.number-1],time);
     return;
   }
   const b=r.body,p=feet(b);
   const [x,z]=r.route[r.stage]??r.route.at(-1);
   const dx=x-p.x,dz=z-p.z;
   if(Math.hypot(dx,dz)<18||z===-3900&&p.z>z-15||z===-4656&&p.z>z)r.stage++;
   const input=steer(dx,dz);
   if(time>25 && b.grounded && r.stuck>=8){input.jump=true;r.stuck=0;}
   move(r,input,time);
   r.stuck=Math.hypot(b.x/S-p.x,b.z/S-p.z)<.15?(r.stuck||0)+1:0;
   const q=feet(b),g=course.checkpoints[r.gate],end=course.exit;
   for(const coin of cells.get(cell(q.x,q.z))??[]){
     if(!taken.has(coin) && Math.abs(coin.x-q.x)<=22 && Math.abs(coin.y-q.y)<=22 && Math.abs(coin.z-q.z)<=20)
       contacts.push({r,coin,d:Math.hypot(q.x-coin.x,q.z-coin.z)});
   }
   const hit=g?crossed(p,q,g):crossed(p,q,{x:end[0],y:end[1],z:end[2]},32,60);
   if(hit?.direction===1)lines.push({r,g,hit});
 }
 function step(){
   clock++;time++;
   if(phase==='lobby'){
     const {body:b,seat}=hero,p=feet(b),dx=seat.x-p.x,dz=seat.z-p.z;
     move(hero,Math.hypot(dx,dz)>13?steer(dx,dz,.76):{},time);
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
     for(const r of players)run(r);
     for(const r of players)if((time+r.number*9)%19===0)item(r);
     const {vx,vz}=hero.body;
     if(Math.hypot(vx,vz)>S*.15) {
       const a=Math.atan2(vx,vz)-yaw;yaw+=Math.atan2(Math.sin(a),Math.cos(a))*.03;
     }
     // R11 coins are defined by their coordinates, with no practice ID.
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
     if(time===startTicks)recording=null;
     if(place===players.length)change('finished');
   }
 }
 function frame(state){
   const actor=pose(hero),peers=players.filter(p=>p!==hero&&!p.place).map(pose);
   // Hold the real placing, then face the other finishers while the
   // remaining field is still racing. Do not grant a live award or ticket.
   const elapsed=arrived===null?0:clock-arrived;
   const heading=arrived===null?yaw:yaw+Math.PI*Math.min(1,elapsed/Hz);
   const raceDisplay={phase:arrived===null?phase:'finished',phaseTick:arrived===null?time:elapsed,
     heading,coins:hero.bank,gate:hero.gate,thresholds,place:hero.place,entries:players.length,
     item:hero.carrying?'Banana Split':null,items};
   return {...state,mode:'demo',mapTick:clock,tick:clock,arrival:0,actor,movement:'gravy',peers,
     peerSpace:'local-demo',peerExits:undefined,race:{gateIndex:hero.gate,coins:hero.bank,pickups:course.coins.filter(p=>!taken.has(p))},openingActivity:null,drivingBodies:undefined,nearDeviceId:null,
     ratRaceActive:true,raceExteriorVisible:true,peaksReservation:undefined,raceDisplay};
 }
 // Store only local state. An untrusted or older checkpoint never supplies
 // a course, steering instructions or a writable reference to a live player.
 function snapshot(){
   return {version:1,level:courseKey,terrain:map.space.terrainRevision,phase,time,clock,yaw,arrived,place,
     clips:!!recording||waiting,taken:[...taken.keys()].map(p=>course.coins.indexOf(p)),
     items:structuredClone(items),rows:players.map(r=>[r.stage,r.bank,r.gate,r.carrying,r.stuck,r.place||0,structuredClone(r.body)])};
 }
 function restore(s){
   const count=(x,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=0&&x<=max;
   const coords=p=>p&&[p.x,p.y,p.z].every(Number.isFinite);
   if(s?.level!==courseKey||s.version!==1||s.terrain!==map.space.terrainRevision||
       !['lobby','countdown','running','finished'].includes(s.phase)||!count(s.clock)||!count(s.time,s.clock)||
       !Number.isFinite(s.yaw)||!count(s.place,100)||!(s.arrived===null||count(s.arrived,s.clock))||
       !Array.isArray(s.rows)||s.rows.length!==players.length||!Array.isArray(s.taken)||
       new Set(s.taken).size!==s.taken.length||s.taken.some(i=>!count(i,course.coins.length-1))||
       typeof s.clips!=='boolean'||s.clips&&(s.phase!=='running'||s.time>=startTicks||!available&&!loading)||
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
     if(!Array.isArray(row)||row.length!==7)return false;
     const [stage,bank,gate,has,stuck,rank,b]=row;
     if(!count(stage,players[i].route.length)||!count(bank,11000)||!count(gate,3)||typeof has!=='boolean'||
        !count(stuck)||!count(rank,s.place)||rank&&(gate!==3||places.has(rank))||
        waitingToRace&&(gate||stage||!has||bank!==carriedCoins+entryFee)||
        !b||typeof b.grounded!=='boolean'||![b.x,b.y,b.z,b.vx,b.vy,b.vz].every(Number.isSafeInteger)||
        Math.max(Math.abs(b.x),Math.abs(b.y),Math.abs(b.z))>map.space.width*S||
        b.motion&&![b.motion.samples,b.motion.pending,b.motion.followup].every(Array.isArray))return false;
     if(rank)places.add(rank);
     wallet+=bank;
   }
   if(places.size!==s.place||!!s.rows[focusSeat-1][5]!== (s.arrived!==null)||
      wallet!==players.length*(carriedCoins+(waitingToRace?entryFee:0))+s.taken.reduce((a,i)=>a+course.coins[i].value,0))return false;
   if(s.phase==='countdown'&&s.rows.some((v,i)=>!occupiesStartingBlock(map.space,players[i].seat,feet(v[6]))))return false;
   for(const [i,row] of s.rows.entries()){
     const [stage,bank,gate,carrying,stuck,rank,body]=row;
     Object.assign(players[i],{stage,bank,gate,carrying,stuck,place:rank||undefined,body:structuredClone(body)});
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
