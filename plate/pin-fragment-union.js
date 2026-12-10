const axes = ['wx', 'wy', 'wz'];
const projections = [['wy', 'wz'], ['wz', 'wx'], ['wx', 'wy']];
const roundoff = 8 * Number.EPSILON;

function interpolate(a, b, t) {
  if (t === 0) return a;
  if (t === 1) return b;
  const vertex = {};
  for (const axis of axes) vertex[axis] = a[axis] + t * (b[axis] - a[axis]);
  for (const axis of ['u', 'v']) {
    if (a[axis] !== undefined && b[axis] !== undefined) {
      vertex[axis] = a[axis] + t * (b[axis] - a[axis]);
    }
  }
  return vertex;
}

function appendLine(accepted, segment) {
  const [a, b] = segment;
  const axis = axes.reduce((best, axis) =>
    Math.abs(b[axis] - a[axis]) > Math.abs(b[best] - a[best]) ? axis : best);
  const length = b[axis] - a[axis];
  if (length === 0) return;
  const covered = accepted.map(([p, q]) => {
    const start = (p[axis] - a[axis]) / length;
    const end = (q[axis] - a[axis]) / length;
    return [Math.min(start, end), Math.max(start, end)];
  }).sort((left, right) => left[0] - right[0]);

  let cursor = 0;
  for (const [start, end] of covered) {
    if (end <= cursor || start >= 1) continue;
    if (start > cursor + roundoff) {
      accepted.push([interpolate(a, b, cursor), interpolate(a, b, start)]);
    }
    cursor = Math.max(cursor, end);
    if (cursor >= 1 - roundoff) return;
  }
  accepted.push([interpolate(a, b, cursor), b]);
}

// A fan about a surface vertex avoids large origin-dependent products.
// Return zero when roundoff can explain the entire signed area.
function signedArea(polygon, [x, y]) {
  const origin = polygon[0];
  let area = 0, magnitude = 0;
  for (let i = 2; i < polygon.length; i++) {
    const a = polygon[i - 1], b = polygon[i];
    const left = (a[x] - origin[x]) * (b[y] - origin[y]);
    const right = (a[y] - origin[y]) * (b[x] - origin[x]);
    area += left - right;
    magnitude += Math.abs(left) + Math.abs(right);
  }
  return Math.abs(area) <= magnitude * roundoff ? 0 : area;
}

function splitPolygon(piece, distances) {
  const inside = [], outside = [];
  for (let i = 0; i < piece.length; i++) {
    const j = (i + 1) % piece.length;
    const p = piece[i], d = distances[i], next = distances[j];
    if (d >= 0) inside.push(p);
    if (d <= 0) outside.push(p);
    if ((d < 0 && next > 0) || (d > 0 && next < 0)) {
      const hit = interpolate(p, piece[j], d / (d - next));
      inside.push(hit);
      outside.push(hit);
    }
  }
  return {inside, outside};
}

// Subtract one convex covered polygon. A piece outside any edge is final.
// If a later edge proves the intersection empty, keep the original intact.
function subtractPolygon(fragment, cover, projection) {
  const [x, y] = projection;
  const winding = Math.sign(signedArea(cover, projection));
  if (!winding) return [fragment];
  const uncovered = [];
  let remaining = fragment;
  for (let i = 0; i < cover.length; i++) {
    const a = cover[i], b = cover[(i + 1) % cover.length];
    const dx = b[x] - a[x], dy = b[y] - a[y];
    if (dx === 0 && dy === 0) continue;
    const distances = remaining.map(p => {
      const left = dx * (p[y] - a[y]), right = dy * (p[x] - a[x]);
      // Independent clips of the same edge can differ by a world-coordinate ULP.
      const error = roundoff * (Math.abs(left) + Math.abs(right)) + Number.EPSILON *
        (Math.abs(dx) * Math.max(Math.abs(p[y]), Math.abs(a[y])) +
         Math.abs(dy) * Math.max(Math.abs(p[x]), Math.abs(a[x])));
      return Math.abs(left - right) <= error ? 0 : winding * (left - right);
    });
    if (distances.every(d => d <= 0)) return [fragment];
    if (distances.every(d => d >= 0)) continue;
    const {inside, outside} = splitPolygon(remaining, distances);
    if (!signedArea(inside, projection)) return [fragment];
    if (signedArea(outside, projection)) uncovered.push(outside);
    remaining = inside;
  }
  return uncovered;
}

// Each list belongs to one source primitive. Earlier views retain priority.
// Polygon subtraction uses the largest projected area of the source fragment.
export function appendUncovered(accepted, fragment) {
  if (fragment.length < 2) return;
  if (fragment.length === 2) {
    appendLine(accepted, fragment);
    return;
  }
  let projection, maxArea = 0;
  for (const plane of projections) {
    const area = Math.abs(signedArea(fragment, plane));
    if (area > maxArea) {
      maxArea = area;
      projection = plane;
    }
  }
  if (!projection) return;
  let pieces = [fragment];
  for (const cover of accepted) {
    pieces = pieces.flatMap(piece => subtractPolygon(piece, cover, projection));
    if (!pieces.length) return;
  }
  for (const piece of pieces) accepted.push(piece);
}
