import {bonusRoute} from './bonus-route.js';
import {bonusCourses} from './bonus-courses.js';
import {plateFloorAt} from './tectonic-plates.js?v=void-20261202-1';

// All scenario points share the plate's X, Y-down, Z coordinate space.
// The runtime supplies consecutive positions of the actual rolling body.
function touches(body,point,radius=20) {
  return Math.abs(body.y-point.y)<=18 && Math.hypot(body.x-point.x,body.z-point.z)<=radius;
}

function crossesEast(from,to,point,width=24) {
  if(from.x>=point.x || to.x<point.x)return false;
  const t=(point.x-from.x)/(to.x-from.x);
  return Math.abs(from.z+(to.z-from.z)*t-point.z)<=width &&
    Math.abs(from.y+(to.y-from.y)*t-point.y)<=22;
}

const mountedScripts=new Set(['painting','dragon',...Object.keys(bonusCourses)]);
export function playableBonusChapter(map) {
  const id=map?.bonus?.chapterId;
  if(mountedScripts.has(id))return bonusRoute.chapters.find(chapter=>chapter.id===id);
}

export function createBonusPlay(map,story,journey,previousNotice,nextId) {
  const {points,fallY}=map.bonus;
  const course=bonusCourses[story.id]?.createRun(points,map);
  const chapter=bonusRoute.chapters.indexOf(story);
  const nextStory=Object.hasOwn(story,'next')
    ? bonusRoute.chapters.find(entry=>entry.id===story.next)
    : bonusRoute.chapters[chapter+1];
  const ribbon=map.bonus.ribbonPlates[0];
  const ribbonMiddle=ribbon && {
    x:(ribbon.minX+ribbon.maxX)/2,z:(ribbon.minZ+ribbon.maxZ)/2,
    y:plateFloorAt(ribbon,(ribbon.minX+ribbon.maxX)/2,(ribbon.minZ+ribbon.maxZ)/2)
  };
  let stage=0, checkpoint=points.spawn, notice=previousNotice || bonusRoute.premise;
  let frame=points.frame && {...points.frame};
  let step=0;

  function finishBeat(safe) {
    journey.completed.push(story.objectives[stage]);
    notice=story.beats[stage].result;
    checkpoint=safe;
    stage++;
    if(stage===story.beats.length)journey.carry=story.carryOut;
    step=0;
  }

  function target() {
    if(stage===2)return points.portal;
    if(course)return course.target(stage);
    if(story.id==='painting')return stage===0?frame:step===0?points.high:points.hinge;
    return stage===0?points.plinth:[points.ribbonStart,ribbonMiddle,points.ribbonEnd,points.bell][step];
  }

  const arrivingCarry=journey.carry;
  function view(body) {
    return {chapter,chapterId:story.id,stage,progress:journey.completed.length,objectiveId:story.objectives[stage]??null,carry:journey.carry,
      objective:stage<2?story.beats[stage].action:nextId?'Roll through the outgoing portal.':
        'Roll into the return portal to the Dev Spiral.',
      notice,canUse:stage===2 && touches(body,points.portal,26),
      marker:target(),frame,checkpoint,...course?.view?.(stage,body)};
  }

  function applyEvent(event){
    if(!event)return null;
    if(event.finish)finishBeat(event.finish);
    else if(event.checkpoint)checkpoint=event.checkpoint;
    if(event.notice)notice=event.notice;
    return event;
  }

  function painting(from,to) {
    if(stage===0) {
      // The loose painting travels only when the body meets its rear face.
      const dx=to.x-from.x;
      if(!to.grounded || dx<=0 || from.x>frame.x || from.x<frame.x-24 ||
        Math.abs(from.z-frame.z)>17 || Math.abs(from.y-frame.y)>18)return;
      frame={...frame,x:Math.min(points.mark.x,frame.x+dx)};
      if(frame.x===points.mark.x)finishBeat(points.mark);
      return;
    }
    if(step===0 && to.grounded && touches(to,points.high))step=1;
    if(step===1 && crossesEast(from,to,points.hinge))finishBeat(points.hinge);
  }

  function dragon(from,to) {
    if(stage===0) {
      if(arrivingCarry && journey.carry===arrivingCarry && to.grounded && touches(to,points.plinth)){
        journey.carry=null;
        finishBeat(points.plinth);
        return 'ribbon';
      }
    } else if(step===0) {
      if(to.grounded && touches(to,points.ribbonStart))step=1;
    } else if(step===1) {
      if(to.grounded && Math.abs(to.x-ribbonMiddle.x)<32 && to.z>=ribbon.minZ && to.z<=ribbon.maxZ &&
        Math.abs(to.y-plateFloorAt(ribbon,to.x,to.z))<=1)step=2;
    } else if(step===2) {
      if(to.grounded && touches(to,points.ribbonEnd))step=3;
    } else if(crossesEast(from,to,points.bell))finishBeat(points.bell);
  }

  function advance(from,to) {
    if(to.y>fallY){
      notice='The tape pulled AiAi back to the last safe plate.';
      // Re-run a partly crossed ramp or arch from its approach after a fall.
      step=0;
      course?.reset?.(stage);
      return 'recover';
    }
    if(stage===2)return touches(to,points.portal,23)?'portal':null;
    if(course)return applyEvent(course.advance(stage,from,to));
    return runContact(from,to);
  }

  const runContact={painting,dragon}[story.id];
  function use(body){return stage<2 && applyEvent(course?.use?.(stage,body));}
  return {advance,use,view,story,journey,get checkpoint(){return checkpoint;},get handoff(){return story.handoff;},
    get frontierNotice(){return journey.singleChapter ? story.game+' chapter complete. Returned to the Dev Spiral.' : nextStory ? nextStory.game+' is the next planned stop. Returned to the Dev Spiral.'
      : 'Returned to the Dev Spiral. The next chapter is unavailable.';},
    get nextId(){return nextId;},
    missingSuccessor(){nextId=null;notice='The next chapter is unavailable. The portal leads back to the Dev Spiral.';}};
}
