import {createVisionVolume} from './vision-volume.js';
import {canvasOccludingFaces, createCanvasEyeOcclusion, eyeFaceVisible} from './canvas-eye-occlusion.js';
import {visibleWorldPrimitive} from './canvas-panorama.js';
import {LOCAL_PIN_REACH, LOCAL_PIN_OPACITY, PIN_REACH_DEFAULT, PIN_REACH_MIN, pinReachLimit} from './pin-range.js';
import {appendUncovered} from './pin-fragment-union.js';

function sourceRange(part) {
  const range = part.geometry.drawRange;
  const start = Math.max(range.start, part.group?.start ?? 0);
  const groupEnd = part.group ? part.group.start + part.group.count : Infinity;
  const end = Math.max(start, Math.min(range.start + range.count, groupEnd, part.indices.length));
  return {start, end:end - (end - start) % part.step};
}

function castsShadow(part) {
  const m = part.material;
  return part.step === 3 && !m.transparent && m.opacity === 1 &&
    m.depthWrite && !m.alphaMap && !m.alphaTest;
}

function outputPoint({wx, wy, wz, u, v}) {
  const point = {x:wx, y:wy, z:wz};
  if (u !== undefined) Object.assign(point, {u, v});
  return point;
}

// World-space component tests reject enclosed-model features beyond this
// source before depth-mask construction or per-vertex sight clipping.
function outsideBox(box, a, b, c=b, d=c) {
  return (a.x<box.min.x && b.x<box.min.x && c.x<box.min.x && d.x<box.min.x) ||
    (a.x>box.max.x && b.x>box.max.x && c.x>box.max.x && d.x>box.max.x) ||
    (a.y<box.min.y && b.y<box.min.y && c.y<box.min.y && d.y<box.min.y) ||
    (a.y>box.max.y && b.y>box.max.y && c.y>box.max.y && d.y>box.max.y) ||
    (a.z<box.min.z && b.z<box.min.z && c.z<box.min.z && d.z<box.min.z) ||
    (a.z>box.max.z && b.z>box.max.z && c.z>box.max.z && d.z>box.max.z);
}

// Registered ground batches contain separated supports in source order.
// Reject a contiguous range only when every point is outside the same side
// of the pin box. Matching the original strict inequalities keeps edge hits.
const rangeIndices = 24 * 3;
function staticRanges(cache, part, start, end) {
  const data=part.mesh?.userData;
  if (end-start<=rangeIndices || part.step!==3 || !data?.staticGround ||
      !(data.surveySurface || data.startingEnds) || !part.matrix?.clone) return;
  const {vertices,indices,positionVersion,indexVersion,matrix}=part;
  let entry=cache.get(part);
  if (entry && entry.start===start && entry.end===end && entry.vertices===vertices &&
      entry.indices===indices && entry.positionVersion===positionVersion &&
      entry.indexVersion===indexVersion && entry.matrix.equals(matrix)) return entry.ranges;
  const ranges=new Float64Array(6*Math.ceil((end-start)/rangeIndices));
  for (let i=start,k=0;i<end;i+=rangeIndices,k+=6) {
    let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
    const stop=Math.min(i+rangeIndices,end);
    for (let j=i;j<stop;j++) {
      const p=vertices[indices[j]];
      x0=Math.min(x0,p.x); x1=Math.max(x1,p.x);
      y0=Math.min(y0,p.y); y1=Math.max(y1,p.y);
      z0=Math.min(z0,p.z); z1=Math.max(z1,p.z);
    }
    ranges[k]=x0; ranges[k+1]=x1; ranges[k+2]=y0;
    ranges[k+3]=y1; ranges[k+4]=z0; ranges[k+5]=z1;
  }
  cache.set(part,{start,end,vertices,indices,positionVersion,indexVersion,matrix:matrix.clone(),ranges});
  return ranges;
}

function outsideRange(bounds, ranges, offset) {
  return ranges[offset+1]<bounds.min.x || ranges[offset]>bounds.max.x ||
    ranges[offset+3]<bounds.min.y || ranges[offset+2]>bounds.max.y ||
    ranges[offset+5]<bounds.min.z || ranges[offset+4]>bounds.max.z;
}

// Consecutive triangles can form one indivisible shadow quad. Share
// bounds only if no quad crosses a range boundary, otherwise retain the
// complete ordered shadow scan for this part.
function shadowOffsets(topology) {
  if (topology.offsets!==undefined) return topology.offsets;
  const {start,end,faces}=topology;
  const offsets=new Uint32Array(Math.ceil((end-start)/rangeIndices)+1);
  let source=start, face=0;
  for (let i=1; i<offsets.length-1; i++) {
    const stop=start+i*rangeIndices;
    while (source<stop) source+=faces[face++].length===4 ? 6 : 3;
    if (source!==stop) {
      topology.offsets=null;
      return null;
    }
    offsets[i]=face;
  }
  offsets[offsets.length-1]=faces.length;
  topology.offsets=offsets;
  return offsets;
}

function combine(bearings, layer, pins, portraits, pointEye=null,localOpacity=LOCAL_PIN_OPACITY) {
  const geometry = pins ? pins.geometry.slice() : [];
  if (portraits) for (const triangle of portraits.geometry) geometry.push(triangle);
  const surfaces = new Map();
  for (const fragments of bearings) for (const {part, primitive, points} of fragments) {
    // With no placed pins, opposite halves already partition each face.
    // Only a primitive exactly on the shared plane needs a union. Keep
    // that exception out of the per-triangle allocation path.
    if(pointEye && (Math.abs(points[0].wz-pointEye.z)>1e-6 || Math.abs(points[1].wz-pointEye.z)>1e-6 ||
        points[2] && Math.abs(points[2].wz-pointEye.z)>1e-6)){
      geometry.push({mesh:part.mesh,primitive,material:part.material,color:part.paint[primitive]??part.base,
        layer,opacityScale:localOpacity,points:points.map(outputPoint)});
      continue;
    }
    let meshSurfaces = surfaces.get(part.mesh);
    if (!meshSurfaces) surfaces.set(part.mesh, meshSurfaces = new Map());
    let accepted = meshSurfaces.get(primitive);
    if (!accepted) {
      const prior = part.mesh.portrait && portraits ? portraits : pins;
      accepted = prior?.surfaces.get(part.mesh)?.get(primitive)?.slice() ?? [];
      meshSurfaces.set(primitive, accepted);
    }
    const previous = accepted.length;
    appendUncovered(accepted, points);
    for (let i = previous; i < accepted.length; i++) {
      const polygon = accepted[i].map(outputPoint);
      const props = {mesh:part.mesh, primitive, material:part.material,
        color:part.paint[primitive] ?? part.base, layer,
        opacityScale:layer === 'pin' ? 1 : localOpacity};
      if (polygon.length === 2) geometry.push({...props, points:polygon});
      else for (let j = 1; j + 1 < polygon.length; j++) {
        geometry.push({...props, points:[polygon[0], polygon[j], polygon[j + 1]]});
      }
    }
  }
  return {geometry,surfaces};
}

/**
 * Select world-space triangles and segments without a display camera.
 * queryGeometry(Box3, planes) supplies intersecting, visible source parts from
 * cabinetHologram(root, 1, Infinity, T).parts, in absolute Y-up plate units.
 * The inward-facing planes are live for the current bearing.
 * Use the same source mesh and topology for the duration of one selection.
 * map carries the original room/plates used for support and ledge shadows.
 *
 * A view is {type:'directional'|'point', position:{x,y,z}, yaw, pitch, roll, reach}.
 * Position is the eye. Angles are radians, yaw zero faces +Z, yaw π/2 faces
 * +X. A point samples both halves of the native sight volume at that eye.
 * localExtent is the local sight volume's maximum forward reach.
 * Optional revisionFor(bounds, planes, parts) identifies current candidates, transforms,
 * materials and occluders in those bounds. Omission disables cross-frame reuse.
 * staticRevisionFor(bounds, planes) excludes noncasting actor portraits so their motion
 * can use a stationary pin's existing depth mask and world fragments.
 *
 * Each result retains its source mesh, source primitive index, material,
 * color, clipped points (including UVs), layer and opacityScale.
 */
export function createPinVisibilitySelector(T) {
  const localSight = createVisionVolume(T);
  const localDepth = createCanvasEyeOcclusion();
  const faceTopology = new WeakMap(), rangeCache = new WeakMap();
  let bearings = new Map();
  let pinBearings, pinUnion, portraitBearings, portraitUnion;

  function prepareDepth(sight, depth, parts, bounds, eye) {
    depth.reset(eye.x, eye.y, eye.z);
    // Register the true opaque surfaces before testing any target, so
    // visibility is independent of the index's candidate order.
    for (const part of parts) {
      if (!castsShadow(part)) continue;
      const {start, end} = sourceRange(part);
      let cachedFaces = faceTopology.get(part);
      if (!cachedFaces || cachedFaces.start!==start || cachedFaces.end!==end ||
          cachedFaces.version!==part.positionVersion || cachedFaces.indices!==part.indices) {
        cachedFaces = {start,end,version:part.positionVersion,indices:part.indices,
          faces:canvasOccludingFaces(part.vertices,part.indices.slice(start,end))};
        faceTopology.set(part,cachedFaces);
      }
      const ranges=staticRanges(rangeCache,part,start,end);
      const offsets=ranges && shadowOffsets(cachedFaces);
      const {faces}=cachedFaces;
      const count=offsets ? offsets.length-1 : 1;
      for (let k=0; k<count; k++) {
        if (offsets && outsideRange(bounds,ranges,k*6)) continue;
        const stop=offsets ? offsets[k+1] : faces.length;
        for (let i=offsets ? offsets[k] : 0; i<stop; i++) {
          const face=faces[i];
          const a=part.vertices[face[0]], b=part.vertices[face[1]], c=part.vertices[face[2]], d=part.vertices[face[3]];
          if (outsideBox(bounds,a,b,c,d)) continue;
          if (face.every(i => sight.planes[0].distanceToPoint(part.vertices[i]) < 0)) continue;
          depth.add(a, b, c, part.material.side, part.mirrored, d);
        }
      }
    }
  }

  function visibleFragments(sight, depth, parts, bounds, eye, metrics) {
    const fragments = [];
    for (const part of parts) {
      const {indices, vertices, step} = part;
      const {start, end} = sourceRange(part);
      const clippedVertices = [];
      function vertex(index) {
        let v = clippedVertices[index];
        if (!v) {
          const p = vertices[index];
          v = {wx:p.x, wy:p.y, wz:p.z, u:p.u, v:p.v, volume:sight, eyeOcclusion:depth,
            inside:sight.containsField(p), core:sight.insideCore(p)};
          clippedVertices[index]=v;
        }
        return v;
      }
      const ranges=staticRanges(rangeCache,part,start,end);
      const stride=ranges ? rangeIndices : end-start;
      for (let first=start,k=0;first<end;first+=stride,k+=6) {
        if (ranges && outsideRange(bounds,ranges,k)) continue;
        const stop=Math.min(first+stride,end);
        for (let i = first; i < stop; i += step) {
          const a = indices[i], b = indices[i + 1], c = indices[i + 2];
          if (outsideBox(bounds,vertices[a],vertices[b],step===3?vertices[c]:undefined)) continue;
          if (metrics) metrics.preparedPrimitives++;
          if (step === 3 && !eyeFaceVisible(vertices[a], vertices[b], vertices[c],
            eye, eye, part.material.side, part.mirrored)) continue;
          visibleWorldPrimitive(vertex(a), vertex(b), step === 3 ? vertex(c) : null, (p, q, r) => {
            const points = r ? [p, q, r] : [p, q];
            const primitive = Math.floor(i / step);
            fragments.push({part, primitive, points});
          });
        }
      }
    }
    return fragments;
  }

  return function select({map, queryGeometry, revisionFor, staticRevisionFor, local, localPortrait,
      pins = [], localHologram = false, localExtent = LOCAL_PIN_REACH, localOpacity = LOCAL_PIN_OPACITY, metrics}) {
    const maxReach = pinReachLimit(map);
    const nextBearings = new Map();
    const singlePoint=local?.type==='point' && !pins.some(pin=>pin.enabled!==false);
    const throughWalls=localHologram && singlePoint;
    if (metrics) Object.assign(metrics, {bearings:0, reusedBearings:0, candidateParts:0, preparedPrimitives:0});

    function selectBearing(view, lookX, lookZ, pitch, roll, extent, worldBatches, portraitBatches) {
      const eye = view.position;
      const separatePortraits = !!(portraitBatches && staticRevisionFor);
      const key = [separatePortraits,throughWalls,eye.x,eye.y,eye.z,lookX,lookZ,pitch,roll,extent].join(',');
      const cached = nextBearings.get(key) ?? bearings.get(key);
      const sight = separatePortraits && !throughWalls ? cached?.sight ?? createVisionVolume(T) : localSight;
      const depth = throughWalls ? null : separatePortraits ? cached?.depth ?? createCanvasEyeOcclusion() : localDepth;
      sight.update({x:eye.x, y:-eye.y, z:eye.z, lookX, lookZ}, throughWalls?{}:map, undefined, pitch, roll, extent, 0);
      const bounds = new T.Box3().setFromPoints(sight.vertices).expandByPoint(sight.origin);
      const parts = Array.from(queryGeometry(bounds, sight.planes)).filter(p =>
        p.material.visible && p.material.opacity > 0 && !(singlePoint && p===localPortrait));
      const revision = revisionFor?.(bounds, sight.planes, parts);
      if (metrics) { metrics.bearings++; metrics.candidateParts += parts.length; }
      let result = cached;
      if (revision != null && cached?.map === map && cached.revision === revision) {
        if (metrics) metrics.reusedBearings++;
      } else {
        const staticRevision = separatePortraits ? staticRevisionFor(bounds, sight.planes) : undefined;
        let world = cached?.world;
        if (staticRevision == null || cached?.map !== map || cached.staticRevision !== staticRevision) {
          const worldParts = separatePortraits ? parts.filter(p => !p.mesh.portrait) : parts;
          if(!throughWalls)prepareDepth(sight, depth, worldParts, bounds, eye);
          world = visibleFragments(sight, depth, worldParts, bounds, eye, metrics);
        }
        const portraits = separatePortraits
          ? visibleFragments(sight, depth, parts.filter(p => p.mesh.portrait), bounds, eye, metrics) : null;
        result = {map, revision, staticRevision, world, portraits,
          sight:separatePortraits ? sight : null, depth:separatePortraits ? depth : null};
      }
      if (revision != null) nextBearings.set(key, result);
      worldBatches.push(result.world);
      if (result.portraits) portraitBatches.push(result.portraits);
    }

    function selectView(view, extent, batches, portraits) {
      if (!view.position || ![view.position.x, view.position.y, view.position.z].every(Number.isFinite)) {
        throw new RangeError('Pin visibility requires a finite world-space eye');
      }
      if (view.type === 'point') {
        selectBearing(view, 0, 1, 0, 0, extent, batches, portraits);
        selectBearing(view, 0, -1, 0, 0, extent, batches, portraits);
      } else {
        const {yaw = 0, pitch = 0, roll = 0} = view;
        if (view.type !== 'directional' || ![yaw, pitch, roll].every(Number.isFinite)) {
          throw new RangeError('Invalid directional pin viewpoint');
        }
        selectBearing(view, Math.sin(yaw), Math.cos(yaw), pitch, roll, extent, batches, portraits);
      }
    }

    const active = [], portraits = [], near = [];
    for (const pin of pins) {
      if (pin.enabled === false) continue;
      const reach = pin.reach ?? PIN_REACH_DEFAULT;
      if (!Number.isFinite(reach) || reach <= 0) throw new RangeError('Invalid pin reach');
      selectView(pin, Math.min(maxReach, Math.max(PIN_REACH_MIN, reach)), active, portraits);
    }
    // Local movement changes the faint fragments independently of the persistent
    // illuminated surfaces. Keep their clipped union until one bearing changes.
    if (!pinBearings || active.length!==pinBearings.length || active.some((v,i)=>v!==pinBearings[i])) {
      pinBearings = active;
      pinUnion = combine(active,'pin');
    }
    if (!portraitBearings || portraits.length !== portraitBearings.length ||
        portraits.some((v,i) => v !== portraitBearings[i])) {
      portraitBearings = portraits;
      portraitUnion = combine(portraits,'pin');
    }
    if (local) {
      if (!Number.isFinite(localExtent) || localExtent <= 0) throw new RangeError('Invalid local sight extent');
      const movers=throughWalls?[]:null;
      selectView(local, Math.min(maxReach, localExtent), near, movers);
      if(movers)for(const fragments of movers)near.push(fragments);
      // An eye's own body is at zero distance. Add its faint portrait to the
      // ordinary union so illuminated portions are still painted only once.
      if(localPortrait){
        const {indices,vertices}=localPortrait;
        const points=indices.map(i=>({wx:vertices[i].x,wy:vertices[i].y,wz:vertices[i].z}));
        for(let i=0;i<points.length;i+=3)near.push([{part:localPortrait,primitive:i/3,points:points.slice(i,i+3)}]);
      }
    }
    bearings = nextBearings;
    if (!near.length && !portraitUnion.geometry.length) return pinUnion.geometry;
    return combine(near,'local',pinUnion,portraits.length ? portraitUnion : null,
      singlePoint?local.position:null,localOpacity).geometry;
  };
}
