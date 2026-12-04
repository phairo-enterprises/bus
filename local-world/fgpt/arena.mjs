// The host owns persistence, transport, game time and financial authority.
// Every call below is a fresh, tool-free prompt/response pair.
import {prepareAnswerContract, checkAnswer} from './answer-contract.mjs';

export const PROMPTS = Object.freeze({
  orient: 'Use one concrete observation to suggest the next useful step.',
  pace: 'Respect the player’s pace. Explain what can wait or what needs attention now.',
  resources: 'Explain the relevant resource tradeoff using only observed amounts and rules.'
});
const seats = [
  {id: 'guide', intention: 'Give a useful, specific answer to the actual request.', weight: 1},
  {id: 'timekeeper', intention: 'Preserve player agency, waiting commitments and action timing.', weight: 1},
  {id: 'steward', intention: 'Respect resource limits. Prefer evidence to speculative rewards.', weight: 1}
];
const baseGenesis = 'Speak as the game companion. Give a short, useful answer grounded in the current observation.';
const copy = value => JSON.parse(JSON.stringify(value));
const named = value => typeof value === 'string' && value.trim().length > 0;
const member = (object, key) => Object.hasOwn(object, key);
function check(valid, message) {
  if (!valid) throw new Error(message);
}
function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value && typeof value === 'object') {
    return '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}';
  }
  return JSON.stringify(value);
}
export function governmentSeats(government = seats) {
  check(Array.isArray(government) && government.length > 0 && government.length <= 9, 'Use one to nine occupied seats.');
  const seen = new Set();
  return government.map(({id, intention, weight}) => {
    check(named(id) && !seen.has(id) && named(intention), 'Every seat requires a unique ID and intention.');
    check(Number.isSafeInteger(weight) && weight > 0 && weight <= 1000, 'Seat weights must be integers from 1 to 1000.');
    seen.add(id);
    return {id, intention, weight};
  });
}

export function createArenaState({egregore = {}, genesis = baseGenesis} = {}) {
  const charter = {
    id: 'courtyard-companion',
    objective: 'Help the player make their own next decision.',
    obligations: ['Preserve observed game state and pending commitments across cabinets.'],
    successSignals: ['The player marks a response useful.', 'The game referee confirms a proposed outcome.'],
    ...copy(egregore)
  };
  check(named(charter.id) && named(charter.objective) && named(genesis), 'An egregore needs identity, purpose and Genesis.');
  for (const key of ['obligations', 'successSignals']) {
    check(Array.isArray(charter[key]) && charter[key].every(named), 'Invalid egregore ' + key);
  }
  return {version: 1, revision: 0, egregore: charter, genesis, genesisFrom: null, turns: []};
}

// Outcomes come from an external observer or referee. They never grant currency or alter game state.
export function recordArenaOutcome({state, id, outcome}) {
  check(named(outcome?.id) && named(outcome.source) && ['useful','unhelpful','observed'].includes(outcome.kind),
    'An outcome needs its receipt ID, source, and kind (useful, unhelpful, or observed).');
  const next = copy(state);
  const turn = next.turns.find(t => t.id === id);
  check(turn?.receipt?.status === 'accepted', 'An outcome requires an accepted turn.');
  if (outcome.source === 'bot-bot-mafia') {
    const offer = turn.receipt.proposal;
    check(outcome.kind === 'observed' && offer && outcome.action === offer.kind &&
      outcome.bot === offer.bot && outcome.human === offer.human, 'Referee result must match the accepted proposal.');
    check(['confirmed','unconfirmed'].includes(outcome.result) && Number.isSafeInteger(outcome.sequence) &&
      outcome.sequence >= 0 && Number.isSafeInteger(outcome.credits) && Number.isSafeInteger(outcome.locked),
      'Referee result requires an observed decision, sequence and balance deltas.');
    if (turn.receipt.quotedFee !== undefined) {
      check(outcome.credits === -turn.receipt.quotedFee, 'Spendable credit change must match the fee on this proposal.');
    }
  }
  const prior = next.turns.flatMap(t => t.outcomes.map(o => ({turnId:t.id, outcome:o}))).find(r => r.outcome.id === outcome.id);
  if (prior) {
    check(prior.turnId === id && canonical(prior.outcome) === canonical(outcome), 'Outcome ID already belongs to different evidence.');
    return next;
  }
  turn.outcomes.push(copy(outcome));
  next.revision++;
  return next;
}

export function arenaStats(state) {
  const rows = new Map();
  for (const t of state.turns) {
    const promptId = t.receipt?.promptId ?? t.selection?.promptId ?? (t.mode === 'direct' ? 'direct' : 'unselected');
    const key = JSON.stringify([t.mode, promptId]);
    if (!rows.has(key)) rows.set(key, {mode:t.mode, promptId, turns:0, accepted:0, rejected:0, failed:0,
      pending:0, calls:0, latencyMs:0, measuredTokens:0, callsWithTokenCounts:0, rated:0, useful:0,
      adjudicated:0, confirmed:0, spendableDelta:0, lockedDelta:0});
    const row = rows.get(key);
    row.turns++;
    row[t.receipt?.status ?? 'pending']++;
    for (const p of t.pairs) {
      for (const attempt of p.attempts) {
        row.calls++;
        row.latencyMs += attempt.latencyMs ?? 0;
        if (Number.isSafeInteger(attempt.tokens)) {
          row.measuredTokens += attempt.tokens;
          row.callsWithTokenCounts++;
        }
      }
    }
    // One observed rating per turn, even when several systems report feedback.
    const rating = t.outcomes.find(o => o.kind === 'useful' || o.kind === 'unhelpful');
    if (rating) {
      row.rated++;
      if (rating.kind === 'useful') row.useful++;
    }
    const result = t.outcomes.find(o => o.kind === 'observed' && o.source === 'bot-bot-mafia');
    if (result) {
      row.adjudicated++;
      if (result.result === 'confirmed') row.confirmed++;
      row.spendableDelta += result.credits;
      row.lockedDelta += result.locked;
    }
  }
  return [...rows.values()];
}

class StageFailure extends Error {
  constructor(message, retryable = false) {
    super(message);
    this.retryable = retryable;
  }
}
function parseObject(text, valid, label) {
  let result;
  try { result = JSON.parse(text); } catch {}
  if (!result || !valid(result)) throw new StageFailure('Invalid ' + label + ' response.');
  return result;
}

function readSelection(text) {
  const value = parseObject(text, r => typeof r === 'object' && !Array.isArray(r), 'selection JSON object');
  for (const field of ['promptId','challengerId']) {
    if (!named(value[field]) || !member(PROMPTS,value[field])) throw new StageFailure(field + ' must be one of orient, pace, resources.');
  }
  if (value.promptId === value.challengerId) throw new StageFailure('challengerId must be a different card from promptId.');
  if (!named(value.reason)) throw new StageFailure('reason must explain the selection in one sentence.');
  return {promptId:value.promptId, challengerId:value.challengerId, reason:value.reason};
}

function readBallot(text) {
  const ballot = parseObject(text, r => typeof r === 'object' && !Array.isArray(r), 'ballot JSON object');
  if (![null,'lead','alternative'].includes(ballot.choice)) throw new StageFailure('choice must be the string lead, the string alternative, or JSON null.');
  if (!named(ballot.reason)) throw new StageFailure('reason must explain this seat’s vote or abstention.');
  return ballot;
}

// The public register and signature are floor(owner / 10) + 1 and owner % 10 + 1
// in sandbox-population.js. Only the briefing visible to the player enters here.
function publicBriefing(investigation) {
  const register = /^Assignment register ([1-9]|10) of 10$/.exec(investigation.clue ?? '');
  const signature = /^Assignment signature ([1-9]|10) of 10$/.exec(investigation.trace ?? '');
  const first = register ? (Number(register[1])-1)*10 : 0;
  let eligibleHumans = [];
  if (register && !investigation.trace) eligibleHumans = Array.from({length:10}, (_,i) => first+i);
  if (register && signature) eligibleHumans = [first+Number(signature[1])-1];
  return {bot:investigation.bot, fee:investigation.fee, eligibleHumans, presentation:'action-receipt-v1',
    decoding:'Register R names the ten zero-based humans beginning at 10 × (R − 1). A recorded signature S selects offset S − 1. An empty signature leaves ten possibilities. The referee settles a paid guess.'};
}

function readLine(raw, briefing) {
  if (!briefing) return {answer:raw};
  const result = parseObject(raw, r => {
    // Old in-flight drafts returned an answer. Preserve it as audit evidence.
    const rationale = r.rationale ?? r.answer;
    if (!named(rationale) || rationale.length > 600) return false;
    if (r.proposal === null) return true;
    const p = r.proposal;
    return p?.kind === 'identify-owner' && p.bot === briefing.bot &&
      Number.isInteger(p.human) && p.human >= 0 && p.human < 100;
  }, 'Bot-Bot proposal (provide a short rationale and either the offered bot with a zero-based owner, or null to hold)');
  const p = result.proposal;
  const bot = 'B'+String(briefing.bot+1).padStart(4,'0');
  if (p === null) return {answer:'I propose holding the investigation of '+bot+'. Holding costs 0 sandbox credits.',proposal:null,quotedFee:0};
  if (!briefing.eligibleHumans.includes(p.human)) throw new StageFailure('The proposed human is outside the public clue. Choose from ' + JSON.stringify(briefing.eligibleHumans) + ' or hold.');
  const fee = briefing.fee;
  if (!Number.isInteger(fee) || fee < 1 || fee > 4) throw new StageFailure('The briefing has no valid fee quote. Hold this investigation.');
  const human = 'H'+String(p.human+1).padStart(3,'0');
  const answer = 'I propose testing '+bot+' for owner '+human+'. The quoted fee is '+fee+' sandbox credit'+(fee===1?'':'s')+'.';
  return {answer, proposal:{kind:p.kind, bot:p.bot, human:p.human}, quotedFee:fee};
}

// Serialize calls per profile. For multiple writers, atomically reject a checkpoint
// if the stored revision differs from expectedRevision. A retry reuses completed
// pairs and the same provider idempotency key for an uncertain delivery.
export async function runArenaTurn({state, id, prompt, context = {}, mode = 'government',
  government = seats, call, checkpoint = async () => {}, signal}) {
  check(state?.version === 1 && Array.isArray(state.turns), 'Unsupported arena state.');
  check(named(id) && named(prompt) && ['direct','selector','government'].includes(mode), 'Invalid turn ID, prompt or mode.');
  check(typeof call === 'function' && typeof checkpoint === 'function', 'A role provider and checkpoint function are required.');
  const investigation = context?.investigation;
  if (investigation != null) {
    check(Number.isInteger(investigation.bot) && investigation.bot >= 0 && investigation.bot < 1000,
      'Bot-Bot investigations require an offered bot from 0 to 999.');
  }
  const next = copy(state);
  let turn = next.turns.find(t => t.id === id);
  check(!turn || turn.mode === mode, 'Turn ID already belongs to different input.');
  // An interrupted vote belongs to its original cabinet, including its original weights.
  const cabinet = mode === 'government' ? governmentSeats(turn?.request.cabinet ?? government) : [];
  const request = {prompt, context:copy(context), mode, cabinet};
  if (turn) {
    check(canonical(request) === canonical(turn.request), 'Turn ID already belongs to different input.');
    if (turn.receipt && !turn.receipt.retryable) return {state:next, receipt:copy(turn.receipt)};
    check(next.turns.at(-1) === turn && turn.genesisFrom === next.genesisFrom, 'Run a new turn against the current Genesis.');
  } else {
    check(!next.turns.some(t => !t.receipt), 'Resume the pending turn before starting a new one.');
    turn = {id, mode, request, genesis:next.genesis, genesisFrom:next.genesisFrom, pairs:[], outcomes:[], ballots:[]};
    next.turns.push(turn);
  }
  const contract = prepareAnswerContract(request.context);
  if (contract && investigation) {
    throw Object.assign(new Error('An investigation and an observed-integer answer format require separate turns.'),{code:'INVALID_ANSWER_CONTRACT'});
  }
  // Never reuse a legacy ballot, approval or Genesis for different player-facing text.
  // Archived drafts can still supply their originally returned structured proposal.
  const publication = stage => investigation ? 'action-receipt-v1/' + stage : contract ? 'observed-integer-v1/' + stage : stage;
  delete turn.receipt;
  async function save() {
    const expectedRevision = next.revision++;
    await checkpoint(copy(next), expectedRevision);
  }
  await save();
  async function dispatch(stage, role, instruction, input) {
    const pairId = JSON.stringify([id,stage]);
    let pair = turn.pairs.find(p => p.pairId === pairId);
    if (pair?.response !== undefined) return pair.response;
    if (signal?.aborted) throw new StageFailure('Turn interrupted.', true);
    if (!pair) {
      pair = {pairId, role, instruction, input:copy(input), attempts:[]};
      turn.pairs.push(pair);
    }
    // The original request packet is authoritative after a checkpoint/restart.
    const attempt = {status:'sent'};
    pair.attempts.push(attempt);
    await save();
    const started = Date.now();
    let text;
    try {
      const result = await call({role, instruction:pair.instruction, input:copy(pair.input), pairId, signal});
      text = typeof result === 'string' ? result : result?.text;
      const usage = result?.usage;
      const tokens = usage?.total_tokens ?? usage?.totalTokens;
      if (Number.isSafeInteger(tokens) && tokens >= 0) attempt.tokens = tokens;
      if (named(result?.model)) attempt.model = result.model;
      if (named(result?.provider)) attempt.provider = result.provider;
      if (named(result?.runId)) attempt.runId = result.runId;
      if (named(result?.sessionId)) attempt.sessionId = result.sessionId;
    } catch (error) {
      attempt.latencyMs = Math.max(0, Date.now() - started);
      attempt.status = 'error';
      attempt.error = String(error?.message ?? error).slice(0, 400);
      throw new StageFailure(attempt.error, true);
    }
    attempt.latencyMs = Math.max(0, Date.now() - started);
    if (!named(text) || text.length > 8192) {
      attempt.status = 'invalid';
      throw new StageFailure('The provider returned empty or oversized text.');
    }
    attempt.status = 'returned';
    pair.response = text;
    await save();
    return text;
  }
  async function checkedPair(stage, role, instruction, input, validate) {
    const raw = await dispatch(stage, role, instruction, input);
    try { return validate(raw); }
    catch (error) {
      if (!(error instanceof StageFailure)) throw error;
      const correction = await dispatch('correct:' + stage, role, instruction + ' Replace your invalid return. Follow the validation finding below.',
        {...input, rejectedResponse:raw, validationFinding:error.message});
      return validate(correction);
    }
  }
  function finish(status, fields = {}) {
    const attempts = turn.pairs.flatMap(p => p.attempts);
    return {id, mode, status, promptId:turn.winnerPrompt ?? turn.selection?.promptId ?? (mode === 'direct' ? 'direct' : null),
      answer:null, calls:attempts.length, latencyMs:attempts.reduce((n,a) => n + (a.latencyMs ?? 0), 0),
      genesisFrom:turn.genesisFrom, ...(turn.answerCheck ? {answerCheck:turn.answerCheck} : {}), ...fields};
  }
  const briefing = investigation ? publicBriefing(investigation) : null;
  function inspectCandidate(raw) {
    if (contract) {
      const {field,suffix} = request.context.answerContract;
      const checked = checkAnswer(raw,contract);
      turn.answerCheck = {matched:checked.ok,field,suffix};
      if (!checked.ok) throw new StageFailure(checked.finding);
    }
    return readLine(raw,briefing);
  }
  const observation = {request:prompt, observation:request.context, egregore:next.egregore, genesis:turn.genesis,
    ...(briefing ? {publicBriefing:briefing} : {}), ...(contract ? {answerFormat:contract.instruction} : {})};
  try {
    if (mode !== 'direct') {
      const previous = next.turns.filter(t => t !== turn);
      const evidence = arenaStats({turns:previous});
      const precedents = previous.filter(t => t.outcomes.length).slice(-4).map(t => ({
        id:t.id, request:t.request.prompt, promptId:t.receipt.promptId, answer:t.receipt.answer,
        outcomes:t.outcomes.slice(-2)
      }));
      turn.selection = await checkedPair('select','selector',
        'Select two different existing prompt cards for the player’s request. The only IDs are orient, pace, resources. orient helps with next steps, pace with waiting and timing, resources with amounts and costs. Use the observations and any measured precedents to choose. Output one JSON object with promptId (best ID), challengerId (another allowed ID), and reason (one sentence). IDs are card names. Never invent an ID or answer the player here.',
        {...observation, cards:PROMPTS, evidence, precedents},readSelection);
    }
    const lineInstruction = 'Answer the question in request using facts from observation. The player sets the task and answer format. The blueprint is optional advice on emphasis. For a wallet question, economy.credits is the current spendable balance. ' +
      (investigation
        ? 'Choose a proposed guess or a hold. For a guess, return proposal with kind "identify-owner", bot equal to publicBriefing.bot and human equal to one integer from publicBriefing.eligibleHumans. For a hold return proposal null. In rationale, briefly cite the public clue or resource consideration supporting your choice. The game renders the player’s spoken line from your structured choice.'
        : 'Output only the final player-facing answer. If the request gives a format, fill it in once. Omit instructions, commentary and labels. Do not imply any action or payment has happened.') +
      (contract ? ' Use the exact format required in answerFormat.' : '');
    const card = turn.selection?.promptId ?? 'direct';
    const draft = (stage, promptId, extra = {}) => dispatch(stage, 'draft',
      lineInstruction + (extra.finding ? ' Your prior answer failed review. Correct the specific finding and write a replacement answer to the original request.' : ''),
      {...observation, promptId, ...(member(PROMPTS,promptId) ? {blueprint:PROMPTS[promptId]} : {}), ...extra});
    async function candidateForBallot(stage, promptId) {
      const first = await draft(stage, promptId);
      if ((!investigation && !contract) || mode !== 'government') return first;
      try { inspectCandidate(first); return first; }
      catch (error) {
        if (!(error instanceof StageFailure)) throw error;
        const repaired = await draft(publication(stage + '-repair'), promptId, {rejectedLine:first, finding:error.message});
        inspectCandidate(repaired);
        return repaired;
      }
    }
    const lead = await candidateForBallot('draft-lead', card);
    let answer = lead;
    turn.winnerPrompt = card;
    if (mode === 'government') {
      const altId = turn.selection.challengerId;
      const alternative = await candidateForBallot('draft-alternative', altId);
      const candidates = investigation ? {lead:readLine(lead,briefing), alternative:readLine(alternative,briefing)} : {lead,alternative};
      const ballots = [];
      const tally = {lead:0, alternative:0};
      for (const seat of cabinet) {
        const ballot = await checkedPair(publication('vote-' + seat.id),'ballot',
          'Read the player request and the two actual candidate answers. Vote from seat.intention for the candidate that best answers the player using the evidence and requested format. Output one JSON object. Set choice to "lead" to vote for candidates.lead or "alternative" to vote for candidates.alternative. Use null to abstain. Set reason to a sentence about the candidates. Card IDs and seat names are not ballot choices.',
          {...observation, seat, candidates},readBallot);
        ballots.push({seat:seat.id, weight:seat.weight, choice:ballot.choice, reason:ballot.reason});
        if (ballot.choice) tally[ballot.choice] += seat.weight;
      }
      turn.ballots = ballots;
      turn.tally = tally;
      if (tally.lead === tally.alternative) {
        turn.receipt = finish('rejected', {reason:'Weighted vote tied or all seats abstained.'});
      } else {
        const winner = tally.lead > tally.alternative ? 'lead' : 'alternative';
        answer = winner === 'lead' ? lead : alternative;
        turn.winnerPrompt = winner === 'lead' ? card : altId;
        turn.dissent = ballots.filter(b => b.choice !== winner);
      }
    }
    for (let attempt = 0; !turn.receipt && attempt < 2; attempt++) {
      let candidate, review;
      try {
        candidate = inspectCandidate(answer);
      } catch (error) {
        if (!(error instanceof StageFailure)) throw error;
        review = {approved:false, finding:error.message};
      }
      if (candidate) {
        const queue = request.context?.waitForMe?.queue;
        let reviewFacts;
        if (investigation) {
          reviewFacts = {decision:candidate.proposal ? 'propose a paid owner test' : 'hold without a paid guess',
            quotedFee:candidate.quotedFee, chargeApplied:false, ownerConfirmed:false};
        } else if (typeof queue?.canEnter === 'boolean') {
          reviewFacts = {queuedRoom:{entryPermittedNow:queue.canEnter, position:queue.position,
            admissionRule:queue.admission}, currentRoomSpeechPermitted:request.context.waitForMe.canSpeak};
        }
        const raw = await dispatch(publication('review-' + attempt), 'pen',
          'Judge whether answer correctly answers the player’s request. approved is your verdict on the answer’s accuracy and requested format. A correct answer reporting that an action is unavailable earns approval. Only require details the request asks the player to receive. ' +
          (investigation
            ? 'Judge whether the selected decision fits the player’s mandate and public evidence. The game already rendered the validated bot, possible human and fee in answer. A proposed test awaits the player and referee. Only a referee receipt can confirm ownership. A hold proposes no paid guess and applies no charge. '
            : 'Compare the meaning of answer to the observation. ') +
          (reviewFacts?.queuedRoom ? 'entryPermittedNow describes admission to the requested room. Queue position and current-room speech permission describe separate facts. ' : '') +
          (contract ? 'The host already checked the requested exact output format and observed integer. ' : '') +
          'Return JSON with boolean approved and a short finding. For rejection, specify what the actual answer gets wrong.',
          {...observation, ...candidate, ...(reviewFacts ? {reviewFacts} : {}),
            promptId:turn.winnerPrompt, dissent:turn.dissent ?? []});
        review = parseObject(raw, r => typeof r.approved === 'boolean' && named(r.finding), 'Pen review');
      }
      if (!review.approved) {
        // A replacement after the vote has no mandate from the cabinet.
        if (mode !== 'government' && attempt === 0) {
          answer = await draft(publication('repair'), turn.winnerPrompt, {rejectedLine:answer, finding:review.finding, votes:turn.ballots});
          continue;
        }
        turn.receipt = finish('rejected', {reason:review.finding});
        break;
      }
      const successorGenesis = await dispatch(publication('handoff'), 'exodus',
        'Produce a concise successor Genesis from the previous Genesis and the accepted prompt/response pair. Preserve obligations, unresolved objections and relevant timing. Preserve the distinction between advice and a confirmed outcome. Return only the handoff.',
        {previousGenesis:turn.genesis, previousTurnId:turn.genesisFrom, egregore:next.egregore,
          acceptedPair:{id, prompt, ...candidate}, observation:request.context, review, dissent:turn.dissent ?? []});
      next.genesis = successorGenesis;
      next.genesisFrom = id;
      if (investigation) {
        const draftRecord = JSON.parse(answer);
        turn.actionRationale = draftRecord.rationale ?? draftRecord.answer;
      }
      turn.receipt = finish('accepted', {...candidate, ...(briefing ? {presentation:briefing.presentation} : {}), successorGenesis, review:review.finding});
    }
  } catch (error) {
    // Persistence conflicts and host programming failures must reach the owner.
    if (!(error instanceof StageFailure)) throw error;
    turn.receipt = finish('failed', {reason:error.message, retryable:error.retryable});
  }
  await save();
  return {state:next, receipt:copy(turn.receipt)};
}
