// One tick is 1/120 second. At 0.5 Hz it takes all 240 phase units
// to admit one shared step. The phase survives rate and viewpoint changes.
const phaseUnits = 240;
const breakTicks = 4 * 120;

export function createLocalCadence() {
  let phase = 0, remainingBoost = 0, shared = false, boosted = false;

  function advance(rate) {
    const increment = rate * 2;
    if (!Number.isInteger(increment) || increment < 1 || increment > phaseUnits)
      throw new RangeError('Cadence must be a half-integer from 0.5 through 120 Hz.');
    phase += increment;
    shared = phase >= phaseUnits;
    if (shared) phase -= phaseUnits;
    boosted = remainingBoost > 0;
    if (boosted) remainingBoost--;
    return shared || boosted;
  }

  function restore(savedPhase = 0, savedBoost = 0) {
    phase = Number.isSafeInteger(savedPhase) && savedPhase >= 0 && savedPhase < phaseUnits ? savedPhase : 0;
    remainingBoost = Number.isSafeInteger(savedBoost) ? Math.max(0, Math.min(breakTicks, savedBoost)) : 0;
    shared = boosted = false;
  }

  return {advance, restore, boost() { remainingBoost = breakTicks; },
    get phase() { return phase; }, get remainingBoost() { return remainingBoost; },
    get shared() { return shared; }, get boosted() { return boosted; }};
}
