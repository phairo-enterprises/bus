// One optional private rehearsal owned by this World. The lifecycle hook is
// invoked by SpacetimeDB on the initial authenticated module publish only.
import {createCourtyardMap} from '../../plate/plate-runtime.js';
import {sharedJungleWorld} from '../../plate/shared-jungle-world.js';
import {survey} from '../../plate/recovered-blocks.js';
import {standingOn} from '../../plate/survey-support.js';
import {jungleGrid} from '../../plate/jungle-schedule.js';
import {WORLD_HZ} from './world/authority.mjs';

const course='rat-001/super-s9-r11-1';
const worldTick=ms=>Math.floor(ms*WORLD_HZ/1000);
const fail=(status,code,error)=>({status,code,error});
const invalid=()=>fail(409,'r11_invalid','Check the current World registration.');

export function initializeJungle(tx,digest){
  const configured=tx.env.R11_REHEARSAL_GO;
  if(configured==null)return;
  const go=Number(configured),opened=worldTick(Number(tx.timestamp.microsSinceUnixEpoch/1000n));
  if(!Number.isSafeInteger(go)||String(go)!==configured||go<=opened)
    throw Error('Private rehearsal needs a future absolute World tick.');
  const map=sharedJungleWorld(createCourtyardMap(null,true));
  const seats=jungleGrid(map.sharedJungle);
  if(map.id!=='backup-strats'||map.surveyRevision!==11||survey.revision!==11||
     map.space.terrainRevision!==survey.sha256||map.sharedJungle.raceRecordId!==course||
     map.sharedJungle.lineup!==survey.lineup||
     new Set(seats.map(s=>[s.x,s.y,s.z].join(','))).size!==seats.length||
     seats.some((s,i)=>s.number!==i+1||standingOn(map.space,s.x,s.z,s.support)?.[1]!==s.y))
    throw Error('Private rehearsal requires the registered R11 marks.');
  const terrain=survey.sha256,grid=digest(JSON.stringify(seats));
  const occurrence=digest(JSON.stringify([tx.identity.toHexString(),course,terrain,grid,opened,go]));
  tx.db.worldJungleStart.insert({id:1,course,terrain,grid,occurrence,opened:BigInt(opened),go:BigInt(go),entries:'[]'});
}

// The transport supplies only a read/booking request for this exact occurrence.
// The caller resolves the live admission and driver inside this transaction.
export function jungleBooking(table,seat,profile,now,encoded,digest){
  let request;
  if(typeof encoded!=='string'||encoded.length>192)return fail(400,'r11_request','Invalid reservation request.');
  try{request=JSON.parse(encoded);}catch{}
  if(!request || !['read','book'].includes(request.op) ||
     typeof request.occurrence!=='string' || Object.keys(request).length!==2 ||
     !Object.hasOwn(request,'op') || !Object.hasOwn(request,'occurrence'))
    return fail(400,'r11_request','Invalid reservation request.');
  const row=table.id.find(1);
  if(!row||request.occurrence!==row.occurrence)return fail(409,'r11_stale','This rehearsal is unavailable.');
  const tick=worldTick(now),go=Number(row.go),opened=Number(row.opened);
  const marks=survey.lineup.seats;
  if(!Number.isSafeInteger(tick)||tick<opened||!Number.isSafeInteger(go)||go<=opened||
     row.course!==course||row.terrain!==survey.sha256||row.grid!==digest(JSON.stringify(marks)))return invalid();
  const entries=JSON.parse(row.entries);
  if(!Array.isArray(entries)||entries.length>marks.length)return invalid();
  const profiles=new Set(),drivers=new Set(),places=new Set();
  for(const e of entries){
    const s=marks[e.number-1];
    if(!s||s.number!==e.number||e.support!==s.support||places.has(e.number)||
       !Number.isSafeInteger(e.at)||e.at<opened||e.at>=go||e.at>tick||
       !e.owner||!e.seat||profiles.has(e.owner)||drivers.has(e.seat)||e.driver!==e.owner)
      return invalid();
    profiles.add(e.owner);drivers.add(e.seat);places.add(e.number);
  }
  let mine=entries.find(e=>e.owner===profile || e.seat===seat.id);
  // A retained credit does not authorize a reconnect or a replacement.
  if(mine&&(mine.owner!==profile||mine.driver!==profile||mine.seat!==seat.id))
    return fail(409,'r11_seat','The reservation belongs to a different World seat.');
  if(request.op==='book'){
    if(tick>=go)return fail(409,'r11_closed','Booking has ended.');
    if(mine)return fail(409,'r11_duplicate','A block is already reserved. Read your booking.');
    // This rehearsal offers free marks in the registered order. There is
    // no titleholder allocation, substitution, automatic release or payout.
    const mark=marks.find(s=>!places.has(s.number));
    if(!mark)return fail(409,'r11_full','All starting blocks are reserved.');
    mine={owner:profile,driver:profile,seat:seat.id,number:mark.number,support:mark.support,at:tick};
    entries.push(mine);
    table.id.update({...row,entries:JSON.stringify(entries)});
  }
  // A name is a label. Only the authenticated caller sees their own seat
  // and physical marker. No profile or connection key leaves the owner.
  return {occurrence:row.occurrence,course,terrain:row.terrain,grid:row.grid,opened,go,tick,
    closed:tick>=go,count:entries.length,capacity:marks.length,
    ...(mine?.commitment?{commitment:mine.commitment}:{}),
    booking:mine?{seatId:mine.seat,owner:seat.displayName,driver:seat.displayName,at:mine.at,
      mark:marks[mine.number-1]}:null};
}

// Keep only the latest supported prefix and the first boundary on this private
// booking. The key and prior event come from the committed seat, never a request.
export function recordStart(table,row,prior,commitment){
  if(!prior?.mark || !commitment)return false;
  const current=table?.id.find(1);
  if(!current || current.occurrence!==prior.occurrence)return false;
  const entries=JSON.parse(current.entries);
  const mine=entries.find(e=>e.owner===row.profileKey && e.driver===row.profileKey &&
    e.seat===row.id && e.number===prior.mark && e.at===prior.booked &&
    e.support===survey.lineup.seats[prior.mark-1]?.support);
  if(!mine || mine.commitment?.end ||
     JSON.stringify(mine.commitment)!==JSON.stringify(prior.report?.commitment))return false;
  mine.commitment=commitment;
  table.id.update({...current,entries:JSON.stringify(entries)});
  return true;
}

// Loss of observation isn't evidence that the rider left the block. Even a
// signal crossing records only the last proven prefix, never admission at GO.
export function endStart(table,row,prior,now,reason){
  const held=prior?.report?.commitment;
  if(!held || held.end)return;
  const current=table?.id.find(1),tick=worldTick(now);
  if(!current || !Number.isSafeInteger(tick) || tick<held.observed)return;
  const end={reason:tick>=Number(current.go)?'signal':reason,worldTick:tick};
  const closed={...held,end};
  if(recordStart(table,row,prior,closed))return closed;
}
