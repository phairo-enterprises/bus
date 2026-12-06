import {RETURN_REPAIR_ANCHORS} from '../../experiments/object-local-motion/return-repair-data.mjs';
import {FINAL_RELEASE_ARCHIVE_ANCHOR} from '../../experiments/object-local-motion/final-release-route-data.mjs';

export function postRepairObjective(rules) {
  const repair = rules.returnRepair;
  if (repair?.phase !== 'verified') return null;
  const actorID = rules.bodies.avatar.id;
  const returns = repair.inspections.returns;
  if (returns.length !== 2 || !returns.every(record => record.actorID === actorID)) return null;

  const release = rules.finalRelease;
  if (!release.record) {
    const {objectId,avatar} = RETURN_REPAIR_ANCHORS.control;
    return {id:'release-control', objectId, anchor:{...avatar},
      text:`T2 returned intact twice. The feed is still held. Go to the control in the Return Works observer lane (${avatar.u}, ${avatar.v}) to release the Old Service Road.`};
  }
  if (release.record.actorID !== actorID || release.notice) return null;
  const {objectId,avatar} = FINAL_RELEASE_ARCHIVE_ANCHOR;
  return {id:'archive-notice', objectId, anchor:{...avatar},
    text:`The Old Service Road is open. Follow it to the Flood Archive and read the notice on the dry reading landing (${avatar.u}, ${avatar.v}).`};
}
