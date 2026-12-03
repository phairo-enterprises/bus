import {court} from './arcade-court.js';
import {unitsPerMetre as unit} from './community-geometry.js';

// Shared player positions are stored as signed, integral millimetres.
export const WORLD_COORDINATE_LIMIT = 1_000_000_000;

// The public World's Fastest map uses metres, increasing height upward.
// Anchor its Dev Spiral just past the cabinet court in the same simulation.
const origin = {x:600, z:320};
export function worldToPlate(x, y, z) {
  return {x:origin.x+x*unit, y:court.floor-y*unit, z:origin.z+z*unit};
}
export function plateToWorld(x, y, z) {
  return {x:(x-origin.x)/unit, y:(court.floor-y)/unit, z:(z-origin.z)/unit};
}
