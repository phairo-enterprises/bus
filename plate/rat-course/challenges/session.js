// The World owns input, focus, surfaces and time. This module is loaded only
// for Trials and owns local attempts for one visit to that cabinet.
import {PLATE_SCALE as S,BASIS_SCALE as K} from '../../plate-movement.js';
import {districtAt} from '../atlas/walk.js';
import {directions} from '../atlas/directions.js';
import {createHeat} from './race.js';
import {createObjectives} from './objectives.js';
import {traffic} from './traffic.js';
import {practiceField} from './practice-field.js';
import {hasPace,paceSeat,forkName} from './pace.js';
import {practiceBook} from './practice.js';
import {ballView} from './programs.js';
import {desk} from './desk.js';
import {goalPlan} from './goals.js';
import {portrait} from './portrait.js';
import {profile} from './specimens.js';
import {challengeCues} from './cues.js';

const valid=n=>Number.isSafeInteger(n)&&n>=1&&n<=100;
const idx=n=>String(n).padStart(2,'0');
const here=b=>({x:b.x/S,y:b.y/S,z:b.z/S});
const hint={glass:'Use for a solid plan   •   Map for trial settings',
 solid:'Use to take the controls   •   Map for a seat or ball',
 avatar:'Use for first person   •   Map for actions',inside:'Map for actions and Back'};
export function openChallenges(world,host,bots=null){
 const {ratWorld:model}=world,{table}=model.atlas,book=practiceBook(world,bots?{owner:bots.name}:undefined),driver=book.owner;
 const inputs=new Map(),bases=new Map(),commands=new Set(),cues=challengeCues(model);
 const food={55:0,60:1};
 let openingSize=5,stake=0,canopyStake=0,selected=1,slot=1,pace=0,relayRace=false;
 const relayMode=()=>[92,96].includes(selected)&&slot===goalPlan(model,selected).relaySize;
 const fieldMode=()=>relayMode()?(relayRace?1:0):hasPace(selected)?(pace===2&&!forkName(selected)?1:pace):0;
 function fieldSize(){
  if(heat)return heat.players.size;
  if([1,100].includes(selected))return openingSize;
  if([92,96].includes(selected))return relayMode()?slot*(relayRace?2:1):1;
  if(selected===94)return 10;
  return fieldMode()||[21,32,91,95,99].includes(selected)?2:1;
 }
 let heat=null,field=null,adjacent=null,r=null,primed=false,ticks=0,roadRoute=null;
 const change=layer=>host.sync(r,heat,layer);
 const name=n=>idx(n)+'  '+table[n-1].area;
 function choose(n,layer='solid'){
  if(!valid(n)||r||book.closing&&book.closing!==n||
    book.trying&&book.trying.key!=='crazy'&&book.trying.level!==n)return false;
  selected=n;return change(layer);
 }
 function start(arrival){
  if(r&&!arrival||bots&&!bots.allowed())return false;
  const objectives=createObjectives({world,level:selected,adventure:book});
  const h=createHeat(world,{host:'cabinet-practice',id:book.nextId(),level:selected,
   history:book.history,objectives,practiceOnly:true,league:book.league});
  const equipment=book.equipment(selected),number=arrival?.number??bots?.seatFor(selected)??slot;
  // Named local bots bring only the single practice entry coin. The
  // existing cabinet selector always specifies a balance BEFORE the fee.
  const opening=bots?(h.rules.entryFee??0):stake;
  const entrant=h.enroll({owner:driver,number,body:arrival?.body,equipment,ball:book.ball,
   contract:book.trying?.id,rival:selected===21?bots?.rival??'Pace racer':null,
   carry:selected===1?opening:selected===23?canopyStake:0,snack:food[selected]??0});
  if(!entrant)return false;
  const next=bots?bots.lineUp(h,entrant):practiceField(h,entrant,openingSize,fieldMode());
  if(!next||!h.begin()||entrant.phase!=='running'||bots&&!bots.bind(h,entrant))return false;
  adjacent?.close();adjacent=traffic(h);
  heat=h;r=entrant;field=next;roadRoute=null;
  inputs.clear();bases.clear();commands.clear();ticks=0;primed=!bots;
  const b=r.body,forward=selected===1||selected===98||selected===40?r.seat.forward:null;
  const facing=table[selected-1].path.find(p=>Math.hypot(p.x-b.x/S,p.z-b.z/S)>10);
  const x=forward?.[0]??(facing?.x??b.x/S)-b.x/S,z=forward?.[2]??(facing?.z??b.z/S)-b.z/S;
  const d=Math.hypot(x,z);
  if(d>.01){b.lookX=Math.round(x/d*K);b.lookZ=Math.round(z/d*K);}
  return change(bots?'inside':'avatar');
 }
 function release(retire=false){
  if(!r)return true;
  if(book.road||r.phase==='running'&&!retire)return false;
  if(retire)heat.retire(r);
  adjacent?.close();adjacent=null;
  heat=null;r=null;field=null;slot=1;primed=false;ticks=0;roadRoute=null;commands.clear();
  return change('solid');
 }
 function close(){
  bots?.close();
  if(book.road)book.failRoad(r);
  if(r?.phase==='running')heat.retire(r);
  adjacent?.close();commands.clear();inputs.clear();bases.clear();
 }
 function walk(n){
  if(!r||!book.depart(r,n))return false;
  r.raiding=false;selected=n;primed=false;
  // The basin beneath the Jungle line and the tree root share one floor.
  // The gold trace leads to registration, never up the timed climbing route.
  const via=r.level===1&&n===23&&r.support===table[0].terminal.support?
   [table[0].terminal,model.ctx.sites.get('rat-001/low-finish'),table[22].entry]:null;
  const spot=here(r.body);
  roadRoute=directions(model,n,{spot,support:r.support,physical:r.physical,via});
  roadRoute.follow(spot,r.support);
  return change('avatar');
 }
 function action(k){
  if(r?.phase!=='running')return false;
  if(!host.active)change('avatar');
  commands.add(k);return true;
 }
 function commit(k,c){
  if(k==='raid'&&r&&heat.raid(r))return change('avatar');
  if(k==='resume')return !!r&&change(host.active?host.layer:'avatar');
  if(k==='transfer'){
   const entry=book.transfer(r);if(!entry)return false;
   selected=entry.level;return start(entry);
  }
  if(k==='origin'){
   if(!book.origin()||!release())return false;
   selected=book.closing;return change('solid');
  }
  if(k==='offer'){
   if(!release()||!book.select(c.id))return false;
   selected=c.level;return change('solid');
  }
  return k==='entry'&&start();
 }
 function advance(input,basis){
  if(bots&&r){
   const step=bots.advance(input,basis);
   if(!step)return false;
   if(step.enter){
    // Reuse voluntary retirement, trial selection and native enrollment.
    // An on-foot arrival must bring the same body onto the assigned block.
    if(book.road||book.closing||book.trying||!bots.allowed()||!release(true))return false;
    return choose(step.enter)&&start(step.arrival);
   }
   if(step.walk){
    // A spectator crossing the finish must not stop the other entrants.
    if(field.roster.some(p=>p.phase==='running')){
     inputs.delete(driver);bases.delete(driver);
     field.fill(inputs,ticks,bases);
     heat.advance(inputs,bases);adjacent?.advance();
    }
    ticks++;return true;
   }
   ({input,basis}=step);
  }
  if(!r||r.phase!=='running'&&!book.road&&!r.raiding||book.road?.number||book.road?.blocked)return false;
  if(primed&&!commands.size&&!Object.values(input).some(Boolean))return false;
  primed=false;
  for(const k of commands){
   if(k.startsWith('shift-'))input.shift=Number(k.slice(6));
   else if(k.startsWith('hour-'))input.hand=Number(k.slice(5));
   else input[k]=true;
  }
  commands.clear();
  if(book.road){
   const moved=heat.travel(r,input,basis);
   if(moved?.lost){book.failRoad(r);roadRoute=null;selected=r.level;}
   else if(moved){
    book.walk(r.body,moved.floor);
    roadRoute.follow(here(r.body),moved.floor?.support);
   }
  }else if(r.raiding)heat.travel(r,input,basis);
  else{
   inputs.set(driver,input);bases.set(driver,basis);field.fill(inputs,ticks,bases);
   heat.advance(inputs,bases);adjacent?.advance();
  }
  ticks++;return true;
 }
 function where(){
  return !r?null:districtAt(model,r.body,{support:r.support,area:r.physical});
 }
 function view({layer,id,actor,outside,pane,bodyView}){
  const plan=heat?.objectives.plan??goalPlan(model,selected);
  const objective=r?heat.objectives.view(r):null;
  const monkey=r?.tree?.view(world.sharedJungle,r.body);
  const equip=ballView(r),race=field?.roster??[],road=book.road;
  const guide=cues({heat,r,selected,book,roadRoute,objective,monkey,plan,primed,slot});
  if(bots&&r){
   const current=bots.status(false);
   guide.short=current.action+'   •   '+current.title;
   guide.message=guide.short;
   guide.hint='Map for games, pilot and actions';
   if(current.walking&&current.goal){guide.targets=[current.goal];guide.path=[current.goal];}
   actor={...actor,name:driver};
  }
  const ball=monkey?.equipped?'Monkey Ball':r?.mission.ball??book.ball;
  const style=equip??{number:profile(ball)?.id??0,frame:ticks};
  const visitors=[...adjacent?.active()??[],...heat?.objectives.scene?.visitors??[]].map(q=>
   ({...bodyView(q,outside),name:q.owner,visitor:q.level,nonRacer:q.nonRacer}));
  const racers=race.filter(p=>p.phase==='running').map(q=>({...bodyView(q,outside),name:q.owner,
   ally:r.goal.team!=null&&r.goal.team===q.goal.team}));
  return {walk:true,challenge:true,selected,layer,actor:r?.garage?bodyView(r.garage,outside):actor,
   outside,device:id,model,pane,level:r?.level??selected,district:where(),physical:r?.physical??null,
   support:r?.support,seat:r?.number??slot,gate:r?.gate??0,bank:r?.bank??0,taken:heat?.taken,
   fieldSize:fieldSize(),opponent:fieldMode(),branch:fieldMode()===2?forkName(selected):null,leader:heat?.order[0]??null,visitors,racers,
   ball,equipment:equip,monkey,portrait:(c,x,y,radius)=>portrait(c,style,x,y,radius),
   portal:r?.portal?heat.objectives.scene.signal(r):null,doors:r?.portal?heat.objectives.scene.doors(r):null,
   movement:heat?.map.ratWorld.movement,road:road?.level,coins:road?[]:heat?.rules.coins??[],
   phase:r?.phase,place:r?.place,ticks,primed,short:guide.short,message:guide.message,
   target:guide.targets[0],targets:guide.targets,plan:guide.path,hint:guide.hint??hint[layer]};
 }
 function caption(){
  const a=[name(selected)];
  if(r){
   if(r.level!==selected)a.push('Entry '+idx(r.level));
   if(where()!==selected)a.push(where()?'On '+idx(where()):'Air');
   if(r.level===1)a.push('Gates '+r.gate+'/3');
   if(heat.rules.coins.length)a.push(r.bank+' coins');
   if(r.place)a.push('Place '+r.place);
  }else a.push('Seat '+slot,book.ball);
  if(!book.road&&fieldSize()>1)a.push(fieldSize()+' racers');
  if(!book.road&&fieldMode()===2)a.push('Rival via '+forkName(selected));
  return a.join(' • ');
 }
 function display(state,actor,eye,v){
  const local=p=>p&&Math.abs(p.x-actor.x)<9000&&Math.abs(p.y-actor.y)<9000&&Math.abs(p.z-actor.z)<9000;
  const pickups=v.coins.filter(p=>!heat.taken.has(p.id)&&local(p));
  const markers=book.shared.prizes.filter(x=>!x.taken&&local(x.where)).map(x=>({id:x.lot,kind:'drop',...x.where}));
  for(const [i,reel] of book.shared.film.entries())if(!reel.taken&&local(reel.where))
   markers.push({id:'reel-'+i,kind:'loot',...reel.where});
  for(const [i,p] of v.targets.entries())if(local(p))markers.push({id:'goal-'+i,kind:'localRegion',x:p.x,y:p.y,z:p.z});
  if(local(book.camera))markers.push({...book.camera,id:'hidden-camera',kind:'loot'});
  for(const q of v.racers)if(local(q))markers.push({...q,id:'practice-'+q.name,kind:q.ally?'ratAlly':'ratRival'});
  for(const q of v.visitors)if(local(q))markers.push({...q,id:'passing-'+q.name,kind:'ratGuest'});
  if(r.level!==1)for(const p of pickups)markers.push({...p,kind:'ratCoin'});
  return {...state,map:heat.map,mapId:world.id,actor,nearDeviceId:null,arcadeRide:null,
   drivingBodies:null,peers:[],raceExteriorVisible:true,ratRaceActive:true,demoCamera:eye,markers,
   race:{gateIndex:r.gate,coins:r.bank,pickups},ratLens:v,tick:ticks,mapTick:ticks};
 }
 function panel(ctx,{resume,leave,exit},page='index',offset=0){
  const show=(key='index',at=0)=>panel(ctx,{resume,leave,exit},key,at);
  const item=trialKey;
  const select=n=>{if(choose(n))resume();};
  const rootBack=()=>host.back()?resume():leave();
  const choices=!r&&!book.closing&&(!book.trying||book.trying.key==='crazy');
  if(page==='sets'&&choices)return ctx.show({id:'rat-trial-groups',title:'Practice courses',
   description:book.trying?'Select the next Shadow Ball venue.':'Choose a level. Contacts and scoring are practice adaptations.',
   items:Array.from({length:10},(_,i)=>item('trials-'+i,(10*i+1)+'–'+(10*i+10),()=>show('numbers',10*i))),
   back:()=>show()});
  if(page==='numbers'&&choices)return ctx.show({id:'rat-trials-'+offset,title:'Levels '+(offset+1)+'–'+(offset+10),
   description:'The same 100 courses share the ground. Each race keeps its own pickups.',
   items:table.slice(offset,offset+10).map(t=>item('trial-'+t.number,name(t.number),()=>select(t.number),
    {pressed:t.number===selected,short:idx(t.number)+' '+t.area.slice(0,8)})),back:()=>show('sets')});
  if(page==='guide')return ctx.show({id:'rat-trial-guide',title:'Playing a trial',
   description:'Choose a course. Use or zoom for the solid plan, controls and first person. Gold points to the goal. Pink marks a rival and violet a visitor. Map opens actions. A qualifying win offers missions. Your results last until you leave the cabinet.',
   items:[item('return','Back to trials',()=>show())],back:()=>show()});
  if(page!=='index')return desk(page,offset,ctx,{show,item,r,heat,book,model,resume,
   commit(k,c){if(commit(k,c))resume();},selected,action,release,walk(n){if(walk(n))resume();},slot,
   pace:fieldMode(),rivalSeat:hasPace(selected)?paceSeat(selected,slot):null,
   branch:forkName(selected),relayRace,
   setPace(v){if(!r&&hasPace(selected)&&([0,1].includes(v)||v===2&&forkName(selected)))pace=v;},
   setRelay(v){if(!r&&relayMode())relayRace=!!v;},
   openingSize,stake,canopyStake,setCanopy(v){if(!r&&[0,5,10,25].includes(v))canopyStake=v;},
   bites:food[selected],setBites(v){if(!r&&Number.isInteger(v)&&v>=0&&v<=(selected===55?1:10))food[selected]=v;},
   setOpening(v,c){if(!r&&[1,5,100].includes(v)&&[0,25,50,75].includes(c)){openingSize=v;stake=c;}},
   setSlot(v){if(!r&&valid(v))slot=v;}});
  const {layer,active}=host,course=heat?.objectives.plan??goalPlan(model,selected);
  const act=active?'Resume':layer==='glass'?'Focus':r?'Resume':'Drive';
  const items=[item('focus',act+'   '+name(selected),()=>{if(!active)host.focus();resume();},{short:act})];
  if(layer==='avatar')items.push(item('eye','Enter first person',()=>{host.focus();resume();},{short:'Enter'}));
  if(choices)items.push(item('course','Select a trial 1–100',()=>show('sets'),{short:'Levels'}));
  items.push(item('control',r?'Actions and results':'Entry and controls',()=>show('control'),{short:r?'Actions':'Entry'}),
   item('missions','Secret missions',()=>show('missions'),{short:'Missions'}));
  if(!r)items.push(item('ball','Choose a practice ball',()=>show('balls'),{short:'Balls'}));
  if(r?.phase==='running'&&r.level===21)items.push(item('never','Neverbrake   '+(r.goal.active?'Turn off':'Activate'),
   ()=>{if(action('never'))resume();},{short:r.goal.active?'Brake':'Neverbrake'}));
  if(r&&r.phase!=='running'&&!book.road)items.push(item('release','Return to practice starts',()=>{release();show();},{short:'Starts'}));
  if(!r)items.push(item('practice','Return to the cabinet map',exit,{short:'Cabinet'}));
  items.push(item('guide','How to play',()=>show('guide'),{short:'Guide'}),
   item('back',layer==='glass'?'Leave the cabinet':'Back one layer',rootBack,{short:layer==='glass'?'Leave':'Back'}));
  const status=r?book.road?'On foot to '+name(book.road.level):r.phase==='running'?heat.objectives.view(r).label:
   book.last||r.phase:book.trying?.text??course.description;
  const order=heat?.order.length?'First   '+heat.order[0]+'   •   ':'';
  return ctx.show({id:'rat-trials',title:'Trials  •  '+caption(),
   description:order+status+'   •   '+(r?'Practice for this visit':course.notes),items,back:rootBack});
 }
 return {choose,advance,start,close,panel,display,view,caption,release,book,bots,
  toggleNeverbrake(){
   return !!bots?.allowed()&&selected===21&&bots.status(false).manual&&action('never');
  },
  get selected(){return selected;},get visitor(){return adjacent;},get r(){return r;}};
}

const keys={
 monkey:'Monkey',powers:'Powers',cruise:'Pace',never:'Neverbrake',portal:'Door',garage:'Garage',
 bite:'Bite',meal:'All bites',launch:'Launch',dial:'Clock',flag:'Flag',radar:'Radar',pair:'Pair',film:'Film',
 retry:'Retry',resume:'Resume',end:'Retire',arrive:'Register',walk:'Walk',ordinary:'Origin',raid:'Raid',
 again:'Starts',seat:'Seat',canopy:'Tree saves',reserve:'Skyway',snack:'Food',duel:'Opponents',
 opening:'Field',ball:'Ball',enter:'Drive',opportunities:'Missions',home:'Houses',archive:'History',
 stay:'Stay',retire:'Retire',free:'Deselect',collection:'Rewards',race:'Entry',pay:'Origin',higher:'Higher',
 attempt:'Accept',other:'Offers',wardrobe:'Trials',variants:'Variants',continue:'Resume',forms:'Forms',
 transform:'Transform',equip:'Use',return:'Back',items:'Items',none:'Back',unpaid:'Back',records:'Records',
 holder:'My house',payday:'Payout',prior:'Newer',more:'Older'
};
function trialKey(key,label,run,extra){
 const short=keys[key]??label.replace(/ +/g,' ').slice(0,12);
 return {id:'rat-'+key,label,run,short,...extra};
}
