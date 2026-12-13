const prefix='max.plate.race-best.v1/';
const keyFor=(course,ticks)=>prefix+course+'/'+ticks;
const validTicks=ticks=>Number.isSafeInteger(ticks) && ticks>0;

export function createRaceRecords(storage) {
  const saved=new Map(),pending=new Map();

  // The time is part of the key. Two finishers can publish in either order
  // without overwriting one another, even while an older build saves its prefs.
  function receive(key) {
    if(!key?.startsWith(prefix))return;
    const split=key.lastIndexOf('/'),course=key.slice(prefix.length,split),ticks=Number(key.slice(split+1));
    if(course && validTicks(ticks))saved.set(course,Math.min(saved.get(course)??Infinity,ticks));
  }
  function refresh() {
    try {
      for(let i=0;i<storage.length;i++)receive(storage.key(i));
    } catch {} // Blocked storage still permits records during this session.
  }
  refresh();

  function set(course,ticks) {
    if(!validTicks(ticks))return;
    refresh(); // The faster finisher's storage event may still be queued.
    const previous=saved.get(course),best=Math.min(ticks,pending.get(course)??Infinity);
    if(best>=(previous??Infinity)){pending.delete(course);return;}
    pending.set(course,best);
    try {
      const key=keyFor(course,best);
      storage.setItem(key,'1');
      if(storage.getItem(key)!=='1')return;
      saved.set(course,best);
      pending.delete(course);
      // Only retire a slower entry once the replacement is durable.
      if(previous!==undefined)storage.removeItem(keyFor(course,previous));
    } catch {}
  }
  function get(course) {
    if(pending.has(course))return Math.min(pending.get(course),saved.get(course)??Infinity);
    return saved.get(course);
  }
  function retained(course){
    const ticks=get(course);
    try{return validTicks(ticks) && storage.getItem(keyFor(course,ticks))==='1';}
    catch{return false;}
  }
  function retry(course){
    if(!pending.has(course))return false;
    set(course,pending.get(course));
    return true;
  }
  return {get,set,receive,retained,retry};
}
