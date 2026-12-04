// Authored presentation from the Windows Crosswell-v47 edition, experiments/object-local-motion.
// Keys and variants match the original regional-story, imperial-story, Return Works,
// service-route, return-repair and final-release content. Authority records select the text.

export const regionalScenes = new Map([
  ["ASK_COUNTER", {"label":"Ask at the counter","room":"starter:A0","x":200,"y":-98}],
  ["READ_SLUICE_NOTICE", {"label":"Read the dry-stair notice","room":"starter:A1","x":200,"y":-66}],
  ["ASK_SELLA", {"label":"Ask about the stopped wheel","room":"starter:A3","x":172,"y":-66}],
  ["RELIEVE_SLUICE_LOAD", {"label":"Relieve the wheel load","room":"starter:A3","x":168,"y":-60}],
  ["CLEAR_SLUICE_JAM", {"label":"Remove the unloaded jam","room":"starter:A3","x":164,"y":-70}],
  ["INSPECT_SLUICE_RESULT", {"label":"Inspect the restored wheel","room":"starter:A3","x":172,"y":-66}],
  ["READ_INTAKE_MARK", {"label":"Inspect the parts-bench mark","room":"starter:B0","x":328,"y":30}],
  ["ASK_YARD_WORKER", {"label":"Ask about the old test mount","room":"starter:B1","x":296,"y":30}],
  ["INSPECT_INTAKE_MOUNT", {"label":"Inspect the worn test mount","room":"starter:B3","x":296,"y":54}],
  ["SEAT_INTAKE_TEST", {"label":"Seat the local test cradle","room":"starter:B3","x":292,"y":62}],
  ["RUN_INTAKE_TEST", {"label":"Run the old-pressure test","room":"starter:B3","x":300,"y":68}],
  ["INSPECT_INTAKE_RESULT", {"label":"Inspect the running assembly","room":"starter:B3","x":296,"y":54}],
  ["READ_WATERLINE_MARKER_A", {"label":"Read the Waterline marker","room":"starter:A2","x":200,"y":-34}],
  ["READ_WATERLINE_MARKER_B", {"label":"Read the Waterline marker","room":"starter:B2","x":264,"y":30}],
  ["ASK_TOVAN", {"label":"Ask Tovan about the road","room":"node:J0","x":200,"y":30}],
  ["READ_PUMP_PLATE", {"label":"Read the pump maintenance plate","room":"node:J0","x":202,"y":32}],
  ["READ_FEED_PLATE", {"label":"Read the return-before-lift plate","room":"node:R1E","x":168,"y":30}],
  ["INSPECT_RELEASE", {"label":"Inspect the released control","room":"node:R1K","x":136,"y":78}],
  ["ASK_BRIN", {"label":"Ask Brin about the return line","room":"starter:K0","x":232,"y":126}],
  ["READ_KILNREACH_BOARD", {"label":"Read the local work notice","room":"starter:K0","x":234,"y":128}]
]);

export function regionalStoryLines(interactionId,variant){
 const lines={
 ASK_COUNTER: variant==='revisit'?[['COUNTER WORKER','The dry stair is still the way down. Kilnreach is beyond the outside road.']]:[['HERO','Where does the workshop stair lead?'],['COUNTER WORKER','Lower Sluice. Sella is below; the wheel keeps catching.'],['HERO','And the road?'],['COUNTER WORKER','Waterline first. Kilnreach, if the mill road opens.']],
 READ_SLUICE_NOTICE:[['NOTICE','Lower Sluice landing closed. Workshop access by dry stair.']],
 ASK_SELLA:variant==='restored'?[['SELLA','The old fitting holds under its load. The newer one is still on the bench.']]:variant==='revisit'?[['SELLA','Relieve the load before you remove the jam.']]:[['SELLA','Stay on the dry side until that stops.'],['HERO','What is catching?'],['SELLA','That polished shoulder. The new fitting will not seat. Relieve the load first.']],
 RELIEVE_SLUICE_LOAD:[['ACTION','The support takes the load. The stopped wheel no longer bears against the jam.']],
 CLEAR_SLUICE_JAM:[['ACTION','You remove the unloaded jam. The old fitting carries the load and the landing wheel turns.'],['HERO','The old one holds.']],
 INSPECT_SLUICE_RESULT:[['OBSERVATION','The wheel keeps turning. The newer fitting remains on the bench.']],
 READ_INTAKE_MARK:[['MARK','Old-line test mount. Dry Intake is reached by the marked stair.']],
 ASK_YARD_WORKER:variant==='revisit'?[['YARD WORKER','The dry intake test does not decide whether a whole frame can be saved.']]:[['HERO','Where can I see this mount under load?'],['YARD WORKER','Dry Intake. Use the stair. The old assembly still turns there.']],
 INSPECT_INTAKE_MOUNT:[['OBSERVATION','The worn mount matches the old-line test cradle. The working assembly is not loose cargo.']],
 SEAT_INTAKE_TEST:[['ACTION','You seat the existing local test cradle. Nothing is removed from the room or added to inventory.']],
 RUN_INTAKE_TEST:[['ACTION','The old-pressure test runs. The fitted piece holds and the assembly continues moving.'],['HERO','It holds at this setting.']],
 INSPECT_INTAKE_RESULT:[['OBSERVATION','The assembly remains in service. The completed test does not reset.']],
 READ_WATERLINE_MARKER_A:[['MARKER','Waterline: follow the outside approach.']],
 READ_WATERLINE_MARKER_B:[['MARKER','Waterline: follow the outside approach.']],
 ASK_TOVAN:variant==='released-return'?[['TOVAN','Did the return open?'],['HERO','Yes. The pressure fell before the gate moved.'],['TOVAN','Not this line, then.'],['OBSERVATION','He lifts his hand from the vibrating pipe, then puts it back.']]:variant==='released-first'?[['HERO','The mill gate is open.'],['TOVAN','That did not clear this line.']]:variant==='revisit'?[['TOVAN','Open the return before you lift the gate. The plate repeats it.']]:[['HERO','The mill road is shut.'],['TOVAN','The gate below is holding against the pressure. Open the return first.'],['OBSERVATION','Tovan points toward the pump entrance. The nearby plate repeats the instruction.']],
 READ_PUMP_PLATE:[['PLATE','Open pump return before mill gate lift. Service route returns to this shelter.']],
 READ_FEED_PLATE:[['PLATE','Release return before gate lift. Interrupt feed, stabilize regulator, then operate the final release.']],
 INSPECT_RELEASE:[['OBSERVATION','The final control is spent. The outside gate is open. The existing service route leads back to the parked bike.']],
 ASK_BRIN:variant==='revisit'?[['BRIN','Ask about the return line at Measure Gate. A work request is not permission to go everywhere.']]:[['HERO','Where do these fittings come from?'],['BRIN','The returns district, at Measure Gate.'],['BRIN','The outside fault is sending more back than they are making. If you go to the works, ask about the return line.'],['HERO','Will they let me in?'],['BRIN','They check individual work requests at the gate. Ask there. That is one floor, not the whole empire.']],
 READ_KILNREACH_BOARD:[['NOTICE','Measure Gate returns district: ask at the local work desk about the outside return-line fault. Admission is checked there. This notice grants no credential.']]
 };
 return (lines[interactionId]??[]).map(([speaker,text])=>({speaker,text}));
}

export const sceneLabels = {
  REQUEST_IMPERIAL_WORK: "Make the local work request",
  ACCEPT_IMPERIAL_ADMISSION: "Have this work-floor request checked",
  INSPECT_IMPERIAL_CLUE: "Inspect F17 entry and packing receipt",
  REQUEST_RETURN_WORKS: "Ask Davi to inspect the return line",
  INSPECT_RETURN_PIECE: "Inspect T1 at the receiving tray",
  START_RETURN_CYCLE: "Send this T1 through the return",
  HOLD_RETURN_FEED: "Ask Davi to hold the feed for service inspection",
  INSPECT_RETURN_GUIDE: "Inspect the guide edge beside the return track",
  STORE_DAMAGED_T1: "Store damaged T1 on its rack",
  INSPECT_RECEIVER_STOP: "Inspect the displaced receiver stop",
  SEAT_RECEIVER_STOP: "Seat the receiver stop",
  INSPECT_VERIFICATION_PIECE: "Inspect verification piece T2",
  LOAD_VERIFICATION_PIECE: "Load the same T2 onto the empty tray",
  START_VERIFICATION_CYCLE: "Run the next verification cycle",
  RELEASE_SERVICE_ROAD: "Release service-road interlock",
  READ_ARCHIVE_NOTICE: "Read Archive notice N1"
};

const imperialLines = {
  REQUEST_IMPERIAL_WORK: [{"speaker":"HERO","text":"Is there inspection work?"},{"speaker":"CLERK","text":"I can open a local request for your assigned floor."},{"speaker":"HERO","text":"Open it."},{"speaker":"CLERK","text":"Your request is on the board."}],
  ACCEPT_IMPERIAL_ADMISSION: [{"speaker":"GATE WORKER","text":"Your assigned floor only. The return passage stays open."}],
  INSPECT_IMPERIAL_CLUE: [{"speaker":"FRAME ENTRY","text":"Frame F17: removed from order. Return-floor inspection pending."},{"speaker":"ASSOCIATED PACKING RECEIPT","text":"Frame F17. Listed contents: fitting K17."},{"speaker":"HERO","text":"The frame and the fitting are separate entries."}]
};

const recoveryClue = {
 label:'Inspect K17 and its test report',
 lines:[{speaker:'LABEL',text:'Fitting K17: old-intake test passed. Current-setting test not recorded. Refer to the return floor.'},
   {speaker:'HERO',text:'This only reports the old setting.'}]
};

export function imperialInteraction(type,workApproach) {
 if(type==='INSPECT_IMPERIAL_CLUE' && workApproach==='recovery')return recoveryClue;
 if(imperialLines[type])return {label:sceneLabels[type],lines:imperialLines[type]};
}

export function returnWorksLabel(r,type){
 return type==='INSPECT_RETURN_PIECE'&&r.returnWorks.piece.condition==='damaged'?'Inspect T1 and receiver':sceneLabels[type];
}
export function returnWorksLines(r,type,{repeat=false,knowledgeBranch=null}={}){
 const s=r.returnWorks;
 if(type==='REQUEST_RETURN_WORKS'){
  if(repeat)return [{speaker:'DAVI',text:'The lane is still open.'}];
  const branch=knowledgeBranch??(r.imperialStory.clue?(r.imperialStory.workApproach==='dispatch'?'dispatch-record':'recovery-report'):'no-clue'),clue=branch!=='no-clue',dispatch=branch==='dispatch-record';
  const approach=clue?(dispatch?[{speaker:'HERO',text:'The frame entry says inspection is pending. The receipt lists K17 as its contents.'},{speaker:'DAVI',text:'Keep the two marks separate. Which return did you come to check?'}]:[{speaker:'HERO',text:'The report says K17 passed at the old setting. There is no current test recorded.'},{speaker:'DAVI',text:'Then that is all it tells you.'}]):[{speaker:'HERO',text:'What is being inspected?'},{speaker:'DAVI',text:'The return line. Pieces leave this floor whole and come back damaged.'}];
  return [...approach,...(clue?[{speaker:'DAVI',text:'The return line. Pieces leave this floor whole and come back damaged.'}]:[]),{speaker:'HERO',text:'Let me check the line.'},{speaker:'DAVI',text:'The marked lane. Leave through the public hall.'},...(branch==='recovery-report'?[{speaker:'HERO',text:'I have not tested K17.'},{speaker:'DAVI',text:'Then leave its result as reported. Look at this one.'}]:[]),{speaker:'DAVI',text:'This piece passed the local check.'}];
 }
 if(type==='START_RETURN_CYCLE')return [{speaker:'HERO',text:'I will send this one through the return.'},{speaker:'DAVI',text:'Stand clear of the tray.'}];
 if(type==='INSPECT_RETURN_PIECE'){
  if(s.piece.condition==='intact')return [{speaker:'T1',text:'Identity mark T1. The marked edge is intact.'},{speaker:'HERO',text:'It is whole here.'}];
  const sawIntact=s.inspections.intact?.actorID===r.bodies.avatar.id;
  const lines=[{speaker:'T1',text:'Identity mark T1. A crack now crosses the marked edge.'},...(sawIntact?[{speaker:'HERO',text:'It was whole when it left here.'},{speaker:'DAVI',text:'It came back like that.'},{speaker:'HERO',text:'Somewhere on the return, then.'}]:[{speaker:'DAVI',text:'It left here whole. Look at the returning edge.'},{speaker:'HERO',text:'That is where the crack is now.'}])];
  const repair=r.returnRepair,receipt=repair?.diagnosticReceipt,jaw=repair?.jaw?.body?.positionBits;
  // Original return-repair diagnostic selector: contact needs the same jaw pose,
  // not just the retained receipt of an earlier stroke. Missing facts add no claim.
  if(receipt?.jawAfterBits&&jaw){
   const touching=repair.t1Placement==='tray'&&receipt.plateContact===true&&
    jaw.u===receipt.jawAfterBits.u&&jaw.v===receipt.jawAfterBits.v;
   lines.push({speaker:'HERO',text:touching?'The receiving jaw is against the cracked edge.':
    repair.t1Placement==='rack'?'T1 remains damaged on its rack.':'The receiving jaw has retracted. T1 remains damaged.'});
  }
  return lines;
 }
 return [];
}

export function serviceRouteLines(_r,type,{repeat=false}={}){
 if(type==='INSPECT_RETURN_GUIDE')return [{speaker:'HERO',text:'There is a gap between the guide and the marked lane.'}];
 if(type!=='HOLD_RETURN_FEED')return [];
 if(repeat)return [{speaker:'DAVI',text:'The feed is held. The inspection lane is clear.'}];
 return [{speaker:'DAVI',text:'I can stop the line.'},{speaker:'HERO',text:'Then stop it while I look.'},{speaker:'DAVI',text:'The waiting returns stay outside.'},{speaker:'HERO',text:'They stay outside until we know what this does to them.'},{speaker:'DAVI',text:'All right. I will hold the feed.'}];
}

export function returnRepairLines(r,type){
 const texts={STORE_DAMAGED_T1:'T1 stays damaged. Its marked rack is clear of the receiving tray.',INSPECT_RECEIVER_STOP:'The stop is displaced from the jaw sweep. It cannot arrest the receiving stroke there.',SEAT_RECEIVER_STOP:'The same stop is seated across the receiving jaw path.',LOAD_VERIFICATION_PIECE:'The inspected T2 is moved from its rack onto the empty receiving tray.',START_VERIFICATION_CYCLE:'The production feed stays held. Stand outside the service lane for this test.',INSPECT_VERIFICATION_PIECE:r.returnRepair.phase==='verified'?'The same T2 has returned intact twice. This verifies the repair; final release is still pending.':'T2 identity mark. Its marked edge is intact.'};
 const lines=[{speaker:type==='INSPECT_VERIFICATION_PIECE'?'T2':'HERO',text:texts[type]??''}];
 if(type==='INSPECT_VERIFICATION_PIECE'&&r.returnRepair.cycles.at(-1)?.receipt?.stoppedByBlock)lines.push({speaker:'HERO',text:'The jaw is against the seated stop, clear of T2. The marked edge is intact.'});
 return lines;
}

export const finalControlLines = [{"speaker":"CONTROL","text":"Inspection hold: Old Service Road. Before release, record two intact returns of the same test piece with the stop seated. Road release leaves the production feed held."}];
