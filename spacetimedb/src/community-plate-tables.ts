import {table,t} from 'spacetimedb/server';

export const communityPlate = table({name:'community_plate'}, {
  id:t.string().primaryKey(), handleKey:t.string().unique(), handle:t.string(), title:t.string(),
  revision:t.u32(), counts:t.string(), items:t.string()
});
export const communityBallot = table({name:'community_ballot'}, {
  id:t.string().primaryKey(), items:t.string()
});

export const museumPlacement = table({name:'museum_placement'}, {
  id:t.string().primaryKey(), route:t.string()
});
