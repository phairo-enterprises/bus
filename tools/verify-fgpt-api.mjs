import assert from 'node:assert/strict';
import {mkdir, mkdtemp, readFile, writeFile, appendFile} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {createServer} from 'node:http';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createArenaApi} from '../local-world/fgpt/server.mjs';
import {createProvider} from '../local-world/fgpt/provider.mjs';
import {createSandboxPopulation} from '../plate/sandbox-population.js';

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

async function compareModes() {
  const expected = '37 credits.';
  const prompt = 'How many credits are in my wallet? Use exactly this format: <number> credits.';
  const context = {scene:{map:'Backup Strats', renderer:'synthetic fixture'},
    economy:{scope:'device', credits:37, locked:0}, waitForMe:{scope:'device', room:true, canSpeak:false}};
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
    const turn = await runTurn({id:'matched-' + mode, mode, prompt, context});
    const elapsedMs = Math.round(performance.now() - started);
    baseGenesis ??= turn.genesis;
    assert.equal(turn.genesis, baseGenesis);
    assert.equal(turn.genesisFrom, null);
    const calls = report.calls.slice(firstCall);
    const measured = calls.map(c => c.usage?.total_tokens).filter(Number.isSafeInteger);
    const receipt = turn.receipt;
    report.matched.push({mode, id:turn.id, status:receipt.status, expected, answer:receipt.answer,
      exactMatch:receipt.status === 'accepted' && receipt.answer === expected,
      calls:calls.length, measuredTokens:measured.length ? measured.reduce((a,b) => a+b, 0) : null,
      callsWithTokenUsage:measured.length, providerMs:receipt.latencyMs, elapsedMs});
  }
  assert.equal(report.matched.length, 3);
}

async function investigate() {
  cookie = undefined;
  assert.equal((await request('state')).configured, true);
  assert.ok(cookie);
  const values = new Map([['max.sandbox.v1.seed', '318']]);
  const localStorage = {getItem:key => values.get(key) ?? null, setItem:(key, value) => values.set(key, value)};
  const population = createSandboxPopulation({localStorage});
  const bot = 23;
  const {clue, trace, fee} = population.briefing(bot);
  const context = () => ({
    scene:{map:'Backup Strats', renderer:'synthetic fixture'},
    waitForMe:{scope:'device', room:true, canSpeak:false},
    economy:{scope:'device', credits:population.economy().credits, locked:population.economy().locked}
  });
  const direct = await runTurn({id:'hosted-direct', mode:'direct', context:{...context(), investigation:{bot,clue,trace,fee}},
    prompt:'Suggest one guess for the offered bot from the public clue. Use zero-based bot and human numbers. Describe it as a proposed guess.'});
  const offer = direct.receipt.proposal;
  if (direct.receipt.status === 'accepted' && offer) {
    const quote = {id:direct.id, fee};
    const result = await population.transact(offer.bot, offer.human, false, quote);
    assert.equal(typeof result, 'object', String(result));
    const observation = {id:'referee-' + result.n, kind:'observed', source:'bot-bot-mafia',
      action:'identify-owner', bot:offer.bot, human:offer.human, sequence:result.n,
      result:result.confirmed ? 'confirmed' : 'unconfirmed', credits:result.credits, locked:result.locked};
    report.observations.referee = observation;
    await request('outcome', {id:direct.id, outcome:observation});
    assert.deepEqual(await population.transact(offer.bot, offer.human, false, quote), result);
    await request('outcome', {id:direct.id, outcome:observation});
    const retained = await request('receipt?id=' + direct.id);
    assert.deepEqual(retained.turn.outcomes, [observation]);
    Object.assign(direct, retained.turn);
  } else {
    report.observations.referee = {action:direct.receipt.status === 'accepted' ? 'hold' : 'no accepted proposal',
      status:direct.receipt.status, reason:direct.receipt.reason ?? null, settlements:population.economy().receipts.length};
    assert.equal(report.observations.referee.settlements, 0);
  }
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
  for (const check of [investigate, factualSequence, compareModes, verifySpeech, verifyHandoff, verifyGovernment, verifyReplay]) {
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
  for (const [name, observation] of Object.entries(report.observations)) {
    summary.push('', name + ' — ' + cell(JSON.stringify(observation)));
  }
  if (report.matched.length) {
    summary.push('', '### Matched wallet question', '',
      'One fresh profile per method. Exact answer requested: \`37 credits.\`', '',
      '| Mode | Status | Exact match | Calls | Reported tokens (calls covered) | Provider ms | End-to-end ms |',
      '| --- | --- | --- | ---: | ---: | ---: | ---: |');
    for (const row of report.matched) summary.push('| ' + [row.mode,row.status,row.exactMatch,row.calls,
      (row.measuredTokens ?? 'unknown') + ' (' + row.callsWithTokenUsage + ')',row.providerMs,row.elapsedMs].map(cell).join(' | ') + ' |');
  }
  for (const error of report.errors) summary.push('', 'Stopped at ' + cell(error));
  summary.push('', 'The artifact contains the synthetic prompts, model answers, ballots, handoff and usage receipts.');
  await appendFile(process.env.GITHUB_STEP_SUMMARY, summary.join('\n') + '\n');
}
