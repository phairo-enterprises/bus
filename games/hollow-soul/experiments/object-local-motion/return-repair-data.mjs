/** Original editable receiving-end candidate, not recovered Evergrace data.
 * Each body retains its own plane. These explicit placement adapters are used
 * only for this local receiving operation, never as a shared world or height. */
const freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v);}return v;};
export const RETURN_REPAIR_T2_ID='return-works-T2';
export const RETURN_REPAIR_JAW_ID='return-works-receiving-jaw';
export const RETURN_REPAIR_STOP_ID='return-works-receiver-stop';
export const RETURN_REPAIR_T2=freeze({id:RETURN_REPAIR_T2_ID,universeId:'return-works-T2-own-plane',numericProfileId:'UNSELECTED-return-works-T2-eighth',position:{u:0,v:0},footprint:{minU:-.5,minV:-.5,maxU:.5,maxV:.5}});
export const RETURN_REPAIR_JAW=freeze({id:RETURN_REPAIR_JAW_ID,universeId:'return-works-receiving-jaw-own-plane',numericProfileId:'UNSELECTED-return-works-receiving-jaw-eighth',position:{u:0,v:1.75},footprint:{minU:-.5,minV:-.125,maxU:.5,maxV:.125}});
export const RETURN_REPAIR_STOP=freeze({id:RETURN_REPAIR_STOP_ID,universeId:'return-works-receiver-stop-own-plane',numericProfileId:'UNSELECTED-return-works-receiver-stop-eighth',position:{u:0,v:0},footprint:{minU:-.75,minV:-.125,maxU:.75,maxV:.125}});
export const RETURN_REPAIR_STOP_PLACEMENTS=freeze({displaced:{u:2,v:.875},seated:{u:0,v:.875}});
export const RETURN_REPAIR_STROKE=freeze({u:0,v:-1.25});
export const RETURN_REPAIR_ANCHORS=freeze({
 tray:{objectId:'works:O0',avatar:{u:244,v:164}},
 rack:{objectId:'works:O0',avatar:{u:246,v:164}},
 control:{objectId:'works:O0',avatar:{u:242,v:166}}
});
// Authored reference positions are adapters, not coordinates stored on bodies.
export const RETURN_REPAIR_PLACEMENTS=freeze({
 tray:{u:244,v:160},t1Rack:{u:240,v:160},t2Rack:{u:248,v:160}
});
export const RETURN_REPAIR_CONTACT_SCOPE=freeze({
 status:'UNSELECTED original finite receiving-stroke candidate',
 event:'Only a final actual arrival requests the stroke; neither loading nor initial overlap checks run it.',
 frame:'Explicit receiving-plane adapters for one jaw/stop query, followed by one jaw/piece query. No MAX readback.',
 damage:'A new visible crack is the authored consequence of interior jaw/plate overlap. No force, material, pressure or general damage formula is claimed.',
 numeric:'Exact binary fractions on explicitly injected eighth profiles. Not canonical LSE rationalizer precision.',
 rendering:'Plate must project as the same 1x1 contact envelope; older enlarged display is preserved in prior fixtures only.'
});
