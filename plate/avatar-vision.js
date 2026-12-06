// Positions are metres, heading is radians clockwise from +z, and time is seconds.
// The caller provides observing bodies independently of the display camera.
export const SCOPE_HALF_ANGLE = 0.34;
export const AVATAR_HALF_ANGLE = Math.PI / 2;

// The world renderers classify a single observer at a time. A panoramic
// observer accepts every bearing, so only range and elevation matter.
export function observedDistance(target, body) {
  if (!body || !Number.isFinite(body.heading)) return Infinity;
  const dx = target.x - body.x, dz = target.z - body.z;
  const radius = Math.hypot(dx, dz);
  const halfAngle = body.halfAngle ?? AVATAR_HALF_ANGLE;
  if (radius > 0 && halfAngle !== Math.PI) {
    const forward = dx * Math.sin(body.heading) + dz * Math.cos(body.heading);
    if (forward + 1e-9 < radius * Math.cos(halfAngle)) return Infinity;
  }
  const distance = Math.hypot(radius, (target.y ?? 0) - (body.y ?? 0));
  return Number.isFinite(distance) && distance <= (body.range ?? Infinity) ? distance : Infinity;
}

export function createAvatarVision({retentionSeconds = 2} = {}) {
  const seen = new Map();
  function observe(key, target, observers, seconds) {
    let nearest = Infinity;
    for (const body of observers) nearest = Math.min(nearest, observedDistance(target,body));
    if (nearest < Infinity) {
      if (retentionSeconds > 0) seen.set(key, {seconds, distance:nearest});
      return {visible:true, current:true, distance:nearest, alpha:1};
    }
    const previous = seen.get(key);
    const age = previous ? seconds - previous.seconds : Infinity;
    if (previous && age >= 0 && age < retentionSeconds) {
      return {visible:true, current:false, distance:previous.distance, alpha:1-age/retentionSeconds};
    }
    seen.delete(key);
    return {visible:false, current:false, distance:Infinity, alpha:0};
  }
  return {observe, clear:() => seen.clear()};
}
