import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createPlateGame} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {createWorldPlay} from '../plate/world-play.js';
import {createFeatureKeyboard} from '../plate/feature-keyboard.js';
import {atAvatarEye} from '../plate/plate-camera.js';
import {ratDevice,canViewRat,openRatLens} from '../plate/rat-course/cabinet.js';

const ui=readFileSync(new URL('../plate/plate-ui.js',import.meta.url),'utf8').replace(/\r\n/g,'\n');
function part(a,b){
 const start=ui.indexOf(a),end=ui.indexOf(b,start+1);
 assert(start>=0&&end>start,a);
 return ui.slice(start,end);
}
function station(t){
 const launches=[],game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld,onDevice:d=>launches.push(d.id)});
 const world=createWorldPlay(game,()=>null,()=>{});
 game.start({mode:'play'});game.setRatRaceActive(true);
 let page;
 const ctx=new Proxy({},{get:(obj,k)=>k in obj?obj[k]:k==='canvas'?undefined:()=>{}});
 const section=()=>({style:{},append(){},remove(){},setAttribute(){},getContext:()=>ctx});
 const root={ownerDocument:{createElement:section},append(){}};
 const deck={
  get pageId(){return page?.id;},
  openPage(p){page?.onClose();page=p;},
  close(){page?.onClose();page=null;},refresh(){}
 };
 const feature=createFeatureKeyboard(root,()=>deck,assert.fail);
 const context={root,game,world,commandBoard:true,program:false,touchDeck:deck,
  renderer:{viewState:()=>({view:'first',zoom:1})},canViewRat,atAvatarEye,ratDevice,openRatLens,
  sandbox:null,laVisit:null,laRequest:null,transfer:null,courtyardTour:null,touchDemo:null,raceSpectator:false,
  isHollowSoul:()=>false,reviveActive:()=>false,hubId:'backup-strats',startFeature:(title,instance)=>feature.begin(title,instance),
  syncShell(){game.setPaused(Boolean(context.ratLens));},canvas:{focus(){}},closeDialog(){deck.close();},releaseInputs(){context.ratLens?.clear();},
  loadoutRepaint:false,ratLens:null,toast:message=>{context.note=message;}};
 Object.defineProperty(game,'ratLens',{get:()=>context.ratLens});
 const entry=runInNewContext([
  part('function localCourtyard(','function runWorldAction('),
  part('function ratPracticeAvailable(','function openDevice('),
  '({allowed:ratPracticeAvailable,open:openRatMapCommands,leave:leaveRatMap})'
 ].join('\n'),context);
 t.after(()=>{context.ratLens?.close();game.destroy();});
 return {entry,context,game,world,deck,launches,get page(){return page;},
  press(id){const action=page.items.find(v=>v.id==='rat-'+id);assert.ok(action,id);return action.run();}};
}

test('normal World entry with Jungle active keeps registration, saved favorite and installed cabinet actions separate',t=>{
 const f=station(t),{entry,game,context,world}=f,start=game.getState(),book=start.map.sharedJungle;
 assert.equal(start.ratRaceActive,true);
 assert.equal(entry.allowed(start),true);
 assert.equal(world.jungle.reservedOrRacing,false);
 assert.equal('ratLens' in start,false);
 entry.open();const lens=context.ratLens;
 assert.equal(lens.id,'drive-rat-race');assert.equal(lens.layer,'glass');
 assert.equal(game.getState().arcadeRide,null);
 const cabinet=lens.display(game.getState());
 assert.equal(cabinet.arcadeRide.id,lens.id);
 assert.equal(cabinet.ratLens.feed.image,lens.image().image);
 assert.equal(cabinet.ratLens.feed.destination,true);
 assert.equal(game.getState().ratLens,undefined);
 game.step(240);
 assert.equal(game.getState().tick,start.tick);assert.deepEqual(game.getState().actor,start.actor);
 assert.equal(world.jungle.reservedOrRacing,false);
 const parked=game.getState().actor;
 entry.open();assert.equal(f.page.id,'rat-map');
 f.press('rows');f.press('range-9');f.press('seat-100');assert.equal(lens.view().seat,100);
 f.press('field');f.press('field-1');f.press('carry');f.press('coins-50');
 assert.equal(lens.layer,'solid');f.press('focus');
 assert.equal(lens.layer,'avatar');assert.equal(lens.heat.clock,0);
 const local=lens.heat.players.get('You'),body=local.body;
 assert.equal(local.number,100);assert.equal(local.bank,50);assert.equal(lens.heat.players.size,1);
 lens.refresh(0);lens.refresh(50);assert.equal(lens.heat.clock,0);
 lens.hold('forward',true);lens.refresh(100);lens.refresh(150);assert.equal(lens.heat.clock,12);
 assert.equal(lens.setCarry(75),false);assert.equal(lens.selectSeat(1),false);
 entry.open();f.press('eye');assert.equal(lens.layer,'inside');
 const inside=lens.display(game.getState());assert.equal(inside.map,lens.world);
 assert.equal(inside.mapId,start.mapId);assert.equal(inside.demoCamera.view,'first');
 assert.equal(inside.actor.x,body.x/4096);assert.equal(inside.race.coins,50);
 assert.equal(inside.ratLens.feed,undefined);assert.equal(lens.image(),null);
 assert.equal(inside.arcadeRide,null);assert.notEqual(inside.map.sharedJungle,book);
 assert.equal(lens.heat.players.get('You').body,body);
 entry.open();lens.refresh(350,true);lens.refresh(750,true);
 assert.equal(lens.heat.clock,12);f.page.back();assert.equal(lens.layer,'avatar');
 entry.open();f.page.back();assert.equal(lens.layer,'solid');
 entry.open();f.page.back();assert.equal(lens.layer,'glass');
 entry.open();f.page.back();assert.equal(lens.closed,true);
 assert.equal(local.phase,'retired');assert.equal(context.ratLens,null);
 const finish=game.getState();
 assert.deepEqual(finish.actor,parked);assert.equal(finish.map,start.map);
 assert.equal(finish.map.sharedJungle,book);assert.deepEqual(f.launches,[]);
 assert.equal(world.jungle.reservedOrRacing,false);
 assert.deepEqual(finish.actor,start.actor);assert.equal(finish.selectedDeviceId,start.selectedDeviceId);
 assert.equal(finish.arrival,start.arrival);assert.equal(finish.tick,start.tick);
 assert(game.selectDevice('drive-rat-race'));assert(game.interact());
 entry.open();assert.equal(context.ratLens.id,'drive-rat-race');
 entry.leave();assert.equal(game.interact(),true);assert.deepEqual(f.launches,['drive-rat-race']);
 assert(!part('function openDevice(','function freeFlight(').includes('beginRatMap'));
 assert(!part('function ratPracticeAvailable(','function openDevice(').includes('preferences.'));
});
test('upright first-person practice keeps the original paid Use, latest installer and hub menu order',t=>{
 const f=station(t),{entry,game,context}=f;
 assert(game.selectDevice('subgame-2'));assert.equal(game.getState().nearDeviceId,'subgame-2');
 entry.open();const l=context.ratLens;assert.equal(l.id,'subgame-2');assert.equal(game.getState().arcadeRide,null);
 assert.equal(l.scroll(1),true);assert.equal(l.layer,'solid');assert.equal(l.pick(.5,.5),true);
 assert.equal(l.layer,'avatar');assert.equal(l.focus(),true);assert.equal(l.layer,'inside');
 l.hold('jump',true);l.tick();l.hold('jump',false);
 assert.equal(l.heat.players.size,5);assert.equal(l.heat.clock,1);
 assert.equal(l.display(game.getState()).markers.length,4);
 entry.open();f.press('retire');assert.equal(f.page.id,'rat-retire');f.press('reset');assert.equal(l.heat,null);
 entry.leave();assert(game.interact());assert.deepEqual(f.launches,['subgame-2']);
 const menu=part('function openCabinets()', "openDialog('cabinet','Cabinets',list(");
 assert(menu.indexOf('cabinetDestinations.map')>=0);
 assert(menu.indexOf('cabinetDestinations.map')<menu.indexOf('items.push(button(ratLens?'));
 assert(ui.includes('installerStation?[...PLATE_DEVICES,installerService]:PLATE_DEVICES'));
});
test('an active host, pending ticket, recorder, another ride or a loading course cannot be displaced',t=>{
 const {entry,context,game,world}=station(t),s=game.getState(),baseline=s.actor;
 for(const override of [{live:()=>true},{watching:true},{savedEnvironment:true},{drives:()=>true},
  {recorder:{frozen:true}},{recorder:{running:true}},{recorder:{privateFlight:true}},{jungle:{pendingResume:true}},
  {jungle:{blocked:true}},{jungle:{reservedOrRacing:true}},{jungle:{watching:true}}]){
  context.world={...world,...override};assert.equal(entry.allowed(s),false);entry.open();
  assert.equal(context.ratLens,null);assert.deepEqual(game.getState().actor,baseline);
 }
 context.world=world;
 for(const change of [{terrainLoading:true},{courseLoading:true},{arcadeRide:{id:'another'}},{mapId:'rat-001'}])
  assert.equal(entry.allowed({...s,...change}),false);
});
test('changing keyboard pages cancels an in-flight full-field selection and keeps the new choice',async t=>{
 const f=station(t);f.entry.open();const l=f.context.ratLens;f.entry.open();f.press('field');
 const pending=f.press('field-100');f.page.back();f.press('field');f.press('field-1');await pending;
 assert.equal(l.view().size,1);assert.equal(f.page.id,'rat-map');
 f.press('field');await f.press('field-100');assert.equal(l.view().size,100);
 f.press('focus');assert.equal(l.layer,'solid');l.focus();assert.equal(l.heat.players.size,100);
 for(const r of l.heat.players.values())assert.equal(r.phase,'registered');
 l.analog(.5,-.5);l.tick();assert.equal(l.heat.full,true);assert.equal(l.heat.clock,1);
 for(const r of l.heat.players.values())assert.equal(r.phase,'running');
});

// Execute the shipping Nested QWERTY object using its existing DOM fixture.
// Application shortcuts and physical Backspace take the same path as the site.
test('Nested QWERTY launches the map, chooses a rear start, drives it, and backs out without changing the parked actor',t=>{
 const f=station(t),{game,context:c,entry}=f,stationary=game.getState().actor;
 const original=readFileSync(new URL('./command-board-movement.test.mjs',import.meta.url),'utf8');
 const helper=original.slice(original.indexOf('class Events'),original.indexOf('const choices='))
  .replaceAll('import.meta.url','moduleURL');
 const fixture=runInNewContext(helper+'\nfixture',{Event,URL,moduleURL:import.meta.url,readFileSync,runInNewContext});
 c.shellActive=()=>true;
 const hud=runInNewContext('()=>{'+part("if(ratLens)return {id:'arcade'",'if (isHollowSoul()) return hollowControlContext()')+'}',c);
 const interact=runInNewContext(part('function interact() {','if(game.mapId===hubId && !game.driving.manual)return false;')+'}\ninteract',c);
 const boardActions=['jump','dash','dive','zoomIn','zoomOut','mapFocus'];
 const invoke=(id,down)=>{
  const l=c.ratLens;
  if(!l)return;
  if(id==='use'){if(down)interact();}
  else if(id==='mapFocus'){if(down)entry.open();}
  else if(id==='zoomIn'||id==='zoomOut'){if(down)l.scroll(id==='zoomIn'?1:-1);}
  else l.hold(({up:'forward',down:'backward'})[id]??id,down);
 };
 const key=fixture(new Map(),invoke,[{id:'rat-map',label:'Rat Race map',run:entry.open}],undefined,boardActions);
 const feature=createFeatureKeyboard(key.root,()=>key.board,assert.fail);
 c.startFeature=(label,instance)=>feature.begin(label,instance);c.closeDialog=()=>key.board.close();c.touchDeck=key.board;
 const refresh=()=>{if(c.ratLens)key.context(hud());};
 const send=(code,down)=>key.win.emit(down?'keydown':'keyup',{code,target:key.canvas});
 const tap=code=>{send(code,true);send(code,false);refresh();};
 const pick=id=>{
  const cmd=key.command(id);assert(cmd,id);
  key.panel.emit('click',{target:cmd});refresh();
 };
 key.board.openApps();pick('app.rat-map');
 const l=c.ratLens;assert.equal(l.layer,'glass');
 tap('KeyV');assert.equal(key.board.pageId,'rat-map');
 const child=()=>key.panel.querySelector('[data-instance]');
 assert.equal(child().dataset.instance,'rat-race.rat-map');
 assert.equal(key.root.querySelectorAll('.command-board').length,2);
 assert.equal(key.win.listeners.get('keydown').length,1);
 assert.equal(key.command('rat-rows').closest('.command-board'),child());
 assert.equal(key.command('rat-rows').querySelector('.cb-key-name').dataset.brief,'Seat 1');
 pick('rat-rows');assert.equal(child().dataset.instance,'rat-race.rat-rows');
 pick('rat-range-9');assert.equal(child().dataset.instance,'rat-race.rat-seats-90');
 pick('rat-seat-100');
 assert.equal(l.view().seat,100);assert.equal(l.layer,'solid');
 pick('rat-focus');assert.equal(l.layer,'avatar');assert.equal(l.heat.clock,0);
 tap('Equal');assert.equal(l.layer,'inside');
 send('KeyW',true);l.tick();send('KeyW',false);assert.equal(l.heat.clock,1);
 for(const layer of ['avatar','solid','glass']){
  tap('KeyV');assert.equal(key.board.pageId,'rat-map');tap('Backspace');assert.equal(l.layer,layer);
 }
 tap('KeyV');tap('Backspace');assert.equal(c.ratLens,null);
 assert.equal(child(),null);assert.equal(key.win.listeners.get('keydown').length,1);
 assert.deepEqual(game.getState().actor,stationary);assert.deepEqual(f.launches,[]);
});
