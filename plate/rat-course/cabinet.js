// The existing cockpit or nearby upright owns the display. Only the lens
// receives controls during practice. It has no save, wallet or host API.
import {PLATE_SCALE as S,PLATE_HZ,BASIS_SCALE} from '../plate-movement.js';
import {eyeHeading,turnEye} from '../avatar-eye.js';
import {stationSeat} from '../arcade-district.js';
import {cabinetScreenFrame} from '../cabinet-shell.js';
import {atArrival} from '../arrival-cabinets.js';
import {avatarCrownHeight} from '../plate-camera.js';
import {practiceGround} from './ground.js';
import {practiceRace} from './race.js';
import {linePractice} from './field.js';
import {prepareField} from './recorded.js';
import {drawProjection} from './projection.js';

const cockpit='drive-rat-race',upright='subgame-2';
const layers=['glass','solid','avatar','inside'];
const title='Safe Side Jungle';
export const ratDevice=id=>id===cockpit||id===upright;
export function canViewRat(s,id,seatView=false){
 if(!ratDevice(id)||s?.mapId!=='backup-strats'||!s.map?.worldFoundation||s.mode!=='play'||
    s.map.waitRoom||s.terrainLoading||s.courseLoading||s.drivingBodies?.camera)return false;
 return id===cockpit?(seatView?!s.arcadeRide:s.arcadeRide?.id===id):!s.arcadeRide&&s.nearDeviceId===id;
}
function bodyView(r,outer,name='Map avatar'){
 const b=r.body;
 return {...outer,x:b.x/S,y:b.y/S,z:b.z/S,vx:b.vx/S,vy:b.vy/S,vz:b.vz/S,
  lookX:b.lookX,lookZ:b.lookZ,lookRoll:b.lookRoll??0,lookPitch:b.lookPitch??0,eyeManeuver:false,
  facing:b.facing,grounded:b.grounded,groundEligible:b.grounded,inVoid:r.phase==='void',
  clutch:b.clutchActive,spinAngle:(b.motion?.spinTravel??0)/(16*S),name};
}
function faceScreen(s,device){
 const a=s.actor,pane=cabinetScreenFrame(device),dx=pane.x-a.x,dz=pane.z-a.z;
 const n=Math.hypot(dx,dz)||1;
 return {...a,lookX:Math.round(dx/n*BASIS_SCALE),lookZ:Math.round(dz/n*BASIS_SCALE),
  lookPitch:Math.atan2(pane.y+a.y-avatarCrownHeight,n),lookRoll:0,eyeManeuver:false};
}
function localBasis(body){
 const h=eyeHeading(body);
 return {rightX:-Math.round(Math.cos(h)*BASIS_SCALE),rightZ:Math.round(Math.sin(h)*BASIS_SCALE),
  invertedPitch:Math.cos(body.lookPitch??0)<0};
}
function pathGuide(model){
 const lower=model.courses[1],jungle=model.courses[0],leads=new Map();
 for(const [b,key]of [[lower,'substage'],[lower,'way-up'],[lower,'washed-out'],[lower,'rail-spur'],[jungle,'river-return']]){
  const route=b.routes.find(v=>v.id===b.id+'/'+key);
  for(const e of route.transitions){
   const next=model.ctx.sites.get(e.to),p=model.ctx.sites.get(e.from);
   if(!leads.has(p.support))leads.set(p.support,next);
   if(e.via)leads.set(e.via,next);
  }
 }
 const site=k=>jungle.sites[k];
 return (r,h)=>{
  if(!r||r.phase!=='running')return null;
  const low=r.physical===99||r.physical===87;
  if(low){
   const base=r.support?.replace(/-span-\d+$/,'');
   return leads.get(base)??lower.sites.apron;
  }
  if(!r.gate){
   const b=r.body;
   if(b.z/S< -2350)return site('hook');
   if(b.z/S< -970&&b.x/S> -3400)return site('sprint-foot');
  }
  return h.checkpoints[r.gate]??h.exit;
 };
}
const pad=n=>String(n).padStart(2,'0');
const formatTime=t=>Math.floor(t/(60*PLATE_HZ))+':'+pad(Math.floor(t/PLATE_HZ)%60)+'.'+Math.floor((t%PLATE_HZ)/12);
const trial='Practice only. No ticket charge or changes to saved results.';
export function openRatLens(s,id,{root,history=()=>{},seatView=false,playerName,localBot,inspection}={}){
 const available=state=>inspection?atArrival(state)?.id===id:canViewRat(state,id,seatView);
 if(!available(s))return null;
 const device=inspection?atArrival(s):s.devices.find(d=>d.id===id);if(!device)return null;
 const world=inspection?.world??practiceGround(s.map),model=world.ratWorld,guide=inspection?null:pathGuide(model);
 const outside={...s.actor},driver='You';
 const viewSeat=seatView&&id===cockpit?stationSeat(device,0):null;
 const mounted=state=>available(state)&&state.arrival===s.arrival;
 const keys=new Set(),pulse=new Set(),inputs=new Map(),basis=new Map();
 let seat=1,size=5,carry=0,table=null,loading=null,preparation='',attempt=0;
 let layer='glass',heat=null,r=null,field=null,closed=false,stick=null,ready=false;
 let previous=null,lag=0,dirty=true,revision=0,serial=0,dock,lastPaint=-Infinity;
 const screen=root?.ownerDocument.createElement('canvas');
 if(screen){
  screen.width=912;screen.height=666;
  dock=root.ownerDocument.createElement('canvas');
  dock.width=560;dock.height=368;dock.hidden=true;
  dock.className='rat-course-minimap';dock.setAttribute('role','img');
  dock.style.cssText='position:absolute;left:max(env(safe-area-inset-left),.75rem);top:clamp(2.6rem,9vh,4.4rem);width:clamp(204px,27vw,332px);max-width:59%;max-height:35%;object-fit:contain;pointer-events:none;z-index:4';
  root.append(dock);
 }
 const active=()=>layer==='avatar'||layer==='inside';
 // The full street map is assembled only when the player chooses Levels.
 // Keep the local heat unchanged on a failed or cancelled selection.
 let atlas=inspection??null,walking=!!inspection,pages=inspection?.panel??null,waiting=null;
 function loadAtlas(){
  if(atlas)return Promise.resolve(true);
  if(closed||r)return Promise.resolve(false);
  return waiting??=Promise.all([import('./atlas/session.js'),localBot&&import('./level-one.js')])
   .then(([{openAtlas,atlasPanel},course])=>{
   if(closed||r)return false;
   const ground=localBot?course.levelOneMap(s.map):world;
   if(!ground)return false;
   atlas=openAtlas(ground);pages=atlasPanel;return true;
  }).catch(()=>false).finally(()=>{waiting=null;});
 }
 let trials=null,playing=false,trialLoad=null;
 async function loadTrials(bots=null){
  if(inspection)return false;
  if(closed||r)return false;
  if(trials)return true;
  if(!await loadAtlas())return false;
  return trialLoad??=import('./challenges/session.js').then(({openChallenges})=>{
   if(closed||r)return false;
   trials=openChallenges(atlas.world,{
    get active(){return active();},get layer(){return layer;},focus,back,
    sync(body,race,next){
     if(closed||!playing)return false;
     r=body;heat=race;return setLayer(next);
    }
   },bots);
   return true;
  }).catch(()=>false).finally(()=>{trialLoad=null;});
 }
 async function playBots(bots){
  if(closed||r||trials||!bots.allowed()||!await loadTrials(bots))return false;
  if(closed||trials?.bots!==bots||!bots.allowed())return false;
  return startTrials(bots.level)&&trials.start();
 }
 async function startBot(){
  if(!localBot||!playerName||closed||r||trials)return false;
  const {trialBots}=await import('./challenges/trial-bots.js');
  const bots=trialBots(playerName,()=>!closed&&localBot.admitted(),localBot);
  try{return await playBots(bots);}
  finally{if(trials?.bots!==bots)bots.close();}
 }
 function startTrials(n){
  if(!trials||closed||r)return false;
  const prior=walking;
  playing=true;walking=false;
  if(trials.choose(n??trials.selected,'glass'))return true;
  playing=false;walking=prior;return false;
 }
 function selectLevel(n,reverse=false,tour=false){
  if(!atlas||closed||playing||r&&!r.walk||tour&&r||!atlas.choose(n,reverse,tour))return false;
  walking=true;return setLayer('glass');
 }
 function practice(){
  if(inspection||r||playing||closed)return false;
  walking=false;return setLayer('glass');
 }
 function pick(u,v){
  const n=(walking||playing&&!r)&&atlas.picked(u,v,layer);
  return n?(playing?trials.choose(n):selectLevel(n)):focus();
 }
 function clear(){keys.clear();pulse.clear();stick=null;previous=null;lag=0;}
 function changed(){dirty=true;serial++;}
 function setLayer(next){
  if(closed||!layers.includes(next))return false;
  // Avatar and first-person views control the same running body.
  if(!(active()&&(next==='avatar'||next==='inside')))clear();
  layer=next;changed();return true;
 }
 function selectSeat(n){
  if(closed||r||walking||playing||!Number.isSafeInteger(n)||n<1||n>100)return false;
  seat=n;return setLayer('solid');
 }
 function setSize(value){
  if(closed||r||walking||playing||![1,5,100].includes(value)||value===100&&!table)return false;
  size=value;changed();return true;
 }
 function setCarry(value){
  if(closed||r||walking||playing||![0,25,50,75].includes(value))return false;
  carry=value;changed();return true;
 }
 async function prepare(){
  if(table)return true;
  if(closed||r)return false;
  if(loading)return loading;
  preparation='Reading the full field';changed();
  loading=prepareField(world).then(data=>{
   if(closed)return false;
   table=data;preparation='';return true;
  }).catch(()=>{preparation='Full field unavailable. Choose solo or five racers.';return false;})
   .finally(()=>{loading=null;changed();});
  return loading;
 }
 function lineup(){
  heat=practiceRace(world,'jungle-practice-'+(++attempt),history);
  r=heat.enroll({owner:driver,number:seat,carry});
  if(!r)throw Error('Seat unavailable');
  field=linePractice(heat,r,size,size===100?table:null);
  inputs.clear();basis.clear();ready=true;
  const [x,,z]=r.seat.forward,d=Math.hypot(x,z)||1;
  r.body.lookX=Math.round(x*BASIS_SCALE/d);r.body.lookZ=Math.round(z*BASIS_SCALE/d);
 }
 function release(){
  if(playing)return trials.release();
  if(r?.walk)atlas.stop();
  else if(r?.phase==='running')heat.retire(r);
  heat=null;r=null;field=null;inputs.clear();basis.clear();ready=false;
  return setLayer('solid');
 }
 function focus(){
  if(closed)return false;
  if(layer==='glass')return setLayer('solid');
  if(layer==='solid'){
   if(!r){
    if(playing)return trials.start();
    if(walking)r=atlas.start();
    else lineup();
   }
   return setLayer('avatar');
  }
  if(layer==='avatar')return setLayer('inside');
  return false;
 }
 function back(){
  if(closed||layer==='glass')return false;
  return setLayer(layers[layers.indexOf(layer)-1]);
 }
 function close(next){
  if(closed)return;
  if(playing)trials.close();else{trials?.bots?.close();release();}
  closed=true;clear();dock?.remove();
  if(screen){screen.width=0;screen.height=0;}
 }
 function scroll(delta){
  if(!delta||closed)return false;
  if(delta<0)return back();
  return focus();
 }
 function hold(k,down){
  if(!active()||closed)return;
  if(down){
   if(!keys.has(k)&&['jump','dash','dive'].includes(k))pulse.add(k);
   keys.add(k);
  }else keys.delete(k);
 }
 function analog(x,y){
  stick=null;
  if(!active()||closed||![x,y].every(Number.isFinite))return;
  x=Math.max(-1,Math.min(1,x));y=Math.max(-1,Math.min(1,y));
  const n=Math.hypot(x,y),strength=Math.round(Math.min(1,n)*BASIS_SCALE);
  if(strength)stick={x:Math.round(x*BASIS_SCALE/n),z:Math.round(y*BASIS_SCALE/n),strength};
 }
 function tick(){
  if(!active()||closed||!playing&&!ready&&r.phase!=='running')return;
  if(ready){
   if(!stick&&!keys.size&&!pulse.size)return;
   ready=false;heat.begin();changed();
   if(r.phase!=='running')return;
  }
  const input={stick};
  for(const k of ['left','right','forward','backward','clutch'])if(keys.has(k))input[k]=true;
  for(const k of ['jump','dive','dash'])if(pulse.has(k))input[k]=true;
  if(keys.has('jump'))input.jumpHeld=true;
  if(keys.has('dive'))input.diveHeld=true;
  pulse.clear();
  if(playing){if(trials.advance(input,localBasis(r.body)))changed();return;}
  if(walking){atlas.advance(input,localBasis(r.body));changed();return;}
  inputs.set(driver,input);
  field.fill(inputs);basis.set(driver,localBasis(r.body));
  heat.advance(inputs,basis);changed();
 }
 function status(){
  if(preparation)return preparation;
  if(!r)return layer==='glass'?'Gold follows the gates. Blue marks the high cut.':(carry?'Start with '+carry+' coins.':'Collect gold on the side paths.')+' Gates keep your coins.';
  if(ready)return 'Move to start   •   Seat '+seat;
  if(r.phase==='finished')return 'Place '+r.place+' / '+size+'   •   '+formatTime(r.elapsed)+'   •   Map for results';
  if(r.phase==='forfeit')return 'Off your start   •   Map to retry';
  if(r.phase==='void')return 'Outside the course   •   Map to retry';
  if(r.physical===99||r.physical===87)return 'Lower return   •   Follow the blue route up';
  const p=r.last;
  if(p&&heat.clock-p.tick<540){
   if(p.kind==='exit-denied')return r.gate===3?'Cross forward to finish':'Return for gate '+(r.gate+1);
   if(p.accepted)return 'Gate '+p.number+' clear'+(p.direction<0?'   •   Reverse entry':'');
   if(p.reason==='balance')return 'Gate '+p.number+' needs '+heat.checkpoints[p.number-1].requiredCoins+'   •   Cross again';
   if(p.reason==='order')return 'Find gate '+(r.gate+1)+' first';
  }
  if(r.gate===3)return 'Finish through the last beam';
  const cost=heat.checkpoints[r.gate].requiredCoins;
  if(r.bank<cost)return 'Need '+(cost-r.bank)+' more   •   Look up for gold';
  return r.gate===1?'Gate 2   •   Either side counts':'Follow gold to gate '+(r.gate+1);
 }
 const cues={glass:'Use for Jungle   •   Map for levels and seats',
  solid:'Use to drive   •   Map for levels and seats',
  avatar:'Use for first person   •   Map to pause or step back',inside:'Map to pause or step back'};
 function view(){
  if(playing||walking)return (playing?trials:atlas).view({layer,id,outside,bodyView,pane:layer==='inside'?null:cabinetScreenFrame(device),
   actor:r?bodyView(r,outside,playerName):null});
  const message=status();
  const racers=field?.roster.filter(p=>['registered','running'].includes(p.phase))
   .map(q=>({...bodyView(q,outside),name:q.owner}))??[];
  return {layer,device:id,model,selected:1,seat,size,carry,outside,
   pane:layer==='inside'?null:cabinetScreenFrame(device),physical:r?.physical??1,level:1,
   actor:r?bodyView(r,outside,playerName):null,phase:r?.phase,place:r?.place,gate:r?.gate??0,bank:r?.bank??carry,
   taken:heat?.taken,racers,target:guide(r,heat),ticks:heat?.clock??0,short:message,message,hint:cues[layer]};
 }
 function caption(){
  if(playing)return trials.caption();
  if(walking)return atlas.caption();
  const details=['Seat '+seat,size===1?'Solo':size+' racers','Gates '+(r?.gate??0)+'/3','Coins '+(r?.bank??carry)];
  if(r?.phase==='finished')details.push('Place '+r.place,formatTime(r.elapsed));
  return details.join(' • ');
 }
 const image=()=>!closed&&screen&&layer!=='inside'?{image:screen,frame:revision,destination:true}:null;
 function display(state){
  if(closed)return state;
  const inside=layer==='inside',lensState=view();
  const cabinet=inspection?{...state,actor:{...state.actor,x:device.x,y:device.y,z:device.z+60},nearDeviceId:id}:
   viewSeat?{...state,actor:{...state.actor,...viewSeat,vx:0,vy:0,vz:0,grounded:true},
   arcadeRide:{id,tick:0},nearDeviceId:id,raceExteriorVisible:true}:state;
  const actor=inside?lensState.actor:faceScreen(cabinet,device);
  const eye={view:'first',zoom:1,yaw:eyeHeading(actor)+Math.PI,pitch:-actor.lookPitch};
  if(!inside)return {...cabinet,actor,demoCamera:eye,ratLens:{...lensState,feed:image()}};
  if(playing)return trials.display(state,actor,eye,lensState);
  if(walking)return {...state,map:atlas.world,mapId:atlas.world.id,actor,nearDeviceId:null,
   arcadeRide:null,drivingBodies:null,peers:[],raceExteriorVisible:!inspection,ratRaceActive:true,
   ...(inspection?{devices:[],selectedDeviceId:null}:{}),
   demoCamera:eye,markers:[],race:null,ratLens:lensState,tick:r.clock,mapTick:r.clock};
  const local=p=>Math.abs(p.x-actor.x)<9000&&Math.abs(p.y-actor.y)<9000&&Math.abs(p.z-actor.z)<9000;
  const pickups=heat.coins.filter(p=>!heat.taken.has(p.id));
  const markers=lensState.racers.filter(local).map(q=>({id:'practice-'+q.name,kind:'ratRival',...q}));
  return {...state,map:world,mapId:world.id,actor,nearDeviceId:null,arcadeRide:null,drivingBodies:null,
   peers:[],raceExteriorVisible:true,ratRaceActive:true,demoCamera:eye,markers,
   race:{gateIndex:r.gate,coins:r.bank,pickups},ratLens:lensState,tick:heat.clock,mapTick:heat.clock};
 }
 function refresh(time,paused=false){
  if(closed)return;
  if(paused||!active()){previous=null;lag=0;}
  else{
   lag+=Math.max(0,Math.min(125,time-(previous??time)))*PLATE_HZ;
   previous=time;
   while(lag>=1000){tick();lag-=1000;}
  }
  if(!screen)return;
  dock.hidden=layer!=='inside'||paused;
  if(!dirty||time-lastPaint<1000/24)return;
  const state=view(),canvas=layer==='inside'?dock:screen;
  if(layer==='inside')dock.setAttribute('aria-label',(walking||playing?'Rat Race':title)+' • '+caption()+' • '+state.short);
  if(playing||walking)atlas.draw(canvas.getContext('2d'),state,canvas.width,canvas.height,{mini:layer==='inside'});
  else drawProjection(canvas.getContext('2d'),model,state,canvas.width,canvas.height,{mini:layer==='inside'});
  lastPaint=time;dirty=false;revision=serial;
 }
 function panel(ctx,{resume,leave},page='map',offset=0){
  if(closed)return;
  const show=(next='map',at=0)=>panel(ctx,{resume,leave},next,at);
  const root=()=>show();
  function connected(next='walk'){
   return pages(ctx,{atlas,layer,active:active(),walking,select:selectLevel,resume,focus,
    back,leave,practice:inspection?null:practice,challenge:inspection?null:challenge,root,end:()=>{release();setLayer('glass');}},next);
  }
  async function levels(){
   if(atlas)return connected('levels');
   ctx.show({id:'rat-map-loading',title:'Opening the connected map',
    description:'The street map shares the restored Jungle start.',items:[],back:root});
   const current=ctx.currentVisit(),ok=await loadAtlas();
   if(closed||!current())return;
   if(ok)return connected('levels');
   return ctx.show({id:'rat-map-unavailable',title:'Map unavailable',
    description:'The other routes could not be loaded. Jungle practice is still available.',
    items:[{id:'rat-map-retry',label:'Open levels again',short:'Retry',run:levels}],back:root});
  }
  async function challenge(){
   const n=walking?atlas.selected:undefined;
   if(!trials){
    ctx.show({id:'rat-trials-loading',title:'Opening trials',
     description:'Preparing the courses and practice controls.',items:[],back:root});
    const current=ctx.currentVisit(),ok=await loadTrials();
    if(closed||!current())return;
    if(!ok)return ctx.show({id:'rat-trials-unavailable',title:'Trials unavailable',
     description:'Practice starts and walks remain available.',
     items:[{id:'rat-retry',label:'Open trials again',short:'Retry',run:challenge}],back:root});
   }
   if(startTrials(n)||startTrials())return trials.panel(ctx,{resume,leave,exit:finishTrials});
   return root();
  }
  function finishTrials(){
   if(closed||!playing||r)return;
   if(localBot)return leave();
   playing=false;practice();root();
  }
  if(playing)return trials.panel(ctx,{resume,leave,exit:finishTrials});
  if(walking)return connected();
  const captions={focus:active()?'Resume':layer==='glass'?'Jungle':'Drive',eye:'Enter',
   rows:'Seat '+seat,field:size===1?'Solo':size+' racers',carry:carry+' coins',results:'Places',
   retire:'End run',reset:'Starts',guide:'Guide',back:layer==='glass'?'Leave':'Back',
   'guide-back':'Back','places-back':'Back','results-more':'Next',continue:'Resume'};
  const item=(key,label,run,extra)=>({id:'rat-'+key,label,run,short:captions[key],...extra});
  const rootBack=()=>{if(back())resume();else leave();};
  if(page==='rows')return ctx.show({id:'rat-rows',title:'Starting places',description:'Front pairs, stage turn, lower bank and plank',
   items:Array.from({length:10},(_,i)=>item('range-'+i,(10*i+1)+'–'+(10*i+10),()=>show('seats',10*i))),
   back:()=>show()});
  if(page==='seats')return ctx.show({id:'rat-seats-'+offset,title:'Choose a starting place',
   description:'Stand on your numbered block when you start.',
   items:Array.from({length:10},(_,i)=>{
    const n=offset+i+1;
    return item('seat-'+n,'Seat '+n,()=>{if(selectSeat(n))show();},{pressed:n===seat});
   }),back:()=>show('rows')});
  if(page==='field'){
   const choose=async n=>{
    if(n===100&&!table){
     if(loading)return;
     const pending=prepare();show('field');
     const current=ctx.currentVisit(),ok=await pending;
     if(closed||!current())return;
     if(!ok)return show('field');
    }
    if(setSize(n))show();
   };
   return ctx.show({id:'rat-field',title:'Practice field',
    description:preparation||'Practice racers follow recorded runs. The first racer to each coin keeps it.',
    items:[1,5,100].map(n=>item('field-'+n,n===1?'Solo':n+' racers',()=>choose(n),{pressed:n===size})),back:()=>show()});
  }
  if(page==='coins')return ctx.show({id:'rat-coins',title:'Practice carry',
   description:'Practice coins last for one run. Gate 1 needs 25, Gate 2 needs 50 and Gate 3 needs 75.',
   items:[0,25,50,75].map(n=>item('coins-'+n,n+' coins',()=>{if(setCarry(n))show();},{pressed:n===carry})),back:()=>show()});
  if(page==='guide')return ctx.show({id:'rat-guide',title:'How to race',
   description:'Move to start. Follow the raised coins or race ahead. Gates count in order and keep your balance. The high cut can pass Gate 2. Turn back through it, then head for Gate 3 and cross the finish forward. A plank miss leads to a long climb.',
   items:[item('guide-back','Return to map controls',()=>show())],back:()=>show()});
  if(page==='results')return ctx.show({id:'rat-places',title:'Practice results',
   description:heat.order.length?'Finish order • '+caption():'No finishers yet • '+caption(),
   items:heat.order.slice(offset,offset+8).map((name,i)=>{
    const q=heat.players.get(name);
    return item('place-'+q.number,(offset+i+1)+'   '+name+'   '+formatTime(q.elapsed),()=>show());
   }).concat(heat.order.length>offset+8?[item('results-more','More places',()=>show('results',offset+8))]:[],
    [item('places-back','Map controls',()=>show())]),
    back:()=>offset?show('results',offset-8):show()});
  const binding=active()?'Resume control':layer==='glass'?'Select Jungle':r?'Resume map avatar':'Control map avatar';
  const actions=[item('focus',binding,()=>{if(!active())focus();resume();})];
  if(layer==='avatar')actions.push(item('eye','Enter first person',()=>{focus();resume();}));
  if(!r){
   actions.push(item('rows','Seat '+seat+'   Change start',()=>show('rows')),
    item('field',size===1?'Solo   Change field':size+' racers   Change field',()=>show('field')),
    item('carry',carry+' practice coins',()=>show('coins')),
    item('levels','Walk levels 1–100',levels,{short:'Levels'}),
    item('trials','Course trials and secret missions',challenge,{short:'Trials'}));
  }else{
   actions.push(item('results','Finish order',()=>show('results')));
   const reset=()=>{release();show();};
   if(!ready&&r.phase==='running')actions.push(item('retire','End this run',()=>ctx.show({id:'rat-retire',title:'End this practice run?',
    items:[item('continue','Keep racing',resume),item('reset','Return to starting places',reset)],back:()=>show()})));
   else actions.push(item('reset','Return to starting places',reset));
  }
  actions.push(item('guide','How to race',()=>show('guide')),item('back',layer==='glass'?'Leave cabinet map':'Back one layer',rootBack));
  return ctx.show({id:'rat-map',title:title+' • '+caption(),description:(r?status():trial)+'   •   '+cues[layer],items:actions,back:rootBack});
 }
 return {id,get world(){return walking||playing?atlas.world:world;},device,mounted,focus,scroll,back,close,view,caption,display,hold,analog,clear,
  selectSeat,setSize,setCarry,prepare,release,panel,refresh,pick,tick,startBot,loadAtlas,loadTrials,playBots,selectLevel,practice,
  get playing(){return playing;},get trial(){return playing?trials:null;},
  get walking(){return walking;},get walker(){return walking?atlas.r:null;},
  turn(dx,dy,bank){if(active()&&!closed){turnEye(r.body,dx,dy,bank);changed();}return true;},
  image,
  get closed(){return closed;},get active(){return active()&&!closed;},get layer(){return layer;},
  get zoom(){return 1+layers.indexOf(layer);},get frame(){return revision;},get heat(){return heat;}};
}
