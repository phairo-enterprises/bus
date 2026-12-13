// This local record is separate from the World position. Opening the stage
// must never overwrite an older parked scene or reissue a paid starter.
export const jungleKey='max.local-demo.jungle.v1';
// Retain the original receipt address for existing device and portable
// saves. Only one issued ticket can have a pending result at a time.
export const peaksReceiptKey='max.local-demo.peaks-result.v1';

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
  function current(){
    if(storage.getItem(jungleKey)!==prior || storage.getItem(peaksReceiptKey)!==pending)
      throw Error('The local race changed in another window.');
  }
  function store(key,text){
    storage.setItem(key,text);
    if(storage.getItem(key)!==text)throw Error('The local race could not be saved.');
  }
  function write(schedule,scene){
    const next={version:1,schedule,...(scene?{scene}:{})};
    const text=JSON.stringify(next);
    current();
    if(receipt){
      // An interruption between the write and removal also reopens as
      // the same result. Never replace a later ticket with this receipt.
      if(prior!==receipt.after){
        store(jungleKey,receipt.after);
        prior=receipt.after;
      }
      current();
      storage.removeItem(peaksReceiptKey);
      if(storage.getItem(peaksReceiptKey)!==null)throw Error('The pending result could not be retired.');
      pending=null;receipt=null;
      current();
    }
    if(text===prior)return;
    try{store(jungleKey,text);}
    catch(error){
      // Only the terminal outcome can close a previously issued entry.
      // A denied reservation must never fall back to another payment path.
      current();
      if(!prior || !sameEntry(JSON.parse(prior),next))throw error;
      const result={version:1,before:prior,after:text};
      const raw=JSON.stringify(result);
      store(peaksReceiptKey,raw);
      pending=raw;receipt=result;
      current();
      return;
    }
    prior=text;
  }
  return {saved,write,current,get pendingResult(){return Boolean(receipt);}};
}
