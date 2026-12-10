import {avatarCrownHeight} from './plate-camera.js';

// Reach is measured from the pin eye in authored plate units.
export const PIN_REACH_MIN = avatarCrownHeight / 4;
export const PIN_REACH_DEFAULT = 3 * avatarCrownHeight;
export const PIN_REACH_MAX = 16 * avatarCrownHeight;
export const LOCAL_PIN_REACH = 2 * avatarCrownHeight;
export const LOCAL_PIN_OPACITY = .05;

export function pinReachLimit(map) {
  const span = Math.max(map?.width || 0, map?.room?.width || 0, map?.room?.depth || 0);
  // A full 360-degree pin is shorter across than the map's longest known axis.
  return span > 0 ? Math.min(PIN_REACH_MAX, span * .45) : PIN_REACH_MAX;
}
