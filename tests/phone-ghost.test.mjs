// SYNTHETIC Android port, clocks and gait samples. No device or service.
import test from 'node:test';
import assert from 'node:assert/strict';
import {acceptAndroidPort,phoneGhost} from '../plate/live-car.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {BASIS_SCALE} from '../plate/plate-movement.js';

function fixture(){
  let wall=10000,elapsed=0;
  const browser=new EventTarget(),document=new EventTarget(),calls=[];
  document.body={classList:{contains:name=>name==='playing'}};
  Object.assign(browser,{top:browser,location:new URL('https://backupstrats.com/'),document,
    Date:{now:()=>wall},performance:{now:()=>elapsed}});
  const port={postMessage:raw=>calls.push(raw==='ready'?raw:JSON.parse(raw))};
  const message={isTrusted:true,source:null,data:'max.android.v1',ports:[port]};
  const send=packet=>port.onmessage({data:JSON.stringify(packet)});
  return {browser,calls,send,message,
    connect(){assert.equal(acceptAndroidPort(browser,message),true);},
    advance(ms,wallDelta=ms){elapsed+=ms;wall+=wallDelta;},
    sample(mode,visit=1,lifetime=1400,status='recording'){send({visit,ghost:{status,mode,until:wall+lifetime}});}
  };
}
test('only a compatible native title port can offer a phone ghost',()=>{
  const f=fixture();
  assert.equal(acceptAndroidPort(f.browser,{...f.message,isTrusted:false}),false);
  assert.equal(acceptAndroidPort(f.browser,{...f.message,source:f.browser}),false);
  assert.equal(phoneGhost(f.browser),null);
  f.connect();
  f.sample('run');
  assert.equal(phoneGhost(f.browser),null);
  f.browser.maxAndroid.send('ghost.visit',{active:true});
  assert.deepEqual(f.calls,['ready']);
  f.send({ghostReady:true,enabled:true});
  const phone=phoneGhost(f.browser);
  assert.equal(phone.status,'idle');
  f.sample('run',0);
  assert.equal(phone.mode(),'unknown');
  phone.visit(true);phone.visit(true);
  assert.deepEqual(f.calls.slice(1),[{action:'ghost.visit',args:{active:true},visit:1}]);
  f.browser.dispatchEvent(new CustomEvent('max-android-state',{detail:{ghost:{mode:'run'}}}));
  assert.equal(phone.mode(),'unknown');
  f.sample('walk');
  assert.equal(phone.mode(),'walk');
  assert.deepEqual(f.browser.maxAndroid.state,{});
});
test('no driving, stale, unconfirmed, denied, future or previous-visit motion reaches play',()=>{
  const f=fixture();f.connect();f.send({ghostReady:true,enabled:true});
  const g=phoneGhost(f.browser);g.visit(true);
  for(const mode of ['unknown','vehicle','still','walk?',null]){
    f.sample('run');f.sample(mode);assert.equal(g.mode(),'unknown');
  }
  for(const status of ['permission','busy','off','denied','unavailable','unrecognized']){
    f.sample('run',1,400,status);assert.equal(g.mode(),'unknown');
  }
  f.sample('walk',1,1501);assert.equal(g.mode(),'unknown');
  f.sample('run',1,0);assert.equal(g.mode(),'unknown');
  f.sample('walk',1,300);f.advance(299);assert.equal(g.mode(),'walk');
  f.advance(1,0);assert.equal(g.mode(),'unknown','monotonic deadline survives a frozen wall clock');
  f.sample('run');f.advance(20,-1500);assert.equal(g.mode(),'unknown');
  f.sample('run');g.enable(false);assert.equal(g.mode(),'unknown');
  f.sample('walk',1);assert.equal(g.mode(),'unknown');
  f.sample('unknown',2,0,'off');assert.equal(g.enabled,false);
  g.visit(false);g.enable(true);assert.equal(f.calls.length,4);
  g.visit(true);f.sample('walk',1);assert.equal(g.mode(),'unknown');
  f.sample('unknown',4,0,'off');g.enable(true);f.sample('run',5);assert.equal(g.mode(),'run');
  g.visit(false);assert.equal(g.mode(),'unknown');
});
test('a phone gait submits the built-in Gravy movement input and yields to manual input and parked history',t=>{
  let gait='unknown';
  const controls={cameraBasis:()=>({rightX:BASIS_SCALE,rightZ:0})};
  const game=createPlateGame(null,{...controls,phoneGait:()=>gait}),reference=createPlateGame(null,controls);
  t.after(()=>{game.destroy();reference.destroy();});
  const rows=[];let body;
  for(const g of [game,reference])g.start({mode:'play'});
  game.onMovementSample((tick,actor,input)=>{body??=actor;rows.push({actor,tick,...input});});
  const compare=count=>{
    game.step(count);reference.step(count);
    assert.deepEqual(game.getState().actor,reference.getState().actor);
    assert.equal(game.getState().gear,reference.getState().gear);
  };
  compare(12);
  gait='walk';reference.press('crawl');reference.press('forward');compare(72);
  assert.ok(rows.at(-1).forward && rows.at(-1).crawl);
  assert.equal(game.getState().gear,1);
  gait='run';reference.press('crawl',false);compare(96);
  assert.ok(!rows.at(-1).crawl && game.getState().gear>1);
  reference.press('forward',false);
  for(const g of [game,reference])g.press('left');
  compare(24);assert.equal(rows.at(-1).forward,false);
  for(const g of [game,reference])g.press('left',false);
  gait='unknown';compare(180);
  assert.ok(rows.every(row=>row.actor===body));
  const parked=game.getState().actor;gait='run';
  assert.equal(game.freezeMovement(),true);
  assert.equal(game.stepMovementBranch('still',24,false,false),24);
  assert.equal(rows.at(-1).forward,false);
  assert.equal(game.returnMovement(),true);
  assert.deepEqual(game.getState().actor,parked);
  game.setMovement('spring');game.step(1);
  assert.equal(rows.at(-1).forward,false);
});
