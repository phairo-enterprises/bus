import { PACK_RACE_GATES, packParticipant, packProgress, packRanks } from './pack-race.mjs';
import { PACK_TICKS_PER_SLOT } from './pack-pose.mjs';

export function readRaceSpectators(db,now,leaseMs) {
  const seats=Array.from(db.worldSeat.iter(),row=>JSON.parse(row.body));
  return raceSpectatorSnapshot(seats,now,leaseMs);
}

// The gateway supplies one committed room revision. Watching does not advance
// its clock, renew a lease, or disclose an owner's in-between movement.
export function raceSpectatorSnapshot(seats, now, leaseMs) {
  const field = seats.filter(seat => now-seat.lastSeen < leaseMs &&
    packParticipant(seat) && seat.packRace?.sample);
  const ranks = packRanks(field.map(seat => packProgress(seat,seat.actor,seat.app.gate)));
  const racers = field.map(seat => {
    const {band,sample} = seat.packRace;
    return {id:seat.id,name:seat.displayName,band,rank:ranks.get(seat.id),gate:seat.app.gate,
      x:sample.x,y:sample.y,z:sample.z,sampledTick:sample.slot*PACK_TICKS_PER_SLOT};
  });
  racers.sort((a,b) => a.rank-b.rank);
  return {version:1,room:'rat',pollAfterMs:500,population:racers.length,
    landmarks:{start:{x:0,z:0},finish:{...PACK_RACE_GATES.at(-1)}},racers};
}
