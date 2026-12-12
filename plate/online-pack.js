const PACK_PUBLICATION_SLOTS = 6;
const PACK_TICKS_PER_SLOT = 4;

function packPrediction(sample, slot) {
  const sampled = sample.sampledTick / PACK_TICKS_PER_SLOT, until = sample.untilTick / PACK_TICKS_PER_SLOT;
  const age = Math.max(0, Math.min(slot - sampled, PACK_PUBLICATION_SLOTS));
  const moving = Math.max(0, Math.min(age, until - sampled));
  return {
    x: sample.x + moving * sample.dx,
    y: Math.max(0, sample.y + age * sample.dy),
    z: sample.z + moving * sample.dz
  };
}

// Positions and velocities are integer millimetres. Both rank fields change
// independently of a pose. Indices refer to the previous reconstructed order.
const packDeltaFields=['x','y','z','dx','dy','dz','sampledTick','untilTick','rank','projectedRank'];
const packCursorPattern=/^[a-f0-9]{32}$/;

function packValidRanks(view, strawmen) {
  const size=view.population;
  if (!Number.isSafeInteger(size) || size<1 || size>100 ||
      !Array.isArray(view.racers) || 1+view.racers.length+strawmen.length!==size) return false;
  // Each validated rank is an integer from 1 through population. Physical
  // and projected order have independent occupancy, even for the same racer.
  const ids=new Set(), physical=new Uint8Array(size+1), projected=new Uint8Array(size+1);
  const rankOk=n=>Number.isSafeInteger(n) && n>=1 && n<=size;
  for (const participant of [view,...view.racers,...strawmen]) {
    if (!participant || !rankOk(participant.rank) || !rankOk(participant.projectedRank) ||
        physical[participant.rank] || projected[participant.projectedRank]) return false;
    physical[participant.rank]=1; projected[participant.projectedRank]=1;
    if (participant===view) continue;
    if (typeof participant.id!=='string' || !participant.id || typeof participant.name!=='string' ||
        !['front','middle','back'].includes(participant.band) || ids.has(participant.id)) return false;
    ids.add(participant.id);
  }
  return Number.isSafeInteger(view.tick) && view.tick>=0 &&
    ['front','middle','back'].includes(view.band) &&
    view.racers.every(s=>s.band===view.band) &&
    strawmen.every((s,i)=>s.band!==view.band && s.count===1 && (i===0 || strawmen[i-1].rank<s.rank) &&
      packDeltaFields.every(field=>Number.isSafeInteger(s[field])) &&
      s.sampledTick>=0 && s.untilTick>=s.sampledTick);
}

// A null result asks for a fresh full frame. Never mutate the last accepted
// observation while validating a response; a retry may still need its cursor.
export function applyPackDelta(previous, wire) {
  if (!wire || typeof wire!=='object') return null;
  const delta=wire.delta;
  if (!delta) return Array.isArray(wire.strawmen) && Array.isArray(wire.racers)?wire:null;
  if (delta.v!==1 || typeof delta.cursor!=='string' || !packCursorPattern.test(delta.cursor)) return null;
  if (delta.reset===true) return Array.isArray(wire.strawmen) && packValidRanks(wire,wire.strawmen)?wire:null;
  if (delta.reset!==false || !previous?.delta || !Array.isArray(previous.strawmen)) return null;
  if (delta.cursor===previous.delta.cursor) return previous;
  if (delta.base!==previous.delta.cursor || previous.band!==wire.band || wire.tick<previous.tick ||
      wire.population!==previous.population || !Array.isArray(delta.patches) ||
      delta.patches.length>previous.strawmen.length) return null;
  const next=previous.strawmen.slice(), seen=new Set();
  for (const patch of delta.patches) {
    if (!Array.isArray(patch)) return null;
    const [index,mask]=patch;
    if (!Number.isSafeInteger(index) || index<0 || index>=next.length || seen.has(index) ||
        !Number.isSafeInteger(mask) || mask<=0 || mask>=(1<<packDeltaFields.length)) return null;
    seen.add(index);
    const actor={...next[index]};
    let pos=2;
    for (let bit=0;bit<packDeltaFields.length;bit++) {
      if (!(mask & (1<<bit))) continue;
      const n=patch[pos++];
      if (!Number.isSafeInteger(n)) return null;
      actor[packDeltaFields[bit]]=n;
    }
    if (pos!==patch.length) return null;
    next[index]=actor;
  }
  next.sort((a,b)=>a.rank-b.rank);
  if (!packValidRanks(wire,next)) return null;
  return {...wire,strawmen:next};
}

export function displayPack(pack) {
  const slot = Math.floor(pack.tick / PACK_TICKS_PER_SLOT);
  const strawmen = pack.strawmen.map(proxy => ({...proxy,pose:packPrediction(proxy,slot)}));
  return {...pack,strawmen};
}
