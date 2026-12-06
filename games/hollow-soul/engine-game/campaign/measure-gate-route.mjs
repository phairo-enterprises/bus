import {IMPERIAL_ROUTE_ANCHORS,IMPERIAL_WORK_APPROACHES} from '../../experiments/object-local-motion/imperial-route-data.mjs';
import {IMPERIAL_CLUES,IMPERIAL_STORY_INTERACTIONS} from '../../experiments/object-local-motion/imperial-story-content.mjs';

// FL10 to MG01–03. A notice points to the public desk. Only the gate
// authority can authorize the next corridor for the actor who applied.
const road=[
  ['starter:K0','starter:K10:to',228,126],
  ['starter:K10','starter:K10:from',204,126],
  ['node:J1','imperial:W0:from',200,134],
  ['imperial:W0','imperial:W0:to',200,184],
  ['imperial:P0','imperial:F0:from',204,190],
  ['imperial:F0','imperial:F0:to',228,190]
];

export function measureGateRoute(r,game){
  const s=r.imperialStory, actor=r.bodies.avatar.id;
  if(s.actorID!==actor || s.clue || r.mode!=='on-foot' || r.pocket.phase==='inside' ||
     r.laneTrial.activeAttemptId || r.playerResources.hp<=0 || r.storyRelease.phase!=='released') return null;
  if(!r.regionalStory.records.some(row=>row.actorID===actor && row.interactionId==='READ_KILNREACH_BOARD')) return null;
  const room=r.travel.avatar.objectId;
  const floor=IMPERIAL_WORK_APPROACHES[s.workApproach];
  const admitted=s.admission?.active && s.admission.actorID===actor &&
    s.admission.floorObjectId===floor.floorObjectId && s.admission.requestActionID===s.request?.actionID;
  const dispatch=s.workApproach==='dispatch';
  const destination=!s.request?'the Measure Gate public counter':!admitted?'the admission desk':
    dispatch?'the dispatch records':'the recovery bench';
  const crossing=road.find(row=>row[0]===room);
  let target,contact,command,text;
  if(crossing){
    const [,door,u,v]=crossing;
    target={u,v};
    contact=door;
  }else if(room===floor.hallObjectId && !admitted){
    if(s.admission) return null;
    const action=IMPERIAL_STORY_INTERACTIONS[s.request?1:0];
    target={...action.anchor};
    command=action.type;
    text=action.label+'.';
  }else if(!admitted) return null;
  else if(room===floor.hallObjectId || room===floor.corridorObjectId){
    const entering=room===floor.hallObjectId;
    const distance=entering?4:28;
    const gate=IMPERIAL_ROUTE_ANCHORS.admission.avatar;
    target={u:gate.u+(dispatch?distance:0),v:gate.v+(dispatch?0:distance)};
    contact=entering?floor.entryContactId:floor.corridorObjectId+':to';
  }else if(room===floor.floorObjectId){
    const clue=IMPERIAL_CLUES[s.workApproach];
    target={...clue.anchor};
    command='INSPECT_IMPERIAL_CLUE';
    text=clue.label+'.';
  }else return null;
  const p=game.getAcceptedBodies().avatar.position;
  const verticalFirst=room==='imperial:P0' || room==='starter:K0' ||
    (room===floor.hallObjectId && (s.request && !admitted || dispatch && admitted));
  const axis=(verticalFirst?['v','u']:['u','v']).find(k=>p[k]!==target[k]);
  if(axis){
    const positive=p[axis]<target[axis];
    const heading=axis==='u'?(positive?'east':'west'):(positive?'north':'south');
    return {destination,target,heading,text:'Walk '+heading+' toward '+destination+'.'};
  }
  if(contact) return game.getAvailableContacts().some(c=>c.contactId===contact)
    ? {destination,target,contact,text:'Continue toward '+destination+'.'}:null;
  return game.getAvailableInteractions().some(o=>o.type===command)?{destination,target,command,text}:null;
}
