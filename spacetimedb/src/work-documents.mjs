import {decodeTextMe, encodeTextMe} from '../../plate/textme-records.js';
import {bytesToHex, utf8ToBytes} from '@noble/hashes/utils.js';
import {sha256} from '@noble/hashes/sha2.js';

export function currentContact(db, seatId, now) {
  if (typeof seatId !== 'string') return null;
  const row = db.worldSeat.id.find(seatId);
  if (!row) return null;
  const seat = JSON.parse(row.body);
  return now - seat.lastSeen < 30000 ? {key:row.profileKey, id:row.id, name:seat.displayName} : null;
}
export function workContacts(db, actor, now) {
  const contacts = [];
  for (const row of db.worldSeat.iter()) {
    if (row.profileKey === actor.key) continue;
    const seat = JSON.parse(row.body);
    if (now - seat.lastSeen < 30000) contacts.push({id:row.id, name:seat.displayName});
  }
  return {name:actor.name, contacts};
}

function docOf(row) {
  return row?.category === 'textme' ? JSON.parse(row.data) : null;
}
function visible(doc, actor) {
  return doc && (doc.sender === actor.key || doc.recipient === actor.key);
}
const digest=text=>'sha256:'+bytesToHex(sha256(utf8ToBytes(text)));

// Scope an idempotent retry to the original issuer, recipient, address and
// document. The opaque digest confers no authority and exposes no profile keys.
function deliveryBinding(actor,recipient,seat,id,fingerprint) {
  return digest(JSON.stringify(['TextMe/delivery-1',actor.key,recipient,seat??null,id,fingerprint]));
}

function deliveryStatus(tx,actor,now,cmd,previous) {
  const conflict={status:409,error:'TextMe delivery identity unavailable or changed.'};
  if(cmd.issuer!==actor.name || !/^sha256:[a-f0-9]{64}$/.test(cmd.fingerprint) ||
     !['invoice','receipt'].includes(cmd.kind) || typeof cmd.id!=='string')return conflict;
  if(previous){
    if(previous.sender!==actor.key || previous.recipientSeat!==(cmd.recipientSeat??null) ||
       previous.to!==cmd.recipient || previous.kind!==cmd.kind || digest(previous.markdown)!==cmd.fingerprint)
      return conflict;
    return {state:'delivered',sentAt:previous.sentAt,binding:deliveryBinding(actor,previous.recipient,cmd.recipientSeat,cmd.id,cmd.fingerprint)};
  }
  let recipient;
  if(cmd.kind==='invoice'){
    const contact=currentContact(tx.db,cmd.recipientSeat,now);
    if(!contact || contact.key===actor.key || contact.name!==cmd.recipient)return conflict;
    recipient=contact.key;
  }else{
    const invoice=docOf(tx.db.worldWorkRecord.id.find('textme/'+cmd.invoiceId));
    if(cmd.recipientSeat!=null || !invoice || invoice.kind!=='invoice' || invoice.sender!==actor.key ||
       invoice.to!==cmd.recipient || digest(invoice.markdown)!==cmd.invoiceHash)return conflict;
    recipient=invoice.recipient;
  }
  return {state:'absent',binding:deliveryBinding(actor,recipient,cmd.recipientSeat,cmd.id,cmd.fingerprint)};
}

export function workDocument(tx, actor, now, cmd) {
  const table = tx.db.worldWorkRecord;
  if (cmd.op === 'list') {
    const rows = [];
    for (const row of table.category.filter('textme')) {
      if (cmd.after && row.id <= cmd.after) continue;
      const doc = docOf(row);
      if (visible(doc, actor)) rows.push({id:row.id.slice('textme/'.length), kind:doc.kind, issuer:doc.from, recipient:doc.to, sentAt:doc.sentAt});
    }
    rows.sort((a,b)=>a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    return {records:rows.slice(0,24), after:rows.length > 24 ? 'textme/' + rows[23].id : null};
  }
  const key = 'textme/' + cmd.id;
  const row = typeof cmd.id === 'string' && table.id.find(key), previous = docOf(row);
  if (cmd.op === 'delivery') return deliveryStatus(tx,actor,now,cmd,previous);
  if (cmd.op === 'open') {
    if (!visible(previous,actor)) return {status:404,error:'Document unavailable.'};
    return {markdown:previous.markdown, sentAt:previous.sentAt, outgoing:previous.sender === actor.key};
  }
  if (cmd.op !== 'send') return {status:400,error:'Unknown TextMe operation.'};
  let doc, markdown;
  try { doc = decodeTextMe(cmd.markdown); markdown = encodeTextMe(doc); }
  catch (error) { return {status:400,error:error.message}; }
  if (doc.id !== cmd.id || doc.issuer !== actor.name) return {status:403,error:'The authenticated issuer must match the document.'};
  if (row) {
    if (visible(previous,actor) && previous.sender === actor.key && previous.markdown === markdown && previous.recipientSeat === (cmd.recipientSeat ?? null) &&
        (cmd.binding===undefined || cmd.binding===deliveryBinding(actor,previous.recipient,cmd.recipientSeat,doc.id,digest(markdown))))
      return {markdown,sentAt:previous.sentAt,outgoing:true};
    return {status:409,error:'A different document already uses the identifier.'};
  }
  let contact;
  if (doc.kind === 'invoice') {
    contact = currentContact(tx.db,cmd.recipientSeat,now);
    if (!contact || contact.key === actor.key || contact.name !== doc.recipient)
      return {status:409,error:'Choose the intended active recipient.'};
  } else {
    const invoice = docOf(table.id.find('textme/' + doc.invoiceId));
    if (!invoice || invoice.kind !== 'invoice' || invoice.sender !== actor.key || invoice.to !== doc.recipient)
      return {status:403,error:'Only the invoice issuer can acknowledge receipt for the addressed recipient.'};
    if (doc.invoiceHash !== 'sha256:' + bytesToHex(sha256(utf8ToBytes(invoice.markdown))) ||
      doc.unit !== decodeTextMe(invoice.markdown).unit) return {status:409,error:'Receipt and invoice do not match.'};
    contact = {key:invoice.recipient, name:invoice.to};
  }
  if(cmd.binding!==undefined && cmd.binding!==deliveryBinding(actor,contact.key,cmd.recipientSeat,doc.id,digest(markdown)))
    return {status:409,error:'TextMe delivery identity changed.'};
  table.insert({id:key,category:'textme',data:JSON.stringify({sender:actor.key,recipient:contact.key,from:actor.name,to:contact.name,
    sentAt:now,kind:doc.kind,recipientSeat:cmd.recipientSeat ?? null,markdown})});
  return {markdown,sentAt:now,outgoing:true};
}
