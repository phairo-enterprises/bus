import {appendTrailChunk, appendReplayPage, importTrailArchive} from './comma-trail-store.js';
import {driveVerifier, replayArchiveSchema} from './comma-replay-archive.js';

const readBytes = 64 * 1024;
const smallFileBytes = 1024 * 1024;
const maxRecordChars = 16 * 1024 * 1024;
const whitespace = c => c === ' ' || c === '\t' || c === '\n' || c === '\r';

// The device and browser exporters both emit the schema before the chunks array.
// Only the current record is retained. Each validated chunk is committed before
// reading the next one, including when a long download ends prematurely.
async function readRecords(blocks, schema, append, reportSaved) {
  let state = 'header', prefix = '', depth = 0, quoted = false, escaped = false;
  let fragments = [], length = 0, added = 0, chunks = 0, receipt;
  function retain(value) {
    length += value.length;
    if (length > maxRecordChars) throw Error('A driving trail chunk exceeds the record size limit.');
    if (value) fragments.push(value);
  }

  try {
    for await (const block of blocks) {
      let start = state === 'object' ? 0 : -1;
      for (let i = 0; i < block.length; i++) {
        const c = block[i];
        if (state === 'object') {
          if (quoted) {
            if (escaped) escaped = false;
            else if (c === '\\') escaped = true;
            else if (c === '"') quoted = false;
          } else if (c === '"') quoted = true;
          else if (c === '{') depth++;
          else if (c === '}' && --depth === 0) {
            retain(block.slice(start, i + 1));
            const record = JSON.parse(fragments.join(''));
            fragments = [];
            length = 0;
            receipt = await append(record);
            added += receipt.added;
            chunks++;
            state = 'separator';
            start = -1;
          }
          continue;
        }
        if (state === 'header') {
          prefix += c;
          if (prefix.length > 4096) throw Error('Driving trail archive header is too long.');
          if (c === '[') {
            // Close the empty envelope and let the JSON parser check names,
            // escaping and whitespace before committing the first record.
            const envelope = JSON.parse(prefix + ']}');
            if (envelope?.schema !== schema || !Array.isArray(envelope.chunks))
              throw Error('Invalid driving trail archive header.');
            state = 'chunk';
          }
        } else if (!whitespace(c)) {
          if (state === 'chunk' && c === '{') {
            start = i;
            depth = 1;
            state = 'object';
          } else if (state === 'separator' && c === ',') state = 'chunk';
          else if (state === 'separator' && c === ']') state = 'close';
          else if (state === 'close' && c === '}') state = 'done';
          else throw Error('Unexpected data in the driving trail archive.');
        }
      }
      if (state === 'object') retain(block.slice(start));
    }
    if (state !== 'done') throw Error('Driving trail archive is truncated.');
    return {...receipt, added, chunks};
  } catch (error) {
    const progress = reportSaved && chunks ? ' ' + chunks.toLocaleString() + (chunks === 1 ? ' complete chunk is saved.' : ' complete chunks are saved.') +
      ' Reimporting resumes from the saved data.' : '';
    throw Error((error?.message || 'Driving trail import failed.') + progress, {cause:error});
  }
}

export function importTrailStream(blocks, append = appendTrailChunk) {
  return readRecords(blocks, 'wf.comma.archive.v1', append, true);
}

export async function* readFileBlocks(file) {
  const decoder = new TextDecoder('utf-8', {fatal:true});
  for (let offset = 0; offset < file.size; offset += readBytes) {
    const bytes = await file.slice(offset, offset + readBytes).arrayBuffer();
    yield decoder.decode(bytes, {stream:true});
  }
  yield decoder.decode();
}

// Original observations only. Keep this path independent of the v1 replay
// encoder, which replaces source positions with fitted positions on storage.
export async function scanCaptureFile(file, visit) {
  const prefix = await file.slice(0, 4096).text();
  if (/^\s*\{\s*"schema"\s*:\s*"wf\.comma\.trail\.v1"/.test(prefix)) {
    if (file.size > maxRecordChars) throw Error('Driving capture chunk exceeds the record size limit.');
    await visit(JSON.parse(await file.text()));
    return;
  }
  return readRecords(readFileBlocks(file), 'wf.comma.archive.v1', async record => {
    await visit(record);
    return {added:0};
  }, false);
}

export async function importTrailFile(file) {
  if (file.size <= smallFileBytes) {
    const raw = JSON.parse(await file.text());
    if (raw?.schema !== replayArchiveSchema) return importTrailArchive(raw);
    if (!Array.isArray(raw.chunks)) throw Error('Invalid MAX replay archive.');
    const verifier = driveVerifier();
    for (const record of raw.chunks) verifier.add(record);
    const seal = verifier.finish();
    let result, added = 0;
    for (const page of raw.chunks.slice(0,-1)) {
      result = await appendReplayPage(page);
      added += result.added;
    }
    return {...result, added, chunks:seal.pages, driveHash:seal.hash};
  }
  // An individual rich telemetry chunk can itself exceed the ordinary small-file
  // threshold. It remains a bounded single record; the multi-hour archive is streamed.
  const prefix = await file.slice(0, 4096).text();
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
      return last;
    }, true);
    return {...saved, chunks:seal.pages, driveHash:seal.hash};
  }
  if (/^[ \t\r\n]*\{\s*"schema"\s*:\s*"wf\.comma\.trail\.v1"/.test(prefix)) {
    if (file.size > maxRecordChars) throw Error('A driving trail chunk exceeds the record size limit.');
    return appendTrailChunk(JSON.parse(await file.text()));
  }
  return importTrailStream(readFileBlocks(file));
}
