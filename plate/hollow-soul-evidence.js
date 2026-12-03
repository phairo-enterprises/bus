import {hollowSoulRooms} from './hollow-soul-rooms.js';

const inspectionArt='/plate/hollow-soul-assets/T1_Inspection_Plate.png';
const doorArt='/plate/hollow-soul-assets/highfold-door.webp';

function appendText(parent,tag,text) {
  const element=parent.ownerDocument.createElement(tag);
  element.textContent=text;
  parent.append(element);
  return element;
}

// A conversation can describe the door before this traveler reaches it.
// Only the journal's committed visit earns the picture.
export function appendHollowSoulJournalArt(entry,record) {
  if (record.id!=='TOVAN_HOME_DOOR') return;
  const picture=entry.ownerDocument.createElement('img');
  picture.className='hollow-door-scene';
  picture.loading='lazy';
  picture.alt='Worn terrace steps lead through the open blue door at Highfold.';
  picture.addEventListener('error',()=>picture.remove(),{once:true});
  picture.src=doorArt;
  entry.append(picture);
}

function appendBike(parent,view) {
  const bike=view.bike;
  if (!bike?.room) return;
  const room=(bike.room===view.room && view.roomLabel) || view.bikeRoomLabel ||
    hollowSoulRooms.get(bike.room)?.[0] || bike.room;
  const location=Number.isFinite(bike.x) && Number.isFinite(bike.y) ? ' ('+bike.x+', '+bike.y+')' : '';
  const mode=view.mode==='riding' ? 'Riding in ' : view.mode==='on-foot' ? 'Bike parked at ' : 'Bike at ';
  const units=view.resourceUnits;
  const resource=Number.isSafeInteger(units) && units>=0 ? ' · Bike resource '+units+(units===1?' unit':' units') : '';
  appendText(parent,'p',mode+room+location+resource);
}

function appendPiece(parent,piece,cycleNumber) {
  if (!piece?.id) return;
  const details=[piece.id];
  if (Number.isSafeInteger(cycleNumber) && cycleNumber>0) details.push('Run '+cycleNumber);
  if (piece.condition==='intact') details.push('Intact edge');
  if (piece.condition==='damaged') details.push('Cracked edge');
  const positions={ready:'At the tray',returned:'Back at the tray',stored:'On the rack',running:'On the return'};
  let position=positions[piece.phase];
  if (piece.phase==='running' && Number.isFinite(piece.progress)) {
    position+=' · '+Math.round(100*Math.min(1,Math.max(0,piece.progress)))+'%';
  }
  if (position) details.push(position);
  appendText(parent,'p',details.join(' · '));
}

const inspections=[
  ['intact','Outgoing T1 · intact edge','Pale fitting marked T1 with a whole edge.'],
  ['damaged','Returned T1 · crack across the mark','Warm-colored fitting with the same T1 mark crossed by a dark diagonal crack.']
];

export function appendHollowSoulState(parent,view) {
  if (!view) return;
  appendBike(parent,view);
  const works=view.returnWorks;
  if (!works) return;
  appendPiece(parent,works.piece,works.cycleNumber);
  for (const [condition,caption,alt] of inspections) {
    if (works.inspectionViews?.[condition]!==true) continue;
    const doc=parent.ownerDocument;
    const frame=doc.createElement('figure'),crop=doc.createElement('div'),picture=doc.createElement('img');
    frame.className='hollow-inspection';
    crop.className='hollow-inspection-crop hollow-inspection-'+condition;
    picture.alt=alt;
    picture.addEventListener('error',()=>crop.remove(),{once:true});
    picture.src=inspectionArt;
    crop.append(picture);
    frame.append(crop);
    appendText(frame,'figcaption',caption);
    parent.append(frame);
  }
}
