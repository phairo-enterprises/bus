import {randomBytes, createHash} from 'node:crypto';
import {mkdirSync, readFileSync, statSync} from 'node:fs';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {createArenaState, governmentSeats, runArenaTurn, arenaStats, recordArenaOutcome} from './arena.mjs';
import {createProvider} from './provider.mjs';
import {prepareAnswerContract} from './answer-contract.mjs';

const cookie = 'max-fgpt-profile';
const failure = (status, message) => Object.assign(new Error(message), {status});
const validId = id => typeof id === 'string' && /^[a-zA-Z0-9_.-]{1,100}$/.test(id);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);

async function readBody(req) {
  if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json') throw failure(415,'Send JSON.');
  const parts = [];
  let size = 0;
  for await (const part of req) {
    size += part.length;
    if (size > 24576) throw failure(413,'Arena request is too large.');
    parts.push(part);
  }
  let body;
  try { body = JSON.parse(Buffer.concat(parts).toString('utf8')); } catch {}
  if (!object(body) || !validId(body.id)) throw failure(400,'A valid arena request ID is required.');
  return body;
}

function original(turn) {
  if (!turn) return null;
  const {prompt, mode, context} = turn.request;
  return {id:turn.id, prompt, mode, context};
}

function checkOutcome(turn, evidence) {
  if (turn?.receipt?.status !== 'accepted' || !object(evidence) || !validId(evidence.id)) {
    throw failure(400,'An observation requires an accepted proposal and an evidence ID.');
  }
  if (evidence.source === 'player' && ['useful','unhelpful'].includes(evidence.kind)) {
    if (evidence.id !== 'rating-' + turn.id) throw failure(400,'Use one rating per turn.');
    return;
  }
  const p = turn.receipt.proposal;
  if (!p || evidence.source !== 'bot-bot-mafia' || evidence.kind !== 'observed' ||
      evidence.action !== 'identify-owner' || evidence.bot !== p.bot || evidence.human !== p.human ||
      !['confirmed','unconfirmed'].includes(evidence.result) || !Number.isSafeInteger(evidence.sequence) ||
      evidence.sequence < 1 || evidence.id !== 'referee-' + evidence.sequence ||
      !Number.isSafeInteger(evidence.credits) || !Number.isSafeInteger(evidence.locked)) {
    throw failure(400,'The referee observation must identify the accepted assignment proposal and its receipt.');
  }
  if (turn.outcomes.some(item => item.source === 'bot-bot-mafia' && item.id !== evidence.id)) {
    throw failure(409,'The arena already holds a referee observation for this proposal.');
  }
  if (turn.receipt.quotedFee !== undefined && evidence.credits !== -turn.receipt.quotedFee) {
    throw failure(400,'The referee debit must match the fee quoted by this proposal.');
  }
}

function loadCharter(file) {
  if (!file) return {};
  if (statSync(file).size > 32768) throw Error('FGPT charter exceeds 32 KiB.');
  const config = JSON.parse(readFileSync(file,'utf8').replace(/^\uFEFF/,''));
  if (!object(config) || Object.keys(config).some(key => !['egregore','genesis','seats'].includes(key)) ||
      ('egregore' in config && !object(config.egregore))) throw Error('Invalid FGPT charter. Use egregore, genesis and seats.');
  return config;
}

export function createArenaApi({dataDir, origin, provider = createProvider(), charterFile = process.env.FGPT_CHARTER_FILE}) {
  const charter = loadCharter(charterFile);
  const initial = createArenaState(charter);
  const seats = governmentSeats(charter.seats);
  mkdirSync(dataDir, {recursive:true, mode:0o700});
  const db = new DatabaseSync(join(dataDir,'arena.sqlite'));
  db.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS profiles (id TEXT PRIMARY KEY, rev INTEGER NOT NULL, state TEXT NOT NULL)');
  const load = db.prepare('SELECT state FROM profiles WHERE id=?');
  const insert = db.prepare('INSERT INTO profiles VALUES (?,0,?)');
  const update = db.prepare('UPDATE profiles SET rev=?,state=? WHERE id=? AND rev=?');
  const busy = new Set();
  const digest = token => createHash('sha256').update(token).digest('hex');
  function profile(req,res,create) {
    const token = (req.headers.cookie || '').split(/;\s*/).find(c => c.startsWith(cookie + '='))?.slice(cookie.length+1);
    if (token && /^[a-f0-9]{64}$/.test(token)) {
      const id = digest(token);
      const row = load.get(id);
      if (row) return {id,state:JSON.parse(row.state)};
    }
    if (!create) throw failure(401,'Open the arena to start a profile.');
    const fresh = randomBytes(32).toString('hex'), id = digest(fresh);
    insert.run(id,JSON.stringify(initial));
    res.setHeader('Set-Cookie',cookie+'='+fresh+'; HttpOnly; SameSite=Strict; Path=/api/fgpt/; Max-Age=31536000');
    return {id,state:initial};
  }
  function save(id, state, revision) {
    if (update.run(state.revision,JSON.stringify(state),id,revision).changes !== 1) {
      throw failure(409,'Arena profile changed. Reopen it to resume.');
    }
  }
  function json(res, body, status = 200) {
    res.writeHead(status, {'Content-Type':'application/json'}).end(JSON.stringify(body));
  }
  async function handle(req,res) {
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    let lock;
    try {
      const target = new URL(req.url,origin);
      if (req.headers.host !== new URL(origin).host || req.headers['sec-fetch-site'] === 'cross-site' ||
          (req.headers.origin && req.headers.origin !== origin) ||
          (req.method === 'POST' && req.headers.origin !== origin)) throw failure(403,'Open the local game title.');
      const op = target.pathname.slice('/api/fgpt/'.length);
      const opening = req.method === 'GET' && op === 'state';
      const {id,state} = profile(req,res,opening);
      const last = state.turns.at(-1);
      if (opening) return json(res,{configured:provider.configured, provider:provider.name, speech:provider.speech,
        egregore:state.egregore, seats, genesis:state.genesis, genesisFrom:state.genesisFrom,
        stats:arenaStats(state), last:last?.receipt ?? null, lastRequest:original(last),
        pending:last && (!last.receipt || last.receipt.retryable) ? original(last) : null,
        outcome:last?.outcomes.at(-1) ?? null, outcomes:last?.outcomes ?? [],
        history:state.turns.slice(-30).reverse().map(t=>({id:t.id,status:t.receipt?.status ?? 'pending',mode:t.mode,prompt:t.request.prompt}))});
      if (req.method === 'GET' && op === 'receipt') {
        const turn = state.turns.find(item => item.id === target.searchParams.get('id'));
        if (!turn) throw failure(404,'Unknown arena turn.');
        return json(res,{turn, egregore:state.egregore});
      }
      if (req.method !== 'POST' || !['turn','outcome','speech'].includes(op)) throw failure(404,'Unknown arena operation.');
      const body = await readBody(req);
      if (busy.has(id)) throw failure(409,'An arena request is in progress for this profile.');
      busy.add(id);
      lock = id;
      // Reading the body yielded to other requests. Refresh the durable head before writing.
      const head = JSON.parse(load.get(id).state);
      const turn = head.turns.find(item => item.id === body.id);
      if (op === 'outcome') {
        checkOutcome(turn,body.outcome);
        let next;
        try { next = recordArenaOutcome({state:head,id:body.id,outcome:body.outcome}); }
        catch (error) { throw failure(409,error.message); }
        if (next.revision !== head.revision) save(id,next,head.revision);
        return json(res,{outcome:body.outcome,stats:arenaStats(next)});
      }
      if (op === 'speech') {
        if (!provider.speech) throw failure(503,'Configure the optional host speech adapter.');
        if (turn?.receipt?.status !== 'accepted') throw failure(400,'Select an accepted arena answer.');
        let audio;
        try { audio = await provider.speak(turn.receipt.answer); } catch { throw failure(502,'The speech provider could not return audio.'); }
        res.writeHead(200,{'Content-Type':audio.mime,'Content-Length':audio.bytes.length}).end(audio.bytes);
        return;
      }
      if (!provider.configured && (!turn?.receipt || turn.receipt.retryable)) throw failure(503,'Configure an OpenClaw or model API on the World host.');
      if (!['direct','selector','government'].includes(body.mode) || typeof body.prompt !== 'string' ||
          !body.prompt.trim() || body.prompt.length > 2000 || !object(body.context)) throw failure(400,'Invalid arena turn.');
      const investigation = body.context.investigation;
      if (investigation != null && (!object(investigation) || !Number.isInteger(investigation.bot) ||
          investigation.bot < 0 || investigation.bot >= 1000)) throw failure(400,'Invalid investigation bot.');
      if (!turn) {
        if (investigation && (!Number.isInteger(investigation.fee) || investigation.fee < 1 || investigation.fee > 4)) {
          throw failure(400,'An investigation requires its quoted fee of 1 to 4 sandbox credits.');
        }
        if (investigation && body.context.answerContract != null) throw failure(400,'Use one output contract per turn.');
        try { prepareAnswerContract(body.context); } catch (error) { throw failure(400,error.message); }
      }
      let result;
      try {
        result = await runArenaTurn({state:head, id:body.id, mode:body.mode, prompt:body.prompt, context:body.context, government:seats,
          call:packet => provider.call(packet,id), checkpoint:(snapshot,rev) => save(id,snapshot,rev)});
      } catch (error) {
        if (/Turn ID|pending turn|current Genesis/.test(error.message)) throw failure(409,error.message);
        throw error;
      }
      const completed = result.state.turns.find(item => item.id === body.id);
      return json(res,{receipt:result.receipt, request:original(completed), outcomes:completed.outcomes, stats:arenaStats(result.state)});
    } catch(error) {
      json(res,{error:error.status ? error.message : 'The arena could not complete this request.'},error.status || 500);
    } finally {
      if (lock) busy.delete(lock);
    }
  }
  return {handle,close:() => db.close()};
}
