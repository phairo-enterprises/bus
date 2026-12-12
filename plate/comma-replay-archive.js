import {maxRecordChars} from './comma-archive-reader.js';
import {exportPredictions,validatePredictions} from './pass-app-predictions.js';
import {replayChainNext, replayChainStart} from './replay-archive.js';
import {replayDigest} from './replay-digest.js';
import {replayPage, verifyReplayContinuation} from './character-path-replay.js';

export const replayArchiveSchema = 'wf.max.replay.archive.v1';
const sealSchema = 'wf.max.replay.seal.v1';
const pageSchema = 'wf.max.replay.page.v1';

// Consume a drive in source order. Bound memory independently of drive length.
export function driveVerifier() {
  let trip, segment = -1, count = 0, pages = 0, segmentHash, driveHash, previous = null, sealed = false;
  let correction,segmentPages=0;
  function completeSegment() {
    if (correction && (previous?.hash!==correction.basis || segmentPages<correction.prefix))
      throw Error('Missing original revision for the corrected drive.');
    return replayDigest(JSON.stringify([driveHash, segment, count, segmentHash]));
  }
  function seal() {
    if (!pages) throw Error('A replay archive needs a movement page.');
    return {schema:sealSchema, trip, pages, hash:completeSegment()};
  }
  return {
    add(record) {
      if (sealed) throw Error('Unexpected data after the replay seal.');
      if (record?.schema === sealSchema) {
        const expected = seal();
        if (record.trip !== expected.trip || record.pages !== pages || record.hash !== expected.hash)
          throw Error('Drive replay hash or page count mismatch.');
        sealed = true;
        return false;
      }
      if (record?.schema !== pageSchema || typeof record.trip !== 'string' || !/^[a-f0-9]{32}$/.test(record.trip) ||
          !Number.isSafeInteger(record.segment) || record.segment < 0 || record.segment > 0xffffffff ||
          !Number.isSafeInteger(record.start) || record.start < 0 || record.start % 16)
        throw Error('Invalid movement replay page.');
      if (trip === undefined) {
        trip = record.trip;
        driveHash = replayDigest(JSON.stringify([replayArchiveSchema, trip]));
      }
      if (record.trip !== trip || record.segment < segment) throw Error('Drive replay pages are out of order.');
      if (record.segment !== segment) {
        if (pages) driveHash = completeSegment();
        segment = record.segment;
        count = 0;
        segmentPages = 0;
        correction = record.predictions?.correction;
        previous = null;
        segmentHash = replayChainStart(trip, segment);
      }
      if (record.start !== count) throw Error('Drive replay has a missing or repeated page.');
      verifyReplayContinuation(record.artifact, previous);
      validatePredictions(record);
      function checkPrefix(at,prior) {
        const first=correction?.suffix?.[0];
        if (!first || segmentPages!==correction.prefix) return;
        if (first.start!==at) throw Error('Missing original prefix for the corrected drive.');
        verifyReplayContinuation(first.artifact,first.artifact.parentHash===null ? null : prior);
      }
      if (!segmentPages) checkPrefix(0,null);
      const length = replayPage(record.artifact).length;
      if (!length || length > 16) throw Error('Invalid movement replay page length.');
      segmentHash = replayChainNext(segmentHash, count, record.artifact.hash);
      count += length;
      segmentPages++;
      checkPrefix(count,record.artifact);
      previous = record.artifact;
      pages++;
      return true;
    },
    checkSegment(row) {
      if (segment !== row.segment || count !== row.next || segmentHash !== row.replayHash)
        throw Error('Drive changed during export. Export the updated run again.');
    },
    finish() {
      if (!sealed) throw Error('Drive replay is missing its final hash.');
      return seal();
    },
    seal
  };
}

export async function exportDriveReplay(rows, readPages, refreshRows) {
  const verifier = driveVerifier();
  const parts = ['{"schema":"' + replayArchiveSchema + '","chunks":['];
  for (const row of [...rows].sort((a,b) => a.segment - b.segment)) {
    for (let start = 0; start < row.next; start += 512) {
      const records = await readPages(row.trip, row.segment, start, Math.min(512, row.next-start));
      for (const page of records) {
        const record = {...page};
        if (record.start===0 && globalThis.indexedDB) {
          const predictions=await exportPredictions(record,async()=>{
            const end=row.next<=512 ? records : await readPages(row.trip,row.segment,row.next-1,1);
            return end.at(-1)?.artifact.hash;
          });
          if (predictions) record.predictions=predictions;
        }
        verifier.add(record);
        const json = JSON.stringify(record);
        if (json.length>maxRecordChars) throw Error('Prediction journal exceeds the portable replay record limit.');
        parts.push(new Blob([json, ',']));
      }
    }
    const migrated = row.replayNext !== row.next && refreshRows
      ? (await refreshRows()).find(item => item.trip === row.trip && item.segment === row.segment) : row;
    verifier.checkSegment(migrated ?? row);
  }
  const seal = verifier.seal();
  parts.push(JSON.stringify(seal), ']}');
  return {blob:new Blob(parts, {type:'application/json'}), hash:seal.hash};
}
