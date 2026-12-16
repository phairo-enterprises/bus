// Per-cabinet, volatile rehearsal only. No account, network, food, title,
// history or wallet writes. A selector change cannot issue a finish.
import {isExhibition,missionState,offerMissions,settleMission,cashOut,dropMission,recoverStake,shadowResult,journey} from './missions.js';
import {trialAtlas,rotatingPool,reelRack} from './trials.js';
import {shadowSkins,missionBalls,names,transformation} from './balls.js';
import {profile} from './specimens.js';
import {outfit,supplies} from './programs.js';
import {PLATE_SCALE as S} from '../../plate-movement.js';
import {occupiesStartingBlock} from '../../jungle-lineup.js';
import {createJungleMonkey} from '../../jungle-monkey.js';
import {registration} from './registration.js';
import {houses} from './houses.js';

const xyz=b=>({x:b.x/S,y:b.y/S,z:b.z/S,grounded:b.grounded});
const close=(p,q,d=22)=>p&&q&&Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z)<=d;
const phases=['finished','void','eliminated','forfeit','retired'];
export function claimField(){return {prizes:[],film:[],records:[],league:houses()};}

export function practiceBook(world,{owner='You',shared=claimField(),state=missionState(),random=Math.random,service=null}={}){
 const model=world.ratWorld,atlas=trialAtlas(model),s=state;
 const league=shared.league??=houses();
 league.follow(owner,s);
 s.skyway??={available:0,active:false,finishes:0};
 const notices=[],runs=[],closed=new Set(),film=reelRack(),picked=new Set();
 const spotlight=atlas[Math.max(0,Math.min(99,Math.floor(random()*100)))].at;
 const camera=model.ctx.sites.get(spotlight);
 const tunnels=new Set(),mouths=new Map();
 const mark=p=>{if(!mouths.has(p.support))mouths.set(p.support,[]);mouths.get(p.support).push(p);};
 for(const c of model.courses){
  for(const r of c.routes){
   if(!/tunnel|tube|portal|warp/.test(r.role+' '+r.id))continue;
   for(const e of r.transitions)if(e.via?.startsWith(c.id+'-'))tunnels.add(e.via);
   for(const id of r.sites.slice(1,-1))mark(model.ctx.sites.get(id));
  }
  for(const p of Object.values(c.sites))if(/tunnel|tube|port-[0-9]|warp/.test(p.id))mark(p);
 }
 let serial=0,contract=null,ball='Gravy',spendRetry=false,settlement=null,road=null;
 const bag=supplies();
 let preview=null;
 function available(id,level,shape=null){
  return !current()&&!!outfit({ball:id,shape,state:s,level,bag,service});
 }
 function shapes(id){
  const d=profile(id);
  return d?names.filter(name=>transformation(s,d.name,name)):[];
 }
 function tryBall(id,level,shape=null){
  if(!available(id,level,shape))return false;
  const d=profile(id);ball=d.name;preview={id:d.id,shape};return true;
 }
 function equipment(level){
  if(!preview)return null;
  const fitted=outfit({ball:preview.id,shape:preview.shape,state:s,bag,level,service});
  if(!fitted){ball='Gravy';preview=null;notice('locked','This ball is unavailable on the selected course. Gravy restored.');}
  return fitted;
 }
 const notice=(kind,text,detail)=>{notices.push({kind,text,detail});return kind;};
 const offer=id=>s.active?.offers.find(c=>c.id===id&&!s.active.cleared.includes(id));
 const current=()=>offer(contract);
 function select(id){
  const c=offer(id);if(!c)return false;
  contract=id;ball=c.ball;preview=null;settlement=null;
  notice('attempt',c.text,c.id);return true;
 }
 function changeBall(name){
  if(!missionBalls.includes(name))return false;
  if(current()&&current().ball!==name)return false;
  ball=name;preview=null;return true;
 }
 function cancelSelection(){contract=null;settlement=null;ball='Gravy';preview=null;}
 function risk(level){
  if(!s.active?.sealedBy||level<s.active.origin||level>100||!Number.isInteger(level)||isExhibition(level))return false;
  contract=null;settlement=level;
  notice('closing',level===s.active.origin?'Return and win at the origin.':'Reach the registration on foot without tunnels.');return true;
 }
 function lose(r,why){
  const p=r.goal?.safe??xyz(r.body);
  const lot=dropMission(s,r.host+'/'+r.id+'/'+owner,p);
  if(lot?.items.length)shared.prizes.push(lot);
  league.mission(owner,false);
  cancelSelection();
  notice('lost','Stakes dropped. Another mission can recover them.',{why,at:p,count:lot?.items.length??0});
 }
 function begin(r){
  if(r.owner!==owner)return;
  const c=current();
  r.attempt=c&&(c.key==='crazy'||c.level===r.level)?c:null;
  r.closing=settlement===r.level;
  if(r.level===1&&world.sharedJungle.monkey){
   r.tree=createJungleMonkey(!!s.monkey,()=>{s.monkey=true;notice('monkey','Monkey Ball unlocked in this session.');},r.equipment?.base.kind==='monkey');
  }
  r.goal.safe=xyz(r.body);r.goal.trialTags=new Set();r.goal.departed=false;
  if(r.attempt){
   league.mission(owner,true);
   r.mission.requiredSkins=shadowSkins;r.mission.trial=r.attempt.id;
  }
 }
 function collect(r,g,say){
  const feet=g.now;if(!feet.grounded)return;
  g.safe=feet;
  if(!s.cameraFound&&close(feet,camera,72)){
   s.cameraFound=true;s.cameraFoundAt=r.id;notice('found-camera','Camera Ball found. Take first place to keep it.');
   say(r,'camera-found',{key:spotlight});
  }
  if(r.attempt)for(const lot of shared.prizes)if(recoverStake(s,lot,feet)){
   say(r,'recovered',{id:lot.lot});
   notice('recovered','Recovered prizes still need a closing win.');
  }
  for(const reel of shared.film)if((reel.by!==owner||reel.heat!==r.id)&&film.take(reel,feet))say(r,'loose-film',{remaining:reel.left});
  const spare=atlas[r.level-1].at,supply=model.ctx.sites.get(spare);
  if(close(feet,supply,110)&&!picked.has(r.id)&&film.load(feet)){
   picked.add(r.id);say(r,'reel',{stock:film.count});
  }
  if(film.loose.length)shared.film.push(...film.loose.splice(0).map(item=>({...item,by:owner,heat:r.id})));
 }
 function step(r,{site,say}){
  if(r.owner!==owner)return;
  const g=r.goal,c=r.attempt,m=r.mission;
  collect(r,g,say);
  if(r.tree){
   const course=world.sharedJungle;
   r.tree.contact(course,r.body);
   const view=r.tree.view(course,r.body);
   if(g.pulse.has('use')&&view.canUse&&(!view.phase||view.phase!=='owned'||!r.attempt&&m.ball==='Gravy')){
    r.tree.use(course,r.body);
    const fresh=r.tree.view(course,r.body);
    say(r,'monkey',{phase:fresh.phase,equipped:fresh.equipped});
   }
  }
  if(!c&&r.kit?.base.kind==='camera'&&g.pulse.has('film')&&film.use()){
   const mark={...xyz(r.body),tick:r.kit.clock,course:r.physical,entry:r.id};
   (s.reelMarks??=[]).push(mark);say(r,'recording',{...mark,left:film.count});
  }
  if(!c)return;
  const at=c.site&&model.ctx.sites.get(c.site),near=at&&close(g.now,at,135);
  if(c.key==='wooden'){
   if(near&&g.now.grounded){
    g.trialTags.add('contact');
    if(c.draft==='side'){site(r,'wood-clear');site(r,'side');}
   }
   if(near&&!g.now.grounded&&r.body.vy<0&&g.trialTags.has('contact'))site(r,'wood-clear');
  }
  if(c.key==='tech'&&near&&g.now.grounded){
   const speed=Math.hypot(r.body.vx,r.body.vz)/S;
   if(speed>=2)site(r,'fast-read');
   if(speed>.05&&speed<1.1&&m.seen.includes('fast-read'))site(r,'slow-read');
  }
  if(c.key==='camera'&&g.pulse.has('film')&&film.use()){
   say(r,'film',{stock:film.count,inFrame:!!near});
   if(near)site(r,'filmed');
  }
  if(c.key==='sparkle'&&g.pulse.has('pair')&&m.seen.includes('launch')){
   site(r,'pair');say(r,'paired',{target:c.target});
  }
 }
 function end(r,{plan}){
  if(r.owner!==owner||closed.has(r.id)||!phases.includes(r.phase))return;
  closed.add(r.id);
  const m=r.mission;
  runs.push({id:r.id,host:r.host,level:r.level,seat:r.number,place:r.place,ball:m.ball,phase:r.phase,
    contract:r.attempt?.id??null,practice:true});
  const exhibition=plan?.exhibition||isExhibition(r.level);
  if(!exhibition&&s.cameraFound&&m.won&&!s.cameraUnlocked){
   s.cameraUnlocked=true;notice('camera','Camera Ball unlocked in practice.');
  }
  const before=s.streak.length,stock=s.retries[r.level]??0;
  const completed=shadowResult(s,{...m,failed:!m.finished,earnedRetry:m.seen.includes('side')||m.reverse&&m.gate===3,retry:spendRetry});
  const used=stock>(s.retries[r.level]??0);
  spendRetry=false;
  // A stale exhibition selection must neither pay nor forfeit held prizes.
  if(exhibition&&(r.closing||r.attempt&&r.attempt.key!=='crazy')){
   cancelSelection();return;
  }
  if(r.closing){
   const result=cashOut(s,m);
   if(result){
    league.mission(owner,false);
    notice('payment',result.higherBonus?'Closing win and higher bonus.':'Closing win. Prizes collected in practice.',result);
    cancelSelection();
   }else lose(r,'Closing win missed');
   return;
  }
  if(r.attempt){
   if(r.attempt.key==='crazy'&&!completed){
    if(m.won||used){notice('streak','Shadow Ball   '+s.streak.length+' / 100'+(used?'   Retry spent':''));return;}
   }
   const status=settleMission(s,m,r.attempt.id);
   if(status==='held'){
    notice('held','Prize held. '+(s.active.sealedBy?'Win at the origin or walk to a higher race.':'Complete the finisher and win.'),r.attempt.id);
    cancelSelection();
   }else lose(r,status);
   return;
  }
  if(before&&!s.streak.length)notice('streak-ended','Consecutive Shadow wins ended.');
  if(!m.won||s.active||exhibition)return;
  const pack=offerMissions(s,m,rotatingPool(model,s));
  if(pack)notice('offers','Choose any mission. The finisher also requires first place.',pack.origin);
 }
 function depart(r,level){
  if(r?.owner!==owner||r.phase!=='finished'||!s.active?.sealedBy||level<=s.active.origin||!risk(level))return false;
  const target=registration(world,level);
  road={level,started:xyz(r.body),distance:0,last:xyz(r.body),actor:r.body,heat:r.id,number:null,target,blocked:false};
  return true;
 }
 function walk(body,floor){
  if(!road||road.actor!==body)return false;
  if(body.warpSequence){road.blocked=true;journey(s,'tunnel');return false;}
  const p=xyz(body),d=Math.hypot(p.x-road.last.x,p.z-road.last.z,p.y-road.last.y);
  if(d>96){road.blocked=true;journey(s,'tunnel');return false;}
  road.last=p;road.distance+=d;
  if(!floor||!p.grounded||road.blocked)return false;
  if(tunnels.has(floor.support)||/tunnel|tube|warp|portal/.test(floor.support)||mouths.get(floor.support)?.some(q=>close(p,q,84))){
   journey(s,'tunnel');road.blocked=true;notice('blocked','Tunnel taken. Only an origin win can close this set.');return false;
  }
  if(road.distance<1||body.vx||body.vz)return false;
  const spot=road.target.seats.find(seat=>seat.support===floor.support&&occupiesStartingBlock(world.space,seat,p));
  if(!spot||!journey(s,'road',road.level))return false;
  road.number=spot.number;notice('arrived','At the registered seat. A new win is still required.');return true;
 }
 function failRoad(r){if(!road)return;road=null;lose(r,'Lost the higher route');}
 function transfer(r){
  if(!road?.number||road.actor!==r.body||r.id!==road.heat||road.blocked)return null;
  const seat=road.target.seats[road.number-1];
  if(!occupiesStartingBlock(world.space,seat,xyz(r.body)))return null;
  const entry={body:r.body,number:seat.number,level:road.level};r.released=true;
  road=null;return entry;
 }
 function origin(){if(!s.active?.sealedBy)return false;road=null;return risk(s.active.origin);}
 const history=row=>shared.records.push({...row,practice:true});
 return {state:s,runs,shared,league,notices,film,owner,supplies:bag,shapes,tryBall,available,equipment,get preview(){return preview;},select,changeBall,cancelSelection,risk,begin,step,end,history,
  depart,walk,transfer,origin,failRoad,nextId:()=>owner+'-practice-'+(++serial),
  retry(){spendRetry=!spendRetry;return spendRetry;},
  get road(){return road;},get trying(){return current();},get closing(){return settlement;},
  get last(){return notices.at(-1)?.text??'';},get ball(){return ball;},get retrying(){return spendRetry;},
  get camera(){return s.cameraFound?null:camera;}};
}
