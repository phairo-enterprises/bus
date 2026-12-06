import {createNeutralIKRig} from './hollow-soul-assets/neutral-ik-rig.js';
import {createNeutralHoverBike} from './hollow-soul-assets/neutral-hover-bike.js';
import {accountPlateBody} from './plate-body-budget.js';

// The campaign room floors use eight plate units for one native unit.
const roomScale = 8;

export function createHollowSoulTraveler(THREE, attach) {
  let group, rig, bike, lastPose, budgetPose;
  function update(actor, view, zoom) {
    const pose = actor.hollowSoulTraveler;
    const eye = view === 'first' || (zoom >= 5 && ['follow','close','wide'].includes(view));
    if (!pose) {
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
    if(budgetPose!==pose){
      if(pose.travelerState)rig.group.userData.plateBodyBudget=accountPlateBody(rig.group,pose.travelerState);
      if(pose.bikeState)bike.group.userData.plateBodyBudget=accountPlateBody(bike.group,pose.bikeState);
      for(const other of pose.bodyStates??[]){
        if(other.id!==pose.travelerState?.id && other.id!==pose.bikeState?.id)
          accountPlateBody(other.component==='ride'?bike.group:rig.group,other);
      }
      budgetPose=pose;
    }
    if (!lastPose || pose.heading !== lastPose.heading || pose.seated !== lastPose.seated ||
        pose.seatHeading !== lastPose.seatHeading) {
      rig.update(pose);
      bike.group.visible = pose.seated;
      if (pose.seated) bike.group.rotation.y = pose.seatHeading;
      lastPose = {...pose};
    }
    group.position.set(actor.x, -actor.y, actor.z ?? 0);
    group.visible = !eye;
    return eye?null:group;
  }
  function dispose() {
    if (!group) return;
    if (group.parent) group.parent.remove(group);
    rig.dispose();
    bike.dispose();
    group = rig = bike = lastPose = budgetPose = null;
  }
  return {update, dispose};
}
