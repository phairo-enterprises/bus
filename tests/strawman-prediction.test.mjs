import assert from 'node:assert/strict';
import test from 'node:test';
import {createStrawmanUpdater,createRoomPredictor,projectStrawman} from '../plate/strawman-prediction.js';
import {createPeerRace,rationalizePeerEpoch,replayPeerEpoch} from '../plate/peer-race.js';

test('measured events correct only the observed axes at source time, preserving earlier forecast outputs',()=>{
  const actor='peer-1';
  const stream=createStrawmanUpdater({actor,kind:'pose',horizon:90,rate:10,limit:10_000});
  assert.equal(stream.observe(actor,0,{x:3,z:1,y:6}),'accepted');
  stream.observe(actor,20,{x:23,z:41});
  const before=JSON.parse(JSON.stringify(stream.decision()));
  for(let i=0;i<20;i++)assert.deepEqual(stream.at(30),{x:33,z:61,y:6});
  assert.equal(stream.revision,2,'display calls must never be counted as evidence');
  assert.equal(stream.observe(actor,10,{x:23}),'accepted');
  assert.deepEqual(stream.at(30),{x:23,z:61,y:6});
  assert.deepEqual(projectStrawman(before,30),{x:33,z:61,y:6});
  const after=stream.decision();
  assert.equal(after.fields.x.tick,20);
  assert.deepEqual(after.fields.z,before.fields.z);
  assert.equal(after.fields.y.tick,0);
  assert.equal(stream.observe(actor,10,{x:23}),'duplicate');
  assert.equal(stream.observe(actor,10,{z:22,x:99}),'conflict');
  assert.equal(stream.observe(actor,70,{x:10001}),'invalid');
  assert.equal(stream.observe('different-seat',70,{x:12}),'invalid');
  assert.equal(stream.observe(actor,70,{x:.4}),'invalid');
  assert.deepEqual(stream.decision(),after);
  assert.equal(stream.observe(actor,21,{x:-9999}),'accepted');
  assert.equal(stream.decision().fields.x.status,'mismatch');
  assert.equal(stream.at(22).x,-9999);
  stream.observe(actor,22,{x:-10000});
  assert.equal(stream.at(43).x,-10000,'a forecast cannot exceed its coordinate limit');
  stream.observe(actor,600,{z:5});
  assert.equal(stream.decision().fields.z.status,'gap');
  assert.equal(stream.at(601).z,5);
  assert.equal(stream.at(601).x,-10000);
});

test('a stationary final report retains the actual rest provider loss',()=>{
  const stream=createStrawmanUpdater({actor:'p',kind:'pose',horizon:90,rate:10,limit:1000});
  for(const [i,x] of [0,90,180,270,270].entries())stream.observe('p',30*i,{x});
  const {provider,loss}=stream.decision().fields.x;
  assert.equal(provider,'rest/1');
  assert.equal(loss,180);
});

test('the room learns a joint travel duration from previous reports and replays the bounded turn',()=>{
  const track=createRoomPredictor({actor:'runner',horizon:90,rate:10,limit:1000});
  const report=(t,x,z,motion)=>track.observe(t,{x,y:10,z},motion,9000+t);
  report(0,0,0);
  report(90,90,0,[0,90]);
  assert.equal(track.decision().fields.x.provider,'continue/1','one unscored hint cannot win');
  report(180,90,45,[-90,0]);
  const saved=JSON.parse(JSON.stringify(track.decision()));
  assert.equal(saved.fields.x.provider,'velocity/1');
  assert.equal(saved.fields.x.duration,45);
  assert.equal(saved.fields.z.duration,45);
  assert.deepEqual(track.at(210),{x:60,y:10,z:45});
  assert.deepEqual(track.at(270),{x:45,y:10,z:45});
  assert.deepEqual(track.at(271),{x:90,y:10,z:45});
  report(90,-5,-5,[0,0]);
  report(180,90,45,[0,0]);
  assert.deepEqual(track.decision(),saved);
  report(270,45,45,[0,0]);
  assert.equal(track.at(300).x,45);
  assert.equal(projectStrawman(saved,210).x,60);
  report(360,45,45,[90,0]);
  assert.equal(track.at(390).x,45,'a final unchanged pose must stay still');
  report(600,100,0,[90,0]);
  assert.equal(track.decision().fields.x.status,'gap');
  assert.equal(track.at(630).x,100);
});

test('a burst spanning the horizon defers to sparse reports until the timing window recovers',()=>{
  const track=createRoomPredictor({actor:'runner',horizon:90,rate:10,limit:10000});
  const sparse=createStrawmanUpdater({actor:'runner',kind:'pose',horizon:90,rate:10,limit:10000});
  for(let i=0;i<=14;i++){
    const tick=90*i,pose={x:45*Math.ceil(i/2),y:0,z:45*Math.floor(i/2)};
    sparse.observe('runner',tick,pose);
    track.observe(tick,pose,i%2?[0,90]:[90,0],tick+7000+(i===1?90:0));
    if(i>=2 && i<=12)assert.deepEqual(track.decision(),sparse.decision());
  }
  assert.equal(track.decision().fields.x.provider,'velocity/1');
  assert.equal(track.decision().fields.x.duration,45);
  track.observe(1350,{x:360,y:0,z:315},undefined,8350);
  assert.notEqual(track.decision().fields.x.provider,'velocity/1');
});

test('a recurring pose reverses at each measured interval and preserves legacy forecast replay',()=>{
  const stream=createStrawmanUpdater({actor:'peer',kind:'pose',horizon:120,rate:100,limit:10_000});
  for(const [i,x] of [0,500,0,500,0].entries())stream.observe('peer',30*i,{x});
  const recorded=JSON.parse(JSON.stringify(stream.decision()));
  const times=[120,135,150,165,180,210,240];
  const expected=[0,250,500,250,0,500,0];
  assert.deepEqual(times.map(t=>stream.at(t).x),expected);
  assert.equal(recorded.fields.x.provider,'repeat/2');
  assert.deepEqual(recorded.fields.x.cycle,[[500,30],[-500,30]]);
  stream.observe('peer',150,{x:0});
  assert.equal(stream.at(210).x,0);
  assert.deepEqual(times.map(t=>projectStrawman(recorded,t).x),expected);
  recorded.fields.x.provider='repeat/1';
  assert.equal(projectStrawman(recorded,240).x,2000);
});

test('unequal pose spans accumulate complete cycles before rounding the final partial leg',()=>{
  const stream=createStrawmanUpdater({actor:'peer',kind:'pose',horizon:18,rate:10,limit:34});
  for(let i=0;i<=4;i++){
    stream.observe('peer',5*i,{x:4*i});
    if(i<4)stream.observe('peer',5*i+3,{x:4*i+7});
  }
  assert.deepEqual(stream.decision().fields.x.cycle,[[7,3],[-3,2]]);
  // Three whole cycles plus one leg land at 35, clipped to 34 at the horizon.
  assert.deepEqual([20,21,22,23,24,25,34,38,39].map(t=>stream.at(t).x),[16,18,21,23,21,20,29,34,16]);
});

test('pose selection scores every turn crossed before an unevenly timed report',()=>{
  const stream=createStrawmanUpdater({actor:'peer',kind:'pose',horizon:90,limit:100});
  let tick=0,x=0;
  stream.observe('peer',tick,{x});
  // Speeds alternate every two reports, but the durations repeat every four.
  // Holding the first speed for an entire gap gives the wrong pattern zero loss.
  for(let i=0;i<4;i++){
    for(const delta of [10,-1,1,-10]){
      tick+=Math.abs(delta);
      x+=delta;
      stream.observe('peer',tick,{x});
    }
  }
  const field=stream.decision().fields.x;
  assert.deepEqual(field.cycle,[[10,10],[-1,1],[1,1],[-10,10]]);
  assert.equal(field.loss,0);
  assert.deepEqual([10,11,12,22].map(age=>stream.at(tick+age).x),[10,9,10,0]);
});

test('replaceable behavior produces bounded proposals, never counters observations, and replays from recorded outputs',async()=>{
  const stream=createStrawmanUpdater({actor:'p',kind:'pose',limit:10000,horizon:90,rate:8});
  stream.observe('p',10,{x:0,z:2});
  stream.observe('p',20,{x:10,z:2});
  const {actor,revision}=stream.decision();
  assert.deepEqual(stream.at(30),{x:20,z:2});
  const proposal={actor,revision,provider:'route/3',controls:{x:[[-20,10]]}};
  assert.equal(stream.propose({...proposal,controls:{x:[[1500,10]]}}),'invalid');
  assert.equal(stream.propose(proposal),'accepted');
  proposal.controls.x[0][0]=0;
  const recorded=JSON.parse(JSON.stringify(stream.decision()));
  assert.equal(recorded.fields.x.provider,'route/3');
  assert.deepEqual(stream.at(20),{x:10,z:2});
  assert.deepEqual(stream.at(30),{x:-10,z:2});
  const pending=Promise.resolve().then(()=>stream.propose({...proposal,revision:recorded.revision}));
  stream.observe('p',30,{x:20});
  assert.equal(await pending,'stale');
  assert.equal(stream.decision().fields.x.provider,'continue/1');
  assert.deepEqual(stream.at(40),{x:30,z:2});
  assert.deepEqual(projectStrawman(recorded,30),{x:-10,z:2});
  assert.equal(projectStrawman({...recorded,version:'wf.strawman/2'},30),null);
  stream.observe('p',40,{x:-1300});
  assert.equal(stream.decision().fields.x.status,'mismatch');
  assert.deepEqual(stream.at(45),{x:-1300,z:2});
});

test('a late control outside the scored suffix remains available after rewind',()=>{
  const s=createStrawmanUpdater({actor:'runner',kind:'controls',horizon:150});
  const cycle=[1,1,-1,-1,0,1,-1,0];
  for(let i=0;i<96;i++)s.observe('runner',i,i===50?{z:0}:{x:cycle[i%8],z:0});
  const before=s.decision();
  assert.equal(before.fields.x.provider,'repeat/1');
  assert.equal(before.fields.x.loss,0);
  assert.equal(s.observe('runner',50,{x:cycle[2],z:0}),'accepted');
  assert.deepEqual(s.decision().fields,before.fields);
  assert.equal(s.observe('runner',31,{x:0}),'expired');
  assert.ok(s.rewind(55));
  const field=s.decision().fields.x;
  assert.deepEqual(field.cycle,cycle.map(x=>[x,1]));
  assert.equal(field.loss,0);
  assert.equal(s.at(56).x,cycle[0]);
});

test('eight sparse intervals include the predecessor of the earliest scored delta',()=>{
  const s=createStrawmanUpdater({actor:'orb',kind:'pose',horizon:120,rate:10,limit:100000});
  const cycle=[[32,90],[-23,96],[41,93],[12,92],[-19,100],[5,90],[0,91],[-17,99]];
  let x=0,tick=0;
  s.observe('orb',tick,{x});
  for(let i=0;i<11;i++)for(const [delta,span] of cycle){
    x+=delta;tick+=span;
    s.observe('orb',tick,{x});
  }
  const f=s.decision().fields.x;
  assert.deepEqual([f.provider,f.loss,f.cycle],['repeat/2',0,cycle]);
  assert.equal(s.at(tick+90).x,x+32);
});

test('a tied continuation must finish scoring before it can replace rest',()=>{
  const s=createStrawmanUpdater({actor:'r',kind:'controls',horizon:150});
  for(const [i,x] of [0,0,1].entries())s.observe('r',i,{x});
  const tied=s.decision().fields.x;
  assert.deepEqual([tied.provider,tied.loss],['continue/1',1]);
  s.observe('r',3,{x:0});
  const next=s.decision().fields.x;
  assert.deepEqual([next.provider,next.loss],['rest/1',1]);
});

test('retained cycles own both array levels across proposals and same-tick rewind',async()=>{
  const s=createStrawmanUpdater({actor:'r',kind:'controls',horizon:150});
  s.observe('r',9,{z:1,x:0});
  const proposal={actor:'r',revision:s.revision,provider:'turn/1',controls:{x:[[1,1],[-1,1]]}};
  assert.equal(s.propose(proposal),'accepted');
  const kept=s.decision(),edit=s.decision();
  edit.fields.x.cycle[0][0]=0;edit.fields.x.cycle.pop();edit.fields.z.cycle[0][0]=-1;
  assert.deepEqual(s.decision(),kept);
  const late=Promise.resolve().then(()=>s.propose({...proposal,revision:kept.revision}));
  assert.ok(s.rewind(9));
  assert.equal(await late,'stale');
  assert.deepEqual(s.at(10),{x:0,z:1});
  assert.deepEqual(projectStrawman(kept,10),{x:1,z:1});
  assert.deepEqual(projectStrawman(kept,11),{x:-1,z:1});
});

test('a short repeating command stream is learned, replaced after a change, and invalidated on rewind',()=>{
  const stream=createStrawmanUpdater({actor:'p',kind:'controls',horizon:150});
  for(let tick=1;tick<=80;tick++)stream.observe('p',tick,{x:tick%2?1:-1,z:1});
  const decision=stream.decision();
  assert.equal(decision.fields.x.provider,'repeat/1');
  assert.equal(decision.fields.x.cycle.length,2);
  assert.equal(decision.fields.z.provider,'continue/1');
  assert.equal(stream.observe('p',2,{x:0}),'expired');
  for(let tick=81;tick<=96;tick++)assert.deepEqual(stream.at(tick),{x:tick%2?1:-1,z:1});
  for(let tick=81;tick<=100;tick++)stream.observe('p',tick,{x:-1,z:0});
  assert.deepEqual(stream.at(101),{x:-1,z:0});
  assert.equal(stream.decision().fields.x.provider,'continue/1');
  assert.equal(stream.rewind(80),true);
  assert.deepEqual(stream.at(81),{x:1,z:1});
  assert.equal(stream.observe('p',81,{x:0,z:-1}),'accepted');
  assert.deepEqual(stream.at(81),{x:0,z:-1});
  assert.deepEqual(projectStrawman(decision,81),{x:1,z:1});
});

const anchors=()=>[0,2000].map(x=>({pose:{x,y:0,z:0,vy:0,steps:0},component:{speed:24,jump:30,gravity:5}}));
const input=(x,jump=false)=>({x,z:0,jump});
test('one-step predictions adapt on a synthetic course with four changes of movement pattern',()=>{
  const command=t=>t<300?t%2?1:-1:t<600?1:t<900?[1,1,-1,0][t%4]:0;
  const stream=createStrawmanUpdater({actor:'peer',kind:'controls',horizon:150});
  stream.observe('peer',0,{x:command(0)});
  let holdMisses=0,forecastMisses=0;
  for(let t=1;t<=1200;t++){
    const predicted=stream.at(t).x;
    holdMisses+=command(t-1)!==command(t);
    forecastMisses+=predicted!==command(t);
    stream.observe('peer',t,{x:command(t)});
  }
  assert.equal(holdMisses,523);
  assert.ok(forecastMisses<=12,'more than one scoring window of errors on the repeated patterns');
});

test('Rationalizer distinguishes exact input replay, a unique completion, ambiguous histories, and contradiction',()=>{
  const start=anchors(),epoch={first:71,start:start.map(a=>a.pose),components:start.map(a=>a.component),
    commands:[[input(1,true),input(-1)],[input(0),input(-1)]]};
  const proof=replayPeerEpoch(epoch);
  assert.equal(rationalizePeerEpoch(epoch,proof).status,'verified');
  const unknown=structuredClone(epoch);unknown.commands[0][0]=null;
  assert.deepEqual(rationalizePeerEpoch(unknown,proof),{status:'compatible',inferred:[{slot:71,seat:0,input:input(1,true)}]});
  assert.equal(unknown.commands[0][0],null,'an inferred control never becomes a measurement');
  assert.equal(rationalizePeerEpoch(unknown,{...proof,contacts:[71]}).status,'mismatch');
  // The first command launched the avatar. An extra jump pulse during
  // flight is indistinguishable from no pulse under this movement rule.
  const ambiguous=structuredClone(epoch);ambiguous.commands[1][0]=null;
  assert.equal(rationalizePeerEpoch(ambiguous,proof).status,'ambiguous');
  unknown.commands[1]=[null,null];
  assert.equal(rationalizePeerEpoch(unknown,proof).status,'unknown');
  assert.equal(rationalizePeerEpoch(epoch,{...proof,end:[null,null]}).status,'invalid');
});

test('only measured peer inputs drive contact, agreement and dispute journals while prediction learns',()=>{
  for(const corrupt of [false,true]){
    const sent=[],saved=[],race=createPeerRace(anchors(),true,m=>sent.push(m),e=>saved.push(e));
    const advance=n=>{race.tick();race.receive({t:'input',slot:n,...input(n%2?1:-1)});};
    for(let i=1;i<=16;i++)advance(i);
    const state=structuredClone(race.state());
    assert.equal(race.prediction().fields.x.provider,'repeat/1');
    const {actor,revision}=race.prediction();
    assert.equal(race.proposePrediction({actor,revision,provider:'racer/1',controls:{x:[[-1,1]]}}),'accepted');
    assert.equal(race.prediction().fields.x.provider,'racer/1');
    const forecast=race.predictions({choice:'continue',size:500,ability:'input',reaction:'continue'});
    assert.equal(forecast.next().done,false);
    assert.deepEqual(race.state(),state);
    advance(17);
    assert.equal(race.prediction().fields.x.provider,'repeat/1');
    assert.equal(forecast.next().done,true,'stale predictions stop after a fresh input');
    for(let i=18;i<=30;i++)advance(i);
    const proof=structuredClone(sent.find(p=>p.t==='proof'));
    if(corrupt){
      proof.end[1][0]++;
      assert.throws(()=>race.receive(proof),/disagreed/);
      assert.equal(saved[0].status,'disputed');
      assert.equal(saved[0].diagnosis,'mismatch');
      assert.equal(race.state().confirmed,0);
    }else{
      race.receive(proof);
      assert.equal(saved[0].status,'agreed');
      assert.equal(race.state().confirmed,30);
      assert.deepEqual(replayPeerEpoch(saved[0]),saved[0].proof);
      assert.equal(saved[0].commands.length,30);
      assert.equal(race.state().remote.x,2000);
      assert.equal(race.hold(),30);
      assert.equal(race.seam(24,1),true);
      assert.equal(race.prediction().fields.x.tick,24);
    }
  }
});
