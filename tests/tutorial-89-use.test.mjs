import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {occupiesStartingBlock} from '../plate/jungle-lineup.js';
import {raceDriver} from '../plate/rat-race-steering.js';
import {raceWindow} from '../plate/rat-race-window.js';
import {BASIS_SCALE as K} from '../plate/plate-movement.js';
import {districtServiceAt} from '../plate/district-service.js';
import {atBonusEntrance} from '../plate/bonus-gallery.js';
import {newsroomId} from '../plate/newsroom-controls.js';
import {TUTORIAL_GATE} from '../plate/tutorial-rooms.js';

// Exercise the installed board context, countdown and actual Play → Use handler.
// As in tutorial-visit.mjs, stand in for the surrounding DOM, never the mark.
const ui=readFileSync(new URL('../plate/plate-ui.js',import.meta.url),'utf8').replaceAll('\r','');
function part(a,b){
  const i=ui.indexOf(a),j=ui.indexOf(b,i+1);
  assert.ok(i>=0 && j>i,a);
  return ui.slice(i,j);
}
function controls(game,world,options={}){
  const off=()=>false;
  const env={game,world,occupiesStartingBlock,districtServiceAt,atBonusEntrance,newsroomId,TUTORIAL_GATE,
    hubId:'backup-strats',program:false,integrated:true,choosingEntry:false,raceSpectator:null,ratLens:null,transfer:null,nearbyRoom:null,
    isHollowSoul:off,freeFlight:off,canSwitchMode:off,extraViewVisible:false,shellActive:()=>true,
    atRestaurant:()=>null,...options};
  return runInNewContext([
    part('function startUseTarget(','function buildJungleTickets('),
    part('function localCourtyard(','function runWorldAction('),
    part('function interact() {','function message('),
    part('let announcedStart=','function ticketStatus('),
    'const action={'+part("use:{label:'Use',down:","\n")+'};',
    'const board={'+part('readContext:() => {\n      if(ratLens)','\n  });\n  dialogSearch=')+'};',
    'function update(){ const state=game.getState();'+part('offeredStart=startUseTarget(state)','\n')+'return offeredStart; }',
    '({update,offer:startUseTarget,context:board.readContext,press:action.use.down,line:ticketLine})'
  ].join('\n'),env);
}

test('089 · Play offers the real assigned mark, honors other targets and consumes one deliberate Use',async t=>{
  let rider;
  const game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld,stepSandbox(_,actor){if(actor)rider=actor;}});
  t.after(()=>game.destroy());
  game.start({mode:'play'});
  const world=createWorldPlay(game,()=>null,()=>{});
  assert.ok(world.setPlayerName('Ash'));
  const race=world.jungle,keys=controls(game,world);
  const offered=()=>keys.context().keys.includes('use');
  await race.prepare();
  const {id,number}=race.request('race');
  const map=game.courtyardMap,seat=map.sharedJungle.lineup.seats[number-1];
  assert.equal(keys.update(),null);
  assert.equal(offered(),false);
  assert.equal(keys.press(),false);
  for(const [chord,n] of [[['left','backward'],283],[['backward'],538]]){
    for(const key of chord)game.press(key);
    game.step(n);
    for(const key of chord)game.press(key,false);
  }
  assert.equal(keys.update(),null);
  const driver=raceDriver(map,raceWindow(map));
  let steps=0;
  while(game.getState().tick<3529){
    const {stick,crawl}=driver.approachSeat(rider,seat);
    if(!stick)break;
    const power=stick.strength/(K*K);
    game.setAnalog(stick.x*power,stick.z*power);
    game.press('crawl',!!crawl);game.step();steps++;
  }
  game.setAnalog(0,0);game.press('crawl',false);game.step(18);
  assert.ok(steps>0);
  const sample=game.getState(),before=race.ticket;
  assert.ok(occupiesStartingBlock(map.space,seat,sample.actor));
  assert.equal(keys.update(),id);
  assert.equal(offered(),true);
  assert.match(keys.line(before),/Use to lock/);
  assert.deepEqual(race.ticket,before);
  assert.equal(keys.offer({...sample,actor:{...sample.actor,grounded:false}}),null);
  assert.equal(keys.offer({...sample,actor:{...sample.actor,y:sample.actor.y+1/4096}}),null);
  for(const flag of ['nearDeviceId','arcadeRide','passage','storyPad','bonus'])
    assert.equal(keys.offer({...sample,[flag]:true}),null,flag);
  assert.equal(keys.offer({...sample,monkey:{canUse:true}}),null);
  // Supply competing owner signals only at the UI boundary. No map edit.
  const trace=[];
  const service=controls(game,world,{districtServiceAt:()=>({id:'arrival-test'}),
    openArrivalInspection:id=>trace.push(id)});
  assert.equal(service.update(),null);
  assert.ok(service.context().keys.includes('use'));
  assert.equal(service.press(),true);
  const rooms={available:()=>true,state:()=>({currentId:null})};
  const room=controls(game,{...world,waitRooms:rooms},{nearbyRoom:{id:'room'},openChat:id=>trace.push(id)});
  assert.equal(room.update(),null);
  assert.equal(room.press(),true);
  const portal=controls(game,{...world,portalState:{realm:'void'}},{openPortalNetwork:()=>trace.push('portal')});
  assert.equal(portal.update(),null);
  assert.equal(portal.press(),true);
  const transfer=controls(game,world,{ratLens:{focus:()=>false},openRatMapCommands:()=>trace.push('rat-lens')});
  assert.equal(transfer.update(),null);
  assert.equal(transfer.press(),true);
  const device=controls({...game,interact(){trace.push('device');return true;}},world);
  assert.equal(device.press(),true);
  const place=controls(game,{...world,nearby:()=>({id:'existing'}),interact(p){trace.push(p.id);return false;}});
  assert.equal(place.update(),null);
  assert.equal(place.press(),false);
  const owners=['arrival-test','room','portal','rat-lens','device','existing'];
  assert.deepEqual(trace,owners);
  assert.deepEqual(race.ticket,before);

  // Isolate a stale offer and a rejected request. The real local command
  // remains intact. These sentinels are only inputs to the handler copy.
  let current=before;
  const rejected={...race,get ticket(){return current;},lockStart(ticket){trace.push(ticket);return false;}};
  const view={...world,jungle:rejected};
  const guard=controls(game,view);
  assert.equal(guard.update(),id);
  current={...before,id:id+1};
  assert.equal(guard.press(),false);
  assert.deepEqual(trace,owners);
  current={...before,number:2};
  assert.equal(guard.update(),null);
  current=before;
  for(const flag of ['blocked','pendingResume']){
    rejected[flag]=true;assert.equal(guard.update(),null);rejected[flag]=false;
  }
  for(const playerName of [null,''])assert.equal(controls(game,{...view,playerName}).update(),null);
  assert.equal(controls(game,{...view,recorder:{frozen:true}}).update(),null);
  assert.equal(guard.update(),id);
  assert.equal(guard.press(),false);
  assert.deepEqual(trace,[...owners,id]);
  assert.deepEqual(race.ticket,before);

  assert.equal(keys.press(),true);
  assert.equal(race.ticket.startLock,'held');
  assert.equal(keys.update(),null);
  assert.match(keys.line(race.ticket),/Locked/);
  assert.equal(offered(),false);
  assert.equal(keys.press(),false);
  assert.equal(race.ticket.remaining,before.remaining);
  game.press('jump');game.step();game.press('jump',false);
  assert.equal(race.ticket.startLock,'broken');
  assert.match(keys.line(race.ticket),/Lock broken/);
  game.step(71);
  assert.ok(occupiesStartingBlock(map.space,seat,game.getState().actor));
  assert.equal(keys.update(),null);
  assert.equal(keys.press(),false);
  assert.equal(race.ticket.startLock,'broken');
  t.diagnostic(JSON.stringify({id,number,steps,receipt:trace,at:sample.tick,remaining:before.remaining}));
});
