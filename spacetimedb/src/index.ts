import { schema, table, t } from 'spacetimedb/server';
import {initializeJungle} from './jungle-occurrence.mjs';
import { joinWorld, syncWorld, leaveWorld, editWorldPlate, spectateWorld, reserveJungle } from './world-service.mjs';
import { signalWorldPeer } from './world/peer-rendezvous.mjs';
import {localDemoCheckpoint} from './local-demo.mjs';
import {exchangeLighting} from './world-lighting.mjs';
import {editorLibrary} from './editor-library.mjs';
import * as communityPlateTables from './community-plate-tables';
import {reviveCommand,watchRevive} from './revive-room.mjs';
import {roomCommand} from './wait-rooms.mjs';
import {workRecord} from './work-records.mjs';
import * as globTables from './glob-tables';
import * as portalTables from './portal-tables';
import {portalCommand} from './portal-service.mjs';
import * as axiomTables from './axiom-tables';
import {axiomCommand} from './axiom-service.mjs';
import {sha256} from '@noble/hashes/sha2.js';
import {bytesToHex,utf8ToBytes} from '@noble/hashes/utils.js';
import * as currencyTables from './currency-tables';
import {currencyCommand,attestWorldObjective} from './creator-currency.mjs';
import {beginRun,submitRun,globEconomy,recordGlobFunding,printGravyGlobs,attestGlobPlay,meteringPolicy,collectGlobSet} from './glob-service.mjs';

// Admissions remain after a lease ends so replaying a delayed join cannot
// resurrect a closed seat. Only the admitted sender can use its session ID.
const worldAdmission = table({ name: 'world_admission' }, {
  serial: t.u64().primaryKey().autoInc(),
  sessionKey: t.string().unique(),
  profileKey: t.string(),
});

const worldSeat = table({ name: 'world_seat' }, {
  id: t.string().primaryKey(),
  profileKey: t.string(),
  body: t.string(),
});

// A single private occurrence in this existing World, with no seat registry of its own.
const worldJungleStart=table({name:'world_jungle_start',public:false},{
  id:t.u8().primaryKey(),course:t.string(),terrain:t.string(),grid:t.string(),occurrence:t.string(),
  opened:t.u64(),go:t.u64(),entries:t.string()
});

const worldProfile = table({ name: 'world_profile' }, {
  key: t.string().primaryKey(),
  progress: t.string(),
});

const worldLocalDemo = table({ name: 'world_local_demo_checkpoint', public: false }, {
  owner: t.identity().primaryKey(),
  revision: t.u64(),
  checkpoint: t.string(),
});

const worldCatalog = table({ name: 'world_catalog' }, {
  id: t.u8().primaryKey(),
  version: t.u64(),
  nextLink: t.u64(),
  halo: t.u64(),
  gears: t.u64(),
  byteBudgetUsed: t.u32(),
});

const worldLink = table({ name: 'world_link' }, {
  ordinal: t.u64().primaryKey(),
  url: t.string().unique(),
  name: t.string(),
  votes: t.u64(),
});
const worldCityDrift=table({name:'world_city_drift'},{id:t.u8().primaryKey(),routes:t.string()});
const worldCityMotion=table({name:'world_city_motion'},{id:t.u8().primaryKey(),snapshot:t.string()});
const worldCityWorkshop=table({name:'world_city_workshop'},{id:t.u8().primaryKey(),shapes:t.string()});
const worldNewsDesk=table({name:'world_news_desk'},{id:t.u8().primaryKey(),dirty:t.bool(),
  editorVersion:t.string(),catalogVersion:t.string(),plates:t.string()});
const worldNewsWalk=table({name:'world_news_walk'},{id:t.u8().primaryKey(),tick:t.u64(),readers:t.string(),visible:t.string()});
const worldWaitRooms=table({name:'world_wait_rooms'},{id:t.u8().primaryKey(),book:t.string()});
const worldWorkRecord=table({name:'world_work_record'},{id:t.string().primaryKey(),category:t.string().index(),data:t.string()});
const worldLightTile=table({name:'world_light_tile'},{id:t.string().primaryKey(),revision:t.string(),
  cycle:t.u32(),directions:t.u32(),votes:t.byteArray(),samples:t.u16(),updated:t.u64(),lease:t.string(),leaseUntil:t.u64()});

const reviveRoom=table({name:'revive_room'},{mode:t.string().primaryKey(),body:t.string()});
const reviveAdmission=table({name:'revive_admission'},{key:t.string().primaryKey(),mode:t.string()});
const worldPeerLink = table({name:'world_peer_link'}, {id:t.string().primaryKey(),state:t.string()});
const editorCatalog=table({name:'editor_catalog'},{id:t.u8().primaryKey(),count:t.u32(),version:t.u64()});
const editorReader=table({name:'editor_reader'},{owner:t.string().primaryKey(),version:t.u64(),choices:t.string()});
const editorPlate=table({name:'editor_plate'},{id:t.string().primaryKey(),ordinal:t.u32().unique(),owner:t.string(),
  name:t.string(),revision:t.u32(),items:t.string(),document:t.string()});
const world = schema({ ...communityPlateTables, worldAdmission, worldSeat, worldJungleStart, worldProfile, worldLocalDemo, worldCatalog, worldLink, worldCityDrift, worldCityMotion, worldCityWorkshop, worldNewsDesk, worldNewsWalk, worldPeerLink,
  editorCatalog,editorReader,editorPlate,worldWaitRooms,worldWorkRecord,worldLightTile,reviveRoom,reviveAdmission,...portalTables,...globTables,...currencyTables,...axiomTables }, {
  env:{R11_REHEARSAL_GO:t.option(t.string()),WAIT_ROOM_PLATE_TERMS:t.option(t.string()),GLOB_FUNDING_ISSUER:t.option(t.string()),GLOB_PRINT_ISSUER:t.option(t.string()),
    WORLD_OBJECTIVE_VERIFIER:t.option(t.string()),GLOB_PLAY_VERIFIER:t.option(t.string()),NETWORK_COST_POLICY:t.option(t.string())}
});
export default world;

const digestStart=(text:string)=>bytesToHex(sha256(utf8ToBytes(text)));
export const init=world.init(tx=>initializeJungle(tx,digestStart));
export const world_jungle_start=world.procedure(
  {sessionId:t.string(),request:t.string()},t.string(),
  (ctx,{sessionId,request})=>ctx.withTx(tx=>JSON.stringify(
    reserveJungle(tx.db,tx.sender.toHexString(),Number(tx.timestamp.microsSinceUnixEpoch/1000n),sessionId,request,digestStart)
  ))
);

export const world_lighting=world.procedure({packet:t.string()},t.string(),(ctx,{packet})=>
  ctx.withTx(tx=>JSON.stringify(exchangeLighting(tx.db.worldLightTile,packet,Number(tx.timestamp.microsSinceUnixEpoch/1000n)))));

export const world_local_demo = world.procedure(
  {expectedRevision:t.string(), checkpoint:t.string()}, t.string(),
  (ctx,{expectedRevision,checkpoint}) => ctx.withTx(tx => JSON.stringify(localDemoCheckpoint(tx,expectedRevision,checkpoint)))
);

export const world_portal=world.procedure(
  {sessionId:t.string(),request:t.string()},t.string(),
  (ctx,{sessionId,request})=>ctx.withTx(tx=>JSON.stringify(portalCommand(tx,sessionId,request)))
);

export const world_axiom_gauge=world.procedure(
  {sessionId:t.string(),packet:t.string()},t.string(),
  (ctx,{sessionId,packet})=>ctx.withTx(tx=>JSON.stringify(axiomCommand(tx,sessionId,packet,(text:string)=>bytesToHex(sha256(utf8ToBytes(text)))))),
);
export const world_creator_currency=world.procedure(
  {sessionId:t.string(),packet:t.string()},t.string(),
  (ctx,{sessionId,packet})=>ctx.withTx(tx=>JSON.stringify(currencyCommand(tx,sessionId,packet,printGravyGlobs)))
);
export const world_objective_attest=world.procedure(
  {attestation:t.string()},t.string(),(ctx,{attestation})=>ctx.withTx(tx=>JSON.stringify(attestWorldObjective(tx,attestation)))
);
export const world_glob_print=world.procedure(
  {print:t.string()},t.string(),(ctx,{print})=>ctx.withTx(tx=>JSON.stringify(printGravyGlobs(tx,print)))
);

export const world_revive=world.procedure(
  {sessionId:t.string(),packet:t.string()},t.string(),
  (ctx,{sessionId,packet})=>ctx.withTx(tx=>JSON.stringify(reviveCommand(tx,sessionId,packet)))
);
export const world_revive_watch=world.procedure(
  {mode:t.string()},t.string(),
  (ctx,{mode})=>ctx.withTx(tx=>JSON.stringify(watchRevive(tx.db,Number(tx.timestamp.microsSinceUnixEpoch/1000n),mode)))
);

export const world_wait_room=world.procedure(
  {sessionId:t.string(),packet:t.string()},t.string(),
  (ctx,{sessionId,packet})=>ctx.withTx(tx=>JSON.stringify(roomCommand(tx,sessionId,packet)))
);

export const world_work_record=world.procedure(
  {sessionId:t.string(),packet:t.string()},t.string(),
  (ctx,{sessionId,packet})=>ctx.withTx(tx=>JSON.stringify(workRecord(tx,sessionId,packet)))
);

export const world_spectate=world.procedure({},t.string(),ctx=>ctx.withTx(tx=>JSON.stringify({
  ...spectateWorld(tx.db,Number(tx.timestamp.microsSinceUnixEpoch/1000n)),networkTariff:meteringPolicy(tx)
})));

export const world_editor_library=world.procedure(
  {sessionId:t.string(),request:t.string()},t.string(),
  (ctx,{sessionId,request})=>ctx.withTx(tx=>JSON.stringify(editorLibrary(tx,sessionId,request)))
);

export const world_glob_begin=world.procedure(
  {sessionId:t.string(),runId:t.string(),level:t.string()},t.string(),
  (ctx,{sessionId,runId,level})=>ctx.withTx(tx=>JSON.stringify(beginRun(tx,sessionId,runId,level)))
);
export const world_glob_inputs=world.procedure(
  {sessionId:t.string(),runId:t.string(),packet:t.string()},t.string(),
  (ctx,{sessionId,runId,packet})=>ctx.withTx(tx=>JSON.stringify(submitRun(tx,sessionId,runId,packet)))
);
export const world_glob_economy=world.procedure(
  {sessionId:t.string()},t.string(),(ctx,{sessionId})=>ctx.withTx(tx=>JSON.stringify(globEconomy(tx,sessionId)))
);
export const world_glob_collect=world.procedure(
  {sessionId:t.string(),completionId:t.string()},t.string(),
  (ctx,{sessionId,completionId})=>ctx.withTx(tx=>JSON.stringify(collectGlobSet(tx,sessionId,completionId)))
);
export const world_glob_record_funding=world.procedure(
  {settlement:t.string()},t.string(),(ctx,{settlement})=>ctx.withTx(tx=>JSON.stringify(recordGlobFunding(tx,settlement)))
);
export const world_glob_attest_play=world.procedure(
  {attestation:t.string()},t.string(),(ctx,{attestation})=>ctx.withTx(tx=>JSON.stringify(attestGlobPlay(tx,attestation)))
);

export const world_peer_signal = world.procedure(
  {sessionId:t.string(),messageJSON:t.string()},t.string(),
  (ctx,{sessionId,messageJSON})=>ctx.withTx(tx=>JSON.stringify(
    signalWorldPeer(tx.db,tx.sender.toHexString(),Number(tx.timestamp.microsSinceUnixEpoch/1000n),sessionId,messageJSON)
  ))
);

export const world_join = world.procedure(
  { displayName: t.string(), sessionId: t.string(), poseJSON: t.string() }, t.string(),
  (ctx, { displayName, sessionId, poseJSON }) => ctx.withTx(tx => {
    const result=joinWorld(tx.db,tx.sender.toHexString(),Number(tx.timestamp.microsSinceUnixEpoch/1000n),displayName,sessionId,poseJSON);
    const start='frame' in result && tx.db.worldJungleStart.id.find(1);
    const rehearsal=start?{jungleStart:{occurrence:start.occurrence,course:start.course,
      terrain:start.terrain,grid:start.grid,go:Number(start.go)}}:{};
    return JSON.stringify({...result,...rehearsal,networkTariff:meteringPolicy(tx)});
  })
);

export const world_sync = world.procedure(
  { sessionId: t.string(), commandJSON: t.string(), peerCursor: t.string(), packCursor: t.string() }, t.string(),
  (ctx, { sessionId, commandJSON, peerCursor, packCursor }) => ctx.withTx(tx => JSON.stringify(
    syncWorld(tx.db, tx.sender.toHexString(), Number(tx.timestamp.microsSinceUnixEpoch / 1000n),
      sessionId, commandJSON, peerCursor, packCursor)
  ))
);

export const world_leave = world.procedure(
  { sessionId: t.string() }, t.string(),
  (ctx, { sessionId }) => ctx.withTx(tx => JSON.stringify(
    leaveWorld(tx.db, tx.sender.toHexString(), Number(tx.timestamp.microsSinceUnixEpoch / 1000n), sessionId)
  ))
);

export const world_plate_edit = world.procedure(
  { sessionId: t.string(), editJSON: t.string() }, t.string(),
  (ctx, { sessionId, editJSON }) => ctx.withTx(tx => JSON.stringify(
    editWorldPlate(tx.db, tx.sender.toHexString(), Number(tx.timestamp.microsSinceUnixEpoch / 1000n),
      sessionId, editJSON)
  ))
);
