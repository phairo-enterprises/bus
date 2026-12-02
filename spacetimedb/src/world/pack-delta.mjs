import { packDeltaFields } from './pack-delta-client.mjs';

// The cursor and one bounded reconstruction base persist with the requesting seat.
function packRememberSnapshot(view,seat,roster) {
  const revision=(seat.packViewRevision??0)+1;
  seat.packViewRevision=revision;
  const cursor=seat.id+revision.toString(16).padStart(16,'0');
  const entries=new Map(), incarnations=new Map();
  for (const other of roster??[]) {
    if (other.packRace && other.app.room==='rat') incarnations.set(other.id,other.packRace.entry??0);
  }
  for (const s of view.racers) entries.set(s.id,{name:s.name,band:s.band,entry:incarnations.get(s.id)});
  view.strawmen.forEach((s,index)=>entries.set(s.id,{name:s.name,band:s.band,
    entry:incarnations.get(s.id),index,values:packDeltaFields.map(field=>s[field])}));
  const snapshot={id:seat.id,entry:seat.packRace.entry??0,band:view.band,tick:view.tick,entries};
  seat.packViewBase={...snapshot,cursor,entries:[...entries]};
  return {cursor,snapshot};
}

export function packRaceDelta(view, seat, options={}, roster) {
  if (!view || options.packProtocol!==1) return view;
  const saved=seat.packViewBase;
  const previous=saved && saved.cursor===options.packCursor ? {...saved,entries:new Map(saved.entries)} : null;
  const {cursor,snapshot}=packRememberSnapshot(view,seat,roster);
  const full=()=>({...view,delta:{v:1,reset:true,cursor}});
  if (!previous || previous.id!==snapshot.id || previous.entry!==snapshot.entry ||
      previous.band!==snapshot.band || previous.tick>snapshot.tick ||
      previous.entries.size!==snapshot.entries.size) return full();
  const patches=[];
  for (const [id,current] of snapshot.entries) {
    const old=previous.entries.get(id);
    if (!old || old.name!==current.name || old.band!==current.band || old.entry!==current.entry) return full();
    if (!current.values) continue;
    const patch=[old.index,0];
    for (let i=0;i<packDeltaFields.length;i++) {
      const n=current.values[i];
      if (n===old.values[i]) continue;
      patch[1]|=1<<i;
      patch.push(n);
    }
    if (patch[1]) patches.push(patch);
  }
  const delta={v:1,reset:false,base:options.packCursor,cursor,patches};
  // Empty and tiny fields sometimes cost less to resend than to address by
  // two cursor tokens. Larger fields encode only numeric differences.
  if (view.strawmen.length<=1 && JSON.stringify(delta).length>=
      JSON.stringify({v:1,reset:true,cursor}).length+JSON.stringify(view.strawmen).length) return full();
  const {strawmen,...current}=view;
  return {...current,delta};
}
