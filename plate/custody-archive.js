import {workHost} from './patrol-drafts.js';
import {privateWorkStore} from './private-work-store.js';
import {chooseCustodyRoute,resolveCustodyRoute,routeKeys} from './custody-routes.js';

const item = (id,label,run) => ({id,label,run});
const operation = {accept:'Carrier accepted obligation',pickup:'Carrier confirmed pickup',receive:'Recipient confirmed delivery'};
const when = ms => Number.isFinite(ms) ? new Date(ms).toISOString() : 'time unknown';

// Keep only fields from the participant-facing projection. Even an expanded
// World response must never persist private profile keys or live admission data.
export function observedCustody(record,host,observedAt) {
  if (record?.category !== 'custody' || !record.id || !Number.isSafeInteger(record.revision) ||
      record.revision < 1 || !Array.isArray(record.history)) throw Error('Open a complete custody record first.');
  const {id,revision,title,location,status,creatorName,ownerName,recipientName,createdAt,origin} = record;
  const roles = ['creator','owner','recipient'].filter(role => record[role] === true);
  return {source:'world_work_record',host,observedAt,roles,id,revision,title,location,status,
    creatorName,ownerName,recipientName,createdAt,
    origin:origin && {place:origin.place,x:origin.x,y:origin.y,z:origin.z},
    history:record.history.map(({op,name,at,note}) => ({op,name,at,note}))};
}

export function custodyDescription(r) {
  const {origin,history} = r;
  const observed = op => history.some(event => event.op === op);
  return [
    'World record · '+r.id+' · r'+r.revision+' · '+r.status,
    'Observed '+when(r.observedAt)+' · '+r.source+' · '+(r.host ?? 'host unknown'),
    'Observer role · '+(r.roles.join(', ') || 'nearby observer'),
    'Payload · '+r.title, 'Destination · '+r.location,
    origin && 'Request origin · '+origin.place+' · '+[origin.x,origin.y,origin.z].join(', ')+' mm',
    'Requested '+when(r.createdAt)+' · '+r.creatorName,
    'Obligation · '+(r.ownerName ?? 'no carrier recorded'),
    'Recipient · '+(r.recipientName ?? 'unknown')+' · display name only',
    ...history.map(e => when(e.at)+' · '+(operation[e.op] ?? e.op)+' · '+e.name+(e.note ? ' · '+e.note : '')),
    history.length !== r.revision - 1 && 'Incomplete event history for the observed revision.',
    !observed('pickup') && 'Carrier pickup absent from the observed history.',
    !observed('receive') && 'Recipient confirmation absent from the observed history.',
    'Offline snapshot · later changes unknown. No live authority.'
  ].filter(Boolean).join('\n');
}

export function custodyArchive(ctx,list,browser = window) {
  const store = privateWorkStore(browser);
  function retain(record) {
    const snapshot = observedCustody(record,workHost(browser),Date.now());
    return item('retain','Save observed handoff on device',async () => {
      const active = ctx.currentVisit();
      const row = {key:crypto.randomUUID(),category:'custody',group:snapshot.id,revision:snapshot.revision,
        title:snapshot.title,status:snapshot.status,observedAt:snapshot.observedAt};
      await store.add(row,snapshot,active);
      if (active()) await inspect(row,snapshot);
    });
  }
  async function browse() {
    const active = ctx.currentVisit();
    const rows = await store.list('custody');
    if (!active()) return;
    rows.sort((a,b) => b.observedAt - a.observedAt);
    const items = rows.map(row => item('snapshot-'+row.key,
      row.title+' · r'+row.revision+' · '+row.status+' · '+when(row.observedAt)+(row.route ? ' · '+row.route : ''),async () => {
        const live = ctx.currentVisit();
        const snapshot = await store.get(row.key);
        if (live()) await inspect(row,snapshot);
      }));
    ctx.show({id:'custody-archive',title:'Saved handoffs',back:list,items,
      description:items.length ? 'Private observations. Later shared changes remain unknown.' :
        'Open a shared delivery record and select Save observed handoff on device.'});
  }
  async function inspect(row,snapshot) {
    if (snapshot?.id !== row.group || snapshot.revision !== row.revision)
      throw Error('The saved custody revision could not be read.');
    const history = custodyDescription(snapshot);
    async function link(reference) {
      const active = ctx.currentVisit();
      await resolveCustodyRoute(reference.id,reference.revision);
      if (!active()) return;
      const linked = {...row,key:crypto.randomUUID(),route:reference.filename};
      const original = {...snapshot,route:reference,linkedAt:Date.now()};
      await store.add(linked,original,active);
      if (active()) await inspect(linked,original);
    }
    const items = [item('routes','Link retained route…',() => chooseCustodyRoute(ctx,history,link,() => inspect(row,snapshot))),
      item('remove','Remove local snapshot…',() => {
      ctx.show({id:'custody-remove',title:'Remove observation?',back:() => inspect(row,snapshot),
        description:'Only the saved copy of '+row.title+' · r'+row.revision+' will be removed from this device.',
        items:[item('confirm','Remove saved copy',async () => {
          const active = ctx.currentVisit();
          await store.remove(row.key,active);
          if (active()) await browse();
        })]});
    })];
    function show(reading,controls = []) {
      ctx.show({id:'custody-snapshot',title:'Observed handoff',description:[reading,history].filter(Boolean).join('\n'),
        items:[...controls,...items],back:browse});
    }
    const ref = snapshot.route;
    if (!ref) return show();
    const active = ctx.currentVisit();
    try {
      const route = await resolveCustodyRoute(ref.id,ref.revision);
      if (active()) routeKeys(ctx,route,show);
    } catch (error) {
      if (active()) show('Route unavailable · '+error.message+'\n'+ref.filename+' · '+ref.id+' · '+ref.revision);
    }
  }
  return {browse,retain};
}
