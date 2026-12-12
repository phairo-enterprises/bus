// The gateway is the sealed box for an admitted pair. This transport keeps
// working when the low-latency channel stalls. It carries one script per seat
// per turn and two replay receipts, independently of the display frame rate.
import {reactionChoice,turnVector} from './strawman-turn.js';
import {renderRecovery} from './render-pressure-history.js';
export function createPeerTurns({race,request,now,linkHealthy,report}) {
  let round=0, current=null, command=null, inflight=false, retryAt=0;
  let pressureAt=-Infinity, playback=null, batch=null, localPlan=null;
  let contact=false,landed=[false,false],finished=false;
  let settings={size:500,automatic:true,choice:'continue',ability:'input',reaction:'continue',landing:'continue'};
  let firstWindow=true,pendingRecovery=0,repairTurnUsed=false;
  function queue(value) {
    command=value;retryAt=0;
  }
  function begin(source,id=round+1,continued=null) {
    if(current || finished)return false;
    round=id;localPlan=null;playback=batch=null;contact=false;landed=[false,false];
    const recovery=continued??(pendingRecovery?renderRecovery(pendingRecovery):null);
    if(recovery && !continued)pendingRecovery=0;
    if(recovery)source='rendering';
    current={round,source,recovery,phase:'waiting',serial:null,peer:true,automatic:settings.automatic,
      turnSizeMs:recovery?.size??settings.size,nextAt:now()+500,interval:500};
    queue({op:'turnHold',round,slot:race.hold(),source,...(recovery?.index===1?{recoveryTotal:recovery.total}:{})});
    return true;
  }
  function complete(resume) {
    if(batch)race.finishTurn(batch);
    const recovery=current.recovery;
    const next=recovery && recovery.index<recovery.total?renderRecovery(recovery.total,recovery.index+1):null;
    command=current=localPlan=playback=batch=null;
    if(resume && !pendingRecovery && !next){race.resume();pressureAt=-Infinity;firstWindow=true;repairTurnUsed=false;}
    else begin('network',round+1,next);
  }
  function observe(view) {
    if(!view || finished || view.round<round)return;
    if(current && view.round>round){
      // Both receipts were accepted before the gateway created the next round.
      if(current.phase!=='waiting' || !batch)return;
      complete(view.previousResume);
    }
    if(!current && view.round===round)return;
    if(!current)begin(view.source,view.round);
    if(view.round!==round)return;
    if(view.dispute){
      if(!current.dispute){
        current.dispute=view.dispute;current.phase='waiting';
        race.recordDispute(batch,view.dispute);
        queue({op:'turnDisputeSeen',round});
      }
      return;
    }
    if(view.held && command?.op==='turnHold')command=null;
    if(view.recovery && !current.anchored){
      current.recovery=renderRecovery(view.recovery.total,view.recovery.index);
      current.source='rendering';current.turnSizeMs=current.recovery.size;
    }
    if(view.seam!==null && !current.anchored){
      if(!race.seam(view.seam,round)){
        if(command?.op!=='turnMissingBoundary')queue({op:'turnMissingBoundary',round});
        return;
      }
      current.anchored=true;current.phase='planning';
      current.nextAt=now()+(current.recovery?.planningMs??(firstWindow?1500:500));firstWindow=false;
    }
    if(view.submitted && command?.op==='turnPlan')command=null;
    if(view.done && command?.op==='turnDone')command=null;
    if(view.plans && !playback){
      playback={plans:view.plans,step:0,length:Math.min(...view.plans.map(p=>p.length))};
      batch=race.turnStart();current.turnSizeMs=playback.length*1000/30;
      current.phase='playback';current.serial=round;current.script={wire:localPlan};
    }
    if(view.complete && playback?.step===playback?.length && batch)complete(view.resume);
  }
  function exchange() {
    if(!current || inflight || !command || now()<retryAt)return;
    const sent=command;
    inflight=true;
    request(sent).then(result=>{
      if(sent.op==='turnDisputeSeen' && !finished){
        finished=true;
        report(current.dispute.reason==='history'?'The shared movement history expired. Returning to the race pack.':
          'Turn replays disagreed. The disputed receipt was retained. Returning to the race pack.');
        return;
      }
      if(!finished)observe(result?.turn);
    }).catch(e=>{
      retryAt=now()+750;
      if(e.status===404 || e.status===410){finished=true;report('The admitted peer race ended.');}
    }).finally(()=>{inflight=false;});
  }
  function submit(draft) {
    if(current?.phase!=='planning' || localPlan)return false;
    const {choice,ability,reaction,size}=draft;
    localPlan=race.draft(choice,ability,reaction,current.recovery?.size??size,draft.landing);
    current.phase='waiting';
    if(!current.recovery){queue({op:'turnPlan',round,plan:localPlan});exchange();}
    return true;
  }
  function tick() {
    if(!current || finished)return;
    if(current.phase==='planning' && (current.recovery || settings.automatic) && now()>=current.nextAt)submit(settings);
    if(current.recovery && localPlan && current.phase==='waiting' && !current.sentPlan && now()>=current.nextAt){
      current.sentPlan=true;queue({op:'turnPlan',round,plan:localPlan});
    }
    exchange();
    if(current.phase!=='playback')return;
    const i=playback.step++;
    const pair=playback.plans.map((p,index)=>{
      const choice=reactionChoice('continue',contact,landed[index],p);
      return {...turnVector(p.x,p.z,choice),jump:p.jump && i===0};
    });
    const outcome=race.turnStep(pair);
    contact ||= outcome.contact;
    landed=landed.map((before,index)=>before||outcome.landed[index]);
    batch.commands.push(pair);
    if(playback.step===playback.length){
      current.phase='waiting';
      const recovery=current.recovery;
      const canResume=(!recovery || recovery.index===recovery.total) && !pendingRecovery;
      const ready=canResume && linkHealthy() && now()-pressureAt>=750;
      // A quick pong proves liveness even if its replay proof was lost.
      // Vote for one more sealed turn before resume discards the gap.
      // Bound this to one per direct generation for peers without repair.
      const retry=ready && !repairTurnUsed && Boolean(race.missingProofs());
      if(retry)repairTurnUsed=true;
      queue({op:'turnDone',round,end:race.turnReceipt(),healthy:ready && !retry});exchange();
    }
  }
  return {
    get active(){return current!==null;},get state(){return current;},
    begin,observe,submit,tick,stop(){finished=true;},
    configure(draft){settings={...draft};if(current?.phase==='planning' && !current.recovery)Object.assign(current,{automatic:settings.automatic,turnSizeMs:settings.size});},
    prepareRendering(total,continuation=false){
      if(current?.recovery)return;
      // After an agreed horizon both seats can use an ordinary sealed
      // rendering turn for fresh demand, including on existing gateways.
      if(continuation){if(!current)begin('rendering');return;}
      pendingRecovery=Math.max(pendingRecovery,total);
      if(!current)begin('rendering');
    },
    observePressure(time,link,draft,allowRendering=true){
      settings={...draft};
      if(link?.source==='rendering' && (!allowRendering || current?.recovery))link=null;
      if(link || !linkHealthy()){pressureAt=time;if(!current)begin(link?.source??'network');}
    },
    noteDisplayPressure(){pressureAt=now();}
  };
}
