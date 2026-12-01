// Positions are metres, heading is radians clockwise from +z, and time is seconds.
// The caller provides observing bodies independently of the display camera.
export const SCOPE_HALF_ANGLE = 0.34;
export const AVATAR_HALF_ANGLE = Math.PI / 2;

export function createAvatarVision({retentionSeconds = 2} = {}) {
  const seen = new Map();
  function observe(key, target, observers, seconds) {
    let nearest = Infinity;
    for (const body of observers) {
      if (!body || !Number.isFinite(body.heading)) continue;
      const dx = target.x - body.x, dz = target.z - body.z;
      const dy = (target.y ?? 0) - (body.y ?? 0);
      const radius = Math.hypot(dx, dz);
      const forward = dx * Math.sin(body.heading) + dz * Math.cos(body.heading);
      const halfAngle = body.halfAngle ?? AVATAR_HALF_ANGLE;
      if (radius > 0 && forward + 1e-9 < radius * Math.cos(halfAngle)) continue;
      const distance = Math.hypot(radius, dy);
      if (Number.isFinite(distance) && distance <= (body.range ?? Infinity)) nearest = Math.min(nearest, distance);
    }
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
