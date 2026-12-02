import { PACK_PUBLICATION_SLOTS, PACK_TICKS_PER_SLOT, packPrediction } from './pack-pose.mjs';
import {PACK_BODY_WIDTH,packClaimsContact} from '../../../plate/pack-contact.js';

// The existing Jungle trial and its race ranking use one set of gates (mm).
export const PACK_RACE_GATES = [{x:-2000,z:4000},{x:2000,z:8000},{x:0,z:12000}];
const packBands = ['front','middle','back'];
const packTickHz = 120, packTicksPerSlot = PACK_TICKS_PER_SLOT;
// Each lane publishes a pose and a bounded velocity 5 times per second.
// Stagger the three publications across the 30 Hz movement clock.
const packPeriod = PACK_PUBLICATION_SLOTS, packPhase = {front:0,middle:2,back:4};
const packHoldTicks = 350*packTickHz/1000;

export function packParticipant(seat) {
  return seat.app.room==='rat' && seat.app.matchKind==='regular';
}

function packSlot(seat) {
  return Math.floor((seat.epochTick+seat.tick)/packTicksPerSlot);
}

function packSample(seat, slot, dx=0, dy=0, dz=0) {
  const {x,y,z}=seat.actor;
  return {slot,x,y,z,dx,dy,dz,gate:seat.app.gate,
    until:Math.max(slot,Math.floor((seat.epochTick+seat.heldUntil)/packTicksPerSlot))};
}

export function packEnroll(seat, seats) {
  const load={front:0,middle:0,back:0};
  for (const other of seats) {
    if (other!==seat && packParticipant(other) && other.packRace) load[other.packRace.band]++;
  }
  const band=packBands.reduce((best,lane)=>load[lane]<load[best]?lane:best);
  seat.packEntries=(seat.packEntries??0)+1;
  seat.packRace={band,sample:packSample(seat,packSlot(seat)),contacts:0,rollbacks:0,
    entry:seat.packEntries,enteredSlot:packSlot(seat)};
}

export function placePackRacer(seat, seats) {
  if (!packParticipant(seat)) return;
  const occupied=seats.filter(other=>other.id!==seat.id && packParticipant(other));
  // The original first entrance remains at (0,0). Add starting grid places as
  // real seats arrive, testing actual bodies so late joins can use vacant slots.
  for (let slot=0;;slot++) {
    const col=slot%7, x=(col%2===1?1:-1)*Math.ceil(col/2)*420 || 0;
    const z=-Math.floor(slot/7)*420 || 0;
    if (occupied.some(other=>(other.actor.x-x)**2+(other.actor.z-z)**2<PACK_BODY_WIDTH**2)) continue;
    Object.assign(seat.actor,{x,z});
    break;
  }
  packEnroll(seat,seats);
}

const packReceiptWindowMs=200;
const packHistorySamples=12;

function packPublish(seat, slot, dx=0, dy=0, dz=0) {
  const data=seat.packRace;
  if (data.sample.slot<slot) {
    const history=data.history??=[];
    history.push(data.sample);
    if (history.length>packHistorySamples) history.shift();
  }
  data.sample=packSample(seat,slot,dx,dy,dz);
}

function packSampleBefore(data, slot) {
  const sample=packObservationBefore(data,slot);
  // An offline peer's last sighting cannot create a standing collision wall.
  return sample && slot-sample.slot<=2*packPeriod ? sample : null;
}

function packObservationBefore(data, slot) {
  return data.sample.slot<slot?data.sample:data.history?.findLast(s=>s.slot<slot);
}

// Controls admitted while two owners are comparing a contact only become
// eligible on the next movement slot after their server receipt.
export function recordPackInput(seat, command, wallTime) {
  const data=seat.packRace;
  if (!data || !packParticipant(seat)) return;
  const receivedTick=Math.floor(wallTime*packTickHz/1000);
  const slot=Math.max(packSlot(seat),Math.floor(receivedTick/packTicksPerSlot))+1;
  const controls=data.controls??={queue:[],x:0,z:0,until:0};
  const previous=controls.queue.at(-1);
  const next={slot,x:command.x,z:command.z,jump:command.jump===true,until:receivedTick+packHoldTicks};
  if (previous?.slot===slot) {
    next.jump ||= previous.jump;
    controls.queue[controls.queue.length-1]=next;
  } else controls.queue.push(next);
}

function packInputAt(seat,slot) {
  const controls=seat.packRace.controls;
  if (!controls) return {held:{...seat.held},heldUntil:seat.heldUntil,pendingJump:seat.pendingJump};
  let jump=false;
  while (controls.queue.length && controls.queue[0].slot<=slot) {
    const next=controls.queue.shift();
    controls.x=next.x; controls.z=next.z; controls.until=next.until;
    jump ||= next.jump;
  }
  return {held:{x:controls.x,z:controls.z},heldUntil:controls.until-seat.epochTick,pendingJump:jump};
}

function packRemoteObservations(racers, band) {
  // While a pack advances, another owner's published motion cannot change.
  // Cache only this advance's observations within the retained history span.
  const cache = new Map();
  const limit = packPeriod * (packHistorySamples + 2);
  return slot => {
    if (cache.has(slot)) return cache.get(slot);
    const observations = [];
    for (const other of racers) {
      const remote = other.packRace;
      if (!remote || remote.band === band || remote.enteredSlot >= slot) continue;
      const sample = packSampleBefore(remote, slot);
      if (!sample || sample.gate === PACK_RACE_GATES.length) continue;
      observations.push({id:other.id, slot:sample.slot,
        before:packPrediction(sample,slot-1), after:packPrediction(sample,slot)});
    }
    if (cache.size === limit) cache.delete(cache.keys().next().value);
    cache.set(slot, observations);
    return observations;
  };
}

function packProposal(seat, observationsAt, slot, wallTime, advanceSeat) {
  const tickTime=Math.ceil(slot*packTicksPerSlot*1000/packTickHz);
  const input=packInputAt(seat,slot);
  const body={...seat,...input,actor:{...seat.actor},app:{...seat.app,racing:false}};
  advanceSeat(body,tickTime);
  const claims=[];
  if (seat.app.racing) {
    for (const other of observationsAt(slot)) {
      // A contact requires the two resulting horizontal poses to be less
      // than one body width apart. Reject distant proxies before checking receipts.
      if (Math.abs(body.actor.x-other.after.x)>=PACK_BODY_WIDTH ||
          Math.abs(body.actor.z-other.after.z)>=PACK_BODY_WIDTH) continue;
      if (seat.packRace.unavailable?.some(entry=>entry.id===other.id && entry.slot>=other.slot)) continue;
      if (packClaimsContact(seat.actor,body.actor,other.before,other.after)) claims.push(other.id);
    }
  }
  return {slot,claims,openedAt:wallTime,seq:seat.lastSeq,input};
}

function packOwnerResolution(seat, racers, proposal, wallTime) {
  const accepted=[], declined=[], timedOut=[];
  for (const id of proposal.claims) {
    const target=racers.find(other=>other.id===id);
    const remote=target?.packRace;
    const confirmed=proposal.receipts?.includes(id);
    const reciprocal=remote?.pending?.slot===proposal.slot && remote.pending.claims.includes(seat.id);
    if (confirmed || reciprocal) { accepted.push(id); continue; }
    const resolved= !remote || packSlot(target)>=proposal.slot || remote.pending?.slot===proposal.slot;
    if (resolved) declined.push(id);
    else if (wallTime-proposal.openedAt>=packReceiptWindowMs) {
      declined.push(id); timedOut.push({id,slot:remote.sample.slot});
    }
  }
  // Keep the claimant's input and pre-contact body intact until all of its
  // competing contacts have receipts or the bounded response window expires.
  return accepted.length+declined.length===proposal.claims.length?{accepted,declined,timedOut}:null;
}

function packCommitOwnerSlot(seat, racers, proposal, resolution, advanceSeat) {
  const data=seat.packRace, {slot,input}=proposal;
  const current={held:seat.held,heldUntil:seat.heldUntil,pendingJump:seat.pendingJump};
  const old={x:seat.actor.x,y:seat.actor.y,z:seat.actor.z};
  Object.assign(seat,input);
  if (resolution.accepted.length) seat.held={x:0,z:0};
  advanceSeat(seat,Math.ceil(slot*packTicksPerSlot*1000/packTickHz));
  if (slot%packPeriod===packPhase[data.band])
    packPublish(seat,slot,seat.actor.x-old.x,seat.actor.y-old.y,seat.actor.z-old.z);
  seat.held=current.held;
  seat.heldUntil=current.heldUntil;
  if (seat.lastSeq!==proposal.seq) seat.pendingJump=current.pendingJump;
  data.contacts+=resolution.accepted.length;
  data.rollbacks+=resolution.declined.length;
  if (data.unavailable || resolution.timedOut.length) {
    data.unavailable=(data.unavailable??[]).filter(entry=>{
      const other=racers.find(s=>s.id===entry.id);
      return other?.packRace?.sample.slot<=entry.slot;
    }).concat(resolution.timedOut);
  }
  // Delivery and the owner's motion commit in one transaction. This mailbox
  // belongs to one already-submitted observation at this exact tick. A
  // returning owner still receives the affirmative decision if its partner
  // has left, re-entered the race, or changed servers in the meantime.
  for (const id of resolution.accepted) {
    const partner=racers.find(s=>s.id===id)?.packRace?.pending;
    if (partner?.slot!==slot || !partner.claims.includes(seat.id)) continue;
    const receipts=partner.receipts??=[];
    if (!receipts.includes(seat.id)) receipts.push(seat.id);
  }
  delete data.pending;
}

// A stationary racer can still claim contact when another owner's moving
// proxy crosses it. Retained samples are the complete set of possible such
// crossings. Beyond six slots each prediction holds its position.
function packRemoteMotion(racers, band) {
  const ranges=[];
  for (const racer of racers) {
    const data=racer.packRace;
    if (!data || data.band===band) continue;
    for (const s of [...(data.history??[]),data.sample]) {
      if (s.gate<PACK_RACE_GATES.length && (s.dx || s.dy || s.dz))
        ranges.push({from:s.slot+1,to:s.slot+packPeriod});
    }
  }
  ranges.sort((a,b)=>a.from-b.from);
  const merged=[];
  for (const range of ranges) {
    const last=merged.at(-1);
    if (last && range.from<=last.to+1) last.to=Math.max(last.to,range.to);
    else merged.push(range);
  }
  return merged;
}

function packIdleEnd(seat, first, last, remoteMotion) {
  const controls=seat.packRace.controls;
  if (seat.actor.y!==0 || seat.actor.vy!==0 || (!controls && seat.pendingJump)) return first-1;
  // The original authority still evaluates gates during a held neutral input.
  const until=controls?.until??(seat.epochTick+seat.heldUntil);
  if (until>=first*packTicksPerSlot) return first-1;
  const nextInput=controls?.queue[0];
  if (nextInput) last=Math.min(last,nextInput.slot-1);
  if (seat.app.racing) {
    const motion=remoteMotion().find(range=>range.to>=first);
    if (motion) last=Math.min(last,motion.from-1);
  }
  return last;
}

function packAdvanceIdle(seat,racers,first,last,advanceSeat) {
  const data=seat.packRace, phase=packPhase[data.band];
  const deadline=seat.heldUntil;
  if (data.controls) seat.heldUntil=data.controls.until-seat.epochTick;
  seat.pendingJump=false;
  advanceSeat(seat,Math.ceil(last*packTicksPerSlot*1000/packTickHz));
  // Retain precisely the same last twelve exports and current sample as a slot
  // walk. Older samples would have been evicted by these thirteen publications.
  const finalPublish=last-(last-phase+packPeriod)%packPeriod;
  const firstPublish=first+((phase-first)%packPeriod+packPeriod)%packPeriod;
  for (let tick=Math.max(firstPublish,finalPublish-packHistorySamples*packPeriod);
       tick<=finalPublish;tick+=packPeriod) packPublish(seat,tick);
  seat.heldUntil=deadline;
  if (data.unavailable?.length) {
    data.unavailable=data.unavailable.filter(entry=>{
      const other=racers.find(s=>s.id===entry.id);
      return other?.packRace?.sample.slot<=entry.slot;
    });
  }
}

function advanceOwnedPack(racers,now,advanceSeat,band) {
  if (!packBands.includes(band)) throw Error('Unknown racing authority');
  const observationsAt=packRemoteObservations(racers,band);
  const targetTick=Math.floor(now*packTickHz/1000);
  const targetSlot=Math.floor(targetTick/packTicksPerSlot);
  let motionRanges;
  const remoteMotion=()=>motionRanges??=packRemoteMotion(racers,band);
  let changed=false;
  for (const seat of racers) {
    const data=seat.packRace;
    if (data?.band!==band) continue;
    while (packSlot(seat)<targetSlot) {
      const slot=packSlot(seat)+1;
      if (!data.pending) {
        if (targetSlot-slot>=packPeriod) {
          const last=packIdleEnd(seat,slot,targetSlot,remoteMotion);
          if (last>=slot+packPeriod) {
            packAdvanceIdle(seat,racers,slot,last,advanceSeat);
            changed=true;
            continue;
          }
        }
        data.pending=packProposal(seat,observationsAt,slot,now,advanceSeat);
        changed=true;
      }
      const resolution=packOwnerResolution(seat,racers,data.pending,now);
      if (!resolution) break;
      packCommitOwnerSlot(seat,racers,data.pending,resolution,advanceSeat);
      changed=true;
    }
    if (!data.pending && targetTick>seat.epochTick+seat.tick) {
      // The remainder is shorter than one movement slot.
      advanceSeat(seat,now);
      changed=true;
    }
  }
  return changed;
}

function packAdvanceSlot(racers, slot, advanceSeat) {
  const now=Math.ceil(slot*packTicksPerSlot*1000/packTickHz);
  const previous=new Map(), proposed=new Map(), blocked=new Set();
  for (const seat of racers) {
    previous.set(seat,{x:seat.actor.x,y:seat.actor.y,z:seat.actor.z});
    if (packSlot(seat)>=slot || !seat.app.racing) continue;
    // Run the existing movement model on a transient pose. Gate, finish and
    // ownership side effects are evaluated once, after contact reconciliation.
    const candidate={...seat,actor:{...seat.actor},app:{...seat.app,racing:false}};
    advanceSeat(candidate,now);
    proposed.set(seat,candidate.actor);
  }
  for (let i=0;i<racers.length;i++) {
    const a=racers[i];
    if (!proposed.has(a)) continue;
    for (let j=i+1;j<racers.length;j++) {
      const b=racers[j];
      if (!proposed.has(b) || a.packRace.band===b.packRace.band) continue;
      const fromA=b.packRace.sample, fromB=a.packRace.sample;
      const aHits=packClaimsContact(previous.get(a),proposed.get(a),
        packPrediction(fromA,slot-1),packPrediction(fromA,slot));
      const bHits=packClaimsContact(previous.get(b),proposed.get(b),
        packPrediction(fromB,slot-1),packPrediction(fromB,slot));
      if (aHits && bHits) {
        blocked.add(a); blocked.add(b);
        a.packRace.contacts++; b.packRace.contacts++;
      } else if (aHits || bHits) {
        // A local bump against a remote proxy was provisional. The other
        // authority saw no matching contact, so discard that bump and replay
        // the untouched input from the pre-slot state during the commit below.
        (aHits?a:b).packRace.rollbacks++;
      }
    }
  }
  for (const seat of racers) {
    if (packSlot(seat)>=slot) continue;
    const held=seat.held;
    if (blocked.has(seat)) seat.held={x:0,z:0};
    advanceSeat(seat,now);
    seat.held=held;
    const data=seat.packRace;
    if (slot%packPeriod!==packPhase[data.band]) continue;
    const old=previous.get(seat), actor=seat.actor;
    data.sample=packSample(seat,slot,actor.x-old.x,actor.y-old.y,actor.z-old.z);
  }
}

// The handler advances all regular racers inside the same room transaction.
// Packed predictions and pending collisions are derived from server receipts;
// clients send no clocks, actor locations, ranks or collision claims.
export function advancePackRace(seats, now, advanceSeat, band) {
  const racers=seats.filter(packParticipant);
  if (!racers.length) return false;
  if (band) return advanceOwnedPack(racers,now,advanceSeat,band);
  const targetTick=Math.floor(now*packTickHz/1000);
  const targetSlot=Math.floor(targetTick/packTicksPerSlot);
  let changed=false;
  for (const seat of racers) {
    if (!seat.packRace) { packEnroll(seat,racers); changed=true; }
    if (targetTick>seat.epochTick+seat.tick) changed=true;
  }
  if (!changed) return false;
  const firstSlot=Math.min(...racers.map(packSlot))+1;
  for (let slot=firstSlot;slot<=targetSlot;slot++) {
    const moving=racers.some(s=>s.actor.y!==0 || s.actor.vy!==0 || s.pendingJump ||
      ((s.held.x || s.held.z) && s.heldUntil>s.tick));
    if (!moving) {
      // No input, airborne body or causal contact remains. Idle spans can be
      // skipped while preserving the exact publication phase of each lane.
      for (const s of racers) {
        const data=s.packRace, phase=packPhase[data.band];
        const latest=targetSlot-((targetSlot-phase)%packPeriod+packPeriod)%packPeriod;
        if (latest>=slot && latest>data.sample.slot && latest>=packSlot(s))
          data.sample=packSample(s,latest);
      }
      break;
    }
    packAdvanceSlot(racers,slot,advanceSeat);
  }
  for (const s of racers) advanceSeat(s,now);
  return true;
}

export function packProgress(seat, actor, gate) {
  const target=PACK_RACE_GATES[gate];
  const dx=target?BigInt(actor.x-target.x):0n;
  const dz=target?BigInt(actor.z-target.z):0n;
  const distance=dx*dx+dz*dz;
  const finish=seat.app.results.findLast(entry=>entry.kind==='regular')?.tick;
  return {id:seat.id,gate,distance,finishTick:finish===undefined?Infinity:seat.epochTick+finish};
}

function packOrder(a,b) {
  if (a.gate!==b.gate) return b.gate-a.gate;
  if (a.gate===PACK_RACE_GATES.length && a.finishTick!==b.finishTick)
    return a.finishTick<b.finishTick?-1:1;
  if (a.distance!==b.distance) return a.distance<b.distance?-1:1;
  return a.id<b.id?-1:a.id>b.id?1:0;
}

export function packRanks(entries) {
  return new Map(entries.sort(packOrder).map((entry,i)=>[entry.id,i+1]));
}

export function packRaceView(seat, seats) {
  if (!packParticipant(seat) || !seat.packRace) return null;
  const population=seats.filter(s=>packParticipant(s) && s.packRace);
  const ranks=packRanks(population.map(s=>packProgress(s,s.actor,s.app.gate)));
  const observations=new Map();
  const projectedRanks=packRanks(population.map(other=>{
    if (other.packRace.band===seat.packRace.band) return packProgress(other,other.actor,other.app.gate);
    // If a peer joined after the viewer's tick or retained history begins
    // later, show its earliest known pose. The recorded sample tick prevents
    // extrapolation backwards. A future sample cannot validate a contact.
    const remote=other.packRace;
    const sample=packObservationBefore(remote,packSlot(seat)+1)??remote.history?.[0]??remote.sample;
    observations.set(other.id,sample);
    const proxy=packPrediction(sample,packSlot(seat));
    return packProgress(other,proxy,sample.gate);
  }));
  const racers=[], strawmen=[];
  for (const s of population) {
    if (s.id===seat.id) continue;
    const band=s.packRace.band;
    const identity={id:s.id,name:s.displayName,band,rank:ranks.get(s.id),projectedRank:projectedRanks.get(s.id)};
    if (band===seat.packRace.band) {
      const {x,y,z}=s.actor;
      racers.push({...identity,x,y,z});
    } else {
      const {x,y,z,dx,dy,dz,slot,until}=observations.get(s.id);
      strawmen.push({...identity,x,y,z,dx,dy,dz,count:1,sampledTick:slot*packTicksPerSlot,
        untilTick:until*packTicksPerSlot});
    }
  }
  racers.sort((a,b)=>a.rank-b.rank);
  strawmen.sort((a,b)=>a.rank-b.rank);
  return {population:population.length,band:seat.packRace.band,rank:ranks.get(seat.id),projectedRank:projectedRanks.get(seat.id),
    tick:seat.epochTick+seat.tick,contactCount:seat.packRace.contacts,
    rollbackCount:seat.packRace.rollbacks,racers,strawmen};
}
