import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {arenaStats, createArenaState, recordArenaOutcome, runArenaTurn} from '../local-world/fgpt/arena.mjs';
import {createArenaApi} from '../local-world/fgpt/server.mjs';
import {createProvider} from '../local-world/fgpt/provider.mjs';

const context = {investigation:{bot:8, clue:'Assignment register 5 of 10', trace:'Assignment signature 3 of 10', fee:1}};
const request = {id:'round-1', mode:'government', prompt:'What should I do?', context};
const elected = {kind:'identify-owner', bot:8, human:42};
const evidence = {id:'referee-7', kind:'observed', source:'bot-bot-mafia', action:'identify-owner',
  bot:8, human:42, result:'unconfirmed', sequence:7, credits:-1, locked:0};
function fixture(packet) {
  const {role,input} = packet;
  let text;
  if (role === 'selector') text = JSON.stringify({promptId:'orient', challengerId:'resources', reason:'Compare the lead and fee.'});
  else if (role === 'draft') {
    if (!input.observation.investigation) text = 'You can wait.';
    else if (input.promptId === 'orient') text = JSON.stringify({answer:'Hold for another clue.', proposal:null});
    else text = JSON.stringify({answer:'Try owner 43 if you accept the fee.', proposal:elected});
  } else if (role === 'ballot') {
    text = JSON.stringify({choice:input.seat.id === 'timekeeper' ? 'lead' : 'alternative', reason:input.seat.intention});
  } else if (role === 'pen') text = JSON.stringify({approved:true, finding:'The action is explicitly a proposal.'});
  else if (role === 'exodus') text = 'Carry the unresolved fee decision forward.';
  else throw Error('Unexpected role ' + role);
  return {text, model:'fixture', usage:{total_tokens:5}};
}

test('one-shot selector, cabinet, Pen and Exodus retain evidence and the elected proposal', async () => {
  const calls = [];
  const call = packet => { calls.push(packet); return fixture(packet); };
  const {state,receipt} = await runArenaTurn({...request, state:createArenaState(), call});
  assert.equal(receipt.status,'accepted');
  assert.deepEqual(receipt.proposal,elected);
  assert.equal(receipt.promptId,'resources');
  assert.deepEqual(calls[1].input.publicBriefing.eligibleHumans,[42]);
  assert.deepEqual(calls.map(c => c.role), ['selector','draft','draft','ballot','ballot','ballot','pen','exodus']);
  assert.equal(new Set(calls.map(c => c.pairId)).size, 8);
  const [turn] = state.turns;
  assert.equal(turn.selection.promptId,'orient');
  assert.deepEqual(turn.dissent.map(b => b.seat),['timekeeper']);
  for (const [index,pair] of turn.pairs.entries()) {
    assert.deepEqual(pair.input,calls[index].input);
    assert.equal(pair.response,fixture(calls[index]).text);
    assert.equal(pair.attempts[0].tokens,5);
  }
  const duplicate = await runArenaTurn({...request, state, call});
  assert.equal(calls.length,8);
  assert.deepEqual(duplicate.receipt,receipt);
  await assert.rejects(runArenaTurn({...request,prompt:'Different question',state,call}), /different input/);
  const measured = recordArenaOutcome({state,id:request.id,outcome:evidence});
  assert.deepEqual(recordArenaOutcome({state:measured,id:request.id,outcome:evidence}),measured);
  assert.throws(() => recordArenaOutcome({state,id:request.id,outcome:{...evidence,human:9}}));
  const [row] = arenaStats(measured);
  assert.deepEqual([row.accepted,row.calls,row.measuredTokens,row.adjudicated,row.confirmed,row.spendableDelta,row.lockedDelta],
    [1,8,40,1,0,-1,0]);
  await runArenaTurn({...request,mode:'selector',id:'round-2',state:measured,call});
  const nextSelection = calls[8].input;
  assert.equal(nextSelection.genesis,receipt.successorGenesis);
  assert.equal(nextSelection.precedents[0].outcomes[0].id,evidence.id);
});

test('a retry reuses every returned pair and resumes the interrupted role under the original key', async () => {
  const seen = [];
  let interrupt = true;
  const call = packet => {
    seen.push(packet);
    if (packet.role === 'pen' && interrupt) {
      interrupt = false;
      throw Error('Temporary provider error.');
    }
    return fixture(packet);
  };
  const direct = {...request,mode:'direct',context:{}};
  const interrupted = await runArenaTurn({...direct,state:createArenaState(),call});
  assert.equal(interrupted.receipt.retryable,true);
  assert.equal(interrupted.state.genesisFrom,null);
  const resumed = await runArenaTurn({...direct,state:interrupted.state,call});
  assert.equal(resumed.receipt.status,'accepted');
  assert.deepEqual(seen.map(p => p.role),['draft','pen','pen','exodus']);
  assert.equal(seen[1].pairId,seen[2].pairId);
  assert.deepEqual(seen[1].input,seen[2].input);
  assert.equal(Object.hasOwn(seen[1].input,'proposal'),false);
  assert.equal(resumed.receipt.calls,4);
});

test('invalid selections and ballots receive one bound correction with the exact validation finding', async () => {
  const call = packet => {
    if (!packet.input.validationFinding) {
      if (packet.role === 'selector') return '{"promptId":"direct","challengerId":"resources","reason":"Try a route."}';
      if (packet.role === 'ballot') return '{"choice":"orient","reason":"Wrong namespace."}';
    }
    return fixture(packet);
  };
  const fixed = await runArenaTurn({...request,state:createArenaState(),call});
  assert.equal(fixed.receipt.status,'accepted');
  const pairs = fixed.state.turns[0].pairs;
  const selector = pairs.filter(p => p.role === 'selector');
  assert.equal(selector.length,2);
  assert.equal(selector[1].input.rejectedResponse,selector[0].response);
  assert.match(selector[1].input.validationFinding,/promptId must be one of orient, pace, resources/);
  const ballots = pairs.filter(p => p.role === 'ballot');
  assert.equal(ballots.length,6);
  for (let i=0; i<ballots.length; i+=2) {
    assert.equal(ballots[i].input.seat.id,ballots[i+1].input.seat.id);
    assert.equal(ballots[i].response,ballots[i+1].input.rejectedResponse);
    assert.match(ballots[i+1].input.validationFinding,/choice/);
  }
  const refused = await runArenaTurn({...request,state:createArenaState(),
    call:p => p.role === 'ballot' ? '{"choice":"chair","reason":"No such choice."}' : fixture(p)});
  assert.equal(refused.receipt.status,'failed');
  assert.equal(refused.state.turns[0].pairs.filter(p => p.role === 'ballot').length,2);
  assert.equal(refused.state.genesisFrom,null);
});

test('a register without a signature permits only its ten public candidates or a hold', async () => {
  const offer = {investigation:{bot:8,clue:'Assignment register 7 of 10',trace:'',fee:1}};
  const result = await runArenaTurn({...request,context:offer,mode:'direct',state:createArenaState(),call:p => {
    if (p.role === 'draft') {
      assert.deepEqual(p.input.publicBriefing.eligibleHumans,[60,61,62,63,64,65,66,67,68,69]);
      if (!p.input.finding) return JSON.stringify({answer:'Try human zero.',proposal:{...elected,human:0}});
      assert.match(p.input.finding,/outside the public clue/);
      return JSON.stringify({answer:'Try human 60 as a guess.',proposal:{...elected,human:60}});
    }
    return fixture(p);
  }});
  assert.equal(result.receipt.status,'accepted');
  assert.equal(result.receipt.proposal.human,60);
  assert.equal(result.state.turns[0].pairs.filter(p => p.role === 'draft').length,2);
});

test('invalid owner candidates cannot reach the referee and a tied cabinet does not advance Genesis', async () => {
  const bad = packet => packet.role === 'draft'
    ? JSON.stringify({answer:'An unknown owner.', proposal:{...elected,human:100}})
    : fixture(packet);
  const invalid = await runArenaTurn({...request,mode:'direct',state:createArenaState(),call:bad});
  assert.equal(invalid.receipt.status,'rejected');
  assert.deepEqual(invalid.state.turns[0].pairs.map(p => p.role),['draft','draft']);
  assert.equal(invalid.state.genesisFrom,null);
  const government = [{id:'guide',intention:'Offer an action.',weight:1},
    {id:'timekeeper',intention:'Protect timing.',weight:1}];
  const tie = await runArenaTurn({...request,state:createArenaState(),call:fixture,government});
  assert.equal(tie.receipt.status,'rejected');
  assert.deepEqual(tie.state.turns[0].tally,{lead:1,alternative:1});
  assert.equal(tie.state.genesisFrom,null);
});

async function listen(handler) {
  const server = createServer(handler);
  await new Promise((resolve,reject) => server.once('error',reject).listen(0,'127.0.0.1',resolve));
  return {origin:'http://127.0.0.1:' + server.address().port,
    close:() => new Promise(resolve => server.close(resolve))};
}

test('HTTP profiles restore their own SQLite receipts and isolate provider idempotency keys', async t => {
  const traffic = [];
  const model = await listen(async (req,res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks).toString());
    const input = JSON.parse(body.messages[1].content);
    const role = 'previousGenesis' in input ? 'exodus' : 'answer' in input ? 'pen' : 'draft';
    traffic.push({messages:body.messages, model:body.model, key:req.headers['idempotency-key']});
    const answer = fixture({role,input});
    res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({
      model:'fixture',usage:answer.usage, choices:[{finish_reason:'stop',message:{role:'assistant',content:answer.text}}]
    }));
  });
  const dataDir = await mkdtemp(join(tmpdir(),'fgpt-arena-test-'));
  const provider = createProvider({FGPT_URL:model.origin,FGPT_MODEL:'fixture'});
  let api;
  const game = await listen((req,res) => api.handle(req,res));
  api = createArenaApi({dataDir,origin:game.origin,provider});
  t.after(async () => {
    await game.close();
    api.close();
    await model.close();
    await rm(dataDir,{recursive:true,force:true});
  });
  const path = game.origin + '/api/fgpt/';
  const visit = async () => {
    const response = await fetch(path + 'state');
    assert.equal(response.status,200);
    const state = await response.json();
    assert.equal(state.configured,true);
    assert.deepEqual(state.stats,[]);
    return response.headers.get('set-cookie').split(';')[0];
  };
  const post = (op, cookie, body) => fetch(path + op,{method:'POST',
    headers:{origin:game.origin,'content-type':'application/json',cookie},body:JSON.stringify(body)});
  const first = await visit(), second = await visit();
  assert.notEqual(first,second);
  const turn = {...request,mode:'direct'};
  const accepted = await post('turn',first,turn);
  assert.equal(accepted.status,200);
  assert.deepEqual((await accepted.json()).receipt.proposal,elected);
  const absent = await fetch(path+'receipt?id=round-1',{headers:{cookie:second}});
  assert.equal(absent.status,404);
  const wrongOutcome = await post('outcome',first,{id:turn.id,outcome:{...evidence,human:99}});
  assert.equal(wrongOutcome.status,400);
  const observed = await post('outcome',first,{id:turn.id,outcome:evidence});
  assert.equal((await observed.json()).stats[0].adjudicated,1);
  api.close();
  api = createArenaApi({dataDir,origin:game.origin,provider});
  const restored = await post('turn',first,turn);
  assert.equal((await restored.json()).receipt.status,'accepted');
  assert.equal(traffic.length,3);
  const secondTurn = await post('turn',second,turn);
  assert.equal((await secondTurn.json()).stats[0].adjudicated,0);
  assert.equal(traffic.length,6);
  for (const record of traffic) {
    assert.deepEqual(record.messages.map(m => m.role), ['system','user']);
    assert.ok(record.key);
  }
  assert.equal(new Set(traffic.map(record => record.key)).size,6);
});

test('a replacement cabinet governs new turns while interrupted votes retain their seats and obligations', async t => {
  const dataDir = await mkdtemp(join(tmpdir(),'fgpt-charter-test-'));
  const charterFile = join(dataDir,'charter.json');
  const old = {egregore:{id:'original',obligations:['Wait for Mira.']},genesis:'Mira is expected.',
    seats:[{id:'timekeeper',intention:'Keep promises.',weight:2},{id:'guide',intention:'Offer a move.',weight:1}]};
  const replacement = {egregore:{id:'later',obligations:['Explain room entry.']},genesis:'Check room access.',
    seats:[{id:'steward',intention:'Respect fees.',weight:3}]};
  let interrupted = false;
  const provider = {name:'fixture', configured:true, speech:false, call(packet) {
    if (packet.role === 'ballot' && packet.input.seat.id === 'guide' && !interrupted) {
      interrupted = true;
      throw Error('Stopped during the vote.');
    }
    return fixture(packet);
  }};
  let api;
  const game = await listen((req,res) => api.handle(req,res));
  const open = () => createArenaApi({dataDir,origin:game.origin,charterFile,provider});
  t.after(async () => {
    await game.close();
    api?.close();
    await rm(dataDir,{recursive:true,force:true});
  });
  await writeFile(charterFile,JSON.stringify({seats:[{id:'guide',intention:'Listen.',weight:0}]}));
  assert.throws(open,/weights/);
  await writeFile(charterFile,JSON.stringify(old));
  api = open();
  const path = game.origin + '/api/fgpt/';
  const first = await fetch(path+'state');
  const cookie = first.headers.get('set-cookie').split(';')[0];
  assert.equal((await first.json()).genesis,old.genesis);
  const run = async id => {
    const result = await fetch(path+'turn',{method:'POST', headers:{origin:game.origin,cookie,'content-type':'application/json'},
      body:JSON.stringify({...request,id})});
    assert.equal(result.status,200);
    return (await result.json()).receipt;
  };
  const query = async op => (await fetch(path+op,{headers:{cookie}})).json();
  assert.equal((await run('original-vote')).retryable,true);
  await writeFile(charterFile,JSON.stringify(replacement));
  assert.deepEqual((await query('state')).seats,old.seats);
  api.close();
  api = open();
  const restored = await query('state');
  assert.deepEqual(restored.egregore.obligations,old.egregore.obligations);
  assert.deepEqual(restored.seats,replacement.seats);
  const decided = await run('original-vote');
  assert.equal(decided.status,'accepted');
  assert.equal(decided.proposal,null);
  const {turn} = await query('receipt?id=original-vote');
  assert.deepEqual(turn.request.cabinet,old.seats);
  assert.equal(turn.genesis,old.genesis);
  assert.deepEqual(turn.tally,{lead:2,alternative:1});
  assert.deepEqual((await run('new-vote')).proposal,elected);
  const next = await query('receipt?id=new-vote');
  assert.deepEqual(next.turn.request.cabinet,replacement.seats);
  assert.equal(next.turn.genesisFrom,'original-vote');
  assert.equal(next.turn.genesis,decided.successorGenesis);
  assert.equal(next.egregore.id,old.egregore.id);
  const fresh = await (await fetch(path+'state')).json();
  assert.equal(fresh.egregore.id,replacement.egregore.id);
  assert.equal(fresh.genesis,replacement.genesis);
});
