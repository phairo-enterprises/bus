// This local record is separate from the World position. Opening the stage
// must never overwrite an older parked scene or reissue a paid starter.
export const jungleKey='max.local-demo.jungle.v1';
// Retain the original receipt address for existing device and portable
// saves. Only one issued ticket can have a pending result at a time.
export const peaksReceiptKey='max.local-demo.peaks-result.v1';
// Local retry only. A World save or portable ticket must never supply
// evidence of an observed ranked crossing.
const timeRetryKey='max.local-demo.peaks-time-retry.v1';

function sameEntry(before,after){
  const origin=before?.schedule,result=after?.schedule;
  const a=origin?.ticket,b=result?.ticket;
  if(!a || !b || before.version!==1 || after.version!==1 || after.scene || b.remaining!==0 ||
     a.id!==origin.issued || result.issued!==a.id || b.kind!==a.kind || b.id!==a.id ||
     b.source!==a.source || b.destination!==a.destination)return false;
  if(a.kind==='advance')return ['admitted','reserved'].includes(a.phase) &&
    b.phase==='finished' && b.full===true && result.claims===origin.claims &&
    result.globs===0 && result.banked===origin.banked+origin.globs;
  // A registration can still be the last durable frame when both the
  // signal and the finish writes failed. Preserve the issued seat and
  // payment, including the defender fixed at the original reservation.
  if(a.kind!=='race' || !['reserved','racing'].includes(a.phase) ||
     ['number','owner','free','defender','absent'].some(key=>a[key]!==b[key]) ||
     result.banked!==origin.banked || JSON.stringify(result.peaks)!==JSON.stringify(origin.peaks))return false;
  if(b.phase==='forfeit')return a.phase==='reserved' && result.claims===origin.claims &&
    result.globs===origin.globs && result.winner===origin.winner;
  return b.phase==='finished' && b.full===true && (result.winner===b.owner)===(b.place===1) &&
    Number.isSafeInteger(b.coins) && b.coins>=0 && Number.isSafeInteger(b.extra) && b.extra>=0 &&
    result.globs===origin.globs+b.coins+b.extra && result.claims===origin.claims+(b.place===1?1:0);
}

export function jungleDevice(storage){
  let prior=storage.getItem(jungleKey),pending=storage.getItem(peaksReceiptKey);
  let saved=prior===null?null:JSON.parse(prior);
  if(prior!==null && (saved?.version!==1 || !saved.schedule || !saved.schedule.ticket))
    throw Error('Invalid saved Jungle ticket.');
  // A separate World save can describe a detached branch with exactly
  // the same ticket and clock. Recover only a confirmed device transition
  // bound to the complete original record, including any parked scene.
  let receipt;
  if(pending!==null){
    receipt=JSON.parse(pending);
    if(receipt?.version!==1 || !prior || (receipt.before!==prior && receipt.after!==prior) ||
        !sameEntry(JSON.parse(receipt.before),JSON.parse(receipt.after)))
      throw Error('The saved race result does not match the device ticket.');
    saved=JSON.parse(receipt.after);
  }
  let unconfirmed,retryTime,observedBest;
  function matches(main,raw){
    return storage.getItem(jungleKey)===main && storage.getItem(peaksReceiptKey)===raw;
  }
  function accept(next){
    prior=next.main;
    pending=next.raw;
    receipt=next.result;
    unconfirmed=null;
  }
  function current(){
    if(unconfirmed){
      if(matches(unconfirmed.main,unconfirmed.raw))return accept(unconfirmed);
    }else if(matches(prior,pending))return;
    throw Error('The local race changed in another window.');
  }
  function store(key,text,result=receipt,scene){
    if(text===null)storage.removeItem(key);
    else storage.setItem(key,text);
    const next={main:key===jungleKey?text:prior,raw:key===peaksReceiptKey?text:pending,result,scene};
    // Storage returned successfully. Retry only the read, including the
    // companion key. A later attempt must confirm the exact same pair.
    let ok;
    try{ok=matches(next.main,next.raw);}
    catch{
      try{ok=matches(next.main,next.raw);}
      catch(error){unconfirmed=next;throw error;}
    }
    if(!ok)throw Error(text===null?'The pending result could not be retired.':'The local race could not be saved.');
    accept(next);
  }
  function write(schedule,scene){
    const next={version:1,schedule,...(scene?{scene}:{})};
    const text=JSON.stringify(next);
    const confirmingReceipt=unconfirmed?.raw && unconfirmed.raw!==pending;
    current();
    // Check ownership before retrying a live personal time. Recheck the
    // evidence last so a newly durable time also retires the marker.
    const attempted=observedBest?.records.retry?.(observedBest.course);
    const retry=retryTime;
    retryTime=null;
    retry?.();
    if(attempted || retry)current();
    // A verified receipt completes the interrupted result write even while
    // the main file is full. Further changes still require promotion.
    if(confirmingReceipt && receipt.after===text)return;
    if(receipt){
      // An interruption between the write and removal also reopens as
      // the same result. Never replace a later ticket with this receipt.
      if(prior!==receipt.after)store(jungleKey,receipt.after);
      store(peaksReceiptKey,null,null);
    }
    if(text===prior)return;
    try{store(jungleKey,text,null,scene);}
    catch(error){
      // Only the terminal outcome can close a previously issued entry.
      // A denied reservation must never fall back to another payment path.
      if(unconfirmed)throw error;
      current();
      if(!prior || !sameEntry(JSON.parse(prior),next))throw error;
      const result={version:1,before:prior,after:text};
      store(peaksReceiptKey,JSON.stringify(result),result);
    }
  }
  function settlePeaks(file,records,delayed){
    const previous=unconfirmed;
    try{write(file);}
    catch(error){
      // Only the original write can leave a local time retry. A stale
      // window failing current() cannot overwrite a newer one.
      if(records && unconfirmed && unconfirmed!==previous &&
          (unconfirmed.result?.after??unconfirmed.main)===JSON.stringify({version:1,schedule:file})){
        try{storage.setItem(timeRetryKey,unconfirmed.raw??unconfirmed.main);}catch{}
      }
      throw error;
    }
    // Page hide or departure can confirm the live crossing without
    // another frame to call the normal finish writer.
    if(records)observedBest={records,course:file.ticket.destination};
    if(delayed)recoverTime(records,file.ticket,true);
  }
  function matchesTime(raw,after,marker){
    if(!raw)return false;
    if(marker!==null)return raw===marker;
    if(raw===after)return true;
    // A receipt can be promoted while personal records are unavailable.
    // The validated transition must end at the exact current main file.
    const result=JSON.parse(raw);
    return result?.version===1 && result.after===after &&
      sameEntry(JSON.parse(result.before),JSON.parse(after));
  }
  function recoverTime(records,ticket,observed=false,after=receipt?.after??prior,marker=pending){
    if(!records || ticket?.kind!=='advance' || ticket.phase!=='finished')return;
    try{
      if(observed)records.set(ticket.destination,ticket.ticks);
      const raw=storage.getItem(timeRetryKey);
      if(!matchesTime(raw,after,marker))return;
      if(!observed){
        current();
        records.set(ticket.destination,ticket.ticks);
      }
      if(records.retained(ticket.destination)){
        if(storage.getItem(timeRetryKey)===raw)storage.removeItem(timeRetryKey);
        return;
      }
    }catch{} // A time write cannot reopen an already settled race.
    // Keep the original verified pair while the same session advances.
    // Only a current device can retry, even after another local booking.
    retryTime=()=>recoverTime(records,ticket,false,after,marker);
  }
  return {saved,write,current,settlePeaks,recoverTime:records=>recoverTime(records,saved?.schedule.ticket),
    // A World checkpoint must not consume a pending device confirmation.
    get currentPair(){return unconfirmed?matches(unconfirmed.main,unconfirmed.raw):matches(prior,pending);},
    get pendingResult(){return Boolean(receipt);},
    get unconfirmedScene(){return unconfirmed?.scene;}};
}
