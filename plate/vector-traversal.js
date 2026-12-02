// A traversal belongs to one coordinate frame and one continuous observation
// or simulation. The caller keeps disjoint tracks as separate traversals.
export function createTraversal({space,mover,mode,points,frame,unit}){
  if(space!=='physical' && space!=='simulated')throw new TypeError('Choose a physical or simulated traversal.');
  if(!named(mover) || !named(mode))throw new TypeError('A traversal needs a mover and a travel mode.');
  if(!Array.isArray(points) || !points.length)throw new TypeError('A traversal needs at least one point.');
  const simulated=space==='simulated',validCoordinate=simulated?Number.isSafeInteger:Number.isFinite;
  const legs=[];
  const samples=points.map(point=>{
    if(!point || !validCoordinate(point.x) || !validCoordinate(point.z) ||
       (point.y!=null && !validCoordinate(point.y)))throw new TypeError('Invalid traversal coordinates.');
    if(point.mode!=null && !named(point.mode))throw new TypeError('Invalid travel mode.');
    if(point.time!=null && !Number.isSafeInteger(point.time))throw new TypeError('Invalid observation time.');
    return simulated?{...point,y:point.y??0}:{...point};
  });
  for(let index=1;index<samples.length;index++){
    const start=samples[index-1],end=samples[index];
    const dx=end.x-start.x,dy=start.y==null || end.y==null?null:end.y-start.y,dz=end.z-start.z;
    if(!validCoordinate(dx) || !validCoordinate(dz) || (dy!==null && !validCoordinate(dy)))
      throw new RangeError('Traversal leg is outside the coordinate range.');
    legs.push({dx,dy,dz,mode:start.mode??mode});
  }
  return {space,mover,mode,...(frame==null?{}:{frame}),...(unit==null?{}:{unit}),points:samples,legs};
}

function named(value){return typeof value==='string' && value.trim().length>0;}

function splitProduct(a,b,divisor){
  const product=a*b;
  if(Number.isSafeInteger(product))return [Math.trunc(product/divisor),product%divisor];
  const exact=BigInt(a)*BigInt(b),denominator=BigInt(divisor);
  return [Number(exact/denominator),Number(exact%denominator)];
}

// The sandbox allocates equal time per leg. Repeating a waypoint gives it a
// dwell interval. Physical observation timestamps remain on their own points.
export function sampleTraversal(route,step,totalSteps){
  if(!Number.isSafeInteger(step) || !Number.isSafeInteger(totalSteps) || totalSteps<=0)
    throw new RangeError('A route sample needs an integer step and positive duration.');
  const t=Math.max(0,Math.min(step,totalSteps)),count=route.legs.length;
  const [index,remainder]=splitProduct(t,count,totalSteps);
  const point=route.points[index];
  if(!remainder)return {x:point.x,y:point.y??null,z:point.z};
  const leg=route.legs[index];
  const offset=route.space==='simulated'
    ? delta=>splitProduct(delta,remainder,totalSteps)[0]
    : delta=>delta*(remainder/totalSteps);
  return {x:point.x+offset(leg.dx),y:leg.dy===null?null:point.y+offset(leg.dy),z:point.z+offset(leg.dz)};
}
