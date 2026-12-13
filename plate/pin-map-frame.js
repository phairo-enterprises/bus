import {PIN_REACH_DEFAULT,pinReachLimit} from './pin-range.js';
import {cabinetHologram} from './cabinet-hologram.js';
import {createPinVisibilitySelector} from './pin-visibility.js';
import {geometryBounds} from './render-borders.js';
import {unitsPerMetre} from './community-geometry.js';

const same=(left,right)=>left.length===right.length && left.every((value,i)=>value===right[i]);
const keyOf=(box,planes)=>[box.min.x,box.min.y,box.min.z,box.max.x,box.max.y,box.max.z,
  ...planes.flatMap(({normal,constant})=>[normal.x,normal.y,normal.z,constant])].join('/');
function intersectsField(bounds,box,planes){
  if(!bounds.intersectsBox(box))return false;
  return planes.every(({normal:n,constant})=>
    n.x*(n.x>=0?bounds.max.x:bounds.min.x)+n.y*(n.y>=0?bounds.max.y:bounds.min.y)+
    n.z*(n.z>=0?bounds.max.z:bounds.min.z)+constant>=-1e-6);
}
const localPortraitId=Symbol('local portrait');
const portraitIndices=[0,1,2,0,2,3];

// A portrait has four display-facing corners. The same walls and source limits
// clip the artwork and every other triangle on the map.
function portraitPart(previous,art,basis){
  const {x,y,z,hw,hh,color,opacity,image,character}=art,{right,up}=basis;
  const state=[x,y,z,hw,hh,color,opacity,image,character,right.x,right.y,right.z,up.x,up.y,up.z];
  if(previous && same(previous.state,state))return previous;
  return {state,mesh:{portrait:art},geometry:{drawRange:{start:0,count:6}},indices:portraitIndices,step:3,
    paint:[],base:color,material:{opacity,visible:true,transparent:true,depthWrite:false,side:2},
    vertices:[[-hw,-hh],[hw,-hh],[hw,hh],[-hw,hh]].map(([u,v])=>({
      x:x+right.x*u+up.x*v,y:y+right.y*u+up.y*v,z:z+right.z*u+up.z*v}))};
}

// Check only objects inside each eye's volume. Billboard orientation and moving
// portraits have separate revisions from the surfaces that can cast a shadow.
export function createPinMapFrame(T){
  const select=createPinVisibilitySelector(T);
  const meshBounds=new T.Box3(), partVersions=new WeakMap();
  let previous, previousQueries=new Map(), previousPortraits=new Map(), version=0;
  function prepare(map,primary,pins,readSolids,display){
    const started=performance.now(),queries=new Map(),models=new Map(),candidateMeshes=new Set();
    const portraits=new Map();
    function portrait(id,art){
      const part=portraitPart(previousPortraits.get(id),art,display.basis);
      portraits.set(id,part);
      return part;
    }
    const metrics={boundsTested:0},admittedRoots=new Set(),queryByBox=new WeakMap();
    const local={type:'point',position:{x:primary.x*unitsPerMetre,y:primary.y*unitsPerMetre,z:primary.z*unitsPerMetre}};
    // Without a placed source the local eye supplies the actual dock image.
    // Keep a pin's dim surroundings and the projection blend independent.
    const unpinned=display?.compact && !pins.some(pin=>pin.enabled!==false);
    // The ordinary local point light covers the courtyard and the next aisle.
    // Placed pins retain their chosen reach, direction and sight blockers.
    const multiplier=Number.isInteger(display?.pointScale)?Math.max(3,Math.min(5,display.pointScale)):4;
    const localReach=unpinned?Math.min(pinReachLimit(map),multiplier*PIN_REACH_DEFAULT):undefined;
    const extent=display?.compact?16:18;
    const own=display && portrait(localPortraitId,{...local.position,hw:extent,hh:extent,character:true,color:display.actorColor,opacity:1});
    const ownBounds=own && new T.Box3().setFromPoints(own.vertices);
    const support=[map.space?.terrainRevision,map.space?.plates,map.space?.housingPlates,map.space?.movingPlates,
      map.room?.signature,map.room?.floorMesh,map.room?.floor,map.room?.width,map.room?.depth];
    const source=[map,...support,
      local.position.x,local.position.y,local.position.z,pins,own,unpinned,localReach];
    function read(box,planes){
      if(queryByBox.has(box))return queryByBox.get(box);
      const key=keyOf(box,planes);
      if(queries.has(key))return queries.get(key);
      const parts=[],surfaceStamps=[...support],portraitStamps=[],seen=new Set();
      if(own && intersectsField(ownBounds,box,planes)){parts.push(own);portraitStamps.push(own);candidateMeshes.add(own.mesh);}
      function addPortrait(solid,root){
        const id=root??solid.surveyId;
        // plate-occupants may hide a distant peer's sprite in the main view
        // while drawing a sampled dot. The source eye still sees that peer.
        if(seen.has(id) || root && ((!root.visible && !root.parent?.userData.plateOccupant) || root.material?.visible===false))return;
        seen.add(id);
        let part=portraits.get(id);
        if(!part){
          root?.updateWorldMatrix(true,false);
          const m=root?.isSprite && root.matrixWorld.elements;
          const art=display.compact?null:solid.portrait,scale=art?.frameRatio??1;
          part=portrait(id,{x:m?m[12]:solid.x*unitsPerMetre,y:m?m[13]:solid.y*unitsPerMetre,z:m?m[14]:solid.z*unitsPerMetre,
            hw:(m?Math.hypot(m[0],m[1],m[2]):solid.w*scale*unitsPerMetre)/2,
            hh:(m?Math.hypot(m[4],m[5],m[6]):solid.h*scale*unitsPerMetre)/2,
            color:solid.color??root?.material?.color?.getHex?.()??0xffffff,
            image:display.compact?null:m?root.material.map?.image:art?.detail,
            opacity:solid.ghost ? .45 : (root?.material?.opacity??1)});
        }
        if(!intersectsField(meshBounds.setFromPoints(part.vertices),box,planes))return;
        admittedRoots.add(id);parts.push(part);portraitStamps.push(part);candidateMeshes.add(part.mesh);
      }
      for(const solid of readSolids(box,metrics)){
        if(solid.bounds && !intersectsField(solid.bounds,box,planes))continue;
        const root=solid.model??solid.cabinetRoot;
        if(display && (root?.isSprite || solid.round)){addPortrait(solid,root);continue;}
        if(!root || root.userData?.surveyWalkGlass)continue;
        admittedRoots.add(root);
        root.userData.prepareHologram?.();
        root.updateWorldMatrix(true,true);
        root.traverseVisible(mesh=>{
          if(display && mesh.isSprite){addPortrait({},mesh);return;}
          if(seen.has(mesh) || (!mesh.isMesh && !mesh.isLineSegments))return;
          seen.add(mesh);
          const geometry=mesh.environmentLod?.geometry??mesh.geometry;
          if(!geometry?.attributes.position)return;
          meshBounds.copy(geometryBounds(geometry)).applyMatrix4(mesh.matrixWorld);
          if(!intersectsField(meshBounds,box,planes))return;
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
            surfaceStamps.push(saved.version);
          }
        });
      }
      const old=previousQueries.get(key);
      const staticRevision=old && same(old.surfaceStamps,surfaceStamps)?old.staticRevision:++version;
      const revision=old && old.staticRevision===staticRevision && same(old.portraitStamps,portraitStamps)?old.revision:++version;
      const query={box,planes:old?.planes??planes.map(plane=>plane.clone()),parts,surfaceStamps,portraitStamps,revision,staticRevision};
      queries.set(key,query);
      queryByBox.set(box,query);
      return query;
    }
    const unchanged=previous && same(previous.source,source) &&
      [...previousQueries.values()].every(query=>read(query.box,query.planes).revision===query.revision);
    if(!unchanged){
      const geometry=select({map,local,localPortrait:own,pins,metrics,
        localExtent:localReach,localHologram:unpinned,localOpacity:unpinned?1:undefined,queryGeometry:(box,planes)=>read(box,planes).parts,
        revisionFor:(box,planes)=>read(box,planes).revision,staticRevisionFor:(box,planes)=>read(box,planes).staticRevision});
      previous={source,geometry,revision:++version};
    }
    previousQueries=queries;
    previousPortraits=portraits;
    return {geometry:previous.geometry,localReach,revision:previous.revision,candidates:candidateMeshes.size,boundsTested:metrics.boundsTested,admitted:admittedRoots.size,
      prepared:metrics.preparedPrimitives??0,selected:previous.geometry.length,selectionMs:performance.now()-started};
  }
  prepare.allocations=visit=>visit.selection(previousQueries,previous?.geometry,previousPortraits);
  return prepare;
}
