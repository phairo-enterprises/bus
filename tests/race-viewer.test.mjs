import test from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate as drain} from 'node:timers/promises';
import {createRaceViewer} from '../plate/race-viewer.js';

function fixture() {
  let now=0, nextTimer=0;
  const timers=new Map(), requests=[], renders=[];
  const browser={
    location:{origin:'https://backupstrats.com'},document:{hidden:false},
    setTimeout(fn,delay) {const id=++nextTimer;timers.set(id,{at:now+delay,fn});return id;},
    clearTimeout(id) {timers.delete(id);}
  };
  const viewer=createRaceViewer(state=>renders.push(structuredClone(state)),signal=>new Promise(resolve=>requests.push({options:{signal},at:now,reply:resolve})),browser);
  function advance(ms) {
    const until=now+ms;
    for (;;) {
      const due=[...timers].sort(([,a],[,b])=>a.at-b.at)[0];
      if (!due || due[1].at>until) break;
      now=due[1].at;timers.delete(due[0]);due[1].fn();
    }
    now=until;
  }
  return {viewer,requests,renders,advance,visibility(hidden){browser.document.hidden=hidden;viewer.visibilityChanged();}};
}

function feed(revision,pollAfterMs=500) {
  return {version:1,room:'rat',revision,pollAfterMs,population:0,
    landmarks:{start:{x:0,z:0},finish:{x:0,z:12000}},racers:[]};
}

test('a spectator polls at bounded intervals and changing camera never polls',async()=>{
  const {viewer,requests,advance}=fixture();
  viewer.start();viewer.start();viewer.selectCamera('finish');
  assert.equal(requests.length,1);
  advance(125);
  requests[0].reply(feed(1,0));await drain();
  assert.equal(viewer.state.camera,'finish');
  advance(499);assert.equal(requests.length,1);
  advance(1);assert.equal(requests[1].at,625);
  requests[1].reply(feed(2,90000));await drain();
  advance(29999);assert.equal(requests.length,2);
  advance(1);assert.equal(requests.length,3);
  viewer.stop();
  assert.equal(requests[2].options.signal.aborted,true);
});

test('late snapshots cannot overwrite a re-entered or resumed spectator; hidden viewers send zero requests',async()=>{
  const {viewer,requests,renders,advance,visibility}=fixture();
  viewer.start();viewer.stop();viewer.start();
  const [departed,active]=requests;
  assert.equal(departed.options.signal.aborted,true);
  active.reply(feed(9));await drain();
  const before=renders.length;
  departed.reply(feed(1));await drain();
  assert.equal(renders.length,before);
  assert.equal(viewer.state.frame.revision,9);
  advance(500);assert.equal(requests.length,3);
  visibility(true);assert.equal(requests[2].options.signal.aborted,true);
  advance(60000);assert.equal(requests.length,3);
  visibility(false);assert.equal(requests.length,4);
  requests[3].reply(feed(11));await drain();
  requests[2].reply(feed(10));await drain();
  assert.equal(viewer.state.frame.revision,11);
  advance(499);assert.equal(requests.length,4);
  advance(1);assert.equal(requests.length,5);
  viewer.stop();visibility(true);viewer.start();
  advance(60000);assert.equal(requests.length,5,'entering while hidden must not fetch');
  visibility(false);assert.equal(requests.length,6);
  viewer.stop();
});
