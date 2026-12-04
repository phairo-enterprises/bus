import {createInvoice, encodeTextMe} from '../../plate/textme-records.js';

const admission = /^admission\/[0-9a-f]{16}$/;
const monthPattern = /^\d{4}-(?:0[1-9]|1[0-2])$/;
const unitPattern = /^[A-Za-z0-9._-]{1,24}$/;
const ratePattern = /^(?:0|[1-9]\d{0,19})$/;
const termsFields = ['id','effectiveFrom','issuer','payer','unit','decimals','seatSubunits','seatByteSubunits','peak'];
const peakFields = ['startMinuteUTC','endMinuteUTC','seatSubunits','seatByteSubunits'];

const rate = value => typeof value === 'string' && ratePattern.test(value);
const party = value => typeof value === 'string' && value.length > 0 && value.length <= 160 &&
  value === value.trim() && !/[\u0000-\u001f\u007f\uD800-\uDFFF]/u.test(value);
const scale = value => Number.isInteger(value) && value >= 0 && value <= 18;
const minute = value => Number.isInteger(value) && value >= 0 && value < 1440;
const fieldsOnly = (obj, fields) => obj !== null && typeof obj === 'object' && !Array.isArray(obj) &&
  Object.keys(obj).every(key => fields.includes(key));
const error = (status, code, message) => ({status, code, error:message});
const atTransaction = tx => new Date(Number(tx.timestamp.microsSinceUnixEpoch / 1000n));
const accountKey = (month, terms) => JSON.stringify(terms ?
  [month, terms.issuer, terms.payer, terms.unit, terms.decimals] : [month]);
const auditKey = (group, ordinal) => JSON.stringify([group, ordinal.toString()]);

function parse(text) {
  if (typeof text !== 'string' || text.length > 4096) return null;
  try { return JSON.parse(text); } catch { return null; }
}

function resolveTerms(text, at) {
  if (text === undefined || text === null || text === '') return {reason:'terms_missing'};
  const p = parse(text);
  const invalid = {reason:'terms_invalid'};
  if (!p || !party(p.issuer) || !party(p.payer) || typeof p.unit !== 'string' || !unitPattern.test(p.unit) || !scale(p.decimals) ||
      typeof p.effectiveFrom !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(p.effectiveFrom)) return invalid;
  const effective = Date.parse(p.effectiveFrom);
  if (!Number.isFinite(effective) || new Date(effective).toISOString() !== p.effectiveFrom) return invalid;
  if (at.getTime() < effective) return {reason:'terms_not_effective'};

  // Attribution remains usable when the declared price cannot be evaluated.
  // Store only validated fields from a rejected declaration.
  const terms = {issuer:p.issuer, payer:p.payer, unit:p.unit, decimals:p.decimals, effectiveFrom:p.effectiveFrom};
  const unpriced = priceIssue => ({terms, reason:'terms_invalid', priceIssue});
  if (typeof p.id !== 'string' || !/^[A-Za-z0-9._-]{1,64}$/.test(p.id)) return unpriced('invalid_tariff_id');
  terms.id = p.id;
  if (!fieldsOnly(p, termsFields)) return unpriced('unsupported_fields');
  if (!rate(p.seatSubunits) || (p.seatByteSubunits !== undefined && !rate(p.seatByteSubunits)))
    return unpriced('invalid_base_rate');
  const peak = p.peak;
  if (peak !== undefined && (!fieldsOnly(peak, peakFields) ||
      !minute(peak.startMinuteUTC) || !minute(peak.endMinuteUTC) || peak.startMinuteUTC === peak.endMinuteUTC ||
      !rate(peak.seatSubunits) || (peak.seatByteSubunits !== undefined && !rate(peak.seatByteSubunits))))
    return unpriced('invalid_peak_terms');
  const now = at.getUTCHours() * 60 + at.getUTCMinutes();
  const isPeak = peak && (peak.startMinuteUTC < peak.endMinuteUTC
    ? now >= peak.startMinuteUTC && now < peak.endMinuteUTC
    : now >= peak.startMinuteUTC || now < peak.endMinuteUTC);
  const selected = isPeak ? peak : p;
  return {terms:p, band:isPeak ? 'peak' : 'base', seatSubunits:selected.seatSubunits,
    seatByteSubunits:selected.seatByteSubunits ?? p.seatByteSubunits ?? '0', reason:null};
}

// Only the fresh-seat branch calls this function. Its transaction supplies the
// clock, admission identity and first persisted body size; the host sets the price.
export function recordAdmissionCost(tx, eventId, seatStateBytes) {
  const db = tx.db;
  if (!admission.test(eventId)) throw Error('Expected an authoritative allocation ID.');
  const previous = db.hostCostEvent.id.find(eventId);
  if (previous) return JSON.parse(previous.body);
  const at = atTransaction(tx), timestamp = at.toISOString(), month = timestamp.slice(0,7);
  const {terms, band, seatSubunits, seatByteSubunits, reason, priceIssue} = resolveTerms(tx.env.HOST_COST_TERMS, at);
  const bytes = Number.isSafeInteger(seatStateBytes) && seatStateBytes >= 0 ? seatStateBytes : null;
  const storageSubunits = reason || (bytes === null && seatByteSubunits !== '0') ? null :
    (BigInt(bytes ?? 0) * BigInt(seatByteSubunits)).toString();
  const subunits = storageSubunits === null ? null : (BigInt(seatSubunits) + BigInt(storageSubunits)).toString();
  const key = accountKey(month, terms);
  const previousMonth = db.hostCostMonth.key.find(key);
  const group = previousMonth ?? {key, count:0n, unpricedCount:0n, totalSubunits:'0', firstRecordedAt:timestamp,
    invoiceId:terms ? 'host-seat.' + tx.databaseIdentity.toHexString() + '.' + month + '.' + eventId.slice(10) : ''};
  const event = {eventId, at:timestamp, month, operation:'world_join', resource:'seat-allocation', quantity:'1',
    seatStateBytes:bytes, issuer:terms?.issuer ?? null, payer:terms?.payer ?? null, unit:terms?.unit ?? null,
    decimals:terms?.decimals ?? null, tariff:terms?.id ?? null, band:band ?? null, terms:terms ?? null,
    seatSubunits:seatSubunits ?? null, seatByteSubunits:seatByteSubunits ?? null, storageSubunits, subunits,
    reason:reason ?? (subunits === null ? 'seat_state_bytes_missing' : null),
    ...(priceIssue ? {priceIssue} : {}), invoiceId:group.invoiceId || null};
  const count = group.count + 1n;
  db.hostCostEvent.insert({id:eventId, auditKey:auditKey(key, count), body:JSON.stringify(event)});
  const next = {...group, count, unpricedCount:group.unpricedCount + (subunits === null ? 1n : 0n),
    totalSubunits:(BigInt(group.totalSubunits) + BigInt(subunits ?? '0')).toString()};
  if (previousMonth) db.hostCostMonth.key.update(next);
  else db.hostCostMonth.insert(next);
  return event;
}

function decimalAmount(subunits, places) {
  if (places === 0) return subunits;
  const digits = subunits.padStart(places + 1, '0');
  return digits.slice(0, -places) + '.' + digits.slice(-places);
}

function encodeMonthlyInvoice(group, month, account) {
  const close = new Date(month + '-01T00:00:00.000Z');
  close.setUTCMonth(close.getUTCMonth() + 1);
  return encodeTextMe(createInvoice({id:group.invoiceId, issuedAt:close.toISOString(),
    issuer:account.issuer, recipient:account.payer, amount:decimalAmount(group.totalSubunits, account.decimals),
    unit:account.unit, description:month + ' UTC · ' + group.count + ' recorded World seat allocations. ' +
      'First recorded allocation for this account: ' + group.firstRecordedAt + '. ' +
      'Includes the publisher-declared allocation and initial seat-state byte prices. ' +
      'Coverage is limited to allocations recorded by this database.',
    proofs:['World host-cost ledger ' + group.invoiceId,
      'world_host_cost_invoice ' + JSON.stringify({month, issuer:account.issuer, payer:account.payer,
        unit:account.unit, decimals:account.decimals})]}));
}

export function monthlyHostInvoice(tx, requestText) {
  const reader = tx.env.HOST_COST_READER;
  const identityHex = value => typeof value === 'string' && /^(?:0x)?([a-f0-9]{64})$/i.exec(value)?.[1].toLowerCase();
  const allowed = identityHex(reader);
  if (!allowed || allowed !== identityHex(tx.sender.toHexString()))
    return error(403,'host_cost_reader_required','The configured host-cost reader is required.');
  const request = parse(requestText);
  const bad = () => error(400,'invalid_host_cost_query','Invalid host-cost lookup.');
  if (!request || typeof request !== 'object' || Array.isArray(request)) return bad();
  const db = tx.db;
  if (Object.hasOwn(request,'eventId')) {
    if (!fieldsOnly(request,['eventId']) || typeof request.eventId !== 'string' || !admission.test(request.eventId)) return bad();
    const row = db.hostCostEvent.id.find(request.eventId);
    return row ? {ok:true,event:JSON.parse(row.body)} : error(404,'host_cost_event_missing','Allocation was not recorded.');
  }
  const {month, unpriced, after = '0', limit = 25} = request;
  const criteria = unpriced === true ? ['month','unpriced','after','limit'] : ['month','issuer','payer','unit','decimals','after','limit'];
  if (!fieldsOnly(request, criteria) || typeof month !== 'string' || !monthPattern.test(month) ||
      typeof after !== 'string' || !ratePattern.test(after) || !Number.isInteger(limit) || limit < 1 || limit > 100 ||
      (!unpriced && (!party(request.issuer) || !party(request.payer) || typeof request.unit !== 'string' ||
        !unitPattern.test(request.unit) || !scale(request.decimals)))) return bad();
  const key = accountKey(month, unpriced ? null : request);
  const group = db.hostCostMonth.key.find(key);
  if (!group) return error(404,'host_cost_month_missing','No matching allocations were recorded for this month.');
  const events = [];
  let ordinal = BigInt(after);
  while (ordinal < group.count && events.length < limit) {
    ordinal++;
    const row = db.hostCostEvent.auditKey.find(auditKey(key, ordinal));
    if (!row) throw Error('Host-cost ledger entry is missing.');
    events.push(JSON.parse(row.body));
  }
  // A missing payer could belong to any account in this month. Incomplete
  // measurements with a known payer affect only that account's invoice.
  const unattributed = unpriced ? 0n : (db.hostCostMonth.key.find(accountKey(month, null))?.count ?? 0n);
  const unknown = group.unpricedCount + unattributed;
  const closed = month < atTransaction(tx).toISOString().slice(0,7);
  const status = unknown > 0n ? 'unpriced' : closed ? 'invoiced' : 'open';
  return {ok:true, month, status, invoiceId:group.invoiceId || null,
    firstRecordedAt:group.firstRecordedAt, count:group.count.toString(), unpricedCount:unknown.toString(),
    unattributedCount:unattributed.toString(), pricedSubtotalSubunits:group.totalSubunits,
    totalSubunits:unknown ? null : group.totalSubunits, events, nextAfter:ordinal < group.count ? ordinal.toString() : null,
    invoiceText:status === 'invoiced' ? encodeMonthlyInvoice(group, month, request) : null};
}
