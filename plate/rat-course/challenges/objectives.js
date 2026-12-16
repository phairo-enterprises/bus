import {mysticStage} from './mystic.js';
import {canopyStage} from './canopy-stage.js';
import {coinStage} from './coin-stage.js';
import {templeDoors} from './temple-doors.js';
import {iceStage} from './ice-stage.js';
import {clockPassage} from './clock-passage.js';
import {goalPlan} from './goals.js';
import {createField} from './field-rules.js';
const short=s=>s.replaceAll('-',' ');
const touching=(a,b,r)=>Math.hypot(a.x-b.x,a.z-b.z)<=r&&Math.abs(a.y-b.y)<=9;
const pure=s=>{let v=2166136261;for(const a of s)v=Math.imul(v^a.codePointAt(0),16777619);return v>>>0;};
const gameKeys=['use','never','radar','film','pair','retry','refill','drop'];
const alive=r=>r.phase==='running';
function indexSites(model,course){
 const map=new Map();
 for(const p of Object.values(course.sites)){
  const pad=model.ctx.pieces.get(p.support);
  const radius=pad?Math.min(180,Math.max(60,Math.min(pad.maxX-pad.minX,pad.maxZ-pad.minZ)*.36)):78;
  let list=map.get(p.support);if(!list)map.set(p.support,list=[]);
  list.push({p,radius});
 }
 return map;
}
function ringCrossing(r,before,now,v){
 if(now.grounded||before.x>=v.x||now.x<v.x)return false;
 const f=(v.x-before.x)/(now.x-before.x),y=before.y+(now.y-before.y)*f,z=before.z+(now.z-before.z)*f;
 return ((y-v.y)/v.ry)**2+((z-v.z)/v.rz)**2<=1;
}
export function createObjectives({world,level,adventure=null,activity}){
 const model=world.ratWorld,course=model.courses[level-1],plan=goalPlan(model,level),{mode}=plan;
 const index=indexSites(model,course);
 const scene=level===25?mysticStage(world):[23,24].includes(level)?canopyStage(world,level,adventure):[55,60].includes(level)?coinStage(world,level):level===9?templeDoors(world,activity):level===15?clockPassage(world):[12,13,14,91].includes(level)?iceStage(world,level):null;
 const flags=new Set(),rings=new Map();
 const order=[],pending=new Map(),side=new Set();
 for(const r of course.routes)if(!['primary','forward','survey','measured','connection','world-crossing','grid'].includes(r.role)){
  const main=new Set(course.routes.filter(p=>p.role==='primary').flatMap(p=>p.sites));
  for(const id of r.sites.slice(1,-1))if(!main.has(id))side.add(id.slice(8));
 }
 let racers,notify,observe,opened=false,clock=0,seed=0;
 const say=(r,kind,v)=>notify(r,kind,v);
 const score=(r,v={})=>{if(alive(r)&&!pending.has(r))pending.set(r,v);};
 const field=createField(plan,{say,score});
 function open(players,{log,visit,id,host}){
  if(opened)throw Error('A course objective belongs to one heat');
  opened=true;racers=players;notify=log;observe=visit;seed=pure(id+'@'+host);scene?.begin?.(seed,players,say,{id,host});
  for(const r of players.values()){
   if(!alive(r))continue;
   const goal={current:new Set(),entered:new Set(),ever:new Set(),pulse:new Set(),lap:0,step:0,
    previous:{},active:false,ascent:new Set(),zones:new Set(),switches:new Set(),wings:new Set(),
    assists:new Set(),now:null,ordinal:0,permit:null,exit:null,blocked:null};
   if(level===22){
    const k=(seed%3)+1;
    goal.permit=['gallery-'+(2+4*(k-1)),'gallery-'+(14+4*((k+1)%3))];
    goal.exit=['maze-west','maze-east','maze-end'][Math.floor(seed/3)%3];
   }
   r.goal=goal;scene?.init?.(r);order.push(r);field.add(r);
   adventure?.begin?.(r,{plan,world});
  }
  order.sort((a,b)=>a.number-b.number);
 }
 function movement(r,input){
  if(!r.goal)return input;
  const q=r.goal;
  if(level===21&&input.never&&!q.previous.never){
   q.active=!q.active;say(r,'neverbrake',{active:q.active});
  }
  if(!q.active)return input;
  if(input.stick?.strength)q.lastStick=input.stick;
  if(input.left||input.right||input.forward||input.backward)q.lastStick=null;
  const pressed=input.left||input.right||input.forward||input.backward||input.stick?.strength;
  return {...input,...(!pressed?q.lastStick?{stick:q.lastStick}:{right:true}:{}),clutch:false};
 }
 function site(r,name){
  if(!r.mission.seen.includes(name))observe(r,'site',{site:name});
 }
 function entered(r,k){
  const g=r.goal;
  if(side.has(k))site(r,'side');
  if(level===5&&/^bank-/.test(k))site(r,'launch');
  if(level===7){
   if(k.startsWith('scaffold-'))site(r,'scaffold');
   if(/^quay-[1-6]$/.test(k))site(r,'beach');
  }
  if(level===29){
   if(k.startsWith('fast-'))site(r,'fast');
   if(k==='slow-control'||k==='slower-control'||k.startsWith('slow-'))site(r,'slow');
  }
  if(level===1&&k==='cut-land')site(r,'side');
  if(level===93&&plan.contacts.slice(0,3).includes(k)&&!flags.has(k)){
   flags.add(k);say(r,'shared-switch',{key:k,open:flags.size===3});
  }
  if(level===53&&k.startsWith('switch-')&&!flags.has(k)){
   flags.add(k);say(r,'tower-switch',{key:k});
  }
  if(level===25&&plan.contacts.includes(k)){
   if(k.startsWith('port-')&&r.portal.credit!==k)return;
   if(!g.zones.has(k)){g.zones.add(k);say(r,'paired-contact',{key:k,visited:g.zones.size});}
   if(g.zones.size===10)score(r);
  }
  if(level===38){
   if(k==='summit-1'&&g.step===0)g.step=1;
   else if(k==='summit-2'&&g.step===1)g.step=2;
   else if(g.step===2&&['north-test','east-test','south-test'].includes(k))g.ascent.add(k);
   else if(k==='summit-3'&&g.step===2&&g.ascent.size===3)g.step=3;
   else if(k==='summit-4'&&g.step===3){g.step=4;score(r);}
   if(plan.contacts.includes(k))say(r,'summit',{at:k,summits:g.step,sections:g.ascent.size});
  }
  if(level===39){
   const entry=plan.contacts.slice(0,6);
   if(entry[g.step]===k)g.step++;
   if(g.step===6&&k.endsWith('-door')&&plan.contacts.includes(k)){
    g.wings.add(k);say(r,'wing',{key:k,total:g.wings.size});
   }
   if(k==='yard'&&g.wings.size===4)g.permit=true;
   if(k==='exit'&&g.permit)score(r);
  }
  if(level===28){
   const match=plan.contacts.indexOf(k);
   if(match>=0&&match===g.step){
    if(!rings.has(k)){
     rings.set(k,r.owner);r.bank+=5;say(r,'ring-bonus',{target:k,bonus:5});
    }
    g.step++;say(r,'target',{number:g.step});
    if(g.step===6)score(r);
   }else if(match>g.step)say(r,'target-denied',{need:g.step+1});
  }
  if(level===22){
   if(k===g.permit[g.step]){
    g.step++;
    if(g.ever.has('crypt')&&g.step===1)g.permit[1]='gallery-22';
    say(r,'rotate',{reached:k,need:g.permit[g.step]??g.exit});
   }else if(g.step===2&&k===g.exit)score(r);
  }
  if(mode==='duel'&&k==='finish'&&!plan.steps[g.step]?.includes(k))say(r,'spiral-incomplete',{next:plan.steps[g.step]});
  if((mode==='path'||mode==='duel')&&plan.steps[g.step]?.includes(k)){
   if(scene?.allow&&!scene.allow(r,k,say))return;
   g.step++;say(r,'passage',{key:k,step:g.step,lap:g.lap+1});
   if(g.step===plan.steps.length){
    g.lap++;
    if(mode==='duel')return;
    if(g.lap===plan.laps){
     if(level===21){
      const rival=order.find(p=>p!==r&&p.owner===r.rival);
      if(rival&&alive(rival)&&rival.goal.now&&!pending.has(rival))observe(r,'rival-defeated');
     }
     score(r,{neverbrake:g.active,exhibition:plan.exhibition});
    }else{g.step=0;say(r,'lap',{completed:g.lap});}
   }
  }
 }
 function step(r,{before,now,input,floor,clock:t}){
  const g=r.goal;if(!g)return;
  clock=t;g.now=now;
  scene?.step?.(r,input,say,t);
  g.pulse.clear();g.entered.clear();
  for(const k of gameKeys){
   if(input[k]&&!g.previous[k])g.pulse.add(k);
   g.previous[k]=!!input[k];
  }
  const old=g.current;g.current=new Set();
  for(const {p,radius} of index.get(floor?.support)??[]){
   const shift=scene?.map?.ratWorld.movement.index.get(p.support);
   const point=shift?{...p,x:p.x+shift.x,y:p.y+shift.y,z:p.z+shift.z}:mode==='vessel'&&['stern','deck','bow','coupling'].includes(p.id.slice(8))?{...p,x:p.x+field.sail.distance}:p;
   if(!touching(now,point,radius))continue;
   const k=p.id.slice(8);
   g.current.add(k);
   if(!old.has(k)){g.entered.add(k);g.ever.add(k);}
  }
  if(mode==='ring'&&ringCrossing(r,before,now,course.volumes[0])){
   say(r,'airborne-ring',{at:[now.x,now.y,now.z]});score(r);
  }
 }
 function resolve({clock:t,finish,taken}){
  clock=t;
  for(const r of order){
   if(!alive(r))continue;
   for(const k of r.goal.entered)entered(r,k);
   adventure?.step?.(r,{world,order,clock:t,site,say,plan,side});
  }
  if(mode==='eyes'&&flags.size===3){
   for(const r of order)if(alive(r)&&r.goal.current.has('top'))score(r);
  }
  if(mode==='defense'){
   const open=['a','b'].some(k=>[2,7].every(i=>flags.has('switch-'+k+'-'+i)));
   const standing=order.filter(r=>alive(r)&&r.goal.current.has('platform'));
   if(open&&standing.length===1&&order.filter(alive).length===1){
    score(standing[0],{rehearsal:order.length===1});
   }
  }
  if(['flag','market','sudden','vessel','relay','endure','survival','team','elimination','duel'].includes(mode))
   field.tick(t,taken);
  for(const [r,v] of pending)finish(r,v);
  pending.clear();
 }
 function view(r){
  const g=r?.goal;
  if(!g)return {label:plan.description,targets:[]};
  let keys=[],label=plan.description;
  if(mode==='path'||mode==='duel'){
   keys=plan.steps[g.step]??[];
   if(plan.laps>1)label='Lap '+Math.min(g.lap+1,plan.laps)+' / '+plan.laps;
   else if(level===87)label='World crossings '+g.step+' / '+plan.steps.length;
   else if(level===21)label='Neverbrake '+(g.active?'active':'off')+' • '+(r.rival?'Rival '+r.rival:'Solo practice');
   else if(keys.length)label='Next   '+keys.map(short).join(' or ');
   if(level===87||level===89)label+=(r.fast?'   GO   '+(r.gear/8).toFixed(2)+'×':'   Precision');
  }else if(mode==='endure'){
   const radar=field.radar;
   if(radar&&clock-radar.t<360){
    const targets=radar.survivors.filter(p=>p.name!==r.owner);
    return {label:'Radar   '+radar.survivors.length+' alive   •   '+r.bank+' coins',targets};
   }
   label=r.bank+' coins   •   '+(r.bank>=5?'Map for radar':'Keep a reserve');
  }else if(mode==='ordered'){
   const c=world.sharedJungle;
   const next=c.checkpoints[r.gate];
   return {label:next?'Gate '+(r.gate+1)+'   '+r.bank+' / '+next.requiredCoins+' coins':'Cross the finish',
    targets:next?[next]:[{x:c.exit[0],y:c.exit[1],z:c.exit[2]}]};
  }else if(mode==='ring')return {label,targets:[course.volumes[0]]};
  else if(mode==='target')keys=plan.contacts.slice(g.step,g.step+1);
  else if(mode==='maze')keys=[g.permit[g.step]??g.exit];
  else if(mode==='pairs'){keys=plan.contacts.filter(k=>!g.zones.has(k));label='Cave and surface '+g.zones.size+' / 10';}
  else if(mode==='hills'){
   keys=g.step===2&&g.ascent.size<3?plan.contacts.slice(2,5).filter(k=>!g.ascent.has(k)):g.step<4?['summit-'+(g.step+1)]:[];
   label='Hills '+g.step+' / 4    Third hill '+g.ascent.size+' / 3';
  }else if(mode==='wings')keys=g.step<6?[plan.contacts[g.step]]:g.wings.size<4?plan.contacts.slice(6,10).filter(k=>!g.wings.has(k)):[g.permit?'exit':'yard'];
  else if(mode==='eyes'||mode==='defense'){
   keys=plan.contacts.slice(0,-1).filter(k=>!flags.has(k));
   if(!keys.length||mode==='defense'&&['a','b'].some(k=>[2,7].every(i=>flags.has('switch-'+k+'-'+i))))keys=[plan.contacts.at(-1)];
  }else if(mode==='market')keys=g.carried.length?['bank']:[...field.goods.keys()];
  else if(mode==='vessel'){
   const {sail}=field,d=course.sites.deck,targets=[{...d,x:d.x+sail.distance}];
   if(sail.opened<3&&clock>=sail.next)targets.push(course.sites['switch-site-'+sail.opened]);
   const aboard=clock<sail.departure,wait=Math.max(0,Math.ceil(((aboard?sail.departure:sail.next)-clock)/120));
   return {label:aboard?'Board now    '+wait+' s':sail.final?'Arrival':wait?'Underway    '+wait+' s':'Switch '+(sail.opened+1)+' open',targets};
  }
  else if(mode==='flag'){
   const f=field.flag;
   if(field.sets.size>1){
    const what=f.second?'Final flag':'First flag';
    if(f.carrier===r)label=what+'   •   Reach the peak';
    else if(f.carrier)return {label:what+'   •   Catch the rival',targets:[f.carrier.goal.now]};
    else label=what+(f.looseAt===null?'   •   Map to take at court':'   •   Recover the flag');
   }
   keys=[f.location??'peak'];
  }
  else if(mode==='relay'){
   const {advancing,turns}=field.relay;
   if(advancing!==null){
    const shaft=g.ever.has('spark'),forge=g.ever.has('forge');
    const line=shaft?['flint','ember']:forge?['furnace','crown']:[];
    const next=line.find(k=>!g.ever.has(k));
    keys=shaft||forge?[next??'summit']:['spark','forge'];
    label=shaft||forge?'Individual   •   '+(next??'summit'):'Choose the shaft or forge';
   }else{
    const done=turns.get(g.team)??0,other=turns.get(1-g.team)??0;
    keys=[plan.contacts[done+1]];
    label='Hand off '+Math.min(done+1,plan.relaySize)+' / '+plan.relaySize+
     (field.sets.size>1?'   •   Rivals '+other+' / '+plan.relaySize:'');
   }
  }
  else if(mode==='sudden')label=field.competition.sudden?'Sudden death • 10 coins':'Collect 10,000 coins';
  return {label:scene?.label?.(r)??label,targets:scene?.directions?.(r)??keys.filter(Boolean).flatMap(k=>{
   const p=course.sites[k],d=scene?.map?.ratWorld.movement.index.get(p.support);
   return !d?[p]:d.visible?[{...p,x:p.x+d.x,y:p.y+d.y,z:p.z+d.z}]:[];
  })};
 }
 return {plan,scene,open,movement,step,resolve,view,field,flags,rings,side,
  after(r){scene?.settle?.(r);adventure?.end?.(r,{world,clock,plan});}};
}
