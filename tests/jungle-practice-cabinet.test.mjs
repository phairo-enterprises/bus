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
 assert(!f.page.items.some(i=>i.id==='rat-field'));f.press('carry');f.press('coins-50');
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
 assert.equal(l.heat.players.size,1);assert.equal(l.heat.clock,1);
 assert.deepEqual(l.display(game.getState()).markers,[]);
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
test('stale practice field pages cannot restore recorded entrants or replace a selected seat',t=>{
 const f=station(t);f.entry.open();const l=f.context.ratLens;f.entry.open();
 assert(!f.page.items.some(i=>i.id.startsWith('rat-field')));
 assert.equal(l.prepare,undefined);assert.equal(l.setSize,undefined);
 for(const n of [5,100]){
  assert(l.selectSeat(n));
  let page;
  l.panel({show:p=>{page=p;}},{resume(){},leave(){}},'field');
  assert.equal(page.id,'rat-map');assert(!page.items.some(i=>i.id.startsWith('rat-field')));
  assert.equal(l.view().size,1);assert.equal(l.view().seat,n);
  l.focus();const h=l.heat,r=h.players.get('You');
  assert.equal(h.players.size,1);assert.equal(r.number,n);assert.equal(r.phase,'registered');
  l.tick();assert.equal(h.clock,0);
  l.analog(.5,-.5);l.tick();assert.equal(h.clock,1);assert.equal(r.phase,'running');
  assert.equal(h.players.size,1);assert.deepEqual(l.view().racers,[]);
  l.release();
 }
});

// Execute the shipping Nested QWERTY object using its existing DOM fixture.
// Application shortcuts and bumper Back take the same path as the site.
function keyboardStation(t){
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
 const tap=code=>{
  if(code==='Back')key.win.MAXCommandBoard.current(key.doc).bumperInput('board.back','bumper:tap','click');
  else{send(code,true);send(code,false);}
  refresh();
 };
 const pick=id=>{
  const cmd=key.command(id);assert(cmd,id);
  key.panel.emit('click',{target:cmd});refresh();
 };
 return {f,game,c,entry,stationary,key,send,tap,pick};
}
test('Nested QWERTY launches the map, chooses a rear start, drives it, and backs out without changing the parked actor',t=>{
 const {f,game,c,stationary,key,send,tap,pick}=keyboardStation(t);
 key.board.openApps();pick('app.rat-map');
 const l=c.ratLens;assert.equal(l.layer,'glass');
 tap('KeyV');assert.equal(key.board.pageId,'rat-map');
 const child=()=>key.panel.querySelector('[data-instance]');
 assert.equal(child().dataset.instance,'rat-race.rat-map');
 assert.equal(key.root.querySelectorAll('.command-board').length,2);
 assert.equal(key.win.listeners.get('keydown').length,1);
 assert.equal(key.command('rat-rows').closest('.command-board'),child());
 assert.equal(key.command('rat-rows').querySelector('.cb-key-name').dataset.brief,'Seat 1');
 for(const id of ['rat-field','rat-field-5','rat-field-100'])assert(!key.command(id));
 pick('rat-rows');assert.equal(child().dataset.instance,'rat-race.rat-rows');
 pick('rat-range-9');assert.equal(child().dataset.instance,'rat-race.rat-seats-90');
 pick('rat-seat-100');
 assert.equal(l.view().seat,100);assert.equal(l.layer,'solid');
 pick('rat-focus');assert.equal(l.layer,'avatar');assert.equal(l.heat.clock,0);
 tap('Equal');assert.equal(l.layer,'inside');
 send('KeyW',true);l.tick();send('KeyW',false);assert.equal(l.heat.clock,1);
 for(const layer of ['avatar','solid','glass']){
  tap('KeyV');assert.equal(key.board.pageId,'rat-map');tap('Back');assert.equal(l.layer,layer);
 }
 tap('KeyV');tap('Back');assert.equal(c.ratLens,null);
 assert.equal(child(),null);assert.equal(key.win.listeners.get('keydown').length,1);
 assert.deepEqual(game.getState().actor,stationary);assert.deepEqual(f.launches,[]);
});

test('Levels and Seats remain distinct across one live Nested QWERTY, including an interrupted load',async t=>{
 const f=station(t),{entry,context:c}=f;
 entry.open();entry.open();const l=c.ratLens;
 const pending=f.press('levels');assert.equal(f.page.id,'rat-map-loading');
 f.page.back();f.press('rows');await pending;
 assert.equal(f.page.id,'rat-rows');assert.equal(l.walking,false);
 f.press('range-8');f.press('seat-87');
 assert.equal(l.view().seat,87);assert.equal(l.view().selected,1);
 await f.press('levels');assert.equal(f.page.id,'rat-levels');
 const names=[];
 for(let i=0;i<10;i++){
  f.press('levels-'+i);
  assert.equal(f.page.items.length,10);
  for(const row of f.page.items){
   assert.equal(row.id,'rat-level-'+(names.length+1));
   names.push(row.label);assert(row.short.length<=12);
  }
  f.page.back();
 }
 assert.match(names[0],/Safe Side Jungle/);assert.match(names[86],/End of Worlds/);
 assert.match(names[99],/Chaos Spiral/);assert.equal(new Set(names).size,100);
 f.press('levels-8');f.press('level-87');
 assert(l.walking);assert.equal(l.layer,'glass');assert.equal(l.view().selected,87);
 entry.open();f.press('direction');assert(l.view().reverse);
 assert(l.focus()&&l.focus());const r=l.walker;
 assert.equal(r.physical,38);assert.equal(l.view().target.id,'rat-087/rise-in');
 entry.open();f.press('end');f.press('stop');
 assert.equal(l.walker,undefined);assert.equal(l.layer,'glass');
 entry.open();f.press('practice');assert.equal(f.page.id,'rat-map');assert.equal(l.view().seat,87);
});
test('walk from the cabinet through the mounted keyboard, retarget without a warp and return to the parked World',async t=>{
 const {game,c,stationary,key,pick,send,tap,f}=keyboardStation(t);
 const before=game.getState();key.board.openApps();pick('app.rat-map');
 const l=c.ratLens;
 tap('KeyV');pick('rat-levels');
 await l.loadAtlas();await new Promise(resolve=>setImmediate(resolve));
 const child=()=>key.panel.querySelector('[data-instance]');
 assert.equal(child().dataset.instance,'rat-race.rat-levels');
 pick('rat-levels-8');assert.equal(child().dataset.instance,'rat-race.rat-levels-80');
 assert.equal(key.command('rat-level-87').closest('.command-board'),child());
 pick('rat-level-87');assert.equal(l.layer,'glass');assert.equal(l.view().selected,87);
 l.refresh(0);tap('Equal');assert.equal(l.layer,'solid');
 tap('KeyE');assert.equal(l.layer,'avatar');const r=l.walker,b=r.body;
 assert.equal(l.heat,null);assert.equal(r.level,87);assert.equal(r.physical,38);
 send('KeyW',true);l.refresh(100);l.refresh(200);send('KeyW',false);
 assert.equal(r.clock,12);assert(b.z<r.start.z*4096);
 tap('Equal');assert.equal(l.layer,'inside');
 const inner=l.display(game.getState());
 assert.equal(inner.map,l.world);assert.equal(inner.map.ratWorld.courses.length,100);
 assert.equal(inner.actor.x,b.x/4096);assert.equal(inner.actor.z,b.z/4096);
 assert.equal(inner.race,null);assert.equal(inner.ratLens.feed,undefined);
 const pose=structuredClone(b);
 tap('KeyV');assert.equal(key.board.pageId,'rat-walk');
 pick('rat-levels');pick('rat-levels-9');pick('rat-level-100');
 assert.equal(l.view().selected,100);assert.equal(l.walker,r);
 assert.equal(l.view().level,87);assert.equal(l.view().physical,38);assert.deepEqual(b,pose);
 tap('KeyE');tap('KeyE');tap('KeyE');assert.equal(l.layer,'inside');
 assert.equal(l.walker.body,b);assert.deepEqual(b,pose);
 for(const layer of ['avatar','solid','glass']){
  tap('KeyV');tap('Back');assert.equal(l.layer,layer);
 }
 tap('KeyV');tap('Back');assert.equal(c.ratLens,null);
 assert.equal(key.win.listeners.get('keydown').length,1);assert.equal(child(),null);
 assert.deepEqual(game.getState().actor,stationary);assert.equal(game.getState().map,before.map);
 assert.equal(game.getState().tick,before.tick);assert.deepEqual(f.launches,[]);
});

test('holding forward and tapping jump across the direct Jungle camera switch stays on the same movement trace',t=>{
 const run=change=>{
  const {f,c,key,send,tap,pick}=keyboardStation(t);
  key.board.openApps();pick('app.rat-map');
  tap('Equal');tap('KeyE');
  const l=c.ratLens;assert.equal(l.layer,'avatar');
  const body=l.heat.players.get('You').body;
  send('KeyW',true);l.refresh(0);l.refresh(17);
  send('Space',true);
  if(change)tap('KeyE');
  l.refresh(25);l.refresh(50);l.refresh(66);
  send('Space',false);send('KeyW',false);
  assert.equal(l.heat.players.get('You').body,body);
  return {clock:l.heat.clock,body:structuredClone(body),layer:l.layer};
 };
 const control=run(false),switching=run(true);
 assert.equal(control.layer,'avatar');assert.equal(switching.layer,'inside');
 assert.equal(control.clock,7);assert(!control.body.grounded);
 assert.deepEqual({clock:switching.clock,body:switching.body},{clock:control.clock,body:control.body});
});

test('Nested QWERTY opens Trials from a walk preview, operates Neverbrake and leaves World parked',async t=>{
 const {game,c,stationary,key,pick,send,tap,f}=keyboardStation(t);
 const before=game.getState();key.board.openApps();pick('app.rat-map');
 const l=c.ratLens;
 tap('KeyV');pick('rat-levels');
 await l.loadAtlas();await new Promise(resolve=>setImmediate(resolve));
 pick('rat-levels-2');pick('rat-level-21');
 assert(l.walking);tap('KeyV');pick('rat-trials');
 await l.loadTrials();await new Promise(resolve=>setImmediate(resolve));
 assert.equal(key.board.pageId,'rat-trials');
 assert(!l.walking&&l.playing);assert.equal(l.view().selected,21);
 pick('rat-focus');assert.equal(l.layer,'solid');tap('KeyE');tap('KeyE');
 const r=l.heat.players.get('You');
 assert.equal(l.layer,'inside');assert.equal(l.heat.players.size,2);
 l.refresh(0);l.refresh(200);assert.equal(l.heat.clock,0);
 tap('KeyV');pick('rat-never');send('KeyW',true);
 l.refresh(400);l.refresh(500);send('KeyW',false);
 assert.equal(l.heat.clock,12);assert.equal(r.goal.active,true);
 const scene=l.display(game.getState());
 assert.equal(scene.map.ratWorld.courses.length,100);
 assert.equal(scene.ratLens.level,21);assert.equal(scene.ratLens.selected,21);
 assert(scene.markers.some(v=>v.kind==='ratRival'));
 for(const layer of ['avatar','solid','glass']){
  tap('KeyV');tap('Back');assert.equal(l.layer,layer);
 }
 tap('KeyV');tap('Back');assert.equal(c.ratLens,null);
 assert.equal(key.win.listeners.get('keydown').length,1);
 assert.deepEqual(game.getState().actor,stationary);
 assert.equal(game.getState().map,before.map);assert.equal(game.getState().tick,before.tick);
 assert.deepEqual(f.launches,[]);
});

test('a Trials jump retains the driver and camera inputs without a recorded opponent',async t=>{
 async function run(which){
  const {game,c,stationary,key,send,tap,pick}=keyboardStation(t);
  key.board.openApps();pick('app.rat-map');
  const l=c.ratLens;
  tap('KeyV');pick('rat-trials');
  await l.loadTrials();await new Promise(resolve=>setImmediate(resolve));
  assert.equal(key.board.pageId,'rat-trials');
  pick('rat-course');pick('rat-trials-0');pick('rat-trial-3');
  tap('KeyV');pick('rat-control');
  for(const id of ['rat-opponent','rat-rival-1','rat-rival-2'])assert(!key.command(id),id);
  pick('rat-enter');
  assert.equal(l.layer,'avatar');assert.equal(l.view().branch,undefined);
  const h=l.heat,driver=h.players.get('You');
  assert.deepEqual([...h.players.keys()],['You']);
  const before=structuredClone(driver.body);
  send('KeyW',true);l.refresh(0);l.refresh(17);send('Space',true);
  if(which)tap(which);
  l.refresh(25);l.refresh(50);l.refresh(66);
  send('Space',false);send('KeyW',false);
  assert.equal(l.layer,which?'inside':'avatar');
  assert.equal(h.clock,7);assert(!driver.body.grounded);assert.notDeepEqual(driver.body,before);
  const sample=structuredClone(driver.body);
  assert.equal(l.heat,h);assert(!driver.body.warpSequence);
  assert.equal(h.players.size,1);assert.deepEqual(l.view().racers,[]);
  tap('KeyV');l.refresh(366,true);assert.equal(h.clock,7);
  assert.equal(key.board.pageId,'rat-trials');tap('Back');
  for(let i=0;i<4&&c.ratLens;i++){tap('KeyV');tap('Back');}
  assert(!c.ratLens);assert.deepEqual(game.getState().actor,stationary);
  return sample;
 }
 const direct=await run(null);
 for(const change of ['KeyE','Equal'])assert.deepEqual(await run(change),direct);
});
