// Samples and their input deadline use the 30 Hz movement clock.
export const PACK_PUBLICATION_SLOTS = 6;
export const PACK_TICKS_PER_SLOT = 4;

export function packPrediction(sample, slot) {
  const age = Math.max(0, Math.min(slot - sample.slot, PACK_PUBLICATION_SLOTS));
  const moving = Math.max(0, Math.min(age, sample.until - sample.slot));
  return {
    x: sample.x + moving * sample.dx,
    y: Math.max(0, sample.y + age * sample.dy),
    z: sample.z + moving * sample.dz
  };
}
