// This local record is separate from the World position. Opening the stage
// must never overwrite an older parked scene or reissue a paid starter.
export const jungleKey='max.local-demo.jungle.v1';
export const peaksReceiptKey='max.local-demo.peaks-result.v1';

function sameEntry(before,after){
  const origin=before?.schedule,result=after?.schedule;
  const a=origin?.ticket,b=result?.ticket;
  return a?.kind==='advance' && ['admitted','reserved'].includes(a.phase) &&
    b?.kind===a.kind && b.id===a.id && b.source===a.source && b.destination===a.destination &&
    b.phase==='finished' && b.full===true && !after.scene && before.version===1 && after.version===1 &&
    a.id===origin.issued && result.issued===a.id && result.claims===origin.claims && result.globs===0 &&
    result.banked===origin.banked+origin.globs;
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
      throw Error('The saved Peaks result does not match the device ticket.');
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
      // Only a completed paid visit can close a previously issued entry.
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
  return {saved,write,current};
}
