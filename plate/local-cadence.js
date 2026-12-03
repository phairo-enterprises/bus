// One tick is 1/120 second. At 0.5 Hz it takes all 240 phase units
// to admit one shared step. The phase survives rate and viewpoint changes.
const phaseUnits = 240;
const breakTicks = 4 * 120;
export const sharedRates=[120,60,30,20,10,5,1,.5];
export const localLinks=['auto','internet','wifi-peer','local'];
export const destinationLoads=['open','crowded','turn','closed'];

// Classic local transport models use planar metres on the existing World map.
// The result determines actor admissions; neither rendering nor an actual link is throttled.
export function localConditions(link,requested,load,room,x,z){
  const xMm=Math.round(x*1000),zMm=Math.round(z*1000);
  const peer=room==='world' && (xMm-7000)**2+(zMm-5000)**2<=3100**2;
  const transport=link==='auto'?(peer?'wifi-peer':'internet'):link;
  const area=room==='cloud'?'turn':
    room==='world' && xMm*xMm+(zMm-10000)**2<=6000**2?load:'open';
  const normal=transport==='internet'?30:120;
  const cap=area==='turn'||area==='closed' ? 0.5 : area==='crowded' ? 5 : 120;
  return {transport,area,hz:Math.min(requested==='auto'?normal:Number(requested),cap)};
}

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
