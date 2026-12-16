// Shared conditions run only after all bodies and competing pickups in a tick.
// One player's screen cannot flip a switch in a different host's race.
import {standingAboard,sailingTime} from './voyage.js';
import {PLATE_HZ as hz} from '../../plate-movement.js';
export const castlePassives=Object.freeze({
 win:25,assist:5,reset:30,assistReset:5,removeKiller:35,remove:25,removeKillerOfKillers:75
});
const running=r=>r.phase==='running';
const inZone=(r,key)=>r.goal.current.has(key);
const action=(r,key)=>r.goal.pulse.has(key);
const teamBy=(r,n)=>Math.floor((r.number-1)/n);
const near=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<=72;

export function createField(plan,shared){
 const {mode,n}=plan,sets=new Map(),all=[],live=()=>all.filter(running);
 const {say,score}=shared;
 const broadcast=(list,key,detail={})=>{for(const r of list)say(r,key,detail);};
 const tally=new Map(),banked=new Set(),removed=new Set(),helpers=new Set();
 const goods=new Map([['ice-bay',20],['north-snow',25],['market-west',10],['market-east',15],['east-snow',30],['long-dock',35]]);
 const sail={opened:0,next:0,departure:8*hz,final:null,flips:[],paid:false};
 const flag={carrier:null,location:'court',second:false,looseAt:null,last:null,helper:null};
 const relay={advancing:null,turns:new Map()};
 const competition={sudden:false,champions:[],ranked:false};
 let first=0,radar=null;
 function add(r){
  all.push(r);first++;
  const size=plan.relaySize|| (n===94?5:n===8?10:1);
  r.goal.team=n===100?(r.number===1?0:1):teamBy(r,size);
  if(!sets.has(r.goal.team))sets.set(r.goal.team,[]);
  sets.get(r.goal.team).push(r);
  r.goal.carried=[];r.goal.points=0;
 }
 function points(r,name,amount=castlePassives[name]??0){
  r.goal.points+=amount;say(r,'passive',{name,amount});
 }
 function removeTeam(by,victim){
  if(!running(by)||!running(victim)||by.goal.team===victim.goal.team||!all.includes(by)||!all.includes(victim))return false;
  const roster=sets.get(victim.goal.team);
  if(removed.has(victim.goal.team)||roster.some(f=>f!==victim&&running(f)))return false;
  removed.add(victim.goal.team);
  const type=tally.get(victim.goal.team)??0;
  points(by,type>=2?'removeKillerOfKillers':type===1?'removeKiller':'remove');
  tally.set(by.goal.team,Math.max(tally.get(by.goal.team)??0,1+type));
  return true;
 }
 function castle(t,list){
  const holder=flag.carrier;
  if(holder&&!running(holder)){
   flag.carrier=null;flag.looseAt=t;flag.location=flag.last??'court';flag.helper=null;
  }
  if(flag.looseAt!==null&&t-flag.looseAt>=90*hz){
   if(flag.helper)points(flag.helper,'reset');
   for(const ally of helpers)if(ally!==flag.helper)points(ally,'assistReset');
   helpers.clear();
   flag.carrier=null;flag.location='court';flag.second=false;flag.looseAt=null;flag.helper=null;
   broadcast(list,'flag-reset',{seconds:90});
  }
  for(const r of list){
   const q=r.goal;
   if(flag.looseAt!==null&&action(r,'use')&&inZone(r,flag.location)){
    helpers.add(r);continue;
   }
   // Several grid spots can touch the court at once. A seated driver
   // must act to claim a fresh flag in a contested start. A loose one
   // still follows the early-return and ninety-second reset rules.
   if(!flag.carrier&&flag.location&&inZone(r,flag.location)&&
      (sets.size===1||flag.looseAt!==null||action(r,'use'))){
    if(flag.looseAt!==null){
     points(r,'early-return',5);
     if(flag.helper&&flag.helper!==r)flag.helper.goal.assists.add(r.goal.team);
     helpers.clear();
    }
    flag.carrier=r;flag.location=null;flag.looseAt=null;flag.helper=null;
    say(r,'flag',{second:flag.second});break;
   }
   if(flag.carrier===r){
    const post=['east-post','north-post','west-post','peak'].find(p=>inZone(r,p));
    if(!post)continue;
    flag.last=post;
    if(post==='peak'){
     if(flag.second){
      const team=sets.get(q.team);
      for(const ally of team)if(running(ally))points(ally,'win');
      for(const ally of list)if(ally.goal.assists?.has(q.team)&&ally.goal.team!==q.team)points(ally,'assist');
      score(r,{team:q.team});competition.ranked=true;
      for(const rival of list)if(rival.goal.team!==q.team){
       rival.phase='eliminated';say(rival,'castle-lost',{winner:r.owner});
      }
     }else{
      flag.second=true;flag.carrier=null;flag.location='court';flag.last=null;
      say(r,'second-flag',{spawn:'court'});
     }
     break;
    }
    if(q.entered.has(post)&&flag.second)points(r,'post',5);
   }else if(flag.carrier&&action(r,'use')&&near(q.now,flag.carrier.goal.now)){
    const previous=flag.carrier;
    if(previous.goal.team===q.team){
     flag.carrier=r;say(r,'handoff',{from:previous.owner});break;
    }
    if(flag.last===null)flag.last='court';
    flag.carrier=null;flag.looseAt=t;flag.helper=r;flag.location=flag.last;
    helpers.clear();
    say(r,'unseat',{returnAt:t+90*hz});break;
   }
  }
 }
 function market(list){
  for(const r of list){
   for(const site of r.goal.entered)if(goods.has(site)){
    r.goal.carried.push([site,goods.get(site)]);goods.delete(site);say(r,'found',{site});
   }
   if(inZone(r,'bank')&&r.goal.carried.length){
    for(const [key,price]of r.goal.carried){r.goal.points+=price;banked.add(key);}
    r.goal.carried=[];say(r,'bank',{value:r.goal.points,remaining:6-banked.size});
   }
  }
  for(const r of all)if(!running(r))for(const [id,value]of r.goal.carried.splice(0))goods.set(id,value);
  if(banked.size===6){
   for(const r of list.slice().sort((a,b)=>b.goal.points-a.goal.points||a.number-b.number))score(r,{value:r.goal.points});
   competition.ranked=true;
  }
 }
 function sudden(list,t,taken){
  // Reopen shelves once empty and on the next rotation of the park.
  if(t%(12*hz)===0)taken.clear();
  const target=competition.sudden?10:10000;
  const winners=list.filter(r=>(!competition.sudden||competition.champions.includes(r.owner))&&r.bank>=target);
  if(!winners.length)return;
  if(winners.length===1){
   score(winners[0],{sudden:competition.sudden});competition.ranked=true;
   for(const rival of list)if(rival!==winners[0]){
    rival.phase='eliminated';say(rival,'sudden-lost',{winner:winners[0].owner});
   }
   return;
  }
  competition.sudden=true;competition.champions=winners.map(r=>r.owner);taken.clear();
  for(const r of list){
   if(!winners.includes(r)){
    r.reserve=(r.reserve??0)+Math.max(0,r.bank-9603);r.bank=9603;r.phase='eliminated';
    say(r,'reset',{reserve:r.reserve});
   }else{r.bank=0;say(r,'sudden-death',{target:10});}
  }
 }
 function vessel(t,list){
  if(sail.final!==null||t<sail.departure||t<sail.next)return;
  const key='switch-site-'+sail.opened,person=list.find(r=>inZone(r,key));
  if(!person&&t<(sail.next||sail.departure)+10*hz)return;
  sail.flips.push({key,t,manual:person?.owner??null});
  if(person)points(person,'switch',25);
  sail.opened++;sail.arrival=t;sail.next=t+sailingTime;
  broadcast(list,'signal',{key,manual:person?.owner??null,distance:sail.distance});
  if(sail.opened!==3)return;
  sail.final=t;sail.paid=true;
  const present=list.filter(r=>r!==person&&standingAboard(n,r));
  for(const r of present){points(r,'aboard',5);score(r,{aboard:true});}
  if(!present.length&&person&&list.length===100&&list.every(r=>inZone(r,key)))points(person,'last-switch',50);
  for(const r of list)if(!present.includes(r)){r.phase='eliminated';say(r,'missed-vessel',{manual:r===person});}
  competition.ranked=true;
 }
 function handoff(t,list){
  if(n===92&&relay.advancing!==null){
   for(const r of list)if(r.goal.team===relay.advancing&&inZone(r,'summit'))score(r,{team:relay.advancing});
   return;
  }
  for(const [team,roster] of sets){
   if(t===1)roster.sort((a,b)=>a.number-b.number);
   const turn=relay.turns.get(team)??0,size=plan.relaySize;
   if(turn>=size)continue;
   // One driver may rehearse every leg but gains no team result.
   const solo=first===1;
   if(!solo&&roster.length!==size)continue;
   const runner=solo?roster[0]:roster[turn],next=roster[turn+1];
   const zone=plan.contacts[turn+1];
   if(!running(runner)||!inZone(runner,zone))continue;
   if(!solo&&next&&(!running(next)||!inZone(next,zone)||!near(runner.goal.now,next.goal.now)))continue;
   relay.turns.set(team,turn+1);
   say(runner,'handoff',{leg:turn+1,next:next?.owner??null,rehearsal:solo});
   if(turn+1<size)continue;
   if(n===96){score(runner,{team,rehearsal:solo});continue;}
   relay.advancing=team;
   for(const r of list)if(r.goal.team!==team){r.phase='eliminated';say(r,'out-of-relay');}
   broadcast(roster,'individual',{team});break;
  }
 }
 function endurance(t,list){
  for(const r of list){
   if(t===1&&!r.bank&&!r.carry&&!r.lastHit){r.bank=5;say(r,'practice-stake',{value:5});}
   if(r.bank<=0){r.phase='eliminated';say(r,'empty');}
  }
  const alive=list.filter(running);
  for(const r of alive){
   if(!action(r,'radar')||r.bank<5)continue;
   r.bank-=5;
   for(const q of alive)q.bank+=5;
   radar={paidBy:r.owner,t,survivors:alive.map(q=>({name:q.owner,...q.goal.now}))};
   broadcast(alive,'radar',{paidBy:r.owner,value:5});
  }
  lastSide(alive);
 }
 function lastSide(list){
  const sides=new Set(list.map(r=>r.goal.team));
  if(sets.size<2||sides.size!==1)return;
  competition.ranked=true;
  for(const r of list)score(r,{team:r.goal.team});
 }
 function tick(t,taken){
  if(competition.ranked)return;
  const list=live().sort((a,b)=>a.number-b.number);
  switch(mode){
   case 'market':return market(list);
   case 'flag':return castle(t,list);
   case 'sudden':return sudden(list,t,taken);
   case 'vessel':return vessel(t,list);
   case 'relay':return handoff(t,list);
   case 'endure':return endurance(t,list);
   case 'survival':case 'team':case 'elimination':return lastSide(list);
   case 'duel':{
    const passed=list.filter(r=>r.goal.step===plan.steps.length&&inZone(r,'finish'));
    if(!passed.length)return;
    if(competition.winningSide===undefined){
     competition.winningSide=passed[0].goal.team;
     competition.champions.push(passed[0].owner);
     for(const r of list){
      r.teamWin=r.goal.team===competition.winningSide;
      say(r,'duel',{side:competition.winningSide,first:passed[0].owner,won:r.teamWin});
      if(!r.teamWin)r.phase='eliminated';
     }
    }
    // Allies may still cross later and earn their own placement. No
    // finisher mission is credited without an actual first-place finish.
    for(const r of passed)if(r.teamWin)score(r,{side:r.goal.team,rehearsal:sets.size<2});
    if(!list.some(q=>running(q)&&!passed.includes(q)))competition.ranked=true;
    return;
   }
  }
 }
 return {add,tick,flag,sail,goods,relay,competition,sets,get radar(){return radar;},removeTeam};
}
