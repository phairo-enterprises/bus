import {CAR_MODEL} from './world/car-movement.mjs';
import {carReplayLimits, replayCarTape} from './world/car-tape.mjs';
export {carReplayLimits, replayCarTape};

// The SpacetimeDB sender is the primary key. A replay has no access to world
// seats, game progression or currency. Only the seed and controls persist.
export function carReplay(tx, expectedRevision, payload) {
  const table = tx.db.worldCarReplay;
  const previous = table.owner.find(tx.sender);
  const revision = previous?.revision ?? 0n;
  const current = revision.toString();
  if (payload === '') return {revision:current, tape:previous ? JSON.parse(previous.tape) : null};
  if (typeof payload !== 'string') return {status:400, error:'Car replay must be JSON text.'};
  if (payload.length > carReplayLimits.bytes || new TextEncoder().encode(payload).byteLength > carReplayLimits.bytes)
    return {status:413, error:'Car replay exceeds its byte budget.'};

  // Only the immediately preceding revision can be a lost acknowledgement.
  if (expectedRevision !== current &&
      !(previous && expectedRevision === (revision - 1n).toString()))
    return {status:409, conflict:true, revision:current};

  let receipt, encoded;
  try {
    const tape = JSON.parse(payload);
    receipt = replayCarTape(tape);
    // Persist the validated values. The transport may contain whitespace,
    // alternate key order, or shadowed JSON members discarded by the parser.
    const seed = Object.fromEntries(Object.keys(tape.seed).sort().map(k => [k, tape.seed[k]]));
    encoded = JSON.stringify({model:CAR_MODEL, seed, runs:tape.runs});
  } catch (error) {
    return {status:400, error:error.message};
  }
  if (previous?.tape === encoded) return {revision:current, ...receipt};
  if (expectedRevision !== current) return {status:409, conflict:true, revision:current};
  const row = {owner:tx.sender, revision:revision + 1n, tape:encoded};
  if (previous) table.owner.update(row);
  else table.insert(row);
  return {revision:row.revision.toString(), ...receipt};
}
