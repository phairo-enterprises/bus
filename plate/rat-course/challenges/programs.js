// Table-driven per-entry scripts. The same MAX step still owns all contact,
// displacement, gravity, heading samples, gear selection and dash admission.
// No script writes x, y or z, spawns a new body or increases input permissions.
import {PLATE_HZ as H,PLATE_SCALE as S,compileMovement,MOVEMENT_COMPONENTS} from '../../plate-movement.js';
import {platesAtFixed,plateFloorAtFixed} from '../../tectonic-plates.js';
import {plain,profile,dawnChoice} from './specimens.js';
import {isExhibition} from './missions.js';
import {transformation} from './balls.js';
const stock=compileMovement(MOVEMENT_COMPONENTS.gravy);
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const speed=b=>Math.hypot(b.vx,b.vz)/S;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)/S;
const feet=b=>({x:b.x/S,y:b.y/S,z:b.z/S});
const alive=r=>r.phase==='running';
const pacePlans=new Map();
const fluidMaps=new WeakMap();
const glideRates={fly:.16,bat:.29,ultra:.39,sail:.55,beetle:.48};
export function supplies(){return {surge:0,items:0,supers:0,travel:0};}

// The scripting interface accepts an earned shape only from the same
// profile that earned it. Sparkle and Shadow use visual copies. Camera keeps
// its own stats. Tech's prize uses the whole home component.
export function outfit({ball,shape=null,state={},bag=supplies(),level,service=null}){
 let base=profile(ball);
 if(!base||!Number.isInteger(level)||level<1||level>100)return null;
 let effect=base,paint=base,stats=base;
 if(base.kind==='dawn'){
  effect=dawnChoice(level,service);if(!effect)return null;
  paint=stats=effect;
 }else if(shape){
  const paid=transformation({forms:state.forms??{}},base.name,shape);
  if(!paid)return null;
  paint=profile(paid.name);
  if(paid.policy==='retain-camera-stats')effect=paint;
  else if(paid.policy==='homeball')stats=effect=paint;
 }
 if(base.kind==='monkey'&&!state.monkey)return null;
 return {base,effect,paint,stats,bag,unlocked:!!(stats.level&&state.forms?.['home/'+stats.level]==='unlocked')};
}
function arm(entry,owner,notify){
 const {base,effect,paint,stats,bag,unlocked}=entry;
 const kit={
  base,effect,paint,stats,bag,unlocked,clock:0,near:[],silenced:false,pace:stats.pace,leap:stats.leap,
  speed:0,range:0,last:null,held:0,gliding:false,lift:0,nextWing:0,winding:0,used:0,
  boost:0,hit:0,active:0,coast:0,cooldown:0,shape:null,charge:0,slide:0,step:0,
  transfer:0,loss:0,draft:0,rise:0,stored:0,contact:false,hurdle:0,trail:[],ticker:'',
  notify:(k,d={})=>notify(owner,k,d)
 };
 if(base.kind!=='light'&&bag.items){
  kit.boost=bag.items*H;kit.notify('stored-items',{used:bag.items});bag.items=0;
 }
 return kit;
}
const kind=r=>r.kit&&!r.kit.silenced?r.kit.effect.kind:'stock';
export function shuntAmount(a,b,say){
 const from=kind(a),to=kind(b);
 if(from==='dough'||to==='dough'||to==='cloud'||b.kit?.shape){
  say(a,'absorbed',{against:b.owner,source:from,target:to});return 0;
 }
 if(to==='shield'){b.kit.hit=H;say(b,'shield-outline');}
 if(from==='crunch'&&to!=='crunch'){
  const dx=b.body.x-a.body.x,dz=b.body.z-a.body.z;
  const dot=a.body.dashX*dx+a.body.dashZ*dz;
  if(dot>Math.hypot(dx,dz)*724)return 3;
 }
 return 2;
}
export function reachBody(r){return kind(r)==='giant'?23:16;}
function program(kit,pace,leap){
 // Interleave adjacent eighth-steps without losing the signed residue in
 // the native gearbox. Fractions stay local to this participant.
 const ratio=clamp(Math.round(pace*100)*8,10000,320000);
 kit.carry=(kit.carry??0)+ratio;
 const gear=Math.floor(kit.carry/10000);kit.carry-=gear*10000;
 const rise=Math.round(stock.leap*leap/100);
 if(gear===8&&rise===stock.leap)return stock;
 const key=gear*1000000+rise;
 if(!pacePlans.has(key))pacePlans.set(key,Object.freeze({...stock,paceEighths:gear,leap:rise}));
 return pacePlans.get(key);
}
function fluidView(map,rate=1,radius=16){
 if(rate===1&&radius===16)return map;
 let layers=fluidMaps.get(map);if(!layers)fluidMaps.set(map,layers=new Map());
 const key=rate+'/'+radius;
 if(!layers.has(key)){
  const water=map.space.gravityFluid;
  const gravityFluid=water?{...water,acceleration:Math.round((water.acceleration??stock.gravity)*rate)}:water;
  layers.set(key,{...map,space:{...map.space,radius,gravityFluid}});
 }
 return layers.get(key);
}
function edgeAhead(b,map){
 const v=Math.hypot(b.vx,b.vz);if(v<.4*S)return false;
 const reach=map.space.radius+4+v/S;
 const x=b.x+Math.round(b.vx*S*reach/v),z=b.z+Math.round(b.vz*S*reach/v);
 for(const p of platesAtFixed(map,x,z,S)){
  const lift=(b.y-plateFloorAtFixed(p,x,z,S))/S;
  if(lift>1&&lift<=62)return true;
 }
 return false;
}
function silence(list){
 for(const r of list){
  const k=r.kit;if(!k)continue;
  k.near=[];k.silenced=false;k.transfer=k.loss=k.draft=0;
  k.rank=1;
  for(const v of list){
   if(r===v)continue;
   const d=distance(r.body,v.body);
   if(v.gate>r.gate||v.gate===r.gate&&((v.goal?.step??0)>(r.goal?.step??0)||
     v.goal?.step===r.goal?.step&&v.body.z>r.body.z))k.rank++;
   if(d>360)continue;
   if(d<145&&v.kit?.effect.kind==='nuke'&&k.effect.kind!=='nuke')k.silenced=true;
   k.near.push({v,d});
  }
 }
 for(const r of list){
  const k=r.kit;if(!k||k.silenced)continue;
  for(const {v,d} of k.near){
   if(d>12){
    const towards=((v.body.x-r.body.x)*r.body.vx+(v.body.z-r.body.z)*r.body.vz)/(S*S*d);
    if(towards>speed(r.body)*.96&&Math.abs(v.body.y-r.body.y)<42*S)
     k.draft=Math.max(k.draft,(1-d/360)*5*(kind(r)==='wedge'?.8:1));
   }
   if(kind(r)==='fear'&&d<200&&kind(v)!=='nuke'){
    const fraction=Math.min(.5,(1-d/200)*.22)*(k.base.kind==='camera'?.5:1);
    const value=(v.kit?.stats.pace??100)*fraction;
    k.transfer=Math.min(50,k.transfer+value);
    if(v.kit)v.kit.loss=Math.max(v.kit.loss,value);
   }
   if(kind(r)==='slime'&&k.rank>5&&d<200){
    const value=clamp((k.rank-5)*1.25,0,20)*(1-d/200);
    k.loss=Math.max(k.loss,value);
    if(v.kit)v.kit.transfer=Math.min(50,v.kit.transfer+value);
   }
  }
 }
}
function change(k,input){
 if(k.base.kind!=='shame')return false;
 if(input.cancelShape&&k.shape){k.shape=null;k.notify('shape-cancelled');}
 const target=profile(input.shift);
 if(!k.shape&&target&&(target.id===81||!['monkey','dawn','nuke'].includes(target.kind))&&target.id>0){
  k.shape={target,remaining:10*H};k.notify('shape-start',{id:target.id});
 }
 if(!k.shape)return false;
 if(!--k.shape.remaining){
  k.effect=k.paint=k.shape.target;k.stats=k.effect.id===81?k.base:plain;
  k.notify('shape-complete',{id:k.effect.id});k.shape=null;
 }
 return true;
}
function approachWind(r,clock){
 // Proposed wind over the high open meadows. Drop into a crack for shelter.
 if(r.physical!==17||/crack|hole|low|cover/.test(r.support))return 0;
 const phases=[0,1,2,2,1,0,-1,-2,-2,-1];
 const strength=phases[Math.floor(clock/(H*2))%phases.length];
 return strength*(kind(r)==='cloud'?1.8:kind(r)==='cotton'?.45:1);
}
function steerWind(input,basis,push){
 if(!push)return input;
 const stick=input.stick;
 let x=stick?stick.x*stick.strength/1024:((+!!input.right)-(+!!input.left))*1024;
 let z=stick?stick.z*stick.strength/1024:((+!!input.backward)-(+!!input.forward))*1024;
 x+=push*132*basis.rightX/1024;z-=push*132*basis.rightZ/1024;
 const len=Math.hypot(x,z);
 return {...input,left:false,right:false,forward:false,backward:false,
  stick:len<1?null:{x:Math.round(x*1024/len),z:Math.round(z*1024/len),strength:Math.round(Math.min(len,1024))}};
}

const directed=i=>i.left||i.right||i.forward||i.backward||i.stick?.strength>0;
function rolling(k,b){
 if(k.last){
  const [x,z]=k.last,v=Math.hypot(x,z)*Math.hypot(b.vx,b.vz);
  if(v>0){
   const dot=(x*b.vx+z*b.vz)/v;
   const turn=Math.acos(clamp(dot,-1,1));
   k.held=dot>.999?k.held+1:0;
   k.curve=Math.max(0,(k.curve??0)*.983+turn);
   if(!b.grounded)k.spin=(k.spin??0)+turn;
  }else k.held=k.curve=0;
 }
 k.last=[b.vx,b.vz];
}
function drive(r,map,input,basis,t){
 const k=r.kit,b=r.body;
 k.clock=t;k.gliding=false;k.ticker='';k.speed=speed(b);
 k.wasGround=b.grounded;k.prior=feet(b);k.priorSpeed=k.speed;
 rolling(k,b);
 const changing=change(k,input),name=kind(r);
 if(changing||k.silenced){
  k.ticker=changing?'Changing   '+Math.ceil((k.shape?.remaining??0)/H)+'s':'Inside Nukeball range';
  k.pace=100;k.leap=100;
  return {map,plan:stock,input:changing?{}:input,outcome:{}};
 }
 let control=steerWind(input,basis,approachWind(r,t));
 const bag=k.bag;
 let rate=1,pace=k.stats.pace,leap=k.stats.leap;
 // A lighter copied Chainsaw can cling only briefly.
 if(name==='chainsaw'&&k.contact&&!b.grounded){
  if(control.jump&&k.heldWall<4){
   b.vy=Math.min(b.vy,-Math.round(stock.leap*(k.base.kind==='camera'?.35:.85)));
   k.notify('wall-release');
  }else if(control.jumpHeld&&k.heldWall<(k.base.kind==='camera'?12:90)){
   b.vy=0;rate=.06;pace=20;k.ticker='Cling';
  }
 }
 if(name==='lope'&&!control.dive&&!control.diveHeld){
  if(k.speed<1.6)pace*=1+[.09,-.18,.07,-.11][Math.floor(t/9)%4];
  if(k.speed>=1.6&&b.grounded&&t>=k.hurdle&&!control.jump){
   control={...control,jump:true};leap=25;k.hurdle=t+52;k.notify('lope');
  }
 }
 if(name==='lope'&&(control.dive||control.diveHeld)&&!b.grounded&&t<k.hurdle)b.vy=Math.max(b.vy,S);
 if(name==='hurdle'&&b.grounded&&directed(control)&&!control.jump&&t>=k.hurdle&&edgeAhead(b,map)){
  control={...control,jump:true};k.hurdle=t+45;leap=78;k.notify('hurdle');
 }
 if(name==='straight')pace+=Math.min(15,k.held/18);
 if(name==='rest'){
  if(k.speed<.04&&b.grounded&&!directed(control))k.charge++;
  else if(k.charge){if(k.charge>=H)k.boost=72;k.charge=0;}
 }
 if(name==='turn'&&k.curve>1.1&&k.speed>1){k.curve=0;k.boost=48;}
 if(name==='bank'){
  if(control.clutch&&k.rise<0)k.slide++;
  else if(!control.clutch){if(k.slide>16)k.boost=95;k.slide=0;}
 }
 if(name==='crest'&&k.rise>0&&control.jump)leap+=7;
 if(name==='slime'&&k.rank>1)pace+=clamp((k.rank-1)*3,8,30);
 if(name==='slime'&&k.rank===1&&k.near.length)pace*=.84;
 if(name==='giant')rate=1.21;
 if(name==='jump'&&control.superJump&&bag.supers>0&&t>=k.cooldown&&b.grounded){
  control={...control,jump:true};leap=166;bag.supers--;k.cooldown=t+10*H;
  k.notify('super-jump',{left:bag.supers,ready:k.cooldown});
 }
 if(control.surge&&bag.surge&&name!=='storm'){
  k.boost+=bag.surge;bag.surge=0;k.notify('surge',{ticks:k.boost});
 }
 if(name==='cord'){
  const connected=k.used<5200;
  if(connected){pace+=36;leap+=22;}
  if(b.grounded&&k.speed<.02&&k.used>0&&r.goal?.current.size){
   k.winding++;
   const needed=Math.ceil(k.used/24);
   if(k.winding>=needed){k.winding=k.used=0;k.notify('plug');}
   else k.ticker='Rewind   '+Math.ceil((needed-k.winding)/H)+'s';
  }else k.winding=0;
  if(!k.ticker)k.ticker=connected?'Cord   '+Math.ceil(5200-k.used):'Find a plug';
 }
 if(Object.hasOwn(glideRates,name)&&!b.grounded&&!control.dive&&!control.diveHeld){
  if(name==='beetle'&&control.jumpHeld&&t>=k.nextWing&&b.vy>=0){
   k.lift=2*H;k.nextWing=t+12*H;k.notify('wings',{until:t+2*H,ready:k.nextWing});
  }
  if(k.lift>0){
   b.vy=0;rate=0;k.gliding=true;k.lift--;
  }else if(control.jumpHeld&&b.vy>=0){
   rate=glideRates[name];k.gliding=true;b.vy=Math.min(b.vy,Math.round(S*8*rate));
  }
  if(k.gliding)k.ticker=k.lift?'Wings   '+Math.ceil(k.lift/H)+'s':'Gliding';
 }else k.lift=0;
 if(k.unlocked){
  if(k.contact||k.rise<-.15||k.near.some(p=>p.d<34))k.stored=Math.max(k.stored,k.speed);
  if(k.stored&&directed(control)&&k.speed>1.4)
   pace=Math.max(pace,k.stored/2.25*100);
  if(k.speed<.12&&!directed(control))k.stored=0;
 }
 if(k.boost>0){pace+=23;k.boost--;if(!k.ticker)k.ticker='Boost   '+Math.ceil(k.boost/H)+'s';}
 pace+=k.transfer-k.loss+k.draft;
 leap+=.45*(k.transfer-k.loss);
 k.pace=clamp(pace,20,400);k.leap=clamp(leap,35,200);
 if(name==='lope'&&leap===25)k.leap=25;
 return {map:fluidView(map,rate,reachBody(r)),input:control,plan:program(k,k.pace,k.leap),outcome:{}};
}
function advanced(r,frame){
 const k=r.kit;if(!k)return;
 const b=r.body,t=k.clock,now=feet(b),name=kind(r);
 k.contact=!!frame.outcome.contact;k.heldWall=k.contact?k.heldWall+1:0;
 k.rise=k.prior.y-now.y;
 const d=Math.hypot(k.prior.x-now.x,k.prior.z-now.z,k.rise);
 k.range+=d;
 if(name==='cord')k.used+=d;
 if(name==='storm'){
  k.bag.travel+=d;
  if(k.bag.travel>=320){
   k.bag.travel-=320;k.bag.surge=Math.min(6*H,k.bag.surge+H/2);
  }
  k.ticker='Stored surge   '+(k.bag.surge/H).toFixed(1)+'s';
 }
 if(name==='trick'&&k.contact&&!k.wasGround){
  k.boost=0;k.crash=true;k.notify('trick-crash');
 }
 if(b.grounded){
  k.gliding=false;k.lift=0;
  if(!k.wasGround&&name==='trick'&&k.spin>.95&&!k.crash){
   k.boost=H;k.notify('trick-landed');
  }
  k.crash=false;k.spin=0;
 }
 if(name==='fur'&&t%14===1&&d>.02){
  k.trail.push({...now,t});if(k.trail.length>20)k.trail.shift();
 }
 if(k.hit>0)k.hit--;
 if(name==='tech'){
  const v=frame.input,dir=v.stick?Math.round(v.stick.x)+'/'+Math.round(v.stick.z):
   [v.left?'L':'',v.right?'R':'',v.forward?'F':'',v.backward?'B':''].join('')||'–';
  k.ticker='T '+t+'   '+dir+(v.jump?' J':'')+(v.dash?' D':'')+'   v '+speed(b).toFixed(2)+
   '   '+(k.contact?'Hit':b.grounded?'Floor':'Air')+'   Local';
 }
 if((name==='fear'||name==='slime')&&!k.ticker)
  k.ticker='Borrowed '+Math.round(k.transfer)+'%   Shared '+Math.round(k.loss)+'%';
}
export function ballPrograms(notify){
 let active=[],installed=false;
 function open(players){
  const present=[...players.values()].filter(alive);
  installed=present.some(r=>r.equipment);
  if(!installed)return;
  active=present;
  for(const r of active){
   r.kit=arm(r.equipment??outfit({ball:'Gravy',level:r.level}),r,notify);
   r.kit.heldWall=0;
  }
 }
 return {open,drive,advanced,get installed(){return installed;},
  begin(){if(installed)silence(active.filter(alive));},
  pickup(r){
   if(kind(r)==='light'){
    r.kit.bag.items++;r.kit.notify('item-stored',{count:r.kit.bag.items});
   }
  },
  award(r){
   if(kind(r)==='jump'&&r.place===1&&!isExhibition(r.level)){
    const bag=r.kit.bag;bag.supers=Math.min(10,bag.supers+1);
    r.kit.notify('super-earned',{count:bag.supers});
   }
  }
 };
}
export function ballView(r){
 const k=r?.kit;if(!k)return null;
 return {number:k.paint.id,name:k.paint.name,shape:k.shape?.target.name,draft:k.paint.draft,base:k.base.name,
  effect:kind(r),pace:k.pace,leap:k.leap,frame:k.clock,trail:k.trail,shield:k.hit>0,gliding:k.gliding,
  boost:k.boost,ticker:k.ticker,suppressed:k.silenced,contact:k.contact,film:r.goal?.film,
  radius:reachBody(r),direction:Math.atan2(r.body.vx,r.body.vz)};
}
