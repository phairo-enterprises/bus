import assert from 'node:assert/strict';
import test from 'node:test';
import {createPeerRace,rationalizePeerEpoch,replayPeerEpoch} from '../plate/peer-race.js';
const stepInput=(x=0,z=0,jump=false)=>({x,z,jump});
const pose=(x,z=0,y=0,vy=0)=>({x,y,z,vy,steps:0});
const model=(speed=24,jump=78,gravity=3)=>({speed,jump,gravity});
const anchors=(gap=800)=>[{pose:pose(0),component:model()},{pose:pose(gap),component:model(30,30,5)}];
function record(moves,origin=anchors(),first=1){
  const race=createPeerRace(structuredClone(origin),true,()=>assert.fail('unexpected direct send'),()=>assert.fail('unexpected agreement'));
  const epoch={...race.turnStart(),first},contacts=[];
  for(const [i,pair] of moves.entries()){
    if(race.turnStep(pair).contact)contacts.push(first+i);
    epoch.commands.push(structuredClone(pair));
  }
  const end=race.turnReceipt();
  return {epoch,proof:{end:[end.slice(0,4),end.slice(4)],contacts}};
}

const moves=(count=15)=>Array.from({length:count},(_,i)=>[stepInput(1,0,i===0),stepInput(-1,0,i===3)]);

for(const [name,omit] of [
  ['first pose',e=>delete e.start[0]],
  ['second component',e=>delete e.components[1]],
  ['individual control',e=>delete e.commands[1][0]]
]){
  test('a sparse array hole in the '+name+' is malformed, not a retained command',()=>{
    const {epoch,proof}=record(moves(3));
    omit(epoch);
    assert.deepEqual(rationalizePeerEpoch(epoch,proof),{status:'invalid'});
    assert.equal(replayPeerEpoch(epoch),null);
  });
}

for(const [name,omit] of [
  ['a seat',p=>delete p.end[1]],
  ['a coordinate',p=>delete p.end[0][2]],
  ['a contact slot',p=>delete p.contacts[0]]
]){
  test('a proof missing '+name+' is incomplete before evaluating missing inputs',()=>{
    const {epoch,proof}=record(moves());
    assert.ok(proof.contacts.length);
    omit(proof);
    assert.deepEqual(rationalizePeerEpoch(epoch,proof),{status:'invalid'});
    epoch.commands[0]=[null,null];epoch.commands[1][0]=null;
    assert.deepEqual(rationalizePeerEpoch(epoch,proof),{status:'invalid'});
  });
}

for(const [name,trim] of [
  ['one starting seat',e=>e.start.pop()],
  ['a null movement component',e=>e.components[0]=null],
  ['a missing starting coordinate',e=>delete e.start[1].x],
  ['an out-of-range first slot',e=>e.first=0]
]){
  test('replay rejects '+name+' before moving either seat',()=>{
    const {epoch,proof}=record(moves(3));
    trim(epoch);
    assert.deepEqual(rationalizePeerEpoch(epoch,proof),{status:'invalid'});
    assert.equal(replayPeerEpoch(epoch),null);
  });
}

test('a whole epoch must fit in distinct, exactly representable slots',()=>{
  const {epoch,proof}=record(moves(3),anchors(1800),Number.MAX_SAFE_INTEGER-2);
  epoch.commands[2][1]=null;
  const last=rationalizePeerEpoch(epoch,proof);
  assert.equal(last.status,'compatible');
  assert.equal(last.inferred[0].slot,Number.MAX_SAFE_INTEGER);
  epoch.first++;
  assert.deepEqual(rationalizePeerEpoch(epoch,proof),{status:'invalid'});
  epoch.commands[2][1]=moves(3)[2][1];
  assert.equal(replayPeerEpoch(epoch),null);
});

function driver(){
  const saved=[],race=createPeerRace(anchors(),true,()=>assert.fail('unexpected direct send'),row=>saved.push(row));
  const batch=race.turnStart();
  function play(pair){
    race.turnStep(pair);
    batch.commands.push(pair);
  }
  return {race,batch,saved,play};
}
function unconfirmed(race,saved){
  assert.equal(saved.length,0);
  assert.equal(race.state().confirmed,0);
  assert.equal(race.state().hits,0);
}

test('a unique estimated input cannot confirm an unplayed turn',()=>{
  const {epoch,proof}=record(moves()),{race,batch,saved}=driver();
  const sparse=structuredClone(epoch);sparse.commands[3][1]=null;
  const answer=rationalizePeerEpoch(sparse,proof);
  assert.equal(answer.status,'compatible');
  const [estimate]=answer.inferred;
  assert.equal(sparse.commands[3][1],null);
  batch.commands=structuredClone(sparse.commands);
  batch.commands[estimate.slot-batch.first][estimate.seat]=estimate.input;
  assert.deepEqual(replayPeerEpoch(batch),proof);
  race.finishTurn(batch);
  unconfirmed(race,saved);
});

for(const delta of [-1,1]){
  test('a turn with '+(delta<0?'a truncated':'an extra')+' command cannot earn agreement',()=>{
    const {race,batch,saved,play}=driver();
    const actual=moves();
    for(const pair of actual)play(pair);
    if(delta<0)batch.commands.pop();else batch.commands.push(moves(1)[0]);
    race.finishTurn(batch);
    unconfirmed(race,saved);
  });
}

test('an indistinguishable airborne jump cannot replace the actual control',()=>{
  const {race,batch,saved,play}=driver();
  for(const pair of moves())play(pair);
  const measured=replayPeerEpoch(batch);
  batch.commands[1][0].jump=true;
  assert.deepEqual(replayPeerEpoch(batch),measured);
  race.finishTurn(batch);
  unconfirmed(race,saved);
});

test('a turn can be sealed only once, including its contact count',()=>{
  const {race,batch,saved,play}=driver();
  for(const pair of moves())play(pair);
  const proof=replayPeerEpoch(batch);
  assert.ok(proof.contacts.length);
  race.finishTurn(batch);
  race.finishTurn(batch);
  assert.equal(saved.length,1);
  assert.equal(race.state().confirmed,15);
  assert.equal(race.state().hits,proof.contacts.length);
  assert.deepEqual(saved[0].proof,proof);
});

test('a disputed batch cannot later become the agreed turn',()=>{
  const {race,batch,saved,play}=driver();
  for(const pair of moves())play(pair);
  race.recordDispute(batch,{reason:'replay'});
  race.finishTurn(batch);
  assert.deepEqual(saved.map(entry=>entry.status),['disputed']);
  assert.equal(race.state().confirmed,0);
  assert.equal(race.state().hits,0);
});

test('edits to a completed turn draft cannot change the recorded proof',()=>{
  const {race,batch,saved,play}=driver();
  for(const pair of moves())play(pair);
  race.finishTurn(batch);
  const agreed=structuredClone(saved[0]);
  batch.commands[3][1]=null;
  batch.start[0].x=120;
  batch.components[0].speed=15;
  assert.deepEqual(saved[0],agreed);
  assert.deepEqual(replayPeerEpoch(saved[0]),agreed.proof);
});

test('exhaustive contact histories distinguish unique and ambiguous two-control completions',()=>{
  const choices=[];
  for(const jump of [false,true])for(const z of [-1,0,1])for(const x of [-1,0,1])choices.push(stepInput(x,z,jump));
  const groups=new Map(),tail=[stepInput(),stepInput()];
  for(const left of choices)for(const right of choices){
    const {proof}=record([[left,right],tail],anchors(331),41);
    const key=JSON.stringify(proof);
    if(!groups.has(key))groups.set(key,{proof,pairs:[]});
    groups.get(key).pairs.push([left,right]);
  }
  const {epoch}=record([tail,tail],anchors(331),41);
  epoch.commands[0]=[null,null];
  const counts={compatible:0,ambiguous:0};
  for(const {proof,pairs} of groups.values()){
    const expected=pairs.length===1?{status:'compatible',
      inferred:pairs[0].map((input,seat)=>({slot:41,seat,input}))}:{status:'ambiguous'};
    assert.deepEqual(rationalizePeerEpoch(epoch,proof),expected);
    counts[expected.status]++;
  }
  assert.ok(counts.compatible && counts.ambiguous);
  assert.deepEqual(epoch.commands[0],[null,null]);
  assert.equal(replayPeerEpoch(epoch),null);
});

test('three or four omissions report only the count even for extreme or impossible displacement',()=>{
  const pair=[stepInput(1,1),stepInput(1,1)];
  const {epoch,proof}=record([pair,pair],anchors(1000));
  for(const missing of [3,4]){
    const copy=structuredClone(epoch);
    copy.commands[0]=[null,null];copy.commands[1][0]=null;
    if(missing===4)copy.commands[1][1]=null;
    const impossible=structuredClone(proof);impossible.end[0][0]++;
    for(const p of [proof,impossible])assert.deepEqual(rationalizePeerEpoch(copy,p),{status:'unknown',missing});
  }
});

test('a stationary suffix is invisible in the endpoint but still required for turn credit',()=>{
  const {race,batch,saved,play}=driver();
  for(let i=0;i<15;i++)play([stepInput(),stepInput()]);
  const proof=replayPeerEpoch(batch);
  batch.commands.pop();
  assert.deepEqual(rationalizePeerEpoch(batch,proof),{status:'verified',replay:proof});
  race.finishTurn(batch);
  unconfirmed(race,saved);
});

test('the thirtieth step replays and a longer search remains outside the epoch limit',()=>{
  const {epoch,proof}=record(moves(30));
  assert.deepEqual(rationalizePeerEpoch(epoch,proof),{status:'verified',replay:proof});
  epoch.commands.push([null,null]);
  assert.deepEqual(rationalizePeerEpoch(epoch,proof),{status:'invalid'});
  assert.equal(replayPeerEpoch(epoch),null);
});

test('a sparse review copy does not acquire ownership of the measured turn',()=>{
  const {race,batch,saved,play}=driver();
  for(const pair of moves())play(pair);
  const proof=replayPeerEpoch(batch),copy=structuredClone(batch);
  copy.commands[3][1]=null;
  const estimated=rationalizePeerEpoch(copy,proof);
  assert.equal(estimated.status,'compatible');
  copy.commands[3][1]=estimated.inferred[0].input;
  assert.deepEqual(copy,batch);
  race.finishTurn(copy);
  unconfirmed(race,saved);
  race.finishTurn(batch);
  assert.equal(saved.length,1);
  assert.equal(saved[0].status,'agreed');
  assert.deepEqual(saved[0].proof,proof);
});
