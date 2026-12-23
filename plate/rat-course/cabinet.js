// The existing cockpit or nearby upright owns the display. Only the lens
// receives controls during practice. It has no save, wallet or host API.
import {PLATE_SCALE as S,PLATE_HZ,BASIS_SCALE} from '../plate-movement.js';
import {eyeHeading,turnEye} from '../avatar-eye.js';
import {stationSeat} from '../arcade-district.js';
import {cabinetScreenFrame} from '../cabinet-shell.js';
import {atArrival} from '../arrival-cabinets.js';
import {avatarCrownHeight,atAvatarEye,createCameraViewState} from '../plate-camera.js';
import {practiceGround} from './ground.js';
import {levelOneMap} from './level-one.js';
import {practiceRace} from './race.js';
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
export function openRatLens(s,id,{root,history=()=>{},seatView=false,playerName,localBot,inspection,player}={}){
 const available=state=>inspection?atArrival(state)?.id===id:canViewRat(state,id,seatView);
 if(!available(s))return null;
 const device=inspection?atArrival(s):s.devices.find(d=>d.id===id);if(!device)return null;
 const world=inspection?.world??levelOneMap(s.map);
 if(!world)return null;
 const model=world.ratWorld,guide=inspection?null:pathGuide(model);
 const outside={...s.actor},driver='You';
 const viewSeat=seatView&&id===cockpit?stationSeat(device,0):null;
 const mounted=state=>available(state)&&state.arrival===s.arrival;
 // Isolated practice heats still collect their own inputs. The live Atlas
 // cabinet has no second keyboard state or heat to advance.
 const mainOnly=inspection&&player;
 const keys=mainOnly?null:new Set(),pulse=mainOnly?null:new Set();
 const inputs=mainOnly?null:new Map(),basis=mainOnly?null:new Map();
 let seat=1,carry=0,attempt=0;
 let layer='glass',heat=null,r=null,closed=false,stick=null,ready=false;
 let previous=null,lag=0,dirty=true,revision=0,serial=0,lastPaint=-Infinity;
 const screen=root?.ownerDocument.createElement('canvas');
 if(screen){
  screen.width=912;screen.height=666;
 }
 const active=()=>layer==='avatar'||layer==='inside';
 const controlsPlayer=()=>!!(player && walking && r?.walk);
 const drivesMain=()=>controlsPlayer()&&active()&&r.phase==='running';
 // Keep inspection available without changing a visitor's movement mode.
 const walkBlock=()=>walking&&player&&!r&&layer==='solid'&&!player.canEnterAtlas()?
  'Leave the cabinet and use Gravy Guy with flight off to walk.':null;
 // The cabinet remains at its entry point while the player's body travels.
 function exterior(state){
  return controlsPlayer()?{...state,map:s.map,actor:outside}:state;
 }
 // Keep cabinet selection and the separate arrival exhibits on their own display.
 // Both driving layers use the same live course, never the painted cabinet feed.
 const playerView=inspection?null:createCameraViewState('follow');
 const showsCabinet=()=>inspection?layer!=='inside':!active();
 // The full street map is assembled only when the player chooses Levels.
 // Keep the local heat unchanged on a failed or cancelled selection.
 let atlas=inspection??null,walking=!!inspection,pages=inspection?.panel??null,waiting=null;
 function loadAtlas(){
  if(atlas)return Promise.resolve(true);
  if(closed||r)return Promise.resolve(false);
  return waiting??=import('./atlas/session.js').then(({openAtlas,atlasPanel})=>{
   if(closed||r)return false;
   atlas=openAtlas(world);pages=atlasPanel;return true;
  }).catch(()=>false).finally(()=>{waiting=null;});
 }
 let trials=null,trialAtlas=null,playing=false,trialLoad=null;
 async function loadTrials(bots=null){
  if(inspection)return false;
  if(closed||r)return false;
  if(trials)return true;
  if(!await loadAtlas())return false;
  return trialLoad??=Promise.all([import('./challenges/session.js'),import('./atlas/session.js')])
   .then(([{openChallenges},{openAtlas}])=>{
   if(closed||r)return false;
   // The existing Trials contracts name their original side routes and
   // competition. Keep input, drawing and selection on that registration.
   trialAtlas=localBot?atlas:openAtlas(practiceGround(s.map));
   trials=openChallenges(trialAtlas.world,{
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
  const n=(walking||playing&&!r)&&(playing?trialAtlas:atlas).picked(u,v,layer);
  return n?(playing?trials.choose(n):selectLevel(n)):focus();
 }
 function clear(){
  if(controlsPlayer())player.clearInput();
  keys?.clear();pulse?.clear();stick=null;previous=null;lag=0;
 }
 function changed(){dirty=true;serial++;}
 function setLayer(next){
  if(closed||!layers.includes(next))return false;
  // Avatar and first-person views control the same running body.
  if(!(active()&&(next==='avatar'||next==='inside')))clear();
  layer=next;
  // Input can arrive before the display refreshes. Transfer the clock
  // with focus so the first held direction and action edge reach press().
  if(controlsPlayer())player.setPaused(!drivesMain());
  if(playerView&&active())playerView.select(layer==='inside'?'first':'follow');
  changed();return true;
 }
 function selectSeat(n){
  if(closed||r||walking||playing||!Number.isSafeInteger(n)||n<1||n>100)return false;
  seat=n;return setLayer('solid');
 }
 function setCarry(value){
  if(closed||r||walking||playing||![0,25,50,75].includes(value))return false;
  carry=value;changed();return true;
 }
 function lineup(){
  heat=practiceRace(world,'jungle-practice-'+(++attempt),history);
  r=heat.enroll({owner:driver,number:seat,carry});
  if(!r)throw Error('Seat unavailable');
  inputs.clear();basis.clear();ready=true;
  const [x,,z]=r.seat.forward,d=Math.hypot(x,z)||1;
  r.body.lookX=Math.round(x*BASIS_SCALE/d);r.body.lookZ=Math.round(z*BASIS_SCALE/d);
 }
 function release(){
  if(playing)return trials.release();
  if(r?.walk){
   if(controlsPlayer())player.setPaused(true);
   atlas.stop();
  }
  else if(r?.phase==='running')heat.retire(r);
  heat=null;r=null;inputs?.clear();basis?.clear();ready=false;
  return setLayer('solid');
 }
 function focus(){
  if(closed)return false;
  if(layer==='glass')return setLayer('solid');
  if(layer==='solid'){
   if(!r){
    if(playing)return trials.start();
    if(walking){
     if(walkBlock())return false;
     try{r=atlas.start(player);}
     catch(error){atlas.stop();throw error;}
    }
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
  closed=true;clear();
  if(screen){screen.width=0;screen.height=0;}
 }
 function scroll(delta,value){
  if(!delta||closed)return false;
  if(playerView&&active()){
   // Wheel, pinch and held keys supply the actual zoom. Only an explicit
   // Back action can leave the running body for the cabinet selector.
   if(Number.isFinite(value)){
    playerView.setZoom(value);
    return setLayer(atAvatarEye(playerView.view,playerView.zoom)?'inside':'avatar');
   }
   if(delta<0&&layer==='avatar')return false;
  }
  if(delta<0)return back();
  return focus();
 }
 function hold(k,down){
  if(!active()||closed)return;
  if(controlsPlayer())return player.press(k,down);
  if(down){
   if(!keys.has(k)&&['jump','dash','dive'].includes(k))pulse.add(k);
   keys.add(k);
  }else keys.delete(k);
 }
 function analog(x,y){
  stick=null;
  if(!active()||closed||![x,y].every(Number.isFinite))return;
  if(controlsPlayer())return player.setAnalog(x,y);
  x=Math.max(-1,Math.min(1,x));y=Math.max(-1,Math.min(1,y));
  const n=Math.hypot(x,y),strength=Math.round(Math.min(1,n)*BASIS_SCALE);
  if(strength)stick={x:Math.round(x*BASIS_SCALE/n),z:Math.round(y*BASIS_SCALE/n),strength};
 }
 function tick(){
  if(controlsPlayer()||!active()||closed||!playing&&!ready&&r.phase!=='running')return;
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
  basis.set(driver,localBasis(r.body));
  heat.advance(inputs,basis);changed();
 }
 function status(){
  if(!r&&layer==='glass')return model.courses[0].sites['cut-lip']?'Gold follows the gates. Blue marks the high cut.':'Gold follows the gates.';
  if(!r)return (carry?'Start with '+carry+' coins.':'Collect gold on the side paths.')+' Gates keep your coins.';
  if(ready)return 'Move to start   •   Seat '+seat;
  if(r.phase==='finished')return 'Place '+r.place+' / 1   •   '+formatTime(r.elapsed)+'   •   Map for results';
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
  const pane=showsCabinet()?cabinetScreenFrame(device):null;
  if(playing||walking){
   const state=(playing?trials:atlas).view({layer,id,outside,bodyView,pane,
    actor:r?bodyView(r,outside,controlsPlayer()?s.actor.name:playerName):null});
   const hint=walkBlock();
   return hint?{...state,hint}:state;
  }
  const message=status();
  return {layer,device:id,model,selected:1,seat,size:1,carry,outside,
   pane,physical:r?.physical??1,level:1,
   actor:r?bodyView(r,outside,playerName):null,phase:r?.phase,place:r?.place,gate:r?.gate??0,bank:r?.bank??carry,
   taken:heat?.taken,racers:[],target:guide(r,heat),ticks:heat?.clock??0,short:message,message,hint:cues[layer]};
 }
 function caption(){
  if(playing)return trials.caption();
  if(walking)return atlas.caption();
  const details=['Seat '+seat,'Solo','Gates '+(r?.gate??0)+'/3','Coins '+(r?.bank??carry)];
  if(r?.phase==='finished')details.push('Place '+r.place,formatTime(r.elapsed));
  return details.join(' • ');
 }
 const image=()=>!closed&&screen&&showsCabinet()?{image:screen,frame:revision,destination:true}:null;
 function display(state){
  if(closed)return state;
  const lensState=view();
  const cabinet=!showsCabinet()?null:inspection?{...state,actor:{...state.actor,x:device.x,y:device.y,z:device.z+60},nearDeviceId:id}:
   viewSeat?{...state,actor:{...state.actor,...viewSeat,vx:0,vy:0,vz:0,grounded:true},
   arcadeRide:{id,tick:0},nearDeviceId:id,raceExteriorVisible:true}:state;
  const actor=cabinet?faceScreen(cabinet,device):lensState.actor;
  const eye={view:'first',zoom:1,yaw:eyeHeading(actor)+Math.PI,pitch:-actor.lookPitch};
  if(cabinet)return {...cabinet,actor,demoCamera:eye,ratLens:{...lensState,feed:image()}};
  if(playerView&&layer==='avatar'){eye.view=playerView.view;eye.zoom=playerView.zoom;}
  if(playing)return trials.display(state,actor,eye,lensState);
  if(walking)return {...state,map:atlas.world,mapId:atlas.world.id,actor,nearDeviceId:null,
   arcadeRide:null,drivingBodies:null,raceExteriorVisible:!inspection,ratRaceActive:true,
   peers:[],
   ...(inspection?{devices:[],selectedDeviceId:null}:{}),
   demoCamera:eye,markers:[],race:null,ratLens:lensState,tick:r.clock,mapTick:r.clock};
  const pickups=heat.coins.filter(p=>!heat.taken.has(p.id));
  return {...state,map:world,mapId:world.id,actor,nearDeviceId:null,arcadeRide:null,drivingBodies:null,
   peers:[],raceExteriorVisible:true,ratRaceActive:true,demoCamera:eye,markers:[],
   race:{gateIndex:r.gate,coins:r.bank,pickups},ratLens:lensState,tick:heat.clock,mapTick:heat.clock};
 }
 function refresh(time,paused=false){
  if(closed)return;
  if(controlsPlayer()){
   // Only the main 120 Hz clock can consume a live Atlas input.
   player.setPaused(paused||!drivesMain());
   if(!paused&&active())changed();
  }else if(paused||!active()){previous=null;lag=0;}
  else{
   lag+=Math.max(0,Math.min(125,time-(previous??time)))*PLATE_HZ;
   previous=time;
   while(lag>=1000){tick();lag-=1000;}
  }
  if(!screen||!showsCabinet())return;
  if(!dirty||time-lastPaint<1000/24)return;
  const state=view(),ctx=screen.getContext('2d');
  if(playing||walking)(playing?trialAtlas:atlas).draw(ctx,state,screen.width,screen.height);
  else drawProjection(ctx,model,state,screen.width,screen.height);
  lastPaint=time;dirty=false;revision=serial;
 }
 function panel(ctx,{resume,leave},page='map',offset=0){
  if(closed)return;
  const show=(next='map',at=0)=>panel(ctx,{resume,leave},next,at);
  const root=()=>show();
  function connected(next='walk'){
   return pages(ctx,{atlas,layer,active:active(),walkBlock:walkBlock(),walking,select:selectLevel,resume,focus,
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
   rows:'Seat '+seat,carry:carry+' coins',results:'Places',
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
  if(page==='coins')return ctx.show({id:'rat-coins',title:'Practice carry',
   description:'Practice coins last for one run. Gate 1 needs 25, Gate 2 needs 50 and Gate 3 needs 75.',
   items:[0,25,50,75].map(n=>item('coins-'+n,n+' coins',()=>{if(setCarry(n))show();},{pressed:n===carry})),back:()=>show()});
  if(page==='guide')return ctx.show({id:'rat-guide',title:'How to race',
   description:!model.courses[0].sites['cut-lip']?
    'Move to start. Gates count in order and keep your balance. Cross the finish forward.':
    'Move to start. Follow the raised coins or race ahead. Gates count in order and keep your balance. The high cut can pass Gate 2. Turn back through it, then head for Gate 3 and cross the finish forward. A plank miss leads to a long climb.',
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
 return {id,exterior,get world(){return playing?trialAtlas.world:walking?atlas.world:world;},device,mounted,focus,scroll,back,close,view,caption,display,hold,analog,clear,
  selectSeat,setCarry,release,panel,refresh,pick,tick,startBot,loadAtlas,loadTrials,playBots,selectLevel,practice,
  get playing(){return playing;},get trial(){return playing?trials:null;},
  get drivesMain(){return drivesMain();},get walking(){return walking;},get walker(){return walking?atlas.r:null;},
  turn(dx,dy,bank){if(active()&&!closed){if(controlsPlayer())player.turnAvatar(dx,dy,bank);else turnEye(r.body,dx,dy,bank);changed();}return true;},
  image,
  get closed(){return closed;},get active(){return active()&&!closed;},get layer(){return layer;},
  get zoom(){return playerView&&active()?playerView.zoom:1+layers.indexOf(layer);},get frame(){return revision;},get heat(){return heat;}};
}
