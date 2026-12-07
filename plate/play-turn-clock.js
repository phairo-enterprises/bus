import {createRenderPressureHistory,renderRecovery} from './render-pressure-history.js';

// A planning window has no simulation time. Playback always consumes exactly
// the submitted number of movement ticks, even if a later frame is delayed.
export function createPlayTurnClock(hz) {
  let previousMicros=null,remainder=0,slowFrames=0,healthySince=null;
  let turn=null,round=0,serial=0,observedPeer=null;
  let turnSizeMs=500,automatic=true,renderGraceUntil=0;
  const paintHistory=createRenderPressureHistory();

  function reset({sameScene=false}={}) {
    if(sameScene)paintHistory.held(Boolean(turn?.recovery || observedPeer?.state?.recovery));
    else paintHistory.reset();
    previousMicros=healthySince=turn=observedPeer=null;
    remainder=slowFrames=renderGraceUntil=0;
  }
  function begin(now,source,interval,recovery=null) {
    const planningMs=recovery?.planningMs??(turn?interval:Math.max(1500,interval));
    turn={round:++round,serial:null,phase:'planning',source,interval,recovery,
      nextAt:now+planningMs,turnSizeMs:recovery?.size??turnSizeMs,automatic,script:null,remaining:0};
    remainder=0;
  }
  function submit(script) {
    if(turn?.phase!=='planning' || !script)return false;
    turn.script=script;
    turn.phase='waiting';
    if(turn.recovery?.local)turn.nextAt=0;
    return true;
  }
  function prepared(round) {
    if(turn?.recovery?.local && turn.round===round && turn.phase==='planning')turn.nextAt=0;
  }
  function configure(size,auto) {
    if(size===500 || size===1000)turnSizeMs=size;
    if(typeof auto==='boolean')automatic=auto;
    if(turn?.phase==='planning' && !turn.recovery)Object.assign(turn,{turnSizeMs,automatic});
  }
  function advance(now,link=null,playing=true,readScript=()=>null,peer=null,allowShortTurns=true) {
    const micros=Math.round(now*1000);
    const elapsedMicros=previousMicros===null?0:Math.max(0,micros-previousMicros);
    previousMicros=micros;
    const elapsed=elapsedMicros/1000;
    slowFrames=elapsed>=50?slowFrames+1:0;
    const slow=elapsed>=150 || slowFrames>=3;
    const interval=Math.min(1500,Math.max(500,elapsed*2,link?.interval||0));
    const source=link?.source??(link?'network':'rendering');
    observedPeer=peer;
    const pressure=playing && allowShortTurns && (link && source==='network' ||
      peer && (slow || link) && now>=renderGraceUntil && paintHistory.allowFallback);
    if(peer?.active && slow && !peer.state?.recovery && paintHistory.allowFallback)peer.noteDisplayPressure();
    if(peer?.state?.recovery)paintHistory.held(true);
    if(!playing){paintHistory.held(Boolean(turn?.recovery));turn=null;}
    if(pressure)healthySince=null;
    else healthySince??=now;

    const finished=turn?.phase==='playback' && turn.remaining===0;
    if(playing && (!turn || finished || turn.phase==='planning' && !turn.recovery && turn.source==='rendering')){
      const recovery=turn?.recovery;
      const request=recovery || peer?.active?null:paintHistory.take(now);
      if(request){
        if(peer)peer.prepareRendering(request.total,request.continuation);
        else if(!request.continuation){
          // Local movement needs one preparation window. Shared races retain
          // the negotiated horizon and receipts from both participants.
          begin(now,'rendering',interval,{...renderRecovery(request.total),total:1,local:true});
        }
      }else if(finished){
        if(recovery && (!link || link.source==='rendering')){
          turn=null;renderGraceUntil=now+10000;
        }else if(!pressure && healthySince!==null && now-healthySince>=750)turn=null;
        else begin(now,pressure?source:turn.source,interval);
        return 0;
      }
    }
    if(pressure && !turn && !peer?.active && !peer?.begin(source))begin(now,source,interval);
    if(peer?.active)turn=null;

    if(turn){
      if(turn.phase==='planning' && (turn.recovery || automatic) && now>=turn.nextAt)submit(readScript());
      if(turn.phase==='waiting' && now>=turn.nextAt && !link?.waiting){
        turn.phase='playback';
        turn.serial=++serial;
        turn.remaining=Math.round(turn.turnSizeMs*hz/1000);
        remainder=0;
        return 0;
      }
      if(turn.phase!=='playback')return 0;
    }
    remainder+=Math.min(100000,elapsedMicros)*hz;
    let ticks=Math.floor(remainder/1000000);
    remainder-=ticks*1000000;
    if(turn){ticks=Math.min(ticks,turn.remaining);turn.remaining-=ticks;}
    return ticks;
  }
  function notePaint(now,cost,gap,overBudget,active,scene){
    const owner=turn??observedPeer?.state;
    if(owner){paintHistory.held(Boolean(owner.recovery));return;}
    paintHistory.note(now,cost,gap,overBudget,active,scene);
  }
  return {advance,reset,submit,configure,prepared,notePaint,get allowRenderFallback(){return paintHistory.allowFallback;},
    get preparationPending(){return paintHistory.preparationPending;},
    suspend(now){previousMicros=Math.round(now*1000);},
    defer(count){if(turn?.phase==='playback')turn.remaining+=count;},get state(){return turn;}};
}
