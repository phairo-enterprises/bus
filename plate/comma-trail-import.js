import {appendTrailChunk, importTrailArchive} from './comma-trail-store.js';

const readBytes = 64 * 1024;
const smallFileBytes = 1024 * 1024;
const maxRecordChars = 16 * 1024 * 1024;
const whitespace = c => c === ' ' || c === '\t' || c === '\n' || c === '\r';

// The device and browser exporters both emit the schema before the chunks array.
// Only the current record is retained. Each validated chunk is committed before
// reading the next one, including when a long download ends prematurely.
export async function importTrailStream(blocks, append = appendTrailChunk) {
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
            if (envelope?.schema !== 'wf.comma.archive.v1' || !Array.isArray(envelope.chunks))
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
    const progress = chunks ? ' ' + chunks.toLocaleString() + (chunks === 1 ? ' complete chunk is saved.' : ' complete chunks are saved.') +
      ' Reimporting resumes from the saved data.' : '';
    throw Error((error?.message || 'Driving trail import failed.') + progress, {cause:error});
  }
}

async function* readFileBlocks(file) {
  const decoder = new TextDecoder('utf-8', {fatal:true});
  for (let offset = 0; offset < file.size; offset += readBytes) {
    const bytes = await file.slice(offset, offset + readBytes).arrayBuffer();
    yield decoder.decode(bytes, {stream:true});
  }
  yield decoder.decode();
}

export async function importTrailFile(file) {
  if (file.size <= smallFileBytes) return importTrailArchive(JSON.parse(await file.text()));
  // An individual rich telemetry chunk can itself exceed the ordinary small-file
  // threshold. It remains a bounded single record; the multi-hour archive is streamed.
  const prefix = await file.slice(0, 4096).text();
  if (/^[ \t\r\n]*\{\s*"schema"\s*:\s*"wf\.comma\.trail\.v1"/.test(prefix)) {
    if (file.size > maxRecordChars) throw Error('A driving trail chunk exceeds the record size limit.');
    return appendTrailChunk(JSON.parse(await file.text()));
  }
  return importTrailStream(readFileBlocks(file));
}
