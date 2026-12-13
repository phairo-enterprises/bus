import {createJungleSchedule} from './jungle-schedule.js';
import {stageRunners} from './jungle-field.js';
import {prepareJungleField,competingField} from './jungle-competition.js';
import {PLATE_HZ,PLATE_SCALE as scale} from './plate-movement.js';

// Local schedules use the mounted game's fixed steps. No browser timer,
// network receipt or spectator sample can signal a start or a finish.
export function localJungleSession(game,available,notify,onResult,house){
  const hub=game.courtyardMap,course=hub?.sharedJungle;
  if(!hub?.worldFoundation || !course?.lineup)return null;
  let schedule=createJungleSchedule(course),ticket=null;
  const active=()=>available() && game.courtyardMap.sharedJungle===course;
  let runners,runs,field,watching=false,arrival=null;
  const underway=()=>ticket?.kind==='race' && ['reserved','racing'].includes(ticket.phase);
  function assemble(){
    field=runs && underway()?competingField(runs,ticket,ticket.defender,ticket.absent):null;
  }
  async function prepare(kind='race'){
    if(kind==='race'){
      runs=await prepareJungleField(game.courtyardMap);
      assemble();
    }else{
      const level=await game.prepareMap(course.next);
      if(level.id!==course.next || !level.platforms || level.campaign!=='Rat Race')
        throw Error('Level Two is unavailable.');
    }
  }
  function stage(){
    return runners??=stageRunners(game.courtyardMap);
  }
  function actors(local){
    if(!local.ratRaceActive || local.mode!=='play' || local.mapId!==hub.id || !active())return [];
    if(field)return field.view(ticket.phase==='racing'?local.race?.elapsedTicks??0:0);
    return stage().map(r=>r.view());
  }
  function request(kind){
    if(!active() || !['race','advance','spectator'].includes(kind) || game.mapId!==hub.id)return false;
    const state=game.getState();
    if(state.mode!=='play' || state.arcadeRide || state.courseLoading || game.archiveDependency)return false;
    schedule.updateHouse(house());
    const before=schedule.snapshot();
    if(before.ticket?.phase==='racing' || before.ticket?.phase==='reserved' ||
        (kind==='advance' && !before.claims) || (kind==='race' && !before.globs))return false;
    if(kind==='race' && !game.setRatRaceActive(true))return false;
    ticket=schedule.request(kind);
    if(!ticket)return false;
    assemble();
    return {...ticket};
  }
  function hold(map){
    if(!ticket || !active())return false;
    if(map===course)return ticket.phase==='reserved';
    return map.id===course.next && watching;
  }
  function admit(){
    // A queued stream read is not an arrival. Keep the final frame, pass
    // and carried balance together until the actual map has been entered.
    const pending=ticket;
    if(arrival===pending && game.getState().courseLoading)return;
    arrival=pending;
    const entered=game.enterMap(pending.destination,null,()=>{
      if(ticket!==pending || arrival!==pending || game.mapId!==pending.destination ||
          !game.getState().actor.grounded)return;
      ticket=schedule.advance(null,null);
      arrival=null;
      watching=ticket.kind==='spectator';
      notify(watching?'Level Two · Spectator':'Level Two · Race entry');
    },true);
    if(!entered)arrival=null;
  }
  function step(map,connected,body,tick){
    if(!active())return;
    if(connected && !field && map===game.courtyardMap)for(const runner of stage())runner.step(map);
    if(ticket?.phase!=='reserved')return;
    // During the countdown only the clock matters. Check body and contact
    // once, on the signal, at the original native fixed-point coordinate.
    if(ticket.remaining===1 && ticket.kind!=='race'){
      if(map===game.courtyardMap)admit();
      return;
    }
    const present=ticket.remaining===1 && map===game.courtyardMap;
    const pose=present?{x:body.x/scale,y:body.y/scale,z:body.z/scale,grounded:body.grounded}:null;
    const event=schedule.advance(map.space,pose);
    ticket.remaining--;
    if(!event)return;
    ticket=event;
    if(event.phase==='racing')notify('Go');
    if(event.phase==='forfeit'){
      field=null;
      notify('False start · Entry void · Ticket forfeited');
    }
    return event;
  }
  function finish(id,result){
    if(!active() || !ticket || ticket.id!==id || ticket.phase!=='racing')return false;
    if(!field)return false;
    schedule.updateHouse(house());
    const finished=schedule.finish({...result,...field.order(result.ticks)});
    if(!finished)return false;
    ticket=finished;
    field=null;
    onResult(schedule.snapshot());
    notify('Place '+ticket.place+' · '+(ticket.coins+ticket.extra)+' Globs'+
      (ticket.place===1 && ticket.full?' · Level Two pass':''));
    return true;
  }
  function read(file,checkpoint){
    const next=createJungleSchedule(course,file);
    const current=next.ticket;
    if(current?.phase==='racing' ? checkpoint?.ticket!==current.id : checkpoint?.ticket!==undefined)
      throw Error('The saved ticket does not match the active run.');
    if(checkpoint?.connected===false && (current?.kind!=='race' || !['reserved','racing'].includes(current.phase)))
      throw Error('A disconnected start needs an active race ticket.');
    return ()=>{schedule=next;ticket=current;watching=false;arrival=null;assemble();};
  }
  return {step,request,hold,finish,read,active,actors,prepare,
    depart(){watching=false;},
    get watching(){return watching;},
    updateHouse(){schedule.updateHouse(house());},
    get racingId(){return ticket?.phase==='racing'?ticket.id:null;},
    get reservedOrRacing(){return underway();},
    get ticket(){return ticket&&{...ticket};},
    get status(){return schedule.snapshot();},
    get countdown(){return ticket?.phase==='reserved'?Math.ceil(ticket.remaining/PLATE_HZ):null;},
    save(){return ticket?schedule.snapshot():undefined;}};
}
