// Volatile Rat Race standings. A historical row belongs to World's Fastest.
// This module never edits a save, schedule, account, wallet or another room.
import {winnerResidence} from './missions.js';
const valid=n=>Number.isSafeInteger(n)&&n>0&&n<=100;
const person=name=>typeof name==='string'&&!!name.trim();
const copy=v=>v?{...v,residents:v.residents.slice()}:null;
const unique=(...names)=>[...new Set(names)];
const coins=n=>n===2?50:n===3?25:n<=10?18:n<=49?8:0;

// Super Jump Ball lines 787–795. Figures are percentages as written, not
// movement multipliers. A deposit for entering the race is a different thing.
export function junglePlacement(place,full){
 if(!valid(place))return null;
 const extra={
  1:{pass:2,handling:3,traction:2},2:{jump:.1},3:{speed:.05},
  4:{speed:.5},5:{jump:.8,speed:.9},6:{jump:2,speed:1}
 };
 return {place,coins:place===1?0:coins(place),...(full?extra[place]:{})};
}
export function houses({frontier=1,dominance=2,lease=null}={}){
 if(!valid(frontier)||!Number.isSafeInteger(dominance)||dominance<1||
     lease!==null&&(!Number.isSafeInteger(lease)||lease<1))throw Error('Invalid practice standings');
 const titles=new Map(),winners=new Map(),behind=new Map(),away=new Set(),heats=new Set(),wins=new Map();
 const byPlayer=new Map(),listeners=new Map(),payments=new Map();
 let boss=null,standing=null;
 const at=level=>copy(titles.get(level));
 const transformation=owner=>boss?.owner===owner;
 const active=owner=>away.has(owner);
 const pending=level=>wins.get(level)?.size??0;
 const seat=level=>titles.get(level)?.owner??null;
 const summary=owner=>({owner,away:active(owner),maxBoss:transformation(owner),
  title:byPlayer.get(owner)??null,loser:behind.get(owner)??null,
  guest:[...titles.entries()].filter(([,h])=>h.owner!==owner&&h.residents.includes(owner)).map(([n])=>n),
  latest:payments.has(owner)?{...payments.get(owner)}:null});
 function sync(){
  for(const [owner,s] of listeners){
   s.maxBoss=transformation(owner);
   s.homes=Object.fromEntries([...titles].filter(([,home])=>home.residents.includes(owner)).map(([level,h])=>[level,copy(h)]));
  }
 }
 function follow(owner,s){
  if(!person(owner)||!s)return false;
  listeners.set(owner,s);sync();return true;
 }
 function mission(owner,status){
  if(!person(owner)||typeof status!=='boolean')return false;
  if(status)away.add(owner);else away.delete(owner);
  return true;
 }
 function advance(ticks){
  if(!Number.isSafeInteger(ticks)||ticks<=0||!boss||boss.remaining===null||active(boss.owner))return false;
  boss.remaining-=ticks;
  if(boss.remaining<=0){boss=null;standing=null;sync();}
  return true;
 }
 function contest(n){
  if(!valid(n))return false;
  if(n!==frontier){frontier=n;standing=null;}
  return true;
 }
 function leaveGuest(owner,except){
  for(const [n,h] of titles)if(n!==except&&h.owner!==owner&&h.residents.includes(owner))
   titles.set(n,{...h,challenge:false,residents:[h.owner]});
 }
 function install(level,next){
  const prior=titles.get(level);
  if(prior?.owner&&prior.owner!==next.owner){
   byPlayer.delete(prior.owner);
   behind.set(prior.owner,level-1); // Zero is the shared Jungle.
  }
  const old=byPlayer.get(next.owner);
  if(old&&old!==level)titles.delete(old);
  leaveGuest(next.owner,level);byPlayer.set(next.owner,level);behind.delete(next.owner);
  titles.set(level,next);
 }
 function trade(level,holder,guest,consent){
  const h=titles.get(level);
  if(!valid(level)||!h?.challenge||h.owner!==holder||guest===holder||!h.residents.includes(guest)||
    !Array.isArray(consent)||new Set(consent).size!==2||![holder,guest].every(v=>consent.includes(v)))return false;
  // The latest race winner stays attached to that result even when the
  // house changes hands without a race.
  install(level,{owner:guest,winner:h.winner,residents:[guest],challenge:false});
  sync();return true;
 }
 function recordBoss(level,driver,winner,direct){
  if(level!==frontier)return;
  if(driver!==winner){standing=null;return;}
  const count=standing?.owner===winner?standing.count+1:1;
  standing={owner:winner,count};
  if(!boss&&count>=dominance||boss&&(boss.owner===winner||direct)){
   boss={owner:winner,level,remaining:lease};
  }
 }
 function open({host,id,level,players,full,challenge}){
  if(!valid(level)||!host||!id)throw Error('Practice standings need a registered race');
  const key=JSON.stringify([host,id,level]);
  const roster=Array.from(players.values()),prior=titles.get(level),defender=prior?.owner;
  const describes=r=>r.host===host&&r.id===id&&r.level===level&&valid(r.number)&&
   person(r.owner)&&person(r.seatOwner)&&r.phase==='running';
  const cast=roster.length===100&&roster.every(describes)&&['number','owner','seatOwner'].every(k=>new Set(roster.map(r=>r[k])).size===100);
  const admitted=new Map(roster.map(r=>[r,{driver:r.owner,owner:r.seatOwner,number:r.number}]));
  const real=name=>roster.some(r=>r.owner===name&&r.seatOwner===name);
  const defended=!defender||active(defender)||roster.some(r=>r.number===1&&r.seatOwner===defender);
  const duplicate=heats.has(key),closed=new Set();
  if(!duplicate)heats.add(key);
  const eligible=!!full&&cast&&defended&&!duplicate;
  const challenged=!!challenge&&real(challenge);
  const dispute=challenged&&challenge!==defender&&real(defender)&&!active(defender)&&prior?.challenge&&prior.residents.includes(challenge);
  const bossMatch=challenged&&!!boss&&challenge!==boss.owner&&real(boss.owner)&&!active(boss.owner);
  function accept(r,{exhibition,rehearsal}={}){
   const pinned=admitted.get(r),winner=r.seatOwner;
   if(duplicate||!pinned||pinned.driver!==r.owner||pinned.owner!==winner||pinned.number!==r.number||
      r.phase!=='finished'||!valid(r.place)||closed.has(r.place)||closed.has(r)||r.id!==id||r.level!==level||r.host!==host)return null;
   closed.add(r);closed.add(r.place);
   const paid=eligible&&!exhibition&&!rehearsal;
   if(level===1){
    r.placement=junglePlacement(r.place,paid);
    payments.set(r.owner,{...r.placement,...(winner!==r.owner?{credit:winner}:{})});
   }
   if(!paid||r.place!==1)return null;
   const current=titles.get(level);
   // A late report cannot undo a completed challenge, sale or newer result.
   if(current!==prior)return null;
   const ownerProtected=defender&&winner!==defender&&
     (active(defender)||prior.challenge&&prior.residents.includes(winner)&&!(dispute&&winner===challenge));
   let next=winnerResidence(prior,winner,ownerProtected);
   if(prior?.challenge&&winner===defender&&!dispute)
    next={...next,residents:unique(defender,...prior.residents),challenge:true};
   if(active(winner)&&byPlayer.get(winner)&&byPlayer.get(winner)!==level){
    // An agent may win en route without abandoning the house under protection.
    next=prior?{...prior,winner}:null;
   }
   winners.set(level,winner);
   if(next)install(level,next);
   if(!wins.has(level))wins.set(level,new Set());
   wins.get(level).add(winner);
   if(level===frontier&&pending(level)>=100&&level<100)contest(level+1);
   recordBoss(level,r.owner,winner,bossMatch&&challenge===winner);
   sync();
   return {level,winner,driver:r.owner,title:at(level),boss:boss?.owner??null};
  }
  return {eligible,defended,duplicate,accept};
 }
 return {open,at,seat,winner:level=>winners.get(level)??null,mission,active,transformation,summary,pending,trade,follow,advance,contest,
  get frontier(){return frontier;},get boss(){return boss?{...boss}:null;}};
}
