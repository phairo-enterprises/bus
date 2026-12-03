import {createNeutralIKRig} from './hollow-soul-assets/neutral-ik-rig.js';
import {createNeutralHoverBike} from './hollow-soul-assets/neutral-hover-bike.js';

// The campaign room floors use eight plate units for one native unit.
const roomScale = 8;

export function createHollowSoulTraveler(THREE, attach) {
  let group, rig, bike, lastPose;
  function update(actor, view, zoom) {
    const pose = actor.hollowSoulTraveler;
    const eye = view === 'first' || (zoom >= 5 && ['follow','close','wide'].includes(view));
    if (!pose || eye) {
      if (group) group.visible = false;
      return null;
    }
    if (!group) {
      group = new THREE.Group();
      rig = createNeutralIKRig(THREE);
      bike = createNeutralHoverBike(THREE);
      group.add(rig.group, bike.group);
      group.scale.setScalar(roomScale);
      attach?.(group);
    }
    if (!lastPose || pose.heading !== lastPose.heading || pose.seated !== lastPose.seated ||
        pose.seatHeading !== lastPose.seatHeading) {
      rig.update(pose);
      bike.group.visible = pose.seated;
      if (pose.seated) bike.group.rotation.y = pose.seatHeading;
      lastPose = {...pose};
    }
    group.position.set(actor.x, -actor.y, actor.z ?? 0);
    group.visible = true;
    return group;
  }
  function dispose() {
    if (!group) return;
    if (group.parent) group.parent.remove(group);
    rig.dispose();
    bike.dispose();
    group = rig = bike = lastPose = null;
  }
  return {update, dispose};
}
