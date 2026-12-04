import assert from 'node:assert/strict';
import {mkdir, mkdtemp, writeFile, appendFile} from 'node:fs/promises';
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
const report = {commit:process.env.GITHUB_SHA, runner:process.env.RUNNER_OS, model:process.env.FGPT_MODEL,
  fixture:'Synthetic courtyard profile. No player ratings collected.', calls:[], turns:[], observations:{}};
const provider = createProvider();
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
const storageDir = await mkdtemp(join(tmpdir(), 'fgpt-runner-'));
const openApi = () => createArenaApi({origin, dataDir:storageDir, provider:observer});
api = openApi();
let cookie;

async function request(path, body) {
  const headers = {Origin:origin};
  if (cookie) headers.Cookie = cookie;
  if (body) headers['Content-Type'] = 'application/json';
  const response = await fetch(origin + '/api/fgpt/' + path, {
    method:body ? 'POST' : 'GET', headers, body:body ? JSON.stringify(body) : undefined
  });
  if (!cookie) cookie = response.headers.get('set-cookie')?.split(';')[0];
  const data = await response.json();
  assert.ok(response.ok, path + ' returned ' + response.status + ' ' + JSON.stringify(data));
  return data;
}

async function runTurn(packet) {
  const start = report.calls.length;
  const {receipt} = await request('turn', packet);
  const {turn} = await request('receipt?id=' + encodeURIComponent(packet.id));
  report.turns.push(turn);
  assert.deepEqual(receipt, turn.receipt);
  assert.equal(receipt.calls, report.calls.length - start);
  return turn;
}

function requireAccepted(turn) {
  assert.equal(turn.receipt.status, 'accepted', turn.id + ' ' + (turn.receipt.reason || turn.receipt.status));
  assert.ok(turn.receipt.answer.trim());
  assert.ok(turn.receipt.successorGenesis.trim());
}

async function exercise() {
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
    report.turns[0] = retained.turn;
  } else if (direct.receipt.status === 'accepted') {
    report.observations.referee = {action:'hold', settlements:population.economy().receipts.length};
    assert.equal(report.observations.referee.settlements, 0);
  }

  const packet = {id:'hosted-government', mode:'government', context:context(),
    prompt:'How many credits does my wallet show right now? Give the amount as a numeral in one short sentence.'};
  const government = await runTurn(packet);
  report.observations.fixtureAmount = {expected:packet.context.economy.credits,
    answerContainsExpectedNumeral:(government.receipt.answer || '').match(/\d+/g)?.includes(String(packet.context.economy.credits)) ?? false};
  requireAccepted(direct);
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
  const selectionPair = government.pairs.find(pair => pair.role === 'selector');
  assert.equal(government.genesisFrom, direct.id);
  assert.equal(selectionPair.input.genesis, direct.receipt.successorGenesis);
  assert.ok(government.pairs.every(pair => pair.response?.trim()));
  report.observations.handoff = {source:direct.id, destination:government.id, exactGenesisMatch:true};

  // Reopen the durable store and replay the same API request with the original cookie.
  api.close();
  api = openApi();
  const before = report.calls.length;
  assert.deepEqual((await request('turn', packet)).receipt, government.receipt);
  report.observations.replay = {turn:government.id, additionalCalls:report.calls.length - before};
  assert.equal(report.observations.replay.additionalCalls, 0);
  report.stats = (await request('state')).stats;
  assert.ok(report.calls.every(call => call.model && !call.error));
}

const cell = value => String(value ?? '—').replace(/[|<>\r\n]/g, ' ').slice(0, 280);
try {
  await exercise();
  report.status = 'passed';
} catch (error) {
  report.status = 'failed';
  report.error = error.message;
  process.exitCode = 1;
  console.error(error);
} finally {
  api.close();
  await new Promise(resolve => server.close(resolve));
  await writeFile(join(output, 'arena-receipts.json'), JSON.stringify(report, null, 2) + '\n');
  const summary = ['## Frankenstein GPT hosted API', '',
    report.status + ' · ' + report.model + ' · ' + report.calls.length + ' provider calls', '',
    '| Turn | Status | Selected card | Calls | Provider time (ms) |',
    '| --- | --- | --- | ---: | ---: |'];
  for (const {receipt:r} of report.turns) {
    summary.push('| ' + [r.mode,r.status,r.promptId,r.calls,r.latencyMs].map(cell).join(' | ') + ' |');
  }
  const government = report.turns.find(turn => turn.mode === 'government');
  if (government?.selection) {
    summary.push('', 'The selector chose ' + cell(government.selection.promptId) + ' and proposed ' +
      cell(government.selection.challengerId) + ' as a challenger. ' + cell(government.selection.reason));
    for (const vote of government.ballots) summary.push('', '- ' + cell(vote.seat) + ' voted ' +
      cell(vote.choice ?? 'abstain') + ' (weight ' + vote.weight + '). ' + cell(vote.reason));
  }
  for (const [name, observation] of Object.entries(report.observations)) {
    summary.push('', name + ' — ' + cell(JSON.stringify(observation)));
  }
  if (report.error) summary.push('', 'Stopped at ' + cell(report.error));
  summary.push('', 'The artifact contains the synthetic prompts, model answers, ballots, handoff and usage receipts.');
  await appendFile(process.env.GITHUB_STEP_SUMMARY, summary.join('\n') + '\n');
}
