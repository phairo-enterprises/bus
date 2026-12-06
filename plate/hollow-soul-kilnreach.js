// The forecourt and its optional public-side observations share the native
// Brin and board placements. Looking at a prop conveys no work admission.
export const kilnreachRooms=['starter:K0','starter:K10','node:J1','imperial:W0','imperial:P0'];
export const kilnreachDoors=new Set(['starter:K10:to','starter:K10:from','imperial:W0:from','imperial:W0:to']);
export const packingMarks=[
  {id:'look-at-kiln-latch',label:'Look at the cupboard latch',x:229,y:130},
  {id:'look-at-loading-ticket',label:'Look at Brin’s loading ticket',x:236,y:123}
];
const line=(speaker,text)=>({speaker,text});
const look=text=>line('OBSERVATION',text);
export const packingExchange=[
  look('The shopkeeper sets a small iron latch against the cupboard on the packing-yard wall. A length of cord still hangs from the knob. Brin has parked his cart beside the padded trays of ceramic seals.'),
  line('SHOPKEEPER','Less than I paid last month.'),line('BRIN','That’s half the load I came for.'),
  line('SHOPKEEPER','I only need half.'),line('BRIN','It was a full load when I left.'),
  line('SHOPKEEPER','I know. I’m sorry. I still only need half.'),
  look('The screw bites. The shopkeeper puts the screwdriver away inside the cupboard and shuts the door with one finger. The latch catches. Brin folds the loading ticket along the line where the order was cut.')
];
export const packingTopics={
  'look-at-kiln-latch':[
    look('The door sits flush. The cord hangs loose from the knob, with a hard little kink where the knot used to be.'),
    line('HERO','Where do the fittings come from?'),line('SHOPKEEPER','The returns district. At Measure Gate.')
  ],
  'look-at-loading-ticket':[
    look('Brin opens the fold with his thumb. Half the order is struck through. The tray pads down one side of the cart are still clean.'),
    line('HERO','When did the order change?'),line('BRIN','The order changed after I was on the road.')
  ]
};
export function canSeeYard(state){
  return state.actors[state.player].plateId==='starter:K0' && !state.mount &&
    state.records.some(row=>row.id==='ASK_BRIN' && row.actor===state.player);
}
export function kilnreachGuide(state){
  const room=state.actors[state.player].plateId;
  if(!kilnreachRooms.includes(room))return null;
  const board=state.records.some(row=>row.id==='READ_KILNREACH_BOARD' && row.actor===state.player);
  const met=state.facts.includes('met-brin');
  if(room==='starter:K0'){
    if(!board)return 'The work notice is at (234, 128) in the forecourt.';
    if(!met)return 'Ask Brin about the return line at (232, 126).';
    return 'Go west through the forecourt exit to Mill Verge for the White Road.';
  }
  if(room==='starter:K10')return met?'Head west to Mill Verge.':'Follow the approach east to Brin and the work notice.';
  if(room==='node:J1')return met?'Your route north is the White Road.':'The Kilnreach forecourt is east of the Mill Verge parking mark.';
  if(room==='imperial:W0')return 'The White Road leads north to Gauge Cut.';
  return state.kilnreach?.parking?'Gauge Cut parking recorded. The guest edition continues at Measure Gate.':
    'Gauge Cut · the bike parking mark is at (200, 190).';
}
function bits(value){
  const wire=new DataView(new ArrayBuffer(4));wire.setFloat32(0,value);return wire.getUint32(0);
}
export function noteImperialTravel(state,kind){
  const actor=state.actors[state.player],bike=state.actors[state.vehicle];
  if(actor.plateId!=='imperial:P0' || bike.plateId!==actor.plateId || !state.mount)return;
  if(kind==='parking' && (actor.x!==200 || actor.y!==190 || bike.x!==200 || bike.y!==190))return;
  const notes=state.kilnreach??={};
  if(notes[kind])return;
  const sequence=state.revision+1;
  notes[kind]={actionID:'max-kilnreach-'+sequence,sequence,actorID:actor.id,type:kind==='arrival'?'HANDOFF_CONTACT':'DISMOUNT',
    objectId:actor.plateId,avatarPositionBits:{u:bits(actor.x),v:bits(actor.y)},bikePositionBits:{u:bits(bike.x-100),v:bits(bike.y-80)},
    contactId:kind==='arrival'?'imperial:W0:to':null};
}
