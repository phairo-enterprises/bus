import {currentContact, workContacts, workDocument} from './work-documents.mjs';
import {handoffCustody, openCustody} from '../../plate/dire-custody.js';

const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const categories = new Set(['pickup', 'patrol', 'custody', 'drive']);
const fail = (status, error) => ({status, error});
const validText = (value, limit) => typeof value === 'string' && value.trim().length > 0 && value.length <= limit;
const localRadiusMm = 100_000;

function liveActor(tx, session, now) {
  if (!uuid.test(session)) return null;
  const admission = tx.db.worldAdmission.sessionKey.find(tx.sender.toHexString() + '/' + session.toLowerCase());
  if (!admission) return null;
  const row = tx.db.worldSeat.id.find(admission.serial.toString(16).padStart(16, '0'));
  if (!row || admission.profileKey !== row.profileKey) return null;
  const seat = JSON.parse(row.body);
  if (now - seat.lastSeen >= 30_000) return null;
  const realm = seat.portalRealm || 'world';
  const place = JSON.stringify([realm, seat.app.room, seat.plateRun?.id ?? null]);
  return {key: row.profileKey, name: seat.displayName, pose: seat.actor, place};
}

function nearby(record, actor) {
  const origin = record.origin, pose = actor.pose;
  return actor.place === origin.place &&
    Math.hypot(pose.x - origin.x, pose.y - origin.y, pose.z - origin.z) <= localRadiusMm;
}

function project(record, actor) {
  const {creatorKey, ownerKey, recipientKey, recipientSeat, custody, history, ...publicRecord} = record;
  const creator = creatorKey === actor.key, owner = ownerKey === actor.key;
  const recipient = recipientKey === actor.key;
  if (!creator && !owner && !recipient && !nearby(record, actor)) return null;
  return {...publicRecord, creator, owner, recipient, history: history.map(({requestId, ...step}) => step)};
}

function write(table, row, record) {
  const next = {id:record.id, category:record.category, data:JSON.stringify(record)};
  if (row) table.id.update(next);
  else table.insert(next);
}

export function workRecord(tx, session, packet) {
  const now = Number(tx.timestamp.microsSinceUnixEpoch / 1000n);
  const actor = liveActor(tx, session, now);
  if (!actor) return fail(401, 'Connect to a shared World to open work records.');
  if (typeof packet !== 'string' || packet.length > 140000) return fail(400, 'Work record request exceeds the limit.');
  let cmd;
  try { cmd = JSON.parse(packet); } catch { return fail(400, 'Invalid work record request.'); }
  if (cmd?.op === 'contacts') return workContacts(tx.db, actor, now);
  if (cmd?.category === 'textme') return workDocument(tx, actor, now, cmd);
  if (!categories.has(cmd?.category)) return fail(400, 'Unknown work record category.');
  const table = tx.db.worldWorkRecord;
  if (cmd.op === 'list') {
    if (cmd.after != null && !uuid.test(cmd.after)) return fail(400, 'Invalid work record cursor.');
    const ids = [];
    for (const row of table.category.filter(cmd.category)) {
      if ((!cmd.after || row.id > cmd.after) && project(JSON.parse(row.data), actor)) ids.push(row.id);
    }
    ids.sort();
    return {records:ids.slice(0, 24).map(id => {
      const {history, ...summary} = project(JSON.parse(table.id.find(id).data), actor);
      return summary;
    }), after:ids.length > 24 ? ids[23] : null};
  }
  if (!uuid.test(cmd.id)) return fail(400, 'Invalid work record identifier.');
  const row = table.id.find(cmd.id);
  let record = row && JSON.parse(row.data);
  if (cmd.op === 'create') {
    if (!validText(cmd.title, 120) || !validText(cmd.location, 160)) return fail(400, 'Enter the request and the pickup or observation place.');
    if (cmd.category === 'drive' && (typeof cmd.scheduledAt !== 'string' || !Number.isFinite(Date.parse(cmd.scheduledAt)) ||
      new Date(cmd.scheduledAt).toISOString() !== cmd.scheduledAt)) return fail(400,'Choose a driving date and time.');
    if (record) {
      if (record.creatorKey !== actor.key || record.category !== cmd.category || record.title !== cmd.title.trim() || record.location !== cmd.location.trim() ||
        (cmd.category === 'custody' && record.recipientSeat !== cmd.recipientSeat) ||
        (cmd.category === 'drive' && record.scheduledAt !== cmd.scheduledAt))
        return fail(409, 'A different request already uses the identifier.');
      return {record:project(record, actor)};
    }
    const {x,y,z} = actor.pose;
    record = {id:cmd.id, category:cmd.category, title:cmd.title.trim(), location:cmd.location.trim(),
      origin:{place:actor.place,x,y,z}, creatorKey:actor.key, creatorName:actor.name,
      ownerKey:null, ownerName:null, status:'open', createdAt:now, revision:1, history:[]};
    if (cmd.category === 'drive') record.scheduledAt = cmd.scheduledAt;
    if (cmd.category === 'custody') {
      const contact = currentContact(tx.db, cmd.recipientSeat, now);
      if (!contact || contact.key === actor.key) return fail(400, 'Choose the intended receiving participant.');
      Object.assign(record,{recipientKey:contact.key, recipientName:contact.name, recipientSeat:contact.id});
    }
  } else {
    if (!record || record.category !== cmd.category || !project(record, actor)) return fail(404, 'Work record unavailable.');
    if (cmd.op === 'open') return {record:project(record, actor)};
    const delivery = record.category === 'custody';
    if (!(delivery ? ['accept','pickup','receive'] : ['accept','progress','complete']).includes(cmd.op) || !uuid.test(cmd.requestId)) return fail(400, 'Unknown work record change.');
    const note = typeof cmd.note === 'string' ? cmd.note.trim() : '';
    const prior = record.history.find(step => step.requestId === cmd.requestId);
    if (prior) {
      if ((prior.op === 'receive' ? record.recipientKey : record.ownerKey) !== actor.key || prior.op !== cmd.op || prior.note !== note) return fail(409, 'Conflicting work record retry.');
      return {record:project(record, actor)};
    }
    if (cmd.revision !== record.revision) return fail(409, 'The work record changed. Reopen the current record.');
    if (cmd.op === 'accept') {
      if (record.status !== 'open' || !nearby(record, actor)) return fail(409, 'A nearby participant must accept the open request.');
      if (delivery) {
        if ([record.creatorKey,record.recipientKey].includes(actor.key)) return fail(403,'A separate carrier must accept the delivery.');
        record.custody = openCustody({id:record.id,kind:'physical-payload',space:'physical',payloadId:record.title,
          sender:record.creatorKey,carrier:actor.key,recipient:record.recipientKey});
      }
      record.ownerKey = actor.key;
      record.ownerName = actor.name;
      record.status = 'accepted';
    } else if (delivery) {
      const pickup = cmd.op === 'pickup';
      if (actor.key !== (pickup ? record.ownerKey : record.recipientKey)) return fail(403,'Only the receiving party can confirm the handoff.');
      if (record.status !== (pickup ? 'accepted' : 'in transit')) return fail(409,'The delivery is awaiting a different handoff.');
      if (!validText(note,1200)) return fail(400,'Describe the intact payload received.');
      record.custody = handoffCustody(record.custody,{from:record.custody.holder,to:actor.key,payloadId:record.title,intact:true,receivedAt:now});
      record.status = pickup ? 'in transit' : 'delivered';
    } else {
      if (record.ownerKey !== actor.key) return fail(403, 'Only the assigned participant can report work.');
      if (record.status === 'complete') return fail(409, 'The work record is complete.');
      if (!validText(note, 1200)) return fail(400, 'Describe the actual progress, result or observed evidence.');
      if (cmd.op === 'progress' && record.history.length >= 128) return fail(409, 'Progress history full. Submit the completion report.');
      record.status = cmd.op === 'complete' ? 'complete' : 'in progress';
    }
    record.revision++;
    record.history.push({requestId:cmd.requestId, op:cmd.op, name:actor.name, at:now, note});
  }
  write(table, row, record);
  return {record:project(record, actor)};
}
