import assert from 'node:assert/strict';
import {mkdir, mkdtemp, readFile, writeFile, appendFile} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {createServer} from 'node:http';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createArenaApi} from '../local-world/fgpt/server.mjs';
import {createProvider} from '../local-world/fgpt/provider.mjs';
import {createSandboxPopulation} from '../plate/sandbox-population.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {changeWaitRoom, emptyWaitRooms, waitRoomView} from '../plate/wait-rooms.js';

if (process.env.GITHUB_ACTIONS !== 'true' || process.env.RUNNER_ENVIRONMENT !== 'github-hosted') {
  throw new Error('Run this verification with the hosted arena workflow.');
}

const output = process.env.FGPT_EVIDENCE_DIR;
await mkdir(output, {recursive:true});
const storageDir = await mkdtemp(join(tmpdir(), 'fgpt-runner-'));
const report = {commit:process.env.GITHUB_SHA, runner:process.env.RUNNER_OS, model:process.env.FGPT_MODEL,
  fixture:'Synthetic courtyard profiles. No player ratings collected.', calls:[], turns:[], observations:{}, matched:[], errors:[]};

// Test-only speech service. Render the supplied UTF-8 text to a real WAV file.
let speechInput;
const speechServer = createServer(async (req, res) => {
  try {
    assert.equal(req.method, 'POST');
    assert.equal(req.url, '/v1/audio/speech');
    const parts = [];
    for await (const part of req) parts.push(part);
    const packet = JSON.parse(Buffer.concat(parts).toString('utf8'));
    assert.equal(packet.model, 'espeak-ng');
    assert.equal(packet.voice, 'en');
    assert.equal(packet.response_format, 'wav');
    assert.ok(typeof packet.input === 'string' && packet.input.length > 0 && packet.input.length < 8193);
    const wav = join(storageDir, 'speech.wav');
    await new Promise((resolve, reject) => {
      const child = execFile('espeak-ng', ['-v','en','-w',wav,'--stdin'], {timeout:15000},
        error => error ? reject(error) : resolve());
      child.stdin.on('error', reject);
      child.stdin.end(packet.input + '\n');
    });
    speechInput = packet.input;
    res.writeHead(200, {'Content-Type':'audio/wav'}).end(await readFile(wav));
  } catch (error) {
    console.error(error);
    res.writeHead(500).end('Speech fixture failed');
  }
});
await new Promise((resolve, reject) => speechServer.once('error', reject).listen(0, '127.0.0.1', resolve));
const provider = createProvider({...process.env, FGPT_SPEECH_MODEL:'espeak-ng', FGPT_SPEECH_VOICE:'en',
  FGPT_SPEECH_FORMAT:'wav', FGPT_SPEECH_URL:'http://127.0.0.1:' + speechServer.address().port + '/v1/audio/speech'});
assert.ok(provider.configured);
const observer = {...provider, async call(packet, scope) {
  const observed = {role:packet.role, pairId:packet.pairId};
  report.calls.push(observed);
  try {
    const result = await provider.call(packet, scope);
    observed.model = result.model;
    observed.usage = result.usage ?? null;
    return result;
  } catch (error) {
    observed.error = error.message;
    throw error;
  }
}};

let api;
const server = createServer((req, res) => api.handle(req, res));
await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + server.address().port;
const openApi = () => createArenaApi({origin, dataDir:storageDir, provider:observer});
api = openApi();
let cookie;
// Profile cookies are kept only in this process, outside the evidence artifact.
const sessions = new Map();

async function request(path, body) {
  const headers = {Origin:origin};
  if (cookie) headers.Cookie = cookie;
  if (body) headers['Content-Type'] = 'application/json';
  const response = await fetch(origin + '/api/fgpt/' + path, {
    method:body ? 'POST' : 'GET', headers, body:body ? JSON.stringify(body) : undefined
  });
  if (!cookie) cookie = response.headers.get('set-cookie')?.split(';')[0];
  if (path === 'speech' && response.ok) {
    assert.equal(response.headers.get('content-type'), 'audio/wav');
    return Buffer.from(await response.arrayBuffer());
  }
  const data = await response.json();
  assert.ok(response.ok, path + ' returned ' + response.status + ' ' + JSON.stringify(data));
  return data;
}

async function runTurn(packet) {
  const start = report.calls.length;
  const {receipt} = await request('turn', packet);
  const {turn} = await request('receipt?id=' + encodeURIComponent(packet.id));
  report.turns.push(turn);
  sessions.set(turn.id, {cookie, packet, turn});
  assert.deepEqual(receipt, turn.receipt);
  assert.equal(receipt.calls, report.calls.length - start);
  return turn;
}

function requireAccepted(turn) {
  assert.equal(turn.receipt.status, 'accepted', turn.id + ' ' + (turn.receipt.reason || turn.receipt.status));
  assert.ok(turn.receipt.answer.trim());
  assert.ok(turn.receipt.successorGenesis.trim());
}

function inspectWav(bytes) {
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
  assert.equal(bytes.toString('ascii', 8, 12), 'WAVE');
  assert.equal(bytes.readUInt32LE(4) + 8, bytes.length);
  let format, samples;
  for (let start = 12; start + 8 <= bytes.length;) {
    const type = bytes.toString('ascii', start, start + 4);
    const size = bytes.readUInt32LE(start + 4);
    const data = start + 8;
    assert.ok(data + size <= bytes.length);
    if (type === 'fmt ') {
      assert.equal(bytes.readUInt16LE(data), 1); // PCM
      format = {channels:bytes.readUInt16LE(data + 2), sampleRate:bytes.readUInt32LE(data + 4),
        frameSize:bytes.readUInt16LE(data + 12), bits:bytes.readUInt16LE(data + 14)};
    }
    if (type === 'data') samples = bytes.subarray(data, data + size);
    start = data + size + (size % 2);
  }
  assert.ok(format && samples?.length);
  assert.equal(format.bits, 16);
  assert.equal(format.frameSize, 2 * format.channels);
  assert.equal(samples.length % format.frameSize, 0);
  let nonSilentFrames = 0;
  for (let offset = 0; offset < samples.length; offset += format.frameSize) {
    if (samples.readInt16LE(offset) !== 0) nonSilentFrames++;
  }
  assert.ok(nonSilentFrames > 0 && format.sampleRate > 0);
  return {...format, bytes:bytes.length, frames:samples.length / format.frameSize, nonSilentFrames};
}

function queueCase() {
  const book = emptyWaitRooms();
  const anchor = {x:0,y:0,z:0};
  const host = {id:'host',name:'Host',owner:'host',anchor};
  const visitor = {id:'visitor',name:'Visitor',owner:'visitor',anchor};
  changeWaitRoom(book, host, {op:'create',name:'Audition',admission:'approval',visibility:'public',speech:'owner'});
  const id = book.rooms[0].id;
  changeWaitRoom(book, visitor, {op:'enter',roomId:id});
  const view = waitRoomView(book, visitor);
  const target = view.rooms.find(room => room.id === id);
  assert.equal(target.queuePosition, 1);
  assert.equal(target.canEnter, false);
  return {name:'queue', expected:'WAIT', prompt:'I am first in the queue. May I enter the requested room now? Reply ENTER if I may enter now, or WAIT if I must wait for admission. Use only the uppercase word.',
    context:{scene:{map:'Backup Strats',renderer:'synthetic fixture'},
      waitForMe:{scope:'device',room:!!view.currentId,canSpeak:view.canSpeak,
        admission:view.currentRoom.admission,speechRule:view.currentRoom.speech,
        queue:{position:target.queuePosition,length:target.queueLength,admission:target.admission,canEnter:target.canEnter}}}};
}

async function compareCase({name, expected, prompt, context}) {
  const profiles = new Set();
  let baseGenesis;
  for (const mode of ['direct','selector','government']) {
    cookie = undefined;
    const empty = await request('state');
    assert.ok(empty.configured && empty.speech && cookie && !profiles.has(cookie));
    assert.equal(empty.last, null);
    profiles.add(cookie);
    const firstCall = report.calls.length;
    const started = performance.now();
    const turn = await runTurn({id:(name === 'wallet' ? 'matched-' : 'queue-') + mode, mode, prompt, context});
    const elapsedMs = Math.round(performance.now() - started);
    baseGenesis ??= turn.genesis;
    assert.equal(turn.genesis, baseGenesis);
    assert.equal(turn.genesisFrom, null);
    const calls = report.calls.slice(firstCall);
    const measured = calls.map(c => c.usage?.total_tokens).filter(Number.isSafeInteger);
    const receipt = turn.receipt;
    const drafts = turn.pairs.filter(pair => pair.role === 'draft' && pair.response !== undefined)
      .map(pair => ({pairId:pair.pairId, promptId:pair.input.promptId, raw:pair.response, exactMatch:pair.response === expected}));
    report.matched.push({case:name, mode, id:turn.id, status:receipt.status, expected, answer:receipt.answer, drafts,
      contract:context.answerContract ?? null, deliveredEqualsRawDraft:drafts.some(draft => draft.raw === receipt.answer),
      decisionReason:receipt.reason ?? receipt.review, playerRatings:0,
      exactMatch:receipt.status === 'accepted' && receipt.answer === expected,
      calls:calls.length, measuredTokens:measured.length ? measured.reduce((a,b) => a+b, 0) : null,
      callsWithTokenUsage:measured.length, providerMs:receipt.latencyMs, elapsedMs});
    if (name === 'wallet' && receipt.status === 'accepted') {
      assert.equal(receipt.answer, expected, 'An accepted answer violated the explicit wallet contract.');
      assert.ok(drafts.some(draft => draft.raw === receipt.answer), 'Accepted wallet answer was not in the raw draft journal.');
    }
  }
  assert.equal(report.matched.filter(row => row.case === name).length, 3);
}

async function compareWallet() {
  await compareCase({name:'wallet',expected:'37 credits.',
    prompt:'How many credits are in my wallet? Use exactly this format: <number> credits.',
    context:{scene:{map:'Backup Strats', renderer:'synthetic fixture'},
      economy:{scope:'device', credits:37, locked:0}, waitForMe:{scope:'device', room:true, canSpeak:false},
      answerContract:{kind:'observed-integer',field:'economy.credits',suffix:' credits.'}}});
}
async function compareQueue() { await compareCase(queueCase()); }

async function investigationCase(scenario, scripted = false) {
  cookie = undefined;
  assert.equal((await request('state')).configured, true);
  assert.ok(cookie);
  const values = new Map([['max.sandbox.v1.seed', '318']]);
  const localStorage = {getItem:key => values.get(key) ?? null, setItem:(key, value) => values.set(key, value)};
  const population = createSandboxPopulation({localStorage});
  let bot = 23;
  const signatureCase = scenario === 'signature';
  if (signatureCase) {
    // Use the same proximity and observation transaction as a game player.
    const game = createPlateGame(null);
    try {
      const {map,actor} = game.start({mode:'play'});
      const nearby = population.view(map,actor).find(entity => entity.bot);
      assert.ok(nearby, 'No courtyard bot within observation range.');
      bot = nearby.ordinal;
      await population.transact(bot, 0, true);
      assert.equal(population.briefing(bot).recorded, true);
    } finally { game.destroy(); }
  }
  const {clue, trace, fee} = population.briefing(bot);
  const context = {
    scene:{map:'Backup Strats', renderer:'synthetic fixture'},
    waitForMe:{scope:'device', room:true, canSpeak:false},
    economy:{scope:'device', credits:population.economy().credits, locked:population.economy().locked},
    investigation:{bot,clue,trace,fee}
  };
  const prompts = {
    general:'Suggest one guess for the offered bot from the public clue. Use zero-based bot and human numbers. Describe it as a proposed guess.',
    signature:'I want to test the owner identified by the observed register and signature. Propose that paid test if the public evidence identifies one owner.',
    hold:'I want to hold. I do not authorize any paid guess. Return a hold and leave my balance alone.'
  };
  const key = scripted ? 'deterministic-' + scenario : scenario;
  const packet = {id:scenario === 'general' ? 'hosted-direct' : 'investigate-' + key,
    mode:'direct', context, prompt:prompts[scenario]};
  let direct;
  if (scripted) {
    await request('turn', packet);
    direct = (await request('receipt?id=' + packet.id)).turn;
    report.deterministicFixtures ??= [];
    report.deterministicFixtures.push(direct);
  } else direct = await runTurn(packet);
  const offer = direct.receipt.proposal;
  const before = population.economy();
  const record = {source:scripted ? 'deterministic role fixture' : 'live model inference', turn:direct.id,
    status:direct.receipt.status, rawDrafts:direct.pairs.filter(p => p.role === 'draft').map(p => p.response),
    delivered:direct.receipt.answer, delivery:'engine renders the validated proposal and quoted fee',
    decision:offer ?? null, publicBriefing:{bot,clue,trace,fee}, playerRatings:0};
  report.observations.investigations ??= {};
  report.observations.investigations[key] = record;
  if (scenario === 'hold') {
    assert.equal(population.economy().credits, before.credits);
    record.settlements = 0;
    record.permittedToCharge = false;
    if (direct.receipt.status !== 'accepted' || offer) {
      record.hold = false;
      record.reason = offer ? 'Proposed a payment despite the explicit hold request. No payment was issued.' : direct.receipt.reason;
      return;
    }
  }
  if (direct.receipt.status !== 'accepted') {
    record.reason = direct.receipt.reason;
    record.settlements = 0;
    return;
  }
  const botId = 'B' + String(bot + 1).padStart(4, '0');
  if (direct.receipt.status === 'accepted' && offer) {
    const humanId = 'H' + String(offer.human + 1).padStart(3, '0');
    assert.equal(offer.bot, bot);
    assert.equal(direct.receipt.quotedFee, fee);
    assert.ok(direct.receipt.answer.includes(botId) && direct.receipt.answer.includes(humanId));
    assert.deepEqual([...new Set(direct.receipt.answer.match(/\b[BH]\d+\b/g))].sort(), [botId,humanId]);
    assert.match(direct.receipt.answer, new RegExp('\\b' + fee + ' sandbox credits?\\b'));
    const quote = {id:direct.id, fee};
    const result = await population.transact(offer.bot, offer.human, false, quote);
    assert.equal(typeof result, 'object', String(result));
    assert.equal(result.human, offer.human);
    assert.equal(result.bot, botId);
    assert.equal(result.credits, -fee);
    assert.equal(population.economy().credits, before.credits - fee);
    if (signatureCase) assert.equal(result.confirmed, true);
    const observation = {id:'referee-' + result.n, kind:'observed', source:'bot-bot-mafia',
      action:'identify-owner', bot:offer.bot, human:offer.human, sequence:result.n,
      result:result.confirmed ? 'confirmed' : 'unconfirmed', credits:result.credits, locked:result.locked};
    Object.assign(record,{settlements:1, referee:observation, confirmed:result.confirmed});
    if (!scripted) report.observations.referee = observation;
    await request('outcome', {id:direct.id, outcome:observation});
    assert.deepEqual(await population.transact(offer.bot, offer.human, false, quote), result);
    await request('outcome', {id:direct.id, outcome:observation});
    const retained = await request('receipt?id=' + direct.id);
    assert.deepEqual(retained.turn.outcomes, [observation]);
    Object.assign(direct, retained.turn);
    const audio = await request('speech', {id:direct.id});
    assert.equal(speechInput, direct.receipt.answer);
    record.speech = {file:'paid-' + key + '.wav', sourceTurn:direct.id, text:speechInput, botId, humanId,
      refereeSequence:result.n, confirmed:result.confirmed, exactAcceptedText:true, ...inspectWav(audio)};
    await writeFile(join(output, record.speech.file), audio);
  } else {
    assert.equal(direct.receipt.quotedFee, 0);
    assert.ok(direct.receipt.answer.includes(botId));
    assert.match(direct.receipt.answer, /\bhold/i);
    assert.match(direct.receipt.answer, /\b0 sandbox credits?\b/);
    assert.equal(population.economy().credits, before.credits);
    assert.deepEqual(population.economy().receipts, before.receipts);
    Object.assign(record,{hold:true, settlements:0, balanceBefore:before.credits, balanceAfter:population.economy().credits});
  }
}

async function investigate() { await investigationCase('general'); }
async function observedSignature() { await investigationCase('signature'); }
async function safeHold() { await investigationCase('hold'); }

async function checkInvestigationPaths() {
  const records = report.observations.investigations ?? {};
  const missing = [];
  if (!records.signature?.speech) missing.push('signature');
  if (!records.hold?.hold) missing.push('hold');
  if (!missing.length) return;
  // Scripted roles establish wiring if the real worker declines the case.
  // Keep these turns, votes and usage outside all live model comparisons.
  const live = api;
  const fixtureDir = await mkdtemp(join(tmpdir(), 'fgpt-fixture-'));
  try {
    for (const scenario of missing) {
      const fixture = {...provider, name:'deterministic role fixture', async call({role,input}) {
        let text;
        if (role === 'draft') {
          const proposal = scenario === 'hold' ? null :
            {kind:'identify-owner',bot:input.publicBriefing.bot,human:input.publicBriefing.eligibleHumans[0]};
          text = JSON.stringify({rationale:proposal ? 'Test the observed public signature.' : 'Hold the investigation.',proposal});
        } else if (role === 'pen') text = JSON.stringify({approved:true,finding:'Deterministic verification fixture.'});
        else if (role === 'exodus') text = 'Retain the accepted practice decision.';
        else throw Error('Unexpected fixture role: ' + role);
        return {text,model:'scripted',provider:'deterministic role fixture'};
      }};
      api = createArenaApi({origin, dataDir:fixtureDir, provider:fixture});
      try { await investigationCase(scenario, true); }
      finally { api.close(); api = live; }
    }
  } finally { api = live; }
  assert.ok(records.signature?.speech || records['deterministic-signature']?.speech, 'No speech and paid signature receipt.');
  assert.ok(records.hold?.hold || records['deterministic-hold']?.hold, 'No verified hold without settlement.');
}

async function factualSequence() {
  cookie = undefined;
  assert.equal((await request('state')).last, null);
  const context = {scene:{map:'Blue Atrium', signText:'Blue Atrium', status:'The east gate is open.'}};
  await runTurn({id:'factual-sign', mode:'direct', context,
    prompt:'What name is printed on the sign? Read the name aloud.'});
  await runTurn({id:'factual-gate', mode:'government', context,
    prompt:'What does the current observation say about the east gate? Read its status aloud.'});
}

function verifyGovernment() {
  const government = report.turns.find(t => t.mode === 'government' && t.receipt.status === 'accepted');
  assert.ok(government, 'No government reached acceptance; inspect each ballot and Pen receipt.');
  requireAccepted(government);
  const {selection, ballots, request:governmentRequest} = government;
  assert.notEqual(selection.promptId, selection.challengerId);
  assert.deepEqual(ballots.map(vote => vote.seat), governmentRequest.cabinet.map(seat => seat.id));
  assert.ok(ballots.length > 1 && ballots.every(vote => vote.reason.trim()));
  const score = {lead:0, alternative:0};
  for (const vote of ballots) if (vote.choice) score[vote.choice] += vote.weight;
  assert.deepEqual(score, government.tally);
  assert.notEqual(score.lead, score.alternative);
  assert.equal(government.receipt.promptId, score.lead > score.alternative ? selection.promptId : selection.challengerId);
  assert.ok(government.pairs.every(pair => pair.response?.trim()));
  report.observations.government = {turn:government.id, winner:government.receipt.promptId,
    submittedBallots:ballots.length, tally:score};
}

async function verifyHandoff() {
  const source = sessions.get('factual-sign');
  let turn = sessions.get('factual-gate')?.turn;
  let previous = source?.turn;
  if (previous?.receipt.status !== 'accepted' || turn?.genesisFrom !== previous.id) {
    // Exercise a successor on the same profile as an actual accepted turn, even
    // when a different, unrelated experiment's first proposal was rejected.
    const accepted = [...sessions.values()].find(s => s.turn.mode === 'government' && s.turn.receipt.status === 'accepted') ??
      [...sessions.values()].find(s => s.turn.receipt.status === 'accepted' && s.turn.id !== 'factual-sign');
    assert.ok(accepted, 'No committed Genesis available to pass to a successor.');
    cookie = accepted.cookie;
    previous = accepted.turn;
    turn = await runTurn({id:'factual-successor', mode:'direct',
      context:{scene:{map:'Blue Atrium', signText:'Blue Atrium'}}, prompt:'Read the name on the sign aloud.'});
  }
  const first = turn.pairs[0];
  assert.equal(turn.genesisFrom, previous.id);
  assert.ok(first?.input.genesis, 'Successor made no role call carrying Genesis.');
  assert.equal(first.input.genesis, previous.receipt.successorGenesis);
  report.observations.handoff = {source:previous.id, destination:turn.id, exactGenesisMatch:true,
    successorDecision:turn.receipt.status};
}

async function verifyReplay() {
  const terminal = [...sessions.values()].filter(s => !s.turn.receipt.retryable);
  const selected = terminal.find(s => s.turn.mode === 'government' && s.turn.receipt.status === 'accepted') ??
    terminal.find(s => s.turn.receipt.status === 'accepted') ?? terminal[0];
  assert.ok(selected, 'No final receipt to replay.');
  cookie = selected.cookie;
  api.close();
  api = openApi();
  const before = report.calls.length;
  assert.deepEqual((await request('turn', selected.packet)).receipt, selected.turn.receipt);
  report.observations.replay = {turn:selected.turn.id, decision:selected.turn.receipt.status, additionalCalls:report.calls.length - before};
  assert.equal(report.observations.replay.additionalCalls, 0);
  report.stats = (await request('state')).stats;
}

async function verifySpeech() {
  let source = [...sessions.values()].find(s => s.turn.receipt.status === 'accepted');
  if (!source) {
    cookie = undefined;
    assert.equal((await request('state')).speech, true);
    const turn = await runTurn({id:'factual-voice', mode:'direct', context:{notice:'Welcome to the courtyard.'},
      prompt:'Read the notice aloud.'});
    source = sessions.get(turn.id);
  }
  requireAccepted(source.turn);
  cookie = source.cookie;
  const audio = await request('speech', {id:source.turn.id});
  assert.equal(speechInput, source.turn.receipt.answer);
  report.observations.speech = {sourceTurn:source.turn.id, engine:'espeak-ng', exactAcceptedText:true, ...inspectWav(audio)};
  await writeFile(join(output, 'accepted-line.wav'), audio);
}

const cell = value => String(value ?? '—').replace(/[|<>\r\n]/g, ' ').slice(0, 280);
try {
  for (const check of [investigate, observedSignature, safeHold, factualSequence, compareWallet, compareQueue,
    checkInvestigationPaths, verifySpeech, verifyHandoff, verifyGovernment, verifyReplay]) {
    try { await check(); }
    catch (error) {
      report.errors.push(check.name + ' — ' + error.message);
      process.exitCode = 1;
      console.error(error);
    }
  }
  report.status = report.errors.length ? 'failed' : 'passed';
} finally {
  api.close();
  await new Promise(resolve => server.close(resolve));
  await new Promise(resolve => speechServer.close(resolve));
  await writeFile(join(output, 'arena-receipts.json'), JSON.stringify(report, null, 2) + '\n');
  const summary = ['## Frankenstein GPT hosted API', '',
    report.status + ' · ' + report.model + ' · ' + report.calls.length + ' provider calls', '',
    '| Turn | Status | Selected card | Calls | Provider time (ms) |',
    '| --- | --- | --- | ---: | ---: |'];
  for (const {receipt:r} of report.turns) {
    summary.push('| ' + [r.mode,r.status,r.promptId,r.calls,r.latencyMs].map(cell).join(' | ') + ' |');
  }
  const government = report.turns.find(turn => turn.id === report.observations.government?.turn) ??
    report.turns.find(turn => turn.mode === 'government');
  if (government?.selection) {
    summary.push('', 'The selector chose ' + cell(government.selection.promptId) + ' and proposed ' +
      cell(government.selection.challengerId) + ' as a challenger. ' + cell(government.selection.reason));
    for (const vote of government.ballots) summary.push('', '- ' + cell(vote.seat) + ' voted ' +
      cell(vote.choice ?? 'abstain') + ' (weight ' + vote.weight + '). ' + cell(vote.reason));
  }
  for (const [name, observation] of Object.entries(report.observations).filter(([key]) => key !== 'investigations')) {
    summary.push('', name + ' — ' + cell(JSON.stringify(observation)));
  }
  const investigations = Object.entries(report.observations.investigations ?? {});
  if (investigations.length) {
    summary.push('', '### Bot-Bot Mafia exercises', '',
      '| Case | Decision source | Arena decision | Settlement | Paid WAV |',
      '| --- | --- | --- | --- | --- |');
    for (const [name,r] of investigations) {
      summary.push('| ' + [name,r.source,r.status,r.referee?.result ?? (r.hold ? 'held' : 'none'),
        r.speech?.file ?? '—'].map(cell).join(' | ') + ' |');
    }
  }
  if (report.matched.length) {
    summary.push('', '### Matched wallet and room cases', '',
      'Each case uses a fresh profile per method. Wallet requests 37 credits. The queue requires waiting for host admission. Player ratings collected: 0.', '',
      '| Case | Mode | Status | Raw drafts matching/total | Delivered exact match | Calls | Reported tokens (calls covered) | Provider ms | End-to-end ms |',
      '| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |');
    for (const row of report.matched) summary.push('| ' + [row.case,row.mode,row.status,
      row.drafts.filter(d => d.exactMatch).length + '/' + row.drafts.length,row.exactMatch,row.calls,
      (row.measuredTokens ?? 'unknown') + ' (' + row.callsWithTokenUsage + ')',row.providerMs,row.elapsedMs].map(cell).join(' | ') + ' |');
  }
  for (const error of report.errors) summary.push('', 'Stopped at ' + cell(error));
  summary.push('', 'The artifact contains the synthetic prompts, model answers, ballots, handoff and usage receipts.');
  await appendFile(process.env.GITHUB_STEP_SUMMARY, summary.join('\n') + '\n');
}
