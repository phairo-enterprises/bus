// Lines 2102–2129 and 2198–2216. All balances and practice food stay
// within a single registered entry. No wallet, authority or save writes.
import {PLATE_SCALE as S,spawnPlateBody} from '../../plate-movement.js';
const close=(r,p,rad)=>r.body.grounded&&r.support===p.support&&
 Math.hypot(r.body.x/S-p.x,r.body.y/S-p.y,r.body.z/S-p.z)<=rad;
const booths=[1,3,5,7,9],low=['first-turn','low-tunnel','under'];
export function coinStage(world,level){
 const b=world.ratWorld.ctx.blocks.get(level),ravine=level===60;
 const boothsAt=ravine?booths.map(j=>b.axis('collector-site-'+j)):[];
 const traps=ravine?[]:low.map(k=>b.axis(k));
 const balances=new Map(),inventory=ravine?10:1;
 const tee=ravine?b.axis('garage'):null;
 const launchPads=ravine?[boothsAt[2]]:['wall','rich','far','wide'].map(k=>b.axis(k));
 const fare=ravine?5:3;
 function begin(seed,players,say){
  for(const p of boothsAt)balances.set(p.id,0);
  for(const r of players.values())if(r.phase==='running'){
   r.food={remaining:inventory,spent:0,exposed:false,paid:0,loss:0,seen:new Set(),launches:0};
   if(r.snack)eat(r,r.snack,say);
  }
 }
 function eat(r,count,say){
  const f=r.food,k=Math.min(f.remaining,count);
  if(!k){say(r,'empty-sandwich',{});return;}
  f.remaining-=k;f.spent+=k;r.bank+=k;say(r,'sandwich',{ate:k,left:f.remaining,bank:r.bank});
 }
 function out(r,reason,say){
  r.phase='eliminated';r.elapsed=r.goal.age;r.food.reason=reason;
  if(ravine){
   const body=spawnPlateBody(tee.x,tee.y,{...world,space:{...world.space,spawnZ:tee.z}});
   if(!body.grounded)throw Error('Unresolved garage');
   r.garage={body,level,support:tee.support,owner:r.owner};
  }
  say(r,'empty',{reason,bank:r.bank,at:[r.body.x/S,r.body.y/S,r.body.z/S],garage:tee?.id??null});
 }
 const pad=r=>launchPads.find(p=>close(r,p,ravine?115:81));
 function steer(r,input,say){
  r.goal.age=(r.goal.age??0)+1;
  const f=r.food;
  f.request=null;
  if(input.bite||input.meal)eat(r,input.meal?inventory:1,say);
  if(ravine&&!r.bank){out(r,'start-empty',say);return input;}
  if(!input.launch)return input;
  const p=pad(r);
  if(!p||!r.body.grounded||r.body.dashTicks||r.bank<fare){
   say(r,'launch-unavailable',{bank:r.bank,fee:fare,reason:!p?'position':r.bank<fare?'funds':'busy'});
   return {...input,dash:false};
  }
  f.request=p.id;
  const aimed=input.stick?.strength||input.left||input.right||input.forward||input.backward;
  // The native step supplies the velocity. A menu launch may be aimed by
  // the player's existing heading. No teleport and no predetermined landing.
  return {...input,...(aimed?{}:{forward:true}),dash:true,jump:ravine||p.id!==b.axis('wide').id};
 }
 function after(r,say){
  const f=r.food;
  if(ravine){
   for(const [i,p]of boothsAt.entries()){
    if(i===2||!close(r,p,115))continue;
    if(f.seen.has(p.id))continue;
    f.seen.add(p.id);
    const v=Math.min(2,r.bank);
    balances.set(p.id,balances.get(p.id)+v);
    r.bank-=v;f.loss+=v;
    say(r,'collector-loss',{site:p.id,value:v,bank:r.bank,stored:balances.get(p.id)});
   }
   if(!r.bank)out(r,'empty-on-ravine',say);
  }else{
   const watched=traps.find(p=>close(r,p,185));
   const sneaking=!r.body.dashTicks&&Math.hypot(r.body.vx,r.body.vz)<=S*2.26;
   if(!r.bank&&watched&&!sneaking){out(r,'exposed',say);return;}
   if(watched&&!r.bank&&!f.seen.has(watched.id)){
    f.seen.add(watched.id);say(r,'sneak',{site:watched.id});
   }
  }
 }
 function allow(r,k,say){
  if(!ravine&&k==='goal'&&!r.bank){say(r,'unfunded-finish',{});return false;}
  return true;
 }
 function label(r){
  if(r.garage)return 'Garage   Entry ended';
  if(pad(r))return 'MAP   Launch for '+fare+' coins   Bank '+r.bank;
  if(!ravine&&!r.bank&&r.goal.step<2)return 'Stay slow below   MAP for sandwich';
  if(ravine&&r.bank<=2)return 'Last coins   MAP for sandwich';
 }
 return {begin,steer,after,allow,label,pad,fare,balances,inventory};
}
