import {worldDatabaseTarget} from './spacetime-world.js';
import {patrolEvidence} from './patrol-evidence.js';

const item = (id, label, run) => ({id, label, run});
const prefix = 'max.patrol.draft.v1/';
const sessions = new WeakMap();
const present = (text, limit) => typeof text === 'string' && text.trim() && text.length <= limit;
const labels = {create:'Request', progress:'Progress report', complete:'Completion report'};

export function workHost(browser = window) {
  return browser.location && worldDatabaseTarget(browser)?.base || null;
}

// A draft is device-private. Only the existing World packet crosses the network.
// Separate keys keep a failing draft save from replacing a confirmed collection.
function notebook(browser) {
  if (!sessions.has(browser)) sessions.set(browser,{pending:new Map(),sending:new Set(),unverified:new WeakMap()});
  const {pending,sending,unverified} = sessions.get(browser);
  function read() {
    const rows = new Map();
    let warning = '';
    try {
      const store = browser.localStorage;
      for (let i = 0; i < store.length; i++) {
        const key = store.key(i);
        if (!key?.startsWith(prefix)) continue;
        try {
          const draft = JSON.parse(store.getItem(key));
          if (key !== prefix + draft.key || !Object.hasOwn(labels,draft.op)) throw Error();
          rows.set(draft.key,draft);
        } catch { warning = 'Unreadable entries remain on this device.'; }
      }
    } catch { warning = 'Storage unavailable. New drafts remain in this session.'; }
    return {rows:[...new Map([...rows, ...pending]).values()].sort((a,b) => b.updated - a.updated), warning};
  }
  function save(draft) {
    draft.updated = Date.now();
    try {
      const key = prefix + draft.key;
      const store = browser.localStorage;
      const previous = store.getItem(key);
      // A failed readback may have followed a committed write. Only this exact
      // attempted value can be retried over a newer device version.
      if ((JSON.parse(previous)?.version ?? null) !== draft.version && previous !== unverified.get(draft))
        throw Error('The saved draft changed in another tab. Reopen the saved version before submitting.');
      const version = crypto.randomUUID();
      const value = JSON.stringify({...draft,version});
      store.setItem(key,value);
      unverified.set(draft,value);
      if (store.getItem(key) !== value) throw Error('Draft write could not be verified.');
      unverified.delete(draft);
      draft.version = version;
      pending.delete(draft.key);
      return true;
    } catch {
      pending.set(draft.key,draft);
      return false;
    }
  }
  function unchanged(draft) {
    // Quota failures can leave a newer edit in memory at the same stored version.
    const edit = pending.get(draft.key);
    if (edit && (edit.title !== draft.title || edit.location !== draft.location || edit.note !== draft.note)) return false;
    try {
      const latest = JSON.parse(browser.localStorage.getItem(prefix+draft.key));
      return (latest?.version ?? null) === draft.version;
    } catch { return !draft.version; }
  }
  return {read,save,pending,sending,unchanged};
}

export function patrolCommands(ctx, {send, open, list}, browser = window) {
  const {read,save,pending,sending,unchanged} = notebook(browser);
  function drafts() {
    const {rows,warning} = read();
    ctx.show({id:'patrol-drafts',title:'Patrol on this device',back:list,
      description:[warning,'Private drafts and submitted notes. Only an explicit submission sends text to the shared World.'].filter(Boolean).join('\n'),
      items:[item('new','Draft a request',() => begin('create')),
        ...rows.map(d => item('draft-'+d.key,(d.receipt ? 'Submitted' : labels[d.op])+' · '+(d.title || 'Untitled')+
          (d.revision ? ' · r'+d.revision : '')+(pending.has(d.key) ? ' · unsaved' : ''),() => edit(d)))]});
  }
  function begin(op,record) {
    const key = crypto.randomUUID();
    const d = {key,version:null,op,host:workHost(browser),id:record?.id ?? key,
      title:record?.title ?? '',location:record?.location ?? '',note:'',
      revision:record?.revision ?? null,owner:record?.ownerName ?? null,createdAt:record?.createdAt ?? null,
      origin:record?.origin ?? null};
    save(d);
    edit(d);
  }
  function edit(d,warning = '') {
    const creating = d.op === 'create', saved = !pending.has(d.key);
    const actions = [];
    function field(name,label) {
      actions.push(item(name,label,() => {
        let warned = false;
        const update = value => {
          if (d[name] === value) return;
          d[name] = value;
          if (!save(d) && !warned) {
            warned = true;
            ctx.toast('Storage failed or another tab changed the draft. Current edit remains in this session.');
          }
        };
        ctx.edit(label,d[name],value => { update(value); edit(d); },() => edit(d),undefined,update);
      }));
    }
    if (!d.receipt) {
      if (creating) {
        field('title','Requested observation or work');
        field('location','Observation place');
      } else field('note','Observed progress or evidence');
    }
    if (!saved) actions.push(item('save','Retry device save',() => { save(d); edit(d); }));
    if (!creating && d.version) actions.push(item('evidence','Private evidence files',() => patrolEvidence(ctx,browser,d,() => edit(d))));
    if (!d.receipt) {
      if (ctx.world.live()) actions.push(item('submit',creating ? 'Submit request' :
        d.op === 'progress' ? 'Submit progress' : 'Submit evidence and complete',() => submit(d)));
      else if (ctx.openConnection) actions.push(item('connect','Connect to shared World',() => ctx.openConnection(() => edit(d))));
    }
    if ((!creating || d.receipt) && ctx.world.live() && d.host === workHost(browser))
      actions.push(item('current','Open current shared record',() => open(d.id)));
    const origin = d.origin;
    const lines = [warning, saved ? 'Saved on this device.' : 'Unsaved changes · session only.',
      d.receipt ? 'World confirmed · '+d.receipt.status+' · r'+d.receipt.revision : 'Unsubmitted draft',
      d.host ?? workHost(browser) ?? 'No configured host', d.id+(d.revision ? ' · r'+d.revision : ''),
      d.title, d.location, origin && origin.place+' · '+[origin.x,origin.y,origin.z].join(', ')+' mm',
      d.owner && 'Assigned to '+d.owner, d.note, !ctx.world.live() && 'Offline · editing remains available.'];
    ctx.show({id:'patrol-draft',title:labels[d.op],description:lines.filter(Boolean).join('\n'),items:actions,back:drafts});
  }
  async function submit(d) {
    if (d.receipt) return;
    // A second visit mounts a new keyboard button while the first send is pending.
    if (sending.has(d.key)) return ctx.toast('Submission pending. Reopen the draft to check its status.');
    if (pending.get(d.key)?.receipt) return edit(pending.get(d.key));
    const current = ctx.currentVisit(), scope = ctx.world.plateScope;
    const {id,op,revision,title,location,note} = d;
    const active = () => current() && scope === ctx.world.plateScope && ctx.world.live();
    sending.add(d.key);
    try {
      const host = workHost(browser);
      if (d.host !== null && host !== d.host) throw Error('Restore the original World host to submit.');
      if (!active()) return;
      let packet;
      if (op === 'create') {
        if (!present(title,120) || !present(location,160)) throw Error('Enter a request (1–120 characters) and place (1–160 characters).');
        packet = {id,op,title,location};
      } else {
        if (!present(note,1200)) throw Error('Enter a report of 1–1200 characters.');
        const {record} = await send({op:'open',id});
        if (!active()) return;
        if (record.id !== id || record.category !== 'patrol' || !record.owner || !['accepted','in progress'].includes(record.status) ||
            record.revision !== revision || record.title !== title || record.location !== location ||
            record.createdAt !== d.createdAt || JSON.stringify(record.origin) !== JSON.stringify(d.origin))
          throw Error('Assignment or revision changed. Open the current shared record before preparing a new report.');
        packet = {op,id,revision,requestId:d.key,note};
      }
      if (host !== workHost(browser)) throw Error('The World host changed. Reopen the draft.');
      if (!unchanged(d)) throw Error('Draft changed or storage unavailable. Reopen before submitting.');
      if (d.host !== host) { d.host = host; save(d); }
      const accepted = {...d};
      const {record} = await send(packet);
      if (record.id !== id || record.category !== 'patrol' || (op === 'create' ? !record.creator :
        !record.owner || record.revision <= revision || record.history?.[revision-1]?.op !== op ||
        record.history[revision-1].note !== note.trim())) throw Error('Submission unconfirmed. Inspect the current shared record.');
      accepted.receipt = {revision:record.revision,status:record.status};
      if (!unchanged(accepted)) {
        if (current()) edit(d,'World confirmed the earlier submission. The device draft changed during submission.');
        return;
      }
      save(accepted);
      if (current()) edit(accepted);
    } catch (error) {
      if (current()) edit(d,error.message);
    } finally { sending.delete(d.key); }
  }
  return {drafts,begin};
}
