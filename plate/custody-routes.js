import {hashReplay} from '../axiom-gauge/custody.mjs';
import {sha256} from './source-receipt.js';
import {parseGpx} from './route-import-panel.js';

const item = (id,label,run) => ({id,label,run});

// Record identities are content-addressed by the traversal catalog. Check the
// named source again before linking and on every open of a linked observation.
export async function resolveCustodyRoute(id,expected) {
  const {readRouteEntry,readPhoneRoute} = await import('./traversal-catalog.js');
  const row = await readRouteEntry('routes',id);
  if (!row) throw Error('The named route is missing.');
  let revision, basis, segments;
  if (row.kind === 'phone') {
    const phone = await readPhoneRoute(id);
    revision = id.slice('phone:'.length);
    basis = 'Android · elapsed ms · sample uncertainty in mm';
    segments = phone.observations.map((segment,index) =>
      ({label:'Android segment '+(index+1),points:segment.samples,phone:true}));
  } else {
    const entry = await readRouteEntry('sources',id);
    if (typeof entry?.source !== 'string') throw Error('GPX source missing.');
    if (entry.bytes) {
      revision = await hashReplay(entry.bytes);
      if (revision !== row.digest || id !== 'gpx:'+await sha256(JSON.stringify([revision,row.mover,row.mode])) ||
          new TextDecoder('utf-8',{fatal:true}).decode(entry.bytes) !== entry.source)
        throw Error('GPX bytes or route labels no longer match the recorded identity.');
    } else {
      if (id !== await sha256(JSON.stringify([entry.source,row.mover,row.mode])))
        throw Error('Legacy GPX identity mismatch.');
      revision = await sha256(entry.source);
    }
    basis = 'GPX '+(entry.bytes ? 'original bytes' : 'legacy text only')+' · source time · reported horizontal accuracy in m';
    segments = parseGpx(entry.source,row).segments.map(s => ({label:s.kind+' · '+s.label,points:s.route.points}));
  }
  if (expected && revision !== expected) throw Error('The source revision changed.');
  return {reference:{id,revision,filename:row.filename,basis},segments};
}

export function routeKeys(ctx,route,render) {
  let segment = 0, offset = 0;
  function view() {
    const {reference,segments} = route, {label,points,phone} = segments[segment];
    const point = points[offset];
    const time = p => phone ? p.t+' ms' : p.sourceTime || 'unknown';
    const measurement = phone ? 'Uncertainty · '+(point.uncertaintyMm == null ? 'unknown' : point.uncertaintyMm+' mm') :
      'Horizontal accuracy · '+(point.accuracyMetres == null ? 'unknown' : point.accuracyMetres+' m');
    const description = [reference.filename,reference.basis,'Source · '+reference.id,'Revision SHA-256 · '+reference.revision,
      label+' · '+(segment+1)+' of '+segments.length,'First and last times · '+time(points[0])+' → '+time(points.at(-1)),
      'Point '+(offset+1)+' of '+points.length+' · '+time(point),measurement,
      'No clock alignment, inferred handoff or travel between segments.'].join('\n');
    const actions = [];
    const move = (index,n) => { segment=index; offset=n; view(); };
    if (offset > 0) actions.push(item('prev-point','Previous route point',() => move(segment,offset-1)));
    if (offset+1 < points.length) actions.push(item('next-point','Next route point',() => move(segment,offset+1)));
    if (segment > 0) actions.push(item('prev-segment','Previous route segment',() => move(segment-1,0)));
    if (segment+1 < segments.length) actions.push(item('next-segment','Next route segment',() => move(segment+1,0)));
    if (points.length > 1) actions.push(item('point','Select route point',() => ctx.edit('Point number',String(offset+1),value => {
      const n = Number(value);
      if (!Number.isInteger(n) || n<1 || n>points.length) throw Error('Choose a point from 1 to '+points.length+'.');
      move(segment,n-1);
    },view)));
    render(description,actions);
  }
  view();
}

export async function chooseCustodyRoute(ctx,history,confirm,back) {
  const active = ctx.currentVisit();
  const {readRouteEntry} = await import('./traversal-catalog.js');
  if (!active()) return;
  const routes = (await readRouteEntry('routes')).filter(row => !row.combined);
  if (!active()) return;
  const browse = () => chooseCustodyRoute(ctx,history,confirm,back);
  const actions = routes.map(row => item('route-'+row.id,row.filename+' · '+row.id.slice(-12),async () => {
    const selected = ctx.currentVisit();
    const route = await resolveCustodyRoute(row.id);
    if (!selected()) return;
    routeKeys(ctx,route,(reading,controls) => {
      ctx.show({id:'custody-route-preview',title:'Review route and observed handoff',description:reading+'\n'+history,
        items:[item('link','Save linked copy on device',() => confirm(route.reference)),...controls],back:browse});
    });
  }));
  ctx.show({id:'custody-routes',title:'Select retained route',items:actions,back,
    description:routes.length ? 'Only a private reference is saved. The original observation stays intact.' :
      'Open Vector Traversal and save a route first.'});
}
