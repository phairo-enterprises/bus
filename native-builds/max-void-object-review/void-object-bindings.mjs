import {voidStarAnchor,projectVoidAnchor,starOutline,voidTints} from './world-stars.mjs';
import {verifyObject} from './textme-object-bridge.mjs';
const digest=/^[a-f0-9]{64}$/;
const finite=n=>typeof n==='number'&&Number.isFinite(n);
const fail=message=>{throw new Error(message)};
const same=(a,b)=>a.path===b.path&&a.objectHash===b.objectHash&&a.version===b.version;
// Do not derive world coordinates, a geometry type, or a radius from a
// filename/hash. The existing verified TextMe index has no such metadata.
// A trusted placement source must supply the explicit binding, an actual
// source-backed geometry resolver must supply the radius after verification.
export function createVoidObjectBindings({index,placements,resolveVerifiedGeometry,sha256}){
  if(!index||!digest.test(index.version)||!Array.isArray(index.objects)||!Array.isArray(placements)||typeof resolveVerifiedGeometry!=='function'||typeof sha256!=='function')fail('Verified index, explicit placements, and trusted geometry resolver required');
  const byPath=new Map(index.objects.map(object=>[object.path,object]));
  const entries=new Map(),loaded=new Map(),epochs=new Map();
  const revise=id=>{const next=Symbol();epochs.set(id,next);return next;};
  const drop=id=>{const old=loaded.get(id);loaded.delete(id);old?.release?.();};
  for(const p of placements){
    const object=byPath.get(p?.path);
    if(!object||!same(object,p)||object.version!==index.version||typeof p.primitive!=='string'||!p.primitive||p.primitive.length>80)fail('Unknown or stale object/primitive');
    if(!p.anchor||!['i','j','k','n'].every(n=>Number.isSafeInteger(p.anchor[n])))fail('Explicit lattice anchor required');
    const a=voidStarAnchor(p.anchor.i,p.anchor.j,p.anchor.k,p.anchor.n);
    if(entries.has(a.id))fail('Two objects cannot claim the same explicit anchor');
    entries.set(a.id,Object.freeze({object,primitive:p.primitive,anchor:Object.freeze(a)}));
  }
  async function activate(id,bytes){
    const entry=entries.get(id);if(!entry)fail('Unbound anchor');
    if(!(bytes instanceof Uint8Array))fail('Exact bytes required');
    const epoch=revise(id);drop(id);
    // Snapshot bytes before the asynchronous digest; caller mutation cannot
    // swap the byte array between proof and geometry resolution.
    const snapshot=Uint8Array.from(bytes);
    const proof=await verifyObject(entry.object,snapshot,sha256);
    if(epochs.get(id)!==epoch)return false;
    const geometry=await resolveVerifiedGeometry(proof,entry.primitive,snapshot);
    if(epochs.get(id)!==epoch){geometry?.release?.();return false;}
    if(!geometry||!finite(geometry.radius)||geometry.radius<=0){geometry?.release?.();fail('No verified geometry bounds for this object');}
    // A resolver can return a per-placement release handle. It must never
    // dispose a shared primitive belonging to another placement.
    loaded.set(id,Object.freeze({radius:geometry.radius,handle:geometry.handle,release:geometry.release}));return true;
  }
  function deactivate(id){if(!entries.has(id))return;revise(id);drop(id);}
  function marker(entry,origin){
    const point=projectVoidAnchor(entry.anchor,origin);if(!point||point.z>=0)return null;
    const radius=point.ink===1?1:.5; // exact existing still painter's marker
    return Object.freeze({point:Object.freeze(point),radius,outline:Object.freeze(starOutline(point.ink).map(p=>Object.freeze([...p]))),tint:voidTints[point.ink]});
  }
  // Conservative angular cone width in the existing still painter's
  // orthographic direction projection. The marker itself retains exact
  // original positions/ink/size when the bound object is still distant.
  // Geometry activation threshold is derived only from that footprint;
  // no invented world distance or arbitrary number of pixels.
  function footprint(anchor,origin,radius,width,height){
    const dx=anchor.x-origin.x,dy=anchor.y-origin.y,dz=anchor.z-origin.z;
    const d=Math.hypot(dx,dy,dz);if(d<=radius)return Infinity;
    const s=radius/d,c=Math.sqrt(1-s*s),a=dx/d,b=dy/d;
    const range=u=>{
      const v=Math.sqrt(Math.max(0,1-u*u));
      const low=u<=-c?-1:u*c-v*s,high=u>=c?1:u*c+v*s;
      return high-low;
    };
    return Math.max(range(a)*width/2,range(b)*height/2);
  }
  function state(id,{origin,width,height}){
    if(!origin||!['x','y','z'].every(k=>finite(origin[k]))||!finite(width)||width<=0||!finite(height)||height<=0)fail('Real observer and viewport required');
    const entry=entries.get(id);if(!entry)return {kind:'unbound'};
    const mark=marker(entry,origin),geometry=loaded.get(id);
    if(!mark)return {kind:'outside-quiet-view'};
    if(!geometry)return {kind:'placeholder',marker:mark};
    const extent=footprint(entry.anchor,origin,geometry.radius,width,height);
    if(extent<=2*mark.radius)return {kind:'loaded-marker',marker:mark};
    // This is a request to the existing in-world renderer, not a renderer.
    // The actual loaded scene must honour the explicit source/placement.
    return {kind:'geometry-demand',source:entry.object,primitive:entry.primitive,anchor:entry.anchor,geometry:geometry.handle,projectedExtent:extent};
  }
  return Object.freeze({activate,deactivate,state,ids:()=>[...entries.keys()]});
}
