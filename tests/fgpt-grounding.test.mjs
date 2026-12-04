import test from 'node:test';
import assert from 'node:assert/strict';
import {createArenaState, runArenaTurn, recordArenaOutcome} from '../local-world/fgpt/arena.mjs';

const investigation = {bot:23, clue:'Assignment register 7 of 10', trace:'Assignment signature 2 of 10',fee:1};
const prompt = 'Propose a guess from the public record.';
const offer = {kind:'identify-owner',bot:23,human:61};
const paidLine = 'I propose testing B0024 for owner H062. The quoted fee is 1 sandbox credit.';
const holdLine = 'I propose holding the investigation of B0024. Holding costs 0 sandbox credits.';
const badDescription = 'Bot 61 owns bot 61 and has been paid.';
const cabinet = [{id:'fresh-chair',intention:'Prefer evidence.',weight:4}];
const base = {id:'turn-23',mode:'government',government:cabinet,context:{investigation},prompt};
function worker(p) {
  if (p.role === 'selector') return '{"promptId":"orient","challengerId":"pace","reason":"Compare a guess and a hold."}';
  if (p.role === 'draft') return JSON.stringify({rationale:badDescription,proposal:p.input.promptId === 'pace' ? null : offer});
  if (p.role === 'ballot') return '{"choice":"lead","reason":"The signature supports the guess."}';
  if (p.role === 'pen') return '{"approved":true,"finding":"The proposed action fits the request."}';
  if (p.role === 'exodus') return 'The proposal awaits a player decision.';
  throw Error('Unexpected role ' + p.role);
}

test('candidate, ballot, review, accepted speech and referee share one public action and quote', async () => {
  const packets = [];
  const {state,receipt} = await runArenaTurn({...base,state:createArenaState(),call:p => {
    packets.push(p);
    return {text:worker(p),runId:'run-' + packets.length,sessionId:'session-' + packets.length};
  }});
  assert.equal(receipt.status,'accepted');
  assert.equal(receipt.answer,paidLine);
  assert.equal(receipt.presentation,'action-receipt-v1');
  assert.deepEqual(receipt.proposal,offer);
  assert.equal(receipt.quotedFee,1);
  const published = {answer:paidLine,proposal:offer,quotedFee:1};
  const ballot = packets.find(p => p.role === 'ballot');
  assert.deepEqual(ballot.input.candidates.lead,published);
  assert.deepEqual(ballot.input.candidates.alternative,{answer:holdLine,proposal:null,quotedFee:0});
  const pen = packets.find(p => p.role === 'pen').input;
  assert.deepEqual({answer:pen.answer,proposal:pen.proposal,quotedFee:pen.quotedFee},published);
  assert.deepEqual(packets.at(-1).input.acceptedPair,{id:base.id,prompt,...published});
  assert.equal(state.turns[0].actionRationale,badDescription);
  assert.equal(JSON.parse(state.turns[0].pairs.find(p => p.role === 'draft').response).rationale,badDescription);
  assert.equal(state.turns[0].pairs[0].attempts[0].sessionId,'session-1');
  assert.equal(state.turns[0].pairs[0].attempts[0].runId,'run-1');
  const outcome = {id:'referee-9',kind:'observed',source:'bot-bot-mafia',action:offer.kind,bot:offer.bot,
    human:offer.human,result:'confirmed',sequence:9,credits:-1,locked:10};
  assert.equal(recordArenaOutcome({state,id:base.id,outcome}).turns[0].outcomes.length,1);
  assert.throws(() => recordArenaOutcome({state,id:base.id,outcome:{...outcome,credits:-3}}), /fee/);
  const held = await runArenaTurn({...base,mode:'direct',state:createArenaState(),call:p =>
    p.role === 'draft' ? JSON.stringify({rationale:badDescription,proposal:null}) : worker(p)});
  assert.deepEqual([held.receipt.answer,held.receipt.proposal,held.receipt.quotedFee],[holdLine,null,0]);
  assert.throws(() => recordArenaOutcome({state:held.state,id:base.id,outcome}));
});

test('legacy terminal receipts replay verbatim while an interrupted cabinet votes and reviews the newly bound action', async () => {
  const state = createArenaState();
  const request = {prompt,context:base.context,mode:base.mode,cabinet};
  const raw = JSON.stringify({answer:badDescription,proposal:offer});
  const oldPair = (stage,role,response) => ({pairId:JSON.stringify([base.id,stage]),role,instruction:'old packet',input:{},
    response,attempts:[{status:'returned'}]});
  const pairs = [oldPair('select','selector',worker({role:'selector'})),
    oldPair('draft-lead','draft',raw),oldPair('draft-alternative','draft',JSON.stringify({answer:'wait',proposal:null})),
    oldPair('vote-fresh-chair','ballot','{"choice":"alternative","reason":"Different old candidate."}'),
    oldPair('review-0','pen','{"approved":true,"finding":"Old wording."}')];
  state.turns.push({id:base.id,mode:base.mode,request,genesis:state.genesis,genesisFrom:null,pairs,ballots:[],outcomes:[]});
  const terminal = structuredClone(state);
  const oldReceipt = {id:base.id,mode:base.mode,status:'accepted',answer:badDescription,proposal:offer};
  terminal.turns[0].receipt = oldReceipt;
  assert.deepEqual((await runArenaTurn({...base,state:terminal,call:() => {throw Error('Unexpected call');}})).receipt,oldReceipt);
  const calls = [];
  const resumed = await runArenaTurn({...base,state,government:[{id:'other',weight:1,intention:'Different.'}],
    call:p => {calls.push(p); return worker(p);}});
  assert.deepEqual(calls.map(p => p.role),['ballot','pen','exodus']);
  assert.equal(calls[0].input.seat.id,'fresh-chair');
  assert.equal(calls[0].input.candidates.lead.answer,paidLine);
  assert.equal(resumed.receipt.answer,paidLine);
  assert.equal(resumed.state.turns[0].actionRationale,badDescription);
  assert.equal(resumed.state.turns[0].pairs.find(p => p.role === 'draft').response,raw);
});

test('each cabinet candidate satisfies the observed-integer contract before the exact winner reaches review', async () => {
  const context = {economy:{credits:37},answerContract:{kind:'observed-integer',field:'economy.credits',suffix:' credits.'}};
  const calls = [];
  const {receipt} = await runArenaTurn({...base,context,state:createArenaState(),call:p => {
    calls.push(p);
    if (p.role === 'draft') return p.input.promptId === 'orient' && !p.input.finding ? 'Balance: 37 credits.' : '37 credits.';
    if (p.role === 'ballot') assert.deepEqual(p.input.candidates,{lead:'37 credits.',alternative:'37 credits.'});
    if (p.role === 'pen') assert.equal(p.input.answer,'37 credits.');
    return worker(p);
  }});
  assert.equal(receipt.answer,'37 credits.');
  assert.deepEqual(receipt.answerCheck,{matched:true,field:'economy.credits',suffix:' credits.'});
  assert.equal(calls.filter(p => p.role === 'draft').length,3);
  assert.ok(calls.every(p => !Object.hasOwn(p.input,'expected')));
  const invalid = await runArenaTurn({...base,context,state:createArenaState(),call:p =>
    p.role === 'draft' ? '37 credits plus advice.' : worker(p)});
  assert.equal(invalid.receipt.status,'failed');
  assert.deepEqual(invalid.receipt.answerCheck,{matched:false,field:'economy.credits',suffix:' credits.'});
  assert.ok(invalid.state.turns[0].pairs.every(p => !['ballot','pen'].includes(p.role)));
});
