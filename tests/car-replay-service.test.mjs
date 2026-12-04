import test from 'node:test';
import assert from 'node:assert/strict';
import {CAR_MODEL, carPose, createCarState, stepCar} from '../spacetimedb/src/world/car-movement.mjs';
import {carReplay, carReplayLimits, replayCarTape} from '../spacetimedb/src/car-replay-service.mjs';

function tape() {
  return {model:CAR_MODEL, seed:createCarState({xMm:0,yMm:0,zMm:0,yawMrad:0,speedMmps:1000}),
    runs:[[60,700,0,300],[20,0,500,-400],[12,-400,0,0]]};
}
function service() {
  const rows = new Map();
  let writes = 0;
  function put(row) { rows.set(row.owner, structuredClone(row)); writes++; }
  const db = {worldCarReplay:{owner:{find:id=>rows.get(id),update:put},insert:put}};
  return {
    call:(sender,rev,payload) => carReplay({db,sender},rev,payload),
    get writes() { return writes; },
    rows
  };
}

test('server derives its receipt from the same 120 Hz controls a fresh reader replays', () => {
  const sample = tape();
  let state = {...sample.seed};
  for (const [duration,drive,brake,steer] of sample.runs)
    for (let tick = 0; tick < duration; tick++) state = stepCar(state,{drive,brake,steer});
  const expected = {ticks:92, end:carPose(state)};
  const s = service();
  assert.deepEqual(s.call('a','',''),{revision:'0',tape:null});
  const saved = s.call('a','0',JSON.stringify(sample));
  assert.deepEqual(saved,{revision:'1',...expected});
  const restored = s.call('a','','');
  assert.deepEqual(restored,{revision:'1',tape:sample});
  assert.deepEqual(replayCarTape(restored.tape),expected);
  assert.deepEqual(Object.keys(s.rows.get('a')).sort(),['owner','revision','tape']);
  assert.equal(s.rows.get('a').tape.includes('end'),false);
});

test('private saves isolate senders, survive a missed acknowledgement and reject stale overwrites', () => {
  const s=service(), initial=tape();
  const first=s.call('a','0',JSON.stringify(initial));
  assert.deepEqual(s.call('b','',''),{revision:'0',tape:null});
  assert.deepEqual(s.call('a','0',JSON.stringify(initial,null,2)),first);
  assert.equal(s.writes,1);
  const modified=tape(); modified.runs[0][0]++;
  assert.deepEqual(s.call('a','0',JSON.stringify(modified)),{status:409,conflict:true,revision:'1'});
  assert.equal(s.writes,1);
  assert.equal(s.call('a','1',JSON.stringify(modified)).revision,'2');
  assert.equal(s.call('a','0',JSON.stringify(initial)).status,409);
  assert.equal(s.call('a','2',JSON.stringify(modified)).revision,'2');
  assert.equal(s.writes,2);
  assert.deepEqual(s.call('a','','').tape,modified);
  assert.equal(s.call('b','0',JSON.stringify(initial)).revision,'1');
});

test('malformed, oversized and out-of-model packets leave the previous tape intact', () => {
  const s=service(), good=tape();
  s.call('a','0',JSON.stringify(good));
  const invalid=[
    {...good, rawTelemetry:[]}, {...good, model:'unknown'}, {...good, seed:{...good.seed, gps:123}},
    {...good,runs:[]},{...good,runs:[[1,1001,0,0]]},{...good,runs:[[1,0,-1,0]]},
    {...good,runs:[[1,0,0,1001]]},{...good,runs:[[1,0,0,0,0]]},{...good,runs:[[1.5,0,0,0]]},
    {...good,runs:[[carReplayLimits.ticks,0,0,0],[1,0,0,0]]},
    {...good,runs:Array.from({length:carReplayLimits.runs+1},()=>[1,0,0,0])}
  ];
  for (const candidate of invalid) assert.equal(s.call('a','1',JSON.stringify(candidate)).status,400);
  assert.equal(s.call('a','1','{').status,400);
  assert.equal(s.call('a','1','é'.repeat(carReplayLimits.bytes/2+1)).status,413);
  assert.equal(s.writes,1);
  assert.deepEqual(s.call('a','','').tape,good);
});

test('accepted payload stores only validated control data after parsing', () => {
  const s=service(), good=tape();
  const encoded=JSON.stringify(good).replace('"runs":','"runs":"shadowed raw measurements","runs":');
  assert.equal(s.call('a','0',encoded).revision,'1');
  assert.equal(s.rows.get('a').tape.includes('shadowed'),false);
  assert.deepEqual(s.call('a','','').tape,good);
});

test('fresh replay observer sees measured tick boundaries after full structural admission', () => {
  const good=tape(), ticks=[];
  const expected=replayCarTape(good);
  const observed=replayCarTape(good,(state,tick)=>{
    ticks.push(tick);
    // The observer can annotate or discard its sample without corrupting replay.
    state.xUm=0;
    if(tick===0)good.runs[0][0]=1;
  });
  assert.deepEqual(observed,expected);
  assert.deepEqual(ticks,Array.from({length:expected.ticks+1},(_,i)=>i));
  const invalid={...good,runs:[...good.runs,[3,0,0,1001]]};
  let calls=0;
  assert.throws(()=>replayCarTape(invalid,()=>{calls++;}));
  assert.equal(calls,0);
});
