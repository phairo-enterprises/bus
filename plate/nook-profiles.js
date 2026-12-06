// Bed widths are multiples of the surveyed lane. Speeds are horizontal
// simulation pixels per tick. Turn loss applies to kinetic energy, scaled
// by the change in direction, with no loss at a straight weld.
export const nookProfiles={
  prism:{turnWidth:.10,catchWidth:1.22,topSpeed:12,turnLoss:.38,releaseSpeed:2.3,
    sections:['ramp','bridge','tunnel','ramp']},
  foundry:{turnWidth:.07,catchWidth:1.18,topSpeed:11,turnLoss:.51,releaseSpeed:1.9,
    sections:['bridge','tunnel','bridge','ramp']},
  signal:{turnWidth:.09,catchWidth:1.24,topSpeed:12.5,turnLoss:.30,releaseSpeed:2.5,
    sections:['tunnel','ramp','tunnel','bridge']},
  garden:{turnWidth:.13,catchWidth:1.35,topSpeed:9,turnLoss:.65,releaseSpeed:1.5,
    sections:['ramp','tunnel','ramp','bridge']},
  switchback:{turnWidth:.20,catchWidth:1.30,topSpeed:10.5,turnLoss:.60,releaseSpeed:1.7,
    sections:['ramp','bridge','ramp','ramp']},
  ribbon:{turnWidth:.16,catchWidth:1.27,topSpeed:13,turnLoss:.22,releaseSpeed:2.8,
    sections:['bridge','ramp','ramp','tunnel']}
};
