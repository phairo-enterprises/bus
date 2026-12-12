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
  const represented=[];
  let capacity=0,positions,colors,diameters;
  function reserve(count){
    if(count<=capacity)return;
    capacity=Math.max(8,2**Math.ceil(Math.log2(count)));
    dots.geometry.dispose();
    const geometry=dots.geometry=new T.BufferGeometry();
    function attribute(name,size){
      const data=new T.BufferAttribute(new Float32Array(capacity*size),size).setUsage(T.DynamicDrawUsage);
      // r128 clears a partial range after bufferSubData, but the initial
      // full bufferData upload leaves the range untouched.
      data.onUpload(()=>{data.updateRange.count=-1;});
      geometry.setAttribute(name,data);return data;
    }
    positions=attribute('position',3);colors=attribute('color',3);diameters=attribute('actorDiameter',1);
  }
  function write3(attr,index,x,y,z){
    const a=attr.array,i=index*3;
    if(Object.is(a[i],Math.fround(x)) && Object.is(a[i+1],Math.fround(y)) && Object.is(a[i+2],Math.fround(z)))return false;
    attr.setXYZ(index,x,y,z);return true;
  }
  function upload(attr,first,end){
    if(!end)return;
    const range=attr.updateRange;
    first*=attr.itemSize;end*=attr.itemSize;
    // A source comparison or a skipped paint may leave a previous range
    // pending. Preserve the union until the renderer consumes the upload.
    if(range.count>0){
      first=Math.min(first,range.offset);
      end=Math.max(end,range.offset+range.count);
    }
    range.offset=first;range.count=end-first;attr.needsUpdate=true;
  }
  function update(peers,snapshots,camera,focalPixels,source=false){
    let count=0,moved=0,recolored=0,resized=0;
    let firstMove=peers.size,firstColor=peers.size,firstSize=peers.size;
    for(const body of peers.values()){
      const occupant=body.userData.plateOccupant,sprite=body.children[0];
      sprite.visible=true;
      if(source || !occupant.far || occupant.ghost)continue;
      center.copy(body.position);center.y+=radius;
      const depth=-view.copy(center).applyMatrix4(camera.matrixWorldInverse).z;
      if(depth<=camera.near)continue;
      const diameter=2*radius*focalPixels/depth;
      // A visibly large character already has enough pixels for the original
      // portrait. Keep it at its true position against the same depth texture.
      if(diameter>8)continue;
      const capture=snapshots.size?supportingSnapshot(snapshots,occupant,body.position):null;
      if(capture){
        sample.copy(center).applyMatrix4(capture.viewProjection);
        if(Math.abs(sample.x)>1 || Math.abs(sample.y)>1)continue;
      }else if(diameter>=2)continue;
      // Subpixel actors keep a readable color at their live depth even
      // while the first eligible plate image waits for capture budget.
      if(!count)reserve(peers.size);
      // The distant status already selected the displayed sector. A second
      // rounding in capture space would move the dot when its plate view
      // changes and start the scope from a visibly different position.
      tint.setHex(occupant.tint);
      if(write3(positions,count,center.x,center.y,center.z)){
        firstMove=Math.min(firstMove,count);moved=count+1;
      }
      if(write3(colors,count,tint.r,tint.g,tint.b)){
        firstColor=Math.min(firstColor,count);recolored=count+1;
      }
      const size=Math.fround(Math.max(2,diameter));
      if(size!==diameters.array[count]){
        diameters.setX(count,size);firstSize=Math.min(firstSize,count);resized=count+1;
      }
      sprite.visible=false;represented[count++]=body;
    }
    represented.length=count;
    dots.visible=count>0;
    dots.geometry.setDrawRange(0,count);
    upload(positions,firstMove,moved);
    upload(colors,firstColor,recolored);
    upload(diameters,firstSize,resized);
  }
  // The eye and color passes cannot draw a group consisting entirely of
  // hidden sprites. Keep the actual stage for surveys, map work and source
  // comparisons. Unknown transforms, riders and extra children stay live.
  const base=T.Object3D.prototype;
  function ordinary(o){
    return o.updateWorldMatrix===base.updateWorldMatrix && o.updateMatrixWorld===base.updateMatrixWorld &&
      o.updateMatrix===base.updateMatrix && o.traverse===base.traverse && o.traverseVisible===base.traverseVisible &&
      o.onBeforeRender===base.onBeforeRender && o.onAfterRender===base.onAfterRender;
  }
  function hiddenSprite(o){
    return o.isSprite && !o.visible && !o.children.length && ordinary(o);
  }
  function drawRoots(stage){
    if(represented.length<2 || !ordinary(stage) || stage.parent && !ordinary(stage.parent))return null;
    const roots=stage.children,start=roots.indexOf(represented[0]);
    if(start<0)return null;
    // Roster insertion order normally follows the stage. If another root
    // moved, retain unmatched entries rather than dropping the wrong group.
    let live=null,next=0;
    for(let i=start;i<roots.length;i++){
      const body=roots[i];
      if(body===represented[next]){
        next++;
        const parts=body.children;
        if(body.isGroup && ordinary(body) &&
            (parts.length===1 || parts.length===2 && parts[1].userData.peerLabel && hiddenSprite(parts[1])) &&
            hiddenSprite(parts[0])){
          live??=roots.slice(0,i);
          continue;
        }
      }
      if(live)live.push(body);
    }
    return live;
  }
  function dispose(){
    represented.length=0;
    dots.parent?.remove(dots);dots.geometry.dispose();material.dispose();
  }
  return {dots,update,drawRoots,dispose};
}
