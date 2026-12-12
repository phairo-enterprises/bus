import {hashReplay} from '../axiom-gauge/custody.mjs';
import {privateWorkStore} from './private-work-store.js';

const item = (id,label,run) => ({id,label,run});
const maxBytes = 32 * 1024 * 1024;

// Read declarations for inspection only. Never reinterpret elapsed recording
// time as UTC, infer a photo's location from a request or certify a report.
function capture(bytes) {
  if (bytes.byteLength > 32768) return null;
  try {
    const source = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
    const {schema,sessionId,observedElapsedMs} = source;
    if (!['wf.patrol.position.v1','wf.patrol.barrier.v1'].includes(schema) ||
        typeof sessionId !== 'string' || !sessionId) return null;
    const fields = schema === 'wf.patrol.position.v1' ? ['xMetres','zMetres'] : ['westM','eastM','southM','northM'];
    const position = fields.every(name => Number.isFinite(source[name])) ?
      fields.map(name => name+' = '+source[name]).join(' · ') : null;
    return {schema,sessionId,position,
      elapsed:Number.isSafeInteger(observedElapsedMs) && observedElapsedMs >= 0 ? observedElapsedMs : null};
  } catch { return null; }
}

function description(row) {
  const c = row.capture;
  return [row.filename+' · '+row.size+' bytes · '+(row.mime || 'unknown format'),
    'SHA-256 · '+row.sha256, 'Task · '+row.task+' · r'+row.revision, 'Report · '+row.group,
    'File modified · '+(row.modified == null ? 'unknown' : new Date(row.modified).toISOString()),
    c && 'Source declaration · '+c.schema+' · '+c.sessionId,
    'Capture time · '+(c?.elapsed != null ? c.elapsed+' ms elapsed · UTC unknown' : 'unknown'),
    'Capture location · '+(c?.position ?? 'unknown'),
    row.time && 'Participant time · '+row.time, row.location && 'Participant location · '+row.location
  ].filter(Boolean).join('\n');
}

export async function patrolEvidence(ctx,browser,draft,back) {
  const store = privateWorkStore(browser);
  const current = ctx.currentVisit();
  const rows = await store.list('patrol',draft.key);
  if (!current()) return;
  const home = () => patrolEvidence(ctx,browser,draft,back);
  const actions = rows.map(row => item('file-'+row.key,row.filename+' · '+row.sha256.slice(0,12),() => inspect(row)));
  if (!draft.receipt) actions.unshift(item('attach','Choose original file',pick));
  ctx.show({id:'patrol-evidence',title:'Private evidence',back,items:actions,
    description:rows.length+(rows.length === 1 ? ' file' : ' files')+' on this device. Attachments remain private. Shared Patrol submissions send the report text only.'});

  function pick() {
    const active = ctx.currentVisit();
    const picker = browser.document.createElement('input');
    picker.type = 'file';
    picker.onchange = async () => {
      const file = picker.files?.[0];
      if (!file || !active()) return;
      try {
        if (!file.size || file.size > maxBytes) throw Error('Choose a nonempty original file up to 32 MiB.');
        const bytes = await file.arrayBuffer();
        if (!active()) return;
        const sha256 = await hashReplay(bytes);
        if (!active()) return;
        const row = {key:crypto.randomUUID(),category:'patrol',group:draft.key,task:draft.id,revision:draft.revision,
          filename:file.name,mime:file.type,modified:Number.isFinite(file.lastModified) ? file.lastModified : null,
          size:bytes.byteLength,sha256,capture:capture(bytes),time:'',location:''};
        function stage() {
          const field = (name,label) => item(name,label,() => ctx.edit(label,row[name],value => {
            row[name] = value.trim();
            stage();
          },stage));
          ctx.show({id:'patrol-evidence-stage',title:'Attach original · unsaved',back:home,
            description:description(row)+'\nAdd only known capture details. Embedded metadata stays in the original file.',
            items:[field('time','Supply capture time'),field('location','Supply capture location'),
              item('save','Save original on device',async () => {
                const live = ctx.currentVisit();
                await store.add(row,bytes,live);
                if (live()) await home();
              })]});
        }
        stage();
      } catch (error) { if (active()) ctx.toast(error.message); }
    };
    picker.click();
  }
  async function inspect(row) {
    const active = ctx.currentVisit();
    const bytes = await store.get(row.key);
    if (!active()) return;
    if (!(bytes instanceof ArrayBuffer) || bytes.byteLength !== row.size || await hashReplay(bytes) !== row.sha256)
      throw Error('Original bytes unavailable or SHA-256 mismatch.');
    if (!active()) return;
    const doc = browser.document, content = doc.createElement('div');
    let preview;
    if (['image/jpeg','image/png','image/webp','image/gif'].includes(row.mime)) {
      const image = doc.createElement('img');
      preview = browser.URL.createObjectURL(new Blob([bytes],{type:row.mime}));
      image.src = preview;
      image.alt = row.filename;
      content.append(image);
    } else {
      const text = doc.createElement('p');
      const sample = new Uint8Array(bytes,0,Math.min(row.size,2048));
      try {
        const snippet = new TextDecoder('utf-8',{fatal:true}).decode(sample,{stream:true});
        if (snippet.includes('\0')) throw Error();
        text.textContent = 'UTF-8 preview · '+snippet+(row.size > sample.length ? '…' : '');
      } catch {
        text.textContent = 'First bytes · '+Array.from(sample.subarray(0,64),v => v.toString(16).padStart(2,'0')).join(' ');
      }
      content.append(text);
    }
    function download() {
      const link = doc.createElement('a');
      const url = browser.URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'}));
      try {
        link.download = row.filename;
        link.href = url;
        link.click();
      } finally { browser.setTimeout(() => browser.URL.revokeObjectURL(url),10000); }
    }
    ctx.show({id:'patrol-original',title:'Verified local bytes',description:description(row),content,back:home,
      onClose:() => { if (preview) browser.URL.revokeObjectURL(preview); },
      items:[item('export','Export original file',download),item('remove','Remove private attachment…',() => {
        ctx.show({id:'patrol-remove',title:'Remove stored file?',description:description(row),back:home,
          items:[item('confirm','Delete from device',async () => {
            const live = ctx.currentVisit();
            await store.remove(row.key,live);
            if (live()) await home();
          })]});
      })]});
  }
}
