import {nativeInputNames} from './native-movement-history.js';
import {flightActions,flightLimits,newMovementMacro,playMovementMacro,readMovementMacro,validateFlightMacro} from './movement-macro.js';
import {rehearsalLayout} from './rehearsal-actor.js';
import {replayDigest} from './replay-digest.js';
import {studioByteLimit} from './max-studio.js';

const digest=value=>replayDigest(JSON.stringify(value));
const unavailable='Flight needs local World play, a free sphere and loaded terrain. Leave races, rides and shared sessions first.';
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

function local(game,world,state){
  const seat=world.status();
  return state.mode==='play' && state.mapId==='backup-strats' && !state.ratRaceActive &&
    !state.arcadeRide && !state.map.waitRoom && !game.archiveDependency && game.driving.manual &&
    !game.driving.mounted && !game.driving.camera && !world.live() && !world.watching &&
    !world.jungle?.reservedOrRacing && !world.activePlateId && !world.sharedPlateId &&
    !world.waitRooms?.state().currentId && !world.portalState?.control && !seat.holdScene && seat.connection!=='retrying' &&
    (!world.portalState?.realm || world.portalState.realm==='world') &&
    ['idle','error','local'].includes(seat.mode);
}

function accepted(row,action,first){
  if(!row || row.length!==13 || row[12])return false;
  const expected=action==='wait'?[]:['jump','dive'].includes(action)?
    [...(first?[action]:[]),action+'Held']:[action];
  return equal(nativeInputNames(row),expected);
}

// The movement recorder lends the existing World body to Studio. A fork has
// its own clock/history. Never set flight on the parked player's body.
export function createStudioFlight({game,world,releaseInputs,inspectGeometry}){
  const recorder=world.recorder,origin=game.getState();
  if(!local(game,world,origin) || recorder.frozen || !recorder.available())throw Error(unavailable);
  const layout=rehearsalLayout(origin.map);
  let history,recording,tape,active,closed=false;
  const owns=()=>Boolean(history && recorder.frozen && recorder.history===history);
  function available(){
    const state=game.getState();
    return !closed && owns() && state.worldFlight && state.map===origin.map &&
      state.arrival===origin.arrival && local(game,world,state);
  }
  function check(){
    if(!available())throw Error('Flight context changed. Return to local play and reopen Studio.');
    if(active)throw Error('Stop the current control first.');
  }
  function stop(message){
    active?.finish(message,true);
  }
  function restore(){
    stop();
    if(owns())recorder.return();
    history=null;
  }
  function close(){
    if(closed)return;
    const held=owns();
    closed=true;
    try{restore();}finally{if(held)releaseInputs?.();}
  }
  function park(){
    releaseInputs?.();
    if(closed||!recorder.freeze({flight:true}))throw Error(unavailable);
    history=recorder.history;
    try{
      // Retention belongs only to this disposable copy. Capture actual
      // admitted buttons even if the live recorder keeps checkpoints only.
      history.retention(30);
      if(!game.setWorldFlight(true) || !available())throw Error(unavailable);
    }catch(error){restore();throw error;}
  }
  function restart(){
    check();restore();park();
  }
  function record(name){
    check();
    const row=newMovementMacro(name,game.getMovementSource(),{layout});
    restart();
    recording=row;tape=[];
  }
  function finish(){
    check();
    if(!recording?.sequence.length)throw Error('Record at least one control.');
    const row=readMovementMacro({...recording,trace:digest(tape)});
    recording=tape=null;
    return row;
  }
  // A timed key press and a named replay both reach game.press here.
  // Only a sample already admitted by the recorder can consume a tick.
  function dispatch(sequence,here,manual=false){
    check();
    if(recording && (!manual || recording.sequence.length>=flightLimits.steps))
      throw Error('Finish the recording first.');
    const rows=[],performed=[];
    let index=0,held=0;
    return new Promise((resolve,reject)=>{
      function press(down){
        const action=sequence[index]?.action;
        if(action && action!=='wait')game.press(action,down);
      }
      function commit(){
        if(held)performed.push({action:sequence[index].action,ticks:held});
        held=0;
      }
      function end(message,stopped=false){
        if(active?.finish!==end)return;
        active=null;
        if(owns()){
          press(false);
          recorder.run(false);
        }
        if(message){
          recording=tape=null;
          reject(Error(message));return;
        }
        commit();
        if(recording){
          recording.sequence.push(...performed);
          tape.push(...rows);
        }
        resolve({ticks:rows.length,trace:digest(rows),sequence:performed,stopped});
      }
      function step(row){
        try{
          if(!here()||!available())return end('Flight paused because the view or World changed.');
          const item=sequence[index];
          if(!accepted(row,item.action,held===0))return end('Input changed. Discarded the interrupted recording.');
          rows.push(row.slice(1));
          if(++held===item.ticks){
            press(false);commit();
            if(++index===sequence.length){end();return;}
            press(true);
          }
        }catch(error){end(error.message);}
      }
      active={finish:end,progress:()=>({action:sequence[index].action,remaining:sequence[index].ticks-held,ticks:rows.length})};
      try{
        if(!here() || !recorder.run(true,step))return end('Flight control unavailable.');
        press(true);
      }catch(error){end(error.message);}
    });
  }
  function move(action,ticks,here){
    if(typeof action!=='string'||!Object.hasOwn(flightActions,action)||!Number.isSafeInteger(ticks)||ticks<1||ticks>flightLimits.ticks)
      throw Error('Choose a flight key and 1–'+flightLimits.ticks+' ticks.');
    return dispatch([{action,ticks}],here,true);
  }
  function validate(data){
    check();
    if(typeof data==='string' && (data.length>studioByteLimit || new TextEncoder().encode(data).length>studioByteLimit))
      throw Error('Use a flight file up to 64 KiB.');
    return validateFlightMacro(data,game.getMovementSource(),layout);
  }
  async function replay(data,here,rewind=true){
    check();
    const row=validate(data);
    if(recording || !here())throw Error('Replay unavailable during recording or outside the reviewed view.');
    if(rewind)restart();
    const output=await playMovementMacro(row,game.getMovementSource(),{layout,run:steps=>dispatch(steps,here)});
    return {...output,matches:row.trace && !output.stopped?output.trace===row.trace:null};
  }
  function inspect(id,step=0,query=''){
    check();
    const row=inspectGeometry?.({id,step,query,device:game.getState().selectedDeviceId});
    if(!row)return null;
    const cursor={id:row.id,count:row.count};
    if(!row.display || row.outside || !row.field || row.field==='hidden')return cursor;
    return {...cursor,identity:row.identity};
  }
  function measure(target){
    check();
    const actor=game.getState().actor;
    if(!target)return {label:'Sphere rise',value:origin.actor.y-actor.y};
    const row=inspectGeometry?.({id:target.id});
    if(!target.identity || !row?.display || row.id!==target.id || row.identity!==target.identity ||
       !row.field || row.field==='hidden' || row.outside)throw Error('Selected geometry is no longer visible.');
    const {lower,upper}=row.display;
    const value=Math.hypot(actor.x-(lower[0]+upper[0])/2,actor.z-(lower[2]+upper[2])/2);
    if(!Number.isFinite(value))throw Error('Selected geometry is unavailable.');
    return {label:'XZ distance to '+row.identity,value};
  }
  async function procedure({first,then,otherwise,target,threshold},here){
    if(!Number.isFinite(threshold)||Math.abs(threshold)>1e7)throw Error('Choose a finite threshold in plate units.');
    const [a,b,c]=[first,then,otherwise].map(validate);
    measure(target);
    const initial=await replay(a,here);
    if(initial.stopped || !here())return {stopped:true,ticks:initial.ticks};
    const {label,value}=measure(target),taken=value<threshold,next=taken?b:c;
    const final=await replay(next,here,false);
    return {label,value,threshold,taken,name:next.name,ticks:initial.ticks+final.ticks,
      stopped:final.stopped,trace:digest([initial.trace,final.trace])};
  }
  park();
  return {move,record,finish,stop,close,available,replay,validate,inspect,measure,procedure,
    get recording(){return recording?structuredClone(recording):null;},
    get progress(){return active?.progress()??null;}};
}
