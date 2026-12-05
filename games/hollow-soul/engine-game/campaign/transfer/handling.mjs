// Crosswell stores these six actions in one chronological journal. Project its
// receipts onto the original v22 receiver and v23 handling reducers.
import {TRANSFER_ACTIONS,assertNativeTransfer,advanceNativeTransfer,nativeTransferView,preflightNativeTransfer} from './native-transfer-v23.mjs';
import {RECEIVER_ACTIONS,advanceNativeReceiver} from './native-receiver-v22.mjs';

export const handlingActions = [...TRANSFER_ACTIONS,...RECEIVER_ACTIONS];
export const handlingText = {
  TAKE_TRANSFER_EQUIPMENT:['Take the insulated harness','The insulated harness is now in your custody.'],
  PICKUP_TRANSFER_COMPONENT:['Lift the sealed regulator assembly','The harness carries the sealed assembly. Walk it through the inner passage to the isolated receiver.'],
  SEAT_TRANSFER_COMPONENT:['Seat the assembly in the matching receiver','The assembly is seated in the isolated receiver. The operating load has yet to be verified.']
};

function projection(r) {
  const s=r.transferPreparation;
  const receipts=s.records.map(({ordinal,...receipt},i)=>{
    if (ordinal!==i+1 || (i && s.records[i-1].sequence>=receipt.sequence) || !handlingActions.includes(receipt.type)) throw Error('TRANSFER_RECEIPT_ORDER');
    return receipt;
  });
  const receiver=receipts.filter(row=>RECEIVER_ACTIONS.includes(row.type));
  const handling=receipts.filter(row=>TRANSFER_ACTIONS.includes(row.type));
  return {...r, transferReceiver:{schema:'native-transfer-receiver.v22',inspected:receiver.length>0,isolated:s.isolated,records:receiver},
    transferHandling:{schema:'native-transfer-handling.v23',equipmentInspected:handling.length>0,equipmentOwner:s.ownerID,phase:s.phase,carrierID:s.carrierID,records:handling}};
}
export function validateHandling(r,time) { assertNativeTransfer(projection(r),time); }
export function handlingView(r) { return nativeTransferView(projection(r)); }
export function checkCarry(r,action) {
  if(r.transferPreparation.phase==='carried') preflightNativeTransfer(projection(r),action);
}
export function advanceHandling(r,action) {
  const state=projection(r);
  const receiver=RECEIVER_ACTIONS.includes(action.type);
  const next=receiver?advanceNativeReceiver(state,action):advanceNativeTransfer(state,action);
  const s=r.transferPreparation;
  return {phase:receiver?s.phase:next.phase,carrierID:receiver?s.carrierID:next.carrierID,
    ownerID:receiver?s.ownerID:next.equipmentOwner,isolated:receiver?next.isolated:s.isolated,
    records:[...s.records,{...next.records.at(-1),ordinal:s.records.length+1}]};
}
export function handlingOptions(r) {
  const records=[...r.transferPreparation.records,...r.campaign.records];
  let actionId='transfer-preview';
  while(records.some(row=>row.actionID===actionId)) actionId+='x';
  const logicalTime=Math.max(0,...records.map(row=>row.sequence))+1;
  return handlingActions.flatMap(type=>{
    try { advanceHandling(r,{type,characterId:r.bodies.avatar.id,actionId,logicalTime}); return [{type,payload:{}}]; }
    catch { return []; }
  });
}
