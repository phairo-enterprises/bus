import {bonusRoute} from './bonus-route.js';
import {DEV_SPIRAL_LEVELS} from './dev-spiral-path.js';

export const bonusEntrance = DEV_SPIRAL_LEVELS[bonusRoute.chapters[0].board - 1].start;

export function atBonusEntrance(pose) {
  return Math.hypot(pose.x - bonusEntrance.x, pose.z - bonusEntrance.z) <= 44 &&
    Math.abs(pose.y - bonusEntrance.y) <= 42;
}

// The workshop starter and the playable gallery share these dimensions.
export const galleryLanding = {
  name: 'Portrait gallery · starter floor',
  parts: [
    {asset:'shape/box', x:0, y:0, z:0, turn:0, size:[174,18,116], color:0x678986},
    {asset:'shape/ramp', x:174, y:0, z:0, turn:0, size:[116,18,116], rise:[29,0], color:0xb2a177},
    {asset:'shape/box', x:290, y:29, z:0, turn:0, size:[174,18,116], color:0x8e7095}
  ]
};
