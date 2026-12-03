import {MUSEUM_PLATES,MUSEUM_TELEPORT_FEE,museumPlate,museumPoint,museumMove} from '../../plate/museum-anchors.js';
import {worldToPlate} from '../../plate/world-coordinates.js';
import {chargePlateFee} from './creator-currency.mjs';
import stateMachine from './vendor/whatwg-url/url-state-machine.cjs';
import {cityTargets,retargetCities} from '../../plate/community-drift.js';
import {PLATE_HZ} from '../../plate/plate-movement.js';

const maxSafe = BigInt(Number.MAX_SAFE_INTEGER);
const fail = (status, code, error, extra = {}) => ({ status, code, error, ...extra });
// Every current player can receive a complete catalogue in one HTTP receipt.
// Reserve the maximum score width for each link so a future vote always fits.
const catalogByteBudget = 2 * 1024 * 1024;
const emptyCatalog = () => ({ id: 1, version: 0n, nextLink: 1n, halo: 3n, gears: 2n, byteBudgetUsed: 128 });

export function plateCatalog(db, knownVersion,now=0) {
  const state = db.worldCatalog.id.find(1) ?? emptyCatalog();
  const version = Number(state.version);
  if (version === knownVersion) return undefined;
  const support = { halo: Number(state.halo), gears: Number(state.gears) };
  const linkPlates = [];
  const rows = Array.from(db.worldLink.iter());
  rows.sort((a, b) => a.ordinal < b.ordinal ? -1 : a.ordinal > b.ordinal ? 1 : 0);
  for (const { ordinal, name, url, votes } of rows) {
    const id = 'link-' + ordinal;
    support[id] = Number(votes);
    linkPlates.push({ id, name, url });
  }
  const drift=db.worldCityDrift?.id.find(1);
  const museumRoutes={};
  for(const place of MUSEUM_PLATES){
    const row=db.museumPlacement?.id.find(place.id);
    if(row)museumRoutes[row.id]=JSON.parse(row.route);
  }
  const hasMuseum=Object.keys(museumRoutes).length>0;
  return {version,linkPlates,support,...(drift?{cityRoutes:JSON.parse(drift.routes)}:{}),
    ...(hasMuseum?{museumRoutes}:{}),...(drift||hasMuseum?{cityTick:Math.floor(now*PLATE_HZ/1000)}:{})};
}

function linkSize(id, name, url) {
  const json = JSON.stringify({ id, name, url }) + JSON.stringify(id);
  let bytes = 19; // Two entry separators, the colon and a 16-digit score.
  for (const char of json) {
    const point = char.codePointAt(0);
    bytes += point < 0x80 ? 1 : point < 0x800 ? 2 : point < 0x10000 ? 3 : 4;
  }
  return bytes;
}

export function parsePlateEdit(text) {
  if (typeof text !== 'string' || text.length > 8192) return null;
  let edit;
  try { edit = JSON.parse(text); } catch { return null; }
  if (!edit || !Number.isSafeInteger(edit.seq) || edit.seq < 1) return null;
  if(edit.op==='museumPush'||edit.op==='museumTeleport'){
    if(Object.keys(edit).length!==5||!museumPlate(edit.id)||!museumPoint(edit))return null;
    if(edit.op==='museumPush'&&Math.abs(edit.x)+Math.abs(edit.z)!==1)return null;
    return {seq:edit.seq,op:edit.op,id:edit.id,x:edit.x,z:edit.z};
  }
  if (edit.op === 'vote') {
    if (Object.keys(edit).length !== 3 || typeof edit.id !== 'string' ||
        !/^(?:halo|gears|link-[1-9]\d{0,15})$/.test(edit.id)) return null;
    return { seq: edit.seq, op: 'vote', id: edit.id };
  }
  if (edit.op !== 'add' || Object.keys(edit).length !== 4 ||
      typeof edit.name !== 'string' || !edit.name.trim() || edit.name.length > 54 ||
      /[\u0000-\u001f\u007f]/u.test(edit.name) || typeof edit.url !== 'string' ||
      edit.url.length > 2048 || /[\u0000-\u001f\u007f]/u.test(edit.url)) return null;
  const url = stateMachine.basicURLParse(edit.url);
  if (!url || !['http', 'https'].includes(url.scheme) || url.host === null || url.host === '' ||
      url.username || url.password) return null;
  const href = stateMachine.serializeURL(url);
  if (href.length > 2048) return null;
  return { seq: edit.seq, op: 'add', name: edit.name.trim(), url: href };
}

// The caller persists seat and catalogue changes in the same SpacetimeDB transaction.
export function applyPlateEdit(db, seat, edit,now=0,payer=null) {
  const last = seat.lastPlateEdit;
  const key = JSON.stringify(edit);
  if (last?.request === key) {
    return { plateSeq: last.seq, id: last.id, catalog: plateCatalog(db,undefined,now) };
  }
  const expected = (last?.seq ?? 0) + 1;
  if (edit.seq !== expected) return fail(409, 'plate_sequence_conflict', 'Plate edit sequence mismatch.', { expected });
  const previous = db.worldCatalog.id.find(1);
  const before=plateCatalog(db,undefined,now);
  const state = previous ? { ...previous } : emptyCatalog();
  if (state.version >= maxSafe) return fail(409, 'plate_limit', 'The catalogue has reached its version limit.');

  if(edit.op==='museumPush'||edit.op==='museumTeleport'){
    if(!db.museumPlacement||!payer)return fail(503,'museum_unavailable','Shared museum placement is unavailable.');
    const waitRecord=db.worldWaitRooms?.id.find(1);
    if(seat.portalRealm&&seat.portalRealm!=='world'||seat.plateRun||waitRecord&&JSON.parse(waitRecord.book).locations[seat.id])return fail(409,'museum_world','Return to the museum courtyard.');
    const tick=Math.floor(now*PLATE_HZ/1000),pose=seat.actor;
    const actor=pose&&worldToPlate(pose.x/1000,pose.y/1000,pose.z/1000);
    const teleport=edit.op==='museumTeleport';
    let route;
    try{route=museumMove(edit.id,before.museumRoutes?.[edit.id],tick,teleport?'teleport':'push',edit.x,edit.z,actor);}
    catch(error){return fail(409,'museum_move',error.message);}
    if(teleport){
      const receipt=chargePlateFee(db,payer,MUSEUM_TELEPORT_FEE,'museum/'+edit.id+'/'+(state.version+1n));
      if(receipt.error)return receipt;
    }
    const row={id:edit.id,route:JSON.stringify(route)};
    if(before.museumRoutes?.[edit.id])db.museumPlacement.id.update(row);else db.museumPlacement.insert(row);
    state.version++;
    if(previous)db.worldCatalog.id.update(state);else db.worldCatalog.insert(state);
    seat.lastPlateEdit={seq:edit.seq,request:key,id:edit.id};
    return {plateSeq:edit.seq,id:edit.id,catalog:plateCatalog(db,undefined,now)};
  }

  let id,saveLink;
  let links=before.linkPlates;
  const support={...before.support};
  if (edit.op === 'add') {
    if (db.worldLink.url.find(edit.url)) return fail(409, 'duplicate_plate', 'This link already has a plate.');
    const ordinal = state.nextLink;
    id = 'link-' + ordinal;
    const size = linkSize(id, edit.name, edit.url);
    if (ordinal >= maxSafe || state.byteBudgetUsed + size > catalogByteBudget) {
      return fail(409, 'plate_limit', 'The shared plate catalogue is full.');
    }
    saveLink=()=>db.worldLink.insert({ordinal,name:edit.name,url:edit.url,votes:1n});
    links=[...links,{id,name:edit.name,url:edit.url}];support[id]=1;
    state.byteBudgetUsed += size;
    state.nextLink++;
  } else {
    id = edit.id;
    if (id === 'halo' || id === 'gears') {
      if (state[id] >= maxSafe) return fail(409, 'plate_limit', 'This plate has reached its support limit.');
      state[id]++;
    } else {
      const row = db.worldLink.ordinal.find(BigInt(id.slice(5)));
      if (!row) return fail(404, 'plate_not_found', 'Choose a community plate.');
      if (row.votes >= maxSafe) return fail(409, 'plate_limit', 'This plate has reached its support limit.');
      saveLink=()=>db.worldLink.ordinal.update({...row,votes:row.votes+1n});
    }
    support[id]++;
  }
  state.version++;
  const catalog={...before,version:Number(state.version),linkPlates:links,support};
  if(db.worldCityDrift){
    const tick=Math.floor(now*PLATE_HZ/1000);
    const routes=retargetCities(cityTargets(before.linkPlates,before.support),cityTargets(links,support),before.cityRoutes??{},tick);
    const prior=db.worldCityDrift.id.find(1);
    if(prior||Object.keys(routes).length){
      const row={id:1,routes:JSON.stringify(routes)};
      // Route coordinates and IDs are all ASCII. Preserve the existing receipt
      // budget before writing geometry, votes or the player's edit sequence.
      if(state.byteBudgetUsed+row.routes.length+64>catalogByteBudget)return fail(409,'plate_limit','This move exceeds the shared catalogue capacity.');
      if(prior)db.worldCityDrift.id.update(row);else db.worldCityDrift.insert(row);
      catalog.cityRoutes=routes;catalog.cityTick=tick;
    }
  }
  saveLink?.();
  if(previous)db.worldCatalog.id.update(state);else db.worldCatalog.insert(state);
  seat.lastPlateEdit={seq:edit.seq,request:key,id};
  return { plateSeq: edit.seq, id, catalog };
}

