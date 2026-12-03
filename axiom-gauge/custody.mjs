// Only the result of checking a signed inventory can supply copy counts.
// A serialized object must be verified again after a reload.
const inventories = new WeakMap();
const digestPattern = /^[0-9a-f]{64}$/;
const isText = value => typeof value === 'string' && value.trim().length > 0;
const isCount = value => Number.isSafeInteger(value) && value >= 0;
const utf8 = new TextEncoder();

// Community projections contain mutable totals and private event records may
// contain actor IDs. Only these public submission fields define its content.
export function replayBytes(entry) {
  if (!['category','review'].includes(entry?.type) ||
      !['id','subject','title','description'].every(field => isText(entry[field]))) {
    throw Error('Expected a submitted category or review.');
  }
  const {id, type, subject, title, description} = entry;
  const publicEntry = {schema:'axiom-public-entry/1', id, type, subject, title, description};
  if (type === 'review') {
    const {categoryId, timely, timeless} = entry;
    if (!isText(categoryId) || ![timely,timeless].every(value => value === null || Number.isSafeInteger(value))) {
      throw Error('Missing review category or ratings.');
    }
    Object.assign(publicEntry, {categoryId, timely, timeless});
    if (entry.source != null) {
      const {outlet, reference} = entry.source;
      if (!isText(outlet) || !isText(reference)) throw Error('Missing original review citation.');
      publicEntry.source = {outlet, reference};
    }
  }
  return utf8.encode(JSON.stringify(publicEntry));
}

export async function hashReplay(bytes) {
  if (!(bytes instanceof ArrayBuffer) && !ArrayBuffer.isView(bytes)) {
    throw new TypeError('Replay data must be bytes.');
  }
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, '0')).join('');
}

// The caller supplies a verification key from its authority configuration.
// The packet carries no trusted key. A snapshot identifies acknowledged
// custodians, not all physical copies or independently owned machines.
export async function verifyCustodyInventory(packet, trustedAuthorityKey) {
  if (!isText(packet?.body) || !isText(packet.signature)) throw Error('Missing signed inventory.');
  const body = packet.body;
  const bytes = utf8.encode(body);
  const signature = Uint8Array.from(atob(packet.signature), byte => byte.charCodeAt(0));
  if (!await crypto.subtle.verify('Ed25519', trustedAuthorityKey, signature, bytes)) {
    throw Error('Custody signature mismatch.');
  }
  const data = JSON.parse(body);
  if (data.schema !== 'axiom-custody-inventory/1' || !isText(data.objectId) ||
      data.complete !== true || !Array.isArray(data.holders) || !isCount(data.asOf) ||
      !isCount(data.expiresAt) || data.asOf > Date.now() || data.expiresAt <= Date.now() ||
      data.expiresAt <= data.asOf) {
    throw Error('A current complete inventory is required.');
  }
  const ids = new Set();
  for (const holder of data.holders) {
    if (!isText(holder?.id) || ids.has(holder.id) || !['community','network'].includes(holder.kind)) {
      throw Error('Expected one listed role per distinct custodian.');
    }
    ids.add(holder.id);
  }
  const handle = Object.freeze({objectId: data.objectId, sha256: await hashReplay(bytes)});
  inventories.set(handle, data);
  return handle;
}

function currentInventory(objectId, inventory) {
  const data = inventories.get(inventory);
  return data?.objectId === objectId && data.asOf <= Date.now() && Date.now() < data.expiresAt ? data : null;
}

export function explainCustody({objectId, priority = null, targetCopies = null, inventory = null}) {
  if (!isText(objectId)) throw Error('Missing custody object ID.');
  if (priority !== null && !Number.isFinite(priority)) throw Error('Expected a numeric rating or unknown.');
  if (targetCopies !== null && !isCount(targetCopies)) throw Error('Expected a whole copy target or unknown.');
  const data = currentInventory(objectId, inventory);
  const communityCopies = data ? data.holders.filter(holder => holder.kind === 'community').length : null;
  const networkCopies = data ? data.holders.length - communityCopies : null;
  // Even under pressure the last acknowledged custodian needs a handoff.
  const neededNetworkCopies = data && targetCopies !== null ?
    Math.max(0, Math.max(1, targetCopies) - communityCopies) : null;
  const additionalNetworkCopies = neededNetworkCopies === null ? null : Math.max(0, neededNetworkCopies - networkCopies);
  let explanation = 'Certified community coverage is unknown. The direct network requirement is undetermined.';
  if (data) explanation = targetCopies === null ? 'Copy coverage is certified. The retention target is unknown.' :
    'The direct network target is the retention target (at least one copy) minus certified community coverage, with a floor of zero.';
  return {priority, targetCopies, communityCopies, networkCopies, neededNetworkCopies, additionalNetworkCopies, explanation};
}

// Advisory only. Repeating a proposal against the same signed snapshot returns
// the same holders. The next wave needs a new inventory recording handoffs.
export function planPressureWave(input, limit = 1) {
  if (!isCount(limit)) throw Error('Expected a nonnegative wave size.');
  const scores = explainCustody(input);
  const data = currentInventory(input.objectId, input.inventory);
  const eligible = data && scores.neededNetworkCopies !== null && scores.priority !== null;
  const releaseCount = eligible ? Math.min(limit, Math.max(0, scores.networkCopies - scores.neededNetworkCopies)) : 0;
  const proposed = releaseCount ? data.holders.filter(holder => holder.kind === 'network')
    .map(holder => holder.id).sort().slice(0, releaseCount) : [];
  return {objectId: input.objectId, inventoryHash: data ? input.inventory.sha256 : null,
    proposed, retainedCustodians: data ? data.holders.length - proposed.length : null};
}

const receiptKeys = ['sequence','previous','expected','observed','checkedAt','head'];
const knownHistories = new WeakSet();

function receiptSeal(receipt) {
  // Domain and order are fixed. Only compact digests enter the history.
  return hashReplay(utf8.encode(JSON.stringify(['axiom-local-replay-check/1', receipt.sequence,
    receipt.previous, receipt.expected, receipt.observed, receipt.checkedAt])));
}

async function validRows(rows) {
  let previous = null;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (!row || Object.keys(row).length !== receiptKeys.length || !receiptKeys.every(key => Object.hasOwn(row, key)) ||
        row.sequence !== i + 1 || row.previous !== previous ||
        ![row.expected, row.observed, row.head].every(hash => typeof hash === 'string' && digestPattern.test(hash)) ||
        !isCount(row.checkedAt) || await receiptSeal(row) !== row.head) return false;
    previous = row.head;
  }
  return true;
}

export async function verifyHistory(history, expectedHead) {
  if (!Array.isArray(history)) return false;
  const rows = knownHistories.has(history) ? history : structuredClone(history);
  if (expectedHead !== undefined && expectedHead !== (rows.at(-1)?.head ?? null)) return false;
  return knownHistories.has(rows) || validRows(rows);
}

export async function recordReplayCheck(history, bytes, expectedHash) {
  if (!Array.isArray(history) || typeof expectedHash !== 'string' || !digestPattern.test(expectedHash)) {
    throw Error('A local receipt history and an expected SHA-256 digest are required.');
  }
  // Snapshot bytes before checking a restored history across asynchronous hash calls.
  const observedDigest = hashReplay(bytes);
  const trusted = knownHistories.has(history);
  const rows = trusted ? history : structuredClone(history);
  const observed = await observedDigest;
  if (!trusted && !await validRows(rows)) throw Error('The prior receipt chain is invalid.');
  if (!trusted) rows.forEach(Object.freeze);
  const receipt = {sequence: rows.length + 1, previous: rows.at(-1)?.head ?? null,
    expected: expectedHash, observed, checkedAt: Date.now()};
  const next = Object.freeze([...rows, Object.freeze({...receipt, head: await receiptSeal(receipt)})]);
  knownHistories.add(next);
  return next;
}
