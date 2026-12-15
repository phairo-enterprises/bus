import {importPredictions} from './pass-app-predictions.js';
import {appendTrailChunk, appendReplayPage, importTrailArchive, trailObservationContext} from './comma-trail-store.js';
import {driveVerifier, replayArchiveSchema} from './comma-replay-archive.js';
import {maxRecordChars, readFileBlocks, readRecords} from './comma-archive-reader.js';
import {importObservationFile, observationArchiveSchema} from './pass-app-observation-archive.js';

const smallFileBytes = 1024 * 1024;

export function importTrailStream(blocks, append = (chunk,context)=>appendTrailChunk(chunk,'Imported Comma archive',context)) {
  return readRecords(blocks, 'wf.comma.archive.v1', (chunk,envelope) => {
    const archive = trailObservationContext(envelope);
    return append(chunk, Object.keys(archive).length ? {archive} : undefined);
  }, true);
}

export async function importTrailFile(file) {
  const prefix = await file.slice(0, 4096).text();
  const headerSchema = /^[ \t\r\n]*\{\s*"schema"\s*:\s*"([^"]*)"/.exec(prefix)?.[1];
  if (headerSchema === observationArchiveSchema) return importObservationFile(file);
  if (file.size <= smallFileBytes) {
    const text = await file.text();
    let raw;
    try { raw = JSON.parse(text); }
    catch (error) {
      // The recorder can disconnect between complete chunks even on a short
      // capture. Apply the same prefix recovery as a long stream. A fitted
      // MAX replay still requires its complete verified seal before writing.
      if (headerSchema === 'wf.comma.archive.v1') return importTrailStream(readFileBlocks(file));
      throw error;
    }
    if (raw?.schema === observationArchiveSchema) return importObservationFile(file);
    if (raw?.schema !== replayArchiveSchema) return importTrailArchive(raw);
    if (!Array.isArray(raw.chunks)) throw Error('Invalid MAX replay archive.');
    const verifier = driveVerifier();
    for (const record of raw.chunks) verifier.add(record);
    const seal = verifier.finish();
    let result, added = 0;
    for (const page of raw.chunks.slice(0,-1)) {
      result = await appendReplayPage(page);
      await importPredictions(page);
      added += result.added;
    }
    return {...result, added, chunks:seal.pages, driveHash:seal.hash};
  }
  // An individual rich telemetry chunk can itself exceed the ordinary small-file
  // threshold. It remains a bounded single record; the multi-hour archive is streamed.
  if (prefix.includes(replayArchiveSchema)) {
    // A File is immutable. Check the complete native drive, including its end
    // seal, before the second bounded-memory pass admits any of its pages.
    const verifier = driveVerifier();
    await readRecords(readFileBlocks(file), replayArchiveSchema, record => {
      verifier.add(record);
      return {added:0};
    }, false);
    const seal = verifier.finish();
    let last;
    const saved = await readRecords(readFileBlocks(file), replayArchiveSchema, async record => {
      if (record.schema === 'wf.max.replay.seal.v1') return {...last, added:0};
      last = await appendReplayPage(record);
      await importPredictions(record);
      return last;
    }, true);
    return {...saved, chunks:seal.pages, driveHash:seal.hash};
  }
  if (/^[ \t\r\n]*\{\s*"schema"\s*:\s*"wf\.comma\.trail\.v1"/.test(prefix)) {
    if (file.size > maxRecordChars) throw Error('A driving trail chunk exceeds the record size limit.');
    return appendTrailChunk(JSON.parse(await file.text()),'Imported Comma capture');
  }
  return importTrailStream(readFileBlocks(file));
}
