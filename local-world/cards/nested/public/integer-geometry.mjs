/** Exact local geometry, not movement rules. Coordinates are signed integer finest
 * units. No clock, owner callback, floating coordinate or collision response here. */
export const GEOMETRY_LIMITS=Object.freeze({bodies:128,decimalDigits:80});
export const GEOMETRY_PLANES=Object.freeze({xy:Object.freeze(['x','y']),xz:Object.freeze(['x','z']),yz:Object.freeze(['y','z'])});
export const PIXEL_ROUNDINGS=Object.freeze(['floor','nearest-ties-even','nearest-ties-away']);
const axes=['x','y','z'];
const fail=code=>{throw Object.assign(new TypeError(code),{code});};
export function freezeGeometry(v){if(v&&typeof v==='object'){Object.values(v).forEach(freezeGeometry);Object.freeze(v);}return v;}
export function exactGeometryRecord(v,keys){
 if(!v||typeof v!=='object'||![Object.prototype,null].includes(Object.getPrototypeOf(v))||Reflect.ownKeys(v).length!==keys.length)fail('GEOMETRY_PLAIN_RECORD_REQUIRED');
 const result={};for(const k of keys){const d=Object.getOwnPropertyDescriptor(v,k);if(!d||!d.enumerable||!Object.hasOwn(d,'value'))fail('GEOMETRY_DATA_FIELD_REQUIRED');result[k]=d.value;}return result;
}
export function geometryInteger(value){
 if(typeof value!=='string'||value.length>GEOMETRY_LIMITS.decimalDigits+1||! /^(?:0|-?[1-9][0-9]*)$/.test(value)||value.replace('-','').length>GEOMETRY_LIMITS.decimalDigits)fail('GEOMETRY_CANONICAL_INTEGER_REQUIRED');
 return BigInt(value);
}
const vector=input=>{const v=exactGeometryRecord(input,axes);for(const a of axes)geometryInteger(v[a]);return v;};
export function validateGeometryScene(input){
 const s=exactGeometryRecord(input,['schema','unitsPerPixel','pixelRounding','displayOrigin','pixelsPerSceneUnit','editStepUnits','initialPlane','bodies']);
 if(s.schema!=='integer-geometry-scene.v1')fail('GEOMETRY_SCHEMA_REQUIRED');
 for(const k of ['unitsPerPixel','pixelsPerSceneUnit','editStepUnits'])if(geometryInteger(s[k])<=0n)fail('GEOMETRY_POSITIVE_SCALE_REQUIRED');
 if(!PIXEL_ROUNDINGS.includes(s.pixelRounding)||!Object.hasOwn(GEOMETRY_PLANES,s.initialPlane))fail('GEOMETRY_EXPLICIT_PROJECTION_REQUIRED');
 s.displayOrigin=vector(s.displayOrigin);
 const bs=s.bodies;if(!Array.isArray(bs)||Object.getPrototypeOf(bs)!==Array.prototype||bs.length<1||bs.length>GEOMETRY_LIMITS.bodies||Reflect.ownKeys(bs).length!==bs.length+1)fail('GEOMETRY_BODY_BOUND');
 const ids=new Set();s.bodies=[];
 for(let i=0;i<bs.length;i++){
  const d=Object.getOwnPropertyDescriptor(bs,String(i));if(!d||!d.enumerable||!Object.hasOwn(d,'value'))fail('GEOMETRY_DENSE_BODIES_REQUIRED');
  const b=exactGeometryRecord(d.value,['id','layer','min','max','gridOrigin']);
  for(const k of ['id','layer'])if(typeof b[k]!=='string'||! /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/.test(b[k]))fail('GEOMETRY_IDENTIFIER_REQUIRED');
  if(ids.has(b.id))fail('GEOMETRY_DUPLICATE_BODY');ids.add(b.id);
  b.min=vector(b.min);b.max=vector(b.max);b.gridOrigin=vector(b.gridOrigin);
  if(axes.some(a=>geometryInteger(b.min[a])>=geometryInteger(b.max[a])))fail('GEOMETRY_POSITIVE_EXTENT_REQUIRED');
  s.bodies.push(b);
 }
 // Canonical ID order; supplied array order cannot select query order.
 s.bodies.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 return freezeGeometry(s);
}
export function quantizeInteger(value,unit,rounding){
 if(typeof value!=='bigint'||typeof unit!=='bigint'||unit<=0n||!PIXEL_ROUNDINGS.includes(rounding))fail('GEOMETRY_QUANTIZATION_REQUIRED');
 let q=value/unit,r=value%unit;
 if(r<0n){q--;r+=unit;} // Euclidean quotient, never JS truncation at negative zero.
 if(rounding!=='floor'){
  const twice=r*2n;
  if(twice>unit||(twice===unit&&(rounding==='nearest-ties-even'?q%2n!==0n:value>=0n)))q++;
 }
 return Object.freeze({pixel:q,residual:value-q*unit});
}
function rect(body,plane){const [u,v]=GEOMETRY_PLANES[plane];return {minU:geometryInteger(body.min[u]),maxU:geometryInteger(body.max[u]),minV:geometryInteger(body.min[v]),maxV:geometryInteger(body.max[v])};}
export function rectangleRelation(left,right){
 for(const r of [left,right]){const v=exactGeometryRecord(r,['minU','maxU','minV','maxV']);if(Object.values(v).some(x=>typeof x!=='bigint')||v.minU>=v.maxU||v.minV>=v.maxV)fail('GEOMETRY_INTEGER_RECTANGLE_REQUIRED');}
 const min=(a,b)=>a<b?a:b,max=(a,b)=>a>b?a:b;
 const u=min(left.maxU,right.maxU)-max(left.minU,right.minU),v=min(left.maxV,right.maxV)-max(left.minV,right.minV);
 return Object.freeze({relation:u<0n||v<0n?'disjoint':u===0n||v===0n?'touch':'overlap',overlapU:u.toString(),overlapV:v.toString()});
}
function projected(body,scene){
 const unit=geometryInteger(scene.unitsPerPixel),bounds={},residuals={};
 for(const bound of ['min','max']){bounds[bound]={};residuals[bound]={};for(const a of axes){const origin=geometryInteger(body.gridOrigin[a]),q=quantizeInteger(geometryInteger(body[bound][a])-origin,unit,scene.pixelRounding);bounds[bound][a]=(origin+q.pixel*unit).toString();residuals[bound][a]=q.residual.toString();}}
 return {id:body.id,layer:body.layer,exact:{min:{...body.min},max:{...body.max}},locked:bounds,residuals,gridOrigin:{...body.gridOrigin}};
}
/** Every same-layer pair has a descriptive relation. No response, player collider
 * assignment, automatic layer compression or silent edge-touch policy exists. */
export function analyzeGeometryScene(input,plane){
 const s=validateGeometryScene(input);if(!Object.hasOwn(GEOMETRY_PLANES,plane))fail('GEOMETRY_PLANE_REQUIRED');
 const relations=[];
 for(let i=0;i<s.bodies.length;i++)for(let j=i+1;j<s.bodies.length;j++)if(s.bodies[i].layer===s.bodies[j].layer)relations.push({a:s.bodies[i].id,b:s.bodies[j].id,layer:s.bodies[i].layer,...rectangleRelation(rect(s.bodies[i],plane),rect(s.bodies[j],plane))});
 return freezeGeometry({plane,unitsPerPixel:s.unitsPerPixel,pixelRounding:s.pixelRounding,displayOrigin:s.displayOrigin,pixelsPerSceneUnit:s.pixelsPerSceneUnit,bodies:s.bodies.map(b=>projected(b,s)),relations});
}
/** Exact integer edit of supplied geometry. No velocity, timestep or game action. */
export function translateGeometryBody(input,edit){
 const {id,axis,delta}=exactGeometryRecord(edit,['id','axis','delta']);
 const s=validateGeometryScene(input);if(typeof id!=='string'||!axes.includes(axis))fail('GEOMETRY_EDIT_REQUIRED');const amount=geometryInteger(delta),body=s.bodies.find(b=>b.id===id);if(!body)fail('GEOMETRY_UNKNOWN_BODY');
 const copy={...s,bodies:s.bodies.map(b=>({...b,min:{...b.min},max:{...b.max},gridOrigin:{...b.gridOrigin}}))},b=copy.bodies.find(b=>b.id===id);
 // The object's local display grid does not move with its position; otherwise
 // translating would erase the subpixel/pixel distinction on every edit.
 for(const k of ['min','max'])b[k][axis]=(geometryInteger(b[k][axis])+amount).toString();
 return validateGeometryScene(copy);
}
