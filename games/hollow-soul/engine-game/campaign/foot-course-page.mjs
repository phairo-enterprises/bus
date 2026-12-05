import {LANE_TRIAL_COURSES} from '../../experiments/object-local-motion/imperial-lane-trial-content.mjs';
import {getImperialLaneTrialInteractions,imperialLaneTrialCapacity} from '../../experiments/object-local-motion/imperial-course-capacity.mjs';
import {bitsToVector} from '../../experiments/object-local-motion/fp32-wire.mjs';

// Draft 8 Q12.3 reactions to the protagonist's own course result.
const reactions={
  established:'Now I have something to beat.',
  faster:"Quicker. I'll take that.",
  equal:"Same as before. I'll have to find a little more.",
  slower:"My earlier run was quicker. I'll keep that one to chase."
};

function nextCourseStep(r,course,attempt,contacts){
  const options=getImperialLaneTrialInteractions(r);
  for(const command of ['CHECK_COURSE_MARKER','FINISH_COURSE']){
    if(options.some(o=>o.type===command)){
      return {command,text:command==='FINISH_COURSE'?'Record the run at the starting marker.':'Mark the outward leg here, then return to the start.'};
    }
  }
  if(imperialLaneTrialCapacity(r).remaining===1){
    return {command:'CANCEL_COURSE',text:'The course log is full. Close this attempt at the current position.'};
  }
  const profile=r.laneTrial.startProfile, home=attempt.markerReached;
  const destination=home?'the starting marker':'the turnaround marker';
  const axis=profile==='A'?'v':'u', sign=profile==='A'?1:-1;
  const room=course.objectIds.indexOf(r.travel.avatar.objectId);
  const distance=(home?[0,4,28]:[4,28,32])[room];
  const start=bitsToVector(course.start.positionBits);
  const target={...start,[axis]:start[axis]+sign*distance};
  const position=bitsToVector(r.bodies.avatar.positionBits);
  const side=axis==='u'?'v':'u';
  const direction=[side,axis].find(key=>position[key]!==target[key]);
  if(direction){
    const forward=position[direction]<target[direction];
    const heading=direction==='u'?(forward?'east':'west'):(forward?'north':'south');
    return {destination,target,heading,text:'Walk '+heading+' toward '+destination+'.'};
  }
  if((home && room!==0)||(!home && room!==2)){
    const end=room===0||(room===1&&home)?'from':'to';
    const contact='starter:'+profile+'01:'+end;
    if(contacts().some(c=>c.contactId===contact)) return {destination,target,contact,text:'Cross the lane boundary toward '+destination+'.'};
  }
  return {destination,target,text:'Check the available course actions at this marker.'};
}

export function footCoursePage(r,page,id,contacts){
  const trial=r.laneTrial, attempt=trial.attempts.at(-1);
  if(id || !attempt || attempt.actorID!==r.bodies.avatar.id) return page;
  const event=attempt.events.at(-1);
  if(page && page.sequence>=event.sequence) return page;
  const course=LANE_TRIAL_COURSES[trial.startProfile];
  const result={label:course.label,sequence:event.sequence,actorID:attempt.actorID,attemptId:attempt.attemptId};
  if(attempt.status==='active'){
    const route=nextCourseStep(r,course,attempt,contacts);
    return {...result,route,lines:[{speaker:'COURSE',text:route.text}]};
  }
  if(attempt.status==='cancelled'){
    const text=event.type==='CANCEL_COURSE'?"I'll walk back.":"I've left the course. That run doesn't count.";
    return {...result,lines:[{speaker:'HERO',text}]};
  }
  const best=trial.attempts.find(a=>a.attemptId===attempt.benchmarkAttemptId);
  const elapsed=attempt.elapsedUpdates;
  const outcome=!best?'established':elapsed<best.elapsedUpdates?'faster':elapsed===best.elapsedUpdates?'equal':'slower';
  const benchmark=best?' Previous best: '+best.elapsedUpdates+'.':' First recorded run.';
  return {...result,outcome,lines:[{speaker:'HERO',text:reactions[outcome]},
    {speaker:'COURSE',text:elapsed+' navigation updates.'+benchmark}]};
}
