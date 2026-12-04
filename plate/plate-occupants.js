const radius=16;

// A network seat can identify a community rather than a particular workshop
// slab. Use its actual feet to resolve a drawn plate, including stacked decks.
function supportDistance(bounds,feet){
  if(feet.x<bounds.min.x || feet.x>bounds.max.x || feet.z<bounds.min.z || feet.z>bounds.max.z ||
    feet.y<bounds.min.y-1 || feet.y>bounds.max.y+radius)return Infinity;
  return Math.abs(feet.y-bounds.max.y);
}
function supportingSnapshot(snapshots,occupant,feet){
  const named=snapshots.get(occupant.plateId);
  if(named && Number.isFinite(supportDistance(named.bounds,feet)))return named;
  const previous=snapshots.get(occupant.lastSnapshotId);
  if(previous && Number.isFinite(supportDistance(previous.bounds,feet)))return previous;
  let closest=null,distance=Infinity;
  for(const [id,value] of snapshots){
    const next=supportDistance(value.bounds,feet);
    if(next<distance){closest=value;distance=next;occupant.lastSnapshotId=id;}
  }
  return closest;
}

// Snap only the displayed XY coordinates in the capture, keeping optical
// depth. Limit the offset on very coarse captures so neighboring bodies can
// retain distinct positions and motion across a doorway remains continuous.
function texelCenter(value,size){
  return (Math.max(0,Math.min(size-1,Math.floor((value+1)*.5*size)))+.5)*2/size-1;
}
export function createPlateOccupants(T){
  const tint=new T.Color(),center=new T.Vector3(),sample=new T.Vector3(),view=new T.Vector3();
  const material=new T.PointsMaterial({vertexColors:true,toneMapped:false,depthTest:true,depthWrite:true});
  material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float actorDiameter;\n'+shader.vertexShader.replace(
      '#include <clipping_planes_vertex>','gl_PointSize=actorDiameter;\n#include <clipping_planes_vertex>');
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_particle_fragment>',
      'if(distance(gl_PointCoord,vec2(.5))>.5)discard;\n#include <map_particle_fragment>');
  };
  material.customProgramCacheKey=()=>'occupied-plate-points';
  const dots=new T.Points(new T.BufferGeometry(),material);
  dots.frustumCulled=false;dots.visible=false;
  let capacity=0,positions,colors,diameters;
  function reserve(count){
    if(count<=capacity)return;
    capacity=Math.max(8,2**Math.ceil(Math.log2(count)));
    dots.geometry.dispose();
    const geometry=dots.geometry=new T.BufferGeometry();
    function attribute(name,size){
      const data=new T.BufferAttribute(new Float32Array(capacity*size),size).setUsage(T.DynamicDrawUsage);
      geometry.setAttribute(name,data);return data;
    }
    positions=attribute('position',3);colors=attribute('color',3);diameters=attribute('actorDiameter',1);
  }
  function update(peers,snapshots,camera,focalPixels){
    if(snapshots.size)reserve(peers.size);
    let count=0;
    for(const body of peers.values()){
      const occupant=body.userData.plateOccupant,sprite=body.children[0];
      sprite.visible=true;
      if(!occupant.far || occupant.ghost || !snapshots.size)continue;
      center.copy(body.position);center.y+=radius;
      const depth=-view.copy(center).applyMatrix4(camera.matrixWorldInverse).z;
      if(depth<=camera.near)continue;
      const diameter=2*radius*focalPixels/depth;
      // A visibly large character already has enough pixels for the original
      // portrait. Keep it at its true position against the same depth texture.
      if(diameter>8)continue;
      const capture=supportingSnapshot(snapshots,occupant,body.position);
      if(!capture)continue;
      sample.copy(center).applyMatrix4(capture.viewProjection);
      if(Math.abs(sample.x)>1 || Math.abs(sample.y)>1)continue;
      sample.x=texelCenter(sample.x,capture.width);
      sample.y=texelCenter(sample.y,capture.height);
      sample.applyMatrix4(capture.inverseViewProjection).sub(center).clampLength(0,radius*.25).add(center);
      tint.setHex(occupant.tint);
      positions.setXYZ(count,sample.x,sample.y,sample.z);
      colors.setXYZ(count,tint.r,tint.g,tint.b);
      diameters.setX(count,Math.max(2,diameter));
      sprite.visible=false;count++;
    }
    dots.visible=count>0;
    dots.geometry.setDrawRange(0,count);
    if(count)for(const attr of [positions,colors,diameters]){
      attr.updateRange.offset=0;attr.updateRange.count=count*attr.itemSize;attr.needsUpdate=true;
    }
  }
  function dispose(){
    dots.parent?.remove(dots);dots.geometry.dispose();material.dispose();
  }
  return {dots,update,dispose};
}
