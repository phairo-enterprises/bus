import {createJungleSchedule,junglePlayer} from './jungle-schedule.js';
import {stageRunners} from './jungle-field.js';
import {PLATE_HZ,PLATE_SCALE as scale} from './plate-movement.js';

// Local schedules use the mounted game's fixed steps. No browser timer,
// network receipt or spectator sample can signal a start or a finish.
export function localJungleSession(game,available,notify,onResult){
  const hub=game.courtyardMap,course=hub?.sharedJungle;
  if(!hub?.worldFoundation || !course?.lineup)return null;
  let schedule=createJungleSchedule(course),ticket=null;
  const active=()=>available() && game.courtyardMap.sharedJungle===course;
  let runners;
  function stage(){
    return runners??=stageRunners(game.courtyardMap);
  }
  function actors(local){
    if(!local.ratRaceActive || local.mode!=='play' || local.mapId!==hub.id || !active())return [];
    return stage().map(r=>r.view());
  }
  function request(kind){
    if(!active() || !['race','advance','spectator'].includes(kind) || game.mapId!==hub.id)return false;
    const state=game.getState();
    if(state.mode!=='play' || state.arcadeRide || state.courseLoading || game.archiveDependency)return false;
    const before=schedule.snapshot();
    if(before.ticket?.phase==='racing' || before.ticket?.phase==='reserved' ||
        (kind==='advance' && !before.claims) || (kind==='race' && !before.globs))return false;
    if(kind==='race' && !game.setRatRaceActive(true))return false;
    ticket=schedule.request(kind);
    if(!ticket)return false;
    return {...ticket};
  }
  function hold(map){
    if(!ticket || !active())return false;
    if(map===course)return ticket.phase!=='racing';
    return map.id===course.next && ticket.kind==='spectator' && ticket.phase==='admitted';
  }
  function step(map,connected,body,tick){
    if(!active())return;
    if(connected && map===game.courtyardMap)for(const runner of stage())runner.step(map);
    if(ticket?.phase!=='reserved')return;
    // During the countdown only the clock matters. Check body and contact
    // once, on the signal, at the original native fixed-point coordinate.
    const present=ticket.remaining===1 && map===game.courtyardMap && connected;
    const pose=present?{x:body.x/scale,y:body.y/scale,z:body.z/scale,grounded:body.grounded}:null;
    const event=schedule.advance(map.space,pose);
    ticket.remaining--;
    if(!event)return;
    ticket=event;
    if(event.phase==='racing')notify('Go');
    if(event.phase==='forfeit')notify('False start · Entry void · Ticket forfeited');
    if(event.phase==='admitted'){
      game.enterMap(event.destination);
      notify(event.kind==='spectator'?'Level Two · Spectator':'Level Two · Race entry');
    }
    return event;
  }
  function finish(id,result){
    if(!active() || !ticket || ticket.id!==id || ticket.phase!=='racing')return false;
    const finished=schedule.finish({...result,order:[junglePlayer],entries:1});
    if(!finished)return false;
    ticket=finished;
    onResult(schedule.snapshot());
    return true;
  }
  function read(file,checkpoint){
    const next=createJungleSchedule(course,file);
    const current=next.ticket;
    if(current?.phase==='racing' ? checkpoint?.ticket!==current.id : checkpoint?.ticket!==undefined)
      throw Error('The saved ticket does not match the active run.');
    return ()=>{schedule=next;ticket=current;};
  }
  return {step,request,hold,finish,read,active,actors,
    get ticket(){return ticket&&{...ticket};},
    get status(){return schedule.snapshot();},
    get countdown(){return ticket?.phase==='reserved'?Math.ceil(ticket.remaining/PLATE_HZ):null;},
    save(){return ticket?schedule.snapshot():undefined;}};
}
