// The resident World owns its layout, districts, streaming revision and spawn.
// Both phases borrow the same measured objects. Neither phase writes to the
// original layout, course plates or collider arrays.
const registrations=new WeakMap();
const empty=Object.freeze([]);

function join(cache,outer,inside){
  if(!outer?.length)return inside;
  if(!inside?.length || outer===inside)return outer;
  let rows=cache.get(outer);
  if(!rows){
    rows=outer.concat(inside);
    cache.set(outer,rows);
  }
  return rows;
}

export function sharedJungleGround(hub,course){
  if(!course?.surveyRevision || !course.space?.plates || !hub?.space?.plates)return hub;
  if(hub.sharedJungle===course && hub.jungleGround)return hub;
  const exterior=hub.jungleGround?.exterior??hub.space;
  const measured=course.space;
  let cache=registrations.get(measured);
  if(!cache){
    cache={plates:new WeakMap(),round:new WeakMap(),solids:new WeakMap()};
    registrations.set(measured,cache);
  }
  const {plates,roundSolids=empty}=measured;
  const space={...exterior,
    minX:Math.min(exterior.minX??0,measured.minX),
    width:Math.max(exterior.width,measured.width),
    minZ:Math.min(exterior.minZ,measured.minZ),
    maxZ:Math.max(exterior.maxZ,measured.maxZ),
    plates:join(cache.plates,exterior.plates,plates),
    roundSolids:join(cache.round,exterior.roundSolids,roundSolids),
    solids:join(cache.solids,exterior.solids,measured.solids??empty)
  };
  const jungleGround={exterior,measured,plates,roundSolids};
  return {...hub,space,sharedJungle:course,jungleGround,
    depthCourse:course.depthCourse,jungleTree:course.jungleTree,
    surveyRevision:course.surveyRevision};
}
