/** First regional sequence: original, UNSELECTED playable story candidate.
 * Names remain candidates; HERO does not select either fixed protagonist, gender,
 * soul mapping or party chronology. No economy, helmet opening, note custody,
 * equipment check, unseen companion speech or shortcut geometry is implemented.
 */
const freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v);}return v;};
const scene=(id,sceneId,label,objectId,u,v,kind,facts,extra={})=>({id,sceneId,label,objectId,anchor:{u,v},range:1,kind,facts,...extra});
export const REGIONAL_STORY_SCHEMA='experimental-regional-story-state.v1';
export const REGIONAL_STORY_RULE_SCHEMA='experimental-object-local-regional-story-authority.v1';
export const REGIONAL_STORY_PHASE='EXPERIMENTAL_LOCAL_REGIONAL_STORY';
export const REGIONAL_STORY_NPCS=freeze([
 {id:'counter-worker',label:'Counter worker',objectId:'starter:A0',anchor:{u:200,v:-98},status:'present'},
 {id:'Sella',label:'Sella (candidate)',objectId:'starter:A3',anchor:{u:172,v:-66},status:'present'},
 {id:'yard-worker',label:'Yard worker',objectId:'starter:B1',anchor:{u:296,v:30},status:'present'},
 {id:'Tovan',label:'Tovan (candidate)',objectId:'node:J0',anchor:{u:200,v:30},status:'present'},
 {id:'Brin',label:'Brin (candidate)',objectId:'starter:K0',anchor:{u:232,v:126},status:'present'}
]);
export const REGIONAL_STORY_INTERACTIONS=freeze([
 scene('ASK_COUNTER','FL01','Ask at the counter','starter:A0',200,-98,'dialogue',['sluice-route','kilnreach-destination'],{npcId:'counter-worker'}),
 scene('READ_SLUICE_NOTICE','FL01','Read the dry-stair notice','starter:A1',200,-66,'plate',['sluice-route']),
 scene('ASK_SELLA','FL02','Ask about the stopped wheel','starter:A3',172,-66,'dialogue',['old-fitting-clue'],{npcId:'Sella'}),
 scene('RELIEVE_SLUICE_LOAD','FL02','Relieve the wheel load','starter:A3',168,-60,'mechanism',[],{machine:'sluice',from:'jammed',to:'unloaded'}),
 scene('CLEAR_SLUICE_JAM','FL02','Remove the unloaded jam','starter:A3',164,-70,'mechanism',['witnessed-old-fitting-work'],{machine:'sluice',from:'unloaded',to:'restored'}),
 scene('INSPECT_SLUICE_RESULT','FL02','Inspect the restored wheel','starter:A3',172,-66,'inspection',['seen-restored-sluice'],{requiresMachine:'sluice',requiresPhase:'restored'}),
 scene('PREPARE_TINWATER_BIKE_REPAIR','FL03','Prepare bike repair at the parts bench','starter:B0',328,30,'mechanism',[],{machine:'tinwaterBike',from:'unrepaired',to:'prepared',requiresFact:'intake-route'}),
 scene('REPAIR_TINWATER_BIKE','FL05B','Repair your bike at the stand','starter:B2',264,30,'mechanism',['tinwater-bike-repaired'],{machine:'tinwaterBike',from:'prepared',to:'repaired'}),
 scene('READ_INTAKE_MARK','FL03','Inspect the parts-bench mark','starter:B0',328,30,'plate',['intake-route']),
 scene('ASK_YARD_WORKER','FL03','Ask about the old test mount','starter:B1',296,30,'dialogue',['intake-route'],{npcId:'yard-worker'}),
 scene('INSPECT_INTAKE_MOUNT','FL04','Inspect the worn test mount','starter:B3',296,54,'inspection',['old-mount-clue']),
 scene('SEAT_INTAKE_TEST','FL04','Seat the local test cradle','starter:B3',292,62,'mechanism',[],{machine:'intake',from:'untested',to:'seated'}),
 scene('RUN_INTAKE_TEST','FL04','Run the old-pressure test','starter:B3',300,68,'mechanism',['witnessed-old-line-test'],{machine:'intake',from:'seated',to:'proven'}),
 scene('INSPECT_INTAKE_RESULT','FL04','Inspect the running assembly','starter:B3',296,54,'inspection',['seen-proven-intake'],{requiresMachine:'intake',requiresPhase:'proven'}),
 scene('READ_WATERLINE_MARKER_A','FL05A','Read the Waterline marker','starter:A2',200,-34,'plate',['waterline-destination']),
 scene('READ_WATERLINE_MARKER_B','FL05B','Read the Waterline marker','starter:B2',264,30,'plate',['waterline-destination']),
 scene('ASK_TOVAN','FL06','Ask Tovan about the road','node:J0',200,30,'dialogue',['met-tovan','pump-return-instruction'],{npcId:'Tovan'}),
 scene('INSPECT_WATERLINE_COUPLING','CANDIDATE-WATERLINE-SURVEY','Candidate task: inspect the coupling','node:J0',200,30,'inspection',[],{machine:'waterlineSurvey',from:'unstarted',to:'coupling-observed',requiresFact:'met-tovan',range:0}),
 scene('CHECK_WATERLINE_SUPPORT','CANDIDATE-WATERLINE-SURVEY','Candidate task: check the support','node:J0',196,30,'inspection',[],{machine:'waterlineSurvey',from:'coupling-observed',to:'support-observed',range:0}),
 scene('REPORT_WATERLINE_COMPARISON','CANDIDATE-WATERLINE-SURVEY','Candidate task: report the comparison','node:J0',200,30,'dialogue',[],{machine:'waterlineSurvey',from:'support-observed',to:'reported',npcId:'Tovan',range:0}),
 scene('READ_PUMP_PLATE','FL06','Read the pump maintenance plate','node:J0',202,32,'plate',['pump-return-instruction']),
 scene('READ_FEED_PLATE','FL07','Read the return-before-lift plate','node:R1E',168,30,'plate',['pump-return-instruction']),
 scene('INSPECT_RELEASE','FL08','Inspect the released control','node:R1K',136,78,'inspection',['seen-gate-release'],{requiresRelease:true}),
 scene('ASK_BRIN','FL10','Ask Brin about the return line','starter:K0',232,126,'dialogue',['met-brin','measure-gate-lead'],{npcId:'Brin',requiresRelease:true}),
 scene('READ_KILNREACH_BOARD','FL10','Read the local work notice','starter:K0',234,128,'plate',['measure-gate-lead'],{requiresRelease:true})
]);
export const REGIONAL_STORY_FACTS=freeze([...new Set(REGIONAL_STORY_INTERACTIONS.flatMap(s=>s.facts))]);
export const REGIONAL_STORY_SCOPE=freeze({
 status:'UNSELECTED first-region integration candidate', structureConfidence:'high', dialogueConfidence:'medium', namingConfidence:'low',
 locked:['physical city-to-own-bike departure','only final release awards one finite story credit','actor knowledge is not world completion'],
 revisionReasons:['Replaced role-named speeches with neutral HERO until identities are assigned.','Bound local mechanism actions and lasting results to real starter anchors.','Retained physical v38 backtrack; no shorter stair claimed.','Kept optional early mechanisms independent of bike departure and first release.','Replaced price and admission promises with an observed next-region lead.'],
 exclusions:['owner helmet opening','owner economy and prices','note or handle inventory transfer','equipment or unarmed state','party and switching rules','full campaign completion','native-device acceptance']
});
export function regionalStoryLines(interactionId,variant){
 const lines={
 PREPARE_TINWATER_BIKE_REPAIR:[['ACTION','You prepare the bike repair at the parts bench. The repair must still be completed at your bike stand.']],
 REPAIR_TINWATER_BIKE:[['ACTION','You complete the prepared repair on your own bike. It is now ready to mount.']],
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
 INSPECT_WATERLINE_COUPLING:[['CANDIDATE OBSERVATION','At the coupling, you feel a steady vibration. This is a local observation, not a diagnosis.']],
 CHECK_WATERLINE_SUPPORT:[['CANDIDATE OBSERVATION','At the support, you feel vibration too. The comparison does not establish its cause.']],
 REPORT_WATERLINE_COMPARISON:[['HERO','I felt it at the support too. I have not found the cause.'],['TOVAN (CANDIDATE)','Then those are two places to check when we can work on this line.']],
 READ_PUMP_PLATE:[['PLATE','Open pump return before mill gate lift. Service route returns to this shelter.']],
 READ_FEED_PLATE:[['PLATE','Release return before gate lift. Interrupt feed, stabilize regulator, then operate the final release.']],
 INSPECT_RELEASE:[['OBSERVATION','The final control is spent. The outside gate is open. The existing service route leads back to the parked bike.']],
 ASK_BRIN:variant==='revisit'?[['BRIN','Ask about the return line at Measure Gate. A work request is not permission to go everywhere.']]:[['HERO','Where do these fittings come from?'],['BRIN','The returns district, at Measure Gate.'],['BRIN','The outside fault is sending more back than they are making. If you go to the works, ask about the return line.'],['HERO','Will they let me in?'],['BRIN','They check individual work requests at the gate. Ask there. That is one floor, not the whole empire.']],
 READ_KILNREACH_BOARD:[['NOTICE','Measure Gate returns district: ask at the local work desk about the outside return-line fault. Admission is checked there. This notice grants no credential.']]
 };
 return (lines[interactionId]??[]).map(([speaker,text])=>({speaker,text}));
}
/** Explicit physical access points for the retained recovery packet policy.
 * No price, extra capacity, free top-up, automatic delivery or new resource rule. */
export const REGIONAL_RECOVERY_SOURCES=freeze({
 J0:{id:'UNSELECTED-J0-support-packet-source',objectId:'node:J0',anchor:{u:200,v:30}},
 A:{id:'UNSELECTED-A2-support-packet-source',objectId:'starter:A2',anchor:{u:200,v:-34}},
 B:{id:'UNSELECTED-B2-support-packet-source',objectId:'starter:B2',anchor:{u:264,v:30}}
});
