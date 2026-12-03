// Predictions use the vehicle's forward/right/up frame in integer millimetres.
// Plate actors use stage units with Y increasing down; both renderers draw Y up.
import {unitsPerMetre} from './community-geometry.js';

export function forEachCommaRoadSegment(actor, preview, emit, units = unitsPerMetre) {
  if (!actor || !preview) return;
  const length=Math.hypot(actor.lookX,actor.lookZ);
  if (!Number.isFinite(length) || !length) return;
  const fx=actor.lookX/length, fz=actor.lookZ/length, k=units/1000;
  function point([forward,right,up]) {
    return {x:actor.x+(forward*fx-right*fz)*k, y:-actor.y+(up+80)*k,
      z:actor.z+(forward*fz+right*fx)*k};
  }
  function draw(line,tint) {
    if (!line.length) return;
    let previous=point(line[0]);
    for (let i=1;i<line.length;i++) {
      const next=point(line[i]);
      emit(previous,next,tint);
      previous=next;
    }
  }
  for (const lane of preview.lanes) draw(lane,0x9caec5);
  draw(preview.path,0xffb950);
}

export function createCommaRoadLines(T, scene, units = unitsPerMetre) {
  // Parser bounds are one path and up to eight lanes, each with at most 128 points.
  const maxVertices = 2 * 9 * 127;
  const geometry = new T.BufferGeometry(), material = new T.LineBasicMaterial({vertexColors:true});
  const points = new T.BufferAttribute(new Float32Array(maxVertices*3),3);
  const colors = new T.BufferAttribute(new Float32Array(maxVertices*3),3);
  geometry.setAttribute('position',points);geometry.setAttribute('color',colors);
  geometry.setDrawRange(0,0);
  const lines=new T.LineSegments(geometry,material);
  lines.visible=false;lines.frustumCulled=false;scene.add(lines);
  let lastPlan=null, lastPose=[];
  return {
    update(actor,preview) {
      if (!actor || !preview) {lines.visible=false;lastPlan=null;return;}
      const pose=[actor.x,actor.y,actor.z,actor.lookX,actor.lookZ];
      if (preview===lastPlan && pose.every((v,i)=>v===lastPose[i])) return;
      lastPlan=preview;lastPose=pose;
      let vertex=0;
      forEachCommaRoadSegment(actor,preview,(a,b,tint)=>{
        if (vertex+2>maxVertices) return;
        const r=((tint>>16)&255)/255, g=((tint>>8)&255)/255, blue=(tint&255)/255;
        for (const p of [a,b]) {
          points.setXYZ(vertex,p.x,p.y,p.z);colors.setXYZ(vertex,r,g,blue);vertex++;
        }
      },units);
      geometry.setDrawRange(0,vertex);points.needsUpdate=true;colors.needsUpdate=true;
      lines.visible=vertex>0;
    },
    dispose(){scene.remove(lines);geometry.dispose();material.dispose();}
  };
}
