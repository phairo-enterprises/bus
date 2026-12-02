// A receipt represents a specific payload and its recipient. Traversal is
// optional evidence and has no authority to complete a handoff.
function named(value){return typeof value==='string' && value.trim().length>0;}

export function openCustody({id,kind,space,payloadId,sender,recipient,carrier,amount,unit}){
  if(kind!=='physical-food' && kind!=='digital-money')throw new TypeError('Unknown custody payload kind.');
  if(space!=='physical' && space!=='simulated')throw new TypeError('Choose a physical or simulated record.');
  if(![id,payloadId,sender,recipient].every(named) || sender===recipient)
    throw new TypeError('Custody needs an identified payload, sender and distinct recipient.');
  if(carrier!=null && (!named(carrier) || carrier===sender || carrier===recipient))
    throw new TypeError('Choose a distinct carrier for this delivery.');
  if(kind==='digital-money' && (!Number.isSafeInteger(amount) || amount<=0 || !named(unit)))
    throw new TypeError('Digital money needs a positive integer amount and its unit.');
  return {id,kind,space,payloadId,sender,recipient,carrier:carrier??null,holder:sender,status:'open',receipt:null,
    ...(kind==='digital-money'?{amount,unit}:{})};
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
  const pickup=record.status==='open' && record.carrier!==null;
  if(to!==(pickup?record.carrier:record.recipient))throw new Error('This handoff is addressed to another recipient.');
  const receipt={id:record.id,kind:record.kind,space:record.space,from,to,payloadId,intact:true,receivedAt,
    ...(record.kind==='digital-money'?{amount:record.amount,unit:record.unit}:{})};
  return {...record,holder:to,status:pickup?'in-transit':'delivered',...(pickup?{pickupReceipt:receipt}:{}),receipt};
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
