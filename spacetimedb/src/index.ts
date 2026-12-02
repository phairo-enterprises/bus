import { schema, table, t } from 'spacetimedb/server';
import { joinWorld, syncWorld, leaveWorld, editWorldPlate } from './world-service.mjs';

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

const worldProfile = table({ name: 'world_profile' }, {
  key: t.string().primaryKey(),
  progress: t.string(),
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

const world = schema({ worldAdmission, worldSeat, worldProfile, worldCatalog, worldLink });
export default world;

export const world_join = world.procedure(
  { displayName: t.string(), sessionId: t.string(), poseJSON: t.string() }, t.string(),
  (ctx, { displayName, sessionId, poseJSON }) => ctx.withTx(tx => JSON.stringify(
    joinWorld(tx.db, tx.sender.toHexString(), Number(tx.timestamp.microsSinceUnixEpoch / 1000n),
      displayName, sessionId, poseJSON)
  ))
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
