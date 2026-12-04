// The host owns persistence, transport, game time and financial authority.
// Every call below is a fresh, tool-free prompt/response pair.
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

function readLine(raw, investigation) {
  if (!investigation) return {answer:raw};
  const result = parseObject(raw, r => {
    if (!named(r.answer) || r.answer.length > 600) return false;
    if (r.proposal === null) return true;
    const p = r.proposal;
    return p?.kind === 'identify-owner' && p.bot === investigation.bot &&
      Number.isInteger(p.human) && p.human >= 0 && p.human < 100;
  }, 'Bot-Bot proposal (provide a spoken answer and either the offered bot with a zero-based owner, or null to hold)');
  const p = result.proposal;
  return {answer:result.answer, proposal:p === null ? null : {kind:p.kind, bot:p.bot, human:p.human}};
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
  function finish(status, fields = {}) {
    const attempts = turn.pairs.flatMap(p => p.attempts);
    return {id, mode, status, promptId:turn.winnerPrompt ?? turn.selection?.promptId ?? (mode === 'direct' ? 'direct' : null),
      answer:null, calls:attempts.length, latencyMs:attempts.reduce((n,a) => n + (a.latencyMs ?? 0), 0),
      genesisFrom:turn.genesisFrom, ...fields};
  }
  const observation = {request:prompt, observation:request.context, egregore:next.egregore, genesis:turn.genesis};
  try {
    if (mode !== 'direct') {
      const previous = next.turns.filter(t => t !== turn);
      const evidence = arenaStats({turns:previous});
      const precedents = previous.filter(t => t.outcomes.length).slice(-4).map(t => ({
        id:t.id, request:t.request.prompt, promptId:t.receipt.promptId, answer:t.receipt.answer,
        outcomes:t.outcomes.slice(-2)
      }));
      const selected = await dispatch('select', 'selector',
        'Choose the best prompt card for this request plus one distinct challenger. Consider the observation and measured outcomes, including sample sizes. Return only JSON {"promptId":"…","challengerId":"…","reason":"…"}.',
        {...observation, cards:PROMPTS, evidence, precedents});
      const selection = parseObject(selected, r => named(r.promptId) && named(r.challengerId) && member(PROMPTS,r.promptId) && member(PROMPTS,r.challengerId) &&
        r.promptId !== r.challengerId && named(r.reason), 'prompt selection');
      turn.selection = {promptId:selection.promptId, challengerId:selection.challengerId, reason:selection.reason};
    }
    const lineInstruction = 'Write one short player-facing speech line using only supplied observations. Never claim an action, payment or outcome occurred without its game receipt. ' +
      (investigation
        ? 'This is a public Bot-Bot briefing. Return only JSON {"answer":"spoken line","proposal":{"kind":"identify-owner","bot":offered zero-based bot,"human":zero-based owner 0 to 99}}. You may hold instead with {"answer":"spoken line","proposal":null}.'
        : 'Return only the line.');
    const card = turn.selection?.promptId ?? 'direct';
    const draft = (stage, promptId, extra = {}) => dispatch(stage, 'draft', lineInstruction,
      {...observation, promptId, blueprint:PROMPTS[promptId] ?? baseGenesis, ...extra});
    async function candidateForBallot(stage, promptId) {
      const first = await draft(stage, promptId);
      if (!investigation || mode !== 'government') return first;
      try { readLine(first, investigation); return first; }
      catch (error) {
        if (!(error instanceof StageFailure)) throw error;
        const repaired = await draft(stage + '-repair', promptId, {rejectedLine:first, finding:error.message});
        readLine(repaired, investigation);
        return repaired;
      }
    }
    const lead = await candidateForBallot('draft-lead', card);
    let answer = lead;
    turn.winnerPrompt = card;
    if (mode === 'government') {
      const altId = turn.selection.challengerId;
      const alternative = await candidateForBallot('draft-alternative', altId);
      const candidates = {lead, alternative};
      const ballots = [];
      const tally = {lead:0, alternative:0};
      for (const seat of cabinet) {
        const ballotText = await dispatch('vote-' + seat.id, 'ballot',
          'Represent your assigned intention. Compare the two exact lines. Vote for one, or abstain. Return only JSON {"choice":"lead" or "alternative" or null,"reason":"…"}.',
          {request:prompt, observation:request.context, charter:next.egregore, seat, candidates});
        const ballot = parseObject(ballotText, b => [null,'lead','alternative'].includes(b.choice) && named(b.reason), 'ballot');
        ballots.push({seat:seat.id, weight:seat.weight, choice:ballot.choice, reason:ballot.reason});
        if (ballot.choice) tally[ballot.choice] += seat.weight;
      }
      turn.ballots = ballots;
      turn.tally = tally;
      if (tally.lead === tally.alternative) {
        turn.receipt = finish('rejected', {reason:'Weighted vote tied or all seats abstained.'});
      } else {
        const winner = tally.lead > tally.alternative ? 'lead' : 'alternative';
        answer = candidates[winner];
        turn.winnerPrompt = winner === 'lead' ? card : altId;
        turn.dissent = ballots.filter(b => b.choice !== winner);
      }
    }
    for (let attempt = 0; !turn.receipt && attempt < 2; attempt++) {
      let candidate, review;
      try {
        candidate = readLine(answer, investigation);
      } catch (error) {
        if (!(error instanceof StageFailure)) throw error;
        review = {approved:false, finding:error.message};
      }
      if (candidate) {
        const raw = await dispatch('review-' + attempt, 'pen',
          'Check this exact line and any proposal against the request, observations, selected intention and charter. Reject unsupported state, promises or resource transfers. Return only JSON {"approved":true or false,"finding":"…"}.',
          {...observation, answer:candidate.answer, proposal:candidate.proposal ?? null,
            promptId:turn.winnerPrompt, dissent:turn.dissent ?? []});
        review = parseObject(raw, r => typeof r.approved === 'boolean' && named(r.finding), 'Pen review');
      }
      if (!review.approved) {
        // A replacement after the vote has no mandate from the cabinet.
        if (mode !== 'government' && attempt === 0) {
          answer = await draft('repair', turn.winnerPrompt, {rejectedLine:answer, finding:review.finding, votes:turn.ballots});
          continue;
        }
        turn.receipt = finish('rejected', {reason:review.finding});
        break;
      }
      const successorGenesis = await dispatch('handoff', 'exodus',
        'Produce a concise successor Genesis from the previous Genesis and the accepted prompt/response pair. Preserve obligations, unresolved objections and relevant timing. Preserve the distinction between advice and a confirmed outcome. Return only the handoff.',
        {previousGenesis:turn.genesis, previousTurnId:turn.genesisFrom, egregore:next.egregore,
          acceptedPair:{id, prompt, ...candidate}, observation:request.context, review, dissent:turn.dissent ?? []});
      next.genesis = successorGenesis;
      next.genesisFrom = id;
      turn.receipt = finish('accepted', {...candidate, successorGenesis, review:review.finding});
    }
  } catch (error) {
    // Persistence conflicts and host programming failures must reach the owner.
    if (!(error instanceof StageFailure)) throw error;
    turn.receipt = finish('failed', {reason:error.message, retryable:error.retryable});
  }
  await save();
  return {state:next, receipt:copy(turn.receipt)};
}
