import {cabinetHologram} from './cabinet-hologram.js';
import {createPinVisibilitySelector} from './pin-visibility.js';
import {unitsPerMetre} from './community-geometry.js';

const same=(left,right)=>left.length===right.length && left.every((value,i)=>value===right[i]);
const keyOf=(box,planes)=>[box.min.x,box.min.y,box.min.z,box.max.x,box.max.y,box.max.z,
  ...planes.flatMap(({normal,constant})=>[normal.x,normal.y,normal.z,constant])].join('/');
function insideField(box,planes){
  return planes.every(({normal:n,constant})=>
    n.x*(n.x>=0?box.max.x:box.min.x)+n.y*(n.y>=0?box.max.y:box.min.y)+n.z*(n.z>=0?box.max.z:box.min.z)+constant>=-1e-8);
}

// Check only objects and source meshes inside each eye's volume. Display-camera
// movement does not affect the selected world-space surfaces.
export function createPinMapFrame(T){
  const select=createPinVisibilitySelector(T);
  const meshBounds=new T.Box3(), partVersions=new WeakMap();
  let previous, previousQueries=new Map(), version=0;
  return function prepare(map,primary,pins,readSolids){
    const started=performance.now(),queries=new Map(),models=new Map(),candidateMeshes=new Set();
    const metrics={boundsTested:0},admittedRoots=new Set();
    const local={type:'point',position:{x:primary.x*unitsPerMetre,y:primary.y*unitsPerMetre,z:primary.z*unitsPerMetre}};
    const support=[map.space?.terrainRevision,map.space?.plates,map.space?.housingPlates,map.space?.movingPlates,
      map.room?.signature,map.room?.floorMesh,map.room?.floor,map.room?.width,map.room?.depth];
    const source=[map,...support,
      local.position.x,local.position.y,local.position.z,pins];
    function read(box,planes){
      const key=keyOf(box,planes);
      if(queries.has(key))return queries.get(key);
      const parts=[],stamps=[...support],seen=new Set();
      for(const solid of readSolids(box,metrics)){
        const root=solid.model??solid.cabinetRoot;
        if(!root)continue;
        const bounds=solid.bounds;
        if(bounds && (!bounds.intersectsBox(box) || !insideField(bounds,planes)))continue;
        admittedRoots.add(root);
        root.userData.prepareHologram?.();
        root.updateWorldMatrix(true,true);
        root.traverseVisible(mesh=>{
          if(seen.has(mesh) || (!mesh.isMesh && !mesh.isLineSegments))return;
          seen.add(mesh);
          const geometry=mesh.environmentLod?.geometry??mesh.geometry;
          if(!geometry?.attributes.position)return;
          if(!geometry.boundingBox)geometry.computeBoundingBox();
          meshBounds.copy(geometry.boundingBox).applyMatrix4(mesh.matrixWorld);
          if(!meshBounds.intersectsBox(box) || !insideField(meshBounds,planes))return;
          candidateMeshes.add(mesh);
          let model=models.get(mesh);
          if(!model){
            model=cabinetHologram(mesh,1,Infinity,T,true);
            models.set(mesh,model);
          }
          for(const part of model.parts){
            parts.push(part);
            const material=part.material;
            const state=[geometry,part.positions,part.positionVersion,part.indexVersion,part.colorVersion,
              part.base,material,material.side,material.opacity,material.transparent,material.depthWrite,
              material.alphaTest,material.alphaMap,part.group?.start,part.group?.count,
              geometry.drawRange.start,geometry.drawRange.count,...part.matrix.elements];
            let saved=partVersions.get(part);
            if(!saved || !same(state,saved.state)){
              saved={state,version:++version};
              partVersions.set(part,saved);
            }
            stamps.push(saved.version);
          }
        });
      }
      const old=previousQueries.get(key);
      const revision=old && same(old.stamps,stamps)?old.revision:++version;
      const query={box,planes:planes.map(plane=>plane.clone()),parts,stamps,revision};
      queries.set(key,query);
      return query;
    }
    const unchanged=previous && same(previous.source,source) &&
      [...previousQueries.values()].every(query=>read(query.box,query.planes).revision===query.revision);
    if(!unchanged){
      const geometry=select({map,local,pins,metrics,queryGeometry:(box,planes)=>read(box,planes).parts,
        revisionFor:(box,planes)=>read(box,planes).revision});
      previous={source,geometry,revision:++version};
    }
    previousQueries=queries;
    return {geometry:previous.geometry,revision:previous.revision,candidates:candidateMeshes.size,boundsTested:metrics.boundsTested,admitted:admittedRoots.size,
      prepared:metrics.preparedPrimitives??0,selected:previous.geometry.length,selectionMs:performance.now()-started};
  };
}
