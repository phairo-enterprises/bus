import {jungleRace} from './shared-jungle.js';
import {recoveredJungle} from './recovered-jungle.js';
import {sharedJungleGround} from './shared-jungle-ground.js';

// The same markers, contact surfaces and textures survive World tile changes.
const course=recoveredJungle(jungleRace);
export function sharedJungleWorld(hub){
  return sharedJungleGround(hub,course);
}
