// Historical worlds-fastest-session-v1 recorder. The flat-floor motion, admission
// clock and witness reconstruction below come from the preserved classic WFCore.
const HZ = 120;
const PHASE = 240;

function vertical(y, vy, jump, model) {
  if (y === 0 && vy === 0 && jump) vy = model.jump;
  vy -= model.gravity;
  y += vy;
  return y <= 0 ? [0, 0] : [y, vy];
}

function move(actor, cmd, model) {
  actor.x += cmd.x * model.speed;
  actor.z += cmd.z * model.speed;
  [actor.y, actor.vy] = vertical(actor.y, actor.vy, cmd.jump, model);
  actor.steps++;
}

function equalPose(a, b) {
  return ['x', 'y', 'z', 'vy', 'steps'].every(k => a[k] === b[k]);
}

function slots(a, b) {
  const active = [];
  let phase = a.phase;
  for (let tick = a.tick + 1; tick <= b.tick; tick++) {
    phase += a.hz * 2;
    const shared = phase >= PHASE;
    if (shared) phase -= PHASE;
    if (shared || tick <= a.boostUntil) active.push(tick);
  }
  return {active, phase};
}

function inspectSpan(a, b, known, spend, reverse = false) {
  // Every ordinary interval ends within two seconds even at this profile’s lowest cadence.
  if (b.tick - a.tick > 2 * HZ + 1) return {from:a.tick, to:b.tick, ok:false, mode:'unsupported', reason:'Checkpoint interval exceeds this profile.'};
  spend(b.tick - a.tick + 1);
  const {active, phase} = slots(a, b);
  const report = {from: a.tick, to: b.tick, steps: active.length};
  function fail(reason) { return Object.assign(report, {ok: false, mode: 'unsupported', reason}); }
  if (b.phase !== phase || b.actor.steps - a.actor.steps !== active.length) return fail('Update schedule contradicts the checkpoint.');
  const missing = active.filter(t => !known.has(t));
  const model = a.component;
  const witness = active.map(t => known.has(t) ? Object.assign({}, known.get(t)) : {x: 0, z: 0, jump: false});
  if (missing.length) {
    // Horizontal actions are independent per axis in this particular movement profile.
    for (const axis of ['x', 'z']) {
      let remainder = (b.actor[axis] - a.actor[axis]) / model.speed;
      for (const tick of active) if (known.has(tick)) remainder -= known.get(tick)[axis];
      if (!Number.isInteger(remainder) || Math.abs(remainder) > missing.length)
        return fail('Horizontal displacement is unreachable with the retained inputs.');
      for (let offset = 0; remainder && offset < active.length; offset++) {
        const i = reverse ? active.length - 1 - offset : offset;
        if (known.has(active[i])) continue;
        witness[i][axis] = Math.sign(remainder);
        remainder -= witness[i][axis];
      }
    }
    // Keep one witness per vertical state. Known input edges remain constraints even
    // when another part of the same checkpoint interval has already rolled out.
    let frontier = new Map([[a.actor.y + ',' + a.actor.vy, {y: a.actor.y, vy: a.actor.vy, back: null}]]);
    for (const tick of active) {
      const next = new Map();
      const retained = known.get(tick);
      spend(frontier.size);
      for (const prev of frontier.values()) {
        const options = retained ? [retained.jump] : (prev.y === 0 && prev.vy === 0 ? [false, true] : [false]);
        for (const jump of options) {
          const [y, vy] = vertical(prev.y, prev.vy, jump, model);
          const key = y + ',' + vy;
          if (!next.has(key)) next.set(key, {y, vy, jump, back: prev});
        }
      }
      frontier = next;
    }
    let node = frontier.get(b.actor.y + ',' + b.actor.vy);
    if (!node) return fail('Vertical state cannot be reached under the recorded component.');
    for (let i = active.length - 1; i >= 0; i--) {
      witness[i].jump = node.jump;
      node = node.back;
    }
  }
  const replay = Object.assign({}, a.actor);
  for (const cmd of witness) move(replay, cmd, model);
  if (!equalPose(replay, b.actor)) return fail('Replay disagrees with a reported state.');
  return Object.assign(report, {ok: true, mode: missing.length ? 'rationalized' : 'exact', retained: active.length - missing.length,
    witness: active.map((tick, i) => Object.assign({tick}, witness[i]))});
}

const rates = new Set([0.5, 1, 5, 10, 20, 30, 60, 120]);
const integer = Number.isSafeInteger;
const bounded = (n, min, max) => integer(n) && n >= min && n <= max;
const isTick = n => integer(n) && n >= 0;
const validActor = a => a && [a.x, a.z, a.vy].every(integer) && isTick(a.y) && isTick(a.steps);
const validInput = c => c && bounded(c.x,-1,1) && bounded(c.z,-1,1) && typeof c.jump === 'boolean';

function validPoint(p) {
  return p && isTick(p.tick) && validActor(p.actor) && bounded(p.phase,0,PHASE-1) &&
    rates.has(p.hz) && isTick(p.boostUntil) && bounded(p.component?.speed,1,300) &&
    bounded(p.component.jump,1,450) && bounded(p.component.gravity,1,100);
}

// A continuation replaces session.actor, tick and sometimes phase/boost. Only an
// untouched classic capture still has the original terminal state to preserve.
function terminalPoint(scene) {
  if (scene?.format !== 'wf-local-scene-1' || scene.session?.format !== 'worlds-fastest-session-v1') return null;
  const session = scene.session;
  if (scene.sharedPlate && Object.hasOwn(scene.sharedPlate,'recorderThroughTick')) {
    const end = scene.sharedPlate.recorderEnd;
    return end && end.tick === scene.sharedPlate.recorderThroughTick ? end : null;
  }
  return {kind:'current', tick:session.tick, actor:session.actor, phase:session.phase,
    component:session.component, hz:session.rate, boostUntil:session.boostUntil, source:session.started ? 'player' : 'title bot'};
}

const validPosition=actor=>[actor?.x,actor?.y,actor?.z].every(integer);
const classicRooms=new Set(['world','rat','house','cloud']);
const classicComponentFields=new Set(['name','speed','jump','gravity','color']);

export function classicRecorderEnd(scene,{allowPosition=false}={}) {
  const point = terminalPoint(scene);
  if (allowPosition && isTick(point?.tick) && validPosition(point.actor)) return point;
  return validPoint(point) ? point : null;
}

export function classicRecorderRoom(scene) {
  if (scene?.format!=='wf-local-scene-1') return null;
  const continued=scene.sharedPlate && Object.hasOwn(scene.sharedPlate,'recorderThroughTick');
  const room=continued ? scene.sharedPlate.recorderRoom : scene.app.room;
  return classicRooms.has(room) ? room : null;
}

// WFCore journals room changes before the same-tick teleport. A later native
// continuation can replace app.room while retaining the original journal.
export function classicRecordingRooms(scene,through) {
  const endRoom=classicRecorderRoom(scene), journal=scene.app.journal;
  if (journal===undefined) return ()=>endRoom;
  const unknown=tick=>tick===through ? endRoom : null;
  if (!Array.isArray(journal) || journal.length>100_000) return unknown;
  const changes=[];
  let initialRoom=null;
  for (const entry of journal) {
    if (entry?.kind!=='world entry' && entry?.kind!=='return to body') continue;
    if (!isTick(entry.tick)) return unknown;
    if (entry.tick>through) continue;
    const entering=entry.kind==='world entry';
    const from=entering?'world':entry.data?.from, to=entering?entry.data?.room:'world';
    if (!classicRooms.has(from) || !classicRooms.has(to) || from===to) return unknown;
    const previous=changes.at(-1);
    if (previous && (previous.tick>entry.tick || previous.room!==from)) return unknown;
    initialRoom??=from;
    changes.push({tick:entry.tick,room:to});
  }
  if (!changes.length) return ()=>endRoom;
  if (endRoom && changes.at(-1).room!==endRoom) return unknown;
  return tick=>{
    let lo=0, hi=changes.length;
    while (lo<hi) {
      const mid=Math.floor((lo+hi)/2);
      if (changes[mid].tick<=tick) lo=mid+1;
      else hi=mid;
    }
    return lo ? changes[lo-1].room : initialRoom;
  };
}

function workBudget() {
  let remaining = 500_000;
  return amount => {
    remaining -= amount;
    if (remaining < 0) throw Error('This audit exceeds the review limit. Select an individual tick.');
  };
}

function evidenceList(items, limit) {
  if (!Array.isArray(items) || items.length > limit) throw Error('Recorder evidence is missing or exceeds the review limit.');
  return items;
}

export function readClassicRecorder(scene, {playback=false}={}) {
  if (scene?.format !== 'wf-local-scene-1' || scene.session?.format !== 'worlds-fastest-session-v1') {
    throw Error('This scene has no historical recorder.');
  }
  const session = scene.session;
  const through = scene.sharedPlate?.recorderThroughTick ?? session.tick;
  if (!isTick(through) || through > session.tick) throw Error('Invalid recorded end tick.');
  const points = evidenceList(session.checkpoints,100_000).slice();
  if (!points.length || (!playback && points[0]?.tick!==0)) throw Error('The recorder has no origin.');
  let previous = 0;
  for (const p of points) {
    if (!(playback ? isTick(p?.tick) : validPoint(p)) || p.tick < previous || p.tick > through) throw Error('The recorded checkpoint history is incomplete or out of order.');
    previous = p.tick;
  }
  const end = classicRecorderEnd(scene,{allowPosition:playback});
  if (end) points.push(end);
  const lastTick = points.at(-1).tick;
  const raw = new Map();
  let inputError=null;
  try {
    for (const row of evidenceList(playback && session.rawInputs===undefined ? [] : session.rawInputs,72_000)) {
      if (!Array.isArray(row) || !isTick(row[0]) || row[0] > through || !validInput(row[1]) || raw.has(row[0])) {
        throw Error('The retained control history contains an invalid entry.');
      }
      raw.set(row[0],row[1]);
    }
  } catch(error) {
    if (!playback) throw error;
    inputError=error.message;
  }
  // Playback solves at most one bounded interval at a time, including across
  // repeated seeks. Claim editing and audits retain their stricter validation.
  let cachedIndex=-1, cachedSpan;
  if (playback) return {firstTick:points.find(point=>validPosition(point.actor))?.tick,lastTick,through,inspect};
  const teleports = new Map();
  for (const event of evidenceList(session.events,100_000)) {
    if (event?.type !== 'teleport') continue;
    if (!isTick(event.tick) || event.tick > through || !validActor(event.detail?.from) || !validActor(event.detail?.to)) {
      throw Error('The teleport history contains an invalid receipt.');
    }
    if (!teleports.has(event.tick)) teleports.set(event.tick,[]);
    teleports.get(event.tick).push(event.detail);
  }

  function audit() {
    const spend = workBudget();
    let exact = 0, reconstructed = 0, steps = 0;
    for (let i=1;i<points.length;i++) {
      const a=points[i-1], b=points[i];
      if (a.tick === b.tick) {
        if (equalPose(a.actor,b.actor)) continue;
        const receipts = teleports.get(b.tick) || [];
        spend(receipts.length + 1);
        if (b.kind !== 'teleport' || !receipts.some(e=>equalPose(e.from,a.actor) && equalPose(e.to,b.actor))) {
          throw Error('A same-tick state change has no matching teleport receipt at tick '+b.tick+'.');
        }
        continue;
      }
      const span = inspectSpan(a,b,raw,spend);
      if (!span.ok) throw Error('Ticks '+a.tick+'–'+b.tick+': '+span.reason);
      steps += span.steps;
      if (span.mode === 'exact') exact++;
      else reconstructed++;
    }
    return {exact,reconstructed,steps};
  }

  function inspect(tick) {
    if (!isTick(tick) || tick > lastTick) throw Error('Choose a whole tick from 0 to '+lastTick+'.');
    // The last checkpoint at this tick includes a same-tick teleport or component change.
    let lo=0, hi=points.length;
    while (lo < hi) {
      const mid=Math.floor((lo+hi)/2);
      if (points[mid].tick <= tick) lo=mid+1;
      else hi=mid;
    }
    if (!lo) throw Error('No classic checkpoint retained before tick '+points[0].tick+'.');
    const anchor=points[lo-1], actor={...anchor.actor,tick};
    let mode='checkpoint';
    if (playback && !validPosition(actor)) throw Error('Classic checkpoint position missing at tick '+anchor.tick+'.');
    if (anchor.tick !== tick) {
      if (inputError) throw Error(inputError);
      const next=points[lo];
      if (playback && (!validPoint(anchor) || !validActor(next.actor) || !bounded(next.phase,0,PHASE-1))) {
        throw Error('Classic movement component, actor seed or cadence missing for ticks '+anchor.tick+'–'+next.tick+'.');
      }
      if (playback) {
        const extra=Object.keys(anchor.component).find(key=>!classicComponentFields.has(key));
        if (extra) {
          const value=anchor.component[extra];
          const detail=['string','number'].includes(typeof value)?'='+String(value).slice(0,64):'';
          throw Error('Unsupported classic component field '+extra.slice(0,64)+detail+' at tick '+anchor.tick+'.');
        }
      }
      if (cachedIndex!==lo) {
        try { cachedSpan=inspectSpan(anchor,next,raw,workBudget()); }
        catch(error) { cachedSpan={ok:false,reason:error.message}; }
        cachedIndex=lo;
      }
      const span=cachedSpan;
      if (!span.ok) throw Error(span.reason);
      mode='exact';
      for (const cmd of span.witness) {
        if (cmd.tick > tick) break;
        move(actor,cmd,anchor.component);
        if (!raw.has(cmd.tick)) mode='reconstructed';
      }
    }
    return {actor,mode};
  }
  function claimSlots(round) {
    const {a,b}=round;
    if (!validPoint(a) || !validPoint(b) || b.tick <= a.tick || b.tick > through ||
        b.tick-a.tick > 2*HZ+1 || typeof round.id !== 'string' || round.entity !== 'self' ||
        !isTick(round.opened) || !isTick(round.deadline) || round.deadline < round.opened) {
      throw Error('The saved claim window is incomplete.');
    }
    const {active,phase}=slots(a,b);
    if (phase !== b.phase || b.actor.steps-a.actor.steps !== active.length) throw Error('The saved claim endpoints disagree on cadence.');
    return active;
  }
  function compareSavedClaims() {
    const round=session.claimRound;
    if (!round) return null;
    const {a,b}=round, active=claimSlots(round);
    const spend=workBudget();
    let matched=0, total=0, earliest=null, owner=null, lastConfirmation=0;
    for (const [index,entry] of evidenceList(session.claims,100_000).entries()) {
      if (!entry || entry.order !== index+1 || !isTick(entry.confirmedTick) || entry.confirmedTick < lastConfirmation) {
        throw Error('The saved claim confirmations are out of order.');
      }
      lastConfirmation=entry.confirmedTick;
      if (entry.entity !== round.entity || entry.windowId !== round.id) continue;
      total++;
      const path=entry.value?.candidate;
      if (!Array.isArray(path) || path.length !== active.length) continue;
      spend(path.length+1);
      const pose={...a.actor};
      const legal=path.every((cmd,i)=>{
        if (!validInput(cmd) || cmd.tick !== active[i]) return false;
        move(pose,cmd,a.component);
        return true;
      });
      if (!legal || !equalPose(pose,b.actor)) continue;
      matched++;
      earliest ??= entry;
      if (entry.author === round.entity && entry.confirmedTick <= round.deadline) owner ??= entry;
    }
    const chosen=owner ?? earliest;
    return {from:a.tick,to:b.tick,matched,total,winner:chosen ? String(chosen.author).slice(0,64) : null,
      basis:chosen ? (owner ? 'timely self-report' : 'earliest compatible confirmation') : null};
  }
  function claimClock() {
    const confirmed=session.claims?.at(-1)?.confirmedTick ?? 0;
    const clock=Math.max(session.tick,confirmed,session.claimClock ?? 0);
    if (!isTick(clock) || clock>=Number.MAX_SAFE_INTEGER-5*HZ-1) throw Error('Invalid claim confirmation clock.');
    return clock;
  }
  function beginClaims() {
    const claims=evidenceList(session.claims ?? [],100_000);
    let counter=session.claimCounter ?? 0;
    if (!isTick(counter)) throw Error('Invalid claim interval count.');
    const ids=new Set(claims.map(entry=>entry?.windowId));
    do {
      if (!isTick(++counter)) throw Error('Invalid claim interval count.');
    } while (ids.has('window-'+counter));
    for(let i=points.length-1;i>0;i--) {
      const a=points[i-1],b=points[i];
      if (b.tick<=a.tick || b.actor.steps<=a.actor.steps) continue;
      const opened=claimClock();
      const round={id:'window-'+counter,entity:'self',a,b,opened,deadline:opened+5*HZ};
      claimSlots(round);
      session.claimRound=round;session.claimCounter=counter;
      session.claims=claims;
      return round;
    }
    throw Error('The recording has no interval with an admitted movement step.');
  }
  function proposeClaim(author, variant) {
    if (!['self','proxy-a','proxy-b'].includes(author) || !['witness','contradiction'].includes(variant)) {
      throw Error('Choose a listed claimant and path type.');
    }
    const round=session.claimRound;
    if (!round) throw Error('Open a claim interval first.');
    compareSavedClaims();
    if (session.claims.length>=100_000) throw Error('The recording has reached its claim limit.');
    // Use only public endpoints to propose a path, never private retained inputs.
    const path=inspectSpan(round.a,round.b,new Map(),workBudget(),author!=='self');
    if(!path.ok) throw Error(path.reason);
    const candidate=path.witness;
    if(variant==='contradiction' && candidate.length) candidate[0].x=candidate[0].x===0?1:-candidate[0].x;
    const confirmedTick=Math.max(claimClock(),(session.claimClock ?? 0)+1);
    const entry={order:session.claims.length+1,confirmedTick,entity:round.entity,windowId:round.id,author,value:{candidate}};
    session.claims.push(entry);session.claimClock=confirmedTick;
    return entry;
  }
  function closeClaims() {
    if (!session.claimRound) throw Error('Open a claim interval first.');
    claimSlots(session.claimRound);
    const clock=Math.max(claimClock(),session.claimRound.deadline)+1;
    if (!isTick(clock)) throw Error('Invalid claim confirmation clock.');
    session.claimClock=clock;
  }
  return {lastTick,through,audit,inspect,compareSavedClaims,beginClaims,proposeClaim,closeClaims};
}
