// Super Jump Ball lines 421 and 435. Three on an admitted dash. Up to
// two from each opponent physically met during it. Native positions stay
// in plate units. No regional query can bring in another heat's racers.
import {reachBody,shuntAmount} from './programs.js';
import {PLATE_SCALE as S} from '../../plate-movement.js';
const paid=new Set([8,32,53,94,95,99]);
const play=r=>r.phase==='running';
const touching=(a,b)=>Math.hypot(a.body.x-b.body.x,a.body.y-b.body.y,a.body.z-b.body.z)<=(reachBody(a)+reachBody(b))*S;
export function shunts(level,objective,say,choice,practiceStake=true){
 const field=objective.field;
 let enabled=false,list=[];
 const hit=new Map();
 function open(players){
  list=Array.from(players.values()).filter(play).sort((a,b)=>a.number-b.number);
  // Keep the existing native wallet and free route controls separate from
  // this rehearsal. A sparse field needs a proposed opening stake to play.
  enabled=!!objective.scene?.inventory||(choice??(paid.has(level)&&(list.length>1||level===99)));
  if(!enabled||!practiceStake)return;
  for(const r of list)if(!r.bank&&level!==99&&!r.food){
   r.bank=level===53?60:12;say(r,'practice-stake',{value:r.bank});
  }
 }
 function steer(r,input){
  if(enabled&&input.dash&&r.bank<3){
   say(r,'dash-short',{bank:r.bank});
   return {...input,dash:false};
  }
  return input;
 }
 function advanced(r,prior){
  if(!enabled)return;
  if(!prior&&r.body.dashTicks===11){
   const booth=r.food?.request,fee=booth?objective.scene.fare:3;
   r.bank-=fee;hit.set(r,new Set());
   if(r.food)r.food.paid+=fee;
   if(booth){
    r.food.launches++;
    const pool=objective.scene.balances;
    if(pool.has(booth))pool.set(booth,pool.get(booth)+fee);
    say(r,'launch-fee',{bank:r.bank,paid:fee,booth});
   }else say(r,'dash-fee',{bank:r.bank,paid:3});
  }else if(!prior)hit.delete(r);
 }
 function apply(){
  if(!enabled)return;
  for(const [r,opponents]of hit){
   if(!play(r))continue;
   for(const v of list){
    if(!play(v)||r===v||opponents.has(v)||!v.bank||!touching(r,v))continue;
    if(r.goal?.team!==undefined&&r.goal.team===v.goal?.team)continue;
    const value=Math.min(shuntAmount(r,v,say),v.bank);
    opponents.add(v);if(!value)continue;
    v.bank-=value;r.bank+=value;
    say(r,'shunt',{against:v.owner,value,bank:r.bank});
    say(v,'shunted',{by:r.owner,value,bank:v.bank});
    if(!v.bank)v.lastHit=r;
   }
  }
  if(!paid.has(level))return;
  for(const r of list)if(play(r)&&!r.bank){
   // The lower race has a separate five-coin starting cache at the drain.
   if(level===99)continue;
   if(level===8&&r.lastHit)field.removeTeam(r.lastHit,r);
   r.phase='eliminated';say(r,'empty',{by:r.lastHit?.owner??null});
  }
 }
 return {open,steer,advanced,apply,get enabled(){return enabled;}};
}
