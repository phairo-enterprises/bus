import {jungleDevice} from './jungle-device.js';
import {createJungleSchedule} from './jungle-schedule.js';
import {prepareJungleRivals,jungleRivals} from './jungle-rivals.js';
import {PLATE_HZ} from './plate-movement.js';
import {feet} from './runner-forecast.js';

// Local schedules use the mounted game's fixed steps. No browser timer,
// network receipt or spectator sample can signal a start or a finish.
export function localJungleSession(game,available,notify,onResult,house,sceneTick,named=()=>false){
  const hub=game.courtyardMap,course=hub?.sharedJungle;
  if(!hub?.worldFoundation || !course?.lineup)return null;
  let schedule=createJungleSchedule(course),ticket=null;
  const active=()=>available() && game.courtyardMap.sharedJungle===course;
  let profile,field,watching=false,arrival=null;
  let peaks,visit,preparing,unavailable,settlement,refreshPlayer;
  const underway=()=>ticket?.kind==='race' && ['reserved','racing'].includes(ticket.phase);
  let device,checkpoint,resumeScene,held=null,excursion=null,blocked=false,detached=false,lastWriteError='';
  let records;
  function openDevice(storage,capture,restore,restoreHouse,bests){
    if(device || ticket || blocked)return;
    try{
      // Access to the storage object can fail before getItem runs.
      device=jungleDevice(typeof storage==='function'?storage():storage);
      records=bests;
      checkpoint=capture;
      resumeScene=restore;
      const saved=device.saved;
      if(!saved)return;
      const {scene,schedule:file}=saved;
      const unfinished=['racing','reserved'].includes(file.ticket?.phase);
      const point=scene?.sharedPlate?.registeredRace;
      if(unfinished){
        if(!scene || scene.app?.room!=='world' || !Number.isSafeInteger(scene.session?.tick) ||
           JSON.stringify(scene.sharedPlate?.jungleSchedule)!==JSON.stringify(file) ||
           (file.ticket.kind==='race' && !point))throw Error('Incomplete race checkpoint.');
        if(point)game.readRegisteredRace(point,scene.session.tick,file);
      }else if(scene)throw Error('Unexpected race checkpoint.');
      read(file,point,true)();
      if(unfinished){
        // The normal opening always uses the stage. The stored clock and
        // body remain together until the player selects the saved entry.
        held=scene;
        ticket=null;
        field=null;
      }
      restoreHouse(schedule.snapshot());
      device.recoverTime(records);
    }catch{
      blocked=true;
      notify('The saved race could not be opened. The original file is unchanged.');
    }
  }
  function persist(leaving=false,booking=false){
    if(blocked)return false;
    if(!device || detached || (!held && !ticket))return true;
    let scene;
    try{
      if(settlement){
        // A real finish has a single time and order. Publish the title and
        // World record only after confirming the result on this device.
        const file=settlement.next.snapshot();
        device.settlePeaks(file,records,!visit || visit.finishing);
        const stamp=settlement.stamp;
        schedule=settlement.next;ticket=schedule.ticket;
        settlement=null;
        lastWriteError='';
        onResult(file,stamp);
        return true;
      }
      const file=schedule.snapshot();
      const parked=held || (!active() && excursion);
      if(parked){
        // A visit to the house can change ownership before rejoining.
        // Keep the parked body, race clock, issued seat and defender.
        const previous=parked.sharedPlate.jungleSchedule;
        if(JSON.stringify(previous.ticket)!==JSON.stringify(file.ticket))return false;
        if(JSON.stringify(previous)===JSON.stringify(file)){
          if(!lastWriteError){device.current();return true;}
          scene=parked;
        }else{
          const housing={...parked.app.housing,residents:file.residents,away:file.away,offer:null};
          scene={...parked,app:{...parked.app,houseOwner:file.holder,housing},
            sharedPlate:{...parked.sharedPlate,jungleSchedule:file}};
        }
      }else if(['reserved','racing'].includes(ticket.phase)){
        if(!active() || game.mapId!==hub.id)return false;
        scene=checkpoint();
        if(!scene || (ticket.kind==='race' && !scene.sharedPlate?.registeredRace))return false;
      }
      // A failed departure write can be retried only from the last playable
      // frame. A house or a Demo already has a different body and clock.
      if(!held)excursion=(leaving || parked)?scene:null;
      device.write(file,scene);
      if(held)held=scene;
      if(refreshPlayer && ticket?.kind==='race' && ['finished','forfeit'].includes(ticket.phase)){
        const closed=ticket,refresh=refreshPlayer;
        refreshPlayer=null;
        // Wait until the fixed step has cleared the old race body. Loading
        // another scene, rebooking or losing the device cancels this save.
        const current=()=>{
          if(ticket!==closed || detached || !active() || game.mapId!==hub.id)return false;
          try{device.current();return true;}catch{return false;}
        };
        const save=()=>{if(current())refresh(current);};
        if(closed.phase==='forfeit')save();
        else queueMicrotask(save);
      }
      lastWriteError='';
      return true;
    }catch(error){
      // A returned booking write can have spent the Glob or pass. Hold the
      // original checkpoint until the device confirms both stored records.
      if(booking && scene && device.unconfirmedScene===scene)held=scene;
      const message=error.name==='QuotaExceededError'?'Race save needs more device space.':
        'Race save could not be confirmed.';
      if(lastWriteError!==message)notify(message);
      lastWriteError=message;
      return false;
    }
  }
  function resumePlayer(matchingPlayer){
    if(!held || device?.unconfirmedScene || schedule.ticket?.kind!=='race' || !active() || game.mapId!==hub.id || blocked)return false;
    const player=matchingPlayer?.(held);
    if(!player || !resumeScene(player.scene))return false;
    refreshPlayer=player.refresh;
    return true;
  }
  function resume(matchingPlayer){
    if(!held || !active() || game.mapId!==hub.id || blocked)return false;
    try{device.current();}
    catch{
      notify(device.unconfirmedScene?'Race save could not be confirmed.':'The saved entry changed. Reopen the game.');
      return false;
    }
    if(!persist())return false;
    return resumePlayer(matchingPlayer) || resumeScene(held);
  }
  // Only the mounted runtime supplies the body, after a committed move.
  // A validated restore rebinds it on its first step, retaining the lock.
  let approachBody,approachTick;
  function assemble(point){
    approachBody=approachTick=null;
    field=underway()?jungleRivals(profile??=prepareJungleRivals(hub),ticket,point,schedule.rivalBalances()):null;
  }
  function lockStart(id){
    if(!named() || !active() || blocked || held || !approachBody || ticket?.id!==id)return false;
    const state=game.getState();
    if(state.map!==game.courtyardMap || state.mode!=='play' || !state.ratRaceActive || state.tick!==approachTick ||
        game.runningMovementBranch || !schedule.lockStart(id,state.map.space,feet(approachBody)))return false;
    ticket=schedule.ticket;
    persist();
    return true;
  }
  async function preparePeaks(level){
    if(level.id!==course.next || !level.platforms || level.campaign!=='Rat Race')
      throw Error('Level Two is unavailable.');
    // The separate Level Two qualifier archive is not a Level One dependency.
    const {preparePeaksField,peaksField}=await import('./peaks-competition.js');
    const profile=await preparePeaksField(game.courtyardMap,level);
    peaks={level,profile,peaksField};
    unavailable=null;
  }
  async function prepare(kind='race'){
    if(kind==='race'){
      // The snapshot chooser waits for preparation before committing an
      // existing reservation, including a warm-up already in progress.
      profile??=await prepareJungleRivals(hub);
    }else{
      await preparePeaks(await game.prepareMap(course.next));
    }
  }
  function actors(local){
    if(local.mode!=='play' || !active())return [];
    if(visit && local.mapId===course.next)return visit.field.view(local.tick-visit.start);
    if(!local.ratRaceActive || local.mapId!==hub.id)return [];
    if(field)return field.view();
    return [];
  }
  function request(kind){
    if(blocked || held || !active() || !['race','advance','spectator'].includes(kind) || game.mapId!==hub.id)return false;
    if(settlement && !persist())return false;
    const state=game.getState();
    if(state.mode!=='play' || state.arcadeRide || state.courseLoading || game.archiveDependency)return false;
    schedule.updateHouse(house());
    const before=schedule.snapshot();
    if(before.ticket?.phase==='racing' || before.ticket?.phase==='reserved' ||
        (kind==='advance' && !before.claims))return false;
    if(kind==='race' && !game.setRatRaceActive(true))return false;
    ticket=schedule.request(kind);
    if(!ticket)return false;
    assemble();
    if(!persist(false,true)){
      if(held)ticket=null;
      else{
        schedule=createJungleSchedule(course,before);
        ticket=schedule.ticket;
      }
      assemble();
      if(!state.ratRaceActive && kind==='race')game.setRatRaceActive(false);
      return false;
    }
    return {...ticket};
  }
  function hold(map){
    if(!ticket || !active())return false;
    if(map===course)return ticket.phase==='reserved';
    return map.id===course.next && (watching || (visit && !visit.finishing && ticket.phase==='finished' && ticket.place!==1));
  }
  function admit(){
    // A queued stream read is not an arrival. Keep the final frame, pass
    // and carried balance together until the actual map has been entered.
    const pending=ticket;
    if(preparing || unavailable===pending || (arrival===pending && game.getState().courseLoading))return;
    function ready(target){
      if(ticket!==pending || arrival!==pending || !active() || game.mapId!==hub.id ||
          game.getState().mode!=='play')return false;
      // A restored reservation may reach the signal before opening the
      // ticket board. Finish checking the field against the loaded map
      // before admitting the player or changing the bank.
      if(!target?.platforms || target===peaks?.level)return true;
      preparing=preparePeaks(target).catch(()=>{
        if(ticket===pending){unavailable=pending;notify('Peaks unavailable.');}
      }).finally(()=>{preparing=null;});
      return false;
    }
    arrival=pending;
    const entered=game.enterMap(pending.destination,null,()=>{
      if(ticket!==pending || arrival!==pending || game.mapId!==pending.destination ||
          !game.getState().actor.grounded)return;
      ticket=schedule.advance(null,null);
      arrival=null;
      watching=ticket.kind==='spectator';
      visit={start:game.getState().tick,field:peaks.peaksField(peaks.profile,ticket,schedule.snapshot().peaks?.holder)};
      persist();
      notify(watching?'Level Two · Spectator':'Level Two · Race entry');
    },true,ready);
    if(!entered)arrival=null;
  }
  function step(map,connected,body,tick){
    if(!active())return;
    if(ticket?.phase==='racing'){
      field.step(connected && map===game.courtyardMap?tick:undefined);
      return;
    }
    if(ticket?.phase!=='reserved')return;
    if(ticket.remaining===1 && ticket.kind!=='race'){
      if(map===game.courtyardMap)admit();
      return;
    }
    // A restored World can replace its courtyard while retaining the registered
    // course. Only its current map supplies the rider and collision space.
    const here=map===game.courtyardMap;
    if(ticket.kind==='race' && here){
      approachBody??=body;
      approachTick=body===approachBody?tick:null;
    }
    const locked=ticket.startLock==='held';
    const present=here && (locked?body===approachBody:ticket.remaining===1);
    const event=schedule.advance(map.space,present?feet(body):null);
    ticket.remaining--;
    if(locked && !event && schedule.startLock==='broken'){
      ticket.startLock='broken';
      persist();
    }
    if(!event)return;
    approachBody=approachTick=null;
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
    const finished=schedule.finish({...result,...field.order(result.ticks),balances:field.balances()});
    if(!finished)return false;
    ticket=finished;
    field=null;
    onResult(schedule.snapshot());
    persist();
    notify('Place '+ticket.place+' · '+(ticket.coins+ticket.extra)+' Globs'+
      (ticket.place===1 && ticket.full?' · Level Two pass':''));
    return true;
  }
  function finishPeaks(tick,ranked){
    if(!visit || !active() || watching || game.mapId!==course.next)return false;
    if(visit.finishing){
      if(settlement && (tick<visit.retry || !persist())){
        if(tick>=visit.retry)visit.retry=tick+PLATE_HZ;
        return false;
      }
      visit.finishing=false;
      return {...ticket};
    }
    if(ticket.phase!=='admitted')return false;
    if(!ranked){
      if(!visit.unranked)notify('Peaks · Unranked finish');
      visit.unranked=true;
      return false;
    }
    const ticks=tick-visit.start;
    const next=createJungleSchedule(course,schedule.snapshot());
    if(!next.finishPeaks({ticks,...visit.field.order(ticks)}))return false;
    if(!device || detached){
      schedule=next;ticket=next.ticket;
      onResult(schedule.snapshot());
    }else{
      settlement={next,stamp:sceneTick?.()};
      if(!persist()){
        visit.finishing=true;
        visit.retry=tick+PLATE_HZ;
        return false;
      }
    }
    return {...ticket};
  }
  function read(file,checkpoint,fromDevice=false){
    if(settlement && !persist())throw Error('A Peaks finish still needs to be saved.');
    const next=createJungleSchedule(course,file);
    const current=next.ticket;
    if(current?.phase==='racing' ? checkpoint?.ticket!==current.id : checkpoint?.ticket!==undefined)
      throw Error('The saved ticket does not match the active run.');
    if(checkpoint?.connected===false && (current?.kind!=='race' || !['reserved','racing'].includes(current.phase)))
      throw Error('A disconnected start needs an active race ticket.');
    return ()=>{
      // An explicitly selected, older World snapshot owns its own race
      // branch. Never write it over a different current device ticket.
      if(!fromDevice && device && !(held && file===held.sharedPlate.jungleSchedule) &&
          (ticket || held || file) && JSON.stringify(file)!==JSON.stringify(schedule.snapshot()))detached=true;
      held=excursion=null;
      refreshPlayer=null;
      schedule=next;ticket=current;watching=false;arrival=visit=null;
      if(fromDevice)field=null;else assemble(checkpoint);
    };
  }
  return {step,request,lockStart,hold,finish,finishPeaks,read,active,actors,prepare,openDevice,persist,resume,resumePlayer,
    rivalInput(id,driver){
      if(!field || ticket?.phase!=='racing' || ticket.id!==id || !active() || game.runningMovementBranch)return null;
      const state=game.getState();
      if(state.mode!=='play' || !state.ratRaceActive || state.map!==game.courtyardMap)return null;
      return field.rivalInput(driver,state.tick);
    },
    get canSavePlayer(){return !device || device.currentPair;},
    get pendingResume(){return Boolean(held);},
    get fieldReady(){return Boolean(profile);},
    taken(index){return field?.has(index)??false;},
    collect(index){if(ticket?.phase==='racing')field.collect(index);},
    pickups(){return field?.pickups()??[];},
    get blocked(){return blocked;},
    // A confirmed World write is a recovery point for a previously refused
    // race record. Never infer a result from an imported or older scene.
    afterPlayerSave(refresh){
      refreshPlayer=device && !detached && underway()?refresh:null;
      if(lastWriteError || device?.pendingResult)persist();
    },
    beforeLeave(){
      if(!held && ['reserved','racing'].includes(ticket?.phase))persist(true);
    },
    depart(){
      if(settlement)persist();
      watching=false;visit=null;
    },
    get peaksStart(){return visit?.start;},
    get finishingPeaks(){return Boolean(visit?.finishing);},
    get peaksResult(){return visit && !visit.finishing && ticket.phase==='finished'?ticket:null;},
    get watching(){return watching;},
    updateHouse(){schedule.updateHouse(house());persist();},
    get racingId(){return ticket?.phase==='racing'?ticket.id:null;},
    get reservedOrRacing(){return underway();},
    get ticket(){return ticket&&{...ticket};},
    get status(){return schedule.snapshot();},
    get countdown(){return ticket?.phase==='reserved'?Math.ceil(ticket.remaining/PLATE_HZ):null;},
    save(){return ticket?schedule.snapshot():undefined;}};
}
