const readBytes = 64 * 1024;
export const maxRecordChars = 16 * 1024 * 1024;
const whitespace = c => c === ' ' || c === '\t' || c === '\n' || c === '\r';

// The device and browser exporters both emit the schema before the chunks array.
// Keep only the current record. The caller controls validation and admission.
export async function readRecords(blocks, schema, append, reportSaved, {strictEnvelope = false} = {}) {
  let state = 'header', prefix = '', depth = 0, quoted = false, escaped = false;
  let fragments = [], length = 0, added = 0, chunks = 0, receipt, envelope;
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
            receipt = await append(record, envelope);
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
            try { envelope = JSON.parse(prefix + ']}'); }
            catch { continue; } // Array inside nested capture metadata.
            if (!Array.isArray(envelope?.chunks)) continue;
            if (envelope.schema !== schema ||
                (strictEnvelope && Object.keys(envelope).length !== 2))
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

export async function* readFileBlocks(file) {
  const decoder = new TextDecoder('utf-8', {fatal:true});
  for (let offset = 0; offset < file.size; offset += readBytes) {
    const bytes = await file.slice(offset, offset + readBytes).arrayBuffer();
    yield decoder.decode(bytes, {stream:true});
  }
  yield decoder.decode();
}
