import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {setImmediate as settle} from 'node:timers/promises';
import test from 'node:test';
import {createFeatureKeyboard} from '../plate/feature-keyboard.js';
import {arrivalBank,atArrival,withArrivalBank,loadInspection} from '../plate/arrival-cabinets.js';
import {districtServiceAt} from '../plate/district-service.js';
import {atBonusEntrance} from '../plate/bonus-gallery.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {openBotMenu} from '../plate/bot-play-commands.js';
import {openRatLens} from '../plate/rat-course/cabinet.js';
import {RAT_MAPS} from '../plate/rat-maps.js';
import {joinWorld,syncWorld,leaveWorld} from '../spacetimedb/src/world-service.mjs';
import {entryName,entryNameHint,sameGuest,openGameEntry,entryDestinations} from '../plate/game-entry.js';
import {guestDisplayName,readGuestName} from '../plate/online-profile.js';

const read=path=>readFileSync(new URL(path,import.meta.url),'utf8').replaceAll('\r\n','\n');
const ui=read('../plate/plate-ui.js');
function part(from,to){
  const a=ui.indexOf(from),b=ui.indexOf(to,a+1);
  assert(a>=0 && b>a,from);
  return ui.slice(a,b);
}
// Use the shipping command board, fields and cabinet handlers. Only the event
// document and drawing target are inert, as in the mounted Jungle checks.
const boardSource=read('./command-board-movement.test.mjs');
const core=boardSource.slice(boardSource.indexOf('class Events'),boardSource.indexOf('const choices='))
  .replaceAll('import.meta.url','moduleURL');
const fixture=runInNewContext(core+'\nfixture',{Event,URL,moduleURL:import.meta.url,readFileSync,runInNewContext});

function mounted(t,remote,savedName=null){
  let menu;
  const f=fixture(new Map(),null,()=>[...(menu?.phoneApps()||[]),{id:'display-case',label:'Display casing',run:()=>menu.edit()}]),{board,panel,win,doc,root,canvas}=f,notices=[],remembered=[],events=[];
  win.navigator={};win.document=doc;
  const make=doc.createElement;
  doc.createElement=tag=>{
    const node=make(tag);
    Object.defineProperty(node,'childElementCount',{get:()=>node.children.length});
    if(tag==='input'){
      node.setAttribute('type','text');
      Object.assign(node,{getClientRects:()=>[{}],select(){this.selectionStart=0;this.selectionEnd=this.value.length;}});
    }
    if(tag==='canvas')node.getContext=()=>new Proxy({},{get:()=>()=>{}});
    return node;
  };
  runInNewContext(read('../plate/plate-touch.js'),{window:win,AbortController});
  const keyboard=createFeatureKeyboard(root,()=>board,m=>notices.push(m));
  const game=remote?.game??createPlateGame(null,{sharedJungleGround:sharedJungleWorld});
  const world=remote?.world??createWorldPlay(game,()=>null,m=>notices.push(m));
  if(!remote)game.start({mode:'play'});
  const c={root,game,world,entryName,entryNameHint,sameGuest,openGameEntry,entryDestinations,
    arrivalBank,atArrival,loadInspection,districtServiceAt,atBonusEntrance,
    commandBoard:true,program:false,touchDeck:board,renderer:{},canvas,openRatLens,openBotMenu,
    sandbox:null,laVisit:null,laRequest:null,transfer:null,courtyardTour:null,raceSpectator:false,
    isHollowSoul:()=>false,hubId:'backup-strats',
    startFeature:(...args)=>Object.assign(keyboard.begin(...args),{game,world,releaseInputs:()=>game.clearInput()}),closeDialog:()=>board.close(),releaseInputs:()=>game.clearInput(),
    takeControl:()=>world.takeOver(),lessonOpen:false,featureKeyboard:keyboard,integrated:true,
    document:{hidden:false,dispatchEvent:event=>events.push(event.type),body:{classList:{contains:id=>id==='paused'?c.paused:id==='playing'&&c.playing}}},Event,
    currentDialog:null,panel,reviveOptics:null,turnRendering:null,cardTable:null,displayFrame:null,
    lastPad:{},savedSceneHolds:new Set(),frame(){},requestAnimationFrame:()=>1,cancelAnimationFrame(){},
    playing:true,paused:false,
    currentWorldHost:()=>remote,updateHud(){},readWorldGuestName:()=>readGuestName({document:{cookie:savedName===null?'':'wf-guest-name='+encodeURIComponent(savedName)}}),writeGuestName:name=>remembered.push(name),
    knownMaps:new Map([['rat-001',{}]]),loadoutRepaint:false,ratLens:null,
    choosingEntry:true,entryVisit:null,toast:m=>notices.push(m),$:id=>({click(){assert.equal(id,'close-game');c.closed=true;}})};
  Object.defineProperty(game,'ratLens',{get:()=>c.ratLens});
  menu=runInNewContext([
    part('const shellActive = ()','const params = new URLSearchParams'),
    part('const controlsBlocked=','\n'),
    part('function syncShell() {','function openEntry() {'),
    part('function enter(id, storyFile','function openTextMe('),
    part('function localCourtyard(','function runWorldAction('),
    part('function ratPracticeAvailable(','function openDevice('),
    part('function chooseDestination(','function nameCommands('),
    part('function interact() {','function message(title, text)'),
    part('function pickCabinet(id,point)','function stepDevice(delta)'),
    '({start:()=>{'+part('if(choosingEntry)chooseDestination(','\n')+'},phoneApps:entryPhoneApps,edit:editDisplayCase,exit:leaveEntry,leave:leaveRatMap,map:openRatMapCommands,use:interact,tap:pickCabinet})'
  ].join('\n'),c);
  t.after(()=>{board.close();c.ratLens?.close();game.destroy();});
  function pick(id){
    const target=f.command(id);assert.ok(target,id);
    panel.emit('click',{target});
  }
  async function submit(name){
    const field=board.editingField;assert.ok(field,'mounted name field');
    field.value=name;
    field.emit('keydown',{key:'Enter'});
    await settle();
  }
  const back=()=>win.MAXCommandBoard.current(doc).bumperInput('board.back','bumper:tap','click');
  c.syncShell();menu.start();
  f.context({backFromPlay:()=>{if(c.choosingEntry)menu.exit();}});
  return {c,menu,f,board,pick,back,submit,remembered,notices,game,world,events};
}

test('new names preserve accents and display case while legacy device records keep the existing reader',()=>{
  assert.equal(entryName('e\u0301Lan'),'éLan');
  assert.equal(entryName('ＭaX'),'MaX');
  assert.equal(entryName('林'),'林');
  for(const raw of [null,'',' Ada','Ad a','Ada!','A_','A-','A2','A２','A\n','A'.repeat(21)])assert.equal(entryName(raw),null,raw);
  assert.equal(entryName('A'.repeat(20)),'A'.repeat(20));
  assert.equal(guestDisplayName('Old-Name 7'),'Old-Name 7');
  assert(sameGuest('LoRe','lore'));assert(!sameGuest('LoRe','Lord'));assert(!sameGuest(null,null));
});
test('an unadmitted runtime has actual null identity and a blank editor, not a synthetic player name',async t=>{
  const {c,world,pick,board,submit,remembered,notices}=mounted(t);
  assert.strictEqual(world.playerName,null);
  for(const value of [null,undefined,'']){
    assert.equal(world.setPlayerName(value),false);
    assert.strictEqual(world.playerName,null);
  }
  pick('free');
  assert.equal(board.editingField.value,'');
  await submit('');
  assert.strictEqual(world.playerName,null);
  assert.equal(c.choosingEntry,true);
  assert.deepEqual(remembered,[]);
  assert.equal(notices.pop(),entryNameHint);
});
test('a saved guest name prefills the editor but does not become identity before acceptance',async t=>{
  const {c,world,pick,board,submit,remembered}=mounted(t,undefined,'Mira');
  assert.strictEqual(world.playerName,null);
  pick('free');
  assert.equal(board.editingField.value,'Mira');
  assert.strictEqual(world.playerName,null);
  await submit('Mira');
  assert.equal(world.playerName,'Mira');
  assert.equal(c.choosingEntry,false);
  assert.deepEqual(remembered,['Mira']);
});
test('only registered playable destinations are offered and Back returns to the same title',t=>{
  const {c,f,board,game,pick,back}=mounted(t);
  assert.equal(board.pageId,'entry-destinations');
  for(const id of ['free','rat'])assert(f.command(id),id);
  assert(!f.command('revive'));
  assert(!f.command('demo'));assert(!f.command('subgame-0'));assert(!f.command('arc'));
  const s=game.getState();
  const disabled={...s,devices:s.devices.map(d=>({...d,availability:'exhibit'}))};
  assert.deepEqual(entryDestinations(disabled,{shared:false,practice:true}).map(d=>d.id),['free']);
  game.step(240);assert.equal(game.getState().tick,240);
  assert.deepEqual(game.getState().actor,s.actor);
  pick('free');back();assert.equal(board.pageId,'entry-destinations');back();
  assert(c.closed);assert.equal(c.world.playerName,null);assert.equal(c.world.status().mode,'idle');
});
test('a non-admitting Display casing command cannot strand Back on the dark receiving surface',t=>{
  const {c,board,pick,back,notices}=mounted(t);
  pick('free');
  board.openMenu();
  pick('app.display-case');
  assert.equal(notices.at(-1),'Enter Game to choose a player name.');
  assert.equal(board.pageId,null);
  back();
  assert.equal(c.closed,true);
});
test('the same receiving keyboard can choose phone mode without admitting a player',t=>{
  const {c,f,board,pick,events,world}=mounted(t);
  assert.equal(board.pageId,'entry-destinations');
  assert(!board.editingField);
  assert.equal(f.command('phone-control').querySelector('.cb-key-name').textContent,'Connect to Phone');
  pick('phone-control');
  assert(c.closed);
  assert.equal(c.entryVisit,null);
  assert.equal(world.playerName,null);
  assert.deepEqual(events,['max-connect-phone']);
});
test('Connect to Phone also belongs to the first unadmitted Menu page from the name field',t=>{
  const {c,pick,events,world,f,board,menu}=mounted(t);
  pick('free');
  assert(board.editingField);
  board.openMenu();
  assert.equal(menu.phoneApps()[0].id,'phone-control');
  assert(f.command('app.phone-control'));
  pick('app.phone-control');
  assert(c.closed);
  assert.strictEqual(world.playerName,null);
  assert.deepEqual(events,['max-connect-phone']);
});
test('the same World and actor advance behind the outer title, through the name field and into play',async t=>{
  const {game,world,c,menu,pick,submit,remembered}=mounted(t);
  const start=game.getState(),key=game.playerSavePositionKey();
  c.playing=false;c.root.hidden=true;c.syncShell();game.step(120);
  assert.equal(game.getState().tick,120);
  c.document.hidden=true;c.syncShell();game.step(60);assert.equal(game.getState().tick,120);
  c.document.hidden=false;c.paused=true;c.syncShell();game.step(60);assert.equal(game.getState().tick,120);
  c.paused=false;c.playing=true;c.root.hidden=false;c.syncShell();menu.start();
  pick('free');game.step(120);
  assert.equal(game.getState().tick,240);assert.equal(world.playerName,null);
  assert.equal(game.getState().arrival,start.arrival);
  assert.equal(game.playerSavePositionKey(),key);
  await submit('Ria');
  assert.equal(game.getState().tick,240);assert.equal(game.getState().map,start.map);
  assert.deepEqual(game.getState().actor,start.actor);assert.equal(world.playerName,'Ria');
  assert.deepEqual(remembered,['Ria']);
  game.press('right');game.step(36);game.press('right',false);
  assert.equal(game.getState().tick,276);assert.notEqual(game.getState().actor.x,start.actor.x);
  c.paused=true;c.syncShell();game.step(36);assert.equal(game.getState().tick,276);
});
test('free spawn, naming and case-only edits preserve the existing body',async t=>{
  const {c,menu,game,pick,submit,remembered,notices}=mounted(t);
  const before=game.getState().actor;
  pick('free');await submit('Joy2');assert.equal(notices.pop(),entryNameHint);
  assert.equal(c.choosingEntry,true);assert.deepEqual(remembered,[]);
  await submit('JoY');
  assert.deepEqual(c.world.view(game.getState()).actor,{...before,name:'JoY'});
  assert.equal(c.choosingEntry,false);assert.equal(game.getState().ratRaceActive,false);
  menu.edit();await submit('Other');assert.equal(c.world.playerName,'JoY');
  await submit('jOy');assert.deepEqual(remembered,['JoY','jOy']);
  assert.deepEqual(c.world.view(game.getState()).actor,{...before,name:'jOy'});
  assert.deepEqual(game.getState().actor,before);
  game.step(1);assert.equal(game.getState().tick,1);
});
test('Rat Race automatically opens the original cockpit and the named avatar drives on the course',async t=>{
  const {c,menu,game,pick,submit}=mounted(t);
  const before=game.getState().actor;
  pick('rat');await submit('Ria');
  await t.waitFor(()=>assert(c.ratLens));
  const lens=c.ratLens;
  assert.equal(lens?.id,'drive-rat-race');assert.equal(lens.layer,'inside');
  assert.equal(lens.display(c.world.view(game.getState())).actor.name,'Ria');
  assert.equal(lens.heat.players.size,5);assert(lens.trial.bots.allowed());assert.equal(lens.trial.bots.status().owner,'Ria');
  assert.equal(lens.view().actor.name,'Ria');
  lens.hold('forward',true);lens.tick();lens.hold('forward',false);
  assert.equal(lens.heat.clock,1);
  menu.leave();assert.equal(c.ratLens,null);assert.deepEqual(c.world.view(game.getState()).actor,{...before,name:'Ria'});
});
test('the retired third shortcut cannot take a name, open a scene or move the player',t=>{
  const {game,world,f,board,remembered,back}=mounted(t);
  const before=game.getState();
  // The third destination stays empty. Hardware remap has no function cap.
  assert.equal(f.cap('KeyE').dataset.command,undefined);
  for(const type of ['keydown','keyup'])f.win.emit(type,{code:'KeyE',key:'e',target:f.canvas});
  assert.equal(board.pageId,'entry-destinations');assert(!board.editingField);
  assert.equal(f.cap('F2'),null);
  assert.equal(f.command('board.remap').dataset.source,'F2');
  for(const type of ['keydown','keyup'])f.win.emit(type,{code:'F2',key:'F2',target:f.canvas});
  assert.equal(f.panel.dataset.view,'remap');back();
  assert.equal(board.pageId,'entry-destinations');
  assert(!board.editingField);
  assert.deepEqual(remembered,[]);assert.equal(world.status().mode,'idle');
  assert.deepEqual(game.getState().actor,before.actor);
  // An older device descriptor is not permission to start the retired game.
  const legacy={...before,devices:before.devices.map(d=>({...d,availability:'playable'}))};
  for(const shared of [false,true])
    assert.deepEqual(entryDestinations(legacy,{shared,practice:true,race:true}).map(d=>d.id),['free','rat']);
});

test('the upright cabinet and driving shell are exhibits, including inherited playable descriptors',()=>{
  const notices=[];
  const open=runInNewContext(part('function openDevice(','function zeroFiles(')+'\nopenDevice',
    {program:false,openDialog:assert.fail,offersInstallers:()=>false,message:(...args)=>notices.push(args)});
  const label=runInNewContext(part('function retiredCabinet(','function openInstruments(')+'\ncabinetMenuName',
    {deviceName:device=>device.name});
  const game=createPlateGame(null,{maps:RAT_MAPS});
  const {devices}=game.start({mode:'play'});
  for(const id of ['subgame-3','drive-revive']){
    const device=devices.find(d=>d.id===id);
    for(const d of [device,{...device,availability:'playable'}]){
      assert.equal(label(d),device.name+' · Exhibit only');
      open(d);
      assert.deepEqual(notices.pop(),[device.name,'This cabinet is unavailable.']);
    }
  }
  assert.equal(label(devices.find(d=>d.id==='subgame-2')),'Rat Race');
  game.destroy();
});

test('no shipped MAX module loads the retired practice field, shared scene or their bots',()=>{
  const {files,startup}=JSON.parse(read('../map-stream-manifest.json'));
  for(const url of [...Object.keys(files),...startup])
    assert.doesNotMatch(url,/^\/plate\/revive(?:\/|-(?:scene|shared)\.js)/);
  assert(!ui.includes('revive:solo'));
  assert(!ui.includes('startRevive'));
});

// Same transport, server reducers, simulated clock and per-device identities
// as world-room-admission. Let the picker initiate the join in this fixture.
function inMemoryHost(t){
  const source=read('./world-room-admission.test.mjs');
  const helper=source.slice(source.indexOf('function table('),source.indexOf('function keyboard('))
    .replace('    await connect();','');
  return runInNewContext(helper+'\nfixture(t)',{t,assert,settle,EventTarget,URL,Response,
    createPlateGame:()=>createPlateGame(null,{maps:RAT_MAPS,sharedJungleGround:sharedJungleWorld}),
    createWorldPlay,joinWorld,syncWorld,leaveWorld});
}
for(const destination of ['free','rat'])test(destination+' waits for the host frame before entering as one guest',async t=>{
  const server=inMemoryHost(t),actor=await server.player('Cora');
  const {world,c,pick,submit,board,game,remembered,notices}=mounted(t,actor);
  assert(!board.editingField);
  pick(destination);await submit('CoRa');
  assert.equal(board.pageId,'entry-arrival',notices.join(' '));
  assert.equal(world.status().connection,'confirming');
  assert.deepEqual(remembered,[]);assert.equal(c.ratLens,null);assert.equal(game.getState().ratRaceActive,false);
  await server.advance();
  assert.equal(world.status().connection,'connected',world.status().message);
  await c.entryVisit.refresh();await settle();
  assert.equal(c.choosingEntry,false,notices.join(' '));assert.equal(world.view(game.getState()).actor.name,'CoRa');
  assert.equal(world.status().name,'CoRa');assert.deepEqual(remembered,['CoRa']);
  if(destination==='rat'){
    assert.equal(c.ratLens,null);
    await server.advance(600);
    assert.equal(world.frame.app.room,'rat');assert(game.getState().ratRaceActive);
  }else assert.equal(world.frame.app.room,'world');
});
test('Back before the first receipt releases the seat and cannot launch a cabinet late',async t=>{
  const server=inMemoryHost(t),actor=await server.player('Tara');
  const {c,board,pick,back,submit,world,remembered}=mounted(t,actor);
  pick('rat');await submit('Tara');assert.equal(board.pageId,'entry-arrival');back();
  assert.equal(board.editingField?.value,'Tara');
  await server.advance(1000);await c.entryVisit.refresh();
  assert.equal(world.status().mode,'idle');assert.equal(c.ratLens,null);assert.deepEqual(remembered,[]);
  assert.equal(server.calls.filter(call=>call.method==='world_leave').length,1);
});
test('case variants on a different device cannot displace a human or inherit saved progress',async t=>{
  const server=inMemoryHost(t),owner=await server.player('Mika');
  await owner.connect();
  const stored=server.db.worldProfile.key.find('mika/mika').progress;
  const {board,pick,submit,c,world,remembered}=mounted(t,await server.player('Remy'));
  pick('free');await submit('mIKA');
  assert.equal(board.pageId,'entry-declined');assert.equal(c.choosingEntry,true);
  assert.equal(world.status().mode,'idle');assert.equal(owner.world.status().connection,'connected');
  assert.equal(server.db.worldProfile.key.find('mika/mika').progress,stored);
  assert.deepEqual(remembered,[]);assert.equal([...server.db.worldSeat.iter()].length,1);
  pick('name');await submit('Remy');await server.advance();await c.entryVisit.refresh();
  assert.equal(world.status().name,'Remy');assert.equal(owner.world.status().name,'Mika');
  assert.equal([...server.db.worldSeat.iter()].length,2);
});

function press(f,id){
  const key=f.command(id);
  assert.ok(key,id);
  f.panel.emit('pointerdown',{target:key,pointerId:5,pointerType:'touch'});
  f.doc.hit=key;
  f.win.emit('pointerup',{target:key,pointerId:5,pointerType:'touch'});
}
function order(f,menu,urgency,id){
  menu.map();
  press(f,'bot-game');
  assert(!f.command('bot-choose-revive'));
  const dial=f.root.querySelectorAll('input').find(e=>e.type==='range');
  assert.ok(dial,'mounted urgency range');
  dial.value=String(urgency);dial.emit('input');
  assert.match(dial.getAttribute('aria-valuetext'),new RegExp('Urgency '+urgency));
  press(f,'bot-choose-'+id);
}

test('a named local bot receives a tap, yields to a pilot and hands back before an urgent game change',async t=>{
  const {c,menu,f,pick,submit}=mounted(t);
  pick('rat');await submit('Ria');
  await t.waitFor(()=>assert(c.ratLens));
  const lens=c.ratLens,r=lens.trial.r,body=r.body,bots=lens.trial.bots;
  for(let i=0;i<90;i++)lens.tick();
  assert.ok(r.body.grounded);
  menu.map();press(f,'bot-jump');
  lens.tick();assert.equal(lens.heat.clock,91);assert.ok(!r.body.grounded);
  menu.map();press(f,'bot-pilot');
  assert.ok(bots.status().manual);
  lens.hold('backward',true);
  for(let i=0;i<150;i++)lens.tick();
  lens.hold('backward',false);assert.equal(bots.status().thought,'control');
  menu.map();press(f,'bot-pilot');lens.tick();
  assert.equal(bots.status().thought,'play');assert.equal(r.body,body);
  assert.equal(bots.request('revive',100),false);
  order(f,menu,76,'free');lens.tick();
  assert.equal(c.ratLens,null);assert.equal(c.world.playerName,'Ria');
  assert.equal(r.phase,'retired');assert.equal(bots.allowed(),false);
  assert.equal(bots.pilot(true),false);
});

test('a low numeric request crosses from the real Level 1 finish to the next supported start',async t=>{
  const {c,menu,f,pick,submit}=mounted(t);
  pick('rat');await submit('Ria');
  await t.waitFor(()=>assert(c.ratLens));
  const lens=c.ratLens,heat=lens.heat,r=lens.trial.r,body=r.body;
  order(f,menu,27,23);
  assert.deepEqual(lens.trial.bots.status().pending,{target:23,urgency:27});
  assert.equal(heat.journal.filter(e=>e.kind==='entry').length,5);
  for(const starter of heat.players.values()){
    assert.equal(starter.carry,1);assert.equal(starter.bank,0);
  }
  const supports=[];
  let finish;
  for(let i=0;i<30000&&lens.heat===heat;i++){
    lens.tick();
    if(r.phase==='finished'&&!finish)finish=i+1;
    if(r.support!==supports.at(-1)&&supports.length<4)supports.push(r.support);
  }
  assert.ok(finish>0);assert.equal(r.bank,75);assert.equal(r.count,75);assert.equal(r.gate,3);assert.equal(r.phase,'finished');assert.ok(!r.eligible);
  assert.equal(lens.trial.r.level,23);assert.equal(lens.trial.r.body,body);
  assert.equal(lens.trial.r.body.grounded,true);
  assert.equal(lens.trial.bots.status().game,23);
  const destination=lens.trial.r;
  for(let i=0;i<9000&&destination.phase==='running';i++)lens.tick();
  assert.equal(destination.phase,'finished');
  t.diagnostic(JSON.stringify({supports,finish,entry:destination.seat.support,canopy:destination.clock}));
});

test('a cancelled name entry discards late local preparation without creating a second entry page',async t=>{
  const {c,board,back,pick,submit,remembered}=mounted(t);
  const wait=Promise.withResolvers();
  let closed=0;
  c.openRatLens=()=>({startBot:()=>wait.promise,mounted:()=>true,close(){closed++;}});
  pick('rat');await submit('Ria');assert.equal(board.pageId,'entry-arrival');
  back();wait.resolve(true);await settle();
  assert.equal(c.ratLens,null);assert.equal(closed,1);assert.deepEqual(remembered,[]);
});

test('the connected cabinet paints live entrants through the opening, then walks between the two road trials',async t=>{
  const {c,menu,f,pick,submit,game,world}=mounted(t);
  pick('rat');await submit('Ria');
  await t.waitFor(()=>assert(c.ratLens));
  const lens=c.ratLens,opening=lens.heat,parked=world.view(game.getState());
  const {PLATE_SCALE:S}=await import('../plate/plate-movement.js');
  const first=new Map(),moved=new Set();
  for(let tick=0;tick<=2400;tick++){
    const frame=lens.display(parked),view=frame.ratLens;
    assert.equal(frame.tick,tick);assert.equal(view.racers.length,4);
    for(const item of [view.actor,...view.racers]){
      const {body:b}=opening.players.get(item.name);
      assert.deepEqual([item.x,item.y,item.z],[b.x/S,b.y/S,b.z/S]);
      if(!first.has(item.name))first.set(item.name,[b.x,b.y,b.z]);
      else if(first.get(item.name).some((v,i)=>v!==[b.x,b.y,b.z][i]))moved.add(item.name);
    }
    for(const guest of view.visitors)assert.ok(!opening.players.has(guest.name));
    if(tick<2400)lens.tick();
  }
  assert.equal(moved.size,5);
  order(f,menu,76,21);lens.tick();
  assert.equal(lens.heat.level,21);assert.equal(lens.heat.players.size,3);
  assert.equal(opening.players.get('Ria').phase,'retired');
  const body=lens.trial.r.body;
  for(const target of [57,21]){
    const prior=lens.heat,r=lens.trial.r;
    order(f,menu,27,target);
    if(prior.level===21){
      for(let i=0;i<120;i++)lens.tick();
      lens.hold('dash',true);lens.tick();lens.hold('dash',false);
      assert.equal(lens.trial.bots.status().thought,'control');
      lens.tick();assert.equal(lens.trial.bots.status().thought,'play');
    }
    let road=false;
    for(let i=0;i<44000&&lens.heat===prior;i++){
      lens.tick();
      if(r.physical===87)road=true;
    }
    assert.equal(r.phase,'finished');assert.equal(prior.order.length,3);
    assert.ok(road);assert.equal(lens.heat.level,target);assert.equal(lens.trial.r.body,body);
    if(prior.level===21){assert.equal(r.place,1);assert.equal(r.elapsed,1355);}
    t.diagnostic(JSON.stringify({from:prior.level,target,elapsed:r.elapsed,travel:r.travelClock}));
  }
});


async function walkToArrival(t,view){
  const h=mounted(t),{game,pick,submit,world}=h;
  pick('free');await submit('Orla');assert.equal(world.playerName,'Orla');
  let state=game.getState();
  const bank=arrivalBank(state),door=bank.find(d=>d.view===view);
  assert.deepEqual(bank.map(d=>d.view),['atlas','hall','park','main']);assert(door);
  assert.equal(atArrival(state),null);
  assert.equal(withArrivalBank(state).devices.length,state.devices.length+bank.length);
  assert(!state.map.devices.some(d=>d.id===door.id));
  for(let i=0;i<180&&atArrival(state)!==door;i++){
    game.setAnalog((door.x-state.actor.x)/74,(door.z+50-state.actor.z)/74);
    game.step();state=game.getState();
    assert(state.actor.grounded);
  }
  game.clearInput();assert.equal(districtServiceAt(state,true),door);
  assert.equal(districtServiceAt(state,false),null);
  return {...h,door};
}

test('named Free spawn visits all four arrival doors on the main clock and restores the original pose',async t=>{
  let matched;
  for(const view of ['atlas','hall','park','main']){
    const {menu,c,board,back,game,door,notices,world,f}=await walkToArrival(t,view);
    const before=game.getState();
    const mod=await loadInspection(door.id);
    assert.equal(!!mod.park,view==='park');
    if(view==='park'){
      assert.equal(mod.inspectMap(before,door.id,null),null);
      assert.equal(mod.inspectMap(before,door.id,null,{...mod.park,revision:'stale'}),null);
    }
    if(view==='hall')menu.tap(door.id);else assert(menu.use());
    assert.equal(board.pageId,'rat-inspect-loading');
    await t.waitFor(()=>assert(c.ratLens,notices.join(' ')),{timeout:15000});
    const lens=c.ratLens;
    assert.equal(lens.id,door.id);assert.equal(lens.layer,'glass');assert(lens.mounted(before));
    assert.equal(lens.walking,true);assert(!lens.practice());assert(!await lens.loadTrials());
    assert(!lens.heat);assert(!lens.playing);
    assert.equal(lens.view().placementOverview,view==='atlas'||view==='park');
    assert.equal(lens.view().inspection.candidate,view==='hall'||view==='park');
    const exterior=p=>p.id.startsWith('rat-001-park-');
    assert.equal(lens.world.ratWorld.pieces.filter(exterior).length,view==='park'?17:0);
    assert.equal(lens.world.space.plates.filter(exterior).length,view==='park'?17:0);
    assert.equal(before.map.space.plates.some(exterior),false);
    assert.equal(!!lens.world.ratWorld.approach,view==='park');
    assert.equal(!!lens.world.ratWorld.gallery,view==='hall');
    assert.equal(lens.world.worldLayout.places.length,0);
    assert.equal(lens.world.jungleGround.exterior.plates.length,0);
    assert.equal(lens.world.ratWorld.courses.length,100);
    assert.equal(lens.world.space.terrainRevision,'rat-001/safe-side-2/atlas-2');
    lens.refresh(0);assert(lens.image());
    menu.map();assert.equal(board.pageId,'rat-walk');
    assert(!c.touchDeck.editingField);
    for(const key of ['rat-trials','rat-practice'])assert(!f.command(key));
    const advance=()=>{assert(menu.use());};
    // The first Back leaves the glass through the real Map page. Enter
    // again, then step into the projection with ordinary Use.
    back();assert.equal(c.ratLens,null);
    assert(menu.use());await t.waitFor(()=>assert(c.ratLens));
    for(const layer of ['solid','avatar','inside']){
      advance();assert.equal(c.ratLens.layer,layer);
    }
    const current=c.ratLens,scene=current.display(game.getState());
    const live=current.walker.body;
    current.refresh(0);
    assert.equal(game.getState().character,before.character);
    assert.equal(game.getState().map,current.world);
    assert.equal(current.walker.clock,0);
    assert.equal(scene.devices.length,0);assert.deepEqual(scene.peers,[]);
    assert.equal(scene.raceExteriorVisible,false);
    assert.equal(scene.actor.grounded,true);assert(!scene.race);
    if(view==='park'){
      assert.equal(current.walker.support,'rat-001-gallery-turn');
      const {eyeHeading}=await import('../plate/avatar-eye.js');
      const {PLATE_SCALE:S}=await import('../plate/plate-movement.js');
      const {park}=await loadInspection(door.id),b=current.walker.body;
      current.turn(eyeHeading(b)/.008,0);
      for(const [n,support]of [[2,'park-turn'],[3,'park-terrace'],[2,'park-turn'],[1,'gallery-turn']]){
        const [x,y,z]=park.route[n];
        for(let j=0;j<1700;j++){
          const dx=x-b.x/S,dz=z-b.z/S,d=Math.hypot(dx,dz);
          const slow=Math.max(18,d),stop=d<2.2&&b.grounded;
          current.analog(stop?0:-dx/slow,stop?0:-dz/slow);game.step();
          assert.equal(current.walker.phase,'running');assert.equal(current.walker.body,b);
          assert(!b.warpSequence);assert(!current.heat);
          if(stop&&Math.hypot(b.vx,b.vz)<.001*S)break;
        }
        current.analog(0,0);
        assert.equal(current.walker.support,'rat-001-'+support);
        assert(Math.hypot(x-b.x/S,y-b.y/S,z-b.z/S)<4);
      }
      assert.equal(game.courtyardMap.space.plates.some(exterior),false);
      t.diagnostic('Void approach and return '+current.walker.clock+' ticks');
    }
    if(view==='main'||view==='hall'){
      assert.equal(current.walker.support,'rat-011-records');
      if(!matched)matched=structuredClone(current.walker.body);
      else assert.deepEqual(current.walker.body,matched);
    }
    const start=structuredClone(current.walker.body);
    current.hold('forward',true);
    const priorClock=current.walker.clock;
    for(let k=0;k<12;k++)current.tick();
    assert.deepEqual(live,start);
    game.step(12);current.hold('forward',false);
    assert.equal(current.walker.clock,priorClock+12);
    assert.equal(current.walker.body,live);
    assert.equal(game.getState().actor.z,live.z/4096);
    assert.notDeepEqual(current.walker.body,start);assert(!current.walker.body.warpSequence);
    const last=before.tick+current.walker.clock;
    assert.equal(game.getState().tick,last);
    current.refresh(25,true);
    game.step(600);assert.equal(game.getState().tick,last);
    for(const layer of ['avatar','solid','glass']){
      menu.map();back();assert.equal(c.ratLens.layer,layer);
    }
    menu.map();back();assert.equal(c.ratLens,null);
    assert(!current.image());assert.equal(world.playerName,'Orla');
    const after=game.getState();
    assert.equal(before.arrival,after.arrival);assert.equal(last,after.tick);
    assert.equal(after.character,before.character);
    assert.equal(before.map,after.map);assert.deepEqual(before.actor,after.actor);
    assert.equal(before.selectedDeviceId,after.selectedDeviceId);
    game.step();assert.equal(game.getState().tick,last+1);
  }
});

test('leaving or losing a door while loading cannot take the controller back',async t=>{
  const {c,menu,board,back,game}=await walkToArrival(t,'atlas');
  let finish;
  const wait=new Promise(resolve=>{finish=resolve;});
  c.loadInspection=()=>wait;
  assert(menu.use());assert.equal(board.pageId,'rat-inspect-loading');back();
  finish(await loadInspection());await settle();assert.equal(c.ratLens,null);
  c.loadInspection=loadInspection;
  assert(menu.use());game.setRatRaceActive(true);await settle();
  assert.equal(c.ratLens,null);assert.equal(arrivalBank(game.getState()).length,0);
});

for(const beforeRefresh of [true,false]){
  test('Atlas accepts held Forward and a Jump tap on focus with the first tick '+(beforeRefresh?'before':'after')+' refresh',async t=>{
    const {c,menu,game}=await walkToArrival(t,'atlas');
    assert(menu.use());await t.waitFor(()=>assert(c.ratLens));
    const lens=c.ratLens;
    assert(menu.use());assert.equal(lens.layer,'solid');
    assert(menu.use());assert.equal(lens.layer,'avatar');
    const {body}=lens.walker,{x,y,z}=body;
    lens.hold('forward',true);
    lens.hold('jump',true);lens.hold('jump',false);
    if(!beforeRefresh)lens.refresh(100);
    game.step();
    assert.equal(lens.walker.clock,1);
    assert.equal(body.grounded,false);
    assert(body.y<y);
    lens.refresh(120);
    game.step(10);
    assert.notDeepEqual([body.x,body.z],[x,z]);
    lens.hold('forward',false);
    lens.refresh(140,true);game.step(12);assert.equal(lens.walker.clock,11);
    lens.refresh(160);game.step(90);assert(body.grounded);
    assert(lens.back());game.step();assert.equal(lens.walker.clock,101);
    assert(menu.use());lens.hold('jump',true);game.step();
    assert.equal(lens.walker.clock,102);assert(!body.grounded);
  });
}

for(const mode of ['Spring Step','World flight']){
  test(mode+' retains the original player and mode when Atlas walking is unavailable',async t=>{
    const {c,menu,game}=await walkToArrival(t,'atlas');
    assert(mode==='Spring Step'?game.setMovement('spring'):game.setWorldFlight(true));
    const before=game.getState();
    assert(menu.use());await t.waitFor(()=>assert(c.ratLens));
    const lens=c.ratLens;
    assert(menu.use());assert.equal(lens.layer,'solid');
    assert.equal(lens.focus(),false);
    assert.equal(lens.scroll(1),false);
    assert.match(lens.view().hint,/Gravy/);
    assert(menu.use());assert.equal(lens.layer,'solid');
    assert(!lens.walker);assert(!lens.active);assert(!lens.heat);
    menu.leave();
    const after=game.getState();
    assert.equal(after.character,before.character);
    assert.equal(after.movement,before.movement);
    assert.equal(after.worldFlight,before.worldFlight);
    assert.deepEqual(after.actor,before.actor);
    assert.equal(after.map,before.map);
    assert(game.setMovement('gravy'));
    assert(menu.use());await t.waitFor(()=>assert(c.ratLens));
    assert(menu.use());assert(menu.use());assert(c.ratLens.walker);
  });
}

// The existing name picker, command board and live field run unchanged.
// These exercises observe the trial independently of the archived timed routes.
async function namedPractice(t){
  const {c,menu,game,pick,submit}=mounted(t);
  const before=game.getState().actor;
  pick('rat');await submit('Ria');
  await t.waitFor(()=>assert(c.ratLens));
  const lens=c.ratLens,{heat}=lens,owner=heat.players.get('Ria');
  assert.equal(lens.id,'drive-rat-race');assert.equal(lens.layer,'inside');
  assert.equal(lens.display(c.world.view(game.getState())).actor.name,'Ria');
  assert.deepEqual([...heat.players.values()].map(r=>r.number),[7,26,51,75,100]);
  assert.equal(lens.trial.bots.status().owner,'Ria');
  function leave(){
    assert.equal(heat.players.get('Ria'),owner);
    menu.leave();assert.equal(c.ratLens,null);
    assert.deepEqual(c.world.view(game.getState()).actor,{...before,name:'Ria'});
  }
  return {lens,heat,owner,leave};
}
test('089 · watch a named rider and four peers finish the three gates, then return',async t=>{
  const {lens,heat,owner,leave}=await namedPractice(t);
  const riders=[...heat.players.values()];
  for(let i=0;i<40000 && riders.some(r=>r.phase==='running');i++){
    assert.equal(lens.heat,heat);lens.tick();
  }
  for(const rider of riders){
    assert.equal(rider.phase,'finished');
    assert.equal(rider.gate,3);
  }
  assert.equal(owner.place,1);
  t.diagnostic(JSON.stringify({ticks:heat.clock,seats:riders.map(r=>[r.number,r.gate,r.elapsed,r.place])}));
  leave();
});
test('089 · take the controls, move and release the same named rider while peers continue',async t=>{
  const {lens,heat,owner,leave}=await namedPractice(t);
  const bots=lens.trial.bots,peer=heat.players.get('Seat 26'),body=owner.body;
  const pos=r=>[r.body.x,r.body.z],start=pos(owner),peerStart=pos(peer);
  const run=n=>{while(n--)lens.tick();};
  assert.ok(bots.pilot(true));run(24);
  assert.deepEqual(pos(owner),start);assert.notDeepEqual(pos(peer),peerStart);
  const neutral=pos(owner),peerMoved=pos(peer);
  lens.hold('forward',true);run(12);lens.hold('forward',false);
  const forward=pos(owner);assert.notDeepEqual(forward,start);
  assert.ok(bots.pilot(false));run(80);
  assert.equal(owner.body,body);assert.equal(bots.status().manual,false);
  t.diagnostic(JSON.stringify({start,neutral,peerStart,peerMoved,forward,handback:pos(owner)}));
  leave();
});
