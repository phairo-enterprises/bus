// Rooms 063.33 and 067.33 • one controlled Rat Race run, no network listener.
// Node 24 • node tools/tutorial-063-067.mjs --delay-ms 640 --loss 1 --duplicates 2
// --teach prints the measured text for "Write a teaching script" in the existing rooms.
import {EngineLessons} from '../tutorial-catalog.js';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {setImmediate as settle} from 'node:timers/promises';
import {parseArgs} from 'node:util';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';
import {createWorldOnline} from '../plate/world-online.js';
import {createSpacetimeWorld} from '../plate/spacetime-world.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {jungleRace} from '../plate/shared-jungle.js';
import {BASIS_SCALE,GRAVY_PHYSICS_REVISION} from '../plate/plate-movement.js';
import {nativeMovementHistory,acceptedInput} from '../plate/native-movement-history.js';
import {nativeReplayIdentity} from '../plate/native-exact-replay.js';
import {turnPlateInput} from '../plate/strawman-turn.js';
import {joinWorld,syncWorld,leaveWorld,spectateWorld} from '../spacetimedb/src/world-service.mjs';

const clean=value=>JSON.parse(JSON.stringify(value));
const hash=value=>createHash('sha256').update(JSON.stringify(value,(_,v)=>typeof v==='bigint'?String(v)+'n':v)).digest('hex');
const basis=()=>({rightX:BASIS_SCALE,rightZ:0,invertedPitch:false});
const rest={x:0,z:0,jump:false,action:''};

// These ranges stage a single 500 ms playback while its response is in flight.
// They are exercise parameters, independent of the World rules.
const {values}=parseArgs({options:{'delay-ms':{type:'string',default:'640'},
  loss:{type:'string',default:'1'},duplicates:{type:'string',default:'2'},json:{type:'boolean'},teach:{type:'boolean'}}});
function parameter(key,min,max) {
  const value=Number(values[key]);
  assert(/^\d+$/.test(values[key]) && Number.isSafeInteger(value) && value>=min && value<=max,
    '--'+key+' must be an integer from '+min+' through '+max);
  return value;
}
const delay=parameter('delay-ms',520,2000),loss=parameter('loss',0,3),duplicates=parameter('duplicates',0,8);
assert(!(values.json&&values.teach),'Choose one output format, --json or --teach');
const checks=[];
function expect(label,observed,expected) {
  checks.push({label,expected,observed});
  assert.deepEqual(observed,expected,label);
}

function database(snapshot={}) {
  let serial=snapshot.serial??0n;
  const names={worldSeat:'id',worldProfile:'key',worldCatalog:'id',worldLink:'id',worldWaitRooms:'id',
    worldAdmission:'sessionKey',globPlayer:'owner',currencyReceipt:'id'};
  const db={};
  for(const [name,key] of Object.entries(names)){
    const rows=new Map(structuredClone(snapshot[name]??[]).map(row=>[row[key],row]));
    const save=row=>(rows.set(row[key],row),row);
    db[name]={insert:row=>save(name==='worldAdmission'?{...row,serial:++serial}:row),
      iter:()=>rows.values(),[key]:{find:id=>rows.get(id),update:save,delete:id=>rows.delete(id)}};
  }
  const checkpoint=()=>structuredClone({serial,...Object.fromEntries(
    Object.entries(db).map(([name,table])=>[name,[...table.iter()]]))});
  return {db,checkpoint,seat:id=>JSON.parse(db.worldSeat.id.find(id).body)};
}

// Only time, HTTP delivery and storage are substituted. Requests use the real transport.
function lab() {
  const {db,checkpoint,seat}=database();
  let now=1000,serial=0;
  const timers=new Map(),calls=[];
  function later(fn,ms) {
    timers.set(++serial,{at:now+ms,fn});
    return serial;
  }
  async function until(end) {
    assert(end>=now);
    for(let n=0;n<500;n++){
      const next=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];
      if(!next || next[1].at>end){now=end;return;}
      const [id,event]=next;
      now=event.at;timers.delete(id);event.fn();await settle();
    }
    assert.fail('Fixture timer loop');
  }
  const log=[];
  function deliver(sender,args,kind='send') {
    const admission=db.worldAdmission.sessionKey.find(sender+'/'+args[0]);
    const id=admission.serial.toString(16).padStart(16,'0');
    const prior=seat(id).lastSeq;
    const result=syncWorld(db,sender,now,...args);
    log.push({sender,args,kind,id,at:now,prior,accepted:result.accepted,code:result.code,after:checkpoint()});
    return result;
  }
  function endpoint(sender) {
    const browser=Object.assign(new EventTarget(),{
      location:new URL('http://127.0.0.1:3181/'),document:{cookie:''},performance:{now:()=>now},
      crypto:{randomUUID:()=>'00000000-0000-4000-8000-'+String(++serial).padStart(12,'0')},
      setTimeout:later,clearTimeout:id=>timers.delete(id),
      async fetch(url,{body,headers}){
        const method=new URL(url).pathname.split('/').pop();
        if(method==='identity')return Response.json({token:sender});
        const args=JSON.parse(body);
        const call={sender,method,at:now,args};
        calls.push(call);
        if(method==='world_spectate'){
          assert.equal(headers.Authorization,undefined);
          return Response.json(JSON.stringify(spectateWorld(db,now)));
        }
        assert.equal(headers.Authorization,'Bearer '+sender);
        const run={world_join:joinWorld,world_leave:leaveWorld}[method];
        const reply=method==='world_sync'?deliver(sender,args):run(db,sender,now,...args);
        if(method==='world_join')Object.assign(browser,{id:reply.id,session:args[1]});
        if(method==='world_sync'){
          call.packet=JSON.parse(args[1]);
          call.accepted=reply.accepted;
          const override=await browser.onSync?.(call,reply);
          if(override)return override;
        }
        return Response.json(JSON.stringify(reply));
      }
    });
    return browser;
  }
  return {db,seat,checkpoint,endpoint,calls,log,deliver,until,later,get now(){return now;}};
}

async function watch(sim,ids) {
  const before=sim.checkpoint(),watcher=sim.endpoint('observer'),start=sim.calls.length;
  const feed=await createSpacetimeWorld(watcher).spectate();
  const requests=sim.calls.slice(start).map(c=>c.method);
  assert.deepEqual(requests,['world_spectate']);
  assert.equal(watcher.session,undefined);
  assert.equal(feed.population,ids.length);
  assert.deepEqual(feed.racers.map(r=>r.id).sort(),ids.slice().sort());
  for(const r of feed.racers){
    const {sample}=sim.seat(r.id).packRace;
    assert.deepEqual([r.x,r.y,r.z,r.sampledTick],[sample.x,sample.y,sample.z,sample.slot*4]);
  }
  const after=sim.checkpoint();
  assert.deepEqual(after,before,'A spectator read must not change an admission, seat, progress or credit record');
  return {requests,roster:feed.racers,unchanged:hash(after)===hash(before),before:hash(before),after:hash(after)};
}

function reopen(samples,recorder,script) {
  const archive=clean(recorder.save()),reader=nativeMovementHistory(archive);
  const buttons=['left','right','forward','backward','jump','dash','jumpHeld','stick'];
  const replay=[];
  for(const [index,{tick,input,body}] of samples.entries()){
    assert.equal(tick,script.startTick+index+1);
    const planned=turnPlateInput(script,index===0,script.choice,tick);
    const stored=acceptedInput(reader.inspect(tick));
    for(const key of buttons){
      assert.deepEqual(planned[key],input[key],key+' event at '+tick);
      assert.deepEqual(stored[key],input[key],key+' archived at '+tick);
    }
    for(const [key,value] of Object.entries(stored)){
      assert.deepEqual(value,key==='stick'?input.stick??null:Boolean(input[key]),key+' mask at '+tick);
    }
    const exact=reader.replay(tick);
    assert.ok(exact.body,exact.reason);
    assert.deepEqual(exact.body,body,'complete native body at tick '+tick);
    replay.push(exact.body);
  }
  const pulses=samples.filter(s=>s.input.jump||s.input.dash);
  expect('067.33 • one directed press [pressed,admitted,action]',(script.presses??[]).map(p=>[p.pressed,p.tick,p.action]),[[4,5,'dash']]);
  expect('067.33 • pulse [tick,direction]',pulses.map(s=>[s.tick,s.body.dashX]),[[5,-BASIS_SCALE]]);
  expect('067.33 • complete native bodies after reopen',replay.length,60);
  const identity=nativeReplayIdentity();
  assert.equal(identity.component.revision,GRAVY_PHYSICS_REVISION);
  return {identity,script,steps:replay.length,observed:hash(samples.map(s=>s.body)),replayed:hash(replay)};
}

function compareWorld(saved,log,id,peer,wire) {
  // The exact pass includes delivery metadata. The control pass omits extra
  // deliveries, so compare simulation state separately from view/lease data.
  const exact=database(saved),once=database(saved);
  let original,applications=0,seen=0;
  const receipts=[];
  for(const event of log){
    const {sender,args,kind,at,accepted,code,after}=event;
    const input=JSON.parse(args[1]);
    const reply=syncWorld(exact.db,sender,at,...args);
    assert.deepEqual([reply.accepted,reply.code],[accepted,code]);
    assert.deepEqual(exact.checkpoint(),after,'all stored rows after '+kind+' at '+at);
    const current=exact.seat(id);
    const moved=event.id===id && input.seq===wire.seq;
    if(moved && kind!=='changed'){
      assert.deepEqual(input,wire);
      if(!original)original={bytes:args[1],session:args[0],until:current.heldUntil};
      assert.equal(args[0],original.session);
      assert.equal(args[1],original.bytes);
      assert.equal(current.heldUntil,original.until);
      assert.deepEqual(current.lastCommand,wire);
      assert.equal(accepted,wire.seq);
      applications+=accepted-event.prior;
      seen++;
    }
    if(!moved || seen===1 && kind==='send')syncWorld(once.db,sender,at,...args);
    receipts.push({at,kind,id:event.id,seq:input.seq,prior:event.prior,accepted,code,
      heldUntil:current.heldUntil,commandHash:hash(args[1]),rows:hash(after)});
  }
  expect('063.33 • delivered / applied',[seen,applications],[1+duplicates+loss,1]);
  const actors=[];
  for(const key of [id,peer]){
    const actual=exact.seat(key),single=once.seat(key);
    for(const field of ['id','actor','tick','app','held','heldUntil','pendingJump','packRace','lastSeq','lastCommand']){
      assert.deepEqual(actual[field],single[field],'control with one delivery • '+key+' '+field);
    }
    actors.push({id:key,actor:hash(actual.actor),singleDelivery:hash(single.actor),seat:hash(actual)});
  }
  expect('067.33 • full actor matches against one delivery',actors.filter(a=>a.actor===a.singleDelivery).length,2);
  return {saved:hash(saved),receipts,actors,allRows:hash(exact.checkpoint()),applications};
}

// A wrong sequence and an old seat's late success are different failure cases.
async function delayedReceipt(kind) {
  const sim=lab(),endpoint=sim.endpoint('reed'),frames=[];
  const client=createWorldOnline({browser:endpoint,onFrame:f=>frames.push(clean(f))});
  async function join(){
    await client.join('Reed');await sim.until(sim.now);
    assert.equal(client.state().connection,'connected');
  }
  await join();
  const first=endpoint.id,session=endpoint.session;
  const retired=Promise.withResolvers(),replacement=Promise.withResolvers();
  let committed,received;
  endpoint.onSync=async(call,reply)=>{
    if(call.packet.seq!==2)return;
    if(call.args[0]!==session){await replacement.promise;return;}
    committed=reply.accepted;
    if(kind==='wrong'){
      received=reply.accepted-1;
      return Response.json(JSON.stringify({...reply,accepted:received}));
    }
    await retired.promise;
  };
  client.input({x:1});await sim.until(sim.now+200);
  assert.equal(committed,2);
  assert.equal(frames.length,1);
  if(kind==='wrong'){
    assert.equal(client.state().mode,'interrupted');
    assert.equal([...sim.db.worldSeat.iter()].length,0);
    return {sent:committed,received,mode:client.state().mode,appliedFrames:frames.length-1};
  }

  // Keep the new session's seq 2 in flight when the old session's seq 2 arrives.
  client.leave();await join();
  assert.notEqual(endpoint.id,first);assert.notEqual(endpoint.session,session);
  client.input({x:-1});await sim.until(sim.now+550);
  const current=sim.seat(endpoint.id);
  assert.equal(current.lastSeq,committed);
  assert.equal(current.lastCommand.x,-1);
  assert.equal(frames.length,2);
  const before=sim.checkpoint(),seen=clean(frames),status=structuredClone(client.state());
  const latestSession=endpoint.session;
  assert(client.networkPressure(sim.now)?.waiting);
  retired.resolve();await settle();
  const lateFrames=frames.length-seen.length;
  assert.deepEqual(frames,seen);
  assert.deepEqual(client.state(),status);
  assert.deepEqual(sim.checkpoint(),before);
  assert(client.networkPressure(sim.now)?.waiting);
  client.input({x:0,z:1});
  replacement.resolve();await settle();
  assert.equal(frames.length,3);
  assert(!client.networkPressure(sim.now)?.waiting);
  await sim.until(sim.now);
  const next=sim.seat(endpoint.id).lastSeq;
  assert.equal(next,committed+1);
  assert.equal(frames.length,4);
  client.leave();await settle();
  return {oldSeat:first,oldSession:session,newSeat:endpoint.id,newSession:latestSession,overlappingSeq:committed,lateFrames,next};
}

async function lesson() {
  const sim=lab(),a=sim.endpoint('alder'),b=sim.endpoint('beech');
  let frame,world;
  const game=createPlateGame(null,{maps:[jungleRace],sharedJungleGround:sharedJungleWorld,cameraBasis:basis,
    requestFrame:f=>{frame=f;return 1;},cancelFrame(){},readNetworkPressure:at=>world.networkPressure(at),
    captureTurnWire:draft=>world.captureTurnWire(draft),onTurnPlayback:turn=>world.admitTurnWire(turn)});
  game.start({mode:'play'});
  world=createWorldPlay(game,basis,()=>{},a);
  const press=(action,down)=>{world.input(action,down);game.press(action,down);};
  await world.join('Alder');await sim.until(sim.now);
  assert.equal(world.status().connection,'connected');
  assert(game.enterMap('rat-001'));assert(world.action('enterRace'));
  const peer=createSpacetimeWorld(b);
  const second=await peer.join('Beech');
  assert.notEqual(a.id,b.id);assert.notEqual(a.session,b.session);
  const poll=seq=>peer.sync(second.token,{seq,...rest});

  // Hold a single idle poll 500 ms to enter ordinary network planning.
  let open;
  a.onSync=async({packet},reply)=>{
    if(reply.frame.app.room==='rat'&&!packet.action&&!open){
      open=Promise.withResolvers();
      await open.promise;
    }
  };
  await sim.until(1200);
  await peer.sync(second.token,{seq:1,...rest,action:'enterRace'});
  assert.equal(world.frame.app.room,'rat');
  assert(game.getState().ratRaceActive);
  await sim.until(1900);
  assert(world.networkPressure(sim.now)?.waiting);
  frame(sim.now);
  assert.equal(game.playTurn.phase,'planning');
  open.resolve();await settle();
  press('right',true);
  await sim.until(game.playTurn.nextAt);
  const start=sim.now;
  const saved=sim.checkpoint();
  sim.log.length=0;
  assert.equal(sim.seat(a.id).tick,408);
  assert.deepEqual([sim.seat(a.id).packRace.band,sim.seat(b.id).packRace.band],['front','middle']);

  // Fixture observer on this live client only. No online recorder or credit is enabled.
  const recorder=nativeMovementHistory(),samples=[];
  game.onMovementSample((tick,actor,input,sample)=>{
    recorder.record(tick,actor,input,sample);
    samples.push({tick,body:structuredClone(actor),input:structuredClone(input)});
  },(...args)=>recorder.prepare(...args));
  const transmissions=[];
  a.onSync=async(call,reply)=>{
    if(!call.packet.x)return;
    transmissions.push(call);
    const number=transmissions.length;
    if(number===1){
      for(let i=0;i<duplicates;i++)sim.deliver(call.sender,call.args,'duplicate');
    }
    // Drop the reply only after the real handler has committed the command.
    await new Promise(resolve=>sim.later(resolve,delay));
    call.deliveredAt=sim.now;
    if(number<=loss)return new Response('withheld',{status:503});
  };
  frame(start);await sim.until(start);
  assert.equal(game.playTurn.source,'network');
  const wire={seq:4,...rest,x:1};
  assert.deepEqual(transmissions[0].packet,wire);
  const [session,encoded,...cursor]=transmissions[0].args;
  assert.equal(session,a.session);
  const prior=sim.checkpoint();
  const changed=sim.deliver('alder',[session,JSON.stringify({...JSON.parse(encoded),x:-1}),...cursor],'changed');
  expect('063.33 • same sequence with changed direction',[changed.status,changed.code],[409,'sequence_conflict']);
  assert.deepEqual(sim.checkpoint(),prior);

  const contacts=[];
  let spectator;
  for(let slot=1;slot<=15;slot++){
    await sim.until(start+Math.ceil(slot*1000/30));
    // Reverse for a single local dash, then release before the next admitted tick.
    if(slot===2){
      press('right',false);press('left',true);
      press('dash',true);press('dash',false);press('left',false);
    }
    frame(sim.now);
    if(![4,5,6,7,11].includes(slot))continue;
    await poll(2);
    const left=sim.seat(a.id),right=sim.seat(b.id);
    assert.deepEqual(left.lastCommand,wire);
    contacts.push([left.tick,left.actor.x,right.actor.x,left.packRace.rollbacks,
      left.packRace.contacts,right.packRace.contacts]);
    if(slot===7)spectator=await watch(sim,[a.id,b.id]);
  }
  expect('063.33 • [tick,xA,xB,rollbackA,contactsA,contactsB]',contacts,[
    [424,120,420,0,0,0],[428,150,420,1,0,0],[432,180,420,2,0,0],
    [436,180,420,2,1,1],[452,180,420,2,4,4]
  ]);
  expect('071 • spectator [racers, storage unchanged]',[spectator.roster.length,spectator.unchanged],[2,true]);
  const native=reopen(samples,recorder,clean(game.playTurn.script));
  assert.deepEqual(native.script.wire,{...rest,x:1});
  expect('067.33 • no stray coarse command',world.captureTurnWire({choice:'continue',ability:'input'}),rest);
  await sim.until(start+501);frame(sim.now);
  assert.equal(game.playTurn.phase,'planning');
  assert(world.networkPressure(sim.now)?.waiting);

  let ackAt=start+delay;
  for(let n=0;n<loss;n++){
    await sim.until(ackAt);
    assert.equal(world.status().connection,'retrying');
    const retryAt=ackAt+200*2**n;
    await sim.until(retryAt-1);
    assert.equal(transmissions.length,n+1);
    await sim.until(retryAt);
    assert.equal(transmissions.at(-1).at,retryAt);
    assert(world.networkPressure(sim.now)?.waiting);
    assert.equal(sim.seat(a.id).heldUntil,450);
    ackAt=retryAt+delay;
  }
  await sim.until(ackAt-1);
  assert.equal(sim.seat(a.id).lastSeq,wire.seq);
  assert(world.networkPressure(sim.now)?.waiting);
  await sim.until(ackAt);
  const active=sim.seat(a.id);
  expect('063.33 • recovered [connection,resends,next sequence]',[world.status().connection,
    transmissions.length-1,active.lastSeq],['connected',loss,wire.seq+1]);
  assert.deepEqual(active.lastCommand,{seq:wire.seq+1,...rest});
  assert.equal(active.displayName,'Alder');
  assert.equal(transmissions.at(-1).deliveredAt,ackAt);
  assert(!world.networkPressure(sim.now)?.waiting);
  assert.equal(samples.length,60);
  for(const call of transmissions){
    assert.equal(call.deliveredAt-call.at,delay);
    assert.deepEqual(call.args,transmissions[0].args);
    assert.equal(call.accepted,wire.seq);
  }
  const replay=compareWorld(saved,sim.log,a.id,b.id,wire);
  assert.equal(replay.allRows,hash(sim.checkpoint()));
  const timeline=transmissions.map(({at,deliveredAt,accepted},i)=>({sent:at,replyAt:deliveredAt,
    session,seat:a.id,command:wire,serverAccepted:accepted,received:i===loss?accepted:'withheld'}));
  world.disconnect();game.destroy();await peer.leave(second.token);await settle();
  assert.equal([...sim.db.worldSeat.iter()].length,0);
  return {start,ackAt,timeline,contacts,replay,native,spectator};
}

// The catalog supplies destinations. Nothing here writes a lesson, draft, save or manifest.
function teaching(race) {
  const {timeline,contacts,replay,native}=race;
  const seq=timeline[0].command.seq;
  function card(id,number,title,lines,exercise) {
    const room=EngineLessons.byId.get(id);
    assert.equal(EngineLessons.lessons.indexOf(room)+1,number);
    if(room.number)assert.equal(Number(room.number),number);
    return {id,title,lines,exercise};
  }
  assert(EngineLessons.byId.get('net-contact').related.includes('net-replay'));
  const count=replay.receipts.filter(r=>r.id===timeline[0].seat && r.accepted===seq).length;
  return [
    card('net-contact',63,'063.33 · How many times should one move count?',[
      `Alder moves right toward Beech. Replies take ${delay} ms. Withhold ${loss} of the committed replies and set the duplicate count to ${duplicates}. Predict how many times the right input should apply.`,
      `Expected one application. Observed ${replay.applications} for sequence ${seq} across ${count} ${count===1?'delivery':'deliveries'}. At World tick 428 the server discarded a one-sided bump. Alder still reached ${contacts[1][1]} mm.`,
      `At tick 436 both sides claimed contact. Alder held at ${contacts[3][1]} mm and Beech at ${contacts[3][2]} mm. Follow Connected rooms to 067 with this same pair.`
    ],'Change --duplicates in node tools/tutorial-063-067.mjs --duplicates 4 --teach. Which number changes? Check spacetimedb/src/world/pack-race.mjs lines 295–340.'),
    card('net-replay',67,'067.33 · Can the same actor repeat every step?',[
      'Keep the accepted right input. During playback tap left and Dash, then release both. The local press belongs to movement tick 4. Predict its first admitted tick and the next World command.',
      `Expected one dash on tick 5, then neutral. Observed tick ${native.script.presses[0].tick}, then neutral. The reopened native recording matched ${native.steps} of 60 complete bodies.`,
      `Another seat can use the same sequence. The old reply could not release the new seat’s input. The observer saw ${race.spectator.roster.length} racers and changed no stored rows.`
    ],'Try node tools/tutorial-063-067.mjs --delay-ms 800 --loss 2 --teach. Compare the reply time with the dash tick. See plate/world-online.js lines 334–359 and plate/native-movement-history.js lines 69–97.')
  ];
}

const race=await lesson();
const wrong=await delayedReceipt('wrong'),late=await delayedReceipt('late');
expect('063.33 • wrong acknowledgement [sent,received,mode,delivered frames]',
  [wrong.sent,wrong.received,wrong.mode,wrong.appliedFrames],[2,1,'interrupted',0]);
expect('063.33 • retired seat [same sequence,late frames,next]',
  [late.overlappingSeq,late.lateFrames,late.next],[2,0,3]);
const cards=teaching(race);
if(values.json)console.log(JSON.stringify({delay,loss,duplicates,checks,race,wrong,late,cards},null,2));
else if(values.teach){
  for(const {id,title,lines,exercise} of cards)
    console.log([id,'Script title',title,'','Teaching lines',...lines,'','Practice exercise',exercise,''].join('\n'));
}
else {
  console.log('063.33 → 067.33 • controlled local World • '+delay+' ms per reply • replies withheld '+loss+' • duplicates '+duplicates);
  for(const {label,expected,observed} of checks){
    console.log(label+'\n  expected '+JSON.stringify(expected)+'\n  observed '+JSON.stringify(observed));
  }
  console.log('Seat '+race.timeline[0].seat+' • sends '+race.timeline.map(row=>row.sent).join(', ')+' ms • valid ack '+race.ackAt+' ms');
  console.log('Native CMC revision '+race.native.identity.component.revision+' • SHA-256 '+race.native.observed);
}
