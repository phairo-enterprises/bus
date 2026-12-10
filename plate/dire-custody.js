// A receipt represents a specific payload and its recipient. Traversal is
// optional evidence and has no authority to complete a handoff.
function named(value){return typeof value==='string' && value.trim().length>0;}

export function openCustody({id,kind,space,payloadId,sender,recipient,carrier,amount,unit,owner=sender,holder=sender}){
  if(!['physical-food','physical-payload','digital-money','digital-asset'].includes(kind))throw new TypeError('Unknown custody payload kind.');
  if(space!=='physical' && space!=='simulated')throw new TypeError('Choose a physical or simulated record.');
  if(kind==='digital-asset'){
    if(![id,payloadId,sender,owner,holder].every(named))throw new TypeError('Identify the asset, its owner and its holder.');
    // Standing custody may last indefinitely, including while an owner holds their own asset.
    if(recipient==null && carrier==null)return {id,kind,space,payloadId,sender,recipient:null,carrier:null,owner,holder,status:'held',receipt:null};
    if(holder!==sender)throw new TypeError('An addressed delivery starts with its sender.');
  }
  if(![id,payloadId,sender,recipient].every(named) || sender===recipient)
    throw new TypeError('Custody needs an identified payload, sender and distinct recipient.');
  if(carrier!=null && (!named(carrier) || carrier===sender || carrier===recipient))
    throw new TypeError('Choose a distinct carrier for this delivery.');
  if(kind==='digital-money' && (!Number.isSafeInteger(amount) || amount<=0 || !named(unit)))
    throw new TypeError('Digital money needs a positive integer amount and its unit.');
  return {id,kind,space,payloadId,sender,recipient,carrier:carrier??null,holder:sender,status:'open',receipt:null,
    ...(kind==='digital-money'?{amount,unit}:{}),...(kind==='digital-asset'?{owner}:{})};
}

export function handoffCustody(record,{from,to,payloadId,intact,receivedAt,amount,unit}){
  if(intact!==true)throw new Error('The recipient must confirm an intact payload.');
  if(payloadId!==record.payloadId)throw new Error('This payload belongs to another delivery.');
  if(record.kind==='digital-money' && (amount!==record.amount || unit!==record.unit))
    throw new Error('The received amount and unit must match the digital payment.');
  if(!Number.isSafeInteger(receivedAt) || receivedAt<0)throw new Error('Invalid receipt time.');
  // A retried handoff keeps the original receipt and time.
  if(record.receipt?.from===from && record.receipt.to===to)return record;
  if(record.status==='delivered')throw new Error('This delivery already has a receipt.');
  if(from!==record.holder)throw new Error('The handoff must come from the current holder.');
  if(record.receipt && receivedAt<record.receipt.receivedAt)throw new Error('Delivery cannot precede pickup.');
  if(record.kind==='digital-asset' && record.status==='held'){
    if(!named(to))throw new Error('Identify the new holder.');
    if(from===to)return record;
    return {...record,holder:to,receipt:{id:record.id,kind:record.kind,space:record.space,from,to,payloadId,intact:true,receivedAt}};
  }
  const pickup=record.status==='open' && record.carrier!==null;
  if(to!==(pickup?record.carrier:record.recipient))throw new Error('This handoff is addressed to another recipient.');
  const receipt={id:record.id,kind:record.kind,space:record.space,from,to,payloadId,intact:true,receivedAt,
    ...(record.kind==='digital-money'?{amount:record.amount,unit:record.unit}:{})};
  return {...record,holder:to,status:pickup?'in-transit':'delivered',...(pickup?{pickupReceipt:receipt}:{}),receipt};
}

// Receiving an asset leaves title with its owner until the owner conveys it.
export function transferAssetTitle(record,{from,to}){
  if(record.kind!=='digital-asset' || record.owner!==from || !named(to) || record.holder!==to)
    throw new Error('The asset owner can convey title to its current holder.');
  return {...record,owner:to};
}

export function openFoodDelivery({id,food,sender,recipient,carrier,pickedUpAt=0}){
  if(!named(carrier))throw new TypeError('A food delivery needs an identified carrier.');
  const order=openCustody({id,kind:'physical-food',space:'simulated',payloadId:food,sender,recipient,carrier});
  return handoffCustody(order,{from:sender,to:carrier,payloadId:food,intact:true,receivedAt:pickedUpAt});
}

export function receiveFoodDelivery(record,{restaurantId,carrier,food,intact,receivedAt}){
  if(record.kind!=='physical-food' || record.space!=='simulated')throw new Error('Choose an in-game food delivery.');
  if(restaurantId!==record.recipient)throw new Error('This delivery is for another restaurant.');
  if(carrier!==record.carrier)throw new Error('This delivery belongs to another carrier.');
  return handoffCustody(record,{from:carrier,to:restaurantId,payloadId:food,intact,receivedAt});
}

export function surveyPaymentReceipt({epoch,buyer,seller}){
  const order=openCustody({id:'survey-'+epoch,kind:'digital-money',space:'simulated',payloadId:'survey-credit-'+epoch,
    sender:buyer,recipient:seller,amount:1,unit:'sandbox credit'});
  return handoffCustody(order,{from:buyer,to:seller,payloadId:order.payloadId,intact:true,receivedAt:epoch,
    amount:1,unit:'sandbox credit'});
}
